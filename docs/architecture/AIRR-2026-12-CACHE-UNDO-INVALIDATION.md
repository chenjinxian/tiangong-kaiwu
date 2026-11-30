# AIRR — Cache / Undo / Pull 失效最小切片（2026-12）

> 状态：**Owner-approved 2026-11-30；最小切片已实现、提交到私有 review 分支
> `p1-w4-d20-20261130`（`4d4877f`）并通过定向测试/临时 harness + 隔离 full-stack
> UI canary（T1/T2 2/2）；未合并 main；不是完成/Gate/发布证据。**
> 授权范围：仅 D20 最小切片（native undo/redo 与 pull 后失效缓存、冷缓存 preview
> fail-closed）。不包含操作组、autosave/undo 语义重设计、缓存容量淘汰、UI/full-stack
> 验收或 D17-3 签名实现。
> 关联证据：[`W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md`](./W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md)。

## 1. 问题与证据

W4 CACHE-01 的真实代码 harness（StandaloneDb + native ACIS + 生产
FeatureService/FeatureEngine + in-process HubMock）确认：

- native `reverseSingleTxn()` 后 DB 几何/params 已回到撤销前，但
  FeatureOutputCache 仍保留撤销后的条目；下一次编辑消费旧缓存，写入 volume 9
  而持久化 params 仍为 s=2。
- pull 后 DB 几何已更新，但缓存仍是 pull 前几何；下一次本地编辑消费旧缓存。
- 冷缓存 preview 触发 `ensureWarm`/`rebuildAll`，提交 `cold rebuild` EditTxn；
  非法 preview 也会先写。
- 热缓存 preview 是 shadow-only，失败 op 不提交缓存。

这是数据正确性问题，不是显示问题；显示层刷新会掩盖它，直到下一次求值。

## 2. 本切片的目标

1. 在成功的 native reverse/reinstate（undo/redo）之后，使受影响 DB 的
   FeatureOutputCache（含 multi-body 子表）失效；不得返回撤销前/后的旧几何。
2. 在成功的 pull 之后，使受影响 DB 的缓存失效；不得返回 pull 前几何。
3. 冷缓存 `previewOp` 不得启动/保存 EditTxn；返回结构化 not-ready 错误，由显式
   write-class 初始化路径负责 warm。热缓存 preview 继续 shadow-only。
4. 失败的操作不得让缓存变成“看起来有效”的旧值；宁可下一次重建。

## 3. 设计边界

- **失效粒度**：按 DB（`db.key`）清空 feature output cache 与 multi-body output
  cache；缓存可从持久化 params/图重建。首切片不做 epoch/revision key，但要求
  失效点覆盖 native reverse/reinstate 与 pull；epoch 作为后续硬化项。
- **调用点**：只在成功完成相应 IPC/服务操作后失效；失败时也允许保守失效，但
  不得把部分写入当成成功。
- **preview**：`previewOp` 在 cache 未 warm 时返回明确错误，不调用会写 txn 的
  warm/rebuild；调用方（RPC/UI）在 preview 前必须已完成显式初始化。初始化仍是
  write-class，不应伪装成 preview。
- **无接口变更**：本切片不新增 RPC、schema、参数或 MCP tool；不需要 ADR 级接口
  冻结。若实现需要改变 preview 返回契约或缓存 key，先补 ADR/CCB。
- **并发**：本切片不解决多会话/多用户缓存共享；只保证单进程内 undo/pull 的
  数据正确性；并发另行评估。

## 4. 不变量与验收

| # | 不变量 | 测试 |
|---|---|---|
| C1 | native undo 后下一次求值使用撤销后的几何（volume 4，不是 9） | harness CASE-6/6b |
| C2 | native redo/reinstate 后下一次求值使用重做后的几何 | 新增 focused test |
| C3 | pull 后下一次求值使用 pull 后几何（volume 32，不是 4） | harness CASE-5/5b |
| C4 | 冷缓存 preview 不产生新 txn；非法 preview 也不产生 | harness CASE-2/2b |
| C5 | 热缓存 preview 仍无 txn/cache 写 | harness CASE-1 |
| C6 | 既有 FeatureOp/FeatureService 测试不回归 | targeted suites |

不满足任一项即 FAIL；不得用“部分通过=通过”。

**当前实现证据（2026-11-30，私有 backend review 分支 `p1-w4-d20-20261130`，commit `4d4877f`）**：新增 per-db 失效
helper，覆盖同步/异步 reverse、reverseAll、reinstate 与 pull；冷 preview
fail-closed。TDD 新回归 7/7；独立复跑 `src/feature`+`src/ipc` 全量 117 files / 1084 passed +
1 expected fail + 8 skipped、tsc 0；临时 harness 13/13，主矩阵 8 PASS/2 FAIL
（C3/C7 仍是产品缺口）。隔离 full-stack UI run `d20-ui-20261130T075318Z`：T1/T2
2/2 PASS（2.25→9、undo→4、冷 preview fail-closed、contained add→4；T2 redo→9、
add→9）；浏览器 pull/UI 文案/direct-edit/多用户/20s autosave 仍未覆盖。

## 5. 实现与回滚

- 私有 backend 分支实现；新增 per-db 失效 helper，并在 native reverse/reinstate
  与 pull 的成功路径调用；preview 冷缓存改为 fail-closed。
- 测试优先：先写失败测试（undo 后 stale、pull 后 stale、冷 preview txn），再实现。
- 回滚：失效/失败关闭是保守变更；回退相关调用/分支即可恢复旧行为；缓存本身可
  重建，无持久 schema 迁移。
- 不修改 live 栈、不发布、不合并 main；私有仓既有 dirty lockfile/canary 证据保持不动。

## 6. 不宣称

- 不证明 full-stack/UI、redo 侧 UI、direct-edit、多用户、20s autosave 或容量 soak。
- 不解决 autosave push 清 undo、操作组缺失、缓存无淘汰；这些仍属 D20 后续。
- 不冻结 C1–C4/G2，不改变 G0/G1/G2/G3 结论。

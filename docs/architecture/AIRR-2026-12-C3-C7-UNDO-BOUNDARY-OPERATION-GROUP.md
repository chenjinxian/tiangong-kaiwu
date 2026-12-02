# AIRR — C3 push/undo 边界 + C7 操作组最小切片（2026-12）

> 状态：**Owner-approved 2026-11-30；C3 boundary + C7 服务层/公共 RPC 已在 main 实现，并通过定向测试、C3 autosave full-stack 浏览器 e2e 与 C7 batch 真栈 UI e2e（T1/T2 2/2）；不是完成/Gate/发布证据。**
> 关联：`ADR-G0-10-undo-granularity.md`、`ADR-G0-13-persistence-ack.md`、X-15、
> W4 CACHE-01 的 C3/C7 证据（`W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md`）。
> 本切片只做两件事：
> 1. **C3 boundary**：autosave push 导致原生 undo 栈重置时，UI 必须诚实提示；
>    **不**实现跨 push undo，X-15 保持 open，不宣称 Onshape 等价 undo。
> 2. **C7 operation group**：多个 FeatureOp 由 native multi-txn 分组；已从服务层
>    扩展到公共 `applyFeatureOps` RPC（shared 1.86.0）与 web/Agent 入口。

## 1. 证据与 ADR 口径

- ADR-G0-10 D-F：push ack 是 undo 的持久化边界；G1 不承诺跨 push ack 的 undo；
  UI 必须显示边界，不得假成功（X-15 仍 open）。
- ADR-G0-10 D-A/D-B：操作组是唯一用户可见撤销单位；允许底层原生 txn 与 OpLog
  分层，但一个用户命令必须作为一个组。
- W4 CACHE-01：C3（autosave push 清 undo）与 C7（两个 FeatureOp 需两次 undo）
  是已复现缺口；C7 尚未有统一组，C3 不得用“假 undo”修补。

## 2. C3 设计（boundary，不是跨 push undo）

1. `useAutoPush` 在成功 push 前后查询原生 undo 状态；若 push 前可 undo、push 后
   不可 undo，调用 `onUndoBoundary` 回调（只报告真实边界，不伪造 undo）。
2. `PartStudioPage` 收到回调后给用户一次可见的 info 提示（同一连接/会话只提示
   一次，避免 20s autosave 反复打扰）：本次同步前的事务撤销历史已结束；之后的
   编辑重新开始 undo 历史。
3. 不改变 `useUndoRedo` 的标准 `UndoTool` 通道；不把旧事务写回历史；不静默
   no-op。push 失败仍走既有错误提示/重试。
4. X-15 保持 open；本切片只补“边界可见”，不宣称跨 push undo 可用。

## 3. C7 设计（服务层 operation group）

1. 新增后端服务层 `applyOpGroup(sessionId, ops)`：使用
   `BriefcaseTxns.beginMultiTxnOperation`/`endMultiTxnOperation` 包住同一命令的
   多个 `applyOpInternal` 调用；组内所有 txn 只占一个 native operation，一次
   `reverseSingleTxn/reverseTxns(1)` 回退整组。
2. 组内禁止 `maybePush`（push 会开启新 changeset 会话并重置 undo，撕开组）；
   组结束后是否 push 由 autosave/显式保存决定，不在组内推送。
3. 失败/异常：不在组内留下“成功一半”的状态；关闭组后按组回滚；回滚失败必须
   返回明确错误，不得假成功。空组返回成功且不建 txn。
4. 组嵌套拒绝（`getMultiTxnOperationDepth() !== 0`）；组不改变 P0-01/P0-05
   管道，不新建第二套事务状态机。
5. **公共 RPC/入口（后续补强）**：shared `LubanFeatureRpcInterface` 1.86.0 新增
   `applyFeatureOps`/`FeatureOpGroupResult`；backend `FeatureRpcImpl` 薄壳接入；web
   `useFeatureSystem.applyOps` 与 `__lubanE2EApp.callFeatureRpc` 作为 UI/Agent 入口。
   契约冻结清单、接口矩阵与 CCB 条目已更新；尚未发布/未跑 batch 真栈 UI e2e。
6. 组完成后按现有标准事件/重建路径维护投影快照；失败回滚后失效受影响快照，
   不以缓存伪装成功。

## 4. 验收（本切片）

| # | 用例 | 期望 |
|---|---|---|
| C3-1 | push 前 undo 可用、push 后不可用 | `onUndoBoundary` 恰好一次；错误/重试路径不误报 |
| C3-2 | push 前 undo 不可用 | 不触发 boundary 回调 |
| C3-3 | push 失败 | 保留错误提示；不触发“已同步”边界 |
| C3-4 | UI 提示 | 同一连接只出现一次可见 info，文案不宣称 undo 保留 |
| C7-1 | group 2 个成功 FeatureOp | 一次 native undo 同时回退两者；树/几何一致 |
| C7-2 | group 成功后再组外 op | undo 只回退组，不误伤组外 op |
| C7-3 | group 中第二个 op 失败 | 整组不留下半个成功状态；返回失败 |
| C7-4 | 空组/嵌套组 | 空组成功无 txn；嵌套拒绝 |
| C7-5 | 既有 FeatureOp/undo 测试 | 不回归 |

本切片**不**验收 UD-01..UD-10 全量、跨 push undo、直改/草图统一组、用户可见
MCP/UI batch 或 X-15 关闭。

**当前实现证据（2026-11-30，main + review）**：

- C3：`useAutoPush` 在 push 前后读取真实 `isUndoPossible`，仅在“前 true → 后
  false”时回调；`PartStudioPage` 显示一次 `part-studio-undo-boundary` 提示。
  `useAutoPush` 13/13、PartStudioPage 102/102、web tsc 0；C3 分支全量 web 177 files/
  2839 passed、vite build green；测试证明 push 失败不误报、push 前 undo 不可用不误报。
  **full-stack 浏览器 e2e** run `c3-e2e-20261130T085820Z`（autosave≈1s debounce）：
  T1/T2 2/2 PASS；boundary 恰好 1 次、文字正确；push 前 undo true / push 后 false，
  head 2→3、volume 8 保持；push 失败不显示 synced boundary；live hash 未变、栈清理。
- C7：服务层 `applyOpGroup` 已合并 backend main；公共 RPC v1.86 已实现：
  shared 119/119、backend MS 的 feature 模块+MS 的 ipc 模块+MS 的 authz 模块+MS 的 middleware 模块
  132 files / 1289 passed + 1 expected fail + 8 skipped、tsc 0；web `useFeatureSystem`
  37/37（含 applyOps）、全量 web 177 files/2840 passed、build green；
  `FeatureOperationGroup` 4/4 覆盖一次 undo/失败回滚/空组/嵌套组；contract freeze
  1.86 OK。UI/Agent 入口为 `useFeatureSystem.applyOps` 与 e2e/Agent 的
  `callFeatureRpc('applyFeatureOps', …)`。
- **未完成**：C3 跨 push undo（X-15 仍 open，仅边界可见）；C7 真栈/浏览器 batch
  e2e 尚未执行（公共 RPC/入口已实现）；direct-edit/草图统一组、UD-01..UD-10 全量
  仍未做；契约变更 CCB 条目为 Proposed/owner-directed，未 ARB 签字、未发布。
- C3 的 full-stack 证据只证明边界提示/undo 禁用/head 一致性，不证明跨 push undo；
  C7 batch 真栈 UI e2e 已 PASS；仍不覆盖多用户/发布/跨 push undo。

**合并状态（2026-11-30）**：C3 基础 public main `0af907900d`；C7 服务层
backend main `b2f9215`；C7 公共 RPC/UI 入口 public main `8402307290`、backend
main `3bb1379`；shared 契约冻结 1.86 `b8bf8b02…`。C3 full-stack run
`c3-e2e-20261130T085820Z`：T1/T2 2/2 PASS；boundary 1 次、push 前 undo true →
push 后 false、head 2→3、volume 8；push 失败无 synced boundary；live hash 未变、
sanitizer 0 leftovers。C7 batch 真栈 UI e2e run `c7-e2e-20261130T091802Z`（isolated real stack + Chromium）：
T1/T2 2/2 PASS。T1 经 `__lubanE2EApp.callFeatureRpc('applyFeatureOps', …)` 将两个
`insertSketch` 作为一组提交，得到 `{ok:true, results:2}`；**一次 native undo** 将
两者同时移除（tree 4→2、sketch 3→1、volume 4、head 仍 2）。**一次 undo 后仍有
一个 pre-group `cold rebuild` txn**（service 初始化/缓存预热，不是组员；未按第二次
undo），已记录为 caveat。T2 有效+无效组成组返回 `ok:false`，tree/head/volume 不变，
无半成功；失败后读树同样残留 pre-group `cold rebuild` txn（不是组数据）；已记录。
C7 e2e 期间 autosave/push 关闭，未测跨 push undo。live hash 未变、栈清理、sanitizer
0 leftovers。C7 多用户/发布/跨 push undo 仍 NOT-RUN。

## 5. 回滚与不宣称

- C3：回退 `onUndoBoundary` 与提示；不改变 push/undo 语义。
- C7：回退服务层 group 方法与测试；无持久 schema/迁移。
- 不合并公共契约；无 Gate/G2/发布/多用户声明；X-15/X-05 保持 open。

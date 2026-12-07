# AG1 CommandJournal 权威状态（2026-12-07）

状态：**实现（私有 modeling-server，StandaloneDb/单测证据；含 X-34 临时 durable high-water
与 sync getSketch 门）；未接入 Q-7、未公开 RPC、未发布；不勾 Gate/Stage。**
本文件记录 J-00/J-02 单 journal 权威的当前事实与开放项。

## 0. 效力与不宣称

- 依据 Owner D-2026-12-07-06（RT-02/RT-03）：ADR-MAP-09 `CommandJournal` 是唯一持久
  journal/undo 权威；sketch journal 只能是同 seq 投影。
- 不宣称 ARB 已签 J-00；不宣称 Q-7/token RPC 已实现；不宣称跨重启严格 no-reuse 已完成；
  不宣称 sketch v2 产品写/Web 已启用；不宣称 release/Gate/Stage。
- 默认产品行为：Q-7 未接线；sketch v2 产品写仍 disabled；journal 写入只在私有
  FeatureWriteConfig 路径内。

## 1. 实现事实（私有工作树，2026-12-07）

| 项 | 实现 |
|---|---|
| 持久化 | 既有 append-only `LubanCAD.OpLogEntry`，`opType="commandJournal"`，payload 版本 `map-command-undo-journal/1`；无新 EC schema/aspect、无迁移 |
| 序号 | 文档级单调 `journalSeq`（workspace 记录在事件中）；`previousJournalSeq` 链；读校验重复/断链 fail-closed |
| 原子性 | 事件与编辑同一 `EditTxn`；失败/abandon 零写；head 由 committed rows 推导 |
| 幂等 | `idempotencyKey + payloadHash`，scope=document/workspace/server actor/session；同 key 同 hash 返回原 receipt、零写；异 hash fail-closed |
| 原生 undo | 用户 undo/redo 仍走 `BriefcaseTxns`/标准工具；本模块无 undo cursor。若 native undo 物理删除已提交行，下次 append 跳到 observed head+1 并记录 `reanchor` 缺口；seq 不复用 |
| Feature 接线 | insert/update/delete/suppress/reorder/sketch ops/updateVariables 同事务 append；operation group 共享 server `groupId`，成员在组提交前不推进高水位 |
| Sketch 接线 | `DurableSketchCommandJournalPort` 在同一事务写 canonical event + projection row（同 seq）；create/edit 幂等重放 |
| 系统事件 | migration 以 `actor=system`、`kind=internal`、`userVisible=false` 记录 |
| 读模型 | `readCommandJournal`/head/token：document/workspace/tenant、同 revision `historyPosition`、四字段 `SourceToken`；仅供 J-02a/Q-7 前置，不暴露 RPC |

## 2. 测试证据（2026-12-07）

- `npx tsc --noEmit`：PASS。
- 新增/修改定向：`CommandJournal.test.ts`（11）+ `CommandJournalIntegration.test.ts`（4）
  + `OpLog.test.ts`（1）= 21/21 PASS；eslint clean。
- 全量 backend：**324 files passed | 1 skipped；3852 passed | 1 expected fail | 24 skipped；
  exit 0**（实现运行记录；早前 fail-closed native-undo 回归已由 append-only re-anchor 修复）。
- X-34 + sync gate：新增 3 套件 **27/27 PASS**；全量在干净运行 **3867 passed / 1 expected
  fail / 24 skipped**；另一次运行仅有无关 native-blob deep-equal flake（隔离重跑 14/14 三次）。

## 2.1 J-02a 内部 token 获取（2026-12-08）

- `QuerySourceTokenService`：MS 在 CommandJournal head 铸造 `sourceToken`
  （changesetId/journalSeq/verified sessionId/branchId）；`historyPosition` 从该 seq 的
  persisted event 推导，无 fallback/retarget。
- scope 绑定 document/workspace/tenant，校验持久化 `DocumentIdentity`/`NamingLedger`；
  cross-document/workspace/tenant、forged-ahead seq、同 revision position 不一致均
  fail-closed；actor/tenant 不接受客户端输入。
- 仅 current-revision 获取；`namedVersionId`/`changesetIndex` 返回
  `query/unsupported-version-pin`；旧 token 在其自身 position 仍只读有效。
- 内部服务，无公共 RPC/DTO；Q-7 未实现。证据：23/23 定向；全量 3891 passed /
  1 expected fail / 24 skipped。
- 待 Owner/ARB：tenant null 策略（当前 fail-closed）、envelope 未签名/携带方式、
  epoch refresh/push/rebase、X-22、X-34 正式迁移。

## 3. 开放项（J-00 sign-off 前必须解决）

1. **跨重启/失败组 no-reuse（X-34，已实现）**：per-document durable non-undoable
   high-water（版本化 JSON、atomic rename/fsync、reserve-before-commit）；seq 在重启、
   native undo、失败多事务组回滚后均不复用；持久化失败 = 零编辑。正式 schema 迁移仍待
   ARB；bootstrap 限制（ledger 之前被 undo 删除的 seq 不可重建）需 ARB 确认。
2. **seq scope**：当前文档级；若 ARB 要求 per-workspace 独立序列，是不同契约。
3. **J-00 ARB 记录**：存储/事务契约在私有 `CommandJournal.ts` 头注释，尚未有公开
   ARB sign-off 文档。
4. **公共幂等信封**：`LubanFeatureRpcInterface` 尚无 idempotency 字段；当前仅私有
   FeatureWriteConfig seam。组级幂等、rename/body/Part Studio 生命周期/config 写、
   `tenantId` 填充、J-02a token 获取握手仍未做。
5. **Q-7 仍 disabled**：`resolveQuerySpec` 未批准/未实现；token 获取未接线。
6. **Sync getSketch（已实现）**：v2 行无有效 v2 `SketchOutput` 时，同步读面在读取
   legacy params 前抛 `sketch/output-unavailable`（只读、零写）；UI 需处理该错误。

## 4. 交叉引用

- `ADR-MAP-09`（单 journal/undo）
- `ADR-MAP-17`（Q-7 前置与 token 获取）
- `ADR-MAP-21`（sketch journal 投影）
- `AG1-QUERY-GS-MANIFEST-IMPLEMENTATION-PLAN-2026-12-07.md`（J-00/J-01/J-02/J-02a）
- `AG1-OWNER-DECISIONS-2026-12-07.md` §6
- `EXCEPTIONS.md`（X-07/X-30..X-33；无新增例外）

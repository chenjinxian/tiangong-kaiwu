# AIRR — FeatureOp v2 信封与有序执行器（B-010..B-016）

- 标题：FeatureOp v2 信封、ordered evaluator、多输出/ports、preview/commit、
  EditTxn/undo/receipt、错误零写与 typed history 影子（B-010..B-016）
- 日期：2026-12-12
- Owner：**Owner Approved（2026-12-12，指令“全部批准”）**；执行槽位 B1
  （P-15）；原“待指派/TBD/未签字”为批准前状态
- 关联 Issue/需求：WBS B-010..B-016（B-C1/B-C1a）、P-04 执行器计划、
  C-003a–d 契约、ADR-G2-05（history-ordered feature graph）、
  ADR-MAP-08（ordered history/direct edit，Draft）
- 预计影响仓：`luban-cad/packages/shared`（契约消费）、`luban-backend`
  modeling-server（执行器）、`imodel-native`（仅既有 kernel op 消费，不新增
  接口）；web/editor/viewer/Hub/webhook-agent 不在本 AIRR 产品改动范围
- 是否需要 ADR：**是（条件性）**。若 FeatureOp v2 信封成为公开 RPC、或
  multi-output/ports 成为公开契约、或新增 schema/迁移/渲染/求解器接口，
  必须先 ADR/CCB/ARB；本 AIRR 不授权上述任一变化。

> **状态：Owner Approved / 未实现（原文 Draft / Proposed；2026-12-12 Owner 批准）。**
>
> **Owner 批准（2026-12-12，指令“全部批准”）；CCB/ARB 独立会签/冻结/证据仍按各自门执行；未实现、未验证。**
>
> 原文（Draft / Proposed）声明保留：本文不是 ADR/CCB/ARB 独立签字、不是接口
> 冻结、不是实现、不是证据验收、不是发布/产品启用。Owner 批准只覆盖文档/
> 方向；实施仍须各批准前置与证据门关闭。
>
> **Gate 基线（精确，2026-12-12）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本
> full=0；v1 仍是产品默认写路径。** 本文不改变上述任何结论。
>
> **当前阻断（只读输入，不在本文关闭）**：
> - `2026-12-11-airr-sketch-review.md`、`2026-12-11-airr-extrude-review.md`、
>   `2026-12-11-airr-feature-tree-review.md` 均为 **Conditional**，存在
>   blocking/批准前置；相关实现不得开工。本 AIRR 只覆盖 B-010..B-016，
>   不替代上述切片的 AIRR/证据。
> - FeatureOp v2 产品化、multi-output 产品实现、typed rows 产品化、
>   服务端 insert undo、R2 精确门均未启用/未完成；LATEST 与冻结矩阵对
>   CCB-20261211-003/1.92 的状态登记存在待对账文字，**G2 未冻结**。
> - SolverCore 尚不存在（ADR-SOLVERCORE/冻结提案均为 Draft/Proposed）；
>   这只阻断 B-002/B-003 smoke，**不阻断** B-010..B-016 的设计/契约评审。

---

## 0. 术语、范围与现状对照

### 0.1 术语消歧

| 名称 | 现状（公开事实） | 本 AIRR 的位置 |
|---|---|---|
| **v1 产品写路径** | `LubanFeatureRpcInterface` FeatureOp；产品默认；`getFeatureTree` 是唯一产品树 | **不变**；本 AIRR 不改变 v1 默认 |
| **FeatureOp v2 信封** | `luban-cad/packages/shared/src/modeling/feature-op-command.ts` 的 `FeatureOpCommandV1`/`FeatureOpGroupCommandV1`/`feature-op-command/1`；**internal/test-only，不是公开 RPC** | B-010 的**计划对象**；产品化前须 C-003a + ADR/CCB/ARB |
| **`feature-executor.ts`** | shared 已导出的 contract/reference model；纯内存、`ordered-history-evaluator@1`、`feature-history-plan/v1`/`feature-history-result/v1`；不触内核/iModel/BIS/RPC/工具 | **仅参考模型**；生产不得依赖；不能作为 B-011/B-012 完成证据 |
| **产品 evaluator** | 过渡期在私有 modeling-server；目标 geometry-service；v1 仍单输出/隐式 `main`；**多输出产品 evaluator 未实现** | B-011/B-012/B-013/B-014 的**产品实现对象**；当前不存在“v2 已启用/多输出已实现” |
| **typed history/1.92** | `getHistoryTree` additive、default off；1.0.6/1.0.7 投影 default off；CCB/冻结登记状态待对账；G2 未冻结 | B-015 的**影子读面**对象；不接产品树/store；不升级能力账本 |
| **`interfaceVersion` 1.92.0** | shared 工作树；包 semver 仍 1.0.0（未对齐） | 本 AIRR **不 bump**；v2 信封不是公开 RPC 面 |

### 0.2 范围（B-010..B-016）

| 任务 | 独立工作（WBS 附录 B 语义） | 本 AIRR 归属 |
|---|---|---|
| B-010 | FeatureOp v2 信封/idempotency/base | 是 |
| B-011 | Ordered evaluator | 是 |
| B-012 | 多输出 evaluator/ports | 是 |
| B-013 | Preview/commit/planDigest | 是 |
| B-014 | EditTxn/CommandJournal/undo/receipt | 是 |
| B-015 | Typed history/projection | 是（**仅影子**） |
| B-016 | 错误模型/失败零写 | 是 |
| B-017 | 特征树编辑操作（reorder/rollback/suppress/rename/delete/…） | **否**（B-C1a，另行 AIRR） |
| B-018 | 建模编辑后端（edit/delete/copy/move body/…） | **否**（B-C8，另行 AIRR） |
| B-002/B-003 | SolverCore 2D/3D smoke | **否**（B-C5/B-C6；见 P-05/P-06） |
| B-170 | 后端集成/真栈/证据 | **否**（B-C7；由其登记证据，不写成 B-C1 执行器证据） |

- 依赖：B-010 ← B-001/X-001/C-003a；B-011 ← B-010；B-012 ← B-011；
  B-013 ← B-010；B-014 ← B-011；B-015 ← B-011/X-001；B-016 ← B-010。
- 交叉路径：`C-003b → C-003d → C-003c → C-003a → B-010 → B-011 → B-012`
  （C-003 契约 DAG；本 AIRR 不修改）。
- 单一实现 Owner：B-C1/B-C1a 重叠的 B-011..B-015 由 B1 槽位合并；禁止两人
  并行改同一 evaluator 文件。

### 0.3 非目标

- 不把 v2 信封公开为 RPC；不新增 RPC 方法/DTO/schema/迁移。
- 不产品启用 multi-output/v2/typed rows；不接产品树/FeatureTree/store。
- 不做 B-017/B-018 的特征树/建模编辑后端。
- 不做 SolverCore/几何内核新接口；不改 native op。
- 不做回填/迁移；不改变 v1 `getFeatureTree`/`getVariables`/`updateVariables`/
  FeatureOp/预览/undo 的产品语义。
- 不发布、不部署、不启用、不改变 Gate/能力账本。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

v1 产品 evaluator 是单输出/隐式 `main`，FeatureOp 缺少统一的 v2 信封
（opId/idempotency/base/planDigest/receipt）与可验证的多输出/端口语义；
preview 与 commit、事务/undo、错误零写、typed history 之间没有一条可验收的
执行链路。F1 必须在**不改变 v1 产品默认**的前提下，把 B-010..B-016 做成
可评审、可测试、可回滚的平台能力。

### 1.2 可观察验收标准（拟议，未执行）

> 以下为**拟验收条件**，不是已实现/已通过；每条都必须由实际证据登记后才可
> 标记完成。

- **A1（B-010 信封/幂等/base）**：服务端受理 FeatureOp/Group 的 v2 信封；
  同 `idempotencyKey + payloadHash` 返回原 receipt、不重复执行；同 key 不同
  payload 返回稳定 `feature-op/idempotency-conflict`；cold/stale base 在执行前
  拒绝且零写；客户端 actor 仅提示，服务端派生 actor/groupId；未知/非法字段
  fail-closed。
- **A2（B-011 ordered evaluator）**：执行严格按 `historyPosition` 顺序；
  DAG 只用于依赖/cycle/forward-reference/dirty/失效，不做拓扑重排执行；
  cycle/forward reference/重复 position 稳定失败；dirty/affected 集合可复现；
  不存在第二套求值/执行器。
- **A3（B-012 多输出/ports）**：`HistoryPort` 与 `outputs[]` 1:1；单输出恰一个
  `main`；多输出零或一个 `main`；端口 id 不由数组位置/序号派生；
  `OutputRevision` 为每逻辑输出正整数、按策略非递减，不是身份/内容哈希；
  `OutputRef` 身份不含 revision；**产品默认仍单输出**，本项只验收契约/影子
  执行器，不宣称产品多输出可用。
- **A4（B-013 preview/commit/planDigest）**：preview 与 commit 共享同一服务端
  构建器；同一被受理输入返回同一 canonical `planDigest`；preview 零副作用
  （不写设计/几何/cache/ID/journal/undo/push/ACL）；commit 携带 expected
  digest；stale/plan 变化在执行前拒绝、零写；幂等重试返回原 receipt。
- **A5（B-014 EditTxn/undo/receipt）**：一次用户动作/一组操作恰一个用户可见
  undo 项；`BriefcaseTxns` 是物理通道，`EditTxn`/CommandJournal 是协调权威；
  失败/取消零写；`onCommitted`/`onModelGeometryChanged` 是标准事件；保存/
  push 不得静默破坏用户可见 undo（X-15 仍开放）；service-side
  `insertFeature` undo 的已知限制必须显式登记，不得用“已复用”掩盖。
- **A6（B-016 错误模型/失败零写）**：稳定错误码 + op/feature/port 上下文；
  无半成功/无部分持久化；禁止 `ok:true + status=1` 假成功；失败注入负例
  有登记；客户端可诊断/可重试。
- **A7（B-015 typed history 影子）**：`getHistoryTree`/1.0.6/1.0.7 默认 off；
  `getFeatureTree` 形状/字段/顺序逐字不变；typed rows 仅影子/诊断，不接
  `useFeatureSystem.refresh`/`FeatureTree`/`store.tree`；读路径零写/零 rebuild/
  零 ID 分配；旧文档无 canonical base 时 fail-closed；无回填；不形成第二棵树。
- **A8（AI/审计边界）**：Agent/AI 只复用同一 FeatureOp/toolId/事务/审计；
  不新增第二套建模 API；破坏性操作走 HITL；本 AIRR 不新增 AI 产品入口。

### 1.3 参考证据（现状）

- `LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md` §4–§8：params 事实源、
  `historyPosition` 唯一执行序、ports/OutputRevision、preview=commit、
  EditTxn/undo、typed rows default off。
- `2026-12-11-p04-b-evaluator-plan.md`：B-010..B-018 任务语义与依赖。
- `2026-12-11-c003-shared-contract-plan.md`：C-003a–h、B-010 ← C-003a。
- `2026-12-11-p12-q-evidence-plan.md`：E0–E4、证据 schema、独立 runner。
- shared 源码锚点：`feature-op-command.ts`（internal）、`feature-executor.ts`
  （reference model）、`history-contract.ts`、`history-ports.ts`、
  `output-revision.ts`、`history-tree-read.ts`、`LubanFeatureRpcInterface.ts`
  （1.92.0 工作树）。
- **Onshape/live**：本 AIRR 未采集截图/DOM/live 证据，也不以未采集的 live
  语义作为验收/对齐声明；如后续需要 live 对照，须按 P-12 登记采集状态。
- **未采集**：无 live/真栈/性能/证据记录；本 AIRR 不提供任何已执行结果。

### 1.4 非目标（明确不做）

见 §0.3。特别地：不把 `feature-executor.ts` 当产品 evaluator；不把
`FeatureOpCommandV1` 当公开 RPC；不把 typed rows 塞进 `getFeatureTree`；
不把 preview 结果持久化；不把多输出写成产品能力。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | `EditTxn`/`BriefcaseTxns`/工具生命周期/`onCommitted`/`onModelGeometryChanged` | 标准事务/事件/工具基类 | vendored `iTwin.js` fork | 复用（不改） |
| luban-cad/packages/shared | FeatureOp v2 信封、history/ports/output-revision、typed read、reference executor | `feature-op-command.ts`（internal）、`feature-executor.ts`（reference）、`history-contract.ts`、`history-ports.ts`、`output-revision.ts`、`history-tree-read.ts` | 工作树；包 semver 1.0.0；Feature RPC 1.92.0 | 复用契约；本 AIRR 不新增公开 DTO |
| luban-cad/packages/editor | 直接编辑/IPC/能力策略/native 握手 | `EditTools`/`basicManipulationIpc`/`solidModelingIpc` | 既有 | 复用；不在本 AIRR 改动 |
| luban-cad/packages/viewer | 渲染/视图/选择 | iTwin WebGL | 既有 | 不适用/不改 |
| luban-cad/apps/web | 产品树/UI | `getFeatureTree`、`useFeatureSystem.refresh` | 既有 | 不改；typed rows 不接产品树 |
| 私有 modeling-server（仓外） | 产品 evaluator、FeatureOp 执行、CommandJournal、EditTxn、投影 | v1 evaluator；多输出未实现；1.0.6/1.0.7 default off | 私有基线 | **扩展**（B-010..B-016）；不得形成第二执行器 |
| 私有 webhook-agent（仓外） | 事件/对象存储 | — | — | 不适用 |
| imodel-native | kernel op/几何 | PSBRep/SolidKernel | 2/39 公开基线 | 仅既有 op 消费；本 AIRR 不新增接口 |
| imodelhub-services | 文档/版本/ACL/checkpoint | 官方 REST/本地 Hub | 既有 | 不适用（不写第二文档源） |
| 官方 clients/BisSchemas | BIS/schema | 官方 | — | 复用；不改 schema |
| DanQing/参考项目 | 渲染/求解参考 | — | — | 不适用 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| FeatureOp v2 信封 | shared `FeatureOpCommandV1`/`GroupCommandV1` | 已定义 opId/idempotency/base/planDigest/receipt 语义；internal/test-only | **复用 + 内部扩展** | 不新建第二信封；公开化须 C-003a/ADR/CCB | 自有 |
| ordered evaluator | 私有 MS 现有 evaluator + shared reference model | v1 单输出；reference 纯内存 | **扩展现有** | 不新建第二执行器；reference 只做语义对照 | 自有 |
| 多输出/ports | `history-ports.ts`/`output-revision.ts` | 契约存在；产品未实现 | **复用契约 + 实现扩展** | 不新建第二端口权威；多输出须 B-012 产品化决策 | 自有 |
| preview/commit | 现有 FeatureOp preview/plan 构建器 | v1 有 preview；planDigest 未统一 | **扩展现有** | preview/commit 必须同源；不新建第二预览路径 | 自有 |
| 事务/undo/receipt | `BriefcaseTxns`/`EditTxn`/CommandJournal | 标准事务/undo 通道；service insert undo 不完整 | **复用** | 不新建 undo 权威；单用户可见 undo 项 | 自有 |
| typed history/projection | 1.0.6/1.0.7 + `getHistoryTree` | default off；无回填 | **复用（影子）** | 不新建第二棵树；不产品化 | 自有 |
| 内核/几何 | 既有 PSBRep/SolidKernel op | 既有 | **复用** | 本 AIRR 不新增 kernel 接口 | 见内核许可基线 |
| AI/MCP | 既有 FeatureOp/toolId | 设计/契约 | **复用管道** | 不新增第二建模 API | 自有 |
| 参考执行器 | `feature-executor.ts` | reference model | **仅参考** | 生产不得依赖；不能作为完成证据 | 自有 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | **无新增 RPC/DTO**；typed rows 不接产品树 | 无 | 无 | jsdom/单测仅 E0；不支持 supported 声明 | 不发布 |
| shared | 复用 `feature-op-command.ts`（internal）、history/ports/output-revision；若公开化须 C-003a + 版本 bump + CCB/ARB | 无 schema 迁移；1.0.6/1.0.7 已 additive/default off | 无 | 契约/严格 parser/冻结校验 | 不发布 |
| viewer | 无 | 无 | 无 | 不受影响 | 不发布 |
| editor | 无 | 无 | 复用标准 IPC/事务；不改 native 握手 | artifact-mode 不在本 AIRR | 不发布 |
| itwinjs-core | 无 | 无 | 复用 `EditTxn`/`BriefcaseTxns`/标准事件 | 不受影响 | 不发布 |
| imodel-native | 无 | 无 | 仅既有 op；多输出/端口不是 native 接口 | 不新增 ctest | 不发布 |
| modeling-server | FeatureOp 执行/信封/多输出/事务/receipt/投影 | 复用 1.0.6/1.0.7 additive/default off；无新迁移 | 既有 kernel op | E1 StandaloneDb + E2 真栈（计划）；E3 另计 | 不发布 |
| webhook-agent | 无 | 无 | 无 | 不受影响 | 不发布 |
| hub/DanQing | 无 | 无 | 无 | 不受影响 | 不发布 |

- **版本兼容矩阵**：本 AIRR 不新增公开 RPC/schema，因此不 bump
  `LubanFeatureRpcInterface.interfaceVersion`；工作树仍为 1.92.0（包 semver
  1.0.0，未对齐）。若 v2 信封/多输出进入公开面，必须按 C-003a/C-003c +
  ADR/CCB/ARB + 兼容矩阵执行。
- **配对 PR**：shared（若契约变化）↔ 私有 backend；本 AIRR 当前只允许
  内部/测试范围，不允许配对发布声明。
- **发布顺序**：shared → backend → web；本 AIRR 不触发发布。

---

## 5. 数据/事务/安全

### 5.0 身份、历史与端口规则

- **身份**：`featureInstanceId`/`sketchId`/`RegionId`/`OutputRef`/`OccurrenceId`
  在写入时分配并持久化；读时零合成、零回填。`rowId` 是不透明行身份，不得由
  `historyPosition`/`treeIndex`/`FeatureTreeEntry.id`/`ECInstanceId` 派生。
  `FeatureTreeEntry.id`/legacy `orderKey` 只用于 v1 读投影，不是 canonical 身份/
  执行序。
- **历史**：`historyPosition` 是唯一正整数执行序；`treeIndex` 仅显示序；
  reorder 只改 `historyPosition` 并在同一 `EditTxn` 内重编号；9 类 row/5 态、
  状态优先级按 shared `history-contract.ts`；不得用 DAG 拓扑序替代执行序。
- **端口/输出**：`HistoryPort`/definition port 是唯一权威；`outputs[]` 与 ports
  1:1；`OutputRevision` 为每逻辑输出正整数、按策略非递减，不是身份/内容哈希/
  历史 revision；feature `OutputRevision` 与 1.92 `SketchOutputRevision` 是
  独立品牌，不得混用。
- **X-33/X-34 interim**：`OutputRevision` 仍寄存 `DocumentIdentity.jsonProperties`
  （X-33）；CommandJournal durable non-undoable high-water 暂存服务端 ledger
  （X-34）；两者都不是正式 schema，不得写成已迁移/已冻结。
- **AI/Agent**：只复用同一 FeatureOp/toolId/事务/审计；不新增第二套建模 API；
  破坏性操作 HITL；AI 的写/删除必须与人类同权限/同 undo/同归因。

### 5.1 数据事实源与 schema

- **数据事实源**：feature/sketch `params` 是设计事实；`HistoryRow`/ports/refs
  是持久投影/身份；几何/BRep/cache/tessellation 是派生。同一语义不得双持久化；
  投影不得复制 params。
- **schema/迁移**：本 AIRR **不新增 schema**；1.0.6（feature 投影）与
  1.0.7（sketch 投影）已是 additive/default off；不做回填/迁移；旧 1.0.5/
  1.0.6 文档保持 fail-closed（D-TR-8）。
- **旧数据 fixture**：旧库/旧文档只读回归；无 canonical base 时
  `history/read-unavailable`/`canonical-history-base-unavailable`；不得用
  `revision:0`/空 `rowsHash` 伪造。

### 5.2 事务与安全

- **事务边界**：设计 params 写入、投影维护、journal append 在同一
  `EditTxn`/事务；`BriefcaseTxns` 为物理通道；一组操作恰一个用户可见 undo；
  preview/Final/内部迁移/rebuild 不进用户 undo。
- **undo/redo**：CommandJournal 是用户可见 undo 协调权威；native undo/redo
  是物理通道；service-side `insertFeature` undo 的已知限制必须登记；
  X-15（push/autosave 与 undo）仍开放。
- **写租约/权限/限流**：沿用既有租约/ACL/rate limit；actor/groupId 服务端
  派生；客户端不得决定授权/组/归因；直改与 FeatureOp 共享同一租约/权限/
  审计边界。
- **幂等/并发**：`idempotencyKey + payloadHash` 命中返回原 receipt；同 key
  不同 payload 冲突；stale/cold base 执行前拒绝；不得重放执行。
- **密钥/日志/审计**：不写私有路径/密钥/客户数据；错误/日志脱敏；审计事件
  可归因；公共仓不得出现私有源码/证据。

---

## 6. 性能与渲染

- **性能预算**：本 AIRR **不承诺数值门槛**；B-011/B-012 的求值开销、
  preview/commit 延迟、冷重建时间必须记录 p50/p95 与规模（特征数/端口数/
  约束数），并由 P-16/CCB 设定门槛；未设门槛前不得宣称“性能达标”。
- **大模型/规模**：首切片不做大模型/分批求值保证；规模测试另立；不得用
  单例数据冒充规模证据。
- **渲染路径**：本 AIRR 不改渲染；iTwin WebGL 是唯一路径；无视觉基线。
- **hover/pick/tile/draw call**：不适用（本 AIRR 不改 UI/渲染）。若后续
  B-015 接入诊断 UI，须另立 UI AIRR/E3 证据。

---

## 7. 测试证据

> 下列为**计划验收条件**；本 AIRR 未运行任何测试/构建/StandaloneDb/真栈。

| 层 | 覆盖 | 证据（计划） |
|---|---|---|
| E0 单元/契约 | 信封/parser/幂等/base；ports/OutputRevision；错误码；planDigest | shared 契约测试；负例 |
| E1 StandaloneDb | EditTxn/undo/receipt/失败零写；投影/回读；冷重建 | 私有 backend StandaloneDb；不冒充真栈 |
| E2 真栈隔离 | FeatureOp→执行→读面→save/reopen→undo/redo→cold rebuild；失败注入 | 独立 compose project；真实 MS/iModel/addon；Q1/独立 runner |
| E3 端到端 | 本 AIRR **不声明**；无 UI/Agent 产品入口 | 若后续有 UI/Agent，另立 E3 |
| 性能 | p50/p95/迭代/内存；规模 | P-16/NS 基准；未设门槛前只记录 |
| 负例 | stale base、重复 opId、同 key 不同 payload、越权、非法 schema、读面写、失败半提交 | 红测试 ID 登记 |
| known-red | 服务端 insert undo、R2 shadow、1.92 V2 真栈等 | 显式登记；不得静默 skip |

**证据记录规则（P-12）**：

- 每条 E2/E3 必须记录 `evidenceId`、`level`、`taskId/capabilityId`、`repo/
  package`、`commitSha`（`dirty=false` 才可作为 supported 证据）、
  `bundleHash` + freeze hash、`nativeAddonDigest`（适用时）、`composeProject`、
  `ports`、`volumes/seed`、`artifactMode`（适用时）、`command/testIds`、
  `redTestIds`、`logs/screenshots/trace`、`runner/signer`、`timestamp/result`、
  `environment`。
- E2/E3 由 Q1 或独立 runner 执行并由 QA 签收；实现 Owner 不能自证。
- jsdom/单测/StandaloneDb 不能替代 E2/E3；本 AIRR 不用“E2/E3 二选一”表述：
  backend evaluator 最低 E2；若启用用户可见 UI/Agent，必须 E3。
- 旧数据 fixture 回归纳入 E2；性能仅记录、不设门（除非 Owner/CCB 另行接受）。

---

## 8. 回滚与发布

- **回滚方式**：SolverCore 无关；本 AIRR 的 v2/多输出/typed rows 全部在
  开关后 default off。回滚 = 关闭开关 + 回退 backend 交付/commit + 保留 v1
  路径；不删除 v1 evaluator。
- **数据迁移回滚**：无 schema 迁移/无回填；1.0.6/1.0.7 additive/default off；
  旧文档 fail-closed；solved cache/投影不迁移。
- **产物/镜像 provenance**：本 AIRR 不发布；若后续发布，必须按 shared →
  backend → web 配对、manifest/digest/provenance、artifact-mode 冒烟；
  不得用 dirty 工作树/bundle 作为发布证据。
- **兼容窗口**：v1 `getFeatureTree`/FeatureOp 产品面逐字兼容；1.91/1.92
  客户端兼容由 R2（default off）与配对发布承担；R2 未启用前不得宣称精确
  保护；v2 信封 internal 不进入 wire。
- **发布门**：本 AIRR 不触发 release；任何发布须独立 CCB/ARB/Release Owner
  与 Gate 条件；`verify-stack`/contract bundle `--mode release` 当前不满足
  （无关本 AIRR 的既有缺口）。

---

## 9. 评审结论（Draft）

- 复用矩阵完成：**否（草案）**。
- 跨仓影响明确：**是（草案）**；版本/配对/回滚见 §4。
- P0 例外已登记：**否**；本 AIRR 不新增例外，若后续公开 v2 信封/multi-output
  须登记 ADR/CCB/ARB。
- ADR：**条件性需要**；触发条件见头部。
- Owner 签字：**Owner Approved（2026-12-12，指令“全部批准”）**；原
  Draft/Proposed 阶段未签署（TBD）。
- 结论：**Owner Approved / 未实现**（原文 Draft / Proposed）。Owner 批准
  不替代 §11 批准前置关闭、CCB/ARB 签收与 P0-04 开工门；开工仍须各前置
  关闭。

---

## 10. 开放决策

1. FeatureOp v2 产品化时点与 v1→v2 切换（CCB/ARB）；v2 信封公开/传输形态。
2. `feature-executor.ts` 参考模型与产品 evaluator 的边界；是否长期保留
   作为 conformance oracle。
3. 多输出契约先冻结还是执行器先行；ports/OutputRevision 的产品化顺序。
4. `variableId` 是否升格 canonical 行；变量表何时脱离 JSON 表。
5. 1.0.6/1.0.7/1.92/R2 的 shadow/enforce 节奏；与产品树的 cutover 条件。
6. 服务端插入/删除/重排 undo 的语义（现有 insert 无完整 undo）。
7. `historyPosition` 与 typed rows deferred 行的产品化顺序。
8. 执行器目标位置（过渡 MS → geometry-service）与迁移窗口。
9. 性能/大模型的分批求值与取消语义；性能门槛。
10. X-33（OutputRevision 寄存）与 X-34（CommandJournal interim ledger）的
    正式 schema/迁移窗口。

---

## 11. 批准前置（必须关闭后才能开工）

| ID | 前置项 | 关闭方式/责任 | 备注 |
|---|---|---|---|
| AP-01 | Owner 指派/签字；关联 Issue/需求 | Owner/架构 | 当前 TBD |
| AP-02 | C-003a 输出可被按版本引用 | C1/C-003 | B-010 的唯一入口；不等于接口冻结 |
| AP-03 | v2 信封是否/何时公开/传输 | CCB/ARB | 公开则须 ADR + 版本 bump + 双端 |
| AP-04 | 多输出/ports 契约与产品化决策 | CCB/ARB/C1 | 本 AIRR 不宣称多输出产品可用 |
| AP-05 | service-side insert undo 限制与所选 undo 层 | B1 + Owner | 与 BLK-03 同类；不得错引 B-017 |
| AP-06 | R2 应用层门与配对发布策略 | A0/CCB | default off；未启用前不宣称保护 |
| AP-07 | 性能预算/规模门槛或显式“仅记录不设门” | Owner/CCB/P-16 | §6 |
| AP-08 | P-12 证据计划、独立 runner/QA 签收 | Q1/B1 | §7 |
| AP-09 | typed rows/1.0.6/1.0.7 的 shadow/enforce 与产品树边界 | Owner/CCB | 不接产品树；不升级能力 |
| AP-10 | 上游 AIRR 评审关闭（Sketch/Extrude/Feature-Tree） | Owner/评审 | 不影响 B-010..B-016 设计评审；影响下游 feature e2e |
| AP-11 | 确认零新增 RPC/DTO/schema/迁移；若变化，停止并走 ADR/CCB | B1/A0 | §4 |
| AP-12 | Gate/Release 复核：G0/G1/G2/G3/Stage 1/Release 不变；无产品启用 | Owner/QA | Gate 基线见头部 |

---

## 12. 不宣称

- 本文在 2026-12-12 前为 Draft / Proposed；Owner 已于 2026-12-12 批准
  （Owner Approved / 未实现）。Owner 批准不是 CCB/ARB 会签、不是开工授权、
  不是接口冻结、不是实现、不是证据验收、不是产品启用/发布。
- 不宣称 FeatureOp v2 已产品化、multi-output 已实现、typed rows 已产品化、
  `getHistoryTree` 已启用、1.0.6/1.0.7 已启用、R2 已保护旧客户端。
- 不宣称 `feature-executor.ts` 是产品 evaluator；不宣称参考模型证据可替代
  B-011/B-012 产品实现。
- 不宣称任何测试/StandaloneDb/真栈/性能/构建结果；本文未运行任何命令。
- 不宣称 v1 默认改变、能力账本变化、Gate/Stage/Release 变化；Gate 仍为
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；full=0；v1 仍是产品默认写路径**。
- 本文未修改产品代码/契约/测试/冻结记录；未 commit/push。

---

## 13. 依据（仓库相对路径）

- `docs/architecture/AIRR-TEMPLATE.md`
- `docs/architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`（DB-01..08）
- `docs/architecture/AIRR-AF-2-VARIABLE-MULTI-OUTPUT-2026-12-11.md`（Proposed）
- `docs/architecture/AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`
- `docs/architecture/AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`
- `docs/superpowers/specs/2026-12-11-c003-shared-contract-plan.md`
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（附录 B：B-010..B-018）
- `docs/superpowers/specs/2026-12-11-airr-sketch-review.md`、
  `2026-12-11-airr-extrude-review.md`、`2026-12-11-airr-feature-tree-review.md`
  （当前阻断；只读引用）
- shared 只读锚点：`feature-op-command.ts`、`feature-executor.ts`、
  `history-contract.ts`、`history-ports.ts`、`output-revision.ts`、
  `history-tree-read.ts`、`LubanFeatureRpcInterface.ts`
- 根 `CLAUDE.md`、`docs/DEVELOPMENT-RULES.md`（P0-04/P0-05/P0-10）

*Owner Approved / 未实现（原文 Draft / Proposed）；未冻结、未实现；CCB/ARB
独立会签与 §11 批准前置仍待；Gate 不变。*

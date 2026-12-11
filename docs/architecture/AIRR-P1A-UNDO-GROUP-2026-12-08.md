# AIRR — P1-A 操作组 / Undo / opId / Push 边界（S2-06）

- 标题：P1-A 操作组、一次操作一次 undo、opId/baseRevision/idempotency/receipt、
  push/autosave 边界、C7 接入产品命令
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S2-06；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`FT-11`、`FT-05`、`F-1`、`F-15-01`、`UI-05`、`SK-G08`
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/editor`、`luban-cad/packages/viewer`、私有
  `luban-backend/modeling-server`（仓外）；`itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（命令/undo/journal/RPC/schema）**。ADR-MAP-09（Owner
  2026-12-05 批准）已冻结 command/session undo/changeset 三分离、opId/baseRevision/
  idempotency/actor/groupId/receipt、一逻辑组多物理事务、一次 accept/cancel=一次
  undo、push 边界 forward-revert；ADR-G2-04 为相关依据；本 AIRR 只评审 **P1-A 产品化
  就绪性**。若改变 undo 语义/持久命令/journal schema/RPC，需要实现级 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 undo/redo/push/操作组验收必须包含 Onshape live
> 证据；FreeCAD 的 booked transaction/命令级 undo/TaskDlg abort 只作实现参考。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的特征/草图/树/Agent 操作需要可信的用户可见历史；当前产品面：

- native `BriefcaseTxns` undo 与 OpLog 两套语义；草图 v1 op 不可逆；
- C7 `applyOpGroup` 服务/RPC 存在，但普通产品命令/草图未接入；
- 20s autosave push 清空 native undo；X-15 open；
- FeatureOp 无 opId/baseChangeset/groupId/idempotency/receipt；重试可重复插入；
- 树上的单 op 可 undo，但跨草图/直改/多 op 命令无统一操作组；
- 无 per-user/session/tab undo；单写者 lease；
- CommandJournal 是持久 journal 方向（RT-02），但公共产品尚无完整 journalSeq。

**目标**：把用户可见历史统一为 **一个逻辑操作=一个 undo 单元**：

1. FeatureOp/直改/草图/变量/树操作共享 operation group；
2. 一组可含多个物理事务；失败/取消零变更、无半成功；
3. push/autosave 边界显式（forward-revert/re-anchor），不静默破坏 undo；
4. opId/baseRevision/groupId/actor/idempotency/receipt 进入命令信封；
5. 重试幂等（不重复插入/输出）；
6. per-user/session/tab undo 所有权预留（当前单写者）；
7. CommandJournal 单一持久权威；native undo 不再作为第二事实源。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| U1 | 一个逻辑操作（pattern 多实例、delete cascade、split 多输出、草图工具批、树 reorder）一次 undo 全撤销 | E0/E1/E2 |
| U2 | 失败/取消零变更；无半成功/孤儿输出/半写 journal；错误 receipt | E0/E1/E2/E5 |
| U3 | push/autosave 边界显式：forward-revert/re-anchor；不静默清空可撤销语义；冷开/重开一致 | E0/E2/E5 |
| U4 | opId/baseRevision/groupId/actor/idempotency/receipt：重试不重复；stale base 拒绝、零写 | E0/E1/E2/E5 |
| U5 | undo 所有权 per user/session/tab（单写者先，协作预留）；作者过滤；不误撤他人 | E0/E1/E2 |
| U6 | sketch v2/FeatureOp/direct edit/variables/tree 共享同一组语义；草图 v1 不可逆缺口显式关闭或登记 | E0/E1/E2 |
| U7 | preview/Final/内部迁移/rebuild 不进用户 undo；undo 恢复 ID/输出/状态 | E0/E1/E2 |
| U8 | CommandJournal 单一权威；native undo 与 journal 一致；无第二 undo 事实源 | E0/E1/E2/E5 |
| U9 | Onshape 1:1：一组操作 undo/redo、push/version 边界、操作期间取消/失败 | E3 |
| U10 | 200/1000 特征操作组/undo/redo 的延迟/内存；不阻塞事件循环 | E6（数值待批） |

**S2-06 边界**：本 AIRR 覆盖 operation group/undo/opId/receipt/push 边界；preview=
commit 由 S2-05 实现；抑制/fault 由 S2-04 实现；本 AIRR 复用其契约，不重复实现。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| 一组 undo | pattern 多实例/feature mirror/delete cascade/split 双侧/草图多步工具：一次 undo 的粒度与结果 |
| Redo | undo 后 redo 的顺序/内容/树/选择；失败/取消后的 redo |
| Push/version | 自动保存/创建版本/切换分支后 undo 是否可用；历史边界提示 |
| 草图 | 连续绘制/约束/尺寸/拖拽的 undo 粒度；取消草图是否回滚已提交子工具 |
| 失败/取消 | 部分失败/取消是否留半成品；错误提示/恢复 |
| 协作 | 多用户/共享文档的 undo 所有权（可采集时；否则 blocked-evidence） |

> FreeCAD 的 booked transaction、命令级 undo、TaskDlg abort、native undo 只作**实现
> 参考**；其“push/autosave 清空 native undo/桌面单用户/无 changeset”不是 Onshape
> 规范。Onshape 的 undo/redo/push 行为以 live 为准。

### 1.4 非目标

- 不实现 preview=commit（S2-05）、suppression/fault（S2-04）、ports/history schema
  （S2-01..03）；只接入其组语义。
- 不实现多写者/OT/CRDT；协作只预留 per-user/session 所有权与 server-authoritative。
- 不做配置/typed tabs/assembly/PDM；不做 checkpoint 语义变更。
- 不把 EDE 当执行器/undo 权威（D-02 A）；不新增第二 undo 事实源。
- 不批量改写旧数据；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 命令/组/ref 契约 | `FeatureOpResult`、`FeatureOpGroupResult`、`HistoryRow`、`OutputRef`；无 opId/groupId/receipt | `packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、`modeling/history-contract.ts` | 扩展 additive |
| 私有 modeling-server | 操作组/undo/OpLog/journal | C7 `applyOpGroup` 服务/RPC；CommandJournal；OpLog；BriefcaseTxns | 仓外私有 | 扩展：opId/baseRevision/idempotency/receipt/组协调 |
| 私有 modeling-server | push/autosave | 20s autosave push；native undo 清空 | 仓外私有 | 扩展：push 边界 forward-revert/re-anchor |
| luban-cad/apps/web | 命令/undo UI | `useFeatureSystem.applyOp/applyOps`、`useUndoRedo`、`useAutoPush` | `apps/web/src/modules/part-studio/` | 扩展：组/undo 粒度、边界提示 |
| luban-cad/packages/editor | 标准编辑工具/事务 | `EditTools`、`basicManipulationIpc`/`solidModelingIpc` | `packages/editor/` | 复用标准通道；不改生命周期 |
| luban-cad/packages/viewer | 显示/选择 | 装饰件/选择投影 | `packages/viewer/` | 复用；不持有 undo 事实 |
| itwinjs-core | 事务/undo | `BriefcaseTxns`、`UndoTool`/`RedoTool`、`onCommitted` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | booked 事务/命令级 undo 参考 | `Document::openTransaction/commit/abort`、TaskDlg abort | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 操作组服务/RPC | C7 `applyOpGroup` | 高（切片） | **复用 + 产品接入** | 已有组/失败回滚；未接产品命令/草图 | 自研 |
| 命令信封 | FeatureOp + ADR-MAP-09 | 中 | **扩展** | 增加 opId/baseRevision/groupId/actor/idempotency/receipt | MIT/自研 |
| 持久 journal | CommandJournal | 中-高 | **复用/扩展** | 单一持久权威；journalSeq/high-water；与 OpLog 对账 | 自研 |
| native undo | `BriefcaseTxns`/UndoTool | 高（旧） | **复用但降为通道** | 用户可见权威归 operation group；native tx 是物理事务 | MIT |
| push 边界 | `useAutoPush`/pushChanges | 中 | **扩展** | forward-revert/re-anchor；不静默清空语义 | 自研 |
| 直改工具 | `EditTools`/basicManipulationIpc/solidModelingIpc | 高 | **复用** | 标准通道；同一组/undo 语义 | MIT |
| 草图 v2 | `applySketchEdit` 一 EditTxn | 中-高 | **复用/扩展** | 已有组语义；接入用户可见组/undo | 自研 |
| 草图 v1 | `updateSketch` 逐工具事务 | 中 | **兼容/登记** | 不可逆缺口 X-05；v1 逐步退出 | 自研 |
| 参考实现 | FreeCAD booked tx/命令级 undo/TaskDlg abort | 中 | **仅参考** | 借组/取消模式；不借桌面/无 changeset/push 清 undo | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

**Undo/组语义要点**：

- 用户可见权威 = operation group/CommandJournal；native tx/OpLog 是物理事务/证据，
  不得形成第二用户 undo。
- 一逻辑组可含多个物理事务（pattern 多实例、delete cascade、split 多输出、草图
  多步工具）；一次 accept/cancel=一次 undo；失败/取消零变更、无半成功。
- opId 唯一；baseRevision 必须匹配；groupId 关联物理事务；actor 归因；idempotency
  重试返回同一 receipt，不重复插入/输出。
- push/autosave 边界：forward-revert 或显式 re-anchor；不得静默把用户历史变成不可
  撤销；冷开/重开后 journal/undo 状态一致。
- preview/Final/内部迁移/rebuild 不进用户 undo；undo 恢复 ID/输出/状态；redo 对称。
- per-user/session/tab 所有权：单写者先实现；协作预留 server-authoritative；作者
  过滤；不误撤他人。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive opId/groupId/actor/idempotency/receipt/命令组 DTO；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 组/undo/redo/边界提示；草图/树/对话框接入；不新增 undo 权威 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| editor | 标准工具/事务接入组语义；不改生命周期 | 无 | 无 | 回归 + 真栈 | 同批 |
| viewer | 显示/选择；不持有 undo 事实 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 复用 BriefcaseTxns/UndoTool；预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | 组协调/命令信封/journal/receipt/push 边界 | journal/命令字段；schema ADR | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | changeset/push 语义不变 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web（editor 如变同批）；RPC bump/契约冻结/接口矩阵
  同 PR；未配对不得更新冻结清单。
- **兼容**：旧客户端忽略新增字段；旧 native undo/OpLog 路径保留；新写入要求新
  backend；不批量改写。
- **发布**：本 AIRR 不发布；组/undo 启用需 CCB/release owner + 真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params` 是设计事实；CommandJournal/OpLog/operation
  group 是命令/审计；undo 状态是用户历史投影；几何是派生。
- **schema/迁移**：新增 opId/groupId/actor/baseRevision/idempotency/receipt 字段/
  journal 记录；旧 OpLog/native undo 兼容；未知版本 fail-closed；旧 fixture。
- **事务边界**：一逻辑组可含多物理 EditTxn；commit/cancel 组级；失败零变更；preview/
  Final 零写；push 后 forward-revert/re-anchor；冷开一致。
- **幂等/重试**：opId+baseRevision+groupId+receipt；重复请求返回同 receipt/结果；
  stale base 拒绝；不重复插入/输出。
- **权限/租约/审计**：写租约/ACL/限流；actor 归因；per-user/session/tab 所有权
  （单写者先）；日志不含几何/私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05（草图 op 不可逆）/X-11/X-15（push 清 undo）按
  既有登记，本 AIRR 目标关闭/收敛 X-15。

---

## 6. 性能与渲染

- 组/undo/redo O(ops)；journal 追加；push 边界不触发全量 rebuild；不阻塞事件循环。
- 200/1000 特征操作组/undo/redo 的延迟/内存；数值/机器/fixture 待 Owner 批准；
  本 AIRR 不写数字。
- 渲染：undo/组不进入渲染管线；viewer 仅显示状态；无视觉基线变更。

---

## 7. 测试证据

- **单元/契约**：opId 唯一/baseRevision/groupId/actor/idempotency/receipt；组嵌套/
  取消/失败；native tx 与 journal 一致；author 过滤。
- **StandaloneDb**：FeatureOp/直改/草图 v2/变量/树操作的组；一次 undo/redo；
  push/冷开；旧 native undo/OpLog fixture；失败零写。
- **真栈 e2e**：pattern 多实例/delete cascade/split 多输出/草图多步/树 reorder
  一次 undo；redo；push/version 边界；协作预留；worker/native。
- **Onshape live 1:1**：一组 undo、redo、push/version 边界、草图工具粒度、失败/
  取消、协作所有权；E3。
- **失败注入**：半成功/半写 journal、重复请求、stale base、取消/超时、push 中
  undo、作者冲突；零写/fail-closed。
- **known-red/残余**：native undo 与 OpLog 两套、push 清 undo、草图 v1 不可逆、
  C7 未接产品、无 per-user undo。

---

## 8. 回滚与发布

- **回滚方式**：组/undo 信封 flags 恢复 off；旧 native undo/OpLog 路径保留；不删
  数据。
- **数据迁移回滚**：journal/命令字段迁移前 backup/manifest；旧记录只读；不批量
  改写；无 schema downgrade；失败 fail-closed。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；组/undo 启用需 CCB/release owner + 真栈 + live。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**待采集/复核**（见 §1.3；未 accepted 前不得标 `F`）
- P0 例外：**无新增**；X-05/X-11/X-15 按既有登记
- ADR：**需要**（命令/journal/RPC；ADR-MAP-09 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. 用户可见 undo 权威：operation group/CommandJournal vs native BriefcaseTxns 的
   最终映射；X-15 的关闭方式。
2. push 边界：forward-revert vs re-anchor；autosave 20s 的语义。
3. C7 接入产品命令/草图的顺序；v1 草图逐步退出与迁移。
4. opId/baseRevision/groupId/actor/idempotency/receipt 的 schema/API。
5. per-user/session/tab undo 所有权与协作预留；单写者 lease。
6. 组嵌套/取消/失败/超时；与 preview/Final/S2-04 状态的交互。
7. Onshape 1:1 的 undo/redo/push/version 行为与证据。
8. RPC bump 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称一次操作一次 undo、opId 幂等、push 边界、per-user undo 已完成；只请求实现。
- 不宣称 FreeCAD 的 booked tx/命令级 undo/无 changeset 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。

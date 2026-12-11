# AIRR — P1-A 历史编辑：插入/删除/重排/Rollback/Final（S2-03）

- 标题：P1-A 历史编辑（任意 insert/delete/reorder、rollback cursor、Final、paused
  regeneration、依赖守卫）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S2-03；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`FT-02`、`FT-03`、`FT-04`、`FT-05`、`FT-07`、`F-1`、`F-15-01`
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（历史编辑语义/schema/RPC）**。ADR-MAP-08（Owner 2026-12-05
  批准）已冻结 historyPosition/insert/delete/reorder/rollback/Final/paused 的方向；
  ADR-MAP-09（命令/undo）、ADR-G2-05（history-ordered）为相关依据；本 AIRR 只评审
  **P1-A 历史编辑实现就绪性**。新增持久字段/RPC 需实现级 ADR/schema 附录。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的树/回滚/Final 验收必须包含 Onshape live 证据；
> FreeCAD 的 Tip/MoveFeatureInTree/rollback 交互只作实现参考（其“Tip 之后仍全量
> 重算/显示”不一定等价 Onshape）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的特征树/历史需要可编辑；当前产品面：

- 插入永远 append（`nextOrder=last+1`）；无 insert-at-position；
- 删除 tail-only（单 body 链尾/每 body 链尾）；中间删除不可用；
- reorder RPC 存在，但 UI 无入口；纯链非恒等排列被依赖守卫拒绝；
- rollback 只是 `aria-hidden` 装饰条；无执行游标、无 Final 预览、无 paused
  regeneration；
- 抑制为 boolean；NEW-body/boolean 抑制冻结旧几何，不按 Onshape 语义重算下游；
- `feature-executor.ts` 参考模型已实现任意 insert/delete/reorder/rollback/
  suppression/fault 语义，但文件头明确 **reference model only；生产写路径不得依赖**。

**目标**：把历史编辑语义落地为 S2-03 的产品能力（默认 off/隔离真栈先行）：

1. **任意位置 insert**（受依赖守卫）；
2. **删除**：有消费者时拒收或显式级联；中间删除；
3. **reorder**：依赖仍向后才提交；否则零写；
4. **rollback cursor**：按位置裁剪执行/输出，保留行与 params；
5. **Final**：预览完整结果（不改变 rollback 状态）；
6. **paused regeneration**：暂停/恢复重建；
7. **编辑特征回滚到创建状态**（edit-to-creation）；
8. 一个用户动作=一个 undo（与 S2-06 协同）。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| R1 | insert-at-position 可把特征插到任意合法前驱之后/指定位置；依赖边仍 producer→consumer；失败零写 | E0/E1/E2 |
| R2 | 删除中间特征：有消费者时默认拒收；显式 cascade 同组删除消费者/清理边；无静默改指 | E0/E1/E2/E5 |
| R3 | reorder：仅当所有依赖仍向后时提交；否则零写并返回结构化错误；`rowId`/`featureInstanceId`/outputs 不变 | E0/E1/E2 |
| R4 | rollback cursor：按 historyPosition 裁剪 active prefix；后缀行/params 保留；非 active 输出不可消费；Final 预览完整结果且不改变 cursor | E0/E1/E2/E5 |
| R5 | 编辑某特征回滚到其创建状态（active prefix 到该行为止）；编辑完成后恢复；不伪造历史 | E0/E1/E2 |
| R6 | paused regeneration：暂停时 dirty 不执行/预览受限；恢复后只算脏闭包；状态可审计 | E0/E1/E2/E5 |
| R7 | 依赖/cycle/scope fail-closed：前向边/自边/循环/跨 scope 源拒绝；无隐藏 cache 读 | E0/E1/E2 |
| R8 | 一次 insert/delete/reorder/rollback 操作=一个 undo；push/冷开/重开后 historyPosition/输出一致 | E0/E2/E5 |
| R9 | 树 UI：插入落点/删除禁用/重排拖拽/回滚条/Final/暂停 的 Onshape 1:1 行为 | E3 |
| R10 | 200/1000 特征 insert/delete/reorder/rollback 的 p50/p95；dirty 闭包/冷开 | E6（数值待批） |

**S2-03 边界**：本 AIRR 覆盖 insert/delete/reorder/rollback/Final/paused/edit-to-
creation；**suppression 级联/fault/preview=commit/undo 组**由 S2-04..S2-06 实现。
本 AIRR 需要 S2-01 schema 与 S2-02 ports 已就绪；未就绪前只能做参考/测试，不产品化。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| Insert | 特征列表插入落点/菜单/拖拽；什么前驱/后继可用；失败提示；树顺序 |
| Delete | 有消费者/多 body/跨 body 的删除行为；级联/保留/依赖提示；undo |
| Reorder | 拖拽/菜单重排的可用条件、依赖守卫、失败提示、树/执行顺序 |
| Rollback/Final | 回滚条位置/拖动/吸附；Final 预览；编辑特征回滚到创建状态；恢复 |
| Paused regeneration | 暂停/恢复的入口、状态、dirty 计算、预览/错误、undo |
| 树状态 | 名称/图标/status/suppressed/rollback-clipped/faulted/pending 的显示 |
| Undo/持久化 | 一组历史操作=一次 undo；push/冷开/重开后树/结果一致 |

> FreeCAD 的 `Tip`（回滚游标）、`Body::insertObject/removeObject`、
> `MoveFeatureInTree`、Group 顺序、Suppressed 只作**实现参考**；其
> “Tip 之后仍重算/显示”、拖拽/菜单语义、错误文案不得直接当 Onshape 规范。
> Onshape 的 Final/暂停/回滚行为以 live 为准。

### 1.4 非目标

- 不实现 suppression 级联/fault/preview 共享 plan/undo 组（S2-04..06）；本 AIRR 只
  定义其接口依赖。
- 不实现配置/typed tabs/assembly；不做多用户并发。
- 不把 `feature-executor.ts` 参考模型直接产品化；产品实现仍须私有 backend +
  AIRR/ADR。
- 不批量改写旧数据；不做 schema downgrade；不新增第二执行/undo 权威。
- 不宣称 P1-A/Phase 1/Gate/Stage 完成；不 commit/push/release。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 历史编辑契约 | `HistoryRow`、`historyPosition`、`validateHistoryRows`、reorder helper、rollback/fault/pending | `packages/shared/src/modeling/history-contract.ts` | 复用语义；RPC 投影扩展 |
| luban-cad/packages/shared | 参考执行器 | `feature-executor.ts` 任意 insert/delete/reorder/rollback/suppression/fault、preview=commit plan | `packages/shared/src/modeling/feature-executor.ts` | **仅参考**；不得生产依赖 |
| 私有 modeling-server | FeatureService/planner/求值 | `FeatureService`、`FeatureDrives`、`preEvaluateDirty`、`orderKey`、tail-only 删除 | 仓外私有 | 扩展：historyPosition/编辑/DAG 守卫 |
| 私有 modeling-server | 事务/undo/CommandJournal | EditTxn、OpLog、CommandJournal、C7 操作组 | 仓外私有 | 复用/扩展；一组一 undo 依赖 S2-06 |
| luban-cad/apps/web | 树 UI | `FeatureTree`、`useFeatureTree`、`useFeatureSystem`、拖拽/菜单 | `apps/web/src/modules/part-studio/` | 扩展：插入/删除/重排/回滚/Final/暂停 |
| luban-cad/packages/viewer | 显示/选择 | 装饰件/body 显示 | `packages/viewer/` | 复用；不持有历史事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | Tip/插入/删除/重排参考 | `Body::insertObject/removeObject`、`MoveFeatureInTree`、`Tip`、Group 顺序、Suppressed | `D:\Github\FreeCAD` | **仅实现参考**；不借 GeoId/orderKey 语义 |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| historyPosition/依赖守卫 | `history-contract` validators/reorder helper | 高 | **复用语义 + 产品实现** | 已有唯一位置/前向边/环/端口校验；不造第二套 | MIT/自研 |
| 参考编辑语义 | `feature-executor.ts` | 高（参考） | **仅参考** | 任意 insert/delete/reorder/rollback/suppression 已编码；文件头禁生产依赖 | MIT（工具） |
| 插入/删除/重排执行 | 私有 FeatureService/FeatureDrives | 中 | **扩展** | 现 append/tail-only；需 historyPosition/DAG 守卫/事务 | 私有/自研 |
| Rollback/Final | 现有 Tip 近似；FreeCAD Tip | 中 | **新实现** | 产品无 cursor/Final；Onshape live 规格 | 自研/参考 |
| Paused regeneration | 无等价 | 低 | **新实现** | Onshape 特有；需 dirty 队列/状态/UI | 自研 |
| Edit-to-creation | 无等价 | 低 | **新实现** | 编辑回滚到创建状态；与 active prefix/undo 协同 | 自研 |
| 删除级联 | 参考模型 consumer-cascade | 中 | **扩展** | 有消费者拒收/显式 cascade；同组事务 | 自研 |
| 树 UI | 现有 FeatureTree/useFeatureTree | 高（旧 UI） | **扩展** | 插入/删除/重排/回滚/Final/暂停；不新增选择权威 | MIT |
| 参考实现 | FreeCAD Tip/insert/remove/MoveFeatureInTree | 中 | **仅参考** | 借交互/工程模式；语义以 Onshape 为准 | LGPL/需 Legal（不复制） |
| EDE | 关系存储/通知 | 中 | **仅存储/通知** | D-02 A；执行权威仍是 ordered evaluator | MIT |

**历史编辑语义要点**：

- `historyPosition` 唯一语义；insert/reorder 改变位置，不改变 `rowId`/
  `featureInstanceId`/outputs；`treeIndex` 只做显示投影，不得重排执行。
- 依赖边 producer→consumer；insert 必须让所有依赖仍向后；reorder 仅在依赖仍向后
  时提交；前向/自边/循环/跨 scope fail-closed，零写。
- delete：默认拒绝有消费者的行；显式 cascade 同组删除/清理 overlay/edges；
  不得静默改指或留下孤立端口。
- rollback cursor：按位置裁剪 active prefix；后缀行/params 保留，rank 为
  `rollback-clipped`；“Final”只读预览完整结果，不改变 cursor；非 active 输出
  不可消费，last-healthy 不可作为 current。
- edit-to-creation：编辑某特征时 active prefix 到该行；完成后恢复；不得修改历史
  身份/顺序。
- paused regeneration：暂停期间 dirty 不执行/预览受限；恢复只算脏闭包；状态可审计。
- 一组操作=一次 undo（S2-06 实现）；push/autosave 边界显式；冷开一致。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive 历史编辑 DTO/命令/状态；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 树插入/删除/重排/回滚/Final/暂停 UI；依赖提示/失败态 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 显示/选择；不持有历史事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | 历史编辑执行/依赖守卫/rollback cursor/Final/paused | 持久 historyPosition/cursor 字段/关系；schema ADR | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧客户端忽略新增字段；旧 append/tail-only 路径保留；旧 orderKey 显式
  映射；不批量改写。
- **发布**：本 AIRR 不发布；历史编辑启用需 CCB/release owner + 真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params` 是设计事实；`historyPosition`/`rowId`/
  `treeIndex`/cursor 是持久投影/状态；几何/cache 是派生；树是 projection。
- **schema/迁移**：新增 historyPosition/cursor/paused 状态字段/关系；旧 orderKey
  只在唯一全序时映射；旧 append/tail-only 行为只读/兼容；未知版本 fail-closed；
  旧 fixture；不批量改写。
- **事务边界**：一次 insert/delete/reorder/rollback 与相关输出/边在同一 EditTxn；
  失败零变更；preview/Final 零写；paused 只改状态不写几何；undo 恢复 cursor/
  historyPosition/输出。
- **依赖/缓存**：DAG 只做依赖合法性/cycle/dirty closure；执行按 historyPosition；
  禁止隐藏 cache 读；source edit/pull/native undo 失效；冷开确定。
- **权限/租约/审计**：沿用写租约/ACL/限流；真实用户归因进入 changeset/OpLog/
  audit；日志不含几何/私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- insert/delete/reorder O(rows+edges)；rollback 只算 active prefix；paused 只跳
  执行，不做全量 rebuild；dirty 闭包按显式边。
- 200/1000 特征 insert/delete/reorder/rollback/paused 的 p50/p95；数值/机器/
  fixture 待 Owner 批准；本 AIRR 不写数字。
- 渲染：树/回滚条/Final 预览为 UI；viewer 不持有历史事实；无视觉基线变更。

---

## 7. 测试证据

- **单元/契约**：insert 位置/依赖向前/前向边/自边/环/跨 scope；delete 有消费者
  拒收/cascade；reorder 仅依赖向后；rollback clip/Final；paused；edit-to-creation；
  rowId/historyPosition/treeIndex 分离。
- **StandaloneDb**：单 body/多 body 链的中间 insert/delete/reorder；rollback/
  Final；paused/恢复；旧 append/tail-only fixture；undo/冷开；零写负例。
- **真栈 e2e**：树 UI 插入/删除/重排/回滚/Final/暂停；push+整开重读；依赖守卫
  提示；一组=一次 undo；worker/native。
- **Onshape live 1:1**：insert 落点/delete 依赖/reorder 守卫/rollback/Final/
  paused 的 UI 与行为；E3。
- **失败注入**：前向边/循环/缺失源/跨 scope/非 active 消费/端口缺失；零写/
  fail-closed；pause 中 edit；undo 边界。
- **known-red/残余**：append/tail-only、rollback 装饰、reorder 无 UI、suppression
  冻结旧几何、config/typed tabs 未完成。

---

## 8. 回滚与发布

- **回滚方式**：历史编辑 flags 恢复 off；旧 append/tail-only 路径保留；不删数据。
- **数据迁移回滚**：迁移前 backup/manifest；旧 orderKey/append 行为只读；不批量
  改写；无 schema downgrade；失败 fail-closed。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；产品启用需 CCB/release owner + 真栈 + live 证据。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**待采集/复核**（见 §1.3；未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（历史编辑 schema/RPC；ADR-MAP-08 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. insert 位置语义：sketch/plane/variable 行与 feature 行的插入规则；legacy 链。
2. delete 消费者策略：默认拒收 vs 显式 cascade vs 进入 missing-ref fault 的边界。
3. reorder 纯链非恒等排列：Onshape 的实际可用条件与错误提示。
4. rollback cursor 持久化：文档级/workspace 级；与 config/dirty 的关系。
5. Final 预览：缓存/零副作用/失败 receipt；与 preview=commit 的关系。
6. paused regeneration：状态持久化/恢复/错误/undo；与 autosave/push 的边界。
7. edit-to-creation 与 undo 组/CommandJournal 的交互。
8. RPC bump 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称任意 insert/delete/reorder、rollback/Final、paused 已完成；只请求实现。
- 不宣称 FreeCAD 的 Tip/append/tail-only 行为是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。

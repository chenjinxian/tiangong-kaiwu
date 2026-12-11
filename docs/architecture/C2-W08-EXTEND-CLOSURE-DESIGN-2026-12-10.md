# C2-W08 Extend 闭环阻塞：Draft 设计与选项分析（2026-12-10）

> 状态：**Draft design / review input；不是 ADR 批准、不是实现授权、不是测试/
> 证据、不是产品启用、不是 Onshape 1:1；不改变 Gate/Stage/release。**
> 本文件只新增设计；未改代码、shared 契约、默认值、能力账本、freeze/bundle；
> 未 commit/push。所有“提议测试”均为 **NOT RUN**。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。** 许可项（ACIS/TrueForm/STEP/healing/GPL/libslvs）
> 保持 blocked。

---

## 0. 摘要（评审先读）

### 0.1 已确认缺陷

`C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md` Cell 3 已证明（×3）：

- Extend 的几何结果正确：源端点移到边界交点（≤1e-6），被移动端点 vertex ID
  保留，未移动端点不动，约束前后为 0；每次交互 1 个 `applySketchEdit`
  （`updateEntity`）。
- 但严格 output 仍为 `unavailable` / `under-constrained`、**0 regions**、
  `outputEligible=false`；Extrude 0 个 Region chip、0 `applyFeatureOp`。
- 原因之一：v2 面域闭环只由**持久共享顶点身份**闭合
  （`startVertexId === endVertexId`；坐标重合永不闭环）。Extend 按设计只
  `updateEntity`，不创建与边界的共享身份。

### 0.2 本设计补充的两个关键事实（不得忽略）

1. **W-08 Extend Cell 3 的 output 为 `under-constrained`（0 约束）**：
   即使 Extend 创建了共享身份，按现行 output 规则仍不可下游消费
   （`outputEligible=true` 只在 `solveStatus=solved` 时为真，见
   `sketch-ir.ts` 的 `createSketchOutput`/`validateSketchOutput`）。因此
   “Extend 闭合 → regions=1 → 拉伸”的 oracle 必须使用 **solved** 夹具，
   否则无论闭环与否都只会得到 0 regions。
2. **W-08 Cell 3 的边界线两端伸出于两条竖线之外**（边界 x≈±6，竖线 x≈±5）：
   两个交点是边界线的**内部点**。若按“在交点分割目标线并共享顶点”实现，
   每个交点会成为 3 条开放边的交汇点；shared 装配器对 degree>2 明确
   `sketch/profile-branching` fail-closed，不会产生中央矩形 Region。
   因此“Extend 到跨越边界自动闭合矩形”的 oracle 不是单纯共享身份能成立的；
   要么边界端点就是延伸交点（端点合并），要么在 Extend 后显式 Trim 掉
   边界外伸段，要么改 profile 闭环/分支语义（本轮不建议）。

### 0.3 推荐（非批准）

- **推荐 A 家族，分两级**：
  - **A1（首选，第一切片）——端点身份合并**：当延伸交点落在边界 line/arc 的
    **端点**（容差内）时，源端点 `updateEntity` 到该端点，并在**同一批次**用
    既有 `mergeVertices` op 把源端点与边界端点合并为**同一个持久
    `SketchVertexId`**。目标实体不分割、不删除；约束由 merge 语义显式重绑；
    0 新约束；目标 entity ID 与 Region 签名稳定。
  - **A2（条件性后续，默认不自动执行）——内部交点分割目标**：仅当交点严格在
    边界 line/arc 内部时，删除目标线/弧（约束先显式删除）；用两条新 line/arc
    通过 `vertexAttachments` 共享源端点；目标原端点尽量经 co-owner 保留。
    这会产生 T-junction（degree 3），**本身不产生 Region**，且目标 entity ID/
    约束/Region 签名发生破坏性变化。A2 不是“自动闭合成面”的承诺。
- **B（仅加 coincident + 接受 coincidence 闭环）拒绝**：需要改 shared 闭环
  语义/output/extractor/版本与迁移，违反 C13 Owner 方向（持久共享身份闭环），
  且 point-on-line coincidence 不能把端点固定在交点；须重开 C13 裁决。
- **C（不自动闭环，文档/UX 限制）** 作为 A1 未获批时的保持状态；可配合
  **D-b（显式 Merge/Close 工具，复用既有 `mergeVertices`）** 让用户手动闭环。
- **D-a（目标不分割、引入持久 on-curve 顶点）** 是未来若要同时支持内部交点/
  圆边界且保留目标身份的方向；需要 design schema/op/extractor/Region 签名/迁移，
  本轮不做。
- **不宣称 Onshape 1:1**：Help 与 SK-E02 live 证据均未采集“Extend 是否自动
  加 coincident、是否分割目标、闭环如何形成”。

### 0.4 裁决点（摘要）

1. Extend 是否允许**自动**做顶点身份合并（A1），以及 merge survivor 策略；
2. 内部交点是否允许**自动**分割目标（A2）或必须显式确认/暂不支持；
3. 是否维持 C13 的“只按持久共享顶点身份闭环”（推荐维持；B 需重开）；
4. 是否接受 A1 必须 tombstone 一个端点身份（源或目标），以及下游引用
   fail-closed/report 口径；
5. D1 修复的排期与 A2 的真实栈验证次序；
6. W-08 Extend Cell 3 oracle 的修订（端点边界或 Extend+Trim），以及 solved
   夹具；
7. `mergeVertices` 在 web builder 的暴露与 CCB/接口冻结记录；
8. Onshape SK-E02 live 采集与任何 1:1 声明的门。

---

## 1. 事实与证据

### 1.1 W-08 证据事实（只读）

| # | 事实 | 证据 |
|---|---|---|
| W1 | Extend 几何正确、端点 vertex ID 保留、0 新约束、每次 1 个 `updateEntity` 批次 | `docs/architecture/C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md` §2.2/§2.5；`docs/architecture/C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md` §6 |
| W2 | 严格 output `unavailable`/`under-constrained`、0 regions、outputEligible=false；Extrude 无 Region | 同上 §6 |
| W3 | v2 闭环只按持久共享顶点身份；“坐标重合不闭环”（shared parser 注释与装配器） | `luban-cad/packages/shared/src/modeling/sketch-ir.ts`（`sharedOwners` 注释、`classifySketchProfileChains`、`assembleSketchProfileChains`） |
| W4 | degree>2 明确 `sketch/profile-branching` fail-closed | 同上 `assembleSketchProfileChains` |
| W5 | `outputEligible` 只在 `solveStatus=solved` 时为真；under-constrained output 不可下游消费 | 同上 `createSketchOutput`/`validateSketchOutput` |
| W6 | W-08 Cell 3 的边界线跨出竖线（±6 vs ±5），交点为边界内部点 | `luban-cad/apps/web/e2e/sketch-v2-trim-split-extend.spec.ts`（`EXTEND_BOUNDARY_LEFT/RIGHT`、`EXTEND_LEFT/RIGHT_TOP`） |
| W7 | Split 共享端点矩形被 MS 稳定拒绝 `sketch/entity-in-use`（`entityInUseByDraftAttachment`），零写；D1 开放 | `docs/architecture/C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md` §4.3/§8.1 |
| W8 | 工具 gate/单一写路径/一次批次=一次 undo/失败零写口径 | W-08 证据 §1.2/§1.3/§3；ADR Draft `ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md` |

### 1.2 v2 闭环与共享身份模型

- 设计模型已支持共享顶点：`SketchVertex.sharedOwners`（canonical 排序、无重复、
  不含 lineage owner）、`entity.vertexIds` 与 owner 双向一致；旧单 owner 行
  canonical JSON/designHash 不变。证据：
  `docs/architecture/ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md`
  §1.1/§4.4；`sketch-ir.ts` 的 `parseSharedVertexOwners`/v2 vertex parse。
- 闭环只按 `startVertexId === endVertexId`；近重合不同 ID → open wire +
  `sketch/profile-near-miss`；不得按显示/几何容差闭合。证据：`sketch-ir.ts`
  `classifySketchProfileChains`/`assembleSketchProfileChains`；
  `ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md` §6.1/§6.2。
- degree>2 → `sketch/profile-branching`；开放 wire/自交/退化/分支不产 Region。
  证据：同上 §6.1/§6.4。
- Region 身份是 `RegionId + signature`（signature 由 edge token 的
  `(sourceStableId, direction, loopRole)` 派生，不含 area/index/centroid）。
  证据：`docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`；
  `SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`；`sketch-ir.ts`
  `computeSketchRegionSignature`。
- 下游消费要求 `solved + valid + outputEligible + hash match`；under-constrained
  output 只能保留记录、不能用于拉伸。证据：`sketch-ir.ts`
  `isSketchOutputDownstreamConsumable`/`consumeSketchOutput`/
  `validateSketchOutput`；W-08 证据 §6。

### 1.3 v2 编辑 op 与批次事实（1.90.0 工作树）

| op | 事实 | 对 Extend 闭环的作用 |
|---|---|---|
| `createEntity` | 可选 `vertexAttachments`（`vertex`/同批更早 `draftVertex`）；角色必须合法且不重复；位置须与 target nominal 在 `geometricClosureTolerance` 内 | A2 分割目标时，新段可附着到源端点 |
| `mergeVertices` | `survivingVertexId` + 非空/唯一/不含 survivor 的 `sourceVertexIds`；source tombstone、不复用、无 alias；同批重写 `vertexIds` 与约束/尺寸 binding；位置须一致；同实体双 role 拒绝 | **A1 的核心**；无需新 op |
| `transferVertexLineage` | 显式把 shared vertex 的 lineage root 转给既有 co-owner；不移动几何；同批须先 transfer 再 delete 旧 root | A2 保留目标共享端点/圆心时使用 |
| `deleteEntity` | 被约束/外部引用拒绝（`sketch/entity-in-use`）；无隐式级联 | A2 退役目标前先删约束 |
| `updateEntity` | 只能同 kind 名义几何；共享顶点移动须所有 owner 同批且位置一致；新实体附着到被移动 shared vertex 会按 incomplete 拒绝（类别级私有批次语义） | A1/A2 源端点移动；A2 限制源端点非共享 |

证据：`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
（`SketchEditVertexAttachmentV2`、`SketchEditOpV2`、`transferVertexLineage`）；
`luban-cad/packages/shared/src/rpc/v2-fields.ts`
（`SKETCH_EDIT_OP_KEYS`、caps/parser）；`C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`
§1.1/§1.2；`C13-REGION-SHARED-VERTEX-IMPLEMENTATION-EVIDENCE-2026-12-09.md` §1.1。

### 1.4 现有 Extend 实现（v1/v2）

| 层 | 事实 | 闭环影响 |
|---|---|---|
| v1 `internal/sketch-extend.ts` | 只改 entities 几何；无约束、无目标分割；`applyUpdate` 整表覆写 | 无共享身份概念；不能作为 v2 闭环参考 |
| v2 `internal/sketch-v2-edit-tools.ts` `planSketchV2Extend` | 线/弧源；边界 line/circle/arc；无边界自由点；交点/扫角数学；只发 `updateEntity`（共享端点 all-owner） | **不检测交点是否在边界端点；不写共享身份** |
| v2 `SketchExtendTool.ts` | 两相交互；第二击边界或自由点；一次 `applyV2Edit`；失败零写 | 交互可直接承载 A1/A2 规划 |
| v2 builder `sketch-v2-editor.ts` | 暴露 `createEntity`/`updateEntity`/`deleteEntity`/`createConstraint`/`updateConstraintDimension`/`deleteConstraint` + `transferVertexLineage`；**未暴露 `mergeVertices`** | A1 需要 web-only builder additive |
| 预览 | `previewDesign` 只做本地显示投影；不写 store/params/BIS/undo | A1 的 merge 在预览中可只显示延伸后的共享端点 |

> 注：v2 Extend planner 使用**设计名义**几何（entity geometry），不是 solved
> output；与 W-08 §8.3 的“设计名义 vs 求解输出”一致。闭环/Region 断言必须
> 同时检查 solveStatus 与 output，不能用设计名义冒充 solved。

### 1.5 私有批次语义（仓外；只作类别级/脱敏引用）

- 批次按 op 顺序应用；`updateEntity` 先写入 role 派生 nominal，随后
  `mergeVertices` 按当时的 survivor/source nominal 校验位置。因此
  “同一批次先 update 再 merge”在语义上可行（需 StandaloneDb/真栈证据）。
- `mergeVertices` 重写设计内所有引用 source vertex 的约束/尺寸 binding；
  source 行删除并 tombstone；survivor 保留 ID/lineage owner/role。
- 删除被新实体 attachment 指向的实体，即使同批更早已 transfer lineage，
  当前仍会被稳定拒绝（D1 的类别级原因）。
- 新实体附着到“本批被移动的 shared vertex”会被拒绝
  （`sharedVertexMoveIncompleteBatch` 类），因此 A2 不能用于共享源端点。
- 这些事实只用于设计可行性判断；公共仓不包含私有路径/源码/native 证据，
  实施前必须由配对真栈证据验证。

### 1.6 Onshape Help / live 证据边界

- Help 语料（`docs/research/onshape-help-analysis/sections/ps-sketch.md`
  §4.5/§5.4）只记录：
  - Extend 点线或弧，再点新端点或边界几何；无边界则止于释放点；
  - 弧可双击/拖拽自动补全到边界（示例椭圆）；
  - “延伸到第一个交点/边界”。
- 未记录：是否自动创建 coincident/point-on 约束；是否分割目标曲线；目标曲线
  的约束/身份如何处理；闭环/Region 如何形成；undo/错误文案/预览细节。
- SK-E02（Extend）在 `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
  仍为 **not-collected / not-started**；`docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`
  为 blocked/not-started。
- 结论：本设计的所有选项都是**架构选择**，不是 Onshape 1:1 复刻；任何
  “Onshape 会自动 coincident/分割/闭环”的说法必须先采集 SK-E02。

### 1.7 D1 事实（只读）

- W-08 UI e2e 的 Split 共享端点矩形用例稳定失败：
  `sketch/entity-in-use`（`entityInUseByDraftAttachment`），原因是删除校验
  按 attachment 载荷中的旧 `entityId` 判定，而不是按顶点当前 owner/共享身份/
  已转移 lineage。证据：
  `C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md` §4.3/§8.1。
- D1 的私有校验修复正在独立切片推进；本文件只读参考、不冲突。
- 对 Extend 的影响：A1 不用 `deleteEntity`，与 D1 无直接依赖；A2 若沿用
  “attach 到被删目标再 transfer/delete”的 Split 模式会被 D1 拒绝，必须改用
  不指向被删目标的 attachment 形状（见 §4.2），并在 D1 修复后复跑真栈。

### 1.8 关键推论

1. **共享身份是 v2 唯一的闭环权威**：A1/A2 都必须在设计中写共享
   `SketchVertexId`；仅加约束或仅坐标重合都不行。
2. **W-08 Cell 3 的几何形态不能被 A2 单独闭环**：内部交点分割后每个
   T-junction 有 3 条开放边，装配器 `sketch/profile-branching` fail-closed；
   不产生中央 Region。
3. **W-08 Cell 3 即使闭环也 under-constrained**：0 约束 → outputEligible=false；
   必须用 solved 夹具重新设计 oracle。
4. **A1 是最小、最不破坏身份的闭环**：目标实体/约束/Region 签名稳定；
   只改变一个顶点归属；一个批次一个 undo；不新增约束。
5. **A2 是破坏性拓扑变更**：目标 entity ID/约束/Region 签名破坏；本身不闭环；
   只能作为“分割目标后由用户 Trim”的显式操作，不能默认自动执行。
6. **B 需要重开 C13 闭环语义**：point-on-line 不能把端点锁在交点；coincidence
   闭环是 solver/约束依赖的，和“持久共享身份”是两套权威；不可取。
7. **D-a（on-curve 持久顶点）** 是同时支持内部交点/圆边界且保留目标身份的
   长期方向，但需要 design schema/op/extractor/Region 签名/迁移，远超本轮。

---

## 2. 选项对比

### 2.1 选项定义

- **A1（A-endpoint）：端点身份合并**
  - 触发：源 line/arc 的延伸交点落在边界 line/arc 的 start/end 顶点容差内；
  - 动作：源端点 `updateEntity` 到端点位置；同批 `mergeVertices` 把源端点与
    边界端点合并为同一 `SketchVertexId`；目标实体不分割、不删除；
  - 约束：merge 显式重写绑定；不新增约束；不丢失目标实体；
  - 结果：若剩余 profile 图 degree≤2 且设计 solved，则闭环、1 Region。
- **A2（A-interior）：内部交点分割目标并共享**
  - 触发：交点严格在边界 line/arc 内部；
  - 动作：删除目标约束；源端点 `updateEntity` 到交点；创建两条新 line/arc
    通过 `vertexAttachments` 共享源端点；目标原端点尽量经 co-owner 保留；
    `transferVertexLineage`（如目标为 root）；`deleteEntity` 目标；
  - 结果：T-junction（degree 3）；**本身不产生 Region**；目标 entity ID/
    约束/Region 签名破坏；需用户 Trim 掉外伸段后才可能闭环。
- **A 家族说明**：按交点位置分两个子型。端点情形下“分割”退化为**零长度
  分割**——目标不需要新段，只需把源端点与目标端点合并为同一顶点
  （`mergeVertices`），因此 A1 是 A 在边界端点处的等价最小形状，不是 B/C。
- **B：coincident + 闭环语义接受 coincidence**
  - 源端点加 coincident（point-point 或 point-on-line），扩展 shared
    profile/output/extractor 契约，使不同 vertex ID 的约束重合可作为闭环。
- **C：保持拓扑、不自动闭环**
  - Extend 只做几何；文档/UX 提示用户 Trim/Split/Merge；可配合 D-b 显式合并。
- **D-a：目标不分割，引入持久 on-curve 顶点**
  - 新顶点附着在目标曲线参数上，profile extractor 在 on-curve 顶点处切分子边；
    目标 entity/约束保留；支持内部交点和圆边界；需要新设计字段/op/extractor/
    Region 子边签名/迁移。
- **D-b：显式 Merge/Close 工具**
  - 不自动闭环；用户选择两个重合端点，用既有 `mergeVertices` 合并；无需新
    契约；身份选择由用户可见。
- **D-c：持久 vertex 等价关系（不 tombstone）**
  - 新 relation 合并两个 vertex ID 的闭环等价类；profile 用 canonical 顶点；
    第二身份层，违反 C13 单一身份方向。
- **D-d：按曲线交点/分支剪枝的 profile 提取**
  - 不要求设计顶点身份；extractor 在交点/分支处切分并剪掉 dangling 边；
    可让 W-08 Cell 3 产生中央 Region，但会产生“未 Trim 也成面”的语义，
    与 C13 明确冲突，伪 Region 风险高。

### 2.2 对比表

| 维度 | A1 端点合并 | A2 内部拆分 | B coincident 闭环 | C 不自动闭环 | D-a on-curve 顶点 | D-b 显式 Merge |
|---|---|---|---|---|---|---|
| 设计变化 | shared vertex 合并（既有 op） | 目标退役 + 两条新段 + 共享 | 新约束 + 闭环契约 | 无 | 新顶点类型/op/extractor | 用户显式 merge |
| DOF | 两变量合一；不新增约束；目标固定时源端点随之固定 | 源端点与两新段共享；目标约束删除，DOF 可能增加 | 加约束；point-line 仍可沿边界滑动 | 不变 | 增加 on-curve 参数变量 | 同 A1，但用户驱动 |
| 身份 | 一个端点 ID 存活、另一个 tombstone；目标 entity 保留 | 目标 entity + 端点 ID 退役；源端点保留；共享端点经 co-owner 尽量保留 | 两个 vertex ID 都保留，闭环靠约束 | 无共享身份 | 目标保留 + 新持久 on-curve 顶点 | 用户选择 survivor |
| undo | 一批次 = 一次设计 undo | 一批次 = 一次设计 undo | 一次约束创建 undo | 无 | 一次 op undo | 一批次 |
| 约束继承 | merge 显式重绑；不丢失约束 | 目标/其顶点约束显式删除；源约束保留；不重绑 | 新增约束；闭环依赖约束 | 无 | 目标约束保留 | merge 重绑 |
| 下游 Region | 目标 entity/edge 稳定，签名稳定；solved 时 1 Region | 目标 edge 全换，签名 churn；T-junction 无 Region | 需改 extractor；闭合状态随约束变化 | 不闭环 | 需子边签名；可闭环 | 同 A1，但用户驱动 |
| 迁移 | 无 schema；旧文档不变 | 无 schema；旧目标 ID 退役 | output/extractor 版本 + 旧 output 失效 | 无 | design schema/paramsVersion 迁移 | 无 |
| Onshape 证据 | 无（Help 未记录）；几何延伸一致 | 无；Help 未记录分割目标 | 无；Help 未记录自动 coincident | 无；Help 只记录几何 | 无 | 无 |
| 实现成本 | 低-中（web planner + builder + e2e） | 中-高（planner/arc/约束/真栈） | 高（shared/private/版本/迁移） | 低 | 很高 | 低-中（builder + 工具 UI） |
| 结论 | **推荐第一切片** | 条件性后续，不自动 | **拒绝**（除非重开 C13） | A1 未获批时保持 | 未来方向 | 低风险替代/补充 |

### 2.3 逐项分析

#### A1 端点身份合并

- **DOF**：两个端点变量合并为一个；不新增约束。若边界端点是固定/受约束的，
  源端点随之确定（这是闭环的 DOF 来源）；若边界端点自由，合并后的顶点保留
  其 DOF，源与边界一起移动。若两侧约束冲突 → solver over/failed → 零写。
- **身份**：必须选择一个 survivor。推荐策略见 §4.1；另一个端点 ID tombstone、
  永不复用。目标 entity ID 保留；目标端点若被 tombstone，其下游引用
  fail-closed（当前无跨 feature preflight）。merge 同批重写设计内 binding。
- **undo**：一个 `applySketchEdit` = 一个设计 EditTxn = 一次设计 undo；
  output 是否同 undo 取决于 `SKETCH_V2_OUTPUT_UNDO_GROUP=on`（test-only，
  产品默认 off）。
- **约束继承**：不删除约束；merge 显式重绑 source 顶点上的 binding；
  目标 entity 上的约束保留。约束数量不变（0 新约束）。
- **下游 Region**：目标 entity/edge token 不变，Region 签名稳定；若合并后的
  profile 图 degree≤2 且 solved，则闭环并产 Region。A1 是**不改变目标
  entity/edge token 的前提下**保持 Region 身份稳定的自动闭环方案（D-b 显式
  Merge 也稳定，但需要用户操作）。
- **迁移**：无 schema/paramsVersion；旧单 owner 文档不受影响；新设计已有
  `sharedOwners` 能力（1.90.0 default off）。
- **Onshape 证据**：Help 只证明“延伸到边界”；是否 coincident/共享身份未采集。
- **成本**：web planner 增加“端点检测 + merge 计划 + builder 暴露”；shared/
  private 无新契约；真实成本在 fail-closed 预检与真栈证据。

#### A2 内部交点拆分

- **DOF**：源端点移动并与两条新段共享（一个变量）；目标原端点变成新变量或
  保留共享；目标约束删除 → DOF 可能增加；若目标原为闭环的一部分，删除约束/
  替换 edge 会改变求解与 Region。
- **身份**：目标 entity ID 退役；两条新 entity ID 由服务端铸造；目标端点若
  单 owner → 退役（新顶点同坐标但新 ID）；若 shared → 可经 co-owner attachment
  保留原 ID；目标 center（arc）同理；源端点保留。
- **undo**：一个批次 = 一次设计 undo；删除的约束/目标 entity 由 undo 精确恢复。
- **约束继承**：目标 entity/其任何 vertex（含经 co-owner 命名的共享 vertex）
  的约束/尺寸显式删除并报告；源约束保留；不 rebind、不复制。
- **下游 Region**：目标 edge token 全换 → 既有 Region 签名变化/RegionId 可能
  重匹配或失效；T-junction degree 3 → `sketch/profile-branching`，**无 Region**；
  只有 Trim 掉外伸段后才可能闭环。
- **迁移**：无 schema；目标 entity ID 退役、下游引用 fail-closed；不是数据迁移。
- **Onshape 证据**：Help 未记录 Extend 分割目标/删除目标约束；自动执行很可能
  不是 Onshape 行为。
- **成本**：高于 A1；需要 arc 圆心处理、目标端点保留、约束删除、D1 复验、
  T-junction/Trim 联合 e2e。

#### B coincident + 闭环接受 coincidence

- **DOF**：point-point coincident 消耗 2 DOF 左右；point-on-line 只消耗 1，
  端点仍可沿边界滑动，不能保证停在交点。
- **身份**：两个 vertex ID 都保留；闭环由约束关系而非持久身份决定；约束可被
  删除/求解改变，Region 会随之开关；输出 vertex 行与 profile 顶点不一致。
- **undo**：加约束是一个 op；但“闭环”不是设计事实，而是提取器解释。
- **约束继承**：新增约束；若用户删除约束，闭环静默消失。
- **下游 Region**：需要改 shared `assembleSketchProfileChains`/private extractor/
  output/Region 签名；旧 output 失效；版本/迁移/CCB。
- **迁移**：output record/extractor 版本变化；需要旧 output 重建策略。
- **Onshape 证据**：Help 未记录 Extend 自动 coincident；即便有，也不能证明
  v2 应改闭环语义。
- **成本**：高；且与 C13 Owner 方向冲突。
- **结论**：**拒绝**。只有 Owner 明确重开 C13 闭环语义、且 live 证据证明
  Onshape 以持久关系而非共享身份闭环、且新契约不产生第二身份层时才考虑。

#### C 不自动闭环

- **DOF/身份/undo/约束**：全部不变；缺陷保持。
- **下游 Region**：无变化；Extend 后仍开放。
- **迁移**：无。
- **Onshape 证据**：Help 未记录闭环行为；C 是保守的“不猜”状态。
- **成本**：最低；可配合 D-b 让用户显式 Merge。
- **结论**：A1 未获批时的保持状态；必须在 UI/文档中明确“Extend 不自动闭环”，
  不得让用户误以为成功。

#### D-a on-curve 持久顶点

- 目标 entity 不变、约束保留；新顶点是目标的持久 on-curve 顶点；extractor 在
  该顶点处把目标边切分为子边；可支持内部交点/圆边界；但需要新 design 字段/
  op/vertex role/IR/solver 参数/Region 子边 ID/迁移/CCB。成本很高；本轮不做。
- **风险**：第二套顶点类型/身份；子边签名与 Region matcher；旧 output 失效；
  求解器新增参数变量；大 loop 性能。

#### D-b 显式 Merge/Close 工具

- 复用既有 `mergeVertices`；用户选择两个重合端点/期望 survivor；不自动改变
  Extend 语义；无新契约；是 C 的低风险补强，也可作为 A1 的“手动模式”。
- **成本**：web builder 暴露 + 工具/选择/预览/报告；比 A1 自动路径更容易
  HITL 与身份选择解释。
- **风险**：用户仍需理解“共享顶点身份”与“coincident 约束”的区别；不是自动
  闭环；Onshape 无对应证据。

#### D-c/D-d

- D-c 引入第二身份/等价关系，违反 C13 单一身份方向；拒绝/后置。
- D-d 让未 Trim 的交点/分支自动成面，伪 Region 与 C13 冲突；拒绝/需 ADR。

---

## 3. 推荐方案与理由

### 3.1 推荐

**推荐 A1 作为第一切片；A2 作为条件性后续且默认不自动执行；B 拒绝；C 作为
A1 未获批时的保持状态；D-b 作为低风险替代/补充；D-a 作为未来方向。**

具体：

1. Extend 在第二击命中 line/arc 边界、且交点落在边界端点容差内时，进入
   A1：同一批次 `updateEntity`（源端点，shared all-owner）+ `mergeVertices`
   （源端点/边界端点），不分割目标、不删除目标、不新增约束。
2. 交点严格在 line/arc 边界内部时，第一切片**保持当前几何 only 行为**并给出
   明确提示（“边界未在端点处，profile 仍开放；请 Trim 或使用 Merge 工具”）；
   A2 必须单独 flag、显式确认，且不承诺自动 Region。
3. 圆边界、共享源端点、degree>2 预检不通过、外部引用、退化/非有限 → 稳定
   fail-closed（或保持几何 only），不得伪造闭环。
4. 保持 C13 的持久共享身份闭环；不改 shared 闭环/output/extractor 语义。
5. 任何区域/能力/发布声明仍走 CCB；本设计不构成批准。

### 3.2 理由

- **v2 单一事实源**：A1/A2 只写设计 `SketchDefinitionV2` + 既有 edit op；
  output/Region 仍是派生；没有第二身份/第二写管道。
- **共享身份闭环**：A1/A2 都产生同一个持久 `SketchVertexId`，与 C13
  Owner 方向（D-C13-3 A）一致；B 会把闭环变成约束/solver 解释，产生第二权威。
- **C13 冻结语义**：C13 的核心不变量是“只按持久顶点身份闭环；坐标永不闭合并
  不自动 weld”。A1 完全遵守；A2 也遵守（T-junction 由装配器拒绝，不伪造）；
  B/D-d 违反。
- **不能伪造 1:1**：Onshape Help 未记录 Extend 自动 coincident/分割/闭环；
  SK-E02 未采集；A1 是架构兼容的闭环方式，不是 1:1 复刻。UI 不显示
  coincident 约束与 Onshape 可能不同（未证），必须登记为未采集差异。
- **最小破坏**：A1 目标 entity/约束/Region 签名稳定，是**自动闭环中**能让
  已存在 Region/下游引用不 churn 的方案（D-b 显式 Merge 也不 churn，但需用户
  操作）；A2 破坏目标身份，不能作为默认。
- **可验证的 solved oracle**：A1 可通过“固定边界 + 固定底边 + 共享端点”的
  夹具在两次 Extend 合并后把 DOF 降为 0（待真栈验证），从而构造
  `solved → region=1 → extrude 500` 的诚实 oracle；A2 的 T-junction 需要额外
  Trim，不能作为单步闭环 oracle。

### 3.3 明确不做

- 不自动 weld、不按坐标闭合、不把 near-miss 当闭环、不伪造 Region。
- 不新增 `trimAt`/`extendAt`/`coincidentClose` 意图 RPC。
- 不改 shared 闭环语义；不新增 design schema/paramsVersion（A1/A2 均不需要）。
- 不把 A2 当作“Extend 自动闭合”承诺；不把 W-08 Cell 3 的 BLOCKED 改成
  “产品已闭环”。
- 不宣称 A1/A2/B/C/D 任一与 Onshape 1:1。

### 3.4 需 Owner/ARB/CCB 的裁决点

| ID | 问题 | 建议（评审输入，非批准） | 批准主体 | 影响 |
|---|---|---|---|---|
| D-EC-1 | Extend 是否自动做端点身份合并（A1） | 条件批准 A1，默认 off；先预览/报告，再做产品启用 | Owner/ARB | Extend 行为/身份 tombstone |
| D-EC-2 | merge survivor 策略 | 规则：单/单 → 源端点；一 shared 一单 → shared；双 shared/degree>2 → fail-closed（或显式 Merge 工具） | Owner/ARB | 下游引用/约束重绑 |
| D-EC-3 | 内部交点自动分割目标（A2） | 第一切片不做自动；后续若做必须显式确认、单独 flag、报告目标退役/约束删除 | Owner/ARB | 目标身份/约束/Region churn |
| D-EC-4 | 是否保持 C13 身份闭环（拒绝 B/D-d） | 保持；B/D-d 需另立 ADR/重开 C13 | Owner/ARB/CCB | 闭环语义/版本/迁移 |
| D-EC-5 | Extend 是否允许 tombstone 端点身份 | 允许但必须预览/报告；外部引用 fail-closed；跨 feature preflight 未实现前登记 | Owner/ARB | 下游引用稳定性 |
| D-EC-6 | D1 修复排期与 A2 真栈次序 | A2 在 D1 修复/稳定后复验；A1 可先行 | Owner/backend owner | D1/A2 交付 |
| D-EC-7 | W-08 Extend oracle 修订 | 改为“端点边界 A1”或“Extend+Trim”；不得放松断言 | 测试/证据 owner | 证据口径 |
| D-EC-8 | `mergeVertices` web builder 暴露/冻结记录 | web-only additive；若 CCB 认为需要，更新冻结矩阵/记录 | CCB/shared owner | 接口记录（非新契约） |
| D-EC-9 | 产品启用/flag/能力账本 | 本设计不启用；默认 off；另行 CCB/release owner | CCB/Release | 发布/能力 |
| D-EC-10 | Onshape SK-E02 live 采集 | 产品/1:1 声明前必须采集；未采集只做架构实现 | 证据 owner | 1:1 门 |

---

## 4. 推荐 A 的详细设计

### 4.1 A1 端点身份合并

#### 4.1.1 触发与预检

1. 源为 line/arc（现有 v2 Extend 限制）；边界为 line/arc（circle 不进入 A1）。
2. 第二击命中边界实体，交点（射线/扫角与边界最近交点）存在且有限。
3. 交点与边界 start/end 顶点的距离 ≤ `geometricClosureTolerance`；若在容差内，
   把源端点**吸附**到该端点 nominal（不按交点浮点值留差），保证 merge 位置
   一致；否则不进入 A1。
4. 边界端点不是外部/投影实体（`externalRefId` → fail-closed）。
5. 源端点移动后，源/边界两侧的 profile 边度数预检：合并后该顶点若 >2 条
   profile 开放边 → 自动闭环 fail-closed（提示用户 Trim/显式 Merge），不得
   写入后让 output 报 branching。
6. 共享源端点：允许；按 `planSharedVertexUpdates` 对所有 co-owner 同批
   `updateEntity`；若任一 co-owner 外部/role 不可映射/位置不一致 → 零写。
7. 双 shared 端点：默认 fail-closed（避免复杂身份合并与分支）；可由 Owner
   决定是否允许或转 D-b 显式 Merge。
8. 目标边界或源为 construction/不参与 profile：A1 不做闭环（提示），或按
   产品决定 fail-closed；不得产假 Region。
9. 约束预检：merge 会重绑 source 顶点上的 binding；若某 binding 无法在
   survivor 上找到匹配 owner role → 后端/前端 fail-closed；若某约束的两个
   binding 分别指向待合并的两个顶点，合并后可能退化为同一 vertex 的重复
   binding → fail-closed，不得静默保留退化约束。
10. 目标端点若还有仅由 coincident（非共享身份）连接的其它实体，A1 只合并
    源端点与目标端点；其它连接仍是不同 vertex ID，profile 可能仍开放 →
    工具必须提示，不得宣称闭环；需要时用 D-b 显式 merge。

#### 4.1.2 survivor 策略（建议；未批准）

| 源端点 | 边界端点 | 建议 survivor | 说明 |
|---|---|---|---|
| 单 owner | 单 owner | **源端点** | 保留 Extend“被移动端点 ID 保留”的现有语义；目标端点 tombstone |
| shared | 单 owner | **源端点（shared）** | 保留既有共享链身份 |
| 单 owner | shared | **边界端点（shared）** | 保留既有共享链/root 身份；源端点 tombstone |
| shared | shared | fail-closed | 身份/分支/role 组合复杂；用 D-b 显式 Merge |
| 任一端点有外部引用/不可重绑约束 | — | fail-closed/提示 | 不做静默 tombstone |

- 不论选择，报告必须列出 survivor、tombstone 的 vertex ID、被重绑的
  constraint ID（客户端可从设计内 binding 计算）。
- 目标 entity ID 永久保留；目标端点 tombstone 不等于目标 entity 退役。

#### 4.1.3 Edit batch 形状（A1，源 end 为例）

```json
[
  { "kind": "updateEntity", "entityId": "<source>", "geometry": {
      "kind": "line", "start": {"x": -5, "y": 3}, "end": {"x": -5, "y": 5}
  } },
  { "kind": "mergeVertices",
    "survivingVertexId": "<source-end-vertex>",
    "sourceVertexIds": ["<boundary-start-or-end-vertex>"] }
]
```

- 若源端点是 shared：`updateEntity` 按 `planSharedVertexUpdates` 展开到所有
  co-owner（设计定义序）；然后 merge。
- 若 survivor 策略选边界端点：`survivingVertexId`/`sourceVertexIds` 对调。
- **无** `deleteEntity`、`createEntity`、`deleteConstraint`、`createConstraint`。
- 顺序必须 update 在前、merge 在后；merge 校验的是当时 nominal。
- 一个 `applySketchEdit`；一个设计 EditTxn；一次设计 undo。
- 新 entity/vertex/constraint ID 不铸造（merge 不产生新 ID；tombstone 不返回）。

#### 4.1.4 目标 line/arc/circle 差异

| 边界 kind | A1 支持 | 说明 |
|---|---|---|
| line | 是（端点） | start/end 顶点存在；端点吸附 + merge |
| arc | 是（端点） | start/end 顶点存在；圆心不动；半径/圆心约束保留 |
| circle | **否** | 无 start/end 顶点；只有 center；单点分割不可表达；保持几何 only/提示，不产 Region |

#### 4.1.5 约束、身份、报告

- 不删除/不新增约束；merge 把 source 顶点上的 binding 显式重绑到 survivor；
  目标 entity 上的约束（含 radius/center）保持不变。该重绑是既有
  `mergeVertices` 语义，不是新的 `rebindConstraint` op。
- 设计内约束数量不变；`report` 增加：
  - `mergedVertexId`（survivor）；
  - `retiredVertexIds`（被 tombstone 的端点）；
  - `reboundConstraintIds`（客户端计算，非后端契约）；
  - `closureBoundaryEntityId`、`closureVertexRole`。
- 预览：延伸后的曲线 + 高亮共享端点；提示“将在边界端点共享顶点（可撤销）”。
  不在预览写 store/params/BIS/RPC/undo。
- 失败码（提议；复用优先）：
  - `web-sketch-v2-edit/closure-unsupported`（circle/construction/共享双端/degree>2）；
  - `web-sketch-v2-edit/closure-position-mismatch`（吸附后仍超差）；
  - `web-sketch-v2-edit/closure-identity-conflict`（双 shared/role 冲突）；
  - 复用 `external-reference`、`non-finite-target`、`degenerate-target`、
    `missing-vertex`、`unmapped-role`、`position-mismatch`；
  - 后端 merge 失败透出 shared 现有稳定码（如 `sketch/edit-batch-invalid` +
    reason），不新增公共错误码。

#### 4.1.6 undo / 失败零写 / D1

- 成功：设计 revision +1、designHash 变化、一个 CommandJournal 事件；一次
  design undo 恢复两顶点/ownership/binding/geometry；redo 重放。
- output：设计成功后再生成/更新 output；output 失败不回滚设计，下游
  `sketch/output-unavailable`；工具不得显示“已闭环”如果 output 不可用。
- 失败：前端预检失败零 RPC；后端批次失败整批零写（无半 merge/半 update）；
  传输失败零重试、零本地推进。
- D1：A1 不使用 `deleteEntity`，与 `entityInUseByDraftAttachment` 无直接依赖；
  若 D1 修复改变 scope/共享顶点校验，需回归 A1 真栈。

### 4.2 A2 内部交点分割目标（条件性）

#### 4.2.1 触发与预检

1. 源 line/arc；边界 line/arc；交点严格在边界参数内部（距端点 >
   `geometricClosureTolerance`）；否则走 A1 或 fail-closed。
2. **源端点必须是单 owner**：本操作必然移动源端点；当前私有批次规则拒绝
   “新实体附着到被移动 shared vertex”；共享源端点 → A2 fail-closed
   （A1 仍可能可用，如果交点在边界端点）。
3. 目标 arc 的圆心、目标 line/arc 的原端点：能通过既有 co-owner 保留则保留；
   否则单 owner 端点退役；目标 entity 最终退役。
4. 目标约束/尺寸：收集所有绑定目标 entity 或其任何 vertex（含经 co-owner
   命名的共享 vertex）的约束/尺寸；同批显式删除；报告 ID。
5. 目标端点/顶点若仅由 coincident（非共享 vertex 身份）与其它实体相连，
   删除/替换目标会开环 → A2 fail-closed（复用
   `coincident-endpoint-unsupported`）；不得静默开环，也不得在本切片自动
   merge。
6. 目标外部引用/投影 → fail-closed；目标为 circle → 不支持（见 §4.2.4）；
   目标或源为 construction/不参与 profile → 不做闭环（几何 only/提示）。
7. 合并后 profile degree：T-junction 必然 degree 3；本操作不得声称“闭环”；
   output 预期 `sketch/profile-branching` fail-closed，直到用户 Trim。
8. 显式确认/预览：A2 删除目标约束/目标 entity，属于破坏性拓扑变化；必须
   预览待删约束、待退役 entity、新段几何、T-junction 提示；建议 HITL 或
   独立工具模式，默认不自动执行。

#### 4.2.2 Edit batch 形状（A2，目标 line，源 end 为例）

```json
[
  { "kind": "deleteConstraint", "constraintId": "<target-bound-1>" },
  { "kind": "deleteConstraint", "constraintId": "<target-bound-2>" },
  { "kind": "updateEntity", "entityId": "<source>", "geometry": {
      "kind": "line", "start": {"x": -5, "y": -5}, "end": {"x": 0, "y": 5}
  } },
  { "kind": "createEntity", "draftKey": "v2extend:c1", "entityClass": "<target.entity.class>",
    "geometry": { "kind": "line", "start": {"x": -6, "y": 5}, "end": {"x": 0, "y": 5} },
    "vertexAttachments": [
      { "role": "start", "target": { "kind": "vertex", "entityId": "<other-co-owner-of-target-start>", "vertexId": "<target-start-vertex>", "role": "<co-owner-role>" } },
      { "role": "end",   "target": { "kind": "vertex", "entityId": "<source>", "vertexId": "<source-end-vertex>", "role": "end" } }
    ] },
  { "kind": "createEntity", "draftKey": "v2extend:c2", "entityClass": "<target.entity.class>",
    "geometry": { "kind": "line", "start": {"x": 0, "y": 5}, "end": {"x": 6, "y": 5} },
    "vertexAttachments": [
      { "role": "start", "target": { "kind": "vertex", "entityId": "<source>", "vertexId": "<source-end-vertex>", "role": "end" } },
      { "role": "end",   "target": { "kind": "vertex", "entityId": "<other-co-owner-of-target-end>", "vertexId": "<target-end-vertex>", "role": "<co-owner-role>" } }
    ] },
  { "kind": "transferVertexLineage", "vertexId": "<target-shared-vertex>", "newOwnerEntityId": "<existing-co-owner>" },
  { "kind": "deleteEntity", "entityId": "<target>" }
]
```

说明：

- **不得**把 attachment 的 `target.entityId` 指向将被删除的 `<target>`；使用
  既有 co-owner（或 root 转移后的 co-owner）。这是 A2 对 D1 的规避设计，但
  仍须真栈验证。
- 目标端点单 owner → 省略对应 attachment；新段获得服务端铸造的新顶点（同
  坐标、新 ID）；原端点退役并报告。
- 目标端点 shared 且目标为 root → 必须在 `deleteEntity` **之前**用
  `transferVertexLineage` 转给既有 co-owner；attachment 可以更早指向该
  co-owner（示例顺序是 create→transfer→delete）。每个需保留的 shared root
  各一条 transfer；顺序按 op 数组。
- 源端点为 shared → 本设计不支持（fail-closed）；不要试图用 A2 绕过私有批次
  的“新 attachment + 被移动 shared vertex”拒绝。
- 约束删除必须在 create/transfer/delete 前；否则后端 `deleteEntity`/
  `createConstraint` 会拒绝。删除集合包括目标 entity 的 entity-ref 与任何
  vertex-ref（含 shared）。
- 一个批次 = 一个 `applySketchEdit` = 一次设计 undo；失败整批零写。

#### 4.2.3 目标 arc 差异

- 新段是两条 arc，共享同一 center/radius；分割点 P 为源端点。
- center：
  - shared → 经 co-owner attachment 保留（目标为 root 时先 transfer）；
  - 单 owner → 第一条新 arc 的 center 由服务端铸造；第二条 attach 到第一条
    的 `draftVertex` center；原 center ID 退役。
- 目标 start/end：shared → 经 co-owner 保留；单 owner → 退役。
- 目标 radius/center 约束（如 radius 尺寸、concentric）在删除集合内；新 arc
  不再自动继承半径尺寸；源约束保留。报告删除 ID。
- T-junction/degree 3 同样存在；不产 Region，直到 Trim。

#### 4.2.4 circle 边界

- 圆只有 center，没有 start/end；单交点分割会产生 start=end 的自闭合 arc，
  与 `entity.vertexIds` 不允许重复 ID / 同实体双 role / conic 自闭合规则
  冲突；Split 工具对 circle 要求两个不同点。
- 因此 A2 **不支持 circle 边界闭环**：保持几何 only、明确提示“不支持共享
  顶点闭环”，或 fail-closed；不得用任意第二点/采样/折线伪造闭环。
- 若未来需要圆边界闭环，D-a（on-curve 持久顶点）或专门的 circle split 语义
  是候选，另立 ADR。

#### 4.2.5 约束、身份、Region 影响

- 约束：目标 entity/vertex 约束全部显式删除；源约束保留，**除非**其 binding
  也引用目标 entity/vertex（这类约束进入删除集合）；不 rebind、不复制；报告
  删除 ID；用户需重新约束新段。
- 身份：目标 entity ID 退役；新段 entity ID 由服务端铸造；目标端点 single →
  退役；shared → 经 co-owner 保留；源端点保留；共享顶点 = 源端点 + 两条新段
  （+ 保留的原端点 co-owner）。
- Region：目标 edge token 改变 → 签名变化；T-junction → `profile-branching`；
  Trim 外伸段后，剩余中间段与两条竖线/底边形成闭环；RegionId 可能按签名
  matcher 重新匹配或失效；必须记录 churn。
- 下游：目标 entity 引用/区域引用 fail-closed；不做静默改指。

#### 4.2.6 D1 依赖

- A2 的推荐形状**不把 attachment 指向被删目标**，因此不直接触发 D1 的
  `entityInUseByDraftAttachment` 第一类拒绝；共享端点保留通过 co-owner/
  transfer 完成。
- 但 A2 与 Split 同属“拓扑变化 + deleteEntity + 共享顶点”校验类；D1 修复可能
  改变 `deleteEntity` 对“当前 owner/共享身份/已转移 lineage”的判定。A2 必须：
  1. 在 D1 修复落地后复跑真实栈（或 D1 修复前只做单 owner 目标的受限验证）；
  2. 不把 A2 当作 Split 已修复的证据；
  3. 若 D1 修复允许 attach 到被删目标的共享顶点，可简化 A2，但需重新评审。
- A1 不依赖 D1，可先行。

### 4.3 A1 vs A2 汇总

| 项 | A1 | A2 |
|---|---|---|
| 交点位置 | 边界端点 | 边界内部 |
| 目标 entity | 保留 | 退役 |
| 目标约束 | 保留（merge 重绑） | 显式删除 |
| 新增 entity | 0 | 2 |
| 新约束 | 0 | 0 |
| 共享身份 | 源端点 + 目标端点合并 | 源端点 + 两条新段 |
| 顶点 tombstone | 一个端点 | 目标端点（single）/目标 entity |
| Region 签名 | 稳定 | churn |
| 自身闭环 | 可以（degree≤2 + solved） | 不可以（T-junction） |
| 目标 UX | 自动/预览后可自动 | 必须显式确认；提示后需 Trim |
| D1 | 无 | 设计规避；仍须 D1 后复验 |
| 推荐 | 第一切片 | 条件性后续 |

**同一 undo 组口径**：一次 Extend 点击（A1 或 A2 的一个批次）是一个 undo
组；矩形两个顶点闭环需要两个 Extend 用户操作 = 两次 undo；A2 之后的 Trim 也
是独立操作/undo。不得把多次点击合并成一个 undo，也不得新增第二套 undo
状态机；`SKETCH_V2_OUTPUT_UNDO_GROUP=on` 只影响 design+output 是否同一次
undo（test-only）。

### 4.4 与 C13/ADR 的边界

- 本设计不新增 shared op/schema；`mergeVertices`/`vertexAttachments`/
  `transferVertexLineage` 已在 1.90.0 工作树（CCB 未签字/未发布）。
- 本设计不改 C13 闭环/Region/output 语义；A1/A2 都只写设计事实。
- 仍使用既有 `Sketch.Extend` toolId 与唯一写入口 `applySketchEdit`；不新增
  V2 后缀工具、第二写管道、第二选择/预览/undo 状态。
- A1/A2 的启用属于产品行为，需 Owner/ARB/CCB；默认 off；不改 Gate/Stage。
- `mergeVertices` 的 web builder 暴露是 web-only additive，不改变 shared
  parser；若 CCB 认为需登记接口面，按 `INTERFACE-FREEZE-MATRIX.md` 记录。

### 4.5 分片（提议；NOT RUN）

| 片 | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| E0 | 本设计评审 | 无 | Owner/ARB 反馈；不改代码 |
| E1 | web builder 暴露 `mergeVertices`；A1 planner（端点检测/吸附/merge step/report/preview）；shared 单测（parser 接受、plan 结构、失败零写） | 现有 1.90.0 op | jsdom 单测；tsc/lint；不宣称真栈 |
| E2 | 私有 StandaloneDb：update→merge 顺序、shared source all-owner、位置/ownership 冲突、失败零写、undo/redo/冷开、Region/output | E1 + 私有配对 | StandaloneDb 目标用例；零写 |
| E3 | 隔离真栈 A1：O1 line 边界端点、O2 arc 边界端点、O3 shared 端点/矩形回归；solved fixture、region=1、面积、拉伸体积、undo/redo/冷开 | E2；C13 flags test-only | 真栈 e2e ×3；失败负例 |
| E4 | A2（仅 Owner 批准后）：内部 line 分割 + Trim 工作流；目标约束删除/身份报告；D1 后复验 | D1 稳定 + E1 | 真栈 e2e；T-junction 负例；Region churn 记录 |
| E5 | A2 arc 分割；circle 边界的明确 fail-closed/提示；大 loop/性能另立 | E4 | 真栈；负例 |
| E6 | 产品/能力/发布评估 | E2-E5 + CCB | 另行 CCB；本设计不启用 |

### 4.6 回滚

- 关闭 A1/A2 closure 分支/flag → Extend 回到几何 only；v1 路径逐字不变。
- 已写入的 merge/sharedOwners/拆分设计保持可读/可求解；不回退为单 owner、
  不自动反向 merge/join、不删数据、不做 schema downgrade。
- 旧 backend/旧 client 对 1.90.0 sharedOwners/新 op fail-closed（不 strip）；
  回滚后这些文档只读，直到配对版本恢复。
- output/Region 由设计派生；关闭路径后旧 output 不作为当前；显式重建；
  RegionId matcher/签名保留。
- 任何产品回滚需 CCB/release owner；本设计不执行。

---

## 5. 若推荐 B：契约影响与拒绝理由/条件

### 5.1 B 需要改什么

1. **shared 闭环契约**：`SketchProfileEdgeInput`/`assembleSketchProfileChains`
   从“startVertexId === endVertexId”扩展为“ID 或已解析 coincidence 等价类”；
   或 private extractor 先按 solved 约束计算等价类并改写 edge 端点 ID。
2. **output/extractor**：`SketchOutput.vertices` 仍要求每 vertex ID 一行；
   若闭环用等价类，output 必须新增 canonicalization/版本；旧 output 失效；
   `extractorVersion`/`outputHash`/缓存键变化。
3. **Region 身份**：签名由 edge token 派生；闭环状态随约束变化，RegionId
   matcher 需处理“同一设计、约束变化导致 Region 开关”的场景；签名稳定性/
   下游引用需新规则。
4. **求解器依赖**：point-on-line coincidence 只约束端点在边界上，不固定
   交点；point-point coincidence 才可能几何重合，但两个 vertex ID 仍不同；
   求解 under/over、约束删除、driving/driven 都会影响闭环。
5. **T-junction**：目标未分割时，交点在 profile 图中没有顶点；即使接受
   coincidence，目标边仍没有被切开；要形成中央矩形还需要“按交点切分目标
   （D-d）”，而不是单纯的 coincident。
6. **版本/CCB/迁移**：1.90.0 之外的契约列车；freeze/bundle；旧 output 重建；
   旧 client fail-closed；Onshape live 证据。

### 5.2 为什么拒绝

- 违反 C13 Owner 方向：闭环只由持久共享顶点身份成立；坐标/约束重合不闭环。
- 引入第二闭环权威（约束 vs 身份），Region 状态会随约束增删/solver 变化；
  与“单一事实源/单一 Region 语义”冲突。
- point-on-line 不固定交点；point-point 仍非身份合并；两者都不能替代
  `mergeVertices`/shared vertex。
- 对 W-08 内部交点场景，B 还需要 D-d 的按交点切分/分支剪枝，范围更大。
- 没有 Onshape SK-E02 证据支持“Extend 自动 coincident 且 profile 以约束闭环”。

### 5.3 何时才考虑

只有同时满足：

1. Owner 明确重开 C13 闭环语义并批准新 ADR；
2. SK-E02 live 证据证明 Onshape Extend 的约束/闭环行为，且第二人复核；
3. 设计一个**持久、可审计、单一**的闭环关系（不是普通 coincident 约束），
   明确身份/输出/Region/undo/迁移/回滚；
4. CCB/版本列车/freeze/bundle/旧 output 重建方案；
5. 证明不会产生第二身份层或伪 Region。

在满足前，B 保持拒绝。

---

## 6. 测试 oracle（全部 NOT RUN，提议）

### 6.1 级别与门

| 级别 | 内容 | 状态 |
|---|---|---|
| E0 | shared 契约/纯函数：plan 结构、parser 接受、失败零写、无第二身份 | 未运行 |
| E1 | StandaloneDb/私有：update→merge/delete 批次、undo/redo、冷开、output/Region | 未运行 |
| E2 | 隔离真栈 e2e：生产 UI 工具、`applySketchEdit`、output、Extrude、undo/redo、冷开 | 未运行 |
| E3 | Onshape live SK-E02：Extend 自动约束/分割/闭环/undo/错误 | not-collected |

### 6.2 O1：A1 line 边界端点闭环（solved → region=1 → extrude）

**夹具（建议）**

1. 生产 `Sketch.Rectangle` 画 10×8 轴对齐矩形（例如底边 y≈-5、顶边 y≈3、
   宽 10；水平/垂直约束保证竖线方向）；
2. 生产 `Sketch.Trim` 整删顶边 → 开口 U；底边两角仍为共享顶点（W-08 Cell 1
   已证明 Trim 整边删除可保留角点 ID）；
3. 生产 `Sketch.Line` 画独立边界线，端点由实际 U 的两条竖线延伸射线与
   y=5 的交点计算（不硬编码坐标）；边界线端点即延伸交点；
4. 添加约束使闭合后 solved（建议：固定底边 + 固定边界线；若 solver 对
   shared vertex + Fix 的行为不符，则在闭环后显式加 fix/尺寸，见 6.2.1）。
5. **夹具约束预检**：延伸前不得存在会阻止源端点沿延伸方向移动的 driving
   尺寸/约束（例如竖线长度、顶端坐标、固定顶端点）；若存在，A1 保留约束会按
   D-R4 被 solver 拒绝/零写，这不是闭包失败；oracle 必须改造夹具，不得把
   over/failed 放宽为 solved。

**步骤与断言**

| # | 动作/断言 | 期望 |
|---|---|---|
| O1-1 | Extend 前严格 output | 开口；under-constrained；0 regions；outputEligible=false |
| O1-2 | 第一次 Extend（左竖线到边界左端点） | 1 个 `applySketchEdit`；批次含 `updateEntity`(source) + `mergeVertices`；无 create/delete/deleteConstraint/新 constraint |
| O1-3 | 左端点身份 | 源端点/边界端点合并为同一 `SketchVertexId`（按 survivor 策略）；目标 entity ID 不变；目标线未被分割；目标约束数不变 |
| O1-4 | 第一次 Extend 后 | 按夹具设计预期仍 under-constrained（1 DOF）；0 regions；outputEligible=false；不伪造闭环 |
| O1-5 | 第二次 Extend（右竖线） | 同上；按夹具设计预期之后 solve `solved`（或按 6.2.1 加约束后 solved） |
| O1-6 | 严格 output | outputEligible=true；regions=1；面积 100 mm²（容差 1e-5 相对/既有 oracle 口径）；RegionId 稳定；无 `profile-branching`/`near-miss` |
| O1-7 | 一次 undo | 回退第二次 Extend 批次：右端点回到延伸前、开口、0 regions、under-constrained；目标/源约束/身份恢复 |
| O1-8 | 再 undo 一次 | 回退第一次 Extend 批次：回到两条竖线均未延伸的开口 U；under-constrained；0 regions |
| O1-9 | redo ×2 | 两次 redo 依次恢复左/右 merge；重新 solved、region=1、面积 100 |
| O1-10 | Extrude 生产对话框 depth=5 | 1 个 `applyFeatureOp`；volume=500 mm³；相对误差 0（或既有 W-08 口径） |
| O1-11 | 冷开（整页导航） | 设计共享端点/约束/求解/RegionId/面积/体积与 redo 后一致；不重解猜测 |
| O1-12 | 传输帧 | 每次 Extend 1 个 `applySketchEdit`；无额外写 RPC；无 v1 fallback |
| O1-13 | 约束计数 | **按每次 Extend 批次前后**比较：约束 ID/数量不变；无新增 coincident/point-on（夹具/闭环后另加的 fix/尺寸不计入 Extend 批次） |
| O1-14 | 端点约束重绑 | 给目标端点或源端点加一条 vertex-bound 约束；A1 merge 后约束 ID 保留、binding 解析到 survivor、role 匹配；undo 精确恢复；不得出现同一 vertex 的重复 binding 或退化约束 |

**6.2.1 solved 夹具验证**：如果 Fix(底边)+Fix(边界) 不能把共享顶点与
source line 的 DOF 降为 0（例如 Fix 是 entity-local 不作用于 shared vertex），
则 O1-5 后显式添加驱动尺寸/Fix 使 solved，再跑 O1-6..O1-10；必须记录是哪一种
路径得到 solved，不能把“加约束后才 solved”写成“Extend 自动 solved”。若矩形
工具带来的水平/垂直约束在闭环后成为冗余并触发 over，按生产路径显式删除冗余
约束并记录；不得把 over/under 当 solved，oracle 以真实 `solveStatus` 为准。

### 6.3 O2：A1 arc 边界端点

- 源 line 或 arc；边界 arc；交点位于 arc start/end；A1 `updateEntity` +
  `mergeVertices`。
- 断言：目标 arc entity/center/radius 不变；目标 start/end 身份按 survivor
  策略；Region=1（若 profile 闭合）；undo/redo/冷开；无新约束。
- 负例：交点在 arc 内部 → 不进入 A1（走 A2/提示）；不得自动分割 arc。

### 6.4 O3：共享端点/矩形回归

- **O3a 共享源端点 all-owner**：extend 一条边、其端点与相邻边共享；无边界/
  自由点；验证所有 co-owner 同批 `updateEntity`、位置一致、无 merge、Region
  保持/面积更新；undo/redo/冷开；失败零写。
- **O3b 共享目标端点**：边界端点已与另一实体共享；A1 merge 组合 owners；
  验证 canonical `sharedOwners`、无重复 role、无同实体双 role、degree≤2；
  约束重绑；为验证合并成功，另一 co-owner 应为非 profile 实体（如
  construction point）；若另一 co-owner 是 profile 边，合并会产生 degree 3 →
  按 R3 预检 fail-closed（这也是一个负例）。
- **O3c 共享端点矩形**：4 线矩形（共享角点）；对允许移动的角点执行 Extend
  （自由点/边界）；验证 all-owner 更新、共享身份/约束按规则、Region 不因
  身份破坏而意外变化。若矩形 fully constrained 且 driving 尺寸阻止该角点
  移动，按 D-R4 零写并记录；不得强行把 over/failed 改成 solved。另保留
  静态 C13 四线矩形（solved、region=1）作为不变量回归。
- **O3d 共享源端点 + A2**：A2 必须 fail-closed（私有批次新 attachment 到被
  移动 shared vertex 拒绝）；报告稳定码；不写半状态。

### 6.5 O4：A2 内部交点分割 + Trim（条件性）

- 夹具：与 W-08 Cell 3 类似，边界跨出竖线；两竖线延伸到内部交点。
- 每次 Extend（A2）：
  - 1 个 `applySketchEdit`；批次含 deleteConstraint(target-bound) +
    updateEntity(source) + createEntity×2（attachments） + transfer（如需） +
    deleteEntity(target)；
  - 目标 entity ID 退役；新段 ID；源端点共享；目标约束删除报告；目标端点
    shared 经 co-owner 保留或 single 退役；无 attachment 指向被删目标。
- 严格 output：预期 `sketch/profile-branching` fail-closed（shared 装配器对
  degree>2；若私有 extractor 先分类为 wire，需记录差异）、0 regions；
  不得产中央矩形伪 Region；outputEligible=false。
- 生产 `Sketch.Trim` 删除边界两个外伸段（每次 1 批）：剩余中间段 + 两竖线 +
  底边；加约束使 solved；strict output region=1、面积 100；Extrude 500。
- undo/redo/冷开：整条链路逐步；目标 ID/Region 签名 churn 记录；失败零写。
- **O4b 目标约束删除/报告**：给边界线加 driving 长度/位置/Fix 或与其它实体
  的 coincident；A2 必须显式删除所有绑定目标 entity/vertex 的约束并报告 ID；
  新段不继承；若漏删导致 delete 拒绝 → 整批零写；不得静默重绑。
- D1：A2 真栈必须在 D1 修复稳定后复跑；若 D1 未修复，只允许单 owner 目标
  的受限用例，并明确标注不是 Split 修复。

### 6.6 负例与失败零写

| 场景 | 期望 |
|---|---|
| 源 circle/其它 kind | 现有 `extend-unsupported`；零写；工具保持活动 |
| 边界 circle（A1/A2） | 不共享身份；几何 only + 提示，或 fail-closed；0 regions；不伪造 |
| 无交点/零延伸/非有限 | 现有稳定码；零写 |
| 边界外部/投影引用 | `external-reference`；零写 |
| 目标 arc center/端点 ownership 冲突 | 后端稳定码；整批零写 |
| merge 位置超差/同实体双 role/双 shared | 预检/后端拒绝；零写 |
| 源端点 shared + A2 | fail-closed；零写；不半附着 |
| 合并后 degree>2 | 预检 fail-closed 或 output branching；不得产 Region |
| solver over/failed | 设计零写；诊断含 constraintId（如适用）；不自动删约束 |
| solver under | 设计可写；outputEligible=false；0 regions；Extrude fail-closed |
| output 生成失败 | 设计保留；output unavailable；不显示闭环成功；下游 fail-closed |
| 传输失败 | 零重试、零本地推进、零写 |
| 进入 v2 面后设计/pin 切换 | 零写 + `write-target-changed`；不回退 v1 |

### 6.7 数值/容差口径

- 端点重合/merge：`SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance`；
- 面积：沿用 W-08 面积 oracle（相对 1e-5 或既有口径）；
- 体积：W-08 使用 depth=5、10×10 截面、500 mm³、相对误差 0；
- 端点距离：≤1e-6（W-08 口径）；
- 禁止用显示容差闭合/采样折线伪造 Region。

### 6.8 W-08 Cell 3 不能直接作为“闭环 oracle”

- 现行 Cell 3 边界跨出竖线、交点为内部点；A2 会 degree 3 分支，A1 不适用；
  且 0 约束 → under-constrained。
- 因此：
  1. 保留 Cell 3 作为 **BLOCKED/负例证据**（当前事实），不放松断言；
  2. 新增 O1/O2（端点边界 + solved）作为“Extend 闭环”的正例；
  3. 新增 O4（内部交点 + Trim）作为 W-08 形态的诚实工作流；
  4. 若产品要求“Extend 到跨越边界自动成面”，必须另行决定 D-d/B 或自动
     Trim（本设计不推荐），并立 ADR/CCB。

**最小可交付（提议）**：E1-E3 的 A1 + O1/O2/O3 真栈证据可以交付“端点处
Extend 共享身份闭环”的诚实能力；它**不**承诺 W-08 Cell 3 的内部交点自动
闭环。后者需要 O4（A2+Trim，条件性）或未来 D-a，未批准前保持 BLOCKED。

---

## 7. 风险、未采集证据与开放问题

### 7.1 风险

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | A1 必须 tombstone 一个端点 ID | 下游 PersistentRef 解析 fail-closed；用户可见身份变化 | 预览/报告；默认 off；外部引用 fail-closed；未来 preflight（ADR O-5） |
| R2 | survivor 策略不明确 | 同一操作不同工具产生不同身份/约束重绑 | Owner/ARB 定规则；测试覆盖单/单、shared/单、双 shared |
| R3 | 合并后 degree>2 | `profile-branching`，无 Region | 预检；A1 仅 degree≤2；A2 明确提示不闭环 |
| R4 | under-constrained output 门 | 闭环但 0 regions；Extrude fail-closed | oracle 用 solved 夹具；UI 显示欠约束；不得伪造 |
| R5 | Fix/shared vertex 的 solver 行为未验证 | solved 夹具可能不成立 | E2/E3 验证；必要时闭环后加约束 |
| R6 | A2 目标 ID/约束/Region churn | 下游引用/RegionId 失效；设计意图丢失 | 显式确认；报告删除；默认不做；单独 flag |
| R7 | D1 未修复/修复中 | A2/Split 的 delete/attachment 语义不稳定 | A1 先行；A2 后置；真栈复验；不把 A2 当 Split 证据 |
| R8 | 共享源端点 + A2 | 私有批次拒绝；半附着风险 | A2 预检 fail-closed；A1/显式 Merge 替代 |
| R9 | 外部/跨 feature 引用无 preflight | tombstone 后下游才 fail-closed | 如实报告；不静默改指；后续 S1/Query preflight |
| R10 | Onshape SK-E02 未采集 | 不能宣称 1:1；UI 差异未知 | 采集后再产品/1:1；当前只做架构实现 |
| R11 | output undo grouping test-only | 一次 undo 可能只回设计、不回 output | 真栈 e2e 用 `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 并标注 test-only；产品默认 off |
| R12 | arc/circle 边界复杂 | 圆心/半径约束/身份处理遗漏 | arc 单独用例；circle 明确不支持；负例 |
| R13 | 大 loop/性能 | merge/split/Region 性能未知 | 后续性能门；本轮不做 |
| R14 | 产品启用/CCB | 默认 off；无 release | 另行 CCB/release owner；本设计不启用 |

### 7.2 未采集 live 证据

1. **SK-E02 Extend**：选择顺序、预览、自动约束、目标分割/目标约束、闭环/
   Region、undo、错误文案、不支持类型提示；全部 not-collected。
2. **Onshape 对 crossing/T-junction 的 profile 行为**：Help 未记录；v2 的
   degree>2 fail-closed 是否与 Onshape 一致未知。
3. **Onshape 端点共享 vs coincident 约束的呈现**：Constraint manager 是否
   出现 coincident、是否可删、删除后 profile 行为；未采集。
4. **Onshape Extend 到固定/受约束边界**：solver/DOF/undo 行为；未采集。
5. **A1 merge 的私有批次真实行为**：update→merge 顺序、shared source、
   Fix/shared solver、output/Region、undo/redo/冷开；未跑。
6. **D1 修复后的 delete/attachment 语义**：独立切片进行中；未复验。
7. **A2 目标约束删除/Region churn 的真实影响**：未跑。
8. **产品构建/能力/发布**：无；默认 off。

### 7.3 开放问题

| ID | 问题 | 建议 |
|---|---|---|
| OQ-1 | Extend 自动 A1 还是显式 Merge 工具（D-b） | A1 + D-b 手动模式；A1 默认 off/预览 |
| OQ-2 | survivor 策略 | §4.1.2 规则；Owner/ARB 定 |
| OQ-3 | 双 shared 端点 | 自动 fail-closed；D-b 显式 Merge |
| OQ-4 | A2 是否进入第一切片 | 否；条件性后续，显式确认 |
| OQ-5 | 目标约束删除/重绑政策 | A2 显式删除+报告；A1 merge 重绑；不静默 |
| OQ-6 | external/跨 feature preflight | 当前 fail-closed；S1/Query 后补 |
| OQ-7 | under-constrained output 门是否改变 | 不改；oracle 用 solved；另行 ADR 才改 |
| OQ-8 | W-08 Cell 3 oracle 修订 | O1/O2/O4；保留 Cell 3 负例 |
| OQ-9 | D1 排期 | A1 先行；A2 后置；不把 A2 当 Split 证据 |
| OQ-10 | `mergeVertices` web 暴露/冻结记录 | web-only additive；按冻结矩阵登记 |
| OQ-11 | 圆边界闭环 | 不支持；D-a 未来 |
| OQ-12 | Onshape SK-E02 采集 | 产品/1:1 前必须 |
| OQ-13 | 产品 flag/能力账本/release | 另行 CCB；本设计不启用 |
| OQ-14 | 性能/大 loop | 后续性能门 |

---

## 8. 不宣称

- 不宣称本文件是 ADR/AIRR 批准、Owner/ARB/CCB 签字、实现授权、冻结、发布或
  Gate/Stage 证据。
- 不宣称 A1/A2/B/C/D 任一已实现、已测试、已启用、已产品化或 1:1。
- 不宣称 Extend 已能闭环、conic/共享顶点/Region/C13 已完成。
- 不宣称 Onshape 自动 coincident/分割目标/闭环行为已采集。
- 不宣称 W-08 Cell 3 的“Extend 闭合 → 拉伸”oracle 已成立；当前事实仍是
  BLOCKED/0 regions。
- 不宣称 D1 已修复；不宣称 Split 共享端点矩形已可用。
- 不宣称 1.90.0/CCB/发布已闭合；`interfaceVersion` 工作树 1.90.0 未发布。
- 不宣称许可项（ACIS/TrueForm/STEP/healing/GPL/libslvs）解锁。
- 不宣称公共仓包含私有源码/路径/密钥/native 证据；私有事实只作类别级引用。
- **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 accepted=0。**

---

## 9. 参考（相对路径）

### 9.1 证据 / ADR / 决策

- `docs/architecture/C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md`
- `docs/architecture/C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md`
- `docs/architecture/ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md`
- `docs/architecture/C13-CLOSED-REGION-SHARED-VERTEX-SPIKE-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-REGION-SHARED-VERTEX-IMPLEMENTATION-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md`
- `docs/architecture/V2-C13-ONE-UNDO-E2E-EVIDENCE-2026-12-09.md`
- `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/AIRR-P1A-S4-EDIT-2026-12-08.md`
- `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
- `docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`
- `docs/research/onshape-help-analysis/sections/ps-sketch.md`（§4.5/§5.4）

### 9.2 代码（只读参考）

- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
  （`sharedOwners`、`classifySketchProfileChains`、
  `assembleSketchProfileChains`、`requestSolidSketchProfile`、
  `createSketchOutput`/`validateSketchOutput`）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （`SketchEditVertexAttachmentV2`、`SketchEditOpV2`、
  `transferVertexLineage`、`interfaceVersion`）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （`SKETCH_EDIT_OP_KEYS`、attachments/merge caps/parser）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-tools.ts`
  （`planSketchV2Extend`、`planExtendUpdate`、`planSplit*`、
  `planSharedVertexUpdates`、`applySketchV2ToolPlan`、commit helper）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`
  （`SketchEditBatchBuilder`；缺 `mergeVertices`）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchExtendTool.ts`
- `luban-cad/apps/web/e2e/sketch-v2-trim-split-extend.spec.ts`

---

## 附录 A：A1/A2 决策速查

| 场景 | 第一切片行为（提议） | 说明 |
|---|---|---|
| 交点 = 边界 line/arc 端点 | A1 merge；不分割目标；不新增约束 | 推荐闭环正例；默认 off/预览 |
| 交点 = 内部 line/arc | 保持几何 only + 提示；A2 仅在显式确认/后续切片 | T-junction 不闭环；需 Trim |
| 交点 = circle | 保持几何 only + 提示；不共享身份 | 圆无端点；单点分割不可表达 |
| 源端点 shared + 内部交点 | A2 fail-closed | 私有批次拒绝新 attachment 到被移动 shared vertex |
| 目标端点 shared | A1 可合并；A2 经 co-owner 保留 | 双 shared/degree>2 默认 fail-closed |
| 目标外部/投影 | fail-closed | 不 tombstone 外部引用 |
| 合并/删除导致 degree>2 | 预检 fail-closed；不产假 Region | `profile-branching` |
| solved 夹具 | 两次 A1 后 solved → region=1 → extrude 500 | 若 Fix/shared 行为不符，闭环后加约束并记录 |

## 附录 B：本文与 C2-W08 / C13 的关系

- 本文是 C2-W08 Extend 缺陷的设计输入，不是 W-08 证据的替代；W-08 的 0 regions/
  BLOCKED 事实保持不变。
- 本文不改变 C13 的任何实现/默认/证据；A1/A2 依赖 1.90.0 既有 op 和
  `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`（test-only）才能产出 closed Region。
- 本文不改变 ADR-P1A-SKETCH-EDIT-TOOLS 的 Draft 状态；A1/A2 的产品语义需
  Owner/ARB/CCB 后再进入实现。

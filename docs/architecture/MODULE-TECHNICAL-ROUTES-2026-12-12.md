# 玄镜CAD 模块技术路线与实现原理（2026-12-12）

> **状态：目标技术路线（Proposed）。**
>
> 本文按 M01–M15 模块给出目标、技术路线、核心组件、依赖、实现原则、验收与风险。本文不替代各模块 AIRR/ADR，不改变 Gate/Stage/Release、接口冻结、能力账本或产品默认；当前实现以代码与证据为准。
>
> 总架构见 [TECHNICAL-ARCHITECTURE-2026-12-12.md](./TECHNICAL-ARCHITECTURE-2026-12-12.md)；特征树详见 [FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./FEATURE-TREE-ARCHITECTURE-2026-12-12.md)；开发前冻结见 [ADR-FREEZE-PACK-2026-12-12.md](./ADR-FREEZE-PACK-2026-12-12.md)；派工见 [PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)。

---

## 0. 共同实现原则

所有模块适用：

1. **单一事实源**：设计参数/历史/身份/端口/版本各自只有一个权威；派生数据可重建。
2. **单一写管道**：参数化编辑只走统一 FeatureOp 命令；直接编辑只走标准 EditTools/IPC。
3. **有序执行**：特征按 `historyPosition` 执行；DAG 只做依赖/环/dirty/失效。
4. **身份优先**：写入分配并持久化；读取零合成；禁止 index/area/orderKey/ECInstanceId 当身份。
5. **preview=commit**：同一计划、planDigest、base 校验；preview 零写。
6. **失败零写**：校验/取消/越权/stale/kernel 失败不留半成品；不返回假成功。
7. **读路径纯**：不 rebuild、不写缓存、不分配 ID、不产生 journal/undo/push/ACL。
8. **一次动作一个 undo**：命令组/journal 权威；native txn 只作物理通道。
9. **fail-closed**：未知版本/schema/引用/能力/许可一律拒绝，不猜、不回退到 last-healthy。
10. **内核边界**：ACIS 只经 BRepCore/SolidKernel；求解器只经 solver-neutral；应用层不自造几何。
11. **可证据化**：每个能力必须有 E0–E4 对应证据；`covered/partial/catalog-only` 不等于 `supported/full`。
12. **AI 同权**：AI 只复用同一命令/事务/审计/HITL，不建第二套建模 API。

---

## M01 契约与治理

### 目标
`@luban-cad/shared` 是唯一跨仓契约；Feature Manifest、命令信封、HistoryRow/ports/identity、草图 IR、版本/错误码在同一处定义并严格校验。

### 技术路线
- **Schema-first**：TypeScript 类型 + 严格 parser/validator + canonical JSON/hash；生成 manifest/form/AI tool spec。
- **Manifest-first**：FeatureDefinition 是参数 schema、输入、输出端口、表单、AI 工具、evaluator key 的单一来源；wire DTO 由 manifest 校验/生成/适配，避免三套方言。
- **命令信封**：`FeatureOpCommandV1`/Group 携带 base/revision/rowsHash、opId、idempotencyKey、expectedPlanDigest；receipt 统一。
- **版本列车**：interfaceVersion/package semver/manifest anchor 对齐；变更双端配对；冻结/bundle 机械生成。
- **严格接口**：未知字段/版本/引用/端口 fail-closed；不导出 internal plans；不把测试信封产品化。
- **错误码分层**：gate/plan/execution；稳定 code + path/row/port。

### 核心交付
- FeatureManifest/Definition/OpDefinition/FieldSpec/FormSchema/AI tool spec。
- HistoryRow V2、ports、input edges、OutputRef、identity/region/topology refs。
- SketchDefinitionV2、SolverNeutralSketchIR、SketchSolveResult、SketchOutputRecord。
- Command envelope/receipt、preview/commit、version gate、error registry。
- 生成器/一致性校验/冻结清单。

### 依赖/接口
- 上游：产品目标/架构；下游：M02–M11；跨仓 X-001/X-002/X-007/X-008/X-010。

### 验收
- E0 合同/严格 parser/负例；E1 契约冻结；双端同版本；freeze/bundle 检查；无并行 DTO。

### 风险
- manifest 与 wire 长期分裂；`paramsVersion` 语义重载；internal plan 被误导出；版本不对齐。

---

## M02 几何内核

### 目标
在授权范围内把 ACIS Modeler + Polyhedra 的建模能力封装为稳定的 SolidKernel/PSBRep 门面；为特征树/evaluator 提供可重算、可诊断、可追溯的几何输出。

### 当前基线（native 事实）
- **checked-in/public native baseline**：`SolidKernel.h` **116 exports**；PSBRep **39 ops**；`BRepInterface` **interfaceVersion=2 / versionString=2.0.0 / kPSBRepOperationCount=39**，只接受 exact match。这是源码基线，**不是正式接口冻结**（X-002/N-010 仍待签）；当前部署 addon 仍可能是 2/38（X-07），必须重建/核对后才能宣称 2/39。interface-freeze.json/manifest 是登记，不是发布证据。
- 分层：`FeatureEvaluator -> SolidKernel/PSBRep -> BRepCore -> ACIS`。BRepCore 是唯一 ACIS 接触层；PSBRep 不直接链 ACIS。
- ACIS 只授权 **3D Modeler + Polyhedra**；`SPAAcisDs` 是复合包，DLL 导出不是许可边界。
- Capability gate：`ThickenSheet=blocked-license`、`DeleteFaces=blocked-kernel`、`ForeignImport/Healing/InterOpStep=blocked-license`；`DeleteEdges` 允许但未证明。
- 拓扑身份：FaceId/EdgeId 持久（SAB 属性），**VertexId 仅由三面派生、sheet vertex 不支持**；`BuildIdMap` 是派生快照，`cacheId` 是 body/session-local。
- **没有 body ID/body set/output port/feature ID**；Boolean/Modify 原地修改一个 target 并消费 tools；create path 可返回多 geometry entry，但不是可寻址的 body set。
- 原生能力：body from curves/solid primitive/B-spline/polyface、extrude（Sweep route）、revolve、sweep、loft、boolean、fillet/chamfer/shell/draft 有核心路径；hole/pattern/mirror 为 backend/harness 组合；split 只有 imprint/intersect/disjoin 原语；thicken 被 gate；surface 构造不完整。
- 已知缺陷：B-spline cache 分支缺 return；`DgnCone/DgnExtrusion` periodic seam 顶点问题；12-edge fillet 边界；empty boolean success 需下游检查。
- 构建：`ITWIN_ENABLE_ACIS`/`ITWIN_ENABLE_PSBREPGEOMETRY` 默认 OFF；NODS local-only，release 硬拒绝；native SolverCore 不存在。

### 技术路线
```text
FeatureEvaluator
  -> SolidKernel.h / PSBRep facade
  -> BRepCore ACIS bridge
  -> ACIS Modeler + Polyhedra
```
- **唯一接触层**：BRepCore 封装 ACIS；PSBRep 提供 op 0..N；SolidKernel 是应用可见门面；Node addon 只做传输/握手。
- **结构化 op 结果（目标 v3）**：每个 op 返回 `created/modified/consumed`、body set/ports、拓扑候选/lineage、facet、mass props、诊断；禁止 `void`/仅 `BentleyStatus`。
- **持久拓扑**：face/edge 持久 ID + body/output scope；vertex 要么内核持久化，要么平台命名服务显式 fallback；解析 0/>1 fail-closed。
- **多输出**：body set/端口/lineage；boolean keep-tools、split/disjoin、pattern/mirror、多区域 extrude 可寻址。
- **能力/许可 gate**：未授权 ACIS 模块入口 fail-closed；Thicken/DeleteFaces 等按台账处置。
- **内核隔离**：目标 geometry-service/worker 进程池；超时/取消/crash 隔离；单进程 Phase 1 至少限制并发和重启。
- **版本/握手**：exact-match + manifest/opCount + artifact tags；不匹配 fail-closed；交付 provenance。

### 核心交付
- SolidKernel v3/PSBRep op 结果/body set/端口/拓扑 lineage/facet/mass。
- ACIS 模块/能力/许可台账；capability gate；native provenance。
- 特征所需 op：primitive/boolean/extrude/revolve/sweep/loft/fillet/chamfer/shell/draft/hole/pattern/mirror/split/thicken/surface/curve/direct edit。
- 测试：ctest、conformance、几何 goldens、负例、crash/超时、handshake/artifact。

### 依赖/接口
- 上游：ACIS SDK、BRepCore、native build；下游：M04/M06/M07；跨仓 X-002/X-005。

### 验收
- E1 ctest/conformance；E2 真栈 native 握手/op 结果；几何 oracle（体积/质心/bbox/拓扑计数）；许可负例；artifact-mode。

### 风险
- 授权边界；拓扑/body 身份；多输出/消费集合；crash 影响全栈；native 构建/交付可追溯；已知缺陷。

---

## M03 约束求解器

### 目标
为草图（2D）和装配 Mate（3D）提供 solver-neutral 的统一求解接口；短期混合开源后端，长期替换为自研玄机约束求解器。

### 当前基线（代码事实）
- **`imodel-native` 没有 SolverCore 目录，也没有 `ConstraintSolver.h`/`SketchSolver.h`/`MateSolver.h` 或原生求解器实现**。native 只有 GS schema 的 solver 词汇字段。
- 2D 实际路径在私有 backend：`modeling-server/src/sketch/SolverTypes.ts` 的 `SketchSolver` + libslvs 适配器/worker；状态 `ok/underconstrained/conflicting/failed`，有 dof/failedConstraintIds/conflictingRank。
- PlaneGCS、OndselSolver 仅有 ADR 候选名，无代码；3D Mate 只有 test/reference Fastened 原型，不是产品 3D solver。
- libslvs GPL-3.0-only，仅纯云 SaaS 姿态；on-prem/客户端交付前必须替换或合规。
- SolverCore ADR/接口冻结提案是方向批准，不是实现/接口冻结。

### 技术路线
```text
SketchService / AssemblyService
  -> SolverCore (ConstraintSolver/SketchSolver/MateSolver)
  -> PlaneGCS / SolveSpace / libslvs / OndselSolver adapters
  -> self-developed solver (long-term)
```
- **中立接口**：业务层不依赖具体 solver；输入/输出/诊断/版本/容差/seed 统一；C ABI/opaque handle/structSize/version/error。
- **2D 草图**：实体/顶点/约束/尺寸/驱动-从动/表达式/单位/容差；输出 status/DOF/residual/失败/冗余/冲突排序/solvedHash。
- **3D 装配**：Mate/occurrence/自由度/刚体组；OndselSolver 过渡；不进入 Part Studio 草图闭环。
- **可复现**：同 designHash + solver identity + tolerances + seed 必须可复现；结果 content-addressed。
- **后端替换**：语料/差分/benchmark；替换判据（精度/稳定性/性能/许可）；不泄漏后端到业务层。
- **隔离**：non-thread-safe 后端（libslvs）worker/process 隔离，硬超时/取消/结构化失败。
- **交互**：求解在写事务外；preview 与 commit 同 solver；失败不提交。

### 核心交付
- ConstraintSolver/SketchSolver/MateSolver 接口；solver registry/版本/诊断/handshake。
- 2D/3D 适配器；语料/差分/benchmark；自研替换判据。
- SketchSolveResult/SketchOutputRecord 对接；solved-cache envelope。

### 依赖/接口
- 上游：native/SolverCore；下游：M05/M08；跨仓 X-006。

### 验收
- 求解语料（约束/尺寸/冲突/欠约束/过约束）；数值容差；多后端一致性；性能；GPL/on-prem 合规；worker 隔离。

### 风险
- 原生 SolverCore 尚不存在；libslvs GPL/纯云；数值鲁棒性；3D Mate；backend 替换回归；求解器身份漂移。

---

## M04 求值器 / 执行平台

### 目标
单一 ordered evaluator：按历史顺序求值、显式端口、dirty 闭包、缓存、故障、multi-output；Phase 1 在 modeling-server，目标 geometry-service。

### 当前基线（代码事实）
- 后端已有 `FeaturePlan`（BFS dirty 闭包 + historyPosition 排序）与 `FeatureEngine.executeFeaturePlan`；EDE 回调被 save guard 抑制，未成第二 evaluator。
- 产品仍是单输出/隐式 `main`；`OutputRevisionAuthority` 只维护一个 main；history projection 拒绝多输出；multi-target 输出不能下游消费。
- preview 与 apply 是两套镜像校验，`previewOp` 冷缓存拒绝；无 planDigest/base 信封。
- CommandJournal 已存在，但 RPC 不传 idempotency/base；high-water 存在本地 JSON。

### 技术路线
```text
Command -> validate/plan -> EditTxn -> ordered evaluator
  -> FeatureDefinition.build(inputs, params)
  -> kernel/solver
  -> outputs/ports/outputRevision
```
- **Graph validate**：row/position/owner/ports/input edges/cycle/forward/single producer/kind/revision。
- **Dirty closure**：seed + downstream + config/query；按 historyPosition 排序执行；DAG 只做闭包。
- **FeatureDefinition**：manifest 驱动；输入解析、参数校验、输出端口、evaluator key。
- **Multi-output**：端口级输出/revision；单输出保留 main 兼容。
- **Cache**：definition/version+paramsDigest+input revisions+config+kernel/solver version+tolerance；派生 only。
- **Fault**：faulted 持久化；last-healthy 只显示；下游不消费。
- **Preview/commit**：同一 plan/digest；preview 零写。
- **Process split**：目标 geometry-service；命令/事务/审计留 MS；协议化 evaluator 请求/结果。

### 核心交付
- FeatureCommandService/Planner/Evaluator/Persistence/History/SketchCommand 六边界。
- FeaturePlan v2（显式端口）、执行上下文、缓存、fault、receipt。
- E1 StandaloneDb + E2 真栈；性能/规模。

### 依赖/接口
- 上游：M01/M02/M03；下游：M05/M06/M07/M09；跨仓 X-001/X-002/X-006。

### 验收
- 有序执行/依赖负例；dirty 闭包；multi-output；cache 失效；fault/last-healthy；preview=commit；失败零写；性能。

### 风险
- 单输出遗留；EDE 第二执行器；evaluator 与命令服务耦合；cache/lease 进程内；几何服务拆分。

---

## M05 草图

### 目标
草图是历史行，有持久 `sketchId`、设计参数、求解输出和 region/curve/wire/point 端口；从创建、约束、求解到区域生成形成闭环。

### 当前基线（代码事实）
- v1 `insertSketch/updateSketch/updateSketchConstraint/getSketch` 是产品默认；`Sketch.params` 存实体/约束/平面/solved 坐标。
- v2 `SketchDesign`/`applySketchEdit`/`createSketchV2`/`SketchOutputRecord` 已实现但 default off；求解器 `SKETCH_V2_SOLVER_MODE=off`，无默认 v2 产品链。
- 前端草图工具/尺寸/约束已接线；缺统一 DOF/冲突状态面板，legacy 写入是整表覆盖。
- 区域 `RegionId`/signature 在 v2 影子；v1 `SketchDto.regions` 以 area-desc 索引为主，不是 canonical 身份。

### 技术路线
```text
createSketch -> SketchDefinitionV2 (design)
SketchSession -> solver-neutral solve (preview)
applySketchEdit -> design + SketchOutputRecord + region ports
feature -> RegionRefV2 -> downstream
```
- **单一草图权威**：目标 v2 `SketchDesign`；legacy `Sketch.params` 只读兼容；不双写。
- **草图 IR**：实体/顶点/约束/尺寸/外部引用/平面/单位；持久实体/顶点/约束 ID。
- **求解**：SolverCore 2D；状态/DOF/冲突/失败约束；求解在事务外，结果写入输出记录。
- **区域**：闭合 loop、共享顶点、construction/profileEligible；`RegionId` 持久 + signature matcher；禁止 area/index 身份。
- **输出**：`SketchOutputRecord` 含 outputRevision/regions/curves/wires/points；可多输出。
- **编辑传播**：新 designHash/sketchRevision → 重新求解 → 下游 RegionRef 解析/失效 → 重算。
- **UI**：草图 session、工具批提交、DOF/冲突显示、区域预览、接受/取消。

### 核心交付
- SketchDefinitionV2、SolverNeutralSketchIR、SketchSolveResult、SketchOutputRecord。
- createSketch/applySketchEdit/deleteSketch/求解/输出 RPC 或 FeatureOp。
- 图元/约束/尺寸工具；区域生成；失败/冲突 UX。

### 依赖/接口
- 上游：M01/M03/M04；下游：M06/M07/M11；跨仓 X-001/X-006。

### 验收
- E2/E3：创建→绘制→6 约束/尺寸→求解→单区域→undo→save/reopen/cold rebuild；失败/冲突零写；区域身份稳定；草图编辑传播。

### 风险
- v1/v2 双权威；区域身份；欠约束目标为“可消费+警告”（D-A13，需 ADR/CCB）；solver 后端；草图整体覆盖写并发。

---

## M06 特征建模

### 目标
用 manifest 驱动的 FeatureDefinition 把区域/拓扑/body 输入映射为内核 op，生成显式输出端口；覆盖 **22 个 `LubanFeatureType` + 显式命名扩展**。钣金/框架等专用子系统按独立 ADR/kernel 处理，不列入本模块第一目标；Onshape 全量 UI 目录也不等于本模块当前交付范围。

### 技术路线
```text
FeatureDialog (manifest form)
  -> validate inputs/params
  -> FeaturePlan
  -> preview (zero write)
  -> commit row/ports/params
  -> evaluator -> feature layer composition -> kernel op
  -> outputs/ports
```
- **Feature layer 负责语义**：profile/region、end condition、boolean/merge scope、solid/surface/thin、draft 等；op 层只做几何原语。
- **Definition 驱动**：参数 schema、输入 spec、输出端口、evaluator key、UI form、AI tool spec。
- **显式输入/输出**：RegionRef/TopologyRef/BodySetRef/QuerySpec；输出端口/body set；禁止隐式 main/最后一个 body。
- **结构键**：operation/profile 类型默认只读；重定义走单独命令/校验。
- **失败**：faulted + 诊断；last-healthy 只显示；下游不消费。
- **扩展**：新特征只加 definition/manifest/evaluator，不改历史/树/命令模型。

### 特征族路线

| 特征 | 实现路线 | 关键语义 |
|---|---|---|
| Extrude | `opExtrude` + 布尔组合 | profile/region/face；direction/end bound；Solid/Surface/Thin；New/Add/Remove/Intersect；draft |
| Revolve | `opRevolve` | profile+axis；angle/full；boolean |
| Sweep | `opSweep` | profile+path；twist/scale；path 连通/方向 |
| Loft | `opLoft` | 有序 sections；guides；G1/G2 连续性；多 contour 规则 |
| Boolean | `opBoolean` | targets/tools；operation；keep tools；消费/修改集合 |
| Fillet/Full round/Modify | `opFillet`/`opFullRoundFillet`/`opModifyFillet` | edge/face 集；变半径；continuity；失败边诊断 |
| Chamfer | `opChamfer` | edge 集；distance/angle |
| Shell | `opShell` | face 集；thickness/方向 |
| Draft/Body draft | `opDraft`/`opBodyDraft` | neutral plane；face 集；角度 |
| Hole | `opHole` | position QuerySpec；标准/螺纹/深度；失败孔 |
| Pattern/Mirror | `opPattern` | seed feature/body；方向/数量/间距；实例身份/引用重映射 |
| Split | `opSplitPart` | body/tool；side；保留/消费 |
| Transform | `opTransform` | body；刚体/缩放；输出 |
| Thicken/Enclose | `opThicken`/`opEnclose` | surface/sheet；许可/能力 gate |
| Surface/Curve | `opBoundarySurface`/`opFillSurface`/`opRuledSurface`/... | 曲面/线输出端口；连续性 |
| Direct edit | 标准 EditTools + `op*` | `directEdit` 行；move/delete/replace/offset face |
| Derived | `opMergeContexts` | 外部文档/版本/config pin；merge mapping |
| Composite | `opCreateCompositePart` | PartId/BodySet；不是显示分组 |
| Plane/Helix/MateConnector | `opPlane`/`opHelix`/`opMateConnector` | 构造/坐标输出 |
| Sheet metal/frame | 独立 ADR/kernel 子系统 | 不塞进通用特征链 |

> **当前 native 限制（实施时必须按能力矩阵）**：extrude 走 Sweep 路线；revolve/sweep/loft/boolean/fillet/chamfer/shell/draft 有核心路径但变体未全覆盖；hole/pattern/mirror 是 backend/harness 组合；split 只有 imprint/intersect/disjoin 原语；Thicken 被 `blocked-license`、DeleteFaces 被 `blocked-kernel`；surface 构造不完整；body set/输出端口/vertex 持久身份需要 native v3。不得把 UI 能力或测试 harness 当作 native 能力证据。

#### 关键特征实现原理

**Extrude**
- 输入：`RegionRefV2[]` 或 planar face query、方向、end bound（Blind/Up to .../Through all）、boolean scope、draft/thin。
- 计划：解析 profile/regions → 内核 create Sweep/Extrude → 按 operation（New/Add/Remove/Intersect）组合 boolean → 输出 body/sheet 端口。
- 原则：profile 基数/面积/开环校验前置；New 无 merge scope；Add/Remove/Intersect 必须有合法 scope；区域 ID/signature 不匹配 fail-closed；空/无变化结果显式诊断。

**Revolve**
- 输入：profile + axis（边/平面/构造线）、角度/方向、boolean。
- 计划：轴引用解析为持久 TopologyRef/plane → `opRevolve` → 输出。
- 原则：轴与 profile 共面/相交校验；full/partial；薄壁/曲面变体按 capability matrix 显式支持或拒绝。

**Sweep**
- 输入：profile + path（wire/edge chain）、twist/scale、boolean。
- 计划：path 连通/方向/起始点 → `opSweep` → 输出。
- 原则：路径自交/多段/闭合规则显式；path/profile 的端口 revision 必须 pin；失败不产生半 body。

**Loft**
- 输入：有序 profiles（region/face/wire）、可选 guides、continuity。
- 计划：profile 顺序/对应点/guide 相交 → `opLoft` → 输出。
- 原则：顺序是设计语义；多 contour/开口/自交显式拒绝；G1/G2 连续性按能力矩阵。

**Boolean**
- 输入：target/tool body sets、operation（Unite/Subtract/Intersect）、keep tools。
- 计划：解析 BodySetRef/OutputRef → `opBoolean` → created/modified/consumed 输出。
- 原则：body set 显式，不取“最后/唯一 body”；消费/保留映射必须返回；空结果/无变化显式；多 body 逐步布尔需原子回滚。

**Fillet / Chamfer**
- 输入：edge/face 集、半径/距离/角度、变半径/continuity。
- 计划：TopologyRef 集合解析 → `opFillet`/`opChamfer` → 失败边/面诊断。
- 原则：拓扑 0/>1 命中 fail-closed；跨 body/不相邻边显式校验；失败保留原 body/行 faulted，不写半几何。

**Shell / Draft**
- 输入：face 集、厚度/方向/neutral plane/角度。
- 计划：face refs → `opShell`/`opDraft`；开放面/中性面语义由 feature layer 决定。
- 原则：StepFacesOption 等未实现语义不得假装支持；厚度/角度非法前置拒绝；结果拓扑 lineage 记录。

**Pattern / Mirror**
- 输入：seed feature/body、方向/数量/间距或 mirror plane。
- 计划：seed 子图复制/实例身份分配 → 变换/布尔 → 多实例输出。
- 原则：每个实例持久身份；内部/外部引用重映射；失败实例显式，不静默少实例；不是 flat body 拷贝。

**Hole**
- 输入：position QuerySpec、标准/螺纹/深度/end condition。
- 计划：位置解析 → 组合圆柱/boolean/loft（当前非 native hole op）→ 输出。
- 原则：位置/方向/失败孔列表显式；螺纹/钻表/up-to 变体按能力矩阵；不得把 harness 组合当 native 特征。

**Direct edit**
- 输入：body/face/edge refs、move/delete/replace/offset 参数。
- 计划：标准 EditTools 工具生命周期 → `op*` → `directEdit` 历史行。
- 原则：不绕过事务/租约/ACL；delete face 等 blocked 能力 fail-closed；历史行可 undo/suppress/rollback。

### 核心交付
- FeatureDefinition/manifest entries/forms/AI specs；当前 manifest 21 条，目标覆盖全部 22 个 `LubanFeatureType`（含 `twistExtrude`）。
- 每个特征 evaluator、输入解析、输出端口、失败诊断、几何 oracle。
- 特征族 conformance/parity 证据。

### 依赖/接口
- 上游：M01/M02/M04/M05；下游：M07/M09/M11；跨仓 X-001/X-002。

### 验收
- 每特征 E2/E3：创建/编辑/失败/撤销/保存重开；几何 oracle；依赖/引用；许可 gate。

### 风险
- op 层 `void`/无输出；feature layer 缺失；manifest/wire 分裂；多输出；布尔/merge scope；特征组合爆炸。

---

## M07 特征树 / 建模编辑

### 目标
唯一有序历史树；完整读取/编辑/重算/undo；从草图到特征的全链闭环。

### 当前基线（代码事实）
- 产品树是 v1 flat `FeatureTreeEntry`/`orderKey`/numeric status；`getHistoryTree` 1.92 default off，未接产品树。
- 后端有 `HistoryProjection` 1.0.6/1.0.7、`FeaturePlannerView` session-only、`reorderFeature` 声明；无持久 rollback cursor，无 UI reorder，delete 不删除 body 几何。
- undo 分 service 语义 undo 与 native BriefcaseTxns；insertFeature service undo 不完整。
- 前端有 v1 树/rename/suppress/delete；rollback bar 是 disabled 视觉占位，无 reorder 拖拽。

### 技术路线
```text
HistoryRow[] (9 kinds/5 states)
  -> canonical getHistoryTree
  -> single UI tree/read model
  -> commands: insert/edit/rename/suppress/reorder/rollback/delete/copy/paste/repair
  -> plan/validate/dirty closure
  -> evaluator
```
- **唯一树**：canonical rows/ports/inputs；v1 getFeatureTree 兼容；禁止第二棵树。
- **cursor**：`rollbackCursor` 0..N；clip 行保留；插入在 cursor；roll-forward 重算。
- **树编辑**：删除 fail-closed（依赖）；reorder 依赖校验；suppress 级联；copy/paste 身份重映射；repair 显式 1:1。
- **undo**：命令组/Journal；一个动作一个 undo；preview/Final/rebuild 不进。
- **读路径**：零写/零 rebuild；deferred rows 保留；错误显式。
- **UI**：单 read model/command service；rollback bar/drag reorder 仅后端命令存在时启用；预览 overlay 不写树。

### 核心交付
- HistoryRow V2/ports/inputs/cursor/fault/repair。
- getHistoryTree/树编辑命令/undo/receipt。
- 树 UI：状态/过滤/文件夹/依赖显示/回滚/重排。
- E2/E3 树操作矩阵。

### 依赖/接口
- 上游：M01/M04/M06；下游：M09/M11；跨仓 X-001/X-008。

### 验收
- 读树/单树；suppress/rename/delete；reorder；rollback；copy/paste；repair；每操作一个 undo；save/reopen；读零写。

### 风险
- 当前 flat tree/session planner；cursor 未持久；delete in-use 未定义；双 undo；多输出投影；UI 模拟。

---

## M08 装配

### 目标
在 Part Studio 之上提供 occurrence/Mate/Relations/BOM/干涉；独立于特征树，但复用身份/版本/事务/求解器。

### 技术路线
- Assembly 文档/工作区；occurrence 实例引用 Part Studio 输出；transform/placement。
- Mate IR + SolverCore 3D；自由度/刚体组/冲突诊断。
- BOM/干涉/性能；装配树是 occurrence 树，不是 Part Studio history。
- 版本/引用 pin；跨文档更新/重算。
- 与特征树共享 `OutputRef`/`TopologyRef`，不复制几何。

### 验收
- 3D solver 语料；装配 e2e；BOM/干涉；权限/版本；性能。

### 风险
- 3D 求解器；引用失效；大装配性能；与 Part Studio 边界。

---

## M09 AI 建模

### 目标
外部 MCP + 内嵌 Harness 复用同一建模工具/事务/审计；读、写、预览、HITL、评测、安全。

### 当前基线（代码事实）
- **没有生产 AI 助手/模型网关/内嵌 Harness/MCP 产品服务/AI eval**。
- 仅有一个 stdio MCP demo（`modeling-server/src/model-ir/mcp/`）：5 个工具，接受 `luban.model-ir/3`，直接调用 `FeatureService.applyOp` 到独立 StandaloneDb，无认证/租户/正式租约/HITL/审计 receipt，未接 `main.ts`。
- shared 已有纯契约：agent tool descriptor/allowlist、HITL/security reference、recipe、FeatureOpCommandV1、manifest aiSpec；但无运行时。
- Feature manifest 21 entries、`frozen 0/21`、全部 `risk:"safe"/hitl:"none"/preview:"none"`，且缺 `twistExtrude`；MCP schema 生成（X-007/C-009）未实现。
- 真实写路径已有 FeatureOp/EditTools/CommandJournal/Hub PDP，但 RPC 不接受 base/idempotency/planDigest 信封；direct edit 仅前端工具，外部 MCP 无法驱动。

### 技术路线
```text
External MCP client / Embedded Harness
  -> MCP adapter / Harness planner
  -> ToolGateway (single PEP)
     -> authn/authz: Hub PDP via OBO
     -> strict schema/budget
     -> reads: zero-write
     -> writes: FeatureOp command envelope
     -> direct edit: only via UI leader/EditTools IPC
  -> FeatureService / CommandJournal / BriefcaseTxns
```
- **两个适配器、一条执行管道**：MCP 与 Harness 只是入口；统一 ToolGateway 调用现有 FeatureOp/EditTools，不建第二套建模 API。
- **Manifest 单一来源**：工具名/schema/risk/HITL/权限矩阵从 Feature Manifest + read overlay 生成；CI 校验 22/22 特征覆盖，未知 key 拒绝。
- **读先行**：B-160 只读 MCP（树/草图/body/测量/变量/查询/诊断）；写工具在 B-161 之后，且必须带 preview/HITL。
- **写命令**：FeatureOpCommandV1/Group（opId/base/revision/rowsHash/idempotency/expectedPlanDigest）；receipt 返回 journalSeq/auditSeq/resultRevision/undoGroupId/confirmationId。
- **预览/HITL**：preview 零写，返回 planDigest/base/opaque token；用户确认生成一次性、绑定 actor/session/document/plan/base 的 confirmation；commit 重验 digest/base/token，单次使用，过期/重放拒绝。
- **权限/安全**：Hub PDP，ToolGateway/MS/Hub 为 PEP；agent 身份 `actorKind:agent` + `onBehalfOf` + grant；禁止 service principal 写模型；MCP 用 OAuth/JWT（stdio 仅本地），无匿名写。
- **Direct edit**：外部 MCP 不直接驱动前端 EditTools；仅嵌入式 UI leader 使用标准 `EditTools.startCommand` + IPC；服务端 direct-edit runtime 需独立 ADR，不做任意 RPC 旁路。
- **模型网关**：provider registry、服务端密钥、成本/配额/超时、无静默降级；上下文只来读取工具；记忆按用户/文档/租户隔离。
- **评测**：版本化 AI eval 语料（工具计划/参数、草图/特征/树编辑、失败/重试、HITL、注入/越权/跨租户、成本/延迟）；CI 用 mock provider，验收用真实模型；不得伪造数字。
- **可观测**：tool.call trace（traceId/opId/tool/mode/actor/document/payload+plan digest/status/journalSeq/auditSeq/resultRevision/undoGroupId/latency/error），模型 token/成本/延迟；默认不记录原始敏感 prompt。
- **不做**：Model IR 作为第二设计源、直接几何、第二套 API、绕过租约/ACL、静默不可逆。

### 分阶段
1. **P0 决策/契约**：P-09 AI plan、X-007/C-009 schema、权限矩阵、agent 身份/OBO delete/manage、auditSeq 来源、direct-edit 边界、FeatureOpCommand 是否公开。
2. **P1 只读 MCP/Harness**：ToolGateway read、auth/ACL、零写、schema；外部 MCP read-only。
3. **P2 特征/树写 + HITL**：命令信封、preview token、confirmation、batch/undo/receipt。
4. **P3 草图 v2/直改桥**：applySketchEdit、UI leader 直改、审计。
5. **P4 Harness/模型网关**：模型选择/密钥/成本/上下文/记忆/预算。
6. **P5 Eval/观测/发布**：eval 语料、注入/越权、trace/成本、规模。

### 验收
- MCP schema 22/22 覆盖；读零写；preview/HITL/重放/过期；写事务/undo；idempotency；草图 v2；direct edit E2E；注入/越权负例；eval/成本；真栈 E3。

### 风险
- manifest 风险全 safe/缺类型；FeatureOpCommand 未公开；auditSeq 无产品源；Hub OBO 无 doc.manage；外部 MCP 无写会话/租约；direct-edit 仅前端；模型成本/权限。

---

## M10 数据 / 文档 / 版本

### 目标
Hub 文档/版本/ACL/changeset/checkpoint；typed tabs；设计版本绑定；schema/迁移；导入导出作业。

### 当前基线（代码事实）
- Hub 有 append-only changeset、chain hash、locks、Named Version、checkpoint control plane；Named Version 创建不要求 checkpoint，版本打开可能 `CheckpointNotReady`。
- checkpoint 默认 generation OFF；没有设计绑定（rowsHash/portsHash/sketch pins/journal high-water），Hub 不解释特征树。
- 写租约在 MS 进程内（30s TTL），Hub 允许最多 10 个 briefcase；push 无 expected-head；单写者是部署假设，不是端到端强制。
- typed tabs 是契约，产品 B tabs 仍走 Part Studio registry；schema 1.0.6/1.0.7 additive default off，无回填/迁移。

### 技术路线
- Hub = 文档/版本/PDP；MS = 设计权威；worker = checkpoint/restore/duplicate。
- **设计版本绑定**：Named Version + checkpoint + `rowsHash/portsHash/sketch pins/journal high-water/schema versions`；未 ready 显式 pending。
- **写租约/expected-head**：持久化租约/fence；push 带 expected head；stale 409。
- **typed tabs**：Part Studio/Assembly/Drawing/Variable Studio/Imported/Derived；不再用 UserLabel 前缀发现。
- **schema/迁移**：文档版本门；旧文档只读；显式迁移/备份/回滚；读时零回填。
- **导入导出**：Job/SPI；DXF/STL/OBJ/3MF；许可格式 fail-closed。

### 验收
- relational e2e；changeset/checkpoint/restore；version 绑定；租约/并发；schema 迁移；导入导出；ACL。

### 风险
- checkpoint 默认 off；Named Version 无 checkpoint；无内容 diff；单写租约；Hub 不解释特征树。

---

## M11 前端 / 交互 / 渲染

### 目标
产品宿主、Viewer/Editor、Part Studio UI、树/草图/特征/装配/AI UI；iTwin WebGL 唯一渲染底座。

### 当前基线（代码事实）
- v1 前端闭环已可跑：Part Studio 打开/权限/scope、草图工具、FeatureOp 对话框、树/bodies 刷新、undo/redo、autosave/version。
- 树数据在 `useFeatureSystem` hook，zustand 只存 UI 状态；tree/bodies/variables/sketch 多读面，无统一 revision token。
- 无 reorder 拖拽；rollback bar disabled；typed history 仅隐藏诊断；solver DOF/冲突无产品面板。
- 特征对话框 9k 行、8 类可 edit；结构键锁定；部分特征只读/gated；无统一 manifest 表单。

### 技术路线
```text
apps/web
  -> PartStudioReadModel
  -> PartStudioCommandService
  -> viewer/editor (iTwin)
  -> tree/sketch/dialogs/selection/undo
```
- **单读模型/命令层**：tree/bodies/variables/sketch 共享 revision/epoch；不并存第二棵树。
- **Editor/Viewer**：标准工具基类、EditTools、选择 authority、undo 标准事件；不自管状态机。
- **草图 UI**：session/工具/约束/尺寸/求解状态/区域预览；批提交。
- **特征 UI**：manifest 表单；条件字段；输入选择；preview；错误映射。
- **树 UI**：状态/过滤/文件夹/rollback/reorder（后端命令存在时）；预览 overlay。
- **渲染**：iTwin WebGL；材质/离线渲染独立 ADR；不新增第二渲染平台。

### 验收
- E3 真栈 UI；artifact-mode；性能/可访问性；无第二树/选择/undo；错误恢复。

### 风险
- hook 分散/双读；store 单例跨 tab；v1/v2 适配；reorder/rollback 前端模拟；solver 状态缺失。

---

## M12 质量与证据

### 目标
E0–E4 证据、真栈、parity、性能、CI 门；独立签收，不实现者自证。

### 技术路线
- 测试金字塔：E0 单元/合同；E1 StandaloneDb/组件；E2 隔离真栈；E3 真 UI；E4 发布/规模。
- Golden loops：草图→约束→区域→特征→树→undo→save/reopen→version→AI。
- 证据 schema：evidenceId/commit/bundle/freeze/compose/ports/seed/commands/red tests/logs/trace/runner/QA。
- Parity/性能/能力账本；`covered/partial` 不升级 `full`。
- CI/负例/known-red；失败显式。

### 验收
- 每切片 E2/E3；独立 runner/QA；证据可复核；无伪造/无静默 skip。

### 风险
- jsdom-only 冒充真栈；测试数量硬编码；known-red 隐藏；环境漂移。

---

## M13 安全与合规

### 目标
单写者安全、ACL/租约/审计、密钥、许可/开源合规；未授权能力 fail-closed。

### 技术路线
- Hub PDP；MS/worker/storage PEP；每个入口 fail-closed。
- 写租约/fence/expected-head；actor 归因；审计。
- 密钥缺失拒启；CORS/限流/负例；日志脱敏。
- ACIS 仅 Modeler+Polyhedra；InterOp/STEP/IGES/healing 等未授权 fail-closed。
- libslvs GPL 仅纯云 SaaS；on-prem/客户端交付前替换/合规。
- SBOM/许可证/发布门；公共仓不写私有源码/证据/密钥。

### 验收
- 安全负例；ACL/租约；许可 gate；SBOM；发布门。

### 风险
- 单写者假设；BFF 例外；租约进程内；GPL/ACIS 边界。

---

## M14 项目治理

### 目标
ADR/AIRR/CCB/ARB、接口冻结、X 项、版本列车、发布配对、任务登记。

### 技术路线
- 先论证后编码；新包/RPC/schema/native/渲染/求解器/迁移必须 ADR/AIRR。
- X-001..X-010 跨仓接口；producer→consumer；双端配对。
- 冻结矩阵/例外/能力账本/任务 registry 同 PR。
- Gate/Release 独立；release owner 执行；证据独立签收。

### 验收
- ADR/AIRR/CCB 记录；冻结/例外；任务/派工一致；发布 manifest/digest/provenance。

### 风险
- 文档/状态漂移；虚拟任务/范围依赖；包多 owner；自批。

---

## M15 闭环集成（新增交付层）

### 目标
把 M01–M12 的成果按可运行纵向切片串成闭环；不改变 canonical 46 包/330 行/19 槽计数，作为交付门叠加。

### 技术路线
```text
VS-0 v1 baseline
  -> VS-C0 契约基线
  -> VS-SK 草图切片
  -> VS-EX 特征/求值切片
  -> VS-TR 树读/基础编辑
  -> VS-BIS BIS spike/Go-No-Go（可与 SK/EX 并行，必须在 PS 前关闭）
  -> VS-PS 持久化/版本
  -> VS-QA 独立证据

后续（不阻塞第一闭环）:
VS-TR -> VS-4 完整树编辑
VS-PS -> VS-AI AI/MCP
```

| 门 | 范围/交付任务 | 主责槽 | 入口（已具备） | 出口 |
|---|---|---|---|---|
| `VS-0` | v1 草图→拉伸→树→undo→save/reopen | B3（B2 参与） | 当前 v1 路径 | E2/E3 baseline |
| `VS-C0` | HistoryRow/ports/identity/manifest/command envelope | C1（A0 评审） | Owner/CCB 授权；现有 v1 契约与 task registry | E0/E1 合同；明确 task ID |
| `VS-SK` | 创建草图→约束/尺寸→求解→区域→undo | B3 | VS-C0；v1 求解/Track A 决策 | E2/E3 草图闭环；区域稳定 |
| `VS-EX` | 区域→Extrude→单输出 evaluator→body | B2 | VS-SK；N-105E；B-011S 单输出 | E2/E3 区域→body；同步失败零写 |
| `VS-BIS` | BIS spike S-01..S-06 / Go-No-Go | H1（N1/B1/C1 参与） | FT-01/02/03、FT-05 草案；隔离栈 | E1/E2 spike 证据 + Go/No-Go |
| `VS-TR` | canonical tree read + suppress/rename/delete | B1 | VS-EX；VS-C0 树契约 | E2/E3 单树/一 undo |
| `VS-PS` | save/reopen/cold rebuild/version | H1 | VS-TR；B-014S undo 证据 | E2 版本/重开证据 |
| `VS-AI` | MCP/Harness read/write+HITL | B5 | VS-PS；X-007 schema；HITL | E3 AI 闭环 |
| `VS-QA` | 独立 E2/E3/证据/门 | Q1 | 各 gate 交付 | evidenceId/签收；无自证 |
| `VS-4`（后续） | reorder/rollback/copy-paste/group/folder/repair | B1（C2 参与） | VS-TR；ADR/cursor 契约 | E2/E3 完整树层；不阻塞 VS-PS |

> **入口/交付分离**：表中的“范围/交付任务”是本门要交付的任务，不是入口；入口只列已经完成的上游证据。`S/V1/F/E/H/R/M` 拆分是提案，并入 registry 会改变 330 计数；在并表前 M15 是派工叠加层，不是 canonical 排期。完整 `B-101` 仍依赖 `B-011/B-012`；`B-101S` 只依赖 `B-011S`，不删除 `B-012`。VS-SK 第一闭环不要求 `NS-003/004/007`（Track B）。

### 关键依赖（必须显式）

> 方向：`A → B` 表示 **B 依赖 A**（与团队派工 §2.2 一致）。

- `B-140V1 → C-030S`、`B-142V1 → C-033S`、`B-142V1 → B-142aS`、`B-142aS → B-101S`。
- `B-010 → B-011S`、`B-011S → B-101S`、`N-105E → B-101S`、`B-101S → B-014S`、`B-101S → C-040S`。
- `B-015H → C-024C`、`C-024C/B-015H → C-024U`、`C-026S/C-024C/B-014S → B-017S`、`B-017S/C-024U → C-027S`。
- `B-014S → DM-009`、`DM-007/8/9 + H-002/3 + SCH-001/4 → VS-PS`。
- `FT-01/02/03 + FT-05 草案 → VS-BIS`；`VS-BIS Go → VS-PS`；VS-BIS 可与 VS-SK/EX 并行。
- `X-007b → B-160`、`B-160/B-101S → B-161S`、`C-060/B-161S → C-061`、`B-161S/VS-PS → B-170S`、`B-170S/C-024U/C-027S/C-040S → C-070S`。

### 不进入第一闭环
- 全量特征族 `B-101F..B-121`、`B-145..B-149`；tree reorder/rollback/copy-paste/group/folder/repair 的完整范围（VS-4 另立）；装配 M08；SolverCore Track B/自研；完整 AI Harness；材质/配置/渲染/发布。

### 验收
- 每个 gate 上游证据齐备才可开工；Q1 独立签收；Gate 结论不因切片改变。

---

## 16. 技术路线优先级

1. **P0**：M01 命令/历史/端口契约；M04 ordered evaluator 单输出切片；M05 草图 v2/区域；M06 Extrude 单区域；M07 树读/基础编辑；M10 版本/重开。
2. **P1**：M02 内核 op 结构化结果/拓扑；M03 SolverCore 2D；M11 单读模型/命令服务；M12 E2/E3。
3. **P2**：多输出/变量/派生/直接编辑；M07 完整树编辑；M08 装配；M09 AI 写；M13/M14 治理收口。
4. **P3**：全量特征族/曲面/钣金/框架/图纸/材质/离线渲染/多用户。

---

*模块技术路线（2026-12-12，Proposed）。按“契约→执行→草图→特征→树→持久化→AI”的顺序闭环；不以功能数量替代闭环证据。*

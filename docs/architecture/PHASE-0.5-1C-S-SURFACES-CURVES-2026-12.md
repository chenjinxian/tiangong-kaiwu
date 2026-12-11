# Phase 0.5 — 1C-S 曲面/曲线规划与决策包（2026-12）

> 状态：**Phase 0.5 规划/决策包草案（Draft；owner/ARB 未签字）**。本文只做范围、
> 内核/许可差距、数据契约问题、分阶段与验收规划；**不实现 1C、不新增 FeatureType、
> 不改 shared/RPC/schema/UI、不启动真栈/e2e/ctest、不宣称 Onshape 等价**。
> G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始不变。
> **状态更新（2026-12-08）：Phase 0.5/1C 规划输入保留；执行顺序由 Phase 1 总计划
> （[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代（1C 对应 P1-B）；本文不是当前开工门。**
>
> 关联：`PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md`（1C 纳入 Phase 1，owner-approved）、
> `PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md`（1C 只规划）、
> `G2-DECISION-PACKAGE-C1-C4-2026-12.md`（C1–C4 依赖）、
> `REFERENCE-ARCHITECTURE-V1-2026-12.md`（契约/端口/TopologyRef）、
> `docs/parity/KERNEL-BOUNDARIES.md`（许可边界）、
> `docs/research/lubancad-architecture-assessment/07-KERNEL-AND-NATIVE.md`（曲面族评估）。

## 0. 结论摘要

1. **范围**：1C-S = Onshape 曲面 7 工具 + 曲线 11 工具，共 **18 工具**；D1 已把 1C
   作为 Phase 1 独立子轨道纳入，但 Phase 0.5 只做 ADR/内核/许可/验收计划，不实现。
2. **现状为 0 能力**：shared `LubanFeatureType` 为 21 个既有类型（`opDsl` 21/21），
   无曲面/曲线 FeatureType；能力账本只有 `ui.curves`/`ui.surfaces` 两条 `gated`
   UI 键，无逐工具能力行；当前 body 契约只有 `LubanCAD.BodySolid`，`bodyType`
   仅 `SOLID | THIN` 且注明 `SURFACE 未实现`；没有 sheet/curve 的标识、存储、
   显示、选择与列表。
3. **真正阻塞不在 UI**：在**片体/曲线底座 + 内核算子层 + 许可**。公开评估把曲面族
   评为 **C**：无 fill/boundary/ruled/trim/extend/offset surface 算子层；`SewBodies`
   只有 pairwise 精确缝合，tolerant stitch 未授权。`OffsetFaces`/`OffsetBody`/
   `OffsetEdges`/`IntersectSheetFaces` 是公开候选，但 “待暴露/待 ctest”，不能当作
   已可用。
4. **建议首切片（Phase 1，不是现在）**：先曲线后曲面——Wave 1a 曲线底座 +
   Composite/3D Fit/Bridging；Wave 1b Projected/Intersection/Trim；再按
   Offset/Ruled/Boundary/Fill/Move Boundary/Mutual Trim 的顺序做曲面；
   Constrained Surface 依赖拟合/偏差模型，最后或书面后置。
5. **Top 5 阻塞/决策**：① 逐 op 内核/许可证据（1CS-D2）；② 片体/曲线底座
   （1CS-D3）；③ C1 manifest/params、C3 拓扑引用、C2 端口/多输出（1CS-D4/D6/D7）；
   ④ 连续性与片体/曲线 oracle（1CS-D5）；⑤ 1C-S owner/团队/法务签字
   （1CS-D11）。

> 本文所有 “Modeler 候选” 都是**待证假设**，不是许可结论；任何授权以法务/内核
> owner 的书面结论为准。本文没有访问私有 native 源码，也没有运行任何内核测试。

---

## 1. 范围、口径与不做什么

### 1.1 范围

| 类别 | 工具数 | 工具 |
|---|---|---|
| 曲面 | 7 | Offset Surface、Boundary Surface、Fill、Move Boundary、Ruled Surface、Mutual Trim、Constrained Surface |
| 曲线 | 11 | Projected Curve、3D Fit Spline、Bridging Curve、Composite Curve、Intersection Curve、Trim Curve、Isocline、Offset Curve、Isoparametric Curve、Edit Curve、Routing Curve |

**Helix 范围问题**：公开 ribbon 注册表在平面/曲面/曲线飞菜单中列出 **7 曲面 + 12
曲线入口（含 Helix）**（`luban-cad/apps/web/src/modules/part-studio/ribbon/ribbon-registry.ts:726-744`），
而 Onshape Help 语料与 D1 把 1C-S 计为 **7 + 11**，Helix 单独归类。Helix 是否纳入
1C-S 属于范围问题（1CS-D1），不能以“UI 有入口”反推它是 1C-S 第 12 个曲线工具。

### 1.2 明确不做（本文与 Phase 0.5）

- 不实现任何 1C-S FeatureType、工具、对话框、内核 op、PSBRep op、editor IPC、
  backend evaluator 或 UI 激活。
- 不接 ACIS InterOp/healing/STEP/IGES/Parasolid，不使用 tolerant stitch。
- 不使用 TrueForm 曲面/曲线作为 Phase 0.5 依赖（TrueForm 当前 M0，私有）。
- 不做 1C-M（钣金/框架/Flex PCB）、1C-B（MBD/PMI/材料/外观/表格）。
- 不做 Assembly/Drawing/PDM/Release/BOM/CAM/PCB/Render/Simulation；不做移动端
  专属能力；不宣称实时协同。
- 不修改 C1–C4 决策；不把 `gated` 当作隐藏内核/许可缺口的工具。
- 不勾 Gate、不宣称 1C 完成或 Onshape “full” 等价。

---

## 2. 18 工具语义矩阵

> 内核列只基于**公开**证据；`Modeler 候选（已列 op）` 表示公开边界文档里有一个
> 可能相关的 Modeler op，但 op→工具映射未证；`未知` 表示公开文档没有算子证据，
> 必须由私有探针/内核 owner 确认。Phase 0.5 动作定义：
> **Plan** = 现在可写规格/oracle 草案，不冻结；**Gate** = 规格冻结与接线必须等
> 内核/许可探针结论；**Defer** = 等底座或后续波次，仅登记范围。

### 2.1 曲面（7）

| # | 工具 | Onshape 输入 → 输出 | 关键参数/分支 | 主要依赖 | 内核/许可候选（公开） | Phase 0.5 |
|---|---|---|---|---|---|---|
| S1 | **Offset Surface 偏移曲面** | 面/曲面/草图区域 → 一个曲面；多输入面可合并为一个；距离 0 = 原位复制 | 距离、反向箭头；记住上次距离/选项 | 面/曲面引用、草图区域、拓扑引用 | **Modeler 候选（已列 op）**：`OffsetFaces` 已用、`OffsetBody` 待暴露；片体偏移映射未证 | Gate |
| S2 | **Boundary Surface 边界曲面** | U/V 边界轮廓（曲线/边）→ 四边封闭曲面；New/Add | **7 种边界条件**：无、垂直于轮廓、与轮廓相切、匹配相切、匹配曲率、法向方向、相切方向；±幅值；面；显示等参线；Merge all/Merge scope | 曲线/边引用；相邻面连续性；拓扑引用 | **未知**：公开无曲面构造算子；Modeler 候选；精确/宽容缝合风险 | Gate |
| S3 | **Fill 填充** | 闭合边界边/曲线（+相邻面、guides）→ 曲面；New/Add；Add + 闭合可自动成实体 | 逐边连续 G0/G1/G2；相邻面；Guides Sampled/Precise；显示等参线 | 边/曲线引用；相邻面；guide 点/顶点/草图点/曲线 | **未知**：n 边填充 + 连续性/缝合风险；公开无算子 | Gate |
| S4 | **Move Boundary 移动边界** | 曲面 + 边界边 → 延伸/裁剪后的曲面 | Trim/Extend；相切传播；Blind / Up to face / Up to part/surface / Up to vertex；负距离=裁剪；偏移距离；保持曲率 | 曲面 body、边界边、面/顶点引用 | **未知**：trim/extend 候选；公开无算子 | Gate |
| S5 | **Ruled Surface 直纹曲面** | 边/草图线/曲线 → 直纹曲面；允许多输入 | 类型 Normal/Tangent/Aligned with direction/Angled from direction；角度/距离；反向；参考面；逐顶点覆盖（含 Up to vertex）；三次插值；Ruled lines 1–100（缺省 40）；4 种角处理（Spun/Extended/Loft corner/No corner） | 边/曲线/草图引用；参考面；顶点覆盖 | **Modeler 候选（未列 op）**：有扫掠/放样 skinning，但无公开 ruled-surface op | Gate |
| S6 | **Mutual Trim 互相修剪** | 两组相邻连续曲面 → 修剪后的曲面；Merge 开/关 | Group 1/2；每组保持对侧；Merge 缺省开（合并为一个曲面） | 曲面/面引用；邻接/连续性；拓扑引用 | **Modeler 复合候选**：`IntersectSheetFaces` 待 ctest、`BooleanCut` 内核+编辑器已通但产品待接线、`SewBodies` 仅精确；组合映射未证 | Gate |
| S7 | **Constrained Surface 约束曲面** | 点/顶点或网格 → 拟合曲面 | 点法向/Mate connector/翻转；Tolerance；Optimize Performance/Smoothness；Deviation/Show deviation（Maximum/All）+ Limit | 顶点/点引用；网格 body/面；Mate connector（gated） | **未知**：点/网格拟合；Modeler/Polyhedra/TrueForm 均未证 | Defer（先拟合 ADR） |

### 2.2 曲线（11）

| # | 工具 | Onshape 输入 → 输出 | 关键参数/分支 | 主要依赖 | 内核/许可候选（公开） | Phase 0.5 |
|---|---|---|---|---|---|---|
| C1 | **Projected Curve 投影曲线** | 两草图 → 投影交线；或边 + 目标面 → 面上曲线 | 两草图 / Curve to face；Normal to target / Direction；Approximate；结果须为单条连续曲线 | 草图/面/边引用；拓扑引用 | **未知**：曲线投影/求交；Modeler 候选 | Plan（投影探针 + 规格） |
| C2 | **3D Fit Spline 3D 拟合样条** | 顶点或相切连续边 → 3D 拟合样条；可闭合 | Closed；起点/终点方向（线/Mate connector）；幅度；端点匹配曲率；Approximate；Reorder items | 顶点/边引用；Mate connector（gated） | **未知**：曲线拟合；Modeler 候选 | Plan（拟合探针 + 规格） |
| C3 | **Bridging Curve 桥接曲线** | 起/终点或顶点（可带面）或 Mate connector → 桥接曲线 | Match position/tangent/curvature/flow（G0/G1/G2/G3）；Control points 或 Magnitude（>0，缺省 1）/Bias（1e-4–0.999）；编辑端点位置；记住上次连续性 | 顶点/面/MC 引用；拓扑引用 | **未知**：blend/连续性；Modeler 候选 | Plan（G0–G3 连续性探针 + 规格） |
| C4 | **Composite Curve 复合曲线** | 相连的边/草图实体/曲线 → 一条或多条曲线；源不被消费 | 必须在顶点相接；不得重叠/相交；不连续选择可产出多条；可作 Loft 轮廓 | 边/草图/曲线引用；曲线标识 | **应用/拓扑组合**：公开无内核 op；曲线标识/序列化未知 | Plan（先定曲线标识/序列化） |
| C5 | **Intersection Curve 相交曲线** | Group 1/2 的面/曲面/平面/零件 → 交线 | 仅跨组；可多条；Approximate；pattern/reapply 注记 | 面/曲面/平面/body 引用；两组 | **Modeler 候选（部分）**：`IntersectSheetFaces` 待 ctest；通用面/平面/body 求交未知 | Gate |
| C6 | **Trim Curve 修剪曲线** | 曲线 + 修剪实体（曲线/面/边/平面）或 Mate connector → 修剪/延伸曲线 | Trim/Extend；Up to entity（须相交）或 Mate connector（可不交）；Help point；反向；Extend Blind/Up to entity；曲率/相切延伸；草图实体须先复合 | 曲线/面/边/平面/MC 引用 | **未知**：曲线裁剪/延伸；Modeler 候选 | Gate |
| C7 | **Isocline 等倾线** | 面 + 参考方向 + 角度 → 等倾曲线；可 Split | 方向反向；相对参考的角度；沿等倾线分割面 | 面引用；方向引用 | **未知**：曲面分析；Modeler 候选 | Defer（在片体底座后） |
| C8 | **Offset Curve 偏移曲线** | 边 + 目标面 → 偏移曲线；`Offset, extend and split` 输出分割面而非独立曲线 | 距离；Geodesic/Euclidean；翻边；Gap fill Linear/Round；Scope Offset / Offset and extend / Offset, extend and split；Trim/Start/End/Equal；Targets；Approximate；分支边报错 | 边/面引用；拓扑引用 | **Modeler 候选（已列 op）**：`OffsetEdges` 待 ctest；传播语义未证 | Gate |
| C9 | **Isoparametric Curve 等参曲线** | 面/曲面 → U/V 等参曲线 | U/V；等距 + 实例数，或 Location 0–1（0.5=面中心）；点/MC；X 删除单条/CLEAR all | 面/曲面引用；MC（gated） | **未知**：曲面等参提取；Modeler 候选 | Defer（在曲面后） |
| C10 | **Edit Curve 编辑曲线** | 现有非自交线性草图实体/曲线 → 重建/修改曲线 | 固定层级 Approximate → Elevate → Planarize → Edit control points；Target degree/Max control points/Tolerance/Keep derivatives；Planarize Best fit/Lock ends/YZ/XZ/XY/Custom；控制点 Reference/XYZ offset/Weight；XYZ 或 UVN；Show details/deviation | 曲线/草图引用；曲线标识 | **未知**：升阶/平面化/控制点编辑；Modeler 候选 | Defer（高级曲线编辑） |
| C11 | **Routing Curve 布线曲线** | 点/顶点、曲线采样或 CSV → 插值样条（三次）或折线 | Interpolated/Polyline；Bend radius 缺省 0；Target length；Vertex/Curve/CSV（6 单位）；Closed；Point reference Origin/Vertex/Curve/Relative；Derivative/triad/magnitude；Segments/Orthogonal path；LRA 表；不能由变量驱动 | 顶点/边引用；CSV；参考坐标系；拓扑引用 | **应用/未知**：样条/折线生成 + 曲线表示 | Defer（独立数据路径） |

### 2.3 跨工具结论

1. **“曲面”不是一种实体 kind**：Onshape 的曲面是 Parts > Surfaces 的片体对象；
   曲线在 Curves 列表；Fill Add + 闭合可自动成实体；Mutual Trim 可合并曲面。
   当前产品契约没有这些区分，不能仅靠 UI 模拟。
2. **连续性不是单一枚举**：Boundary 有 7 种边界条件（不只是 G0–G3）；Fill 逐边
   G0/G1/G2；Bridging G0/G1/G2/G3；Move Boundary 保持曲率；Constrained 用偏差/
   容差。manifest 必须按工具建模可见字段与缺省，不能用一颗“万能近似对象”糊过去。
3. **近似参数组共享但不通用**：多数曲线工具有 Target degree/Max control points/
   Tolerance/Keep derivatives/Show deviation；曲面工具另有自己的 tolerance/
   deviation/merge 字段。字段可见性、缺省与校验必须逐工具定义。
4. **多输出是真实的**：Composite（多条）、Intersection（多条）、Mutual Trim
   （合并或多片）、Offset Curve（extend/split 作用到面）、Fill（曲面或实体）、
   曲面合并都可能多输出；C2 当前只冻结端口信封与 split/mirror 双端口证明，
   DAG/多输出执行属于 D11。1C-S 不能假设自己已经拥有多输出能力。
5. **Merge 是许可/缝合问题，不是复选框**：Boundary/Fill/Mutual Trim 的 merge
   可能要求缝合；公开证据只有 pairwise 精确缝合、tolerant stitch 未授权。
   Merge 必须 fail-closed 或受限于已证精确场景，**不得静默忽略**。

---

## 3. 当前状态与缺口

| 层 | 当前公开事实 | 1C-S 缺口 |
|---|---|---|
| 能力账本 | 126 行、`full=0`；只有 `ui.curves`/`ui.surfaces` 两条 `gated` UI 行 | 0 条逐工具能力行；不能用 `gated` 掩盖内核/许可缺口（应登记 `planned`/`blocked-*`） |
| shared 类型 | `LubanFeatureType` 21 个既有类型；`opDsl.FEATURE_TYPES` 21/21 | 0 个曲面/曲线 FeatureType；新增属于 manifest/C1 变更，不是局部添加 |
| Feature Manifest v0 | v0 覆盖 21 个 FeatureType 的 feature params；新增类型必须先有条目；manifest 是封闭集合 | 18 工具的参数 schema、`paramsVersion`、输入/输出、迁移与测试向量全部缺失 |
| UI 能力 | `surfaces: 'gated'`、`curves: 'gated'`；ribbon 7 曲面 + 12 曲线入口（含 Helix）全部走能力引导 | 无真实工具/对话框/后端调用；Helix 范围未定 |
| body/几何契约 | 只有 `LubanCAD.BodySolid`；`BodyInfo` 无 body kind；`bodyType?: "SOLID" \| "THIN"`，注释明确 `SURFACE 未实现` | 无 sheet body、curve body、曲面/曲线列表、按 kind 的标识与生命周期 |
| 拓扑引用 | C3 提案含 face/edge/vertex，但 vertex 明确 `unsupported`；曲线端点/片体边界边身份无定义 | 曲线工具大量依赖顶点/MC/端点；曲面工具依赖片体边界边；无法安全拾取/重算 |
| 内核 | 曲面族评估 **C**；无曲面构造算子层；`SewBodies` 仅 pairwise 精确；`OffsetEdges`/`OffsetBody`/`IntersectSheetFaces` 待暴露/待 ctest | 无产品化曲面/曲线算子链；逐 op 许可与 ctest 未知 |
| 测试/证据 | 无 1C-S 单元/契约/StandaloneDb/真栈/oracle；账本无证据 | 18/18 工具七维证据为 0；本文未运行任何栈/ctest/live Onshape |

### 3.1 无法在公开证据下断言的事项（诚实状态）

以下全部标记 **Unknown / Not run**，必须由指定 owner 或私有证据确认；本文不臆造：

1. 每个曲面/曲线工具对应哪个 ACIS Modeler API，是否在 Modeler+Polyhedra 内，
   还是属于 InterOp/healing 或另行授权的 “Advanced Surfacing”。
2. 精确缝合是否足以支撑 Boundary/Fill/Mutual Trim 的 merge，还是这些能力天然
   需要 tolerant stitch/healing。
3. 片体/曲线几何能否通过当前 iModel/BRep/tile 路径序列化、冷重开、显示、选择。
4. 原生层能否以可接受的连续性/偏差创建/裁剪/偏移/拟合曲线与片体（无公开 ctest）。
5. 拓扑 ID 方案是否覆盖片体边界边与曲线端点；C3 顶点当前是 `unsupported`。
6. 是否存在 Onshape 兼容的曲面面积/曲线长度/连续性/偏差严格 oracle；现行严格
   oracle 只定义 body 的 volume/centroid/bbox（`docs/parity/STATUS-DEFINITIONS.md:22,48,53-60`）。
7. 片体/曲线操作的性能/规模基线。
8. Helix 是否在 1C-S 范围内。
9. 任何 Onshape parity、授权或 “full” 结论。

---

## 4. 许可评估

### 4.1 公开许可基线

- ACIS 授权仅 **Modeler + Polyhedra**；InterOp、healing、STEP/IGES 等未授权，
  一律不接线；Delivery 无 STEP/IGES DLL（`docs/parity/KERNEL-BOUNDARIES.md:9-13`；
  `docs/research/lubancad-architecture-assessment/07-KERNEL-AND-NATIVE.md:140`）。
- `SewBodies` 只有 pairwise 精确 stitch，`gapWidthBound/nIterations` 不生效；
  tolerant stitch 明确 “Not authorized”（`07-KERNEL-AND-NATIVE.md:82,140`）。
- `ThickenSheet` 是 InterOp 路径，维持 `blocked-license`，不得用于把曲面变成实体。
- `ReplaceFace` 仍 blocked（编辑器 IPC/内核路径未通，见 `docs/adr/0014-move-face.md:21`）；
  `DeleteFaces` 为 `blocked-kernel`。
- 新 ACIS op 必须走 ADR-0021 协议：许可审计 → 原生 ctest → PSBRep op → editor IPC
  → backend evaluator → 真栈 → 示例批次（`docs/parity/KERNEL-BOUNDARIES.md:49-51`）。
- 产品规则：失败 fail-closed；近似几何不得支撑 `full`/strict；非零状态保留旧几何；
  禁止假成功/静默 no-op。

### 4.2 操作分类（候选，不是法律意见）

| 操作组 | 公开 Modeler 证据 | 许可候选分类 | 需要证明 | 处置 |
|---|---|---|---|---|
| Offset Surface | `OffsetFaces` 已用；`OffsetBody` 待暴露 | **Modeler 候选**，片体偏移映射未证 | 许可审计 + 片体偏移 ctest；确认不依赖 InterOp | Gate |
| Offset Curve | `OffsetEdges` 列出、待 ctest | **Modeler 候选** | 许可审计 + 传播 ctest | Gate |
| Intersection Curve | `IntersectSheetFaces` 列出、待 ctest | **Modeler 候选（部分）**：仅片体-面求交有公开证据 | 原生 ctest（空交/自交/相切） | Gate |
| Mutual Trim | `IntersectSheetFaces`、`BooleanCut`、`SewBodies` | **Modeler 复合候选**，trim/stitch 映射未证 | 原生 ctest + 精确缝合证明 + 许可 | Gate |
| Boundary/Fill/Move Boundary/Ruled | 公开无曲面构造算子层 | **未知**，可能需 healing/宽容缝合 | 逐 op 许可审计 + 原生探针后才能冻结规格 | Gate |
| Constrained Surface | 公开无拟合/点云算子 | **未知**，Modeler/Polyhedra/TrueForm 未证 | 先立拟合 ADR + 探针；显式偏差分类 | Defer |
| Projected/3D Fit/Bridging/Composite/Trim/Isocline/Isoparametric/Edit/Routing | 公开无专用算子 | **未知**，Modeler 候选或应用/拓扑组合 | 逐 op 探针；不得假定 Modeler | Plan/Defer |
| `ThickenSheet`（相邻，不属 1C-S） | InterOp 路径 | **blocked-license** | 不接线；不得作为曲面→实体捷径 | Blocked |
| `ReplaceFace`/`DeleteFaces`（相邻） | Healing / 内核限制 | **blocked-license / blocked-kernel** | 不属 1C-S | Blocked |
| InterOp/STEP/IGES/Parasolid/healing | 未授权 | **Excluded** | 不接线；不宣称导入/修复 | Excluded |

### 4.3 必须 fail-closed 的操作/选项

1. 探针显示依赖 InterOp/healing/tolerant stitch 的任何 op → `blocked-license`，
   即使原生 smoke 能跑也不得产品化。
2. Boundary/Fill/Mutual Trim 的 merge 选项：只有精确缝合被公开证据支持；需要
   宽容缝合/修复的场景必须失败或禁用该选项，不得静默忽略 `Merge all`/`Merge scope`。
3. Fill 的 Precise guides/G2/闭合 Add 自动成实体：内核不能保证时返回结构化错误，
   不得降级为近似后宣称成功。
4. Constrained Surface：若拟合只能近似，必须标 `approx`/`blocked`，不得 strict。
5. Offset Surface 距离 0 复制：必须是显式复制结果，不能静默 no-op。
6. Intersection Curve 同组/无交：返回显式空结果/失败，不得伪造曲线。
7. Trim Curve 的 `Up to entity` 不相交必须失败；Mate connector 是显式例外。
8. Composite Curve 重叠/相交必须失败；不连续选择可产出多条，不得静默合并。
9. Offset Curve 分支边必须失败；`Offset, extend and split` 不得伪造独立曲线。
10. Ruled Surface 方向不可用/自交要求必须红色失败且不产出退化曲面。
11. 所有 1C-S 工具：禁止 ACIS InterOp、STEP、第二几何内核、近似几何冒充 `full`。

### 4.4 法务/owner 待答问题（本文不宣称授权）

1. Modeler 许可是否覆盖曲面构造、偏移、裁剪、延伸、缝合、曲线创建/编辑/拟合
   API？“Advanced Surfacing” 是否单独计费/单独授权？
2. 精确缝合是否唯一被授权的缝合方式？1C-S 是否有天然需要 tolerant stitch/healing
   的场景？
3. Polyhedra 是否覆盖 Constrained Surface 的网格/点云输入？拟合属于 Modeler API
   还是内核之外的自研算法？
4. Delivery/SBOM 如何证明批准的曲面/曲线 op 不需要 InterOp DLL？
5. 法务签字前，团队能否公开把某个 op 标为 “Modeler”？
6. Onshape Help 文本是否足够作为公开规格来源，还是需要单独的参考数据许可审查？
7. TrueForm 未来的曲面/曲线能力是否进入任何 Phase 0.5 gate？（建议：否；M0 私有，
   不作依赖。）
8. 逐 op “许可 gate” 由谁签：法务、内核 owner，还是两者？答案为 “unknown” 时的
   停止条件是什么？

---

## 5. 数据契约问题（消费 C1–C4，不修改它们）

### 5.1 FeatureType / params

- 建议采用 `curve.*` / `surface.*` 账本分类；FeatureType 名称仅作示意（如
  `curveComposite`、`surfaceBoundary`），必须由 C1/ARB 冻结，不能由实现自创。
- 顶层 `paramsVersion` 按 C1-D2；共享曲线近似对象（Target degree/Max control
  points/Tolerance/Keep start-end derivative/Show deviation）按工具控制可见性。
- 连续性/条件枚举按工具分别定义：Boundary 7 条件、Fill 逐边 G0/G1/G2、
  Bridging G0–G3；不得折叠为一个全局枚举。
- 输入引用：`TopologyRef`（C3）用于 body/face/edge/vertex；草图实体引用用于曲线
  源；曲线/片体引用用于下游工具；Mate connector 当前 gated；Routing 需要 CSV 与
  参考坐标系。

### 5.2 片体 vs 实体 body（最大契约缺口）

- Onshape 曲面是 Parts > Surfaces 的片体对象；曲线是 Curves 列表中的曲线实体；
  Fill Add + 闭合可自动成实体；Mutual Trim 可合并片体。
- 当前只有 `LubanCAD.BodySolid`；`BodyInfo` 无 kind；`bodyType` 仅 `SOLID|THIN`
  且 `SURFACE 未实现`（`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:449-452,467-497`）。
- 决策：新增 `BodySheet`/`Curve` 元素类型，或给 body 增加 kind 属性；必须带稳定
  ID、生命周期、序列化、显示、选择与列表。任何 schema 变更需要版本化 + 迁移/
  回滚 + 旧 fixture；不得静默复用 `BodySolid`。

### 5.3 稳定拓扑引用

- C3 提案的 `TopologyRef` 含 face/edge/vertex，但 vertex 明确 `unsupported`。
- 1C-S 曲线工具大量使用顶点、边、Mate connector、曲线端点；曲面工具需要片体
  边界边与相邻面引用。
- 待决：C3 扩展持久顶点 ID，或首切片只支持面/边并在顶点拾取上 fail-closed；
  曲线端点（非 BRep 顶点）的身份；片体边界边在 trim/merge/reorder 后的稳定 ID；
  曲线/片体被消费/删除后的引用失效语义。
- 禁止 “就近匹配” 回退：歧义必须返回 `ambiguous`/`unsupported` 并失败。

### 5.4 连续性 / 近似

- 连续性必须是**版本化契约**，不是对话框里的自由字符串：Boundary 7 条件 + ±幅值
  + 面；Fill 逐边 G0/G1/G2 + 相邻面 + guide 模式；Bridging G0–G3（flow）；Move
  Boundary 保持曲率；Constrained 的 tolerance/deviation/optimize。
- 近似字段按工具可见/条件化；`Show deviation` 是显示/派生值，不是几何事实源。
- 内核无法满足请求连续性时返回结构化错误，不得降级为近似后宣称成功；`approx`
  必须显式。
- 需要独立的连续性/偏差 oracle；现行严格 oracle 只覆盖 body 体积/质心/bbox。

### 5.5 输出端口 / DAG

- C2 先冻结信封：`inputs[] {role, source, required, multiplicity, selectionDomain}`、
  `outputs[] {portId, kind, cardinality}`；legacy 单输出合成 `main`；下游用
  `{featureId, portId}` 引用；真实端口单一生产者。
- 1C-S 多输出：Composite/Intersection（多条曲线）、Mutual Trim（合并或多片）、
  Offset Curve（extend/split 作用到面）、Fill（曲面或实体）、曲面合并。
- C2 目前只冻结信封与 split/mirror 双端口证明；DAG/多输出执行属于 D11。1C-S
  必须二选一：Wave 1 仅支持单 `main` 输出并对多输出显式失败，或等 C2/D11 决策。
- 禁止隐藏的 featureId-only 依赖；曲线/片体输入与下游消费必须显式声明。

### 5.6 Undo / 预览

- 每个 1C-S 特征必须预览/提交/取消/undo/redo 为同一用户可见操作组；预览无副作用；
  失败零变更。
- 预览必须能渲染片体/曲线（当前预览 DTO 仅 BRep 几何条目，片体/曲线预览未证）。
- Onshape 曲线可见性走 Curves 列表而非特征 show/hide；产品若无此语义，undo/
  可见性会与 Onshape 分叉。
- 不得使用 `insertSketch` 式整文档覆盖；不可逆 op 需 HITL + 审计（P0-10）。

### 5.7 迁移 / 序列化

- `paramsVersion` 按类型（C1-D2）；旧数据缺省=1；未知高版本 fail-closed。
- 新 FeatureType 是 shared/backend/web 的加法变更，必须同批发布（shared → backend
  → web），不得手写第二份注册表。
- 新 body kind（sheet/curve）涉及 BIS schema/几何流、迁移/回滚与旧 fixture；
  `BRepData` 当前无 kernel/format tag，建议补 tag。
- 冷重开、push/ack、native undo 必须保留片体/曲线几何；公开无证据。
- 回滚：禁用该工具/类型、保留旧几何、不批量重写；schema 迁移必须有可逆方案
  与旧 fixture。

### 5.8 对 C1–C4 的依赖（不改变它们）

| 决策域 | 1C-S 问题 | 需要的结果 | 未决影响 |
|---|---|---|---|
| C1 manifest/paramsVersion | 能否向封闭的 21 类型 manifest 加 18 个条目，还是另立 1C-S manifest 集？ | C1/ARB 的新增类型路径、hash/version 计划 | 无法写规格/发布 |
| C1 包/接口对齐 | 18 类型会改 shared/interface/manifest hash；谁 bump、如何阻止 drift？ | 同批发布 + hash 对齐 | 契约漂移/假对齐 |
| C1 迁移/hash | 新类型是否只做加法？manifest hash 如何再冻结？ | 迁移/hash 政策 | 旧文档/发布风险 |
| C2 端口 | `sheet`/`curve` 输出与多输出工具是否符合信封？Wave 1 是否限 `main`？ | 端口/多重性决策 | Composite/Intersection/Mutual Trim 阻塞 |
| C3 拓扑 | 是否支持顶点/曲线端点？片体边界边如何标识？ | 顶点/边/曲线引用决策 | 曲线工具无法选输入 |
| C4 typed tabs | 确认曲面/曲线是 Part Studio 内容/列表，不需要新 tab kind | 书面确认 | 意外改 C4 / schema 抖动 |
| D11 / D20 | DAG/多输出与片体/曲线 undo/预览/持久化 | 执行器/undo 计划 | 验收无法通过 |

---

## 6. 分阶段计划（Phase 1 候选顺序；现在不执行）

### 6.1 Phase 0.5 交付物

1. **本文**：18 工具范围/语义矩阵、明确排除、首切片定义。
2. **逐 op 内核/许可 gate 矩阵**：公开证据、未知项、探针计划、停止条件、法务问题。
3. **片体/曲线底座 ADR**：body/curve 身份、BIS/几何流、序列化、显示、选择、列表、
   冷重开。
4. **契约骨架**：首切片的 manifest/paramsVersion/params schema/ports/连续性/
   近似；不新增 FeatureType。
5. **验收/oracle 计划**：曲面面积/bbox/拓扑；曲线长度/端点/切向/曲率；连续性/
   偏差；负例。
6. **账本 v2 提案**：18 个逐工具行登记为 `planned`/`blocked-design`（绝不用
   `gated` 掩盖内核缺口），含 owner/缺失字段。
7. **owner/RACI**：指名 1C-S lead（或明确 TBD）与内核/法务接口人。

### 6.2 首切片：曲线基础（建议）

**为什么先曲线**：曲线是 Boundary/Fill/Ruled 与 Loft/Sweep 的输入；先验证曲线
身份/序列化，缝合风险更低；Onshape Help 分析也建议先曲线后曲面
（`docs/research/onshape-help-analysis/03-DOC-DERIVED-REQUIREMENTS.md:234`）。

| 波次 | 工具 | 验证目标 |
|---|---|---|
| Wave 1a | **曲线底座**（curve body/identity/storage/display/selection/preview/undo/Curves list/cold reopen；未证明前不新增产品 FeatureType） | 片体/曲线底座可行性 |
| Wave 1a | **Composite Curve** | 相连边/曲线身份与多输出 |
| Wave 1a | **3D Fit Spline** | 顶点/边输入与曲线拟合 |
| Wave 1a | **Bridging Curve** | G0/G1/G2/G3 连续性与控制点数学 |
| Wave 1b | **Projected Curve** | 曲线到面投影；面引用与投影探针 |
| Wave 1b | **Intersection Curve** | 片体/曲面求交；`IntersectSheetFaces` 或等价探针 |
| Wave 1b | **Trim Curve** | 曲线裁剪/延伸；`Up to entity` 负例 |

**Wave 1 进入条件**：Phase 0.5 Exit Gate；首切片相关 1CS 决策关闭；曲线底座
证明；逐工具内核/许可 gate 为 PASS 或显式 blocked；oracle 定义；FeatureType/
manifest 经 C1/ARB 批准。**这些条件当前均未满足，本文不启动 Wave 1。**

### 6.3 曲面波次（Wave 1 之后）

按依赖与风险排序：

1. **Offset Surface**：已有 face/offset 候选，不需要完整连续性网络。
2. **Ruled Surface**：依赖边/曲线，无连续性网络。
3. **Boundary Surface**：需要曲线 + 7 边界条件 + 连续性。
4. **Fill**：闭合边界 + G0/G1/G2 + guides + 自动成实体分支。
5. **Move Boundary**：曲面 body + 边界边 + trim/extend。
6. **Mutual Trim**：两组曲面 + 求交 + 精确缝合。
7. **Constrained Surface**：最后或后置；拟合/点云/网格不确定性最高，可能只能
   `approx`。

**曲面进入条件**：片体底座；曲线工具可用作轮廓/guides；连续性/缝合 gate；
逐工具内核/许可探针；merge 语义显式 fail-closed；不得用 Thicken 做转换声明。

### 6.4 其余曲线（曲面后或独立证明后）

- Isocline、Isoparametric 依赖片体 → 曲面之后。
- Offset Curve 依赖边/面与 `OffsetEdges` ctest → 可与曲面同波次评估。
- Edit Curve 是高级曲线数学与下游兼容性 → 基础曲线底座之后。
- Routing Curve 有独立点/CSV/目标长度数据路径 → 更后。

### 6.5 前置条件与依赖

| 前置 | Gate/依赖 | Owner |
|---|---|---|
| D1 1C 范围 | Owner-approved；1C-S 仍只做 Phase 0.5 规划 | 产品 owner/技术负责人 |
| Phase 0.5 Exit Gate | 未过 Exit Gate 不启动 Phase 1 功能波次 | 技术负责人 |
| 逐 op 内核/许可 | ADR-0021 协议；法务签字；原生 ctest | 内核 owner + 法务 |
| 片体/曲线底座 | BIS/schema/身份/显示/序列化 ADR | 总架构师 + WS3 |
| C1 manifest/paramsVersion | 18 条目、封闭集扩展、hash/package 对齐 | WS2 + ARB |
| C2 端口 | `sheet`/`curve`、`main`、多输出政策 | WS2 + ARB |
| C3 拓扑 | 顶点/边/曲线端点；歧义 fail-closed | WS1 + WS2 + ARB |
| C4 typed tabs | 书面确认不需要新 tab kind | WS3 + ARB |
| Undo/预览/持久化 | D20；片体/曲线预览、冷重开 | WS2 + WS3 |
| Onshape oracle | 片体/曲线 strict/approx/blocked 定义 | WS4 |
| UI 列表 | Curves/Surfaces 列表、可见性、选择域 | WS2/WS4 |

---

## 7. Owner / RACI（建议；具体人名 TBD）

| 角色 | RACI | 1C-S 职责 |
|---|---|---|
| 产品 owner | **A**（范围/宣称） | 批准 1C-S 优先级/排除；最终对外措辞 |
| 技术负责人 | **A**（1C-S 范围/退出）/ R（任命 lead） | 任命 1C-S lead；拥有退出/风险/资源 |
| 总架构师 | **A/R**（ADR/契约） | 1C-S ADR、底座、C1–C4 对齐、ARB 材料 |
| 1C-S lead（TBD） | **R**（日常） | 规格、探针、证据、排期、内核/供应商对接 |
| WS1（草图/身份） | **R**（曲线/草图引用）/ C | 曲线/草图/顶点稳定身份、拓扑引用 |
| WS2（特征平台） | **R/A**（manifest/端口/DAG） | manifest、paramsVersion、ports、undo/预览 |
| WS3（数据平台） | **R**（片体/曲线数据）/ C | body/curve 身份、BIS/schema、序列化、版本 |
| WS4（验证/账本） | **R**（oracle/证据） | 账本行、Onshape oracle、七维证据 |
| WS5（平台安全） | **C** | 1C-S 触及信任边界时的 ACL/lease/审计 |
| 内核 owner/native | **R/A**（内核事实） | ACIS 探针/ctest、许可审计输入、私有证据指针 |
| 法务/合规 | **A**（许可）/ C | Modeler/Polyhedra/InterOp 分类与签字 |
| ARB | **A**（ADR/契约）/ C | 批准 1C-S ADR、manifest/端口/拓扑变更 |
| P2/P3 | **C**（消费方） | 消费契约；不改 shared/schema |

> 公开文档不写具体人名；1C-S lead 与法务签字人当前为 **TBD**（1CS-D11）。

---

## 8. 验收与 oracle 计划

### 8.1 七维验收（逐工具，不是逐家族）

| 维度 | 1C-S 验收 | 当前证据 |
|---|---|---|
| ① UI/live | 字段顺序/缺省/禁用态/菜单与 Onshape 逐项一致；无假控件；未完成前 gated | **Not run**（需 live 对拍） |
| ② 契约 | manifest/paramsVersion/schema/ports；未知版本/键 fail-closed；hash 对齐 | **Not run**（依赖 C1/C2） |
| ③ 后端 | 预览/提交/更新/抑制/删除；失败零变更；片体/曲线 body | **Not run** |
| ④ 内核 | 逐 op ctest；曲面面积/bbox/拓扑；曲线长度/端点/切向/曲率；连续性/偏差 | **Not run**（需私有探针） |
| ⑤ 事务/undo | 同一用户可见操作组；undo/redo/push；冷重开 | **Not run** |
| ⑥ 测试 | 单元 + 契约 + StandaloneDb + 真栈 e2e（不得 jsdom-only） | **Not run**（未启动栈） |
| ⑦ 示例/oracle | 至少一个受影响示例 strict 或明确 blocked 证据；独立 Onshape oracle | **Not run**（无 1C-S 示例/oracle） |
| 负例 | Composite 重叠/相交；Fill 开边界；Trim 不相交；Intersection 同组；Offset 分支；歧义拓扑 | **Not run** |
| 性能 | 可选 p50/p95 基线；无数据不宣称 | **Not run** |

### 8.2 Oracle 设计（实现前必须先定义）

- **曲面**：面积、bbox、面/边计数、裁剪边界/缝线、采样连续性/偏差；不得只用
  体积（片体体积为 0）。
- **曲线**：长度、端点、端点切向/曲率、阶数/控制点数、到参考的采样偏差。
- 现行公开严格 oracle 只定义 body 的 volume/centroid/bbox；片体/曲线 strictness
  未定义，需要 WS4 + ARB 决策（1CS-D9）。
- 连续性/偏差必须有独立 oracle；`Show deviation` 只是显示，不能当金标。

### 8.3 测试/回滚

- **本文**：无栈、无 e2e、无 ctest、无 live Onshape、无代码；所有证据为 Not run。
- **Phase 0.5**：原生探针只在私有内核仓；公开只写脱敏的 pass/fail/blocked 指针，
  不写原始日志/路径。
- **实现**：新类型/工具默认 gated；加法式 FeatureType；旧文档可读；不批量迁移；
  feature flag/native capability flag；不默认开启。
- **回滚**：禁用工具/类型并移出 manifest；保留旧几何；native 回退到已知良好 op；
  不删数据；schema/body-kind 变更必须先有可逆迁移与旧 fixture。

---

## 9. 风险

| ID | 风险 | 严重度 | 缓解 | Owner |
|---|---|---|---|---|
| R1 | 无曲面算子层，多数工具被内核缺口阻塞 | High | 逐 op 探针；曲线先行；显式 blocked | 内核 owner |
| R2 | 许可模糊（Modeler vs 高级曲面 vs healing/tolerant stitch） | High | 法务逐 op 签字；签字前不宣称 | 法务/合规 |
| R3 | 无片体/曲线底座（身份/存储/显示/列表） | High | 任何工具规格冻结前先做底座 ADR | 总架构师/WS3 |
| R4 | 顶点/曲线端点/片体边界边拓扑引用未解 | High | C3 扩展或首切片限制；歧义 fail-closed | WS1/WS2 |
| R5 | 多输出/端口/DAG 未就绪；Composite/Intersection/Mutual Trim 依赖它 | High | Wave 1 限 `main` 或等 C2/D11 | WS2/ARB |
| R6 | 连续性/缝合/oracle 无法核验，近似几何冒充成功 | High | 连续性/偏差 oracle；fail-closed；`approx` 显式 | WS4/内核 owner |
| R7 | 片体/曲线显示/tile/选择/性能未证 | Medium | 早期底座 spike；基线 | WS2/WS3 |
| R8 | 范围蔓延（18 工具 + Helix + 钣金/MBD）；无指名 lead | High | 波次 gate；owner/RACI；明确排除 | 技术负责人 |
| R9 | 公私证据边界违规（私有 native 证据进入公开仓） | High | 公开只写脱敏指针；评审 | 总架构师 |
| R10 | G1/G2/Gate 依赖或资源不足 | Medium | 1C-S 保持独立；不勾 Gate；资源决策 | 技术负责人 |

---

## 10. 待决事项（建议编号 1CS-D1..D12；待登记）

| ID | 决策 | Owner | 需要时点 | 阻塞 |
|---|---|---|---|---|
| **1CS-D1** | 1C-S 范围/优先级：18 工具、Helix 是否纳入、首切片；明确排除 | 产品 owner + 技术负责人 | W5 | 全部 |
| **1CS-D2** | 内核/许可策略：ACIS Modeler 扩展 vs 等 TrueForm；逐 op 许可 gate | Owner + 法务 + 内核 owner | W5 | 全部 |
| **1CS-D3** | 片体/曲线底座：BIS 元素 vs body kind；身份/序列化/显示 | 总架构师 + WS3 + WS2 | W6 | 全部 |
| **1CS-D4** | FeatureType/manifest/params 命名、版本、封闭集扩展 | WS2 + ARB（C1） | W6 | 规格 |
| **1CS-D5** | 连续性/近似契约与校验（G0–G3、7 条件、偏差） | WS2 + WS4 + ARB | W6 | 曲面 |
| **1CS-D6** | 顶点/曲线端点/片体边界边拓扑引用；C3 扩展或限制 | WS1 + WS2 + ARB（C3） | W6 | 曲线工具 |
| **1CS-D7** | 曲线/曲面工具端口/多输出/DAG 政策 | WS2 + ARB（C2/D11） | W6 | Composite/Intersection/Mutual Trim |
| **1CS-D8** | 片体/曲线 undo/预览/持久化语义（D20） | WS2 + WS3 + ARB | W7 | 验收 |
| **1CS-D9** | 首切片/oracle/验收定义（曲面面积/bbox；曲线长度/切向/曲率） | 1C-S lead + WS4 | W6 | Wave 1 |
| **1CS-D10** | 片体/曲线 body/类型的迁移/序列化/回滚 | WS3 + ARB | W7 | 实现 |
| **1CS-D11** | 1C-S lead/团队/RACI 与法务签字人 | 技术负责人 | W5 | 全部 |
| **1CS-D12** | 公开宣称/排除政策（哪些保持 blocked/deferred） | 产品 owner | W5 | 宣称 |

> 编号为本文建议，尚未登记到正式决策册/ARB 包；正式编号以登记结果为准。

---

## 11. 回滚与不宣称

- **回滚**：本文为纯文档，无运行代码；删除/替换本文不影响产品。未来实现必须
  保持“禁用工具/类型即回滚、保留旧几何、不批量迁移”的原则。
- **不宣称**：
  - 不宣称 1C-S 已开工、已实现或已验收；18 工具证据为 0。
  - 不宣称任何 op 已获 Modeler 授权；所有 “Modeler 候选” 是待证假设。
  - 不宣称 support sheet/curve 数据、拓扑引用、多输出、undo/预览已可用。
  - 不宣称 Onshape parity / full / 完成；不勾 G0/G1/G2/G3 或 Phase 0.5 Exit Gate。
  - 不把本文当作 owner/ARB 批准；1CS-D1..D12 仍待决。

---

## 12. 公开证据与未知项

### 12.1 主要公开依据

| 依据 | 用途 |
|---|---|
| `docs/architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md:121-133` | 1C 纳入 Phase 1；Phase 0.5 只规划 |
| `docs/architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md:58-66` | 1C-S 范围、交付与“不实现” |
| `docs/parity/KERNEL-BOUNDARIES.md:9-52` | Modeler+Polyhedra、待暴露 op、Thicken/STEP/healing 排除 |
| `docs/research/lubancad-architecture-assessment/07-KERNEL-AND-NATIVE.md:15,82,140` | 曲面族 C、精确缝合、tolerant stitch 未授权 |
| `docs/architecture/FEATURE-MANIFEST-V0.md:57,76,121` | manifest v0 覆盖 21 FeatureType、新增类型必须先有条目 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:250,449-452,467-497` | 21 类型、`SOLID\|THIN`、`SURFACE 未实现`、仅 `BodySolid` |
| `luban-cad/packages/shared/src/opDsl.ts` | `FEATURE_TYPES` 21/21 |
| `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts:126-127` | `surfaces`/`curves` gated |
| `luban-cad/apps/web/src/modules/part-studio/ribbon/ribbon-registry.ts:726-744` | 7 曲面 + 12 曲线入口（含 Helix） |
| `docs/parity/capability-ledger.json` | `ui.curves`/`ui.surfaces` 仅两条 gated UI 行 |
| `docs/parity/STATUS-DEFINITIONS.md:22,48,53-60` | `full` 七维；strict 仅 body volume/centroid/bbox |
| `docs/research/onshape-help-analysis/01-PRODUCT-SURFACE.md:87-89` | 7 曲面 + 11 曲线；G0–G3；近似参数组 |
| `docs/research/onshape-help-analysis/sections/ps-advanced-mbd.md:505` | 曲面 7 工具需连续性与 Merge/缝合语义；Constrained 需拟合/偏差 |
| `docs/research/onshape-help-analysis/03-DOC-DERIVED-REQUIREMENTS.md:234` | 建议先曲线后曲面 |
| `docs/adr/0021-acis-exposure-expansion.md` | 新 ACIS op 的许可/暴露协议 |

### 12.2 Unknown / Not run

| 项 | 状态 | 需确认者 |
|---|---|---|
| 私有 ACIS 暴露矩阵/逐 op ctest | **Unknown / 未检查** | 内核 owner（私有证据；公开只写脱敏结论） |
| Modeler 是否覆盖每个曲面/曲线 API | **Unknown** | 法务/合规 + 内核 owner |
| 精确缝合是否足以支撑 Boundary/Fill/Mutual Trim merge | **Unknown** | 内核 owner ctest + 法务 |
| 片体/曲线 BIS/身份/序列化/显示 | **Unknown / 未实现** | 总架构师 + WS3 + native |
| 顶点/曲线端点/片体边界边拓扑引用 | **Unknown** | WS1/WS2/ARB（C3） |
| 曲面面积/曲线长度/连续性/偏差 Onshape strict oracle | **Unknown / 未运行** | WS4 + 私有 Onshape oracle |
| C1 18 类型 manifest 扩展/hash | **未决** | WS2 + ARB |
| C2 多输出/DAG 对 1C-S 的支持 | **未冻结** | WS2 + ARB（C2/D11） |
| C3 顶点支持 | **提案为 unsupported** | WS1/WS2 + ARB |
| Helix 范围 | **未决**（UI 有，语料 18 不含） | 产品 owner |
| 1C-S owner/lead/法务签字人 | **TBD** | 技术负责人 |
| 任何栈/e2e/ctest/live Onshape | **本轮未运行** | 未来 Phase 0.5/1C-S 工作 |
| 任何 FeatureType/UI/账本变更 | **未做** | 未来获批工作 |

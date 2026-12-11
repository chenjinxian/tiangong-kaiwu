# ADR（Draft）— P1-A v2 草图曲线广度：Bezier / Midline / Ellipse & Elliptical Arc

- 标题：P1-A v2 草图曲线广度（R-SKETCH-10/11/12）：Bezier 可写 kind、
  Midline 的持久语义、Ellipse/Elliptical Arc 的内核/求解器能力门、身份/undo/
  Region/DXF/clipboard 政策与分批证据计划
- 日期：2026-12-10
- 状态：**Draft / Proposed；不是批准、不是实现授权、不是证据、不是能力启用、
  不是 Onshape 1:1 结论；不改变 Gate/Stage/release；所有 v2 能力默认 off。**
- 决策待办：**Owner / ARB / CCB；Ellipse 与 Elliptical Arc 另需 Kernel owner
  与 Legal（许可/内核路径）。**
- 范围：R-SKETCH-10（Bezier）、R-SKETCH-11（Midline）、R-SKETCH-12
  （ellipse/ellipticalArc，BLOCKED-KERNEL）；R-SKETCH-23（Bezier/Midline/
  DXF/clipboard 政策）只在本 ADR 划边界，不替代其 Owner 决策。
- 关联：
  - `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`（关系
    账本/Mirror/Pattern/Slot；其 R-07 复制规则、R-15 输出规则被本 ADR 引用）
  - `docs/architecture/ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`（Trim/
    Extend/Split/Offset/Fillet/Chamfer；Bezier/椭圆编辑属其 B4 门）
  - `docs/architecture/AIRR-P1A-S4-ENTITIES-2026-12-08.md`（21 创建工具映射；
    S4E-A2 Line/Midline→line；C08/C09/C17）
  - `docs/architecture/AIRR-P1A-S4-CONSTRAINTS-2026-12-08.md`（16 手工约束 +
    11 尺寸子族；midpoint 的 v2 支持边界）
  - `docs/architecture/AIRR-P1A-S4-OUTPUT-2026-12-08.md`（输出/Region 证据门）
  - `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R1/D-R2/
    D-R3/D-R4/D-R11/D-R12/D-R13；本 ADR 不重开）
  - `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`（D-01..D-12
    已记录；本 ADR 不改变）
  - `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（R-SKETCH-10/
    11/12/23 状态）
  - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-06/DQ-09/DQ-10
    与版本列车）
  - `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
    （C4-OD-04；bezier needs-review；ellipse 无 v1 迁移对象）
  - `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
    （§4.3 迁移映射、§7.1 profile 资格）
  - `docs/architecture/AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md` /
    `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`（kind/顶点角色表）
  - `docs/architecture/K10-FITSPLINE-CAPABILITY-SPIKE-EVIDENCE-2026-12-09.md`
    （derived-curve 精确求值先例；不是 Bezier 证据）
  - `docs/architecture/ADR-P1A-CONIC-CONSTRAINT-SOLVER-DRAFT-2026-12-09.md`
    （native solver 固定实体集、conic derived-curve 先例）
  - `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
    （SK-C02/SK-C08/SK-C09/SK-C17）
  - `docs/parity/ONSHAPE-1TO1-W0A-SESSION-PLAN-2026-12-08.md`（采集脚本口径）
  - `docs/research/onshape-help-analysis/sections/ps-sketch.md`（Help 二次
    整理；**不是 live 证据**）
  - `docs/research/onshape-help-analysis/data/topics.json`（topic 标题/URL）
- 影响仓：`luban-cad/packages/shared`（实体/解析/角色/RPC 白名单）、私有
  `modeling-server`（设计持久化/求解 dispatcher/output；类别级只读参考）、
  `luban-cad/apps/web`（工具/预览/显示/选择）、`packages/viewer`（显示/拾取
  回归）。`packages/editor`、`itwinjs-core`、`imodel-native` 预期不改；任何
  native/ACIS 椭圆支持必须另立内核 ADR。

> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release；W0-A `reviewed=5`、`accepted=0`；能力账本 `full=0`。
> 许可项（ACIS/TrueForm/STEP/healing/libslvs 等）保持 blocked，除非独立
> Legal/ADR。
>
> **不宣称**：本 ADR 不宣称 Bezier/Midline 已实现或已启用，不宣称
> ellipse/ellipticalArc 可写/可求解/可输出，不宣称 Onshape 1:1，不宣称任何
> schema/字段已冻结。公共仓不记录私有绝对路径、私有源码、token 或 native
> 构建证据。

---

## 0. 摘要与决定索引（提案，不是批准）

### 0.1 决策问题

1. **Bezier**：把 shared 已存在的 `bezier` kind 提升为 v2 可写（同一 kind、
   精确控制点），还是映射到 `fitSpline`/新建第二个 kind？
2. **Midline**：它是实体 kind、实体 flag，还是一次工具产出的普通 line +
   中点 point + `midpoint` 约束？它在 Mirror/Pattern/关系/迁移中的行为是什么？
3. **Ellipse/Elliptical Arc**：在 R-SKETCH-12 `BLOCKED-KERNEL` 下，是否保持
   gated/recreate-only；解除阻塞需要哪些内核/求解器/许可证据；如何 fail-closed
   且不接线未授权的 ACIS 能力？
4. **契约影响**：shared `SketchEntityV2`/parser/`interfaceVersion`/designHash/
   RegionRef/solver-neutral IR/default-off 门各需要什么（若有）？
5. **身份/undo/Region/DXF/clipboard/迁移**：稳定 ID、顶点附着、一次 undo、
   Region 资格、DQ-09 数据入口政策、v1 迁移/recreate-only。
6. **证据**：shared/parser/solver/private/web/真栈测试矩阵、oracle、
   default-off 门与回滚。

### 0.2 摘要（非批准）

| ID | 提议 | 关键理由 |
|---|---|---|
| **CB-01 Bezier 数据形态** | 复用现有 `bezier` kind（`controlPoints` 2..16，degree=n−1），**不**映射到 `fitSpline`、**不**新建第二 kind | schema 已存在且精确；fitSpline 是拟合语义，映射会丢控制点身份/精度；Onshape Help 明确 Bezier 与 Spline 是不同工具 |
| **CB-02 Bezier 可写** | 仅当 v2 设计 + 曲线广度 flag on 时，把 `bezier` 加入 `applySketchEdit` 可写白名单；默认 off | 当前白名单只有 point/line/circle/arc/fitSpline/conic；Bezier 工具在 v2 设计上现为 v1-only 零写 |
| **CB-03 Bezier 求解** | 控制点为 solver 顶点（每点 2 DOF）；曲线本身无内部 DOF；端点/控制点顶点约束先行，曲线级约束（tangent/pierce/curvature 等）未映射前 fail-closed | 与 conic derived-curve、K10 fitSpline spike 的“只解顶点”先例一致；不伪造 legacy spline 映射 |
| **CB-04 Bezier 输出/Region** | 开曲线只参与 wire 组装；不因 kind 自动闭合；单条自闭合 Bezier 的 Region 语义未采集前 fail-closed；精确 de Casteljau，不采样冒充实几何 | Help 明确不可闭合；Region 必须 ID-first、无 area/index fallback |
| **CB-05 Midline 语义** | **工具产出的普通 line + 可见中点 point + `midpoint` 约束**；不是实体 kind、不是实体 flag、不是 relation | 与 v1 实现（首击中点、次击端点）和 AIRR S4E-A2“Midline→line”一致；复用既有可写 line/point 与 16 约束 catalog |
| **CB-06 Midline 关系/迁移** | Midline 生成的 line/point 是普通实体，可作 Mirror/Pattern seed；但 Midline 的 line+point+midpoint 必须作为同一 seed 组（显式 ID），不得隐式展开；迁移按 line/point/midpoint 映射 | 关系复制规则只复制 seed 集内部约束；漏掉 point 会产生悬空 midpoint 约束 |
| **CB-07 Ellipse 门** | ellipse/ellipticalArc **保持 gated / recreate-only**；R-SKETCH-12 仍 `BLOCKED-KERNEL`；不新增可写白名单 | 内核/求解器/输出路径未授权/未证明；v1 无该 kind；半可写会产生无法消费的草图 |
| **CB-08 Ellipse 失败封闭** | UI 能力引导 + RPC/工具稳定拒收；任何 kind 不支持时零写；禁止采样/折线冒充实输出 | P0-09/P0-10；外部引用 S0 探针已明确非圆椭圆弧不得采样/近似 |
| **CB-09 契约面** | **不新增 entity kind/geometry 形状**；Bezier 只改 RPC 可写白名单、结构角色与 dispatcher/display/output；Midline 无契约变更；Ellipse 本 ADR 不改契约 | `SketchEntityKind` 已含 14 kind（含 ellipse/ellipticalArc/bezier），geometry 形状与 parser 已存在 |
| **CB-10 版本列车** | 若 1.90.0 按 DQ-01 冻结，则本项 additive 进 **1.91.0**；若 CCB 决定继续并入未发布 1.90，则同列车签收；本 ADR 不预设 | 1.90.0 未发布、CCB 未签；不得以 additive 为由跳过 CCB/配对发布 |
| **CB-11 默认 off/回滚** | Bezier 曲线广度 flag 默认 off；flag off 时 bezier 设计只读、不可写；Midline 在 v2 设计上仅在 flag on 时走 v2；Ellipse 永远不因本 ADR 变为可写 | 不制造半启用；旧客户端严格拒收；不做 schema downgrade |
| **CB-12 DXF/clipboard** | 归 DQ-09；若导入 Bezier/椭圆，必须经 `applySketchEdit` 显式批次或 recreate-only；不得成为第二写路径，不得隐藏格式 | DQ-09 尚未决策；本 ADR 只给边界，不替 Owner 决定 |

### 0.3 本 ADR 内部决定索引（草案；不是 Owner/ARB 决策）

| 编号 | 主题 | 建议 |
|---|---|---|
| CB-01 | Bezier kind 选择 | 复用 `bezier`；拒绝 `fitSpline` 映射与第二 kind |
| CB-02 | Bezier 可写门 | `SKETCH_V2_CURVE_BREADTH`/等价 flag + RPC 白名单；默认 off |
| CB-03 | Bezier 顶点/DOF | 一控制点一顶点；首/末控制点承担 start/end 角色；无重复端点顶点（待 ARB 定案） |
| CB-04 | Bezier 约束 | 顶点约束先行；曲线级约束/degree 编辑/Trim/Split 按后续切片 |
| CB-05 | Bezier Region | 开 wire；单条自闭合未采集前 fail-closed |
| CB-06 | Midline 表示 | 普通 line + 中点 point + `midpoint` 约束；无新 kind/flag/relation |
| CB-07 | Midline seed 组 | line+point 显式同组；关系 seed 不完整则拒绝，不隐式补 |
| CB-08 | Midline 迁移 | `midpoint`/line/point 已可映射；C4 不需新分类 |
| CB-09 | Ellipse | 保持 gated/recreate-only；R-SKETCH-12 不动 |
| CB-10 | Ellipse 解除条件 | 内核 API/许可 ADR + solver conformance + output/Region + live 证据 + CCB |
| CB-11 | RPC/版本 | additive；1.91（或未发布 1.90 同列车）；无新 requestVersion/paramsVersion |
| CB-12 | 身份/undo | 服务端铸 ID；一次创建=一批=一 undo；redo 允许 retiredUndo 新 ID |
| CB-13 | 失败零写 | 稳定码 + 零写；不 v1 fallback（已在 v2 面）；不采样/近似 |
| CB-14 | 切片 | S0 契约骨架 → S1 Bezier 创建 → S2 Bezier 约束/Trim/Split → S3 Midline → S4 关系/输出 → S5 Ellipse（仅当门解除） |

---

## 1. 只读调研：Onshape 行为、v1/v2 现状与能力门

> 证据口径：Onshape Help 二次整理只作 `[文档明确]` 行为来源，不是 live 验收；
> W0-A 行状态见 `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`。
> 未采集项一律标 `not-collected`，不臆造。

### 1.1 Onshape Help 语料：三工具/实体的明确行为 vs 未采集

| 工具/实体 | Help 主题（标题/URL） | `[文档明确]` 行为 | `not-collected` / 不得臆造 |
|---|---|---|---|
| **Midpoint Line（Midline）** | `Midpoint Line`，`Part Studios > Sketch Tools > Midpoint Line`，`/Content/Sketch/midpoint_line.htm`（`docs/research/onshape-help-analysis/sections/ps-sketch.md` 第 26、142 行） | 以**中点**为起点对称画线；操作序列：点 Line 下拉选 Midpoint line → 点草图 → 点中点 → 点端点；iOS/Android **只能查看/编辑**桌面创建的 Midpoint line，不能创建 | 是否自动生成可见中点 point、`midpoint` 约束或其它约束；默认构造模式；DOF/坐标；重编辑中点/端点；退化/失败文案；undo；Mirror/Pattern/关系中的行为；是否持久化为特殊类型。**SK-C02 = not-collected / not-started** |
| **Ellipse** | `Ellipse`，`Part Studios > Sketch Tools > Ellipse`，`/Content/Sketch/ellipse.htm`（`ps-sketch.md` 第 32、148 行） | 圆心 + **主轴半径** + **垂直次轴半径**；即时输入主轴/次轴**直径**；长短轴由绘制大小决定，不以字段决定 | 精确点击顺序/轴方向、旋转、自动约束/推断、DOF、约束/尺寸、编辑/重开、退化（零轴/重合焦点）、失败文案、undo、Region/profile 行为。**SK-C08 = not-collected / not-started** |
| **Elliptical Arc** | `Elliptical Arc`，`Part Studios > Sketch Tools > Elliptical Arc`，`/Content/Sketch/elliptical_arc.htm`（`ps-sketch.md` 第 36、152 行） | 先放**临时构造椭圆**，再在椭圆边上定弧起终点；构造椭圆**自动删除**；即时主/次轴直径；起终点可吸附轴/象限点（黄色推断线） | 起终点/扫掠方向、参数范围、弧是否保留构造椭圆、自动约束、DOF、编辑/重开、退化、失败文案、undo、Region/profile。**SK-C09 = not-collected / not-started** |
| **Bezier** | `Bezier`，`Part Studios > Sketch Tools > Bezier`，`/Content/Sketch/bezier.htm`（`ps-sketch.md` 第 41、157、164 行） | 沿**控制多边形**生成；点起点→连续点→双击结束；**不可闭合**；**最大次数 15**；Escape bezier 删除当前曲线；拖白色控制点；Trim/Split 后**保留次数与控制点**；Split 两段在分割点重合、控制点独立 | 默认次数/控制点数、如何改次数、双击/右键 Confirm 的精确差异、自动约束/推断、控制点顶点约束语义、DOF、失败文案、undo、Region 参与、端点重合时是否允许、与 Spline 的互操作。**SK-C17 = not-collected / not-started** |
| **Spline Point（相关）** | `Spline Point`，`/Content/Sketch/spline_control_point.htm`（`ps-sketch.md` 第 42、158 行） | 在样条或 Bezier 控制多边形上增加控制点；控制点**属于定义**（实心蓝），不同于重合到样条的草图 Point（白底蓝边） | Bezier 的“加点”是实体编辑还是控制点顶点操作；失败/undo；本 ADR 把它列为 Bezier 后续编辑切片，不在首批 |

**证据状态（2026-12-10）**：`SK-C02/SK-C08/SK-C09/SK-C17` 全部
`not-collected / not-started`；`accepted=0`。Help 二次整理不是 live 证据；
FreeCAD 只能作实现参考，不是规范。

### 1.2 Midline 语义：Help 与 v1 实现

Help 只明确“**以中点为起点对称画线**”和点击序列，没有写“实体类型/flag/关系”。
v1 实现（`luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`
`SketchMidlineTool`，约第 1009–1052 行）明确为：

- 首击 = 线段中点 `M`，次击 = 一端点 `A`；
- 另一端点 `B = 2M − A`；
- 产出 **1 条普通 `line` + 1 个可见 `point`（M）+ 1 条 `midpoint` 约束**；
- 零长度（中点=端点）拒收；
- v1 通过整表 `updateSketch` 提交。

C2 评估（`docs/architecture/C2-W04-LINE-V2-EVIDENCE-2026-12-09.md` §6，约
第 119–130 行）已指出：v2 等价可表达为
`createEntity(line) + createEntity(point) + createConstraint(midpoint, draftVertex refs)`，
但涉及 point 实体支持、中点绑定 role 与 solver 语义验证，超出该切片；因此
v2 设计上 Midline 保持 v1-only、legacy 写门零写。

AIRR-P1A-S4-ENTITIES S4E-A2（约第 96 行）把 **Line/Midline→line** 列为映射
口径；这与“工具产出普通 line”一致，不要求 Midline 成为独立 kind。

### 1.3 v1/v2 现状（只读事实）

| 事实 | 位置（相对路径） | 对曲线广度的含义 |
|---|---|---|
| v1 `SketchEntityDto` 只有 5 kind：point/line/circle/arc/spline；`spline` 用 `controlPoints`（恰 4，三次 Bezier）或 `fitPoints`；数字 id；整表覆写 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` 约第 1762–1770 行 | v1 Bezier 是“4 点三次样条 DTO”，不是 v2 `bezier` kind；不能把 v1 DTO 直接接到 v2 |
| v1 Midline 工具 | `.../tools/sketch/SketchCreateTool.ts` `SketchMidlineTool` | 见 §1.2；无特殊 entity kind |
| v1 Bezier 工具 | 同上 `SketchBezierTool`（约第 1993–2007 行）：**4 个控制点按 P0→P3 顺序点击**；预览用 `BezierCurve3d`；提交为精确 `controlPoints` | v1 只支持三次；Help 允许最大 15 次；v2 若只做 4 点必须标 partial，不得宣称 1:1 |
| v2 `SketchEntityKind` 14 项已含 `ellipse`/`ellipticalArc`/`bezier` | `luban-cad/packages/shared/src/modeling/sketch-ir.ts` 第 364–379 行 | 不需要新增 entity kind；需要的是可写/求解/显示/输出/工具 |
| v2 geometry 已含 `EllipseEntityGeometry`（center/majorRadius/minorRadius/rotation）、`EllipticalArcEntityGeometry`（+startParameter/endParameter）、`BezierEntityGeometry`（controlPoints 2..16） | 同上第 616–640 行 | 契约形状已存在；Bezier 验证为 2..16 有限点（第 2193–2202 行）；ellipse 轴长 >0、rotation 有限（第 2171–2191 行） |
| v2 parser 的 geometry 白名单已含 ellipse/ellipticalArc/bezier | 同上第 1749–1773 行 | 读面/持久化可承载；**可写门在 RPC 层** |
| v2 顶点角色已含 `majorAxis`/`minorAxis`、`{controlPoint:i}`、`start`/`end` | 同上第 425–458、1526–1542 行 | 椭圆/Bezier 的顶点附着角色词已存在；但 `isStructuralRoleForGeometry` 只覆盖可写 kind（见下） |
| v2 可写 kind = point/line/circle/arc/fitSpline/conic | `luban-cad/packages/shared/src/rpc/v2-fields.ts` 第 1547–1554 行 | **无 bezier/ellipse/ellipticalArc**；`parseEditGeometry` 对其它 kind 稳定拒绝（第 1915–1953 行） |
| v2 结构角色校验只覆盖 point/line/circle/arc/conic/fitSpline | `v2-fields.ts` `isStructuralRoleForGeometry` 约第 1966–1990 行 | 加 Bezier 必须同时扩角色校验；椭圆若未来解禁同理 |
| v2 显示只支持 line/circle/arc/conic/fitSpline；其余 `web-sketch-v2-display/unsupported-entity` | `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-display.ts` 第 11–15、98–113、436–445 行；测试 `sketch-v2-display.test.ts` 第 352–356 行明确 ellipse unsupported | Bezier/椭圆即使 schema 存在也不会被显示；不能宣称“可写=可用” |
| v2 输出 UI 有 Bezier/椭圆采样（显示用） | `.../internal/sketch-v2-output-ui.ts` 第 487–520、593–616 行 | 这是输出/Region 显示采样，不是 design 精确几何，也不是 solver/output 能力证据 |
| 关系 seed 白名单拒绝 ellipse；Bezier 未在首批 | `.../test/sketch-mirror-relation-v2.test.ts` 第 577–599 行；relations ADR §3.4 | 关系不能绕过可写/求解/输出门 |
| v2 求解/输出默认 off；部分 kind 才被 dispatcher/output 覆盖 | `SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` 第 44、163 行 | Bezier/椭圆必须逐 kind 证明 dispatcher/output；schema 存在不等于能力 |
| K10 fitSpline 生产 dispatcher 仍对所有 N 点返回 `solver-port/unsupported-entity`；spike 证明“只解顶点 + 精确重建”可行 | `K10-FITSPLINE-CAPABILITY-SPIKE-EVIDENCE-2026-12-09.md` §2、§4 | Bezier 可采用同类 derived-curve 思路，但仍需真实后端映射与证据 |
| native/legacy solver 固定实体集为 point/line/circle/arc/cubic；无 rational quadratic/ellipse；conic 用 3 顶点 derived-curve | `ADR-P1A-CONIC-CONSTRAINT-SOLVER-DRAFT-2026-12-09.md` 第 143–149 行 | **椭圆/椭圆弧没有 solver 实体**；不能靠 dispatcher “降级”为点集就宣称可解 |
| 私有后端“缺 ellipse/conic/text、N 点样条”是 **2026-11-19 历史基线**（2026-12-08 只更新 conic） | `docs/parity/README.md` 第 93–96 行 | 不可当作 2026-12-10 当前能力证据；R-SKETCH-12 的当前权威状态是 `BLOCKED-KERNEL` |
| R-SKETCH-12 `BLOCKED-KERNEL`（依赖“内核/solver 能力”，证据门 B2-01） | `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` 第 157 行；`C5-V1-RETIREMENT-READINESS-2026-12-10.md` B2-01（第 285 行） | 椭圆/椭圆弧不在本 ADR 实现；只给门与解除条件 |
| 能力账本：`ui.sketchMidline` partial；`ui.sketchEllipse`/`ui.sketchEllipseArc` gated“未实现（诚实 gated）” | `docs/parity/CAPABILITY-LEDGER.md` 第 121 行；`docs/parity/capability-ledger.json` 第 1911–1946 行 | 本地 `capabilities.ts` 的 `sketchMidline: 'full'` 与账本 partial 矛盾（见 §7） |
| 1.90.0 未发布、CCB 未签；R2 应用层门未实现 | `INTERFACE-FREEZE-MATRIX.md` 第 92–96、117–126 行；`PHASE-1-REMAINING-BACKLOG-2026-12-10.md` §1.3 | 本项 additive 进 1.91（或未发布 1.90 同列车），由 CCB 定 |

### 1.4 solver-neutral IR 与约束/尺寸现状

- `SolverNeutralSketchIR`（`sketch-ir.ts` 第 8463–8484 行）只含
  `entities/constraints/draggedSet/initialParams/motionPolicy` 等；实体带
  `kind`、`params`（geometry）、`vertices`（角色）。它**已经是 kind 通用**的：
  Bezier/椭圆若进入 IR，形状无需改 IR schema；缺的是 dispatcher 的 kind 映射。
- 手工约束 16 行含 `midpoint`（第 926–944 行）；catalog `midpoint` 2..3
  bindings（第 996 行）；尺寸子族 11 项含 `splinePoint`、`conicRho`
  （第 1013–1025 行）。Midline 可复用 `midpoint`，无需新约束 kind。
- K10 spike 证明：fitSpline 只把 fitPoint 顶点映射为 point 求解、解后用持久
  导数重建曲线是可行的；Bezier 更直接——控制点就是 exact 定义，不需要拟合/
  knots。但生产 dispatcher 当前仍拒收 fitSpline/无 Bezier 映射。
- 椭圆没有 legacy solver 实体；若未来要可拖拽/约束，需新的 on-ellipse 方程/
  实体或 derived-curve 方案 + conformance。该能力不在本 ADR 授权范围。

---

## 2. 决策表：Bezier

### 2.1 顶层选项

| 方案 | 描述 | 来源依据 | 结论 |
|---|---|---|---|
| **A. 提升现有 `bezier` kind 为 v2 可写（本提案）** | 复用 `SketchEntityKind:"bezier"` 与 `controlPoints`；新增 RPC 可写白名单/角色/display/dispatcher/output；工具用同一 `toolId` | Help：控制多边形/最大 15 次/不可闭合；shared schema 已存在；v1 4 点精确 controlPoints；DQ-09 A“Bezier = v2 可写 kind + 精确求值” | **提议** |
| B. 映射到 `fitSpline` + degree metadata | 用 fitSpline 承载控制点，新增 degree/knots 字段 | 复用现有可写 kind | **拒绝**：fitSpline 是插值/拟合语义，不是控制多边形；会丢控制点身份与精确性；与 Onshape 两个工具区分冲突；schema 双语义 |
| C. 新建第二个 Bezier kind（如 `bezierCurve`） | 与现有 `bezier` 并存 | 规避现有 kind 的字段 | **拒绝**：同一事实两个 kind；parser/迁移/Region/关系全部双份；违反单一数据源 |
| D. Bezier 保持 recreate-only / 冻结 v1 | 不实现 v2 等价 | DQ-09 B 备选 | **仅作临时退路**：长期是产品回退；旧文档可 recreate-only（X-30），但“输入工具”不能永远 v1-only |

> **Onshape live 仍是最终规范**：Help 没有说明 Bezier 控制点是否每个都成为
> 可约束顶点、端点是否额外有 start/end、曲线级约束如何映射；这些由
> SK-C17 live 决定，本 ADR 只给可回退的 v2 设计。

### 2.2 子决策

| # | 决策点 | 提案 | 拒绝的替代 | 证据/理由 |
|---|---|---|---|---|
| B-1 | **kind** | 复用 `bezier`；degree 由 `controlPoints.length − 1` 导出，无独立 `degree` 字段 | fitSpline 映射、第二 kind、v1 `spline` DTO 直用 | schema 已有；2..16 点即 degree 1..15，与 Onshape 最大 15 次一致 |
| B-2 | **控制点身份** | **一个控制点一个稳定 `SketchVertexId`**；首/末控制点承担 `start`/`end` 角色，内部点用 `{controlPoint:i}`；`controlPoints[i]` 与顶点 nominal 一一对应 | (a) 端点额外复制 start/end 顶点；(b) 全用 `{controlPoint:i}` 且 start/end 为别名 | 避免重复端点顶点产生隐藏耦合/双 DOF；与 `ADR-MAP-15`“controlPoint[i] + start/end（首/末控制点）”一致；但现有文档对“是否复制端点”有歧义，ARB 必须定案（OD-1） |
| B-3 | **solver DOF** | 控制点为 solver 点（每点 2 DOF）；曲线无内部 DOF；无隐藏 fixed 点/句柄；degree 不进入 solver | legacy cubic 句柄 coupling、采样折线、把 Bezier 当 fitSpline | 与 K10“只解顶点 + 精确重建”和 conic derived-curve 同思路；Bezier 由控制点精确定义，无需拟合 |
| B-4 | **约束附着** | 顶点级约束（coincident/horizontal/vertical/parallel/perpendicular/equal/distance 等）绑定 start/end/controlPoint 顶点；`splinePoint` 尺寸可用于控制点；**曲线级** tangent/pierce/normal/curvature/flow 在 dispatcher 未映射前 `solver-port/unsupported-constraint` 零写 | 把曲线级约束偷偷映射为端点约束；伪造 tangent | v2 手工约束/尺寸 catalog 已有；dispatcher 能力未证；不得假成功 |
| B-5 | **Region/profile** | `bezier` 是开曲线；参与 wire 组装；`closedByKind:false`；Region 必须由共享顶点/端点连接闭合；单条 P0=P3 自闭合的 Region 语义未采集前 fail-closed | 按坐标接近自动闭合；把 Bezier 当 closedSingle；采样成多边形 | Help 明确“不可闭合”；Region 禁止 area/index/最近曲线 fallback；`SKETCH_ENTITY_KIND_INFO` 已标 `normalCurve` |
| B-6 | **持久化/序列化** | 复用 `BezierEntityGeometry {kind, controlPoints}`；canonical JSON/designHash 现有算法；不写 solved 坐标、degree 字段、knots、句柄 | 持久化 degree/knots/handle、solved 点、UI 选择 | 设计事实最小化；schema 已是 exact 控制点 |
| B-7 | **freeze/RPC** | 可写白名单加 `"bezier"`；结构角色加 `start/end/{controlPoint:i}`；请求/响应字段不新增；版本列车由 CCB 定（建议 1.91） | 新 op、新 requestVersion、新 idMap kind | `applySketchEdit` 的 `createEntity.geometry` 已可承载；只需白名单/角色/实现 |
| B-8 | **AI/agent toolId** | 复用 `Sketch.Bezier`；Agent 走同一 `applySketchEdit`/事务/undo；无第二建模 API | 新 Agent 专用 Bezier API | `luban-cad/CLAUDE.md` AI 注册规约；破坏性才 HITL，创建同人工事务 |
| B-9 | **Trim/Split/Offset/Fillet** | 首批不做；Trim/Split 复用 v1 de Casteljau 数学（编辑工具 ADR B4）；Offset/Fillet 需精确曲线能力，另立门 | 用折线近似 | Help 明确 Trim/Split 保留次数/控制点；编辑工具 ADR 已把 Bezier 放 B4 |

### 2.3 Bezier 分批切片（提案；未批准不得开工）

| 片 | 内容 | 退出条件（Draft） |
|---|---|---|
| **S0 契约骨架** | RPC 白名单/角色/parser 负例；shared 精确求值（de Casteljau）纯函数；designHash/旧夹具；默认 off | 单元/契约/旧客户端拒收；无产品入口；ADR 批准 + CCB 立案 |
| **S1 创建（4 点，XJ-defined）** | 同一 `Sketch.Bezier` 在 v2 设计 + flag on 时 `createEntity(bezier)`（4 控制点）；预览/提交同算法；服务端 idMap | 真栈 create/persist/read/cold；undo；失败零写；SK-C17 live 或显式 blocked-evidence 前只标 partial |
| **S2 控制点/次数** | 4..16 点；控制点拖动/约束；`splinePoint` 尺寸；Add control point（若 live 需要） | 真栈编辑/约束/undo；degree/顶点身份定案（OD-1） |
| **S3 Bezier 编辑工具** | Trim/Split de Casteljau；曲线级约束（若 dispatcher 支持） | 编辑工具 ADR B4 + 几何 oracle；失败零写 |
| **S4 关系/输出** | Bezier 作为 Mirror/Pattern seed；输出 wire/Region；下游消费 | 关系 ADR 批准；输出/Region 证据；关系 seed 组（OD-5） |

> S0 的“只是 schema/纯函数”也必须先满足本 ADR 批准与 AIRR 条件；不得以
> “只是契约”绕过 P0-04。

---

## 3. 决策表：Midline

### 3.1 顶层选项

| 方案 | 描述 | 来源依据 | 结论 |
|---|---|---|---|
| A. 实体 flag（如 `lineRole:"midline"` / `isMidline`） | line 上持久化“中点线”标记 | 若 Onshape 有特殊持久语义则可能 | **拒绝（Phase 1）**：schema 无该键，unknown-key 严格拒收；需要版本化/迁移/读面；Help 未证明；普通 `midpoint` 约束已能表达对称 |
| B. 独立实体 kind `midline` | 新 kind + 几何 | 直观 | **拒绝**：AIRR S4E-A2 明确 Midline→line；独立 kind 会复制 line/求解/Region/显示；无证据 |
| **C. 工具产出的普通 line + 中点 point + `midpoint` 约束（本提案）** | 首击中点、次击端点；产出 line+point+midpoint；v2 用 `createEntity`×2 + `createConstraint(midpoint)` | v1 实现；C2-W04 §6；Help“对称于中点”；`midpoint` 在 v2 16 约束 catalog | **提议** |
| D. relation kind `midline` / “Mirror relation 特化” | 关系账本拥有生成线 | DQ-09 A 的建议措辞 | **Phase 1 拒绝**：Midline 没有 seed；relation-owned 线会变成不可直接编辑；Onshape 的 Midline 是普通线；relation 无收益。若 SK-C02 live 证明存在持久关系再另立 ADR |

> **为什么不是“默认 construction line + `symmetric` 约束”**：Help 只写“以中点
> 为起点对称画线”，v1 产出**普通 line**（用户可再用 q 切换 construction），
> 不是默认构造线；`symmetric` 是 3-binding（点-点-线），也能表达对称，但 v1 与
> “中点线”最直接的事实是“可见中点 point + `midpoint`（point+line）”。本 ADR
> 不新增约束 kind。若 SK-C02 live 证明 Onshape 默认 construction 或使用
> `symmetric`，按 live 修正，但未采集前不得宣称 1:1，也不得把构造线/对称约束
> 写成既定事实。
>
> **DQ-09 状态**：DQ-09 是 **PENDING 决策队列建议**，不是已决；其选项 A 的
> “Midline = Mirror relation 特化”与本 ADR 的 C 方案不一致。该差异列入
> OD-3，由 Owner 在 DQ-09 中裁决；本 ADR 不得被引用为 DQ-09 已决。

### 3.2 子决策

| # | 决策点 | 提案 | 拒绝的替代 | 证据/理由 |
|---|---|---|---|---|
| M-1 | **实体 kind** | 无新 kind；普通 `line` + `point` | 新 kind/flag | S4E-A2；v1；Help |
| M-2 | **约束** | `midpoint`（point+line，v2 catalog 2..3 bindings）；不新增 `symmetric` 作为必需 | 专用 midline 约束、v1 `mirror` 约束 | `midpoint` 已存在；C2-W06 glyph 已支持 point+line 形态 |
| M-3 | **可见中点 point** | 保留 v1 的可见 `point`（normal），作为 midpoint 约束的第一绑定 | 隐藏点、纯显示标记 | v1 行为；Help 未说是否显示，SK-C02 未采集；保留 v1 是诚实默认（OD-2） |
| M-4 | **构造模式** | 跟随工具构造切换：**line** 置 `entityClass:"construction"`；中点 **point 保持 normal**（与 v1 `withConstructionMode` 的“曲线参与、point 不参与面域则保持原样”一致） | 强制 construction / 强制 normal / 把 point 也置 construction | v1 规则；Help 未给默认；未采集前不宣称 1:1 |
| M-5 | **撤销/事务** | 一次 Midline 创建 = 一个 `applySketchEdit` 批次 = 一次 undo；失败零写 | 分两次提交 line/point | 全有或全无；P0-10 |
| M-6 | **Mirror/Pattern seed** | line 与 point **必须同时**作为显式 seed；`midpoint` 约束作为 seed 内部约束被复制；seed 集不完整时 relation 创建拒绝（不隐式补） | 只选 line 自动补 point；只复制 line | relations ADR R-07“只复制 seed 内部约束”；漏 point 会产生悬空约束 |
| M-7 | **镜像轴** | Midline 产出的 line 是普通草图线，可作 Mirror 轴（relations ADR 允许草图 line） | 禁止作轴 | 同一 line 语义 |
| M-8 | **迁移** | v1 line/point/midpoint 按 C4 已列 mappable 规则迁移；无“midline”特殊事实；迁移后对称性由 midpoint 约束保持 | 迁移成特殊 kind/flag；recreate-only | C4 约束映射表；v1 未持久化工具类型 |
| M-9 | **重编辑** | 通过普通拖拽/约束编辑；不新增“编辑中点线”对话框 | 专用编辑状态机 | 单一编辑管道；Help 未采集编辑语义 |

### 3.3 Midline 分批切片

| 片 | 内容 | 退出条件（Draft） |
|---|---|---|
| **S0 契约/批次** | v2 批次 `createEntity(line)+createEntity(point)+createConstraint(midpoint)`；draftVertex 绑定；parser 负例 | 单元/契约；真栈失败零写；无新 schema |
| **S1 创建** | 同一 `Sketch.Midline` 在 v2 设计 + flag on 时走 v2；预览同算法；v1 逐字不变 | 真栈 create/persist/read/cold；undo；SK-C02 live 或 blocked-evidence；标 partial |
| **S2 编辑/关系** | 控制点/端点拖拽、约束；Mirror/Pattern seed 组 | 真栈；关系 ADR；seed 完整性测试 |
| **S3 迁移/回滚** | C4 映射确认；flag off 只读；无 downgrade | 迁移报告/回滚演练；不改变 X-30 |

---

## 4. 决策表：Ellipse / Elliptical Arc（R-SKETCH-12，BLOCKED-KERNEL）

### 4.1 顶层选项

| 方案 | 描述 | 来源依据 | 结论 |
|---|---|---|---|
| A. 现在可写（design+solver），输出/Region 后置 | 先让用户画椭圆，后续再接特征 | R-SKETCH-12 `BLOCKED-KERNEL`；legacy solver 无 ellipse 实体；output 无 ellipse 证据 | **拒绝**：半可用；v2 输出/Region 是草图产品价值的一部分；会产生无法消费的设计 |
| **B. 保持 gated / recreate-only，fail-closed（本提案）** | UI 能力引导；RPC/工具稳定拒收；文档/能力账本保持 gated；不迁移（v1 无该 kind） | R-SKETCH-12；能力账本 `ui.sketchEllipse`/`ui.sketchEllipseArc` gated；C5 B2-01；SK-C08/C09 `not-collected`；C4 §1.8 无迁移对象 | **提议** |
| C. 可写 + 采样/折线输出 | 用折线近似椭圆输出 | `SKETCH-EXTERNAL-REFS-S0-PROBES.md` 非圆椭圆弧不得采样/近似；P0-09 | **拒绝**：假精度；Region/体积 oracle 不可信 |
| D. 直接接线 ACIS/native 椭圆 | 不立 ADR/许可，先接后补 | P0-04/P0-09；ACIS 能力/许可边界未裁；`ADR-MAP-10` 许可门 | **拒绝**：未授权接线；native wrapper/ctest/provenance 缺失 |

### 4.2 能力门与解除条件

| 门 | 当前事实 | 解除所需证据（提案） |
|---|---|---|
| **Kernel** | R-SKETCH-12 `BLOCKED-KERNEL`；kernel/native 椭圆曲线 API 未作为产品接口暴露/未授权；非圆椭圆弧 DTO 语义未裁（`SKETCH-EXTERNAL-REFS-S0-PROBES.md` 第 40、88 行） | 独立内核 ADR：选择 `SolidKernel.h` 的授权 API/许可范围（不接 STEP/healing/InterOp）；native wrapper + JS 线 + ctest + provenance；失败/退化/许可 fail-closed |
| **Solver** | legacy solver 固定实体集 point/line/circle/arc/cubic；无 ellipse；conic 也只是 3 顶点 derived-curve 且 conic entity 约束 unsupported（conic ADR 第 143–149 行） | solver-neutral 映射设计（center/majorAxis/minorAxis + 可选的 start/end 参数）；on-ellipse 方程/derived-curve 方案；conformance 黄金向量；失败零写 |
| **Output/Region** | v2 output 默认 off；output 只覆盖部分 kind；无 ellipse 输出证据 | 精确曲线输出（非采样）、Region/loop/面积 oracle、下游 extrude/revolve 消费、RegionRef pin、冷开 |
| **Display/pick** | v2 display 明确 ellipse unsupported | 精确/确定性显示、拾取、控制点/轴 glyph；不伪造显示 |
| **Live** | SK-C08/SK-C09 `not-collected` | OS-UI/OS-DEF/OS-BEH/OS-GEO 采集 + 第二人复核；accepted 或 Owner 显式 blocked-evidence |
| **CCB/Legal** | 1.90 未签；ACIS 许可边界 blocked | CCB 签收 additive 契约；Legal 书面意见（若涉及许可）；配对发布计划 |

> **明确不做的**：不把椭圆当 polyline 采样输出；不把 non-circular elliptical arc
> 塞进现有“圆心/半径/角度”arc DTO；不接 STEP/IGES/healing/InterOp；不在
> on-prem 打包 libslvs；不以“schema 已有椭圆”宣称能力。

### 4.3 契约前瞻（仅设计，不批准）

若未来解除门，椭圆可沿用现有 schema：

- `ellipse` geometry 已存在（center/majorRadius/minorRadius/rotation）；
- 顶点角色已有 `center`/`majorAxis`/`minorAxis`（AG1-B0/AG1-IMPL 表）；
- `ellipticalArc` 另有 `startParameter`/`endParameter`；但现有 AG1 表只给
  `center/start/end` 三个顶点，**不能唯一确定椭圆**（半径/旋转/参数化缺），
  这是设计缺口（OD-7）：建议改为 `center/majorAxis/minorAxis/start/end` 或
  明确 start/end 参数是固定标量、不作为 solver 顶点。未定案前不得实现。

---

## 5. 契约影响（提案；未冻结）

### 5.1 不新增 entity kind / geometry 形状

- `SketchEntityKind` 已含 14 项（`sketch-ir.ts` 第 364–379 行），其中
  `ellipse`/`ellipticalArc`/`bezier` 已存在；geometry 形状与 parser 白名单
  已存在（第 616–640、1749–1773 行）。
- 因此本 ADR **不建议**新增 kind/geometry；Bezier 的契约变更是 RPC 可写面
  与结构角色，Midline 无契约变更，Ellipse 本 ADR 不改契约。

### 5.2 Bezier 可写面（若批准）

| 层 | 变更 | 严格规则 |
|---|---|---|
| `v2-fields.ts` | `SKETCH_EDIT_WRITABLE_ENTITY_KINDS` additive 加 `"bezier"`（flag on 才生效） | 未知 kind/字段仍 `rpc-v2/unsupported-entity-kind`/`rpc-v2/unknown-key` 零写 |
| `isStructuralRoleForGeometry` | 加 `start`/`end`/`{controlPoint:i}`，且 `i < controlPoints.length` | 越界/非法 role 拒绝；不得按坐标猜角色 |
| `parseEditGeometry` | 复用 `validateSketchEntity`：`controlPoints` 2..16、每点有限、非闭合无字段 | 17 点/NaN/未知键拒收；无 degree/knots 字段 |
| 几何上限 | 复用 2..16 硬界；批次仍受 `SKETCH_EDIT_MAX_OPS_V2=1000`/`SKETCH_EDIT_MAX_BINDINGS_V2=256` | 超限拒绝，不截断 |
| `idMap` | 仍只 entity/vertex/constraint（无新 kind） | 服务端铸 `lbid_`；客户端不得自带稳定 ID |
| 版本 | `requestVersion`/`paramsVersion` 保持 2；`interfaceVersion` 1.91（或未发布 1.90 同列车） | CCB 决定；旧客户端 fail-closed |

### 5.3 Midline 契约

- 无 schema/RPC 变更：`createEntity`（line/point）+ `createConstraint`
  （`constraintKind:"midpoint"`）已足够。
- 若用 `groupId` 标记同一次工具产出，`groupId` 只是审计/分组线索，不是身份、
  不是新事实、不是关系；不得把 `groupId` 当实体关系或 Region 依据。
- 不需要 `midline` 约束/尺寸子族；不新增 `lineRole`。

### 5.4 Ellipse 契约

- 本 ADR 不改。若未来解除门，需要：可写白名单、结构角色
  （center/majorAxis/minorAxis；ellipticalArc 另定 start/end）、dispatcher
  mapping、output、display；并需 CCB/ADR 与真栈证据。当前任何“先加白名单再说”
  都是 unauthorized half-capability。

### 5.5 designHash / RegionRef / solver-neutral IR

- `designHash`：Bezier/Midline 的实体/顶点参与现有 canonical JSON 哈希；
  不新增字段语义。Ellipse 未写入。
- `RegionRefV2`：设计变化会改动 designHash，旧 pin 必须显式重解析或
  fail-closed；禁止 area/index/最近曲线 fallback。
- solver-neutral IR：已有 kind/geometry/vertices 形状；Bezier 若进入 IR，
  dispatcher 必须映射控制点或稳定 `solver-port/unsupported-entity`；IR schema
  不变。Midline 不新增 IR 约束（midpoint 已在 catalog）。Ellipse 未进入 IR。

### 5.6 默认 off 门与 flag（草案，名字由 CCB 定）

- 建议单一曲线广度 flag（如 `SKETCH_V2_CURVE_BREADTH`）+ 现有
  `VITE_SKETCH_V2_EDITOR`/`VITE_SKETCH_V2_MODE` 组合；Bezier/Midline 只在
  v2 设计 + flag on 时走 v2；否则 v1 逐字不变。
- flag off：Bezier 设计只读（parser 仍可读，写白名单拒绝）；Midline 在 v2
  设计上稳定拒绝（现有 legacy 写门）；Ellipse 始终 gated。
- 非法 flag 值 fail-closed；不得默认 on；不得按文档/库内容自动开启。

---

## 6. 身份 / undo / Region / DXF / clipboard / 迁移

### 6.1 身份

- 服务端铸造 `SketchEntityId`/`SketchVertexId`/`SketchConstraintId`；客户端只发
  `draftKey`。Bezier 控制点顶点、Midline 的 line/point 都走同一命名/生命周期。
- 禁止用坐标/下标/最近点反推实体或顶点身份；`start`/`end`/`{controlPoint:i}`
  是结构角色，不是身份。
- Bezier 顶点结构（OD-1）必须在实现前定案，否则 parser/绑定/undo 会出现
  “同一控制点多身份”或“端点双 DOF”。

### 6.2 undo

- 一次 Bezier 创建 = 一个 `applySketchEdit` = 一个 EditTxn = 一次用户可见 undo。
- 一次 Midline 创建 = 一个批次（line+point+midpoint 约束），全有或零。
- redo 可能因 `retiredUndo` 分配新 ID；下游旧引用 fail-closed；不得假装 ID
  不变（沿用 C2/C3 口径）。

### 6.3 Output / Region

- Bezier：开曲线参与 wire 组装；只有形成闭环（共享顶点/端点）才产生 Region；
  单条自闭合 Bezier 的语义未采集前 fail-closed；不采样当几何。
- Midline：line 是普通开曲线；无 Region，除非用户再连成闭环。
- Ellipse：`closedByKind:true` 是 schema/profile 资格，**不是**输出能力；
  R-SKETCH-12 未解除前 output 必须 `sketch/output-unavailable`/
  `sketch/output-unsupported-entity` 零输出；不得用采样椭圆冒充。
- RegionId 仍由 NamingService 分配/匹配，ID-first；signature 只做一致性；
  参数/几何变化后旧 `RegionRefV2` 必须显式重解析或 fail-closed。

### 6.4 DXF / clipboard / auto-weld（DQ-09 边界）

- DQ-09 未决；本 ADR 只给边界：
  - 导入 Bezier/椭圆必须经 `applySketchEdit` 显式批次（或 recreate-only），
    不得形成第二写路径；
  - 精确几何，不得采样/折线化后当设计；
  - 不新增隐藏格式/旁路 params；剪贴板不得携带 v1 数字 id/整表覆写；
  - 不支持 kind 时稳定拒收/recreate-only，不静默丢弃；
  - auto-weld 必须是显式推理/命令，不静默改拓扑（沿用 DQ-09 方向）。
- Text/font（DQ-10）与本 ADR 三工具无依赖；不得把字体 provider 当作
  Bezier/Midline/椭圆的阻塞或借口。

### 6.5 迁移 / 回滚（X-30 不变）

- v1 Bezier（`spline` 4 controlPoints）：C4 分类 `needs-review`
  （C4-OD-04）：可映射到 `bezier`，但当前 v2 编辑白名单/solver/显示/工具
  未覆盖；本 ADR 的 Bezier 可写切片可让 C4 重新评估，但**不代替**
  C4-OD-04；在 Owner/ARB 决定前保持 needs-review/recreate-only。
- v1 Midline：line/point/`midpoint` 已在 C4 约束映射表；迁移后仍是对称线
  （若约束保留）；无特殊 kind/flag 需要迁移。
- v1 没有 ellipse/ellipticalArc kind；C4 不迁移、不“升级”几何到这些 kind
  （`C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md` §1.8）。
- 回滚：关闭 Bezier/Midline v2 分支/flag；Bezier 设计保留只读；Midline 设计
  作为普通 line/point 继续可读；不回退 v1 编辑、不做 schema downgrade、不
  删除数据。旧 backend/旧客户端是否可读 bezier 设计取决于其 shared parser
  版本是否已含该 kind；**不保证**，不得以“字段可 strip”绕过；写请求一律因
  白名单/版本拒绝，回滚前必须保留新读者或从备份恢复。

---

## 7. 失败、退化与越界（fail-closed）

| 场景 | 行为 | 稳定码（优先复用/草案） |
|---|---|---|
| Bezier `controlPoints` <2/>16、NaN/Inf、未知键、duplicate control vertices | 整批拒绝，零写 | `rpc-v2/invalid-sketch-edit-op`/`sketch/edit-batch-invalid` |
| Bezier 结构 role 越界（controlPoint 索引 ≥ n） | 拒绝，零写 | `rpc-v2/invalid-sketch-edit-op`/`sketch/edit-batch-invalid` |
| Bezier 曲线级约束未映射 | 本地/后端稳定拒绝，零写 | `solver-port/unsupported-constraint`/`sketch/unsupported-binding` |
| Bezier 单条自闭合 Region 未采集 | 不产生 Region；输出 fail-closed | `sketch/output-unavailable`/草案 `sketch/output-unsupported-entity` |
| Midline line/point/midpoint 任一失败 | 整批零写，不留半套 | 既有 `sketch/edit-batch-invalid`/约束码 |
| Midline 作 relation seed 但缺 point | 拒绝，提示完整 seed | `sketch/relation-invalid`/`sketch/relation-seed-missing` |
| Ellipse/EllipticalArc 创建/编辑请求 | 稳定拒收，零写；UI 能力引导 | 既有 `sketch/entity-kind-unsupported`/`rpc-v2/unsupported-entity-kind`；草案 `sketch/capability-gated`（若 CCB 批准） |
| 未授权内核/许可路径 | fail-closed，不调用 native | `sketch/entity-kind-unsupported`/`sketch/output-unavailable` |
| 旧客户端读新字段/kind | 严格拒绝或只读；不得忽略 | `rpc-v2/unknown-key`/`sketch/entity-kind-unsupported` |
| flag off | 稳定拒绝，零写 | `sketch/curve-breadth-disabled`（草案）或既有门码 |

> 失败分支不得携带 revision/idMap；必须定位 `opIndex/opId/path`；不得空
> catch、静默 no-op、折线冒充或“假成功”。

---

## 8. 测试与证据计划（E0–E6）

### 8.1 shared / parser（E0）

- Bezier：`controlPoints` 2/16/17、空、非有限、未知键、重复 draft 顶点；
  结构 role `start/end/{controlPoint:i}` 正负例；canonical JSON/designHash；
  旧夹具拒绝；writable 白名单开关。
- Midline：批次恰好 line+point+midpoint；draftVertex 绑定；缺 point/重复
  point/零长负例；groupId 不参与身份。
- Ellipse：parser 可读（既有）但 RPC 写白名单拒绝；`entity-kind-unsupported`
  零写；不得因 schema 存在而放行。
- 旧客户端/未知 op：`rpc-v2/*` 零写；错误不带 revision/idMap。

### 8.2 私有 backend（E1，类别级）

- StandaloneDb：Bezier create/persist/read/cold；Midline create/persist/read；
  idMap；undo/redo；失败零写；不记录私有计数/路径到公共仓。
- solver：Bezier 控制点映射/DOF/顶点约束；曲线级约束 unsupported；Midline
  midpoint；Ellipse 稳定 unsupported；不伪造 solved。
- output：Bezier closed wire/Region（若证据通过）；Ellipse `output-unavailable`
  零输出；RegionRef pin designHash；下游消费 fail-closed。
- materializer/designHash：控制点/顶点 identity；无 solved 坐标写回。

### 8.3 web（E2）

- `Sketch.Bezier`/`Sketch.Midline` 同 toolId 分派：v2 设计 + flag on → v2
  批次；否则 v1 逐字不变；v2 设计 + flag off → 零写/稳定提示。
- 预览：Bezier 用 de Casteljau 精确采样；Midline 对称预览；不得用
  fitSpline/折线假几何；选择权威/装饰件零写。
- 错误：稳定码 toast；无半套实体；取消零写。

### 8.4 真栈 e2e（E2/E5）

- Bezier：4 点创建 → 设计读面控制点/顶点 → 拖控制点/加约束 → undo/redo →
  冷开；Trim/Split（B4）→ 次数/控制点保持；闭合 loop → Region → extrude
  体积 oracle（若通过）；失败注入零写。
- Midline：首击中点/次击端点 → line+point+midpoint → 对称 oracle → 重开；
  Mirror/Pattern seed 组 → 复制约束 → 缺 point 拒绝；undo/redo/冷开。
- Ellipse/EllipticalArc：UI 入口 gated；RPC 直接写稳定拒收、head/revision
  不变；不得出现半实体/半 output。
- 所有：一次操作一个 undo；失败 head 不变；冷开不依赖 solved cache；
  e2e 不用 jsdom-only 替代；测试期间不改 `src/**`（Vite HMR）。

### 8.5 Onshape live（E3）

- `SK-C02`：Midline 自动约束/可见点/DOF/重编辑/失败/undo；确认“是否自动生成
  midpoint 约束与可见点”。
- `SK-C17`：Bezier 默认次数/控制点、改次数、端点重合、约束语义、Trim/Split、
  Region/失败/undo。
- `SK-C08`/`SK-C09`：椭圆/椭圆弧选择序列、轴/旋转、吸附、DOF、编辑/失败/
  undo；未 accepted 不得标 `F`；不可采集时 `blocked-evidence`。
- 第二人复核；Help/FreeCAD 不作为 live 证据。

### 8.6 几何/Region oracle（E4）

- Bezier：de Casteljau 在 t=0/0.5/1 的坐标/bbox；闭合 loop 面积/体积；
  Trim/Split 后曲线在分割点重合、控制点数保持。
- Midline：端点关于中点点对称（|M−A|=|B−M|，共线）；line 长度/方向；
  DOF（若 live 采集）。
- Ellipse（仅解除后）：π·a·b 面积、Region 面积/体积；未解除时只测零输出。
- 容差按 `docs/parity/STATUS-DEFINITIONS.md`；不用渲染公差；数值/公式/容差/
  环境必须可复核。

### 8.7 性能（E6）

- Bezier 16 控制点/大批次；Midline 批量创建；预览/求解 p50/p95/取消；
  1k 实体/5k 约束回归；数值待 Owner（DQ-32）。
- 不得因新的顶点/约束映射引入 O(n²)；大数组取消零写。

### 8.8 AIRR/证据门矩阵

| 门 | 内容 | 当前状态 |
|---|---|---|
| `SK-C02` Midline | UI/行为/约束/DOF/失败/undo | `not-collected` |
| `SK-C17` Bezier | 次数/控制点/闭合/编辑/失败 | `not-collected` |
| `SK-C08` Ellipse | UI/轴/约束/DOF/失败 | `not-collected` |
| `SK-C09` Elliptical Arc | 起终点/参数/失败 | `not-collected` |
| E0 | parser/白名单/角色/旧夹具/designHash | 无实现 |
| E1 | StandaloneDb：create/persist/solve/output/undo | 无 |
| E2 | 真栈：Bezier/Midline create/edit/undo/cold | 无 |
| E3 | Onshape live 逐项 | `accepted=0` |
| E4 | 坐标/bbox/面积/Region/体积 oracle | 无 |
| E5 | 失败零写/一 undo/redo/cold/回滚 | 无 |
| E6 | 16 点/大批次/性能 | 待 Owner |

> 没有 accepted/blocked-evidence 不得标 `F`；ADR 批准不等于证据通过；
> 本 ADR 不改变 437 backlog/能力账本/矩阵状态。

---

## 9. 开放决策（OD）与 DQ / R-SKETCH 映射

| OD | 问题 | 决策主体 | 映射 | 解锁的任务/切片 |
|---|---|---|---|---|
| **OD-1** | Bezier 顶点身份：一控制点一顶点（首/末承担 start/end）vs 额外 start/end 顶点；内部 `{controlPoint:i}` 是否保留**原始控制点索引**（避免重排改变绑定）；控制点是否全用 `{controlPoint:i}` | ARB | R-SKETCH-10；DQ-09（Bezier 子项） | Bezier S0/S1/S2；parser/绑定/undo |
| **OD-2** | Midline 是否自动生成可见中点 point 与 `midpoint` 约束；构造模式默认；重编辑语义 | Owner/ARB（SK-C02 live 后） | R-SKETCH-11；DQ-09（Midline 子项） | Midline S1/S2 |
| **OD-3** | Midline 采用“工具产出 line+point+midpoint”（本 ADR）还是 DQ-09 建议的“Mirror relation 特化” | Owner（DQ-09） | R-SKETCH-11、R-SKETCH-23、relations ADR（DQ-06） | Midline S0/S3；关系 seed |
| **OD-4** | Bezier 首批范围：仅 4 点创建 vs 4..16 点/改次数/控制点约束/曲线级约束 | Owner/ARB | R-SKETCH-10；DQ-09 | Bezier S1/S2/S3 |
| **OD-5** | Bezier/Midline 作 Mirror/Pattern seed 的规则（seed 组、复制约束、Bezier 曲线级约束） | Owner/ARB | R-SKETCH-10/11；relations ADR R-07 | Bezier/Midline S4 |
| **OD-6** | Ellipse/EllipticalArc 内核/许可路径与 API；是否允许 Modeler+Polyhedra 的椭圆曲线能力 | ARB/Kernel/Legal | R-SKETCH-12；DQ-27/DQ-28（内核/许可）；BLOCKED-KERNEL | Ellipse S5（仅解除后） |
| **OD-7** | EllipticalArc 顶点/参数语义：`center/start/end` 不足；需 axis 顶点或固定参数标量 | ARB | R-SKETCH-12 | Ellipse 契约前瞻；solver |
| **OD-8** | DXF/clipboard/auto-weld 对 Bezier/椭圆的数据入口政策 | Owner（DQ-09） | R-SKETCH-23；DQ-09 | DXF/clipboard 切片（不阻塞 S1） |
| **OD-9** | `interfaceVersion` 进 1.91 还是未发布 1.90 同列车；freeze/bundle 同批 | CCB | DQ-01/DQ-02；R-GOV-01/02 | Bezier RPC 发布 |
| **OD-10** | `capabilities.ts` `sketchMidline:'full'` 与账本 partial 的口径修正 | Owner/CCB | DQ-05（同类能力口径修正）；R-GOV-08 | 能力账本一致性；C0 exit |
| **OD-11** | v1 4 点 Bezier 迁移：先迁移后只读 vs recreate-only；是否因 v2 可写升级为 mappable | Owner/ARB | C4-OD-04；R-SKETCH-10/C4 | C4 bezier 分类/迁移 |
| **OD-12** | Text/font（DQ-10）是否与 Bezier/Midline/椭圆有任何交集 | 不适用（记录结论） | DQ-10；**本 ADR 结论：无依赖** | 不阻塞；不把字体当借口 |

**“什么决策解锁什么切片”摘要**：

- DQ-09 选 A（Bezier v2 + Midline 政策）→ Bezier S0/S1 + Midline S0（仍需
  OD-1/OD-2/OD-3 的 ARB/Owner 细化）。
- OD-1 定案 → Bezier S0 可开工。
- OD-2/OD-3 定案 → Midline S1 可开工。
- OD-4/OD-5 定案 → Bezier S2/S3 + 关系/输出。
- OD-6/OD-7 + 内核 ADR/Legal → Ellipse S5（否则永久 gated）。
- OD-9/CCB → RPC 发布。
- OD-10/DQ-05 → 能力账本修正。
- OD-11/C4-OD-04 → 迁移。

---

## 10. CCB / ARB / Owner 裁决点（提案）

### 10.1 Owner

| # | 裁决 | 选项 | 建议 |
|---|---|---|---|
| O-1 | DQ-09 Bezier/Midline 政策 | A 分阶段 v2 / B recreate-only / C 维持 v1-only | A（Bezier v2 + Midline 工具产出），但接受 OD-2/OD-3 细化 |
| O-2 | Midline 是否接受“非 relation”方案 | 是/否 | 是（v1/AIRR 一致；relation 无收益） |
| O-3 | Bezier 首批是否只做 4 点（partial） | 4 点先行 / 等 4..16 | 4 点先行、标 partial，不宣称 1:1 |
| O-4 | 是否现在启动椭圆内核/许可评审 | 启动/后置 | 启动 Legal/Kernel 长周期评审，但不实现 |

### 10.2 ARB

| # | 裁决 | 建议 |
|---|---|---|
| A-1 | Bezier 顶点身份/DOF（OD-1） | 一控制点一顶点；首/末承担 start/end；无重复端点 |
| A-2 | Bezier 曲线级约束/Trim/Split 时序 | 顶点约束先行；曲线级/编辑工具后置 B4 |
| A-3 | Midline `midpoint` 与 visible point 规则 | 保留 v1；live 后再调 |
| A-4 | EllipticalArc 顶点/参数（OD-7） | 需 axis 顶点或固定参数标量；未定案不实现 |
| A-5 | 迁移（OD-11） | 不自动升级；C4-OD-04 另裁 |

### 10.3 CCB

| # | 裁决 | 建议 |
|---|---|---|
| C-1 | 版本列车（1.90 冻结 vs 1.91） | 1.91；若 1.90 未签可同列车 |
| C-2 | Bezier 白名单/角色/flag 的 additive 契约 | 批准方向；键名/上限可再修 |
| C-3 | 错误码/文案 | 只批准可测试/可本地化/无歧义码 |
| C-4 | freeze/bundle/配对发布 | 同 PR 更新；shared→backend→web 同批 |
| C-5 | `capabilities.ts` 的 `sketchMidline` 口径 | 按 DQ-05 修正为 partial，不保留假 full |

### 10.4 本 ADR 批准条件（未满足前保持 Draft）

1. Owner/ARB 明确采纳本 ADR 或其修订；DQ-09 有独立决定记录。
2. Bezier 顶点身份/DOF/约束/Region 定案（OD-1/OD-4）。
3. Midline 表示与 seed/关系语义定案（OD-2/OD-3/OD-5）。
4. Ellipse 保持 gated；解除门至少包含内核 ADR/Legal/solver/output/live/CCB
   （OD-6/OD-7）。
5. RPC/CCB/版本列车/失败码/freeze/bundle/旧客户端夹具。
6. 迁移/回滚/flag/冷开/失败零写测试计划。
7. 许可/内核影响确认：Bezier/Midline 为 2D 精确数学；Ellipse 未接线任何
   未授权能力。

---

## 11. 风险与备选

| 风险 | 影响 | 缓解 |
|---|---|---|
| Bezier 顶点身份设计错误（重复端点/双 DOF） | solver/绑定/undo 不稳定 | OD-1 ARB 定案；parser 不变量；golden |
| 把 Bezier 映射到 fitSpline | 精度/身份/迁移双语义 | 明确拒绝；独立 kind |
| Midline 被 relation 化 | 线不可直接编辑、复杂化 | OD-3；优先工具产出 |
| Midline seed 缺 point | 悬空 midpoint 约束 | seed 组完整性校验；显式 ID |
| 椭圆半可写/采样输出 | 假成功/假精度 | R-SKETCH-12 保持 BLOCKED-KERNEL；fail-closed |
| 未授权 ACIS 接线 | 许可/合规红线 | 内核 ADR/Legal；不接 STEP/healing/InterOp |
| 旧客户端读 bezier 设计 | 编辑失败/只读 | 严格 parser；版本列车；回滚演练 |
| 能力账本 `sketchMidline: full` 误导 | 下游/C5 误判 | DQ-05 修正 |
| DQ-09 建议与 v1/AIRR 冲突 | 实现歧义 | OD-3 显式裁决；不得选择性引用 |

**备选**：

- Bezier 保持 recreate-only（拒绝为长期；仅作临时退路）。
- Bezier 映射到 fitSpline（拒绝：语义不符）。
- Midline 独立 kind/flag（拒绝：无证据/复制 line）。
- Midline relation 化（Phase 1 拒绝；live 后再议）。
- Ellipse 立即可写/采样输出（拒绝：BLOCKED-KERNEL/假精度）。
- 直接接 ACIS 椭圆（拒绝：无 ADR/许可/证据）。

---

## 12. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用；不宣称任何 schema/字段已冻结。
- 不宣称 Bezier v2 可写/可求解/可输出；当前 v2 可写白名单无 bezier，v2
  显示/求解/输出未覆盖；v1 Bezier 仍是 4 点三次、产品写路径。
- 不宣称 Midline 已 v2 实现；当前 v2 设计上 Midline 仍 v1-only、legacy 写门
  零写；`capabilities.ts` 的 `full` 与账本 partial 矛盾待 DQ-05 修正。
- 不宣称 ellipse/ellipticalArc 可写/可求解/可输出；R-SKETCH-12 仍
  `BLOCKED-KERNEL`；能力账本 gated；v1 无迁移对象。
- 不宣称 Onshape 1:1；`SK-C02/SK-C08/SK-C09/SK-C17` 均 `not-collected`，
  `accepted=0`。
- 不宣称 DQ-09/DQ-10 已决；DQ-10（Text/font）与本 ADR 三工具无依赖。
- 不宣称 Gate/Stage/能力账本/release 改变：G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。

---

## 13. 参考（相对路径/URL）

**Onshape Help 语料（二次整理，不是 live）**

- `docs/research/onshape-help-analysis/sections/ps-sketch.md`（第 26 Midpoint
  Line、32 Ellipse、36 Elliptical Arc、41 Bezier、42 Spline Point、142/148/
  152/157/164 行为与数值）
- `docs/research/onshape-help-analysis/data/topics.json`
  - `Sketch_midpoint_line` — `/Content/Sketch/midpoint_line.htm`
  - `Sketch_ellipse` — `/Content/Sketch/ellipse.htm`
  - `Sketch_elliptical_arc` — `/Content/Sketch/elliptical_arc.htm`
  - `Sketch_bezier` — `/Content/Sketch/bezier.htm`
  - `Sketch_spline_control_point` — `/Content/Sketch/spline_control_point.htm`
- `docs/research/onshape-help-analysis/01-PRODUCT-SURFACE.md`（第 49/54 行）
- `docs/research/onshape-help-analysis/02-CAPABILITY-GAP.md`（第 57–58 行
  `sketchMidline` 运行时 key）

**证据/能力**

- `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
  （SK-C02/SK-C08/SK-C09/SK-C17）
- `docs/parity/ONSHAPE-1TO1-W0A-SESSION-PLAN-2026-12-08.md`
- `docs/parity/CAPABILITY-LEDGER.md`（`ui.sketchMidline` partial）
- `docs/parity/capability-ledger.json`（`ui.sketchMidline`/`ui.sketchEllipse`/
  `ui.sketchEllipseArc`）
- `docs/parity/README.md`（第 93–96 行历史基线）
- `docs/parity/STATUS-DEFINITIONS.md`

**架构/决策**

- `docs/architecture/AIRR-TEMPLATE.md`、`INTERFACE-FREEZE-MATRIX.md`、
  `CANONICAL-SOURCES.md`、`EXCEPTIONS.md`（X-30）
- `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`
- `docs/architecture/AIRR-P1A-S4-ENTITIES-2026-12-08.md`（S4E-A2/A3/A4/A5/A6）
- `docs/architecture/AIRR-P1A-S4-CONSTRAINTS-2026-12-08.md`
- `docs/architecture/AIRR-P1A-S4-OUTPUT-2026-12-08.md`
- `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`
- `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`
  （R-SKETCH-10/11/12/23）
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-05/06/09/10/27/28）
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`
- `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`
- `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
  （C4-OD-04；bezier needs-review；ellipse 不迁移）
- `docs/architecture/K10-FITSPLINE-CAPABILITY-SPIKE-EVIDENCE-2026-12-09.md`
- `docs/architecture/ADR-P1A-CONIC-CONSTRAINT-SOLVER-DRAFT-2026-12-09.md`
- `docs/architecture/SKETCH-EXTERNAL-REFS-S0-PROBES.md`（非圆椭圆弧不采样）
- `docs/architecture/V2-DISPLAY-PICK-PLAN-2026-12-08.md`（显示计划 vs 实现）
- `docs/architecture/C2-W04-LINE-V2-EVIDENCE-2026-12-09.md`（§6 Midline）
- `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md`（B2-01）

**代码（公共仓，只读）**

- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchConicTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchFitSplineTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-display.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`
- `luban-cad/apps/web/src/modules/part-studio/ribbon/sketch-tools.ts`

**私有（公共仓只作类别级引用）**

- 私有 modeling-server 的 v2 草图写批次/设计持久化/solver port/output
  producer、legacy solver 实体集与 native 能力（只读参考；不得复制源码/路径/
  证据到公共仓）。

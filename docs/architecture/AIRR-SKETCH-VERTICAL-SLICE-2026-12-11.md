# AIRR — 首个纵向切片：草图（Sketch）

> **状态：Owner Approved / 未实现（原文 Draft / Proposed：2026-12-11 初稿；2026-12-12 按独立评审修订；2026-12-12 Owner 批准）。**
>
> **Owner 批准（2026-12-12，指令“全部批准”）；CCB/ARB 独立会签/冻结/证据仍按各自门执行；未实现、未验证。**
>
> 原文（Draft / Proposed）声明保留：本文是首个纵向切片的草图（Sketch）AIRR/
> Tool Spec 草案，**不是 ADR、不是 CCB/ARB 独立批准，不是实现，不是接口
> 冻结，不是证据，不是产品启用，不是 Gate/Stage/release 变化，也不代表与
> Onshape 已对齐**。Owner 2026-12-12 批准只覆盖文档/方向；本文不宣称任何
> 能力已实现、已冻结、已验证或已达到产品可用状态。
>
> - **首切片轨道（Owner 2026-12-12 指令）**：首切片采用 **Track A：
>   v1 产品路径 + v2 影子/测试栈**。首切片验收只使用 **v1 可观测字段**；
>   v2 持久 opaque 身份、`RegionId`/`signature`、typed rows 只作为
>   **shadow/test-only 断言**，不在产品路径宣称；**Track B（v2 产品化）**仍需
>   CCB/ARB、版本列车、双端兼容与回滚演练，列为后续，不在本切片。
> - **Owner 2026-12-12 指令不替代 CCB/ARB 签收**：本文修订完成时（Owner 批准
>   前）为 Draft/Proposed；2026-12-12 Owner 批准后为 **Owner Approved /
>   未实现**；**本 AIRR 的**正式 CCB/ARB 签收仍待，本文不伪造任何签字。
>   CCB-20261211-001/003 的既有签署只覆盖其各自 default-off contract change，
>   不覆盖本文。
> - **v1 默认不变**：v1 仍是产品默认写路径（legacy `getSketch`/`listSketches`
>   与 `insertSketch`/`updateSketch`/`deleteSketch` FeatureOp 逐字不变）。
> - **v2/default-off 边界不变**：既有 v2 草图契约、1.92 sketch owner/ports、
>   私有 1.0.6/1.0.7 投影、R2 与 web 诊断入口均 default off；本文不改变任何
>   默认、开关、能力账本、冻结矩阵或发布状态。
> - **Gate 快照不变**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
>   Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0**。
> - **只写文档**：未修改产品代码/测试/配置/冻结记录；未运行测试、构建、真栈
>   或发布命令；未 commit/push/publish。
>
> 日期：2026-12-11（初稿）；2026-12-12（按独立评审
> `docs/superpowers/specs/2026-12-11-airr-sketch-review.md` 修订）。
>
> Owner：**Owner Approved（2026-12-12，指令“全部批准”）**；原“待指定/未签字”
> 为批准前状态。AIRR 执行责任人与 CCB/ARB 会签仍可按制度另行指派/记录；Owner
> 批准不关闭 P0-04 的实现责任链。
>
> 关联 Issue/需求：本仓无公开 Issue 系统链接。关联需求/任务：
> - `docs/superpowers/specs/2026-12-11-vertical-slice-1-plan.md` 的 S1 草图阶段；
> - WBS/P-15：B-002、B-140..B-142、B-142a、C-030/C-033；
> - P-05/P-13/P-15 与 C-C0/registry 的 S1 Sketch 行；
> - 独立评审 `docs/superpowers/specs/2026-12-11-airr-sketch-review.md`（7 blocking）；
> - 本文的逐条解决记录
>   `docs/architecture/AIRR-SKETCH-BLOCKER-RESOLUTION-2026-12-12.md`。
>
> 预计影响仓：`luban-cad`（web/shared/viewer/editor）、私有 `luban-backend`
> modeling-server、`imodel-native`（SolverCore 2D 规划）、`itwinjs-core`。
>
> 是否需要 ADR：**是**。SolverCore 2D native 接口、版本/能力握手与许可姿态需
> ADR/X-006；Track B（v2 产品化）另需 CCB/ARB、版本列车与回滚演练。
>
> 公共仓边界：公共仓只写公开事实与仓内相对路径；私有仓/原生构建证据不在本文
> 出现。
>
> 输入（按 AIRR 模板要求）：
> - `docs/architecture/AIRR-TEMPLATE.md`
> - `docs/architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md`
> - `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`
> - `docs/superpowers/specs/2026-12-11-p05-b-sketch-plan.md`
> - `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
> - `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`
> - `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`
> - `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`
> - `docs/parity/part-studio-interface-registry.json`（只读）
> - `docs/superpowers/specs/2026-12-11-project-replan-design.md`（§3.11 SolverCore）
> - `docs/superpowers/specs/2026-12-11-p03-n-solver-plan.md`（X-006/NS-001/002/003/004/007）
> - `docs/superpowers/specs/2026-12-11-p16-performance-scale-plan.md`
> - `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
> - `docs/architecture/CONTRACT-CHANGE-BOARD.md`（CCB-20261209-001..004、
>   CCB-20261211-001..004）
> - `docs/architecture/EXCEPTIONS.md`（X-35..X-38）
> - `docs/superpowers/specs/2026-12-11-airr-sketch-review.md`（独立评审）
> - `luban-cad/packages/shared/src/modeling/sketch-ir.ts`（只读）
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（只读）
> - `docs/superpowers/specs/2026-12-11-vertical-slice-1-plan.md`（S1 草图范围的
>   协调输入；该计划为 Proposed，D-VS1-01/08/13 仍未决）
>
> **文件说明 1**：任务书列出的 `luban-cad/packages/shared/src/modeling/sketch-v2.ts`
> 在当前仓库中**不存在**；仓库仅有 `sketch-v2.test.ts`。v2 草图设计/编辑契约
> 的实际锚点在 `sketch-ir.ts`（`SketchDefinitionV2`、`SketchEditOpV2` 等）与
> `LubanFeatureRpcInterface.ts`（`SketchEditRequestV2`、`CreateSketchV2RequestV1`
> 等）。本文以这些只读源码锚点核对形状，**不把它们当作实现/冻结/证据**。
>
> **文件说明 2**：本文是 `2026-12-11-vertical-slice-1-plan.md` 中 **S1 草图阶段**
> 的逐特征 AIRR 草案。该计划的首切片整体是 Sketch → Extrude → 特征树；本文只
> 覆盖 **Sketch 子切片**，不批准/不实现 Extrude 或树编辑。凡与该计划重叠处，
> 本文以其 Proposed 范围（D-VS1-01/08/13）为协调输入，并把差异列为开放决策。
>
> **2026-12-12 修订说明**：本修订按 Owner 2026-12-12 指令关闭独立评审的 7 项
> blocking 的文档缺口；逐条处置见
> `docs/architecture/AIRR-SKETCH-BLOCKER-RESOLUTION-2026-12-12.md`。修订本身
> 不改变当时 Draft/Proposed 状态，也不构成 CCB/ARB 签收；2026-12-12 Owner
> 批准后本文状态为 **Owner Approved / 未实现**。

---

## 1. 目标与验收

### 1.1 用户问题与业务目标

首个纵向切片要回答一个端到端问题：**用户能否在一个 Part Studio 中创建一张
草图，绘制少量基础实体，施加基础约束与尺寸，得到确定性的草图区域（region），
提交后可以撤销、保存、重开并在冷重建后保持一致。**

该切片的作用是打通“草图 IR → SolverCore 2D（规划）→ 区域/输出 → 事务/undo
→ 读面/证据”的最小闭环；它为后续特征（extrude/revolve 等）预留 `RegionId`/
`OutputRef` 的**目标形状**，但首切片不在产品路径宣称这些持久身份已可用。

**产品轨道（Owner 2026-12-12 指令）**：

- **Track A（本切片）**：首切片采用 **v1 产品路径 + v2 影子/测试栈**。产品创建/
  编辑/读回仍走 v1 FeatureOp 与 legacy `insertSketch`/`updateSketch`/
  `getSketch`/`listSketches`；v2 草图 RPC/typed rows 只在 test/shadow 下验证。
- **首切片验收口径**：只使用 **v1 可观测字段**（如 `SketchDto`/`SketchRegionDto`
  的 legacy 字段、v1 solve 状态、既有 UI/工具行为）。v2 持久 opaque ID、
  `RegionId`/`signature`、design/output 读面一致性等只作为 **shadow/test-only
  断言**，不计入首切片产品出口。
- **Track B（后续，不在本切片）**：若 Owner 要求 v2 产品化，必须先完成 CCB/ARB、
  版本列车、双端兼容与回滚演练，并重新编写 Track B 验收；本文不把任何一轨写成
  已批准或已实现。
- **本 AIRR 的 CCB/ARB 正式签收仍待**：Owner 2026-12-12 指令已批准本文文档/
  方向与首切片 Track A；CCB/ARB 独立会签、接口冻结、证据与实现仍按各自门
  执行，Owner 批准不替代它们。

### 1.2 首个切片范围（拟议）

> 范围协调：`vertical-slice-1-plan` 的 S1 拟议为 line/rectangle/circle/arc、
> 约束子集（coincident/horizontal/vertical/equal/fix/tangent）与
> length/radius/diameter/angle 尺寸，并要求至少矩形或圆形成闭合 region。
> 本表在该子集上增加“结构性 point 顶点”与本文的任务书要求；差异见 §7.2 与
> §18。
>
> **C-030 口径**：WBS 的 C-030 全量是 line/rect/circle/arc/polygon 五工具；
> 首切片是 **C-030 的四工具子集（line/rectangle/circle/arc），不含 polygon**。
> 文中“四工具”均指该子集，不表示 C-030 全量完成。

| 能力 | 首切片（Track A） | 说明 |
|---|---|---|
| 创建草图 | **是** | 在给定平面 frame 上通过 v1 `insertSketch` FeatureOp 创建草图；按 v1 既有事务语义，一次创建 = 一个 `EditTxn`/一个用户可见 undo（验收观察，见 §9.0）。区域/轮廓不是独立的产品写事务，而是求解/读面派生。 |
| 基础实体 | **是（C-030 首切片四工具子集，不含 polygon）** | `Sketch.Line`、`Sketch.Rectangle`（仅角点模式）、`Sketch.CenterCircle`、`Sketch.CenterArc`/`Sketch.Arc3Point`；支持 construction 标记。Track A 使用 v1 数字实体 id（读面局部身份）；**不使用/不宣称持久 opaque ID**。`Sketch.Point` 为顶点结构辅助/可选工具，不属于 C-030 首切片四工具子集。 |
| 基础约束（必需） | **是（6 类）** | `coincident`、`horizontal`、`vertical`、`equal`、`fixed`、`tangent`（对齐 `vertical-slice-1-plan` D-VS1-08）。`coincident` 语义受 NR-006/NR-008/NR-009 约束，见 §2.6 与 AP-06。 |
| 基础约束（可选扩展） | 可选/不计入出口 | `parallel`、`perpendicular`、`midpoint`、`concentric`；只有 Owner 扩大范围才纳入验收。 |
| 约束（延后） | 否 | `symmetric`、`curvature`（G2）、`flow`（G3）、`normal`、`pierce`、`automatic_inferencing`、`quadrant`。 |
| 尺寸 | **是（4 工具语义 / 5 子族）** | 由统一 `Sketch.Dimension`（按拾取推断 `distance`/`length`/`radius`/`diameter`/`angle`）承载，`Sketch.Dimension.Distance`/`.Radius`/`.Length` 为既有注册工具；**仓库不存在 `.Diameter`/`.Angle` 独立 toolId，本文不编造**。首切片只要求字面 nominal（驱动）；表达式/变量/从动尺寸不计入出口。v2 5 子族（shadow 口径）为 `horizontal`/`vertical`/`radius`/`diameter`/`angle`；v1 kind 与 v2 子族的严格映射不在本 AIRR 冻结，由 C-004/CCB 在 Track B 前钉死（AP-12/AP-08）。 |
| 区域 | **是（单外环）** | 至少矩形或圆形成闭合外环；Track A 通过 v1 `getSketch` 的 `SketchDto.regions`（`outerEntityIds`、`area` 等 legacy 字段）观察；**不宣称 `RegionId`/`signature` 是产品身份**。单孔洞作为边界测试（不阻塞首切片）；多外环/共享边/自交处理延后。 |
| 提交/撤销 | **是** | Track A：一次 v1 草图 FeatureOp = 一个用户可见 undo；失败/取消零写；保存/重开/冷重建一致（按 v1 可观测行为）。v2 design+output 的独立内部事务与 `SKETCH_V2_OUTPUT_UNDO_GROUP=off` 只作 shadow/文档化限制，见 §9.0。 |
| 读回 | **是** | Track A 产品读回为 legacy `getSketch`/`listSketches`；v2 `getSketchDesign`/`getSketchV2Output`、1.92 typed history 读取均为 default-off 的 test/shadow 验证路径，不形成产品读面。 |
| 外部引用 | 否 | `Sketch/use`、`Sketch/intersection`、`Sketch/pierce` 及 bodyEdge/bodyFace 投影延后。 |
| 复杂曲线 | 否 | `spline`、`bezier`、`fitSpline`、`ellipse`、`elliptical-arc`、`conic`、`polygon`、`slot`、`text`、`image`、DXF/DWG 延后。 |
| 草图编辑工具 | 否 | trim/extend/split/offset/mirror/pattern/fillet/chamfer/transform 延后。 |
| 表达式/变量 | 最小/否 | 首切片仅字面尺寸；完整表达式、变量表、`variableId`、驱动/从动策略延后。 |
| 特征消费 | 否 | extrude/revolve/sweep/loft 等为独立 AIRR；**本切片只验收区域/轮廓可生成、可读、失败 fail-closed，不验收任何 Extrude 消费**。Extrude 消费归 Extrude AIRR（S2），见 §7.2。 |
| 迁移/回填 | 否 | 不迁移旧草图、不回填、不升格 legacy 行；旧文档保持 fail-closed。 |
| 产品启用/发布 | 否 | 不接产品默认入口、不翻转 flag、不发布、不改变 Gate。 |

### 1.3 可观察验收标准（拟议；全部未取证）

> 以下为**验收设计**，不是已通过结果。任何一条都必须由后续 E0–E3 证据登记，
> 不得用本文或现有 default-off 测试代替。
>
> **首切片出口只以 Track A 为准**。v2 影子列只作 test/shadow 断言，不计入首切片
> 出口、不宣称产品路径。Track B 的验收必须在产品化获批后重写，不能复用本表。

| 编号 | Track A 首切片验收（v1 可观测；唯一出口） | v2 影子/测试栈断言（test-only，不计出口） | 证据层（拟议） |
|---|---|---|---|
| A1 | 在给定平面 frame 上通过 v1 `insertSketch` 创建草图；`getSketch`/`listSketches` 可读回；记录 v1 既有事务/undo 的可观察效果（拟议预期：一次 undo 恢复创建前状态；以真栈观察为准，若不同则登记 red test）；失败/取消零写。该断言**只适用于 Track A v1 FeatureOp**，不推广到 v2 design+output 两事务路径。 | `createSketchV2` 设计提交（单一 `EditTxn`）可回读；output 生成是独立内部事务；`SKETCH_V2_OUTPUT_UNDO_GROUP=off` 下**不断言**一次 undo 同时删除设计与 output。 | E1/E2 |
| A2 | 绘制 line/rectangle/circle/arc；`getSketch` 返回对应实体；实体/约束使用 v1 数字局部 id；同一读面内引用自洽；不宣称持久 opaque 身份或稳定排序。 | v2 `SketchDefinitionV2` 的 entity/vertex/constraint 持久 opaque ID 在 design 读面稳定；仅 shadow/test。 | E0/E1 |
| A3 | 施加 6 类必需约束（coincident/horizontal/vertical/equal/fixed/tangent）；v1 求解返回 `ok`/`underconstrained`/`conflicting`/`failed`、DOF 与失败/冲突诊断；失败/冲突不产生可用 region。4 类可选约束不计入出口。 | v2 求解 4 态（`solved`/`underConstrained`/`overConstrained`/`failed`）+ 冗余/冲突诊断；仅 shadow/test。 | E0/E1/E2 |
| A4 | 施加 length/radius/diameter/angle 尺寸（4 工具语义 / 5 子族；Track A v1 kind 为 `distance`/`length`/`radius`/`diameter`/`angle`，映射见 §2.4/§2.6）；驱动尺寸改变求解结果；v1 DTO 单位按 mm 与弧度（`angle` 为弧度，UI 显示按既有契约）；首切片不接受表达式。 | v2 `SketchDimensionConstraint`/`Quantity` 单位与驱动语义、5 子族（`horizontal`/`vertical`/`radius`/`diameter`/`angle`）映射；仅 shadow/test；严格 v1↔v2 子族映射待 C-004/CCB（AP-12/AP-08）。 | E1/E2 |
| A5 | 闭合矩形或圆在 `getSketch` 的 `SketchDto.regions` 中产生 region：`outerEntityIds` 覆盖构成实体、`area` 有限且大于 0；区域按 v1 既有面积降序/`regionIndex` 读面使用。**不宣称 `regionId`/`signature` 持久身份**。开轮廓/非法区域 → 无可用 region（A5 失败），失败零写。 | v2 `SketchOutputRegion.regionId` 持久 + `signature` matcher、design/output revision pin 一致；仅 shadow/test，且需相应 CCB 列车已签（见 AP-08）。 | E0/E1/E2 |
| A6 | 提交后可 undo/redo、保存/重开、冷重建；Track A 以 `getSketch` 设计读面与 v1 region 读面一致为准（实体集、solve 状态、regions 可观察字段）。`SKETCH_V2_OUTPUT_UNDO_GROUP=off` 的 v2 限制不作为 Track A 断言。 | v2 `getSketchDesign` 与 `getSketchV2Output` 的一致性、output undo group 行为；只记录 shadow 结果与文档化限制，不作为首切片出口。 | E2/E3 |
| A7 | 失败路径零写：非法输入、非法 id、未知 kind、solver 不可用、ACL/写租约缺失等返回稳定错误，无假成功；Track A 只断言 v1 路径可观察的稳定错误与零写。幂等冲突等 v2 语义只列 shadow 列。 | v2 `sketch/base-stale`、`sketch/idempotency-*` 等稳定码与零写；仅 shadow/test。 | E1/E2 |
| A8 | AI/HITL 边界：首切片**不含 AI 写工具**（按 D-VS1-13 的提议默认，不是已决结论）；若 Owner 要求最小只读包装，不计入切片验收；任何 AI 写操作必须另立 AIRR/HITL，并复用同一 `toolId`/FeatureOp/事务/审计。 | 同左；AI 写操作不在本切片。 | 不计入首切片 |
| A9（说明） | **删除不在首切片新增验收**：Track A 仅回归既有 v1 `deleteSketch` 行为；`deleteSketchV2` 只是 v2 shadow 清理 helper/非验收。Track B 若产品化，必须另加 A9（引用守卫、一次 undo、失败零写、幂等）。 | `deleteSketchV2` shadow 清理行为；仅 test-only。 | 不计入首切片 |

**输出失败语义（M-04）**：

- Track A：若 v1 `insertSketch` 成功但 `getSketch`.regions 为空或区域不闭合，则
  **A5 失败**（登记 red test）；草图创建本身可读，但不得把“创建成功”当作区域
  验收成功。
- v2 影子：`createSketchV2` 成功而 output 生成失败时，设计提交仍成功、output
  不可用；该行为只作 shadow 记录，不进入产品验收，也不得改写成“首切片支持
  output 失败语义”。

**Track B（后续，不在本切片）**：持久 opaque 实体/顶点/约束 ID、`RegionId`+
`signature` 产品读面、`getSketchDesign`/`getSketchV2Output` 产品化、1.92 typed
rows 产品读面，均必须由新的 Track B 验收与 CCB/ARB 批准；见 AP-08/AP-13。

### 1.4 Onshape/live/参考证据状态

- 规格来源：`docs/parity/part-studio-interface-registry.json` 的 S1 行、
  `docs/research/onshape-help-analysis`、C-C0 矩阵。registry 当前
  `reconciliation.status = "unreconciled"`，所有 S1 行 `paramsVersion: 0`，
  无 `realStackRef`，`evidenceStatus` 多为 `doc-explicit`；
  `Sketch/coincident` 为 `needs-review`。
- **没有 live 截图/DOM/接口抓取证据**纳入本文；没有完成 Onshape 对齐声明。
- C-C0 的 `covered` 只是**追踪覆盖**（每行有 owner/文档来源），不是实现、
  不是验收、不是能力账本状态；不得把 `covered` 写成“已支持/已对齐”。
- **明确不宣称**：registry 的 `Sketch/rectangle` 三种模式、`Sketch/dimension`
  的尺寸子族等页面级语义，本文只按首切片子集选取；未测部分不得写“已对齐”。

### 1.5 非目标（明确不做）

1. 不实现完整 Onshape 草图工具族；不补 S2 草图工具；不做 FeatureScript。
2. 不做外部引用、投影/相交、Pierce、Wrap、DXF/DWG/图片/文本。
3. 不做复杂样条/圆锥/椭圆/多边形/槽；不做 trim/extend/split/offset/
   mirror/pattern/fillet/chamfer。
4. 不做表达式/变量/配置驱动的完整语义；不做 `variableId` canonical 行。
5. 不做草图区域到实体的特征求值（extrude 等）；不改变 `LubanFeatureRpcInterface`
   既有版本/方法；不新增第二套草图写 API。
6. 不做 AI/MCP/Harness 写工具；首切片不含 AI/HITL（按 D-VS1-13 的提议默认）。
   最小只读包装可选且不计入验收；任何 AI 写操作另立 AIRR。
7. 不做旧草图迁移/回填、不做产品入口/default 翻转、不做发布。
8. **不做 Track B v2 产品化**：不把 v2 草图 RPC/typed rows/1.92 读面接入产品
   路径；不宣称 `RegionId`/`signature` 已产品可用。

---

## 2. 接口身份、用户语义与 Onshape 参考

### 2.1 身份口径

- **Registry `interfaceId` 是 Onshape 页面级追踪身份，不是 RPC 方法、不是
  toolId、不是 iModel 元素身份、不是能力状态。**
- C-C0 每行的 `contract` 列（草图行均为 `C-C1`/`C-C1a`）是任务/契约追踪，
  不是已冻结接口清单。
- 任何“创建草图/提交/读取 region”的内部动作在 registry 中**没有单独的
  Onshape interfaceId**；不得编造 `Sketch/create`、`Sketch/commit` 之类 ID。
  这些动作由内部 RPC/事务/任务编号承载（见 §2.3）。
- **Track A 产品身份口径**：v1 `SketchDto.id`（字符串）、实体/约束数字 id 只
  在其读面内使用；不宣称它们是 canonical 持久身份。v2 的 `sketchId`/entity/
  vertex/constraint/`RegionId` 身份只用于 shadow/test 或 Track B 设计。

### 2.2 S1 家族 interfaceId（23 行，全部来自 registry，只读）

| # | interfaceId | 名称 | registry evidenceStatus | 首切片处置 | 备注 |
|---:|---|---|---|---|---|
| 1 | `Sketch/point` | 点 | doc-explicit | **结构必需/工具可选** | 顶点结构必需；独立 `Sketch.Point` 工具不属于 C-030 首切片四工具子集，不计入出口 |
| 2 | `Sketch/line` | 线 | doc-explicit | **首切片（必需）** | 单段/链式；切线弧切换、midline 延后 |
| 3 | `Sketch/circle` | 圆 | doc-explicit | **首切片（必需）** | 圆心+半径；三点圆/周圆延后 |
| 4 | `Sketch/arc` | 弧 | doc-explicit | **首切片（必需）** | 圆心弧/三点弧；相切弧延后 |
| 5 | `Sketch/spline` | 样条 | doc-explicit | 后续 | 复杂曲线 |
| 6 | `Sketch/coincident` | 重合 | **needs-review** | **首切片（必要条件）** | 绑定/配对语义受 **NR-006**、NR-008/NR-009 约束；决议前不宣称语义锁定（见 AP-06） |
| 7 | `Sketch/concentric` | 同心 | doc-explicit | 可选扩展 | 不计入首切片出口 |
| 8 | `Sketch/curvature` | 曲率（G2） | doc-explicit | 后续 | 连续性约束 |
| 9 | `Sketch/equal` | 相等 | doc-explicit | **首切片（必需）** |  |
| 10 | `Sketch/fix` | 固定 | doc-explicit | **首切片（必需）** | v1 kind 为 `fixed`，toolId `Sketch.Constraint.Fixed` |
| 11 | `Sketch/flow` | 流连续（G3） | doc-explicit | 后续 | 连续性约束 |
| 12 | `Sketch/horizontal` | 水平 | doc-explicit | **首切片（必需）** |  |
| 13 | `Sketch/midpoint` | 中点 | doc-explicit | 可选扩展 | 不计入首切片出口 |
| 14 | `Sketch/normal` | 法向 | doc-explicit | 后续 | 曲线/平面语义 |
| 15 | `Sketch/parallel` | 平行 | doc-explicit | 可选扩展 | 不计入首切片出口 |
| 16 | `Sketch/perpendicular` | 垂直 | doc-explicit | 可选扩展 | 不计入首切片出口 |
| 17 | `Sketch/pierce` | 穿透 | doc-explicit | 后续 | 依赖外部引用 |
| 18 | `Sketch/symmetric` | 对称 | doc-explicit | 后续 | 依赖轴对称工作流 |
| 19 | `Sketch/tangent` | 相切 | doc-explicit | **首切片（必需）** |  |
| 20 | `Sketch/vertical` | 竖直 | doc-explicit | **首切片（必需）** |  |
| 21 | `Sketch/dimension` | 尺寸 | doc-explicit | **首切片（4 工具语义/5 子族）** | v1 kind：distance/length/radius/diameter/angle；v2 5 子族（shadow）：horizontal/vertical/radius/diameter/angle；其它子族后续 |
| 22 | `Sketch/automatic_inferencing` | 自动推断约束 | doc-implied | 后续 | 推断策略未定 |
| 23 | `Sketch/quadrant` | 象限 | doc-implied | 后续 | 自动关系未定 |

**跨 family 追加（S2，非 S1）**：`vertical-slice-1-plan` 的 C-030 子集把
`Sketch/rectangle`（S2/sketch，registry `paramsVersion: 0`）纳入首切片
（line/rectangle/circle/arc）。本 AIRR 保留该行，但**不把它计入 S1 家族**，
也不把 S2 全量带入：

| interfaceId | family | 名称 | registry evidenceStatus | 首切片处置 | 说明 |
|---|---|---|---|---|---|
| `Sketch/rectangle` | S2 | 矩形 | doc-explicit | **首切片（由 D-VS1-08 引入）** | 首切片**只做 `Sketch.Rectangle` 角点矩形**；`Sketch.CenterRectangle`/`Sketch.AlignedRectangle`、ALT 正方形等变体延后（见 §2.6） |

统计：S1 = 23 行。首切片**直接工具覆盖 10 个 S1 行**（line/circle/arc/
coincident/equal/fix/horizontal/tangent/vertical/dimension）+ **point 结构必需/
工具可选** + **4 个可选扩展**（concentric/midpoint/parallel/perpendicular）+
**8 个后续**（spline/curvature/flow/normal/pierce/symmetric/
automatic_inferencing/quadrant）；另加 **1 个 S2 行**（rectangle）。
`Sketch/dimension` 的首切片 5 个子族为 `horizontal`、`vertical`、`radius`、
`diameter`、`angle`；`minimumDistance`、`arcLength`、`splinePoint`、
`sketchToPlane`、`centerline`、`conicRho` 后续（`conicRho` 同时受 conic gate
`pending` 约束）。

> 不得把该表写成“已支持”。表只表示**拟议范围**；registry
> `paramsVersion` 仍为 0，未完成 live/真栈证据。S2 rectangle 的纳入也只
> 是范围协调，不是 S2 家族全量进入首切片。

### 2.3 无 registry interfaceId 的内部身份（不得编造）

| 动作/对象 | Onshape registry interfaceId | 内部承载（只读事实） | 首切片处置/版本治理 |
|---|---|---|---|
| 创建草图（Track A） | **无**（非页面级接口） | v1 `insertSketch` FeatureOp | **产品路径**；v1 默认，逐字不变 |
| 编辑/提交草图（Track A） | **无** | v1 `updateSketch` FeatureOp | **产品路径**；v1 默认，逐字不变 |
| 设计读面（Track A） | **无** | v1 `getSketch`/`listSketches` | **产品路径** |
| 创建草图（v2） | **无** | `createSketchV2`（v1.90 additive，default-off） | **shadow/test-only**；1.90 列车 CCB-20261209-001..004 仍 Proposed/未签；不作为产品路径 |
| 编辑/提交草图（v2） | **无** | `applySketchEdit`（v1.89+，有序 op 批次） | **shadow/test-only**；1.89 列车无已登记 CCB 签署；不作为产品路径 |
| 设计读面（v2） | **无** | `getSketchDesign`（v1.89+，default-off） | **shadow/test-only** |
| 区域读面（v2） | **无** | `getSketchV2Output`（v1.90，default-off） | **shadow/test-only** |
| 删除草图（v2） | **无** | `deleteSketchV2`（v1.90，default-off） | **shadow 清理 helper/非验收**；Track A 不新增删除验收 |
| 历史/树读回 | **无**（C-C0 非 registry 行 `FT-READ` 为相关追踪） | `getHistoryTree` 1.92 V2（default-off） | 可选 shadow 验证；不形成产品树 |
| region 身份（Track A） | **无** | v1 `SketchRegionDto`（`area`/`outerEntityIds` 等；`regionId?`/`signature?` 为 v1.88 optional additive） | **不使用/不宣称** `regionId`/`signature` 身份；按 v1 读面字段验收 |
| region 身份（v2） | **无** | `SketchOutputRegion.regionId` + `signature` | **shadow/Track B**；不作为首切片产品身份 |

> **CCB 状态权威**：以 `CONTRACT-CHANGE-BOARD.md` 与 CCB 决策记录为准。
> 当前事实：1.89/1.90 草图 v2 列车为 default-off 工作树；1.90 由
> CCB-20261209-001..004（Proposed）承载，1.89 无已登记 CCB 签署记录；
> 1.91.0 由 CCB-20261211-001 批准（X-35）；1.92.0 sketch owner/ports 由
> CCB-20261211-003 批准（X-37），均未发布/未启用。`INTERFACE-FREEZE-MATRIX.md`
> 的 1.92 条目与 P-05/P-15 头部仍写“1.92 Proposed/未签”，属于旧文案，与
> CCB 决策记录冲突；本文以 CCB 记录为准，并把该文档一致性问题登记为
> 文档治理待办（见解决记录），不改写其原文。

### 2.4 RPC 与 toolId 身份（拟议复用，不新增）

| 能力 | 目标身份 | 版本/门（只读事实） | 本切片处置 |
|---|---|---|---|
| 创建（Track A） | v1 `insertSketch` FeatureOp | v1 产品默认；逐字不变 | **产品路径**；不新增创建方法 |
| 编辑/提交（Track A） | v1 `updateSketch` FeatureOp | v1 产品默认；逐字不变 | **产品路径**；不新增第二写 API |
| 读回（Track A） | v1 `getSketch`/`listSketches` | v1 产品默认 | **产品路径** |
| 创建（v2） | `LubanFeatureRpcInterface.createSketchV2` | v1.90 additive；`SKETCH_V2_CREATE=off` 默认/非法 fail-closed；1.90 列车 CCB 未签 | **shadow/test-only**；不新增创建方法 |
| 编辑/提交（v2） | `LubanFeatureRpcInterface.applySketchEdit` | v1.89+；有序 `SketchEditRequestV2`；一次调用 = 一个 `EditTxn`；1.89 列车无已登记 CCB 签署记录 | **shadow/test-only**；不新增第二写 API |
| 设计读（v2） | `getSketchDesign` | v1.89+ default-off；零写 | **shadow/test-only** |
| 区域读（v2） | `getSketchV2Output` | v1.90 default-off；`SKETCH_V2_OUTPUT_RPC=off` | **shadow/test-only** |
| 删除（v2） | `deleteSketchV2` | v1.90 default-off；`SKETCH_V2_DELETE=off` | **shadow 清理 helper/非验收** |
| 历史读（v2/1.92） | `getHistoryTree` | 1.92 返回 `HistoryTreeReadResultV1` 或 `HistorySketchTreeReadResultV192`；default-off；CCB-20261211-003 已签（default-off） | 可选 shadow 验证；不接产品树 |
| v1 产品路径 | `getSketch`/`listSketches`、`insertSketch`/`updateSketch`/`deleteSketch` | v1 产品默认；逐字不变 | **不替换、不改语义** |

首切片涉及的既有 `Sketch.*` toolId（只读核对，不新增）：

- 实体：`Sketch.Line`；`Sketch.Rectangle`（**首切片只用角点模式**；
  `Sketch.CenterRectangle`/`Sketch.AlignedRectangle` 延后）；
  `Sketch.CenterCircle`（`Sketch.PerimeterCircle` 延后）；`Sketch.CenterArc`
  与 `Sketch.Arc3Point`（`Sketch.TangentArc` 延后）；`Sketch.Point` 为可选/
  结构辅助，不计入 C-030 首切片四工具子集。
- 约束（必需 6）：`Sketch.Constraint.Coincident`、`.Horizontal`、`.Vertical`、
  `.Equal`、`.Tangent`、`.Fixed`（v1 DTO kind 为 `fixed`）。
- 约束（可选扩展）：`.Parallel`、`.Perpendicular`、`.Midpoint`、
  `.Concentric`；不计入首切片出口。
- 尺寸：**统一 `Sketch.Dimension`**（按拾取推断 `distance`/`radius`/
  `diameter`/`length`/`angle`）；既有注册工具 `Sketch.Dimension.Distance`、
  `Sketch.Dimension.Radius`、`Sketch.Dimension.Length` 保留。**仓库不存在
  `Sketch.Dimension.Diameter`/`Sketch.Dimension.Angle` 独立 toolId**，本文不
  编造；若产品要求独立工具，属 Owner/ARB 决策（AP-12）。
- 草图入口：既有 `SketchDialog`/`Sketch.*` 工具族；v2 入口受
  `VITE_SKETCH_V2_MODE`/`VITE_SKETCH_V2_EDITOR` 等 build-time gate 控制，
  默认 off。

> 上述 toolId 只是复用锚点；tool 的现有 default-off 接线不等于本切片已实现。
> 不新增第二套 `Sketch.*` 工具族，不绕过工具生命周期。
>
> **轨道注记（Owner 2026-12-12）**：首切片产品创建/编辑/读回仍走 legacy
> `insertSketch`/`updateSketch`/`getSketch`；本表的 v2 方法只在 test/shadow
> 使用，且其 1.89 无已登记 CCB 签署、1.90 列车 CCB 未签，不作为首切片
> 开工/验收依据。只有 Owner
> 选择 Track B（v2 产品化）后，v2 方法才成为产品目标路径，且必须先过
> CCB/ARB、版本列车、双端兼容与回滚演练；1.92 的 CCB-003 只批准 default-off
> 契约面，不等于 Track B 产品化批准。

### 2.5 用户语义（Onshape 参考口径）

| 能力 | 用户语义（拟议） | Onshape 参考（registry 行） | 证据状态 |
|---|---|---|---|
| 点（结构） | 顶点由草图点身份承载；无初值时由求解器补初始猜测；可被线/圆/弧引用。 | `Sketch/point`，§3.1 | doc-explicit |
| 线 | 两点创建线段；可连续链式；可输入长度；可切换构造。 | `Sketch/line`，§3.4.1 | doc-explicit |
| 矩形 | 首切片只做角点矩形（两对角点）创建闭合矩形；中心/对齐模式与 ALT 正方形延后。 | `Sketch/rectangle`（S2），§3.6.1 | doc-explicit |
| 圆 | 圆心+半径创建；可后续尺寸驱动。 | `Sketch/circle`，§3.4.2 | doc-explicit |
| 弧 | 圆心弧/三点弧；相切弧切换延后。 | `Sketch/arc`，§3.4.3 | doc-explicit |
| 约束 | 选中实体/顶点施加 6 类必需约束；首切片只验收单对选择；多选“每对实体”配对的 `pairs` 语义受 NR-006 约束，待 ARB 决议。 | §3.5.2 对应 6 行 | doc-explicit；coincident needs-review |
| 尺寸 | 两点水平/竖直长度、圆/弧半径与直径、两线夹角；由统一 `Sketch.Dimension` 推断。 | `Sketch/dimension`，§3.5.2 | doc-explicit |
| region | 矩形或圆形成闭合轮廓；Track A 按 v1 `regions`/`outerEntityIds`/`area` 观察；v2 `RegionId`/`signature` 不在产品路径宣称。 | 无单独页面（Onshape sketch region 语义） | 内部契约；Track A 可用性待 E2 |

**不宣称**：上述语义未经过 live Onshape 对照；`coincident` 的配对/绑定语义
尚有 NR-006/NR-008/NR-009 待决；自动推断与象限未纳入首切片；矩形仅角点模式。

### 2.6 逐 interface Tool Spec（P-13 必需字段；首切片直接行）

> 依据 P-13 §2/§3：每个 interface 需有独立 AIRR 行与验收，不能用“家族完成”
> 代替逐项证据。本节为首切片 12 个 interface（10 个直接 S1 + `Sketch/point` +
> `Sketch/rectangle`）给出统一模板的 Tool Spec。所有字段只描述**拟议首切片**；
> 不新增 RPC/DTO 字段，不改变现有 v1 工具行为；证据均为计划，未执行。
>
> P-13 十项在本 AIRR 的映射：1 接口身份 = §2.2/本节；2 用户语义 = §2.5；
> 3 参数/DTO = §5.2/§5.3；4 几何/内核 = §6；5 身份/历史 = §8；
> 6 事务/undo = §9；7 权限/审计 = §10；8 测试/证据 = §12；
> 9 AI 工具 = §13（首切片不启用）；10 发布/回退 = §15/§16。

**实体工具（5 行）**

| interfaceId / toolId | 首切片输入/字段 | 默认/分支（首切片） | 错误/fail-closed | 事务/undo | Track A 身份/读面 | v2 影子断言（test-only） | 验收/证据计划 |
|---|---|---|---|---|---|---|---|
| `Sketch/point` / `Sketch.Point`（可选工具） | 点击草图平面放置点；连续放置；Esc/右键退出；无独立字段/面板 | 无 construction 分支；点不参与面域；既有 v1 自动焊接/推断只作回归，不计首切片；不新增推断语义 | 无可写目标/非法平面/点坐标非法 → 拒收、零写；错误文本按既有 v1 | 既有 v1 工具/FeatureOp 生命周期；不新增第二事务 | `getSketch` 中 `{kind:"point", id:<number>}`；数字 id 仅读面局部身份 | `createEntity` point + vertex identity；仅 shadow | `SPEC-POINT-01`；辅助 A2 |
| `Sketch/line` / `Sketch.Line` | 两点拾取；可连续链式；可切换 construction；首切片不接受长度表达式 | 两段拾取完成；链式继续；`Sketch.TangentArc` 自动切换、`Sketch.Midline` 延后 | 非可写目标/拾取不足/非法长度 → 拒收、零写 | 一次提交按既有 v1 工具事务；不新增第二 undo | `SketchEntityDto` line：`id`/`p1`/`p2`/`construction?`；数字 id | v2 `createEntity` line + shared vertices；仅 shadow | `SPEC-LINE-01`；A2/A5 |
| `Sketch/circle` / `Sketch.CenterCircle` | 圆心 + 半径点；可切换 construction | 圆心圆；三点圆/`Sketch.PerimeterCircle` 延后；不接受表达式 | 非法半径/拾取不足/非可写目标 → 拒收、零写 | 同上 | `SketchEntityDto` circle：`id`/`center`/`radius?`；数字 id | v2 `createEntity` circle + center vertex；仅 shadow | `SPEC-CIRCLE-01`；A2/A5 |
| `Sketch/arc` / `Sketch.CenterArc`、`Sketch.Arc3Point` | 圆心弧：圆心→起点→终点；三点弧：起点→终点→弧上点；可切换 construction | 圆心弧与三点弧；`Sketch.TangentArc` 延后 | 三点共线/非法半径/拾取不足 → 拒收、零写 | 同上 | `SketchEntityDto` arc：`id`/`center`/`radius?`/`startAngle?`/`sweepAngle?`；数字 id | v2 `createEntity` arc + vertices；仅 shadow | `SPEC-ARC-01`；A2 |
| `Sketch/rectangle` / `Sketch.Rectangle`（仅角点模式） | 两对角点；可切换 construction；生成闭合四线矩形 | **只做角点模式**；`Sketch.CenterRectangle`/`Sketch.AlignedRectangle`、ALT 正方形延后；不新增矩形专用实体 kind | 零面积/退化/拾取不足 → 拒收、零写 | 同上 | `getSketch` 返回构成 line/顶点；v1 region `outerEntityIds` 覆盖；数字 id | v2 `Sketch.Rectangle`/primitive 逻辑四线+共享顶点；仅 shadow | `SPEC-RECT-01`；A2/A5 |

**约束工具（6 行）**

| interfaceId / toolId | 首切片输入/字段 | 默认/分支（首切片） | 错误/fail-closed | 事务/undo | Track A 身份/读面 | v2 影子断言（test-only） | 验收/证据计划 |
|---|---|---|---|---|---|---|---|
| `Sketch/coincident` / `Sketch.Constraint.Coincident` | 显式点/实体对；首切片只验收**单对**选择；`pairs` 多选语义待 NR-006 | 单对重合；多选“每对实体”配对不宣称；绑定在创建时持久（v1 既有） | 不合法配对/跨草图/非可写目标 → 拒收、零写；NR-006/008/009 决议前不声称全语义 | 一次添加 = 既有 v1 工具事务/用户可见 undo；不新增第二事务 | `SketchConstraintDto.kind="coincident"`、`refs`；数字 id | v2 constraint bindings/ConstraintType；仅 shadow | `SPEC-COINCIDENT-01`；A3；AP-06 |
| `Sketch/horizontal` / `Sketch.Constraint.Horizontal` | 1 条线或 2 个点 | 单线/两点水平；不新增推断 | 非法引用 → 拒收、零写 | 同上 | kind `horizontal`；数字 id | v2 constraint；仅 shadow | `SPEC-HORIZ-01`；A3 |
| `Sketch/vertical` / `Sketch.Constraint.Vertical` | 1 条线或 2 个点 | 单线/两点竖直；不新增推断 | 非法引用 → 拒收、零写 | 同上 | kind `vertical`；数字 id | v2 constraint；仅 shadow | `SPEC-VERT-01`；A3 |
| `Sketch/equal` / `Sketch.Constraint.Equal` | 2 条线或 2 个圆/弧 | 等长/等半径；不支持混合不支持类型 | 类型不匹配/非法引用 → 拒收、零写 | 同上 | kind `equal`；数字 id | v2 constraint；仅 shadow | `SPEC-EQUAL-01`；A3 |
| `Sketch/fix` / `Sketch.Constraint.Fixed` | 1 个实体（线/圆/弧/点） | 固定实体；按 v1 既有语义 | 非法引用/已固定冲突 → 稳定错误、零写 | 同上 | kind `fixed`；数字 id | v2 constraint；仅 shadow | `SPEC-FIX-01`；A3 |
| `Sketch/tangent` / `Sketch.Constraint.Tangent` | 2 条曲线（线/圆/弧组合；首切片不含样条与曲线-平面相切） | 相切；相切弧工具延后 | 无公共切点/类型不支持/非法引用 → 拒收、零写 | 同上 | kind `tangent`；数字 id | v2 constraint；仅 shadow | `SPEC-TANGENT-01`；A3 |

**尺寸工具（1 行）**

| interfaceId / toolId | 首切片输入/字段 | 默认/分支（首切片） | 错误/fail-closed | 事务/undo | Track A 身份/读面 | v2 影子断言（test-only） | 验收/证据计划 |
|---|---|---|---|---|---|---|---|
| `Sketch/dimension` / `Sketch.Dimension`（统一）；既有 `Sketch.Dimension.Distance`/`.Radius`/`.Length` | 1–2 个实体/点 + 数值；统一工具按拾取推断 `distance`/`radius`/`diameter`/`length`/`angle`；**无独立 `.Diameter`/`.Angle` toolId** | 只做字面 nominal/驱动尺寸；angle 按 v1 DTO 弧度语义；不接表达式；从动尺寸不计入出口；单位 mm/rad | 非法目标/非正长度/非法角度/求解不可满足 → 稳定错误、零写 | 一次尺寸添加/编辑 = 既有 v1 工具事务/用户可见 undo；不新增第二事务 | `SketchConstraintDto`：`kind` ∈ distance/radius/diameter/angle/length、`value`、`driven?`、数字 id | v2 `SketchDimensionConstraint`/`Quantity`/5 子族；仅 shadow | `SPEC-DIM-01`；A4 |

**逐 interface 验收规则**：

1. 每个 interface 的 E0/E1/E2 证据必须独立登记；不得以“Sketch 家族完成”
   代替单个 interface 的证据。
2. 首切片只验收上表“首切片”列的行为；未列分支默认不在验收范围。
3. `Sketch/coincident` 在 NR-006/NR-008/NR-009 决议前只能按“单对显式选择+
   既有 v1 绑定”验收；不得写成全配对语义已实现。
4. `Sketch/rectangle` 只验收角点模式；中心/对齐/ALT 变体不计入 A2/A5。
5. 所有工具错误必须零写、无假成功；UI 失败提示按既有 v1 契约。
6. 证据执行按 §12：E2/E3 由 Q1/独立 runner 执行并签收，实现 Owner 不能自证。

---

## 3. 关联项目能力清单与复用决策

### 3.1 关联项目能力清单（AIRR 模板 §2）

| 项目/仓 | 相关能力 | 现有 API/工具/实现（只读事实） | 版本/路径 | 结论 |
|---|---|---|---|---|
| `itwinjs-core` | iModel/BIS、BriefcaseTxns、工具生命周期、视图/选择/Undo | 标准 `PrimitiveTool`/`ElementSetTool`、`BriefcaseTxns`、`EditTools`、`onCommitted`/`onModelGeometryChanged` | fork 工作树 | **复用**；不新增第二套事务/选择/undo |
| `luban-cad/packages/editor` | 标准编辑工具/命令、IPC、native 握手 | `EditTools.startCommand`、`basicManipulationIpc`/`solidModelingIpc` | workspace 包 | **复用**（本切片主写路径仍是 v1 FeatureOp，不走直改） |
| `luban-cad/packages/viewer` | 渲染/视图/工具注册/装饰件 | iTwin WebGL、装饰件显示、工具注册 | workspace 包 | **复用**；不持久化草图数据 |
| `luban-cad/packages/shared` | 草图 IR/DTO/严格 parser/region/solver-neutral/history/ports | `sketch-ir.ts`、`LubanFeatureRpcInterface.ts`、`history-*` | `interfaceVersion 1.92.0`（工作树；CCB-20261211-003 已批 default-off） | **复用**；首切片产品路径只消费 v1 DTO；v2 IR 仅 shadow；不新增字段 |
| `luban-cad/apps/web` | Part Studio UI、Sketch.* 工具、SketchDialog、读面 hook | `Sketch.*` toolId、`SketchDialog`、`useHistoryTreeRead`（default-off） | apps/web | **复用/扩展**；不新增第二工具族/第二棵树 |
| 私有 `modeling-server` | FeatureOp/EditTxn/CommandJournal/Naming/求解器集成/读面 | v1 产品草图路径；v2 `createSketchV2`/`applySketchEdit`/`getSketchDesign`/`getSketchV2Output` 等 default-off 路径 | 私有仓，仓外 | **复用** v1；v2 仅 shadow；不新增第二执行器/写 API；不把私有源码写入公共仓 |
| 私有 `webhook-agent` | 文档 baseline/webhook | 既有 webhook/checkpoint 管道 | 仓外 | **不适用** |
| `imodel-native` | 几何内核、SolverCore | 现有 native 几何；**SolverCore 尚不存在，SolverCore 2D 未接线；现有 v1 草图求解路径仍存在但不在本切片目标接口下**（P-03） | — | **新建（规划）**：2D SolverCore；需 ADR/X-006；不得用 mock 宣称 |
| `imodelhub-services` | 文档/changeset/checkpoint/storage/ACL | 官方 iTwin REST + 本地 Hub | 仓外 | **复用**；不改 REST DTO/权限语义 |
| 官方 clients/BisSchemas | BIS 元素、Briefcase、RPC 客户端 | 官方包/`link:` 源码 | 官方 | **复用**；不改生成物 |
| DanQing/参考项目 | 渲染/参考实现 | 未接入 | — | **不适用** |

### 3.2 复用决策矩阵（AIRR 模板 §3）

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建/新建理由 | 许可证 |
|---|---|---|---|---|---|
| 草图设计/编辑 DTO（Track A） | v1 `SketchDto`/`SketchEntityDto`/`SketchConstraintDto`/`SketchRegionDto` | 首切片 v1 读面所需形状齐全 | **复用** | 不新增第二套 DTO；v2 DTO 仅 shadow | MIT（shared） |
| 草图设计/编辑 DTO（v2 shadow） | `sketch-ir.ts` 的 `SketchDefinitionV2`/`SketchEntity`/`SketchConstraint`/`SketchEditOpV2` | 形状基本齐全；CCB 未签/部分已签 | **复用（test-only）** | 已有严格 parser/validator；不因 shadow 产品化 | MIT（shared） |
| 创建/编辑/删除 RPC（Track A） | v1 `insertSketch`/`updateSketch`/`deleteSketch` FeatureOp | v1 产品默认 | **复用** | 不新增第二写 API；避免绕过事务/审计 | MIT（shared 声明） |
| 创建/编辑/删除 RPC（v2 shadow） | `createSketchV2`/`applySketchEdit`/`deleteSketchV2` | default-off；1.89 无已登记 CCB 签署、1.90 CCB 未签 | **复用（test-only）** | 不新增第二写 API；不作为产品路径 | MIT（shared 声明） |
| 求解输入 | `SolverNeutralSketchIR`（`solver-neutral-sketch-ir-v1`） | 形状齐全，求解器未接线 | **复用 + 新建 SolverCore** | 上层只依赖 solver-neutral；SolverCore 是新 native 模块（X-006） | 自研/native；过渡后端见 §14 |
| 约束/尺寸目录 | `SKETCH_CONSTRAINT_CATALOG`（16 行）、`SKETCH_DIMENSION_SUBFAMILY_SPECS`（11 子族） | 首切片取子集 | **复用** | 不新建第二目录；NR-006/008/009 未决不改变目录形状 | MIT（shared） |
| Region/轮廓（Track A） | v1 `sketchRegionsFrom` 产出的 `SketchRegionDto`（area/outerEntityIds） | v1 读面可用性待 E2 | **复用** | 不新建第二套 region 算法；不宣称 v2 身份 | MIT（shared/backend） |
| Region/轮廓（v2 shadow） | `classifySketchProfileChains`/`assembleSketchProfileChains`/`classifySketchProfileNesting`/`computeSketchRegionSignature` | 纯函数已存在；未产品启用 | **复用（test-only）** | 不新建第二套 region 算法；`RegionId` 仅 shadow | MIT（shared） |
| 历史/端口（v2 shadow） | `history-sketch-owner-v192`、`history-ports`、`history-tree-read` | 1.92 V2 default-off；CCB-003 已批 default-off | **复用（可选 shadow）** | 不建第二棵树；1.92 不新增 RPC | MIT（shared） |
| 事务/undo | `EditTxn`、`BriefcaseTxns`、CommandJournal | 既有 | **复用** | 一次用户动作一个 undo；不建第二套 undo | iTwin/自有 |
| UI 工具 | `Sketch.*` toolId、`SketchDialog` | 既有 default-off/产品混合 | **复用/扩展** | 不新增第二工具族；不绕过工具生命周期 | MIT |
| 2D 求解 | 规划中的 `SketchSolver.h`（X-006/NS-001/002/003/004/007） | 不存在 | **新建（native）** | 统一 SolverCore；过渡后端 adapter；须 ADR | 见 §14 |
| AI 工具（首切片不启用） | MCP/Harness + 现有 toolId/FeatureOp | X-007 manifest 未冻结 | **复用管道，schema TBD** | 不新增第二建模 API；后续 HITL；见 §13 | 见 §14 |

**规则遵守**：优先复用；新建仅限“SolverCore 2D 原生模块”这一明确缺口；
参考实现（Onshape/开源求解器）作为规格/对照，不作为粘贴素材。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 复用 `Sketch.*` 工具与 `SketchDialog`；不新增第二棵树/store；Track A 只走 v1 | 无 | 无 | E0/E3 工具 e2e；gate off 回归 | 不发布 |
| shared | 拟不新增字段/错误码/版本；如新增，additive + CCB + 版本 bump | 无 | 无 | E0 契约/冻结校验 | 不发布 |
| viewer | 复用渲染/装饰件；不改导出 | 无 | 无 | 构建/显示回归 | 不发布 |
| editor | 复用标准工具/IPC；本切片主路径不是直改 | 无 | 无 | 构建顺序/API surface | 不发布 |
| itwinjs-core | 预期无改动；如改须登记 `ITWINJS_CORE_MODIFICATIONS` | 无 | 无 | 对应包构建 | 不发布 |
| imodel-native | **新建 SolverCore 2D 接口**（规划）；不改现有生成物 | 无 | `ConstraintSolver.h`/`SketchSolver.h`；版本握手/能力门（规划） | native 单测/conformance；交付配对 | 不发布 |
| modeling-server | 复用 v1 草图路径；v2 default-off 仅 shadow；新增 SolverCore 适配（规划） | 无新增迁移；沿用私有 additive schema 1.0.6/1.0.7 边界 | native adapter | E1/E2 契约/真栈 | 不发布 |
| webhook-agent | 不适用 | 无 | 无 | — | — |
| Hub | 复用 changeset/checkpoint/storage；不改 DTO/ACL | 无 | 无 | 既有 Hub 测试 | 不发布 |
| DanQing | 不适用 | 无 | 无 | — | — |

- **版本兼容矩阵**：本 AIRR 不改变 `LubanFeatureRpcInterface.interfaceVersion`
  （工作树 `1.92.0`）；不改变包 semver `1.0.0`；不新增 RPC 方法；不改变
  1.91/1.92 兼容语义（1.91 客户端不得收 V2；旧文档 fail-closed）。
- **配对 PR**：无。若后续需要 shared 变更，必须按 shared → backend → web
  同批次配对，并先过 CCB/ARB。
- **发布顺序**：本切片不发布；任何发布须另立 release 决策（X-008/X-009），
  不在本文授权范围。

---

## 5. 参数、DTO 与数据事实源

### 5.1 事实源层级（拟议，沿用 LATEST 架构）

| 层 | 内容 | 事实性 |
|---|---|---|
| BIS/iModel | 文档、元素身份、changeset、版本、ACL、checkpoint | 文档/版本/权限事实 |
| 设计 params | Track A：v1 草图 `params`；Track B/v2 影子：`SketchDefinitionV2`（entities/vertices/constraints/plane/unitSystem） | **设计事实源** |
| 持久投影/身份 | Track A：v1 数字局部 id 仅读面；Track B/v2：`sketchId`、entityId、vertexId、constraintId、`RegionId`、history row/ports pin | Track B/v2 持久身份/顺序/状态/引用；Track A 不宣称 |
| 派生 | 求解坐标、v1 solve 状态、`SketchOutput`、region signature、tessellation/cache | 可重建派生；不得反写设计 |

**红线**：同一语义不得双持久化；不得把 solved coordinates 写回
`SketchDefinition`；不得写第二份 native geometry stream；`params` 是设计事实，
`SketchOutput`/v1 regions 是派生输出。

### 5.2 设计 DTO（首切片拟用）

| DTO/字段 | 用途 | 首切片说明 |
|---|---|---|
| v1 `SketchDto`/`SketchEntityDto`/`SketchConstraintDto`/`SketchRegionDto` | Track A 产品设计/读面 | **首切片产品路径**；实体/约束 id 为数字；`regionId?`/`signature?` 为 v1.88 optional additive，首切片不作为身份断言 |
| `SketchDefinitionV2` | v2 设计定义（shadow/Track B） | `paramsVersion: 2`；`sketchId` canonical `lbid_`；`plane` 为 `SketchPlaneRefV2`；仅 shadow/test |
| `SketchEntityV2`（`SketchEntity` + `nominal`） | v2 实体（shadow） | kinds：`line`/`rectangle`/`circle`/`arc`；`point` 为顶点结构；支持 construction；仅 shadow |
| `SketchVertex`/`SketchVertexV2` | v2 顶点身份（shadow） | 位置是派生；顶点身份持久；共享顶点按 owner/role 约束；仅 shadow |
| `SketchConstraint` | v2 约束（shadow） | 6 类必需（coincident/horizontal/vertical/equal/fix/tangent）；绑定为创建时事实；仅 shadow |
| `SketchDimensionConstraint` | v2 尺寸（shadow） | 4 工具语义 / 5 子族（horizontal/vertical/radius/diameter/angle）；`Quantity` mm/rad；表达式暂缺省；v1 kind 与 v2 子族严格映射待 C-004/CCB；仅 shadow |
| `SketchExternalRef`/`V2` | 外部引用 | **首切片不使用**；不得写入占位 |
| `SketchOrigin` | 来源特征/op | `featureInstanceId` + `createdByOpId?`；Track A 不新增 |
| `SketchMigrationInfo` | 迁移证据 | 首切片不使用；无迁移/回填 |

> **Track A 注记**：产品面使用 legacy `SketchDto`/`SketchEntityDto`/
> `SketchConstraintDto` 与 legacy `params`；本表 v2 `SketchDefinitionV2` 是
> 影子/目标契约，不是产品轨的替代。v1 DTO/params 不在本 AIRR 变更范围。

### 5.3 编辑请求/结果 DTO（复用，不新增）

以下为 v2 shadow/Track B 契约形状；**Track A 产品路径不使用**：

- `SketchEditRequestV2`：`sketchId` + `baseRevision` + `baseDesignHash` +
  `baseJournalSeq` + 有序 `ops`；三 pin 全部必填；任一不匹配
  `sketch/base-stale` 零写。
- `SketchEditOpV2`：`createEntity`、`mergeVertices`、`transferVertexLineage`、
  `updateEntity`、`deleteEntity`、`createConstraint`、
  `updateConstraintDimension`、`deleteConstraint`；关系 op
  （`createRelation` 等）为 default-off 后续，**不在首切片**。
- `SketchEditResultV2`：成功带 `sketchRevision`/`designHash`/`journalSeq`/
  `idMap`；失败带稳定 `code`/`opIndex`/`opId`/`path`，不携带部分成功。
- `CreateSketchV2RequestV1`：`plane`（完整有限正交右手 frame）、可选
  `name`/`workspaceId`/`workspaceKind`/`idempotencyKey`/`seed`；
  `CreateSketchV2ResultV1` 成功带 `sketchElementId`/`sketchId`/
  `sketchRevision`/`designHash`/`journalSeq`/`solve`。
- `DeleteSketchV2RequestV1`：canonical `sketchId` + revision/designHash pin +
  `idempotencyKey`；删除前做 feature 引用守卫；一次删除 = 一个 undo。

> 上述 DTO 在工作树中存在，属于 default-off/契约层事实；**不是本切片已实现
> 的证据**。1.89 无已登记 CCB 签署、1.90 CCB 未签；1.92 由 CCB-20261211-003
> 批准 default-off。
> 首切片不得改变其字段/错误码；如需变更，先 CCB/ADR。

### 5.4 Solver-neutral IR 与求解结果

- `SOLVER_NEUTRAL_SKETCH_IR_VERSION = "solver-neutral-sketch-ir-v1"`。
- 输入含：`sketchRevision`、`designHash`、`paramsVersion`、`plane`、
  `unitSystem`、`seed`、`tolerances`（solver length/angle）、`iterationBudget`、
  `deadlineMs?`、entities、constraints、`draggedSet`、`initialParams?`、
  `motionPolicy?`、审计用 `modelingToleranceDigest?`。
- 输出 `SketchSolveResult`：4 态（`solved`/`underConstrained`/`overConstrained`/
  `failed`）、`ok` 仅 `solved`、`dof`、`residualMax`、`iterations`、
  `solverId`/`solverVersion`、solver tolerance、`diagnostics`、
  `failedConstraintIds`、`redundantConstraintIds`、`conflictRank`、
  `solvedHash`、`validity`、`solved`（派生几何）。
- 规则：`failed`/`over` 不产生输出；`underConstrained` 输出默认
  `outputEligible=false`，下游默认不可消费；`solved` 才可默认输出。
- **Track A 映射**：v1 `SketchSolveStateDto` 状态为 `ok`/`underconstrained`/
  `conflicting`/`failed`；首切片按 v1 可观察字段验收，不把 v2 4 态写成 v1
  语义；v2 4 态仅 shadow。

### 5.5 区域/输出 DTO

- **Track A**：v1 `SketchDto.regions?: SketchRegionDto[]`；`area`（面积降序，
  仅诊断/排序，不是身份）、`outerEntityIds`、`holeEntityIds?`、
  `outerBoundary?`/`holeBoundaries?`；`regionId?`/`signature?`/`sketchRevision?`/
  `paramsVersion?` 为 optional additive，**首切片不作为身份断言**。
- **v2 shadow/Track B**：`SketchOutput`（scope/ sketchId/ sketchRevision/
  designHash/ entities/ vertices/ curves/ regions/ wires/ diagnostics/
  validity）；`SketchOutputRegion`（`regionId` 身份、`signature` matcher、
  loops、area 仅诊断）。闭合规则：持久顶点身份 `startVertexId === endVertexId`；
  construction 排除；region 按 signature 排序，不按面积/索引。
- 首切片 region：单外环必需；单孔洞作为边界；共享边/多外环/自交处理后续
  （算法与端口 TBD）。**不验收 Extrude 消费**（见 §7.2）。

### 5.6 schema/params 变化与迁移

- 首切片**拟不新增 schema/params 字段**；如实现中发现缺口，必须先走 ADR/CCB，
  再按 shared additive + 私有 schema additive 处理。
- 不迁移 v1 旧草图、不回填、不映射 `stableId`；旧文档保持 fail-closed。
- 私有 1.0.6/1.0.7 projection 的默认 off、无回填、无迁移事实沿用 LATEST 架构；
  本文不改变其状态。
- 旧数据 fixture：首切片必须复用旧库 fixture 做 fail-closed/兼容回归；该回归
  进入 E2 证据表（见 §12），新 fixture 另行登记。

---

## 6. ACIS 内核边界

1. **草图本身不直接走 ACIS**：2D 求解与区域/轮廓提取是 solver-neutral +
   shared 纯几何/拓扑分类，不走 `SolidKernel.h`。
2. **几何消费走内核**：后续特征（extrude/revolve/sweep/loft 等）消费草图
   region 时，几何由 native 内核经 `SolidKernel.h`/PSBRep 生成；草图只提供
   设计事实与 `RegionId`/`OutputRef` 引用。**该消费不在本 AIRR 验收范围**，
   归 Extrude/后续特征 AIRR。
3. **许可边界不变**：ACIS 仅 Modeler + Polyhedra；STEP/IGES/Healing/
   Thicken 等未授权能力不得接线；blocked-license 必须在 native/服务入口
   fail-closed。
4. **外部引用（后续）**：`INTERSECTED` 等需要精确面×平面切片，依赖内核；
   `SILHOUETTED` 为设计缺口；本文不实现、不宣称。
5. **单一几何路径**：不得为草图 region 另建第二套几何/曲面库；不得把
   native geometry stream 作为草图事实源；不得在公共仓写 native 构建证据。

---

## 7. SolverCore 2D（X-006 / NS-001/002/003/004/007）

### 7.1 归属与边界（来自 P-01/P-03/重规划 §3.11）

- 2D/3D 约束求解计算在 **imodel-native 的 SolverCore 模块**，按 BRepCore
  模式提供公共接口；shared 持有 solver-neutral IR；backend 只做域集成/事务/
  诊断呈现。
- 统一接口：`ConstraintSolver.h` + 2D `SketchSolver.h`（3D `MateSolver.h`
  不在本切片）。
- SolverCore **只做计算**：不拥有草图/装配文档、身份、undo、BOM、occurrence；
  不决定业务策略。
- 当前状态：**SolverCore 尚不存在，SolverCore 2D 未接线；现有 v1 草图求解
  路径仍存在，但不在本切片目标接口下**（P-03 §7）。首切片依赖 X-006 v0/G1，
  本文不得宣称可调用。

### 7.2 NS 覆盖（WBS 唯一语义）与 B-142/B-142a 边界

> **NS-001..012 以 WBS 附录 B 为准**：NS-001 接口、NS-002 协议/版本/gate/
> 握手、NS-003 2D SolveSpace/libslvs、NS-004 2D PlaneGCS、NS-005 3D
> OndselSolver、NS-006 3D Ansatz、NS-007 2D 语料/benchmark、NS-008 3D
> 语料/benchmark、NS-009 交付、NS-010/011 自研 2D/3D、NS-012 差分。
>
> **B-142/B-142a 分工按 P-15**：B-142 = 约束/尺寸/DOF 诊断；B-142a =
> 区域/轮廓求值与端口。首切片把 B-142a 的**区域求值/端口形状**纳入验收，
> 但**不包含任何特征消费**。

| 任务 | 内容 | 本切片关系 | 验收（拟议） |
|---|---|---|---|
| **NS-001** | SolverCore 接口架构（`ConstraintSolver`/`SketchSolver`/`MateSolver`） | 必需（规划） | 头文件契约、版本/capability 握手、未知能力 fail-closed |
| **NS-002** | Solver op 协议/版本/gate/握手 | 必需（规划） | append-only/typed/op 版本；fail-closed 握手 |
| **NS-003** | 2D 后端 SolveSpace/libslvs | 候选（与 NS-004 二选一或差分） | adapter 层单测；不泄漏后端类型 |
| **NS-004** | 2D 后端 PlaneGCS | 候选（同上） | adapter 层单测；不泄漏后端类型 |
| **NS-007** | 2D 语料/benchmark/conformance | 必需 | 6 必需约束 + 尺寸/DOF/冗余/冲突/退化/确定性/性能 |
| **B-142** | 后端约束/尺寸、DOF 诊断 | 首切片 | 6 必需约束 + 4 可选扩展（可选不计出口）；length/radius/diameter/angle 尺寸；**不含区域身份/特征消费** |
| **B-142a** | 区域/轮廓求值与端口 | 首切片（单外环/矩形或圆） | **区域/轮廓可生成、可读、失败 fail-closed**；单外环；开轮廓/非法区域不产生可用 region；**不验收 Extrude 消费** |

**B-142a 相对 `vertical-slice-1-plan` S1 的增量披露（M-01/B-04）**：

- 计划 `vertical-slice-1-plan` 的 §4 S1 输入/工作项只列 B-140..B-142；
  B-142a 来自 P-05/P-15 的子任务拆分，未出现在计划文本中。
- 本 AIRR 把 **B-142a 区域求值/端口形状**纳入 S1 验收（仅单外环矩形/圆，
  不包含特征消费），作为对计划 S1 的**显式增量**；这不改变计划的 Proposed
  状态，也不代替计划 Owner 更新计划文本。计划文本同步列为文档治理待办。
- 计划 S1 出口“至少一个闭合矩形/圆 region 可被下游消费”按以下口径解释：
  region/端口形状可为未来下游提供引用输入；**S1 验收不做消费**；Extrude
  消费在 S2 由 Extrude AIRR 验收。

### 7.3 确定性与失败语义

- 固定 seed/顺序/容差；跨平台一致；可回归。
- `underConstrained` 是合法数学结果，但默认下游不可消费；`overConstrained`
  用冲突诊断/`conflictRank` 表达，不返回“conflict”状态；`failed` 不产生输出。
- 求解器不可用/不支持/超时/取消必须 fail-closed，不得返回 last-healthy
  或伪输出。
- backend 调用 native 必须带版本/能力握手；native 交付与 op count 配对
  （X-002/X-008）；不得用 mock 证明 native 能力。

### 7.4 许可姿态（与本切片相关）

- 过渡 2D 后端：SolveSpace/libslvs（GPL）仅纯云 SaaS 姿态；PlaneGCS（LGPL）
  候选；按 D10 短期不做 GPL/LGPL 商业授权门，但**发布/on-prem 前必须
  重新评估**；不对外分发含 GPL 的产物。
- 自研 2D 求解器为长期替换目标；在同一 SolverCore 接口下替换。
- 本文不做许可结论；Legal/CCB/ARB 另行处理（见 §14 与 AP-09）。

---

## 8. 身份、历史与 ports

### 8.1 身份（Track A 与 v2 shadow/Track B 分层）

| 身份 | Track A 首切片（产品路径） | v2 影子/测试栈（test-only） | 规则 |
|---|---|---|---|
| `sketchId`（Track A） | v1 `SketchDto.id` 字符串，按其读面使用 | — | 不宣称 canonical `lbid_` 或跨写稳定身份 |
| v1 entity/constraint id | 数字局部 id；同一 `getSketch` 读面内引用自洽 | — | 不作为持久 opaque 身份/排序依据 |
| `SketchEntityId`/`SketchVertexId`/`SketchConstraintId`（v2） | **不宣称** | 文档作用域 opaque `StableId`；服务端 Naming 在事务内分配；读时零合成 | 仅 shadow/Track B；不作为首切片产品身份 |
| `RegionId` / `RegionRefV2`（v2） | **不宣称** | `(scope, sketchId, regionId)` ID-first；signature 仅 matcher；禁止 area/index/centroid/bbox/loop 顺序作身份 | 仅 shadow/Track B |
| `rowId`（1.92） | **不宣称** | 文档作用域不透明；不得由 `historyPosition`/`treeIndex`/`FeatureTreeEntry.id` 派生 | 可选 shadow；不接产品树 |
| `OutputRef` | **不宣称** | 后续特征消费身份；不含 revision；`featureId` 不回退 `id`/`stableId`；`portId` 不由位置派生 | Track B/后续特征 |
| `TopologyRef` | **不宣称** | native 持久拓扑 id；缺省 Unique，多命中 fail-closed | 后续特征/直改 |

规则：**v2 身份在写入时分配并持久化，读时零合成**；缺身份/歧义/lineage 不唯一
一律 fail-closed。该规则描述 v2 目标契约，不代表 Track A 已具备该身份。

### 8.2 历史行与 owner（1.92，default-off）

- 1.92 canonical sketch 行以 `sketchId` 为 owner，仅 `rowKind='sketch'`；
  `featureInstanceId`/`sketchId` 恰一，不得同时出现。
- `HistoryRow` 是唯一树事实；9 类 row kind、5 态；状态优先级
  `rollback-clipped > suppressed > faulted > pending > active`。
- 有 outputs 的行必须有且仅有一个匹配 owner；sketch 端口（1.92）owner kind
  `sketchId`、kind `region/curve/wire/point`、cardinality `{0,null}`、无 `main`；
  端口 id 不得由数组位置/序号派生。
- legacy 草图不带 canonical owner，永不升格 canonical；mixed 文档保留显式
  legacy 行 + 诊断，不静默丢弃。
- **首切片边界**：1.92 历史行/ports 为 default-off shadow；CCB-20261211-003
  只批准 default-off 契约面，不构成产品树/产品读面启用。

### 8.3 ports 与区域引用（v2 shadow/Track B）

- `HistoryPortV1`/`HistoryPortV192` 与 `row.outputs[]` 1:1；单输出恰一个
  `main`；多输出显式端口、零或一个 `main`。
- sketch 输出端口以 region/curve/wire/point 暴露；`RegionRefV2` 使用
  `regionId` 命中后 signature 匹配；禁止静默 retarget/吸收/丢弃/自动 re-pin。
- `getSketchV2Output` 只读已持久化输出；不生成/重建/写 cache；读面必须与
  design head（revision/designHash/scope）严格一致，否则 fail-closed。
- **首切片不验收上述 v2 端口/引用**；它们只作 shadow/Track B 设计依据。

### 8.4 版本域隔离

- `sketchRevision`：每草图单调 revision；`designHash`：设计头 pin；
  `journalSeq`：CommandJournal 高水位；`OutputRevision`/`SketchOutputRevision`：
  输出 revision；`interfaceVersion`：RPC 契约版本。
- 禁止互相代理/伪造；不得用 `journalSeq` 当历史 revision、不得用
  `OutputRevision` 当身份、不得伪造 `revision:0` 的 canonical base。
- Track A 不宣称上述 v2 revision 域已产品可用；v1 草图读面不要求这些字段。

---

## 9. 事务与 undo

### 9.0 首切片事务/undo 决策（回答评审 B-03；批准前置 AP-03）

**结论（拟议，Track A）**：

1. 首切片产品写路径是 v1 草图 FeatureOp。**“创建草图 + 得到区域”不是一个
   两事务的产品流程**：创建草图（实体/约束/尺寸参数）在 v1 `insertSketch`
   的单个 `EditTxn` 内提交；区域/轮廓是求解后的派生读面，不是独立的产品
   写事务。一次创建按 v1 既有语义 = 一个用户可见 undo；验收观察 v1 undo 的
   可观察效果（拟议预期：恢复创建前状态；以真栈为准，若不同则 red test，
   见 A1）。
2. **该“一次 undo”断言只适用于 Track A v1 FeatureOp**，不得推广为 v2
   design+output 的语义。
3. v2 影子路径 `createSketchV2` 的既有语义是：设计提交一个内部 `EditTxn`；
   设计提交后按既有 WithOutput 语义尝试生成 output（独立内部事务；output
   失败不回滚已提交设计，也不把创建变成失败）。同时
   `SKETCH_V2_OUTPUT_UNDO_GROUP=off`。
4. 因此，在该开关为 off 时：
   - 首切片验收**不得断言**“一次 undo 同时删除整张草图设计与其 output”；
   - v2 影子只允许记录“设计 undo + output 清理/失效”的可观察行为与
     **文档化限制**，不得把该行为计入首切片产品出口；
   - 若未来 Track B 要将 v2 作为产品路径，Owner/ARB 必须决定 design+output
     是否同一用户可见 undo group、output 失败如何判定、undo/redo 后
     output/region 的清理或失效规则；该决定是 **AP-03（Owner/ARB）**，
     未决前不得产品化。
5. **Track A 的 A1/A6 只验收 v1 可观察 undo/redo/保存/重开/冷重建行为**；
   若真栈观察与拟议不同，登记 red test，不得改写成“已通过”。

### 9.1 Track A 产品事务与 undo

1. **创建**：v1 `insertSketch` FeatureOp 在单个 `EditTxn` 内创建草图元素与
   v1 `params`；区域由求解/读面派生。一次创建 = 一个用户可见 undo；失败/
   取消零写。验收观察 `getSketch` 在 undo 前后的可观察状态，并按 A1 的
   red/green 规则记录（不预写“已通过”）。
2. **编辑/提交**：v1 `updateSketch` FeatureOp；一次调用 = 一个 `EditTxn`/
   undo group；失败/取消零写；不新增第二个草图写 API，不绕过 v1 FeatureOp。
3. **删除**：v1 `deleteSketch` 既有行为；首切片只回归，不新增删除验收
   （见 A9 说明）。`deleteSketchV2` 不在 Track A 产品路径。
4. **保存/重开/冷重建**：按 v1 既有流程；失败 fail-closed；不得用
   last-healthy 当 current output；验收按 v1 可观察字段（见 A6）。
5. **不做**：不在 Track A 引入 v2 base pin/idempotency 的用户语义；这些只
   属于 v2 shadow/Track B。

### 9.2 v2 影子路径语义（test-only，非首切片出口）

1. `createSketchV2`：单一 `EditTxn` 创建设计；设计提交后按既有 WithOutput
   语义尝试生成 output（独立内部事务；output 失败不回滚设计、不把创建变
   失败）。
2. `applySketchEdit`：一次调用 = 一个 `EditTxn`/undo group；有序 ops 全有或
   全无；首个 op 失败整批零写并返回 `opIndex`/`opId`。
3. `deleteSketchV2`：引用守卫 → 单一 `EditTxn`（清 drive/投影边、solved
   cache、身份 tombstone、元素级联、CommandJournal 删除事件、一次 save）；
   一次删除 = 一次标准 undo；失败零部分成功。**仅 shadow 清理 helper**。
4. `SKETCH_V2_OUTPUT_UNDO_GROUP=off`：保持默认；方向是与
   `SKETCH_V2_OUTPUT_MODE=enforce` 产品启用同批默认 on，不独立翻转。
5. 以上语义只用于 shadow 测试与 Track B 设计输入；1.89 无已登记 CCB 签署、
   1.90 CCB 未签，不得作为首切片开工/验收依据。

### 9.3 失败零写、base pin 与幂等（v2 shadow）

- `baseRevision`/`baseDesignHash`/`baseJournalSeq` 全部必填；stale/冷 base
  在执行前拒绝、零写；旧 base 在 undo 后不得复活。
- 同 key + 同 payload 返回原 receipt（零写）；同 key 不同 payload
  `sketch/idempotency-conflict`；receipt 与文档矛盾
  `sketch/idempotency-corrupt`；绝不二次执行/二次删除。
- 失败/取消/校验拒绝不得返回“成功 + 旧几何”或静默 no-op。
- **首切片边界**：上述只作 shadow 断言；Track A v1 验收按 §9.1/A7。

### 9.4 统一 undo 权威

- 一次用户动作/一个 accept/cancel 恰好一个用户可见 undo；preview/内部迁移/
  rebuild 不进用户 undo；不建第二套 undo 权威。
- Track A 与 v2 shadow 都不得绕过 `EditTxn`/`BriefcaseTxns`/CommandJournal；
  v2 output 的独立内部事务不改变“用户可见 undo 计数”原则，但其与设计的
  分组语义尚未产品化（AP-03）。

---

## 10. 权限、审计与数据安全

- **写权限**：所有草图写入（v1 产品路径与 v2 shadow）要求认证上下文、写
  租约、ACL、文档版本门、格式门与 CommandJournal authority；缺一即稳定拒收
  （错误码按各路径既有词表；v2 例：`sketch/not-authorized`、
  `sketch/lease-required` 等）。Track A 不新增错误码。
- **actor**：服务端从认证上下文派生 actor；客户端不得决定授权/组/归因；
  不用服务账号直通用户路径。
- **审计**：每次写追加 CommandJournal 事件；receipt 可追溯；失败/取消零写；
  不伪造 `revision`/`journalSeq`/base。
- **读路径**：`getSketch`/`listSketches`、`getSketchDesign`/
  `getSketchV2Output`/`getHistoryTree` 零写、零 rebuild、零 ID 分配、零 cache
  持久写、不 `ensureWarm`。首切片产品读路径按 v1。
- **限流**：沿用 modeling-server 既有 RPC 限流/并发控制；首切片不新增
  绕过限流的入口，也不以重试绕过限流。
- **密钥/日志**：不在客户端/日志/公共仓写入密钥、私有路径、native 构建
  证据或客户数据；错误日志只保留稳定码/关联 id/脱敏上下文。
- **边界**：公共仓不写私有源码/路径/密钥/native 构建证据/客户数据；
  Hub 是 PDP，MS/worker/storage 每个入口是 PEP。
- **AI**：Agent 与人工同权，走同一 session/ACL/写租约/事务/审计；不允许
  绕过 HITL 或伪造 receipt（AI 写操作不在首切片，见 §13）。

---

## 11. 性能与渲染

- **渲染路径**：iTwin WebGL 是唯一交互渲染底座；草图曲线/尺寸只做装饰件
  显示投影，不参与拾取/数据事实，不持久化。
- **不新增渲染管线**：不写自定义 shader/第二套材质管线/DanQing 接入；
  离线渲染不在本期。
- **性能预算（拟议；不得伪造数字）**：

  | 项 | 首切片最小语料/方法 | 数值门槛/owner |
  |---|---|---|
  | 创建/打开草图 | 小语料：20 实体/30 约束；矩形+圆；测量 create→getSketch 可见时间（隔离栈，冷/热各一次） | 数值 TBD；由 P-16/NS-007 与 CCB 定（AP-11） |
  | 求解 | 小语料 20/30、中语料 100/200；记录 iterations/时间/内存/DOF/残差；固定 seed | 数值 TBD；NS-007 |
  | hover/pick | 小语料矩形+圆；装饰件与选择延迟测量 | 数值 TBD；P-16 |
  | region 提取 | 矩形/圆外环边界 ≤200 点（小）、≤2000 点（中）；记录耗时/内存 | 数值 TBD；NS-007/P-16 |
  | 大草图规模 | 100 实体/200 约束；失败/退化场景（开轮廓、过约束） | 数值 TBD；NS-007 |

- **出口边界**：性能**不作为首切片出口的硬门**，但必须在 AIRR 批准前由
  Owner/CCB 明确接受“数值门槛延后”并登记（AP-11）；不得把 TBD 写成已达标。
- **规模测试**：至少覆盖“中等实体数 + 基础约束/尺寸”与“失败/退化”场景；
  具体门槛由 P-16/性能计划与 CCB 决定。

---

## 12. 测试与证据（E0–E3，真栈）

> 依据 P-12：E0 单元、E1 契约/组件、E2 真栈隔离、E3 端到端；E4 工业/发布
> 本期不要求。**本文不运行任何测试，不提供通过计数。**
>
> **P-12 强制规则**：E2/E3 由 **Q1 或独立 runner** 在隔离栈执行；独立 runner
> 不得是实现该能力的 Owner；QA（Q1）签收；实现 Owner **不能自证** E2/E3。
> E1 StandaloneDb 不是真栈；jsdom/mock 也不是 E2/E3。

| 层 | 首切片必须覆盖 | 说明 |
|---|---|---|
| **E0 单元** | shared 严格 parser/validator（v2 shadow）；`SketchDefinitionV2`；实体/顶点/约束/尺寸；region signature/nesting（shadow）；solver-neutral IR；version gate；幂等/错误码（shadow） | 纯函数/契约；非法输入 fail-closed；Track A v1 逻辑按既有单测回归 |
| **E1 契约/组件** | v1 草图 FeatureOp 契约/StandaloneDb 创建/编辑/undo/重开；v2 `createSketchV2`/`applySketchEdit`/`getSketchDesign`/`getSketchV2Output` 契约（shadow）；native SolverCore 单测/conformance（规划） | 不得用 jsdom 替代真栈；1.89 无已登记 CCB 签署、1.90 CCB 未签的 v2 契约只作 shadow，不作首切片出口 |
| **E2 真栈隔离** | Track A：打开文档 → v1 创建草图 → 绘制 line/rectangle/circle/arc → 6 类必需约束 + length/radius/diameter/angle 尺寸 → 求解 → `getSketch` regions（矩形或圆）→ undo/redo → 保存/重开 → 冷重建；gate on/off；ACL/lease/非法输入等 v1 可观察负例；**旧库 fixture fail-closed/兼容回归** | 独立 compose project/端口/数据卷；workers=1；不共享 briefcase；旧 fixture 为本表必选证据；v2 base-stale/幂等冲突只在 shadow 测试 |
| **E3 端到端** | `Sketch.*` 工具 UI e2e；`SketchDialog` 创建；选择/约束/尺寸/区域；一次 undo；错误提示 | 真实 UI 流程；不得只跑单测。E3 全链在 S4 统一验收（vertical-slice-1-plan S4）；本 AIRR 不单独宣称 E3 已完成。AI/MCP/Harness 与 HITL 不在首切片，另立 AIRR 时补 |
| **E4 工业/发布** | 不要求；不得宣称 | 无 release |

**证据记录 schema（引用 P-12 §2.2，每条 E2/E3 必填）**：

`evidenceId`、`level`（E2/E3）、`taskId`/`capabilityId`、`repo`/`package`、
`commitSha`（dirty=false；dirty 不得作 supported 证据）、`bundleHash`（含适用
freeze hash）、`nativeAddonDigest`（native 相关必填：addon SHA-256 +
interfaceVersion/opCount）、`composeProject`、`ports`、`volumes`/`seed`、
`artifactMode`（editor/backend/native 变更时）、`command`/`testIds`、
`redTestIds`（无则显式 `none`）、`logs`/`screenshots`/`trace`（公共仓只写
类别/相对路径）、`runner`/`signer`、`timestamp`/`result`
（`PASS`/`FAIL`/`BLOCKED`）、`environment`。字段含义以 P-12 §2.2 为准。

**证据 ID 计划（未执行，不得引用为证据）**：

| 验收 | 计划 evidenceId 前缀 | 执行/签收 | 备注 |
|---|---|---|---|
| A1 | `E2-SKETCH-S1-A1` | Q1/独立 runner + QA 签收 | Track A v1 创建/undo/零写 |
| A2 | `E2-SKETCH-S1-A2` | 同上 | v1 实体绘制/读面 |
| A3 | `E2-SKETCH-S1-A3` | 同上 | 6 约束/求解状态/诊断 |
| A4 | `E2-SKETCH-S1-A4` | 同上 | 尺寸 4 工具语义/5 子族 |
| A5 | `E2-SKETCH-S1-A5` | 同上 | v1 regions/面积/outerEntityIds；失败不产生 region |
| A6 | `E2-SKETCH-S1-A6`、`E3-SKETCH-S1-A6` | 同上 | undo/redo/save/reopen/cold rebuild；E3 在 S4 |
| A7 | `E2-SKETCH-S1-A7` | 同上 | 失败零写/稳定错误 |
| 逐 interface | `E2-SKETCH-SPEC-<ID>` | 同上 | 12 个 Tool Spec 行各自登记 |

> 上表只是**计划**：`evidenceId` 最终由 Q1 在证据登记时按 P-12 分配；不得把
> 计划 ID 当作已执行证据或 PASS 结论。

**补充要求**：

- **真栈证据是必要证据**：触及 iModel/RPC/native/schema/工具事务的改动不得用
  jsdom-only 宣称完成。
- **负路径**：stale base、非法 ID、未知 kind、solver 不可用、无写租约、
  越权、重复 opId、非 canonical ID、region 不闭合、over-constrained、
  退化/奇异、失败零写；Track A 只断言 v1 可观察负路径，v2 负路径仅 shadow。
- **证据等级**：每个任务登记 owner/验收/证据/状态；红测试显式登记，不静默
  跳过；不得把现有 default-off 测试当作本切片产品可用证据。
- **旧数据 fixture**：E2 必须包含旧库 fixture 的 fail-closed/兼容回归；不得
  只在 §5.6 声明。
- **Onshape 对照**：registry 验收语义只是规格；live 对照在合规环境进行；
  未测不得写“已对齐”。
- **registry 状态推进**：`paramsVersion` 从 0 前进必须有实现 + 真栈证据 +
  CCB/ARB；本文不推进任何 registry 行。
- **已知门（只读事实）**：`SKETCH_B1_IMPLEMENTATION_GATES` 当前标记
  `x05: blocked`、`x11: blocked`、`s4At12: notRunnable`、`nr008/nr009/nr010:
  pending`、`conic/conicRho: pending`、`a8/a10: blocked`。首切片必须避开这些
  依赖，或将其作为显式阻塞登记（见 AP-06/AP-08）。
- **禁止自证**：实现 Owner 不得签署自己的 E2/E3；签收状态只有
  `PASS`/`FAIL`/`BLOCKED`；不得写“基本通过”。

---

## 13. AI tool / HITL

**首切片边界（按 D-VS1-13 的提议默认，不是已决结论）**：首切片**不包含
AI/MCP/Harness 写工具**，不启用 Harness，不做 AI 预览/确认；AI 写操作不属于
本切片验收。若 Owner 要求一个“最小工具”，仅允许既有只读树的只读包装（可选，
不计入验收、不写、不触发 HITL、不改变默认）。

后续 AI 接入必须满足：

- **同一管道**：MCP/Harness 只能复用现有 `toolId`/FeatureOp/`applySketchEdit`
  事务/审计边界；禁止第二套建模 API；禁止直接写 BIS/params。
- **工具 schema**：目标由 manifest 生成 MCP tool schema（X-007），当前
  manifest 21 entries、frozen 0/21、`paramVersion=0`；AI schema 为
  **TBD/后续**，不宣称已冻结。
- **HITL**：破坏性操作（删除实体/约束/草图、批量编辑、区域消费特征创建）
  必须预览→确认→提交 + 审计；不可逆操作不得静默执行；需另立 AIRR。
- **幂等/回执**：AI 提交必须带 `opId`/`idempotencyKey`/base pins；逐项
  报告结果，禁止整批假成功；失败/零写必须可见。
- **身份**：AI 不得铸造持久 ID；ID 只由服务端 Naming 在事务内分配。
- **评测**：AI eval 任务集（创建/约束/尺寸/区域/失败恢复）TBD；不得用
  单元测试替代端到端。

---

## 14. 许可

| 对象 | 许可/姿态 | 本切片结论 |
|---|---|---|
| `@luban-cad/shared` / iTwin.js | MIT（仓库内声明） | 复用；遵守上游许可与 fork 登记 |
| ACIS Modeler + Polyhedra | 商业授权；仅授权范围内 | 草图不直接调用；后续特征消费必须走授权模块；未授权能力 fail-closed |
| SolveSpace/libslvs（2D 过渡） | GPL-3.0-only | 仅纯云 SaaS 姿态；不对外分发含 GPL 产物；D10 短期不做商业授权门，发布/on-prem 前重新评估 |
| PlaneGCS（2D 候选） | LGPL-2.1-or-later | 候选后端；adapter 隔离；发布/on-prem 前评估链接义务 |
| OndselSolver（3D，不在本切片） | LGPL-2.1 | 不在本切片；后续 Mate AIRR 单独处理 |
| 自研 SolverCore | 自有 | 长期替换目标；同接口 |
| Onshape Help/registry | 规格参考/公开文档 | 只作规格/对照；不复制代码/素材；live 抓取须合规 |

- 本文不做许可结论；任何 GPL/LGPL 分发、on-prem、商业授权门变更须 Legal +
  CCB/ARB + Owner 正式决定（AP-09）。
- 不把“短期可用”写成“许可已关闭”；不把过渡后端写成长期产品承诺。

---

## 15. 版本、default off 与兼容

### 15.1 版本与 CCB 状态（以 CCB 决策记录为唯一权威）

- `LubanFeatureRpcInterface.interfaceVersion` 工作树为 **1.92.0**；包 semver
  仍 `1.0.0`（未对齐）。
- **CCB 事实（只读）**：
  - 1.89.0（`getSketchDesign`/`applySketchEdit` 等）为 working-tree/
    default-off；冻结矩阵/CCB 板**未登记其 CCB 签署记录**。
  - 1.90.0（`createSketchV2`/`deleteSketchV2`/`getSketchV2Output` 等）为
    working-tree/default-off；**CCB/ARB 未签**（CCB-20261209-001..004 为
    Proposed）。
  - 1.91.0：CCB-20261211-001 **Approved**（2026-12-11；单人项目例外 X-35；
    default-off；未发布/未启用）。
  - 1.92.0：CCB-20261211-003 **Approved**（2026-12-11；单人项目例外 X-37；
    default-off；未发布/未启用/未迁移）；只覆盖 1.92 sketch owner/ports/input
    与私有 1.0.7，**不覆盖 1.89/1.90 草图 v2 列车，也不等于 Track B 产品化**。
- **文档冲突登记**：`INTERFACE-FREEZE-MATRIX.md` 的 1.92 条目、P-05/P-15 头部
  仍写“1.92 CCB-20261211-003 Proposed/未签”，与 `CONTRACT-CHANGE-BOARD.md`/
  CCB 决策记录冲突；本文以 CCB 记录为准。该旧文案修正属文档治理待办（不在
  本次允许修改范围），不得据此把 1.92 写成未签或已产品化。
- 本 AIRR **不 bump 版本、不改冻结/bundle、不新增 RPC 方法**；若实现需要
  additive 字段/错误码，须独立 CCB + 版本 bump + 双端配对。
- 1.92 sketch owner/ports 只读投影为 default-off；`getHistoryTree` 的 V2
  仅对 1.92+ 客户端返回；1.91 声明客户端不得收 V2（`IncompatibleVersion`
  135168，无新 wire code）。
- **Track A 不依赖 1.89/1.90/1.92 的任何 v2 方法作为产品路径**；v2 shadow
  只作 test-only 验证，且若其证据要用于 Track B，对应 CCB 列车必须先签
  （AP-08）。

### 15.2 default off 清单（与本切片相关，只读事实）

| 面 | 默认 | 说明 |
|---|---|---|
| 历史树读（backend） | `HISTORY_TREE_READ_MODE=off` | 关闭返回 `history/read-disabled`；不返回空树/假 base |
| 历史树读（web） | `VITE_HISTORY_TREE_READ_MODE=off` | off 零 RPC/零渲染；不接产品树 |
| feature 投影写 | `HISTORY_PROJECTION_MODE=off` | 1.0.6 需显式 `HISTORY_PROJECTION_V106_ENABLED`；失败零写 |
| sketch 投影读 | `HISTORY_SKETCH_OWNER_READ_MODE=off` | on 还需 `HISTORY_PROJECTION_MODE=on` 与显式 1.0.7 目标 |
| v2 创建 | `SKETCH_V2_CREATE=off` | off/非法直接 `sketch/create-v2-disabled`，零写 |
| v2 删除 | `SKETCH_V2_DELETE=off` | off/非法直接 `sketch/delete-v2-disabled`，零写 |
| v2 输出读 | `SKETCH_V2_OUTPUT_RPC=off` | off 返回 `rpc-disabled`，不解析/不开文档 |
| v2 迁移 RPC | `SKETCH_V2_MIGRATION_RPC=off` | off 返回 `sketch/migration-disabled` |
| v2 编辑/输出模式 | `RPC_SKETCH_V2_MODE`/`SKETCH_V2_OUTPUT_MODE`/`VITE_SKETCH_V2_MODE`/`VITE_SKETCH_V2_EDITOR` 默认 off | 非法值 fail-closed |
| 输出 undo group | `SKETCH_V2_OUTPUT_UNDO_GROUP=off` | 方向为与 output enforce 产品批次同批 on，不独立翻 on；见 §9.0/AP-03 |
| R2 版本门 | `RPC_VERSION_GATE_MODE=off` | shadow 只观测；enforce 才投影 |

> 上表是当前仓库事实；本 AIRR 不改变任何默认。**default-off 不等于已实现
> 能力，更不等于产品可用。**

### 15.3 兼容

- v1 产品路径逐字不变；1.91 旧数据/旧客户端兼容；旧文档 fail-closed；
  不读时回填、不迁移、不升格 legacy 行。
- 1.92 web 必须配 1.92 backend；未重建/重启 live 栈前不得混用。
- 本切片不得要求旧客户端理解新 DTO；不得静默 strip 后写 v1。
- 任何“产品启用/发布”是独立决策：需 HITL/CCB/Gate/Release Owner，不在本文
  授权范围。

---

## 16. 回滚

1. **功能回滚**：保持/恢复所有 `SKETCH_V2_*`、`RPC_SKETCH_V2_MODE`、
   `SKETCH_V2_OUTPUT_MODE`、`HISTORY_*` 为 off；产品回到 v1 默认路径。
2. **数据回滚**：首切片不执行迁移/回填；不创建生产数据迁移批次；隔离栈
   测试文档随环境丢弃。若后续引入迁移，必须独立 ADR/CCB/HITL，具备备份/
   恢复演练、dry-run、校验和/manifest、失败零写、旧 fixture、回滚脚本。
3. **native 回滚**：SolverCore 与 native 交付必须与 backend 配对（X-002/
   X-008）；保留上一版 native 产物/版本握手，不支持单独替换 native 或单独
   回退 backend；能力不匹配 fail-closed。
4. **契约回滚**：本切片不新增契约；若新增，按版本化 additive 处理，旧客户端
   不受影响；不得回写/伪造 hash 或冻结记录。
5. **发布回滚**：无 release；恢复默认 off 即回到基线；不得声称已发布/
   已 Shipped。
6. **审计**：所有回滚操作保留操作者/时间/范围/证据；不删除证据/旧 fixture。

---

## 17. 评审结论（AIRR 模板 §9）

| 项 | 结论 |
|---|---|
| 复用矩阵完成 | **是（Draft）**；覆盖 itwinjs-core/editor/viewer/shared/backend/native/Hub |
| 跨仓影响明确 | **是（Draft）**；shared/backend/web/native 边界见 §4 |
| P0 例外已登记 | **否**；SolverCore native 计算模块需 ADR/例外登记（重规划 §3.11），当前未登记 |
| ADR | **需要**：SolverCore 2D native 接口/许可姿态/版本握手；如新增 shared 契约另需 CCB/ADR |
| Owner 签字 | **Owner Approved（2026-12-12，指令“全部批准”）**；原 Draft/Proposed 阶段未签署（Owner 曾待指定） |
| 本 AIRR 的 CCB/ARB 签收 | **未受理/未签署**；Owner 批准不替代 CCB/ARB 独立会签。CCB-20261211-001/003 的既有签署只覆盖其各自 default-off contract change，不覆盖本文 |
| 结论（模板词汇） | **Owner Approved / 未实现**（原文 Draft / Proposed；评审建议“修改后批准”仅为建议）；Owner 批准不等于实现、接口冻结、证据或产品启用 |

**签字状态表（不得代签）**：

| 角色 | 姓名/角色 | 日期 | 范围/状态 |
|---|---|---|---|
| AIRR Owner（项目 Owner 批准） | 项目 Owner | 2026-12-12 | Owner Approved（指令“全部批准”）；执行责任人可另行指派；不代 CCB/ARB |
| CCB Approver | 待定 | — | 未受理 |
| ARB | 待定 | — | 未受理 |
| QA（Q1） | 待定 | — | 证据未执行/未签收 |
| Owner（范围/轨道） | 项目 Owner | 2026-12-12 | Owner Approved（指令“全部批准”）；覆盖文档/方向与 Track A；不替代 CCB/ARB/证据门 |

**诚实边界**：

- 本文没有实现代码、没有测试结果、没有真栈证据、没有 Onshape live 证据。
- 本文没有改变 v1 默认、Gate、Stage、release、能力账本、冻结/bundle。
- 本文不把 C-C0 `covered`、registry `doc-explicit`、现有 default-off 路径
  当作能力可用/已对齐。
- 本文不宣称 Track B、Extrude 消费、AI 写工具、v2 持久身份或 1.89/1.90
  契约已获 CCB/ARB 批准；CCB-20261211-001/003 的既有签署只覆盖其各自
  default-off 契约范围。

---

## 18. 批准前置与开放决策

### 18.1 批准前置（approval prerequisites；未关闭前不得开工）

> 依据 P0-04 与独立评审 H-03：下列项必须在 Owner/CCB/ARB 批准本文前逐项
> 给出结论或显式风险接受。状态为 2026-12-12 修订时点；未关闭项不得写成
> 已关闭。

| AP-ID | 前置项 | 类型 | Owner | 关闭证据/动作 | 当前状态 |
|---|---|---|---|---|---|
| **AP-01** | AIRR Owner/关联需求/签署范围补齐 | Blocking（责任链） | Owner | 指派 AIRR Owner；本文 §17 签字表更新 | Owner 已批准（2026-12-12，`OWNER-APPROVAL-2026-12-12.md`）；AIRR 执行责任人/CCB/ARB 签署范围仍待 |
| **AP-02** | 首切片轨道正式确认（Track A；Track B 不在本切片） | Blocking | Owner | Owner 正式记录；D-VS1-01 关闭 | Owner 2026-12-12 批准记录已确认 Track A；Track B 仍不在本切片 |
| **AP-03** | create/output/undo 用户可见语义（v2 product；Track A 已定义 v1 单事务） | Blocking（Track B/产品化） | Owner/ARB | 决定 design+output 是否同一 undo group、output 失败判定、undo/redo 清理规则；§9.0 | **OPEN：OWNER/ARB DECISION REQUIRED** |
| **AP-04** | SolverCore 2D：X-006 ADR、接口/版本握手、NS-003/NS-004 后端选择、NS-007 benchmark | Blocking | A0/N4/ARB | ADR/X-006 登记；后端选择与 benchmark 报告 | 未登记/未选择 |
| **AP-05** | P0 例外登记（SolverCore native 计算模块） | Blocking | A0/ARB | `EXCEPTIONS.md`/ADR 登记 | 未登记 |
| **AP-06** | NR-006/NR-008/NR-009 约束绑定/配对语义（coincident pairs 等） | Blocking（语义） | ARB/CCB | 决议记录 + registry 更新；单对/多对范围确认 | **OPEN：OWNER/ARB DECISION REQUIRED** |
| **AP-07** | 区域边界与端口冻结（单外环；B-142a 范围；不含 Extrude 消费） | Blocking（范围） | B3/ARB | 范围确认；ports/region 形状冻结或显式延后 | 拟议；未冻结 |
| **AP-08** | CCB/版本治理：1.89 无已登记 CCB 签署、1.90 仍 Proposed；1.92 CCB-003 已批 default-off；Track B 产品化审批 | Blocking（Track B）/Defer（Track A） | CCB/ARB | 对应 CCB 记录；Track B 产品化另行批准 | 1.89 未登记签署、1.90 Proposed；1.92 已批 default-off；Track B OPEN |
| **AP-09** | 许可姿态：D10 短期 GPL/LGPL；发布/on-prem 前 Legal 复核 | Blocking（发布前）/Defer（切片） | Legal/CCB/ARB | Legal 结论或许可门记录 | 未关闭 |
| **AP-10** | 证据门：E2/E3 独立 runner/QA 签收、旧 fixture、P-12 schema | Blocking（验收） | Q1/A0 | 证据记录（P-12 schema）与签收 | 未执行 |
| **AP-11** | 性能：NS-007 benchmark 数值门槛，或 Owner/CCB 接受首切片延后 | Blocking（批准）/Defer（实现） | Owner/CCB/N4 | benchmark 报告或书面接受延后 | **OPEN：OWNER/CCB DECISION REQUIRED**（数值 TBD） |
| **AP-12** | Tool Spec/工具映射确认：`Sketch.Dimension` 统一工具承载 diameter/angle；无独立 `.Diameter`/`.Angle` toolId | Blocking（若要求独立工具） | Owner/ARB/C3 | 接受现有映射或新增独立工具（后者需契约变更/ADR） | 已澄清现有映射；独立工具未决 |
| **AP-13** | Track B 产品化：CCB/ARB、版本列车、双端兼容、回滚演练、产品启用 | Defer（不在本切片） | Owner/CCB/ARB | 独立 Track B AIRR/CCB/ARB 与证据 | 未启动 |

### 18.2 开放决策（分级；共 20 项）

> 以下问题必须由 Owner/CCB/ARB 给出正式结论；在决议前，首切片保持
> Draft/default-off，不得自行选型或宣称冻结。`Blocking` 指批准前置；
> `Defer` 指可在本切片外或实现中处理，但不得伪造关闭。

1. **产品路径（D-VS1-01）** **[Blocking→AP-02]**：首切片按 Owner 2026-12-12
   指令采用 Track A（v1 产品 + v2 影子）；Owner 2026-12-12 批准记录已确认
   Track A；Track B 产品化仍需另行批准。
2. **范围确认（D-VS1-08）** **[Blocking→AP-07]**：line/rectangle（仅角点）/
   circle/arc + 6 类必需约束 + length/radius/diameter/angle 尺寸 + 矩形/圆
   单外环 region 是否为最终首切片清单？point 独立工具、polygon、4 类可选
   约束是否纳入？（拟议：point 辅助不计出口；polygon/可选约束不纳入。）
3. **Region 边界** **[Blocking→AP-07]**：首切片只要求单外环，还是必须包含
   孔洞/多外环/共享边？区域算法与特征端口由谁 freeze？（拟议：只单外环；
   消费端口形状延后。）
4. **延后项确认** **[Defer]**：外部引用、复杂样条/Bezier/圆锥/椭圆、表达式/
   变量、编辑工具的延后是否接受？“最小表达式”是否只允许字面 nominal？
5. **SolverCore 后端** **[Blocking→AP-04]**：2D 主后端选 PlaneGCS 还是
   SolveSpace/libslvs？选择标准/benchmark/回退策略由谁批准？
6. **SolverCore 治理** **[Blocking→AP-04/AP-05]**：X-006 的 native 接口 ADR、
   版本握手、op count 绑定、例外登记与 Owner 归属如何落地？
7. **约束语义（NR-006/NR-008/NR-009）** **[Blocking→AP-06]**：决议前 6 类
   必需约束（及 4 类可选）的语义能否进入首切片？`coincident` 的 `pairs`
   配对规则如何定？registry `paramsVersion: 0` 如何推进？
8. **契约新增** **[Defer/按需]**：首切片是否真的不需要新增 shared 字段/
   错误码？若需要，哪些是 additive、由哪个 CCB 受理、版本如何 bump？
9. **身份分配** **[Defer→Track B]**：`sketchId`/entity/vertex/constraint/
   `RegionId` 的 Naming 分配时机、冲突处理、tombstone 与读时零合成规则是否
   冻结？（首切片产品路径不宣称这些身份。）
10. **尺寸策略** **[Blocking（angle 语义）/Defer]**：5 个子族的单位/公差/
    驱动/从动语义；`angle` 的 branch（acute/obtuse/directed）与 tolerance
    适用性如何定？首切片只做字面驱动、v1 弧度语义。
11. **历史/ports 读回** **[Defer]**：首切片是否要求 1.92 typed history/ports
    读回？拟议：Track A 不要求；`getHistoryTree` 保持 default-off；仅 shadow。
12. **特征消费边界** **[Blocking→AP-07]**：extrude 等另立 AIRR；`RegionRefV2`/
    `OutputRef` 在首切片只定义目标形状、不实现消费，是否接受？本文首切片
    不验收任何 Extrude 消费。
13. **undo 语义** **[Blocking→AP-03]**：v2 设计提交与 output 生成是否必须
    同事务/同一 undo？`SKETCH_V2_OUTPUT_UNDO_GROUP` 与
    `SKETCH_V2_OUTPUT_MODE` 的同批 on 是否作为 Track B 验收前提？Track A
    按 v1 单事务/可观察 undo 验收，见 §9.0。
14. **错误码/幂等** **[Defer/shadow]**：首切片冻结哪些稳定码（v1 与 v2）？
    与 legacy 错误文本如何并存？Track A 不新增错误码。
15. **权限模型** **[Defer]**：写租约/ACL/session 的具体边界；AI actor 与
    人工 actor 的 HITL 阈值；哪些操作必须二次确认？
16. **证据门槛** **[Blocking→AP-10]**：E2/E3 的最低通过标准；registry 行
    `paramsVersion` 推进所需证据；Onshape live 对照的合规环境与采集范围。
17. **许可** **[Blocking（发布前）/Defer（切片）→AP-09]**：D10 的短期
    GPL/LGPL 姿态是否适用于本切片？正式发布/on-prem 前谁负责 Legal 结论？
18. **版本/冻结** **[Defer/AP-08]**：首切片是否维持 `interfaceVersion 1.92.0`
    不动？何时 bump/bundle/freeze？release 是否仍为零？（本切片不 bump。）
19. **AI 工具（D-VS1-13）** **[Defer]**：确认首切片不含 AI 写工具；若做
    最小只读包装，其边界/是否计入验收；X-007 manifest/MCP schema 何时冻结；
    后续 AI 写操作的 HITL 预览/确认/回执 UI 与审计形态。
20. **回滚/迁移** **[Defer]**：确认首切片无回填/迁移；旧文档长期 fail-closed
    是否接受；native/backend 配对回滚由谁执行、如何验证？

---

## 19. 依据（仓库相对路径）

### 19.1 必读输入

- `docs/architecture/AIRR-TEMPLATE.md`
- `docs/architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/CONTRACT-CHANGE-BOARD.md`（CCB-20261209-001..004、
  CCB-20261211-001..004）
- `docs/architecture/EXCEPTIONS.md`（X-35..X-38）
- `docs/superpowers/specs/2026-12-11-airr-sketch-review.md`（独立评审）
- `docs/architecture/AIRR-SKETCH-BLOCKER-RESOLUTION-2026-12-12.md`（逐条解决记录）
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`
- `docs/superpowers/specs/2026-12-11-p05-b-sketch-plan.md`
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
- `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`
- `docs/superpowers/specs/2026-12-11-p16-performance-scale-plan.md`
- `docs/superpowers/specs/2026-12-11-project-replan-design.md`（§3.11 SolverCore）
- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`
- `docs/parity/part-studio-interface-registry.json`（只读）
- `docs/superpowers/specs/2026-12-11-vertical-slice-1-plan.md`（S1 范围协调；
  Proposed，D-VS1-01/08/13 未决）
- `docs/superpowers/specs/2026-12-11-p03-n-solver-plan.md`（X-006/NS-001/002/003/004/007）
- `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md`（X-001/X-006 接口
  冻结/版本规则）

### 19.2 只读代码锚点（不是证据/冻结清单）

- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
  （`SketchDefinitionV2`、`SketchEntity`、`SketchConstraint`、
  `SketchDimensionConstraint`、`SolverNeutralSketchIR`、`SketchSolveResult`、
  `SketchOutput`、`SKETCH_B1_IMPLEMENTATION_GATES`）
- `luban-cad/packages/shared/src/modeling/sketch-relations.ts`
  （关系契约，首切片不使用）
- `luban-cad/packages/shared/src/modeling/sketch-dimension-expression.ts`
  （尺寸表达式，首切片最小/延后）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （v1 `getSketch`/`listSketches`/`insertSketch`/`updateSketch`/`deleteSketch`；
  v2 `getSketchDesign`、`applySketchEdit`、`createSketchV2`、`deleteSketchV2`、
  `getSketchV2Output`、`SketchEditRequestV2`/`SketchEditOpV2`、
  `CreateSketchV2RequestV1`；`SketchDto`/`SketchEntityDto`/
  `SketchConstraintDto`/`SketchRegionDto`）
- `luban-cad/packages/shared/src/modeling/history-sketch-owner-v192.ts`
- `luban-cad/packages/shared/src/modeling/history-ports.ts`
- `luban-cad/packages/shared/src/modeling/history-tree-read.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/`（`Sketch.*` toolId；
  `SketchDimensionTool` 的 `Sketch.Dimension`、`SketchAddDimensionTool` 的
  `.Distance`/`.Radius`/`.Length`、约束工具的 `Sketch.Constraint.*`）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-dimension-logic.ts`
  （统一尺寸工具的 kind 推断：distance/radius/diameter/length/angle）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-primitive-v2-logic.ts`
  （v2 rectangle/point 逻辑，shadow）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchDialog.tsx`
  （default-off v2 创建入口）

> 上述代码只作事实核对锚点；不是本文证据、冻结清单或实现声明。任何导出/
> 版本/行为变更必须按 CCB/ARB 正式记录与 freeze/bundle 流程执行。

---

*AIRR — 首个纵向切片：草图（Sketch）；Owner Approved / 未实现（原文 Draft /
Proposed：2026-12-11 初稿，2026-12-12 按独立评审修订，2026-12-12 Owner 批准）。
Owner 批准不替代 CCB/ARB 独立会签、接口冻结、证据或实现；不是实现、不是冻结、
不是证据、不是产品启用；不改变 v1 默认、Gate、Stage、release 或能力账本。
首切片采用 Owner 2026-12-12 批准的 Track A（v1 产品路径 + v2 影子/测试栈）；
Track B 与 Extrude 消费不在本切片。未修改任何产品代码/测试/配置/冻结记录；
未运行测试/构建/真栈/发布；未 commit/push/publish。*

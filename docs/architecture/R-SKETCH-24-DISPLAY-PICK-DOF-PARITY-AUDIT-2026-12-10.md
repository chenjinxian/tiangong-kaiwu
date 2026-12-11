# R-SKETCH-24 v2 显示 / 拾取 / glyph / 尺寸 / Region / DOF 对等审计（2026-12-10）

> **状态：只读审计（read-only audit）。不是 AIRR/ADR/CCB 批准，不是实现授权，不是
> 证据（evidence），不是能力 full，不是完成声明，不是 Onshape 1:1。**
>
> - 本文只做静态代码/文档盘点，**未运行** app、dev server、Playwright、真栈或任何 e2e；
>   **未修改**任何源码、测试、索引、契约或其它文档。
> - 工作树为 dirty（大量未提交切片）；另有并发 agent 正在构建 **Pattern relation UI**
>   （`SketchPatternGizmo.tsx`、`sketch-pattern-relation-v2-logic.ts`、
>   `sketch-pattern-relation-v2.test.ts` 等），相关文件的当前状态视为 **in flux**，
>   本文只记录“存在/不确定”，不评价其完成度。
> - 证据计数以各证据文档落款时的记录为准；本文未复跑测试，文件级 `it/test` 静态计数
>   可能因循环生成用例而少于文档计数。测试总数会随时间漂移，本文不把任何计数当成
>   当前基线。
> - 来源：`PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（R-SKETCH-24 / B1-02）、
>   `C5-V1-RETIREMENT-READINESS-2026-12-10.md` §2.2、`AIRR-P1A-V2-DISPLAY-PICK-2026-12-08.md`、
>   `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08.md`、`OWNER-DECISION-QUEUE-2026-12-10.md`、
>   `docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`（SK-* 行）、
>   `docs/research/onshape-help-analysis/`、以及 2026-12-08..12-10 的 `*EVIDENCE*.md`。
> - Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
>   无 release；W0-A reviewed=5、accepted=0；能力账本 full=0。** 所有 v2 显示/拾取/
>   尺寸/关系能力均为默认 off、未 CCB。
>
> **2026-12-10 addendum**: the READY subset identified here was implemented
> separately (`R-SKETCH-24-READY-SUBSET-WEB-EVIDENCE-2026-12-10.md`: readout
> write-status, showExpressions, relation-product visibility filtering,
> last-exited sketch gray display). The blocked-decision gaps in this audit
> (DOF/constraint status, Region fill/closed status, solved display, Region
> multi-select/pick) remain out of scope and require DQ-13/DQ-17 plus the
> diagnostics ADR. A later true-stack e2e
> (`R-SKETCH-14-16-EXPRESSION-DRIVEN-UI-E2E-EVIDENCE-2026-12-10.md`) recorded
> an expression-label semantics gap: the label measures design-nominal geometry
> (`ƒ 10.08`) while the dimension nominal is 20 mm and the solved output area
> is 200 mm² — this belongs to the blocked solved/display semantics, not the
> READY subset. This audit itself remains read-only.

---

## 0. 状态词表与口径

| 状态 | 含义 |
|---|---|
| `implemented (default-off, true-stack)` | 工作树实现 + 隔离真栈 UI e2e 已记录；仍未产品启用 |
| `implemented (default-off, unit/jsdom)` | 工作树实现 + 单元/jsdom 证据；**无真栈 UI 证据** |
| `partial` | 部分 kind/子族/交互/证据覆盖；缺口在下文列明 |
| `missing` | 未实现（本审计范围内无代码/无证据） |
| `blocked-decision` | 需 Owner/ARB/CCB/ADR/AIRR 条件先裁决，不能按“无硬决策”直接开工 |
| `blocked-evidence` | 需 live Onshape/W0 证据、第二人复核或真栈证据 |
| `not-collected` | Onshape Help 语料或 live 证据未采集；**不臆造** |

“v1 对照”只描述当前产品默认 v1 路径；“Onshape basis”只引用
`docs/research/onshape-help-analysis/` 中已抽取的 Help 文本；live 行为以 W0-A
`accepted=0` 为前提，本文不把 Help 文本当成 live 1:1 证据。

---

## 1. 结论摘要

1. **v2 design-nominal 曲线/顶点显示与稳定 ID 拾取是本轮唯一有真栈 UI 证据的
   v2 显示面**：line/circle/arc/conic + fitSpline（仅 shared A1 可求值的 open 形态）
   + 持久顶点；`V2-B01` 隔离真栈 2/2 连续三跑。它明确 **nominal-only**，不显示
   solved/Region/DOF/颜色状态（`AIRR-P1A-V2-DISPLAY-PICK-2026-12-08.md` §2）。
2. **非尺寸约束 glyph、尺寸标注、尺寸标签拾取、内联编辑、driven 切换、表达式
   Phase A 均已在工作树默认 off 实现**，但证据主要停在 unit/jsdom；**没有** glyph/
   尺寸/表达式/driven 的真栈 UI e2e。`V2-B01` 真栈证据文档明确把这些列为未覆盖。
3. **Region 显示（面域填充 / 闭环状态）和 DOF/约束状态显示在 v2 中缺失**：
   v2 设计读面没有 solved/DOF/Region 状态；`buildSketchV2OutputView` 只在特征对话框
   与 driven 标签中消费，不进入草图视口。`SK-G01..SK-G04` 仍 `not-collected`；
   `AIRR-P1A-S4-DIAGNOSTICS` 为条件批准且要求诊断码/状态源 ADR，DQ-13 明确映射
   Region/merge ADR。因此这两项不是“无硬决策的 READY 小项”。
4. **Region 持久身份与下游消费已默认 off 实现**（extrude/revolve/boolean/loft/
   sweep/hole/upToVertex 的 `regionRefs`、`positionRefsV2`、`endVertexRefV2`），
   但 **Region 多选 UI 的真栈证据缺失**；extrude UI e2e 明确把“Region 选择 UI”
   排除在切片外。画布拾取的真栈证据只覆盖 Hole 圆心与 upToVertex 端点。
5. **v2 草图视口显示的是 design nominal，不是 solved 几何**；driven 尺寸文本只有在
   宿主拿到严格 pin 匹配的 `getSketchV2Output` ready 输出时才用 solved 值，否则显示
   nominal + ` (ref)`。solved 曲线/顶点显示、Region fill、DOF 状态都没有视口路径。
6. **若干 v1-only 显示能力在 v2 中缺失**：非活动草图灰色叠加、活动草图 Region 填充、
   under/fully/over 三色状态、控制点按 center/endpoint/control 区分、v1 草图实体的
   右键菜单（构造切换/Extrude/Revolve/复制粘贴/Transform）、右下角光标点/长度读数。
7. **发现一处状态文案与已实现写路径矛盾**：`SketchV2DesignReadout` 在
   `VITE_SKETCH_V2_EDITOR=enforce` 下仍固定显示 “Sketch v2 design (read-only) /
   Read-only: v2 sketch writes are not enabled”，而尺寸/glyph/拖拽/Delete 写路径
   在 enforce 下已可达（见 §5）。
8. **产品默认仍是 v1**；`VITE_SKETCH_V2_MODE` 缺省 off，所有 v2 显示/拾取/尺寸/
   关系切片默认 off；R-SKETCH-24 的 “READY（部分）” 只适用于不依赖上述决策的
   子项，不能把 DOF/Region/solved 显示当作同一条可立即执行的 READY 任务。

---

## 2. 能力盘点（v2 vs v1 vs Onshape）

> 说明：下表 “测试/证据” 列引用证据文档落款计数；未复跑。文件路径均相对
> `luban-cad/apps/web/src/modules/part-studio/`（viewer/shared 路径单独标注）。

### 2.1 显示（Display）

| 能力 | v2 现状 | 关键文件（行号为静态阅读位置） | flag / gate | 测试 / 证据 | v1 对照 | Onshape basis |
|---|---|---|---|---|---|---|
| design-nominal 曲线/顶点显示 | `implemented (default-off, true-stack)`：line/circle/arc/conic + fitSpline A1 open + 持久顶点/point；非法帧/几何/kind 只出稳定 issue，不伪显示 | `internal/sketch-v2-display.ts:98-115`（CURVE/VERTEX kinds）、`:272-381`（采样）、`:406-550`（builder）；`hooks/useSketchV2Decorations.ts:20-86`；viewer `packages/viewer/src/viewport/decorations/sketch-curves-decoration.ts:47-54,204-306` | `VITE_SKETCH_V2_MODE=shadow|enforce`；活动草图；`v2Active`（`components/PartStudioCanvas.tsx:380-396`）；不要求 editor | `test/sketch-v2-display.test.ts` 11；`e2e/sketch-v2-display.spec.ts` 2，连续三跑 2/2（`V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`） | v1 显示 line/circle/arc/spline（2/4 点）/point，控制点区分 center/endpoint/control；非活动草图灰色虚线 | 草图实体种类、颜色/选择状态（`ps-sketch.md:90-96`；`foundations.md:294`）；Help 未给 v2 kind 逐项显示细节 → `not-collected` |
| 非活动 v2 草图显示 | `missing`：`sketchEntriesToWorldPolylines` 对 `paramsVersion===2` 行直接跳过（`internal/sketch-curves.ts:239-265`），v2 装饰只服务活动草图（`useSketchV2Decorations.ts:29-38` 的 `active` 门） | `internal/sketch-curves.ts:239-265`；`hooks/useSketchV2Decorations.ts`；`components/PartStudioCanvas.tsx:380-396` | 同上；无独立 flag | 无 | v1 建模态显示全部草图灰色虚线（`internal/sketch-curves.ts:239-265` + `useSketchCurveDecorations.ts:53-74`） | Onshape 建模态显示所有草图（灰/暗）；语料未给精确像素/开关语义 → `not-collected` |
| 构造/annotation/未决 kind | `partial`：construction 破折线；text/image/ellipse/ellipticalArc/bezier/regularPolygon/rectangle/polyline 等不在 `CURVE_KINDS`，只产 `web-sketch-v2-display/unsupported-entity` issue；annotation class 不显示 | `internal/sketch-v2-display.ts:98-115,432-503`；viewer `sketch-curves-decoration.ts:257-262` | `VITE_SKETCH_V2_MODE` | `sketch-v2-display.test.ts` 覆盖 A1 fitSpline/closed/mixed/非法帧/未决 kind；无 ellipse/bezier/text 显示证据 | v1 支持 line/circle/arc/spline/point；DXF/clipboard 可带入更多；Bezier/Midline 是 v1 工具 | Onshape Help 列出 ellipse/ellipticalArc/spline/Bezier/polygon/rectangle/text/image/polyline（`ps-sketch.md:139-165`）；Text 需字体许可（`ADR-P1A-TEXT-GLYPH-PROVIDER`） |
| construction / class 显示 | `partial`：`construction` 虚线；`class==='annotation'` 的 kind 无专用样式；无 per-entity color/layer | `internal/sketch-v2-display.ts:496-502`；viewer `sketch-curves-decoration.ts:257-262` | `VITE_SKETCH_V2_MODE` | `sketch-v2-display.test.ts` 间接；无 annotation 专门用例 | v1 construction 虚线（`sketch-curves-decoration.ts:65-66,265`） | Onshape construction 切换与样式（`ps-sketch.md:91,170`）；外观/颜色（`ps-advanced-mbd.md:158`） |
| solved vs nominal 几何显示 | `blocked-decision`：视口恒为 design nominal；driven 尺寸文本可选 solved（Phase B），但没有 solved 曲线/顶点显示 | `internal/sketch-v2-dimensions.ts:413-447,1166-1195`（仅尺寸文本）；`hooks/useSketchV2Dimensions.ts` | driven 文本需 `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce` + `EDITOR=enforce` + `OUTPUT_UI=enforce`；曲线无路径 | `C2-W02-DRIVEN-DIMENSION-UI-EVIDENCE`、`R-SKETCH-16-DRIVEN-SOLVED-RUNTIME-EVIDENCE`（jsdom；web 248/4560 为当时快照） | v1 活动草图按 `getSketch().solve` 现场解坐标显示（`useSketchCurveDecorations.ts:52-74`） | Onshape 编辑态显示 solved/当前几何；Help 未给求解/显示时序细节 → `not-collected` |
| DOF / under/fully/over 状态色 | `missing`（且 `blocked-decision`）：v2 `designNominal` 明确不读 solve 状态，不能复用 under/over/error 颜色；无状态来源 | viewer `sketch-curves-decoration.ts:16-54`（`designNominal` 注释与 `SKETCH_DESIGN_NOMINAL_STYLE`）、`:257-262`；`useSketchV2Decorations.ts:65-69` 不传 `constraintState` | 无 flag | 无 | v1：蓝=欠约束、黑=全约束、红=过/失败（`useSketchCurveDecorations.ts:23-30`；viewer 同上）；无数值 DOF 文本（i18n 键存在但无消费者） | Onshape：蓝/黑/红状态色 + 约束图标 well-defined/problem（`ps-sketch.md:95-96`；`foundations.md:294,300`）；Constraint manager Status 过滤（`ps-sketch.md:241`） |
| 颜色 / 图层 / 外观 | `missing` / `blocked-evidence`：v2 固定中性 `#4b5563`、宽 1.8；无 per-sketch/curve 颜色、无图层；选择/悬停是 web overlay 固定色（`#c88a3c`/`#4a90e2`） | viewer `sketch-curves-decoration.ts:44-45`；`components/SketchV2EntityPicker.tsx:58-60`；`components/SketchDimensionEditor.css:296-314` | 无 flag | 无视觉基线 | v1 有 under/constrained/error 三色与选中/悬停；仍无用户可配外观 | Onshape 草图/曲线 appearance、选择 `#ffc107`、尺寸选中 `#d9a566`、草图填充 `#E3E6E9`（`ps-advanced-mbd.md:158`；`foundations.md:294`）；逐项 live 未采 → `not-collected` |
| 显示观测面 / 诊断暴露 | `partial`：`data-testid="sketch-v2-display"` 暴露 curve/vertex/point/issue 计数；`SketchV2DesignReadout` 暴露计数/revision/hash 与设计错误；display issue 文本不呈现给用户 | `components/PartStudioCanvas.tsx:2300-2327`；`components/SketchV2DesignReadout.tsx:47-135` | `VITE_SKETCH_V2_MODE` | `SketchV2DesignReadout.test.tsx` 4；`PartStudioCanvas.test.tsx` v2 挂载/计数用例；B01 e2e 断言 data 属性 | v1 有 status readout（光标点/长度）与标注/约束 overlay；无 display issue 面板 | Onshape Show errors/Constraint manager/Profile inspector（`ps-sketch.md:130,239-245`）；v2 未采集 |

### 2.2 拾取 / 选择（Pick / Selection）

| 能力 | v2 现状 | 关键文件 | flag / gate | 测试 / 证据 | v1 对照 | Onshape basis |
|---|---|---|---|---|---|---|
| 实体/顶点 hover/click + stable ID | `implemented (default-off, true-stack)`：顶点 ≤6px 优先、point ≤6px、曲线 ≤5px；只返回 canonical `lbid_`；写唯一选择权威 | `internal/sketch-v2-pick.ts:61-119`；`components/SketchV2EntityPicker.tsx:356-466`；`internal/sketch-v2-selection.ts:82-109`；`internal/selection-authority.ts:38-54,108-136` | `VITE_SKETCH_V2_MODE≠off`；overlay 仅活动草图画布；edit（拖拽/Delete）另需 `VITE_SKETCH_V2_EDITOR=enforce` + `v2EditGate` | `sketch-v2-pick.test.ts` 7；`SketchV2EntityPicker.test.tsx` 13；`sketch-v2-selection.test.ts` 10；B01 e2e 2/2×3（line/circle/arc/conic + conic vertex） | v1 `SketchEntityPicker` + 数字 id；有右键菜单/框选/构造切换/Extrude/Revolve/复制粘贴 | Onshape 选择切换/框选方向/Select Other（`foundations.md:11`）；草图实体选择高亮 `#ffc107`（`foundations.md:294`） |
| picker 交互完整性 | `partial`：仅 hover/click/Ctrl 切换；无框选、无右键菜单、无构造切换、无 Extrude/Revolve/复制粘贴/Transform 快捷入口、无 Select Other | `components/SketchV2EntityPicker.tsx:8-16,173-340`；对照 v1 `PartStudioCanvas.tsx:1953-2006` | editor gate（仅拖拽/Delete） | `SketchV2EntityPicker.test.tsx` 覆盖 hover/click/拖拽取消；无框选/右键用例 | v1 有右键菜单（构造、Extrude/Revolve、Transform、复制/粘贴、删除等）与框选 | Onshape 选择/框选/Select Other/上下文菜单（`foundations.md:11`；`ps-sketch.md:343`） |
| 约束 glyph 拾取 / 悬停 / Delete | `implemented (default-off, unit/jsdom)`：`constraint-<lbid_>` 严格解析，单击写 `sketchV2Constraint` 选择；Delete 复用 C2-W05 单批次；悬停高亮引用实体 | `internal/sketch-v2-glyph-pick.ts:39-69,80-101`；`components/SketchV2DimensionEditor.tsx:398-511`；`components/PartStudioCanvas.tsx:2027-2049`；Delete 计划在 `internal/sketch-v2-delete.ts` / `sketch-v2-delete-drag.ts` | `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` + `showConstraints` + `canEdit` | `sketch-v2-glyph-pick.test.ts` 12；`SketchV2DimensionEditor.test.tsx` 37（含 glyph）；`PartStudioCanvas.v2-glyph-pick.test.tsx` 5；`C2-W06-CONSTRAINT-GLYPH-PICK-EVIDENCE`（web 241/4275 当时快照）；**无真栈** | v1 glyph hover/选择/Delete 有既有路径；v1 支持数字 id；本项目 v1 无 Constraint manager | Onshape glyph 可拖动、悬停高亮、点选/右键 Delete、冲突=白符号红底（`ps-sketch.md:234`） |
| 尺寸标签拾取 / 双击编辑 / 右键 driven | `implemented (default-off, unit/jsdom)`：标签单击选中、双击值弹层、一次 `updateConstraintDimension`；driven 右键切换；标签命中优先于 glyph | `internal/sketch-v2-dimension-pick.ts:163-198`；`internal/sketch-v2-dimension-edit.ts:131-144,159-219,297-402`；`internal/sketch-v2-driven-dimension.ts:122-218`；`components/SketchV2DimensionEditor.tsx:236-275,318-396,456-633` | `VITE_SKETCH_V2_EDITOR=enforce` + `MODE≠off` + `showConstraints` + `canEdit`；driven 菜单另需 `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce` | `sketch-v2-dimension-edit.test.ts` 23；`SketchV2DimensionEditor.test.tsx` 37；`sketch-v2-driven-dimension.test.ts` 15；证据 `C2-W02-DIMENSION-INLINE-EDIT-V2`、`C2-W02-DRIVEN-DIMENSION-UI`；**无真栈** | v1 尺寸标签/编辑器有既有路径；v1 双击/右键菜单更完整（含驱动/从动、Add comment 等） | Onshape 尺寸标签上下文对话框、双击编辑、右键 Change to driving/driven、Show dimensions（`ps-sketch.md:188-206`） |
| Region / 拓扑目标拾取（Hole/upToVertex） | `implemented (default-off, true-stack)`：对话框按钮武装后仅命中当前严格 output 的 point/vertex 候选；命中映射回既有候选键，不写选择权威/模型 | `internal/sketch-v2-canvas-pick.ts:262-394`；FeatureDialog/HoleDialog 接线（`dialogs/HoleDialog.tsx`、`dialogs/FeatureDialog.tsx`） | `VITE_SKETCH_V2_CANVAS_PICK=enforce` + 既有 `VITE_SKETCH_V2_OUTPUT_UI=enforce` + v2 output | `sketch-v2-canvas-pick.test.ts` 9；HoleDialog 5、FeatureDialog 5（`R-SKETCH-19-20-WEB-UX-EVIDENCE`）；真栈 Hole 3 跑 6/6（`C3-V2-HOLE-VARIANTS-PICK-UI-E2E`）、upToVertex 3 跑 4/4（`R-SKETCH-19-20-UI-E2E`）；stale/not-candidate 真栈负例仍开放 | v1 无 v2 output 概念；孔位来自 legacy `getSketch` 列表/画布（v1 路径不变） | Onshape 面/Region 可在图形区选择（`ps-core.md:119`）；从草图直接 Extrude/Revolve 自动全选所有 Region（`ps-sketch.md:133`） |
| RegionRef 多选 / 校验 / 提交 | `partial (default-off, unit/jsdom + private harness)`：FeatureDialog v2 默认全选、多选/取消、全 pin `regionRefs`；pins 变化清空；extrude/布尔已接，revolve Web 仍 fail-closed | `internal/sketch-v2-output-ui.ts:304-357,1095-1162`；`dialogs/FeatureDialog.tsx:2620-2664` | `VITE_SKETCH_V2_OUTPUT_UI=enforce` + 私有 `SKETCH_V2_FEATURE_CONSUME=on` | `sketch-v2-output-ui.test.ts` 19；`FeatureDialog.test.tsx` 365（当时）；私有 `SketchV2FeatureConsumption` 23；隔离真栈 70/70（`C3-V2-REGION-REF-SELECTION-EVIDENCE` §5）；**无浏览器 Region 多选 UI 证据**；`V2-SKETCH-EXTRUDE-UI-E2E` §29 明确不含 Region 选择 UI | v1 面域多选 `regions` 数字下标（FeatureDialog 既有）；v1 无 RegionRef | Onshape 特征对话框/图形区面域选择与自动全选（`ps-sketch.md:133`；`ps-core.md:119`） |
| region / constraint 的 PersistentRef 投影 | `partial`：`sketchV2Entity`/`sketchV2Vertex` 可投影 shared `PersistentRef`；`sketchV2Constraint` 无 `PersistentRef`，明确 unsupported；region 只作为 resolved identity 存在，没有画布 selection kind | `internal/sketch-v2-selection.ts:30-40,194-307`；viewer `packages/viewer/src/selection/modeling-selection-adapter.ts:643-674` | 与拾取同门 | `sketch-v2-selection.test.ts` 10；`modeling-selection-adapter.test.ts` | v1 `sketchConstraint` 同样无 PersistentRef；v1 `sketchEntity` 数字 id | Query/Selection 契约要求持久 ID；Onshape 选择语义未在 Help 给身份细节 → `not-collected` |

### 2.3 约束 / 尺寸（Constraints / Dimensions）

| 能力 | v2 现状 | 关键文件 | flag / gate | 测试 / 证据 | v1 对照 | Onshape basis |
|---|---|---|---|---|---|---|
| 非尺寸 glyph 显示覆盖 | `partial`：coincident/horizontal/vertical/parallel/perpendicular/equal/midpoint/tangent/concentric/fix + normal；`symmetric`/`curvature`/`flow`/`pierce` 跳过；无 dimension glyph、无 relation glyph | `internal/sketch-v2-constraint-glyphs.ts:119-132,696-739`；`hooks/useSketchV2ConstraintGlyphs.ts:23-56`；viewer `sketch-constraint-glyphs-decoration.ts:32-45` | `VITE_SKETCH_V2_MODE≠off` + `showConstraints` | `sketch-v2-constraint-glyphs.test.ts` 45（`C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE`）；无真栈 | viewer 既有 `mirror`/`offset` 等 kind（`sketch-constraint-glyphs-decoration.ts:32-45`），v1 builder 是否全部接线需复核；viewer **无** symmetric kind；v1 无 relation-owned 概念 | Onshape 15 手动约束 + 自动生成；symmetric/curvature/flow/pierce 均有工具/图标（`ps-sketch.md:208-234`） |
| 尺寸标注显示（11 子族） | `implemented (default-off, unit/jsdom)`：10/11 投影（horizontal/vertical/minimumDistance/angle/diameter/radius/arcLength/splinePoint/centerline/conicRho）；`sketchToPlane` 因 design read 无已解析外部平面而跳过；arcLength/conicRho 复用 radial 引线（非 Onshape 曲线尺寸线/专用 rho 标注） | `internal/sketch-v2-dimensions.ts:1039-1071,1153-1199`；`hooks/useSketchV2Dimensions.ts:23-70`；`components/PartStudioCanvas.tsx:505-528` | `VITE_SKETCH_V2_MODE≠off` + `showConstraints`；Phase A/B 再叠加对应 flag | `sketch-v2-dimensions.test.ts` 40（显示切片）→ 51（后续驱动/表达式）；`C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE`；**无真栈** | v1 尺寸标注由 `useSketchAnnotations` 从 `SketchDto` 生成，支持 showExpressions 开关；v1 有无 arcLength/rho 专用样式未逐项验证 | Onshape 尺寸子族（水平/垂直/最短/角度/直径/半径/弧长/样条点/草图-平面/中心线）与驱动/从动显示（`ps-sketch.md:188-206`）；Show expressions 70 字符上限（`ps-sketch.md:130`） |
| 尺寸创建工具子族 | `partial`：创建 7 子族（horizontal/vertical/minimumDistance/angle/diameter/radius/conicRho）；arcLength/splinePoint/centerline/sketchToPlane 未暴露；单线 length 无对应 shared 子族 | `tools/sketch/sketch-dimension-v2-logic.ts`；`tools/sketch/SketchDimensionTool.ts`；`internal/sketch-v2-dimension-pick.ts:163-198` | `VITE_SKETCH_V2_EDITOR=enforce` + `MODE≠off` | `C2-W07-DIMENSION-TOOLS-V2-EVIDENCE`：pick 8 + logic 20 + tool 13 + popup 21（当时）；**无真栈/solver 映射** | v1 统一尺寸工具 + 旧 trio；v1 支持距/角/半径/直径/长度等 | Onshape 尺寸工具类型与选择顺序（`ps-sketch.md:191-202`）；负值允许/不允许清单（`:205`） |
| 尺寸表达式输入/显示（Phase A） | `implemented (default-off, unit/jsdom)`：值弹层表达式/清除、`ƒ` 前缀、表达式气泡；driven 永不带表达式；`Show expressions` store 开关**未接线**，enforce 恒显示；70 字符截断未做 | `internal/sketch-v2-dimension-expression.ts:258-269`；`internal/sketch-v2-dimensions.ts:1104-1143`；`components/SketchValuePopup.tsx`；`components/PartStudioCanvas.tsx:505-528` | `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce` + 既有 editor/mode 写门 | shared 64/2241、私有 394、web 182（`V2-SKETCH-DIMENSION-EXPRESSIONS-{PHASE-A,WEB}-EVIDENCE`）；**无真栈 UI** | v1 表达式已存在（`SketchValuePopup`/变量补全）；v1 的 Show expressions 开关工作 | Onshape `Show expressions`、`=#`/`#` 变量、表达式最大 70 字符（`ps-sketch.md:100,129-130`） |
| driven/reference 显示与切换（Phase B） | `implemented (default-off, unit/jsdom)`：右键 driving↔driven、driven 标签有匹配 output 显示 solved，否则 nominal + ` (ref)`；viewer 无 driven 浅灰样式位 | `internal/sketch-v2-driven-dimension.ts:122-218`；`internal/sketch-v2-dimensions.ts:413-447,1166-1195`；`components/SketchV2DimensionEditor.tsx:236-275,582-633` | `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce` + editor/mode；solved 文本另需 `OUTPUT_UI=enforce` | `sketch-v2-driven-dimension.test.ts` 15；`C2-W02-DRIVEN-DIMENSION-UI-EVIDENCE`（web 246/4525 当时）；`R-SKETCH-16`（web 248/4560 当时）；**无真栈** | v1 有 driven 数值语义（driven 标签用几何实测值）与右键切换；v1 是否有 driven 浅灰样式位需复核（v2 annotation 当前无样式位） | Onshape 默认 driving；driven 浅灰不可编辑；过定义新尺寸自动 driven；右键切换（`ps-sketch.md:204`；`foundations.md:300`） |
| 尺寸样式 / 负值 / 分支 / 放置 | `partial`：自动布局、无拖放/持久 placement；角度 branch 由工具推断，无 UI 切换；负值/方向翻转未实现；无 Add comment | `internal/sketch-v2-dimensions.ts:835-866`（branch）；`internal/sketch-v2-dimension-edit.ts:236-253`（值域） | 同上 | 显示/工具单测覆盖 branch acute/obtuse；无负值/拖放用例 | v1 有尺寸编辑器/值弹层；负值/拖放未见完整实现 | Onshape 负值允许/不允许清单、尺寸拖放/象限（`ps-sketch.md:190,198,203-205`） |
| auto-driven / 变量传播 | `missing` / `blocked-decision`：Phase C/D 未做；私有变量写当前整 op 拒收（漂移守卫），不传播 | 设计文档 `V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md` §3.5/§3.9；证据 Phase A §4 | 无 | 无 | v1 有显式 driven 切换/数值语义；是否“过定义自动转 driven”本次未确认（不在 v1 代码阅读范围） | Onshape 新尺寸过定义自动 driven（`ps-sketch.md:204`）；DQ-11/DQ-12 |

### 2.4 Region / DOF / 诊断 / 关系（Region / DOF / Diagnostics / Relations）

| 能力 | v2 现状 | 关键文件 | flag / gate | 测试 / 证据 | v1 对照 | Onshape basis |
|---|---|---|---|---|---|---|
| 活动草图 Region 填充 / 闭环状态显示 | `missing` / `blocked-decision`：v2 装饰不传 `regionFills`（`useSketchV2Decorations.ts:65-69` 只传 curves/controlPoints）；output 只在特征对话框/driven 标签消费；无 open-loop/profile 状态 | `hooks/useSketchV2Decorations.ts`；`internal/sketch-curves.ts:268-299`（v1 填充）；viewer `sketch-curves-decoration.ts:213-252`（已有 fill 能力，未被 v2 使用）；`internal/sketch-v2-output-ui.ts:304-357` | 无 v2 region display flag | 无 | v1 活动草图 Region 灰色填充来自 `getSketch().regions`（`useSketchCurveDecorations.ts:88-94`）；FeatureDialog v1 面域 chips | Onshape 闭合草图填充 `#E3E6E9`（`foundations.md:294`）；Profile inspector 列开口环（`ps-sketch.md:245`）；SK-G03 `not-collected` |
| RegionRef / hole / upToVertex 持久消费 | `implemented (default-off, 私有/部分真栈)`：extrude/revolve/boolean/loft/sweep/hole/upToVertex；严格 pin/signature；stale 零写 | `internal/sketch-v2-output-ui.ts:1095-1162,1414-1535,1574-1735`；`dialogs/FeatureDialog.tsx:3459-3530` | `VITE_SKETCH_V2_OUTPUT_UI=enforce`；私有 `SKETCH_V2_FEATURE_CONSUME=on`；各草图工具/特征门 | `C3-V2-REGION-REF-SELECTION` 私有 23/15 + 隔离真栈 70/70；`C3-V2-HOLE-VARIANTS-PICK-UI-E2E` 6 cells×3；`V2-SKETCH-EXTRUDE-UI-E2E` 1 链；extrude UI e2e 不含 Region 选择 UI | v1 `regions`/`regionIndex` 数字下标；FeatureDialog v1 | Onshape 面域选择、自动全选（`ps-sketch.md:133`；`ps-core.md:119`） |
| DOF / Constraint manager / Profile inspector / 冲突面板 | `missing` / `blocked-decision`：v2 无 DOF 数值、无状态色、无 manager、无 inspector、无冲突/冗余定位；FeatureDialog/HoleDialog 只把 `output-unavailable` 的 `under-constrained` 作为提交前 fail-closed 原因 | `components/SketchV2DesignReadout.tsx:47-135`（仅计数）；`dialogs/FeatureDialog.tsx:3040-3050`；`dialogs/HoleDialog.tsx:665-675`；shared `modeling/sketch-ir.ts:7318-7379`（`SketchSolveResult.dof` 存在但无公共读 RPC）；`:8001-8008`（`SketchOutputValidity` 只有 solveStatus） | 无；`AIRR-P1A-S4-DIAGNOSTICS` 条件批准、C1/C5 未满足；需诊断码/状态源 ADR | 无 v2 测试；v1 仅颜色状态、无 manager；`SK-G01..G04` `not-collected` | v1：颜色状态 + 无 manager/inspector（`AIRR-P1A-S4-DIAGNOSTICS` §现状 `:58-62`） | Onshape 状态色 + Constraint manager Type/Mode/Status + Profile inspector + Errors（`ps-sketch.md:95-96,234-245`；`foundations.md:294`） |
| 求解诊断显示 | `partial` / `blocked-decision`：v2 设计读面无 `diagnostics` 字段（`LubanFeatureRpcInterface.ts:1901-1909`）；`getSketchV2Output` 的 validity/diagnostics 只用于下游 fail-closed，不进入草图视口 | 同上；`internal/sketch-v2-dimensions.ts:413-447`；`internal/sketch-v2-output-ui.ts:154-210` | 无 | `C3-V2-OUTPUT-*` 覆盖输出读面；无诊断显示 | v1 有 solve status 颜色；无完整诊断面板 | Onshape Errors/Constraint manager；SK-G04 `not-collected` |
| 关系产品显示 / 过滤 / skipped / out-of-grid | `partial` / in flux：display builder 不读 `entity.origin` 或 `editRelations` 实例账本；生成实体若仍在 `entities` 中会被当普通曲线显示；`skipped`/`tombstoned`/`countInRange:false` 无视觉区分；pick/Delete 无前置过滤；Pattern UI 正被并发构建 | `internal/sketch-v2-display.ts:432-503`（未读 origin/ledger）；`internal/sketch-v2-pick.ts`；shared `modeling/sketch-relations.ts:36-70`（ledger 规则）、`:149-152`（state）、`:130-146`（kinds）；`tools/sketch/sketch-pattern-relation-v2-logic.ts`（in flux） | Mirror 由工作树 `VITE_SKETCH_V2_RELATIONS=enforce` 门控（默认 off）；Pattern UI flag 解析在 flux | `R-SKETCH-RELATIONS-SHARED-MIRROR`（shared 70/2428）、`-PRIVATE-MIRROR`（21/21）、`-WEB-MIRROR`（17/17）、`-MIRROR-UI-E2E`（3/3×3）；`R-SKETCH-RELATIONS-PATTERN-SHARED` 明确无 Web/UI；Pattern UI 证据未落 | v1 Mirror/Pattern 是独立几何副本 + 数字 id；无 relation ledger/skip 语义 | Onshape 线性/圆周阵列实例、删除实例留空、Edit pattern、`>10` 预览截断；Mirror 即时求解（`ps-sketch.md:183-185`） |
| 关系 glyph / 标注显示 | `missing` / `blocked-decision`：viewer 有 `mirror`/`offset` glyph kind，但 v2 builder 从不产出；relation 无 glyph/annotation；symmetric 无 viewer kind | viewer `sketch-constraint-glyphs-decoration.ts:32-45`；`internal/sketch-v2-constraint-glyphs.ts:119-132` | 无 | 无 | v1 有 mirror glyph kind（是否接线待查）；v1 无 relation-owned 语义 | Onshape selected constraint/related entities 高亮、镜像 glyph（`ps-sketch.md:233-234`） |
| 状态读数（光标点/长度） | `missing`（v2 无）；`SketchStatusReadoutLive` 仅在 `sketchActive && !v2Active` 渲染 | `components/PartStudioCanvas.tsx:2291-2298`；`components/SketchStatusReadout.tsx` | v1 only | v1 e2e 有 `sketch-status-point`；v2 无 | v1 有右下角光标世界点/长度/半径读数 | Onshape 状态栏细节未在语料中明确 → `not-collected` |
| 设计状态文案（只读声明） | `contradiction`：`SketchV2DesignReadout` 在 enforce 下仍固定 “read-only / writes are not enabled” | `components/SketchV2DesignReadout.tsx:95-117`；`locales/{zh-CN,en}/part-studio.json:1497-1501`；测试 `SketchV2DesignReadout.test.tsx` 断言“只读” | `VITE_SKETCH_V2_MODE` | 组件测试 4；无 enforce editor 文案用例 | v1 无此面板 | Onshape Sketch 对话框/Show constraints 文案；非 1:1 |

### 2.5 flag / 门控矩阵（与显示/拾取直接相关）

| flag | 值 | 缺省 | 影响本审计的哪些能力 | 代码/证据 |
|---|---|---|---|---|
| `VITE_SKETCH_V2_MODE` | `off|shadow|enforce` | off（非法 fail-closed） | v2 design read、曲线/顶点显示、picker、glyph/尺寸显示与选择 | `internal/sketch-v2-readsurface.ts:74-89`；`AIRR-P1A-V2-DISPLAY-PICK` |
| `VITE_SKETCH_V2_EDITOR` | `off|shadow|enforce` | off | v2 写、拖拽/Delete、glyph/dimension 标签拾取与编辑 | `internal/sketch-v2-editor.ts:108-129` |
| `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` | `off|enforce` | off | 表达式输入/`ƒ`/气泡（不是第二写门） | `internal/sketch-v2-dimension-expression.ts:63-77` |
| `VITE_SKETCH_V2_DRIVEN_DIMENSIONS` | `off|enforce` | off | driven 右键切换、nominal+`(ref)`/solved 显示 | `internal/sketch-v2-driven-dimension.ts:68-82` |
| `VITE_SKETCH_V2_OUTPUT_UI` | `off|enforce` | off | FeatureDialog/HoleDialog v2 output/regionRefs/hole/UV；driven solved 读取的前置门 | `internal/sketch-v2-output-ui.ts:129-146`；`hooks/useSketchSystem.ts:593-615` |
| `VITE_SKETCH_V2_CANVAS_PICK` | `off|enforce` | off | Hole 孔位 / upToVertex 端点画布拾取（不是第二选择权威） | `internal/sketch-v2-canvas-pick.ts:88-107` |
| `VITE_SKETCH_V2_RELATIONS` | `off|enforce` | off | Mirror（已实现）/Pattern（in flux）关系 UI | `tools/sketch/sketch-mirror-relation-v2-logic.ts`；Pattern 逻辑 in flux |
| `VITE_SKETCH_V2_MIGRATION_UI` / `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE` | `off|enforce` | off | 不在本审计显示/拾取范围（迁移/编辑工具） | 相关证据文档 |

私有/后端相关门（只列影响显示证据的）：
`RPC_SKETCH_V2_MODE`、`SKETCH_V2_SOLVER_MODE`、`SKETCH_V2_OUTPUT_MODE`、
`SKETCH_V2_OUTPUT_RPC`、`SKETCH_V2_FEATURE_CONSUME`、`SKETCH_V2_DIMENSION_EXPRESSION`、
`SKETCH_V2_SHARED_VERTEX_REGIONS`、`SKETCH_V2_DELETE`，均默认 off；真栈证据只在
隔离栈/测试构建 enforce。

---

## 3. 排序缺口清单（Ranked gaps）

排序依据：对 B1-02 对等声明的阻塞程度 × 用户可见性 × 是否可立即做 default-off 切片。
每项给出类型、现状、**最小 default-off 切片**、所需证据。

### G-01 DOF / 约束状态显示（SK-G01，含颜色 + 数值/状态）
- **类型：blocked-decision**（部分 blocked-evidence）。
- **现状**：v2 `designNominal` 不读 solve 状态；草图视口无蓝/黑/红；无 DOF 文本；
  无 Constraint manager/Profile inspector/冲突定位。`SketchSolveResult.dof` 在 shared
  存在（`sketch-ir.ts:7378`），但没有公共读 RPC；`getSketchV2Output.validity` 只有
  `solveStatus`（`:8001-8008`），且只有存储 output 时可得。
- **为何不是 READY**：`AIRR-P1A-S4-DIAGNOSTICS` 条件批准且要求诊断码/状态源 ADR
  （`:14-35`），C1（W0-A SK-G01..G04 live）与 C5（实现级 ADR）未满足；DQ-17（S3
  C1–C6）也相关。
- **最小 default-off 切片（仅“状态 badge”，不是完整 DOF 面板）**：
  1. `hooks/useSketchSystem.ts` 复用现有只读 `getSketchV2Output` 读取（不新增 RPC），
     把 `validity.solveStatus` 与 unavailable reason 放入 `SketchV2DesignView`/新只读
     字段；门 = `VITE_SKETCH_V2_OUTPUT_UI=enforce` + 新
     `VITE_SKETCH_V2_SOLVE_STATUS=off|enforce`（缺省 off）。
  2. `SketchV2DesignReadout` 显示 `solved | under-constrained | failed/over |
     unavailable(missing/stale/…)` 的 locale-neutral 状态；不改曲线颜色。
  3. 测试：`sketch-v2-output-ui.test.ts`（validity 映射）、
     `useSketchSystem.sketch-v2.test.ts`（门/缓存/失败记忆）、
     `SketchV2DesignReadout.test.tsx`（状态 badge）；真栈：一个已存储
     under-constrained output 的草图 + 一个 solved 矩形草图。
  - 限制：没有 stored output 时只能显示 unavailable，不是真实 DOF；完整 SK-G01 仍需
    诊断 RPC。
- **完整切片（后续）**：S3-03 诊断 RPC（dof/冲突/冗余/失败约束）+ viewer 状态色
  （复用 `SketchCurvesDecoration.constraintState` 但需 v2 solved 状态模式）+
  Constraint manager。证据：W0-A SK-G01..G04 accepted、真栈 oracle。
- **依赖**：DQ-17、AIRR-P1A-S4-DIAGNOSTICS C1/C5。

### G-02 活动草图 Region 填充 / 闭环状态显示（SK-G03 的显示部分）
- **类型：blocked-decision**。
- **现状**：v1 用 `getSketch().regions` 画 evenodd 灰填充；viewer 的
  `SketchCurvesDecoration` 已支持 `regionFills`，但 v2 hook 不传。v2 output view 有
  `regions[]`（area/loops/boundaryAvailable），只在特征对话框使用。
- **为何阻塞**：AIRR-P1A-V2-DISPLAY-PICK §2 明确 “不显示 solved 坐标/DOF/冲突/Region；
  Region 显示需另立 ADR/RPC”；DQ-13 映射 shared-vertex/merge Region ADR。另需处理
  stale/under-constrained 不得伪填充。
- **最小 default-off 切片**：
  1. 新 `VITE_SKETCH_V2_REGION_DISPLAY=off|enforce` + 既有 `OUTPUT_UI=enforce`；
  2. `useSketchSystem`（或新 hook）对活动 v2 草图读取严格 `getSketchV2Output`，
     `buildSketchV2OutputView` 的 `previewRegions`/loop 采样 → 世界折线；
  3. `useSketchV2Decorations` 把 `regionFills` 传给现有 viewer（不新增渲染管线）；
  4. stale/pins 变化/非 solved → 不画填充 + 稳定诊断，不静默画旧边界；
  5. 测试：output view → fill 纯函数、host 门/缓存、jsdom fill 传递；真栈 solved
     矩形可见填充、under-constrained 无填充/零写。
- **证据**：真栈（隔离）+ 与 output record 对拍；完整 SK-G03 还需 Profile inspector。

### G-03 Region 多选 UI / 画布 Region 拾取的真栈证据与实现
- **类型：partial + blocked-evidence**。
- **现状**：`regionRefs` 载荷/严格校验/默认全选已实现；`FeatureDialog` 有 chips；
  画布拾取只覆盖 Hole 圆心/upToVertex 端点；`V2-SKETCH-EXTRUDE-UI-E2E` 明确不含
  Region 选择 UI；`C3-V2-REGION-REF-SELECTION` 无浏览器证据。
- **最小 default-off 切片**：
  1. 复用 `useSketchV2CanvasPick`，新增 region 候选：从 `SketchV2OutputView.regions`
     的 `loops`/`previewRegions` 采样边界构造点击判定（点在多边形内；孔环 evenodd），
     命中映射到既有 `regionIndex` 键；只更新对话框本地 `selectedRegions`，
     **不写** `store.canvas.selection`/selectionSet；门 = 既有
     `VITE_SKETCH_V2_CANVAS_PICK=enforce`。
  2. 多选：Ctrl/Shift 切换，或沿用 chips 勾选；空选择/越界仍走
     `web-sketch-v2-output/region-selection-invalid` 零写。
  3. 测试：`sketch-v2-canvas-pick.test.ts`（region 命中/孔环/空白/stale）+
     FeatureDialog jsdom（选中集合 → `regionRefs` 精确）；真栈两不相交圆：默认全选
     10π，取消一个/画布只点一个 → 5π，stale 零写（复用 C3 70/70 的 fixture）。
- **证据**：新的 Region 选择 UI e2e + 现有私有 70/70 载荷对拍。

### G-04 solved 几何显示（曲线/顶点，不只尺寸文本）
- **类型：blocked-decision**。
- **现状**：v2 视口只显示设计 nominal；`getSketchV2Output` 有 solved entities/vertices
  但只用于 driven 尺寸测量和特征对话框；AIRR 明确 nominal-only。
- **最小 default-off 切片**：
  1. 新 `VITE_SKETCH_V2_SOLVED_DISPLAY=off|enforce` + `OUTPUT_UI=enforce`；
  2. 对活动草图按 design head 读取严格 output（复用 useSketchSystem 的缓存/失败记忆），
     solved output 的 `entities/vertices` → display model 兼容曲线，或在 nominal 上
     叠加半透明 solved 线（Onshape 行为需 live 证据决定）；
  3. 严格 pin（sketchRevision/designHash/outputRevision/validity solved+eligible）；
     stale/不可用回退 nominal 且给稳定标记，**绝不**把 solved 写回 design/params；
  4. 测试：纯 pin/降级、jsdom 叠加；真栈 solved 矩形 + stale/under 负例。
- **依赖**：新 ADR（AIRR 明说 solved/Region 显示需另立 ADR/RPC）；DQ-01/02（若加 RPC）。

### G-05 剩余尺寸子族（创建 + sketchToPlane 显示 + 专用样式）
- **类型：blocked-decision（R-SKETCH-21）+ blocked-evidence（solver 映射）**。
- **现状**：显示 10/11（sketchToPlane 跳过）；创建 7/11（arcLength/splinePoint/
  centerline/sketchToPlane 无）；arcLength 复用 radial、conicRho 复用 radial 带圆心十字；
  Onshape 的曲线尺寸线/负值/方向/分支 UI 未实现。
- **最小 default-off 切片（按风险从低到高）**：
  1. `splinePoint`/`centerline`：工具推断 + `createConstraint` 载荷；先补私有
     solver conformance（StandaloneDb/真栈），再开 UI；测试 pick/logic/tool + 真栈。
  2. `arcLength`：单 arc + 放置推断（需明确的 UI 模式，不能与 radius 静默混淆）；
     shared 契约已支持；私有 solver 支持未验证，先做 conformance。
  3. `sketchToPlane`：需要已解析外部平面（external refs，DQ-07）；显示/创建都阻塞。
  4. viewer 专用 `curvedLength`/rho leader kind：需 live 证据 + viewer 测试。
- **证据**：W0-A SK-D05..D08 accepted；真栈尺寸/几何一致。

### G-06 关系产品显示/拾取过滤（skipped / out-of-grid / stale ledger）
- **类型：partial**（Pattern UI in flux；决策部分 DQ-06）。
- **现状**：`editRelations` 是 additive design 事实；生成实体 `origin:"relation"`；
  ledger `state=active|skipped|tombstoned`，pattern out-of-range active 记录仍可能有
  生成实体；display builder 完全不读 origin/ledger，picker/Delete 也不过滤。
- **最小 default-off 切片**：
  1. 在 `sketch-v2-display.ts` 读取 `definition.editRelations`，构造
     active+inRange 生成实体/顶点集合；非 active/out-of-grid 不画或画稳定“skipped”
     诊断标记（不得假装不存在）；
  2. `sketch-v2-pick.ts` 对非 active/out-of-range 产品返回稳定 issue（不选中、
     不 Delete）；选择条目仍用 canonical ID；
  3. 门 = `VITE_SKETCH_V2_RELATIONS=enforce`（与 Mirror/Pattern 一致）；
  4. 测试：合成 design（mirror + skipped + count-shrink out-of-grid）纯函数；
     Mirror e2e 回归；Pattern UI 落地后补 Pattern。
- **依赖**：DQ-06 relations ADR 明确 skip/out-of-grid 的 UI/操作语义；并发 Pattern
  UI 可能已经触及这些文件，需合并时对账。

### G-07 非活动 v2 草图显示
- **类型：missing / blocked-decision（读投影 + 性能）**。
- **现状**：v1 树 params 转换器跳过 v2 行；v2 装饰仅活动草图；退出草图后 v2 草图曲线
  消失。Onshape 建模态显示所有草图。
- **最小 default-off 切片**：
  1. 会话内方案：退出草图时保留最后一个 `SketchV2DisplayModel`，以灰色 inactive
     样式显示（无 RPC、无拾取）；换设计头/文档即失效；
  2. 完整方案：新 `VITE_SKETCH_V2_INACTIVE_DISPLAY=off|enforce`，对树中可见 v2 草图
     行按需 `getSketchDesign`（并发上限/缓存/失败记忆），只画灰线、不可拾取；
  3. 测试：纯缓存/失效、jsdom 挂载；真栈退出草图后曲线仍可见、冷开不误显示。
- **依赖**：S7/读投影（DQ-19）；性能/请求数需决定。

### G-08 显示开关与样式（Show expressions / Show dimensions / driven 灰色）
- **类型：partial**（开关接线可立即做；样式 blocked-evidence）。
- **现状**：`showConstraints` 同时 gate v2 glyph + 尺寸；`showExpressions` store 开关
  只接 v1；v2 表达式显示受 flag 控制、恒显示；无 Show dimensions；driven 只有文本
  ` (ref)`，无浅灰样式。
- **最小 default-off 切片**：
  1. `PartStudioCanvas.tsx:505-528` 把 `showExpressionsForSketch` 传入 v2
     `showExpressions`（off 时既有 flag 行为不变；enforce 下开关生效）；
  2. 新增 store `showDimensions`（或复用现有开关语义）分离 glyph/尺寸 gate；
     `SketchDialog` 增加对应 checkbox（Onshape 有 Show dimensions 命令，但 Help 未给
     草图对话框 checkbox → 先按现有 v1 “Show constraints”语义扩展，需 live 复核）；
  3. driven 样式：viewer annotation 增 additive `style?: 'driving'|'driven'` 位，
     web 传 driven；viewer 画浅灰；需 viewer 测试 + live 像素证据（DQ-32）。
- **证据**：jsdom 开关；真栈截图；viewer 视觉基线。

### G-09 glyph 覆盖 / 交互（symmetric、curvature/flow/pierce、relation glyph、拖动）
- **类型：blocked-evidence（live/viewer kind）+ blocked-decision（关系）**。
- **现状**：10 个非尺寸 kind + normal；symmetric 无 viewer kind；curvature/flow/pierce
  无 kind；mirror/offset kind 存在但 v2 不产；glyph 不可拖动；无 problem/红底状态。
- **最小 default-off 切片**：
  1. 先采集 Onshape live：symmetric/curvature/flow/pierce/relation glyph 的形状、锚点、
     拖动/删除行为（SK-K12/K14/K15/K11）；未采不实现；
  2. symmetric：viewer 新 kind + builder 三 binding 锚点 + 测试；需 live 证据；
  3. relation glyph：DQ-06 明确 mirror/pattern glyph 语义后再做；
  4. glyph 拖动：显示层偏移缓存（不写 params），需 live + 交互证据；不是第二选择权威。
- **证据**：W0-A accepted；viewer live 像素。

### G-10 picker 交互对等（框选 / 右键 / 构造切换 / Extrude/Revolve / 复制粘贴）
- **类型：missing**（其中“构造切换”部分 blocked-decision）。
- **现状**：v2 picker 只有 hover/click/Ctrl；无框选/右键菜单/构造切换/Extrude/Revolve/
  copy/paste/Transform；v1 picker 有这些入口。
- **最小 default-off 切片**：
  1. 框选：`SketchV2EntityPicker` 屏幕矩形 vs display 折线/顶点命中的纯函数，
     写同一 `store.canvas.selection`；editor gate；测试纯命中 + jsdom + 真栈框选/
     Delete/undo；
  2. 只读右键菜单：Extrude/Revolve/缩放等复用既有宿主回调；不新增写通道；
  3. 构造切换：v2 `updateEntity` 只改 geometry，不改 `class`；需要 shared op/契约
     决策（blocked-decision），不在本切片。
  4. 复制/粘贴：v2 无 copy/paste 契约（DQ-09），blocked-decision。
- **证据**：真栈 UI + 零写/undo。

### G-11 颜色 / 外观 / 图层与视觉基线
- **类型：blocked-evidence / blocked-decision**。
- **现状**：v2 固定中性色；无 per-sketch/curve appearance；无图层；选择/悬停色为
  web overlay 固定值；无视觉基线。
- **最小 default-off 切片**：不建议先做 UI。先按 DQ-32 采 live 基线（草图三色、
  选中/悬停、尺寸选中、填充、driven 灰），再决定是否需要 shared display style
  （若持久化则为契约变更，ADR/CCB）。
- **证据**：W0-C/DQ-32 基线；live 像素。

### G-12 状态读数 / display issue 可见性
- **类型：partial（状态文案为实际矛盾）**。
- **现状**：v2 无光标点/长度读数（v1 有）；display issue 只写 data 属性；设计
  readout 在 enforce 下仍写 “writes are not enabled”。
- **最小 default-off 切片**：
  1. 复用 `SketchStatusReadoutLive`，v2 active 时给光标点（世界/草图局部）与选中
     曲线/顶点长度/半径读数；数据来自同一 display model/selection，不新增 RPC；
  2. `SketchV2DesignReadout` 根据 `sketchV2EditorMode` 区分 “design facts (read-only
     projection)” 与 “writes enabled (default-off slice)”，删除不实文案；
  3. display issue 以稳定 code 列表显示（可折叠），不改变几何。
- **证据**：jsdom + 真栈 UI；文案修正需 zh/en 同步。

---

## 4. 风险与架构注意事项

1. **单一选择权威**：v2 曲线/顶点/约束选择只写 `store.canvas.selection`
   （`internal/sketch-v2-selection.ts:82-109`；`internal/selection-authority.ts:38-54`）；
   `connection.selectionSet` 只投影 part 元素，v2 条目不进入（`selection-authority.ts:108-136`）。
   任何 Region 画布拾取/多选必须复用既有对话框本地选择或唯一选择权威，不得新增第二套
   选择状态；Hole/upToVertex 画布拾取已按“只回调既有候选键”设计
   （`internal/sketch-v2-canvas-pick.ts:10-22`），是正确先例。
2. **不新增第二套预览/拾取管线**：v2 拾取是 window-capture overlay
   （`SketchV2EntityPicker`），不是 iTwin 工具；Trim/Extend/Split 预览、拖拽预览都
   复用 `buildSketchV2DisplayModel`（`tools/sketch/sketch-v2-edit-tool-support.ts:132-212`）。
   glyph/尺寸命中复用 viewer 的纯布局函数（`layoutSketchConstraintGlyphs`/
   `layoutSketchDimensions`），不得在 web 复制第二份布局/标注计算。
3. **P0-06 display-only projection**：所有 v2 display/glyph/dimension builder 都是
   纯函数/只读（`sketch-v2-display.ts` 头注 `:1-21`；`sketch-v2-dimensions.ts` 头注
   `:1-56`；`sketch-v2-constraint-glyphs.ts:1-32`）。任何 solved/Region/DOF 显示切片
   必须继续保持“只从 design/output 读、不写 params/BIS、不把 solved 坐标反抄设计”；
   output pin 不匹配必须回退 nominal 或 fail-closed。
4. **default-off gate 叠加**：显示面至少 `VITE_SKETCH_V2_MODE≠off`；写/编辑面再叠加
   `VITE_SKETCH_V2_EDITOR=enforce`；表达式/driven/output/canvas pick 各自有独立门。
   新切片必须复用既有门，不得把 `VITE_SKETCH_V2_MODE` 当成写门，也不得新增第二套
   写门/求值器/undo 状态机（各证据文档均声明）。
5. **真栈证据要求**：P1-06/`CLAUDE.md` 明确“触碰 iModel/RPC/schema/工具事务的改动
   不得用 jsdom-only 宣称完成”。当前 glyph/尺寸/表达式/driven/Region 多选只有
   unit/jsdom；真栈 UI 必须覆盖真实 pointer、viewport 投影、undo/redo、冷开、失败零写。
6. **viewer 是显示事实的一部分**：`SketchCurvesDecoration` / `SketchConstraintGlyphsDecoration` /
   `SketchDimensionsDecoration` 已有 fill/highlight/control point/glyph/dimension 能力；
   v2 显示切片应优先复用，不要另造 canvas overlay。新增 annotation style/kind 属 viewer
   源码变更，需 viewer 测试 + live 像素证据（DQ-32）。
7. **关系账本耦合**：relation-owned 生成实体由 `editRelations` ledger 唯一拥有
   （`sketch-relations.ts:36-70`）；显示/pick/Delete 不读 ledger 会产生“可见但不可操作”
   或“已 skip 仍显示”的假状态。Pattern UI 正在并发实现，合并时必须按 ledger 规则
   对账，不得用数组下标/坐标反推实例身份。
8. **非活动草图显示的性能/会话**：为每个 v2 树行发 `getSketchDesign` 会扩大 RPC 面，
   必须在会话隔离/读租约/缓存/失败记忆下设计；不得在读取路径触发 solve/rebuild 或写事务。
9. **overlay 命中优先级**：标签 > glyph > 实体/空白（`SketchV2DimensionEditor.tsx:303-316,
   456-511`）；新增 Region/状态层必须沿用同一指针监听/让位规则，避免双触发。
10. **dialogs 的 Region/孔位选择是表单本地状态**：不是画布选择权威；这符合既有
    FeatureDialog 语义，但若未来要把 Region 选择提升为跨对话框/持久选择，必须走
    S7/选择权威决策，不得直接把 dialog state 塞进 store.canvas.selection。

---

## 5. 与现有证据/声明的差异（contradictions / status drift）

> 以下不是“证据造假”，而是**时点漂移/口径不一致**；审计只指出需要主会话在集成时
> 对账的文本。

| 现有文档/声明 | 当前工作树事实 | 影响/建议 |
|---|---|---|
| `SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md:162` “v2 尺寸/约束 UI、glyph、DOF/Region 显示未完成” | 工作树已默认 off 实现 v2 非尺寸 glyph 显示/拾取/Delete、尺寸显示/创建/内联编辑/driven/表达式；DOF/Region 显示仍缺 | 状态行落后于 2026-12-09 之后的 C2-W06/W07/C2-W02 切片；集成时应更新为“glyph/尺寸默认 off 已实现；DOF/Region 未做” |
| `C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md` §8 “未接 viewer 尺寸拾取/双击编辑——v2 尺寸标注只画，不选中” | 后续 `C2-W02-DIMENSION-INLINE-EDIT-V2-EVIDENCE-2026-12-09.md` 已实现标签拾取/双击/编辑/Delete 选择；当前 `SketchV2DimensionEditor` 已挂载 | 该句是切片时点事实；引用时需注明已被后续切片扩展，避免误判为当前缺口 |
| `C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE-2026-12-09.md` §6 “未做 glyph 拾取/悬停高亮的新联动” | 后续 `C2-W06-CONSTRAINT-GLYPH-PICK-EVIDENCE-2026-12-09.md` 已实现 glyph 单击/Delete/悬停；当前代码可见 | 同上，时点漂移 |
| `C2-W07-DIMENSION-TOOLS-V2-EVIDENCE-2026-12-09.md` §4 “v2 标注仍只读显示，SketchDimensionEditor 在 v2 active 时不挂载” | 当前 `PartStudioCanvas.tsx:2027-2049` 在 enforce + showConstraints + canEdit 下挂载 `SketchV2DimensionEditor` | 同上 |
| `V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md` §4 “未跑：solved/Region/DOF、glyph/尺寸” | 仍准确：glyph/尺寸/表达式/driven/Region 无真栈 UI 证据 | 不能因后续出现 unit/jsdom 证据就当作 B01 已覆盖；真栈缺口仍在 |
| `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` R-SKETCH-24 “READY（部分）” | 该 view 级别状态没有逐个列出 G-01..G-12；DOF/Region 显示依赖 DQ-13/诊断 ADR/C1，属 blocked-decision | 建议主会话把 R-SKETCH-24 拆成“READY 子集（真栈/开关/关系过滤/状态文案）”与“BLOCKED-DECISION 子集（DOF/Region/solved/sketchToPlane）” |
| `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` §1.2 “relations Mirror 全栈…linear/circular pattern shared schema/展开” | 当前工作树有并发 Pattern relation UI 文件（`sketch-pattern-relation-v2-logic.ts`、`SketchPatternGizmo.tsx` 修改、测试），未落证据、in flux | 不要在集成时引用 Pattern UI 状态；以并发 agent 的最终证据为准 |
| `SketchV2DesignReadout` 文案 “只读：v2 草图写入未启用”（`locales/*/part-studio.json:1501`） | `VITE_SKETCH_V2_EDITOR=enforce` 下 v2 写/拖拽/Delete/尺寸编辑已可达 | 实际矛盾（P1-09 文档/状态真实）：建议改为 “design read-only projection” 或按 editor mode 显示；不要保留“写入未启用” |
| `V2-SKETCH-DIMENSION-EXPRESSIONS-WEB-EVIDENCE-2026-12-10.md` §6 “Show expressions 未接线” | 当前仍如此：v2 `showExpressions` 仅由 flag 决定，不读 store 开关 | 这是**仍然有效**的开放项，不是漂移 |
| `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` §1.3 的测试总数（web 249/4577 等） | 工作树仍在变化；本文未复跑 | 只作 2026-12-10 快照引用，不当作当前基线 |

---

## 6. 明确不宣称（non-claims）与开放问题

### 6.1 不宣称

- 本文**不是** R-SKETCH-24 完成、不是 B1-02 关闭、不是 C2/C5 完成、不是能力 full、
  不是 Onshape 1:1、不是产品可用、不是 Gate/Stage/release 证据。
- 不宣称 v2 显示/拾取/glyph/尺寸/Region/DOF 已对等；尤其不宣称 DOF/Region/solved
  显示存在或可用。
- 不宣称任何默认 off 切片已被 CCB 签收、已在 GitHub CI/托管 native 跑过、或已发布。
- 不宣称本文的静态计数是当前测试基线；未运行 app/e2e。
- 不评价并发 Pattern relation UI 的完成度/质量；相关文件 in flux。

### 6.2 开放问题（带 DQ）

1. **DQ-13**：shared-vertex/merge Region ADR 的范围是否包含“草图视口 Region 填充/
   闭环状态显示”，还是只覆盖 Region 身份/合并？决定 G-02 的切片边界。
2. **DQ-06**：relations ADR 对 relation-owned 产品的显示/拾取/Delete/skip/out-of-grid
   语义；决定 G-06/G-09。
3. **DQ-11 / DQ-12**：表达式 Phase B/D、driven 值来源、auto-driven；决定 G-01 的
   “状态来源”是否可复用 solver 诊断、以及 G-05 的子族优先级。
4. **DQ-17**：S3 C1–C6 条件关闭与 solver 产品化；决定 DOF/诊断 RPC、solver 黄金
   向量、Constraint manager 数据。
5. **DQ-31**：W0-A SK-G01..G04 / SK-D05..D08 live 采集与第二人复核；未 accepted
   前不能声明 DOF/Region/尺寸 1:1。
6. **DQ-32**：视觉/性能基线；决定 G-11 的颜色/图层/外观和 G-08 的 driven 浅灰样式。
7. **DQ-19**：S7 UI 框架（树/tabs/诊断/选择/预览）；决定 G-07 非活动草图投影和
   G-01 Constraint manager 的宿主形态。
8. **DQ-07**：external refs/Use/Pierce 路线；决定 `sketchToPlane` 显示/创建（G-05）。
9. **DQ-09**：Bezier/Midline/DXF/clipboard 政策；决定 bezier/polyline 显示与 G-10
   复制粘贴。
10. **DQ-10**：Text/font provider 与许可；决定 text 显示（G-03/2.1）。
11. **DQ-01/DQ-02**：任何新 RPC（solve status/诊断）必须先签 1.90 列车/配对发布。
12. **DQ-04 / R-SKETCH-25**：v1→v2 产品默认写路径翻转；不是本审计范围，但所有
    显示对等最终受它约束。
13. **产品问题（无 DQ）**：`showConstraints` 是否应同时控制尺寸（当前是），还是像
    Onshape 一样有独立 Show dimensions？Help 只给了右键 Show dimensions 命令
    （`ps-sketch.md:206`），未给草图对话框 checkbox 语义 → 需 live。
14. **产品问题（无 DQ）**：非活动 v2 草图是否必须像 v1/Onshape 一样可见？若必须，
    读投影/性能方案（G-07）需 S7/CCB 决策。
15. **产品问题（无 DQ）**：relation-owned 产品是否应可被尺寸/约束工具拾取？当前
    picker 不区分 origin/ledger，后端可能拒绝；需 DQ-06 + 真栈负例。
16. **产品问题（无 DQ）**：display model 的 `issues`（unsupported/invalid geometry）
    是否需要用户可见的错误指示，还是仅诊断数据属性？Onshape 有 Error Indicators
    （`foundations.md:300`），Need live/UX 决定。

---

## 7. 建议的最小执行顺序（仅建议，不是授权）

1. **先做不依赖决策的对等小项（default-off，真栈补齐）**：
   - G-12 状态文案修正 + v2 光标读数；
   - G-08 `showExpressions` 接线（先不做 driven 样式）；
   - G-03 Region 选择 UI 真栈证据（复用现有 `regionRefs` 载荷）；
   - G-06 关系产品 ledger 过滤（与并发 Pattern UI 合并对账）。
2. **再走决策门**：DQ-13/G-02 Region 显示、DQ-17+AIRR C1/C5/G-01 DOF、G-04 solved
   显示、G-05 子族、G-09 glyph 覆盖、G-10 构造切换、G-11 视觉基线。
3. **每一步都保持**：默认 off、单一选择权威、单一预览/拾取管线、P0-06 只读投影、
   真栈 UI + 零写/undo/冷开证据；不以 jsdom-only 宣称完成。

---

## 8. 本次审计触及的文件（只读）

本审计只新增本文档；未编辑任何其它文件，也未更新 `docs/README.md` 索引、总表、
契约冻结文件或证据索引（按任务要求由主会话集成）。引用/阅读的关键文件包括：

- Web：`internal/sketch-v2-display.ts`、`sketch-v2-pick.ts`、`sketch-v2-readsurface.ts`、
  `sketch-v2-selection.ts`、`sketch-v2-constraint-pick.ts`、`sketch-v2-dimension-pick.ts`、
  `sketch-v2-glyph-pick.ts`、`sketch-v2-constraint-glyphs.ts`、`sketch-v2-dimensions.ts`、
  `sketch-v2-dimension-edit.ts`、`sketch-v2-dimension-expression.ts`、
  `sketch-v2-driven-dimension.ts`、`sketch-v2-canvas-pick.ts`、`sketch-v2-output-ui.ts`、
  `sketch-v2-edit-tool-support.ts`、`sketch-v2-edit-tools.ts`、`sketch-v2-delete.ts`、
  `selection-authority.ts`、`sketch-curves.ts`；hooks `useSketchSystem.ts`、
  `useSketchV2Decorations.ts`、`useSketchV2ConstraintGlyphs.ts`、`useSketchV2Dimensions.ts`、
  `useSketchCurveDecorations.ts`；components `PartStudioCanvas.tsx`、
  `SketchV2EntityPicker.tsx`、`SketchV2DimensionEditor.tsx`、`SketchV2DesignReadout.tsx`、
  `SketchDialog.tsx`、`FeatureDialog.tsx`、`HoleDialog.tsx`；`tree/FeatureTree.tsx`。
- Viewer：`packages/viewer/src/viewport/decorations/sketch-curves-decoration.ts`、
  `sketch-constraint-glyphs-decoration.ts`、`selection/modeling-selection-adapter.ts`。
- Shared：`modeling/sketch-ir.ts`、`modeling/sketch-relations.ts`、
  `rpc/LubanFeatureRpcInterface.ts`（只读）。
- Docs：见开头来源；尤其 `PHASE-1-REMAINING-BACKLOG-2026-12-10.md`、
  `C5-V1-RETIREMENT-READINESS-2026-12-10.md`、`AIRR-P1A-V2-DISPLAY-PICK-2026-12-08.md`、
  `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08.md`、`OWNER-DECISION-QUEUE-2026-12-10.md`、
  `docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`、Onshape Help 分析
  `sections/ps-sketch.md`、`sections/foundations.md`、`sections/ps-core.md`、
  `sections/ps-advanced-mbd.md`，以及 2026-12-08..12-10 的 `*EVIDENCE-2026-12-*.md`。

---

> **再次声明：** 本文是只读审计，不是批准/证据/完成/能力声明；所有 v2 能力仍为
> 默认 off、未 CCB、未 release；Gate 不变（G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动）。

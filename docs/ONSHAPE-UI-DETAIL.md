# Onshape UI 功能详解（函数参数 + 界面设置 + 操作步骤）

| 项目 | 内容 |
|---|---|
| 版本 | v0.16（函数接口代码块 + 无对应函数/未展开字段显式标注；73 个工具截图（含 Sketch 工具栏）；与规范 v1.23 同步） |
| 日期 | 2026-12-07 |
| 范围 | 122 个 UI 接口 |
| 参数来源 | `functions.json`（feature/op）、规范 `*Target` |
| 操作来源 | `docs/reference/onshape/_raw/Content/...` 官方 Help 页面的 Steps/步骤列表 |
| UI 设置来源 | `live-evidence/*.json` 的 `data-parameter-id` 与文案；无 live 证据时用规范“参数与选项”表 |
| 截图 | `docs/architecture/images/<工具slug>.png`（如 `extrude.png`）；只截工具设置面板；没有时说明为画布内操作或未采集原因 |

> 已采集截图：`PartStudio/extrude`（extrude.png）、`PartStudio/revolve`（revolve.png）、`PartStudio/sweep`（sweep.png）、`PartStudio/loft`（loft.png）、`PartStudio/thicken`（thicken.png）、`PartStudio/fillet`（fillet.png）、`PartStudio/chamfer`（chamfer.png）、`PartStudio/draft`（draft.png）、`PartStudio/rib`（rib.png）、`PartStudio/shell`（shell.png）、`PartStudio/hole`（hole.png）、`PartStudio/external_thread`（externalThread.png）、`PartStudio/pattern`（pattern.png）、`PartStudio/mirror`（mirror.png）、`PartStudio/boolean`（boolean.png）、`PartStudio/split`（split.png）、`PartStudio/transform`（transform.png）、`PartStudio/plane`（plane.png）、`PartStudio/sheet_metal_model`（sheetMetalModel.png）、`PartStudio/delete_face`（delete_face.png）、`PartStudio/derived`（derived.png）、`PartStudio/enclose`（enclose.png）、`PartStudio/modify_fillet`（modify_fillet.png）、`PartStudio/move_boundary`（move_boundary.png）、`PartStudio/boundary_surface`（boundary_surface.png）、`PartStudio/composite_curve`（composite_curve.png）、`PartStudio/curve_pattern`（curve_pattern.png）、`PartStudio/3d_fit_spline`（3d_fit_spline.png）、`PartStudio/bridging_curve`（bridging_curve.png）、`PartStudio/constrained_surface`（constrained_surface.png）、`PartStudio/edit_curve`（edit_curve.png）、`PartStudio/fill`（fill.png）、`PartStudio/isoparametric_curve`（isoparametric_curve.png）、`PartStudio/mutual_trim`（mutual_trim.png）、`PartStudio/offset_curve`（offset_curve.png）、`PartStudio/offset_surface`（offset_surface.png）、`PartStudio/projected_curve`（projected_curve.png）、`PartStudio/ruled_surface`（ruled_surface.png）、`PartStudio/trim_curve`（trim_curve.png）、`PartStudio/composite_part`（composite_part.png）、`PartStudio/delete_part`（delete_part.png）、`PartStudio/face_blend`（face_blend.png）、`PartStudio/move_face`（move_face.png）、`PartStudio/replace_face`（replace_face.png）、`PartStudio/mate_connector`（mate_connector.png）、`PartStudio/query_variable`（query_variable.png）、`PartStudio/variable`（variable.png）、`PartStudio/isocline`（isocline.png）、`PartStudio/body_draft`（body_draft.png）、`PartStudio/tag`（tag.png）、`PartStudio/intersection_curve`（intersection_curve.png）、`PartStudio/helix`（helix.png）、`PartStudio/add_custom_features`（add_custom_features.png）、`PartStudio/cut_list`（cut_list.png）、`PartStudio/end_cap`（end_cap.png）、`PartStudio/finish_flex_pcb_model`（finish_flex_pcb_model.png）、`PartStudio/finish_sheet_metal_model`（finish_sheet_metal_model.png）、`PartStudio/flex_pcb_model`（flex_pcb_model.png）、`PartStudio/frame`（frame.png）、`PartStudio/frame_trim`（frame_trim.png）、`PartStudio/gusset`（gusset.png）、`PartStudio/sheet_metal_bend`（sheet_metal_bend.png）、`PartStudio/sheet_metal_bend_relief`（sheet_metal_bend_relief.png）、`PartStudio/sheet_metal_corner`（sheet_metal_corner.png）、`PartStudio/sheet_metal_corner_break`（sheet_metal_corner_break.png）、`PartStudio/sheet_metal_flange`（sheet_metal_flange.png）、`PartStudio/sheet_metal_form`（sheet_metal_form.png）、`PartStudio/sheet_metal_hem`（sheet_metal_hem.png）、`PartStudio/sheet_metal_jog`（sheet_metal_jog.png）、`PartStudio/sheet_metal_loft`（sheet_metal_loft.png）、`PartStudio/sheet_metal_make_joint`（sheet_metal_make_joint.png）、`PartStudio/sheet_metal_tab`（sheet_metal_tab.png）、`PartStudio/sheet_metal_table`（sheet_metal_table.png）。
> Sketch 工具以画布内直接操作为主，不提供单独截图；其余未采集的 Part Studio 对话框标注原因。
> 如果 Markdown 查看器不显示本地图片，请用浏览器打开 `ONSHAPE-UI-SCREENSHOTS.html`。

## Sketch 工具栏总览

![Sketch 工具栏](./images/sketch-toolbar.png)

> 草图实体/工具/约束大多是直接绘制或选择操作，没有像 Part Studio 特征那样的统一参数对话框；本图是 Sketch 编辑态的工具栏总览。

### 已采集截图文件

- `./images/extrude.png`（PartStudio/extrude）
- `./images/revolve.png`（PartStudio/revolve）
- `./images/sweep.png`（PartStudio/sweep）
- `./images/loft.png`（PartStudio/loft）
- `./images/thicken.png`（PartStudio/thicken）
- `./images/fillet.png`（PartStudio/fillet）
- `./images/chamfer.png`（PartStudio/chamfer）
- `./images/draft.png`（PartStudio/draft）
- `./images/rib.png`（PartStudio/rib）
- `./images/shell.png`（PartStudio/shell）
- `./images/hole.png`（PartStudio/hole）
- `./images/externalThread.png`（PartStudio/external_thread）
- `./images/pattern.png`（PartStudio/pattern）
- `./images/mirror.png`（PartStudio/mirror）
- `./images/boolean.png`（PartStudio/boolean）
- `./images/split.png`（PartStudio/split）
- `./images/transform.png`（PartStudio/transform）
- `./images/plane.png`（PartStudio/plane）
- `./images/sheetMetalModel.png`（PartStudio/sheet_metal_model）
- `./images/delete_face.png`（PartStudio/delete_face）
- `./images/derived.png`（PartStudio/derived）
- `./images/enclose.png`（PartStudio/enclose）
- `./images/modify_fillet.png`（PartStudio/modify_fillet）
- `./images/move_boundary.png`（PartStudio/move_boundary）
- `./images/boundary_surface.png`（PartStudio/boundary_surface）
- `./images/composite_curve.png`（PartStudio/composite_curve）
- `./images/curve_pattern.png`（PartStudio/curve_pattern）
- `../reference/onshape/live-evidence/3d_fit_spline.png`（PartStudio/3d_fit_spline）
- `../reference/onshape/live-evidence/bridging_curve.png`（PartStudio/bridging_curve）
- `../reference/onshape/live-evidence/constrained_surface.png`（PartStudio/constrained_surface）
- `../reference/onshape/live-evidence/edit_curve.png`（PartStudio/edit_curve）
- `../reference/onshape/live-evidence/fill.png`（PartStudio/fill）
- `../reference/onshape/live-evidence/isoparametric_curve.png`（PartStudio/isoparametric_curve）
- `../reference/onshape/live-evidence/mutual_trim.png`（PartStudio/mutual_trim）
- `../reference/onshape/live-evidence/offset_curve.png`（PartStudio/offset_curve）
- `../reference/onshape/live-evidence/offset_surface.png`（PartStudio/offset_surface）
- `../reference/onshape/live-evidence/projected_curve.png`（PartStudio/projected_curve）
- `../reference/onshape/live-evidence/ruled_surface.png`（PartStudio/ruled_surface）
- `../reference/onshape/live-evidence/trim_curve.png`（PartStudio/trim_curve）
- `../reference/onshape/live-evidence/composite_part.png`（PartStudio/composite_part）
- `../reference/onshape/live-evidence/delete_part.png`（PartStudio/delete_part）
- `../reference/onshape/live-evidence/face_blend.png`（PartStudio/face_blend）
- `../reference/onshape/live-evidence/move_face.png`（PartStudio/move_face）
- `../reference/onshape/live-evidence/replace_face.png`（PartStudio/replace_face）
- `../reference/onshape/live-evidence/mate_connector.png`（PartStudio/mate_connector）
- `../reference/onshape/live-evidence/query_variable.png`（PartStudio/query_variable）
- `../reference/onshape/live-evidence/variable.png`（PartStudio/variable）
- `../reference/onshape/live-evidence/isocline.png`（PartStudio/isocline）
- `../reference/onshape/live-evidence/body_draft.png`（PartStudio/body_draft）
- `../reference/onshape/live-evidence/tag.png`（PartStudio/tag）
- `../reference/onshape/live-evidence/intersection_curve.png`（PartStudio/intersection_curve）
- `../reference/onshape/live-evidence/helix.png`（PartStudio/helix）
- `../reference/onshape/live-evidence/add_custom_features.png`（PartStudio/add_custom_features）
- `../reference/onshape/live-evidence/cut_list.png`（PartStudio/cut_list）
- `../reference/onshape/live-evidence/end_cap.png`（PartStudio/end_cap）
- `../reference/onshape/live-evidence/finish_flex_pcb_model.png`（PartStudio/finish_flex_pcb_model）
- `../reference/onshape/live-evidence/finish_sheet_metal_model.png`（PartStudio/finish_sheet_metal_model）
- `../reference/onshape/live-evidence/flex_pcb_model.png`（PartStudio/flex_pcb_model）
- `../reference/onshape/live-evidence/frame.png`（PartStudio/frame）
- `../reference/onshape/live-evidence/frame_trim.png`（PartStudio/frame_trim）
- `../reference/onshape/live-evidence/gusset.png`（PartStudio/gusset）
- `../reference/onshape/live-evidence/sheet_metal_bend.png`（PartStudio/sheet_metal_bend）
- `../reference/onshape/live-evidence/sheet_metal_bend_relief.png`（PartStudio/sheet_metal_bend_relief）
- `../reference/onshape/live-evidence/sheet_metal_corner.png`（PartStudio/sheet_metal_corner）
- `../reference/onshape/live-evidence/sheet_metal_corner_break.png`（PartStudio/sheet_metal_corner_break）
- `../reference/onshape/live-evidence/sheet_metal_flange.png`（PartStudio/sheet_metal_flange）
- `../reference/onshape/live-evidence/sheet_metal_form.png`（PartStudio/sheet_metal_form）
- `../reference/onshape/live-evidence/sheet_metal_hem.png`（PartStudio/sheet_metal_hem）
- `../reference/onshape/live-evidence/sheet_metal_jog.png`（PartStudio/sheet_metal_jog）
- `../reference/onshape/live-evidence/sheet_metal_loft.png`（PartStudio/sheet_metal_loft）
- `../reference/onshape/live-evidence/sheet_metal_make_joint.png`（PartStudio/sheet_metal_make_joint）
- `../reference/onshape/live-evidence/sheet_metal_tab.png`（PartStudio/sheet_metal_tab）
- `../reference/onshape/live-evidence/sheet_metal_table.png`（PartStudio/sheet_metal_table）

## 0. 读法（三层命名）

```text
UI 按钮
  → UI 对应函数（FsDoc feature）：Onshape feature 级入口，如 intersectionCurve
  → 内部/低层函数（FsDoc op）：feature 内部调用的几何原语，如 opIntersectFaces
  → 本文目标接口（规范）：仅当没有同名 Onshape 函数时使用，如 SketchSlotTarget；不是 Onshape 函数
```

- **UI 对应函数**：UI 按钮背后的 Onshape feature 函数（feature 优先，其次 sk/op）。
- **内部/低层函数**：feature 内部可能调用的 op 原语，用于理解几何实现，不是 UI 入口。
- **本文目标接口**：规范里定义的 TypeScript 目标接口，用于我们的实现/Plan IR，不是可调用的 Onshape 函数。
- **界面功能与操作**：工具做什么、可用位置/快捷键、官方 Help 的分步操作与注意事项。
- **参数说明**：函数 `definition`/`value` 字段的类型、必填条件、描述。
- **UI 设置**：Onshape 对话框里的字段。live 表给出 `data-parameter-id`、界面文案/值、控件。
- **截图**：若 `live-evidence/<slug>.png` 存在则直接嵌入；Sketch 工具说明为画布内操作；其余未采集的对话框标注原因。

## 1. Part Studio · 曲面/曲线

### 1.1 3D Fit Spline `PartStudio/3d_fit_spline`

**UI 对应函数（FsDoc feature）**：`fitSpline`
**内部/低层函数（FsDoc op）**：`opFitSpline`

#### 1.1.1 界面功能与操作

**可用位置**：Part Studio

Create a 3D fit spline through a series of vertices. Creates a curve which is listed in the Parts list under Curves.

1. Click 3D Fit Spline Feature Icon.
2. Click to select whether to use vertices, or edges at the top of the dialog. For splines using edges, click to select tangentially continuous edges with which to create the 3D fit spline.
   - For splines using vertices: Click to select vertices along which to create the 3D fit spline. Optionally, check the box to create a closed spline. If the spline is not closed, you have the option to click a line or a Mate connector (implic…
3. Complex curves can be reapproximated to create simpler curves. Check Approximate to open options to reapproximate the curve. The original curve is displayed in orange, and the new approximated curve is displayed in magenta.
   - Target degree - Enter the target curve degree for the selected curve.
   - Maximum control points - Enter the maximum number of control points allowed for the selected curve.
   - Tolerance - Tolerance of the selected curve, as a length measurement. Enter the tolerance value.
   - Keep start derivative - Check to keep tangency at the beginning of the selected curve.
   - Keep end derivative - Check to keep tangency at the ending of the selected curve.
   - Show deviation - Check to view the maximum deviation between the original curve and the reapproximated curve.
4. Click accept checkmark.

> 操作说明提取自官方 Help `PartStudio/3d_fit_spline.htm`。

#### 1.1.2 参数说明

**函数接口**

```ts
opFitSpline(
  context: Context,
  id: Id,
  definition: {
    points: array;
    parameters?: array;
    startDerivative?: Vector;
    endDerivative?: Vector;
    start2ndDerivative?: Vector;
    end2ndDerivative?: Vector;
    derivatives?: map;
    hasTargetLength?: boolean;
    targetLength?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | `array` | 必填 | An array of Vector s with length units for the spline to interpolate. If the first point is the same as the last point, the spline is closed. EXAMPLE [ vector( 1, 1, 1) * inch, vector(-1, 1, -1) * inch, vector( 1, -1, -1 |
| `parameters` | `array` | 可选 | Optional An array of doubles, parameters corresponding to the points. |
| `startDerivative` | `Vector` | 可选 | Optional A Vector with length units that specifies the derivative at the start of the resulting spline (according to the arcLengthParameterization set to false ). |
| `endDerivative` | `Vector` | 可选 | Optional A Vector with length units that specifies the derivative at the end of the resulting spline. Ignored if spline is closed. |
| `start2ndDerivative` | `Vector` | 可选 | Optional A Vector with length units that specifies the second derivative at the start of the resulting spline. Ignored if spline is closed, or if startDerivative is not defined |
| `end2ndDerivative` | `Vector` | 可选 | Optional A Vector with length units that specifies the second derivative at the end of the resulting spline. Ignored if spline is closed, or if endDerivative is not defined |
| `derivatives` | `map` | 可选 | Optional A map of derivatives at non-end points. Entries should be index : derivative , where index is an integer between 1 and size(points) - 2 and derivative is a Vector that specifies the derivative at points[index] . |
| `hasTargetLength` | `boolean` | 可选 | Optional Whether the spline should attempt to match a target length. Default is false . |
| `targetLength` | `ValueWithUnits` | 可选 | Optional The target length of the resulting spline. Only used if hasTargetLength is true . |

> feature 未展开字段；参数来自内部 op `opFitSpline`。

#### 1.1.3 UI 设置

> 来自 live UI 采集（`live-evidence/3d_fit_spline.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `fitType` | 顶点 边 | panel |
| `vertices` | 顶点 | panel |
| `closed` | 闭合样条 | checkbox |
| `startDirection` | 起始方向 | panel |
| `startMagnitude` | 起始幅值 / 1 | text |
| `oppositeDirectionStart` | — | panel |
| `matchStartCurvature` | 在起点处匹配曲率 | checkbox |
| `endDirection` | 结束方向 | panel |
| `endMagnitude` | 结束幅值 / 1 | text |
| `oppositeDirectionEnd` | — | panel |
| `matchEndCurvature` | 在端点处匹配曲率 | checkbox |
| `approximate` | 近似 | checkbox |

#### 1.1.4 截图

![3D Fit Spline](../reference/onshape/live-evidence/3d_fit_spline.png)

#### 1.1.5 来源

https://cad.onshape.com/help/Content/PartStudio/3d_fit_spline.htm

### 1.2 Boundary Surface `PartStudio/boundary_surface`

**UI 对应函数（FsDoc feature）**：`boundarySurface`
**内部/低层函数（FsDoc op）**：`opBoundarySurface`

#### 1.2.1 界面功能与操作

**可用位置**：Part Studio

Create or add a surface specified by its boundary profiles. Boundary Surface uses sets of curves from each direction (the U and V direction) to form a four-sided, closed surface with options to specify boundary conditions; for example, tangency matching and normal to profile.

1. Click Loft feature icon.
2. Select a result operation type:
   - New - Create new material that results in a new surface.
   - Add - Create material added to the existing surface.
3. Select a sketch curve or curve profile to act as the U profile.
   - Click the dropdown arrow after the selection is made to add another selection if necessary.
   - Select one of the following Boundary conditions for each U profile: None - Causes the surface to match position between profiles using the shortest distance. Normal to profile - Causes the surface to touch the selected profiles with tangen…
4. Select another sketch curve or curve profile to act as the U profile. Make additional selections as necessary as described in the step above.
5. Select a sketch curve or curve profile to act as the V profile. Options for the V profile are the same as for the U profile in the steps above.
6. Check Show isocurves to show a mesh overlay on the surface. Specify the number of isocurves with the Count field:
7. Check Merge with all to merge the new surface with all surrounding, connected surfaces.
8. Use the Merge scope field to select other surfaces with which to merge the new surface.
9. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/boundary_surface.htm`。

#### 1.2.2 参数说明

**函数接口**

```ts
opBoundarySurface(
  context: Context,
  id: Id,
  definition: {
    uProfileSubqueries: array;
    vProfileSubqueries?: array;
    uDerivativeInfo?: array;
    vDerivativeInfo?: array;
    showIsocurves?: boolean;
    curveCount?: number;
    useProfileApproximation?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `uProfileSubqueries` | `array` | 必填 | An ordered array of two or fewer queries for the profiles in the u direction. These can be edges or wire bodies. EXAMPLE [ profileQuery1, profileQuery2 ] |
| `vProfileSubqueries` | `array` | 可选 | Optional An ordered array of two or fewer queries for the profiles in the v direction. These can be edges or wire bodies. EXAMPLE [ profileQuery1, profileQuery2 ] |
| `uDerivativeInfo` | `array` | 可选 | Optional An array of maps that contain shape constraints at start and end profiles. Each map entry is required to have a profileIndex that refers to the affected profile. Optional fields include a vector to match surface |
| `vDerivativeInfo` | `array` | 可选 | Optional An array of maps analogous to uDerivativeInfo, but for v profiles. |
| `showIsocurves` | `boolean` | 可选 | Optional Show graphical representation of a subset of isoparameteric curves on each face of the created boundary surface. Default false . |
| `curveCount` | `number` | 可选 | Optional When showIsocurves is true , the number of curves to draw in each direction of each face's grid. Default 10 . |
| `useProfileApproximation` | `boolean` | 可选 | Optional If true, the profiles will be reapproximated if it is likely to improve quality. Default is true. |

> feature 未展开字段；参数来自内部 op `opBoundarySurface`。

#### 1.2.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Result | New / Add | `operation`（`ui-only`） |
| U profile | 一条或多条草图曲线/曲线轮廓；每个可选边界条件 | `uProfileSubqueries` |
| V profile | 同上 | `vProfileSubqueries` |
| Boundary condition | None / Normal to profile / Tangent to profile / Match tangent / Match curvature / Normal direction / Tangent direction | `uDerivativeInfo`、`vDerivativeInfo` |
| Magnitude | 正/负，按轮廓调整形状 | `SurfaceBoundaryCondition.magnitude` |
| Faces | Match tangent/curvature 的相邻面 | `SurfaceBoundaryCondition.faces` |
| Display | Show isocurves + Count | `showIsocurves`、`curveCount` |
| Merge | Merge with all / Merge scope | `mergeScope`（`ui-only`） |

#### 1.2.4 截图

![Boundary Surface](./images/boundary_surface.png)

#### 1.2.5 来源

https://cad.onshape.com/help/Content/PartStudio/boundary_surface.htm

### 1.3 Bridging Curve `PartStudio/bridging_curve`

**UI 对应函数（FsDoc feature）**：`bridgingCurve`

#### 1.3.1 界面功能与操作

**可用位置**：Part Studio

Create a Curve connecting any two points, vertices, or Mate connectors. The resulting Curve is listed in the Feature list and the Parts list.

1. Click the Bridging curve feature ( Bridging curve icon ) on the toolbar.
2. Select one of the following to act as the Start:
   - A point or vertex, and optionally a face.
   - An existing Mate connector. If one does not exist, click the Mate connector icon Mate connector icon to create a new implicit Mate connector.
3. Select one of the following to act as the End:
   - A point or vertex, and optionally a face.
   - An existing Mate connector. If one does not exist, click the Mate connector icon Mate connector icon to create a new implicit Mate connector.
4. For each point, vertex, or Mate connector (Start and End), select a continuity definition:
   - Match tangent - The curve ends at the point, vertex, or Mate connector and is tangent to the edge, face, or Mate connector's Z-axis.
   - Match position - The curve ends at the vertex or Mate connector origin point.
   - Match curvature - The curve matches the curvature of the guide curve, face, or Mate connector's Z-axis in addition to the tangency.
   - Match flow (G3) - The curve matches the flow (G3) continuity of the guide curve, face, or Mate connector's Z-axis. To make two curves G3 continuous in a sketch, use the Flow sketch constraint.
5. For all continuity (match) options except Match flow (G3), select a method to adjust the bridging curve: Magnitude/bias - When Match tangent is selected for at least one vertex or point, you have the option to specify a Magnitude, any positive number (defaults to 1), to further define the shape of the curve. Magnitude is a scaling factor applied to Onshape's default calculation. The closer you ge…
   - Control points - Check Edit control points, and adjust the points numerically via the dialog, or directly using the arrows in the graphics area. With Match tangent selected, adjust the start and/or end magnitude of the control points With…
6. Edit control points - (Available only with Control points.) Check this option to control the Start/End magnitude, Start/End curvature offset, and Start/End flow offset (Match flow (G3) continuity only): Control points and their corresponding manipulators in the graphics area Before checking Edit control points After checking Edit control points, adjust each setting numerically in the dialog or by…
7. Edit edge positions - Check this option to control where to locate the Start edge position and End edge position: Edge positions and their corresponding manipulators in the graphics area. Edit edge position selected Start edge position and End edge position modified
8. Click the checkmark ( Accept checkmark icon ) to accept the bridging curve.

> **注意**
> - Onshape remembers the selection for the continuity definition and opens the dialog with the last selected option in subsequent operations.

> 操作说明提取自官方 Help `PartStudio/bridging_curve.htm`。

#### 1.3.2 参数说明

**函数接口**

> `bridgingCurve` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `start` | `{ point: PointRef` | 见规范 `bridgingCurve` |
| `end` | `{ point: PointRef` | 见规范 `bridgingCurve` |
| `method` | `{ kind: "magnitude"` | 见规范 `bridgingCurve` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `bridgingCurve`（归一化字段）。

#### 1.3.3 UI 设置

> 来自 live UI 采集（`live-evidence/bridging_curve.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `side1` | 起始 | panel |
| `match1` | 匹配相切 / 匹配相切 / 匹配相切 | text |
| `flip1` | — | panel |
| `side2` | 结束 | panel |
| `match2` | 匹配相切 / 匹配相切 / 匹配相切 | text |
| `flip2` | — | panel |
| `method` | 方法 控制点 / 控制点 / 控制点 | text |
| `editControlPoints` | 编辑控制点 | checkbox |
| `editEdgePositions` | 编辑边位置 | checkbox |

#### 1.3.4 截图

![Bridging Curve](../reference/onshape/live-evidence/bridging_curve.png)

#### 1.3.5 来源

https://cad.onshape.com/help/Content/PartStudio/bridging_curve.htm

### 1.4 Composite Curve `PartStudio/composite_curve`

**UI 对应函数（FsDoc feature）**：`compositeCurve`

#### 1.4.1 界面功能与操作

**可用位置**：Part Studio

Represent multiple edges as one Curve. Select multiple adjacent edges, sketch entities, and other curves. Selecting non-contiguous edges may result in multiple Curves created. Selections for each Curve must meet at their vertices. (Curves are listed in the Parts > Curves list.)

1. Click Composite curve icon.
2. Select each sketch curve. (Curves must not intersect or overlap.)
3. Complex curves can be reapproximated to create simpler curves. Check Approximate to open options to reapproximate the curve. The original curve is displayed in orange, and the new approximated curve is displayed in magenta.
   - Target degree - Enter the target curve degree for the selected curve.
   - Maximum control points - Enter the maximum number of control points allowed for the selected curve.
   - Tolerance - Tolerance of the selected curve, as a length measurement. Enter the tolerance value.
   - Keep start derivative - Check to keep tangency at the beginning of the selected curve.
   - Keep end derivative - Check to keep tangency at the ending of the selected curve.
   - Show deviation - Check to view the maximum deviation between the original curve and the reapproximated curve.
4. Click Accept checkmark icon to accept.

> 操作说明提取自官方 Help `PartStudio/composite_curve.htm`。

#### 1.4.2 参数说明

**函数接口**

> `compositeCurve` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `Array<EdgeRef / SketchRef / CurveRef>` | 见规范 `compositeCurve` |
| `approximate` | `{ targetDegree: number` | 见规范 `compositeCurve` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `compositeCurve`（归一化字段）。

#### 1.4.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 1.4.4 截图

![Composite Curve](./images/composite_curve.png)

#### 1.4.5 来源

https://cad.onshape.com/help/Content/PartStudio/composite_curve.htm

### 1.5 Constrained Surface `PartStudio/constrained_surface`

**UI 对应函数（FsDoc feature）**：`constrainedSurface`
**内部/低层函数（FsDoc op）**：`opConstrainedSurface`

#### 1.5.1 界面功能与操作

**可用位置**：Part Studio

Create a surface from a selection of points or mesh data within a specified tolerance. Display deviations and optimize for performance or smoothness.

1. Click the Constrained surface icon ( Constrained surface feature icon ).
2. Choose to define the surface by points or mesh data. Mesh - Select the mesh bodies or faces to define the surface.
   - Points - Select the vertices to define the surface. The surface is created Normal to the selected vertex. To change the orientation of the surface, click the vertex in the dialog to show additional options: Click in the Normal field to sel…
3. Set the Tolerance to allow when creating the surface. The larger the tolerance, the simpler and larger the resulting surface.
4. Click the Optimize dropdown and select to optimize for performance or smoothness.
   - Performance - Faster performance that may produce lower-quality surfaces.
   - Smoothness - Typically produces higher-quality surfaces with lower curvatures, but with slower performance and more control points.
5. Click the Deviation check box to view the maximum deviation between the original points/mesh and the created surface.
   - Click the Show deviation check box to display the Maximum deviation or All deviations on the model.
   - Set the Limit for deviations to display. Any deviations below the entered limit will not be displayed on the model.
6. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/constrained_surface.htm`。

#### 1.5.2 参数说明

**函数接口**

```ts
constrainedSurface(
  context: Context,
  id: Id,
  definition: {
    csType: ConstrainedSurfaceType;
    vertices: array;
    meshes: Query;
    tolerance: ValueWithUnits;
    optimize: OptimizationMethod;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `csType` | `ConstrainedSurfaceType` | 必填 | Determines if the input is a mesh or a collection of points. |
| `vertices` | `array` | 条件：csType is ConstrainedSurfaceType | Required if csType is ConstrainedSurfaceType.POINTS An array of elements, each with a vertex on the surface to include. Optionally, specify a directional object to set the normal in the normal field, and set flipNormal t |
| `meshes` | `Query` | 条件：csType is ConstrainedSurfaceType | Required if csType is ConstrainedSurfaceType.MESH A query of mesh faces or bodies. Each mesh vertex of the query elements is on the constrained surface. EXAMPLE "meshes" : qUnion([iLEjUaBPUqVOpC_query]) |
| `tolerance` | `ValueWithUnits` | 必填 | Length to define how far from each vertex the constrained surface can be. |
| `optimize` | `OptimizationMethod` | 必填 | Whether to optimize for performance ( OptimizationMethod.PERF ) or smoothness ( OptimizationMethod.SMOOTH ). |

> 参数来自 `constrainedSurface`。

#### 1.5.3 UI 设置

> 来自 live UI 采集（`live-evidence/constrained_surface.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `csType` | 点 网格 | panel |
| `vertices` | 顶点 | panel |
| `tolerance` | 公差 / 1.000e-5 m | text |
| `optimize` | 优化 性能 / 性能 / 性能 | text |
| `computeDeviation` | 偏差 | checkbox |

#### 1.5.4 截图

![Constrained Surface](../reference/onshape/live-evidence/constrained_surface.png)

#### 1.5.5 来源

https://cad.onshape.com/help/Content/PartStudio/constrained_surface.htm

### 1.6 Curve Pattern `PartStudio/curve_pattern`

**UI 对应函数（FsDoc feature）**：`curvePattern`
**内部/低层函数（FsDoc op）**：`opPattern`

#### 1.6.1 界面功能与操作

**可用位置**：Part Studio

Replicate selected parts, faces, or features along a sketch curve (or series of adjacent curves, edges on solid parts, and edges on wire parts) in the order of selection. Create new parts or modify existing parts by adding or removing material, or intersecting parts in its path. Curve pattern may also be used during an active sheet metal operation.

1. Click Curve pattern icon.
2. Select the pattern type:
   - Part - To pattern an individual part
   - Feature - To pattern a specific feature (or features) listed in the Feature list (an extrude, fillet, sweep, sketch, etc.). Note that Feature does not work for sheet metal; see the Face pattern type for sheet metal modifications.
   - Face - To pattern a specific face on a specific part
3. Select a Result operation type:
   - New - Create new material that results in a new part
   - Add - Create new material and add to the existing material
   - Remove - Take material away from existing material
   - Intersect - Leave material only where geometry overlaps
4. With focus on the Entities to pattern field, select entities to replicate into a pattern. When selecting Faces to pattern, the Create Selection Create Selection Arrow Icon is useful to select related faces.
5. Set focus in the Path to pattern along field, and then select a sketch curve (or series of adjacent curves, edges on solid parts, and edges on wire parts) along which to place the replicated pattern entities.
6. Select a spacing option:
   - Equal spacing - Evenly distribute the requested number of instances along the curve.
   - Distance - Set how much space is offset from each instance
7. (Distance spacing only) Enter the space to offset each instance in the Distance field.
8. Enter the number of instances you want the pattern to have.
   - The minimum number of instances you can use is 1.
   - You will see an error if the curve is not long enough to support the number of instances in the Distance specified. You can decrease the offset between instances, decrease the number of instances, switch to the Equal spacing option, or cho…
9. Select an orientation type:
   - Tangent to curve - Instances are tangent to the selected curve.
   - Normal to face - Instances are aligned parallel to the selected face.
   - Locked - Selected instances are locked in place.
10. (If Lock faces is selected) Select faces to lock.
11. Check the Skip instances option to specify instances of the pattern to skip:
   - Click the instance's selection handle to add it to the list of instances to skip.
   - Click the X next to the instance in the list to add it back to the Part Studio.
   - Click CLEAR to remove all instances from the Instances to skip list.
12. (Feature pattern type only) Select Reapply features to regenerate the feature for each instance (specified in Instance count), in lieu of simply recreating the initial pattern instance.
13. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/curve_pattern.htm`。

#### 1.6.2 参数说明

**函数接口**

```ts
curvePattern(
  context: Context,
  id: Id,
  definition: {
    patternType?: PatternType;
    entities: Query;
    faces: Query;
    instanceFunction: FeatureList;
    edges: Query;
    spacingType: CurvePatternSpacingType;
    distance: ValueWithUnits;
    instanceCount: number;
    keepOrientation?: boolean;
    operationType?: NewBodyOperationType;
    defaultScope?: boolean;
    booleanScope: Query;
    skipInstances?: boolean;
    skippedInstances: array;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `patternType` | `PatternType` | 可选 | Optional Specifies a PART , FEATURE , or FACE pattern. Default is PART . |
| `entities` | `Query` | 条件：patternType is PART The parts to pattern | Required if patternType is PART The parts to pattern. EXAMPLE qCreatedBy(id + "extrude1", EntityType.BODY) |
| `faces` | `Query` | 条件：patternType is FACE The faces to pattern | Required if patternType is FACE The faces to pattern. |
| `instanceFunction` | `FeatureList` | 条件：patternType is FEATURE The FeatureList of the features to pattern | Required if patternType is FEATURE The FeatureList of the features to pattern. |
| `edges` | `Query` | 必填 | A Query for a set of edges to pattern along. The edges must form a continuous path. |
| `spacingType` | `CurvePatternSpacingType` | 必填 | Specifies the type of spacing between pattern entities. Default is EQUAL . |
| `distance` | `ValueWithUnits` | 条件：spacingType is DISTANCE The distance between each pattern entity | Required if spacingType is DISTANCE The distance between each pattern entity. EXAMPLE 1.0 * inch to space the pattern entities 1 inch apart. |
| `instanceCount` | `number` | 必填 | The resulting number of pattern entities. EXAMPLE 2 to have 2 resulting pattern entities (including the seed). |
| `keepOrientation` | `boolean` | 可选 | Optional EXAMPLE true for the pattern entities to keep the orientation of the seed EXAMPLE false for the pattern entities to reorient along the path (default) |
| `operationType` | `NewBodyOperationType` | 可选 | Optional Specifies how the newly created body will be merged with existing bodies. |
| `defaultScope` | `boolean` | 可选 | Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope |
| `booleanScope` | `Query` | 条件：defaultScope is false The specified bodies to merge with | Required if defaultScope is false The specified bodies to merge with. |
| `skipInstances` | `boolean` | 可选 | Optional Whether to exclude certain instances of the pattern. |
| `skippedInstances` | `array` | 条件：skipInstances is true Which instances of the pattern to skip | Required if skipInstances is true Which instances of the pattern to skip. Each is denoted by a single positive index. EXAMPLE [{ index: 2 }, { index: 5 }] |

> 参数来自 `curvePattern`。

#### 1.6.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 1.6.4 截图

![Curve Pattern](./images/curve_pattern.png)

#### 1.6.5 来源

https://cad.onshape.com/help/Content/PartStudio/curve_pattern.htm

### 1.7 Edit Curve `PartStudio/edit_curve`

**UI 对应函数（FsDoc feature）**：`editCurve`

#### 1.7.1 界面功能与操作

**可用位置**：Part Studio

Edit an existing curve or create a new curve by selecting sketch entities or curves to apply a simplified approximation, elevate the degree, reposition control curve vertices, and/or planarize into any 2D plane.

1. Click the Edit curve feature in the toolbar.
2. Select one or more linear sketch entities and/or curves that do not self-intersect in the graphics area. The sketch entities or curves must follow a continuous path, and if multiple curves are selected, they must be reapproximated (check Approximate below), which results in a new curve.
3. Check Approximate to open options to reapproximate the curve. The original curve is displayed in orange, and the new approximated curve is displayed in magenta. Approximate attempts to maintain the curve's geometry, but this is not always guaranteed. Target degree - Enter the target curve degree for the selected curve.
   - Maximum control points - Enter the maximum number of control points allowed for the selected curve.
   - Tolerance - Tolerance of the selected curve, as a length measurement. Enter the tolerance value.
   - Keep start derivative - Check to keep tangency at the beginning of the selected curve.
   - Keep end derivative - Check to keep tangency at the ending of the selected curve.
4. Check Elevate to open the Target degree option. Enter a higher target curve degree for the selected curve, if required. This is useful to match a desired degree, improve connectivity, or get finer control over the shape of the curve. The geometry of the curve is maintained.
5. Check Planarize to open options to straighten the curve along a Reference plane. Planarizing projects the control curves from their current location to the selected Reference plane: Reference plane options are: YZ plane - Projects the curve along the YZ plane (normal to the X axis). XZ plane - Projects the curve along the XZ plane (normal to the Y axis). XY plane - Projects the curve along the XY…
   - Best fit - Projects the curve along the plane that most closely matches the route of the curve (using the average of all control point locations). Lock ends - Check to ensure the endpoints of the curve are fixed in place and do not move. T…
6. Check Edit control points to open options to select an edit mode, add a reference, and alter the position and weight of individual (or multiple) control points on the selected curve: Once Edit control points is checked, the triad manipulator is visible in the graphics area and its origin is placed on the first control point ( Control point index 0). This Control point index field is the top level…
   - Translation across 3 axes
   - Translation across 3 planes.
   - Edit mode - Select an Edit mode for the control points from the dropdown: choose XYZ, UVN (Tangent), or UVN (Control polygon).
   - Control point index - This is the index of the control point that is being overridden. Select the index/ID of a point on the curve. Indexing starts at 0. Switching control point index numbers at this level applies all current point overrid…
7. (Optional) By default, Show details is enabled and provides a read-only display of the Degree value, number of Control points, and number of Spans. Uncheck this option to hide these details.
8. (Optional) If the curve has been reapproximated, you can enable the Show deviation checkbox to view the maximum deviation between the original curve and the reapproximated curve.
9. Click the checkmark ( Accept checkmark icon ) to accept the edit curve feature.

> 操作说明提取自官方 Help `PartStudio/edit_curve.htm`。

#### 1.7.2 参数说明

**函数接口**

> `editCurve` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `curve` | `CurveRef` | 见规范 `editCurve` |
| `approximate` | `{ targetDegree: number` | 见规范 `editCurve` |
| `elevate` | `{ targetDegree: number }` | 见规范 `editCurve` |
| `planarize` | `{ plane: PlaneRef / MateConnectorRef` | 见规范 `editCurve` |
| `editControlPoints` | `Array<{ index: number` | 见规范 `editCurve` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `editCurve`（归一化字段）。

#### 1.7.3 UI 设置

> 来自 live UI 采集（`live-evidence/edit_curve.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `wire` | 曲线 | panel |
| `approximate` | 近似 | checkbox |
| `elevate` | 提高 | checkbox |
| `planarize` | 平面化 | checkbox |
| `editControlPoints` | 编辑控制点 | checkbox |
| `showDetails` | 显示详细信息 | checkbox |
| `curveDegree` | 度 / 0 | text |
| `curveNumCPs` | 控制点 / 0 | text |
| `curveNumSpans` | 跨距 / 0 | text |
| `approximationShowDeviation` | 显示偏差 | checkbox |

#### 1.7.4 截图

![Edit Curve](../reference/onshape/live-evidence/edit_curve.png)

#### 1.7.5 来源

https://cad.onshape.com/help/Content/PartStudio/edit_curve.htm

### 1.8 Fill `PartStudio/fill`

**UI 对应函数（FsDoc feature）**：`fill`
**内部/低层函数（FsDoc op）**：`opFillSurface`

#### 1.8.1 界面功能与操作

**可用位置**：Part Studio

Create a surface (or a part from surfaces) by defining boundaries and refine the surface with boundary conditions (instead of requiring the use of reference surfaces).

1. Click Fill icon.
2. Select the edges, which act as the boundaries of the fill. The Create selection Create selection arrow icon tool can be useful when selecting related edges.
3. Optionally, define Continuity for each selected edge or curve (you can select Zebra stripes from the small View cube menu to see the effects):
4. Position - Make edges meet with no tangent or curvature relationship to each other
5. Tangency - Create an implicit tangency (normal to the plane of the selected surface) between the boundaries and the new surface (as if you had a reference surface). This works for sketch selections only, not for other planar curves. Optionally, when selected, the Adjacent faces field is enabled. Pick any face in which underlying geometry is coincident with at least one profile part's curve (the f…
6. Curvature - Match the actual curve of the adjacent surface. Optionally, when selected, the Adjacent face field is enabled. Pick any face in which underlying geometry is coincident with at least one profile part's curve (the face and edge do not need to intersect or be part of the same part). For example, for the left most selected edge, below, each of the Continuity options were selected. Note th…
7. Select Guides (points, vertices, points on a sketch, or curves) with which to influence the shape. The resulting surface intersects these points which will lie in the interior of the boundary. When curves are selected, the surface pushes through the curves and you can select from two types of calculations: Depending on the Sample size, some rippling of the surface may occur.
   - Sampled - Uses the Sample Size to determine the number of vertices along the curves are used to calculate the surface. A long Sample size may result in the surface following the entire curve: Sample size of 3: Sample size of 10:
8. Precise - Uses the exact curve to form the surface. Note that this option requires very carefully designed and selected curves. See the examples below for more information.
9. Check Show isocurves to evaluate how the underlying surface is defined. The untrimmed underlying surface is shown as a mesh to display the iso parametric curves, enabling you to evaluate the quality of the underlying surface.
10. Click Accept checkmark icon.

> **注意**
> - Depending on the Sample size, some rippling of the surface may occur.

> 操作说明提取自官方 Help `PartStudio/fill.htm`。

#### 1.8.2 参数说明

**函数接口**

```ts
opFillSurface(
  context: Context,
  id: Id,
  definition: {
    edgesG0: Query;
    edgesG1: Query;
    edgesG2: Query;
    guideVertices: Query;
    showIsocurves?: boolean;
    curveCount?: number;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `edgesG0` | `Query` | 必填 | The edges with position constraints. |
| `edgesG1` | `Query` | 必填 | The edges with tangency constraints. |
| `edgesG2` | `Query` | 必填 | The edges with curvature constraints. |
| `guideVertices` | `Query` | 必填 | The vertices the resulting surface is expected to interpolate. |
| `showIsocurves` | `boolean` | 可选 | Optional Show graphical representation of a subset of isoparameteric curves of the created surface. Default false . |
| `curveCount` | `number` | 可选 | Optional When showIsocurves is true , the number of curves to draw in each direction of the grid. Default 10 . |

> feature 未展开字段；参数来自内部 op `opFillSurface`。

#### 1.8.3 UI 设置

> 来自 live UI 采集（`live-evidence/fill.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `surfaceOperationType` | 新建 加入 | panel |
| `edges` | 边 | panel |
| `addGuides` | 引导线 | checkbox |
| `showIsocurves` | 显示等参线 | checkbox |

#### 1.8.4 截图

![Fill](../reference/onshape/live-evidence/fill.png)

#### 1.8.5 来源

https://cad.onshape.com/help/Content/PartStudio/fill.htm

### 1.9 Intersection Curve `PartStudio/intersection_curve`

**UI 对应函数（FsDoc feature）**：`intersectionCurve`
**内部/低层函数（FsDoc op）**：`opIntersectFaces`

#### 1.9.1 界面功能与操作

**可用位置**：Part Studio

Create a curve at the intersection of two or more surfaces or faces. The selections must intersect.

1. Click Intersection curve icon.
2. Group 1 is automatically highlighted. A group is a collection of surfaces and/or faces from which intersections are created. Select the first group of surfaces and/or faces in the graphics area.
3. Select Group 2 in the dialog.
4. Select the second group of surfaces and/or faces in the graphics area.
5. Complex curves can be reapproximated to create simpler curves. Check Approximate to open options to reapproximate the curve. The original curve is displayed in orange, and the new approximated curve is displayed in magenta.
   - Target degree - Enter the target curve degree for the selected curve.
   - Maximum control points - Enter the maximum number of control points allowed for the selected curve.
   - Tolerance - Tolerance of the selected curve, as a length measurement. Enter the tolerance value.
   - Keep start derivative - Check to keep tangency at the beginning of the selected curve.
   - Keep end derivative - Check to keep tangency at the ending of the selected curve.
   - Show deviation - Check to view the maximum deviation between the original curve and the reapproximated curve.
6. Click Accept checkmark icon to accept.

> 操作说明提取自官方 Help `PartStudio/intersection_curve.htm`。

#### 1.9.2 参数说明

**函数接口**

```ts
opIntersectFaces(
  context: Context,
  id: Id,
  definition: {
    tools: Query;
    targets: Query;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `tools` | `Query` | 必填 | First array of faces to intersect. |
| `targets` | `Query` | 必填 | Second array of faces to intersect. |

> feature 未展开字段；参数来自内部 op `opIntersectFaces`。

#### 1.9.3 UI 设置

> 来自 live UI 采集（`live-evidence/intersection_curve.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `group1` | 分组 1 | panel |
| `group2` | 分组 2 | panel |
| `approximate` | 近似 | checkbox |

#### 1.9.4 截图

![Intersection Curve](../reference/onshape/live-evidence/intersection_curve.png)

#### 1.9.5 来源

https://cad.onshape.com/help/Content/PartStudio/intersection_curve.htm

### 1.10 Isocline `PartStudio/isocline`

**UI 对应函数（FsDoc feature）**：`isocline`
**内部/低层函数（FsDoc op）**：`opCreateIsocline`

#### 1.10.1 界面功能与操作

**可用位置**：Part Studio

Create an isocline on a sloped face. An isocline runs on a face at positions where the face has a certain slope compared to its reference definition. The resulting isocline is listed in the Feature list and Parts list.

1. Click Isocline icon.
2. Select the face or faces on which you want to add the isocline.
3. Select a reference for the direction of the isocline. Use the direction arrow icon to change the direction of the isocline, if necessary.
4. Set the angle from reference to calculate the isocline.
5. Select the Split option to split the face along the isocline.
6. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/isocline.htm`。

#### 1.10.2 参数说明

**函数接口**

```ts
opCreateIsocline(
  context: Context,
  id: Id,
  definition: {
    faces: Query;
    direction: Vector;
    angle: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `faces` | `Query` | 必填 | The faces on which to imprint isoclines. |
| `direction` | `Vector` | 必填 | A reference direction. |
| `angle` | `ValueWithUnits` | 必填 | The isocline angle with respect to the direction in the (-90, 90) degree range. |

> feature 未展开字段；参数来自内部 op `opCreateIsocline`。

#### 1.10.3 UI 设置

> 来自 live UI 采集（`live-evidence/isocline.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `faces` | 面 | panel |
| `direction` | 方向 | panel |
| `oppositeDirection` | — | panel |
| `angle` | 角度 / 3 deg | text |
| `split` | 分割面 | checkbox |

#### 1.10.4 截图

![Isocline](../reference/onshape/live-evidence/isocline.png)

#### 1.10.5 来源

https://cad.onshape.com/help/Content/PartStudio/isocline.htm

### 1.11 Isoparametric Curve `PartStudio/isoparametric_curve`

**UI 对应函数（FsDoc feature）**：`isoparametricCurve`
**内部/低层函数（FsDoc op）**：`opCreateCurvesOnFace`

#### 1.11.1 界面功能与操作

**可用位置**：Part Studio

Create smooth curves that run along a face or surface in the U or V direction. Similar to a weave of cloth, every surface is roughly rectangular. Surfaces have three directions: U, V, and Normal. The Boundary surface profiles U and V represent the X and Y directions of the surface, respectively.

1. Click Isoparametric curve icon.
2. With focus in the Select face field, click the face(s) and/or surface(s) on which to create the curve.
3. Select a direction:
   - U direction - Curves will run in the X direction of the surface.
   - V direction - Curves will run in the Y direction of the surface.
4. Select the location for the curves:
   - To place a set number of equally spaced curves: Check the Equal spacing option. Enter the number of curves in the Instance count field.
   - To specify a precise location for a curve: Uncheck the Equal spacing option. Click Add Curve. Input a value between 0 and 1 in the Location field. The Location is relative to the selected face, so a value of 0.5 places the curve at the fac…
   - To choose a sketch point as the curve location: Uncheck the Equal spacing option. Click Add Curve, With focus in the Select point field, click a sketch point in the graphics area.
   - To choose a mate connector as the curve location: Uncheck the Equal spacing option. Click Add Curve, Click the Mate connector icon. Select a Mate connector in the graphics area. Optionally, click the Mate connector in the Select point fiel…
5. Click Accept checkmark icon to accept.

> 操作说明提取自官方 Help `PartStudio/isoparametric_curve.htm`。

#### 1.11.2 参数说明

**函数接口**

```ts
opCreateCurvesOnFace(
  context: Context,
  id: Id,
  definition: {
    curveDefinition: array;
    showCurves?: boolean;
    skipTrim?: boolean;
    useFaceParameter?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `curveDefinition` | `array` | 必填 | An array of CurveOnFaceDefinition s that describe group of curves per face. |
| `showCurves` | `boolean` | 可选 | Optional Whether to display isoparameteric curves in color in the preview. |
| `skipTrim` | `boolean` | 可选 | Optional Whether to skip trimming of curves by the face boundaries. Lines and arcs are always trimmed. |
| `useFaceParameter` | `boolean` | 可选 | Optional For Onshape internal use. |

> feature 未展开字段；参数来自内部 op `opCreateCurvesOnFace`。

#### 1.11.3 UI 设置

> 来自 live UI 采集（`live-evidence/isoparametric_curve.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `face` | 选择面 | panel |
| `directionType` | 方向 U 方向 / U 方向 / U 方向 | text |
| `equalSpacing` | 相等间距 | checkbox |
| `uvParamList` | 位置 添加 Curve | panel |

#### 1.11.4 截图

![Isoparametric Curve](../reference/onshape/live-evidence/isoparametric_curve.png)

#### 1.11.5 来源

https://cad.onshape.com/help/Content/PartStudio/isoparametric_curve.htm

### 1.12 Mutual Trim `PartStudio/mutual_trim`

**UI 对应函数（FsDoc feature）**：`mutualTrim`

#### 1.12.1 界面功能与操作

**可用位置**：Part Studio

Trim two adjacent contiguous sets of surfaces by extending intersections to complete the trim. Each surface set can be flipped to select which side is kept, and all surfaces can be merged into a single surface or unmerged to keep all trimmed surfaces.

1. Click the Mutual trim icon ( Mutual trim icon ).
2. Select the first set of surfaces.
3. Select the second set of surfaces.
4. For each set of surfaces, click the Keep opposite side arrow to indicate which side is kept after the trim operation. Alternatively, click once on the arrowhead in the graphics area to flip the related surface set: After both sets of surfaces are flipped
5. By default, the Mutual trim operation merges all trimmed surfaces together into one surface. Optionally, click to uncheck Merge to keep all trimmed surfaces: Surfaces merged (top) and unmerged (bottom)
6. Click the checkmark ( Accept checkmark icon ). The resultant surface (or surfaces) are listed in the Surfaces list.

> 操作说明提取自官方 Help `PartStudio/mutual_trim.htm`。

#### 1.12.2 参数说明

**函数接口**

> `mutualTrim` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `first` | `SurfaceRef[]` | 见规范 `mutualTrim` |
| `second` | `SurfaceRef[]` | 见规范 `mutualTrim` |
| `keepOppositeSide` | `{ first?: boolean` | 见规范 `mutualTrim` |
| `merge` | `boolean` | 见规范 `mutualTrim` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `mutualTrim`（归一化字段）。

#### 1.12.3 UI 设置

> 来自 live UI 采集（`live-evidence/mutual_trim.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `body1` | 第一组曲面 | panel |
| `keepOtherSide1` | — | panel |
| `body2` | 第二组曲面 | panel |
| `keepOtherSide2` | — | panel |
| `merge` | 合并 | checkbox |

#### 1.12.4 截图

![Mutual Trim](../reference/onshape/live-evidence/mutual_trim.png)

#### 1.12.5 来源

https://cad.onshape.com/help/Content/PartStudio/mutual_trim.htm

### 1.13 Offset Curve `PartStudio/offset_curve`

**UI 对应函数（FsDoc feature）**：`offsetCurveOnFace`

#### 1.13.1 界面功能与操作

**可用位置**：Part Studio

Create and extend and/or split a new curve by offsetting edges on surrounding faces.

1. Select the Offset curve icon on the Feature toolbar.
2. Select one or more Edges to offset in the graphics area.
3. Enter the offset Distance from the original edge numerically.
4. Select the Offset type from the dropdown:
   - Geodesic - Calculates the offset using Geodesic distance. Distances are calculated in the 2D space of the target faces. Selected edge in yellow and offset curve in magenta (left). Measurement showing how the Geodesic distance is calculated…
   - Euclidean - Calculates the offset using Euclidean distance. Distances are calculated in the 3D space. Selected edge in yellow and offset curve in magenta (left). Measurement showing how the Euclidean distance is calculated from the edge to…
5. Optionally, click the flip arrow to flip the offset curve to the opposite side of the selected edge. Default (left) and offset curve flipped (right)
6. Select the Gap fill from the dropdown:
   - Linear - Fills the gap with a linear edge.
   - Round - Fills the gap with a rounded edge tangent to the two curves on either side of the Gap fill.
7. Select one of the following Scope options from the dropdown: Offset, extend and split - Offsets and extends both curve ends to the edges of the face, and also splits the face so that new faces are created. With this option, a new curve is not created. Scope: Offset, extend and split (left) and Offset and extend (showing the curve; right)
   - Offset - The curve is offset from the edge.
   - Offset and extend - Extends both curve ends to the edges of the face. Post processing: None (left) and Extend (right) If Offset and extend is selected a Trim control option is available. Check Trim and enter Start trim and End trim values…
8. Click the Targets field and select one or more target faces in the graphics area to constrain the curve to those faces. If no faces are selected, this is the same as all faces being selected. Targeting the top face (left), middle face (middle), and no Target set (right).
9. Complex curves can be reapproximated to create simpler curves. Check Approximate to open options to reapproximate the curve. The original curve is displayed in orange, and the new approximated curve is displayed in magenta.
   - Target degree - Enter the target curve degree for the selected curve.
   - Maximum control points - Enter the maximum number of control points allowed for the selected curve.
   - Tolerance - Tolerance of the selected curve, as a length measurement. Enter the tolerance value.
   - Keep start derivative - Check to keep tangency at the beginning of the selected curve.
   - Keep end derivative - Check to keep tangency at the ending of the selected curve.
   - Show deviation - Check to view the maximum deviation between the original curve and the reapproximated curve.
10. Click the checkmark to accept the new offset curve.

> 操作说明提取自官方 Help `PartStudio/offset_curve.htm`。

#### 1.13.2 参数说明

**函数接口**

> `offsetCurveOnFace` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edges` | `Array<EdgeRef / CurveRef>` | 见规范 `offsetCurveOnFace` |
| `distance` | `NumericInput` | 见规范 `offsetCurveOnFace` |
| `offsetType` | `"geodesic" / "euclidean"` | 见规范 `offsetCurveOnFace` |
| `flip` | `boolean` | 见规范 `offsetCurveOnFace` |
| `gapFill` | `"linear" / "round"` | 见规范 `offsetCurveOnFace` |
| `scope` | `"offsetAndExtend" / "offsetExtendAndSplit"` | 见规范 `offsetCurveOnFace` |
| `trim` | `{ equal?: boolean` | 见规范 `offsetCurveOnFace` |
| `targets` | `FaceRef[]` | 见规范 `offsetCurveOnFace` |
| `approximate` | `{ targetDegree: number` | 见规范 `offsetCurveOnFace` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `offsetCurveOnFace`（归一化字段）。

#### 1.13.3 UI 设置

> 来自 live UI 采集（`live-evidence/offset_curve.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `edges` | 边 | panel |
| `distance` | 距离 / 0.025 m | text |
| `offsetType` | 偏移类型 测地线 / 测地线 / 测地线 | text |
| `oppositeDirection` | — | panel |
| `gapFill` | 填充间隙 线性 / 线性 / 线性 | text |
| `scope` | 偏移 / 偏移 / 偏移 | text |
| `targets` | 目标 | panel |
| `approximate` | 近似 | checkbox |

#### 1.13.4 截图

![Offset Curve](../reference/onshape/live-evidence/offset_curve.png)

#### 1.13.5 来源

https://cad.onshape.com/help/Content/PartStudio/offset_curve.htm

### 1.14 Offset Surface `PartStudio/offset_surface`

**UI 对应函数（FsDoc feature）**：`offsetSurface`

#### 1.14.1 界面功能与操作

**可用位置**：Part Studio

Create a new surface by offsetting an existing face, surface, or sketch region. Set offset distance to 0 to create a copy in place.

1. Click Offset Surface feature tool icon.
2. Select faces, surfaces, and sketch regions to offset.
3. Specify distance of offset and use the direction arrows icon to change the direction of the offset, if necessary.
4. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the specification for offset distance and opens the dialog with the last selected option in subsequent operations.

> 操作说明提取自官方 Help `PartStudio/offset_surface.htm`。

#### 1.14.2 参数说明

**函数接口**

> `offsetSurface` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `Array<FaceRef / SurfaceRef / SketchRegionRef>` | 见规范 `offsetSurface` |
| `distance` | `NumericInput` | 见规范 `offsetSurface` |
| `oppositeDirection` | `boolean` | 见规范 `offsetSurface` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `offsetSurface`（归一化字段）。

#### 1.14.3 UI 设置

> 来自 live UI 采集（`live-evidence/offset_surface.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `surfacesAndFaces` | 要偏移的面、曲面或草图面域 | panel |
| `offset` | 偏移 / 0.005 m | text |
| `oppositeDirection` | — | panel |

#### 1.14.4 截图

![Offset Surface](../reference/onshape/live-evidence/offset_surface.png)

#### 1.14.5 来源

https://cad.onshape.com/help/Content/PartStudio/offset_surface.htm

### 1.15 Projected Curve `PartStudio/projected_curve`

**UI 对应函数（FsDoc feature）**：`projectCurves`

#### 1.15.1 界面功能与操作

**可用位置**：Part Studio

Create a curve from the projection of two sketches (Two sketches option) or from the projection of a curve on a face (Curve to face option). Note that the projections from one sketch must intersect the other (sketch or face) in one contiguous curve for this operation to succeed. The resulting Projected curve feature is listed in the Feature list and the curve itself is listed in the Curves list. For best results when selecting a curve, use the Curves list.

1. Click Projected curve feature tool icon.
2. Select the Two sketches option.
3. With focus in the First sketch field, select the First sketch (on the model or in the Feature list).
4. With focus in the Second sketch field, select the Second sketch (on the model or in the Feature list).
5. Complex curves can be reapproximated to create simpler curves. Check Approximate to open options to reapproximate the curve. The original curve is displayed in orange, and the new approximated curve is displayed in magenta.
   - Target degree - Enter the target curve degree for the selected curve.
   - Maximum control points - Enter the maximum number of control points allowed for the selected curve.
   - Tolerance - Tolerance of the selected curve, as a length measurement. Enter the tolerance value.
   - Keep start derivative - Check to keep tangency at the beginning of the selected curve.
   - Keep end derivative - Check to keep tangency at the ending of the selected curve.
   - Show deviation - Check to view the maximum deviation between the original curve and the reapproximated curve.
6. Click Accept checkmark icon to accept.

> 操作说明提取自官方 Help `PartStudio/projected_curve.htm`；同一页面还包含：Steps for Curve to face。

#### 1.15.2 参数说明

**函数接口**

```ts
projectCurves(
  context: Context,
  id: Id,
  definition: {
    curveProjectionType?: CurveProjectionType;
    sketchEdges1: Query;
    sketchEdges2: Query;
    dropTools: Query;
    projectionType: ProjectionType;
    directionQuery: Query;
    oppositeDirection: boolean;
    targets: Query;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `curveProjectionType` | `CurveProjectionType` | 可选 | Optional The method used for generating intersection curves. Default is TWO_SKETCHES . |
| `sketchEdges1` | `Query` | 条件：curveProjectionType is TWO_SKETCHES Edges from a single sketch that will be extruded to perform an intersection | Required if curveProjectionType is TWO_SKETCHES Edges from a single sketch that will be extruded to perform an intersection. |
| `sketchEdges2` | `Query` | 条件：curveProjectionType is TWO_SKETCHES Edges from a single sketch that will be extruded to perform an intersection | Required if curveProjectionType is TWO_SKETCHES Edges from a single sketch that will be extruded to perform an intersection. |
| `dropTools` | `Query` | 条件：curveProjectionType is CURVE_TO_FACE Edges that will be projected onto targets | Required if curveProjectionType is CURVE_TO_FACE Edges that will be projected onto targets . |
| `projectionType` | `ProjectionType` | 条件：curveProjectionType is CURVE_TO_FACE Specifies whether to project along a direction or the face normal of targets | Required if curveProjectionType is CURVE_TO_FACE Specifies whether to project along a direction or the face normal of targets . |
| `directionQuery` | `Query` | 条件：projectionType is DIRECTION Specifies the direction of projection | Required if projectionType is DIRECTION Specifies the direction of projection. |
| `oppositeDirection` | `boolean` | 条件：projectionType is DIRECTION If true, negates the direction supplied by directionQuery | Required if projectionType is DIRECTION If true, negates the direction supplied by directionQuery . |
| `targets` | `Query` | 条件：curveProjectionType is CURVE_TO_FACE Faces, sheet bodies, or solid bodies to project onto | Required if curveProjectionType is CURVE_TO_FACE Faces, sheet bodies, or solid bodies to project onto. |

> 参数来自 `projectCurves`。

#### 1.15.3 UI 设置

> 来自 live UI 采集（`live-evidence/projected_curve.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `curveProjectionType` | 两个草图 曲线到面 | panel |
| `sketchEdges1` | 第一个草图 | panel |
| `sketchEdges2` | 第二个草图 | panel |
| `approximate` | 近似 | checkbox |

#### 1.15.4 截图

![Projected Curve](../reference/onshape/live-evidence/projected_curve.png)

#### 1.15.5 来源

https://cad.onshape.com/help/Content/PartStudio/projected_curve.htm

### 1.16 Routing Curve `PartStudio/routing_curve`

**UI 对应函数（FsDoc feature）**：`routingCurve`

#### 1.16.1 界面功能与操作

**可用位置**：Part Studio

Create a multi-point curve across one or more planes in 3D space (routed path). This is useful for creating pipe routing, wiring, and NURBS curves for advanced surfacing.

1. Click the Routing curve feature on the feature toolbar to open the Routing curve dialog (first image below). The triad manipulator is visible in the graphics area and is placed on the Part Studio origin point (second image below): The triad manipulator adjusts: Adjusting the translation (first image below) or rotation (second image below) along one of the axes creates a solid blue line with a bar…
   - Translation across 3 axes
   - Rotation about 3 axes
   - Translation across 3 planes.
   - Triad manipulator origin point.
2. Select the curve type: Interpolated spline (left); Polyline (right)
   - Interpolated spline - Creates a cubic (degree 3) interpolated spline through all points.
   - Polyline - Creates line segments between each point in the curve. Bend radius - Adds a global Bend radius (length) value for the bend between each segment. The default value is 0 (no bend). This value can be overwritten when editing the in…

> 操作说明提取自官方 Help `PartStudio/routing_curve.htm`；同一页面还包含：Steps: Segments。

#### 1.16.2 参数说明

**函数接口**

> `routingCurve` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `points` | `Array<{ position: Vec3` | 见规范 `routingCurve` |
| `curveType` | `"interpolatedSpline" / "polyline"` | 见规范 `routingCurve` |
| `bendRadius` | `NumericInput` | 见规范 `routingCurve` |
| `targetLength` | `NumericInput` | 见规范 `routingCurve` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `routingCurve`（归一化字段）。

#### 1.16.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 1.16.4 截图

未采集截图：当前 Onshape 会话的工具搜索中无 Routing Curve；该命令需要 Routing 环境/相应订阅。

#### 1.16.5 来源

https://cad.onshape.com/help/Content/PartStudio/routing_curve.htm

### 1.17 Ruled Surface `PartStudio/ruled_surface`

**UI 对应函数（FsDoc feature）**：`ruledSurface`
**内部/低层函数（FsDoc op）**：`opRuledSurface`

#### 1.17.1 界面功能与操作

**可用位置**：Part Studio

Create a ruled surface from an existing edge, sketch line, or curve. The ruled surface is defined by a series of lines between connecting points along the selected edge(s).

1. Click Ruled Surface feature tool icon.
2. Select the Edges and curves for ruled surface.... This can be a single or multiple edge, sketch line, or curve.
3. Specify the Ruled surface type.
   - Normal - The surface is normal to the edge.
   - Tangent - The surface is tangent to the edge.
   - Aligned with direction - The surface is aligned to an alternate direction; for example, a ruled surface aligned to construction geometry or the edge of another object.
   - Angled from direction - The surface is angled from a selected direction; for example, a ruled surface angled to the direction of construction geometry or another object.
4. Specify the Angle for the surface, in relation to the selected edge(s), in degrees. Click the rotation icon to reverse the angle.
5. Specify the Distance from the edge(s). Click on the arrow icon to reverse the direction.
6. (Optional) Select a Reference face. This is the face used as a reference for the Ruled surface. When an edge is first selected for the Ruled surface path, one of its adjacent faces is used as the edge's reference face and is automatically added to the dialog. To select a different or additional reference face (for example, the edge's opposing face), you can select the Reference faces area of the…
7. (Optional) select Vertex overrides. By default, the overall ruled surface definition is governed by the path created by the selected edge(s). However, you can override this behavior and specify the ruled surface definition at any selected point, or multiple points. Select the Vertex overrides area of the dialog, and then select a vertex along the ruled surface path. You can then specify the follo…
   - Ruled surface type - Normal, Tangent, Aligned with direction, or Up to vertex. These are similar to the Ruled surface type above, but with the additional Up to vertex option - Up to a selected point (vertex) or Mate connector (implicit or…
   - Angle - Corner angle, in degrees. Click the rotation icon to reverse the angle.
   - Distance - Corner distance. Click on the arrow icon to reverse the direction.
8. (Optional) Use cubic interpolation - By default, the Ruled surface path uses linear interpolation. For finer continuity between the segments, you can select the cubic interpolation option. An example of linear (left) and cubic (right) interpolation between two mirrored ruled surface segments.
9. (Optional) Show ruled lines - Displays ruled lines on all Ruled surfaces. The ruled lines are set per continuous path. The count can be set from 1 to 100, with 40 as a default.
10. Select the Corner type. Options are:
   - Spun corner (default) - Uses curved spun corners to connect adjacent surface edges, if possible.
   - Extended corner - Uses extended surface lines to connect adjacent surface edges, if possible.
   - Loft corner - Uses loft corners to connect adjacent surface edges, if possible.
   - No corner - Omits corners between adjacent surfaces edges.
11. Click.

> **注意**
> - If you select a direction from which a part or whole of the ruled surface cannot be created, the direction is shown in red within the sketch, indicating it is in error. Select a new direction edge for your alignment.
> - If you select an angle or distance which forces the ruled surfaces to cross into each other, an error is created, and the surface is not visible. The ruled surface displays in red at the top of the Ruled surface dialog and in the Features list.
> - Each Vertex Override can be collapsed or expanded using the dropdown arrow to the left of the Override label.

> 操作说明提取自官方 Help `PartStudio/ruled_surface.htm`。

#### 1.17.2 参数说明

**函数接口**

```ts
opRuledSurface(
  context: Context,
  id: Id,
  definition: {
    path: Query;
    cornerType?: RuledSurfaceCornerType;
    useCubicInterpolation?: boolean;
    width: ValueWithUnits;
    ruledSurfaceType: RuledSurfaceType;
    ruledDirection: Vector;
    angle: ValueWithUnits;
    referenceFaces: Query;
    vertexOverrides: map;
    vertex: Query;
    ruledDirection: Vector;
    width: ValueWithUnits;
    angleFromFaces: ValueWithUnits;
    upToEntity: Query;
    manipulatorPositions: map;
    edge: Query;
    parameter: number;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `path` | `Query` | 必填 | The edges that form the paths for the ruled surface. |
| `cornerType` | `RuledSurfaceCornerType` | 可选 | Optional How corners in the ruled surface are handled. Default is RuledSurfaceCornerType.SPUN . |
| `useCubicInterpolation` | `boolean` | 可选 | Optional Ruled surface will use a cubic interpolation if true . Otherwise, a linear interpolation will be used. Default is true . |
| `width` | `ValueWithUnits` | 必填 | The width of the ruled surface. |
| `ruledSurfaceType` | `RuledSurfaceType` | 必填 | Specifies how the ruled surface is constructed. |
| `ruledDirection` | `Vector` | 条件：ruledSurfaceType is ALIGNED_WITH_VECTOR Ruled surface will be aligned with this vector | Required if ruledSurfaceType is ALIGNED_WITH_VECTOR Ruled surface will be aligned with this vector. |
| `angle` | `ValueWithUnits` | 必填 | The angle at which the ruled surface meets reference faces or ruledDirection . Default is 0 . |
| `referenceFaces` | `Query` | 条件：ruledSurfaceType is ANGLE_FROM_FACE A set of faces from which to measure angleFromFaces | Required if ruledSurfaceType is ANGLE_FROM_FACE A set of faces from which to measure angleFromFaces . |
| `vertexOverrides` | `map` | — |  |
| `vertex` | `Query` | 必填 | A vertex on the path where the override is applied. |
| `ruledDirection` | `Vector` | 必填 | If specified, override will specify local direction of ruled surface along this vector. |
| `width` | `ValueWithUnits` | 条件：ruledDirection != undefined or angleFromFaces != undefined Width of ruled surface at this override | Required if ruledDirection != undefined or angleFromFaces != undefined Width of ruled surface at this override. |
| `angleFromFaces` | `ValueWithUnits` | 必填 | If specified, override will specify direction as an angle to reference faces. This is only applicable if angleFromFaces is also specified at the top level. |
| `upToEntity` | `Query` | 必填 | If specified, override will specify that ruled surface touches upToEntity at override. |
| `manipulatorPositions` | `map` | 必填 | An array of positions for which local CoordSystem s will be returned. |
| `edge` | `Query` | 必填 | One of the input edges. |
| `parameter` | `number` | 必填 | A parameter on the edge. |

> feature 未展开字段；参数来自内部 op `opRuledSurface`。

#### 1.17.3 UI 设置

> 来自 live UI 采集（`live-evidence/ruled_surface.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `surfaceOperationType` | 新建 加入 | panel |
| `edges` | 直纹曲面路径的边和曲线 | panel |
| `ruledType` | 直纹曲面类型 正常 / 正常 / 正常 | text |
| `angle` | 角度 / 0 deg | text |
| `oppositeAngle` | — | panel |
| `distance` | 距离 / 0.025 m | text |
| `oppositeDirection` | — | panel |
| `referenceFaces` | 参考面 | panel |
| `vertexOverrides` | 顶点覆盖 | panel |
| `useCubicInterpolation` | 使用三次插值 | checkbox |
| `showRuledLines` | 显示直纹线 | checkbox |
| `cornerType` | 拐角类型 旋转角点 / 旋转角点 / 旋转角点 | text |

#### 1.17.4 截图

![Ruled Surface](../reference/onshape/live-evidence/ruled_surface.png)

#### 1.17.5 来源

https://cad.onshape.com/help/Content/PartStudio/ruled_surface.htm

### 1.18 Trim Curve `PartStudio/trim_curve`

**UI 对应函数（FsDoc feature）**：`trimCurve`

#### 1.18.1 界面功能与操作

**可用位置**：Part Studio

Trim or extend a curve by a distance or to a bounding entity.

1. Click the Trim curve icon ( Move curve boundary icon ) on the feature toolbar:
2. With Trim selected, select one or more curves in the graphics area.
3. Select how to trim the curve, either:
   - Up to entity - Trims the curve to one or more entities (curve, face, edge, or plane). The curve must intersect the entity: An example of a curve (left) trimmed up to a box face (right).
   - Up to one or more existing Mate connectors. If one does not exist, click the Mate connector icon ( Mate point connector icon ) to create a new implicit Mate connector. The curve does not need to intersect the Mate connector: An example of…
4. Optionally, select a Help point to guide where the curve is trimmed. The curve is trimmed up to the location closest to the help point.
5. Optionally, click the Opposite direction icon ( Opposite direction arrow icon ) to select the opposite section of the curve to trim: A curve is trimmed up to another curve. The trimmed curve and help point are highlighted (left). Using the Opposite direction arrow, the curve is trimmed from the opposite direction (right).
6. Click the checkmark ( Accept checkmark icon )

> **注意**
> - A combination of entities and Mate connectors can be used.

> 操作说明提取自官方 Help `PartStudio/trim_curve.htm`；同一页面还包含：Steps: Extend。

#### 1.18.2 参数说明

**函数接口**

> `trimCurve` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `curves` | `CurveRef[]` | 见规范 `trimCurve` |
| `mode` | `"trim" / "extend"` | 见规范 `trimCurve` |
| `upTo` | `{ kind: "entity"` | 见规范 `trimCurve` |
| `helpPoint` | `PointRef` | 见规范 `trimCurve` |
| `oppositeDirection` | `boolean` | 见规范 `trimCurve` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `trimCurve`（归一化字段）。

#### 1.18.3 UI 设置

> 来自 live UI 采集（`live-evidence/trim_curve.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `moveBoundaryType` | 修剪 延伸 | panel |
| `wires` | 要调整的曲线 | panel |
| `trimTo` | 成形到图元 | panel |
| `helpPoint` | 辅助点 | panel |
| `flipHeuristics` | — | panel |

#### 1.18.4 截图

![Trim Curve](../reference/onshape/live-evidence/trim_curve.png)

#### 1.18.5 来源

https://cad.onshape.com/help/Content/PartStudio/trim_curve.htm

## 2. Part Studio · 核心特征

### 2.1 Add Custom Features `PartStudio/add_custom_features`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`CustomFeatureTarget`

#### 2.1.1 界面功能与操作

**可用位置**：Part Studio

Custom features (and custom tables) are written in a programming language called FeatureScript and are created in an Onshape tab called a Feature Studio. These custom features are able to be added to your Feature toolbar for use in documents to which you have write access. Custom tables are available immediately in the document in which they are created, and you can add them to any other document (from a version). See Custom Tables for more information on adding custom tables to Part Studios, and FeatureScript Custom Tables for information on creating custom tables in FeatureScript.

1. While in a Part Studio, click Add Feature Icon on the Feature toolbar.
2. In the dialog, locate the document in which the desired custom feature is defined: Custom features are linked from specific versions of other documents; the latest version is selected by default. If there is no version, you can request that the document owner (or someone with write access) create one.
   - FeatureScript samples - This filter lists all Onshape-supplied documents containing FeatureScript samples for you to try.
   - Onshape standard filters - Use these filters as you do on the Documents page to locate a specific document.
   - Search box - Enter the name of a document or paste the URL of a document containing FeatureScript (usually acquired through a Share action).
3. Clicking on any document name displays the custom features defined in it.
4. Select the top level icon to insert all custom features inside it (each represented by its own icon on your toolbar), or select one feature. The custom feature icon appears on the Feature toolbar. To remove the custom feature before closing the dialog, select the custom feature in the dialog again. (This toggles the custom feature in and out of the toolbar.)
5. If there is more than one version of the document, the latest version is displayed by default. Click Version graph icon to access the version graph and select a different version.
6. Click the X in the upper-right corner of the dialog to close it.

> **注意**
> - Custom features are linked from specific versions of other documents; the latest version is selected by default. If there is no version, you can request that the document owner (or someone with write access) create one.
> - This is a notification only and no action is required.

> 操作说明提取自官方 Help `PartStudio/add_custom_features.htm`；同一页面还包含：Steps: Add custom features from the same workspace、Steps: Custom features in Enterprise、Steps。

#### 2.1.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `CustomFeatureTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `documentId` | `string` | 见规范 `CustomFeatureTarget` |
| `versionId` | `string` | 见规范 `CustomFeatureTarget` |
| `featureStudioId` | `string` | 见规范 `CustomFeatureTarget` |
| `featureIds` | `string[]` | 见规范 `CustomFeatureTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `CustomFeatureTarget`。

#### 2.1.3 UI 设置

> 来自 live UI 采集（`live-evidence/add_custom_features.json`）。

标签：当前文档 / 其他文档
分类：Featurescript 样例 / 社区聚焦 / 由我所有 / 最近打开过的 / 由我创建的 / 已与我共享 / 公开

#### 2.1.4 截图

![Add Custom Features](../reference/onshape/live-evidence/add_custom_features.png)

#### 2.1.5 来源

https://cad.onshape.com/help/Content/PartStudio/add_custom_features.htm

### 2.2 Body Draft `PartStudio/body_draft`

**UI 对应函数（FsDoc feature）**：`bodyDraft`
**内部/低层函数（FsDoc op）**：`opBodyDraft`

#### 2.2.1 界面功能与操作

**可用位置**：Part Studio

Apply a draft angle to one or more selected parts using a parting surface and a pull direction.

1. Click Body Draft icon to open the Body draft dialog.
2. Click the Draft scope dropdown and select an option:
   - Parts to draft - Implicitly define a draft angle for the part(s). This is a shortcut for holding all the edges of a part.
   - Faces to draft - Implicitly define a draft angle for the selected face(s). This is a shortcut for holding all the edges of a face.
   - Edges to hold - Explicitly define the draft down to the parting entity by holding these individual edges.
3. With focus in the Parts field (or Faces/Edges field, depending on your previous selection), select the entity to draft.
   - When drafting parts, you have the option to select Faces to exclude from the draft.
4. Next, select the Parting entity to split the model into parts along the parting entity and create a draft angle for each with respect to one another.
   - To select a Mate connector as the Parting entity, click the Mate connector button.
   - Select the Draft on self checkbox to use the part itself as the parting entity.
5. With focus in the Pull direction field, click the edge, face, plane, or Mate connector to act as a neutral plane, along the primary axis.
   - To select a Mate connector as the Pull direction, click the Mate connector button.
   - Click the arrow to reverse the pull direction.
6. Increase or decrease the draft angle in the Angle field.
7. Optionally, click the Symmetric checkbox. This option creates a second direction and repeats the feature from both sides of the parting entity. Select a Concave repair option to resolve self-intersections and tight regions:
   - If the Symmetric checkbox is selected, you can also check Match faces at parting to add material beyond the set angle to accommodate both sides meeting at the parting line.
   - Select a Match type: Reference edge - Drafts up to the reference edge that is visible when Match faces at parting is not enabled. Adds material from the edge so the draft meets at the Parting entity. Tangent to face - Brings the draft to w…
   - None - Does not resolve self-intersections or tight corners
   - Radius - Blends corners
   - Mix - Applies a straight region into a radius
8. Click the dropdown to change the Corner type:
   - Extend - Takes the faces out beyond their limit until they meet.
   - Plane - Takes the faces to their limit and creates a new plane to meet the edges.
9. Any material the draft passes through will be removed by default. Optionally, select the Keep material checkbox to keep material the draft passes through. In the example below, the draft on the vertical cylinder passes through the horizontal cylinder on the right side of the model.
10. Click the checkmark icon ( Accept checkmark icon ).

> 操作说明提取自官方 Help `PartStudio/body_draft.htm`。

#### 2.2.2 参数说明

**函数接口**

```ts
opBodyDraft(
  context: Context,
  id: Id,
  definition: {
    selectionType?: BodyDraftSelectionType;
    topEdges: Query;
    bottomEdges: Query;
    faces: Query;
    bodies: Query;
    excludeFaces?: Query;
    angle: ValueWithUnits;
    bothSides?: boolean;
    pullDirection: ValueWithUnits;
    draftOnSelf?: boolean;
    partingObject: unknown;
    matchFacesAtParting?: boolean;
    matchFaceType?: BodyDraftMatchFaceType;
    cornerType?: BodyDraftCornerType;
    concaveRepair?: BodyDraftConcaveRepairType;
    concaveRepairRadius: ValueWithUnits;
    keepMaterial?: boolean;
    showRefs?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `selectionType` | `BodyDraftSelectionType` | 可选 | Optional Topology class for input. Default is EDGES |
| `topEdges` | `Query` | 条件：selectionType is EDGES Edges to draft above parting entity | Required if selectionType is EDGES Edges to draft above parting entity. |
| `bottomEdges` | `Query` | 条件：selectionType is EDGES and bothSides is true Edges to draft with angleBelow | Required if selectionType is EDGES and bothSides is true Edges to draft with angleBelow . |
| `faces` | `Query` | 条件：selectionType is FACES Faces to draft | Required if selectionType is FACES Faces to draft. This will split the face with isoclines those for the draft. Additionally, any existing edges bounding faces will be used if they mark a transition from steep faces to n |
| `bodies` | `Query` | 条件：selectionType is PARTS Parts to draft | Required if selectionType is PARTS Parts to draft. This is equivalent to supplying all faces of the part in faces . |
| `excludeFaces` | `Query` | 可选 | Optional Faces of bodies to exclude from drafting. |
| `angle` | `ValueWithUnits` | 必填 | The draft angle above the parting object. |
| `bothSides` | `boolean` | 可选 | Optional If true , draft on both sides of the parting object. Default is false . |
| `pullDirection` | `ValueWithUnits` | 必填 | The pull direction. |
| `draftOnSelf` | `boolean` | 可选 | Optional If true, then using the drafted part as the parting object. Default is false . |
| `partingObject` | — | 条件：draftOnSelf is false A surface from surfaceGeometry | Required if draftOnSelf is false A surface from surfaceGeometry.fs or a query to a face or sheet body. |
| `matchFacesAtParting` | `boolean` | 可选 | Optional If true, then additional material will be added to make the top and bottom of the draft align. Default is false . |
| `matchFaceType` | `BodyDraftMatchFaceType` | 可选 | Optional How to add material for matchFacesAtParting Default is REFERENCE_EDGE . |
| `cornerType` | `BodyDraftCornerType` | 可选 | Optional The corner treatment to apply. Default is EXTEND . |
| `concaveRepair` | `BodyDraftConcaveRepairType` | 可选 | Optional How to resolve intersecting draft faces. Default is NONE . |
| `concaveRepairRadius` | `ValueWithUnits` | 条件：concaveRepair is RADIUS or MIX | Required if concaveRepair is RADIUS or MIX . The radius for intersection repair. |
| `keepMaterial` | `boolean` | 可选 | Optional If true, an attempt will be made to keep the regions of the part protruding from the tapered faces. Default is false. |
| `showRefs` | `boolean` | 可选 | Optional If true, then debug data will be generated to show the parting surface and draft edges. |

> feature 未展开字段；参数来自内部 op `opBodyDraft`。

#### 2.2.3 UI 设置

> 来自 live UI 采集（`live-evidence/body_draft.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `selectionType` | 拔模范围 要拔模的零件 / 要拔模的零件 / 要拔模的零件 | text |
| `bodies` | 零件 | panel |
| `excludeFaces` | 要排除的面 | panel |
| `draftOnSelf` | 自身拔模 | checkbox |
| `pullDirection` | 拉伸方向 | panel |
| `flipPullDirection` | — | panel |
| `partingObject` | 分型图元 | panel |
| `angle` | 角度 / 3 deg | text |
| `bothSides` | 对称 | checkbox |
| `cornerType` | 拐角类型 延伸 / 延伸 / 延伸 | text |
| `keepMaterial` | 保留材料 | checkbox |

#### 2.2.4 截图

![Body Draft](../reference/onshape/live-evidence/body_draft.png)

#### 2.2.5 来源

https://cad.onshape.com/help/Content/PartStudio/body_draft.htm

### 2.3 Boolean `PartStudio/boolean`

**UI 对应函数（FsDoc feature）**：`booleanBodies`
**内部/低层函数（FsDoc op）**：`opBoolean`

#### 2.3.1 界面功能与操作

**可用位置**：Part Studio

Modify parts by merging parts or surfaces together (Union), removing a part/surface from a target (Subtract), or calculating the intersection between two or more parts or surfaces (Intersect).

1. Click.
2. Select an operation type:
   - Union - Merge parts or surfaces.
   - Subtract - Remove parts, allowing for an offset between parts or surfaces, if desired.
   - Intersect - Merge parts or surfaces, keeping material only where intersections exist.
3. Select tools.
   - Keep tools (optional) - Check to keep the original part and surface entities, or uncheck to remove the them from the Part Studio.

> **注意**
> - Onshape remembers the previous selection for Keep tools when subsequent Boolean tool operations are performed.

> 操作说明提取自官方 Help `PartStudio/boolean.htm`。

#### 2.3.2 参数说明

**函数接口**

```ts
opBoolean(
  context: Context,
  id: Id,
  definition: {
    tools: Query;
    targets: Query;
    operationType: BooleanOperationType;
    targetsAndToolsNeedGrouping?: boolean;
    keepTools?: boolean;
    makeSolid?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `tools` | `Query` | 必填 | The tool bodies. |
| `targets` | `Query` | 条件：OperationType is SUBTRACTION or SUBTRACT_COMPLEMENT , or if targetsAndToolsNeedGrouping is true | Required if OperationType is SUBTRACTION or SUBTRACT_COMPLEMENT , or if targetsAndToolsNeedGrouping is true. The target bodies. |
| `operationType` | `BooleanOperationType` | 必填 | The boolean operation to perform. EXAMPLE BooleanOperationType.UNION will merge any tool bodies that intersect or abut. All tool bodies have to be of the same type (solid or surface). When operating on surfaces, surfaces |
| `targetsAndToolsNeedGrouping` | `boolean` | 可选 | Optional This option is for adjusting the behavior to be more suitable for doing the boolean as part of a body-creating feature (such as extrude). Default is false . |
| `keepTools` | `boolean` | 可选 | Optional If true, the tools do not get consumed by the operation. Default is false. |
| `makeSolid` | `boolean` | 可选 | Optional In case of surface union try to join surfaces into a solid. Default is false. |

> feature 未展开字段；参数来自内部 op `opBoolean`。

#### 2.3.3 UI 设置

> 来自 live UI 采集（`live-evidence/boolean.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `operationType` | 并集 差集 相交 | panel |
| `tools` | 工具 | panel |
| `keepTools` | 保留工具 | checkbox |

#### 2.3.4 截图

![Boolean](./images/boolean.png)

#### 2.3.5 来源

https://cad.onshape.com/help/Content/PartStudio/boolean.htm

### 2.4 Chamfer `PartStudio/chamfer`

**UI 对应函数（FsDoc feature）**：`chamfer`
**内部/低层函数（FsDoc op）**：`opChamfer`

#### 2.4.1 界面功能与操作

**可用位置**：Part Studio

Break sharp edges with a bevel. Define by the distance to break from the edge and by the angle made with the surface.

1. Click Chamfer icon.
2. Select any edges or faces of the part to which to apply the chamfer.
3. Select a measurement type for non-planar adjacent faces. Note that both options behave exactly the same for planar faces.
   - Offset - Sets the distance entered in the Distance field from the starting edge to the chamfer. This option is edge dependent; computation starts at the first selection and then progresses through the chain. The edge selection order can ch…
   - Tangent - Sets the distance entered in the Distance field from the intersection of the tangent of the two adjacent faces to the chamfer. This option is NOT edge dependent. Tangent chamfer with Distance = x:
4. Select the type of operation to perform: Optionally, click the Tolerance options icon and then the dropdown arrow icon to the left of the parameter in order to set the tolerance Precision and Type. See Tolerance options for more information. Onshape remembers the selection for the type of operation and opens the dialog with the last selected option in subsequent operations.
   - Equal distance - Chamfer will extend an equal distance from the edge in both directions.
   - Two distances - Chamfer will extend a different distances in each direction.
   - Distance and angle - Chamfer will extend the specified distance in one direction and by the specified angle in the other.
5. Enter the distance(s) for the chamfer. Onshape defaults to 45 degrees for the angle, but remembers the last inputted distance value for Equal distance and Distance and angle chamfers.
6. If you selected Two distances or Distance and angle, click the arrow button to flip the direction of all edges, or specify individual edges to flip in the Direction overrides field.
7. Optionally, check Tangent propagation to extend the selection along surrounding edges.
8. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the selection for the type of operation and opens the dialog with the last selected option in subsequent operations.

> 操作说明提取自官方 Help `PartStudio/chamfer.htm`。

#### 2.4.2 参数说明

**函数接口**

```ts
opChamfer(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
    chamferType: ChamferType;
    width: ValueWithUnits;
    width1: ValueWithUnits;
    width2: ValueWithUnits;
    angle: ValueWithUnits;
    oppositeDirection: boolean;
    tangentPropagation?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Edges and faces to chamfer. |
| `chamferType` | `ChamferType` | 必填 | Determines where the new edges of the chamfer are positioned. EXAMPLE ChamferType.EQUAL_OFFSETS places both new edges width away from each original edge. EXAMPLE ChamferType.TWO_OFFSETS places edges width1 and width2 awa |
| `width` | `ValueWithUnits` | 条件：chamferType is EQUAL_OFFSETS or OFFSET_ANGLE | Required if chamferType is EQUAL_OFFSETS or OFFSET_ANGLE . EXAMPLE 0.2 * inch |
| `width1` | `ValueWithUnits` | 条件：chamferType is TWO_OFFSETS | Required if chamferType is TWO_OFFSETS . |
| `width2` | `ValueWithUnits` | 条件：chamferType is TWO_OFFSETS | Required if chamferType is TWO_OFFSETS . |
| `angle` | `ValueWithUnits` | 条件：chamferType is OFFSET_ANGLE | Required if chamferType is OFFSET_ANGLE . |
| `oppositeDirection` | `boolean` | 条件：chamferType is OFFSET_ANGLE or TWO_OFFSETS | Required if chamferType is OFFSET_ANGLE or TWO_OFFSETS . true to reverse the two edges. |
| `tangentPropagation` | `boolean` | 可选 | Optional true to propagate the chamfer along edges tangent to those passed in. Defaults to false . |

> feature 未展开字段；参数来自内部 op `opChamfer`。

#### 2.4.3 UI 设置

> 来自 live UI 采集（`live-evidence/chamfer.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `entities` | 要创建倒角的图元 | panel |
| `chamferMethod` | 测量 偏移 / 偏移 / 偏移 | text |
| `chamferType` | 倒角类型 等距离 / 等距离 / 等距离 | text |
| `width` | 距离 / 0.005 m | text |
| `tangentPropagation` | 切向延伸 | checkbox |

#### 2.4.4 截图

![Chamfer](./images/chamfer.png)

#### 2.4.5 来源

https://cad.onshape.com/help/Content/PartStudio/chamfer.htm

### 2.5 Composite Part `PartStudio/composite_part`

**UI 对应函数（FsDoc feature）**：`compositePart`
**内部/低层函数（FsDoc op）**：`opCreateCompositePart`, `opModifyCompositePart`

#### 2.5.1 界面功能与操作

**可用位置**：Part Studio

A part comprised of selected bodies (parts, surfaces, curves, and/or points) grouped together to act as one part. You can create a closed composite part (one which consumes the bodies involved) or an open composite part (one that does not consume the bodies involved).

1. Click Composite part icon.
2. Select the parts, curves, surfaces, and/or points (also referred to as 'bodies') to be involved in the composite part: Notice that a Composite part is listed below the parts in the list; the selected bodies (entities) are listed in the Composite part 1 dialog box (you can rename this feature).
3. Check the Closed checkbox to indicate that the bodies involved should no longer exist as separate entities. Leave the box unchecked to indicate that the bodies should remain as separate entities in addition to being part of the composite part. (Above) Image of closed composite body (Composite part 1, created by the feature Composite part 1): the selected surfaces are consumed and no longer listed…
4. When satisfied with your selections, click the checkmark Accept checkmark icon to accept and close the dialog.

> 操作说明提取自官方 Help `PartStudio/composite_part.htm`。

#### 2.5.2 参数说明

**函数接口**

```ts
opCreateCompositePart(
  context: Context,
  id: Id,
  definition: {
    bodies: Query;
    closed?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bodies` | `Query` | 必填 | Bodies from which to create the composite part. . |
| `closed` | `boolean` | 可选 | Optional A closed composite part consumes its constituent bodies, so that they are not available interactively for individual selection. Default is false . |

> feature 未展开字段；参数来自内部 op `opCreateCompositePart`。

#### 2.5.3 UI 设置

> 来自 live UI 采集（`live-evidence/composite_part.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `bodies` | 图元 | panel |
| `closed` | 闭合 | checkbox |

#### 2.5.4 截图

![Composite Part](../reference/onshape/live-evidence/composite_part.png)

#### 2.5.5 来源

https://cad.onshape.com/help/Content/PartStudio/composite_part.htm

### 2.6 Decal `PartStudio/decal`

**UI 对应函数（FsDoc feature）**：`decal`

#### 2.6.1 界面功能与操作

**可用位置**：Part Studio

Place an image decal on a planar surface or cylinder.

1. Select the Decal icon ( Decal icon ) in the Feature toolbar.
2. Click Select image to open the Select image dialog. Do one of the following:
3. Choose to insert an image from the current document, other documents, or from an image library. If there are no image files listed, use the Import link at the bottom of the dialog.
   - Current document - Select an image (or use the Search bar to find one) from the currently active document. You can also Create a version or view the Version graph of the document.
   - Other documents - Select an image (or use the Search bar to find one) from other documents in your company.
   - Libraries - Select an image (or use the Search bar to find one) from an image library. Select a library from the dropdown menu, then select an image. For more information on image libraries, see the Image libraries topic.
4. Select the face on which to place the decal. Currently, only planar or cylindrical faces are supported:
5. Enter an Angle for the decal, in degrees. Click the Angle opposite direction icon to flip the angle in the opposite direction.
6. Enter a U shift value for the first direction in a length unit
7. Enter a V shift value for the second direction in a length unit.
8. Optionally, check Realign to align the decal to a new location via the Placement origin and Horizontal reference fields and/or the transform manipulator in the graphics area. The Horizontal reference field realigns the decal's horizontal axis to an edge. Use your mouse to select an edge in the graphics area. This is useful if you would like the decal to align to an angled edge of your model (as s…
   - The Placement origin field realigns the decal's center origin to a Mate connector's Z-axis. Use your mouse to select an explicit Mate connector (shown below) or hover over the graphics area with your mouse to create an implicit Mate connec…
   - Use the U or V manipulators to move the decal left/right or up/down, respectively.
   - Use the angle manipulator to rotate the decal between 0 and 360 degrees.
   - Use the size manipulator to resize the decal larger/smaller, while maintaining its aspect ratio. Transform manipulators from left to right: V manipulator, U manipulator, angle manipulator, size manipulator
9. Do one of the following: Uncheck Maintain aspect ratio:
   - With Maintain aspect ratio checked: Select either Width or Height from the dropdown. Enter a value in the Width or Height field. The decal is resized in both directions relatively; Both width and height of the decal remain locked together…
   - Enter the Width value to modify the width of the decal in a length unit.
   - Enter the Height value to modify the height of the decal in a length unit.
   - The decal is resized in both directions independent of each other; Both width and height of the decal are not locked together.
10. Click the checkmark to accept the new decal.

> **注意**
> - If the Face is selected prior to clicking the Decal feature on the Feature toolbar, that face is pre-populated in the Face field in the Decal dialog.
> - Surfaces have three directions: U, V, and Normal. The U and V represent the X and Y directions of the surface.

> 操作说明提取自官方 Help `PartStudio/decal.htm`。

#### 2.6.2 参数说明

**函数接口**

> `decal` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `image` | `{ source: "currentDocument" / "otherDocument" / "machine" / "imageLibrary"` | 见规范 `decal` |
| `face` | `FaceRef` | 见规范 `decal` |
| `angle` | `NumericInput` | 见规范 `decal` |
| `flipAngle` | `boolean` | 见规范 `decal` |
| `uShift` | `NumericInput` | 见规范 `decal` |
| `vShift` | `NumericInput` | 见规范 `decal` |
| `realign` | `boolean` | 见规范 `decal` |
| `origin` | `MateConnectorRef` | 见规范 `decal` |
| `referencePoint` | `PointRef` | 见规范 `decal` |
| `horizontalReference` | `FaceRef / EdgeRef / MateConnectorRef` | 见规范 `decal` |
| `width` | `NumericInput` | 见规范 `decal` |
| `height` | `NumericInput` | 见规范 `decal` |
| `maintainAspectRatio` | `boolean` | 见规范 `decal` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `decal`（归一化字段）。

#### 2.6.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 图片 | Current document / Other documents / Machine / Image library | `image` |
| 目标面 | 平面或圆柱面 | `face` |
| 旋转 | Angle；Angle opposite direction | `angle`、`flipAngle` |
| 位置 | U shift / V shift；Realign；Placement origin | `uShift`、`vShift`、`realign`、`origin` |
| 对齐 | Reference point；Horizontal reference | `referencePoint`、`horizontalReference` |
| 尺寸 | Width / Height；Maintain aspect ratio | `width`、`height`、`maintainAspectRatio` |

#### 2.6.4 截图

未采集截图：当前 Onshape 会话的工具搜索中无 Decal；该命令需要选面后的外观上下文或相应订阅。

#### 2.6.5 来源

https://cad.onshape.com/help/Content/PartStudio/decal.htm

### 2.7 Delete Face `PartStudio/delete_face`

**UI 对应函数（FsDoc feature）**：`deleteFace`
**内部/低层函数（FsDoc op）**：`opDeleteFace`

#### 2.7.1 界面功能与操作

**可用位置**：Part Studio

Remove geometry from a part. Select whether to heal the surrounding faces (by extending until they intersect), cap the void, or leave the void open. This Direct Editing tool is especially convenient if you don't have the parametric history of the part, as is often the case with an imported part.

1. Click Delete faces icon.
2. On the model, select the part face or faces to delete.
3. Select how to treat the remaining void: Onshape remembers the selection for how to treat the void and opens the dialog with the last selected option in subsequent operations.
   - Heal - Extend the surrounding faces until they intersect.
   - Cap - Place a face over the remaining void.
   - Leave open - Do nothing, leaving the face removed and void visible; this creates a surface out of the existing solid.
4. Check Delete fillet faces to indicate whether or not to delete the adjacent filleted faces as well.
5. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the selection for how to treat the void and opens the dialog with the last selected option in subsequent operations.
> - The Create Selection arrow (next to the Faces field) is useful when selecting related faces for Delete face.

> 操作说明提取自官方 Help `PartStudio/delete_face.htm`。

#### 2.7.2 参数说明

**函数接口**

```ts
opDeleteFace(
  context: Context,
  id: Id,
  definition: {
    deleteFaces: Query;
    includeFillet: boolean;
    capVoid: boolean;
    leaveOpen?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `deleteFaces` | `Query` | 必填 | Faces to delete. |
| `includeFillet` | `boolean` | 必填 | true to also delete fillets adjacent to the input faces. |
| `capVoid` | `boolean` | 必填 | If capVoid is true and the deleted face cannot be filled by extending the surrounding faces, will attempt to replace the face with a planar face. |
| `leaveOpen` | `boolean` | 可选 | Optional If leaveOpen is true the void from deleting faces is left open, potentially creating a surface out of a solid body. Default is false . |

> feature 未展开字段；参数来自内部 op `opDeleteFace`。

#### 2.7.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 要删除的面；可 Create Selection | `deleteFaces` |
| 修复 | Heal / Cap / Leave open | `capVoid`、`leaveOpen` |
| 圆角 | Delete fillet faces | `includeFillet` |

#### 2.7.4 截图

![Delete Face](./images/delete_face.png)

#### 2.7.5 来源

https://cad.onshape.com/help/Content/PartStudio/delete_face.htm

### 2.8 Delete Part `PartStudio/delete_part`

**UI 对应函数（FsDoc feature）**：`deleteBodies`
**内部/低层函数（FsDoc op）**：`opDeleteBodies`

#### 2.8.1 界面功能与操作

**可用位置**：Part Studio

Delete one or more parts or surfaces; this is a parametric operation that creates a delete-part feature and is able to be undone.

1. Click Delete part icon. When deleting a non-composite part, the selection in the dropdown is irrelevant. Just select the part to be deleted. To use Delete part with a composite part, see Converting closed composite parts to individual parts for more information.
2. Select the part or surface to delete.
3. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/delete_part.htm`。

#### 2.8.2 参数说明

**函数接口**

```ts
opDeleteBodies(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Entities to delete. Passing in entities other than bodies deletes their owning bodies. |

> feature 未展开字段；参数来自内部 op `opDeleteBodies`。

#### 2.8.3 UI 设置

> 来自 live UI 采集（`live-evidence/delete_part.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `compositePartOption` | 删除复合零件 / 删除复合零件 / 删除复合零件 | text |
| `entities` | 要删除的图元 | panel |

#### 2.8.4 截图

![Delete Part](../reference/onshape/live-evidence/delete_part.png)

#### 2.8.5 来源

https://cad.onshape.com/help/Content/PartStudio/delete_part.htm

### 2.9 Derived `PartStudio/derived`

**UI 对应函数（FsDoc feature）**：`importDerived`

#### 2.9.1 界面功能与操作

**可用位置**：Part Studio

Insert Part Studios, parts, surfaces, curves, sketches, planes, active sheet metal models, or mate connectors with the parent instance from one Part Studio into another in the same or a different document (thereby linking the documents ), with an associative link. You can also insert these entities into a Part Studio from a different version of the same document.

1. While in a Part Studio, click the Derive feature icon ( Derive Feature Icon ).
2. Click the Select Part Studio field to open the Select Part Studio dialog, with a list of Part Studios in this document and their features:
3. You can select Current document and derive from a different version, or you can select Other documents and select from their features and parts (shown below).
4. Use the filters and search bar to find and select a document.
   - You can search by part/assembly name and other properties, including custom properties.
   - Search accepts multiple words as well as non-alphanumeric characters, such as punctuation.
   - The filter Filter search results button icon to the left of the search bar shows common properties (or all properties) to search by. You are able to use more than one filter at a time.
   - Each search result indicates which type of entity fulfills the search criteria by the icon preceding the name, followed by the name of the entity. Below that, the workspace or version icon, the document name and workspace name (or version…
5. Select any Part Studios, parts, surfaces, sketches. planes, curves, active sheet metal models, or mate connectors.
6. (Optional) Check Preserve active sheet metal models to derive an active sheet metal model into the Part Studio. The sheet metal model, flat pattern, and associated flat pattern sketches are derived and you can continue to work on the sheet metal model in this Part Studio (for example, add a joint, flange, or hem). When unchecked, any imported active sheet metal model is treated as a derived part,…
7. Click the X button at the top right of the Select Part Studio dialog. The derived parts/Part Studios are inserted and placed relative to their base Part Studio's origin point.
8. Click the Locations field and select a new location. In the example below, the mate connector on top of the box part is used as the location. Explicit or implicit mate connectors can be selected or created for the location (their coordinate system is used for the derived part/Part Studio orientation). The derived part uses this new location as the Base origin for placement (shown below right). De…
9. Additional locations can be created using explicit or implicit mate connectors. This creates additional derived instances, for example, the additional triangle part that is oriented to the box' s right side mate connector's z-axis.
10. Select a Placement method:
   - Base origin - The derived part/Part Studio placement follows the base Part Studio's origin.
   - Base mate connector - Selecting this option adds point selectors to the included mate connectors on derived part/Part Studios. Selecting one of these mate connectors bases the placement of the derived part/Part Studio on this mate connecto…
11. With Include mate connectors checked, any mate connectors associated with the derived part/Part Studio are also included in the derived feature (shown below left). Uncheck to include the part/Part Studio without any associated mate connectors (shown below right).
12. With Include properties checked by default, all metadata properties from the source entity are copied to the new derived entity. Uncheck the box to persist only name, material, and appearance properties. Onshape will remember your selection for future actions.
13. Click the checkmark ( Green accept checkmark icon ) to accept the Derived feature.

> **注意**
> - If the list is lengthy, use the Search box to search for a Part Studio or feature by name.
> - Click Sort ( Sort and reorder icon ) and select Name: A to Z or Name: Z to A to order the listed items by name. See Inserting from current or other document for more information.
> - You can select from other documents only if that document has one or more versions. A notice is displayed regarding the state of the document: if no version exists or if a newer version exists, with an option to create a version immediately if necessary. See Linking Documents for more information.

> 操作说明提取自官方 Help `PartStudio/derived.htm`。

#### 2.9.2 参数说明

**函数接口**

> `importDerived` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `source` | `{
    documentId?: string` | 见规范 `importDerived` |
| `partStudioId` | `string` | 见规范 `importDerived` |
| `versionId` | `string` | 见规范 `importDerived` |
| `elementId` | `string` | 见规范 `importDerived` |
| `entities` | `Array<BodyRef / FaceRef / CurveRef / SketchRef / PlaneRef / MateConnectorRef>` | 见规范 `importDerived` |
| `placement` | `{ kind: "baseOrigin" } / { kind: "baseMateConnector"` | 见规范 `importDerived` |
| `locations` | `MateConnectorRef[]` | 见规范 `importDerived` |
| `includeMateConnectors` | `boolean` | 见规范 `importDerived` |
| `flipDirection` | `boolean` | 见规范 `importDerived` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `importDerived`（归一化字段）。

#### 2.9.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 源 | 文档/Part Studio/版本/元素与实体 | `source` |
| 放置 | Base origin / Base mate connector | `placement` |
| 位置 | Locations（Mate connector） | `locations` |
| 附加 | Include mate connectors；Flip direction | `includeMateConnectors`、`flipDirection` |

#### 2.9.4 截图

![Derived](./images/derived.png)

#### 2.9.5 来源

https://cad.onshape.com/help/Content/PartStudio/derived.htm

### 2.10 Draft `PartStudio/draft`

**UI 对应函数（FsDoc feature）**：`draft`
**内部/低层函数（FsDoc op）**：`opDraft`

#### 2.10.1 界面功能与操作

**可用位置**：Part Studio

Apply a draft angle to one or more selected faces, or a parting line, in order to facilitate pulling a part from a mold. For information on analyzing a draft, see Draft analysis.

1. Click Draft icon and select Neutral plane.
2. With focus on the Neutral plane field in the dialog, click on the entity to act as the neutral plane. (You can select the face of the part or a Mate connector to act as a neutral plane.)
3. Click in the Entities to draft field, then select (all of) the faces to which to apply the draft.
4. Specify the degree of draft in the numeric field.
5. Indicate whether to apply the draft along tangent propagation; this applies the draft to all tangent faces. Note that: Tangent propagation selects only faces that are steeper than the draft angle. In all cases, fillets that are not steep will be reapplied.
6. Optionally, indicate to Reapply fillets: steep fillet faces are treated as draft faces, not fillet faces. This converts those fillet faces to cones. Frequently, with large draft angles, this produces undesirable geometry. Leaving Reapply fillets unchecked, steep fillet faces are treated as fillets and reblended. This results in cylindrical faces instead of cones, and more often produces a desirab…

> 操作说明提取自官方 Help `PartStudio/draft.htm`；同一页面还包含：Steps for parting line。

#### 2.10.2 参数说明

**函数接口**

```ts
draft(
  context: Context,
  id: Id,
  definition: {
    draftFeatureType?: DraftFeatureType;
    neutralPlane: Query;
    draftFaces: Query;
    pullDirectionEntity: Query;
    partingEdges: Query;
    hintFaces?: Query;
    partingLineSides: PartingLineSides;
    alongPull: boolean;
    angle: ValueWithUnits;
    pullDirection?: boolean;
    secondAngle: ValueWithUnits;
    secondPullDirection?: boolean;
    tangentPropagation?: boolean;
    referenceEdgePropagation?: boolean;
    reFillet?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `draftFeatureType` | `DraftFeatureType` | 可选 | Optional Specifies a NEUTRAL_PLANE or PARTING_LINE draft. Default is NEUTRAL_PLANE . |
| `neutralPlane` | `Query` | 条件：draftFeatureType is NEUTRAL_PLANE A planar face or mate connector defining both the neutral plane and pull direction of the the draft | Required if draftFeatureType is NEUTRAL_PLANE A planar face or mate connector defining both the neutral plane and pull direction of the the draft. The intersection of the drafted faces and the neutral plane remains uncha |
| `draftFaces` | `Query` | 条件：draftFeatureType is NEUTRAL_PLANE The faces to draft for a NEUTRAL_PLANE draft | Required if draftFeatureType is NEUTRAL_PLANE The faces to draft for a NEUTRAL_PLANE draft. |
| `pullDirectionEntity` | `Query` | 条件：draftFeatureType is PARTING_LINE An entity defining the pull direction of the draft | Required if draftFeatureType is PARTING_LINE An entity defining the pull direction of the draft. This entity should conform to the ALLOWS_DIRECTION specification in QueryFilterCompound . |
| `partingEdges` | `Query` | 条件：draftFeatureType is PARTING_LINE Edges defining the parting line of the draft | Required if draftFeatureType is PARTING_LINE Edges defining the parting line of the draft. These edges will remain unchanged as some adjacent faces, as defined by partingLineSides , are drafted. |
| `hintFaces` | `Query` | 可选 | Optional For Onshape internal use. For PARTING_LINE draft, specifies in advance which adjacent faces of partingEdges should be treated as more along the pull direction. When unspecified, the feature will use a geometric  |
| `partingLineSides` | `PartingLineSides` | 条件：draftFeatureType is PARTING_LINE Specifies whether to draft one or both faces adjacent to the parting edges, and whether the draft should be symmetrical if drafting both faces | Required if draftFeatureType is PARTING_LINE Specifies whether to draft one or both faces adjacent to the parting edges, and whether the draft should be symmetrical if drafting both faces. See PartingLineSides . |
| `alongPull` | `boolean` | 条件：PartingLineSides is ONE_SIDED Specifies which face will be drafted in a ONE_SIDED PARTING_LINE draft | Required if PartingLineSides is ONE_SIDED Specifies which face will be drafted in a ONE_SIDED PARTING_LINE draft. If true , the face which is more along the pull direction from the perspective of the parting edge is draf |
| `angle` | `ValueWithUnits` | 必填 | The draft angle, must be between 0 and 89.9 degrees. EXAMPLE 3 * degree |
| `pullDirection` | `boolean` | 可选 | Optional Whether the pull direction of the draft should be reversed. In equivalent terms, whether the draft should use -angle as the draft angle ( true ), or angle as the draft angle ( false ). Default is false . |
| `secondAngle` | `ValueWithUnits` | 条件：PartingLineSides is TWO_SIDED The second draft angle for a TWO_SIDED PARTING_LINE draft | Required if PartingLineSides is TWO_SIDED The second draft angle for a TWO_SIDED PARTING_LINE draft. Must be between 0 and 89.9 degrees. Note that when using TWO_SIDED , angle will be applied to faces that are away from  |
| `secondPullDirection` | `boolean` | 可选 | Optional Whether the pull direction of the draft should be reversed for the second angle of a TWO_SIDED draft. In equivalent terms, whether the draft should use -secondAngle as the second draft angle ( true ), or secondA |
| `tangentPropagation` | `boolean` | 可选 | Optional For a NEUTRAL_PLANE draft, true to propagate draft across tangent faces. Default is false . |
| `referenceEdgePropagation` | `boolean` | 可选 | Optional For a PARTING_LINE draft, true to extend the parting line across connected edges of already included faces and tangent faces. Default is false . |
| `reFillet` | `boolean` | 可选 | Optional true to attempt to defillet draft faces before the draft and reapply the fillets after. Default is false . |

> 参数来自 `draft`。

#### 2.10.3 UI 设置

> 来自 live UI 采集（`live-evidence/draft.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `draftFeatureType` | 中性面 分型线 | panel |
| `neutralPlane` | 中性面 | panel |
| `draftFaces` | 要拔模的图元 | panel |
| `angle` | 拔模角度 / 3 deg | text |
| `pullDirection` | — | panel |
| `tangentPropagation` | 切向延伸 | checkbox |
| `reFillet` | 重新应用圆角 | checkbox |

#### 2.10.4 截图

![Draft](./images/draft.png)

#### 2.10.5 来源

https://cad.onshape.com/help/Content/PartStudio/draft.htm

### 2.11 Enclose `PartStudio/enclose`

**UI 对应函数（FsDoc feature）**：`enclose`
**内部/低层函数（FsDoc op）**：`opEnclose`

#### 2.11.1 界面功能与操作

**可用位置**：Part Studio

Create a part by selecting all boundaries surrounding an empty space to form a solid. Use any set of surfaces and solids (including planes and faces) that intersect each other or connect at a boundary to create a volume. Create a new part or modify an existing one by adding, removing, or intersecting parts.

1. Click Enclose icon.
2. Select a Result operation type:
   - New - Create new material that results in a new part.
   - Add - Create material added to the existing material.
   - Remove - Take material away from a part.
   - Intersect - Leave material only where intersections exist.
3. Select the entities that surround the volume to be enclosed. Entities must intersect. Optionally select Keep tools to retain the selected entities at the creation of the new part. If Keep tools is not selected, those owning parts of any selection (not from a sketch or a plane) will be deleted.
4. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/enclose.htm`。

#### 2.11.2 参数说明

**函数接口**

```ts
opEnclose(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Bodies and faces for enclosure. |

> feature 未展开字段；参数来自内部 op `opEnclose`。

#### 2.11.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Result | New / Add / Remove / Intersect | `operation`（`ui-only`） |
| 边界 | 曲面、平面、面、零件；必须形成封闭体积 | `entities` |
| Keep tools | 保留边界实体 | `keepTools`（`ui-only`） |

#### 2.11.4 截图

![Enclose](./images/enclose.png)

#### 2.11.5 来源

https://cad.onshape.com/help/Content/PartStudio/enclose.htm

### 2.12 External Thread `PartStudio/external_thread`

**UI 对应函数（FsDoc feature）**：`externalThread`

#### 2.12.1 界面功能与操作

**可用位置**：Part Studio

Create ANSI and ISO standard threads on convex cylindrical faces, like shafts and bolts. Threads appear as dashed lines at the top of the cylindrical face in drawings.

1. Select an edge or edges of either a shaft or other convex cylindrical face on your model. You can select multiple edges at once if they are the same size. For different sizes, create additional External thread features.
2. Click External thread tool icon: The External thread dialog opens:
3. Select a standard.
4. ANSI
5. ISO
6. The Size is automatically selected based on the standard selected and the cylinder diameter. If you change the standard, you must manually select a size in order for the automatic sizing to be provided.
7. Select the number of threads per inch (for ANSI standard) or Pitch (for ISO standard).
8. Select either Blind (extend the threads to the Length specification) or Up to Next (extend the threads to the next Face).
9. Add an optional Chamfer at the top of the thread:
   - Check the box next to Add chamfer.
   - Specify the distance of the chamfer, how far down the shaft from the surface.
   - Specify the angle of the chamfer.
10. Add an optional Undercut at the bottom of the shaft. Undercut diameters default to 0.015" diametrically below the minor diameter. The length defaults to 2X the pitch of the thread. These measurements autosize with different thread/pitch combinations.
11. Add an optional split face, if needed (not available when Undercut is selected).
12. Click Accept checkmark icon.

> **注意**
> - You can select multiple edges at once if they are the same size. For different sizes, create additional External thread features.
> - A cosmetic thread is a visual representation of a thread that does not affect geometry. Onshape displays cosmetic threads for External threads and tapped Holes in Part Studios. This allows for faster iteration and regeneration, since the thread geometry does not need to be recalculated. Cosmetic th…

> 操作说明提取自官方 Help `PartStudio/external_thread.htm`。

#### 2.12.2 参数说明

**函数接口**

> `externalThread` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edges` | `EdgeRef[]` | 见规范 `externalThread` |
| `standard` | `"ANSI" / "ISO"` | 见规范 `externalThread` |
| `size` | `string` | 见规范 `externalThread` |
| `threadsPerInch` | `number` | 见规范 `externalThread` |
| `pitch` | `NumericInput` | 见规范 `externalThread` |
| `endBound` | `"blind" / "upToNext"` | 见规范 `externalThread` |
| `length` | `NumericInput` | 见规范 `externalThread` |
| `chamfer` | `{ length: NumericInput` | 见规范 `externalThread` |
| `undercut` | `{ diameter: NumericInput` | 见规范 `externalThread` |
| `splitFace` | `boolean` | 见规范 `externalThread` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `externalThread`（归一化字段）。

#### 2.12.3 UI 设置

> 来自 live UI 采集（`live-evidence/externalThread.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `entities` | 圆柱边 | panel |
| `branchOfStandard` | 标准 ANSI 尺寸 1/4 螺纹/英寸 20 tpi / ANSI / ANSI / 1/4 / 1/4 / 20 tpi / 20 tpi | text |
| `standard` | ANSI / ANSI / ANSI | text |
| `size` | 1/4 / 1/4 / 1/4 | text |
| `pitch` | 20 tpi / 20 tpi / 20 tpi | text |
| `depthType` | 给定深度 / 给定深度 / 给定深度 | text |
| `threadDepth` | 长度 / 0.01 m | text |
| `addChamfer` | 添加倒角 | checkbox |
| `addUndercut` | 添加底切 | checkbox |
| `splitFace` | 分割面 | checkbox |

#### 2.12.4 截图

![External Thread](./images/externalThread.png)

#### 2.12.5 来源

https://cad.onshape.com/help/Content/PartStudio/external_thread.htm

### 2.13 Extrude `PartStudio/extrude`

**UI 对应函数（FsDoc feature）**：`extrude`
**内部/低层函数（FsDoc op）**：`opExtrude`

#### 2.13.1 界面功能与操作

**可用位置**：Sketch, Part Studio　　**快捷键**：`Shift+e`

Add depth to a selected region or planar face along a straight path. Create a new part or surface or modify an existing one by adding or removing material, or intersecting parts in its path. Use Extrude to create parts, surfaces, or thin extrudes.

1. Click Extrude icon.
2. Select Solid Creation type. When Extrude Solid is selected at the time a sketch is open, Onshape automatically selects all the closed regions in the sketch, and if present, nested entities: Onshape remembers the selection (Solid, Surface, or Thin) and opens the dialog with the last selected option in subsequent operations.
3. Select a Result operation type:
   - New - Create new material that results in a new part.
   - Add - Create material added to the existing material.
   - Remove - Take material away from a part.
   - Intersect - Leave material only where intersections exist.
4. Select Faces and sketch regions to extrude.
5. Select End type: Up to next - Up to the next face or faces encountered in the specified direction. If it doesn’t completely terminate, then the Extrude fails. Up to face - Up to the infinite face underlying the selected face or plane. Up to part - Up to the next part or surface encountered in the specified direction. Up to vertex - Up to a selected point (vertex) or Mate connector (implicit or ex…
   - Blind - To a specified distance (as entered in the Depth field). Optionally, click the Tolerance options icon and then the dropdown arrow icon to the left of the parameter in order to set the tolerance Precision and Type. See Tolerance opt…
   - Through all - Through all selected parts.
6. Specify whether to switch to the opposite direction, optional, Opposite direction arrow icon.
7. Direction - Check this option to extrude directionally along an axis. For example, a line perpendicular to the sketch or a Mate connector Z axis:
8. Starting Offset - Check this option to offset the extrusion a set distance from the sketch plane. Select the Start type:
   - Blind - Start from a specified distance (as entered in the Depth field).
   - Entity - Start from a specified entity parallel to the extruded entity's sketch plane. This could be a part, face, or Mate connector. Click the Mate connector icon to create an implicit Mate connector in the graphics area, from which to st…
9. Symmetric - Check this option to extrude symmetrically on both sides of the selected plane or sketch. Symmetric is only available for Blind and Through all end types.
10. Check Draft to create an automatic draft during the Extrude operation with the sketch plane as the neutral plane, and specify the number of degrees for the draft. Optionally, click the opposite direction icon to flip the direction of the draft.
11. Optionally, check to extrude in a second end position about the sketch plane. Extruding in a second end position offers all the same end conditions and a separate depth field, as well as the option to create a draft (with the sketch plane as the neutral plane) and flip the draft in the opposite direction.
12. Enter a depth (for each end position, if necessary).
13. If necessary, select a Merge scope (or Merge with all) to select parts or surfaces with which to merge the new (additional) part or surface.
14. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the selection (Solid, Surface, or Thin) and opens the dialog with the last selected option in subsequent operations.
> - You can use the Preview slider to visualize the result before accepting the feature (with the check).

> 操作说明提取自官方 Help `PartStudio/extrude.htm`；同一页面还包含：Steps for creating surfaces、Steps for creating thin extrudes、Steps for extruding on a sheet metal flat pattern。

#### 2.13.2 参数说明

**函数接口**

```ts
extrude(
  context: Context,
  id: Id,
  definition: {
    bodyType?: ExtendedToolBodyType;
    entities: Query;
    surfaceEntities: Query;
    endBound?: BoundingType;
    oppositeDirection?: boolean;
    depth: ValueWithUnits;
    endBoundEntityFace: Query;
    endBoundEntityBody: Query;
    endBoundEntityVertex: Query;
    hasOffset?: boolean;
    offsetDistance: ValueWithUnits;
    offsetOppositeDirection?: boolean;
    hasDraft?: boolean;
    draftAngle: ValueWithUnits;
    draftPullDirection?: boolean;
    hasSecondDirection?: boolean;
    secondDirectionBound?: BoundingType;
    secondDirectionOppositeDirection?: boolean;
    secondDirectionDepth: ValueWithUnits;
    secondDirectionBoundEntityFace: Query;
    secondDirectionBoundEntityBody: Query;
    secondDirectionBoundEntityVertex: Query;
    hasSecondDirectionOffset?: boolean;
    secondDirectionOffsetDistance: ValueWithUnits;
    secondDirectionOffsetOppositeDirection?: boolean;
    hasSecondDirectionDraft?: boolean;
    secondDirectionDraftPullDirection?: boolean;
    operationType?: NewBodyOperationType;
    defaultScope?: boolean;
    booleanScope: Query;
    wallShape: Query;
    thickness1: ValueWithUnits;
    thickness2: ValueWithUnits;
    flipWall?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bodyType` | `ExtendedToolBodyType` | 可选 | Optional Specifies a SOLID or SURFACE or THIN extrude. Default is SOLID . |
| `entities` | `Query` | 条件：bodyType is SOLID The planar faces and/or sketch regions to extrude | Required if bodyType is SOLID The planar faces and/or sketch regions to extrude. EXAMPLE qSketchRegion(id + "sketch1") specifies all sketch regions of a given sketch. |
| `surfaceEntities` | `Query` | 条件：bodyType is SURFACE The sketch curves to extrude | Required if bodyType is SURFACE The sketch curves to extrude. EXAMPLE qCreatedBy(id + "sketch1", EntityType.EDGE) |
| `endBound` | `BoundingType` | 可选 | Optional The end bounding condition for the extrude. Default is BLIND . |
| `oppositeDirection` | `boolean` | 可选 | Optional EXAMPLE true to flip the direction of the extrude to point opposite the face/sketch normal. |
| `depth` | `ValueWithUnits` | 条件：endBound is BLIND A length specifying the extrude depth | Required if endBound is BLIND A length specifying the extrude depth. For a blind extrude, specifies the depth of the first extrude direction. For a symmetric extrude, specifies the full extrude depth. EXAMPLE 0.5 * inch |
| `endBoundEntityFace` | `Query` | 条件：endBound is UP_TO_SURFACE Specifies the face or surface to bound the extrude | Required if endBound is UP_TO_SURFACE Specifies the face or surface to bound the extrude. |
| `endBoundEntityBody` | `Query` | 条件：endBound is UP_TO_BODY Specifies the surface or solid body to bound the extrude | Required if endBound is UP_TO_BODY Specifies the surface or solid body to bound the extrude. |
| `endBoundEntityVertex` | `Query` | 条件：endBound is UP_TO_VERTEX Specifies the vertex to bound the extrude | Required if endBound is UP_TO_VERTEX Specifies the vertex to bound the extrude. |
| `hasOffset` | `boolean` | 可选 | Optional EXAMPLE true to add a translational offset from the selected face, surface, solid body or vertex. |
| `offsetDistance` | `ValueWithUnits` | 条件：offset is true The translational distance between the selected face, surface, solid body or vertex and the cap of the extrude | Required if offset is true The translational distance between the selected face, surface, solid body or vertex and the cap of the extrude. EXAMPLE 0.5 * inch |
| `offsetOppositeDirection` | `boolean` | 可选 | Optional EXAMPLE false to offset away from the selected end bound (default) EXAMPLE true to offset into the selected end bound |
| `hasDraft` | `boolean` | 可选 | Optional EXAMPLE true to add a draft to the extrude. |
| `draftAngle` | `ValueWithUnits` | 条件：hasDraft is true The angle, as measured from the extrude direction, at which to draft | Required if hasDraft is true The angle, as measured from the extrude direction, at which to draft. EXAMPLE 10 * degree |
| `draftPullDirection` | `boolean` | 可选 | Optional EXAMPLE false to draft outwards (default) EXAMPLE true to draft inwards |
| `hasSecondDirection` | `boolean` | 可选 | Optional EXAMPLE true to specify a second direction. |
| `secondDirectionBound` | `BoundingType` | 可选 | Optional The bounding type of the second direction. Can be different from the bounding type of the first direction. |
| `secondDirectionOppositeDirection` | `boolean` | 可选 | Optional EXAMPLE true will flip the second end direction to align opposite the plane/face's normal. |
| `secondDirectionDepth` | `ValueWithUnits` | 条件：secondDirectionBound is BLIND A length specifying the second direction's extrude depth | Required if secondDirectionBound is BLIND A length specifying the second direction's extrude depth. |
| `secondDirectionBoundEntityFace` | `Query` | 条件：secondDirectionBound is UP_TO_SURFACE specifies the face or surface to bound the extrude | Required if secondDirectionBound is UP_TO_SURFACE specifies the face or surface to bound the extrude. |
| `secondDirectionBoundEntityBody` | `Query` | 条件：secondDirectionBound is UP_TO_BODY specifies the surface or solid body to bound the extrude | Required if secondDirectionBound is UP_TO_BODY specifies the surface or solid body to bound the extrude. |
| `secondDirectionBoundEntityVertex` | `Query` | 条件：secondDirectionBound is UP_TO_VERTEX specifies the vertex to bound the extrude | Required if secondDirectionBound is UP_TO_VERTEX specifies the vertex to bound the extrude. |
| `hasSecondDirectionOffset` | `boolean` | 可选 | Optional EXAMPLE true to add a translational offset from the selected face, surface, solid body or vertex. |
| `secondDirectionOffsetDistance` | `ValueWithUnits` | 条件：offset is true The translational distance between the selected face, surface, solid body or vertex and the cap of the extrude | Required if offset is true The translational distance between the selected face, surface, solid body or vertex and the cap of the extrude. EXAMPLE 0.5 * inch |
| `secondDirectionOffsetOppositeDirection` | `boolean` | 可选 | Optional EXAMPLE false to offset away from the selected second direction end bound (default) EXAMPLE true to offset into the selected second direction end bound |
| `hasSecondDirectionDraft` | `boolean` | 可选 | Optional EXAMPLE true to add a draft to the second direction extrude. |
| `secondDirectionDraftPullDirection` | `boolean` | 可选 | Optional EXAMPLE false to draft the second direction outwards (default) EXAMPLE true to draft the second direction inwards |
| `operationType` | `NewBodyOperationType` | 可选 | Optional Specifies how the newly created body will be merged with existing bodies. |
| `defaultScope` | `boolean` | 可选 | Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope |
| `booleanScope` | `Query` | 条件：defaultScope is false The specified bodies to merge with | Required if defaultScope is false The specified bodies to merge with. |
| `wallShape` | `Query` | 条件：bodyType is THIN The specified planar face or sketch edges defining the thin wall shape | Required if bodyType is THIN The specified planar face or sketch edges defining the thin wall shape. |
| `thickness1` | `ValueWithUnits` | 条件：bodyType is THIN The outwards thickness of the thin wall | Required if bodyType is THIN The outwards thickness of the thin wall. |
| `thickness2` | `ValueWithUnits` | 条件：bodyType is THIN The inwards thickness of the thin wall | Required if bodyType is THIN The inwards thickness of the thin wall. |
| `flipWall` | `boolean` | 可选 | Optional EXAMPLE true to apply the first offset value instead of the second and vice versa |

> 参数来自 `extrude`。

#### 2.13.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Creation type | Solid / Surface / Thin | `creationType`（`ui-only`） |
| Result | New / Add / Remove / Intersect | `operation`（`ui-only`） |
| End type | Blind / Up to next / Up to face / Up to part / Up to vertex / Through all | `endBound` |
| Depth | 数值 + Tolerance options | `endDepth`、`tolerance` |
| Direction | 法向/轴/Mate connector | `direction` |
| Starting offset | Blind / Entity（面/零件/Mate connector） | `startBound`、`startDepth`、`startBoundEntity`、`startTranslationalOffset` |
| Symmetric | 仅 Blind / Through all | `symmetric`（`ui-only`） |
| Second end position | 相同终止条件 + 独立深度 + draft | `startBound` 组 + `draft` |
| Draft | 草图平面为中性面；角度；反向 | `draft`（`ui-only`） |
| Merge scope | 合并范围 | `mergeScope`（`ui-only`） |
| 选择 | 面域/面；自动全选闭合面域 | `entities` |

#### 2.13.4 截图

![Extrude](./images/extrude.png)

#### 2.13.5 来源

https://cad.onshape.com/help/Content/PartStudio/extrude.htm

### 2.14 Face Blend `PartStudio/face_blend`

**UI 对应函数（FsDoc feature）**：`faceBlend`
**内部/低层函数（FsDoc op）**：`opFaceBlend`

#### 2.14.1 界面功能与操作

**可用位置**：Part Studio

Round sharp connected or disconnected interior and exterior faces to create a seamless blend between the faces or detach the blend to create new faces, defining a radius or constant width. Further define the blend cross section (rolling ball or swept profile), symmetry, control, trim, constraints, and limits.

1. Click Face blend ( Face blend icon ).
2. Select Side 1 in the graphics area. This can be one or more faces from the same part. Optionally, click the arrow to flip side 1, generating the face blend from the opposing side 1 face(s).
3. Select Side 2 in the graphics area. This can be one or more faces from the same part. Faces added to side 2 can be from the same part as side 1 or another part. Optionally, click the arrow to flip side 2, generating the face blend from the opposing side 2 face(s).
4. Click the Propagation dropdown and check Propagation to have the face blend applied to connected faces using one of the following conditions:
   - Tangent - The blend extends to all tangent faces.
   - Adjacent - The blend extends to all adjacent faces.
   - Custom - The blend extends to all adjacent faces that are less than the maximum angle input.
5. Use the Cross section dropdown to expand and select the cross section options. Select a cross section type, either:
   - Rolling ball - Default option which creates a smooth curved blend between the 2 faces.
   - Swept profile - Sweeps the profile so the blend edge is orthogonal to the selected spine, a part or sketch edge. Once a cross section is selected, adjust its measurement, either: Radius - Specify the radial measurement of the blend. Width…
6. Check Asymmetric and enter a Second radius (if Radius measurement is used) or Ratio (if Width measurement is used) to have a different blend value on one end of the blend. Click the Flip asymmetric arrow to reverse the ends of the asymmetrical blend.
7. Select a cross sectional control type, either:
   - Circular - Blend is a rounded slope.
   - Conic - Blend is a conical face with the radius or width measurement value entered, and an optional Rho value to further define the blend slope.
   - Curvature - Blend matches the curvature of the surrounding faces with a radius or width measurement value entered and optionally a Magnitude value between 0 and.999 to adjust the tangency. Turn Zebra stripes on in the small View cube (unde…
   - Chamfer - Blend is a linear beveled slope.
8. Use the Constraints and limits dropdown to expand and select from the following options: Help point - If multiple face blends are created, select a vertex or Mate connector (implicit or explicit) to create only the blend closest to that point. All other face blends are removed.
   - Tangent hold lines - Select Tangent edges or Inverse tangent edges to clamp the blend under or over the selected edges. When a tangent edge or inverse tangent edge is selected, the blend is clamped symmetrically on both sides.
   - Conic hold lines - Select Conic edges and optionally the Inverse conic edges to clamp the blend under or over the selected edges. When a conic edge or inverse conic edge is selected, the blend is not symmetrical. The blend is clamped only…
   - Cliff edges - If the blend measurement forces the blend to extend beyond the edge of the face, the face is extended by default. Click Cliff edges and select the face edge to clamp the blend slope to the selected edge. This alters the blend…
   - Caps - Caps the blend wall edges by selecting a face or plane. For example, if the blend extends beyond the edge of a perpendicular face, with nothing to clamp it from the end of the face to the end of the blend, click the blend's extended…
   - Limits - Limits the blend in 1 or more of the following ways: Plane limit - Select a plane to limit the blend to the plane. Click the Flip first plane arrow to flip the blend to the opposite side of the plane. Second plane limit - Select a…
9. Select a Trim type, either:
   - Wall - Creates the blend from the edge walls of both Side 1 and Side 2.
   - Short - Creates the shortest possible blend between Side 1 and Side 2 walls.
   - Long - Creates the longest possible blend between Side 1 and Side 2 walls.
   - No trim - The blend is not trimmed, and instead goes beyond the Side 1 and Side 2 walls.
10. By default, the blend is attached to the part(s) used for Side 1 and Side 2. Check Detached to separate the blend from the part(s) and create a new surface from the blend in the Parts list.
11. Check Show isocurves to show a mesh overlay on the surface and evaluate the quality of the underlying surface. Specify the number of isocurves in the Count field.
12. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/face_blend.htm`。

#### 2.14.2 参数说明

**函数接口**

```ts
opFaceBlend(
  context: Context,
  id: Id,
  definition: {
    side1: Query;
    side2: Query;
    flipSide1Normal: boolean;
    flipSide2Normal: boolean;
    propagation?: boolean;
    propagationType?: FaceBlendPropagation;
    propagationAngle?: ValueWithUnits;
    crossSection: FaceBlendCrossSection;
    spine: Query;
    blendControlType: BlendControlType;
    crossSectionShape: FaceBlendCrossSectionShape;
    radius: ValueWithUnits;
    width: ValueWithUnits;
    asymmetric?: boolean;
    secondRadius: ValueWithUnits;
    widthRatio: number;
    rho: number;
    magnitude: number;
    tangentHoldLines?: boolean;
    tangentEdges?: Query;
    inverseTangentEdges?: Query;
    conicHoldLines?: boolean;
    conicEdges?: Query;
    inverseConicEdges?: Query;
    hasCliffEdges?: boolean;
    cliffEdges?: Query;
    hasCaps?: boolean;
    caps?: array;
    hasLimits?: boolean;
    limitPlane1?: Query;
    limitPlane1Flip: boolean;
    limitPlane2?: Query;
    limitPlane2Flip: boolean;
    faceLimits?: Query;
    edgeLimit?: array;
    hasHelpPoint?: boolean;
    helpPoint?: Query;
    trim?: FaceBlendTrimType;
    detach?: boolean;
    showIsocurves?: boolean;
    curveCount?: number;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `side1` | `Query` | 必填 | First set of faces, must belong to the same body. |
| `side2` | `Query` | 必填 | Second set of faces, must belong to the same body. |
| `flipSide1Normal` | `boolean` | 必填 | Wether to flip side 1's normal. |
| `flipSide2Normal` | `boolean` | 必填 | Wether to flip side 2's normal. |
| `propagation` | `boolean` | 可选 | Optional Whether to propagate the blend. |
| `propagationType` | `FaceBlendPropagation` | 可选 | Optional How to propagate the blend. FaceBlendPropagation.TANGENT will propagate over tangent faces. FaceBlendPropagation.ADJACENT will propagate over all adjacent faces. FaceBlendPropagation.CUSTOM allows specification  |
| `propagationAngle` | `ValueWithUnits` | 可选 | Optional Maximum angle between faces for propagation. Used if propagationType is FaceBlendPropagation.CUSTOM. Default is 0 * radian. |
| `crossSection` | `FaceBlendCrossSection` | 必填 | The cross section type of the blend. |
| `spine` | `Query` | 条件：crossSection is DISC | Required if crossSection is DISC . The spine of the blend. The blend's cross section will be orthogonal to the spine. |
| `blendControlType` | `BlendControlType` | 必填 | Whether the blend is controled by a constant radius or a constant width. |
| `crossSectionShape` | `FaceBlendCrossSectionShape` | 必填 | What shape the cross section of the blend will be. |
| `radius` | `ValueWithUnits` | 条件：blendControlType is RADIUS | Required if blendControlType is RADIUS . The radius of the cross section. |
| `width` | `ValueWithUnits` | 条件：blendControlType is WIDTH | Required if blendControlType is WIDTH . The width of the blend. |
| `asymmetric` | `boolean` | 可选 | Optional Wether the radius or width is the same on each wall. |
| `secondRadius` | `ValueWithUnits` | 条件：blendControlType is RADIUS and asymmetric is true | Required if blendControlType is RADIUS and asymmetric is true . The radius of the cross section from side 2. |
| `widthRatio` | `number` | 条件：blendControlType is WIDTH and asymmetric is true | Required if blendControlType is WIDTH and asymmetric is true . How the blend will be divided between the walls. If widthRatio 1, it will be wider towards side 2. |
| `rho` | `number` | 条件：crossSectionShape is CONIC Parameter of the conic cross section shape | Required if crossSectionShape is CONIC Parameter of the conic cross section shape. |
| `magnitude` | `number` | 条件：crossSectionShape is CURVATURE Parameter of the curvature cross section shape | Required if crossSectionShape is CURVATURE Parameter of the curvature cross section shape. |
| `tangentHoldLines` | `boolean` | 可选 | Optional Whether to use the content of tangentEdges and inverseTangentEdges . |
| `tangentEdges` | `Query` | 可选 | Optional Edges to use as tangent hold lines. |
| `inverseTangentEdges` | `Query` | 可选 | Optional Edges to use as inverse tangent hold lines. |
| `conicHoldLines` | `boolean` | 可选 | Optional Whether to use the content of conicEdges and inverseConicEdges . |
| `conicEdges` | `Query` | 可选 | Optional Edges to use as conic hold lines. |
| `inverseConicEdges` | `Query` | 可选 | Optional Edges to use as inverse conic hold lines. |
| `hasCliffEdges` | `boolean` | 可选 | Optional Whether to use the content of cliffEdges . |
| `cliffEdges` | `Query` | 可选 | Optional Edges to use as cliff edges. |
| `hasCaps` | `boolean` | 可选 | Optional Whether to use the content of caps . |
| `caps` | `array` | 可选 | Optional Entities and flip flags to use as caps. Each map should contain an entity Query element and a flip boolean element. |
| `hasLimits` | `boolean` | 可选 | Optional Whether to use the content of limitPlane1 , limitPlane2 , faceLimits and edgeLimit . |
| `limitPlane1` | `Query` | 可选 | Optional First plane to limit the blend. |
| `limitPlane1Flip` | `boolean` | 必填 | Whether to flip the first plane normal. Defines which side of the plane the blend will be. |
| `limitPlane2` | `Query` | 可选 | Optional Second plane to limit the blend. |
| `limitPlane2Flip` | `boolean` | 必填 | Whether to flip the first plane normal. Defines which side of the plane the blend will be. |
| `faceLimits` | `Query` | 可选 | Optional Faces to use as limits to the blend. |
| `edgeLimit` | `array` | 可选 | Optional Edges and adjacent faces to use as limits. Each map should contain an edge Query element and an edgeLimitSide query element. |
| `hasHelpPoint` | `boolean` | 可选 | Optional Whether to use the content of helpPoint . |
| `helpPoint` | `Query` | 可选 | Optional Vertex or mate connector to use as help point. In case the blend parameters create several blends, only the blend closest to the help point will be kept. |
| `trim` | `FaceBlendTrimType` | 可选 | Optional How to trim the blend. |
| `detach` | `boolean` | 可选 | Optional Whether not to attach the blend(s) to the sides, creating new sheet bodies. |
| `showIsocurves` | `boolean` | 可选 | Optional Show graphical representation of a subset of isoparameteric curves of the created surface. Default false . |
| `curveCount` | `number` | 可选 | Optional When showIsocurves is true , the number of curves to draw in each direction of the grid. Default 10 . |

> feature 未展开字段；参数来自内部 op `opFaceBlend`。

#### 2.14.3 UI 设置

> 来自 live UI 采集（`live-evidence/face_blend.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `side1` | 侧面 1 | panel |
| `flipSide1` | — | panel |
| `side2` | 侧面 2 | panel |
| `flipSide2` | — | panel |
| `propagation` | 延伸 | checkbox |
| `propagationType` | 相切 / 相切 / 相切 | text |
| `crossSection` | 横截面 滚球 / 滚球 / 滚球 | text |
| `blendControlType` | 测量 半径 / 半径 / 半径 | text |
| `radius` | 半径 / 0.005 m | text |
| `asymmetric` | 不对称 | checkbox |
| `crossSectionShape` | 控制 环形 / 环形 / 环形 | text |
| `trim` | 修剪类型 壁 / 壁 / 壁 | text |
| `detach` | 分离 | checkbox |
| `showIsocurves` | 显示等参线 | checkbox |

#### 2.14.4 截图

![Face Blend](../reference/onshape/live-evidence/face_blend.png)

#### 2.14.5 来源

https://cad.onshape.com/help/Content/PartStudio/face_blend.htm

### 2.15 Fillet `PartStudio/fillet`

**UI 对应函数（FsDoc feature）**：`fillet`
**内部/低层函数（FsDoc op）**：`opFillet`, `opFullRoundFillet`

#### 2.15.1 界面功能与操作

**可用位置**：Part Studio　　**快捷键**：`Shift+f`

Round sharp interior and exterior edges and define as a standard constant radius, more stylized conic, or variable by selecting Edge fillet. Optionally apply a Full round fillet to create a seamless blend of one or more faces between two opposing sides.

1. Click Fillet icon.
2. Select the type of fillet to apply: Edge.
3. Select any edges or faces of the part you want to round or fillet. Onshape automatically applies the correct feature to the edge.
4. By default, Tangent propagation is set to extend the fillet to tangent edges. Uncheck if you don’t want to extend the fillet to all tangent edges.
5. Select the measurement type, either:
   - Radius - Specify the radial measurement of the fillet. Optionally, click the Tolerance options icon and then the dropdown arrow icon to the left of the parameter in order to set the tolerance Precision and Type. See Tolerance options for m…
   - Width - Specify the distance between the two ends of the fillet (a constant width).
6. Select a Control type: When entering a radius value you can also use the drag manipulator, as indicated in the image below by an arrow, to visualize the fillet and approach an estimated value: Onshape remembers the selection for Measurement type and Cross-section and opens the dialog with the last selected option in subsequent operations.
   - Distance - Fillet has a circular edge with the radius value you enter. If you input a radius value, Onshape remembers the last inputted radius value for circular fillets when creating new circular fillets.
   - Conic - Fillet has a conical edge with the radius value you enter and optionally a Rho value to define the style of the fillet: Rho 0.25 - Elliptical curve Rho 0.5 - Parabolic curve Rho 0.999 - Hyperbolic curve
   - Curvature - Fillet matches the curvature of the surrounding edges with a radius value you enter and optionally a Magnitude value between 0 and.999 to tweak the tangency. Turn Zebra stripes on (from the Show analysis tools menu) to see the…
7. Check Asymmetric and enter a Second radius to have a different fillet edge radius value on one end of the filleted edge. Click the Flip asymmetric arrow to use the other end of the fillet as the second (asymmetrical) fillet edge.
8. Check Partial fillet to adjust the Start position of the fillet along the edge. Select an End type from the dropdown: Position - Set the start position from one vertex of the selected edge, with the entered value representing a percentage. Entity - Select a plane or mate connector as the start position. Alternatively, use the mate connector button to set the position of the partial fillet using a…
9. Check Variable fillet to vary the shape and size of the fillet by selecting vertices to which to apply specific values. (This is available for all cross-section types.) In this example, the Circular fillet has a radius of 8mm (seen in the upper portion of the view), and the two orange (selected) vertices have radii of 2mm:
   - Select a vertex (available vertices are indicated by black dots in the model).
   - Adjust definition as described above for each cross section type (Circular, Conic, Curvature).
10. If you have applied a variable fillet, you can click the Add point on edge option to create a new point on an existing edge.
   - Click the Edge field in the dialog.
   - Select the part or surface edge in the graphics area. The new point is shown by a circle, with arrows at either edge.
   - Use the arrows to move the point to a location along the edge, or use the location field to enter the location numerically.
   - Enter the radius for the new point in the Radius field.
   - Optionally, add any additional points on the same edge using the method above.
11. If you have applied a variable fillet, you have the option to check Smooth transition to smooth out the lines between the fillet vertices.
12. By default, Allow edge overflow is set to allow the tangent edges to be 'deleted' from the fillet surface, if necessary. The edges that are generated by default strictly constrain the direction of the fillet along the fillet edges. When Allow edge overflow is enabled, the fillet can modify edges on the face created by the fillet to make a smooth, continuous surface (shown in the first image below…
13. Click the Allow edge overflow dropdown to open a field where you can select edges to keep, In the first image below none of the edges are kept. In the second image below, the edge of the hole is kept. Notice the edges along the hole's outer rim are not deleted.
14. Check Smooth fillet corners to create a rounded vertex between two filleted edges (shown at the bottom left corner in the image below). Click the Smooth fillet corners dropdown to open a field where you can select corners to exclude from smoothing (shown at the bottom right corner in the image below; highlighted by the orange vertex).
15. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the selection for Measurement type and Cross-section and opens the dialog with the last selected option in subsequent operations.
> - Turn Zebra stripes or Curvature color map on (under the Show analysis tools menu) to aid in identifying this benefit.

> 操作说明提取自官方 Help `PartStudio/fillet.htm`；同一页面还包含：Steps: Full round fillet。

#### 2.15.2 参数说明

**函数接口**

```ts
opFillet(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
    radius: ValueWithUnits;
    tangentPropagation?: boolean;
    crossSection?: FilletCrossSection;
    rho: number;
    magnitude: number;
    partialFilletBounds?: array;
    isVariable?: boolean;
    vertexSettings?: array;
    pointOnEdgeSettings?: array;
    smoothTransition: boolean;
    allowEdgeOverflow?: boolean;
    keepEdges?: Query;
    smoothCorners?: boolean;
    smoothCornerExceptions?: Query;
    createDetachedSurface?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Edges and faces to fillet. |
| `radius` | `ValueWithUnits` | 必填 | The fillet radius. EXAMPLE 1 * inch |
| `tangentPropagation` | `boolean` | 可选 | Optional true to propagate the fillet along edges tangent to those passed in. Default is false . |
| `crossSection` | `FilletCrossSection` | 可选 | Optional Fillet cross section. One of CIRCULAR , CONIC , CURVATURE . Default is CIRCULAR . |
| `rho` | `number` | 条件：crossSection is CONIC | Required if crossSection is CONIC . A number between 0 and 1, specifying the Rho value of a conic fillet EXAMPLE 0.01 creates a flat, nearly-chamfered shape. EXAMPLE 0.99 creates a pointed, nearly-unchanged shape. |
| `magnitude` | `number` | 条件：crossSection is CURVATURE | Required if crossSection is CURVATURE . A number between 0 and 1, specifying the magnitude of curvature match. |
| `partialFilletBounds` | `array` | 可选 | Optional An array of maps representing the boundaries of a partial fillet. Each map should contain a boundaryEdge query, a boundaryParameter value, a isFlipped boolean EXAMPLE [{ "boundaryEdge" : edgeQuery0, "boundaryPar |
| `isVariable` | `boolean` | 可选 | Optional Fillet controls can be varied at vertices via vertexSettings . Default is false . |
| `vertexSettings` | `array` | 可选 | Optional An array of maps representing fillet settings at specified vertices. Each map should contain a vertex query, a vertexRadius value, a variableMagnitude if the crossSection is FilletCrossSection.CURVATURE , and a  |
| `pointOnEdgeSettings` | `array` | 可选 | Optional An array of maps representing fillet settings at specified points on edges. Each map should contain an edge query, an edgeParameter value, a pointOnEdgeRadius value, a pointOnEdgeVariablMagnitude if the crossSec |
| `smoothTransition` | `boolean` | 条件：isVariable is true Whether to create a smoother transition between each vertex | Required if isVariable is true Whether to create a smoother transition between each vertex. |
| `allowEdgeOverflow` | `boolean` | 可选 | Optional Allow opFillet to modify nearby edges to maintain the fillet profile. Default is true . |
| `keepEdges` | `Query` | 可选 | Optional Edges you do not want opFillet to modify if allowEdgeOverflow is true . |
| `smoothCorners` | `boolean` | 可选 | Optional Allow opFillet to smooth all suitable corners and prevent creation of sharp edges. Default is false . |
| `smoothCornerExceptions` | `Query` | 可选 | Optional Vertices you do not want opFillet to smooth if smoothCorners is true . |
| `createDetachedSurface` | `boolean` | 可选 | Optional Operation does not modify the body of the selected edges, but results in surface geometry of fillet. Default is false . |

> feature 未展开字段；参数来自内部 op `opFillet`。

#### 2.15.3 UI 设置

> 来自 live UI 采集（`live-evidence/fillet.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `filletType` | 边 全圆角 | panel |
| `entities` | 要设置圆角的图元 | panel |
| `tangentPropagation` | 切向延伸 | checkbox |
| `blendControlType` | 测量 半径 / 半径 / 半径 | text |
| `crossSection` | 控制 距离 / 距离 / 距离 | text |
| `radius` | 半径 / 0.005 m | text |
| `isAsymmetric` | 不对称 | checkbox |
| `isPartial` | 部分圆角 | checkbox |
| `isVariable` | 可变圆角 | checkbox |
| `allowEdgeOverflow` | 允许边溢出 | checkbox |
| `smoothCorners` | 平滑圆角 | checkbox |

#### 2.15.4 截图

![Fillet](./images/fillet.png)

#### 2.15.5 来源

https://cad.onshape.com/help/Content/PartStudio/fillet.htm

### 2.16 Helix `PartStudio/helix`

**UI 对应函数（FsDoc feature）**：`helix`
**内部/低层函数（FsDoc op）**：`opHelix`

#### 2.16.1 界面功能与操作

**可用位置**：Part Studio

Create a helix using a conical or cylindrical face, single axis or z-axis of a Mate connector, or circular edge.

1. With a cone or cylinder sketch in the graphics area, click Helix icon.
2. Select Cylinder/Cone for the helix path type, if it is not already selected.
3. Select a conical or cylindrical face in the graphics area.
4. Select the Input type on which to base the helix: Turns, Pitch, or Turns and pitch. Click the Opposite direction arrow to flip the direction of the helix.
5. Select the Start condition:
   - Start angle - The measurement from a reference point on the cylinder or cone; the start of the revolve or the x-axis of an extruded circle (in preferred units)
   - Start point - A vertex on the circular edge of the reference geometry for the cylinder or cone.
6. If the Input type selected is Turns or Pitch, select one of the following End conditions:
   - Height - Height of the helix on the conical or cylindrical face (you can also use the drag manipulator)
   - End point - A vertex on the construction geometry's circular edge. When selected, a Computed revolutions field opens. Optionally click the Flip rounding arrow to round the computed revolutions up.
7. Specify one of the following:
   - Target revolutions - Available if Input type is Turns or Turns and pitch, this is the number of helix revolutions.
   - Target pitch - Available if the Input type is Pitch, this is the dimension of the helical pitch (distance traveled axially in each revolution).
8. Specify the direction of the turns: Clockwise or Counterclockwise.
9. Optionally select Show start and end profiles to highlight the profiles in the graphics area.
10. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/helix.htm`；同一页面还包含：Steps: Axis、Steps: Circle。

#### 2.16.2 参数说明

**函数接口**

```ts
opHelix(
  context: Context,
  id: Id,
  definition: {
    direction: Vector;
    axisStart: Vector;
    startPoint: Vector;
    interval: Vector;
    clockwise: boolean;
    helicalPitch: ValueWithUnits;
    spiralPitch: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `direction` | `Vector` | 必填 | The direction of the helix axis. EXAMPLE vector(0, 0, 1) |
| `axisStart` | `Vector` | 必填 | A point on the helix axis. EXAMPLE vector(0, 0, 0) * inch |
| `startPoint` | `Vector` | 必填 | The start point of the infinite helix. Must be off the axis. This is the point at which the created curve would actually start if the first number of interval is 0. EXAMPLE vector(1, 0, 0) * inch |
| `interval` | `Vector` | 必填 | An array of two numbers denoting the interval of the helix in terms of revolution counts. EXAMPLE [0, 10] will create a curve with 10 revolutions. |
| `clockwise` | `boolean` | 必填 | EXAMPLE true if this is a clockwise helix when viewed along direction . |
| `helicalPitch` | `ValueWithUnits` | 必填 | Distance along the axis between successive revolutions. EXAMPLE 0.1 * inch will create a helix with 10 revolutions per inch. EXAMPLE 0 * inch produces a planar Archimedean spiral. |
| `spiralPitch` | `ValueWithUnits` | 必填 | Change in radius between successive revolutions. EXAMPLE 0 * inch produces a helix that lies on a cylinder. |

> feature 未展开字段；参数来自内部 op `opHelix`。

#### 2.16.3 UI 设置

> 来自 live UI 采集（`live-evidence/helix.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `axisType` | 圆柱/圆锥 轴 圆 | panel |
| `entities` | 圆锥或圆柱面 | panel |
| `pathType` | 输入类型 圈数 / 圈数 / 圈数 | text |
| `oppositeDirection` | — | panel |
| `startType` | 起始形态 起始角度 / 起始角度 / 起始角度 | text |
| `startAngle` | 起始角度 / 0 deg | text |
| `endType` | 终止形态 高度 / 高度 / 高度 | text |
| `revolutions` | 目标转数 / 4 | text |
| `handedness` | 顺时针 / 顺时针 / 顺时针 | text |
| `showStartEndProfiles` | 显示起始和结束轮廓 | checkbox |

#### 2.16.4 截图

![Helix](../reference/onshape/live-evidence/helix.png)

#### 2.16.5 来源

https://cad.onshape.com/help/Content/PartStudio/helix.htm

### 2.17 Hole `PartStudio/hole`

**UI 对应函数（FsDoc feature）**：`hole`
**内部/低层函数（FsDoc op）**：`opHole`

#### 2.17.1 界面功能与操作

**可用位置**：Part Studio

Create simple, countersink, and counterbore holes at sketch points, circle centers, and Mate connectors.

1. Create a sketch with sketch points, then click the Hole feature icon ( Hole feature icon ) on the Features toolbar.
2. Select a measurement, either Inch or Metric.
3. Select a hole style:
   - Simple - A uniform-diameter drilled hole.
   - Counterbore - A cylindrical flat-bottomed drilled hole that enlarges another coaxial drilled hole.
   - Countersink - A drilled hole with a conical relief at the top.
4. Select points in the sketch (including corners of geometry, line ends, spline points, circle centers, etc.) where the hole centers are to be placed.
   - You can box-select multiple points.
   - You can click the Mate connector icon ( Mate point connector icon ) to select or create implicit Mate connectors as points instead of sketch points: Once a Mate connector is selected, click the Mate connector icon ( Mate point connector ic…
   - Alternatively, click on a sketch and to automatically select all the points on the sketch, not including those used as construction geometry.
5. With focus in the Merge scope field, select the part(s) to contain the holes.
6. Select from the following Hole types and hole type specifications that suit your needs. Not all Hole type specifications are available for all Hole types, and depend upon your selections: Clearance - Creates a clearance hole. Tapped - Creates a tapped hole. A cosmetic thread is a visual representation of a thread that does not affect geometry. Onshape displays cosmetic threads for External thread…
   - Drilled - Creates a drilled hole. Drill size - Select a Drill size from the dropdown list.
   - Size - Select a Clearance size from the dropdown list.
   - Fastener fit - Select from Close, Free, Close (ASME), Normal (ASME), Loose (ASME)
   - Tap type - Select Straight tap, Straight pipe tap (metric only), or Tapered pipe tap. The options below will differ depending on your selection here.
   - Thread type - (Available for Straight pipe taps only.) Select G for a British Standard Pipe Parallel (BSPP) thread or RP for a British Standard Parallel internal thread (used when mating with a tapered external thread).
   - Size - Select a tapped hole size from the dropdown list.
   - Threads/inch - Select the number of threads per inch (tpi) setting from the dropdown list.
   - Fastener fit - Available only for Straight tap type when 2 or more parts are selected in the Merge scope field. Select from None, Close, Free, Close (ASME), Normal (ASME), Loose (ASME).
   - Thread class - Optionally, select the checkbox to toggle Thread class on or off. When toggled on, the appropriate Inch or Metric classes will be available in the dropdown.
   - Fastener - Select from Self-clinching nuts, Self-clinching standoffs, Self-clinghing studs & pins
   - Fastener type - Select from S™/SS™/CLS™/CLSS™/SP™ nuts, CLA™ free running locknuts, S-RT™ Free-running locknuts, SL™ TRI-DENT® Prevailing torque locknuts, Self-clinching nuts, H™ Nuts/HNL™ Prevailing torque locknuts, SH™ Hard panel nuts, S…
   - Size - Select a tapped hole size from the dropdown list.
7. Enter a Diameter value for the hole. Optionally, click the Tolerance options icon and then the dropdown arrow icon to the left of the parameter in order to set the tolerance Precision and Type. See Tolerance options for more information.
8. Select the Start plane for the hole: These options enable you to control the depth end at the same location on the part when the holes start at different heights. For example, all the sketch points for the holes are on one plane: For a counterbore hole with a depth of 1 inch, when the holes do not start from the sketch plane, the shorter hole contains only the counterbore while the deepest hole c…
   - Start from part - the hole begins from the part face.
   - Start from sketch plane - The hole begins from the sketch plane.
   - Start from selected plane - The hole begins from a selected plane. Hole start plane or Mate connector - Select the entity (plane or Mate connector) from which the hole begins.
9. Select a Termination (end) condition. For all termination end conditions, click the Opposite direction arrow to flip the hole direction. Zero and negative values are accepted for the lower and upper bounds when Limits or Deviation tolerance type is selected. An error occurs if the computed lower bound is greater than the computed upper bound. The computed upper and lower bounds can be equal. Up t…
   - Blind - The hole ends at a specified depth in the selected part. Depth - Enter the depth value for the hole, inclusive of the counterbore or countersink depth. Optionally, click the Tolerance options icon and then the dropdown arrow icon t…
   - Offset from tip - Check to enter an offset distance value from the hole tip. Click the Opposite direction arrow to flip the offset.
   - Depth - Multiple.
   - Precision and Tolerance type controls - Same options as those found above, under Blind > Depth.
   - Up to entity or Mate connector - Select the entity (for example, a face or plane) or Mate connector ( Mate point connector icon ).
   - Offset from tip - Check to enter an offset distance value from the hole tip. Click the Opposite direction arrow to flip the offset.
   - Depth - Multiple.
   - Precision and Tolerance type controls - Same options as those found above, under Blind > Depth.
   - Tap through all - For tapped holes, keep checked to create thread for the full length of the hole. Uncheck to specify: Tapped depth - Enter a custom thread depth. Precision and Tolerance type controls - Same options as those found above, u…
10. Select the Tip angle style for the hole. Options are 118 degrees, 135 degrees, Flat, or Custom to customize your own.
   - Tip angle - For custom holes, enter a Tip angle value.
   - Precision and Tolerance type controls - Same options as those found above, under Blind > Depth.
11. The name of the Hole feature automatically updates to reflect the hole's settings.
   - To rename the hole, hover over the Name field in the Hole dialog, and click the Pencil icon that appears. Type a new name, and then press enter.
   - To change a hole name back to the auto-generated default, hover over the Name field in the Hole dialog, click the Pencil icon, delete everything in the Name field, and then press enter.
12. Click the checkmark icon ( Accept checkmark icon ) to create the hole.

> **注意**
> - A cosmetic thread is a visual representation of a thread that does not affect geometry. Onshape displays cosmetic threads for External threads and tapped Holes in Part Studios. This allows for faster iteration and regeneration, since the thread geometry does not need to be recalculated. Cosmetic th…

> 操作说明提取自官方 Help `PartStudio/hole.htm`。

#### 2.17.2 参数说明

**函数接口**

```ts
opHole(
  context: Context,
  id: Id,
  definition: {
    holeDefinition: HoleDefinition;
    axes: array;
    identities?: array;
    targets: Query;
    subtractFromTargets?: boolean;
    targetsToExcludeFromSubtraction?: Query;
    keepTools?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `holeDefinition` | `HoleDefinition` | 必填 | The definition of the shape of the desired holes. EXAMPLE holeDefinition([holeProfile(HolePositionReference.AXIS_POINT, 0 * inch, 0.1 * inch), holeProfile(HolePositionReference.AXIS_POINT, 1 * inch, 0 * inch)]) |
| `axes` | `array` | 必填 | An array of Line s each of whose origin represents the start position of a hole, and whose direction represents the drill direction of the hole. EXAMPLE [line(vector(-1, -1, 0) * inch, vector(0, 0, -1)), line(vector(1, 1 |
| `identities` | `array` | 可选 | Optional An array of queries, one per axis in axes , used to disambiguate each of the created holes. Each query should resolve to exactly one entity. Providing this information does not change the geometric outcome, but  |
| `targets` | `Query` | 条件：holeDefinition contains any profiles that do not reference HolePositionReference | Required if holeDefinition contains any profiles that do not reference HolePositionReference.AXIS_POINT , or if subtractFromTargets is true A set of bodies to target. The shape of the produced holes is dependent on the s |
| `subtractFromTargets` | `boolean` | 可选 | Optional true if the hole geometry should be subtracted from the targets. false if the targets should not be modified, and the hole tools should be outputted as new solid bodies. Default is true . To subtract from a subs |
| `targetsToExcludeFromSubtraction` | `Query` | 可选 | Optional If supplied and subtractFromTargets is true , the given targets are excluded from the subtraction. Ignored if subtractFromTargets is false |
| `keepTools` | `boolean` | 可选 | Optional If subtractFromTargets is true , controls whether the hole tools should be outputted as new solid bodies. Default is false . Ignored if subtractFromTargets is false ; in that case hole tools are always outputted |

> feature 未展开字段；参数来自内部 op `opHole`。

#### 2.17.3 UI 设置

> 来自 live UI 采集（`live-evidence/hole.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `unitsSystem` | Inch 公制 | panel |
| `styleV2` | 简单 沉头孔 倒角孔 | panel |
| `locations` | 要放置孔的草图点 | panel |
| `scope` | 合并范围 | panel |
| `ansiHoleTableEx` | 孔类型 钻孔 钻孔尺寸 1/4 (0.25) / 钻孔 / 钻孔 / 1/4 (0.25) / 1/4 (0.25) | text |
| `holeType` | 钻孔 / 钻孔 / 钻孔 | text |
| `size` | 1/4 (0.25) / 1/4 (0.25) / 1/4 (0.25) | text |
| `holeDiameterV3` | 0.006 m | text |
| `startStyle` | 起始平面 从零件开始 / 从零件开始 / 从零件开始 | text |
| `endStyleV2` | 终止 给定深度 / 给定深度 / 给定深度 | text |
| `oppositeDirection` | — | panel |
| `holeDepthV3` | 0.012 m | text |
| `tipAngleStyle` | 118 度 / 118 度 / 118 度 | text |

#### 2.17.4 截图

![Hole](./images/hole.png)

#### 2.17.5 来源

https://cad.onshape.com/help/Content/PartStudio/hole.htm

### 2.18 Loft `PartStudio/loft`

**UI 对应函数（FsDoc feature）**：`loft`
**内部/低层函数（FsDoc op）**：`opLoft`

#### 2.18.1 界面功能与操作

**可用位置**：Part Studio

Use profiles (sketch regions or sketch curves) and optional guide curves to define shapes that smoothly transition between them. Create parts or surfaces or modify existing parts or surfaces.

1. Click Loft feature icon.
2. Select Solid Creation type.
3. Specify a Result operation type:
   - New - Create a new solid.
   - Add - Add to an existing solid.
   - Remove - Subtract from an existing solid.
   - Intersect - Keep only the intersection of two (or more) solids.
4. Select profiles (a region, face, edge, or point) and then optional cross-sections (in order of the loft direction) and finally the end (region, face, edge, or point). To select a set of tangentially connected curves as a single chain, click the arrow next to the desired selection in the dialog to expand the selection field. (A blue field is an active field.) Select more curves to create a composi…
5. To refine the shape further, select a Start and/or End Profile condition to define the derivative constraints on the start and end profiles:
   - Normal to profile - Causes the loft to touch the profile with tangents parallel to the profile's normal
   - Tangent to profile - Causes the loft to touch the profile tangent to the profile plane.
   - Match tangent - Causes the loft to match the tangents of model faces adjacent to the profile face (if available). Optionally, when selected, the Adjacent faces field is enabled. Pick any face in which underlying geometry is coincident with…
   - Match curvature - Causes the loft to match the curvature of model faces adjacent to the profile face (if available). Optionally, when selected, the Adjacent faces field is enabled. Pick any face in which underlying geometry is coincident w…
   - Normal direction - Causes the loft profile to be normal to a selected direction, for example, a line or mate connector. Optionally, enter a positive or negative Magnitude value to adjust the surface shape according to one profile or anothe…
   - Tangent direction - Causes the loft profile to be tangent to a selected direction, for example, a line or mate connector. Optionally, enter a positive or negative Magnitude value to adjust the surface shape according to one profile or anot…
6. Optionally, use a guide curve or curves for the loft to follow; it is not necessary for the guide curves to be touching the outsides of the profiles, only for them to intersect.
   - Check the Guides and continuity box.
   - Select the curve (or curves) to act as guides.
   - (Optional) To select tangentially connected curves as a single guide, click the down arrow next to the selected guide to open the field for more selections. Selected guides must be tangent continuous (G1) curves that intersect each profile…
7. To create a centerline equivalent, select a Path for the loft to follow (and create intermediate sections along the path for the loft to reference). For example: Straight line selected as the path, section count = 3 Spline selected as the path, section count = 10 The Loft path option is not compatible with lofts that contain non-planar profiles.
   - Click the box next to Path.
   - Select edges, curves, and sketches to act as the path (centerline guide) of the loft.
   - Specify the section count (number of intermediate sections) to be used along the path. The more sections used, the more closely the path is followed.
8. Optionally, select Connections to have more control on the twist of the resulting surface. If there are guides, those are used for alignment, if not Onshape estimates the proximity within the existing vertices. It is best to have at least two vertices on each profile and use the matching vertices to control twist.
   - Click Connections. The automatic connections are displayed in magenta. Automatic connections are only visible if there are no Match connection entries:
   - Select an alternate set of vertices/edges to use: Each connection must have two selections. To add a second selection for a connection, click in the Vertices or edges box (it turns blue when selected). To add another set of connections, cl…
   - Once a connection is created, you can use the manipulator to drag to adjust the resulting shape (also shown in the image above).
9. Optionally, select Show isocurves to show a mesh overlay on the loft faces. The Count determines the number of isocurves per face.
10. For Add, Remove, or Intersect result operations, optionally check Merge with all, or select a Merge scope to select parts with which to merge the lofted part. See more on Merge scope below.
11. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the selection (Solid, Surface, or Thin) and opens the dialog with the last selected option in subsequent operations.
> - The Loft path option is not compatible with lofts that contain non-planar profiles.

> 操作说明提取自官方 Help `PartStudio/loft.htm`；同一页面还包含：Steps for creating surfaces、Steps for creating thin lofts、Steps。

#### 2.18.2 参数说明

**函数接口**

```ts
opLoft(
  context: Context,
  id: Id,
  definition: {
    profileSubqueries: array;
    guideSubqueries?: array;
    connections?: array;
    connectionsArcLengthParameterization?: boolean;
    makePeriodic?: boolean;
    bodyType?: ToolBodyType;
    trimGuidesByProfiles?: boolean;
    trimProfiles?: boolean;
    derivativeInfo?: array;
    showIsocurves?: boolean;
    curveCount?: number;
    loftTopology?: LoftTopology;
    addSections?: boolean;
    spine?: Query;
    sectionCount?: number;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `profileSubqueries` | `array` | 必填 | An ordered array of queries for the profiles. For a solid loft, these must be sheet bodies, faces, or vertices. For a surface loft, these could be wire bodies, sheet bodies, faces, edges, or vertices. EXAMPLE [ profileQu |
| `guideSubqueries` | `array` | 可选 | Optional An array of queries for guide curves. Each guide curve should intersect each profile once. |
| `connections` | `array` | 可选 | Optional An array of maps to define multiple profile alignments. Each connection map should contain: (1) connectionEntities query describing an array of vertices or edges (one per profile), (2) connectionEdges an array o |
| `connectionsArcLengthParameterization` | `boolean` | 可选 | Optional Defaults to false for better performance. Controls interpretation of connectionEdgeParameters. If evDistance , evEdgeTangentLine etc. are called in conjunction with opLoft the same value should be passed as arcL |
| `makePeriodic` | `boolean` | 可选 | Optional Defaults to false. A closed guide creates a periodic loft regardless of this option. |
| `bodyType` | `ToolBodyType` | 可选 | Optional Specifies a SOLID or SURFACE loft. Default is SOLID . |
| `trimGuidesByProfiles` | `boolean` | 可选 | Optional If false (default) use full length of guides. If true restrict resulting surface by the first and last profile. Meaningful only for non-periodic surface loft. |
| `trimProfiles` | `boolean` | 可选 | Optional If false (default) use full length of profiles. If true restrict resulting surface by the first and last guide or connection. Meaningful only for surface loft with open profiles. |
| `derivativeInfo` | `array` | 可选 | Optional An array of maps that contain shape constraints at start and end profiles. Each map entry is required to have a profileIndex that refers to the affected profile. Optional fields include a vector to match surface |
| `showIsocurves` | `boolean` | 可选 | Optional Show graphical representation of a subset of isoparameteric curves on each face of the created loft. Default false . |
| `curveCount` | `number` | 可选 | Optional When showIsocurves is true , the number of curves to draw in each direction of each face's grid. Default 10 . |
| `loftTopology` | `LoftTopology` | 可选 | Optional Specifies topology of lofted body. Default is MINIMAL . |
| `addSections` | `boolean` | 可选 | Optional true to add a path. Default is false . |
| `spine` | `Query` | 可选 | Optional Query to specify the edge for the path. |
| `sectionCount` | `number` | 可选 | Optional Number of sections to add. Required if addSections=true . |

> feature 未展开字段；参数来自内部 op `opLoft`。

#### 2.18.3 UI 设置

> 来自 live UI 采集（`live-evidence/loft.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `bodyType` | 实体 曲面 薄壁 | panel |
| `operationType` | 新建 加入 移除 相交 | panel |
| `sheetProfilesArray` | 轮廓 | panel |
| `startCondition` | 起始轮廓形态 无 / 无 / 无 | text |
| `endCondition` | 终止轮廓形态 无 / 无 / 无 | text |
| `addGuides` | 引导线和连续性 | checkbox |
| `addSections` | 路径 | checkbox |
| `matchConnections` | 连接 | checkbox |
| `showIsocurves` | 显示等参线 | checkbox |

#### 2.18.4 截图

![Loft](./images/loft.png)

#### 2.18.5 来源

https://cad.onshape.com/help/Content/PartStudio/loft.htm

### 2.19 Mirror `PartStudio/mirror`

**UI 对应函数（FsDoc feature）**：`mirror`
**内部/低层函数（FsDoc op）**：`opPattern`

#### 2.19.1 界面功能与操作

**可用位置**：Part Studio

Replicate one or more selected parts or surfaces about a specified plane or planar face. Create a new part or surface or modify an existing one by adding or removing material, or intersecting parts in its path. Mirror may also be used during an active sheet metal operation.

1. Click Mirror feature icon.
2. Select the Result operation type:
   - Part - Mirror an individual part or surface
   - Feature - Mirror a specific feature (or features) listed in the Feature list (an extrude, fillet, sweep, etc). Note that Feature does not work for sheet metal; see the Face pattern type for sheet metal modifications.
   - Face - Mirror a specific face on a specific part or surface
3. Select Result operation type:
   - New - Create new material that results in a new part.
   - Add - Create material added to the existing material.
   - Remove - Take material away from a part.
   - Intersect - Leave material only where intersections exist.
4. With the focus on the Entities to mirror field, select entities to mirror. When selecting Faces to mirror, the Create Selection Create selection arrow icon can be useful to select related faces.
5. Click in the Mirror plane field to give it focus, then select the plane, planar face or Mate connector (implicit or explicit) about which to mirror. Click the Mate point connector icon in order to select implicit Mate connectors. Once a Mate connector is selected, click the Mate connector icon in the dialog field (outline in blue below) to open a dialog with which to edit the Mate connector: Noti…
6. (Feature type only) If the Reapply features option is enabled, external references of the seed features will regenerate automatically on a per-instance basis. If a sketch is selected, the seed sketch dimensions and constraints to the origin or default plane (Top, Front, or Right) are not reapplied. You can use this behavior to scope which dimensions or constraints are reapplied within a mirror:
   - In a sketch, you can dimension and constrain entities to the origin or default planes to prevent these dimensions and constrains from being reapplied on each mirror instance.
   - If you need to reapply dimensions and constrains to the origin or default plane, first create auxiliary sketches with lines and points constrained to the origin or default planes. Then, on the seed sketch, use these sketch entities as a pr…
7. Select whether to merge the new entity with other entities that touch or intersect its geometry: Note that if the Boolean is set to Add, Remove, or Intersect and nothing is set in the merge scope, the feature will result in an error. For New, no merge scope is available since New does not boolean the result.
   - If the geometry touches or intersects with only one part then that part is automatically added to the merge scope.
   - If multiple parts touch or intersect the geometry, then there is ambiguity and you must select which parts to merge with (the merge scope).
   - A shortcut to selecting multiple touching or intersecting parts, you can check Merge with all to add all touching or intersecting parts to the merge scope.
8. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/mirror.htm`。

#### 2.19.2 参数说明

**函数接口**

```ts
opPattern(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
    transforms: array;
    instanceNames: array;
    copyPropertiesAndAttributes?: boolean;
    companionBodyPattern?: Id;
    companionFacePatternSeeds?: Query;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Bodies and faces to pattern. |
| `transforms` | `array` | 必填 | An array of Transform s to apply to entities . The transforms do not have to be rigid. |
| `instanceNames` | `array` | 必填 | An array of distinct non-empty strings the same size as transforms to identify the patterned entities. Similar to an Id , an instance names may consist only of letters, numbers, and any of + , - , / , _ . |
| `copyPropertiesAndAttributes` | `boolean` | 可选 | Optional If true (default), copies properties and attributes to patterned entities. |
| `companionBodyPattern` | `Id` | 可选 | Optional used in feature-selection patterns |
| `companionFacePatternSeeds` | `Query` | 可选 | Optional used in feature-selection patterns |

> feature 未展开字段；参数来自内部 op `opPattern`。

#### 2.19.3 UI 设置

> 来自 live UI 采集（`live-evidence/mirror.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `patternType` | 零件镜像 / 零件镜像 / 零件镜像 | text |
| `operationType` | 新建 加入 移除 相交 | panel |
| `entities` | 要镜像的图元 | panel |
| `mirrorPlane` | 镜像平面 | panel |

#### 2.19.4 截图

![Mirror](./images/mirror.png)

#### 2.19.5 来源

https://cad.onshape.com/help/Content/PartStudio/mirror.htm

### 2.20 Modify Fillet `PartStudio/modify_fillet`

**UI 对应函数（FsDoc feature）**：`modifyFillet`
**内部/低层函数（FsDoc op）**：`opModifyFillet`

#### 2.20.1 界面功能与操作

**可用位置**：Part Studio

Alter or remove existing fillets or rounds; this Direct Editing tool is especially convenient if you don't have the parametric history of the part, as is often the case with an imported part.

1. Click Modify fillet tool icon.
2. Select the fillet faces to change or remove.
3. Make the select to either Change the radius of the fillet, or Remove the fillet.
4. When changing the radius, enter a new value.
5. Click Accept checkmark icon.

> 操作说明提取自官方 Help `PartStudio/modify_fillet.htm`。

#### 2.20.2 参数说明

**函数接口**

```ts
opModifyFillet(
  context: Context,
  id: Id,
  definition: {
    faces: Query;
    modifyFilletType: ModifyFilletType;
    radius: ValueWithUnits;
    reFillet: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `faces` | `Query` | 必填 | The fillets to modify. |
| `modifyFilletType` | `ModifyFilletType` | 必填 | Whether to change the fillet radii or remove them altogether. |
| `radius` | `ValueWithUnits` | 条件：modifyFilletType is CHANGE_RADIUS | Required if modifyFilletType is CHANGE_RADIUS . The new radius. |
| `reFillet` | `boolean` | 条件：modifyFilletType is CHANGE_RADIUS | Required if modifyFilletType is CHANGE_RADIUS . true to reapply adjacent fillets. Default is false . |

> feature 未展开字段；参数来自内部 op `opModifyFillet`。

#### 2.20.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 要修改/删除的圆角面 | `faces` |
| 操作 | Change radius / Remove fillet | `modifyFilletType` |
| 半径 | 新半径（Change radius） | `radius` |
| 重新应用 | Reapply fillet（默认开） | `reFillet` |

#### 2.20.4 截图

![Modify Fillet](./images/modify_fillet.png)

#### 2.20.5 来源

https://cad.onshape.com/help/Content/PartStudio/modify_fillet.htm

### 2.21 Move Boundary `PartStudio/move_boundary`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`MoveBoundaryTarget`

#### 2.21.1 界面功能与操作

**可用位置**：Part Studio

Move boundary edges of a surface in order to extend or trim it.

1. Click Move boundary icon to open the Move boundary dialog.
2. Select a surface or boundary edges to move:
3. Check the Tangent propagation box to extend the surface for all edges tangent to the first edge selection.
4. Choose an end condition from the dropdown:
   - Blind - Enter a distance to extend or trim to.
   - Up to face - Select a target entity to extend or trim to.
   - Up to part/surface - Select a part or surface to extend or trim to.
   - Up to vertex - Select a vertex to extend or trim to.
5. To trim a surface or boundary edge, enter a negative distance in the Distance field: To change directions, click the opposite direction icon Opposite direction arrow icon or manually drag the manipulator arrow back:
6. For "Up to" end conditions, you can specify an offset in the Offset distance field, and toggle directions with the opposite direction icon Opposite direction arrow icon.
7. Check the Maintain curvature box to make all the extended surface curvature continuous with the original surface boundary.
8. Click the green check mark Accept checkmark icon in the upper right corner of the dialog box to apply your changes. Click the Red X delete icon to cancel without applying your changes.

> 操作说明提取自官方 Help `PartStudio/move_boundary.htm`。

#### 2.21.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `MoveBoundaryTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `Array<EdgeRef / SurfaceRef>` | 见规范 `MoveBoundaryTarget` |
| `endBound` | `"blind" / "upToFace" / "upToPart" / "upToVertex"` | 见规范 `MoveBoundaryTarget` |
| `distance` | `NumericInput` | 见规范 `MoveBoundaryTarget` |
| `endRef` | `FaceRef / BodyRef / VertexRef` | 见规范 `MoveBoundaryTarget` |
| `offset` | `NumericInput` | 见规范 `MoveBoundaryTarget` |
| `opposite` | `boolean` | 见规范 `MoveBoundaryTarget` |
| `tangentPropagation` | `boolean` | 见规范 `MoveBoundaryTarget` |
| `maintainCurvature` | `boolean` | 见规范 `MoveBoundaryTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `MoveBoundaryTarget`。

#### 2.21.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 曲面或边界边 | `entities` |
| 终止 | Blind / Up to face / Up to part/surface / Up to vertex | `endBound`、`endRef` |
| 值 | Distance（负值修剪）；Offset（Up to 条件） | `distance`、`offset` |
| 方向 | Opposite direction | `opposite` |
| 传播 | Tangent propagation | `tangentPropagation` |
| 连续性 | Maintain curvature | `maintainCurvature` |

#### 2.21.4 截图

![Move Boundary](./images/move_boundary.png)

#### 2.21.5 来源

https://cad.onshape.com/help/Content/PartStudio/move_boundary.htm

### 2.22 Move Face `PartStudio/move_face`

**UI 对应函数（FsDoc feature）**：`moveFace`
**内部/低层函数（FsDoc op）**：`opMoveFace`

#### 2.22.1 界面功能与操作

**可用位置**：Part Studio

Translate, rotate, or offset one or more selected faces. This Direct Editing tool is especially convenient if you don't have the parametric history of the part, as is often the case with an imported part.

1. Click Move Face feature icon.
2. Select faces to move.
3. Select the type of move:

> **注意**
> - The Create Selection (next to the Faces field) can be useful to select related faces for Move face.

> 操作说明提取自官方 Help `PartStudio/move_face.htm`。

#### 2.22.2 参数说明

**函数接口**

```ts
opMoveFace(
  context: Context,
  id: Id,
  definition: {
    moveFaces: Query;
    transform: Transform;
    reFillet?: boolean;
    mergeFaces?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `moveFaces` | `Query` | 必填 | The faces to transform. |
| `transform` | `Transform` | 必填 | The transform to apply to the face. EXAMPLE transform(vector(0, 0, 1) * inch) will translate the face 1 inch along the world's z-axis. |
| `reFillet` | `boolean` | 可选 | Optional true to attempt to defillet moveFaces prior to the move and reapply the fillet after. Default is false . |
| `mergeFaces` | `boolean` | 可选 | Optional true to remove redundant edges from moveFaces. Default is true . |

> feature 未展开字段；参数来自内部 op `opMoveFace`。

#### 2.22.3 UI 设置

> 来自 live UI 采集（`live-evidence/move_face.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `moveFaces` | 要移动的面 | panel |
| `moveFaceType` | 偏移 / 偏移 / 偏移 | text |
| `limitType` | 终止类型 给定深度 / 给定深度 / 给定深度 | text |
| `offsetDistance` | 距离 / 0.005 m | text |
| `oppositeDirection` | — | panel |
| `reFillet` | 重新应用圆角 | checkbox |

#### 2.22.4 截图

![Move Face](../reference/onshape/live-evidence/move_face.png)

#### 2.22.5 来源

https://cad.onshape.com/help/Content/PartStudio/move_face.htm

### 2.23 Circular Pattern `PartStudio/pattern`

**UI 对应函数（FsDoc feature）**：`linearPattern`
**内部/低层函数（FsDoc op）**：`circularPattern`, `opPattern`

#### 2.23.1 界面功能与操作

**可用位置**：Part Studio

Replicate selected parts, faces, or features about an axis or Mate connector (implicit or explicit). Create new parts or modify existing parts by adding or removing material, or intersecting parts in its path. For information on creating linear patterns, see Linear Pattern. Circular pattern may also be used during an active sheet metal operation.

1. Click Circular pattern icon:
2. Select a Result operation type:
   - New - Create new material that results in a new part.
   - Add - Create new material and add to the existing material.
   - Remove - Take material away from existing material.
   - Intersect - Leave material only where geometry overlaps.
3. Select the pattern type: Part, Feature, or Face:
   - Part - To pattern an individual part
   - Feature - To pattern a specific feature (or features) listed in the Feature list.
   - Face - To pattern a specific face on a specific part
4. With focus on the Entities to pattern field, select entities to replicate into a pattern. When selecting Faces to pattern, the Create Selection Create Selection Arrow Icon can be useful to select related faces.
5. Set focus in the Axis of pattern field, and then select an edge, face, or conic or cylindrical face of the part, linear sketch entity or Mate connector (implicit or explicit) about which to place the replicated pattern parts. ( Click the Mate Point Connector Icon in order to select implicit Mate connectors.) Once a Mate connector is selected, click the Mate connector icon in the dialog field (out…
6. Enter the distance between each pattern part, and then the number of repetitions, or Instance count (the minimum number of instances you are able to use is 1).
7. The Equal spacing box allows you to place the pattern parts equally spaced within the specified degrees: Without Equal spacing checked, above, the parts are placed 90 degrees apart. With Equal spacing checked, above, the parts are equally spaced within 90 degrees.
8. Use Centered to make the seed instance/face/feature the center of the pattern: The seed instance is at the top of the pattern (outlined in red), with the pattern circling to the left, above, with the Centered checkbox unchecked. The seed instance is still at the top, outlined in red above, and with the Centered box checked, the pattern extends out from both sides of the seed instance.
9. Check the Skip instances option to specify instances of the pattern to skip:
   - Click the instance's selection handle to add it to the list of instances to skip.
   - Click the X next to the instance in the list to add it back to the Part Studio.
   - Click CLEAR to remove all instances from the Instances to skip list.
10. (Feature pattern type only) Select Reapply features to regenerate the feature for each instance (specified in Instance count), in lieu of simply recreating the initial pattern instance.

> 操作说明提取自官方 Help `PartStudio/circular_pattern.htm`。

#### 2.23.2 参数说明

**函数接口**

```ts
linearPattern(
  context: Context,
  id: Id,
  definition: {
    patternType?: PatternType;
    entities: Query;
    faces: Query;
    instanceFunction: FeatureList;
    directionOne: Query;
    distance: ValueWithUnits;
    instanceCount: number;
    oppositeDirection?: boolean;
    isCentered?: boolean;
    hasSecondDir?: boolean;
    directionTwo: Query;
    distanceTwo: ValueWithUnits;
    instanceCountTwo: number;
    oppositeDirectionTwo?: boolean;
    isCenteredTwo?: boolean;
    operationType?: NewBodyOperationType;
    defaultScope?: boolean;
    booleanScope: Query;
    skipInstances?: boolean;
    skippedInstances: array;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `patternType` | `PatternType` | 可选 | Optional Specifies a PART , FEATURE , or FACE pattern. Default is PART . |
| `entities` | `Query` | 条件：patternType is PART The parts to pattern | Required if patternType is PART The parts to pattern. EXAMPLE qCreatedBy(id + "extrude1", EntityType.BODY) |
| `faces` | `Query` | 条件：patternType is FACE The faces to pattern | Required if patternType is FACE The faces to pattern. |
| `instanceFunction` | `FeatureList` | 条件：patternType is FEATURE The FeatureList of the features to pattern | Required if patternType is FEATURE The FeatureList of the features to pattern. |
| `directionOne` | `Query` | 必填 | The direction of the pattern. EXAMPLE qCreatedBy(newId() + "Right", EntityType.FACE) |
| `distance` | `ValueWithUnits` | 必填 | The distance between each pattern entity. EXAMPLE 1.0 * inch to space the pattern entities 1 inch apart. |
| `instanceCount` | `number` | 必填 | The resulting number of pattern entities, unless isCentered is true . EXAMPLE 2 to have 2 resulting pattern entities (including the seed). |
| `oppositeDirection` | `boolean` | 可选 | Optional EXAMPLE true to switch the direction of the pattern along directionOne . |
| `isCentered` | `boolean` | 可选 | Optional Whether to center the pattern on the seed. When set to true , instanceCount - 1 pattern entities are created along each direction of directionOne . Default is false . |
| `hasSecondDir` | `boolean` | 可选 | Optional EXAMPLE true if the pattern should extend in two directions rather than one, creating a grid of pattern entities. |
| `directionTwo` | `Query` | 条件：hasSecondDir is true The second direction of the pattern | Required if hasSecondDir is true The second direction of the pattern. |
| `distanceTwo` | `ValueWithUnits` | 条件：hasSecondDir is true The distance between each pattern entity in the second direction | Required if hasSecondDir is true The distance between each pattern entity in the second direction. |
| `instanceCountTwo` | `number` | 条件：hasSecondDir is true The resulting number of pattern entities in the second direction, unless isCentered is true | Required if hasSecondDir is true The resulting number of pattern entities in the second direction, unless isCentered is true . |
| `oppositeDirectionTwo` | `boolean` | 可选 | Optional EXAMPLE true to switch the direction of the pattern along directionTwo . |
| `isCenteredTwo` | `boolean` | 可选 | Optional Whether to center the second direction of the pattern on the seed. When set to true , instanceCount - 1 pattern entities are created along each direction of directionTwo . Default is false . |
| `operationType` | `NewBodyOperationType` | 可选 | Optional Specifies how the newly created body will be merged with existing bodies. |
| `defaultScope` | `boolean` | 可选 | Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope |
| `booleanScope` | `Query` | 条件：defaultScope is false The specified bodies to merge with | Required if defaultScope is false The specified bodies to merge with. |
| `skipInstances` | `boolean` | 可选 | Optional Whether to exclude certain instances of the pattern. |
| `skippedInstances` | `array` | 条件：skipInstances is true Which instances of the pattern to skip | Required if skipInstances is true Which instances of the pattern to skip. Each is denoted by one index for each direction, either of which may be negative if isCentered or isCenteredTwo respectively is true . EXAMPLE [{  |

> 参数来自 `linearPattern`。

#### 2.23.3 UI 设置

> 来自 live UI 采集（`live-evidence/pattern.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `patternType` | 零件阵列 / 零件阵列 / 零件阵列 | text |
| `operationType` | 新建 加入 移除 相交 | panel |
| `entities` | 要阵列化的图元 | panel |
| `directionOne` | 方向 | panel |
| `distance` | 距离 / 0.025 m | text |
| `instanceCount` | 实例数 / 2 | text |
| `oppositeDirection` | — | panel |
| `isCentered` | 居中 | checkbox |
| `hasSecondDir` | 第二个方向 | checkbox |
| `skipInstances` | 跳过实例 | checkbox |

#### 2.23.4 截图

![Circular Pattern](./images/pattern.png)

#### 2.23.5 来源

https://cad.onshape.com/help/Content/PartStudio/circular_pattern.htm

### 2.24 Plane `PartStudio/plane`

**UI 对应函数（FsDoc feature）**：`cPlane`
**内部/低层函数（FsDoc op）**：`opPlane`

#### 2.24.1 界面功能与操作

**可用位置**：Part Studio

Create a new construction plane. Note that you can use the context menu for a plane to turn Section view on, more information below.

1. Click Plane icon.
2. Select the entity or entities on which to base the new plane.
3. Click the Plane type dropdown and select an option. See the various sections below for examples of each plane type.
4. Make further specifications where necessary.
5. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the selection for the plane type and opens the dialog with the last selected option in subsequent operations.

> 操作说明提取自官方 Help `PartStudio/plane.htm`。

#### 2.24.2 参数说明

**函数接口**

```ts
opPlane(
  context: Context,
  id: Id,
  definition: {
    plane: Plane;
    width?: ValueWithUnits;
    height?: ValueWithUnits;
    defaultType?: DefaultPlaneType;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `plane` | `Plane` | 必填 | The plane to create. EXAMPLE plane(vector(0, 0, 6) * inch, vector(0, 0, 1)) |
| `width` | `ValueWithUnits` | 可选 | Optional The side length of the construction plane, as it is initially displayed. |
| `height` | `ValueWithUnits` | 可选 | Optional The side length of the construction plane, as it is initially displayed. |
| `defaultType` | `DefaultPlaneType` | 可选 | Optional For Onshape internal use. |

> feature 未展开字段；参数来自内部 op `opPlane`。

#### 2.24.3 UI 设置

> 来自 live UI 采集（`live-evidence/plane.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `entities` | 图元 | panel |
| `cplaneType` | 偏移 / 偏移 / 偏移 | text |
| `offset` | 偏移距离 / 0.025 m | text |
| `oppositeDirection` | — | panel |
| `flipNormal` | 反转法线 | checkbox |

#### 2.24.4 截图

![Plane](./images/plane.png)

#### 2.24.5 来源

https://cad.onshape.com/help/Content/PartStudio/plane.htm

### 2.25 Replace Face `PartStudio/replace_face`

**UI 对应函数（FsDoc feature）**：`replaceFace`
**内部/低层函数（FsDoc op）**：`opReplaceFace`

#### 2.25.1 界面功能与操作

**可用位置**：Part Studio

Trim a face or extend a face to a new surface. This Direct Editing tool is especially convenient if you don't have the parametric history of the part, as is often the case with an imported part.

1. Click the Replace face icon ( Replace Face feature tool icon ).
2. With the Faces to replace highlighted, select one or more faces you want to trim or extend on the model.
3. Click the Faces to replace with field in the dialog and select one or more faces to use for face replacement on the model.
4. Optionally, provide an Offset distance to specify a distance by which to separate the face(s).
5. Optionally, check Flip alignment to change the face(s) being replaced by to the opposite direction:
6. Click the checkmark ( Accept checkmark icon ) to accept the replacement.

> **注意**
> - The Create Selection arrow Create selection arrow icon (next to the Faces field) is useful when selecting related faces for Replace face.

> 操作说明提取自官方 Help `PartStudio/replace_face.htm`。

#### 2.25.2 参数说明

**函数接口**

```ts
opReplaceFace(
  context: Context,
  id: Id,
  definition: {
    replaceFaces: Query;
    templateFace: Query;
    offset?: ValueWithUnits;
    oppositeSense?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `replaceFaces` | `Query` | 必填 | The faces whose geometry to replace. |
| `templateFace` | `Query` | 必填 | The face or multiple adjacent faces whose geometry to use as the replacement. |
| `offset` | `ValueWithUnits` | 可选 | Optional The positive or negative distance by which to offset the resulting face. |
| `oppositeSense` | `boolean` | 可选 | Optional If true, flip the surface normal of the resulting face, which may be necessary to match the surface normals of surrounding faces. Default is false . |

> feature 未展开字段；参数来自内部 op `opReplaceFace`。

#### 2.25.3 UI 设置

> 来自 live UI 采集（`live-evidence/replace_face.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `replaceFaces` | 要替换的面 | panel |
| `templateFace` | 用来替换的面 | panel |
| `oppositeSense` | 反转对齐 | checkbox |
| `offset` | 偏移距离 / 0 m | text |
| `oppositeDirection` | — | panel |

#### 2.25.4 截图

![Replace Face](../reference/onshape/live-evidence/replace_face.png)

#### 2.25.5 来源

https://cad.onshape.com/help/Content/PartStudio/replace_face.htm

### 2.26 Revolve `PartStudio/revolve`

**UI 对应函数（FsDoc feature）**：`revolve`
**内部/低层函数（FsDoc op）**：`opRevolve`

#### 2.26.1 界面功能与操作

**可用位置**：Sketch, Part Studio　　**快捷键**：`Shift+w`

Create, add to, subtract from, or intersect parts by revolving sketch regions or planar faces about a central axis, or surfaces by revolving lines and curves about a central axis.

1. Click Revolve feature tool icon.
2. Select the tab for the Solid Creation type: When Solid is selected at the time a sketch is open, Onshape automatically selects all the closed regions in the sketch. Onshape remembers the selection (Solid, Surface, or Thin) and opens the dialog with the last selected option in subsequent operations.
3. Select a line, cylindrical edge, or arc to revolve around an axis, or Mate connector (implicit or explicit).
4. Activate the Revolve axis field, then click the axis or click Mate point connector icon to select an implicit Mate connector about which to revolve. Once a Mate connector is selected, click the Mate connector icon in the dialog field (see red arrow below) to open a dialog with which to edit the Mate connector: Click the Mate connector icon to create an implicit Mate connector in the graphics area
5. Choose whether you want to:
   - New - Create a new solid
   - Add - Add to an existing solid
   - Remove - Subtract from an existing solid
   - Intersect - Keep the intersection of two (or more) solids
6. Select an End type. By default, Full revolve is selected, which revolves the selection about the axis 360 degrees. To specify a different revolve end type, deselect the Full revolve checkbox and select one of the following: Up to next - Up to the next face or faces encountered in the specified direction. If it doesn’t completely terminate, then the Extrude fails. Up to face - Up to the infinite f…
   - Blind - To a specified angle (as entered in the Revolve angle field). Optionally, click the Tolerance options icon and then the dropdown arrow icon to the left of the parameter in order to set the tolerance Precision and Type. See Toleranc…
7. If necessary, select a Merge scope (or Merge with all) to select parts or surfaces with which to merge the new (additional) part or surface. See Merge scope for details.
8. Click Accept checkmark icon.

> **注意**
> - Onshape remembers the selection (Solid, Surface, or Thin) and opens the dialog with the last selected option in subsequent operations.
> - Click the Mate connector icon to create an implicit Mate connector in the graphics area

> 操作说明提取自官方 Help `PartStudio/revolve.htm`；同一页面还包含：Steps for creating surfaces、Steps for creating thin revolves。

#### 2.26.2 参数说明

**函数接口**

```ts
opRevolve(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
    axis: Line;
    angleForward: ValueWithUnits;
    angleBack?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | The edges and faces to revolve. |
| `axis` | `Line` | 必填 | The axis around which to revolve. EXAMPLE line(vector(0, 0, 0) * inch, vector(0, 0, 1)) |
| `angleForward` | `ValueWithUnits` | 必填 | The angle where the revolve ends relative to entities . Normalized to the range \[0, 2 PI). EXAMPLE 30 * degree |
| `angleBack` | `ValueWithUnits` | 可选 | Optional The angle where the revolve starts relative to entities . Normalized to the range \[0, 2 PI). If angleForward == angleBack , the revolve is a full (360-degree) revolve. Defaults to 0 . |

> feature 未展开字段；参数来自内部 op `opRevolve`。

#### 2.26.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Creation type | Solid / Surface / Thin | `creationType`（`ui-only`） |
| Result | New / Add / Remove / Intersect（Solid）；Surface 仅 New/Add | `operation`（`ui-only`） |
| End | Full revolve（默认 360°）/ Blind（角度）/ Up to next / Up to face / Up to part / Up to vertex | `fullRevolve`、`endBound`（`ui-only`） |
| Angle | Blind 角度 | `angleForward` / `angleBack` |
| Direction | Opposite direction；Symmetric（角度居中） | `oppositeDirection`、`symmetric`（`ui-only`） |
| Offset | Up to next/face/part/vertex 支持 offset；Flip offset | `endBoundEntity`、`endTranslationalOffset`（`ui-only`） |
| Second End Position | 另一端的独立端条件 | `secondEnd`（`ui-only`） |
| Thin | Thickness 1/2；Flip wall；Mid plane | `thin`（`ui-only` / `abstract`） |
| Merge | Merge scope / Merge with all | `mergeScope`（`ui-only`） |
| Tolerance | Precision/Type（Blind 角度） | `tolerance`（`ui-only`） |

#### 2.26.4 截图

![Revolve](./images/revolve.png)

#### 2.26.5 来源

https://cad.onshape.com/help/Content/PartStudio/revolve.htm

### 2.27 Rib `PartStudio/rib`

**UI 对应函数（FsDoc feature）**：`rib`

#### 2.27.1 界面功能与操作

**可用位置**：Part Studio

Create ribs in parts at multiple locations based on a sketch.

1. Click the Rib icon.
2. Select the sketch curves from which to create ribs.
3. Select the parts to incorporate the ribs.
4. Specify the desired thickness of the rib.
5. Indicate how to extend the rib: normal (perpendicular) to the rib sketch plane, or parallel to the sketch plane. Use the directional arrows Opposite direction Arrow icon to flip the direction, if necessary.
6. Check Draft to apply a taper to both sides of the rib. Specify the degree in the Draft angle field. Click the Opposite direction icon to reverse the direction of the draft.
7. In the case of sketch curves that do not intersect with the part, select Extend profiles to part to extend the sketch curve to the part. Lines are extended, arcs are extended by straight lines from the ends of the arc:
8. Use Merge ribs to add the ribs to the existing part. Uncheck this box to create individual new parts of the ribs.
9. Click the Checkmark icon ( Accept checkmark icon ).

> 操作说明提取自官方 Help `PartStudio/rib.htm`。

#### 2.27.2 参数说明

**函数接口**

```ts
rib(
  context: Context,
  id: Id,
  definition: {
    profiles: Query;
    parts: Query;
    thickness: ValueWithUnits;
    ribExtrusionDirection: RibExtrusionDirection;
    oppositeDirection: boolean;
    hasDraft?: boolean;
    draftAngle: ValueWithUnits;
    draftPullDirection?: boolean;
    extendProfilesUpToPart: boolean;
    mergeRibs: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `profiles` | `Query` | 必填 | Edges which form the center lines of the ribs. |
| `parts` | `Query` | 必填 | Parts which form the boundary of the ribs. |
| `thickness` | `ValueWithUnits` | 必填 | Thickness of the ribs. |
| `ribExtrusionDirection` | `RibExtrusionDirection` | 必填 | Whether the rib is extruded perpendicular or parallel to the plane. |
| `oppositeDirection` | `boolean` | 必填 | Whether the ribs are extruded in the positive or negative direction. |
| `hasDraft` | `boolean` | 可选 | Optional EXAMPLE true to add a draft to the rib. |
| `draftAngle` | `ValueWithUnits` | 条件：hasDraft is true The angle of the draft with respect to the extruded direction of the rib | Required if hasDraft is true The angle of the draft with respect to the extruded direction of the rib. EXAMPLE 10 * degree |
| `draftPullDirection` | `boolean` | 可选 | Optional EXAMPLE false to draft outwards (default) EXAMPLE true to draft inwards |
| `extendProfilesUpToPart` | `boolean` | 必填 | Whether the ribs are extruded up to a boundary part. |
| `mergeRibs` | `boolean` | 必填 | Whether the ribs are merged with the mating part. |

> 参数来自 `rib`。

#### 2.27.3 UI 设置

> 来自 live UI 采集（`live-evidence/rib.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `profiles` | 草图轮廓 | panel |
| `parts` | 零件 | panel |
| `thickness` | 厚度 / 0.003 m | text |
| `ribExtrusionDirection` | 平行于草图平面 / 平行于草图平面 / 平行于草图平面 | text |
| `oppositeDirection` | — | panel |
| `hasDraft` | 拔模 | checkbox |
| `extendProfilesUpToPart` | 将轮廓延伸到零件 | checkbox |
| `mergeRibs` | 合并筋 | checkbox |

#### 2.27.4 截图

![Rib](./images/rib.png)

#### 2.27.5 来源

https://cad.onshape.com/help/Content/PartStudio/rib.htm

### 2.28 Shell `PartStudio/shell`

**UI 对应函数（FsDoc feature）**：`shell`
**内部/低层函数（FsDoc op）**：`opShell`

#### 2.28.1 界面功能与操作

**可用位置**：Part Studio

Remove material from a part to produce a cavity of constant wall thickness with the option to remove zero faces (hollow) to many faces of the part (shell).

1. Click Shell feature tool icon.
2. With focus on the Faces to shell field of the dialog, click on the part face or faces to remove. (The rest of the part will be hollowed out, forming a shell.) Optionally, check the Hollow box to shell (hollow) the part without removing any faces:
3. In the numeric value field, enter a value for the thickness of the part wall. A hollowed-out part will show edges when displayed with Hidden edges visible:
4. Click Accept checkmark icon.

> **注意**
> - The direction arrows next to the numeric field in the dialog allow you to select whether to create the shell wall by using the part face as the inside of the shell or the outside of the shell.

> 操作说明提取自官方 Help `PartStudio/shell.htm`。

#### 2.28.2 参数说明

**函数接口**

```ts
opShell(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
    thickness: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | The faces to shell and solid bodies to hollow. |
| `thickness` | `ValueWithUnits` | 必填 | The distance by which to shell. Positive means shell outward, and negative means shell inward. |

> feature 未展开字段；参数来自内部 op `opShell`。

#### 2.28.3 UI 设置

> 来自 live UI 采集（`live-evidence/shell.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `isHollow` | 挖空 | checkbox |
| `entities` | 要移除的面 | panel |
| `thickness` | 抽壳厚度 / 0.003 m | text |
| `oppositeDirection` | — | panel |

#### 2.28.4 截图

![Shell](./images/shell.png)

#### 2.28.5 来源

https://cad.onshape.com/help/Content/PartStudio/shell.htm

### 2.29 Split `PartStudio/split`

**UI 对应函数（FsDoc feature）**：`splitPart`
**内部/低层函数（FsDoc op）**：`opSplitPart`

#### 2.29.1 界面功能与操作

**可用位置**：Part Studio

Separate an existing part or face into multiple new parts or faces using a plane, Mate connector, surface or face of a part.

1. Click Split feature tool icon.
2. Select Part as the type of entity to split.
3. Select the parts, surfaces, or curves to split.
4. Select the entity to split with: a plane, cylinder, Mate connector/implicit Mate connector, surface, or face. Click the Mate connector icon to visualize (on hover) implicit Mate connectors from which to choose. You can also select explicitly created Mate connectors in the Feature list.
5. Optionally toggle to Keep tools. Toggle on Keep tools to keep the entity that the split was made with. Unselect to remove the entity the split was made with when the feature is generated. The exception is when a face is selected, Keep tools defaults to selected face and the face is kept.
6. Optionally select Trim to face boundaries to limit the split to the bounding edges of the face selected to perform the split. Otherwise, Onshape extends the edges of the selected face. See the example below: With Trim to face boundaries selected, the arc selected as the entity to split with is limited to bounding edges of the surface selected and splits the part along one corner: With Trim to fac…
7. Optionally toggle Keep both sides to keep the parts on both sides of the tool used to split. Unselect to keep only one side of the split entity (as indicated by the directional arrow).

> 操作说明提取自官方 Help `PartStudio/split.htm` · “Split Part”一节。

#### 2.29.2 参数说明

**函数接口**

```ts
opSplitPart(
  context: Context,
  id: Id,
  definition: {
    targets: Query;
    tool: unknown;
    keepTools?: boolean;
    keepType?: SplitOperationKeepType;
    useTrimmed?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `targets` | `Query` | 必填 | The solid, sheet, and wire bodies to split. |
| `tool` | — | 必填 | A sheet body, a construction plane or a face to cut with. Can be either a Query or a Plane . If a planar face is passed in, the split will extend the plane infinitely unless useTrimmed is true . |
| `keepTools` | `boolean` | 可选 | Optional If false, the tool is deleted. Default is false . |
| `keepType` | `SplitOperationKeepType` | 可选 | Optional Controls which pieces to keep. Default is KEEP_ALL . |
| `useTrimmed` | `boolean` | 可选 | Optional If true, the trimmed face boundaries are used as the tool, rather than the underlying surface. Default is false . |

> feature 未展开字段；参数来自内部 op `opSplitPart`。

#### 2.29.3 UI 设置

> 来自 live UI 采集（`live-evidence/split.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `splitType` | 零件 面 | panel |
| `targets` | 要分割的零件、曲面或曲线 | panel |
| `tool` | 用于分割的图元 | panel |
| `keepTools` | 保留工具 | checkbox |
| `useTrimmed` | 修剪到面边界 | checkbox |
| `keepBothSides` | 保留两侧 | checkbox |

#### 2.29.4 截图

![Split](./images/split.png)

#### 2.29.5 来源

https://cad.onshape.com/help/Content/PartStudio/split.htm

### 2.30 Sweep `PartStudio/sweep`

**UI 对应函数（FsDoc feature）**：`sweep`
**内部/低层函数（FsDoc op）**：`opSweep`

#### 2.30.1 界面功能与操作

**可用位置**：Part Studio

Create, add to, subtract from, or intersect parts and surfaces (by sweeping sketch regions, planar faces, lines, or curves along a path), or thin parts (by sweeping sketch regions, planar faces, lines, or curves along a path). Add optional profile control (by orientation, lock faces, or lock direction), twist (by turns, angle, or pitch), and scale.

1. Click Sweep feature tool icon to open the Sweep dialog box:
2. Select Solid Creation type.
3. Select a Result operation type:
   - New - Create a new solid
   - Add - Add to an existing solid
   - Remove - Subtract from an existing solid
   - Intersect - Keep the intersection of two (or more) solids
4. Select the faces and/or sketch regions to sweep.
5. Click to make the Sweep path field active. Select a line segment or curve on the sketch or an edge on the part.
6. Select a Profile control type:

> 操作说明提取自官方 Help `PartStudio/sweep.htm`；同一页面还包含：Steps for creating surfaces、Steps for creating thin sweeps。

#### 2.30.2 参数说明

**函数接口**

```ts
opSweep(
  context: Context,
  id: Id,
  definition: {
    profiles: Query;
    path: Query;
    keepProfileOrientation?: boolean;
    lockFaces?: Query;
    lockDirection?: Query;
    profileControl?: ProfileControlMode;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `profiles` | `Query` | 必填 | Edges and faces to sweep. |
| `path` | `Query` | 必填 | Edges that comprise the path along which to sweep. The edges can be in any order but must form a connected path. |
| `keepProfileOrientation` | `boolean` | 可选 | Optional If true , the profile maintains its original orientation as it is swept. If false (default), the profile rotates to remain normal to the path. |
| `lockFaces` | `Query` | 可选 | Optional Keep profile aligned to the normals of these faces. |
| `lockDirection` | `Query` | 可选 | Optional Keep profile perpendicular to this direction. |
| `profileControl` | `ProfileControlMode` | 可选 | Optional Default is NONE EXAMPLE ProfileControlMode.KEEP_ORIENTATION the profile maintains its original orientation as it is swept. EXAMPLE ProfileControlMode.LOCK_DIRECTION the profile is perpendicular to given directio |

> feature 未展开字段；参数来自内部 op `opSweep`。

#### 2.30.3 UI 设置

> 来自 live UI 采集（`live-evidence/sweep.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `bodyType` | 实体 曲面 薄壁 | panel |
| `operationType` | 新建 加入 移除 相交 | panel |
| `profiles` | 要扫掠的面和草图面域 | panel |
| `path` | 扫掠路径 | panel |
| `pathOppositeDirection` | — | panel |
| `extendToFullPath` | 延伸至完整路径 | checkbox |
| `profileControl` | 轮廓控制 无 / 无 / 无 | text |
| `hasTwist` | 扭曲 | checkbox |
| `hasScale` | 缩放 | checkbox |

#### 2.30.4 截图

![Sweep](./images/sweep.png)

#### 2.30.5 来源

https://cad.onshape.com/help/Content/PartStudio/sweep.htm

### 2.31 Thicken `PartStudio/thicken`

**UI 对应函数（FsDoc feature）**：`thicken`
**内部/低层函数（FsDoc op）**：`opThicken`

#### 2.31.1 界面功能与操作

**可用位置**：Part Studio

Add depth to a surface. Create a new part or modify an existing one by giving thickness to a surface and converting it to a solid, adding or removing material from an existing part or surface, or intersecting parts in its path.

1. Click the Thicken icon.
2. Select whether to:
   - New - Create a new solid
   - Add - Add to an existing solid
   - Remove - Subtract material from an existing part
   - Intersect - Keep only intersecting materials
3. Select the part face (or surface) in the graphics area.
4. Either: Leave Mid plane unchecked, then:
   - Check Mid plane, then: Specify a thickness value of material to be added or removed in the Thickness field. The thickness of the material is symmetric relative to the selected face or surface.
   - Specify the value of material to be added or removed in the first direction (Thickness 1 field). Optionally, reverse the direction using the Opposite direction arrow icon.
   - Specify the value of material to be added or removed in the opposite direction to Thickness 1 in the Thickness 2 field.
5. Optionally, check Keep tools to preserve the surfaces used by the Thicken tool. By default, when unchecked, the surfaces are deleted, and replaced by the newly created part. Solid bodies and/or sketches are never deleted,
6. Optionally, specify a Merge Scope to indicate whether to incorporate the new material with all parts or a specific part, where appropriate.
7. Click the Checkmark icon ( Accept checkmark icon ).

> 操作说明提取自官方 Help `PartStudio/thicken.htm`。

#### 2.31.2 参数说明

**函数接口**

```ts
opThicken(
  context: Context,
  id: Id,
  definition: {
    entities: Query;
    thickness1: ValueWithUnits;
    thickness2: ValueWithUnits;
    keepTools?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | The sheet bodies and faces to thicken. |
| `thickness1` | `ValueWithUnits` | 必填 | The distance by which to thicken in the direction along the normal. |
| `thickness2` | `ValueWithUnits` | 必填 | The distance by which to thicken in the opposite direction. |
| `keepTools` | `boolean` | 可选 | Optional Default is true . If false the operation will attempt to delete the entities . The operation will not delete sheet bodies unless the sheet body or all faces of the sheet body are selected. The operation will not |

> feature 未展开字段；参数来自内部 op `opThicken`。

#### 2.31.3 UI 设置

> 来自 live UI 采集（`live-evidence/thicken.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `operationType` | 新建 加入 移除 相交 | panel |
| `entities` | 要加厚的面和曲面 | panel |
| `midplane` | 中间平面 | checkbox |
| `thickness1` | 厚度 1 / 0.005 m | text |
| `oppositeDirection` | — | panel |
| `thickness2` | 厚度 2 / 0 m | text |
| `keepTools` | 保留工具 | checkbox |

#### 2.31.4 截图

![Thicken](./images/thicken.png)

#### 2.31.5 来源

https://cad.onshape.com/help/Content/PartStudio/thicken.htm

### 2.32 Transform `PartStudio/transform`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**内部/低层函数（FsDoc op）**：`opTransform`

#### 2.32.1 界面功能与操作

**可用位置**：Part Studio

Adjust a part's (and its Mate connector or axis, if desired) location and orientation in 3D space with the option to copy the part in place. When transforming a part, you also have the ability to select its Mate connector (implicit or explicit), or axis, so the Mate connector stays with the part.

1. Click Transform feature tool icon.
2. Select a part (and its Mate connector or axis, if desired) to move.
3. Select the method of moving the part (transform type): If you need to create multiple copies of a part at once, use the Pattern feature with a distance of 0 (zero). Scale - Scale a part by a specific factor and select a point to scale about; selecting Scale presents a Scale Uniformly checkbox. Uncheck this box to specify your own scale for X, Y, and Z axes, and also select a point or Mate connect…
   - Translate by line - Move the part along a selected line: such as a part edge.
   - Translate by distance - Move the part by a specified value and in a direction indicated by the selection of an entity or Mate connector.
   - Translate by XYZ - Move the part along an axis by a specified value. Optionally, use the drag manipulator that appears to position the part along axis.
   - Transform by Mate connectors - Specify two Mate connectors (implicit or explicit), or axis, by which to reorient the placement of the part. Use the directional arrows to flip the orientation:
   - Rotate - Move the part about an axis or Mate connector (implicit or explicit) specified by selecting an entity.
   - Copy in place - Make a copy of the part at the same location; this creates a separate and independent part enabling you to: Make changes to one part and use both to create different parts during a later operation. Make a copy of a part pri…
4. Click Accept checkmark icon.

> **注意**
> - If you need to create multiple copies of a part at once, use the Pattern feature with a distance of 0 (zero).

> 操作说明提取自官方 Help `PartStudio/transform.htm`。

#### 2.32.2 参数说明

**函数接口**

```ts
opTransform(
  context: Context,
  id: Id,
  definition: {
    bodies: Query;
    transform: Transform;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bodies` | `Query` | 必填 | The bodies to transform. |
| `transform` | `Transform` | 必填 | The transform to apply. EXAMPLE transform(vector(0, 0, 1) * inch) will translate the body 1 inch along the world's z-axis. EXAMPLE rotationAround(myLine, 30 * degree) will rotate around a Line object. EXAMPLE scaleUnifor |

> feature 未展开字段；参数来自内部 op `opTransform`。

#### 2.32.3 UI 设置

> 来自 live UI 采集（`live-evidence/transform.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `entities` | 要变换或复制的图元 | panel |
| `transformType` | 按直线平动 / 按直线平动 / 按直线平动 | text |
| `oppositeDirectionEntity` | — | panel |
| `transformLine` | 线或点 | panel |
| `makeCopy` | 复制零件 | checkbox |

#### 2.32.4 截图

![Transform](./images/transform.png)

#### 2.32.5 来源

https://cad.onshape.com/help/Content/PartStudio/transform.htm

## 3. Part Studio · 钣金/框架

### 3.1 Cut List `PartStudio/cut_list`

**UI 对应函数（FsDoc feature）**：`cutlist`

#### 3.1.1 界面功能与操作

**可用位置**：Part Studio

Create an open composite part from the selected segments with a corresponding table listing each segment's properties.

1. In the Part Studio with the frame, click Cut list icon.
2. To select all frames in the Part Studio, click Select all frames.
3. To select specific frames, activate the Frames field and click on each segment in the graphics area. At this point, you can click the green check mark to accept and close the feature. The Cut list becomes available along the right side of the graphics area, with the other tables, and a composite part is listed in the Parts lists. Click the Cut list icon to open the table: When inserting frames in…
4. While in the Cut list dialog, you can override a specific part's property listing in the Cut list table, click Add Column Override:
5. You can select specific frames for which to add additional property data in the table, or select all frames. Either click the check box next to All frames, or activate the Frames field and select frames in the graphics area.
6. In the Column field, enter the name of an existing column, or the name of a column you wish to add. The Item, Qty, Length, Angle 1, and Angle 2 columns cannot be overridden.
7. In the Value field, enter the corresponding value for the column heading of the frames you've selected.

> **注意**
> - When inserting frames into an Assembly, it is best practice to insert the composite part, not individual frames. The ensures the Cut list and BOM remain accurate.
> - Enabling Select all frames includes all gussets and end caps automatically.
> - The Item, Qty, Length, Angle 1, and Angle 2 columns cannot be overridden.

> 操作说明提取自官方 Help `PartStudio/cut_list.htm`。

#### 3.1.2 参数说明

**函数接口**

> `cutlist` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `frames` | `BodyRef[]` | 见规范 `cutlist` |
| `selectAll` | `boolean` | 见规范 `cutlist` |
| `columnOverrides` | `Array<{ frames?: BodyRef[]` | 见规范 `cutlist` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `cutlist`（归一化字段）。

#### 3.1.3 UI 设置

> 来自 live UI 采集（`live-evidence/cut_list.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `selectAllFrames` | 选择所有框架 | checkbox |
| `frames` | 框架 | panel |
| `columnOverrides` | 覆盖 添加 Column Override | panel |

#### 3.1.4 截图

![Cut List](../reference/onshape/live-evidence/cut_list.png)

#### 3.1.5 来源

https://cad.onshape.com/help/Content/PartStudio/cut_list.htm

### 3.2 End cap `PartStudio/end_cap`

**UI 对应函数（FsDoc feature）**：`endcap`

#### 3.2.1 界面功能与操作

**可用位置**：Part Studio

Create one or more end caps for frame segments.

1. Select End cap feature tool icon to open the End cap dialog box:
2. Select the frame segment end faces you want to add an end cap to.
3. Select an end cap profile type from the dropdown list. (Choose from Match profile, Rectangle, Circle, or Internal.)
4. Specify your preferred thickness.
5. Specify the offset to make the end cap profile larger or smaller than the frame segment profile.
   - For rectangle profiles, specify the corner treatment.
   - For internal end caps, specify the offset from the frame segment face.
6. Click the green check to finalize the end cap.

> 操作说明提取自官方 Help `PartStudio/end_cap.htm`。

#### 3.2.2 参数说明

**函数接口**

> `endcap` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `faces` | `FaceRef[]` | 见规范 `endcap` |
| `profileType` | `"matchProfile" / "rectangle" / "circle" / "internal"` | 见规范 `endcap` |
| `thickness` | `NumericInput` | 见规范 `endcap` |
| `reverseThickness` | `boolean` | 见规范 `endcap` |
| `offset` | `NumericInput` | 见规范 `endcap` |
| `reverseOffset` | `boolean` | 见规范 `endcap` |
| `cornerTreatment` | `string` | 见规范 `endcap` |
| `internalOffset` | `NumericInput` | 见规范 `endcap` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `endcap`（归一化字段）。

#### 3.2.3 UI 设置

> 来自 live UI 采集（`live-evidence/end_cap.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `faces` | 面 | panel |
| `profileType` | 匹配轮廓 / 匹配轮廓 / 匹配轮廓 | text |
| `thickness` | 厚度 / 0.005 m | text |
| `thicknessDirection` | — | panel |
| `offsetDistance` | 偏移 / 0 m | text |
| `offsetDirection` | — | panel |

#### 3.2.4 截图

![End cap](../reference/onshape/live-evidence/end_cap.png)

#### 3.2.5 来源

https://cad.onshape.com/help/Content/PartStudio/end_cap.htm

### 3.3 Finish Flex PCB Model `PartStudio/finish_flex_pcb_model`

**UI 对应函数（FsDoc feature）**：`pcbEnd`

#### 3.3.1 界面功能与操作

**可用位置**：Part Studio

Deactivates the selected flex PCB model and causes it to be treated like any non-flex PCB part. This allows the user to optionally perform post-finishing operations, and continue editing the part with non-PCB features.

1. While in a Part Studio, click the Finish flex PCB model icon on the Feature toolbar.
2. Select an Unfold type: Unfold all, Unfold selected, or Unfold none.
3. Select a Wall face or bounding edge to hold. This is the edge that remains held in place.
4. Select the PCB part to finish.
5. Click the checkmark icon ( Accept checkmark icon ) to accept the feature; the Finish flex PCB model is listed in the Features list.

> **注意**
> - Later changes to the Flex PCB model(s) do not affect the flat pattern or table values.

> 操作说明提取自官方 Help `PartStudio/finish_flex_pcb_model.htm`。

#### 3.3.2 参数说明

**函数接口**

```ts
pcbEnd(
  context: Context,
  id: Id,
  definition: {
    unfoldType: PcbUnfoldType;
    entitiesToUnfold: Query;
    holdEntity: Query;
    pcbPart: Query;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `unfoldType` | `PcbUnfoldType` | 必填 | If UNFOLD_ALL , unfold all bends in the selected part. If UNFOLD_SELECTED , only the entities specified by entitiesToUnfold are unfolded. Default is UNFOLD_ALL . |
| `entitiesToUnfold` | `Query` | 条件：unfoldType is UNFOLD_SELECTED Specific bend or non-planar faces to unfold | Required if unfoldType is UNFOLD_SELECTED Specific bend or non-planar faces to unfold. |
| `holdEntity` | `Query` | 条件：unfoldType is not UNFOLD_NONE A wall face or bounding edge that remains fixed during the unfold | Required if unfoldType is not UNFOLD_NONE A wall face or bounding edge that remains fixed during the unfold. |
| `pcbPart` | `Query` | 必填 | The PCB model body to deactivate (finish). |

> 参数来自 `pcbEnd`。

#### 3.3.3 UI 设置

> 来自 live UI 采集（`live-evidence/finish_flex_pcb_model.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `unfoldType` | 全部展开 / 全部展开 / 全部展开 | text |
| `holdEntity` | 要保持的壁面或边界线 | panel |
| `pcbPart` | 要完成的 PCB 零件 | panel |

#### 3.3.4 截图

![Finish Flex PCB Model](../reference/onshape/live-evidence/finish_flex_pcb_model.png)

#### 3.3.5 来源

https://cad.onshape.com/help/Content/PartStudio/finish_flex_pcb_model.htm

### 3.4 Finish Sheet Metal Model `PartStudio/finish_sheet_metal_model`

**UI 对应函数（FsDoc feature）**：`sheetMetalEnd`

#### 3.4.1 界面功能与操作

**可用位置**：Part Studio

This tool deactivates one or more selected sheet metal models and causes them to be treated like any non-sheet metal solid parts. This allows you to perform post-fabrication operations on them, such as drilling at an angle through a face, welding corners, and adding form features and custom FeatureScript features.

1. While in a Part Studio, click Finish sheet metal model ( Finish sheet metal model icon ).
2. Select one or more Sheet metal models from the Parts list or graphics area.
3. Click the checkmark ( Accept checkmark icon ) to accept the feature.

> **注意**
> - Later changes to the sheet metal model(s) do not affect the flat pattern or table values.

> 操作说明提取自官方 Help `PartStudio/finish_sheet_metal_model.htm`；同一页面还包含：Steps。

#### 3.4.2 参数说明

**函数接口**

> `sheetMetalEnd` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `body` | `BodyRef` | 见规范 `sheetMetalEnd` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalEnd`（归一化字段）。

#### 3.4.3 UI 设置

> 来自 live UI 采集（`live-evidence/finish_sheet_metal_model.json`）。

> 无独立参数对话框；命令直接结束钣金模型环境。

#### 3.4.4 截图

![Finish Sheet Metal Model](../reference/onshape/live-evidence/finish_sheet_metal_model.png)

#### 3.4.5 来源

https://cad.onshape.com/help/Content/PartStudio/finish_sheet_metal_model.htm

### 3.5 Flex PCB Model `PartStudio/flex_pcb_model`

**UI 对应函数（FsDoc feature）**：`pcbStart`

#### 3.5.1 界面功能与操作

**可用位置**：Part Studio

Create flexible PCB parts by converting existing parts, extruding sketches, or thickening faces or sketches. Operations on PCB models are automatically represented as a flat pattern, and joints and bends are listed in a table.

1. While in a Part Studio, click the Flex PCB model icon on the Feature toolbar.
2. Select the type of Flex PCB model operation: Convert.
3. Select the parts and surfaces to convert.
4. Select the faces to exclude from the operation.
5. Select the edges or cylinders to create bends; edges not selected are made into rips or, in the case of arcs and splines, are made into tangent joints.
6. Specify applicable options:
   - Clearance from input - The relative offset between the flex PCB and the part selected to be enclosed by the flex PCB.
   - Include bends - Check this to include the bend within the clearance value.
   - Keep input parts - Keep the selected parts (enclosed by the flex PCB) or not.
   - Thickness - The thickness of the flex PCB. Click the Opposite direction arrow icon to flip the flex PCB to the other side.
   - Bend radius - Sets the inside radius of the bends created.
   - Flip direction up - Reverses the orientation of the flex PCB model and flat view. This is useful when defining whether bends are up or down, relative to the model.
   - Default bend K Factor - The fraction of material thickness on which the neutral axis lies on a bend. (Default is 0 for models created in a Part Studio tab and 0.5 for models created in a PCB Studio tab).
7. Click the checkmark icon ( Accept checkmark icon ) to accept the feature; the Flex PCB model is listed in the Features list.
8. Apply any other specific flex PCB features now (for example, bend, joint, or hem).
9. Click Finish flex PCB model and continue with the steps, as outlined in Creating a rigid-flex PCB for export to an IDX file.

> 操作说明提取自官方 Help `PartStudio/flex_pcb_model.htm` · “Flex PCB model steps: Convert”一节；同一页面还包含：Flex PCB model steps: Extrude、Flex PCB model steps: Thicken。

#### 3.5.2 参数说明

**函数接口**

> `pcbStart` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `BodyRef[] / SketchRegionRef[]` | 见规范 `pcbStart` |
| `thickness` | `NumericInput` | 见规范 `pcbStart` |
| `material` | `string` | 见规范 `pcbStart` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `pcbStart`（归一化字段）。

#### 3.5.3 UI 设置

> 来自 live UI 采集（`live-evidence/flex_pcb_model.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `process` | 转换 拉伸 加厚 | panel |
| `partToConvert` | 要转换的零件和曲面 | panel |
| `facesToExclude` | 要排除的面 | panel |
| `bends` | 要折弯的边或圆柱体 | panel |
| `clearance` | 自输入的间隙 / 0 m | text |
| `bendsIncluded` | 包含折弯 | checkbox |
| `keepInputParts` | 保留输入零件 | checkbox |
| `thickness` | 厚度 / 0.002 m | text |
| `oppositeDirection` | — | panel |
| `radius` | 折弯半径 / 0.002 m | text |
| `flipDirectionUp` | 向上反转方向 | checkbox |
| `kFactor` | 默认折弯 K 系数 / 0 | text |

#### 3.5.4 截图

![Flex PCB Model](../reference/onshape/live-evidence/flex_pcb_model.png)

#### 3.5.5 来源

https://cad.onshape.com/help/Content/PartStudio/flex_pcb_model.htm

### 3.6 Frame `PartStudio/frame`

**UI 对应函数（FsDoc feature）**：`frame`

#### 3.6.1 界面功能与操作

**可用位置**：Part Studio

Create a collection of swept bodies sharing a profile, arranged end-to-end.

1. Select the Frame tool in the toolbar: Frame tool icon
2. Activate the Sketch profile field. The Select sketch dialog opens. Select the location of the frame profile: You can select profiles from:
   - Current document - Select a profile from the Part Studios listed.
   - Other documents - Select a document to which you have permissions, from which to select a profile. The profile sketch must exist in a version. If no version exists you are prompted to create one.
   - Libraries - Select from a list of standards. See Frame profiles for more details. Use the search bar as needed. Select a Type, Size or Configuration (if necessary or desired) for the Frame profile. If a change is made to the Size or Config…
3. When you have a profile selected, click Done.
4. In Selections field of the Frame dialog, select the frame path in the current Part Studio. Frame paths can be curves of a sketch, vertices of sketches or parts, or faces or edges of parts. Paths must be selected in a contiguous fashion. You can also select a face of a part, to use the edges in place of a sketch, or select edges of a part.
5. The frame is centrally aligned along the path, but you can select a different alignment from the set of points that appears along a segment: Central default, above Outer lower edge selected, above Optionally select from additional alignment points added through the Tag profile tool.
6. Optionally, check Lock profile faces and select the Faces to lock. This is useful to ensure the frame path is normal to a non-linear face; for example, a frame that must follow the twist on the inside of a fuselage (shown below).
7. Merge tangent segments is checked by default and creates a composite part from the segments tangent to each other. Uncheck this box to leave the segments as individual parts.
8. Optionally, set an angle for the frame (or use the manipulator to drag to a setting).
9. Optionally, set the angle reference for the frame if you want to use a reference other than the normal plane.
10. Optionally, select a corner type: miter, butt, coped butt, or none.
11. Optionally, select a corner override: to select one or more corners to which to apply a different corner type.
12. Optionally, select to limit frame ends: to trim either the starting segment or ending segment to a plane, face, or part.
13. Click the green check mark when satisfied with your frame specifications.

> **注意**
> - You can also select a face of a part, to use the edges in place of a sketch, or select edges of a part.
> - Optionally select from additional alignment points added through the Tag profile tool.

> 操作说明提取自官方 Help `PartStudio/frame.htm`。

#### 3.6.2 参数说明

**函数接口**

> `frame` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `profile` | `{ sketch: SketchRef } / { standard: string` | 见规范 `frame` |
| `path` | `SketchRef` | 见规范 `frame` |
| `mergeTangentSegments` | `boolean` | 见规范 `frame` |
| `angle` | `NumericInput` | 见规范 `frame` |
| `angleReference` | `DirectionRef` | 见规范 `frame` |
| `mirrorY` | `boolean` | 见规范 `frame` |
| `defaultCorner` | `"miter" / "butt" / "copedButt" / "none"` | 见规范 `frame` |
| `cornerOverrides` | `Array<{ corner: string` | 见规范 `frame` |
| `limitFrameEnds` | `{ end: "start" / "end"` | 见规范 `frame` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `frame`（归一化字段）。

#### 3.6.3 UI 设置

> 来自 live UI 采集（`live-evidence/frame.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `profileSketch` | 草图轮廓 选择 草图… | panel |
| `selections` | 选择 | panel |
| `lockProfile` | 锁定轮廓面 | checkbox |
| `mergeTangentSegments` | 合并相切线段 | checkbox |
| `angle` | 角度 / 0 deg | text |
| `mirrorProfile` | — | panel |
| `angleReference` | 角度参考 | panel |
| `defaultCornerType` | 默认拐角类型 斜接 / 斜接 / 斜接 | text |
| `cornerOverrides` | 拐角覆盖 | panel |
| `trim` | 限制框架末端 | checkbox |

#### 3.6.4 截图

![Frame](../reference/onshape/live-evidence/frame.png)

#### 3.6.5 来源

https://cad.onshape.com/help/Content/PartStudio/frame.htm

### 3.7 Frame Trim `PartStudio/frame_trim`

**UI 对应函数（FsDoc feature）**：`frameTrim`

#### 3.7.1 界面功能与操作

**可用位置**：Part Studio

Trim frame segments as ordered groups or against faces.

1. Select Frame trim icon:
2. Select Ordered groups for the trim type.
3. Select the segment that will trim the other segments. You can group segments together by clicking in the same blue field and selecting more. For example: In the image above, the light blue segments (parts 3, 4, and 1) are selected within the same group in order to trim the dark blue 'legs' (part 10 and 8), grouped together as shown below:
4. Click the checkmark to finalize the trim:

> 操作说明提取自官方 Help `PartStudio/frame_trim.htm`；同一页面还包含：Steps: Face。

#### 3.7.2 参数说明

**函数接口**

> `frameTrim` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `type` | `"orderedGroups" / "face"` | 见规范 `frameTrim` |
| `groups` | `Array<{ trimming: BodyRef[]` | 见规范 `frameTrim` |
| `parts` | `BodyRef[]` | 见规范 `frameTrim` |
| `trimTo` | `FaceRef / PlaneRef` | 见规范 `frameTrim` |
| `opposite` | `boolean` | 见规范 `frameTrim` |
| `trimToFaceBoundaries` | `boolean` | 见规范 `frameTrim` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `frameTrim`（归一化字段）。

#### 3.7.3 UI 设置

> 来自 live UI 采集（`live-evidence/frame_trim.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `trimType` | 排序的组 面 | panel |
| `frameGroups` | 框架组 | panel |

#### 3.7.4 截图

![Frame Trim](../reference/onshape/live-evidence/frame_trim.png)

#### 3.7.5 来源

https://cad.onshape.com/help/Content/PartStudio/frame_trim.htm

### 3.8 Gusset `PartStudio/gusset`

**UI 对应函数（FsDoc feature）**：`gusset`

#### 3.8.1 界面功能与操作

**可用位置**：Part Studio

Create gussets between adjacent frame segments.

1. Select Frame gusset icon:
2. Select the linear edge or edges on the frame segment(s) cut face on which to create the gusset(s): The highlighted edge, above, is the selected linear edge
3. Select a gusset type: triangle or rectangle.
4. Enter a length of the gusset, as measured along the edge of the frame.
5. Enter a thickness, as measured across the width of the frame.
6. Select a position for the gusset: centered along the midpoint of the frame, or aligned with one edge or another (select the edge in the Alignment entity field).
7. Optionally enter an offset distance, the distance the gusset is offset from the place of alignment (as described in step 6 above).

> **注意**
> - You can use the manipulator arrows in the graphics area to approximate length and thickness of the gusset.

> 操作说明提取自官方 Help `PartStudio/gusset.htm`。

#### 3.8.2 参数说明

**函数接口**

> `gusset` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edges` | `EdgeRef[]` | 见规范 `gusset` |
| `type` | `"triangle" / "rectangle"` | 见规范 `gusset` |
| `length` | `NumericInput` | 见规范 `gusset` |
| `thickness` | `NumericInput` | 见规范 `gusset` |
| `position` | `{ kind: "centered" } / { kind: "aligned"` | 见规范 `gusset` |
| `offset` | `NumericInput` | 见规范 `gusset` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `gusset`（归一化字段）。

#### 3.8.3 UI 设置

> 来自 live UI 采集（`live-evidence/gusset.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `edges` | 边 | panel |
| `gussetType` | 角撑板类型 三角形 / 三角形 / 三角形 | text |
| `length` | 长度 / 0.025 m | text |
| `thickness` | 厚度 / 0.025 m | text |
| `gussetPosition` | 角撑板位置 居中 / 居中 / 居中 | text |
| `offset` | 偏移距离 / 0 m | text |
| `shouldFlipOffset` | — | panel |

#### 3.8.4 截图

![Gusset](../reference/onshape/live-evidence/gusset.png)

#### 3.8.5 来源

https://cad.onshape.com/help/Content/PartStudio/gusset.htm

### 3.9 Sheet Metal Bend `PartStudio/sheet_metal_bend`

**UI 对应函数（FsDoc feature）**：`sheetMetalBend`

#### 3.9.1 界面功能与操作

**可用位置**：Part Studio

Bend a sheet metal model along a reference line, with additional bend control options.

1. While in a Part Studio, click the Sheet metal bend icon ( Sheet metal bend icon ) on the Feature toolbar.
2. Select the Bend line in the Graphics area where the bend should occur.
3. Select the sheet metal face to bend. Only one face can be bent per feature.
4. Click the Hold opposite side arrow to bend the opposite side of the sheet metal face. Default side (left), Hold opposite side (right); bend line highlighted orange.
5. Select the Bend alignment:
   - Bend line - Align the bend line to the middle of the bend in the sheet metal flat pattern.
   - Hold line - Align the bend line to the start of the bend in the sheet metal flat pattern.
   - Hold other line - Align the bend line to the end of the bend in the sheet metal flat pattern.
   - Inner - Align the inside of the bent wall with the bend line after bending.
   - Outer - Align the outside of the bent wall with the bend line after bending.
   - Middle - Align the mid-plane of the bent wall with the bend line after bending. Cross section showing Bend alignment: Bend line (left), Hold line (middle), Hold other line (right); bend lines circled. Cross section showing Bend alignment:…
6. Select a Bend angle control type: Align to geometry - Align the bend parallel to the selected geometry. Align from direction - Align the bend directionally from the selected geometry.
   - Bend angle - Align the bend parallel to the Bend line. Bend angle - Enter a Bend angle from 1 to 359 degrees from the Bend line. Optionally, click the Opposite angle to flip the Bend angle. Bend angle: 127 degrees; default angle (left), Op…
   - Parallel to - Select an edge, face, or plane for the bend's parallel alignment. Bend line (orange) aligned to geometry (Parallel to the Edge of Sketch 5 in yellow)
   - Direction - Select an edge, face, or plane for the bend's directional alignment.
   - Angle - Enter the bend angle from 1 to 359 degrees from the selected Direction edge, face, or plane. Bend line (orange) angled from direction (Edge of Sketch 5 in yellow)
7. Keep Use model bend radius checked to use the inside bend radius specified for the sheet metal model, or leave unchecked to enter a custom Bend radius value. Use model bend radius checked (0.09 in. left), Use model bend radius unchecked (Bend radius: 0.69 in. right)
8. Keep Use model K factor checked to use the Sheet metal model Feature's K factor value, or leave unchecked to enter a custom K Factor value.
9. Click Accept checkmark icon to accept the feature; the Bend feature in the Features list.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_bend.htm`。

#### 3.9.2 参数说明

**函数接口**

> `sheetMetalBend` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `bendLine` | `EdgeRef / SketchRef` | 见规范 `sheetMetalBend` |
| `face` | `FaceRef` | 见规范 `sheetMetalBend` |
| `holdOppositeSide` | `boolean` | 见规范 `sheetMetalBend` |
| `alignment` | `"bendLine" / "holdLine" / "holdOtherLine" / "inner" / "outer" / "middle"` | 见规范 `sheetMetalBend` |
| `angleControl` | `{ kind: "angle"` | 见规范 `sheetMetalBend` |
| `bendRadius` | `NumericInput` | 见规范 `sheetMetalBend` |
| `kFactor` | `NumericInput` | 见规范 `sheetMetalBend` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalBend`（归一化字段）。

#### 3.9.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_bend.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `bendReference` | 折弯线 | panel |
| `holdOtherSide` | — | panel |
| `face` | 要折弯的钣金面 | panel |
| `bendAlignment` | 折弯对齐 折弯线 / 折弯线 / 折弯线 | text |
| `angleControlType` | 折弯角度 / 折弯角度 / 折弯角度 | text |
| `oppositeAngle` | — | panel |
| `bendAngle` | 折弯角度 / 90 deg | text |
| `useDefaultRadius` | 使用模型折弯半径 | checkbox |
| `useDefaultKFactor` | 使用模型 K 系数 | checkbox |

#### 3.9.4 截图

![Sheet Metal Bend](../reference/onshape/live-evidence/sheet_metal_bend.png)

#### 3.9.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_bend.htm

### 3.10 Sheet Metal Bend Relief `PartStudio/sheet_metal_bend_relief`

**UI 对应函数（FsDoc feature）**：`sheetMetalBendRelief`

#### 3.10.1 界面功能与操作

**可用位置**：Part Studio

Modify a bend relief (the small cut made where the bend end meets a free edge), and by specifying a shape, and either a depth and relief width scale, or specific bend relief depth. You are also able to select to extend the bend relief in the opposite direction in the case of a flange, for example (illustrations below).

1. While in a Part Studio with an existing sheet metal model, click Sheet Metal Bend Relief feature tool icon.
2. Select any face, vertex, or edge of the bend end.
3. Specify a Bend relief type:
   - Square - Sized Square-sized bend relief
   - Rectangle - Scaled Rectangle-scaled bend relief
   - Obround - Scaled Obround-scaled bend relief
   - Obround - Sized: Obround-sized bend relief
   - Tear Tear bend relief
4. For scaled bend reliefs - Specify the Bend relief depth scale in the range 1.00 - 5.00 and the width scale in the range 0.0625 - 2.00
5. For sized bend reliefs - Specify the bend relief depth.
6. For bend reliefs with a flange and collision in the sheet metal flat pattern, use Extend bend relief to flip the direction of the relief cut and extend it to the end of the sheet metal: Select an edge or point of the bend relief, before extend: After extend:
7. Click Accept checkmark icon to accept the feature.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_bend_relief.htm`。

#### 3.10.2 参数说明

**函数接口**

> `sheetMetalBendRelief` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edge` | `EdgeRef` | 见规范 `sheetMetalBendRelief` |
| `type` | `string` | 见规范 `sheetMetalBendRelief` |
| `size` | `NumericInput` | 见规范 `sheetMetalBendRelief` |
| `depthScale` | `NumericInput` | 见规范 `sheetMetalBendRelief` |
| `widthScale` | `NumericInput` | 见规范 `sheetMetalBendRelief` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalBendRelief`（归一化字段）。

#### 3.10.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_bend_relief.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `bendRelief` | 折弯止裂槽 | panel |
| `bendReliefStyle` | 折弯止裂槽类型 圆角矩形 - 使用大小 / 圆角矩形 - 使用大小 / 圆角矩形 - 使用大小 | text |
| `bendReliefDepth` | 折弯止裂槽深度 / 0.005 m | text |
| `extendBendRelief` | 扩大折弯止裂槽 | checkbox |

#### 3.10.4 截图

![Sheet Metal Bend Relief](../reference/onshape/live-evidence/sheet_metal_bend_relief.png)

#### 3.10.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_bend_relief.htm

### 3.11 Sheet Metal Corner `PartStudio/sheet_metal_corner`

**UI 对应函数（FsDoc feature）**：`sheetMetalCorner`

#### 3.11.1 界面功能与操作

**可用位置**：Part Studio

Modify a corner on a sheet metal model by selecting an edge, vertex, or face of the existing corner.

1. While in a Part Studio with an existing sheet metal model, click Sheet Metal Corner feature tool icon.
2. Select an edge, vertex, or face of a corner on the sheet metal model in the graphics area.
3. Select the type of corner relief:
   - Square - Sized Flat view: Square- sized, flat view 3D view: Square- sized, 3D view
   - Rectangle - Scaled Flat view: Rectangle- scaled, flat view 3D view: Rectangle-scaled, 3D view
   - Round - Sized Flat view: Round-sized, flat view 3D view: Round-sized, 3D view
   - Round - Scaled Flat view: Round-scaled, flat view 3D view: Round-scaled, 3D view
   - Closed Flat view: Closed, flat view 3D view: Closed, 3D view
   - Simple Flat view: Simple, flat view 3D view: Simple, 3D view
4. Specify:
   - Corner relief scale (for scaled corners) to scale the space: a value between 1.00 and 2.00.
   - Corner relief width (for sized corners) to size the space.
5. Click Accept checkmark icon to accept the feature.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_corner.htm`。

#### 3.11.2 参数说明

**函数接口**

> `sheetMetalCorner` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `corner` | `EdgeRef / VertexRef / FaceRef` | 见规范 `sheetMetalCorner` |
| `reliefType` | `"squareSized" / "rectangleScaled" / "roundSized" / "roundScaled" / "closed" / "simple"` | 见规范 `sheetMetalCorner` |
| `width` | `NumericInput` | 见规范 `sheetMetalCorner` |
| `scale` | `NumericInput` | 见规范 `sheetMetalCorner` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalCorner`（归一化字段）。

#### 3.11.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_corner.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `corner` | 角点 | panel |
| `cornerStyle` | 拐角止裂槽类型 正方形 - 使用大小 / 正方形 - 使用大小 / 正方形 - 使用大小 | text |
| `squareReliefWidth` | 拐角止裂槽宽度 / 0.005 m | text |

#### 3.11.4 截图

![Sheet Metal Corner](../reference/onshape/live-evidence/sheet_metal_corner.png)

#### 3.11.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_corner.htm

### 3.12 Sheet Metal Corner Break `PartStudio/sheet_metal_corner_break`

**UI 对应函数（FsDoc feature）**：`sheetMetalCornerBreak`

#### 3.12.1 界面功能与操作

**可用位置**：Part Studio

Break the corner on existing sheet metal parts by applying a fillet or chamfer. Select a corner edge or vertex and specify corner break type and distance. It is recommended to use this feature after all flanges and joints of the Sheet metal model are finalized.

1. While in a Part Studio with an existing sheet metal model, click Corner break.
2. Select Fillet for the corner break type.
3. Select a corner edge or vertex on the sheet metal model in the graphics area. A corner edge or vertex can also be selected in the flat view section of the Sheet metal model and flat view.
4. Select the measurement type, either:
   - Radius - Specify the radial measurement of the fillet.
   - Width - Specify the distance between the two ends of the fillet (a constant width).
5. Select a Control type: When entering a radius value you can also use the drag manipulator, as indicated in the image below by an arrow, to visualize the fillet and approach an estimated value: Onshape remembers the selection for Measurement type and value and opens the dialog with the last selected option in subsequent operations.
   - Distance - Fillet has a circular edge with the radius value entered. Onshape remembers this value when creating new fillets.
   - Conic - Fillet has a conical edge with the radius value you enter and optionally a Rho value to define the style of the fillet: Rho values: 0.25 (left; elliptical curve); 0.5 (middle; parabolic curve); 0.999 (right; hyperbolic curve - zoom…
   - Curvature - Fillet matches the curvature of the surrounding edges with a radius value you enter and optionally a Magnitude value between 0 and.999 to adjust the tangency. Turn Zebra stripes on (from the Show analysis tools menu) to see the…
6. Check Asymmetric and enter a Second radius to have a different fillet edge radius value on one end of the filleted edge. Click the Flip asymmetric arrow to use the other end of the fillet as the second (asymmetrical) fillet edge.
7. By default, Allow edge overflow is disabled. Check to allow the tangent edges to be 'deleted' from the fillet surface, if necessary. The edges that are generated by default strictly constrain the direction of the fillet along the fillet edges. When Allow edge overflow is enabled, the fillet can modify edges on the face created by the fillet to make a smooth, continuous surface. When the option is…
8. Click the checkmark ( Accept checkmark icon ) to accept the new Corner break feature.

> **注意**
> - Onshape remembers the selection for Measurement type and value and opens the dialog with the last selected option in subsequent operations.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_corner_break.htm`；同一页面还包含：Steps for creating corner break chamfers。

#### 3.12.2 参数说明

**函数接口**

> `sheetMetalCornerBreak` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `corner` | `EdgeRef / VertexRef` | 见规范 `sheetMetalCornerBreak` |
| `size` | `NumericInput` | 见规范 `sheetMetalCornerBreak` |
| `type` | `string` | 见规范 `sheetMetalCornerBreak` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalCornerBreak`（归一化字段）。

#### 3.12.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_corner_break.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `blendType` | 圆角 倒角 | panel |
| `entities` | 要圆角或倒角的图元 | panel |
| `blendControlType` | 测量 半径 / 半径 / 半径 | text |
| `crossSection` | 控制 距离 / 距离 / 距离 | text |
| `radius` | 半径 / 0.005 m | text |
| `isAsymmetric` | 不对称 | checkbox |
| `allowEdgeOverflow` | 允许边溢出 | checkbox |

#### 3.12.4 截图

![Sheet Metal Corner Break](../reference/onshape/live-evidence/sheet_metal_corner_break.png)

#### 3.12.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_corner_break.htm

### 3.13 Sheet Metal Flange `PartStudio/sheet_metal_flange`

**UI 对应函数（FsDoc feature）**：`sheetMetalFlange`

#### 3.13.1 界面功能与操作

**可用位置**：Part Studio

Create a wall for each edge selected for a sheet metal model, connected by a bend.

1. While in a Part Studio, click Sheet Metal Flange feature tool icon.
2. Select the edges or side faces along which to create flanges.
3. Specify the details of the flange:
4. Flange alignment:
   - Inner - Align the inner wall of the flange wall with the inner edge of the side lip.
   - Outer - Align the outer wall of the flange wall with the outer edge of the side lip.
   - Middle - Align the mid-plane of the flange wall with a theoretical line halfway between the inner and outer edge of the lip.
   - Hold line - Align the bend of a flange at the selected edge or face.
5. End type - Select one of the following End types: Up to entity - Extend the flange up to a selected entity. Up to entity with offset - Extend the flange up to a selected entity and specify the addition of an offset.
   - Blind - Specify a flange distance, measured from the intersection point of the outer edges of the base and the flange to the tip of the flange. Distance - Specify a distance value.
   - Up to entity - Select an entity; for example, an edge, face, or plane.
   - Up to entity - Select an entity; for example, an edge, face, or plane.
   - Offset value - Enter an offset value from the selected Up to entity.
6. Select an angle control type to specify how to orient the angle of the flange bend: Angle from direction - Align the flange directionally from the selected geometry.
   - Bend angle - Enter a specific angle value, measured from the edge from which to extend the flange.
   - Align to geometry - Align the flange parallel to the selected geometry. Parallel to - Select an edge, face, or plane for the flange's parallel alignment.
   - Direction - Select an edge, face, or plane for the flange's directional alignment.
   - Angle - Enter the flange angle from 1 to 359 degrees from the selected Direction edge, face, or plane.
   - Choose a direction using the Opposite side arrow (toggle the direction).
7. Check Partial flange to specify a flange offset along the flange edge:
   - Select Overall parameters:
8. Automatic miter - Check to automatically trim or extend the intersecting flanges for a miter. Uncheck to specify a custom miter angle.
   - Miter angle - Enter a custom miter angle value.
9. Use model bend radius - Check to use the inside bend radius specified for the sheet metal model, or leave unchecked to enter a custom Bend radius.
   - Bend radius - Enter a custom bend radius value
10. Partial flange - Uncheck if the flange extends the full length of the Edges or side faces to flange. Check to specify a partial flange.
   - Overall parameters - Specify if the flange is: Per edge - Per individual edge. Per chain - Per group of edges.
   - Choose a direction using the Flip sides arrow (toggle the direction).
   - Hold adjacent edges - Keep checked to extend the flange edge the full edge length, or deselect to limit the flange edge to the length of the partial flange.
   - End Conditions - Set the partial flange end conditions: Bound type - Select one of the following: Blind - Specify a flange distance, measured from the intersection point of the outer edges of the base and the flange to the tip of the flang…
11. Click Accept checkmark icon to accept the feature; the Flange in the Feature list.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_flange.htm`。

#### 3.13.2 参数说明

**函数接口**

> `sheetMetalFlange` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edges` | `Array<EdgeRef / FaceRef>` | 见规范 `sheetMetalFlange` |
| `alignment` | `"inner" / "outer" / "middle"` | 见规范 `sheetMetalFlange` |
| `endType` | `"blind" / "upToEntity" / "upToEntityWithOffset"` | 见规范 `sheetMetalFlange` |
| `distance` | `NumericInput` | 见规范 `sheetMetalFlange` |
| `endRef` | `BodyRef / MateConnectorRef` | 见规范 `sheetMetalFlange` |
| `endOffset` | `NumericInput` | 见规范 `sheetMetalFlange` |
| `angleControl` | `{ kind: "bendAngle"` | 见规范 `sheetMetalFlange` |
| `automaticMiter` | `boolean` | 见规范 `sheetMetalFlange` |
| `miterAngle` | `NumericInput` | 见规范 `sheetMetalFlange` |
| `useModelBendRadius` | `boolean` | 见规范 `sheetMetalFlange` |
| `bendRadius` | `NumericInput` | 见规范 `sheetMetalFlange` |
| `partial` | `{ offset: NumericInput` | 见规范 `sheetMetalFlange` |
| `secondBound` | `{ endType: sheetMetalFlange["endType"]` | 见规范 `sheetMetalFlange` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalFlange`（归一化字段）。

#### 3.13.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_flange.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `edges` | 要添加法兰的边或侧面 | panel |
| `flangeAlignment` | 法兰对齐 内部 / 内部 / 内部 | text |
| `limitType` | 终止类型 给定深度 / 给定深度 / 给定深度 | text |
| `distance` | 距离 / 0.025 m | text |
| `angleControlType` | 折弯角度 / 折弯角度 / 折弯角度 | text |
| `oppositeDirection` | — | panel |
| `bendAngle` | 折弯角度 / 90 deg | text |
| `autoMiter` | 自动斜接 | checkbox |
| `useDefaultRadius` | 使用模型折弯半径 | checkbox |
| `isPartialFlange` | 部分法兰 | checkbox |

#### 3.13.4 截图

![Sheet Metal Flange](../reference/onshape/live-evidence/sheet_metal_flange.png)

#### 3.13.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_flange.htm

### 3.14 Sheet Metal Form `PartStudio/sheet_metal_form`

**UI 对应函数（FsDoc feature）**：`sheetMetalFormed`

#### 3.14.1 界面功能与操作

**可用位置**：Part Studio

Create form features on existing sheet metal models. Forms can be selected from the current document, other documents, or a predefined library of sheet metal forms.

1. From the Part Studio where the sheet metal model is located, click the Form icon on the Feature toolbar.
2. Click the Select Part Studio field to open the Select Part Studio dialog:
   - Select from the Current document, Other documents, or Libraries (where the Onshape sheet metal forms library or user and enterprise/company form libraries can be selected).
   - Select the Library, Type (the document in which the form is created), and Form (the Part Studio in which the form is created). You can also use the search bar as needed. If there is only 1 form in 1 Part Studio in the document, the Type fi…
   - If additional configuration variables are available for your form, enter their values as required. For the Bridge lance example here, the Length, Width, Height, and Angle variables are available for the form.
   - Click Done to add the form.
3. Select the form Location(s) by selecting sketch vertices, points, or explicit mate connectors. You can also click the Mate connector icon ( Mate Connector feature icon ) and hover over the model to select implicit mate connectors.
4. Optionally, click the opposite direction arrow to reverse the form in the opposite direction on the target face.
5. If not already selected, select the Target face(s) of the sheet metal on which to place the form.
6. Click the checkmark ( Accept checkmark icon ) to accept the new Form feature.

> **注意**
> - If there is only 1 form in 1 Part Studio in the document, the Type field is not displayed.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_form.htm`。

#### 3.14.2 参数说明

**函数接口**

> `sheetMetalFormed` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `face` | `FaceRef` | 见规范 `sheetMetalFormed` |
| `form` | `{ documentId: string` | 见规范 `sheetMetalFormed` |
| `position` | `PointRef` | 见规范 `sheetMetalFormed` |
| `rotation` | `NumericInput` | 见规范 `sheetMetalFormed` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalFormed`（归一化字段）。

#### 3.14.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_form.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `formPartStudio` | 成形 Part Studio 选择 Part Studio… | panel |
| `locations` | 位置 | panel |
| `flipDirection` | — | panel |
| `targetFaces` | 目标面 | panel |

#### 3.14.4 截图

![Sheet Metal Form](../reference/onshape/live-evidence/sheet_metal_form.png)

#### 3.14.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_form.htm

### 3.15 Sheet Metal Hem `PartStudio/sheet_metal_hem`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`HemTarget`

#### 3.15.1 界面功能与操作

**可用位置**：Part Studio

Create one or more hems on existing sheet metal parts.

1. While in a Part Studio, click Sheet Metal Hem feature tool icon.
2. Select the edges or side faces along which to create hems.
3. Choose a direction using the Flip arrow. (Toggle the direction with this arrow.)
4. Specify the Hem type: Tear drop Make the hem a tear drop shape; the length extends from the very back of the curved edge to the front edge of the hem. Specifications: Inner radius - The measurement of the inner radius of the hem bend. Minimal gap - When checked, this field uses the value specified as the Minimal gap value specified in the Sheet metal model feature. (The value representing the dis…
5. Click Accept checkmark icon to accept the feature; the Hem is listed in the Feature list.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_hem.htm`。

#### 3.15.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `HemTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edges` | `Array<EdgeRef / FaceRef>` | 见规范 `HemTarget` |
| `flip` | `boolean` | 见规范 `HemTarget` |
| `type` | `"straight" / "rolled" / "teardrop"` | 见规范 `HemTarget` |
| `flattened` | `boolean` | 见规范 `HemTarget` |
| `innerRadius` | `NumericInput` | 见规范 `HemTarget` |
| `totalLength` | `NumericInput` | 见规范 `HemTarget` |
| `rollAngle` | `NumericInput` | 见规范 `HemTarget` |
| `useMinimalGap` | `boolean` | 见规范 `HemTarget` |
| `gap` | `NumericInput` | 见规范 `HemTarget` |
| `alignment` | `"outer" / "inPlace"` | 见规范 `HemTarget` |
| `cornerType` | `"simple" / "closed"` | 见规范 `HemTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `HemTarget`。

#### 3.15.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_hem.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `edges` | 要卷边的边或侧面 | panel |
| `hemType` | 直线 / 直线 / 直线 | text |
| `oppositeDirection` | — | panel |
| `useMinimalGapForStraight` | 压平 | checkbox |
| `length` | 总长度 / 0.013 m | text |
| `hemAlignment` | 卷边对齐 外部 / 外部 / 外部 | text |
| `hemCornerType` | 拐角类型 简单 / 简单 / 简单 | text |

#### 3.15.4 截图

![Sheet Metal Hem](../reference/onshape/live-evidence/sheet_metal_hem.png)

#### 3.15.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_hem.htm

### 3.16 Sheet Metal Jog `PartStudio/sheet_metal_jog`

**UI 对应函数（FsDoc feature）**：`sheetMetalJog`

#### 3.16.1 界面功能与操作

**可用位置**：Part Studio

Offset a sheet metal model at a reference line with two bends in opposite directions with additional jog controls to define its offset, angle, alignment, and orientation. The result forms an S- or Z-shaped curve in the sheet metal.

1. While in a Part Studio, click the Sheet metal jog icon on the Feature toolbar.
2. Select the Bend line in the Graphics area where the jog should occur.
3. Select the Sheet metal face to bend. Only one face can be jogged per feature.
4. Click the Hold opposite side arrow to jog the opposite side of the sheet metal face. Default side (left), Hold opposite side (right)
5. Select the Bend alignment:
   - Bend line - Align the bend line to the middle of the jog in the sheet metal flat pattern.
   - Hold line - Align the bend line to the start of the jog in the sheet metal flat pattern.
   - Hold other line - Align the bend line to the end of the jog in the sheet metal flat pattern.
   - Inner - Align the inside of the bent wall with the bend line.
   - Outer - Align the outside of the bent wall with the bend line.
   - Middle - Align the mid-plane of the bent wall with the bend line. Bend alignment examples with Bend line highlighted orange: Bend line (top left), Hold line (top middle), Hold other line (top right), Inner (bottom left), Outer (bottom midd…
6. Select a Angle control type: Align to geometry - Align the bend parallel to the selected geometry. Align from direction - Align the bend directionally from the selected geometry. Use the Opposite direction angle arrow to flip the angle's direction.
   - Bend angle - Align the bend parallel to the Bend line. Bend angle - Enter a Bend angle from 1 to 359 degrees from the Bend line. Optionally, click the Opposite angle to flip the Bend angle. Bend angle: 90 degrees; default angle (left), Opp…
   - Parallel to - Select an edge, face, or plane for the bend's parallel alignment.
   - Direction - Select an edge, face, or plane for the bend's directional alignment.
   - Angle - Enter the bend angle from 1 to 180 degrees from the selected Direction edge, face, or plane. Left: bend line (orange) aligned to geometry (parallel to the yellow polygon edge); Right: Bend line (orange) angled from direction (yello…
7. Keep Use model bend radius checked to use the inside bend radius specified for the sheet metal model, or leave unchecked to enter a custom Bend radius value. Left: Use model bend radius checked (0.23 cm); Right: Use model bend radius unchecked (Bend radius: 2.5 cm)
8. Keep Use model K factor checked to use the Sheet metal model Feature's K factor value, or leave unchecked to enter a custom K Factor value.
9. Select a Bounding type:
   - Blind - Offset the jog to a specified distance in the Jog offset field.
   - Up to entity - Offset the jog to a specified entity. Check Offset distance and enter an additional distance to offset beyond the selected entity. The bottom of the sheet metal jog is bounded up to the opposing sheet metal's top face (in ye…
   - Thickness - Enter a Thickness factor to offset the jog by a factor of the Sheet metal model's Thickness parameter. For example, if the Sheet metal model's Thickness is 0.5 cm, a Thickness factor of 4 offsets the jog by 2 cm.
10. Select the Jog offset anchor to define how the height of the jog is measured relative to the sheet metal face:
   - Inside - Defines the distance from the top sheet metal face to the inner parallel surface of the jog (shortest distance).
   - Nominal - Defines the distance from the bottom of the sheet metal face to the outer surface of the jog. This accounts for the overall height of the profile and is also called the Overall dimension.
   - Outside - Defines the distance from the top sheet metal face to the outer parallel surface of the jog.
11. With Preserve material checked (default), no additional sheet metal material is added as a result of the jog. Uncheck to add material to the sheet metal to compensate for the jog. This maintains the sheet metal's original length before the jog was applied. Left: Preserve material checked; Right: Preserve material unchecked
12. Click the checkmark ( Accept checkmark icon ) to accept the Jog feature.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_jog.htm`。

#### 3.16.2 参数说明

**函数接口**

> `sheetMetalJog` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `bendLine` | `EdgeRef / SketchRef` | 见规范 `sheetMetalJog` |
| `face` | `FaceRef` | 见规范 `sheetMetalJog` |
| `holdOppositeSide` | `boolean` | 见规范 `sheetMetalJog` |
| `offset` | `NumericInput` | 见规范 `sheetMetalJog` |
| `angle` | `NumericInput` | 见规范 `sheetMetalJog` |
| `alignment` | `string` | 见规范 `sheetMetalJog` |
| `orientation` | `string` | 见规范 `sheetMetalJog` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalJog`（归一化字段）。

#### 3.16.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_jog.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `bendReference` | 折弯线 | panel |
| `holdOtherSide` | — | panel |
| `face` | 要折弯的钣金面 | panel |
| `bendAlignment` | 折弯对齐 折弯线 / 折弯线 / 折弯线 | text |
| `angleControlType` | 折弯角度 / 折弯角度 / 折弯角度 | text |
| `oppositeAngle` | — | panel |
| `bendAngle` | 折弯角度 / 90 deg | text |
| `useDefaultRadius` | 使用模型折弯半径 | checkbox |
| `useDefaultKFactor` | 使用模型 K 系数 | checkbox |
| `offsetType` | 边界类型 给定深度 / 给定深度 / 给定深度 | text |
| `bendOffset` | 折弯偏移 / 0.005 m | text |
| `bendOffsetAnchor` | 折弯偏移锚点 内部 / 内部 / 内部 | text |
| `preserveMaterial` | 保留材料 | checkbox |

#### 3.16.4 截图

![Sheet Metal Jog](../reference/onshape/live-evidence/sheet_metal_jog.png)

#### 3.16.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_jog.htm

### 3.17 Sheet Metal Modify Joint `PartStudio/sheet_metal_joint`

**UI 对应函数（FsDoc feature）**：`sheetMetalJoint`

#### 3.17.1 界面功能与操作

**可用位置**：Part Studio

Editing an existing sheet metal model’s bends, rips, and joints using the Sheet metal table creates a Modify joint feature in the Feature list. Edit this feature as you would any other; right-click the feature entry to access the context menu.

1. Right-click the Modify joint feature in the Feature list, and select Edit, or double-click the Modify joint feature. The Modify joint feature dialog opens:
2. Confirm the joint edge you want to modify (the Entity ) or select a different one.
3. Select one of the following joint types: Tangent - Creates a tangent edge between the two selected faces/edges if one or more of those edges/faces are circular.
   - Bend - Creates a curve between the faces/edges with a bend centerline and a radius. Keep the model properties default for the radius, or uncheck that box and specify a new bend radius.
   - Rip - Create an association between the faces/edges where two sheet metal edges meet. When Rip is selected, select one of the following Rip edge types: Edge joint - Extends both edges to meet at their inner edges, The minimal gap from the…
4. Use model K Factor - Use the model K Factor for the bend calculation. When unchecked, you can select the following options to customize this calculation:
   - Bend calculation - Select from either K Factor, Bend allowance, or Bend deduction.
   - K Factor/Bend allowance/Bend deduction - Enter a custom value for the bend calculation. If K Factor is selected, enter a value between -1000 to 1.00.
5. Click Accept checkmark icon to accept changes.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_joint.htm` · “In the Features list”一节。

#### 3.17.2 参数说明

**函数接口**

> `sheetMetalJoint` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `joint` | `EdgeRef` | 见规范 `sheetMetalJoint` |
| `type` | `string` | 见规范 `sheetMetalJoint` |
| `gap` | `NumericInput` | 见规范 `sheetMetalJoint` |
| `overlap` | `NumericInput` | 见规范 `sheetMetalJoint` |
| `useModelKFactor` | `boolean` | 见规范 `sheetMetalJoint` |
| `bendCalculation` | `"kFactor" / "bendAllowance" / "bendDeduction"` | 见规范 `sheetMetalJoint` |
| `kFactor` | `NumericInput` | 见规范 `sheetMetalJoint` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalJoint`（归一化字段）。

#### 3.17.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 3.17.4 截图

未采集截图：Modify Joint 只能在钣金表格的接头行右键菜单进入；本次测试模型未能生成有效折弯行。

#### 3.17.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_joint.htm

### 3.18 Sheet Metal Loft `PartStudio/sheet_metal_loft`

**UI 对应函数（FsDoc feature）**：`sheetMetalLoft`

#### 3.18.1 界面功能与操作

**可用位置**：Part Studio

Create a sheet metal part that transitions between two profiles.

1. While in a Part Studio, click the Sheet metal loft button ( Sheet Metal Loft feature tool icon ).
2. Select New to create a new sheet metal part, or select Add to add the loft to an existing one.
3. With focus in the Profile 1 field, select the starting profile (region, face, edge, or point).
4. With focus in the Profile 2 field, select the ending profile. Onshape creates a sheet metal model between the two profiles.
5. Click the Connections checkbox for more control on the twist of the resulting model. Onshape estimates the proximity within the existing vertices/edges if no matches are specified.
   - Select a vertex or edge from the loft and drag the manipulator(s) to adjust the connection.
   - To divide the model into separate parts at the connection, select Rip.
6. Use the Chordal tolerance field to set the maximum distance the tessellated geometry can vary from the underlying surface.
7. When creating new sheet metal models, you can also expand the following sections to further refine the model: Material (options in this section are identical to those provided in the Sheet metal model feature): Default bend K Factor - The fraction of material thickness on which the neutral axis lies on a bend. (Default is 0.45.) Rolled K Factor - The fraction of material thickness on which the ne…
   - General: Thickness - Thickness of the sheet metal. Click the arrow to reverse the direction. Bend radius - Inside radius of the bends created. Flip direction up - Select to reverse the orientation of the sheet metal model and flat view. Th…
   - Bend calculation - Determines how the bends are calculated. Options are: K Factor (default) - Uses the ratio of the neutral axis to the material thickness. Bend allowance - Uses the length of the neutral line arc between the tangent points…
   - Minimal gap - The smallest gap between the sheet metal edges defining a rip.
   - Corner relief type - Square - Sized Flat view: Square- sized, flat view 3D view: Square- sized, 3D view Rectangle - Scaled Flat view: Rectangle- scaled, flat view 3D view: Rectangle- scaled, 3D view Round - Sized Flat view: Round- sized, f…
   - Rectangle - Scaled
   - Obround - Scaled
   - Tear
   - A value of 1 results in an obround bend relief perfectly touching the bend and a rectangular bend relief matches the depth of the obround.
   - Any value past 1 adds depth via the formula: (depth scale -1) * bendRadius
8. When adding to an existing sheet metal model, click the Merge scope field, then select the part to add to. The merge scope can only accept bodies of a single active sheet metal model.

> **注意**
> - The Bend calculation selected here is used as a column in the sheet metal table. Each bend may be customized and directly edited from the table. See Sheet metal table and flat view for more information.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_loft.htm`。

#### 3.18.2 参数说明

**函数接口**

> `sheetMetalLoft` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `profiles` | `SketchRegionRef[]` | 见规范 `sheetMetalLoft` |
| `thickness` | `NumericInput` | 见规范 `sheetMetalLoft` |
| `bendRadius` | `NumericInput` | 见规范 `sheetMetalLoft` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalLoft`（归一化字段）。

#### 3.18.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_loft.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `surfaceOperationType` | 新建 加入 | panel |
| `profile1` | Profile 1 | panel |
| `profile2` | Profile 2 | panel |
| `matchConnections` | 连接 | checkbox |
| `chordalTolerance` | 弦公差 / 0.001 m | text |
| `thickness` | 厚度 / 0.002 m | text |
| `oppositeDirection` | — | panel |
| `radius` | 折弯半径 / 0.002 m | text |
| `flipDirectionUp` | 向上反转方向 | checkbox |

#### 3.18.4 截图

![Sheet Metal Loft](../reference/onshape/live-evidence/sheet_metal_loft.png)

#### 3.18.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_loft.htm

### 3.19 Sheet Metal Make Joint `PartStudio/sheet_metal_make_joint`

**UI 对应函数（FsDoc feature）**：`sheetMetalMakeJoint`

#### 3.19.1 界面功能与操作

**可用位置**：Part Studio

Join or extend existing sheet metal walls into a bend or rip (that is displayed in the Bend/Rip table), creating associativity between the two edges. You have the ability to configure and further define the style of the bend or rip once it is created. To modify an existing joint, use Modify joint.

1. While in a Part Studio, click Sheet metal make joint feature icon.
2. Select the edges or side faces of intersection walls. This field requires two selections; two edges, two faces, or a face and an edge.
3. Select one of the following joint types:
   - Bend - Creates a curve between the faces/edges with a bend centerline and a radius. Keep the model properties default for the radius, or uncheck that box and specify a new bend radius.
   - Rip - Create an association between the faces/edges where two sheet metal edges meet. When Rip is selected, select one of the following Rip edge types: Edge joint - Extends both edges to meet at their inner edges, The minimal gap from the…
4. To convert the rip to a bend, open the Sheet metal table and flat view Sheet metal table and flat view icon:

> 操作说明提取自官方 Help `PartStudio/sheet_metal_make_joint.htm`。

#### 3.19.2 参数说明

**函数接口**

> `sheetMetalMakeJoint` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edges` | `EdgeRef[]` | 见规范 `sheetMetalMakeJoint` |
| `jointType` | `string` | 见规范 `sheetMetalMakeJoint` |
| `gap` | `NumericInput` | 见规范 `sheetMetalMakeJoint` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalMakeJoint`（归一化字段）。

#### 3.19.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_make_joint.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `entities` | 要连接的边或侧面 | panel |
| `joint` | 接缝 / 接缝 / 接缝 | text |
| `jointType` | 边接头 / 边接头 / 边接头 | text |

#### 3.19.4 截图

![Sheet Metal Make Joint](../reference/onshape/live-evidence/sheet_metal_make_joint.png)

#### 3.19.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_make_joint.htm

### 3.20 Sheet Metal Model `PartStudio/sheet_metal_model`

**UI 对应函数（FsDoc feature）**：`sheetMetalStart`
**内部/低层函数（FsDoc op）**：`sheetMetalModelParameters`

#### 3.20.1 界面功能与操作

**可用位置**：Part Studio

Create sheet metal parts by converting existing parts, extruding sketch curves (including arcs and splines to create rolled sheet metal), or thickening faces or sketches.

1. While in a Part Studio, click Sheet Metal Model feature tool icon.
2. Select the type of sheet metal operation: Convert
3. Select the parts to enclose.
4. Select the faces to exclude from the operation.
5. Select the edges to define bends; edges not selected are made into rips. Arcs or splines not selected in the "Edges or cylinders to bend" field become tangent joints, not bends. See the example below.
6. Specify applicable options:
   - Clearance from input - The relative offset between the sheet metal and the part selected to be enclosed by the sheet metal
   - Include bends - Check this to include the bend within the clearance value
   - Keep input parts - Keep the selected parts (enclosed by the sheet metal) or not
   - Thickness - The thickness of the sheet metal
   - Bend radius - The inside radius of the bends created
   - Flip direction up - Reverses the orientation of the sheet metal model and flat view. This is useful when defining whether bends are up or down, relative to the model.
   - Bend calculation - Determines how the bends are calculated. Options are: K Factor (default) - Uses the ratio of the neutral axis to the material thickness. Bend allowance - Uses the length of the neutral line arc between the tangent points…
   - Default bend K Factor - The fraction of material thickness on which the neutral axis lies on a bend. (Default is 0.45.)
   - Rolled K Factor - The fraction of material thickness on which the neutral axis lies on a section of rolled wall. (Default is 0.5.)
   - Minimal gap - The smallest gap between the sheet metal edges defining a rip
   - Corner relief type - Square - Sized Flat view: Square- sized, flat view 3D view: Square- sized, 3D view Rectangle - Scaled Flat view: Rectangle- scaled, flat view 3D view: Rectangle- scaled, 3D view Round - Sized Flat view: Round- sized, f…
   - Corner relief scale - The scale of the corner opening (for Scaled openings), a value between 1.00 and 2.00.
7. Click Accept checkmark icon to accept the feature; the Sheet metal model is listed in the Feature list.
8. Apply any other specific sheet metal features now.
9. Click Finish sheet metal model Sheet Metal Model feature tool icon if you want to continue to add non-sheet metal features to your part.
   - Click Accept checkmark icon to close the Sheet metal feature; the Finish sheet metal model feature is listed in the Feature list.

> **注意**
> - The Bend calculation selected here is used as a column in the sheet metal table. Each bend may be customized and directly edited from the table. See Sheet metal table and flat view for more information.
> - You are able to create sheet metal from conical parts that revolve around a single axis.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_model.htm`；同一页面还包含：Steps to use Sheet metal model: Extrude、Steps to use Sheet metal model: Thicken。

#### 3.20.2 参数说明

**函数接口**

> `sheetMetalStart` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `mode` | `"convert" / "extrude" / "thicken"` | 见规范 `sheetMetalStart` |
| `entities` | `BodyRef[] / SketchRegionRef[] / FaceRef[]` | 见规范 `sheetMetalStart` |
| `excludeFaces` | `FaceRef[]` | 见规范 `sheetMetalStart` |
| `bendEdges` | `EdgeRef[]` | 见规范 `sheetMetalStart` |
| `includeBends` | `boolean` | 见规范 `sheetMetalStart` |
| `keepInputParts` | `boolean` | 见规范 `sheetMetalStart` |
| `thickness` | `NumericInput` | 见规范 `sheetMetalStart` |
| `thicknessDirection` | `"forward" / "backward"` | 见规范 `sheetMetalStart` |
| `bendRadius` | `NumericInput` | 见规范 `sheetMetalStart` |
| `flipDirection` | `boolean` | 见规范 `sheetMetalStart` |
| `endBound` | `"blind" / "upToNext" / "upToFace" / "upToPart" / "upToVertex"` | 见规范 `sheetMetalStart` |
| `symmetric` | `boolean` | 见规范 `sheetMetalStart` |
| `material` | `string` | 见规范 `sheetMetalStart` |
| `relief` | `{
    type?: string` | 见规范 `sheetMetalStart` |
| `depthScale` | `NumericInput` | 见规范 `sheetMetalStart` |
| `widthScale` | `NumericInput` | 见规范 `sheetMetalStart` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalStart`（归一化字段）。

#### 3.20.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheetMetalModel.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `process` | 转换 拉伸 加厚 | panel |
| `partToConvert` | 要转换的零件和曲面 | panel |
| `facesToExclude` | 要排除的面 | panel |
| `bends` | 要折弯的边或圆柱体 | panel |
| `clearance` | 自输入的间隙 / 0 m | text |
| `bendsIncluded` | 包含折弯 | checkbox |
| `keepInputParts` | 保留输入零件 | checkbox |
| `thickness` | 厚度 / 0.002 m | text |
| `oppositeDirection` | — | panel |
| `radius` | 折弯半径 / 0.002 m | text |
| `flipDirectionUp` | 向上反转方向 | checkbox |

#### 3.20.4 截图

![Sheet Metal Model](./images/sheetMetalModel.png)

#### 3.20.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_model.htm

### 3.21 Sheet Metal Tab `PartStudio/sheet_metal_tab`

**UI 对应函数（FsDoc feature）**：`sheetMetalTab`

#### 3.21.1 界面功能与操作

**可用位置**：Part Studio

Add a tab to a sheet metal flange, remove interfering material if appropriate, or bridge two flanges from the same sheet metal model. Sheet metal tabs are reflected in the model and in the flat pattern.

1. While in a Part Studio, with a sheet metal model active, click Sheet metal tab feature icon.
2. Select a sketch representing the tab parallel to the flange on which you wish to place the tab. Note that you can use multiple sketches.
3. In the Flange to merge field, select the flange on which you wish to place the tab. Note that you can select any number of flanges that are parallel to the sketch.
4. Click Accept checkmark icon to accept the tab feature.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_tab.htm`。

#### 3.21.2 参数说明

**函数接口**

> `sheetMetalTab` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `edge` | `EdgeRef` | 见规范 `sheetMetalTab` |
| `length` | `NumericInput` | 见规范 `sheetMetalTab` |
| `width` | `NumericInput` | 见规范 `sheetMetalTab` |
| `angle` | `NumericInput` | 见规范 `sheetMetalTab` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalTab`（归一化字段）。

#### 3.21.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_tab.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `tabFaces` | 薄片轮廓 | panel |
| `booleanUnionScope` | 要合并的法兰 | panel |
| `booleanOffset` | 差集偏移 / 0 m | text |
| `booleanSubtractScope` | 差集范围 | panel |

#### 3.21.4 截图

![Sheet Metal Tab](../reference/onshape/live-evidence/sheet_metal_tab.png)

#### 3.21.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_tab.htm

### 3.22 Sheet Metal Table and Flat View `PartStudio/sheet_metal_table`

**UI 对应函数（FsDoc feature）**：`sheetMetalUnfold`

#### 3.22.1 界面功能与操作

**可用位置**：Part Studio

Edit an existing sheet metal model’s bends, rips, and joints. View the sheet metal flat pattern.

1. With an existing sheet metal model in a Part Studio, click Sheet metal table and flat view tool icon (midway along the right side of the window) For example: You can use the caret (next to the table title) to expand or collapse either table to make things easier to view
2. Select the sheet metal model to edit from the dropdown at the top of the panel.
3. Click to select rows of the table; click again to deselect. Selecting a rip or bend in the graphics area also selects (and scrolls to) the corresponding row in the table.
   - Notice the cross-highlighting: what you select in the table is highlighted in the flat panel and in the model and vice versa.
   - You can multi-select rows (click to select, click again to deselect).
4. Right-click to access the Sheet metal context menu and commands: Move up/down in the table, Convert to rip/bend.
5. To change a rip joint type, use the dropdown menu on the far right of the table row. Note that only 90° joints are able to be styled as Butt joints; non-90° joints must be Edge joints.
6. To directly edit the K Factor/Bend allowance/Bend deduction of a flat pattern bend, double-click in the column's cell and enter a custom value. Values outside an appropriate range highlight the cell red to indicate they are in error, and provide a tooltip to suggest a valid value range.
7. Double-click a radii value to enter a new one.

> 操作说明提取自官方 Help `PartStudio/sheet_metal_table.htm` · “Editing sheet metal in the table”一节。

#### 3.22.2 参数说明

**函数接口**

> `sheetMetalUnfold` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `body` | `BodyRef` | 见规范 `sheetMetalUnfold` |
| `view` | `"folded" / "flat" / "table"` | 见规范 `sheetMetalUnfold` |
| `edit` | `Array<{ bendOrRip: string` | 见规范 `sheetMetalUnfold` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `sheetMetalUnfold`（归一化字段）。

#### 3.22.3 UI 设置

> 来自 live UI 采集（`live-evidence/sheet_metal_table.json`）。

| 表列/字段 |
|---|
| # |
| 名称 |
| 半径(m) |
| 角度(deg) |
| 折弯方向 |
| K 系数 |
| 名称 |
| 类型 |
| 样式 |
| 接缝 |

行：接头 A、接头 B、接头 C、接头 D、接头 E、接头 F、接头 G、接头 H、接头 J、接头 K
> 折弯表为空（当前无有效折弯）；其他接头表含 10 条接缝。

#### 3.22.4 截图

![Sheet Metal Table and Flat View](../reference/onshape/live-evidence/sheet_metal_table.png)

#### 3.22.5 来源

https://cad.onshape.com/help/Content/PartStudio/sheet_metal_table.htm

## 4. 引用

### 4.1 Mate Connector `PartStudio/mate_connector`

**UI 对应函数（FsDoc feature）**：`mateConnector`
**内部/低层函数（FsDoc op）**：`opMateConnector`

#### 4.1.1 界面功能与操作

**可用位置**：Part Studio, Assembly　　**快捷键**：`Ctrl+m`

Mate connectors are local coordinate system entities located on or between sketches, parts, curves, or surfaces in Part Studios and on or between entities in assemblies. They are used within a mate to locate and orient sketch, part, curve, or surface instances with respect to each other.

1. Click Mate Connector feature icon.
2. Choose between creating a mate connector on a sketch or part (entity) or between sketches/parts:
   - On entity - Create a mate connector on a part or sketch:
   - Between entities - Create a mate connector halfway between two entities on the part or sketch:
3. Select a point on the part or sketch for the mate connector. You can:
   - Roll over any face to activate the potential mate connectors and select a point.
   - Select another mate connector.
   - Click anywhere on a face to automatically place the mate connector at the centroid point. You are also able to select the Origin as an entity; select the Origin in the graphics area, or in the Instances list.
4. Specify options, if desired (as shown in options examples below).
5. Click Accept checkmark icon.

> **注意**
> - You are also able to select the Origin as an entity; select the Origin in the graphics area, or in the Instances list.

> 操作说明提取自官方 Help `PartStudio/mate_connector.htm`。

#### 4.1.2 参数说明

**函数接口**

```ts
mateConnector(
  context: Context,
  id: Id,
  definition: {
    originQuery: Query;
    entityInferenceType: EntityInferenceType;
    secondaryOriginQuery?: query;
    originType?: OriginCreationType;
    originAdditionalQuery: Query;
    flipPrimary?: boolean;
    secondaryAxisType?: MateConnectorAxisType;
    realign?: boolean;
    primaryAxisQuery: Query;
    secondaryAxisQuery: Query;
    transform?: boolean;
    translationX: ValueWithUnits;
    translationY: ValueWithUnits;
    translationZ: ValueWithUnits;
    rotationType?: RotationType;
    rotation?: ValueWithUnits;
    requireOwnerPart?: boolean;
    ownerPart: Query;
    attachmentOption?: AttachmentOption;
    attachTo: Query;
    specifyNormal?: boolean;
    nx: number;
    ny: number;
    nz: number;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `originQuery` | `Query` | 必填 | The entity on which to place the mate connector EXAMPLE qFarthestAlong(qCreatedBy(id + "extrude1", EntityType.VERTEX), vector(1, 1, 1)) |
| `entityInferenceType` | `EntityInferenceType` | 必填 | A method of producing the coordinate system EXAMPLE EntityInferenceType.POINT to place on a vertex, with the world coordinate system EXAMPLE EntityInferenceType.MID_POINT to place at the midpoint of an edge, with the Z a |
| `secondaryOriginQuery` | `query` | 可选 | Optional Additional entity to inference with, used in some inference types. |
| `originType` | `OriginCreationType` | 可选 | Optional EXAMPLE OriginCreationType.BETWEEN_ENTITIES to place mate connector origin on the midpoint between the speicified origin and the location of originAdditionalQuery . Default is OriginCreationType.ON_ENTITY . |
| `originAdditionalQuery` | `Query` | 条件：originType is OriginCreationType | Required if originType is OriginCreationType.BETWEEN_ENTITIES |
| `flipPrimary` | `boolean` | 可选 | Optional EXAMPLE true to flip the resulting Z axis |
| `secondaryAxisType` | `MateConnectorAxisType` | 可选 | Optional Changes which axis (perpendicular to Z) will point along the secondary direction. Default is MateConnectorAxisType.PLUS_X |
| `realign` | `boolean` | 可选 | Optional true to change direction of axes |
| `primaryAxisQuery` | `Query` | 条件：realign is true Entity with axis to define the resulting Z direction | Required if realign is true Entity with axis to define the resulting Z direction |
| `secondaryAxisQuery` | `Query` | 条件：realign is true Entity with axis to define the secondary axis (set by secondaryAxisType ) | Required if realign is true Entity with axis to define the secondary axis (set by secondaryAxisType ) |
| `transform` | `boolean` | 可选 | Optional Whether to change the origin position with translationX , translationY , and translationZ . The X/Y/Z directions of this translation are affected by primaryAxisQuery and secondaryAxisQuery and secondaryAxisType  |
| `translationX` | `ValueWithUnits` | 条件：transform is true Distance to move the resulting origin along resulting X direction | Required if transform is true Distance to move the resulting origin along resulting X direction. |
| `translationY` | `ValueWithUnits` | 条件：transform is true Distance to move the resulting origin along resulting Y direction | Required if transform is true Distance to move the resulting origin along resulting Y direction |
| `translationZ` | `ValueWithUnits` | 条件：transform is true Distance to move the resulting origin along resulting Z direction | Required if transform is true Distance to move the resulting origin along resulting Z direction |
| `rotationType` | `RotationType` | 可选 | Optional Axis to rotate around (does not change origin position) |
| `rotation` | `ValueWithUnits` | 可选 | Optional Angle to rotate |
| `requireOwnerPart` | `boolean` | 可选 | Optional Whether to error if owner part is not provided. Default is true . If false , the mate connector may be an independent body with no owner part. |
| `ownerPart` | `Query` | 条件：requireOwnerPart is not false The owner body of the mate connector: when the owner is brought into an assembly, owned mate connectors will be brought in and move rigidly with it | Required if requireOwnerPart is not false The owner body of the mate connector: when the owner is brought into an assembly, owned mate connectors will be brought in and move rigidly with it |
| `attachmentOption` | `AttachmentOption` | 可选 | Optional if not AttachmentOption.NONE the mate connector will be attached to either owner or a selected entity. Default is AttachmentOption.NONE |
| `attachTo` | `Query` | 条件：attachmentOption is AttachmentOption | Required if attachmentOption is AttachmentOption.TO_SELECTION Face or body to which the mate connector will be attached. The mate connector will follow transformations of this face or body. |
| `specifyNormal` | `boolean` | 可选 | Optional EXAMPLE true override the Z direction with the known vector (definition.nx, definition.ny, definition.nz) . Used internally when the mate connector is placed on a mesh. |
| `nx` | `number` | 条件：specifyNormal is true | Required if specifyNormal is true |
| `ny` | `number` | 条件：specifyNormal is true | Required if specifyNormal is true |
| `nz` | `number` | 条件：specifyNormal is true | Required if specifyNormal is true |

> 参数来自 `mateConnector`。

#### 4.1.3 UI 设置

> 来自 live UI 采集（`live-evidence/mate_connector.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `originType` | 在图元上 / 在图元上 / 在图元上 | text |
| `originQuery` | 原点图元 | panel |
| `realign` | 重新对齐 | checkbox |
| `transform` | 移动 | checkbox |
| `requireOwnerPart` | 所有者图元 | checkbox |
| `ownerPart` | 选择所有者图元 | panel |
| `attachmentOption` | 附件 无 / 无 / 无 | text |
| `flipPrimary` | — | panel |
| `secondaryAxisType` | — | panel |

#### 4.1.4 截图

![Mate Connector](../reference/onshape/live-evidence/mate_connector.png)

#### 4.1.5 来源

https://cad.onshape.com/help/Content/PartStudio/mate_connector.htm

## 5. 元数据

### 5.1 Query Variable `PartStudio/query_variable`

**UI 对应函数（FsDoc feature）**：`queryVariable`

#### 5.1.1 界面功能与操作

**可用位置**：Part Studio

Create a parametric selection group for use in a Part Studio. Query variables enable you to dynamically define the selections to be used in downstream features. You can choose manual selections, from a set of selection criteria, solid bodies and edges by convexity type, or all entities of a given type created by another upstream feature. Any changes to the query variable are automatically reflected in all downstream features. Selections can also be combined with union, subtraction, and intersection operations.

1. Click the Query Variable button Query variable feature icon to open the Query Variable dialog: Query variable feature icon
2. Enter a name for the query variable.
3. (Optional) Enter a description for the query variable.
4. Click the Selection type dropdown and choose Selection. See the Examples below for details on other Selection types.
5. Click the entities to add to the group.
6. (Optional) See the Add additional queries section below for information on combining query logic.
7. (Optional) Select Evaluate on use to reevaluate the query each time it's used. By default, this option is not selected, and the query variable only selects the currently selected entities, even if it's used at a later point. For example, if you create a query variable with the All solid bodies selection type, with a single cube in the Part Studio, the variable will only refer to the cube, even if…
8. (Optional) Deselect Show selection to remove the automatic selection highlights.
9. Click the green check mark to close the dialog.

> **注意**
> - See the Examples below for details on other Selection types.

> 操作说明提取自官方 Help `PartStudio/query_variable.htm` · “Basic steps”一节。

#### 5.1.2 参数说明

**函数接口**

```ts
queryVariable(
  context: Context,
  id: Id,
  definition: {
    name: string;
    description: string;
    selectionType: SelectionType;
    seedType: SeedType;
    selectionQuery: Query;
    createdByFeatures: FeatureList;
    seedBodies: Query;
    seedFaces: Query;
    seedEdgesOrFaces: Query;
    seedEdgesOrFaces: Query;
    entityType: EntityType;
    filletCompareType: FilletCompare;
    boundedFacesBounds: Query;
    edgeConvexityType: EdgeConvexityType;
    seedQuery: Query;
    adjacencyType: AdjacencyType;
    edgeAdjacentEntityType: EdgeAdjacentEntityType;
    vertexAdjacentEntityType: VertexAdjacentEntityType;
    addAdditionalQueries: boolean;
    additionalQueries: array;
    evaluateOnUse: boolean;
    showSelection: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `name` | `string` | 必填 | The name of the feature. Must not belong to a non-query variable feature. If a query variable feature with this name exists, it will be overwritten after this feature. |
| `description` | `string` | 必填 | Description of the variable. Maximum length of 256 characters. |
| `selectionType` | `SelectionType` | 必填 | The type of selection the initial query will hold. |
| `seedType` | `SeedType` | 必填 | If the selection type allows edges or faces, selects the seed type. |
| `selectionQuery` | `Query` | 必填 | If selectionType is SELECTION, query that will be contained in the variable. |
| `createdByFeatures` | `FeatureList` | 必填 | If selectionType is CREATED_BY, features whose created entities will be contained in the variable. |
| `seedBodies` | `Query` | 必填 | If selectionType is OWNED_BY or EDGE_CONVEXITY, bodies owning the entities that will be contained in the variable. |
| `seedFaces` | `Query` | 必填 | If selectionType is PROTRUSION or POCKET or HOLE or FILLETS or BOUNDED_FACES, or TANGENT_CONNECTED or MATCHING and seedType is FACE, faces from which the selection is created. |
| `seedEdgesOrFaces` | `Query` | 必填 | If selectionType is LOOP_CHAIN_CONNECTED, faces or edges from which the loops are computed. |
| `seedEdgesOrFaces` | `Query` | 必填 | If selectionType is PARALLEL, or TANGENT_CONNECTED or MATCHING and seedType is EDGE, edges from which the selection is created. |
| `entityType` | `EntityType` | 必填 | If selectionType is CREATED_BY or OWNED_BY, the entity type to include in the variable. |
| `filletCompareType` | `FilletCompare` | 必填 | If selectionType is FILLETS, the type of fillets to include in the variable. |
| `boundedFacesBounds` | `Query` | 必填 | If selectionType is BOUNDED_FACES, the faces or edges bounding the selection. |
| `edgeConvexityType` | `EdgeConvexityType` | 必填 | If selectionType is EDGE_CONVEXITY, the convexity type of edges to include in the variable. |
| `seedQuery` | `Query` | 必填 | If selectionType is ADJACENT, one or more entities whose adjacent neighbors are queried |
| `adjacencyType` | `AdjacencyType` | 必填 | If selectionType is ADJACENT, EXAMPLE AdjacencyType.VERTEX will cause the variable to contain entities that share at least a vertex with seedQuery entities EXAMPLE AdjacencyType.EDGE will cause the variable to contain en |
| `edgeAdjacentEntityType` | `EdgeAdjacentEntityType` | 必填 | If selectionType is ADJACENT and adjacencyType is AdjacencyType.EDGE, a filter on resulting entities |
| `vertexAdjacentEntityType` | `VertexAdjacentEntityType` | 必填 | If selectionType is ADJACENT and adjacencyType is AdjacencyType.VERTEX, a filter on resulting entities |
| `addAdditionalQueries` | `boolean` | 必填 | Whether to include addition queries in the variable. |
| `additionalQueries` | `array` | 必填 | An array of additional queries to include. Each item's content is analogous to what is contained in the original query. It also contains a booleanOperation field determining how to combine the additional query with the c |
| `evaluateOnUse` | `boolean` | 必填 | Whether to evaluate the variable when it is created or when it is used. |
| `showSelection` | `boolean` | 必填 | Whether to highlight the entities contained in the created variable. |

> 参数来自 `queryVariable`。

#### 5.1.3 UI 设置

> 来自 live UI 采集（`live-evidence/query_variable.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `name` | 名称 | text |
| `description` | 说明 | text |
| `selectionType` | 选择 / 选择 / 选择 | text |
| `selectionQuery` | 选择 | panel |
| `addAdditionalQueries` | 添加其他查询 | checkbox |
| `evaluateOnUse` | 使用时评估 | checkbox |
| `showSelection` | 显示选择 | checkbox |

#### 5.1.4 截图

![Query Variable](../reference/onshape/live-evidence/query_variable.png)

#### 5.1.5 来源

https://cad.onshape.com/help/Content/PartStudio/query_variable.htm

### 5.2 Tag `PartStudio/tag`

**UI 对应函数（FsDoc feature）**：`tag`

#### 5.2.1 界面功能与操作

**可用位置**：Part Studio

Tag sketch profile entities for use in Frames, parts to add or remove from Sheet metal forms, PCB holes for metadata used in PCB Studio board exports and imports, and parts to include in a custom standard content library. Select geometry, define orientation, and add properties.

1. Click the Tag icon to open the Tag dialog:
2. Select Frame for the tag purpose.
3. In the Sketch profile field, select the sketch in the Feature list that serves as the sketch for the profile.
4. By default, Show default points is enabled in the dialog. This places a magenta-colored 9-point alignment grid overlaid on the sketch profile. Uncheck this option to hide the alignment points.
5. In the Additional alignment points field, select any other points in your sketch you want to use for alignment.
6. In the Standard field, enter the value to display in the Standard column of the Cut list table.
7. In the Description field, enter a description to display in the Description column of the Cut list table.
8. To supply more columns of information for the profile, click Add Column:
9. In the Header field, enter the name of the new column header to appear in the Cut list table of the additional profile, and the value:
10. Click Add Column to add another column/value pair to the Cut list table.
11. Click the checkmark ( Accept checkmark icon ).

> **注意**
> - Best practice is to tag a profile, create a version, and reference that version of the profile in the frame.
> - The profile's new information appears in the Cut list table after being used in a Frame feature, followed by a Cut list table feature to create the table. Click Cut list icon on the right side of the window to open the table panel.

> 操作说明提取自官方 Help `PartStudio/tag.htm` · “Frame tag”一节。

#### 5.2.2 参数说明

**函数接口**

> `tag` 在 FsDoc 中未展开 `definition` 字段，无法列出接口；参数见下表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `kind` | `"frame" / "sheetMetalForm" / "pcbHole" / "customStandardContent"` | 见规范 `tag` |
| `geometry` | `Array<SketchRef / FaceRef / BodyRef>` | 见规范 `tag` |
| `orientation` | `DirectionRef` | 见规范 `tag` |
| `properties` | `Array<{ header: string` | 见规范 `tag` |

> FsDoc feature 未展开 definition 字段；参数来自规范接口 `tag`（归一化字段）。

#### 5.2.3 UI 设置

> 来自 live UI 采集（`live-evidence/tag.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `tagPurpose` | 框架 / 框架 / 框架 | text |
| `sketch` | 草图轮廓 | panel |
| `standard` | 标准 | text |
| `description` | 说明 | text |
| `additionalColumns` | 其他列 添加 Column | panel |
| `showDefaultAlignmentPoints` | 显示默认点 | checkbox |

#### 5.2.4 截图

![Tag](../reference/onshape/live-evidence/tag.png)

#### 5.2.5 来源

https://cad.onshape.com/help/Content/PartStudio/tag.htm

### 5.3 Variable `PartStudio/variable`

**UI 对应函数（FsDoc feature）**：`assignVariable`

#### 5.3.1 界面功能与操作

**可用位置**：Part Studio

Create a variable for use in expressions in a Part Studio, and assign a value. Use the variable in dimensions and expressions. Variables are features in Onshape, so the placement in the Feature list is important. Create a variable before the feature in which you will use it or create it on the fly during an operation that needs the value.

1. While in a Part Studio, click Variable feature icon to open the Variable dialog box.

> 操作说明提取自官方 Help `PartStudio/variable.htm`；同一页面还包含：Steps for creating a measured variable、Steps for creating a variable from a CSV file (From table)。

#### 5.3.2 参数说明

**函数接口**

```ts
assignVariable(
  context: Context,
  id: Id,
  definition: {
    mode: VariableMode;
    name: string;
    description: string;
    variableType: VariableType;
    lengthValue: ValueWithUnits;
    angleValue: ValueWithUnits;
    numberValue: number;
    anyValue: unknown;
    measurementMode: VariableMeasurementMode;
    entityCouple: Query;
    minmax: VariableMinMaxSelection;
    axis: AxisWithCustom;
    extendEntities: boolean;
    measureFromAxis: boolean;
    componentSelector: AxisWithCustom;
    customDirection: Query;
    lengthEntities: Query;
    radius: boolean;
    diameterEntity: Query;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `mode` | `VariableMode` | 必填 | Whether the variable is measured, assigned or from import. |
| `name` | `string` | 必填 | Must be an identifier. |
| `description` | `string` | 必填 | Description of the variable. Maximum length of 256 characters. |
| `variableType` | `VariableType` | 必填 | The type of variable. If it is not ANY, the value is restricted to be a length, angle, or number and is passed through the lengthValue , angleValue , or numberValue field, respectively. |
| `lengthValue` | `ValueWithUnits` | 必填 | Used if variableType is LENGTH . |
| `angleValue` | `ValueWithUnits` | 必填 | Used if variableType is ANGLE . |
| `numberValue` | `number` | 必填 | Used if variableType is NUMBER . |
| `anyValue` | — | 必填 | Used if variableType is ANY . Can be any immutable FeatureScript value, including a length, an array, or a function. |
| `measurementMode` | `VariableMeasurementMode` | 必填 | Whether to measure distance, length, or diameter. |
| `entityCouple` | `Query` | 必填 | Query for distance mode, containing two entities to measure the distance between. |
| `minmax` | `VariableMinMaxSelection` | 必填 | Whether to measure the minimum or maximum distance. |
| `axis` | `AxisWithCustom` | 必填 | Axis to measure distance along. |
| `extendEntities` | `boolean` | 必填 | Extend selected planes and lines out to infinity. Incompatible with maximum. |
| `measureFromAxis` | `boolean` | 必填 | Measure from the axis of geometry with an axis, rather than from the edge. Incompatible with maximum. |
| `componentSelector` | `AxisWithCustom` | 必填 | Select an axis to measure along. |
| `customDirection` | `Query` | 必填 | If componentSelector is CUSTOM, a query containing geometry with a directon to measure along. |
| `lengthEntities` | `Query` | 必填 | Query for length mode, containing entities to measure the length of. |
| `radius` | `boolean` | 必填 | Whether to measure the radius rather than the diameter. |
| `diameterEntity` | `Query` | 必填 | Query for diameter mode, containing an entity to measure the diameter of. |

> 参数来自 `assignVariable`。

#### 5.3.3 UI 设置

> 来自 live UI 采集（`live-evidence/variable.json`）。

| UI `parameterId` | 界面文案/值 | 控件 |
|---|---|---|
| `mode` | 已分配 已测量 来自导入 | panel |
| `variableType` | 长度 角度 数字 任意 | panel |
| `name` | 名称 | text |
| `lengthValue` | 值 / 0 m | text |
| `description` | 说明 | text |

#### 5.3.4 截图

![Variable](../reference/onshape/live-evidence/variable.png)

#### 5.3.5 来源

https://cad.onshape.com/help/Content/PartStudio/variable.htm

## 6. Sketch · 实体

### 6.1 3 Point Arc `Sketch/arc`

**UI 对应函数（FsDoc feature）**：`skArc`

#### 6.1.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`a`

Sketch an arc by defining the two end points and then the radius point.

1. Click Sketch 3 point arc tool icon to set start point.
2. Click Sketch 3 point arc tool icon to set second point.
3. Click Sketch 3 point arc tool icon to set radius (or click and drag to set start point, release to set second point and click to set radius).
4. Optionally, immediately after the arc is created, input a numerical value (or type "=#" to input a variable) for the radius and press enter. This dimensions the arc without having to use the dimension tool.

> **注意**
> - To input a variable in any dimension field after the geometry is already sketched, the equal sign (=) is not required. Type "#" to input a variable.

> 操作说明提取自官方 Help `Sketch/3_point_arc.htm`。

#### 6.1.2 参数说明

**函数接口**

```ts
skArc(
  context: Context,
  id: Id,
  definition: {
    start: Vector;
    mid: Vector;
    end: Vector;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `start` | `Vector` | 必填 | EXAMPLE vector(1, 0) * inch |
| `mid` | `Vector` | 必填 | EXAMPLE vector(0, 1) * inch |
| `end` | `Vector` | 必填 | EXAMPLE vector(-1, 0) * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skArc`。

#### 6.1.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 6.1.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 6.1.5 来源

https://cad.onshape.com/help/Content/Sketch/3_point_arc.htm

### 6.2 3 Point Circle `Sketch/circle`

**UI 对应函数（FsDoc feature）**：`skCircle`

#### 6.2.1 界面功能与操作

**可用位置**：Sketch

Sketch a circle by defining three points along its circumference.

1. Click the 3 point circle sketch tool icon ( 3 Point Circle tool icon ).
2. Click to set a start point.
3. Click to set a second point.
4. Click a third point to set the diameter.

> **注意**
> - To input a variable in any dimension field after the geometry is already sketched, the equal sign (=) is not required. Type "#" to input a variable.

> 操作说明提取自官方 Help `Sketch/3_point_circle.htm`。

#### 6.2.2 参数说明

**函数接口**

```ts
skCircle(
  context: Context,
  id: Id,
  definition: {
    center: Vector;
    radius: ValueWithUnits;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `radius` | `ValueWithUnits` | 必填 | EXAMPLE 1 * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skCircle`。

#### 6.2.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 6.2.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 6.2.5 来源

https://cad.onshape.com/help/Content/Sketch/3_point_circle.htm

### 6.3 Line `Sketch/line`

**UI 对应函数（FsDoc feature）**：`skLineSegment`

#### 6.3.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`l`

Sketch a line segment or series of line segments.

1. Click Line sketch tool icon to begin and end line segments, continuing to create attached segments.
2. Or, click and drag to start one segment and release to end.
3. Optionally, immediately after the line is created, input a numerical value (or type "=#" to input a variable) for the line length and press enter. This dimensions the line without having to use the dimension tool.

> **注意**
> - To input a variable in any dimension field after the geometry is already sketched, the equal sign (=) is not required. Type "#" to input a variable.

> 操作说明提取自官方 Help `Sketch/line.htm`。

#### 6.3.2 参数说明

**函数接口**

```ts
skLineSegment(
  context: Context,
  id: Id,
  definition: {
    start: Vector;
    end: Vector;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `start` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `end` | `Vector` | 必填 | EXAMPLE vector(1, 1) * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skLineSegment`。

#### 6.3.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 6.3.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 6.3.5 来源

https://cad.onshape.com/help/Content/Sketch/line.htm

### 6.4 Point `Sketch/point`

**UI 对应函数（FsDoc feature）**：`skPoint`

#### 6.4.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`Shift+s`

Create points.

1. Click Point tool icon.
2. Click to create a point.

> 操作说明提取自官方 Help `Sketch/point.htm`。

#### 6.4.2 参数说明

**函数接口**

```ts
skPoint(
  context: Context,
  id: Id,
  definition: {
    position: Vector;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `position` | `Vector` | 必填 | EXAMPLE vector(0, 1) * inch |

> 参数来自 `skPoint`。

#### 6.4.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 项 | 说明 |
|---|---|
| 位置 | 点击位置；后续由约束/尺寸驱动 |
| 约束 | 可参与 Onshape 草图约束（水平、垂直、重合、距离、固定等） |

#### 6.4.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 6.4.5 来源

https://cad.onshape.com/help/Content/Sketch/point.htm

### 6.5 Aligned Rectangle `Sketch/rectangle`

**UI 对应函数（FsDoc feature）**：`skRectangle`

#### 6.5.1 界面功能与操作

**可用位置**：Sketch

Sketch a rectangle starting with a line and ending with the perpendicular distance of the aligned side.

1. Click Aligned rectangle tool icon to set start with a line, click again to set the end of the line.
2. Drag perpendicular to the line, and click at the desired distance perpendicular to the aligned side. The rectangle is created.
3. Optionally, immediately after the rectangle is created, input a numerical value (or type "=#" to input a variable) for the length and press enter, then input a numerical value (or type "=#" to input a variable) for the width and press enter. This dimensions the rectangle without having to use the dimension tool.

> **注意**
> - To input a variable in any dimension field after the geometry is already sketched, the equal sign (=) is not required. Type "#" to input a variable.

> 操作说明提取自官方 Help `Sketch/aligned_rectangle.htm`。

#### 6.5.2 参数说明

**函数接口**

```ts
skRectangle(
  context: Context,
  id: Id,
  definition: {
    firstCorner: Vector;
    secondCorner: Vector;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `firstCorner` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `secondCorner` | `Vector` | 必填 | EXAMPLE vector(1, 1) * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skRectangle`。

#### 6.5.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 6.5.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 6.5.5 来源

https://cad.onshape.com/help/Content/Sketch/aligned_rectangle.htm

### 6.6 Spline `Sketch/spline`

**UI 对应函数（FsDoc feature）**：`skFitSpline`

#### 6.6.1 界面功能与操作

**可用位置**：Sketch

Sketch a multiple point curve with points along its length.

1. Click Spline tool icon.
2. Click to start, click to establish points, double-click to end.
3. Click and drag any point along the spline to make adjustments.
4. Use the tangent handles (the white points) to modify the tangency of the spline curve. Tangent handles can not be deleted.

> 操作说明提取自官方 Help `Sketch/spline.htm`。

#### 6.6.2 参数说明

**函数接口**

```ts
skFitSpline(
  context: Context,
  id: Id,
  definition: {
    points: unknown;
    parameters?: unknown;
    construction?: boolean;
    startDerivative?: Vector;
    endDerivative?: Vector;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | — | 必填 | An array of points. If the start and end points are the same, the spline is closed. EXAMPLE [ vector( 0, 0) * inch, vector( 0, -1) * inch, vector( 1, 1) * inch, vector(-1, 0) * inch, vector( 0, 0) * inch ] |
| `parameters` | — | 可选 | Optional An array of doubles, parameters corresponding to the points. |
| `construction` | `boolean` | 可选 | Optional true for a construction line |
| `startDerivative` | `Vector` | 可选 | Optional A 2D Vector with length units that specifies the derivative at the start of the resulting spline. Ignored if spline is closed. |
| `endDerivative` | `Vector` | 可选 | Optional A 2D Vector with length units that specifies the derivative at the end of the resulting spline. Ignored if spline is closed. |

> 参数来自 `skFitSpline`。

#### 6.6.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 6.6.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 6.6.5 来源

https://cad.onshape.com/help/Content/Sketch/spline.htm

### 6.7 Spline Control Point `Sketch/spline_control_point`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SplineControlPointTarget`

#### 6.7.1 界面功能与操作

**可用位置**：Sketch

Add spline control points along a spline or bezier control polygon.

1. Click Spline point tool icon.
2. Click anywhere along a spline or bezier control polygon to add control points to it.
3. Drag the control points to modify the spline or bezier.

> **注意**
> - When the spline is not being adjusted, sketch points are white with a blue border, while spline control points are always solid blue.

> 操作说明提取自官方 Help `Sketch/spline_control_point.htm`。

#### 6.7.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SplineControlPointTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `spline` | `SketchRef` | 见规范 `SplineControlPointTarget` |
| `position` | `SketchPointRef` | 见规范 `SplineControlPointTarget` |
| `insertionIndex` | `number` | 见规范 `SplineControlPointTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SplineControlPointTarget`。

#### 6.7.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 6.7.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 6.7.5 来源

https://cad.onshape.com/help/Content/Sketch/spline_control_point.htm

## 7. Sketch · 工具

### 7.1 Bezier `Sketch/bezier`

**UI 对应函数（FsDoc feature）**：`skBezier`

#### 7.1.1 界面功能与操作

**可用位置**：Sketch

Sketch a multiple point bezier curve with points along the bezier curve's control polygon. The bezier curve follows the path of its control polygon.

1. Click Sketch bezier icon.
2. Click to start, click to establish points, double-click to end.

> 操作说明提取自官方 Help `Sketch/bezier.htm`。

#### 7.1.2 参数说明

**函数接口**

```ts
skBezier(
  context: Context,
  id: Id,
  definition: {
    points: unknown;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | — | 必填 | An array of points. EXAMPLE [ vector( 0, 0) * inch, vector( 0, 1) * inch, vector( 1, 1) * inch, vector( 1, 0) * inch ] |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skBezier`。

#### 7.1.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.1.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.1.5 来源

https://cad.onshape.com/help/Content/Sketch/bezier.htm

### 7.2 Conic `Sketch/conic`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`ConicTarget`

#### 7.2.1 界面功能与操作

**可用位置**：Sketch

Sketch an ellipse, parabola, or hyperbola by defining start, end, and control points, as well as a rho value.

1. Click Conic Feature Icon.
2. Click to indicate a start point.
3. Click to indicate an end point.
   - Optionally, immediately after the conic is created, input a numerical value (or type "=#" to input a variable) for the rho value and press enter. This dimensions the conic without having to use the dimension tool.
4. Click to indicate a control point.
5. If a rho value was not input during step 3a above, the rho dimension field automatically opens. Enter a rho value. For example, various rho values yield different shapes:

> **注意**
> - To input a variable in any dimension field after the geometry is already sketched, the equal sign (=) is not required. Type "#" to input a variable.

> 操作说明提取自官方 Help `Sketch/conic.htm`。

#### 7.2.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `ConicTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `start` | `SketchPointRef` | 见规范 `ConicTarget` |
| `end` | `SketchPointRef` | 见规范 `ConicTarget` |
| `control` | `SketchPointRef` | 见规范 `ConicTarget` |
| `rho` | `NumericInput` | 见规范 `ConicTarget` |
| `construction` | `boolean` | 见规范 `ConicTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `ConicTarget`。

#### 7.2.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.2.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.2.5 来源

https://cad.onshape.com/help/Content/Sketch/conic.htm

### 7.3 Construction `Sketch/construction`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`ConstructionTarget`

#### 7.3.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`q (to toggle Construction state on and off)`

Sketch new construction geometry or convert existing geometry into construction geometry. Construction geometry are sketch entities used in creating other geometry but not used in creating features.

1. Draw the sketch entities first, select the sketch entities to toggle, then select Construction tool icon.

> 操作说明提取自官方 Help `Sketch/construction.htm`。

#### 7.3.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `ConstructionTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `SketchRef[]` | 见规范 `ConstructionTarget` |
| `construction` | `boolean` | 见规范 `ConstructionTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `ConstructionTarget`。

#### 7.3.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.3.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.3.5 来源

https://cad.onshape.com/help/Content/Sketch/construction.htm

### 7.4 Ellipse `Sketch/ellipse`

**UI 对应函数（FsDoc feature）**：`skEllipse`

#### 7.4.1 界面功能与操作

**可用位置**：Sketch

Sketch an ellipse by placing a center point and two axes radii (one major and one minor).

1. Click the Ellipse tool Ellipse tool icon.
2. Click to place the center point of the ellipse.
3. Drag outward and click to place the primary axis radius. This sets the axis diameter equidistant from the center point.
4. Drag and click to set the secondary axis radius. This sets the axis diameter equidistant from the center point and perpendicular to the primary axis.
5. Optionally, immediately after the ellipse is created, input a numerical value (or type "=#" to input a variable) for the primary axis diameter and press enter, then input a numerical value (or type "=#" to input a variable) for the secondary axis diameter and press enter. This dimensions the ellipse without having to use the dimension tool.

> **注意**
> - To input a variable in any dimension field after the geometry is already sketched, the equal sign (=) is not required. Type "#" to input a variable.
> - Either axis can be major or minor, depending which axis is sketched larger (major) and which axis is sketched smaller (minor).

> 操作说明提取自官方 Help `Sketch/ellipse.htm`。

#### 7.4.2 参数说明

**函数接口**

```ts
skEllipse(
  context: Context,
  id: Id,
  definition: {
    center: Vector;
    majorRadius: ValueWithUnits;
    minorRadius: ValueWithUnits;
    majorAxis?: Vector;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `majorRadius` | `ValueWithUnits` | 必填 | EXAMPLE 2 * inch |
| `minorRadius` | `ValueWithUnits` | 必填 | EXAMPLE 1 * inch |
| `majorAxis` | `Vector` | 可选 | Optional A unitless 2D direction, specifying the orientation of the major axis |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skEllipse`。

#### 7.4.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.4.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.4.5 来源

https://cad.onshape.com/help/Content/Sketch/ellipse.htm

### 7.5 Elliptical Arc `Sketch/elliptical-arc`

**UI 对应函数（FsDoc feature）**：`skEllipticalArc`

#### 7.5.1 界面功能与操作

**可用位置**：Sketch

Sketch an elliptical arc by placing a temporary construction ellipse and then placing two points along the construction ellipse edge.

1. Click the Elliptical arc sketch tool Elliptical arc button on the sketch toolbar.
2. Click to place the center point of the construction ellipse.
3. Drag outward and click to place the primary axis radius of the construction ellipse. This sets the axis diameter equidistant from the center point.
4. Drag to adjust the secondary axis radius of the construction ellipse, and then click on the desired location to place the starting point of the elliptical arc.
5. Drag along the edge of the construction ellipse (shown in the first image below). Click to place the end point of the elliptical arc (shown in the second image below). The construction ellipse is removed (deleted) and the elliptical arc created.
6. Optionally, immediately after the elliptical arc is created, input a numerical value for the primary axis diameter and press enter, then input a numerical value for the secondary axis diameter and press enter. This dimensions the arc without having to use the dimension tool.
7. You can snap the arc starting and ending points to the construction ellipse's major or minor axis points, or to a quadrant point. Just hover your mouse over an axis or quadrant point while creating the arc, and click when the yellow inference line appears.

> **注意**
> - Either axis can be major or minor, depending which axis is constructed to be larger (major) and which axis is constructed to be smaller (minor).

> 操作说明提取自官方 Help `Sketch/elliptical_arc.htm`。

#### 7.5.2 参数说明

**函数接口**

```ts
skEllipticalArc(
  context: Context,
  id: Id,
  definition: {
    center: Vector;
    majorAxis: Vector;
    minorRadius: ValueWithUnits;
    majorRadius: ValueWithUnits;
    startParameter: number;
    endParameter: number;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `majorAxis` | `Vector` | 必填 | The direction, in sketch coordinates, in which the major axis of the ellipse lies. EXAMPLE normalize(vector(1, 1)) |
| `minorRadius` | `ValueWithUnits` | 必填 | A non-negative value with length units. EXAMPLE 1 * inch |
| `majorRadius` | `ValueWithUnits` | 必填 | A non-negative value with length units. Does not need to be greater than the minor radius. EXAMPLE 2 * inch |
| `startParameter` | `number` | 必填 | The parameter of the start point. EXAMPLE 0 |
| `endParameter` | `number` | 必填 | The parameter of the end point. EXAMPLE 0.25 |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skEllipticalArc`。

#### 7.5.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.5.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.5.5 来源

https://cad.onshape.com/help/Content/Sketch/elliptical_arc.htm

### 7.6 Extend `Sketch/extend`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`ExtendTarget`

#### 7.6.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`x`

Extend a line or arc to the first intersecting point or bounding geometry. If no intersection or bounding geometry is found, then the line or arc ends at the release point.

1. Click Extend tool icon.
2. Click the line or arc to extend.
3. Click new location for the end, or extend to the bounding geometry location (a point or edge, for example).

> 操作说明提取自官方 Help `Sketch/extend.htm`。

#### 7.6.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `ExtendTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `target` | `SketchRef` | 见规范 `ExtendTarget` |
| `to` | `SketchRef / EdgeRef / SketchPointRef` | 见规范 `ExtendTarget` |
| `autoComplete` | `boolean` | 见规范 `ExtendTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `ExtendTarget`。

#### 7.6.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.6.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.6.5 来源

https://cad.onshape.com/help/Content/Sketch/extend.htm

### 7.7 Insert DXF or DWG `Sketch/insert_dwg_or_dxf`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`InsertDxfTarget`

#### 7.7.1 界面功能与操作

**可用位置**：Sketch

Insert DXF or DWG files into a sketch as sketch entities. The DXF or DWG must have already been imported into the currently open document (or another document you own or that has been shared with you, creating a link to that document ). It is recommended that you insert DXF or DWG files into an empty sketch, though it is possible to insert into a sketch with existing sketch entities.

1. Click Sketch to create a new sketch.
2. Select a plane.
3. Click Insert DXF or DWG icon.
4. In the dialog that appears, select the Units (at the bottom of the dialog) for the sketch entity:
5. Optionally, check Use file origin position to position the geometry from the file relative to the current Part Studio origin in the same way the geometry is positioned relative to the DXF/DWG file origin. (Otherwise, the geometry is positioned so that the center of the geometry extents -as calculated in the form of a 2D box containing all entities- is at the Part Studio origin.)
6. Then select a DXF or DWG file (that has been previously imported in the current document), use Other documents to locate a file in another document that you have created or that has been shared with you, or use Import (at the bottom of the dialog) to import a new file to be used immediately. When importing a file from within this dialog, once the import is complete, the file is listed in the dial…
7. Selecting the file to insert or import automatically closes the dialog.

> 操作说明提取自官方 Help `Sketch/insert_dwg_or_dxf.htm`。

#### 7.7.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `InsertDxfTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `documentId` | `string` | 见规范 `InsertDxfTarget` |
| `fileId` | `string` | 见规范 `InsertDxfTarget` |
| `units` | `string` | 见规范 `InsertDxfTarget` |
| `useFileOrigin` | `boolean` | 见规范 `InsertDxfTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `InsertDxfTarget`。

#### 7.7.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.7.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.7.5 来源

https://cad.onshape.com/help/Content/Sketch/insert_dwg_or_dxf.htm

### 7.8 Insert Image `Sketch/insert_image`

**UI 对应函数（FsDoc feature）**：`skImage`

#### 7.8.1 界面功能与操作

**可用位置**：Sketch

Use an imported image as a basis for a sketch. Insert an image from the currently active document, other documents, or an image library into your document, then open that image in a sketch. Create sketch geometry using the image as a guide. Supported image types include: PNG, JPEG, GIF, and BMP.

1. Click Insert Image tool icon to open the Insert image dialog:
2. Choose to insert an image from the current document, other documents, or from an image library. If there are no image files listed, use the Import link at the bottom of the dialog.
   - Current document - Select an image (or use the Search bar to find one) from the currently active document. You can also Create a version or view the Version graph of the document.
   - Other documents - Select an image (or use the Search bar to find one) from other documents in your company.
   - Libraries - Select an image (or use the Search bar to find one) from an image library. Select a library from the dropdown menu, then select an image.
3. Click Done at the bottom of the dialog box, then click and drag in the graphics area to position the image. The aspect ratio of the image is maintained and indicated by a dashed line as you drag. A horizontal constraint is applied to the lower edge of the box by default.

> **注意**
> - The image becomes semi-transparent as you move it, for better visibility during placement. To rotate the image, first delete the horizontal constraint applied by default, then fix one corner of the image and drag another. You can sketch on top of the image. Dimensioning the sketch geometry the firs…

> 操作说明提取自官方 Help `Sketch/insert_image.htm`。

#### 7.8.2 参数说明

**函数接口**

```ts
skImage(
  context: Context,
  id: Id,
  definition: {
    blobInfo: map;
    firstCorner: Vector;
    secondCorner: Vector;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `blobInfo` | `map` | 必填 | EXAMPLE BLOB_DATA will use the image from an image file imported into this Feature Studio. EXAMPLE MyImage::BLOB_DATA will use an image imported into the namespace MyImage (e.g. using MyImage::import(...) ) |
| `firstCorner` | `Vector` | 必填 | One corner of the rectangle into which the image will be placed. EXAMPLE vector(0, 0) * inch |
| `secondCorner` | `Vector` | 必填 | The other corner of the rectangle into which the image will be placed. EXAMPLE vector(1, 1) * inch |

> 参数来自 `skImage`。

#### 7.8.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.8.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.8.5 来源

https://cad.onshape.com/help/Content/Sketch/insert_image.htm

### 7.9 Intersection `Sketch/intersection`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`IntersectionTarget`

#### 7.9.1 界面功能与操作

**可用位置**：Sketch

Project (or convert) the intersection of a surface or face and the active sketch plane onto the sketch plane.

1. Create a sketch using an intersecting plane as the sketch plane.
2. Select Intersection tool icon from the Use icon dropdown menu.
3. Select the surface or face with which to create the new sketch.

> 操作说明提取自官方 Help `Sketch/intersection.htm`。

#### 7.9.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `IntersectionTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `source` | `SurfaceRef / FaceRef` | 见规范 `IntersectionTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `IntersectionTarget`。

#### 7.9.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.9.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.9.5 来源

https://cad.onshape.com/help/Content/Sketch/intersection.htm

### 7.10 Midpoint Line `Sketch/midpoint_line`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`MidpointLineTarget`

#### 7.10.1 界面功能与操作

**可用位置**：Sketch

Sketch a line starting symmetrically from its midpoint.

1. Click the dropdown next to the Line tool and select the Midpoint line tool icon Midpoint line tool icon small to activate the tool.

> 操作说明提取自官方 Help `Sketch/midpoint_line.htm`。

#### 7.10.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `MidpointLineTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `center` | `SketchPointRef` | 见规范 `MidpointLineTarget` |
| `direction` | `DirectionRef` | 见规范 `MidpointLineTarget` |
| `length` | `NumericInput` | 见规范 `MidpointLineTarget` |
| `construction` | `boolean` | 见规范 `MidpointLineTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `MidpointLineTarget`。

#### 7.10.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.10.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.10.5 来源

https://cad.onshape.com/help/Content/Sketch/midpoint_line.htm

### 7.11 Offset `Sketch/offset`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchOffsetTarget`

#### 7.11.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`o`

Offset the selected curve or loop at a specified distance and direction from the original.

1. Click Offset tool icon or press the o key.
2. Select one or more curves to offset.
3. Indicate the direction (click the direction arrow) and enter distance value of the offset. You are also able to use the arrow to drag the offset distance to a value or closer to the correct value and then type in the final value. Note that to change the direction of the offset, you can also use a negative distance value.
4. Press Enter.
5. If needed, click on additional curves to set offsets of equal distance.

> 操作说明提取自官方 Help `Sketch/offset.htm`。

#### 7.11.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchOffsetTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `curves` | `SketchRef[]` | 见规范 `SketchOffsetTarget` |
| `distance` | `NumericInput` | 见规范 `SketchOffsetTarget` |
| `direction` | `"left" / "right"` | 见规范 `SketchOffsetTarget` |
| `continueEqualDistance` | `boolean` | 见规范 `SketchOffsetTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchOffsetTarget`。

#### 7.11.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.11.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.11.5 来源

https://cad.onshape.com/help/Content/Sketch/offset.htm

### 7.12 Circular Sketch Pattern `Sketch/pattern`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchLinearPatternTarget / SketchCircularPatternTarget`

#### 7.12.1 界面功能与操作

**可用位置**：Sketch

Create multiple instances of sketch entities uniformly about an axis or Mate connector. Circular patterns may be open or closed, as described below.

1. Select the sketch entity or entities to pattern and then click Circular sketch pattern icon. The initial pattern is created:
2. Use the sketch pattern editing tools to adjust the pattern: Edit tool Description Number of instances in the pattern Double-click to enter the number of instances in the pattern. Specify the angle of an open pattern Click and drag to specify the angle of an open pattern. The pattern stays open if the instance count changes. Angle value of an open pattern Double-click to enter an angle value of an…
3. Move the mouse to white space and notice the icon is a mouse with a green button. Click to accept and set the sketch pattern.

> 操作说明提取自官方 Help `Sketch/sketch_circular_pattern.htm`。

#### 7.12.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchLinearPatternTarget / SketchCircularPatternTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `SketchRef[]` | 见规范 `SketchLinearPatternTarget / SketchCircularPatternTarget` |
| `directions` | `Array<{ direction: DirectionRef` | 见规范 `SketchLinearPatternTarget / SketchCircularPatternTarget` |
| `skipInstances` | `number[]` | 见规范 `SketchLinearPatternTarget / SketchCircularPatternTarget` |
| `axis` | `AxisRef` | 见规范 `SketchLinearPatternTarget / SketchCircularPatternTarget` |
| `angle` | `NumericInput` | 见规范 `SketchLinearPatternTarget / SketchCircularPatternTarget` |
| `count` | `number` | 见规范 `SketchLinearPatternTarget / SketchCircularPatternTarget` |
| `equalSpacing` | `boolean` | 见规范 `SketchLinearPatternTarget / SketchCircularPatternTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchLinearPatternTarget / SketchCircularPatternTarget`。

#### 7.12.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.12.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.12.5 来源

https://cad.onshape.com/help/Content/Sketch/sketch_circular_pattern.htm

### 7.13 Circumscribed Polygon `Sketch/polygon`

**UI 对应函数（FsDoc feature）**：`skRegularPolygon`

#### 7.13.1 界面功能与操作

**可用位置**：Sketch

Sketch a circumscribed polygon (polygon on the inside of the construction circle).

1. Click Circumscribed polygon tool icon.
2. Click to start.
3. Drag to set the circumference. Notice that the circle drawn for the polygon uses the construction flag.

> **注意**
> - To input a variable in any dimension field after the geometry is already sketched, the equal sign (=) is not required. Type "#" to input a variable.

> 操作说明提取自官方 Help `Sketch/circumscribed_polygon.htm`。

#### 7.13.2 参数说明

**函数接口**

```ts
skRegularPolygon(
  context: Context,
  id: Id,
  definition: {
    center: Vector;
    firstVertex: Vector;
    sides: number;
    construction?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `firstVertex` | `Vector` | 必填 | Distance to the center determines the radius. EXAMPLE vector(0, 1) * inch |
| `sides` | `number` | 必填 | Number of polygon sides. Must be an integer 3 or greater. |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

> 参数来自 `skRegularPolygon`。

#### 7.13.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.13.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.13.5 来源

https://cad.onshape.com/help/Content/Sketch/circumscribed_polygon.htm

### 7.14 Sketch Chamfer `Sketch/sketch_chamfer`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchChamferTarget`

#### 7.14.1 界面功能与操作

**可用位置**：Sketch

Create bevels by setting the distance to break from the edge.

1. With a sketch open, click Sketch chamfer tool icon.
2. Select a vertex or two edges.
3. Click in one of the distances fields and enter a value. Onshape defaults to 45 degrees for the angle. Click in the other distance field and enter a value, if needed.
4. Click the green checkmark in the Sketch dialog.

> 操作说明提取自官方 Help `Sketch/sketch_chamfer.htm`。

#### 7.14.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchChamferTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `Array<SketchRef / VertexRef>` | 见规范 `SketchChamferTarget` |
| `distances` | `[NumericInput, NumericInput]` | 见规范 `SketchChamferTarget` |
| `angle` | `NumericInput` | 见规范 `SketchChamferTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchChamferTarget`。

#### 7.14.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 一个顶点，或两条边 | `entities` |
| 距离 | 两个距离字段 | `distances` |
| 角度 | 默认 45° | `angle` |

#### 7.14.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.14.5 来源

https://cad.onshape.com/help/Content/Sketch/sketch_chamfer.htm

### 7.15 Sketch Fillet `Sketch/sketch_fillet`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchFilletTarget`

#### 7.15.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`Shift+f`

Create fillets or rounds with a specified radius along one or more lines, arcs, or splines.

1. Click Sketch fillet tool icon or press Shift+f.
2. Select a point or two sketch curves.
3. The radius dialog opens, click in the dialog and enter the radius.

> 操作说明提取自官方 Help `Sketch/sketch_fillet.htm`。

#### 7.15.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchFilletTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `Array<SketchRef / VertexRef>` | 见规范 `SketchFilletTarget` |
| `radius` | `NumericInput` | 见规范 `SketchFilletTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchFilletTarget`。

#### 7.15.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 一个顶点，或两条草图曲线 | `entities` |
| 半径 | 圆角半径 | `radius` |
| 连续 | 选中多个点/曲线时使用同一半径 | — |

#### 7.15.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.15.5 来源

https://cad.onshape.com/help/Content/Sketch/sketch_fillet.htm

### 7.16 Sketch Mirror `Sketch/sketch_mirror`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchMirrorTarget`

#### 7.16.1 界面功能与操作

**可用位置**：Sketch

Create the reflection of one or more selected sketch entities about a specified line. Use the Mirror tool in either of two ways: first pre-select the entities to mirror and then the tool, or select the tool and then the entities.

1. Select one or more sketch entities.
2. Click Mirror (Sketch) tool icon. (You are prompted to select the mirror line.)
3. Select the line across which to mirror: a sketch line, a plane, or a part face or edge.
4. As soon as you click the mirror line, the sketch resolves:

> 操作说明提取自官方 Help `Sketch/sketch_mirror.htm`；同一页面还包含：Steps: No pre-selected entities。

#### 7.16.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchMirrorTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `SketchRef[]` | 见规范 `SketchMirrorTarget` |
| `axis` | `SketchRef / PlaneRef / FaceRef / EdgeRef` | 见规范 `SketchMirrorTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchMirrorTarget`。

#### 7.16.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.16.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.16.5 来源

https://cad.onshape.com/help/Content/Sketch/sketch_mirror.htm

### 7.17 Sketch Split `Sketch/sketch_split`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchSplitTarget`

#### 7.17.1 界面功能与操作

**可用位置**：Sketch

Split open or closed sketch curves into multiple segments. Open curves require one or more points to split with; closed curves require two or more points.

1. Click Sketch Split tool icon.
2. Click the sketch curve to split; click one or more locations along the curve.

> 操作说明提取自官方 Help `Sketch/sketch_split.htm`。

#### 7.17.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchSplitTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `target` | `SketchRef` | 见规范 `SketchSplitTarget` |
| `points` | `SketchPointRef[]` | 见规范 `SketchSplitTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchSplitTarget`。

#### 7.17.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.17.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.17.5 来源

https://cad.onshape.com/help/Content/Sketch/sketch_split.htm

### 7.18 Transform Sketch `Sketch/sketch_transform`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchTransformTarget`

#### 7.18.1 界面功能与操作

**可用位置**：Sketch

Transform adjusts a sketch's location, orientation, and scale.

1. Click Transform sketch tool icon.
2. Select the sketch entities you want to move.
3. Use the manipulator to drag and orient the sketch.
4. Click in space when the sketch is placed and oriented as desired.

> 操作说明提取自官方 Help `Sketch/sketch_transform.htm`。

#### 7.18.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchTransformTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `entities` | `SketchRef[]` | 见规范 `SketchTransformTarget` |
| `translation` | `{ x: NumericInput` | 见规范 `SketchTransformTarget` |
| `rotation` | `{ angle: NumericInput` | 见规范 `SketchTransformTarget` |
| `scale` | `NumericInput` | 见规范 `SketchTransformTarget` |
| `scaleAbout` | `SketchPointRef` | 见规范 `SketchTransformTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchTransformTarget`。

#### 7.18.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.18.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.18.5 来源

https://cad.onshape.com/help/Content/Sketch/sketch_transform.htm

### 7.19 Slot `Sketch/slot`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchSlotTarget`

#### 7.19.1 界面功能与操作

**可用位置**：Sketch

Create a slot around selected sketch curves (including splines, lines, arcs, chains of curves, and closed profiles).

1. Select sketch curves (either individually or with box select):
2. Click Slot tool icon.
3. Double-click the dimension to edit it.

> **注意**
> - The user has the option to either select the Slot tool itself first and then select the centerlines to create slots from, or select the centerlines first, followed by the Slot tool.
> - Diameter dimension controls the width of the slot and can be edited before or after the slot is finished being placed.

> 操作说明提取自官方 Help `Sketch/slot.htm`。

#### 7.19.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchSlotTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `curves` | `SketchRef[]` | 见规范 `SketchSlotTarget` |
| `width` | `NumericInput` | 见规范 `SketchSlotTarget` |
| `linkDimensions` | `boolean` | 见规范 `SketchSlotTarget` |
| `chainSelection` | `boolean` | 见规范 `SketchSlotTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchSlotTarget`。

#### 7.19.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.19.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.19.5 来源

https://cad.onshape.com/help/Content/Sketch/slot.htm

### 7.20 Text `Sketch/text`

**UI 对应函数（FsDoc feature）**：`skText`

#### 7.20.1 界面功能与操作

**可用位置**：Sketch

Add up to 250 characters of text to a sketch (you are able to copy and paste into the text dialog). Treat sketch text as most other sketch entities: extrude, dimension, and apply constraints.

1. Click Text tool icon.
2. Click and drag to establish the position and size of the text box. (The lower left corner and the height define the text position and size of the first line of text.) Note that a horizontal constraint is applied to the lower edge of the box by default.

> 操作说明提取自官方 Help `Sketch/text.htm`。

#### 7.20.2 参数说明

**函数接口**

```ts
skText(
  context: Context,
  id: Id,
  definition: {
    text: string;
    fontName: string;
    construction?: boolean;
    firstCorner?: Vector;
    secondCorner?: Vector;
    mirrorHorizontal?: boolean;
    mirrorVertical?: boolean;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `text` | `string` | 必填 | A string of text to write. May contain newlines (encoded as \n ). |
| `fontName` | `string` | 必填 | A font name, with extension ".ttf" or ".otf". To change font weight, replace "-Regular" with "-Bold", "-Italic", or "-BoldItalic". Must be one of the following fonts: EXAMPLE "OpenSans-Regular.ttf" Sans-serif font. Defau |
| `construction` | `boolean` | 可选 | Optional true for a construction line |
| `firstCorner` | `Vector` | 可选 | Optional One corner of the rectangle into which the text will be placed. Text will start at the left of the rectangle and extend to the right, overflowing the right if necessary. The first line of text will fill the heig |
| `secondCorner` | `Vector` | 可选 | Optional The other corner of the rectangle into which the text will be placed. Text will start at the left of the rectangle and extend to the right, overflowing the right if necessary. The first line of text will fill th |
| `mirrorHorizontal` | `boolean` | 可选 | Optional true for flipping text horizontally |
| `mirrorVertical` | `boolean` | 可选 | Optional true for flipping text vertically |

> 参数来自 `skText`。

#### 7.20.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.20.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.20.5 来源

https://cad.onshape.com/help/Content/Sketch/text.htm

### 7.21 Trim `Sketch/trim`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`TrimTarget`

#### 7.21.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`m`

Trim a curve to the first intersecting point or bounding geometry. If no intersection or bounding geometry is found, then the entire curve is deleted.

1. Click Trim tool icon.
2. Click entities to trim away.

> 操作说明提取自官方 Help `Sketch/trim.htm`。

#### 7.21.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `TrimTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `targets` | `SketchRef[]` | 见规范 `TrimTarget` |
| `boundary` | `SketchRef / EdgeRef` | 见规范 `TrimTarget` |
| `deleteIsolatedPoints` | `boolean` | 见规范 `TrimTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `TrimTarget`。

#### 7.21.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.21.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.21.5 来源

https://cad.onshape.com/help/Content/Sketch/trim.htm

### 7.22 Use `Sketch/use`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`UseTarget`

#### 7.22.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`u`

Project (or convert) an edge, edges, and silhouette edges of a part or sketch onto the active sketch plane.

1. Create a sketch or part.
2. Start another sketch.
3. Click Use tool icon, then an edge, edges, or silhouette edges from the first sketch or part.

> **注意**
> - When hovering over entities, a preview of the projected lines will appear.

> 操作说明提取自官方 Help `Sketch/use.htm`。

#### 7.22.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `UseTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `source` | `SketchRef / EdgeRef / FaceRef` | 见规范 `UseTarget` |
| `kind` | `"edge" / "silhouette"` | 见规范 `UseTarget` |
| `selectAllOnFace` | `boolean` | 见规范 `UseTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `UseTarget`。

#### 7.22.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.22.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.22.5 来源

https://cad.onshape.com/help/Content/Sketch/use.htm

### 7.23 Wrap `Sketch/wrap`

**UI 对应函数（FsDoc feature）**：—（无同名 feature 函数）
**本文目标接口（规范，非 Onshape 函数）**：`SketchWrapTarget`

#### 7.23.1 界面功能与操作

**可用位置**：Sketch

Wrap a surface or sketch entity around a cylinder or cone.

1. Select Wrap feature icon.
2. Select the Tools, which are faces or sketch regions that you are wrapping around the cylinder or cone.
3. Select the Target (the cylinder or cone you are wrapping faces or sketch regions around).
4. To change the position of the tools:
   - Angle - Change the degrees of tilt.
   - U shift - Move the result horizontally.
   - V shift - Move the result vertically.
5. Select the check mark when finished.

> 操作说明提取自官方 Help `Sketch/wrap.htm`；同一页面还包含：Steps for embossing or engraving、Steps for producing surfaces、Steps for splitting the target face。

#### 7.23.2 参数说明

**函数接口**

> 没有对应的 Onshape feature 函数；本文以目标接口 `SketchWrapTarget` 表达。

| 字段 | 类型 | 说明 |
|---|---|---|
| `tools` | `Array<SketchRegionRef / FaceRef>` | 见规范 `SketchWrapTarget` |
| `target` | `FaceRef` | 见规范 `SketchWrapTarget` |
| `angle` | `NumericInput` | 见规范 `SketchWrapTarget` |
| `uShift` | `NumericInput` | 见规范 `SketchWrapTarget` |
| `vShift` | `NumericInput` | 见规范 `SketchWrapTarget` |
| `result` | `{ kind: "surface" } / { kind: "solid"` | 见规范 `SketchWrapTarget` |

> FsDoc 无同名函数；参数来自本文目标接口 `SketchWrapTarget`。

#### 7.23.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 7.23.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 7.23.5 来源

https://cad.onshape.com/help/Content/Sketch/wrap.htm

## 8. Sketch · 约束

### 8.1 Coincident `Sketch/coincident`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.1.1 界面功能与操作

**可用位置**：Sketch, Drawing　　**快捷键**：`i`

Make two or more entities coincident, including a sketch entity and a plane.

1. Select the entities.
2. Click Coincident tool icon.

> 操作说明提取自官方 Help `Sketch/coincident.htm`。

#### 8.1.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.1.3 UI 设置

> 来自规范“参数与选项”表；具体默认值/交互以 Help 为准。

| 项 | 说明 |
|---|---|
| 实体集 | ≥2；每对建立重合 |
| 平面 | 可与草图实体重合 |
| 连续选择 | 工具开启期间持续建立 |

#### 8.1.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.1.5 来源

https://cad.onshape.com/help/Content/Sketch/coincident.htm

### 8.2 Concentric `Sketch/concentric`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.2.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`shift+o`

Make any point coincident with the center of an arc or circle by sharing a center point.

1. Select the circle.
2. Select the arc.
3. Select Concentric tool icon.

> 操作说明提取自官方 Help `Sketch/concentric.htm`。

#### 8.2.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.2.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.2.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.2.5 来源

https://cad.onshape.com/help/Content/Sketch/concentric.htm

### 8.3 Curvature `Sketch/curvature`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.3.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`shift+u`

Create curvature continuous transitions between sketch splines (and conics) and surrounding geometry.

1. Select the geometry involved.
2. Click Curvature icon.

> 操作说明提取自官方 Help `Sketch/curvature.htm`。

#### 8.3.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.3.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.3.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.3.5 来源

https://cad.onshape.com/help/Content/Sketch/curvature.htm

### 8.4 Dimension `Sketch/dimension`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.4.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`d`

Add horizontal, vertical, shortest distance, angular, diametrical, arc length, or radial dimensions to sketch geometry, as well as between sketch geometry and planes. You are able to specify dimensions as driven (reference) or driving.

1. Click Dimension tool icon or press the d key.
2. Select the entity (or entities between which) to dimension and the location of the dimension. The selected entity or entities are highlighted (browser only), and the Dimension context dialog opens on the placement of the dimension. See Dimension context dialog for more information.
3. Enter a value and press Enter to accept the value. You can also use a variable for a dimension, simply enter "=#" and the variable name, as in: =#d.

> 操作说明提取自官方 Help `Sketch/dimension.htm`。

#### 8.4.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.4.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.4.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.4.5 来源

https://cad.onshape.com/help/Content/Sketch/dimension.htm

### 8.5 Equal `Sketch/equal`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.5.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`e`

Make multiple lines equal in length, or multiple arcs equal in radii.

1. Select two or more sketch curves.
2. Click Equal tool icon.

> 操作说明提取自官方 Help `Sketch/equal.htm`。

#### 8.5.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.5.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.5.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.5.5 来源

https://cad.onshape.com/help/Content/Sketch/equal.htm

### 8.6 Fix `Sketch/fix`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.6.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`shift+j`

Ground a sketch entity on the sketch plane so that it does not move.

1. Select a sketch entity.
2. Click Fix tool icon.

> 操作说明提取自官方 Help `Sketch/fix.htm`。

#### 8.6.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.6.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.6.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.6.5 来源

https://cad.onshape.com/help/Content/Sketch/fix.htm

### 8.7 Flow `Sketch/flow`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.7.1 界面功能与操作

**可用位置**：Sketch

Create flow continuous transitions (G3) between sketch splines (and conics) and surrounding geometry. Position, tangency, curvature, and the rate of change of curvature all match where the curves join. Use Flow when you need a smoother transition than Curvature provides, for example on aesthetic surfaces or motion paths.

1. Select the two curves, and then click the Flow icon ( Flow icon ).
2. Click the Flow icon ( Flow icon ), and then select the two curves.

> 操作说明提取自官方 Help `Sketch/flow.htm`。

#### 8.7.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.7.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.7.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.7.5 来源

https://cad.onshape.com/help/Content/Sketch/flow.htm

### 8.8 Horizontal `Sketch/horizontal`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.8.1 界面功能与操作

**可用位置**：Sketch, Drawing　　**快捷键**：`h`

Make one or more lines, or sets of points, align horizontally.

1. Select one or more lines or points.
2. Click Horizontal tool icon.

> 操作说明提取自官方 Help `Sketch/horizontal.htm`。

#### 8.8.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.8.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.8.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.8.5 来源

https://cad.onshape.com/help/Content/Sketch/horizontal.htm

### 8.9 Midpoint `Sketch/midpoint`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.9.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`shift+m`

Constrain a point to the midpoint of a line or arc.

1. Select a line and a point, or select an arc and a point.
2. Click the Midpoint icon ( Midpoint tool icon ).

> 操作说明提取自官方 Help `Sketch/midpoint.htm`。

#### 8.9.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.9.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.9.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.9.5 来源

https://cad.onshape.com/help/Content/Sketch/midpoint.htm

### 8.10 Normal `Sketch/normal`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.10.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`shift+k`

Make a line and curve, or a curve and a plane normal to each other.

1. Select a line and a curve, or a curve and a plane.
2. Click Normal constraint icon.

> 操作说明提取自官方 Help `Sketch/normal.htm`。

#### 8.10.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.10.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.10.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.10.5 来源

https://cad.onshape.com/help/Content/Sketch/normal.htm

### 8.11 Parallel `Sketch/parallel`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.11.1 界面功能与操作

**可用位置**：Sketch, Drawing　　**快捷键**：`b`

Make two or more lines parallel.

1. Select each line.
2. Click Parallel constraint tool icon.

> 操作说明提取自官方 Help `Sketch/parallel.htm`。

#### 8.11.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.11.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.11.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.11.5 来源

https://cad.onshape.com/help/Content/Sketch/parallel.htm

### 8.12 Perpendicular `Sketch/perpendicular`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.12.1 界面功能与操作

**可用位置**：Sketch, Drawing　　**快捷键**：`shift+l`

Form a right angle between two lines.

1. Select two lines.
2. Click Perpendicular constraint tool icon.

> 操作说明提取自官方 Help `Sketch/perpendicular.htm`。

#### 8.12.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.12.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.12.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.12.5 来源

https://cad.onshape.com/help/Content/Sketch/perpendicular.htm

### 8.13 Pierce `Sketch/pierce`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.13.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`shift+g`

Constrain a sketch entity (point or curve) to be coincident with the intersection point of its sketch plane and an arbitrary curve that is not in its sketch plane. The sketch entity is now constrained to be coincident with the point of intersection.

1. Select a sketch point or curve and an edge outside of the sketch (intersecting with the sketch plane).
2. Click Pierce constraint tool icon.

> 操作说明提取自官方 Help `Sketch/pierce.htm`。

#### 8.13.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.13.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.13.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.13.5 来源

https://cad.onshape.com/help/Content/Sketch/pierce.htm

### 8.14 Symmetric `Sketch/symmetric`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.14.1 界面功能与操作

**可用位置**：Sketch　　**快捷键**：`shift+q`

Constrain two geometries (of the same type) to be symmetric relative to a line.

1. Pre-select a line, or linear edge.
2. Select two other geometries (of similar type to each other).
3. Click Symmetric tool icon.

> 操作说明提取自官方 Help `Sketch/symmetric.htm`。

#### 8.14.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.14.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.14.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.14.5 来源

https://cad.onshape.com/help/Content/Sketch/symmetric.htm

### 8.15 Tangent `Sketch/tangent`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.15.1 界面功能与操作

**可用位置**：Sketch, Drawing　　**快捷键**：`t`

Form a tangent relation between two curves, or between a curve and a plane.

1. In the graphics area, select two or more curves.
2. Click Tangent tool icon or press the T key.

> 操作说明提取自官方 Help `Sketch/tangent.htm`。

#### 8.15.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.15.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.15.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.15.5 来源

https://cad.onshape.com/help/Content/Sketch/tangent.htm

### 8.16 Vertical `Sketch/vertical`

**UI 对应函数（FsDoc feature）**：`skConstraint`

#### 8.16.1 界面功能与操作

**可用位置**：Sketch, Drawing　　**快捷键**：`v`

Make one or more lines, or sets of points, align vertically.

1. Select one or more lines or points.
2. Click Vertical tool icon.

> 操作说明提取自官方 Help `Sketch/vertical.htm`。

#### 8.16.2 参数说明

**函数接口**

```ts
skConstraint(
  context: Context,
  id: Id,
  definition: {
    constraintType: ConstraintType;
    length?: ValueWithUnits;
    angle?: ValueWithUnits;
  },
): void
```

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

> 参数来自 `skConstraint`。

#### 8.16.3 UI 设置

无独立参数面板或规范未列设置项；见 Help 页面。

#### 8.16.4 截图

该工具在画布内直接操作，没有可单独截图的设置对话框；操作方式见上文“界面功能与操作”。

#### 8.16.5 来源

https://cad.onshape.com/help/Content/Sketch/vertical.htm

---

> 生成命令：`node _local-dev/onshape-spec/build-ui-detail-doc.cjs`。
> 总表见 `ONSHAPE-UI-FUNCTION-MAP.md`；参数明细见五层接口文档。
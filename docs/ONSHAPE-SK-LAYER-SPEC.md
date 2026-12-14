# Onshape sk 层接口规范（草图实体/约束）

| 项目 | 内容 |
|---|---|
| 版本 | v0.6（字段对齐见主规范附录 I.5；大纲编号 A.1.1 起） |
| 日期 | 2026-12-02 |
| 范围 | **15 个 `sk*` 函数**（草图实体、约束、求解） |
| 数据源 | `docs/reference/onshape/functions.json`（FsDoc library.html） |
| 字段对齐 | 见 `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` 附录 I.5（本文件提供签名与参数表） |
| 定位 | Onshape **草图构造层**接口参考；不是 LubanCAD 后端草图 API |

## 0. 读法

- **sk 层**：在 Onshape 草图中添加实体/约束，最后用 `skSolve` 求解。
- 典型调用：`skPoint` / `skLineSegment` / `skCircle` / `skArc` → `skConstraint` → `skSolve`。
- 本文件只写 sk 层；feature/op/helper 见 `FSDOC-FUNCTION-INDEX.md` 与 `ONSHAPE-OP-LAYER-SPEC.md`。

函数签名用 TypeScript 风格：`value` 的字段、返回类型都写在函数签名里；`?` = 可选，注释里标 `Required if ...` = 条件必填。

## 1. 分组统计

| 组 | 数量 |
|---|---:|
| A. 草图实体 | 13 |
| B. 约束与求解 | 2 |
| **合计** | **15** |

## 2. 与规范条款的映射

| sk 函数 | 规范条款 |
|---|---|
| `skPoint` | `Sketch/point`（§3.4.1） |
| `skLineSegment` | `Sketch/line`（§3.4.2） |
| `skCircle` | `Sketch/circle`（§3.4.3） |
| `skArc` | `Sketch/arc`（§3.4.4） |
| `skFitSpline` | `Sketch/spline`（§3.4.5） |
| `skRectangle` | `Sketch/rectangle`（§3.6.1） |
| `skEllipse` | `Sketch/ellipse`（§3.6.2） |
| `skEllipticalArc` | `Sketch/elliptical-arc`（§3.6.3） |
| `skRegularPolygon` | `Sketch/polygon`（§3.6.5） |
| `skBezier` | `Sketch/bezier`（§3.6.6） |
| `skText` | `Sketch/text`（§3.6.7） |
| `skImage` | `Sketch/insert_image`（§3.7.13） |
| `skPolyline` | 无独立页面（多段线/多边形组合） |
| `skConstraint` | §3.5 约束族（`skConstraint` + `constraintType`） |
| `skSolve` | 无 UI 页面（求解器内部） |

## 3. 与运行时草图契约的区别

- Onshape `sk*`：FeatureScript 草图构造 API，在 Onshape 草图上下文执行。
- LubanCAD：`SketchEntityDto` / `SketchConstraintDto` + `insertSketch` / `updateSketch`，不是 `sk*` API。
- 本文只做语义/字段参考；不要在后端直接调用 `sk*`。

## A. 草图实体（13）

### A.1 `skPoint`  
Add a point to a sketch.

```ts
skPoint(
  sketch: Sketch,
  pointId: string,
  value: {
    position: Vector; // EXAMPLE vector(0, 1) * inch
  },
): { pointId: unknown }
```

#### A.1.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `position` | `Vector` | 必填 | EXAMPLE vector(0, 1) * inch |

#### A.1.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `pointId` | — |  |

规范条款：`Sketch/point`（§3.4.1）

来源：https://cad.onshape.com/FsDoc/library.html#skPoint-Sketch-string-map

### A.2 `skLineSegment`  
Add a line segment to a sketch.

```ts
skLineSegment(
  sketch: Sketch,
  lineId: string,
  value: {
    start: Vector; // EXAMPLE vector(0, 0) * inch
    end: Vector; // EXAMPLE vector(1, 1) * inch
    construction?: boolean; // Optional true for a construction line
  },
): { startId: unknown; endId: unknown }
```

#### A.2.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `start` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `end` | `Vector` | 必填 | EXAMPLE vector(1, 1) * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.2.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `startId` | — |  |
| `endId` | — |  |

规范条款：`Sketch/line`（§3.4.2）

来源：https://cad.onshape.com/FsDoc/library.html#skLineSegment-Sketch-string-map

### A.3 `skCircle`  
Add a circle to a sketch.

```ts
skCircle(
  sketch: Sketch,
  circleId: string,
  value: {
    center: Vector; // EXAMPLE vector(0, 0) * inch
    radius: ValueWithUnits; // EXAMPLE 1 * inch
    construction?: boolean; // Optional true for a construction line
  },
): { centerId: unknown }
```

#### A.3.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `radius` | `ValueWithUnits` | 必填 | EXAMPLE 1 * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.3.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `centerId` | — |  |

规范条款：`Sketch/circle`（§3.4.3）

来源：https://cad.onshape.com/FsDoc/library.html#skCircle-Sketch-string-map

### A.4 `skArc`  
Add an arc through three points to a sketch.

```ts
skArc(
  sketch: Sketch,
  arcId: string,
  value: {
    start: Vector; // EXAMPLE vector(1, 0) * inch
    mid: Vector; // EXAMPLE vector(0, 1) * inch
    end: Vector; // EXAMPLE vector(-1, 0) * inch
    construction?: boolean; // Optional true for a construction line
  },
): { startId: unknown; endId: unknown }
```

#### A.4.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `start` | `Vector` | 必填 | EXAMPLE vector(1, 0) * inch |
| `mid` | `Vector` | 必填 | EXAMPLE vector(0, 1) * inch |
| `end` | `Vector` | 必填 | EXAMPLE vector(-1, 0) * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.4.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `startId` | — |  |
| `endId` | — |  |

规范条款：`Sketch/arc`（§3.4.4）

来源：https://cad.onshape.com/FsDoc/library.html#skArc-Sketch-string-map

### A.5 `skEllipse`  
Add an ellipse to a sketch.

```ts
skEllipse(
  sketch: Sketch,
  ellipseId: string,
  value: {
    center: Vector; // EXAMPLE vector(0, 0) * inch
    majorRadius: ValueWithUnits; // EXAMPLE 2 * inch
    minorRadius: ValueWithUnits; // EXAMPLE 1 * inch
    majorAxis?: Vector; // Optional A unitless 2D direction, specifying the orientation of the major axis
    construction?: boolean; // Optional true for a construction line
  },
): { centerId: unknown }
```

#### A.5.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `majorRadius` | `ValueWithUnits` | 必填 | EXAMPLE 2 * inch |
| `minorRadius` | `ValueWithUnits` | 必填 | EXAMPLE 1 * inch |
| `majorAxis` | `Vector` | 可选 | Optional A unitless 2D direction, specifying the orientation of the major axis |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.5.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `centerId` | — |  |

规范条款：`Sketch/ellipse`（§3.6.2）

来源：https://cad.onshape.com/FsDoc/library.html#skEllipse-Sketch-string-map

### A.6 `skEllipticalArc`  
Add an elliptical arc to a sketch. The ellipse has a period of 1, a parameter of 0 at the major axis and 0.25 at the minor axis. The arc is drawn counterclockwise from the start point to the end point.

```ts
skEllipticalArc(
  sketch: Sketch,
  arcId: string,
  value: {
    center: Vector; // EXAMPLE vector(0, 0) * inch
    majorAxis: Vector; // The direction, in sketch coordinates, in which the major axis of the ellipse lies. EXAMPLE normalize(vector(1, 1))
    minorRadius: ValueWithUnits; // A non-negative value with length units. EXAMPLE 1 * inch
    majorRadius: ValueWithUnits; // A non-negative value with length units. Does not need to be greater than the minor radius. EXAMPLE 2 * inch
    startParameter: number; // The parameter of the start point. EXAMPLE 0
    endParameter: number; // The parameter of the end point. EXAMPLE 0.25
    construction?: boolean; // Optional true for a construction line
  },
): { startId: unknown; endId: unknown }
```

#### A.6.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `majorAxis` | `Vector` | 必填 | The direction, in sketch coordinates, in which the major axis of the ellipse lies. EXAMPLE normalize(vector(1, 1)) |
| `minorRadius` | `ValueWithUnits` | 必填 | A non-negative value with length units. EXAMPLE 1 * inch |
| `majorRadius` | `ValueWithUnits` | 必填 | A non-negative value with length units. Does not need to be greater than the minor radius. EXAMPLE 2 * inch |
| `startParameter` | `number` | 必填 | The parameter of the start point. EXAMPLE 0 |
| `endParameter` | `number` | 必填 | The parameter of the end point. EXAMPLE 0.25 |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.6.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `startId` | — |  |
| `endId` | — |  |

规范条款：`Sketch/elliptical-arc`（§3.6.3）

来源：https://cad.onshape.com/FsDoc/library.html#skEllipticalArc-Sketch-string-map

### A.7 `skBezier`  
Create a Bezier curve from the given control points.

```ts
skBezier(
  sketch: Sketch,
  bezierId: string,
  value: {
    points: unknown; // An array of points. EXAMPLE [ vector( 0, 0) * inch, vector( 0, 1) * inch, vector( 1, 1) * inch, vector( 1, 0) * inch ]
    construction?: boolean; // Optional true for a construction line
  },
): void
```

#### A.7.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | — | 必填 | An array of points. EXAMPLE [ vector( 0, 0) * inch, vector( 0, 1) * inch, vector( 1, 1) * inch, vector( 1, 0) * inch ] |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.7.2 返回值

无返回值（`void`）。

规范条款：`Sketch/bezier`（§3.6.6）

来源：https://cad.onshape.com/FsDoc/library.html#skBezier-Sketch-string-map

### A.8 `skFitSpline`  
Create an interpolated spline through the given points.

```ts
skFitSpline(
  sketch: Sketch,
  splineId: string,
  value: {
    points: unknown; // An array of points. If the start and end points are the same, the spline is closed. EXAMPLE [ vector( 0, 0) * inch, vector( 0, -1) * inch, vector( 1, 1) * inch, vector(-1, 0) * ...
    parameters?: unknown; // Optional An array of doubles, parameters corresponding to the points.
    construction?: boolean; // Optional true for a construction line
    startDerivative?: Vector; // Optional A 2D Vector with length units that specifies the derivative at the start of the resulting spline. Ignored if spline is closed.
    endDerivative?: Vector; // Optional A 2D Vector with length units that specifies the derivative at the end of the resulting spline. Ignored if spline is closed.
  },
): void
```

#### A.8.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | — | 必填 | An array of points. If the start and end points are the same, the spline is closed. EXAMPLE [ vector( 0, 0) * inch, vector( 0, -1) * inch, vector( 1, 1) * inch, vector(-1, 0) * inch, vector( 0, 0) * inch ] |
| `parameters` | — | 可选 | Optional An array of doubles, parameters corresponding to the points. |
| `construction` | `boolean` | 可选 | Optional true for a construction line |
| `startDerivative` | `Vector` | 可选 | Optional A 2D Vector with length units that specifies the derivative at the start of the resulting spline. Ignored if spline is closed. |
| `endDerivative` | `Vector` | 可选 | Optional A 2D Vector with length units that specifies the derivative at the end of the resulting spline. Ignored if spline is closed. |

#### A.8.2 返回值

无返回值（`void`）。

规范条款：`Sketch/spline`（§3.4.5）

来源：https://cad.onshape.com/FsDoc/library.html#skFitSpline-Sketch-string-map

### A.9 `skRegularPolygon`  
Add a regular polygon to the sketch. Unconstrained.

```ts
skRegularPolygon(
  sketch: Sketch,
  polygonId: string,
  value: {
    center: Vector; // EXAMPLE vector(0, 0) * inch
    firstVertex: Vector; // Distance to the center determines the radius. EXAMPLE vector(0, 1) * inch
    sides: number; // Number of polygon sides. Must be an integer 3 or greater.
    construction?: boolean; // Optional true for a construction line
  },
): void
```

#### A.9.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `center` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `firstVertex` | `Vector` | 必填 | Distance to the center determines the radius. EXAMPLE vector(0, 1) * inch |
| `sides` | `number` | 必填 | Number of polygon sides. Must be an integer 3 or greater. |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.9.2 返回值

无返回值（`void`）。

规范条款：`Sketch/polygon`（§3.6.5）

来源：https://cad.onshape.com/FsDoc/library.html#skRegularPolygon-Sketch-string-map

### A.10 `skRectangle`  
Add a rectangle (four line segments, properly constrained) to a sketch.

```ts
skRectangle(
  sketch: Sketch,
  rectangleId: string,
  value: {
    firstCorner: Vector; // EXAMPLE vector(0, 0) * inch
    secondCorner: Vector; // EXAMPLE vector(1, 1) * inch
    construction?: boolean; // Optional true for a construction line
  },
): void
```

#### A.10.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `firstCorner` | `Vector` | 必填 | EXAMPLE vector(0, 0) * inch |
| `secondCorner` | `Vector` | 必填 | EXAMPLE vector(1, 1) * inch |
| `construction` | `boolean` | 可选 | Optional true for a construction line |

#### A.10.2 返回值

无返回值（`void`）。

规范条款：`Sketch/rectangle`（§3.6.1）

来源：https://cad.onshape.com/FsDoc/library.html#skRectangle-Sketch-string-map

### A.11 `skText`  
Add a text rectangle to a sketch.

```ts
skText(
  sketch: Sketch,
  textId: string,
  value: {
    text: string; // A string of text to write. May contain newlines (encoded as \n ).
    fontName: string; // A font name, with extension ".ttf" or ".otf". To change font weight, replace "-Regular" with "-Bold", "-Italic", or "-BoldItalic". Must be one of the following fonts: EXAMPLE "O...
    construction?: boolean; // Optional true for a construction line
    firstCorner?: Vector; // Optional One corner of the rectangle into which the text will be placed. Text will start at the left of the rectangle and extend to the right, overflowing the right if necessary...
    secondCorner?: Vector; // Optional The other corner of the rectangle into which the text will be placed. Text will start at the left of the rectangle and extend to the right, overflowing the right if nec...
    mirrorHorizontal?: boolean; // Optional true for flipping text horizontally
    mirrorVertical?: boolean; // Optional true for flipping text vertically
  },
): { textId: unknown }
```

#### A.11.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `text` | `string` | 必填 | A string of text to write. May contain newlines (encoded as \n ). |
| `fontName` | `string` | 必填 | A font name, with extension ".ttf" or ".otf". To change font weight, replace "-Regular" with "-Bold", "-Italic", or "-BoldItalic". Must be one of the following fonts: EXAMPLE "OpenSans-Regular.ttf" Sans-serif font. Defau |
| `construction` | `boolean` | 可选 | Optional true for a construction line |
| `firstCorner` | `Vector` | 可选 | Optional One corner of the rectangle into which the text will be placed. Text will start at the left of the rectangle and extend to the right, overflowing the right if necessary. The first line of text will fill the heig |
| `secondCorner` | `Vector` | 可选 | Optional The other corner of the rectangle into which the text will be placed. Text will start at the left of the rectangle and extend to the right, overflowing the right if necessary. The first line of text will fill th |
| `mirrorHorizontal` | `boolean` | 可选 | Optional true for flipping text horizontally |
| `mirrorVertical` | `boolean` | 可选 | Optional true for flipping text vertically |

#### A.11.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `textId` | — |  |

规范条款：`Sketch/text`（§3.6.7）

来源：https://cad.onshape.com/FsDoc/library.html#skText-Sketch-string-map

### A.12 `skImage`  
Add an image rectangle and return ids of corner points.

```ts
skImage(
  sketch: Sketch,
  imageId: string,
  value: {
    blobInfo: map; // EXAMPLE BLOB_DATA will use the image from an image file imported into this Feature Studio. EXAMPLE MyImage::BLOB_DATA will use an image imported into the namespace MyImage (e.g....
    firstCorner: Vector; // One corner of the rectangle into which the image will be placed. EXAMPLE vector(0, 0) * inch
    secondCorner: Vector; // The other corner of the rectangle into which the image will be placed. EXAMPLE vector(1, 1) * inch
  },
): { imageId: unknown }
```

#### A.12.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `blobInfo` | `map` | 必填 | EXAMPLE BLOB_DATA will use the image from an image file imported into this Feature Studio. EXAMPLE MyImage::BLOB_DATA will use an image imported into the namespace MyImage (e.g. using MyImage::import(...) ) |
| `firstCorner` | `Vector` | 必填 | One corner of the rectangle into which the image will be placed. EXAMPLE vector(0, 0) * inch |
| `secondCorner` | `Vector` | 必填 | The other corner of the rectangle into which the image will be placed. EXAMPLE vector(1, 1) * inch |

#### A.12.2 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `imageId` | — |  |

规范条款：`Sketch/insert_image`（§3.7.13）

来源：https://cad.onshape.com/FsDoc/library.html#skImage-Sketch-string-map

### A.13 `skPolyline`  
Add a polyline (line segments, optionally with constrained endpoints) or a polygon to a sketch.

```ts
skPolyline(
  sketch: Sketch,
  polylineId: string,
  value: {
    points: array; // An array of points, each a Vector of two lengths. If first and last point are the same, the polyline is closed. EXAMPLE [ vector( 0, 0) * inch, vector( 0, -1) * inch, vector( 1,...
    construction?: boolean; // Optional true for a construction line. Default false.
    constrained?: boolean; // Optional true if constraints should be created. Default false.
  },
): void
```

#### A.13.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | `array` | 必填 | An array of points, each a Vector of two lengths. If first and last point are the same, the polyline is closed. EXAMPLE [ vector( 0, 0) * inch, vector( 0, -1) * inch, vector( 1, 1) * inch, vector(-1, 0) * inch, vector( 0 |
| `construction` | `boolean` | 可选 | Optional true for a construction line. Default false. |
| `constrained` | `boolean` | 可选 | Optional true if constraints should be created. Default false. |

#### A.13.2 返回值

无返回值（`void`）。

规范条款：无独立页面（多段线/多边形组合）

来源：https://cad.onshape.com/FsDoc/library.html#skPolyline-Sketch-string-map

## B. 约束与求解（2）

### B.1 `skConstraint`  
Add a constraint.

```ts
skConstraint(
  sketch: Sketch,
  constraintId: string,
  value: {
    constraintType: ConstraintType;
    length?: ValueWithUnits; // Optional For constraints that require a length. Must have length units.
    angle?: ValueWithUnits; // Optional For constraints that require a angle. Must have angle units.
  },
): void
```

#### B.1.1 参数说明（`value` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `constraintType` | `ConstraintType` | — |  |
| `length` | `ValueWithUnits` | 可选 | Optional For constraints that require a length. Must have length units. |
| `angle` | `ValueWithUnits` | 可选 | Optional For constraints that require a angle. Must have angle units. |

#### B.1.2 返回值

无返回值（`void`）。

规范条款：§3.5 约束族（`skConstraint` + `constraintType`）

来源：https://cad.onshape.com/FsDoc/library.html#skConstraint-Sketch-string-map

### B.2 `skSolve`  
Solve any constraints in the sketch and add all sketch entities form the sketch to its context.

```ts
skSolve(sketch: Sketch): void
```

#### B.2.1 参数说明（`value` 字段）

无参数（只对草图求解）。

#### B.2.2 返回值

无返回值（`void`）。

规范条款：无 UI 页面（求解器内部）

来源：https://cad.onshape.com/FsDoc/library.html#skSolve-Sketch

---

> 生成命令：`node _local-dev/onshape-spec/build-sk-layer-doc.cjs`。
> 修改 `functions.json` 后重新生成；不要手工编辑本文件。
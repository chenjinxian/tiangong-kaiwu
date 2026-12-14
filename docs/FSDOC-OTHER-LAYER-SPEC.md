# FsDoc 其它内部/支撑函数规范

| 项目 | 内容 |
|---|---|
| 版本 | v0.1（由 FsDoc 生成） |
| 日期 | 2026-12-01 |
| 范围 | **305 个函数** |
| 数据源 | `docs/reference/onshape/functions.json` |
| 定位 | 其它层是未登记为 feature/helper 的支撑函数（钣金/框架/PCB/几何内部等）；op/sk 已有独立文档，不在此列。 |

## 0. 读法

- 每个函数包含：语义描述、函数签名、参数说明、返回值、来源。
- feature 层签名用 TypeScript 风格，`definition` 字段和返回类型写在签名里；helper/other 保留 FsDoc 原始签名。
- `?` = 可选；注释/必填列里的 `Required if ...` = 条件必填。

## 1. 分组统计

| 组 | 数量 |
|---|---:|
| frame | 6 |
| pcb | 5 |
| sheetMetal | 4 |
| are | 3 |
| clear | 3 |
| cluster | 3 |
| compute | 3 |
| curvature | 3 |
| evaluate | 3 |
| feature | 3 |
| flip | 3 |
| identity | 3 |
| map | 3 |
| parse | 3 |
| remove | 3 |
| replace | 3 |
| report | 3 |
| routing | 3 |
| scale | 3 |
| separate | 3 |
| string | 3 |
| update | 3 |
| append | 2 |
| approximate | 2 |
| arg | 2 |
| atan | 2 |
| b | 2 |
| body | 2 |
| call | 2 |
| concatenate | 2 |
| convert | 2 |
| curve | 2 |
| delete | 2 |
| edge | 2 |
| exp | 2 |
| extend | 2 |
| index | 2 |
| insert | 2 |
| join | 2 |
| knot | 2 |
| last | 2 |
| library | 2 |
| log | 2 |
| matrix | 2 |
| measure | 2 |
| multiple | 2 |
| on | 2 |
| other | 2 |
| perpendicular | 2 |
| print | 2 |
| process | 2 |
| rotate | 2 |
| rotation | 2 |
| round | 2 |
| sm | 2 |
| split | 2 |
| surface | 2 |
| to | 2 |
| tolerance | 2 |
| values | 2 |
| vector | 2 |
| world | 2 |
| zero | 2 |
| abs | 1 |
| acos | 1 |
| acosh | 1 |
| additional | 1 |
| adjust | 1 |
| align | 1 |
| angle | 1 |
| angular | 1 |
| annotate | 1 |
| any | 1 |
| apply | 1 |
| approximation | 1 |
| as | 1 |
| asin | 1 |
| asinh | 1 |
| assign | 1 |
| associate | 1 |
| atanh | 1 |
| average | 1 |
| boundary | 1 |
| build | 1 |
| c | 1 |
| ceil | 1 |
| check | 1 |
| circle | 1 |
| clamp | 1 |
| collect | 1 |
| collinear | 1 |
| color | 1 |
| combine | 1 |
| composite | 1 |
| cone | 1 |
| connected | 1 |
| constrained | 1 |
| construct | 1 |
| control | 1 |
| coord | 1 |
| coplanar | 1 |
| copy | 1 |
| cos | 1 |
| cosh | 1 |
| cross | 1 |
| cube | 1 |
| cwise | 1 |
| cylinder | 1 |
| debug | 1 |
| deduplicate | 1 |
| default | 1 |
| derip | 1 |
| derive | 1 |
| determinant | 1 |
| diagonal | 1 |
| dissolve | 1 |
| dot | 1 |
| draft | 1 |
| dummy | 1 |
| edit | 1 |
| elevate | 1 |
| ellipse | 1 |
| ends | 1 |
| extract | 1 |
| face | 1 |
| faulty | 1 |
| fill | 1 |
| filter | 1 |
| find | 1 |
| first | 1 |
| fit | 1 |
| floor | 1 |
| fold | 1 |
| follow | 1 |
| for | 1 |
| from | 1 |
| full | 1 |
| group | 1 |
| has | 1 |
| hypot | 1 |
| import | 1 |
| initial | 1 |
| inside | 1 |
| instantiate | 1 |
| intersect | 1 |
| intersection | 1 |
| inverse | 1 |
| isocline | 1 |
| isoparametric | 1 |
| jog | 1 |
| keys | 1 |
| length | 1 |
| line | 1 |
| linear | 1 |
| match | 1 |
| matched | 1 |
| mate | 1 |
| material | 1 |
| max | 1 |
| memoize | 1 |
| merge | 1 |
| mesh | 1 |
| min | 1 |
| mirror | 1 |
| move | 1 |
| norm | 1 |
| normalize | 1 |
| parallel | 1 |
| partition | 1 |
| persistent | 1 |
| points | 1 |
| prepare | 1 |
| println | 1 |
| project | 1 |
| range | 1 |
| reciprocal | 1 |
| regen | 1 |
| remap | 1 |
| repeat | 1 |
| resize | 1 |
| reverse | 1 |
| ruled | 1 |
| sanitize | 1 |
| scalar | 1 |
| section | 1 |
| select | 1 |
| sin | 1 |
| sinh | 1 |
| size | 1 |
| sketch | 1 |
| sort | 1 |
| sphere | 1 |
| sqrt | 1 |
| squared | 1 |
| starts | 1 |
| sub | 1 |
| substring | 1 |
| sum | 1 |
| svd | 1 |
| swept | 1 |
| tan | 1 |
| tanh | 1 |
| template | 1 |
| toggle | 1 |
| toleranced | 1 |
| torus | 1 |
| transpose | 1 |
| triad | 1 |
| unstable | 1 |
| validate | 1 |
| value | 1 |
| wrap | 1 |
| y | 1 |
| zip | 1 |
| **合计** | **305** |

## frame（6）

### `cutlistAttribute`  
Construct a CutlistAttribute .

```text
cutlistAttribute(featureId is Id , table is Table )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cutlistAttribute-Id-Table

### `cutlistEditLogic`  
internal

```text
cutlistEditLogic(context is Context , id is Id , oldDefinition is map , definition is map , isCreating is boolean )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cutlistEditLogic-Context-Id-map-map-boolean

### `frameAuxiliaryPartAttribute`  
Construct a FrameAuxiliaryPartAttribute .

```text
frameAuxiliaryPartAttribute(definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#frameAuxiliaryPartAttribute-map

### `frameProfileAttribute`  
Construct a FrameProfileAttribute .

```text
frameProfileAttribute(value is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#frameProfileAttribute-map

### `frameTopologyAttributeForCapFace`  
Construct a FrameTopologyAttribute for CAP_FACE .

```text
frameTopologyAttributeForCapFace(isStartFace is boolean , isFrameTerminus is boolean , isCompositeTerminus is boolean )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#frameTopologyAttributeForCapFace-boolean-boolean-boolean

### `frameTopologyAttributeForSwept`  
Construct a FrameTopologyAttribute for SWEPT_* types.

```text
frameTopologyAttributeForSwept(topologyType is FrameTopologyType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#frameTopologyAttributeForSwept-FrameTopologyType

## pcb（5）

### `pcbBendLineEndPoint`  
Returns the end point of a bend line from its PcbBendLineInfo .

```text
pcbBendLineEndPoint(bendLineInfo is PcbBendLineInfo )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#pcbBendLineEndPoint-PcbBendLineInfo

### `pcbBendLineInfo`  
Creates a PcbBendLineInfo from the bend line start and end points, bend angle, bend radius, and bend direction.

```text
pcbBendLineInfo(coordSystemId is string , startPoint is Vector , endPoint is Vector , angle is ValueWithUnits , radius is ValueWithUnits , bendUp is boolean )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `coordSystemId` | `string` | 顶层 | A unique identifier for this bend line's persistent coordinate system. |
| `startPoint` | `Vector` | 顶层 | The 3D start point of the bend centerline in world space. |
| `endPoint` | `Vector` | 顶层 | The 3D end point of the bend centerline in world space. |
| `angle` | `ValueWithUnits` | 顶层 | The bend angle. |
| `radius` | `ValueWithUnits` | 顶层 | The bend radius. |
| `bendUp` | `boolean` | 顶层 | The bend direction. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#pcbBendLineInfo-string-Vector-Vector-ValueWithUnits-ValueWithUnits-boolean

### `pcbBendLineStartPoint`  
Returns the start point of a bend line from its PcbBendLineInfo .

```text
pcbBendLineStartPoint(bendLineInfo is PcbBendLineInfo )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#pcbBendLineStartPoint-PcbBendLineInfo

### `pcbEnd`  
Combines the Unfold and Finish operations into a single step, intended for use with flexible PCB models. First unfolds the selected bends or rolled walls, then deactivates the PCB model of the specified parts. This feature removes the PCB model from the flat pattern.

```text
pcbEnd(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `unfoldType` | `PcbUnfoldType` | 子字段 | If UNFOLD_ALL , unfold all bends in the selected part. If UNFOLD_SELECTED , only the entities specified by entitiesToUnfold are unfolded. Default is UNFOLD_ALL . |
| `entitiesToUnfold` | `Query` | 子字段 | Required if unfoldType is UNFOLD_SELECTED Specific bend or non-planar faces to unfold. |
| `holdEntity` | `Query` | 子字段 | Required if unfoldType is not UNFOLD_NONE A wall face or bounding edge that remains fixed during the unfold. |
| `pcbPart` | `Query` | 子字段 | The PCB model body to deactivate (finish). |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#pcbEnd-Context-Id-map

### `pcbStart`  
Initializes a Flex PCB model by converting existing parts, extruding sketch curves, or thickening the selected faces or sketch regions. All operations on an active PCB model will automatically be represented in the flat pattern and the table. PCB models may consist of multiple parts. Multiple PCB models can be active.

```text
pcbStart(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#pcbStart-Context-Id-map

## sheetMetal（4）

### `sheetMetalDeripCall`  
Wrapper around opEdgeChange used in sheet metal operations to handle remapping of cornerBreak data

```text
sheetMetalDeripCall(context is Context , id is Id , edges is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalDeripCall-Context-Id-Query

### `sheetMetalEdgeChangeCall`  
Wrapper around opEdgeChange used in sheet metal operations to handle remapping of cornerBreak data

```text
sheetMetalEdgeChangeCall(context is Context , id is Id , edges is Query , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalEdgeChangeCall-Context-Id-Query-map

### `sheetMetalExtendSheetBodyCall`  
Wrapper around opExtendSheetBody used in sheet metal operations to handle remapping of cornerBreak data

```text
sheetMetalExtendSheetBodyCall(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalExtendSheetBodyCall-Context-Id-map

### `sheetMetalModelParameters`  
A predicate containing the parameters required to define all parameters for a sheet metal model.

```text
sheetMetalModelParameters(definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalModelParameters-map

## are（3）

### `areEntitiesFromSingleActiveSheetMetalModel`  
Check if all entities belong to the same active sheet metal model

```text
areEntitiesFromSingleActiveSheetMetalModel(context is Context , entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#areEntitiesFromSingleActiveSheetMetalModel-Context-Query

### `areEntitiesFromSingleSheetMetalModel`  
Check if all entities belong to the same sheet metal model

```text
areEntitiesFromSingleSheetMetalModel(context is Context , entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#areEntitiesFromSingleSheetMetalModel-Context-Query

### `areQueriesEquivalent`  
Returns true if the supplied queries evaluate to the same set of entities. This function is order-invariant, so if the two queries evaluate to the same entities, but in a different order, the function will still return true .

```text
areQueriesEquivalent(context is Context , first is Query , second is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#areQueriesEquivalent-Context-Query-Query

## clear（3）

### `clearFeatureStatus`  
Clear the status of a feature to StatusType.OK *

```text
clearFeatureStatus(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `withDisplayData` | `boolean` | 子字段 | Optional Clear status display data attached to feature. Default true. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#clearFeatureStatus-Context-Id-map

### `clearRoutingCurveAttributes`  
Removes every routing curve attribute (if any) from wireBody and its vertices. Intended for features that can reshape a routing curve's wire body into something that's no longer a valid routing curve (e.g. Edit Curve), so that stale attributes copied onto/left on the body don't cause the routing curve table to be built from geometry they no longer describe.

```text
clearRoutingCurveAttributes(context is Context , wireBody is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#clearRoutingCurveAttributes-Context-Query

### `clearSmAttributes`  
Clear SM attributes from entities.

```text
clearSmAttributes(context is Context , entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#clearSmAttributes-Context-Query

## cluster（3）

### `clusterBodies`  
Groups bodies into clusters of identical topology and identical geometry (up to a relative tolerance), allowing arbitrary 3D rotations (but not reflection).

```text
clusterBodies(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `bodies` | `Query` | 子字段 | The bodies to cluster |
| `relativeTolerance` | `number` | 子字段 | A tolerance, expressed as a decimal value, to compare bodies with. EXAMPLE 0.01 to cluster bodies that have a 1% similarity |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#clusterBodies-Context-map

### `clusterPoints`  
Groups points into clusters. Two points farther than tolerance apart are guaranteed to be in separate clusters. A set of points all within tolerance of each other that has no other points within tolerance is guaranteed to be a single cluster.

```text
clusterPoints(points is array , tolerance is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#clusterPoints-array-ValueWithUnits

### `clusterVertexQueries`  
Expects selected query to evaluate to a set of vertices. Throws if non-vertex is passed.

```text
clusterVertexQueries(context is Context , selected is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#clusterVertexQueries-Context-Query

## compute（3）

### `computeBridgingControlPoints`  
Returns an array of control points for a bridigng bezier curve given two side constraints

```text
computeBridgingControlPoints(context is Context , side1 is BridgingSideData , side2 is BridgingSideData )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#computeBridgingControlPoints-Context-BridgingSideData-BridgingSideData

### `computeFormArtifactsToDelete`  
Used in derived to ensure that form bodies attached to flat pattern about to be deleted are also deleted BEL-238166

```text
computeFormArtifactsToDelete(context is Context , bodiesToKeep is Query , toDelete is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#computeFormArtifactsToDelete-Context-Query-Query

### `computePitchValue`  
Extract value from pitch string

```text
computePitchValue(context is Context , pitch is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#computePitchValue-Context-string

## curvature（3）

### `curvatureFrameBinormal`  
Returns the binormal vector of a curvature frame

```text
curvatureFrameBinormal(curvatureResult is EdgeCurvatureResult )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#curvatureFrameBinormal-EdgeCurvatureResult

### `curvatureFrameNormal`  
Returns the normal vector of a curvature frame

```text
curvatureFrameNormal(curvatureResult is EdgeCurvatureResult )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#curvatureFrameNormal-EdgeCurvatureResult

### `curvatureFrameTangent`  
Returns the tangent vector of a curvature frame

```text
curvatureFrameTangent(curvatureResult is EdgeCurvatureResult )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#curvatureFrameTangent-EdgeCurvatureResult

## evaluate（3）

### `evaluateQuery`  
Returns an array of queries for the individual entities in a context which match a specified query. The returned array contains exactly one transient query for each matching entity at the time of the call. If the context is modified, the returned queries may become invalid and no longer match an entity.

```text
evaluateQuery(context is Context , query is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evaluateQuery-Context-Query

### `evaluateQueryCount`  
Returns the number of entities returned by the supplied query. Equivalent to size(evaluateQuery(context, query)) , but faster.

```text
evaluateQueryCount(context is Context , query is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evaluateQueryCount-Context-Query

### `evaluateSpline`  
Evaluate a 3D spline at several parameters, possibly with derivatives.

```text
evaluateSpline(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `spline` | `BSplineCurve` | 子字段 | The 3D spline to evaluate. |
| `parameters` | `array` | 子字段 | An array of numbers in the range of the spline's knot vector. |
| `nDerivatives` | `number` | 子字段 | Optional The number of derivatives to compute, in addition to the positions. Default is 0. Maximum is 10. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evaluateSpline-map

## feature（3）

### `featureHasError`  
（无描述）

```text
featureHasError(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#featureHasError-Context-Id

### `featureHasNonTrivialStatus`  
（无描述）

```text
featureHasNonTrivialStatus(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#featureHasNonTrivialStatus-Context-Id

### `featureList`  
Takes a map from id to lambda to return it as type FeatureList

```text
featureList(features is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#featureList-map

## flip（3）

### `flip`  
Returns a Plane with the reversed normal vector.

```text
flip(plane is Plane )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#flip-Plane

### `flipManipulator`  
Create a manipulator represented by a single arrow which flips direction when clicked.

```text
flipManipulator(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `base` | `Vector` | 子字段 | A 3d point at the manipulator's origin EXAMPLE vector(0, 0, 0) * meter |
| `direction` | `Vector` | 子字段 | A 3d vector pointing in the unflipped direction EXAMPLE vector(0, 0, 1) points manipulator along the z axis |
| `flipped` | `boolean` | 子字段 | EXAMPLE false points the manipulator along +direction EXAMPLE true points the manipulator along -direction, or otherDirection if defined |
| `sources` | — | 子字段 | Optional For Onshape internal use. |
| `style` | `ManipulatorStyleEnum` | 子字段 | Optional |
| `otherDirection` | `Vector` | 子字段 | Optional A 3d vector for the flipped direction |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#flipManipulator-map

### `flipWrapPlane`  
Flip the normal direction of the Plane described by this WrapSurface . Do not change the anchorPoint or anchorDirection .

```text
flipWrapPlane(wrapPlane is WrapSurface )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#flipWrapPlane-WrapSurface

## identity（3）

### `identityMatrix`  
Construct an identity matrix of a given dimension.

```text
identityMatrix(size is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#identityMatrix-number

### `identityTransform`  
Construct a transform that does nothing (no rotation, scaling, or translation).

```text
identityTransform()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#identityTransform

### `identityTransformUV`  
Construct a transform that does nothing (no rotation, scaling, or translation).

```text
identityTransformUV()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#identityTransformUV

## map（3）

### `mapArray`  
Returns a new array, with the same size as arr , created by mapping each element of arr through a mapFunction .

```text
mapArray(arr is array , mapFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `mapFunction` | `function` | 顶层 | A function which takes in one argument (a member of the input array) and returns a value. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mapArray-array-function

### `mapArrayIndices`  
Returns a new array, with the same size as arr , created by mapping each index of arr through a mapIndexFunction .

```text
mapArrayIndices(arr is array , mapIndexFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `mapIndexFunction` | `function` | 顶层 | A function which takes in one argument (an index of the input array) and returns a value. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mapArrayIndices-array-function

### `mapValue`  
Map a value using a mapFunction and return the result. Particularly useful when using a lambda function inline to dynamically change some value.

```text
mapValue(value, mapFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `value` | — | 顶层 | Anything that the passed in mapFunction will accept as a parameter. |
| `mapFunction` | `function` | 顶层 | A function that will be called on the passed in value . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mapValue--function

## parse（3）

### `parseJson`  
Parse a JSON string into either a map or array. Null values in the JSON are returned as undefined . Throws if the string is not well-formed JSON.

```text
parseJson(s is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#parseJson-string

### `parseJsonWithUnits`  
Parse a JSON string into either a map or array. Null values in the JSON are returned as undefined . Throws if the string is not well-formed JSON. Applicable strings are parsed into a ValueWithUnits. For instance, "3 inch" will map to a ValueWithUnits with length units that repreresents 3 inches.

```text
parseJsonWithUnits(s is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#parseJsonWithUnits-string

### `parsePitch`  
Parse and split the numerical and unit portion of a pitch string, e.g. "20 tpi"

```text
parsePitch(context is Context , pitch is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#parsePitch-Context-string

## remove（3）

### `removeAttributes`  
Has no effect on named attributes, instead use setAttribute with "attribute" : undefined .

```text
removeAttributes(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | Optional Entities to remove unnamed attributes from. Default is everything. |
| `attributePattern` | — | 子字段 | Optional If provided, will only remove attributes with the same type, using the same behavior documented in the legacy function qAttributeFilter . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#removeAttributes-Context-map

### `removeElementAt`  
Returns an array with the element at index removed.

```text
removeElementAt(arr is array , index is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#removeElementAt-array-number

### `removeKnots`  
Remove as many knots as possible from a NURBS defined by points, knots and curveDegree.

```text
removeKnots(points is array , knots is array , curveDegree is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#removeKnots-array-array-number

## replace（3）

### `replace`  
Returns a copy of s with every match of regExp replaced with the string replacement .

```text
replace(s is string , regExp is string , replacement is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#replace-string-string-string

### `replaceFace`  
Feature performing an opReplaceFace .

```text
replaceFace(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#replaceFace-Context-Id-map

### `replaceSMAttribute`  
For all entities annotated with attribute matching existingAttribute pattern, replace it with newAttribute. Return query for entities whose attributes have been modified.

```text
replaceSMAttribute(context is Context , existingAttribute is SMAttribute , newAttribute is SMAttribute )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#replaceSMAttribute-Context-SMAttribute-SMAttribute

## report（3）

### `reportFeatureInfo`  
Attaches an info-level status to the given feature id. Will display a notification to the user containing the specified message.

```text
reportFeatureInfo(context is Context , id is Id , message is ErrorStringEnum )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#reportFeatureInfo-Context-Id-ErrorStringEnum

### `reportFeatureStatus`  
Report the status of a feature

```text
reportFeatureStatus(context is Context , id is Id , status is FeatureStatus )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#reportFeatureStatus-Context-Id-FeatureStatus

### `reportFeatureWarning`  
Attaches a warning-level status to the given feature id.

```text
reportFeatureWarning(context is Context , id is Id , message is ErrorStringEnum )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#reportFeatureWarning-Context-Id-ErrorStringEnum

## routing（3）

### `routingCurveEditLogic`  
Edit logic function for routing curve.

```text
routingCurveEditLogic(context is Context , id is Id , oldDefinition is map , definition is map , isCreating is boolean , specifiedParameters is map , hiddenQueries is Query , clickedButton is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#routingCurveEditLogic-Context-Id-map-map-boolean-map-Query-string

### `routingCurveManipulator`  
Manipulator handler for routing curve feature.

```text
routingCurveManipulator(context is Context , definition is map , newManipulators is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#routingCurveManipulator-Context-map-map

### `routingCurveTableAttribute`  
Construct a RoutingCurveTableAttribute marking a wire body as a routing curve with a table to be built by defineTable.

```text
routingCurveTableAttribute(featureId is Id , isPolyline is boolean )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#routingCurveTableAttribute-Id-boolean

## scale（3）

### `scaleNonuniformly`  
Returns a Transform that represents 3 independent scalings along the X, Y, and Z axes of a particular cSys , centered around cSys.origin .

```text
scaleNonuniformly(xScale is number , yScale is number , zScale is number , cSys is CoordSystem )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#scaleNonuniformly-number-number-number-CoordSystem

### `scaleUniformly`  
Returns a Transform that represents a uniform scaling around the origin.

```text
scaleUniformly(scale is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#scaleUniformly-number

### `scaleUniformlyUV`  
Returns a TransformUV that represents a uniform scaling around the origin.

```text
scaleUniformlyUV(scale is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#scaleUniformlyUV-number

## separate（3）

### `separateByModelVersion`  
Separates queries which are part of an active sheet metal model (either in the folded model or the flat pattern) with additional separation of active sheet metal queries based on feature script version of the corresponding sheet metal model.

```text
separateByModelVersion(context is Context , targets is Query , version is FeatureScriptVersionNumber )
```

#### 参数说明

无参数。

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `sheetMetalQueries` | `Query` | targets which are part of an active sheet metal model |
| `nonSheetMetalQueries` | `Query` | targets which are not part of an active sheet metal model |
| `legacyModelQueries` | `Query` | targets which are part of an active sheet metal model with fsVersion earlier than version |
| `newModelQueries` | `Query` | targets which are part of an active sheet metal model with fsVersion equal or later than version |

来源：https://cad.onshape.com/FsDoc/library.html#separateByModelVersion-Context-Query-FeatureScriptVersionNumber

### `separatePointsAndWeights`  
Separates a 4d array containing weighted points into a 3d unweighted points array and a 1d weights array.

```text
separatePointsAndWeights(points is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#separatePointsAndWeights-array

### `separateSheetMetalQueries`  
Separates queries which are part of an active sheet metal model (either in the folded model or the flat pattern).

```text
separateSheetMetalQueries(context is Context , targets is Query )
```

#### 参数说明

无参数。

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `sheetMetalQueries` | `Query` | targets which are part of an active sheet metal model |
| `nonSheetMetalQueries` | `Query` | targets which are not part of an active sheet metal model |

来源：https://cad.onshape.com/FsDoc/library.html#separateSheetMetalQueries-Context-Query

## string（3）

### `stringToleranceComponent`  
Constructor for StringToleranceComponent

```text
stringToleranceComponent(value is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#stringToleranceComponent-map

### `stringToNumber`  
Convert a number in string form, into a FS number. Note that this function will not accept trailing non numeric text, the entire string must be a single valid number.

```text
stringToNumber(s is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#stringToNumber-string

### `stringWithTolerances`  
Constructor for StringWithTolerances

```text
stringWithTolerances(value is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#stringWithTolerances-map

## update（3）

### `updateCornerAttribute`  
Clears existing SMAttribute, sets new one only if non-trivial

```text
updateCornerAttribute(context is Context , vertex is Query , attribute is SMAttribute )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#updateCornerAttribute-Context-Query-SMAttribute

### `updateFitToleranceFields`  
Updates the fit tolerance field information associated with a specified field in the given feature definition. The tolerance information is extracted from parameters created using the defineLengthToleranceExtended predicates.

```text
updateFitToleranceFields(context is Context , id is Id , definition is map , field is string )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `context` | `Context` | 顶层 | The target context. |
| `id` | `Id` | 顶层 | Identifier of the feature. |
| `definition` | `map` | 顶层 | The feature definition from which to extract and update tolerance information. |
| `field` | `string` | 顶层 | The field name for which to update tolerance information. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#updateFitToleranceFields-Context-Id-map-string

### `updateSheetMetalGeometry`  
Based on current state of sheet metal definition sheet body update solid bodies

```text
updateSheetMetalGeometry(context is Context , id is Id , args is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `args` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | sheet metal definition entities changed (or attributes changed) in this feature |
| `deletedAttributes` | `array` | 子字段 | associated attributes of deleted sheet metal definition entities |
| `associatedChanges` | `Query` | 子字段 | sheet metal definition entities representing the change of this feature |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#updateSheetMetalGeometry-Context-Id-map

## append（2）

### `append`  
Returns a copy of an array with a single value added to the end.

```text
append(arr is array , newValue)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#append-array-

### `appendToleranceComponent`  
Appends either a string , a TemplateString , or a StringToleranceComponent to an existing StringWithTolerances .

```text
appendToleranceComponent(result is StringWithTolerances , component)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#appendToleranceComponent-StringWithTolerances-

## approximate（2）

### `approximateResults`  
Approximates the curves created by the feature id. This meant to be used along with curveApproximationPredicate and it expects definition to have the parameters defined in the predicate.

```text
approximateResults(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#approximateResults-Context-Id-map

### `approximateSpline`  
Compute a family of splines that approximates a family of ApproximationTarget s to within a given tolerance. The resulting splines are consistently parameterized, so that, for example, lofting between them will match corresponding target positions. Note: If parameters are not specified, the magnitude of start and end derivatives in targets is ignored as well as the second component parallel with the first derivative.

```text
approximateSpline(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `degree` | `number` | 子字段 | The desired degree of the curve. The output may have a different degree, if for example there aren't enough points. |
| `tolerance` | `ValueWithUnits` | 子字段 | How far the output is allowed to deviate from the input. Must be at least 1e-8 meters. |
| `isPeriodic` | `boolean` | 子字段 | Whether the output spline is periodic. |
| `targets` | `array` | 子字段 | An array of ApproximationTarget s. All targets must have the same number of positions and specify corresponding derivative information. |
| `parameters` | `array` | 子字段 | Optional An array of numbers representing the parameters corresponding to the target points. Must be strictly increasing. If specified, the output spline at those parameters will match the target points. If specified, de |
| `maxControlPoints` | `number` | 子字段 | Optional The maximum number of control points that will be returned by this function's output. Tolerance will not be satisfied if this limit is reached. Default is 10000. |
| `interpolateIndices` | `array` | 子字段 | Optional An array of indices into target positions that specifies which ones are to be interpolated exactly. This is currently supported only for non-periodic splines. |
| `suppressInterpolationNotice` | `boolean` | 子字段 | Optional Don't report an info if the result is fully interpolated. Default is false. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#approximateSpline-Context-map

## arg（2）

### `argMax`  
Return the index of the largest element of an array, as determined by the > operator, or undefined if the array is empty.

```text
argMax(arr is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#argMax-array

### `argMin`  
Return the index of the smallest element of an array, as determined by operator , or undefined if the array is empty.

```text
argMin(arr is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#argMin-array

## atan（2）

### `atan`  
Arctangent, i.e. inverse tangent.

```text
atan(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#atan-number

### `atan2`  
Returns the counterclockwise angle from the vector [0, 1] to the vector [x, y] . The angle is negative if y is negative. This is equivalent to atan(y/x) except the result respects the quadrant of the input and is well-behaved near x == 0.

```text
atan2(y is number , x is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#atan2-number-number

## b（2）

### `bSplineCurve`  
Returns a new BSplineCurve , adding knot padding and control point overlap as necessary.

```text
bSplineCurve(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `degree` | `number` | 子字段 | The degree of the spline. |
| `isPeriodic` | `boolean` | 子字段 | Whether the spline is periodic. |
| `controlPoints` | `array` | 子字段 | An array of control points. See BSplineCurve for specific detail. For periodic splines, you may provide the necessary overlap, or provide control points without any overlap. If no overlap is provided, degree overlapping  |
| `weights` | `array` | 子字段 | Optional An array of weights. See BSplineCurve for specific detail. |
| `knots` | `KnotArray` | 子字段 | Optional An array of knots. See BSplineCurve for specific detail. If knots are not provided a uniform parameterization wil be created such that the curve exists on the parameter range [0, 1] . For non-periodic curves wit |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#bSplineCurve-map

### `bSplineSurface`  
Returns a new BSplineSurface , adding knot padding and control point overlap as necessary.

```text
bSplineSurface(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `uDegree` | `number` | 子字段 | The degree of the spline in u. |
| `vDegree` | `number` | 子字段 | The degree of the spline in v. |
| `isUPeriodic` | `boolean` | 子字段 | Whether the spline periodic in u. |
| `isVPeriodic` | `boolean` | 子字段 | Whether the spline periodic in v. |
| `controlPoints` | `ControlPointMatrix` | 子字段 | A matrix of control points. See BSplineSurface for specific detail. If u or v is periodic, you may provide the necessary overlap, or provide control points without any overlap. If no overlap is provided, degree overlappi |
| `weights` | `array` | 子字段 | Optional A matrix of weights. See BSplineSurface for specific detail. |
| `uKnots` | `KnotArray` | 子字段 | Optional An array of knots. See BSplineSurface for specific detail. If knots are not provided a uniform parameterization will be created such that the u parameterization exists on the range [0, 1] . For non-periodic u wi |
| `vKnots` | `KnotArray` | 子字段 | Optional See uKnots . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#bSplineSurface-map

## body（2）

### `bodyDraft`  
An operation that performs an opBodyDraft .

```text
bodyDraft(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#bodyDraft-Context-Id-map

### `bodyDraftEditLogic`  
body draft editing logic

```text
bodyDraftEditLogic(context is Context , id is Id , oldDefinition is map , definition is map , isCreating is boolean , specifiedParameters is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#bodyDraftEditLogic-Context-Id-map-map-boolean-map

## call（2）

### `callSubfeatureAndProcessStatus`  
This function can be used to call a subfeature or sub-operation (such as extrude or opExtrude , respectively). It will properly handle any statuses as if they came from the top level feature. That is, reported INFO will display as a blue message bubble, WARNING will turn the feature orange with a warning tooltip on hover, and ERROR will throw an error after status handling (aborting feature execution if it is not caught). Any error entities that the subfeature emits will also be displayed.

```text
callSubfeatureAndProcessStatus(topLevelId is Id , fn is function , context is Context , subfeatureId is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#callSubfeatureAndProcessStatus-Id-function-Context-Id-map

### `callSubfeatureAndProcessStatusSameParameters`  
Calls a subfeature with error propagation and an identity parameter mapping so that faulty parameter IDs from the subfeature are reported as-is on the top-level feature.

```text
callSubfeatureAndProcessStatusSameParameters(topLevelId is Id , fn is function , context is Context , subfeatureId is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#callSubfeatureAndProcessStatusSameParameters-Id-function-Context-Id-map

## concatenate（2）

### `concatenateArrays`  
Given an array of arrays, concatenate the contents of the inner arrays.

```text
concatenateArrays(arr is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#concatenateArrays-array

### `concatenateStringsWithTolerances`  
Concantenates two StringWithTolerances values together.

```text
concatenateStringsWithTolerances(a is StringWithTolerances , b is StringWithTolerances )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#concatenateStringsWithTolerances-StringWithTolerances-StringWithTolerances

## convert（2）

### `convertExistingPart`  
Convert an existing body into a sheet metal part. Definition should include all parameters from sheetMetalModelParameters .

```text
convertExistingPart(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `partToConvert` | `Query` | 子字段 | The body to convert. |
| `facesToExclude` | `Query` | 子字段 | Input faces to exclude from the sheet metal model. |
| `bends` | `Query` | 子字段 | Edges to represent as bends in the sheet metal model. All other nonlaminar edges will be converted to rips. |
| `clearance` | `ValueWithUnits` | 子字段 | Clearance from input. |
| `bendsIncluded` | `boolean` | 子字段 | If true , bends will be included in clearance calculations. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#convertExistingPart-Context-Id-map

### `convertNewBodyOpToBoolOp`  
Maps a NewBodyOperationType (used in features like extrude ) to its corresponding BooleanOperationType .

```text
convertNewBodyOpToBoolOp(operationType is NewBodyOperationType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#convertNewBodyOpToBoolOp-NewBodyOperationType

## curve（2）

### `curveApproximationPredicate`  
A predicate to add curve approximation parameters to a feature.

```text
curveApproximationPredicate(definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#curveApproximationPredicate-map

### `curveOnFaceDefinition`  
Returns a new CurveOnFaceDefinition .

```text
curveOnFaceDefinition(face is Query , creationType is FaceCurveCreationType , names is array , nCurves is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#curveOnFaceDefinition-Query-FaceCurveCreationType-array-number

## delete（2）

### `deleteBodies`  
Feature performing an opDeleteBodies .

```text
deleteBodies(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#deleteBodies-Context-Id-map

### `deleteFace`  
Feature performing an opDeleteFace . Has options to heal the void created by removing the selected faces, or to leave it open.

```text
deleteFace(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#deleteFace-Context-Id-map

## edge（2）

### `edgeEndTangentLine`  
Returns the tangent line at one end of an edge of a Path : its origin is that end of the edge and its direction is the direction the Path travels in there.

```text
edgeEndTangentLine(context is Context , path is Path , index is number , isEnd is boolean )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `path` | `Path` | 顶层 | the Path containing the edge. |
| `index` | `number` | 顶层 | the index of the edge within path.edges . EXAMPLE 0 for the first edge of the path. |
| `isEnd` | `boolean` | 顶层 | false for the point at which traversal enters the edge, true for the point at which traversal leaves it. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#edgeEndTangentLine-Context-Path-number-boolean

### `edgeIsTwoSided`  
Returns true if edge has two adjacent faces, false if edge is a laminar or wire edge.

```text
edgeIsTwoSided(context is Context , edge is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#edgeIsTwoSided-Context-Query

## exp（2）

### `exp`  
e to the power of value .

```text
exp(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#exp-number

### `exp2`  
2 to the power of value .

```text
exp2(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#exp2-number

## extend（2）

### `extendBox3d`  
Return an enlarged bounding box. The box is scaled by 1 + factor around its midpoint, and then each face is moved outward by absoluteValue (inward if absoluteValue is negative).

```text
extendBox3d(bBox is Box3d , absoluteValue is ValueWithUnits , factor is number )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `absoluteValue` | `ValueWithUnits` | 顶层 | The absolute distance to move each face of the box. The corners move sqrt(3) times as far. |
| `factor` | `number` | 顶层 | The relative amount to expand the box, with 0 leaving it unchanged. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#extendBox3d-Box3d-ValueWithUnits-number

### `extendSurface`  
Extends a surface body by calling opExtendSheetBody .

```text
extendSurface(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#extendSurface-Context-Id-map

## index（2）

### `indexOf`  
Return the index of the value in container , or -1 if the value is not found.

```text
indexOf(container is array , value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#indexOf-array-

### `indexOfRegexp`  
Return the first index of a regular expression match in a string, or -1 if not found.

```text
indexOfRegexp(s is string , regexp is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#indexOfRegexp-string-string

## insert（2）

### `insertElementAt`  
Returns an array with value inserted at index .

```text
insertElementAt(arr is array , index is number , value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#insertElementAt-array-number-

### `insertIntoMapOfArrays`  
Inserts value into the array keyed by key , returns the updated map

```text
insertIntoMapOfArrays(mapToInsertInto is map , key, value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#insertIntoMapOfArrays-map--

## join（2）

### `join`  
Concatenates all elements in an array into a string, delimited by a separator string.

```text
join(arr is array , separator is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#join-array-string

### `joinSurfaceBodiesWithAutoMatching`  
This function is designed to be used by surface-body-creating features (like extrude ) as a boolean post-processing step with options from surfaceOperationTypePredicate and surfaceJoinStepScopePredicate . It detects matching edges of adjacent bodies and joins surface bodies at these edges.

```text
joinSurfaceBodiesWithAutoMatching(context is Context , id is Id , definition is map , makeSolid is boolean , reconstructOp is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `id` | `Id` | 顶层 | identifier of the feature |
| `definition` | `map` | 顶层 |  |
| `defaultSurfaceScope` | `boolean` | 子字段 | Optional EXAMPLE true indicates merge scope of all the original and related surfaces used as input to create this surface (default) EXAMPLE false indicates merge scope is specified in booleanSurfaceScope |
| `booleanSurfaceScope` | `Query` | 子字段 | Optional targets to use if defaultSurfaceScope is false Default is qNothing() |
| `seed` | `Query` | 子字段 | Optional Default is qNothing() If set, will be included in the tools section of the boolean. |
| `makeSolid` | `boolean` | 顶层 | Tries to join the surfaces into a solid |
| `reconstructOp` | `function` | 顶层 | A function which takes in an Id, and reconstructs the input to show to the user as error geometry in case the input is problematic or the join itself fails. EXAMPLE function() {} . For a more elaborate example see the so |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#joinSurfaceBodiesWithAutoMatching-Context-Id-map-boolean-function

## knot（2）

### `knotArray`  
Cast an array on non-decreasing numbers to a KnotArray

```text
knotArray(value is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#knotArray-array

### `knotArrayIsCorrectSize`  
Assure that size(knotArray) is 1 + degree + nControlPoints

```text
knotArrayIsCorrectSize(knots is KnotArray , degree is number , nControlPoints is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#knotArrayIsCorrectSize-KnotArray-number-number

## last（2）

### `last`  
Returns last element of array.

```text
last(elements is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#last-array

### `lastModifyingOperationId`  
Returns id of operation that created or last modified the first entity to which query resolves.

```text
lastModifyingOperationId(context is Context , query is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#lastModifyingOperationId-Context-Query

## library（2）

### `libraryLanguageVersion`  
Returns the language version of the library. Note: this function calls @getLanguageVersion internally, but if you call @getLanguageVersion directly, you may get a different result. That is because @getLanguageVersion returns the language version of the module making the call (which, for a module in std will coincide with the version of std.)

```text
libraryLanguageVersion()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#libraryLanguageVersion

### `libraryVerify`  
If condition is false adds problem (string or map in TemplateString form) to allProblems

```text
libraryVerify(condition is boolean , allProblems is box , problem)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#libraryVerify-boolean-box-

## log（2）

### `log`  
Natural logarithm of a number .

```text
log(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#log-number

### `log10`  
Base 10 logarithm of a number .

```text
log10(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#log10-number

## matrix（2）

### `matrix`  
Cast a two-dimensional array to a matrix.

```text
matrix(value is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#matrix-array

### `matrixSize`  
Return a 2 element array containing the numbers of rows and columns of a matrix.

```text
matrixSize(matrix is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#matrixSize-Matrix

## measure（2）

### `measureDiameter`  
Measure the diameter (or radius) of the selected entity.

```text
measureDiameter(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entity` | `Query` | 子字段 | a query containing an entity of GeometryType.CIRCLE, GeometryType.ARC, GeometryType.CYLINDER, or GeometryType.SPHERE. |
| `radius` | `boolean` | 子字段 | Optional measure the radius instead of the diameter. Defaults to false . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#measureDiameter-Context-map

### `measureDistance`  
Measure the distance between two entities.

```text
measureDistance(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | a query containing two entities to measure the distance between. |
| `measureFromAxis` | `boolean` | 子字段 | Optional measure from the axis of the selected geometry, if an axis is available. Incompatible with the maximum option. Defaults to false . |
| `customDirection` | `Query` | 子字段 | Optional measure the distance between two entities along a direction selected by this query. |
| `extendEntities` | `boolean` | 子字段 | Optional extend the entities out to infinity. Incompatible with the maximum option. Defaults to false . |
| `maximum` | `boolean` | 子字段 | Optional measure the maximum distance between the selected entities, instead of the minimum by default. Defaults to false . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#measureDistance-Context-map

## multiple（2）

### `multiplePlaneSectionPart`  
Split a set of parts with multiple planes and delete all bodies in front of the faces.

```text
multiplePlaneSectionPart(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `target` | `Query` | 子字段 | Bodies to be split. |
| `sketchPlanes` | `array` | 子字段 | Planes that splits the bodies. Everything on the positive z side of the planes will be removed. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#multiplePlaneSectionPart-Context-Id-map

### `multiplePlanesSectionTransformedParts`  
method for processing all part studio parts for assembly for multiple planes section

```text
multiplePlanesSectionTransformedParts(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `targets` | `array` | 子字段 | Bodies to be split. |
| `planes` | `array` | 子字段 | Planes that splits the bodies. Everything on the positive z side of the planes will be removed. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#multiplePlanesSectionTransformedParts-Context-Id-map

## on（2）

### `onEditCurveManipulatorChange`  
Manipulator change handling for curve editing

```text
onEditCurveManipulatorChange(context is Context , definition is map , newManipulators is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#onEditCurveManipulatorChange-Context-map-map

### `onFilletControlManipulatorChange`  
fillet manipulator change function

```text
onFilletControlManipulatorChange(context is Context , definition is map , newManipulators is map , manipulatorEntity is Query , widthFieldName is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#onFilletControlManipulatorChange-Context-map-map-Query-string

## other（2）

### `SMEdgeBlendImpl`  
Applies a requested feature in sheet metal flat, changes definition surfaces to reflect this and updates sheet metal geometry Used by fillet and chamfer

```text
SMEdgeBlendImpl(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | Sheet metal edges or vertices (flat selections are allowed) associated with vertices in definition |
| `crossSection` | `FilletCrossSection` | 子字段 |  |
| `chamferType` | `ChamferType` | 子字段 | Required if crossSection is CHAMFER |
| `width` | `ValueWithUnits` | 子字段 | Required if chamferType is EQUAL_OFFSETS or OFFSET_ANGLE . |
| `width1` | `ValueWithUnits` | 子字段 | Required if chamferType is TWO_OFFSETS . |
| `width2` | `ValueWithUnits` | 子字段 | Required if chamferType is TWO_OFFSETS . |
| `angle` | `ValueWithUnits` | 子字段 | Required if chamferType is OFFSET_ANGLE . |
| `oppositeDirection` | `boolean` | 子字段 | Optional |
| `radius` | `ValueWithUnits` | 子字段 | Required if crossSection is CIRCULAR or CONIC or CURVATURE . |
| `isAsymmetric` | `boolean` | 子字段 | Optional |
| `flipAsymmetric` | `boolean` | 子字段 | Optional |
| `otherRadius` | `ValueWithUnits` | 子字段 | Required if isAsymmetric is true. |
| `rho` | `number` | 子字段 | Required if crossSection is CONIC . |
| `magnitude` | `number` | 子字段 | Required if crossSection is CURVATURE . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#SMEdgeBlendImpl-Context-Id-map

### `SMFlatOp`  
Adds or removes material of sheet metal part as specified by faces attached to its its flat pattern Is the implementation of sheet metal extrude in flat.

```text
SMFlatOp(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `faces` | `Query` | 子字段 | Faces associated with sheet metal flat, typically sketch faces or region of sketch in flat |
| `flatOperationType` | `FlatOperationType` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#SMFlatOp-Context-Id-map

## perpendicular（2）

### `perpendicularVector`  
Returns a vector perpendicular to the given vector. The choice of which perpendicular vector to return is arbitrary but consistent for the same input. The returned vector is unitless and of length 1.

```text
perpendicularVector(vec is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#perpendicularVector-Vector

### `perpendicularVectors`  
Returns true if two vectors are perpendicular (within tolerance).

```text
perpendicularVectors(vector1 is Vector , vector2 is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#perpendicularVectors-Vector-Vector

## print（2）

### `print`  
Print a message to the FeatureScript notices pane.

```text
print(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#print-

### `printTimer`  
Prints the elapsed milliseconds for the timer associated with the string timer . Use with startTimer(string) .

```text
printTimer(timer is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#printTimer-string

## process（2）

### `processNewBodyIfNeeded`  
This function is designed to be used by body-creating features (like extrude ) as a boolean post-processing step with options from booleanStepTypePredicate and booleanStepScopePredicate in the case where the preceding operations of the feature have created new solid or surface bodies. On top of the regular boolean operation, converts the operationType and creates error bodies on failure.

```text
processNewBodyIfNeeded(context is Context , id is Id , definition is map , reconstructOp is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `id` | `Id` | 顶层 | identifier of the main feature |
| `definition` | `map` | 顶层 |  |
| `operationType` | `NewBodyOperationType` | 子字段 | EXAMPLE NewBodyOperationType.ADD performs a boolean union EXAMPLE NewBodyOperationType.NEW does nothing |
| `defaultScope` | `boolean` | 子字段 | Optional EXAMPLE true indicates merge scope of "everything else" (default) EXAMPLE false indicates merge scope is specified in booleanScope |
| `booleanScope` | `Query` | 子字段 | targets to use if defaultScope is false |
| `seed` | `Query` | 子字段 | Optional If set, will be included in the tools section of the boolean. |
| `mergeScopeExclusion` | `Query` | 子字段 | Optional If set, will be excluded from the targets section of the boolean. |
| `reconstructOp` | `function` | 顶层 | A function which takes in an Id, and reconstructs the input to show to the user as error geometry in case the input is problematic or the boolean itself fails. EXAMPLE function() {} . For a more elaborate example see the |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#processNewBodyIfNeeded-Context-Id-map-function

### `processSubfeatureStatus`  
Propagate the status of a subfeature to a feature.

```text
processSubfeatureStatus(context is Context , id is Id , options is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `options` | `map` | 顶层 |  |
| `subfeatureId` | `Id` | 子字段 | The Id of the subfeature. |
| `overrideStatus` | `ErrorStringEnum` | 子字段 | Optional A status enum to use instead of the subfeature status enum if the subfeature has an info, warning, or error status. |
| `featureParameterMap` | `map` | 子字段 | Optional A mapping of the field names from subfeature to feature. |
| `featureParameterMappingFunction` | `function` | 子字段 | Optional A function to map field names from subfeature to feature. |
| `propagateErrorDisplay` | `boolean` | 子字段 | Optional Use subfeature error display when present. Default is false. |
| `additionalErrorEntities` | `Query` | 子字段 | Optional Additional error entities to display if the subfeature has an info, warning, or error status. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#processSubfeatureStatus-Context-Id-map

## rotate（2）

### `rotate`  
Returns a TransformUV that represents a rotation around the origin with the given angle.

```text
rotate(angle is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#rotate-ValueWithUnits

### `rotateArray`  
Returns a rotated array of the same elements. step less than zero moves elements towards the front. step greater than zero moves elements towards the back.

```text
rotateArray(elements is array , step is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#rotateArray-array-number

## rotation（2）

### `rotationAround`  
Returns a Transform that represents the rotation around the given line by the given angle. The rotation is counterclockwise looking against the line direction.

```text
rotationAround(line is Line , angle is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#rotationAround-Line-ValueWithUnits

### `rotationMatrix3d`  
Construct a 3D rotation matrix that represents the minimum rotation that takes the normalized from vector to the normalized to vector. The inputs may have any units.

```text
rotationMatrix3d(from is Vector , to is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#rotationMatrix3d-Vector-Vector

## round（2）

### `round`  
Round a number to the nearest integer.

```text
round(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#round-number

### `roundToPrecision`  
Round a number to a given number of decimal places.

```text
roundToPrecision(value is number , precision is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#roundToPrecision-number-number

## sm（2）

### `smExtrudeParameters`  
A predicate containing the extrude selection parameters for sheet metal start.

```text
smExtrudeParameters(definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#smExtrudeParameters-map

### `smGeneralParameters`  
A predicate containing the general sheet metal model parameters: thickness, direction, bend radius, and flip direction.

```text
smGeneralParameters(definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#smGeneralParameters-map

## split（2）

### `splitByRegexp`  
Split a string into parts based on a regular expression separator.

```text
splitByRegexp(s is string , separatorRegexp is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#splitByRegexp-string-string

### `splitIntoCharacters`  
Split a string into an array of characters, each represented as a string.

```text
splitIntoCharacters(s is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#splitIntoCharacters-string

## surface（2）

### `surfaceJoinStepScopePredicate`  
Used by surface-creating feature preconditions to allow post-creation booleans, specifying the merge scope (or "Merge with all") for that boolean.

```text
surfaceJoinStepScopePredicate(definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#surfaceJoinStepScopePredicate-map

### `surfaceOperationTypePredicate`  
Predicate which specifies a field surfaceOperationType of type NewSurfaceOperationType . Used by surface-creating feature preconditions such as revolve, sweep or loft.

```text
surfaceOperationTypePredicate(surfaceDefinition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#surfaceOperationTypePredicate-map

## to（2）

### `toString`  
Returns a representation of the coordinate system as a string.

```text
toString(cSys is CoordSystem )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#toString-CoordSystem

### `toWorld`  
Convert a specified point from a specified coordinate system into world space.

```text
toWorld(cSys is CoordSystem , pointInCSys is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `pointInCSys` | `Vector` | 顶层 | A 3D vector, measured with respect to the cSys provided. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#toWorld-CoordSystem-Vector

## tolerance（2）

### `toleranceFitInfo`  
Constructor for the ToleranceFitInfo type.

```text
toleranceFitInfo(info is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#toleranceFitInfo-map

### `toleranceInfo`  
Constructor for the ToleranceInfo type.

```text
toleranceInfo(info is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#toleranceInfo-map

## values（2）

### `values`  
Returns the values in the supplied map ordered by the map iteration ordering of their associated keys.

```text
values(container is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#values-map

### `valuesSortedById`  
Takes a context and a map whose keys are subfeature ids from that context. Returns the values from that map sorted in the order that the subfeatures were started.

```text
valuesSortedById(context is Context , idToValue is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#valuesSortedById-Context-map

## vector（2）

### `vector`  
Make a Vector from an array.

```text
vector(value is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#vector-array

### `vectorInPlanePerpendicularToZ`  
For a plane, get the x direction that is perpendicular to the global Z axis

```text
vectorInPlanePerpendicularToZ(planeNormal is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#vectorInPlanePerpendicularToZ-Vector

## world（2）

### `worldToPlane`  
Transforms a 3D worldPoint in world coordinates into a 2D point measured in a Plane 's (x,y) coordinates.

```text
worldToPlane(plane is Plane , worldPoint is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#worldToPlane-Plane-Vector

### `worldToPlane3D`  
Transforms a 3D point in world coordinates into a 3D point measured in a Plane 's coordinates. If the point lies on the Plane , the result will have a z-coordinate of approximately 0 .

```text
worldToPlane3D(plane is Plane , worldPoint is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#worldToPlane3D-Plane-Vector

## zero（2）

### `zeroMatrix`  
Construct an all-zero matrix of a given dimension.

```text
zeroMatrix(rows is number , cols is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#zeroMatrix-number-number

### `zeroVector`  
Make an array filled with 0.

```text
zeroVector(size is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#zeroVector-number

## abs（1）

### `abs`  
Absolute value.

```text
abs(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#abs-

## acos（1）

### `acos`  
Arccosine, i.e. inverse cosine.

```text
acos(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#acos-number

## acosh（1）

### `acosh`  
Inverse hyperbolic cosine.

```text
acosh(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#acosh-number

## additional（1）

### `additionalQueryPredicate`  
Same as initialQueryPredicate, needs to be separate because of naming restriction in array parameters.

```text
additionalQueryPredicate(addQ is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#additionalQueryPredicate-map

## adjust（1）

### `adjustAngle`  
Adjust angle out of bounds angles to lie in [0 to 2pi] if the feature is new, do a range check otherwise.

```text
adjustAngle(context is Context , angle is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#adjustAngle-Context-ValueWithUnits

## align（1）

### `alignCanonically`  
Returns the plane that would represent the coordinate system of a face coplanar with the input plane. Used in plane transformation for computing sketch patterns.

```text
alignCanonically(context is Context , plane is Plane )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#alignCanonically-Context-Plane

## angle（1）

### `angleBetween`  
Returns the angle between two 3-dimensional vectors. Values are within the range [0, PI] * radian .

```text
angleBetween(vector1 is Vector , vector2 is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#angleBetween-Vector-Vector

## angular（1）

### `angularManipulator`  
Create a manipulator represented by a curved arrow which can move along a circumference to specify an angle, with the start and end of the rotation angle delimited by radial lines. See revolve for an example.

```text
angularManipulator(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `axisOrigin` | `Vector` | 子字段 | The origin of the axis to rotate around. EXAMPLE project(axis, rotationOrigin) |
| `axisDirection` | `Vector` | 子字段 | The direction of the axis to rotate around. EXAMPLE axis.direction |
| `rotationOrigin` | `Vector` | 子字段 | Point at the tip of the revolve manipulator. |
| `angle` | `ValueWithUnits` | 子字段 | Current angle value of the manipulator. |
| `sources` | — | 子字段 | Optional For Onshape internal use. |
| `minValue` | `ValueWithUnits` | 子字段 | Optional The minimum angle allowed. |
| `maxValue` | `ValueWithUnits` | 子字段 | Optional The maximum angle allowed. |
| `style` | `ManipulatorStyleEnum` | 子字段 | Optional |
| `primaryParameterId` | `string` | 子字段 | Optional The id of the definition field which is being manipulated. When set, the feature dialog focus will be shifted to the parameter in question when the manipulator is manipulated. |
| `disableMinimumOffset` | `boolean` | 子字段 | Optional Removes the minimum offset between the arrow and axisOrigin . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#angularManipulator-map

## annotate（1）

### `annotateSmSurfaceBodies`  
Assign SMAttributes to topology of sheet metal definition sheet body

```text
annotateSmSurfaceBodies(context is Context , id is Id , args is map , objectCount is number )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `args` | `map` | 顶层 |  |
| `surfaceBodies` | `Query` | 子字段 |  |
| `bendEdgesAndFaces` | `Query` | 子字段 |  |
| `specialRadiiBends` | `array` | 子字段 | array of pairs "(edge, bendRadius)" |
| `defaultRadius` | `ValueWithUnits` | 子字段 | bend radius to be applied to edges in bendEdgesAndFaces |
| `controlsThickness` | `boolean` | 子字段 |  |
| `thickness` | `ValueWithUnits` | 子字段 |  |
| `defaultCornerReliefScale` | `number` | 子字段 |  |
| `defaultRoundReliefDiameter` | `ValueWithUnits` | 子字段 |  |
| `defaultSquareReliefWidth` | `ValueWithUnits` | 子字段 |  |
| `defaultBendReliefScale` | `number` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#annotateSmSurfaceBodies-Context-Id-map-number

## any（1）

### `any`  
Returns true if any element of an array, when passed into the check function, returns true .

```text
any(arr is array , check is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array of elements. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#any-array-function

## apply（1）

### `applyPattern`  
Applies the body, face, or feature pattern, given just transforms and instance names

```text
applyPattern(context is Context , id is Id , definition is map , remainingTransform is Transform )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `patternType` | `PatternType` | 子字段 |  |
| `entities` | `Query` | 子字段 | Required if patternType is not FEATURE The faces or parts to pattern. |
| `instanceFunction` | `FeatureList` | 子字段 | Required if patternType is FEATURE The features to pattern. |
| `transforms` | `array` | 子字段 | An array of Transform s in which to place new instances. |
| `instanceNames` | `array` | 子字段 | An array of the same size as transforms with a string for each transform, used in later features to identify the entities created. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#applyPattern-Context-Id-map-Transform

## approximation（1）

### `approximationTarget`  
Construct an ApproximationTarget

```text
approximationTarget(value is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#approximationTarget-map

## as（1）

### `asSMAttribute`  
Attach SMAttribute type to a map. convenient for attribute lookup and queries.

```text
asSMAttribute(value is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#asSMAttribute-map

## asin（1）

### `asin`  
Arcsine, i.e. inverse sine.

```text
asin(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#asin-number

## asinh（1）

### `asinh`  
Inverse hyperbolic sine.

```text
asinh(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#asinh-number

## assign（1）

### `assignSMAssociationAttributes`  
Assign new association attributes to entities using their transient queries to generate attribute ids.

```text
assignSMAssociationAttributes(context is Context , entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#assignSMAssociationAttributes-Context-Query

## associate（1）

### `associateDecalAttribute`  
Associate the given decal data as an attribute on the entities provided. This will append the decal to any existing decals associated with the given entities.

```text
associateDecalAttribute(context is Context , entities is Query , decalData is DecalData )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#associateDecalAttribute-Context-Query-DecalData

## atanh（1）

### `atanh`  
Inverse hyperbolic tangent.

```text
atanh(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#atanh-number

## average（1）

### `average`  
Returns the average of an array. All array elements must be mutually addable and divisible by a number.

```text
average(arr is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array of mutually addable and divisible elements. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#average-array

## boundary（1）

### `boundarySurface`  
Feature for testing Boundary Surface strategies

```text
boundarySurface(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#boundarySurface-Context-Id-map

## build（1）

### `buildPitchAnnotation`  
Parse a pitch string, e.g. "20 tpi" or "1.5 mm, and return its annotation suffix in imperial or metric format, e.g. -20 or x1.5

```text
buildPitchAnnotation(context is Context , pitch is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#buildPitchAnnotation-Context-string

## c（1）

### `cPlane`  
Creates a construction plane feature by calling opPlane .

```text
cPlane(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cPlane-Context-Id-map

## ceil（1）

### `ceil`  
Round a number up to the nearest integer.

```text
ceil(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#ceil-number

## check（1）

### `checkApproximationParameters`  
Checks approximation options to see if the approximation would succeed and highlights the issue if not.

```text
checkApproximationParameters(definition is map , path is Path )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#checkApproximationParameters-map-Path

## circle（1）

### `circle`  
Returns a new Circle in the given coordinate system cSys .

```text
circle(cSys is CoordSystem , radius is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#circle-CoordSystem-ValueWithUnits

## clamp（1）

### `clamp`  
Force a value into a range,

```text
clamp(value, lowerBound, higherBound)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#clamp---

## collect（1）

### `collectCornerBreakTracking`  
Collect information before adding material which may merge sheet metal walls. The map returned by this function should be passed directly into remapCornerBreaks after making the desired geometry changes.

```text
collectCornerBreakTracking(context is Context , bodies is Query )
```

#### 参数说明

无参数。

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `wallIdToPersistentWall` | `map` | a map from wall id to a tracked query for the wall |
| `wallIdToVerticesWithBreaks` | `array` | a map from wall id to an array of tracked vertices which break the wall |

来源：https://cad.onshape.com/FsDoc/library.html#collectCornerBreakTracking-Context-Query

## collinear（1）

### `collinearLines`  
Returns true if the two lines are collinear.

```text
collinearLines(line1 is Line , line2 is Line )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#collinearLines-Line-Line

## color（1）

### `color`  
Create a Color from RGBA values, each between 0 and 1 (inclusive)

```text
color(red is number , green is number , blue is number , alpha is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#color-number-number-number-number

## combine（1）

### `combinePointsAndWeights`  
Combines a 3d unweighted points array and a 1d weights array into a 4d weighted points array

```text
combinePointsAndWeights(points is array , weights is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#combinePointsAndWeights-array-array

## composite（1）

### `compositePart`  
Feature that creates a composite part from provided bodies. Performs an opCreateCompositePart .

```text
compositePart(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#compositePart-Context-Id-map

## cone（1）

### `cone`  
Constructs a Cone from a coordinate system and a half angle.

```text
cone(cSys is CoordSystem , halfAngle is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cone-CoordSystem-ValueWithUnits

## connected（1）

### `connectedComponents`  
Find connected components in the topological graph of provided entities. Each component is a group of topologically connected entities, and each component is disjoint with (does not connect topologically with) any other component. Connectivity is tested using qAdjacent with the specified adjacencyType .

```text
connectedComponents(context is Context , entities is Query , adjacencyType is AdjacencyType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#connectedComponents-Context-Query-AdjacencyType

## constrained（1）

### `constrainedSurface`  
Constrained surface feature. Takes an arbitrary number of vertices and optional normal directions or meshes and creates a surface passing through the vertices/mesh points within a provided tolerance.

```text
constrainedSurface(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `csType` | `ConstrainedSurfaceType` | 子字段 | Determines if the input is a mesh or a collection of points. |
| `vertices` | `array` | 子字段 | Required if csType is ConstrainedSurfaceType.POINTS An array of elements, each with a vertex on the surface to include. Optionally, specify a directional object to set the normal in the normal field, and set flipNormal t |
| `meshes` | `Query` | 子字段 | Required if csType is ConstrainedSurfaceType.MESH A query of mesh faces or bodies. Each mesh vertex of the query elements is on the constrained surface. EXAMPLE "meshes" : qUnion([iLEjUaBPUqVOpC_query]) |
| `tolerance` | `ValueWithUnits` | 子字段 | Length to define how far from each vertex the constrained surface can be. |
| `optimize` | `OptimizationMethod` | 子字段 | Whether to optimize for performance ( OptimizationMethod.PERF ) or smoothness ( OptimizationMethod.SMOOTH ). |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#constrainedSurface-Context-Id-map

## construct（1）

### `constructPath`  
Construct a Path from a Query of edges, picking the starting point of the path based on query evaluation order for edgesQuery

```text
constructPath(context is Context , edgesQuery is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `edgesQuery` | `Query` | 顶层 | A Query of edges to form into a Path . The edges are ordered with query evaluation order, so a qUnion should be used to ensure a stable ordering. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#constructPath-Context-Query

## control（1）

### `controlPointMatrix`  
Cast a two-dimensional array of 3D position vectors to a ControlPointMatrix .

```text
controlPointMatrix(value is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#controlPointMatrix-array

## coord（1）

### `coordSystem`  
Creates a Cartesian coordinate system.

```text
coordSystem(origin is Vector , xAxis is Vector , zAxis is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `origin` | `Vector` | 顶层 | A 3D point in world space. |
| `xAxis` | `Vector` | 顶层 | A 3D vector in world space. Need not be normalized. |
| `zAxis` | `Vector` | 顶层 | A 3D vector in world space. Need not be normalized but must be orthogonal to xAxis. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#coordSystem-Vector-Vector-Vector

## coplanar（1）

### `coplanarPlanes`  
Returns true if the two planes are coplanar.

```text
coplanarPlanes(plane1 is Plane , plane2 is Plane )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#coplanarPlanes-Plane-Plane

## copy（1）

### `copyPart`  
Deprecated: Use opPattern , or the transform feature instead.

```text
copyPart(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#copyPart-Context-Id-map

## cos（1）

### `cos`  
Cosine, the ratio of the adjacent side over the hypotenuse in a right triangle of the specified angle.

```text
cos(value is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cos-ValueWithUnits

## cosh（1）

### `cosh`  
Hyperbolic cosine.

```text
cosh(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cosh-number

## cross（1）

### `cross`  
Returns the cross product of two 3-dimensional vectors.

```text
cross(vector1 is Vector , vector2 is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cross-Vector-Vector

## cube（1）

### `cube`  
Create a cube of a specified size, with one corner on the origin.

```text
cube(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `sideLength` | `ValueWithUnits` | 子字段 | EXAMPLE 1 * inch |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cube-Context-Id-map

## cwise（1）

### `cwiseProduct`  
Construct a matrix by multiplying corresponding elements of two matrices (which must be the same size).

```text
cwiseProduct(m1 is Matrix , m2 is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cwiseProduct-Matrix-Matrix

## cylinder（1）

### `cylinder`  
Constructs a cylinder from a coordinate system and a radius.

```text
cylinder(cSys is CoordSystem , radius is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cylinder-CoordSystem-ValueWithUnits

## debug（1）

### `debug`  
Print and, if applicable, display value in a Part Studio, highlighting or creating entities in a chosen color, red by default.

```text
debug(context is Context , value, color is DebugColor )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `color` | `DebugColor` | 顶层 | Optional The color of the debug highlight |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#debug-Context--DebugColor

## deduplicate（1）

### `deduplicate`  
Deduplicate an array. Maintains original array order, eliminating all but the first occurrence of a given duplicate.

```text
deduplicate(arr is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array of values to be deduplicated. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#deduplicate-array

## default（1）

### `defaultPathDistanceInformation`  
Returns a PathDistanceInformation with distance set to infinity and withinBoundingBox set to false

```text
defaultPathDistanceInformation()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defaultPathDistanceInformation

## derip（1）

### `deripEdges`  
Splits input sheet metal edges and adjusts them to lie on corresponding sheet metal part faces.

```text
deripEdges(context is Context , id is Id , edges is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#deripEdges-Context-Id-Query

## derive（1）

### `derive`  
Merges context returned by buildFunction(options.configuration) into context.

```text
derive(context is Context , id is Id , buildFunction is function , options is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `options` | `map` | 顶层 |  |
| `parts` | `Query` | 子字段 | Queries resolving to bodies in base context to be preserved. |
| `configuration` | `map` | 子字段 | The configuration of the part studio. |
| `clearSMDataFromAll` | `boolean` | 子字段 | Optional Default is true . If set to false , for every part in options.parts belonging to an active sheet metal model all 3d parts and flats of that sheet metal model survive and remain active. |
| `filterOutNonModifiable` | `boolean` | 子字段 | Optional Default is true . |
| `propagateMergeStatus` | `boolean` | 子字段 | Optional Default is true . |
| `noPartsError` | `ErrorStringEnum` | 子字段 | Optional Error to be reported if options.parts resolves to empty array. If field is not specified ErrorStringEnum.IMPORT_DERIVED_NO_PARTS is used. |
| `noPartsErrorParams` | `array` | 子字段 | Optional |
| `queriesToTrack` | `map` | 子字段 | Optional Map whose keys are Query s which resolve in the original derived context (that is, the context resulting from buildFunction ). If set, the output field trackingResults will contain values which resolve to each q |
| `mateConnectors` | `array` | 子字段 | Optional Array of queries for mate connectors, to evaluate in the new context. If set, the output field mateConnectors will be a map from each query to its resulting transform. |
| `mateConnectorIds` | `array` | 子字段 | Optional Array of creating feature ids for mate connectors. |
| `mateConnectorFeatureIndices` | `array` | 子字段 | Optional Array of indices into mate connectors created by feature. |
| `loadedContext` | `Context` | 子字段 | Optional Preloaded context, if available, of the reference. |
| `clearCustomProperties` | `boolean` | 子字段 | Optional Default is false . |
| `nameSuffix` | `string` | 子字段 | Optional A suffix to append to names of parts coming from base part studio. |

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `mateConnectors` | `map` | Map from mate connector query to Transform to that mate connector |
| `trackingResults` | `map` | Map from Query keys of queriesToTrack to each query's value in the new context (given as an array of transient queries) |

来源：https://cad.onshape.com/FsDoc/library.html#derive-Context-Id-function-map

## determinant（1）

### `determinant`  
Return the determinant of the matrix.

```text
determinant(m is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#determinant-Matrix

## diagonal（1）

### `diagonalMatrix`  
Given an array of diagonalValues of size n , construct an n x n matrix which has those values along its main diagonal (starting in the top-left), and 0 everywhere else.

```text
diagonalMatrix(diagonalValues is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#diagonalMatrix-array

## dissolve（1）

### `dissolveWires`  
Returns the union of any edges from the input query and all the edges of any body from the input query

```text
dissolveWires(edgesAndWires is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#dissolveWires-Query

## dot（1）

### `dot`  
Returns the dot product of two vectors.

```text
dot(vector1 is Vector , vector2 is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#dot-Vector-Vector

## draft（1）

### `draft`  
Feature performing an opDraft .

```text
draft(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `draftFeatureType` | `DraftFeatureType` | 子字段 | Optional Specifies a NEUTRAL_PLANE or PARTING_LINE draft. Default is NEUTRAL_PLANE . |
| `neutralPlane` | `Query` | 子字段 | Required if draftFeatureType is NEUTRAL_PLANE A planar face or mate connector defining both the neutral plane and pull direction of the the draft. The intersection of the drafted faces and the neutral plane remains uncha |
| `draftFaces` | `Query` | 子字段 | Required if draftFeatureType is NEUTRAL_PLANE The faces to draft for a NEUTRAL_PLANE draft. |
| `pullDirectionEntity` | `Query` | 子字段 | Required if draftFeatureType is PARTING_LINE An entity defining the pull direction of the draft. This entity should conform to the ALLOWS_DIRECTION specification in QueryFilterCompound . |
| `partingEdges` | `Query` | 子字段 | Required if draftFeatureType is PARTING_LINE Edges defining the parting line of the draft. These edges will remain unchanged as some adjacent faces, as defined by partingLineSides , are drafted. |
| `hintFaces` | `Query` | 子字段 | Optional For Onshape internal use. For PARTING_LINE draft, specifies in advance which adjacent faces of partingEdges should be treated as more along the pull direction. When unspecified, the feature will use a geometric  |
| `partingLineSides` | `PartingLineSides` | 子字段 | Required if draftFeatureType is PARTING_LINE Specifies whether to draft one or both faces adjacent to the parting edges, and whether the draft should be symmetrical if drafting both faces. See PartingLineSides . |
| `alongPull` | `boolean` | 子字段 | Required if PartingLineSides is ONE_SIDED Specifies which face will be drafted in a ONE_SIDED PARTING_LINE draft. If true , the face which is more along the pull direction from the perspective of the parting edge is draf |
| `angle` | `ValueWithUnits` | 子字段 | The draft angle, must be between 0 and 89.9 degrees. EXAMPLE 3 * degree |
| `pullDirection` | `boolean` | 子字段 | Optional Whether the pull direction of the draft should be reversed. In equivalent terms, whether the draft should use -angle as the draft angle ( true ), or angle as the draft angle ( false ). Default is false . |
| `secondAngle` | `ValueWithUnits` | 子字段 | Required if PartingLineSides is TWO_SIDED The second draft angle for a TWO_SIDED PARTING_LINE draft. Must be between 0 and 89.9 degrees. Note that when using TWO_SIDED , angle will be applied to faces that are away from  |
| `secondPullDirection` | `boolean` | 子字段 | Optional Whether the pull direction of the draft should be reversed for the second angle of a TWO_SIDED draft. In equivalent terms, whether the draft should use -secondAngle as the second draft angle ( true ), or secondA |
| `tangentPropagation` | `boolean` | 子字段 | Optional For a NEUTRAL_PLANE draft, true to propagate draft across tangent faces. Default is false . |
| `referenceEdgePropagation` | `boolean` | 子字段 | Optional For a PARTING_LINE draft, true to extend the parting line across connected edges of already included faces and tangent faces. Default is false . |
| `reFillet` | `boolean` | 子字段 | Optional true to attempt to defillet draft faces before the draft and reapply the fillets after. Default is false . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#draft-Context-Id-map

## dummy（1）

### `dummyQuery`  
（无描述）

```text
dummyQuery(operationId is Id , entityType is EntityType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#dummyQuery-Id-EntityType

## edit（1）

### `editCurveEditLogic`  
Edit logic function for curve editing

```text
editCurveEditLogic(context is Context , id is Id , oldDefinition is map , definition is map , isCreating is boolean )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#editCurveEditLogic-Context-Id-map-map-boolean

## elevate（1）

### `elevateBezierDegree`  
Elevate the degree of a bezier curve defined by an array of control points

```text
elevateBezierDegree(pointsIn is array , newDegree is number )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `pointsIn` | `array` | 顶层 | The control points of the curve to be elevated. Must be non-empty. |
| `newDegree` | `number` | 顶层 | The desired degree. If it is less than the number of control points, the control points will be returned unchanged. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#elevateBezierDegree-array-number

## ellipse（1）

### `ellipse`  
Returns a new Ellipse with the given parameters.

```text
ellipse(cSys is CoordSystem , majorRadius is ValueWithUnits , minorRadius is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#ellipse-CoordSystem-ValueWithUnits-ValueWithUnits

## ends（1）

### `endsWith`  
Return whether a string ends with the specified suffix.

```text
endsWith(s is string , suffix is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#endsWith-string-string

## extract（1）

### `extractDirection`  
Extract a direction from an axis or a plane. Useful for processing query parameters with the QueryFilterCompound.ALLOWS_DIRECTION filter.

```text
extractDirection(context is Context , entity is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#extractDirection-Context-Query

## face（1）

### `faceBlend`  
Feature performing a face blend.

```text
faceBlend(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#faceBlend-Context-Id-map

## faulty（1）

### `faultyArrayParameterId`  
（无描述）

```text
faultyArrayParameterId(arrayParameter is string , itemIndex is number , innerParameter is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#faultyArrayParameterId-string-number-string

## fill（1）

### `fill`  
Creates a surface bounded by input edges with prescribed continuity conditions, using opFillSurface .

```text
fill(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fill-Context-Id-map

## filter（1）

### `filter`  
Return the members of an array matching a predicate function, preserving element order.

```text
filter(arr is array , filterFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `filterFunction` | `function` | 顶层 | A function which takes one argument (a member of the input array) and returns a boolean . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#filter-array-function

## find（1）

### `findCornerBreak`  
Finds an SMCornerBreak in attribute corresponding to wallId, returns undefined if nothing found

```text
findCornerBreak(attribute is SMAttribute , wallId is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#findCornerBreak-SMAttribute-string

## first（1）

### `first`  
Return the first item in a map

```text
first(m is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#first-map

## fit（1）

### `fitSpline`  
Feature performing either opFitSpline or opSplineThroughEdges depending on selection

```text
fitSpline(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fitSpline-Context-Id-map

## floor（1）

### `floor`  
Round a number down to the nearest integer.

```text
floor(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#floor-number

## fold（1）

### `foldArray`  
Folds an array from left to right with a foldFunction .

```text
foldArray(arr is array , seed, foldFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array to fold. |
| `seed` | — | 顶层 | The initial value of the accumulator to be passed into the foldFunction . |
| `foldFunction` | `function` | 顶层 | A binary function which takes in an accumulator (the seed for the first iteration, and the result of the previous call for subsequent iterations) and an element of the passed in array. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#foldArray-array--function

## follow（1）

### `followWireEdgesToLaminarSource`  
If the query contains wire edges then this function will track the wire edges back through creation history to find laminar edges that the edge was copied from (or will return the original edge if none).

```text
followWireEdgesToLaminarSource(context is Context , query is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#followWireEdgesToLaminarSource-Context-Query

## for（1）

### `forEachEntity`  
Iterate through all entities provided by a query, calling the provided function once for each geometric entity resolved by the provided query .

```text
forEachEntity(context is Context , id is Id , query is Query , operationToPerform is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `operationToPerform` | `function` | 顶层 | EXAMPLE function(entity is Query, id is Id) { // perform operations with the entity } The first argument to this function is a query resolving to one single entity of the input query . The second argument to this functio |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#forEachEntity-Context-Id-Query-function

## from（1）

### `fromWorld`  
Convert a specified point from world space into a specified coordinate system.

```text
fromWorld(cSys is CoordSystem , worldPoint is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `worldPoint` | `Vector` | 顶层 | A 3D vector, measured in world space. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fromWorld-CoordSystem-Vector

## full（1）

### `fullTriadManipulator`  
Create a manipulator represented by a triad of perpendicular arrows, planes, angular position handles, which specify 3D transform.

```text
fullTriadManipulator(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `base` | — | 子字段 | The coordinate system the manipulator is aligned with when transform is the identity transform. Default is WORLD_COORD_SYSTEM. |
| `transform` | — | 子字段 | The 3D transform of the triad, relative to the base coordinate system. |
| `displayEditView` | — | 子字段 | Optional if true, display an edit text box when doing a linear drag or a rotation. Default is false. |
| `dragType` | — | 子字段 | Optional Which part of the manipulator is being dragged, if any. Only used in manipulator handling. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fullTriadManipulator-map

## group（1）

### `groupEntitiesByBody`  
Group entities by their owner body.

```text
groupEntitiesByBody(context is Context , entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#groupEntitiesByBody-Context-Query

## has（1）

### `hasSheetMetalAttribute`  
Check for presence of SMAttribute types.

```text
hasSheetMetalAttribute(context is Context , entities is Query , objectType is SMObjectType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#hasSheetMetalAttribute-Context-Query-SMObjectType

## hypot（1）

### `hypot`  
Hypotenuse function, as sqrt(a^2 + b^2) , but without any surprising results due to finite numeric precision.

```text
hypot(a is number , b is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#hypot-number-number

## import（1）

### `importForeign`  
Feature performing an opImportForeign , transforming the result if necessary.

```text
importForeign(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#importForeign-Context-Id-map

## initial（1）

### `initialQueryPredicate`  
Predicate showing the selection type and the relevant queries/enum allowed by this type.

```text
initialQueryPredicate(definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#initialQueryPredicate-map

## inside（1）

### `insideBox3d`  
Whether the specified point is within the bounding box.

```text
insideBox3d(point is Vector , bBox is Box3d )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#insideBox3d-Vector-Box3d

## instantiate（1）

### `instantiate`  
Create the instances (in the provided context) that were added to the instantiator

```text
instantiate(context is Context , instantiator is Instantiator )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#instantiate-Context-Instantiator

## intersect（1）

### `intersectMaps`  
Compute the intersection of the keysets of the input maps. In other words, returns a map whose keys are present in all input maps and whose values are taken from the last map.

```text
intersectMaps(maps is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#intersectMaps-array

## intersection（1）

### `intersection`  
Returns a LineLineIntersection representing the intersection between two lines. If the lines are collinear, line1 will be stored in the intersection field of that LineLineIntersection .

```text
intersection(line1 is Line , line2 is Line )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#intersection-Line-Line

## inverse（1）

### `inverse`  
Compute the inverse of a matrix. Throws an exception if the matrix is not square. If the matrix is singular the resulting matrix will contain infinities.

```text
inverse(m is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#inverse-Matrix

## isocline（1）

### `isocline`  
Creates curves or split faces in a given direction at a given degree.

```text
isocline(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isocline-Context-Id-map

## isoparametric（1）

### `isoparametricCurve`  
Creates isoparametric curves on faces by using opCreateCurvesOnFace

```text
isoparametricCurve(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isoparametricCurve-Context-Id-map

## jog（1）

### `jogSectionPart`  
Split a part down a jogged section line and delete all back bodies. Used by drawings. Needs to be a feature so that drawings created by queries can resolve. Any bodies not included in the target query are deleted.

```text
jogSectionPart(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `target` | `Query` | 子字段 | Bodies to be split. |
| `sketchPlane` | `Plane` | 子字段 | Plane that the jog line will be drawn in and extruded normal to. Everything on the positive x side of the jog line will be removed. |
| `jogPoints` | `array` | 子字段 | Points that the cutting line goes through in world coordinates. |
| `isPartialSection` | `boolean` | 子字段 | Whether or not it is a partial section cut. |
| `keepSketches` | `boolean` | 子字段 | Whether or not sketches will be kept in the section cut results. |
| `isBrokenOut` | `boolean` | 子字段 | Whether or not it is a broken-out section cut. |
| `isCropView` | `boolean` | 子字段 | Whether or not it is a crop section cut. |
| `brokenOutPointNumbers` | `array` | 子字段 | Array of the number of spline points of each broken-out section cut. |
| `brokenOutEndConditions` | `array` | 子字段 | Array of end conditions of each broken-out section cut. |
| `offsetPoints` | `array` | 子字段 | Array of points for offsetting the section lines. |
| `isAlignedSection` | `boolean` | 子字段 | Whether or not it is an aligned section cut. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#jogSectionPart-Context-Id-map

## keys（1）

### `keys`  
Returns the keys in the supplied map in map iteration order.

```text
keys(container is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#keys-map

## length（1）

### `length`  
Return the number of characters in a string.

```text
length(s is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#length-string

## line（1）

### `line`  
Creates a line from a point and a direction.

```text
line(origin is Vector , direction is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `direction` | `Vector` | 顶层 | The direction gets normalized by this function. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#line-Vector-Vector

## linear（1）

### `linearManipulator`  
Create a manipulator represented by a single arrow which can move along a single axis. See extrude for an example.

```text
linearManipulator(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `base` | — | 子字段 | The position of the manipulator when the offset is 0 . |
| `direction` | — | 子字段 | A 3D unit vector pointing on the axis on which the manipulator can be dragged. |
| `offset` | — | 子字段 | The positive or negative distance along direction from the base to the manipulator. |
| `sources` | — | 子字段 | Optional For Onshape internal use. |
| `minValue` | `ValueWithUnits` | 子字段 | Optional The minimum offset allowed. |
| `maxValue` | `ValueWithUnits` | 子字段 | Optional The maximum offset allowed. |
| `style` | `ManipulatorStyleEnum` | 子字段 | Optional |
| `primaryParameterId` | `string` | 子字段 | Optional The id of the definition field which is being manipulated. When set, the feature dialog focus will be shifted to the parameter in question when the manipulator is manipulated. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#linearManipulator-map

## match（1）

### `match`  
Test if s matches regExp in its entirety.

```text
match(s is string , regExp is string )
```

#### 参数说明

无参数。

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `hasMatch` | `boolean` | true if regExp matches s |
| `captures` | `array` | The first element is always the input string s . The following elements are a list of all captured groups. |

来源：https://cad.onshape.com/FsDoc/library.html#match-string-string

## matched（1）

### `matchedHoleProfile`  
Returns a new HoleProfile that is geometrically matched to the positionReference . This is useful for configurations like blind-in-last, where a transition from one radius to another must be made that matches the shape of the position reference, to avoid the hole tool intersecting incorrectly with the part(s) in question. To form a valid HoleDefinition , MATCHED profiles must come in pairs of different radii.

```text
matchedHoleProfile(positionReference is HolePositionReference , radius is ValueWithUnits , optionalParameters is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `optionalParameters` | `map` | 顶层 |  |
| `targetMustDifferFromPrevious` | `boolean` | 子字段 | Optional See HoleProfile . |
| `notApplicableForFirstTarget` | `boolean` | 子字段 | Optional See HoleProfile . |
| `name` | `string` | 子字段 | Optional See HoleProfile . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#matchedHoleProfile-HolePositionReference-ValueWithUnits-map

## mate（1）

### `mateConnector`  
Feature performing an opMateConnector .

```text
mateConnector(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `originQuery` | `Query` | 子字段 | The entity on which to place the mate connector EXAMPLE qFarthestAlong(qCreatedBy(id + "extrude1", EntityType.VERTEX), vector(1, 1, 1)) |
| `entityInferenceType` | `EntityInferenceType` | 子字段 | A method of producing the coordinate system EXAMPLE EntityInferenceType.POINT to place on a vertex, with the world coordinate system EXAMPLE EntityInferenceType.MID_POINT to place at the midpoint of an edge, with the Z a |
| `secondaryOriginQuery` | `query` | 子字段 | Optional Additional entity to inference with, used in some inference types. |
| `originType` | `OriginCreationType` | 子字段 | Optional EXAMPLE OriginCreationType.BETWEEN_ENTITIES to place mate connector origin on the midpoint between the speicified origin and the location of originAdditionalQuery . Default is OriginCreationType.ON_ENTITY . |
| `originAdditionalQuery` | `Query` | 子字段 | Required if originType is OriginCreationType.BETWEEN_ENTITIES |
| `flipPrimary` | `boolean` | 子字段 | Optional EXAMPLE true to flip the resulting Z axis |
| `secondaryAxisType` | `MateConnectorAxisType` | 子字段 | Optional Changes which axis (perpendicular to Z) will point along the secondary direction. Default is MateConnectorAxisType.PLUS_X |
| `realign` | `boolean` | 子字段 | Optional true to change direction of axes |
| `primaryAxisQuery` | `Query` | 子字段 | Required if realign is true Entity with axis to define the resulting Z direction |
| `secondaryAxisQuery` | `Query` | 子字段 | Required if realign is true Entity with axis to define the secondary axis (set by secondaryAxisType ) |
| `transform` | `boolean` | 子字段 | Optional Whether to change the origin position with translationX , translationY , and translationZ . The X/Y/Z directions of this translation are affected by primaryAxisQuery and secondaryAxisQuery and secondaryAxisType  |
| `translationX` | `ValueWithUnits` | 子字段 | Required if transform is true Distance to move the resulting origin along resulting X direction. |
| `translationY` | `ValueWithUnits` | 子字段 | Required if transform is true Distance to move the resulting origin along resulting Y direction |
| `translationZ` | `ValueWithUnits` | 子字段 | Required if transform is true Distance to move the resulting origin along resulting Z direction |
| `rotationType` | `RotationType` | 子字段 | Optional Axis to rotate around (does not change origin position) |
| `rotation` | `ValueWithUnits` | 子字段 | Optional Angle to rotate |
| `requireOwnerPart` | `boolean` | 子字段 | Optional Whether to error if owner part is not provided. Default is true . If false , the mate connector may be an independent body with no owner part. |
| `ownerPart` | `Query` | 子字段 | Required if requireOwnerPart is not false The owner body of the mate connector: when the owner is brought into an assembly, owned mate connectors will be brought in and move rigidly with it |
| `attachmentOption` | `AttachmentOption` | 子字段 | Optional if not AttachmentOption.NONE the mate connector will be attached to either owner or a selected entity. Default is AttachmentOption.NONE |
| `attachTo` | `Query` | 子字段 | Required if attachmentOption is AttachmentOption.TO_SELECTION Face or body to which the mate connector will be attached. The mate connector will follow transformations of this face or body. |
| `specifyNormal` | `boolean` | 子字段 | Optional EXAMPLE true override the Z direction with the known vector (definition.nx, definition.ny, definition.nz) . Used internally when the mate connector is placed on a mesh. |
| `nx` | `number` | 子字段 | Required if specifyNormal is true |
| `ny` | `number` | 子字段 | Required if specifyNormal is true |
| `nz` | `number` | 子字段 | Required if specifyNormal is true |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mateConnector-Context-Id-map

## material（1）

### `material`  
Constructs a material with a name and a density.

```text
material(name is string , density is ValueWithUnits )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `name` | `string` | 顶层 | The displayed name of the material. |
| `density` | `ValueWithUnits` | 顶层 | EXAMPLE 19.3 * gram / centimeter ^ 3 |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#material-string-ValueWithUnits

## max（1）

### `max`  
Return the greater of two values, which must be comparable with .

```text
max(value1, value2)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#max--

## memoize（1）

### `memoizeFunction`  
Memoize a unary (one-parameter) function. Once memoized, if the returned function is called with the same parameter twice, the second return value will be fetched from an internal cache. This can dramatically speed up calculations - particularly when f is called with the same parameter many times. The overhead of memoizing a function is negligible. Note that memoization will not properly work with functions that have side effects, such as modifying a box.

```text
memoizeFunction(f is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `f` | `function` | 顶层 | A unary function to be memoized. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#memoizeFunction-function

## merge（1）

### `mergeMaps`  
Add each key-value pair in the second map to a copy of first and return the result. Since later-added entries take precedence, nothing from the second map will be lost.

```text
mergeMaps(defaults is map , m is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mergeMaps-map-map

## mesh（1）

### `meshFaceParameter`  
Make a MeshFaceParameter from an array.

```text
meshFaceParameter(value is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#meshFaceParameter-array

## min（1）

### `min`  
Return the lesser of two values, which must be comparable with .

```text
min(value1, value2)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#min--

## mirror（1）

### `mirrorAcross`  
Returns a Transform which takes points on one side of a plane and transforms them to the other side. The resulting transform is non-rigid, and using this transform in an opTransform or similar operations will invert the transformed bodies.

```text
mirrorAcross(plane is Plane )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mirrorAcross-Plane

## move（1）

### `moveFace`  
Feature performing an opMoveFace .

```text
moveFace(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#moveFace-Context-Id-map

## norm（1）

### `norm`  
Return the square root of the sum of the squares of matrix elements.

```text
norm(m is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#norm-Matrix

## normalize（1）

### `normalize`  
Returns the (unitless) result of normalizing vector. Throws if the input is zero-length.

```text
normalize(vector is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `vector` | `Vector` | 顶层 | A Vector with any units. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#normalize-Vector

## parallel（1）

### `parallelVectors`  
Returns true if two vectors are parallel (within tolerance).

```text
parallelVectors(vector1 is Vector , vector2 is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#parallelVectors-Vector-Vector

## partition（1）

### `partitionSheetMetalParts`  
Partitions allParts into non-sheet metal parts and sheet metal parts. To preserve existing behavior of code the returned non-sm query is exactly the same as what is passed in for non-sm cases and a query is returned for them. The sheet metal results will usually be iterated through and so are returned as a map with the keys being the sheet metal ID and the values being the parts associated with that model.

```text
partitionSheetMetalParts(context is Context , allParts is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#partitionSheetMetalParts-Context-Query

## persistent（1）

### `persistentCoordSystem`  
Creates a persistent coordinate system.

```text
persistentCoordSystem(coordSystem is CoordSystem , coordSystemId is string , forceRightHanded is boolean )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `coordSystem` | `CoordSystem` | 顶层 | The coordinate system |
| `coordSystemId` | `string` | 顶层 | An id with which to associate the coordinate system. This id must be unique within the context of the parent entity that an becomes associated with this persistent coordinate system through setAttribute . |
| `forceRightHanded` | `boolean` | 顶层 | When true, ensures the coordinate system remains right-handed when mirrored by inverting the Y-axis. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#persistentCoordSystem-CoordSystem-string-boolean

## points（1）

### `pointsManipulator`  
A set of points which can be selected one at a time.

```text
pointsManipulator(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `points` | `array` | 子字段 | Array of 3d locations for points |
| `index` | `number` | 子字段 | The index of the currently selected point |
| `omittedPoint` | `Vector` | 子字段 | Optional. A point that is not in points (e.g. the selected point drawn by another manipulator) but should still count when sizing the dots. |
| `highlightCloseNeighbors` | `boolean` | 子字段 | Optional, defaults to false . If true , points that overlap or nearly overlap another point are drawn with a distinct style. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#pointsManipulator-map

## prepare（1）

### `prepareInitialArcSketch`  
Prepare to sketch the initial arc of the hem or flange, starting at the selected edge and wrapping either around the front of the back of the sheet. Returns information about arc ids and arc end position.

```text
prepareInitialArcSketch(wrapAroundFront is boolean , modelParameters is map , innerRadius is ValueWithUnits , angle is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#prepareInitialArcSketch-boolean-map-ValueWithUnits-ValueWithUnits

## println（1）

### `println`  
Print a message to the FeatureScript notices pane, followed by a newline.

```text
println(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#println-

## project（1）

### `project`  
Returns the projection of the point onto the line. See also other overloads of project .

```text
project(line is Line , point is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#project-Line-Vector

## range（1）

### `range`  
Return an array of numbers in a range. Only integers are allowed.

```text
range(from is number , to is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#range-number-number

## reciprocal（1）

### `reciprocal`  
Inverts a value, including units.

```text
reciprocal(val is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#reciprocal-ValueWithUnits

## regen（1）

### `regenError`  
regenError functions are used to construct maps for throwing to signal feature regeneration errors. Can either take a string for a custom message or an ErrorStringEnum for a built-in message. Custom messages are limited to ASCII characters. Messages longer than 200 characters will not be displayed fully.

```text
regenError(customMessage is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#regenError-string

## remap（1）

### `remapCornerBreaks`  
Remap corner breaks on walls whose wall id has changed. Takes the output of collectCornerBreakTracking as cornerBreakTracking .

```text
remapCornerBreaks(context is Context , cornerBreakTracking is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#remapCornerBreaks-Context-map

## repeat（1）

### `repeatString`  
Return a string made by repeating the first argument a specified number of times. For example: repeatString("foo", 5) returns "foofoofoofoofoo".

```text
repeatString(s is string , count is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#repeatString-string-number

## resize（1）

### `resize`  
Returns a copy of an array with size changed to newSize . If the new size is larger than the original size, the extra values are set to newValue .

```text
resize(arr is array , newSize is number , newValue)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#resize-array-number-

## reverse（1）

### `reverse`  
Return a copy of an array with elements in reverse order.

```text
reverse(arr is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#reverse-array

## ruled（1）

### `ruledSurface`  
Feature creating a ruled surface.

```text
ruledSurface(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#ruledSurface-Context-Id-map

## sanitize（1）

### `sanitizeControllingInformation`  
Removes all controllingFeatureId and parameterIdInFeature information from an SMAttribute. Replaces the provided attribute with sanitized attribute if replaceExisting is true. Return the sanitized attribute

```text
sanitizeControllingInformation(context is Context , attribute is SMAttribute , replaceExisting is boolean )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sanitizeControllingInformation-Context-SMAttribute-boolean

## scalar（1）

### `scalarTripleProduct`  
Returns the scalar triple product, a dot (b cross c), of three 3-dimensional vectors.

```text
scalarTripleProduct(vector1 is Vector , vector2 is Vector , vector3 is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#scalarTripleProduct-Vector-Vector-Vector

## section（1）

### `sectionPart`  
Feature creating a section of a part behind a plane. Internally, performs an opSplitPart followed by an opDeleteBodies .

```text
sectionPart(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sectionPart-Context-Id-map

## select（1）

### `selectDistanceComponent`  
Returns appropriate entry in distanceMap returned from measureDistance given the selected AxisWithCustom.

```text
selectDistanceComponent(distanceMap is map , componentSelector is AxisWithCustom )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#selectDistanceComponent-map-AxisWithCustom

## sin（1）

### `sin`  
Sine, the ratio of the opposite side over the hypotenuse in a right triangle of the specified angle.

```text
sin(value is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sin-ValueWithUnits

## sinh（1）

### `sinh`  
Hyperbolic sine.

```text
sinh(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sinh-number

## size（1）

### `size`  
Returns the size of an array. This counts only direct children; it does not recursively examine containers inside.

```text
size(container is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#size-array

## sketch（1）

### `sketchEntityQuery`  
Gets the wire body entities created for a specific sketch entity. If the sketch id created multiple sketch entities, will return all the wire bodies.

```text
sketchEntityQuery(operationId is Id , entityType, sketchEntityId is string )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `operationId` | `Id` | 顶层 | Id of the sketch feature. |
| `entityType` | — | 顶层 | EXAMPLE EntityType.EDGE to match the edges on the wire bodies. EXAMPLE EntityType.BODY to match the bodies themselves. EXAMPLE undefined to match both. |
| `sketchEntityId` | `string` | 顶层 | Sketch id. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sketchEntityQuery-Id--string

## sort（1）

### `sort`  
Return a sorted copy of an array. Current implementation uses merge sort.

```text
sort(entities is array , compareFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `compareFunction` | `function` | 顶层 | A function that takes two values, returns a negative value if the first is before the second, 0 if the two are equal, and positive value if the second is before the first. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sort-array-function

## sphere（1）

### `sphere`  
Feature creating a sphere. Internally, calls opSphere .

```text
sphere(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `center` | `Query` | 子字段 | A vertex query marking the sphere's center. |
| `radius` | `ValueWithUnits` | 子字段 | EXAMPLE 1 * inch |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sphere-Context-Id-map

## sqrt（1）

### `sqrt`  
Square root of a number .

```text
sqrt(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sqrt-number

## squared（1）

### `squaredNorm`  
Return the sum of the squares of matrix elements.

```text
squaredNorm(m is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#squaredNorm-Matrix

## starts（1）

### `startsWith`  
Return whether a string starts with the specified prefix.

```text
startsWith(s is string , prefix is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#startsWith-string-string

## sub（1）

### `subArray`  
Returns the subarray beginning at startIndex

```text
subArray(input is array , startIndex is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#subArray-array-number

## substring（1）

### `substring`  
Return a substring of a string starting at the specified start index.

```text
substring(s is string , startIndex is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#substring-string-number

## sum（1）

### `sum`  
Sum an array of elements that are all mutually addable. An empty array returns 0.

```text
sum(arr is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array of mutually addable elements to be summed. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sum-array

## svd（1）

### `svd`  
Compute the singular value decomposition of a matrix, i.e. s , u , and v , where m == u * s * transpose(v) and s is a diagonal matrix of singular values.

```text
svd(m is Matrix )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `m` | `Matrix` | 顶层 | an n-by-p matrix. |

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `u` | `Matrix` | An n-by-n unitary matrix |
| `s` | `Matrix` | An n-by-p diagonal matrix |
| `v` | `Matrix` | A p-by-p unitary matrix |

来源：https://cad.onshape.com/FsDoc/library.html#svd-Matrix

## swept（1）

### `sweptAlong`  
Check whether a face is swept along a specified direction.

```text
sweptAlong(context is Context , face is Query , direction is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sweptAlong-Context-Query-Vector

## tan（1）

### `tan`  
Tangent, the ratio of the opposite side over the adjacent side in a right triangle of the specified angle.

```text
tan(value is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tan-ValueWithUnits

## tanh（1）

### `tanh`  
Hyperbolic tangent.

```text
tanh(value is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tanh-number

## template（1）

### `templateString`  
Constructor for TemplateString .

```text
templateString(value is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `value` | `map` | 顶层 | A map with a "template" field and any number of other fields, which may be referenced in the template string as e.g. #myValue . Used in FeatureScript tables. See TemplateString docs for more info. EXAMPLE { "template" :  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#templateString-map

## toggle（1）

### `togglePointsManipulator`  
A series of points which can each be selected individually.

```text
togglePointsManipulator(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `points` | `array` | 子字段 | Array of 3d locations for points |
| `selectedIndices` | `array` | 子字段 | The indices of the currently selected points |
| `suppressedIndices` | `array` | 子字段 | The indices of any non-selectable points |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#togglePointsManipulator-map

## toleranced（1）

### `tolerancedValueToString`  
Converts a ValueWithUnits and an associated ToleranceInfo into a StringWithTolerances.

```text
tolerancedValueToString(prefix is string , value is ValueWithUnits , tolerance)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerancedValueToString-string-ValueWithUnits-

## torus（1）

### `torus`  
Constructs a torus from a coordinate system, the minor radius, and the major radius.

```text
torus(cSys is CoordSystem , minorRadius is ValueWithUnits , radius is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#torus-CoordSystem-ValueWithUnits-ValueWithUnits

## transpose（1）

### `transpose`  
Return the transpose of a matrix.

```text
transpose(m is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#transpose-Matrix

## triad（1）

### `triadManipulator`  
Create a manipulator represented by a triad of perpendicular arrows, aligned with the world axes, which specify a 3D position. See transformCopy for an example.

```text
triadManipulator(definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `base` | — | 子字段 | The position of the manipulator when the offset is 0 . |
| `offset` | — | 子字段 | The 3D position of the triad, relative to the base . |
| `sources` | — | 子字段 | Optional For Onshape internal use. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#triadManipulator-map

## unstable（1）

### `unstableIdComponent`  
Marks a given id component as "unstable" causing queries to treat it as a wildcard. This is useful for when the id component is not expected to be robust, such as an index into the results of an evaluated query.

```text
unstableIdComponent(addend)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#unstableIdComponent-

## validate（1）

### `validate`  
Validates that a part studio can be part of a custom standard content library

```text
validate(context is Context )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#validate-Context

## value（1）

### `valueWithUnitsAndPrecision`  
Constructs a ValueWithUnitsAndPrecision given the value and precision.

```text
valueWithUnitsAndPrecision(value is ValueWithUnits , precision is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#valueWithUnitsAndPrecision-ValueWithUnits-number

## wrap（1）

### `wrap`  
Feature performing an opWrap .

```text
wrap(context is Context , id is Id , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#wrap-Context-Id-map

## y（1）

### `yAxis`  
Returns the y-axis of a coordinate system

```text
yAxis(cSys is CoordSystem )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#yAxis-CoordSystem

## zip（1）

### `zip`  
Makes an array that aggregates elements from each of the arrays. Returns an array of arrays, where the i-th array contains the i-th element from each of the argument arrays. The array stops when the shortest input array is exhausted. With a single array argument, it returns an array of single element arrays. With no arguments, it returns an empty array.

```text
zip(arr is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array of arrays to aggregate. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#zip-array

---

> 生成命令：`node _local-dev/onshape-spec/build-fsdoc-layer-doc.cjs other`。
> 修改 `functions.json` 后重新生成；不要手工编辑本文件。
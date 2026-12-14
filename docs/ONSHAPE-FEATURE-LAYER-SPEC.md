# Onshape feature 层接口规范（UI 特征函数）

| 项目 | 内容 |
|---|---|
| 版本 | v0.2（FsDoc + REST 证据） |
| 日期 | 2026-12-07 |
| 范围 | **54 个函数** |
| 数据源 | `docs/reference/onshape/functions.json` + `docs/reference/onshape/feature-rest-definitions.json` |
| 字段证据 | FsDoc 展开 8 / REST 语料 31 / 缺证 15（共 54） |
| 定位 | feature 层是 UI 特征命令，负责参数、选择、特征状态，并调用一个或多个 op。 |

## 0. 读法

- 每个函数包含：语义描述、函数签名、参数说明、返回值、来源。
- feature 层签名用 TypeScript 风格，`definition` 字段和返回类型写在签名里；helper/other 保留 FsDoc 原始签名。
- `?` = 可选；注释/必填列里的 `Required if ...` = 条件必填。
- FsDoc 未展开 `definition` 的 feature 追加「REST 参数证据」；REST 参数含版本/兼容字段，**不等同** FsDoc 字段或 UI 字段。

## 1. 分组统计

| 组 | 数量 |
|---|---:|
| 基础特征 | 6 |
| 修饰特征 | 7 |
| 阵列/组合 | 6 |
| 直接编辑 | 2 |
| 曲线/曲面 | 8 |
| 引用/元数据 | 6 |
| 钣金 | 14 |
| 框架 | 5 |
| **合计** | **54** |

## 基础特征（6）

### `enclose`  
Feature performing an opEnclose .

```ts
enclose(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=enclose` 样本 **2** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **6** 个参数（括号内为出现样本数）：

`asVersion`(2) · `booleanScope`(2) · `defaultScope`(2) · `entities`(2) · `keepTools`(2) · `operationType`(2)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `operationType` | `NewBodyOperationType` | NEW |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#enclose-Context-Id-map

### `extrude`  
Create an extrude, as used in Onshape's extrude feature.

```ts
extrude(
  context: Context,
  id: Id,
  definition: {
    bodyType?: ExtendedToolBodyType; // Optional Specifies a SOLID or SURFACE or THIN extrude. Default is SOLID .
    entities: Query; // Required if bodyType is SOLID The planar faces and/or sketch regions to extrude. EXAMPLE qSketchRegion(id + "sketch1") specifies all sketch regions of a given sketch.
    surfaceEntities: Query; // Required if bodyType is SURFACE The sketch curves to extrude. EXAMPLE qCreatedBy(id + "sketch1", EntityType.EDGE)
    endBound?: BoundingType; // Optional The end bounding condition for the extrude. Default is BLIND .
    oppositeDirection?: boolean; // Optional EXAMPLE true to flip the direction of the extrude to point opposite the face/sketch normal.
    depth: ValueWithUnits; // Required if endBound is BLIND A length specifying the extrude depth. For a blind extrude, specifies the depth of the first extrude direction. For a symmetric extrude, specifies ...
    endBoundEntityFace: Query; // Required if endBound is UP_TO_SURFACE Specifies the face or surface to bound the extrude.
    endBoundEntityBody: Query; // Required if endBound is UP_TO_BODY Specifies the surface or solid body to bound the extrude.
    endBoundEntityVertex: Query; // Required if endBound is UP_TO_VERTEX Specifies the vertex to bound the extrude.
    hasOffset?: boolean; // Optional EXAMPLE true to add a translational offset from the selected face, surface, solid body or vertex.
    offsetDistance: ValueWithUnits; // Required if offset is true The translational distance between the selected face, surface, solid body or vertex and the cap of the extrude. EXAMPLE 0.5 * inch
    offsetOppositeDirection?: boolean; // Optional EXAMPLE false to offset away from the selected end bound (default) EXAMPLE true to offset into the selected end bound
    hasDraft?: boolean; // Optional EXAMPLE true to add a draft to the extrude.
    draftAngle: ValueWithUnits; // Required if hasDraft is true The angle, as measured from the extrude direction, at which to draft. EXAMPLE 10 * degree
    draftPullDirection?: boolean; // Optional EXAMPLE false to draft outwards (default) EXAMPLE true to draft inwards
    hasSecondDirection?: boolean; // Optional EXAMPLE true to specify a second direction.
    secondDirectionBound?: BoundingType; // Optional The bounding type of the second direction. Can be different from the bounding type of the first direction.
    secondDirectionOppositeDirection?: boolean; // Optional EXAMPLE true will flip the second end direction to align opposite the plane/face's normal.
    secondDirectionDepth: ValueWithUnits; // Required if secondDirectionBound is BLIND A length specifying the second direction's extrude depth.
    secondDirectionBoundEntityFace: Query; // Required if secondDirectionBound is UP_TO_SURFACE specifies the face or surface to bound the extrude.
    secondDirectionBoundEntityBody: Query; // Required if secondDirectionBound is UP_TO_BODY specifies the surface or solid body to bound the extrude.
    secondDirectionBoundEntityVertex: Query; // Required if secondDirectionBound is UP_TO_VERTEX specifies the vertex to bound the extrude.
    hasSecondDirectionOffset?: boolean; // Optional EXAMPLE true to add a translational offset from the selected face, surface, solid body or vertex.
    secondDirectionOffsetDistance: ValueWithUnits; // Required if offset is true The translational distance between the selected face, surface, solid body or vertex and the cap of the extrude. EXAMPLE 0.5 * inch
    secondDirectionOffsetOppositeDirection?: boolean; // Optional EXAMPLE false to offset away from the selected second direction end bound (default) EXAMPLE true to offset into the selected second direction end bound
    hasSecondDirectionDraft?: boolean; // Optional EXAMPLE true to add a draft to the second direction extrude.
    secondDirectionDraftPullDirection?: boolean; // Optional EXAMPLE false to draft the second direction outwards (default) EXAMPLE true to draft the second direction inwards
    operationType?: NewBodyOperationType; // Optional Specifies how the newly created body will be merged with existing bodies.
    defaultScope?: boolean; // Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope
    booleanScope: Query; // Required if defaultScope is false The specified bodies to merge with.
    wallShape: Query; // Required if bodyType is THIN The specified planar face or sketch edges defining the thin wall shape.
    thickness1: ValueWithUnits; // Required if bodyType is THIN The outwards thickness of the thin wall.
    thickness2: ValueWithUnits; // Required if bodyType is THIN The inwards thickness of the thin wall.
    flipWall?: boolean; // Optional EXAMPLE true to apply the first offset value instead of the second and vice versa
  },
): void
```

#### 参数说明（`definition` 字段）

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

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#extrude-Context-Id-map

### `loft`  
Feature performing an opLoft .

```ts
loft(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=loft` 样本 **8** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **34** 个参数（括号内为出现样本数）：

`addGuides`(8) · `asVersion`(8) · `bodyType`(8) · `booleanScope`(8) · `connections`(8) · `defaultScope`(8) · `endCondition`(8) · `endMagnitude`(8) · `guidesArray`(8) · `makePeriodic`(8) · `matchConnections`(8) · `operationType`(8) · `sheetProfilesArray`(8) · `startCondition`(8) · `startMagnitude`(8) · `wireProfilesArray`(8) · `addSections`(7) · `booleanSurfaceScope`(7) · `defaultSurfaceScope`(7) · `sectionCount`(7) · `spine`(7) · `surfaceOperationType`(7) · `trimGuidesByProfiles`(7) · `trimProfiles`(7) · `adjacentFacesEnd`(6) · `adjacentFacesStart`(6) · `curveCount`(6) · `showIsocurves`(6) · `flipWall`(1) · `midplane`(1) · `thickness`(1) · `thickness1`(1) · `thickness2`(1) · `trimEnds`(1)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `bodyType` | `ExtendedToolBodyType` | SOLID / SURFACE |
| `endCondition` | `LoftEndDerivativeType` | DEFAULT / NORMAL_TO_PROFILE |
| `operationType` | `NewBodyOperationType` | ADD / NEW |
| `startCondition` | `LoftEndDerivativeType` | DEFAULT / NORMAL_TO_PROFILE |
| `surfaceOperationType` | `NewSurfaceOperationType` | ADD / NEW |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#loft-Context-Id-map

### `revolve`  
Feature performing an opRevolve , followed by an opBoolean . For simple revolves, prefer using opRevolve directly.

```ts
revolve(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=revolve` 样本 **121** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **26** 个参数（括号内为出现样本数）：

`angle`(121) · `angleBack`(121) · `asVersion`(121) · `axis`(121) · `bodyType`(121) · `booleanScope`(121) · `defaultScope`(121) · `endBound`(121) · `entities`(121) · `fullRevolve`(121) · `hasStartBound`(121) · `operationType`(121) · `oppositeDirection`(121) · `startBound`(121) · `surfaceEntities`(121) · `symmetric`(121) · `booleanSurfaceScope`(103) · `defaultSurfaceScope`(103) · `surfaceOperationType`(103) · `revolveType`(72) · `flipWall`(65) · `midplane`(65) · `thickness`(65) · `thickness1`(65) · `thickness2`(65) · `wallShape`(65)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `bodyType` | `ExtendedToolBodyType` | SOLID / THIN |
| `endBound` | `RevolveBoundingType` | BLIND |
| `operationType` | `NewBodyOperationType` | ADD / NEW / REMOVE |
| `startBound` | `RevolveBoundingType` | BLIND |
| `surfaceOperationType` | `NewSurfaceOperationType` | NEW |
| `revolveType` | `RevolveType` | FULL / ONE_DIRECTION |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#revolve-Context-Id-map

### `sweep`  
Feature performing an opSweep , followed by an opBoolean . For simple sweeps, prefer using opSweep directly.

```ts
sweep(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sweep` 样本 **40** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **21** 个参数（括号内为出现样本数）：

`asVersion`(40) · `lockDirectionQuery`(40) · `lockFaces`(40) · `path`(40) · `profileControl`(40) · `profiles`(40) · `bodyType`(37) · `booleanScope`(37) · `defaultScope`(37) · `operationType`(37) · `surfaceProfiles`(37) · `booleanSurfaceScope`(36) · `defaultSurfaceScope`(36) · `surfaceOperationType`(36) · `flipWall`(22) · `midplane`(22) · `thickness`(22) · `thickness1`(22) · `thickness2`(22) · `trimEnds`(22) · `wallShape`(22)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `profileControl` | `ProfileControlMode` | NONE |
| `bodyType` | `ExtendedToolBodyType` | SOLID |
| `operationType` | `NewBodyOperationType` | ADD / NEW / REMOVE |
| `surfaceOperationType` | `NewSurfaceOperationType` | NEW |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sweep-Context-Id-map

### `thicken`  
Feature performing an opThicken , followed by an opBoolean . For simple thickens, prefer using opThicken directly.

```ts
thicken(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=thicken` 样本 **1** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **9** 个参数（括号内为出现样本数）：

`asVersion`(1) · `booleanScope`(1) · `defaultScope`(1) · `entities`(1) · `keepTools`(1) · `operationType`(1) · `oppositeDirection`(1) · `thickness1`(1) · `thickness2`(1)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `operationType` | `NewBodyOperationType` | NEW |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#thicken-Context-Id-map

## 修饰特征（7）

### `chamfer`  
The chamfer feature directly performs an opChamfer operation.

```ts
chamfer(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=chamfer` 样本 **192** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **11** 个参数（括号内为出现样本数）：

`asVersion`(192) · `chamferMethod`(192) · `directionOverrides`(192) · `entities`(192) · `tangentPropagation`(192) · `width`(192) · `angle`(184) · `chamferType`(184) · `oppositeDirection`(184) · `width1`(184) · `width2`(184)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `chamferMethod` | `ChamferMethod` | FACE_OFFSET |
| `chamferType` | `ChamferType` | EQUAL_OFFSETS / OFFSET_ANGLE / TWO_OFFSETS |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#chamfer-Context-Id-map

### `externalThread`  
Given a list of edge or selections and an optional offset, find the cylindrical faces corresponding to them split the face at the offset, and add external thread size data.

```ts
externalThread(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=externalThread` 样本 **6** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **12** 个参数（括号内为出现样本数）：

`addChamfer`(6) · `addUndercut`(6) · `asVersion`(6) · `branchOfStandard`(6) · `chamferAngle`(6) · `chamferWidth`(6) · `depthType`(6) · `entities`(6) · `splitFace`(6) · `threadDepth`(6) · `undercutDiameter`(6) · `undercutLength`(6)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `depthType` | `DepthType` | Blind / UpToNext |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#externalThread-Context-Id-map

### `fillet`  
Feature performing an opFillet or opFullRoundFillet .

```ts
fillet(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=fillet` 样本 **369** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **39** 个参数（括号内为出现样本数）：

`allowEdgeOverflow`(369) · `asVersion`(369) · `endPartialType`(369) · `entities`(369) · `nonCircularRadius`(369) · `radius`(369) · `rho`(369) · `startPartialType`(369) · `tangentPropagation`(369) · `useTrimmedFirstBound`(369) · `useTrimmedSecondBound`(369) · `crossSection`(300) · `defaultsChanged`(300) · `isVariable`(300) · `magnitude`(300) · `smoothTransition`(300) · `vertexSettings`(300) · `centerFaces`(275) · `filletType`(275) · `side1Face`(275) · `side2Face`(275) · `blendControlType`(270) · `width`(270) · `keepEdges`(223) · `pointOnEdgeSettings`(223) · `smoothCornerExceptions`(223) · `smoothCorners`(223) · `flipAsymmetric`(220) · `isAsymmetric`(220) · `isPartial`(220) · `otherRadius`(220) · `partialFirstEdgeTotalParameter`(220) · `partialOppositeParameter`(220) · `partialSecondEdgeTotalParameter`(220) · `secondBound`(220) · `endPartialEntity`(10) · `endPartialOffset`(10) · `startPartialEntity`(10) · `startPartialOffset`(10)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `endPartialType` | `EndTypePartialFillet` | PERCENTAGE |
| `startPartialType` | `EndTypePartialFillet` | PERCENTAGE |
| `crossSection` | `FilletCrossSection` | CIRCULAR |
| `filletType` | `FilletType` | EDGE / FULL_ROUND |
| `blendControlType` | `BlendControlType` | RADIUS |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fillet-Context-Id-map

### `hole`  
Creates holes of specific dimensions and style, based either on standard hole size, or by user-defined values. Each hole's position and orientation are specified using sketch points.

```ts
hole(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=hole` 样本 **303** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **161** 个参数（括号内为出现样本数）：

`asVersion`(303) · `endStyle`(303) · `holeDiameter`(303) · `holeVersion`(303) · `isTappedThrough`(303) · `isV2`(303) · `locations`(303) · `oppositeDirection`(303) · `scope`(303) · `style`(303) · `tapDrillDiameter`(303) · `standardBlindInLast`(302) · `standardTappedOrClearance`(302) · `startStyle`(302) · `showTappedDepth`(301) · `tapClearance`(301) · `majorDiameter`(297) · `holeDiameterPrecision`(276) · `holeDiameterToleranceBoundDeviationLower`(276) · `holeDiameterToleranceBoundDeviationUpper`(276) · `holeDiameterToleranceBoundLimitsLower`(276) · `holeDiameterToleranceBoundLimitsUpper`(276) · `holeDiameterToleranceBoundSymmetrical`(276) · `holeDiameterToleranceType`(276) · `tapDrillDiameterPrecision`(276) · `tapDrillDiameterToleranceBoundDeviationLower`(276) · `tapDrillDiameterToleranceBoundDeviationUpper`(276) · `tapDrillDiameterToleranceBoundLimitsLower`(276) · `tapDrillDiameterToleranceBoundLimitsUpper`(276) · `tapDrillDiameterToleranceBoundSymmetrical`(276) · `tapDrillDiameterToleranceType`(276) · `tappedAngle`(276) · `tipAngleStyle`(276) · `ansiThreadClass`(274) · `endBoundEntity`(274) · `holeDepthMultiple`(274) · `holeDepthMultiplePrecision`(274) · `holeDepthMultipleToleranceBoundDeviationLower`(274) · `holeDepthMultipleToleranceBoundDeviationUpper`(274) · `holeDepthMultipleToleranceBoundLimitsLower`(274) · `holeDepthMultipleToleranceBoundLimitsUpper`(274) · `holeDepthMultipleToleranceBoundSymmetrical`(274) · `holeDepthMultipleToleranceType`(274) · `initEntities`(274) · `isMultiple`(274) · `isoThreadClass`(274) · `offset`(274) · `offsetDistance`(274) · `oppositeOffsetDirection`(274) · `showThreadClass`(274) · `threadStandard`(274) · `featureName`(243) · `holeDiameterFitToleranceTable`(243) · `holeDiameterholeClassToleranceBoundLimitsLower`(243) · `holeDiameterholeClassToleranceBoundLimitsUpper`(243) · `startBoundEntity`(243) · `ansiHoleTable`(218) · `ansiHoleTableEx`(218) · `endStyleV2`(218) · `hasClearance`(218) · `holeDiameterV2holeClassToleranceBoundLimitsLower`(218) · `holeDiameterV2holeClassToleranceBoundLimitsUpper`(218) · `isoHoleTable`(218) · `isoHoleTableEx`(218) · `styleV2`(218) · `unitsSystem`(218) · `isoThreadClassV2`(215) · `showThreadClassV2`(215) · `cBoreDepthV3`(214) · `cBoreDiameterV3`(214) · `cSinkAngleV3`(214) · `cSinkDiameterV3`(214) · `holeDepthComputedV3`(214) · `holeDepthV3`(214) · `holeDiameterV3`(214) · `tapDrillDiameterV3`(214) · `tappedDepthV3`(214) · `tipAngleV3`(214) · `ansiThreadClassV2`(208) · `cBoreDepth`(92) · `cBoreDiameter`(92) · `cSinkAngle`(92) · `cSinkDiameter`(92) · `holeDepth`(92) · `tappedDepth`(90) · `cBoreDepthPrecision`(65) · `cBoreDepthToleranceBoundDeviationLower`(65) · `cBoreDepthToleranceBoundDeviationUpper`(65) · `cBoreDepthToleranceBoundLimitsLower`(65) · `cBoreDepthToleranceBoundLimitsUpper`(65) · `cBoreDepthToleranceBoundSymmetrical`(65) · `cBoreDepthToleranceType`(65) · `cBoreDiameterPrecision`(65) · `cBoreDiameterToleranceBoundDeviationLower`(65) · `cBoreDiameterToleranceBoundDeviationUpper`(65) · `cBoreDiameterToleranceBoundLimitsLower`(65) · `cBoreDiameterToleranceBoundLimitsUpper`(65) · `cBoreDiameterToleranceBoundSymmetrical`(65) · `cBoreDiameterToleranceType`(65) · `cSinkAnglePrecision`(65) · `cSinkAngleToleranceBoundDeviationLower`(65) · `cSinkAngleToleranceBoundDeviationUpper`(65) · `cSinkAngleToleranceBoundLimitsLower`(65) · `cSinkAngleToleranceBoundLimitsUpper`(65) · `cSinkAngleToleranceBoundSymmetrical`(65) · `cSinkAngleToleranceType`(65) · `cSinkDiameterPrecision`(65) · `cSinkDiameterToleranceBoundDeviationLower`(65) · `cSinkDiameterToleranceBoundDeviationUpper`(65) · `cSinkDiameterToleranceBoundLimitsLower`(65) · `cSinkDiameterToleranceBoundLimitsUpper`(65) · `cSinkDiameterToleranceBoundSymmetrical`(65) · `cSinkDiameterToleranceType`(65) · `holeDepthPrecision`(65) · `holeDepthToleranceBoundDeviationLower`(65) · `holeDepthToleranceBoundDeviationUpper`(65) · `holeDepthToleranceBoundLimitsLower`(65) · `holeDepthToleranceBoundLimitsUpper`(65) · `holeDepthToleranceBoundSymmetrical`(65) · `holeDepthToleranceType`(65) · `tappedDepthPrecision`(65) · `tappedDepthToleranceBoundDeviationLower`(65) · `tappedDepthToleranceBoundDeviationUpper`(65) · `tappedDepthToleranceBoundLimitsLower`(65) · `tappedDepthToleranceBoundLimitsUpper`(65) · `tappedDepthToleranceBoundSymmetrical`(65) · `tappedDepthToleranceType`(65) · `tipAngle`(65) · `tipAnglePrecision`(65) · `tipAngleToleranceBoundDeviationLower`(65) · `tipAngleToleranceBoundDeviationUpper`(65) · `tipAngleToleranceBoundLimitsLower`(65) · `tipAngleToleranceBoundLimitsUpper`(65) · `tipAngleToleranceBoundSymmetrical`(65) · `tipAngleToleranceType`(65) · `holeDepthComputed`(63) · `holeDepthComputedPrecision`(63) · `holeDepthComputedToleranceBoundDeviationLower`(63) · `holeDepthComputedToleranceBoundDeviationUpper`(63) · `holeDepthComputedToleranceBoundLimitsLower`(63) · `holeDepthComputedToleranceBoundLimitsUpper`(63) · `holeDepthComputedToleranceBoundSymmetrical`(63) · `holeDepthComputedToleranceType`(63) · `holeDiameterV2`(7) · `holeDiameterV2FitToleranceTable`(7) · `holeDiameterV2Precision`(7) · `holeDiameterV2ToleranceBoundDeviationLower`(7) · `holeDiameterV2ToleranceBoundDeviationUpper`(7) · `holeDiameterV2ToleranceBoundLimitsLower`(7) · `holeDiameterV2ToleranceBoundLimitsUpper`(7) · `holeDiameterV2ToleranceBoundSymmetrical`(7) · `holeDiameterV2ToleranceType`(7) · `tapDrillDiameterV2`(7) · `tapDrillDiameterV2Precision`(7) · `tapDrillDiameterV2ToleranceBoundDeviationLower`(7) · `tapDrillDiameterV2ToleranceBoundDeviationUpper`(7) · `tapDrillDiameterV2ToleranceBoundLimitsLower`(7) · `tapDrillDiameterV2ToleranceBoundLimitsUpper`(7) · `tapDrillDiameterV2ToleranceBoundSymmetrical`(7) · `tapDrillDiameterV2ToleranceType`(7) · `toleranceMatching`(3)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `endStyle` | `HoleEndStyle` | BLIND / THROUGH / UP_TO_ENTITY / UP_TO_NEXT |
| `holeVersion` | `HoleVersion` | LEGACY / V3 |
| `style` | `HoleStyle` | C_BORE / C_SINK / SIMPLE |
| `startStyle` | `HoleStartStyle` | PART / PLANE / SKETCH |
| `holeDiameterPrecision` | `PrecisionType` | DEFAULT |
| `holeDiameterToleranceType` | `ToleranceTypeExtended` | FIT_WITH_TOLERANCE / NONE |
| `tapDrillDiameterPrecision` | `PrecisionType` | DEFAULT |
| `tapDrillDiameterToleranceType` | `ToleranceType` | NONE |
| `tipAngleStyle` | `TipAngleStyle` | DEGREE118 / FLAT |
| `holeDepthMultiplePrecision` | `PrecisionType` | DEFAULT |
| `holeDepthMultipleToleranceType` | `ToleranceType` | NONE |
| `threadStandard` | `ThreadStandard` | ANSI / ISO / UNSET |
| `endStyleV2` | `HoleEndStyleV2` | BLIND / THROUGH / UP_TO_ENTITY / UP_TO_NEXT |
| `styleV2` | `HoleStyle` | C_BORE / C_SINK / SIMPLE |
| `unitsSystem` | `UnitsSystem` | INCH / METRIC |
| `cBoreDepthPrecision` | `PrecisionType` | DEFAULT |
| `cBoreDepthToleranceType` | `ToleranceType` | NONE |
| `cBoreDiameterPrecision` | `PrecisionType` | DEFAULT |
| `cBoreDiameterToleranceType` | `ToleranceType` | NONE |
| `cSinkAnglePrecision` | `PrecisionType` | DEFAULT |
| `cSinkAngleToleranceType` | `ToleranceType` | NONE |
| `cSinkDiameterPrecision` | `PrecisionType` | DEFAULT |
| `cSinkDiameterToleranceType` | `ToleranceType` | NONE |
| `holeDepthPrecision` | `PrecisionType` | DEFAULT |
| `holeDepthToleranceType` | `ToleranceType` | NONE |
| `tappedDepthPrecision` | `PrecisionType` | DEFAULT |
| `tappedDepthToleranceType` | `ToleranceType` | NONE |
| `tipAnglePrecision` | `PrecisionType` | DEFAULT |
| `tipAngleToleranceType` | `ToleranceType` | NONE |
| `holeDepthComputedPrecision` | `PrecisionType` | DEFAULT |
| `holeDepthComputedToleranceType` | `ToleranceType` | NONE |
| `holeDiameterV2Precision` | `PrecisionType` | DEFAULT |
| `holeDiameterV2ToleranceType` | `ToleranceTypeExtended` | NONE |
| `tapDrillDiameterV2Precision` | `PrecisionType` | DEFAULT |
| `tapDrillDiameterV2ToleranceType` | `ToleranceType` | NONE |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#hole-Context-Id-map

### `modifyFillet`  
Feature performing an opModifyFillet .

```ts
modifyFillet(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=modifyFillet` 样本 **4** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **5** 个参数（括号内为出现样本数）：

`asVersion`(4) · `faces`(4) · `modifyFilletType`(4) · `radius`(4) · `reFillet`(4)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `modifyFilletType` | `ModifyFilletType` | REMOVE_FILLET |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#modifyFillet-Context-Id-map

### `rib`  
Creates ribs from selected profiles. The ribs can be either free standing or merged with their mating part. Profiles must be non-construction sketch edges.

```ts
rib(
  context: Context,
  id: Id,
  definition: {
    profiles: Query; // Edges which form the center lines of the ribs.
    parts: Query; // Parts which form the boundary of the ribs.
    thickness: ValueWithUnits; // Thickness of the ribs.
    ribExtrusionDirection: RibExtrusionDirection; // Whether the rib is extruded perpendicular or parallel to the plane.
    oppositeDirection: boolean; // Whether the ribs are extruded in the positive or negative direction.
    hasDraft?: boolean; // Optional EXAMPLE true to add a draft to the rib.
    draftAngle: ValueWithUnits; // Required if hasDraft is true The angle of the draft with respect to the extruded direction of the rib. EXAMPLE 10 * degree
    draftPullDirection?: boolean; // Optional EXAMPLE false to draft outwards (default) EXAMPLE true to draft inwards
    extendProfilesUpToPart: boolean; // Whether the ribs are extruded up to a boundary part.
    mergeRibs: boolean; // Whether the ribs are merged with the mating part.
  },
): void
```

#### 参数说明（`definition` 字段）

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

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#rib-Context-Id-map

### `shell`  
Feature performing an opShell .

```ts
shell(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=shell` 样本 **21** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **6** 个参数（括号内为出现样本数）：

`asVersion`(21) · `entities`(21) · `oppositeDirection`(21) · `thickness`(21) · `isHollow`(13) · `parts`(13)


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#shell-Context-Id-map

## 阵列/组合（6）

### `booleanBodies`  
The boolean feature. Performs an opBoolean after a possible opOffsetFace if the operation is subtraction.

```ts
booleanBodies(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=booleanBodies` 样本 **60** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **11** 个参数（括号内为出现样本数）：

`asVersion`(60) · `keepTools`(60) · `operationType`(60) · `targets`(60) · `tools`(60) · `entitiesToOffset`(48) · `offset`(48) · `offsetAll`(48) · `offsetDistance`(48) · `oppositeDirection`(48) · `reFillet`(48)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `operationType` | `BooleanOperationType` | SUBTRACTION / UNION |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#booleanBodies-Context-Id-map

### `circularPattern`  
Performs a body, face, or feature circular pattern. Internally, performs an applyPattern , which in turn performs an opPattern or, for a feature pattern, calls the feature function.

```ts
circularPattern(
  context: Context,
  id: Id,
  definition: {
    patternType?: PatternType; // Optional Specifies a PART , FEATURE , or FACE pattern. Default is PART .
    entities: Query; // Required if patternType is PART The parts to pattern. EXAMPLE qCreatedBy(id + "extrude1", EntityType.BODY)
    faces: Query; // Required if patternType is FACE The faces to pattern.
    instanceFunction: FeatureList; // Required if patternType is FEATURE The FeatureList of the features to pattern.
    axis: Query; // The axis of the pattern.
    angle: ValueWithUnits; // The angle between each pattern instance, or the total angle spanned by the pattern if equalSpace is true . EXAMPLE 360 * degree
    instanceCount: number; // The resulting number of pattern entities, unless isCentered is true . EXAMPLE 4 to have 4 resulting pattern entities (including the seed).
    oppositeDirection?: boolean; // Optional EXAMPLE true to switch the direction of the pattern around the axis.
    equalSpace?: boolean; // Optional EXAMPLE true for the entire pattern to lie within angle EXAMPLE false for there to be angle between each pattern instance (default)
    isCentered?: boolean; // Optional Whether to center the pattern on the seed. When set to true , instanceCount - 1 pattern entities are created in each direction around the axis. Default is false .
    operationType?: NewBodyOperationType; // Optional Specifies how the newly created body will be merged with existing bodies.
    defaultScope?: boolean; // Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope
    booleanScope: Query; // Required if defaultScope is false The specified bodies to merge with.
    skipInstances?: boolean; // Optional Whether to exclude certain instances of the pattern.
    skippedInstances: array; // Required if skipInstances is true Which instances of the pattern to skip. Each is denoted by a single index, which may be negative if isCentered is true . EXAMPLE [{ index: -3 }...
  },
): void
```

#### 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `patternType` | `PatternType` | 可选 | Optional Specifies a PART , FEATURE , or FACE pattern. Default is PART . |
| `entities` | `Query` | 条件：patternType is PART The parts to pattern | Required if patternType is PART The parts to pattern. EXAMPLE qCreatedBy(id + "extrude1", EntityType.BODY) |
| `faces` | `Query` | 条件：patternType is FACE The faces to pattern | Required if patternType is FACE The faces to pattern. |
| `instanceFunction` | `FeatureList` | 条件：patternType is FEATURE The FeatureList of the features to pattern | Required if patternType is FEATURE The FeatureList of the features to pattern. |
| `axis` | `Query` | 必填 | The axis of the pattern. |
| `angle` | `ValueWithUnits` | 必填 | The angle between each pattern instance, or the total angle spanned by the pattern if equalSpace is true . EXAMPLE 360 * degree |
| `instanceCount` | `number` | 必填 | The resulting number of pattern entities, unless isCentered is true . EXAMPLE 4 to have 4 resulting pattern entities (including the seed). |
| `oppositeDirection` | `boolean` | 可选 | Optional EXAMPLE true to switch the direction of the pattern around the axis. |
| `equalSpace` | `boolean` | 可选 | Optional EXAMPLE true for the entire pattern to lie within angle EXAMPLE false for there to be angle between each pattern instance (default) |
| `isCentered` | `boolean` | 可选 | Optional Whether to center the pattern on the seed. When set to true , instanceCount - 1 pattern entities are created in each direction around the axis. Default is false . |
| `operationType` | `NewBodyOperationType` | 可选 | Optional Specifies how the newly created body will be merged with existing bodies. |
| `defaultScope` | `boolean` | 可选 | Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope |
| `booleanScope` | `Query` | 条件：defaultScope is false The specified bodies to merge with | Required if defaultScope is false The specified bodies to merge with. |
| `skipInstances` | `boolean` | 可选 | Optional Whether to exclude certain instances of the pattern. |
| `skippedInstances` | `array` | 条件：skipInstances is true Which instances of the pattern to skip | Required if skipInstances is true Which instances of the pattern to skip. Each is denoted by a single index, which may be negative if isCentered is true . EXAMPLE [{ index: -3 }, { index: 2 }, { index: 5 }] |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#circularPattern-Context-Id-map

### `curvePattern`  
Performs a body, face, or feature curve pattern. Internally, performs an applyPattern , which in turn performs an opPattern or, for a feature pattern, calls the feature function.

```ts
curvePattern(
  context: Context,
  id: Id,
  definition: {
    patternType?: PatternType; // Optional Specifies a PART , FEATURE , or FACE pattern. Default is PART .
    entities: Query; // Required if patternType is PART The parts to pattern. EXAMPLE qCreatedBy(id + "extrude1", EntityType.BODY)
    faces: Query; // Required if patternType is FACE The faces to pattern.
    instanceFunction: FeatureList; // Required if patternType is FEATURE The FeatureList of the features to pattern.
    edges: Query; // A Query for a set of edges to pattern along. The edges must form a continuous path.
    spacingType: CurvePatternSpacingType; // Specifies the type of spacing between pattern entities. Default is EQUAL .
    distance: ValueWithUnits; // Required if spacingType is DISTANCE The distance between each pattern entity. EXAMPLE 1.0 * inch to space the pattern entities 1 inch apart.
    instanceCount: number; // The resulting number of pattern entities. EXAMPLE 2 to have 2 resulting pattern entities (including the seed).
    keepOrientation?: boolean; // Optional EXAMPLE true for the pattern entities to keep the orientation of the seed EXAMPLE false for the pattern entities to reorient along the path (default)
    operationType?: NewBodyOperationType; // Optional Specifies how the newly created body will be merged with existing bodies.
    defaultScope?: boolean; // Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope
    booleanScope: Query; // Required if defaultScope is false The specified bodies to merge with.
    skipInstances?: boolean; // Optional Whether to exclude certain instances of the pattern.
    skippedInstances: array; // Required if skipInstances is true Which instances of the pattern to skip. Each is denoted by a single positive index. EXAMPLE [{ index: 2 }, { index: 5 }]
  },
): void
```

#### 参数说明（`definition` 字段）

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

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#curvePattern-Context-Id-map

### `linearPattern`  
Performs a body, face, or feature linear pattern. Internally, performs an applyPattern , which in turn performs an opPattern or, for a feature pattern, calls the feature function.

```ts
linearPattern(
  context: Context,
  id: Id,
  definition: {
    patternType?: PatternType; // Optional Specifies a PART , FEATURE , or FACE pattern. Default is PART .
    entities: Query; // Required if patternType is PART The parts to pattern. EXAMPLE qCreatedBy(id + "extrude1", EntityType.BODY)
    faces: Query; // Required if patternType is FACE The faces to pattern.
    instanceFunction: FeatureList; // Required if patternType is FEATURE The FeatureList of the features to pattern.
    directionOne: Query; // The direction of the pattern. EXAMPLE qCreatedBy(newId() + "Right", EntityType.FACE)
    distance: ValueWithUnits; // The distance between each pattern entity. EXAMPLE 1.0 * inch to space the pattern entities 1 inch apart.
    instanceCount: number; // The resulting number of pattern entities, unless isCentered is true . EXAMPLE 2 to have 2 resulting pattern entities (including the seed).
    oppositeDirection?: boolean; // Optional EXAMPLE true to switch the direction of the pattern along directionOne .
    isCentered?: boolean; // Optional Whether to center the pattern on the seed. When set to true , instanceCount - 1 pattern entities are created along each direction of directionOne . Default is false .
    hasSecondDir?: boolean; // Optional EXAMPLE true if the pattern should extend in two directions rather than one, creating a grid of pattern entities.
    directionTwo: Query; // Required if hasSecondDir is true The second direction of the pattern.
    distanceTwo: ValueWithUnits; // Required if hasSecondDir is true The distance between each pattern entity in the second direction.
    instanceCountTwo: number; // Required if hasSecondDir is true The resulting number of pattern entities in the second direction, unless isCentered is true .
    oppositeDirectionTwo?: boolean; // Optional EXAMPLE true to switch the direction of the pattern along directionTwo .
    isCenteredTwo?: boolean; // Optional Whether to center the second direction of the pattern on the seed. When set to true , instanceCount - 1 pattern entities are created along each direction of directionTw...
    operationType?: NewBodyOperationType; // Optional Specifies how the newly created body will be merged with existing bodies.
    defaultScope?: boolean; // Optional EXAMPLE true to merge with all other bodies EXAMPLE false to merge with booleanScope
    booleanScope: Query; // Required if defaultScope is false The specified bodies to merge with.
    skipInstances?: boolean; // Optional Whether to exclude certain instances of the pattern.
    skippedInstances: array; // Required if skipInstances is true Which instances of the pattern to skip. Each is denoted by one index for each direction, either of which may be negative if isCentered or isCen...
  },
): void
```

#### 参数说明（`definition` 字段）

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

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#linearPattern-Context-Id-map

### `mirror`  
Feature creating a single copy of some features, bodies, or faces, mirrored about a given entity. Internally, performs an applyPattern , which in turn performs an opPattern or, for a feature mirror, calls the feature function.

```ts
mirror(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=mirror` 样本 **123** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **10** 个参数（括号内为出现样本数）：

`asVersion`(123) · `entities`(123) · `mirrorPlane`(123) · `booleanScope`(121) · `defaultScope`(121) · `faces`(121) · `operationType`(121) · `instanceFunction`(120) · `patternType`(120) · `fullFeaturePattern`(102)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `operationType` | `NewBodyOperationType` | ADD / NEW / REMOVE |
| `patternType` | `MirrorType` | FACE / FEATURE / PART |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mirror-Context-Id-map

### `splitPart`  
Feature performing an opSplitPart .

```ts
splitPart(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=splitPart` 样本 **25** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **14** 个参数（括号内为出现样本数）：

`asVersion`(25) · `directionQuery`(25) · `faceTargets`(25) · `faceTools`(25) · `keepBothSides`(25) · `keepFront`(25) · `keepTools`(25) · `keepToolSurfaces`(25) · `projectionType`(25) · `splitType`(25) · `targets`(25) · `tool`(25) · `useSketchPlaneDirection`(25) · `useTrimmed`(25)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `projectionType` | `ProjectionType` | DIRECTION |
| `splitType` | `SplitType` | FACE / PART |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#splitPart-Context-Id-map

## 直接编辑（2）

### `mutualTrim`  
Trim two adjacent sets of contiguous surfaces by extending intersections to complete the trim.

```ts
mutualTrim(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `mutualTrim` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#mutualTrim-Context-Id-map

### `offsetSurface`  
Feature performing an opExtractSurface . Allows creation of an offset surface from faces, surfaces, or sketch regions. Offset may be zero. Offset direction may be flipped using the oppositeDirection flag.

```ts
offsetSurface(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=offsetSurface` 样本 **9** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **4** 个参数（括号内为出现样本数）：

`asVersion`(9) · `offset`(9) · `oppositeDirection`(9) · `surfacesAndFaces`(9)


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#offsetSurface-Context-Id-map

## 曲线/曲面（8）

### `bridgingCurve`  
Creates a curve between two points, optionally with matching of tangency or curvature to other curves at that point

```ts
bridgingCurve(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=bridgingCurve` 样本 **34** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **28** 个参数（括号内为出现样本数）：

`asVersion`(34) · `bias`(34) · `editControlPoints`(34) · `editEdgePositions`(34) · `editTangencyAngles`(34) · `endAngle`(34) · `endEdgeParameter`(34) · `flip1`(34) · `flip2`(34) · `magnitude`(34) · `match1`(34) · `match2`(34) · `method`(34) · `preselectedEntities`(34) · `side1`(34) · `side1CurvatureOffset`(34) · `side1G3Offset`(34) · `side1HasFace`(34) · `side1HasVertex`(34) · `side1Magnitude`(34) · `side2`(34) · `side2CurvatureOffset`(34) · `side2G3Offset`(34) · `side2HasFace`(34) · `side2HasVertex`(34) · `side2Magnitude`(34) · `startAngle`(34) · `startEdgeParameter`(34)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `match1` | `BridgingCurveMatchType` | TANGENCY |
| `match2` | `BridgingCurveMatchType` | CURVATURE |
| `method` | `BridgingCurveMethod` | CONTROL_POINTS |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#bridgingCurve-Context-Id-map

### `compositeCurve`  
Creates one or more Curves that are a combination of edges from various sources, be they parts, surfaces, sketches or other Curves.

```ts
compositeCurve(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `compositeCurve` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#compositeCurve-Context-Id-map

### `editCurve`  
A curve editing feature.

```ts
editCurve(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `editCurve` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#editCurve-Context-Id-map

### `intersectionCurve`  
Creates curves where two faces intersect.

```ts
intersectionCurve(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `intersectionCurve` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#intersectionCurve-Context-Id-map

### `offsetCurveOnFace`  
Feature performing an offset curve.

```ts
offsetCurveOnFace(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `offsetCurveOnFace` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#offsetCurveOnFace-Context-Id-map

### `projectCurves`  
Feature creating projected curves.

```ts
projectCurves(
  context: Context,
  id: Id,
  definition: {
    curveProjectionType?: CurveProjectionType; // Optional The method used for generating intersection curves. Default is TWO_SKETCHES .
    sketchEdges1: Query; // Required if curveProjectionType is TWO_SKETCHES Edges from a single sketch that will be extruded to perform an intersection.
    sketchEdges2: Query; // Required if curveProjectionType is TWO_SKETCHES Edges from a single sketch that will be extruded to perform an intersection.
    dropTools: Query; // Required if curveProjectionType is CURVE_TO_FACE Edges that will be projected onto targets .
    projectionType: ProjectionType; // Required if curveProjectionType is CURVE_TO_FACE Specifies whether to project along a direction or the face normal of targets .
    directionQuery: Query; // Required if projectionType is DIRECTION Specifies the direction of projection.
    oppositeDirection: boolean; // Required if projectionType is DIRECTION If true, negates the direction supplied by directionQuery .
    targets: Query; // Required if curveProjectionType is CURVE_TO_FACE Faces, sheet bodies, or solid bodies to project onto.
  },
): void
```

#### 参数说明（`definition` 字段）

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

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#projectCurves-Context-Id-map

### `routingCurve`  
Creates a routing curve feature.

```ts
routingCurve(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `routingCurve` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#routingCurve-Context-Id-map

### `trimCurve`  
Extend or trim a curve. This is a thin wrapper around opMoveCurveBoundary .

```ts
trimCurve(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=trimCurve` 样本 **2** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **10** 个参数（括号内为出现样本数）：

`asVersion`(2) · `endCondition`(2) · `extendTo`(2) · `extensionDistance`(2) · `extensionShape`(2) · `flipHeuristics`(2) · `helpPoint`(2) · `moveBoundaryType`(2) · `trimTo`(2) · `wires`(2)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `endCondition` | `CurveExtensionEndCondition` | BLIND |
| `extensionShape` | `CurveExtensionShape` | CURVATURE |
| `moveBoundaryType` | `MoveCurveBoundaryType` | TRIM |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#trimCurve-Context-Id-map

## 引用/元数据（6）

### `assignVariable`  
Feature performing a setVariable allowing a user to assign a FeatureScript value to a context variable. This variable may be retrieved within a feature by calling getVariable , or in a Part Studio using # syntax (e.g. #foo ) inside any parameter which allows an expression (including the value parameter of another variable!)

```ts
assignVariable(
  context: Context,
  id: Id,
  definition: {
    mode: VariableMode; // Whether the variable is measured, assigned or from import.
    name: string; // Must be an identifier.
    description: string; // Description of the variable. Maximum length of 256 characters.
    variableType: VariableType; // The type of variable. If it is not ANY, the value is restricted to be a length, angle, or number and is passed through the lengthValue , angleValue , or numberValue field, respe...
    lengthValue: ValueWithUnits; // Used if variableType is LENGTH .
    angleValue: ValueWithUnits; // Used if variableType is ANGLE .
    numberValue: number; // Used if variableType is NUMBER .
    anyValue: unknown; // Used if variableType is ANY . Can be any immutable FeatureScript value, including a length, an array, or a function.
    measurementMode: VariableMeasurementMode; // Whether to measure distance, length, or diameter.
    entityCouple: Query; // Query for distance mode, containing two entities to measure the distance between.
    minmax: VariableMinMaxSelection; // Whether to measure the minimum or maximum distance.
    axis: AxisWithCustom; // Axis to measure distance along.
    extendEntities: boolean; // Extend selected planes and lines out to infinity. Incompatible with maximum.
    measureFromAxis: boolean; // Measure from the axis of geometry with an axis, rather than from the edge. Incompatible with maximum.
    componentSelector: AxisWithCustom; // Select an axis to measure along.
    customDirection: Query; // If componentSelector is CUSTOM, a query containing geometry with a directon to measure along.
    lengthEntities: Query; // Query for length mode, containing entities to measure the length of.
    radius: boolean; // Whether to measure the radius rather than the diameter.
    diameterEntity: Query; // Query for diameter mode, containing an entity to measure the diameter of.
  },
): void
```

#### 参数说明（`definition` 字段）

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

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#assignVariable-Context-Id-map

### `decal`  
Feature to place and position decal attributes on a surface.

```ts
decal(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=decal` 样本 **7** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **15** 个参数（括号内为出现样本数）：

`angle`(7) · `angleOppositeDirection`(7) · `aspectRatioConstraint`(7) · `asVersion`(7) · `face`(7) · `height`(7) · `horizontalReference`(7) · `image`(7) · `imageOriginIndex`(7) · `maintainAspectRatio`(7) · `originConnector`(7) · `realign`(7) · `uShift`(7) · `vShift`(7) · `width`(7)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `aspectRatioConstraint` | `ImageAspectRatioConstraint` | HEIGHT_DRIVING / WIDTH_DRIVING |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#decal-Context-Id-map

### `helix`  
Feature performing an opHelix .

```ts
helix(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=helix` 样本 **2** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **26** 个参数（括号内为出现样本数）：

`actualPitch`(2) · `actualRevolutions`(2) · `asVersion`(2) · `axis`(2) · `axisType`(2) · `edge`(2) · `endPoint`(2) · `endRadius`(2) · `endRadToggle`(2) · `endType`(2) · `entities`(2) · `handedness`(2) · `height`(2) · `helicalPitch`(2) · `initEntities`(2) · `oppositeDirection`(2) · `oppositeOrigin`(2) · `pathType`(2) · `revolutions`(2) · `roundUpPitch`(2) · `roundUpTurns`(2) · `showStartEndProfiles`(2) · `startAngle`(2) · `startPoint`(2) · `startRadius`(2) · `startType`(2)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `axisType` | `AxisType` | AXIS |
| `endType` | `EndType` | HEIGHT |
| `handedness` | `Direction` | CCW |
| `pathType` | `PathType` | TURNS |
| `startType` | `StartType` | START_ANGLE |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#helix-Context-Id-map

### `importDerived`  
Feature using PartStudioData for including parts in one Part Studio that were designed in another.

```ts
importDerived(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=importDerived` 样本 **29** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **13** 个参数（括号内为出现样本数）：

`asVersion`(29) · `buildFunction`(29) · `newUI`(29) · `parts`(29) · `includeMateConnectors`(6) · `location`(6) · `mateConnectorId`(6) · `mateConnectorIndex`(6) · `mateConnectorIndexInFeature`(6) · `partStudio`(6) · `placement`(6) · `includeProperties`(2) · `preserveActiveSheetMetal`(2)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `placement` | `DerivedPlacementType` | AT_ORIGIN |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#importDerived-Context-Id-map

### `queryVariable`  
Feature to create a query variable via calling setQueryVariable . This variable may be used in featurescript via call getQueryVariable or in the UI by clicking the "Variable selection" dropdown in the feature dialog or by selecting the query variable feature in the feature list.

```ts
queryVariable(
  context: Context,
  id: Id,
  definition: {
    name: string; // The name of the feature. Must not belong to a non-query variable feature. If a query variable feature with this name exists, it will be overwritten after this feature.
    description: string; // Description of the variable. Maximum length of 256 characters.
    selectionType: SelectionType; // The type of selection the initial query will hold.
    seedType: SeedType; // If the selection type allows edges or faces, selects the seed type.
    selectionQuery: Query; // If selectionType is SELECTION, query that will be contained in the variable.
    createdByFeatures: FeatureList; // If selectionType is CREATED_BY, features whose created entities will be contained in the variable.
    seedBodies: Query; // If selectionType is OWNED_BY or EDGE_CONVEXITY, bodies owning the entities that will be contained in the variable.
    seedFaces: Query; // If selectionType is PROTRUSION or POCKET or HOLE or FILLETS or BOUNDED_FACES, or TANGENT_CONNECTED or MATCHING and seedType is FACE, faces from which the selection is created.
    seedEdgesOrFaces: Query; // If selectionType is LOOP_CHAIN_CONNECTED, faces or edges from which the loops are computed.
    seedEdgesOrFaces: Query; // If selectionType is PARALLEL, or TANGENT_CONNECTED or MATCHING and seedType is EDGE, edges from which the selection is created.
    entityType: EntityType; // If selectionType is CREATED_BY or OWNED_BY, the entity type to include in the variable.
    filletCompareType: FilletCompare; // If selectionType is FILLETS, the type of fillets to include in the variable.
    boundedFacesBounds: Query; // If selectionType is BOUNDED_FACES, the faces or edges bounding the selection.
    edgeConvexityType: EdgeConvexityType; // If selectionType is EDGE_CONVEXITY, the convexity type of edges to include in the variable.
    seedQuery: Query; // If selectionType is ADJACENT, one or more entities whose adjacent neighbors are queried
    adjacencyType: AdjacencyType; // If selectionType is ADJACENT, EXAMPLE AdjacencyType.VERTEX will cause the variable to contain entities that share at least a vertex with seedQuery entities EXAMPLE AdjacencyType...
    edgeAdjacentEntityType: EdgeAdjacentEntityType; // If selectionType is ADJACENT and adjacencyType is AdjacencyType.EDGE, a filter on resulting entities
    vertexAdjacentEntityType: VertexAdjacentEntityType; // If selectionType is ADJACENT and adjacencyType is AdjacencyType.VERTEX, a filter on resulting entities
    addAdditionalQueries: boolean; // Whether to include addition queries in the variable.
    additionalQueries: array; // An array of additional queries to include. Each item's content is analogous to what is contained in the original query. It also contains a booleanOperation field determining how...
    evaluateOnUse: boolean; // Whether to evaluate the variable when it is created or when it is used.
    showSelection: boolean; // Whether to highlight the entities contained in the created variable.
  },
): void
```

#### 参数说明（`definition` 字段）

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

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#queryVariable-Context-Id-map

### `tag`  
Tag an entity with metadata. The metadata will be used for formed and frame features, imported to PCB Studio, or used to identify a part as standard content.

```ts
tag(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `tag` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tag-Context-Id-map

## 钣金（14）

### `sheetMetalBend`  
Bend a sheet metal model along a reference line, with additional bend control options.

```ts
sheetMetalBend(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sheetMetalBend` 样本 **6** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **16** 个参数（括号内为出现样本数）：

`angleControlType`(6) · `angleFromDirection`(6) · `asVersion`(6) · `bendAlignment`(6) · `bendAngle`(6) · `bendRadius`(6) · `bendReference`(6) · `directionEntity`(6) · `face`(6) · `holdOtherSide`(6) · `kFactor`(6) · `oppositeAngle`(6) · `oppositeAngleFromDirection`(6) · `parallelEntity`(6) · `useDefaultKFactor`(6) · `useDefaultRadius`(6)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `angleControlType` | `BendAngleControlType` | ALIGN_GEOMETRY / BEND_ANGLE |
| `bendAlignment` | `BendAlignment` | BEND_LINE / BENT_INSIDE / BENT_OUTSIDE / HELD_EDGE |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalBend-Context-Id-map

### `sheetMetalBendRelief`  
Bend relief feature is used to override default bend relief of sheet metal model at individual bend end.

```ts
sheetMetalBendRelief(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `sheetMetalBendRelief` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalBendRelief-Context-Id-map

### `sheetMetalCorner`  
Corner feature is used to override default sheet metal model corner relief style or dimensions for an individual corner

```ts
sheetMetalCorner(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `sheetMetalCorner` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalCorner-Context-Id-map

### `sheetMetalCornerBreak`  
Sheet metal specific feature combining functionality of edge fillet and chamfer. It calls SMEdgeBlendImpl to apply fillets or chamfers in flat and then change the definition surface accordingly As a result of this change rips corner/bend reliefs are also "baked" into the definition surface and flexibility of sheet metal model is lost. For this reason we recommend that this feature is used after sheet metal flanges, joints and reliefs are finalized.

```ts
sheetMetalCornerBreak(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sheetMetalCornerBreak` 样本 **9** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **22** 个参数（括号内为出现样本数）：

`allowEdgeOverflow`(9) · `angle`(9) · `asVersion`(9) · `blendControlType`(9) · `blendType`(9) · `chamferMethod`(9) · `chamferType`(9) · `crossSection`(9) · `directionOverrides`(9) · `entities`(9) · `filletWidth`(9) · `flipAsymmetric`(9) · `isAsymmetric`(9) · `keepEdges`(9) · `magnitude`(9) · `oppositeDirection`(9) · `otherRadius`(9) · `radius`(9) · `rho`(9) · `width`(9) · `width1`(9) · `width2`(9)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `blendControlType` | `BlendControlType` | RADIUS |
| `blendType` | `EdgeBlendType` | CHAMFER / FILLET |
| `chamferMethod` | `ChamferMethod` | FACE_OFFSET |
| `chamferType` | `ChamferType` | EQUAL_OFFSETS |
| `crossSection` | `FilletCrossSection` | CIRCULAR |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalCornerBreak-Context-Id-map

### `sheetMetalEnd`  
Deactivate the sheet metal model of selected parts. Continued modeling on deactivated sheet metal parts will not be represented in the flat pattern or the table.

```ts
sheetMetalEnd(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sheetMetalEnd` 样本 **17** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **2** 个参数（括号内为出现样本数）：

`asVersion`(17) · `sheetMetalParts`(17)


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalEnd-Context-Id-map

### `sheetMetalFlange`  
Create sheet metal flanges on selected edges of sheet metal parts. Length of flange may be defined by distance (as measured from the virtual sharp along outer edge of wall) or limiting entity. Bend angle may be flipped using the oppositeDirection flag. When auto-miter is not selected, flange sides are rotated by miter angle.

```ts
sheetMetalFlange(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sheetMetalFlange` 样本 **61** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **34** 个参数（括号内为出现样本数）：

`angleControlType`(61) · `angleFromDirection`(61) · `angleFromDirectionOppositeAngle`(61) · `asVersion`(61) · `autoMiter`(61) · `bendAngle`(61) · `bendRadius`(61) · `directionEntity`(61) · `distance`(61) · `edges`(61) · `flangeAlignment`(61) · `limitEntity`(61) · `limitType`(61) · `miterAngle`(61) · `offset`(61) · `oppositeDirection`(61) · `oppositeOffsetDirection`(61) · `parallelEntity`(61) · `useDefaultRadius`(61) · `chainType`(58) · `firstBoundingEntity`(58) · `firstBoundingEntityOffset`(58) · `firstBoundingEntityOppositeOffsetDirection`(58) · `firstBoundOffset`(58) · `firstBoundType`(58) · `flipFlangeBounds`(58) · `hasSecondBound`(58) · `holdAdjacentEdges`(58) · `isPartialFlange`(58) · `secondBoundingEntity`(58) · `secondBoundingEntityOffset`(58) · `secondBoundingEntityOppositeOffsetDirection`(58) · `secondBoundOffset`(58) · `secondBoundType`(58)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `angleControlType` | `SMFlangeAngleControlType` | BEND_ANGLE |
| `flangeAlignment` | `SMFlangeAlignment` | BEND / INNER / OUTER |
| `limitType` | `SMFlangeBoundingType` | BLIND / UP_TO_ENTITY |
| `chainType` | `SMPartialFlangeChainType` | PER_CHAIN / PER_EDGE |
| `firstBoundType` | `SMFlangeBoundingType` | BLIND / UP_TO_ENTITY_OFFSET |
| `secondBoundType` | `SMFlangeBoundingType` | BLIND |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalFlange-Context-Id-map

### `sheetMetalFormed`  
Creates forms of specified dimensions and style, based either on standard forms, or by user-defined forms. Each form's position and orientation are specified using sketch points or mate connectors. For sketch points sketch coordinate system specifies orientation.

```ts
sheetMetalFormed(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `sheetMetalFormed` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalFormed-Context-Id-map

### `sheetMetalJog`  
Offset a sheet metal model at a reference line with two bends in opposite directions with additional jog controls.

```ts
sheetMetalJog(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `sheetMetalJog` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalJog-Context-Id-map

### `sheetMetalJoint`  
sheetMetalJoint feature modifies sheet metal joint by changing its attribute.

```ts
sheetMetalJoint(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `sheetMetalJoint` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalJoint-Context-Id-map

### `sheetMetalLoft`  
Create or add to existing sheet metal parts by selecting two profiles to loft. Adjust chordal tolerance to change loft resolution. Rips are automatically added to closed profiles. Operations on sheet metal models are automatically represented as a flat pattern, and joints and bends are listed in a table.

```ts
sheetMetalLoft(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `sheetMetalLoft` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalLoft-Context-Id-map

### `sheetMetalMakeJoint`  
Produces a sheet metal joint of type RIP or BEND by extending or trimming walls of selected edges. Rip is created as an edge joint by default.

```ts
sheetMetalMakeJoint(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sheetMetalMakeJoint` 样本 **2** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **6** 个参数（括号内为出现样本数）：

`asVersion`(2) · `entities`(2) · `joint`(2) · `jointType`(2) · `radius`(2) · `useDefaultRadius`(2)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `joint` | `MakeJointType` | RIP |
| `jointType` | `SMJointStyle` | BUTT2 |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalMakeJoint-Context-Id-map

### `sheetMetalStart`  
Create and activate a sheet metal model by converting existing parts, extruding sketch curves or thickening. All operations on an active sheet metal model will automatically be represented in the flat pattern and the table. Sheet metal models may consist of multiple parts. Multiple sheet metal models can be active.

```ts
sheetMetalStart(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sheetMetalStart` 样本 **79** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **48** 个参数（括号内为出现样本数）：

`asVersion`(79) · `bendArcs`(79) · `bends`(79) · `bendsIncluded`(79) · `clearance`(79) · `defaultBendReliefDepthScale`(79) · `defaultBendReliefScale`(79) · `defaultBendReliefStyle`(79) · `defaultCornerReliefScale`(79) · `defaultCornerStyle`(79) · `defaultRoundReliefDiameter`(79) · `defaultSquareReliefWidth`(79) · `depth`(79) · `endBound`(79) · `endBoundEntityBody`(79) · `endBoundEntityFace`(79) · `endBoundEntityVertex`(79) · `facesToExclude`(79) · `hasOffset`(79) · `hasSecondDirection`(79) · `hasSecondDirectionOffset`(79) · `initEntities`(79) · `keepInputParts`(79) · `kFactor`(79) · `kFactorRolled`(79) · `minimalClearance`(79) · `offsetDistance`(79) · `offsetOppositeDirection`(79) · `oppositeDirection`(79) · `oppositeExtrudeDirection`(79) · `partToConvert`(79) · `process`(79) · `radius`(79) · `regions`(79) · `secondDirectionBound`(79) · `secondDirectionBoundEntityBody`(79) · `secondDirectionBoundEntityFace`(79) · `secondDirectionBoundEntityVertex`(79) · `secondDirectionDepth`(79) · `secondDirectionOffsetDistance`(79) · `secondDirectionOffsetOppositeDirection`(79) · `secondDirectionOppositeExtrudeDirection`(79) · `sketchCurves`(79) · `tangentPropagation`(79) · `thickness`(79) · `flipDirectionUp`(77) · `symmetric`(77) · `bendCalculationType`(69)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `defaultBendReliefStyle` | `SMBendStrategyType` | OBROUND / RECTANGLE / TEAR |
| `defaultCornerStyle` | `SMCornerStrategyType` | CLOSED / ROUND / SIMPLE / SIZED_RECTANGLE |
| `endBound` | `SMExtrudeBoundingType` | BLIND / UP_TO_SURFACE / UP_TO_VERTEX |
| `process` | `SMProcessType` | CONVERT / EXTRUDE / THICKEN |
| `secondDirectionBound` | `SMExtrudeBoundingType` | BLIND / UP_TO_SURFACE / UP_TO_VERTEX |
| `bendCalculationType` | `SMBendCalculationType` | K_FACTOR |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalStart-Context-Id-map

### `sheetMetalTab`  
Feature adding tabs to parallel sheet metal faces.

```ts
sheetMetalTab(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=sheetMetalTab` 样本 **2** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **5** 个参数（括号内为出现样本数）：

`asVersion`(2) · `booleanOffset`(2) · `booleanSubtractScope`(2) · `booleanUnionScope`(2) · `tabFaces`(2)


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalTab-Context-Id-map

### `sheetMetalUnfold`  
Warning: This feature can not be used as a part of sheet metal workflow - sheet metal features following it will not work correctly. sheetMetalUnfold feature modifies selected sheet metal bends and rolled walls by flattening them in the 3d view as well.

```ts
sheetMetalUnfold(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `sheetMetalUnfold` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#sheetMetalUnfold-Context-Id-map

## 框架（5）

### `cutlist`  
Create a cut list from a set of frame selections.

```ts
cutlist(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=cutlist` 样本 **12** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **4** 个参数（括号内为出现样本数）：

`asVersion`(12) · `columnOverrides`(12) · `frames`(12) · `selectAllFrames`(12)


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#cutlist-Context-Id-map

### `endcap`  
Construct a endcap.

```ts
endcap(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=endcap` 样本 **4** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **12** 个参数（括号内为出现样本数）：

`asVersion`(4) · `cornerDistance`(4) · `cornerRadius`(4) · `cornersType`(4) · `faces`(4) · `internalOffsetDistance`(4) · `internalShiftDistance`(4) · `offsetDirection`(4) · `offsetDistance`(4) · `profileType`(4) · `thickness`(4) · `thicknessDirection`(4)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `cornersType` | `CornerType` | CHAMFER / NONE |
| `profileType` | `ProfileType` | MATCH_PROFILE / RECTANGLE |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#endcap-Context-Id-map

### `frame`  
Create frames from a profile and set of path selections.

```ts
frame(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=frame` 样本 **29** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **16** 个参数（括号内为出现样本数）：

`angle`(29) · `angleReference`(29) · `asVersion`(29) · `cornerOverrides`(29) · `defaultButtFlip`(29) · `defaultCornerType`(29) · `index`(29) · `mergeTangentSegments`(29) · `mirrorProfile`(29) · `profileSketch`(29) · `selections`(29) · `trim`(29) · `trimBodies`(29) · `trimPlanes`(29) · `lockProfile`(14) · `profileLockFaces`(14)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `defaultCornerType` | `FrameCornerType` | BUTT / MITER |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#frame-Context-Id-map

### `frameTrim`  
Trim frames against faces, or perform an ordered trim of frame groups.

```ts
frameTrim(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

#### REST 参数证据（对拍语料）

> `featureType=frameTrim` 样本 **3** 个，来源 `docs/reference/onshape/feature-rest-definitions.json`。REST 序列化参数含版本/兼容字段，**不等同** FsDoc `definition` 或 UI 字段。

共 **7** 个参数（括号内为出现样本数）：

`asVersion`(3) · `flipTrim`(3) · `frameGroups`(3) · `targets`(3) · `tool`(3) · `trimType`(3) · `useToolExtents`(3)

| 枚举参数 | 枚举类型 | 观测值 |
|---|---|---|
| `trimType` | `FrameTrimType` | FACE |


#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#frameTrim-Context-Id-map

### `gusset`  
Create gussets based on the selected edges.

```ts
gusset(
  context: Context,
  id: Id,
  definition: {
  },
): void
```

#### 参数说明（`definition` 字段）

无字段（FsDoc 未展开）。

> REST 对拍语料中无 `gusset` 样本；字段证据仍缺。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#gusset-Context-Id-map

---

> 生成命令：`node _local-dev/onshape-spec/build-fsdoc-layer-doc.cjs feature`。
> REST 证据由 `node _local-dev/onshape-spec/build-feature-rest-definitions.cjs` 从对拍仓生成；修改任一数据源后重新生成本文件，不要手工编辑。
# Onshape op 层接口规范（低层几何原语）

| 项目 | 内容 |
|---|---|
| 版本 | v0.6（字段对齐见主规范附录 I.5；大纲编号 A.1.1 起） |
| 日期 | 2026-12-02 |
| 范围 | **55 个 `op*` 函数**（不含 feature 级、`sk*`、helper） |
| 数据源 | `docs/reference/onshape/functions.json`（FsDoc library.html） |
| 字段对齐 | 见 `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` 附录 I.5（本文件提供签名与参数表） |
| 定位 | Onshape **几何原语层**的接口参考；不是 UI feature，也不是 LubanCAD 后端 API |

## 0. 读法

- **op 层**：直接操作几何上下文，生成/修改 BRep 实体、曲面、曲线；不负责 UI、特征树、参数面板。
- **feature 层**：`extrude`、`fillet`、`mirror`、`sheetMetalBend` 等 UI 特征，调用一个或多个 op。
- **本文件只写 op 层**；feature 层见 `FSDOC-FUNCTION-INDEX.md`，我们的运行时见 `GEOMETRY-QUERY-TOOLS.md` 与 `LubanFeatureRpcInterface`。

函数签名用 TypeScript 风格：`definition` 的字段、返回类型都写在函数签名里；`?` = 可选，注释里标 `Required if ...` = 条件必填。

## 1. 分组统计

| 组 | 数量 |
|---|---:|
| A. 实体/特征 | 19 |
| B. 直接编辑/引用/组合 | 15 |
| C. 曲面/曲线 | 14 |
| D. 拓扑/分割 | 7 |
| **合计** | **55** |

## 2. 与 feature / 运行时 FeatureOp 的关系

```text
feature 级（extrude / fillet / mirror）
  └─ 调用一个或多个 op*
       └─ 我们的 FeatureOp / FeatureEngine 按 op 语义实现
```

已知参考映射（不是 1:1）：

| op | feature 级参考 |
|---|---|
| `opExtrude` | `extrude` |
| `opRevolve` | `revolve` |
| `opSweep` | `sweep` |
| `opLoft` | `loft` |
| `opThicken` | `thicken` |
| `opEnclose` | `enclose` |
| `opFillet` | `fillet` |
| `opFullRoundFillet` | `fillet（full round）` |
| `opModifyFillet` | `modifyFillet` |
| `opChamfer` | `chamfer` |
| `opShell` | `shell` |
| `opHole` | `hole` |
| `opBoolean` | `booleanBodies` |
| `opSplitPart` | `splitPart` |
| `opPlane` | `plane / opPlane（UI 平面）` |
| `opHelix` | `helix` |
| `opPattern` | `linearPattern / circularPattern / curvePattern` |
| `opTransform` | `UI Transform / opTransform` |
| `opDraft` | `draft（feature 级存在）` |
| `opFaceBlend` | `faceBlend（若 feature 级存在）` |

## A. 实体/特征（19）

### A.1 `opExtrude`  
Extrudes one or more edges or faces in a given direction with one or two end conditions. Faces get extruded into solid bodies and edges get extruded into sheet bodies.

```ts
opExtrude(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // Edges and faces to extrude.
    direction: Vector; // The 3d direction in which to extrude. EXAMPLE evOwnerSketchPlane(context, {"entity" : entities}).normal to extrude perpendicular to the owner sketch EXAMPLE evPlane(context, {"f...
    endBound: BoundingType; // The type of bound at the end of the extrusion. Cannot be SYMMETRIC or UP_TO_VERTEX . EXAMPLE BoundingType.BLIND
    endDepth: ValueWithUnits; // Required if endBound is BLIND . How far from the entities to extrude. EXAMPLE 1 * inch
    endBoundEntity: Query; // Required if endBound is UP_TO_SURFACE or UP_TO_BODY . The face or body that provides the bound.
    endTranslationalOffset?: ValueWithUnits; // Optional The translational offset between the extrude end cap and the end bound entity. The direction vector for this is the same as direction : negative values pull the end cap...
    startBound?: BoundingType; // Optional The type of start bound. Default is for the extrude to start at entities . Cannot be SYMMETRIC or UP_TO_VERTEX .
    isStartBoundOpposite: unknown; // Required if is UP_TO_SURFACE , UP_TO_BODY , or UP_TO_NEXT . Whether the startBound extends in the opposite direction from the profile as the endBound . Defaults to true if not s...
    startDepth: ValueWithUnits; // Required if startBound is BLIND . How far from the entities to start the extrude. The direction vector for this is the negative of direction : positive values make the extrusion...
    startBoundEntity: Query; // Required if startBound is UP_TO_SURFACE or UP_TO_BODY . The face or body that provides the bound.
    startTranslationalOffset?: ValueWithUnits; // Optional The translational offset between the extrude start cap and the start bound entity. The direction vector for this is the negative of direction : negative values pull the...
  },
): void
```

#### A.1.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Edges and faces to extrude. |
| `direction` | `Vector` | 必填 | The 3d direction in which to extrude. EXAMPLE evOwnerSketchPlane(context, {"entity" : entities}).normal to extrude perpendicular to the owner sketch EXAMPLE evPlane(context, {"face" : entities}).normal to extrude perpend |
| `endBound` | `BoundingType` | 必填 | The type of bound at the end of the extrusion. Cannot be SYMMETRIC or UP_TO_VERTEX . EXAMPLE BoundingType.BLIND |
| `endDepth` | `ValueWithUnits` | 条件：endBound is BLIND | Required if endBound is BLIND . How far from the entities to extrude. EXAMPLE 1 * inch |
| `endBoundEntity` | `Query` | 条件：endBound is UP_TO_SURFACE or UP_TO_BODY | Required if endBound is UP_TO_SURFACE or UP_TO_BODY . The face or body that provides the bound. |
| `endTranslationalOffset` | `ValueWithUnits` | 可选 | Optional The translational offset between the extrude end cap and the end bound entity. The direction vector for this is the same as direction : negative values pull the end cap away from the bound entity when endDepth i |
| `startBound` | `BoundingType` | 可选 | Optional The type of start bound. Default is for the extrude to start at entities . Cannot be SYMMETRIC or UP_TO_VERTEX . |
| `isStartBoundOpposite` | — | 条件：is UP_TO_SURFACE , UP_TO_BODY , or UP_TO_NEXT | Required if is UP_TO_SURFACE , UP_TO_BODY , or UP_TO_NEXT . Whether the startBound extends in the opposite direction from the profile as the endBound . Defaults to true if not supplied. |
| `startDepth` | `ValueWithUnits` | 条件：startBound is BLIND | Required if startBound is BLIND . How far from the entities to start the extrude. The direction vector for this is the negative of direction : positive values make the extrusion longer when endDepth is positive. |
| `startBoundEntity` | `Query` | 条件：startBound is UP_TO_SURFACE or UP_TO_BODY | Required if startBound is UP_TO_SURFACE or UP_TO_BODY . The face or body that provides the bound. |
| `startTranslationalOffset` | `ValueWithUnits` | 可选 | Optional The translational offset between the extrude start cap and the start bound entity. The direction vector for this is the negative of direction : negative values pull the end cap away from the bound entity when st |

#### A.1.2 返回值

无返回值（`void`）。

参考 feature：`extrude`

来源：https://cad.onshape.com/FsDoc/library.html#opExtrude-Context-Id-map

### A.2 `opRevolve`  
Revolves edges and faces about an axis to produce sheet and solid bodies. The edges and faces may abut, but not strictly intersect the axis.

```ts
opRevolve(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // The edges and faces to revolve.
    axis: Line; // The axis around which to revolve. EXAMPLE line(vector(0, 0, 0) * inch, vector(0, 0, 1))
    angleForward: ValueWithUnits; // The angle where the revolve ends relative to entities . Normalized to the range \[0, 2 PI). EXAMPLE 30 * degree
    angleBack?: ValueWithUnits; // Optional The angle where the revolve starts relative to entities . Normalized to the range \[0, 2 PI). If angleForward == angleBack , the revolve is a full (360-degree) revolve....
  },
): void
```

#### A.2.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | The edges and faces to revolve. |
| `axis` | `Line` | 必填 | The axis around which to revolve. EXAMPLE line(vector(0, 0, 0) * inch, vector(0, 0, 1)) |
| `angleForward` | `ValueWithUnits` | 必填 | The angle where the revolve ends relative to entities . Normalized to the range \[0, 2 PI). EXAMPLE 30 * degree |
| `angleBack` | `ValueWithUnits` | 可选 | Optional The angle where the revolve starts relative to entities . Normalized to the range \[0, 2 PI). If angleForward == angleBack , the revolve is a full (360-degree) revolve. Defaults to 0 . |

#### A.2.2 返回值

无返回值（`void`）。

参考 feature：`revolve`

来源：https://cad.onshape.com/FsDoc/library.html#opRevolve-Context-Id-map

### A.3 `opSweep`  
Sweep the given edges and faces along a path resulting in solid and/or sheet bodies.

```ts
opSweep(
  context: Context,
  id: Id,
  definition: {
    profiles: Query; // Edges and faces to sweep.
    path: Query; // Edges that comprise the path along which to sweep. The edges can be in any order but must form a connected path.
    keepProfileOrientation?: boolean; // Optional If true , the profile maintains its original orientation as it is swept. If false (default), the profile rotates to remain normal to the path.
    lockFaces?: Query; // Optional Keep profile aligned to the normals of these faces.
    lockDirection?: Query; // Optional Keep profile perpendicular to this direction.
    profileControl?: ProfileControlMode; // Optional Default is NONE EXAMPLE ProfileControlMode.KEEP_ORIENTATION the profile maintains its original orientation as it is swept. EXAMPLE ProfileControlMode.LOCK_DIRECTION the...
  },
): void
```

#### A.3.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `profiles` | `Query` | 必填 | Edges and faces to sweep. |
| `path` | `Query` | 必填 | Edges that comprise the path along which to sweep. The edges can be in any order but must form a connected path. |
| `keepProfileOrientation` | `boolean` | 可选 | Optional If true , the profile maintains its original orientation as it is swept. If false (default), the profile rotates to remain normal to the path. |
| `lockFaces` | `Query` | 可选 | Optional Keep profile aligned to the normals of these faces. |
| `lockDirection` | `Query` | 可选 | Optional Keep profile perpendicular to this direction. |
| `profileControl` | `ProfileControlMode` | 可选 | Optional Default is NONE EXAMPLE ProfileControlMode.KEEP_ORIENTATION the profile maintains its original orientation as it is swept. EXAMPLE ProfileControlMode.LOCK_DIRECTION the profile is perpendicular to given directio |

#### A.3.2 返回值

无返回值（`void`）。

参考 feature：`sweep`

来源：https://cad.onshape.com/FsDoc/library.html#opSweep-Context-Id-map

### A.4 `opLoft`  
Creates a surface or solid loft fitting an ordered set of profiles, optionally constrained by guide curves.

```ts
opLoft(
  context: Context,
  id: Id,
  definition: {
    profileSubqueries: array; // An ordered array of queries for the profiles. For a solid loft, these must be sheet bodies, faces, or vertices. For a surface loft, these could be wire bodies, sheet bodies, fac...
    guideSubqueries?: array; // Optional An array of queries for guide curves. Each guide curve should intersect each profile once.
    connections?: array; // Optional An array of maps to define multiple profile alignments. Each connection map should contain: (1) connectionEntities query describing an array of vertices or edges (one p...
    connectionsArcLengthParameterization?: boolean; // Optional Defaults to false for better performance. Controls interpretation of connectionEdgeParameters. If evDistance , evEdgeTangentLine etc. are called in conjunction with opL...
    makePeriodic?: boolean; // Optional Defaults to false. A closed guide creates a periodic loft regardless of this option.
    bodyType?: ToolBodyType; // Optional Specifies a SOLID or SURFACE loft. Default is SOLID .
    trimGuidesByProfiles?: boolean; // Optional If false (default) use full length of guides. If true restrict resulting surface by the first and last profile. Meaningful only for non-periodic surface loft.
    trimProfiles?: boolean; // Optional If false (default) use full length of profiles. If true restrict resulting surface by the first and last guide or connection. Meaningful only for surface loft with open...
    derivativeInfo?: array; // Optional An array of maps that contain shape constraints at start and end profiles. Each map entry is required to have a profileIndex that refers to the affected profile. Option...
    showIsocurves?: boolean; // Optional Show graphical representation of a subset of isoparameteric curves on each face of the created loft. Default false .
    curveCount?: number; // Optional When showIsocurves is true , the number of curves to draw in each direction of each face's grid. Default 10 .
    loftTopology?: LoftTopology; // Optional Specifies topology of lofted body. Default is MINIMAL .
    addSections?: boolean; // Optional true to add a path. Default is false .
    spine?: Query; // Optional Query to specify the edge for the path.
    sectionCount?: number; // Optional Number of sections to add. Required if addSections=true .
  },
): void
```

#### A.4.1 参数说明（`definition` 字段）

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

#### A.4.2 返回值

无返回值（`void`）。

参考 feature：`loft`

来源：https://cad.onshape.com/FsDoc/library.html#opLoft-Context-Id-map

### A.5 `opThicken`  
Thicken sheet bodies and faces into solid bodies.

```ts
opThicken(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // The sheet bodies and faces to thicken.
    thickness1: ValueWithUnits; // The distance by which to thicken in the direction along the normal.
    thickness2: ValueWithUnits; // The distance by which to thicken in the opposite direction.
    keepTools?: boolean; // Optional Default is true . If false the operation will attempt to delete the entities . The operation will not delete sheet bodies unless the sheet body or all faces of the shee...
  },
): void
```

#### A.5.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | The sheet bodies and faces to thicken. |
| `thickness1` | `ValueWithUnits` | 必填 | The distance by which to thicken in the direction along the normal. |
| `thickness2` | `ValueWithUnits` | 必填 | The distance by which to thicken in the opposite direction. |
| `keepTools` | `boolean` | 可选 | Optional Default is true . If false the operation will attempt to delete the entities . The operation will not delete sheet bodies unless the sheet body or all faces of the sheet body are selected. The operation will not |

#### A.5.2 返回值

无返回值（`void`）。

参考 feature：`thicken`

来源：https://cad.onshape.com/FsDoc/library.html#opThicken-Context-Id-map

### A.6 `opEnclose`  
Takes in a set of bodies and faces and creates solid bodies for the enclosed regions.

```ts
opEnclose(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // Bodies and faces for enclosure.
  },
): void
```

#### A.6.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Bodies and faces for enclosure. |

#### A.6.2 返回值

无返回值（`void`）。

参考 feature：`enclose`

来源：https://cad.onshape.com/FsDoc/library.html#opEnclose-Context-Id-map

### A.7 `opFillet`  
For edges, performs a fillet on the edge. For faces, performs a fillet on all edges adjacent to the face.

```ts
opFillet(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // Edges and faces to fillet.
    radius: ValueWithUnits; // The fillet radius. EXAMPLE 1 * inch
    tangentPropagation?: boolean; // Optional true to propagate the fillet along edges tangent to those passed in. Default is false .
    crossSection?: FilletCrossSection; // Optional Fillet cross section. One of CIRCULAR , CONIC , CURVATURE . Default is CIRCULAR .
    rho: number; // Required if crossSection is CONIC . A number between 0 and 1, specifying the Rho value of a conic fillet EXAMPLE 0.01 creates a flat, nearly-chamfered shape. EXAMPLE 0.99 create...
    magnitude: number; // Required if crossSection is CURVATURE . A number between 0 and 1, specifying the magnitude of curvature match.
    partialFilletBounds?: array; // Optional An array of maps representing the boundaries of a partial fillet. Each map should contain a boundaryEdge query, a boundaryParameter value, a isFlipped boolean EXAMPLE [...
    isVariable?: boolean; // Optional Fillet controls can be varied at vertices via vertexSettings . Default is false .
    vertexSettings?: array; // Optional An array of maps representing fillet settings at specified vertices. Each map should contain a vertex query, a vertexRadius value, a variableMagnitude if the crossSecti...
    pointOnEdgeSettings?: array; // Optional An array of maps representing fillet settings at specified points on edges. Each map should contain an edge query, an edgeParameter value, a pointOnEdgeRadius value, a ...
    smoothTransition: boolean; // Required if isVariable is true Whether to create a smoother transition between each vertex.
    allowEdgeOverflow?: boolean; // Optional Allow opFillet to modify nearby edges to maintain the fillet profile. Default is true .
    keepEdges?: Query; // Optional Edges you do not want opFillet to modify if allowEdgeOverflow is true .
    smoothCorners?: boolean; // Optional Allow opFillet to smooth all suitable corners and prevent creation of sharp edges. Default is false .
    smoothCornerExceptions?: Query; // Optional Vertices you do not want opFillet to smooth if smoothCorners is true .
    createDetachedSurface?: boolean; // Optional Operation does not modify the body of the selected edges, but results in surface geometry of fillet. Default is false .
  },
): void
```

#### A.7.1 参数说明（`definition` 字段）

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

#### A.7.2 返回值

无返回值（`void`）。

参考 feature：`fillet`

来源：https://cad.onshape.com/FsDoc/library.html#opFillet-Context-Id-map

### A.8 `opFullRoundFillet`  
Creates a full round fillet, replacing the center face(s) with circular profile face(s) of varying radius, joining the selected side faces.

```ts
opFullRoundFillet(
  context: Context,
  id: Id,
  definition: {
    side1Face: Query; // A face on one side of the blend.
    side2Face: Query; // A face on another side of the blend.
    centerFaces: Query; // The face(s) to be replaced.
    tangentPropagation?: boolean; // Optional true to propagate the fillet across side face tangencies. Default is true .
  },
): void
```

#### A.8.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `side1Face` | `Query` | 必填 | A face on one side of the blend. |
| `side2Face` | `Query` | 必填 | A face on another side of the blend. |
| `centerFaces` | `Query` | 必填 | The face(s) to be replaced. |
| `tangentPropagation` | `boolean` | 可选 | Optional true to propagate the fillet across side face tangencies. Default is true . |

#### A.8.2 返回值

无返回值（`void`）。

参考 feature：`fillet（full round）`

来源：https://cad.onshape.com/FsDoc/library.html#opFullRoundFillet-Context-Id-map

### A.9 `opModifyFillet`  
This is a direct editing operation that modifies or deletes fillets.

```ts
opModifyFillet(
  context: Context,
  id: Id,
  definition: {
    faces: Query; // The fillets to modify.
    modifyFilletType: ModifyFilletType; // Whether to change the fillet radii or remove them altogether.
    radius: ValueWithUnits; // Required if modifyFilletType is CHANGE_RADIUS . The new radius.
    reFillet: boolean; // Required if modifyFilletType is CHANGE_RADIUS . true to reapply adjacent fillets. Default is false .
  },
): void
```

#### A.9.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `faces` | `Query` | 必填 | The fillets to modify. |
| `modifyFilletType` | `ModifyFilletType` | 必填 | Whether to change the fillet radii or remove them altogether. |
| `radius` | `ValueWithUnits` | 条件：modifyFilletType is CHANGE_RADIUS | Required if modifyFilletType is CHANGE_RADIUS . The new radius. |
| `reFillet` | `boolean` | 条件：modifyFilletType is CHANGE_RADIUS | Required if modifyFilletType is CHANGE_RADIUS . true to reapply adjacent fillets. Default is false . |

#### A.9.2 返回值

无返回值（`void`）。

参考 feature：`modifyFillet`

来源：https://cad.onshape.com/FsDoc/library.html#opModifyFillet-Context-Id-map

### A.10 `opChamfer`  
Adds a chamfer to given edges and faces.

```ts
opChamfer(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // Edges and faces to chamfer.
    chamferType: ChamferType; // Determines where the new edges of the chamfer are positioned. EXAMPLE ChamferType.EQUAL_OFFSETS places both new edges width away from each original edge. EXAMPLE ChamferType.TWO...
    width: ValueWithUnits; // Required if chamferType is EQUAL_OFFSETS or OFFSET_ANGLE . EXAMPLE 0.2 * inch
    width1: ValueWithUnits; // Required if chamferType is TWO_OFFSETS .
    width2: ValueWithUnits; // Required if chamferType is TWO_OFFSETS .
    angle: ValueWithUnits; // Required if chamferType is OFFSET_ANGLE .
    oppositeDirection: boolean; // Required if chamferType is OFFSET_ANGLE or TWO_OFFSETS . true to reverse the two edges.
    tangentPropagation?: boolean; // Optional true to propagate the chamfer along edges tangent to those passed in. Defaults to false .
  },
): void
```

#### A.10.1 参数说明（`definition` 字段）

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

#### A.10.2 返回值

无返回值（`void`）。

参考 feature：`chamfer`

来源：https://cad.onshape.com/FsDoc/library.html#opChamfer-Context-Id-map

### A.11 `opShell`  
Create a shell of a solid body with uniform thickness. The bodies that are passed in are hollowed, omitting the walls on the face entities passed in.

```ts
opShell(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // The faces to shell and solid bodies to hollow.
    thickness: ValueWithUnits; // The distance by which to shell. Positive means shell outward, and negative means shell inward.
  },
): void
```

#### A.11.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | The faces to shell and solid bodies to hollow. |
| `thickness` | `ValueWithUnits` | 必填 | The distance by which to shell. Positive means shell outward, and negative means shell inward. |

#### A.11.2 返回值

无返回值（`void`）。

参考 feature：`shell`

来源：https://cad.onshape.com/FsDoc/library.html#opShell-Context-Id-map

### A.12 `opHole`  
Creates hole tools referencing a set of targets, optionally subtracting the tools from the targets. If some tools cannot be built, the operation will still succeed and indicate in its return value which holes failed to build. If no tools can be built, the operation will fail.

```ts
opHole(
  context: Context,
  id: Id,
  definition: {
    holeDefinition: HoleDefinition; // The definition of the shape of the desired holes. EXAMPLE holeDefinition([holeProfile(HolePositionReference.AXIS_POINT, 0 * inch, 0.1 * inch), holeProfile(HolePositionReference....
    axes: array; // An array of Line s each of whose origin represents the start position of a hole, and whose direction represents the drill direction of the hole. EXAMPLE [line(vector(-1, -1, 0) ...
    identities?: array; // Optional An array of queries, one per axis in axes , used to disambiguate each of the created holes. Each query should resolve to exactly one entity. Providing this information ...
    targets: Query; // Required if holeDefinition contains any profiles that do not reference HolePositionReference.AXIS_POINT , or if subtractFromTargets is true A set of bodies to target. The shape ...
    subtractFromTargets?: boolean; // Optional true if the hole geometry should be subtracted from the targets. false if the targets should not be modified, and the hole tools should be outputted as new solid bodies...
    targetsToExcludeFromSubtraction?: Query; // Optional If supplied and subtractFromTargets is true , the given targets are excluded from the subtraction. Ignored if subtractFromTargets is false
    keepTools?: boolean; // Optional If subtractFromTargets is true , controls whether the hole tools should be outputted as new solid bodies. Default is false . Ignored if subtractFromTargets is false ; i...
  },
): void
```

#### A.12.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `holeDefinition` | `HoleDefinition` | 必填 | The definition of the shape of the desired holes. EXAMPLE holeDefinition([holeProfile(HolePositionReference.AXIS_POINT, 0 * inch, 0.1 * inch), holeProfile(HolePositionReference.AXIS_POINT, 1 * inch, 0 * inch)]) |
| `axes` | `array` | 必填 | An array of Line s each of whose origin represents the start position of a hole, and whose direction represents the drill direction of the hole. EXAMPLE [line(vector(-1, -1, 0) * inch, vector(0, 0, -1)), line(vector(1, 1 |
| `identities` | `array` | 可选 | Optional An array of queries, one per axis in axes , used to disambiguate each of the created holes. Each query should resolve to exactly one entity. Providing this information does not change the geometric outcome, but  |
| `targets` | `Query` | 条件：holeDefinition contains any profiles that do not reference HolePositionReference | Required if holeDefinition contains any profiles that do not reference HolePositionReference.AXIS_POINT , or if subtractFromTargets is true A set of bodies to target. The shape of the produced holes is dependent on the s |
| `subtractFromTargets` | `boolean` | 可选 | Optional true if the hole geometry should be subtracted from the targets. false if the targets should not be modified, and the hole tools should be outputted as new solid bodies. Default is true . To subtract from a subs |
| `targetsToExcludeFromSubtraction` | `Query` | 可选 | Optional If supplied and subtractFromTargets is true , the given targets are excluded from the subtraction. Ignored if subtractFromTargets is false |
| `keepTools` | `boolean` | 可选 | Optional If subtractFromTargets is true , controls whether the hole tools should be outputted as new solid bodies. Default is false . Ignored if subtractFromTargets is false ; in that case hole tools are always outputted |

#### A.12.2 返回值

无返回值（`void`）。

参考 feature：`hole`

来源：https://cad.onshape.com/FsDoc/library.html#opHole-Context-Id-map

### A.13 `opDraft`  
Applies a given draft angle to faces.

```ts
opDraft(
  context: Context,
  id: Id,
  definition: {
    draftType: DraftType; // Specifies a reference surface (e.g. a neutral plane) or reference entity draft. EXAMPLE DraftType.REFERENCE_SURFACE for a reference surface draft
    draftFaces: Query; // Required if draftType is REFERENCE_SURFACE The faces to draft for a REFERENCE_SURFACE draft.
    referenceSurface: unknown; // Required if draftType is REFERENCE_SURFACE A face or plane that defines the neutral surface for a REFERENCE_SURFACE draft. draftFaces will remain unchanged where they intersect ...
    referenceEntityDraftOptions: array; // Required if draftType is REFERENCE_ENTITY An array of maps of the form ("face", "references", "angle"). "face" should be a Query for exactly one face. "references" should be a Q...
    pullVec: Vector; // The 3d direction relative to which the draft is applied. EXAMPLE vector(0, 0, 1) .
    angle: ValueWithUnits; // The draft angle, must be between 0 and 89.9 degrees. EXAMPLE 3 * degree
    tangentPropagation?: boolean; // Optional For a REFERENCE_SURFACE draft, true to propagate draft across tangent faces. Default is false .
    referenceEntityPropagation?: boolean; // Optional For a REFERENCE_ENTITY draft, true to collect new reference entities and faces by pulling in edges connected to the specified reference edges. Connected edges on the sa...
    reFillet?: boolean; // Optional true to attempt to defillet draft faces before the draft and reapply the fillets after. Default is false .
    inferReferences?: boolean; // Optional true to replicate the reference face selection of the draft feature for PARTING_LINE draft. Default is false .
    inferReferenceOptions: map;
    partingLineSides: PartingLineSides; // Required if inferReferences is true Specifies whether to draft one or both faces adjacent to the parting edges, and whether the draft should be symmetrical if drafting both face...
    secondAngle: ValueWithUnits; // Required if PartingLineSides is TWO_SIDED and inferReferences is true The second draft angle for a TWO_SIDED PARTING_LINE draft. Must be between 0 and 89.9 degrees. Note that wh...
    alongPull?: boolean; // Optional Specifies which face will be drafted in a ONE_SIDED PARTING_LINE draft if inferReferences is true . If true , the face which is more along the pull direction from the p...
    negateSecondPullDirection?: boolean; // Optional If inferReferences is true , determines whether the pull direction of the draft should be reversed for the second angle of a TWO_SIDED draft. In equivalent terms, wheth...
    negatePullVec?: boolean; // Optional If inferReferences is true , whether the pull direction of the draft should be reversed. In equivalent terms, whether the draft should use -angle as the draft angle ( t...
    partingEdges: Query; // Required if draftFeatureType is PARTING_LINE and inferReferences is true Edges defining the parting line of the draft. These edges will remain unchanged as some adjacent faces, ...
    hintFaces?: Query; // Optional For Onshape internal use. For PARTING_LINE draft, specifies in advance which adjacent faces of partingEdges should be treated as more along the pull direction. When uns...
  },
): void
```

#### A.13.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `draftType` | `DraftType` | 必填 | Specifies a reference surface (e.g. a neutral plane) or reference entity draft. EXAMPLE DraftType.REFERENCE_SURFACE for a reference surface draft |
| `draftFaces` | `Query` | 条件：draftType is REFERENCE_SURFACE The faces to draft for a REFERENCE_SURFACE draft | Required if draftType is REFERENCE_SURFACE The faces to draft for a REFERENCE_SURFACE draft. |
| `referenceSurface` | — | 条件：draftType is REFERENCE_SURFACE A face or plane that defines the neutral surface for a REFERENCE_SURFACE draft | Required if draftType is REFERENCE_SURFACE A face or plane that defines the neutral surface for a REFERENCE_SURFACE draft. draftFaces will remain unchanged where they intersect referenceSurface . Can be either a Query or |
| `referenceEntityDraftOptions` | `array` | 条件：draftType is REFERENCE_ENTITY An array of maps of the form ("face", "references", "angle") | Required if draftType is REFERENCE_ENTITY An array of maps of the form ("face", "references", "angle"). "face" should be a Query for exactly one face. "references" should be a Query for at least one edge attached to the  |
| `pullVec` | `Vector` | 必填 | The 3d direction relative to which the draft is applied. EXAMPLE vector(0, 0, 1) . |
| `angle` | `ValueWithUnits` | 必填 | The draft angle, must be between 0 and 89.9 degrees. EXAMPLE 3 * degree |
| `tangentPropagation` | `boolean` | 可选 | Optional For a REFERENCE_SURFACE draft, true to propagate draft across tangent faces. Default is false . |
| `referenceEntityPropagation` | `boolean` | 可选 | Optional For a REFERENCE_ENTITY draft, true to collect new reference entities and faces by pulling in edges connected to the specified reference edges. Connected edges on the same face or on tangent connected faces will  |
| `reFillet` | `boolean` | 可选 | Optional true to attempt to defillet draft faces before the draft and reapply the fillets after. Default is false . |
| `inferReferences` | `boolean` | 可选 | Optional true to replicate the reference face selection of the draft feature for PARTING_LINE draft. Default is false . |
| `inferReferenceOptions` | `map` | — |  |
| `partingLineSides` | `PartingLineSides` | 条件：inferReferences is true Specifies whether to draft one or both faces adjacent to the parting edges, and whether the draft should be symmetrical if drafting both faces | Required if inferReferences is true Specifies whether to draft one or both faces adjacent to the parting edges, and whether the draft should be symmetrical if drafting both faces. See PartingLineSides . |
| `secondAngle` | `ValueWithUnits` | 条件：PartingLineSides is TWO_SIDED and inferReferences is true The second draft angle for a TWO_SIDED PARTING_LINE draft | Required if PartingLineSides is TWO_SIDED and inferReferences is true The second draft angle for a TWO_SIDED PARTING_LINE draft. Must be between 0 and 89.9 degrees. Note that when using TWO_SIDED , angle will be applied  |
| `alongPull` | `boolean` | 可选 | Optional Specifies which face will be drafted in a ONE_SIDED PARTING_LINE draft if inferReferences is true . If true , the face which is more along the pull direction from the perspective of the parting edge is drafted.  |
| `negateSecondPullDirection` | `boolean` | 可选 | Optional If inferReferences is true , determines whether the pull direction of the draft should be reversed for the second angle of a TWO_SIDED draft. In equivalent terms, whether the draft should use -secondAngle as the |
| `negatePullVec` | `boolean` | 可选 | Optional If inferReferences is true , whether the pull direction of the draft should be reversed. In equivalent terms, whether the draft should use -angle as the draft angle ( true ), or angle as the draft angle ( false  |
| `partingEdges` | `Query` | 条件：draftFeatureType is PARTING_LINE and inferReferences is true Edges defining the parting line of the draft | Required if draftFeatureType is PARTING_LINE and inferReferences is true Edges defining the parting line of the draft. These edges will remain unchanged as some adjacent faces, as defined by partingLineSides , are drafte |
| `hintFaces` | `Query` | 可选 | Optional For Onshape internal use. For PARTING_LINE draft, specifies in advance which adjacent faces of partingEdges should be treated as more along the pull direction. When unspecified, the feature will use a geometric  |

#### A.13.2 返回值

无返回值（`void`）。

参考 feature：`draft（feature 级存在）`

来源：https://cad.onshape.com/FsDoc/library.html#opDraft-Context-Id-map

### A.14 `opBodyDraft`  
Apply draft to a part by adding material. The material is added between reference edges and a parting object. These reference edges can be supplied directly, or they can be inferred from face or part queries.

```ts
opBodyDraft(
  context: Context,
  id: Id,
  definition: {
    selectionType?: BodyDraftSelectionType; // Optional Topology class for input. Default is EDGES
    topEdges: Query; // Required if selectionType is EDGES Edges to draft above parting entity.
    bottomEdges: Query; // Required if selectionType is EDGES and bothSides is true Edges to draft with angleBelow .
    faces: Query; // Required if selectionType is FACES Faces to draft. This will split the face with isoclines those for the draft. Additionally, any existing edges bounding faces will be used if t...
    bodies: Query; // Required if selectionType is PARTS Parts to draft. This is equivalent to supplying all faces of the part in faces .
    excludeFaces?: Query; // Optional Faces of bodies to exclude from drafting.
    angle: ValueWithUnits; // The draft angle above the parting object.
    bothSides?: boolean; // Optional If true , draft on both sides of the parting object. Default is false .
    pullDirection: ValueWithUnits; // The pull direction.
    draftOnSelf?: boolean; // Optional If true, then using the drafted part as the parting object. Default is false .
    partingObject: unknown; // Required if draftOnSelf is false A surface from surfaceGeometry.fs or a query to a face or sheet body.
    matchFacesAtParting?: boolean; // Optional If true, then additional material will be added to make the top and bottom of the draft align. Default is false .
    matchFaceType?: BodyDraftMatchFaceType; // Optional How to add material for matchFacesAtParting Default is REFERENCE_EDGE .
    cornerType?: BodyDraftCornerType; // Optional The corner treatment to apply. Default is EXTEND .
    concaveRepair?: BodyDraftConcaveRepairType; // Optional How to resolve intersecting draft faces. Default is NONE .
    concaveRepairRadius: ValueWithUnits; // Required if concaveRepair is RADIUS or MIX . The radius for intersection repair.
    keepMaterial?: boolean; // Optional If true, an attempt will be made to keep the regions of the part protruding from the tapered faces. Default is false.
    showRefs?: boolean; // Optional If true, then debug data will be generated to show the parting surface and draft edges.
  },
): void
```

#### A.14.1 参数说明（`definition` 字段）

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

#### A.14.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opBodyDraft-Context-Id-map

### A.15 `opFaceBlend`  
Performs a face blend between two walls of faces.

```ts
opFaceBlend(
  context: Context,
  id: Id,
  definition: {
    side1: Query; // First set of faces, must belong to the same body.
    side2: Query; // Second set of faces, must belong to the same body.
    flipSide1Normal: boolean; // Wether to flip side 1's normal.
    flipSide2Normal: boolean; // Wether to flip side 2's normal.
    propagation?: boolean; // Optional Whether to propagate the blend.
    propagationType?: FaceBlendPropagation; // Optional How to propagate the blend. FaceBlendPropagation.TANGENT will propagate over tangent faces. FaceBlendPropagation.ADJACENT will propagate over all adjacent faces. FaceBl...
    propagationAngle?: ValueWithUnits; // Optional Maximum angle between faces for propagation. Used if propagationType is FaceBlendPropagation.CUSTOM. Default is 0 * radian.
    crossSection: FaceBlendCrossSection; // The cross section type of the blend.
    spine: Query; // Required if crossSection is DISC . The spine of the blend. The blend's cross section will be orthogonal to the spine.
    blendControlType: BlendControlType; // Whether the blend is controled by a constant radius or a constant width.
    crossSectionShape: FaceBlendCrossSectionShape; // What shape the cross section of the blend will be.
    radius: ValueWithUnits; // Required if blendControlType is RADIUS . The radius of the cross section.
    width: ValueWithUnits; // Required if blendControlType is WIDTH . The width of the blend.
    asymmetric?: boolean; // Optional Wether the radius or width is the same on each wall.
    secondRadius: ValueWithUnits; // Required if blendControlType is RADIUS and asymmetric is true . The radius of the cross section from side 2.
    widthRatio: number; // Required if blendControlType is WIDTH and asymmetric is true . How the blend will be divided between the walls. If widthRatio 1, it will be wider towards side 2.
    rho: number; // Required if crossSectionShape is CONIC Parameter of the conic cross section shape.
    magnitude: number; // Required if crossSectionShape is CURVATURE Parameter of the curvature cross section shape.
    tangentHoldLines?: boolean; // Optional Whether to use the content of tangentEdges and inverseTangentEdges .
    tangentEdges?: Query; // Optional Edges to use as tangent hold lines.
    inverseTangentEdges?: Query; // Optional Edges to use as inverse tangent hold lines.
    conicHoldLines?: boolean; // Optional Whether to use the content of conicEdges and inverseConicEdges .
    conicEdges?: Query; // Optional Edges to use as conic hold lines.
    inverseConicEdges?: Query; // Optional Edges to use as inverse conic hold lines.
    hasCliffEdges?: boolean; // Optional Whether to use the content of cliffEdges .
    cliffEdges?: Query; // Optional Edges to use as cliff edges.
    hasCaps?: boolean; // Optional Whether to use the content of caps .
    caps?: array; // Optional Entities and flip flags to use as caps. Each map should contain an entity Query element and a flip boolean element.
    hasLimits?: boolean; // Optional Whether to use the content of limitPlane1 , limitPlane2 , faceLimits and edgeLimit .
    limitPlane1?: Query; // Optional First plane to limit the blend.
    limitPlane1Flip: boolean; // Whether to flip the first plane normal. Defines which side of the plane the blend will be.
    limitPlane2?: Query; // Optional Second plane to limit the blend.
    limitPlane2Flip: boolean; // Whether to flip the first plane normal. Defines which side of the plane the blend will be.
    faceLimits?: Query; // Optional Faces to use as limits to the blend.
    edgeLimit?: array; // Optional Edges and adjacent faces to use as limits. Each map should contain an edge Query element and an edgeLimitSide query element.
    hasHelpPoint?: boolean; // Optional Whether to use the content of helpPoint .
    helpPoint?: Query; // Optional Vertex or mate connector to use as help point. In case the blend parameters create several blends, only the blend closest to the help point will be kept.
    trim?: FaceBlendTrimType; // Optional How to trim the blend.
    detach?: boolean; // Optional Whether not to attach the blend(s) to the sides, creating new sheet bodies.
    showIsocurves?: boolean; // Optional Show graphical representation of a subset of isoparameteric curves of the created surface. Default false .
    curveCount?: number; // Optional When showIsocurves is true , the number of curves to draw in each direction of the grid. Default 10 .
  },
): void
```

#### A.15.1 参数说明（`definition` 字段）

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

#### A.15.2 返回值

无返回值（`void`）。

参考 feature：`faceBlend（若 feature 级存在）`

来源：https://cad.onshape.com/FsDoc/library.html#opFaceBlend-Context-Id-map

### A.16 `opBoolean`  
Performs a boolean operation on multiple solid and surface bodies.

```ts
opBoolean(
  context: Context,
  id: Id,
  definition: {
    tools: Query; // The tool bodies.
    targets: Query; // Required if OperationType is SUBTRACTION or SUBTRACT_COMPLEMENT , or if targetsAndToolsNeedGrouping is true. The target bodies.
    operationType: BooleanOperationType; // The boolean operation to perform. EXAMPLE BooleanOperationType.UNION will merge any tool bodies that intersect or abut. All tool bodies have to be of the same type (solid or sur...
    targetsAndToolsNeedGrouping?: boolean; // Optional This option is for adjusting the behavior to be more suitable for doing the boolean as part of a body-creating feature (such as extrude). Default is false .
    keepTools?: boolean; // Optional If true, the tools do not get consumed by the operation. Default is false.
    makeSolid?: boolean; // Optional In case of surface union try to join surfaces into a solid. Default is false.
  },
): void
```

#### A.16.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `tools` | `Query` | 必填 | The tool bodies. |
| `targets` | `Query` | 条件：OperationType is SUBTRACTION or SUBTRACT_COMPLEMENT , or if targetsAndToolsNeedGrouping is true | Required if OperationType is SUBTRACTION or SUBTRACT_COMPLEMENT , or if targetsAndToolsNeedGrouping is true. The target bodies. |
| `operationType` | `BooleanOperationType` | 必填 | The boolean operation to perform. EXAMPLE BooleanOperationType.UNION will merge any tool bodies that intersect or abut. All tool bodies have to be of the same type (solid or surface). When operating on surfaces, surfaces |
| `targetsAndToolsNeedGrouping` | `boolean` | 可选 | Optional This option is for adjusting the behavior to be more suitable for doing the boolean as part of a body-creating feature (such as extrude). Default is false . |
| `keepTools` | `boolean` | 可选 | Optional If true, the tools do not get consumed by the operation. Default is false. |
| `makeSolid` | `boolean` | 可选 | Optional In case of surface union try to join surfaces into a solid. Default is false. |

#### A.16.2 返回值

无返回值（`void`）。

参考 feature：`booleanBodies`

来源：https://cad.onshape.com/FsDoc/library.html#opBoolean-Context-Id-map

### A.17 `opPattern`  
Patterns input faces and/or bodies by applying transforms to them. The original faces and bodies are preserved.

```ts
opPattern(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // Bodies and faces to pattern.
    transforms: array; // An array of Transform s to apply to entities . The transforms do not have to be rigid.
    instanceNames: array; // An array of distinct non-empty strings the same size as transforms to identify the patterned entities. Similar to an Id , an instance names may consist only of letters, numbers,...
    copyPropertiesAndAttributes?: boolean; // Optional If true (default), copies properties and attributes to patterned entities.
    companionBodyPattern?: Id; // Optional used in feature-selection patterns
    companionFacePatternSeeds?: Query; // Optional used in feature-selection patterns
  },
): void
```

#### A.17.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Bodies and faces to pattern. |
| `transforms` | `array` | 必填 | An array of Transform s to apply to entities . The transforms do not have to be rigid. |
| `instanceNames` | `array` | 必填 | An array of distinct non-empty strings the same size as transforms to identify the patterned entities. Similar to an Id , an instance names may consist only of letters, numbers, and any of + , - , / , _ . |
| `copyPropertiesAndAttributes` | `boolean` | 可选 | Optional If true (default), copies properties and attributes to patterned entities. |
| `companionBodyPattern` | `Id` | 可选 | Optional used in feature-selection patterns |
| `companionFacePatternSeeds` | `Query` | 可选 | Optional used in feature-selection patterns |

#### A.17.2 返回值

无返回值（`void`）。

参考 feature：`linearPattern / circularPattern / curvePattern`

来源：https://cad.onshape.com/FsDoc/library.html#opPattern-Context-Id-map

### A.18 `opSplitPart`  
Split solid, sheet, and wire bodies with the given sheet body.

```ts
opSplitPart(
  context: Context,
  id: Id,
  definition: {
    targets: Query; // The solid, sheet, and wire bodies to split.
    tool: unknown; // A sheet body, a construction plane or a face to cut with. Can be either a Query or a Plane . If a planar face is passed in, the split will extend the plane infinitely unless use...
    keepTools?: boolean; // Optional If false, the tool is deleted. Default is false .
    keepType?: SplitOperationKeepType; // Optional Controls which pieces to keep. Default is KEEP_ALL .
    useTrimmed?: boolean; // Optional If true, the trimmed face boundaries are used as the tool, rather than the underlying surface. Default is false .
  },
): void
```

#### A.18.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `targets` | `Query` | 必填 | The solid, sheet, and wire bodies to split. |
| `tool` | — | 必填 | A sheet body, a construction plane or a face to cut with. Can be either a Query or a Plane . If a planar face is passed in, the split will extend the plane infinitely unless useTrimmed is true . |
| `keepTools` | `boolean` | 可选 | Optional If false, the tool is deleted. Default is false . |
| `keepType` | `SplitOperationKeepType` | 可选 | Optional Controls which pieces to keep. Default is KEEP_ALL . |
| `useTrimmed` | `boolean` | 可选 | Optional If true, the trimmed face boundaries are used as the tool, rather than the underlying surface. Default is false . |

#### A.18.2 返回值

无返回值（`void`）。

参考 feature：`splitPart`

来源：https://cad.onshape.com/FsDoc/library.html#opSplitPart-Context-Id-map

### A.19 `opTransform`  
Applies a given transform to one or more bodies. To make transformed copies of bodies, use opPattern .

```ts
opTransform(
  context: Context,
  id: Id,
  definition: {
    bodies: Query; // The bodies to transform.
    transform: Transform; // The transform to apply. EXAMPLE transform(vector(0, 0, 1) * inch) will translate the body 1 inch along the world's z-axis. EXAMPLE rotationAround(myLine, 30 * degree) will rotat...
  },
): void
```

#### A.19.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bodies` | `Query` | 必填 | The bodies to transform. |
| `transform` | `Transform` | 必填 | The transform to apply. EXAMPLE transform(vector(0, 0, 1) * inch) will translate the body 1 inch along the world's z-axis. EXAMPLE rotationAround(myLine, 30 * degree) will rotate around a Line object. EXAMPLE scaleUnifor |

#### A.19.2 返回值

无返回值（`void`）。

参考 feature：`UI Transform / opTransform`

来源：https://cad.onshape.com/FsDoc/library.html#opTransform-Context-Id-map

## B. 直接编辑/引用/组合（15）

### B.1 `opOffsetFace`  
This is a direct editing operation that offsets one or more faces.

```ts
opOffsetFace(
  context: Context,
  id: Id,
  definition: {
    moveFaces: Query; // The faces to offset.
    offsetDistance: ValueWithUnits; // The positive or negative distance by which to offset. EXAMPLE 0.1 * inch will offset the face 0.1 inches, normal to the face.
    reFillet?: boolean; // Optional true to attempt to defillet moveFaces prior to the offset and reapply the fillet after. Default is false .
    mergeFaces?: boolean; // Optional true to remove redundant edges from moveFaces. Default is true .
  },
): void
```

#### B.1.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `moveFaces` | `Query` | 必填 | The faces to offset. |
| `offsetDistance` | `ValueWithUnits` | 必填 | The positive or negative distance by which to offset. EXAMPLE 0.1 * inch will offset the face 0.1 inches, normal to the face. |
| `reFillet` | `boolean` | 可选 | Optional true to attempt to defillet moveFaces prior to the offset and reapply the fillet after. Default is false . |
| `mergeFaces` | `boolean` | 可选 | Optional true to remove redundant edges from moveFaces. Default is true . |

#### B.1.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opOffsetFace-Context-Id-map

### B.2 `opMoveFace`  
This is a direct editing operation that applies a transform to one or more faces.

```ts
opMoveFace(
  context: Context,
  id: Id,
  definition: {
    moveFaces: Query; // The faces to transform.
    transform: Transform; // The transform to apply to the face. EXAMPLE transform(vector(0, 0, 1) * inch) will translate the face 1 inch along the world's z-axis.
    reFillet?: boolean; // Optional true to attempt to defillet moveFaces prior to the move and reapply the fillet after. Default is false .
    mergeFaces?: boolean; // Optional true to remove redundant edges from moveFaces. Default is true .
  },
): void
```

#### B.2.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `moveFaces` | `Query` | 必填 | The faces to transform. |
| `transform` | `Transform` | 必填 | The transform to apply to the face. EXAMPLE transform(vector(0, 0, 1) * inch) will translate the face 1 inch along the world's z-axis. |
| `reFillet` | `boolean` | 可选 | Optional true to attempt to defillet moveFaces prior to the move and reapply the fillet after. Default is false . |
| `mergeFaces` | `boolean` | 可选 | Optional true to remove redundant edges from moveFaces. Default is true . |

#### B.2.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opMoveFace-Context-Id-map

### B.3 `opDeleteFace`  
This is a direct editing operation that attempts to delete faces of a solid body and extend other faces to fill the hole.

```ts
opDeleteFace(
  context: Context,
  id: Id,
  definition: {
    deleteFaces: Query; // Faces to delete.
    includeFillet: boolean; // true to also delete fillets adjacent to the input faces.
    capVoid: boolean; // If capVoid is true and the deleted face cannot be filled by extending the surrounding faces, will attempt to replace the face with a planar face.
    leaveOpen?: boolean; // Optional If leaveOpen is true the void from deleting faces is left open, potentially creating a surface out of a solid body. Default is false .
  },
): void
```

#### B.3.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `deleteFaces` | `Query` | 必填 | Faces to delete. |
| `includeFillet` | `boolean` | 必填 | true to also delete fillets adjacent to the input faces. |
| `capVoid` | `boolean` | 必填 | If capVoid is true and the deleted face cannot be filled by extending the surrounding faces, will attempt to replace the face with a planar face. |
| `leaveOpen` | `boolean` | 可选 | Optional If leaveOpen is true the void from deleting faces is left open, potentially creating a surface out of a solid body. Default is false . |

#### B.3.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opDeleteFace-Context-Id-map

### B.4 `opReplaceFace`  
This is a direct editing operation that replaces the geometry one or more faces with that of another face or multiple adjacent faces, possibly with an offset.

```ts
opReplaceFace(
  context: Context,
  id: Id,
  definition: {
    replaceFaces: Query; // The faces whose geometry to replace.
    templateFace: Query; // The face or multiple adjacent faces whose geometry to use as the replacement.
    offset?: ValueWithUnits; // Optional The positive or negative distance by which to offset the resulting face.
    oppositeSense?: boolean; // Optional If true, flip the surface normal of the resulting face, which may be necessary to match the surface normals of surrounding faces. Default is false .
  },
): void
```

#### B.4.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `replaceFaces` | `Query` | 必填 | The faces whose geometry to replace. |
| `templateFace` | `Query` | 必填 | The face or multiple adjacent faces whose geometry to use as the replacement. |
| `offset` | `ValueWithUnits` | 可选 | Optional The positive or negative distance by which to offset the resulting face. |
| `oppositeSense` | `boolean` | 可选 | Optional If true, flip the surface normal of the resulting face, which may be necessary to match the surface normals of surrounding faces. Default is false . |

#### B.4.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opReplaceFace-Context-Id-map

### B.5 `opDeleteBodies`  
Deletes bodies from the context.

```ts
opDeleteBodies(
  context: Context,
  id: Id,
  definition: {
    entities: Query; // Entities to delete. Passing in entities other than bodies deletes their owning bodies.
  },
): void
```

#### B.5.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `entities` | `Query` | 必填 | Entities to delete. Passing in entities other than bodies deletes their owning bodies. |

#### B.5.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opDeleteBodies-Context-Id-map

### B.6 `opPlane`  
Creates a construction plane.

```ts
opPlane(
  context: Context,
  id: Id,
  definition: {
    plane: Plane; // The plane to create. EXAMPLE plane(vector(0, 0, 6) * inch, vector(0, 0, 1))
    width?: ValueWithUnits; // Optional The side length of the construction plane, as it is initially displayed.
    height?: ValueWithUnits; // Optional The side length of the construction plane, as it is initially displayed.
    defaultType?: DefaultPlaneType; // Optional For Onshape internal use.
  },
): void
```

#### B.6.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `plane` | `Plane` | 必填 | The plane to create. EXAMPLE plane(vector(0, 0, 6) * inch, vector(0, 0, 1)) |
| `width` | `ValueWithUnits` | 可选 | Optional The side length of the construction plane, as it is initially displayed. |
| `height` | `ValueWithUnits` | 可选 | Optional The side length of the construction plane, as it is initially displayed. |
| `defaultType` | `DefaultPlaneType` | 可选 | Optional For Onshape internal use. |

#### B.6.2 返回值

无返回值（`void`）。

参考 feature：`plane / opPlane（UI 平面）`

来源：https://cad.onshape.com/FsDoc/library.html#opPlane-Context-Id-map

### B.7 `opHelix`  
Creates a helical and possibly spiral curve.

```ts
opHelix(
  context: Context,
  id: Id,
  definition: {
    direction: Vector; // The direction of the helix axis. EXAMPLE vector(0, 0, 1)
    axisStart: Vector; // A point on the helix axis. EXAMPLE vector(0, 0, 0) * inch
    startPoint: Vector; // The start point of the infinite helix. Must be off the axis. This is the point at which the created curve would actually start if the first number of interval is 0. EXAMPLE vect...
    interval: Vector; // An array of two numbers denoting the interval of the helix in terms of revolution counts. EXAMPLE [0, 10] will create a curve with 10 revolutions.
    clockwise: boolean; // EXAMPLE true if this is a clockwise helix when viewed along direction .
    helicalPitch: ValueWithUnits; // Distance along the axis between successive revolutions. EXAMPLE 0.1 * inch will create a helix with 10 revolutions per inch. EXAMPLE 0 * inch produces a planar Archimedean spiral.
    spiralPitch: ValueWithUnits; // Change in radius between successive revolutions. EXAMPLE 0 * inch produces a helix that lies on a cylinder.
  },
): void
```

#### B.7.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `direction` | `Vector` | 必填 | The direction of the helix axis. EXAMPLE vector(0, 0, 1) |
| `axisStart` | `Vector` | 必填 | A point on the helix axis. EXAMPLE vector(0, 0, 0) * inch |
| `startPoint` | `Vector` | 必填 | The start point of the infinite helix. Must be off the axis. This is the point at which the created curve would actually start if the first number of interval is 0. EXAMPLE vector(1, 0, 0) * inch |
| `interval` | `Vector` | 必填 | An array of two numbers denoting the interval of the helix in terms of revolution counts. EXAMPLE [0, 10] will create a curve with 10 revolutions. |
| `clockwise` | `boolean` | 必填 | EXAMPLE true if this is a clockwise helix when viewed along direction . |
| `helicalPitch` | `ValueWithUnits` | 必填 | Distance along the axis between successive revolutions. EXAMPLE 0.1 * inch will create a helix with 10 revolutions per inch. EXAMPLE 0 * inch produces a planar Archimedean spiral. |
| `spiralPitch` | `ValueWithUnits` | 必填 | Change in radius between successive revolutions. EXAMPLE 0 * inch produces a helix that lies on a cylinder. |

#### B.7.2 返回值

无返回值（`void`）。

参考 feature：`helix`

来源：https://cad.onshape.com/FsDoc/library.html#opHelix-Context-Id-map

### B.8 `opWrap`  
Wraps or unwraps faces from one surface onto another. The location and orientation of the wrapped faces on the destination surface are controlled by the anchorPoint and anchorDirection of the source and destination WrapSurface s. The entities of the operation are not affected, the result of this operation is a new set of surface bodies or imprinted edges representing the wrapped or unwrapped faces. Faces that are topologically connected will remain topologically connected in the result body for WrapType.SIMPLE and WrapType.TRIM . This operation currently supports wrapping from a plane onto a cylinder or a cone, and unwrapping from a cylinder or a cone onto a plane.

```ts
opWrap(
  context: Context,
  id: Id,
  definition: {
    wrapType: WrapType; // The type of wrap to execute. EXAMPLE WrapType.SIMPLE wraps entities around the infinite definition of destination .
    entities: Query; // Faces to wrap from source to destination .
    source: WrapSurface; // The surface to wrap from. All entities must lie on this surface.
    destination: WrapSurface; // The surface to wrap onto. Must be defined using the face field for WrapType.TRIM or WrapType.IMPRINT .
    orientWithDestination?: boolean; // Optional If true (default), the normals of the resulting surface will point in the same direction as the destination . If false, the normals of the resulting surface will point ...
  },
): void
```

#### B.8.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `wrapType` | `WrapType` | 必填 | The type of wrap to execute. EXAMPLE WrapType.SIMPLE wraps entities around the infinite definition of destination . |
| `entities` | `Query` | 必填 | Faces to wrap from source to destination . |
| `source` | `WrapSurface` | 必填 | The surface to wrap from. All entities must lie on this surface. |
| `destination` | `WrapSurface` | 必填 | The surface to wrap onto. Must be defined using the face field for WrapType.TRIM or WrapType.IMPRINT . |
| `orientWithDestination` | `boolean` | 可选 | Optional If true (default), the normals of the resulting surface will point in the same direction as the destination . If false, the normals of the resulting surface will point in the opposite direction. For the purpose  |

#### B.8.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opWrap-Context-Id-map

### B.9 `opPoint`  
Creates a construction point (a BodyType.POINT with one vertex).

```ts
opPoint(
  context: Context,
  id: Id,
  definition: {
    point: Vector; // The location of the point. EXAMPLE vector(0, 0, 1) * inch
    origin?: boolean; // Optional For Onshape internal use.
  },
): void
```

#### B.9.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `point` | `Vector` | 必填 | The location of the point. EXAMPLE vector(0, 0, 1) * inch |
| `origin` | `boolean` | 可选 | Optional For Onshape internal use. |

#### B.9.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opPoint-Context-Id-map

### B.10 `opPolyline`  
Creates a polyline passing through an array of 3D points.

```ts
opPolyline(
  context: Context,
  id: Id,
  definition: {
    points: array; // An array of Vector s with length units corresponding the points of the polyline. If the firstpoint is the same as the last point, the polyline is closed. EXAMPLE [ vector( 1, 1,...
    bendRadii?: array; // Optional An array of ValueWithUnits , corresponding to the bend radii at each point. The value at index i corresponds to the bend at the point at index i + 1 in points . A value...
  },
): void
```

#### B.10.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | `array` | 必填 | An array of Vector s with length units corresponding the points of the polyline. If the firstpoint is the same as the last point, the polyline is closed. EXAMPLE [ vector( 1, 1, 1) * inch, vector(-1, 1, -1) * inch, vecto |
| `bendRadii` | `array` | 可选 | Optional An array of ValueWithUnits , corresponding to the bend radii at each point. The value at index i corresponds to the bend at the point at index i + 1 in points . A value of 0 * meter means no bend at the correspo |

#### B.10.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opPolyline-Context-Id-map

### B.11 `opSphere`  
Creates a sphere.

```ts
opSphere(
  context: Context,
  id: Id,
  definition: {
    radius: ValueWithUnits; // The radius of the sphere. EXAMPLE 1 * inch
    center: Vector; // The location of the center of the sphere. EXAMPLE vector(1, 1, 1) * inch
  },
): void
```

#### B.11.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `radius` | `ValueWithUnits` | 必填 | The radius of the sphere. EXAMPLE 1 * inch |
| `center` | `Vector` | 必填 | The location of the center of the sphere. EXAMPLE vector(1, 1, 1) * inch |

#### B.11.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opSphere-Context-Id-map

### B.12 `opMateConnector`  
Creates a mate connector, which represents a coordinate system in the context. Currently it is a special type of point body.

```ts
opMateConnector(
  context: Context,
  id: Id,
  definition: {
    coordSystem: CoordSystem; // The mate connector coordinate system.
    owner: Query; // The owner body of the mate connector: when the owner is brought into an assembly, owned mate connectors will be brought in and move rigidly with it. If the query resolves to mul...
    attachTo?: Query; // Optional A face or body query to which mate connector will be attached - will follow it in downstream transformations.
    originEntities?: Query; // Optional The entity (face, edge, or vertex) on which the mate connector is placed. Stored on the connector so it can be cross-highlighted with the connector.
  },
): void
```

#### B.12.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `coordSystem` | `CoordSystem` | 必填 | The mate connector coordinate system. |
| `owner` | `Query` | 必填 | The owner body of the mate connector: when the owner is brought into an assembly, owned mate connectors will be brought in and move rigidly with it. If the query resolves to multiple bodies, the first is taken as the own |
| `attachTo` | `Query` | 可选 | Optional A face or body query to which mate connector will be attached - will follow it in downstream transformations. |
| `originEntities` | `Query` | 可选 | Optional The entity (face, edge, or vertex) on which the mate connector is placed. Stored on the connector so it can be cross-highlighted with the connector. |

#### B.12.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opMateConnector-Context-Id-map

### B.13 `opCreateCompositePart`  
Create a composite part.

```ts
opCreateCompositePart(
  context: Context,
  id: Id,
  definition: {
    bodies: Query; // Bodies from which to create the composite part. .
    closed?: boolean; // Optional A closed composite part consumes its constituent bodies, so that they are not available interactively for individual selection. Default is false .
  },
): void
```

#### B.13.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bodies` | `Query` | 必填 | Bodies from which to create the composite part. . |
| `closed` | `boolean` | 可选 | Optional A closed composite part consumes its constituent bodies, so that they are not available interactively for individual selection. Default is false . |

#### B.13.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opCreateCompositePart-Context-Id-map

### B.14 `opModifyCompositePart`  
Modifies a composite part.

```ts
opModifyCompositePart(
  context: Context,
  id: Id,
  definition: {
    composite: Query; // Existing composite part to modify.
    toAdd: Query; // Bodies to add to the composite part.
    toRemove: Query; // Bodies to remove from the composite part.
  },
): void
```

#### B.14.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `composite` | `Query` | 必填 | Existing composite part to modify. |
| `toAdd` | `Query` | 必填 | Bodies to add to the composite part. |
| `toRemove` | `Query` | 必填 | Bodies to remove from the composite part. |

#### B.14.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opModifyCompositePart-Context-Id-map

### B.15 `opImportForeign`  
Brings foreign geometry into the context. This function is used for importing uploaded parts.

```ts
opImportForeign(
  context: Context,
  id: Id,
  definition: {
    blobData: CADImportData; // Reference to a blob element hosting uploaded CAD data.
    flatten?: boolean; // Optional Whether to flatten assemblies; defaults to false.
    yAxisIsUp?: boolean; // Optional If true, the y axis in the import maps to the z axis and z maps to -y. If false (default), the coordinates are unchanged.
    isModifiable?: boolean; // Optional Whether the imported data is modifiable (default) or not.
  },
): void
```

#### B.15.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `blobData` | `CADImportData` | 必填 | Reference to a blob element hosting uploaded CAD data. |
| `flatten` | `boolean` | 可选 | Optional Whether to flatten assemblies; defaults to false. |
| `yAxisIsUp` | `boolean` | 可选 | Optional If true, the y axis in the import maps to the z axis and z maps to -y. If false (default), the coordinates are unchanged. |
| `isModifiable` | `boolean` | 可选 | Optional Whether the imported data is modifiable (default) or not. |

#### B.15.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opImportForeign-Context-Id-map

## C. 曲面/曲线（14）

### C.1 `opBoundarySurface`  
Creates a boundary surface fitting two ordered sets of profiles.

```ts
opBoundarySurface(
  context: Context,
  id: Id,
  definition: {
    uProfileSubqueries: array; // An ordered array of two or fewer queries for the profiles in the u direction. These can be edges or wire bodies. EXAMPLE [ profileQuery1, profileQuery2 ]
    vProfileSubqueries?: array; // Optional An ordered array of two or fewer queries for the profiles in the v direction. These can be edges or wire bodies. EXAMPLE [ profileQuery1, profileQuery2 ]
    uDerivativeInfo?: array; // Optional An array of maps that contain shape constraints at start and end profiles. Each map entry is required to have a profileIndex that refers to the affected profile. Option...
    vDerivativeInfo?: array; // Optional An array of maps analogous to uDerivativeInfo, but for v profiles.
    showIsocurves?: boolean; // Optional Show graphical representation of a subset of isoparameteric curves on each face of the created boundary surface. Default false .
    curveCount?: number; // Optional When showIsocurves is true , the number of curves to draw in each direction of each face's grid. Default 10 .
    useProfileApproximation?: boolean; // Optional If true, the profiles will be reapproximated if it is likely to improve quality. Default is true.
  },
): void
```

#### C.1.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `uProfileSubqueries` | `array` | 必填 | An ordered array of two or fewer queries for the profiles in the u direction. These can be edges or wire bodies. EXAMPLE [ profileQuery1, profileQuery2 ] |
| `vProfileSubqueries` | `array` | 可选 | Optional An ordered array of two or fewer queries for the profiles in the v direction. These can be edges or wire bodies. EXAMPLE [ profileQuery1, profileQuery2 ] |
| `uDerivativeInfo` | `array` | 可选 | Optional An array of maps that contain shape constraints at start and end profiles. Each map entry is required to have a profileIndex that refers to the affected profile. Optional fields include a vector to match surface |
| `vDerivativeInfo` | `array` | 可选 | Optional An array of maps analogous to uDerivativeInfo, but for v profiles. |
| `showIsocurves` | `boolean` | 可选 | Optional Show graphical representation of a subset of isoparameteric curves on each face of the created boundary surface. Default false . |
| `curveCount` | `number` | 可选 | Optional When showIsocurves is true , the number of curves to draw in each direction of each face's grid. Default 10 . |
| `useProfileApproximation` | `boolean` | 可选 | Optional If true, the profiles will be reapproximated if it is likely to improve quality. Default is true. |

#### C.1.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opBoundarySurface-Context-Id-map

### C.2 `opFillSurface`  
Generates a surface body from supplied boundary and internal constraints. The boundaries are defined as edge queries for each continuity constraint. The internal constraints may be defined as a set of support vertices.

```ts
opFillSurface(
  context: Context,
  id: Id,
  definition: {
    edgesG0: Query; // The edges with position constraints.
    edgesG1: Query; // The edges with tangency constraints.
    edgesG2: Query; // The edges with curvature constraints.
    guideVertices: Query; // The vertices the resulting surface is expected to interpolate.
    showIsocurves?: boolean; // Optional Show graphical representation of a subset of isoparameteric curves of the created surface. Default false .
    curveCount?: number; // Optional When showIsocurves is true , the number of curves to draw in each direction of the grid. Default 10 .
  },
): void
```

#### C.2.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `edgesG0` | `Query` | 必填 | The edges with position constraints. |
| `edgesG1` | `Query` | 必填 | The edges with tangency constraints. |
| `edgesG2` | `Query` | 必填 | The edges with curvature constraints. |
| `guideVertices` | `Query` | 必填 | The vertices the resulting surface is expected to interpolate. |
| `showIsocurves` | `boolean` | 可选 | Optional Show graphical representation of a subset of isoparameteric curves of the created surface. Default false . |
| `curveCount` | `number` | 可选 | Optional When showIsocurves is true , the number of curves to draw in each direction of the grid. Default 10 . |

#### C.2.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opFillSurface-Context-Id-map

### C.3 `opConstrainedSurface`  
Creates a constrained surface from the points.

```ts
opConstrainedSurface(
  context: Context,
  id: Id,
  definition: {
    points: array; // An array of maps containing: point (Vector) : The position of the point we want the surface to pass through. normal (Vector) (Optional) : The direction of the normal of the surf...
    tolerance?: ValueWithUnits; // Optional The distance the surface is allowed to deviate from the given points. Default is 1e-6 meter .
    smooth?: boolean; // Optional If true, the surface will be optimized for smoothness. If false, it will be optimized for performance. Default is false .
    references?: Query; // Optional For Onshape internal use.
  },
): void
```

#### C.3.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `points` | `array` | 必填 | An array of maps containing: point (Vector) : The position of the point we want the surface to pass through. normal (Vector) (Optional) : The direction of the normal of the surface at this point. |
| `tolerance` | `ValueWithUnits` | 可选 | Optional The distance the surface is allowed to deviate from the given points. Default is 1e-6 meter . |
| `smooth` | `boolean` | 可选 | Optional If true, the surface will be optimized for smoothness. If false, it will be optimized for performance. Default is false . |
| `references` | `Query` | 可选 | Optional For Onshape internal use. |

#### C.3.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opConstrainedSurface-Context-Id-map

### C.4 `opRuledSurface`  
Creates a ruled surface along a set of paths. Direction of ruled surface is specified with either ruledDirection or angleFromFaces .

```ts
opRuledSurface(
  context: Context,
  id: Id,
  definition: {
    path: Query; // The edges that form the paths for the ruled surface.
    cornerType?: RuledSurfaceCornerType; // Optional How corners in the ruled surface are handled. Default is RuledSurfaceCornerType.SPUN .
    useCubicInterpolation?: boolean; // Optional Ruled surface will use a cubic interpolation if true . Otherwise, a linear interpolation will be used. Default is true .
    width: ValueWithUnits; // The width of the ruled surface.
    ruledSurfaceType: RuledSurfaceType; // Specifies how the ruled surface is constructed.
    ruledDirection: Vector; // Required if ruledSurfaceType is ALIGNED_WITH_VECTOR Ruled surface will be aligned with this vector.
    angle: ValueWithUnits; // The angle at which the ruled surface meets reference faces or ruledDirection . Default is 0 .
    referenceFaces: Query; // Required if ruledSurfaceType is ANGLE_FROM_FACE A set of faces from which to measure angleFromFaces .
    vertexOverrides: map;
    vertex: Query; // A vertex on the path where the override is applied.
    ruledDirection: Vector; // If specified, override will specify local direction of ruled surface along this vector.
    width: ValueWithUnits; // Required if ruledDirection != undefined or angleFromFaces != undefined Width of ruled surface at this override.
    angleFromFaces: ValueWithUnits; // If specified, override will specify direction as an angle to reference faces. This is only applicable if angleFromFaces is also specified at the top level.
    upToEntity: Query; // If specified, override will specify that ruled surface touches upToEntity at override.
    manipulatorPositions: map; // An array of positions for which local CoordSystem s will be returned.
    edge: Query; // One of the input edges.
    parameter: number; // A parameter on the edge.
  },
): void
```

#### C.4.1 参数说明（`definition` 字段）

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

#### C.4.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opRuledSurface-Context-Id-map

### C.5 `opFitSpline`  
Creates a 3D cubic spline curve through an array of 3D points.

```ts
opFitSpline(
  context: Context,
  id: Id,
  definition: {
    points: array; // An array of Vector s with length units for the spline to interpolate. If the first point is the same as the last point, the spline is closed. EXAMPLE [ vector( 1, 1, 1) * inch, ...
    parameters?: array; // Optional An array of doubles, parameters corresponding to the points.
    startDerivative?: Vector; // Optional A Vector with length units that specifies the derivative at the start of the resulting spline (according to the arcLengthParameterization set to false ).
    endDerivative?: Vector; // Optional A Vector with length units that specifies the derivative at the end of the resulting spline. Ignored if spline is closed.
    start2ndDerivative?: Vector; // Optional A Vector with length units that specifies the second derivative at the start of the resulting spline. Ignored if spline is closed, or if startDerivative is not defined
    end2ndDerivative?: Vector; // Optional A Vector with length units that specifies the second derivative at the end of the resulting spline. Ignored if spline is closed, or if endDerivative is not defined
    derivatives?: map; // Optional A map of derivatives at non-end points. Entries should be index : derivative , where index is an integer between 1 and size(points) - 2 and derivative is a Vector that ...
    hasTargetLength?: boolean; // Optional Whether the spline should attempt to match a target length. Default is false .
    targetLength?: ValueWithUnits; // Optional The target length of the resulting spline. Only used if hasTargetLength is true .
  },
): void
```

#### C.5.1 参数说明（`definition` 字段）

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

#### C.5.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opFitSpline-Context-Id-map

### C.6 `opCreateIsocline`  
Creates wires corresponding to the given faces 's isocline edges. Each isocline follows a path along a face with a constant angle in the (-90, 90) degree range (e.g., lines of latitude on a sphere). This angle is the face tangent plane's angle with respect to the direction with its sign determined by the dot product of direction and the face normal, and is analogous to the angle used in draft analysis. Depending on the face geometry, there may be zero, one, or multiple isoclines on each face.

```ts
opCreateIsocline(
  context: Context,
  id: Id,
  definition: {
    faces: Query; // The faces on which to imprint isoclines.
    direction: Vector; // A reference direction.
    angle: ValueWithUnits; // The isocline angle with respect to the direction in the (-90, 90) degree range.
  },
): void
```

#### C.6.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `faces` | `Query` | 必填 | The faces on which to imprint isoclines. |
| `direction` | `Vector` | 必填 | A reference direction. |
| `angle` | `ValueWithUnits` | 必填 | The isocline angle with respect to the direction in the (-90, 90) degree range. |

#### C.6.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opCreateIsocline-Context-Id-map

### C.7 `opCreateCurvesOnFace`  
Generates isoparametric curves of faces. That is, for each specified surface parameter value, creates a new wire body following the curve which keeps the surface parameter at that constant value.

```ts
opCreateCurvesOnFace(
  context: Context,
  id: Id,
  definition: {
    curveDefinition: array; // An array of CurveOnFaceDefinition s that describe group of curves per face.
    showCurves?: boolean; // Optional Whether to display isoparameteric curves in color in the preview.
    skipTrim?: boolean; // Optional Whether to skip trimming of curves by the face boundaries. Lines and arcs are always trimmed.
    useFaceParameter?: boolean; // Optional For Onshape internal use.
  },
): void
```

#### C.7.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `curveDefinition` | `array` | 必填 | An array of CurveOnFaceDefinition s that describe group of curves per face. |
| `showCurves` | `boolean` | 可选 | Optional Whether to display isoparameteric curves in color in the preview. |
| `skipTrim` | `boolean` | 可选 | Optional Whether to skip trimming of curves by the face boundaries. Lines and arcs are always trimmed. |
| `useFaceParameter` | `boolean` | 可选 | Optional For Onshape internal use. |

#### C.7.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opCreateCurvesOnFace-Context-Id-map

### C.8 `opCreateBSplineCurve`  
Generates a wire body given a BSplineCurve definition. The spline must have dimension of 3 and be G1-continuous.

```ts
opCreateBSplineCurve(
  context: Context,
  id: Id,
  definition: {
    bSplineCurve: BSplineCurve; // The definition of the spline.
  },
): void
```

#### C.8.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bSplineCurve` | `BSplineCurve` | 必填 | The definition of the spline. |

#### C.8.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opCreateBSplineCurve-Context-Id-map

### C.9 `opCreateBSplineSurface`  
Generates a sheet body given a BSplineSurface definition. The spline must have dimension of 3 and be G1-continuous.

```ts
opCreateBSplineSurface(
  context: Context,
  id: Id,
  definition: {
    bSplineSurface: BSplineSurface; // The definition of the spline surface.
    boundaryBSplineCurves?: array; // Optional An array of BSplineCurve s defined in the parameter space of bSplineSurface to use as the boundary of the created sheet body. The boundary must form a single closed loo...
    makeSolid?: boolean; // Optional When set to true , the operation will produce a solid instead of a sheet if the surface encloses a region. Default is false .
  },
): void
```

#### C.9.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bSplineSurface` | `BSplineSurface` | 必填 | The definition of the spline surface. |
| `boundaryBSplineCurves` | `array` | 可选 | Optional An array of BSplineCurve s defined in the parameter space of bSplineSurface to use as the boundary of the created sheet body. The boundary must form a single closed loop on the surface. The dimension of each cur |
| `makeSolid` | `boolean` | 可选 | Optional When set to true , the operation will produce a solid instead of a sheet if the surface encloses a region. Default is false . |

#### C.9.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opCreateBSplineSurface-Context-Id-map

### C.10 `opTessellatedLoft`  
Create a tessellated loft between two edge or vertex profiles.

```ts
opTessellatedLoft(
  context: Context,
  id: Id,
  definition: {
    profileSubqueries: array; // A two element array containing edge or vertex profiles to loft between.
    chordalTolerance: ValueWithUnits; // The maximum distance a chord can deviate from the path. Default is 0.005 meters
    connections?: array; // Optional An array of maps to define multiple profile alignments. Each connection map should contain: (1) connectionEntities query describing an array of vertices or edges (one p...
    modelParameters?: map; // Optional
    frontThickness: ValueWithUnits; // The front thickness of the sheet metal.
    backThickness: ValueWithUnits; // The back thickness of the sheet metal.
    bendRadius: ValueWithUnits; // The bend radius of the sheet metal.
  },
): void
```

#### C.10.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `profileSubqueries` | `array` | 必填 | A two element array containing edge or vertex profiles to loft between. |
| `chordalTolerance` | `ValueWithUnits` | 必填 | The maximum distance a chord can deviate from the path. Default is 0.005 meters |
| `connections` | `array` | 可选 | Optional An array of maps to define multiple profile alignments. Each connection map should contain: (1) connectionEntities query describing an array of vertices or edges (one per profile), (2) connectionEdges an array o |
| `modelParameters` | `map` | 可选 | Optional |
| `frontThickness` | `ValueWithUnits` | 必填 | The front thickness of the sheet metal. |
| `backThickness` | `ValueWithUnits` | 必填 | The back thickness of the sheet metal. |
| `bendRadius` | `ValueWithUnits` | 必填 | The bend radius of the sheet metal. |

#### C.10.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opTessellatedLoft-Context-Id-map

### C.11 `opDropCurve`  
Projects curves on a face.

```ts
opDropCurve(
  context: Context,
  id: Id,
  definition: {
    tools: Query; // The edges to project.
    targets: Query; // The faces/bodies the edges are to be projected onto.
    projectionType: ProjectionType; // Projection method.
    direction?: Vector; // Optional The direction in which to project the curve. Required if projectionType is ProjectionType.DIRECTION.
  },
): void
```

#### C.11.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `tools` | `Query` | 必填 | The edges to project. |
| `targets` | `Query` | 必填 | The faces/bodies the edges are to be projected onto. |
| `projectionType` | `ProjectionType` | 必填 | Projection method. |
| `direction` | `Vector` | 可选 | Optional The direction in which to project the curve. Required if projectionType is ProjectionType.DIRECTION. |

#### C.11.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opDropCurve-Context-Id-map

### C.12 `opExtractWires`  
Generates wire bodies from the supplied edges. If the edges are disjoint multiple wires will be returned. If the edges overlap or cross, or more than two meet at a point, the function will fail.

```ts
opExtractWires(
  context: Context,
  id: Id,
  definition: {
    edges: Query; // The edges to be extracted.
  },
): void
```

#### C.12.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `edges` | `Query` | 必填 | The edges to be extracted. |

#### C.12.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opExtractWires-Context-Id-map

### C.13 `opSplineThroughEdges`  
Creates a 3D spline curve representing a sequence of edges. The edges must form a tangent-continuous chain.

```ts
opSplineThroughEdges(
  context: Context,
  id: Id,
  definition: {
    edges: Query; // Edges to approximate.
  },
): void
```

#### C.13.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `edges` | `Query` | 必填 | Edges to approximate. |

#### C.13.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opSplineThroughEdges-Context-Id-map

### C.14 `opMoveCurveBoundary`  
Trims or extends a wire body to an entity or by a distance.

```ts
opMoveCurveBoundary(
  context: Context,
  id: Id,
  definition: {
    wires: Query; // The wire bodies to modify.
    moveBoundaryType?: MoveCurveBoundaryType; // Optional Whether to trim or extend. Default is TRIM .
    trimTo: Query; // Required if moveBoundaryType is TRIM . Single entity to trim wires to.
    endCondition?: CurveExtensionEndCondition; // Optional If moveBoundaryType is EXTEND defines whether to extend wires by a distance of to an entity. Default is BLIND .
    extensionDistance: ValueWithUnits; // Required if endCondition is BLIND Distance to extend wires .
    extendTo: Query; // Required if endCondition is BLIND Single entity to extend wires to.
    extensionShape?: CurveExtensionShape; // Optional Specifies how to transition into the curve extensions. Default is SOFT .
    helpPoint: Query; // Required if endCondition is BLIND Specifies vertex used to choose a solution. If this is not provided, the closest vertex to the bounding entity will be used.
    flipHeuristics?: boolean; // Optional If true , will trim or extend from the opposite end of wires . Default is false .
  },
): void
```

#### C.14.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `wires` | `Query` | 必填 | The wire bodies to modify. |
| `moveBoundaryType` | `MoveCurveBoundaryType` | 可选 | Optional Whether to trim or extend. Default is TRIM . |
| `trimTo` | `Query` | 条件：moveBoundaryType is TRIM | Required if moveBoundaryType is TRIM . Single entity to trim wires to. |
| `endCondition` | `CurveExtensionEndCondition` | 可选 | Optional If moveBoundaryType is EXTEND defines whether to extend wires by a distance of to an entity. Default is BLIND . |
| `extensionDistance` | `ValueWithUnits` | 条件：endCondition is BLIND Distance to extend wires | Required if endCondition is BLIND Distance to extend wires . |
| `extendTo` | `Query` | 条件：endCondition is BLIND Single entity to extend wires to | Required if endCondition is BLIND Single entity to extend wires to. |
| `extensionShape` | `CurveExtensionShape` | 可选 | Optional Specifies how to transition into the curve extensions. Default is SOFT . |
| `helpPoint` | `Query` | 条件：endCondition is BLIND Specifies vertex used to choose a solution | Required if endCondition is BLIND Specifies vertex used to choose a solution. If this is not provided, the closest vertex to the bounding entity will be used. |
| `flipHeuristics` | `boolean` | 可选 | Optional If true , will trim or extend from the opposite end of wires . Default is false . |

#### C.14.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opMoveCurveBoundary-Context-Id-map

## D. 拓扑/分割（7）

### D.1 `opIntersectFaces`  
Intersect two faces, creating curves appropriately.

```ts
opIntersectFaces(
  context: Context,
  id: Id,
  definition: {
    tools: Query; // First array of faces to intersect.
    targets: Query; // Second array of faces to intersect.
  },
): void
```

#### D.1.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `tools` | `Query` | 必填 | First array of faces to intersect. |
| `targets` | `Query` | 必填 | Second array of faces to intersect. |

#### D.1.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opIntersectFaces-Context-Id-map

### D.2 `opSplitByIsocline`  
Split the given faces by isocline edges. Each isocline follows a path along a face with a constant angle in the (-90, 90) degree range (e.g., lines of latitude on a sphere). This angle is the face tangent plane's angle with respect to the direction with its sign determined by the dot product of direction and the face normal, and is analogous to the angle used in draft analysis. Depending on the face geometry, there may be zero, one, or multiple isoclines on each face. The isocline edges are created as new edges which split the provided faces . The resulting faces are either steep (i.e., the angle is less than the input angle ) or non-steep. To instead leave the original faces intact, you can first extract the faces with opExtractSurface(), and create isoclines on the resulting surfaces. The isocline edges can be queried for with qCreatedBy . The split orientation is consistent such that the non-steep faces are always in "front" of the split, and can be reliably queried for with qSplitBy :

```ts
opSplitByIsocline(
  context: Context,
  id: Id,
  definition: {
    faces: Query; // The faces on which to imprint isoclines.
    direction: Vector; // A reference direction.
    angle: ValueWithUnits; // The isocline angle with respect to the direction in the (-90, 90) degree range.
  },
): void
```

#### D.2.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `faces` | `Query` | 必填 | The faces on which to imprint isoclines. |
| `direction` | `Vector` | 必填 | A reference direction. |
| `angle` | `ValueWithUnits` | 必填 | The isocline angle with respect to the direction in the (-90, 90) degree range. |

#### D.2.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opSplitByIsocline-Context-Id-map

### D.3 `opSplitBySelfShadow`  
Splits the faces of the given bodies into visible and invisible regions with respect to the given viewDirection , creating shadow curves as necessary. A shadow curve represents the transition of one face from visible to invisible. Depending on the geometry, there may be zero, one, or more shadow curves per face. The shadow curve edges are created as new edges which split the faces of the provided bodies . Each of the resulting faces is wholly visible or wholly invisible. Edge-on faces are considered invisible. The shadow curve edges can be queried for with qCreatedBy . The split orientation is consistent such that the visible faces are always in "front" of the split, and can be reliably queried for with qSplitBy :

```ts
opSplitBySelfShadow(
  context: Context,
  id: Id,
  definition: {
    bodies: Query; // The bodies which cast shadows and on which to imprint shadow curves.
    viewDirection: Vector; // The viewing direction.
  },
): void
```

#### D.3.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bodies` | `Query` | 必填 | The bodies which cast shadows and on which to imprint shadow curves. |
| `viewDirection` | `Vector` | 必填 | The viewing direction. |

#### D.3.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opSplitBySelfShadow-Context-Id-map

### D.4 `opSplitEdges`  
Splits an array of edges with an entity or at specified parameters.

```ts
opSplitEdges(
  context: Context,
  id: Id,
  definition: {
    edges: Query; // Edges to split.
    parameters: array; // An array of array of parameters. Each edge gets split at the parameter values at the matching index in this array.
    splittingSurface: Query; // A sheet body, a construction plane or a face to cut with. Can be either a Query or a Plane . Either splittingSurface or parameters must be specified but not both.
    arcLengthParameterization?: boolean; // Optional If true (default), the parameter returned for edges measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-calculate paramet...
  },
): void
```

#### D.4.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `edges` | `Query` | 必填 | Edges to split. |
| `parameters` | `array` | 必填 | An array of array of parameters. Each edge gets split at the parameter values at the matching index in this array. |
| `splittingSurface` | `Query` | 必填 | A sheet body, a construction plane or a face to cut with. Can be either a Query or a Plane . Either splittingSurface or parameters must be specified but not both. |
| `arcLengthParameterization` | `boolean` | 可选 | Optional If true (default), the parameter returned for edges measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-calculate parameterization. Default is true . |

#### D.4.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opSplitEdges-Context-Id-map

### D.5 `opSplitFace`  
Split faces with the given edges or faces. Returns an array of edges where the faces intersect. This includes already existing edges as well as edges that were created by opSplitFace.

```ts
opSplitFace(
  context: Context,
  id: Id,
  definition: {
    faceTargets: Query; // The faces to split.
    edgeTools?: Query; // Optional The edges to cut with.
    projectionType?: ProjectionType; // Optional Edge projection method. Default is ProjectionType.NORMAL_TO_TARGET
    direction: Vector; // Required if edgeTools are present and projectionType is ProjectionType.DIRECTION . The projection direction.
    faceTools?: Query; // Optional The faces to cut with.
    bodyTools?: Query; // Optional The sheet or wire bodies to cut with.
    keepToolSurfaces?: boolean; // Optional If true , the bodyTools do not get consumed by the operation. Default is true .
    planeTools?: Query; // Optional These planar faces are treated as infinite, rather than bounded to the face extents.
    extendToCompletion?: boolean; // Optional if true , imprinted edges are extended to complete split of faces. Default is false .
    mutualImprint?: boolean; // Optional if true and only bodyTools are supplied target faces are used to split faces of bodyTools . Default is false .
    ownExistingImprints?: boolean; // Optional If true , already existing edges where the faces intersect are treated as created by this operation. Default is false .
  },
): void
```

#### D.5.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `faceTargets` | `Query` | 必填 | The faces to split. |
| `edgeTools` | `Query` | 可选 | Optional The edges to cut with. |
| `projectionType` | `ProjectionType` | 可选 | Optional Edge projection method. Default is ProjectionType.NORMAL_TO_TARGET |
| `direction` | `Vector` | 条件：edgeTools are present and projectionType is ProjectionType | Required if edgeTools are present and projectionType is ProjectionType.DIRECTION . The projection direction. |
| `faceTools` | `Query` | 可选 | Optional The faces to cut with. |
| `bodyTools` | `Query` | 可选 | Optional The sheet or wire bodies to cut with. |
| `keepToolSurfaces` | `boolean` | 可选 | Optional If true , the bodyTools do not get consumed by the operation. Default is true . |
| `planeTools` | `Query` | 可选 | Optional These planar faces are treated as infinite, rather than bounded to the face extents. |
| `extendToCompletion` | `boolean` | 可选 | Optional if true , imprinted edges are extended to complete split of faces. Default is false . |
| `mutualImprint` | `boolean` | 可选 | Optional if true and only bodyTools are supplied target faces are used to split faces of bodyTools . Default is false . |
| `ownExistingImprints` | `boolean` | 可选 | Optional If true , already existing edges where the faces intersect are treated as created by this operation. Default is false . |

#### D.5.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opSplitFace-Context-Id-map

### D.6 `opFlipOrientation`  
Reverses the orientation of sheet bodies.

```ts
opFlipOrientation(
  context: Context,
  id: Id,
  definition: {
    bodies: Query; // Sheet bodies whose orientation should be flipped.
  },
): void
```

#### D.6.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `bodies` | `Query` | 必填 | Sheet bodies whose orientation should be flipped. |

#### D.6.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opFlipOrientation-Context-Id-map

### D.7 `opMergeContexts`  
Bring all of the information from contextFrom into context . This is used, for example, for the Derived feature.

```ts
opMergeContexts(
  context: Context,
  id: Id,
  definition: {
    context: Context; // The target context.
    contextFrom: Context; // The source context. It is rendered unusable by this operation. EXAMPLE MyPartStudio::build()
    trackThroughMerge?: array; // Optional Array of queries to map evaluation result in contextFrom to context post-merge
  },
): void
```

#### D.7.1 参数说明（`definition` 字段）

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `context` | `Context` | 必填 | The target context. |
| `contextFrom` | `Context` | 必填 | The source context. It is rendered unusable by this operation. EXAMPLE MyPartStudio::build() |
| `trackThroughMerge` | `array` | 可选 | Optional Array of queries to map evaluation result in contextFrom to context post-merge |

#### D.7.2 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#opMergeContexts-Context-Id-map

---

> 生成命令：`node _local-dev/onshape-spec/build-op-layer-doc.cjs`。
> 修改 `functions.json` 后重新生成；不要手工编辑本文件。
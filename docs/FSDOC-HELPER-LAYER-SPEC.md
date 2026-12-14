# FsDoc helper 层函数规范（查询/求值/校验/工具）

| 项目 | 内容 |
|---|---|
| 版本 | v0.1（由 FsDoc 生成） |
| 日期 | 2026-12-01 |
| 范围 | **409 个函数** |
| 数据源 | `docs/reference/onshape/functions.json` |
| 定位 | helper 不是建模命令，而是 FeatureScript 实现里使用的查询、求值、类型检查、参数/属性工具。 |

## 0. 读法

- 每个函数包含：语义描述、函数签名、参数说明、返回值、来源。
- feature 层签名用 TypeScript 风格，`definition` 字段和返回类型写在签名里；helper/other 保留 FsDoc 原始签名。
- `?` = 可选；注释/必填列里的 `Required if ...` = 条件必填。

## 1. 分组统计

| 组 | 数量 |
|---|---:|
| q | 94 |
| can | 57 |
| is | 47 |
| get | 45 |
| ev | 44 |
| set | 21 |
| add | 14 |
| make | 14 |
| tolerant | 9 |
| define | 7 |
| verify | 7 |
| table | 6 |
| create | 5 |
| new | 5 |
| plane | 5 |
| box | 4 |
| f | 4 |
| lookup | 4 |
| start | 4 |
| transform | 4 |
| all | 3 |
| boolean | 3 |
| hole | 3 |
| **合计** | **409** |

## q（94）

### `qActiveSheetMetalFilter`  
A query for all entities in queryToFilter belonging to an active sheet metal part.

```text
qActiveSheetMetalFilter(queryToFilter is Query , activeSheetMetal is ActiveSheetMetal )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qActiveSheetMetalFilter-Query-ActiveSheetMetal

### `qAdjacent`  
A query for entities that are adjacent to the given seed entities.

```text
qAdjacent(seed is Query , adjacencyType is AdjacencyType , entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `seed` | `Query` | 顶层 | One or more entities whose adjacent neighbors are queried. The result does not include the original seed entities (unless they are adjacent to other seed entities) |
| `adjacencyType` | `AdjacencyType` | 顶层 | EXAMPLE AdjacencyType.VERTEX will return entities that share at least a vertex with the seed entities. EXAMPLE AdjacencyType.EDGE will return entities that share at least an edge with the seed entities. For example, qAdj |
| `entityType` | `EntityType` | 顶层 | Optional The type of resulting entities |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAdjacent-Query-AdjacencyType-EntityType

### `qAllModifiableSolidBodies`  
A query for all modifiable solid bodies, including mesh-containing bodies.

```text
qAllModifiableSolidBodies()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAllModifiableSolidBodies

### `qAllModifiableSolidBodiesNoMesh`  
A query for all solid bodies that do not have mesh geometry or in context geometry, i.e. every non-mesh-containing part displayed in the Part Studio's "Parts" list.

```text
qAllModifiableSolidBodiesNoMesh()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAllModifiableSolidBodiesNoMesh

### `qAllNonMeshSolidBodies`  
A query for all solid bodies that do not have mesh geometry.

```text
qAllNonMeshSolidBodies()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAllNonMeshSolidBodies

### `qAllSolidBodies`  
A query for all solid bodies.

```text
qAllSolidBodies()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAllSolidBodies

### `qAttributeFilter`  
Note: This query is used only for legacy unnamed attributes, which are still supported but no longer reccommended. See the Attributes module for details.

```text
qAttributeFilter(queryToFilter is Query , attributePattern)
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `attributePattern` | — | 顶层 | Will only resolve to queries whose legacy unnamed attributes match the type (and possibly the values) of this pattern. If attributePattern has a type tag, will only match attributes with that same type tag. EXAMPLE {} as |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAttributeFilter-Query-

### `qAttributeQuery`  
Note: This query is used only for legacy unnamed attributes, which are still supported but no longer reccommended. See the Attributes module for details.

```text
qAttributeQuery(attributePattern)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAttributeQuery-

### `qAxis`  
A query that filters edges and faces into axis-symmetric ones (lines, circles, cylinders, cones, tori, revolved, mate connectors) that have the given axis. The sign of the axis direction does not matter.

```text
qAxis(queryToFilter is Query , axis is Line )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qAxis-Query-Line

### `qBodiesWithBodyPurpose`  
Query for all bodies marked with a body purpose attribute equal to purpose

```text
qBodiesWithBodyPurpose(attributeName is string , purpose is PartPurpose )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qBodiesWithBodyPurpose-string-PartPurpose

### `qBodiesWithFormAttribute`  
Query for all bodies marked with a FormAttribute and value exactly equal to attribute

```text
qBodiesWithFormAttribute(attribute is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qBodiesWithFormAttribute-string

### `qBodiesWithFormAttributes`  
Query for all bodies in queryToFilter marked with a FormAttribute and value exactly equal to one of the attributes

```text
qBodiesWithFormAttributes(queryToFilter is Query , attributes is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qBodiesWithFormAttributes-Query-array

### `qBodyType`  
A query for all entities in queryToFilter which are bodies of the a specified BodyType , or are owned by bodies with the specified BodyType

```text
qBodyType(queryToFilter is Query , bodyType is BodyType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qBodyType-Query-BodyType

### `qCapEntity`  
A query for start/end cap vertex, edge, and face entities created by featureId . Cap entities are produced by extrude, revolve, sweep, loft and thicken features

```text
qCapEntity(featureId is Id , capType is CapType , entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Optional |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qCapEntity-Id-CapType-EntityType

### `qClosestTo`  
A query for the entity in queryToFilter closest to a point.

```text
qClosestTo(queryToFilter is Query , point is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `point` | `Vector` | 顶层 | A position vector for the point to find entities closest to. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qClosestTo-Query-Vector

### `qCoincidesWithPlane`  
A query for all entities (bodies, faces, edges, or points) in queryToFilter coinciding with a specified infinite plane.

```text
qCoincidesWithPlane(queryToFilter is Query , plane is Plane )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `plane` | `Plane` | 顶层 | EXAMPLE plane(vector(0, 0, 0) * meter, vector(0, 0, 1)) |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qCoincidesWithPlane-Query-Plane

### `qCompositePartsContaining`  
A query for each composite part containing bodies .

```text
qCompositePartsContaining(bodies is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qCompositePartsContaining-Query

### `qCompositePartTypeFilter`  
A query for all bodies in queryToFilter which are either open or closed composite parts, depending on the second parameter.

```text
qCompositePartTypeFilter(queryToFilter is Query , compositePartType is CompositePartType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qCompositePartTypeFilter-Query-CompositePartType

### `qConcaveConnectedFaces`  
A query for a set of faces connected to seed via concave edges, flood-filling across any number of concave edges.

```text
qConcaveConnectedFaces(seed is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qConcaveConnectedFaces-Query

### `qConstructionFilter`  
A query for all construction entities or all non-construction entities in queryToFilter .

```text
qConstructionFilter(queryToFilter is Query , constructionFilter is ConstructionObject )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qConstructionFilter-Query-ConstructionObject

### `qConsumed`  
A query for all entities in queryToFilter which are consumed by any closed composite part, or all entities of queryToFilter which are not consumed by any closed composite part.

```text
qConsumed(queryToFilter is Query , consumed is Consumed )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qConsumed-Query-Consumed

### `qContainedInCompositeParts`  
A query for each part contained in compositeParts .

```text
qContainedInCompositeParts(compositeParts is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qContainedInCompositeParts-Query

### `qContainsPoint`  
A query for all entities (bodies, faces, edges, or points) in queryToFilter containing a specified point.

```text
qContainsPoint(queryToFilter is Query , point is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `point` | `Vector` | 顶层 | A 3D point, in world space. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qContainsPoint-Query-Vector

### `qConvexConnectedFaces`  
A query for a set of faces connected to seed via convex edges, flood-filling across any number of convex edges.

```text
qConvexConnectedFaces(seed is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qConvexConnectedFaces-Query

### `qCorrespondingInFlat`  
A query for entities in sheet metal flattened body corresponding to any entitiesInFolded which are part of 3D sheet metal bodies

```text
qCorrespondingInFlat(entitiesInFolded is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qCorrespondingInFlat-Query

### `qCreatedBy`  
A query for all the entities created by a feature or operation. The feature is given by its feature id, which was passed into the the operation function in order to create the feature.

```text
qCreatedBy(featureId is Id , entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `featureId` | `Id` | 顶层 | The Id of the specified feature. EXAMPLE id + "extrude1" |
| `entityType` | `EntityType` | 顶层 | Optional |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qCreatedBy-Id-EntityType

### `qDefaultBodies`  
A query for all default created bodies in a context, that is, the top, right, front planes and the origin point.

```text
qDefaultBodies()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qDefaultBodies

### `qDependency`  
A query for the true dependency of the given dependentEntities . For instance, the true dependency of the extruded body will be the face or sketch edges of the profile from which it is extruded.

```text
qDependency(dependentEntities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qDependency-Query

### `qEdgeAdjacent`  
Deprecated: Use qAdjacent with AdjacencyType.EDGE

```text
qEdgeAdjacent(query is Query , entityType is EntityType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qEdgeAdjacent-Query-EntityType

### `qEdgeConvexityTypeFilter`  
A query that filters given edges by convexity.

```text
qEdgeConvexityTypeFilter(queryToFilter is Query , edgeconvexitytype is EdgeConvexityType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qEdgeConvexityTypeFilter-Query-EdgeConvexityType

### `qEdgeTopologyFilter`  
A query for edges in a queryToFilter which match a given EdgeTopology .

```text
qEdgeTopologyFilter(queryToFilter is Query , edgeTopologyType is EdgeTopology )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qEdgeTopologyFilter-Query-EdgeTopology

### `qEdgeVertex`  
A query for the start or end vertices of edges.

```text
qEdgeVertex(edgeQuery is Query , atStart is boolean )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qEdgeVertex-Query-boolean

### `qEntityFilter`  
A query for entities in a queryToFilter which match a given EntityType .

```text
qEntityFilter(queryToFilter is Query , entityType is EntityType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qEntityFilter-Query-EntityType

### `qEverything`  
A query for all entities of a specified EntityType in the context.

```text
qEverything(entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Optional |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qEverything-EntityType

### `qFaceOrEdgeBoundedFaces`  
Given a seed face and bounding entities, matches all adjacent faces inside the bounding entities, expanding from the seed face.

```text
qFaceOrEdgeBoundedFaces(faceAndBoundingEntities is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `faceAndBoundingEntities` | `Query` | 顶层 | A Query for the seed face, followed by any boundary faces or edges. The seed face must be first, so a qUnion should be used to guarantee the order. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qFaceOrEdgeBoundedFaces-Query

### `qFacesParallelToDirection`  
A query for all faces in queryToFilter that are parallel to the given direction vector e.g. if it is a planar face, the plane normal is perpendicular to direction if it is a cylindrical face, the axis is parallel to direction if it is an extruded face, the extrude direction is parallel to direction

```text
qFacesParallelToDirection(queryToFilter is Query , direction is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qFacesParallelToDirection-Query-Vector

### `qFarthestAlong`  
A query for the entity in queryToFilter farthest along a direction in world space. In the case of a tie, resolves to all entities within TOLERANCE.zeroLength of being the farthest.

```text
qFarthestAlong(queryToFilter is Query , direction is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `direction` | `Vector` | 顶层 | A vector for the direction to find the entity farthest away. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qFarthestAlong-Query-Vector

### `qFilletFaces`  
A query for fillet faces of radius equal to, less than or equal to, or greater than or equal to the input faces. If facesToCompareTo does not match one or more fillet faces, the resulting query will not match any faces. Will find the fillet radius from each face and compare to find faces of all fillets on that body that satisfy the compareType.

```text
qFilletFaces(facesToCompareTo is Query , compareType is CompareType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qFilletFaces-Query-CompareType

### `qFlattenedCompositeParts`  
A query for non-composite entities in entities and constituents of composite parts in entities .

```text
qFlattenedCompositeParts(entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qFlattenedCompositeParts-Query

### `qFrameAuxiliaryParts`  
Query for all bodies with a FrameAuxiliaryPartAttribute .

```text
qFrameAuxiliaryParts(context is Context )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qFrameAuxiliaryParts-Context

### `qFrontPlane`  
A query for the front plane.

```text
qFrontPlane(entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Specify type FACE or BODY . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qFrontPlane-EntityType

### `qGeometry`  
A query for all entities in queryToFilter with a specified GeometryType .

```text
qGeometry(queryToFilter is Query , geometryType is GeometryType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qGeometry-Query-GeometryType

### `qHasAttribute`  
Query for all entities marked with an attribute with name name

```text
qHasAttribute(name is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qHasAttribute-string

### `qHasAttributeWithValue`  
Query for all entities marked with an attribute with name name and value exactly equal to value

```text
qHasAttributeWithValue(name is string , value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qHasAttributeWithValue-string-

### `qHasAttributeWithValueMatching`  
Query for all entities marked with an attribute with name name and a map value matching every key-value pair in the provided attributePattern map.

```text
qHasAttributeWithValueMatching(name is string , attributePattern is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `attributePattern` | `map` | 顶层 | EXAMPLE { "key1" : valueToMatch, } |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qHasAttributeWithValueMatching-string-map

### `qHoleFaces`  
Given a single face inside a hole or hole-like geometry, returns all faces of that hole.

```text
qHoleFaces(seed is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `seed` | `Query` | 顶层 | A query for a single face inside the hole. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qHoleFaces-Query

### `qInFrontOfPlane`  
A query for all entities (bodies, faces, edges, or points) in queryToFilter in front of a specified infinite plane. Entities intersecting the plane will not be resolved. Only entities completely on one side or coincident with the plane will be selected. Use flip(plane) to query entities on the other side of the plane. For example, for the XY plane through the origin with the normal (0, 0, 1), qInFrontOfPlane will resolve the vertices (1, 1, 0) and (1, 1, 1) but not the vertex (1, 1, -1).

```text
qInFrontOfPlane(queryToFilter is Query , plane is Plane )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `plane` | `Plane` | 顶层 | EXAMPLE plane(vector(0, 0, 0) * meter, vector(0, 0, 1)) |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qInFrontOfPlane-Query-Plane

### `qIntersection`  
A query for entities which match all of a list of queries. qIntersection preserves the order of the first subquery.

```text
qIntersection(subqueries is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qIntersection-array

### `qIntersectsLine`  
A query for all entities (bodies, faces, edges, or points) in queryToFilter touching a specified infinite line.

```text
qIntersectsLine(queryToFilter is Query , line is Line )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qIntersectsLine-Query-Line

### `qIntersectsPlane`  
A query for all entities (bodies, faces, edges, or points) in queryToFilter touching a specified infinite plane.

```text
qIntersectsPlane(queryToFilter is Query , plane is Plane )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `plane` | `Plane` | 顶层 | EXAMPLE plane(vector(0, 0, 0) * meter, vector(0, 0, 1)) |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qIntersectsPlane-Query-Plane

### `qLaminarDependency`  
A query for the true dependency of the given dependentEntities , specifically for use with wire edges that have been created from laminar edges. If the immediate dependency is not laminar then it will track back until it reaches a laminar dependency (if there is one).

```text
qLaminarDependency(dependentEntities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qLaminarDependency-Query

### `qLargest`  
A query to find the largest entity (by length, area, or volume) in queryToFilter .

```text
qLargest(queryToFilter is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qLargest-Query

### `qLoopBoundedFaces`  
Given a face and an edge, query for all faces bounded by the given face, on the side of the given edge.

```text
qLoopBoundedFaces(faceAndEdge is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `faceAndEdge` | `Query` | 顶层 | Should match a face and an edge. If multiple faces and edges match, used the first face and the first edge. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qLoopBoundedFaces-Query

### `qLoopEdges`  
A query for a set of edges defining a loop. If the seed has laminar edges, this query will extend to include all laminar loops that contain any seed edges. If the seed has faces, the result will include the loops forming the outer boundary of the joined faces.

```text
qLoopEdges(seed is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qLoopEdges-Query

### `qMatching`  
Matches any faces or edges within owner bodies of entities in referenceEntities which are geometrically identical (same size and shape) to the face or edge in referenceEntities .

```text
qMatching(referenceEntities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qMatching-Query

### `qMateConnectorsOfParts`  
A query for all mate connectors owned by parts .

```text
qMateConnectorsOfParts(parts is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qMateConnectorsOfParts-Query

### `qMeshGeometryFilter`  
A query for all mesh entities or all non-mesh entities in queryToFilter .

```text
qMeshGeometryFilter(queryToFilter is Query , meshGeometryFilter is MeshGeometry )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qMeshGeometryFilter-Query-MeshGeometry

### `qModifiableEntityFilter`  
A query for all modifiable entities in queryToFilter .

```text
qModifiableEntityFilter(queryToFilter is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qModifiableEntityFilter-Query

### `qNonCapEntity`  
A query for vertex, edge, and face entities created by featureId that are not cap entities. Cap entities are produced by extrude, revolve, sweep, loft and thicken features

```text
qNonCapEntity(featureId is Id , entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Optional |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qNonCapEntity-Id-EntityType

### `qNothing`  
An empty query, which does not resolve to any entities.

```text
qNothing()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qNothing

### `qNthElement`  
A query for one entity in queryToFilter at a specified index. The order of entities resolved by a query is deterministic but arbitrary.

```text
qNthElement(queryToFilter is Query , n is number )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `queryToFilter` | `Query` | 顶层 | A query which resolves to at least n+1 entities |
| `n` | `number` | 顶层 | Zero-based index of entity in queryToFilter . EXAMPLE 0 indicates the first entity EXAMPLE -1 indicates the last entity |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qNthElement-Query-number

### `qOpHoleFace`  
A query for the hole faces created by an opHole operation.

```text
qOpHoleFace(featureId is Id , filters is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `featureId` | `Id` | 顶层 | The Id of the specified operation. EXAMPLE id + "hole1" |
| `filters` | `map` | 顶层 |  |
| `name` | `string` | 子字段 | Optional Filter the query for faces with a given name. See faceNames field of HoleDefinition . |
| `identity` | `Query` | 子字段 | Optional Filter the query for the hole associated with the given identity entity. See identities parameter of opHole . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qOpHoleFace-Id-map

### `qOpHoleProfile`  
A query for the profile edges or vertices created by an opHole operation.

```text
qOpHoleProfile(featureId is Id , filters is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `featureId` | `Id` | 顶层 | The Id of the specified operation. EXAMPLE id + "hole1" |
| `filters` | `map` | 顶层 |  |
| `name` | `string` | 子字段 | Optional Filter the query for profiles with a given name. See name field of HoleProfile . |
| `identity` | `Query` | 子字段 | Optional Filter the query for the hole associated with the given identity entity. See identities parameter of opHole . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qOpHoleProfile-Id-map

### `qOrigin`  
A query for the origin point.

```text
qOrigin(entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Specify type VERTEX or BODY . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qOrigin-EntityType

### `qOwnedByBody`  
A query for all of the entities (faces, vertices, edges, and bodies) in a context which belong to a specified body or bodies.

```text
qOwnedByBody(body is Query , entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Optional |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qOwnedByBody-Query-EntityType

### `qOwnerBody`  
A query for each body that any of the given entities belong to.

```text
qOwnerBody(entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qOwnerBody-Query

### `qParallelEdges`  
A query for all linear edges in queryToFilter which are parallel (or anti-parallel) to the given direction .

```text
qParallelEdges(queryToFilter is Query , direction is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qParallelEdges-Query-Vector

### `qParallelPlanes`  
A query for all planar face entities that are parallel to the referencePlane .

```text
qParallelPlanes(queryToFilter is Query , referencePlane is Plane , allowAntiparallel is boolean )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `referencePlane` | `Plane` | 顶层 | The plane to reference when checking for parallelism. |
| `allowAntiparallel` | `boolean` | 顶层 | Whether to also return entities that are antiparallel. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qParallelPlanes-Query-Plane-boolean

### `qPartsAttachedTo`  
A query for parts to which sheetMetalEntities are attached (e.g. sheet metal bend line entities are attached to a flattened sheet metal part)

```text
qPartsAttachedTo(sheetMetalEntities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qPartsAttachedTo-Query

### `qPatternInstances`  
A query for entities created by a specific instance or instances of an opPattern operation.

```text
qPatternInstances(featureId is Id , instanceNames is array , entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `featureId` | `Id` | 顶层 | The Id of the specified feature. EXAMPLE id + "pattern1" |
| `instanceNames` | `array` | 顶层 | The names of the instances to query for, a subset of the instanceNames passed into the opPattern operation. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qPatternInstances-Id-array-EntityType

### `qPlanesParallelToDirection`  
A query for all planar faces in queryToFilter that are parallel to the given direction vector (i.e., the plane normal is perpendicular to direction ).

```text
qPlanesParallelToDirection(queryToFilter is Query , direction is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qPlanesParallelToDirection-Query-Vector

### `qRightPlane`  
A query for the right plane.

```text
qRightPlane(entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Specify type FACE or BODY . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qRightPlane-EntityType

### `qRoutingCurveStartVertex`  
Query for the wire vertex (if any) marked as the routing curve's first specified point.

```text
qRoutingCurveStartVertex(wireBody is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qRoutingCurveStartVertex-Query

### `qRoutingCurveWithTable`  
Query for wire bodies that have a routing curve table attribute.

```text
qRoutingCurveWithTable(wireBody is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qRoutingCurveWithTable-Query

### `qSheetMetalFlatFilter`  
A query for all entities in queryToFilter belonging to a flattened sheet metal part.

```text
qSheetMetalFlatFilter(queryToFilter is Query , filterFlat is SMFlatType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSheetMetalFlatFilter-Query-SMFlatType

### `qSheetMetalFormFilter`  
A query for all entities in queryToFilter that are artifacts of a sheet metal form feature on flat pattern.

```text
qSheetMetalFormFilter(queryToFilter is Query , filterForm is SMFormType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSheetMetalFormFilter-Query-SMFormType

### `qSketchFilter`  
A query for all sketch entities, or all non-sketch entities in queryToFilter .

```text
qSketchFilter(queryToFilter is Query , sketchObjectFilter is SketchObject )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSketchFilter-Query-SketchObject

### `qSketchRegion`  
A query for all fully enclosed, 2D regions created by a sketch.

```text
qSketchRegion(featureId is Id , filterInnerLoops is boolean )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `featureId` | `Id` | 顶层 | The feature id of the Sketch being queried. |
| `filterInnerLoops` | `boolean` | 顶层 | Optional Specifies whether to exclude sketch regions fully contained in other sketch regions. A region whose border has a vertex or edge on the outside boundary is not considered "contained." Default is false. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSketchRegion-Id-boolean

### `qSmallest`  
A query to find the smallest entity (by length, area, or volume) in queryToFilter .

```text
qSmallest(queryToFilter is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSmallest-Query

### `qSMApplicationTypeFilter`  
A query for entities in queryToFilter which belong to a sheet metal model of the given SMApplicationType .

```text
qSMApplicationTypeFilter(queryToFilter is Query , smApplicationType is SMApplicationType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSMApplicationTypeFilter-Query-SMApplicationType

### `qSMDefinitionEntityFilter`  
A query for sheet metal definition entities in a queryToFilter which match a given EntityType .

```text
qSMDefinitionEntityFilter(queryToFilter is Query , entityType is EntityType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSMDefinitionEntityFilter-Query-EntityType

### `qSMFlatFilter`  
Deprecated: Use qSheetMetalFlatFilter

```text
qSMFlatFilter(subquery is Query , filterFlat is SMFlatType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSMFlatFilter-Query-SMFlatType

### `qSourceMesh`  
A query for each mesh element that any selectedMeshVertices belong to. selectedMeshVertices should be the point bodies created when a user selects a mesh vertex. Mesh vertices which have not been selected cannot be queried in FeatureScript

```text
qSourceMesh(selectedMeshVertices is Query , entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `selectedMeshVertices` | `Query` | 顶层 | One or more mesh vertices whose owning elements are queried. |
| `entityType` | `EntityType` | 顶层 | The type of resulting entities. Can be EntityType.BODY, EntityType.FACE or EntityType.EDGE. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSourceMesh-Query-EntityType

### `qSplitBy`  
Given the id of a split feature, get entities of a given EntityType on the front or the back side of the split. For a split by face or part, the front denotes the body in the direction of the split tool's surface normal, and the back denotes the body opposite the normal. For a split by isocline, the front denotes non-steep faces and edges, and the back denotes steep entities.

```text
qSplitBy(featureId is Id , entityType, backBody is boolean )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `featureId` | `Id` | 顶层 | EXAMPLE id + "split1" |
| `backBody` | `boolean` | 顶层 | EXAMPLE false indicates the entities in the front. EXAMPLE true indicates the entities in the back. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSplitBy-Id--boolean

### `qSubtraction`  
A query for entities which match query1 , but do not match query2 . qSubtraction preserves the order of query1 .

```text
qSubtraction(query1 is Query , query2 is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSubtraction-Query-Query

### `qSymmetricDifference`  
A query for entities which match either query1 or query2 , but not both.

```text
qSymmetricDifference(query1 is Query , query2 is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qSymmetricDifference-Query-Query

### `qTangentConnectedEdges`  
A query for a chain of tangent edges connected to seed via tangent vertices, chaining across any number of tangent vertices.

```text
qTangentConnectedEdges(seed is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qTangentConnectedEdges-Query

### `qTangentConnectedFaces`  
A query for a set of faces connected to seed via tangent edges, flood-filling across any number of tangent edges.

```text
qTangentConnectedFaces(seed is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qTangentConnectedFaces-Query

### `qToleranceFilter`  
（无描述）

```text
qToleranceFilter(queryToFilter is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qToleranceFilter-Query

### `qTopPlane`  
A query for the top plane.

```text
qTopPlane(entityType is EntityType )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `entityType` | `EntityType` | 顶层 | Specify type FACE or BODY . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qTopPlane-EntityType

### `qUnion`  
A query for entities which match any of a list of queries.

```text
qUnion(subqueries is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qUnion-array

### `qUniqueVertices`  
A query that filters out duplicate vertices. When duplicates are found, the vertex with the lowest deterministic ID is used.

```text
qUniqueVertices(vertices is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qUniqueVertices-Query

### `qVertexAdjacent`  
Deprecated: Use qAdjacent with AdjacencyType.VERTEX

```text
qVertexAdjacent(query is Query , entityType is EntityType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qVertexAdjacent-Query-EntityType

### `qWithinRadius`  
A query for all entities (bodies, faces, edges or points) in queryToFilter that are within a specified radius from a point.

```text
qWithinRadius(queryToFilter is Query , point is Vector , radius is ValueWithUnits )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `point` | `Vector` | 顶层 | The point from which to check distance from. |
| `radius` | `ValueWithUnits` | 顶层 | The distance away from the point. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#qWithinRadius-Query-Vector-ValueWithUnits

## can（57）

### `canBeAngleBoundSpec`  
Typecheck for AngleBoundSpec

```text
canBeAngleBoundSpec(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeAngleBoundSpec-

### `canBeApproximationTarget`  
Typecheck for ApproximationTarget

```text
canBeApproximationTarget(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeApproximationTarget-

### `canBeBox3d`  
Typecheck for Box3d

```text
canBeBox3d(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeBox3d-

### `canBeBSplineCurve`  
Typecheck for BSplineCurve

```text
canBeBSplineCurve(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeBSplineCurve-

### `canBeBSplineSurface`  
Typecheck for BSplineSurface

```text
canBeBSplineSurface(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeBSplineSurface-

### `canBeBuildFunction`  
Typecheck for BuildFunction

```text
canBeBuildFunction(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeBuildFunction-

### `canBeCircle`  
Typecheck for Circle

```text
canBeCircle(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeCircle-

### `canBeColor`  
Typecheck for Color

```text
canBeColor(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeColor-

### `canBeCone`  
Typecheck for Cone

```text
canBeCone(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeCone-

### `canBeContext`  
Typecheck for Context

```text
canBeContext(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeContext-

### `canBeControlPointMatrix`  
Typecheck for ControlPointMatrix

```text
canBeControlPointMatrix(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeControlPointMatrix-

### `canBeCurveOnFaceDefinition`  
Typecheck for CurveOnFaceDefinition

```text
canBeCurveOnFaceDefinition(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeCurveOnFaceDefinition-

### `canBeCylinder`  
Typecheck for Cylinder

```text
canBeCylinder(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeCylinder-

### `canBeEllipse`  
Typecheck for Ellipse

```text
canBeEllipse(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeEllipse-

### `canBeFeatureList`  
Typecheck for FeatureList

```text
canBeFeatureList(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeFeatureList-

### `canBeFeatureStatus`  
The faultyParameters cannot exist when the statusType is StatusType.OK. The statusEnum must be ErrorStringEnum.CUSTOM_ERROR if the statusMsg exists.

```text
canBeFeatureStatus(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeFeatureStatus-

### `canBeForeignId`  
Typecheck for ForeignId

```text
canBeForeignId(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeForeignId-

### `canBeHoleDefinition`  
Typecheck for HoleDefinition

```text
canBeHoleDefinition(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeHoleDefinition-

### `canBeHoleProfile`  
Typecheck for HoleProfile

```text
canBeHoleProfile(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeHoleProfile-

### `canBeId`  
Typecheck for Id

```text
canBeId(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeId-

### `canBeInstantiator`  
Typecheck for Instantiator

```text
canBeInstantiator(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeInstantiator-

### `canBeIntegerBoundSpec`  
Typecheck for IntegerBoundSpec

```text
canBeIntegerBoundSpec(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeIntegerBoundSpec-

### `canBeKnotArray`  
Typecheck for KnotArray

```text
canBeKnotArray(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeKnotArray-

### `canBeLengthBoundSpec`  
Typecheck for LengthBoundSpec

```text
canBeLengthBoundSpec(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeLengthBoundSpec-

### `canBeLine`  
Typecheck for Line

```text
canBeLine(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeLine-

### `canBeLineLineIntersection`  
Typecheck for LineLineIntersection

```text
canBeLineLineIntersection(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeLineLineIntersection-

### `canBeLinePlaneIntersection`  
Typecheck for LinePlaneIntersection

```text
canBeLinePlaneIntersection(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeLinePlaneIntersection-

### `canBeLookupTablePath`  
Typecheck for LookupTablePath

```text
canBeLookupTablePath(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeLookupTablePath-

### `canBeManipulator`  
Typecheck for Manipulator

```text
canBeManipulator(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeManipulator-

### `canBeMaterial`  
Typecheck for Material . Any map that includes a name field and a density field can be a material.

```text
canBeMaterial(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeMaterial-

### `canBeMatrix`  
Typecheck for Matrix

```text
canBeMatrix(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeMatrix-

### `canBeMatrixWithUnits`  
Typecheck for MatrixWithUnits

```text
canBeMatrixWithUnits(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeMatrixWithUnits-

### `canBeMeshFaceParameter`  
Typecheck for MeshFaceParameter

```text
canBeMeshFaceParameter(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeMeshFaceParameter-

### `canBePath`  
Typecheck for Path

```text
canBePath(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBePath-

### `canBePathDistanceInformation`  
Typecheck for PathDistanceInformation

```text
canBePathDistanceInformation(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBePathDistanceInformation-

### `canBePlane`  
Typecheck for Plane

```text
canBePlane(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBePlane-

### `canBeQuery`  
Typecheck for Query

```text
canBeQuery(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeQuery-

### `canBeRealBoundSpec`  
Typecheck for RealBoundSpec

```text
canBeRealBoundSpec(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeRealBoundSpec-

### `canBeSketch`  
Typecheck for builtin Sketch

```text
canBeSketch(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeSketch-

### `canBeSMAssociationAttribute`  
Association attribute stores attributeId . The association is established by assigning the same attribute to associated entities. Every entity in sheet metal master sheet body has a distinct association attribute.

```text
canBeSMAssociationAttribute(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeSMAssociationAttribute-

### `canBeSMAttribute`  
parameters in SMAttribute (e.g. radius in BEND, angle in JOINT, thickness in MODEL) are specified as maps

```text
canBeSMAttribute(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeSMAttribute-

### `canBeSMCornerBreak`  
Corner break must hold the break style, the range (radius and distance of fillet and chamfer respectively), and the wallId of the wall that owns the corner.

```text
canBeSMCornerBreak(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeSMCornerBreak-

### `canBeSphere`  
Typecheck for Sphere

```text
canBeSphere(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeSphere-

### `canBeTable`  
Typecheck for Table

```text
canBeTable(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTable-

### `canBeTableArray`  
Typecheck for TableArray

```text
canBeTableArray(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTableArray-

### `canBeTableCellError`  
Typecheck for TableCellError .

```text
canBeTableCellError(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTableCellError-

### `canBeTableCellWithInfo`  
Typecheck for TableCellWithInfo .

```text
canBeTableCellWithInfo(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTableCellWithInfo-

### `canBeTableColumnDefinition`  
Typecheck for TableColumnDefinition

```text
canBeTableColumnDefinition(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTableColumnDefinition-

### `canBeTableRow`  
Typecheck for TableRow

```text
canBeTableRow(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTableRow-

### `canBeTemplateString`  
Typecheck for TemplateString .

```text
canBeTemplateString(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTemplateString-

### `canBeToleranceFitInfo`  
Type checking predicate for the ToleranceFitInfo type.

```text
canBeToleranceFitInfo(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeToleranceFitInfo-

### `canBeToleranceInfo`  
Type checking predicate for the ToleranceInfo type.

```text
canBeToleranceInfo(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeToleranceInfo-

### `canBeTorus`  
Typecheck for Torus

```text
canBeTorus(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTorus-

### `canBeTransform`  
Typecheck for Transform

```text
canBeTransform(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTransform-

### `canBeTransformUV`  
Typecheck for Transform

```text
canBeTransformUV(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeTransformUV-

### `canBeValueWithUnitsAndPrecision`  
Typecheck for ValueWithUnitsAndPrecision

```text
canBeValueWithUnitsAndPrecision(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeValueWithUnitsAndPrecision-

### `canBeVector`  
Typecheck for Vector

```text
canBeVector(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#canBeVector-

## is（47）

### `is2dDirection`  
True for a unitless 2D Vector that is normalized (i.e. has length 1 )

```text
is2dDirection(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#is2dDirection-

### `is2dPoint`  
True for a single 2D length Vector

```text
is2dPoint(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#is2dPoint-

### `is2dPointVector`  
True for an array where all members are 2D lengths.

```text
is2dPointVector(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#is2dPointVector-

### `is3dDirection`  
True for a unitless 3D Vector that is normalized (i.e. has length 1 )

```text
is3dDirection(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#is3dDirection-

### `is3dLengthVector`  
True for a 3D Vector where all members are values with length units.

```text
is3dLengthVector(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#is3dLengthVector-

### `isAcceleration`  
True for any value with acceleration units.

```text
isAcceleration(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isAcceleration-

### `isAngle`  
True for any value with angle units.

```text
isAngle(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isAngle-

### `isAngleBetween`  
Returns true if the provided angle is within the given range (inclusive with tolerance), "winding" the query angle as necessary to put it within a positive full circle turn of the range. Ranges that encompass one or more full circles will return true regardless of the query angle.

```text
isAngleBetween(queryAngle is ValueWithUnits , minAngle is ValueWithUnits , maxAngle is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isAngleBetween-ValueWithUnits-ValueWithUnits-ValueWithUnits

### `isAngularVelocity`  
True for any value with angular velocity units.

```text
isAngularVelocity(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isAngularVelocity-

### `isAnything`  
A predicate which always returns true. Used to create a generic feature parameter that can be any featurescript expression.

```text
isAnything(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isAnything-

### `isArea`  
True for any value with area units.

```text
isArea(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isArea-

### `isAtInitialMixedModelingReleaseVersionOrLater`  
Returns true if at or after mixed modeling release version.

```text
isAtInitialMixedModelingReleaseVersionOrLater(context is Context )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isAtInitialMixedModelingReleaseVersionOrLater-Context

### `isAtVersionOrLater`  
（无描述）

```text
isAtVersionOrLater(versionToCheck is FeatureScriptVersionNumber , versionToCompareAgainst is FeatureScriptVersionNumber )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isAtVersionOrLater-FeatureScriptVersionNumber-FeatureScriptVersionNumber

### `isButton`  
True if the value is undefined and creates a button parameter.

```text
isButton(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isButton-

### `isClosed`  
Returns true if edge is closed, false if edge is open

```text
isClosed(context is Context , edge is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isClosed-Context-Query

### `isDensity`  
True for any value with density units.

```text
isDensity(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isDensity-

### `isEnergy`  
True for any value with energy units.

```text
isEnergy(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isEnergy-

### `isForce`  
True for any value with force units.

```text
isForce(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isForce-

### `isFrequency`  
True for any value with frequency units.

```text
isFrequency(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isFrequency-

### `isIdForSketch`  
Check whether an Id represents a Sketch operation.

```text
isIdForSketch(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isIdForSketch-Context-Id

### `isIn`  
Returns true if value appears in an array, using == for comparison.

```text
isIn(value, container is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isIn--array

### `isInteger`  
True if value is a finite integer.

```text
isInteger(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isInteger-

### `isLength`  
True for any value with length units.

```text
isLength(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isLength-

### `isLengthVector`  
True for a Vector where all members are values with length units.

```text
isLengthVector(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isLengthVector-

### `isLookupTableViolated`  
Test if the current definition violates the table.

```text
isLookupTableViolated(definition is map , table is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isLookupTableViolated-map-map

### `isMoment`  
True for any value with moment units.

```text
isMoment(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isMoment-

### `isNonNegativeInteger`  
True if value is a finite integer greater than or equal to zero.

```text
isNonNegativeInteger(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isNonNegativeInteger-

### `isPointOnLine`  
Returns true if the point lies on the line.

```text
isPointOnLine(point is Vector , line is Line )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isPointOnLine-Vector-Line

### `isPointOnPlane`  
Returns true if the point lies on the plane.

```text
isPointOnPlane(point is Vector , plane is Plane )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isPointOnPlane-Vector-Plane

### `isPositiveInteger`  
True if value is a finite integer greater than zero.

```text
isPositiveInteger(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isPositiveInteger-

### `isPressure`  
True for any value with pressure units.

```text
isPressure(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isPressure-

### `isQueryEmpty`  
Returns true if query evaluates to nothing. Equivalent to evaluateQuery(context, query) == [] or size(evaluateQuery(context, query)) == 0 , but faster than either of those approaches if the query is not empty.

```text
isQueryEmpty(context is Context , query is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isQueryEmpty-Context-Query

### `isReal`  
True for a real number which conforms to the given bounds.

```text
isReal(value, boundSpec is RealBoundSpec )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `boundSpec` | `RealBoundSpec` | 顶层 | Specifies a min, a max, and a default value. These values are possibly different in different units for the sake of round numbers. To specify a parameter with different default value or different limits, use a different  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isReal--RealBoundSpec

### `isSheetMetalModelActive`  
Check if sheet metal model is active.

```text
isSheetMetalModelActive(context is Context , sheetMetalModel is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isSheetMetalModelActive-Context-Query

### `isSquare`  
Check whether a matrix is square.

```text
isSquare(matrix is Matrix )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isSquare-Matrix

### `isTableValue`  
Returns true if the input is a table value, that is a string, a number, a ValueWithUnits or a TemplateString .

```text
isTableValue(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isTableValue-

### `isToleranceInfoOrUndefined`  
Determines if a given value is either a ToleranceInfo or undefined .

```text
isToleranceInfoOrUndefined(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isToleranceInfoOrUndefined-

### `isToleranceSet`  
Determines whether or not a tolerance is set in a given ToleranceInfo . A tolerance is considered to be "set" if either its tolerance type is set to a value other than NONE , or if it has a precision override value set.

```text
isToleranceSet(tolerance is ToleranceInfo )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isToleranceSet-ToleranceInfo

### `isTopLevelId`  
True if the Id represents a top-level feature or default geometry (i.e. if the Id has length 1 )

```text
isTopLevelId(id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isTopLevelId-Id

### `isUndefinedOrEmptyString`  
Is undefined or empty string.

```text
isUndefinedOrEmptyString(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isUndefinedOrEmptyString-

### `isUnitlessVector`  
True for a Vector where all members are simple number s.

```text
isUnitlessVector(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isUnitlessVector-

### `isUvVector`  
True for a single 2D unitless Vector

```text
isUvVector(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isUvVector-

### `isValueIn`  
Returns true if value appears as the value of a map entry, using == for comparison.

```text
isValueIn(value, container is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isValueIn--map

### `isVolume`  
True for any value with volume units.

```text
isVolume(val)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isVolume-

### `isWrapCone`  
Returns whether the given WrapSurface is a cone.

```text
isWrapCone(context is Context , val is WrapSurface )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `val` | `WrapSurface` | 顶层 | The WrapSurface to check. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isWrapCone-Context-WrapSurface

### `isWrapCylinder`  
Returns whether the given WrapSurface is a cylinder.

```text
isWrapCylinder(context is Context , val is WrapSurface )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `val` | `WrapSurface` | 顶层 | The WrapSurface to check. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isWrapCylinder-Context-WrapSurface

### `isWrapPlane`  
Returns whether the given WrapSurface is a plane.

```text
isWrapPlane(context is Context , val is WrapSurface )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `val` | `WrapSurface` | 顶层 | The WrapSurface to check. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#isWrapPlane-Context-WrapSurface

## get（45）

### `get`  
Gets an element of a MatrixWithUnits, returning a ValueWithUnits.

```text
get(matrix is MatrixWithUnits , i is number , j is number )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#get-MatrixWithUnits-number-number

### `getActiveSheetMetalId`  
Get the first id of active sheet metal model the entities of query belong to.

```text
getActiveSheetMetalId(context is Context , query is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getActiveSheetMetalId-Context-Query

### `getAllAttributes`  
Get the named attributes attached to a single entity, or an empty map if the entity has no attributes.

```text
getAllAttributes(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entity` | `Query` | 子字段 | Query resolving to a single entity to get the attributes from. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getAllAttributes-Context-map

### `getAttribute`  
Get the value of a single named attribute attached to a single entity, or undefined if no attribute of that name has been set.

```text
getAttribute(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entity` | `Query` | 子字段 | Query resolving to a single entity to get the attribute from. If multiple entities are resolved, the first resolved entity is considered. |
| `name` | `string` | 子字段 | Name of the attribute |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getAttribute-Context-map

### `getAttributes`  
Get attributes attached to entities.

```text
getAttributes(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | Entities to get attributes on. If query resolves to nothing, empty array is returned |
| `name` | `string` | 子字段 | The name of the attribute to get. |
| `attributePattern` | — | 子字段 | Optional Providing a map here will also filter out attributes which do not have entries precisely matching the keys and values of attributePattern , similar to qHasAttributeWithValueMatching . EXAMPLE { "odd" : true } ma |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getAttributes-Context-map

### `getCornerAttribute`  
Get corner attribute on a single entity

```text
getCornerAttribute(context is Context , cornerVertex is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getCornerAttribute-Context-Query

### `getCustomFrameAlignmentPoints`  
Finds the sketch points in the profileId sketch with the custom alignment point attribute.

```text
getCustomFrameAlignmentPoints(context is Context , profileId is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getCustomFrameAlignmentPoints-Context-Id

### `getCutlistAttribute`  
Get the getCutlistAttribute attached to the composite . Throw if a single attribute is not found.

```text
getCutlistAttribute(context is Context , composite is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getCutlistAttribute-Context-Query

### `getCutlistAttributes`  
Get all CutlistAttribute s attached to the composites .

```text
getCutlistAttributes(context is Context , composites is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getCutlistAttributes-Context-Query

### `getDecalUvSpacePosition`  
Projects the given world position into UV space for the given decal data. The UV computed is equivalent to the texture coordinate for the UV that is ultimately used to render the decal.

```text
getDecalUvSpacePosition(decalData is DecalData , worldPosition is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getDecalUvSpacePosition-DecalData-Vector

### `getDefaultBendReliefWidth`  
Returns the width of a default bend relief for a sheet metal model. In the case of a tear, returns the minimal clearance.

```text
getDefaultBendReliefWidth(context is Context , model is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getDefaultBendReliefWidth-Context-Query

### `getFeatureError`  
Returns the error (as a string or an ErrorStringEnum ) associated with the given feature id or undefined if none.

```text
getFeatureError(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFeatureError-Context-Id

### `getFeatureInfo`  
Returns the info status (as a string or an ErrorStringEnum ) associated with the given feature id or undefined if none.

```text
getFeatureInfo(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFeatureInfo-Context-Id

### `getFeatureStatus`  
Return the status of a feature as a FeatureStatus

```text
getFeatureStatus(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFeatureStatus-Context-Id

### `getFeatureWarning`  
Returns the warning (as a string or an ErrorStringEnum ) associated with the given feature id or undefined if none.

```text
getFeatureWarning(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFeatureWarning-Context-Id

### `getFitToleranceLimits`  
Retrieves fit tolerance limits for a given nominal size, tolerance class, and basis.

```text
getFitToleranceLimits(nominalSize is ValueWithUnits , standard is string , toleranceClass is string , isHoleBasis is boolean )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `nominalSize` | `ValueWithUnits` | 顶层 | The nominal size with units for which the fit tolerance limits are required. |
| `standard` | `string` | 顶层 | The standard of the fit tolerance table ("ANSI" or "ISO"). |
| `toleranceClass` | `string` | 顶层 | The tolerance class as a string. |
| `isHoleBasis` | `boolean` | 顶层 | Indicates whether the basis of the tolerance class is hole or shaft. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFitToleranceLimits-ValueWithUnits-string-string-boolean

### `getFrameAuxiliaryPartAttribute`  
Get the FrameAuxiliaryPartAttribute attached to the entity .

```text
getFrameAuxiliaryPartAttribute(context is Context , entity is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFrameAuxiliaryPartAttribute-Context-Query

### `getFrameProfileAttribute`  
Get the FrameProfileAttribute attached to the frame . Throw if a single attribute is not found.

```text
getFrameProfileAttribute(context is Context , frame is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFrameProfileAttribute-Context-Query

### `getFrameProfileAttributes`  
Get all FrameProfileAttribute s attached to the frames .

```text
getFrameProfileAttributes(context is Context , frames is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFrameProfileAttributes-Context-Query

### `getFrameTopologyAttribute`  
Get the FrameTopologyAttribute attached to the face . Throw if a single attribute is not found.

```text
getFrameTopologyAttribute(context is Context , face is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFrameTopologyAttribute-Context-Query

### `getFrameTopologyAttributes`  
Get all FrameTopologyAttribute s attached to the faces .

```text
getFrameTopologyAttributes(context is Context , faces is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFrameTopologyAttributes-Context-Query

### `getFullPatternTransform`  
When in feature pattern scope returns composition of all pattern transforms pushed by setFeaturePatternInstanceData returns identity transform when out of scope

```text
getFullPatternTransform(context is Context )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getFullPatternTransform-Context

### `getJointAttribute`  
Get joint attribute on a single entity

```text
getJointAttribute(context is Context , jointEdge is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getJointAttribute-Context-Query

### `getLookupTable`  
Find a terminal/content table from a path and convert into expression/value form

```text
getLookupTable(table is map , path is LookupTablePath )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getLookupTable-map-LookupTablePath

### `getModelParameters`  
Extract sheet metal model parameters in a convenient form

```text
getModelParameters(context is Context , model is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getModelParameters-Context-Query

### `getOwnerSMModel`  
Returns an array of sm models associated with selection in a way that works outside of sheet metal features.

```text
getOwnerSMModel(context is Context , selection is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getOwnerSMModel-Context-Query

### `getPathEndVertices`  
Return query to end vertices of path if open or qNothing if closed.

```text
getPathEndVertices(context is Context , path is Path )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `path` | `Path` | 顶层 | The Path to use. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getPathEndVertices-Context-Path

### `getPcbBendLinesAttribute`  
Returns the array of PcbBendLineInfo stored on body by setPcbBendLinesAttribute , or an empty array if no bend lines attribute is present.

```text
getPcbBendLinesAttribute(context is Context , body is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `context` | `Context` | 顶层 | The feature context. |
| `body` | `Query` | 顶层 | The body to read bend line information from. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getPcbBendLinesAttribute-Context-Query

### `getPcbUpDirectionAttribute`  
Returns the upDirection vector stored on body by setPcbUpDirectionAttribute , or a zero vector if no attribute is present.

```text
getPcbUpDirectionAttribute(context is Context , body is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `context` | `Context` | 顶层 | The feature context. |
| `body` | `Query` | 顶层 | The body to read the up direction from. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getPcbUpDirectionAttribute-Context-Query

### `getProperty`  
NOTE: This function cannot be called on the current context inside custom features. It can only be called from table functions , editing logic , manipulator change functions , and custom features that refer to a different context . Getting properties in custom features within the current context is not possible, since features are regenerated before any user-set properties are applied.

```text
getProperty(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entity` | `Query` | 子字段 | A single body the property applies to. |
| `propertyType` | `PropertyType` | 子字段 | The property to get. EXAMPLE PropertyType.NAME to get the body's name |
| `customPropertyId` | `string` | 子字段 | Required if propertyType is CUSTOM The id of the custom property. The property id is available from your company's custom properties page . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getProperty-Context-map

### `getQueryVariable`  
Returns a query that was previously stored in a variable of the given name.

```text
getQueryVariable(context is Context , name is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getQueryVariable-Context-string

### `getRemainderPatternTransform`  
Making a feature work correctly with feature patterns is usually done with two functions: this one and transformResultIfNecessary .

```text
getRemainderPatternTransform(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `references` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getRemainderPatternTransform-Context-map

### `getRoutingCurveTableAttribute`  
Get the RoutingCurveTableAttribute attached to the wireBody . Returns undefined if not found.

```text
getRoutingCurveTableAttribute(context is Context , wireBody is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getRoutingCurveTableAttribute-Context-Query

### `getSelectionsForSMDefinitionEntities`  
Map a group of sheet metal definition entities back to the original entities selected by the user.

```text
getSelectionsForSMDefinitionEntities(context is Context , definitionEntities is Query , originalSelections is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getSelectionsForSMDefinitionEntities-Context-Query-Query

### `getSMAssociationAttributes`  
Get all of the association attributes for a given set of entities .

```text
getSMAssociationAttributes(context is Context , entities is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getSMAssociationAttributes-Context-Query

### `getSMCorrespondingInPart`  
Returns a query for all sheet metal part entities of entityType related to the input sheet metal model entities.

```text
getSMCorrespondingInPart(context is Context , selection is Query , entityType is EntityType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getSMCorrespondingInPart-Context-Query-EntityType

### `getSMDefinitionEntities`  
Find sheet metal master body entities corresponding to feature input.

```text
getSMDefinitionEntities(context is Context , selection is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getSMDefinitionEntities-Context-Query

### `getSmObjectTypeAttributes`  
Get attributes with matching objectType.

```text
getSmObjectTypeAttributes(context is Context , topology is Query , objectType is SMObjectType )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getSmObjectTypeAttributes-Context-Query-SMObjectType

### `getSplitData`  
From a starting edge selection, get data about a valid cylindrical face to annotation and/or cut and data about the direction to cut.

```text
getSplitData(context is Context , topLevelId is Id , endEdge is Query , minorDiameter is ValueWithUnits )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getSplitData-Context-Id-Query-ValueWithUnits

### `getToleranceBounds`  
Produces an array containing the upper and lower bounds of a ValueWithUnits given a specified ToleranceInfo as well as a map of options.

```text
getToleranceBounds(nominal is ValueWithUnits , tolerance is ToleranceInfo , options is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `nominal` | `ValueWithUnits` | 顶层 | the nominal value |
| `tolerance` | `ToleranceInfo` | 顶层 | the tolerance info for the given value |
| `options` | `map` | 顶层 |  |
| `minimum` | `ValueWithUnits` | 子字段 | the upper bound if the tolerance type is maximum |
| `maximun` | `ValueWithUnits` | 子字段 | the lower bound if the tolerance type is minimum |
| `useDrawingLimitsFix` | `boolean` | 子字段 | if false, uses the old bounds calculation of \[lowerLim, upperLim\] |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getToleranceBounds-ValueWithUnits-ToleranceInfo-map

### `getToleranceInfo`  
（无描述）

```text
getToleranceInfo(context is Context , id is Id , definition is map , field is string , isAngle is boolean )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getToleranceInfo-Context-Id-map-string-boolean

### `getTolerantParameterIds`  
Call this function within the body of a feature to find all tolerant quantity parameters. See setDimensionedEntities for more details.

```text
getTolerantParameterIds(context is Context , definition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getTolerantParameterIds-Context-map

### `getVariable`  
Retrieve a variable attached to the context by name. Throws an exception if variable by the given name is not found.

```text
getVariable(context is Context , name is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getVariable-Context-string

### `getWallAttribute`  
Get wall attribute on a single entity

```text
getWallAttribute(context is Context , wallFace is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getWallAttribute-Context-Query

### `getWorldSpacePosition`  
Unprojects the given point in UV space to its corresponding world position for the given decal data. The UV is equivalent to the texture coordinate for the UV that is ultimately used to render the decal.

```text
getWorldSpacePosition(decalData is DecalData , uv is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#getWorldSpacePosition-DecalData-Vector

## ev（44）

### `evApproximateBSplineCurve`  
Given a query for a curve, return its approximation (or exact representation if possible) as a B-spline. The options forceCubic and forceNonRational may be used to restrict the type of spline that is returned, but even if these options are false, a cubic non-rational spline may be returned.

```text
evApproximateBSplineCurve(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 | The curve to approximate. |
| `forceCubic` | `boolean` | 子字段 | Optional If true, a cubic spline will be returned. Defaults to false. |
| `forceNonRational` | `boolean` | 子字段 | Optional If true, a non-rational spline will be returned. Defaults to false. |
| `tolerance` | `number` | 子字段 | Optional Specifies the desired approximation tolerance: the maximum distance (in meters) between the original curve and the returned spline representation. Default is 1e-6, minimum is 1e-8, and maximum is 1e-2. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evApproximateBSplineCurve-Context-map

### `evApproximateBSplineSurface`  
Given a query for a face, return its approximation as a B-spline, including trim boundaries. The options forceCubic and forceNonRational may be used to restrict the type of spline that is returned for the surface, but even if these options are false, a cubic non-rational spline may be returned.

```text
evApproximateBSplineSurface(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 | The curve to approximate. |
| `forceCubic` | `boolean` | 子字段 | Optional If true, the returned surface will be a cubic spline. This does not affect the trim curves. Defaults to false. |
| `forceNonRational` | `boolean` | 子字段 | Optional If true, the returned surface will be non-rational. Defaults to false. |
| `tolerance` | `number` | 子字段 | Optional Specifies the desired approximation tolerance: the maximum distance (in meters) between the original face and the returned spline representation. Default is 1e-6, minimum is 1e-8, and maximum is 1e-4. The tolera |

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `bSplineSurface` | `BSplineSurface` | the underlying 3D surface |
| `boundaryBSplineCurves` | `array` | array of 2D BSplineCurve s representing the trimming boundary of the face. May be empty if the face is the entirety of the surface. |
| `innerLoopBSplineCurves` | `array` | array of arrays of 2D BSplineCurve s representing the inner loops (if any) of the trimming boundary of the face. |

来源：https://cad.onshape.com/FsDoc/library.html#evApproximateBSplineSurface-Context-map

### `evApproximateCentroid`  
Find the centroid of an entity or group of entities. This is equivalent to the center of mass for a constant density object. Warning: This is an approximate value and it is not recommended to use this for modeling purposes that will be negatively affected in case the approximation changes. Consider using the center of a bounding box instead.

```text
evApproximateCentroid(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | The entities to take the center of mass of. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evApproximateCentroid-Context-map

### `evApproximateMassProperties`  
Calculates approximate mass properties of an entity or group of entities. Returns mass, centroid, inertia tensor, and volume/area/length/count for bodies/faces/edges/vertices, respectively. Warning: These are approximate values and it is not recommended to use them for modeling purposes that will be negatively affected in case the approximation changes.

```text
evApproximateMassProperties(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | The entities of which to compute mass properties. Only entities of the highest dimensionality will be considered. |
| `density` | `ValueWithUnits` | 子字段 | The density of the entities, with appropriate units. EXAMPLE 1 * kilogram / meter ^ 3 could be the density of 3D solid bodies EXAMPLE 1 * kilogram / meter ^ 2 could be the density of 2D faces or sheet bodies EXAMPLE 1 *  |
| `referenceFrame` | `CoordSystem` | 子字段 | Optional Optional coordinate system. Defaults to the centroid with world axes for the inertia tensor, and world coordinates for the centroid. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evApproximateMassProperties-Context-map

### `evArea`  
Return the total area of all the entities. If no matching 2D faces are found the total area will be zero.

```text
evArea(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evArea-Context-map

### `evAxis`  
If the query finds one entity with an axis -- a line, circle, cylinder, cone, sphere, torus, mate connector, or revolved surface -- return the axis. Otherwise throw an exception.

```text
evAxis(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `axis` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evAxis-Context-map

### `evBox3d`  
Find a bounding box around an entity, optionally with respect to a given coordinate system. There is also an option to use a faster but less accurate method.

```text
evBox3d(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `topology` | `Query` | 子字段 | The entity to find the bounding box of. |
| `cSys` | `CoordSystem` | 子字段 | Optional The coordinate system to use (if not the standard coordinate system). |
| `tight` | `boolean` | 子字段 | Optional Get the tightest possible bounding box. Defaults to true . EXAMPLE true for a bounding box precisely at the extents of the given entities (and no bigger). EXAMPLE false for a bounding box at least as big as the  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evBox3d-Context-map

### `evCollision`  
Find collisions between tools and targets. Each collision is a map with field type of type ClashType and fields target , targetBody , tool , and toolBody of type Query .

```text
evCollision(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `tools` | `Query` | 子字段 |  |
| `targets` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evCollision-Context-map

### `evCornerType`  
Return the type of corner found at a vertex of a sheet metal model

```text
evCornerType(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `vertex` | `Query` | 子字段 |  |

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `cornerType` | `SMCornerType` | the type of the corner |
| `primaryVertex` | `Query` | the vertex that defines the corner |
| `allVertices` | `array` | array of transient queries for all definition vertices associated with the corner |

来源：https://cad.onshape.com/FsDoc/library.html#evCornerType-Context-map

### `evCurveDefinition`  
Given a query for a curve, return a Circle , Ellipse , Line , or BSplineCurve value for the curve. If the curve is none of these types, return a map with unspecified contents.

```text
evCurveDefinition(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 | The curve to evaluate. |
| `returnBSplinesAsOther` | `boolean` | 子字段 | Optional If true, do not return B-spline curves (to avoid the associated time cost). Default is false. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evCurveDefinition-Context-map

### `evDistance`  
Computes the minimum or maximum distance between geometry on side0 and geometry on side1 . "Geometry" means entities, points, or lines. When the minimum or the maximum is not uniquely defined, ties will be broken arbitrarily.

```text
evDistance(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `side0` | — | 子字段 | One of the following: A query, or a point (3D Length Vector), or a Line , or a Plane , or an array of points, or an array of Line s, or an array of Plane s. EXAMPLE qNthElement(qEverything(EntityType.FACE), 0) or vector( |
| `extendSide0` | `boolean` | 子字段 | Optional If true and side0 is a query, bodies will be ignored and edges and faces extended to their possibly infinite underlying surfaces. Defaults to false . |
| `side1` | — | 子字段 | Like side0 . |
| `extendSide1` | `boolean` | 子字段 | Optional Like extendSide0 . |
| `maximum` | `boolean` | 子字段 | Optional If true , compute the maximum instead of the minimum. Defaults to false . Not allowed to be true if a line is passed in in either side or if either extend is true. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter returned for edges measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-calculate parameterization. This field only controls the par |
| `useFaceParameter` | `boolean` | 子字段 | Optional For Onshape internal use. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evDistance-Context-map

### `evEdgeConvexity`  
Return the convexity type of the given edge, CONVEX , CONCAVE , SMOOTH , or VARIABLE . If the edge is part of a body with inside and outside convex and concave have the obvious meanings.

```text
evEdgeConvexity(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evEdgeConvexity-Context-map

### `evEdgeCurvature`  
Return a Frenet frame along an edge, with curvature. If the curve has zero curvature at an evaluated point then the returned normal and binormal are arbitrary and only the tangent is significant.

```text
evEdgeCurvature(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 | The curve to use EXAMPLE qNthElement(qEverything(EntityType.EDGE), 1) |
| `parameter` | `number` | 子字段 | A number in the range 0..1 indicating the point along the curve to evaluate the frame at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. The parameterization is identical to that used by ev |
| `face` | `Query` | 子字段 | Optional If present, the edge orientation used is such that walking along the edge with "up" being the face normal will keep face to the left. Must be adjacent to edge . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evEdgeCurvature-Context-map

### `evEdgeCurvatureDerivative`  
Evaluate the derivative of the curvature vector with respect to arc length, that is, the third derivative of the curve with respect to arc length.

```text
evEdgeCurvatureDerivative(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 | The curve to use EXAMPLE qNthElement(qEverything(EntityType.EDGE), 1) |
| `parameter` | `number` | 子字段 | A number in the range 0..1 indicating a point along the curve to evaluate the tangent at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evEdgeCurvatureDerivative-Context-map

### `evEdgeCurvatures`  
Return Frenet frames along an edge, with curvature. If the curve has zero curvature at an evaluated point then the returned normal and binormal are arbitrary and only the tangent is significant.

```text
evEdgeCurvatures(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 | The curve to use EXAMPLE qNthElement(qEverything(EntityType.EDGE), 1) |
| `parameters` | `array` | 子字段 | An array of numbers in the range 0..1 indicating points along the curve to evaluate frames at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. The parameterization is identical to that used by ev |
| `face` | `Query` | 子字段 | Optional If present, the edge orientation used is such that walking along the edge with "up" being the face normal will keep face to the left. Must be adjacent to edge . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evEdgeCurvatures-Context-map

### `evEdgeTangentLine`  
Return one tangent Line to an edge.

```text
evEdgeTangentLine(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 | The curve to use EXAMPLE qNthElement(qEverything(EntityType.EDGE), 1) |
| `parameter` | `number` | 子字段 | A number in the range 0..1 indicating a point along the curve to evaluate the tangent at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. |
| `face` | `Query` | 子字段 | Optional If present, the edge orientation used is such that walking along the edge with "up" being the face normal will keep face to the left. Must be adjacent to edge . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evEdgeTangentLine-Context-map

### `evEdgeTangentLines`  
Return tangent lines to a edge.

```text
evEdgeTangentLines(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 | The curve to use EXAMPLE qNthElement(qEverything(EntityType.EDGE), 1) |
| `parameters` | `array` | 子字段 | An array of numbers in the range 0..1 indicating points along the curve to evaluate tangents at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. |
| `face` | `Query` | 子字段 | Optional If present, the edge orientation used is such that walking along the edge with "up" being the face normal will keep face to the left. Must be adjacent to edge . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evEdgeTangentLines-Context-map

### `evFaceCurvature`  
Given a face, calculate and return principal curvatures at a point on that face, specified by its parameter-space coordinates.

```text
evFaceCurvature(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 | The face on which to evaluate the curvature. The face cannot be a mesh. EXAMPLE qNthElement(qEverything(EntityType.FACE), 1) |
| `parameter` | `Vector` | 子字段 | a 2d unitless parameter-space vector specifying the location on the face. The coordinates are relative to the parameter-space bounding box of the face. EXAMPLE vector(0.5, 0.5) |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceCurvature-Context-map

### `evFaceCurvatureDerivative`  
Given a face, calculate and return the derivative of the second fundamental form of the face in a given direction.

```text
evFaceCurvatureDerivative(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 | The face on which to evaluate the curvature. The face cannot be a mesh. EXAMPLE qNthElement(qEverything(EntityType.FACE), 1) |
| `parameter` | `Vector` | 子字段 | a 2d unitless parameter-space vector specifying the location on the face. The coordinates are relative to the parameter-space bounding box of the face. EXAMPLE vector(0.5, 0.5) |
| `direction` | `Vector` | 子字段 | a 3d unitless vector specifying a direction in the tangent plane of the face. It should be a unit vector perpendicular to the face's normal at the given point. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceCurvatureDerivative-Context-map

### `evFaceCurvatures`  
Given a face, calculate and return an array of principal curvatures at points on that face, specified by its parameter-space coordinates.

```text
evFaceCurvatures(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 | A single face on which to evaluate the curvatures. The face cannot be a mesh. EXAMPLE qNthElement(qEverything(EntityType.FACE), 1) |
| `parameters` | `array` | 子字段 | an array of 2d unitless parameter-space vectors specifying locations on the face. The coordinates are relative to the parameter-space bounding box of the face. EXAMPLE [ vector(0.5, 0.5), vector(0, 1) ] |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceCurvatures-Context-map

### `evFaceNormalAtEdge`  
Return the surface normal of a face at a position on one of its edges.

```text
evFaceNormalAtEdge(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 |  |
| `face` | `Query` | 子字段 |  |
| `parameter` | `number` | 子字段 | A number in the range 0..1 indicating a point along the edge to evaluate the tangent at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. |
| `usingFaceOrientation` | `boolean` | 子字段 | Optional If true, the edge orientation used is such that walking along the edge with "up" being the face normal will keep face to the left. If false, use the default orientation of the edge, which is the same orientation |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceNormalAtEdge-Context-map

### `evFacePeriodicity`  
Return the periodicity in primary and secondary direction of a face, returned in an array of booleans.

```text
evFacePeriodicity(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 | The face on which to evaluate periodicity |
| `trimmed` | `boolean` | 子字段 | Optional If true (default), return trimmed face periodicity instead of the underlying surface's. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFacePeriodicity-Context-map

### `evFaceTangentPlane`  
Given a face, calculate and return a Plane tangent to that face, where the plane's origin is at the point specified by its parameter-space coordinates.

```text
evFaceTangentPlane(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 | The face to evaluate. The face cannot be a mesh. EXAMPLE qNthElement(qEverything(EntityType.FACE), 1) |
| `parameter` | `Vector` | 子字段 | 2d unitless parameter-space vector specifying the location of tangency on the face. The coordinates are relative to the parameter-space bounding box of the face. EXAMPLE vector(0.5, 0.5) places the origin at the bounding |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceTangentPlane-Context-map

### `evFaceTangentPlaneAtEdge`  
Return a Plane tangent to face at a position on one of its edges.

```text
evFaceTangentPlaneAtEdge(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 |  |
| `face` | `Query` | 子字段 |  |
| `parameter` | `number` | 子字段 | A number in the range 0..1 indicating a point along the edge to evaluate the tangent at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. |
| `usingFaceOrientation` | `boolean` | 子字段 | Optional If true, the edge orientation used is such that walking along the edge with "up" being the face normal will keep face to the left. If false, use the default orientation of the edge, which is the same orientation |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceTangentPlaneAtEdge-Context-map

### `evFaceTangentPlanes`  
Given a face, calculate and return an array of Plane s tangent to that face, where each plane's origin is located at the point specified by its parameter-space coordinates.

```text
evFaceTangentPlanes(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 | The face to evaluate. The face cannot be a mesh. EXAMPLE qNthElement(qEverything(EntityType.FACE), 1) |
| `parameters` | `array` | 子字段 | an array of 2d unitless parameter-space vectors specifying locations of tangency on the face. The coordinates are relative to the parameter-space bounding box of the face. EXAMPLE [ vector(0.5, 0.5), vector(0, 1) ] |
| `returnUndefinedOutsideFace` | `boolean` | 子字段 | Optional If true, the function will only return a plane if vector is on the face, otherwise returns undefined. Default is false. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceTangentPlanes-Context-map

### `evFaceTangentPlanesAtEdge`  
Return an array of Plane s tangent to a face at an array of parameters on one of its edges. The x-direction of the plane is oriented with the tangent of the edge with respect to usingFaceOrientation .

```text
evFaceTangentPlanesAtEdge(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 |  |
| `face` | `Query` | 子字段 |  |
| `parameters` | `array` | 子字段 | An array of numbers in the range 0..1 indicating points along the edge to evaluate the tangent at. |
| `arcLengthParameterization` | `boolean` | 子字段 | Optional If true (default), the parameter measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-evaluate parameterization. |
| `usingFaceOrientation` | `boolean` | 子字段 | Optional If true, the edge orientation used is such that walking along the edge with "up" being the face normal will keep face to the left. If false, use the default orientation of the edge, which is the same orientation |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFaceTangentPlanesAtEdge-Context-map

### `evFilletRadius`  
Given a face of a constant radius fillet, return the radius of fillet.

```text
evFilletRadius(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evFilletRadius-Context-map

### `evLength`  
Return the total length of all the entities (if they are edges) and edges belonging to entities (if they are bodies). If no edges are found the total length will be zero.

```text
evLength(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evLength-Context-map

### `evLine`  
If the edge is a line, return a Line value for the given edge.

```text
evLine(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evLine-Context-map

### `evMateConnector`  
Gets the coordinate system of the given mate connector

```text
evMateConnector(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `mateConnector` | `Query` | 子字段 | The mate connector to evaluate. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evMateConnector-Context-map

### `evMaxPathDeviation`  
Returns the max deviation between two paths.

```text
evMaxPathDeviation(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `side1` | `Query` | 子字段 | Bodies and/or edges forming a single continuous path. |
| `side2` | `Query` | 子字段 | Bodies and/or edges forming a single continuous path. |
| `showDeviation` | `boolean` | 子字段 | Optional If true, will display a magenta comb for each deviation sample and a red line with a star for the maximum deviation. Default is false . |

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `deviation` | `ValueWithUnits` | value of the max deviation between side1 and side2 . |
| `side1Point` | `Vector` | position on side1 where side1 is deviation away from side2 . |
| `side2Point` | `Vector` | position on side2 where side2 is deviation away from side1 . |

来源：https://cad.onshape.com/FsDoc/library.html#evMaxPathDeviation-Context-map

### `evMeshPoints`  
Returns the positions of all the points of the input mesh bodies/faces.

```text
evMeshPoints(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `meshes` | `Query` | 子字段 | Mesh faces and bodies to evaluate. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evMeshPoints-Context-map

### `evOwnerSketchPlane`  
Return the plane of the sketch that created the given entity.

```text
evOwnerSketchPlane(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entity` | `Query` | 子字段 | The sketch entity. May be a vertex, edge, face, or body. |
| `checkAllEntities` | `boolean` | 子字段 | Optional If true, the function will only return a plane if all entities queried under 'entity' share coplanar sketch planes. Otherwise, the plane will only be evaluated for the first entity in the query. Default is false |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evOwnerSketchPlane-Context-map

### `evPathLength`  
（无描述）

```text
evPathLength(context is Context , path is Path )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evPathLength-Context-Path

### `evPathTangentLines`  
Return tangent lines to a Path using arc length parameterization.

```text
evPathTangentLines(context is Context , path is Path , parameters is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `path` | `Path` | 顶层 | The Path to use. |
| `parameters` | `array` | 顶层 | An array of numbers in the range 0..1 indicating where along the Path to evaluate tangents. |

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `tangentLines` | `array` | The tangent Line s corresponding to each parameter |
| `edgeIndices` | `array` | The indices of the edges in the Path corresponding to each parameter |

来源：https://cad.onshape.com/FsDoc/library.html#evPathTangentLines-Context-Path-array

### `evPlanarEdge`  
If the edge lies in a plane, return a Plane it lies in.

```text
evPlanarEdge(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edge` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evPlanarEdge-Context-map

### `evPlanarEdges`  
If all the edges in a query share the same plane, return a Plane they lie in.

```text
evPlanarEdges(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `edges` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evPlanarEdges-Context-map

### `evPlane`  
If the face is a planar face or a mate connector, return the Plane it represents.

```text
evPlane(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evPlane-Context-map

### `evPointsDeviation`  
Returns the deviation between the input points and the input topologies.

```text
evPointsDeviation(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `points` | `array` | 子字段 | Points to measure the deviation from. |
| `topologies` | `Query` | 子字段 | Bodies/faces/edges/vertices to measure the deviation to. The deviation will be between each point and the closest element of topologies |
| `allDeviations` | `boolean` | 子字段 | Optional If true, will return a deviation value for each point in points . If false, will only return the maximum deviation. Default is false . |
| `showDeviation` | `boolean` | 子字段 | Optional If true, show all deviations/the max deviation depending on the value of allDeviations . Default is false . |
| `limit` | `ValueWithUnits` | 子字段 | Optional Do not show deviations less than this value. No effect if showDeviation is false. Default is 0 meter . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evPointsDeviation-Context-map

### `evRaycast`  
Detect intersections between a ray and the given entities.

```text
evRaycast(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | A query for target entities. If bodies are provided, the result will contain intersections for individual entities owned by the body. |
| `ray` | `Line` | 子字段 | The ray to intersect the entities. Because the passed-in Line is interpreted as a ray, by default, intersections with entities "behind" the ray origin are not detected. includeIntersectionsBehind can be set to true if th |
| `closest` | `boolean` | 子字段 | Optional Get only the closest intersection with any of the entities. Defaults to true . |
| `includeIntersectionsBehind` | `boolean` | 子字段 | Optional Return intersections that are behind the ray origin. Defaults to false . Cannot be set to true if closest is true . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evRaycast-Context-map

### `evSurfaceDefinition`  
Return a descriptive value for a face, or the first face if the query finds more than one. Return a Cone , Cylinder , Plane , Sphere , Torus , or BSplineSurface as appropriate for the face, or an unspecified map value if the face is none of these with surfaceType filled of type SurfaceType

```text
evSurfaceDefinition(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `face` | `Query` | 子字段 |  |
| `returnBSplinesAsOther` | `boolean` | 子字段 | Optional If true, do not return B-spline surfaces (to avoid the associated time cost). Default is false. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evSurfaceDefinition-Context-map

### `evTessellatedLoftMatches`  
Creates matching information for opTessellatedLoft .

```text
evTessellatedLoftMatches(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `profileSubqueries` | `array` | 子字段 | A two element array containing edge or vertex profiles to loft between. |
| `chordalTolerance` | `ValueWithUnits` | 子字段 | The maximum distance a chord can deviate from the path. Default is 0.005 meters |
| `connections` | `array` | 子字段 | Optional An array of maps to define multiple profile alignments. Each connection map should contain: (1) connectionEntities query describing an array of vertices or edges (one per profile), (2) connectionEdges an array o |
| `modelParameters` | `map` | 子字段 | Optional |
| `frontThickness` | `ValueWithUnits` | 子字段 | The front thickness of the sheet metal. |
| `backThickness` | `ValueWithUnits` | 子字段 | The back thickness of the sheet metal. |
| `bendRadius` | `ValueWithUnits` | 子字段 | The bend radius of the sheet metal. |

#### 返回值

| 返回字段 | 类型 | 说明 |
|---|---|---|
| `matches` | `array` | An array of arrays where each inner item is a map representing a point on the profile. Each inner item has a vector field position for its position in 3D space. If the point corres |
| `isClosed` | `boolean` | Whether the tessellated loft is periodic. |

来源：https://cad.onshape.com/FsDoc/library.html#evTessellatedLoftMatches-Context-map

### `evVertexPoint`  
Return the coordinates of a point, or the origin of a mate connector.

```text
evVertexPoint(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `vertex` | `Query` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evVertexPoint-Context-map

### `evVolume`  
Return the total volume of all the entities. If no matching 3D bodies are found, the total volume will be zero.

```text
evVolume(context is Context , arg is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arg` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 |  |
| `accuracy` | `VolumeAccuracy` | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#evVolume-Context-map

## set（21）

### `setAttribute`  
Attach an attribute to one or several entities. Will overwrite any attribute previously set on the same entity with the same name.

```text
setAttribute(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | Entities to attach attribute to. Throws an error if the query resolves to nothing. |
| `name` | `string` | 子字段 | The name of the attribute |
| `attribute` | — | 子字段 | The data to set. Can be any type. If undefined is provided, any existing attribute will be unset (and this entity will no longer resolve in qHasAttribute and similar functions) Legacy unnamed attributes: If name is not p |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setAttribute-Context-map

### `setBodyPurposeAttribute`  
Attach the given body purpose to the bodies using the specified attribute name.

```text
setBodyPurposeAttribute(context is Context , bodies is Query , attributeName is string , purpose is PartPurpose )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setBodyPurposeAttribute-Context-Query-string-PartPurpose

### `setCustomFrameAlignmentPointAttribute`  
Sets an attribute on the sketch entity point queries for later discovery and use during frame creation.

```text
setCustomFrameAlignmentPointAttribute(context is Context , pointsQuery is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setCustomFrameAlignmentPointAttribute-Context-Query

### `setCutlistAttribute`  
Attach the given CutlistAttribute to the composite .

```text
setCutlistAttribute(context is Context , composite is Query , attribute is CutlistAttribute )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setCutlistAttribute-Context-Query-CutlistAttribute

### `setCylindricalBendAttribute`  
Set a bend attribute on a cylindrical face

```text
setCylindricalBendAttribute(context is Context , face is Query , frontThickness is ValueWithUnits , backThickness is ValueWithUnits , attributeId is string )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `face` | `Query` | 顶层 | face to set bend attribute on |
| `attributeId` | `string` | 顶层 | id of new bend attribute |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setCylindricalBendAttribute-Context-Query-ValueWithUnits-ValueWithUnits-string

### `setDimensionedEntities`  
Tolerant dimensions require multiple pieces of information. This function specifies all of the information required for a dimension that cannot be specified in a tolerant quantity. Tolerant quantities are commonly declared in a feature using the UIHint.CAN_BE_TOLERANT or UIHint.CAN_BE_TOLERANT_DIAMETER UI hints in the annotation of the quantity parameter.

```text
setDimensionedEntities(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `parameterId` | `string` | 子字段 | The id of the tolerant quantity parameter in the feature definition. |
| `queries` | `array` | 子字段 | An array of one query (for a radius or diameter dimension) or two queries (for other dimensions). The queries can evaluate to more than one face, but in that case each face should lie on the same underlying surface. See  |
| `facePairs` | `array` | 子字段 | Required if queries is undefined An array of pairs of queries (a pair is an array of two queries). Used for features where mulitple face pairs are subject to the same constraint but they are not all coincident, for examp |
| `dimensionType` | `FeatureDimensionType` | 子字段 | The type of the dimension. |
| `measuresSolidAngle` | `boolean` | 子字段 | Optional Used to specify which part of a circle an angle dimension refers to. The angle between two planes can be defined by two possible numbers that sum to 360 degrees. If this option is SOLID , then the angle is measu |
| `measurementDirection` | `Vector` | 子字段 | Optional Used with dimensions of type FeatureDimensionType.AXIS_DISTANCE . If this option is not set then the dimension measures the shortest distance between the axes. If this option is set then the dimension measures t |
| `measurementReferenceType` | `DimensionMeasurementReferenceType` | 子字段 | Optional Used with dimensions of type FeatureDimensionType.AXIS_DISTANCE . Specifies whether to measure to the axis ( AXIS ), the minimum extent ( MINIMUM ), or the maximum extent ( MAXIMUM ) of cylindrical faces. Defaul |
| `schemaClass` | `string` | 子字段 | Optional On regeneration a dimension with a quantity with tolerance type ToleranceType.DEFAULT will set its tolerances given the nominal value and any default tolerances specified on the part. If this field is not set th |
| `tolerances` | `ToleranceInfo` | 子字段 | Optional Contains tolerance and precision information for the specified parameter. This cannot be set if the parameter has been marked tolerant by the user. |
| `nominal` | `ValueWithUnits` | 子字段 | Required if tolerances is not undefined Required if setting tolerances, for either an existing or new parameter. For an existing feature parameter, this is usually the value of that parameter. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setDimensionedEntities-Context-map

### `setErrorEntities`  
Causes the given entities to be shown in red. This display is not rolled back even if the feature fails and the entities themselves are rolled back.

```text
setErrorEntities(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | The entities to display. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setErrorEntities-Context-Id-map

### `setExternalDisambiguation`  
Used to set external disambiguation for operations with unstable component in id. The disambiguation will be applied to results of sub-operations which otherwise don't track dependency e.g. Sketch , opPlane , opPoint

```text
setExternalDisambiguation(context is Context , id is Id , query is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `id` | `Id` | 顶层 | ends in unstable component |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setExternalDisambiguation-Context-Id-Query

### `setFeatureComputedParameter`  
Associates a FeatureScript value with a given string. This value can then be referenced in a feature name using the string. The provided value can be used in a feature name by including e.g. "#myValue" in the Feature Name Template. This can also be used to override the value of a READ_ONLY parameter as used by the feature dialog. This currently works only for Quantity, Boolean, and String parameters.

```text
setFeatureComputedParameter(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `name` | `string` | 子字段 | EXAMPLE myValue |
| `value` | — | 子字段 |  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setFeatureComputedParameter-Context-Id-map

### `setFeatureHiddenParameters`  
Hide the provided parameters from the feature dialog. Currently only supports array elements (e.g. "arrayParameter\[2\]")

```text
setFeatureHiddenParameters(context is Context , id is Id , parameters is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `parameters` | `array` | 顶层 | An array of parameter ids that we want to hide in the feature dialog. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setFeatureHiddenParameters-Context-Id-array

### `setFormAttribute`  
Attach the given FormAttribute to the bodies .

```text
setFormAttribute(context is Context , bodies is Query , attribute is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setFormAttribute-Context-Query-string

### `setFrameAuxiliaryPartAttribute`  
Attach the given FrameAuxiliaryPartAttribute to each of the entities .

```text
setFrameAuxiliaryPartAttribute(context is Context , entities is Query , attribute is FrameAuxiliaryPartAttribute )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setFrameAuxiliaryPartAttribute-Context-Query-FrameAuxiliaryPartAttribute

### `setFrameProfileAttribute`  
Attach the given FrameProfileAttribute to the frame .

```text
setFrameProfileAttribute(context is Context , frame is Query , attribute is FrameProfileAttribute )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setFrameProfileAttribute-Context-Query-FrameProfileAttribute

### `setFrameTopologyAttribute`  
Attach the given FrameTopologyAttribute to each of the entities .

```text
setFrameTopologyAttribute(context is Context , entities is Query , attribute is FrameTopologyAttribute )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setFrameTopologyAttribute-Context-Query-FrameTopologyAttribute

### `setPcbBendLinesAttribute`  
Stores an array of PcbBendLineInfo as an attribute on a face of body (typically the finished PCB model body). The attribute is stored on a face rather than the body itself so that PersistentCoordSystem values are correctly transformed when the body is patterned. Any previously stored bend lines on the body are replaced.

```text
setPcbBendLinesAttribute(context is Context , body is Query , bendLineInfos is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `context` | `Context` | 顶层 | The feature context. |
| `body` | `Query` | 顶层 | The body to store bend line information on. |
| `bendLineInfos` | `array` | 顶层 | An array of PcbBendLineInfo values describing each bend centerline. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setPcbBendLinesAttribute-Context-Query-array

### `setPcbUpDirectionAttribute`  
Stores the upDirection vector from the PCB model on a face of body as a PersistentCoordSystem so that it is automatically transformed when the body is patterned or transformed.

```text
setPcbUpDirectionAttribute(context is Context , body is Query , upDirection is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `context` | `Context` | 顶层 | The feature context. |
| `body` | `Query` | 顶层 | The body to store the up direction on. |
| `upDirection` | `Vector` | 顶层 | A unit vector representing the PCB model's up direction. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setPcbUpDirectionAttribute-Context-Query-Vector

### `setProperty`  
Sets a property on a set of bodies and/or faces. The allowed properties are listed in PropertyType . Only APPEARANCE and NAME properties are supported for faces.

```text
setProperty(context is Context , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `entities` | `Query` | 子字段 | The bodies and/or faces to apply the property to. |
| `propertyType` | `PropertyType` | 子字段 | The property to set. EXAMPLE PropertyType.APPEARANCE to change the part appearance. |
| `customPropertyId` | `string` | 子字段 | Required if propertyType is CUSTOM The id of the custom property. The property id is available from your company's custom properties page . Note that, apart from the properties whose value is a list of ids described belo |
| `value` | — | 子字段 | A Color if the propertyType is APPEARANCE , a Material if it is MATERIAL , a boolean if it is EXCLUDE_FROM_BOM , a value with mass units if it is MASS_OVERRIDE , and a string otherwise. The value should be a string for a |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setProperty-Context-map

### `setQueryVariable`  
Saves a query in a variable with the given name.

```text
setQueryVariable(context is Context , name is string , value is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setQueryVariable-Context-string-Query

### `setRoutingCurveStartVertex`  
Marks vertex as the wire vertex corresponding to the routing curve's first specified point. This lets the table always begin its traversal at the point the user actually specified first, regardless of where constructPath happens to start on a closed curve.

```text
setRoutingCurveStartVertex(context is Context , vertex is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setRoutingCurveStartVertex-Context-Query

### `setRoutingCurveTableAttribute`  
Attach the given RoutingCurveTableAttribute to the wireBody .

```text
setRoutingCurveTableAttribute(context is Context , wireBody is Query , attribute is RoutingCurveTableAttribute )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setRoutingCurveTableAttribute-Context-Query-RoutingCurveTableAttribute

### `setVariable`  
Attach a variable to the context, which can be retrieved by another feature defined later. If a variable of the same name already exists, this function will overwrite it.

```text
setVariable(context is Context , name is string , value)
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `value` | — | 顶层 | Can be any value, including an array or map with many elements. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#setVariable-Context-string-

## add（14）

### `addAuxiliaryEntities`  
Highlights entities in a given DebugColor , without printing anything.

```text
addAuxiliaryEntities(context is Context , id is Id , entities is Query , color is DebugColor )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addAuxiliaryEntities-Context-Id-Query-DebugColor

### `addAuxiliaryLine`  
Draws a line in 3D space from point1 to point2 with a chosen DebugColor for the given feature Id.

```text
addAuxiliaryLine(context is Context , id is Id , point1 is Vector , point2 is Vector , color is DebugColor )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `point1` | `Vector` | 顶层 | one endpoint of the line. |
| `point2` | `Vector` | 顶层 | the other endpoint of the line. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addAuxiliaryLine-Context-Id-Vector-Vector-DebugColor

### `addAuxiliaryPoint`  
Highlights a 3D point in a given DebugColor for the given feature Id, without printing anything.

```text
addAuxiliaryPoint(context is Context , id is Id , point is Vector , color is DebugColor )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addAuxiliaryPoint-Context-Id-Vector-DebugColor

### `addCornerBreakToSMAttribute`  
Adds an SMCornerBreak and any additional information to an SMAttribute, initializing the cornerBreaks array if necessary.

```text
addCornerBreakToSMAttribute(attribute is SMAttribute , cornerBreakMap is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addCornerBreakToSMAttribute-SMAttribute-map

### `addCosmeticThreadAttribute`  
Applies a cosmetic thread attribute to the specified entities.

```text
addCosmeticThreadAttribute(context is Context , entities is Query , cosmeticThreadData is CosmeticThreadData )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `context` | `Context` | 顶层 | The application context. |
| `entities` | `Query` | 顶层 | A query for entities to requiring thread data. |
| `cosmeticThreadData` | `CosmeticThreadData` | 顶层 | Data required to properly render tapped threads on faces. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addCosmeticThreadAttribute-Context-Query-CosmeticThreadData

### `addCustomNumberMatching`  
Extends regular expression syntax by adding \f to indicate a complete number

```text
addCustomNumberMatching(regExp is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addCustomNumberMatching-string

### `addDebugArrow`  
Draws an arrow in 3D space from from to to with a chosen DebugColor .

```text
addDebugArrow(context is Context , from is Vector , to is Vector , radius is ValueWithUnits , color is DebugColor )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `radius` | `ValueWithUnits` | 顶层 | Width of the four arrowhead lines EXAMPLE .25 * centimeter |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addDebugArrow-Context-Vector-Vector-ValueWithUnits-DebugColor

### `addDebugEntities`  
Highlights entities in a given DebugColor , without printing anything.

```text
addDebugEntities(context is Context , entities is Query , color is DebugColor )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addDebugEntities-Context-Query-DebugColor

### `addDebugLine`  
Draws a line in 3D space from point1 to point2 with a chosen DebugColor .

```text
addDebugLine(context is Context , point1 is Vector , point2 is Vector , color is DebugColor )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `point1` | `Vector` | 顶层 | one endpoint of the line. |
| `point2` | `Vector` | 顶层 | the other endpoint of the line. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addDebugLine-Context-Vector-Vector-DebugColor

### `addDebugPoint`  
Highlights a 3D point in a given DebugColor , without printing anything.

```text
addDebugPoint(context is Context , point is Vector , color is DebugColor )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addDebugPoint-Context-Vector-DebugColor

### `addFilletControlManipulator`  
Create a linear manipulator for radius or width parameter

```text
addFilletControlManipulator(context is Context , id is Id , definition is map , manipulatorEntity is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addFilletControlManipulator-Context-Id-map-Query

### `addInstance`  
Adds an instance to the instantiator (does not actually create it in a context) with the given build function. The definition can specify the configuration, the transform, and how the result is identified.

```text
addInstance(instantiator is Instantiator , build is function , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `configuration` | `map` | 子字段 | Optional The configuration of the part studio. |
| `partQuery` | `query` | 子字段 | Optional A query which evaluates to bodies in new context, to be instantiated for this instance. If absent partQuery of instantiator is used. When present, overrides partQuery of the instantiator. |
| `transform` | `Transform` | 子字段 | Optional The transform to be applied to the geometry. |
| `mateConnector` | `Query` | 子字段 | Optional A query for all mate connectors from the part studio being instantiated, specifying its coordinate system. |
| `mateConnectorId` | `Id` | 子字段 | Optional Creating feature Id of the mate connector used for transformation. |
| `mateConnectorIndex` | `number` | 子字段 | Optional Index into the creating feature of the mate connector used for transformation. |
| `name` | `string` | 子字段 | Optional The id component for this instance. Must be unique per instantiator. If it is not specified, one is automatically generated based on order. If it is specified, the query returned is qCreatedBy(id + name, EntityT |
| `identity` | `Query` | 子字段 | Optional If provided, specifies an entity whose identity controls the identity of the instance, so that queries for the instance can be robust. For example, if creating instances based on a layout sketch, one instance pe |
| `loadedContext` | `Context` | 子字段 | If a preloaded context is provided, use this context |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addInstance-Instantiator-function-map

### `addManipulators`  
Add a manipulator to this feature, which will be visible and interactable when a user edits the feature.

```text
addManipulators(context is Context , id is Id , manipulators is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `manipulators` | `map` | 顶层 | A map whose keys will match the keys of newManipulators (passed into the Manipulator Change Function), and whose values are the Manipulators to be added. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addManipulators-Context-Id-map

### `addReferenceCSysFrame`  
Adds a reference auto scaling coordinate system frame for visualization similar to triad manipulator The frame will be displayed with axes showing the specified coordinate system.

```text
addReferenceCSysFrame(context is Context , id is Id , origin is Vector , xAxisDir is Vector , zAxisDir is Vector )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `origin` | `Vector` | 顶层 | The origin point of the coordinate system |
| `xAxisDir` | `Vector` | 顶层 | The direction of the X axis (will be normalized) |
| `zAxisDir` | `Vector` | 顶层 | The direction of the Z axis (will be normalized) |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#addReferenceCSysFrame-Context-Id-Vector-Vector-Vector

## make（14）

### `makeArray`  
Create a new array with given size , filled with fillValue . Note: this is equivalent to assigning each individual array element to fillValue ; boxes and builtins will not be deep-copied.

```text
makeArray(size is number , fillValue)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeArray-number-

### `makeId`  
Returns an id specified by the given string.

```text
makeId(idComp is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeId-string

### `makeLookupFunction`  
Make a function to look up variables from the given context. Used in generated part studio code.

```text
makeLookupFunction(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeLookupFunction-Context-Id

### `makeRobustQueriesBatched`  
Generates array of robust queries for each entity of the subquery with strict identity preservation.

```text
makeRobustQueriesBatched(context is Context , subquery is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeRobustQueriesBatched-Context-Query

### `makeRobustQuery`  
Generates query robust to identity-preserving changes

```text
makeRobustQuery(context is Context , subquery is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeRobustQuery-Context-Query

### `makeSMAssociationAttribute`  
Create an association attribute with the given attributeId .

```text
makeSMAssociationAttribute(attributeId is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeSMAssociationAttribute-string

### `makeSMCornerAttribute`  
Start SMAttribute for corner.

```text
makeSMCornerAttribute(attributeId is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeSMCornerAttribute-string

### `makeSMCornerBreak`  
Create a corner break

```text
makeSMCornerBreak(cornerBreakStyle is SMCornerBreakStyle , range is ValueWithUnits , wallId is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeSMCornerBreak-SMCornerBreakStyle-ValueWithUnits-string

### `makeSMJointAttribute`  
Start SMAttribute for joint.

```text
makeSMJointAttribute(attributeId is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeSMJointAttribute-string

### `makeSMWallAttribute`  
Start SMAttribute for wall.

```text
makeSMWallAttribute(attributeId is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeSMWallAttribute-string

### `makeWrapCone`  
Make a WrapSurface for opWrap from a Cone .

```text
makeWrapCone(cone is Cone , anchorPoint is Vector , spin is ValueWithUnits )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `cone` | `Cone` | 顶层 | The definition cone for the WrapSurface . |
| `anchorPoint` | `Vector` | 顶层 | The anchor point of the WrapSurface . See WrapSurface documentation. |
| `spin` | `ValueWithUnits` | 顶层 | Angle of a counter-clockwise spin to apply to the cone 's canonical anchorDirection at the given anchorPoint about the normal at the anchorPoint . This spun direction is then used as the anchorDirection . See WrapSurface |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeWrapCone-Cone-Vector-ValueWithUnits

### `makeWrapCylinder`  
Make a WrapSurface for opWrap from a Cylinder .

```text
makeWrapCylinder(cylinder is Cylinder )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `cylinder` | `Cylinder` | 顶层 | The definition cylinder for the WrapSurface . The point at which the cylinder's coordSystem 's positive xAxis intersects the cylinder will be used as the anchorPoint . The cylinder's yAxis will be used as the anchorDirec |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeWrapCylinder-Cylinder

### `makeWrapPlane`  
Make a WrapSurface for opWrap from a Plane .

```text
makeWrapPlane(plane is Plane )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `plane` | `Plane` | 顶层 | The definition plane for the WrapSurface . The plane origin will be used as the anchorPoint and the plane x direction will be used as the anchorDirection . See WrapSurface documentation for descriptions of anchorPoint an |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeWrapPlane-Plane

### `makeWrapSurface`  
Make a WrapSurface for opWrap defined by a planar or cylindrical face.

```text
makeWrapSurface(context is Context , face is Query )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `face` | `Query` | 顶层 | A face to use as the definition face for the WrapSurface . For a planar face: The plane origin will be used as the anchorPoint and the plane x direction will be used as the anchorDirection . For a cylindrical face: The p |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#makeWrapSurface-Context-Query

## tolerant（9）

### `tolerantEquals`  
Check that two CoordSystem s are the same up to tolerance.

```text
tolerantEquals(cSys1 is CoordSystem , cSys2 is CoordSystem )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantEquals-CoordSystem-CoordSystem

### `tolerantEqualsZero`  
Returns true if value is tolerantly equal to the 0 value with the same units as value .

```text
tolerantEqualsZero(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantEqualsZero-

### `tolerantGreaterThan`  
Returns true if greater is greater than and not tolerantly equal to lesser .

```text
tolerantGreaterThan(greater, lesser)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantGreaterThan--

### `tolerantGreaterThanOrEqual`  
Returns true if greater is greater than or tolerantly equal to lesser .

```text
tolerantGreaterThanOrEqual(greater, lesser)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantGreaterThanOrEqual--

### `tolerantLessThan`  
Returns true if lesser is less than and not tolerantly equal to greater .

```text
tolerantLessThan(lesser, greater)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantLessThan--

### `tolerantLessThanOrEqual`  
Returns true if lesser is less than or tolerantly equal to greater .

```text
tolerantLessThanOrEqual(lesser, greater)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantLessThanOrEqual--

### `tolerantSort`  
Returns a sorted copy of values , where any sequence of values within tolerance of each other is sorted in the order of the original array.

```text
tolerantSort(values is array , tolerance)
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `values` | `array` | 顶层 | An array of number or ValueWithUnits . |
| `tolerance` | — | 顶层 | Tolerance for comparing elements of values . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantSort-array-

### `tolerantWithinExclusive`  
Returns true if value is tolerantly within the interval (lesser, greater) .

```text
tolerantWithinExclusive(value, lesser, greater)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantWithinExclusive---

### `tolerantWithinInclusive`  
Returns true if value is tolerantly within the interval [lesser, greater] .

```text
tolerantWithinInclusive(value, lesser, greater)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tolerantWithinInclusive---

## define（7）

### `defineAngleTolerance`  
Creates a parameter group containing angle tolerance controls for the specified field in the specified definition.

```text
defineAngleTolerance(definition is map , field is string , parentParameterName is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defineAngleTolerance-map-string-string

### `defineComputedPartProperty`  
This function takes a computed part property function and wraps it to define a computed part property. It is analogous to defineFeature , except that it is used to define computed part properties. A typical usage is something like:

```text
defineComputedPartProperty(propertyFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `propertyFunction` | `function` | 顶层 | A function that takes a context , a part Query that returns a single Part, and a definition , and that returns a value such as a number or a string or a ValueWithUnits. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defineComputedPartProperty-function

### `defineFeature`  
This function takes a regeneration function and wraps it to create a feature. It is exactly like the one-argument version of defineFeature but the additional argument enables setting default values for feature parameters when they are not passed in.

```text
defineFeature(feature is function , defaults is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `defaults` | `map` | 顶层 | A map of default parameter values for when this feature is called in FeatureScript. This does NOT control the user-visible default value when creating this feature. To change the user-visible default for booleans, enums, |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defineFeature-function-map

### `defineLengthTolerance`  
Creates a parameter group containing length tolerance controls for the specified field in the specified definition.

```text
defineLengthTolerance(definition is map , field is string , parentParameterName is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defineLengthTolerance-map-string-string

### `defineLengthToleranceExtended`  
Creates a parameter group containing length fit tolerance controls for the specified field in the specified definition.

```text
defineLengthToleranceExtended(definition is map , field is string , parentParameterName is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defineLengthToleranceExtended-map-string-string

### `defineSheetMetalFeature`  
Exposes sheet metal definition sheet body to the queries within feature.

```text
defineSheetMetalFeature(feature is function , defaults is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defineSheetMetalFeature-function-map

### `defineTable`  
This function takes a table generation function and wraps it to define a table. It is analogous to defineFeature , except for tables. A typical usage is something like:

```text
defineTable(table is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `table` | `function` | 顶层 | A function that takes a context and a definition and returns a Table or a TableArray |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#defineTable-function

## verify（7）

### `verify`  
If the condition check fails, this function throws the error.

```text
verify(condition is boolean , error)
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `condition` | `boolean` | 顶层 | The condition to test. |
| `error` | — | 顶层 | The error to throw if condition is false , where error is of type ErrorStringEnum or string . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#verify-boolean-

### `verifyNoMesh`  
Verifies that the definition[parameterName] Query does not contain mesh or mixed entities. Throws a regenError if definition[parameterName] references mesh topologies.

```text
verifyNoMesh(context is Context , definition is map , parameterName is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#verifyNoMesh-Context-map-string

### `verifyNoMeshInBody`  
Verifies no body containing the specified query contains any mesh.

```text
verifyNoMeshInBody(context is Context , definition is map , parameterName is string )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `context` | `Context` | 顶层 | The application context. |
| `definition` | `map` | 顶层 | The feature definition. |
| `parameterName` | `string` | 顶层 | The key of definition that will be accessed to find the query. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#verifyNoMeshInBody-Context-map-string

### `verifyNonemptyArray`  
Throws a regenError and marks the specified array parameter as faulty if the specified array parameter does not have any entries. A parameter declared as follows:

```text
verifyNonemptyArray(context is Context , definition is map , parameterName is string , errorToReport is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#verifyNonemptyArray-Context-map-string-string

### `verifyNonemptyQuery`  
Throws a regenError and marks the specified Query parameter as faulty if the specified Query parameter is not a Query which resolves to at least one entity. This happens when the user has not made any selection into the Query parameter, or when upstream geometry has changed such that the Query s of the Query parameter no longer resolve to anything. Should be used to check all non-optional Query parameters in a feature. By convention, errorToReport should take the form "Select parameter display name." For example, a parameter declared as follows:

```text
verifyNonemptyQuery(context is Context , definition is map , parameterName is string , errorToReport is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#verifyNonemptyQuery-Context-map-string-string

### `verifyVariableName`  
Throws an error if name is not a valid identifier or is used by a query variable.

```text
verifyVariableName(context is Context , name is string , faultyParameter is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#verifyVariableName-Context-string-string

### `verifyVariableNameIsValid`  
Throws an error if name is not a valid identifier.

```text
verifyVariableNameIsValid(name is string , faultyParameter is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#verifyVariableNameIsValid-string-string

## table（6）

### `table`  
Constructs a Table given a title, column definitions, and rows

```text
table(title, columnDefinitions is array , rows is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#table--array-array

### `tableArray`  
Constructs a TableArray given an array.

```text
tableArray(value is array )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tableArray-array

### `tableCellError`  
Constructs a TableCellError given a displayed value and an error message.

```text
tableCellError(value, error)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tableCellError--

### `tableCellWithInfo`  
Constructs a TableCellWithInfo given a displayed value and an info message.

```text
tableCellWithInfo(value, info)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tableCellWithInfo--

### `tableColumnDefinition`  
Constructs a TableColumnDefinition given an id and a name.

```text
tableColumnDefinition(id is string , name)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tableColumnDefinition-string-

### `tableRow`  
Constructs a TableRow given the cell values.

```text
tableRow(columnIdToCell is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#tableRow-map

## create（5）

### `createCosmeticThreadDataFromEntity`  
Creates a cosmetic thread data attribute to be applied to face entities using addCosmeticThreadAttribute .

```text
createCosmeticThreadDataFromEntity(threadCoordSys is CoordSystem , tappedDepth is number , threadPitch is number )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `threadCoordSys` | `CoordSystem` | 顶层 | Coordinate system used to determine the orientation and bounds of the thread. The origin of this coordinate system is considered the starting point of the thread. |
| `tappedDepth` | `number` | 顶层 | Indicates how far the thread should be rendered from the thread origin. |
| `threadPitch` | `number` | 顶层 | Distance between each adjacent thread. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#createCosmeticThreadDataFromEntity-CoordSystem-number-number

### `createCylindricalDecal`  
Creates data for a cylindrical decal. This can be applied to a face using associateDecalAttribute .

```text
createCylindricalDecal(decalId is Id , image is ImageData , cylinder is Cylinder , uvTransform is TransformUV )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `decalId` | `Id` | 顶层 | The id to for the decal |
| `image` | `ImageData` | 顶层 | The image to use for the data |
| `cylinder` | `Cylinder` | 顶层 | The cylinder definition to use for projection |
| `uvTransform` | `TransformUV` | 顶层 | A post-projection transform to apply to the decal |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#createCylindricalDecal-Id-ImageData-Cylinder-TransformUV

### `createPlanarDecal`  
Creates data for a planar decal. This can be applied to a face using associateDecalAttribute .

```text
createPlanarDecal(decalId is Id , image is ImageData , planeSystem is CoordSystem , uvTransform is TransformUV )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `decalId` | `Id` | 顶层 | The id to for the decal |
| `image` | `ImageData` | 顶层 | The image to use for the data |
| `planeSystem` | `CoordSystem` | 顶层 | The coordinate system to use for the planar projection |
| `uvTransform` | `TransformUV` | 顶层 | A post-projection transform to apply to the decal |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#createPlanarDecal-Id-ImageData-CoordSystem-TransformUV

### `createStringWithTolerances`  
Creates a StringWithTolerances wrapping the specified component.

```text
createStringWithTolerances(component)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#createStringWithTolerances-

### `createUvTransform`  
Creates a UV transform suitable for scaling, mirroring, and rotating a decal after it's been projected.

```text
createUvTransform(decalWidth is ValueWithUnits , mirrorHorizontal is boolean , decalHeight is ValueWithUnits , mirrorVertical is boolean , decalRotation is ValueWithUnits )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `decalWidth` | `ValueWithUnits` | 顶层 | The width of the decal, post-transformation |
| `mirrorHorizontal` | `boolean` | 顶层 | If true, the image will be mirrored about its center horizontally |
| `decalHeight` | `ValueWithUnits` | 顶层 | The height of the decal, post-transformation |
| `mirrorVertical` | `boolean` | 顶层 | If true, the image will be mirrored about its center vertically |
| `decalRotation` | `ValueWithUnits` | 顶层 | An amount of rotation to apply to decal about the image center. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#createUvTransform-ValueWithUnits-boolean-ValueWithUnits-boolean-ValueWithUnits

## new（5）

### `newContextWithDefaults`  
Creates a Context with default planes and an origin.

```text
newContextWithDefaults()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#newContextWithDefaults

### `newId`  
Returns an empty id.

```text
newId()
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#newId

### `newInstantiator`  
Creates a new instantiator with the specified id and default options.

```text
newInstantiator(id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#newInstantiator-Id

### `newSketch`  
Create a new sketch on an existing planar entity. The sketch coordinate system follows the canonical plane orientation and the sketch origin is the projection of the world origin onto the plane.

```text
newSketch(context is Context , id is Id , value is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `value` | `map` | 顶层 |  |
| `sketchPlane` | `Query` | 子字段 | A Query for a single, planar entity. EXAMPLE qCreatedBy(makeId("Top"), EntityType.FACE) to sketch on default "Top" plane. |
| `disableImprinting` | `boolean` | 子字段 | Optional Prevents sketchPlane from imprinting on the sketch. Default is false . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#newSketch-Context-Id-map

### `newSketchOnPlane`  
Create a new sketch on a custom plane, specified by a Plane object. The sketch coordinate system will match the coordinate system of the plane.

```text
newSketchOnPlane(context is Context , id is Id , value is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `value` | `map` | 顶层 |  |
| `sketchPlane` | `Plane` | 子字段 | EXAMPLE plane(vector(0, 0, 0) * inch, vector(0, 0, 1)) to sketch on the world XY plane. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#newSketchOnPlane-Context-Id-map

## plane（5）

### `plane`  
Create a Plane on the XY plane of a specified coordinate system.

```text
plane(cSys is CoordSystem )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#plane-CoordSystem

### `planeSectionPart`  
Split a set of parts with a plane and delete all bodies in front of the face. Unlike sectionPart, bodies which are entirely behind the split plane are retained. Any bodies not included in the target query are deleted.

```text
planeSectionPart(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `target` | `Query` | 子字段 | Bodies to be split. |
| `plane` | `Plane` | 子字段 | Plane that splits the bodies. Everything on the positive z side of the plane will be removed. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#planeSectionPart-Context-Id-map

### `planeToCSys`  
Create a coordinate system whose XY-plane is a specified plane, with its origin at the plane's origin.

```text
planeToCSys(plane is Plane )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#planeToCSys-Plane

### `planeToWorld`  
Transforms a 2D point in a Plane 's coordinates to its corresponding 3D point in world coordinates.

```text
planeToWorld(plane is Plane , planePoint is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#planeToWorld-Plane-Vector

### `planeToWorld3D`  
Returns a Transform which takes 3D points measured with respect to a Plane (such that points which lie on the plane will have a z-coordinate of approximately 0 ) and transforms them into world coordinates.

```text
planeToWorld3D(plane is Plane )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#planeToWorld3D-Plane

## box（4）

### `box3d`  
Construct a bounding box from two opposite corners.

```text
box3d(minCorner is Vector , maxCorner is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#box3d-Vector-Vector

### `box3dAllCorners`  
Returns all 8 corners of a Box3d as an array of Vectors.

```text
box3dAllCorners(bBox is Box3d )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#box3dAllCorners-Box3d

### `box3dCenter`  
Return the center of the bounding box.

```text
box3dCenter(bBox is Box3d )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#box3dCenter-Box3d

### `box3dDiagonalLength`  
Return the length of the diagonal from the minCorner to the maxCorner of the bounding box.

```text
box3dDiagonalLength(bBox is Box3d )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#box3dDiagonalLength-Box3d

## f（4）

### `fCone`  
Create a solid cone, possibly truncated.

```text
fCone(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `topCenter` | `Vector` | 子字段 | EXAMPLE vector(1, 1, 1) * inch |
| `bottomCenter` | `Vector` | 子字段 | EXAMPLE vector(0, 0, 0) * inch |
| `topRadius` | `ValueWithUnits` | 子字段 | The radius at the top center. EXAMPLE 1 * inch |
| `bottomRadius` | `ValueWithUnits` | 子字段 | The radius at the bottom center. EXAMPLE 0 * inch produces a standard, non-truncated cone. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fCone-Context-Id-map

### `fCuboid`  
Create a simple rectangular prism between two specified corners.

```text
fCuboid(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `corner1` | `Vector` | 子字段 | EXAMPLE vector(0, 0, 0) * inch |
| `corner2` | `Vector` | 子字段 | EXAMPLE vector(1, 1, 1) * inch |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fCuboid-Context-Id-map

### `fCylinder`  
Create a simple cylindrical solid between two points, with a specified radius.

```text
fCylinder(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `topCenter` | `Vector` | 子字段 | A 3D length vector in world space. EXAMPLE vector(0, 0, 0) * inch |
| `bottomCenter` | `Vector` | 子字段 | A 3D length vector in world space. EXAMPLE vector(1, 1, 1) * inch |
| `radius` | `ValueWithUnits` | 子字段 | EXAMPLE 1 * inch |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fCylinder-Context-Id-map

### `fEllipsoid`  
Create an ellipsoid (that is, a sphere scaled independently along the three major axes).

```text
fEllipsoid(context is Context , id is Id , definition is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `definition` | `map` | 顶层 |  |
| `center` | `Vector` | 子字段 | EXAMPLE vector(0, 0, 0) * inch |
| `radius` | `Vector` | 子字段 | The three radii, as measured along the x, y, and z axes. EXAMPLE vector(0.5 * inch, 1 * inch, 2 * inch) |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#fEllipsoid-Context-Id-map

## lookup（4）

### `lookupTableEvaluate`  
Convert a table expression in string form into a ValueWithUnits.

```text
lookupTableEvaluate(expression is string )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `expression` | `string` | 顶层 | Currently the following forms are supported: EXAMPLE {number} {units} EXAMPLE {number}/{number} {units} EXAMPLE {number} {number}/{number} {units} Where {number} is nnn> or inf EXAMPLE {} indicate an entity, <> indicate  |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#lookupTableEvaluate-string

### `lookupTableFixExpression`  
insert plus sign and parenthesis as needed to make a valid expression

```text
lookupTableFixExpression(expression is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#lookupTableFixExpression-string

### `lookupTableGetValue`  
Extract the value portion of expression/value maps or evaluate expressions. value maybe an expression or a value with units

```text
lookupTableGetValue(value)
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#lookupTableGetValue-

### `lookupTablePath`  
Creates a lookupTablePath .

```text
lookupTablePath(source is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#lookupTablePath-map

## start（4）

### `startFeature`  
（无描述）

```text
startFeature(context is Context , id is Id )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#startFeature-Context-Id

### `startTimer`  
Starts the timer associated with the string timer or resets it. Use with printTimer(string) .

```text
startTimer(timer is string )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#startTimer-string

### `startTracking`  
Generates a tracking query, which will evaluate to entities derived from subquery in features between startTracking and when query is evaluated. If secondarySubquery is specified, the query would evaluate to entities derived from both objects. If trackPartialDependency is set to true, query would also include entities that are not exclusively derived from subquery1. Optional field lastOperationId can be used to specify the starting operation of tracking. Use example:

```text
startTracking(context is Context , arg is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#startTracking-Context-map

### `startTrackingIdentity`  
Generates a tracking query, which will evaluate to the new entities inheriting the identity of subquery evaluation result.

```text
startTrackingIdentity(context is Context , subquery is Query )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#startTrackingIdentity-Context-Query

## transform（4）

### `transform`  
Returns the transformation that transforms the line from to the line to (including the origin) using the minimum rotation angle.

```text
transform(from is Line , to is Line )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#transform-Line-Line

### `transformBox3d`  
Return a box aligned with transformed coordinate system containing the input box

```text
transformBox3d(boxIn is Box3d , transformation is Transform )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#transformBox3d-Box3d-Transform

### `transformResultIfNecessary`  
Applies transformation to bodies created by operation with id if transform argument is non-trivial

```text
transformResultIfNecessary(context is Context , id is Id , transform is Transform )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#transformResultIfNecessary-Context-Id-Transform

### `transformUV`  
Construct a TransformUV using the matrix argument for rotation and scaling and the vector argument for translation.

```text
transformUV(linear is Matrix , translation is Vector )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#transformUV-Matrix-Vector

## all（3）

### `all`  
Returns true if and only if all elements of an array, when passed into the checkFunction , return true .

```text
all(arr is array , checkFunction is function )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array of elements to be checked. |
| `checkFunction` | `function` | 顶层 | A unary function that returns a boolean. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#all-array-function

### `allCombinations`  
Creates all possible combinations from arrays of values for each element.

```text
allCombinations(arr is array )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `arr` | `array` | 顶层 | An array of arrays, where each array represents all possible values for the given array's index in the returned arrays. |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#allCombinations-array

### `allSolidsAndClosedComposites`  
Returns an array of maps for all modifiable non-mesh solids and closed composites. Each map has a key part , which maps to a query for the solid or composite and bodies , which maps to either the solid or all constituent bodies. This is useful for iterating over what a user may consider to be "individual parts" in a context.

```text
allSolidsAndClosedComposites(context is Context )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#allSolidsAndClosedComposites-Context

## boolean（3）

### `booleanPatternScopePredicate`  
Used by body-creating pattern feature preconditions to allow post-creation booleans with surfaces or solids, specifying the merge scope (or "Merge with all") for that boolean.

```text
booleanPatternScopePredicate(booleanDefinition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#booleanPatternScopePredicate-map

### `booleanStepScopePredicate`  
Used by body-creating feature preconditions to allow post-creation booleans, specifying the merge scope (or "Merge with all") for that boolean.

```text
booleanStepScopePredicate(booleanDefinition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#booleanStepScopePredicate-map

### `booleanStepTypePredicate`  
Predicate which specifies a field operationType of type NewBodyOperationType . Used by body-creating feature preconditions such as extrude, revolve, sweep or loft.

```text
booleanStepTypePredicate(booleanDefinition is map )
```

#### 参数说明

无参数。

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#booleanStepTypePredicate-map

## hole（3）

### `holeDefinition`  
Returns a new HoleDefinition .

```text
holeDefinition(profiles is array , optionalParameters is map )
```

#### 参数说明

| 参数 | 类型 | 层级 | 说明 |
|---|---|---|---|
| `optionalParameters` | `map` | 顶层 |  |
| `faceNames` | `string` | 子字段 | Optional See HoleDefinition . |

#### 返回值

无返回值（`void`）。

来源：https://cad.onshape.com/FsDoc/library.html#holeDefinition-array-map

### `holeProfile`  
Returns a new circular HoleProfile at a given position in relation to the end of the range of the positionReference . See HolePositionReference for further detail about the range of the positionReference .

```text
holeProfile(positionReference is HolePositionReference , position is ValueWithUnits , radius is ValueWithUnits , optionalParameters is map )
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

来源：https://cad.onshape.com/FsDoc/library.html#holeProfile-HolePositionReference-ValueWithUnits-ValueWithUnits-map

### `holeProfileBeforeReference`  
Returns a new circular HoleProfile at a given position in relation to the beginning of the range of the positionReference . See HolePositionReference for further detail about the range of the positionReference . This type of profile is useful as the first profile of a hole, such that if the hole cylinder intersects the first target at a slanted or otherwise irregular face, the first profile is backed up enough such that when the hole tool is subtracted from the target, there is no undesirable overhang left behind.

```text
holeProfileBeforeReference(positionReference is HolePositionReference , position is ValueWithUnits , radius is ValueWithUnits , optionalParameters is map )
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

来源：https://cad.onshape.com/FsDoc/library.html#holeProfileBeforeReference-HolePositionReference-ValueWithUnits-ValueWithUnits-map

---

> 生成命令：`node _local-dev/onshape-spec/build-fsdoc-layer-doc.cjs helper`。
> 修改 `functions.json` 后重新生成；不要手工编辑本文件。
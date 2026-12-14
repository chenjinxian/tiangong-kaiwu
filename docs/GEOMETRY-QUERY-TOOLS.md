# 几何查询工具契约（AI 查询建模结果）

> 目标：让 AI 在建模完成后能查询 **body / 体积 / 质心 / 表面积 / 特征树 / 草图 / 拓扑引用**，
> 而不是只能读 FsDoc 的函数目录。
>
> 关联：`docs/reference/onshape/FSDOC-QUERY-SUBSET.md`（q*/ev* 参考函数）、
> `luban-backend/modeling-server`、`tiangong-kaiwu/luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`。

## 1. 两件事不要混

| 层 | 例子 | 能否直接查 LubanCAD 模型 |
|---|---|---|
| FsDoc `q*` / `ev*` | `qCreatedBy`、`evBox3d`、`evMassProperties` | **不能**。它们只在 Onshape FeatureScript 上下文里执行 |
| 运行时查询工具 | `list_bodies`、`get_mass_properties`、`get_feature_tree` | **能**。通过 modeling-server RPC 读取当前模型 |

FsDoc 的 q/ev 子集用于**理解查询语义和字段**；AI 真正要查几何，必须调用运行时工具。

## 2. 现有可用工具（已接 RPC）

| 工具 | RPC | 返回 | 状态 |
|---|---|---|---|
| `list_bodies` | `getBodies(iModelKey, partStudioId?)` | `BodyInfo[]`：`bodyKey`、`name?`、`active`、`sourceFeatureId?`、`authored?` | 可用 |
| `get_mass_properties` | `getMassProperties(iModelKey, partStudioId?)` | `MassPropertiesDto[]`：`bodyKey`、`volume`、`centroid`、`surfaceArea?` | 可用 |
| `get_feature_tree` | `getFeatureTree(iModelKey, partStudioId?)` | `FeatureTreeEntry[]` | 可用 |
| `list_sketches` | `listSketches(iModelKey, partStudioId?)` | `SketchSummaryDto[]` | 可用 |
| `get_sketch` | `getSketch(iModelKey, sketchId, partStudioId?)` | `SketchDto` | 可用 |
| `get_variables` | `getVariables(iModelKey, partStudioId?)` | `VariableDto[]` | 可用 |
| `resolve_face_ref` | `resolveFaceRef(iModelKey, elementId, subEntityId)` | `{ ok, ref?, error? }` | 可用 |
| `resolve_edge_ref` | `resolveEdgeRef(iModelKey, elementId, subEntityId)` | `{ ok, ref?, error? }` | 可用 |

AI 用这些已经可以回答：

- 模型有几个 body、哪些是 active/authored；
- 每个 body 的体积、质心、表面积；
- 特征树结构、每个特征来自哪个 body；
- 草图列表与草图几何；
- 变量表；
- 面/边拓扑引用是否可解析。

## 3. 还缺的查询能力

| 工具 | 需要返回 | 对应 FsDoc 语义 | 状态 |
|---|---|---|---|
| `get_body_bounds` | 每个 body 的 AABB/min/max/center | `evBox3d`、`box3d` | 缺 RPC |
| `get_topology_summary` | body 的 face/edge/vertex 数量与类型分布 | `qGeometry`、`qEntityType` | 缺 RPC |
| `query_entities` | 按类型/曲面类型/半径/法向/sourceFeatureId/相邻关系过滤 | `qCreatedBy`、`qBodyType`、`qAdjacent`、`qNthElement` | 缺 RPC |
| `get_face_info` | 面的类型、面积、法向、半径、相邻边 | `evFaceTangentPlane`、`evFaceNormalAtPoint` | 缺 RPC |
| `get_edge_info` | 边的类型、长度、端点、相邻面 | `evEdgeTangentLine`、`evLength` | 缺 RPC |
| `measure_distance` | 点/面/边/体之间的距离 | `evDistance` | 缺 RPC |
| `check_interference` | 两组 body 的最小距离/是否相交 | `evDistance`（近似） | 缺 RPC |

## 4. 推荐实现路径

```text
modeling-server
  └─ GeometryQueryService（只读，包装 native/BRep 查询）
       ├─ getBodyBounds
       ├─ getTopologySummary
       ├─ queryEntities
       ├─ getFaceInfo / getEdgeInfo
       └─ measureDistance / checkInterference
            ↓
      LubanFeatureRpcInterface（新增只读 RPC）
            ↓
      AI Gateway / MCP 工具
            ↓
      AI 查询建模结果
```

原则：

1. **只读**：几何查询不写事务，不触发 rebuild。
2. **按 bodyKey / topologyId 查询**：复用现有 `BodyInfo`、`MassPropertiesDto`、`resolveFaceRef` 的标识体系。
3. **失败显式**：不可查询时返回具体错误，不返回 0 或空数组冒充成功。
4. **AI 工具化**：每个查询对应一个 MCP tool，输入/输出走 JSON schema，避免让 AI 直接拼 RPC。

## 5. FsDoc q/ev → 运行时工具映射

| FsDoc 函数 | 运行时工具 | 说明 |
|---|---|---|
| `qCreatedBy` | `query_entities { sourceFeatureId }` | 按创建特征过滤 |
| `qBodyType` | `query_entities { bodyType }` | solid/sheet/wire/point |
| `qGeometry` / `qEntityType` | `query_entities { entityType, surfaceType }` | 面/边/顶点/曲线类型 |
| `qAdjacent` | `query_entities { adjacentTo }` | 相邻拓扑 |
| `evBox3d` | `get_body_bounds` | 包围盒 |
| `evMassProperties` | `get_mass_properties` | 体积/质心/表面积/惯性 |
| `evDistance` | `measure_distance` / `check_interference` | 距离/干涉 |
| `evFaceTangentPlane` / `evFaceNormalAtPoint` | `get_face_info` | 面法向/切线 |
| `evEdgeTangentLine` | `get_edge_info` | 边切线/端点 |

## 6. AI 使用建议

- 建模完成后先调 `list_bodies` + `get_mass_properties`，拿到 body 清单和体积/质心；
- 需要拓扑细节再调 `get_topology_summary` / `query_entities`（待实现）；
- 需要验证尺寸/间隙时调 `measure_distance`（待实现）；
- 不要调用 FsDoc `q*` / `ev*` 本身；它们只是语义参考。

机器可读契约：`docs/architecture/geometry-query-tools.json`。

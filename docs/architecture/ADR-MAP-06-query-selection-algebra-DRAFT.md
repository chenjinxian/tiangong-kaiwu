# ADR-MAP-06：Query/Selection 代数（契约草案，Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> **本 ADR 全部为契约草案；实现、测试与验收状态均为 `not-run`。**
> 日期：2026-12-05
> 关联：MAP v2.1（MAP-I18、WP-06C、AT-17）、ADR-MAP-01/02/03/04/05、
> `ONSHAPE-OP-LAYER-SPEC.md`、`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §2.5/3.13.2。
> 影响面：shared 查询/选择 DTO、FeatureDefinition 输入、QueryEngine、
> GeometryContext provenance、Query Variable、草图外部引用、UI 选择器与 dirty closure。
> 本 ADR 只使用公开、脱敏事实；不包含私有路径、密钥、native 构建证据或客户数据。

---

## 1. 背景与当前事实

1. 当前没有统一 `QuerySpec/SelectionSpec`；裸 `FaceRef[]` 会丢失传播、上游、集合与
   Query Variable 意图，并形成静默改指风险。
2. Onshape 55 个几何 op 的实体输入共享 Query 语义；我们采用层语义，不照搬函数或局部 ID。
3. D.2/D.3：`qCreatedBy` 查询新 isocline/shadow edge；`qSplitBy` 查询分割面，
   non-steep/visible 面恒为 `front`。
4. `opPattern.instanceNames` 标识实例；`opMergeContexts.trackThroughMerge` 把 source
   查询映射到 target context。二者都不能退化为数组下标或几何猜测。
5. Part Studio 要求点击切换、range、两种框选、Create Selection、filter/min/max，以及
   Loft/Boundary/pattern/path 的有序选择与 Reorder。
6. ADR-MAP-03 已决定 ID-first、RefScope、精确 revision/config 与 fail-closed；
   ADR-MAP-04 已把 `{kind:"query", value:QuerySpec}` 纳入 `ParamValue`。

## 2. 决策

### 2.1 总原则与持久引用

- **每个几何选择输入持久化 `QuerySpec`（设计意图）+ 可选 compiled `PersistentRef[]`；
  禁止只存 `FaceRef[]`。** 直接点击也表达“恰好这些稳定实体”，故归一为 `literal`。
- QuerySpec 保存 seed、传播、来源与集合关系，在 pinned revision/config 上求值；
  compiled refs 只是可失效缓存，不是第二事实源或 stale fallback。
- `FaceRef/EdgeRef/VertexRef/BodyRef/PlaneRef/CurveRef/SurfaceRef/RegionRef/
  MateConnectorRef` 都是 `PersistentRef`；遵循 ADR-MAP-03，`PartRef` 不等于 `BodyRef`，
  内核 handle/ECInstanceId/面积下标不得进入 QuerySpec。
- **Q-1 勘误（2026-12-06 已批准）**：v2 写读边界使用
  `identity-v2.PersistentRefV2`（14-kind、`refVersion:2`、完整
  `PersistedRefScope`）；`OutputRef` 不进 `PersistentRef` 联合，仅在显式
  `outputRefs`（`CompiledQueryV2`/`QueryResolutionV2`）与
  `ResolvedOutputAnchorBindingV2.outputRef` companion 承载；不新增第二联合。

```ts
// 拓扑/几何引用（编译后的 PersistentRef 拓扑部分）
type TopologyPersistentRef =
  | FaceRef | EdgeRef | VertexRef | BodyRef | PlaneRef | CurveRef | SurfaceRef
  | RegionRef | MateConnectorRef;

// 选择目标引用（比拓扑更广）：Part/Feature/Sketch/子实体也必须可表示，
// 不得把 Part/Feature/Sketch 强制压缩成 BodyRef（PartRef ≠ BodyRef）。
type PersistentRef =
  | TopologyPersistentRef
  | { kind: "part"; scope: RefScope; partId: string }
  | { kind: "feature"; scope: RefScope; featureId: string; portId?: string }
  | { kind: "sketch"; scope: RefScope; sketchId: string }
  | { kind: "sketchEntity"; scope: RefScope; sketchId: string; entityId: string }
  | { kind: "sketchVertex"; scope: RefScope; sketchId: string; vertexId: string; role: string };

type QueryEntityKind = "body" | "face" | "edge" | "vertex" | "plane" | "curve" | "surface";
type GeometryOpId = string; // versioned OpPlan 内的显式逻辑 ID；不是数组下标或 RPC FeatureOp.opId
```

`GeometryOpId` 采用共享 opaque 规则：非空、已 trim、非纯数值/十六进制/指数形式
（`"42"`、`"0x20000000001"`、`"1e3"` 等 ECInstanceId/tree-id/下标形态 fail-closed），
且不是原型冲突名（`__proto__`/`constructor`）；registry/name 形式（如
`"op-created-1"`）合法。生产者不得把存储 handle、ECInstanceId 或 iModel tree id
当作 op id 写入 QuerySpec。

### 2.2 唯一 `QuerySpec` 代数

```ts
type QuerySpec =
  | { kind: "entity"; entity: QueryEntityKind; within?: QuerySpec;
      where?: EntityPredicate }
  | { kind: "createdBy"; geometryOpId: GeometryOpId; entity?: QueryEntityKind }
  | { kind: "modifiedBy"; geometryOpId: GeometryOpId; entity?: QueryEntityKind }
  | { kind: "splitBy"; geometryOpId: GeometryOpId; side: "front" | "back";
      entity?: "face" | "edge" | "body" }
  | { kind: "ownerBody"; of: QuerySpec }
  | { kind: "adjacent"; of: QuerySpec; relation: AdjacencyRelation;
      entity: QueryEntityKind; sameBody?: boolean }
  | { kind: "tangent"; of: QuerySpec; entity: "face" | "edge";
      continuity?: "G1" | "G2" | "G3" }
  | { kind: "convexity"; of: QuerySpec; value: "convex" | "concave" | "tangent" }
  | { kind: "pattern"; seed: QuerySpec; patternOpId?: GeometryOpId;
      instanceNames?: string[]; includeSeed: boolean }
  | { kind: "propagate"; seed: QuerySpec; rule: PropagationRule }
  | { kind: "upstreamFeature"; featureId: FeatureId; portId?: string;
      entity?: QueryEntityKind; provenance?: "created" | "modified" | "all" }
  | { kind: "variable"; name: string } // 当前 WorkspaceRef 内、按 historyPosition 可见
  | { kind: "trackThroughMerge"; mergeOpId: GeometryOpId; source: QuerySpec }
  | { kind: "union"; operands: [QuerySpec, QuerySpec, ...QuerySpec[]] }
  | { kind: "intersect"; operands: [QuerySpec, QuerySpec, ...QuerySpec[]] }
  | { kind: "subtract"; left: QuerySpec; right: QuerySpec }
  | { kind: "literal"; refs: PersistentRef[] };

interface EntityPredicate {
  bodyKind?: "solid" | "sheet" | "wire" | "curve" | "point" | "plane" |
             "mateConnector" | "composite";
  geometry?: "planar" | "cylindrical" | "conical" | "spherical" | "other";
  construction?: boolean;
}
type AdjacencyRelation =
  | "facesOfEdges" | "edgesOfFaces" | "verticesOfEdges" | "edgesOfVertices"
  | "facesOfFaces" | "bodiesOfEntities";
```

- `createdBy` 只取 created，`modifiedBy` 只取已有但被修改的实体，不与 consumed 混集。
  D.5 `ownExistingImprints=true` 可显式把既有 imprint 标为该 op created。
- `splitBy` 使用 split-side provenance，不按法向/质心猜侧。D.2 front=non-steep，D.3
  front=visible；back 分别为 steep/invisible（含 edge-on）。零新边是合法空集。
- `ownerBody` 按 BodyId 去重；`adjacent/tangent` 按拓扑与声明连续性扩展。`convexity`
  本版只承诺 edge 的邻面法向分类，其他类型为 `unsupported`。
- `upstreamFeature` 绑定 FeatureId/port，只读 historyPosition 可见的 valid output；
  禁止未来特征、隐藏 cache 读和名称猜测。
- `patternOpId` 可在 capture 省略，提交前必须归一到唯一 pattern（0=stale、多个=
  ambiguous）。instanceNames distinct/non-empty 且与 transforms 等长；持久身份仍是
  FeatureInstanceId/Path，instanceName/index 不是身份，seed 顺序由 ordered input 保留。
- `trackThroughMerge` 只经 merge 的 source→target id-map；source context 此后不可用。
  每个 source ref 必须唯一映射，禁止最近几何或全局 ID 搜索。

### 2.3 SelectionSpec、SelectionInput 与稳定序列化

```ts
type SelectionMode = "toggle" | "range" | "box-inside" | "box-crossing";
type SelectionEntityKind = QueryEntityKind |
  "sketchEntity" | "sketchVertex" | "region" | "mateConnector" | "feature";

type SelectionFilter =
  | { kind: "entity"; allow: SelectionEntityKind[] } // allow 内为 OR
  | { kind: "bodyKind"; allow: EntityPredicate["bodyKind"][] }
  | { kind: "geometry"; allow: EntityPredicate["geometry"][] }
  | { kind: "region"; sketchId?: SketchId }
  | { kind: "feature"; interfaceIds?: string[] };

interface SelectionSpec {
  filters: SelectionFilter[];       // 不同 filter 维度为 AND；不匹配不得进入选择集
  min: number;                      // 整数，>=0
  max: number | null;               // null=不限；否则 >=min
  mode: SelectionMode;
  ordered: boolean;
  propagation?: PropagationRule[];  // 该字段允许的 Create Selection 操作
}
interface SelectionInput {
  scope: RefScope;                  // 明确继承/跨文档作用域；禁止 head fallback
  spec: SelectionSpec;
  query: QuerySpec;                 // 持久设计意图；ParamValue kind="query" 的 value
  compiled?: CompiledQuery;         // 派生、可丢弃；不是提交时的替代事实源
}
interface CompiledQuery {
  queryHash: string; sourceToken: SnapshotToken; config: ConfigContext;
  refs: PersistentRef[]; resolutionDigest: string; resolverVersion: string;
}
```

- toggle 对未选项追加、已选项移除；ordered 保留追加顺序，移除不重排。range 仅用于
  Feature list 且持久化 FeatureId 而非行号。左→右 box-inside，右→左 box-crossing；
  Ctrl+拖动反选，清空只影响当前编辑会话。
- 屏幕坐标/行号只是 capture 事件；accept 经 filter 归一为 literal/传播 QuerySpec，
  重建不得重放屏幕框选。
- **Loft profiles、Boundary U/V、pattern seed、guide/path 必须 ordered 并提供 Reorder。**
  Loft/Boundary 使用有序 profile/query 数组，各项独立校验 cardinality；Reorder 只改顺序，
  不重选、不改 ref。path 连通性、guide/profile 相交性另行校验。
- 版本化 strict JSON：kind 必填，unknown key/高版本 fail-closed；无函数、kernel handle、
  裸 id、屏幕坐标。literal 与有序 operands 保序；无序结果按持久身份去重，仅为 digest
  canonical sort，不改用户顺序。undefined 不序列化，absent/null 按 schema 唯一归一。

### 2.4 Create Selection 传播映射

```ts
type PropagationRule =
  | { operator: "protrusion" | "pocket" | "hole" | "fillet" | "bounded";
      domain: "face"; boundary?: QuerySpec }
  | { operator: "tangent"; domain: "face" | "edge"; continuity?: "G1" | "G2" | "G3" }
  | { operator: "loop"; domain: "edge"; chain: "closedLoop" | "connected" }
  | { operator: "equal"; domain: "edge"; measure: "length" | "radius" }
  | { operator: "parallel"; domain: "edge" }
  | { operator: "pattern"; domain: "face" | "edge";
      patternOpId?: GeometryOpId; instanceNames?: string[] };
```

| Create Selection | 归一化 QuerySpec | 硬约束 |
|---|---|---|
| 面 Protrusion/Pocket/Hole/Fillets | `propagate` 对应 operator | 同 owner body；用 feature/topology provenance，非面积/形状相似猜测 |
| 面 Tangent connected | `tangent` 或 canonical `propagate:tangent` | 跨共享边按声明 continuity 扩展 |
| 面 Bounded faces | `propagate:bounded` + boundary | 边界必须有效且闭合；否则 fail-closed |
| 面/边 Select patterns | `pattern` / `propagate:pattern` | seed→pattern 唯一；instanceName 仅过滤/元数据 |
| 边 Tangent connected | `tangent` | 按共享顶点与连续性扩展，禁止 nearest-edge |
| 边 Loop/chain connected | `propagate:loop` | closedLoop 与 connected 不混用；分叉需显式规则或 ambiguous |
| 边 Equal length/radius | `propagate:equal` | measure 明确；比较使用 eval/kernel 数值容差，非建模 Tolerance DTO |
| 边 Parallel | `propagate:parallel` | 方向谓词确定；不支持的非线性边为 unsupported |

传播是后端 QuerySpec 算子，前端只发 seed 与 rule，不得自行遍历后把结果伪装成设计
意图。错误 domain、空 boundary、分叉未裁决、未知 operator 均不得产生部分选择。

### 2.5 pinned 解析、cardinality 与 op-local 边界

```ts
interface SnapshotToken { changesetId: string; journalSeq: number;
  sessionId: string; branchId: string }
interface QueryResolutionContext {
  sourceToken: SnapshotToken;
  scope: RefScope;                 // versionRef 与 changesetId 一致；含精确 ConfigContext
  historyPosition: number;
  domain: "documentAnchor" | "geometryContext";
  geometryContextId?: string;      // domain=geometryContext 时必填
  readConsistency: "mvccPinned" | "recheckAndRetry";
}
type QueryResolution =
  | { status: "resolved"; refs: PersistentRef[]; diagnostics: [] }
  | { status: "stale"; reason: "missing" | "revision"; diagnostics: QueryDiagnostic[] }
  | { status: "ambiguous"; reason: "multipleMatches"; diagnostics: QueryDiagnostic[] }
  | { status: "unsupported"; reason: string; diagnostics: QueryDiagnostic[] };
interface QueryEvaluation {
  resolution: QueryResolution;
  cardinality: { count: number; min: number; max: number | null;
    ok: boolean; code?: "tooFew" | "tooMany" | "invalidRange" | "wrongType" };
  resolutionDigest: string;
}
```

- 只有 `resolution.status==="resolved" && cardinality.ok` 才能进入 validate→plan；
  否则 fail-closed、零写，last-healthy 仅显示且阻断下游。
- **0**：literal/命名 ref 缺失或 tombstone => `stale:missing`；动态集合可为空，min>0
  时 tooFew，仅 min=0 可提交空集。
- **1**：ID-first 唯一解析且 scope/config/revision 一致才成功；revision 不符为
  `stale:revision`。类型/filter 不匹配不得静默丢弃后凑数。
- **>1**：单 ref、exactly-one 子查询或 source→target 映射有多个不同候选 =>
  `ambiguous`。合法集合可多项；超 max 为 tooMany，绝不取 first/截断。union 同 ref
  可去重；不同实体共用同一持久 ID 必须 ambiguous。
- `unsupported` 用于未知 kind/高版本、未实现传播或无稳定能力的顶点；不得降级为
  area/index/centroid/nearest/bounding-box。

**两层解析（与 ADR-MAP-02 一致）**：

1. MS 只在 sourceToken+config 解析文档/会话锚点（body、草图、plane、RegionRef、
   MateConnectorRef、Query Variable、已物化 OutputRef），随 EvalRequest 下发 refs、
   diagnostics 与 queryResolutionDigest。
2. `createdBy/modifiedBy/splitBy` 及依赖同计划前序 op 的
   `pattern/trackThroughMerge/adjacent/tangent` 在 GS 的 GeometryContext/id-map 求值。
   含 op-local 子节点的子树归 GS；锚点由 MS 注入，GS 不回调。
3. GeometryOpId 在同一 versioned OpPlan 中唯一、显式、可重放；引用不存在、未来、
   自身或 failed op 均失败。op2 只能读 op1 provenance，不能查文档 head。
4. `trackThroughMerge` 逐 ref 唯一映射（0=stale、>1=ambiguous、无能力=unsupported）。
   op-local ref 物化为带 outputRevision 的 PersistentRef 后才可作文档锚点；禁止把
   临时 kernel id 存回 params。
5. 请求/回执回显 token、config、command、digest；MS 写回事务内重查 token、租约和
   digest，不一致零写。preview/commit 共用解析/plan，preview 零写。

**锚点绑定（混合 MS/GS 查询树的必须字段）**：

```ts
// 每个 QuerySpec 节点有稳定的版本化 nodeId/canonical path；
// MS 下发的不是扁平 refs，而是 锚点节点→refs 的绑定，供 GS 对号入树。
interface ResolvedAnchorBinding {
  queryHash: string;        // 该 QuerySpec 子树的规范化 hash（含 nodeId 结构）
  nodeId: string;           // 锚点节点在 QuerySpec 树中的稳定 ID/canonical path
  refs: PersistentRef[];    // 该锚点节点解析到的引用（而非整棵树的扁平集合）
  diagnostics: QueryDiagnostic[];
}
// EvalRequest 携带 resolvedAnchorBindings[]；
// queryResolutionDigest 由 (queryHash 全集 + 每个 binding 的 refs/diagnostics) 计算，
// 保证 GS 能把注入 refs 正确对号到对应的锚点子查询，而不是猜测归属。
```

- 没有 nodeId/binding 的混合查询树，GS 无法知道注入 refs 属于哪个锚点子查询；
  因此 **QuerySpec 节点 ID/canonical path + `resolvedAnchorBindings[]` 是两层解析的
  硬契约**，不是可选优化。digest 必须覆盖 binding 结构与内容，供写回一致性校验。

### 2.6 Query Variable 与 dirty closure

```ts
interface QueryVariableRow {
  kind: "queryVariable"; id: QueryVariableId; name: string; description?: string;
  historyPosition: number; paramsVersion: number; query: QuerySpec;
}
```

- Query Variable 是 history 行；名称遵循 ADR-MAP-04、大小写敏感且 scope 内唯一。
  下游以 `{kind:"variable", name}` 按名绑定，**不展开成静态集合**。selection/criteria/
  convexity/upstreamFeature 归一为 literal/entity+predicate/convexity/upstreamFeature，
  再以 union/subtract/intersect 组合。
- 可见性由消费方 historyPosition 决定；前向、未知名、重复名、循环/自引用均
  fail-closed。rename 在同一 command 更新全部下游绑定；move 后重新校验可见性。
- 显式依赖 `queryVariableRow -> 消费 feature`，并传递 upstreamFeature、literal refs、
  config 与嵌套 variable。编辑 query、rename/move、config 或上游 revision 变化使闭包
  dirty；只重算 compiled refs/artifact，不改写 QuerySpec。cache key 含 queryHash、
  name/history 解析结果、token、config 与 digest。

### 2.7 与草图引用的集成

- `RegionRef` 作为 compiled PersistentRef 时遵循 ADR-MAP-03 的 ID-first+signature
  校验；QuerySpec 不得重新引入 `regionIndex`、面积排序或 loop 下标。
- ADR-MAP-05 的 `SketchBindingRef` 继续用于 entity/curve/vertex/origin/external
  约束绑定，不把 sketch local id 强转为 FaceRef/EdgeRef。外部几何经
  `SketchExternalReference.source: QuerySpec | PersistentRef` 接入本 ADR，并保存
  sourceRevision/sourceConfig/resolutionState/entityToSource。
- 投影/Use/Intersection 的 QuerySpec 变化驱动 external ref 与草图 dirty；只有唯一
  映射才更新 `entityToSource`。禁止求解时 nearest-point 重绑，Region/profile 提取与
  profileEligible 仍归 ADR-MAP-05，本 ADR 不另造 region 语义。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 只存 FaceRef/EdgeRef 数组 | 拒绝 | 丢失传播、上游与集合意图；不能驱动 Query Variable |
| 前端保存临时选择/自行传播 | 拒绝 | 前后端语义漂移，无法复现、审计或 fail-closed |
| 直接暴露 FeatureScript Query/kernel handle | 拒绝 | authoring API/内核命名不是持久平台契约 |
| **QuerySpec + 可选 compiled refs + SelectionSpec** | **采用** | 设计意图、稳定身份、交互与求值共用同一契约 |
| Query Variable 展开为静态数组 | 拒绝 | 失去位置、动态下游联动与依赖闭包 |
| MS 解析全部查询 / GS 解析全部查询 | 拒绝 | 前者看不到计划内新实体；后者不得持 briefcase/回调 |
| **MS 文档锚点 + GS op-local 两层解析** | **采用** | 与 GeometryService 纯函数边界及 provenance 一致 |

## 4. 后果

### 正面
- 55 op 与 122 接口可复用同一选择词汇；传播、顺序、变量不再逐 feature 重造。
- 用户意图、编译结果和几何 artifact 分离，可重放、可审计、可做 dirty closure。
- op-local 查询有明确 provenance 与进程边界，避免回调、head fallback 和静默改指。

### 负面/风险
- 需要完整 entity provenance/id-map；缺 created/split-side/merge 映射时必须显式
  unsupported，不能假装 QueryEngine 已完成。
- 有序查询、传播与集合运算增加 schema/缓存/迁移复杂度；性能须靠编译与 digest，
  而非牺牲正确性。
- 旧数组只能恢复 literal 意图，无法可靠反推当年未保存的传播/顺序；会有重选成本。

## 5. 迁移与回滚

1. 旧 FaceRef/EdgeRef/BodyRef 数组 dual-read，并在 scope、BodyId、TopologyRef 唯一
   映射后包装为 `literal`；无法唯一映射 => legacy-unresolved + 重选，不静默迁移。
2. 旧 tangentPropagation 等布尔值仅在语义逐项等价时迁移为显式 QuerySpec；不得
   反推 protrusion/pocket/hole/fillet/bounded 或框选意图。旧数组顺序可保留为 ordered，
   未记录顺序不得伪造 Loft/Boundary/pattern 顺序。
3. RegionRef/SketchBindingRef 按 ADR-MAP-03/05 先完成稳定身份迁移；签名仅 matcher，
   旧 nearest-point 不得成为周期性 query resolver。
4. 新写只写 QuerySpec；compiled cache 带 resolverVersion/token/config/queryHash，
   任一项不符即丢弃重算。preflight 未全绿则零写，compiled 旧值不得兜底。
5. 回滚保留 legacy reader；旧 reader 不能理解新代数时执行 read-only 写冻结。只有
   经测试且语义无损的 down-migration 才可回写，禁止展开 Query Variable/传播后宣称
   等价回滚。迁移期禁止新 feature family，禁止冻结 manifest/schema/ports。

## 6. 验收（全部 `not-run`）

- **AT-17 Query/selection**：每种 QuerySpec 与 strict JSON round-trip；toggle/range/
  box-inside/box-crossing、filter/min/max、clear/反选；无序 digest 稳定且有序数组不
  被 canonical sort 改指。
- **AT-17 传播**：§2.4 每行正/负例；错误 domain、开边界、loop 分叉、非线性
  parallel/equal、重复 pattern instanceName、多个 pattern owner 全 fail-closed。
- **AT-17 op 语义**：D.2 created isocline + front non-steep；D.3 created shadow edge +
  front visible/edge-on invisible；D.5 ownExistingImprints；created/modified/consumed
  不混集；split 无新边时为空而非伪造。
- **AT-17 有序**：Loft Reorder 保 ref 且改变预期截面顺序；Boundary U/V 不串；pattern
  seed 首位与 instanceNames 对应；guide/path Reorder 后冷开/undo 保持，连通性负例不
  被顺序掩盖。
- **AT-17 Query Variable**：selection/criteria/convexity/upstreamFeature 与并/差/交；
  名称/重复/前向/循环负例；rename 同事务更新；move 改变可见性；编辑与 config 变化
  精确驱动 dirty closure，无静态展开。
- **AT-17 解析**：0/1/>1、min=0、tooFew/tooMany、stale(missing|revision)、
  ambiguous、unsupported 全部零写且不取 first；无 area/index/centroid/nearest fallback。
- **AT-24/AT-17 联动**：同一 OpPlan 内 op2 查询 op1 created/split 产出，GS 无回调；
  trackThroughMerge 0/1/>1；stale token/config/digest 写回拒绝，preview 零写；
  混合 MS/GS 查询树必须有 nodeId + resolvedAnchorBindings 对号，缺失即 fail-closed。
- **AT-01/02 联动**：split/merge/pattern/copy/fork/cold-open/undo 后 QuerySpec
  0 silent retarget；RegionRef exact resolve；SketchExternalReference 唯一映射或失败。
- 证据进入 `scripts/map-harness/corpus/{query,selection,identity}` 与真栈 AT-17；
  未执行前不得把本契约草案登记为 full/pass。

## 7. 不宣称

- 不宣称 QueryEngine、Selection UI、Query Variable、传播或 ordered Reorder 已实现；
  不宣称 55 op/122 接口已经接入，亦不宣称 Onshape parity。
- 不宣称所有顶点/拓扑身份稳定、所有 kernel 传播可支持；未知能力必须 unsupported。
- 不宣称本 ADR 定义了全部 protrusion/pocket/hole/fillet 识别算法或 region 提取语义。
- 不宣称 Stage 1、AG1/AG2/AG3、G0/G1 关闭，不宣称生产/HA/多用户就绪。
- 不宣称本签字产生独立 ARB/Legal 意见；许可项保持 blocked。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（契约草案；实现/验收 not-run）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |

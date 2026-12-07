# AIRR — AG1 QuerySpec/SelectionSpec 代数与两层解析（Owner approved 2026-12-06）

> 状态：**Owner approved 2026-12-06**（签字人 chenjinxian；scope 为本 AIRR §1/§9
> 范围；非附条件批准，见 `AG1-OWNER-DECISION-PACKET-2026-12-06.md` OD-04）。
> 实现授权在 scope 内有效，但仍受 Q-1 ADR-MAP-06 §2.1 勘误、Q-2 nodeId 规则、
> 实现级 ADR（如需要）、schema/迁移评审、私有仓评审与 paired release 等实施门约束。
> **不等于独立 ARB/Security/Legal 意见；不等于格式冻结；不等于实现完成；
> 不等于 release；不改变 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动。**
> 待决/阻塞项保留，转**实施待解项**，不因批准关闭。
> 日期：2026-12-06
> Owner：chenjinxian（owner-acting；非独立 ARB/Security/Legal）
> 关联 Issue/需求：MAP v2.1 AG1/WP-06C 骨架、AG2/WP-06C、AG3/WP-04A/07；
> `AG1-EXECUTION-PLAN-2026-12-06.md` W7；ADR-MAP-06（Query/Selection）、
> ADR-MAP-03（PersistentRef/RefScope）、ADR-MAP-02（GS 两层解析/写回校验）、
> ADR-MAP-01（四平面/唯一 evaluator）、ADR-MAP-04（ParamValue/Query Variable）。
> 预计影响仓：`luban-cad/packages/{shared,viewer,editor}`、`luban-cad/apps/web`；
> 私有 `luban-backend`/modeling-server（类别级）；未来 GeometryService（AG3）；
> Hub/webhook-agent 无接口变更。
> 是否需要 ADR：**不需要新增**——ADR-MAP-06/02/03/04/01 已覆盖本范围；若实现
> 超出这些契约（新 RPC/schema/传播算法/GS 进程接口），必须另立 ADR。
> **Owner 批准后的实施门**：Q-1 仍需 Owner 另行批准 ADR-MAP-06 §2.1 勘误
> （唯一 `PersistentRefV2`），Q-2 需采纳 CH-Q2-01..05；二者不因本 AIRR 批准而关闭。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

- 当前没有统一 `QuerySpec/SelectionSpec`：几何输入以裸 `FaceRef`/`EdgeRef`/
  `BodyRef` 数组或前端选择表达，丢失传播、上游、集合、顺序与 Query Variable 意图；
  解析结果无可持久化的 `resolved/stale/ambiguous/unsupported` 状态（ADR-MAP-06 §1.1）。
- 前端选择是会话级 `CanvasSelection`（`apps/web/src/modules/part-studio/types.ts`）：
  face/edge 带 `ownerBodyKey` + `LubanTopologyId` 或 `cacheId`，vertex 无持久契约，
  无 scope/revision/config/digest；`selection-authority.ts` 明确 `selectionSet` 只是
  part 元素投影，子实体不进入 iTwin `SelectionSet`。
- 后端对几何选择只有 `resolveFaceRef`/`resolveEdgeRef` 单子实体解析 RPC
  （shared 1.87.0），返回 `LubanTopologyId`/`FilletEdgeRef`，不是 QuerySpec，
  也不含 body/kind/validity/cardinality/scope（ADR-MAP-03 §2.2）。
- 没有 ordered selection/Reorder、Create Selection 传播、Query Variable 的通用契约。
  目标：冻结 QuerySpec/SelectionSpec 代数、两层解析边界（MS 文档锚点 vs GS
  op-local）、解析四态、有序选择/传播/查询变量、cache/digest 与安全权威，使
  55 op/122 接口和草图外部引用共享同一选择词汇，而不是每个 feature 自造。

### 1.2 可观察验收标准（实现后必须逐项有证据）

| # | 验收 |
|---|---|
| A1 | QuerySpec 全代数（entity/createdBy/modifiedBy/splitBy/ownerBody/adjacent/tangent/convexity/pattern/propagate/upstreamFeature/variable/trackThroughMerge/union/intersect/subtract/literal）strict JSON round-trip；kind 必填、unknown key/高版本 fail-closed；无函数/kernel handle/裸 id/屏幕坐标。 |
| A2 | SelectionSpec 的 filters/min/max/mode（toggle/range/box-inside/box-crossing）/ordered/propagation 可序列化；filter 维度 AND、不匹配不得进入选择集；min/max 与 exactly-one/cardinality 校验一致。 |
| A3 | 有序选择：toggle 追加顺序保留、移除不重排；range 仅用于 Feature list 且持久化 FeatureId 而非行号；左→右 box-inside、右→左 box-crossing、Ctrl+拖动反选；Loft/Boundary/pattern seed/guide/path 有序且 Reorder 只改顺序不改 ref。 |
| A4 | Create Selection 传播（protrusion/pocket/hole/fillet/bounded/tangent/loop/equal/parallel/pattern）由后端 QuerySpec 算子求值；错误 domain/开边界/分叉未裁决/未知 operator 不得产生部分选择。 |
| A5 | Query Variable 是 history 行；下游按 `{kind:"variable", name}` 绑定而非静态展开；名称/重复/前向/循环/自引用 fail-closed；rename 同事务更新、move 改变可见性、编辑/config/上游 revision 精确驱动 dirty closure。 |
| A6 | 解析四态：`resolved` 且 cardinality.ok 才进入 validate→plan；0=stale:missing（或 min=0 空集）、1=ID-first 唯一、>1=ambiguous（合法集合除外）、不支持=unsupported；绝不取 first、截断或回退 area/index/centroid/nearest/bounding-box。 |
| A7 | `resolvedAnchorBindings`：每个 QuerySpec 节点有稳定版本化 `nodeId`/canonical path；MS 下发 `{queryHash,nodeId,refs,diagnostics}` 对号绑定；`queryResolutionDigest` 覆盖 queryHash 全集 + 每个 binding 的 refs/diagnostics；缺失即 fail-closed。 |
| A8 | 两层解析：MS 只解析文档/会话锚点（body/草图/平面/RegionRef/MateConnectorRef/Query Variable/已物化 OutputRef）；`createdBy/modifiedBy/splitBy` 及依赖同一 OpPlan 前序 op 的 `pattern/trackThroughMerge/adjacent/tangent` 由 GS 在 GeometryContext/id-map 内求值、不回调 MS；同一计划内 op2 查询 op1 产出有双 op 用例。 |
| A9 | compiled refs 只是可失效缓存：带 queryHash/sourceToken/config/resolutionDigest/resolverVersion；任一不匹配即丢弃重算；写回事务内重查 token/租约/digest，不一致零写；preview 零写。 |
| A10 | 安全/权威：QuerySpec 只含 `PersistentRef`/scope，不含 ECInstanceId/内核 handle/面积或数组下标；前端不得自行传播后伪装设计意图；解析/读遵循同一 ACL/scope/租约；诊断 locale-neutral、无私有路径/密钥。 |
| A11 | 旧 FaceRef/EdgeRef/BodyRef 数组可 dual-read 为 `literal`；只有唯一映射才迁移；旧 tangentPropagation 等布尔值只在语义逐项等价时迁移；无法反推的传播/顺序/框选意图保留 legacy-unresolved 并要求重选；迁移/回滚有 fixture。 |

### 1.3 规范/参考证据

- **Part Studio v1.1**：`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §2.5.3（点击切换/
  范围/框选/Create Selection 传播）、§2.5.4（统一引用类型）、§3.13.2（query_variable：
  selection/criteria/convexity/upstreamFeature + 并/差/交）。
- **OP v0.6**：`ONSHAPE-OP-LAYER-SPEC.md` D.2/D.3（`qCreatedBy` 查询 isocline/
  shadow edge；`qSplitBy` 的 front=non-steep/visible，back=steep/invisible）；
  op 输入是 Query，不是已解析 FaceId 列表。
- **ADR-MAP-06** §2.1–2.7（QuerySpec 代数/SelectionSpec/传播/pinned 解析/两层解析/
  Query Variable/草图集成）、§3/§5/§6（方案比较/迁移/AT-17）。
- **ADR-MAP-02** §2.2（`EvalRequest`/`ArtifactManifest`、`resolvedAnchorBindings`、
  stale-base 写回重查）、§2.4（snapshot token/读一致性/cache key）；ADR-MAP-03
  §2.2/§2.4（PersistentRef/RefScope/TopologyRef、解析四态）；ADR-MAP-04 §2.1/§2.4/
  §2.6（`ParamValue kind="query"`、Query Variable history 行、cache key/digest）。
- **当前代码**：`LubanFeatureRpcInterface.ts`（`resolveFaceRef`/`resolveEdgeRef`、
  `FaceRef`/`FilletEdgeRef`/`LubanTopologyId`、`SketchExternalReferenceDto`）、
  `OnshapeSelectTool.ts`、`selection-authority.ts`、`sketch-use-candidates.ts`、
  `FeatureTree.tsx`；`itwinjs-core/core/backend/src/IModelDb.ts`（`createQueryReader`）、
  `core/common/src/{ECSqlReader,ConcurrentQuery}.ts`。
- **可执行参考切片**：`scripts/map-harness/corpus/query/algebra.json`（32 cases，
  `run-query.mjs`）、`corpus/gs/service.json`（11 cases，`run-gs.mjs`）；它们是合成
  参考模型，**不是产品查询引擎**。

### 1.4 非目标（明确不做）

- 不在本 AIRR 内写实现代码、不启动 live 栈、不改 shared/backend/web 产品代码。
- 不实现 GeometryService/QueryEngine runtime（AG3）；不实现 55 op/122 接口全部接入。
- 不定义 protrusion/pocket/hole/fillet 的完整识别算法或所有 kernel 传播能力；
  无稳定能力必须 `unsupported`。
- 不允许前端自行实现 Create Selection 传播；不新增第二套选择权威/选择状态机。
- 不宣称 Onshape parity、AG1/Stage 1/G0/G1 关闭；不改变任何 Gate。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | ECSql/EC 查询、BIS 元素读取、标准选择 | `IModelDb.createQueryReader`/`QueryBinder`、`ConcurrentQuery`、`ECSqlReader`/`ECSqlStatement`；`SelectionSet`/`SelectionTool`/`ElementSetTool` | `core/backend/src/IModelDb.ts`、`core/common/src/{ECSqlReader,ConcurrentQuery}.ts`、`core/frontend/src/{SelectionSet.ts,tools/SelectTool.ts,tools/ElementSetTool.ts}` | **复用** BIS/EC 文档级读与元素选择；ECSql 不能表达 qCreatedBy/qSplitBy/tangent 拓扑传播，不把它当 QuerySpec 契约 |
| luban-cad/packages/editor | 子实体拾取/几何缓存/标准选择工具 | `LocateSubEntityTool`、`ElementGeometryCacheFilter`、`SubEntityProps`、`solidModelingIpc.getSubEntityGeometry/getClosestPoint/deleteSubEntities` | `frontend/src/ElementGeometryTool.ts`、`common/src/EditorBuiltInIpc.ts`、`backend/src/EditBuiltInCommand.ts` | **复用**拾取/几何缓存/单子实体解析；不把 editor 工具当 QueryEngine |
| luban-cad/packages/viewer | 选择高亮/装饰件/连接 | 视口选择、`HiliteSet`、草图/拓扑装饰件 | `src/viewport/`、`src/connection/` | **复用**显示/高亮；装饰件不参与选择事实 |
| luban-cad/packages/shared | `LubanTopologyId`、`FaceRef`/`FilletEdgeRef`、`SketchExternalReferenceDto`；`LubanFeatureRpcInterface` 1.87.0；会话级 `CanvasSelection` 在 web | `src/rpc/LubanFeatureRpcInterface.ts`；`apps/web/src/modules/part-studio/types.ts` | **扩展 + 迁移**：新增 QuerySpec/SelectionSpec/SelectionInput/CompiledQuery/QueryResolution/QueryVariableRow/ResolvedAnchorBinding；不建并行 DTO |
| luban-cad/apps/web | `OnshapeSelectTool`、选择权威、FeatureDialog/Loft/Pattern 输入、草图 Use 候选 | `tools/modeling/OnshapeSelectTool.ts`、`internal/selection-authority.ts`、`internal/sketch-use-candidates.ts`、`dialogs/FeatureDialog.tsx` | **复用**拾取/高亮/顺序 UI；`CanvasSelection` 仍为会话投影；前端候选枚举不得成为传播权威 |
| 私有 backend `modeling-server` | 现有 FeatureService 内 refs 解析（非统一 QuerySpec）、`resolveFaceRef`/`resolveEdgeRef` 单子实体解析、EDE、solved-cache | 私有仓源码；公开只看到 shared RPC 契约 | **扩展**：document-anchor QuerySpec resolver、Query Variable、digest、preflight；op-local 交给未来 GS；不写私有路径 |
| 未来 GeometryService（AG3） | 纯函数 GeometryContext、OpRegistry/OpPlan、QueryEngine、id-map/provenance | ADR-MAP-02 §2.1–2.2；`scripts/map-harness/lib/gs-protocol.mjs` 参考切片 | **新建/AG3**：op-local 查询在 GS 内求值，不回调 MS；本 AIRR 只冻结契约/验收 |
| 私有 `webhook-agent` | 不适用 | — | **不适用** |
| `imodel-native` | 不适用（查询代数在 MS/GS，不在 native kernel） | — | **不适用** |
| `imodelhub-services` | 不适用（无 Query RPC/schema） | Hub REST 契约 | **不适用**；不改 Hub |
| 官方 clients/BisSchemas | EC/BIS 类型与元素读取 | `itwinjs-core` link | **复用** EC/BIS；没有 QuerySpec 语言可直接复用 |
| DanQing/参考项目 | Onshape Query/Selection 行为参考 | Part Studio/OP 规格、Onshape Help | **只读行为参考**；不复制/链接 GPL/研究代码 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策（复用/扩展/fork/新建） | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| QuerySpec 代数/严格序列化 | 无 iTwin 等价物；ADR-MAP-03 PersistentRef/RefScope | 契约已批准；实现未开始 | **新建 shared 契约**（ADR-MAP-06 §2.2） | 裸 FaceRef 数组丢失意图；不暴露 FeatureScript Query/kernel handle | MIT/项目自有 |
| 文档锚点解析 | `IModelDb.createQueryReader`/`ConcurrentQuery`、现有 MS `resolveFaceRef`/`resolveEdgeRef` | EC 读可覆盖 body/草图/平面等元素；现有 resolver 只到 `LubanTopologyId` | **复用 + 扩展**：EC 读作底层；resolver 包装为 `PersistentRef`/TopologyRef | 不建第二套数据库/查询语言；不把 ECSql 当公共 QuerySpec | MIT/项目自有 |
| 子实体/拓扑解析 | editor `LocateSubEntityTool`、`getSubEntityGeometry`、`getClosestPoint`、`resolveFaceRef` | 拾取/单子实体完整；无 QuerySpec/无 scope/validity | **扩展**：保留拾取作为 UI 输入；解析改 ID-first + `TopologyRef` | 不做 nearest/area/centroid fallback；不让 cacheId 成为持久身份 | MIT |
| 选择 UI/模式 | `OnshapeSelectTool`、`SelectionTool`/`SelectionSet`、现有 toggle/框选 | pick/hilite 完整；SelectionSpec/ordered/传播未统一 | **扩展**：SelectionInput 绑定现有 UI；保留唯一选择权威（X-03） | 不建第二套选择状态机；屏幕坐标/行号只作 capture | MIT |
| 子实体选择结果持久化 | `CanvasSelection`（ownerBodyKey/topologyId/cacheId） | 会话级，无 scope/config/revision | **迁移**为 `SelectionInput{scope,spec,query}` + compiled refs；CanvasSelection 不持久 | cacheId 只在工具活跃期有效；不能用裸 topology 当全局身份 | MIT/项目自有 |
| Create Selection 传播 | ADR-MAP-06 §2.4 表、Part Studio §2.5.3；map-harness `query-engine.mjs` 参考 | 规格完整；产品无通用引擎 | **新建后端 QuerySpec 算子**（GS/WP-04A），复用参考模型做 fixture | 前端传播无法复现/审计；不建第二套选择逻辑 | MIT/项目自有 |
| 有序选择/Reorder | 现有 Feature list/对话框选择顺序；Part Studio §2.5.3 | 顺序仅 UI 临时态；无持久 ordered 契约 | **扩展** SelectionSpec.ordered + ordered QuerySpec operands；Reorder 只改顺序 | 不把数组下标/行号当身份；不 canonical sort 改变用户顺序 | MIT/项目自有 |
| Query Variable | ADR-MAP-04 §2.4 history 行/ParamValue；ADR-MAP-06 §2.6 | 契约已批准；当前变量是独立表（MAP SD-5） | **扩展**变量服务为 history 行；Query Variable 存 QuerySpec | 不展开成静态集合；不建第二套变量/查询语义 | MIT/项目自有 |
| 解析四态/cardinality | ADR-MAP-03 §2.4、ADR-MAP-06 §2.5 | 契约已批准；现有 resolver 无四态 | **扩展**统一 QueryResolution/Digest；错误码 stable | 不取 first/截断/area/nearest；不把 unsupported 降级 | MIT/项目自有 |
| cache/digest | ADR-MAP-02 §2.3–2.4 的 CAS/cache key/snapshot token | 基础设施契约已批准；实现未开始 | **复用**完整求值键 + QueryHash/Digest；compiled refs 可丢弃 | 不建第二套 cache；queryHash 不是输出身份 | MIT/项目自有 |
| 测试/证据 | `scripts/map-harness/run-query.mjs`（32 cases）、`run-gs.mjs`（11 cases）、现有 selection 单测 | 参考切片可执行；不是产品 | **复用并扩展**；产品实现后补 StandaloneDb/真栈 | 不新建测试框架；不以合成 runner 替代真栈 | MIT/项目自有 |

**规则**：优先复用；新建必须证明现有 API/工具/参考实现不满足。参考实现是规格，不是素材。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | SelectionInput/SelectionSpec UI、ordered/Reorder、Create Selection、Query Variable、dirty closure、错误码本地化 | 旧 `CanvasSelection` 仍为会话态；accept 时归一为 QuerySpec；旧数组 dual-read | 走 shared RPC；不新增 native | 单测 + 真栈 e2e（选择模式/传播/有序/变量） | shared→backend→web 同批 |
| shared | QuerySpec/SelectionSpec/SelectionInput/CompiledQuery/QueryResolution/QueryVariableRow/ResolvedAnchorBinding；`ParamValue kind="query"`；`SketchExternalReference.source` | 严格 JSON/版本化；旧 FaceRef/EdgeRef 数组迁移为 literal；interfaceVersion bump | RPC 方法/参数 additive；不新增 REST DTO | shared 契约/round-trip/hash 测试 | P0 契约冻结/`contract-freeze.json` 更新 |
| viewer | 选择高亮/装饰件、Reorder 视觉；不持查询权威 | 无 | 无 | 高亮/视觉单测 | 随 shared 重建（shared→editor→viewer→web） |
| editor | 复用 `LocateSubEntityTool`/`getSubEntityGeometry`；无 QuerySpec 实现 | 无 | 无 | 现有 editor 测试 | 若 shared 导出变化按顺序重建 |
| itwinjs-core | 预期不改；ECSql/SelectionSet 复用 | 无 | 若改：登记 `docs/ITWINJS_CORE_MODIFICATIONS.md` + Rush 重建 | 上游回归 | 不在本 AIRR 范围 |
| imodel-native | 不改 | 无 | 无 | — | 无 |
| modeling-server | 文档锚点 QuerySpec resolver、Query Variable、compiled cache/digest、preflight、写回重查 | 旧 params 数组迁移；`paramsVersion`；legacy-unresolved | RPC 扩展；不持第二套图数据库 | StandaloneDb + 真栈 + AT-17 | 私有仓与 shared 配对 |
| GeometryService（AG3） | `QueryEngine` 运行时、`resolvedAnchorBindings`、id-map/provenance、digest | 无 BIS schema；GeometryContext 临时 | GS typed IPC；纯函数、无回调 | AT-24/AT-17 双 op 用例 | AG3 里程碑，非本 AIRR |
| webhook-agent | 不改 | 无 | 无 | — | 无 |
| hub/DanQing | Hub 不改 schema；DanQing 未接入 | 无 | 无 | — | 无 |

- **版本兼容矩阵**：批准时点 `LubanFeatureRpcInterface` 1.87.0（2026-12-07 R1 后
  当前 1.88.0，ADR-MAP-16 DRAFT）；QuerySpec 进入
  `ParamValue`/Feature params 后必须 bump `interfaceVersion` 并更新
  `docs/architecture/contract-freeze.json`。旧客户端/旧后端只读或 dual-read；
  未知高版本 fail-closed；禁止 zod strip 静默丢查询字段。
- **配对 PR**：shared + 私有 MS + web；op-local 部分与未来 GS 的 PR 另批（AG3）。
- **发布顺序**：shared → editor → viewer → web；MS 私有产物配对；本 AIRR 不产生
  发布，AG1 仅冻结契约/原型，不冻结 manifest/schema/ports。

---

## 5. 数据/事务/安全

### 5.1 数据事实源与持久化边界

- **设计意图与缓存**：`QuerySpec` 持久化在 Feature/Sketch 输入 params（ADR-MAP-04
  `ParamValue kind="query"`）；`CompiledQuery{queryHash,sourceToken,config,refs,
  resolutionDigest,resolverVersion}` 只是派生 cache，不是第二事实源或 stale fallback。
- **会话输入**：屏幕坐标、框选方向、行号、`CanvasSelection.cacheId` 只属于 capture
  事件；accept 后必须经 filter 归一为 literal/传播 QuerySpec；重建不得重放屏幕框选。
- **Query Variable**：`{kind:"queryVariable", name, historyPosition, paramsVersion,
  query}` 是 history 行；下游按名绑定，不展开静态集合；rename/move/编辑/上游
  revision/config 变化驱动 dirty closure。`queryResolutionDigest` 覆盖 queryHash
  全集 + 每个 anchor binding 的 refs/diagnostics，不是输出身份。
- **下游消费**：只有 `resolution.status="resolved" && cardinality.ok` 才进入
  validate→plan；stale/ambiguous/unsupported 保留 last-healthy 只显示、阻断
  BOM/导出/特征求值/AI（ADR-MAP-03 §2.4）。

### 5.2 从旧 FaceRef 数组/前端选择迁移

| 旧事实 | 新契约 | 迁移规则 |
|---|---|---|
| 裸 `FaceRef[]`/`EdgeRef[]`/`BodyRef[]` | `literal` QuerySpec + 可选 compiled refs | 在 scope/body/TopologyRef 唯一映射后包装；不唯一 => legacy-unresolved + 重选 |
| 旧 `tangentPropagation` 等布尔值 | 显式 `tangent`/`propagate` QuerySpec | 只在语义逐项等价时迁移；不反推 protrusion/pocket/hole/fillet/bounded 或框选意图 |
| 旧数组顺序 | ordered operands（Loft/Boundary/pattern seed/guide/path） | 已记录顺序可保留；未记录顺序不得伪造 |
| `SketchExternalReferenceDto`（数字 entityIds/localEntityId/LubanTopologyId） | `SketchExternalReference.source: QuerySpec/PersistentRef` + sourceRevision/sourceConfig/resolutionState/entityToSource | 唯一映射才更新；歧义/缺失保留旧投影状态并 fail-closed；不把局部 id 当模型引用 |
| `CanvasSelection`（会话） | `SelectionInput{scope,spec,query,compiled?}` | 会话选择不持久；accept 时归一；cacheId 不得进入 QuerySpec |
| `LubanTopologyId{nodeId,entityId}` / `resolveFaceRef` 结果 | `TopologyRef{scope,body,kind,persistentId,validity,cardinality}` | 先完成 ADR-MAP-03 身份迁移；未迁移前不得把裸 topology id 冻结为新写契约 |
| Region/`regions:number[]` | `RegionRef{regionId,signature}` | 按 ADR-MAP-03/05 先完成 Region 身份；签名只做 matcher；不引入 regionIndex/面积排序 |

- **版本**：Feature/Sketch params 使用 `paramsVersion`；旧 reader 只读降级；
  未知高版本 fail-closed；旧 fixture 至少覆盖 literal 面/边、tangentPropagation、
  有序 profile 数组、external refs、Query Variable（若已有）。
- **Query Variable** 的 name/重复/前向/循环/rename/move 负例必须与 ADR-MAP-04
  §2.3/§2.4 一致；`type:"any"` 等未定义值模型 fail-closed。

### 5.3 解析、cardinality 与两层边界

- **cardinality**：0 个（literal/命名 ref 缺失/tombstone）=> `stale:missing`，动态集合
  为空时 min>0 = tooFew，仅 min=0 可提交空集；1 个必须 ID-first 唯一且
  scope/config/revision 一致，revision 不符 = `stale:revision`；>1 个（单 ref/
  exactly-one/映射多候选）=> `ambiguous`，合法集合可多项，超 max=tooMany，绝不取
  first/截断；不同实体共用同一持久 ID 必须 ambiguous。
- **unsupported**：未知 kind/高版本/未实现传播/无稳定能力的顶点；不得降级为
  area/index/centroid/nearest/bounding-box。
- **MS 文档锚点**：body/草图/平面/RegionRef/MateConnectorRef/Query Variable/
  已物化 OutputRef 在 pinned `{changesetId,journalSeq,sessionId,branchId}` + config
  上解析，下发 `resolvedRefs`、`resolvedAnchorBindings`、diagnostics、
  `queryResolutionDigest`。
- **GS op-local**：`createdBy/modifiedBy/splitBy` 及依赖同一 OpPlan 前序 op 的
  `pattern/trackThroughMerge/adjacent/tangent` 在 GS 的 GeometryContext/id-map 内
  求值，不回调 MS；op-local ref 物化为带 `outputRevision` 的 PersistentRef 后才可
  作文档锚点；引用不存在/未来/自身/failed op 均失败。混合树必须有 `nodeId`/
  canonical path + `resolvedAnchorBindings[]` 对号，缺失即 fail-closed。
- **AG1/AG2 边界**：本 AIRR 可准备 QuerySpec/SelectionSpec/文档锚点 resolver 与
  fixture；op-local **runtime** 属 AG3/WP-04A，不得在 AG1 假装 GS 已存在。

### 5.4 cache/digest 与 stale-base

- 完整求值 cache key 含 params/definition/config/kernel/solver/tolerance/seed/
  queryResolutionDigest/revision（ADR-MAP-02 §2.4）；`{token range, port}` 只作
  失效辅助索引，不是主键。
- `queryHash` 对 QuerySpec 规范化（kind/nodeId/version/anchor 结构）；literal 与
  有序 operands 保序；无序结果仅 canonical sort 用于 digest，不改用户顺序。
- 写回事务内重查当前 token/写租约/fencing/digest；任一不一致拒绝响应、零写；
  preview/commit 共用解析/plan，preview 零写；慢 GS 结果不得覆盖新会话状态。
- 读一致性采用 MVCC/pinned read 或 recheck-and-retry 之一（ADR-MAP-02 §2.4）；
  不得用裸 `sessionId`/`branchId` 排序，跨 epoch 用 ancestry/fencing。

### 5.5 有序选择、传播与 Query Variable

- **模式**：toggle 未选项追加/已选项移除，ordered 保留追加顺序且移除不重排；
  range 仅 Feature list，持久化 FeatureId 而非行号；左→右 box-inside、右→左
  box-crossing、Ctrl+拖动反选；屏幕位置只是 capture，重建不得重放框选。
- **ordered operands**：Loft profiles、Boundary U/V、pattern seed、guide/path 必须
  ordered 且提供 Reorder；各项独立 cardinality；Reorder 不重选/不改 ref；path
  连通性/guide-profile 相交性另行校验。
- **传播**：后端算子（protrusion/pocket/hole/fillet/bounded/tangent/loop/equal/
  parallel/pattern）；同 owner body、provenance、声明 continuity；分叉/开 boundary/
  未知 operator 不得部分选择；前端只发 seed + rule。
- **Query Variable**：selection/criteria/convexity/upstreamFeature 归一为
  literal/entity+predicate/convexity/upstreamFeature，再 union/subtract/intersect；
  下游按名绑定；rename 同 command 更新全部绑定；move 后重新校验可见性；循环/
  重复名/前向引用 fail-closed；缓存按 queryHash/name/history/token/config/digest。

### 5.6 安全、权限与事务

- **权威**：后端 QueryEngine/GS 是唯一传播权威；前端不得自行遍历后把结果伪装成
  设计意图。当前 `internal/sketch-use-candidates.ts` 在 UI 侧枚举面候选并调用
  `getSubEntityGeometry`/`resolveFaceRef`，只能作为显示/输入辅助，产品化前必须
  收敛为 seed + QuerySpec，不得成为持久选择权威。
- **引用安全**：QuerySpec 不得含 ECInstanceId、内部 kernel handle、面积/质心/
  数组下标、屏幕坐标；所有 PersistentRef 带 `RefScope`，禁止 head fallback；
  跨文档/版本/config 先完成 ADR-MAP-03 契约。
- **权限/审计**：解析/读遵循现有读 ACL/scope；写回仍走 BriefcaseTxns/写租约；
  Query Variable/ordered selection 的写与 feature 同一事务/审计。记录
  queryHash/resolutionDigest/actor/opId（若 envelope 尚无 opId/baseRevision，
  登记为 AG4 前置，不伪造幂等）；诊断 locale-neutral、无私有路径/密钥/native 证据。
- **失败语义**：stale/ambiguous/unsupported/tooFew/tooMany 零写并返回结构化错误；
  不静默 no-op；不把旧 compiled refs 当 stale fallback；保留 last-healthy 但阻断
  下游。

---

## 6. 性能与渲染

- **预算**：单次 document-anchor 解析 p95、QuerySpec 编译/digest p95、传播/
  cardinality 校验 p95、大选择集去重成本；hover/pick 不得触发全文档遍历。
- **规模**：1k feature/5k constraint、数百面/边集合、pattern 多实例、有序
  Loft/Boundary；记录 queryHash/cache 命中率、IPC 次数、digest 稳定性。
- **缓存**：compiled refs 按完整求值键缓存；queryHash 规范化只做一次；无序结果
  只在 digest 时 canonical sort；不得每次 hover 重建 QuerySpec。
- **渲染**：选择高亮/预览继续走 iTwin `HiliteSet`/标准 decorations；不新增自定义
  shader/渲染管线；选择 UI 不影响 tile/cache；装饰件只显示。
- **视觉基线**：选中/悬停/框选/ordered profile 的视觉以 Onshape live 截图为准；
  本 AIRR 不宣称像素 parity，只要求现有选择样式不回退。

---

## 7. 测试证据

| 层级 | 计划/现有证据 | 状态 |
|---|---|---|
| 单元 | QuerySpec 全 kind strict JSON round-trip；queryHash 规范化/有序保序；SelectionSpec filters/min/max/mode/ordered；传播表逐行；Query Variable rename/move/循环/重复；0/1/>1/cardinality；anchor bindings/digest | 计划；现有 `OnshapeSelectTool.test.ts`、`useOnshapeSelection.test.tsx`、`selection-authority.test.ts`、`sketch-box-select.test.ts` 只覆盖旧选择 |
| 参考 harness | `scripts/map-harness/corpus/query/algebra.json` 32 cases（`run-query.mjs` 可执行）、`corpus/gs/service.json` 11 cases（`run-gs.mjs`） | 参考模型通过有意义，但**不是产品证据**；不得记 full |
| StandaloneDb | 私有 MS：pinned revision/config 解析、ECSql 文档锚点、`resolveFaceRef` 包装、trackThroughMerge、stale token 零写、cold-open/undo、旧数组迁移 | 计划；私有仓证据，不写路径 |
| 真栈 e2e | 选择 toggle/range/box、Create Selection、有序 Loft/Boundary/Reorder、Query Variable 下游联动、op2 查询 op1（GS 存在后）；现有 `apps/web/e2e/sketch-entity-select.spec.ts` 等 | 计划；当前无 QuerySpec 产品 e2e |
| 视觉/性能 | 选择高亮/框选/Reorder 视觉；解析/传播 p95；大选择集 | 计划；需 Owner 定预算 |
| 失败注入/负路径 | unknown kind/高版本、缺 nodeId/binding、stale/ambiguous/unsupported、mixed revision、前端自行传播、area/nearest fallback、kernel handle/ECInstanceId 入 spec | 计划；全部 fail-closed |
| known-red | 本 AIRR 不新增 known-red；既有基线以 `docs/README.md`/专题证据为准，本次未运行 | 未运行 |

- 触碰 iModel/RPC/schema/选择事务的改动必须有**真栈**证据；jsdom-only 不宣称完成。
- 未执行 case 不写 PASS/full；`needs-review`/`live-required` 项在裁决前不得冻结字段。

---

## 8. 回滚与发布

- **回滚方式**：保留 legacy FaceRef/EdgeRef reader 为只读；新 QuerySpec 写路径按
  feature family 灰度；关闭新写后旧读继续；compiled refs/cache 可整体丢弃；
  迁移期不冻结 manifest/schema/ports。
- **数据迁移回滚**：旧数组/布尔值保留、新字段 additive；不批量改写；无法无损
  down-migration 时 read-only 写冻结；禁止把 Query Variable/传播展开后宣称等价
  回滚；迁移报告/未解析项可回放。
- **产物/provenance**：queryHash/resolutionDigest/resolverVersion/sourceToken/
  config 随 artifact 记录；hash/digest 只作缓存/完整性，不替代 PersistentRef/
  OutputRef 逻辑身份。
- **兼容窗口**：旧文档/旧后端 dual-read；未知高版本 fail-closed；旧客户端只读或
  拒绝，不静默 strip；N-1 旧 fixture 必须可读。
- **发布门**：本 AIRR 获 Owner approved 2026-12-06 + ADR-MAP-06/02/03/04 已批准 +
  Q-1 勘误/Q-2 规则落地 + 许可项仍按 blocked 处理 + StandaloneDb/真栈证据 +
  接口冻结/契约测试 + 回滚演练；未满足不发布、不宣称 AG1/Stage 1/Gate 关闭。

---

## 9. 评审结论

- 复用矩阵完成：**是**（含 iTwin ECSql/EC、editor selection API、现有 backend
  单子实体 resolver、GS/MAP-02 边界；open items 见下）。
- 跨仓影响明确：**是**（shared/web/viewer/editor/MS/未来 GS/Hub 边界已列出）。
- P0 例外已登记：**本 AIRR 不新增**；沿用 X-11（shared strict/握手）与
  ADR-MAP-03 的迁移纪律。若实现新增 P0 例外，先登记 `EXCEPTIONS.md`。
- ADR：**不需要新增**；以 ADR-MAP-06/02/03/04/01 为准。任何超出这些契约的
  新 RPC/schema/传播算法/GS 进程接口，另立 ADR。
- Owner 签字：**chenjinxian / Approved 2026-12-06（owner-acting；非附条件批准）**
- 结论：**Approved 2026-12-06**（实现就绪基线；不等于实现完成/release/Gate）
- ARB/Security/Legal：未独立签字；许可项保持 blocked。

### 待决/阻塞（批准后保持 open，转实施待解项；实现前必须收敛）

1. **GS/op-local 时点**：本 AIRR 的 op-local 部分是契约与验收；QueryEngine runtime
   属 AG3/WP-04A。AG1/AG2 只能实现文档锚点 resolver + QuerySpec 契约，不得把
   “同一计划 op2 查询 op1”写成已实现或已通过。
2. **TopologyRef 身份**：当前 `LubanTopologyId{nodeId,entityId}`/`resolveFaceRef`
   不满足 ADR-MAP-03 §2.2 的 `TopologyRef{scope,body,kind,persistentId,validity,
   cardinality}`；QuerySpec 新写前必须先完成该身份迁移，否则新契约仍会静默改指。
3. **前端候选枚举**：`internal/sketch-use-candidates.ts` 目前在 UI 侧枚举面候选
   （`getSubEntityGeometry` + `resolveFaceRef`），与 ADR-MAP-06 “传播是后端算子、
   前端不得自行遍历”存在实现冲突；必须收敛为 seed + QuerySpec，候选枚举仅显示/
   输入辅助且 fail-closed。
4. **Query Variable history 行**：当前变量是独立表、不是 history 行（MAP SD-5）；
   需 WP-06B/ADR-MAP-04 的 history/dirty closure 先行，否则 Query Variable 契约
   无法落地。
5. **旧契约缺口**：`SketchExternalReferenceDto` 的数字 `entityIds`/
   `LubanTopologyId` 与 ADR-MAP-05/06 的 `QuerySpec | PersistentRef` +
   sourceRevision/sourceConfig/resolutionState/entityToSource 不一致，需迁移；
   `SketchBindingRef` 与 `PersistentRef{kind:"sketchVertex"}` 需明确唯一转换规则，
   避免两套草图引用表示。
6. **有序/传播/证据**：Loft/Boundary/pattern 现有数组/`sketchIds` 不是 QuerySpec；
   range 仅 Feature list、行号不是身份；传播的 kernel/provenance 支持并非全部可用，
   未知能力必须 unsupported；registry 仍 `reconciliation=unreconciled`（150/153
   未闭合），Query/Selection 相关行在对账/needs-review 关闭前不得冻结或记 full。
7. **FeatureOp 信封**：当前 FeatureOp 无 `opId/baseRevision/idempotency`（MAP SD-6）；
   Query Variable/ordered selection 的审计/幂等/写回重查需与 AG4 对齐，不得伪造
   stale-base 已实现。libslvs `SolverTypes` 边界与专用 worker 仍按 X-08 blocked。

- **不宣称**：本 AIRR 不是批准/实现/Gate 证据；不宣称 QueryEngine、Selection UI、
  Query Variable、传播、ordered Reorder、GS 两层解析已实现；不宣称 55 op/122 接口
  接入或 Onshape parity；不宣称 AG1/Stage 1/G0/G1 关闭。

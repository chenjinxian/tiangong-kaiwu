# Onshape SK/OP/Part Studio 规格与 MAP 对齐审核（2026-12-05）

> 性质：**Proposed architecture review；不是 Gate、不是 ADR/AIRR、不是实现授权。**
> 输入：Owner 提供的三份规格（`ONSHAPE-SK-LAYER-SPEC.md` v0.6、
> `ONSHAPE-OP-LAYER-SPEC.md` v0.6、`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md`
> v1.1，仅本地参考，不随本仓发布）；以及
> [MODELING-ARCHITECTURE-PROGRAM-2026-12.md](./MODELING-ARCHITECTURE-PROGRAM-2026-12.md)
> （MAP）。
> 方法：对 15 个 `sk*`、55 个 `op*`、Part Studio 通用模型/代表性接口逐项只读
> 对照；四个独立子代理分别审计草图、op、Part Studio、整体架构，再由主代理交叉
> 校验。未修改产品源码，未提交，未启动任何栈。
>
> **本文的 gap 判定以原 MAP 为基线；MAP v2/v2.1 已纳入大部分修正（见 §2 基线说明、
> §4.2/§4.3）。不要把本文的“缺失”当成 v2 仍未处理，也不要把同一 WP 重复开。**
>
> **2026-12-05 补记（MAP v2.1）**：在本文之后，又经 6 个独立只读研究做了第二轮
> 充分性验证，MAP 已升到 v2.1，新增/修订：WP-02C/02D/02E（拖动增量求解、DOF
> 诊断、推断引擎）、WP-06B/06E 契约上移到 AG1（参数/单位/公差与求解器契约同批
> 评审）、op→kernel 能力矩阵与五类高风险 spike、WP-21（Interop/Import 集成 +
> 可替换翻译器）、WP-22（mate 定义与 3D solver 契约）、WP-23（presence/comments
> 服务契约）、WP-18 进程拓扑决策（GS 进程池 + resolve-then-ship + CAS +
> revision={changesetId,journalSeq}）、WP-06F recipe 支持（MAP-D16）、mate
> connector 身份（MAP-D17）、协同路线（MAP-D18）、Part 元数据/工程图锚点/
> 可视化契约（MAP-D19）、GeometryService 进程拓扑（MAP-D22）；MAP-I22..I28、
> AT-20..25。本文的 §4.4 估算与 §4.3 WP 表为 v2 时点，**以 MAP v2.1 为准**。
>
> Gate 状态不变：**G0 NO-GO、G1 0/15、G2 未冻结、Stage 1 未启动。**

---

## 0. 结论

### 0.1 一句话判断

**MAP 的底座和“先身份、后功能”的顺序是正确的；但它目前是“专业 CAD 的
平台硬化计划”，还不是“Onshape 级 Part Studio 的完整技术架构”。按原文直接
实施，会把一个 rigorously instrumented 的 21 特征 Part Studio 做得很好，却仍
缺少让 Onshape 成为 Onshape 的三层语义：草图构造域、查询驱动的几何 op 层、
可执行的 feature definition/参数/单位/表达式/选择契约。**

所以答案是：

- **是不是专业级 CAD 常规做法？** 其中约 60% 是标准平台实践（持久身份、设计/
  派生分离、命令 envelope、版本化契约、typed tabs/version refs、故障语义）；
  约 20% 是本项目特有的强化（body/part/output revision、history DAG + ports、
  content-addressed artifact、kernel conformance）；约 20% 的表达偏“后端
  hardening”，没有覆盖专业 CAD 的前半段（authoring 语义）。
- **是不是最优解？** **不是“照原样最优”。** 方向是对的，但重心偏了：过度投入
  kernel/内容寻址/ports 记账，欠定义 query/selection、feature definition、
  单位/表达式、草图域、body/part set、配置定义和 122 接口覆盖。修正后可以成为
  正确路线；不修正则会在曲面/钣金/框架/自定义特征/大规模历史处第二次迁移。

### 0.2 三份规格不是后端 API

必须先纠正一个常见误读：

| 规格 | 实际是什么 | 不是什么 |
|---|---|---|
| SK v0.6 | Onshape **FeatureScript 草图构造层**：13 个实体构造函数 + `skConstraint`/`skSolve`，在 `Sketch` 上下文中添加实体/约束后求解 | 不是 LubanCAD 后端草图 API；不应在后端直接实现 `sk*` 调用 |
| OP v0.6 | Onshape **几何原语层**：55 个 `op*`，以 `Context`/`Id`/`Query`/`ValueWithUnits` 为输入，修改几何上下文；feature 调用一个或多个 op | 不是 UI feature，也不是持久化树节点；op 本身不落库 |
| Part Studio v1.1 | **目标接口目录**：56 草图工具 + 81 特征工具 + 16 概念页；含单位、对话框、选择、引用、容差、回滚、撤销、失败原子性规则 | 不是执行架构；其 TypeScript 目标 DTO 不是最终 schema，且仍有未生成的 coverage matrix/JSON |

因此不能把 `sk*` 或 `op*` 原样暴露成我们的公共 API，也不能把 Part Studio
规格里的局部 `id: number`、`regionIndex` 当成身份模型。**要保留的是层语义和
不变量，不是函数名。**

---

## 1. 规格暴露的真实层模型

```text
Part Studio 界面/工具
  （对话框、参数、选择、预览、撤销、特征列表、变量/查询变量）
        │  产生 FeatureInstance / Command
        ▼
Feature 层
  （feature definition + params + input queries + output/body-set declarations）
        │  一个 feature 调用 1..N 个 op
        ▼
Op 层
  （Context + Id + Query + ValueWithUnits + Transform/Plane/Line + 失败/部分成功；
   op 创建/修改/消费 body、face、edge、curve、plane、mate connector、composite）
        │
        ▼
Kernel/Solver 适配层
  （ACIS/TrueForm、绳墨/libslvs；版本、容差、seed、savepoint）
```

关键含义：

1. **Feature 不是 op。** `extrude`/`fillet`/`pattern` 是用户可见、可持久、可
   undo 的 feature；`opExtrude`/`opFillet`/`opPattern` 是求值期原语，调用后
   通过上下文和 provenance 查询结果，不进入特征树。
2. **一个 feature 可以调用多个 op，一个 op 可服务多个 feature。** 例如 hole
   可能先建工具再 boolean；split 需要 op 加 keep policy；boolean 同时服务
   extrude 的 Add/Remove/Intersect。
3. **OP 的输入是 Query，不是已解析的 FaceId 列表。** `qCreatedBy`、`qSplitBy`、
   owner/adjacent/tangent、union/intersect/subtract、ordered profile/edge 都是
   一等语义；只在求值 revision 解析为实体。
4. **Context 是求值环境，不是文档。** 它含 solid/sheet/wire/curve/point/plane/
   mate connector/composite/imported 实体；`opMergeContexts` 可以为 Derived
   合并上下文并销毁源上下文。合并后必须能通过 `trackThroughMerge` 追踪结果。
5. **Feature 列表是用户可见的线性历史；依赖是底层 DAG。** 不能把 ports 图画成
   用户界面；也不能让任意拓扑重排绕过依赖合法性。
6. **变量和查询变量是 Feature list 中的行**，位置影响下游可用性；不是旁路表。
7. **直接编辑也是历史特征。** Move Face/Delete Face/Replace Face/Modify Fillet
   等有持久引用、状态、抑制和回放语义；不能只留在 `EditTools` 旁路。

---

## 2. 逐层 gap

> **基线说明（重要）**：本节表格审计的是 **v2 之前的 MAP**，用于解释“为什么原
> 方案不够”；表中“缺失/部分”是原 MAP 的判定，不等于 v2 仍未处理。v2 已把
> 大多数项纳入 WP-02A/02B/04A/06A–06G/18–20 与 AT-15–19；v2 仍开放或有
> 顺序/所有权问题的项，见 §4.2/§4.3 和 MAP v2 的 WP/AT。不要把本表当成
> v2 的现状清单，也不要把已纳入项重复开 WP。

### 2.1 SK 层：草图构造域

SK 规格给出的 13 个构造函数覆盖点、线、圆、弧、椭圆、椭圆弧、Bezier、拟合
样条、正多边形、矩形、文字、图片、多段线；`skConstraint` 增加约束，`skSolve`
求解并物化。规格本身是 authoring API，没有 DOF/求解结果/持久化，但专业实现
必须补齐这些语义。

| 要求 | 原 MAP（v2 前）现状 | 判定 |
|---|---|---|
| 13 类实体（含 ellipse/elliptical arc/Bezier/text/image/polyline） | 只有 5 类实体；AG1–AG5 冻结新草图工具，AG7 只讲特征广度 | **缺失架构归属** |
| 每个实体的子实体 ID（start/end/center/顶点/控制点/插值点） | 只有 `SketchEntityId`/`ConstraintId`；模型 `TopologyRef` 不覆盖草图子实体 | **缺失** |
| 构造/参考/标注几何与 profile 资格 | 无 `constructionClass`；WP-03 可能把构造几何误当轮廓 | **错误风险** |
| 约束类型目录、绑定角色、驱动/从动、自动约束来源 | 只记录“19 类约束”；无 catalog/binding/provenance | **缺失** |
| 13 类实体的逐类 schema、默认值、闭合/参数化规则 | 无 target catalog；WP-06 只有通用 manifest | **缺失** |
| DOF/under/fully/over-constrained、残差、迭代、收敛 | 无 `SketchSolveResult`；只有 worker/solved-cache | **缺失** |
| 求值确定性（solver version/tolerance/seed） | 原 MAP 放在 AG5/WP-13，晚于 region identity WP-03（v2 已改为 AG1/WP-02B） | **顺序错误（已修）** |
| 单位/表达式/尺寸容差 | 规格用 `ValueWithUnits`；MAP 承认无正式模型 | **缺失** |
| `SketchOutput`（按 revision 的 entities/vertices/curves/regions） | 只有 feature 级 ports，无 sketch 输出端口 | **缺失** |
| profile/region 语义（构造排除、开闭、自交、切向、嵌套、文字/图片） | 只有 RegionId/signature，没有提取规范 | **部分** |
| 草图编辑工具（trim/extend/split/offset/mirror/pattern/use/intersection 等）的 ID 生命周期 | 无 create/destroy/remap 规则 | **缺失** |

**v2 处置**：WP-02A（13 实体/vertex/construction/约束 catalog）、WP-02B
（SolveResult/SketchOutput/确定性）、WP-03（profile 语义）、AG1、MAP-I16；
solver 确定性从原 AG5 前移到 AG1/WP-02B，AG5 只保留可替换后端。

结论：MAP 的稳定 ID 方向正确，但它把草图主要当成“给现有 5 实体补 ID”，没有
定义完整草图域。若先冻结 ID/region 再补 13 类实体和求解契约，会二次迁移。

### 2.2 OP 层：查询驱动的几何原语

| 要求 | 原 MAP（v2 前）现状 | 判定 |
|---|---|---|
| `Context`：混合实体求值环境、savepoint、merge/derived | 无 Context；只有 feature DAG 和 body 写回 | **缺失** |
| `Query`：createdBy/splitBy/owner/adjacent/tangent/union/intersect/subtract、有序查询 | 只有 `TopologyRef`/`SelectionRef` 名字；无 query 代数 | **最大语义缺口** |
| 显式 op 层与 op registry；feature→N ops | 只有 feature evaluator 和 21 类型 manifest；op 分解在 AG7 | **缺失** |
| op 输出为上下文变更 + provenance；`qCreatedBy`/`qSplitBy`/`identities`/`instanceNames`/`trackThroughMerge` | 只有 output/port/revision；无 entity 级 created/modified/consumed | **部分** |
| body kind（solid/sheet/wire/curve/point/plane/mate connector/composite）与 kind transition | 只有 BodySolid/body revision 方向；无 kind taxonomy | **部分** |
| 多 body 的 target/tool/keep/consume/merge/grouping | WP-04/07 有方向；无操作矩阵/consumption 契约 | **部分** |
| direct edit（offset/move/delete/replace/modify fillet/flip）进入历史 | 仍走 EditTools 旁路；无 design record/history | **缺失** |
| split/imprint（mutualImprint、ownExistingImprints、extendToCompletion、planeTools） | 只有 split 双侧 | **部分** |
| pattern（N 个 transform、非刚体、instanceNames、face/body、attribute copy、feature pattern） | 只有 pattern 实例/ports | **部分** |
| transform/plane/helix/mate connector/composite/import | 未在 Part Studio 域建模 | **缺失** |
| 部分成功/attempt/keep policy | MAP-I13 是二值零变更/fault | **不匹配** |
| `ValueWithUnits`/tolerance/conditional required/tagged union schema | WP-06 schema 不含这些 | **缺失** |
| 曲面/曲线/构造几何跨 kind 流 | 被推到 AG7/WP-17 | **顺序错误** |

**v2 处置**：WP-04A（GeometryContext/QueryEngine/OpRegistry/OpResult）、
WP-06C（Query/Selection）、WP-06F（FeatureDefinition/OpDefinition）、WP-07
（ports/body-set/entity provenance）、MAP-I18/I19/I20。

结论：MAP 的 feature DAG + ports 不足以表达 op 层。**55 个 op 若继续被塞进
21 个 feature evaluator，最终会得到 21 个几何单体，ports 只是外壳。**

### 2.3 Part Studio 层：接口/参数/交互

| 要求 | 原 MAP（v2 前）现状 | 判定 |
|---|---|---|
| 122 非概念接口的 machine-readable registry、family/variant、默认值证据、验收 | WP-06 只到 21+sketch；WP-15/17 无 122 映射；规格自己的 JSON/coverage matrix 尚未生成 | **缺失** |
| 通用 `NumericInput`/`ValueWithUnits`/单位/量纲/函数/表达式快照 | 无 WP；shared 表达式求值器只支持纯算术，无单位/函数/幂/`%` | **缺失** |
| `Tolerance`（precision/type/ANSI-ISO fit/class/适用性） | 原 MAP WP-13 只记 solver/kernel tolerance（v2 新增 WP-06E 建模公差） | **缺失（v2 已补 WP）** |
| `SelectionInput`：filter/min/max/mode/propagation/ordered | 只有 `SelectionRef`/`SelectionDomain`；无有序选择 | **最大交互缺口** |
| `Query Variable` 与变量表/插入 Variable Studio/CSV/measured | typed tab 有 Variable Studio；无变量语义/查询变量 | **部分/缺失** |
| 对话框：蓝底/蓝框、inputKind、默认值、条件可见、Preview/Final、Enter/Shift+Enter、一次 accept 一个 undo | WP-09 preview/commit；无 UI 契约 | **缺失** |
| 特征树：rollback、edit 回滚到创建时状态、Final、suppress、reorder、变量行 | WP-08 有方向；无状态机/编辑语义/变量行 | **部分** |
| 引用 lattice：sketch/face/edge/vertex/plane/axis/mate connector/body/part/region/feature/direction/curve/surface | `TopologyRef` 等有方向；缺 sketch 子实体/curve/surface/direction/mate connector，且 `PartRef` 不能等于 `BodyRef` | **部分** |
| 失败原子性 vs last-healthy 的边界 | MAP-I13 说 last-healthy 但可消费性需阻断；规格要求失败不得留部分修改 | **需澄清** |
| 多 body/part/face/feature pattern、mergeScope、split both、composite/delete | 有 identity/ports 方向；无操作矩阵 | **部分** |
| Config definitions：configured properties/visibility/input propagation | 有 ConfigContext；无定义/规则；把 config 值视为非 feature-owned | **部分/错误** |
| 表格/材料/MBD/PMI/cut list | 只有 AG7 一句 | **缺失** |
| 122 接口级验收（normal/boundary/failure/T3/T4） | 原 MAP AT-01..14 是架构不变量；无接口级矩阵（v2 新增 AT-15..19） | **缺失（v2 已补 AT）** |

**v2 处置**：WP-06A（122 registry）、WP-06B（单位/表达式/变量）、WP-06D
（UI/dialog）、WP-06E（tolerance）、WP-06G（metadata 边界）、WP-19（config
definitions）、AT-15–19；v2 仍要求先修正规格自身的 158/150/122/153 口径与
needs-review 项，不能把表格当已冻结契约。

结论：MAP 把 Part Studio 当成“21 个 feature 的宿主”，而 Onshape 的 Part
Studio 是 **122 个接口共享一套参数/选择/对话框/历史/配置语义**。没有通用
参数/选择/UI 契约，每加一个接口都会复制一套解析、默认值、预检和失效逻辑。

---

## 3. 必须补齐的目标架构

### 3.1 四个平面，而不是一个 EDE 管线

```text
Document plane      BIS/iModel：typed tabs、changeset、checkpoint、NV、ACL、
                    DocumentRef/WorkspaceRef/VersionRef、设计记录/引用/provenance
Definition plane    FeatureDefinition/Instance、参数/单位/表达式、变量/查询变量、
                    QuerySpec/SelectionSpec、config rules、interface registry
Modeling plane      SketchDefinition/Solve、GeometryContext、OpRegistry/OpPlan、
                    ordered-history evaluator、GeometryService、immutable artifacts、
                    kernel/solver adapters、fault/receipt
Projection plane    viewer/materialized geometry（只读投影）；
                    EDE 是可选 storage/notification adapter，不是 projection
```

强制边界：

- **BIS 是文档平面，不是几何求值器。** 设计记录、引用、输出身份、provenance、
  artifact locator 可存 BIS；BRep 大对象放内容寻址 artifact store，按批物化投影。
- **EDE 只做可选 storage/notification adapter，不是 projection，也不做
  feature/op 的唯一执行者或第二套 dirty closure。** projection 由 viewer/
  materialized geometry 负责。这不改变 P0-01（iTwin 仍是唯一文档/渲染底座）；
  只是不允许 EDE 成为第二套历史/undo/输出权威。若 Owner/ARB 要保留 EDE
  feature element 存储，必须把它降级为存储适配器并证明没有第二套执行语义。
- **一个 evaluator**：legacy/plan-gated/EDE 三条语义路径必须在 AG3 收敛；不能
  以 flag 长期保留第二套。
- **内容寻址是 artifact 的完整性/缓存属性，不是输出身份。** `OutputRef` 的
  `outputRevision` 是逻辑身份；hash 只做去重/校验/缓存键。

### 3.2 草图域契约（AG1 必须冻结）

至少定义：

```ts
SketchId / SketchRevision
SketchEntityId / SketchVertexId / SketchCurveId / SketchConstraintId / SketchRegionId
SketchClass = "normal" | "construction" | "reference" | "annotation"
SketchEntity { id, kind, class, profileEligible, geometry, exprParams }
SketchVertex { id, ownerEntityId, role, positionExpr }
SketchConstraint {
  id, kind, bindings: Array<{ ref, role }>,
  dimension?: { expr: ExprWithUnits; driving: boolean },
  origin: "user" | "constructor" | "projected" | "imported",
  groupId?, sourceOpId?, deletable
}
SketchSolveResult {
  sketchRevision, designHash, config,
  status: "solved" | "underConstrained" | "overConstrained" | "failed",
  dof, residualMax, iterations, solverId/version,
  lengthTolerance, angleTolerance, seed, diagnostics,
  solvedHash, validity
}
SketchOutput { sketchRevision, entities, vertices, curves, regions, validity }
```

规则：

- 13 类实体逐类 schema；`void` 构造函数也必须为其生成的端点/角点/控制点分配
  稳定 `SketchVertexId`。
- 构造/参考/标注几何永不进入 region；文字/图片的 profile 资格显式声明。
- 约束只能通过 `(id, role)` 绑定；自动约束持久化并标记 `origin=constructor`，
  不得每个版本重新猜。
- 没有有效 `SketchSolveResult` 的草图不得被下游消费；under/over/failed 是显式
  状态，不是 `ok:true`。
- solver 的确定性（版本/容差/seed）在 AG1 冻结；AG5 只做可替换后端。
- `SketchOutput` 是真实输出端口，下游绑定 `sketchRevision`。

### 3.3 参数/单位/表达式/变量契约（AG2 必须冻结）

```ts
Quantity { value: number; unit: Unit; dimension: Dimension }
ExprWithUnits { text: string; scope: ScopeRef; expectedDimension: Dimension }
ParamValue =
  | { kind: "number"; value: number; unit?: Unit }
  | { kind: "expression"; expr: ExprWithUnits; evaluated: Quantity }
  | { kind: "boolean" | "enum" | "string" | "reference" | "query" | "array"; ... };
```

- 每个数值字段声明单位/量纲；表达式与求值快照分离；求值失败 fail-closed，
  不得回退 0。
- 支持 Onshape 语义：单位转换、角度/长度、`+ - * / ^ %`、函数、三角、`pi`、
  量纲检查、变量作用域/依赖图/循环检测。
- 变量是 history 行：Part Studio 变量、Variable Studio 插入、measured、CSV；
  查询变量是命名的 `QuerySpec`，位置影响下游可用性。
- 公差是建模参数的一部分（precision/type/fit/class），不是仅求解器容差。
- 该契约必须在 `paramsVersion`/manifest 冻结前完成；否则 122 接口全部要迁移。

### 3.4 Query/Selection 代数（AG1 契约，AG3 执行）

```ts
QuerySpec =
  | { kind: "body" | "face" | "edge" | "vertex" | "plane" | "curve" | "surface"; ... }
  | { kind: "createdBy"; geometryOpId: OpId }
  | { kind: "modifiedBy" | "splitBy"; opId: OpId; side?: ... }
  | { kind: "ownerBody"; body: BodyRef }
  | { kind: "adjacent" | "tangent" | "convexity" | "pattern"; ... }
  | { kind: "union" | "intersect" | "subtract"; operands: QuerySpec[] }
  | { kind: "literal"; refs: PersistentRef[] };
```

- 每个 feature/op 输入保存 `QuerySpec`（设计意图）+ 可选编译后的
  `PersistentRef[]`；不能只存解析后的 FaceRef。
- 解析在明确 revision/config 上进行，返回 `resolved | ambiguous | stale |
  unsupported`；歧义 fail-closed。
- 选择字段显式声明 filter/min/max/mode/**ordered**；Loft 截面、Boundary U/V、
  pattern seed、guide/path 保序；提供 Reorder。
- Create Selection 的传播（protrusion/pocket/hole/fillet/tangent/bounded/
  loop/equal/parallel/pattern）是 query 算子，不是前端猜测。
- Query Variable 复用同一代数；不能另造一套。

### 3.5 Feature Definition + Geometry Op 层（AG2 契约，AG3 执行）

```ts
FeatureDefinition {
  interfaceId,      // Onshape 页面路径，稳定
  family,           // S1/S2/F1/F2/F3/X 或域扩展
  version,          // definition version，不等于 paramsVersion
  paramsSchema,     // 条件字段/判别 union/单位/默认值
  inputSpecs,       // QuerySpec/有序选择/可空/多重性
  outputSpecs,      // ports + body-set/part/kind/revision
  uiSchema,         // inputKind/filter/default/conditional/mutex
  evaluator,        // 只能调用 GeometryOp SPI
  migrations, conformance
}
FeatureInstance { featureId, interfaceId/version, params, queries, config, suppressed, name, historyPosition }
GeometryOp {
  opType, opVersion, context, opId,
  definition,       // Query/ValueWithUnits/Transform/...，条件必填
  inputQuerySpecs, outputKinds
}
OpResult {
  opId, status: "done" | "partial" | "failed",
  created[], modified[], consumed[], producedPorts[], receipts[], diagnostics[]
}
```

规则：

- Feature 只调用 op，不直接调用 kernel；direct edit 也通过 op 并写成历史记录。
- op 在 `GeometryContext` 内执行，带 savepoint；失败回滚到 feature 开始或按
  op 语义保留显式 partial 结果，但不得把 partial 当 valid 输出。
- op registry 是单一来源；feature manifest 是 op 组合 + 参数/UI/验收，不替代
  op 定义。
- 输出同时有 **port/body-set 级** 和 **entity 级**（created/modified/consumed/
  creatorOpId/split side/instanceName），供 query/provenance/downstream 使用。
- BodyId/PartId 由设计记录铸造，ECInstanceId 只是存储句柄；split/merge/copy/
  fork/pattern/composite 有显式 lineage 规则。
- Feature pattern/mirror 的 reapply 是 **子图/引用重映射**，不是复制 body 后
  拍平；需要 `FeatureInstancePath`/instance index。

### 3.6 历史、命令与直接编辑

- 用户可见的是有序 feature list（historyPosition 唯一）；依赖是底层 DAG；
  reorder 必须依赖合法，不能“任意拓扑重排”。
- 编辑 feature 默认回滚到其创建时状态；Final 只影响显示/评估视图；不得改写
  持久 params。
- 直接编辑（Move/Delete/Replace Face、Modify Fillet、Offset Face、Flip）必须
  进入同一命令/历史语义；可标记为非参数化 direct feature，但不得绕过 journal。
- 三个概念分开：
  1. **durable command/change record**：审计、幂等、重放；
  2. **session undo stack**：用户可见 undo/redo，跨 push 的边界显式；
  3. **durable changeset/version**：文档历史。
  不能把三者合成一个 OpLog，也不能让 native tx 成为用户 undo 权威。
- 失败原子性：一次 feature/op 失败在事务上零部分修改；显示可保留 last-healthy
  投影，但必须标记 fault 且阻断下游/BOM/导出/装配/AI。两者是不同层面，文档
  必须写清，不能自相矛盾。

### 3.7 域模型与 1C

- 域边界应分 **文档/设计树/BOM/元数据**，不应把几何 Context 按域切开；钣金、
  框架、曲面必须复用同一 solid/sheet/wire/curve/point/plane Context 和 op 库。
- Feature family SDK 必须在 AG2 冻结，AG7 只铺广度；否则 1C 会另开管线。
- 钣金需要 domain state（bend/joint/flat pattern/bend table/cut list）与专用
  ports；框架需要 member/cut list；曲面需要 sheet/curve outputs 和连续性；
  MBD/PMI/表格/材料是 metadata/annotation 域，不是普通 feature 参数。
- 122 接口必须先有 registry 和 family taxonomy；不能把 56+81 直接塞进一个
  god manifest，也不能在 registry 未生成前声称 122 覆盖。

---

## 4. 对 MAP 的具体修订

### 4.1 保留

- 持久命名 + signature matcher；RegionId 不做 area/index 回退；
- 设计事实 vs 派生 artifact；fault/validity；
- composable contract + paramsVersion + strict/migration；
- history DAG/ports 方向（但用户可见为线性历史）；
- application command journal；opId/baseRevision/idempotency；
- typed tabs/version/config refs；DocumentRef/WorkspaceRef/OccurrencePath；
- kernel/solver provenance；fail-closed；
- 不新增 family 的冻结原则；迁移/回滚/证据。

### 4.2 必须修改

> **v2 已按本表落地**：以下不是“待重新开 WP”的清单，而是 v2 变更的依据；
> 具体 WP/AT 见 §4.3/§4.4 与 MAP §8/§9/§11。复审时应核对 v2 是否真的覆盖，
> 而不是把同一缺口再加一遍。

| MAP 位置 | 修订 |
|---|---|
| §0.1 “五层” | 增加草图域、OP 层、参数/选择/feature definition 三层；当前五层不足以称“任何未来建模功能” |
| §3.5/SD-3 | manifest 不是单一 god schema；改为 interface registry + feature definition + op definition + family extension |
| §3.5/SD-4 | feature DAG 不是 op 层；增加 GeometryContext/OpRegistry/QueryEngine |
| §6.1 L2 | 从“history DAG + ports”改为“ordered history + GeometryService + op layer + entity provenance” |
| §6.2 | 身份增加 SketchVertexId、BodyKind/BodySet、PartId 与 composite、FeatureInstancePath |
| §6.4 | 增加参数代数、QuerySpec、FeatureDefinition/OpDefinition、UI schema、defaults provenance、122 registry |
| §6.5 | “任意 insert/delete/reorder”改为“依赖合法编辑”；增加 op partial failure、direct edit、context merge |
| §6.6 | 明确 durable command vs session undo vs changeset；direct edit 必须入 journal |
| §6.8 | kernel 契约下沉到 op 层；EDE 只做可选存储/通知适配器，不是 projection；artifact store 与输出身份分离 |
| §7 | 新增 MAP-I16..I21（草图域、参数/单位、Query、Feature/Op、BodySet、历史/EDE） |
| §8 | AG1/AG2/AG3 扩容；新增参数/查询/feature definition/op 工作；AG5 只做可替换性 |
| §9 | 新增 WP-02A/02B、04A、06A–06G、18；修订 WP-03/04/06/07/08/09/10/11/12/13/15/17 |
| §11 | 新增 AT-15..AT-19（草图、参数/选择、feature/op、122 接口、body/part/direct edit） |
| §14 | 新增 MAP-D13（Feature/Op 分层）、MAP-D14（参数/查询/单位一等）、MAP-D15（四平面/EDE 角色）；修订 D2/D3/D5/D6/D7/D8/D10/D11 |
| §16 | DoD 增加草图域、参数/查询、feature definition/op、122 registry、body/part set、direct edit |

### 4.3 新增/修订 WP（摘要）

| WP | 内容 | 依赖 | 估算 |
|---|---|---|---|
| WP-02A | Sketch 域契约：13 实体、SketchVertex、construction/reference、约束 catalog、自动约束策略 | WP-02 | 6–10 PM |
| WP-02B | Sketch 求解契约/确定性：DOF/status/residual/tolerance/seed、`SketchSolveResult`、`SketchOutput` | WP-02A | 4–6 PM |
| WP-04A | GeometryContext + QueryEngine + OpRegistry + OpResult/partial/provenance | WP-04/06F | 10–16 PM |
| WP-06A | 122 接口 registry + family/variant/defaults/evidence + coverage matrix | WP-00/06 | 5–8 PM |
| WP-06B | 单位/表达式/变量/变量表/Query Variable/measured/CSV | WP-06 | 8–12 PM |
| WP-06C | SelectionInput/QuerySpec/传播/有序选择/Reorder | WP-04 | 8–12 PM |
| WP-06D | 对话框/UI contract：inputKind/default/conditional/mutex/preview/Final/Enter | WP-06A | 5–8 PM |
| WP-06E | Tolerance 契约（建模公差 + 草图适用性） | WP-06B | 3–5 PM |
| WP-06F | FeatureDefinition/OpDefinition + evaluator SPI + conformance harness | WP-06A/06C | 10–15 PM |
| WP-06G | 表格/材料/MBD/PMI/cut list 边界（先分类，后域实现） | WP-06A | 2–4 PM |
| WP-18 | GeometryService/artifact store/projection materialization + scale | WP-04A/07 | 10–16 PM |
| WP-19 | Config definitions：configured properties/visibility/input propagation（契约；UI 后置） | WP-12A/06B | 5–8 PM |
| WP-20 | 122 接口 conformance：10–15 代表接口 T0–T3；全量 registry 由 WP-06A 产出 | WP-06A..06G | 10–16 PM |

这些 WP 与既有 WP-02/03/04/06/07/11/12/13/15/17 有重叠；估算为毛量，需在 AG0
按实际 owner/并行度重估。**不要因为工时大而删掉这些层**；用户目标不是 demo，
且删掉后一定会在曲面/钣金/框架/自定义特征处二次迁移。

### 4.4 修订后的阶段（provisional）

| 阶段 | 目标 | 关键变化 | 粗估 |
|---|---|---|---|
| AG0 | Charter/决策 | 新增 MAP-D13..D15；122 registry 对账；规格缺陷清单；旧文档/ID 冻结 | 4–5 周，2–3 FTE |
| AG1 | Identity + Sketch/Query Foundation | WP-02/02A/02B/03/04；13 实体 catalog；SketchSolveResult；TopologyRef/BodyId；query IR 骨架；W4 corpus | 24–34 周，5–7 FTE |
| AG2 | Authoring/Contract/Data Foundation | WP-06/06A–06G/12A/14/19；单位/表达式/变量；Query/Selection；FeatureDefinition/OpDefinition；interface registry；typed tabs；config 定义 | 24–34 周，6–8 FTE |
| AG3 | GeometryService/History/Ports | WP-04A/07/08/09/11/18；op runtime；body-set/entity outputs；ordered history；direct edit；preview/fault；scale | 24–34 周，6–8 FTE |
| AG4 | Command/Undo/Concurrency | WP-10；durable command vs session undo vs changeset；dialog group；agent batch | 8–12 周，4–5 FTE |
| AG5 | Replaceability | WP-13；op-level kernel conformance；solver semantic IR；有命名第二后端时 TrueForm/ACIS differential，否则单后端 version-pin/remap + fail-closed；upgrade/remap | 12–18 周，4–6 FTE |
| AG6 | Domains | WP-12B/16；config/reference/assembly/agent；domain state | 24–36 周，6–8 FTE |
| AG7 | Breadth | WP-17 全量；S1/S2/F1/F2/F3/X 波次 | 持续 |

**核心 AG0–AG5 约 125–205 engineer-months（净工程投入）；加 AG6 约 +35–60，
总计约 160–270；7–9 FTE 约 26–36 个月是毛容量（182–324 FTE-months，含
ramp/评审/验证/并行空档）。** 这是量级，不是承诺；1C 全量
另计。3–4 人团队取上限。原 MAP 的 90–150/120–200 只覆盖“身份+基础契约+
执行器+命令+后端替换”，**没有覆盖本轮发现的草图域、参数/查询、feature/op
SDK、122 registry、GeometryService 和 domain state**，不能继续沿用。

---

## 5. 122 接口覆盖策略

### 5.1 先修正规格自身

- Part Studio 规格 §0 仍把 coverage matrix/JSON 标为“待生成”；158/150/122
  与 56+81+16=153 的口径未对账；部分 F1 工具的字段深度/证据级别不一致
  （具体以 registry 逐行核对为准，不在此断言条款数量）；
  §3.12.23 有 5 项文档冲突，另有分散的 `needs-review`/`live-required`
  项。这些必须在 AG0 变成机器可读 registry，否则“122 覆盖”只能是口头声明。
- `skConstraint` 的实体绑定、`ConstraintType` 全集、`skImage` 返回
  `imageId` vs “corner ids” 的文档冲突，必须先关闭；不能把不确定项冻结进
  schema。

### 5.2 波次

| 波次 | 范围 | 退出条件 |
|---|---|---|
| 0 (AG0) | 56+81+16 页面 → 语义接口去重；family/variant；默认值证据；known-conflict 清单 | JSON/registry 可生成；每行有 interfaceId/family/availability/evidence |
| A (AG1–AG2) | registry + 参数/单位/查询/UI/tolerance 通用代数；21 FeatureTypes 迁入 registry | 所有数值/选择/引用字段使用通用代数；无 per-feature 解析器 |
| B (AG3–AG4) | 10–15 代表接口：Extrude/Revolve/Fillet/Hole/Shell/Pattern/Mirror/Trim/Offset/Spline/Boundary/Fill/Sheet Metal Model/Frame/Variable+Query Variable | 每接口 T0–T3（contract/schema/default/validation、preview/commit/undo/failure、real-stack/parity） |
| C (AG6) | config/version/variable studio/agent；configured properties/visibility/input propagation | config 端到端；pinned version+config；无 head fallback |
| D (AG7) | S1/S2/F1/F2/F3/X 全量波次 | 每族 contract+conformance+旧 fixture+性能+七维证据 |

### 5.3 验收层级

- **T0**：interface contract/version/schema/defaults/provenance；
- **T1**：字段级 validation、单位/表达式、选择 filter/min/max/order；
- **T2**：preview/commit、one undo、failure atomicity/fault、rollback/suppress；
- **T3**：真实栈/几何对拍（Onshape 或参考 oracle）、multi-body/ports/refs；
- **T4**：family 回归、旧文档、性能、迁移/回滚。

`needs-review`/`live-required` 项不得进入 T3；不能拿文档猜测冒充 live 证据。
122 接口不需要在 AG2 全部实现，但 registry 和通用代数必须在 AG2 冻结，否则
每个接口都会成为例外。

---

## 6. 最终判断

1. **MAP 的必要部分必须保留**：身份、设计/派生分离、契约版本、命令/undo、
   typed tabs/version refs、fail-closed、迁移/回滚、故障语义。
2. **MAP 目前不是完整专业 CAD 架构**：它缺少 sketch 域、op 层/Context/Query、
   feature definition、单位/表达式/变量、选择传播、UI 契约、body/part set、
   config 定义和 122 registry。按原样推进会得到一个“可信但不好扩展”的 21 特征
   Part Studio。
3. **正确的路线是四平面 + 三个语义层**：BIS 文档平面；definition 平面
   （sketch/parameter/query/feature definition/config rules）；modeling 平面
   （GeometryService/ordered history/op layer/kernel adapters）；projection
   平面（projection 由 viewer/materialized geometry 负责；EDE 只是可选
   storage/notification adapter）。EDE 不再是第二执行权威。
4. **顺序必须改**：先草图域/求解契约 + 参数/查询/feature definition/op 契约，
   再冻结 manifest/ports/schema；否则身份和 manifest 会在 1C 到来时二次迁移。
5. **这不是“为了复杂而复杂”**：每增加一层都有明确断点对应——没有 SketchVertex
   会重演 hole ID 复用；没有 Query 会无法表达 pattern/mirror/derived/Create
   Selection；没有单位/表达式会让 122 个数值字段各自为政；没有 op 层会让 55 个
   op 变成 21 个单体；没有 body-set 会无法做 multi-body/sheet metal/pattern；
   没有 config 定义会让 AG6 再改一次契约。

**结论：MAP 是正确方向上的“必要但不完整”版本。修正上述缺口后，它才是通
往真正可用、专业级 Onshape-like CAD 的合理路线；不修正则不应开工新 feature
family。**

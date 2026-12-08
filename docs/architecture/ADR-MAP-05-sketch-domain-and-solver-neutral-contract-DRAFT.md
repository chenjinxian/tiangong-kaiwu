# ADR-MAP-05：草图域与求解器中立契约及交互（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，MAP-D21、
> MAP-I16/I22）、ADR-MAP-03（身份）、ADR-MAP-04（参数，同批评审）、
> `ONSHAPE-SK-LAYER-SPEC.md`、`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §3.4–3.7、
> ADR-G2-06（原生求解器边界）、`SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-
> ASSESSMENT-2026-12.md`。
> 影响面：shared 草图 DTO、草图实体/顶点/约束 catalog、求解器中立 IR、
> SketchSolveResult/SketchOutput、拖动会话、DOF 诊断、推断引擎、region 提取、
> 未来绳墨后端可替换性。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。
>
> **2026-12-08 修订（D-2026-12-08-04）**：新增跨实体共享/合并顶点身份——
> additive `sharedOwners`（单一 `SketchVertexId`、lineage owner + per-owner
> role、canonical 排序）；旧单 owner 设计逐字兼容；不改变本 ADR 既有决策、
> 签字、Gate 或 Stage。

---

## 1. 背景与当前事实

1. **SK 规格是 FeatureScript 草图构造层**（13 实体 + `skConstraint`/`skSolve`），
   是 authoring API，不是后端草图 API。我们取语义，不照搬函数。
2. **当前只有 5 类实体 / 19 类约束**（`point/line/circle/arc/spline` 与 19 kind），
   局部整数 ID；`SketchConstraintDto` 的 refs 用 `(localIntId, part)`，子元素
   绑定（弧端点/切点侧/偏移侧）在求解时 **nearest-point 选择而非持久**——这是
   与 W4 同族的静默改指风险。
3. **求解现状（精确表述）**：**legacy 原型**是同步进程内 libslvs 整表覆写、
   无拖动/增量、进程全局状态、GPL；但 **Stage 0b 已存在 worker-backed
   `SolverClient` + solved-cache 路径**（进程隔离 worker、有界队列、
   `LubanSolvedCache` envelope），只是生产默认/containment 仍未关闭、legacy
   路径并存。因此正确说法是：**legacy 同步路径仍在，worker/solved-cache 路径
   已存在但未成为全部产品路径**；**没有通用的 in-flight cancel**（只有队列级
   取消/超时），不能说“完全无取消”。`SketchSolveStateDto` 有 status/dof/
   failedIds/conflictingRank/redundant，但 conflictingRank 非真实排序、
   redundant 未被 UI 消费、过约束一律拒绝。solved 坐标写回 params，无
   solver/version/tolerance/seed 信封。
4. **约束 catalog 与 Onshape 不是 1:1**：缺 normal/curvature/flow/
   pierce-as-constraint；offset/mirror/slotWidth 是工具派生复合而非手工约束。
   §3.5.2 的全表 16 行手工约束 + 尺寸子族（含弧长/样条点距/草图到平面/
   中心线）+ continuity G1/G2/G3 尚未成为对照清单。
5. **专业级草图 = 交互正确**：需要鼠标帧率的增量拖动、欠定时的稳定解选择、
   accept-as-driven 的过约束诊断、绘制期自动推断且推断约束带 provenance。
   这些此前没有任何 WP 拥有。
6. **求解器可替换是战略**：未来绳墨必须能替换 libslvs，因此契约必须求解器
   中立——SLVS 专有物（常量、handle、workplane、首点锚定语义、4-state 映射）
   不得越过 backend 边界。ADR-G2-06 已要求独立原生子系统、owner thread、
   有界队列、进程隔离、版本化 C ABI。
7. **顺序红线（MAP-D21）**：求解器契约在 AG1 冻结，且必须与 ADR-MAP-04 的
   参数/单位/公差契约同批评审；solver 确定性（版本/容差/seed）在 AG1 冻结，
   AG5 只做可替换后端。

## 2. 决策

### 2.1 草图域模型

```ts
SketchDefinition {
  sketchId, paramsVersion, plane, unitSystem,
  entities: SketchEntity[], vertices: SketchVertex[],
  constraints: SketchConstraint[],
  externalRefs: SketchExternalReference[],   // 投影/外部几何的持久来源（见下）
}
SketchEntity {
  id: SketchEntityId, kind: SketchEntityKind,
  class: "normal" | "construction" | "annotation",
  profileEligible: boolean,                  // 按 kind 决定，见 §2.1 资格规则
  geometry, exprParams
}
SketchVertex {
  id: SketchVertexId, ownerEntityId, role, positionExpr,
  // 2026-12-08 additive（D-2026-12-08-04）：跨实体共享顶点
  sharedOwners?: Array<{ entityId: SketchEntityId, role: VertexRole }>
}
// 约束绑定：实体/曲线/顶点/原点/外部引用都允许；按 kind 声明 cardinality/role/pair
type SketchBindingRef =
  | { kind: "entity"; id: SketchEntityId }                 // 整实体（equal/parallel/tangent/fix 等）
  | { kind: "curve"; id: SketchCurveId }                   // 曲线（curvature/flow/tangent 等）
  | { kind: "vertex"; id: SketchVertexId; role: string }   // 端点/圆心/控制点等
  | { kind: "origin" }                                     // 草图原点（替代旧 {origin:true}）
  | { kind: "external"; ref: PersistentRef }               // 外部面/边/平面/曲线（PlaneRef/EdgeRef 等）
SketchConstraint {
  id: SketchConstraintId, kind,
  bindings: Array<{ ref: SketchBindingRef, role: string }>,
  pairs?: Array<[SketchBindingRef, SketchBindingRef]>,     // coincident 等成对约束的显式配对（§3.2）
  dimension?: { expr: ExprWithUnits; driving: boolean; tolerance?: Tolerance },
  continuity?: "G1" | "G2" | "G3",
  origin: "user" | "constructor" | "projected" | "imported",
  groupId?, sourceOpId?, deletable
}
SketchExternalReference {
  id, derivation: "project" | "intersect" | "use" | "import",
  source: QuerySpec | PersistentRef,          // ADR-MAP-03/06 的引用
  sourceRevision, sourceConfig,
  resolutionState: "resolved" | "stale" | "ambiguous" | "unsupported",
  entityToSource: Array<{ entityId: SketchEntityId, sourceRef: PersistentRef }>
}
```

- **13 类实体**逐类 schema：`point, line, circle, arc, ellipse, ellipticalArc,
  bezier, fitSpline, regularPolygon, rectangle, text, image, polyline`；每类含
  参数、闭合规则、半径/边长/参数域校验、`class` 与 `profileEligible`。
- **所有子实体有稳定 `SketchVertexId`**：端点、圆心、矩形角点、正多边形顶点、
  Bezier 控制点、拟合样条插值点；`void` 构造函数生成的角点/控制点同样分配。
- **绑定持久化**：约束创建时即持久 endpoint/side/role；**禁止求解时
  nearest-point 重绑**。
- **class 与 profile 资格分离（修正）**：`class` 只表示
  normal/construction/annotation 的**构造/标注分类**；**投影/导入来源**用
  `externalRefs` 单独记录，**不**用 `class:"reference"` 混淆。
  - construction：参与约束但**不进入 region/profile**；
  - annotation：默认不作为 profile，但**按 kind 可有资格**——**文字（text）
    在 Onshape 可被拉伸成实体**（Part Studio §3.6.7 验收含拉伸），故
    `text` 的 `profileEligible` 必须按 kind 允许为 true；
  - **投影/导入的普通几何**：是否可入 profile 由 `externalRefs` 的 derivation
    与 `profileEligible` 共同决定，**显式逐条判定**，不能 blanket 排除。
  - 因此 `class` 与 `profileEligible` 不互相矛盾：分类是语义，资格是逐 kind
    规则；投影普通几何的来源与资格分开表达。

#### 2.1.1 共享顶点身份（2026-12-08 D-2026-12-08-04 修订）

- **动机**：line/arc 多实体闭环（四线矩形、弧环）要求相邻实体引用**同一个**
  `SketchVertexId`。此前 schema 只允许 vertex 有一个 `ownerEntityId`，parser
  拒绝跨实体 ownership，导致只能退化为“坐标接近但 ID 不同”，而按持久身份的
  profile 规则不会闭合（`sketch/profile-near-miss`）。
- **单一身份**：顶点身份仍是 `id: SketchVertexId`；不引入 alias/merge 表或
  第二身份层。`ownerEntityId` 是创建/lineage root owner，`role` 是该 root
  owner 内的结构角色（start/end/center/...）；`sharedOwners` 是 additive 的
  其他 co-owner 列表，每项 `{ entityId, role }`，role 是顶点在该实体内的角色。
- **canonical 形式（parser 强制）**：`sharedOwners` 在场时必须非空、按
  `entityId` code-unit 严格升序、不得重复、不得包含 `ownerEntityId`；单 owner
  顶点必须省略该字段（旧行逐字不变，designHash 不变）。
- **双向一致性**：每个 owner 实体必须在自己的 `entity.vertexIds` 中列出该
  顶点；`entity.vertexIds` 中每一项也必须指向该实体拥有的顶点（root 或
  shared）。这个 cross-check 是唯一 ownership 事实的完整性校验，不是第二个
  事实源；`vertexIds` 的数组顺序不定义 role。
- **绑定**：约束/持久引用仍以 `(entityId, vertexId, role)` 精确解析；shared
  vertex 的 role 按 entity 查表，禁止 nearest-point/几何重合回退。重复
  `(entityId, role)` 顶点分配、未知 owner、非 canonical 顺序、跨实体非法
  引用均 fail-closed。
- **闭环**：仍只按 `startVertexId === endVertexId` 判定；共享顶点是让多实体
  loop 能按身份闭合的唯一方式。坐标接近但 ID 不同仍是 open wire +
  `sketch/profile-near-miss`，不得自动合并。
- **合并编辑**：把两个既有单 owner 顶点合并为一个 shared vertex 属于普通
  all-or-nothing 设计编辑（ADR-MAP-21 `applySketchEdit`），必须一次性重写
  surviving vertex 的 `sharedOwners`、相关 `entity.vertexIds` 与约束绑定；
  不是迁移，不自动发生。无法唯一重映射/会产生重复 `(entityId, role)` 时
  fail-closed。
- **求解/输出**：求解器中立 IR 可在多个 entity 的 `vertices` 中引用同一
  `vertexId`（每个 entity 带自己的 role），但它是**一个求解变量**；solved
  geometry 与 `SketchOutput.vertices` 仍按 vertex identity 每 ID 一行，
  `entityId/role` 取 lineage owner/role。shared 不是第二几何存储。

### 2.2 约束 catalog（对照 §3.5.2 全表）

- **手工约束 16 行**：coincident、concentric、curvature、equal、fix、flow、
  horizontal、midpoint、normal、parallel、perpendicular、pierce、symmetric、
  tangent、vertical、dimension。
  - coincident 作用于**无限底层几何**（线段所在直线），支持实体+平面；
  - normal = 线⊥曲线 / 曲线⊥平面；curvature = G2；flow = G3（足够控制点）；
  - pierce = 草图点/曲线与“草图平面∩外部曲线”的交点；
  - symmetric = 两同类 + 轴线/平面/边。
- **尺寸子族**：水平、竖直、最小距、角度、直径、半径、**弧长**、**样条点距**、
  **草图到平面**、**中心线**；携带 `ExprWithUnits` + 可选 `Tolerance` +
  driving/driven。
- **continuity**：G1/G2/G3 作为约束属性，而非新 kind。
- **工具派生复合**（offset/mirror/slotWidth/rectangle/polygon/polyline 自动
  约束）单独分层，标记 `origin:"constructor"`，**不得混入手工约束表**。
- **skConstraint 绑定与 `ConstraintType` 全集、`skImage` 返回值（imageId vs
  corner ids）** 属 needs-review（见 needs-review.json NR-008/009/010），在
  裁决前不得冻结对应字段。

### 2.3 求解器中立 IR（backend 边界的硬约束）

- IR 含：实体 kind + 参数化（**非 libslvs handle**）、`(SketchVertexId, role)`
  引用、约束 kind/role/value/driven/continuity/origin/group、**名义求值后的
  尺寸量（nominal evaluated Quantity）+ driving 状态**、拖动种子
  （initialParams）+ dragged-set、solverLengthTolerance/solverAngleTolerance/
  迭代预算/deadline。
- **建模公差不进入数值求解**：`Tolerance`（fit/deviation/limits 等）是建模/
  标注元数据，**不得**作为几何求解输入；传给数值求解器的只有名义量 + driving
  状态 + 求解收敛容差（solverLength/AngleTolerance）。cache key 中区分
  `modelingToleranceDigest`、`solverLengthTolerance`、`solverAngleTolerance`、
  kernel tolerance（见 ADR-MAP-04 §2.5/2.6）。
- 结果含：状态分类、DOF、failed+redundant ids、residual、iterations、
  backend id/version、solvedHash。
- **SLVS 专有物不得越过 backend 边界**：常量、handle、workplane、首点锚定
  语义、4-state 映射。否则未来绳墨不可换。
- **执行边界**：独立原生子系统、owner thread、有界队列、queued cancel +
  soft deadline、Slvs 仅专用 worker 进程（ADR-G2-06）；禁止把 Slvs 装入 MS 或
  通用 GS worker。
- **共享顶点（2026-12-08 修订）**：IR 可在多个 entity 的 `vertices` 中以同一
  `SketchVertexId` 引用共享顶点，每处携带该 entity 的 role；solver 变量仍按
  vertex identity 唯一。binding 校验按 `(entityId, vertexId, role)` 对照该
  entity 的 role，不做几何/nearest 回退。

### 2.4 `SketchSolveResult` 与 `SketchOutput`

```ts
SketchSolveResult {
  sketchRevision, designHash, config,
  status: "solved" | "underConstrained" | "overConstrained" | "failed",
  dof, residualMax, iterations,
  solverId, solverVersion, lengthTolerance, angleTolerance, seed,
  diagnostics: Array<{ constraintId?: string, kind, message, code }>,
  // constraintId 对全局/单位/求解器错误可省略；code 为稳定错误码
  failedConstraintIds, redundantConstraintIds,
  conflictRank: Array<{ constraintId: string, rank: number, reason: string }>,
  // 确定性排序的冲突诊断（真实排序，不是未排序 diagnostics 的副产品）
  solvedHash, validity
}
SketchOutput {
  sketchRevision, entities, vertices, curves, regions, validity
}
```

- **无有效 `SketchSolveResult` 的草图不得被下游消费**；under/over/failed 是
  显式状态，不是 `ok:true`。
- **下游绑定 `sketchRevision`**，不读可变 `Sketch.params`；solved 坐标是派生
  artifact（content-addressed），不是设计事实。
- **求解确定性在 AG1 冻结**：同一 design/config/solver 版本/seed ⇒ 同一解；
  envelope 记录 solverId/version/tolerance/seed；AG5 只做后端可替换。

### 2.5 交互：拖动、诊断、推断

- **拖动求解会话（WP-02C）**：鼠标帧率增量求解通道；warm start；
  initialParams + dragged-set；欠定时的**锚定/最小运动解选择/反翻转**；
  cancel/deadline；**松开才 commit（一次 undo group）**；明确交互延迟预算。
- **DOF 与约束诊断（WP-02D）**：从“过约束一律拒绝”升级为 **accept-as-driven
  + 逐约束诊断**；failed/redundant 列表、conflictingRank 真实排序；constraint
  manager/profile inspector 契约（DOF 可视化、冲突定位、冗余显式处理）。
- **自动推断引擎（WP-02E）**：绘制期几何推断（H/V/midpoint/parallel/
  coincident/tangent、quadrant、Use/Intersection）、抑制键规则；推断出的约束
  **带 provenance 持久化**（origin=constructor + groupId/sourceOpId），不得
  每版重猜。

### 2.6 Region/profile 提取语义

- **构造几何排除**（construction 永不入 profile）；**annotation 默认排除，但
  按 kind 可有资格**（文字 text 可被拉伸成实体，见 §2.1）；**投影/导入的普通
  几何**是否可入 profile 由 `externalRefs` 的 derivation + `profileEligible`
  逐条显式判定，不得 blanket 排除。
- 开闭曲线、自交、切向接合、嵌套/孔 loop、degenerate loop 的确定性规则必须
  先于命名稳定。
- `SketchOutput.regions` 按 revision 暴露；`SketchRegionId` 由 ADR-MAP-03 的
  命名服务分配并持久，签名仅 matcher；profile 语义错误时不得用稳定 ID 指向
  错误 profile。
- preflight：拟议编辑 → 重新 extract → 解析所有依赖 RegionRef，唯一且身份
  不变才允许写入（保留 K1 语义）。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| **legacy 同步进程内 libslvs 整表覆写 + 5 实体/19 约束** | 拒绝为终态 | 无拖动/诊断/推断；进程崩溃风险；GPL；不是专业草图。**现状还含 worker/solved-cache 路径**，故迁移是替换 legacy 而非替换全部 |
| 照搬 `sk*` 为后端 API | 拒绝 | 那是 FeatureScript authoring API，会把局部 ID/authoring 语义固化 |
| **草图域 + 求解器中立 IR + SketchSolveResult/SketchOutput + 拖动/诊断/推断** | **采用** | 覆盖 13 实体与约束全表；交互正确；绳墨可换；与身份/参数契约一致 |
| 求解时 nearest-point 绑定子元素 | 拒绝 | 与 W4 同族静默改指；必须创建时持久绑定 |
| 用草图求解器做装配 mate | 拒绝 | 2D sketch solver ≠ 3D 装配约束求解（见 ADR-MAP-12） |

## 4. 后果

### 正面
- 草图从“5 实体补 ID”升级为完整域：13 实体/顶点/构造/约束全表/求解结果/
  输出/拖动/诊断/推断。
- 求解器中立 IR 使绳墨可换而不改上层；确定性在 AG1 冻结，避免 region 二次
  迁移。
- 交互（拖动/诊断/推断）成为一等能力，而不是“批量求解正确”。
- 绑定持久化消除 nearest-point 静默改指。

### 负面/风险
- 需要新建求解器中立 IR 与拖动/诊断/推断三个子系统，前期投入大。
- 现有 19 kind 到 Onshape 全表的映射不是 1:1，迁移会有不支持项，必须
  fail-closed 而非假装等价。
- 拖动稳定性（欠定解选择/反翻转）是专业草图成败点，需要专门的数值鲁棒性
  工作与基准。
- Slvs 专用 worker 的进程隔离改变服务调用图；GPL 边界必须持续满足。

## 5. 迁移与回滚

1. 旧局部 int/`(id, part)` 引用 dual-read；新写用 `SketchVertexId` + role；
   唯一映射才迁移，否则 legacy-unresolved + 重选。
   **旧 nearest-point 绑定迁移（关键）**：现有弧端点/切点侧/偏移侧绑定是
   nearest-point 派生的，`(id, part)` 唯一性**不能**恢复缺失的持久 side/role。
   因此迁移必须是**一次性**流程：用**迁移前存储的几何**重放 nearest-point
   候选，**恰好一个候选**才接受并固化 side/role；候选不唯一/缺失则
   `legacy-unresolved` + 要求重选，并给结构化 preview/report。**禁止**在每次
   重建时重跑 nearest-point（那会保留被禁止的行为），也**禁止**无校验地一次性
   nearest-point（可能改指）。必须有 coincident/tangent/offset 的负例 fixture。
2. 旧 solved 坐标保留为只读派生；新写不落在 params，改走 solved-cache/
   artifact envelope。
3. 旧 19 kind 到全表的映射显式登记；不支持项 fail-closed，不伪造等价。
4. 回滚：保留旧求解器为 legacy 只读；新 IR/交互可灰度切换；迁移期禁止
   冻结 manifest/schema/ports。
5. **共享顶点修订（D-2026-12-08-04）**：不自动迁移、不自动合并旧顶点；旧
   单 owner vertex 行逐字保留，canonical JSON/designHash 不变。只有显式
   merge/join 编辑（ADR-MAP-21 `applySketchEdit`）才写 `sharedOwners`，并须
   all-or-nothing 重写 `vertexIds`/约束绑定。回滚 shared parser 后，含
   `sharedOwners` 的新 v2 行必须 fail-closed（未知 key 或非 owner 引用），
   不得 strip、不得降级成单 owner；未使用 shared 顶点的旧设计不受影响。
   solved geometry/`SketchOutput` 仍每 vertex ID 一行，不复制几何。

## 6. 验收（AT-15/16 + 求解器 conformance）

- **13 实体逐类**正/负例；构造/参考/标注不入 region；`void` 构造有稳定
  vertex；开闭/自交/嵌套/文字图片/degenerate profile 负例。
- **约束 catalog**：§3.5.2 全表 16 行 + 尺寸子族（含弧长/样条点距/草图到
  平面/中心线）+ continuity G1/G2/G3 逐行有 conformance case；工具派生复合
  单独分层。
- **求解结果**：DOF/under/over/failed；residual/iterations/solverId/version/
  tolerance/seed/solvedHash/validity；无有效 solve 不消费；`ok:true` 不掩盖
  under/over/failed。
- **共享顶点**：四线矩形/弧环按同一 `SketchVertexId` 闭合；旧单 owner 设计
  canonical round-trip 与 designHash pin 不变；重复/非 canonical ownership、
  跨实体非法引用、数值近重合但 ID 不同均 fail-closed；assembler 不以坐标
  闭合。
- **绑定**：创建时持久；重放不 nearest-point 重绑；删除/复用/copy/mirror/
  import/undo/cold-open 0 silent retarget。
- **拖动**：warm start、欠定稳定不翻转、松开一次 undo、帧内 p95 预算实测。
- **诊断**：accept-as-driven、failed/redundant 逐条定位、conflictingRank 真实
  排序、DOF 可视化与求解状态一致。
- **推断**：推断约束 round-trip 持久、每版不重猜、抑制键可关。
- **可替换性**：同一 IR 下未来第二后端可插拔；SLVS 专有物不出 backend 边界。
- 以上进 `scripts/map-harness/corpus/{sketch,interaction}`，可执行后独立复核。

## 7. 不宣称

- 不宣称 13 实体/约束全表/拖动/诊断/推断已实现；不宣称绳墨可用；
- 不宣称任意几何/独立求解器 parity 已证（枚举契约 ≠ 完整语义 parity）；
- 不宣称 in-process 硬超时或 in-flight cancel 已实现；
- 不宣称 Stage 1/G0/G1 关闭；Slvs 仍 SaaS-only 专用 worker，GPL 边界不变；
- 不宣称本 ADR 的签字产生独立 ARB/Legal 意见。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |

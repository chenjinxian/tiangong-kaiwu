# AG1 实现级设计包 — 草图域与 Query/Selection（Phase B）

> **状态：设计文档（Design only）；`AIRR-AG1-SKETCH-2026-12-06` 与
> `AIRR-AG1-QUERY-2026-12-06` 已由 Owner approved 2026-12-06（OD-04/OD-05；
> owner-acting，非独立 ARB/Security/Legal）。本文不是 ADR、不是批准记录、
> 不是实现授权、不是 Gate 证据，也不改变任何 Gate；设计中的 [DESIGN]/OPEN
> 选项仍需实现级 ADR/schema/契约评审确认。**
>
> 日期：2026-12-06
> 任务：WBS A-08b（`MAP-FULL-WBS-2026-12-06.md`）；Phase B 设计包，仅 docs。
> Owner：chenjinxian（AIRR 已批准；本文不代签）。
> 关联：MAP v2.1 AG1/WP-02/02A/02B/02C/02D/02E/03/05/06C、WP-04A/07/18；
> ADR-MAP-05（草图域/求解器中立）、ADR-MAP-06（Query/Selection）、
> ADR-MAP-02（GS 进程拓扑/artifact/revision）、ADR-MAP-03（身份/引用）、
> ADR-MAP-04（参数/单位/表达式/公差）、ADR-MAP-01（四平面/EDE 角色）、
> ADR-MAP-07/10（接口 registry/内核能力，背景约束）。
> 影响面（类别级）：`luban-cad/packages/{shared,viewer,editor}`、
> `luban-cad/apps/web`；私有 `modeling-server`；未来 GeometryService；
> `imodel-native`/Hub/webhook-agent 无新增改动。
> Gate 状态：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。
>
> **本文只使用公开、脱敏事实。** 不包含私有源码路径、密钥、native 构建证据或
> 客户数据；私有后端/求解器仅做类别级引用。本文不宣称任何能力已实现、任何
> AT 已通过、任何许可已裁决或任何 Gate 已关闭。

---

## 0. 阅读边界、来源与设计裁决标记

### 0.1 事实基线

本设计以当前仓库代码与既有证据为基线，以下事实必须先在实现前复核：

| 事实 | 位置/表现 | 对本设计的影响 |
|---|---|---|
| `LubanFeatureRpcInterface` **1.87.0** | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 任何草图/查询契约落地都要 bump `interfaceVersion` 并更新 `docs/architecture/contract-freeze.json`（J1.2） |
| 草图仅 5 类实体 `point/line/circle/arc/spline` | `SketchEntityDto`/`SketchConstraintDto` | 需迁移到 13 类实体；旧 DTO dual-read |
| 19 类约束、per-sketch 局部整数 ID、前端 `maxId+1` | `SketchCreateTool.ts`、`SketchConstraintDto` | 需持久身份服务；ID 不复用；旧 int 只读映射 |
| solved 坐标写回 `Sketch.params`；`SketchSolveStateDto.status="ok"` 可与 `dof>0` 并存 | shared RPC / 当前后端契约 | 需 `SketchSolveResult`/`SketchOutput`/`sketchRevision`，显式 under/over/failed |
| 拖动为客户端整表预览，释放后一次 `updateSketch` | `internal/sketch-drag.ts`、`SketchCreateTool.ts`、`useSketchSystem.ts` | 需后端增量求解会话；拖拽期间零持久写 |
| 自动焊接仅客户端 coincident 扫描，无 provenance | `tools/sketch/sketch-auto-weld.ts` | 需推断约束持久化 origin/group/sourceOp |
| 无统一 QuerySpec；`resolveFaceRef`/`resolveEdgeRef` 只返回裸 `LubanTopologyId`/`FilletEdgeRef` | shared RPC | 需 QuerySpec AST/compiler/executor；TopologyRef 迁移是前置 |
| `CanvasSelection` 是会话选择；face/edge 带 `ownerBodyKey`+topologyId/cacheId，vertex 无持久契约 | `apps/web/src/modules/part-studio/types.ts`、`internal/selection-authority.ts` | SelectionInput/SelectionSpec/ordered 是持久设计意图；屏幕/行号仅 capture |
| `SketchRegionDto` 以面积降序数组下标消费（`regions:number[]`/`regionIndex`） | `FeatureDialog.tsx` | 新写必须 `RegionRef{regionId,signature}`；禁止面积/下标回退 |
| 参考 harness 是合成模型 | `scripts/map-harness/lib/{sketch-domain,query-engine,gs-protocol}.mjs` | 只作语义参考/fixture，不是产品证据、不是 Onshape parity |
| 私有求解器/GS 状态 | 只做类别级：legacy 同步 libslvs 与 worker-backed `SolverClient`+solved-cache 并存；无通用 in-flight cancel；GS 未实现 | 设计必须同时描述 worker 契约与 legacy 退役，不假设异步已全覆盖 |

**规格来源边界（诚实登记）**：Owner 提供的 `ONSHAPE-SK-LAYER-SPEC.md` v0.6 与
`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` v1.1 §3.4–3.7 不在本公开仓内。本文
采用 **已批准的 ADR-MAP-05/06/03/04** 与 `ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md`
对规格语义的汇总；字段级细节（特别是 §3.5.2 约束全表、§3.6.4 conic、
`skConstraint` 绑定、`skImage` 返回值）在 schema 冻结前必须以 Owner 副本逐项
核对。本文不声称已逐字读过仓外规格。

### 0.2 设计标记

本文的每个关键选择都带标记，避免把设计建议误读为批准契约：

- **[ADR]**：由已批准 ADR 直接要求；实现不能偏离，偏离需修订 ADR。
- **[DESIGN]**：本设计提出的实现级选择；AIRR 已 Owner approved 2026-12-06，
  但这些选择仍需在实现级 ADR/schema/契约评审中确认后才能开工。
- **[OPEN-n]**：存在未决 Owner/架构/许可裁决；对应 §6 表格。
- **[BLOCKED]**：受外部前置（许可、私有仓、Gate、身份迁移）阻塞。

### 0.3 范围与非目标

**本设计覆盖**：Phase B 的草图域、求解器中立契约、Query/Selection 代数、
GS/MS 边界、测试矩阵与未决项。不包含：

- 产品代码、shared/backend/web 修改、live 栈、commit/push；
- 13 实体/约束全表/拖动/诊断/推断/QueryEngine/GS 的“已实现”声明；
- Onshape parity、122 接口全量接入、AG1/Stage 1/Gate 关闭；
- 私有后端路径、native 证据、libslvs 许可裁决、绳墨可用性声明；
- 3D mate solver、assembly、drawing、config 产品化（另见 ADR-MAP-12/13/14）。

### 0.4 一句话方案

> **草图侧**：用文档级持久身份 + 13 类实体 schema + 创建时持久绑定 +
> 确定性 profile/Region 提取 + 求解器中立 IR/solved-cache + 显式
> `SketchSolveResult`/`SketchOutput` + 增量拖动/诊断/推断，替换 5 实体
> retrofit；设计定义仍是事实源，solved 坐标/曲线/region 只是带 revision 的
> 派生 artifact。
>
> **查询侧**：用单一 `QuerySpec`/`SelectionSpec` 代数 + 严格序列化/queryHash
> + 两层解析（MS 文档锚点、GS op-local）+ `resolvedAnchorBindings`/digest +
> 有序选择/Query Variable + 四态 fail-closed，替换裸 FaceRef/数组和前端传播；
> compiled refs 只是可失效缓存。
>
> **边界**：MS 拥有 briefcase/写租约/写回/ACL；求解器只走专用 worker；
> GS 纯函数、无回调、不持 briefcase；EDE 只做可选 storage/notification
> adapter；一切写入走现有 FeatureOp/BriefcaseTxns 或登记的例外。

---

## 1. 草图域模型（WP-02/02A/03）

### 1.1 身份与命名服务 [ADR-MAP-03]

#### 1.1.1 类型

```ts
// 所有 ID 都是不透明、文档作用域、创建时分配、永不复用的持久 name。
type SketchId = string;            // 文档内唯一；BIS 元素/记录身份
type SketchRevision = string;      // 草图求值版本（opaque；不是 changeset id）
type SketchEntityId = string;
type SketchVertexId = string;
type SketchCurveId = string;
type SketchConstraintId = string;
type SketchRegionId = string;
type SketchExternalReferenceId = string;
type RegionSignature = string;     // 仅 matcher；不是身份
```

**分配规则 [DESIGN]**：

```ts
interface SketchIdentityAllocator {
  allocateEntity(kind: SketchEntityKind, createdBy: OpIdentity, name?: string): SketchEntityId;
  // (entityId, role) 唯一；重复调用返回同一 VertexId。
  allocateVertex(entityId: SketchEntityId, role: VertexRole): SketchVertexId;
  allocateCurve(entityId: SketchEntityId, role: CurveRole): SketchCurveId;
  allocateConstraint(kind: ManualConstraintKind, createdBy: OpIdentity, name?: string): SketchConstraintId;
  // ID-first：先由命名服务分配 RegionId，再由签名作一致性 matcher。
  allocateRegion(signature: RegionSignature, lineage: RegionLineage): SketchRegionId;
  tombstone(id: SketchEntityId | SketchVertexId | SketchCurveId |
                 SketchConstraintId | SketchRegionId): void;
}
```

- ID 格式不透明（GUID 或等价），不携带面积、顺序、坐标、内核 handle 或
  局部整数语义；不得由 `maxId+1`、数组下标或面积排序派生。
- `allocateVertex` 以 `(entityId, role)` 为幂等键；矩形/正多边形/折线/文字/
  图片等 **void 构造函数**生成的角点/控制点/锚点也必须分配稳定 `SketchVertexId`。
- 删除即 tombstone，**ID 不复用**；undo 恢复原 ID；copy/mirror/import/fork
  必须重生成或显式维护 `sourceId → newId` 映射（ADR-MAP-03 §2.3）。
- `SketchRevision` 在每次设计记录提交时递增（或由内容寻址生成），下游只绑定
  revision；不得把 changeset id、OpLog 序号或 `Sketch.params` 的旧 solved 坐标
  当 sketch revision。
- allocator 状态持久在文档平面（命名服务），**不写入 solved-cache**；旧局部
  int → 稳定 ID 的映射单独保存为迁移表，不混入设计 params。

#### 1.1.2 与 `PersistentRef` 的唯一转换 [OPEN-05]

ADR-MAP-05 的 `SketchBindingRef` 与 ADR-MAP-06 的
`PersistentRef{kind:"sketchVertex"|"sketchEntity"}` 有重叠。本设计建议**唯一
canonical 规则**（AIRR 已批准；实施前仍需 ADR-MAP-06 勘误/契约评审确认）：

```ts
// 草图内部约束/尺寸绑定：只用 SketchBindingRef。
// 跨域查询/选择/外部引用：只用 PersistentRef。
// 转换只允许以下方向，不允许双存：
SketchBindingRef(vertex)  -> { kind:"sketchVertex"; scope; sketchId; vertexId; role }
SketchBindingRef(entity)  -> { kind:"sketchEntity"; scope; sketchId; entityId }
SketchBindingRef(curve)   -> { kind:"sketchCurve"; scope; sketchId; curveId } // 需扩展 PersistentRef
SketchBindingRef(origin)  -> { kind:"sketch"; scope; sketchId } + role:"origin" // 或专用 origin ref
SketchBindingRef(external)-> PersistentRef（原样，带 refRevision）
```

- **禁止**在草图 params 中同时存 `SketchBindingRef` 与 `PersistentRef` 的等价
  表示；两套表示只能有一处持久。
- 若 Owner 不接受 `PersistentRef{kind:"sketchCurve"}` 扩展，则 `curve` 绑定
  必须退化为 owning entity + role（不引入第二套曲线引用）；这会使部分
  curvature/flow 仅能引用整实体。**[OPEN-05]**。

### 1.2 文档与类型总览

```ts
interface SketchDefinition {
  sketchId: SketchId;
  paramsVersion: 1 | 2;              // 1=legacy，2=本设计
  plane: SketchPlaneRef;             // 持久引用 + resolvedFrame 快照
  unitSystem: { length: "mm"; angle: "rad"; display?: UnitSystem };
  entities: SketchEntity[];
  vertices: SketchVertex[];
  constraints: SketchConstraint[];
  externalRefs: SketchExternalReference[];
  origin: { featureId: FeatureId; createdByOpId: string };
}

interface SketchPlaneRef {
  ref: PersistentRef;                // plane/cPlane feature 的持久引用
  resolvedFrame: SketchPlaneFrame;   // 捕获时的 origin/normal/xDir（mm/rad）
  sourceFeatureId?: string;          // legacy 兼容；新写不得只靠它
}
```

- 设计事实：entities/vertices/constraints/externalRefs/plane 的**名义参数**。
- 派生：`SketchSolveResult`、`SketchOutput`（solved positions/curves/regions）、
  solved-cache/artifact；不得把派生数据写回 `SketchDefinition`。
- `SketchDefinition` 序列化必须带 `schemaVersion`/`paramsVersion`；未知高版本
  fail-closed；未知字段不得 `zod strip` 静默丢弃（P0-07/X-11）。

### 1.3 13 类实体逐类 schema [ADR-MAP-05 §2.1]

统一实体基类：

```ts
interface SketchEntityBase {
  id: SketchEntityId;
  kind: SketchEntityKind;
  class: "normal" | "construction" | "annotation"; // 仅分类，不含 reference
  profileEligible: boolean;          // 按 kind/class/source 的有效资格（见 1.4）
  origin: "user" | "constructor" | "projected" | "imported";
  externalRefId?: SketchExternalReferenceId;
  exprParams?: Record<string, ExprWithUnits>; // 可选的表达式意图
  vertexIds: SketchVertexId[];
  curveIds: SketchCurveId[];
}
```

> 坐标/半径等数值在 canonical 单位（mm、rad）下保存名义值；可选
> `exprParams` 保存 `ExprWithUnits` 设计意图与求值快照。求解器只接收名义值；
> 表达式求值失败 fail-closed（ADR-MAP-04）。用户可编辑的尺寸/半径/角度等
> 数值字段必须按 ADR-MAP-04 走 `ParamValue`/`ExprWithUnits`；实体几何的名义
> 坐标是求值快照，**不得**把表达式失败回退为 0 或默认值。

| kind | 几何参数 | 顶点角色（`SketchVertexId`） | 曲线/生成边 | 闭合/资格 |
|---|---|---|---|---|
| `point` | `position` | `point` | 无 | 不可 profile（`pointHasNoProfile`） |
| `line` | `start`,`end` 顶点 | `start`,`end` | `curve` | 开曲线；可组装 profile |
| `circle` | `center`, `radius>0` | `center` | `curve`（closedSingle） | 闭合；可 profile |
| `arc` | `center`,`radius>0`,`startAngle`,`sweepAngle≠0` | `center`,`start`,`end` | `curve` | 开/可闭合；可 profile |
| `ellipse` | `center`,`majorRadius>0`,`minorRadius>0`,`rotation` | `center`,`majorAxis`,`minorAxis` | `curve`（closedSingle） | 闭合；可 profile |
| `ellipticalArc` | ellipse 参数 + `startParameter`,`endParameter`（rad；非退化） | `center`,`start`,`end` | `curve` | 开/可闭合；可 profile |
| `bezier` | `controlPoints`（2..16，非闭合） | `controlPoint[i]` + `start`,`end`（首/末控制点） | `curve` | 开曲线；可 profile |
| `fitSpline` | `points`（≥2）、`closed`、可选起/末导数 | `fitPoint[i]` + `start`,`end` | `curve`（closed 时 closedSingle） | 开/闭合；可 profile |
| `regularPolygon` | `center`,`firstVertex`,`sides`（3..50） | `center`,`vertex[i]` | `edge[i]`（constructor） | 闭合；可 profile；自动约束 |
| `rectangle` | `firstCorner`,`secondCorner`（非退化） | `corner[0..3]` | `edge[0..3]`（constructor） | 闭合；可 profile；自动 H/V |
| `text` | `text`,`fontId`,`fontSize`,`placement`，可选 `glyphContours` | `anchor`,`corner[0..3]` | `glyph[i]` | annotation；若 glyph 有效则可 profile |
| `image` | `imageRef`（resolved asset）、`placement`（可逆） | `corner[0..3]` | 无（位图） | annotation；默认不可 profile [OPEN-01] |
| `polyline` | `points`（≥2 distinct）、`closed`,`constrained` | `vertex[i]` | `edge[i]` | 开/闭合；可 profile |

**逐类校验（fail-closed，错误码见 Appendix A）**：

- 所有坐标/半径/角度必须有限；半径/轴长 > 0；arc `sweepAngle !== 0`；
  ellipticalArc `startParameter !== endParameter`；rectangle 非零宽高；
  polygon `sides` 整数 3..50；bezier 控制点 2..16 且不允许 `closed:true`；
  fitSpline ≥2 且导数有限；text 内容非空、`fontId`/`fontSize` 有效、placement
  可逆；image 引用必须 `status:"resolved"` 且 placement 行列式非零；
  polyline ≥2 个不同点。
- 生成边/角点必须在**构造时**分配 ID；失败构造不得发布任何 entity/vertex/
  curve ID（校验先于分配）。
- 文字/图片的 `imageRef`/`fontId` 是外部资源引用，不是草图内的几何身份；
  `imageId` 与 `cornerId` 必须分开 [OPEN-01/NR-010]。

**conic（Part Studio §3.6.4）[OPEN-09]**：不在 SK 13 函数内，也不在本设计
13 实体表内。必须显式分类为“后续实体类型 / 工具派生 / 暂不支持”，不得在
schema 冻结时静默遗漏或伪装成 ellipse/ellipticalArc。裁决前不得为该接口冻结
字段。

### 1.4 分类、来源、profile 资格

**class 与 profile 资格分离 [ADR-MAP-05 §2.1]**：

- `class` 只有 `normal | construction | annotation`；**禁止 `class:"reference"`**。
- 投影/导入来源用 `externalRefs[]` + entity `origin`/`externalRefId` 记录；
  “reference” 是来源/派生分类的**派生显示概念**，不是持久 class。
  [OPEN-05] 需 Owner 统一术语。
- `profileEligible` 是有效资格（extractor 可重算），不是“是否参与约束”。
  构造几何参与约束/求解，但永不进入 region/profile。

**有效资格矩阵 [DESIGN，结合 ADR]**：

| 实体 | class | 资格 |
|---|---|---|
| point | normal | false（`pointHasNoProfile`） |
| line/arc/bezier/fitSpline/ellipticalArc/polyline(open) | normal | true，但必须组装为闭环才成 region；开线只输出 wire |
| circle/ellipse/regularPolygon/rectangle/polyline(closed) | normal | true，closedSingle/loop |
| 任意 construction | construction | false（`constructionExcluded`） |
| text | annotation | **按 kind 可 true**：glyph 轮廓闭合、非自交、非零面积时才产出 profile；无效 glyph 只拒该 profile，不 blanket 排除 text |
| image | annotation | **默认 false**（`imageProfileRequiresExplicitSpec`）[OPEN-01] |
| 投影/导入普通几何 | normal（按 kind） | 逐条按 kind + `derivation` + `resolutionState==="resolved"` 判定；**不 blanket 排除**；未解析则 false |
| 未解析 external | 任意 | false（`externalReferenceUnresolved`） |

### 1.5 约束 catalog 与绑定持久化（WP-02A）

#### 1.5.1 手工约束 16 行 + 尺寸子族 + continuity

`ManualConstraintKind` 固定为：

```ts
type ManualConstraintKind =
  | "coincident" | "concentric" | "curvature" | "equal" | "fix" | "flow"
  | "horizontal" | "midpoint" | "normal" | "parallel" | "perpendicular"
  | "pierce" | "symmetric" | "tangent" | "vertical" | "dimension";
```

| kind | 绑定 cardinality | 关键语义 |
|---|---|---|
| coincident | 2..N（成对由 `pairs` 显式给出；>2 且无 pairs 只能按显式配对） | 点对点/点到无限底层几何（线支持）/曲线支撑；多点配对规则 [NR-006] |
| concentric | 2 | circle/arc 的 `center` 角色 |
| curvature | 2 | G2（continuity 属性） |
| equal | 2 | 两条 line 长度相等或两个 circle/arc 半径相等 |
| fix | 1 | 创建时捕获锚点（位置/实体） |
| flow | 2 | G3（需足够控制点） |
| horizontal | 1 line 或 2 points | 线水平或点对同 y |
| midpoint | 2（点+line/arc）或 3（三点） | 显式中点 |
| normal | 2 | line ⊥ curve 或 curve ⊥ plane（external plane） |
| parallel | 2..N lines | 方向平行 |
| perpendicular | 2 lines | 方向垂直 |
| pierce | 2 | 草图点/曲线与 external curve 的 pierce 交点 |
| symmetric | 3 | 两同类实体 + 轴线/平面/边 |
| tangent | 2 | G1；按持久 role/side |
| vertical | 1 line 或 2 points | 线竖直或点对同 x |
| dimension | 1..3（按 subfamily） | 见下表；驱动/从动 + ExprWithUnits + 可选 Tolerance |

**尺寸子族**：

| subfamily | 维度 | 绑定 | 备注 |
|---|---|---|---|
| horizontal | length | 两顶点 | 只约束水平距离 |
| vertical | length | 两顶点 | 只约束竖直距离 |
| minimumDistance | length | 两实体（点/线/圆/弧等） | 最小几何距离；不得冻结偶然最近点对 |
| angle | angle | 两直线 + `branch` | `acute/obtuse/directed` 必须显式，不得猜 |
| diameter | length | circle/arc | >0 |
| radius | length | circle/arc | >0 |
| arcLength | length | arc | >0；**建模 Tolerance 不适用**（见 §2.7/§6） |
| splinePoint | length | 两个 spline/bezier 顶点 | 按 `fitPoint/controlPoint` 持久 ID，不按采样最近点 |
| sketchToPlane | length | 一个顶点 + external plane | 有符号距离；plane 必须 resolved/pinned |
| centerline | length | 两同类实体 + construction line | 中线必须是 construction line |

- **continuity G1/G2/G3 是约束属性**，不是新 kind：`tangent→G1`、
  `curvature→G2`、`flow→G3`；不得创建 `kind:"G2"` 之类的伪约束。
- **工具派生复合**（offset/mirror/slotWidth/rectangle/polygon/polyline 自动
  约束）单独分层：`origin:"constructor"` + `groupId`/`sourceOpId`；**不得**
  混入手工 16 行表。旧 `offset/mirror/slotWidth` 迁移规则见 §1.9。
- `constraint.origin` 取值 `user|constructor|projected|imported`；
  `deletable` 显式；推断约束额外带 `inference` provenance（§2.6）。

#### 1.5.2 `SketchBindingRef` 与创建时持久化 [ADR-MAP-05 §2.1/§5]

```ts
type SketchBindingRef =
  | { kind: "entity"; id: SketchEntityId }
  | { kind: "curve"; id: SketchCurveId }
  | { kind: "vertex"; id: SketchVertexId; role: VertexRole }
  | { kind: "origin" }
  | { kind: "external"; ref: PersistentRef; role?: string };

interface SketchConstraintBinding {
  ref: SketchBindingRef;
  role: string;                       // 约束内的语义角色
  side?: "start" | "end" | "left" | "right" | "positive" | "negative" | string;
}

interface SketchConstraint {
  id: SketchConstraintId;
  kind: ManualConstraintKind;
  bindings: SketchConstraintBinding[];
  pairs?: Array<[number, number]>;    // coincident 等成对索引；>2 绑定必须显式
  dimension?: {
    subfamily: DimensionSubfamily;
    expr: ExprWithUnits;
    nominal: Quantity;                // canonical mm/rad 求值快照
    driving: boolean;
    branch?: "acute" | "obtuse" | "directed";
    tolerance?: Tolerance;            // 建模公差；不是求解容差
  };
  continuity?: "G1" | "G2" | "G3";
  origin: "user" | "constructor" | "projected" | "imported";
  groupId?: string;
  sourceOpId?: string;
  deletable: boolean;
  inference?: { rule: string; suppressKey?: string; confidence?: number };
  acceptedAsDriven?: boolean;
  acceptedConflictIds?: SketchConstraintId[];
}
```

**创建时持久化规则 [ADR]**：

1. 每个 binding 在创建时必须解析到恰好一个目标（entity/vertex/curve/external），
   否则零变更 + `sketch/missing-binding` 或 `sketch/ambiguous-binding`。
2. `role`/`side` 由创建者显式给出（工具知道端点/切点侧/偏移侧）；不得由求解器
   在后续按 nearest-point 重算。
3. 删除/重建/撤销/冷开/序列化后，binding 仍按 ID/role/side 解析；tombstone/
   缺失即 `sketch/stale-binding` + 阻断，不寻找最近替代。
4. 复制/镜像/导入：新实体分配新 ID；约束若跨新实体则必须重映射或重生成，
   不得复用旧 ID 冒充同一目标。
5. 旧数据的一次性 nearest-point 重放见 §1.9；**禁止每次重建重跑**。

### 1.6 外部引用、投影与 Use/Intersection（WP-02A/06C）

```ts
interface SketchExternalReference {
  id: SketchExternalReferenceId;
  derivation: "project" | "intersect" | "use" | "import";
  source: QuerySpec | PersistentRef;         // ADR-MAP-06 的引用
  sourceRevision: SketchRevision | VersionRef;
  sourceConfig: ConfigContext;
  resolutionState: "resolved" | "stale" | "ambiguous" | "unsupported";
  entityToSource: Array<{
    entityId: SketchEntityId;
    sourceRef: PersistentRef;
  }>;
}
```

- 外部引用是**持久来源**，不是求解器重投影的临时结果；`entityToSource` 只在
  唯一映射时更新（ADR-MAP-05/06）。
- `derivation:"use"/"intersect"` 也走同一 QuerySpec/PersistentRef；禁止为 Use
  另造一套选择语义。
- 当前 `SketchExternalReferenceDto` 的数字 `entityIds`/`localEntityId`/
  `LubanTopologyId` 与本设计不一致，迁移见 §1.9/§3.10；**在 TopologyRef
  迁移完成前，新写不得把裸 topology id 冻结成新契约** [OPEN-06]。
- 前端 `internal/sketch-use-candidates.ts` 当前在客户端枚举面/边候选并调用
  `getSubEntityGeometry`/`resolveFaceRef`。本设计将其降级为**显示/输入辅助**：
  产品提交只发 `seed + rule/QuerySpec`，由后端 QueryEngine 解析；候选枚举不得
  成为持久选择权威（ADR-MAP-06 §2.4/AIRR Q-A10）[DESIGN]。
- 未解析 external 的实体：`profileEligible=false`；草图求解可继续，但相关
  约束/输出 fail-closed；不得用旧坐标/最近边/折线近似冒充 resolved。

### 1.7 Profile / Region 提取（WP-03）

#### 1.7.1 算法骨架（设计伪代码）

```ts
function extractProfiles(def: SketchDefinition, ctx: ProfileContext): ProfileExtraction {
  const edges: ProfileEdge[] = [];
  const textLoops: Loop[] = [];
  const rejected: Diagnostic[] = [];
  const diagnostics: Diagnostic[] = [];

  for (const entity of def.entities) {
    const eff = effectiveProfileEligibility(entity, def.externalRefs);
    if (entity.class === "construction") continue;          // 永不入 profile
    if (!eff.eligible) { rejected.push(eff.diagnostic); continue; }
    if (entity.kind === "point") { rejected.push(pointHasNoProfile(entity)); continue; }
    if (entity.kind === "image") { rejected.push(imageProfileUnsupported(entity)); continue; }
    if (entity.kind === "text") {
      const glyph = textGlyphLoops(entity, def);
      textLoops.push(...glyph.validLoops);
      rejected.push(...glyph.rejected);                     // 逐 contour 拒收
      continue;
    }
    const direct = directEntityEdges(entity, def);          // line/arc/circle/...
    if (direct.rejection) { rejected.push(direct.rejection); continue; }
    edges.push(...direct.edges);
  }

  const assembled = assembleChainsByPersistentVertex(edges); // 分叉>2 fail
  const loops = [...validateClosedLoops(assembled.loops), ...textLoops];
  rejected.push(...assembled.rejected);

  const nesting = classifyNestingEvenOdd(loops);            // crossing/boundary -> ambiguous fail
  if (nesting.ambiguous) return failClosed(nesting.diagnostics);

  const regions = buildRegions(loops, nesting);             // outer + holes; canonical signature
  return {
    status: "ok",
    edges, loops, wires: assembled.wires, regions,
    rejected, diagnostics,
    tolerances: PROFILE_TOLERANCES,                         // 分离的 closure/area/display
  };
}
```

#### 1.7.2 各语义规则

- **构造排除**：`class:"construction"` 永不产生边/loop/region；但继续参与约束
  与求解。仅含构造几何的 profile 选择 fail-closed（`constructionExcluded`）。
- **开/闭**：
  - 闭环必须由**持久顶点身份**首尾相等（`startVertex === endVertex`）判定；
    显示容差/视觉接近**不得**闭合 loop。视觉接近给 `loopNearMiss` 诊断。
  - 开线输出 wire（`closed:false`），不是 region；solid profile 请求默认拒绝
    开 wire（`openProfile`），只有显式允许开轮廓的曲面/薄壁选项才可解析
    （由具体 feature 契约决定）。
- **自交**：
  - 闭环边界（线性段/精确曲线）自交 => `selfIntersectingLoop` fail-closed；
    不得选择任意“较大/较小”的封闭区域。
  - AG1 优先复用 `@itwin/core-geometry` 的精确 curve-curve 相交；对不支持
    的曲线类型必须 fail-closed（`profileIntersectionUnsupported`），不得用
    显示折线采样冒充精确。参考 harness 的采样只用于合成 fixture。
- **嵌套/孔 loop**：
  - 用 even-odd 深度确定 outer/hole；hole 的 parent 是最近的 even-depth 容器；
    交叉或边界相触 => `ambiguousNesting` fail-closed；不得按面积排序猜孔。
  - hole 集合按规范化签名排序；region 面积仅作显示/诊断，不进入身份。
- **degenerate**：零面积、重复塌缩、零长度边界段、单线首尾重合等
  `degenerateLoop`/`degenerateSegment` fail-closed；不得输出零体积实体。
- **text**：
  - 每个 glyph contour 必须 `closed`、点数≥3、非自交、面积>areaTolerance；
    有效 contour 各自形成 loop；无效 contour 只拒该 profile
    （`textGlyphInvalid`），不 blanket 排除 text。
  - `profileEligible` 按 kind 可 true；annotation class 不自动否定 profile。
  - 字体/glyph 生成器是外部依赖 [OPEN-13]；不可用时 text 可存在但 profile
    提取 fail-closed，不得用占位字形冒充。
- **image**：
  - 默认 `profileEligible=false`；只有 Owner 明确授予显式 spec 资格时才可
    提取 [OPEN-01]；image 的 `imageId` 与 corner IDs 必须区分 [NR-010]。
- **投影/导入普通几何**：按 kind + derivation + resolutionState 逐条判定；
  不 blanket 排除；未解析即拒收。
- **确定性**：
  - loop token 规范化：`(sourceStableId, direction, loopRole)`；方向由有符号
    面积符号确定；闭环 token 旋转到字典序最小起点。
  - region 排序按签名（不按面积）；同一输入 + 同一 extractorVersion/tolerances
    => 同一 region 顺序与同一签名。
- **Region 身份 [ADR-MAP-03 §2.5]**：
  - `RegionSignature = outer + holes` 的 canonical token set；**不含** area/
    centroid/boundary anchor/region ordinal/fragment count。
  - `RegionId` 由命名服务分配并持久；签名只做 matcher/一致性校验。
  - 解析 ID-first：先按 `regionId` 找唯一 region，再校验 signature；签名
    碰撞（如对称 spline/多交叉）必须确定性归属或 fail-closed，不得 area/index
    回退。
  - preflight：拟议编辑 → 重新 extract → 解析所有依赖 `RegionRef`；唯一且
    身份不变才允许写入（K1 语义）。
- **Tolerances（分离）**：`displayTolerance`（UI/视觉）、`geometricClosureTolerance`
  （持久顶点闭合/退化判定）、`areaTolerance`（零面积判定）分开命名；均不是
  求解器 length/angle tolerance，也不是建模 Tolerance。

#### 1.7.3 `RegionRef`

```ts
interface RegionRef {
  kind: "region";
  scope: RefScope;
  sketchId: SketchId;
  regionId: SketchRegionId;          // 新写必须带
  signature?: RegionSignature;       // matcher/一致性校验
  paramsVersion: 1 | 2;
}
```

- 新 FeatureOp 不得再写 `regions:number[]`/`regionIndex`；旧字段只读 dual-read。
- 下游特征/查询绑定 `RegionRef`，不绑定面积排序下标。

### 1.8 `SketchOutput`（ADR-MAP-05 §2.4）

```ts
interface SketchOutput {
  sketchRevision: SketchRevision;
  designHash: string;
  config: ConfigContext;
  entities: SketchOutputEntity[];    // 含有效 profileEligibility
  vertices: SketchOutputVertex[];    // 稳定 ID + role + solved position
  curves: SketchOutputCurve[];       // 持久 SketchCurveId + 端点/闭合
  regions: SketchOutputRegion[];     // RegionRef + loops/edgeTokens
  wires: SketchOutputWire[];         // 开线（不是 region）
  diagnostics: Diagnostic[];
  validity: {
    valid: boolean;
    outputEligible: boolean;         // 消费策略见 §2.3/OPEN-03
    solveStatus: SketchSolveStatus;
    solvedHash: string;
    sketchRevision: SketchRevision;
  };
}
```

- 只在 `SketchSolveResult` 通过信封校验、`validity.valid` 且
  `solveStatus` 不在 failed/overConstrained 时生成；`designHash`/`sketchRevision`
  必须与当前设计一致，否则 `staleDesignHash`/`staleSketchRevision` fail-closed。
- 下游只读 `SketchOutput`（按 revision），不读可变 `Sketch.params` 的旧 solved
  坐标；`SketchOutput` 是派生 artifact，不应反写设计记录。
- `outputEligible` 与 `valid` 分开：under-constrained 是否允许下游消费是
  [OPEN-03]；无论策略如何，`solveStatus` 必须原样暴露，UI 不得显示为“完全约束”。

### 1.9 从 5 实体/19 约束原型迁移（ADR-MAP-05 §5）

#### 1.9.1 版本与读路径

- `Sketch.params` 继续作为旧事实；新增 `paramsVersion`：
  - `1` = legacy（5 实体/19 约束、局部 int、solved 坐标混存）；
  - `2` = 本设计。
- 新 reader 双读 1/2；新 writer 只写 2；未知高版本 fail-closed；旧 reader 对 2
  只读或拒绝，不 `zod strip`。
- 旧 solved 坐标保留只读派生；不批量改写旧文档；迁移报告必须可回放
  （未解析项/重选动作/受影响特征）。

#### 1.9.2 旧实体 → 新实体

| 旧 | 新 | 规则 |
|---|---|---|
| `point` | `point` | 单 vertex `point`；坐标有限 |
| `line` | `line` | `p1/p2` → `start/end` 顶点 |
| `circle` | `circle` | `center`；radius>0 |
| `arc` | `arc` | `center/startAngle/sweepAngle`；`center/start/end` 顶点；sweep≠0 |
| `spline`（恰 4 controlPoints） | `bezier` | 控制点 → `controlPoint[i]`；端点 start/end；degree=3 |
| `spline`（fitPoints 语义独立且无控制点真源） | `fitSpline` | 仅当可证明 fitPoints 为真源；否则 `legacy-unresolved` |
| `spline`（periodic/控制点数不支持/拟合点与控制点冲突） | — | `legacy-unresolved` + 重选，不猜 |
| 旧 `projected` 标记 | `origin:"projected"` + externalRefs + entityToSource | 唯一映射才迁移；歧义/缺失保留旧投影状态并 fail-closed |

- 旧 spline 的 `controlPoints` 为真源（当前 shared 注释）：fitPoints 只用于
  结构化引用对齐；因此**默认映射为 bezier**，fitPoints 只在端点等价时作为
  兼容元数据保留；`{part:"point",index}` 绑定若需要 fitPoint 角色则 unresolved。
- 所有新实体/顶点/曲线 ID 由命名服务分配；旧 int 保存到 `legacyIdMap`，仅
  用于旧引用解析。

#### 1.9.3 旧约束 → 新约束

| 旧 kind | 新 | 规则 |
|---|---|---|
| `coincident` | `coincident` | 2 个 ref → 一对；>2 且无旧 pairing 记录 => `legacy-unresolved`（NR-006） |
| `horizontal`/`vertical` | 同名 | line 或点对；refs 映射 |
| `parallel`/`perpendicular`/`equal`/`concentric`/`midpoint`/`tangent` | 同名 | tangent 默认 G1；绑定 role/side 持久化 |
| `fixed` | `fix` | 创建时捕获锚点 |
| `symmetric` | `symmetric` | 2 同类 + 轴线/plane/edge；类型不匹配 unresolved |
| `angle` | `dimension.angle` | 旧 direction-vector 语义 → `branch:"directed"`；若值/绑定无法唯一证明，`legacy-unresolved` |
| `distance` | `dimension.minimumDistance` | 两实体距离；绑定唯一才迁移 |
| `radius`/`diameter` | `dimension.radius`/`diameter` | 驱动状态从 `driven` 反向映射（driven=true→driving=false） |
| `length` | **[OPEN-09]** | 10 子族无显式 lineLength；只有能唯一表达为 `minimumDistance`（两个持久点）时才迁移，否则 `legacy-unresolved`；不得伪造成 angle/radius |
| `offset`/`mirror`/`slotWidth` | **工具派生复合** | 不进入手工 16 行表；只有可证明等价展开时才建成 `origin:"constructor"` group（parallel + signed distance / symmetric / hidden radial constructions），否则 `legacy-unresolved` + 重选 |
| 旧 `driven` | `dimension.driving=false` | 求解器不消费；UI 只读值 |
| 旧 `expression` | `dimension.expr` + 求值 | 求值器不支持的表达式 => unresolved，不回退 0 |
| 旧 `value` | `Quantity`（mm/rad canonical） | 单位从字段默认解释；非有限/量纲不符 => unresolved |

- 旧 `offset/mirror/slotWidth` 是 ADR-MAP-05 明确“工具派生复合”的项；
  **不得**为了“全表 round-trip”把它们塞进 16 行手工约束，也不得在迁移时
  静默丢弃。保留为 legacy 只读/重选，或按可证明展开建 constructor group。

#### 1.9.4 旧 `SketchRef` → `SketchBindingRef`

| 旧 | 新 |
|---|---|
| `number` 指向 point 实体 | `{kind:"vertex", id:<point 的 vertexId>, role:"point"}` |
| `number` 指向非 point 实体 | `{kind:"entity", id:<entityId>}` |
| `{entity, part:"start"/"end"}` | `{kind:"vertex", id, role:"start"/"end"}` |
| `{entity, part:"center"}` | `{kind:"vertex", id, role:"center"}` |
| `{entity, part:"point", index}` | 仅 fitSpline 迁移时 `fitPoint[index]`；bezier 迁移则 unresolved |
| `{entity, part:"handle", index}` | `{kind:"vertex", id, role:"controlPoint[index]"}` |
| `{origin:true}` | `{ref:{kind:"origin"}, role:"origin"}` |

- 旧约束的**求解时 nearest-point side/role** 必须做**一次性重放**（§1.9.5）。
- 旧 `SketchExternalReferenceDto` 的数字 `entityIds`/`LubanTopologyId` 在
  TopologyRef 迁移前只读；不得把局部 id 当模型引用。

#### 1.9.5 一次性 nearest-point 重放（关键安全规则）

```text
for each legacy constraint needing side/role:
  load the PRE-MIGRATION stored geometry snapshot (not post-migration rebuilt)
  enumerate all candidate bindings under the old nearest-point rule
  if exactly one candidate within the old tolerance:
      persist that (vertexId, role, side) into the new constraint
  else:
      mark legacy-unresolved; require user reselect; do NOT guess
never rerun this replay on subsequent rebuilds
```

- 必须覆盖 coincident/tangent/offset 的负例：两候选、零候选、候选随版本变化。
- 迁移报告记录每个未解析项、候选集与重选动作；不批量改写旧文档。

#### 1.9.6 Region / 外部引用 / 旧 solved 坐标

- 旧 `regions:number[]` / `regionIndex`：只有迁移时能唯一映射到新
  `RegionRef` 才迁移；碰撞/歧义 => `legacy-unresolved`；旧特征保留旧几何但
  status=1，**不得 area/index 回退**。
- 旧 external refs：唯一映射才更新 `source`/`entityToSource`；否则保留旧投影
  状态并 fail-closed。
- 旧 solved 坐标：保留为只读派生；不参与新 `SketchDefinition` 事实；旧下游在
  迁移期可读旧值，但不得当新事实。
- `SketchSolveStateDto.status="ok"`：**不自动等同 `solved`**；`dof>0` 必须显式
  `underConstrained`；over 只能经显式 accept-as-driven 或诊断表达。

### 1.10 交互、工具与事务边界

- 草图创建/编辑工具仍是唯一 `Sketch.*` 工具族；禁止注册 editor vendored
  `SketchTools`（X-02 已关闭）。
- 所有写路径走 `LubanFeatureRpcInterface` FeatureOp + `BriefcaseTxns`/
  `saveChanges`；预览/求解/拖动帧零持久写；标准 `onCommitted`/
  `onModelGeometryChanged` 是唯一提交/几何变更信号。
- 当前 `insertSketch`/`updateSketch` 整体覆写非 invertible（X-05）；本设计
  要求在实现前补可逆 op 或正式 HITL+审计，不得把现状当“撤销已完成”。拖动/
  accept-as-driven/推断提交都必须在自己的命令组内，一次用户动作一个 undo group。
- 装饰件（viewer `sketch-curves-decoration`/dimensions/glyph）只做显示，不参与
  拾取/持久化；装饰件消费 `SketchOutput`/revision（或旧 params 只读兼容），
  不得成为第二数据源。

---

## 2. 求解器中立 IR 与求解契约（WP-02B/02C/02D/02E）

### 2.1 `SolverNeutralSketchIR`

```ts
interface SolverNeutralSketchIR {
  irVersion: "solver-neutral-sketch-ir-v1";
  sketchRevision: SketchRevision;
  designHash: string;
  paramsVersion: 1 | 2;
  plane: SketchPlaneFrame;          // 已解析的草图局部系；不含 workplane handle
  unitSystem: { length: "mm"; angle: "rad" };
  seed: number;                     // 求解确定性种子（不是随机 UI 种子）
  tolerances: {
    length: number;                 // solverLengthTolerance
    angle: number;                  // solverAngleTolerance
  };
  iterationBudget: number;
  deadlineMs?: number;
  entities: Array<{
    id: SketchEntityId;
    kind: SketchEntityKind;
    params: SketchEntityGeometry;   // 名义值；不含 libslvs handle/常量
    vertices: Array<{ id: SketchVertexId; role: VertexRole }>;
    construction: boolean;          // 仍参与求解
    exprDependencies?: string[];    // 变量/表达式依赖（名义值已求值）
  }>;
  constraints: Array<{
    id: SketchConstraintId;
    kind: ManualConstraintKind;
    bindings: SketchConstraintBinding[];   // 持久 (id, role, side)
    dimension?: {
      subfamily: DimensionSubfamily;
      nominal: Quantity;            // 已求值；不传建模 Tolerance
      driving: boolean;
      branch?: string;
    };
    continuity?: "G1" | "G2" | "G3";
    origin: "user" | "constructor" | "projected" | "imported";
    groupId?: string;
    sourceOpId?: string;
  }>;
  draggedSet: Array<{ vertexId: SketchVertexId; target: SketchPoint2 }>; // 空=普通 solve
  initialParams?: SolvedVertexParams;  // warm start；拖动/增量用
  motionPolicy?: {
    minimizeMovement?: boolean;       // 欠定最小运动
    anchorVertices?: SketchVertexId[]; // 欠定锚定（显式）
    preventFlip?: boolean;            // 反翻转（实现策略）
  };
  modelingToleranceDigest?: string;   // 只用于 envelope/审计；不进入数值求解
}
```

**硬规则 [ADR-MAP-05 §2.3]**：

- IR 中不得出现 libslvs 常量、数值 handle、workplane、首点锚定语义或
  4-state 映射；不得把建模 `Tolerance`（fit/deviation/limits 等）作为几何
  求解输入。
- 约束按稳定顺序传给求解器（`createdSeq`/ID 的确定性顺序）；不得依赖 Map/
  对象属性迭代顺序。
- `initialParams`/`draggedSet` 只来自受控的求解会话，不从客户端自由文本读入。
- `seed`、`solverId`、`solverVersion`、length/angle tolerance 必须进入结果
  envelope 与 cache key；同 design/config/solver 版本/seed 必须复现同一解。

### 2.2 Worker / solved-cache 契约

```ts
interface SketchSolveRequest {
  protocolVersion: 1;
  requestId: string;
  mode: "solve" | "drag-frame" | "diagnose";
  sketchId: SketchId;
  sketchRevision: SketchRevision;
  designHash: string;
  config: ConfigContext;
  ir: SolverNeutralSketchIR;
  deadlineMs: number;
  cancelToken?: string;
}

interface SketchSolveResponse {
  requestId: string;
  status: "ok" | "stale" | "cancelled" | "faulted";
  envelope?: SketchSolveResult;     // 仅 status="ok" 时
  solvedParams?: SolvedVertexParams;
  diagnostics: Diagnostic[];
  worker: { solverId: string; solverVersion: string; crashReceipt?: string };
}
```

- **进程边界 [ADR-MAP-02 §2.1/ADR-G2-06]**：草图求解只走**专用 Slvs worker**
  （或未来绳墨专用 worker），不得并入通用 GS kernel worker，也不得在 MS 事件
  循环内同步执行全表求解。worker 有界队列、watchdog/heartbeat、结构化 crash
  receipt、重启退避。
- **legacy 事实**：Stage 0b 已有 worker-backed `SolverClient` + solved-cache，
  但生产默认/containment 尚未关闭、legacy 同步 libslvs 并存，且没有通用
  in-flight cancel（只有队列级取消/超时）。本设计：
  - 新契约以 worker 为主；legacy 只读/退役路径单独登记；
  - `cancelToken`/`deadline` 是**协作式**的，不得宣称硬取消已实现；
  - worker 崩溃只杀该 worker；MS 保持存活；op 标 fault；last-healthy 可显示
    但不可作为 current 消费。
- **solved-cache [ADR-MAP-02 §2.4/ADR-MAP-04 §2.6]**：
  - 内容：`SketchSolveResponse` + solvedParams + envelope + worker versions；
    以完整求解键索引，`{sketchRevision, mode}` 只作辅助失效索引。
  - 只缓存可复现结果；failed/over 的诊断可缓存供 UI 复现，但**永不**产生
    `SketchOutput`/valid artifact。
  - 命中缓存不等于当前：必须校验 designHash/sketchRevision/config/solver
    version/tolerances/seed；任一不符即丢弃重算。
  - solved 坐标/曲线/region 作为 content-addressed artifact（CAS），逻辑身份
    仍是 sketchRevision/RegionId；hash 只做完整性/去重/缓存。

### 2.3 `SketchSolveResult` 与状态语义

```ts
type SketchSolveStatus = "solved" | "underConstrained" | "overConstrained" | "failed";

interface SketchSolveResult {
  sketchRevision: SketchRevision;
  designHash: string;
  config: ConfigContext;
  status: SketchSolveStatus;
  dof: number;
  residualMax: number;
  iterations: number;
  solverId: string;
  solverVersion: string;
  lengthTolerance: number;
  angleTolerance: number;
  seed: number;
  diagnostics: Diagnostic[];
  failedConstraintIds: SketchConstraintId[];
  redundantConstraintIds: SketchConstraintId[];
  conflictRank: Array<{ constraintId: SketchConstraintId; rank: number; reason: string }>;
  acceptedAsDrivenIds: SketchConstraintId[];
  solvedHash: string;
  validity: {
    valid: boolean;
    outputEligible: boolean;
    envelopeComplete: boolean;
    residualsFinite: boolean;
    solvedHashMatches: boolean;
  };
  solved: {
    entities: SolvedSketchEntity[];
    vertexPositions: Record<SketchVertexId, SketchPoint2>;
    draggedSet: SketchVertexId[];
  };
  ok: boolean;                      // 仅 status==="solved" 时为 true
}
```

| status | 含义 | `ok` | `validity.valid` | `outputEligible` | 下游 |
|---|---|---|---|---|---|
| `solved` | 残差在容差内，DOF=0 | true | true | true | 可生成 `SketchOutput`；下游按 revision 消费 |
| `underConstrained` | 残差在容差内，DOF>0 | **false** | true（数学上有效） | **[OPEN-03]** 由策略决定 | 必须显式暴露 under；不得显示为 solved；是否允许特征消费待 Owner |
| `overConstrained` | 冲突/冗余/rank>DOF | false | false | false | 不生成输出；诊断可显示；accept-as-driven 后可重解 |
| `failed` | 不收敛/迭代/超时/worker fault/非法 IR | false | false | false | 不生成输出；last-healthy 仅显示、不可消费 |

- **`ok:true` 只能表示 solved**；不得用 `ok:true` 掩盖 under/over/failed
  （AIRR SK-A5/A9）。
- **conflict 不是独立 status [OPEN-02]**：本设计把冲突表达为
  `status:"overConstrained"` + `diagnostics`（`conflictingConstraints`/
  `duplicateConstraint`/`overConstrained`）+ `failedConstraintIds`/
  `redundantConstraintIds`/`conflictRank`。若 Owner 决定需要独立
  `"conflict"` status，必须修订 ADR-MAP-05 并统一所有消费者。
- `conflictRank` 必须确定性排序（真实排序，不是 diagnostics 副产品）：
  排序键建议 `(role: failed < redundant, constraint createdSeq, constraintId)`
  或等价稳定键；rank 从 1 递增；每次求解可复现。
- `solvedHash` 覆盖 envelope + solved 输入（不含 worker 私有状态）；
  `validateSolveEnvelope` 必须重算并比对；不匹配 `sketch/solve-envelope-invalid`。
- `dof` 与状态一致：solved/over 时 dof=0；under 时 dof=baseDof-rank>0；
  failed 时 dof=0（未定义）并带诊断。

### 2.4 诊断、冗余与 accept-as-driven（WP-02D）

- 诊断 code 必须 locale-neutral、稳定；前端负责 zh/en 映射；不得把私有路径/
  密钥/native 证据写入诊断。
- 重复约束：canonical constraint key（kind + sorted bindings + dimension
  nominal/driving/branch + continuity）相同即冗余；不得因数组顺序不同而漏判。
- 同目标多个 driving dimension 且 nominal 不同：冲突；记录
  failed/redundant；不得静默覆盖。
- driving dimension 作用于 fixed 目标：冲突；accept-as-driven 或删除 fix。
- rank>DOF：标记超出预算的冗余约束；不得用数值投影掩盖。
- **accept-as-driven（ADR-MAP-05 §2.5）**：
  - 只能通过显式命令，把指定 `dimension.driving` 从 true 改为 false；求解器
    **永不**自行翻转 driving 状态；
  - 命令必须记录 `acceptedAsDriven`/`acceptedConflictIds`；一次命令一个 undo
    group；失败零变更；
  - 推荐新增 FeatureOp `acceptSketchDimensionAsDriven`（见 Appendix B）或在
    `updateSketchConstraint` 上做显式 mode；不得把“求解时自动转 driven”当实现。
  - `acceptedConflictIds` 在后续求解中保留用于诊断；不得用来掩盖新冲突。

### 2.5 拖动增量求解会话（WP-02C）

#### 2.5.1 协议

```ts
interface SketchDragSession {
  sessionId: string;
  sketchId: SketchId;
  baseRevision: SketchRevision;
  baseSolveHash: string;
  draggedSet: SketchVertexId[];     // 当前帧拖动的顶点
  lastFrameSeq: number;
  warmStart: SolvedVertexParams;
}

// RPC/会话（名称待 shared 契约评审；不是产品实现）
startSketchDrag(input: {
  sketchId: SketchId;
  baseRevision: SketchRevision;
  baseSolveHash: string;
  draggedSet: SketchVertexId[];
  initialParams: SolvedVertexParams;
  deadlineMs: number;
}): Promise<{ sessionId: string }>;

solveSketchDragFrame(input: {
  sessionId: string;
  frameSeq: number;                 // 严格单调；旧帧响应丢弃
  dragged: Array<{ vertexId: SketchVertexId; target: SketchPoint2 }>;
  deadlineMs: number;
  cancelToken?: string;
}): Promise<{
  frameSeq: number;
  status: SketchSolveStatus;
  vertexPositions: Record<SketchVertexId, SketchPoint2>;
  solve: SketchSolveResult;         // 诊断/DOF；不持久
  stale: boolean;
}>;

cancelSketchDrag(sessionId: string): Promise<void>;
commitSketchDrag(input: {
  sessionId: string;
  frameSeq: number;
  expectedSolveHash: string;
  baseRevision: SketchRevision;
}): Promise<FeatureOpResult>;
```

- 屏幕→草图局部换算可复用现有 `internal/sketch-drag.ts` 的纯数学部分；但
  **客户端不再生成整表预览、不再在每帧/释放时 `updateSketch` 整体覆写**。
- 每帧只发 dragged-set 目标位置；求解器 warm start + 最小运动 + 显式锚定/
  反翻转；返回 solved positions 给 UI 渲染。帧内零持久写。
- `frameSeq` 单调递增；迟到的旧帧/旧 session 响应必须丢弃（stale-clobber 防
  竞态）。`deadlineMs` 超时返回 failed/cancelled；不得阻断事件循环。
- **commit**：仅在鼠标释放时一次；校验 session/baseRevision/expectedSolveHash/
  frameSeq；后端重解（不得信任客户端 solved positions）；通过后以一个 undo
  group 写入最小设计 delta（见 §2.5.2）。stale base/lease/digest 不一致 => 零写。
- **p95 预算 [OPEN-12]**：由 Owner 定并实测；未定前不得宣称交互达标。
- 拖拽期间不得重排约束数组、不得重建 Entity 表、不得触发 region/profile
  重算（除非显式预览请求）；求解失败时保留上一帧显示并给诊断，不得假成功。

#### 2.5.2 提交语义（关键设计选择）[DESIGN，OPEN-10]

- `SketchDefinition` 是参数化设计事实；**求解器产生的所有 solved 坐标不入
  design params**。
- 拖动提交只写**用户显式拖动的自由 DOF 最小设计 delta**（例如被拖动线的端点、
  被拖动圆的圆心/半径）以及分支选择所需的 `SketchSolveSeed` artifact；
  **不写**非拖动实体/约束求解出的整表坐标。
- 约束导致的几何变化仍由重解产生，作为 `SketchOutput`/artifact 暴露；若拖动
  的顶点被约束完全决定，提交可以只记录 seed/无设计 delta，后端重解得到最终
  几何。
- 该“最小 delta + seed artifact”规则的合法性需 AIRR Owner 批准；在 X-05
  可逆 op 未完成前，commit 仍按非 invertible 例外处理（HITL+审计或明确登记）。

### 2.6 自动推断 provenance（WP-02E）

- 推断规则表（绘制期）：H/V、midpoint、parallel、perpendicular、coincident
  （端点/点在线/点在圆）、tangent（G1）、quadrant、Use/Intersection；每条规则
  需有正/负例与“抑制键”规则。
- 推断结果在**提交时**转成真实 `SketchConstraint` 行：
  - `origin:"constructor"`；
  - `groupId` = 一次绘制手势/操作组；
  - `sourceOpId` = 提交 FeatureOp id（若 envelope 尚无 opId，则登记为 AG4 前置，
    不伪造幂等）；
  - `inference.rule`/`suppressKey`/`confidence`（可选）；
  - `deletable` 与用户手工约束一致（默认 true，关键构造关系可 false）。
- 推断**只发生一次**：加载/重建/冷开时读取已持久约束，不得按几何重新猜测；
  抑制键可关闭规则；抑制后不得在后续版本复活。
- 推断引擎不得成为第二套约束权威：推断行与手工行使用同一 `SketchConstraint`
  schema、同一求解器 IR、同一 undo/审计路径。
- 当前 `sketch-auto-weld.ts` 的客户端 coincident 扫描只可作为输入辅助；
  产品化后必须把候选/结果纳入上述 provenance 模型，不得保持“每版重算、无来源”。

### 2.7 容差分离（ADR-MAP-04 §2.5/§2.6）

| 容差 | 归属 | 用途 | 是否进入求解 | cache key 分量 |
|---|---|---|---|---|
| `Tolerance`（default/none/symmetrical/deviation/limits/min/max/basic/fit…） | 建模/标注元数据 | 尺寸标注/工程图/PMI | **否** | `modelingToleranceDigest`（仅 eval/artifact key） |
| `solverLengthTolerance` | 求解器 | 长度/位置收敛 | 是 | `solverLengthTolerance` |
| `solverAngleTolerance` | 求解器 | 角度/方向收敛 | 是 | `solverAngleTolerance` |
| `kernelTolerance` | 几何内核 | BRep 布尔/求交等 | 内核路径 | `kernelTolerance` |
| `displayTolerance` | 投影/显示 | 视觉近闭合提示 | 否 | 不进求解 key |
| `geometricClosureTolerance` | profile 提取 | 几何闭合/退化判定 | 否（提取器） | `extractorVersion`+tolerance |
| `areaTolerance` | profile 提取 | 零面积判定 | 否 | 同上 |

- **建模 Tolerance 不得作为数值求解输入**；求解器只接收名义量 + driving 状态 +
  solver length/angle tolerance。
- **Tolerance 适用性 [OPEN-04]**：ADR 明确“部分草图尺寸可加公差；单线距离、
  弧长不可”。本设计至少固定：
  - `arcLength` 携带 Tolerance 必须拒收/剥离为诊断（参考 harness 已按此）；
  - 单线距离（minimumDistance 的点-线/线-线特例）默认不适用；
  - 其余子族（horizontal/vertical/angle/diameter/radius/splinePoint/
    sketchToPlane/centerline 及 fit 类）逐项由 Owner/规格确认。
  - 实现不得静默“接受但不使用”；不适用必须拒收并给结构化诊断。
- cache key 中四个分量分开命名（`modelingToleranceDigest`、
  `solverLengthTolerance`、`solverAngleTolerance`、`kernelTolerance`），不得用
  未限定 `tolerance` 混淆。

### 2.8 legacy 求解路径迁移

- legacy 同步 libslvs 路径：保留只读/灰度回退，不成为新契约的一部分；
  worker-backed 路径逐步成为全部产品路径；生产默认/containment 关闭前不得称
  “异步已全覆盖”。
- 同一 IR/结果 envelope 下，未来绳墨后端可插拔；SLVS 专有物不得越过 worker
  边界；专用 worker 不并入 GS。
- 旧 `SketchSolveStateDto` 映射到新 `SketchSolveResult`：`status="ok"` 只有在
  `dof===0` 且 residuals 合格时才映射 solved；`underconstrained` → under；
  `conflicting` → over；`failed` → failed；不得反向把新状态塞回旧 `ok`。
- GPL：libslvs **GPL-3.0-only，仅纯云 SaaS 专用 worker**（X-08）；on-prem/
  客户端交付前必须替换为绳墨或取得独立 Legal 结论。SBOM/许可清单同 PR。

---

## 3. QuerySpec / SelectionSpec 代数（WP-06C，runtime 部分 AG3/WP-04A）

### 3.1 AST（ADR-MAP-06 §2.1–2.3）

```ts
type QuerySpec =
  | ({ kind: "entity"; entity: QueryEntityKind; within?: QuerySpec;
       where?: EntityPredicate } & QueryNodeMeta)
  | ({ kind: "createdBy"; geometryOpId: GeometryOpId;
       entity?: QueryEntityKind } & QueryNodeMeta)
  | ({ kind: "modifiedBy"; geometryOpId: GeometryOpId;
       entity?: QueryEntityKind } & QueryNodeMeta)
  | ({ kind: "splitBy"; geometryOpId: GeometryOpId;
       side: "front" | "back"; entity?: "face" | "edge" | "body";
       toolId?: GeometryOpId } & QueryNodeMeta)
  | ({ kind: "ownerBody"; of: QuerySpec } & QueryNodeMeta)
  | ({ kind: "adjacent"; of: QuerySpec; relation: AdjacencyRelation;
       entity: QueryEntityKind; sameBody?: boolean } & QueryNodeMeta)
  | ({ kind: "tangent"; of: QuerySpec; entity: "face" | "edge";
       continuity?: "G1" | "G2" | "G3";
       tolerance?: number } & QueryNodeMeta)
  | ({ kind: "convexity"; of: QuerySpec;
       value: "convex" | "concave" | "tangent" } & QueryNodeMeta)
  | ({ kind: "pattern"; seed: QuerySpec; patternOpId?: GeometryOpId;
       instanceNames?: string[]; includeSeed: boolean } & QueryNodeMeta)
  | ({ kind: "propagate"; seed: QuerySpec;
       rule: PropagationRule } & QueryNodeMeta)
  | ({ kind: "upstreamFeature"; featureId: FeatureId; portId?: string;
       entity?: QueryEntityKind;
       provenance?: "created" | "modified" | "all" } & QueryNodeMeta)
  | ({ kind: "variable"; name: string } & QueryNodeMeta)
  | ({ kind: "trackThroughMerge"; mergeOpId: GeometryOpId;
       source: QuerySpec } & QueryNodeMeta)
  | ({ kind: "union"; operands: [QuerySpec, QuerySpec, ...QuerySpec[]] } & QueryNodeMeta)
  | ({ kind: "intersect"; operands: [QuerySpec, QuerySpec, ...QuerySpec[]] } & QueryNodeMeta)
  | ({ kind: "subtract"; left: QuerySpec; right: QuerySpec } & QueryNodeMeta)
  | ({ kind: "literal"; refs: PersistentRef[] } & QueryNodeMeta);

interface QueryNodeMeta {
  version: 1;                        // 严格版本；高版本 fail-closed
  nodeId?: string;                   // 编译后冻结；锚点节点必需
  anchor?: "MS";                     // 仅文档锚点节点；需 nodeId
}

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

**跨类型来源 [ADR]**：`PersistentRef`、`RefScope`、`SnapshotToken`、
`ConfigContext`、`FeatureId`、`GeometryOpId`、`Diagnostic`、`ExprWithUnits`、
`Quantity`、`Tolerance` 以 ADR-MAP-03/04/06 为准；shared 契约评审必须从单一
来源引用/生成，禁止在本设计或实现中另造平行 DTO。

**AST 补充说明 [DESIGN，AIRR 已批准；实施前仍需 ADR-MAP-06 勘误/契约评审确认]**：`splitBy.toolId` 与
`tangent.tolerance` 是对 ADR-MAP-06 类型草案的**实现级补充**（参考执行器
需要显式 tool 选择与 numerical tolerance 才能表达多 tool/切向扩展）；若 AIRR
不接受该补充，则多 tool `splitBy` 只能返回 `ambiguous`，`tangent` 使用求解器
契约默认值。其他 kind 的字段与 ADR-MAP-06 §2.2 一致；不得以“参考实现支持”
为由绕过 ADR 修订。

**硬序列化规则 [ADR]**：

- 每个节点 `kind` 必填；未知 kind/未知 key/高版本/非对象 => fail-closed
  （`query/unknown-kind`、`query/unknown-key`、`query/high-version`）。
- 不允许函数、kernel handle、ECInstanceId、面积/质心/数组下标、屏幕坐标、
  `regionIndex` 或裸 `{nodeId,entityId}` 进入 QuerySpec。
- `literal.refs` 与 ordered operands 保持用户顺序；无序结果只为 digest 做
  canonical sort，绝不改变用户顺序。
- `undefined` 不序列化；`absent`/`null` 按 schema 唯一归一；不得用 `zod strip`
  静默丢字段（P0-07/X-11）。
- `literal` refs 必须带 `RefScope` + pinned revision；未 pin 的 ref =>
  `query/unpinned-ref`。

### 3.2 严格解析、queryHash 与编译

#### 3.2.1 规范哈希

```ts
queryHashFor(spec) = sha256( stableStringify( canonicalize(spec) ) )

canonicalize:
  - object keys sorted
  - undefined omitted
  - arrays preserved (literal/ordered 顺序不变)
  - numbers must be finite
  - versions/nodeIds 参与哈希；不做本地化/格式化
```

- 对子树分别计算 queryHash；`resolvedAnchorBindings[].queryHash` 必须对应
  该锚点子树的 hash。
- `queryHash` 只是查询意图的完整性/缓存键，**不是输出身份**。

#### 3.2.2 编译流程

```text
compileQuerySpec(spec, ctx) -> QueryPlan | QueryCompileError
  1. strict validate AST（kind/key/version/scope/revision/refs）
  2. assign/validate nodeId：
       - 新写必须有稳定 nodeId（或编译时分配并冻结回写 spec）
       - canonical path = parentPath + kind + ordinal（仅诊断/对号）
       - 重复 nodeId => fail
  3. per-subtree queryHash
  4. domain classification（见 3.3）
  5. capability check：
       - 文档锚点 resolver 能力
       - op-local 能力（AG1 未实现 => unsupported，不假装）
  6. 输出 QueryPlan {
       planId, rootHash,
       nodes: [{ nodeId, path, domain, queryHash, kind, dependencies }],
       anchorNodes, orderedGroups, diagnostics
     }
```

- 编译失败零写、返回结构化 `QueryCompileError`；不得部分执行。
- 计划必须保留每个节点的依赖与 domain；混合树必须带
  `resolvedAnchorBindings` 槽位。
- `nodeId` 的语法/分配策略属于新契约；旧 QuerySpec 无 nodeId 时只能迁移为
  单一 literal 或标记 `legacy-unresolved`，不得猜结构。

### 3.3 两层所有权：文档锚点 vs op-local

| Query kind | 默认域 | 说明 |
|---|---|---|
| `literal` | documentAnchor | refs 已带 scope/revision；MS ID-first 解析 |
| `entity` | 取决于 `within`：无 within 或 anchor-only within => documentAnchor；含 op-local within => geometryContext | 在锚点/几何上下文过滤 |
| `ownerBody` | 取决于 `of`：anchors -> documentAnchor；op-local -> geometryContext | body 身份必须在同一 revision |
| `upstreamFeature` | documentAnchor | 只读**已物化** valid output（FeatureId/portId/outputRevision） |
| `variable` | 取决于其命名 QuerySpec | Query Variable 行；AG1 只准备 anchor-only |
| `union/intersect/subtract` | 任一子节点 op-local => geometryContext；否则 documentAnchor | 同一 revision/域 |
| `createdBy/modifiedBy/splitBy` | geometryContext | op 计划内部产生；MS 解析时实体不存在 |
| `pattern` | 依赖同一计划内 pattern op => geometryContext；已有物化 pattern output => documentAnchor | 必须唯一 owner；instanceNames 稳定 |
| `adjacent/tangent/convexity` | 纯 anchor 拓扑且 MS 有稳定拓扑能力 => documentAnchor；依赖 op-local 产出 => geometryContext | AG1 只承诺契约；具体能力需 capability 标记 |
| `propagate` | geometryContext（后端传播权威） | 前端只发 seed+rule |
| `trackThroughMerge` | geometryContext | 只经 merge id-map；不回调 MS |

- **MS 只解析文档/会话锚点**：body、草图、平面、RegionRef、MateConnectorRef、
  Query Variable、已物化 OutputRef；pinned `{changesetId,journalSeq,sessionId,
  branchId}` + config。
- **GS 在自己的 GeometryContext/id-map 上求值 op-local**：createdBy/modifiedBy/
  splitBy、同一计划内 pattern/trackThroughMerge/adjacent/tangent 等；**不回调
  MS、不持 briefcase handle**。
- 混合树：MS 下发 `resolvedAnchorBindings[]{queryHash,nodeId,refs,diagnostics}`；
  GS 按 nodeId 对号入树；缺失/重复/hash 不匹配 => `gs/anchor-binding` fail-closed。
- GeometryOpId 在同一 versioned OpPlan 内唯一、显式、可重放；引用不存在/未来/
  自身/failed op 均失败。
- **AG1 边界**：AG1 只可实现 QuerySpec 契约 + 文档锚点 resolver + 参考执行器；
  op-local runtime 属 AG3/WP-04A，不得在 AG1 写成已实现或已通过。

### 3.4 执行器语义（逐 kind）

| kind | 语义/约束 | fail-closed |
|---|---|---|
| `literal` | 每个 ref ID-first 唯一解析；scope/config/revision 一致；union 去重；不同实体共用同一持久 ID => ambiguous | `stale:missing`、`stale:revision`、`ambiguous`、`unsupported` |
| `entity` | 在 `within` 结果内按 entity kind + where 过滤；where 维度 AND | unknown kind/predicate/entity；within 失败传播 |
| `createdBy` | 只取 created（不含 modified/consumed）；op 必须 valid 且在 historyPosition 可见 | 缺 op/重复 op/op failed/revision 不符 => stale/revision |
| `modifiedBy` | 只取已有但被该 op 修改的实体；不与 consumed 混集 | 同上 |
| `splitBy` | front/back 由 split-side provenance；多 tool 未指定 => ambiguous；零新边合法空集 | 非法 side/tool 缺失/多 tool 未指定 |
| `ownerBody` | 每个 BodyId 去重；PartRef ≠ BodyRef；输入 revision 一致 | mixed revision / missing body / no owner / duplicate ID |
| `adjacent` | 按 relation 扩展；non-manifold > expected 不截断 | invalid relation、missing/ambiguous、cardinality |
| `tangent` | 按共享边/顶点 + 声明 continuity + tolerance BFS；顺序确定；sharp neighbor 排除；不扩 tolerance | wrong domain、nonlinear/unsupported、missing |
| `convexity` | 本版只承诺 edge 的邻面法向分类；其他 kind unsupported | wrong domain/unsupported value |
| `pattern` | seed 唯一 owner；instanceNames distinct/non-empty 且与 transforms 等长；seed 顺序保留；includeSeed 显式 | empty seed、0>1 pattern、missing instance、invalid names |
| `propagate` | 后端算子；protrusion/pocket/hole/fillet/bounded/tangent/loop/equal/parallel/pattern；分叉/开边界/未知 operator 不得部分选择 | wrong domain、frontend authority、open/ambiguous、unsupported |
| `upstreamFeature` | 只读 historyPosition 可见的 valid output/port；禁未来特征/隐藏 cache/名称猜测 | missing/duplicate feature、invalid output/port、provenance 非法 |
| `variable` | 按名绑定 history 行；不展开静态集合；可见性由消费方 historyPosition；循环/自引用 fail | missing/duplicate/future/cycle/unsupported |
| `trackThroughMerge` | 每个 source ref 唯一 map 到 target；source context 之后不可用 | 0=>stale；>1=>ambiguous；无 map=>unsupported |
| `union` | 去重（persistent identity）；保留有序语义时不做 canonical sort 改序 | mixed domain/revision、非 resolved 子节点 |
| `intersect` | 按持久身份交集；同一 snapshot | mixed revision/domain、非 resolved |
| `subtract` | left − right，按持久身份；坐标相同但 ID 不同不删除 | mixed revision/domain、非 resolved |

- **splitBy 的侧别语义**：必须使用 split-side provenance；D.2 `front` =
  non-steep/visible，`back` = steep/invisible；D.3 `front` = visible、
  `back` = invisible（含 edge-on invisible）；不得按法向/质心/位置猜侧；零新边
  是合法空集（min=0），不得伪造一条边。
- **createdBy 的 imprint 例外**：D.5 `ownExistingImprints=true` 可显式把既有
  imprint 标为该 op created；默认只取 created，不与 modified/consumed 混集。
- **Root cardinality**：`min/max/exactly/single`；ordered item 每项必须恰一。
- **Resolved 条件**：`status==="resolved" && cardinality.ok` 才能进入
  validate→plan；否则零写、last-healthy 只显示且阻断下游。
- **0**：literal/命名 ref 缺失/tombstone => `stale:missing`；动态集合可为空，
  min>0 => `tooFew`，仅 min=0 可提交空集。
- **1**：ID-first 唯一 + scope/config/revision 一致；rev 不符 => `stale:revision`；
  类型/filter 不匹配不得静默丢弃凑数。
- **>1**：单 ref/exactly-one/映射多候选 => `ambiguous`（带全部候选）；合法集合
  可多项，超 max => `tooMany`；**绝不取 first/截断**。
- **unsupported**：未知 kind/高版本/未实现传播/无稳定能力的顶点；不得降级为
  area/index/centroid/nearest/bounding-box/head。
- **前端传播**：`propagate`/pattern expansion 在后端权威求值；若调用上下文
  authority 不是后端 QuerySpec，则 `query/frontend-propagation` 拒绝。

### 3.5 有序选择、Boundary U/V、pattern seed

```ts
type SelectionMode = "toggle" | "range" | "box-inside" | "box-crossing";
type SelectionEntityKind = QueryEntityKind | "sketchEntity" | "sketchVertex" |
  "region" | "mateConnector" | "feature";

type SelectionFilter =
  | { kind: "entity"; allow: SelectionEntityKind[] }          // allow 内 OR
  | { kind: "bodyKind"; allow: EntityPredicate["bodyKind"][] }
  | { kind: "geometry"; allow: EntityPredicate["geometry"][] }
  | { kind: "region"; sketchId?: SketchId }
  | { kind: "feature"; interfaceIds?: string[] };

type PropagationRule =
  | { operator: "protrusion" | "pocket" | "hole" | "fillet" | "bounded";
      domain: "face"; boundary?: QuerySpec }
  | { operator: "tangent"; domain: "face" | "edge";
      continuity?: "G1" | "G2" | "G3"; tolerance?: number }
  | { operator: "loop"; domain: "edge"; chain: "closedLoop" | "connected" }
  | { operator: "equal"; domain: "edge"; measure: "length" | "radius";
      tolerance?: number }
  | { operator: "parallel"; domain: "edge"; tolerance?: number }
  | { operator: "pattern"; domain: "face" | "edge";
      patternOpId?: GeometryOpId; instanceNames?: string[] };

interface SelectionSpec {
  filters: SelectionFilter[];        // 不同 filter 维度 AND；不匹配不入集
  min: number;                       // >=0
  max: number | null;                // null=不限；否则 >=min
  mode: SelectionMode;
  ordered: boolean;
  propagation?: PropagationRule[];
}

interface SelectionInput {
  scope: RefScope;
  spec: SelectionSpec;
  query: QuerySpec;                  // 持久设计意图
  compiled?: CompiledQuery;          // 派生、可丢弃
}

interface CompiledQuery {
  queryHash: string;
  sourceToken: SnapshotToken;
  config: ConfigContext;
  refs: PersistentRef[];
  resolutionDigest: string;
  resolverVersion: string;
}
```

- **toggle**：未选项追加、已选项移除；`ordered:true` 保留追加顺序，移除不重排。
- **range**：仅 Feature list；持久化 FeatureId，不存行号；不得把行号/数组下标
  当身份。
- **box**：左→右 box-inside；右→左 box-crossing；Ctrl+拖动反选；屏幕坐标/
  方向只属于 capture 事件，重建不得重放框选。
- **filters**：`entity/bodyKind/geometry/region/feature`；allow 内 OR，不同 filter
  维度 AND；不匹配不得进入选择集。
- **ordered operands**：Loft profiles、Boundary U/V、pattern seed、guide/path
  必须 ordered 且提供 Reorder；每项独立 cardinality；Reorder 只改顺序，不重选、
  不改 ref；path 连通性/guide-profile 相交性另行校验。
- **Boundary U/V**：
  - 必须分组 `{U:[...], V:[...]}`；每组内保序；不得 flatten/交换；
  - 每项恰一 ref；角色丢失 => `query/role-loss`；消费者排序 =>
    `query/ordered-sort` 拒绝。
- **pattern seed**：seed refs 在生成实例之前；`instanceNames` 与实例关联；
  不得按名称/ID canonical sort 替代 seed-first 语义。
- **selection 函数（设计签名）**：

```ts
resolveOrderedSelection(groups, options): OrderedResolution
reorderOrderedSelection(queries, permutation, options): OrderedResolution
resolveBoundarySelection(groups: {U, V}, options): OrderedResolution
resolveOrderedPatternSelection(seeds, pattern, options): OrderedResolution
```

  每个函数返回 `status/reason/refs/diagnostics/cardinality/ordered/groups`；失败
  不得部分返回。

### 3.6 Query Variable 与 dirty closure

```ts
interface QueryVariableRow {
  kind: "queryVariable";
  id: QueryVariableId;
  name: string;                      // [A-Za-z_][A-Za-z0-9_]*；scope 内唯一
  description?: string;
  historyPosition: number;
  paramsVersion: number;
  query: QuerySpec;                  // 命名的 QuerySpec；不展开静态集合
}
```

- 下游 `{kind:"variable", name}` 按名绑定；可见性由消费方 `historyPosition`；
  前向/未知名/重复名/循环/自引用 => fail-closed。
- rename 在同一 command 更新全部下游绑定；move 后重新校验可见性；
  selection/criteria/convexity/upstreamFeature 归一为
  literal/entity+predicate/convexity/upstreamFeature，再 union/subtract/
  intersect。
- 依赖闭包：`queryVariableRow → 消费 feature`；嵌套 variable/upstreamFeature/
  literal/config 变化驱动 dirty closure；只重算 compiled refs/artifact，不改写
  QuerySpec。
- 当前变量是独立表（MAP SD-5），不是 history 行；Query Variable 的实现依赖
  WP-06B/ADR-MAP-04 先行 [OPEN-11]。AG1 只能冻结契约，不得宣称已实现。

### 3.7 `resolvedAnchorBindings` 与 digest（两层解析硬契约）

```ts
interface ResolvedAnchorBinding {
  queryHash: string;                 // 该锚点子树的规范 hash
  nodeId: string;                    // 锚点节点稳定 ID/canonical path
  refs: PersistentRef[];             // 该节点的 refs，不是整棵树的扁平集合
  diagnostics: QueryDiagnostic[];
}

computeQueryResolutionDigest(queryHashes, bindings) =
  sha256(stableStringify({
    queryHashes: sorted(queryHashes),
    resolvedAnchorBindings: sortedBy(queryHash,nodeId)(normalizedBindings)
  }))
```

- MS 下发的不是扁平 `resolvedRefs`，而是锚点节点→refs 的绑定；GS 按 nodeId
  对号入树。
- `queryResolutionDigest` 覆盖 queryHash 全集 + 每个 binding 的 refs/diagnostics；
  写回事务内重查；不一致零写。
- 缺失 nodeId/binding、重复 binding、binding.queryHash 不匹配 =>
  `query/missing-anchor-binding`/`duplicate-anchor-binding`/
  `anchor-query-hash-mismatch` fail-closed。
- 没有混合树的绑定结构，GS 无法知道 refs 属于哪个锚点子查询；这是硬契约，
  不是可选优化。

### 3.8 解析状态与失败表

| 状态 | reason | 触发 | 写入 | 下游 |
|---|---|---|---|---|
| `resolved` | — | 语法/能力/ID/scope/config/revision/cardinality 全部通过 | 允许进入 validate→plan | 可消费（按调用方） |
| `stale` | `missing` | literal/命名 ref 缺失/tombstone；动态集合为空且 min>0 | 零写 | 阻断；last-healthy 仅显示 |
| `stale` | `revision` | ref/操作/feature 的 revision 或 historyPosition 不符 | 零写 | 阻断 |
| `ambiguous` | `multipleMatches` | 单目标 >1 候选/映射歧义/重复持久 ID | 零写 | 阻断；返回全部候选 |
| `unsupported` | kind/version/capability | 未知 kind/高版本/未实现传播/无稳定能力 | 零写 | 阻断；不得降级 |
| cardinality `tooFew`/`tooMany` | — | 0<min / >max | 零写 | 阻断 |
| `unsupported` | `frontendPropagation` | 前端自行传播/猜测 | 零写 | 阻断 |

- 错误必须结构化、locale-neutral；不得 `first`/截断/area/index/centroid/
  nearest/bounding-box/head fallback。
- `queryResolution` 的 `diagnostics` 可含候选，但不得把候选当结果。

### 3.9 从旧引用/选择迁移

| 旧事实 | 新契约 | 迁移规则 |
|---|---|---|
| 裸 `FaceRef[]`/`EdgeRef[]`/`BodyRef[]` | `literal` QuerySpec + 可选 compiled refs | 在 scope/body/TopologyRef 唯一映射后包装；不唯一 => legacy-unresolved + 重选 |
| 旧 `tangentPropagation` 等布尔值 | 显式 `tangent`/`propagate` | 只在语义逐项等价时迁移；不反推 protrusion/pocket/hole/fillet/bounded/框选意图 |
| 旧数组顺序 | ordered operands（Loft/Boundary/pattern seed/guide/path） | 已记录顺序可保留；未记录顺序不得伪造 |
| `SketchExternalReferenceDto` 数字 ids/`LubanTopologyId` | `SketchExternalReference.source: QuerySpec/PersistentRef` + revision/config/state/entityToSource | 唯一映射才更新；歧义保留旧状态并 fail-closed |
| `CanvasSelection`（会话） | `SelectionInput{scope,spec,query,compiled?}` | 会话选择不持久；accept 时归一；cacheId 不得进入 QuerySpec |
| `LubanTopologyId{nodeId,entityId}` / `resolveFaceRef` | `TopologyRef{scope,body,kind,persistentId,validity,cardinality}` | 先完成 ADR-MAP-03 身份迁移；未迁移前不得冻结新写契约 [OPEN-06] |
| Region/`regions:number[]` | `RegionRef{regionId,signature}` | 先完成 Region 身份；签名只做 matcher；不引入 regionIndex/面积排序 |

### 3.10 Selection UI / 前端权威边界

- 前端只做 capture/显示/排序操作：将点击/框选/toggle 归一为 `SelectionInput`
  + QuerySpec；不自行传播、不自行枚举后伪装设计意图。
- `store.canvas.selection` 仍是唯一选择权威；`connection.selectionSet` 仅经
  `internal/selection-authority.ts` 单向投影；子实体（face/edge/vertex）不进入
  iTwin `SelectionSet`。
- `cacheId`/`subEntityId`/屏幕坐标/行号只在工具活跃期/capture 事件有效；不得
  进入持久 QuerySpec。
- 对 `sketch-use-candidates.ts` 等当前客户端候选枚举：仅显示/输入辅助；
  提交必须走 seed+QuerySpec，后端解析；候选失败可提示，但不得成为持久选择。
- Reorder UI 只改 `ordered` 数组顺序；不得改 ref/ID；冷开/undo 后顺序保持。
- 选择错误码 locale-neutral；不输出私有路径/密钥。

---

## 4. GeometryService / MS 边界与数据流

### 4.1 角色与进程拓扑（ADR-MAP-02 §2.1）

| 角色 | 职责 | 禁止 |
|---|---|---|
| MS（唯一可写） | briefcase、写租约、BIS writeback、EDE 适配、文档锚点解析、query compiled cache、写回重查 | 不把全表求解塞进事件循环；不长时间持锁做 kernel |
| GeometryService 进程池 | 纯函数几何求值：GeometryContext、OpPlan、op-local QueryEngine、artifact/provenance | 不持 briefcase handle、不回调 MS、不依赖文档会话生命周期 |
| 专用 Slvs worker | 草图求解/拖动帧/诊断；进程隔离、有界队列、watchdog、crash receipt | 不并入通用 GS worker；不把 SLVS 常量/handle/workplane 带出 |
| 未来 document actor | 会话所有权/序列化（ADR-G0-09 前提） | 不能由 GS 池替代 |
| viewer/projection | 只读显示；decorations 只显示 | 不参与拾取/持久化/事实源 |
| EDE | 可选 storage/notification adapter | 不作为执行器/projection/第二 dirtiness/undo 权威 |

- 迁移顺序：先 in-MS 模块（同 EvalRequest/ArtifactManifest 接口、纯重构），再
  进程池（仅 transport 变化）；明确拒绝 worker-threads-only 作为崩溃隔离。
- kernel/solver 崩溃只杀 worker；op 标 fault 并保留 last-healthy；MS 不死。
- 全远程 GS 只作 scale-out 备选；协议 transport-agnostic。**GS 进程池不是
  per-document actor 的落地**；ADR-G0-09 的 actor/会话隔离前提不变，不能由
  GS 池替代。

### 4.2 草图求值数据流（设计序列）

```text
A. 草图创建/编辑（用户或 Agent）
  1. applyFeatureOp(insertSketch/updateSketch/... , session)
  2. MS: 认证/ACL(doc.write)/写租约 -> strict schema/paramsVersion
  3. 构造 SketchDefinition；解析 externalRefs/plane 的 QuerySpec/PersistentRef
     at sourceToken+config；未解析 => 零写，结构化错误
  4. 构造 SolverNeutralSketchIR（名义值；seed/tolerances/budget/deadline）
  5. 专用 Slvs worker solve -> SketchSolveResult（+solvedParams）
  6. MS 校验 envelope：schema/solvedHash/finite/versions/tolerance/designHash
  7. status failed/over => 不生成 SketchOutput；设计零写；诊断可存
     status solved/under => BriefcaseTxns/saveChanges 写 SketchDefinition
     + solve artifact/seed artifact 到 CAS（同一命令组）
  8. 返回 FeatureOpResult/op receipt；一次动作一个 undo group

B. 拖动
  1. startSketchDrag（校验 baseRevision/baseSolveHash/租约/ACL）
  2. solveSketchDragFrame（帧 seq 单调；warm start；零持久写）
  3. cancel 或 commit：
     commit 校验 baseRevision/expectedSolveHash/frameSeq
     -> 后端重解（不信任客户端 solved）-> 最小设计 delta + seed artifact
     -> 一个 undo group；stale => 零写

C. 读取/下游消费
  1. getSketch/read 返回 SketchDefinition + solve status + output revision
     （不得隐式重建/写事务）
  2. 特征/region 消费者按 sketchRevision 读取 SketchOutput（valid 且按
     OPEN-03 策略 outputEligible）
  3. 下游不得读可变旧 solved params；last-healthy 仅显示/阻断
```

### 4.3 Query 求值数据流

```text
1. Feature/Sketch 输入携带 QuerySpec（ParamValue kind="query"/SelectionInput）
2. strict parse -> QueryPlan（nodeId/queryHash/domain/capability）
3. MS DocumentAnchorResolver:
   - pinned sourceToken {changesetId,journalSeq,sessionId,branchId} + config
   - resolves literal/variable/upstreamFeature/ownerBody/... anchors
   - emits resolvedAnchorBindings[] + queryResolutionDigest + diagnostics
   - any anchor failure => zero write, structured error
4. EvalRequest -> GS（AG3）:
   - includes opPlan/materializedParams/sourceToken/command/config/
     queryResolutionDigest/resolvedAnchorBindings/inputArtifactLocators/
     topologyIdMaps/evalEnvelope
   - GS evaluates op-local queries in GeometryContext/id-map; no MS callback
   - returns ArtifactManifest + entityProvenance + OpResult + echoed
     token/command/config/digest
5. MS writeback transaction:
   - recheck current token + lease/fencing + command + config + digest
   - mismatch => reject response, zero write
   - match => write dirty ports only (logical group may contain multiple
     physical txns)
6. Projection/UI reads resolved revision; compiled refs are disposable cache
```

### 4.4 `EvalRequest` / `ArtifactManifest`（ADR-MAP-02 §2.2）

设计字段以 ADR-MAP-02 为准，不在此重抄全部；本设计只补充草图/查询相关：

- `EvalRequest` 必含：
  - `sourceToken`、`command{opId,baseRevision,groupId,actor}`、`config`；
  - `queryResolutionDigest`、`resolvedAnchorBindings[]`、`resolutionDiagnostics`；
  - `evalEnvelope{kernelId/version, solverId/version, kernelTolerance, kernelSeed,
    solverLengthTolerance, solverAngleTolerance, solverSeed,
    modelingToleranceDigest, paramsVersion, definitionVersion}`；
  - `topologyIdMaps`、`inputArtifactLocators`。
- `ArtifactManifest` 必含：回显 token/command/config/digest；输出 artifact
  locator + 逻辑 `OutputRef{featureId,portId,outputRevision}`；id-map；
  entityProvenance（created/modified/consumed/creatorOpId/splitSide/
  instanceName）；OpResult/receipts/diagnostics。
- `partial` 默认仅诊断、非持久；只有显式 savepoint commit 且标记 partial/
  faulted 才可保留，且必须阻断下游；不得把 partial 当 valid。
- 写回只写脏端口；逻辑组可包含多个物理事务（沿用 ADR-G0-10/ADR-G2-08），
  不改“一组=一个 EditTxn”。

### 4.5 Cache key / digest 矩阵

| Key | 组成 | 用途/说明 |
|---|---|---|
| `SketchSolveKey` | irVersion + designHash + paramsVersion + configDigest + solverId/Version + solverLengthTolerance + solverAngleTolerance + seed + mode + initialParamsDigest + draggedSetDigest | 仅求解相关；**不含 modelingTolerance**（不是输入） |
| `SketchOutputKey` | SketchSolveKey + solvedHash + extractorVersion + profileTolerances(digest) | 派生输出/region artifact |
| `QueryCompiledKey` | queryHash + sourceToken + configDigest + resolverVersion + variable resolution/paramsVersion + op-local outputRevision | compiled refs 可丢弃 |
| `EvalKey` | paramsVersion + definitionVersion + config + revision + kernelId/Version + solverId/Version + kernelTolerance + kernelSeed + solverLengthTolerance + solverAngleTolerance + solverSeed + modelingToleranceDigest + queryResolutionDigest | 完整求值键；`{token range, port}` 仅辅助索引 |
| `ArtifactKey` | content hash（SHA-256 bytes） | 完整性/去重/缓存；**不是**逻辑输出身份 |

**Digest 定义 [DESIGN]**：

- `stableStringify`：对象键排序、`undefined` 省略、数组保序、数字有限；不得
  使用 locale/平台相关格式化。
- `designHash`：SketchDefinition 的 canonical hash（不含 solved 派生、不含
  cache/seed artifact）；包含 paramsVersion/plane/unit/entities/vertices/
  constraints/externalRefs。
- `SolverIrDigest`：IR canonical hash；用于 solver cache/审计；不含建模
  Tolerance。
- `solvedHash`：SketchSolveResult envelope + solved 输入的 content hash；
  重算必须一致。
- `queryHash`：QuerySpec 子树 canonical hash；literal/ordered 保序。
- `queryResolutionDigest`：queryHashes 排序 + bindings 排序/规范化；
  覆盖 refs/diagnostics；写回重查。
- `artifactContentHash`：字节 SHA-256；只做完整性；逻辑身份仍是
  `OutputRef.outputRevision`/`SketchRegionId`。
- 版本/seed/tolerance 均进入相应 key；不得用裸 `sketchRevision` 当全局 key。

### 4.6 权威、ACL 与审计

- **MS 是 PEP**：所有用户/Agent 写入口（FeatureOp/直改/save/push/abandon/
  drag commit）沿用现有 ACL/写租约/rate limit；查询/求解读遵循同一 ACL/scope；
  解析/求解不得隐式触发 rebuild 或写事务。
- **求解 worker/GS 不是用户权威**：不持有用户 ACL、不直接面向用户；输入由
  MS 授权后下发；GS 无回调。
- **前端不是传播权威**：QuerySpec/SelectionSpec 的持久设计意图由后端求值；
  前端候选枚举只显示/输入。
- **审计**：每个写命令记录 actor/opId/groupId/config/token、
  queryHash/resolutionDigest（如有）、solver envelope（solverId/version/
  tolerances/seed）、receipt/diagnostics；错误码 locale-neutral；不输出私有
  路径/密钥/native 证据。
- **Agent/MCP**：复用同一 FeatureOp/事务/审计；破坏性操作 HITL（预览→确认→
  提交）；禁止第二套建模 API；批量逐项报告，禁止整批假成功。
- **EDE**：仅可选 storage/notification adapter；不作为第二执行/undo/
  dirtiness 权威；不得以 EDE 回调替代标准事务/事件。

### 4.7 失败原子性与回滚

| 失败 | 持久写 | 输出/消费 | 回退 |
|---|---|---|---|
| 草图 schema/IR 非法 | 0 | 无 | 返回结构化错误；保留 last-healthy 仅显示 |
| solver failed/over | 0（不写设计） | 无 SketchOutput | 诊断可存；用户调整后重解 |
| worker crash | 0 | op fault；last-healthy 不可消费 | worker 重启/退避；MS 存活 |
| drag frame 失败/超时 | 0 | 保留上一帧显示；不提交 | 取消会话；无 undo 条目 |
| drag commit stale base/lease | 0 | 拒绝 | 重新开始拖动或刷新 |
| query stale/ambiguous/unsupported | 0 | 阻断下游 | last-healthy 仅显示；重选/重解析 |
| GS stale-base 响应 | 0 | 拒绝整个 manifest | 重新求值；不覆盖新会话 |
| GS/kernel crash | 0 | op fault；无 valid 输出 | 只杀 worker；last-healthy |
| artifact budget 超限 | 0（物化拒绝） | 报告 measured bytes | 减小变化/清理；不得伪装成功 |
| migration 无法唯一映射 | 0（不改旧文档） | legacy-unresolved + 重选 | 保留旧只读；报告可回放 |
| undo/commit（X-05） | — | 非 invertible 例外 | 可逆 op 或 HITL+审计；不得宣称完整 undo |

- preview/commit 共用 validate→plan；preview 零写；commit 失败零部分修改。
- 一个用户动作一个 group；内部 init/rebuild/migration 不上用户 undo 栈。
- 迁移/重建不得上用户 undo 栈；push/autosave 边界保持显式（跨 push 不承诺
  session undo）。

### 4.8 性能与规模（预算待 Owner）

- 拖动帧内 p95、单次增量迭代/deadline、1k 草图实体/5k 约束、region 提取
  p50/p95、query 解析/编译/digest p95、大选择集去重成本：**均无 Owner 定量
  结论** [OPEN-12]；未定前只能记录、不能宣称达标。
- 求解/region/查询若引入帧内后端调用，必须量化 IPC 次数/时延；不得阻塞事件
  循环或用同步 native 大调用。
- cache 命中/失效可解释；不得每帧全表覆写或重排约束。
- 渲染仍走 iTwin + 现有 decorations；不新增自定义 shader/渲染管线。

---

## 5. 测试矩阵（AIRR/AT/WP 映射）

### 5.1 证据规则

- 四级证据：单元 / StandaloneDb / 真栈 e2e / 视觉性能（P1-06）。
- 触碰 iModel/RPC/schema/工具事务的改动必须有**真栈**证据；jsdom-only 不宣称
  完成。
- `scripts/map-harness` 的 7 个 runner 是**合成参考模型**，不是产品证据；
  fixture 不得篡改；未执行 case 不写 PASS/full。
- 本设计不新增 known-red；既有基线以 `docs/README.md` 专题证据为准，本文未运行。
- `needs-review`/`live-required` 项（NR-008/009/010 等）裁决前不得冻结字段或记
  full。

### 5.2 单元 / 契约

| 组 | 用例（设计） | 关键断言 | AIRR 映射 | AT/WP |
|---|---|---|---|---|
| 13 entity schema | 逐类正/负例（point/line/circle/arc/ellipse/ellipticalArc/bezier/fitSpline/regularPolygon/rectangle/text/image/polyline） | 参数域/有限性/闭合/资格/ID/往返；失败不发布 ID | SK-A1/A2 | AT-15；WP-02A |
| vertex identity | `void` 构造角点/控制点/插值点；删除/复用/copy/mirror/import | 稳定 ID、不复用、映射显式 | SK-A2/A11 | AT-01/15；WP-02/02A |
| construction/annotation | 构造排除、text 资格、image 默认拒绝、投影逐条判定 | class 与 profile 资格分离；无 `class:"reference"` | SK-A3 | AT-15；WP-02A/03 |
| constraint catalog | 16 手工 + 10 尺寸子族 + G1/G2/G3 逐行 | kind/role/cardinality/continuity/driving 往返 | SK-A4 | AT-15；WP-02A |
| binding persistence | 创建时 role/side；编辑/拖动/序列化/冷开/undo/delete | 0 silent retarget；tombstone => stale | SK-A7 | AT-01/15；WP-02A |
| solver IR | IR 无 SLVS handle/workplane；nominal + tolerances/seed | strict JSON；同 seed 复现 | SK-A5/A12 | AT-15；WP-02B |
| solve envelope | solved/under/over/failed；residual/iterations/solverId/version/tolerances/seed/solvedHash/validity | `ok` 仅 solved；conflictRank 确定性；fail 不产出 | SK-A5/A9 | AT-15；WP-02B/02D |
| accept-as-driven | 显式命令改 driving；冲突 ID 保留 | 求解器不自动翻转；一次 undo | SK-A9 | AT-15；WP-02D |
| drag unit | screen→local、warm start、seq/stale、cancel/commit 边界 | 帧内零写；旧帧丢弃；commit 一次 group | SK-A8 | AT-12；WP-02C |
| inference | 规则表正/负；round-trip；抑制键 | origin/group/sourceOp 持久；不重猜 | SK-A10 | AT-15；WP-02E |
| migration | 5→13、19→catalog、refs、nearest-point replay、region/external refs | 唯一映射；否则 legacy-unresolved；不周期重跑 | SK-A11 | AT-01/02/11/15；WP-02/03/05 |
| determinism/GPL | 同 design/config/solver/seed；SLVS 物不越界 | 可复现；无 backend 类型泄漏 | SK-A12 | AT-15/24；WP-02B/18 |
| QuerySpec AST | 全 kind strict round-trip；unknown key/kind/version | 拒绝函数/handle/裸 id/屏幕坐标 | Q-A1 | AT-17；WP-06C |
| queryHash | 规范化；literal/ordered 保序 | 稳定 digest；不改变用户顺序 | Q-A1 | AT-17；WP-06C |
| SelectionSpec | filters/min/max/mode/ordered/propagation | filter AND；不匹配不入集 | Q-A2 | AT-16/17；WP-06C/06D |
| ordered/boundary/pattern | Loft/Boundary U/V/pattern seed/Reorder | 每项恰一；保序；consumer sort 拒绝 | Q-A3 | AT-17；WP-06C |
| query variable | union/subtract/intersect；rename/move/cycle/dup/forward | 不展开静态集合；可见性/闭包 | Q-A5 | AT-17；WP-06B/06C |
| resolution four-state | 0/1/>1/min=0/tooFew/tooMany/stale/ambiguous/unsupported | `resolved+cardinality.ok` 才可消费；不取 first | Q-A6 | AT-17；WP-06C |
| anchor bindings | queryHash/nodeId/refs/diagnostics；缺失/重复/hash 不匹配 | digest 覆盖；fail-closed | Q-A7 | AT-24；WP-18 |
| two-layer | 文档锚点 vs op-local；op2 查询 op1（GS 存在后） | MS 不解析计划内新实体；GS 无回调 | Q-A8 | AT-24；WP-04A/18（AG3） |
| compiled/stale | queryHash/sourceToken/config/resolverVersion/digest | 任一不符丢弃重算；不 stale fallback | Q-A9 | AT-17/24；WP-18 |
| security/authority | QuerySpec 无 ECInstanceId/kernel handle/面积/数组下标；前端不传播 | 结构化拒绝；ACL/scope 一致 | Q-A10 | AT-14/17；WP-06C/10 |
| query migration | FaceRef/EdgeRef/boolean/order/external refs | 唯一映射；不伪造顺序；不反推传播 | Q-A11 | AT-17；WP-06C/14 |

### 5.3 StandaloneDb / 私有 MS（类别级）

| 组 | 用例 | 关键断言 | 证据边界 |
|---|---|---|---|
| old sketch fixtures | 5 实体/19 约束/arc side/spline/external refs/old solved coords | dual-read、迁移、legacy-unresolved、无 silent retarget | 私有仓证据，不写路径 |
| solved-cache | 同 key 命中；design/config/solver/tolerance/seed 变化失效 | 无 stale；cache 可丢弃；valid only | 私有仓 |
| cold open/undo | 草图编辑/拖动/推断/accept 后冷开/undo | revision/ID/binding 保持；无重猜/重绑 | 私有仓 |
| region refs | RegionId exact resolve；split/merge/delete/copy | 0/1/>1 fail-closed；无 area/index fallback | 私有仓 |
| external refs | source revision/config/state/entityToSource | 未解析阻断；无旧坐标 fallback | 私有仓 |
| query anchor resolver | pinned token/config；literal/variable/upstreamFeature/ownerBody | bindings/digest；stale/ambiguous/unsupported 零写 | 私有仓 |
| stale base | 求解/解析期间 session 推进（op/undo/push/config/lease） | 写回拒绝、零写 | 私有仓 |
| worker crash | Slvs/kernel fault | 只杀 worker；op fault；last-healthy 不可消费 | 私有仓；不写 native 证据 |
| migration report | 未解析项/重选动作/预览 | 可回放；不批量改写 | 私有仓 |

### 5.4 真栈 e2e

| 用例 | 现有/新增 | 关键断言 | AIRR | AT/WP |
|---|---|---|---|---|
| 13 实体创建/编辑 | 新增（现有 `sketch-*.spec.ts` 子集可回归） | 实体/顶点/约束往返；region；undo | SK-A1/A2 | AT-15；WP-02A/02B |
| 草图拖动 | 改写 `sketch-entity-drag.spec.ts` 语义 | 帧内零写；松开一次 undo；冷开；p95 记录 | SK-A8 | AT-12；WP-02C |
| accept-as-driven | 新增 | 显式接受；冲突定位；重解 | SK-A9 | AT-15；WP-02D |
| 推断 | 新增 | origin/group/sourceOp 持久；抑制键；不重猜 | SK-A10 | AT-15；WP-02E |
| 旧草图迁移 | 新增 | 旧文档可读；未解析重选；无 silent retarget | SK-A11 | AT-01/02/11/15；WP-02/05 |
| 外部投影/Use | 现有 `sketch-projection*.spec.ts`/`sketch-use*.spec.ts` 回归 + 新 QuerySpec 入口 | 未解析 fail；候选仅辅助；entityToSource 唯一 | SK-A7; Q-A10 | AT-15/17；WP-02A/06C |
| region/profile | 现有 `sketch-region-fill.spec.ts`/`sketch-extrude.spec.ts` + 新负例 | 构造排除/开闭/自交/嵌套/degenerate/text/image | SK-A3 | AT-15；WP-03 |
| 有序 Loft/Boundary | 现有 `loft-scenario` 等 + 新 QuerySpec | Reorder 保 ref；U/V 不串；冷开/undo | Q-A3 | AT-17；WP-06C |
| Create Selection 传播 | 新增 | 后端算子；错误 domain/开边界/分叉 fail | Q-A4 | AT-17；WP-04A/06C |
| Query Variable | 新增 | rename 同事务；move 可见性；下游联动 | Q-A5 | AT-17；WP-06B/06C |
| 选择模式 | 现有 `sketch-entity-select`/`sketch-box-select` + 新 | toggle/range/box-inside/box-crossing/反选；顺序 | Q-A2/A3 | AT-17；WP-06C/06D |
| op2 查询 op1 | GS 存在后新增 | 无回调；正确指向；digest | Q-A8 | AT-24；WP-04A/18 |
| stale-base 写回 | 新增 | zero write；新会话不被覆盖 | Q-A9 | AT-24；WP-18 |
| 冷开/undo/重开 | 现有 `sketch-*.spec.ts` 回归 | 0 silent retarget；binding/region/ordered 保持 | SK-A7/Q-A3 | AT-01/07/17；WP-05/10 |

### 5.5 负路径/故障注入

| 负例 | 期望 | AIRR |
|---|---|---|
| 求解时 nearest-point 重绑 | `stale-binding`/`preventedRebind` fail-closed | SK-A7 |
| 删除最高 ID 后新建复用 | 新 ID；旧绑定 stale；不改指 | SK-A2/A7 |
| 未知 constraint kind / 高版本 | fail-closed + 稳定 code | SK-A4/A11 |
| 未知 Query kind/key/version | fail-closed | Q-A1 |
| 缺 nodeId/binding/重复 binding/hash 不匹配 | fail-closed | Q-A7 |
| stale/ambiguous/unsupported/tooFew/tooMany | 零写、不取 first | Q-A6 |
| mixed revision/domain | fail-closed | Q-A6/A8 |
| 前端自行传播/静态展开 QV | `frontendPropagation`/stale 拒绝 | Q-A4/A5/A10 |
| area/index/centroid/nearest/bbox fallback | 不得出现 | SK-A3/Q-A6 |
| 开 profile/自交/嵌套歧义/degenerate/text glyph invalid/image | fail-closed（不 auto-close/不面积猜孔） | SK-A3 |
| G3 控制点不足 | 不降级 G2/G1 | SK-A4 |
| worker/GS crash | 只杀 worker；op fault；last-healthy 不可消费 | SK-A12/Q-A8 |
| stale token/command/config/digest/lease | 写回拒绝、零写 | Q-A9 |
| 查询/求解预算超限 | 结构化拒绝；不得假成功 | SK-A8/Q-A9 |
| 旧文档无法唯一映射 | legacy-unresolved + 重选；不批量改写 | SK-A11/Q-A11 |

### 5.6 Fixtures

- `scripts/map-harness/corpus/sketch/domain.json` 77 skeleton cases：13 实体/
  约束/DOF/绑定/continuity/迁移负例；参考 `lib/sketch-domain.mjs`。
- `scripts/map-harness/corpus/query/algebra.json` 32 cases：AST/传播/有序/
  QV/四态/迁移；参考 `lib/query-engine.mjs`。
- `scripts/map-harness/corpus/gs/service.json` 11 cases：op2/回调/stale/
  crash/snapshot/预算；参考 `lib/gs-protocol.mjs`。
- 旧草图 fixture：5 实体/19 约束、arc/切点/偏移 side、spline、external refs、
  region index、旧 solved 坐标、负例。
- 身份/拓扑 fixture：W4 corpus、circle/chord、symmetric spline、split/merge、
  ID reuse、cross-sketch、cold-open/undo。
- 选择 fixture：toggle/range/box、ordered Loft/Boundary/pattern、Query Variable
   rename/move/cycle。
- 以上 fixture 的当前状态是 skeleton/参考，不是产品证据；实现后必须补
  StandaloneDb/真栈执行结果。

### 5.7 AIRR / AT / WP 追踪

- Sketch AIRR：A1–A12 → 本表 §5.2–5.5；WP-02/02A/02B/02C/02D/02E/03/05；
  AT-15/16/12/01/02/11。
- Query AIRR：A1–A11 → §5.2–5.5；WP-06C/04A/07/18；AT-17/24/14/01/02。
- 契约/版本：WP-06/06A/06B/06E/06F；AT-03/16/19。
- GS/进程：WP-04A/07/18；AT-24/12。
- Undo/命令：WP-09/10；AT-06/07；X-05/X-07/X-08 例外。
- 所有 AT 当前 **not-run**；本文不改变证据状态。

---

## 6. 未决项与阻塞（实现前必须收敛）

### 6.1 必答项（任务指定）

| ID | 未决项 | 影响 | 选项/建议 | 阻塞范围 |
|---|---|---|---|---|
| [OPEN-01] | **image profile eligibility** | image 是否可拉伸/入 region；影响 entity schema/profileEligible/vertex roles（NR-010） | A. 永久禁止（参考 harness 默认）；B. 仅显式 spec grant；C. 按 kind 允许。**建议 A/B，需 Owner/规格裁决；默认 fail-closed** | WP-02A/03；SK-A3 |
| [OPEN-02] | **conflict 是否独立 solve status** | ADR 四状态无 conflict；诊断/API/UI 状态机分裂风险 | A. 仅诊断（status=overConstrained；推荐，匹配 ADR）；B. 新增 `"conflict"` status（需修订 ADR-MAP-05 与所有消费者） | WP-02B/02D；SK-A5/A9 |
| [OPEN-03] | **under-constrained SketchOutput 可消费性** | 下游特征/region/查询是否允许 under 输出 | A. 禁止特征消费，仅显示/测量；B. 允许并警告；C. 仅显式确认后允许。**建议 A 作为默认，B 由产品决定；契约必须带 `outputEligible`** | WP-02B/03；SK-A5/A6 |
| [OPEN-04] | **Tolerance 按 dimension subfamily 适用性** | 哪些尺寸可带建模 Tolerance；不适用必须拒收 | 以 ADR“单线距离/弧长不可”为下限，逐子族表格由 Owner/规格确认；实现不得静默接受 | WP-02B/06E；SK-A4/A12 |
| [OPEN-05] | **reference 术语与 SketchBindingRef↔PersistentRef** | class/来源/曲线绑定表示可能双轨 | A. class=normal/construction/annotation + externalRefs provenance + 单一转换规则（推荐）；B. 引入 class:"reference"（与 ADR 冲突，不推荐）；C. 扩展 PersistentRef sketchCurve | WP-02A/06C；SK-A3；Q-A1/A10 |
| [OPEN-06] | **TopologyRef 迁移** | 当前 `LubanTopologyId{nodeId,entityId}`/resolveFaceRef 无 scope/body/kind/validity；新 QuerySpec 新写不得建立在裸 id 上 | 先完成 ADR-MAP-03 TopologyRef/RefScope 迁移（WP-04）；在此之前 QuerySpec 仅 literal/anchors 只读或 fail-closed；不得冻结新写字段 | WP-04/06C；Q-A1/A6/A10 |
| [OPEN-07] | **libslvs GPL-3.0-only** | 仅纯云 SaaS 专用 worker；on-prem/客户端交付前必须替换/合规结论；SBOM | 保持 blocked（X-08）；不打包客户侧；专用 worker 隔离；绳墨替换/独立 Legal 前不宣称可用 | WP-02B/18；SK-A12 |

### 6.2 附加未决/阻塞

| ID | 项 | 说明 | 影响 |
|---|---|---|---|
| [OPEN-08] | **GS/op-local runtime 时点** | AG1 只做 QuerySpec 契约 + 文档锚点 resolver；op-local runtime 属 AG3/WP-04A；不得把 op2→op1 写成已实现 | Q-A8；AT-24 |
| [OPEN-09] | **旧 `length` 约束、conic §3.6.4、NR-008/009/010** | `length` 无显式子族；conic 不在 13；ConstraintType/binding/skImage 未裁决 | 迁移/13 实体/约束 schema 冻结 |
| [OPEN-10] | **FeatureOp 信封/undo** | 无 opId/baseRevision/idempotency；草图整体覆写非 invertible（X-05）；拖动/推断 commit 不能宣称完整 undo | WP-09/10；SK-A8/A9；AG4 前置 |
| [OPEN-11] | **Query Variable history 行** | 当前变量是独立表（MAP SD-5）；需 WP-06B/ADR-MAP-04 | Q-A5；WP-06B/06C |
| [OPEN-12] | **交互/规模预算** | 拖动 p95、solve deadline、推断抑制规则、1k/5k 基准无 Owner 定量结论 | SK-A8/A12；AT-12；WP-11/18 |
| [OPEN-13] | **text 字体/glyph 提供方、image 资产管线** | glyph contour 需要确定性字体引擎；image 需资产引用/分辨率/资格 | text/image profile；WP-02A/03 |
| [OPEN-14] | **Region signature 碰撞** | 对称/多交叉 spline 仍可能碰撞；命名服务必须确定性归属或 fail-closed | WP-03；AT-02 |
| [OPEN-15] | **规格副本可用性** | SK/Part Studio 规格不在公开仓；字段级核对缺失 | schema 冻结前必须 Owner 副本逐项核对 |
| [OPEN-16] | **solved-cache 生产默认/containment/N8** | worker 路径存在但生产默认未关闭；legacy 并存；无通用 in-flight cancel | 不得宣称异步/取消已全覆盖 |
| [OPEN-17] | **参考 harness 的证据边界** | 合成模型无 iModel/BIS/kernel/solver；PASS 不是产品/对拍/Gate 证据 | 不得把 runner 结果写成 full |

### 6.3 不宣称

- 不宣称 13 实体/约束全表/拖动/诊断/推断/Region/QueryEngine/GS 已实现；
- 不宣称 `sketchRevision`/`RegionRef`/`TopologyRef`/QuerySpec 新写已可落地；
- 不宣称 libslvs 合规、绳墨可用、on-prem 可交付；
- 不宣称 Onshape parity、122 接口覆盖、AG1/Stage 1/G0/G1/G2 关闭；
- 不宣称本文签字产生 Owner/ARB/Legal 意见；AIRR-SKETCH/QUERY 已由 Owner
  approved 2026-12-06（owner-acting，非独立 ARB/Security/Legal），本设计文件
  本身不是批准。

---

## 7. 实现落点与文件归属（设计建议，不创建产品文件）

| 层 | 建议位置（公开仓） | 内容 |
|---|---|---|
| shared 草图契约 | `luban-cad/packages/shared/src/sketch/`（新目录，AIRR 已批准；实施前需 schema/ADR 评审） | `SketchDefinition`/entity/vertex/constraint/binding/externalRef/RegionRef DTO、strict schema、迁移映射、IR 纯类型、hash/canonicalize 帮助 |
| shared 查询契约 | `luban-cad/packages/shared/src/query/`（新目录，AIRR 已批准；实施前需 Q-1 勘误/Q-2 规则与契约评审） | QuerySpec/SelectionSpec/SelectionInput/CompiledQuery/QueryResolution/QueryVariableRow/ResolvedAnchorBinding、strict schema、queryHash、错误码 |
| shared RPC | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | additive 方法/类型（insertSketch/updateSketch/acceptSketchDimensionAsDriven/drag session/query resolve）；bump `interfaceVersion` + `contract-freeze.json` |
| web 草图工具 | `luban-cad/apps/web/src/modules/part-studio/tools/sketch/`、`internal/` | 工具/拾取/推断 capture/拖动会话客户端；复用标准基类；不新增第二工具族 |
| web 选择/对话框 | `.../tools/modeling/`、`dialogs/FeatureDialog.tsx`、`internal/selection-authority.ts` | SelectionInput/ordered/boundary/pattern seed；Capture→QuerySpec；Reorder |
| viewer | `luban-cad/packages/viewer/src/viewport/decorations/` | 只做显示投影；消费 revision/RegionRef；不参与拾取/持久化 |
| editor | `luban-cad/packages/editor/` | 仅复用 `core-geometry`/标准工具基类；不注册 vendored SketchTools |
| 私有 MS（类别级） | 私有仓（不写路径） | strict schema/paramsVersion、文档锚点 resolver、solver worker client、solved-cache、迁移/dual-read、写回重查、preflight |
| GS（AG3） | 未来进程 | GeometryContext/OpPlan/QueryEngine/op provenance/artifact manifest；纯函数无回调 |
| 测试 | `luban-cad/**/test/`、`apps/web/e2e/`、`scripts/map-harness/` | 单元/StandaloneDb/真栈；harness 只作参考 |

- **不新增**第二套 FeatureOp/DTO/选择状态机/撤销状态机/渲染管线。
- 构建顺序：shared → editor → viewer → web；删除/改名 editor 导出后必须重建
  viewer `dist`。
- 本文不修改 `docs/README.md` 索引（任务限定仅新增本文档）；实现 PR 必须按
  P1-09 同 PR 更新索引/能力账本/接口冻结/例外登记。

---

## Appendix A — 诊断错误码登记（设计建议）

> 所有 code locale-neutral；前端 zh/en 映射；不得泄漏私有路径/密钥/native 证据。

### A.1 草图域

`sketch/unknown-kind`、`sketch/invalid-geometry`、`sketch/non-finite-coordinate`、
`sketch/invalid-radius`、`sketch/invalid-arc-parameter`、
`sketch/invalid-ellipse-radii`、`sketch/invalid-elliptical-arc-domain`、
`sketch/insufficient-bezier-control-points`、`sketch/closed-bezier-unsupported`、
`sketch/insufficient-spline-points`、`sketch/invalid-polygon-sides`、
`sketch/degenerate-rectangle`、`sketch/invalid-text-content`、
`sketch/invalid-text-font`、`sketch/invalid-text-placement`、
`sketch/unresolved-image-reference`、`sketch/non-invertible-image-placement`、
`sketch/insufficient-polyline-points`、`sketch/unknown-constraint-kind`、
`sketch/constraint-cardinality`、`sketch/missing-role-binding`、
`sketch/backend-specific-handle`、`sketch/invalid-binding`、
`sketch/missing-binding`、`sketch/ambiguous-binding`、
`sketch/stale-binding`、`sketch/prevented-rebind`、`sketch/tombstoned-id`、
`sketch/legacy-unresolved`、`sketch/invalid-dimension-expression`、
`sketch/invalid-dimension-unit`、`sketch/dimension-dimension-mismatch`、
`sketch/ambiguous-angle-branch`、`sketch/tolerance-not-applicable`、
`sketch/continuity-kind-mismatch`、`sketch/insufficient-flow-control-points`、
`sketch/unsupported-external-source`、`sketch/external-reference-unresolved`、
`sketch/external-reference-ambiguous`、`sketch/projection-stale`、
`sketch/profile-open`、`sketch/profile-near-miss`、`sketch/profile-self-intersect`、
`sketch/profile-ambiguous-nesting`、`sketch/profile-degenerate`、
`sketch/profile-branching`、`sketch/profile-image-not-eligible`、
`sketch/text-glyph-missing`、`sketch/text-glyph-invalid`、
`sketch/region-ambiguous`、`sketch/region-missing`、`sketch/region-signature-mismatch`、
`sketch/solve-envelope-invalid`、`sketch/solved-hash-mismatch`、
`sketch/solve-not-converged`、`sketch/iteration-budget-exceeded`、
`sketch/deadline-exceeded`、`sketch/over-constrained`、`sketch/conflicting-constraints`、
`sketch/redundant-constraint`、`sketch/duplicate-constraint`、
`sketch/solve-not-consumable`、`sketch/stale-design-hash`、`sketch/stale-revision`、
`sketch/worker-fault`、`sketch/drag-session-not-found`、`sketch/drag-frame-stale`、
`sketch/drag-commit-stale`、`sketch/inference-unsupported`、
`sketch/high-version`、`sketch/invalid-envelope`。

### A.2 Query/Selection

`query/unknown-kind`、`query/unknown-key`、`query/high-version`、
`query/invalid-query`、`query/unpinned-ref`、`query/invalid-ref`、
`query/missing-ref`、`query/ref-revision-mismatch`、`query/duplicate-persistent-id`、
`query/missing-operation`、`query/duplicate-operation`、
`query/invalid-operation-revision`、`query/invalid-split-side`、
`query/ambiguous-split-tool`、`query/missing-split-tool`、`query/no-owner-body`、
`query/missing-owner-body`、`query/ambiguous-owner-body`、
`query/invalid-adjacency`、`query/invalid-continuity`、`query/wrong-domain`、
`query/invalid-convexity`、`query/invalid-propagation`、
`query/frontend-propagation`、`query/invalid-loop`、`query/open-loop`、
`query/branching-loop`、`query/invalid-equal`、`query/missing-measure`、
`query/nonlinear-parallel`、`query/empty-pattern-seed`、`query/missing-pattern`、
`query/ambiguous-pattern`、`query/invalid-pattern-names`、
`query/missing-pattern-instance`、`query/missing-feature`、`query/duplicate-feature`、
`query/invalid-feature-output`、`query/missing-feature-port`、
`query/invalid-provenance`、`query/missing-feature-output-ref`、
`query/missing-query-variable`、`query/duplicate-query-variable`、
`query/future-query-variable`、`query/query-variable-cycle`、
`query/missing-merge-map`、`query/missing-merge-capability`、
`query/missing-merge-target`、`query/ambiguous-merge-target`、
`query/invalid-set-operation`、`query/mixed-domain`、`query/mixed-revision`、
`query/missing-anchor-binding`、`query/duplicate-anchor-binding`、
`query/anchor-query-hash-mismatch`、`query/invalid-anchor`、
`query/resolver-version`、`query/stale-compiled-query`、`query/stale-query-variable`、
`query/ordered-sort`、`query/role-loss`、`query/invalid-ordered-selection`、
`query/invalid-reorder`、`query/ordered-item-failed`、`query/too-few`、
`query/too-many`、`query/invalid-range`、`query/ambiguous`、`query/stale`、
`query/unsupported`、`query/head-fallback-forbidden`。

### A.3 GS/写回

`gs/stale-token`、`gs/stale-command`、`gs/stale-config`、
`gs/stale-query-digest`、`gs/lease-mismatch`、`gs/callback-forbidden`、
`gs/unsupported-query`、`gs/anchor-binding`、`gs/worker-fault`、
`gs/budget-exceeded`、`gs/invalid-budget`、`gs/invalid-artifact`、
`gs/undeclared-output`、`gs/mixed-revision`、`gs/snapshot-missing`、
`gs/snapshot-missing-on-retry`、`gs/invalid-current-token`。

---

## Appendix B — 建议的公开契约签名（草案，非产品代码）

> 仅供 AIRR/契约评审；最终命名/版本以 shared 评审为准。任何 RPC/DTO 变更必须
> bump `interfaceVersion` + 双端同发布 + `contract-freeze.json`。

```ts
// 草图读取（additive；旧 getSketch 保持）
getSketchV2(iModelKey: string, sketchId: string, partStudioId?: string):
  Promise<SketchDtoV2 | undefined>;

// 草图求解（诊断/预览；零持久写；非阻塞）
solveSketchPreview(iModelKey: string, sketchId: string, options?: {
  mode?: "solve" | "diagnose";
  deadlineMs?: number;
}): Promise<SketchSolveResponse>;

// 拖动会话
startSketchDrag(input: SketchDragStartRequest): Promise<{ sessionId: string }>;
solveSketchDragFrame(input: SketchDragFrameRequest): Promise<SketchDragFrameResult>;
cancelSketchDrag(sessionId: string): Promise<void>;
commitSketchDrag(input: SketchDragCommitRequest): Promise<FeatureOpResult>;

// accept-as-driven（FeatureOp or method）
applySketchDimensionDriven(
  iModelKey: string, sketchId: string, constraintId: string,
  sessionId: string, partStudioId?: string): Promise<FeatureOpResult>;

// Query 解析（文档锚点；GS op-local 不在 AG1）
resolveQuerySpec(iModelKey: string, input: {
  scope: RefScope;
  spec: QuerySpec;
  sourceToken: SnapshotToken;
  config: ConfigContext;
  historyPosition: number;
}): Promise<QueryEvaluation>;
```

**FeatureOp additions（草案）**：

```ts
| { kind: "acceptSketchDimensionAsDriven";
    sketchId: string; constraintId: string;
    expectedSketchRevision: string; }
| { kind: "commitSketchDrag";
    sketchId: string; sessionId: string;
    expectedSolveHash: string; expectedSketchRevision: string;
    designDelta: SketchDesignDelta; }
```

- 新 op 必须满足 P0-05（FeatureOp 唯一写管道）、P0-10（可撤销或 HITL）、
  X-05（草图整体覆写不可逆）的退出计划。
- `designDelta` 只允许 §2.5.2 的最小设计变化；后端重解并拒绝 stale。
- 若 Owner 决定不新增 op，则必须复用 `updateSketch` 并证明可逆/审计；不得
  把客户端 solved 坐标直接写入 params。

---

## Appendix C — 参考语义来源（只读）

- 草图/约束/求解器/region 参考：`scripts/map-harness/lib/sketch-domain.mjs`，
  runner `run-sketch.mjs`，fixture `corpus/sketch/domain.json`（77 skeleton；
  合成模型，不是产品证据）。
- Query 参考：`scripts/map-harness/lib/query-engine.mjs`，runner
  `run-query.mjs`，fixture `corpus/query/algebra.json`（32 cases）。
- GS 参考：`scripts/map-harness/lib/gs-protocol.mjs`，runner `run-gs.mjs`，
  fixture `corpus/gs/service.json`（11 cases）。
- 当前产品契约：`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`；
  当前草图工具/拖拽/推断/选择/区域消费：
  `luban-cad/apps/web/src/modules/part-studio/`；
  viewer 装饰件：`luban-cad/packages/viewer/src/viewport/decorations/`。
- iTwin 复用：`itwinjs-core/core/backend/src/Relationship.ts`
  （`ElementDrivesElement` 仅作为可选 storage/notification adapter）、
  `IModelDb.createQueryReader`/`ConcurrentQuery`（ECSql 作为底层读，不是
  QuerySpec 契约）、`core-geometry`（曲线/变换/精确相交优先）。
- 规范/治理：`docs/architecture/{ADR-MAP-01,02,03,04,05,06}`、
  `INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、`EXCEPTIONS.md`、
  `docs/DEVELOPMENT-RULES.md`、`AG1-EXECUTION-PLAN-2026-12-06.md`、
  `AG1-HARNESS-FINDINGS-2026-12-06.md`、`MAP-FULL-WBS-2026-12-06.md`、
  `ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md`、
  `docs/parity/part-studio-interface-needs-review.json`。

---

## 结束语（状态诚实）

本设计包的目标是让 Phase B 的草图域与 Query/Selection 可以按同一套身份/契约/
执行/证据规则实现，而不是把当前 5 实体 retrofit 或裸选择数组继续扩张。

它仍然是**设计**：

- 两份 AIRR 已由 Owner approved 2026-12-06（OD-04/OD-05；owner-acting，非独立
  ARB/Security/Legal）；本设计包本身仍不是实现授权；
- 13 实体/约束全表/拖动/诊断/推断/Region/QueryEngine/GS 均未实现；
- 所有 AT 仍 `not-run`；参考 harness 不是产品证据；
- libslvs GPL、TopologyRef 迁移、Q-1/Q-2、image 资格、conflict/under 输出策略、
  Tolerance 适用性、reference 术语等未决，转实施待解项；
- Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。

任何实现开工前必须：§6 阻塞项收敛、实现级 ADR/schema/契约评审、接口冻结/迁移/
回滚计划齐备、真栈 e2e 与 StandaloneDb 证据计划通过，并遵守 P0-04/P0-05/P0-06/
P0-07/P0-09/P0-10 与 `docs/DEVELOPMENT-RULES.md`；Phase B 按
`AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` 逐域执行。

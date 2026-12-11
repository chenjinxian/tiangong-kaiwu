# ADR（Draft）— P1-A Conic 新 kind + Slot relation schema

- 标题：P1-A Conic entity kind 与 Slot relation（几何、ID、profile/Region、宽度
  尺寸、与 v1 slotWidth/现有 Slot 工具的关系）
- 日期：2026-12-08
- 状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08；
  C13 实现默认 off；Slot 仍 blocked；不是实现授权/证据。** 决定记录：
  `ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`。
- 关联：`AIRR-P1A-S4-ENTITIES-2026-12-08.md`（SK-C13/SK-C21）、
  `AIRR-P1A-S4-EDIT-2026-12-08.md`（关系模型）、
  `ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`（relation schema）、
  `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R1：Conic 新 kind + Slot relation）
- 影响仓：shared（kind/schema/validators）、私有 modeling-server（求解/profile/
  relation regeneration）、web（Conic/Slot UI）、viewer（显示）；
  `editor`/`itwinjs-core`/`imodel-native` 预期不改

> Owner 2026-12-08 已定：**Conic 新 kind；Slot 参数化 relation**（非 primitive）。
> 本 ADR 只落 schema/实现就绪性；W0-A SK-C13/SK-C21 live 仍必须采集，未 accepted
> 不得标 `F`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## Batch 1 决策回填（2026-12-08）

> 本节只回填 Owner 会话已记录的方向（`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`），
> **不是 ADR 批准、不是实现授权**；本 ADR 仍是 Draft / Pending。

### 已记录方向

| 决策 | 已记录内容 | 对本 ADR 的含义 |
|---|---|---|
| D-R1 | **Conic 新 entity kind；Slot 参数化 relation**（非 primitive、非独立几何副本） | 本 ADR 的 C-01/S-01 方向成立；仍需本 ADR 批准后才可编码 |
| D-R3 | relation-owned + 稳定实例 ID + skip | Slot relation 复用 `ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md` 的 relation 基座；生成实体身份/下游引用稳定 |
| D-R12 | G1 现在；G2/G3 按 S3 能力门 | Conic 的 Curvature/Flow 约束映射不得先于 S3 能力/一致性证据；未通过保持 gated |
| D-R13 | legacy snapshot 保留 + 上限 + 压缩/GC | v1 `slotWidth`/旧槽几何只读；迁移不自动转 relation；GC 上限归 S4-MIGRATION |

### 仍未决（本 ADR 不替 Owner/ARB 决定）

1. `SK-C13` Onshape live 当前仅 `reviewed`（非 `accepted`）：rho 默认 0.5、0.3/0.7
   已记录；**rho 非法范围（如 2.9）与失败文案未闭合**。
2. `SK-C21` Onshape live 仍 `not-collected`：宽度尺寸 linear/diameter、cap、
   多链/逐条/闭合环语义未采集。
3. Conic 端点/控制点用坐标还是 vertex IDs、rho 是否可作为尺寸/表达式。
4. Slot width 的 v2 表达：新增 dimension subfamily，还是新的 relation-role
   binding；两者都涉及 `SketchDimensionConstraint`/`SketchBindingRef` 变更。
5. 旧 `slotWidth`/旧槽几何是否需要显式迁移项目；本 ADR 只定义只读兼容。
6. shared contract 版本列车/RPC bump/CCB；`applySketchEdit` 新 op 与新
   `idMap.kind` 的批准（当前 RPC 1.89.0 无 relation）。

---

## 1. 背景

- Conic：Onshape 用起点/终点/控制点 + rho 画椭圆/抛物线/双曲线；rho >0.5
  双曲、=0.5 抛物、<0.5 椭圆。shared 目前无 conic kind。
- Slot：Onshape 围绕选中草图曲线生成槽（线/弧/样条/链/闭合轮廓）；宽度尺寸
  控制槽宽；多链成一个槽，逐条选分别成槽；当前 XJ 已有 `Sketch.Slot` 工具与
  v1 `slotWidth` 约束（concentric/ring），但生成的是独立几何副本，不是关系。
- shared v2 已有 `SketchDefinitionV2`、entities/constraints/dimensions、
  profile/Region、`slotWidth` 仅在 v1 DTO；v2 无 slot relation/width binding。

---

## 2. Conic 决策提议

| ID | 提议 | 理由 |
|---|---|---|
| C-01 | 新增 `SketchEntityKind = "conic"` | first-class geometry/身份/Region |
| C-02 | geometry：`start/end/control: SketchPoint2` + `rho: number` | 与 Onshape 3 选择 + rho 对齐 |
| C-03 | `0 < rho < 1`；start≠end；control finite；退化/共线 fail-closed | 稳定求解/分类 |
| C-04 | 分类：rho <0.5 椭圆、=0.5 抛物、>0.5 双曲（Onshape 文档/live） | 不臆造 |
| C-05 | 数学：rational quadratic Bézier；solver-neutral IR 记 control/rho，profile 采样按确定性容差 | 求解/Region 一致 |
| C-06 | profileEligibleByKind=true（normalCurve/open）；Region 由采样/闭环决定 | 与 line/arc/bezier 一致 |
| C-07 | vertexIds 表达端点/控制点身份；约束/尺寸按 live 可选；rho 字段不擅自做成尺寸 | 不冻结未证语义 |
| C-08 | v1 无 conic；仅新写 v2；旧客户端 fail-closed | 版本列车 |

### 2.1 Conic geometry 草案

```ts
interface ConicEntityGeometry {
  readonly kind: "conic";
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
  readonly control: SketchPoint2;
  /** Rational quadratic weight; Onshape classification thresholds. */
  readonly rho: number; // 0 < rho < 1
}
```

> 是否用 vertex IDs 替代/补充 start/end/control 坐标、rho 是否可尺寸/表达式，
> 以 SK-C13 live/实现 schema 附录为准；本草案不冻结。

### 2.2 Conic 持久化/ID/版本/序列化草案（实现级；非冻结）

> 本节说明“若要实现必须改哪些现有契约”，**不表示已实现**。源码核对基准：
> `luban-cad/packages/shared/src/modeling/sketch-ir.ts`（2026-12-08）。

| 现有契约 | 当前事实 | 新增 conic 的必改点 |
|---|---|---|
| `SKETCH_ENTITY_KINDS` / `SketchEntityKind` | 13 kind，无 `conic` | 增加 `"conic"`；`isSketchEntityKind` 自动接受 |
| `SketchEntityGeometryMap` / `SKETCH_ENTITY_GEOMETRY_KEYS` | 严格白名单；逐 kind 键集 | 增加 `conic` 键集；否则未知键报 `sketch/invalid-envelope`、未知 kind 报 `sketch/unknown-kind` |
| `KIND_INFO_LIST` / `SKETCH_ENTITY_KIND_INFO` | 13 行 | 增加 `{ profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false, annotationClass: false }` |
| `SketchEntityBase.vertexIds` | v2 parser 必填（可空） | conic 必须持久化 3 个顶点 ID（start/end/control），不得由坐标反推 |
| `SketchVertexRole` | 已有 `"start"`/`"end"`/`{ controlPoint: n }` | 复用，不新增 role 字符串：start、end、`{ controlPoint: 0 }` |
| `SketchDefinitionV2.paramsVersion` | 固定 `2`；`planSketchV2Write` 只接受 2 | **不新增 paramsVersion 3**；conic 是 v2 内的 additive kind，旧客户端必须 fail-closed |
| legacy 双读 | `readSketchParams`→`LegacySolvedSnapshot` | v1 无 conic；不得把旧 solved 坐标猜成 conic |

**字段草案（非冻结）**：

```ts
interface ConicEntityGeometryDraft {
  readonly kind: "conic";
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
  readonly control: SketchPoint2;
  /** Rational quadratic weight; classification: <0.5 ellipse, =0.5 parabola, >0.5 hyperbola. */
  readonly rho: number;
}

// 实体草案：geometry 携带名义坐标（与 line/arc 一致）；
// vertices[] 携带 3 个稳定身份与 nominal；vertexIds 顺序 = start,end,control。
interface ConicEntityDraft {
  readonly kind: "conic";
  readonly geometry: ConicEntityGeometryDraft;
  readonly vertexIds: readonly [SketchVertexId, SketchVertexId, SketchVertexId];
}
```

- **ID 规则**：entityId/vertexIds 由 MS NamingService 分配；`StableId` 语义是
  “永不复用”（删除 tombstone、undo 用 `retiredUndo`，见
  `luban-cad/packages/shared/src/modeling/identity.ts` 与 `naming-service.ts`）。
  客户端不得铸造 ID；`applySketchEdit` 的 `draftKey` 不是身份。
- **rho 规则**：`Number.isFinite` 且 `0 < rho < 1`；rho=0.5 是抛物线的唯一
  合法边界值；rho 是否为尺寸/表达式**待 live/ADR 附录**，不得先做成隐式尺寸。
- **序列化**：严格 JSON-like（有限数、无 undefined/accessor/环）；对象键由既有
  canonical 化排序；`vertexIds` 顺序固定为 start,end,control（身份数组顺序是
  设计事实）；`rho` 作为普通数值参数参与 designHash。
- **旧客户端**：v2 parser 的 unknown-key/unknown-kind 严格拒绝，因此旧客户端
  读到 conic 行必须 fail-closed；不得降级为 bezier/polyline 或丢弃。
- **求解 IR**：`SolverNeutralSketchEntity.params` 直接携带
  `SketchEntityGeometry`，conic 的 start/end/control/rho 不需要新增 IR 键；
  但 IR 的 kind 校验/`SKETCH_IR_ENTITY_KEYS` 必须接受 conic，且 worker 不得
  把 conic 当 bezier 处理。

### 2.3 Conic 不变量与失败语义（草案）

| 不变量/场景 | 规则 | 失败语义（现有码优先） |
|---|---|---|
| 端点身份 | `startVertexId !== endVertexId`；Phase 1 不自动闭合 conic | 拒绝创建；零写 |
| 非退化 | start/end/control 互不重合；rho 合法；采样不出 NaN/Inf | `sketch/invalid-value`；草案专用码 `sketch/conic-degenerate`（未批准，不声称存在） |
| 无静默重绑（0 silent retarget） | 约束/尺寸按 `entityId`/`vertexId` 精确解析；禁止最近点/bbox/面积重绑 | `sketch/missing-binding` / `sketch/stale-binding` |
| 分类 | rho 分类只影响显示/诊断，不改变实体身份 | 不适用 |
| profile | `profileEligibleByKind=true`；闭合只按顶点身份，不按显示容差；开放不是 region | `sketch/profile-open` 等既有 profile 码 |
| Region | `RegionId` ID-first；禁止 area/index fallback；签名只做一致性校验 | `sketch/region-missing` / `sketch/region-ambiguous` / `sketch/region-signature-mismatch` |
| 写事务 | 一次创建/编辑 = 一 EditTxn；base pins 不匹配即零写 | `sketch/base-stale` |
| 未接线门 | conic 落地前 `applySketchEdit.createEntity` 对 conic 必须稳定拒收 | `sketch/entity-kind-unsupported` |
| 删除保护 | 被约束/尺寸/RegionRef 引用的 conic 不得静默删除 | `sketch/entity-in-use` |

> 说明：`sketch/conic-degenerate` 是**草案码**，当前 shared 不存在；批准前应优先
> 复用现有 `sketch/invalid-value`/profile 码，新增码必须有契约测试与中英文案。

### 2.4 Conic 测试与证据门（草案）

| 门 | 内容 | 当前状态 |
|---|---|---|
| W0-A `SK-C13` | OS-UI/OS-DEF/OS-BEH/OS-GEO；rho 默认/0.3/0.7/非法值/失败/取消/重编辑 | `reviewed`，pointer `OS-LIVE-SK-C13-01`，**非 accepted**；非法 rho/失败待补 |
| E0 | 严格 parser、unknown-key/unknown-kind、旧 fixture、paramsVersion 2 门 | 无 conic 实现 |
| E1 | 单元/StandaloneDb：几何、rho 边界、顶点身份、约束绑定 | 无 |
| E2 | 真栈 e2e：创建/编辑/求解/输出/冷开 | 无 |
| E3 | Onshape live 行为逐项 1:1 | 未 accepted |
| E4 | 几何 oracle：采样 bbox/闭合/区域面积/DOF | 无 |
| E5 | 失败零写、undo/redo、push、冷重开 | 无 |
| E6 | 1k 实体/5k 约束性能 | 数值待 Owner |

> **没有 `SK-C13 accepted` 不得标 `F`；本 ADR 批准不等于证据通过。**

---

## 3. Slot relation 决策提议

| ID | 提议 | 理由 |
|---|---|---|
| S-01 | 新增 `SketchEditRelationKind = "slot"`（非 entity kind） | Owner D-R1；槽是关系生成 |
| S-02 | relation 持有 centerline（有序实体 ID/链/组件组）+ width/widthMode/cap/closed/ring 语义 | 覆盖现有 Slot 模式 |
| S-03 | 生成两侧偏移/端帽/环弧为 **relation-owned entities**（`origin:"relation"` + ownerRelationId + instanceKey） | 与 relation ADR 一致 |
| S-04 | width 是 relation 参数；dimension 可绑定 relation role `slotWidth`（驱动/显示） | 单一事实，不双存 |
| S-05 | 宽度语义：line/arc 用 linear width；整圆/闭合环按 live 的 diameter/slotWidth 语义 | 现有 live 已知差异 |
| S-06 | 多链→一个槽；逐条/多组件→分别槽；branch/tree 按现有逻辑/live | 1:1 |
| S-07 | 改 width/centerline/模式→regeneration；生成实体 ID 稳定；不产生独立副本 | 参数化 |
| S-08 | 旧 v1 `slotWidth`/现有 Slot 独立几何只读；不自动转 relation | 兼容/回滚 |
| S-09 | v2 Slot 工具写 relation；旧工具在新 v2 文档中禁用/只读（由 flag 控制） | 单一管道 |

### 3.1 Slot schema 草案

```ts
interface SketchSlotRelation extends SketchEditRelationBase {
  readonly kind: "slot";
  /** Ordered centerline chains; each group yields one slot. */
  readonly centerlineGroups: readonly {
    readonly entityIds: readonly SketchEntityId[];
    readonly closed: boolean;
  }[];
  readonly width: number;
  readonly widthMode: "linear" | "diameter";
  readonly cap: "round" | "flat" | "miter" | "none";
  /** Generated boundary entity IDs; relation-owned. */
  readonly generatedEntityIds: readonly SketchEntityId[];
}
```

> `SketchEditRelationBase`/`instances/skip` 来自 relation ADR；slot 不使用
> pattern 的 skip，但保留 relation ID/生成实体 ID/异常状态。schema 非冻结。

### 3.2 与 v1 slotWidth/现有工具的关系

- v1 文档中的 `slotWidth`（concentric/ring）仍走旧 RPC 通道
  （`LubanFeatureRpcInterface.ts` v1.83/v1.84）；对 v2 而言它是只读迁移输入。
  v2 新写不得同时写 `slotWidth` 与 Slot relation（单一事实）。
- 现有 Web `Sketch.Slot` 已覆盖 line/arc/circle/混合链/树/环等切片
  （`SketchSlotTool.ts` 与 live 2026-11-20 注释），但产出仍是独立几何副本 +
  v1 `slotWidth`，不是 v2 relation；v2 下必须改为 relation 写入。全量多模式
  行为仍以 `SK-C21` live 为准，不能把现有切片当 relation 语义证据。
- 旧文档中的槽（v1 constraints/独立几何）保持只读；显式迁移另立（S4-MIGRATION），
  不自动转换。
- Dimension binding：新增 `kind:"relation"`（relationId + role `slotWidth`）
  的 v2 binding；solver-neutral 把 relation width 作为驱动参数。需实现级
  schema 附录/live 证据。

### 3.3 Slot 字段级 schema 与现有契约落点（草案；非冻结）

**现有事实（2026-12-08 源码核对）**：

- v2 `SketchDefinitionV2` 无 `editRelations`，且 `SKETCH_DEFINITION_KEYS`
  是未知键拒绝白名单；Slot relation 必须作为 additive 字段并同步 parser。
- v2 `SketchBindingRef` 只有 entity/vertex/origin/external 四分支
  （`sketch-ir.ts`）；RPC `SketchEditBindingRefV2`
  （`LubanFeatureRpcInterface.ts`）只有 entity/vertex/origin/draftEntity/
  draftVertex，**没有 relation role 或 external target**。Slot width 绑定/
  new op 需要两处同时 additively 扩展。
- v2 `SketchDimensionConstraint` 的 `subfamily` 是封闭枚举
  （`DIMENSION_SUBFAMILIES` 10 项，无 slotWidth）；`SketchConstraint.kind`
  必须属于 `MANUAL_CONSTRAINT_KINDS`（16 项，含 dimension）。Slot width
  若要成为“尺寸”，必须新增 subfamily 或新增约束 kind，不能借用语义不符的
  `minimumDistance`。
- v1 RPC `SketchConstraintDto.kind` 的 `slotWidth` + `slotMode:"concentric"|"ring"`
  是**另一条 v1 通道**（`LubanFeatureRpcInterface.ts` v1.83/v1.84），不是 v2
  `ManualConstraintKind`；v2 不得双存。

**Slot relation 草案（在 relation ADR 基座上）**：

> 基座一致性：`ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md` 的
> `SketchEditRelationBase.kind` 目前只列 4 种 pattern/mirror/transform；
> shared 实现必须把它扩展为共享 `SketchEditRelationKind`（含 `"slot"`），
> 或让 base 不在类型层窄化 `kind`。否则 `SketchSlotRelationDraft extends
> SketchEditRelationBase` 无法把 kind 窄化为 `"slot"`。本 ADR 不重复定义基座。

```ts
interface SlotCenterlineGroupDraft {
  /** Ordered, non-empty, unique; all entities must exist in the same sketch. */
  readonly entityIds: readonly SketchEntityId[];
  readonly closed: boolean;
}

interface SketchSlotRelationDraft extends SketchEditRelationBase {
  readonly kind: "slot";
  readonly centerlineGroups: readonly SlotCenterlineGroupDraft[];
  /** Relation parameter; finite, > 0, canonical mm. */
  readonly width: number;
  readonly widthMode: "linear" | "diameter";
  readonly cap: "round" | "flat" | "miter" | "none";
  /** Relation-owned boundary entity IDs; one slot per centerline group. */
  readonly generatedEntityIds: readonly SketchEntityId[];
}
```

- **生成实体**：沿用 relation ADR 的 `origin:"relation"` +
  `ownerRelationId` + `instanceKey`；`class:"normal"`；`profileEligible` 由
  kind/class/闭合规则派生，不由 UI 声明。
- **ID 规则**：relation ID、生成 entity IDs 由命名服务分配且不复用；修改
  width/centerline 的 regeneration 必须保持同一批 entity IDs；只有拓扑结构
  变化（如片段数变化）才 tombstone 旧 ID 并分配新 ID，下游旧引用 fail-closed。
- **width 表达（二选一，待定）**：
  - A. 新增 dimension subfamily `slotWidth`（length；`DimensionBindingShape`
    增加 `relationRole`；bindingCount 1），binding 指向
    `relationId + role:"slotWidth"`；
  - B. 新增 v2 约束 kind；不推荐与 16 行 catalog 混用而不加 subfamily。
  无论哪种都必须同步 `DIMENSION_SUBFAMILIES`/`SKETCH_DIMENSION_SUBFAMILY_SPECS`/
  catalog 测试；当前 10 个子族的测试断言不得放水。
- **序列化**：`centerlineGroups` 顺序是设计事实；`generatedEntityIds` 按
  group/边界顺序稳定；`width` 为有限正数；canonical JSON 参与 designHash。
- **求解 IR**：若采用方案 A，`SketchBindingRef` 新增的
  `{kind:"relation", relationId, role}` 会随 `bindings` 进入
  `SolverNeutralSketchConstraint`；worker 必须把 relation width 解析为驱动
  参数，不能把 relation 当实体。IR 键集本身可不新增字段（role 在 binding
  内），但 `SKETCH_BINDING_REF_KEYS`/`resolveSketchBinding`/solver-neutral
  转换都必须支持该分支。

### 3.4 Slot 不变量与失败语义（草案）

| 不变量/场景 | 规则 | 失败语义（现有码优先） |
|---|---|---|
| 单一事实 | v2 文档不得同时存在 Slot relation width 与 legacy `slotWidth` | 拒绝保存；零写（不得“后者覆盖前者”） |
| 无静默重绑（0 silent retarget） | centerline 指向持久实体 ID；缺失/被替换=失败，不按最近曲线重选 | `sketch/missing-binding` / `sketch/stale-binding` |
| 多链 | `centerlineGroups` 每组合成一个槽；单组内必须首尾以顶点身份连通/闭合；分支/树 Phase 1 不支持 | `sketch/unsupported-binding` 或草案码 `sketch/relation-seed-unsupported` |
| 宽度 | `width > 0` 且有限；linear vs diameter 只按 live 语义；不得用 0 宽度退化 | `sketch/invalid-value` |
| 退化/自交 | 生成边界自交、零面积、cap 冲突 → relation 失败 | 既有 `sketch/profile-*` 码；草案码 `sketch/relation-regeneration-failed` |
| skip/删除 | Slot 无 pattern skip；删除 relation = 删除其生成实体（ID tombstone，不复用） | `sketch/entity-in-use`（被下游引用时拒绝或要求先重选） |
| Region | 只有闭合生成边界参与 profile/Region；RegionId ID-first | `sketch/region-missing` / `sketch/profile-open` |
| 事务 | relation 创建/width/centerline 变更 = 一 EditTxn；regeneration 在事务内、solver 外 | `sketch/base-stale`；失败零写 |
| 未接线门 | Slot relation 落地前，v2 Slot 工具不得写独立几何副本 | 稳定拒收，不假成功 |

> 现有 Web `Sketch.Slot`（`capabilities.ts`：`sketchSlot: 'full'`；实现见
> `SketchSlotTool.ts`）覆盖 line/arc/circle、line 链、line+arc 混合开放/闭合
> 链、line/arc 树等切片，但仍产出**独立几何副本 + v1 `slotWidth`**，不是
> relation。其能力注释（“仅单直线槽/多模式未采证”）与工具实现存在口径差；
> v2 relation 的 width/cap/多链/逐条语义必须以 `SK-C21` live 重新采证，不能
> 沿用旧能力声明或旧实现默认。

### 3.5 Slot 迁移/兼容/回滚（草案）

- **v1 双读**：`paramsVersion` 缺失/1 → `readSketchParams` 返回
  `legacySolvedSnapshot`；旧槽几何/`slotWidth` 只读，不解释成 v2 relation。
- **不自动转换**：旧独立几何副本保持为用户实体；需要 relation 化时走显式
  迁移项目（S4-MIGRATION），并保留 `migrationId/sourceParamsHash/migratedAt`。
- **未解析引用显式化**：centerline/生成实体引用缺失时，relation 标记失败并
  要求重选；不得静默断开或生成“空槽”。
- **旧客户端**：读到 `editRelations`/`origin:"relation"` 必须 fail-closed；
  不允许旧客户端把这些实体当普通用户实体继续编辑。
- **回滚**：关闭 v2 写/relation flag；relation 行保留只读；不把 relation
  展开为独立几何副本（会产生双事实）；不做 schema downgrade；旧 v1 路径不变。

### 3.6 Slot 测试与证据门（草案）

| 门 | 内容 | 当前状态 |
|---|---|---|
| W0-A `SK-C21` | OS-UI/OS-DEF/OS-BEH/OS-GEO：多模式/选择序列/默认宽度/尺寸/退化/编辑 | `not-collected` |
| 关系行为 | width/centerline regeneration、ID 稳定、删除/下游失效 | 无实现 |
| E0 | parser/unknown-key/旧 fixture/双存拒绝 | 无 |
| E1 | 单元/StandaloneDb：groups、width、cap、闭合、失败 | 无 |
| E2 | 真栈 e2e：创建/编辑/Region/下游/冷开 | 无 |
| E3 | Onshape live 1:1 | 未采集 |
| E4 | 几何 oracle：生成边界 bbox/闭合/面积/孔洞 | 无 |
| E5 | 失败零写、undo/redo、push、冷重开 | 无 |
| E6 | 1k/5k 性能 | 数值待 Owner |

> **没有 `SK-C21 accepted` 不得标 `F`。**

---

## 4. Profile / Region / 下游

- Conic：profileEligible true；Region 采样闭合/开口按几何；无 area/index fallback。
- Slot：生成边界闭合时参与 profile/Region；宽度变化→Region 重算；生成实体
  ID 稳定；下游按 RegionId 消费。
- Conic/Slot 失败：退化/自交/不闭合/不支持链→fail-closed；零写；不假成功。

---

## 5. 数据/事务/迁移

- Conic entity 是设计事实；solved 坐标/Region 是派生。
- Slot relation + width 是设计事实；生成实体物化持久化；solved/Region 派生。
- 一次 Conic 创建/编辑 = 一 EditTxn；Slot relation 创建/改 width/centerline =
  一 EditTxn；失败零写；preview 零写；undo 组 S2-06。
- 旧 v1 slotWidth/槽几何对 v2 迁移只读（v1 文档仍走旧 RPC 通道）；不自动
  迁移；v2 新写只走 relation；旧客户端 fail-closed。
- 身份：Conic vertices/edge tokens；Slot relation/generated entity IDs 稳定；
  不复用 ID；RegionId ID-first。
- 许可/安全：无新增内核/许可（2D 几何）；字体/图像不在本 ADR。

### 5.1 双读/回滚入口（实现级草案）

- **读**：v2 设计读面 `getSketchDesign`（RPC 1.89.0，default-off）只返回
  `SketchDefinitionV2`；旧 `getSketch`/`updateSketch` 保持不变，不混入
  relation/conic。v1 行走 `readSketchParams` 的 `legacySolvedSnapshot`。
- **写**：未来 relation/conic 写入必须走 `applySketchEdit` 有序 all-or-nothing
  批次 + 三个 base pin（`baseRevision/baseDesignHash/baseJournalSeq`）；失败
  不得携带 revision/idMap（`sketch/base-stale` 零写）。不得新增第二套草图写
  API。
- **回滚**：关闭 v2 写/relation/conic flag；保留新行只读；不删除 v1
  `params`；不把新实体/relation 降级展开为旧几何；回滚后旧客户端仍按
  fail-closed 处理未知 kind/键。
- **未解析引用**：`PersistentRefV2`/实体引用缺失时显式 `missing/stale/
  ambiguous`，要求重选；禁止 nearest/area/index 回退。

---

## 6. 验收

- Conic：3 选择/rho 分类/预览/取消/编辑/退化/约束/Region/冷开；SK-C13 live。
- Slot：按 `SK-C21` live 定案的 line/arc/circle/ring/tree/branch/multi（现有
  Web 为独立几何/v1 `slotWidth` 切片，不得据此宣称 relation 语义）；width
  linear/diameter；cap；多链/逐条；width 改→regeneration；Region/下游；
  SK-C21 live。
- 旧 v1 slotWidth/槽几何只读；无双重事实；不自动转换。
- 1k/5k 性能/取消；schema/validators/round-trip/旧 fixture。
- W0-A 未 accepted 不得标 `F`。

---

## 7. 备选方案

| 方案 | 结论 |
|---|---|
| Conic 由 bezier/curve 派生 | **拒绝**（身份/profile/Region/rho 语义弱） |
| Slot 作为新 entity kind | **拒绝**（Owner D-R1：Slot 是 relation） |
| Slot 保持独立几何副本 | **拒绝**（非参数化/下游不稳定） |
| Conic 新 kind + Slot relation（本提案） | **提议** |

---

## 8. 开放问题

1. Conic 端点/控制点用坐标还是 vertex IDs；rho 是否可尺寸/表达式。
2. Conic 求解/采样容差/profile 闭合规则；与 FitSpline/Bezier 的交互。
3. Slot width 的 linear/diameter 与 v1 slotWidth 的准确映射；live 证据。
4. Slot 的 cap/ring/branch/tree/multi 语义与现有实现差异。
5. dimension binding `relation` 的 schema/solver-neutral 映射。
6. 旧 v1 slot 的迁移/只读/flag；新 v2 文档禁用旧工具。
7. RPC/interfaceVersion bump/CCB；性能/Region 采样。

### 8.1 批准条件（草案；未满足前保持 Draft）

1. `SK-C13`、`SK-C21` W0-A 行至少 `accepted`（含非法 rho、失败、多链/cap）；
   只有 `reviewed/not-collected` 不得进入实现完成声明。
2. shared 契约变更评审通过：`SKETCH_ENTITY_KINDS` 13→14、geometry 键集、
   `KIND_INFO_LIST`、可选 vertex role、relation/`editRelations`、width 表达；
   测试更新必须与语义同步，不得为过测试而放宽断言。
3. S3 求解器 conformance：conic rational quadratic 的确定性/采样容差、slot
   width 驱动、profile/Region 采样一致性；G2/G3 约束仍按 S3 能力门。
4. RPC/CCB：`applySketchEdit` 新 op、`idMap.kind` 扩展（relation）、外部
   binding（若 Intersection 联动）、shared→backend→web 同批发布；当前 RPC
   1.89.0 不足以承载。
5. Onshape live 冲突/未采项（cap、linear vs diameter、多链/逐条、失败文案）
   有书面裁决；FreeCAD/旧工具不得补洞。
6. 字体/许可不阻塞本 ADR（2D）；若未来 rho/Text 交互涉及字体资产，另走
   Text provider ADR/Legal。

---

## 9. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用；不宣称任何 schema/字段已冻结。
- 不宣称 Conic/Slot 完成；当前 shared 仍 13 entity kinds（无 `conic`），
  无 `editRelations`/slot relation；Web `Sketch.Conic` 仍 gated，`Sketch.Slot`
  仍是独立几何副本 + v1 `slotWidth` 通道（非 relation）。
- 不宣称 SK-C13/SK-C21 已采集/已接受：`SK-C13` 仅 Owner reviewed、`SK-C21`
  仍 not-collected；accepted=0。
- 不宣称本 ADR 改变 Gate/Stage/能力账本；G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release。

# ADR（Draft）— P1-A 草图阵列 / 镜像 / 变换 relation schema

- 标题：P1-A sketch edit relations（relation-owned 生成实体、稳定实例 ID、skip、
  mirror/pattern/transform 持久化与下游消费）
- 日期：2026-12-08
- 状态：**Draft / Pending Owner/ARB；不是批准、不是实现授权、不是证据。**
- 关联：`AIRR-P1A-S4-EDIT-2026-12-08.md`（D-R3）、
  `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（relation-owned + 稳定实例 ID +
  skip）、`ADR-MAP-05`（草图域/求解器中立）、`ADR-MAP-15`（v2 持久化）、
  `ADR-MAP-21/22`（输出/Region）
- 影响仓：`luban-cad/packages/shared`（schema/types/validators）、私有
  `luban-backend/modeling-server`（regeneration/求解/持久化）、
  `luban-cad/apps/web`（UI/Edit pattern）、`viewer`（预览/选择）；
  `editor`/`itwinjs-core`/`imodel-native` 预期不改

> Owner 2026-12-08 已定方向：**relation-owned + 稳定实例 ID + skip**；
> **禁止独立几何副本**。本 ADR 只把方向落成 schema/实现就绪性；onShape live
> 仍必须采集 SK-E07/E08/E09，未 accepted 不得标 `F`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## Batch 1 决策回填（2026-12-08）

> 本节只回填 Owner 会话已记录的方向（`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`），
> **不是 ADR 批准、不是实现授权**；本 ADR 仍是 Draft / Pending。

### 已记录方向

| 决策 | 已记录内容 | 对本 ADR 的含义 |
|---|---|---|
| D-R3 | **relation-owned + 稳定实例 ID + skip；禁止独立几何副本** | R-01..R-14 方向成立；本 ADR 只补实现级 schema/ID/失败/证据 |
| D-R1 | Slot 也是参数化 relation | Slot 复用本 ADR 的 relation 基座（见 Conic/Slot ADR） |
| D-R12 | G1 现在；G2/G3 按能力门 | relation 复制的约束若涉及 curvature/flow，仍按 S3 能力门 |
| D-R13 | legacy snapshot 保留 + 上限 + 压缩/GC | 旧独立副本/旧关系不自动迁移；迁移证据归 S4-MIGRATION |

### 仍未决（本 ADR 不替 Owner/ARB 决定）

1. 物化实体是否全部持久化（本提案倾向是），还是只持久化 relation + ID 映射。
2. 复制哪些 seed 约束/尺寸/构造几何/文本；外部引用是否禁止复制。
3. count 缩小/恢复与 skip 的精确语义（“改 count 不恢复已删实例”需要实例账本，
   不能只靠当前 count）。
4. nested relation（pattern of pattern/mirror）是否 Phase 1 禁止；Onshape 行为待 live。
5. Mirror 外部 plane/face 引用、Transform 的 90/270 H/V 与有向尺寸规则。
6. `applySketchEdit` 新 op/`idMap.kind` 扩展与 RPC/CCB；当前 1.89.0 无 relation。
7. >10 实例预览、性能/取消、ID GC/tombstone 的下游重选 UI。

---

## 1. 背景

当前 XJ 草图阵列/镜像/变换是**独立几何副本**：改 seed 不传播、删实例破坏关系、
下游引用/Region 不稳定；shared `SketchDefinitionV2` 没有 relation kind。

Onshape 行为（需 live 证据确认细节）：Pattern/Mirror/Transform 是可编辑关系；
count/spacing/angle/open/删除实例留空/改 count 不恢复/10 实例预览/Edit pattern；
Transform 0/180 约束不变、90/270 H/V 互换、有向尺寸删除/构造几何保留。

---

## 2. 决策提议

| ID | 提议 | 理由 |
|---|---|---|
| R-01 | `SketchDefinitionV2` 新增 additive `editRelations?: SketchEditRelation[]` | 关系是设计事实；不新增第二容器 |
| R-02 | relation kinds：`linearPattern` / `circularPattern` / `mirror` / `transform`；**另有 `slot`，由 Conic/Slot ADR 定义** | 与 SK-E07/E08/E09 对齐；基座 kind 联合必须可扩展，不在本 ADR 重复定义 slot schema |
| R-03 | **relation-owned 生成实体**：生成实体仍在 `entities[]`，但 `origin:"relation"` + `ownerRelationId` + `instanceKey`；relation 是生成权威 | solver/output/downstream 复用现有实体管线 |
| R-04 | 稳定 ID：`relationId` + `instanceKey(relationId,index)`；实体 ID 创建时分配、**不复用**；count 缩小只置 `inactive` 并保留 ID，结构变化才 tombstone；skip 不删身份 | 下游引用/Region/undo 稳定；与 §3.1 实例账本一致 |
| R-05 | relation 参数：source/seed 实体、direction/axis/plane、count/spacing/angle/centered/equal/second、matrix、skip；复制约束/尺寸列入 live 门 | 可重建/可编辑 |
| R-06 | regeneration：改 seed/参数→同一 EditTxn 重建实例；skip 持久；改 count 不恢复已删实例；relation 本身可编辑 | 1:1 + 一致性 |
| R-07 | Mirror：镜像线可为草图线实体或外部 plane/face ref（PersistentRefV2）；无镜像线 fail-closed | SK-E07 |
| R-08 | Transform：2D 仿射矩阵 + copy 标志；90/270 H/V 互换、有向尺寸删除/构造几何按 live 证据实现 | SK-E09 |
| R-09 | Phase 1 先禁止 relation-of-relation（nested pattern/mirror）；如 Onshape 支持，另立 ADR/live | 控制复杂度 |
| R-10 | Output/Region：非 skipped 生成实体参与；skipped/tombstone 排除；RegionId 仍 ID-first/无 area-index fallback | S4-OUTPUT |
| R-11 | undo/事务：一次 relation 编辑=一次 undo；relation+生成实体+copied constraints/dims 全部或零 | P0-10/S2-06 |
| R-12 | 迁移：旧独立副本保留只读；不自动转 relation；v1 只读；新写才允许 relation | 不破坏旧文档 |
| R-13 | 预览/性能：Onshape >10 实例只预览前 10；实现可配置上限/取消；不得假成功 | SK-E08 |
| R-14 | 失败：非法 seed/plane/direction/count、自交、nested unsupported、skipped 下游引用→零写/fail-closed | 诚实/可恢复 |

### 2.1 与现有 shared/RPC 契约的落点（源码核对，2026-12-08）

| 现有契约 | 当前事实 | relation 落地必改点 |
|---|---|---|
| `SketchDefinitionV2`（`modeling/sketch-ir.ts`） | 字段固定 sketchId/paramsVersion/plane/unitSystem/entities/vertices/constraints/externalRefs/origin/migration | 增加 additive `editRelations?: SketchEditRelation[]`；并加入 `SKETCH_DEFINITION_KEYS` 白名单，否则未知键报 `sketch/invalid-envelope` |
| `SketchEntityBase.origin` | `SKETCH_ENTITY_ORIGINS` = user/constructor/projected/imported | 增加 `"relation"`；否则生成实体报 `sketch/invalid-envelope` |
| `SKETCH_ENTITY_KEYS` | 严格白名单，无 relation 字段 | 增加 `ownerRelationId`/`instanceKey`/`seedEntityId`；否则未知键报 `sketch/invalid-envelope` |
| `SketchEntityId`/`SketchVertexId` | `StableId`（`identity.ts`），命名服务分配、tombstone/`retiredUndo`、永不复用 | relation/instance 不铸造 ID；`draftKey` 不是身份 |
| `SketchDefinitionV2.paramsVersion` | 固定 `2`；`planSketchV2Write` 只计划 2；version-gate 已知版本仅 1/2 | **不新增 paramsVersion 3**；relation 是 v2 additive 能力，旧 parser 必须 fail-closed |
| RPC `LubanFeatureRpcInterface` | `interfaceVersion = "1.89.0"`；`applySketchEdit` op 无 relation；`SketchEditIdMapEntryV2.kind` 仅 entity/vertex/constraint | 需 additive op（create/update/delete/skip relation）与 `idMap.kind:"relation"`；shared→backend→web 同批 + CCB |
| `SketchEditBindingRefV2` | 仅 entity/vertex/origin/draftEntity/draftVertex | relation role/外部引用绑定需 additive 分支；否则 Slot width/Intersection 类绑定无法提交 |
| `SketchOutputRegion`/`RegionRefV2` | ID-first；无 area/index fallback；signature 只做一致性 | 生成实体/Region 只用稳定 ID；skip/tombstone 必须排除且下游 fail-closed |

> 结论：relation 不是“只加一个可选字段”。它同时触碰 definition 白名单、entity
> origin/keys、RPC op/idMap、Region 消费门与旧客户端行为；任何一处缺失都会
> 退化成 unknown-key 失败或双事实。

---

## 3. Schema 草案（非冻结）

```ts
type SketchEditRelationId = StableId & { readonly __kind: "SketchEditRelationId" };

interface SketchEditRelationBase {
  readonly id: SketchEditRelationId;
  readonly kind: "linearPattern" | "circularPattern" | "mirror" | "transform";
  readonly seedEntityIds: readonly SketchEntityId[];
  readonly seedVertexIds?: readonly SketchVertexId[];
  /** Instance materialization; instanceKey = relationId + index. */
  readonly instances: readonly SketchRelationInstance[];
  readonly skip: readonly SketchRelationSkip[];
  readonly createdAt?: string;
  readonly name?: string;
}

interface SketchRelationInstance {
  readonly index: number;
  readonly instanceKey: string;
  readonly entityIds: readonly SketchEntityId[];
  readonly vertexIds?: readonly SketchVertexId[];
  readonly constraintIds?: readonly SketchConstraintId[];
  /** Dimensions are `SketchConstraint { kind:"dimension" }`; IDs share SketchConstraintId. */
  readonly dimensionIds?: readonly SketchConstraintId[];
}

interface SketchRelationSkip {
  readonly index: number;
  readonly reason: "user" | "regeneration";
}

interface SketchLinearPatternRelation extends SketchEditRelationBase {
  readonly kind: "linearPattern";
  readonly direction: SketchRelationDirection;
  readonly distance: number;
  readonly count: number;
  readonly angle?: number;
  readonly centered?: boolean;
  readonly second?: {
    readonly direction: SketchRelationDirection;
    readonly distance: number;
    readonly count: number;
  };
}

interface SketchCircularPatternRelation extends SketchEditRelationBase {
  readonly kind: "circularPattern";
  readonly axis: SketchRelationAxis;
  readonly angle: number;
  readonly count: number;
  readonly equalSpacing: boolean;
  readonly centered?: boolean;
  readonly reverse?: boolean;
}

interface SketchMirrorRelation extends SketchEditRelationBase {
  readonly kind: "mirror";
  readonly mirrorLine:
    | { readonly kind: "entity"; readonly entityId: SketchEntityId }
    | { readonly kind: "external"; readonly ref: PersistentRefV2 };
}

interface SketchTransformRelation extends SketchEditRelationBase {
  readonly kind: "transform";
  readonly matrix: { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly tx: number; readonly ty: number };
  readonly copy: boolean;
}
```

生成实体：

```ts
interface SketchEntityBase {
  // existing fields ...
  readonly origin: "user" | "constructor" | "projected" | "imported" | "relation";
  readonly ownerRelationId?: SketchEditRelationId;
  readonly instanceKey?: string;
  /** Seed entity this generated entity derives from. */
  readonly seedEntityId?: SketchEntityId;
}
```

> 以上为提案，不是已落地类型；`StableId`/`PersistentRefV2`/constraint/dimension
> 类型沿用 shared。核对：shared 没有 `SketchDimensionId`——尺寸是
> `SketchConstraint { kind:"dimension" }`，ID 仍是 `SketchConstraintId`；草案
> 统一用 `dimensionIds: SketchConstraintId[]`。**`slot` 是另一个 relation kind，
> 由 `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md` 定义；shared 的
> `SketchEditRelationKind` 必须包含它，或 base 不窄化 `kind`。** 具体
> key/extra provenance 需实现级 schema 附录。

### 3.1 实例账本 / 稳定 ID / skip（实现级草案；非冻结）

§3 的 `instances`（当前实例）+ `skip`（索引）不足以保证“count 缩小再恢复”
与“删除实例留空且不恢复”。实现级草案要求 relation 持久一份**实例账本**，
而不是只存当前 count：

```ts
interface SketchRelationInstanceRecordDraft {
  /** 0-based; assigned once and never reordered. */
  readonly index: number;
  /** Stable logical key; relationId + ":" + canonical index. Not an ID mint. */
  readonly instanceKey: string;
  readonly state: "active" | "inactive" | "skipped" | "tombstoned";
  readonly entityIds: readonly SketchEntityId[];
  readonly vertexIds?: readonly SketchVertexId[];
  readonly constraintIds?: readonly SketchConstraintId[];
  /** Dimensions are `SketchConstraint { kind:"dimension" }`; IDs share SketchConstraintId. */
  readonly dimensionIds?: readonly SketchConstraintId[];
  /** Seed entity this instance was generated from. */
  readonly seedEntityId?: SketchEntityId;
}
```

规则（草案）：

1. **index 不重排（0 silent retarget）**：删除/跳过/缩小 count 不改变既有
   index；`instanceKey` 不随 seed/参数/count 变化。下游引用只用
   entity/vertex/constraint ID，绝不只用 index 或 instanceKey。
2. **count 与 state 分离**：`active` 当且仅当 `index < count` 且 state 不是
   `skipped`/`tombstoned`。count 缩小只把越界实例置 `inactive`，**保留 ID 预留**；
   count 恢复可重新激活同一 index/同一 ID。这不是 ID 复用，因为实例身份从未
   离开账本。
3. **用户删除 = skip**：state 置 `skipped`，ID 保留但永不再激活；不得因改
   count/改参数/重开而静默恢复。
4. **结构变化才 tombstone**：seed kind 或顶点数结构变化（如 fitSpline 点数）时，
   旧实例 ID 在同一事务内 tombstone，分配新 ID；下游旧引用 fail-closed，要求
   重选。不得“同 index 换 ID”而不留 tombstone。
5. **relation 删除**：生成实体/顶点/约束/尺寸 ID 一并 tombstone，永不复用。
6. **nested 禁止**：`seedEntityIds` 不得指向 `origin:"relation"` 实体；Phase 1
   遇到 nested 显式拒收（R-09/R-14）。
7. **§3 的 `skip.reason:"regeneration"` 与 §5 “regeneration 失败→整 relation
   失败、零写”冲突**。Phase 1 草案：`skip` 只允许 `"user"`；regeneration 失败
   必须整 relation 回退并返回诊断，不写“跳过”状态。若未来保留
   `"regeneration"`，必须先定义它不掩盖失败的证据语义。

**复制约束/尺寸的 provenance（未决）**：若复制 seed 的约束/尺寸，现有
`SketchConstraint` 没有 `ownerRelationId`/`instanceKey` 字段；只用
`constraintIds` 列表无法区分“用户约束”与“relation 复制约束”。草案要求在
`SketchConstraint`（或 relation-owned 子容器）增加显式 relation provenance，
否则 seed 编辑与副本编辑会歧义。该项必须与 S4-DIMENSIONS/求解器一起定案。

### 3.2 序列化 / 版本 / 规范化（草案；非冻结）

- **版本**：仍是 `paramsVersion:2`，不新增 v3；`SketchDefinitionV2` 增
  `editRelations?`。旧客户端/v2 parser 因 unknown-key/unknown-origin 拒绝而
  fail-closed；不得降级为普通实体。
- **顺序**：`editRelations` 按创建顺序持久化；Phase 1 不提供 relation 重排；
  实例按 `index` 升序；`skip`/tombstone 按 index 升序；`generatedEntityIds`
  按实例/边界固定顺序。顺序参与 canonical designHash，修改顺序即设计变更。
- **唯一性**：relationId、instanceKey、生成 entity/vertex/constraint/dimension
  ID 全局唯一；parser 必须拒绝重复（现有 `sketch/duplicate-id` 语义）。
- **数值/JSON**：有限数、无 undefined/accessor/环；矩阵/角度/距离使用 canonical
  单位（mm/rad 或契约既有单位）；不得把 solved 坐标写入 relation 设计行。
- **不变量校验**：`instances[].entityIds` 必须全部属于该 relation 且
  `ownerRelationId` 一致；`seedEntityId` 不得属于本 relation；空 relation/
  空实例显式拒绝（不静默 no-op）。

---

## 4. 数据/权限/一致性

- **事实源**：relation + seed 是设计事实；生成实体是物化的派生设计行，但必须
  持久化以保留下游身份/Region；solved 坐标仍在 output cache。
- **ID**：relation/entity/vertex/constraint（dimension 同 constraint）ID 由
  命名服务分配；`instanceKey` 是 `relationId + ":" + index` 的派生逻辑键，
  **不是 StableId**、不由命名服务铸造。count 缩小不得复用 ID；skip/
  tombstone 明确；下游引用失效 fail-closed。
- **复制规则**：复制哪些 seed 约束/尺寸/构造几何/文本以 live 为准；不得复制
  外部引用/关系本身；复制行带 provenance。
- **Output**：非 skip 实例参与 profile/Region；RegionId 仍 ID-first；skipped/
  tombstone 不输出；跨 scope 拒绝。
- **事务**：relation 创建/编辑/删实例/改 count/参数 = 一个 EditTxn；失败零写；
  preview 零写；undo/组 S2-06。
- **权限/审计**：写租约/ACL/用户归因；relation 变更入 audit；日志不含私有路径。

---

## 5. 失败与诊断（草案）

| 场景 | 行为 |
|---|---|
| seed 缺失/被删/类型不支持 | fail-closed；不静默空 relation |
| direction/axis/plane 非法 | 拒绝；诊断定位 |
| count/angle/spacing 非法 | 拒绝；不截断 |
| 实例自交/退化 | 该 relation 失败；零写 |
| nested relation | Phase 1 unsupported；fail-closed |
| skipped 实例被下游引用 | 引用失效；要求重选 |
| copy/regeneration 失败 | 全 relation 回退；不留半套 |
| 资源上限/取消 | 取消零写；可重试 |

### 5.1 稳定失败码（现有 vs 草案；非冻结）

**现有可用码**（shared/RPC 已存在，优先复用）：

- `sketch/base-stale`：baseRevision/designHash/journalSeq 不匹配，零写。
- `sketch/edit-batch-invalid`：批次结构/上限（`SKETCH_EDIT_MAX_OPS_V2=1000`、
  `SKETCH_EDIT_MAX_BINDINGS_V2=256`）失败。
- `sketch/entity-kind-unsupported`：未接线 kind/结构变更，零写。
- `sketch/entity-in-use`：删除被约束/外部映射引用的实体被拒。
- `sketch/missing-binding` / `sketch/stale-binding` / `sketch/unsupported-binding`：
  绑定目标缺失/失效/不支持。
- `sketch/solver-unavailable` / `sketch/output-unavailable`：求解/输出不可用，
  不产生半成品。
- `sketch/lease-required` / `sketch/not-authorized`：写租约/ACL 拒绝。
- `sketch/profile-*`、`sketch/region-*`：生成边界/profile/Region 失败。

**草案新码**（需 Owner/ARB 批准 + 契约测试 + 文案；当前不存在）：

| 草案码 | 触发 |
|---|---|
| `sketch/relation-seed-missing` | seed 实体不存在/tombstoned |
| `sketch/relation-seed-unsupported` | seed kind/链不支持（含 nested） |
| `sketch/relation-cycle` | relation 依赖成环/nested |
| `sketch/relation-instance-limit` | count/实例数超上限 |
| `sketch/relation-skipped-reference` | 下游引用 skipped/tombstoned 实例 |
| `sketch/relation-regeneration-failed` | regeneration 失败；整 relation 回退 |
| `sketch/relation-invalid` | 参数/矩阵/实例账本不变量失败 |

> 失败分支不得携带 revision/idMap（`applySketchEdit` 既有约定）；错误必须
> 定位 `opIndex/opId/path`；不得用假成功/静默空 relation 掩盖。

---

## 6. 验收

- relation create/edit/delete/count/skip/parameter/seed edit；
- 改 count 不恢复已删实例；skip 持久；下游引用稳定/失效正确；
- Mirror 线类型；Transform 0/180、90/270 H/V、有向尺寸/构造几何；
- relation + 生成实体 + copied constraints/dims 一 undo；
- 冷开/重算/导出一致；Region/profile 正确；
- 1k/5k 性能/取消；W0-A SK-E07/E08/E09 accepted。

### 6.1 迁移 / 兼容 / 回滚（草案）

- **v1 双读**：`paramsVersion` 缺失/1 → `readSketchParams` 返回
  `legacySolvedSnapshot`；旧阵列/镜像/变换的独立几何副本原样只读，不自动
  转 relation。`migrationId/sourceParamsHash/migratedAt` 只在显式迁移项目写。
- **v2 新写**：只有新写 v2 且 relation 能力开启时才允许 `editRelations` /
  `origin:"relation"`；旧文档未迁移时不得偷偷补 relation。
- **未解析引用显式化**：seed/镜像线/轴/方向/外部 plane 缺失或类型不符时，
  relation 进入失败状态并返回稳定码；不得静默空 relation 或退回独立副本。
- **回滚**：关闭 relation flag/v2 写；relation 行保留只读；不把生成实体降级
  为独立用户实体（会造成双事实）；不删除旧独立副本；不做 schema downgrade。
- **旧客户端**：读到 `editRelations`/`origin:"relation"` 必须 fail-closed；
  不得忽略未知字段后继续编辑（会产生孤儿/漂移）。
- **回滚演练**：至少覆盖“关闭开关→冷开→只读→再开启→regeneration 一致”；
  失败时保留 manifest/designHash 证据。

### 6.2 测试与证据门（对应 W0-A / E0–E6）

| 门 | 内容 | 当前状态 |
|---|---|---|
| `SK-E07` Mirror | OS-UI/OS-BEH/OS-ERR/OS-GEO：预选/后选、镜像线类型、编辑、失败、undo | `not-collected` |
| `SK-E08` Linear/Circular Pattern | OS-UI/OS-BEH/OS-ERR/OS-GEO：count/spacing/angle/open/删除留空/改 count/>10 预览/Edit | `not-collected` |
| `SK-E09` Transform | OS-UI/OS-BEH/OS-ERR/OS-GEO：move/rotate/scale、基点/轴、约束/尺寸、undo | `not-collected` |
| E0 | 严格 parser/unknown-key/origin、旧 fixture、双读、ID 不复用、skip/count 账本 | 无实现 |
| E1 | 单元/StandaloneDb：relation 参数/实例/skip/regeneration/复制规则 | 无 |
| E2 | 真栈 e2e：create/edit/delete/count/skip/Edit pattern/下游/冷开 | 无 |
| E3 | Onshape live 逐项 1:1 | 未 accepted |
| E4 | 几何/关系 oracle：实体数/实例数/skip/坐标/bbox | 无 |
| E5 | 失败零写、一 undo、redo、push、冷重开、跨 scope | 无 |
| E6 | 1k 实体/5k 约束/大阵列 p50/p95 | 数值待 Owner |

> **没有 `SK-E07/E08/E09 accepted` 不得标 `F`；本 ADR 批准不等于证据通过。**

---

## 7. 备选方案

| 方案 | 结论 |
|---|---|
| 独立几何副本 | **拒绝**（Owner D-R3；破坏参数化/下游） |
| relation-only + 确定性派生 ID | 较弱：删除/重排/下游引用脆弱；不作为默认 |
| relation-owned + 稳定 ID + skip（本提案） | **提议** |
| 特征级 Pattern/Mirror（F-5） | 不替代草图 relation；独立能力 |

---

## 8. 后果

- 正面：真正参数化/可编辑；下游/Region 稳定；一 undo。
- 负面：schema/校验/regeneration/ID tombstone 复杂度；复制规则需 live；
  旧独立副本不自动转换。
- 未决：复制约束/尺寸、nested、mirror external refs、transform 细节、ID GC、
  >10 预览、RPC/CCB。

---

## 9. 开放问题

1. relation 物化实体是否全部持久化，还是只持久化关系+ID 映射；本提案倾向前者。
2. 复制哪些约束/尺寸/构造几何/文本；外部引用是否禁止复制。
3. nested relation 的 Onshape 行为与 Phase 1 限制。
4. Mirror 外部 plane/face 引用与草图线引用的统一。
5. Transform H/V/有向尺寸/构造几何的 live 规则。
6. tombstone/ID GC/下游引用失效/重选 UI。
7. >10 实例预览/性能/取消；RPC/interfaceVersion bump/CCB。

### 9.1 批准条件（草案；未满足前保持 Draft）

1. `SK-E07/E08/E09` W0-A 至少 `accepted`（含失败/undo/>10 预览/改 count/删除
   留空）；只有 `not-collected` 不得开工实现完成声明。
2. 实例账本/skip/count 语义定案：index 不重排、ID 不复用、tombstone、下游
   重选；`skip.reason:"regeneration"` 的去留必须与“失败零写”一致。
3. 复制规则定案：复制哪些约束/尺寸/构造几何/文本、是否禁止外部引用复制、
   复制行的 relation provenance（现有 `SketchConstraint` 无 ownerRelationId）；
   若复制文本，字体/字形资产受 Text provider ADR/许可约束。
4. shared/RPC 契约评审：`editRelations`、`origin:"relation"`、entity keys、
   new op/`idMap.kind:"relation"`、版本列车与 CCB；旧客户端 fail-closed 有
   测试夹具。
5. nested relation、Mirror 外部 plane/face、Transform H/V/有向尺寸按 live
   证据裁决；FreeCAD 不得当规范。
6. S3 求解器/一致性：生成的约束/尺寸进入 solver-neutral IR 的确定性、失败
   零写、性能上限；G2/G3 仍按能力门。
7. 回滚演练与审计：关闭开关后只读、再开启 regeneration 一致；无 schema
   downgrade、无双事实。

---

## 10. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用；不宣称任何 schema/字段已冻结。
- 不宣称阵列/镜像/变换完成；当前 shared `SketchDefinitionV2` 无
  `editRelations`、`SKETCH_ENTITY_ORIGINS` 无 `"relation"`，产品仍是独立几何
  副本（UI 能力账本中的 PART 级 pattern/mirror/transform `full` 不是草图
  relation）。
- 不宣称 SK-E07/E08/E09 已采集/已接受；三行均 `not-collected`、accepted=0。
- 不宣称本 ADR 改变 Gate/Stage/能力账本；G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release。

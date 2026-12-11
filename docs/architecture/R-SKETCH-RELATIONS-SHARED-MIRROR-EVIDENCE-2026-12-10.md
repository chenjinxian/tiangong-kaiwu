# R-Sketch Relations shared 契约骨架 + Mirror 关系模型 + 纯展开计划证据（2026-12-10）

> 状态：**Shared contract skeleton / deterministic expansion-plan evidence；不是
> ADR 批准、不是 ARB/CCB 签字、不是产品启用、不是 Onshape 1:1、不是私有
> materializer/持久化/求解/输出/Region 实现、不是 RPC handler/Web 工具接线。**
> 默认 off；工作树实现 + 证据；未 commit/push/release。
> 依据：Draft `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> §3/§4/§8 S0（S0 契约骨架 + S1 Mirror 的 shared 切片）；仅按推荐方向实现，
> 不把 Draft 当批准。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0-A `reviewed=5`、`accepted=0`。**
>
> 说明边界：本文件不记录私有仓源码/路径/图片/计数；不宣称任何 relation
> 已产品可用；不宣称求解器传播、输出/Region 过滤、skip/count 交互或 undo
> 语义已完成。

---

## 1. 实现范围（仅 `luban-cad/packages/shared`）

### 1.1 契约骨架（additive；默认 off）

- 新增模块 `luban-cad/packages/shared/src/modeling/sketch-relations.ts`
  （通过 `src/modeling/index.ts` 导出，进入 frozen public modeling surface）：
  - `SKETCH_RELATION_SCHEMA_VERSION = "map-sketch-relation/1"`（模块 schema，
    不是 RPC `interfaceVersion`）。
  - `SKETCH_RELATION_KINDS = ["linearPattern","circularPattern","mirror","slot"]`；
    `SKETCH_RELATION_IMPLEMENTED_KINDS_V1 = ["mirror"]`（其余 kind 类型预留、
    parser/expansion 稳定 fail-closed；`transform` 不在 relation union，按 ADR
    M-03/R-10 留作一次性 op）。
  - `SKETCH_RELATION_INSTANCE_STATES = ["active","skipped","tombstoned"]`；
    `SKETCH_RELATION_SEED_KINDS_V1 = ["point","line","circle","arc"]`。
  - `SketchRelationId = StableId & brand`（canonical `lbid_`；不是
    `PersistentRefV2`，不铸造实体身份）。
  - `SketchRelationInstanceRecordV1 = { index, instanceKey, state,
    seedEntityIds, entityIds, vertexIds, constraintIds }`；
    `instanceKey` 只能等于 `relationId + ":" + index`（`sketchRelationInstanceKey`）。
  - kind 判别参数类型：`SketchMirrorParametersV1`（`mirrorLine`：
    `{kind:"sketchLine",entityId}`，external 分支仅类型预留）、
    `SketchLinearPatternParametersV1`、`SketchCircularPatternParametersV1`、
    `SketchSlotParametersV1`（`centerlineGroups/width/widthMode/cap`，仅在 D-R1
    Slot 切片启用时可用）。
  - `SketchEditRelationV1 = mirror | linearPattern | circularPattern | slot`
    （base：`id/seedEntityIds/instances/sharedEntityIds?/sharedConstraintIds?/name?`）。
- `sketch-ir.ts`：
  - `SKETCH_ENTITY_ORIGINS` additive 增 `"relation"`。
  - `SketchDefinitionV2.editRelations?: readonly SketchEditRelationV1[]`。
  - v2 定义 key 白名单新增 `editRelations`；**v1 dual-read 白名单不新增**，v1
    行携带 `editRelations` 仍 `sketch/invalid-envelope`；v1 行实体
    `origin:"relation"` 稳定 `sketch/unsupported-legacy-kind`。
  - 空数组与缺省语义等价；strict parser 在为空时**省略** `editRelations`，
    因此无关系文档的 canonical JSON/designHash 输入不漂移；非空 relation
    （含 `name`/`state`/参数）进入 canonical JSON，改变 designHash。
- 账本不变量（`parseSketchEditRelationsV1`，由 `parseSketchDefinitionV2`
  调用）：
  - `lbid_` canonical ID、unknown key/非 own-data/稀疏数组/超限全部 fail-closed；
  - relation id 唯一；`instances` 非空；Mirror 恰 1 条 `index:0` 记录，
    instance `seedEntityIds` 必须等于 relation seed 列表；
  - 生成 entity/vertex/constraint ID 全局唯一（跨 relation 也不能复用），
    每个 ID 恰属一条实例记录（`shared*` 仅在空列表时允许 Mirror）；
  - 生成实体必须存在、`origin:"relation"`、kind 在 Mirror seed 白名单、
    非 annotation、无 `externalRefId`；其 `vertexIds` 必须全部在本 relation
    账本内；
  - 生成约束必须存在且 `origin:"constructor"`（禁止 user 约束混入）；
  - seed 必须存在、同草图、非 relation-owned（禁止 nested）、非
    projected/imported/external、非 annotation、kind 在白名单；
  - mirror line 必须存在、同草图 line、非 relation-owned、非 annotation、
    不在 seed 集；
  - 所有 `origin:"relation"` 实体必须恰好被某 relation 账本拥有（孤儿拒绝）；
  - 失败返回零 relation 列表（无部分结果）。

### 1.2 实例账本语义（本切片）

| 规则 | 实现 |
|---|---|
| `index` 一次分配、不重排 | Mirror 仅 `index:0`；parser 强制，expansion 再次校验 |
| `instanceKey` 稳定 | `relationId:index`；parser 强制，expansion 校验 |
| `state` | `active` 才展开；`skipped` 终态（writer 不得复活）、`tombstoned` 仅保留记录/ID 供诊断；parser 接受三者，expansion 只展开 active |
| Mirror 无 count | 每个 relation 一条实例记录，覆盖全部 seed；`SKETCH_RELATION_MAX_*` 仍约束上限 |
| skip | 类型/账本/parser 支持 skipped；**本切片无写路径、无 skip→active API**；skip 语义的 RPC/后端行为留给私有 materializer/Pattern 切片 |
| tombstone | 结构变化/删除的终态载体；schema 支持，writer 语义不在本切片 |
| 失败零写 | parser/expansion 失败不返回值（`ok:false` + diagnostics） |
| 不突变输入 | expansion 只读输入；测试对比 canonical JSON 前后一致 |

### 1.3 Mirror 纯展开计划（`expandSketchRelationPlan`）

- 输入 `SketchDefinitionV2` + `relationId`；输出
  `SketchContractResult<RelationExpansionPlanV1>`：
  - `planVersion: "sketch-relation-expansion/1"`、`relationId`、
    `relationKind:"mirror"`、`mirrorLineEntityId`、resolved `mirrorLine`
    endpoints、`instances[]`（仅 active）、`diagnostics`（本切片恒空）。
  - 每实例：`index/instanceKey/state:"active"/seedEntityIds`、
    `entities[]`、`vertices[]`、`constraints[]`。
  - 生成键：`instanceKey:entity:<seedEntityId>`、
    `instanceKey:vertex:<seedVertexId>`、`instanceKey:constraint:<seedConstraintId>`；
    是批次内逻辑键，**不是** StableId、不分配 ID、不读时钟/随机/solved 坐标。
  - 实体描述：2D 反射几何（point/line/circle/arc）、class 随 seed、
    vertexKeys 按 seed `vertexIds` 顺序。
  - 顶点描述：seed vertex 反射后的 nominal、owner `{generatedEntityKey, role}`
    （共享 seed 顶点在同实例内保持共享生成顶点；role 精确映射）。
  - 约束描述：仅复制**seed 集内部**约束（entity/vertex bindings 全部落在
    seed 集；origin 仅 user/constructor；不复制 relation-owned 约束）；
    `origin:"constructor"`、`groupId = instanceKey`、dimension 原样复制、
    binding 重映射到生成键；origin/external/跨集合 binding 整条跳过。
- 反射数学：
  - 轴为草图 line（同草图、非退化、非 seed、非 relation-owned、非 annotation、
    无 external ref）；轴角 `atan2`，点反射 `foot = A + t(B-A)`。
  - arc：`startAngle' = 2*axisAngle - startAngle`、
    `endAngle' = 2*axisAngle - endAngle`（不 wrap，保持镜像扫角符号/大小与
    端点映射）；circle/point/line 直接反射。
  - 退化：轴长/seed line 长 ≤ 1e-9、circle/arc 半径非正、反射非有限 →
    稳定失败。
  - 自重叠：seed point 在轴上、line 两端均在轴上（共线）、circle 圆心在轴上
    （整圆自重合）、arc 圆心在轴上且映射回自身、以及**精确**几何重合
    （实体几何签名相等，line 端点按无序集合）→ `sketch/relation-invalid`。
    完整 2D 曲线求交/一般自交分析不在本切片（见 §5 开放）。
  - 确定性：同 design → byte-identical plan（测试用 canonical JSON 两次调用
    对比）；生成顺序固定（实例 index、seed 列表顺序、vertex 首现顺序、
    constraint 设计顺序）。
- 无 active 实例（全部 skipped/tombstoned）→ 成功且 `instances: []`（不伪造
  生成物）；实例账本本身仍保留 ID 列表供诊断。

### 1.4 RPC 形状（shared only；不接私有/Web）

- `LubanFeatureRpcInterface.ts` additive（同一未发布 **1.90.0** 列车；
  `interfaceVersion` 保持 `1.90.0`，CCB 未签）：
  - `SketchEditRelationOpV2`：
    `createRelation`（`opId/draftKey/relationKind/seedEntityIds/parameters`）、
    `updateRelation`（`opId/relationId/parameters`）、`deleteRelation`
    （`opId/relationId`）、`skipRelationInstance`
    （`opId/relationId/instanceIndex`）；并入 `SketchEditOpV2`，不新增第二写方法。
  - `SketchRelationParametersV2` 复用 shared 设计参数类型；Mirror 为唯一实现；
    其余 kind/external mirror line 稳定 `rpc-v2/unsupported-relation-kind`。
  - `SketchEditIdMapEntryV2.kind` additive 增 `"relation"`（`draftKey →
    relationId`；实例键不进入 idMap）。
  - `SketchEditErrorCode` 增草案 relation 码（§2）。
- `v2-fields.ts` strict parser：
  - `SKETCH_EDIT_OP_KEYS` 增 4 个 relation op 白名单；
  - `createRelation`：non-empty/cap 256 seeds、canonical 且去重、
    `relationKind` 与 `parameters.kind` 一致、draftKey/opId 批内唯一；
  - `updateRelation`/`deleteRelation`/`skipRelationInstance`：canonical
    `relationId`、`instanceIndex` 整数 `0..999`、unknown key 拒收；
  - `idMap.kind:"relation"` 接受；result 的 relation 草案错误码接受；
  - 无 handler、无 backend/web 接线、无产品 flag。

---

## 2. 稳定错误码（本切片新增/使用）

### 2.1 design/expansion（`SketchDiagnosticCode`）

| code | 产生者 | 含义 |
|---|---|---|
| `sketch/unsupported-relation-kind` | parser + expansion + RPC result 词表 | 预留但未实现的 kind（linearPattern/circularPattern/slot）或未知 kind 的 relation 级拒绝；external mirror line 也归此族 |
| `sketch/relation-invalid` | parser + expansion | 形状/账本/实例键/轴非 line/轴在 seed/几何自重叠/重复 seed/生成物孤儿等结构性非法 |
| `sketch/relation-seed-missing` | parser + expansion | seed 或 mirror line 实体不存在 |
| `sketch/relation-seed-unsupported` | parser + expansion | external/偏斜 seed、annotation、非 point/line/circle/arc、external mirror line |
| `sketch/relation-cycle` | parser + expansion | seed/axis 为 `origin:"relation"`（nested/cycle 禁止） |
| `sketch/relation-limit` | parser + expansion | 关系数/seed/实例/生成实体/顶点/约束超硬上限 |
| `sketch/relation-regeneration-failed` | expansion | 退化 seed/非有限反射（保留给 materializer 展开失败） |
| `sketch/relation-owned-edit` | design parser | 账本列出的约束不是 `origin:"constructor"`；未来直改 relation-owned 约束的稳定码 |
| `sketch/relation-skipped-reference` | 仅词表（本切片无生产者） | 下游引用 skipped/越界实例的失效码（输出/Region 切片） |
| `sketch/relation-disabled` | 仅词表（本切片无生产者） | relation flag off 的稳定拒绝码（后端/CCB 接线） |

### 2.2 RPC parser（`RpcV2FieldErrorCode`）

| code | 含义 |
|---|---|
| `rpc-v2/unsupported-relation-kind` | 预留 kind/external mirror line 的 wire 形状拒绝 |
| `rpc-v2/invalid-sketch-edit-op` | seed 空/重复/超限、instanceIndex 越界、参数 kind 错配、形状非法 |
| `rpc-v2/invalid-id` | 非 canonical relationId/seedEntityId |
| `rpc-v2/unknown-key` | op/parameters/mirrorLine 额外字段 |
| `rpc-v2/duplicate-op-id` / `rpc-v2/duplicate-draft-key` | 批内重复 |

失败分支不携带 revision/idMap；错误定位 `opIndex/opId/path`（RPC 结果形状）。

### 2.3 硬上限（草案值，CCB/Owner 定产品值；不得 raise without contract change）

`SKETCH_RELATION_MAX_PER_DEFINITION=256`、`MAX_INSTANCES=1000`、
`MAX_GENERATED_ENTITIES=1000`、`MAX_GENERATED_VERTICES=1000`、
`MAX_GENERATED_CONSTRAINTS=1000`、`MAX_REFERENCED_SEEDS=256`、
`MAX_NAME_LENGTH=200`、几何 epsilon `1e-9`（设计期 2D 线性代数守卫，
不是显示/求解容差）。

---

## 3. 测试与构建（实际命令与计数）

工作树分支 `stage0b-gate-only-20261202`；Windows + `corepack pnpm@10`。
基线（改动前）实测：shared **68 files / 2370 tests PASS**。

| 命令（`luban-cad/packages/shared`） | 结果 |
|---|---|
| `corepack pnpm@10 run build`（tsc） | **PASS** |
| `corepack pnpm@10 run test`（tsc test + vitest 全量） | **70 files / 2407 tests PASS**（+2 files/+37 tests，无既有回归） |
| `corepack pnpm@10 exec vitest run src/modeling/sketch-relations.test.ts src/rpc/sketch-v2-relations-rpc.test.ts` | **37/37 PASS**（modeling 26 / RPC 11） |
| `corepack pnpm@10 exec eslint`（新增 relation 模块/测试 + `sketch-ir.ts` + `LubanFeatureRpcInterface.ts`） | **PASS** |

新增测试覆盖：
- parser：round-trip/cold、缺省 vs `[]` canonical 等价、designHash 随
  name/state 变化、unknown key、重复 relation id、instanceKey/index/state、
  nested seed、孤儿生成实体、非 relation origin、非 constructor 生成约束、
  账本外生成顶点、unsupported kind、external axis、不支持的 seed kind、
  annotation seed、非 canonical ID、重复生成 ID、稀疏数组、seed 超限、
  Mirror 非空 shared 列表、v1 dual-read 拒收。
- expansion：line/point/circle/arc 反射坐标（含斜轴 point/arc 与端点身份映射）、
  arc 角映射、仅内部约束复制、生成键/binding 映射、确定性/无突变、
  skipped/tombstoned 零展开、missing relation、unsupported kind、
  nested/external/非 line/轴在 seed、轴上 seed、精确自重叠、重复 seed/实例形状。
- RPC：create/update/delete/skip 形状、idMap kind relation、草案错误码 result、
  unknown key（op/参数/mirror line）、预留 kind、external axis、空/重复/
  非 canonical/超限 seed、非 canonical relationId、instanceIndex 越界、
  duplicate opId/draftKey、未知 op。

> 测试为 shared 纯契约/纯函数；无 RPC handler、无 StandaloneDb/私有 materializer、
> 无真栈 e2e。不得据此宣称 relation 产品可用或 Onshape 1:1。

---

## 4. 冻结 / bundle（实际结果）

| 命令（仓根） | 结果 |
|---|---|
| `node scripts/check-modeling-freeze.mjs --update` | 已更新 `docs/architecture/modeling-contract-freeze.json`（37 modules，含 `sketch-relations.ts`；hash `sha256:508a0771e35e...`） |
| `node scripts/check-modeling-freeze.mjs` | **OK**（`sha256:508a0771e35e...`） |
| `node scripts/check-contract-freeze.mjs --update` | 已更新 `docs/architecture/contract-freeze.json`（`LubanFeatureRpcInterface` **1.90.0**，hash `sha256:1532c2a4b5f8...`；note 追加关系 RPC 范围） |
| `node scripts/check-contract-freeze.mjs` | **OK**（1.90.0） |
| `node scripts/check-rpc-validator-freeze.mjs --update` | 已更新 `docs/architecture/rpc-validator-freeze.json`（hash `sha256:1e6d49724aac...`；note 追加关系 parser） |
| `node scripts/check-rpc-validator-freeze.mjs` | **OK** |
| `node scripts/generate-contract-bundle.mjs` + `node scripts/check-contract-bundle.mjs --mode ci` | **OK**（RPC 1.90.0；modeling `sha256:508a0771e35e...`；工作树 dirty 警告，仅 release 模式拒绝） |

不变量：`interfaceVersion` 保持 **1.90.0**（未发布列车；CCB 未签；本切片没有
bump，也没有新增 RPC 方法）。`paramsVersion`/`requestVersion` 保持 2。
本次未编辑 `docs/README.md`、checkpoint/plan/cutover/CCB 文档或
`docs/architecture/INTERFACE-FREEZE-MATRIX.md`（矩阵行留 CCB/主线更新）。

注意：工作树本身已有其它并行切片的未提交改动；`--update` 反映的是**实际**
工作树契约表面（包括那些切片），不是本切片单独新增的全部内容。全量
`eslint src/rpc/v2-fields.ts` 仍报告 2 个先前未提交 `createSketchV2` 平面
parser 的 `Math.hypot` `no-restricted-properties` 错误（非本切片引入；未改
该代码，未加 suppression）。

---

## 5. 仍开放 / 非本切片

1. **私有 materializer / 持久化（默认 off）**：`applySketchEdit` 批内
   create/update/delete/skip relation、relationId/生成 ID 分配、idMap
   `kind:"relation"`、design JSON/designHash/revision/CommandJournal 投影；
   本切片只冻结形状与纯计划。
2. **求解器/IR**：`SolverNeutralSketchIR` 不变；IR builder 的 active 集过滤
   （skipped/越界/tombstoned 排除）、post-solve projection / solver 级关系
   能力未实现；Mirror 可选 `symmetric` 生成约束待 SK-E07。
3. **输出/Region**：只有 active 生成实体参与 profile/Region；skip/越界
   exclusion、`RegionRefV2` pin 失效/重解析未实现；`relation-skipped-reference`
   仅为保留码。
4. **Web/UI**：无工具/gizmo/选择/装饰件/预览接线；无 `Edit pattern`、Delete→skip、
   relation 编辑入口。
5. **其它 kind**：`linearPattern`/`circularPattern`/`slot` 仅类型预留；
   `slot` 的 width binding/cap/多链、`transformEntities` 一次性 op 未实现。
6. **身份/账本**：I1（instanceKey 逻辑键 + 生成实体 StableId）仍是推荐；I2
   （`SketchRelationInstanceId`/Naming/PersistentRef）未采用；实例/生成物的
   lineage/tombstone/retiredUndo 由私有 Naming/生命周期实现。
7. **复制规则**：本切片按 v1 口径“全部 seed 内部约束/尺寸原样复制”；方向敏感
   约束（horizontal/vertical 等）在斜轴镜像后的求解语义、外部/文本/图像引用、
   驱动/从动尺寸、实例上再约束均待 SK-E07/E08 live。
8. **自交检测**：仅轴重合/精确几何重合；一般 2D 曲线求交/部分重叠/多 seed
   互相交叉未做。
9. **ccb/启用/发布**：新失败码、上限值、`editRelations`/`origin:"relation"`/
   RPC op 集、Naming kind、flag 名/默认值、shared→backend→web 配对发布均未
   签字；`SK-E07/E08/E09/SK-C21` 仍 `not-collected`，`accepted=0`；Gate/Stage/
   能力账本/release 不变。

---

## 6. 本切片改动文件

- `luban-cad/packages/shared/src/modeling/sketch-relations.ts`（新增）
- `luban-cad/packages/shared/src/modeling/sketch-relations.test.ts`（新增）
- `luban-cad/packages/shared/src/rpc/sketch-v2-relations-rpc.test.ts`（新增）
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
  （`origin:"relation"`、`editRelations`、strict parser 集成、诊断码）
- `luban-cad/packages/shared/src/modeling/index.ts`（导出）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （relation op/idMap kind/错误码；`interfaceVersion` 1.90.0 不变）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`（relation strict parser）
- `luban-cad/packages/shared/tsconfig.test.json`（纳入新增测试类型检查）
- `docs/architecture/modeling-contract-freeze.json`（`--update`）
- `docs/architecture/contract-freeze.json`（`--update` + note）
- `docs/architecture/rpc-validator-freeze.json`（`--update` + note）
- `docs/contracts/contract-bundle.json`（重新生成）
- 本证据文件

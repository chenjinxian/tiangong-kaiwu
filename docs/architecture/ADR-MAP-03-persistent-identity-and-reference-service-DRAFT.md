# ADR-MAP-03：持久身份与引用服务（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，MAP-D2/D5/D17）、
> `MAP-AG0-DECISION-PACKET-2026-12.md`（C-1）、ADR-G2-07（K1 plan A 修订）、
> ADR-G2-02（输出/拓扑/选择）、ADR-MAP-01/02、
> `W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md`、
> `ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md`。
> 影响面：shared 身份/引用 DTO、Sketch/Region/Topology/Body/Part/Mate 身份、
> FeatureOp params 中的全部引用字段、迁移/dual-read、下游消费方（特征/装配/
  BOM/导出/AI）。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **W4 真实集成已复现 11 类静默改指风险**：面积翻转、删除 loop、split/merge、
   boolean/revolve、hole point ID 复用、跨草图 `endVertexRef`；多数场景 status 0，
   少数 status 1 但旧几何仍可读/延迟发现。实体集签名在“整圆+弦”碰撞；
   fragment+方向在“对称圆+三次 spline”仍碰撞。
2. **K1 plan A（ADR-G2-07）已有 additive stableId + 持久 regionId +
   `RegionRef{sketchId, signature, regionId?, paramsVersion}` + 签名精确 resolver
   + fail-closed**。本 ADR 的增量不是“从无到有造 ID”，而是把身份的**所有权与
   生命周期规则**交给持久命名服务，签名只作 matcher；K1 的签名碰撞不能靠
   out-of-full 永久豁免，且命名服务要覆盖 region 之外的 topology/body/part/mate。
3. **草图实体/约束是 per-sketch 局部整数 ID**（前端 `max(id)+1`，删除最高 ID
   可复用）；region 是面积降序数组下标，无 `regionId`/revision/loop role/方向。
4. **`LubanTopologyId` 只有 `{nodeId, entityId}`**；BodySolid ECInstanceId 在单
   文档冷开/undo 内相对稳定，但不是跨 copy/fork/assembly 的语义 body/part/output
   身份。ACIS FaceId 是内核操作命名空间，不是 feature/version 稳定身份。
5. **`Feature.stableId` 1.0.3 是 feature-only**，未成为 FeatureOp/树默认身份，
   也不解决 sketch/region 身份。
6. **规格的 `MateConnectorRef={id}`、`SketchRegionRef={sketchId,regionIndex}`、
   `PartRef=BodyRef` 都是裸 id/下标**，不能照搬；15+ Part Studio 接口消费
   MateConnectorRef，身份后补=二次迁移。
7. **Owner 已批准 MAP-D2 升级 B（C-1）**：持久命名服务 + 签名仅 matcher。
   本 ADR 是该决定的契约落笔，**修订 ADR-G2-07 的身份模型部分**（其余 K1
   resolver/preflight 语义保留）。

## 2. 决策

### 2.1 身份总原则

- **每个持久引用都是一个 name，不是位置**：禁止局部 int、数组下标、面积/
  质心顺序、裸内核 handle、裸 `{nodeId,entityId}`、ECInstanceId 作为新写入的
  设计引用。ECInstanceId 仅是 BIS 存储句柄。
- **ID 不透明、文档作用域、永不复用**：删除即 tombstone；复制/镜像/导入/
  fork 重生成或显式维护映射；undo 恢复原 ID。
- **签名只做 matcher，不做身份**：RegionSignature（fragment/方向/loop role/
  构造排除）仅用于在命名服务内辅助解析/校验；签名碰撞必须 fail-closed，不得
  回退到 area/index/centroid。
- **跨域一致**：sketch/topology/body/part/mate/occurrence/config 共用同一套
  命名与解析服务，不得每域各造一套。

### 2.2 身份域与类型

| 域 | 类型 | 说明 |
|---|---|---|
| 草图 | `SketchId`、`SketchRevision` | 草图身份与其求值版本 |
| 草图实体 | `SketchEntityId` | 13 类实体；不透明、文档内唯一 |
| 草图子实体 | `SketchVertexId` | 端点/圆心/矩形角点/正多边形顶点/Bezier 控制点/拟合样条插值点；`void` 构造函数也必须分配 |
| 草图曲线 | `SketchCurveId` | 实体的几何曲线身份（供 region/投影/约束引用） |
| 约束 | `SketchConstraintId` | 绑定只经 `(id, role)`；含 origin/group 来源 |
| 区域 | `SketchRegionId` + `RegionSignature` | RegionId 由命名服务分配并持久；签名仅 matcher |
| 模型拓扑 | `TopologyRef` | `{scope: RefScope, body, kind, persistentId, validity, cardinality}`；kind=face/edge/vertex |
| 输出 | `OutputRef` | `{scope: RefScope, featureId, portId, outputRevision, bodySetId?, kind}`；kind=body/sheet/wire/curve/point/plane/mateConnector/composite |
| 体/件 | `BodyId`、`PartId`、`BodySet` | `PartRef` 不得等同 `BodyRef`；composite part 独立 PartId |
| 特征实例 | `FeatureInstanceId` + `FeatureInstancePath` | pattern/mirror reapply 的实例：FeatureInstanceId 在创建时分配并持久；instanceIndex 仅作非身份元数据 |
| 装配 | `OccurrencePath` | 实例在装配树中的路径 |
| Mate | `MateConnectorRef` | 一等输出实体：`OutputRef + BodyId + owner/attachTo query lineage` |
| 配置/文档 | `ConfigContext`、`DocumentRef`、`WorkspaceRef`、`VersionRef` | 版本 pin 精确，禁止 head fallback |

**统一引用作用域 `RefScope`**（所有引用类型的公共字段，或显式继承规则）：

```ts
RefScope {
  documentRef,      // 文档身份
  workspaceRef,     // typed tab / scope
  versionRef,       // 精确 changeset/version；禁止 head fallback
  configContext     // 配置上下文；无 active config 时显式标记 default
}
```

- **每个持久引用都必须能解析到 `RefScope`**：`RegionRef`、`OutputRef`、
  `TopologyRef`、`MateConnectorRef` 都含 scope（或明确的“继承所在文档/tab/
  version/config”的规则）。跨文档持久化**禁止**出现无 scope 或含糊 scope 的
  引用；同文档继承必须写成规则，不得默认猜测。
- 约束/尺寸绑定：任何约束/尺寸对草图子实体的引用必须是
  `(SketchVertexId, role)`（role=start/end/center/vertex[i]/controlPoint[i]/
  fitPoint[i]/handle[i]）。**禁止在求解时 nearest-point 重绑**（见 ADR-MAP-05）。

### 2.3 ID 分配与派生

- **命名服务统一分配**：ID 由文档级命名服务分配并持久；格式不透明（GUID
  或等价），不携带几何/面积/顺序含义。
- **输出/实例身份在创建时分配并持久（禁止位置派生）**：`OutputRef`/`BodyId`/
  `FeatureInstanceId` 在创建时分配持久 ID，并记录 lineage（originFeatureId/
  originGeometryOpId/port）。**`creationOrdinal`、`instanceIndex` 只作非身份
  元数据**——历史重排、feature 实现变化、pattern 重排/数量变化、配置变化都
  不得改变或转移这些持久身份。**逻辑输出身份与 `outputRevision` 分离**：
  同一逻辑输出可产生多个 revision，身份不随重算改变。
- **修改保留、消费退休**：body 被 modify 保留 BodyId；被 consume/delete
  tombstone；split 产生新 BodyId 并记录 `splitOf` lineage；merge 保留目标
  BodyId 并记录 `mergedFrom`；pattern/mirror 生成实例派生 BodyId +
  `FeatureInstanceId`。
- **copy/fork/import**：重生成平台 ID 并维护 `sourceId→newId` 映射；
  导入体 `origin:"imported"` provenance 全链贯通；re-import 驱动稳定 ID remap。
- **restore 语义（区分两种）**：
  - **in-place / 版本 restore（回到历史某点）**：**保留 ID 与 tombstone**，
    内部与被 pin 的外部引用不变；
  - **restore-as-copy（恢复为新文档）**：等同 fork/copy，重生成 ID + 显式
    映射 + 新 `DocumentRef`。
  **undo** 恢复原 ID（与 in-place restore 一致）。
- **Derived/跨上下文**：`opMergeContexts` + `trackThroughMerge` 是 Derived 与
  装配插入共用的跨上下文身份映射机制，归 WP-04A/12B 实现。

### 2.4 解析与失效

- 引用保存 `QuerySpec`（设计意图）+ 可选编译后的 `PersistentRef[]`；解析在
  明确的 `{changesetId, journalSeq, sessionId, branchId}` + config 上进行。
- 解析结果四态（与 K1 的 `0=missing, >1=ambiguous` 语义一致并细分原因）：
  - **resolved**：恰好 1 个目标；
  - **stale**：目标缺失/已删除（0 个，reason=`missing|deleted`），或目标存在
    但 revision 不匹配（reason=`revision`）；
  - **ambiguous**：>1 个候选（签名碰撞/重复/映射歧义）；
  - **unsupported**：该引用类型/内核暂不支持。
- **一律 fail-closed**：ambiguous/stale/unsupported 不得静默改指、不得回退到
  area/index/centroid/nearest；返回结构化错误并保留 last-healthy 但阻断下游
  （BOM/导出/装配/AI）。
- **cardinality 规则**：face/edge/vertex 0/1/>1 都必须显式处理；`FacesFromId`
  返回 0 或 >1 时 fail-closed，不得任选。
- **顶点**：要么稳定，要么显式 `unsupported`；不得假装稳定。

### 2.5 Region 身份（K1 修订）

- **extractor/application 拥有 sketch loop/region 身份**；kernel 只拥有
  B-rep face/edge 身份；kernel FaceId 不得用作 sketch region ID，extractor
  signature 不得持久化为 B-rep face ref。
- `SketchRegionDto` 增加 `regionId`、主 `signature`、`identityState`。
  主签名 = outer + 每个 hole 的 canonical token set（source stableId +
  traversal direction sign + loop role + 构造排除）；**不含** area/centroid/
  boundary anchor/region ordinal/fragment count。
- `RegionRef{scope: RefScope, sketchId, regionId, signature?, paramsVersion}`：
  **新写入必须带 `regionId`**（取代裸 `regions:number[]`/`regionIndex`）。
  `regionId?` 可选的形式**只允许出现在 legacy DTO**（旧文档），与新写入 DTO
  分开，避免新写退回 signature-only。
- **ID-first 解析**：先按 `regionId` 解析到唯一 region，再用 `signature` 做
  **一致性校验**（ID 指向的 region 其签名应与记录一致）；**不得**先按签名
  找候选再赋 ID。当 lineage 不明确（split/merge 历史不清）时，**禁止把已有
  `regionId` 重新指派给另一个 region**——宁可 fail-closed，也不能确定性地
  改指到错误 region。
- **命名服务负责 region 的 split/merge/delete/copy/inherit/rename 规则**；
  签名仅在这些规则内作 matcher/校验。对称/多交叉 spline 等签名碰撞场景：
  命名服务必须给出确定性的归属或 fail-closed，**不得**靠 out-of-full 永久豁免。
- **profile 提取语义**（构造排除、开闭曲线、自交、切向接合、嵌套/孔 loop、
  文字/图片 profile 资格、degenerate）是 RegionId 的前置规范，详见
  ADR-MAP-05（求解/输出）与 ADR-MAP-06（查询）；RegionId 只解决命名，
  不替代提取规范。
- **preflight**：应用拟议草图编辑 → 重新 extract → 解析所有依赖 RegionRef；
  只有唯一且身份不变才允许写入，否则零写并给结构化报告（保留 K1 语义）。

### 2.6 Mate connector 身份（MAP-D17）

- mate connector 是 **Part Studio 一等输出实体**：body kind = mateConnector
  的普通 feature 产出，身份 = `OutputRef + BodyId + owner/attachTo query
  lineage`。
- `owner`/`attachTo` 是 Query（op 规格 B.12），复用 QuerySpec（ADR-MAP-06），
  无新机制；它附着 owner 刚体进入装配，支持 realign/move/flip。
- **身份必须在 AG1/AG2 冻结**：15+ Part Studio 接口消费 `MateConnectorRef`
  （extrude direction/startOffset、revolve axis、hole positions、draft neutral
  plane、mirror plane、split tool、transform-by-mate-connectors、plane offset、
  flange endRef、circular pattern axis、trim_curve 等），不得等 AG6 再补。
- mates/`MateDefinition`/3D mate solver/Assembly UI 后置 AG6，**独立
  solver-neutral 3D 契约，绝不复用 2D 草图求解器**（见 ADR-MAP-12）。

### 2.7 Body/Part/BodySet 与 PartProperties

- `BodyId` 是几何体身份；`PartId` 是零件身份（可含 body-set/composite）。
  `PartRef` 与 `BodyRef` 分开；composite part 有独立 PartId。
- **PartProperties 记录绑定 PartId**（绝不绑 BodyRef/ECInstanceId）；材料 =
  版本化材料库引用（libraryId+version），不是字符串；属性 schema 版本化；
  pattern 属性复制（opPattern `copyPropertiesAndAttributes` 默认 true）经
  `FeatureInstancePath` 继承，实例级覆盖可寻址（详见 ADR-MAP-14）。

### 2.8 版本与配置

- 引用必须带 `document/workspace/version`；**禁止 head fallback**。
- `VersionRef` pin 精确 changeset/version；read-only exact target。
- `ConfigContext` 进入引用解析/cache key；config 值是配置域事实，定义/规则是
  Part Studio 事实（见 ADR-MAP-13）。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 局部 int / 面积下标 / 裸内核 handle / ECInstanceId | 拒绝 | W4 已证静默改指；跨 copy/fork/assembly 语义不稳定 |
| K1 plan A（additive stableId + regionId + 签名精确 resolver） | 作为迁移基础保留 | 已有稳定 ID 与 fail-closed resolver，但签名碰撞与命名生命周期未覆盖 |
| **持久命名服务 + 签名仅 matcher（本 ADR）** | **采用** | 统一身份所有权/生命周期；region/topology/body/part/mate 全覆盖；碰撞可确定性归属或 fail-closed |
| kernel FaceId 当 region/topology ID | 拒绝 | FaceId 是内核操作命名空间，split/boolean 会 multi-hit/改指 |
| content hash 当输出身份 | 拒绝 | hash 随 config/kernel/seed 变化，不是逻辑输出身份 |

## 4. 后果

### 正面
- 0 silent retarget 成为可执行不变量；下游/装配/AI 有统一身份地基。
- 复制/镜像/导入/fork/pattern 有确定性身份与 lineage；re-import 可 remap。
- mate connector 身份前置，避免 15+ 接口二次迁移。
- 签名碰撞不再被 out-of-full 永久豁免，产品有确定归属或显式 fail-closed。

### 负面/风险
- 命名服务是新核心组件，需覆盖 split/merge/pattern/copy/fork 全生命周期；
  规则不全就是新的静默改指源。
- 旧文档的局部 int/area index 只能唯一映射才迁移，否则 legacy-unresolved +
  重选；迁移期有重选成本。
- Region 提取语义必须先于命名稳定，否则 ID 会稳定地指向错误 profile。

## 5. 迁移与回滚

1. **dual-read**：旧局部 int/area index 只读映射；新写只用稳定 ID。
2. **唯一映射才迁移**：旧引用在草图未破坏性变化时映射到稳定 ID；否则
   `legacy-unresolved` + 要求重选；旧特征保留旧几何但 status=1，不静默重选。
3. **K1 兼容**：保留 K1 的 stableId/regionId/RegionRef/resolver/preflight；
   命名服务接管其分配与生命周期；签名继续作 matcher。
4. **ECInstanceId**：旧裸 `{nodeId,entityId}` 只读双读；新写带完整
   document/workspace/version/body/kind。
5. **回滚（按域限定，不得超出 K1 覆盖）**：K1 plan A 只覆盖 sketch entity/
   constraint/region 身份与 topology guard，**不覆盖** body/part/mate/occurrence。
   因此：
   - **sketch/region 域**：可退回 K1 plan A（仍 fail-closed），但退回也必须显式
     修订 ADR-G2-07，不得静默恢复 signature-only 引用；这些引用 dual-read。
   - **body/part/mate/occurrence 域**：**没有 K1 可退**，只能 **read-only 写冻结**
     （停止新写、保留只读），或做**经过测试的 down-migration/remap**（带备份/
     checkpoint/回滚与停止判据）。不得声称“退回 K1”就能回滚这些域。
6. 迁移期禁止新 feature family；禁止冻结 manifest/schema/ports。

## 6. 验收

- **AT-01 identity torture**：W4 12/12 + 新 circle/chord、symmetric spline、
  split/merge、ID reuse、cross-sketch、cold-open/undo；**0 silent retarget**；
  ambiguous/stale/unsupported 全部 fail-closed。
- **AT-02 RegionRef**：exact resolve；0/1/>1 规则；legacy 迁移唯一或
  unresolved；无 area/index/centroid fallback。
- **AT-10 topology/kernel**：face/edge/vertex 0/1/>1；split/merge/boolean/
  reorder；ACIS legacy/unknown tag fail-closed。
- **AT-21 mate connector**：mate connector feature → typed port 输出；
  MateConnectorRef 跨 rebuild/undo/cold-open/copy 精确或 fail-closed；
  ≥3 消费接口（mirror plane、pattern axis、extrude direction）round-trip。
- **body/part**：copy/fork/restore/pattern/split/merge 的 BodyId/PartId/lineage
  正确；`PartRef` ≠ `BodyRef`；composite part 独立身份。
- **pattern/mirror reapply**：`FeatureInstanceId` 持久且 instanceIndex 仅作非身份
  元数据；属性复制不静默丢失。
- 以上进 `scripts/map-harness/corpus/{identity,mate,bodyset}`，状态从
  not-run 变为可执行后有独立复核。

## 7. 不宣称

- 不宣称命名服务/RegionRef/TopologyRef 已实现；不宣称 0 silent retarget 已
  通过（当前 harness 全部 not-run）；
- 不宣称 mate/mate solver/Assembly/PMI 已实现；
- 不宣称 Stage 1/G0/G1 关闭；不改变 Stage 0b 前提与 D27/N9-04 非快照读范围；
- 不宣称本 ADR 的签字产生独立 ARB/Legal 意见；许可项保持 blocked。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |

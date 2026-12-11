# ADR-MAP-16：Feature RPC v2 additive fields（DRAFT）

> 状态：**DRAFT / Proposed — Owner 未签（TBD）；ARB 未签（TBD）；不是 AIRR 批准、
> 不是格式冻结、不是 backend/RPC 接线、不是产品实现、不是发布/Gate 证据。**
> 日期：2026-12-07（**R1-FIX 同日**：关闭 R1-REVIEW 的 3 P1 + 关键 P2；不改变
> DRAFT/未签状态，不宣称接线/发布/Gate。）
> 关联：ADR-MAP-03（持久身份与引用服务）、ADR-MAP-04（参数/单位/表达式/公差）、
> ADR-MAP-05（草图域与求解器中立契约）、ADR-MAP-06（Query/Selection 代数）、
> ADR-MAP-08（有序历史）、`AG1-B0-NAMING-SCHEMA-MIGRATION-2026-12-06.md`（G-01..G-06）、
> `AG1-B0-PARAMS-SCHEMA-ADR-0020-2026-12-06.md`（P-4 双层 `paramsVersion`）、
> `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`（`SketchDefinitionV2`/`SketchRevision`）、
> `AG1-CONTRACT-HARDENING-2026-12-06.md`（CC-1/CC-5）、
> `BACKEND-CONTRACT-HANDOFF-2026-12-06.md`、`INTERFACE-FREEZE-MATRIX.md`、
> `AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md`（Q-7）。
> 影响面：`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` 的现有
> Feature RPC DTO；shared 冻结清单/contract bundle/capability ledger；backend/web 的
> 配对发布门。**只使用公开/脱敏信息；不含私有仓路径、源码、密钥或 native 证据。**
> 现行状态不变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动；无 release；Legal 保持 blocked。**
>
> **2026-12-08 修订（ADR-MAP-17 Q7-A）**：ADR-MAP-17 已由 Owner-acting ARB
> 2026-12-08 签核，唯一新增只读 `resolveQuerySpec(iModelKey, request, sessionId)`；
> 本 ADR 中“`resolveQuerySpec` 未获批准/不新增”的表述仅代表当时状态，现由
> ADR-MAP-17 的单方法决定替代。其余非目标不变；本节为修订记录，不重写历史结论。

---

## 1. 背景与当前事实

1. `LubanFeatureRpcInterface` **1.87.0** 已冻结（`contract-freeze.json`），是唯一参数化
   建模写入口（P0-05）。其 DTO 仍主要暴露 legacy 句柄：
   - `FeatureTreeEntry.id/stableId`：`stableId` 是 feature-only 的显式稳定 id，旧 1.0.2
     仅回退 BIS FederationGuid；没有 canonical `FeatureInstanceId` / `paramsVersion`。
   - `BodyRef { bodyKey }` / `BodyInfo.bodyKey`：`bodyKey` 是 BodySolid ECInstanceId 存储
     句柄，不是跨 copy/fork/assembly 的语义身份；`BodyInfo` 没有 `PartId`。
   - `LubanTopologyId { nodeId, entityId }`：用于 `resolveFaceRef`/`resolveEdgeRef`、
     `FilletEdgeRef`、`ShellParams.faces`、`MoveFaceParams.faces`、`DraftParams.faces`、
     `MirrorParams.faceRef`、`ExtrudeParams.endFaceRef`、`FaceExtrudeParams.faceRef` 等。
   - `SketchRegionDto` 只有面积/环实体/采样点，没有 `regionId`；`SketchDto` 没有
     `paramsVersion`/`sketchRevision`/`designHash`。
2. shared modeling 已落地 canonical v2 契约（AG1 B1 shared-only 切片）：
   - `identity-v2.ts`：`PersistentRefV2`（14-kind ID-only，`refVersion:2` +
     fully-pinned `PersistedRefScope`）、`BodyIdRefV2`/`PartRefV2`/`RegionRefV2`/
     `FaceRefV2`/`EdgeRefV2`/`VertexRefV2`、`TopologyBinding`；
   - `params-envelope.ts`：`ParamsEnvelope`（`paramsVersion:2` + canonical
     `paramsDigest` = `sha256:<64 lowercase hex>` + `unknownKeyPolicy`）；
   - `sketch-ir.ts`：`SketchDefinitionV2`、`SketchRevision`、`designHash`、
     `classifySketchParamsVersion`（缺省 v1；2=v2；未知高版本 fail-closed）。
3. `AG1-B0-NAMING` §7 已登记 RPC 缺口 **G-01..G-06**：`featureInstanceId`/`paramsVersion`、
   `bodyId`、v2 topology ref、`regionId`、external ref v2、feature params 的 v2 ref 字段。
   该文档明确：RPC v2 字段与 legacy 字段并存，v2 写禁止旧句柄，版本 bump 以 CCB 为准
   （1.88.0 仅为占位）。
4. **`resolveQuerySpec` 未获批准**：`AG1-B0-QUERY` Q-7 仍是 B1 实施门——若新增该 RPC，
   必须先立实现级 ADR。本 ADR **不新增任何 RPC 方法**。
5. legacy `LubanRpcInterface` **1.1.0** 与 `LubanIpcInterface` **1.1.0** 是稳定公共面；
   本切片不触碰。
6. 版本列车现状：shared 源码/RPC 为 1.87.0；本地 artifact 记录 1.86.0；已发布 artifact
   为 1.85.0。发布前必须重建产物到源码版本并在 provenance 记录同一 bundle（见
   `BACKEND-CONTRACT-HANDOFF` §2.1）。

## 2. 决策

### 2.1 总原则

- **只做现有 Feature RPC DTO 的 additive optional v2 字段**：不新增方法、不改方法签名/
  返回类型、不改现有字段的必填性与语义；缺省 = 旧载荷逐字兼容。
- **复用 canonical shared modeling 类型**：v2 字段直接引用 `identity.ts`/
  `identity-v2.ts` 的 `BodyId`/`PartId`/`RegionId`/`FeatureInstanceId`/`FaceRefV2`/
  `EdgeRefV2`；**不定义第二套 DTO/并行引用形状**。
- **legacy 与 v2 并存、双读、fail-closed**：旧字段保留；v2 字段在场时以 v2 为准；
  失效/歧义必须结构化失败（`stale`/`ambiguous`/`unsupported`），不得静默回退到
  `bodyKey`/`{nodeId,entityId}`/面积下标/最近匹配。
- **不做格式冻结**：本 ADR 的字段形状是 R1 契约切片；B0 的 P-2..P-8、N-4 schema/迁移、
  Q-7、N-5 跨文档等仍为 B1 实施门。
- **不是第二套模型 API**：v2 字段只扩展既有 FeatureOp/读面 DTO；backend handler、
  QueryEngine、GS、BIS/schema 写入与 web 消费均不在本 ADR 授权范围。

### 2.2 字段清单（R1 范围）

所有字段均为 optional；缺省时 JSON 不出现该键，旧后端/旧客户端载荷逐字兼容。

| DTO | 新增字段 | canonical 类型 | 语义 |
|---|---|---|---|
| `FeatureTreeEntry` | `featureInstanceId?` | `FeatureInstanceId` | v2 持久特征身份；不是 `id`/`stableId` 的别名，copy/fork/pattern 后不复用 |
| `FeatureTreeEntry` | `refVersion?` | `2` | v2 identity 判别；与 `featureInstanceId` 成对 |
| `FeatureTreeEntry` | `paramsVersion?` | `1 \| 2` | 行级 params 代际；缺省=旧内联 v1 |
| `FeatureTreeEntry` | `paramsDigest?` | `string`（`sha256:<64 lowercase hex>`） | canonical ParamsEnvelope digest；仅 `paramsVersion=2` 时出现 |
| `FeatureOp.insertFeature` / `updateParams` | `paramsVersion?` / `paramsDigest?` | `1 \| 2` / canonical digest | 写者声明的行级代际与 digest；缺省=旧写路径；backend 写入门禁须复验/拒收不匹配 |
| `BodyRef` | `bodyId?` / `refVersion?` | `BodyId` / `2` | v2 body 身份；`refVersion:2` 时 `bodyId` 权威，`bodyKey` 仅过渡期 legacy 定位句柄 |
| `BodyInfo` | `bodyId?` / `partId?` / `refVersion?` | `BodyId` / `PartId` / `2` | v2 body/part 读面身份；`PartRef` ≠ `BodyRef`；composite part 使用独立 `PartId` |
| `SketchDto` | `paramsVersion?` / `sketchRevision?` / `designHash?` | `1 \| 2` / `number` / `string` | v2 草图设计代际/revision/设计 hash（MS 产出，非空 opaque） |
| `SketchSummaryDto` | `paramsVersion?` / `sketchRevision?` | `1 \| 2` / `number` | 列表读面的 v2 代际/revision |
| `SketchRegionDto` | `regionId?` / `signature?` / `sketchRevision?` / `paramsVersion?` | `RegionId` / `string` / `number` / `1 \| 2` | v2 region 身份；`signature` 只作 ID 命中后的 matcher，不做候选搜索 |
| `FilletEdgeRef` | `edgeRefV2?` | `EdgeRefV2` | v2 边身份（ID-only + fully-pinned scope；bodyId 在内） |
| `ShellParams` | `faceRefsV2?` | `FaceRefV2[]` | 与 `faces` 等长、同序 |
| `MoveFaceParams` | `faceRefsV2?` | `FaceRefV2[]` | 与 `faces` 等长、同序 |
| `DraftParams` | `faceRefsV2?` / `neutralFaceRefV2?` | `FaceRefV2[]` / `FaceRefV2` | 面集与中性面的 v2 身份 |
| `MirrorParams` | `faceRefV2?` | `FaceRefV2` | 镜像平面来源；与 `plane`/`planeLine`/`faceRef` 同属「恰一」约束 |
| `ExtrudeParams` | `endFaceRefV2?` | `FaceRefV2` | 仅 `endBound="upToSurface"` 合法 |
| `FaceExtrudeParams` | `faceRefV2?` | `FaceRefV2` | 轮廓面的 v2 身份 |

**命名约定**：拓扑 v2 字段统一使用 `*V2` 后缀（`edgeRefV2`/`faceRefV2`/`faceRefsV2`/
`neutralFaceRefV2`/`endFaceRefV2`），避免与 legacy 同名字段混淆；**禁止同名改形**。
`FaceRefV2`/`EdgeRefV2` 是 B1-NAMING 决定的唯一 ID-only 拓扑身份载体；本 ADR **不新增
第二个 `TopologyRef` 身份形状**（`TopologyBinding` 仍是 bindingKey→persistentId 的桥）。

### 2.3 运行时不变量（backend 接线时必须实现）

1. **成对性**：`refVersion:2` 必须与 `featureInstanceId`/`bodyId` 成对；`paramsDigest`
   仅在 `paramsVersion=2` 合法。缺省任一 = legacy 读路径，不得按 v2 猜测。
2. **v2 优先、无静默回退**：v2 字段在场时以 v2 解析；v2 解析失败（missing/ambiguous/
   unsupported/stale）不得回退到 `bodyKey`/`{nodeId,entityId}`/面积下标/nearest。
3. **`FaceRefV2[]` 对齐**：`faceRefsV2` 与 legacy `faces` 等长同序；长度不匹配零写。
4. **ID-first**：`regionId`/`featureInstanceId`/`bodyId` 是唯一查找键；`signature`/
   `sketchRevision`/`outputRevision` 只作命中后的校验 pin。
5. **`stableId` 仍是 legacy**：`FeatureTreeEntry.stableId` 保持只读回退语义；
   `featureInstanceId` 是新写/投影的 canonical 身份。
6. **`BodyRef.bodyKey` 过渡**：本 additive 切片不把 `bodyKey` 改为可选（避免源码级
   破坏）；`refVersion:2` 时 backend 不得把 `bodyKey` 当身份。v2-only 写载荷与
   `bodyKey` 的最终去留属后续切片/后端写者门，不在本 ADR 宣称完成。
7. **sketch revision**：`sketchRevision` 为非负整数；`designHash` 非空；下游按 revision
   消费 `SketchOutput`，不读可变旧 solved 坐标。
8. **旧后端行为**：1.87 backend 不理解 v2 字段时由运行时握手拒绝 1.88 web（backend
   minor < frontend minor）；**不得 strip 后静默写 v1**（CC-1）。反向“1.88 backend
   对 1.87 web”握手会通过，必须由 §3 第 2 条应用层门（R2）阻止 v2 下发，不得依赖
   握手。
9. **projection adapter（R1-FIX 已关闭 R1 残余）**：`params-envelope.ts` 的
   `projectFeatureOp` 已将 `paramsVersion`/`paramsDigest` 纳入
   `RAW_OP_KEYS`，并校验：仅 `paramsVersion=2` 可投影、v1 声明 fail-closed、
   digest 必须是 canonical 形式且必须与 canonical params digest 相等、v1 不得
   携带 v2 digest。未知 op key 仍 `feature-op/unknown-key`。**projection adapter
   本身仍未接入 backend/RPC**；backend 接线必须调用该 adapter。
10. **R1-FIX P2 shared 校验入口**：新增 `src/rpc/v2-fields.ts`（经 `src/index.ts`
    导出）提供 `validateFeatureTreeEntryV2Fields`/`validateBodyRefV2Fields`/
    `validateBodyInfoV2Fields`/`validateSketchV2Fields`/
    `validateParamsDeclarationFields`/`validateFaceRefsV2Alignment`。backend 消费
    v2 字段前必须调用对应入口（canonical ID、`refVersion=2` 配对、
    `paramsVersion=3`/digest 无 version、非 canonical bodyId 等均稳定失败）。
    `faceRefsV2` 与 legacy `faces` 的**等长/同序（数组下标）/无重复/单一 scope**
    规则由 `validateFaceRefsV2Alignment` 固定；可选 `expectedScope` 供写者门使用。
    **本切片不接 backend、不替代 backend 的零写事务门。**

### 2.4 明确不做（非目标）

- **不新增 `resolveQuerySpec`**：Q-7 未批准；本 ADR 不提供该 RPC 或任何查询解析方法。
- 不新增/删除任何 RPC 方法，不改现有方法签名/返回类型/必填性。
- 不改 `LubanRpcInterface` **1.1.0**、不改 `LubanIpcInterface` **1.1.0**/channel。
- 不定义第二套 Feature DTO/并行 REST DTO/第二套拓扑身份。
- 不实现 backend handler、web 消费、BIS/schema 写入、迁移、QueryEngine/GS、
  solver worker 或真栈 e2e。
- 不把 v2 字段写成“已冻结/已接线/已发布”。
- `SketchExternalReferenceDto` v2 source / `OutputRef` companion / `historyPosition`/
  `rowId` / pattern-mirror source v2 refs **不在 R1 范围**（后续切片，见 ADR-MAP-03/06/08）。

### 2.5 备选方案

| 方案 | 结论 | 原因 |
|---|---|---|
| 新增 parallel `FeatureOpV2`/第二套 DTO | 拒绝 | 违反 P0-05/P0-07；造成双写/双读分叉 |
| 直接把 legacy 字段改形/改必填性 | 拒绝 | 源码级破坏 + 混合版本静默 strip 风险 |
| 新增 `resolveQuerySpec` 作为 v2 入口 | 拒绝（本 ADR） | Q-7 未批准；必须先立实现级 ADR |
| 仅文档登记、不改 RPC DTO | 拒绝 | backend/web 无法表达 canonical v2 身份，B1 无法推进 |
| **现有 DTO additive optional 字段（本 ADR）** | **采用** | 兼容旧载荷、可配对发布、可逐字段 fail-closed |

## 3. 版本策略

1. `LubanFeatureRpcInterface.interfaceVersion` **1.87.0 → 1.88.0**。握手语义以 iTwin
   `RpcInterface.isVersionCompatible(backend, frontend)` 为准（同 major 且 backend
   minor >= frontend minor）：**1.87 backend 不能服务 1.88 web**；但 **1.88 backend
   可以服务 1.87 web**（旧客户端）。不存在“1.87 backend + 1.88 web”窗口，但存在
   “1.88 backend + 1.87 web”窗口。
2. **R2 门：不得依赖握手拦截 v2 载荷下发**。由于 1.88 backend 与 1.87 web 握手通过，
   新 backend 可能向不识别 v2 字段的旧 web 下发 v2 载荷；旧 web 可能忽略/误读字段。
   backend 接线时必须实现**应用层显式版本能力门或等值 pin**：例如 web 显式声明可消费
   的 v2 capability/`paramsVersion`，backend 对未声明的客户端保持 v1 投影、不下发 v2
   字段；或按客户端声明做严格等值路由。该门属 **R2**，本 R1/R1-FIX 不实现、不宣称
   已保护。唯一由握手保证的方向是“旧 backend 1.87 不能服务新 web 1.88”。
3. **配对发布**：shared → backend → web 同一批次；PR 互相链接。backend 产物必须在
   provenance 记录与源码一致的 contract bundle；web 必须与 backend 同批。配对发布
   不能替代第 2 条应用层门。
4. `@luban-cad/shared` 包 semver 仍为 **1.0.0**；包 semver 与 `interfaceVersion` 是否
   对齐属 Owner 版本语义决策（`INTERFACE-FREEZE-MATRIX` §4.2 未决项），本 ADR 不擅自
   改 `package.json`。
5. **发布前 clean bundle**：发布候选必须在干净 commit 上重新生成
   `docs/contracts/contract-bundle.json`（`source.dirty=false`），并让
   `check-contract-bundle --mode release` PASS；dirty bundle（含本地 R1 工作树）
   一律不能作为 release 证据。
6. **冻结清单同 PR 更新**：`node scripts/check-contract-freeze.mjs --update` 只在本
   契约变更 PR 内运行；禁止单独 `--update` 掩盖未配对变更（P0-07）。

## 4. 兼容与回滚

- **Wire 兼容**：新字段是可省略的 JSON 键；旧载荷字节级不变（shared 测试锁定 legacy
  键集）。1.87 backend + 1.88 web 由握手拒绝；**1.88 backend + 1.87 web 握手通过**，
  必须由 §3 第 2 条应用层门（R2）阻止 v2 载荷下发，不得把“旧客户端不报错”当作兼容
  证明，也不得进入静默 strip/静默升级路径。
- **双读**：legacy 字段（`bodyKey`/`{nodeId,entityId}`/面积下标/`stableId`）继续只读；
  新写使用 v2 字段；不得双写两套事实。
- **回滚**：contract 层回退 `interfaceVersion` 与字段、重生成 freeze/bundle；
  本切片不写 BIS/schema，无数据迁移回滚。若 backend 已按 v2 写入后再回退，必须保留
  v2 只读/双读并 fail-closed，不得删除已持久化 ID/schema/记录。
- **失败语义**：v2 字段畸形、scope 不完整、digest 不匹配、revision stale、0/1/>1
  歧义 → 结构化错误 + 零写；不得回退到 nearest/area/index/取 first。

## 5. 测试与验收

### 5.1 本切片已执行（shared-only）

- `tsc` build PASS；`tsc -p tsconfig.test.json`（含 `expectTypeOf`）PASS；
  `eslint src/**/*.ts` 0 errors / 0 warnings。
- shared 全量测试：**47 test files / 1620 tests PASS**（R1 新增 9 个 v1.88 契约测试；
  R1-FIX 新增 32 个：opDsl v2 往返/负例 14、projectFeatureOp 声明 3、v2-fields
  校验入口 15；R2-WEB-FIX 另 +1，R1-FIX 时 1619）。
- 新增测试覆盖：
  - legacy DTO 键集不变（缺省不出现 v2 键）；
  - v2 字段 JSON 往返逐字；
  - `FeatureTreeEntry.featureInstanceId` 经 canonical `parseFeatureInstanceId`；
  - `paramsDigest` 经 canonical `parseParamsEnvelope`（正例 + digest 不匹配负例）；
  - `SketchRegionDto.regionId` / `SketchDto.paramsVersion` 经 `classifySketchParamsVersion`
    （1/2 接受、3 fail-closed）；
  - `FaceRefV2`/`EdgeRefV2` 经 `parsePersistentRefV2`（缺 `refVersion`/缺失完整 scope/
    混入 legacy `bodyKey` 三个负例均 fail-closed）。
  - R1-FIX：`opDsl` insertFeature/updateParams 的 `paramsVersion`/`paramsDigest`
    发射/解析往返 + 负例（version 3、digest 无 version、非 canonical digest、
    包装未知键）；`projectFeatureOp` 接受并复验声明；`src/rpc/v2-fields.ts`
    覆盖 `refVersion:3`、`paramsVersion:3`、digest 无 version、非 canonical bodyId、
    `faceRefsV2` 等长/同序/重复/scope 负例。
- `check-contract-freeze`、`check-modeling-freeze`、`check-contract-bundle --mode ci`
  与 capability ledger verify 均 PASS；`--mode release` 因工作树 dirty 预期 FAIL
  （R1-FIX 历史；DOCS-CLEAN3 clean bundle 下 ci/release 均 PASS）。

### 5.2 backend 接线后必须新增（B1 门，未执行）

- 每个 v2 字段至少一个正例 + 一个零写负例（stale/ambiguous/unsupported/digest mismatch/
  length mismatch/version mismatch）。
- 旧 1.87 backend 对新 1.88 web 的握手负例（唯一由握手保证的方向）；以及新 1.88
  backend 对旧 1.87 web 的应用层版本能力门负例（R2：不得下发 v2 载荷；握手本身会
  通过，不能作为负例）。
- StandaloneDb/真栈证据：rebuild/冷开/undo/copy/fork 后 v2 ID 精确或 fail-closed；
  读路径零 ID 分配、零迁移、零设计写。
- 不得用 shared reference runtime 或 jsdom-only 宣称完成（P1-06）。

## 6. 接口冻结与产物记录（2026-12-07 DOCS-CLEAN3 clean bundle 时点；R1/R1-FIX 值保留为历史）

| 产物 | 记录值 |
|---|---|
| `LubanFeatureRpcInterface.interfaceVersion` | **1.88.0** |
| Feature RPC sourceHash | `sha256:b284cad9e25915b3e31d6513786b2515f83242f41d4904ade1417009362a3064`（R1-FIX 仅改注释/未改导出面，**未变**） |
| `LubanRpcInterface` | **1.1.0**（sourceHash `sha256:f0992a0c…` **未变**） |
| `LubanIpcInterface` | **1.1.0**，channel `luban-ipc`（未变） |
| `docs/architecture/contract-freeze.json` | SHA-256 `sha256:e8379fed109d888ce7114a58b3e622c3728969a6a22bdca0b45fe7a4b622f350`（未变） |
| `docs/contracts/contract-bundle.json` | SHA-256 `sha256:15c234d96a0e3375cc9351ab97aab3703b1279f2dff5718ca13da17b9cd8e10b`（DOCS-CLEAN2/R1 clean 历史值 `745410db…`；R1-FIX 历史值 `37a9504c…`；R1 历史值 `8c59ff7e…`） |
| bundle source | `0e04e95dd70ecb47a0234929a05c6810c082dada`，`dirty=false`，`dirtyEntryCount=0`（2026-12-07 DOCS-CLEAN3 在 clean commit 上重生成；DOCS-CLEAN2/R1 历史 `36df28a2…`；R1-FIX 历史 `df1a8c8c…`/`dirtyEntryCount=25`） |
| bundle 模式 | `--mode ci` PASS；`--mode release` PASS（clean bundle；R1-FIX dirty 时 release 预期 FAIL 为历史） |
| modeling freeze | `modeling-contract/1`，33 modules，`sha256:35b19c432008b36a3934d56c3821a6d50086cffbb1cedd626fc735d780b4c07a`；manifest 文件 SHA-256 `248750806b5ca3e871cd056d0292f931b4fd1ecdd34dd2cb41e0654bc774d710`（R1 历史值 `c62d1a58…`/`db9f3537…`） |
| capability ledger | 文件 SHA-256 `sha256:7a2e856a731ffc37edcd1711292d776d07eeaf216537fbd1c38f87cecf78f9fd`；sourceHash `8145bb57f540b770163ce04893a66a9544be27a4c5981c97a425942a6d0d4282`；126 行（shared 1.88.0） |

> 上述 clean bundle 仍不是发布证据（已 push、未 release）。2026-12-07 DOCS-FINAL2
> 复核：branch HEAD=origin=06cb818307，bundle source `0e04e95d…` 在 origin 历史，
> `--mode ci`/`--mode release` 复跑 PASS；发布前须由 backend 产物 provenance 记录
> 同一 bundle；artifact 与 bundle
> 的 equality 仍须 backend 发布流水线完成。

## 7. 不宣称

- 不宣称 RPC 已完整接线/产品可用：R2-BACKEND（私有 backend，StandaloneDb-only，
  默认 off）与 R2-WEB（apps/web 只读消费，v2 编辑禁提交）仅为局部切片；
  FeatureService v2 持久化、BIS/schema 写入、迁移、QueryEngine/GS、solver、
  真栈 e2e 均未实现。
- 不宣称本 ADR 已获 Owner/ARB 批准或格式冻结；Owner 签字仍为 TBD。
- 不宣称 `resolveQuerySpec`、Q-7、N-4、Q-6、X-11、跨文档 N-5 已解决。
- 不宣称 1.88.0 已发布/已配对/已验证 artifact；clean bundle 已生成并 push、未 release；
  R2 局部切片未做配对发布/真栈。
- 不宣称 G0/G1/Stage 1/G2/G3 状态变化；不宣称 Legal/ACIS/TrueForm/STEP/healing/GPL
  许可状态变化。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | TBD | — | **未签（DRAFT）** |
| ARB | TBD | — | **未签（DRAFT）** |
| Legal（如涉及许可/分发） | — | — | 不适用/许可项仍 blocked |

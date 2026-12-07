# Backend 契约交接（2026-12-06，Proposed / Handoff）

> 状态：**Proposed handoff；主体 docs-only；2026-12-07 R2-BACKEND 追加了私有
> backend 的 handler 边界消费/门禁记录（默认 off、v2 写 fail-closed）；仍不是
> ADR/AIRR/Owner 批准、不是产品接线、不是生产/Gate/发布证据。**
> 目的：把 T1-AB/T1-AD 后的 shared 契约状态交给私有 backend 实现方，列明必须实现的
> 门禁、已批准但未格式冻结的格式项、P2 债务与验收要求。
> **不得据此宣称 backend 已接、RPC 已实现、生产可用或 Gate 通过。**
> **G0 NO-GO、G1 formal 0/15、Stage 1 未启动；Legal/许可仍 blocked。**
> **2026-12-07 clean bundle 更新（ADR-MAP-16 DRAFT）**：`LubanFeatureRpcInterface` 已 bump
> **1.88.0**（additive optional v2 字段；不改方法/不新增 `resolveQuerySpec`）；shared
> 基线 **47 test files/1620 tests**、modeling 34 files/1236 tests、modeling freeze
> 33 modules `35b19c43…`（manifest `24875080…`）；新增 `src/rpc/v2-fields.ts`
> shared 校验入口（backend 必须调用；canonical ID/refVersion/paramsVersion/
> digest 配对、faceRefsV2 等长/同序/重复/scope）；contract-freeze 文件
> `e8379fed…`（未变）；contract bundle 已在 clean commit `0e04e95d…` 上重生成
> `15c234d9…`（文件 SHA-256 `15c234d96a0e…`；`source=0e04e95d…`、
> `dirty=false`、`dirtyEntryCount=0`；`--mode ci`/`--mode release` 均 PASS；
> 2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）。
> 此前 DOCS-CLEAN2/R1 clean `36df28a2…`/`745410db…` 为历史。R1-FIX 工作树 dirty `37a9504c…`（`source=df1a8c8c…`、
> `dirty=true`、`dirtyEntryCount=25`）与 R1 历史值 46/1587、`c62d1a58…`、
> `8c59ff7e…` 保留为记录。**R1 时 backend/web 尚未接线；R2-BACKEND/R2-WEB 已
> 局部只读消费（默认 off/只读），仍非配对发布/真栈；iTwin 握手只保证 1.87 backend
> 不能服务 1.88 web，**1.88 backend 可以服务 1.87 web**，因此 v2 载荷下发必须由
> backend 接线的应用层显式版本能力门/等值 pin（R2 门）阻止，不得声称精确握手保护。**
> **2026-12-07 R2-BACKEND（私有 backend，StandaloneDb-only）**：backend handler
> 已消费 1.88 v2 字段——新增 `RPC_V2_FIELDS_MODE=off|shadow|enforce`（默认
> `off`）+ 客户端能力 pin（RPC invocation frontend interfaceVersion ≥1.88）；
> 输入走 shared `v2-fields`/canonical parser 校验，未知版本/digest 不匹配/
> faceRefsV2 不对齐/v1-v2 混写稳定拒收；v2 写在 off/shadow 与旧客户端
> fail-closed，enforce+1.88 校验通过后对未接持久化显式 unavailable（不 strip
> 写 v1）；读投影仅在 enforce+1.88 时输出 `FeatureTreeEntry.featureInstanceId/
> refVersion/paramsVersion/paramsDigest`、`BodyInfo.bodyId/partId`、sketch
> `paramsVersion/sketchRevision`（Naming ledger + ParamsEnvelope，ambiguous/
> corrupt fail-closed；默认 off 键集不变）。**2026-12-07 R2-BACKEND-FIX（私有
> backend，StandaloneDb-only）**：FeatureService/FeatureEngine 的 eval/冷重建/
> tree/active-config/update/preview 已按 `Feature.paramsVersion` 单权威读取
> ParamsEnvelope（缺失/腐坏/高版本/双权威 fail-closed；v1 updateParams 对 v2 行写
> envelope，不产生双权威；冷重建权威预检零写，不持久化 status=1）；客户端能力 pin
> 改为方法入口同步捕获（避免 await 后 `RpcInvocation.current` 并发误归属）；投影
> digest 不匹配不再是静默省略（非 config 投影结构化失败，active-config 生效行显式
> 降级并留痕）；Naming stableId 增加跨 owner/kind 唯一检查。**仍未接**：配对发布、
> 真栈 e2e、RPC `paramsVersion=2` 写路径（仍显式 unavailable）、topology/body v2
> 求值解析、sketch `designHash`/regionId 持久化、v2 写/编辑接线（web 只读消费另见
> Phase B R2-WEB）。**投影收窄（不得声称完整）**：`partId`/sketch
> `paramsVersion`/`sketchRevision` 只能读既有 Naming ledger 行；本切片没有产品写入
> 方分配 `part`/`sketch` identity 记录（生产只分配 featureInstance/body；
> part/sketch 行仅测试构造），因此它们是只读适配器、不是完整产品能力。不宣称
> RPC/产品/发布/Gate 变化。
> **2026-12-07 DOCS-FINAL3 复核（私有 backend，StandaloneDb-only）**：R2-BACKEND/
> M2/M3 复核修复已落地——NAMING evidence binding 在 migrate 前零写、preflight
> stableId 计数对账、parser own-data 硬化；M3 >2 coincident/distance 保持
> unresolved、malformed externalRefs fail、paramsVersion 0/负值 blocked、多个
> SketchDesign aspect blocked、required relationships、no workspace fallback、
> constraint local-int mappings；PartStudioMigration 拒 v2 sketch/空 params；
> pattern/mirror v2 source resolution；delete planning verify；
> `RpcV2Fields.sketchElement`；M2 空 rows 现按 authority-corrupt；1.0.4 preflight
> 在 migrate 前阻断空 markerless params（零写）。仍非 RPC/UI/真栈/配对发布证据。
> R1 `projectFeatureOp RAW_OP_KEYS` 缺口已由 shared 代码/测试关闭（见 §4.3）。
> **DOCS-X31 收口（2026-12-07）**：`v2-fields.ts` 校验语义已由独立
> `check-rpc-validator-freeze` gate 覆盖（X-31 关闭）；pre-M3 1.0.4 文档定为
> recreate-only（X-30，见 §4.4）；`applyLubanCad104Migration` 直接服务调用
> 非跨阶段 all-or-nothing 登记为 X-32 accepted residual，仅支持 CLI/staged（§4.5）。
> 历史：DOCS-CLEAN（G6-FIX 后）曾记录 46/1578、bundle `a59829b6…`（source
> `728ae63aab` clean）、更早 `773fa42f…`（dirty）；identity-v2/query-v2/sketch v2
> parser、B1 复核修复与 G6-FIX 已进入 shared。文内 §1 的 31 modules/43 files/1363
> tests 等为 2026-12-06 T1-AB/T1-AD 时点，保留为历史；QUERY 终检 P2 Interop scope
> 仍未关闭（§4.3）。**
> 关联：`AG1-PHASE-B-STATUS-2026-12-06.md`、
> `AG1-SHARED-CONTRACT-MODULES-2026-12-06.md`、
> `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`、
> `CONTRACT-FORMAT-DECISIONS-2026-12-06.md`、ADR-MAP-03/08/09。

---

## 1. 交接事实（当前：2026-12-07 DOCS-CLEAN3 clean bundle 后；R1/R1-FIX 时点保留）

| 项 | 值 |
|---|---|
| shared 包 | `@luban-cad/shared` semver **1.0.0** |
| 源码提交 | 当前 clean bundle 记录 `source.commit=0e04e95dd70ecb47a0234929a05c6810c082dada`；`dirty=false`、`dirtyEntryCount=0`；**已 push（HEAD=origin=06cb818307）、未 release**。DOCS-CLEAN2/R1 clean 历史 `36df28a2…`/`dirty=false`/0（bundle `745410db…`）；R1-FIX 历史记录 `source.commit=df1a8c8c…`/`dirty=true`/`dirtyEntryCount=25`；R1 历史 `dirtyEntryCount=5`；clean `728ae63aab…`/`dirty=false`/`dirtyEntryCount=0`（bundle `a59829b6…`）与更早 `d706607362…`/214 dirty entries 均为历史 |
| modeling 规模 | **33 modules + entry / 34 files**（`luban-cad/packages/shared/src/modeling/`，含 T1-Y `workspace.ts`、`identity-v2.ts`、`query-v2.ts`） |
| shared 测试 | **47 test files / 1620 tests PASS**；其中 modeling **34 files / 1236 tests**（2026-12-07 DOCS-CLEAN3 实测，shared 契约自检；R1 9 例 + R1-FIX 32 例 + R2-WEB-FIX 1 例，共新增 42 个 v1.88/R2 契约/负例测试；R1-FIX 时 1619） |
| shared build/lint | `tsc` build PASS；`eslint` 0 errors / 0 warnings（最终复核） |
| modeling freeze | `modeling-contract/1`；**33 modules**；sourceHash `sha256:35b19c432008b36a3934d56c3821a6d50086cffbb1cedd626fc735d780b4c07a`；manifest 文件 SHA-256 `248750806b5ca3e871cd056d0292f931b4fd1ecdd34dd2cb41e0654bc774d710`（R1 历史 `c62d1a58…`/`db9f3537…`） |
| RPC | `LubanFeatureRpcInterface` **1.88.0**（sourceHash `sha256:b284cad9e25915b3e31d6513786b2515f83242f41d4904ade1417009362a3064`，R1-FIX 未改导出面；additive v2 字段，ADR-MAP-16 DRAFT）；`LubanRpcInterface` **1.1.0**（sourceHash `sha256:f0992a0c…` 未变） |
| IPC | `LubanIpcInterface` **1.1.0**，channel `luban-ipc`（未变） |
| v2 字段校验入口 | `src/rpc/v2-fields.ts`（经 `src/index.ts` 导出）：`validateFeatureTreeEntryV2Fields`/`validateBodyRefV2Fields`/`validateBodyInfoV2Fields`/`validateSketchV2Fields`/`validateParamsDeclarationFields`/`validateFaceRefsV2Alignment`；backend 消费 v2 字段前必须调用 |
| contract bundle | `docs/contracts/contract-bundle.json`：bundle 文件 SHA-256 `15c234d96a0e3375cc9351ab97aab3703b1279f2dff5718ca13da17b9cd8e10b`；`source.commit=0e04e95d…`、`source.dirty=false`、`dirtyEntryCount=0`；`--mode ci`/`--mode release` 均 PASS。**仍不是发布证据**（已 push、未 release）；发布前须由产物 provenance 记录同一 bundle。DOCS-CLEAN2/R1 clean `745410db…`/`36df28a2…`、R1-FIX 历史 `37a9504c…`/`df1a8c8c…`/25 与 R1 历史 `8c59ff7e…`/5 保留 |
| 契约冻结 | `docs/architecture/contract-freeze.json` 文件 SHA-256 `sha256:e8379fed109d888ce7114a58b3e622c3728969a6a22bdca0b45fe7a4b622f350`（未变） |
| capability ledger | 文件 SHA-256 `sha256:7a2e856a731ffc37edcd1711292d776d07eeaf216537fbd1c38f87cecf78f9fd`；sourceHash `8145bb57f540b770163ce04893a66a9544be27a4c5981c97a425942a6d0d4282`；126 行 |
| 后端静态扫描 | 既有 sanitized 只读扫描输入：私有后端源码/dist/artifact **0 处 modeling runtime symbol 导入**；本 INT 未复跑（私有仓不在本仓），需 clean commit 复跑（P2-P1） |
| 当前边界 | R1/R1-FIX 仅改 shared（RPC DTO additive v2 字段、opDsl/projectFeatureOp 修复、`src/rpc/v2-fields.ts` 校验入口）与冻结产物；clean bundle 仅重生成 `docs/contracts/contract-bundle.json`；R2-BACKEND（私有 backend，StandaloneDb-only，默认 off）与 R2-WEB（apps/web 只读消费）已局部接线；**R2-BACKEND/M2/M3 复核修复已落地（§4.5），R2-WEB WEB-FIX-2 已落地；仍未实现完整产品写路径、未做真栈/配对发布、已 push/未发布** |

> **历史时点（保留，不作为当前值）**：T1-AB/T1-AD 时点 31 modules/43 files/
> 1363 tests（modeling 31/1018）、freeze `5d96a8ce…`/manifest `22f173…`、
> bundle `11b3cb59…`；B1-PARAMS 44/1431、freeze `3d68f651…`/bundle `a5997718…`；
> B1-QUERY-FIX2 45/1505、`85e94ae6…`/`6ab6e7be…`；B1-QUERY-FIX3 45/1514、
> `df621e41…`/`b4a343ec…`；B1-SKETCH-FIX 46/1561、FIX2 46/1571、FIX3 46/1574
> （`4f3139ef…`/`a75dce1e…`/`a55983d7…`）；B1-SKETCH-FIX4 工作树
> 46/1578、`c62d1a58…`/`773fa42f…`（dirty）。

> **重要**：shared 中的 `naming-service`、`query-engine`、`feature-executor`、
> `param-eval`、`command`、`collaboration`、`pdm` 等是 reference-only 参考运行时
> （D-06 A）。私有 backend 不得把它们作为生产权威依赖；backend 只消费契约/类型/
> 校验/投影，并实现自己的 BIS/事务/持久化语义。

---

## 2. 需要 backend 消费的契约清单

| 契约 | 关键类型/规则 | backend 关系 |
|---|---|---|
| `identity.ts` | `RefScope`、14-kind `PersistentRef`、`parseStrictRefScope`、`isOpaquePersistentId`、legacy 字段黑名单 | 持久引用与 scope 校验；ID-only；禁止 ECInstanceId/bodyKey/nodeId/entityId |
| `identity-v2.ts` | `PersistentRefV2`（14-kind、`refVersion:2`）、`PersistedRefScope`/`InheritRefScope`、`RegionRefV2`、canonical `lbid_` ID、`TopologyBinding` 四态解析 | v2 新写/迁移的 ID-only 身份；legacy 只读、跨文档/workspace fail-closed |
| `params.ts` / `expression-v2.ts` | `ParamValue`/`Quantity`/`Tolerance`、字段 spec、单位感知表达式求值（失败无 value/无 0 回退） | P-1=A Any 只读、数值上下文 `anyNotNumeric`；P-2..P-8 未批准，backend 不得自行放宽 |
| `query-v2.ts` | `QuerySpecV2`（`qnd_` nodeId/hash/digest）、`SelectionSpecV2`/`CompiledQueryV2`/`QueryResolutionV2`/`QueryVariableRowV2`、`OutputRef` companion、owner scope/写者门 | Query/Selection v2 契约；preview 未实现，QueryEngine/resolver 归 backend/GS；Interop scope 仍为残余 |
| `sketch-ir.ts`（v2 additive） | `SketchDefinitionV2`/`readSketchParams`/`legacySolvedSnapshot`、`planSketchV2Write`、`SolverNeutralSketchIR`、`RegionRefV2` matcher；`SketchSolveResult`/`SketchOutput` | 草图 v2 只读/写计划/求解器中立 IR；solver worker/backend/native/迁移未接，X-05/X-11 仍为门 |
| `history-contract.ts` | `OutputRef{scope,featureId,portId,outputRevision,kind,bodySetId?,instancePath?}`；`HistoryRow`（9 rowKind / 5 status）；`FeatureInstancePath{segments}`；`HistoryRowInputRef`/`HistoryRowOutputRef`；`lastHealthyOutputRevision` | 有序历史、输出 revision、输入/输出边、状态与 fault/pending/suppression/rollback 投影 |
| `reference-target.ts` | `ReferenceTarget`（`PersistentRefTarget` 或 `OutputRefTarget`）；严格 `parseStrictPersistentRef`/scope；mate/metadata/GS/Interop/query 只读 adapter | D-08 B 边界；不得把 `OutputRef` 塞回 `PersistentRef`；F-01/F-02 已按推荐批准但非格式冻结，revision codec 仍由调用方提供 |
| `workspace.ts` | `TYPED_WORKSPACE_CONTRACT_VERSION="map-typed-workspace-selection/2"`；`DocumentLocator`/`DocumentRef`、`TypedWorkspaceRef`、`WorkspaceRoute`、`LubanTab`/`TabDirectory`、`WorkspaceModule` descriptor、`SelectionRef`/`SelectionDomain` 适配 | 类型化 workspace/tab 发现与选择解析契约；内部 workspace 身份来自 documentToken/workspaceId，不得从 iModelId 派生；SelectionRef 只接受 opaque ID；尚未接 RPC/BIS 持久化；T1-AD P2 见 §4.1 |
| `params-envelope.ts` | `ParamsEnvelope` v2（`paramsVersion=2`）；`paramsDigest`；`unknownKeyPolicy`；FeatureOp→FeatureInstance/HistoryRow 投影 | 每 feature 最多一个 envelope；v1/v3+ fail-closed；legacy `featureId`/`targetBodyId` 不是身份 |
| `feature.ts` | `FeatureDefinition`/`FeatureInstance`、typed ports、definition version pin | backend 的 definition/owner/port 门禁依据 |
| `feature-executor.ts` | 有序执行/端口/dirty closure 的参考实现 | **reference-only，不是生产权威**（D-06 A） |
| `gs-protocol.ts` | `EvalRequest`/`ArtifactManifest`/sourceToken/writeback/dirty ports | GS 交接协议；backend 必须在边界做 plain/dense JSON 校验 |

### 2.1 RPC / IPC / freeze / bundle

- `LubanFeatureRpcInterface` 是唯一参数化建模写入口（P0-05）；backend 实现必须与
  **1.88.0** 契约一致，不得新增并行 REST DTO 或第二套建模 API。
- **R1 additive v2 字段（ADR-MAP-16 DRAFT，backend 接线时必须处理）**：
  - `FeatureTreeEntry.featureInstanceId?/refVersion?/paramsVersion?/paramsDigest?`；
  - `FeatureOp.insertFeature/updateParams.paramsVersion?/paramsDigest?`（写者声明；
    `paramsVersion=2` 时 backend 写入门禁须复验 canonical digest）；
  - `BodyRef/BodyInfo.bodyId?/partId?/refVersion?`（`refVersion:2` 时 `bodyId` 权威，
    `bodyKey` 不得再当身份）；
  - `SketchDto.paramsVersion?/sketchRevision?/designHash?`、
    `SketchSummaryDto.paramsVersion?/sketchRevision?`、
    `SketchRegionDto.regionId?/signature?/sketchRevision?/paramsVersion?`；
  - 拓扑 v2 `edgeRefV2?`/`faceRefV2?`/`faceRefsV2?`/`neutralFaceRefV2?`/
    `endFaceRefV2?`（canonical `EdgeRefV2`/`FaceRefV2`）。
  - 规则：旧字段 dual-read；v2 在场以 v2 为准；失效/歧义 fail-closed；不得静默 strip
    或回退 legacy 句柄。**R2-BACKEND 已实现 handler 边界消费/门禁（默认 off；
    v2 写 fail-closed）；web/真栈/产品 v2 持久化仍未接，本文其余验收门仍适用。**
  - **R1-FIX shared 校验入口（backend 必须调用）**：`src/rpc/v2-fields.ts` 的
    `validateFeatureTreeEntryV2Fields`/`validateBodyRefV2Fields`/
    `validateBodyInfoV2Fields`/`validateSketchV2Fields`/
    `validateParamsDeclarationFields`/`validateFaceRefsV2Alignment`。不得仅凭 DTO
    类型信任 `featureInstanceId`/`bodyId`/`refVersion`/`paramsVersion`/
    `paramsDigest`/`faceRefsV2`；`faceRefsV2` 必须与 legacy `faces` 等长、按下标
    同序、无重复且同一 fully-pinned scope。
  - **握手语义**：iTwin 只保证 1.87 backend 不能服务 1.88 web；1.88 backend 可服务
    1.87 web。因此 backend 接线必须实现应用层显式版本能力门/等值 pin（R2 门），
    不得向未声明 v2 capability 的旧 web 下发 v2 载荷，也不得声称精确握手保护。
- **不新增 `resolveQuerySpec`**：Q-7 未批准；backend 不得以本契约变更为由新增该 RPC。
- `LubanRpcInterface` 1.1.0 是 legacy/非编辑公共面；不得借其复活旧编辑通道。
- `LubanIpcInterface` 1.1.0 是 IPC 契约；版本以冻结矩阵/代码为准。
- `modeling-contract-freeze.json` 只冻结 shared modeling 导出面，不授权 RPC/backend/
  release；任何 shared surface 变化必须同 PR 更新 manifest 与 contract bundle。
- `contract-bundle.json` 是版本/哈希对拍入口；backend 产物必须记录同一个 bundle。
- **版本列车硬前提（2026-12-07 R1-FIX 时点）**：shared 源码/RPC 为 **1.88.0**、本地 artifact
  为 **1.86.0**、已发布 artifact 为 **1.85.0**。发布/`verify-stack` Release 前必须
  重建产物流水线到 1.88.0，并在产物 provenance 中记录与源码一致的 bundle；不得把
  1.86/1.85 产物与 1.88 源码混用。**该 artifact 状态本轮未重新验证；不构成发布
  或产物对齐证据。**

---

## 3. backend 必须实现的契约门禁

以下门禁**不得依赖 shared reference runtime**；backend 必须在自己的事务/持久化层实现并
用真实 RPC/StandaloneDb/真栈验证。

### 3.1 source active / valid

1. 只有 `status === "active"` 且输出 `validity === "valid"` 的输出可作为下游 current。
2. `pending`、`faulted`、`suppressed`、`rollback-clipped` 一律不得作为 current 输入、
   BOM、导出、装配或 AI 消费。
3. `lastHealthyOutputRevision` 只用于显示；不得作为可消费 revision。
4. `fault.releaseBlocked` 必须为 `true`；faulted 行不得生成 valid 输出。

### 3.2 owner / definition

1. 每行/每输入必须验证 owner row、声明端口与 definition pin
   （`interfaceId` + `version`）。
2. 未知更高 definition/contract/schema 版本 fail-closed；不得按低版本猜测。
3. suppression 的 owner/cause 必须一致：`cause:"cascade"` 需要 `causedByRowId`；
   `cause:"user"` 禁止 `causedByRowId`。
4. 定义 query 能力对账仍未决（见 §4）；在对账完成前不得把未声明能力当作可用。

### 3.3 port / kind / revision / instancePath

1. 输入边必须匹配 `sourceRowId` + `portId`；输出只能落在声明的 port 上。
2. `expectedOutputRevision`、`expectedKind`、`sourceInstancePath` 存在时必须精确匹配；
   缺失/不匹配零写。
3. `OutputRef.kind`、`bodySetId`、`instancePath` 是输出事实；不得丢弃、改写或用
   `FeatureRef` 顶替。
4. `historyPosition` 是语义执行序，不是身份；同一 workspace 全局唯一。`rowId` 是
   opaque 行身份，永不复用，不得用 `FeatureTreeEntry.id`/ECInstanceId/数组下标代替。

### 3.4 strict scope

1. `RefScope` 的 version 必须恰好 pin 一个：`changesetId` / `namedVersionId` /
   `changesetIndex`；禁止 head/latest 与多 pin。
2. `configContext.mode="default"` 不得携带 `configId`；`mode="named"` 必须携带
   `configId`。
3. 部分 scope（只有 document，或缺少 version/config）不得用于跨文档消费；跨文档
   `OutputRef` 必须 fully pinned。
4. 未知 scope 字段/legacy 嵌套字段 fail-closed；不得静默 strip 后继续。

### 3.5 queries plain / dense

1. `QuerySpec`/`SelectionSpec` 只接受 plain canonical JSON：有限数字、无
   `undefined`/函数/symbol/bigint、无 class 实例、无 `Date`/`Map`/`Set`、无 sparse array。
2. 语义严格子树（QuerySpec/SelectionSpec）保持 strict unknown-key；不得用
   `strict:false` 或 passthrough 放宽。
3. 0/1/>1 必须显式：0=stale/missing、1=resolved、>1=ambiguous、未支持=unsupported；
   禁止 nearest/area/index/centroid 回退或取 first。
4. **P2 警告**：shared `gs-protocol.parseGsJsonValue` 当前未拒绝 sparse/`Date`/`Map`；
   backend 必须在自己的 wire 边界先做 plain/dense 校验，不能假定 shared parser 已覆盖。

### 3.6 opaque IDs

1. 持久设计引用只允许 opaque ID + `RefScope`；禁止 `ECInstanceId`、`bodyKey`、
   `{nodeId,entityId}`、局部 int、数组下标/序号、面积/质心/索引等位置/几何启发式。
2. legacy 存储句柄（如 `targetBodyId`/`targetBodyIds`）不得转换为持久身份；只能作为
   显式非身份 gate token 记录（若调用方选择）。
3. 新写不得复用已消费/已删除 ID；split/merge/copy 只按显式 lineage 规则分配。
4. mate/metadata/Interop 的本地 `isOpaqueId` 尚未全量统一；backend 在边界统一使用
   identity 的 `isOpaquePersistentId`/严格规则（见 §4）。
5. `QuerySpec` 的 `geometryOpId`/`toolId` 等字段目前未纳入 shared 的 opaque ID 校验；
   backend 不得把它们当作持久实体身份，也不得用它们替代 `PersistentRef`/`OutputRef`。

### 3.7 cascade / dirty / lastHealthy

1. cascade suppression 必须可追溯到 `causedByRowId`；user suppression 不得伪造 cascade。
2. dirty closure 只由唯一有序 evaluator 决定；`pending.dirtyRowIds` 必须可解释、
   可重放；EDE 不得成为 dirty/undo 权威（D-02 A）。
3. 上游 fault/rollback-clipped 必须阻断下游；不得生成半 valid 输出或静默跳过。
4. lastHealthy 只显示；下游、BOM、导出、装配、AI 一律不可消费。

### 3.8 FeatureOp 投影与仍未决的门禁

1. `params-envelope` 只投影 `insertFeature`、`updateParams`、`deleteFeature`、
   `setFeatureSuppressed`、`reorderFeature`；sketch/variable/undo 需各自 history
   adapter，未实现前 fail-closed。
2. legacy RPC `featureId` 不是身份；必须由 MS 显式解析为 `featureInstanceId`，
   缺失/不匹配零投影。
3. `insertFeature` 的 definition/trust gate 仍未决；backend 不得自行定义信任规则并
   宣称完成。
4. 可选输入语义：缺失输入默认 required；只有显式 `optional:true` 才可选；即使可选，
   当源不可用时 active consumer 仍须 fail-closed（共享契约不能重验 consumer）。
5. `historyPosition` 0/1-based 仍未裁决；`HistoryRow.rowKind` 与 BIS
   `Feature.rowKind` 的存储映射（F-03）已由 Owner 2026-12-06 按推荐批准，但批准
   不等于格式冻结/实现授权；backend 实现仍须 paired version bump 与迁移/回滚证据。

---

## 4. P2 债务与格式决策（F-01..F-05 已批准但未格式冻结；backend 接线前必须处理/显式接受）

### 4.1 T1-V/T1-AD P2 债务

| # | 债务 | 影响 | 要求 |
|---|---|---|---|
| P2-1 | `RefScope` 的 `changesetId`/`namedVersionId`/`configId` 仍只做非空校验 | 非法/歧义标识可能通过 shared 校验 | backend 在持久化前做格式/唯一性校验；不得以“shared 接受”为由放行 |
| P2-2 | query 反向 adapter 可能产出 query 解析器拒绝的 ref | 适配器半成功/下游解析失败 | 必须结构化失败、零写；不得静默丢弃 revision/scope |
| P2-3 | `gs-protocol.parseGsJsonValue` 未拒绝 sparse array / `Date` / `Map` | 非 plain JSON 可能进入 GS 协议 | backend/GS 边界先做 plain/dense 校验；见 §3.5 |
| P2-4 | `persistentRefToSelectionRef` 反向恢复静默丢弃 `mateConnector.ownerFeatureInstanceId` | 反向适配器丢失 owner lineage | backend 不得把该 adapter 当作 owner lineage 权威；owner lineage 必须来自 identity/reference service |
| P2-5 | `makeSelectionDomain` 缺省 `configContext` 未归一；`domainKey` 与 `configsEqual` 语义不一致 | 同一 selection domain 可能得到不同 key/比较结果 | backend/session 边界显式归一 `configContext`（缺省 `{mode:"default"}`）；不得依赖 shared 默认 |
| P2-6 | `toDisplayText` 在 7 个模块（config/expression-v2/gs-protocol/mate/metadata/param-eval/sketch-ir）重复，畸形值错误文本随实现变化 | 错误文本不稳定 | backend 只消费稳定错误码/诊断；不得解析或持久化错误文本 |
| P2-7 | root shared `export *` 下 modeling `SketchExternalRef` 被 RPC 同名导出遮蔽（既有） | 从 root 导入可能取不到 modeling 类型 | backend/web 导入 `SketchExternalRef` 时使用 modeling 子入口或显式路径，不依赖 root 同名导出 |
| P2-8 | ~~`contract-bundle.json` 仍 `source.dirty=true`~~ **2026-12-07 DOCS-CLEAN 历史关闭**：clean commit `728ae63aab` 上重生成 `a59829b6…`。**R1/R1-FIX 曾再次为 dirty（历史）**：R1-FIX `37a9504c…`（`source=df1a8c8c…`、`dirtyEntryCount=25`），`--mode ci` PASS、`--mode release` FAIL；R1 历史 `8c59ff7e…`/5。**2026-12-07 DOCS-CLEAN3 clean bundle**：在 clean commit `0e04e95d…` 上重生成 `15c234d9…`（`dirty=false`/0；ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）；DOCS-CLEAN2/R1 clean `36df28a2…`/`745410db…` 为历史 | 工作树 dirty bundle 不能作为 release 证据 | 发布前 push clean commit/bundle 且产物 provenance 记录同一 bundle；`--mode release` PASS 为必要条件 |

### 4.2 格式决策（已批准，未格式冻结）

| 项 | 状态 | backend 约束 |
|---|---|---|
| F-01 `outputRevision` number/string | **Owner approved 2026-12-06（owner-acting ARB，非独立 ARB/Legal；不等于格式冻结/实现授权）** | shared `OutputRef` 用 number；GS/Interop/query 的 string 必须经调用方 `OutputRevisionWireCodec`；不得持久化混合形态，不得自定 branded 类型；落地仍需 paired version bump/release |
| F-02 `paramsDigest` 前缀 | **Owner approved 2026-12-06（owner-acting ARB，非独立 ARB/Legal；不等于格式冻结/实现授权）** | shared `params-envelope` 当前强制 `sha256:<64 lowercase hex>`；AG1-BIS 设计的裸 hex 与 shared 冲突；实现裸 hex 存储/双写仍禁止；落地仍需 paired version bump/release |
| F-03 `rowKind`/BIS 映射 | **Owner approved 2026-12-06（owner-acting ARB，非独立 ARB/Legal；不等于格式冻结/实现授权）** | 9 类逻辑 rowKind 与 BIS 3 值 + `VariableRow` 的映射按批准方向由 backend 实现；不得丢类或把 `import` 当第 10 类；不得只存 BIS `Feature.rowKind` 后猜 6 类 |
| F-04 `OutputRef`/`ReferenceTarget` | **Owner approved 2026-12-06（owner-acting ARB，非独立 ARB/Legal；不等于格式冻结/实现授权）** | 保持 `PersistentRef` 14-kind；canonical `OutputRef` 作为 companion 进入显式 `ReferenceTarget`；`FeatureRef` 只作身份投影；D-08 B 方向已在 `reference-target.ts` 实现，但不得视为格式冻结；落地仍需 paired version bump/release |
| F-05 metadata `featurePathKey` 收敛 | **Owner approved 2026-12-06（owner-acting ARB，非独立 ARB/Legal；不等于格式冻结/实现授权）** | T1-B `segments` 富路径与 metadata 扁平 `featurePath` 按批准方向统一 key；投影必须显式报告 omitted 字段；不得双写两套事实；实现待落地 |

### 4.3 其他未决

- `insertFeature` definition/trust gate；
- 定义 query 能力对账；
- 可选输入语义（显式 optional 与 fail-closed 组合）；
- `historyPosition` 0/1-based；
- ~~R1 `FeatureOp.paramsVersion/paramsDigest` 与 `params-envelope` projection~~
  **已关闭（2026-12-07 DOCS-FINAL3）**：`src/modeling/params-envelope.ts` 的
  `RAW_OP_KEYS` 已包含 `paramsVersion`/`paramsDigest`（`insertFeature`/
  `updateParams`），并校验仅显式 v2 声明可投影、v1 声明 fail-closed、
  digest canonical/配对；`src/modeling/params-envelope.test.ts` 与
  `src/opDsl.test.ts` 覆盖（v2 往返/负例）。backend 接线仍须消费同一校验，
  不得 strip 后静默写 v1；
- mate/metadata/Interop 本地 `isOpaqueId` 全量统一到 identity 严格规则；
- `QuerySpec` 的 `geometryOpId`/`toolId` 等未纳入 opaque ID 规则（见 §3.6）；
- **QUERY 终检 P2 Interop scope（未关闭）**：`reference-target.ts` 只提供
  `InteropRefScope` ↔ canonical `OutputRef` 的显式转换；`QuerySpecV2`/Selection
  对 `origin:"imported"` 产物的 Interop scope 归属、跨文档/版本 pin 与 query
  owner scope 一致性缺专门适配与负例。backend/resolver 必须在产品写路径前补齐
  或显式拒绝，不得把 shared 的 shape/scope 校验当作 Interop 身份完成。
- **X-31 已关闭（2026-12-07 DOCS-X31）**：`contract-freeze.json` 仍只冻结
  `LubanFeatureRpcInterface.ts`/`LubanRpcInterface.ts` 的导出面；
  `src/rpc/v2-fields.ts` 的校验语义改由独立
  `scripts/check-rpc-validator-freeze.mjs`（完整模块 token 流）覆盖。该 gate
  不改变本 handoff 的 RPC/bundle/发布结论，也不是产品/真栈证据。

### 4.4 发布/兼容决定（2026-12-07 DOCS-FINAL3；OPEN OWNER/ADR，不得声称关闭）

- **pre-M3 1.0.4 文档不受支持（DECIDED：recreate-only，2026-12-07）**：在 M3
  sketch 类折入 1.0.4 之前创建的 1.0.4 文档继续以稳定码
  `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；**不构建 in-place repair**。Owner
  2026-12-07 指令：架构/技术路线定稿前 demo 数据无需保留；旧文档重新创建。不得
  宣称兼容/已修复；登记于 `EXCEPTIONS.md` X-30。
- **直接服务原子性残余（X-32 ACCEPTED RESIDUAL，2026-12-07）**：
  `applyLubanCad104Migration` 顺序执行 schema/version/naming/params/sketch；
  不是跨阶段 all-or-nothing。**支持路径仅维护 CLI/staged**（staging/backup +
  原子替换；失败目标零写）；直接服务 API 调用者不在支持范围。不得宣称跨阶段
  全有或全无。产品写路径/真栈仍另需证据。

### 4.5 R2-BACKEND 复核修复（2026-12-07 DOCS-FINAL3；仍非产品/真栈证据）

- NAMING evidence binding 在 migrate 前零写；preflight stableId 计数对账；
  parser own-data 硬化。
- M3：>2 coincident 保持 unresolved；distance 因 unsigned `minimumDistance` 契约
  刻意 unresolved；malformed externalRefs fail；paramsVersion 0/负值 blocked；
  多个 `SketchDesign` aspects blocked；required relationships；no workspace
  fallback；constraint local-int mappings。
- `PartStudioMigration` 拒 v2 sketch/空 params；pattern/mirror v2 source
  resolution；delete planning verify；`RpcV2Fields.sketchElement`；M2 空 rows 按
  authority-corrupt；1.0.4 preflight 在 migrate 前阻断空 markerless params
  （零写）。

---

## 5. 测试与对拍要求

### 5.1 真实 RPC / backend

1. 所有 FeatureOp 走真实 `LubanFeatureRpcInterface`（1.88.0），不得用 shared 参考
   runtime 或本地 DTO 模拟通过。
2. 非编辑公共面走 `LubanRpcInterface` 1.1.0；IPC 走 `LubanIpcInterface` 1.1.0。
3. 每个门禁至少一个正例 + 一个零写负例；失败必须返回稳定错误码/诊断，不得假成功。

### 5.2 StandaloneDb / 真栈

1. 触碰 BIS/schema/params/history/ports/journal 的改动必须有 StandaloneDb 证据。
2. 触碰事务/undo/push/version/lease 的改动必须有真实栈 e2e；jsdom-only、
   service-only、harness-only 不算完成。
3. 冷重开/只读版本打开必须验证 ID/refs/params/history/geometry 一致，读路径零 ID
   分配、零迁移、零设计写。

### 5.3 contract bundle equality

1. dev/CI 运行 `node scripts/check-contract-bundle.mjs --mode ci`。
2. 历史 clean commit `728ae63aab` 上曾生成 bundle `a59829b6…`（ci/release 均 PASS）。
   **当前 clean bundle 为 `15c234d9…`（source `0e04e95d…` clean，
   `dirtyEntryCount=0`）**：`--mode ci`/`--mode release` 均 PASS。DOCS-CLEAN2/R1
   clean `36df28a2…`/`745410db…`、R1-FIX 工作树 `37a9504c…`（dirty，25）与
   R1 `8c59ff7e…`/5 为历史。发布前仍需 push clean commit/bundle 并在产物
   provenance 记录同一 bundle。
3. backend 产物记录相同 bundle（shared semver、RPC/IPC 版本、modeling freeze hash、
   manifest hashes）；任何 drift 即失败，不得“尽力兼容”。

### 5.4 必须覆盖的负例

- stale base、写租约/fencing 失败、重复 opId/幂等冲突；
- 非法/部分/未 pin scope；跨文档未 fully pinned；
- `expectedOutputRevision`/`expectedKind`/`instancePath` 不匹配；
- 未声明 port、未知/高版本 definition、未知 rowKind/status；
- ECInstanceId/bodyKey/nodeId/entityId/局部 int/下标进入持久引用；
- 0/1/>1 歧义（不得取 first/nearest/area）；
- sparse array/`Date`/`Map`/class instance/non-finite number 进入 QuerySpec/GS；
- cascade suppression 无 `causedByRowId`、user suppression 伪造 cascade；
- rollback-clipped/faulted/pending/suppressed 输出被消费；
- history insert/delete/reorder 的 forward/self/cycle；
- 读路径隐式分配 ID/迁移/写 ledger/journal。

### 5.5 不得依赖 shared reference runtime

- 生产依赖图不得 import `naming-service`、`query-engine`、`feature-executor`、
  `param-eval`、`command`、`collaboration`、`pdm` 等 reference 运行时（D-06 A）。
- 允许在测试/corpus 中把 shared reference 作为 oracle，但期望值必须来自 ADR/规格/
  真实内核证据，不得由 reference 反向生成后自称对拍。
- 对拍报告只记录 case 名称、状态、hash、稳定错误码；不写私有路径/源码/密钥/native
  证据/客户数据。

---

## 6. 明确不宣称

- 不宣称 shared 33 模块（+entry）/47 test files 已接产品写路径，或 backend 已实现
  任何 §3 门禁；R2-BACKEND/R2-WEB 仅为默认 off/只读局部切片，非配对发布/真栈；
- 不宣称 F-01..F-05 已格式冻结或已落地；F-01..F-05 已由 Owner 2026-12-06 按推荐批准
  （owner-acting ARB，非独立 ARB/Legal）；contract bundle 不可用于 release；
- 不宣称 StandaloneDb/真实栈/对拍已运行或通过；
- 不宣称生产可用、发布就绪、多用户/HA/DR 就绪；
- 不宣称 G0/G1/Stage 1/G2/G3 关闭；不宣称 Legal/ACIS/TrueForm/GPL/STEP 状态变化。

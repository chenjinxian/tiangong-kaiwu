# AG1 B0 — 持久命名 BIS/EC Schema 与迁移设计（OWNER APPROVED 2026-12-06；原 DRAFT / PENDING OWNER SCHEMA APPROVAL）

- 日期：2026-12-06
- 状态：**B0 实施级设计（docs-only）；OWNER APPROVED 2026-12-06（B0 schema/迁移设计 + D-B0-01..08 推荐组）。原 DRAFT / PENDING OWNER SCHEMA APPROVAL 保留为历史。**
- 范围：`AIRR-AG1-NAMING-2026-12-06.md`（Owner approved 2026-12-06）§1/§9 范围内的
  B0（跨域准备）实施级 schema、ID 分配、resolver、preflight、legacy dual-read、
  迁移/回滚与测试计划。
- 输入（只读）：`AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` §2/§3.1/§7、
  `AIRR-AG1-NAMING-2026-12-06.md`、`AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`、
  `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`、
  `AG1-CONTRACT-HARDENING-2026-12-06.md`、ADR-MAP-03/06、identity/workspace 当前公开
  契约与 `scripts/map-harness/corpus/identity/adversarial.json` 20 案。
- 输出边界：本文只写文档与测试计划，不写产品代码、不改 `shared` 契约行为、不改 schema、
  不启动 live 栈、不 commit/push、不派生子代理。

> **批准边界（必须逐字保留）**
>
> 1. **AIRR 批准不等于 schema 批准。** `AIRR-AG1-NAMING` 的 Owner approved 2026-12-06
>    （OD-02）是 AIRR 层的实现就绪基线；本文的 BIS/EC schema 与迁移设计仍是 DRAFT，
>    必须由 Owner 另行批准（或经 Owner 批准的 schema/migration ADR/实现附录）后，B1 才可
>    写产品代码。**（2026-12-06 更新：本文 B0 schema/迁移设计与 D-B0-01..08 推荐组
>    已按上方批准记录获 Owner 批准；AIRR 批准与 schema 批准仍是两个独立层次，
>    批准不等于私有 schema review/实现完成。）**
> 2. 本文不是 ADR、不是 Owner/ARB/Security/Legal 意见、不是接口冻结、不是实现授权、
>    不是实现完成或 Gate 证据。
> 3. 当前 Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
>    无 release。** 许可项保持 blocked。
> 4. 本文不包含私有 backend 路径、私有源码、密钥、客户数据或 native 构建证据；私有 schema
>    类名/字段名/索引/迁移脚本必须在私有仓另行评审并回填受控证据指针。

> **Owner 批准记录（2026-12-06，chenjinxian）**
>
> Owner 于 2026-12-06 批准本文 B0 NAMING schema/迁移设计（D-B0-08），并逐项批准
> D-B0-01..07 的推荐组：
>
> | 决策 | Owner 2026-12-06 批准内容 |
> |---|---|
> | D-B0-01 | schema 放置/版本：现有 `LubanCAD` schema **additive `1.0.4`**（不采用独立 `LubanCADIdentity` schema） |
> | D-B0-02 | `migrationId`：服务端随机 `mig_` + 128-bit opaque；幂等键 `migrationId+legacyKind+legacyKey` |
> | D-B0-03 | tombstone/lineage/mapping/receipt：**B1 不 GC**；保留用于 undo/审计/旧引用解析；未来 GC 需 Owner 批准 + 审计 + 可达性规则 |
> | D-B0-04 | 拓扑身份载体：按需 `TopologyBinding`（`bindingKey` 即 shared FaceId/EdgeId/VertexId；id-map 仅派生候选；不 per-face 默认 `NamedRecord`） |
> | D-B0-05 | shared `IdentityRecordState` additive `retiredUndo` |
> | D-B0-06 | `DocumentIdentity`：首次 v2 写显式初始化；读路径零写、不懒初始化 |
> | D-B0-07 | workspace 删除：保留 ledger + `workspaceDeleted` tombstone；解析 stale、写拒绝 |
> | D-B0-08 | 本文 B0 + schema/migration 设计的 Owner 批准（本记录） |
>
> **批准边界（2026-12-06）**：本批准只完成“设计/决策层”批准，不等于独立
> ARB/Security/Legal 意见（当前 ARB 为 owner-acting，Legal 未参与）、格式冻结、
> 私有 schema 编译/评审通过、实现完成、StandaloneDb/真栈证据、release 或 Gate 变化；
> 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）仍 blocked。B1 产品写路径仍受
> 私有仓 schema/migration review、shared 缺口 G-01..G-16 处置、X-11 关闭/续期、
> paired `shared → backend → web` 发布与 clean commit 约束。本地 commit 未授权；
> contract bundle 仍 dirty（`--mode release` 仍会被拒）。
> **2026-12-07 DOCS-CLEAN 更新（历史时点）**：clean commit `728ae63aab` 已创建
> （未 push/未 release）；bundle 已在该 commit 上重生成 `a59829b6…`（clean，
> ci/release PASS）。当前 clean bundle 见 `AG1-PHASE-B-STATUS`（source `0e04e95d…`、
> bundle `15c234d9…`、ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push
> （HEAD=origin=06cb818307）、未 release）；上方 2026-12-06 时点
> 的 dirty 表述保留为历史；Gate 不变。

---

## 0. 阅读边界与交付物映射

### 0.1 本文回答什么

| 任务要求 | 本文对应章节 |
|---|---|
| NamingLedger/NamedRecord/Lineage 的最小 BIS/EC schema：字段/关系/索引/作用域/Tombstone/lineage | §2、Appendix A |
| ID 分配、四态 resolver、preflight、legacy dual-read（旧 feature stableId、旧 topology id、bodyKey/ECInstanceId 仅 legacy token） | §3、§4 |
| split/merge/ambiguous 规则；0/1/>1 fail-closed | §2.6、§3.5、§3.6 |
| 迁移步骤、旧 fixture 清单、dry-run、回滚（旧 reader 只读/v2 记录/tombstone 保留）、不可静默改指 | §4 |
| StandaloneDb/契约/真栈测试计划与退出检查点 | §5、§6 |
| 与 `AG1-BIS-SCHEMA-BACKEND-DESIGN` 的差异与待 Owner 决策（schema version、migration ID、保留策略） | §7 |
| shared identity/workspace DTO 与 AIRR 的精确缺口与建议（不改代码） | §8 |
| 只读检查结果与“docs 不应改哈希” | §6.6 |

### 0.2 本文不回答什么

- 不实现 NamingService/resolver/preflight，不发布镜像/产物，不生成 checkpoint，不运行真栈。
- 不冻结最终 schema 类名、字段名、CodeSpec、ECDb 物理索引、schema 版本号或迁移工具形态；
  这些由私有 schema ADR/CCB 与 Owner 批准决定。
- 不覆盖参数/草图/查询/输出/端口/配置/journal 的完整 B2–B4 schema；本文只给 NAMING B1
  所需的最小身份平面及其与其它平面的接缝。
- 不宣称 identity harness 20 案 PASS 是产品证据；它们是**合成参考模型/规格输入**。
- 不宣称任何 AT 已运行或通过；所有 AT 仍为 **Not run**。

### 0.3 证据边界（当前事实）

| 项 | 当前公开事实 | 本文含义 |
|---|---|---|
| AIRR | NAMING Owner approved 2026-12-06（OD-02；owner-acting） | 实现范围已授权，但 schema/migration 仍需独立批准 |
| shared RPC | `LubanFeatureRpcInterface` **1.87.0**；`FeatureTreeEntry.stableId?` 仅 feature；`BodyRef{bodyKey}`；`LubanTopologyId{nodeId,entityId}`；`SketchRegionDto` 无 `regionId` | v2 身份不能直接复用旧 DTO；需 additive 契约与 dual-read |
| shared modeling | `identity.ts` 已有 14-kind `PersistentRef`、`RefScope`、四态 `RefResolution`、legacy classifier；`workspace.ts` 已有 typed workspace/SelectionRef；`reference-target.ts` 有严格 parser | 语义方向已具备，但与 AIRR/CH-Q1 仍有精确缺口（§8） |
| harness | `corpus/identity/adversarial.json` 20 案为 skeleton/合成参考 | 作为 B1 规格输入，不是产品证据 |
| 产品实现 | NamingLedger/schema/resolver/migration/preflight **Not run** | 本文所有测试均为计划 |

---

## 1. 不变量、权威与范围

### 1.1 B0 必须继承的 AIRR / CH 不变量

1. **ID-first**：有 `stableId`/`regionId` 时只按 ID 解析；signature 仅在 ID 命中后做一致性
   校验，绝不用于候选搜索。
2. **ID 不透明、文档作用域、永不复用**：删除即 tombstone；split 产生新 ID + lineage；
   merge 保留目标 ID；copy/fork/import 重生成 + 显式映射；undo 恢复原 ID。
3. **签名只做 matcher**：不得用 area/index/centroid/nearest/bbox/数组下标兜底。
4. **四态 fail-closed**：`resolved/stale/ambiguous/unsupported`；失败结果不得携带 target；
   0/1/>1 显式处理。
5. **preflight 零写**：validate→plan 在写事务前完成；preview/commit 同 plan；失败零写。
6. **MS 是唯一持久 ID 分配者**：GS 只返回 `entityProvenance`/`topologyIdMaps` 候选；
   UI/Agent 只提交 `localKey` + kind；禁止第二套 ledger/undo/选择权威。
7. **`PartRef ≠ BodyRef`**；composite part 有独立 `PartId`；kernel FaceId/EdgeId、
   `ECInstanceId`、`bodyKey`、`FeatureTreeEntry.id` 不是应用持久身份。
8. **迁移默认 fail-closed**：只有可验证 provenance + 迁移前 hash/revision 证明无破坏性编辑
   才映射；默认 `legacy-unresolved` + 重选，不静默改指。
9. **读纯度**：读 API 不分配 ID、不迁移、不 rebuild、不写 ledger/receipt。
10. **单一数据库**：身份/lineage/tombstone 存 iModel/BIS；不建第二套 JSON/SQLite 元数据库。

### 1.2 B0 范围与非目标

**范围**

- 同文档、当前 workspace 的命名身份；`RefScope` 允许 document-only 继承与 fully-pinned
  两种形态，持久化前必须物化完整 scope。
- 草图实体/顶点/曲线/约束/region、body/part/bodySet、feature instance、output、
  mate connector、topology binding 的身份记录与解析。
- 旧文档只读 dual-read 与显式迁移；旧 feature stableId、旧 topology id、
  `bodyKey`/`ECInstanceId` 只作 legacy token。

**非目标（B0 不做）**

- 跨文档/version pin 的完整 `WorkspaceRef/VersionRef` 契约（WP-12A/AG2）；B1 不得用
  head fallback 冒充完成。
- import/re-import `ImportMapping` 的完整实现（B1 可留占位；AG3/WP-21 另行）。
- 参数/草图/查询/输出 revision/配置/journal 的完整 schema（B2–B4）。
- 迁移批量改写旧文档；schema downgrade；把旧 solved 坐标/几何写回设计事实。
- 任何产品代码、RPC 接线、BIS 写回、真栈运行。

### 1.3 四平面中的 B0 位置

| 平面 | B0 内容 | 禁止 |
|---|---|---|
| Document plane（BIS/iModel） | `DocumentIdentity`、`DocumentVersionEnvelope`、`NamingLedger`、`NamedRecord`、`NameLineageEdge`、`LegacyNameMapping`、`NamingAllocatorState`、`NamingOperationReceipt`、可选 `TopologyBinding` | 第二套数据库；ECInstanceId 当身份；用户 UI 删除/改名 identity model |
| Definition plane（shared） | 身份/引用 DTO、严格 parser、错误码；不新增运行引擎 | 私有实现 import；第二份 DTO；把 reference runtime 当产品 |
| Modeling plane（私有 MS） | 分配、resolver、preflight、迁移、写事务、审计 | GS/UI 分配 ID；第二套事务/undo；读路径写 |
| Projection plane（web/viewer） | 只消费解析结果与失效态 | 自行分配/猜测 ID；持久化选择；签名搜索 |

---

## 2. 最小 BIS/EC Schema（OWNER APPROVED 2026-12-06；原 DRAFT，PENDING OWNER SCHEMA APPROVAL）

> 本节是**公开可评审的类别级设计**。最终类名/属性名/CodeSpec/物理索引/schema 版本由私有
> schema ADR 与 Owner 批准决定。EC 片段仅示意，不手改生成产物、不代替私有 schema review。

### 2.1 放置与版本（D-B0-01：Owner 2026-12-06 批准 additive `LubanCAD 1.0.4`）

> 2026-12-06 Owner 批准：采用 **additive `LubanCAD 1.0.4`**；独立
> `LubanCADIdentity 1.0.0` 未采用。版本号仍以私有 schema ADR/CCB 的编译与发布
> 记录为准；本批准不等于 schema 冻结。

**主方案（推荐，待批准）**：在现有 `LubanCAD` schema 上 **additive** 增加身份类/aspect，
版本占位 **1.0.4**。理由：

- 复用现有 `DocumentVersionGate` 与 `LubanCAD.Feature/Sketch/BodySolid`；
- 单一 schema 版本门更简单，减少双 schema 版本同步；
- 只 additive：不改既有类/属性/CodeSpec；新属性 optional + 运行时必填校验。

**替代方案**：独立 `LubanCADIdentity 1.0.0` schema，引用 `BisCore` 与 `LubanCAD`。
语义等价；若采用，`DocumentVersionEnvelope` 必须同时记录两个 schema 版本，reader 必须同时
校验；copy/fork/import/in-place restore 必须同时处理两个版本。

**本文建议的版本字段**

- `DocumentVersionEnvelope.namingRecordSchemaVersion = 1`（**仅**命名记录 schema
  代际；不是文档 params/definition/sketch schema 代际；未知更高 →
  `unsupported(schema-version)`）。
- `DocumentVersionEnvelope.contractVersion/minWriterContractVersion/minReaderContractVersion`
  与 CH-CC1 双层写者门一致；B1 首次 v2 写在同一事务提升 `minWriterContractVersion`，
  只增不减。
- 未知高 schema/params/definition/contract 版本 → fail-closed，不降级、不猜测、不自动迁移。

### 2.2 容器与作用域

| 容器 | BIS 类型（建议） | 内容 | 生命周期/保护 |
|---|---|---|---|
| `LubanCAD.Identity`（建议名） | `DefinitionModel` | `DocumentIdentity`、`NamingLedger`、ledger aspects、`DocumentVersionEnvelope` | 文档级；不进入用户可见 tab/feature 树；用户 UI 不得删除/改名；copy/fork/import 生成新 token/ledger；in-place restore 保留 |
| workspace DefinitionModel（现有） | `DefinitionModel` | `Feature`/`Sketch`/`BodySolid` 等设计元素；只通过 `ownerKey` 等存储句柄关联 | ledger 不随 feature/sketch/body 删除；workspace 删除只写 `workspaceDeleted` tombstone |

**作用域规则**

- `DocumentIdentity.documentToken` 是身份根；`iModelId`/Hub id/StandaloneDb locator 只是
  存储定位，不是身份。
- `NamingLedger.workspaceId` 是 workspace 命名空间；允许现有 scope UUID 或 legacy
  `ps-N` 标签，但一律按 opaque string 处理，不解析 `ps-` 语义。
- `NamedRecord.workspaceId` 必须与宿主 `NamingLedger.workspaceId` 一致；写事务内断言。
- `RefScope` 持久化必须显式物化 `documentRef` + `workspaceRef` + `versionRef` +
  `configContext`；`InheritScope` 只允许输入 DTO，写事务内展开后落库。
- B1 只支持**同文档 + 当前 workspace**；跨文档/跨 version pin 返回
  `unsupported(missing-scope)` 或延迟到 AG2/WP-12A。禁止 head fallback。

### 2.3 类/aspect/关系表（最小集）

#### 2.3.1 类与 aspect

| EC 类/aspect（建议名） | 基类 | 宿主/容器 | 基数/生命周期 | 关键属性 | 用途 |
|---|---|---|---|---|---|
| `DocumentIdentity` | `bis:InformationRecordElement` | Identity DefinitionModel | 1/文档；不可删 | `documentToken`(string), `namespaceEpoch`(string), `schemaVersion`(string), `createdAt`(dateTime), `updatedAt`(dateTime) | 文档命名空间根 |
| `DocumentVersionEnvelope` | `bis:ElementUniqueAspect` | `DocumentIdentity` | 1/文档 | `contractVersion`(int), `minWriterContractVersion`(int), `minReaderContractVersion`(int), `namingRecordSchemaVersion`(int), `updatedAt`(dateTime) | 文档级写者/reader 门（contract 三字段）；`namingRecordSchemaVersion` 仅命名记录 schema 代际，不是 params/sketch/definition 代际 |
| `NamingLedger` | `bis:InformationRecordElement` | Identity DefinitionModel；`DocumentIdentity` 子元素 | 1/workspace；workspace 删除时保留并写 tombstone | `workspaceId`(string), `workspaceKind`(string), `documentToken`(string), `ledgerState`(string), `recordSchemaVersion`(int), `createdAt`, `updatedAt` | workspace 命名索引根 |
| `NamedRecord` | `bis:ElementMultiAspect` | `NamingLedger` | 0..N；tombstone 保留（B1 不 GC） | `stableId`(string), `idKind`(string), `recordState`(string), `recordRevision`(int), `workspaceId`(string), `parentStableId`(string), `ownerKind`(string), `ownerKey`(string), `name`(string), `signature`(string), `signatureVersion`(int), `sketchRevision`(int), `paramsVersion`(int), `creationOrdinal`(int), `origin`(string), `sourceStableId`(string), `sourceDocumentToken`(string), `sourceVersionKey`(string), `sourceChecksum`(string), `importMappingKey`(string), `tombstoneReason`(string), `createdAt`, `updatedAt`, `createdBy`(string), `lastOperationId`(string) | 身份记录 |
| `NameLineageEdge` | `bis:ElementMultiAspect` | `NamingLedger` | append-only；不更新/不删除（B1） | `predecessorId`(string), `successorId`(string), `edgeKind`(string), `predecessorRecordRevision`(int), `successorRecordRevision`(int), `predecessorSignature`(string), `successorSignature`(string), `evidenceHash`(string), `operationId`(string), `createdAt` | split/merge/remap/delete/undo-retire 的 lineage |
| `LegacyNameMapping` | `bis:ElementMultiAspect` | `NamingLedger` | append-only/迁移；每 legacyKey 可有多条 migrationId | `legacyKind`(string), `legacyKey`(string), `resolution`(string), `targetKind`(string), `targetStableId`(string), `targetBodyId`(string), `targetTopologyKind`(string), `targetPersistentId`(string), `targetOutputRevision`(int), `sketchId`(string), `sketchRevision`(int), `paramsVersion`(int), `preMigrationHash`(string), `preMigrationRevision`(int), `extractorVersion`(string), `evidenceHash`(string), `migrationId`(string), `createdAt` | 旧 ID 唯一映射与证据 |
| `NamingAllocatorState` | `bis:ElementUniqueAspect` | `NamingLedger` | 1/ledger | `highWater`(int), `nextCreationOrdinal`(int), `highWaterCreationOrdinal`(int), `copySerial`(int), `epoch`(string), `lastOperationId`(string), `lastRestoreKey`(string), `updatedAt` | 非身份计数/high-water；不是 ID 来源 |
| `NamingOperationReceipt` | `bis:InformationRecordElement` | `NamingLedger`（子元素） | append-only/审计；0..N；不随 feature/sketch 删除 | `operationId`(string), `operationKind`(string), `actorId`(string), `baseVersionKey`(string), `result`(string), `errorCodesJson`(string), `allocatedCount`(int), `tombstonedCount`(int), `lineageEdgeCount`(int), `preflightDigest`(string), `planDigest`(string), `migrationId`(string), `createdAt` | 命名写回执；**不参与解析**；元素级 CodeSpec 唯一性 |
| `TopologyBinding`（可选，待 D-B0-04） | `bis:ElementMultiAspect` | `NamingLedger` | 按需；仅被引用/迁移的 face/edge/vertex | `bindingKey`(string), `bodyStableId`(string), `topologyKind`(string), `persistentId`(string), `outputRevision`(int), `signature`(string), `bindingState`(string), `createdAt`, `updatedAt` | 把 shared ID-only face/edge/vertex ref 桥接到 `(bodyId, topologyKind, persistentId)`；不默认 per-face 记录 |

**`NamedRecord.idKind` 值域（建议）**

`sketch`、`sketchEntity`、`sketchVertex`、`sketchCurve`、`sketchConstraint`、
`sketchRegion`、`body`、`part`、`bodySet`、`featureInstance`、`occurrence`、
`mateConnector`、`plane`、`curve`、`surface`、`topologyBinding`（**reserved**）。

`topologyBinding` 仅 D-B0-04 批准并启用按需 `TopologyBinding` 后可用；启用前
writer 不得写入该 `idKind`，也不得用它做 per-face 默认记录。

**`NamedRecord.recordState` 值域**

`active`、`tombstoned`、`legacyUnresolved`、`retiredUndo`。

**`NamedRecord.origin` 值域**

`authored`、`migrated`、`copy`、`fork`、`import`、`pattern`、`derived`、`restored`。

**`LegacyNameMapping.resolution` 值域**

`unique`、`ambiguous`、`missing`、`unsupported`。只有 `unique` 可写 v2 ref；其余保持
legacy 只读并要求重选。

**`LegacyNameMapping.targetKind` 值域**

`namedRecord`（目标是 `targetStableId`）、`topologyBinding`（目标是
`targetBodyId + targetTopologyKind + targetPersistentId + targetOutputRevision`）、
`none`（未映射）。

**迁移 resolution 的唯一枚举（B0-FIX）**

`unique`、`ambiguous`、`missing`、`unsupported` 是本仓所有域（NAMING/SKETCH/
PARAMS/QUERY）迁移报告的唯一持久/规范枚举；SKETCH/PARAMS/QUERY 只引用本枚举，
不得各造 `mapped`/`unresolved` 等持久状态。只有 `unique` 允许写 v2 ref/设计事实；
其余保持 legacy 只读或要求重选。`mapped` 仅是 UI 文案/报告摘要，不是枚举值。

| 规范枚举 | UI 文案（投影；zh/en 可本地化） | 写入/消费 |
|---|---|---|
| `unique` | 已映射（mapped） | 允许写 v2；仍须通过 revision/config/其他门 |
| `ambiguous` | 存在多个候选，请重选（ambiguous） | 零写；给候选，不自动选 |
| `missing` | 未找到目标，请重选（missing） | 零写；旧引用只读 |
| `unsupported` | 当前版本不支持，请重选/升级（unsupported） | 零写；不降级 |

> UI 文案映射是展示投影，不是持久 schema；不得把 `mapped` 写入
> `LegacyNameMapping.resolution`。运行时 resolver 的四态
> `resolved/stale/ambiguous/unsupported` 与迁移枚举分属两个概念：迁移 `unique`
> 后才进入运行时 `resolved` 路径。

> **与 `AG1-BIS-SCHEMA-BACKEND-DESIGN` 的差异 1**：该设计包的 `LegacyNameMapping` 只有
> `stableId?`；B0 为兼容 shared ID-only topology ref 与 BIS tuple 两种表示，增加
> `targetKind/targetBodyId/targetTopologyKind/targetPersistentId/targetOutputRevision`。
> 该扩展需 Owner/schema review 批准（D-B0-04、D-B0-08）。

#### 2.3.2 关系与所有权

| EC 关系（建议名） | 基类 | Source → Target | 基数 | 说明 |
|---|---|---|---|---|
| `DocumentIdentityOwnsNamingLedgers` | `bis:ElementOwnsChildElements` | DocumentIdentity → NamingLedger | 1 → 0..* | ledger 随文档；workspace 删除不删 ledger |
| `DocumentIdentityOwnsVersionEnvelope` | `bis:ElementOwnsUniqueAspect` | DocumentIdentity → DocumentVersionEnvelope | 1 → 1 | 版本门 |
| `NamingLedgerOwnsNamedRecords` | `bis:ElementOwnsMultiAspects` | NamingLedger → NamedRecord | 1 → 0..* | 身份记录 |
| `NamingLedgerOwnsLineageEdges` | `bis:ElementOwnsMultiAspects` | NamingLedger → NameLineageEdge | 1 → 0..* | append-only |
| `NamingLedgerOwnsLegacyMappings` | `bis:ElementOwnsMultiAspects` | NamingLedger → LegacyNameMapping | 1 → 0..* | 迁移证据 |
| `NamingLedgerOwnsOperationReceipts` | `bis:ElementOwnsChildElements` | NamingLedger → NamingOperationReceipt | 1 → 0..* | 审计；receipt 是子元素，不是 aspect |
| `NamingLedgerOwnsAllocatorState` | `bis:ElementOwnsUniqueAspect` | NamingLedger → NamingAllocatorState | 1 → 1 | high-water |
| `NamingLedgerOwnsTopologyBindings`（若采纳） | `bis:ElementOwnsMultiAspects` | NamingLedger → TopologyBinding | 1 → 0..* | 拓扑绑定桥 |

**硬规则**

- lineage 不用 `ElementRefersToElements`；用 append-only aspect，解析由命名服务负责。
- `ElementDrivesElement` 只作可选存储/通知适配器，不承担身份/undo/dirty 权威。
- `NamedRecord`/lineage/legacy mapping/topology binding 是 aspect，无 Code；唯一性由
  命名服务在写事务内用应用索引 + EC 查询重验。
- `NamingOperationReceipt` 是 `bis:InformationRecordElement` 子元素（不是 aspect），
  由 `ElementOwnsChildElements` 持有，并有 `CodeSpec`（见 §2.3.3）；其唯一性由 BIS
  Code 承担，应用层仍重验。
- 身份 model 不进入用户可见 tab 发现；用户 UI 不得删除/改名；workspace 删除只写 ledger
  tombstone。

#### 2.3.3 CodeSpec / 唯一性（建议）

| 类 | CodeSpec（建议） | Code scope | Code value | 唯一性语义 |
|---|---|---|---|---|
| `DocumentIdentity` | `LubanCAD.DocumentIdentity` | Model | `documentToken` | 1/文档 |
| `NamingLedger` | `LubanCAD.NamingLedger` | ParentElement（`DocumentIdentity`） | `workspaceId` | 1/workspace |
| `NamingOperationReceipt` | `LubanCAD.NamingOperationReceipt` | ParentElement（`NamingLedger`） | `operationId` | 1/ledger/operationId |

- `NamedRecord`/`NameLineageEdge`/`LegacyNameMapping`/`TopologyBinding` 是 aspect，无 Code；
  `stableId`/`legacyKey`/`bindingKey` 的唯一性由命名服务保证（EC 查询 + 应用索引 +
  写事务内重验），不依赖“JSON 字段唯一索引”。
- `DocumentIdentity`/`NamingLedger`/`NamingOperationReceipt` 的 CodeSpec 名称/scope
  类型由私有 schema ADR 编译验证；公开契约不承诺具体 CodeSpec 名。

**P0-1 统一方案（2026-12-06 B0-FIX 设计选择；Owner 2026-12-06 已随 B0 批准；原 PENDING OWNER SCHEMA APPROVAL）**

`NamingOperationReceipt` **采用元素模型**：`bis:InformationRecordElement` +
`NamingLedgerOwnsOperationReceipts`（`bis:ElementOwnsChildElements`）+
`CodeSpec`（scope=`ParentElement(NamingLedger)`，value=`operationId`）。不再保留
“aspect + CodeSpec”的混合描述；`NamingLedgerOwnsMultiAspects` 不适用于 receipt。
选择理由：与 BIS-DESIGN 的 `EvalReceipt`（`bis:InformationRecordElement` + CodeSpec）
一致；BIS Code 可承担 `(ledger, operationId)` 唯一性；审计按 ledger 子元素查询更直接。

影响（公开设计层；不代表已实现或已迁移）：

| 面 | 影响 |
|---|---|
| Schema/migration | 若私有原型曾把 receipt 做成 aspect，1.0.4 additive schema 必须改用新的 element 类（不得同名复用 aspect 类）；迁移（仅当存在已落盘原型数据）需创建子元素、复制属性、建立 `ElementOwnsChildElements` 关系并删除旧 aspect。当前公开基线无已发布 receipt 数据，**B0 不宣称执行任何迁移**；私有仓须在首次写前对齐。 |
| 索引/查询 | `operationId` 唯一性由 CodeSpec（ParentElement scope）保证；按 operationId 审计查询走 Code 查找，不再依赖 `(ledger, operationId)` 应用索引作为唯一性来源。`migrationId` 仍用应用索引/EC 查询。 |
| 审计/undo | receipt 仍 append-only、不参与解析、不进用户 undo；作为 ledger 子元素随文档生命周期保留；删除 ledger 仍被禁止，workspace 删除只写 tombstone。 |

> 若 Owner 在 schema review 中选择“保留 aspect + 删除 CodeSpec”的备选方案，必须
> 同时删除本节 CodeSpec 行、恢复 `ElementOwnsMultiAspects`，并明确 `operationId`
> 仅由应用层唯一性保证；不得两种描述并存。本文推荐上述元素模型。

#### 2.3.4 Mate connector 身份（与 QUERY `MateConnectorAnchor` 收敛；G-08）

**决定（DESIGN；Owner 2026-12-06 已随 B0 批准；原 PENDING schema review）**：mate connector 的完整身份/输出 lineage
由 **QUERY §3.4 的 `MateConnectorAnchor` companion 唯一承载**；NAMING ledger 不新增
第二套 `MateConnectorIdentity` aspect，也不把 `OutputRef`/query 文本塞进 `NamedRecord`。

| 载体 | 内容 | 规则 |
|---|---|---|
| `NamedRecord(idKind="mateConnector")` | `stableId`、`recordState`、`ownerKind="featureInstance"`、`ownerKey=<ownerFeatureInstanceId>`、`origin`、`createdAt` 等最小索引字段 | 仅用于 ID-first 解析/生命周期/审计；不存 OutputRef、bodyId、query 文本或 lineage 全量 |
| `MateConnectorAnchor`（QUERY §3.4 companion） | `connector: MateConnectorRefV2`（`mateConnectorId` + 可选 `bodyId`/`ownerFeatureInstanceId`）、`outputRef: OutputRef`、`ownerQuery: QuerySpecV2`、`attachToQuery?: QuerySpecV2`、`lineage: MateConnectorLineage` | 唯一 rich carrier；`outputRef` 必须来自已物化 valid output，且 `outputRef.featureInstanceId` 与 `ownerFeatureInstanceId` 一致；`ownerQuery`/`attachToQuery` 是设计意图，持久于拥有 feature 的 params/QuerySpec（按 QUERY 规则），不在 ref 联合内 |
| `MateConnectorRefV2`（QUERY §1.2.1） | ID-only：`mateConnectorId` + 可选 `bodyId` + 可选 `ownerFeatureInstanceId` | 可进入 `PersistentRefV2`；rich payload 由 companion 携带，不得把 companion 字段持久化进 ref |

**硬规则**

- `identity.ts` 的 `MateConnectorRef`（`mateConnectorId + bodyId? + ownerFeatureInstanceId?`）
  只作 legacy/别名；权威形状收敛到 QUERY `MateConnectorRefV2` + `MateConnectorAnchor`。
  `mate.ts` 中完整形状只允许作为同一 companion 的类型来源，不得形成第三个持久形状。
- 不双写：同一 connector 不得同时持久 `ownerQuery`/`outputRef` 到 `NamedRecord` 和
  companion；`NamedRecord.ownerKey` 只是 `ownerFeatureInstanceId` 的索引副本，必须与
  companion 的 `connector.ownerFeatureInstanceId`/`outputRef.featureInstanceId` 一致。
- `bodyId` 解析校验：若 ref 带 `bodyId`，必须与 `outputRef` 解析出的 body 一致；不一致
  → `stale(revision)`/`unsupported(kind-unsupported)`，不得用“最近 body”回退。
- 生命周期：connector 随 owning feature 创建/删除；feature tombstone 时 connector 记录
  进入 tombstone/lineage，不删除 ledger；owner query 失效不静默改指。
- **G-08 收敛**：§7.1 G-08 的“两个 mate connector 形状”由本节 + QUERY §3.4 收敛；
  `identity.ts` 旧形状只读；新写只接受 `MateConnectorRefV2` + companion。仍待
  Owner/schema review/实现级契约评审，不宣称已实现。

### 2.4 索引（逻辑要求；物理索引待私有 schema ADR）

| 逻辑索引 | 键 | 用途 | 维护/校验 |
|---|---|---|---|
| stableId | `(ledger, stableId)` | 单 ID 解析/唯一性 | 写事务内查所有 recordState；冷开重建内存索引；ECDb 物理索引可选 |
| legacyKey | `(ledger, legacyKind, legacyKey, migrationId)` | 迁移幂等/报告 | 写事务内重验；重复 migrationId+legacyKey 复用或拒绝 |
| lineage adjacency | `(ledger, predecessorId)`、`(ledger, successorId)` | split/merge 收敛 | append-only；冷开重建邻接表 |
| topology binding | `(ledger, bodyStableId, topologyKind, persistentId, outputRevision)`；`(ledger, bindingKey)` | 旧 topology id/新 TopologyRef 解析 | 写事务内唯一性；per-output revision 绑定；唯一模型见 §2.7 |
| allocator | ledger 单例 | high-water/epoch | 同事务更新；不回退（undo restore 例外见 §3.2） |
| audit | `operationId`（BIS Code，ParentElement=`NamingLedger`）、`(ledger, migrationId)` | receipt/报告 | append-only；operationId 唯一性由 CodeSpec 承担；migrationId 由应用索引/EC 查询 |

- **物理 ECDb 索引**（是否建、索引名、列序）由私有 schema ADR 与规模测试决定；公开契约
  只要求“解析 O(1)（索引）或 O(ledger records)（冷开重建）”，不承诺具体索引名。
- 索引是**可丢弃派生**：打开文档时从 ledger/aspects 重建；不是第二事实源。
- 签名/legacy key 不建“签名唯一索引”作为身份；碰撞必须 `ambiguous`。

### 2.5 记录生命周期（tombstone 与 lineage）

```text
                 allocate
                    │
                    ▼
                 active ──modify──► active (recordRevision++)
                    │
        ┌───────────┼─────────────────────────┐
        │ delete    │ split                    │ merge(source)
        ▼           ▼                          ▼
   tombstoned    tombstoned + N successors   tombstoned + successor=target
   (no succ)     (split lineage)             (merge lineage)
        ▲
        │ undo-retire（补偿事务；仅当 ID 在已撤回 operation group 中被外部引用）
        │
   retiredUndo（保留 high-water；不得复用）

legacyUnresolved（旧引用无法唯一映射；只读；不得当作 active）
```

- `recordState ∈ {active, tombstoned, legacyUnresolved, retiredUndo}`。
- `tombstoned` 无 successor → `stale(deleted)`。
- `tombstoned` 有 successor：所有分支收敛到唯一 active target → `resolved(viaLineage=true)`；
  多目标/分支不完整/环 → `ambiguous(lineage)`。
- `legacyUnresolved` → `unsupported(legacy-unresolved)`，要求重选；不返回旧几何/旧 ID。
- `retiredUndo` → `stale(deleted)`；不用于正常设计；绝不重用。
- **B1 不 GC tombstone**；tombstone/lineage 保留用于 undo、审计、旧引用解析。未来 GC 必须
  Owner 批准 + 审计 + 可达性规则（D-B0-03）。
- workspace 删除：ledger 保留，`ledgerState="workspaceDeleted"`；解析返回
  `stale(missing|deleted)`，写路径 `NAME_WORKSPACE_DELETED`。

### 2.6 split / merge / ambiguous 规则

| 操作 | ID 规则 | Lineage | 解析语义 |
|---|---|---|---|
| delete | 当前 ID tombstone | 无 successor | 旧引用 `stale(missing|deleted)` |
| split | 每个后继承新 ID（≥2） | 旧 ID → 每个新 ID 的 `split` 边 | 旧引用只有所有后继收敛到唯一 active ID 才 `resolved(viaLineage=true)`；否则 `ambiguous(lineage)` |
| merge | 保留 target ID；其余 tombstone | 每个 source → target 的 `merge` 边 | 旧 source 引用沿 lineage 解析到 target；target 自身保持 |
| modify（非拓扑变化） | 保留 ID | 无 | 引用继续解析 |
| copy/fork/import | 全部新 ID | `remap`/`import` 映射 + source 字段 | 新文档内用新 ID；旧 source 不得跨文档隐式解析 |
| undo | 恢复操作前 ID/target | 撤回 allocation/tombstone/edge | 恢复原 ID；不把撤回的 ID 复用；被撤回的新 ID 标 `retiredUndo` |

**硬规则**

- split 必须一次生成 ≥2 个后继；后继描述符先校验签名，再分配，再 tombstone 旧 ID，
  全部在同一事务，避免半 split。
- merge 必须显式给出 targetId 且 target 在 sources 中；不得“选最大/最近/第一个”。
- lineage 环：写事务拒绝（`NAME_LINEAGE_CYCLE`）；读路径遇到损坏环 → `ambiguous(lineage)`；
  不得通过重排/忽略边修复。
- 用户可重命名记录显示名，`rename` 不改 ID/signature/lineage。
- **0/1/>1**：任何 singular ref 的解析结果 0 → stale；1 → resolved；>1 → ambiguous；
  不得 first/truncate/area/index/nearest/bbox 回退。

### 2.7 拓扑身份唯一载体（与 D-B0-04、Q-1、BIS-DESIGN §2.4.1 对齐；D-B0-04 已于 2026-12-06 批准）

> 本节给出 B0-FIX 采用的**唯一设计模型**；D-B0-04 已于 2026-12-06 由 Owner 批准
> （按需 `TopologyBinding`，不 per-face 默认）。B1 产品写仍受私有 schema review、
> shared 缺口处置与 paired release 约束；本批准不启用拓扑 v2 写本身。QUERY §3.2
> 的 face/edge/vertex 锚点与本节共用同一模型，不另造第二套拓扑身份。

**唯一模型（推荐，待 D-B0-04 批准）**

- `FaceId`/`EdgeId`/`VertexId` 是文档作用域的 opaque ID（`lbid_*`），其值即
  `TopologyBinding.bindingKey`；**不是** kernel `persistentId`、不是
  `LubanTopologyId{nodeId,entityId}`、不是 `ECInstanceId`。
- `TopologyBinding`（可选 aspect，按需创建；一旦 shared ID-only face/edge/vertex ref
  被持久化，就必须存在对应 binding）把 `bindingKey` 桥接到
  `(bodyStableId, topologyKind, persistentId, outputRevision)`：
  - `bodyStableId`：body 的 `stableId`（`BodyId`），必须与 ref 的 `bodyId` 一致；
  - `topologyKind`：`face | edge | vertex`；
  - `persistentId`：GS/kernel 在特定 output revision 内签发的 opaque 候选字符串；
  - `outputRevision`：该 binding 对应的逻辑输出 revision；
  - `signature`：只做 matcher，不得用于候选搜索；
  - `bindingState`：`active | tombstoned`（不新增第三套状态）。
- `TopologyIdMapRecord` 是**每个 output revision 的可丢弃派生 id-map**（BIS-DESIGN
  §2.8），由 GS 返回候选、MS 在写回事务内绑定；id-map 不是身份，不得替代
  `TopologyBinding`。
- `NamedRecord(idKind="topologyBinding")` 仅为跨 revision lineage 的按需记录；
  **默认不 per-face 建 NamedRecord**，避免规模爆炸；`bindingKey` 唯一性由命名服务/
  应用索引保证。

**分配与验证责任**

| 步骤 | 责任方 | 规则 |
|---|---|---|
| 分配 `bindingKey`（=FaceId/EdgeId/VertexId） | MS NamingService（唯一） | 与 output revision/body 写回同一事务；GS/UI 不分配 |
| 写 `TopologyBinding` | MS（写事务内） | 校验 bodyStableId、kind、persistentId、outputRevision；失败零写 |
| 产出 id-map 候选 | GS（纯函数） | 只返回 `persistentId` 候选；不签发稳定 ID、不写 ledger |
| 解析/校验 | NAMING resolver + QUERY anchor resolver | ID-first；binding 存在且 body/kind/revision/persistentId 一致；signature 仅命中后校验 |
| 冷开/重建索引 | MS | 从 ledger/aspects + `TopologyIdMapRecord` 重建；索引可丢弃 |

**解析语义（0/1/>1 与失败码）**

| 情形 | 结果/错误码 |
|---|---|
| 无 binding / binding 缺失 | `stale(missing)`；错误码 `NAME_STALE_MISSING`（legacy 入口可 `legacy-unresolved`） |
| bindingState=tombstoned | `stale(deleted)`；`NAME_STALE_DELETED` |
| 同一 `bindingKey` 有 >1 binding（损坏/重复） | `ambiguous(multiple-candidates)`；`NAME_DUPLICATE_ID`/`NAME_AMBIGUOUS_MULTIPLE`；不得取 first |
| `bodyStableId` 与 ref.bodyId/解析 body 不一致 | `stale(revision)`；`NAME_STALE_REVISION` |
| `outputRevision` 不匹配 pinned scope/output | `stale(revision)`；`NAME_STALE_REVISION` |
| id-map 缺失/不完整/重复/不含该 persistentId | 写回零写；读路径 `unsupported`/`NAME_RECORD_CORRUPT`；不得猜测 |
| signature 不匹配 | `stale(revision)`；signature 不得扩展候选 |
| ref 带裸 `nodeId/entityId` 或 kernel handle | `unsupported(positional-reference)`/`unsupported(kind-unsupported)` |

- 解析必须 ID-first：以 `bindingKey` 查询 binding，再校验 `bodyStableId`/
  `topologyKind`/`outputRevision`/`persistentId`；不得按 `persistentId`、签名、面积、
  最近点、数组下标反查身份。
- `outputRevision`/`persistentId` 的验证责任在 MS 写回事务与 resolver；GS 只提供
  候选，不决定绑定。
- **与 Q-1 的关系**：QUERY `FaceRefV2/EdgeRefV2/VertexRefV2` 的 `faceId/edgeId/vertexId`
  就是本节 `bindingKey`；`bodyId` 必须与 `bodyStableId` 一致。Q-1 批准时必须同时确认
  本模型，不得把 face/edge/vertex ref 改成裸 topology tuple。
- **与 BIS-DESIGN §2.4.1 的关系**：BIS-DESIGN 的“默认 TopologyIdMapRecord + 按需
  topologyBinding”与本节一致；本节把 `bindingKey` 明确为 shared ID-only ref 的
  ID 载体，并规定 0/1/>1/验证责任。BIS-DESIGN 的 `NamedRecord(idKind:"topologyBinding")`
  仅为按需 lineage，不是默认载体。

> **D-B0-04 未决时（历史）**：拓扑 v2 写不启用；legacy topology 只读；QUERY
> face/edge/vertex 锚点设计可评审但不运行。**2026-12-06 Owner 已选择按需
> `TopologyBinding` 作为唯一载体；per-face `NamedRecord` 未采用。** 拓扑 v2 写的
> 实际启用仍需 B1 实施门（私有 schema review、shared ID-only ref 接线、X-11 等）。

### 2.8 Schema review 检查清单

1. 所有 aspect 都有合法 owner（`ElementMultiAspect`/`ElementUniqueAspect`），不独立存在。
2. ledger 比被删除的 feature/sketch/body 活得更久；workspace 删除只写 tombstone。
3. CodeSpec/唯一性符合 §2.3.3；aspect 唯一性由应用层保证。
4. 关系 source/target multiplicity、polymorphic 约束、strength 显式；lineage 不用
   `ElementRefersToElements`；port 依赖用 EDE 子类（B3）。
5. schema 只 additive；不改既有属性类型/单位/含义；旧 reader 对未知高版本 fail-closed。
6. 解析/迁移需要的字段是显式 EC 属性，不只藏在 `jsonProperties`。
7. identity model 不进入用户可见 tab；用户 UI 不得删除/改名。
8. 不把 solved 坐标、compiled refs、topology id-map 写成设计事实或第二事实源。
9. 不手改生成产物/schema 工作区；schema 通过私有 schema ADR + 发布包编译。
10. 不新增 native 接口/native 证据；拓扑 `persistentId` 只作 opaque string。

---

## 3. ID 分配、Resolver、Preflight

### 3.1 ID 形态与命名空间

| ID | 建议格式 | 语义 |
|---|---|---|
| `documentToken` | 随机 GUID/128-bit opaque | 文档命名空间根；copy/fork/import 新生；in-place restore 保留 |
| `workspaceId` | 现有 scope UUID 或 legacy `ps-N`（opaque） | workspace 命名空间；不解析 `ps-` 语义 |
| `stableId` | `lbid_` + 128-bit 随机 hex（32 hex） | 文档作用域持久身份；不携带 kind/顺序/面积/workspace |
| `TopologyBinding.bindingKey` | 同 `stableId`（`lbid_`） | shared `FaceId/EdgeId/VertexId` 的 ID-only 载体；绑定 `(bodyId, topologyKind, persistentId)` |
| `migrationId` | D-B0-02 已批准：随机 `mig_` + 128-bit opaque（原建议含确定性 `sha256(plan)` 前缀，未采用） | 迁移批次/幂等/报告 |
| `operationId` | 服务端 opaque | operation group/receipt；不是 kernel GeometryOp |
| `creationOrdinal` | 非负 int | 非身份计数/诊断；不参与 stableId |
| preview ID | `preview:` + random | 仅 preview/preflight；不持久、不发下游 |

### 3.2 分配算法

```text
allocate(request, txn):
  1. authorize: actor/ACL/write lease/documented version gate
  2. validate: localKey unique; kind/scope/owner legal; workspace not deleted
  3. conflict check: stableId not present in ledger in ANY state
     (active/tombstoned/legacyUnresolved/retiredUndo)
  4. in same BriefcaseTxns/operation group:
       - generate random stableId (128-bit) with prefix
       - write NamedRecord(recordState=active, recordRevision=0, origin, ...)
       - write allocator high-water/creationOrdinal (diagnostic; not ID source)
       - write NamingOperationReceipt(operationId, allocatedCount, planDigest)
  5. any failure -> rollback entire group (zero allocation/tombstone/lineage)
```

- 分配只在 MS；GS/UI/Agent 不分配；客户端只提交 `localKey` + kind。
- **stableId 不是计数器**：128-bit 随机 + 文档命名空间；`highWater`/`creationOrdinal`
  只作诊断、重放检测、undo 边界；不编码进 stableId。
- **幂等**：若 AG4 `opId` 可用，同 `opId+localKey` 返回同一 stableId；否则至少保证同一
  operation group 内原子。跨请求完整幂等是 AG4/WP-10 依赖，B1 不宣称已交付。
- **preview**：`preview:` 前缀 + `previewOnly:true`；不写 ledger、不发下游作为引用；
  commit 重新分配真实 ID 并重验 plan。
- **并发**：沿用写租约/ACL；写事务内重验 base token/planDigest/lease；不一致零写。
- **exact restore（事务补偿）**：同一事务失败回滚时 allocator/records 一并回滚；这是内部
  补偿，不是用户可见 restore。
- **undo restore**：恢复操作前记录/ID；high-water 不回退；被撤回的新 ID 标 `retiredUndo`。
- **in-place restore**：保留目标点已有 ID/tombstone；不分配新 ID。
- **copy/fork/import**：新 documentToken/ledger；全部 ID 重生成；写
  `sourceStableId/sourceDocumentToken` + `remap` lineage/映射；不得隐式跨文档解析。
- **import**：B1 可暂不启用 `ImportMapping`；启用时按 BIS 设计包 §4.3 与 AG3/WP-21。

### 3.3 四态 resolver

| status | reason | 含义 | 结果携带 target？ |
|---|---|---|---|
| `resolved` | — | 恰好 1 个目标；`viaLineage?` 表示经 tombstone/lineage 解析 | 是 |
| `stale` | `missing` | 记录不存在/从未分配 | 否 |
| `stale` | `deleted` | tombstone 无 successor，或 undo-retire | 否 |
| `stale` | `revision` | 目标存在但 revision/signature 与引用记录不一致 | 否 |
| `ambiguous` | `signature-collision` | 签名命中 >1 候选（仅 legacy signature-only 路径） | 否（只给 candidateIds） |
| `ambiguous` | `lineage` | split/merge 多后继或分支不收敛/环 | 否 |
| `ambiguous` | `multiple-candidates` | resolver 返回 >1 目标（general） | 否 |
| `unsupported` | `reference-required` | 无引用对象 | 否 |
| `unsupported` | `invalid-id` / `invalid-ref` | ID/引用格式非法 | 否 |
| `unsupported` | `positional-reference` | 引用含 area/index/ordinal/centroid/nearest 字段 | 否 |
| `unsupported` | `vertex-unsupported` | 该顶点类型无稳定身份 | 否 |
| `unsupported` | `kind-unsupported` | 当前版本不支持该引用种类 | 否 |
| `unsupported` | `schema-version` | 记录/schema 版本高于 reader | 否 |
| `unsupported` | `legacy-unresolved` | 旧引用无法唯一映射 | 否 |
| `unsupported` | `missing-scope` | 跨文档/版本引用缺 scope 或 `inherit` 无法物化 | 否 |
| `unsupported` | `head-fallback-denied` | pinned ref 目标不可用且 resolver 试图回退 head | 否 |

**解析规则**

1. **ID-first**：有 `stableId/regionId/bindingKey` 时只按 ID 解析；signature 只在 ID 命中后
   做一致性校验。不得先按 signature 找候选再赋 ID。
2. **legacy signature-only 路径**（只读 dual-read）：恰好 1 个 active 同签名候选 →
   `resolved`；>1 → `ambiguous(signature-collision)`；0 → `stale(missing)`；出现 positional
   字段 → `unsupported(positional-reference)`。
3. **revision 校验**：引用带 `revision/sketchRevision/paramsVersion` 时目标记录必须匹配；
   不匹配 → `stale(revision)`；不得用“最新 revision”替代。
4. **lineage**：tombstone successor 图所有分支必须 `resolved` 且收敛到唯一 active target；
   否则 `ambiguous(lineage)`；无 successor → `stale(deleted)`。
5. **scope**：持久引用必须物化完整 `RefScope`；跨文档/跨 version 缺任意 scope 字段 →
   `unsupported(missing-scope)`；`versionRef.kind="pinned"` 找不到精确目标 →
   `stale(missing)`，绝不 head fallback；B1 只支持同文档/当前 workspace。
6. **cardinality**：face/edge/vertex 解析结果 0 → `stale(missing)`；1 → `resolved`；
   >1 → `ambiguous`；vertex 无稳定身份 → `unsupported(vertex-unsupported)`。
   拓扑载体/`bindingKey`/`outputRevision`/`persistentId` 的唯一模型与验证责任见 §2.7；
   不得按 `persistentId`/签名/面积/最近点反查身份。
7. **read 纯度**：resolver 读路径不得分配 ID、不得迁移、不得触发 rebuild、不得写 ledger。

### 3.4 Preflight

```text
preflight(request):
  ctx = bindScope(baseVersionRef, workspaceRef)          // 只读
  validate localKeys/kinds/scopes/owners                  // 纯函数
  classify all legacy dependent refs                      // 只读；不迁移
  resolve all dependent refs                              // 必须恰好 1 或显式失败
  validate split/merge successor plan (≥2 / target in sources)
  idPlan = preview-only random IDs (preview: prefix)       // 不持久
  if any validation/resolve failure:
     return { status:"fail", blockers, planDigest:null, idPlan:null }
  return {
     status:"pass",
     planDigest: sha256(canonical(validated, refs, idPlan, ctx)),
     idPlan, baseVersionRef, preflightOnly:true
  }
```

- preflight 不打开写事务、不写 ledger、不分配真实 ID、不迁移、不 rebuild/几何物化。
- `planDigest` 绑定 base version + 输入 + resolver/config；commit 必须携带同一 digest；
  base 变化或 digest 不匹配 → 重新 plan 或拒绝，不得“照旧提交”。
- 失败报告逐引用给 `status/reason/ref/candidates?`；UI 可显示“重选”入口，但不得自动重选。
- 旧文档 preflight 只能读 legacy；需要迁移才能继续时返回
  `legacy-unresolved`/`migration-required`，不得静默写。
- preflight 报告默认不持久化；如需审计，只写 `NamingOperationReceipt` 摘要（不含几何/
  表达式明文），receipt 不参与解析。

### 3.5 解析/写入权威矩阵

| 动作 | MS（唯一可写） | GS（纯函数） | UI/viewer |
|---|---|---|---|
| 分配 `stableId`/`BodyId`/`PartId`/`FeatureInstanceId`/`RegionId`/`bindingKey` | **唯一** | 禁止 | 禁止 |
| 生成 `entityProvenance`/`topologyIdMaps` | 消费/校验/绑定 | 返回候选 | 禁止 |
| 写 ledger/tombstone/lineage/legacy mapping | **唯一** | 禁止 | 禁止 |
| 文档锚点解析 | **唯一** | 禁止回调 MS | 禁止 |
| op-local 查询求值 | 禁止（看不到计划内新实体） | **唯一**（AG3） | 禁止 |
| 持久引用写入 params/QuerySpec | **唯一**，写事务内 | 禁止 | 只发 `localKey`/seed |
| 选择权威 | 不新增 | 禁止 | 唯一现有 `store.canvas.selection` 投影 |

- MS 是唯一持久 ID 分配者；GS 的 id-map 条目只是候选，必须由 MS 在写回事务内绑定。
- 不新增第二套数据库、undo、选择权威、QueryEngine；GS/op-local 仅 AG3。
- `PartRef ≠ BodyRef`；composite part 独立 PartId；mate connector 身份由 OutputRef +
  BodyId + owner/attachTo query lineage 组成（AG1/AG2 冻结形状，AG6 实现）。B0 收敛：
  `NamedRecord` 只存最小 ID/owner 索引，完整 rich payload 由 QUERY §3.4
  `MateConnectorAnchor` companion 唯一承载（见 §2.3.4）。

---

## 4. Legacy dual-read 与迁移

### 4.1 旧来源与 legacy token

| 旧来源 | legacyKind（建议） | legacyKey 规范 | 允许的 evidence | 失败结果 |
|---|---|---|---|---|
| 旧 feature `stableId`（1.0.3 显式 `LubanCAD.Feature.stableId`） | `featureStableId` | `featureElementKey + ":" + stableId` | 唯一映射到 `FeatureInstanceId` 记录 + OpLog/history 证明无破坏性编辑 | `legacy-unresolved` + 重选；不得回退 `FeatureTreeEntry.id` |
| 旧 1.0.2 feature 仅 FederationGuid | `featureFederationGuid` | `featureElementKey + ":" + federationGuid` | 唯一 FederationGuid/OpLog + 无破坏性编辑 | `legacy-unresolved` |
| 旧草图实体/约束局部 int | `sketchLocalInt` | `sketchId + ":" + localId` | OpLog/history 创建记录 + `preMigrationHash/revision` + 无破坏性编辑 | `legacy-unresolved`；不得按“当前唯一”映射 |
| 旧草图子实体 `{entity,part,index}` | `sketchSubRef` | canonical `{entity,part,index}` + `sketchId` | 对应 `(SketchVertexId, role)` 唯一 + revision 证据 | `legacy-unresolved` |
| region 面积下标 | `regionAreaIndex` | `sketchId + ":" + areaIndex + ":" + sketchRevision` | 精确 sketchRevision + regionId/signature + extractorVersion；仅 area index 不是 evidence | `legacy-unresolved`；无 index fallback |
| 裸 `{nodeId,entityId}` | `topologyNodeEntity` | `bodyKey + ":" + nodeId + ":" + entityId` | 命名记录/topology id-map + 同 output revision 唯一映射 | `stale(missing)`/`legacy-unresolved` |
| `BodyRef.bodyKey`（ECInstanceId） | `bodyEckey` | `bodyKey` | body 元素存在 + 唯一 `BodyId` 命名记录 + 无 copy/fork 变化 | `legacy-unresolved`；copy/fork 后不得改写指向 |
| 旧 `FeatureTreeEntry.id` | `featureTreeId` | `featureTreeId` | **不作为 evidence** | 直接 `legacy-unresolved`；禁止回退 |
| 旧 `FilletEdgeRef`/面引用 | `topologyNodeEntity` | 同上 | 同上 | 同上 |
| 旧变量整表（仅命名相关引用） | `variableTableEntry` | `name + ":" + tableElementKey` | OpLog/创建序唯一推定 position | `legacy-unresolved` + 人工复核 |
| 旧表达式 v1（参数域） | `expressionV1` | owner/field | 字段默认单位/量纲明确 | 保持 v1 只读；不静默重解释（B2） |

**硬规则**

- `bodyKey`、`ECInstanceId`、`FeatureTreeEntry.id`、kernel FaceId/EdgeId、数组下标、
  面积/质心/最近点/包围盒只作 **legacy token**；不得进入新写 `PersistentRef`、QuerySpec、
  v2 params 或 selection 持久化。
- `LegacyNameMapping` 必须记录 `migrationId`、`evidenceHash`、`preMigrationHash`/
  `preMigrationRevision`、`extractorVersion`（region）、`resolution` 与 target 字段。
- 旧 `FeatureTreeEntry.stableId` 只有在唯一映射到 `FeatureInstanceId` 记录时才可作为
  evidence；缺失时不得回退 `id`/FederationGuid 猜测。

### 4.2 迁移判定树（默认拒绝）

```text
classifyLegacyRef(ref, doc):
  evidence = verifiable provenance
    // 允许：OpLog/history snapshot、naming-ledger record、stableId/regionId、
    //       同 output revision 的 topology id-map
    // 拒绝：current-inventory uniqueness、面积/下标/最近点/质心/bbox
  if evidence == none -> legacy-unresolved
  if destructiveEditSinceReference != false -> legacy-unresolved
  if referenceRevision/currentRevision missing -> legacy-unresolved
  if preMigrationHash/revision mismatch -> legacy-unresolved
  if positional legacy key and revision changed -> legacy-unresolved
  candidates = resolveUniqueUnderEvidence(ref)
  if candidates.length == 1 -> unique
  if candidates.length > 1  -> ambiguous
  -> missing
```

> 输出严格使用 §2.3.1 的 `LegacyNameMapping.resolution` 枚举
> （`unique/ambiguous/missing/unsupported`）；`mapped` 只是 UI 文案。

- **两个必要条件（AND）**：可验证 provenance + 迁移前 hash/revision 证明无破坏性编辑；
  缺任一即 unresolved。
- “破坏性编辑”对草图至少包括：删除/新增实体、删除/新增/重排 loop、改变 region 提取结果的
  几何/约束变更、split/merge、trim/extend。对 topology：split/merge/consume/delete/replace。
- **region 面积下标**：即使 `sketchRevision` 未变，也必须存在 `regionId` 或可校验
  `RegionSignature`；仅 area index 不构成 evidence。
- **cross-sketch**：必须带 `sketchId` + 源 `sketchRevision`；不得全局按 localId 搜索。
- **split/merge**：只按显式 lineage；无 lineage 的多后继 → `ambiguous`，不得选最大/最近/
  第一个。
- **feature**：旧 `stableId` 映射到 `FeatureInstanceId` 必须唯一；否则 unresolved。

### 4.3 迁移步骤

| 阶段 | 动作 | 写入 | 退出条件 |
|---|---|---|---|
| M0 inventory | 只读扫描旧文档引用（feature stableId、sketch local int、region area index、topology node/entity、bodyKey） | 0 | 引用清单 + 每项 SHA-256/生成规则 |
| M1 dry-run | 逐引用分类/候选/blocker；计算 `migrationId` 与 `planDigest` | 0 | 每项 resolution=`unique/ambiguous/missing/unsupported`；报告可回放 |
| M2 backup/checkpoint | 备份/checkpoint 证据；确认 schema/versions | 外部备份 | `backupEvidenceKey` 有效 |
| M3 apply（仅 resolution=`unique`） | 维护事务写 `LegacyNameMapping` + `NamingOperationReceipt`；按需建 v2 ref/record；**不改旧字段** | ledger/mapping/receipt | 全部 unique 成功；失败零写或整组补偿 |
| M4 verify | 冷开、逐引用重解析、计数、spot check、0 silent retarget | 0 | 所有 unique 精确解析；其余保持 legacy 只读 |
| M5 rollback/exit | 关闭 v2 写；旧 reader 只读；保留 v2 记录/tombstone/mapping；必要时从 checkpoint 恢复 | 0/外部恢复 | 旧文档可读；无 schema downgrade；无静默改指 |

- **触发**：B1 默认只读；显式维护命令或首次对某对象执行 v2 写时 lazy migration（只迁移被
  触碰对象及其依赖闭包，不批量改写整库）。
- **幂等**：`migrationId + legacyKind + legacyKey` 是幂等键；重复执行不得重复分配/写边；
  已有映射直接复用或明确拒绝。
- **不进用户 undo**：迁移/重建不进入用户 undo 栈；失败零写；破坏性 remap/拒绝/报告写审计。
- **不做批量改写旧文档**：除非 Owner 批准迁移方案 + 备份 + 回滚 + 时限例外。
- **migrationId（D-B0-02：Owner 2026-12-06 已批准随机 `mig_` + 128-bit）**：服务端生成
  随机 `mig_` + 128-bit opaque；幂等键 `migrationId+legacyKind+legacyKey`。原备选
  确定性 `mig_` + sha256(canonical(plan inputs)) 未被采用。

**实施切片（2026-12-07，私有 backend，StandaloneDb-only；G7）**：文档级维护 CLI
`migrate-lubancad` 已实现文档版本子集 + **M1 NAMING 数据迁移切片**（仍不是完整
产品迁移：params/sketch 内容与 RPC/UX 未接）：

- `--dry-run`：只读清点 schema/版本记录/Feature stableId/params/sketch/variables/
  bodies/naming 计数、可迁移性 blockers、unmapped 组与备份需求；零写；输出确定性
  `inventoryDigest`（不含时间戳/随机 migrationId）。
- `--apply --backup <path>`：`--backup` 必填，无备份拒绝；先复制目标文件并写
  `<backup>.manifest.json`（sha256/字节数/迁移前 schema/记录版本/migrationId），
  再在目标同目录 staging copy 上执行显式 `namingV2:true` / `1.0.4` 迁移
  （additive schema + `Feature.stableId` 回填 + current 记录），成功后原子替换目标；
  迁移/verify 失败时目标文件不变、备份保留、staging 清理，可换备份路径重试。
  幂等（已 current no-op）；报告计数/哈希/unmapped/audit。
- `--verify`：只读校验 schema=1.0.4、必需类/属性、单条 current 版本记录、
  `Feature.paramsVersion` 单权威（含 ParamsEnvelope 一致性）。
- `--rollback --backup <path>`：只接受带 manifest 且 sha256/源路径/迁移前版本状态
  全部匹配的迁移前备份，做文件级恢复并只读复验；**不做 schema downgrade 操作**。
- **M1 NAMING 数据迁移（2026-12-07，StandaloneDb-only）**：文档版本 current 后，
  同一维护命令为 legacy 身份写 `NamedRecord` + `LegacyNameMapping`（feature/body），
  并为有持久 topology id-map 证据的 face/edge/vertex 写 `TopologyBinding`。
  - **只迁移 unique 证据项**：feature 需显式 `Feature.stableId`（1.0.3）或
    FederationGuid 回填值、scope 内唯一、非 discarded OpLog 历史且无未撤销
    `deleteFeature`；body 需 authored active BodySolid + BIS FederationGuid；
    topology 需 `--evidence` 提供的迁移前 id-map（`bodyKey` + `outputRevision` +
    `topologyKind/persistentId/nodeId/entityId`）。其余（无 OpLog、重复、consumed/
    orphan、无 id-map、kind/revision 不符）保持 `legacy-unresolved` 只读，报告为
    `unsupported`/`ambiguous`/`missing`，**不按当前唯一 ID/area/index/nearest 猜**。
  - **写入门**：canonical `lbid_`（128-bit）、文档作用域、`workspaceId` 一致；
    `LegacyNameMapping.resolution` 只用 `unique/ambiguous/missing/unsupported`，
    只有 unique 写映射；`migrationId+legacyKind+legacyKey` 幂等（同目标跨批次复用、
    不同目标 fail-closed）；Tombstone/`retiredUndo` 记录不复用/不复活，split 多后继
    不选首条；lineage 环 blocked；`TopologyBinding` 校验 body/kind/persistentId/
    outputRevision 与 0/1/>1，tombstoned binding 不复活。apply 在单事务内提交，
    失败零写；CLI staging/备份/回滚与 document-version 切片共用。
  - **报告/备份**：`namingMigration` 计划/结果（totals、pending、per-entry
    resolution/evidenceHash/preMigrationHash/revision、digest）进入 CLI JSON；
    备份 manifest 增 `namingPlanDigest`/`evidenceSha256`；`--evidence <path>` 为
    dry-run/apply/verify 的显式证据输入（非法/缺失结构化拒绝、目标零写）。
  - **范围边界**：P-3 的 `ParamsEnvelope`/`VariableTable`/`VariableRow`、Sketch
    实体/约束/region 身份（M2/M3）、Part/composite PartId 身份均**未迁移**；
    这些 v1 数据在报告中列为 unmapped 并保持 legacy 只读。BriefcaseDb checkpoint/
    远端备份、产品 UI 提示/操作 UX、真栈 e2e 与发布仍未接。**1.0.4 仍非默认产品
    版本；不宣称产品迁移完成。**
- **测试**：StandaloneDb 1.0.3/1.0.2 fixture；dry-run 零写、无备份拒绝、apply/
  幂等/1.0.4 no-op、部分迁移重试、verify、rollback/恢复、未知高版本拒绝；
  NAMING 覆盖 feature stableId/无 OpLog、active/consumed body、face/edge/vertex
  id-map、0/1/>1、tombstone binding、重复 stableId、lineage 环、分裂多后继、
  retiredUndo、冲突映射、copy/fork 文档作用域、损坏 ledger、evidence 校验与
  `--evidence` CLI 接线。定向 vitest **6 files / 83 tests PASS**（NamingMigration 18、
  LubanCad104 13、CLI 13 + NamingService/NamingSchema/FeatureStableIdentity 回归），
  `tsc`/`npm run build` PASS，changed-files eslint 0，package.json/pnpm-lock 未改。
  仍非产品/真栈/Gate 证据。

### 4.4 旧 fixture 清单（纯文档表；产品证据待补）

| Fixture ID | 覆盖 | dual-read 期望 | 迁移期望 | 回滚期望 |
|---|---|---|---|---|
| F-NAM-01 | `legacy-1.0.2`：feature 无 stableId，仅 FederationGuid | 读旧 params；FeatureTreeEntry.id 只作显示；stableId 可回退 FederationGuid 只读 | 无唯一映射 → `legacy-unresolved` | 旧 reader 只读；不改旧字段 |
| F-NAM-02 | `legacy-1.0.3`：显式 `Feature.stableId` | 读 stableId；唯一映射到 `FeatureInstanceId` | resolution=`unique` 或 `ambiguous`；不得回退 id | mapping 保留；旧字段不变 |
| F-NAM-03 | 草图局部 int（删除最高 ID 后新建同 ID） | 旧 int 只读 | 默认 unresolved；不得按“当前唯一”映射 | 旧草图可读 |
| F-NAM-04 | 草图子实体 `{entity,part,index}` | 旧 subref 只读 | 唯一 `(VertexId,role)` + revision 证据才 resolution=`unique` | 旧状态保留；不 nearest-point |
| F-NAM-05 | region 面积下标（loop 重排） | 旧 area index 只读 | 无 regionId/signature/revision 证据 → unresolved；无 index fallback | 旧 region 只读 |
| F-NAM-06 | cross-sketch `endVertexRef`（pinned revision） | 精确端点解析或显式 stale/ambiguous | 唯一持久 vertex + revision 证据才 resolution=`unique` | undo/冷开后原 ID |
| F-NAM-07 | 裸 `{nodeId,entityId}` topology id | 旧 id 只读；同 output revision id-map 唯一映射 | 多候选 → ambiguous；无 id-map → unsupported | 旧 topology 只读 |
| F-NAM-08 | `BodyRef.bodyKey`；copy/fork 后 bodyKey 变化 | 旧 bodyKey 只读映射（有命名记录时） | 新文档不隐式解析 → stale/missing | 旧 bodyKey 只读；不按新 key 改指 |
| F-NAM-09 | 旧 `FilletEdgeRef`/面引用 | dual-read；v2 用 TopologyRef/Binding | 不得同名改形；旧字段只读 | 旧载荷可读 |
| F-NAM-10 | Shell/MoveFace/Draft/Mirror/Extrude 旧面引用 | 旧字段只读 | 唯一映射才迁移；否则 unresolved | 旧字段保留 |
| F-NAM-11 | `FeatureTreeEntry.id` only（无 stableId/无 evidence） | 显示可用 | 直接 unresolved；禁止回退 id | 旧树可读 |
| F-NAM-12 | mixed-version 六组合（old/new client × backend） | 允许时 v2 字段完整往返 | 拒绝时零写；旧 writer 不 strip | 关闭 v2 写；v2 文档只读 |
| F-NAM-13 | copy/fork/restore-as-copy | 新 token/新 ID/显式映射 | source 引用不得跨文档隐式解析 | 目标文档独立；source 不变 |
| F-NAM-14 | pattern/mirror body identity | 每实例新 ID；`instanceIndex` 非身份 | reapply 按 FeatureInstanceId；不得按 index 重用 | undo 恢复原 ID |
| F-NAM-15 | corrupt ledger/aspect、重复 ID、lineage 环 | fail-closed + 审计 | 零写；不选候选/不降级 | 旧数据可读（若未损坏） |
| F-NAM-16 | 未知高 schema/namingRecordSchemaVersion | `unsupported(schema-version)` | 不降级/不猜测 | 只读/拒绝 |
| F-NAM-17 | workspace 删除 | ledger 保留 + `workspaceDeleted` tombstone | 写路径 `NAME_WORKSPACE_DELETED` | ledger 保留；解析 stale |
| F-NAM-18 | 1.0.4/v2 文档被旧 backend/旧 client 打开 | 旧 writer 拒绝/只读 | 不得 strip v2 字段 | 关闭 v2 写；旧 reader 只读 |

- 所有 fixture 必须记录 SHA-256/生成规则/预期结果；不得修改断言或 expectedOutcome 放水。
- 公开仓只放可公开 fixture；私有证据以受控指针回填类别级结果，不写私有路径/源码/native 证据。

### 4.5 回滚与保留

| 项 | 回滚行为 |
|---|---|
| v2 写开关 | `namingV2` 默认 off；关闭后新分配停止；旧读路径保留；ledger 只读 |
| 旧 reader | 保留 dual-read；旧文档可读；不自动迁移 |
| v2 记录 | 已写 `NamedRecord`/lineage/mapping 只读；不删除；不 schema downgrade |
| tombstone | 保留；不 GC；不恢复为 active；undo 只恢复操作前状态 |
| LegacyNameMapping | 保留 append-only；回滚后旧 reader 忽略 mapping；报告可回放 |
| 迁移中断 | 从备份/checkpoint 恢复；旧文档不变；不产生半迁移可静默使用状态 |
| copy/fork/restore-as-copy | 目标文档独立；source 不变；旧 source 引用不得隐式解析到 target |
| schema | 只 additive；不回退版本；不删除类/属性 |

- **不可静默改指**：任何回滚/迁移失败都必须保留旧字段并以 `legacy-unresolved`/stale 暴露；
  不得用“当前唯一/最近/最大”兜底。
- **保留策略（D-B0-03：Owner 2026-12-06 已批准 B1 不 GC）**：B1 不 GC
  tombstone/lineage/mapping/receipt；未来 GC 需 Owner 批准 + 审计 + 可达性规则；
  `legacyUnresolved` 与迁移报告保留到 Owner 批准的期限。

### 4.6 失败模式与零写

| 失败 | 持久写 | 输出/消费 | 恢复 |
|---|---|---|---|
| schema/params/IR 非法 | 0 | 无 | 结构化错误 |
| preflight 失败 | 0 | 无 | 返回 blockers；重选/修订 |
| commit stale base/lease/planDigest | 0 | 拒绝 | 重新 plan/刷新 |
| 重复 stableId/allocator replay | 0 | 拒绝 | 审计；人工修复 |
| lineage 环/多后继不收敛 | 0（写）；读 ambiguous | 阻断下游 | 修复 lineage；重选 |
| legacy 无法唯一映射 | 0（不改旧文档） | `legacy-unresolved` + 重选 | 旧只读；报告可回放 |
| 迁移部分失败 | 0 或整组补偿 | 旧只读 | 备份/checkpoint 恢复 |
| workspace 删除 | 0（ledger tombstone） | `NAME_WORKSPACE_DELETED` | ledger 保留；只读 |
| 未知高 schema/params/contract | 0 | `unsupported(schema-version)` | 升级 reader；不降级 |
| receipt/journal 损坏 | 0 | `NAME_RECORD_CORRUPT` | 只读；审计；不猜测 |

- 一个逻辑组可含多物理事务；失败按逆序补偿；补偿全部成功才可返回“失败且无变更”。
- `partial` 默认仅诊断、不持久；B1 命名不产生 partial 设计事实。
- preview/cancel/no-op/准入失败不进入用户 undo 栈。

---

## 5. 测试计划（StandaloneDb / 契约 / 真栈）

### 5.1 证据等级与规则

- 等级：**U** 单元/契约；**S** StandaloneDb 集成；**E** 真栈 e2e；**F** 负例/故障注入；
  **V** 视觉/性能。
- 触碰 iModel/RPC/schema/事务的改动必须有 **S+E**；禁止 jsdom-only 宣称完成。
- `scripts/map-harness` 与 shared reference runtime 只作设计输入；产品测试必须重新执行并附
  真实证据。
- 所有 AT 当前 **Not run**；本表是计划，不是通过声明。

### 5.2 Unit / contract（U）

| ID | 场景 | 期望 | 映射 |
|---|---|---|---|
| NAM-B0-U-01 | stableId 格式/不透明/唯一/不复用/high-water | 随机 ID 不携带语义；重复分配冲突；undo 不回收 | N1,N3; AT-01 |
| NAM-B0-U-02 | 记录状态机/tombstone/lineage 收敛/环 | 四态；环/多后继 ambiguous；无 target | N1,N2,N3; AT-01/02 |
| NAM-B0-U-03 | split/merge/copy/fork/import remap | successor/target/map 正确；无隐式跨文档 | N2,N4; AT-01/11 |
| NAM-B0-U-04 | signature matcher/碰撞 | 只校验 ID 命中；碰撞 ambiguous；无 area/index | N1,N2; AT-02 |
| NAM-B0-U-05 | RefScope 完整物化/缺 scope/head fallback | missing-scope/head-fallback-denied；无 head | N1,N5; AT-01 |
| NAM-B0-U-06 | topology 0/1/>1；vertex unsupported | 0 stale/1 resolved/>1 ambiguous；顶点显式 unsupported | N1,N6; AT-10 |
| NAM-B0-U-07 | legacy classifier 证据规则 | 默认 unsupported/legacy-unresolved；provenance+无破坏才 resolution=`unique` | N7; CH-N1 |
| NAM-B0-U-08 | Region ID-first/area index 拒绝 | ID 唯一才 resolved；area index → unresolved | N2,N7; AT-02 |
| NAM-B0-U-09 | body/part/output/feature instance 生命周期 | modify 保留；consume tombstone；instanceIndex 非身份 | N6; AT-01/10/21 |
| NAM-B0-U-10 | preflight planDigest/零写/失败 blockers | 失败零写；commit 同 digest | N8; AT-06/11 |
| NAM-B0-U-11 | 错误码四态映射/失败无 target | stale/ambiguous/unsupported 不折叠；无 target | N1; AT-01 |
| NAM-B0-U-12 | schema 版本/未知高版本 | fail-closed；不降级 | N8; AT-03 |

### 5.3 StandaloneDb（S）

| ID | 场景 | 期望 | 映射 |
|---|---|---|---|
| NAM-B0-S-01 | schema import/类/aspect/关系往返/冷开 | 所有身份记录可读；无幽灵记录 | N1,N3; AT-01 |
| NAM-B0-S-02 | DocumentIdentity/NamingLedger/NamedRecord CRUD | ledger 随文档；workspace 删除 tombstone | N5; AT-01 |
| NAM-B0-S-03 | split/merge/delete/undo-retire + lineage | 精确解析或 ambiguous/stale；high-water 保持 | N1,N2; AT-01/02 |
| NAM-B0-S-04 | allocator exact restore vs undo restore vs copy | 三种语义不混；copy 新 ID；undo 不复用 | N3,N4; AT-01/11 |
| NAM-B0-S-05 | preflight 零写/commit 同 plan/stale plan | 失败零写；digest 不匹配拒绝；无半分配 | N8; AT-06/11 |
| NAM-B0-S-06 | 旧 fixture dual-read/迁移/回滚 | 旧文档可读；唯一映射才迁移；失败可回滚 | N7; AT-03/11 |
| NAM-B0-S-07 | copy/fork/import/restore-as-copy | 新 token/ledger/ID/映射；source 不变 | N4,N5; AT-01/11 |
| NAM-B0-S-08 | mixed-version writer gate（六组合） | 拒绝时零写；允许时 v2 字段完整 | N8; CC-1 |
| NAM-B0-S-09 | 损坏 ledger/aspect/重复 ID/lineage 环/未知高 schema | fail-closed；零写；审计 | N1,N8; AT-01/03 |
| NAM-B0-S-10 | workspace 删除/恢复 | ledger 保留；解析 stale；写拒绝 | N5; AT-01 |
| NAM-B0-S-11 | TopologyBinding（若采纳）绑定/回读/多候选 | tuple 唯一；多候选 ambiguous；不 per-face 爆炸 | N1,N6; AT-10 |
| NAM-B0-S-12 | migration dry-run/apply/report replay | dry-run 零写；apply 幂等；报告可回放 | N7; AT-03/11 |

### 5.4 真栈 e2e（E）

| ID | 场景 | 期望 | 映射 |
|---|---|---|---|
| NAM-B0-E-01 | 草图引用 → extrude/revolve/hole → 冷重开 | 引用精确/失败结构化；0 silent retarget | N1; AT-01/02/10 |
| NAM-B0-E-02 | 删除/split/merge/copy/fork/restore + 冷重开 | 所有引用结构化；无静默改指 | N1–N7; AT-01/02/11 |
| NAM-B0-E-03 | body/part/output + mate connector ≥3 消费接口 | revision 绑定；round-trip 或 fail-closed | N6; AT-10/21 |
| NAM-B0-E-04 | undo/redo/push 边界 | 一动作一 undo；内部 rebuild 不可见；push 边界诚实 | N3; AT-07 |
| NAM-B0-E-05 | 旧 1.0.2/1.0.3 文档只读/迁移/回滚 | 旧库可读；未解析重选；无批量改写 | N7; AT-03/11 |
| NAM-B0-E-06 | pattern/mirror reapply | FeatureInstanceId 持久；instanceIndex 非身份；冷开/undo 不串 | N6; AT-04/18 |
| NAM-B0-E-07 | 旧 topology/FilletEdgeRef/face refs 迁移 | 唯一映射或 fail-closed；无 nearest/area | N1,N7; AT-02/10 |
| NAM-B0-E-08 | mixed-version v2 文档被旧/新 client 打开 | 旧 writer 不 strip；拒绝时零写 | N8; CC-1 |

### 5.5 负例/故障（F）

| ID | 场景 | 期望 | 映射 |
|---|---|---|---|
| NAM-B0-F-01 | 重复 stableId/allocator replay/ID 复用 | 结构化拒绝；零写；审计 | N1/N3; AT-01 |
| NAM-B0-F-02 | lineage 环/多后继不收敛/merge target 不在 sources | ambiguous/拒绝；不选 first | N2; AT-01/02 |
| NAM-B0-F-03 | 缺失/损坏 ledger/aspect/记录 | fail-closed；不降级；审计 | N1/N8; AT-01/03 |
| NAM-B0-F-04 | 未知高 schema/params/contract | 结构化拒绝；不降级/猜测 | N8; AT-03 |
| NAM-B0-F-05 | preflight/commit stale plan/base | 零写；重 plan | N8; AT-06/11 |
| NAM-B0-F-06 | 旧 writer/未知键 strip | 拒绝写；fixture 捕获丢字段 | N8; CC-1 |
| NAM-B0-F-07 | localId 复用/area reorder/bodyKey 变化/topology 多候选 | legacy-unresolved/ambiguous/stale；无 fallback | N7; AT-02/03/10 |
| NAM-B0-F-08 | 读路径写/预检写/无权限写 | 零写；403/结构化；审计 | N8; AT-14 |
| NAM-B0-F-09 | 删除被引用实体/旧文档破坏性编辑 | preflight 阻断零写；unresolved/重选 | N1/N8; AT-02/06 |
| NAM-B0-F-10 | workspace 删除后写/解析 | 写拒绝；解析 stale；ledger 保留 | N5; AT-01 |

### 5.6 只读检查结果（B0 文档不应改变哈希）

在本文创建前后运行以下只读检查：

| 命令 | 结果 |
|---|---|
| `node scripts/check-modeling-freeze.mjs` | PASS；`modeling-contract/1`；31 modules；`sha256:5d96a8ce5d16...`；exit 0 |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；`LubanFeatureRpcInterface 1.87.0`、`LubanRpcInterface 1.1.0`、`IPC 1.1.0`、`modeling-contract/1`；`source.dirty=true` 警告（ci 允许；release 会拒绝）；exit 0 |
| `node scripts/check-contract-freeze.mjs` | PASS；Feature RPC 1.87.0；legacy RPC 1.1.0；exit 0 |

- 这些检查只读取 shared/RPC 源与 contract bundle；**本文档是 docs-only，不在冻结算子输入内**，
  因此不会改变 `modeling-contract-freeze`/`contract-freeze`/`contract-bundle` 的源哈希。
- **2026-12-06 批准回写后复跑**：三条检查仍 PASS（exit 0）；`contract-freeze.json`/
  `modeling-contract-freeze.json`/`contract-bundle.json` 的 SHA-256 与上表一致；
  `source.dirty=true` 仍为既有工作树状态（非本批准引入）。
- `contract-bundle` 的 `source.dirty=true` 来自工作树既有未提交改动（非本文单独引入）；
  B1 前必须 clean commit 后重新生成 bundle，release 模式才可用。
- **2026-12-07 DOCS-CLEAN**：clean commit `728ae63aab` 已创建（未 push/未 release）；
  bundle 重生成 `a59829b6…`（`source.dirty=false`、`dirtyEntryCount=0`），
  `--mode ci`/`--mode release` 均 PASS；上表与上文 dirty 记录为历史。
- **B1 shared 第一切片后（2026-12-06）**：freeze 为 **32 modules**、sourceHash
  `2b8894bb...`（见 §7.4）；本节表格保留 B0 时点记录，不表示当前哈希。

### 5.7 B0 退出检查点与 B1 入口门

**B0-EXIT（全部满足才可进入 B1 产品写路径）**

1. Owner 书面批准本文 B0 设计 + schema/migration ADR（或批准的 ADR-MAP-03 实现附录），
   明确 D-B0-01..D-B0-08。**（2026-12-06 已满足设计/决策层：Owner 批准本文 B0 与
   D-B0-01..08 推荐组；私有 schema review 等其余 B0-EXIT 项仍未完成。）**
2. 私有仓 schema review 通过：additive、类/aspect/关系/CodeSpec/索引/版本门齐备；
   无第二数据库/第二 undo/选择权威。
3. 旧 fixture 清单与生成规则/SHA-256 齐备；migration dry-run 计划可回放；
   回滚/备份/checkpoint 方案明确。
4. shared 缺口（§8）逐项处置：B1 必须修的 additive 项、可延迟项、legacy 字段保留策略；
   `interfaceVersion` bump 计划（1.88.0 仅为占位，以 CCB 为准）与配对发布计划。
5. X-11（`strict:false`/无握手）关闭或书面续期；N5 同文档/当前 workspace 边界写入实现计划。
6. §5.6 只读检查通过；docs 不改变冻结哈希；无产品代码写入。
7. 私有仓 StandaloneDb/真栈测试计划与证据回填指针已评审；不要求 B0 运行。
8. 明确不宣称 Gate/release/实现完成。

**B1 入口门（B0-EXIT 之后）**

- schema 编译通过；StandaloneDb 身份/迁移测试通过；shared 契约测试通过；
- 真栈 e2e 计划执行（真实 MS/Hub/Postgres/Azurite + 独立 web）；
- legacy 负例全绿；0 silent retarget；迁移 dry-run/回滚演练通过；
- paired shared → backend → web；contract-freeze/bundle 同 PR；
- 任何一项失败即停，不得用“AIRR 已批准”跳过 schema/迁移/私有仓/clean commit 门。

---

## 6. 与 `AG1-BIS-SCHEMA-BACKEND-DESIGN` 的差异与待 Owner 决策

### 6.1 差异表

| 项 | `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06` | 本文 B0 | 性质 |
|---|---|---|---|
| 范围 | 全 Phase B（identity/params/sketch/query/output/port/config/journal） | 仅 NAMING B1 最小身份平面 | **缩小**，不冲突；B2–B4 另行 |
| schema 版本 | `LubanCAD 1.0.4` additive 或独立 `LubanCADIdentity 1.0.0`，未冻结 | 推荐 additive 1.0.4，仍 PENDING | 待 Owner D-B0-01；**2026-12-06 Owner 已批准 additive 1.0.4（非冻结，私有 schema review 仍待）** |
| NamedRecord 字段 | `ownerKey?/ownerKind?/signature?/...` | 增加 `parentStableId`，明确 `ownerKey` 仅存储句柄；`recordState` 加 `retiredUndo` | B0 细化；待 schema review |
| LegacyNameMapping | `stableId?` | 增加 `targetKind/targetBodyId/targetTopologyKind/targetPersistentId/targetOutputRevision` | B0 扩展；D-B0-04 |
| 拓扑身份载体 | 默认 `TopologyIdMapRecord` 按 output revision；`NamedRecord` 预留 `topologyBinding`；不默认 per-face | 提出可选 `TopologyBinding` aspect（仅按需引用/迁移），`bindingKey` 即 shared FaceId/EdgeId/VertexId；唯一模型/验证责任见 §2.7 | 待 D-B0-04/Q-1；避免 per-face 爆炸与 shared ID-only 冲突 |
| `NamingOperationReceipt` 基类/所有权 | `bis:InformationRecordElement` + `ElementOwnsChildElements` + CodeSpec（已按 B0-FIX2 同步；旧 aspect 描述仅永久历史参考） | `bis:InformationRecordElement` + `ElementOwnsChildElements` + CodeSpec（ParentElement=`NamingLedger`，value=`operationId`） | B0-FIX P0-1 统一；B0-FIX2 已同步 BIS-DESIGN，NAMING §2.3.3 为唯一模型 |
| `NamingLedger.paramsVersion` | 有 `paramsVersion`(int) 字段 | B0 不设该字段；文档级版本以 `DocumentVersionEnvelope`（L1）+ `ParamsEnvelope`/`SketchDesign`/`VariableRow` 行级（L2）为唯一真源（PARAMS P-4） | 差异登记；schema review 决定是否保留只读镜像；不得成为第二真源 |
| `NamingAllocatorState.nextSerial` | 有 `nextSerial`(int) | B0 不依赖 `nextSerial`；`stableId` 为 128-bit 随机，counter 仅诊断/high-water，不编码进 ID | 差异登记；若保留仅作诊断/兼容，禁止作为身份来源 |
| ImportMapping | 完整 import/re-import 映射 | B1 可推迟；保留字段设计但不在 B1 实现 | 待 Owner/AG3 |
| 执行顺序 | B0 schema review → B1 ledger/resolver/dual-read → B2... | 与 kickoff 一致：NAMING 先做，B1 只做身份首个切片 | 一致 |
| 证据状态 | 设计目标，AT Not run | 设计目标，AT Not run；只读检查通过 | 一致 |

### 6.2 待 Owner 决策（B0 批准时必须逐项记录；2026-12-06 已按推荐组批准）

> 下表保留 A1 准备时点的“未决时行为”文本作为历史。Owner 已于 2026-12-06 批准
> D-B0-01..D-B0-08；批准矩阵见本节末尾。批准不等于私有 schema review 通过。

| ID | 决策 | 推荐 | 未决时行为 |
|---|---|---|---|
| D-B0-01 | schema 放置/版本：`LubanCAD 1.0.4` additive vs 独立 `LubanCADIdentity 1.0.0` | additive 1.0.4；若独立，双版本门 | 不写产品 schema；只做文档/私有评审 |
| D-B0-02 | `migrationId` 形态与作用域：随机 `mig_`+128-bit vs 确定性 `sha256(plan)` 前缀；document/workspace 级 | 服务端生成 `mig_`+128-bit；幂等键 `migrationId+legacyKind+legacyKey` | 迁移不 apply；只 dry-run |
| D-B0-03 | tombstone/lineage/mapping/receipt 保留与 GC 策略 | B1 不 GC；未来 Owner 批准 + 审计 + 可达性 | 不删除任何记录；规模风险登记 |
| D-B0-04 | 拓扑身份载体：可选 `TopologyBinding` vs 仅 id-map vs per-face `NamedRecord` | 按需 `TopologyBinding` + `bindingKey`；不 per-face | 拓扑 v2 写不启用；legacy topology 只读 |
| D-B0-05 | shared `IdentityRecordState` 是否 add `retiredUndo` | add（additive） | 只在 B0 schema 内部使用；shared 不暴露 |
| D-B0-06 | `DocumentIdentity` 初始化：文档创建 vs 首次 v2 写；读路径禁止初始化 | 首次 v2 写显式初始化；读零写 | 旧文档保持只读；不懒初始化 |
| D-B0-07 | workspace 删除：ledger 保留 + `workspaceDeleted` tombstone | 保留 ledger；只写 tombstone | 不删除 ledger；解析 stale |
| D-B0-08 | 本文 B0 + schema/migration ADR 的 Owner 批准 | 批准后才 B1 产品代码 | 仅文档/参考 harness；不写产品代码 |

**Owner 2026-12-06 批准矩阵**

| ID | 状态 | 批准内容 |
|---|---|---|
| D-B0-01 | **批准** | additive `LubanCAD 1.0.4` |
| D-B0-02 | **批准** | 随机 `mig_` + 128-bit；幂等键 `migrationId+legacyKind+legacyKey` |
| D-B0-03 | **批准** | B1 不 GC tombstone/lineage/mapping/receipt |
| D-B0-04 | **批准** | 按需 `TopologyBinding` 作为拓扑身份载体；不 per-face `NamedRecord` |
| D-B0-05 | **批准** | additive `retiredUndo` |
| D-B0-06 | **批准** | 首次 v2 写显式 `DocumentIdentity` 初始化；读零写 |
| D-B0-07 | **批准** | workspace 删除保留 ledger + `workspaceDeleted` tombstone |
| D-B0-08 | **批准** | 本文 B0 + schema/migration 设计 |

> **AIRR approved ≠ schema approved。** 未完成 D-B0-01..D-B0-08 与私有 schema/迁移评审前，
> 不得开始 B1 产品写路径（BIS schema 写入、RPC/DTO 接线、迁移、web 写交互）。
> **2026-12-06 更新**：D-B0-01..D-B0-08 已获 Owner 批准（设计/决策层）；B1 产品写路径
> 仍须完成私有 schema/迁移评审、shared 缺口处置（§7）、X-11 处置、paired release 与
> clean commit，不得以“D-B0 已批准”跳过这些门。

---

## 7. shared identity/workspace DTO 与 AIRR 的精确缺口

> **2026-12-06 批准范围说明**：Owner 批准的是 B0 设计与 D-B0-01..08，不是本节
> shared 缺口已修复。G-01..G-16 仍为 B1 实施门；任何 shared 修改仍须 additive +
> 版本 bump + 配对发布 + CCB/Owner 批准。
>
> 本节只做只读比对，**不修改代码**。当前 shared 已有较完整的 modeling identity/workspace
> 契约（`identity.ts`/`workspace.ts`/`reference-target.ts`/`mate.ts`/`history-contract.ts`），
> 但 RPC DTO 与部分 AIRR 语义仍有缺口。B1 若需修改 shared，必须 additive + 版本 bump +
> 配对发布；B0 不预先修改。

### 7.1 缺口表

| ID | 当前公开事实（文件/符号） | AIRR/CH 要求 | 影响 | 建议（B1 additive） |
|---|---|---|---|---|
| G-01 | `LubanFeatureRpcInterface.ts`：`FeatureTreeEntry.stableId?: string`（约 1213）；无 `featureInstanceId`/`paramsVersion` | AIRR N4/N6：`Feature.stableId` 成为全路径身份；`FeatureInstanceId` 创建时分配；`FeatureTreeEntry.id` 永不使用 | RPC 仍暴露 string，客户端可能继续当最终身份 | 增加 `featureInstanceId?: FeatureInstanceId`、`paramsVersion?`；`stableId` 标 legacy/deprecated；旧字段 dual-read |
| G-02 | 同文件：`BodyRef { bodyKey: string }`（约 472）；`BodyInfo.bodyKey`（约 486/492） | AIRR N6：`BodyId` 独立；`BodyRef ≠ PartRef`；`bodyKey` 仅 legacy | body 身份仍以 ECInstanceId 存储句柄表达 | 增加 `bodyId?: BodyId`/`BodyIdRef`；`bodyKey` 保留 legacy；v2 写禁 `bodyKey` |
| G-03 | 同文件：`LubanTopologyId { nodeId: number; entityId: number }`（约 899）；用于 `resolveFaceRef`/`resolveEdgeRef`、`FilletEdgeRef`、`ShellParams.faces` 等 | AIRR N1/N6 + CH-Q1：`TopologyRef{scope, bodyId, topologyKind, persistentId, outputRef?}`；0/1/>1 fail-closed | 旧拓扑句柄仍可进入 RPC 引用 | 增加 v2 `TopologyRef`；旧字段只读 dual-read；不得同名改形 |
| G-04 | 同文件：`SketchRegionDto`（约 1430）只有 `area/outerEntityIds/holeEntityIds/boundaries`；`SketchDto` 无 `paramsVersion` | AIRR N7/CH-Q1：新写 `RegionRef.regionId` 必填；signature 只 matcher；`paramsVersion` 版本化 | region 仍是面积排序下标，复制后可能静默改指 | 增加 `regionId`/`signature?`/`sketchRevision?`/`paramsVersion?`；旧字段只读 |
| G-05 | 同文件：`SketchExternalReferenceDto`（约 1332）用数字 `id`、`entityIds:number[]`、`localEntityId?`；`SketchExternalRef.bodyEdge/bodyFace.topologyRef: LubanTopologyId`（约 1308-1323） | AIRR N7/CH-S3-05：v2 用 `source: QuerySpec|PersistentRef` + `entityToSource`；数字 id/裸 topology id 不进入 v2 | 外部引用仍是局部数字 id，跨版本/冷开不稳 | 增加 v2 `source`/`entityToSource`；旧 `entityIds/localEntityId` 只读；唯一映射才迁移 |
| G-06 | 同文件：`ExtrudeParams.endFaceRef`、`ShellParams.faces`、`MoveFaceParams.faces`、`DraftParams.faces`、`MirrorParams.faceRef`、`FaceExtrudeParams.faceRef` 等均为 `LubanTopologyId`（约 387/632/883/951/987/1059） | CH-Q1-03：v2 用 `TopologyRef`；旧字段只 dual-read | 新写仍可能写旧句柄 | 每个字段 add `*TopologyRef?` 或判别 v2；旧字段保留；禁止同名改形 |
| G-07 | `modeling/identity.ts`：`PersistentRef` 14-kind union（约 282）中 face/edge/vertex 用 `FaceId/EdgeId/VertexId`（约 166-185）；无 `TopologyRef` kind、无 `persistentId/outputRef/lastKnown` | AIRR §3/CH-Q1：`TopologyRef{bodyId, topologyKind, persistentId}`；cardinality 0/1/>1 | 与 BIS tuple/`TopologyIdMap` 模型不一致；可能两套拓扑身份 | 采用 §2.7 唯一模型：保留 ID-only `FaceId/EdgeId/VertexId` = `TopologyBinding.bindingKey`，由 binding 桥接 `(bodyId, kind, persistentId, outputRevision)`；不新增第二套权威 |
| G-08 | `identity.ts`：`MateConnectorRef` 只有 `mateConnectorId + bodyId? + ownerFeatureInstanceId?`（约 270）；`mate.ts` 另有完整 `MateConnectorRef`（约 1047，含 OutputRef/query lineage） | AIRR N6：mate connector = OutputRef + BodyId + owner/attachTo query lineage | 两个 mate connector 形状；语义可能漂移 | 由 §2.3.4 + QUERY §3.4 `MateConnectorAnchor` 收敛：`identity.ts` 标 legacy/alias；rich payload 只在 companion；不得双写 |
| G-09 | `identity.ts` 的 `PersistentRef` 不含 `OutputRef`/`BodySetRef`/`SketchConstraintRef`/`SketchCurveRef`/`OccurrenceRef`；这些分散在 `history-contract.ts`/`mate.ts`/设计包 | AIRR §3.4/§3.5：OutputRef、BodySet、Occurrence、FeatureInstancePath 等需可消费 | RPC/引用 union 可能缺项或重复 | B1 用 `ReferenceTarget` companion 或 additive kind；禁止第二份定义 |
| G-10 | `identity.ts`：`RegionRef.paramsVersion?` 可选（约 215）；所有 ref 无 `refVersion:2` 判别 | CH-Q1-01：v2 `refVersion:2`；`RegionRef.paramsVersion:1|2` | 无法区分 legacy/v2 ref；旧/新解析可能混用 | B1 additive `refVersion?:2`（或严格 parser 要求）；v2 写 `paramsVersion` 必填 |
| G-11 | `identity.ts`：`RefScope` 允许 `workspaceRef/versionRef/configContext` 全缺（约 138）；`parseStrictRefScope` 接受 document-only 或 fully-pinned | AIRR §2.9/CH-Q1：持久化必须物化完整 scope；`InheritScope` 只允许输入 DTO | 持久 ref 可能缺 workspace/version，解析靠隐式继承 | v2 写边界要求 fully-pinned；保留 document-only 只读；显式 `InheritScope` 类型/诊断 |
| G-12 | `identity.ts`：`IdentityRecordState` 只有 `active/tombstoned/legacyUnresolved`（约 1133） | BIS 设计/B0：`retiredUndo`；undo 不复用 | shared 无法表达 undo-retire 状态 | additive 加 `retiredUndo`（D-B0-05）；或只在 backend 内部使用 |
| G-13 | `identity.ts`：`LegacyRef` 只有 body/region/sketchEntity/topology（约 1211-1215）；无 legacy feature stableId/FederationGuid、无 legacy FilletEdgeRef | AIRR N7/CH-N1：旧 feature stableId、旧 topology/FilletEdgeRef 需分类 | shared 迁移分类器覆盖不全 | additive `LegacyFeatureRef`/`LegacyFilletEdgeRef`；复用 `classifyLegacyRef` 证据规则 |
| G-14 | `workspace.ts`：`TypedWorkspaceRef` 已存在（约 689），`SelectionRef` 已存在（约 1669）；但 RPC/BIS 未使用；`WorkspaceRef.workspaceKind?` 与 `TypedWorkspaceRef.kind` 两种拼写 | AIRR §2.9/AIRR §9.1(3)：typed tabs/WorkspaceRef/VersionRef 完整契约归 WP-12A/AG2；AG1 只同文档/当前 workspace | 可能出现两套 workspace 身份/拼写 | 保留 projection（`toIdentityWorkspaceRef`/`splitWorkspaceRef`）；v2 写用 `kind`；旧 `workspaceKind` 只读；不新建第二身份 |
| G-15 | `workspace.ts`：SelectionRef 的 face/edge `topologyRef` 只有 `faceId/edgeId`（约 1611-1617），body 由独立 `bodyKey` 承载；与 AIRR `TopologyRef{bodyId,kind,persistentId}` 不同 | AIRR §3.4/CH-Q1：topology ref 必须带 body/kind/persistentId | 选择→PersistentRef 映射可能丢失 body/验证 | B1 按 §2.7 对齐：`faceId/edgeId` 为 `bindingKey`，必须同时携带/校验 bodyId；不得把 `faceId` 单独当全局身份 |
| G-16 | `naming-service.ts`/`query-engine.ts`/`feature-executor.ts` 等 shared 运行引擎存在 | D-06 A：只作 `modeling-reference`/oracle；生产不得 import | 误把参考 runtime 当产品实现 | B1 backend 按语义重建；shared 只保留纯类型/校验/解析/hash；conformance 对拍 |

### 7.2 建议与优先级

**B1 必须处理（否则 RPC/后端无法表达 AIRR 身份）**

1. G-01/G-02/G-03/G-04/G-05/G-06：RPC v2 字段与 legacy 字段并存；v2 写禁止旧句柄。
2. G-10/G-11：`refVersion:2`/完整 scope/参数版本；否则旧新解析混用。
3. G-07/G-15：拓扑身份统一（`TopologyRef` 或 `TopologyBinding` 桥接）；不得两套权威。
4. G-12/G-13：`retiredUndo` 与 legacy feature/FilletEdge 分类；否则 undo/迁移验收不完整。
5. G-16：明确 reference runtime 非产品；backend 重建 + conformance。

**可延迟（B2–B4/AG2/AG3）**

- G-08 mate connector 全量 15+ 消费接口（AG1 只冻结身份 + ≥3 接口）。
- G-09 OutputRef/occurrence 的完整持久化（B3/AG6）。
- G-14 typed workspace 完整运行时（WP-12A/AG2）；B1 只用同文档/当前 workspace 规则。
- import/re-import `ImportMapping`（AG3/WP-21）。

**兼容原则**

- 旧字段保留导出并标 legacy/deprecated；v2 parser 见旧句柄即
  `legacy-unresolved`/`unsupported(positional-reference)`；不得 zod strip。
- `interfaceVersion` bump（1.88.0 仅为占位，以 CCB 为准）+ `contract-freeze.json`/
  `INTERFACE-FREEZE-MATRIX.md` 同 PR；shared → backend → web 配对；禁止单独 `--update`。
- B0 不修改任何 DTO/测试；本节只登记缺口。任何 shared 修改必须在 B1 经 Owner/CCB 批准。

### 7.3 缺口对应负例（纯文档 fixture 表）

| Fixture ID | 缺口 | 输入 | 期望 |
|---|---|---|---|
| GAP-NAM-01 | G-01 | `FeatureTreeEntry.stableId` 作为最终 ref；copy 后 | 不得直接解析到新 feature；需 `FeatureInstanceId` 映射或 unresolved |
| GAP-NAM-02 | G-02 | `BodyRef{bodyKey}` 进入 v2/QuerySpec | 拒收；`legacy-unresolved`/`unsupported` |
| GAP-NAM-03 | G-03 | `LubanTopologyId{nodeId,entityId}` 进入 v2 | 拒收；旧字段仅 dual-read |
| GAP-NAM-04 | G-04 | 仅有 `SketchRegionDto.area`/数组下标 | 不得解析；无 regionId → unresolved |
| GAP-NAM-05 | G-05 | `SketchExternalReferenceDto.entityIds` 数字 id 作为 v2 | 拒收；仅 legacy 迁移输入 |
| GAP-NAM-06 | G-07/G-15 | `faceId` 无 bodyId 进入 v2 | 拒收；必须 `TopologyRef`/binding 带 body |
| GAP-NAM-07 | G-10 | v2 ref 缺 `refVersion:2`/`paramsVersion` | 严格 parser 拒绝或按 legacy 只读 |
| GAP-NAM-08 | G-11 | 持久 ref 仅 documentToken，无 workspace/version/config | v2 写要求物化完整 scope；否则 `missing-scope` |
| GAP-NAM-09 | G-12 | undo 撤回了被外部引用的新 ID | `retiredUndo`/stale；不得复用 |
| GAP-NAM-10 | G-13 | 旧 feature 无 stableId、无 FederationGuid/OpLog | `legacy-unresolved`；不得回退 `id` |

---

### 7.4 B1 shared 第一切片实现记录（2026-12-06，additive shared-only）

> **状态**：B1-NAMING-SHARED 第一切片已在 `luban-cad/packages/shared` 落地
> additive 契约与纯校验；**不是** RPC/backend/BIS schema/迁移/真栈/产品完成，
> 不是 release/Gate 证据，不改变 G0/G1/Stage 1，也不改变本文件 §8 的批准边界。

**改动文件（shared + 冻结产物）**

| 文件 | 内容 |
|---|---|
| `luban-cad/packages/shared/src/modeling/identity-v2.ts` | 新增 `PersistentRefV2`（Q-1 14-kind）、`PersistedRefScope`、`InheritRefScope`、`RegionRefV2`、canonical `lbid_` ID 解析器、`TopologyBinding`/`TopologyBindingCandidate`、四态 binding 解析、严格序列化 |
| `luban-cad/packages/shared/src/modeling/identity-v2.test.ts` | 38 个新增纯契约测试（strict ID/scope/ref、0/1/>1、legacy、cross-doc、copy/fork 不适用、retiredUndo） |
| `luban-cad/packages/shared/src/modeling/identity.ts` | `IdentityRecordState` additive `retiredUndo`；legacy 分类新增 `legacyFeatureStableId`/`legacyFeatureFederationGuid`/`legacyFeatureTreeId`/`legacyLubanTopologyId`/`legacyFilletEdge` 及 fail-closed 原因 |
| `luban-cad/packages/shared/src/modeling/index.ts` | 显式 re-export 上述 v2 契约（无 wildcard） |
| `luban-cad/packages/shared/tsconfig.test.json` | 新测试纳入 `test:types` |
| `docs/architecture/modeling-contract-freeze.json`、`docs/contracts/contract-bundle.json` | 重新生成；31→32 modules |

**已落地的契约语义**

- `PersistentRefV2`：强制 `refVersion:2`；scope 必须是完整 `PersistedRefScope`
  （document + canonical workspace `kind` + 恰好一个 version pin + 显式
  config context）；document-only/partial scope 在持久化边界拒绝。
- canonical ID：`lbid_` + 128-bit lowercase hex；`BodyId`/`PartId`/
  `FeatureInstanceId` 等 kind parser 共用同一 kind-free opaque 规则。
- `RegionRefV2`：`regionId` 必填；v2 新写解析器要求 `paramsVersion:1|2` 显式；
  `signature`/`sketchRevision` 只作 matcher/pin，不做候选搜索。
- 拓扑：`FaceRefV2/EdgeRefV2/VertexRefV2` 的 ID 即
  `TopologyBinding.bindingKey`；`TopologyBinding` 桥接
  `(bodyStableId, topologyKind, persistentId, outputRevision)`；
  `TopologyBindingCandidate` 是 GS/kernel 候选，**不是** `PersistentRefV2`。
  **本切片不新增第二个 `TopologyRef` 身份形状**；实现设计 §3.4 的
  `TopologyRef{bodyId,topologyKind,persistentId}` 若用于身份会与 Q-1/B0 §2.7
  冲突，故仅保留 binding/candidate 表示。
- legacy：`LegacyPersistentRefV1` 为 v1 union 的只读别名；`bodyKey`、
  `LubanTopologyId{nodeId,entityId}`、`FeatureTreeEntry.id/stableId`、
  裸 area/index/nearest 在 v2 解析中被显式拒绝；`FeatureTreeEntry.id` 与
  裸 topology tuple 即使有 provenance 也不得迁移。
- cross-doc/copy/fork：`materializeInheritScope` 与
  `assertRefScopeCompatible` 对跨文档/跨 workspace 显式失败；copy/fork/import
  必须重生成 documentToken 与全部 ID，禁止复用 source-document ref。

**G-01..G-16 覆盖（本切片）**

| 缺口 | 本切片状态 | 说明 |
|---|---|---|
| G-01 | 部分（shared 契约） | `FeatureInstanceId` parser + `FeatureRefV2`；**RPC `FeatureTreeEntry` 未改** |
| G-02 | 部分（shared 契约） | `BodyId` parser + `BodyIdRefV2`；v2 拒绝 `bodyKey`；RPC `BodyRef` 未改 |
| G-03 | 部分（shared 契约） | ID-only Face/Edge/VertexRefV2 + `TopologyBinding`；裸 tuple 拒绝；RPC 拓扑 DTO 未改 |
| G-04 | 部分（shared 契约） | `RegionRefV2`；`SketchRegionDto`/RPC 未改 |
| G-05 | 未做 | sketch external v2 属后续 B1 |
| G-06 | 未做 | RPC 参数中的 topology v2 字段未接线 |
| G-07 | 覆盖（契约层） | 唯一拓扑模型：bindingKey + binding；不新增第二身份 |
| G-08 | 部分 | `MateConnectorRefV2` ID-only；`mate.ts` rich companion 与 v1 别名收敛未做 |
| G-09 | 未做 | `OutputRef` 仍只在 `ReferenceTarget` companion，不进入 v2 union |
| G-10 | 覆盖（契约层） | `refVersion:2` + `paramsVersion` 新写门 |
| G-11 | 覆盖（契约层） | `PersistedRefScope`/`InheritRefScope`；无 head fallback |
| G-12 | 覆盖（shared 类型） | `IdentityRecordState` additive `retiredUndo` |
| G-13 | 覆盖（分类器） | legacy feature stableId/FederationGuid/treeId/FilletEdge/bare topology |
| G-14 | 部分（契约层） | v2 scope 只接受 canonical `kind`；现有 typed workspace/selection 未改 |
| G-15 | 未全做 | v2 face/edge/vertex refs 已强制 bodyId；`SelectionRef` 未改 |
| G-16 | 文档重申 | shared 仍只作契约/参考；backend 需按语义重建 |

**实测（2026-12-06 时点；非当前最终值，最终见 `AG1-PHASE-B-STATUS`）**

- 失败优先证据：新增测试首次运行 `Cannot find module './identity-v2.js'`
  （0 tests），实现后转绿。
- shared 全量：**44 test files / 1401 tests PASS**；`src/modeling` **32 test
  files / 1056 tests PASS**；`tsc` build PASS；eslint 0 errors/0 warnings。
- 新增测试：`identity-v2.test.ts` **38/38 PASS**。
- modeling freeze：`modeling-contract/1`，**32 modules**，sourceHash
  `sha256:2b8894bbb28db50c88963f5d72cd9b8849e9ea1da81b7637c434a0815157b8f7`；
  manifest SHA-256
  `51c276601ce0df8aefaad51f55c99b5a0c9e9032543c5ac8e218f7b3cdd38e72`。
- contract bundle `--mode ci` PASS；`LubanFeatureRpcInterface 1.87.0`、
  `LubanRpcInterface 1.1.0`、`IPC 1.1.0` 未变；bundle SHA-256
  `398cb77624a539ee15a389b9574d4666006352320d4676036daacb487f1481d4`；
  `source.dirty=true`（dirtyEntryCount=186，release 仍拒绝）。
- contract freeze PASS；`contract-freeze.json` SHA-256 未变
  `67b6690d0e6fdbf99fa3438672250d09b557c9217baabaad5ca9afdd9d4dbfc1`。
- shared export surface（记录时点）：root **666**、modeling 子入口 **644**。

**仍未完成（B1 其余门）**

- RPC additive v2 字段、`interfaceVersion` bump 与 paired `shared → backend →
  web` 发布（本切片刻意未改任何 RPC/DTO wire）。
- 私有 BIS schema/迁移 review、`NamingLedger`/resolver/preflight/StandaloneDb/
  真栈 e2e；`DocumentIdentity` 初始化、allocator、receipts。
- G-05/G-06/G-09/G-15 的后续接线；`TopologyBinding` 的私有 schema/索引/id-map
  实现；X-11、X-05 处置；clean commit 后重生成 bundle。
- `retiredUndo` 的 backend undo-retire 行为与真实 undo 证据。
- 本切片不宣称任何 RPC/backend/迁移/发布/Gate 完成。

### 7.4.1 B1-NAMING-FIX（2026-12-06，条件性 P1 + 关键 P2；shared-only）

> **状态**：B1-NAMING-REVIEW 的条件性 P1 与关键 P2 已在 shared 修复，并有
> 失败优先测试；**不是** RPC/backend/BIS schema/迁移/真栈/发布/Gate 证据；
> 未 commit；未改 RPC 版本/backend/native/editor/web。

**P1 关闭（原型链污染）**

- 根因：`identity-v2.ts` 的 `rejectUnknownKeys` 只遍历 `Object.keys`（own 可枚举
  键），但 required/optional 字段读取用 `record[key]`，会沿原型链取值；
  `isPlainObject` 又允许 `Object.prototype`。污染 `workspaceRef/versionRef/
  configContext` 或 `kind/refVersion/scope/bodyId` 可让 document-only scope、空
  ref 或缺失字段被接受。
- 修复：所有 v2 parser 统一经 `expectRecord` 规范化输入——只复制 own
  enumerable **data** property 到 null-prototype 记录；继承键（含被污染的可枚举
  继承键）与 own accessor 不再参与读取，accessor 以结构化错误 fail-closed。
  `parsePersistedRefScope`、`parsePersistentRefV2`、
  `parseTopologyBinding(Query/Candidate)` 等 kind/scope/binding parser 全部
  走该入口；`isPlainObject` 显式排除 `Object.prototype` 本身；
  `isSketchVertexRoleValue` 同样要求 plain object + own data descriptor。
- 测试：`Object.prototype` 污染组（`afterEach` 清理）覆盖空 ref、document-only
  scope、嵌套 document/workspace/version/config、topology binding/candidate/
  query、合法 own data 仍通过、own accessor 拒绝；`identity-v2.test.ts`
  **38 → 51** 例。

**P2 处理**

1. `assertRefScopeCompatible` 增加 `workspaceRef.kind` 比较；kind mismatch 以
   `persistent-ref-v2/cross-workspace` 稳定拒绝（新增测试）。
2. `RegionRefV2.paramsVersion` 改为 required `1|2`，与严格 parser 一致；v1
   `identity.RegionRef` 仍 optional 作 read-compat。测试含编译期 required-key
   断言与序列化 `paramsVersion` 检查。
3. `isSketchVertexRoleValue` 改用 `isPlainObject` 且只读 own data descriptor；
   class instance/accessor role 拒绝；`serializePersistentRefV2` 与 parser 对同一
   非法 payload 抛出相同 `PersistentRefV2Error` code/path（新增测试）。
4. `PERSISTENT_REF_V2_KINDS` 使用 `Object.freeze`；测试 `Object.isFrozen` 与
   mutation 抛 `TypeError`。
5. `output-revision-leaf.test.ts` 纳入 `tsconfig.test.json` 的尝试被
   `@types/node` 缺失阻塞，精确错误：`TS2307 Cannot find module 'node:fs'`、
   `TS2304 Cannot find name 'URL'`、`TS2339 Property 'url' does not exist on type
   'ImportMeta'`；未强改依赖。该测试仍由 `pnpm test` 的 vitest 全量执行，但不在
   `test:types` 范围；补 `@types/node` 后再纳入。
6. **仅记录、不在本切片修**：v1 `NamingService._stableIdForDocument` 生成
   `lbid_<docTag>_<base36 serial>`，不是 B0 canonical `lbid_` + 32 hex（v1
   读/模拟 allocator；新写仍必须过 canonical parser）；root `SketchExternalRef`
   被 RPC 同名导出遮蔽（既有问题，见
   `BACKEND-CONTRACT-HANDOFF-2026-12-06.md` P2-7）。

**v1 读取面检查（只记录，不修）**

- v1 `identity.ts`/`naming-service.ts` 的 `isPersistentRef`、`isRefScope`、
  `parseStrictRefScope`、`classifyLegacyRef`、`isValidScopeForDocument` 等仍按
  `value.kind`/`value[field]` 沿原型链读取。实测污染
  `Object.prototype.kind/scope/bodyId` 后 `isPersistentRef({}) === true`；污染
  `kind/bodyKey/nodeId/entityId` 并给 provenance 后
  `classifyLegacyRef({}, provenance)` 可返回 `migrated`。这些是既有 v1
  只读/迁移边界问题，不在 v2 parser 调用链上（v2 只用 v1 的类型和
  `isOpaquePersistentId` 字符串谓词），本切片的 v2 边界不受影响；v1 兼容修复
  另立切片。

**实测（2026-12-06 时点；非当前最终值，最终见 `AG1-PHASE-B-STATUS`）**

- 失败优先：新增测试在实现前 **12 failed / 39 passed**；类型断言在实现前
  `tsc -p tsconfig.test.json` 报 TS2322（`paramsVersion` 不在 required keys）。
- shared 全量：**44 test files / 1414 tests PASS**；`identity-v2.test.ts`
  **51/51**；`tsc` build PASS；eslint 0 errors/0 warnings。
- modeling freeze：modeling-contract/1，**32 modules**，sourceHash
  `sha256:7a5962352a0f6914f02039200edcfc1a8be40c05f37d2e96880c000ab6f789cd`；
  manifest SHA-256
  `af2aaed40f8e4b690ed84c51511d7a9f46ef4053144c934355a23a2f8c705e9e`。
- contract bundle `--mode ci` PASS；bundle SHA-256
  `8874ccd9f26c8b06966cc47a3a20b8db6b37c50bb2edde6dc0a6138a023252f2`；
  `source.dirty=true`（dirtyEntryCount=192，release 仍拒绝）；
  `LubanFeatureRpcInterface 1.87.0`、`LubanRpcInterface 1.1.0`、IPC 1.1.0 未变。
- contract freeze PASS；`contract-freeze.json` SHA-256 未变
  `67b6690d0e6fdbf99fa3438672250d09b557c9217baabaad5ca9afdd9d4dbfc1`。
- shared export surface（dist runtime keys）：root **666**、modeling 子入口
  **644**（未变）。
- 无 backend/native/editor/web/RPC 改动；未 commit；不宣称后端/迁移/发布/Gate。

**B1-NAMING-FIX2（2026-12-06，REVIEW2 残留；shared-only）**

> **状态**：B1-NAMING-REVIEW2 的稀疏 binding 向量与 role/返回对象原型残留已在
> shared 修复并有失败优先测试；**不是** RPC/backend/BIS schema/迁移/真栈/发布/
> Gate 证据；未 commit；未改 RPC 版本/backend/native/editor/web。

- **稀疏/继承索引**：`resolveTopologyBinding` 原先 `bindings.map(...)` 走
  `HasProperty`/`Get`，会沿 `Array.prototype → Object.prototype` 读取空洞索引；
  实测 `Object.prototype[0] = valid binding` + `new Array(1)` 直接返回
  `resolved`。现改为 `snapshotTopologyBindings`：先要求 `Array.isArray`、原型
  恰为 `Array.prototype`（拒绝 array subclass/跨 realm）且 `length` 是 own data；
  再逐索引用 `Object.hasOwn` + own enumerable data descriptor 读取。hole/继承索引/
  accessor 以稳定 `persistent-ref-v2/invalid-topology-binding`（路径
  `bindings[i]`）fail-closed，不调用 getter；hostile Proxy trap 抛出的任意错误
  归一为同一稳定错误。dense own data 行为不变。测试位于 `Object.prototype`
  污染组内并以 `afterEach` 清理。
- **role/ref 原型残留（REVIEW2 P2 #7）**：`role` 原先按引用返回，且所有 v2 返回
  对象仍继承 `Object.prototype`；解析后污染 `Object.prototype.role/extra/...`
  会让无 `role` 的 ref 读出污染值、role 对象继承新键。现所有 v2 parser 返回
  （`PersistentRefV2`、`PersistedRefScope` 及嵌套 document/workspace/version/
  config、`TopologyBinding`/`Candidate`、四态 resolution、role）统一经
  `ownRecord` 生成 null-prototype own-data 副本；role 不再别名输入对象，解析后
  修改输入不影响结果。`serializePersistentRefV2` 的 canonical JSON 逐字节不变
  （测试固定完整 body ref 字符串与 role wire）。
- **后端约束（B1 接线必须遵守）**：backend/BIS 接线只可用 v2 parser
  （`parsePersistentRefV2`/`parsePersistedRefScope`/`resolveTopologyBinding` 等）
  作为身份接受与解析入口；不得用 v1 `isPersistentRef`/`classifyLegacyRef`/
  allocator 直接判定 v2 身份或迁移结果。本切片按 REVIEW 口径**不修**这些 v1
  原型链读取面（见上），v1 修复另立切片。binding 向量必须由调用方提供 plain
  dense own-data 数组，不得把 `map`/spread 产生的稀疏或继承索引作为 resolver
  输入。
- **实测**：失败优先——新增/扩展测试在实现前 **4 failed / 52 passed**，并实测
  `Object.prototype[0] = valid binding` + `new Array(1)` 返回 `resolved`。实现后
  shared 全量 **44 test files / 1419 tests PASS**；`identity-v2.test.ts`
  **56/56**（新增 5：sparse pollution、accessor/proxy/non-plain、role copy、
  null-proto returns、wire pin）；`tsc` build PASS；eslint 0 errors/0 warnings；
  `test:types` PASS。
- modeling freeze：modeling-contract/1，**32 modules**，sourceHash
  `sha256:a6ffaa2674d440bde81b1055f2b839343a71fb29ca39b4b72cb01d2b15d703fe`；
  manifest SHA-256
  `ec07e02d26adf12169ca4942af423f6f6c2b55aac7cb3701af513fea325b22f5`。
- contract bundle `--mode ci` PASS；bundle SHA-256
  `6742c3ecfa7820dbec724f047f5a8b6b19738910833c7ad1e7d0b1f34eb75a86`；
  `source.dirty=true`（dirtyEntryCount=192，release 仍拒绝）；
  `LubanFeatureRpcInterface 1.87.0`、`LubanRpcInterface 1.1.0`、IPC 1.1.0 未变；
  contract freeze PASS，`contract-freeze.json` SHA-256 未变
  `67b6690d0e6fdbf99fa3438672250d09b557c9217baabaad5ca9afdd9d4dbfc1`。
- shared export surface（dist runtime keys）：root **666**、modeling 子入口
  **644**（未变）。
- 无 backend/native/editor/web/RPC 改动；未 commit；不宣称后端/迁移/发布/Gate。

### 7.4.2 B1-NAMING-BACKEND-FIX（2026-12-06，MS-only；未 commit/未发布）

> **状态**：modeling-server 后端复核的 2 个 P1 与关键 P2 已修复并有失败优先测试
> （逐项 mutation 复原验证）；**不是** RPC 接线/产品 UI/BIS 迁移/真栈 e2e/发布/
> Gate 证据；未 commit/push；`pnpm-lock.yaml` 与 `package.json` 未改动。

- **P1-1 pinned ref 不再 head 回退**：`resolvePersistentRef` 在 document/workspace
  匹配后，把 `scope.versionRef`（changesetId/changesetIndex/namedVersionId）与
  `scope.configContext` 和当前文档版本锚（默认取打开文档的 changeset id/index，
  可注入）比较。pin 不匹配 → `stale(missing)`；当前 ledger/文档没有可验证锚
  （含 named config/configRevision）→ `unsupported(missing-scope)`；只有当前 pin
  才解析。版本/配置锚尚未持久化到 ledger，显式记录为剩余 B1。
- **P1-2 默认版本回退 1.0.3**：`CURRENT_DOCUMENT_VERSION` 恢复为
  `1.0.3 / params v1`；1.0.4 additive 命名面只在显式 `NAMING_V2_ENABLED`
  （或 migration 的 `namingV2: true`）下导入/成为当前目标。默认模式既有 1.0.3
  文档可读写，`importTo` 不静默升级；1.0.4 目标下 1.0.3 文档仍 legacy 只读，
  必须显式迁移。
- **关键 P2**：intra-request ID 预留（多 descriptor + 恒定 RNG 碰撞拒绝）；
  `allocateTopologyBinding`/`split`/`merge`/`mapLegacy` 先只读校验后 ensure
  （失败提交零写测试）；`classifyLegacy`/`mapLegacy` 重复 stableId 严格
  0/1/>1；topology binding 只接受同一 active body（lineage 不重定向）；孤儿
  ledger 无 identity → invalid；`probeDocumentVersion` 复核记录 schema 与实际
  schema（记录超前 → invalid，记录落后 → legacy）；补充 pinned/legacyUnresolved/
  lineage 环/topology copy/mapLegacy 重复/1.0.3 冷开读写用例。
- **实测**：`tsc --noEmit` + `npm run build` PASS；定向 vitest **10 files /
  197 tests PASS**（NamingService/NamingSchema、DocumentVersion Gate/Store/
  Guard/PullGuard/PullProbe、LubanCadSchema、两个 versionGate 套件）。
  **2026-12-07 DOCS-FINAL 最终后端复跑：47 files / 762 tests PASS；lockfile 未变；
  未改 RPC/interfaceVersion；`LubanCAD 1.0.3` 默认可读写、`1.0.4` 仅显式
  `NAMING_V2_ENABLED`/migration opt-in；真栈/发布仍未做。**
- **发布阻塞（不变）**：产品（用户可见）迁移命令/操作 UX、迁移前 BriefcaseDb
  checkpoint/远端备份证据、停止/回滚判据与用户提示仍未实现。2026-12-07 的
  `migrate-lubancad` 维护 CLI 只覆盖本地 StandaloneDb 文件备份 + manifest、
  staging 原子替换与文件级回滚，**不能替代**产品备份/checkpoint、真栈演练与
  UI 提示。镜像/SBOM/签名/attestation 未产出。**1.0.4 仍不是默认产品版本，
  不得宣称可上线**；G0 NO-GO、G1 formal 0/15、Stage 1 未启动不变。

## 8. 不宣称与状态

- 本文原为 **B0 DRAFT 设计**；**2026-12-06 Owner 已批准 B0 schema/迁移设计与
  D-B0-01..08 推荐组**。本批准仍不是独立 ARB/Security/Legal 签字、不是格式冻结、
  不是实现完成、不是 Gate/release 证据。
- 本文不宣称完整 NamingService/resolver/preflight/身份数据迁移已实现；不宣称
  AT-01/02/10/21 已运行或通过；identity 20 案/25-25 harness 只是合成参考。
  §4.3 记录的 G7 `migrate-lubancad` 已包含 StandaloneDb-only 的**文档版本维护**
  （schema/记录/stableId 回填 + 文件级备份/恢复）与 **M1 NAMING 数据迁移子集**
  （feature/body 的 `NamedRecord`/`LegacyNameMapping`、有 id-map 证据的
  face/edge/vertex `TopologyBinding`）；仍**不**包含 `ParamsEnvelope`/
  `VariableTable`/`VariableRow`、Sketch 实体/约束/region 身份（M2/M3）、
  RPC/产品 UX、BriefcaseDb checkpoint、真栈或发布。
- 除 §4.3 明确记录的 G7 维护 CLI 切片外，本文不宣称私有 backend 产品实现、
  BIS 身份写回、RPC/DTO 接线、真栈 e2e 或发布。
- 本文不改变 **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**；
  许可项保持 blocked；无 release。
- **B1 产品代码只有在 Owner 批准本文 B0 + schema/migration ADR（或批准附录）+
  私有仓评审 + D-B0-01..D-B0-08 记录后才可开始**；AIRR 批准不等于 schema 批准。

### 8.1 本域不新增 native/GPL/许可面

- 本文只做 BIS/EC 身份平面、resolver、迁移与审计的 docs 设计；**不新增 native
  接口、不编译/分发 native 库、不引入 kernel/solver 二进制**。
- 不新增 GPL/libslvs 依赖或交付面；不接线 ACIS/TrueForm/STEP/healing/OCCT 等
  受限能力；拓扑 `persistentId` 只作 opaque string。
- 许可项保持 blocked（P0-09）；本文不构成任何许可结论或 SBOM 变更。

---

## Appendix A：最小 EC 片段（示意；最终类名/版本/索引由私有 schema ADR 定）

```xml
<!-- 示意：LubanCAD 1.0.4 additive NAMING 最小身份类；省略其余类/关系/枚举/索引。
     最终 schema 版本、类名、CodeSpec、索引、必填性由私有 schema review 编译验证。 -->
<ECSchema schemaName="LubanCAD" alias="lub" version="01.00.04">
  <ECSchemaReference name="BisCore" version="01.00.16" alias="bis"/>

  <ECEntityClass typeName="DocumentIdentity">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="documentToken" typeName="string"/>
    <ECProperty propertyName="namespaceEpoch" typeName="string"/>
    <ECProperty propertyName="schemaVersion" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="DocumentVersionEnvelope">
    <BaseClass>bis:ElementUniqueAspect</BaseClass>
    <ECProperty propertyName="contractVersion" typeName="int"/>
    <ECProperty propertyName="minWriterContractVersion" typeName="int"/>
    <ECProperty propertyName="minReaderContractVersion" typeName="int"/>
    <ECProperty propertyName="namingRecordSchemaVersion" typeName="int"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="NamingLedger">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <ECProperty propertyName="workspaceKind" typeName="string"/>
    <ECProperty propertyName="documentToken" typeName="string"/>
    <ECProperty propertyName="ledgerState" typeName="string"/>
    <ECProperty propertyName="recordSchemaVersion" typeName="int"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="NamedRecord">
    <BaseClass>bis:ElementMultiAspect</BaseClass>
    <ECProperty propertyName="stableId" typeName="string"/>
    <ECProperty propertyName="idKind" typeName="string"/>
    <ECProperty propertyName="recordState" typeName="string"/>
    <ECProperty propertyName="recordRevision" typeName="int"/>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <ECProperty propertyName="parentStableId" typeName="string"/>
    <ECProperty propertyName="ownerKind" typeName="string"/>
    <ECProperty propertyName="ownerKey" typeName="string"/>
    <ECProperty propertyName="name" typeName="string"/>
    <ECProperty propertyName="signature" typeName="string"/>
    <ECProperty propertyName="signatureVersion" typeName="int"/>
    <ECProperty propertyName="sketchRevision" typeName="int"/>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="creationOrdinal" typeName="int"/>
    <ECProperty propertyName="origin" typeName="string"/>
    <ECProperty propertyName="sourceStableId" typeName="string"/>
    <ECProperty propertyName="sourceDocumentToken" typeName="string"/>
    <ECProperty propertyName="sourceVersionKey" typeName="string"/>
    <ECProperty propertyName="sourceChecksum" typeName="string"/>
    <ECProperty propertyName="importMappingKey" typeName="string"/>
    <ECProperty propertyName="tombstoneReason" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
    <ECProperty propertyName="createdBy" typeName="string"/>
    <ECProperty propertyName="lastOperationId" typeName="string"/>
  </ECEntityClass>

  <ECEntityClass typeName="NameLineageEdge">
    <BaseClass>bis:ElementMultiAspect</BaseClass>
    <ECProperty propertyName="predecessorId" typeName="string"/>
    <ECProperty propertyName="successorId" typeName="string"/>
    <ECProperty propertyName="edgeKind" typeName="string"/>
    <ECProperty propertyName="predecessorRecordRevision" typeName="int"/>
    <ECProperty propertyName="successorRecordRevision" typeName="int"/>
    <ECProperty propertyName="predecessorSignature" typeName="string"/>
    <ECProperty propertyName="successorSignature" typeName="string"/>
    <ECProperty propertyName="evidenceHash" typeName="string"/>
    <ECProperty propertyName="operationId" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="LegacyNameMapping">
    <BaseClass>bis:ElementMultiAspect</BaseClass>
    <ECProperty propertyName="legacyKind" typeName="string"/>
    <ECProperty propertyName="legacyKey" typeName="string"/>
    <ECProperty propertyName="resolution" typeName="string"/>
    <ECProperty propertyName="targetKind" typeName="string"/>
    <ECProperty propertyName="targetStableId" typeName="string"/>
    <ECProperty propertyName="targetBodyId" typeName="string"/>
    <ECProperty propertyName="targetTopologyKind" typeName="string"/>
    <ECProperty propertyName="targetPersistentId" typeName="string"/>
    <ECProperty propertyName="targetOutputRevision" typeName="int"/>
    <ECProperty propertyName="sketchId" typeName="string"/>
    <ECProperty propertyName="sketchRevision" typeName="int"/>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="preMigrationHash" typeName="string"/>
    <ECProperty propertyName="preMigrationRevision" typeName="int"/>
    <ECProperty propertyName="extractorVersion" typeName="string"/>
    <ECProperty propertyName="evidenceHash" typeName="string"/>
    <ECProperty propertyName="migrationId" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="NamingAllocatorState">
    <BaseClass>bis:ElementUniqueAspect</BaseClass>
    <ECProperty propertyName="highWater" typeName="int"/>
    <ECProperty propertyName="nextCreationOrdinal" typeName="int"/>
    <ECProperty propertyName="highWaterCreationOrdinal" typeName="int"/>
    <ECProperty propertyName="copySerial" typeName="int"/>
    <ECProperty propertyName="epoch" typeName="string"/>
    <ECProperty propertyName="lastOperationId" typeName="string"/>
    <ECProperty propertyName="lastRestoreKey" typeName="string"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <!-- P0-1：receipt 是子元素（InformationRecordElement），不是 aspect；CodeSpec 见 §2.3.3 -->
  <ECEntityClass typeName="NamingOperationReceipt">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="operationId" typeName="string"/>
    <ECProperty propertyName="operationKind" typeName="string"/>
    <ECProperty propertyName="actorId" typeName="string"/>
    <ECProperty propertyName="baseVersionKey" typeName="string"/>
    <ECProperty propertyName="result" typeName="string"/>
    <ECProperty propertyName="errorCodesJson" typeName="string"/>
    <ECProperty propertyName="allocatedCount" typeName="int"/>
    <ECProperty propertyName="tombstonedCount" typeName="int"/>
    <ECProperty propertyName="lineageEdgeCount" typeName="int"/>
    <ECProperty propertyName="preflightDigest" typeName="string"/>
    <ECProperty propertyName="planDigest" typeName="string"/>
    <ECProperty propertyName="migrationId" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <!-- 可选（D-B0-04）：按需 topology 绑定桥；不默认 per-face -->
  <ECEntityClass typeName="TopologyBinding">
    <BaseClass>bis:ElementMultiAspect</BaseClass>
    <ECProperty propertyName="bindingKey" typeName="string"/>
    <ECProperty propertyName="bodyStableId" typeName="string"/>
    <ECProperty propertyName="topologyKind" typeName="string"/>
    <ECProperty propertyName="persistentId" typeName="string"/>
    <ECProperty propertyName="outputRevision" typeName="int"/>
    <ECProperty propertyName="signature" typeName="string"/>
    <ECProperty propertyName="bindingState" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECRelationshipClass typeName="DocumentIdentityOwnsNamingLedgers" strength="embedding">
    <BaseClass>bis:ElementOwnsChildElements</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="DocumentIdentity"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="NamingLedger"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="DocumentIdentityOwnsVersionEnvelope" strength="embedding">
    <BaseClass>bis:ElementOwnsUniqueAspect</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="DocumentIdentity"/>
    </Source>
    <Target multiplicity="(1..1)" roleLabel="is owned by" polymorphic="true">
      <Class class="DocumentVersionEnvelope"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="NamingLedgerOwnsNamedRecords" strength="embedding">
    <BaseClass>bis:ElementOwnsMultiAspects</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="NamedRecord"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="NamingLedgerOwnsLineageEdges" strength="embedding">
    <BaseClass>bis:ElementOwnsMultiAspects</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="NameLineageEdge"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="NamingLedgerOwnsLegacyMappings" strength="embedding">
    <BaseClass>bis:ElementOwnsMultiAspects</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="LegacyNameMapping"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="NamingLedgerOwnsOperationReceipts" strength="embedding">
    <BaseClass>bis:ElementOwnsChildElements</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="NamingOperationReceipt"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="NamingLedgerOwnsAllocatorState" strength="embedding">
    <BaseClass>bis:ElementOwnsUniqueAspect</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(1..1)" roleLabel="is owned by" polymorphic="true">
      <Class class="NamingAllocatorState"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="NamingLedgerOwnsTopologyBindings" strength="embedding">
    <BaseClass>bis:ElementOwnsMultiAspects</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="TopologyBinding"/>
    </Target>
  </ECRelationshipClass>
</ECSchema>
```

> 说明：上例不声明 ECDb 物理索引/枚举/CodeSpec/必填约束；EC 属性“必填”由私有 schema
> 与运行时校验共同保证。若采用独立 `LubanCADIdentity` schema，身份类移入该 schema 并引用
> `LubanCAD`/`BisCore`；`DocumentVersionEnvelope` 同时记录两个 schema 版本。

## Appendix B：错误码/四态映射（引用 shared 既有 `NamingErrorCode`）

| 错误码 | 解析态 | 说明 |
|---|---|---|
| `NAME_STALE_MISSING` | stale/missing | 无记录 |
| `NAME_STALE_DELETED` | stale/deleted | tombstone 无后继/undo-retire |
| `NAME_STALE_REVISION` | stale/revision | revision/signature 不一致 |
| `NAME_AMBIGUOUS_SIGNATURE` | ambiguous/signature-collision | 仅 legacy signature-only |
| `NAME_AMBIGUOUS_LINEAGE` | ambiguous/lineage | split/merge 不收敛/环 |
| `NAME_AMBIGUOUS_MULTIPLE` | ambiguous/multiple-candidates | 通用多候选 |
| `NAME_UNSUPPORTED_POSITIONAL` | unsupported/positional-reference | area/index/nearest |
| `NAME_UNSUPPORTED_VERTEX` | unsupported/vertex-unsupported | 顶点无稳定身份 |
| `NAME_UNSUPPORTED_KIND` | unsupported/kind-unsupported | kind 不支持 |
| `NAME_UNSUPPORTED_SCHEMA` | unsupported/schema-version | 高版本 |
| `NAME_LEGACY_UNRESOLVED` | unsupported/legacy-unresolved | 旧引用无法唯一映射 |
| `NAME_MISSING_SCOPE` | unsupported/missing-scope | 缺 scope/跨文档 |
| `NAME_HEAD_FALLBACK_DENIED` | unsupported/head-fallback-denied | 拒绝 head |
| `NAME_DUPLICATE_ID` | 写失败 | 重复分配/损坏 |
| `NAME_LINEAGE_CYCLE` | 写失败/ambiguous | 环 |
| `NAME_RECORD_CORRUPT` | 写失败/unsupported | 记录缺字段/不一致 |
| `NAME_PREFLIGHT_FAILED` | 预检失败 | 零写 |
| `NAME_PLAN_STALE` | 提交拒绝 | plan/base 变化 |
| `NAME_ALLOCATION_CONFLICT` | 写失败 | localKey/幂等冲突 |
| `NAME_WORKSPACE_DELETED` | stale/missing | workspace 已删 |
| `NAME_IMPORT_MAPPING_AMBIGUOUS` | ambiguous | 多 sourceKey 映射（B1 可不用） |

- RPC 层统一 `{ok:false,error:{code,message?,detail?,candidates?}}`；`stale/ambiguous` 不折叠
  为通用异常；失败结果不得携带 target；`message` 只作兼容/日志，UI 按 code/detail 本地化。

## Appendix C：参考（公开）

- `docs/architecture/AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`
- `docs/architecture/AIRR-AG1-NAMING-2026-12-06.md`
- `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`
- `docs/architecture/AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、`EXCEPTIONS.md`
- `docs/DEVELOPMENT-RULES.md`
- `luban-cad/packages/shared/src/modeling/{identity,workspace,reference-target,mate,history-contract,naming-service}.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `scripts/map-harness/corpus/identity/adversarial.json`
- `scripts/check-modeling-freeze.mjs`、`scripts/check-contract-freeze.mjs`、
  `scripts/check-contract-bundle.mjs`

---

*本文原为 B0 DRAFT 设计；2026-12-06 Owner 已批准 B0 schema/迁移设计与 D-B0-01..08
推荐组。schema 类名/字段名/物理索引、私有 backend 实现与验收证据仍待私有 schema
review/实现；本批准不等于独立 ARB/Security/Legal、格式冻结、实现完成、release 或
Gate；不改变 G0/G1/Stage 1，许可项仍 blocked。*

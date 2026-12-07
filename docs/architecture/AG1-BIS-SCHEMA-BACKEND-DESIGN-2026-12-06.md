# AG1 Phase B：BIS Schema 与后端实现设计包（2026-12-06）

> **状态：Design only；AIRR Owner approved 2026-12-06（OD-01..OD-05，owner-acting，
> 非独立 ARB/Security/Legal）；实现仍受私有 schema/migration ADR、迁移/回滚评审、
> 配对发布与逐域开工门约束。**
> 本文是 Phase B 的 **BIS/EC schema 与后端实现设计**，不是 AIRR、不是 ADR、不是 Owner/ARB
> 批准、不是实现授权、不是 Gate 证据，也不改变 **G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动**。AIRR 批准不等于本文设计已冻结，也不等于实现完成。
>
> 日期：2026-12-06
> 任务：B-09（Phase B 设计包；仅 docs）。
> 输入（只读）：`AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`、
> `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`、`AG1-CONTRACT-HARDENING-2026-12-06.md`、
> ADR-MAP-02/03/04/05/06/08/09、MAP v2.1、AG1 执行计划；
> `luban-cad/packages/shared/src/modeling/*` 与 `LubanFeatureRpcInterface` 当前公开契约；
> `INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、`EXCEPTIONS.md`、
> `docs/DEVELOPMENT-RULES.md`。
>
> **本文只使用公开、脱敏事实；不包含私有代码、私有路径、密钥、客户数据或 native 构建证据。**
> 私有 backend 的最终 schema 类名/字段名/索引、resolver 实现、迁移脚本、BIS 写回与
> GS/Slvs 进程实现，必须在私有仓另行 AIRR/ADR 评审并回填受控证据指针。本文不写产品代码、
> 不改 shared/backend/editor/viewer、不启动 live 栈、不 commit/push。

---

## 0. 阅读边界与交付物映射

### 0.1 本文回答什么

| 任务要求 | 本文对应章节 |
|---|---|
| 1. BIS/EC schema：NamingLedger/NamedRecord/Lineage/ImportMapping/allocator；FeatureDefinition/Instance、params v2、sketch v2、QuerySpec/compiled refs、output/body/part、GS receipts、config overlay、audit/journal；stable IDs/indices/containers | §2、§3、Appendix A |
| 2. 存储/迁移：dual-read、lazy migration、tombstones/high-water、exact restore vs copy、schema version gates、mixed-version writer gate、rollback；旧 fixture 矩阵 | §4 |
| 3. 后端模块边界：naming service、query resolver、feature executor、GS/MS handoff、undo/changeset、security/audit/quota；authority 与 zero-write 规则 | §5 |
| 4. 测试矩阵：StandaloneDb/unit/真栈 e2e/负例/故障；AT 映射 | §6 |
| 5. 性能/规模预算占位（待 Owner 批准） | §7 |
| 6. 明确声明：不含私有代码/路径/native 证据；私有 backend 实现待 AIRR/ADR | §0.5、§8、§10 |

### 0.2 本文不回答什么

- 不宣称命名服务、参数服务、草图域、QueryEngine、GS、BIS schema、迁移或任何产品路径已实现。
- 不宣称任何 AT 已运行或通过；`scripts/map-harness` 与 shared 参考运行时只作语义参考，
  不是产品证据、不是 Onshape parity、不是 Gate 证据。
- 不冻结最终 schema 版本号、类名、字段名、索引、模型名或发布列车；这些由私有 schema
  ADR/CCB 与接口冻结矩阵决定。
- 不替代私有 schema review、Legal/SBOM 评审、ARB 意见或 Owner 签字。
- 不覆盖 3D mate solver、assembly、drawing、PMI、DanQing、渲染管线、私有内核实现
  （另见 ADR-MAP-12/14 与许可例外）。

### 0.3 当前公开基线事实（只读审计结论）

| 领域 | 当前公开事实 | 设计含义 |
|---|---|---|
| RPC | `LubanFeatureRpcInterface` **1.87.0**；`FeatureTreeEntry.stableId?` 仅 feature；`BodyRef{bodyKey}`（ECInstanceId 存储句柄）；`LubanTopologyId{nodeId,entityId}`；`SketchRegionDto` 无 `regionId`；`VariableDto` 为整表；`FeatureFormField` 只有 name/label/kind/readOnly | 新写契约必须 additive、版本化；legacy 字段只 dual-read |
| BIS/schema | 公开文档登记 `LubanCAD` schema 1.0.2/1.0.3；1.0.3 有显式 `LubanCAD.Feature.stableId`；`LubanCAD.BodySolid` 为 body 元素；`DocumentVersionGate` 已存在 | 身份 plane 必须 additive；不得重建第二套数据库/模型库 |
| shared 契约 | `modeling/identity.ts`（四态 resolver/legacy 分类）、`params.ts`（ParamValue/Quantity/Tolerance/FieldSpec）、`expression-v2.ts`、`param-eval.ts`、`query.ts`（QuerySpec/SelectionSpec/hash/anchor binding）、`query-engine.ts`（合成 GeometryContext 参考执行器）、`naming-service.ts`（in-memory 参考运行时）、`feature.ts`、`feature-executor.ts`（ordered history 参考）、`gs-protocol.ts`（EvalRequest/Manifest 纯契约）、`version-gate.ts`、`config.ts`、`interop.ts`、`sketch-ir.ts`、`mate.ts` | 后端设计应复用这些纯契约/校验，不另造第二套 DTO/状态机 |
| 实现状态 | 产品实现、StandaloneDb 集成、真栈 e2e、AT 全部 **Not run**；harness fixture 为 skeleton/合成模型 | 本文所有验收均为设计目标，不是通过声明 |
| 例外 | X-05 草图整体覆写非 invertible；X-11 `strict:false`；X-15 跨 push native undo；X-08 solver GPL 仅 SaaS；X-16 fork history 未支持 | 设计必须保留 HITL/只读/回滚；不得宣称完整 undo 或 fork history |

> **D-06 A 注记（2026-12-06）**：上表列出的 `query-engine.ts`/`naming-service.ts`/
> `feature-executor.ts` 等 shared 运行引擎只作为 `modeling-reference`/oracle 语义参考
> （D-06 A 已批准）；生产实现不得依赖或 import reference 引擎，也不得让 `shared` 成为产品
> 运行时。纯类型/校验/解析/hash/错误码可以复用；最终以同一 corpus 经真实 RPC/backend 的
> conformance gate 为准。见 `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` D-06。

### 0.4 设计标记

- **[ADR]**：已批准 ADR 直接要求；实现不能偏离，偏离需修订 ADR。
- **[DESIGN]**：本文提出的实现级选择，需 AIRR Owner 批准后才能开工。
- **[OPEN-n]**：未决 Owner/架构/许可/规格裁决。
- **[BLOCKED]**：受外部前置（许可、私有仓、Gate、身份迁移）阻塞。
- **[PRIVATE]**：只能在私有 backend 仓实现的字段级/进程级细节；本文只给类别级边界。

### 0.5 私有实现与证据边界声明（任务要求 6）

**本文不包含私有代码、私有路径、密钥或 native 构建证据。** 本文只定义公开可评审的
BIS/EC 类别级 schema、持久化 JSON 形态、后端模块职责、权限/零写规则、测试矩阵与
性能占位。**私有 backend 的实现（schema 发布、EC 类编译、resolver、迁移脚本、BIS 写回、
GS/Slvs worker 适配、配额与审计落盘）必须在私有仓另行 AIRR/ADR 评审并回填受控证据指针；
在 AIRR Owner 批准、实现级 ADR/schema review 与配对发布门完成前，不得开始 Phase B
产品实现。** 本文不是实现授权，也不是任何签字。

---

## 1. 设计不变量与权威

### 1.1 四个平面

| 平面 | 归属 | 内容 | 禁止 |
|---|---|---|---|
| Document plane（BIS/iModel） | MS/BIS | `DocumentIdentity`、`NamingLedger`、`NamedRecord`、lineage、import mapping、version envelope、journal、receipt、output revision、body/part | 第二套数据库/文件存储；把 ECInstanceId 当设计身份 |
| Definition plane（shared DTO） | shared | `PersistentRef`、`RefScope`、`ParamValue`/`Quantity`/`Tolerance`、`QuerySpec`/`SelectionSpec`、`FeatureDefinition`/`FeatureInstance`、`SketchDefinition`/`SketchOutput`、`EvalRequest`/`ArtifactManifest` | 私有实现 import；第二份 DTO；把派生结果当事实 |
| Modeling plane（私有 backend/GS/Slvs） | MS + GS + solver worker | resolver/preflight、表达式权威求值、参数物化、几何求值、拓扑 id-map、solver envelope、cache key、迁移 | 第二套建模 API/事务/undo；GS 持 briefcase/回调；solver 泄漏 SLVS handle |
| Projection plane（web/viewer） | web/viewer | 树/选择/装饰件/对话框只消费已解析结果与失效态 | 自行分配/猜测 ID；自行解析签名；把屏幕坐标/行号持久化 |

### 1.2 权威矩阵（沿用 ADR-MAP-02/03 与 CH-N2-01）

| 动作 | MS（唯一可写） | GS（纯函数） | 专用 solver worker | UI/viewer |
|---|---|---|---|---|
| 分配 `StableId`/`BodyId`/`PartId`/`FeatureInstanceId`/`RegionId`/`OutputRef` | **唯一** | 禁止 | 禁止 | 禁止 |
| 生成 `entityProvenance`/`topologyIdMaps` | 消费/校验/绑定 | 返回候选 | 禁止 | 禁止 |
| 写 `NamingLedger`/`DocumentIdentity`/tombs/lineage | **唯一** | 禁止 | 禁止 | 禁止 |
| 分配 `outputRevision` | **唯一** | 只读回显 | 禁止 | 禁止 |
| 文档锚点 QuerySpec 解析 | **唯一** | 禁止回调 | 禁止 | 禁止 |
| op-local QuerySpec 求值 | 禁止（看不到计划内新实体） | **唯一** | 禁止 | 禁止 |
| BIS 写回/保存/push/pull | **唯一** | 禁止 | 禁止 | 禁止 |
| 草图求解/拖动帧 | 委派 | 禁止 | **唯一** | 只显示 |
| 持久引用写入 params/QuerySpec | **唯一**（写事务内） | 禁止 | 禁止 | 只发 seed/localKey |

### 1.3 可执行不变量（BIS-I1..I16）

1. **BIS-I1 单一数据库**：身份/参数/草图/输出/journal 全部存于 iModel/BIS；不建第二套
   JSON 文件库、SQLite 元数据库或并行 ledger。
2. **BIS-I2 名字不是位置**：新写持久引用只用 opaque ID + `RefScope`；禁止局部 int、数组下标、
   面积/质心排序、裸 `{nodeId,entityId}`、`bodyKey`、ECInstanceId、FeatureTreeEntry.id、
   kernel handle、屏幕坐标。
3. **BIS-I3 ID 永不复用**：删除即 tombstone；split 产生新 ID + lineage；merge 保留目标 ID；
   copy/fork/import 重生成 + 显式映射；undo 保留 high-water 并 retire 新 ID。
4. **BIS-I4 签名只做 matcher**：Region/topology signature 只校验 ID 命中一致性；不得用于
   候选搜索或 area/index/centroid/nearest fallback。
5. **BIS-I5 四态 fail-closed**：`resolved/stale/ambiguous/unsupported`；失败结果不得携带
   target；cardinality 0/1/>1 显式处理。
6. **BIS-I6 设计事实与派生分离**：params/身份/lineage/refs 是设计事实；solved 坐标、
   `SketchOutput`、compiled refs、topology id-map、artifact 是派生/可失效缓存。
7. **BIS-I7 preflight 零写**：validate→plan 在写事务前完成；preview/commit 同 plan；
   planDigest/base 变化则拒绝；失败零写。
8. **BIS-I8 单写管道**：参数化走 FeatureOp；直接编辑走 `EditTools.startCommand` +
   `basicManipulationIpc`/`solidModelingIpc`；草图为同一 journal/undo 语义；不得第二套事务。
9. **BIS-I9 MS 唯一 ID 权威**：GS 只返回 provenance/id-map 候选；写回事务内由 MS 分配/绑定；
   UI 只提交 localKey。
10. **BIS-I10 版本化/迁移**：schema/params/definition/contract 版本化；additive + 迁移 +
    旧 fixture + 回滚；未知高版本 fail-closed；不批量改写旧文档。
11. **BIS-I11 双门写者门**：文档级 `contractVersion/minWriterContractVersion` + 行级
    `paramsVersion/definitionVersion`；旧写者不得静默 strip v2 字段；未知键 passthrough
    （semantic-strict 子树如 QuerySpec 除外）。
12. **BIS-I12 读纯度**：读 API 不分配 ID、不迁移、不 rebuild、不写 ledger/journal；
    懒初始化必须与用户写事务分离并审计。
13. **BIS-I13 一条用户动作一个组**：一个逻辑 operation group 可含多物理事务；失败按逆序
    补偿；不得半组成功；内部 init/rebuild/migration 不进用户 undo 栈。
14. **BIS-I14 版本 pin 精确**：引用 pin changeset/named version/config；禁止 head fallback；
    跨文档缺 scope → `unsupported(missing-scope)`。
15. **BIS-I15 审计可归因**：删除/split/merge/remap/import/迁移/拒绝写 receipt/journal；
    actor/opId/base/result/错误码；无私有路径/密钥/客户数据。
16. **BIS-I16 许可/崩溃边界**：GS/Slvs 崩溃只杀 worker，MS 存活；GPL/AX 能力保持 blocked；
    不把未授权能力接线。

### 1.4 设计事实 vs 派生（BIS）

| 域 | 设计事实 | 派生/缓存 |
|---|---|---|
| 身份 | `NamedRecord`、lineage、legacy/import mapping、allocator high-water | 内存索引、签名候选表 |
| 参数 | `ParamsEnvelope.paramsJson`、`SketchDesign.definitionJson`、变量行 | `EvalResult` 快照、AST、cache key |
| 草图 | 13 类实体/顶点/约束/外部引用的名义值与 `exprParams` | solved 坐标、`SketchOutput`、region 提取结果、solve envelope |
| 查询 | 持久 `QuerySpec`（nodeId/意图） | compiled refs、`queryHash` 缓存、anchor binding 缓存 |
| 几何 | body/part/outputRef、FeaturePort 当前 revision、feature 输出定义 | artifact bytes、topology id-map、content hash |
| 配置 | `ConfigDefinition`、`Configuration` 选值、规则 | config overlay 投影、visibility/BOM 投影 |
| 审计 | journal/receipt/operation receipt | UI 日志、遥测 |

---

## 2. BIS/EC Schema 设计

### 2.1 放置与版本

**主方案 [DESIGN，OPEN-N4]**：在现有 `LubanCAD` schema 上 **additive** 增加身份/输出/journal
类，版本占位 **1.0.4**（最终版本由私有 schema ADR/CCB 决定；本文不冻结）。

**替代方案 [DESIGN]**：独立 `LubanCADIdentity 1.0.0` schema，引用 `BisCore` 与 `LubanCAD`。
语义不变；若采用，`DocumentVersionEnvelope` 必须同时记录两个 schema 版本，且 reader 必须
同时校验。

共性要求：

- 只 additive：不改既有类/属性类型、不删属性、不改 CodeSpec 语义；新属性 optional + 运行时
  必填校验；新类/关系新版本引入。
- 身份类放在**文档级 identity DefinitionModel**；不进入用户可见 tab/feature 树；
  用户 UI 不得删除 identity model 或其元素（应用层守卫 + ACL）。
- 不把 ECInstanceId/UserLabel 当身份；存储句柄只可在后端内部使用。
- 不使用 `ElementRefersToElements` 作为 line/identity 边；lineage 用 aspect；port 依赖用
  EDE 子类存储（EDE 回调/执行仍可选）。
- `jsonProperties` 只放非身份、非解析、非迁移扩展；解析/迁移需要的字段必须是显式 EC 属性，
  不得只藏 JSON。

### 2.2 容器/模型布局

| 容器 | BIS 类型 | 内容 | 生命周期/保护 |
|---|---|---|---|
| `LubanCAD.Identity`（建议名） | `DefinitionModel` | `DocumentIdentity`、`NamingLedger`、ledger aspects、`DocumentVersionEnvelope` | 文档级；不可被用户 UI 删除/改名；copy/fork/import 生成新 token；in-place restore 保留 |
| `LubanCAD.Definitions`（建议名） | `DefinitionModel` | `FeatureDefinition` 注册表（按 interfaceId@version） | 文档级；只读注册表缓存；可重建但需 provenance |
| `LubanCAD.Journal`（建议名） | `DefinitionModel` | `CommandJournalEntry`、`IdempotencyRecord`、预留 `DomainEventOutbox` | 文档级；append-only；不可被普通编辑删除 |
| workspace DefinitionModel（现有） | `DefinitionModel` | `Feature`/`Sketch`/`VariableTable`/`VariableRow`/`ConfigDefinition`/`Configuration`/`FeaturePort`/`DirectEdit` | 现有 Part Studio scope；workspace 删除时写 tombstone |
| `LubanCAD.Receipts`（建议名） | `DefinitionModel` | `EvalReceipt`、`OutputRevision`、`ArtifactRecord`、`TopologyIdMapRecord` | 文档级（按 workspaceId 分区属性）；append-only；GC 规则另立 ADR（§8 OPEN-BIS-14） |
| `LubanCAD.Cache`（建议名） | `DefinitionModel` | `SketchSolveReceipt`、`SketchOutputRecord`、`QueryCompiledCache`、可选 `DerivedCacheEntry` | 可丢弃；不备份、不进版本 pin、不参与身份 |

> `LubanCAD.Receipts` 与 `LubanCAD.Cache` 的物理模型名/分区方式由私有 schema ADR 定；
> 关键语义是：**receipt/output revision 是可审计事实，cache 是可丢弃派生**。不得把两者混为
> 一类，也不得让 cache 成为第二事实源。

### 2.3 CodeSpec / Code 唯一性

BIS `Element` 有 `Code`（CodeSpec + scope + value），可表达元素级唯一性；`ElementAspect` 没有
Code，唯一性由应用层命名服务保证。建议：

| 类 | CodeSpec（建议） | Code scope | Code value | 唯一性语义 |
|---|---|---|---|---|
| `DocumentIdentity` | `LubanCAD.DocumentIdentity` | Model | `documentToken` | 1/文档 |
| `NamingLedger` | `LubanCAD.NamingLedger` | ParentElement（`DocumentIdentity`） | `workspaceId` | 1/workspace |
| `FeatureDefinition` | `LubanCAD.FeatureDefinition` | Model | `interfaceId + "@" + version` | 1/接口版本 |
| `FeaturePort` | `LubanCAD.FeaturePort` | ParentElement（`Feature`） | `portId` | 1/feature/port |
| `VariableRow` | `LubanCAD.VariableRow` | ParentElement（`VariableTable`） | `rowId` | 1/table/row |
| `Configuration` | `LubanCAD.Configuration` | ParentElement（workspace 容器） | `configId` | 1/workspace/config |
| `CommandJournalEntry` | `LubanCAD.CommandJournalEntry` | Model | `opId` | 1/opId |
| `IdempotencyRecord` | `LubanCAD.IdempotencyRecord` | Model | `scopeKey + ":" + idempotencyKey` | 1/幂等键 |
| `EvalReceipt` | `LubanCAD.EvalReceipt` | Model | `receiptId` | 1/receipt |
| `ArtifactRecord` | `LubanCAD.ArtifactRecord` | Model | `contentHash + "@" + locator` | 内容去重 |

- `NamedRecord`/`NameLineageEdge`/`LegacyNameMapping`/`ImportMapping`/
  `NamingAllocatorState` 是 aspect，无 Code；`stableId` 等唯一性在命名服务内做（EC 查询 +
  应用层索引 + 写事务内重验）。
- `NamingOperationReceipt` 不在此列：按 NAMING §2.3.3 采用
  `bis:InformationRecordElement` 子元素 + `ElementOwnsChildElements` + CodeSpec
  （§2.4.1 已同步）。
- `CodeSpec` 名称/scope 类型由私有 schema ADR 编译验证；`ParentElement` scope 用于
  feature/port、table/row、ledger/record 等父子唯一性。
- 不对 aspect 使用“以 JSON 字段做唯一索引”作为唯一性保证；不得把唯一性只留给前端。

### 2.4 Naming plane（身份/lineage/import/allocator）

#### 2.4.1 类/属性表

| EC 类/aspect | 基类 | 宿主/容器 | 基数/生命周期 | 关键属性 | 用途 |
|---|---|---|---|---|---|
| `DocumentIdentity` | `bis:InformationRecordElement` | Identity DefinitionModel | 1/文档；不可删 | `documentToken`(string), `namespaceEpoch`(string), `schemaVersion`(string), `createdAt`(dateTime), `updatedAt`(dateTime) | 文档命名空间根 |
| `DocumentVersionEnvelope` | `bis:ElementUniqueAspect` | `DocumentIdentity` | 1/文档 | `contractVersion`(int), `minWriterContractVersion`(int), `minReaderContractVersion`(int), `namingRecordSchemaVersion`(int), `updatedAt`(dateTime) | 文档级写者/读者门（contract 三字段）；params/definition 版本按对象行/ledger 记录（见 §4.6）；`namingRecordSchemaVersion` 仅命名记录 schema 代际，不是 params/sketch/definition 代际 |
| `NamingLedger` | `bis:InformationRecordElement` | Identity DefinitionModel；DocumentIdentity 子元素 | 1/workspace | `workspaceId`(string), `workspaceKind`(string), `documentToken`(string), `recordSchemaVersion`(int), `paramsVersion`(int), `ledgerState`(string), `createdAt`, `updatedAt` | workspace 命名索引根；workspace 删除时保留并写 `workspaceDeleted` tombstone |
| `NamedRecord` | `bis:ElementMultiAspect` | `NamingLedger` | 0..N；tombstone 保留（Phase B 不 GC） | `stableId`, `idKind`, `recordState`, `recordRevision`(int), `workspaceId`, `name?`, `ownerKey?`, `ownerKind?`, `signature?`, `signatureVersion?`(int), `sketchRevision?`(int), `paramsVersion?`(int), `creationOrdinal?`(int), `origin`, `sourceStableId?`, `sourceDocumentToken?`, `sourceVersionKey?`, `sourceChecksum?`, `importMappingKey?`, `tombstoneReason?`, `createdAt`, `updatedAt`, `createdBy?`, `lastOperationId?` | 身份记录 |
| `NameLineageEdge` | `bis:ElementMultiAspect` | `NamingLedger` | append-only | `predecessorId`, `successorId`, `edgeKind`, `predecessorRecordRevision`(int), `successorRecordRevision`(int), `predecessorSignature?`, `successorSignature?`, `evidenceHash?`, `operationId?`, `createdAt` | split/merge/remap/delete/undo-retire 的 lineage |
| `LegacyNameMapping` | `bis:ElementMultiAspect` | `NamingLedger` | append-only/迁移 | `legacyKind`, `legacyKey`, `stableId?`, `sketchId?`, `sketchRevision?`(int), `paramsVersion?`(int), `preMigrationHash?`, `preMigrationRevision?`(int), `extractorVersion?`, `resolution`(`unique/ambiguous/missing/unsupported`), `evidenceHash`, `migrationId`, `createdAt` | 旧 ID 唯一映射与证据 |
| `ImportMapping` | `bis:ElementMultiAspect` | `NamingLedger` | 每 imported sourceKey 一条 | `sourceKey`, `targetStableId`, `sourceKind?`, `sourceVersion?`, `sourceChecksum?`, `importFeatureId?`, `externalSourceAspectKey?`, `mappingVersion`(int), `state`(`mapped/ambiguous/missing`), `createdAt` | import/re-import remap |
| `NamingOperationReceipt` | `bis:InformationRecordElement` | `NamingLedger`（子元素） | append-only/审计；0..N；不随 feature/sketch 删除 | `operationId`, `operationKind`, `actorId?`, `baseVersionKey`, `result`(`committed/rejected/preflight-failed`), `errorCodesJson?`, `allocatedCount`(int), `tombstonedCount`(int), `lineageEdgeCount`(int), `preflightDigest?`, `planDigest?`, `migrationId?`, `createdAt` | 命名写回执；**不参与解析**；CodeSpec scope=`ParentElement(NamingLedger)`，value=`operationId` |
| `NamingAllocatorState` | `bis:ElementUniqueAspect` | `NamingLedger` | 1/ledger | `nextSerial`(int), `highWater`(int), `nextCreationOrdinal`(int), `highWaterCreationOrdinal`(int), `copySerial`(int), `epoch`(string), `lastOperationId?`, `lastRestoreKey?`, `updatedAt` | 非身份计数/high-water；不是身份来源 |

**`idKind` 值域（建议；最终由私有 schema ADR 固化）**

`sketch`、`sketchEntity`、`sketchVertex`、`sketchCurve`、`sketchConstraint`、`sketchRegion`、
`body`、`part`、`bodySet`、`featureInstance`、`occurrence`、`mateConnector`、`plane`、
`curve`、`surface`。`topologyBinding` 为 reserved（D-B0-04 启用前 writer 不得写）。

**拓扑（face/edge/vertex）的身份载体 [DESIGN，需 AIRR/schema review 确认]**：
不默认对每个 face/edge/vertex 建 `NamedRecord`（规模不可控）。拓扑身份载体以
NAMING §2.7 为唯一模型：shared `FaceId/EdgeId/VertexId` 是
`TopologyBinding.bindingKey`，由 `TopologyBinding` 桥接到
`(bodyStableId, topologyKind, persistentId, outputRevision)`；`TopologyIdMapRecord`
是每 output revision 的可丢弃派生 id-map，**不是身份**。`NamedRecord` 只在需要跨
revision lineage 的拓扑锚点上按需记录（`idKind:"topologyBinding"` 预留；首切片
可不用）。该选择必须由私有 schema ADR 与 AIRR 明确，本文不冻结。

> **2026-12-06 B0-FIX/B0-FIX2 对齐注记（不改变本文状态）**：
>
> 1. NAMING P0-1 把 `NamingOperationReceipt` 统一为
>    `bis:InformationRecordElement` + `ElementOwnsChildElements` + CodeSpec
>    （ParentElement=`NamingLedger`）。本节主表与关系表已于 B0-FIX2 按该元素模型
>    同步；旧 aspect + `ElementOwnsMultiAspects` 描述仅作为**永久历史参考**，不再是
>    schema 描述源。NAMING §2.3.3 为唯一模型，不得两套并存。
> 2. 拓扑载体以 NAMING §2.7 为唯一模型：`FaceId/EdgeId/VertexId` =
>    `TopologyBinding.bindingKey`，`TopologyIdMapRecord` 仅为派生 id-map；本节主文
>    已按该模型表述，D-B0-04 批准时同批确认。
> 3. `NamingLedger.paramsVersion` 与 `NamingAllocatorState.nextSerial` 的字段差异见
>    NAMING §6.1 差异表；B0 不把二者作为第二版本/身份真源。
> 4. `SketchSolveReceipt` 的求解容差字段已按 B0-SKETCH 统一命名为
>    `solverLengthTolerance`/`solverAngleTolerance`（原 `lengthTolerance`/
>    `angleTolerance` 不再使用）。

#### 2.4.2 关系表

| EC 关系（建议名） | 基类 | Source → Target | 基数 | 说明 |
|---|---|---|---|---|
| `DocumentIdentityOwnsNamingLedgers` | `bis:ElementOwnsChildElements` | DocumentIdentity → NamingLedger | 1 → 0..* | ledger 随文档；workspace 删除不删 ledger |
| `DocumentIdentityOwnsVersionEnvelope` | `bis:ElementOwnsUniqueAspect` | DocumentIdentity → DocumentVersionEnvelope | 1 → 1 | 版本门 |
| `NamingLedgerOwnsNamedRecords` | `bis:ElementOwnsMultiAspects` | NamingLedger → NamedRecord | 1 → 0..* | 身份记录 |
| `NamingLedgerOwnsLineageEdges` | `bis:ElementOwnsMultiAspects` | NamingLedger → NameLineageEdge | 1 → 0..* | append-only |
| `NamingLedgerOwnsLegacyMappings` | `bis:ElementOwnsMultiAspects` | NamingLedger → LegacyNameMapping | 1 → 0..* | 迁移证据 |
| `NamingLedgerOwnsImportMappings` | `bis:ElementOwnsMultiAspects` | NamingLedger → ImportMapping | 1 → 0..* | 导入映射 |
| `NamingLedgerOwnsOperationReceipts` | `bis:ElementOwnsChildElements` | NamingLedger → NamingOperationReceipt | 1 → 0..* | 审计；receipt 是子元素，不是 aspect（NAMING §2.3.3） |
| `NamingLedgerOwnsAllocatorState` | `bis:ElementOwnsUniqueAspect` | NamingLedger → NamingAllocatorState | 1 → 1 | high-water |

#### 2.4.3 记录生命周期

```text
                 allocate
                    │
                    ▼
                 active ──modify──► active (recordRevision++)
                    │
        ┌───────────┼─────────────────────────┐
        │ delete    │ split                    │ merge(source)
        ▼           ▼                          ▼
   tombstoned    tombstoned + successors   tombstoned + successor=target
   (no succ)     (split lineage)           (merge lineage)
        ▲
        │ undo-retire（补偿事务，仅当 ID 在已撤回 operation group 中被外部引用）
        │
   retiredUndo（保留 high-water；不得复用）

legacyUnresolved（旧引用无法唯一映射；只读；不得当作 active）
imported（origin=imported 的 active 记录；仍可 consume/delete）
```

- `recordState ∈ {active, tombstoned, legacyUnresolved, retiredUndo}`。
- `tombstoned` 无 successor → `stale(deleted)`；有 successor 且所有分支收敛到唯一 active →
  `resolved(viaLineage=true)`；多目标/分支不完整/环 → `ambiguous(lineage)`。
- `legacyUnresolved` → `unsupported(legacy-unresolved)`，要求重选；不回退旧几何/旧 ID。
- Phase B 不 GC tombstone；未来 GC 必须 Owner 批准 + 审计 + 可达性规则。

### 2.5 FeatureDefinition / FeatureInstance / params v2 / history

| EC 类/aspect | 基类 | 宿主/容器 | 关键属性 | 说明 |
|---|---|---|---|---|
| `FeatureDefinition` | `bis:InformationRecordElement` | `LubanCAD.Definitions` | `interfaceId`, `version`(int), `paramsSchemaId`, `paramsSchemaVersion`(int), `evaluatorId`, `evaluatorVersion`, `inputSpecsJson`, `outputSpecsJson`, `migrationsJson`, `conformanceStatus`, `trustLevel`, `definitionDigest`, `createdAt` | 版本化定义注册表（单一清单来源）；不存 QuerySpec/实例选择 |
| `Feature`（现有 `LubanCAD.Feature`） | 现有 | workspace DefinitionModel | additive：`featureInstanceId`, `interfaceId`, `definitionVersion`(int), `historyPosition`(int), `rowKind`(`feature/directEdit/import`), `rowStatus`(`active/pending/faulted/suppressed/rollbackClipped`), `paramsVersion`(int), `lastReceiptId?`, `tombstoneReason?` | feature 实例身份/位置/状态；变量/查询变量是 `VariableRow` history 行，不是 Feature 行；`FeatureTreeEntry.stableId` 是 legacy 读回退 |
| `FeaturePort` | `bis:InformationRecordElement` | workspace DefinitionModel；Feature 子元素 | `portId`, `kind`, `bodySetMin`(int), `bodySetMax`(int), `currentOutputRevision`(int), `outputValidity`(`valid/stale/faulted/suppressed/rollbackClipped`), `bodySetId?`, `lastReceiptId?`, `updatedAt` | feature-owned 逻辑输出端口 |
| `DirectEdit` | `LubanCAD.Feature`（子类） | workspace DefinitionModel | `editKind`, `channel`, `ipc`, `sourceFeatureInstanceId?`, `directEditDefinitionJson`, `resolvedRefsJson` | 直接编辑的 direct feature record；与普通 feature 同序/同 undo journal |
| `ParamsEnvelope` | `bis:ElementUniqueAspect` | `Feature` | `paramsVersion`(int, 2), `paramsJson`(string), `paramsDigest`, `unknownKeyPolicy`(`passthrough`), `updatedAt`, `updatedBy?`, `lastOperationId?` | v2 参数事实（canonical JSON）；v1 仍读现有 params |
| `VariableTable` | `bis:InformationRecordElement` | workspace DefinitionModel | `workspaceId`, `schemaVersion`(int；**表容器布局版本**，建议改名 `tableSchemaVersion`), `createdAt`, `updatedAt` | 变量行容器（Part Studio/查询变量）；此字段不是文档级 `documentParamsVersion`，也不是行级 `paramsVersion`，不参与参数 reader/writer 门 |
| `VariableRow` | `bis:InformationRecordElement` | `VariableTable` 子元素 | `rowId`, `name`, `variableKind`(`variable/queryVariable`), `type`, `historyPosition`(int), `paramsVersion`(int), `expressionJson?`, `queryJson?`, `provenanceJson?`, `tombstoneState`(`active/tombstoned/legacyUnresolved`), `createdAt`, `updatedAt` | history 行；行 ID 不复用；查询变量存 QuerySpec |
| `FeatureOwnsPorts` | `bis:ElementOwnsChildElements` | Feature → FeaturePort | 1 → 0..* | 级联删除 port；port 状态随 feature |
| `PortDrivesPort` | `bis:ElementDrivesElement` | FeaturePort → FeaturePort | 0..* | 持久 port 依赖存储；EDE 回调/执行可选 |

**硬规则**

- 参数化唯一写管道仍是 `LubanFeatureRpcInterface` FeatureOp；本 schema 不新增公共建模 API。
- `FeatureInstance` 的持久身份是 `featureInstanceId`；`historyPosition`/`creationOrdinal`/
  `instanceIndex`/树行号不是身份。
- `ParamsEnvelope` 是 v2 参数的**唯一**事实；同一 feature 不得同时以 v1 params 与 v2 envelope
  作为两个事实源。首次 v2 写在同一事务把 `paramsVersion=2` 落到 Feature 与 envelope。
- `VariableRow` 是 history 行；变量名可见性由 `historyPosition` 决定；不得展开为全局变量表。
- `DirectEdit` 与普通 feature 共用 ordered history、端口、suppression、rollback、dirty closure、
  journal/undo/audit；不得旁路 `EditTools`/标准 IPC。
- `PortDrivesPort` 是 BIS 关系存储，不等于 EDE 回调；EDE 异常/cycle 按 session-fatal 处理。

### 2.6 Sketch v2

| EC 类/aspect | 基类 | 宿主/容器 | 关键属性 | 说明 |
|---|---|---|---|---|
| `Sketch`（现有 `LubanCAD.Sketch`） | 现有 | workspace DefinitionModel | additive：`sketchId`, `paramsVersion`(int), `sketchRevision`(int), `designHash`, `lastReceiptId?` | 草图元素；v1 仍读现有 params |
| `SketchDesign` | `bis:ElementUniqueAspect` | `Sketch` | `paramsVersion`(int, 2), `sketchRevision`(int), `designHash`, `definitionJson`(string), `unitSystemJson`, `planeJson`, `updatedAt`, `updatedBy?` | v2 设计事实；13 类实体/顶点/约束/外部引用/plane；**不含 solved 坐标** |
| `SketchSolveReceipt` | `bis:InformationRecordElement` | `LubanCAD.Cache` | `receiptId`, `sketchId`, `sketchRevision`(int), `designHash`, `solveStatus`(`solved/underConstrained/overConstrained/failed`), `dof`(int), `solverId`, `solverVersion`, `solverLengthTolerance`(double), `solverAngleTolerance`(double), `seed`(double), `solvedHash`, `envelopeValid`(boolean), `createdAt` | 求解 envelope 证据；cache/可丢弃；不产生设计事实；B0-FIX 统一容差命名 |
| `SketchOutputRecord` | `bis:InformationRecordElement` | `LubanCAD.Cache` | `outputId`, `sketchId`, `sketchRevision`(int), `designHash`, `outputEligible`(boolean), `outputHash`, `extractorVersion`, `artifactLocator`, `createdAt` | 派生 `SketchOutput`/region 的可重算产物；按 revision 消费 |

**硬规则**

- `Sketch.params`（v1）整体是 `legacySolvedSnapshot`：只读派生，不追溯区分 authored/solved；
  不得复制到 `SketchDesign`。
- `SketchDesign` 不包含 `solved`/`solve`/`__solved`/坐标写回字段；v2 writer 见到这些键
  必须 `sketch/invalid-envelope`/`legacySolvedField` 拒收。
- solve envelope 失败（failed/over）不生成 `SketchOutputRecord`；under 默认
  `outputEligible=false`（CH-S3-03），下游消费必须 `validity.valid && outputEligible`。
- `SketchRevision` 是草图求值版本（opaque int/内容寻址），不是 changeset id/OpLog 序号。
- 求解会话（拖动/诊断）是专用 solver worker；帧内零持久写；commit 一次 undo group；
  worker crash 只标记 op fault。

### 2.7 QuerySpec / SelectionSpec / compiled refs 持久化

| 位置 | 形态 | 说明 |
|---|---|---|
| `Feature` `ParamsEnvelope.paramsJson` | `FeatureInstance.queries: Record<inputId, SelectionInput>` | 每个输入持久 `SelectionInput{scope,spec,query,compiled?}`；`query` 是设计意图；`compiled` 只是派生、可丢弃 |
| `SketchDesign.definitionJson` | `SketchExternalReference.source: QuerySpec / PersistentRef` + `entityToSource` | 投影/Use/Intersection 的持久来源；不得数字 id/裸 topology id |
| `VariableRow(variableKind="queryVariable")` | `queryJson` = `QuerySpec` | 命名 QuerySpec；下游按名/位置绑定，不展开静态集合 |
| `QueryCompiledCache`（可选，`LubanCAD.Cache`） | `queryHash`, `sourceTokenJson`, `configDigest`, `resolverVersion`, `resolutionDigest`, `refsJson`, `createdAt`, `expiresAt?` | 可丢弃缓存；使用前必须校验 queryHash/token/config/resolverVersion/digest；不得作为 stale fallback |
| `EvalReceipt` | `queryResolutionDigest` + anchor binding digest | 写回证据；不保存全量 refs 作为设计事实 |

**硬规则**

- 新写 `queryVersion:2`；每个节点 `nodeId`（`qnd_` + 128-bit 随机 hex）创建时分配、持久、
  不可变；reorder/编辑兄弟/冷开/undo 不变；copy/fork/import 重新分配。
- `queryHash = sha256(stableStringify(canonicalize(spec)))`；canonicalize 含 queryVersion/
  nodeId/kind/字段/ordered 数组顺序；对象键排序、undefined 省略、数字有限。
- `resolvedAnchorBindings[]` 必须按 nodeId 对号；`queryResolutionDigest` 覆盖 queryHash 全集 +
  bindings/diagnostics；缺失/重复/hash 不匹配 → fail-closed。
- QuerySpec 内禁止 ECInstanceId/bodyKey/kernel handle/面积/数组下标/屏幕坐标/features 行号。
- compiled refs 不是事实；不得在没有 recheck 的情况下用于 commit 或写回。
- AG1 只做文档锚点 resolver + 契约；op-local runtime 属 AG3/WP-04A，不得在 AG1 宣称实现。

### 2.8 Output / Body / Part / BodySet / GS receipts

| EC 类/aspect | 基类 | 宿主/容器 | 关键属性 | 说明 |
|---|---|---|---|---|
| `BodySolid`（现有） | 现有 | workspace 模型 | additive：`bodyId`, `partId?`, `bodySetId?`, `bodyState`(`active/consumed/tombstoned`), `outputFeatureInstanceId`, `outputPortId`, `outputRevision`(int), `origin`(`authored/imported/pattern/derived`), `sourceStableId?`, `contentHash?` | 几何体身份；contentHash 只完整性/缓存 |
| `Part` | `bis:InformationRecordElement` | workspace DefinitionModel | `partId`, `workspaceId`, `composite`(boolean), `bodySetId?`, `origin`, `state`(`active/tombstoned`), `createdAt` | 零件身份；`PartRef ≠ BodyRef`；composite 独立 PartId |
| `BodySet` | `bis:InformationRecordElement` | workspace DefinitionModel | `bodySetId`, `workspaceId`, `outputRefJson`, `min`(int), `max`(int), `state` | 多 body 输出集合 |
| `EvalReceipt` | `bis:InformationRecordElement` | `LubanCAD.Receipts` | `receiptId`, `workspaceId`, `opId`, `groupId`, `journalSeq`(int), `sourceTokenJson`, `commandJson`, `configDigest`, `queryResolutionDigest`, `evalEnvelopeJson`, `manifestDigest`, `status`(`accepted/committed/rejected/failed/partial`), `createdAt` | GS 求值/写回回执；append-only；不参与解析 |
| `OutputRevision` | `bis:ElementMultiAspect` | `EvalReceipt` | `outputRefJson`, `featureInstanceId`, `portId`, `outputRevision`(int), `bodySetId?`, `outputKind`, `artifactLocator`, `contentHash`, `topologyIdMapLocator?`, `topologyIdMapDigest?`, `validity`, `createdAt` | 每个逻辑输出的 revision；逻辑身份仍是 OutputRef |
| `ArtifactRecord` | `bis:InformationRecordElement` | `LubanCAD.Receipts` | `locator`, `contentHash`, `kind`, `byteSize`(int), `pinnedByVersionIdsJson?`, `createdAt` | CAS 引用；hash 只完整性/去重；不是身份 |
| `TopologyIdMapRecord` | `bis:InformationRecordElement` | `LubanCAD.Receipts` | `outputRefJson`, `idMapVersion`(int), `locator`, `digest`, `entriesCount`(int), `createdAt` | 每 output revision 的 topology id-map；绑定脸/边/顶点 persistentId |

**硬规则**

- `BodyId`/`PartId`/`OutputRef`/`FeatureInstanceId` 创建时分配并持久；`outputRevision` 是逻辑
  revision，单调递增；content hash/artifact locator 不替代身份。
- body modify 保留 BodyId；consume/delete tombstone；split 新 ID + lineage；merge 保留目标；
  pattern/mirror 每实例新 ID + `FeatureInstanceId`；`instanceIndex` 非身份。
- part 与 body 解耦；composite part 独立 PartId；MateConnector 是 OutputRef + BodyId +
  owner/attachTo query lineage（§2.4 记录 + §2.7 QuerySpec）。
- GS 只返回 `entityProvenance`/`topologyIdMaps` 候选；MS 写回事务内分配/绑定 ID；
  `topologyIdMaps` 缺失/不完整/重复/指向未知 body/output → 零写。
- receipt 回显 `sourceToken/command/config/queryResolutionDigest`；写回重查一致才写。
- `partial` 默认仅诊断、非持久；只有显式 savepoint commit 且标记 partial 才可保留，并阻断下游。

### 2.9 Config overlay

| EC 类/aspect | 基类 | 宿主/容器 | 关键属性 | 说明 |
|---|---|---|---|---|
| `ConfigDefinition` | `bis:InformationRecordElement` | workspace DefinitionModel | `workspaceId`, `configSchemaVersion`, `configDefinitionVersion`, `definitionDigest`, `propertiesJson`, `rulesJson`, `visibilityJson`, `inputPropagationsJson`, `createdAt`, `updatedAt` | 单一配置定义；规则/属性/可见性/传播；不复制历史树 |
| `Configuration` | `bis:InformationRecordElement` | workspace DefinitionModel | `configId`, `workspaceId`, `configRevision`, `selectedValuesJson`, `valuesDigest`, `pinnedVersionRefJson`, `createdAt`, `updatedAt` | 命名配置实例；状态是配置域事实；pinned version/config |
| `ConfigProjectionReceipt`（可选） | `bis:ElementMultiAspect` | `EvalReceipt`/审计 | `configId`, `configRevision`, `baseHistoryRevision`, `projectionDigest`, `createdAt` | 可选审计；不承载配置事实 |

**硬规则**

- 单棵树 + config overlay（ADR-MAP-08 §2.1）；禁止为每个 config 复制 Feature/history 行。
- `ConfigContext` 必须显式（`mode:"default"|"named"`；named 需 configId）；进入引用解析、
  dirty closure、完整求值键/cache key。
- overlay 投影（可见性/抑制/参数/part 属性/BOM）是派生；不成为第二事实源；切换 config
  不重写实例 params/Feature 元素。
- config 规则/visibility/input propagation 的字段级语义由 ADR-MAP-13 与 config 契约承担；
  本文只定义 BIS 持久形态与 digest。

### 2.10 Audit / journal / version gate

| EC 类/aspect | 基类 | 宿主/容器 | 关键属性 | 说明 |
|---|---|---|---|---|
| `CommandJournalEntry` | `bis:InformationRecordElement` | `LubanCAD.Journal` | `opId`, `groupId`, `journalSeq`(int), `sessionId`, `branchId`, `actorId`, `actorKind`, `baseTokenJson`, `resultTokenJson?`, `idempotencyKey?`, `payloadHash`, `status`(`accepted/committed/rejected/failed/cancelled`), `physicalTxnRefsJson`, `childReceiptIdsJson`, `affectedFeatureIdsJson`, `affectedOutputRefsJson`, `userVisible`(boolean), `createdAt` | 应用 operation journal；undo/receipt/协同事件依据；不是 redo 栈 |
| `IdempotencyRecord` | `bis:InformationRecordElement` | `LubanCAD.Journal` | `scopeKey`, `idempotencyKey`, `payloadHash`, `opId`, `receiptId`, `createdAt` | 幂等记录；同键同载荷返回原 receipt；同键异载荷拒绝 |
| `DomainEventOutbox`（预留，默认 off） | `bis:InformationRecordElement` | `LubanCAD.Journal` | `eventId`, `opId`, `groupId`, `journalSeq`(int), `actorId`, `baseTokenJson`, `resultTokenJson`, `affectedFeatureIdsJson`, `affectedOutputRefsJson`, `status`, `createdAt` | 协同预留；Phase B 不启用 |
| `DocumentVersionEnvelope` | 见 §2.4 | DocumentIdentity | 版本字段 | 文档级写者/读者门 |
| `NamingOperationReceipt` | 见 §2.4 | NamingLedger | 命名写回执 | 身份写审计 |

**硬规则**

- journal/undo/changeset 三种概念分离：journal 是审计/幂等/重放依据；session undo stack 是
  会话游标；changeset 是 push 后不可变历史（ADR-MAP-09 §2.1）。
- `journalSeq` 在其 epoch（同 session/branch、未 rebase）内单调；undo/redo/rebase 以新事件
  追加，不得回退/重用；跨 epoch 用 changeset 祖先 + branch fencing，不比较裸序号。
- 一个 logical group 可含多个物理事务；失败逆序补偿；半组不允许。
- 幂等键按 tenant（当前缺省，见 X-22）/document/workspace/actor/session 作用域；
  同键同载荷返回原 receipt；同键异载荷拒绝。
- `DomainEventOutbox` 只是预留；presence/comments/branch/merge 不在 Phase B 实现。

### 2.11 Stable IDs / indices / containers（代码级）

#### 2.11.1 ID 形态

| ID | 建议格式 | 语义 |
|---|---|---|
| `documentToken` | 随机 GUID（不透明） | 文档命名空间根；copy/fork/import 新生；in-place restore 保留 |
| `workspaceId` | 现有 scope UUID 或 `ps-N` legacy 标签（不透明） | workspace 命名空间；typed tab 完整契约归 WP-12A |
| `stableId` | `lbid_` + 128-bit 随机 hex（32 hex） | 文档作用域持久身份；不携带 kind/顺序/面积/workspace |
| `SketchEntityId`/`SketchVertexId`/`SketchRegionId`/`BodyId`/`PartId`/`FeatureInstanceId`/`OccurrenceId` | 同 `stableId`（branded） | 不透明；跨 RPC 仍为 string |
| `OutputRef` | `(featureInstanceId, portId, outputRevision)` 组合 | 逻辑输出身份，无独立 stableId |
| `nodeId` | `qnd_` + 128-bit 随机 hex | QuerySpec 节点身份；非模型身份 |
| `receiptId` | `rcpt_` + GUID | eval/naming receipt |
| `opId`/`groupId` | 服务端分配 opaque | journal/命令组；不是 kernel GeometryOp |
| `journalSeq` | int64 单调（epoch 内） | snapshot token 会话层序号 |
| `outputRevision` | 正整数，单调 | 逻辑输出 revision |
| `persistentId`（拓扑） | 后端/拓扑适配器签发的 opaque 字符串 | face/edge/vertex；绑定 body/output revision |
| `idempotencyKey` | 客户端字符串，服务端作用域隔离 | 重试幂等；不是身份 |

#### 2.11.2 唯一性与索引

- `stableId`：单一 ledger 内唯一；写事务内用应用索引 + EC 查询重验；不依赖 ECDb 唯一索引。
- `signature`：只作 matcher；签名碰撞必须 `ambiguous`；不得建“signature 唯一索引”作为身份。
- `legacyKind+legacyKey`、`sourceKey`、`queryHash`、`idempotencyKey`：应用层唯一映射/索引；
  由命名服务/journal 在写事务内重验。
- 打开文档时从 ledger/aspects 重建内存索引（stableId、lineage 邻接、legacy/sourceKey、
  allocator high-water）；索引是可丢弃派生，不是第二事实。
- 单 ref 解析按 ID 查询 O(1)（索引）或 O(ledger records)（冷开重建）；签名只在 migration/
  matcher 路径使用；不得全文档扫描。
- ECDb 物理索引（若需要）由私有 schema ADR 与规模测试决定；公开契约不承诺具体索引名。
- **拓扑不做 per-face NamedRecord 默认记录**（§2.4.1）；以 `TopologyIdMapRecord` 按 output
  revision 存储 id-map，避免记录爆炸。

#### 2.11.3 ECInstanceId 政策

- `ECInstanceId` 只允许作为 BIS 存储定位、legacy 迁移输入、审计日志中的非持久句柄。
- `NamedRecord.stableId`、`PersistentRef`、QuerySpec、params v2、journal 的长期引用不得存
  ECInstanceId/bodyKey/元素 id。
- `ResolvedTarget.storageKey` 是 MS 内部句柄；不得回写为设计引用。

### 2.12 BIS/EC 合法性检查清单（schema review 必须逐项）

1. 所有 aspect 都有合法 owner（`ElementMultiAspect`/`ElementUniqueAspect` 由
   `ElementOwnsMultiAspects`/`ElementOwnsUniqueAspect` 持有）；不得独立存在。
2. `NamedRecord`/lineage/import 作为 ledger aspect 存在，`NamingOperationReceipt`
   作为 ledger 子元素存在；ledger 元素比被删除的 feature/sketch/body 活得更久；
   workspace 删除只写 ledger tombstone，不删 ledger。
3. `DocumentIdentity`/`NamingLedger`/`NamingOperationReceipt`/`FeatureDefinition`/
   `VariableRow`/`FeaturePort`/`Configuration` 等的 CodeSpec 唯一性符合 §2.3；
   aspect 唯一性由应用层保证。
4. 关系 source/target multiplicity、polymorphic 约束、strength 全部显式；lineage 不用
   `ElementRefersToElements`；port 依赖用 `ElementDrivesElement` 子类。
5. schema 只 additive；不改变既有属性类型/单位/含义；旧 reader 对未知高版本 fail-closed。
6. `jsonProperties` 只放非身份/非解析/非迁移扩展；解析用字段是显式 EC 属性。
7. identity/receipts/journal 模型不进入用户可见 tab 发现；用户 UI 不得删除/改名。
8. 不把派生（solved 坐标、compiled refs、topology id-map）写成设计事实或第二事实源。
9. 不手改生成产物/schema 工作区；schema 通过私有 schema ADR + 发布包编译。
10. 不新增 native 接口/native 证据到公开仓；拓扑 persistentId 只作为 opaque 字符串。

### 2.13 EC 片段（示意，最终字段名/版本由私有 schema review 定）

```xml
<!-- 示意：additive LubanCAD 1.0.4 的身份/版本核心类；省略其余类/关系/枚举。 -->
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
    <ECProperty propertyName="recordSchemaVersion" typeName="int"/>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="ledgerState" typeName="string"/>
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
    <ECProperty propertyName="name" typeName="string"/>
    <ECProperty propertyName="ownerKey" typeName="string"/>
    <ECProperty propertyName="signature" typeName="string"/>
    <ECProperty propertyName="signatureVersion" typeName="int"/>
    <ECProperty propertyName="sketchRevision" typeName="int"/>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="creationOrdinal" typeName="int"/>
    <ECProperty propertyName="origin" typeName="string"/>
    <ECProperty propertyName="sourceStableId" typeName="string"/>
    <ECProperty propertyName="sourceDocumentToken" typeName="string"/>
    <ECProperty propertyName="tombstoneReason" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="NamingAllocatorState">
    <BaseClass>bis:ElementUniqueAspect</BaseClass>
    <ECProperty propertyName="nextSerial" typeName="int"/>
    <ECProperty propertyName="highWater" typeName="int"/>
    <ECProperty propertyName="nextCreationOrdinal" typeName="int"/>
    <ECProperty propertyName="highWaterCreationOrdinal" typeName="int"/>
    <ECProperty propertyName="copySerial" typeName="int"/>
    <ECProperty propertyName="epoch" typeName="string"/>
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

  <ECRelationshipClass typeName="NamingLedgerOwnsAllocatorState" strength="embedding">
    <BaseClass>bis:ElementOwnsUniqueAspect</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(1..1)" roleLabel="is owned by" polymorphic="true">
      <Class class="NamingAllocatorState"/>
    </Target>
  </ECRelationshipClass>
</ECSchema>
```

```xml
<!-- 示意：同一 additive 版本中的非身份新类（省略既有 LubanCAD.Feature/Sketch/BodySolid 的
     additive 属性；既有类属性在 schema 版本内追加，不在此重定义）。省略索引/枚举。 -->
<ECSchema schemaName="LubanCAD" alias="lub" version="01.00.04">
  <ECSchemaReference name="BisCore" version="01.00.16" alias="bis"/>

  <ECEntityClass typeName="FeatureDefinition">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="interfaceId" typeName="string"/>
    <ECProperty propertyName="version" typeName="int"/>
    <ECProperty propertyName="paramsSchemaId" typeName="string"/>
    <ECProperty propertyName="paramsSchemaVersion" typeName="int"/>
    <ECProperty propertyName="evaluatorId" typeName="string"/>
    <ECProperty propertyName="evaluatorVersion" typeName="string"/>
    <ECProperty propertyName="inputSpecsJson" typeName="string"/>
    <ECProperty propertyName="outputSpecsJson" typeName="string"/>
    <ECProperty propertyName="migrationsJson" typeName="string"/>
    <ECProperty propertyName="conformanceStatus" typeName="string"/>
    <ECProperty propertyName="trustLevel" typeName="string"/>
    <ECProperty propertyName="definitionDigest" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="FeaturePort">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="portId" typeName="string"/>
    <ECProperty propertyName="kind" typeName="string"/>
    <ECProperty propertyName="bodySetMin" typeName="int"/>
    <ECProperty propertyName="bodySetMax" typeName="int"/>
    <ECProperty propertyName="currentOutputRevision" typeName="int"/>
    <ECProperty propertyName="outputValidity" typeName="string"/>
    <ECProperty propertyName="bodySetId" typeName="string"/>
    <ECProperty propertyName="lastReceiptId" typeName="string"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECRelationshipClass typeName="FeatureOwnsPorts" strength="embedding">
    <BaseClass>bis:ElementOwnsChildElements</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="Feature"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="FeaturePort"/>
    </Target>
  </ECRelationshipClass>

  <ECRelationshipClass typeName="PortDrivesPort" strength="referencing">
    <BaseClass>bis:ElementDrivesElement</BaseClass>
    <Source multiplicity="(0..*)" roleLabel="drives" polymorphic="true">
      <Class class="FeaturePort"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is driven by" polymorphic="true">
      <Class class="FeaturePort"/>
    </Target>
  </ECRelationshipClass>

  <ECEntityClass typeName="ParamsEnvelope">
    <BaseClass>bis:ElementUniqueAspect</BaseClass>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="paramsJson" typeName="string"/>
    <ECProperty propertyName="paramsDigest" typeName="string"/>
    <ECProperty propertyName="unknownKeyPolicy" typeName="string"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedBy" typeName="string"/>
    <ECProperty propertyName="lastOperationId" typeName="string"/>
  </ECEntityClass>

  <ECEntityClass typeName="VariableTable">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <!-- 表容器布局版本；不是文档/对象 paramsVersion；建议 schema review 改名 tableSchemaVersion -->
    <ECProperty propertyName="schemaVersion" typeName="int"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="VariableRow">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="rowId" typeName="string"/>
    <ECProperty propertyName="name" typeName="string"/>
    <ECProperty propertyName="variableKind" typeName="string"/>
    <ECProperty propertyName="type" typeName="string"/>
    <ECProperty propertyName="historyPosition" typeName="int"/>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="expressionJson" typeName="string"/>
    <ECProperty propertyName="queryJson" typeName="string"/>
    <ECProperty propertyName="provenanceJson" typeName="string"/>
    <ECProperty propertyName="tombstoneState" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECRelationshipClass typeName="VariableTableOwnsRows" strength="embedding">
    <BaseClass>bis:ElementOwnsChildElements</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="VariableTable"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="VariableRow"/>
    </Target>
  </ECRelationshipClass>

  <ECEntityClass typeName="SketchDesign">
    <BaseClass>bis:ElementUniqueAspect</BaseClass>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="sketchRevision" typeName="int"/>
    <ECProperty propertyName="designHash" typeName="string"/>
    <ECProperty propertyName="definitionJson" typeName="string"/>
    <ECProperty propertyName="unitSystemJson" typeName="string"/>
    <ECProperty propertyName="planeJson" typeName="string"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedBy" typeName="string"/>
  </ECEntityClass>

  <ECEntityClass typeName="EvalReceipt">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="receiptId" typeName="string"/>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <ECProperty propertyName="opId" typeName="string"/>
    <ECProperty propertyName="groupId" typeName="string"/>
    <ECProperty propertyName="journalSeq" typeName="int"/>
    <ECProperty propertyName="sourceTokenJson" typeName="string"/>
    <ECProperty propertyName="commandJson" typeName="string"/>
    <ECProperty propertyName="configDigest" typeName="string"/>
    <ECProperty propertyName="queryResolutionDigest" typeName="string"/>
    <ECProperty propertyName="evalEnvelopeJson" typeName="string"/>
    <ECProperty propertyName="manifestDigest" typeName="string"/>
    <ECProperty propertyName="status" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="OutputRevision">
    <BaseClass>bis:ElementMultiAspect</BaseClass>
    <ECProperty propertyName="outputRefJson" typeName="string"/>
    <ECProperty propertyName="featureInstanceId" typeName="string"/>
    <ECProperty propertyName="portId" typeName="string"/>
    <ECProperty propertyName="outputRevision" typeName="int"/>
    <ECProperty propertyName="bodySetId" typeName="string"/>
    <ECProperty propertyName="outputKind" typeName="string"/>
    <ECProperty propertyName="artifactLocator" typeName="string"/>
    <ECProperty propertyName="contentHash" typeName="string"/>
    <ECProperty propertyName="topologyIdMapLocator" typeName="string"/>
    <ECProperty propertyName="topologyIdMapDigest" typeName="string"/>
    <ECProperty propertyName="validity" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="ArtifactRecord">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="locator" typeName="string"/>
    <ECProperty propertyName="contentHash" typeName="string"/>
    <ECProperty propertyName="kind" typeName="string"/>
    <ECProperty propertyName="byteSize" typeName="int"/>
    <ECProperty propertyName="pinnedByVersionIdsJson" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="ConfigDefinition">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <ECProperty propertyName="configSchemaVersion" typeName="string"/>
    <ECProperty propertyName="configDefinitionVersion" typeName="string"/>
    <ECProperty propertyName="definitionDigest" typeName="string"/>
    <ECProperty propertyName="propertiesJson" typeName="string"/>
    <ECProperty propertyName="rulesJson" typeName="string"/>
    <ECProperty propertyName="visibilityJson" typeName="string"/>
    <ECProperty propertyName="inputPropagationsJson" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="Configuration">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="configId" typeName="string"/>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <ECProperty propertyName="configRevision" typeName="string"/>
    <ECProperty propertyName="selectedValuesJson" typeName="string"/>
    <ECProperty propertyName="valuesDigest" typeName="string"/>
    <ECProperty propertyName="pinnedVersionRefJson" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="CommandJournalEntry">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="opId" typeName="string"/>
    <ECProperty propertyName="groupId" typeName="string"/>
    <ECProperty propertyName="journalSeq" typeName="int"/>
    <ECProperty propertyName="sessionId" typeName="string"/>
    <ECProperty propertyName="branchId" typeName="string"/>
    <ECProperty propertyName="actorId" typeName="string"/>
    <ECProperty propertyName="actorKind" typeName="string"/>
    <ECProperty propertyName="baseTokenJson" typeName="string"/>
    <ECProperty propertyName="resultTokenJson" typeName="string"/>
    <ECProperty propertyName="idempotencyKey" typeName="string"/>
    <ECProperty propertyName="payloadHash" typeName="string"/>
    <ECProperty propertyName="status" typeName="string"/>
    <ECProperty propertyName="physicalTxnRefsJson" typeName="string"/>
    <ECProperty propertyName="childReceiptIdsJson" typeName="string"/>
    <ECProperty propertyName="affectedFeatureIdsJson" typeName="string"/>
    <ECProperty propertyName="affectedOutputRefsJson" typeName="string"/>
    <ECProperty propertyName="userVisible" typeName="boolean"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="IdempotencyRecord">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="scopeKey" typeName="string"/>
    <ECProperty propertyName="idempotencyKey" typeName="string"/>
    <ECProperty propertyName="payloadHash" typeName="string"/>
    <ECProperty propertyName="opId" typeName="string"/>
    <ECProperty propertyName="receiptId" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>
</ECSchema>
```

> 说明：EC 属性的“必填”由运行时 schema/后端校验保证（EC 3.x 的 occurrence 约束以 schema
> review 为准）；上例不声明索引、不声明枚举；最终版本/命名由私有 schema ADR 定。若采用独立
> `LubanCADIdentity` schema，身份类移入该 schema 并引用 `LubanCAD`/`BisCore`；非身份类留在
> `LubanCAD`。既有 `Feature`/`Sketch`/`BodySolid` 的 additive 属性在 schema 版本内追加，
> 不在此重定义（完整类定义由私有 schema 编译验证）。

---

## 3. 持久化 JSON 形态（BIS 内 JSON 的 code-ready 契约）

### 3.1 ParamsEnvelope v2

```ts
/** 存在 LubanCAD.ParamsEnvelope.paramsJson；canonical JSON 字符串。 */
interface ParamsEnvelopeJson {
  paramsVersion: 2;
  /** 字段名 -> ParamValue（boolean/enum/string 可为裸值；数值/引用/查询/公差用 ParamValue）。
   *  未知键必须原样保留（unknownKeyPolicy=passthrough）。 */
  params: Record<string, unknown>;
  /** params 的 canonical digest；写时由 MS 重算。 */
  paramsDigest: string;
}
```

- 读改写必须保留未修改子树的未知键与原始值；只重写显式修改的路径；被修改路径与未知键冲突
  时拒绝并结构化报错。
- QuerySpec/SelectionSpec 子树是 semantic-strict：unknown key/高版本 fail-closed；
  passthrough 不放宽。
- `Feature.paramsVersion=2` 与 envelope 同事务写；v1 现有 params 字段只读。
- 不持久 AST；`PersistedExpression` 只存 text/parserVersion/sourceHash/expectedDimension/
  defaultUnit；`EvalResult` 快照可以存（派生），失败 `ok:false` 合法且不得回退 0。
- Tolerance 是唯一 11 类型 DTO；不进入 solver/kernel 容差字段；`modelingToleranceDigest`
  与 `solverLengthTolerance`/`solverAngleTolerance`/`kernelTolerance` 分开。

### 3.2 SketchDesign v2

```ts
/** 存在 LubanCAD.SketchDesign.definitionJson；canonical JSON 字符串。 */
interface SketchDesignJson {
  paramsVersion: 2;
  sketchId: string;
  sketchRevision: number;
  designHash: string;
  plane: {
    ref: PersistentRef;                 // plane/cPlane 输出的持久引用
    resolvedFrame: SketchPlaneFrame;    // capture/read 快照；mm/rad
  };
  unitSystem: { length: "mm"; angle: "rad" };
  entities: SketchEntityV2[];           // 13 类；名义参数/exprParams；无 solved 坐标
  vertices: SketchVertexV2[];           // 持久 SketchVertexId + role + 设计位置
  constraints: SketchConstraintV2[];    // 手工 16 + 尺寸子族 + continuity + constructor 分层
  externalRefs: SketchExternalReferenceV2[];
  origin: { featureInstanceId: string; createdByOpId?: string };
}
```

- 拒绝字段：`solved`/`solve`/`__solved`/`solvedPosition`/`solvedParams`/`regionIndex`/
  面积排序/局部 int；v2 writer 见到即零写。
- `designHash = sha256(canonicalJson(design))`（不含 solved/seed/cache）；`sketchRevision`
  与 design 一致；下游按 revision 消费 `SketchOutputRecord`。
- 13 类实体/顶点/约束/外部引用/Region 身份的字段级契约以 ADR-MAP-05 与
  `sketch-ir.ts`/`SketchDefinition` 为准；本文不复制第二份字段定义。

### 3.3 QuerySpec / SelectionInput 持久化

```ts
/** 现有 shared SelectionInput 形态（ADR-MAP-06）；持久设计意图。 */
interface PersistedSelectionInput {
  scope: RefScope;
  spec: SelectionSpec;              // filters/min/max/mode/ordered/propagation
  query: QuerySpec;                 // queryVersion:2；每个节点 nodeId
  compiled?: CompiledQuery;         // 可选派生缓存；提交前重解析，不得作为替代事实
}
```

- `CompiledQuery` 如持久化，必须携带 `queryHash/sourceToken/config/resolverVersion/
  resolutionDigest`；读取时任一不符丢弃重算；不得 stale fallback。
- `queryHash` 是查询意图完整性/缓存键；不是输出身份。
- 有序选择（Loft/Boundary/pattern seed/guide/path）保留用户顺序；无序结果只为 digest 做
  canonical sort，不改用户顺序。
- `nodeId` 不进入 `PersistentRef`，不作为输出身份。

### 3.4 GS/MS handoff 的持久化映射

| GS 契约（shared `gs-protocol.ts`/ADR-MAP-02） | BIS 持久化 | 规则 |
|---|---|---|
| `EvalRequest{sourceToken,command,config,queryResolutionDigest,evalEnvelope,opPlan,resolvedAnchorBindings,...}` | `EvalReceipt`（回显摘要 + `manifestDigest`） | 不回写全量 opPlan/refs 作为设计事实；只存摘要/回执 |
| `ArtifactManifest{outputArtifacts,dirtyPorts,topologyIdMaps,entityProvenance,opResults}` | `OutputRevision`、`ArtifactRecord`、`TopologyIdMapRecord`、journal/receipt | 先校验 token/command/config/digest/lease/declared ports 再写 |
| `OutputRef{featureInstanceId,portId,outputRevision,outputKind,bodySetId?}` | `OutputRevision.outputRefJson` + `FeaturePort.currentOutputRevision` | logical identity；content hash 只完整性 |
| `topologyIdMaps[]{outputRef,artifactLocator,idMapVersion,entries}` | `TopologyIdMapRecord` | 每 output revision 一份；persistentId 候选由 MS 绑定 |
| `entityProvenance[]{localKey,kind,change,creatorGeometryOpId,splitSide,instanceName,...}` | journal/receipt + `BodySolid`/`Part`/`FeaturePort` 状态 + ledger 分配记录 | GS 不返回 stable ID；MS 写回分配 |
| `opResults/receipts/diagnostics` | `EvalReceipt`（status/digest）+ journal diagnostics | partial 默认非持久；仅 savepoint commit 可保留 |

- locator 用 `sha256:<64hex>` 或内部 opaque `cas://...`（建议统一为 `sha256:` 内容寻址 +
  后端存储命名空间）；本文不写具体存储路径/后端。
- `manifestDigest = sha256(canonicalJson(manifest))`；`queryResolutionDigest` 必须覆盖
  bindings（含 nodeId）；写回一致性检查失败零写。

### 3.5 Config overlay 持久化

- `ConfigDefinition.propertiesJson/rulesJson/visibilityJson/inputPropagationsJson` 是规则事实；
  `Configuration.selectedValuesJson` 是选值事实；`valuesDigest`/`definitionDigest` 用于 cache/
  audit。
- config overlay/effective tree/visibility/BOM 是投影；不持久化为 Feature/Xxx 元素；
  不得复制 per-config history。
- `ConfigContext` 在引用/persistent selection 中显式；默认模式必须显式 `default`。

### 3.6 Canonical JSON / digest 规则

```text
canonicalJson:
  - object keys sorted (UTF-16/lexicographic，实现固定)
  - undefined omitted；数组保序
  - numbers finite；无 locale/平台格式化
  - 不序列化 Map/Set/class/Date
sha256Hex  = lowercase hex(SHA-256(UTF8(canonicalJson(value))))
sourceHash = sha256Hex(UTF8(text))                  // 表达式文本
paramsDigest/designHash/manifestDigest/queryHash/queryResolutionDigest = sha256Hex(...)
modelingToleranceDigest = sha256Hex(canonicalJson(Tolerance))
artifact/ contentHash = sha256Hex(bytes)；只完整性/去重
```

- digest 不得以 AST/对象引用/ECInstanceId/时间/随机数为唯一输入；跨 JS 引擎稳定。
- `EvalResult.revision` 必须与 eval key 一致；不一致 `stale`，显式重算。
- `queryResolutionDigest` 覆盖 queryHashes 排序 + bindings 按 (queryHash,nodeId) 排序/规范化。

### 3.7 禁止持久化的内容（BIS 硬规则）

1. solved 坐标/`SketchOutput`/solver warm start 写入设计 params（只允许派生 cache/seed artifact）。
2. 表达式 AST 作为事实（AST 可派生/缓存；text+parserVersion 才是事实）。
3. compiled refs 作为设计事实（只可派生缓存；必须有 queryHash/token/config/digest）。
4. `ECInstanceId`/`bodyKey`/`nodeId:entityId`/局部 int/area index/regionIndex/centroid/
   nearest/屏幕坐标/树行号作为持久引用。
5. kernel handle/SLVS handle/workplane/native 证据/私有路径/密钥/客户数据。
6. per-config 复制历史树；per-face NamedRecord 爆炸（默认）。
7. 无版本/无 digest/无 scope 的持久引用；未 pin 的 `literal` refs。

### 3.8 版本与未知键

| 版本 | 值域 | 行为 |
|---|---|---|
| `schemaVersion` | `"1.0.2"`/`"1.0.3"`/`"1.0.4"`（占位；最终由 schema ADR 定） | 高于 reader → `SCHEMA_VERSION_UNSUPPORTED` |
| `VariableTable.schemaVersion` | 1（表容器布局；建议改名 `tableSchemaVersion`） | 仅表容器布局/容器 schema；**不是**文档级 `documentParamsVersion`，也不是行级 `paramsVersion`/`definitionVersion` |
| `contractVersion` | 1/2 | 文档级；高于支持 → `unsupported-version` |
| `minWriterContractVersion` | 1/2，只增不减 | 旧 writer 拒写 |
| `minReaderContractVersion` | 1/2（可选） | 低于 contractVersion 时只读/拒绝 |
| `paramsVersion` | 1/2（行级） | v1 legacy reader；v2 envelope；>2 fail-closed |
| `definitionVersion` | 1/2（行级/接口） | 进 cache key；未知高 fail-closed |
| `namingRecordSchemaVersion` | 1（本文） | ledger 记录 schema；>1 fail-closed |
| `parserVersion` | 1/2 | v1 纯算术；v2 单位/函数/幂；>2 fail-closed |
| `queryVersion` | 2（新写） | 1 只读迁移；未知高 fail-closed |

- 参数信封未知键 `passthrough`；QuerySpec/SelectionSpec `reject`；`strict:false` 不得作为
  忽略新字段的依据（X-11 必须关闭或书面续期）。
- 未知高版本不得降级/猜测/自动迁移。

---

## 4. 存储、生命周期与迁移

### 4.1 记录生命周期

- **身份记录**：§2.4.3 状态机；`active` 可 modify；`tombstoned` 无 successor →
  `stale(deleted)`；split/merge lineage；undo-retire；`legacyUnresolved` 只读。
- **feature 行**：`active/pending/faulted/suppressed/rollbackClipped`；显示优先级
  `rollbackClipped > suppressed > faulted > pending > active`；`pending` 绝不等于 valid；
  fault 记录 `lastHealthyOutputRevision` 但阻断下游（ADR-MAP-08 §2.3）。
- **sketch**：design revision + solve status + output validity；under/over/failed 显式。
- **body**：create/modify/consume/delete/split/merge/pattern；ledger 记录状态 + lineage。
- **phase B 不 GC tombstone**；不在读路径删除/压缩 ledger；未来 GC 需 Owner 批准。

### 4.2 分配、幂等与 undo-retire

```text
allocate(request):
  1. 认证/ACL/写租约/schema 版本门
  2. 校验 localKey 唯一、kind/scope/owner 合法
  3. 在写事务内分配新 stableId（随机 + high-water；绝不复用）
  4. 同一 change set 写 NamedRecord + allocator + receipt
  5. 任一失败 → 整组回滚（零分配/零 tombstone/零 lineage）
```

- 分配只在 MS；GS/UI 不分配；客户端只提交 `localKey` + kind。
- preview ID 使用 `preview:` 前缀 + `previewOnly:true`；不持久、不发给下游作为引用；
  commit 重新分配并重验 plan。
- 幂等：同 `opId+localKey` 返回同 stableId；跨请求完整幂等依赖 AG4/WP-10；Phase B 只保证
  同一 operation group 内原子。
- undo：恢复操作前记录/ID；high-water 不回退；被撤回的新 ID 标 `retiredUndo`，绝不重用。
- 并发：写租约/ACL + 事务内重验 base token/planDigest；不一致零写。

### 4.3 Exact restore vs copy（关键语义）

| 形式 | allocator/high-water | ID | Tombstone | 用途 |
|---|---|---|---|---|
| **exact restore** | 回退到快照（含 high-water） | 恢复原 ID | 恢复原状态 | 仅失败事务补偿（同事务回滚）；不是用户可见操作 |
| **undo restore** | high-water 不回退；撤销产生的新 ID 标 `retiredUndo` | 恢复原 ID | 恢复操作前状态 | 用户 undo/redo；不把撤回的 ID 复用 |
| **in-place restore** | 保留 | 保留目标点已有 ID | 保留目标点 tombstone | 版本 restore；pin 的引用不变 |
| **restore-as-copy** | 新文档新 allocator | 全部重生成 + 显式映射 | 按 copy 规则 | 恢复为新文档 |
| **copy/fork** | 新文档/workspace 新 allocator | 全部重生成；`IdRemap` + lineage | 目标文档独立 | 复制/派生 |
| **import** | 新文档/workspace allocator | 新 Body/Part/Output ID；`ImportMapping` | re-import 显式 remap | 导入/re-import |

- `restore` 前只读探测 schema/version/config；不一致拒绝，不自动迁移/降级。
- 跨 schema/version restore：拒绝或生成 current head；不产生 legacy head。
- `copy/fork/import` 不得跨文档隐式解析旧 source；必须显式映射或新 ID。

### 4.4 Dual-read

```text
readDocument(doc):
  identity = load DocumentIdentity + DocumentVersionEnvelope
  gate = checkCanRead(identity, readerCaps)        // 纯函数；未知高版本 fail-closed
  if gate.fail -> return structured error (read-only/refuse)
  for each feature:
     paramsVersion = feature.paramsVersion ?? 1
     if paramsVersion == 1 -> read legacy params (v1 reader)
     if paramsVersion == 2 -> read ParamsEnvelope (v2 reader)
     if > 2 -> PARAMS_VERSION_UNSUPPORTED
  for each sketch: v1 params vs SketchDesign
  for each variable: v1 table vs VariableRow
  refs: v2 PersistentRef -> ID-first; legacy -> classifyLegacyRef (no auto migration)
  derived: SketchOutput/compiled refs only if revision/digest match; else recompute
```

- 读路径永远不自动迁移、不分配 ID、不 rebuild、不写 ledger。
- 旧文档保持 legacy；只读打开可正常工作；写时由写者门判定。
- 未知高 schema/paramsVersion → `unsupported`；不得降级/猜测。

### 4.5 Lazy migration

- **触发**：首次对某 scope/对象执行 v2 写；在同一事务内显式迁移被触碰对象；迁移前
  preflight/validate；失败零写。
- **范围**：只迁移被触碰对象及其依赖闭包；不批量改写整个旧文档；未触碰对象保持 legacy。
- **报告**：迁移写 `LegacyNameMapping` + `NamingOperationReceipt` + migration report；
  记录 legacyKey/target/原因/preMigrationHash/revision/extractorVersion。
- **幂等**：同一 `migrationId` 重复执行不得重复分配/写边；已有映射直接复用。
- **显式 bulk migration**：维护命令（dryRun/apply + backupEvidenceKey + report），不进用户
  undo 栈；需 Owner 批准、备份/checkpoint、回滚方案。
- 读路径不迁移；旧文档可一直只读。

### 4.6 Schema/版本门与 mixed-version writer gate

**门顺序（写路径）**

```text
authorize(action, scope)                    // ACL/PEP/lease
idempotency lookup                          // 同键同载荷 → 原 receipt
version gate: planWrite(document, workspace, targets, writerCaps)
base token / planDigest / lease fencing check
begin BriefcaseTxns / operation group
  write ledger/params/feature/body/journal
  recheck token/digest/lease
  commit
```

- **文档级**：`DocumentVersionEnvelope{contractVersion,minWriterContractVersion,
  minReaderContractVersion,namingRecordSchemaVersion}`；contract 三字段是文档写者/
  reader 门，`namingRecordSchemaVersion` 仅命名记录 schema 代际（不是
  params/sketch/definition 代际）；`paramsVersion`/`definitionVersion`
  按对象行（Feature/Sketch/VariableRow/ParamsEnvelope/SketchDesign）与 ledger 记录，
  不复制第二套文档级真源。
- **行级**：`Feature.paramsVersion/definitionVersion`、`Sketch.paramsVersion`、`VariableRow.
  paramsVersion`、`ParamsEnvelope.paramsVersion`、`SketchDesign.paramsVersion`。
- **写者门**：`planWrite` 返回 `nextDocument/nextWorkspace`，必须与设计写同事务提交；
  `minWriterContractVersion` 只增不减；v2 写要求 `unknownKeyPolicy:"passthrough"`。
- **支持矩阵**（CH-CC1-04）：

| 写者 \ 文档 | v1 文档 | v2 文档 |
|---|---|---|
| 旧 backend（无门） | 读/写 v1（现状） | **不支持**；不得部署/回滚；发布验证失败 |
| 旧 backend（backport 门） | 读/写 v1；不自动升级 | 只读/拒绝；`writer-too-old`（旧命名 `CONTRACT_WRITER_TOO_OLD`） |
| 新 backend + 旧 client | 读/写 v1；旧 client 不能创建 v2 | 旧 client 写拒绝；读只读/拒绝；不得 strip |
| 新 backend + 新 client | 读；首次 v2 写显式升级并设 `minWriterContractVersion` | 读/写 v2；未知键 passthrough |
| 新 client + 旧 backend | 读/写 v1；握手禁止 v2 写 | 握手不通过；不打开写会话，只读/拒绝 |

- 旧 writer 不得通过 zod strip 成功保存但丢字段；服务端下限排除没有写者门的旧 build。
- `shared strict:false` 不作为兼容依据；X-11 必须关闭或书面续期。

### 4.7 旧引用迁移判定（N-1 收紧）

```text
classifyLegacyRef(ref, doc):
  evidence = verifiable provenance
    // 允许：OpLog/history snapshot、stableId、regionId+signature、命名记录 + 同 revision id-map
  if evidence == none -> legacy-unresolved
  if preMigrationHash/revision mismatch -> legacy-unresolved
  if destructiveEditSince(evidence.revision) -> legacy-unresolved
  candidates = resolveUniqueUnderEvidence(ref)
  if exactly 1 -> mapped
  if >1 -> ambiguous
  -> missing
```

- 默认 `legacy-unresolved` + 重选；不得“当前唯一 ID 即映射”、不得面积/下标/最近点/质心兜底。
- 两个必要条件（AND）：可验证 provenance + 迁移前 hash/revision 证明无破坏性编辑。
- 草图局部 int：`sketchId + localId`，但仅在无破坏性编辑证据下；删除最高 ID 后复用必须
  unresolved。
- 区域面积下标：即使 `sketchRevision` 未变，也必须有 `regionId` 或可校验 signature；
  仅 area index 不构成 evidence；跨 revision 一律 unresolved。
- 裸 `{nodeId,entityId}`/bodyKey：经命名记录 + 同 output revision id-map 唯一映射；
  否则 stale/unresolved。
- 旧 feature `stableId`：只有唯一映射到 `FeatureInstanceId` 记录时才算 evidence；缺失时
  不回退 `FeatureTreeEntry.id`。
- 旧变量表：只有可唯一推定 `historyPosition` 才迁移；否则只读 + 人工定位。
- `LegacyNameMapping` 必须含 CH-N1-02 字段（legacyKind/legacyKey/sketchId/sketchRevision/
  paramsVersion/preMigrationHash/extractorVersion/resolution/evidenceHash/migrationId）。
- 迁移不进入用户 undo；破坏性 remap/拒绝写审计；迁移失败零写。

### 4.8 回滚与 feature flags

| Flag | 默认 | 关闭时行为 |
|---|---|---|
| `namingV2` | off | 新分配停止；旧读路径 + K1 fail-closed；ledger 只读 |
| `paramsV2` | off | v1 reader/writer 可用；v2 文档只读 |
| `sketchV2` | off | 旧 5 实体/19 约束路径只读；新写停止 |
| `queryV2` | off | 旧引用只读；新 QuerySpec 写停止 |
| `configV2` | off | 旧树投影可用；新 config 定义/值集只读 |
| `journalEnforce` | off | shadow 记录；旧 undo 路径不变 |

- 开关必须服务端 + 文档版本双重校验；不得只靠前端 flag。
- 回滚：关闭 v2 写；保留旧 reader；v2 记录只读；不删除 schema/records；不做 schema
  downgrade；迁移前备份/checkpoint；失败可恢复。
- sketch/region 可退回 K1 fail-closed；body/part/mate/occurrence 无 K1 可退，只能只读冻结或
  经测试的 down-migration/remap（带备份/回滚/停止判据）。
- 部署回滚不得让旧 build 服务 v2 文档；发布/回滚检查必须验证写者门。

### 4.9 旧 fixture 矩阵（设计；产品证据待补）

| Fixture | 覆盖 | dual-read 期望 | 迁移/负例期望 |
|---|---|---|---|
| `legacy-1.0.2`（feature 无 stableId，仅 FederationGuid） | 旧 feature 身份 | 读旧 params；stableId 回退 FederationGuid（只读） | 无唯一映射 → legacy-unresolved/重选 |
| `legacy-1.0.3`（显式 Feature.stableId） | feature 身份 | 读 stableId；映射到 FeatureInstanceId（唯一时） | 歧义/缺失 → unresolved |
| v1 裸 number/表达式（length/angle） | 参数 | 按字段默认单位只读解释；v1 parser 原样求值 | 量纲/单位不明 → unresolved |
| v1 整表变量（含 any/循环/重复） | 变量 | 旧表只读；Any 只读透传 | 无唯一 historyPosition → unresolved |
| 草图局部 int（删除最高 ID 后复用） | 草图实体/约束 | 旧 int 只读映射（有证据时） | 默认 unresolved；不得按当前唯一映射 |
| 区域面积下标（loop 重排） | Region | 旧 area index 只读 | 无 regionId/signature 证据 → unresolved |
| `BodyRef.bodyKey`（copy/fork 后变化） | body | 旧 bodyKey 只读映射（有命名记录时） | 新文档不隐式解析 → stale/missing |
| `LubanTopologyId{nodeId,entityId}` | 面/边引用 | 旧 id 只读；同 output revision id-map 唯一映射 | 多候选 → ambiguous；无 id-map → unsupported |
| 旧 `FilletEdgeRef`/面引用 | feature 引用 | dual-read；v2 用 TopologyRef | 不得同名改形；旧字段只读 |
| 旧投影/Use externalRefs（数字 id） | 草图外部引用 | 旧状态只读；唯一映射才更新 | 歧义保留旧状态 fail-closed |
| 旧 solved 坐标/`SketchSolveStateDto.status="ok",dof>0` | 草图派生 | 只读 snapshot；under 显式 | 不得把 ok 当 solved；不得写回 v2 |
| copy/fork/restore-as-copy | 身份映射 | 新 token/新 ID/显式映射 | source 引用不得跨文档隐式解析 |
| mixed-version 六组合（CH-CC1-04） | 写者门 | 允许时 v2 字段完整往返 | 拒绝时零写、旧 writer 不 strip |
| 损坏/缺失 ledger/aspect；重复 ID；lineage 环；未知高 schema | 鲁棒性 | fail-closed + 审计 | 零写；不得选候选/降级 |
| import/re-import（sourceKey/checksum 变化） | ImportMapping | 唯一映射保留/remap | 无映射/多映射 → ambiguous/stale |

- 公开仓只放可公开 fixture；私有证据以受控指针回填类别级结果，不写私有路径/源码/native 证据。
- 所有 fixture 必须记录 SHA-256/生成规则/预期结果；不得改断言/expectedOutcome 放水。

### 4.10 失败原子性与恢复

| 失败 | 持久写 | 输出/消费 | 恢复 |
|---|---|---|---|
| schema/params/IR 非法 | 0 | 无 | 结构化错误；last-healthy 仅显示 |
| solver failed/over | 0（不写设计） | 无 SketchOutput | 诊断可存；重解 |
| worker crash | 0 | op fault；last-healthy 不可消费 | worker 重启/退避；MS 存活 |
| drag frame 失败/超时 | 0 | 保留上一帧 | cancel；无 undo 条目 |
| drag commit stale base/lease | 0 | 拒绝 | 重新拖动/刷新 |
| query stale/ambiguous/unsupported | 0 | 阻断下游 | 重选/重解析 |
| GS stale-base 响应 | 0 | 拒绝整个 manifest | 重新求值；不覆盖新会话 |
| GS/kernel crash | 0 | op fault；无 valid 输出 | 只杀 worker；last-healthy |
| artifact budget 超限 | 0（物化拒绝） | 报告 measured bytes | 减小变化/清理；不得伪装成功 |
| migration 无法唯一映射 | 0（不改旧文档） | legacy-unresolved + 重选 | 旧只读；报告可回放 |
| 事务补偿失败 | 0 或 fatal | 阻断后续写/下游 | 记 fault；进入恢复流程；不得半组成功 |

- 一个逻辑组可含多物理事务；失败按 N-1…1 逆序补偿；补偿全部成功才可返回“失败且无变更”。
- `OpResult.partial` 默认仅诊断；只有显式 savepoint commit 且标记 partial 才可持久，并阻断下游。
- preview/cancel/no-op/准入失败不进入用户 undo 栈。

### 4.11 读纯度与懒初始化

- 读 API 不分配 ID、不迁移、不 rebuild、不写 ledger/journal；读取 compiled refs 必须校验
  queryHash/token/config/digest，不符即丢弃重算。
- 懒初始化（如首次打开创建 identity/ledger）若不可避免，必须与用户写事务分离并审计；
  或改为在文档创建/首次写时显式初始化。
- 只读/版本打开/历史快照读取必须零写；写租约/ACL/版本门在入口 fail-closed。
- 日志/审计不得含私有路径/密钥/native 证据/客户数据。

---

## 5. 后端模块边界（私有实现设计；本文只给类别级接口）

### 5.1 进程/角色拓扑

| 角色 | 归属 | 职责 | 禁止 |
|---|---|---|---|
| MS（唯一可写） | 私有 backend | briefcase、写租约/ACL、BIS writeback、文档锚点解析、journal/undo、配额 | 全表求解塞进事件循环；长时间持锁 kernel；GS 回调 |
| GeometryService 进程池 | 未来（AG3） | 纯函数几何求值：GeometryContext、OpPlan、op-local QueryEngine、artifact/provenance | 持 briefcase/回调 MS/分配持久 ID |
| 专用 Slvs worker | 私有 backend | 草图求解/拖动帧/诊断；有界队列、watchdog、crash receipt | 并入通用 GS worker；SLVS handle 越界 |
| 未来 document actor | 未来（ADR-G0-09） | 会话所有权/序列化 | 由 GS 池替代 |
| viewer/web | 公开 | 只读/投影/捕获；localKey/seed | 生成 ID、持久化选择、作为事实源 |

- 迁移顺序：先 in-MS 同接口模块（纯重构），再 GS 进程池（仅 transport 变化）；语义不变。
- kernel/solver 崩溃只杀 worker；MS 存活；op 标 fault；last-healthy 仅显示。

### 5.2 模块表

| 模块 | 进程 | 输入 | 输出 | 写权限 | 禁止 |
|---|---|---|---|---|---|
| `DocumentSession/Authorization` | MS | session/token/ACL/lease | authorized context | 无（除 journal 审计） | 无 ACL 旁路；客户端 actor 作为授权依据 |
| `NamingService` | MS | `Allocate/Resolve/Retire/Split/Merge/Remap/Preflight/Migrate` | IDs/records/lineage/report | ledger/aspects/allocation | GS/UI 分配；读路径写；按位置解析 |
| `QueryAnchorResolver` | MS | QuerySpec + token/config/historyPosition | bindings/digest/diagnostics | 无（read/preflight） | op-local 求值；head fallback；写 ledger |
| `OrderedHistoryService` | MS | feature rows/definitions/dirty changes | order/closure/plan | feature/sketch/variable rows | 任意拓扑排序替代 list order；第二 cache |
| `FeatureEvaluationCoordinator` | MS | plan/params/anchors | EvalRequest | 无（编排） | 第二建模 API；跳过 preflight |
| `GSHandoff/Writeback` | MS | EvalRequest/ArtifactManifest | receipt/outputRevision/body/part | BIS writeback + IDs | 未 recheck 写；GS 分配 ID；undeclared port |
| `ParamsAuthority` | MS + shared pure | fields/expressions/variables/tolerance | validated plan/values/key | params envelope | 失败回 0；tolerance 互喂；AST 当事实 |
| `SketchSolverGateway` | MS ↔ Slvs worker | IR/solve/drag | envelope/output eligibility | sketch design（commit） | solved 坐标写回；帧内持久写；直接信任客户端 |
| `ConfigOverlayService` | MS + shared pure | definition/configuration/rules | effective tree/visibility/digest | config 定义/值集 | per-config history 复制；静默默认 |
| `JournalUndoService` | MS | CommandEnvelope/receipt | journal/undo cursor | journal/receipt | 第二 undo 栈；跨 push native undo；重用 seq |
| `MigrationService` | MS（维护） | legacy refs/provenance | mapping/report | ledger mapping/receipt | 读路径自动迁移；批量改写；进用户 undo |
| `Audit/Quota` | MS/服务层 | actor/action/usage | audit/quota decision | 审计存储（非几何） | 假成功；无归因；记录 secrets |
| `BIS Store Adapters` | MS | EC classes/aspects | typed records | BIS | 第二数据库；ECInstanceId 当身份 |

### 5.3 NamingService（MS 唯一持久 ID 权威）

```ts
/** 公开共享契约见 identity.ts / naming-service.ts；私有实现实现同一语义。 */
interface NamingStore {
  open(documentToken: string, workspaceId: string): Promise<NamingLedgerHandle>;
  readRecord(stableId: string): Promise<NamedRecord | undefined>;
  listRecords(kind?: string): Promise<NamedRecord[]>;
  readLineage(predecessorId: string): Promise<NameLineageEdge[]>;
  readImportMappings(sourceKey: string): Promise<ImportMapping[]>;
  allocatorState(): Promise<NamingAllocatorStateSnapshot>;
  /** 原子 change set；在 MS 写事务内调用。 */
  apply(changes: NamingChangeSet, txn: BriefcaseTxnHandle): Promise<void>;
}

/** 与 shared 设计包 §3.6 的 NamingReader 同形；此处只列本设计用到的签名。 */
interface NamingReaderLike {
  resolve(ref: PersistentRef, ctx: ResolveContext): RefResolution;
  resolveMany(
    refs: readonly PersistentRef[],
    ctx: ResolveContext,
  ): readonly { ref: PersistentRef; result: RefResolution }[];
}

interface NamingServiceV1 extends NamingReaderLike {
  allocate(req: AllocateRequest, txn: BriefcaseTxnHandle): AllocateResult;
  retire(req: RetireRequest, txn: BriefcaseTxnHandle): void;
  split(req: SplitRequest, txn: BriefcaseTxnHandle): SplitResult;
  merge(req: MergeRequest, txn: BriefcaseTxnHandle): void;
  remapForCopy(req: RemapRequest, txn: BriefcaseTxnHandle): IdRemap;
  recordLineage(edge: LineageEdgeInput, txn: BriefcaseTxnHandle): void;
  preflight(req: PreflightRequest): PreflightReport;   // 零写
  migrateLegacy(req: LegacyMigrationRequest, txn?: BriefcaseTxnHandle): MigrationReport;
}
```

- 分配/retire/split/merge/remap 只在写事务内；preflight 零写；读路径不写。
- `resolve` 四态 ID-first；签名只 matcher；scope/revision/cardinality fail-closed。
- `idKind`/owner/lineage 校验在写事务内重验；重复 ID/环/损坏记录结构化拒绝。
- `LegacyNameMapping`/`ImportMapping`/receipt 与记录同事务；失败零写。
- workspace 删除：ledger 保留 + `workspaceDeleted` tombstone；解析返回 `stale/missing`；
  写路径 `NAME_WORKSPACE_DELETED`。

### 5.4 Query resolver（MS 文档锚点 + GS op-local 两层）

```ts
interface QueryAnchorResolver {
  /** 纯读/预检；不写 ledger、不分配 ID、不 rebuild。 */
  resolve(input: {
    scope: RefScope;
    spec: QuerySpec;
    sourceToken: SnapshotToken;
    config: ConfigContext;
    historyPosition: number;
    mode: "read" | "preflight";
  }): QueryAnchorResolution;   // bindings[] + queryResolutionDigest + diagnostics
}

interface QueryAnchorResolution {
  status: "resolved" | "stale" | "ambiguous" | "unsupported";
  bindings: ResolvedAnchorBinding[];
  queryResolutionDigest: string;
  diagnostics: QueryDiagnostic[];
}
```

- MS 只解析文档/会话锚点：literal/variable/upstreamFeature/ownerBody/已物化 OutputRef/
  RegionRef/MateConnectorRef/查询变量；pinned token+config。
- `createdBy/modifiedBy/splitBy` 及同计划内 pattern/trackThroughMerge/adjacent/tangent 由 GS
  在 GeometryContext/id-map 求值；MS 下发 bindings，GS 按 nodeId 对号，不回调。
- 混合树缺 nodeId/binding/重复/hash 不匹配 → `query/missing-anchor-binding`/
  `duplicate-anchor-binding`/`anchor-query-hash-mismatch` fail-closed。
- Query Variable rename/move/cycle/forward/duplicate → fail-closed；不展开静态集合。
- `resolveQuerySpec` 若新增公共 RPC，必须按 P0-04 立 ADR（Q-7）；优先内部 resolver 由
  FeatureOp/预览调用，避免第二 RPC 面。

### 5.5 Feature executor / ordered history

- `OrderedHistoryModel`（shared 参考语义，按 D-06 A 仅作 oracle；生产实现按其语义在
  backend 落地，不 import shared 运行引擎）是顺序/依赖/抑制/rollback/dirty closure 的
  应用层权威；`HistoryRow` 的 `rowId/instance/inputs/kind/status` 持久化到
  Feature/VariableRow/DirectEdit。
- 新行插在 rollback cursor 边界；insert/delete/reorder/suppress/update 先过依赖校验
  （forward/self/cycle 拒绝），失败零写；不得任意拓扑重排。
- `historyPosition` 唯一且有语义；reorder 改变位置但不改 `featureInstanceId`/OutputRef/
  BodyId；显示顺序/树行号是投影。
- `edit` 打开行的创建边界；`Final` 只读全链；`rollback` 裁剪 prefix 不改 params；
  `Paused regeneration` 标 pending/dirty，不提供 stale 输出给下游。
- `DirtyClosure` 只沿声明的 port/edge/feature/variable 依赖，不读隐藏 cache；config 变化
  dirty 全 active 历史。
- 直接编辑：`EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；同 journal/
  undo/audit；`DirectEdit` 行可抑制/回滚/重放；不得旁路。
- 一次 accept = 一个 operation group；preview 零写；cancel 无记录；失败不得部分面修改。

### 5.6 GS/MS handoff

```text
evaluateAndWriteback(opPlan, ctx):
  1. plan = OrderedHistory.plan(...)                  // 纯
  2. preflight/validate: params/refs/queries/cardinality/config
  3. build EvalRequest {sourceToken, command, config, queryResolutionDigest,
       evalEnvelope, opPlan, resolvedAnchorBindings, topologyIdMaps, inputArtifacts}
  4. GS evaluates in GeometryContext; returns ArtifactManifest
  5. MS verify: token/command/config/digest/lease/fencing; dirty ports declared;
     manifest schema; duplicate ids; topology id-map completeness
  6. writeback txn:
       allocate body/part/featureInstance/output IDs via NamingService
       bind topology id-map persistentIds to BodyId/OutputRef
       assign outputRevision (monotonic per logical output)
       write FeaturePort current revision, BodySolid/Part, OutputRevision/ArtifactRecord,
         EvalReceipt, JournalEntry, params
       recheck token/digest/lease; commit
  7. any failure -> zero write; op fault; last-healthy display only
```

- GS 不返回 stable ID；`entityProvenance` 的 `created` body/part/feature instance 由 MS 分配。
- `topologyIdMaps` 缺失/不完整/重复/未知 body/output → 零写。
- `outputRevision` 以 MS 为权威；GS 回显不匹配 → 拒绝旧 manifest。
- 写回只写脏端口；一个 logical group 可含多物理事务；receipt 聚合。
- 预览：TileRpc 通道/DTO 兼容；GS→MS 预览适配器必须显式实现并测试源 revision 一致、零写、
  延迟预算。

### 5.7 Params / sketch 权威

- shared `params.ts`/`expression-v2.ts`/`param-eval.ts` 是纯求值/校验；MS 是权威求值与物化；
  cache key 用完整求值键（paramsVersion/definitionVersion/config/revision/expression/
  variable/query digests/kernel/solver/tolerance/seed）。
- 字段校验顺序（CH/设计包 §4.7）：unknown key → discriminator → conditional/mutex →
  type/unit/dimension → expression → field-boundary unit → domain → materialized recheck →
  tolerance applicability → version gate；任一步失败零写。
- `Tolerance` 只作建模/标注；不进入 solver/kernel；`modelingToleranceDigest` 与三个 convergence
  tolerance 分字段。
- `Any` 只读透传，永不数值；`unsupportedType/AnyIsNotNumeric`。
- 草图：`SketchDesign` 只存设计事实；solver envelope 校验后写 solve receipt/output cache；
  under 默认不可消费；drag commit 只写最小设计 delta + seed；客户端 solved 不信任。
- 变量行：可见性按 historyPosition；同位置可见性由 WP-06B Owner 冻结（本文按“互相可见”
  设计并标注 OPEN）。

### 5.8 Config overlay

- 读取 `ConfigDefinition` + `Configuration`；`ConfigContext` 显式；`default` 必须显式。
- 规则应用顺序由 config 契约定；输出 effective tree/visibility/suppression/params/part props/
  BOM 投影；digest 进 eval key/dirty closure。
- 不复制历史树；不把投影写回 Feature 元素；切换 config 不重写实例 params。
- 未定义 config/未知高版本/缺 configId → fail-closed；不回退 default。

### 5.9 Journal / undo / changeset

- `CommandEnvelope`（opId/baseRevision/idempotencyKey/actor/session/groupId/config/payloadHash）
  由服务端认证结果派生 actor；客户端 actor 仅关联。
- 准入：auth/ACL → 幂等记录 → version gate → base token/lease/fencing → 受理 → 求值/写回。
- 一个已提交用户动作 = 一个 group + 一条 receipt + 一个 undo 项；组可含多物理事务/EDE 写。
- undo/redo 以新 journal 事件追加，移动 session 游标；不重用 seq/receipt；push 清 native undo，
  跨 push 只能显式 forward-revert/new version（X-15）。
- 写租约交接是 journaled command；旧 session fencing 后写/undo 拒绝；新 session 不继承旧栈。
- domain events/outbox 预留，默认 off；presence/comments 不在 Phase B。
- 注释锚点只用 FeatureId/EntityRef/OutputRef + scope/revision；不得行号/数组下标/nearest 重绑。

### 5.10 Security / audit / quota

| 触点 | 要求 |
|---|---|
| ACL/PEP | 每个 MS 写入口/读入口；Hub 是 PDP，MS/storage/worker 是 PEP；无共享 key 直通用户路径（X-21/X-27 仍是开放债务） |
| 写租约/fencing | 所有 BIS/ledger/params/journal 写；stale/lease 失效 fail-closed |
| 限流/配额 | 每文档/工作区/actor/会话限并发/大小/artifact 字节/查询复杂度；超限结构化拒绝 |
| 审计 | delete/split/merge/remap/import/migration/reject 写 receipt/journal；actor/opId/base/result/错误码；append-only |
| 日志 | 无私有路径/密钥/token/native 证据/客户数据；错误只带 code/结构 details |
| Agent/AI | 同 envelope/ACL/事务；破坏性操作 HITL；批量逐项 receipt；禁止假成功 |
| 身份模型保护 | identity/journal 模型不可被用户 UI 删除/改名；workspace 删除只写 tombstone |
| 存储 | CAS 对象 locator 不暴露私有路径；GC/pin/tenancy 规则另立 ADR |

### 5.11 Zero-write 规则（逐路径）

| 路径 | BIS/ledger 写 | 派生写 | 保证 |
|---|---|---|---|
| 普通读/树/选择/测量 | 0 | 0（缓存可写但可丢弃；不写设计） | 不分配 ID/不迁移/不 rebuild/不写 journal |
| 版本/历史只读打开 | 0 | 0 | 零写；写入口 403 |
| preflight/validate/plan | 0 | 0（影子求解不落库） | 失败零写；planDigest 绑定 base/输入 |
| preview/Preview/Final | 0 | 0（预览几何瞬态） | 不占 native undo/journal seq |
| commit（成功） | 设计+ledger+journal+receipt 同组 | artifact/cache 可写 | 一动作一组；失败整组回滚 |
| commit（失败/stale） | 0 | 0 | 零部分修改；前端结构化错误 |
| GS 写回 | 重查通过后才写 | artifact 先 CAS 后 BIS 引用 | 未 recheck/undeclared port 零写 |
| migration dryRun | 0 | 0 | 只报告 |
| migration apply | mapping/receipt + 设计（同一维护组） | 报告 | 零部分；不进用户 undo |
| copy/fork/import | 新文档/workspace 写 | 可重建 artifact | 显式映射；失败目标不可见/整体 fault |
| restore in-place | 0（切换读版本） | 0 | 不分配 ID；pin 精确 |
| background cache warm | 0 | cache 可写 | 不推进 journal/序号；不成为 current |

### 5.12 错误码/日志

- 复用：`NamingErrorCode`（identity.ts）、`ParamErrorCode`（params.ts）、
  `QueryContractErrorCode`/query codes（query.ts/query-engine.ts）、`GsProtocolErrorCode`/
  `gs/*`（gs-protocol.ts）、`VersionGateErrorCode`（version-gate.ts）、`FeatureContractErrorCode`
  （feature.ts）、`FeatureExecutorCode`（feature-executor.ts）、`ConfigErrorCode`、
  `InteropErrorCode`。
- BIS store 错误映射：`BIS_SCHEMA_UNSUPPORTED`、`BIS_RECORD_CORRUPT`、`BIS_TXN_FAILED`、
  `BIS_LEDGER_MISSING`、`BIS_INDEX_STALE`（内部；不泄漏路径）。
- RPC 统一 `{ok:false,error:{code,message?,detail?,candidates?}}`；UI 按 code/detail 本地化；
  `stale/ambiguous` 不折叠为通用异常。
- 日志脱敏：不输出 token/secret/私有路径/客户数据；错误 `message` 只作兼容/日志。

---

## 6. 测试矩阵

### 6.1 证据等级与规则

- **U** 单元/契约；**S** StandaloneDb 集成；**E** 真栈 e2e；**F** 负例/故障注入；
  **V** 视觉/性能。
- 触碰 iModel/RPC/schema/事务/native 的改动必须有 **S+E**；禁止 jsdom-only 宣称完成。
- `scripts/map-harness` 与 shared 参考运行时只作设计输入；产品测试必须重新执行并附真实证据。
- 所有 AT 当前 **Not run**；本表是计划，不是通过声明。

### 6.2 Unit（U）

| ID | 场景 | 期望 | AT/WP |
|---|---|---|---|
| BIS-U-01 | ID 格式/不透明/唯一/high-water/不复用 | 新 ID 不携带语义；重复分配冲突；undo 不回收 | AT-01；WP-02/04 |
| BIS-U-02 | 记录状态机/tombstone/lineage 收敛/环 | 四态 + cardinality；环 ambiguous；无 target | AT-01/02 |
| BIS-U-03 | split/merge/copy/fork/import remap | successor/target/map 正确；无隐式跨文档 | AT-01/11 |
| BIS-U-04 | 签名 matcher/碰撞 | 只校验 ID 命中；碰撞 ambiguous；无 area/index | AT-02 |
| BIS-U-05 | ParamsEnvelope v2 校验/未知键 passthrough | 未知键往返不丢；QuerySpec strict 拒绝 | AT-16；CC-1 |
| BIS-U-06 | SketchDesign v2 禁止 solved/局部 int/area index | 结构化拒绝；零写 | AT-15 |
| BIS-U-07 | QuerySpec nodeId/queryHash/anchor binding digest | nodeId 稳定；hash/digest 确定；缺失/重复拒绝 | AT-17/24 |
| BIS-U-08 | Output/body/part/bodySet 身份规则 | `PartRef≠BodyRef`；composite 独立；revision 不改变身份 | AT-01/10/21 |
| BIS-U-09 | GS protocol 请求/回执/写回校验 | token/command/config/digest/port 校验；stale 拒绝 | AT-24 |
| BIS-U-10 | VersionGate/WriterCaps/unknown key | 六组合门；passthrough；未知高 fail-closed | AT-03；CC-1 |
| BIS-U-11 | Config overlay/digest/default 显式 | 单树 + overlay；无 per-config 树 | AT-16/17 |
| BIS-U-12 | Journal/idempotency/undo 组语义 | 同键同载荷返回原 receipt；异载荷拒绝；一组一项 | AT-07/22 |
| BIS-U-13 | LegacyNameMapping/classifyLegacyRef 证据规则 | 默认 unresolved；provenance+无破坏才 mapped | AT-02/03/11 |

### 6.3 StandaloneDb（S）

| ID | 场景 | 期望 | AT/WP |
|---|---|---|---|
| BIS-S-01 | schema 导入/类/aspect/关系往返/冷开 | 所有身份/参数/输出记录可读；无幽灵记录 | AT-01/03 |
| BIS-S-02 | DocumentIdentity/NamingLedger/NamedRecord CRUD | ledger 随文档；workspace 删除 tombstone；记录可查 | AT-01 |
| BIS-S-03 | split/merge/delete/undo-retire + lineage | 精确解析或 ambiguous/stale；high-water 保持 | AT-01/02 |
| BIS-S-04 | allocator exact restore vs undo restore vs copy | 三种语义不混；copy 新 ID；undo 不复用 | AT-01/11 |
| BIS-S-05 | ParamsEnvelope/SketchDesign/VariableRow 往返 | v2 事实完整；v1 只读；无 solved/AST/compiled 事实 | AT-15/16 |
| BIS-S-06 | preflight 零写/commit 同 plan/stale plan | 失败零写；digest 不匹配拒绝；无半分配 | AT-06/11 |
| BIS-S-07 | dual-read + lazy migration + rollback | 旧 fixture 可读；唯一映射才迁移；回滚可恢复 | AT-03/11 |
| BIS-S-08 | copy/fork/import/restore-as-copy | 新 token/ledger/ID/映射；source 不变 | AT-01/11/23 |
| BIS-S-09 | mixed-version writer gate（六组合） | 拒绝时零写；允许时 v2 字段完整 | AT-03；CC-1 |
| BIS-S-10 | journal/idempotency/minimum seq/undo 组 | 崩溃后可恢复；seq 不回退；组一项 | AT-07/22/24 |
| BIS-S-11 | config overlay 无 per-config 树 | 切 config 不改 Feature/params；digest 变化 | AT-05/16 |
| BIS-S-12 | in-MS GS 适配器 writeback 重查 | stale token/undeclared port 零写 | AT-24 |
| BIS-S-13 | EvalReceipt/OutputRevision/ArtifactRecord/TopologyIdMapRecord | output revision 单调；hash 只完整性；id-map 可回读 | AT-04/24 |

### 6.4 True-stack e2e（E）

| ID | 场景 | 期望 | AT/WP |
|---|---|---|---|
| BIS-E-01 | 草图→extrude/revolve/hole→冷重开 | 引用精确/失败结构化；0 silent retarget | AT-01/02/10/15 |
| BIS-E-02 | 删除/split/merge/copy/fork/restore + 冷重开 | 所有引用结构化；无静默改指 | AT-01/02/11 |
| BIS-E-03 | body/part/output + mate connector 3 消费接口 | revision 绑定；round-trip 或 fail-closed | AT-10/21 |
| BIS-E-04 | undo/redo/push 边界 | 一动作一 undo；内部 rebuild 不可见；push 边界诚实 | AT-07 |
| BIS-E-05 | 带单位表达式/变量→几何→undo→冷开 | 结果可复现；失败零写；无 0 回退 | AT-16 |
| BIS-E-06 | Tolerance 往返（草图元数据；drawing/PMI 仅 DTO） | 11 类型/条件/适用性；不进 solver/kernel | AT-16/25 |
| BIS-E-07 | 旧 1.0.2/1.0.3 文档只读/迁移/回滚 | 旧库可读；未解析重选；无批量改写 | AT-03/11 |
| BIS-E-08 | Query anchor 解析→下游；有序 Loft/Boundary/pattern | bindings/digest；顺序保持；stale/ambiguous 阻断 | AT-17/24 |
| BIS-E-09 | config 切换 → 树/可见性/BOM | 单树 overlay；无历史复制；冷开一致 | AT-05/16 |
| BIS-E-10 | GS handoff（GS 存在后）/in-MS 适配器先 | 无回调；op2 查询 op1；stale-base 零写 | AT-24 |
| BIS-E-11 | direct edit（MoveFace/DeleteFace/ReplaceFace/ModifyFillet/OffsetFace/Flip） | 入历史、可抑制/回滚/undo；标准 IPC | AT-18 |
| BIS-E-12 | pattern/mirror reapply | FeatureInstanceId 持久；instanceIndex 非身份；冷开/undo 不串 | AT-04/18 |

### 6.5 Negative / fault（F）

| ID | 场景 | 期望 | AT |
|---|---|---|---|
| BIS-F-01 | 重复 stableId/allocator replay/ID 复用 | 结构化拒绝；零写；审计 | AT-01 |
| BIS-F-02 | lineage 环/多后继不收敛/merge 目标不在 sources | ambiguous/拒绝；不选 first | AT-01/02 |
| BIS-F-03 | 缺失/损坏 ledger/aspect/记录 | fail-closed；不降级；审计 | AT-01/03 |
| BIS-F-04 | 未知高 schema/params/definition/contract | 结构化拒绝；不降级/猜测 | AT-03 |
| BIS-F-05 | preflight/commit stale plan/base 变化 | 零写；重 plan | AT-06/11 |
| BIS-F-06 | 旧 writer/未知键 strip | 拒绝写；fixture 捕获丢字段 | AT-03；CC-1 |
| BIS-F-07 | localId 复用/area reorder/bodyKey 变化/topology 多候选 | legacy-unresolved/ambiguous/stale；无 fallback | AT-02/03/10 |
| BIS-F-08 | Query 未知 kind/key/version；anchor binding 缺失/重复/hash 不匹配；head fallback | fail-closed；零写 | AT-17/24 |
| BIS-F-09 | 量纲不匹配/环/重复名/任何非数值/0 回退 | 结构化错误；无 value | AT-16 |
| BIS-F-10 | GS stale token/manifest 非法/undeclared port/重复 id-map | 拒绝整个 manifest；零写 | AT-24 |
| BIS-F-11 | worker/GS crash/artifact budget 超限 | 只杀 worker；op fault；last-healthy 不可消费 | AT-12/24 |
| BIS-F-12 | migration 部分失败/无法唯一映射/回滚 | 零写；旧只读；报告可回放 | AT-03/11 |
| BIS-F-13 | copy/fork 映射歧义/跨文档无 scope | ambiguous/missing-scope；不隐式解析 | AT-01/03/11 |
| BIS-F-14 | 读路径写/预检写/无权限写 | 零写；403/结构化；审计 | AT-14 |
| BIS-F-15 | 删除被引用实体/旧文档破坏性编辑 | preflight 阻断零写；unresolved/重选 | AT-02/06 |

### 6.6 AT 映射

| AT | 主题 | 本文覆盖 |
|---|---|---|
| AT-01 | identity torture / 0 silent retarget | §2.4、§4.2–4.4、BIS-U-01..04、S-01..04、E-01/02、F-01..03/07/13 |
| AT-02 | RegionRef/signature | §2.4/2.6、BIS-U-04、E-01/02、F-02/07 |
| AT-03 | 版本/迁移/旧 fixture | §4.4–4.9、BIS-U-10/13、S-07/09、E-07、F-04/06/12 |
| AT-04 | ports/dirty/output revision | §2.5/2.8、BIS-S-13、E-12 |
| AT-05 | ordered history/status | §2.5/5.5、BIS-S-11、E-09 |
| AT-06 | preview/commit/rollback | §4.10/5.11、BIS-S-06、F-05/15 |
| AT-07 | undo/组/journal | §2.10/5.9、BIS-U-12、S-10、E-04 |
| AT-08 | cache/eval key | §3.6/5.7、BIS-U-05/08、E-05 |
| AT-09 | Derived/跨上下文 | §2.7/4.3（QuerySpec/映射基础）；BIS-S-08、E-02（未实现，仅契约） |
| AT-10 | topology | §2.8、§4.4、BIS-U-08、E-01/03、F-07 |
| AT-11 | copy/fork/restore/import | §4.3、BIS-U-03、S-08、E-02、F-12/13 |
| AT-12 | scale/interaction budgets | §7、BIS-F-11（拒绝）/未测量 |
| AT-13 | evidence/verification | §6.1/6.8（全部 Not run） |
| AT-14 | security/authority | §5.10/5.11、BIS-F-14 |
| AT-15 | sketch 13 实体/约束 | §2.6/3.2、BIS-U-06、S-05、E-01 |
| AT-16 | params/units/expr/tolerance | §3.1/5.7、BIS-U-05/11、S-05/11、E-05/06/09 |
| AT-17 | query/selection | §2.7/3.3/5.4、BIS-U-07/11、E-08、F-08 |
| AT-18 | direct edit/reapply/Derived | §2.5/5.5、BIS-E-11/12 |
| AT-19 | 契约冻结/版本配对 | §3.8/4.6/9.2；BIS-U-10/13、S-09 |
| AT-21 | mate connector | §2.8、BIS-U-08、E-03 |
| AT-22 | collaboration journal | §2.10/5.9、BIS-U-12、S-10（预留） |
| AT-23 | import/re-import | §4.3/4.9、BIS-S-08、E-02 |
| AT-24 | GS/snapshot/stale base | §2.8/3.4/5.6、BIS-U-09、S-12/13、E-10、F-10/11 |
| AT-25 | tolerance（共享 DTO） | §3.1/5.7、BIS-E-06 |

### 6.7 现有回归基线（不改断言）

- `luban-cad/packages/shared/src/modeling/*.test.ts`：identity/params/expression-v2/param-eval/
  query/query-engine/naming-service/feature/feature-executor/gs-protocol/version-gate/config/
  interop/sketch-ir/mate/adapters — v2 变更必须保持这些基线；新增测试 additive。
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.test.ts`：FeatureTreeEntry/
  stableId/旧载荷兼容。
- `luban-cad/packages/shared/src/expressions/expression-evaluator.test.ts`：v1 求值逐字兼容。
- `luban-cad/apps/web/e2e/feature-contracts.spec.ts`、`feature-expression-fields.spec.ts`、
  `sketch-expression-ui.spec.ts`、`sketch-expressions.spec.ts`、`variables-ui.spec.ts`：
  现有真栈行为回归。
- `luban-cad/apps/web/e2e/imodel-fixtures/doc-version-legacy.bim`、
  `doc-version-current.bim`：版本门/旧库只读基线。
- 现有 web 单测（`ExpressionNumberField.test.tsx`、`VariablesDialog.test.tsx`、
  `FeatureTree.test.tsx` 等）保留；v2 组件测试 additive。

### 6.8 Fixture / harness 边界

- `scripts/map-harness/corpus/{identity,params,sketch,query,gs,interop,mate}/*.json` 是合成参考；
  runner PASS 不是产品证据，fixture 不得篡改。
- 公开仓只放可公开 fixture；私有证据以受控指针回填类别级结果；不写私有路径/源码/native 证据。
- 每个 fixture 记录 SHA-256/生成规则/预期结果；v2 新 fixture additive；旧 fixture 不改断言。
- 所有产品 S/E 证据必须来自真实 MS + iModel/Hub/Postgres/Azurite + 独立客户端；jsdom-only、
  单测或 service-only 切片不能单独宣称完成。

---

## 7. 性能/规模预算占位（待 Owner 批准）

### 7.1 规则

- 未获 Owner 书面批准前，所有预算只记 **TBD-OWNER / Not measured / Not runnable**；不得在
  文档/PR/发布中宣称达标。
- 测量必须记录机器、fixture、seed、commit、数据量、kernel/solver 版本、tolerances；不得用
  harness 合成数字替代。
- 任何帧内/每 hover/每写路径的新增成本必须量化 IPC/时延/字节；不得阻塞事件循环。

### 7.2 占位表

| ID | 指标 | 建议 fixture | 方法 | 预算 | 状态 |
|---|---|---|---|---|---|
| BIS-P-01 | ledger 冷开/索引重建 p50/p95 | 1k/10k NamedRecord + lineage | StandaloneDb 计时 | TBD-OWNER（AT-12） | Not measured |
| BIS-P-02 | 单 ref/批量 ref 解析 p50/p95 | 100/1k refs；含 legacy | 基准 | TBD-OWNER | Not measured |
| BIS-P-03 | preflight/validate→plan p50/p95 | 1k 实体/5k 约束；1k feature | 基准 | TBD-OWNER | Not measured |
| BIS-P-04 | commit/writeback 一组 p50/p95 | 1k feature；多物理事务 | 真栈计时 | TBD-OWNER | Not measured |
| BIS-P-05 | 冷开+identity+params+output 恢复 | 1k feature/10k record | 真栈计时 | TBD-OWNER | Not measured |
| BIS-P-06 | ordered history 全链 rebuild p50/p95 | 1k feature | 真栈计时 | TBD-OWNER | Not measured |
| BIS-P-07 | 草图求解/拖动帧 p95 | 1k 实体/5k 约束 | worker 实测 | TBD-OWNER | Not measured |
| BIS-P-08 | Query anchor 解析/编译 p95 | 1k anchors/32-node tree | 基准 | TBD-OWNER | Not measured |
| BIS-P-09 | config overlay/visibility p95 | 100 rules/1k rows | 基准 | TBD-OWNER | Not measured |
| BIS-P-10 | journal append/崩溃恢复 | 10k entries | 真栈/故障注入 | TBD-OWNER | Not measured |
| BIS-P-11 | bytes per changeset/artifact GC | 1k feature + artifacts | 发布候选实测 | TBD-OWNER（AT-12） | Not measured |
| BIS-P-12 | copy/fork 1k feature | 1k feature + ledger | 真栈计时 | TBD-OWNER | Not measured |

### 7.3 不宣称

- 本文不提供 p50/p95/内存/字节预算数字；未获 Owner 批准前，性能项只能记 Not Runnable/No Pass。
- 不宣称 GS/Slvs 进程间延迟、artifact 传输、冷开、区域提取、查询编译已达交互预算。
- 不宣称 CAS GC/pin/tenancy 或 checkpoint 性能已实现。

---

## 8. 开放决策与 blocker

### 8.1 Schema/契约 blocker

| ID | 项 | 影响 | 建议/下一步 |
|---|---|---|---|
| OPEN-BIS-1 | BIS 放置与最终版本（`LubanCAD 1.0.4` additive vs 独立 `LubanCADIdentity`） | 类名/版本/reader/写者门 | 私有 schema ADR/ARB（N-4）；本文只给两种语义等价方案 |
| OPEN-BIS-2 | 拓扑身份载体（id-map vs per-face NamedRecord） | 规模/解析/lineage | 本文建议 NAMING §2.7 唯一模型：`TopologyBinding` 为身份桥、id-map 为派生；不默认 per-face；需 AIRR/schema review 确认 |
| OPEN-BIS-3 | EC 物理索引/唯一性（ECDb 索引、CodeSpec scope） | 性能/并发 | 私有 schema ADR + 规模测试；公开契约只要求应用层唯一 |
| OPEN-BIS-4 | `Receipts`/`Cache` 模型名与分区 | 冷开/GC/备份 | 私有 schema ADR；语义“receipt 事实 vs cache 派生”不冻结 |
| OPEN-BIS-5 | FeaturePort/EDE 存储形状（ADR-G2-05 仍 Proposed） | 依赖/删除/通知 | 按 ADR-MAP-08 采用 `LubanPortDrivesPort` 存储；EDE 回调可选；schema review 定字段 |
| OPEN-BIS-6 | `VariableRow` 行粒度/规模（一元素/行 vs 表+JSON） | 规模/undo/可见性 | 本文建议一元素/行；规模测试后调整；需 WP-06B |
| OPEN-BIS-7 | ConfigDefinition/Configuration 的 workspace 分区 | 配置/装配/BOM | ADR-MAP-13/14 与 schema review |
| OPEN-BIS-8 | DocumentToken 对 legacy 文档的分配/backfill | 迁移/身份 | 首次 v2 写初始化；不得读路径生成；需 Owner 记录 |
| OPEN-BIS-9 | `queryResolutionDigest`/`manifestDigest` 的 canonical 细节 | 写回一致性 | shared 已给 stableStringify；golden vectors 进实现 PR |
| OPEN-BIS-10 | `Speculative`/`partial` receipt 的持久边界 | 下游消费 | partial 默认非持久；仅 savepoint commit 保留；需实现评审 |

### 8.2 运行时/存储 blocker

| ID | 项 | 影响 | 建议/下一步 |
|---|---|---|---|
| OPEN-BIS-11 | GS 进程池/op-local runtime（AG3/WP-04A） | 两层解析/写回 | 先 in-MS 同接口；GS 后置；不宣称已实现 |
| OPEN-BIS-12 | 最小 journalSeq 与完整 journal（AG2/AG4） | snapshot token/stale base | AG2 先交最小持久单调 seq；完整 journal 在 AG4 |
| OPEN-BIS-13 | FeatureOp envelope（opId/baseRevision/idempotency/actor/config/receipt） | 幂等/undo/copy | AG4/WP-10；Phase B 不宣称跨请求幂等 |
| OPEN-BIS-14 | CAS 后端/GC/pin/tenancy | artifact 保留/成本 | 另立 ADR；本文只给 locator 抽象 |
| OPEN-BIS-15 | WorkspaceRef/typed tabs（WP-12A/AG2） | RefScope/跨文档 | AG1 只同文档+当前 workspace；不假装完成 |
| OPEN-BIS-16 | Slvs worker 生产默认/cancel/配额（S-4） | 交互/许可 | 专用 worker；GPL 仅 SaaS；on-prem 前替换 |
| OPEN-BIS-17 | ACL/PEP/共享 key/租户（X-21/X-22/X-27） | 安全/审计 | 沿用现有债务；本文不宣称多租户/完整 PEP |
| OPEN-BIS-18 | X-05 草图非 invertible / X-15 跨 push undo | undo 语义 | 可逆 op 或 HITL+审计；诚实边界 |

### 8.3 治理/许可

- 四份 AIRR（NAMING/PARAMS/SKETCH/QUERY）已由 Owner 于 2026-12-06 批准
  （OD-01..OD-05；owner-acting，非独立 ARB/Security/Legal）；本文不代签。
- 实现级 schema ADR/附录、迁移/回滚评审、接口冻结/`contract-freeze.json` 配对未完成；
  本文设计未冻结。
- libslvs GPL-3.0-only 仅纯云 SaaS 专用 worker（X-08）；on-prem/客户端前替换绳墨或 Legal 结论。
- ACIS 仅 Modeler + Polyhedra；STEP/IGES/healing 未授权，不接线；SBOM/许可清单同 PR。
- TrueForm/绳墨私有仓未接入；不宣称可用。
- X-11（`strict:false`）必须关闭或书面续期；X-21/X-22/X-27 等安全债务不因本文关闭。

### 8.4 私有证据指针（公开仓不写路径）

- K1 regionId/RegionRef 是否实际落地及迁移范围；
- 现有 zod 16/21 strip 的逐类型行为、D20 缓存、FeatureExpressionResolution；
- worker-backed solver/solved-cache 生产默认、legacy 同步路径、in-flight cancel；
- Hub checkpoint/fork history/restore 的真实语义；
- 上述必须以私有仓受控证据指针回填；公开仓只保留类别级说明。

---

## 9. Phase B 切分与门禁（设计建议）

### 9.1 切片

| 切片 | 内容 | 依赖 | 退出证据（设计目标） |
|---|---|---|---|
| B0 | shared 契约冻结准备 + 本文 schema review + 旧 fixture 清单 + golden vectors | 四份 AIRR Owner approved 2026-12-06（已满足）+ 私有 schema ADR（未完成） | 契约编译/单测；schema/迁移评审记录 |
| B1 | identity ledger + resolver + legacy dual-read + preflight | B0；WP-02/03/04 | StandaloneDb + 真栈；0 silent retarget |
| B2 | ParamsEnvelope/SketchDesign/VariableRow + query anchor resolver | B1；WP-06/06B/06C | 参数/草图/查询单测 + S/E |
| B3 | FeaturePort/ordered history/params v2 写回 + in-MS GS 适配器 + journal/undo 最小面 | B2；WP-08/09/10/18 | S/E；preview/commit 零写；stale 拒绝 |
| B4 | migration/copy/fork/restore/import/config overlay + 真栈规模 | B3；WP-11/14/21 | 旧库三态；AT-01/02/03/11/24 切片；Not run→产品证据 |

> 顺序不得倒置；GS 进程池只在 in-MS 同接口验证后；Phase B 开工前必须满足
> `AG1-EXECUTION-PLAN-2026-12-06.md` §4 与 `DEVELOPMENT-RULES.md` P0-04。

### 9.2 共同发布门

| Gate | 条件 |
|---|---|
| G-BIS-01 AIRR/ADR | 四份 AIRR Owner approved 2026-12-06（已满足）+ 实现级 schema ADR/附录批准（未满足） |
| G-BIS-02 契约版本 | `LubanFeatureRpcInterface` bump + `contract-freeze.json`/冻结矩阵同 PR；shared→backend→web 配对；禁止单独 `--update` |
| G-BIS-03 schema | 私有 schema review 编译/迁移/回滚通过；旧 fixture 三态 |
| G-BIS-04 mixed-version | 六个 old/new client×backend 夹具；旧 writer 不 strip；unknown-key passthrough |
| G-BIS-05 迁移 | legacy 负例；dry-run/report/回滚；0 silent retarget |
| G-BIS-06 身份权威 | MS 唯一分配；GS 只 provenance/idMap；写回重验；无 GS ledger/ID API |
| G-BIS-07 GS | stale token/manifest/port 校验；GS 无回调/briefcase；崩溃只杀 worker |
| G-BIS-08 证据 | StandaloneDb + 真栈 e2e；jsdom-only 不宣称；AT 仍 Not run 直到实跑 |
| G-BIS-09 例外/许可 | X-05/X-11/X-15/X-08 处置；SBOM/许可清单；ACIS/STEP 不越界 |
| G-BIS-10 声明 | 不宣称 G0/G1/Stage 1/G2/G3 关闭、不宣称 AG1 完成或发布就绪 |

### 9.3 Feature flags / 灰度

- `namingV2`/`paramsV2`/`sketchV2`/`queryV2`/`configV2`/`journalEnforce` 默认 off；
  服务端 + 文档版本双重校验；旧读路径保留。
- 灰度按 feature family/workspace；关闭即回退旧 reader；已写 v2 只读；不删 schema/records。
- 开关切换必须审计；不得仅靠前端 flag。

### 9.4 Rollback

- schema additive；no downgrade；迁移前备份/checkpoint；失败恢复。
- 关闭 v2 写；旧 reader 保留；v2 记录只读；identity/journal 记录保留。
- sketch/region 可退回 K1 fail-closed；body/part/mate/occurrence 只读冻结或经测试 down-migration。
- 部署回滚检查写者门；旧 build 不得服务 v2 文档。
- 回滚演练必须含“部分迁移失败/ledger 损坏/journal 恢复”负例。

---

## 10. 状态与非宣称

- 本文是 **Design only**；不是 AIRR/ADR、不是 Owner/ARB/Legal 批准、不是实现授权、不是
  Gate 证据；不改变 **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。
- 本文**不包含私有代码、私有路径、密钥或 native 构建证据**；私有 backend 的 schema/resolver/
  迁移/写回/worker 实现待私有仓 AIRR/ADR 评审与受控证据回填。
- 本文不宣称命名服务/参数/草图/查询/GS/BIS 已实现；不宣称任何 AT 已运行或通过；不宣称
  Onshape parity/122 接口覆盖/发布就绪。
- 所有许可项保持 blocked；X-05/X-11/X-15/X-08 等例外不因本文关闭。
- 任何 Phase B 实现开工前必须：四份 AIRR Owner approved 2026-12-06（已满足）、
  schema ADR/评审、迁移/回滚计划、StandaloneDb + 真栈测试计划、接口冻结/配对发布门、
  SBOM/许可检查齐备。批准不替代上述实施门；Phase B 按
  `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` 逐域执行。

---

## Appendix A：类/属性速查（建议命名；最终由私有 schema ADR 定）

| 类/关系 | 类型 | 关键属性/端 | 备注 |
|---|---|---|---|
| `DocumentIdentity` | Element/InformationRecordElement | documentToken, namespaceEpoch, schemaVersion, createdAt, updatedAt | 1/文档 |
| `DocumentVersionEnvelope` | UniqueAspect | contractVersion, minWriter, minReader, namingRecordSchemaVersion | 文档门（contract 三字段）；naming 字段仅命名记录 schema；params/definition 按对象行 |
| `NamingLedger` | Element/InformationRecordElement | workspaceId, workspaceKind, documentToken, recordSchemaVersion, paramsVersion, ledgerState | 1/workspace |
| `NamedRecord` | MultiAspect | stableId, idKind, recordState, recordRevision, owner, signature, sketchRevision, paramsVersion, origin, source*, tombstoneReason | 身份 |
| `NameLineageEdge` | MultiAspect | predecessorId, successorId, edgeKind, revisions, evidenceHash, operationId | append-only |
| `LegacyNameMapping` | MultiAspect | legacyKind, legacyKey, stableId?, sketchId?, revision/params, resolution, evidenceHash, migrationId | 证据 |
| `ImportMapping` | MultiAspect | sourceKey, targetStableId, sourceKind/version/checksum, importFeatureId, mappingVersion, state | re-import |
| `NamingOperationReceipt` | Element(child) | operationId, kind, actorId, baseVersionKey, result, counts, digests, migrationId | 审计 |
| `NamingAllocatorState` | UniqueAspect | nextSerial, highWater, nextCreationOrdinal, highWaterCreationOrdinal, copySerial, epoch | 非身份 |
| `FeatureDefinition` | Element | interfaceId, version, schemaId/version, evaluator, inputs/outputs/migrations JSON, digest, trust | 注册表 |
| `Feature` | 现有 + additive | featureInstanceId, interfaceId, definitionVersion, historyPosition, rowKind/status, paramsVersion | 实例 |
| `ParamsEnvelope` | UniqueAspect | paramsVersion=2, paramsJson, paramsDigest, unknownKeyPolicy | v2 事实 |
| `FeaturePort` | Element(child) | portId, kind, bodySet min/max, currentOutputRevision, validity, bodySetId | 端口 |
| `PortDrivesPort` | Relationship(EDE) | source/target FeaturePort | 依赖存储 |
| `DirectEdit` | Feature 子类 | editKind, channel, ipc, sourceFeatureInstanceId, definition JSON | direct record |
| `VariableTable`/`VariableRow` | Element(child) | rowId, name, variableKind, type, historyPosition, paramsVersion, expression/query JSON | history 行 |
| `Sketch` | 现有 + additive | sketchId, paramsVersion, sketchRevision, designHash | 草图 |
| `SketchDesign` | UniqueAspect | paramsVersion=2, sketchRevision, designHash, definitionJson, plane/unit JSON | v2 事实 |
| `SketchSolveReceipt` | Element(cache) | solve status/DOF/solver/version/tolerances/seed/solvedHash | 可丢弃 |
| `SketchOutputRecord` | Element(cache) | sketchRevision, designHash, outputEligible, outputHash, extractor, locator | 派生 |
| `BodySolid` | 现有 + additive | bodyId, partId, bodySetId, bodyState, output ref, origin, contentHash | 几何体 |
| `Part`/`BodySet` | Element | partId/bodySetId, composite, outputRef, state | 零件/集合 |
| `EvalReceipt` | Element | receiptId, op/group/journal, token/command/config/digests, status | GS 回执 |
| `OutputRevision` | MultiAspect | outputRef, outputRevision, artifact/id-map locators, validity | 逻辑 revision |
| `ArtifactRecord` | Element | locator, contentHash, kind, byteSize, pin | CAS 引用 |
| `TopologyIdMapRecord` | Element | outputRef, idMapVersion, locator, digest, count | 拓扑 id-map |
| `ConfigDefinition`/`Configuration` | Element | workspace, schema/definition version, rules/properties/visibility/values, digest | 配置 |
| `CommandJournalEntry` | Element | opId/groupId/journalSeq, actor/session/branch, token/command, status, affected | journal |
| `IdempotencyRecord` | Element | scopeKey, idempotencyKey, payloadHash, opId, receiptId | 幂等 |
| `DomainEventOutbox` | Element（预留） | eventId/op/group/seq/actor/affected | 默认 off |

## Appendix B：写集（operation → BIS 记录）

| 操作 | 设计记录 | 命名记录 | 派生/回执 | undo 单位 |
|---|---|---|---|---|
| insertSketch | Sketch + SketchDesign | sketch/entity/vertex/curve/constraint/region records + allocator + receipt | region/solve cache | 1 组 |
| updateSketch | SketchDesign 更新 | 新实体 records；tombstone/split/merge/lineage；受影响 revision；receipt | 重 extract/solve/cache invalidation | 1 组 |
| insertFeature | Feature + ParamsEnvelope + FeaturePort | body/part/output/featureInstance records + lineage + receipt | artifact/topology id-map/cache | 1 组 |
| updateParams | ParamsEnvelope/Feature 行 | 结构输出不变则身份不变；生命周期变化则 tombstone/split/consume + 新 ID | rebuild/cache | 1 组 |
| deleteFeature | Feature/Port 状态；body 状态 | featureInstance/output/body/part tombstone/consume/lineage + receipt | artifact 标记 fault/cache evict | 1 组 |
| deleteSketch | Sketch 状态 | sketch + 子 records tombstone；dependent preflight | 下游 fail-closed | 1 组 |
| applyFeatureOps | 组内逐项 | 组内逐项 + 组 receipt | 组级 artifact | 1 组；失败整组回滚 |
| direct edit | DirectEdit 行 + refs | body/output 状态 + receipt | artifact/cache | 1 组 |
| copy/fork | 目标文档/workspace 全部记录 | 新 token/ledger；全部 ID 重生成；IdRemap/lineage；receipt | 可重建 | 逻辑组（可多物理事务） |
| import | import feature/leaf + body | 新 Body/Part/Output IDs；ImportMapping；ExternalSourceAspect | job-plane artifact | 逻辑组 |
| restore in-place | 0（切读版本） | 保留目标 ID/tombstone | 无 | 版本操作，不是用户 undo |
| restore-as-copy | 新文档记录 | 新 token/ledger/IDs + mapping | 可重建 | 逻辑组 |
| updateVariables v1 | 现有变量元素整表 | 无命名记录 | 全量重算 | 1 组；legacy |
| updateVariableTable v2 | VariableRow 行 | row ID/位置/tombstone | dirty closure/eval key | 1 组 |
| migrateDocumentVersion | 版本 envelope/ledger/legacy mapping | 显式迁移记录 | 报告 | 维护事务，不进用户 undo |

## Appendix C：错误码分组（引用 shared 既有定义，不另造）

```text
命名：identity.ts NamingErrorCode（NAME_*）
参数：params.ts ParamErrorCode（syntax/dimension/tolerance/PARAMS_VERSION_UNSUPPORTED/...）
查询：query.ts QueryContractErrorCode/query/*；query-engine.ts 诊断
GS：gs-protocol.ts GsProtocolErrorCode（ERR_*）；gs/* 诊断
版本门：version-gate.ts VersionGateErrorCode（unsupported-version/writer-too-old/
        unknown-key-stripped/...）
Feature/Op：feature.ts FeatureContractErrorCode（feature/*、op/*）
History：feature-executor.ts FeatureExecutorCode
配置：config.ts ConfigErrorCode
导入：interop.ts InteropErrorCode
BIS 存储（建议内部码）：BIS_SCHEMA_UNSUPPORTED、BIS_RECORD_CORRUPT、BIS_TXN_FAILED、
        BIS_LEDGER_MISSING、BIS_INDEX_STALE、BIS_OUTPUT_REVISION_CONFLICT
```

- 所有 code locale-neutral；UI 映射 zh/en；`message` 只作兼容/日志；不得泄漏私有路径/密钥/
  native 证据/客户数据。

## Appendix D：参考（公开）

- `docs/architecture/AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`
- `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`
- `docs/architecture/ADR-MAP-02/03/04/05/06/08/09`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、`EXCEPTIONS.md`
- `docs/DEVELOPMENT-RULES.md`、`AG1-EXECUTION-PLAN-2026-12-06.md`
- `luban-cad/packages/shared/src/modeling/{identity,params,expression-v2,param-eval,query,query-engine,naming-service,feature,feature-executor,gs-protocol,version-gate,config,interop,sketch-ir,mate,adapters}.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- itwinjs-core BIS/EC 公开 API（`InformationRecordElement`/`ElementMultiAspect`/`ElementUniqueAspect`/`ElementOwns*`/`ElementDrivesElement`）与 `@itwin/core-quantity`（单位注册表参考）

---

*本文是设计包；所有 schema 类名/字段名/版本/索引、私有 backend 实现与验收证据均待 AIRR/ADR
评审；本文不签字、不授权、不发布。*

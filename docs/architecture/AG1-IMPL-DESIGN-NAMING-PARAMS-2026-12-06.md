# AG1 实施设计包：持久命名 + 参数/单位/表达式（Phase B）

> 状态：**Design only；AIRR Owner approved 2026-12-06（OD-02/OD-03；owner-acting，
> 非独立 ARB/Security/Legal）；实现仍受实现级 ADR/schema/迁移、私有仓评审与
> P-1/P-2 等实施待决项约束。**
> 本文是 Phase B 的**实施设计**，不是 AIRR、不是 ADR、不是 Owner/ARB 批准、不是实现授权、
> 不是 Gate 证据，也不改变 **G0 NO-GO、G1 formal 0/15、G2 未冻结、Stage 1 未启动**。
> 本文不写产品代码、不改 schema、不启动 live 栈、不 commit/push。
>
> 日期：2026-12-06
> 设计对象：`AIRR-AG1-NAMING-2026-12-06.md`（Owner approved 2026-12-06）与
> `AIRR-AG1-PARAMS-2026-12-06.md`（Owner approved 2026-12-06）的 Phase B 实现就绪性。
> 契约方向：`ADR-MAP-03`（身份/引用，Owner 2026-12-05 批准）、`ADR-MAP-04`
> （参数/单位/表达式/公差，Owner 2026-12-05 批准）、MAP v2.1、AG1 执行计划与
> harness findings。
>
> 本文只使用公开、脱敏事实；不包含私有仓路径、私有源码、密钥、native 构建证据或客户数据。
> 私有 backend 的最终 schema 类名、resolver 实现、迁移脚本与字段级细节必须在私有仓另行评审，
> 本文只给公开可评审的契约与类别级实现设计。

---

## 0. 阅读方式与交付物映射

### 0.1 本文回答什么

| 任务要求 | 本文对应章节 |
|---|---|
| 1. BIS/EC schema/relationship；ID/ref、tombs/lineage、preflight、restore/copy/fork/import；旧 `{nodeId,entityId}`/局部 int 迁移；dual-read/legacy | §2、§4.10、§5.1–§5.4、§7.4 |
| 2. NamingService/RegionRef/TopologyRef/FeatureInstance/OutputRef/OccurrenceRef DTO/IDL；错误码/解析态/不变量/前置条件 | §3 |
| 3. ParamValue/Quantity/EvalResult/单位注册表/表达式 AST/变量/查询变量/Tolerance；字段元数据校验；cache/eval key；旧求值器与整表变量迁移 | §4、§5.1、§5.3 |
| 4. 事务/undo/preflight 边界、expected changesets、失败原子性、安全/审计 | §6 |
| 5. 测试矩阵：unit/StandaloneDb/真栈 e2e/负例/故障/fixture；AIRR/AT 映射 | §7 |
| 6. 开放决策/blocker（Any、同 historyPosition 可见性、fit 条件字段、私有 backend 不可用） | §8 |

### 0.2 本文的边界

- **设计级**：允许 pseudocode、TypeScript interface、EC 类/属性表；不允许产品实现文件。
- **契约先行**：shared 只放公开、可序列化 DTO 与纯求值模块；私有 backend 放 schema、resolver、
  迁移与字段级校验。
- **不宣称**：不宣称命名服务/参数服务已实现；不宣称 harness 通过等于产品证据；不宣称任何
  AT 已运行；不宣称架构冻结或发布就绪。
- **不重复**：ADR-MAP-03/04 已批准的契约方向不再论证；本文只把方向落成可编码结构，并明确
  与现有代码的冲突/迁移路径。

### 0.3 证据边界（当前事实）

- 公开 `shared` 契约：`LubanFeatureRpcInterface` **1.87.0**；`FeatureTreeEntry.stableId?` 仅
  feature；`LubanTopologyId = {nodeId, entityId}`；`BodyRef = {bodyKey}`（bodyKey 为 BIS
  ECInstanceId 存储句柄）；`SketchRegionDto` 无 `regionId`；变量为独立整表
  `VariableDto`/`updateVariables`；表达式求值器仅纯算术。
- `scripts/map-harness` 的 identity 20 案、params 22 案是**合成参考模型**；本文引用其语义，
  但不把 runner PASS 当作产品证据。
- 现有产品代码、schema 1.0.2/1.0.3、DocumentVersionGate 与测试基线只作为迁移输入；
  本文未运行产品实现，AT-01/02/10/16/21 等仍为 **Not run**。

---

## 1. 基线与目标

### 1.1 当前代码事实（只读审计结论）

| 领域 | 当前事实（公开代码/文档可核对） | 设计含义 |
|---|---|---|
| 草图实体/约束 | per-sketch 局部 `id: number`；前端 `max(id)+1`；删除最高 ID 可复用；`SketchRef` 数字/`{entity,part,index}` 为局部寻址 | 不能进入新写入；需要 `SketchEntityId`/`SketchVertexId`/`SketchConstraintId` |
| region | `SketchRegionDto` 只有 area/环实体/采样点；`regions:number[]`/`regionIndex` 是面积降序下标 | 需要 `RegionId + RegionSignature`；签名只做 matcher |
| 拓扑 | `LubanTopologyId{nodeId,entityId}`；`resolveFaceRef`/`resolveEdgeRef` 返回裸拓扑 id；`FilletEdgeRef.edge` 同形 | 需要 `TopologyRef{scope, body, kind, persistentId, ...}`；0/1/>1 fail-closed |
| body/part/output | `BodyRef.bodyKey` = BodySolid ECInstanceId；`BodyInfo` 无 PartId；`FeatureTreeEntry.stableId?` 仅 feature | 需要 `BodyId`/`PartId`/`OutputRef`/`FeatureInstanceId`；ECInstanceId 只作存储句柄 |
| 草图外部引用 | `SketchExternalRef.bodyEdge/bodyFace` 仍用 `LubanTopologyId`；`externalRefs` 为持久引用表 | 需要 v2 加 `topology: TopologyRef`，旧字段 dual-read |
| 参数 | 数值字段为裸 `number` + 可选 `*Expression?`；后端物化数值快照；`FeatureFormField` 只有 name/label/kind/readOnly | 需要 `ParamValue`/`Quantity`/`EvalResult`/字段元数据；旧字段 dual-read |
| 表达式 | `shared/src/expressions/expression-evaluator.ts` 仅 `+ - * /`、括号、一元、`#var`；无单位/函数/幂/`%`/单位后缀 | 需要 shared v2 求值器；v1 保留只读兼容 |
| 变量 | `VariableDto{id,name,expression,type?,description?}`；`updateVariables` 整表覆写；`getVariables` 纯读 | 需要 history 行、可见性、查询变量；整表 API 降级为 legacy 适配 |
| 公差 | 无 `Tolerance` 模型 | 需要唯一 11 类型 DTO；与 solver/kernel 容差分离 |
| 身份存储 | BIS/EC 已有 `ElementMultiAspect`、`ExternalSourceAspect`、`ElementDrivesElement`、`FederationGuid` | 复用 BIS/EC 存储；不建第二套数据库；EDE 不做身份权威 |

### 1.2 目标不变量（设计必须逐条可执行）

1. **每个持久引用都是 name，不是位置**：禁止局部 int、数组下标、面积/质心顺序、裸内核 handle、
   裸 `{nodeId,entityId}`、ECInstanceId 作为新写入设计引用。
2. **ID 不透明、文档作用域、永不复用**：删除即 tombstone；split 新 ID + lineage；merge 保留
   目标 ID；copy/fork/import 重生成 + 映射；undo 恢复原 ID。
3. **签名只做 matcher**：RegionSignature/Topology signature 只校验一致性；碰撞必须
   `ambiguous`，不得回退 area/index/centroid/nearest。
4. **解析四态 fail-closed**：`resolved/stale/ambiguous/unsupported`；失败结果不得携带目标。
5. **preflight 零写**：validate→plan 在写事务前完成；preview/commit 同 plan；失败零写入。
6. **单写管道**：命名/参数写入在同一 `FeatureOp`/`BriefcaseTxns` 事务或同一 operation group；
   不新建第二套事务/undo/缓存权威。
7. **设计事实 vs 派生**：`params`/身份记录/lineage/引用是设计事实；EvalResult/几何/topology
   id-map 是派生；派生失败必须显式 `ok:false`/fault，不回退 0、不冒充 current。
8. **版本化/迁移**：schema/params 变更 additive + 版本 + 迁移 + 旧 fixture + 回滚；未知高版本
   fail-closed；旧文档不批量重写。
9. **公私边界**：公开仓只放 DTO/错误码/纯求值；schema/resolver/字段实现/迁移在私有 backend。

### 1.3 四个平面中的位置

- **Document plane（BIS/iModel）**：`DocumentIdentity`、`NamingLedger`、`NamedRecord`、lineage、
  import mapping、operation receipt、DocumentVersionGate。
- **Definition plane（shared params/identity）**：`ParamValue`、`ExprWithUnits`、`VariableRow`、
  `Tolerance`、`FieldSpec`、`RegionRef/TopologyRef/OutputRef/...` 的序列化契约。
- **Modeling plane（私有 backend）**：resolver/preflight、表达式权威求值、物化、几何求值、
  topology persistent id、cache key、迁移。
- **Projection plane（viewer/web）**：树/选择/装饰件只消费解析结果与失效态；不持有身份事实，
  不自行分配 ID、不自行解析签名。

---

## 2. 持久身份与引用：BIS/EC 设计

### 2.1 命名空间与 ID 模型

#### 2.1.1 三层命名空间

```text
DocumentIdentity(documentToken)
  └─ NamingLedger(workspaceId)
       ├─ NamedRecord(stableId, idKind)
       ├─ NameLineageEdge(predecessorId → successorId)
       ├─ LegacyNameMapping(legacyKind+legacyKey → stableId?)
       ├─ ImportMapping(sourceKey → stableId)
       └─ NamingOperationReceipt(operationId, result)
```

- **documentToken**：文档命名空间根，随机 GUID；`copy/fork/import` 到新文档时重新生成；
  `in-place restore` 保持。它比 Hub iModelId 更适合作身份作用域（StandaloneDb/本地文档也有
  身份；iModelId 只作存储定位）。
- **namespaceEpoch**：命名空间代际标识（restore/copy/显式迁移时由服务端更新），只用于审计
  与缓存失效，不参与 stableId 值；不得把它当版本/变更集号。
- **workspaceId**：现有 Part Studio scope id（或 legacy 单工作室的显式默认 workspace token）；
  typed tab/`WorkspaceRef` 最终契约归 WP-12A/AG2，AG1 只冻结“同文档 + 当前 workspace”的规则。
- **ledgerId**：`NamingLedger` 的 BIS ECInstanceId，只是存储句柄，不作设计身份。
- **stableId**：不透明字符串（建议 `lbid_` + 128-bit 随机 hex 或等价 GUID）；不携带 kind、
  顺序、面积、workspace、文档信息；文档作用域内唯一；由后端命名服务分配。

#### 2.1.2 ID 类型

| 类型 | kind 值 | 分配时机 | 说明 |
|---|---|---|---|
| `SketchId` | `sketch` | 草图插入时 | 草图身份；与 feature 行分离时仍可引用 |
| `SketchEntityId` | `sketchEntity` | 实体创建时 | 13 类实体；旧局部 int 只读映射 |
| `SketchVertexId` | `sketchVertex` | 实体创建时（含 `void` 构造） | 端点/圆心/角点/控制点/插值点；要么稳定要么 `unsupported` |
| `SketchCurveId` | `sketchCurve` | 实体创建/派生曲线创建时 | 几何曲线身份，供 region/投影/约束 |
| `SketchConstraintId` | `sketchConstraint` | 约束创建时 | 绑定只经 `(id, role)` |
| `SketchRegionId` | `sketchRegion` | region 提取/编辑提交时 | 由命名服务分配；签名只作 matcher |
| `BodyId` | `body` | body 创建时 | 几何体身份；modify 保留；consume/delete tombstone |
| `PartId` | `part` | part/composite 创建时 | 零件身份；`PartRef ≠ BodyRef`；composite 独立 |
| `BodySetId` | `bodySet` | 输出集创建时 | 多 body 输出集合身份 |
| `FeatureInstanceId` | `featureInstance` | feature/pattern/mirror 实例创建时 | `instanceIndex` 仅非身份元数据 |
| `OutputRef`（组合） | —（无独立 stableId） | feature 输出创建时 | `(featureInstanceId, portId)` 为逻辑输出身份；`outputRevision` 是 revision |
| `OccurrenceId` | `occurrence` | 装配 occurrence 创建时 | AG6 实现；AG1 冻结形状 |
| `MateConnectorRef`（组合） | —（无独立 stableId） | mate connector feature 输出时 | 身份 = OutputRef + BodyId + owner/attachTo query lineage |

> `FeatureInstanceId` 与 `FeatureTreeEntry.id`/`stableId` 的关系：现有 `stableId` 是 feature
> 元素级身份；新设计把它升级为 `FeatureInstanceId` 的兼容读路径。旧 1.0.2 仅回退 BIS
> `FederationGuid`；旧 1.0.3 读显式 `LubanCAD.Feature.stableId`；新写必须分配
> `FeatureInstanceId` 记录。

### 2.2 Schema/版本与放置

- **推荐**：在现有 `LubanCAD` schema 上 **additive** 增加身份类/aspect，版本占位
  **1.0.4**（最终版本由私有 schema ADR/CCB 定；本文不冻结）。
- **替代**：独立 `LubanCADIdentity 1.0.0` schema，引用 `BisCore` 与 `LubanCAD`；语义不变。
  若采用独立 schema，DocumentVersionGate 必须同时记录两个 schema 版本。
- 身份类放在**文档级 identity DefinitionModel**（不进入用户可见 tab / feature 树）：
  - 一个 `DocumentIdentity` 元素；
  - 每个 workspace 一个 `NamingLedger` 元素；
  - 所有 record/lineage/import/receipt 作为 ledger 的 `ElementMultiAspect`。
  - 容器 BIS 形状（DefinitionModel/InformationRecordElement/Code/label）最终由私有 schema
    ADR/ARB 定；本文只要求“文档级、不可被用户 UI 删除、不复制到几何模型”。
- **为什么 ledger 不放在 sketch/feature/body 上**：BIS aspect 随宿主元素删除而删除，tombstone
  和 lineage 必须比被删除元素活得更久；ledger 是稳定宿主。所有记录集中到一个/每 workspace
  一个 ledger，解析可用一次 EC 查询完成。
- **为什么不用 ElementRefersToElements 作为身份边**：首切片不把每条引用边都做成 BIS
  relationship（规模/权威风险）；lineage 用 aspect 记录，解析由命名服务负责。规模证据出现后
  再评估 BIS Relationship（另立 ADR）。
- **EDE**：`BisCore.ElementDrivesElement` 只作为可选 storage/notification adapter；不把
  NamedRecord 做成 EDE，不让 EDE 成为第二套依赖/undo/dirtiness 权威。

### 2.3 EC 类/aspect/relationship 表

| EC 类/关系 | 基类 | 宿主/容器 | 基数/生命周期 | 关键属性 | 用途 |
|---|---|---|---|---|---|
| `LubanCAD.DocumentIdentity` | `InformationRecordElement` | identity DefinitionModel | 1/文档；不可删 | `documentToken`, `namespaceEpoch`, `schemaVersion`, `createdAt` | 文档命名空间根 |
| `LubanCAD.NamingLedger` | `InformationRecordElement` | identity DefinitionModel | 1/workspace；workspace 删除时 `workspaceDeleted` tombstone，元素保留 | `workspaceId`, `workspaceKind`, `documentToken`, `recordSchemaVersion`, `paramsVersion`, `ledgerState` | workspace 命名索引根 |
| `LubanCAD.NamedRecord` | `ElementMultiAspect` | NamingLedger | 0..N；tombstone 保留，不 GC（Phase B） | `stableId`, `idKind`, `recordState`, `recordRevision`, `workspaceId`, `ownerKey?`, `ownerKind?`, `signature?`, `signatureVersion?`, `creationOrdinal?`, `origin`, `sourceStableId?`, `sourceDocumentToken?`, `sourceVersionKey?`, `sourceChecksum?`, `importMappingKey?`, `paramsVersion?`, `createdAt`, `updatedAt`, `createdBy?`, `lastOperationId?` | 身份记录 |
| `LubanCAD.NameLineageEdge` | `ElementMultiAspect` | NamingLedger | append-only；split/merge/remap/delete/undo-retire | `predecessorId`, `successorId`, `edgeKind`, `predecessorRecordRevision`, `successorRecordRevision`, `predecessorSignature?`, `successorSignature?`, `evidenceHash?`, `operationId?`, `createdAt` | lineage |
| `LubanCAD.LegacyNameMapping` | `ElementMultiAspect` | NamingLedger | append-only/迁移 | `legacyKind`, `legacyKey`, `stableId?`, `sketchId?`, `sketchRevision?`, `paramsVersion?`, `resolution`(`unique|ambiguous|missing|unsupported`), `evidenceHash`, `migrationId`, `createdAt` | 旧 ID 唯一映射 |
| `LubanCAD.ImportMapping` | `ElementMultiAspect` | NamingLedger | 每 imported id 一条 | `sourceKind`, `sourceIdentifier`, `sourceVersion?`, `sourceChecksum?`, `sourceKey`, `targetStableId`, `importFeatureId?`, `externalSourceAspectId?`, `mappingVersion`, `state`, `createdAt` | import/re-import remap |
| `LubanCAD.NamingOperationReceipt` | `ElementMultiAspect` | NamingLedger | append-only；审计 | `operationId`, `operationKind`, `actorId?`, `baseVersionKey`, `result`(`committed|rejected|preflight-failed`), `errorCodes`, `allocatedCount`, `tombstonedCount`, `lineageEdgeCount`, `preflightDigest?`, `planDigest?`, `createdAt` | 回执/审计；**不参与解析** |
| `LubanCAD.NamingAllocatorState` | `ElementUniqueAspect` | NamingLedger | 1/ledger | `nextCreationOrdinal`, `highWaterOrdinal`, `lastOperationId?`, `lastRestoreKey?`, `epoch` | 非身份计数/诊断；不是身份来源 |
| `LubanCAD.NamingLedgerOwnsNamedRecords` | `ElementOwnsMultiAspects` | schema relationship | source=ledger, target=NamedRecord | — | BIS ownership |
| `LubanCAD.NamingLedgerOwnsLineageEdges` | `ElementOwnsMultiAspects` | schema relationship | source=ledger, target=NameLineageEdge | — | BIS ownership |
| `LubanCAD.NamingLedgerOwnsLegacyMappings` | `ElementOwnsMultiAspects` | schema relationship | source=ledger, target=LegacyNameMapping | — | BIS ownership |
| `LubanCAD.NamingLedgerOwnsImportMappings` | `ElementOwnsMultiAspects` | schema relationship | source=ledger, target=ImportMapping | — | BIS ownership |
| `LubanCAD.NamingLedgerOwnsReceipts` | `ElementOwnsMultiAspects` | schema relationship | source=ledger, target=Receipt | — | BIS ownership |
| `BisCore.ExternalSourceAspect` | 现有 | imported body/feature 元素 | 现有语义 | `scope/kind/identifier/version/checksum` | 导入 provenance / re-import 检测；不承担 lineage |
| `BisCore.ElementDrivesElement` | 现有 | feature/sketch 元素 | 现有语义 | `sourceId/targetId/status/priority` | 可选通知/依赖适配；不是身份权威 |

**属性类型约束**：

- 所有 `stableId`/`sourceKey`/`evidenceHash`/`planDigest` 为字符串；hash 用 SHA-256 hex。
- 时间为 ISO-8601 字符串（EC `dateTime`），只作审计，不参与身份/排序。
- `ownerKey` 是写入时的 ECInstanceId 字符串（存储句柄）；宿主删除后记录保留并转 tombstone；
  **绝不把 ownerKey 当设计身份**。
- `jsonProperties`（若最终 schema 保留）只放非身份扩展；解析/迁移需要的字段必须是显式 EC
  属性，不得只藏在 JSON。

**建议的 EC 片段（示意，最终字段名/关系名由私有 schema review 定）**：

```xml
<ECSchema schemaName="LubanCAD" alias="lub" version="01.00.04" ...>
  <ECEntityClass typeName="DocumentIdentity">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="documentToken" typeName="string"/>
    <ECProperty propertyName="namespaceEpoch" typeName="string"/>
    <ECProperty propertyName="schemaVersion" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECEntityClass typeName="NamingLedger">
    <BaseClass>bis:InformationRecordElement</BaseClass>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <ECProperty propertyName="workspaceKind" typeName="string"/>
    <ECProperty propertyName="documentToken" typeName="string"/>
    <ECProperty propertyName="recordSchemaVersion" typeName="int"/>
    <ECProperty propertyName="paramsVersion" typeName="int"/>
    <ECProperty propertyName="ledgerState" typeName="string"/>
  </ECEntityClass>

  <ECEntityClass typeName="NamedRecord">
    <BaseClass>bis:ElementMultiAspect</BaseClass>
    <ECProperty propertyName="stableId" typeName="string"/>
    <ECProperty propertyName="idKind" typeName="string"/>
    <ECProperty propertyName="recordState" typeName="string"/>
    <ECProperty propertyName="recordRevision" typeName="int"/>
    <ECProperty propertyName="workspaceId" typeName="string"/>
    <ECProperty propertyName="ownerKey" typeName="string"/>
    <ECProperty propertyName="signature" typeName="string"/>
    <ECProperty propertyName="signatureVersion" typeName="int"/>
    <ECProperty propertyName="creationOrdinal" typeName="int"/>
    <ECProperty propertyName="origin" typeName="string"/>
    <ECProperty propertyName="sourceStableId" typeName="string"/>
    <ECProperty propertyName="sourceDocumentToken" typeName="string"/>
    <ECProperty propertyName="createdAt" typeName="dateTime"/>
    <ECProperty propertyName="updatedAt" typeName="dateTime"/>
  </ECEntityClass>

  <ECRelationshipClass typeName="NamingLedgerOwnsNamedRecords" strength="embedding">
    <BaseClass>bis:ElementOwnsMultiAspects</BaseClass>
    <Source multiplicity="(1..1)" roleLabel="owns" polymorphic="true">
      <Class class="NamingLedger"/>
    </Source>
    <Target multiplicity="(0..*)" roleLabel="is owned by" polymorphic="true">
      <Class class="NamedRecord"/>
    </Target>
  </ECRelationshipClass>
</ECSchema>
```

> 说明：上例省略了其余 aspect/relationship 以节省篇幅；字段语义以 §2.3 表为准。EC 索引
> （`stableId`、`signature`、`legacyKey`、`sourceKey`）是否落成 BIS index 首切片不冻结；
> 首切片先靠 EC 查询 + 应用层唯一性，规模测试后再由 schema ADR 定索引。

### 2.4 记录生命周期状态机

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
   (no succ)     (splitOf)                  (mergedFrom)
        ▲
        │ undo-retire（可选，补偿事务）
        │
   retiredUndo（仅当某 ID 在已撤回的 operation group 中被外部引用时写入）

legacyUnresolved（旧引用无法唯一映射，只读；不得当作 active）
imported（origin=imported 的 active 记录；仍可被 consume/delete）
```

状态允许值：

```ts
type RecordState =
  | "active"
  | "tombstoned"
  | "legacyUnresolved"
  | "retiredUndo";
```

- `tombstoned` 记录保留 `stableId`/signature/lineage；解析命中 tombstone 时：
  - 无 successor → `stale(missing|deleted)`；
  - 有 successor 且所有分支收敛到唯一 active 目标 → `resolved(viaLineage=true)`；
  - 有 successor 但多目标/分支不完整/环 → `ambiguous`。
- `legacyUnresolved` 记录只在迁移/dual-read 中出现；解析返回 `unsupported(legacy-unresolved)`，
  不返回旧几何/旧 ID，要求重选。
- `retiredUndo` 不用于正常设计；若出现，解析为 `stale(deleted)`，不得复用。
- **不 GC tombstone**（Phase B）；将来 GC 必须 Owner 批准 + 审计 + 可达性规则。

### 2.5 解析契约

#### 2.5.1 四态与 reason

| status | reason | 含义 | 结果携带 target？ |
|---|---|---|---|
| `resolved` | — | 恰好 1 个目标；`viaLineage?` 表示经 tombstone/lineage 解析 | 是 |
| `stale` | `missing` | 记录不存在/从未分配 | 否 |
| `stale` | `deleted` | tombstone 无 successor，或 undo-retire | 否 |
| `stale` | `revision` | 目标存在但 revision/signature 与引用记录不一致 | 否 |
| `ambiguous` | `signature-collision` | 签名命中 >1 候选（仅 legacy signature-only 路径） | 否（只给 candidateIds） |
| `ambiguous` | `lineage` | split/merge 多后继或分支不收敛 | 否 |
| `ambiguous` | `multiple-candidates` | 解析器返回 >1 目标（general） | 否 |
| `unsupported` | `positional-reference` | 引用含 area/index/ordinal/centroid/nearest 字段 | 否 |
| `unsupported` | `vertex-unsupported` | 该顶点类型无稳定身份 | 否 |
| `unsupported` | `kind-unsupported` | 当前版本不支持该引用种类 | 否 |
| `unsupported` | `schema-version` | 记录/schema 版本高于 reader | 否 |
| `unsupported` | `legacy-unresolved` | 旧引用无法唯一映射 | 否 |
| `unsupported` | `missing-scope` | 跨文档/版本引用缺 scope 或 `inherit` 无法物化 | 否 |
| `unsupported` | `head-fallback-denied` | pinned ref 目标不可用且 resolver 试图回退 head | 否 |

**不变量**：失败结果不得包含 `target`/`regionId`/`bodyId`/`topology` 等可被误用的字段；
只能带 `candidateIds`（诊断/UI 展示）与结构化错误。`stale` 与 `ambiguous` 均不得返回
“最近/最大/第一个”候选。

#### 2.5.2 解析规则

1. **ID-first**：有 `regionId`/`stableId` 时只按 ID 解析；signature 只在 ID 命中后做一致性
   校验。不得先按 signature 找候选再赋 ID。
2. **无 ID 的 legacy 路径**：
   - `RegionRef.signature` 且无 `regionId`：只读 legacy；恰好 1 个 active 同签名候选才
     `resolved`；>1 → `ambiguous(signature-collision)`；0 → `stale(missing)`。
   - positional 字段出现 → `unsupported(positional-reference)`，即使同时有 signature。
3. **revision 校验**：引用带 `revision`/`sketchRevision`/`paramsVersion` 时，目标记录必须匹配；
   不匹配 → `stale(revision)`。不得用“最新 revision”替代。
4. **lineage**：tombstone successor 图必须所有分支 `resolved` 且收敛到唯一 target；
   否则 `ambiguous(lineage)` 或 `stale(incomplete-lineage)`。
5. **scope**：
   - 持久引用必须物化为完整 `RefScope`；输入可用 `inheritFromOwner`，由后端在写事务内展开；
   - 跨文档/跨 version 引用缺任意 scope 字段 → `unsupported(missing-scope)`；
   - `versionRef.kind="pinned"` 找不到精确目标 → `stale(missing)`，**不得**回退 head；
   - `versionRef.kind="liveWorkspace"` 只允许同会话/当前 workspace 使用；不得持久化到
     跨文档引用。
6. **cardinality**：face/edge/vertex 解析结果 `0/1/>1`：
   - 0 → `stale(missing)`；
   - 1 → `resolved`；
   - >1 → `ambiguous`；
   - vertex 若无稳定身份 → `unsupported(vertex-unsupported)`。
7. **read 纯度**：resolver 读路径不得分配 ID、不得迁移、不得触发 rebuild、不得写 ledger。

#### 2.5.3 签名规则（RegionSignatureV1）

```text
RegionSignatureV1 = sha256(canonicalJson({
  v: 1,
  loops: [
    {
      role: "outer" | "hole",
      constructionExcluded: true,
      // canonical token SET，不是 fragment count
      tokens: sortedUnique([
        [sourceStableId, sign(traversalDirection)]  // sign ∈ {-1, +1}
      ])
    }
  ] sorted by canonicalJson
}))
```

硬规则：

- **包含**：`sourceStableId`、遍历方向符号、loop role、construction 排除。
- **不包含**：area、centroid、region ordinal、fragment count、boundary anchor。
- 无任何非构造 loop → region 非法（不生成 ID）。
- 签名只用于 matcher/校验；ID 由命名服务分配。
- `RegionRef` 新写必须带 `regionId`；`signature` 可选，仅校验。只有 `signature` 的
  `RegionRef` 只允许 legacy DTO，不允许新写。

### 2.6 Region split/merge/delete/copy 规则

| 操作 | ID 规则 | Lineage | 解析语义 |
|---|---|---|---|
| delete | 当前 ID tombstone | 无 successor（除非显式 successor 列表） | 旧引用 `stale(missing|deleted)` |
| split | 每个后继承新 ID | 旧 ID→每个新 ID 的 `splitOf` 边 | 旧引用只有所有后继收敛到唯一 ID 才 resolved；否则 ambiguous |
| merge | 保留 target ID；其余 tombstone | 每个 source→target 的 `mergedFrom` 边 | 旧 source 引用沿 lineage 解析到 target；target 自身保持 |
| modify（非拓扑变化） | 保留 ID | 无 | 引用继续解析 |
| copy/fork/import | 全部新 ID | `remap`/`import` 边 + source→new 映射 | 新文档内引用用新 ID；旧 source 引用不得跨文档隐式解析 |
| undo | 恢复操作前 ID/target | undo 撤回 allocation/tombstone/edge | 恢复原 ID；不把撤回的 ID 复用 |

规则要点：

- split 必须一次生成 ≥2 个后继；后继描述符全部先校验签名，再分配，再 tombstone 旧 ID，
  全部在同一事务，避免半 split。
- merge 必须显式给出 targetId 且 target 在 sources 中；不得“选最大/最近/第一个”。
- lineage 环：`ambiguous(lineage)`；不得通过重排/忽略边修复。
- 用户可重命名 region（显示名），`rename` 不改 ID/signature。

### 2.7 拓扑引用（TopologyRef）

> §2.7–§2.9 的代码块是**语义摘要**；规范 IDL 以 §3 为准（同名字段/判别值以 §3 为单一来源）。

```ts
export interface TopologyRef {
  scope: RefScope | InheritScope;
  bodyId: BodyId;
  kind: "face" | "edge" | "vertex";
  /** opaque，body/output revision 作用域；不得是裸 {nodeId,entityId} */
  persistentId: string;
  /** 可选：pin 精确 output revision；缺省继承 owner 的 output revision */
  outputRef?: OutputRef;
  /**
   * 只读诊断快照（非权威）：
   * resolver 每次重新计算 validity/cardinality；持久值不得作为事实使用。
   */
  lastKnown?: {
    validity: "valid" | "stale" | "ambiguous" | "unsupported";
    cardinality: "none" | "one" | "many";
  };
}
```

- `persistentId` 由私有 backend/kernel adapter 在物化后签发；公开契约只把它当 opaque string；
  不新增 native API，不把 native 证据写入公开仓。
- 0/1/>1 规则见 §2.5.2；`validity/cardinality` 是 resolver 结果，不是持久事实。
- 旧 `LubanTopologyId{nodeId,entityId}` 只保留在 legacy DTO/适配器；新写禁止。
- 面/边/顶点引用的 body 必须与 `bodyId` 一致；body 不存在/已消费 → `stale(missing/deleted)`；
  body 存在但面 id 多片 → `ambiguous`。
- `FilletEdgeRef`、`ShellParams.faces`、`MoveFaceParams.faces`、`DraftParams.faces`、
  `MirrorParams.faceRef`、`ExtrudeParams.endFaceRef`、`FaceExtrudeParams.faceRef`、
  `SketchExternalRef.bodyEdge/bodyFace` 等旧字段走 dual-read；v2 字段必须用 `TopologyRef`。

### 2.8 Body/Part/Output/FeatureInstance 身份

#### 2.8.1 BodyId 生命周期

| 操作 | BodyId | 状态 | lineage |
|---|---|---|---|
| create | 新 ID | active | origin=create |
| modify（fillet/shell/draft/moveFace 等） | 保留 | active | 无（可选 `modifiedBy` 诊断） |
| consume（boolean tool/remove） | 保留 | consumed（不可作新写目标） | `consumedBy` feature/output |
| delete | 保留 | tombstoned | 无 |
| split | 新 ID（每侧） | active | `splitOf` |
| merge | 保留 target ID；其余 tombstone | active/tombstoned | `mergedFrom` |
| pattern/mirror | 新 ID（每个实例） | active | `instanceOf` + `FeatureInstanceId` |
| copy/fork/import | 新 ID | active | `remap`/`import` 映射 |

- `BodyId` 与 `ECInstanceId` 解耦；`BodyInfo.bodyKey` 保留 legacy，v2 增加 `bodyId?`。
- `PartId` 独立于 BodyId；composite part 有独立 PartId；`PartRef` 绝不等于 `BodyRef`。
- `BodySet`/`BodySetId` 表示多输出集合；每端口单生产者。

#### 2.8.2 FeatureInstanceId / Path

```ts
export interface FeatureInstanceRef {
  scope: RefScope | InheritScope;
  featureInstanceId: FeatureInstanceId;
}

export interface FeatureInstancePathStep {
  featureInstanceId: FeatureInstanceId;
  /** 创建时分配；仅元数据，不是身份 */
  instanceIndex?: number;
}

export interface FeatureInstancePath {
  steps: readonly FeatureInstancePathStep[];
}
```

- pattern/mirror 的每个逻辑实例在创建时分配 `FeatureInstanceId`；`instanceIndex` 仅显示/诊断。
- reapply 必须按持久 `FeatureInstanceId`/显式 instance key 复用；数量减少时 tombstone，
  数量增加时分配新 ID；**禁止按 index 重新指派旧 ID**；无法唯一匹配时 fail-closed。
- `creationOrdinal`/`instanceIndex` 不得改变或转移身份。

#### 2.8.3 OutputRef

```ts
export type OutputKind =
  | "body" | "sheet" | "wire" | "curve" | "point"
  | "plane" | "mateConnector" | "composite";

export interface OutputRef {
  scope: RefScope | InheritScope;
  featureInstanceId: FeatureInstanceId;
  portId: string;
  /** 逻辑 revision，单调递增；不是 content hash */
  outputRevision: number;
  bodySetId?: BodySetId;
  kind: OutputKind;
}
```

- `OutputRef` 在创建时分配；同一逻辑输出重算只增加 `outputRevision`，身份不变。
- `outputRevision` 是逻辑身份；content hash 只做缓存/校验。
- 下游必须绑定具体 output/port/revision；fault/stale output 阻断 BOM/导出/装配/AI。

#### 2.8.4 MateConnectorRef

```ts
export interface MateConnectorRef {
  scope: RefScope | InheritScope;
  output: OutputRef;              // kind="mateConnector"
  bodyId: BodyId;                 // 附着 owner 刚体
  ownerQuery: QuerySpecRef;       // owner 查询意图（ADR-MAP-06）
  attachToQuery?: QuerySpecRef;   // attachTo 查询意图
  lineage: {
    originFeatureInstanceId: FeatureInstanceId;
    sourceOutputRef?: OutputRef;
  };
}
```

- 身份 = `OutputRef + BodyId + owner/attachTo query lineage`，在 AG1/AG2 冻结。
- AG1 只要求 ≥3 代表消费接口 round-trip：mirror plane、pattern axis、extrude direction。
- 其余 15+ 接口迁移归 AG2 registry；不得等 AG6。

#### 2.8.5 OccurrenceRef / OccurrencePath

```ts
export type OccurrenceId = StableId;

export interface OccurrenceStep {
  occurrenceId: OccurrenceId;
  partId?: PartId;
}

export interface OccurrencePath {
  /** 从装配根到目标的稳定 occurrence 序列；不含数组下标 */
  steps: readonly OccurrenceStep[];
}

export interface OccurrenceRef {
  scope: RefScope | InheritScope;
  path: OccurrencePath;
  target?: PersistentRef; // 可选：具体 body/part/topology
}
```

- AG1 只冻结形状与 scope 规则；装配实现/父子关系/变换在 AG6（WP-12B/WP-22）。
- `OccurrencePath` 的每一步都是持久 occurrence ID；不得用显示顺序/数组下标。

### 2.9 作用域 DTO：RefScope

```ts
export interface DocumentRef {
  /** 存储定位：Hub iModelId；StandaloneDb 可为空或本地 GUID */
  iModelId?: string;
  /** 身份根：文档命名空间 token；copy/fork/import 生成新 token */
  documentToken: string;
}

export interface WorkspaceRef {
  workspaceId: string;
  workspaceKind: "partStudio" | "variableStudio" | "assembly" | "drawing";
  /** 存储句柄，不是身份 */
  ledgerId?: string;
}

export interface VersionRef {
  kind: "pinned" | "liveWorkspace";
  /** pinned：精确 changeset */
  changesetId?: string;
  changesetIndex?: number;
  namedVersionId?: string;
  /** liveWorkspace：只允许当前会话/当前 workspace；不得用于跨文档持久引用 */
  sessionId?: string;
  baseChangesetId?: string;
}

export interface ConfigContext {
  mode: "default" | "named";
  configId?: string;
  configRevision?: string;
}

export interface RefScope {
  documentRef: DocumentRef;
  workspaceRef: WorkspaceRef;
  versionRef: VersionRef;
  configContext: ConfigContext;
}

/** 只允许输入 DTO 使用；持久化前必须物化为完整 RefScope */
export interface InheritScope {
  kind: "inheritFromOwner";
}
```

规则：

- 新写持久引用必须带完整 `RefScope`（或在写事务内由 `inheritFromOwner` 展开后落库）。
- 跨文档持久化禁止 `inheritFromOwner`/缺 scope；缺字段 → `unsupported(missing-scope)`。
- `ConfigContext.mode="default"` 必须显式，不得用 `undefined` 表示“无 config”；
  `mode="named"` 时 `configId` 必填。
- `VersionRef.kind="pinned"` 精确 changeset/version（`changesetId` 或 `namedVersionId` 至少
  一个）；禁止 head fallback。`liveWorkspace` 只用于当前会话读，不写入跨文档引用。
- AG1 只能完成同文档 + 当前 workspace 的显式规则；`typed tab`/`WorkspaceRef`/`VersionRef`
  的完整公开契约依赖 WP-12A（AG2），不得在 AG1 假装完成。

### 2.10 ID 分配、幂等与并发

- **分配接口只在后端**：web/viewer 不得生成/猜测 ID；客户端只能提交 `localKey`（请求内
  临时键，如 `"entity:new:0"`）和 `idKind`，由后端在提交事务内分配真实 ID。
- **preview 用 ephemeral ID**：preview/preflight 的 `IdPlan` 使用 `preview:` 前缀，明确
  `previewOnly:true`；不得持久化、不得发给下游作为引用。commit 重新分配真实 ID 并重验 plan。
- **幂等**：Phase B 先以 `opId?` + `localKey` 作为幂等键（若 AG4 尚未交付，则后端在一个
  operation group 内保持原子性，跨请求重试的完整幂等依赖 WP-10）。重复 `opId+localKey`
  返回同一 `stableId`，不得重复分配。
- **并发**：沿用现有写租约/ACL；写事务内重新校验 `baseVersionRef`/`planDigest`；不一致零写。
  AG4 的 `baseRevision` 未交付前，不得声称跨请求 stale-base 防护完整。
- **分配顺序**：先校验全部 `localKey`/kind/scope，再在同一事务内分配/写记录；任一失败回滚
  整组，不留下“半分配”ID。
- **ID 格式校验**：后端校验前缀/长度/字符集；不解析语义；客户端不得依赖格式做业务判断。

### 2.11 Preflight

#### 2.11.1 适用操作

- sketch `updateSketch`（删除/trim/extend/split/offset/mirror/pattern/use/intersection 等）；
- `deleteSketch`、`deleteFeature`、feature suppressed/reorder（依赖合法时）；
- region split/merge 的提交；
- copy/fork/import/restore 的映射/版本兼容检查；
- params preview/commit（字段/表达式/变量/公差/条件字段）。

#### 2.11.2 流程（零写）

```text
preflight(request):
  ctx = bindScope(request.baseVersionRef, request.workspaceRef)  // 只读
  validated = validateParams/fields(request.proposedParams)      // 纯函数
  shadow = applySketchDomainEdit(request.sketchDefinition, request.edit)
  regions = extractRegions(shadow, extractorVersion)             // 只读影子
  refs = resolveAll(request.dependentRefs, ctx.withShadow(shadow))
  idPlan = planIds(request.newEntities)                          // ephemeral, preview-only
  if validated.fail or any(ref not exactly-one resolved) or regions.fail:
     return { status:"fail", blockers, warnings, planDigest:null, idPlan:null }
  return {
     status:"pass",
     planDigest: hash(canonical(validated, regions, refs, idPlan, ctx)),
     idPlan,
     blockers:[],
     warnings,
     baseVersionRef: ctx.versionRef,
     preflightOnly: true
  }
```

- preflight 不打开写事务、不写 ledger、不分配真实 ID、不触发 rebuild/几何物化。
- `planDigest` 绑定 base version + 输入 + resolver/config；commit 必须携带同一 digest；base
  变化或 digest 不匹配 → 重新 plan 或拒绝，不得“照旧提交”。
- 失败报告必须逐引用给 `status/reason/ref/candidates?`；UI 可显示“重选”入口，但不得自动重选。
- 预检报告是否持久化：默认**不持久化**；如需审计，只写 `NamingOperationReceipt` 的摘要
  （不含几何/表达式明文），且 receipt 不参与解析。

#### 2.11.3 破坏性编辑规则

- 删除/覆盖被引用实体：preflight 必须解析所有 dependent refs；唯一且身份不变才允许写，
  否则 zero-write 并返回结构化报告。
- split/merge：必须显式给出 successor 计划；preflight 验证所有后继签名与 lineage 无环。
- 旧文档：preflight 只能读 legacy；若需要迁移才能继续，返回 `legacy-unresolved` 或
  `migration-required`，不得静默写。

### 2.12 Copy / Fork / Restore / Import

#### 2.12.1 通用映射

```ts
export interface IdRemap {
  mode: "copy" | "fork" | "import" | "restoreAsCopy";
  sourceDocumentToken?: string;
  sourceWorkspaceId?: string;
  /** source stableId → target stableId */
  map: Readonly<Record<string, StableId>>;
  mappingVersion: number;
}
```

- 目标文档生成新 `documentToken`；目标 workspace 生成新 `NamingLedger`；
- 每个 source record 在目标分配新 `stableId`，写 `origin`（copy/fork/import/derived）与
  `sourceStableId/sourceDocumentToken`；写 `NameLineageEdge(edgeKind="remap")` 或
  `ImportMapping`；
- 旧 source 引用不得在没有 scope 的情况下跨文档解析到 target；必须显式用映射或新 ID。
- 大批量复制允许一个逻辑 operation group 内多个物理事务（沿用 ADR-G0-10）；失败时目标
  文档不可见或整体 fault，不得留下可静默使用的半复制 ledger。

#### 2.12.2 Copy/Fork

- `copy`/`fork` 到新文档：全部 ID 重生成；保留 provenance/lineage 的 source 指针；
- `fork with history` 若 Hub 尚不支持（X-16），本设计不依赖它；在支持前只做内容副本语义；
- 复制 Part Studio 到同文档新 workspace：目标 workspace 新 ledger；source IDs 不跨 workspace
  复用；引用重写为目标 ID。

#### 2.12.3 Restore

| 形式 | ID | Tombstone | 说明 |
|---|---|---|---|
| in-place / 版本 restore（回到历史点） | 保留目标点已有 ID | 保留目标点 tombstone | 内部与被 pin 的外部引用不变；不把 restore 当成“重新分配” |
| restore-as-copy（恢复为新文档） | 全部重生成 | 按 copy 规则 | 新 documentToken；显式映射 |
| undo | 恢复原 ID/原目标 | 恢复操作前状态 | 与 in-place restore 一致；不进入内部 rebuild 的 undo 单元 |
| 跨 schema/version restore | 拒绝或生成 current head | 不产生 legacy head | 依赖 DocumentVersionGate；未知高版本 fail-closed |

- 版本 pin 必须精确；restore 后的引用若指向 restore 点之外的目标 → `stale(missing)`。
- restore 前必须只读探测 schema/version/config；不一致时拒绝，不得自动迁移/降级。
- `restore` 过程不分配新 ID；`restore-as-copy` 才分配。

#### 2.12.4 Import

- import 是 ordered history 中的 import feature；导入体分配平台 `BodyId`/`PartId`，`origin:
  "imported"`；
- 复用 `BisCore.ExternalSourceAspect` 记录 source scope/kind/identifier/version/checksum；
- `ImportMapping` 以规范化 `sourceKey`（scope+kind+identifier+source-local key 的 hash）→
  target `stableId`；re-import 先按 sourceKey 查映射：
  - 唯一且 checksum/version 兼容 → 显式 remap 到同一目标；
  - 无映射/多映射/checksum 变化 → 重新映射或 `ambiguous`/`stale`，不得按签名猜测；
- mesh 保持 `geometryKind:"mesh"`，不得伪装 BRep；
- import 不得早于 AG1 身份设施（WP-21 依赖 WP-02/04）；翻译在 job plane，不进 MS 事件循环。

### 2.13 迁移：旧 ID 与 dual-read

#### 2.13.1 旧引用来源

| 旧来源 | legacyKind | legacyKey 规范 | 迁移条件 | 失败结果 |
|---|---|---|---|---|
| 草图实体/约束局部 int | `sketchLocalInt` | `sketchId + ":" + localId` | 该 sketch revision 的实体/约束集合中 localId 唯一，且无破坏性变更 | `legacy-unresolved` + 重选 |
| 草图子实体 `{entity,part,index}` | `sketchSubRef` | canonical `{entity,part,index}` | 对应 `(SketchVertexId,role)` 唯一 | `legacy-unresolved` |
| region 面积下标 | `regionAreaIndex` | `sketchId + ":" + areaIndex + ":" + sketchRevision` | 在精确 sketchRevision + extractor 版本下，index→region 唯一且签名可校验 | `legacy-unresolved`；不得保留 index fallback |
| 裸 `{nodeId,entityId}` | `topologyNodeEntity` | `bodyKey + ":" + nodeId + ":" + entityId` | body+kind+persistentId 唯一解析到 1 个 face/edge | `stale(missing)`/`legacy-unresolved` |
| `BodyRef.bodyKey` (ECInstanceId) | `bodyEckey` | `bodyKey` | body 元素存在且能映射到唯一 `BodyId` | `legacy-unresolved` |
| `Feature.stableId` 1.0.2 缺省 | `featureStableId` | `featureId` | 唯一 FederationGuid/stableId 可回填 | `legacy-unresolved` |
| 旧变量整表 | `variableTableEntry` | `name + ":" + tableElementId` | OpLog/创建序能唯一推定 historyPosition，且无重排歧义 | `legacy-unresolved` + 人工复核 |
| 旧表达式 v1 | `expressionV1` | `ownerKind + ":" + ownerId + ":" + field` | 字段默认单位/量纲明确，v1 结果可复现 | 保持 v1 只读；不静默重解释 |
| 旧裸 number | `numberV1` | `ownerKind + ":" + ownerId + ":" + field` | 字段默认单位唯一 | 按字段默认单位只读解释 |
| 旧无公差 | `toleranceAbsent` | 尺寸 id | 视 `type:"default"` 或 absent（由字段规范定） | 不伪造 fit/deviation |

#### 2.13.2 dual-read 状态机

```text
legacyReadOnly
   │ 显式 migration / 首次 v2 写入该 scope
   ▼
migrating ──唯一映射成功──► current(v2)
   │
   ├──歧义/缺失──► legacyUnresolved（只读；要求重选）
   └──未知高版本──► unsupported（fail-closed）
```

- 读路径永远不自动迁移；只读旧文档保持 legacy。
- 唯一映射才迁移；否则 `legacy-unresolved` + 重选，不静默重选。
- 未知更高 schema/paramsVersion → `unsupported(schema-version)`；不得尝试降级/猜测。
- 迁移写 `LegacyNameMapping`，带 `evidenceHash`（源快照/签名）与 `migrationId`；同一迁移
  重复执行必须幂等。
- **不批量改写旧文档**（除非 Owner 批准的迁移方案 + 备份 + 回滚 + 时限例外）。

### 2.14 事务、undo 与审计（身份部分）

- 分配/tombstone/lineage 与设计变更在同一 `FeatureOp`/`BriefcaseTxns` 事务；preflight 在
  写事务之前；失败零写。
- 一个用户动作 = 一个 operation group；`applyFeatureOps` 组失败整组回滚（C7 语义）。
- undo 恢复操作前 ID/目标；随机 ID + 不回收 allocator 保证不复用；被撤回的分配不进入
  后续解析（记录不存在 → stale）。
- 内部迁移/rebuild/暖启动不进入用户 undo 栈；与 X-05/X-15 的既有边界一致。
- 审计：删除/split/merge/remap/import mapping/迁移/reject 写 `NamingOperationReceipt` +
  现有 OpLog/audit；记录 actor/opId/baseVersion/计数/错误码/digest，不记录几何/表达式明文。
- 日志不得含私有路径/密钥/native 证据/客户数据；ID 不透明。

---

## 3. 身份 DTO/IDL 形状

> 以下为 shared 公开契约草案（`additive`，JSON-safe；不使用 Date/Map/Set/class 实例）。
> 最终字段名/接口版本由 CCB 定；建议 `LubanFeatureRpcInterface` bump **1.88.0**（占位）。

### 3.1 Branded IDs

```ts
export type StableId = string & { readonly __stableIdBrand: unique symbol };
export type SketchId = StableId;
export type SketchEntityId = StableId;
export type SketchVertexId = StableId;
export type SketchCurveId = StableId;
export type SketchConstraintId = StableId;
export type SketchRegionId = StableId;
export type BodyId = StableId;
export type PartId = StableId;
export type BodySetId = StableId;
export type FeatureInstanceId = StableId;
export type OccurrenceId = StableId;
```

> 跨 RPC 仍是 string；branding 只做编译期防误用。

**命名冲突处理（重要）**：

- 现有 `BodyRef { bodyKey: string }`、`SketchRef`、`LubanTopologyId` 已被占用；新契约不能
  同名改形。Phase B 使用：
  - `BodyIdRef { scope; bodyId }`（新），`BodyRef` 保留 legacy `{bodyKey}`；
  - `SketchEntityRef`/`SketchVertexRef`（新），`SketchRef` 保留 legacy 局部寻址；
  - `TopologyRef`（新），`LubanTopologyId` 保留 legacy；
  - `FeatureInstanceRef`（新）。
- 新写字段必须用新类型；旧字段 dual-read。DOM/JSON 字段名可保留 `bodyRef` 等，但类型值
  带 `scope/bodyId` 判别；后端 zod 必须显式区分 legacy/new，不得静默把 `{bodyKey}` 当新引用。

### 3.2 Scope 与基础引用

```ts
export interface DocumentRef {
  /** 存储定位：Hub iModelId；StandaloneDb 可为空或本地 GUID */
  iModelId?: string;
  /** 身份根：文档命名空间 token；copy/fork/import 生成新 token */
  documentToken: string;
}

export interface WorkspaceRef {
  workspaceId: string;
  workspaceKind: "partStudio" | "variableStudio" | "assembly" | "drawing";
  /** 存储句柄，不是身份 */
  ledgerId?: string;
}

export interface VersionRef {
  kind: "pinned" | "liveWorkspace";
  changesetId?: string;
  changesetIndex?: number;
  namedVersionId?: string;
  /** liveWorkspace 专用；不得写入跨文档持久引用 */
  sessionId?: string;
  baseChangesetId?: string;
}

export interface ConfigContext {
  mode: "default" | "named";
  configId?: string;
  configRevision?: string;
}

export interface RefScope {
  documentRef: DocumentRef;
  workspaceRef: WorkspaceRef;
  versionRef: VersionRef;
  configContext: ConfigContext;
}

/** 只允许输入 DTO 使用；持久化前必须物化为完整 RefScope */
export interface InheritScope {
  kind: "inheritFromOwner";
}

export interface ScopedRef {
  scope: RefScope | InheritScope;
}

export interface PersistentTargetRef extends ScopedRef {
  stableId: StableId;
}
```

### 3.3 草图引用

```ts
export interface SketchEntityRef extends PersistentTargetRef {
  kind: "sketchEntity";
  sketchId: SketchId;
  entityId: SketchEntityId;
}

export interface SketchVertexRef extends PersistentTargetRef {
  kind: "sketchVertex";
  sketchId: SketchId;
  entityId: SketchEntityId;
  vertexId: SketchVertexId;
  role:
    | "start" | "end" | "center"
    | { vertex: number }
    | { controlPoint: number }
    | { fitPoint: number }
    | { handle: number };
}

export interface SketchConstraintRef extends PersistentTargetRef {
  kind: "sketchConstraint";
  sketchId: SketchId;
  constraintId: SketchConstraintId;
}

export interface RegionRef extends ScopedRef {
  kind: "region";
  sketchId: SketchId;
  /** 新写必填；只有 legacy DTO 可省略 */
  regionId: SketchRegionId;
  /** 仅 matcher/一致性校验；不得用于 ID 搜索 */
  signature?: string;
  /** 可选 revision 校验；缺省=继承 owner 的 sketchRevision */
  sketchRevision?: number;
  paramsVersion: number;
}

/** 只读 legacy；新写禁止 */
export interface LegacyRegionRef extends ScopedRef {
  kind: "legacyRegion";
  sketchId: SketchId;
  regionIndex?: number;
  signature?: string;
  sketchRevision?: number;
}
```

### 3.4 TopologyRef / Body / Part / Output / FeatureInstance / Occurrence / MateConnector

```ts
export interface TopologyRef extends ScopedRef {
  kind: "topology";
  bodyId: BodyId;
  topologyKind: "face" | "edge" | "vertex";
  persistentId: string;
  outputRef?: OutputRef;
  lastKnown?: TopologyHealth;
}

export interface TopologyHealth {
  validity: "valid" | "stale" | "ambiguous" | "unsupported";
  cardinality: "none" | "one" | "many";
}

export interface BodyIdRef extends ScopedRef {
  kind: "body";
  bodyId: BodyId;
}

export interface PartRef extends ScopedRef {
  kind: "part";
  partId: PartId;
}

export interface BodySetRef extends ScopedRef {
  kind: "bodySet";
  bodySetId: BodySetId;
}

export interface FeatureInstanceRef extends ScopedRef {
  kind: "featureInstance";
  featureInstanceId: FeatureInstanceId;
}

export interface FeatureInstancePathStep {
  featureInstanceId: FeatureInstanceId;
  /** 创建时分配；仅元数据，不是身份 */
  instanceIndex?: number;
}

export interface FeatureInstancePath {
  steps: readonly FeatureInstancePathStep[];
}

/** 设计记录投影；写命令仍是 FeatureOp（AG4 补 opId/baseRevision/receipt） */
export interface FeatureInstance {
  featureInstanceId: FeatureInstanceId;
  /** pattern/mirror 嵌套实例路径；非 pattern 实例可省略 */
  instancePath?: FeatureInstancePath;
  scope: RefScope;
  interfaceId: string;             // registry interfaceId（WP-06A）
  definitionVersion: number;
  paramsVersion: number;
  params: FeatureParamsV2 | Record<string, unknown>;
  queries?: Readonly<Record<string, QuerySpecRef>>;
  configContext: ConfigContext;
  suppressed: boolean;
  name?: string;
  historyPosition: number;
  fault?: { status: string; code: string; message: string };
}

export interface OutputRef extends ScopedRef {
  kind: "output";
  featureInstanceId: FeatureInstanceId;
  portId: string;
  outputRevision: number;
  bodySetId?: BodySetId;
  outputKind: OutputKind;
}

export type OutputKind =
  | "body" | "sheet" | "wire" | "curve" | "point"
  | "plane" | "mateConnector" | "composite";

export interface OccurrenceStep {
  occurrenceId: OccurrenceId;
  partId?: PartId;
}

export interface OccurrencePath {
  /** 从装配根到目标的稳定 occurrence 序列；不含数组下标 */
  steps: readonly OccurrenceStep[];
}

export interface OccurrenceRef extends ScopedRef {
  kind: "occurrence";
  path: OccurrencePath;
  target?: PersistentRef;
}

export interface MateConnectorRef extends ScopedRef {
  kind: "mateConnector";
  output: OutputRef;
  bodyId: BodyId;
  ownerQuery: QuerySpecRef;
  attachToQuery?: QuerySpecRef;
  lineage: MateConnectorLineage;
}

export interface MateConnectorLineage {
  originFeatureInstanceId: FeatureInstanceId;
  sourceOutputRef?: OutputRef;
}

/** QuerySpec 的序列化引用；执行/解析归 ADR-MAP-06，AG1 只冻结类型位置 */
export interface QuerySpecRef {
  queryVersion: number;
  query: unknown; // shared 的 QuerySpec 判别 union；此处避免循环依赖
}
```

### 3.5 PersistentRef 判别 union

```ts
export type PersistentRef =
  | SketchEntityRef
  | SketchVertexRef
  | SketchConstraintRef
  | RegionRef
  | TopologyRef
  | BodyIdRef
  | PartRef
  | BodySetRef
  | FeatureInstanceRef
  | OutputRef
  | OccurrenceRef
  | MateConnectorRef;
```

`ParamValue.kind:"reference"` 的 `value` 必须是该 union；不得接受裸字符串/局部 int。

### 3.6 NamingService / Resolver 接口

```ts
export interface ResolveContext {
  documentRef: DocumentRef;
  workspaceRef: WorkspaceRef;
  versionRef: VersionRef;
  configContext: ConfigContext;
  /** 读/预检/迁移；三种模式权限与副作用不同 */
  purpose: "read" | "preflight" | "migration";
  sessionId?: string;
  /** 预览/影子求值作用域；不是文档事务 */
  shadow?: {
    sketchRevision: number;
    regionSignatures: Readonly<Record<string, string>>;
  };
}

export interface ResolveDiagnostic {
  code: string;
  message: string;
  ref?: PersistentRef;
  details?: Readonly<Record<string, unknown>>;
}

export type ResolveResult<TTarget = ResolvedTarget> =
  | {
      status: "resolved";
      target: TTarget;
      viaLineage?: boolean;
      diagnostics: ResolveDiagnostic[];
    }
  | {
      status: "stale";
      reason: "missing" | "deleted" | "revision";
      diagnostics: ResolveDiagnostic[];
    }
  | {
      status: "ambiguous";
      reason: "signature-collision" | "lineage" | "multiple-candidates";
      candidateIds: readonly StableId[];
      diagnostics: ResolveDiagnostic[];
    }
  | {
      status: "unsupported";
      reason:
        | "reference-required" | "invalid-id"
        | "positional-reference" | "vertex-unsupported" | "kind-unsupported"
        | "schema-version" | "legacy-unresolved" | "missing-scope"
        | "head-fallback-denied";
      diagnostics: ResolveDiagnostic[];
    };

export interface ResolvedTarget {
  stableId: StableId;
  kind: string;
  scope: RefScope;
  /** 具体目标句柄：region/face/edge/vertex/body/part/output/featureInstance */
  storageKey?: string;
  revision?: number;
  signature?: string;
  topology?: {
    bodyId: BodyId;
    topologyKind: "face" | "edge" | "vertex";
    persistentId: string;
    cardinality: "none" | "one" | "many";
  };
}

export interface NamingReader {
  resolve(ref: PersistentRef, ctx: ResolveContext): ResolveResult;
  resolveMany(
    refs: readonly PersistentRef[],
    ctx: ResolveContext,
  ): readonly { ref: PersistentRef; result: ResolveResult }[];
}

/** 私有 backend 内部接口；不直接暴露为公共 RPC */
export interface NamingService extends NamingReader {
  allocate(request: AllocateRequest, txn: NamingTxn): AllocateResult;
  retire(request: RetireRequest, txn: NamingTxn): void;
  split(request: SplitRequest, txn: NamingTxn): SplitResult;
  merge(request: MergeRequest, txn: NamingTxn): void;
  remapForCopy(request: RemapRequest, txn: NamingTxn): IdRemap;
  recordLineage(edge: LineageEdgeInput, txn: NamingTxn): void;
  preflight(request: PreflightRequest): PreflightReport;
  migrateLegacy(request: LegacyMigrationRequest, txn: NamingTxn): MigrationReport;
}

/** 与现有 BriefcaseTxns/EditTxn 同一事务；不是第二套事务权威 */
export interface NamingTxn {
  /** 由 backend 适配；公开 DTO 不暴露底层句柄 */
  readonly operationId?: string;
}
```

### 3.7 分配/撤销/预检 DTO

```ts
export interface IdRequest {
  /** 请求内临时键，例如 "entity:new:0"；不是身份 */
  localKey: string;
  idKind:
    | "sketch" | "sketchEntity" | "sketchVertex" | "sketchCurve"
    | "sketchConstraint" | "sketchRegion" | "body" | "part" | "bodySet"
    | "featureInstance" | "occurrence";
  ownerKey?: string;
  origin?: "authored" | "copy" | "fork" | "import" | "pattern" | "derived" | "migrated";
  sourceStableId?: StableId;
}

export interface AllocateRequest {
  scope: RefScope;
  requests: readonly IdRequest[];
  /** AG4 前可空；有则用于幂等 */
  operationId?: string;
}

export interface AllocateResult {
  ids: readonly { localKey: string; stableId: StableId }[];
}

export interface RetireRequest {
  scope: RefScope;
  stableId: StableId;
  reason: "deleted" | "consumed" | "merged" | "split" | "workspaceDeleted" | "undoRetired";
  /** split/merge 显式 successor；delete/consume 为空 */
  successorIds?: readonly StableId[];
}

export interface SplitRequest {
  scope: RefScope;
  stableId: StableId;
  descendants: readonly IdRequest[];
}

export interface SplitResult {
  ids: readonly { localKey: string; stableId: StableId }[];
}

export interface MergeRequest {
  scope: RefScope;
  sourceIds: readonly StableId[];
  targetId: StableId;
  nextSignature?: string;
}

export interface RemapRequest {
  sourceScope: RefScope;
  targetScope: RefScope;
  mode: "copy" | "fork" | "import" | "restoreAsCopy";
  sourceIds?: readonly StableId[];
}

export interface PreflightRequest {
  scope: RefScope;
  operationKind:
    | "updateSketch" | "deleteSketch" | "updateFeature" | "deleteFeature"
    | "insertFeature" | "splitRegion" | "mergeRegion"
    | "copy" | "fork" | "import" | "restore" | "params";
  baseVersionRef: VersionRef;
  proposedParams?: unknown; // 由字段 spec 校验
  sketchEdit?: unknown;     // 由草图域适配器校验
  dependentRefs: readonly PersistentRef[];
}

export interface PreflightReport {
  status: "pass" | "fail";
  blockers: readonly {
    ref?: PersistentRef;
    code: NamingErrorCode | string;
    message: string;
    candidateIds?: readonly StableId[];
  }[];
  warnings: readonly { code: string; message: string }[];
  planDigest?: string;
  idPlan?: readonly { localKey: string; stableId: StableId; previewOnly: true }[];
  baseVersionRef: VersionRef;
}

export interface LineageEdgeInput {
  scope: RefScope;
  predecessorId: StableId;
  successorId: StableId;
  edgeKind: "split" | "merge" | "remap" | "inherit" | "delete" | "undoRetire";
  predecessorRecordRevision: number;
  successorRecordRevision: number;
  evidenceHash?: string;
  operationId?: string;
}

export interface LegacyMigrationRequest {
  scope: RefScope;
  /** 只迁移指定 legacyKind/key；空表示该 scope 的全部可唯一映射项 */
  legacyKinds?: readonly string[];
  mode: "dryRun" | "apply";
  /** 迁移前必须由调用方持有备份/checkpoint 证据 */
  backupEvidenceKey?: string;
}

export interface MigrationReport {
  status: "pass" | "fail" | "partial";
  migrationId: string;
  mappedCount: number;
  unresolvedCount: number;
  ambiguousCount: number;
  blockers: readonly { legacyKind: string; legacyKey: string; code: string }[];
  warnings: readonly { code: string; message: string }[];
}
```

### 3.8 错误码

命名/解析错误码（locale-neutral；web 映射 zh/en）：

```ts
export type NamingErrorCode =
  | "NAME_STALE_MISSING"
  | "NAME_STALE_DELETED"
  | "NAME_STALE_REVISION"
  | "NAME_AMBIGUOUS_SIGNATURE"
  | "NAME_AMBIGUOUS_LINEAGE"
  | "NAME_AMBIGUOUS_MULTIPLE"
  | "NAME_UNSUPPORTED_REFERENCE"
  | "NAME_INVALID_ID"
  | "NAME_UNSUPPORTED_POSITIONAL"
  | "NAME_UNSUPPORTED_VERTEX"
  | "NAME_UNSUPPORTED_KIND"
  | "NAME_UNSUPPORTED_SCHEMA"
  | "NAME_LEGACY_UNRESOLVED"
  | "NAME_MISSING_SCOPE"
  | "NAME_HEAD_FALLBACK_DENIED"
  | "NAME_DUPLICATE_ID"
  | "NAME_LINEAGE_CYCLE"
  | "NAME_RECORD_CORRUPT"
  | "NAME_PREFLIGHT_FAILED"
  | "NAME_PLAN_STALE"
  | "NAME_ALLOCATION_CONFLICT"
  | "NAME_WORKSPACE_DELETED"
  | "NAME_IMPORT_MAPPING_AMBIGUOUS";
```

- RPC 层建议 `{ ok:false, error:{ code, message, ref?, candidates?, details? } }`；
  解析结果本身仍用四态结构，不把 `stale/ambiguous` 折叠成通用异常。
- `message` 只作兼容/日志；UI 必须用 `code` + 结构化 details。

### 3.9 不变量与前置条件

**不变量（实现必须逐条测试）**

1. `stableId` 在 ledger 内唯一；同一 ID 不得指向两个 active 记录。
2. ID 一旦分配，绝不改分配给另一对象；tombstone 保留原 ID。
3. 同一记录 `recordRevision` 单调递增；lineage 边不可改写（append-only）。
4. split 的 successor ≥2；merge 的 targetId 必须在 sources 中；lineage 无环。
5. 解析结果失败时不含任何 target；成功时恰好 1 个 target。
6. `PartRef ≠ BodyRef`；composite part 有独立 PartId；mate connector 是 OutputRef+BodyId+query lineage。
7. `FeatureInstanceId` 创建时分配；`instanceIndex`/`creationOrdinal` 不参与身份。
8. 新写引用无局部 int/面积下标/裸 `{nodeId,entityId}`/ECInstanceId。
9. 跨文档/版本引用有完整 scope；无 head fallback。
10. 读 API 不分配/不迁移/不 rebuild；preflight 不写；commit 与 preflight 同 plan。
11. copy/fork/import 重生成 ID 并维护映射；restore in-place 保留；restore-as-copy 重生成。
12. 失败事务零写入；无半分配/半 tombstone/半 lineage。

**前置条件（每个写方法）**

- 有效写租约/ACL/会话；文档可写；schema/params version 受支持。
- ledger 存在且 `documentToken` 匹配；workspace 未删除。
- `baseVersionRef`/`planDigest` 与当前一致（有 preflight 时）。
- 所有请求 `localKey` 唯一；kind/scope 合法；owner 可解析。
- 旧文档需迁移时，迁移已显式完成；否则拒绝写。

---

## 4. 参数/单位/表达式/公差设计

### 4.1 统一代数与持久化策略

- `ParamValue` 是新写入的统一值代数；v2 feature/sketch params 使用它。
- 为控制迁移面，**不是**一次性把 21 类 params 全部改成 ParamValue：
  - v1 字段由 field-spec 适配器只读解释；
  - 新写入/被触碰的 feature/sketch 升级到 `paramsVersion:2`；
  - v2 内部所有数值/引用/查询/公差字段使用 ParamValue；boolean/enum/string 可用裸值
    （由 field spec 固定），也接受 ParamValue 包络。
- **paramsVersion 是特性/草图级**（推荐），不是逐字段版本；同一 feature/sketch 只用一个
  reader/writer，避免混合解释。
- 表达式文本是设计意图；`EvalResult` 是派生快照；失败显式 `ok:false`，不回退 0。
- 物化数值仍为缓存/冷重建输入；v2 持久化 `ParamValue` + `result` 快照 + `revision`；
  读取时若变量/参数 revision 不一致，必须显式重算或 fail-closed，不得静默复用旧快照。

#### 4.1.1 ParamValue（IDL）

```ts
export type ParamValue =
  | { kind: "number"; value: number; unit?: string; dimension?: Dimension }
  | { kind: "expression"; expr: ExprWithUnits; result: EvalResult }
  | { kind: "quantity"; value: Quantity }
  | { kind: "boolean"; value: boolean }
  | { kind: "enum"; value: string; enumId?: string }
  | { kind: "string"; value: string }
  | { kind: "reference"; value: PersistentRef }
  | { kind: "query"; value: QuerySpecRef }
  | { kind: "array"; items: readonly ParamValue[]; ordered: boolean }
  | { kind: "tolerance"; value: Tolerance };
```

- `kind:"number"` 只用于“字段默认单位”的裸数值输入/legacy 适配；新写带单位优先
  `quantity`，带设计意图优先 `expression`。
- `kind:"expression"` 必须同时带 `expr`（意图）与 `result`（派生快照）；`result.ok:false`
  是合法持久状态，不得回退 0。
- `kind:"reference"` 只接受 §3.5 的 `PersistentRef`；不得是局部 int/ECInstanceId/裸拓扑 id。
- `kind:"query"` 只接受 QuerySpecRef（ADR-MAP-06 的序列化 QuerySpec）；不得展开成静态集合。
- `kind:"tolerance"` 只接受 §4.6 的 `Tolerance`；不得与 solver/kernel tolerance 混用。
- `array` 的 `ordered` 必须显式；Loft 截面/Boundary U/V/pattern seed 等有序字段为 true。
- v2 参数中的 boolean/enum/string 允许裸值（由 FieldSpec 固定）；其余必须 ParamValue。

### 4.2 Quantity / Dimension / Unit

```ts
export interface Dimension {
  /** 只允许 length/angle；无量纲 = {} */
  readonly length?: number;
  readonly angle?: number;
}

export interface UnitInfo {
  symbol: string;            // 用户书写/显示单位
  canonicalSymbol: string;   // 规范单位
  dimension: Dimension;
  factorToBase: number;      // m 或 rad 或 1
  kind: "length" | "angle" | "unitless" | "other";
}

export interface Quantity {
  value: number;             // 有限
  unit: string;              // UnitSymbol；空/unitless 表示无量纲
  dimension: Dimension;
}

export type UnitResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: EvalError };

export interface FormatSpec {
  precision?: number;        // 显示精度；不参与求值
  displayUnit?: string;      // 显示单位；不改变 Quantity 规范值
}
```

规则：

- 长度/角度/无量纲；`+/-` 同量纲（先换算到同一单位）；`* /` 跟踪量纲幂；`^` 指数必须无量纲；
  `%` 同量纲。
- 结果必须无量纲或一次单位（power=1）；`3mm*3mm`、`1/3mm`、`3mm+2deg` 均结构化拒绝。
- 单位注册表复用 `@itwin/core-quantity`/BIS Units 的单位身份、换算、格式化；**不**把
  `@itwin/core-quantity` 的 `Parser` 当表达式 parser，**不**跨 RPC 传 `Quantity` class。
- 显示单位与规范单位分离；字段声明 `unit`/`dimension`/`defaultUnit`。
- 单位注册表适配器：

```ts
export interface UnitRegistry {
  resolve(symbol: string): UnitInfo | undefined;
  convert(quantity: Quantity, targetSymbol: string): UnitResult<Quantity>;
  format(quantity: Quantity, spec?: FormatSpec): string;
  dimensionOf(symbol: string): Dimension | undefined;
}
```

> 依赖位置开放项：推荐把薄适配器放 `shared`（`BasicUnitsProvider` sync provider），需登记
> shared → editor → viewer → web 构建顺序；若放两端各自适配，必须用同一 conformance 语料
> 证明无漂移（§8）。

### 4.3 表达式 AST 与求值器

#### 4.3.1 文法（v2）

```text
expression   := additive
additive     := multiplicative (("+" | "-") multiplicative)*
multiplicative := unary (("*" | "/" | "%") unary)*
unary        := ("+" | "-") unary | power
power        := primary ("^" unary)?          // 右结合
primary      := NUMBER [UNIT] | IDENT | CALL | "(" expression ")"
CALL         := IDENT "(" [expression ("," expression)*] ")"
NUMBER       := 十进制，可带指数（e/E）；拒绝十六进制/裸 .
UNIT         := 注册表已知单位符号
IDENT        := [A-Za-z_][A-Za-z0-9_]*（变量名；pi 为常量）
```

- 函数集：`ceil/floor/round/exp/sqrt/abs/max/min/log/log10`、`sin/cos/tan/asin/acos/atan`、
  `sinh/cosh/tanh`；常量 `pi`。
- 三角以度为单位：`sin(30)=0.5`；`sin(30deg)=0.5`；反三角返回度。
- 不 `eval`/`new Function`；纯函数、无 I/O、无时间/随机。
- 长度上限 1024、解析深度上限 64（与 v1 同）；超限 `syntax`。
- v2 支持幂/`%`/函数/单位后缀；v1 表达式保留 `parserVersion:1` reader，不得被 v2 静默重解释。

#### 4.3.2 AST

```ts
export type BuiltinFunctionName =
  | "ceil" | "floor" | "round" | "exp" | "sqrt" | "abs" | "max" | "min"
  | "log" | "log10" | "sin" | "cos" | "tan" | "asin" | "acos" | "atan"
  | "sinh" | "cosh" | "tanh";

export type ExprAst =
  | { type: "number"; value: number; unit?: string }
  | { type: "identifier"; name: string }
  | { type: "constant"; name: "pi" }
  | { type: "unary"; op: "+" | "-"; operand: ExprAst }
  | { type: "binary"; op: "+" | "-" | "*" | "/" | "^" | "%"; left: ExprAst; right: ExprAst }
  | { type: "call"; name: BuiltinFunctionName; args: readonly ExprAst[] };

export interface ExprWithUnits {
  /** 设计意图原文（持久） */
  text: string;
  parserVersion: 1 | 2;
  sourceHash: string;
  /** 字段声明的期望量纲；求值结果必须匹配 */
  expectedDimension: Dimension;
  /** 字段默认单位；仅用于展示与“纯数字输入”边界解释，不强制每个字面量 */
  defaultUnit?: string;
  /** AST 是派生；可重算，不要求在 params 中持久化 */
  ast?: ExprAst;
}
```

**字段边界规则（重要）**：

- 表达式内部：裸数字字面量是**无量纲**；`+/-` 要求同量纲；`width * 2` 合法（2 无量纲）。
- 整个表达式求值结果若为无量纲、而字段 `expectedDimension` 是 length/angle，则在**字段边界**
  按 `defaultUnit` 解释（例如字段里输入 `3 + 2` → 5mm）；这不是把 2 变成 2mm 参与乘法。
- 结果量纲与字段不符 → `dimensionMismatch`；不得回退 0/默认值。
- 字段默认单位：length=mm、angle=deg、number=unitless（可由 FieldSpec 覆盖）。

#### 4.3.3 求值算法（伪代码）

```text
evaluate(ast, ctx):
  number -> quantity(value, unit or unitless)
  identifier:
    if name == "pi" -> dimensionless PI
    row = ctx.resolve(name, ctx.historyPosition)   // 绝不搜索 future
    if row is queryVariable -> fail unsupportedType("queryVariableInNumericExpression")
    if row is Any -> fail unsupportedType("AnyIsNotNumeric")
    if row invalid -> propagate structured error + dependsOn
    return row.quantity
  unary -> negate
  binary:
    +,-: require same dimension; convert rhs to lhs unit; finite
    *,/: combine dimensions; reject unless result power 0 or 1; choose unit
    %: require same dimension; rhs != 0
    ^: exponent must be dimensionless; dimensional base only exponent 0/1
  call:
    arity/domain check; trig degrees; inverse trig degrees;
    log/log10/sqrt/exp dimensionless; abs/ceil/floor/round preserve unit;
    min/max same dimension
  final:
    finite check; dimension support check;
    if result unitless and field.expectedDimension != dimensionless:
       attach defaultUnit (field boundary)
    if result dimension != expected -> dimensionMismatch
```

### 4.4 EvalResult / 错误

```ts
export type EvalValidity = "valid" | "invalid" | "stale";

export type EvalResult =
  | {
      ok: true;
      value: Quantity;
      validity: "valid";
      dependsOn: readonly string[];
      revision: string;
      warnings?: readonly EvalWarning[];
    }
  | {
      ok: false;
      error: EvalError;
      validity: "invalid" | "stale";
      dependsOn: readonly string[];
      revision: string;
    };

export interface EvalError {
  code: ParamErrorCode;
  message: string;
  position?: number;
  detail?: EvalErrorDetail;
  attributedVariable?: string;
  referenceChain?: readonly string[];
}

/** locale-neutral、可序列化；具体 kind 是 §B 的细分（invalidChar{char} 等） */
export type EvalErrorDetail =
  | { kind: "invalidChar"; char: string }
  | { kind: "invalidNumber" }
  | { kind: "invalidVariableRef" }
  | { kind: "unknownVariable"; name: string }
  | { kind: "duplicateName"; name: string }
  | { kind: "cycle"; chain: readonly string[] }
  | { kind: "invalidName"; name: string }
  | { kind: "dimensionMismatch"; leftDimension: string; rightDimension: string }
  | { kind: "unsupportedUnitPower"; dimensionLabel: string }
  | { kind: "unknownUnit"; unit: string }
  | { kind: "functionArity"; function: string; expected: number | string; actual: number }
  | { kind: "functionDomain"; function: string }
  | { kind: "invalidTolerance"; field: string; reason: string }
  | { kind: "nonFinite"; operation?: string }
  | { kind: "staleSnapshot"; reason: string }
  | { kind: "unknownField"; field: string }
  | Readonly<Record<string, unknown>>;

export type ParamErrorCode =
  | "empty" | "syntax" | "invalidNumber" | "invalidChar" | "invalidVariableRef"
  | "trailingCharacter" | "unexpectedToken" | "unexpectedEnd" | "missingRightParen"
  | "depthLimit" | "lengthLimit" | "invalidName"
  | "unknownVariable" | "cycle" | "duplicateName" | "variableNotFinite"
  | "queryVariableCycle" | "invalidQuery" | "unsupportedType"
  | "unknownQueryVariable" | "staleCompiledQueryVariable" | "staleQueryVariableDependency"
  | "nonFinite" | "divisionByZero" | "literalOutOfRange" | "resultNotFinite"
  | "unknownUnit" | "dimensionMismatch" | "unsupportedUnitPower" | "invalidTrigConvention"
  | "unknownFunction" | "arityMismatch" | "functionDomain"
  | "invalidSnapshot" | "explicitRevisionRequired" | "snapshotRewrite"
  | "invalidTolerance" | "toleranceNotApplicable" | "unsupportedDimensionKind"
  | "modelingToleranceInSolver" | "solverToleranceInModeling"
  | "toleranceSemanticsMismatch" | "invalidSolverTolerance"
  | "invalidField" | "unknownField" | "conditionalRequired" | "mutexViolation"
  | "missingFieldUnit" | "fieldDimensionMismatch"
  | "PARAMS_VERSION_UNSUPPORTED" | "SCHEMA_VERSION_UNSUPPORTED" | "legacyUnresolved";

export type EvalWarning =
  | { code: "unitConverted"; from: string; to: string }
  | { code: "implicitFieldUnit"; unit: string };
```

- `ok:false` 不得带 `value`；`numericValueOrNull` 返回 null，绝不 0。
- `EvalResult.revision` 是 `EvalKey.revision` 的 canonical digest（不是裸 changesetId）；
  用于 stale 比较与审计，不参与身份。
- `validity:"stale"` 用于快照 revision/变量解析过期；必须显式重算。
- `dependsOn` 是变量/查询变量名闭包（不含 `pi`）；用于 dirty closure/cache key，不得全表序列化。
- v1 `ExpressionFailure` 保留导出；v2 `EvalError` 通过适配器映射 code/message/detail。

### 4.5 变量与查询变量（history 行）

```ts
export interface VariableRowBase {
  id: string;                 // 行身份；历史行不复用
  name: string;               // [A-Za-z_][A-Za-z0-9_]*，大小写敏感
  historyPosition: number;    // 0..N；位置影响可见性
  paramsVersion: number;
  description?: string;
  provenance:
    | { kind: "partStudio" }
    | { kind: "variableStudio"; documentRef: DocumentRef; versionRef: VersionRef }
    | { kind: "measured"; source: MeasuredSourceRef }
    | { kind: "csv"; sourceName: string; versionRef: VersionRef };
}

export interface VariableRow extends VariableRowBase {
  kind: "variable";
  type: "length" | "angle" | "number" | "any";
  expression: ExprWithUnits;
  /** 求值缓存；派生，不是事实 */
  lastResult?: EvalResult;
}

export interface QueryVariableRow extends VariableRowBase {
  kind: "queryVariable";
  query: QuerySpecRef;
  lastResolution?: QueryResolutionSnapshot;
}

export interface MeasuredSourceRef {
  outputRef?: OutputRef;
  topologyRef?: TopologyRef;
  measuredKind: "length" | "angle" | "number" | "other";
}

export interface QueryResolutionSnapshot {
  revision: string;
  paramsVersion: number;
  refs: readonly PersistentRef[];
  digest: string;
}
```

规则：

- **可见性**：`row.historyPosition <= ownerHistoryPosition`；引用绝不搜索 future；未知引用
  `unknownVariable`，带 `futureSearch:false`。
- **同位置可见性**：harness 参考模型采用“同 `historyPosition` 行互相可见”，用于表达/拒绝
  同层循环；ADR 未冻结。**Phase B 设计按“互相可见”实现**，并在 WP-06B 由 Owner 书面冻结
  （§8）。若改为“严格更早”，同位置引用应 `unknownVariable`，不得两套语义并存。
- **命名空间**：numeric 与 query variable 共享可见名空间；可见重复名 → `duplicateName`。
- **名称文法**：`[A-Za-z_][A-Za-z0-9_]*`；非法 → `invalidName`（不是 syntax）。
- **循环**：确定性链（如 `A→B→A`）；query variable 循环单独 `queryVariableCycle`。
- **Any**：`unsupportedType/AnyIsNotNumeric` fail-closed，不按 number 求值（§8）。
- **measured/CSV/Variable Studio**：行带版本 pin/来源；measured 失效 → 行 stale，依赖方失败。
- **查询变量**：命名的 QuerySpec；`literal/union/intersect/subtract/variable` 最小代数；
  union 去重保序；下游绑定变量名，不展开静态集合；编译快照带 `sourceRevision/paramsVersion`，
  不一致 → `staleCompiledQueryVariable`/`staleQueryVariableDependency`。
- **整表更新**：v1 `updateVariables` 保留为 legacy 适配；v2 推荐 `updateVariableTable`
  携带显式行 ID/historyPosition/tombstone + `baseRevision`，后端 diff 成行级写；不把“无位置
  整表”当成新的事实模型。行级 RPC/多 RPC 形态最终由 WP-08/WP-10 评审。

### 4.6 Tolerance（全平台唯一 DTO）

```ts
export type TolerancePrecision = number | "workspace";

export type Tolerance =
  | { precision: TolerancePrecision; type: "default" | "none" | "basic" }
  | { precision: TolerancePrecision; type: "min" | "max" }
  | { precision: TolerancePrecision; type: "symmetrical"; deviation: Quantity }
  | { precision: TolerancePrecision; type: "deviation"; upper: Quantity; lower: Quantity }
  | { precision: TolerancePrecision; type: "limits"; upper: Quantity; lower: Quantity }
  | {
      precision: TolerancePrecision;
      type: "fit" | "fitWithTolerance" | "fitToleranceOnly";
      standard: "ANSI" | "ISO";
      fitType: "userDefined" | "clearance" | "transition" | "interference";
      holeClass?: string;
      shaftClass?: string;
      deviation?: Quantity;
      upper?: Quantity;
      lower?: Quantity;
    };
```

条件矩阵（Phase B 设计采用 harness 的严格解释；需 WP-06B 冻结）：

| type | 必填 | 禁止 | 其他 |
|---|---|---|---|
| default/none/basic/min/max | precision | 数值/class 字段 | 无默认数值 |
| symmetrical | deviation(Quantity) | upper/lower | deviation 可显式 0 |
| deviation | upper+lower | deviation | 不带 ordering 约束 |
| limits | upper+lower | deviation | lower ≤ upper |
| fit | standard, fitType | deviation/upper/lower | userDefined 需 hole 或 shaft；其他 fitType 需 hole+shaft |
| fitWithTolerance | standard, fitType, 数值公差（deviation 或 upper+lower） | — | userDefined 需 hole 或 shaft；其他需 hole+shaft |
| fitToleranceOnly | standard, fitType, 数值公差 | hole/shaft | 只带公差，不带 class |

> 类型层面沿用 ADR-MAP-04 的 fit 家族分组；**运行时必须按上表逐字段校验**，不得因为
> TypeScript 字段 optional 就跳过条件必填/互斥。更严格的判别 union 可在 WP-06E 实现评审时
> 拆分，但不得改变矩阵语义。

- `precision`：0..6 或 `"workspace"`；`"workspace"` 的持久位置另定（§8）。
- `deviation/upper/lower` 必须是 length/angle `Quantity`，不是裸 number；bare number →
  `invalidTolerance(field=..., reason=quantityRequired)`；缺字段不得默认 0。
- 适用性：`sketch-linear-dimension`、`sketch-angular-dimension`、`drawing-dimension`、
  `pmi-dimension` 为 true；`single-line-distance`、`arc-length` 为 false；未知 dimensionKind
  → `unsupportedDimensionKind`。草图不适用项拒收；drawing/PMI 只共享 DTO，不在 AG1 实现。
- 与 solver/kernel 容差分离：`modelingToleranceDigest`（建模公差摘要）与
  `solverLengthTolerance`/`solverAngleTolerance`/`kernelTolerance` 分字段；双方互相拒绝
  （`modelingToleranceInSolver`/`solverToleranceInModeling`）。

### 4.7 字段元数据与校验

```ts
export type InputKind = "selection" | "keyboard" | "toggle" | "list" | "readonlyText";
export type ValueKind =
  | "length" | "angle" | "number" | "boolean" | "enum" | "string"
  | "reference" | "query" | "array" | "tolerance" | "json";

export interface FieldSpec {
  name: string;
  label: string;
  inputKind: InputKind;
  valueKind: ValueKind;
  unit?: string;
  dimension?: Dimension;
  defaultUnit?: string;
  selectionFilter?: SelectionFilterSpec;
  min?: Quantity;
  max?: Quantity;
  ordered?: boolean;
  propagation?: PropagationSpec;
  default?: ParamValue;
  defaultSource:
    | "doc-explicit" | "doc-implied" | "live-required" | "needs-review" | "workspace";
  conditional?: readonly FieldCondition[];
  mutex?: readonly (readonly string[])[];
  tolerance?: {
    applicable: boolean;
    dimensionKind?:
      | "sketch-linear-dimension" | "sketch-angular-dimension"
      | "drawing-dimension" | "pmi-dimension"
      | "single-line-distance" | "arc-length";
  };
  /** v2 默认 strict；旧 v1 表单仍可宽松 */
  unknownKeyPolicy: "reject" | "ignore";
}

export interface FieldCondition {
  /** 简单路径条件；例如 { field:"endBound", op:"eq", value:"blind" } */
  field: string;
  op: "eq" | "ne" | "in" | "truthy";
  value?: unknown;
  effect: "required" | "visible" | "enabled";
  messageCode?: string;
}

/** 选择字段过滤器；完整 SelectionSpec 归 ADR-MAP-06/WP-06C */
export interface SelectionFilterSpec {
  kinds: readonly string[];
  min?: number;
  max?: number;
  ordered?: boolean;
  propagation?: PropagationSpec;
}

export interface PropagationSpec {
  strategy: "none" | "tangent" | "feature" | "pattern";
  options?: Readonly<Record<string, unknown>>;
}
```

校验顺序（任何一步失败 → 零写）：

1. 未知键策略（v2 reject；在 zod 之前对 raw object 断言，避免 16/21 strip 掩盖）；
2. 判别 union/discriminator（Extrude 端型/Draft 模式/Plane 类型/Transform 方法）；
3. 条件必填/可见/互斥；
4. 类型/单位/量纲；
5. 表达式求值（v2 shared；变量/查询变量/Any）；
6. 字段边界单位解释；
7. 域约束（>0 / 角度域 / min/max / ordered / count 上限）；
8. 物化后复验（嵌套/跨字段规则，如沉头直径 > 主孔径）；
9. `Tolerance` 条件/适用性；
10. `paramsVersion`/schema 门。

`FeatureFormField` v1 保留；v2 `FeatureFormModel` 增加 `fields: FieldSpec[]`、`formVersion`、
`paramsVersion`、`defaultsEvidence`。旧后端/旧 web 不识别 v2 时由版本门拒绝写，不能静默 strip。

### 4.8 paramsVersion 与 Feature/Sketch 集成

```ts
export interface FeatureParamsV2 {
  paramsVersion: 2;
  fields: Readonly<Record<string, ParamValue | boolean | string | number | null>>;
}

export interface SketchParamsV2 {
  paramsVersion: 2;
  plane: SketchPlaneDto;                       // 沿用现有 shared DTO
  entities: readonly SketchEntityDtoV2[];      // WP-02A 定义 13 类实体
  constraints: readonly SketchConstraintDtoV2[]; // WP-02A binding/provenance
  externalRefs?: readonly SketchExternalReferenceDtoV2[]; // TopologyRef v2
  regions?: readonly SketchRegionDtoV2[];      // regionId/signature/identityState
  variables?: readonly string[];               // 变量引用名；变量行本体在 history
}
```

规则：

- `paramsVersion` 加在 `FeatureTreeEntry`/`SketchDto`/`FeatureOp`（optional，1/2）；
- **两个层级要区分**：`LubanDocumentVersion.paramsVersion` 是文档契约代际；Feature/Sketch
  `paramsVersion` 是行级形态。两者都进 cache key；任一未知高版本都 fail-closed；
- 新写 `2`；reader 支持 1/2；未知高 → `PARAMS_VERSION_UNSUPPORTED` fail-closed；
- v2 数值/引用/查询/公差字段必须 `ParamValue`；boolean/enum/string 可裸值；
- v2 结构键（targetBody/port/sketch/axis/face refs）不可通过 `updateParams` 翻转（沿用现有
  结构键拒绝语义）；
- `FeatureOp` v2 目标字段（opId/baseRevision/idempotency/actor/config/receipt）归 AG4；
  Phase B 只预留，不宣称已交付；
- `paramsVersion` 与 `definitionVersion` 同时进 cache/eval key；
- 未冻结 manifest/schema/ports 前，不得把 v2 字段写成“已冻结”。

### 4.9 Eval/Cache Key

```ts
export interface EvalKey {
  /** 文档/会话 revision；AG1 可为 changeset + session；AG4 加 journalSeq/branchId */
  revision: {
    changesetId: string;
    journalSeq?: number;
    sessionId?: string;
    branchId?: string;
  };
  paramsVersion: number;
  definitionVersion: number;
  /** 变量可见性作用域；相同表达式在不同位置可能解析到不同变量行 */
  historyPosition: number;
  configDigest: string;
  expressionDigest: string;
  variableResolutionDigest: string;
  queryResolutionDigest: string;
  featureInstanceId?: FeatureInstanceId;
  outputPort?: string;
  /** 必须分字段；不得有未限定的 tolerance */
  modelingToleranceDigest?: string;
  solverLengthTolerance?: ConvergenceTolerance;
  solverAngleTolerance?: ConvergenceTolerance;
  kernelTolerance?: ConvergenceTolerance;
  kernel: { id: string; version: string; seed?: string };
  solver: { id: string; version: string; seed?: string };
}

export interface ConvergenceTolerance {
  kind: "solverLengthTolerance" | "solverAngleTolerance" | "kernelTolerance";
  value: number;
  unit: "mm" | "deg";
}
```

- key 用 canonical JSON（排序键、无 undefined、无 Map/Set）+ SHA-256；不含全量变量表，
  只含依赖闭包/digest。
- `modelingToleranceDigest` 只来自合法 `Tolerance`；solver/kernel 字段只来自 convergence
  tolerance；互相拒绝。
- 任一组件变化 → 新 key；per-key eviction/GC 沿用现有缓存；不得跨 config/revision 复用。
- EvalResult 的 `revision` 必须与 key 的 revision 一致；否则 `stale`，显式重算。

### 4.10 迁移：v1 纯算术/整表变量

#### 4.10.1 表达式

- v1 表达式（`parserVersion:1`）只支持 `+ - * /`、括号、一元、`#var`；固定 mm/度语义。
- 读取时用 v1 reader 原样求值；不得用 v2 parser 重新解释（例如 v1 中 `%` 是语法错误）。
- 显式迁移到 v2：
  - 字段默认单位/量纲必须已知；
  - 文本可被 v2 解析且结果与 v1 在容差内一致才迁移；
  - 否则保持 v1 只读并登记 `legacy-unresolved`/migration warning；
  - 迁移不静默改变 `sin/cos` 等的解释。
- 旧裸 `number`：按字段默认单位包成 `Quantity`（只读/新写时），不做全表改写。
- 旧 `*Expression?` + 物化数值：迁移成 `ParamValue{kind:"expression", expr, result}`；
  物化数值作为 `result` 快照；变量变化时后端重算。

#### 4.10.2 变量整表

- 旧 `VariableDto` 表按存储顺序/OpLog 唯一推定 `historyPosition`；无法唯一 → 迁移失败，
  保留旧表只读并返回 `legacy-unresolved`。
- 旧表名唯一，迁移为 history 行后仍唯一；`id` 可保留旧 id 作为行 id（若全局唯一），否则
  分配新的行 ID。
- 旧 `type:"any"` 保持 unsupported/只读（§8）。
- 迁移是显式动作，带 `migrationId`/report/backup；不回滚 schema，不声称可无损退回整表。
- 新写使用 v2 行；v1 `updateVariables` 仅 legacy 读取/迁移前使用。

#### 4.10.3 公差

- 旧字段无 `Tolerance` → `type:"default"` 或 absent（由字段规范定）；不伪造 fit。
- 旧草图尺寸不得自动加公差；drawing/PMI 未来消费同一 DTO。

### 4.11 参数事务/预检/安全

- preview/commit 共用 `validateFieldPlan`；preview 零写；commit 同 plan digest。
- 表达式/单位/公差/条件字段在 plan 阶段校验；任何错误整批零变更。
- `updateVariables`/`updateSketch`/参数写入走 `BriefcaseTxns`/`saveChanges`；组失败回滚。
- 求值器禁 `eval`/`Function`；长度 1024/深度 64；错误结构化、无路径/密钥/几何细节。
- 变量/公差变更进入 OpLog/audit；measured 数据来源纳入审计。
- `Tolerance` 只作建模/标注；不得传入 solver/kernel；solver/kernel tolerance 不得进入
  `modelingToleranceDigest`。

---

## 5. 共享契约落点与现有代码的兼容

### 5.1 shared 包新增/扩展（设计草案）

| 文件/区域（公开路径） | 变更 | 兼容策略 |
|---|---|---|
| `luban-cad/packages/shared/src/identity/*` | 新增 ID/RefScope/PersistentRef/ResolveResult/NamingReader/错误码 | 纯类型 + 纯函数；无 backend 依赖 |
| `luban-cad/packages/shared/src/params/*` | 新增 ParamValue/Quantity/Dimension/ExprWithUnits/EvalResult/Tolerance/FieldSpec | 序列化 DTO；不 import 私有实现 |
| `luban-cad/packages/shared/src/expressions/expression-evaluator.ts` | 保留 v1；新增 v2 模块（`expression-v2.ts`/`units.ts`/`tolerance.ts`） | v1 API 逐字兼容；v2 additive |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 加 optional `paramsVersion`、v2 refs/regions/bodyId 字段；`interfaceVersion` bump（建议 1.88.0 占位） | additive；旧字段保留；版本门 |
| `luban-cad/packages/shared/src/index.ts` | 导出新 DTO/错误码 | additive |
| `luban-cad/apps/web/src/modules/part-studio/internal/feature-expression-field.ts` | 消费 v2 evaluator/单位/字段 spec | v1 表单 fallback |
| `luban-cad/apps/web/src/modules/part-studio/components/VariablesDialog.tsx` | history 行/查询变量展示；v1 只读 | 不建第二套输入状态机 |
| `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx` | `bodyId` 优先、`bodyKey` fallback；失效态 | 显示投影 |
| `luban-cad/packages/viewer/src/viewport/decorations/*` | 失效/引用状态显示（可选） | 装饰件不持身份事实 |

**其他包/层的预期**：

| 包/层 | 预期 | 原因 |
|---|---|---|
| `luban-cad/packages/editor` | 不改工具生命周期/事务；只消费 shared 新类型 | 标准 `EditTools`/`basicManipulationIpc` 不变 |
| `luban-cad/packages/viewer` | 只做投影/失效态显示 | 装饰件不参与拾取/持久化 |
| `luban-cad/apps/web` | v2 表达式字段、变量 history 行、`bodyId` 优先、引用失效提示 | 不建第二套输入/选择状态机 |
| `itwinjs-core` | 预期无源码改动；消费 BIS/EC/quantity 公开 API | 若发现必须修改，另立 fork 记录/ADR，不在本文 |
| `imodel-native` | 预期无改动；不新增 native 接口 | 拓扑 persistentId 由 backend adapter 产；公开仓不写 native 证据 |
| `imodelhub-services` | 无 schema/REST 变化；params 仍 opaque JSON | 版本/checkpoint 语义复用 |
| `webhook-agent` | 无改动 | baseline/发布不消费身份/参数内部结构 |

### 5.2 私有 backend（仓外）职责

- 命名服务、ledger/schema、resolver、preflight、迁移、ID 映射；
- 参数权威求值/物化、变量 history 行、tolerance 持久化、字段校验、cache key；
- topology persistent id 适配器、body/part/output/feature instance 生命周期；
- 审计/OpLog、写租约/ACL/限流；
- 私有测试：StandaloneDb/契约/全量/真栈。

> 公开仓不写私有路径/类实现/字段级证据；最终 schema 类名/索引/resolver 在私有 schema review
> 与实现 PR 中评审，本文只给语义/结构。

### 5.3 名称冲突与兼容清单

| 现有符号 | 新符号 | 规则 |
|---|---|---|
| `BodyRef{bodyKey}` | `BodyIdRef{scope,bodyId}` | 旧字段 dual-read；新写 `BodyIdRef`；不得同名改形 |
| `SketchRef`（局部 int/子元素） | `SketchEntityRef`/`SketchVertexRef` | 旧 `SketchRef` 只读；新写持久引用 |
| `LubanTopologyId{nodeId,entityId}` | `TopologyRef{...}` | 旧字段仅 legacy；新写禁止 |
| `FeatureTreeEntry.stableId?` | `FeatureInstanceId` | 旧 stableId 读回退；新写分配 instance record |
| `SketchRegionDto` 无 ID | `SketchRegionDtoV2.regionId` | additive 字段；新写必填 |
| `VariableDto` | `VariableRow` | v1 `getVariables` 返回旧形；v2 行读/写另接口或扩展 |
| `FeatureFormField` | `FieldSpec` | v1 表单保留；v2 `formVersion` |

### 5.4 版本握手与 strict/zod 风险

- `shared` `strict:false`（X-11）与 backend zod 16/21 strip 未知键是已知风险：
  - v2 写入必须由**文档版本门 + 特性 paramsVersion** 双门拒绝旧 backend；不能依赖未知键
    被忽略；
  - v2 raw params 在 zod 前做 `assertNoUnknownKeys`；
  - 新字段必须显式出现在 v2 schema/白名单中，不得依赖“被 strip 也不报错”；
  - 运行时 capability handshake（建议 v2 支持位 + naming schema 版本）在实现 PR 评审；
  - 旧客户端/旧后端只读兼容；新写要求新后端；shared → backend → web 同批发布。
- 接口版本 bump、`contract-freeze.json`/冻结矩阵更新、双端 PR 是实现门；本文不更新版本。

---

## 6. 事务、undo、preflight 边界与 expected write set

### 6.1 统一 validate → plan

```text
apply(op):
  gate = checkDocumentVersion + paramsVersion + writeLease + ACL
  if gate.fail -> reject zero-write
  plan = buildPlan(op)                  // pure: fields, refs, idPlan, queryResolution
  if plan.fail -> reject zero-write (structured)
  begin BriefcaseTxns / operation group
  try:
     resolve real ids / write naming records / write params / write feature/sketch/body
     recheck baseVersion + planDigest + lease
     commit
     emit OpLog + receipt
  catch:
     rollback entire group -> zero-write
```

- preview/commit 用同一 `buildPlan`；preview 只做影子求值/零写；commit 必须携带 preview 的
  `planDigest` 或重新 plan。
- 组失败不得留下半写：ID 分配、tombstone、lineage、params、几何写回同事务/同 group。
- 用户可见 undo 单位 = 一次 accept/cancel 或一个 operation group；内部 rebuild/migration/
  warm-up 不进入用户栈（X-05/X-15 仍开放，不新申请例外）。

### 6.2 Expected write set / changeset 边界

> “changeset”在 iModel 是 push 边界；下表是**逻辑写集**。一个用户动作可以跨多个物理事务
> （ADR-G0-10/ADR-G2-08），但必须共用一个 operation group/receipt；失败零部分修改。
> 表中 N/M 等计数由实现/测试运行时生成，**不作为本文硬编码基线**；发布证据必须来自实际
> StandaloneDb/真栈运行。

| 操作 | 设计记录写集 | 命名写集 | 派生/缓存 | undo 单位 |
|---|---|---|---|---|
| `insertSketch` | Sketch 元素（params v2）、plane/entities/constraints/externalRefs | 新 sketch + N entity/vertex/curve/constraint/region records；allocator state；receipt | region/signature 派生；solved cache | 1 组 |
| `updateSketch` | Sketch params 更新 | 新实体 records；删除 tombstone；split/merge lineage；受影响 ref 的 revision；receipt | 重 extract/求解；cache invalidation | 1 组 |
| `insertFeature`（extrude 等） | Feature 元素、params v2；body/solid 写回 | FeatureInstance/Output/Body/Part records（bodySet 可选）；lineage（new/modify/consume）；receipt | geometry/artifact、topology id-map、cache | 1 组 |
| `updateParams` | feature params 更新；materialized values | 若结构输出不变：身份不变；若 body 生命周期变化：tombstone/split/consume + 新 ID | rebuild 派生、output revision、cache key | 1 组 |
| `deleteFeature` | feature 删除/软删；body 状态 | FeatureInstance/Output/Body/Part tombstone/consume；lineage；receipt | artifact 保留/标记 fault；cache evict | 1 组 |
| `deleteSketch` | sketch 删除/软删 | sketch + 子 records tombstone；dependent refs preflight | 下游 fail-closed | 1 组 |
| `applyFeatureOps` | 组内逐项写集 | 组内逐项命名写集 | 组级 receipt | 1 组；失败整组回滚 |
| `copy/fork` | 目标文档/workspace 全部设计记录 | 新 `DocumentIdentity`/ledger；全部 IDs 重生成；`IdRemap`/lineage；receipt | 可重建 artifact | 逻辑组（可多物理事务） |
| `import` | import feature/leaf + imported body | 新 Body/Part/Output IDs；`ImportMapping`；`ExternalSourceAspect` | job-plane artifact | 逻辑组；job 不在 MS 事件循环 |
| `restore` in-place | 回到目标 changeset | 保留目标 ID/tombstone；不分配 | 读只读版本 | 版本操作，不是用户 undo |
| `restore-as-copy` | 新文档设计记录 | 新 token/ledger/IDs + mapping | 可重建 | 逻辑组 |
| `updateVariables` v1 | 变量元素整表 | 无命名记录（旧表） | 全量重算 | 1 组；legacy |
| `updateVariableTable` v2 | 变量 history 行 | 行 ID/位置/tombstone；`VariableRow` | dirty closure/eval key | 1 组 |
| `migrateDocumentVersion` | 版本/ledger/legacy mapping | 显式迁移记录 | 迁移报告 | 维护事务，不进用户 undo |

### 6.3 失败原子性与可消费性

- 事务失败：零部分修改；不得 `ok:true` 掩盖 fault。
- 求值失败：保留 last-healthy 显示投影可选，但 output/params 必须 `fault/stale` 并阻断
  BOM/导出/装配/AI。
- `OpResult.partial` 只作求值诊断；除非显式 savepoint commit 且标记 partial，否则不持久、
  不被当 valid。
- preflight 失败零写；commit 失败零部分修改；undo 恢复原状态。
- 读 API 不得隐式初始化/写/rebuild；懒初始化若不可避免，必须与用户写事务分离并审计。

### 6.4 安全/审计触点

| 触点 | 要求 |
|---|---|
| 写租约/ACL | 所有 naming/params 写入口沿用现有 lease/ACL/限流；无新旁路 |
| resolver | 服务端写前执行；客户端结果不可信；read 模式拒绝写 |
| 审计 | 删除/split/merge/remap/import/migration/reject 写 receipt/OpLog；actor/opId/baseVersion |
| 日志 | 无私有路径/密钥/native 证据/客户数据；错误只带 code/结构 details |
| 表达式 | 禁 eval/Function；长度/深度/变量数上限；无网络/IO |
| Tolerance | 类型/运行时双重隔离；不得作为 solver/kernel 输入 |
| Agent | 与人类同 envelope/权限；批量逐项报告；破坏性操作 HITL；不伪造成功 |
| ID | 不透明；不在 URL/日志中编码几何/路径含义；跨文档无 scope 拒绝 |

### 6.5 版本/restore 兼容

- 1.0.2/1.0.3 文档：只读/显式迁移；unknown high fail-closed；不 downgrade。
- 1.0.4（或最终 schema）v2 写入：需要新 backend/web 同批；旧 backend 不得写。
- restore 跨 schema：拒绝或生成 current head；不得产生 legacy head。
- rollback：默认 off 开关停止 v2 写；旧读路径保留；新记录只读；不删除 schema/记录。
- 按域回滚：sketch/region 可退回 K1 fail-closed；body/part/mate/occurrence 无 K1 可退，
  只能只读冻结或经过测试的 down-migration/remap（带备份/checkpoint/停止判据）。

---

## 7. 测试矩阵

### 7.1 证据等级与状态

- 等级：**U** 单元、**S** StandaloneDb 集成、**E** 真栈 e2e、**F** 失败注入/负例、
  **V** 视觉/性能。
- 规则：触碰 iModel/RPC/schema/事务的改动必须有 **S+E**；禁止 jsdom-only 宣称完成。
- 当前状态：全部产品级测试 **Not run**；`scripts/map-harness` 的 identity/params runner 是
  合成参考，不是产品证据；harness fixture 仍是 skeleton。

### 7.2 命名/身份测试

| ID | 等级 | 场景 | 期望 | 映射 |
|---|---|---|---|---|
| NAM-U-01 | U | 分配/唯一/格式/不透明/不复用 | 唯一 stableId；无顺序/面积含义；重复分配不冲突 | N1,N3; AT-01; MAP-I2 |
| NAM-U-02 | U | delete→tombstone→stale | `stale(missing/deleted)`；无 target；ID 不复用 | N1,N3; AT-01 |
| NAM-U-03 | U | split 收敛/分歧/环 | 唯一收敛 resolved；多后继 ambiguous；环 ambiguous | N2; AT-01/02 |
| NAM-U-04 | U | merge 保留 target + mergedFrom | target ID 不变；source 沿 lineage 解析 | N2,N6; AT-01 |
| NAM-U-05 | U | copy/fork/import remap | source→new 映射；新写不解析旧 source；provenance | N4; AT-01; WP-21 |
| NAM-U-06 | U | restore in-place vs restore-as-copy | 前者保留 ID/tombstone；后者重生成 | N5; AT-11 |
| NAM-U-07 | U | RefScope inherit/跨文档缺 scope/head fallback | missing-scope/head-fallback-denied；跨文档不得隐式 | N1,N5; MAP-I14 |
| NAM-U-08 | U | Region ID-first + 签名碰撞 | ID 唯一才 resolved；碰撞 ambiguous；无 area/index 回退 | N1,N2; AT-02 |
| NAM-U-09 | U | topology 0/1/>1；vertex unsupported | 0 stale/1 resolved/>1 ambiguous；顶点显式 unsupported | N1,N6; AT-10 |
| NAM-U-10 | U | body/part/output/feature instance 生命周期 | modify 保留；consume tombstone；split/merge；instanceIndex 非身份 | N6; AT-01/10/21 |
| NAM-U-11 | U | mate connector 3 消费接口 round-trip | mirror plane/pattern axis/extrude direction 精确或 fail-closed | N6; AT-21 |
| NAM-U-12 | U | legacy 唯一映射/歧义 | 唯一才迁移；否则 legacy-unresolved+重选 | N7; AT-02/11 |
| NAM-U-13 | F | 重复 ID/lineage 环/损坏记录/未知高 schema | 结构化拒绝；零写；不选候选 | N1,N8; AT-01/03 |
| NAM-S-01 | S | schema import/aspect 往返/冷开/undo | 记录/lineage 可读；undo 恢复；无幽灵记录 | N1,N3; AT-01 |
| NAM-S-02 | S | preflight 零写/plan 复用/stale plan | 失败零写；commit 同 digest；base 变则拒绝 | N8; AT-06/11 |
| NAM-S-03 | S | 旧 fixture dual-read/迁移/回滚 | 旧文档可读；唯一映射迁移；失败可回滚 | N7; AT-11 |
| NAM-S-04 | S | copy/fork/import/restore-as-copy | 新 token/ID/映射；source 不变 | N4,N5; AT-01/11 |
| NAM-E-01 | E | 草图引用→extrude/revolve/hole | 重建/冷开/undo 精确或 fail-closed；0 silent retarget | N1; AT-01/02/10 |
| NAM-E-02 | E | 删除/split/merge/copy/fork/restore + 冷重开 | 所有引用结构化；无静默改指 | N1–N7; AT-01/02/11 |
| NAM-E-03 | E | body/part/output + mate connector 消费 | 下游绑定 revision；3 接口 round-trip | N6; AT-21 |
| NAM-E-04 | E | undo/redo/push 边界 | 一次动作一 undo；内部 rebuild 不可见；push 边界符合 X-15 | N3; AT-07 |
| NAM-F-01 | F | 缺失/损坏 ledger/aspect、重复 ID、lineage 环、碰撞、未知高 schema | fail-closed；零写；审计 | N1,N8; AT-01/03 |

### 7.3 参数/单位/表达式测试

| ID | 等级 | 场景 | 期望 | 映射 |
|---|---|---|---|---|
| PAR-U-01 | U | 单位/量纲矩阵：换算、同量纲加减、乘除幂、`%`、`3mm+2deg`、`3mm*3mm`、二次/负幂 | 结构化；无 exponent 丢弃；无 0 回退 | P1; AT-16; MAP-I17 |
| PAR-U-02 | U | 函数集/三角（度）/`pi`/幂/`%`/科学计数 | `sin(30)=0.5`；非法函数/arity/域 | P2; AT-16 |
| PAR-U-03 | U | 表达式意图 vs EvalResult；失败结构 | ok:false 带 error/validity/dependsOn/revision；无 value | P3; AT-16 |
| PAR-U-04 | U | history 可见性/循环/重复/未知/非法名/nonFinite | 无 future search；链确定；duplicateName/invalidName | P4; AT-16 |
| PAR-U-05 | U | 查询变量 union/subtract/intersect/编译失效 | 重算；revision/paramsVersion 变 stale | P5; AT-16/17 |
| PAR-U-06 | U | Tolerance 11 类型/条件/fit class/适用性 | 往返稳定；缺 discriminator 拒绝；不适用拒收 | P6; AT-16/25 |
| PAR-U-07 | U | 字段条件/互斥/默认值来源/unknown key | 条件必填/互斥；不允许全可选+猜 | P7; AT-16 |
| PAR-U-08 | U | cache/eval key 分离 | 四个 tolerance 分量；无未限定 tolerance；互斥 | P8; AT-08/16 |
| PAR-U-09 | U | v1 数字/表达式/变量迁移 | 默认单位解释；唯一映射；失败不静默 | P9; AT-16 |
| PAR-S-01 | S | 旧数字/旧表达式/旧变量表双读；updateVariables 重算；undo/冷开 | 旧 fixture 可读；结果可复现；失败零写 | P3/P9; AT-11/16 |
| PAR-S-02 | S | preview/commit 同 plan/零写；cache key 失效 | preview 零副作用；cache 不串 | P8; AT-06/08 |
| PAR-S-03 | S | 变量 history 行迁移/唯一或失败/未知高 paramsVersion | 唯一迁移；否则 legacy-unresolved；高版本拒绝 | P4/P9; AT-03/11 |
| PAR-E-01 | E | 带单位表达式→草图/特征→几何；改变量→重算→undo | 几何结果可复现；undo 恢复；冷重开一致 | P1–P4; AT-16 |
| PAR-E-02 | E | Tolerance 往返（草图为元数据；drawing/PMI 仅 DTO） | 类型/条件/class 往返；不进 solver/kernel | P6; AT-16/25 |
| PAR-E-03 | E | 旧库只读/错误表达式零变更 | 只读；错误零写；无 0 回退 | P3/P9; AT-11/16 |
| PAR-F-01 | F | 量纲不匹配/二阶单位/未知变量/循环/重复/非法名/非有限/零回退 | 结构化 fail-closed；无 value | P1–P4; AT-16 |
| PAR-F-02 | F | Tolerance 缺 discriminator/不适用/fed to solver/无默认/silent snapshot rewrite/未知高版本 | 全部拒绝；零写；审计 | P6/P8/P9; AT-16 |

### 7.4 Fixtures 与现有回归基线

**现有测试/契约（作为回归基线，不改断言）**

- `luban-cad/packages/shared/src/expressions/expression-evaluator.test.ts`：v1 求值/变量表/
  结构化 detail 的逐字兼容基线；v2 改动不得破坏。
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.test.ts`：FeatureTreeEntry/
  stableId/旧载荷兼容；新增 v2 字段需加契约测试。
- `luban-cad/apps/web/e2e/feature-contracts.spec.ts`、`feature-expression-fields.spec.ts`、
  `sketch-expression-ui.spec.ts`、`sketch-expressions.spec.ts`、`variables-ui.spec.ts`：
  现有真栈行为回归；v2 另加 fixture/e2e，不改旧断言。
- `luban-cad/apps/web/e2e/imodel-fixtures/doc-version-legacy.bim` 与
  `doc-version-current.bim`：版本门/旧库只读基线；命名/参数迁移另加 fixture。
- 现有 `apps/web` 单测（`ExpressionNumberField.test.tsx`、`VariablesDialog.test.tsx`、
  `FeatureTree.test.tsx` 等）保留，v2 组件测试 additive。

**命名/身份**

- `scripts/map-harness/corpus/identity/adversarial.json` 20 案：作为产品负例设计输入；
  产品版必须重新执行，不得直接把参考 PASS 当产品证据。
- 新增产品 fixture：
  - 简单草图（local int）；
  - 带孔 region（area index）；
  - 跨草图 `endVertexRef`；
  - pattern/mirror body；
  - 旧 feature stableId 1.0.2/1.0.3；
  - 旧裸 `{nodeId,entityId}`；
  - 旧 `BodyRef.bodyKey`；
  - copy/fork/import/restore-as-copy；
  - 重复 ID/lineage 环/损坏 aspect/未知高 schema。
- 三态：只读、迁移、回滚；每个 fixture 记录 SHA-256/生成规则/预期结果（公开仓只放可公开
  fixture；私有证据回填类别指针）。

**参数**

- `scripts/map-harness/corpus/params/units.json` 22 案：同上，作为设计输入而非产品证据。
- 新增产品 fixture：
  - 旧裸 number 字段（length/angle）；
  - 旧纯算术表达式（含 `#var`、角度度/弧度）；
  - 旧变量整表（含循环/重复/`any`）；
  - 旧无公差尺寸；
  - v2 混合单位/函数/幂/`%`/科学计数；
  - Tolerance 11 类型/fit class/不适用；
  - 同位置变量循环（开放决策）；
  - `Any`（开放决策）；
  - 未知高 paramsVersion/schema。
- 迁移 fixture 必须覆盖“唯一映射成功”和“歧义失败”两种；失败保持只读。

### 7.5 AIRR/AT 映射

| 设计域 | AIRR 验收 | AT | MAP 不变量 | WP |
|---|---|---|---|---|
| ID 分配/生命周期 | N1,N2,N3 | AT-01 | MAP-I2 | WP-02/02A/04 |
| Region | N1,N2,N7 | AT-02 | MAP-I2 | WP-03 |
| Topology | N1,N6 | AT-10 | MAP-I2/I20 | WP-04 |
| Body/Part/Output | N6 | AT-01/10/21 | MAP-I5/I20/I24 | WP-04/07 |
| Mate connector | N6 | AT-21 | MAP-I24 | WP-04 |
| copy/fork/import/restore | N4,N5 | AT-01/11/23 | MAP-I2/I12/I23 | WP-04/14/21 |
| preflight | N8 | AT-06/11 | MAP-I13 | WP-05/09 |
| 参数/单位/表达式 | P1,P2,P3 | AT-16 | MAP-I17 | WP-06B |
| 变量/查询变量 | P4,P5 | AT-16/17 | MAP-I17/I18 | WP-06B/06C/08 |
| Tolerance | P6 | AT-16/25 | MAP-I17/I27 | WP-06E |
| 字段/UI 契约 | P7 | AT-16 | MAP-I17 | WP-06D |
| cache/eval key | P8 | AT-08/16 | MAP-I17 | WP-11 |
| 迁移/dual-read | N7,P9 | AT-03/11 | MAP-I7/I12 | WP-14 |
| 证据/verification | N1–N8/P1–P9 | AT-13 | MAP-I15 | WP-15 |

### 7.6 当前 harness 状态（诚实边界）

- `run-identity.mjs`：2026-12-06 本地复跑 20/20（合成模型）；不是产品证据。
- `run-params.mjs`：2026-12-06 本地复跑 22/22 + INV-1..6（合成模型）；不是产品证据。
- `validate.mjs`：189 cases 结构自检；fixtures 仍为 skeleton。
- 产品实现、StandaloneDb、真栈 e2e 全部 **Not run**；不得用 harness 结果替代 AT 证据。

### 7.7 规模/性能

- 1k 实体/5k 约束、1k feature、冷开、undo、copy/fork；阈值/机器/fixture/seed 必须由 Owner
  按 AT-12 先书面批准；本文不写具体数字。
- 解析按引用数量 O(refs)；签名按 sketchRevision 缓存；cache key 只含依赖闭包；不扫描全文档。
- 读取 ledger/records 的查询成本需在规模测试中证明；BIS 索引形状由私有 schema ADR 定。

---

## 8. 开放决策与 blocker

> 以下不是“实现时再说”；未解决前不得用实现默认值绕过，也不得冻结 manifest/schema/ports。

### 8.1 任务明确要求的四项

1. **`Any` 类型（blocker）**
   - 现状：`VariableType` 与 web `feature-expression-field.ts` 接受 `"any"`；ADR-MAP-04 要求
     `unsupported/needs-review` fail-closed。
   - 设计建议：数值/表达式服务对 `Any` 一律 `unsupportedType/AnyIsNotNumeric`；只允许
     只读透传（不参与数值求值），迁移旧 Any 变量为只读。
   - 需 Owner/ARB 选择“只读透传”或“收紧实现并迁移”；不得静默二选一。
2. **同 `historyPosition` 变量可见性（blocker）**
   - 现状：ADR 未定义；harness 采用“同位置互相可见”（否则同层循环不可表达）。
   - 设计建议：按“互相可见 + 确定性拓扑/环检测”实现；同一位置引用 future 仍拒绝。
   - 需 WP-06B Owner 书面冻结；若选“严格更早”，同位置引用为 unknownVariable。
3. **fit 条件字段矩阵（blocker）**
   - 现状：harness 采用严格解释（fit=仅 classes；fitWithTolerance=classes+数值；
     fitToleranceOnly=仅数值；非 userDefined 需 hole+shaft）；ADR 未逐项冻结。
   - 设计建议：采用该矩阵（§4.6），并在 WP-06E 冻结；否则 UI/后端/序列化会各自默认。
4. **私有 backend 不可用（blocker）**
   - 本文只能做类别级设计；schema 类名、resolver 实现、迁移脚本、字段级校验必须在私有仓
     评审并回填受控证据指针。
   - 公开仓不得出现私有路径/源码/native 证据；不得以本文替代私有评审或产品证据。

### 8.2 其他契约/实现 blocker

5. **RefScope/typed tabs 依赖 WP-12A**：`WorkspaceRef`/`VersionRef`/`ConfigContext` 尚未成为
   公开契约；AG1 只能完成同文档 + 当前 workspace 的显式规则。跨文档/version pin 不得假装完成，
   也不能退回 head fallback。
6. **FeatureOp 命令信封**：`opId/baseRevision/idempotency/actor/config/receipt` 属 AG4/WP-10；
   copy/undo/重试/幂等验收依赖它。Phase B 不得宣称跨请求幂等或完整 stale-base 防护。
7. **MateConnector 15+ 消费接口**：AG1 只冻结身份与 ≥3 代表接口 round-trip；其余迁移归 AG2
   registry（WP-06A）。
8. **ADR-MAP-03 vs ADR-G2-07 对称/多交叉 spline**：K1 plan A 将部分 spline 列为 out-of-full；
   ADR-MAP-03 要求命名服务确定归属或 fail-closed。需 Owner/ARB 明确“naming service 优先”
   还是“保留 out-of-full 边界”；不得永久豁免。
9. **core-quantity 依赖位置**：shared 是否依赖 `@itwin/core-quantity`（link/build 顺序）或
   web/backend 各自适配；若各自适配，需 conformance 测试证明无单位语义漂移。
10. **变量整表迁移/undo**：旧变量表映射 history 行必须按 OpLog/创建序唯一推定位置，否则显式
    失败；涉及 backend schema/undo/dirty closure/WP-08，不是 additive 字段。回滚不能声称
    可无损退回整表。
11. **Tolerance 适用性/`precision:"workspace"`**：草图尺寸子族的适用性表、workspace 精度的
    持久位置需 Owner/CCB 定；drawing/PMI 只共享 DTO，不在 AG1 实现。
12. **Schema 放置/版本**：`LubanCAD 1.0.4` additive vs 独立 `LubanCADIdentity`；BIS 基类/
    容器/索引/冻结时点需 ARB（ADR-G2-12 仍将 BIS 映射 deferred）。本文的 1.0.4 只是占位。
13. **DocumentIdentity/ledger 容器与 workspace 删除**：identity DefinitionModel/Subject/
    InformationRecordElement 的最终 BIS 形状、workspace 删除时 ledger 保留策略需私有 schema
    评审；不得把 ECInstanceId/UserLabel 当身份。
14. **Region 提取语义**：签名/ID 依赖 extractor 对构造排除、开闭、自交、切向、嵌套孔、
    文字/图片 profile 的规则（ADR-MAP-05/06）；本文只定命名，不替代提取规范。
15. **跨文档/version/config 引用**：AG1 只冻结形状；实现/Where Used/delete protection 在
    AG2/AG6；不得在 AG1 用 head fallback 冒充完成。
16. **strict:false/zod strip**：v2 必须显式版本门 + raw unknown-key 断言；X-11 未关闭前，
    不得依赖 TypeScript 类型或“未知键被忽略”保证安全。
17. **规模阈值**：1k/5k、1k feature 的 p50/p95/内存/查询成本由 Owner 按 AT-12 先批准；
    未批准前只能记 Not Runnable，不得宣称性能通过。
18. **字段边界默认单位语义**：ADR 说“未写单位按字段默认单位解释”；本设计把它限定在
    **字段边界**（裸 number/整式无量纲结果），表达式内部裸字面量仍无量纲（保证 `width*2`
    合法）。`3mm+2` 这类混合写法是否接受、是否等价于 `3mm+2mm`，需 Onshape live 证据/
    Owner 冻结；不要让后端/前端各自默认。

### 8.3 Stop-the-line

出现任一即停止新功能合并：

- silent retarget / stale/faulted 几何被当 current；
- 新写使用局部 int/area index/裸 `{nodeId,entityId}`/ECInstanceId；
- 命名/参数写入绕过同一事务/operation group 或产生第二套 undo/cache 权威；
- preflight 失败仍写入，或 preview 产生持久副作用；
- 未知高 schema/paramsVersion 被静默降级/迁移；
- 旧文档不可读/不可回滚；
- 表达式失败回退 0、Tolerance 喂给 solver/kernel、变量/查询变量无位置语义；
- 在实现级 ADR/schema/迁移评审未通过前写产品实现，或宣称 AT 通过（AIRR 已获
  Owner approved 2026-12-06，但不等于这些实施门已过）。

---

## 9. 实施切分、开关与回滚（设计建议）

### 9.1 Phase B 切片（AIRR 已 Owner approved 2026-12-06；按 kickoff 逐域启动）

Phase B 门禁沿用 `AG1-EXECUTION-PLAN-2026-12-06.md` §4：四份 AIRR（命名/参数/草图/查询）
**已于 2026-12-06 经 Owner 批准（OD-01..OD-05）**；明确目标仓库与包边界；每 WP 有真实栈
e2e 计划与回滚；许可项（Slvs/STEP/InterOp/OCCT/GPL）仍按 blocked 处理。本设计只覆盖
命名 + 参数，不替代草图/查询 AIRR。实施按 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`
逐域执行（身份 → 参数 → 查询 → 草图），不得一次性全开。
WBS 对应：**A-08**（本文设计包）；**B-01**（持久命名服务）、**B-02**（参数/单位/表达式）
现为 **NEXT**：AIRR 已批准，但仍受私有 schema ADR、迁移/回滚评审与 P-1/P-2 等实施门；
变量 history 行另涉 **C-03**（AG2）。

| 切片 | 内容 | 依赖 | 退出证据（设计目标） |
|---|---|---|---|
| B0 | shared 身份/参数 DTO + schema 设计评审 + 旧 fixture 清单 | AIRR Owner approved 2026-12-06（已满足）+ 私有 schema review | 契约编译/单测；schema/迁移评审记录 |
| B1 | ledger/resolver + sketch entity/vertex/constraint/region 身份 + legacy dual-read | B0；WP-02/02A/03 | StandaloneDb + 真栈 e2e；0 silent retarget |
| B2 | topology/body/part/output/feature instance/mate connector 身份 | B1；WP-04 | AT-10/21 切片；copy/fork/restore |
| B3 | preflight + 迁移 + 审计回执 | B1/B2；WP-05/14 | 零写 preflight；旧库三态 |
| P0 | shared v2 evaluator/units/Tolerance DTO | B0；WP-06B/06E 契约 | 单位/函数/公差单测；v1 兼容 |
| P1 | 字段 spec + feature/sketch v2 适配 + paramsVersion | P0；WP-06/06D | preview/commit/cache key；旧字段 dual-read |
| P2 | 变量 history 行/查询变量/迁移 | P1；WP-06B/08 | 行级测试；旧表唯一迁移 |
| P3 | 真栈 e2e/负例/规模/审计 | B3/P2；WP-15/11 | AT 证据（Not run → 产品证据） |

> 注意：WP-06B/06E 的**契约**在 AG1，**实现/服务化在 AG2**（MAP v2.1）；Phase B 可以
> 先落 shared 纯求值/DTO 与 backend 适配，但 AIRR 批准不等于 ADR/schema 门已过；
> 不得在私有 schema/migration ADR 未评审前写产品代码。

### 9.2 Feature flags / 灰度

- `namingV2`：默认 off；关闭时旧读路径 + K1 fail-closed；新写停止。
- `paramsV2`：默认 off；关闭时 v1 reader/writer 可用；v2 文档只读。
- `toleranceV2`：默认 off；关闭时旧无公差字段视为 default/absent。
- `variablesV2`：默认 off；关闭时旧整表 API 可用；已写 history 行只读。
- 开关必须服务端/文档版本双重校验；不得仅靠前端 flag。

### 9.3 兼容矩阵

| 读者/写者 | 1.0.2/1.0.3 文档 | 1.0.4 v2 文档 |
|---|---|---|
| 旧 backend | 读/写旧字段 | 拒绝写（版本门）；读只读或拒绝 |
| 新 backend | dual-read；显式迁移；不自动改写 | 读/写 v2；未知高版本拒绝 |
| 旧 web | 旧 DTO；无 v2 字段 | 不连接/只读；版本提示 |
| 新 web | 旧文档 fallback；新写 v2 | v2 DTO；失效态显示 |

- shared → backend → web 同批；未配对不得 `--update` 冻结清单。
- 旧文档至少 N-1 只读；跨版本 restore 拒绝或生成 current head。

### 9.4 回滚

- 关闭 v2 开关；保留旧 reader；已写 v2 记录只读；不删除 schema/records。
- schema 只 additive；不做 downgrade；迁移前备份/checkpoint；失败可恢复。
- sketch/region 可退回 K1 fail-closed；body/part/mate/occurrence 无 K1，只能只读冻结或
  经过测试的 down-migration/remap（带备份/回滚/停止判据）。
- 本设计不发布；回滚证据/发布门由实现 PR 与 Owner 审批补。

---

## 10. 附录

### A. 命名错误码 → 解析态映射

| 错误码 | 解析态 | 说明 |
|---|---|---|
| `NAME_STALE_MISSING` | stale/missing | 无记录 |
| `NAME_STALE_DELETED` | stale/deleted | tombstone 无后继 |
| `NAME_STALE_REVISION` | stale/revision | revision/signature 不一致 |
| `NAME_AMBIGUOUS_SIGNATURE` | ambiguous/signature-collision | legacy signature-only |
| `NAME_AMBIGUOUS_LINEAGE` | ambiguous/lineage | split/merge 不收敛 |
| `NAME_AMBIGUOUS_MULTIPLE` | ambiguous/multiple-candidates | 通用多候选 |
| `NAME_UNSUPPORTED_REFERENCE` | unsupported/reference-required | 无引用对象 |
| `NAME_INVALID_ID` | unsupported/invalid-id | ID 格式/长度非法 |
| `NAME_UNSUPPORTED_POSITIONAL` | unsupported/positional-reference | area/index/nearest |
| `NAME_UNSUPPORTED_VERTEX` | unsupported/vertex-unsupported | 顶点无稳定身份 |
| `NAME_UNSUPPORTED_KIND` | unsupported/kind-unsupported | 类型未支持 |
| `NAME_UNSUPPORTED_SCHEMA` | unsupported/schema-version | 高版本 |
| `NAME_LEGACY_UNRESOLVED` | unsupported/legacy-unresolved | 旧引用无法唯一映射 |
| `NAME_MISSING_SCOPE` | unsupported/missing-scope | 跨文档/版本缺 scope |
| `NAME_HEAD_FALLBACK_DENIED` | unsupported/head-fallback-denied | 拒绝回退 head |
| `NAME_DUPLICATE_ID` | 写失败 | 重复分配/损坏 |
| `NAME_LINEAGE_CYCLE` | 写失败/ambiguous | 环 |
| `NAME_RECORD_CORRUPT` | 写失败/unsupported | 记录缺字段/不一致 |
| `NAME_PREFLIGHT_FAILED` | 预检失败 | 零写 |
| `NAME_PLAN_STALE` | 提交拒绝 | plan/base 变化 |
| `NAME_ALLOCATION_CONFLICT` | 写失败 | localKey/幂等冲突 |
| `NAME_WORKSPACE_DELETED` | stale/missing | workspace 已删 |
| `NAME_IMPORT_MAPPING_AMBIGUOUS` | ambiguous | 多 sourceKey 映射 |

### B. 参数错误码（v2，按域）

```text
词法/语法：empty, syntax, invalidNumber, invalidChar, invalidVariableRef,
          trailingCharacter, unexpectedToken, unexpectedEnd, missingRightParen,
          depthLimit, lengthLimit, invalidName
变量：unknownVariable, cycle, duplicateName, variableNotFinite,
      queryVariableCycle, invalidQuery, unsupportedType
查询变量：unknownQueryVariable, staleCompiledQueryVariable, staleQueryVariableDependency
数值：nonFinite, divisionByZero, literalOutOfRange, resultNotFinite
单位/量纲：unknownUnit, dimensionMismatch, unsupportedUnitPower, invalidTrigConvention
函数：unknownFunction, arityMismatch, functionDomain
快照：invalidSnapshot, explicitRevisionRequired, snapshotRewrite
公差：invalidTolerance, toleranceNotApplicable, unsupportedDimensionKind,
      modelingToleranceInSolver, solverToleranceInModeling,
      toleranceSemanticsMismatch, invalidSolverTolerance
字段/版本：invalidField, unknownField, conditionalRequired, mutexViolation,
          missingFieldUnit, fieldDimensionMismatch,
          PARAMS_VERSION_UNSUPPORTED, SCHEMA_VERSION_UNSUPPORTED,
          legacyUnresolved
```

### C. 设计决策摘要（供评审）

1. 使用文档级 `DocumentIdentity` + 每 workspace `NamingLedger` + `NamedRecord`/lineage 多
   aspect；不建第二套数据库。
2. StableId 随机不透明；ID-first；signature 只 matcher；删除 tombstone；copy/fork/import
   重生成；restore in-place 保留。
3. 解析四态 + 显式 cardinality；0/1/>1 fail-closed；顶点要么稳定要么 unsupported。
4. RegionRef 新写必须 `regionId`；TopologyRef 带 body/kind/persistentId；Body/Part/
   FeatureInstance/Occurrence 有独立 stableId；OutputRef 是 `(featureInstanceId,portId)` 组合
   身份，MateConnectorRef 是 OutputRef+BodyId+query lineage 组合身份。
5. ParamValue v2 按 feature/sketch `paramsVersion`；v1 双读；表达式 v2 在 shared 单一实现。
6. 单位复用 `@itwin/core-quantity`/BIS Units；结果必须无量纲或一次单位；字段边界默认单位。
7. 变量/查询变量是 history 行；同名空间；无 future search；整表 API 降级为 legacy。
8. Tolerance 唯一 11 类型 DTO；严格条件矩阵；与 solver/kernel 容差分离；三域同源。
9. preflight/validate→plan 零写；commit 同 plan；失败零部分修改；undo 原 ID。
10. 公开仓只放 DTO/错误码/纯求值；schema/resolver/迁移/字段实现在私有 backend 评审。

### D. 参考

- `docs/architecture/AIRR-AG1-NAMING-2026-12-06.md`、`AIRR-AG1-PARAMS-2026-12-06.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md`
- `docs/architecture/MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1）
- `docs/architecture/AG1-EXECUTION-PLAN-2026-12-06.md`、`AG1-HARNESS-FINDINGS-2026-12-06.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、`EXCEPTIONS.md`、
  `docs/DEVELOPMENT-RULES.md`
- `docs/architecture/ADR-G2-12-schema-bis-freeze-local-lan.md`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/expressions/expression-evaluator.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/{feature-expression-field,variables}.ts`
- `itwinjs-core/core/backend/src/{ElementAspect,Relationship}.ts`
- `itwinjs-core/core/quantity/src/{BasicUnitsProvider,Quantity,Parser,Formatter}.ts`
- `scripts/map-harness/lib/{naming-service,param-service}.mjs`（参考语义，非产品）

### E. 状态与签字

| 项 | 状态 |
|---|---|
| 文档性质 | **Design only** |
| AIRR-AG1-NAMING | Owner approved 2026-12-06（OD-02；owner-acting） |
| AIRR-AG1-PARAMS | Owner approved 2026-12-06（OD-03；owner-acting） |
| 实现级 ADR/schema review | 未提交/未批准（实施门） |
| Owner 签字 | **AIRR 签字见 `AG1-OWNER-DECISION-PACKET`；本文件不代签** |
| ARB/Legal/Security | 未独立签；许可项保持 blocked |
| 产品代码/测试 | 未写/未运行；AT 仍 Not run |
| Gate | **G0 NO-GO、G1 formal 0/15、Stage 1 未启动（不变）** |

> AIRR 已批准不等于本文设计已实现或已冻结；本文件在私有 schema review、实现级
> ADR/迁移/回滚评审完成前，不得作为实现授权或 Gate 证据。

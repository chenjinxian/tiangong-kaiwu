# ADR-G2-12：LubanCAD Schema 1.0.2 / BIS 冻结方向（本地/LAN 范围）

> 状态：**Proposed；Owner D27（2026-12-02）已批准“schema/BIS freeze 按 1.0.2 方向”
> 与 config 方案 A 的推荐方向。本 ADR 不是 ARB 签字、不是冻结、不是实现/发布授权，
> 也不构成 Stage 1 入口。**
> 日期：2026-12-02
> 范围：本地 + 局域网（D26/D27）；Phase 1 单写者/多只读口径。不涉及生产云/公网、
> registry 发布、K8s 集群、多架构或生产 OAuth。
> 关联：`STAGE-0-DECISION-REGISTER-2026-12.md` D19/D26/D27、U3/U4/U5/U6；
> `ADR-G2-09-document-version-gate.md`；`STAGE-0B-S9-SCHEMA-DECISION-PACKET-2026-12.md`
> （下称 S9 packet）；`STAGE-0B-REMAINING-ARB-DECISION-PACKET-2026-12.md` §1
> （S0B-ARB-01，下称 config packet）；`ADR-G2-05`、`ADR-G2-08`；
> `S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`；`STAGE-1A-ENTRY-DECISION-PACKET-2026-12.md`。
> 证据边界：只使用公开/脱敏事实；**不含私有仓路径、私有源码、密钥、native 构建证据、
> 客户数据或宿主绝对路径**。已公开的 fixture 名称/SHA-256 可引用。

---

## 1. 背景与当前事实

### 1.1 D19：Manifest/params 与持久版本

D19 的方向是 shared JSON 单一来源、顶层 `paramsVersion`、`interfaceVersion +
manifestHash + paramsVersion + solver/kernel` 握手。S6 inventory 证明，产品在
2026-12-01 前没有持久 `paramsVersion`/`schemaVersion`，因此不能只加底层
`saveChanges` 门，也不能只把版本放进 Feature params JSON。

2026-12-01/02 的 gate-only 实现（已按 D27 授权提交，未发布）增加了：

- LubanCAD schema **1.0.2**（additive）与文档级版本记录（候选名
  `LubanDocumentVersion`）；
- 版本 store、显式迁移 `migrateDocumentVersion`、旧库只读；
- FeatureRpc/FeatureService/DirectEdit/PartStudioRegistry/push 等入口的版本门；
- pull pre-apply 只读探测、push merge-pull 入站预探测、TOCTOU core 钩子
  `beforeApplyChangesets`；
- 隔离栈真实 E2E v1 47/47 + 前端 2/2、v2 93/93（scoped）。

但这些实现**不等于 schema/BIS 冻结**：D19 仍列“ARB/schema freeze 未关”；提交已由
D27 授权（gate-only 第一批已推送，第二批已提交（public `339d7824` / private `f9a097e`）），不改变冻结状态。

### 1.2 D27：Owner 已批准的方向

D27（2026-12-02，Owner）一次性批准本地/LAN 决策包的推荐方案，其中与本 ADR
直接相关的只有两项：

1. **schema/BIS freeze 按 1.0.2 方向**；
2. **config 方案 A**：单树 + overlay、config-scoped cache、inactive 写拒绝、
   A1 级联删除 + audit。

D27 同时明确：N7/GPL 按内部使用/分发事实处理；本地/LAN 3 个 UNKNOWN 接受为
冻结证据；授权 gate-only commit/push（不发布/tag）；**不改变其他 Gate，Stage 1
仍需全部关闭**。

### 1.3 S9 packet 与 config packet 的效力边界

- S9 packet：Owner 于 2026-12-01 以 ARB 身份批准**方案 A 的语义对象集/所有权/
  级联**，config cleanup 采用 A1；Part 字段按 U3 收窄；**最终 BIS 基类/几何映射/
  索引留 schema ADR/Stage 1A 首切片**；temp schema 不冻结、不提升。
- config packet §1：S0B-ARB-01 的 D27 推荐方向已批准，config 方案 A 首片已
  实现并验证（独立 `LubanConfig` 1.0.0、`ConfigOverlay/ConfigValue/ConfigAudit`、
  Part Studio DefinitionModel、single active、inactive 写拒绝、config-scoped
  cache、A1 级联 + audit，12/12）；overlay 被 FeatureEngine/N9 消费、
  direct-edit/editor/IPC 文档级拒绝、pull-level config epoch 失效与
  BriefcaseDb/HubMock 7/7 + 隔离真实本地 Hub config e2e 64/64 已实现/验证；
  config 写 lease/ACL/version/window/rebuild 编排与 stableId P0/tree DTO 1.87.0
  已实现；显式 LubanCAD 1.0.3 stableId/import/undo、literal cache key、
  durable rebuild marker、MS transport/session/ACL 变体仍未完成，最终 BIS
  基类/容器/唯一性/索引/cache key/inactive 写策略/A1 audit 与 freeze 时点仍待
  ARB 签字。

因此本 ADR 的定位是：把 D19/D27、S9 packet、config packet 与 ADR-G2-09 已经
批准/已实现的方向整理成**可评审的冻结依据**，而不是宣布冻结。

---

## 2. 决策（Proposed）

### 2.1 冻结基线：LubanCAD schema 1.0.2 方向

本 ADR 建议以 **LubanCAD schema 1.0.2 方向**作为本地/LAN Stage 1 的冻结基线：

- schema 版本 `1.0.2`；`paramsVersion` 当前为 `1`；
- **additive** 文档级版本记录，不用破坏性 schema 变更；
- 文档级版本字段：
  - `schemaVersion: string`（点分数字；当前 `1.0.2`）
  - `paramsVersion: int`（当前 `1`）
  - `migrationState: string`（`legacy | migrating | current | failed`）
  - `migrationSourceVersion?: string`
  - `updatedAt: string`
- 版本事实必须可查询、可迁移、可审计；**不得只放 `JsonProperties`、local value
  或 Feature params JSON**；
- 门禁稳定码沿用 ADR-G2-09/S6 已公开的集合：`DOC_VERSION_LEGACY_WRITE_BLOCKED`、
  `DOC_VERSION_MISSING`、`DOC_VERSION_MIGRATION_REQUIRED`、
  `DOC_VERSION_UNSUPPORTED`、`DOC_VERSION_MISMATCH`、`DOC_VERSION_INVALID`
  （以后实现为准，新增码必须登记）；
- 读/打开：缺失/旧版只读；未知更高/非法 fail-closed；**永不自动迁移**；
- 写：在 `ensureInitialized`/`ensureWarm`/`preEvaluateDirty`/任何 `EditTxn`
  之前校验；拒绝必须零写；
- pull/push/import：保留 pre-apply 只读探测、入站预探测与 TOCTOU core 钩子；
- cache key 必须包含 `schemaVersion/paramsVersion/revision`（与 config/solver/
  kernel key 组合）。

**边界**：以上是版本语义与门禁顺序的冻结候选；`LubanDocumentVersion` 的最终
BIS 基类/容器/索引不在本候选内，见 §2.2。

### 2.2 `LubanDocumentVersion` 的 base/container/index

公开证据只证明：

- 存在文档级版本记录；
- ADR-G2-09 的候选位置是 **root partition/DefinitionModel 下，按稳定 label
  查找**；
- 具体 BIS 基类、容器和 BIS 索引**未在公开证据中确定**。

本 ADR 只使用 S9 packet 已列出的候选，不发明新的 BIS 类名：

| 项 | 当前证据 | 候选（仅限已列候选） | 最终状态 |
|---|---|---|---|
| 版本记录基类 | 文档级版本记录；实现细节未公开 | `DefinitionElement` 或 `InformationRecordElement` | **ARB 决定** |
| 容器 | ADR-G2-09 写“root partition/DefinitionModel 下” | root partition / `DefinitionModel`（Part Studio scope） | **ARB 决定** |
| 查找/唯一性 | 按稳定 label 查找 | 稳定 label；document/scope 内唯一；不把 ECInstanceId/UserLabel 当稳定身份 | **ARB 决定** |
| BIS 索引 | 公开证据未证明具体索引 | 具体索引形状未定；若需要索引，由 ARB 在 schema ADR 中定 | **ARB 决定** |

**明确不宣称**：

- 不宣称上述基类/容器/索引已在代码中采用；
- 不宣称 `DefinitionElement` 或 `InformationRecordElement` 已经被 ARB 选中；
- 不把 S9 temp `LubanStage0` 的 `GraphicalElement3d`（temp 方便基类）当作产品
  决定；
- 若 ARB 选择其他已批准候选或不同容器，版本字段/门禁/迁移语义保持不变，
  本 ADR 以 amend 方式修订 BIS 映射。

### 2.3 S9 语义对象集与所有权（冻结候选）

S9 packet 已验证并可纳入冻结候选的语义对象如下；**最终 BIS 基类/几何映射/
索引仍 deferred**：

| 对象/关系 | 关键语义 | 所有权/级联 |
|---|---|---|
| `LubanFeature` | 稳定 `featureId`、type、historyPos、paramsVersion、params、status（active/suppressed/failed/warning/missing-ref/rollback-only）、fault/release-blocked、finalState | feature 拥有端口；删除级联 ports/edges |
| `LubanPort` | portId、owner feature、direction、name/kind、cardinality | owned child；删除 feature 级联；不允许 orphan |
| `LubanPortDrivesPort` | sourcePort→targetPort EDE | L2 校验单 producer/consumer；重复 pair 拒绝 |
| `LubanFeatureInstance` | instanceId、featureId、pattern/mirror kind、index、skipped、seed 顺序 | owned by pattern/mirror feature；删除级联 |
| `LubanPart` | 仅 name/material/appearance/body identity；PN/revision/state 受 U3 暂缓 | Part 拥有 Body；删除 Part 级联 Body |
| `LubanBody` | bodyId、kind、lifecycle（created/consumed/kept） | owned by Part；boolean consumed 语义 |
| `LubanConfigOverlay/Value` | configId/name/active；target stableId、param、value、suppressed、visible | overlay 不 feature-owned；删除 feature 按 A1 清理 |
| fault/repair | failed/missing-ref/healthy moment/last healthy geometry/release blocker | 随 feature 持久化；不冒充 current |
| feature-set 输入 | pattern/mirror 按 feature-list order 选择 | L2 校验顺序/存在性 |

身份/索引不变量（语义层，不是 BIS 形状）：

- 不用 ECInstanceId/UserLabel 作稳定身份；
- `stableId` 在 scope 内唯一；`historyPos` 唯一并定义 active prefix；
- 需要可查询的 `(scope,stableId)`、`(scope,historyPos)`、`(feature,portId/
  direction)`、EDE source/target、`(pattern,instanceIndex)`、`(part,body)`、
  `(overlay,targetStableId)`、fault status/releaseBlocked 等；
- EDE/reference 没有 native cascade；backend 必须在同一 operation group 删除
  incident edges/references 并拒绝 orphan；
- EDE pair uniqueness 必须应用层强制。

**BIS 映射候选**（S9 packet §6，仍未冻结）：Feature 候选 `DefinitionElement`
或 `InformationRecordElement`；Port/Instance/ConfigOverlay/Value/feature-set
候选 `InformationRecordElement`；PortDrivesPort 候选
`BisCore:ElementDrivesElement`；Part/Body 候选 `PhysicalElement`（或 Part 为
`DefinitionElement` + 应用层 cleanup）；fault 候选 feature-owned
`ElementUniqueAspect`。以上均需 ARB/BIS review，不得写成已实现事实。

### 2.4 Config 容器与 schema 的 interplay（方案 A）

D27 已批准 config 方案 A；本 ADR 将其纳入 schema 冻结候选的**语义契约**，但
最终 BIS 基类/容器/索引仍 deferred：

| 子项 | 冻结候选语义 |
|---|---|
| 单树 | Feature/Port/Part/Body/Instance 只存一份；config 只存 override；不复制特征树/几何 |
| overlay | 每个 config 一条 `LubanConfigOverlay`；overlay 不 feature-owned；`configId` 稳定、scope 唯一；`name` 可改；`active` 每 Part Studio 至多一个 |
| value | `LubanConfigValue` child of overlay；`(overlay, targetStableId, param)` 应用层唯一；targetStableId 必须解析到存在 feature；不存裸 ECInstanceId/orderKey |
| cache | key 至少含 configId、configRevision、paramsHash/paramsVersion、feature/port、suppression、kernel/solver、schema/revision；不同 config 不共享未证明等价的缓存 |
| inactive 写 | 特征/params/直改写只允许 active config；inactive 写稳定拒绝 `CONFIG_INACTIVE_WRITE_DENIED` 且零写；config value 编辑仅经显式 config 操作 |
| A1 cleanup | 删除 feature 时跨所有 overlay 级联删除 target value，写 audit + changeset evidence；删除 config 时删除其 value；清理失败 fail-closed，不留可静默使用的 orphan |
| audit | 记录 actor/config/feature/param/old-new（脱敏）、operation group/revision；audit 与写同事务或同 operation group；release 前可查询 |
| 旧数据 | 无 config 的旧文档迁移为单一 default config（或显式“无 config”状态）；旧 fixture 只读；迁移 dry-run/idempotent/rollback；未知版本 fail-closed |

**容器/基类候选**（config packet §1.3）：overlay 放 Part Studio `DefinitionModel`
（或等价 scope）；基类候选 `InformationRecordElement`；value child of overlay；
最终基类/索引由 schema ADR + ARB 签字，temp `LubanStage0` 不提升。

**interplay 结论**：

- config 语义是 schema 冻结候选的一部分；**不能只冻结 Feature 而把 config 留成
  未定义的第二套树**；
- 最终 BIS 基类/容器/索引可以和 S9 其他对象一起 deferred，但一旦 defer，冻结
  文本必须明确“语义已冻结、BIS 映射待 ARB”，不得把 config container 标为已完成；
- config-scoped cache key 与 inactive 写拒绝属于可测试的契约，不因 BIS 映射
  延后而豁免；
- 本 ADR 不宣称 config container 已实现；config packet §1.7 的关闭证据仍适用。

### 2.5 Migration / legacy 只读

冻结候选的迁移不变量：

1. 新建文档写当前版本（1.0.2）；旧文档（1.0.0/1.0.1）在迁移前**只读**；
2. legacy rw open 不自动升级；写 init fail-closed；读不升级；
3. 迁移只允许显式 `mode=migration`，目标必须是当前版本；
4. 迁移前备份/快照；additive 增加版本对象/字段/默认 `main` port/默认 config
   overlay；幂等、audit、可回读；
5. 迁移失败回滚到迁移前文件副本；禁止 schema 降级；
6. 旧 fixture 可读；legacy 行不得静默重写；
7. stableId 缺失 fail-closed；旧客户端双读；shared/backend 版本必须配对；
8. 迁移不得用破坏性 drop/重建替代 additive 变更；不得用“自动迁移”掩盖旧库。

### 2.6 本次冻结候选 vs 明确 deferred

> 下表的“冻结候选”只有在 ARB 签字后才生效；D27 只批准方向。任何“已冻结”
> 表述在签字前均不成立。

**纳入冻结候选（语义/契约层）**

- LubanCAD schema 1.0.2 方向；additive 文档级版本记录；
- `LubanDocumentVersion` 字段语义、门禁顺序、稳定码、cache key 组成；
- legacy 只读、显式迁移、备份/回滚、旧 fixture 可读；
- S9 语义对象集、所有权/级联、Part 字段按 U3 收窄、fault/repair 状态；
- config 方案 A：单树 + overlay、value 唯一键、active 语义、config-scoped
  cache、inactive 写拒绝、A1 级联 + audit；
- stableId/historyPos/scope 唯一与 EDE pair uniqueness 的语义不变量；
- temp `LubanStage0` 不提升、不冻结；S9 temp schema 只作参考。

**明确 deferred（不纳入本次冻结）**

- `LubanDocumentVersion` 最终 BIS 基类/容器/BIS 索引；
- Feature/Port/PortDrivesPort/FeatureInstance/Part/Body/ConfigOverlay/Value/
  fault/feature-set 的最终 BIS 基类、几何映射、索引、唯一性实现；
- Part physical vs definition；Part/Body 跨 `DefinitionModel`/`PhysicalModel`
  所有权；SpatialCategory/GeometryStream/GeometryPart instancing；
- EDE subclass/handler/uniqueness 的最终形状；
- tab container/Subject 形状；多 Part Studio/typed tab/version ref 的 schema
  接缝；
- stableId vs FederationGuid；historyPos reorder 语义；config audit 位置；
  fault 历史形状；consumed body tombstone；
- 最终 freeze 时点（Stage 0b 出口 vs Stage 1A 首切片）；
- cursor/Final 持久化与 RPC（D25/D27 仍为会话级内部 API，另见 ADR-G2-11）；
- N10 阈值、N8 生产 sandbox、N7/GPL、生产发布工件（由各自决策/ADR 处理，不因
  本 ADR 冻结）。

### 2.7 Rollback

- schema 采用 additive；可 shadow/observe 后再 enforce；
- 若决策失败，回退到“单 default config / 无 overlay”只读或仅 Final 模式，
  不删除 Feature/Part/Body 事实；旧文档保持只读；
- 不执行 destructive migration；迁移前备份/快照，失败回滚到迁移前文件副本；
- 不把已写入的 overlay 静默丢弃；标记 unresolved 并阻止 release，交由显式清理；
- 关闭入口 gate/flag 即恢复旧行为；不删除物理几何/缓存；未发布前不 bump 发布
  版本；
- 若 BIS 映射被 ARB 否决，保留版本字段/门禁语义，重新映射；不把 temp schema
  直接提升为回滚结果。

### 2.8 Failure criteria

出现任一即判决策/实现失败（发现即不得宣称冻结/完成）：

- 把 S9 temp `LubanStage0` 或 `GraphicalElement3d` 直接提升/冻结为产品 schema；
- `LubanDocumentVersion` 只存在 `JsonProperties`/local value/Feature params，
  不可查询/迁移/审计；
- legacy rw open 自动升级，或迁移不可幂等/不可回读/不可回滚；
- 版本门在 `ensureInitialized`/`ensureWarm`/`preEvaluateDirty`/`EditTxn` 之后，
  拒绝仍产生写；
- pull/push/import 无 pre-apply 探测或存在 TOCTOU 窗口；
- 出现 per-config 树或 per-config Feature/Port 复制；
- overlay/value 只写 `JsonProperties`，不可查询/迁移/审计；
- inactive config 可被隐式写，或 deny 后仍提交半写；
- cache key 不含 config/configRevision，跨 config 返回 stale 几何；
- 删除 feature/config 留下 orphan value 且不 blocking、不 audit；
- 同一 `(overlay,targetStableId,param)` 多值/重复边无应用层拒绝；
- 旧 fixture 不可读或迁移不可回滚；
- 未签 ARB 就选择/宣布最终 BIS 基类、容器或索引；
- 把本 ADR 的“候选冻结”写成“已冻结”，或据此宣称 Stage 1 入口。

---

## 3. 后果与风险

- **正向**：schema 1.0.2 方向、版本门、旧库只读与显式迁移提供了可审计的版本
  基线；S9 语义对象/所有权和 config 方案 A 把“单树 + overlay”从原型提升为可
  评审契约；BIS 映射延后给 ARB 留出选择空间。
- **负向/成本**：旧文档在迁移前写被拒，需要迁移工具/备份/回滚与旧 fixture；
  最终 BIS 基类/索引未定，实现可能需要二次映射；config container 尚未实现，
  config-scoped cache/inactive 写/A1 audit 仍需产品代码与证据；shared/backend
  版本必须配对，不能单独发布。
- **未决**：最终 BIS 基类/容器/索引；freeze 时点；config container 实现；
  Part/Body 跨 model 所有权；EDE subclass/uniqueness；S9 temp schema 的参考
  边界；ARB/Legal/Release 签字。

---

## 4. 测试与证据

已公开、可作为输入但不等于冻结的证据：

- S6 `DocumentVersionGate` 纯核/入口接线；StandaloneDb 旧库/迁移/负例；真实栈
  隔离 E2E v1 47/47 + 前端 2/2、v2 93/93（scoped）；`DOC_VERSION_MISMATCH`
  inbound 经 pull/push 不可达（仅单测）；
- 旧 fixture：`doc-version-legacy.bim`（LubanCAD schema 1.0.1，无
  `LubanDocumentVersion`，SHA-256
  `5f5f4de0270e768d556d85715dea5ec74c56ca13fa7ccfb26326a8f0c3c30836`）与
  `doc-version-current.bim`（1.0.2，当前版本记录，SHA-256
  `7d235d2ef65596570ec366946820f88900bf7fc4a0ee9bc1b852fe98a74347de`）；
- S9 temp BIS 原型（语义对象/所有权/A1）；S8/S9 temp config 语义/真实 params；
- config packet 的 S0B-ARB-01 失败判据/关闭证据仍适用。

**关闭本 ADR 所需的新证据**：

1. ARB 签字的 schema ADR（含 `LubanDocumentVersion` 基类/容器/索引、S9 各对象
   基类/几何映射/索引、freeze 时点）；
2. 真实 BIS fixture：1.0.0/1.0.1 只读、1.0.2 当前、显式迁移、失败回滚；
3. config 2 配置（A/B）真实 params/suppression/visibility、cache 隔离/失效、
   inactive 写零写、删除级联 + audit、旧 fixture/迁移回滚；
4. 版本门 34 入口负例、pull/push/import 零写、TOCTOU 复测；
5. 代码/测试提交与 CI/真栈记录（gate-only，不发布）；
6. ARB/Legal/Release/Security 的对应签字（见 §5）。

---

## 5. 仍需的签字（精确）

> 以下签字均**尚未取得**；本 ADR 不预填人名/日期/结论。Owner D27 仅记录方向，
> 不等于冻结或 Stage 1 入口。

| 角色 | 必须签什么 | 当前状态 |
|---|---|---|
| **Owner** | D27 已记录“1.0.2 方向”和 config 方案 A；仍需在最终 freeze 包与 Stage 1 入口判定上签字 | 方向已批（D27）；最终 freeze/入口未签 |
| **ARB** | `LubanDocumentVersion` 最终 BIS 基类/容器/索引；S9 各对象最终基类/几何映射/索引；Part physical vs definition、Part/Body 跨 model 所有权；EDE subclass/uniqueness；stableId vs FederationGuid；historyPos reorder；config 容器/BIS/cache/inactive/A1 audit；schema additive/迁移/回滚；**freeze 时点**；temp schema 不提升 | **未签** |
| **Legal** | N7/GPL 内部使用 vs LAN distribution；若构成 distribution 的 notice/source offer；ACIS 重分发/出口边界（若涉及发布）；**不对 BIS 类选择作技术签字** | **未签**（详见 N7 文档） |
| **Release owner** | 无 release/tag/publish；artifact 处置；若未来发布的 SBOM/signature/attestation/provenance | **未签** |
| **Security owner** | 若未来发布/分发的 SBOM/provenance/attestation 与 artifact scan | **未签** |

**明确不宣称**：

- 本 ADR 不是 schema/BIS/port/ABI 冻结，不是 ARB/Legal/Release 签字；
- 不宣称 `LubanDocumentVersion` 的最终 BIS 基类/容器/索引已确定；
- 不宣称 config container 已实现、S9 对象已产品化；
- 不宣称 Stage 1 入口、N7/GPL 合规、发布或生产可用；
- 不改变 G0/G1/G2/G3；Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 6. 口径冲突与开放项（供 Owner/ARB 复核）

1. **D27“schema/BIS freeze 按 1.0.2 方向” vs 登记册“schema/BIS freeze open”**：
   本 ADR 将 D27 解释为**方向批准**，不是 ARB 签字或冻结生效；登记册 D19/D11/
   D18 与 U5/U6 的“freeze open”仍然有效。若 Owner 意图是立即冻结，需要另行
   书面说明并补齐 ARB 签字；本文不据此宣称冻结。
2. **Owner+ARB approved S9 A（owner acting as ARB）vs 最终 BIS 基类/容器**：
   已批准的是语义对象集/所有权/cleanup A1；最终 BIS 基类/几何映射/索引明确
   留给 schema ADR。不得把“S9 A 已批”扩展为“BIS 已冻结”。
3. **D27 接受本地/LAN 3 UNKNOWN 作为“冻结证据” vs Stage 1 仍需全部关闭**：
   本 ADR 把 3 UNKNOWN 视为已接受的证据边界，不视为 Gate 通过；Stage 1 入口
   仍要求 schema/port/ABI 冻结与 owner/ARB/legal 签字。
4. **schema 1.0.2 已实现 vs 最终 BIS 映射未定**：实现事实只能证明版本语义/
   门禁/迁移路径，不足以证明最终 BIS 基类/容器/索引；不得用实现替代 ARB 决策。
5. **config 方案 A 已批准方向 vs config container 未实现**：D27 批的是方向；
   config packet 的实现/关闭证据仍在进行，不能标记 config container 完成。
6. **`DOC_VERSION_MISMATCH` inbound 已由 R13 本地版本预检可达（unit/HubMock；真实栈 fixture 未跑）**：当前真实 pull/push 无
   client-declared version，不能宣称该状态已真栈覆盖；需在关闭证据中如实保留。

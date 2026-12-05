# ADR-G2-09：DocumentVersionGate 与持久 paramsVersion/schemaVersion

> 状态：**Proposed；Owner 2026-12-01 方案 A 授权 gate-only 实现；ARB/schema
> freeze 未签字、未冻结、不是发布授权。**
> 日期：2026-12-01
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §3.5/§4.2、
> `S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`、`STAGE-0-DECISION-REGISTER-2026-12.md`
> D19/D24、`AIRR-2026-12-GATE-ONLY-IMPLEMENTATION.md`
> 影响面：shared FeatureOp/FeatureTreeEntry、LubanCAD schema additive、FeatureRpc/
> FeatureService、DirectEditWriteGate、pull/push/import、旧 iModel fixture、cache key。
>
> **实现进展（2026-12-01；第一批已提交 `a72bb2e…`/`2d740b5…`，D27 第二批已提交（public `339d7824` / private `f9a097e`））**：schema 1.0.2 + `LubanDocumentVersion`
> store + 显式迁移已实现；版本门已接线 FeatureRpc/FeatureService/DirectEdit/
> PartStudioRegistry/push。**pull pre-apply 只读探测已实现**（目标 changeset
> 只读副本探测；no-op 不下发；HubMock 拒绝矩阵通过）；**push merge-pull 入站
> 预探测已实现**（IPC + auto-push sink）。**TOCTOU 已关闭**：core
> `pullAndApplyChangesets` 新增 `beforeApplyChangesets`（下载完成、本地事务
> 反转/native apply 之前），携带 core 固定 target；产品钩子仅比对预探测放行的
> target，不等即 fail-closed，不做二次下载。core 修改登记
> `docs/ITWINJS_CORE_MODIFICATIONS.md` §0.1。S6 负例矩阵覆盖 7 产品入口 × 5
> 状态，并补齐 createAssembly/saveChanges/SolidModeling 逐方法/读路径零写/
> rename 负例；createAssembly 已加强制单写租约 + `doc.write` ACL/PEP
> （enforce 下 fail-closed，默认 off 不变）。**后续闭合**：all-state #4/#5/#17/#18/#19、#25 18/18、
> #10/#11/#20/#21/#23；前端 DOC_VERSION 单元覆盖与 auto-push 终态；local-sink
> 策略单源化（`closeIModel`/重开前关闭/`finalizeSession` 共用 abandon-before-close）。
> **真实栈 E2E（2026-12-02，隔离栈）PASS（scoped）**：v1 legacy 后端 47/47
> （FeatureOp/preview/group、PartStudio create/rename/delete、direct-edit
> transform/boolean、saveChanges、pushChanges、createAssembly、undo/redo 均
> `DOC_VERSION_LEGACY_WRITE_BLOCKED`，briefcase SHA/Hub head/txn/只读 DB 快照
> 零写）、current 控制组 apply/preview/save/tree 正向、前端 Playwright 2/2；
> **v2 93/93**：真实 remote changesets（product export/upload 路径）验证 benign
> inbound 应用、positive push（index 3→4、parentId 正确）、legacy inbound
> `DOC_VERSION_LEGACY_WRITE_BLOCKED`、missing/higher/unknown/invalid 精确状态
> 拒绝且零本地/远端写；createAssembly ACL enforce 真栈：admin 允许、非成员
> 403 `AuthorizationDenied` 零写、Editor 撤权后重判拒绝、default-off 不变。
> live release 栈未变，隔离栈已 teardown。**OPEN：`DOC_VERSION_MISMATCH`
> inbound 经 pull/push 不可达（无 client-declared version；仅单测覆盖）；
> ARB/schema freeze 未签字**；gate-only 提交由 D27 授权，第一批已提交，
> 第二批已提交（public `339d7824` / private `f9a097e`）。
> 全 suite 288 files/3337 passed/1 expected/24 skipped（含 Windows 上跳过的
> Linux-only tests 及其余环境条件 skip）、tsc 0 错。legacy 写 init
> fail-closed，读不升级；尚未冻结/签字。

## 1. 背景与问题

S6 inventory 证明产品没有持久 `paramsVersion`/`schemaVersion`：FeatureProps/
FeatureOp/FeatureRpc 均无字段；`applyFeatureOp` 在版本判断前 `ensureInitialized`
（可能 import schema、建 init graph/body、push）；preview 也是 write-class；
direct edit 绕过 FeatureService；pull/push/import/cache/model 无版本门。
只加底层 `saveChanges` 门或只把版本放进 JSON params 都不能满足 P0-06。

## 2. 决策

### 2.1 持久版本对象（additive，1.0.2）

在 LubanCAD schema 增加一个文档级版本记录（候选名 `LubanDocumentVersion`，
最终 BIS 基类/容器由 schema ADR/ARB 决定）：

- `schemaVersion: string`（点分数字；当前 `1.0.2`）
- `paramsVersion: int`（当前 `1`；FeatureOp/params 语义版本）
- `migrationState: string`（`legacy | migrating | current | failed`）
- `migrationSourceVersion?: string`
- `updatedAt: string`

放在 root partition/DefinitionModel 下，按稳定 label 查找；不把版本只放
`JsonProperties`、local value 或 Feature params JSON。

### 2.2 门禁顺序

1. 读/打开：读版本对象；缺失/旧版 → read-only，返回稳定 code；未知更高 →
   fail-closed；**永不自动迁移**。
2. 写：在 `ensureInitialized`/`ensureWarm`/`preEvaluateDirty`/任何 EditTxn
   之前校验；缺失/旧版 → `DOC_VERSION_MIGRATION_REQUIRED`；更高/未知 →
   `DOC_VERSION_UNSUPPORTED`；请求/文档不一致 → `DOC_VERSION_MISMATCH`；
   零写拒绝。
3. 迁移：只显式 `mode=migration`，目标必须是当前版本；旧库先备份/快照，
   加版本对象/字段/默认 `main` port/默认 config overlay，幂等/audit/可回读；
   失败回滚到迁移前文件副本；禁止 schema 降级。
4. 新文档：创建时写当前版本；旧文档在迁移前只读。

### 2.3 入口覆盖（S6 34 入口）

`DocumentVersionGate` 在 FeatureRpc `applyFeatureOp`/`applyFeatureOps`/
`previewFeatureOp` 的 `ensureInitialized` 前；FeatureService `applyOpInternal`
defense-in-depth；DirectEditWriteGate/EditTools；pull 在下载后、native apply 前；
push 在统一 push/auto-push 前；import/schema/ensureInitialized/PartStudioRegistry；
model/batch/aspect/bulk 未全扫描前显式 UNKNOWN + fail-closed（见 S6 inventory）。
共享 `FeatureOp`/FeatureTreeEntry 增加版本字段需 shared 版本 bump + 双端同发布；
本轮不发布。

### 2.4 执行模式

首期 **shadow/observe**：记录决定与代码，不改变现有写行为；迁移工具与旧 fixture
通过后切 **enforce**。enforce 前不得宣称产品入口已封。cache key 必须包含
`schemaVersion/paramsVersion/revision`（与 config/solver/kernel key 组合）。

## 3. 备选方案

| 方案 | 结论 | 理由 |
|---|---|---|
| 只把 paramsVersion 放进 Feature.params JSON | 拒绝 | 无 schema 约束/迁移/查询，违反 P0-06 |
| 只加 `saveChanges` 底层门 | 拒绝 | 初始化/preview/push 已先写 |
| 依赖 schema 自动升级 | 拒绝 | 无显式迁移/回滚/旧 fixture |
| 文档级版本对象 + 各入口前置 gate | 采用 | additive、可迁移、可审计、覆盖 34 入口 |

## 4. 后果/风险

- 旧 iModel 在迁移前写被拒；需要迁移工具/备份/回滚与旧 1.0.0/1.0.1 fixture。
- schema additive 仍需 ARB 决定基类/容器/索引/冻结时机；不得把 S9 temp schema
  直接提升。
- 迁移期间需旧客户端双读；shared/backend 版本必须配对。
- 不能因 gate 绕过租约/ACL/审计；版本门是附加门。
- 不解决 N7/GPL/legal、N6/ShengMo、N8/N9/N10；不宣称 Stage 1。

## 5. 测试与证据

- 单元：DocumentVersionGate 18/18（已实现，未接线）；新增 provider/wiring 测试。
- StandaloneDb：1.0.0/1.0.1 旧库只读；显式迁移；缺版本写拒绝；未知高版本拒绝；
  迁移失败回滚；cache key/失效。
- 真栈：34 入口负例（legacy/downgrade/unknown/higher）、preview 零写、
  pull 未 apply、push 前拒绝、direct edit 前拒绝。
- 证据：version element 哈希、旧 fixture 哈希、迁移 audit、失败回滚日志。

## 6. 不宣称

- 不宣称 schema/port/ABI 冻结、ARB 签字、Stage 1 入口、产品写入口已封；
- 不宣称 N7/GPL/legal 或发布；
- 不宣称只靠本 ADR 完成 S6；provider/wiring/migration 仍需实现与真栈证据。

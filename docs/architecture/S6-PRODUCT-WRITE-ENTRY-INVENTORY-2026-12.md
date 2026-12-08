# S6 产品写入口 Inventory（2026-12）

> 状态：**只读分析 / Proposed；不是实现、不是冻结、不是产品 gate 证据。**
> 日期：2026-11-30
> 目的：为 Stage 1 的 schema/paramsVersion 产品 gate 找出所有顶层写/import/push
> 入口与插入点；避免把 temp StandaloneDb 的 7 入口 gate 误当成产品已封。
> 范围：公共仓路径 + 私有后端**类别/符号**（不写私有绝对路径、源码、密钥或
> native 证据）。未读到的项标 **UNKNOWN**，不猜测。
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §3.3/§4.2、
> `STAGE-0-DECISION-REGISTER-2026-12.md` D19/U10、
> `ADR-G2-05`/`ADR-G2-08`、`S6w` temp gate 证据 V3。

---

## 1. 结论

- 产品确实存在多条写路径：shared FeatureOp/PartStudio RPC、私有 FeatureService/
  registry、IPC save/pull/push、editor 直改 IPC、schema/import/migration、model API、
  前端 UI。**当前没有产品级 schema/paramsVersion 校验**。
- temp S6w 只覆盖临时 StandaloneDb/EditTxn 的 element/relationship/
  importSchemaStrings 7 个入口；**不能代表产品入口已封**。
- 最高风险不是“忘了某个 RPC”，而是三个结构问题：
  1. 产品 schema/FeatureProps/shared FeatureOp 目前**没有持久 `paramsVersion`/
     `schemaVersion` 字段**，gate 无处落；
  2. `FeatureRpcImpl.applyFeatureOp` 在版本判断前调用 `ensureInitialized`，后者会
     import schema、建 init graph/body、甚至 push；preview 也走 write-class 初始化；
  3. direct edit 走 `EditTools.startCommand` + editor IPC，完全绕过 FeatureService；
     现有 `DirectEditWriteGate` 只有 session/ACL/lease，没有 schema/paramsVersion。
- 因此 S6 产品 gate 必须是 **DocumentVersionGate + 各入口前置检查**，不能只在
  `saveChanges` 或底层 EditTxn 加一层。

## 2. 顶层入口矩阵

| # | 入口类别 | 写类型 | 现有版本校验 | 建议 gate 位置 | 状态 |
|---|---|---|---|---|---|
| 1 | shared `LubanFeatureRpcInterface.applyFeatureOp`（FeatureOp：insert/update/delete/suppress/reorder/sketch/variables/undo/redo） | feature/params/geometry | 无；仅 auth/lease/scope | `FeatureRpcImpl.applyFeatureOp` 在 `ensureInitialized` **之前**；`FeatureService.applyOpInternal` 在 `ensureWarm`/txn 前做防御校验 | 未覆盖 |
| 2 | `applyFeatureOps`（C7 组） | feature/params/geometry | 无 | 组入口先整组校验，再复用 #1 | 未覆盖 |
| 3 | `previewFeatureOp` | 预览；可能触发 schema/init/push 隐写 | 无；preview 为 write-class | preview handler 在 `ensureInitialized` 前 fail-closed，不偷偷初始化 | 未覆盖 |
| 4 | PartStudio create/rename/delete RPC | schema/import/model/body/metadata/push | 无；仅租约/mode | RPC/registry 入口在 `LubanCadSchema.importTo`、model/body insert、push 前 | 未覆盖 |
| 5 | renameFeature/renameBody | feature 元数据 | 无 | RPC/service rename，txn 前 | 未覆盖 |
| 6 | acquire/release write lease | 租约（非模型） | N/A | 不需要版本门；保留现有租约门 | N/A |
| 7 | 后端 IPC `saveChanges` | 提交 pending 直改/params/geometry | 无 | IPC save 前；但不能替代各写源前置 gate | 未覆盖 |
| 8 | 后端 IPC `pullChanges` | changeset import → schema/params/geometry | **无 pre-apply 版本门** | wrapper 下载后、native apply 前校验 incoming schema/params；未知/旧版 fail-closed | 不支持 |
| 9 | 后端 IPC `pushChanges` / auto-push | push changeset | 无 | 统一 push wrapper 在 `pushChanges` 前；覆盖手工/自动 | 不支持 |
| 10 | 后端 reverseTxns/reverseAll/reinstate/restart | undo/redo/local state/geometry | 无版本门；cache 失效 | 保留 cache 失效；下一次写 op 前 gate | 未覆盖 |
| 11 | openBriefcase/openCheckpoint/openStandalone/openSnapshot | open；core 是否自动 schema upgrade **UNKNOWN** | 未见 app 级版本门 | open 后、任何写前 gate；需 read-only 验证 core 行为 | UNKNOWN |
| 12 | downloadBriefcase/version briefcase | 本地文件下载 | 文件级 | 打开后 schema gate；不替代版本门 | N/A/UNKNOWN |
| 13 | createAssembly | model 创建 + save | 无 | handler 在 `PhysicalModel.insert`/save 前 | 未覆盖 |
| 14 | 后端 `LubanRpcImpl.push/pull` | 当前抛错桩；若启用则 push/import | 无 | 若启用，复用 #8/#9 wrapper | 不支持 |
| 15 | external saved views/camera sidecar | 文件 sidecar，不是 schema/params | N/A | 文件权限/路径门 | N/A |
| 16 | schema import/ensureInitialized | schema import、init graph/body、init push | **非 fail-closed**：只按 schema/class 存在性幂等早退，未知高/legacy 不拒 | 统一 DocumentVersionGate 在 `importTo`/ensureInitialized 前；legacy 显式 migration 或 fail-closed | 未覆盖 |
| 17 | FeatureService applyOpInternal（insert/update/delete/suppress/reorder/sketch/variables/undo） | feature/params/geometry/OpLog/EDE | 无；仅租约/mode/zod 形状 | service 入口在 `ensureWarm`/EditTxn 前；RPC 层双保险 | 未覆盖 |
| 18 | reparameterizeBody | body geometry/feature 状态 | 无 | 方法内 txn 前；方法内门已测（#18 all-state 真实 DB）；产品 RPC 暴露未发现 | 已覆盖（方法内）；暴露 N/A |
| 19 | PartStudioRegistry create/rename/remove | schema import/model/body/metadata/tombstone/model delete | 无 | registry 入口在 import/EditTxn/push 前 | 未覆盖 |
| 20 | maybePush/pushQuietly（init/migration/create/rename/delete） | push | 无 | 统一 push wrapper，与 #9 共用 | 不支持 |
| 21 | PartStudioMigration.replayPartStudio | migration/import 写目标 | 仅 target mode；无 schema/paramsVersion | migration 入口在目标写前；显式 migration mode | UNKNOWN |
| 22 | FeatureEngine.writeBodyFromCache/rebuildAll/rebuildBody + AsyncFeatureEval | geometry writeback/EDE indirect | 无 | 不作为独立用户入口；上层 gate 后仍须 planner 控制 | 未覆盖 |
| 23 | FeatureOutputCache | 非写入口；cache 键风险 | **键无 paramsVersion/revision/changeset** | undo/pull/写 op 后失效；Stage 1 纳入版本/revision | 未覆盖（高风险） |
| 24 | editor `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc` | direct geometry/params | 无；DirectEditWriteGate 仅 session/ACL/lease | `EditCommandAdmin`/`EditWriteGuard.beforeWrite` 或 DirectEditWriteGate 加 schema/paramsVersion | 不支持 |
| 25 | SolidModeling 写方法（boolean/sew/thicken/cut/emboss/imprint/deleteSubEntities/transformSubEntities/blend/chamfer 等，`writeChanges=true`） | direct geometry | 无 | 同 #24；未知写方法默认 fail-closed 分类 | 不支持 |
| 26 | DirectEditWriteGate/DirectEditGuard/EditorOwnership | 直改门禁/打标 | 仅 session/ACL/lease | 扩展 `assertDirectEditWrite`，命令执行前读 schema/paramsVersion | 未覆盖 |
| 27 | 前端 FeatureOp hooks | UI 写 FeatureOp | 前端仅 readonly/租约 | 服务端 gate 权威；前端只 preflight/提示 | 未覆盖 |
| 28 | 前端 sketch/variables/feature/sidebar dialogs | updateSketch/constraint/insert/delete/updateVariables | 无 | 全部经 FeatureRpc → 服务端 gate | 未覆盖 |
| 29 | 前端 PartStudio hooks | create/rename/delete | 无 | FeatureRpc/PartStudioRegistry gate | 未覆盖 |
| 30 | DXF import（前端解析→updateSketch） | sketch 写 | 无 | 经 updateSketch FeatureOp gate | 未覆盖（路由可覆盖） |
| 31 | 前端直改工具（delete/transform/mirror/pattern/curve/sketch/solid/subentity/project location） | direct edit | 无 | 同 #24/#25 标准 EditTools + editor guard | 不支持 |
| 32 | E2E test hook `callFeatureRpc`/`flushAutoPush` | 测试钩子（VITE_E2E_HOOKS） | 无 | 不作为产品入口；E2E 仍走服务端 gate | N/A |
| 33 | Agent/MCP | 公共仓无实现，仅设计骨架 | UNKNOWN | MCP dispatcher 必须复用 FeatureRpc/FeatureService gate；禁止第二写管道 | 不支持/UNKNOWN |
| 34 | model/batch API（deleteModel/createAssembly/aspect/bulk） | model/批量 | 无 | native API 前统一 gate；aspect/bulk 未全量扫描 | 未覆盖/UNKNOWN |

## 3. 高风险项（优先 Stage 1）

1. **没有持久 `paramsVersion`/`schemaVersion`**：产品 schema/FeatureProps/FeatureOp
   都缺字段；temp gate 的 `paramsVersion` 只存在于临时 schema。Stage 1 必须先加字段/
   迁移/旧 fixture。
2. **初始化先于版本判断**：FeatureOp/preview → `ensureInitialized` → schema import/
   init graph/body/push；gate 必须在 `ensureInitialized` 之前。
3. **直改绕过 FeatureService**：editor IPC 只受 DirectEditWriteGate 的 session/ACL/
   lease；必须把版本门加进该 guard。
4. **pull 无 pre-apply 版本门**：incoming changeset 可能在判断前已应用；需 download
   后、native apply 前 gate（或利用 apply hook）。
5. **push/auto-push 无版本门**：init/migration、PartStudio create/rename/delete 都能
   把未知版本推走；统一 push wrapper。
6. **schema importTo 非 fail-closed**：只按存在性幂等早退；未知高版本/legacy 没拒。
7. **cache 键缺版本/revision/changeset**：undo/pull 依赖显式失效；旧缓存可能写回
   stale geometry。
8. **model API/assembly/open 行为 UNKNOWN**：deleteModel/PhysicalModel insert/open
   是否自动 schema upgrade 未确认；Stage 1 先 read-only 验证。
9. **migration 暴露 UNKNOWN**：replayPartStudio 未见非测试调用方；若暴露必须先
   gate target version。
10. **MCP/Agent 无实现**：未来 dispatcher 必须复用同 gate，禁止第二写管道。

## 4. 建议 gate 架构（Stage 1）

```text
DocumentVersionGate
  - open 后 / 任何写前读取 schemaVersion + paramsVersion
  - unknown high / legacy-unmigrated / missing -> fail-closed
  - 显式 migration mode 例外，写 migration receipt

FeatureRpcImpl.applyFeatureOp/applyFeatureOps/preview
  -> DocumentVersionGate before ensureInitialized
  -> FeatureService.applyOpInternal defense-in-depth before ensureWarm/txn

PartStudioRegistry.create/rename/remove
  -> DocumentVersionGate before importTo/model/body/push

DirectEditWriteGate.assertDirectEditWrite
  -> DocumentVersionGate before command execution

pull wrapper
  -> schema/params check after download, before native apply
  -> L2 recompute after rebase

push wrapper
  -> DocumentVersionGate before pushChanges
  -> schema/paramsVersion included in changeset/release metadata

cache
  -> key includes paramsVersion/schemaVersion/revision/changeset
  -> invalidate on undo/pull/push/migration

MCP/Agent dispatcher
  -> reuse FeatureRpc/FeatureService gate; no second write path
```

## 5. Stage 1 验收

- 每个矩阵入口有 negative test：未知高 schema/params、legacy 未迁移、downgrade
  在 native 写前拒绝，schema/nodes/edges/geometry 快照不变。
- `ensureInitialized`/preview 不得在 gate 前隐写；PartStudio create 不得在 gate 前
  import schema/model/push。
- direct edit 的 `writeChanges=true` 方法全部经 DirectEditWriteGate + 版本门。
- pull/push 有 pre-apply/pre-push 证据；cache key 含版本/revision。
- 旧文档迁移/fixture/回滚；migration 只在显式模式写。
- 产品入口 inventory 与 gate 插入点同 PR 更新；临时 S6w 7 入口 gate 作为底层
  defense-in-depth，不作为产品 gate 的替代。

## 6. 不宣称

- 本清单是只读分析，不是产品 gate 实现，不声称产品写入口已封。
- 未读到的入口标 UNKNOWN，不猜测；aspect/bulk/model/assembly 未全量扫描。
- 不改变 G0/G1/G2/G3；不替代 owner/ARB/法务签字。

## 7. 2026-12-01 再审计（工作树）

> 只读复核，不是提交/发布证据。全量 279 files / 3221 passed / 1 expected /
> 24 skipped、tsc 0 错。gate 第一批已提交（public `a72bb2e…` / private
> `2d740b5…`），D27 第二批 config/N10/N9 已提交（public `339d7824` / private `f9a097e`）。

| 状态 | 入口 |
|---|---|
| 已闭（负例 + 证据） | #1/#2/#3/#7/#8/#9/#13/#16/#24/#26；#4/#5/#17/#18/#19 all-state 真实 StandaloneDb；#25 18/18 write-optional + `isEditWriteMethod`；#10 undo/redo/reinstate/restart 七个入口 all-state 门禁；#11 rw open legacy 不升级 + openStandalone/Snapshot 稳定拒绝；#20 auto-push/pushQuietly 稳定码诊断（本地提交保持）；#21 replayPartStudio 目标/源版本门 + 零写；#23 cache changeset guard + 显式 epoch + 迁移失效矩阵 |
| 服务器已覆盖、前端单元已补、E2E 缺 | #27–#31 均经服务器门；前端已补五类 `DOC_VERSION_*` 拒绝的可见性与零本地变更测试；`useAutoPush` 对 DOC_VERSION 拒绝为终态、停止重试 |
| 真实栈 E2E（2026-12-02，v1） | 隔离栈 + legacy/current fixture：后端 **47/47**（FeatureOp/preview/group/PartStudio/direct-edit/save/push/createAssembly/undo/redo 均稳定拒绝，文件 SHA/txn/read-only 快照零写）；前端 Playwright **2/2**（apply/preview 拒绝、树/列表不变、autosave idle、Hub head 不变） |
| 真实栈 E2E（2026-12-02，v2） | **93/93**：真实 remote changesets（product export/upload）验证 benign inbound 应用、positive push（index 3→4、parentId 正确）、legacy inbound 拒绝、missing/higher/unknown/invalid 精确状态拒绝，25 项零写断言；createAssembly ACL enforce：admin 允许、非成员 403 `AuthorizationDenied` 零写、Editor 撤权后拒绝、default-off 不变；live 栈未变、隔离栈 teardown。`DOC_VERSION_MISMATCH` inbound 已由 R13 本地版本预检可达（无 client-declared version；unit/HubMock；真实栈 fixture 未跑） |
| 未门禁/政策 | 本地写 sink 策略已单源化（`closeIModel`/重开前关闭/`finalizeSession` abandon-before-close，6/6 真实 StandaloneDb；Hub push 结构性未测）；#33 MCP 无实现；#34 aspect/bulk 无实现（createAssembly 已按 #13 覆盖） |
| N/A / 未来 | #6/#12/#14/#15/#22/#32；#21 仍无产品调用方（门已加）；#34 未来 API 必须复用同 gate |

**残余处置（2026-12-02，D27 后）**：

- S6 gate 测试与 harness 已按 D27 授权提交/推送（第一批 public `a72bb2e…` /
  private `2d740b5…`；后续 public `339d7824` / private `f9a097e`），不再列为提交阻塞。
- `DOC_VERSION_MISMATCH` inbound 保持单测：pull/push 没有 client-declared request
  version，当前协议下不可达；关闭需二选一：加入显式请求版本握手并补真实栈负例，
  或由 Owner/ARB 书面接受该残余（不得宣称 34 入口已全闭）。
- #33 Agent/MCP 无产品实现；未来 dispatcher 必须复用 FeatureRpc/FeatureService gate，
  当前不是入口、也不是已闭入口。
- #34 aspect/bulk API 无产品实现（createAssembly 已按 #13 覆盖）；未来 API 必须复用同
  gate，当前记未来/UNKNOWN，不得计入 34 入口全闭。
- schema/BIS/ARB 签字与 Stage 1 入口判定仍独立 OPEN。

#27–#31 前端真实栈拒绝、#1/#2/#3/#7/#8/#9/#13/#24/#25 的 legacy 拒绝与 current
正向已在 v1；inbound、push、hostile 状态与 createAssembly ACL 已在 v2 覆盖，
证据见 controlled store `refresh-20261202/stage0b-realstack-e2e-v2-20261202.json`。

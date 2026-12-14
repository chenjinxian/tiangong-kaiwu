# AIRR — R1-2 History/Command/Read 底座（单一 HistoryRow / InputEdge / OutputPort / FeatureCommand）

> **状态：Proposed（未批准）。本文件是 AIRR 草案，不是 ADR、不是接口冻结、不是实现、
> 不是证据、不是 QA/CCB/ARB/Legal 签字、不是发布。未经 Owner 明确授权不得写实现代码。**
>
> **独立评审（2026-12-14）**：未参与起草的独立子代理完成多轮技术复核，当前稿无 BLOCK；
> 仍为 Proposed/未批准，不替代 Owner/CCB/ARB/QA 签字。
>
> - 日期：2026-12-14。
> - 关联需求：[R0 allowlist 与 R1 切片计划](R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md)
>   §4 **R1-2 行**（history/command/read 底座）；
>   [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md)
>   **DR-2/DR-3、TR-3**；[特征树深挖](FEATURE-TREE-DEEP-DIVE-AND-REFACTOR-2026-12-14.md)
>   §3 R1-2 行与 §4 TR-3 建议。
> - 预计影响仓：`luban-cad/packages/shared`（主）；私有 backend（`link:` 配对编译，类别级）；
>   `luban-cad/apps/web`（`getHistoryTree` 诊断读面的类型导入）；`docs`（冻结/索引/账本同批）。
> - 是否需要 ADR：**是**。本切片实质改变 `HistoryRow`/`InputEdge`/`OutputPort`/命令与 undo 的
>   共享契约形状，并引入 `onMissingInput`、`paramsRef`/params locator、scope 级 rollback cursor；
>   这些属 DR-2/DR-3/TR-3 的实现层语义，需 ADR amend 并由 ARB/CCB 记录（见 §10）。
>
> **前置基线（引用，不重算、不改变、不宣称状态）**：
> - 文档记录的 R0 allowlist 门与 [AIRR-R1-1a](AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md)
>   identity/refs 命名基线，仅作为 R1-2 的输入；代码事实是
>   `LubanFeatureRpcInterface.interfaceVersion = "1.95.0"`
>   （`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:3084`）。
>   **其批准、合并、签署、push、预发布候选等状态以 [INTERFACE-FREEZE-MATRIX](INTERFACE-FREEZE-MATRIX.md)
>   与 CCB 记录为准；本文件不重述、不据此宣称任何实现/证据/冻结/发布。**
> - Gate 快照（引用，不重算）：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
>   无 release；能力账本 full=0；v1 仍是产品默认写路径；`getFeatureTree` 仍是唯一产品树读。
> - 本轮为只读检索 + 文档起草：未改产品代码、未运行构建/测试/真栈、未 commit/push/publish。
> - 公共仓边界：只写仓库相对路径与类别级私有后端事实；不含私有源码、私有路径、密钥、
>   native 构建证据或客户数据。

---

## 1. 目标与验收

### 1.1 目标

在 **shared 契约层**（不实现产品读模型、不实现 R2 后端持久化、不切产品默认路径）把
history / command / read 收敛为**一套 canonical 形状 + 一个显式 legacy 只读面**：

1. **一个 `HistoryRow`**：owner 判别联合（feature / sketch / none）、`inputs`（含显式
   `onMissingInput`）、`outputs`（显式 `(rowId, portId)`、每 port `outputRevision`）、
   `paramsRef`（`paramsDigest` + params locator）、scope 级单 rollback cursor 与行级
   suppression 的归属契约；合并 `HistoryRowV192` 的 sketch owner/input/output 扩展，
   不再保留第二行形状。
2. **一个 `InputEdge` / `OutputPort`**：合并现有“row outputs / `HistoryPortV1` /
   `HistoryPortV192`”三种 ports 形状；单输出 `main` 只作为**有边界、fail-closed**的兼容
   窗口；多输出必须显式 ports，禁止“第一个/唯一输出”隐式选择。
3. **一个 `FeatureCommand`**：preview/commit 同一 plan，`planDigest`，idempotency key +
   receipt，一个 journal、一个 undo group；禁止第二套 command/evaluator/journal。
   现有 `feature-executor.ts` 的 reference evaluator 移出 production export/生产路径，
   只保留为内部参考/测试模型；生产 evaluator 归 R2 私有后端。
4. **合并重复 command/evaluator 契约**：`command.ts`、`history-preview.ts`、
   `feature-executor.ts`、`FeatureOp`/`previewFeatureOp`/`applyFeatureOp`、
   sketch create/delete 幂等与 edit base pins（经适配层）与 `history-undo-group.ts` 在 shared 层收敛到同一组
   `FeatureCommand` / `CommandPlan` / `CommandReceipt` / `CommandJournal` / `UndoGroup`
   契约；read model 与 write model 共用同一 `HistoryRow` 单位。
5. **本切片只做 shared 底座**：定义 DTO/严格 parser/纯 plan/错误码/兼容解码，
   不做 `getDocumentReadModel` 产品读、不做 BIS 持久化、不做 UI/树切换、不做真栈 E2；
   这些分别留给 R2（backend）与 R3（web）。

### 1.2 可观察验收标准（实现 PR 判据）

| # | 验收项 | 判据 |
|---|---|---|
| A1 | 单一命名 | 目标模块（`history-contract`/`history-ports`/命令/undo/read）不再导出 `HistoryRowV192`、`HistoryPortV192`、`HistoryTreePortV192`、`HistoryRowInputRefV192`、`SketchOutputRefV1` 等第二形状；旧对象只以 `Legacy*`/只读适配器存在；无新增 V1/V2/V3/V192 代际标识符 |
| A2 | 单一行 | 一个 `HistoryRow` 同时表达 feature/sketch/其他 owner；`onMissingInput`、按 kind 判别的 `paramsRef`、scope 级 cursor 有显式字段与严格校验；旧 `history-tree-read/1`、`/2` 只作为旧 envelope 版本解码，其中 canonical/deferred 行仍解码为 canonical 类型，只有 legacy 行进入 `legacyRows`，不得把整个结果标为 legacy |
| A3 | 单一 ports | `InputEdge` 与 `OutputPort` 各只有一种形状；`(rowId, portId)` 显式；每 port 有 `outputRevision`；多输出无显式 specs、重复 port、缺 port、隐式 `main` 误用、sketch/feature owner 混用全部 fail-closed |
| A4 | 单一命令 | 一个 `FeatureCommand` 覆盖 preview/commit；preview 与 commit 对相同输入产出同一 `planDigest`；同 idempotencyKey 同 payload 返回原 receipt、不同 payload 零写拒绝；一个 commit 只形成一个 undo group |
| A5 | 单一 journal/undo/evaluator | 只有一个 `CommandJournal` 与一个 `UndoGroup` 权威；session undo 仅保存有序 `undoGroupId` 引用（派生列表），不是第二套 undo 形状；`history-preview` 不另立 journal；`feature-executor` 不再从 production barrel 导出，生产模块不 import 它；无第二 evaluator 契约 |
| A6 | 构建/配对 | shared build/typecheck/test 全绿；lint 无新增错误；web 诊断导入编译；私有 backend 配对分支 `link:` 编译（类别级）；未执行的真栈项写“未执行” |
| A7 | 冻结/生成物 | `check-modeling-freeze`、`check-contract-freeze`、`check-rpc-validator-freeze`、`check-v1-freeze`、`check-contract-bundle --mode ci`、`check-naming-allowlist --check` 全绿；bundle/freeze/OpenAPI/naming baseline 与 `interfaceVersion` 同批更新；naming baseline 标识符净减少 |
| A8 | 回滚 | 实现为单一 shared 原子提交（外加同批冻结/基线/消费方）；整体 revert 可回滚；无数据迁移、无 schema 变更、无 shadow/双读/双写 |

### 1.3 非目标（明确不做）

- 不实现产品读模型 `getDocumentReadModel`（R3），不切换 `getFeatureTree` 产品树，
  不删除 `getFeatureTree`（属 2.0 paired breaking）。
- 不实现 R2 后端持久化、BIS/journal/undo/cursor 的原子事务、checkpoint/NamedVersion、
  expectedHead push；不新增/删除 RPC 方法。
- 不做 RegionRef ID+signature / live+pinned、SketchSolveInput/Result/View、草图
  preview/idempotency（R1-3，另立 AIRR）。
- 不做 17 canonical FeatureDefinition / 22 legacy 映射（R1-4，另立 AIRR）。
- 不做 2.0 wire rename（`kind:"v2"`、`rpc-v2/*`、`persistent-ref-v2/*` 字符串值不变）。
- 不迁移旧文档、不删除 V1 写路径、不改 native/几何内核、不改 GRPC/GS 协议。
- 不发布、不 push、不打 tag；不宣称 1.92 回滚对或 2.0 paired release 已建立。

---

## 2. 现状与只读证据（2026-12-14）

### 2.1 现状模块与体量（只读）

| 模块 | 行数 | 导出/角色 | 生产消费者（shared 内） | 说明 |
|---|---:|---|---:|---|
| `modeling/history-contract.ts` | 2,203 | `HistoryRow`、`OutputRef`、input/output、path/rollback/fault 校验 | 9+（`assembly`、`gs-protocol`、`interop`、`mate`、`metadata`、`params-envelope`、`query-v2`、`reference-target`、`history-sketch-owner-v192`） | canonical row 但**无 owner union、无 `onMissingInput`、无 `paramsDigest`/locator、无 scope cursor** |
| `modeling/history-sketch-owner-v192.ts` | 2,770 | `HistoryRowV192`、`HistoryPortV192`、`SketchOutputRefV1`、独立 `SketchOutputRevision` | 经 barrel 导出；web 诊断 | 1.92 sketch owner 扩展，形成第二行/端口形状 |
| `modeling/history-ports.ts` | 712 | 多输出显式 port builder / 校验 | 经 barrel | 只产 `HistoryPortV1` 投影；不解决第三形状 |
| `modeling/history-schema.ts` | 1,161 | `HistoryPortV1`、`HistoryTreeRowV1`、legacy tree 投影、`LEGACY_MAIN_PORT_ID` | 经 barrel；`history-ports`/`history-edit` 等 | 特征 port 形状；单输出 `main` |
| `modeling/history-edit.ts` | 748 | insert/delete/reorder/rollback-clip 纯 plan | 无 barrel（内部） | 只产 plan，不持久 cursor（`:173-185`） |
| `modeling/history-state.ts` | 1,341 | suppress/unsuppress/fault/pending 纯 plan | 无 barrel（内部） | 行级状态 plan；无 scope 状态 |
| `modeling/history-preview.ts` | 1,951 | preview/commit 同一 plan、`planDigest`、receipt | 无 barrel（内部） | 已是“preview=commit”正确形态，但未与命令契约合并 |
| `modeling/history-undo-group.ts` | 1,416 | `UndoGroupV1`、member、open/append/close/undo plan | 无 barrel（内部） | 已有单一 undo group 形状，但与 `command.ts` session stack 并存 |
| `modeling/history-tree-read.ts` | ~1,300 | `HistoryTreeReadResultV1`、legacy 投影 | 经 barrel；RPC 返回 | 读 envelope；`source` 诚实分类 |
| `modeling/history-storage-mapping.ts` | 322 | 9 logical rowKind ↔ BIS storage discriminator | 经 barrel | design-only，不写 BIS |
| `modeling/command.ts` | 2,668 | `CommandEnvelope`/`CommandReceipt`/`CommandJournal`/`CommandSession`/idempotency | `export * as commandContract` | 第二套 command/journal/undo 形状 |
| `modeling/feature-executor.ts` | 3,074 | `OrderedHistoryModel`/`OrderedHistoryEvaluator` reference model | `export *`（barrel）；`direct-edit.ts` import 类型 | 纯参考模型，却被 production barrel 导出 |
| `modeling/feature-port-read.ts` | 1,135 | `FeaturePortReadV1 = HistoryPortV1` 等只读别名 | 无 barrel（内部，test-only） | 证明 port 形状已别名化但未收敛 |
| `modeling/output-revision.ts` | 192 | `OutputRevision`、`HistoryContractError` | 经 `history-contract` 重导出 | 单一 revision 域原语 |
| `modeling/params-envelope.ts` | 1,109 | `ParamsEnvelope`、`paramsDigest`、`FeatureOp` 投影 | 经 barrel；RPC `v2-fields` | digest 已有单一实现，但 `HistoryRow` 未引用 |

### 2.2 关键事实（file:line）

**A. `HistoryRow` 与输入/输出形状**

- `HistoryRow` 定义：`rowId`/`historyPosition`/`rowKind`/`status`/`featureInstanceId?`/
  `definition?`/`instancePath?`/`inputs`/`outputs`/`suppression`/`rollback`/`fault?`/`pending?`
  （`history-contract.ts:369-383`）。**没有** `owner` 判别联合、`onMissingInput`、
  `paramsDigest`/params locator；grep `paramsDigest`/`onMissingInput` 在
  `history-contract.ts` 无命中。
- `HistoryRowInputRef`：`inputId`/`sourceRowId`/`portId`/`optional?`/
  `expectedOutputRevision?`/`expectedKind?`/`sourceInstancePath?`
  （`history-contract.ts:308-324`）；`optional` 的语义是“consumer 可在无此输入时求值”，
  但契约仍对 active consumer fail-closed（测试 `history-contract.test.ts:686-711`
  “never treats an input as implicitly optional for an active consumer”）。
- `HistoryRowOutputRef`：`portId`/`output`/`validity`/`lastHealthyOutputRevision?`
  （`history-contract.ts:327-333`）。
- `OutputRef` 使用 `scope: UnpinnedRefScope` + `featureId: FeatureInstanceId` +
  `portId` + `outputRevision` + `kind` + `bodySetId?` + `instancePath?`
  （`history-contract.ts:287-296`）；即 canonical history 仍依赖 v1 `UnpinnedRefScope`
  （import 见 `history-contract.ts:76-83`）。
- 行字段白名单 `HISTORY_ROW_KEYS`（`history-contract.ts:1256-1270`）、
  `INPUT_KEYS`（`:1272-1280`）、`OUTPUT_KEYS`（`:1282-1287`）；
  identity 行 kind 集合 `FEATURE_INSTANCE_ROW_KINDS` = feature/directEdit/
  mateConnector/compositePart（`:1289-1295`）。
- `HistoryRowV192` 在 `HistoryRow` 基础上加 `sketchId?` 并扩宽 input/output
  （`history-sketch-owner-v192.ts:495-500`）；`HistoryRowInputRefV192`
  （`:481-488`）扩宽 `expectedKind`/`expectedOutputRevision` 并加
  `sourceRegionRef`/`sourceCurveId`/`sourceVertexId`；`HistoryRowOutputRefV192`
  （`:449-458`）；`SketchOutputRefV1`（`:428-439`）。
- sketch 输出 revision 是**独立 brand** `SketchOutputRevision`
  （`history-sketch-owner-v192.ts:339-341`），与 feature `OutputRevision` 刻意不可互换。
- sketch port 固定四类 `regions/curves/wires/points`、cardinality `{min:0,max:null}`、
  role 恒 `additional`（`history-sketch-owner-v192.ts:239-265`）。

**B. 三种 ports 形状**

1. row outputs：`HistoryRowOutputRef` / `HistoryRowOutputRefV192`（上文）；
2. 特征 port 投影：`HistoryPortV1` = `{featureId, featureIdKind, portId, revision, kind,
   cardinality, role}`（`history-schema.ts:253-262`），tree row 为
   `HistoryTreeRowV1 {row, treeIndex, ports}`（`:269-275`）；
3. sketch port 投影：`HistoryPortV192` = `{ownerKind:'sketchId', sketchId, portId,
   revision, kind, cardinality, role}`（`history-sketch-owner-v192.ts:507-516`），
   并集 `HistoryTreePortV192 = HistoryPortV1 | HistoryPortV192`（`:519`）。
- 单输出 `main`：`LEGACY_MAIN_PORT_ID = 'main'`（`history-schema.ts:126`）、
  `SINGLE_PORT_CARDINALITY`（`:137-141`）、`mainPortFromSingleOutput` /
  `synthesizeLegacyMainPort`（`:871-928`）。
- 多输出显式 specs：`HistoryMultiOutputPortSpecV1 {portId, role, cardinality?}`
  （`history-ports.ts:171-176`）；`buildMultiOutputPortsV1` 只从
  `row.outputs[]`/`row.featureInstanceId` 取 owner/kind/revision，specs 只贡献
  role/cardinality（`history-ports.ts:440-470`）；缺少显式 specs 即
  `history-schema/multi-output-requires-explicit-ports`（`:452-467`）。
- `feature-port-read.ts` 已把 `FeaturePortReadV1` 定义为 `HistoryPortV1`、
  `FeaturePortOutputReadV1` 定义为 `HistoryRowOutputRef`（`:99-112`），说明“一个形状”
  已被别名化，但三形状仍未合并。

**C. command / preview / evaluator 重复**

- `command.ts`：`CommandEnvelope` 含 `opId`/`baseRevision: JournalToken`/`actor`/
  `sessionId?`/`groupId?`/`config`/`payload`/`payloadHash?`/`idempotencyKey`
  （`:161-171`）；`CommandReceipt`（`:178-208`）；`CommandJournal`（`:289-310`）；
  `CommandSession` 含 `stack`/`redo`（`:330-347`）；提交入口
  `submitCommand`（`:1356-1540`）、`previewCommand`（`:1545-1585`）。journal 顺序与
  “stale base 零写”在文件头声明（`:31-38`）。
- `history-preview.ts`：plan/receipt 版本（`:139-151`）；`HistoryPreviewPlanV1`
  含 `base`/`intent`/`rows`/`order`/`summary`/`planDigest`（`:341-351`）；
  `HistoryPreviewReceiptV1`（`:380-386`）；`planHistoryPreview`（`:1705`）；
  `commitHistoryPreview` 重算 plan 并校验 digest（`:1828-1887`）。**这是正确的
  preview=commit 底座，但尚未与 `command.ts` 合并。**
- `feature-executor.ts`：文件头声明“contract/reference model only … No production write
  path may depend on this module”（`:9-15`），`FEATURE_EXECUTOR_EVALUATOR_ID`
  （`:92-93`），`OrderedHistoryModel`（`:727`），`OrderedHistoryEvaluator`
  （`:1544-1550`）。但 `modeling/index.ts:958` 以 `export * from
  "./feature-executor.js"` 把它放进 production barrel；`direct-edit.ts:52-59`
  从它 import `HistoryDirectEditRef`/`HistoryInputBinding`/`HistoryRowInit`/
  `DIRECT_EDIT_CHANNEL`/`DIRECT_EDIT_IPCS`。
- RPC 侧：`FeatureOp` 联合（`LubanFeatureRpcInterface.ts:1672-1732`）无
  `baseRevision`/`idempotencyKey`/`planDigest`；`previewFeatureOp` 返回
  `PreviewResult`（`:1822-1835`、`:3156`）；`applyFeatureOp`（`:3145`）签名为
  `(iModelKey, op, sessionId, partStudioId?)`，无 base/idempotency/planDigest；
  `opId` 是 `SketchEditOpV2` 的字段（`:2226` 注释明确“不是幂等键”）。
- sketch 写请求的形状并不统一：create/delete 请求有 `idempotencyKey`
  （`LubanFeatureRpcInterface.ts:2912-2950`、`:3023-3036`）；edit 请求
  （`SketchEditRequestV2`，`:2384-2391`）有 `baseRevision`/`baseDesignHash`/
  `baseJournalSeq` 但**无** `idempotencyKey`。因此当前是三种命令语义并存
  （FeatureOp、sketch create/delete、sketch edit，另有 `command.ts`）；R1-2/R1-3
  必须收敛到 `FeatureCommand`，不能引用不存在的统一字段。

**D. undo / journal / cursor**

- `history-undo-group.ts`：`UndoGroupV1`（`:259-272`）、`UndoGroupMemberRefV1`
  只存引用（`opId`/`planDigest`/kind/owner/base/reversible，`:230-248`）、
  open/append/close/undo plan（`:1092`/`:1197`/`:1308`/`:1367`）。
- `command.ts` 的 `CommandSession.stack`/`redo` 是第二套 session undo 形状
  （`:330-347`）。
- 产品 undo 走 native `Undo`/`Redo`（`apps/web/src/modules/part-studio/hooks/
  useUndoRedo.ts:124-141`）；RPC 另有语义 undo/redo（历史遗留）。
- `history-edit.ts` 的 rollback clip 只是纯 plan，“does not rewrite row state or
  persist a cursor”（`:169-185`、`:687-718`）；`HistoryRow` 仍带行级
  `rollback.clipped/cursorRevision`（`history-contract.ts:342-346`）。**当前无
  scope 级单 cursor 契约，也无持久 cursor。**

**E. paramsDigest / params locator**

- `HistoryRow` 无 `paramsDigest`/params locator（grep 无命中）；但产品树
  `FeatureTreeEntry` 已有 `paramsVersion?: 1|2` + `paramsDigest?`
  （`LubanFeatureRpcInterface.ts:1750-1766`；RPC 校验配对规则见
  `v2-fields.ts:319-348`：`paramsDigest` 只在显式 `paramsVersion:2` 时合法）。
- `ParamsEnvelope` 定义 `paramsVersion:2`/`params`/`paramsDigest`/
  `unknownKeyPolicy`（`params-envelope.ts:97-105`），`computeParamsDigest`
  （`:385-389`），digest 形状 `sha256:<64 lowercase hex>`（`:150-170`）。
- 结论：digest 原语和 wire 字段已存在，但 **canonical `HistoryRow` 无法从读模型
  定位/校验 params**，这是 R1-2 必须补的契约缺口。

**F. 产品读路径与 web**

- 产品树仍唯一由 `getFeatureTree` 驱动（`LubanFeatureRpcInterface.ts:3117`；
  `apps/web/src/modules/part-studio/hooks/useFeatureSystem.ts:265`）；
  可写性由 `isLegacySketchDocument(entries)` 推断
  （`useFeatureSystem.ts:267-270`；判定器 `internal/sketch-v2-document-readonly.ts:14-25`），
  不是服务端 capability。
- `getHistoryTree` 是 additive 只读、default-off（`LubanFeatureRpcInterface.ts:3121-3143`）；
  web 只在隐藏诊断面板消费，返回 `HistoryTreeReadResultV1 |
  HistorySketchTreeReadResultV192`（`useHistoryTreeRead.ts:99-108`、`:408`；
  `PartStudioPage.tsx:1287-1293` 仅在 `?historyTreeDiagnostics=1` 时挂载）。
- web/viewer **没有** `history-edit`/`history-preview`/`history-undo-group`/
  `HistoryRow` 的生产消费者（本轮 `grep --include=*.ts,*.tsx` 无命中）；
  R1-2 的 web 影响面主要是 `useHistoryTreeRead.ts` 的类型导入与编译。
- 读 envelope：`HistoryTreeReadResultV1`（`history-tree-read.ts:249-265`）、
  `base`/`rows`/`deferredRows`/`legacyRows`/`order`/`display`/`diagnostics`/`source`
  （`source` 分类 `:164-172`）；`HISTORY_TREE_READ_SCHEMA_VERSION =
  'history-tree-read/1'`（`:140`）。

**G. 冻结/版本/allowlist**

- `interfaceVersion = "1.95.0"`（`LubanFeatureRpcInterface.ts:3084`）；本切片未改。
- `modeling-contract-freeze.json` 冻结的 43 模块包含
  `command.ts`、`feature-executor.ts`、`history-contract.ts`、`history-ports.ts`、
  `history-schema.ts`、`history-sketch-owner-v192.ts`、`history-storage-mapping.ts`、
  `history-tree-read.ts`（manifest 第 14-27 行等）；`history-edit`/`history-preview`/
  `history-state`/`history-undo-group` **不在** barrel/freeze（内部纯 plan）。
- R0 allowlist：现状代际标识符只减不增；`history-sketch-owner-v192.ts` 文件名/标识符
  受 allowlist 冻结（R0 §2/§5.1）。
- 冻结矩阵 `1.95.0` 行的状态描述存在**证据冲突**，见 §2.3。

### 2.3 证据冲突登记（只读，不在本切片裁决）

| # | 冲突 | 位置 | 本文件处置 |
|---|---|---|---|
| C-1 | 同一 `1.95.0` 行既称“已 push `main` 并发布公开预览候选 `backend-20261214-r1a`（GitHub Pre-release）”，又称“工作树未 push/未发布”（起草时快照） | `INTERFACE-FREEZE-MATRIX.md:31` 与 `:692-724` | **A0 已于 2026-12-14 更正矩阵为 push + Pre-release 候选（非生产）**；保留本行为起草时证据 |
| C-2 | `1.95.0` 段既写“CCB/ARB signed 2026-12-14”又写“ARB/CCB 未签”（起草时快照） | `INTERFACE-FREEZE-MATRIX.md:692-724` | 同上；统一为 **CCB/ARB signed 2026-12-14（X-43；QA/Legal excluded）** |
| C-3 | `AIRR-R1-1a` 头部称“已批准并授权实现、未 push/release”，与 C-1 的 push/预发布候选叙述不一致 | `AIRR-R1-1A...md:1-23` | A0 已于 2026-12-14 增加后续状态说明；本文件只引用其 identity 基线事实 |

### 2.4 与既有文档的对应

- R0 §4 R1-2 行（`R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md:85`）要求：
  一个 `HistoryRow`（owner union + sketch output）、`InputEdge`/`OutputPort`、
  一个 `FeatureCommand`/receipt/undo；合并 `HistoryRowV192`/`HistoryPortV1`/command 重复；
  验收为 preview=commit planDigest、undo/零写契约测试、reference executor 移出 production。
- ADR DR-2（`ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md:83`）：输入/输出一等，
  `InputEdge` 含 `onMissingInput`，`OutputPort` 含 portId/kind/cardinality/role/revision/
  bodySetId，无隐式 `main`。
- ADR DR-3（`:84`）：`FeatureCommand` + base + idempotency + expectedPlanDigest +
  planDigest receipt；preview=commit 同 plan；一次事务；一个 journal/undo；
  删除 reference evaluator 的 production export。
- ADR TR-3（`:99`）：一行一权威（owner union、sketch outputs、paramsDigest/locator、
  `onMissingInput`）；一个 outputs/ports 表示；一个 rollback cursor 与 suppression 设计事实。
- 特征树深挖（`FEATURE-TREE-DEEP-DIVE-AND-REFACTOR-2026-12-14.md:19-26`）：记录
  双行、三 ports、inputs 缺 `onMissingInput`、命令/undo 双轨、reference executor 现状；
  `:52` 明确 R1-2 可开工（AIRR + ADR；单 shared 提交 + 配对 backend 回滚）。

---

### 2.5 关联项目能力清单（模板 §2）

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 结论 |
|---|---|---|---|
| itwinjs-core | 无同域 ordered-history/command 契约 | iModel/BIS 事务、native undo 为物理通道 | 不适用；不复用为逻辑历史 |
| luban-cad/packages/editor | 无 | — | 不适用 |
| luban-cad/packages/viewer | 无 | — | 不适用 |
| luban-cad/packages/shared | history/command/undo/preview/ports | 本文 §2.1 模块 | **复用并收敛为单一契约** |
| 私有 backend / modeling-server | evaluator/planner/publisher/persistence | `link:` 消费 shared；源码不在公共仓 | R2 配对；R1-2 不新建 handler |
| 私有 backend / webhook-agent | 无 | — | 不适用 |
| imodel-native | 无 | 事务物理通道 | 不适用 |
| imodelhub-services | 无 | — | 不适用 |
| DanQing/参考项目 | 无 | — | 不适用 |
| Onshape/live | history/rollback/suppression 语义参考 | Help/live 只作规格 | 参考；`onMissingInput` 需 ARB 决策 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 行/位置/状态/故障/待定模型 | `history-contract.ts` `HistoryRow` | 高（缺 owner/params/onMissingInput/cursor） | **扩展并提升为唯一 canonical `HistoryRow`** | 已有严格 parser、状态优先级、producer-first 校验；不新建第二行 | 本仓 MIT |
| sketch 行 owner/input/output 扩展 | `history-sketch-owner-v192.ts` 的 `sketchId`、source region/curve/vertex、sketch port 词表 | 高 | **合并进 `HistoryRow`/`InputEdge`/`OutputPort`；旧 `/2` envelope 降为 `Legacy*` 解码** | 消除第二行/第二端口形状；保留 sketch 词表但不保留代际类型名 | 本仓 MIT |
| 单一输出 `main` | `history-schema.ts` `LEGACY_MAIN_PORT_ID`/`mainPortFromSingleOutput` | 完整 | **保留为有边界的兼容投影；新代码禁止隐式 main** | 产品/GS 仍依赖单输出；需窗口而非永久语义 | 本仓 MIT |
| 多输出显式 ports | `history-ports.ts` `buildMultiOutputPortsV1` | 完整 | **复用其显式 specs/role/cardinality 规则，输出统一 `OutputPort`** | 已实现“无 specs 即拒绝”；避免第二套 port builder | 本仓 MIT |
| 唯一 output revision 域 | `output-revision.ts` `OutputRevision` | 完整 | **复用为所有 port（含 sketch）的统一 revision；`SketchOutputRevision` 品牌仅留给 legacy 解码** | 一个 port 形状需要同一 revision 域；数值范围相同 | 本仓 MIT |
| preview/commit plan + planDigest | `history-preview.ts` | 完整（正确形态） | **提升为 `CommandPlan`/`CommandReceipt`；同一 validate→plan 入口** | 已有 digest、base、cold/stale/digest mismatch 失败语义 | 本仓 MIT |
| 命令 envelope/journal/receipt/幂等 | `command.ts` | 高（命名 `opId`/`CommandEnvelope`） | **合并为 `FeatureCommand`/`CommandJournal`/`CommandReceipt`；保留其 admission order 与幂等规则** | 避免第二套命令/journal；复用已验证的 stale-base 零写 | 本仓 MIT |
| session undo | `command.ts` `CommandSession.stack` | 高 | **`UndoGroup` 为唯一权威；session undo 只保存有序 `undoGroupId` 引用；`UndoEntry` 的物理事务引用移入 journal/事务记录** | 一个用户命令一个 undo group，不再有第二套 `UndoEntry` 真值 | 本仓 MIT |
| undo group 形状 | `history-undo-group.ts` `UndoGroupV1` | 完整 | **提升为唯一 `UndoGroup`；member 只存 commandId/planDigest 引用** | 已是引用型、可校验、幂等 open/append/close | 本仓 MIT |
| 编辑/状态 intent | `history-edit.ts`/`history-state.ts` 纯 plan | 完整 | **复用为 `CommandIntent` 的 plan 实现（内部）** | 已有 insert/delete/reorder/clip/suppress/fault/pending | 本仓 MIT |
| reference evaluator | `feature-executor.ts` `OrderedHistoryEvaluator` | 参考/测试价值 | **移出 production barrel，保留内部 test-only reference；生产 evaluator 归 R2** | 文件头自述不得被生产写路径依赖；避免第二 evaluator 契约 | 本仓 MIT |
| direct-edit 共享类型 | `direct-edit.ts` 从 `feature-executor` import 的类型 | 完整 | **把 `HistoryRowInit`/`HistoryInputBinding`/`HistoryDirectEditRef` 等上移到 canonical history/direct-edit 模块** | 切断生产模块对 reference executor 的依赖 | 本仓 MIT |
| params digest/locator | `params-envelope.ts` `computeParamsDigest` + RPC `FeatureTreeEntry.paramsDigest` | 高（未进 HistoryRow） | **在 `HistoryRow` 增 `paramsRef`；digest 复用 `computeParamsDigest`；locator 由 R2 定义/铸造** | 单一 digest 实现；读模型可驱动编辑 | 本仓 MIT |
| 旧文档/旧读模型 | `history-tree-read.ts` `/1`、`history-sketch-owner-v192.ts` `/2` | 完整 | **降为 `LegacyHistoryRead*` 只读解码器；绝不提升为 canonical 行** | X-41 唯一兼容面；目标命名 `Legacy*`/只读 | 本仓 MIT |
| iTwin/BIS 原生 API | itwinjs-core/iModel | 无同域历史/命令 API | **不适用/不复用** | 行身份、命令、undo 是产品契约，不是 iTwin 内建 | — |
| 私有 backend evaluator/persistence | 私有仓 | 类别级，源码不可见 | **R2 配对；R1-2 不新建 handler** | 公共仓只消费契约；不写私有路径/源码 | 私有 |
| Onshape 参考 | Help/live | 仅语义参考 | **只作规格参考，不复制实现；`onMissingInput` 具体枚举需 ARB 决策** | 参考实现是规格，不是素材 | — |

**规则**：本切片不新建第二套 history/command/undo 模型；所有“新形状”都是把现有重复形状合并后的单一 canonical 名称。

---

## 4. 目标设计

> 以下为**建议目标**（Target），不是已批准接口；§10 决策通过后才可作为实现依据。
> 所有名称均为 canonical；`Legacy*` 仅用于只读解码。

### 4.1 模块划分（目标态）

| 模块 | 角色 | 内容 |
|---|---|---|
| `history-contract.ts` | **唯一 canonical 行/边/端口/状态契约** | `HistoryRow`、`HistoryRowOwner`、`InputEdge`、`OutputPort`、`PortAddress`、`OutputRef`、`HistoryScopeState`、`ParamsRef`；严格 parser/validator |
| `history-ports.ts` | 端口规则（内部或导出） | 显式 port specs、`main` 兼容窗口、role/cardinality、port id 语法 |
| `history-edit.ts` / `history-state.ts` | 内部纯 plan | insert/delete/reorder/clip/suppress/fault/pending → `CommandIntent` 的 plan 实现 |
| `feature-command.ts` | **唯一命令契约** | `FeatureCommand`、`HistoryBase`、`CommandIntent`、`CommandPlan`、`CommandReceipt`、`CommandJournal`、`UndoGroup`、幂等/摘要算法 |
| `history-read.ts` | 读 envelope（契约） | `HistoryReadResult`（canonical `/3`）、`HistoryBase`、`HistoryScopeState`、`rows`/`deferredRows`/`legacyRows` 逐行来源 |
| `legacy-history-read.ts` | **旧 envelope 版本解码（只读）** | `/1`/`/2` envelope 版本解码；其中 canonical/deferred 行仍解码为 canonical 类型，只有真正的 legacy 行进入 `legacyRows`；`LegacyMainPort`、旧 `optional` 映射；不写、不迁移、不把整个结果标为 legacy |
| `reference-history-executor.ts`（或保留 `feature-executor.ts` 文件名） | **内部参考/测试** | `OrderedHistoryModel`/`OrderedHistoryEvaluator`；不从 barrel 导出，不被生产模块 import |
| `output-revision.ts` / `params-envelope.ts` | 原语 | 统一 `OutputRevision`、`computeParamsDigest`；不新增第二 digest/revision 域 |

依赖方向：`history-contract` 依赖 `identity`（canonical scope/owner 类型）+ `output-revision` +
`params-envelope`；`InputSourceItem.region` 只用 **type-only** `RegionRef`（经 neutral
`command-intents` 引入，禁止 import sketch 实现/形成循环）；`feature-command` 依赖
`history-contract`/`history-edit`/`history-state`/`params-envelope`；`history-read` 依赖
`history-contract`；`legacy-history-read` 只依赖 `history-contract` + 旧形状的本地 parser；
`reference-history-executor` 只依赖契约，不被生产方向依赖。

### 4.2 单一 `HistoryRow`（建议形状）

```ts
// 文档内 opaque 行身份；不是 historyPosition/树索引/ECInstanceId/FeatureTreeEntry.id
type RowId = string & { readonly [rowIdBrand]: 'RowId' };

// owner 判别联合：feature | sketch | none
type HistoryRowOwner =
  | { readonly ownerKind: 'feature'; readonly featureInstanceId: FeatureInstanceId }
  | { readonly ownerKind: 'sketch'; readonly sketchId: SketchId }
  | { readonly ownerKind: 'none' };

interface HistoryRow {
  readonly rowId: RowId;
  readonly historyPosition: number;         // 语义执行序，不是身份
  readonly rowKind: HistoryRowType;         // 9 kinds，保持现值
  readonly status: HistoryRowStatus;        // 由 owner/scope/suppression/fault/pending 派生
  readonly owner: HistoryRowOwner;          // 取代 featureInstanceId?/sketchId? 双字段
  readonly definition?: HistoryRowDefinitionRef; // feature 行必填；pinned interface/version
  readonly instancePath?: FeatureInstancePath;
  readonly inputs: readonly InputEdge[];
  readonly outputs: readonly OutputPort[];
  readonly paramsRef: HistoryRowParamsRef;  // 按 rowKind 判别，不是所有行都用 ParamsEnvelope
  readonly suppression: HistoryRowSuppressionState | null;
  readonly fault?: HistoryRowFaultState;
  readonly pending?: HistoryRowPendingState;
  // 删除行级 rollback 字段；rollback-clipped 由 scope cursor 派生
}
```

**`HistoryRowDefinitionRef`（与 R1-4 协调）**：目标形状为
`{ interfaceId, version: FeatureVersionPin }`，其中
`FeatureVersionPin = { definitionVersion, variantId, paramsSchemaVersion }`；
**variantId 只在 pin 内出现一次**，不设顶层重复字段。现有 `history-contract.ts:302-305`
只有 `{interfaceId, version}`。R1-2 直接采用 R1-4 的新 pin 字段，避免 R1-4 二次改行形状
（D-R14-3）。新命令必须显式 variantId；缺省/未知只允许出现在 `LegacyHistoryRow` 只读解码。

**owner 映射（建议，需 ARB 确认）**：

| rowKind | owner | 说明 |
|---|---|---|
| `feature` / `directEdit` / `mateConnector` / `compositePart` | `feature` | 延续 `FEATURE_INSTANCE_ROW_KINDS`（`history-contract.ts:1289-1295`） |
| `sketch` | `sketch` | `sketchId` 必填；不得带 `featureInstanceId` |
| `plane` / `derived` | `feature`（**必须**） | 当前 storage mapping 说它们是 Feature row（`history-storage-mapping.ts:84-108`）；canonical 行必须有 `featureInstanceId`，否则 fail-closed；因此可有输出，owner=none 不适用于这两类。持久锚细节由 R2 决定，但 owner 身份不再“暂定”。 |
| `variable` / `queryVariable` | `none` | 持久锚是 `VariableRow`（`history-storage-mapping.ts:96-104`） |

**`paramsRef`（建议形状，按 rowKind 判别）**：

```ts
type HistoryRowParamsRef =
  | { readonly kind: 'envelope';
      readonly paramsVersion: 2;               // feature/directEdit/plane/derived 行
      readonly paramsDigest: string;           // sha256:<64 lowercase hex>；复用 computeParamsDigest
      readonly locator: ParamsLocator; }       // opaque，文档内可定位；R2 铸造/校验
  | { readonly kind: 'sketch';
      readonly sketchRevision: number;         // sketch 行身份；R1-3 定义精确语义
      readonly designHash: string; }           // R1-3 的语义 hash 口径
  | { readonly kind: 'variable';
      readonly variableRowId: string };        // VariableRow 持久锚（文档内 opaque）
// 不提供 'none' 分支：目标 canonical 行都至少有一种 params/身份锚；
// 真正无 params 的旧行只在 LegacyHistoryRow 只读解码，不得进入 canonical。

interface ParamsLocator {
  readonly anchor: 'feature' | 'directEdit' | 'plane' | 'derived';
  readonly pointer: string;                    // 文档内 opaque 地址；禁止 ECInstanceId/数组下标/面积
}
```

**rowKind → paramsRef 适用域（parser 必填校验）**：

| rowKind | 允许的 paramsRef.kind | 说明 |
|---|---|---|
| `feature`、`directEdit`、`mateConnector`、`compositePart`、`plane`、`derived` | `envelope` | ParamsEnvelope v2 + digest + locator；plane/derived 不再“暂定无 params” |
| `sketch` | `sketch` | 使用 `sketchRevision`/`designHash`；不得同时带 envelope digest 作为第二身份权威 |
| `variable`、`queryVariable` | `variable` | 持久锚是 `VariableRow`，不是 ParamsEnvelope |
| 其他/未知 | 拒绝 | paramsRef.kind 与 rowKind 不匹配、未知 kind → fail-closed；无 params 的旧行只在 LegacyHistoryRow |

- **旧 v1 行只在 `LegacyHistoryRow` 以 `legacyParams` 出现，不带 digest，不得被提升**。
- digest 复用 `params-envelope.ts:385-389` 的 `computeParamsDigest`；不新建第二 digest。
- locator 的存储映射属 R2（BIS/EC 属性、jsonProperties 路径等），R1-2 只定义
  “必须存在、必须文档内、不得是 ECInstanceId/位置”的不变量。
- `plane`/`derived` 必须为 **feature owner**（featureInstanceId 必填）；paramsRef 必须是
  `envelope`；其持久锚细节由 R2 决定（D-R12-8），但不得以“无 owner”为由省略 params/输出，
  也不允许 owner=none 的新行。

**cursor / suppression 归属边界**：

- **R1-2 定契约**：`HistoryScopeState`（每个 Part Studio scope 一个）：

  ```ts
  type RollbackCursor =
    | { readonly kind: 'none' }                                  // 无 clip
    | { readonly kind: 'prefix'; readonly visibleCount: number }; // 0=全部 clipped；N=全部可见

  interface HistoryScopeState {
    readonly schemaVersion: 'map-history-scope-state/1';
    readonly rollbackCursor: RollbackCursor;
  }
  ```

  - 行 `status` 由 scope `rollbackCursor` + 行 suppression/fault/pending 派生，且必须
    **按 canonical `order` 的 rank** 判定：`rank(row) >= visibleCount` → `rollback-clipped`，
    其次 `suppressed` > `faulted` > `pending` > `active`（沿用
    `effectiveHistoryRowStatus` 的优先级，`history-contract.ts:1568-1580`）。
    禁止直接用 `historyPosition` 与 cursor 比较：现有 `historyPosition` 只要求正整数、
    不保证 1..N 连续（`history-contract.ts:1587,1782-1798`）。
  - parser 入口必须同时接收 `scopeState` + `order`（或已派生 status 的 envelope）；
    单行 parser 不得在没有 scope 的情况下自证 `rollback-clipped`。
  - 一个 scope 只有**一个** rollback cursor；`visibleCount` 允许 `0..order.length`；
    行不存 `rollback.clipped/cursorRevision`。旧行级 rollback 字段只在 `Legacy*` 解码。
  - 一个行只有**一个** suppression 事实；cascade suppression 必须带 `causedByRowId`，
    不允许第二套 suppression 数组/布尔。

- **留给 R2**：cursor/suppression 的持久化、原子移动、journal/undo 事件、expectedHead、
  冷重开回读、cascade 矩阵的后端计算。
- **留给 R3**：rollback bar/UI，且仅在后端 cursor 命令存在时显示。

**不变量（建议）**：

1. `rowId` 文档内 opaque；`historyPosition` 只表示语义顺序，可在 reorder 时变化。
2. producer 必须先于 consumer；self/forward/cycle fail-closed。
3. `(rowId, portId)` 在 scope 内唯一；`OutputPort` 的 owner 必须等于行 owner。
4. 非 active 行不得暴露 `valid` output；last-healthy 只能显示、不可消费。
5. 未知字段、legacy 字段（`ecinstanceid`/`bodyKey`/`nodeId`/`index`/`area` 等）、
   原型键（`__proto__`/`constructor`/`prototype`）一律 fail-closed。
6. 不分配身份：shared 不能 mint `FeatureInstanceId`/`SketchId`/`RowId`。

### 4.3 单一 `InputEdge` / `OutputPort`（含 `onMissingInput` 与 `main` 窗口）

```ts
interface PortAddress {
  readonly rowId: RowId;
  readonly portId: string;
}

type OutputKind = BodyKind | 'region';     // 合并 feature BodyKind 与 sketch 'region'

type InputSourceItem =
  | { readonly kind: 'region'; readonly regionRef: RegionRef } // R1-3 canonical RegionRef，不复制第二形状
  | { readonly kind: 'curve'; readonly curveId: string }       // 旧 sourceCurveId
  | { readonly kind: 'vertex'; readonly vertexId: string };    // 旧 sourceVertexId
// RegionRef 由 R1-3 定义；history-contract 只用 type-only import（经 neutral
// command-intents 防 file-level 循环），不得在本文件重造 pin/sketchRevision/designHash 子集。

interface InputEdge {
  readonly inputId: string;
  readonly source: PortAddress;             // 显式 (rowId, portId)
  readonly sourceItem?: InputSourceItem;    // 省略=整端口输入；region 必须指向 region port
  readonly expectedOutputRevision?: OutputRevision; // 精确 pin；省略=同序求值
  readonly expectedKind?: OutputKind;
  readonly sourceInstancePath?: FeatureInstancePath;
  readonly onMissingInput: MissingInputPolicy; // 必填，无隐式默认
}

type MissingInputPolicy = 'fail' | 'suppress-consumer' | 'ignore-optional';

interface OutputPort {
  readonly rowId: RowId;                    // 显式地址的一部分
  readonly portId: string;                  // definition 所有的稳定名
  readonly owner: OutputPortOwner;          // feature | sketch（none-owner 行无输出）
  readonly outputRevision: OutputRevision;  // 每 port 单调；统一域
  readonly kind: OutputKind;
  readonly cardinality: { readonly min: number; readonly max: number | null };
  readonly role: 'main' | 'additional';
  readonly bodySetId?: string;
  readonly validity: OutputValidity;
  readonly lastHealthyOutputRevision?: OutputRevision;
}

type OutputPortOwner =
  | { readonly ownerKind: 'feature'; readonly featureInstanceId: FeatureInstanceId }
  | { readonly ownerKind: 'sketch'; readonly sketchId: SketchId };
```

**`onMissingInput` 语义（建议，待 ARB 决策 D-R12-2）**：

| 值 | plan/commit 期（源缺失/非 active/输出非 valid） | 运行期（已接受行的上游失效） |
|---|---|---|
| `fail` | **拒绝整个命令，零写**，稳定码 `history/source-not-active`/`history/source-missing`/`history/source-output-invalid`；不产生 faulted 行 | 该 consumer 转 `faulted`（cause `upstream-blocked`），无 valid output；R2 记录一个 fault 状态，不产生 partial command receipt |
| `suppress-consumer` | plan 把 consumer 标为 cascade-suppressed（`suppression.cause='cascade'` + `causedByRowId`）；源恢复后可由后续命令 resume；命令本身可原子提交 | 已是 suppressed 的行不因上游再次变化产生第二 suppression 事实 |
| `ignore-optional` | 仅当 pinned `FeatureDefinition.inputSpecs` 显式 `required:false` 时合法，consumer 可在缺边时求值；否则按 `fail` 拒绝 | consumer 保持 active；若求值失败则 `faulted`（不是 missing-input） |

- **plan 期拒绝 ≠ 运行期 fault**：`fail` 的“源不可用”是零写拒绝，不是已提交行的 fault；
  `faulted` 只由 R2 求值失败产生。因此现有 `history/source-not-active` 零写测试
  （`history-contract.test.ts:686-711`）与 fault 状态不矛盾。
- canonical parser **要求显式 `onMissingInput`**；缺失/未知值 → `history/invalid-input`。
- 旧 `optional` 字段只在 `LegacyHistoryRead` 中解码：`optional:true` → 标记
  `legacyOptional`（只读显示），仅在 definition pin 允许时映射为 `ignore-optional`；
  绝不把旧数据静默提升为 canonical active 消费。
- 三种源状态（缺失、非 active、输出非 valid）必须分别有测试矩阵；不得用一种情况
  代替其余两种。

**`main` 兼容窗口（建议）**：

1. 目标定义（R1-4）必须显式声明 ports；`role='main'` 只允许一个，`portId='main'`
   只允许 `role='main'`（沿用 `history-ports.ts` 现有测试规则）。
2. 单输出行在兼容窗口内可由 `LegacyMainPortAdapter` 投影为
   `{portId:'main', role:'main', cardinality:{min:1,max:1}}`（沿用
   `SINGLE_PORT_CARDINALITY`，`history-schema.ts:137-140`）；仅当行恰好一个输出时合法。
   空输出/零输出的新语义不在本切片引入；如需引入，必须另立决策并区分 legacy。
   该投影只发生在 legacy/read 适配器，不在 canonical 写模型。
3. 多输出行必须显式 specs；无 specs、specs 与 `row.outputs[]` 不 1:1、重复 port、
   两个 main、缺 owner/kind/revision → 全部 fail-closed（复用
   `history-ports.ts:452-470` 的规则）。
4. 消费方必须绑定 `(rowId, portId)`；禁止“第一个/唯一输出”隐式选择；缺 portId →
   `history/invalid-input`。
5. 窗口退出条件：R1-4 definitions 与 R2 backend 多输出落地后，`main` 只保留为
   legacy 读适配；新命令不得再产生隐式 `main`。GS/Interop 是否能表达多输出（DR-8）
   仍需 ARB 决定；不能表达时保持 fail-closed，不伪造。

**与 `OutputRef` 的关系**：

- `OutputPort` 是**行拥有的端口状态**；`OutputRef` 是**消费方/持久引用的修订 pin**，
  目标改为：

  ```ts
  interface OutputRef {
    readonly scope: PersistedRefScope;      // canonical identity scope（不再用 UnpinnedRefScope）
    readonly address: PortAddress;          // (rowId, portId)
    readonly outputRevision: OutputRevision;
    readonly kind: OutputKind;
    readonly bodySetId?: string;
    readonly instancePath?: FeatureInstancePath;
  }
  ```

  持久引用只接受 fully-pinned `PersistedRefScope`；同文档继承只在输入 DTO 用
  `InheritRefScope`（`identity.ts:519-545`），不得作为持久 `OutputRef` 的 scope。
  旧 `featureId` 字段由 `address.rowId` + 行 owner 解析；跨文档由 `scope` 区分。
  `LegacyOutputRef` 解码旧 `featureId/portId` 形状，不进入 canonical 消费。

### 4.4 单一 `FeatureCommand`、preview/commit、planDigest、幂等与 receipt

```ts
interface FeatureCommand {
  readonly schemaVersion: 'map-feature-command/1';
  readonly commandId: string;              // 取代 opId 作为命令身份（关联/审计）
  readonly idempotencyKey: string;         // 必填；scope 内唯一
  readonly actor: string;                  // 客户端关联；receipt actor 由服务端派生
  readonly sessionId: string;              // 必填；幂等 scope 与服务端 actor 归因都要用
  readonly base: HistoryBase;              // 唯一 base；JournalToken 是它的旧四字段投影
  readonly intents: readonly CommandIntent[]; // 1..N，整命令一个 plan/一个 undo
  readonly expectedPlanDigest?: string;    // commit 必填；preview 省略
}

interface HistoryBase {
  readonly schemaVersion: 'map-history-base/1';
  readonly changesetId: string;            // 旧 JournalToken.changesetId
  readonly journalSeq: number;             // 旧 JournalToken.journalSeq
  readonly sessionId: string;              // 旧 JournalToken.sessionId；与命令相同
  readonly branchId: string;               // 旧 JournalToken.branchId
  readonly revision: number;               // 历史读 revision；不替代 journalSeq
  readonly rowsHash: string;               // canonical rows（canonical order 序）的 sha256
}
// 旧 JournalToken（command.ts:42-47）是 {changesetId,journalSeq,sessionId,branchId}
// 的四字段投影，不是第二 base；R2 只保留一个持久比较入口。

type CommandIntent =
  | { readonly kind: 'feature-op'; readonly op: FeatureOp }
  | { readonly kind: 'history-edit'; readonly intent: HistoryEditIntent }
  | { readonly kind: 'sketch-edit'; readonly intent: SketchEditIntent } // R1-3 定义 payload
  | { readonly kind: 'variable-edit'; readonly op: VariableEditOp }
  | { readonly kind: 'tree-edit'; readonly op: TreeEditOp };
// `HistoryEditIntent` 是目标名（当前对应 `HistoryPreviewEditIntentV1`）；
// `VariableEditOp`/`TreeEditOp` 也必须由 R1-2 正式定义并列入导出面，
// 否则从 canonical 形状删除，不得留未定义占位符。
// `SketchEditIntent` 含 op + baseDesignHash/baseRevision；idempotencyKey 只在
// FeatureCommand 上，不在 sketch payload 上出现第二份。该 intent 类型由 R1-3 定义；
// 若 file-level 循环依赖，放在 neutral `command-intents.ts` 并由 R1-3 扩展，
// 不得复制第二份定义或让 history-contract 反向 import sketch 实现。

interface CommandPlan {
  readonly schemaVersion: 'map-command-plan/1';
  readonly commandId: string;
  readonly base: HistoryBase;
  readonly intents: readonly CommandIntent[];
  readonly rows: readonly HistoryRow[];
  readonly scopeState: HistoryScopeState;
  readonly order: readonly RowId[];
  readonly summary: CommandSummary;
  readonly planDigest: string;             // sha256(canonical JSON)，preview=commit
}

interface CommandReceipt<TResult = never> {
  readonly schemaVersion: 'map-command-receipt/1';
  readonly commandId: string;
  readonly idempotencyKey: string;
  readonly planDigest: string;
  readonly status: 'committed' | 'replayed' | 'rejected' | 'failed'; // 无 partial：一个命令原子提交
  readonly journalSeq: number | null;
  readonly undoGroupId: string | null;
  readonly affected: { readonly rows: readonly RowId[]; readonly ports: readonly PortAddress[] };
  readonly writes: number;                 // 拒绝/失败恒 0
  readonly result?: TResult;               // 命令私有结果 payload；不是第二 receipt
  readonly diagnostics: readonly Diagnostic[];
}
// R1-3 定义 SketchCommandResult { solve; outputState } 并作为 CommandReceipt<SketchCommandResult>
// 的 result；不得另建 SketchEditApplyReceipt 第二成功回执。

// Agent batch = 一个 FeatureCommand（N intents）+ 一个 UndoGroup + 一个 receipt；
// 不定义第二 batch receipt/undo 形状。旧 agent batch 的 partial 语义退役
// （breaking；D-R12-7；需配对 backend/web）。若 UI 需要逐项结果，只能从同一
// CommandReceipt.diagnostics 派生只读视图，不得形成第二真值。
```

**统一语义（建议）**：

1. **一个入口**：`planFeatureCommand(command)` 是唯一 validate→plan 入口；
   preview 直接调用；commit 调用 `commitFeatureCommand(command, currentBase)`，用
   **同一 builder** 重算 plan，并要求 `planDigest` 与提交值相等。
   这复用 `history-preview.ts:1705`/`:1828-1887` 的正确形态，不再保留第二套 preview mirror。
2. **planDigest**：`sha256:` + SHA-256(canonical JSON of
   `{schemaVersion, base, intents, rows, scopeState, order, summary}`)；scopeState 必须
   进入 digest（cursor 影响行 status）。digest 只由纯函数计算，不接受调用方自称。
   `feature-executor` 的 plan digest 仅测试参考，不进入契约。
3. **idempotency**：服务端 scope = `(tenantId, documentId, workspaceId, branchId,
   serverActor, sessionId, idempotencyKey)`（tenant/workspace/actor 由会话派生，不用
   客户端自称）；同 key 同 payload fingerprint → 返回原 receipt（`status='replayed'`，
   零写）；同 key 不同 fingerprint → `idempotency-conflict`，零写。对齐
   `command.ts:764-777`/`:1384-1407`/`:2006-2031`，不缩小 scope；preview 不写、
   不铸造幂等记录。
4. **receipt**：成功必带 `commandId`/`planDigest`/`journalSeq`/`undoGroupId`/
   `affected`；失败/拒绝 `writes=0` 且无 journal/undo/stack 记录。actor 由服务端
   从会话派生，客户端 `actor` 只作关联（`command.ts:154-159`）。
5. **admission order**（R2 执行，R1-2 只定契约）：shape → 会话/租约/fencing →
   idempotency → base 比较 → plan/重复检查 → apply；stale/future base 在求值前拒绝
   （`command.ts:31-38`）。
6. **一个 journal**：`CommandJournal` 是唯一 append-only journal（events/idempotency/
   changesets）；`history-preview` 不持久、不另立 journal；不允许第二套 evaluator/journal。
7. **一个 undo group（唯一权威）**：每个成功且 user-visible 的 `FeatureCommand`
   （含批量 intents）= 一个 `UndoGroup`，group member 只存 `commandId`/`planDigest`/
   owner/base 引用（复用 `history-undo-group.ts:230-272`）。session undo 只保存有序
   `undoGroupId` 引用（派生列表）；现有 `CommandSession.stack` 的 `UndoEntry`
   （`command.ts:330-347`，含 `physicalTxnRefs`/`transactions`/`childOpIds`）不再作为
   第二真值：物理事务引用归 `CommandJournal`/事务记录，`UndoEntry` 至多作为旧投影。
   重试/重放不追加 group；preview/cancel/no-op/internal/push/undo/redo 永不进组。
   **Agent batch = 一个 FeatureCommand（N intents）**：整批一个事务、一个 journal、
   一个 undo group、一个 receipt；现有 agent batch `partial`（`command.ts:2443-2451`）
   作为 breaking 变更退役（D-R12-7），不得保留“N 个独立命令 = N 个 undo group”的旧形状。
   逐项状态只能从同一 receipt.diagnostics 派生只读视图，不是第二命令/receipt/undo。
8. **reference executor 边界**：`OrderedHistoryModel`/`OrderedHistoryEvaluator` 只作
   参考/测试；`modeling/index.ts:958` 的 `export *` 删除；`direct-edit.ts` 所需类型上移
   到 canonical history/direct-edit 模块；生产 evaluator 只在 R2 私有后端，shared 不再
   提供第二个 evaluator surface。

**重复契约合并表**：

| 现契约 | 现角色 | 目标 |
|---|---|---|
| `command.ts` `CommandEnvelope`/`CommandReceipt`/`CommandJournal`/`CommandSession` | 命令/journal/session undo | `FeatureCommand`/`CommandReceipt`/`CommandJournal`/`UndoGroup`（唯一） |
| `history-preview.ts` `HistoryPreviewPlanV1`/`HistoryPreviewReceiptV1` | preview/commit plan/digest | `CommandPlan`/`CommandReceipt`（同一 planDigest） |
| `feature-executor.ts` `OrderedHistoryEvaluator` | reference evaluator | 内部 test-only；无 production export；R2 evaluator 为生产 |
| `FeatureOp` + `previewFeatureOp`/`applyFeatureOp` | 产品 wire op | `CommandIntent.kind='feature-op'`；R2 再给 RPC 命令信封加 base/idempotency/planDigest |
| `applyFeatureOps` / `FeatureOpGroupResult`（`LubanFeatureRpcInterface.ts:1790-1799,3151`） | 原子 op group + per-op results | 同一 `FeatureCommand`（N intents）的 **wire transport**；整组一个 receipt/undo；per-op results 只作为 diagnostics/只读视图，不得形成第二 group receipt/undo。若旧语义无法映射，按 breaking 退役并配对 backend/web |
| sketch create/delete `idempotencyKey` + edit `baseRevision/baseDesignHash/baseJournalSeq`（适配层） | sketch 命令 | 命令字段并入 `FeatureCommand`；base 映射到 `HistoryBase` + `SketchEditIntent`；不保留第二套命令契约 |
| `history-undo-group.ts` `UndoGroupV1` | undo group | `UndoGroup`（唯一） |
| `history-edit.ts`/`history-state.ts` plan | intent plan | `CommandIntent` 的内部 plan 实现 |

### 4.5 read model 与 write model 分工

| 模型 | R1-2（shared 底座） | R2（backend） | R3（web） |
|---|---|---|---|
| write | `HistoryRow`/`InputEdge`/`OutputPort`/`FeatureCommand`/`CommandJournal`/`UndoGroup` 契约、纯 plan、严格 parser、幂等/摘要规则 | 单 command/planner/evaluator/publisher/persistence；原子事务；durable journal/undo/cursor；expectedHead | `CommandService`；editing 入口；一个 undo |
| read | `HistoryReadResult` 契约（canonical 行 + base + scopeState + source 分类）与 `Legacy*` 解码 | 生成 canonical read、legacy read、capability；不触发 rebuild/写 | 一个 `PartStudioReadModel`；产品树切换；rollback bar |
| 边界 | **不实现产品读模型、不实现持久化、不切产品路径** | 持久化/事务/权威 evaluator | UI/单一读模型 |

- 读 envelope 建议：

  ```ts
  interface HistoryReadResult {
    readonly schemaVersion: 'history-tree-read/3'; // 数值 schema 版本，不是代际标识符
    readonly base: HistoryBase;
    readonly scopeState: HistoryScopeState;
    readonly rows: readonly HistoryRow[];              // canonical 行
    readonly deferredRows: readonly DeferredHistoryRow[]; // 保留现有 deferred 投影
    readonly legacyRows: readonly LegacyHistoryRow[];     // 真正的旧行，只读
    readonly order: readonly RowId[];
    readonly display: readonly HistoryTreeDisplay[];
    readonly diagnostics: readonly Diagnostic[];
    readonly source: 'canonical' | 'legacy' | 'mixed';   // 逐行来源的聚合
  }
  ```

  `history-tree-read/1`/`/2` 只作为**旧 envelope 版本**由 `legacy-history-read.ts` 解码：
  其中的 canonical/deferred 行仍按 canonical 类型解码（不得降级为 legacy），只有真正的
  旧行进入 `legacyRows`；`source` 由 rows/deferredRows/legacyRows 的实际内容聚合为
  canonical/legacy/mixed。不得静默重解释、提升或迁移；也不得把整个 `/1`/`/2` 结果
  一律标为 `source='legacy'`。

### 4.6 模块/命名映射（目标）

| 现名/文件 | 目标 | 说明 |
|---|---|---|
| `history-sketch-owner-v192.ts` | 内容并入 `history-contract.ts`/`history-ports.ts`；`/2` 解码进 `legacy-history-read.ts` | 文件名去 `V192`；不给 V192 类型留 canonical 别名 |
| `HistoryRowV192` / `HistoryRowInputRefV192` / `HistoryRowOutputRefV192` | `HistoryRow` / `InputEdge` / `OutputPort` | 合并；旧类型只出现在 `Legacy*` 解码器 |
| `HistoryPortV1` / `HistoryPortV192` / `HistoryTreePortV192` | `OutputPort` | 一个 port 形状 |
| `SketchOutputRefV1` / `SketchOutputRevision` | `OutputRef` / `OutputRevision` | 统一 revision 域；旧品牌只留给 legacy 解码 |
| `HistoryTreeReadResultV1` / `HistorySketchTreeReadResultV192` | `HistoryReadResult` | `/3` canonical；旧 envelope 只读解码 |
| `HistoryPreviewBaseV1` / `HistoryPreviewPlanV1` / `HistoryPreviewReceiptV1` | `HistoryBase` / `CommandPlan` / `CommandReceipt` | 一个 base/plan/receipt |
| `CommandEnvelope` / `CommandReceipt` / `CommandJournal` / `UndoGroupV1` | `FeatureCommand` / `CommandReceipt` / `CommandJournal` / `UndoGroup` | 一个命令/journal/undo |
| `feature-executor.ts` reference evaluator | 内部 test-only（可保留文件名或改名 `reference-history-executor.ts`） | 不从 barrel 导出；生产 evaluator 在 R2 |
| `history-tree-read.ts` 的旧 projection | `legacy-history-read.ts` 的 `Legacy*` 适配 | X-41 只读面 |

> 所有旧对象只以 `Legacy*`/只读适配器保留；不建 shim、不做双读/双写、不保留旧写路径。

### 4.7 目标边界与失败封闭清单

- **必须 fail-closed**：未知/缺失 `onMissingInput`；`optional` 旧字段进入 canonical
  parser；未知/重复 `(rowId, portId)`；多输出无显式 specs；两个 main；`portId='main'`
  配非 main role；sketch/feature owner 混用；source row/port 不存在；forward/self/cycle；
  `sourceItem` kind 与 source port kind/owner 不匹配（region 必须配 region port；
  curve/vertex 必须配对应输出；跨 owner/跨行引用）；`sourceItem` 缺 RegionRef 或含
  未验证的 region 子集；
  `expectedKind`/`expectedOutputRevision` 不匹配；非 active 源被 active 消费；
  非 active 行暴露 valid output；legacy 字段/原型键；未知 envelope 版本；
  `paramsRef` 缺失/digest 非法/locator 空；scope cursor 越界；stale base；
  `expectedPlanDigest` 不匹配；idempotency 冲突。
- **不新增**：第二套模型库/渲染/选择/撤销状态机；第二套 evaluator/journal/command；
  新代际命名；产品读模型；BIS schema/迁移；native 调用。

---

## 5. 跨仓影响与冻结/生成物

### 5.1 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | `HistoryRow`/`InputEdge`/`OutputPort`/`FeatureCommand`/`Journal`/`UndoGroup` 导出面变化；`HistoryRowV192`/`HistoryPortV192` 等合并；`getHistoryTree` 返回类型变化 | 无 BIS schema、无数据迁移；旧 `/1`/`/2` 只读解码 | RPC 类型声明变化，不新增/删除方法 | build/typecheck/lint/unit + 6 freeze + naming + legacy golden | 同批（shared 先行） |
| 私有 backend | `link:` 消费；配对分支编译；`getHistoryTree` projector/legacy parser 适配 canonical 类型 | 无（R2 才做持久化） | RPC 返回类型 | 类别级 build/contract test；不写私有路径/SHA | shared 之后、web 之前；本轮不发布 |
| web | `useHistoryTreeRead.ts` 的类型导入/判别；诊断面板 default-off | 无 | 无 | web build/typecheck/unit；诊断测试不改行为 | shared/backend 之后；不切产品树 |
| viewer | 无 | 无 | 无 | 无 | — |
| editor | 无 | 无 | 无 | 无 | — |
| itwinjs-core | 无 | 无 | 无 | 无 | — |
| imodel-native | 无 | 无 | 无 | 无 | — |
| hub/DanQing | 无 | 无 | 无 | 无 | — |

**配对顺序**：shared 合并 → 私有 backend 配对编译/契约测试 → web 编译 → 文档/冻结同批。
backend 先于 web；本轮无发布。R1-2 shared-only 不得单独合并到产品路径。

### 5.2 版本选择（建议）

- **推荐 `LubanFeatureRpcInterface.interfaceVersion` bump 到 `1.96.0`（工作树）**：
  1. R1-2 移除/改名 RPC 返回类型中的 `HistoryRowV192`/`HistoryPortV192` 等，
     属于导出声明变化；R1-1a 已为同类改名 bump 1.95.0，口径应一致。
  2. 若选择不 bump，只能保留 V192 类型别名，违反 P0-11“单一命名”和本切片“一个
     HistoryRow”的目标；因此不推荐“additive 不 bump”。
  3. `@luban-cad/shared` 仍是 `link:` workspace 包（package.json 1.0.0），跨仓版本权威是
     `interfaceVersion` + freeze/bundle；**不单独发布/bump 包 semver**。
  4. CCB 必须记录 **1.96 工作树 train 未冻结/未发布**；1.93–1.95 已按 X-43 签署
     （QA/Legal excluded），1.95 已发布公开预览候选 `backend-20261214-r1a`
     （Pre-release；无 SBOM/签名/独立 QA、无 1.92 回滚对，非生产）。
     bump 不等于签署或发布。
     若 CCB 拒绝 bump，则 R1-2 不得宣称契约已冻结，freeze 更新只作工作树登记。
- `interfaceVersion` bump 与 freeze/bundle `--update` 同批；不由 CI `--check` 自动改。
- **切片版本序列（与 R1-3/R1-4 草案对齐）**：R1-2 = `1.96.0`；R1-3 依赖 R1-2 =
  `1.97.0`；R1-4 不单独 bump，随当时 train（R1-2 后为 1.96.0；若 R1-3 先合入则为
  1.97.0）。任何切片不得回退 1.95.0 假装未变。

### 5.3 冻结/生成物（实现 PR 同批）

| 产物 | 变化 | 操作 | CI |
|---|---|---|---|
| `docs/architecture/modeling-contract-freeze.json` | 模块集/导出 token：去 `history-sketch-owner-v192.ts`（并入/legacy），可能新增 `feature-command.ts`/`legacy-history-read.ts`；`feature-executor.ts` 可能只保留内部 token | A0 评审后 `node scripts/check-modeling-freeze.mjs --update` | `--check` |
| `docs/architecture/contract-freeze.json` | RPC 导出声明（`getHistoryTree` 返回类型、类型 import） | 先 bump `interfaceVersion 1.96.0`，再 `check-contract-freeze.mjs --update` | `--check` |
| `docs/architecture/rpc-validator-freeze.json` | 仅当 `v2-fields.ts` 或 RPC 参数校验变化（R1-2 预期不动则只核对） | 如需 `--update`，同 PR 评审 | `--check` |
| `docs/architecture/v1-freeze.json` | 方法集不变；只核对 | 仅核对 | `--check` |
| `docs/architecture/contract-bundle.json` | 上述哈希/版本 | clean 树 `generate-contract-bundle.mjs` 后 `check-contract-bundle --mode ci` | `--check` |
| `docs/api-specs/luban-rpc.json` | schema 名变化（若 RPC 类型声明变化） | `scripts/generate-openapi.ts` 重生成 | 人工核对 |
| `scripts/naming-allowlist-baseline.json` | 文件 `history-sketch-owner-v192.ts` 去 V192；新文件不得带代际名；总 token 应净减少 | `check-naming-allowlist.mjs --update`（无 `--allow-increase`，除非仅 wire 字符串且列 reason） | `--check` |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 新增 1.96.0 行（Proposed/工作树/未冻结/未发布）；C-1/C-2 已由 A0 于 2026-12-14 更正 | 人工更新，与 CCB 记录一致 | 文档索引检查 |
| `docs/architecture/CONTRACT-CHANGE-BOARD.md` | 新增 CCB 条目：契约面、版本 bump、配对/回滚、证据与状态（Approved≠已实现/已发布） | 人工登记 | 文档检查 |
| `docs/README.md` / 能力账本 | AIRR 索引；不得把 Proposed 写成 supported | 人工同批 | 文档检查 |

### 5.4 消费方迁移基线（实现 PR 以 TS import 扫描为准）

| 面 | 文件/规则 |
|---|---|
| shared 生产（history-contract 消费者） | `assembly.ts`、`gs-protocol.ts`、`interop.ts`、`mate.ts`、`metadata.ts`、`params-envelope.ts`、`query-v2.ts`、`reference-target.ts`、`history-sketch-owner-v192.ts`（合并/改名）、`direct-edit.ts`（改从 canonical 类型导入） |
| shared 内部（历史 plan） | `history-edit.ts`、`history-state.ts`、`history-preview.ts`、`history-undo-group.ts`（改 canonical 名称；仍不导出 barrel） |
| shared barrel | `modeling/index.ts`：删除 `export * from "./feature-executor.js"`；`commandContract` 改为 canonical 命令导出或保持命名空间但内容为 `FeatureCommand`；history 导出块去 V192 类型 |
| shared RPC | `LubanFeatureRpcInterface.ts`：`getHistoryTree` 返回 canonical `HistoryReadResult | LegacyHistoryReadResult`；`v2-fields.ts` 如无参数变化则不动 |
| web | `useHistoryTreeRead.ts`（V192 判别→canonical/legacy 判别）、`HistoryTreeReadDiagnostics.tsx`、`PartStudioPage.tsx:1287-1293`（仅类型/判别）；产品树/undo 不动 |
| viewer | 无 |
| 私有 backend | `link:` 配对：`getHistoryTree` projector/legacy parser 编译；不实现 R2 持久化；不写私有路径 |

> **基线方法**：用 TS parser import 说明符扫描 + `tsc --noEmit` 清零；禁止单行 grep 命中数
> 代替 import 面；禁止 skip/grepInvert/disable 测试。

---

## 6. 数据、事务与安全

### 6.1 数据事实源

- **不变**：`params` 仍是模型/特征参数事实源；几何是求值产物；`HistoryRow` 是排序/身份/
  端口/状态契约，不是第二份几何事实。
- **无 BIS schema 变更、无数据迁移、无新持久字段**：`paramsRef.locator` 是 R2 的存储地址
  契约，R1-2 不写 BIS、不迁移旧文档。
- **旧文档**：X-41 只读；`LegacyHistoryRow` 解码 `/1`/`/2`；读路径不分配、不写、不升级、
  不静默重解释；旧写入口继续 fail-closed。

### 6.2 事务 / undo / 写租约

- **R1-2 无运行时写路径**：纯 parser/plan/契约；不接 `BriefcaseTxns`/`saveChanges`，
  不新增事务。
- **R2 事务边界**：一个 `FeatureCommand`（含 N intents）→ 一个原子事务 → 一个 journal
  事件 → 一个 undo group；native 事务是物理通道，不是第二套逻辑 undo。
- **写租约/权限**：R1-2 不新增；R2 的 admission order 必须包含会话/租约/fencing；
  receipt actor 服务端派生；不信任客户端 actor。
- **audit**：`CommandJournal` append-only；receipt 可回放；不写密钥/客户数据/私有路径。

### 6.3 零写规则（契约必须规定，R2 执行）

以下情况必须**零写**、无 journal、无 undo group、无 stack、无 partial result：

1. 非法/未知 envelope、缺失 `commandId`/`idempotencyKey`/`base`；
2. 未知/缺失 `onMissingInput`、旧 `optional` 字段进入 canonical parser；
3. 非法 `(rowId, portId)`、重复 port、多输出无显式 specs、两个 main；
4. source row/port 不存在、forward/self/cycle、expectedKind/revision 不匹配；
   `sourceItem` 与 source port kind/owner 不匹配、region 缺 canonical `RegionRef`；
5. 非 active 源被 active 消费、非 active 行暴露 valid output；
6. `paramsRef` 缺失/digest 非法/locator 空/越界；
7. stale base（revision/journalSeq/rowsHash 任一不匹配）或 cold/unavailable base；
8. `expectedPlanDigest` 与重建 plan 不一致；
9. 同 idempotencyKey 不同 payload（conflict）；同 key 同 payload 重放不写；
10. 任何失败不得返回半棵树/半组 receipt。

### 6.4 安全

- 严格 parser：own enumerable data property、拒绝未知键/legacy 键/原型键、拒绝非 canonical
  JSON（稀疏数组/undefined/非有限数）；
- 不新增网络/文件/时钟/随机数依赖；digest 为纯函数；
- 公开仓不出现私有源码/路径/密钥/native 证据/客户数据。

### 6.5 性能与渲染（模板 §6）

- **N/A**：R1-2 只定义 shared 契约/纯 plan/严格 parser，无渲染路径、无 tile/draw call、
  无 native 调用、无持久化。性能预算仅为 parser/plan 的确定性 CPU 开销；实现 PR 若引入
  大对象深拷贝，必须给出基准或明确接受。
- 无视觉基线；UI 渲染归 R3。

---

## 7. 测试与证据计划

> 以下均为**计划**；当前未执行，不得写 PASS/计数。实现 PR 必须以真实命令输出为准。

### 7.1 单元/契约

- `history-contract`：owner union（feature/sketch/none）正例与 kind/owner 不匹配负例；
  `paramsRef` 按 rowKind 的适用域（envelope/sketch/variable）正反例、digest/locator
  负例；scope cursor 的 0..N 边界与 rank 派生 status；suppression cascade
  `causedByRowId`；`(rowId, portId)` 唯一；未知/legacy 键拒绝。
- `history-ports`：单一 `OutputPort` 形状；显式 specs 1:1；单输出 main 窗口；
  多输出无 specs/重复/双 main/隐式选择全部拒绝（复用现有测试并改为新类型）。
- `legacy-history-read`：`/1` 与 `/2` golden 逐行解码（canonical/deferred 保持 canonical
  类型，只有 legacy 行进 `legacyRows`）；`source` 正确聚合为 canonical/legacy/mixed；
  `optional` 映射只读；不静默提升；非法 legacy 数据 fail-closed。
- `feature-command`：`FeatureCommand`/`CommandPlan`/`CommandReceipt` 序列化 round-trip；
  `planDigest` 与 `history-preview` 相同算法；未知 intent 拒绝。
- `command`：base/idempotency/receipt/journal/session stack 语义；重放不追加 stack。
- `history-undo-group`：一个命令一个 group；member 引用；open/append/close/undo 顺序。

### 7.2 preview = commit（planDigest）

- 同一 `FeatureCommand` 的 preview 与 commit 产出同一 `planDigest`；
- 篡改 plan/digest → `history-preview/digest-mismatch` 零写；
- stale revision/journalSeq/rowsHash → `history-preview/stale-base` 零写；
- cold/unavailable base → `history-preview/cold-cache-unavailable` 零写；
- 语义等价输入（如 reorder group 顺序不同）归一化后共享 digest（沿用
  `history-preview.ts` 现有归一化规则）。

### 7.3 一个 undo

- 一个成功 `FeatureCommand`（含 N intents）→ 恰好一个 `UndoGroup`、一个 session item；
- 重试/重放不产生第二个 item；
- preview/cancel/no-op/internal/push/undo/redo 永不进组；
- undo 顺序 newest-first；跨 session/租约不继承旧 stack；
- 仍是纯 plan 测试；R2 再做真栈 undo。

### 7.4 负例 / 零写

- 非法 ports/inputs 全清单（§6.3）；
- sketch/feature owner 混用、`SketchOutputRef` 旧形状进入 canonical、`featureId` 旧字段；
- `paramsRef` digest 不匹配、locator 越界；
- idempotency 冲突；同 key 重放；
- 无部分结果：失败时 `rows=[]`/`plan=undefined`/`receipt=undefined`。

### 7.5 序列化兼容

- canonical `HistoryRow`/`OutputPort`/`InputEdge`/`FeatureCommand` golden JSON 逐字节稳定；
- `/1`、`/2` legacy fixture 解码到 `LegacyHistoryRow`，不改变旧 envelope 语义；
- `OutputRevision` 数值域和 wire string 规则不变；`paramsDigest` 正则不变；
- 不改变产品 `getFeatureTree` 的 JSON 形状。

### 7.6 StandaloneDb / 真栈

- **R1-2 不需要 StandaloneDb**：不接 RPC handler、不写 BIS/iModel、不跑事务；
  shared 单元/契约 + web/backend 编译即可。
- **全量 E2/E3 留给 R2**（backend 持久化/命令/undo/cursor）与 **R3**（web 单读模型/UI）。
  R1-2 目标明确改变 `getHistoryTree` RPC 返回类型，因此实现 PR **必做最小真栈 smoke**
  （打开文档 + `getFeatureTree` 不变 + `getHistoryTree` canonical/legacy 判别 + 零写帧）；
  未执行必须写“未执行”并由 ARB 记录风险接受，不得写 PASS，也不得用条件句省略。

### 7.7 构建 / 冻结 / naming

- shared build/typecheck/lint（lint 无新增；既有 8 个 main 错误登记）；
- web build/typecheck；viewer/editor 无改动；
- 六个 freeze check + `contract-bundle --mode ci`；
- naming baseline 净减少；文件 `history-sketch-owner-v192.ts` 去 V192；
- OpenAPI 重生成与人工核对。

### 7.8 known-red（登记，不隐藏）

| 项 | 状态 |
|---|---|
| `HistoryRowV192`/`HistoryPortV192` 等重复形状 | 现存；R1-2 实现后移除，之前为 known-red |
| `feature-executor` 在 production barrel | 现存；R1-2 实现后移除 export |
| `getHistoryTree` default-off、web 仅诊断 | 现存；R2/R3 才切产品 |
| `getFeatureTree` 仍是产品树且决定只读 | 现存；R3/2.0 才替换 |
| native `Undo`/`Redo` 仍是产品 undo | 现存；R2/R3 才统一 |
| shared lint 8 个 main 既有错误 | 既有债务；本切片不得新增 |
| X-41 检查入 `.bim` legacy fixture 缺口 | R1-3 补；不宣称完整回归 |
| 1.96 工作树 train 未冻结/未发布；1.95 已发预览候选（1.93–1.95 已签 X-43） | 由 CCB 记录；不得把预览候选当工业冻结/生产发布 |

（冻结矩阵 1.95 行的 C-1/C-2 状态冲突已于 2026-12-14 由 A0 更正，不再列为当前 known-red；
保留在 §2.3 作为起草时证据。）

### 7.9 独立评审

- 未参与实现的评审子代理 + 人类包/模块 owner；跨仓/shared/契约变更需 A0/ARB 评审；
- 子代理评审不替代人类签字；证据由独立 runner/QA 执行；
- 未执行的测试/真栈写“未执行”。

---

## 8. 回滚与发布

### 8.1 回滚方式

- 实现为**一个 shared 原子提交**（契约合并/改名 + 消费方 import + freeze/bundle/naming
  baseline 同批）；整体 `git revert` 即可回滚。
- 私有 backend 配对分支成对回滚；web 诊断导入同批回滚；不 force-push。
- 无数据迁移、无 schema 变更、无持久写入，故**无数据回滚**。
- 无 flag/双读/双写；canonical 读面在 R2/R3 前不接产品，回滚不影响产品 `getFeatureTree`。

### 8.2 兼容窗口

- 旧 `/1`/`/2` history read envelope 只读解码；旧写路径不保留。
- TS API 层破坏由 shared→backend→web 同批配对处理；不允许 consumer 先合并到未发布的
  shared 契约上。
- `interfaceVersion` 1.96.0 为工作树 bump；未发布前不承诺跨版本握手。

### 8.3 发布

- **不发布、不 push、不打 tag**；1.92 回滚对与 2.0 paired release 仍“未建立”；
  本 AIRR 不改变该结论；R5 发布门另行取得。
- 产物 provenance/签名/SBOM/artifact-mode 冒烟不在本切片。

---

## 9. 风险与阻断

| 风险/阻断 | 影响 | 处置 |
|---|---|---|
| Owner 未授权实现 | 不能开工 | 本 AIRR 是申请；§10 决策通过后才实现 |
| `onMissingInput` 语义无 Onshape/live 证据 | 可能自造行为 | D-R12-2 决策；默认 `fail`；`ignore-optional` 需 definition `required:false`；不凭联想 |
| `paramsRef.locator` 跨入 R2 存储设计 | 契约错位/迁移债 | R1-2 只定不变量，locator opaque；R2 铸造/校验；不得用 ECInstanceId/下标 |
| scope cursor 取代行级 rollback | 现有 parser/测试/fixture 破坏 | legacy 解码行级 rollback；canonical 只用 scope cursor；D-R12-4 |
| 统一 `OutputRevision` 与 `SketchOutputRevision` 品牌 | 违反 D-EX-2 | D-R12-1 明确；legacy 品牌只读；ARB 决定 |
| 单一 `OutputPort`/`OutputRef` 改名波及 9+ shared 消费者 | 编译/行为破坏 | TS import 扫描 + build/typecheck；同批修改；不 disable |
| 多输出 `main` 与 GS/Interop 表达（DR-8） | 协议阻塞 | 保持 fail-closed；R2 多输出落地前不伪造；ARB 决定 |
| reference executor 仍被生产 import | 第二 evaluator | 删除 barrel export；类型上移；import 扫描清零；D-R12-5 |
| 冻结/生成物漂移 | CI 红/契约不一致 | 同批 `--update` + A0 评审 + `--check`；bundle 从 clean 树重生成 |
| naming baseline 文件改名被拦截 | CI 红 | 真去 V192；净减少；带 reason 的评审更新（如仅 wire 字符串） |
| 1.96 版本债 + 矩阵状态（C-1/C-2 已于 2026-12-14 更正） | 版本/状态误读 | CCB 记录 1.96 “未冻结/未发布”；1.93–1.95 已签 X-43、1.95 已发预览候选；不把工作树/预览当工业签署 |
| R1-2 未做真栈，触碰 RPC 声明 | 完工证据不足 | 若改 RPC 声明，做最小 smoke 或写“未执行”；full E2 归 R2/R3 |
| 私有 backend 未配对 | 合并破坏 consumer | 配对编译/契约测试为合并前置；不写私有路径 |

---

## 10. 决策请求（Owner/ARB/CCB，逐条编号）

| ID | 决策 | 推荐 | 备选/后果 |
|---|---|---|---|
| **D-R12-1** | 采用 §4.1–§4.6 的单一 canonical 命名与合并：一个 `HistoryRow`（owner union）、一个 `InputEdge`/`OutputPort`、一个 `FeatureCommand`/`CommandPlan`/`CommandReceipt`/`CommandJournal`/`UndoGroup`；`HistoryRowV192`/`HistoryPortV192`/`SketchOutputRefV1` 只作被合并现状；旧读走 `Legacy*` 只读适配；统一 `OutputRevision`，`SketchOutputRevision` 仅 legacy 解码 | **批准** | 不批准则继续双行/三 ports/双命令，违反 P0-11/DR-2/DR-3/TR-3 |
| **D-R12-2** | 批准 `onMissingInput = 'fail' \| 'suppress-consumer' \| 'ignore-optional'`，canonical 行必填、默认 `fail`；`ignore-optional` 仅当 pinned definition `required:false`；旧 `optional` 只读映射 | **批准** | 不批准则保留隐式 optional，无法表达缺失输入语义 |
| **D-R12-3** | 批准按 rowKind 判别的 `HistoryRow.paramsRef` union：feature/directEdit/mateConnector/compositePart/plane/derived=`envelope`（paramsVersion:2+digest+locator）；sketch=`sketch`（revision/designHash，R1-3 语义）；variable/queryVariable=`variable`（variableRowId）；不提供 `none` 分支，旧无 params 行只读解码。digest 复用 `computeParamsDigest`；locator 由 R2 铸造；每行必须匹配其 rowKind 的 kind | **批准** | 统一 v2-only 会逼迫 sketch/variable 伪造 envelope；不批准则读模型无法驱动编辑 |
| **D-R12-4** | 批准 scope 级单 `rollbackCursor` + 行级 suppression、status 派生；删除 canonical 行级 `rollback.clipped/cursorRevision`；R1-2 定契约，R2 持久化，R3 显示 | **批准** | 不批准则 cursor/suppression 双态延续，TR-3 未闭合 |
| **D-R12-5** | 批准一个 `FeatureCommand`：preview=commit 同 plan/`planDigest`、强制 idempotencyKey、receipt、一个 journal、一个 undo group；`reference evaluator` 移出 production barrel（内部 test-only）；生产 evaluator 只在 R2 | **批准** | 不批准则第二 command/evaluator/journal 继续，无法满足 R1-2 退出 |
| **D-R12-6** | 批准跨仓与版本口径：shared 先行，私有 backend `link:` 配对编译、web 诊断导入配对；`interfaceVersion` 工作树 bump **1.96.0**（CCB 记录 1.96 未冻结/未发布；1.93–1.95 已签 X-43，1.95 已发预览候选）；freeze/bundle/OpenAPI/naming baseline 同批；R1-2 不做产品读模型/R2 持久化/真栈 E2；因本切片改 `getHistoryTree` RPC 返回类型，**最小真栈 smoke 必做**（或明确写“未执行”，不得省略） | **批准** | 不 bump 则无法去 V192 类型名，本切片不能宣称冻结；不配对则合并破坏 consumer |
| **D-R12-7** | 批准 `UndoGroup` 为唯一 undo 权威；session undo 只存 `undoGroupId` 引用；`JournalToken` 是 `HistoryBase` 的四字段投影；**Agent batch = 一个 FeatureCommand（N intents）/一个事务/一个 undo/receipt**；现有 agent batch `partial` 语义退役（breaking，需配对 R2/web） | **批准** | 保留旧 batch partial/N 个 undo group 会与原子命令、一个 undo、零写/回滚冲突；partial 退役需 CCB 记录 |
| **D-R12-8** | 批准 `plane`/`derived` 为 feature-backed：owner 必须为 feature（必须有 featureInstanceId）；paramsRef 必须为 `envelope`；可有输出；owner=none 不适用于这两类，缺 featureInstanceId 的新行 fail-closed；旧无 owner 行只读解码 | **批准** | 不批准则 plane/derived 行出现无 owner 却有 params/输出的类型不可表达矛盾 |

**Owner 签字**：未签。
**ARB/CCB**：未签。
**结论**：草案；修改/批准前不得实现。

---

## 11. 不宣称

- 不宣称本 AIRR 已批准、已开工、已实现、已冻结、已发布。
- 不宣称 R1-2 的任何验收项 A1–A8 已满足；本文件无 PASS、无测试计数、无构建/真栈证据。
- 不宣称 `HistoryRow`/`InputEdge`/`OutputPort`/`FeatureCommand` 的合并已经落地；
  现状中的 `HistoryRowV192`/`HistoryPortV192` 等只是被合并的现状证据。
- 不宣称任何能力 `supported/full`、旧文档迁移已批准、1.92 回滚对存在、
  2.0 paired release 已发生。
- 不宣称冻结矩阵新增的 1.96.0 行已批准/冻结；1.95.0 行的 C-1/C-2 状态冲突已于
  2026-12-14 由 A0 更正，但更正本身不等于 1.96 契约获签。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。

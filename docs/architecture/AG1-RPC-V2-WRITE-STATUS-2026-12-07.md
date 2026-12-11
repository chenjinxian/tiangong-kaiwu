# AG1 RPC v2 写切片状态（2026-12-07）

状态：**实现 + 单测/StandaloneDb + 隔离真栈（RPC 层，schema 2 场景 + topology write-time seed）证据；
未配对发布、不勾 Gate/Stage。**
本文件记录 2026-12-07 RPC v2 写/创建/拓扑引用/topology seed 切片与 X-07 残余守卫的**当前事实**，
不替代 ADR/AIRR，也不构成发布或架构冻结。

> **2026-12-08 状态校正**：C7/`applyFeatureOps` 的组 RPC/服务层已落地；这里“operation
> groups 未做”应读作 **v2 成员组（memory-model refs）未接/未产品启用**，不是“组机制
> 不存在”。sketch v2 持久化/Web 启用见独立状态文档；不得用本行否定已有切片。
>
> **2026-12-10 状态校正**：C3 1.90 未发布列车落地后，私有写安全清单同日同步为
> extrude/revolve/hole/fillet/chamfer/shell + **booleanAdd/booleanSubtract/loft/sweep**
> （草图驱动 v2 字段；声明校验后置载荷规则，夹带 v2 body/face/edge refs 仍
> `RPC_V2_WRITE_UNSUPPORTED_FEATURE`；boolean 仅接受 `sketchId` 形态、无内联
> `profile`）。`RPC_V2_WRITE_MODE=off` 下**直调服务**对这几类 v2 声明由
> `RPC_V2_WRITE_UNSUPPORTED_FEATURE` 变为 `RPC_V2_WRITE_INTENT_REQUIRED`（仍零写、
> fail-closed）；RPC 边界 off 行为不变。测试与类别级证据见
> `C3-V2-WRITE-SAFETY-LOFT-SWEEP-EVIDENCE-2026-12-10.md`（定向 71/71、相关 102、
> 服务簇 198、`src/feature` 230 files/2627 passed +1 expected fail +8 skipped；
> `tsc --noEmit` PASS）。消费门 `SKETCH_V2_FEATURE_CONSUME` 仍 off；未启用能力、
> 未配对发布、不勾 Gate/Stage。

## 0. 效力与不宣称

- 本文只登记代码路径与可复现测试结果；未 commit/push 的改动仍是工作树状态。
- 真栈证据以 `AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07.md`、
  `AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07.md`（旧负例基线）与
  `AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`（首写 seed 正例 PASS）为准
  （隔离栈；UI 对话框、shell 创建、sketch v2、groups、off、Linux、release 均
  NOT COVERED）。
- 不宣称：paired release、artifact 1.88、Linux/CI native、G0/G1/G2/G3、
  Stage 1、v2 写默认开启、草图 v2 持久化、装配/工程图/互操作、legal。
- 默认配置不变：`RPC_V2_WRITE_MODE=off`、`VITE_RPC_V2_WRITE_MODE=off`；enforce/shadow 为显式 opt-in。
- X-07 仍 OPEN（见 §5）。

## 1. 后端 v2 写（私有 `luban-backend`）

### 1.1 行为

- 门：`RPC_V2_WRITE_MODE=off|shadow|enforce`（默认 off）；仍要求 `NAMING_V2_ENABLED` 与 1.0.4 前置。
- `off`：保留切片前稳定码，不写 v2。
- `shadow`：预览可携带 v2 声明，提交零写（`RPC_V2_WRITE_SHADOW_ONLY`）。
- `enforce`：安全类型 `extrude/revolve/hole/fillet/chamfer/shell` 在同一 `EditTxn` 写
  `ParamsEnvelope.params` + `Feature.paramsVersion=2` + 一条 Naming `featureInstance`
  + 本次 active 输出 body 的 `body` Naming 记录（幂等；2026-12-07 body 身份生产者切片，
  私有工作树；未 commit/未真栈）。fillet/chamfer/shell **insert** 携带 legacy seed
  （`{nodeId,entityId}` + `bodyKey`，无 canonical ref）时，在同一事务内经 native 唯一
  命中校验分配一条 `TopologyBinding`，并把 effective params（seed 保留 + canonical
  `edgeRefV2`/`faceRefsV2`）写回同一 ParamsEnvelope（2026-12-07 topology seed 切片，
  私有工作树；OD-IP-1..4）。
- v2 拓扑/body 引用：`V2RefAuthority` 在 warm/rebuild/EditTxn 前对 Naming ledger 与 scope-limited
  body elements 做只读 fail-closed 解析；body ref 要求过渡性非空 `bodyKey`。
- 引用只存于 `ParamsEnvelope.params`（无第二几何存储）；digest 对表达式物化后的有效 params 计算。
- operation groups：组 RPC/`applyFeatureOps` 服务层已落地；未接的是 v2 成员组
  （memory-model refs）与产品启用。sketch v2 持久化/Web 启用见独立状态文档；
  不得把“成员组未接”读成“组机制不存在”。

### 1.2 稳定码

`RPC_V2_REF_INVALID`、`RPC_V2_REF_MISSING`、`RPC_V2_REF_AMBIGUOUS`、`RPC_V2_REF_CROSS_DOCUMENT`、
`RPC_V2_REF_CROSS_WORKSPACE`、`RPC_V2_REF_MISMATCH`、`RPC_V2_REF_STALE`、`RPC_V2_REF_UNSUPPORTED`
（另有既有 ledger 码）。

### 1.3 测试（2026-12-07 实测）

- `npx tsc --noEmit`：PASS。
- v2 写/字段/ref/group/RPC 定向：132 passed；其中 ref 写套件 14/14。
- 全量：**314 files passed | 1 skipped；3763 passed | 1 expected fail | 24 skipped（3788）；exit 0**。
- 全仓 eslint 仍有既有 468 项非本切片问题；本切片文件定向 eslint clean。

### 1.3.1 隔离真栈（RPC 层，2026-12-07）

- 参数写切片（`AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07.md`）：enforce `2 passed, 1 skipped`（MS host
  进程 + 真实 briefcase/iModel，页面 `/ipc` 真实 RPC 客户端）证明 v2 extrude 创建与 `updateParams` 被
  接受；MS 侧 ECSql：`Feature.paramsVersion=2`、legacy `params=""`、恰一条 `ParamsEnvelope`（digest
  匹配）、恰一条 active `featureInstance`，identity 跨编辑稳定；push + 完整重开后 oracles 保持。shadow
  `2 passed, 1 skipped`：v1 正常写；v2 create/update 均以 `RPC_V2_WRITE_SHADOW_ONLY` 拒绝，前后 ECSql
  diff 零新增/零 envelope/零 identity。
- 拓扑/body 引用切片（`AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07.md`，同一隔离 harness 扩展）：
  enforce `3 passed, 2 skipped`；负例 6 项（错 document token / 错 workspace / stale version pin /
  unknown body identity / BodyRef 缺 bodyKey / BodyRef unknown bodyId）均稳定拒收
  `RPC_V2_REF_CROSS_DOCUMENT|CROSS_WORKSPACE|STALE|MISSING`，且 MS 侧 ECSql 前后零写（Feature/
  ParamsEnvelope/NamedRecord/DocumentIdentity/NamingLedger/TopologyBinding/LegacyNameMapping/
  NamingOperationReceipt 计数与 envelope params 逐字不变）。positive canonical `edgeRefV2`+`bodyKey`
  fillet **NOT RUN**：真栈无 body/topology 身份生产者（`getBodies.bodyId` 缺失、0 条 active body
  `NamedRecord`、0 条 `TopologyBinding`、`resolveEdgeRef` 仅返回 legacy `{nodeId,entityId}`；
  `NamingService.allocateTopologyBinding` 仅由 StandaloneDb 迁移 CLI 触达），skip 注解记录原因，
  未用合成身份放水。shadow `2 passed, 3 skipped`：v2 fillet 携带 `edgeRefV2` 也在 shadow 写门以
  `RPC_V2_WRITE_SHADOW_ONLY` 零写拒收。
- 未覆盖：UI 对话框提交、shell 创建、sketch v2 持久化、operation groups、`off` 模式、Linux MS 容器、
  release/paired release；ambiguous binding 与 unknown-edge-with-valid-body 因无身份生产者 NOT RUN。

### 1.3.2 body 身份生产者切片（私有工作树，StandaloneDb-only）

- 新切片补齐 running MS 的 **body** 身份生产者：首次 enforced v2 写在同一 `EditTxn`
  内为输出 body 分配/复用 `NamedRecord{idKind:"body", ownerKind:"body",
  ownerKey:<BodySolid ECInstanceId>}`（0→分配、1→复用、>1→fail-closed、tombstone
  不复活；consumed body 跳过）。失败=事务 abandon=零写；undo/redo/冷重开保持同一
  `bodyId`。
- `getBodies`（1.88 能力门）由既有投影返回真实 `bodyId`/`refVersion:2`；legacy/1.87
  客户端形状不变。用该真实 `bodyId` 构造的 v2 `mergeScope` BodyRef 在 StandaloneDb
  正向通过并持久化于 ParamsEnvelope。
- 证据（StandaloneDb，非真栈）：body identity helper 6 tests + RPC v2 body identity
  6 tests（含 `operation=new` 同事务新体）；定向 v2 写/ref 31、Naming/Migration 80、
  RPC 63、FeatureService/Params 65 全 PASS；`tsc --noEmit` PASS；全量 backend
  `316 passed | 1 skipped` files、`3775 passed | 1 expected fail | 24 skipped`（3800）、
  exit 0。
- **仍未实现（旧基线，2026-12-07 后续切片已补，见 §1.3.3）**：`TopologyBinding`
  运行时分配（首次引用 seed 契约与 `outputRevision` 权威待 Owner/契约决策，见
  `AG1-REAL-STACK-IDENTITY-PRODUCER-DESIGN-2026-12-07-DRAFT.md`），因此
  `resolveEdgeRef` 仍无 `EdgeRefV2`、positive canonical-ref fillet/chamfer 真栈
  场景仍 **NOT RUN**。
- 无 schema/RPC/shared/web 变更；未 commit/push、未接入真栈、不是发布证据。

### 1.3.3 topology first-reference seed 切片（私有工作树，StandaloneDb + 隔离真栈 PASS）

- Owner D-2026-12-07-04 / OD-IP-1..4：
  - **OD-IP-1**：v2 fillet/chamfer/shell **insert** 的 legacy seed 在同一 `EditTxn`
    内经现有 native 枚举（`resolveTopologyIds` → op32/op36）验证唯一命中后，通过既有
    `NamingService.allocateTopologyBinding` 分配 bindingKey；无独立分配事务、无新
    seed RPC。seed/binding 与 FeatureOp 同事务：任何 seed 校验/身份/权威/持久化错误
    使事务 abandon（零写）；求值失败但 FeatureOp 仍提交（status=1 失败级联）时，
    feature 行与引用身份随事务保留（与 body 身份切片同口径，不伪造几何）。
  - **OD-IP-2**：最小 `OutputRevision` 权威实现于既有
    `DocumentIdentity.jsonProperties.luban.outputRevision`（版本化、严格解析、
    文档级单调 sequence + 每 Feature 最近 revision；只在该 FeatureOp 的 EditTxn 写，
    undo/redo 历史回放不 stamp；缺失/损坏/前向版本 fail closed）。**不新增 EC
    schema**；`FeaturePort`/`OutputRevision` BIS element 仍为设计，schema ADR 落地后
    需迁移。
  - **OD-IP-3**：web fillet/chamfer 创建门增加首写 seed 放行（全部 edge 为
    `{edge,bodyKey}` legacy 且无 canonical ref；混排仍拒收）；`resolveEdgeRef`
    增加 revision-scoped canonical `EdgeRefV2` readback（读路径零分配；body 当前
    source output revision 与 binding 一致时才返回）。
  - **OD-IP-4**：runtime `persistentId` = `kn:<nodeId>:<entityId>`（opaque kernel
    候选透传；不编码平台语义）。
- binding 唯一性按 `(bodyStableId, topologyKind, persistentId, outputRevision)`；
  同 revision 重复引用复用同一 bindingKey；>1 active → `RPC_V2_REF_AMBIGUOUS`；
  tombstoned 不复活；canonical ref 的 binding outputRevision 与当前 upstream output
  revision 不一致 → `RPC_V2_REF_STALE`（不静默 re-stamp）。updateParams 不接受
  seed（首写才分配）。
- 作用域：body consume/delete tombstone、pattern/mirror 派生 body、copy/fork remap
  仍 **未实现**（OD-IP-5）；active body / body NamedRecord 校验保持 fail-closed。
- 测试（私有工作树，StandaloneDb）：`OutputRevisionAuthority.test.ts` 6、
  `TopologySeedWrite.test.ts` 12、`FeatureRpcImpl.v2TopologySeed.test.ts` 9
  （seed→binding→canonical 持久化、幂等/歧义/tombstone/缺失/消费体/冷重开/
  上游编辑 stale/seed-only update 拒收/readback）；既有 v2 ref 14/14（fixture 改为
  真实 v2 base + 真实 revision）。`npx tsc --noEmit` PASS。
- 隔离真栈（`AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`，新 compose
  project `tkv2-topowrite-20261207c`）：enforce **4 passed | 1 skipped**
  （positive seed fillet：真实 `resolveEdgeRef` seed → 同事务 binding
  `outputRevision=1` → canonical edit → push/完整重开保持；负例 6 项零写 &&
  shadow **2 passed | 3 skipped**（v2 create/update/fillet 均
  `RPC_V2_WRITE_SHADOW_ONLY` 零写）。live 栈未触碰。未 commit/push、未发布。

### 1.4 已知边界

- named-version pins / named config contexts 仅结构校验，无锚点时不做版本核验。
- 仅解析到当前 active 身份；无 tombstone/lineage split/merge 收敛。
- RPC pre-init ref gate 只查 ledger；body element/scope 在 service preflight 复核（仍在用户事务前）。
- 新文档上 `ensureInitialized` 可能先建 schema/init 基础设施；ledger 级失败已由 pre-init gate 拦截。

## 2. Web v2 创建门

- 门：`VITE_RPC_V2_WRITE_MODE=off|shadow|enforce`（默认 off）；中心守卫覆盖 `applyOp/applyOps`。
- enforce 创建：`extrude/revolve/hole`（digest 仅覆盖 params；声明不含身份）以及
  fillet/chamfer（每条选中边携带 canonical `edgeRefV2` + 过渡 `bodyKey`，**或**全部为
  legacy `{edge,bodyKey}` 首写 seed——后者由后端同事务分配 canonical 身份；混排仍拒收）。
- extrude/revolve 仅允许 canonical BodyRef v2 作为 `mergeScope`；legacy-only body 读面 fail-closed。
- shadow 创建：预览可带 v2 声明，提交零写；off 保持 legacy 字节不变。
- 仍 blocked：shell 创建（共享 1.88 `resolveFaceRef` 只返回 `LubanTopologyId`，无可构造 FaceRefV2），
  MoveFace/Draft 创建，未知类型/畸形载荷。
- 测试：web 205 files / 3447 tests；`tsc --noEmit`、build、lint、`typecheck:e2e` PASS。

## 3. Web v2 拓扑/body 引用写

- `rpc-v2-write-gate.ts` 新增纯 canonicalizer：`canonicalBodyTargetRef(s)`、
  `canonicalEdgeTargetRefs`（shared `parsePersistentRefV2`，全有或全无，document/workspace 一致）、
  `canonicalFaceTargetRefs`（shared `validateFaceRefsV2Alignment`）。
- 稳定拒绝码：`web-v2/ref-missing|ref-invalid|ref-kind-unsupported|ref-scope-mismatch|ref-ambiguous|ref-set-mixed|body-key-missing`；
  face 结构错误沿用 `rpc-v2/face-refs-*`。
- 创建门改为 capability-aware（`not-required | ready | blocked`）：拓扑类型仅在 ready 时放行。
- 已启用（enforce）：fillet/chamfer 创建（canonical 或首写 seed）与 v2 行编辑；shell v2 行编辑；
  extrude/revolve 的 canonical `mergeScope`；hole 创建不变。shell 面创建仍 blocked。
- 无 ID 合成、无 ECInstanceId/index/最近邻回退；混合 legacy/v2 集合 fail-closed。
- **拓扑首写 seed 已启用（私有工作树）**：body 身份与 topology binding 生产者已落地
  （§1.3.2/§1.3.3）；enforce 下 fillet/chamfer 创建可直接提交 legacy `{edge,bodyKey}` seed，
  后端验证 native 唯一命中并在同一 `EditTxn` 分配 binding/outputRevision。无合成 ID；失败
  零写。隔离真栈正例 **PASS**（enforce 4 passed/1 skipped，shadow 2 passed/3 skipped），
  见 `AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`。
- 测试：新增 `rpc-v2-target-refs.test.ts` 40；定向 v2 135；FeatureDialog 354（11 新增）；
  useFeatureSystem 56；全量 205/3447 PASS；build/lint/tsc/typecheck:e2e PASS。

## 4. 决策门（未批则不做）

- Q-7 `resolveQuerySpec`、N-4 Query BIS/schema/migration、GeometryService D-03..D-05、Feature Manifest：
  见 `DECISION-PACKAGE-QUERY-GS-MANIFEST-2026-12-07-DRAFT.md`（Owner/ARB pending）。
- 草图 v2 持久化/Web 启用：见 `SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md`；
  SV2-OD-01..15 仍未决，未实现。
- 装配/Mate：`AIRR-ASSEMBLY-MATE-01-2026-12-07-DRAFT.md`（DRAFT，未评审）。

## 5. X-07 公共 BRep 写/恢复守卫（残余切片）

- 已有：`EditTxn` insert/update、Element/GeometryPart serialize/deserialize convert 边界前置握手。
- 本切片新增/收紧（public `itwinjs-core`）：
  - 二进制 `geometryStream`（Uint8Array/Buffer/DataView/ArrayBuffer）在 insert/update 时视为可能含 BRep，
    需握手；读取/反序列化 raw-copy 行为不变。
  - `IModelDb.inlineGeometryParts()` 在 native 派发前强制握手。
- 测试：`ElementGeometryWriteHandshake.test.js` **93 passing**；与 `NonOpBRepEntryHandshake`、
  `BRepGeometryGuard`、`ElementGeometryCacheOperationGuard` 组合 **287 passing**；
  `rush build --to @itwin/core-backend` PASS。
- 仍 OPEN：handler mutation/TOCTOU、binary restore 读取、`IModelElementCloneContext.cloneElement` native 路径、
  进程内 `_nativeDb`/`IModelNative.platform`/raw SQL/ECSQL/changeset apply-revert 旁路、自定义 aspect 不透明载荷、
  `BRepData` tag 往返降级、native build wiring 未提交、Linux/CI/release/真栈证据。
- 结论：**X-07 仍 OPEN**，不得宣称关闭或作为发布证据。

## 6. 交叉引用

- `ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`（RPC 1.88.0 additive 字段）
- `ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07.md`（strict/Any 拓扑 id）
- `AG1-PHASE-B-STATUS-2026-12-06.md`（shared 契约层状态）
- `EXCEPTIONS.md`（X-07/X-30/X-31/X-32）
- `AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07.md`（真栈证据；若存在则以其中 PASS/NOT RUN 为准）
- `AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`（首写 seed 正例隔离真栈证据；NOT RUN 时记录原因）

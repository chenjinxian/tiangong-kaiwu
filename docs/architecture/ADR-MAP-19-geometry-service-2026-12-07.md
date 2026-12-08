# ADR-MAP-19：GeometryService 实现（D-03..D-05）

> 状态：**Owner-acting ARB sign-off 2026-12-08; default-off implementation authorized; not frozen/not released.**
> （Owner 兼任 ARB 签核（非独立 ARB）；Security 评审与配对发布仍为独立门。）
> **2026-12-08 shared-only 实现补充**：GSP-P0Q/P1 的共享契约（`gsProtocolVersion`、
> `resolverVersion`、严格 `GsQueryNodeV2`/`QuerySpecV2`、digest-over-payload）与
> GSP-P2 的 op-owned `materializedParams` 已在 `@luban-cad/shared` 落地（见 §16）；
> **GSP-P0（完整 21 特征 GeometryOp SPI）的共享契约也已落地**（`GsFeatureOpV2`
> additive op、per-feature typed field table/pins、显式 supported/unsupported 集；
> 见 §16.1/§16.4）。GSP-P3（journal/receipt）仍按原决定执行。
> **无 GS/MS runtime、无 backend/web 接线、无真栈、无发布**。
> （中文：提议供 ARB 评审；Owner 已于 2026-12-07 批准方向；2026-12-08 shared 契约切片已实现（§16）；GS/MS runtime 未实现、未冻结。）
> **Owner rulings recorded 2026-12-07; updated design below; coding still requires ARB review and the listed tests.**
> （Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 的 RT-08/RT-10/RT-11；
> 红队 findings 的逐项处置见 §14。本文仍不是 ARB 批准、不是实现/Security 授权。）
> 日期：2026-12-07
> 决策来源：`AG1-OWNER-DECISIONS-2026-12-07.md` §2（D-2026-12-07-02）
> GS 拓扑、GS 协议、GS 写回、GS artifact store。
> 关联：ADR-MAP-01/02/06/08/09、ADR-G2-06、`DECISION-PACKAGE-QUERY-GS-MANIFEST-2026-12-07-DRAFT.md`
> §3、`AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`、`MAP-FULL-WBS-2026-12-06.md` D-03..D-05、
> `luban-cad/packages/shared/src/modeling/gs-protocol.ts`、`query-engine.ts`、`command.ts`。
> 影响面：MS 宿主、GS kernel worker 进程池、共享协议/EvalRequest/ArtifactManifest、CAS
> artifact store、写回事务、取消/背压/崩溃隔离、Security 评审。
> **本 ADR 只使用公开、脱敏事实；不含私有仓路径、源码、密钥、token、native 构建证据或客户数据。**
>
> 现行状态不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release；
> Legal 保持 blocked。** 本 ADR 不实现 GS、不接线 artifact store、不关闭任何 Gate/Stage。

> **前置声明**：ADR-MAP-02（Owner approved 2026-12-05）只批准**契约方向**，不等于实现授权。
> 本 ADR 是 D-03..D-05 的实现级提案；在 in-MS 同接口阶段完成并经 ARB 确认前，不批准同机 GS
> 进程池。Security 评审前不得接线 artifact store；未获 Owner 数值批准前不得宣称 AT-12 通过。

---

## 1. 决策摘要

| 项 | 决定 |
|---|---|
| GS-D1 拓扑 | **先 in-MS 同接口模块**（纯重构、同 `EvalRequest`/`ArtifactManifest` 语义），完成并验收后才批准**同机 GS 进程池**；拒绝 worker-threads-only 作为崩溃隔离；全远程只作 scale-out 备选。 |
| GS-D2 协议 | **唯一 shared 协议**：`gsContract.EvalRequest`/`ArtifactManifest`/`CommandEnvelope`/`GsOpPlan` + CAS locator；不定义第二套协议。`materializedParams` 归属 op 记录；`idempotencyKey/payloadHash` 归属 MS journal/receipt，不进入 GS wire envelope。 |
| GS-D2 版本 | `EvalRequest`/`ArtifactManifest` 必须携带 **`gsProtocolVersion`** 与 **`resolverVersion`**；产品/新写回**只选 v2 family**（v1 仅 legacy conformance/只读）；**恰好一个 family 在场**；混用/缺失/未知版本 fail-closed（D-2026-12-07-06 RT-10）。 |
| GS-D2 查询完整性 | op-local query 必须是严格 `QuerySpecV2`（或严格版本化 GS query 类型）：拒绝未知键、重复 nodeId/未知 kind，`queryHash` 从 canonical spec 重算，`queryResolutionDigest` 覆盖**实际 payload**（D-2026-12-07-06 RT-08）。 |
| materializedParams | **op 记录所有**；`EvalRequest` 顶层禁止 untyped bag；ADR-MAP-02 附录已正式记录该归属（RT-11，见 §4.2）。 |
| GS-D2 前置缺口 | **2026-12-08 shared 契约已补齐 GSP-P0（21 特征 `feature` op + per-feature typed fields/pins）与 GSP-P1（v1/v2 family 判别）**；GS/MS runtime 消费、backend/真栈仍未实现。2026-12-07 时点缺口为：`gs-protocol.ts` 只覆盖 envelope/create-merge/query/provenance/writeback/CAS 物化，没有完整 GeometryOp SPI；`resolvedAnchorBindings` 使用 v1 类型。**GSP-P0/P1 shared 契约必须在 GS 消费 v2 查询前关闭（已关闭）；runtime 接线仍须单独评审。** |
| GS-D2 artifact store | CAS（内容寻址）；tenant/workspace 隔离、artifact ACL/PEP、加密、保留/GC、审计是 **GS-D2 批准条件**；Security 评审前不得接线；默认跨租户去重 = deny。 |
| GS-D3 取消/背压 | 有界 admission 队列 + queued deadline + per-doc/user/pool 配额 + 优先级；**不承诺 in-flight cooperative cancel**；硬超时 = kill 隔离 worker；稳定码 `gs/backpressure`/`gs/queue-timeout`/`gs/timeout`/`gs/worker-fault`。 |
| GS-D4 op-local Query | GS 在 `GeometryContext`/id-map 内本地求值；MS 只注入 anchor bindings；**无 MS 回调**；缺失/重复/hash 不符 fail-closed；AG1/AG2 对 op-local 返回 `unsupported`。 |
| GS-D5 写回 | **MS 唯一写回**；写回事务内重查 token/command/config/lease/digest/declared outputs/id-map/artifact；任一不符拒绝整个 manifest、**零写**；不重试缓存、不用 last-healthy 兜底。 |
| 状态 | 本文不是 ARB 批准、不是实现完成、不是 Security 批准、不是发布/Gate 证据。 |

---

## 2. 背景与当前事实（source-verified 2026-12-07）

1. **ADR-MAP-02（Owner approved 2026-12-05）** 已决定：同机 GS 进程池 + MS 拥有 briefcase/
   writeback；GS 纯函数；EvalRequest/ArtifactManifest；CAS；stale-base 重查；崩溃隔离复用
   solver worker 模式；**先 in-MS 模块再进程池**；拒绝 worker-threads-only。
2. **ADR-G2-06（Proposed）**：solver 专用 worker；有界队列/backpressure/queued deadline；
   **不承诺 in-process hard timeout/in-flight cancel**；硬超时只能 kill 隔离 worker。它是设计
   边界，不是实现授权。
3. **shared `gs-protocol.ts` 现状**（已核对）：
   - 纯契约/严格解析/verify/digest/writeback/物化/一致读；**没有** GS/MS runtime、进程、
     worker、网络、kernel/solver。
   - `EvalRequest`：`sourceToken`、`command`、`config`、`queryResolutionDigest`、
     `evalEnvelope`、`opPlan`、`resolvedAnchorBindings`、可选 `resolutionDiagnostics`/
     `resolvedRefs`/`inputArtifactLocators`/`topologyIdMaps`/`unchangedOutputs`。
   - `ArtifactManifest`：`sourceToken`、`command`、`config`、`queryResolutionDigest`、
     `outputArtifacts`、`dirtyPorts`、可选 `topologyIdMaps`/`entityProvenance`/`opResults`/
     `diagnostics`。
   - `GsOpPlan = GsOp[]`；`GsOp` 只有 `create-merge` 与 `query` 两种；**没有完整 21 特征的
     geometry op payload**。
     > **2026-12-08 更新**：v2 `GsOpPlanV2` 已 additive 增加 `feature` op
     > （`GsFeatureOpV2`；21 特征 SPI，见 §16.1/§16.4）；v1 `GsOpPlan` 仍只有
     > create-merge/query。以下“现状”描述保留为 2026-12-07 时点记录。
   - `applyWriteback(session, manifest)` 已实现 token/command/config/digest/lease 重查与
     undeclared-output 拒绝；`materializeDirtyPorts(dirtyPorts, budget)` 已实现 bytes budget；
     `readConsistent` 已实现 mvccPinned/recheckAndRetry/unpinned。
   - **v1/v2 缺口**：`EvalRequest.resolvedAnchorBindings` 与 `resolvedRefs` 使用
     `query.ts` 的 `ResolvedAnchorBinding`/`PersistentRef`（v1），不是 `query-v2.ts` 的
     `ResolvedAnchorBindingV2`/`PersistentRefV2`。Q-7/N-4 使用 V2；不得静默重解释。
4. **shared `command.ts` 现状**：有完整 command/journal 参考契约（`CommandEnvelope`、
   `CommandReceipt`、`JournalEvent`、`IdempotencyRecord`、`CommandJournal`），但文件头明确
   是 **in-memory reference coordinator**，无 backend/BIS/RPC 接线。
5. **命名冲突**：`gsContract.CommandEnvelope`（wire echo，5 字段）与
   `commandContract.CommandEnvelope`（durable journal，含 `idempotencyKey/payload/
   payloadHash/sessionId?` 等）是**两个不同 shared 形状**，经 `modeling/index.ts` 的
   `gsContract`/`commandContract` namespace 导出，不得互换。
6. **GS 未实现**：D-03..D-05 仍 NEXT；无进程池、无 artifact store、无 op-local runtime、
   无真栈证据。数值预算（p50/p95、队列/配额、bytes/changeset）待 Owner S-4/AT-12。

---

## 3. GS-D1：拓扑与角色分离

### 3.1 决定

1. **第一步（强制）：in-MS 同接口模块**。在 MS 进程内实现与未来 GS 完全相同的
   `EvalRequest`/`ArtifactManifest` 语义、同样的解析/校验/结果形状；不跨进程、不改协议。
   - 目的：先验证语义、provenance、id-map、writeback 重查、预算和失败路径；把“协议是否
     正确”与“进程/崩溃隔离”分开。
   - in-MS 阶段**不是终态**；native abort/SEH 仍会杀宿主，不得宣称崩溃隔离。
   - in-MS 与进程池必须同语义；不得形成第二执行权威。
2. **第二步：同机 GS 进程池**（仅在 in-MS 阶段完成并通过 ARB 确认后）。
   - 无状态 kernel worker 池；每个 worker 是独立 OS 进程；native 崩溃只杀该 worker。
   - Windows 使用 Job Object（或等价进程组/沙箱）限制子进程；Unix 使用独立进程组；
     worker 不继承 briefcase/凭据/用户 token。
   - worker 不持 briefcase、不连 Hub、不回调 MS、不暴露公共网络端口；只经本机 typed IPC
     与 MS 通信。
   - 池大小/并发/队列/重启退避由 Owner/S-4 数值批准；未批准前使用内部保守值且 feature
     flag off。
3. **专用 Slvs worker 独立**：草图求解/drag/diagnostics 使用专用 worker，不得并入通用 GS
   worker；GPL/on-prem 许可边界按 ADR-G2-06/X-08，Legal 仍 blocked。
4. **未来 document actor 不由 GS 池替代**；GS 池不是 per-document actor，也不绕过
   ADR-G0-09 的 C5/C7 前提。
5. **拒绝**：worker-threads-only 作为崩溃隔离；GS 持 briefcase/回调 MS；GS 直接写 BIS/
   分配持久 ID；in-MS 模块作为终态。
6. **全远程 GS** 只作 scale-out 备选；协议 transport-agnostic；默认同机；RTT/tenancy 未证明
   前不得作为交互预览主路径。

### 3.2 阶段门

| 阶段 | 内容 | 门/证据 | 回退 |
|---|---|---|---|
| G-GS-0 | 共享协议缺口关闭（GSP-P0/P1/P2/P3）+ 契约测试 | ARB + shared 契约 | 不启动 in-MS |
| G-GS-1 | in-MS 同接口 conformance（无进程） | 语义/双 op/写回重查/预算/负例 | feature flag off |
| G-GS-2 | 同机进程池 + 队列/崩溃/杀 worker + 本地 CAS | 真栈 + crash/timeout/backpressure | 回 in-MS 同接口 |
| G-GS-3 | op-local QueryEngine（AG3） | 双 op 查询、无回调、id-map | 回 unsupported |
| G-GS-4 | artifact store 安全/租户/加密/保留/GC | Security 签字 + 真栈 | 回本地 CAS/关闭 |
| G-GS-5 | 按 feature family 灰度 | AT-12/S-4 数值 + 真栈 | 回 in-MS |

---

## 4. GS-D2：协议、materializedParams 与 idempotency 归属

### 4.1 唯一 shared 形状

**不复制、不重定义**；以 `luban-cad/packages/shared/src/modeling/gs-protocol.ts` 为准：

```ts
// 仅列字段名/形状，不复制实现；以源文件为准
SourceToken/SnapshotToken = { changesetId, journalSeq, sessionId, branchId }
GsConfigContext          = { configId, revision, variables? }
CommandEnvelope (GS)     = { opId, baseRevision, actor, config, groupId }
EvalEnvelope             = { kernelId, kernelVersion, solverId, solverVersion,
                             kernelTolerance, kernelSeed,
                             solverLengthTolerance, solverAngleTolerance, solverSeed,
                             modelingToleranceDigest, paramsVersion, definitionVersion }
EvalRequest              = { gsProtocolVersion, resolverVersion,
                             sourceToken, command, config, queryResolutionDigest,
                             evalEnvelope, opPlan, resolvedAnchorBindings,
                             resolutionDiagnostics?, resolvedRefs?,
                             inputArtifactLocators?, topologyIdMaps?, unchangedOutputs? }
ArtifactManifest         = { gsProtocolVersion, resolverVersion,
                             sourceToken, command, config, queryResolutionDigest,
                             outputArtifacts, dirtyPorts,
                             topologyIdMaps?, entityProvenance?, opResults?, diagnostics? }
// resolvedAnchorBindings/resolvedRefs 的类型由 gsProtocolVersion 决定：
// 1 => v1 ResolvedAnchorBinding/PersistentRef；2 => V2；不得混用
GsOpPlan                 = GsOp[]
GsOp                     = GsCreateMergeOp | GsQueryOp
GsCreateMergeOp          = { id, type:"create-merge", outputRevision, creates, mergeMappings? }
GsQueryOp (v2)           = { id, type:"query", outputRevision, queries: GsQueryNodeV2[] }
                           // v1 family 使用 GsQueryNodeV1；不得混用
// gsProtocolVersion=2 唯一接受的 query 形状：严格、闭集、无 open bag
GsQueryNodeV2            = { nodeVersion: 2, kind: GsQueryKind, spec: QuerySpecV2 }
// 以下 v1 形状仅在 gsProtocolVersion=1 family 中存在；v2 不得接受
GsQueryNodeV1 (legacy)   = { nodeId, queryHash, kind, ... } // 不是 v2 契约
```

**严格解析**（`parseEvalRequest`/`parseArtifactManifest`/`verifyEvalRequest`）必须继续作为唯一
入口：

- **family/version 先决**：`gsProtocolVersion` 必须显式为 `1` 或 `2`；**GS 产品接线与
  Q-7/N-4 v2 结果的唯一选择是 v2 family**（`ResolvedAnchorBindingV2`/`PersistentRefV2` +
  `QuerySpecV2` op queries + `computeQueryResolutionDigestV2`）；v1 family 仅用于 legacy
  conformance/只读（v1 `ResolvedAnchorBinding`/`PersistentRef` +
  `computeGsQueryResolutionDigest`），**不得发布 v1-only GS 或消费 v2 结果**。
  混用/缺失/未知版本 -> fail-closed，不得静默重解释。
- **`resolverVersion`**：必须由 MS 写入 `EvalRequest` 并在 `ArtifactManifest` 回显；写回
  重查必须一致；缺失/不一致 -> fail-closed。
- **query 完整性（GSP-P0Q）**：每个 op-local 节点必须是严格 `QuerySpecV2`（或严格版本化
  GS query 类型）：拒绝未知键、重复 nodeId、未知 kind；`queryHash` 必须由 canonical spec
  重算并与声明值相等；`queryResolutionDigest` 必须覆盖实际 payload（QuerySpec 子树 +
  bindings），不得信任自报 hash。
- `command.baseRevision` 必须与 `sourceToken` 全等；`config` 必须与 `command.config` 全等。
- 每个 document-anchor query 必须有恰好一条 `resolvedAnchorBindings`（nodeId + queryHash 对号）；
  缺失/重复/hash 不符 fail-closed。
- `queryResolutionDigest`：v2 family 由 shared `computeQueryResolutionDigestV2` 计算，
  v1 family 由 `computeGsQueryResolutionDigest` 计算；`verifyEvalRequest` 必须按 family
  重算校验；**不得一个请求混合两种算法**。
- `ArtifactManifest` 回显同一 token/command/config/digest 以及 `gsProtocolVersion`/
  `resolverVersion`；output/dirty port id 唯一；dirty port contentHash 必须与 content 匹配。
- 所有 locator/digest 使用 `sha256:<64 lowercase hex>`；content hash 只做完整性/去重/缓存，
  `OutputRef.outputRevision` 仍是逻辑身份。

> **现状边界**：当前 shared `validateAnchorBindings` 只校验 `literal` 且
> `domain="documentAnchor"`/`anchor="MS"` 的 v1 子集；V2 的完整 document-anchor 节点
> exact-once 校验、严格 `GsQueryNodeV2` 与 digest-over-payload 属于 GSP-P0Q/GSP-P1，
> 必须在 GS 消费 Q-7/N-4 v2 结果前补齐。不得把当前 v1 子集当作“所有锚点已严格校验”。

### 4.2 `materializedParams` 归属

**决定**：`materializedParams` **不是** `EvalRequest` 的顶层字段，也不得作为 untyped bag。

- MS 在 dispatch 前把 feature params/表达式/变量 materialize 成 **`GsOpPlan` 内的 op 记录**
  （每个 op 的字段由该 op 的 shared 类型声明）。GS 不评估表达式/变量/单位，不再 materialize。
- 当前 `GsOp` 只有 `create-merge`/`query` 两类，**没有 21 特征完整 payload**；这是
  **GSP-P0 缺口**。在完整 GeometryOp SPI（D-03）定义前，GS 只能做 conformance slice，
  不得声称已支持 21 特征。（**2026-12-08 更新**：shared SPI 已补齐（§16.4），但 GS/MS
  runtime 仍未消费；原约束在 runtime 层继续有效。）
- 若未来某 op 需要新的 materialized 字段：additive 扩展该 op 类型 + shared 契约评审 +
  双方发布；**不得**加回 `EvalRequest` 顶层 `materializedParams` 作为万能 JSON。
- **ADR-MAP-02 附录（正式记录，2026-12-07）**：按 Owner 裁决 D-2026-12-07-06 RT-11，
  ADR-MAP-02 §2.2 的顶层 `materializedParams` 由本附录明确为 **op 记录所有**：
  - `EvalRequest` **不得**携带顶层 `materializedParams`，也不得携带任何 untyped
    geometry/materialization bag；每个 op 的 materialized 字段由该 op 的 shared 类型声明。
  - `config` 继续放在 shared GS `CommandEnvelope` 作为回显；`idempotencyKey/payloadHash`
    仍归 MS journal/receipt（§4.3）。
  - ADR-MAP-02 已批准的语义（token/command/config/digest 回显、MS 唯一写回、GS 纯函数、
    无 MS 回调）不变；本附录只消除 wire 形状的歧义。
  - 该附录是 ADR-MAP-02 的正式文本附录，**不再以“若 ARB 认为”形式悬置**；实现不得在
    附录记录前按新形状接线。附录不构成 ADR-MAP-02 的 ARB 批准或实现授权。

### 4.3 `idempotencyKey` / `payloadHash` 归属

**决定**：属于 **MS journal/receipt**，不属于 GS wire envelope。

- `commandContract.CommandEnvelope`（durable journal）含 `idempotencyKey`/`payload`/
  `payloadHash`/`sessionId?`/`groupId?`；`CommandReceipt` 记录 journalSeq/status/resultRevision/
  physicalTxnRefs 等。
- `gsContract.CommandEnvelope` 是**求值回显**，只含 `{opId, baseRevision, actor, config,
  groupId}`；它不携带幂等键/载荷 hash/sessionId/receipt。
- MS 在受理阶段完成幂等查询、payload hash 校验、base token/租约/fencing 校验，然后才
  dispatch 给 GS；GS 无状态、不去重、不写 journal。
- 同一 command 重试若已 committed，MS 返回原 receipt，不重复求值；若在途，MS 可等待/复用；
  GS 不参与该决策。
- 这是对 ADR-MAP-09 §2.2 的**职责澄清**：durable `CommandEnvelope` 是 journal 记录；
  GS wire `CommandEnvelope` 是求值回显。两者同名但不同形状；不得互换、不得合并成第三形状。
  若未来需要 GS 侧 idempotency，必须显式修订 `gs-protocol.ts` + ADR-MAP-09 + 新 ADR；
  本 ADR 不授权。

### 4.4 GSP-P0Q/P0/P1：shared 协议缺口（阻塞实现评审）

| ID | 缺口 | 处理 |
|---|---|---|
| GSP-P0Q | `GsQueryNode` 是 open untyped bag；`parseOpPlan`/`validateQueryNode` 不拒绝未知键、不重算/校验 `queryHash`；digest 不覆盖实际 payload | 增加严格 `GsQueryNodeV2`（`spec: QuerySpecV2`、闭集 kind、无 open keys）；拒绝未知键/重复 nodeId/未知 kind；重算 `queryHash` 并相等；digest 覆盖实际 payload；negative tests（RT-08） |
| GSP-P0 | `GsOpPlan` 只有 create-merge/query，没有完整 GeometryOp SPI/21 特征 payload | **2026-12-08 shared 契约已实现**：`GsOpPlanV2` additive `feature` op（`GsFeatureOpV2`）、21/21 per-feature typed field table + `paramsVersion`/`paramsSchemaId` pins、op-owned `ParamsEnvelope`、显式 supported/unsupported（57 个无映射 registry interface 稳定拒绝）、unknown feature/op/field 稳定码；`gs-feature-spi.ts` + 72 cases。**runtime 仍未实现**；GS 在 in-MS conformance 前仍不得宣称产品 feature family 已支持。 |
| GSP-P1 | `EvalRequest` 使用 v1 `ResolvedAnchorBinding`/`PersistentRef`；Q-7/N-4 用 V2；无 family/版本判别；`resolverVersion` 缺失 | 增加 `gsProtocolVersion` + `resolverVersion`；v1 family 用 v1 类型/`computeGsQueryResolutionDigest`，v2 family 用 V2 类型/`computeQueryResolutionDigestV2`；**恰好一个 family 在场**；缺失/混用/未知版本 fail-closed；不得静默重解释 v1；不得第三形状 |
| GSP-P2 | `materializedParams` 归属 | 已决定：op 记录内（§4.2）；ADR-MAP-02 附录已记录（RT-11） |
| GSP-P3 | `idempotencyKey/payloadHash` 归属 | 已决定：MS journal/receipt（§4.3） |
| GSP-P4 | 队列/背压/优先级类型 | 运行时策略，不在 shared；如需跨进程稳定错误形状，additive 定义；不得把 HTTP 限流桶复用 |

> **2026-12-08 shared-only 状态**：GSP-P0Q（严格 `GsQueryNodeV2`、recomputed queryHash、
> digest-over-payload）、GSP-P1（family/`resolverVersion` 判别、V2 binding/digest）、
> GSP-P2（op-owned `materializedParams`）与 **GSP-P0（21 特征 `feature` op、per-feature
> typed field table/pins、显式 supported/unsupported）** 的**共享契约部分**已落地并有
> negative tests（§16）。**契约落地不等于 runtime**：GS/MS 仍未实现、未接线、未真栈。
> 在 GS 进程池实现并通过 in-MS conformance 前，不得宣称 v2 Query/严格 query/21 特征
> feature family 已在运行时支持。

### 4.5 CAS 与 artifact store

1. **CAS locator**：`sha256:<64 lowercase hex>`；内容寻址；hash 只做完整性/去重/缓存键；
   `OutputRef.outputRevision` 仍是逻辑身份；BIS 不存全量 content-addressed body。
2. **两层实现**：先本地 CAS（开发/Azurite/本地文件），后 Hub 对象存储；locator 接口不变；
   transport 不变。
3. **dirty ports**：只物化脏端口；未变端口不重新物化；`materializeDirtyPorts` 按 content
   hash 去重并测 bytes；超预算零物化并报告 measured bytes。
4. **artifact record 与 tenant-qualified lookup（RT-21）**：CAS hash 不是访问路径。每次
   读写/GC 必须先经 `ArtifactRecord` 查找并验证 tenant/workspace/ACL：
   `{tenantId, workspaceId, contentHash, locator, createdBy, outputRevisionRefs[],
   retentionClass, encryptionKeyRef}`。不得用全局 hash 索引跨租户解析内容；默认跨租户
   去重 = deny。
5. **不可变/重建/备份/轮换/GC**：
   - content-addressed artifact 不可覆盖；重建产生新 record/locator 或显式
     re-materialization receipt，不原地改写。
   - artifact store 纳入 backup/restore 演练；可达 pin 的 artifact 必须可恢复。
   - 密钥按 tenant envelope encryption；支持轮换/吊销，旧 artifact 可重包但不得丢失。
   - GC roots = 可达 `OutputRevision`/Named Version/checkpoint/receipt；mark-sweep 必须
     grace + 并发 sweep 时重查 roots；不得删除可达 artifact；误删可恢复/审计。
6. **approval condition（Security 评审前不得接线）**：
   - **tenant/workspace 隔离**：每个 artifact 必须带 tenant/workspace 分区键；默认**跨租户
     去重 = deny**；不得用全局 hash 索引跨租户复用内容。
   - **ACL/PEP**：artifact 读/写/删除必须经 MS 或受控服务入口做 PEP；用户不能直接访问 CAS；
     服务凭据按 tenant/workspace 限定；禁止服务账号直通用户路径。
   - **加密**：传输 TLS；静态加密（对象存储托管密钥或 KMS）；密钥轮换/吊销；不得把密钥
     写入日志/manifest。
   - **保留/GC**：按可达 `OutputRevision`/Named Version/checkpoint 引用 pin；orphan GC 只在
     owner 审批 + 证据 + 宽限期后执行；不得删除可达 artifact；误删必须可恢复/审计。
   - **审计**：每次 artifact 写/删/GC 记录 actor/opId/tenant/workspace/locator/结果；不含
     token/密钥/PII；保留期按合规。
   - **数据驻留/合规/事件响应**：未证明前不得宣称满足客户数据边界；Security 评审必须覆盖。
7. **不宣称**：本 ADR 不实现 CAS、不定义最终存储后端、不批准任何客户几何数据进入 artifact
   store；Security 未签前只允许合成/测试数据。

---

## 5. GS-D3：队列、取消、背压、超时

### 5.1 决定

1. **有界 admission 队列**：per pool / per user / per document/workspace 配额；超过容量立即
   `gs/backpressure` 或排队；不得无界 promise/内存增长。
2. **queued deadline**：排队超过 deadline -> `gs/queue-timeout`；不得无限等待。
3. **优先级**：交互 preview > 前台 commit > 后台 rebuild；同优先级 FIFO；可按 `EvalKey`
   去重/coalesce；stale 请求在 dequeue 前丢弃。
4. **取消**：
   - 只保证**队列内取消/丢弃**；已进入 native 的调用**不保证 in-flight cooperative cancel**；
     不得虚假承诺。
   - 硬超时 = **kill 隔离 worker** + `gs/timeout` 或 `gs/worker-fault`；只杀单个 worker，
     MS/其他会话不死。
   - 排队取消返回 `gs/cancelled`（或等价稳定码）；已执行中的取消按超时/故障处理。
5. **watchdog/heartbeat**：native control thread heartbeat；worker 卡死/无心跳 -> kill；
   重启退避/断路；结构化 crash/timeout receipt；不得静默重试造成重复写。
6. **预算**：`bytes-per-changeset`、artifact 大小/数量、队列时长、并发数均需 Owner S-4/AT-12
   数值；未批准前 AT-12 Not Runnable/No Pass；内部保守值 + feature flag off。
7. **可观测**：队列深度、等待/执行 p50/p95、崩溃/超时/背压计数；不含 token/密钥/PII。

### 5.2 失败/崩溃/取消/背压矩阵

| 场景 | 行为 | 证据/不变量 |
|---|---|---|
| kernel/native crash（SEH/abort） | kill 该 worker；op fault；host/其他会话存活；零写；last-healthy 仅显示、不可消费 | `GsWorkerFaultReceipt` 形状；`workerAlive:false, hostAlive:true, writes:0`；不宣称覆盖所有 SEH 类别 |
| 硬超时 | kill worker；`gs/timeout`；无 partial output；重启退避 | 结构化 receipt；不把 timeout 当成功 |
| 队列满 | `gs/backpressure`；不排队/可重试 | 有界内存；稳定码 |
| 排队超时 | `gs/queue-timeout`；丢弃 | 不无限等待；可重试 |
| 队列内取消 | `gs/cancelled`；未执行 | 零写 |
| in-flight 取消请求 | 不保证 cooperative cancel；只能 kill worker | 文档/错误码如实；不虚假承诺 |
| MS 在 GS 求值期间推进 | 写回时 stale -> 拒绝整个 manifest、零写 | token/command/config/digest/lease 重查 |
| MS 重启 | journal head 恢复；GS 无状态；不产生 orphan write | 持久 journal G-J0 |
| artifact store 故障 | 拒绝物化/写回；不写部分 | 不伪装成功；可重试 |
| 慢 GS 结果 | 不得覆盖新会话状态 | 写回重查；stale 丢弃 |

---

## 6. GS-D4：op-local QueryEngine（无回调）

### 6.1 决定

1. **求值位置**：GS 在 `GeometryContext`/per-output-revision id-map 上求值 op-local QuerySpec；
   **不回调 MS**、不持 briefcase、不查文档 head。
2. **输入**：`resolvedAnchorBindings`（MS 注入）+ opPlan + id-map；按 nodeId/queryHash 对号；
   每个 document-anchor 节点恰好一条；缺失/重复/hash 不符 -> `gs/anchor-binding` fail-closed。
3. **op-local 节点**：`createdBy/modifiedBy/splitBy`、同一计划内 `pattern`/`trackThroughMerge`/
   `adjacent`/`tangent`/`propagate` 等；`GeometryOpId` 在同一 versioned OpPlan 内唯一、显式、
   可重放；引用不存在/未来/自身/failed op -> 失败。
4. **输出**：`entityProvenance`（created/modified/consumed/creatorOpId/splitSide/instanceName）
   + id-map candidates；**不返回 stable ID**；MS 分配/绑定持久 ID。
5. **失败**：无能力 -> `unsupported`；缺 binding -> fail-closed；禁止 head/first/area/index/
   nearest/bbox fallback；`msCallback` 是显式禁止的 query kind。
6. **AG1/AG2 边界**：不实现 op-local runtime；Q-7 遇到 op-local/mixed 直接 `unsupported`；
   AG3 才实现。`query-engine.ts` 是 shared 合成参考执行器，不是产品 runtime。
7. **验收必须含**“同一计划 op2 查询 op1 created/split”的双 op 用例，证明无回调且指向正确。

### 6.2 savepoint / partial

- GS 在 per-op savepoint 内执行；faulted op 回滚、零写、无 current output；last-healthy 只显示。
- `partialDisposition`：默认 `none`/`diagnostic-only`；只有显式 `savepoint-committed` +
  `partialOutputValid` 才可成为 partial current，且**阻断下游**；`evaluateGsOutputValidity`
  是唯一分类。
- 不得把 diagnostic-only partial 当 valid；不得把 faulted last-healthy 当 current。

---

## 7. GS-D5：MS 唯一写回与 stale 零写

### 7.1 决定

**MS 是唯一可写方**；GS 只返回 artifact/provenance/id-map candidates/receipts。写回事务内
必须逐项重查：

1. 当前 `sourceToken` 四字段（changesetId/journalSeq/sessionId/branchId）与请求/回执全等；
2. `command`（opId/baseRevision/actor/config/groupId）全等；`baseRevision === sourceToken`；
3. `config` 与 `command.config` 全等；
4. `queryResolutionDigest` 按实际 payload（`QuerySpecV2` 子树 + anchor/output bindings）
   重算一致；自报 `queryHash` 必须与 canonical spec 重算值相等；不得信任 GS 回显；
5. 写租约 actor/session/branch/fencing generation 一致；
6. `scope.versionId`/`configContextId`/`historyPosition` 与当前一致；
7. declared outputs/ports 完整、唯一；id-map 按 output revision 完整、无重复/未知 body/output；
8. artifact locator/digest 与 manifest 一致；artifact 可达/未过期；
9. `gsProtocolVersion`/`resolverVersion`/evalEnvelope（kernel/solver/version/tolerance/seed/
   params/definition）一致；family/版本不符 fail-closed；
10. 文档 contract/writer gate 允许写；未知高版本 fail-closed。

任一不符 -> **拒绝整个 manifest、零写**；稳定码：

- `gs/stale-base`、`gs/stale-command`、`gs/stale-config`、`gs/stale-query-digest`、
  `gs/lease-mismatch`、`gs/writer-too-old`、`gs/undeclared-output`、`gs/invalid-id-map`、
  `gs/artifact-mismatch`、`gs/invalid-manifest`、`gs/invalid-session`。
- 不重试缓存、不用 last-healthy 兜底、不写部分端口、不推进 journal/undo。

### 7.2 写回内容

1. 只写**脏端口**；未变端口不重新物化；content hash 去重；bytes 超预算零物化。
2. `EvalReceipt` append-only：`queryResolutionDigest` + command/config/evalEnvelope/
   manifestDigest/status/sourceToken/resultRevision；**不存 refs 数组**。
3. `OutputRevision`/`ArtifactRecord`/`TopologyIdMapRecord` 写回；GS id-map 只是候选，MS 分配/
   绑定持久 ID；缺失/重复/未知 -> 零写。
4. `partial` 默认非持久；只有显式 savepoint commit + 标记 partial 才保留，且阻断下游。
5. **逻辑组 vs 物理事务**：一个逻辑 operation group 可含多个物理事务（含 EDE indirect
   writes），但必须作为一个用户可见 undo 单元；不得把“一组=一个 EditTxn”写成已实现事实。
   GSP-W1：若实现需要多物理事务，必须证明 journal/receipt 协调后仍是一组 undo；否则必须
   使用单事务；在证据前不得宣称“一组 undo 已保证”。
6. 预览零写；慢结果不得覆盖新会话；写失败零部分修改。
7. MS 写回前必须重新解析/编译 QuerySpec 并使用当前 bindings；不得信任 GS 回显的 query 语义
   或客户端 preview。

### 7.3 与 `applyWriteback` 的关系

shared `applyWriteback` 已实现纯数据重查（token/command/config/digest/lease/undeclared
outputs），返回 `WritebackAccepted | WritebackRejected`，拒绝时 `writes:0`、`nextSession:null`。
GS runtime 必须复用同一语义；可在此基础上增加 id-map/artifact/evalEnvelope 检查，但不得
放宽 shared 已实现的检查。`applyWriteback` 不是产品实现，不替代 BIS 事务/租约/ACL。

---

## 8. Security 评审门

**GS-D2 artifact store 与进程池接线前，Security 必须签字以下项；未签前不得接触客户几何数据：**

1. tenant/workspace 隔离与跨租户去重 deny；
2. artifact ACL/PEP、服务凭据范围、禁止服务账号直通用户；
3. 传输/静态加密、密钥管理/轮换；
4. 保留/GC/pin/宽限期/误删恢复；
5. 审计日志（actor/opId/tenant/workspace/locator/结果；不含 token/密钥/PII）；
6. 进程沙箱/Job Object/进程组、IPC 鉴权、worker 不继承凭据/briefcase；
7. 数据驻留/合规/事件响应（如适用）；
8. 崩溃/超时/背压下的拒绝服务与资源耗尽防护；
9. 供应链/artifact 完整性（locator/hash/签名，如适用）。

Security 签字不等于 ARB/Owner 批准；仍须配对发布/真栈证据。

---

## 9. 影响文件/契约（公开侧）

| 文件/契约 | 影响 |
|---|---|
| `luban-cad/packages/shared/src/modeling/gs-protocol.ts` | EvalRequest/ArtifactManifest/CommandEnvelope/GsOpPlan；GSP-P0/P1 的 additive 修订；严格解析/verify/writeback 复用 |
| `luban-cad/packages/shared/src/modeling/gs-protocol.test.ts` | 协议/写回/物化/一致读负例；新增 v2 binding 用例 |
| `luban-cad/packages/shared/src/modeling/query-engine.ts` | 合成 GeometryContext/参考执行器；不是产品 runtime |
| `luban-cad/packages/shared/src/modeling/query-v2.ts` | anchor bindings/digest；V2 类型 |
| `luban-cad/packages/shared/src/modeling/query.ts` | v1 `ResolvedAnchorBinding`/`PersistentRef`；GSP-P1 边界 |
| `luban-cad/packages/shared/src/modeling/command.ts` | durable journal/idempotency/receipt；GSP-P3 归属 |
| `luban-cad/packages/shared/src/modeling/history-contract.ts` | OutputRef/outputRevision；id-map 身份 |
| `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md` | 已批准契约；附录记录 `materializedParams` op-record-owned；语义不变（RT-11） |
| `docs/architecture/ADR-G2-06-native-constraint-solver.md` | solver worker/队列/取消边界；Slvs 独立 |
| `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md` | ordered history/writeback/undo 依赖 |
| `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md` | receipts/output/id-map 持久映射（类别级） |
| GS 进程/私有 MS | 只类别级；公开仓不写路径/native 证据 |

---

## 10. 所需 AIRR/ADR 与依赖

1. **AIRR-GS / 本实现级 ADR**：进程池、typed IPC、队列/配额、取消语义、artifact CAS、crash
   receipt、灰度/回滚；ADR-MAP-02 是契约方向，不等于实现授权。**ADR-MAP-02 附录**
   （`materializedParams` op-record-owned，RT-11）必须与本 ADR 同批记录。
2. **D-03 GeometryOp SPI**（GSP-P0）：完整 op payload、版本化、可重放；shared 契约修订。
3. **GSP-P1 v1/v2 binding 对齐**：Q-7/N-4 v2 结果进入 GS 前必须关闭。
4. **ADR-MAP-08**：ordered history/evaluator、writeback 与 undo/事务组。
5. **ADR-TOPOLOGY-ID-CARDINALITY**：id-map/拓扑基数；下游 strict/allowMultiple 分类。
6. **Owner 数值批准（S-4/AT-12）**：队列/并发/deadline/p50/p95/bytes 预算；未批准前
   AT-12 Not Runnable/No Pass。
7. **Security 评审**：§8。
8. **私有仓/进程/Job Object/IPC/artifact store 评审**：只类别级。

依赖顺序：G-J0（单一 CommandJournal/token 获取/historyPosition）→ G-GS-0（协议缺口，含
GSP-P0Q/P0/P1）→ G-GS-1（in-MS）→ G-GS-2（进程池）→ G-GS-3（op-local）→ G-GS-4
（artifact store 安全）→ G-GS-5（灰度）。Q-7/N-4 的 v2 支持必须在 G-GS-3 前完成
GSP-P0Q/GSP-P1；G-J0 的 journal 权威与 ADR-MAP-09 相同（无第二 journal）。

---

## 11. 测试与证据计划（全部 Not run）

| ID | 场景 | 期望 |
|---|---|---|
| GS-T01 | 同一计划 op2 查询 op1 created/split | 无回调；正确指向；digest |
| GS-T02 | MS 在 GS 求值期间推进（新 op/undo/push/config/租约） | stale 响应拒绝；零写 |
| GS-T03 | kernel/solver crash | 只杀 worker；op fault；last-healthy 不可消费；MS 不死 |
| GS-T04 | 队列满/排队超时/背压 | 稳定码；不无限等待；可重试 |
| GS-T05 | 硬超时 kill worker | 结构化 receipt；无部分输出；重启退避 |
| GS-T06 | bytes/changeset 预算超限 | 零物化；报告 measured bytes；不伪装成功 |
| GS-T07 | id-map 缺失/重复/未知 body/output | 零写；不分配错 ID |
| GS-T08 | declared output/port 未声明/重复/缺失 | 拒绝 manifest；零写 |
| GS-T09 | 一个逻辑组多物理事务 + EDE indirect | 一组 undo/事务语义正确；非一组一 txn |
| GS-T10 | 真栈 GS + MS + Hub/Postgres/Azurite | 通过才可记 e2e；jsdom/harness 不算 |
| GS-T11 | 预览零写 + 源 revision 一致 + 延迟预算 | 预览适配器测试；不得宣称通道完全不变 |
| GS-T12 | v1/v2 binding family 混用 | fail-closed；不静默重解释 |
| GS-T13 | materializedParams/idempotency 归属 | GS 不 materialize/不去重；MS journal 幂等 |
| GS-T14 | artifact tenant/ACL/加密/保留/GC | Security 场景；跨租户 deny；误删防护 |
| GS-T15 | in-MS 与进程池同语义 | 同一 conformance corpus 双跑一致；可回退 |
| GS-T16 | op-local query 未知键/重复 nodeId/hash 不符/嵌套 untyped bag | fail-closed；digest 覆盖实际 payload；不消费 |
| GS-T17 | `gsProtocolVersion`/`resolverVersion` 缺失/混用/未知版本 | fail-closed；v1/v2 不混用；manifest echo 不一致拒绝 |

**证据阶梯**：shared 契约 → in-MS conformance → 同机进程池真栈 → 崩溃/超时/背压演练 →
artifact store Security 演练 → AT-12/S-4 数值。未执行 case 不写 PASS。

---

## 12. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| 取消语义被夸大 | 用户以为可终止 native 调用 | 只承诺队列取消；硬超时 kill；错误码如实 |
| 队列/配额缺失 | 饥饿/DoS/尾延迟 | 有界队列 + 优先级 + Owner 数值门 |
| id-map 不保真 | 静默改指 | 每 output revision id-map；缺失/重复零写；W4/AT-01 回归 |
| artifact 传输/GC | 延迟/成本/误删 | CAS、dirty ports、pin/可达性、owner 审批清理 |
| 多物理事务与 undo | 语义不一致 | 逻辑组/物理事务分离；ADR-MAP-08；GSP-W1 |
| in-MS 与进程池双语义 | 第二执行权威 | 同接口/同语义；灰度按 family；可回退 |
| v1/v2 binding 混用 | 错误查询/写回 | GSP-P1；恰好一个 family；负例 |
| GeometryOp SPI 缺失 | 只做 conformance、无法接产品 | GSP-P0 shared 已补齐（2026-12-08）；runtime/in-MS conformance 前仍不接 feature family |
| artifact store 租户/ACL 缺失 | 客户数据越界 | Security 门；默认 deny；未签不接线 |
| 远程 GS 被默认 | RTT/tenancy | 仅 scale-out 备选；默认同机 |

---

## 13. 不宣称

- 不宣称 GS 进程池/artifact store/op-local QueryEngine/写回已实现；
- 不宣称 in-process hard timeout/in-flight cancel 已实现；硬超时只由 kill worker 保证；
- 不宣称 crash 隔离覆盖所有 SEH 类别（非 FP 类仍须 halt）；
- 不宣称 AT-12 通过或性能预算已批准；
- 不宣称 21 特征 GeometryOp SPI 已在 GS/MS 运行时实现（**shared 契约已于 2026-12-08
  实现**；runtime/接线/真栈/发布未做；GSP-P0 runtime 仍开放）；
- 不宣称 GS/MS runtime 已消费严格 `GsQueryNodeV2`/digest-over-payload（**shared 契约已实现**
  2026-12-08，见 §16；runtime 未实现）；
- 不宣称 `gsProtocolVersion`/`resolverVersion` 已进入 backend/web/GS runtime（**shared 协议
  已实现**；无接线、无真栈）；
- 不宣称 ADR-MAP-02 附录已获 ARB 批准（它是 Owner 裁决 RT-11 的文本记录，不是实现授权）；
- 不宣称 v1/v2 binding 已在 runtime 对齐（shared 契约 family 判别已实现；GS/MS 消费未实现）；
- 不宣称 artifact store 已通过 Security/租户/加密/保留/GC 评审；
- 不宣称 GS 会关闭任何 Gate/Stage/release；
- 不宣称 ADR-MAP-02 的 Owner 批准等于实现授权。

---

## 14. 红队 finding 处置（Owner 2026-12-07 裁决后更新）

> Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06。下表只记录设计处置；
> 不是 ARB/Security 批准，不是实现完成。

| Finding | 处置 |
|---|---|
| RT-08 (Critical) | **Resolved by design**：§4.1 严格 `GsQueryNodeV2`（QuerySpecV2、闭集、拒绝未知键、重算 queryHash、digest 覆盖实际 payload）；GSP-P0Q + GS-T16。 |
| RT-10 (High) | **Resolved by design**：§1/§4.1 增加 `gsProtocolVersion` + `resolverVersion`；恰好一个 v1/v2 family、一个 digest 算法；GSP-P1 + GS-T17。 |
| RT-11 (High) | **Resolved by design**：§4.2 正式 ADR-MAP-02 附录，`materializedParams` op-record-owned；移除“若 ARB 认为”条件。 |
| RT-21 (High) | **Design fixed / Security deferred**：§4.5 tenant-qualified `ArtifactRecord`、不可变、backup/restore、key rotation、GC roots/grace/sweep race；Security 签字仍是接线条件。 |
| RT-25 (Medium) | **Numbers deferred**：队列/配额/deadline/bytes 数值仍待 S-4/AT-12 Owner 批准；未批准前 feature flag off。 |
| RT-41 (Low) | **Resolved**：命名与 `materializedParams` 条件按 §4.2 附录对齐；不再保留未决措辞。 |

---

## 15. 签字块（Proposed；未签）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner（方向） | chenjinxian | 2026-12-07 | **Approved direction only（GS 拓扑/协议/写回/artifact 安全门；非 ARB/Security/非冻结）** |
| ARB | TBD | — | **未签（Proposed）** |
| Security | TBD | — | **未签（artifact store 批准条件未关闭）** |
| 私有 backend/进程评审 | TBD | — | 未签 |
| Legal（Slvs/GPL/分发） | — | — | 不适用/许可项仍 blocked |

---

## 16. Shared-only 实现记录（2026-12-08；非 ARB/Security/发布证据）

> 本节只记录 `@luban-cad/shared` 契约切片。**没有** GS/MS runtime、进程池、artifact store、
> backend/web/RPC 接线、真栈或发布。Gate/Stage 不变。

### 16.1 已实现（shared contract）

| 项 | 实现 |
|---|---|
| GSP-P0Q | `GsQueryNodeV2 = { nodeVersion: 2, kind, spec: QuerySpecV2 }`；闭集 kind 且必须等于 `spec.query.kind`；拒绝未知键（含旧 `nodeId`/`queryHash`/`payload`）；`parseQuerySpecV2` 拒绝未知 node kind/未知键/重复 nodeId；plan 级跨 spec nodeId 唯一；op-local 引用只能指向同 plan 更早 op（`trackThroughMerge` 必须指向更早 create-merge）；v2 digest 的 queryHash 全部由实际 spec 重算（`collectQueryHashesV2`），wire 上无自报 hash。 |
| GSP-P1 | `EvalRequest`/`ArtifactManifest` 必须显式 `gsProtocolVersion`（1/2）与 `resolverVersion`；缺失/null/未知/类型错误 fail-closed；**product 入口默认只接受 v2**，v1 需显式 `{allowLegacyV1:true}` 且仅用于 legacy conformance；v2 使用 `ResolvedAnchorBindingV2`/`ResolvedOutputAnchorBindingV2` + `computeGsQueryResolutionDigestV2`；v1 使用 v1 binding + `computeGsQueryResolutionDigest`；两族不混用、无 `resolvedRefs` 跨族重用；写回重查 family + resolverVersion（session echo 不一致 → stale 零写）。 |
| GSP-P2 | `materializedParams` 只作为 op 记录字段（`GsCreateMergeOp`/`GsQueryOpV2` 的 `ParamsEnvelope`，含版本/canonical params/digest/unknown-key policy）；`EvalRequest` 顶层禁止该字段；query node 不得携带；digest 篡改/未知 envelope 键 fail-closed。ADR-MAP-02 附录 A 同批记录。 |
| GSP-P0 | `GsOpPlanV2` additive `feature` op（`GsFeatureOpV2`）：`featureType` 闭集 21、`opVersion:1`、`paramsVersion`/`paramsSchemaId` pins、**必填 op-owned `materializedParams`**、`outputs` 必须精确等于 SPI 映射、可选 `inputs[{inputId,queryOpId}]` 只能引用同 plan 更早 `query` op。`gs-feature-spi.ts` 定义 21/21 per-feature named+typed field table（来自 generated `feature-manifest.json` `paramsSchema.properties`）、显式 supported set、**57 个无映射 registry interface 显式 unsupported**、unknown feature/op/field/pin 稳定码（`ERR_GS_FEATURE_TYPE`/`ERR_GS_FEATURE_UNSUPPORTED`/`ERR_GS_FEATURE_FIELD`/`ERR_GS_FEATURE_MAPPING`）。无 top-level materializedParams；无 untyped `json`/`any`/`object` field kind。72 个 SPI cases（§16.2）。 |
| Digest 覆盖 | v2 `queryResolutionDigest` 覆盖实际 `QuerySpecV2` 子树（每个节点 recomputed subtree hash）+ V2 anchor/output bindings（refs/diagnostics 规范化）；spec 或 binding 篡改在 `verifyEvalRequest` 处 `digest-mismatch`；即使请求方重算 digest，写回仍以 MS 受理时的 session digest 比较，payload 变化 → stale 零写。 |
| Anchor 完整性 | v2 每个 `anchor:"MS"` 节点恰好一条 binding；每个 `anchor:"output"` 节点恰好一条 output companion；literal anchor binding refs 必须与 literal `refs` canonical 相等；缺失/重复/未知节点/hash 不符 fail-closed。 |

> **兼容性说明（重要）**：这是版本化契约变更，不是纯 TypeScript 加法。v1 类型保留，但
> `EvalRequest`/`ArtifactManifest`/`SessionWriteState` 新增必填的 `gsProtocolVersion`/
> `resolverVersion`；`parseOpPlan` 默认/仅解析 v2（legacy 走 `parseOpPlanV1Legacy`）；
> `parseEvalRequest`/`parseArtifactManifest`/`applyWriteback` 默认拒绝 v1，legacy 必须显式
> `{allowLegacyV1:true}`。这是“缺失/未知版本 fail-closed”的必然后果。当前仓内除契约测试外
> 无调用方；未发布、无 runtime、无迁移承诺。modeling freeze 的 `additive` 标记表示该 manifest
> 仅覆盖 shared modeling 契约（不授权 RPC/backend/release），不表示本次是纯加法。
>
> **GSP-P0 加法**：`GS_OP_TYPES` 仍是 v1 legacy `create-merge|query`；新增
> `GS_OP_TYPES_V2 = create-merge|query|feature`，只有 v2 `parseOpPlan` 接受 `feature`。
> `feature` 是同一个 `GsOpPlanV2` 的第三种 op，不是第二套协议。SPI 通过
> `modeling/index.ts` 的 `gsFeatureSpi` namespace 导出；`gs-protocol.ts` 不新增
> re-export 边（保持普通模块，避免内部 barrel 循环）。

### 16.2 文件与证据

| 项 | 值 |
|---|---|
| GS 源文件 | `luban-cad/packages/shared/src/modeling/gs-protocol.ts`（SHA-256 `27a69f9ce3baf49f6a5318fb2f6f3c03d67c14f44143f4a83402de6d7b0a7b20`） |
| GSP-P0 SPI 源文件 | `luban-cad/packages/shared/src/modeling/gs-feature-spi.ts`（SHA-256 `f13b3d1237654841964b14cd4f981eee862e532975c12c81291ebe3ff18ee9b4`；21 entries、57 unsupported interfaces、typed field table） |
| GSP-P0 SPI 测试 | `luban-cad/packages/shared/src/modeling/gs-feature-spi.test.ts`（**72 cases**；21/21 materialization、multiple ordered feature ops、unknown feature/op/field/pin、unsupported、digest coverage、no duplicate/untyped fields；SHA-256 `cbeae30b27c32805e22c39e60537eac9717606bf8e326df00d1fbcc2e73bda87`） |
| v2 契约测试 | `luban-cad/packages/shared/src/modeling/gs-protocol-v2.test.ts`（33 cases；含 Q-7 digest 互操作；未改；SHA-256 `76109ec08aa82b202129c71b7af21994d0cdb5ef5e13c370d20a5e165bf4067a`） |
| v1 legacy 测试 | `luban-cad/packages/shared/src/modeling/gs-protocol.test.ts`（47 cases，显式 legacy opt-in；未改） |
| shared 全量 | **52 files / 1822 tests PASS**；`tsc`（src 与 test 配置）PASS；eslint PASS |
| modeling freeze | **35 modules** `sha256:765da562dc9ddaa633722f90b185da0e38384deb3662abbaf739d4802305b30c`（由 `532e1088…` 的 intentional additive 变更：新增 `gs-feature-spi.ts`）；manifest 文件 `daed8070ad67bd95b555bf2eb52bbdf3521d8d71ac842da8429bc2daa25f9557` |
| contract freeze | 未变：Feature RPC 1.89.0 `sha256:641034601791…`、LubanRpcInterface 1.1.0 `sha256:f0992a0c79ed…`；manifest 文件 `b85373df160830571552bc7463f26631a0107dc74cec99266e8ce853d60bfbd6` |
| validator freeze | 未变：`sha256:f11adf218a96…`；manifest 文件 `a5685215be9a4c3e8b1255637447626cb4ba2bf25301fbb739a7c7608cd5f570` |
| feature manifest | 未改：21 entries shadow；`manifestHash sha256:0d8648e1f1cdd3e22136a017fa223d4913b827780efdb03a2aa89101ee402f88`；`--check` in sync |
| contract bundle | 已重生成；`--mode ci` PASS；文件 `78763afe718883e7dec09407f02bc8d314234d19c729105cd9f5c9d278eb4bc0`；`source.commit=6805a22a…`、`dirty=true`、`dirtyEntryCount=10`；**release 预期 FAIL，不是发布证据** |

测试覆盖 GS-T12/GSP-P1 family 混用、GS-T16 严格 query/未知键/重复 node/hash 篡改/digest 覆盖、
GS-T17 `gsProtocolVersion`/`resolverVersion` 缺失/未知/混用、RT-11 materializedParams 归属，
以及 **GSP-P0 21/21 feature materialization、`feature` op 在混合 create-merge/query plan 中的
映射、unknown feature/op/field/pin、显式 unsupported、paramsDigest/queryResolutionDigest 覆盖、
无重复/无 untyped 字段**。运行时（GS-T01..T11、T13..T15）仍未运行。

### 16.3 Backend/GS 下一步（未实现，需另行批准）

1. **MS 写入方**：由 Q-7 `resolveQuerySpec` 结果构造 v2 request（`resolverVersion`、v2 op plan、每 op `ParamsEnvelope`、V2 bindings），用 `computeGsQueryResolutionDigestV2` 生成 digest；把 family/resolverVersion 同 digest/token 一起存入当前 session。**注意**：Q-7 的 `resolutionDigest` 是裸 64-hex，GS `queryResolutionDigest` 是 `sha256:<64hex>`；MS 只包装一次，不得再哈希。
2. **GS 消费方**：只调用 product 入口（默认 v2），拒绝 v1；`verifyEvalRequest` 通过后按 `QuerySpecV2` 求值；manifest 回显 `gsProtocolVersion`/`resolverVersion`/digest；不得信任任何自报 query hash。
3. **MS 写回**：`applyWriteback` 默认 v2；family/resolverVersion/query digest/token/command/config/lease 任一不符 → 拒绝整个 manifest、零写。
4. **GSP-P0 runtime（未实现）**：shared SPI 已落地（§16.1/§16.4）；MS 必须把内部 feature params materialize 成 manifest-shaped typed params（见 §16.4 的字段映射缺口），并把 feature op 接入 `EvalRequestV2.opPlan`；GS 必须按 `GsFeatureSpiEntry` 验证/消费并在 `ArtifactManifest` 回显 op 结果。runtime 接线前仍须 in-MS conformance、真栈与 ARB 确认；不得把 shared 契约当作运行时能力。
5. **保留决策**：v2 暂无 flat `resolvedRefs`（V2 anchor/output bindings 是唯一 resolved-ref 通道）；`resolverVersion` 字符串格式/取值由 Q-7/MS 实现决定；`artifact store` Security 门、队列/预算数值仍开放；GSP-P0 的 `guide`/`variablePoint` item shape、manifest `guides[].continuity` 的扁平键表示为 SPI v1 契约假设（见 §16.4.4）。

### 16.4 GSP-P0 SPI 形状、覆盖与剩余决定（2026-12-08 shared-only）

#### 16.4.1 SPI 形状

```ts
// Additive to the existing v2 plan; not a second protocol.
GsOpPlanV2 = (GsCreateMergeOp | GsQueryOpV2 | GsFeatureOpV2)[]

GsFeatureOpV2 = {
  id: string;                       // unique in plan
  type: "feature";
  featureType: GsSpiFeatureType;    // closed 21-type set
  opVersion: 1;                     // GS_FEATURE_SPI_VERSION
  paramsVersion: number;            // must equal entry.paramsVersion (currently 0)
  paramsSchemaId: string;           // must equal urn:lubancad:feature:<type>:params:vN
  outputRevision: string;           // unique in plan
  materializedParams: ParamsEnvelope; // required, op-owned; no top-level bag
  outputs: GsFeatureOutputSpec[];   // must exactly equal the SPI manifest mapping
  inputs?: { inputId: string; queryOpId: string }[]; // earlier query op only
}
```

- `GsFeatureSpiEntry` carries `opType:"feature"`, `opVersion`, `paramsVersion`,
  `paramsSchemaId`, `fields[]`, `outputs[]`, `inputIds[]`, `planMapping`.
- Field kinds are closed: `boolean|number|integer|string|vec3|line|tolerance|reference|variablePoint|guide`
  and `array` with a declared item kind (no nested arrays). There is no
  `json`/`any`/`object`/open-bag field kind. `reference` is canonical
  `PersistentRefV2`; `tolerance` uses shared `Tolerance`.
- Materialized params use the generated manifest’s flat dotted keys
  (`draft.angleDeg`, `offset.faces`, …). `paramsVersion` is a required integer
  const field at the top of the params record; the envelope’s own
  `paramsVersion` is 2 and its `unknownKeyPolicy` must be `"passthrough"`
  (the SPI field table supplies strictness).
- `feature` ops participate in plan ordering; `createdBy`/`modifiedBy`/`splitBy`
  can reference an earlier feature op. `trackThroughMerge` still requires an
  earlier create-merge. `collectQueryHashesV2`/`queryResolutionDigest` still
  cover only strict query-op specs; feature inputs reference earlier query ops
  by id, so there is no second query payload or self-declared hash.

#### 16.4.2 21-feature coverage

Supported 21/21 (generated manifest order): `booleanAdd`, `booleanBodies`,
`booleanSubtract`, `cPlane`, `chamfer`, `draft`, `extrude`, `faceExtrude`,
`featureMirror`, `featurePattern`, `fillet`, `hole`, `loft`, `mirror`,
`moveFace`, `pattern`, `revolve`, `shell`, `splitPart`, `sweep`, `transform`.

- All are `opType:"feature"`; 20 produce a `main:body:one` output, `cPlane`
  produces `main:plane:one`.
- Body effect mapping: `fillet`/`chamfer`/`shell`/`draft`/`moveFace` =
  `modify`; `cPlane` = `none`; the other 15 = `create-or-modify`
  (create tool geometry and/or merge with the upstream body).
- Input ids come 1:1 from each generated manifest entry (`inputs[].paramKey`);
  feature ops may bind any declared input to an earlier strict query op.
- Unsupported FeatureTypes: **none** (the explicit
  `GS_FEATURE_SPI_UNSUPPORTED_FEATURE_TYPES` is an empty frozen declaration).
  Unsupported registry Part Studio interfaces: **57** explicit entries
  (`PartStudio/thicken`, `rib`, `helix`, sheet-metal family, curve/surface
  family, etc.) with stable `gs-feature/unsupported-feature`; unknown strings
  fail with `gs-feature/unknown-feature` → `ERR_GS_FEATURE_TYPE`.

#### 16.4.3 GS/MS must implement next (runtime; not authorized by this ADR)

1. **MS materializer**: map the internal legacy `FeatureParams` (e.g.
   `ExtrudeParams.profile/distance/sketchId`, `ShellParams.defaultDistance`,
   `ChamferParams.mode/values1`) to the generated manifest-shaped flat fields
   pinned by the SPI; resolve/normalize refs to canonical `PersistentRefV2` and
   tolerances to shared `Tolerance`; build the op-owned `ParamsEnvelope` and put
   it on `GsFeatureOpV2` (never on `EvalRequest`). This legacy→manifest mapping
   is a real implementation gap, not handled by the SPI table.
2. **MS plan builder**: emit `feature` ops with the SPI output mapping and
   named input bindings to earlier `query` ops; keep one plan-level op id/output
   revision space; recompute the query digest from the query ops.
3. **GS consumer**: validate `GsFeatureOpV2` via the shared parser, evaluate the
   feature, return `opResults`/dirty ports with the declared output ports, and
   never materialize/reinterpret params. Runtime remains in-MS first; process
   pool/greyscale require G-GS-1..5.
4. **Writeback**: reuse `applyWriteback` family/resolver/digest rechecks; no
   feature-specific second write path.
5. **Manifest refresh**: when the generated entry `paramVersion`/
   `paramsSchema.properties` changes, update the SPI table and pins in the same
   PR; the freeze/bundle gates must move together.

#### 16.4.4 Remaining decisions / explicit assumptions

- `guides[].continuity` is a manifest item-path key, not a flat params key; SPI
  v1 represents it as `guide` item `{ref, continuity?}`. Confirm with the
  generator/manifest owner before enforcing the manifest on real params.
- `chamfer.directionOverrides` is typed as `reference[]` and
  `fillet.variable.points` as `variablePoint[]` (`{at,radius}`) as SPI v1
  materialization shapes; the generated manifest only says `array<{}>`.
- `paramsVersion` currently pins 0 (shadow manifest). Freezing a feature
  (`paramVersion>=1`, NR-007/NR-004..010, etc.) requires the SPI table/pins to
  be updated and a new SPI version review; no feature is frozen by GSP-P0.
- The 57 unsupported interface ids are the current registry projection; adding
  a new executable FeatureType requires adding it to the closed set, field
  table, output/input mapping and tests in the same review.
- `GsFeatureOutputSpec.portId` (`main`) is **feature-local**; GS/MS artifact and
  dirty-port ids must be qualified per op (the existing convention is
  `<opId>:<portId>`) so multiple feature ops cannot collide in one manifest.
  This is a runtime/manifest rule, not a second op port vocabulary.
- No GS runtime, process, artifact store, backend/web wiring, true-stack run or
  release is authorized/claimed by this section.

### 16.5 MS 材料化 pilot（2026-12-08，私有实现）

- 已实现（默认 off）：`GsFeatureMaterializer` 对 extrude/revolve/hole/fillet/
  chamfer/shell 六类做 legacy→manifest 严格映射（canonical refs/tolerances/units、
  flat SPI fields、op-owned ParamsEnvelope、paramsVersion/schemaId/outputRevision pins）。
- `GsOpPlanBuilder` 生成 v2 `feature` op（exact outputs、`<opId>:main` 限定端口、
  仅引用更早 query op 的 inputs），并用 shared v2 helper 计算/校验 digest。
- `GS_IN_MS_MODE=off|shadow|enforce`（默认 off；非法值 fail-closed）。off 惰性；
  shadow 只构建/校验、零写零求值；enforce 以 `gs/in-ms-evaluator-unavailable`
  阻断（未发明 evaluator）。
- 未支持字段/类型/引用/tolerance 以稳定码 fail-closed；hole `drillSize` 当前由
  `diameterMm` 规范化为十进制字符串；counterbore/countersink、chamfer Ranges/
  per-edge arrays、非均匀 shell 距离尚无 manifest/SPI 字段。
- 证据：55/55 定向、全量 backend 4192 passed；tsc/eslint clean。
- **未实现**：in-MS evaluator/kernel dispatch、ArtifactManifest 组装、writeback
  recheck、进程池/队列/崩溃隔离/artifact store Security；enforce 不得启用。

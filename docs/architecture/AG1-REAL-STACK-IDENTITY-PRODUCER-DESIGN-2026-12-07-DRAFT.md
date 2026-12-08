# AG1 真栈身份生产者设计（2026-12-07）— DRAFT

> **OWNER APPROVED 2026-12-07（scoped）**：Owner chenjinxian 已选择 **Write-time seed +
> OutputRevision** 路径（见 `AG1-OWNER-DECISIONS-2026-12-07.md` §4）；OD-IP-1..5 按该记录执行。
> 实现前仍须 ADR/AIRR 与接口冻结。
>
> 状态：**Owner 已批准拓扑身份路径；body 身份切片与 topology write-time seed 最小切片已在
> 私有 backend 工作树实现（未 commit/push、未发布）**。本文只回答「running modeling-server 如何在既有批准架构内
> 产出 body/topology 身份」，不是 ADR 批准、不是 RPC/接口冻结变更、不是 Gate/Stage/
> 发布/能力账本声明。G0 NO-GO、G1 0/15、Stage 1 未启动、默认 off 姿态均不变。
>
> 证据基线：`AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07.md`（旧切片 negative-only；
> positive canonical-ref 场景当时 NOT RUN）、`AG1-RPC-V2-WRITE-STATUS-2026-12-07.md`、
> `AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`（本切片的隔离真栈证据：
> enforce 4 passed/1 skipped、shadow 2 passed/3 skipped，positive seed fillet PASS）。设计约束来源：
> `ADR-MAP-03`（Owner 2026-12-05 批准）、`AG1-B0-NAMING-SCHEMA-MIGRATION-2026-12-06.md`
> （D-B0-01..08 已批准）、`ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07.md`、
> `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`。
>
> 公私边界：本文只写公开、脱敏事实（类/接口/契约名与语义）；不含私有仓绝对路径、
> 私有源码、密钥或 native 构建证据。

## 1. 问题与当前事实

**实现前基线**：真实栈 e2e 已证明 v2 负例全部 fail-closed 且零写；当时 positive
canonical-ref fillet **NOT RUN**，因为当时 running MS 没有 body/topology 身份生产者（后续切片已实现，见 §3.2）——

- `getBodies` 返回真实 `bodyKey`（BIS body 元素 id），但无 `bodyId`；
- Naming ledger 0 条 active `body` `NamedRecord`、0 条 `TopologyBinding`；
- `resolveEdgeRef` 只返回 legacy `{nodeId,entityId}`，不返回 `EdgeRefV2`；
- `NamingService.allocateTopologyBinding` 只被 StandaloneDb 迁移 CLI 触达。

### 1.1 身份写入/解析路径（当前实现事实）

| 面 | 当前实现 | 生产者 |
|---|---|---|
| `NamingService.allocate`（NamedRecord 分配 + receipt/allocator） | 同一 `EditTxn` 内分配 `lbid_`；幂等性由调用方按 owner 查询保证 | `FeatureIdentityWrite.ensureFeatureInstanceIdentity`（RPC v2 写，`idKind:"featureInstance"`）；迁移 CLI |
| `NamingService.allocateTopologyBinding` | 校验 active body 记录后分配 `bindingKey` + `TopologyBinding` | **仅迁移 CLI**（external `topologyIdMaps` evidence） |
| body 身份 | `NamedRecord{idKind:"body", ownerKind:"body", ownerKey:<BodySolid ECInstanceId>}`；`stableId` 即 `BodyId` | 证据基线时**无运行时写入**（本设计附录 A 的最小切片补此生产者）；迁移 CLI 为 authored active body 建记录 |
| body 读面 | `getBodies` v2 投影把 active body 记录投影为 `BodyInfo.bodyId/refVersion:2`（1.88 additive） | 纯读，缺失即省略 |
| topology 权威 | `V2RefAuthority.checkV2RefAuthority`：只解析已存在的 active body 记录 + active `TopologyBinding`；scope/version pin fail-closed | 只读，不分配 |
| topology 唯一模型 | `TopologyBinding` 桥接 `bindingKey ↔ (bodyStableId, topologyKind, persistentId, outputRevision)`；按需创建，**不 per-face 默认**（D-B0-04） | MS 写事务（design target） |
| 求值/落库 | body 几何在 `EditTxn` 内经 EDE/`writeBodyFromCache` 写回；新 body 由 init/repair/`createBody(newBody)` 在同一或初始化事务插入 | — |
| v2 写事务 | `persistV2FeatureParams`：ParamsEnvelope params + `Feature.paramsVersion=2` + featureInstance 身份，全部同一 `EditTxn` | 已实现 |
| 迁移 | body 记录来自 authored active body 元素；topology binding 必须由 `--evidence` 提供 `bodyKey`+`outputRevision`+`persistentId` id-map，裸 `{nodeId,entityId}` 不是迁移证据 | 已实现（StandaloneDb-only） |

### 1.2 native/editor 已具备的能力（无需新 native 契约）

- `topologyIdFromSubEntity`（op31）：缓存子实体 id → `{nodeId,entityId}`（边为边自身
  persistent id，分裂片继承）。
- `allTopologyIds`（op34）：单 body 全部 face persistent id。
- `facesFromId` / `edgesFromId` / `edgesFromOwnId`（op32/33/36，含 strict/Any
  cardinality）与 `getBodySubEntities`：存在性/多载体校验与 edge 全量枚举。
- 结论：**kernel persistent id 已存在且可查询**；缺的是「谁在什么事务里把它绑定成
  平台身份」，不是 native 输出。

### 1.3 已批准约束（本设计不得违反）

1. **D-B0-06**：`DocumentIdentity` 在**首次 v2 写**显式初始化；读路径零写、不懒初始化。
2. **D-B0-04**：`TopologyBinding` **按需**创建；不 per-face 默认 `NamedRecord`。
3. `BodyId` 在 body 创建时分配，modify 保留，consume/delete tombstone
   （`AG1-IMPL-DESIGN-NAMING-PARAMS` §2.1.2）。
4. 分配与设计变更**同一 `FeatureOp`/`BriefcaseTxns` 事务**；preflight 只读、失败零写；
   读 API 不分配/不迁移/不 rebuild（B0 §2.9/§2.10）。
5. 客户端只提交 `localKey`/selection 种子；真实 ID 由后端在提交事务内分配，
   web 不生成/猜测 ID（IMPL-DESIGN §2.10）。
6. 无第二几何存储、无第二 undo/选择权威；params 是唯一设计事实源。

## 2. 方案比较

| 方案 | 结论 | 理由 |
|---|---|---|
| **A. body 身份在首次 v2 写事务内分配**（每 target/terminal body） | **采用（本切片）** | 符合 D-B0-06「首次 v2 写」与「modify 保留」；与既有 featureInstance 身份同事务；无 schema/RPC/契约变更；读面投影已存在 |
| B. body 身份在文档/Part Studio 初始化时分配 | 拒绝 | 违反 D-B0-06（首个 v2 写之前就初始化 identity）；对从不使用 v2 的 1.0.4 文档也写身份面 |
| C. 求值后对 body 全部 face/edge 预算 `TopologyBinding` | 拒绝 | 直接违反 D-B0-04（按需、不 per-face）；规模爆炸；把 kernel id 变成默认持久面 |
| D. 首次引用时在**引用它的 v2 写事务内**由 legacy seed 物化 binding | **采用（Owner OD-IP-1..4；私有工作树最小切片）** | 符合 B0 §2.7「MS 在写回事务内绑定」；seed 契约/doc 改写语义/web 门由 OD-IP-1/3/4 裁决，`outputRevision` 由最小权威提供 |
| E. 新增独立 allocate/ensure topology-ref RPC | 拒绝 | 新 RPC 方法/接口版本变更；分配与特征写分属两事务，取消/undo 会留下孤儿 binding，违反一动作一事务 |
| F. 读路径懒分配（`resolveEdgeRef` 首次分配） | 拒绝 | 违反读纯度（读 API 不分配 ID/不写 ledger） |

## 3. 推荐

### 3.1 本切片实现：方案 A（body 身份生产者）

- 触发点：RPC v2 写（`RPC_V2_WRITE_MODE=enforce` + 已声明 1.88 客户端 + 1.0.4/
  `NAMING_V2_ENABLED` 前置）在 `persistV2FeatureParams` 同一 `EditTxn` 内，对本次写
  实际输出/写回的 body 分配或复用 `body` `NamedRecord`：
  - `insertFeature`（单目标）：目标 body（含 `newBody` 新建体）；
  - `insertFeature`（多目标）：每个 target body；
  - `updateParams`：执行计划的 `bodyTerminals`。
- 幂等复用：按 `(idKind:"body", ownerKind:"body", ownerKey:<bodyElementId>)` 查 active
  记录；1 条复用、0 条分配、>1 条 fail-closed；已有非 active 记录不复活。
- 只对 active body 分配（consumed 体跳过，避免把消费体登记为可用身份）。
- 作用域：`workspaceId = Part Studio scope id`（legacy 文档为 `legacy`），
  `workspaceKind = "partStudio"`，与既有 featureInstance 身份一致。
- 结果：首个 v2 写后 `getBodies.bodyId` 出现；后续 v2 `BodyRef{bodyKey,bodyId,
  refVersion:2}`（如 `mergeScope`）可在真实身份上通过 `V2RefAuthority`；bodyId 跨
  edit/undo/redo/冷重开稳定。

### 3.2 拓扑 binding：最小运行时切片已实现（私有工作树）

Owner 2026-12-07 §4 已裁决 OD-IP-1..5；方案 D(i) 的最小切片已在私有 backend
**工作树**实现（未 commit/push、未发布、未接入 live 栈）：

1. **首次引用的输入契约（OD-IP-1）**：v2 fillet/chamfer/shell **insert** 允许携带
   legacy seed（`FilletEdgeRef.edge`/`ShellParams.faces` + `bodyKey`）。MS 在
   `persistV2FeatureParams`（身份 bootstrap）之后、drive rewire/求值之前，用现有
   native 查询（`resolveTopologyIds` → op32/op36；op31 仍由 `resolveEdgeRef` 消费）
   验证 seed 在当前 upstream body 输出内唯一命中，在**同一 `EditTxn`** 内通过既有
   `NamingService.allocateTopologyBinding` 分配 bindingKey，并把 **effective params**
   （legacy seed 保留 + canonical `edgeRefV2`/`faceRefsV2` 追加）写回同一
   ParamsEnvelope。wire digest 校验客户端载荷；存储 digest 覆盖 effective params
   （与表达式物化同口径）。updateParams 不接受 seed（首写才分配），canonical 编辑
   走既有 `V2RefAuthority`。
2. **`outputRevision` 权威（OD-IP-2）**：已实现最小权威。共享 `OutputRevision`
   契约（1..OUTPUT_REVISION_MAX，正单调）已批准；`FeaturePort` element +
   `OutputRevision` aspect 的 BIS 形状仍属设计（ADR-G2-05 Proposed / OPEN-BIS-5），
   **本切片不新增 EC schema/ADR**。最小权威存储在既有
   `DocumentIdentity` 元素 `jsonProperties.luban.outputRevision`（版本化、严格解析），
   文档级单调 sequence + 每 Feature 最近一次成功求值的 revision；只在该 FeatureOp
   的 `EditTxn` 内写（undo/redo 历史回放不 stamp）；缺失/损坏/前向版本 fail closed。
   这是显式的最小实现，不是 FeaturePort 完成声明；schema ADR 落地后必须迁移/替换。
3. **web 门（OD-IP-3）**：web 创建门已增加「首写 seed」放行——fillet/chamfer 创建
   在全部边均为 legacy `{edge,bodyKey}` 且无 canonical ref 时携带 `paramsVersion:2` +
   digest 提交，后端同事务分配；混合集合仍 `ref-set-mixed` fail-closed；shell 面
   创建仍 blocked（无 canonical FaceRefV2 读面）。`resolveEdgeRef` 增加只读 canonical
   readback：仅当该 body 当前 source feature 输出 revision 与 binding 一致时返回
   `EdgeRefV2`（revision-scoped；否则 legacy-only，读路径零分配）。
4. **persistentId 序列化（OD-IP-4）**：runtime `persistentId` 为
   `kn:<nodeId>:<entityId>` 的确定性 opaque kernel 候选串（只透传 kernel 自身持久号，
   不编码 index/order/nearest/ECInstanceId；bindingKey 才是平台身份）。语义与
   migration CLI 的任意 opaque 字符串相容。
5. **身份唯一性**：binding 按
   `(bodyStableId, topologyKind, persistentId, outputRevision)` 唯一；同 output revision
   重复引用复用同一 bindingKey；不同 output revision 的同 kernel id 是不同 binding
   （BIS B0 模型）。>1 active → `RPC_V2_REF_AMBIGUOUS`；tombstoned 不复活；
   native seed 不唯一 → `RPC_V2_REF_MISSING/AMBIGUOUS`。

仍未实现（OD-IP-5）：body consume/delete tombstone、pattern/mirror 派生 body、
copy/fork remap；当前依赖 active body 元素与 body NamedRecord 校验 fail-closed。

positive canonical-ref fillet 真栈场景见
`AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`（隔离栈 positive seed
fillet **PASS**）。不得用合成 binding/常量 revision 放水。

## 4. 不变量（本切片 + 后续 binding 共同适用）

1. 一个 BIS body 元素至多一条 active `body` 记录；`stableId` 文档内唯一、永不复用；
   `ownerKey` 仅存 BIS 句柄，不是设计身份。
2. `BodyId` 一经分配，modify 不改；undo 恢复原 ID（同一事务内的分配随事务回退，
   redo 重放持久 changeset 得到同一 `lbid_`）。
3. 身份写入只在调用方 `EditTxn` 内；读 API、preflight、preview 不分配、不建 ledger。
4. 失败=事务 abandon=零写；不存在半分配（feature 行/envelope/identity/body 记录同生共死）。
5. 幂等：同一 body 的重复写复用同一 bodyId；重复 `opId/localKey` 语义遵循 NamingService
   receipt/allocator 规则。
6. body 记录不成为第二几何事实源：它只承载身份/生命周期，不存几何。
7. 拓扑 binding 未来必须由 MS 在写事务内分配；`bindingKey` 不得由客户端或 web 生成；
   `persistentId` 必须来自当前 output 的 kernel 查询/校验，不得按签名/最近/面积反查。
8. 所有 v2 ref 仍走 `V2RefAuthority` 的 scope/body/kind/binding fail-closed 解析；
   生产者不放松任何解析规则。

## 5. 事务与失败语义

### 5.1 body 身份（本切片）

- **位置**：`FeatureService.persistV2FeatureParams`（v2 意图已由 RPC 边界验证；仅在
  `RPC_V2_WRITE_MODE=enforce` 且 1.0.4 前置通过后到达）。body 元素已由 init/repair/
  `createBody` 在该事务或既有持久状态中存在；分配不依赖求值结果。
- **顺序**：ParamsEnvelope + `Feature.paramsVersion=2` → featureInstance 身份 →
  body 身份；任一步抛错 → 调用方 `txn.end("abandon")`，全部零写。
- **失败**：ledger corrupt/unsupported/workspaceDeleted/kind 不符/记录歧义/非 active
  冲突 → 稳定 `NAME_*` 码上抛，op 拒收；不静默跳过、不改写旧记录。
- **求值失败但事务提交**（status=1 失败级联）：body 元素与特征行仍持久，身份记录随
  事务保留（body 元素真实存在）；不产生几何身份伪造。
- **undo/redo**：用户级 undo 撤回整笔 EditTxn（含身份行）；redo 重放同一 changeset，
  bodyId 与记录 aspect id 逐字恢复。内部 init/repair 不属于用户 undo 栈。
- **冷重开**：身份在 BIS 内持久；`getBodies` 读面直接投影，不依赖 rebuild/缓存。
- **迁移共存**：迁移已建的 body 记录按 owner 查询复用；运行时不重复分配，不改
  origin/signature。

### 5.2 拓扑 binding（最小切片已实现，私有工作树）

- 位置：**引用它的 FeatureOp（insert）的同一 `EditTxn`**；在 `persistV2FeatureParams`
  的身份 bootstrap 之后、drive rewire/native 求值之前，用现有 native 枚举校验 seed
  并分配 binding；effective params 在同一事务重写回 ParamsEnvelope。无独立分配事务。
- `outputRevision` 来自最小权威（`DocumentIdentity.jsonProperties.luban.outputRevision`，
  文档级单调 sequence + 每 Feature 最近成功求值 revision）；binding 与引用同事务提交，
  任何 seed/身份/权威/持久化错误=abandon=零写；求值失败但 FeatureOp 提交（status=1
  失败级联）时 feature 行与引用身份随事务保留（与 body 身份同口径）。
  `FeaturePort`/`OutputRevision` BIS element 仍待 schema ADR。
- 冷开/重建从 ledger/aspects 恢复；id-map 不是身份。

## 6. 影响面（本切片）

- 私有 backend：
  - 新增 body 身份写入 helper（镜像既有 featureInstance identity helper 的幂等/
    fail-closed 语义）；
  - `FeatureService` 三处 v2 写路径传入本次输出 body 集合；
  - StandaloneDb 测试（helper + RPC v2 读写面 + 冷重开 + 失败零写）。
- 公共 shared/RPC：**无变更**。`BodyInfo.bodyId?/refVersion?` 与 `BodyRef.bodyId?/
  refVersion:2` 已是 1.88 additive 契约，读投影已实现，只是此前无真实生产者。
- 公共 web：**无变更**（bodyId 读面已消费；positive fillet 仍被 web 门阻断）。
- schema/native/迁移：无变更。不新增 native op；不改迁移 CLI 语义。

## 7. 测试计划

本切片（TDD，StandaloneDb/isolated）：

1. helper 分配：首个 v2 写 body 元素得到 1 条 active `body` 记录 + ledger；stableId
   形如 `lbid_[0-9a-f]{32}`；ownerKind/ownerKey 正确。
2. 幂等：同一 body 再分配复用同一 stableId、记录数不变、allocator high-water 不增。
3. 歧义：同 owner 两条 active 记录 → fail-closed（`NAME_AMBIGUOUS_MULTIPLE`），零新写。
4. 已删除/非 active：已有 tombstoned 记录 → 不复活、fail-closed。
5. 失败零写：事务内分配后抛错/abandon → ledger/records/receipts 全无。
6. 读面：v2 extrude 后 `getBodies` 返回 `bodyId`+`refVersion:2`，与 ledger 记录一致；
   1.87/off 客户端仍只读 legacy 形状。
7. 编辑稳定：v2 update 后 bodyId 不变、记录数仍 1。
8. 冷重开：关闭重开文件后 ledger/记录与 `getBodies` 投影保持。
9. 正向 BodyRef：用真实 `getBodies.bodyId` 构造 v2 `mergeScope` extrude，被接受并
   持久化在 ParamsEnvelope（真实生产者，不手工造身份）。

拓扑 binding（最小切片，StandaloneDb）：见 §3.2 与
`AG1-RPC-V2-WRITE-STATUS-2026-12-07.md` §1.3.3；不写合成身份测试冒充通过。真栈正例
见 `AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`（隔离真栈 PASS）。

## 8. 迁移与回滚

- 旧文档：保持 legacy 只读；首次 v2 写只对其输出 body 建立身份（双读状态机的
  「首次 v2 写入该 scope」触发点）；未触及 body 仍走迁移 CLI。
- 回滚：移除生产者调用即可；已写 body 记录是 additive 身份面，旧代码读路径忽略，
  无 schema 变更、无需 down-migration。若生产者在同一文档版本内回滚，legacy 读面
  字节不变。
- 既有 1.0.3 文档：v2 前置不满足，生产者不可达，零行为变化。

## 9. 未决决策（Owner/ARB）

| ID | 决策 | 建议 | 未决时行为 |
|---|---|---|---|
| OD-IP-1 | 首次拓扑引用的 seed 契约（方案 D(i) vs 新 RPC） | **D-2026-12-07-04 已裁决 D(i) 并实现最小切片**；新 RPC 仍拒绝 | 已实现（私有工作树） |
| OD-IP-2 | `outputRevision` 权威（FeaturePort/OutputRevision 实现或批准规则） | **已实现最小权威（DocumentIdentity jsonProperties；worktree）**；FeaturePort BIS element 待 schema ADR | 已实现（私有工作树） |
| OD-IP-3 | web 首写 seed 门与 canonical ref 回读 | **已实现（fillet/chamfer seed 门 + revision-scoped readback；shell 面仍 blocked）** | 已实现（私有工作树） |
| OD-IP-4 | runtime `persistentId` 序列化（opaque kernel candidate） | **`kn:<nodeId>:<entityId>`（仅 kernel 持久号，无平台语义）** | 已实现（私有工作树） |
| OD-IP-5 | body 生命周期补齐：consume/delete tombstone、pattern/mirror 派生 body、copy/fork remap | 后续切片 | 当前依赖 active body 元素校验 fail-closed |

## 10. 不宣称

- 不宣称本设计获批；topology binding **最小切片**已在私有工作树实现且隔离真栈正例
  PASS（见证据文档），但不宣称 FeaturePort/schema 完成、不宣称工业级全生命周期。
- 不宣称 G0/G1/Stage1 变化、不宣称 paired release、不宣称 X-07/X-30/X-31 关闭。
- 不宣称 body 身份已覆盖 consume/delete/pattern/mirror/copy/fork 全生命周期。

## 附录 A. 实施状态（private working tree，2026-12-07；非批准/非发布）

方案 A 的最小 body 身份生产者已在私有 backend **工作树**实现（未 commit/push、未接入
真栈/发布）：

- 新增 body 身份写入 helper：幂等（按 `ownerKind/ownerKey` 查 active 记录），
  0→分配、1→复用、>1→fail-closed、非 active→不复活；
- v2 写路径接入：`insertFeature`（单/多目标）与 `updateParams` 在
  `persistV2FeatureParams` 的同一 `EditTxn` 内，对本次 active 输出 body 分配/复用
  `body` `NamedRecord`（consumed body 跳过）；任何失败使事务 abandon（零写）；
- 无 schema/RPC/shared/web 变更；`BodyInfo.bodyId?/refVersion?` 读投影沿用既有 1.88
  契约；
- 证据（StandaloneDb，非真栈）：helper 6 tests、RPC v2 读/写面 6 tests（含
  `operation=new` 同事务新体）；定向套件（Naming/Migration 80、RPC 63、
  FeatureService/Params/新套件 65、v2 写/ref 31）全 PASS；`tsc --noEmit` PASS；
  全量 backend `316 passed | 1 skipped` files、`3775 passed | 1 expected fail |
  24 skipped`（3800）、exit 0。

仍未实现（本切片范围外）：`TopologyBinding` 运行时分配、`resolveEdgeRef` 返回
`EdgeRefV2`、positive canonical-ref fillet/chamfer 真栈场景（后续切片已跑 PASS，见
`AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`）。body 的
consume/delete tombstone、pattern/mirror 派生身份、copy/fork remap 未覆盖；当前由
`V2RefAuthority` 的 active body 元素校验保持 fail-closed。

### A.1 topology write-time seed 最小切片（2026-12-07，private working tree）

- 新模块：`OutputRevisionAuthority.ts`（最小 OD-IP-2 权威；DocumentIdentity
  jsonProperties，版本化/严格解析/事务内写）、`TopologySeedWrite.ts`（seed 提取/
  native 唯一命中校验/binding 幂等复用或分配/effective params 重写/canonical ref
  构造）。
- `FeatureService`：fillet/chamfer/shell **insert** 在 `persistV2FeatureParams` 后、
  rewire/求值前物化 seed；effective params 在同一事务重写 ParamsEnvelope；
  `V2RefAuthority` 增加 body output revision 校验（stale fail closed）；update seed
  在 warm/txn 前拒收。
- `FeatureEngine.executeFeaturePlan`：成功求值的 feature output 在同一 `EditTxn`
  stamp 下一个文档 OutputRevision；undo/redo 历史回放与 metadata-only rename 不
  stamp。
- `FeatureRpcImpl.resolveEdgeRef`：revision-scoped canonical `EdgeRefV2` 只读回读
  （读路径零分配；失败/歧义 fail closed）。
- Web：`firstWriteSeedEdgeTargets` + FeatureDialog seed plan（fillet/chamfer 创建，
  legacy edge+bodyKey、无 canonical、无混排）；中央写门沿用稳定码。
- 测试（StandaloneDb）：`OutputRevisionAuthority.test.ts` 6、
  `TopologySeedWrite.test.ts` 12、`FeatureRpcImpl.v2TopologySeed.test.ts` 9；既有
  v2 ref 14/14（fixture 改为真实 v2 base/revision）。全量 backend
  `319 passed | 1 skipped` files、`3802 passed | 1 expected fail | 24 skipped`
  （3827）、exit 0；`npx tsc --noEmit` PASS。Web 全量 205 files / 3452 tests PASS
  （1 个断言已更新为首写 seed 的稳定码）；build/lint/typecheck:e2e PASS。
- 隔离真栈：enforce 4 passed/1 skipped、shadow 2 passed/3 skipped（positive seed
  fillet PASS，binding outputRevision=1，canonical edit + push + 完整重开保持）；
  live 栈未触碰。见 `AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`。
- 仍未实现：FeaturePort/OutputRevision BIS element、body consume/delete tombstone、
  pattern/mirror 派生 body、copy/fork remap、shell 面 web 创建门、multi-target
  seed 真栈场景。

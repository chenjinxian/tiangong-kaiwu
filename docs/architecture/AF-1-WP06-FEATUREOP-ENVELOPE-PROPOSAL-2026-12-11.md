# AF-1 WP-06 — FeatureOp 信封 / Preview=Commit / Undo Group 契约提案

> **状态：Proposed / Pending。本文件不是接口冻结、不是 RPC/schema 变更、
> 不是 ADR/AIRR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-06 的具体
> 提案；所有名字/字段/版本均为建议，最终由 CCB/ARB 决定。
>
> 日期：2026-12-11；按 `AF-1-CONSISTENCY-AUDIT-2026-12-11.md`
> AUD-03/04/05/08/10/11/14 修订；并按
> `AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md` 的 R-02/R-04/R-06
> 复核意见做文档级修订（见 §7）。
> 依据：
> - `AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`（FZ-06 方向已批准）
> - `AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`（S2-05，Draft/Pending）
> - `AIRR-P1A-UNDO-GROUP-2026-12-08.md`（S2-06，Draft/Pending）
> - `ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
> - `luban-cad/packages/shared/src/modeling/history-preview.ts`
> - `luban-cad/packages/shared/src/modeling/history-undo-group.ts`
> - `luban-cad/packages/shared/src/modeling/history-contract.ts`
>   （`OutputRef`/`RowId`/`FeatureInstanceId` 的公开契约）
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（`FeatureOp`/
>   `FeatureOpResult`/`FeatureOpGroupResult`/`PreviewResult`/
>   `SketchEditRequestV2`/`SketchFeatureOpResultV2`）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 目标与结论摘要

### 0.1 目标

把 FZ-06 的“preview=commit、一组一 undo、失败零写”转成可评审的 additive
契约：

1. FeatureOp 命令信封（opId/baseHistory/groupId/actor/idempotency/receipt）；
2. preview/commit 共享同一 plan/digest，preview 零写，stale commit 拒绝；
3. operation group 是用户可见 undo 权威；native tx 是物理通道；
4. push/autosave 边界与 X-15；
5. 1.91 additive，不改变旧客户端/旧 `FeatureOpResult` 的既有语义。

### 0.2 建议结论（未批准）

1. **命令 base 与 ADR-MAP-09/sketch v2 分离命名**：有序历史写 base 统一为
   `baseHistory: FeatureOpBaseHistoryV1 =
   {schemaVersion: 'map-history-preview-base/1', revision, journalSeq,
   rowsHash}`（镜像 S2-05 `HistoryPreviewBaseV1`），不与 ADR-MAP-09
   `SourceToken` 的 `baseRevision`、也不与
   `SketchEditRequestV2.baseRevision: SketchRevision` 共用字段名/语义。
   WP-02 读 base `HistoryTreeReadBaseV1 {revision, journalSeq, rowsHash}` 只能
   经 §2.1 的统一形状或显式转换 + 服务端重校验后作为写 base；三者映射见
   §2.1。
2. 新增 additive `FeatureOpCommandV1`（命令元数据），不替换 `FeatureOp` 本身；
   `actor` 由服务端从认证上下文派生/覆盖，`groupId` 由服务端受理时绑定，
   客户端字段只作关联提示。
3. **`FeatureOpResult` 在 1.91 原位扩展**（旧字段逐字保留、新字段 optional），
   `FeatureOpResultV2` 只是扩展后 union 的类型别名；不要求消费者迁移返回
   类型名。
4. 新增 `PreviewResultV2`、`FeatureOpPreviewRequestV1`、`PreviewOutputV1`、
   `AffectedRowV1`、`FeatureOpIdMapEntryV1`、`FeatureOpPlanReceiptV1`、
   `FeatureOpReceiptV1`、`FeatureOpGroupCommandV1`/
   `FeatureOpMemberCommandV1`、`FeatureOpClientActorHintV1`；preview 对新建
   特征只返回 draft/port 摘要，commit 用
   `draftKey → FeatureInstanceId/OutputRef` 映射（参考
   `SketchFeatureOpResultV2.idMap`），preview 不伪造 canonical `OutputRef`。
5. preview 与 commit 共享同一服务端 validate→plan 构建器；单 op commit 携带
   `expectedPlanDigest`，多 op 组 commit 携带逐成员 `expectedPlanDigest` 与
   可选组级 `expectedGroupPlanDigest`（组合校验，见 §2.2 第 9 条与 §2.3.6）；
   stale/plan 变化在执行前拒绝、零写；失败返回结构化 receipt，禁止
   `ok:true + status=1` 冒充。
6. operation group/CommandJournal 是用户可见 undo 权威；native
   `BriefcaseTxns` 是物理通道；一组可含多个物理事务，但一次用户动作恰好
   一个 undo 项。C7 `applyFeatureOps` 在信封模式下作为新组的 transport，
   无信封调用保留 legacy adapter 语义（见 §2.5）。
7. receipt 分两层：`FeatureOpReceiptV1`（command receipt，对齐 ADR-MAP-09
   `CommandReceipt`）与 `FeatureOpPlanReceiptV1`（plan/child receipt）；
   不另立同名不同义的 receipt。
8. one-undo 当前保持 off；在 output enforce 的产品启用批次默认 on（DQ-03）。
9. **planDigest 的 canonical 输入白名单由 CCB/ARB 单独决定**（本文件只列两种
   方案与推荐，不自行断言）；与 WP-01 引用同一决定。
10. 1.91 additive；若 DQ-01 按推荐签收则 1.90 进入“只减不增”，本提案不依赖
    该签收，所有新增字段/方法一律按 1.91 提案。

---

## 1. 现状（只读事实）

| 事实 | 位置 | 含义 |
|---|---|---|
| `FeatureOp` 是 union（insert/update/delete/suppress/reorder/sketch/…），无 opId/base/groupId/actor/idempotency | `LubanFeatureRpcInterface.ts` | 需 additive 信封，不替换 op |
| `FeatureOpResult` = `{ok:true; featureId?; sketch?}` \| `{ok:false; error}` | 同上 | 旧字段必须保留；1.91 只能加 optional |
| `FeatureOpGroupResult` = `{ok, results: FeatureOpResult[], error?}`；注释写“all members share one native undo operation” | 同上 | 现有 C7 组结果；无 groupId/undoDigest/receipt；该注释只是 v1.86 切片口径 |
| `PreviewResult` = `{ok, error?, affected: Array<{featureId: string; status: number}>, preview?, previewError?}` | 同上 | 无 planDigest/outputs/receipt/warnings；`affected` 与 canonical row 形状不同 |
| `previewFeatureOp(_iModelKey, _op, _sessionId, _partStudioId?)` 无命令/plan 入参 | 同上 | “preview 返回同一 planDigest”在 wire 上尚不存在 |
| `applyFeatureOp(_iModelKey, _op, _sessionId, _partStudioId?)` 的 `sessionId` 是现有认证/租约参数 | 同上 | actor 应从此认证上下文派生，不在客户端决定 |
| `SketchEditRequestV2`：`baseRevision: SketchRevision`、`baseDesignHash`、`baseJournalSeq`（三者必填） | 同上 | per-sketch 内容 base，与有序历史 base 不同域 |
| `SketchFeatureOpResultV2`：`sketchRevision`/`designHash`/`idMap?`（`draftKey → stableId`） | 同上 | 已有“preview/draft 身份不持久、commit 再映射”的先例 |
| S2-05 `HistoryPreviewBaseV1` = `{schemaVersion, revision, journalSeq, rowsHash}`，三者必填；`HistoryPreviewCurrentBaseV1.available=false` 冷 base fail-closed | `history-preview.ts` | 有序历史 base 的既有内部形状与必填规则 |
| S2-05 planDigest 实际输入 = `{schemaVersion, base, intent, rows, order, summary}`；**不含** kernel/solver/config pins；`summary` 是输入的一部分 | 同上 | 与 WP-01 的摘要范围存在分叉（AUD-05） |
| S2-05 intent 词表 = `insert/delete/reorder/rollback-clip/suppress/unsuppress/set-fault/clear-fault/set-pending/clear-pending` | 同上 | intent 名称是 canonical JSON 的一部分；不得用 `fault`/`pending` 概括 |
| S2-06 `UndoGroupV1`：groupId/owner/base/state/members；owner = `{userId, sessionId, workspaceRef, briefcaseId}`（全必填）；member = `{opId, planDigest, kind, ownerUserId, base, reversible:true, receiptIdempotencyKey?}` + `sequence/appendKey`；组 base 复用 S2-05 base | `history-undo-group.ts` | 一组一 undo 的内部语义参考；字段名不是 `receiptKey` |
| `OutputRef.featureId: FeatureInstanceId`；只有 MS naming service 可分配 `FeatureInstanceId` | `history-contract.ts` | preview 不分配持久 ID 时无法构造 canonical `OutputRef`（AUD-04） |
| `HistoryRow`/`OutputRef`/`RowId`/错误码由 `modeling/index.ts` 公开导出；S2-01/03/04/05/06 的 schema 模块不导出 | `modeling/index.ts` | 新 receipt/结果类型若要引用 base，需定义 public 类型或显式导出内部类型（AUD-11） |
| 握手按 `isVersionCompatible(backend, frontend)`：同 major 且 backend minor ≥ frontend minor；`interfaceVersion = "1.90.0"` 仍是工作树 | `LubanFeatureRpcInterface.ts` | “1.90 backend + 1.91 web”是握手失败，不是“新方法不存在可回退”（AUD-08） |

---

## 2. 建议契约

### 2.1 命名与身份分离（AUD-03）

同一“base”概念在三个契约里含义不同，必须使用三个不同字段/类型：

| 语境 | 字段/类型 | 形状 | 产生/验证 | 语义 |
|---|---|---|---|---|
| 有序历史 base（WP-06 / S2-05 / S2-06） | `FeatureOpBaseHistoryV1`（S2-05 `HistoryPreviewBaseV1` 的 public wire 镜像） | `{schemaVersion, revision, journalSeq, rowsHash}` | 客户端读取后提交；服务端按当前 head 验证；`rowsHash` 只由服务端从 rows 计算 | 文档有序历史内容 pin |
| 命令源 token（ADR-MAP-09 `CommandEnvelope`/`CommandReceipt`） | `SourceToken`；本提案 receipt 中用 `FeatureOpSourceTokenV1` 承载，receipt 字段名为 `baseRevision`（客户端命令信封不携带该 token） | `{changesetId, journalSeq, sessionId, branchId}` | **仅服务端**从认证上下文与 journal 派生；客户端不提交、不可决定 | 持久 command/journal/changeset token |
| sketch v2 per-sketch base | `SketchEditRequestV2.baseRevision` + `baseDesignHash` + `baseJournalSeq` | `SketchRevision` + digest + journal seq | 客户端提交；服务端按 sketch 行与 journal head 验证 | 单草图内容 pin |

**读 base ↔ 写 base（R-04）**：WP-02 读面
`HistoryTreeReadBaseV1` 已包含 `schemaVersion: 'map-history-preview-base/1'`
（R-04 修复后），与 WP-06 `FeatureOpBaseHistoryV1` 同形、同版本、同字段域；
禁止成为两套不兼容 wire 类型。**默认采用统一型/别名**；只有 CCB 明确要求
保留两个类型名时，才使用显式恒等转换，且只能保留一种：

- **统一型（推荐）**：WP-02 读结果 `base` 直接使用（或作为同一类型别名）
  `FeatureOpBaseHistoryV1`，含 `schemaVersion:
  'map-history-preview-base/1'`；它是 WP-02/WP-06/S2-05 共用的唯一 base
  形状。WP-02 §2.2 已包含该字段；若 CCB 选择直接导出内部
  `HistoryPreviewBaseV1`，则 `FeatureOpBaseHistoryV1` 作为同一类型的别名，
  不得并存两个形状。
- **转换型（仅当 CCB 选择保留两个类型名时）**：WP-02 的
  `HistoryTreeReadBaseV1` 已包含同一个
  `schemaVersion: 'map-history-preview-base/1'`（R-04 修复后）；若 CCB
  仍要求两个类型名，WP-06 只提供一个显式、纯函数**恒等**转换并登记冻结集
  （不新增/不重算字段）：

```ts
/** 唯一合法桥：读快照 token → 写命令 base；不复制/不重算任何值。 */
function featureOpBaseHistoryFromReadBase(
  read: HistoryTreeReadBaseV1,
): FeatureOpBaseHistoryV1 {
  return {
    schemaVersion: 'map-history-preview-base/1',
    revision: read.revision,
    journalSeq: read.journalSeq,
    rowsHash: read.rowsHash,
  };
}
```

字段映射（逐字段恒等；两侧均已含 `schemaVersion`，无新增字段）：

| WP-02 `HistoryTreeReadBaseV1` | WP-06 `FeatureOpBaseHistoryV1` | 规则 |
|---|---|---|
| `revision` | `revision` | 逐字复制；non-negative safe integer |
| `journalSeq` | `journalSeq` | 逐字复制；non-negative safe integer |
| `rowsHash` | `rowsHash` | 逐字复制；`^sha256:[0-9a-f]{64}$`；客户端不得重算 |
| `schemaVersion` | `schemaVersion` | 逐字复制；两侧均为 `'map-history-preview-base/1'`；不得从读结果 `history-tree-read/1` 推断 |

无论采用哪种形态：读 base 不是写授权；提交后服务端必须按当前 head 重做
`revision`/`journalSeq`/`rowsHash` 三重比对（§2.2 第 4/5 条），
`feature-op/invalid-base`/`feature-op/stale-base` 照常适用；转换函数不得绕过
任何验证，也不得反向（写 base → 读 token）另造第二个读快照语义。

映射与共存规则（建议，待 CCB 记录）：

1. `journalSeq` 是同一个文档级序号：`baseHistory.journalSeq`、
   `SketchEditRequestV2.baseJournalSeq`、receipt `baseRevision.journalSeq`
   若出现在同一被受理命令中，必须相等；不相等 → 拒绝（建议码
   `feature-op/base-mismatch`），零写。
2. `baseHistory.revision` 是有序历史 revision，**不是** `SketchRevision`，
   **不是** `changesetId`；三者没有算术换算，必须各自独立验证。
3. `rowsHash` 覆盖 canonical 历史行集合；`baseDesignHash` 只覆盖一张草图
   的 design；两者不可互相替代，也不可彼此回退。
4. `changesetId`/`branchId`/`sessionId` 从不是客户端授权字段；它们只出现在
   服务端 envelope/receipt 与 ADR-MAP-09 事件里。
5. S2-05 `HistoryPreviewBaseV1.journalSeq` 必填；WP-06
   `baseHistory.journalSeq` 同样必填。缺任一组件 → fail-closed
   （`feature-op/invalid-base`），不得按 `baseJournalSeq?` 可选处理。

数值/字符串域（AUD-14）：

- `baseHistory.revision`、`baseHistory.journalSeq`：non-negative safe integer
  （与 S2-05 `HistoryPreviewBaseV1` 同域；不是 `Number.MAX_SAFE_INTEGER` 之外
  的浮点/字符串）。
- `rowsHash`、`planDigest`、`expectedPlanDigest`、`expectedGroupPlanDigest`：
  `sha256:` + 64 位小写 hex（`^sha256:[0-9a-f]{64}$`）。
- `opId`、`idempotencyKey`、`draftKey`：非空 opaque 字符串；不得由
  `historyPosition`、数组下标、`orderKey`、`FeatureTreeEntry.id`、
  `ECInstanceId` 派生。

### 2.2 `FeatureOpCommandV1`/`FeatureOpGroupCommandV1`（客户端命令元数据）

**建议**：在既有 `FeatureOp` 之外增加可选命令信封，不改变 `FeatureOp` 的
union 语义：

```ts
/** 客户端提交的命令元数据；所有字段只用于关联/校验，不构成授权。 */
interface FeatureOpCommandV1 {
  schemaVersion: 'feature-op-command/1';
  /** Opaque, unique per document/session. */
  opId: string;
  /** 有序历史写 base；形状/版本与 S2-05 HistoryPreviewBaseV1 相同。 */
  baseHistory: FeatureOpBaseHistoryV1;
  /** Retry idempotency; replay returns the same receipt, never duplicate output. */
  idempotencyKey: string;
  /** Commit-only（单 op）：expected preview plan digest；多 op 组用 FeatureOpGroupCommandV1。 */
  expectedPlanDigest?: string;
  /** 关联提示；服务端必须用认证上下文派生/覆盖，不得作为授权依据。 */
  clientActor?: FeatureOpClientActorHintV1;
}

/** 仅作关联；不得作为 ACL/PEP/归因权威。 */
interface FeatureOpClientActorHintV1 {
  userId?: string;
  sessionId?: string;
  workspaceRef?: string;
  briefcaseId?: string;
}

/** 与 S2-05 HistoryPreviewBaseV1 同形同版本；public wire 镜像/唯一写 base。 */
interface FeatureOpBaseHistoryV1 {
  schemaVersion: 'map-history-preview-base/1';
  revision: number;
  journalSeq: number;
  rowsHash: string;
}

/**
 * 多 op 组提交（`applyFeatureOps`）的命令元数据；与单 op
 * `FeatureOpCommandV1` 平级，不替换它。
 */
interface FeatureOpGroupCommandV1 {
  schemaVersion: 'feature-op-group-command/1';
  /** 组级命令身份；command receipt 的 opId 取本值；成员 opId 见 members。 */
  opId: string;
  /** 组级幂等键；一次用户可见组提交一个，重试回显同一 receipt。 */
  idempotencyKey: string;
  /** 整组共享同一有序历史写 base；成员不各自携带 base。 */
  baseHistory: FeatureOpBaseHistoryV1;
  /** 仅作关联；服务端派生/覆盖规则同 `FeatureOpCommandV1.clientActor`。 */
  clientActor?: FeatureOpClientActorHintV1;
  /** 与 `_ops` 逐项同序、一一对应；长度/opId 不匹配 → invalid-command。 */
  members: FeatureOpMemberCommandV1[];
  /**
   * 可选组级 pin：对有序成员 `{opId, planDigest}` 的 sha256（§2.2 第 9 条）。
   * 只作整组补充校验，绝不替代 `members[i].expectedPlanDigest`。
   */
  expectedGroupPlanDigest?: string;
}

/** 组内单个成员的命令元数据；不携带独立 base/idempotency。 */
interface FeatureOpMemberCommandV1 {
  /** 与 `FeatureOpGroupResult.results[i]` 同序对应。 */
  opId: string;
  /** Commit-only：该成员 preview planDigest；缺失按 §2.4 的策略处理。 */
  expectedPlanDigest?: string;
}

/** 服务端派生；内部形状，不是客户端 DTO，也不由客户端提交。 */
interface FeatureOpActorV1 {
  userId: string;
  sessionId: string;
  workspaceRef: string;
  briefcaseId: string;
}
```

服务端受理后形成（**不是客户端 DTO**）：

```ts
interface FeatureOpAdmittedCommandV1 {
  command: FeatureOpCommandV1;
  /** 服务端从认证 SessionContext 派生；与 RPC sessionId 一致。 */
  actor: FeatureOpActorV1;        // {userId, sessionId, workspaceRef, briefcaseId}
  /** ADR-MAP-09 SourceToken；服务端派生。 */
  sourceToken: FeatureOpSourceTokenV1;
  /** 服务端受理时绑定；重试回显同一值。 */
  groupId: string;
  /** 服务端按命令族/通道分类；客户端不得设置。 */
  userVisible: boolean;
  /** 服务端对 canonical payload 计算的摘要；与 idempotencyKey 共同绑定。 */
  payloadHash: string;
  /** 受理后分配的持久 journal 序号。 */
  journalSeq: number;
}
```

关键规则：

1. **actor**：`FeatureOpCommandV1` 不携带权威 actor；`clientActor` 只作关联。
   服务端必须从认证 SessionContext 派生 `{userId, sessionId, workspaceRef,
   briefcaseId}` 并覆盖任何客户端提示；提示与派生值不一致时拒绝（建议码
   `feature-op/actor-mismatch`）。RPC `sessionId` 参数与派生 session 必须
   一致。`applyFeatureOp` 与 `applySketchEdit` 的写租约/ACL 仍以认证上下文
   为准，actor 不得绕过。
2. **groupId**：客户端不得决定 group；服务端在受理时绑定，且一次用户可见
   命令恰好一个 group。重试必须回显原 receipt 的 `groupId`；不得新建第二组。
   对 system/内部写（例如 init/warm/rebuild/migration）使用服务端
   `userVisible:false`，不进入用户 undo 栈；该分类不可由公共 RPC 客户端
   设置。
3. **briefcaseId**：对可进入用户 undo 组的命令（`userVisible:true`）
   必填，或由服务端从该 session 已打开的 briefcase/写租约派生；无法派生或
   与认证上下文不一致 → 拒绝（建议码 `feature-op/briefcase-required`），
   不建组、不写 journal、不产生 undo 项。S2-06 `UndoGroupOwnerV1` 的四个
   字段全部必填，不接受缺失 owner。
4. **baseJournalSeq / baseHistory 缺失**：新信封下 `baseHistory` 的
   `schemaVersion`/`revision`/`journalSeq`/`rowsHash` 全部必填；缺任一或
   形状/版本不符 → `feature-op/invalid-base`；base 不可验证（冷开/
   不可用）→ `feature-op/cold-base-unavailable`；与当前 head 不一致 →
   `feature-op/stale-base`。三者都在执行前拒绝，零设计写、零几何写、零
   journal/receipt/undo 组，不推进序号。
5. **与 S2-05 的关系**：S2-05 `HistoryPreviewBaseV1.journalSeq` 必填；
   WP-06 `baseHistory` 复用同一形状/域。S2-05 commit 的
   revision/journalSeq/rowsHash 三重比对与冷 base fail-closed 在
   FeatureOp commit 中按同一规则执行，不新增第二套 base 语义。WP-02 读
   base 的转换/统一见 §2.1；无论来源，服务端只接受
   `FeatureOpBaseHistoryV1`（含 `schemaVersion`）并做同一三重比对。
6. **旧客户端/旧调用**：不带任何命令信封（单 op `FeatureOpCommandV1` 或
   组 `FeatureOpGroupCommandV1`）的 `applyFeatureOp`/`applyFeatureOps`
   只能走 legacy adapter（ADR-MAP-09 §5.4）：服务端可分配关联 ID，但不得
   伪称具备客户端幂等/快照保证；enforce 下旧客户端只读或受限（建议码
   `feature-op/envelope-required`），不得静默执行无信封写。
7. **幂等优先级**（AUD-10）：准入顺序为
   认证/授权与 actor 派生 → 按租户/文档/工作区/actor/session 作用域查询
   `idempotencyKey + payloadHash` 的**已提交 receipt** → 命中则返回原
   receipt（同 opId/groupId/journalSeq/result），**即使 base 已前进也不按
   stale 拒绝、不重放执行** → 未命中才校验 `baseHistory`、写租约与 fencing
   → 受理并分配序号 → 求值/写回。同 key 不同 payload 必须拒绝（建议码
   `feature-op/idempotency-conflict`）；同 key 同 payload 的在途命令加入同一
   在途执行，不新增事务/组/序号/事件。
8. **与 `applySketchEdit` 的共存**：草图和 FeatureOp 共享同一
   CommandJournal/UndoGroup 权威。`SketchEditRequestV2` 的
   `baseJournalSeq` 与 `baseHistory.journalSeq` 同域；`baseRevision`/
   `baseDesignHash` 是该草图行的 per-sketch pin，不替代有序历史 base。
   CCB 需在两种 additive 方案中选一：草图的 `applySketchEdit` 增加可选外层
   命令信封（其 `baseHistory.journalSeq` 必须等于 `baseJournalSeq`），或由
   服务端在同一次受理中合成 command envelope/groupId/receipt。无论选哪种，
   撤销语义只有一套，不形成第二套 base/undo。
9. **多 op 组与组级 digest（R-02）**：`applyFeatureOps` 携带
   `FeatureOpGroupCommandV1` 时，`members` 必须与 `_ops` 等长、同序、
   `opId` 一一对应；组命令自身的 `opId` 是命令 receipt 身份，成员
   `members[i].opId` 是逐 op 身份，二者不得互相替代。组只有一份
   `baseHistory`/`idempotencyKey`，成员不得各带 base。每个成员独立校验
   `members[i].expectedPlanDigest`；组级
   `expectedGroupPlanDigest` 定义为对 canonical JSON（与 planDigest 使用
   同一序列化规则）
   `{schemaVersion: 'feature-op-group-plan/1', members: [{opId, planDigest}, …]}`
   （`_ops` 顺序）的 `sha256:` 摘要。组级 pin 只是成员 digest 的组合，
   服务端必须能对每个成员计划重算验证；**禁止“一个 digest 覆盖整组却
   无法逐成员校验/归因”**。建议用户可见 enforce 下每个成员都携带
   `expectedPlanDigest`，`expectedGroupPlanDigest` 可选且若存在必须匹配；
   任一不匹配 → `feature-op/digest-mismatch`，整组拒绝、零写。空组
   （`_ops.length === 0`）保持 C7 现状 no-op，不生成 receipt/undo 项。
   组级公式、成员必填策略与 §2.4 的 planDigest 方案 A/B 由 CCB/ARB 同一
   记录决定，本文件不断言。

### 2.3 结果、preview 与 receipt DTO（AUD-04/AUD-11/AUD-14）

#### 2.3.1 `FeatureOpResult` 原位扩展；`FeatureOpResultV2` 只是别名

1.91 **扩展现有同名 union**，不迁移返回类型名：

```ts
/** 1.91：既有 union 原位扩展；旧字段逐字保留，新字段 optional。 */
type FeatureOpResult =
  | { ok: true; featureId?: string; sketch?: SketchFeatureOpResultV2;
      opId?: string; groupId?: string; planDigest?: string;
      outputs?: OutputRef[]; affected?: AffectedRowV1[];
      idMap?: FeatureOpIdMapEntryV1[];
      receipt?: FeatureOpReceiptV1;
      warnings?: QueryDiagnostic[];
      diagnostics?: QueryDiagnostic[]; }
  | { ok: false; error: string;
      opId?: string; groupId?: string; planDigest?: string;
      receipt?: FeatureOpReceiptV1;
      diagnostics?: QueryDiagnostic[]; };

/** 扩展后 union 的类型别名；不是第二个 wire 类型。 */
type FeatureOpResultV2 = FeatureOpResult;
```

- 失败分支不携带 `outputs`/`affected`/`idMap`（零 partial result）；
  `receipt` 只用于结构化失败，且必须带 `status`；
- `outputs` 在 commit 成功时才是 canonical `OutputRef[]`；preview 使用
  §2.3.4 的 `PreviewOutputV1`，不得伪造 `FeatureInstanceId`；
- `affected` 只做受影响行摘要，不替代 history tree read；
- 失败不得返回“成功 + 旧 geometry”；不得用 `status=1` 代替 error。

#### 2.3.2 `AffectedRowV1`（AUD-04）

```ts
interface AffectedRowV1 {
  schemaVersion: 'feature-op-affected-row/1';
  action: 'added' | 'updated' | 'removed';
  /** canonical 行种类；所有 AffectedRowV1 必填（含 preview 的 added 行）。 */
  rowKind: HistoryRowType;
  /** Canonical 行身份；updated/removed 与 commit 的 added 必填。 */
  rowId?: RowId;
  /** preview/plan 中的 draft 行身份；added 必填（commit 经 idMap 关联）。 */
  draftKey?: string;
  /**
   * 仅 feature-owned 行必填：rowKind ∈ feature/directEdit/mateConnector/
   * compositePart（或该 canonical 行拥有 outputs）；sketch/plane/variable
   * 等行可省略，不得伪造。present 时必须逐字等于 canonical 行的值。
   */
  featureInstanceId?: FeatureInstanceId;
  /** plan 后的有效状态；removed 行省略。 */
  status?: HistoryRowStatus;
}
```

规则：

- `rowKind` 所有行必填；`rowId` 对 updated/removed 与 commit 的 added 必填，
  preview 的 added 行用 `draftKey` 且不得伪造 canonical `rowId`；commit 的
  added 行同时带 `draftKey`（与 `idMap` 对齐）和 `rowId`。
- `featureInstanceId` **不是所有行的必填身份**：仅 feature-owned 行
  （`feature`/`directEdit`/`mateConnector`/`compositePart`，或拥有 outputs
  的 canonical 行）必填；`sketch`/`plane`/`variable` 等行以 `rowId` 为身份，
  可省略该字段。存在时必须与 canonical 行逐字一致，不得从 `rowId`/
  `draftKey` 反推；preview 的 added 行不得携带尚未分配的
  `featureInstanceId`（commit 由 `idMap` 给出）。
- 不再使用旧 `PreviewResult.affected` 的 `{featureId: string; status: number}`
  形状作为 V2 语义；旧形状只在无信封的 legacy `PreviewResult` 中保留。
- `status` 只允许 canonical 五态
  `active/pending/faulted/suppressed/rollback-clipped`；不得新增状态码。

#### 2.3.3 `FeatureOpIdMapEntryV1`（draftKey → FeatureInstanceId/OutputRef）

```ts
interface FeatureOpIdMapEntryV1 {
  schemaVersion: 'feature-op-id-map-entry/1';
  /** preview/plan 内的 opaque draft 身份；不持久、不跨批次复用。 */
  draftKey: string;
  /** commit 时由服务端分配的持久身份；只有 MS naming service 可分配。 */
  featureInstanceId: FeatureInstanceId;
  /** 该新特征在本次 commit 中的 canonical 输出；每个 output.featureId 必须等于 featureInstanceId。 */
  outputs: OutputRef[];
}
```

- commit 结果 `idMap` 是 preview `draftKey` 到 canonical
  `FeatureInstanceId`/`OutputRef` 的唯一映射；preview 不分配该身份。
- 该模式复用 `SketchFeatureOpResultV2.idMap`（`draftKey → stableId`）的既有
  先例；`draftKey` 不是 `FeatureInstanceId` 的别名。

#### 2.3.4 `PreviewOutputV1`（preview 专用 draft/port 摘要）

```ts
interface PreviewOutputV1 {
  schemaVersion: 'feature-op-preview-output/1';
  /** preview 内 opaque draft 身份；不是 OutputRef，也不得持久化。 */
  draftKey: string;
  /** 仅当输出属于已持久特征时出现；新建特征在 preview 中没有该字段。 */
  featureId?: FeatureInstanceId;
  portId: string;
  kind: BodyKind;
  /** 建议 revision；新建输出在 preview 中不分配持久 revision，故可省略。 */
  previewOutputRevision?: OutputRevision;
}
```

- preview **只返回 plan/ports 摘要**：对新建特征不返回 canonical
  `OutputRef`（`OutputRef.featureId` 必须是已分配的 `FeatureInstanceId`）。
- commit 返回 canonical `OutputRef[]` + `idMap`；客户端按
  `draftKey → featureInstanceId` 关联，不得把 preview 的 draft 形状当作
  可消费 pin。
- preview 输出/affected 不是 history tree 的 current 事实，不触发 rebuild、
  不写 cache、不分配 ID。

#### 2.3.5 Receipt 层级：command receipt vs plan child receipt（AUD-04/AUD-10/AUD-11）

```ts
/** 每张命令一张；字段对齐 ADR-MAP-09 CommandReceipt。 */
interface FeatureOpReceiptV1 {
  schemaVersion: 'feature-op-receipt/1';
  opId: string;
  /** 服务端绑定；一次用户可见命令恰一组。 */
  groupId: string;
  status: 'accepted' | 'committed' | 'rejected' | 'failed' | 'cancelled';
  journalSeq: number;
  /** ADR-MAP-09 SourceToken；绝不是有序历史 revision。 */
  baseRevision: FeatureOpSourceTokenV1;
  resultRevision?: number;
  /** 组级 pin：仅多 op 组出现；按 §2.2 第 9 条对 childOpReceipts 同序 planDigest 组合。 */
  groupPlanDigest?: string;
  physicalTxnRefs: string[];
  childOpReceipts: FeatureOpPlanReceiptV1[];
  affectedFeatureIds: FeatureInstanceId[];
  affectedOutputRefs: OutputRef[];
  diagnostics: QueryDiagnostic[];
  changesetId?: string;
}

/** 每个 FeatureOp/plan 成员一张；preview 返回 status='previewed' 的 plan receipt。 */
interface FeatureOpPlanReceiptV1 {
  schemaVersion: 'feature-op-plan-receipt/1';
  opId: string;
  /** 仅有 canonical plan 时出现；pre-admission 拒绝可为空。 */
  planDigest?: string;
  baseHistory: FeatureOpBaseHistoryV1;
  status: 'previewed' | 'committed' | 'rejected' | 'failed' | 'cancelled';
  summary: FeatureOpPlanSummaryV1;
  warnings: QueryDiagnostic[];
  diagnostics: QueryDiagnostic[];
}

interface FeatureOpPlanSummaryV1 {
  schemaVersion: 'feature-op-plan-summary/1';
  affectedRowCount: number;
  addedRowCount: number;
  removedRowCount: number;
  outputCount: number;
}

/** ADR-MAP-09 SourceToken 的 public wire 镜像；只有服务端可产生。 */
interface FeatureOpSourceTokenV1 {
  changesetId: string;
  journalSeq: number;
  sessionId: string;
  branchId: string;
}
```

层级规则：

- **command receipt 每提交命令一张**：`FeatureOpReceiptV1` 的
  status/journalSeq/physicalTxnRefs/childOpReceipts/affectedFeatureIds/
  affectedOutputRefs/resultRevision/changesetId 与 ADR-MAP-09
  `CommandReceipt` 同义；字段名 `baseRevision` 按 ADR-MAP-09 保持为
  `SourceToken`，不得再用于有序历史 revision。多 op 组的
  `groupPlanDigest?` 必须等于按 §2.2 第 9 条对
  `childOpReceipts[i].planDigest`（同序）算出的值；单 op 省略。
- **plan/child receipt 每个 FeatureOp 成员一张**：per-op `opId` 和
  `planDigest` 的位置是 `childOpReceipts[i].opId`/`.planDigest`（同序对应
  `FeatureOpGroupResult.results[i]`）；组级结果不另造第二套组 receipt。
- 若 `baseHistory` 本身无法解析，则不生成 plan child receipt，只返回
  command receipt/顶层诊断；不得伪造一个带假 base 的 plan receipt。
- preview 只返回 `FeatureOpPlanReceiptV1`（`status:'previewed'`，无
  journalSeq、无 command status），不得冒充 command receipt。
- `FeatureOpReceiptV1` 是唯一的 command receipt；`FeatureOpPlanReceiptV1`
  是唯一的 plan/child receipt；不得再立同名不同义 receipt。

#### 2.3.6 `PreviewResultV2` 与 `previewFeatureOp` 入参

```ts
interface FeatureOpPreviewRequestV1 {
  schemaVersion: 'feature-op-preview-request/1';
  opId: string;
  baseHistory: FeatureOpBaseHistoryV1;
  clientActor?: FeatureOpClientActorHintV1;
}

interface PreviewResultV2 {
  schemaVersion: 'feature-op-preview-result/1';
  ok: boolean;
  error?: string;
  /** canonical plan digest；仅在成功构建 plan 时出现。 */
  planDigest?: string;
  /** 与 commit 同形同义的受影响行；失败时为空数组（零 partial）。 */
  affected: AffectedRowV1[];
  /** draft/port 摘要；对新建特征不是 canonical OutputRef。 */
  outputs: PreviewOutputV1[];
  warnings: QueryDiagnostic[];
  diagnostics: QueryDiagnostic[];
  /** status='previewed' 的 plan receipt；失败时为 rejected/failed plan receipt；base 不可解析时可省略。 */
  receipt?: FeatureOpPlanReceiptV1;
  /** 既有影子几何；仅显示，不是输出权威。 */
  preview?: FeaturePreviewGeometryDto;
  previewError?: string;
}
```

RPC 形状建议（additive）：

```ts
applyFeatureOp(_iModelKey, _op, _sessionId, _partStudioId?, command?: FeatureOpCommandV1): Promise<FeatureOpResult>;
applyFeatureOps(_iModelKey, _ops, _sessionId, _partStudioId?, command?: FeatureOpGroupCommandV1): Promise<FeatureOpGroupResult>;
previewFeatureOp(_iModelKey, _op, _sessionId, _partStudioId?, request?: FeatureOpPreviewRequestV1): Promise<PreviewResult | PreviewResultV2>;

interface FeatureOpGroupResult {
  ok: boolean;
  /** 1.91：扩展后的 union；results[i].opId/planDigest 是 per-op 位置。 */
  results: FeatureOpResult[];
  error?: string;
  /** 1.91 additive：服务端绑定；用户可见组必填。 */
  groupId?: string;
  /** 1.91 additive：组级 command receipt。 */
  receipt?: FeatureOpReceiptV1;
  /** 1.91 additive：组关闭后的 S2-06 canonical undo digest。 */
  undoDigest?: string;
}
```

- 判别方式：携带 `command`/`request` 的调用返回 V2 形状；不带时保留旧
  `FeatureOpResult`/`PreviewResult`/`FeatureOpGroupResult` 语义。RPC 源码可用
  overload 表达 `previewFeatureOp` 的两个返回形状，wire JSON 是 additive。
- preview 仍按单 op：组提交的成员 digest 来自各成员 preview 的
  `FeatureOpPlanReceiptV1.planDigest`，组 digest 按 §2.2 第 9 条公式组合。
  本提案不新增组 preview 方法；若后续新增，必须复用同一构建器与公式。
  commit 组内重算时任何成员 digest 变化（含成员间相互影响）→
  `feature-op/digest-mismatch` 整组拒绝，不得用 preview 值静默覆盖。
- `FeatureOpGroupResult.results` 升级为扩展后的 `FeatureOpResult[]`（即
  `FeatureOpResultV2`），每个元素带自己的 `opId`/`planDigest`；组结果新增
  optional `groupId`/`receipt`/`undoDigest`。不再另立
  `FeatureOpGroupResultV2` 类型名，除非 CCB 明确要求。

### 2.4 Preview=Commit（AUD-04/AUD-05）

**建议**：

1. preview 与 commit 调用同一服务端 validate→plan 构建器；两者对同一被受理
   输入必须返回同一 canonical `planDigest`。单 op commit 在执行前重跑构建器
   并与 `expectedPlanDigest` 比对；多 op 组 commit 逐成员比对
   `members[i].expectedPlanDigest`，并在其存在时比对
   `expectedGroupPlanDigest`（§2.2 第 9 条）；任一不一致 → 拒绝、零写。
2. preview 零副作用：不写设计/几何/cache/ID/OpLog/journal/undo/push/
   协同事件；冷 base fail-closed，不 ensureWarm/写几何；不读取
   last-healthy 冒充 current。预览不产生 receipt 持久化、不推进序号。
3. commit 携带 digest pin：单 op 为 `FeatureOpCommandV1.expectedPlanDigest`；
   多 op 组为 `FeatureOpGroupCommandV1.members[i].expectedPlanDigest`（建议
   用户可见 enforce 下逐成员必填）与可选 `expectedGroupPlanDigest`。缺失时：
   enforce 下若策略要求（用户可见/破坏性操作）→ 拒绝（建议码
   `feature-op/digest-required`）；legacy/system 路径是否允许省略由 CCB
   决定。所有 digest 格式必须是 `^sha256:[0-9a-f]{64}$`。
4. preview/commit 一致性：
   - `planDigest`：同一被受理输入 → 同一值；
   - `affected`：按 `(action, rowKind)` + canonical `rowId`（updated/removed
     与 commit added）或 `draftKey`（preview added）对齐（每条结果已由所属
     plan/op 限定）；preview 的 `draftKey` 在 commit 中由 `idMap` 映射到
     `featureInstanceId`；
   - `warnings/diagnostics`：plan 级诊断码/path 必须一致；仅执行期产生的
     预览几何错误放在 `previewError`，明确标为 execution-only，不参与 plan
     一致性；
   - `outputs`：preview 为 `PreviewOutputV1`（draft），commit 为
     `OutputRef`；差异只允许是身份/revision 分配，必须能由 `idMap` 解释。
5. 失败 receipt：错误码/原因/affected/诊断；已保存特征 rebuild 失败持久为
   canonical fault 行状态，禁止 `ok:true + status=1` 冒充。
6. **planDigest 的 canonical 输入不由本提案单独决定（AUD-05）**：
   - 现行 S2-05 `planDigest` 的实际输入是
     `{schemaVersion, base, intent, rows, order, summary}`，**不含**
     kernel/solver/config pins，且 `summary` 在输入内；intent 词表是
     `insert/delete/reorder/rollback-clip/suppress/unsuppress/set-fault/
     clear-fault/set-pending/clear-pending`。
   - WP-01 建议更宽的输入（含 pins）。两个提案不得各自断言 canonical。
   - 方案 A：**扩展 S2-05**。把 pins/summary/词表调整写入 S2-05 的
     plan schema，bump 其内部 `HISTORY_PREVIEW_PLAN_SCHEMA_VERSION`、
     digest 公式与测试；历史编辑与 FeatureOp 共用一个 digest。
   - 方案 B：**另立 `FeatureOpPlanV1`**。FeatureOp 使用自己的 canonical
     digest 白名单（可含 pins），S2-05 继续只服务历史编辑 plan；两者不得
     互相冒充。FeatureOp 若包装一次历史编辑，必须把内层 S2-05
     `planDigest` 作为 child reference，不得为同一次编辑重算第二个 digest。
   - **推荐：方案 B**。FeatureOp 的 params/refs/ports/pins 不属于 S2-05
     history-edit intent 域，扩展 S2-05 会把两类操作混进一个 schema；但最终
     必须由 CCB/ARB 一次记录白名单（base/rows/intent/params/pins/summary
     取舍、intent 词表、是否 bump S2-05），WP-01 与 WP-06 引用同一记录。
   - `FeatureOpPlanV1` 可保持 evaluator 私有；shared 只冻结 `planDigest`
     的 wire 形状（`sha256:<64 lowercase hex>`）与 preview/commit 结果字段，
     不公开私有 ExecutionPlan 细节（与 WP-01 §2.1 一致）。
   - 组级 `expectedGroupPlanDigest` 只组合成员 planDigest（§2.2 第 9 条），
     不决定成员 digest 的输入白名单；其 canonical 序列化随本决定一并固定。
7. 同一操作只能有一个 canonical digest；在本决定完成前，preview/commit
   只能保证“同一构建器、同一输入 → 同一输出”，不得声称已冻结 canonical
   输入白名单。

### 2.5 Undo Group 与 C7（AUD-10）

**建议**：

- 用户可见 undo 权威 = operation group/CommandJournal；组可含多个
  FeatureOp、多个 native `BriefcaseTxns` 与 EDE indirect writes，但一次
  accept/cancel = 一次 undo。native txn 只是物理通道，不是第二用户 undo。
- **C7 `applyFeatureOps` 与 `FeatureOpGroupResult` 的关系**：
  - 携带 `FeatureOpGroupCommandV1` 时，C7 是**新组的 transport**：一次调用
    受理一个用户命令组，服务端绑定一个 `groupId`、生成一张 command
    receipt 与多个 plan child receipts；组可跨多个 native txn。成员
    `opId` 必须与 `_ops` 同序对应，digest 校验见 §2.2 第 9 条。
  - 不带信封时，C7 保留 v1.86 **legacy adapter** 语义（含“all members
    share one native undo operation”的旧注释）；enforce 下该模式默认 off/
    只读。旧注释不得作为目标组契约。
  - 若 CCB 不接受原位修改 C7 注释/结果，则 C7 明确标记为 legacy adapter，
    另立 additive 新方法承载新组；二者不得同时成为两套组权威。
- S2-06 `UndoGroupV1` 作为组语义参考；本提案更正其字段名：member 为
  `{opId, planDigest, kind, ownerUserId, base, reversible: true,
  receiptIdempotencyKey?}`，不是 `ownerUserId` 之外的 `owner`，也不是
  `receiptKey`。owner 为 `{userId, sessionId, workspaceRef, briefcaseId}`
  （全必填）；每成员 `base` 必须精确等于组 base（`FeatureOpBaseHistoryV1`
  形状），跨 push/re-anchor 的组不允许。
- `groupId` 由服务端受理时绑定；对用户可见命令必填且恰一组；system/内部
  命令使用服务端 `userVisible:false`，不进入用户 undo 栈。重试回显同一组，
  不得以客户端字段决定组。
- 失败/取消零变更、无半成功、无孤儿输出/半写 journal；若补偿无法完成，
  必须记 fatal/fault、阻断后续写与下游消费，禁止 `ok:true` 假成功。
- preview/Final/内部迁移/rebuild 不进用户 undo；undo 恢复 ID/输出/状态；
  undo/redo/rebase 以新事件追加，不重用 journalSeq。
- 幂等（重申 §2.2 第 7 条）：先按 `idempotencyKey + payloadHash` 查已提交
  receipt，命中返回原 receipt；**不以“同 base”作为已提交重试的前置**。
  stale 只阻止第一次执行的过期 base，不阻止合法重试返回原 receipt。

### 2.6 Push/Autosave 边界

- 20s autosave push 不得静默清空可撤销语义；
- 建议 forward-revert 或显式 re-anchor；边界必须在 UI/文档中显式；
- X-15 作为 known-red/例外登记，随 WP-08 关闭；
- 冷开/重开后 journal/undo 状态一致；推送后不得假装 native undo 存活，
  不得把旧事务塞回已封账历史（ADR-MAP-09 §2.6）。

### 2.7 One-undo 默认

- 当前 `SKETCH_V2_OUTPUT_UNDO_GROUP` 保持 off；
- 在 output enforce 的产品启用批次默认 on（DQ-03）；
- 独立翻 on 会制造半启用状态；回滚开关必须保留。

---

## 3. 版本与兼容（AUD-08/AUD-11）

### 3.1 兼容矩阵

握手按 iTwin `RpcInterface.isVersionCompatible(backend, frontend)`：同 major
且 backend minor ≥ frontend minor。因此“旧 backend + 新 web”在 minor 不足时
是**握手失败**，不是“新方法不存在可回退”。

| backend | web | 握手 | 行为 |
|---|---|---|---|
| 1.91 | 1.90 | 通过（1.91 ≥ 1.90） | 旧 `FeatureOp`/`PreviewResult`/`FeatureOpGroupResult` 逐字兼容；1.91 新字段 optional，1.90 web 不识别也不得依赖 |
| 1.91 | 1.91 | 通过 | 三态：命令信封/新方法 default-off（显式 capability 不可用，客户端不得猜）→ shadow → 产品启用；仅启用态提供幂等/stale/undo group 保证 |
| 1.90 | 1.91 | **失败**（1.90 < 1.91） | 客户端必须显式提示升级；不得假设“方法不存在然后回退”；不得静默降级 |
| 1.90 | 1.90 | 通过 | 旧行为逐字不变；无本提案能力 |
| 1.91 backend 能力关闭 | 1.91 web | 通过 | 显式 capability/flag 不可用；legacy 路径保持；不伪造成功 |

### 3.2 1.90 冻结措辞

“1.90 只减不增”是**条件句**：若 DQ-01 按推荐签收，则 1.90.0 进入只减不增；
当前 1.90.0 仍是工作树、CCB 未签字、未发布、未启用。本提案不依赖 DQ-01，
所有新增字段/方法一律按 **1.91** 提案；若 DQ-01 尚未签收，不得把“1.90 只
减不增”写成已生效冻结。

### 3.3 冻结导出集（AUD-11）

本提案新增/复用的 public 类型如下；CCB 冻结时必须逐项登记到
`docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`modeling-contract-freeze.json`
与 `rpc-validator-freeze.json`（本文件不修改这些文件）：

| 类型 | 状态 | 版本载体 | 说明 |
|---|---|---|---|
| `FeatureOpBaseHistoryV1` | 新增 public wire 镜像 / 唯一写 base | `schemaVersion: 'map-history-preview-base/1'` | 与内部 `HistoryPreviewBaseV1` 同形同版本；R-04 修复后 WP-02 `HistoryTreeReadBaseV1` 已含同一 `schemaVersion`，默认按 §2.1 统一形状/别名恒等使用；只有在 CCB 明确保留两个类型名时才使用显式恒等转换。若 CCB 改为直接导出内部类型或让 WP-02 复用本类型，则删除镜像/转换函数，不得两套并存 |
| `FeatureOpSourceTokenV1` | 新增 public wire 镜像 | 由 `FeatureOpReceiptV1.schemaVersion` 承载 | 与 ADR-MAP-09 `SourceToken` 字段集合相同 |
| `FeatureOpCommandV1` | 新增 | `'feature-op-command/1'` | 客户端单 op 命令信封 |
| `FeatureOpGroupCommandV1` | 新增 | `'feature-op-group-command/1'` | 多 op 组命令信封（`applyFeatureOps`）；含 `members` 与可选组级 digest |
| `FeatureOpMemberCommandV1` | 新增（传递类型） | 由 `FeatureOpGroupCommandV1.schemaVersion` 承载 | 组成员逐 op 的 `opId`/`expectedPlanDigest`；不携带独立 base/idempotency |
| `FeatureOpClientActorHintV1` | 新增（public wire 传递类型） | 无独立 `schemaVersion`；由 `FeatureOpCommandV1`/`FeatureOpGroupCommandV1`/`FeatureOpPreviewRequestV1` 的版本承载 | 仅关联提示，不作授权；若 CCB 认为无需独立导出，可内联到命令信封并删除该导出（二选一，不得两套） |
| `FeatureOpPreviewRequestV1` | 新增 | `'feature-op-preview-request/1'` | preview 入参 |
| `PreviewResultV2` | 新增 | `'feature-op-preview-result/1'` | preview 结果 |
| `PreviewOutputV1` | 新增 | `'feature-op-preview-output/1'` | preview draft/port 摘要 |
| `AffectedRowV1` | 新增 | `'feature-op-affected-row/1'` | preview/commit 共用受影响行摘要 |
| `FeatureOpIdMapEntryV1` | 新增 | `'feature-op-id-map-entry/1'` | draftKey → FeatureInstanceId/OutputRef |
| `FeatureOpPlanSummaryV1` | 新增 | `'feature-op-plan-summary/1'` | plan receipt 摘要 |
| `FeatureOpPlanReceiptV1` | 新增 | `'feature-op-plan-receipt/1'` | plan/child receipt |
| `FeatureOpReceiptV1` | 新增 | `'feature-op-receipt/1'` | command receipt |
| `FeatureOpResult`（原位扩展）/`FeatureOpResultV2`（别名） | 扩展已有类型 | 无新必需字段；旧 JSON 逐字兼容 | 不迁移返回类型名 |
| `FeatureOpGroupResult`（原位扩展） | 扩展已有类型 | 新增字段全部 optional | `results` 使用扩展后的 `FeatureOpResult` |
| `PreviewResult`/`FeatureOpResult`（旧形状） | 复用 | 无变化 | 无信封调用的 legacy 返回 |

**base 转换函数（R-04，提案）**：若 CCB 选择“转换型”而非统一型，
`featureOpBaseHistoryFromReadBase(read: HistoryTreeReadBaseV1):
FeatureOpBaseHistoryV1`（§2.1）是唯一合法的读 base → 写 base 桥；它是纯
函数、无 I/O、不重算 `rowsHash`。建议与其 DTO 同模块导出并登记
freeze/bundle；若 CCB 选择统一型则删除该函数，不得两者并存。

复用且已公开的类型：`OutputRef`、`RowId`、`HistoryRowType`、
`HistoryRowStatus`、`FeatureInstanceId`、`BodyKind`、`OutputRevision`、
`QueryDiagnostic`、`SketchFeatureOpResultV2`、`FeaturePreviewGeometryDto`。

服务端内部、不导出（即使出现在本文档也是内部形状，不作为客户端 DTO）：
`FeatureOpActorV1`、`FeatureOpAdmittedCommandV1`。

内部未导出、不得直接出现在 public receipt 的类型：
`HistoryPreviewBaseV1`、`HistoryPreviewPlanV1`、`HistoryPreviewReceiptV1`、
`UndoGroupV1`、`UndoGroupMemberRefV1`、`UndoGroupOwnerV1`。若 CCB 选择导出
其中任一类型（例如直接导出 `HistoryPreviewBaseV1` 代替镜像），必须列入同一
冻结集与精确模块路径；不得同时保留镜像与内部导出两套形状。

---

## 4. 待 CCB/ARB 决定的问题

1. 命令信封是 `applyFeatureOp` 的 optional 第 5 参数、`applyFeatureOpV2`，
   还是其他 additive 包装；`previewFeatureOp` 是否使用独立
   `FeatureOpPreviewRequestV1`；如何避免第二套 DTO。
2. **planDigest 单一权威（AUD-05）**：方案 A（扩展 S2-05）还是方案 B
   （另立 `FeatureOpPlanV1`）；canonical 输入白名单（base/rows/intent/
   params/pins/summary）、intent 词表、S2-05 是否 bump；WP-01 与 WP-06 必须
   引用同一记录。
3. preview 身份方案：`PreviewOutputV1`/`AffectedRowV1` 的 draftKey 形状、
   `FeatureOpIdMapEntryV1` 是否足够；preview 结果类型是否命名
   `PreviewResultV2`；旧 `PreviewResult` 的保留期限。
4. receipt 是否持久化/仅在 journal；command receipt 与 plan child receipt
   的冻结集、审计保留与去重窗口。
5. C7 `applyFeatureOps` 是新组 transport 还是 legacy adapter；旧“one native
   undo”注释是否在 1.91 改写；若保留 C7 legacy，是否新增方法。
6. groupId 的生命周期/所有权/base pin；跨 session/多用户时的语义（当前
   单写者）；system/内部 `userVisible:false` 的边界。
7. `applySketchEdit` 与统一命令信封的 additive 共存方式（外层信封 vs
   服务端合成）。
8. push/autosave 选择 forward-revert 还是 re-anchor；X-15 关闭条件。
9. one-undo 默认时点与回滚开关（DQ-03）；DQ-16 的最终签收。
10. 错误码/诊断词表与 1.91 版本列车；DQ-01 是否按推荐签收（决定 1.90
    “只减不增”是否生效）。
11. **读 base / 写 base 的 wire 统一（R-04）**：统一型（WP-02 读结果
    `base` 直接使用含 `schemaVersion` 的同一形状/别名）还是转换型（保留
    `HistoryTreeReadBaseV1` + 冻结 `featureOpBaseHistoryFromReadBase`）；
    WP-02 §2.2 与该函数必须同批记录，不得两套并存。
12. **多 op 组 digest（R-02）**：`members[i].expectedPlanDigest` 的 enforce
    必填策略、`expectedGroupPlanDigest` 的 canonical 序列化/公式、是否新增
    组 preview 方法；与 §2.4 的 planDigest 方案 A/B 同一记录。

建议的错误码（提案，待 CCB 词表确认；不得与既有
`history/*`/`history-schema/*`/`history-preview/*`/`history-undo/*` 混名）：
`feature-op/envelope-required`、`feature-op/invalid-command`、
`feature-op/invalid-base`、`feature-op/cold-base-unavailable`、
`feature-op/stale-base`、`feature-op/digest-mismatch`、
`feature-op/digest-required`、`feature-op/idempotency-conflict`、
`feature-op/actor-mismatch`、`feature-op/briefcase-required`、
`feature-op/group-binding-failed`、`feature-op/base-mismatch`、
`feature-op/op-id-conflict`、`feature-op/not-authorized`、
`feature-op/lease-required`。

---

## 5. 验收（AF-1 文档级）

- DQ-03/DQ-16 作出决定；S2-05/06 AIRR 获 Owner 批准；
- 命令信封/结果/planDigest/receipt/undo 组/preview V2 契约经 CCB 评审并
  登记；
- 版本/兼容矩阵写入冻结矩阵；`FeatureOpBaseHistoryV1`/
  `FeatureOpSourceTokenV1` 及 §3.3 冻结集逐项登记；
- 与 WP-01 引用同一 planDigest 决定记录；
- WP-02/WP-06 base wire 统一（同一形状/别名或冻结转换函数）与多 op 组
  digest 公式写入同一 CCB/ARB 记录；
- 仍无实现；AF-2 另立开工授权与真栈证据计划。

---

## 6. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 实现、不是 ADR/AIRR 批准、不是
  实现授权或证据。
- 不宣称 FeatureOpCommand/baseHistory/planDigest/receipt/undo group/
  PreviewResultV2 已存在/已批准/已实现。
- 不宣称 preview=commit/one-undo/幂等/push 边界已产品化。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**

---

## 7. 审计响应（2026-12-11）

本节只记录本提案对 `AF-1-CONSISTENCY-AUDIT-2026-12-11.md` 与
`AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md` 的文档级处理状态；
不是审计结论、不是 CCB/ARB 签收、不是冻结。

| 审计项 | 严重度 | 本提案内处理 | 仍待 |
|---|---|---|---|
| AUD-03 `baseRevision`/actor/groupId 同名异义 | blocking | 有序历史 base 改为 `baseHistory {schemaVersion, revision, journalSeq, rowsHash}`，与 ADR-MAP-09 `SourceToken` 和 sketch v2 `SketchRevision` 三者映射见 §2.1；actor 改由服务端派生，客户端仅 `clientActor` 关联；groupId 服务端绑定；briefcaseId 对 undoable 命令必填/可派生；`journalSeq` 必填与 S2-05 同域并 fail-closed（§2.2）；`applySketchEdit` 共存方案见 §2.2 第 8 条 | CCB/ARB 记录单一命名与 actor/groupId 规则 |
| AUD-04 preview 线形不完整/无法返回 canonical `OutputRef` | blocking | 新增 `PreviewResultV2`、`FeatureOpPreviewRequestV1`、`PreviewOutputV1`、`AffectedRowV1`、`FeatureOpIdMapEntryV1`；commit 用 `draftKey → FeatureInstanceId/OutputRef` 映射；定义 `FeatureOpPlanReceiptV1`/`FeatureOpReceiptV1` 层级；`FeatureOpGroupResult.results` 升级为扩展后的 `FeatureOpResult[]`，per-op `opId/planDigest` 位置见 §2.3.5 | CCB 冻结 preview/receipt 形状 |
| AUD-05 planDigest 输入范围分叉 | important | §2.4 第 6 条明确列出 S2-05 现行 digest 输入（不含 pins、含 summary）与 intent 词表；给出方案 A（扩展 S2-05）/方案 B（另立 `FeatureOpPlanV1`）并推荐 B；不在本文件断言 canonical 白名单 | CCB/ARB 单一决定；WP-01/WP-06 同步引用 |
| AUD-08 1.91 兼容矩阵与 1.90 措辞 | important | §3.1 重写为 1.91+1.90 / 1.91+1.91 三态 / 1.90+1.91 握手失败；§3.2 把“1.90 只减不增”改为 DQ-01 条件句 | DQ-01/CCB 签收；1.91 版本列车 |
| AUD-10 C7/S2-06/ADR-MAP-09 未对齐 | important | §2.5 明确 C7 在信封模式下为新组 transport、无信封为 legacy adapter；修正 S2-06 字段名 `ownerUserId`/`receiptIdempotencyKey`；groupId 对用户命令必填且服务端绑定；幂等优先级改为“已提交 receipt 优先于 stale-base”；receipt 层级见 §2.3.5 | CCB 决定 C7 注释/方法策略与组语义 |
| AUD-11 冻结导出集未枚举 | important | §3.3 列出全部新增/复用类型、版本载体、public 镜像与内部类型的边界；receipt 不再引用未导出的 `HistoryPreviewBaseV1`（改用 `FeatureOpBaseHistoryV1` 镜像或显式导出其一） | CCB 登记冻结集与模块路径 |
| AUD-14 命名/格式/版本措辞 | minor | §2.3.1 明确 `FeatureOpResultV2` 是原位扩展的别名；`expectedPlanDigest` 约束 `^sha256:[0-9a-f]{64}$`；`baseHistory.revision/journalSeq` 约束 non-negative safe integer 并与 S2-05 同域（§2.1）；`previewFeatureOp` 返回形状按是否携带 request 判别（§2.3.6） | CCB 复核措辞 |
| **R-02**（AUD-04 残留）`AffectedRowV1` 身份规则与多 op expected digest | important | **已按复核意见修订（文档级）**：`AffectedRowV1` 改为 `rowKind` 全行必填、`rowId` 按 action/阶段必填、`featureInstanceId?` 仅 feature-owned 行（`feature`/`directEdit`/`mateConnector`/`compositePart`）或拥有 outputs 的行必填，`sketch`/`plane`/`variable` 以 `rowId` 为身份；新增 `FeatureOpGroupCommandV1`/`FeatureOpMemberCommandV1`，逐成员 `expectedPlanDigest` 独立校验，组级 `expectedGroupPlanDigest` 定义为成员 `{opId, planDigest}` 的组组合，禁止单一 digest 无法逐成员校验地覆盖多 op（§2.2 第 9 条、§2.3.2、§2.3.6、§2.4） | CCB/ARB 记录组 digest 公式与 enforce 必填策略；与 planDigest 方案 A/B 同批 |
| **R-04**（AUD-06 残留）读 base 与命令 base 不兼容 | important | **已按复核意见修订（文档级）**：§2.1 给出统一型（同一含 `schemaVersion` 的 base 形状/别名）与转换型（`featureOpBaseHistoryFromReadBase` 逐字段恒等映射，唯一新增 `schemaVersion`）二选一；读 base 仅经该桥且经服务端 `revision`/`journalSeq`/`rowsHash` 三重比对后才可提交；§3.3 登记转换函数与冻结边界；§4 列 CCB 决定项 | CCB 选择统一型/转换型；WP-02 §2.2 同批同步 |
| **R-06**（AUD-11 残留）冻结集遗漏与类型未登记 | important | **已按复核意见修订（文档级）**：§3.3 增列 `FeatureOpClientActorHintV1`、`FeatureOpGroupCommandV1`、`FeatureOpMemberCommandV1` 与 base 转换函数；复用类型补 `HistoryRowType`；明确 `FeatureOpActorV1`/`FeatureOpAdmittedCommandV1` 为服务端内部不导出；其余新增类型逐项在表中 | CCB 冻结登记；若选择内联 `clientActor` 则删除该导出 |

本提案状态仍为 **Proposed / Pending**；上述 R-02/R-04/R-06 处理仅为文档级
修订，不代表审计关闭、CCB/ARB 签收或冻结。Gate 不变：**G0 NO-GO、G1 formal
0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
accepted=0；能力账本 full=0。**

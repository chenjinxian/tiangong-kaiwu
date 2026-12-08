# ADR-MAP-17：Q-7 `resolveQuerySpec` 只读 RPC（实现级 ADR）

> 状态：**Owner-acting ARB sign-off 2026-12-08; default-off implementation authorized; shared RPC method landed 2026-12-08; not wired/not released.**
> （Owner 兼任 ARB 签核（非独立 ARB）；默认 off 实现获授权；公共 RPC 暴露/freeze/bundle/paired release 仍由 release owner 把关。）
> （中文：Owner 已于 2026-12-07 批准方向；2026-12-08 落地 shared 方法面 + 严格 parser 复用测试；无 MS handler、未接 backend/web/真栈、未获 release 冻结、未发布。）
> **Owner rulings recorded 2026-12-07; updated design below; implementation remains gated by the listed tests and G-J0.**
> （Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 的 RT-02/RT-07/RT-09；
> 红队 findings 的逐项处置见 §9。本文是 owner-acting（非独立 ARB）签核 + default-off
> 实现授权，仍不是接口冻结/配对发布授权。）
> 日期：2026-12-07
> 决策来源：`AG1-OWNER-DECISIONS-2026-12-07.md` §2（D-2026-12-07-02）Q-7 RPC 面、Q-7 前置、
> GS 拓扑/协议/写回/artifact store、N-4 存储与 schema 版本、Manifest source/hash。
> 关联：ADR-MAP-01/02/03/06/08/09/16、`DECISION-PACKAGE-QUERY-GS-MANIFEST-2026-12-07-DRAFT.md`
> §1（Q-7）、`AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md`、`AIRR-AG1-QUERY-2026-12-06.md`、
> `INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、`docs/contracts/contract-bundle.json`。
> 影响面：`luban-cad/packages/shared` 的 Feature RPC 契约/DTO/测试/导出；私有 backend 的 MS
> 只读 resolver/RPC handler（仅类别级）；`apps/web` Part Studio 只读选择/预检消费。
> **本 ADR 只使用公开、脱敏事实；不含私有仓路径、源码、密钥、token 或 native 构建证据。**
>
> 现行状态不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release；
> Legal 保持 blocked；ACIS 仅 Modeler + Polyhedra；TrueForm/绳墨仍未接入/未切换。**
>
> **2026-12-08 shared 实现状态（Q7-A 切片）**：唯一方法
> `resolveQuerySpec(iModelKey, request: QueryResolveRequestV2, sessionId: string)` 已加入
> `LubanFeatureRpcInterface`；`interfaceVersion` 仍 **1.89.0**（同一版本列车，不二次 bump）。
> 复用 `src/modeling/query-resolve.ts` 的既有 DTO/严格 parser，无第二 Query DTO；无 MS
> handler、无 backend/web 接线、无 resolver/配额实现。shared 测试 **50 files/1717 tests PASS**
> （含 `src/rpc/query-resolve-rpc.test.ts` 14 cases）；Feature RPC sourceHash
> `sha256:64103460…`、contract-freeze manifest 文件 `e3991383…`、modeling freeze 未回归
> `sha256:9d0ed436…`、validator freeze `sha256:f11adf21…` 不变、契约 bundle `a0d86210…`
> （工作树 dirty；`--mode ci` PASS、`--mode release` 预期 FAIL）。G-J0、handler、真栈、
> release 冻结/发布均未完成。

---

## 1. 决策摘要

| 项 | 决定 |
|---|---|
| RPC 面 | **Q7-A**：在现有 `LubanFeatureRpcInterface` 上新增**恰好一个 additive 只读方法** `resolveQuerySpec`。 |
| 新增方法数 | **1**。不新增写方法、不新增第二接口、不改变现有方法签名/返回类型。 |
| DTO | 复用 `QuerySpecV2`、`PersistedRefScope`、`SnapshotToken`、`ConfigContext`、`QueryResolutionV2`、`ResolvedAnchorBindingV2`、`ResolvedOutputAnchorBindingV2`、`QueryDiagnostic`；只新增请求/响应**信封**（含 §3.3.1 token handshake 信封）与 limits/error-code 类型，不定义第二套 QuerySpec/Ref/Resolution DTO。 |
| preview/compile | preview 是同一 resolver 的 `previewOnly` 零写调用；compile 是 shared 纯函数流水线，不新增 RPC、不新增 plan DTO。commit 必须在 FeatureOp 写事务内重新解析，禁止复用 Q-7 结果。 |
| 原子性 | 全有或全无：一个请求一个 QuerySpec；任一 anchor 失败即整体 stale/ambiguous/unsupported/blocked；不返回可拼接的 partial refs。 |
| 前置门 | **最小持久 journal/sourceToken/historyPosition 权威**必须先就绪（G-J0）；不得用合成/内存 token。 |
| journal 权威 | **ADR-MAP-09 `CommandJournal` 是唯一持久 journal/undo/序号权威**；Q-7 `sourceToken.journalSeq` 读取同一序列；sketch `OpLogEntry` 只是其投影/消费者（D-2026-12-07-06 RT-02）；不存在第二 high-water。 |
| token 绑定 | token 由 MS 签发并绑定 **document/workspace/tenant**；跨文档/跨租户一律拒绝。AG1 仅支持 **`changesetId` pin**；`namedVersionId`/`changesetIndex` **显式不在本批范围**（D-2026-12-07-06 RT-07/RT-09）。 |
| historyPosition | 必须与 `sourceToken` 属于**同一 pinned revision** 的有序历史位置；token/position 任一不匹配即拒绝。undo/redo/reorder/push/rebase/copy/fork 语义见 §3.3 规则 6。 |
| token 获取 | MS 通过 **session handshake**（§3.3.1 `QuerySourceTokenRequestV2/ResponseV2`）签发；不新增第二 RPC 方法、不使用合成 token。 |
| MS/GS | Q-7 只解析 MS 文档锚点；op-local/mixed 返回 `unsupported(op-local-domain)`；GS 不在调用链内、不回调。 |
| 版本 | `LubanFeatureRpcInterface` **1.89.0**：sketch v2 公共契约（D-2026-12-08-06 / ADR-MAP-21 §10）先行打开，Q-7 `resolveQuerySpec` 作为**同一 1.89.0 列车**成员于 2026-12-08 落地，不另起版本号、不二次 bump。 |
| ADR-MAP-16 | 显式修订其 §2.4“不新增 `resolveQuerySpec` / 不新增任何 RPC 方法”的非目标，仅对 Q7-A 单方法开例外；其余非目标不变。 |
| 状态 | shared RPC 方法面已实现（default-off）；本文不构成接口冻结、MS handler/接线完成、release 或 Gate 证据。 |

> **不宣称**：shared 方法面已落地不等于 handler/接线/冻结/发布；不宣称 Q-4 数值上限已批准；
> 不宣称 Q-7 关闭任何 Gate/Stage/release。

---

## 2. 背景与当前事实（source-verified 2026-12-07）

1. **现有 Feature RPC**：
   - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` 的
     `LubanFeatureRpcInterface.interfaceVersion = "1.88.0"`。
   - 只有单子实体解析方法 `resolveFaceRef` / `resolveEdgeRef`；**没有** QuerySpec 级解析方法。
   - 参数化写仍只走 `applyFeatureOp` / `applyFeatureOps`（P0-05）。
2. **shared Query v2 契约已存在**（`luban-cad/packages/shared/src/modeling/query-v2.ts`）：
   - `QuerySpecV2 { queryVersion: 2; query: QuerySpecV2Node }`；17 种节点；每节点必须携带
     `version: 1` + canonical `nodeId`（`^qnd_[0-9a-f]{32}$`）。
   - `PersistedRefScope { documentRef, workspaceRef, versionRef, configContext }`（fully pinned）。
   - `ResolvedAnchorBindingV2 { queryHash, nodeId, refs, diagnostics }`；
     `ResolvedOutputAnchorBindingV2 { queryHash, nodeId, outputRef, diagnostics }`。
   - `QueryResolutionV2` 四态：`resolved`（refs/outputRefs/queryHashRoot/resolutionDigest/
     cardinality?）、`stale`（reason missing|revision|deleted|legacy）、`ambiguous`
     （reason multipleMatches + 全部 candidates）、`unsupported`（reason）。
   - 纯函数：`parseQuerySpecV2`、`queryHashForV2`、`querySubtreeHashV2`、
     `classifyQueryDomainV2`、`queryDomainSupportV2`、`validateResolvedAnchorBindingsV2`、
     `computeQueryResolutionDigestV2`、`parseQueryResolutionV2`。
   - **没有** `compileQuerySpec` 命名函数、没有 preview API；`preview:` 前缀不是合法
     `QueryNodeIdV2`，会被 `parseQueryNodeIdV2` 拒绝。
3. **journal/sourceToken 契约已存在但只是 shared 参考实现**：
   - `modeling/gs-protocol.ts`：`SourceToken`/`SnapshotToken` 四字段
     `{changesetId, journalSeq, sessionId, branchId}`；`parseSourceToken` 严格；
     `compareSourceTokens` 只在同 epoch 比较 `journalSeq`，跨 epoch 用 changeset 祖先 +
     branch fencing。
   - `modeling/command.ts`：`CommandEnvelope`、`CommandReceipt`、`JournalEvent`、
     `JournalFeatureRecord`、`IdempotencyRecord`、`CommandJournal`；文件头明确它是
     **pure, deterministic, in-memory reference coordinator**，没有 backend/BIS/RPC 接线。
   - **缺的是持久权威**：MS 还没有把 journal head/event/idempotency 持久化并暴露只读
     token 校验；`historyPosition` 也还没有可查询的持久权威。此缺口就是 G-J0。
4. **Q-7 当前状态**：`AG1-B0-QUERY` 中 Q-7 仍是 B1 实施门；ADR-MAP-16（DRAFT）§2.4 把
   “不新增 `resolveQuerySpec`”列为**未批准非目标**。Owner 2026-12-07 已批准 Q7-A 方向，
   并要求新立 Q-7 ADR + 显式修订 ADR-MAP-16 非目标 + 成对发布 + freeze/bundle。
5. **GS 边界**：ADR-MAP-02 已 Owner 批准；Q-7 不调用 GS；GS 的 op-local QueryEngine 不在
   本 ADR 范围。GS 协议现状与 v1/v2 绑定的缺口见 ADR-MAP-19。

---

## 3. 决策

### 3.1 Q7-A：单一 additive 只读方法

在 `LubanFeatureRpcInterface` 上新增：

```ts
public async resolveQuerySpec(
  _iModelKey: string,
  _request: QueryResolveRequestV2,
  _sessionId: string,
): Promise<QueryResolveResponseV2> { return this.forward(arguments); }
```

约束：

1. **只读**：方法不获取写租约、不写 BIS/EC、不写 cache、不写 journal、不建 OpLog、不分配
   持久 ID、不建 `TopologyBinding`、不物化 artifact、不推进 undo。
2. **不新增其他方法**：本 ADR 只授权 `resolveQuerySpec` 一个方法；不授权 `resolveQuerySpecBatch`、
   `compileQuerySpec`、`previewQuerySpec`、`resolveSelection`、任何写方法或第二接口。
3. **第三参是 `sessionId`（Q7-P1 本切片裁决）**：`partStudioId` 不再作为 Q-7 参数；Q-7 的
   canonical scope 恒为 `request.scope.workspaceRef`（AG1 仅 partStudio + `changesetId` pin）。
   `sessionId` 是必填的认证会话绑定：MS 必须校验它与 `request.sourceToken`/服务端 session
   权威一致，不一致 -> blocked `query/invalid-source-token`（不泄露对方身份）。本切片不接受
   第二个 scope 参数或第二套 scope DTO；若未来需要 legacy scope 提示，必须 additive 修订并另立
   决定。
4. **旧客户端不受影响**：旧 web 不会调用新方法；1.89 backend 可服务 1.88 web（见 §3.10）。

### 3.2 对 ADR-MAP-16 §2.4 非目标的显式修订

ADR-MAP-16（DRAFT）§2.4 现含：

> - **不新增 `resolveQuerySpec`**：Q-7 未批准；本 ADR 不提供该 RPC 或任何查询解析方法。
> - 不新增/删除任何 RPC 方法，不改现有方法签名/返回类型/必填性。

本 ADR 对其作**唯一、狭窄的修订**：

> ADR-MAP-16 §2.4 的“no new methods / 不新增 `resolveQuerySpec`”非目标，**仅**由 Q7-A 的
> 单一 additive 只读方法 `resolveQuerySpec` 替代。除该一个方法外，ADR-MAP-16 的其他非目标
> 全部保留：不新增写方法、不新增第二接口、不改变现有方法签名/返回类型/必填性、不定义第二套
> Feature DTO、不做第二次查询语义。该修订不改变 ADR-MAP-16 的 DRAFT/未签状态；若 ADR-MAP-16
> 未来被批准，必须把本例外写入其正文，不得把本 ADR 当作 ADR-MAP-16 的批准记录。

该修订引用 Owner 决策 `D-2026-12-07-02` 的“Q-7 RPC 面 = Q7-A”与“必须新立 Q-7 ADR，并显式
修订 ADR-MAP-16 的‘不新增方法’非目标”。除此之外，本 ADR 不修改 ADR-MAP-16 的任何字段形状。

### 3.3 请求 DTO（精确形状提案）

> 位置：提议新增 `luban-cad/packages/shared/src/modeling/query-resolve.ts`（最终文件位置由
> 实现评审定；不得复制 `query-v2.ts` 的 spec/ref/resolution 类型）。以下字段形状是**契约提案**；
> 未标 pending 的字段必须按此实现，标 pending 的须在实现评审中定稿。

```ts
import type { ConfigContext } from "./identity.js";
import type { PersistedRefScope } from "./identity-v2.js";
import type { QueryDiagnostic, SnapshotToken } from "./query.js"; // SnapshotToken 与 gs-protocol SourceToken 同形
import type {
  QueryResolutionV2,
  QuerySpecV2,
  QueryV2ContractErrorCode,
  ResolvedAnchorBindingV2,
  ResolvedOutputAnchorBindingV2,
} from "./query-v2.js";

/** 请求级上限建议；服务端只能 clamp（收紧），不得放宽。数值待 Owner Q-4/S-4/AT-12。 */
export interface QueryResolveLimitsV2 {
  readonly maxDepth?: number;
  readonly maxNodes?: number;
  readonly maxLiteralRefs?: number;
  readonly maxOperandArity?: number;
  readonly maxResults?: number;
  readonly deadlineMs?: number;
}

/** 服务端实际生效的上限；所有字段必填（数值为本次调用真实生效值）。 */
export interface QueryResolveLimitsAppliedV2 {
  readonly maxDepth: number;
  readonly maxNodes: number;
  readonly maxLiteralRefs: number;
  readonly maxOperandArity: number;
  readonly maxResults: number;
  readonly deadlineMs: number;
}

export interface QueryResolveRequestV2 {
  readonly requestVersion: 2;
  /** fully pinned；禁止 head fallback；AG1 只支持同文档/当前 workspace。 */
  readonly scope: PersistedRefScope;
  readonly spec: QuerySpecV2;
  /** 真实持久 token；仅由 MS §3.3.1 handshake 签发并绑定 document/workspace/tenant；不得合成。 */
  readonly sourceToken: SnapshotToken;
  /** 必须与 scope.configContext canonical 相等。 */
  readonly config: ConfigContext;
  /** 与 sourceToken 同一 pinned revision 的有序历史位置；非负整数；只读；不匹配即拒绝。 */
  readonly historyPosition: number;
  readonly readConsistency: "mvccPinned" | "recheckAndRetry";
  /** 只作审计/调用意图提示；两者都是只读，不改变语义。 */
  readonly purpose: "preflight" | "selection";
  /** true = 零写预检；结果不得持久化/不得作为 commit 事实。 */
  readonly previewOnly?: boolean;
  /** 客户端建议；服务端 clamp。 */
  readonly limits?: QueryResolveLimitsV2;
}
```

硬规则：

1. **strict own-data**：未知 key、accessor、继承属性、非 plain、函数、kernel handle、
   ECInstanceId、屏幕坐标/行号、原型污染键一律拒绝；不得静默 strip（P0-07）。
2. `requestVersion` 必须为 `2`；`spec.queryVersion` 必须为 `2`；未知高版本 fail-closed。
3. `scope` 必须完整；`scope.versionRef` 必须是 pinned；`scope.workspaceRef.kind` 必须是
   `partStudio`（AG1 同文档范围）。
4. `config` 必须与 `scope.configContext` equal；不相等 -> blocked `query/scope-mismatch`。
5. **同一文档/workspace/tenant + changesetId pin**：`sourceToken` 必须由 §3.3.1 handshake 签发
   并通过 G-J0 持久 token 权威校验；token 绑定的 document/workspace/tenant 必须与 `scope`
   完全一致，跨文档/跨租户 -> blocked `query/invalid-source-token`。AG1 只支持
   `scope.versionRef.kind="pinned"` 且 `changesetId === sourceToken.changesetId`；
   `namedVersionId`/`changesetIndex` pin 不在本批，出现即 `query/unsupported-version-pin`
   （MS 不得自行解析 named version/index 冒充 changesetId）。
6. **historyPosition 与 token 同 revision**：`historyPosition` 是 **same pinned revision** 内
   有序历史的位置（ADR-MAP-08 ordered history；0 = 空历史，0-based、密集），不是可变 head
   数组下标、不是 document 全局计数。必须满足
   `historyPosition ∈ [0, historyLengthAt(token)]` 且 token/position 属于同一 revision；
   任一不匹配 -> blocked `query/history-position-mismatch`；不得跨 revision 组合。
   token 信封中的 `historyPosition` 是签发时读数；请求可传同一 pinned revision 内的
   消费方位置（位置在该 revision 内不可变），但不得跨 revision。
   行为：
   - **undo/redo**：不重写历史；用户 undo/redo 由 `BriefcaseTxns`/标准工具产生新的
     committed revision（ADR-MAP-09 追加事件）；旧 token + 旧 position 只对旧 pinned
     revision 只读有效；新 token 使用新 revision 的位置；跨 revision 组合拒绝。
   - **reorder**：产生新 revision/新 order；旧 token 仍 pin 旧 revision；新 token + 旧
     position 按**位置**解释（不按身份重绑）；跨 revision 组合拒绝。
   - **push**：新 changeset epoch；旧 token 只对旧 changeset 只读；当前 workspace 必须重新
     握手；epoch 间只用 ancestry/fencing，不比较裸 `journalSeq`。
   - **rebase**：pre-rebase revision 为历史；必须重新握手；旧 token + post-rebase position
     拒绝。
   - **copy/fork**：新 `documentToken`；token 不跟随复制/分叉；必须重新握手；跨文档拒绝。
   - **Query Variable**：未知名称 -> `stale(missing)`；前向引用/循环 -> `unsupported`
     （reason `variable-forward`/`variable-cycle`；历史行权威未落地前统一
     `unsupported(variable-not-ready)`）；同一位置多个可见行 -> `ambiguous(multipleMatches)`；
     不新增 stale reason。Query Variable 历史行依赖 WP-06B/AG4；未落地前 Q-7 对该类节点
     fail-closed 返回 `unsupported`，不得用合成行。
7. **不采用 `clientCaps` bag**：capability 由 RPC `interfaceVersion` 握手 + `spec.queryVersion`
   门控。若未来需要 per-request caps，必须 additive 增加并另立 ADR；不得在本切片偷渡。
8. **不采用 `preview:` nodeId**：见 §3.5。

### 3.3.1 Token 获取：MS 签发的 session handshake

> Owner 裁决：Q-7 不得用合成 token；token 必须真实、持久、绑定 document/workspace/tenant，
> 且 AG1 只支持 `changesetId` pin（D-2026-12-07-06 RT-07/RT-09）。**这不是第二个 RPC 方法**；
> Q7-A 的“恰好一个新增方法”约束不变。

**合同形状（提议；最终 carrier 由 Q-01 实现评审定，但不得变成第二套 token/scope DTO）**：

```ts
import type { ConfigContext, DocumentRef, VersionRef } from "./identity.js";
import type { PersistedWorkspaceRef, PersistedRefScope } from "./identity-v2.js";
import type { QueryDiagnostic, SnapshotToken } from "./query.js";

/** Session handshake request. Read-only; never advances journalSeq. */
export interface QuerySourceTokenRequestV2 {
  readonly requestVersion: 2;
  /** 必须 fully pinned；AG1 要求 versionRef.kind="pinned" + changesetId。 */
  readonly scope: PersistedRefScope;
  readonly purpose: "query-resolve" | "selection";
}

/** MS-minted token envelope. `sourceToken` 是 journal/epoch 序号；其余字段是绑定。 */
export interface QuerySourceTokenV2 {
  readonly tokenVersion: 2;
  readonly sourceToken: SnapshotToken;
  /** 签发时、同一 pinned revision 的有序历史位置。 */
  readonly historyPosition: number;
  readonly documentRef: DocumentRef;
  readonly workspaceRef: PersistedWorkspaceRef;
  readonly tenantId: string;
  readonly versionRef: VersionRef;
  readonly configContext: ConfigContext;
  readonly mintedBy: "modeling-server";
  readonly issuedAt: string;
}

export interface QuerySourceTokenResponseV2 {
  readonly responseVersion: 2;
  readonly status: "issued" | "blocked";
  readonly token?: QuerySourceTokenV2;
  readonly code?:
    | "query/invalid-source-token"
    | "query/not-authorized"
    | "query/read-consistency-unavailable";
  readonly diagnostics?: readonly QueryDiagnostic[];
}
```

**硬规则**：

1. **唯一签发者 = MS**。token 由 MS 的持久 CommandJournal/写租约/会话身份生成；web/GS/
   客户端不得铸造、扩写或重签 token。
2. **绑定**：响应中的 `documentRef/workspaceRef/tenantId/versionRef/configContext` 必须与
   `scope` 及当前认证会话一致；Q-7 收到 token 后必须重新校验这些绑定。跨文档/跨
   workspace/跨租户 -> `query/invalid-source-token`（不泄露对方身份）。
3. **版本 pin**：AG1 只接受 `versionRef.kind="pinned"` 且 `changesetId` 非空并与
   `sourceToken.changesetId` 相等。`namedVersionId`/`changesetIndex` pin -> 稳定码
   `query/unsupported-version-pin`；MS 不得自行解析 named version/index 冒充 changesetId。
4. **carrier**：AG1 采用现有认证的 BriefcaseConnection/会话 **handshake**（request/response
   DTO 如上）；**不得新增第二个 RPC 方法**。若实现评审证明 handshake 不可用，
   ADR-MAP-16 R2 能力门下的 additive 只读字段只能作为备选且需 ARB 记录；不得静默切换。
   握手/读取本身零写、不得推进 journalSeq、不得签发未 pin 的 head token。
5. **刷新**：push/rebase/新 changeset epoch 后旧 token 只对其 pinned changeset 只读有效；
   web 必须重新握手取新 token。不得把旧 token 自动改写为新 epoch 的 token。
6. **audit**：签发/拒绝记录 actor/session/document/workspace/tenant/结果码，不含
   token/密钥/PII。

### 3.4 响应 DTO（精确形状提案）

```ts
export type QueryResolveErrorCode =
  | QueryV2ContractErrorCode
  | "query/invalid-request"
  | "query/missing-scope"
  | "query/scope-mismatch"
  | "query/invalid-source-token"
  | "query/unsupported-version-pin"
  | "query/history-position-mismatch"
  | "query/forbidden-fallback"
  | "query/limit-exceeded"
  | "query/rate-limited"
  | "query/backpressure"
  | "query/timeout"
  | "query/payload-too-large"
  | "query/read-consistency-unavailable"
  | "query/not-authorized"
  | "query/internal";

/** 解析结果信封：status 必须等于 resolution.status；不是第二套 Resolution DTO。 */
export interface QueryResolveOutcomeV2 {
  readonly responseVersion: 2;
  readonly status: "resolved" | "stale" | "ambiguous" | "unsupported";
  readonly resolution: QueryResolutionV2;
  /** 仅 status="resolved" 时必填；每个 MS 锚点恰好一条；失败态不得携带 partial bindings。 */
  readonly anchorBindings?: readonly ResolvedAnchorBindingV2[];
  /** 仅 status="resolved" 时可选。 */
  readonly outputAnchorBindings?: readonly ResolvedOutputAnchorBindingV2[];
  /** 本次实际使用的 token（recheckAndRetry 可能是重试后的 token）。 */
  readonly sourceToken: SnapshotToken;
  readonly historyPosition: number;
  readonly readConsistency: "mvccPinned" | "recheckAndRetry";
  readonly resolverVersion: string;
  readonly queryVersion: 2;
  readonly previewOnly: boolean;
  readonly limitsApplied: QueryResolveLimitsAppliedV2;
}

/** 请求级失败：不是 QueryResolutionV2 的一个新状态。 */
export interface QueryResolveBlockedV2 {
  readonly responseVersion: 2;
  readonly status: "blocked";
  readonly code: QueryResolveErrorCode;
  readonly diagnostics: readonly QueryDiagnostic[];
  readonly sourceToken?: SnapshotToken; // 仅在成功解析 token 后回显
  readonly historyPosition?: number;
  readonly limitsApplied?: QueryResolveLimitsAppliedV2;
}

export type QueryResolveResponseV2 = QueryResolveOutcomeV2 | QueryResolveBlockedV2;
```

关键规则：

1. **四态仍是唯一 resolution 语义**：`status` 是信封字段，必须与 `resolution.status` 完全一致；
   parser 必须拒绝不一致。**不得**给 `QueryResolutionV2` 增加 `blocked` 分支（会破坏现有
   穷举消费者）。
2. **`refs`/`outputRefs` 只在 `resolution` 内**：它们是 compiled 投影，不是设计事实；调用方
   不得把 `resolution.refs` 当作持久选择或 stale fallback。
3. **`anchorBindings` 只允许在 resolved 时出现**：失败态返回空/缺失，不返回部分 bindings，
   避免调用方拼装半成功结果。resolved 时每个 MS 锚点恰好一条；output 锚点走
   `outputAnchorBindings`。
4. **`resolutionDigest` 由 shared `computeQueryResolutionDigestV2` 计算**：覆盖 queryHash 全集 +
   anchor bindings + output anchor bindings；Q-7 不得自造 digest 算法。
5. **响应不返回 `CompiledQueryV2`**：`CompiledQueryV2` 是 N-4 的 cache/wire 类型，不是 Q-7
   响应类型。Q-7 只返回 `QueryResolutionV2` + bindings；若调用方需要 cache，必须走独立的
   MS cache 路径（N-4），Q-7 本身零写。
6. **`previewOnly` 回显**：调用方必须检查；true 时不得持久化/写入 params/cache。
7. **`limitsApplied` 必填**：记录服务端实际生效值；不得只回显请求值。
8. **`resolverVersion`**：非空、稳定、由 MS 拥有；resolver 语义变化必须 bump，并进入 N-4
   cache 校验键；初始字符串值属实现评审项（Q7-P2），本文不冻结具体值。

### 3.5 preview / compile 语义

1. **compile 是 shared 纯函数流水线，不是新 RPC**：
   `parseQuerySpecV2` → `queryHashForV2`/`querySubtreeHashV2` → `classifyQueryDomainV2` →
   `queryDomainSupportV2` → MS resolver 产生 bindings → `validateResolvedAnchorBindingsV2` →
   `computeQueryResolutionDigestV2` → `parseQueryResolutionV2`。
   本 ADR 不新增 `compileQuerySpec` 公共函数名；若实现需要一个内部 helper，它必须是 shared
   纯函数且不改变上述语义。
2. **preview 与 commit 共用同一 resolver/validate/digest 路径**；preview 只是
   `previewOnly: true` 的零写调用。
3. **`preview:` nodeId 不在本切片**：当前 `QueryNodeIdV2` 只接受 `^qnd_[0-9a-f]{32}$`；
   决策包草案中的 `preview:` nodeId 示例与现有 parser 不兼容，**Q-7 v1 明确拒绝**
   （blocked `query/invalid-node-id`）。`previewOnly` 只表示“零写/不得持久化”，不改变
   QuerySpec 形状。若未来需要 preview-only node 形式，必须 additive 修订 parser + 新 ADR；
   不得在 MS 内部发明第二套 nodeId。
4. **commit 路径**：`applyFeatureOp`/`applyFeatureOps` 必须在写事务内重新 parse/compile/resolve
   并重查 `sourceToken`/scope/config/historyPosition；**禁止**“调用 Q-7 然后把结果直接写回”。
   Q-7 结果不得作为 commit 的 stale fallback。
5. **plan 不持久化**：Q-7 不返回可持久化的 plan/planId；bindings/digest 只作本次响应/调用方
   显示与后续 FeatureOp 重解析的对照，不是设计事实。
6. **purpose 不改变语义**：`preflight` 与 `selection` 都是只读；不得因 purpose 不同而返回不同
   解析结果或允许写。

### 3.6 零写与全有或全无

1. **零写**：Q-7 在任何路径（成功/失败/preview/preflight）都不得：
   写 BIS/EC、写 `params`/`SketchDesign`/`VariableRow`、写 `LubanCAD.Cache`、
   写 `EvalReceipt`、写 journal/OpLog、建 undo group、推进 `journalSeq`、
   分配 persistent ID/`TopologyBinding`、物化 artifact、发协同/EDE 事件。
2. **允许的副作用仅限**：进程内只读缓存（不得跨请求复用为事实）、限流/审计计数（不得推进
   journal head、不得产生用户可见事件）、结构化日志（不含 token/路径/PII）。
3. **全有或全无**：一个请求只回答一个 QuerySpec。任一 anchor 缺失/重复/hash 不符/超限/
   跨域 -> 整体失败态，不返回可拼接的 partial `refs`/`bindings`。`ambiguous` 必须返回全部
   candidates（shared 语义；单个 candidate 非法），绝不取 first/截断。
4. **失败零缓存**：失败不得改变 cache/receipt/journal；慢响应不得覆盖更新的会话状态。
5. **重试幂等**：同一请求重试不得新增写/序号/事件；只读结果可重复计算，digest 必须稳定。

### 3.7 MS / GS / shared / web 所有权

| 角色 | 职责 | 禁止 |
|---|---|---|
| MS（modeling-server） | 文档锚点解析、preflight、ACL/scope、持久 token 校验、historyPosition 可见性、bindings/digest、limits、响应组装 | 不解析 op-local；不调用 GS；不把 Q-7 结果当写回依据；不隐式 rebuild |
| GeometryService | **不在 Q-7 调用链**；只在 `EvalRequest` 内按 `resolvedAnchorBindings` 求值 op-local | 不回调 MS；不持 briefcase；不暴露公共 RPC；不分配持久 ID |
| 专用 Slvs worker | 草图求解；与 Q-7 无关 | 不并入 GS 通用 worker；不处理文档锚点 |
| shared | 纯解析/校验/hash/digest/domain 分类；DTO 契约 | 不执行 I/O；不建第二套 runtime；不静默 strip |
| web | 选择/预检只读消费；显示 diagnostics | 不持久化 preview；不自行传播/枚举后写 params；不把 Q-7 当 commit |

**op-local/mixed**：`classifyQueryDomainV2` 判定为 `opLocal` 或 `mixed` 时，Q-7 返回
`unsupported`，diagnostic code `query/op-local-domain`；不得回调 GS、不得假装已支持。
AG1/AG2 只支持 documentAnchor；AG3 才实现 GS op-local（ADR-MAP-19）。

### 3.8 ACL、scope、安全与复杂度上限

**scope/ACL**：

1. 读路径沿用文档/workspace 读 ACL；Q-7 本身不需要写租约，但**不得**因读通过而让后续
   FeatureOp 跳过写租约/ACL/fencing 重查。
2. `scope` 必须 fully pinned；禁止 head fallback、禁止无 scope 的跨文档引用；AG1 只同文档/
   当前 workspace；跨文档 N-5 不在本 ADR。
3. `partStudioId`（若提供）必须与 `scope.workspaceRef` 一致；否则 blocked `query/scope-mismatch`。
4. `sourceToken` 必须真实持久并与 `scope` 的 document/workspace/tenant 一致；
   `journalSeq` 不得超前于 **ADR-MAP-09 CommandJournal** head；跨文档/跨租户/伪造/超前 ->
   blocked `query/invalid-source-token`。
5. `historyPosition` 必须与 `sourceToken` 同一 pinned revision 且在合法范围；
   token/position 跨 revision、前向/越界 -> blocked `query/history-position-mismatch`。
6. `readConsistency` 必须显式：
   - `mvccPinned`：按请求 token 读固定快照；快照不可用 -> `query/read-consistency-unavailable`
     或 `stale(revision)`；不得静默改读 head。
   - `recheckAndRetry`：允许一次重读；重读后 token 变化则在响应中回显新 token；仍不可用 ->
     blocked/stale；不得部分混合两个 token 的结果。
7. 错误/诊断必须 locale-neutral；不得返回 first/截断/area/index/nearest/bbox/head；不得输出
   私有路径、token、密钥、PII。

**复杂度/上限**（Q-4 仍未关闭；数值必须由 Owner + S-4/AT-12 书面批准）：

| 限制 | 行为 |
|---|---|
| QuerySpec 深度 | 服务端上限；超限 `query/limit-exceeded` |
| 节点数 | 服务端上限；超限同上 |
| literal refs 数 | 服务端上限；超限同上 |
| union/intersect 元数 | 服务端上限；超限同上 |
| 结果集大小 | 服务端上限；`max=null` 不等于无上限；超限拒绝，不截断 |
| 单次解析时间 | 服务端 deadline；超时 `query/timeout`；不部分返回 |
| 响应 payload | 服务端上限；超限 `query/payload-too-large`，不截断 |
| 速率/并发 | 独立于 HTTP RPC 与 solver 队列的配额；`query/rate-limited`/`query/backpressure` |

- 请求 `limits` 只能**收紧**；服务端必须 clamp，不得放宽；响应记录 `limitsApplied`。
- **配额维度（RT-25）**：per user / per tenant / per document/workspace / per pool；
  键使用稳定主体 ID（不含 token）；默认保守值，具体数值待 Q-4/S-4/AT-12 Owner 批准；
  审计记录 key/结果/耗时，不含 PII。
- 未获 Owner 数值批准前：使用实现内部保守默认、默认 feature flag off、**不得对产品开放**、
  不得宣称“安全上限已完成”。
- 解析必须 own-data/strict：拒绝原型污染、accessor、非 plain、未知 key、函数、kernel handle、
  ECInstanceId、屏幕坐标/行号；不得执行任意 ECSQL/脚本。

### 3.9 前置门 G-J0：持久 journal / sourceToken / historyPosition 权威

**这是 Q-7 实现的硬前置门；未关闭前 Q-7 只能保留设计，不得接线、不得用合成 token 通过验收。**

G-J0 必须交付（shared 契约已存在，缺的是 MS 持久权威）：

1. **唯一持久 journal = ADR-MAP-09 `CommandJournal`**（D-2026-12-07-06 RT-02）。至少含
   `opId/baseRevision/groupId/actor/sessionId/branchId/tenantId/idempotencyKey/payloadHash/
   status/resultRevision`；append-only；崩溃后可恢复 head；`journalSeq` 在 epoch 内单调，
   undo/redo/rebase 只追加、不回退、不复用。sketch `OpLogEntry` 条目是**同一 journal 的
   投影/消费者**，使用同一 `journalSeq`，不得有第二 high-water；Q-7 的
   `sourceToken.journalSeq` 读取该序列。
2. **存储/事务合同**（RT-18）：J-02 必须先书面定义持久类/表/键/索引/版本、document/
   workspace/tenant scope、append/head/idempotency 的崩溃原子性、幂等键作用域与 payload
   hash canonicalization、迁移、retention/GC、backup/restore、ACL/lease/fencing，以及到
   既有 OpLog/EDE 的映射；category-level 描述不够。
3. **token 获取与只读权威**：MS 按 §3.3.1 签发 token 并绑定 document/workspace/tenant；
   Q-7 只读校验 token 对应真实持久记录/head；未知/超前/跨文档/跨 epoch 误用 -> 稳定错误。
   不得由 Q-7 自己 mint token，不得用内存计数器；AG1 只支持 changesetId pin。
4. **historyPosition 权威**：可查询同一 pinned revision 的有序历史位置/行可见性；Q-7 只读
   消费，不推进、不写。Query Variable 历史行（WP-06B/AG4）未落地前，变量节点返回
   `unsupported(variable-not-ready)`；不得伪造历史行。
5. **epoch/ancestry/fencing**：同 epoch 用 `journalSeq`；跨 epoch 用 changeset 祖先 +
   branch fencing（`compareSourceTokens`）；不得跨 branch 比较裸序号。
6. **证据**：持久化/崩溃恢复/undo/redo/push/rebase/跨文档拒绝/token-position 不一致的
   StandaloneDb + 真栈测试；只读 token 校验零写；不得用 shared 参考实现
   `createCommandJournal` 冒充生产权威。

G-J0 关闭条件（建议）：契约评审 + 私有 backend 持久化评审（含单一 CommandJournal 映射）+
StandaloneDb 测试 + 真栈 e2e + 回滚/恢复演练。G-J0 不关闭任何 Gate/Stage/release。

### 3.10 版本、配对发布与 freeze/bundle

| 项 | 计划 |
|---|---|
| 版本 | `LubanFeatureRpcInterface.interfaceVersion` **1.89.0**（sketch v2 已先开列车；Q-7 方法于同一列车追加，不二次 bump；发布冻结仍由 release owner/CCB 把关） |
| 握手 | iTwin `RpcInterface.isVersionCompatible`：同 major 且 backend minor >= frontend minor。**1.88 backend 不能服务 1.89 web**；**1.89 backend 可服务 1.88 web**（旧 web 不调用新方法）。不得声称“精确握手保护”。 |
| 能力门 | 服务端必须对未知高 `requestVersion`/`queryVersion` fail-closed；不得向未声明能力的客户端下发新结果。Q-7 方法本身是显式调用，旧客户端不会触发。 |
| 契约变更 | DTO/方法进 shared；`contract-freeze.json`、`modeling-contract-freeze.json`（若新增/改变建模导出）、`docs/contracts/contract-bundle.json`、`INTERFACE-FREEZE-MATRIX.md` 同 PR 更新；`check-contract-freeze`/`check-modeling-freeze`/`check-contract-bundle` 同 PR 通过。 |
| 配对发布 | shared → backend → web 同批；PR 互相链接；backend 产物 provenance 记录同一 contract bundle；release owner 执行；本 ADR 不授权发布。 |
| freeze/bundle | 发布候选必须在 clean commit 上重新生成 bundle（`source.dirty=false`），`--mode release` PASS；dirty bundle 不得作为 release 证据；不得单独 `--update` 掩盖未配对变更。 |
| 回滚 | contract 层回退 `interfaceVersion`/方法/DTO，重生成 freeze/bundle；Q-7 无数据迁移，回滚不删除任何已持久 journal/token；旧 reader 保持只读。 |

**记录值（2026-12-08 Q-7 shared 切片；工作树，不是 release 证据）**：Feature RPC
`interfaceVersion` **1.89.0**、sourceHash `sha256:64103460179180000fd5dde8b07688da2789fc8a3b42bbce3800b0e9b38ce5ea`；
`contract-freeze.json` 文件 SHA-256 `e39913833818e8d0ba3b03ee704044921f480e20c5c70d115ee9dfccd6e81424`；
modeling freeze 未回归 `sha256:9d0ed436…`；validator freeze 不变 `sha256:f11adf21…`；
工作树 bundle 文件 `a0d862107771cb0e005c933b7c4fb5ac20d8dfa80819e6d02d3d681204e8aeae`
（source `16de93a004…`、dirty=true；`--mode ci` PASS、`--mode release` 预期 FAIL）。
release 候选必须在 clean commit 重新生成 bundle 并 `--mode release` PASS；**本文不把任何
dirty 记录值当冻结/发布证据**。

**2026-12-08 版本列车增补（D-2026-12-08-06）**：Owner 已批准 sketch v2 public RPC 与 Q-7
**同批进入 `interfaceVersion 1.89.0`**，一次 freeze/bundle、配对 shared→backend→web 发布。
当前 shared 已因 sketch v2 契约切片 bump 到 **1.89.0**（Feature RPC sourceHash
`sha256:bbdd9641…`；记录见 ADR-MAP-21 §10.3）。**落地状态（2026-12-08）**：
`resolveQuerySpec` 已加入 `LubanFeatureRpcInterface`，`interfaceVersion` 仍 **1.89.0**；
方法签名按 §3.1 为 `(iModelKey, request, sessionId)`；复用 shared Q-7 DTO/严格 parser，
未新增其他方法/DTO；`contract-freeze.json` 与工作树 bundle 已按同一列车重新生成（见上
记录值）；公共方法 default-off，无 MS handler/backend/web 接线。落地时遵守：

1. 不再次 bump `interfaceVersion`（仍为 1.89.0，除非 CCB 另有裁决）；
2. 在**同一** freeze/bundle 列车上追加方法/DTO，并重新生成
   `contract-freeze.json`/`contract-bundle.json`，记录新 hash；
3. 遵守本 ADR §3.1 的“恰好一个新方法”与 §3.3–§3.4 的严格 DTO/scope/token 规则；
4. 与 sketch 方法一起按 shared→backend→web 配对发布；公共方法默认 off。

本增补不改变本 ADR 的 Owner-acting 签核状态（非独立 ARB），也不宣称 Q-7 handler/接线/
接口冻结/发布已完成。

---

## 4. 稳定错误码与状态映射

| 场景 | 结果 | 稳定码/状态 |
|---|---|---|
| 未知 key/非 plain/accessor/函数 | blocked | `query/unknown-key` / `query/invalid-request` |
| `requestVersion`/`queryVersion` 高版本 | blocked | `query/unsupported-version`（或 `query/high-version`） |
| 缺 scope / scope 不完整 / head fallback | blocked | `query/missing-scope` / `query/forbidden-fallback` |
| `config != scope.configContext`；partStudioId 不一致 | blocked | `query/scope-mismatch` |
| token 非持久/超前/伪造/跨文档/跨租户 | blocked | `query/invalid-source-token` |
| `namedVersionId`/`changesetIndex` pin | blocked | `query/unsupported-version-pin` |
| `historyPosition` 与 token 跨 revision/越界 | blocked | `query/history-position-mismatch` |
| 无读权限 | blocked | `query/not-authorized` |
| 深度/节点/结果/时间/payload 超限 | blocked | `query/limit-exceeded` / `query/timeout` / `query/payload-too-large` |
| 速率/并发 | blocked | `query/rate-limited` / `query/backpressure` |
| 快照不可用 | blocked 或 stale | `query/read-consistency-unavailable` / `stale(revision)` |
| anchor 缺失/重复/hash 不符 | 四态失败 | `stale`/`ambiguous` + shared diagnostic code（`query/missing-anchor-binding` 等） |
| op-local/mixed | unsupported | reason `op-local-domain` + `query/op-local-domain` |
| 旧数组无法唯一映射 | stale | reason `legacy` + `query/legacy-unresolved` |
| Query Variable 未知/前向/循环/多可见/历史行未落地 | stale/unsupported/ambiguous | `stale(missing)`；`unsupported(variable-forward / variable-cycle / variable-not-ready)`；`ambiguous(multipleMatches)`；不新增 stale reason |
| 内部错误 | blocked | `query/internal`（不泄露细节） |

- **不产生 `query/stale-base`**：该码属于 FeatureOp/GS 写回重查，不属于 Q-7 只读响应。
- 错误/诊断不得含私有路径、token、密钥、PII；UI 负责 zh/en 本地化。
- 同一请求的重试必须幂等；失败不得改变 cache/receipt/journal。

---

## 5. 兼容、迁移与回滚

- **Wire 兼容**：新方法是 additive；现有方法/DTO 键集逐字不变；旧 web 不调用新方法。
- **无数据迁移**：Q-7 只读，不写 BIS/schema/cache；回滚只需回退 RPC/版本/freeze/bundle。
- **旧 backend + 新 web**：由 iTwin 握手拒绝（1.88 backend minor < 1.89 frontend minor），
  这是本切片唯一由握手保证的方向；**不得**把“旧客户端不报错”当兼容证明。
- **新 backend + 旧 web**：握手通过；旧 web 不调用新方法，故无 v2 下发问题。若未来在现有
  读面上下发 v2 字段，仍受 ADR-MAP-16 R2 应用层能力门约束，不由 Q-7 替代。
- **失败语义**：v2 字段畸形、scope 不完整、digest 不匹配、revision stale、0/1/>1 歧义 ->
  结构化错误 + 零写；不得回退到 nearest/area/index/取 first。
- **回滚条件**：Q-7 导致旧客户端误调用/握手误判/安全上限缺失/真栈不稳定 -> 关闭 feature
  flag、回退 `interfaceVersion`/方法/DTO、重生成 freeze/bundle；保留 journal/token 只读。

---

## 6. 测试与证据计划（全部 Not run，除非另有记录）

> **2026-12-08 shared 切片已执行**：`src/rpc/query-resolve-rpc.test.ts`（方法面/参数形状/
> `interfaceVersion` 1.89.0 不变/严格请求与响应解析/未知 key/模式语义/legacy DTO）14 cases，
> 连同既有 `query-resolve.test.ts` 全量 shared **50 files/1717 tests PASS**；build/lint PASS。
> 下表 Q7-T01/T02/T03 的 shared 半侧、Q7-T04 的 parser 半侧、Q7-T05/T06 的纯函数半侧已有覆盖；
> MS handler、StandaloneDb、真栈（Q7-T12）与其余真栈 case **仍未运行**，未执行不写 PASS。

| ID | 场景 | 期望 |
|---|---|---|
| Q7-T01 | 新方法/旧方法共存；旧客户端键集不变 | additive；旧载荷逐字兼容 |
| Q7-T02 | strict request：未知 key/高版本/缺 scope/head fallback/非 plain | blocked；零写 |
| Q7-T03 | 0/1/>1 anchor；missing/duplicate binding；hash mismatch | 四态正确；不取 first；无 partial refs |
| Q7-T04 | `previewOnly` + `preview:` nodeId | `preview:` 被拒绝；`previewOnly` 零写；不持久化 |
| Q7-T05 | 同 plan 的 preview/commit 一致性 | 同一 resolver/validate/digest；commit 重解析；无第二语义 |
| Q7-T06 | op-local/mixed tree | `unsupported(op-local-domain)`；无 GS 回调 |
| Q7-T07 | ACL 不足/无写租约/租约切换 | Q-7 读拒绝；commit 仍必须写租约/ACL/fencing |
| Q7-T08 | 超时/超限/超大 payload | 稳定码；不截断；不部分返回 |
| Q7-T09 | 冷开/undo/reorder/copy/fork 后 preview | 0 silent retarget；stale 必现 |
| Q7-T10 | `sourceToken` 伪造/超前/跨 epoch | blocked/stale；不得用内存序号 |
| Q7-T11 | `historyPosition` 前向/越界/变量循环 | stale/unsupported；零写 |
| Q7-T13 | 旧 token + 新 `historyPosition` | blocked `query/history-position-mismatch`；零写；不得按新 revision 解释 |
| Q7-T14 | 当前 token + 旧 `historyPosition` | blocked `query/history-position-mismatch`；零写；不得回退/猜 |
| Q7-T15 | 跨文档/跨 workspace/跨租户 token | blocked `query/invalid-source-token`；不泄露对方身份；不重新签发 |
| Q7-T16 | Query Variable 未知/前向/循环/多可见；历史行未落地 | `stale(missing)` / `unsupported(variable-forward / variable-cycle / variable-not-ready)` / `ambiguous(multipleMatches)`；四态不扩展 |
| Q7-T12 | 真栈：MS + Hub + Postgres/Azurite；新旧客户端组合 | 通过才可记 e2e；jsdom-only 不算 |

**证据阶梯**：shared 单测/契约 → StandaloneDb fixture（类别级）→ 真栈 e2e → 迁移/回滚演练 →
Owner/ARB 评审。未执行 case 不写 PASS；不得用 shared reference runtime 或 jsdom-only 宣称完成
（P1-06）。

---

## 7. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| 新 RPC 被当成第二写路径 | 违反 P0-05 | 方法只读；命名/文档/ACL；写仍只 FeatureOp；负例测试 |
| preview 结果被持久化/复用 | 静默 stale/改指 | `previewOnly` 回显；Q-7 零写；commit 重解析；parser 拒绝 `preview:` |
| Q-4 上限缺失 | 资源耗尽/DoS | 服务端保守默认 + feature flag off；Owner 数值门；未批准不对产品开放 |
| journal 前置未完成 | 合成 token 污染 | G-J0 硬门；无持久 token 不接线；负例 |
| 版本/握手误判 | 旧客户端收到不支持结果 | 能力门 + 配对发布；不依赖握手单独保护 |
| v1/v2 binding 混淆 | 错误引用 | Q-7 只用 V2 类型；GS v1/v2 缺口由 ADR-MAP-19 GSP-P1 处理 |
| 结果 payload 过大 | 交互延迟/内存 | 只返回 bindings + resolution；上限；不截断 |
| 审计/日志泄露 token | 安全/隐私 | 日志只记前缀/hash；不含完整 token/路径/PII |

---

## 8. 不宣称

- 不宣称 `resolveQuerySpec` 已获独立 ARB 批准、已冻结、已接线或已发布（shared 方法面已实现，
  default-off，见 §3.1/§3.10）；
- 不宣称 Q-7 现状是“已批准契约”；Owner 只批准方向，本 ADR 是 Owner-acting sign-off（非独立 ARB）；
- 不宣称 MS handler/resolver、QueryEngine、Selection UI、Query Variable 或 `compileQuerySpec`
  RPC 已实现（shared 侧只有既有纯函数 compile 流水线 helper）；
- 不宣称 Q-4/S-4/AT-12 的复杂度/限流/性能数值已批准；
- 不宣称 G-J0 已交付；未交付前 Q-7 不得接线；
- 不宣称 namedVersionId/changesetIndex pin 已支持、token 获取 handshake 已实现或跨文档绑定已实现；
- 不宣称 Query Variable 历史行（WP-06B/AG4）已落地；未落地前只返回 `unsupported`；
- 不宣称 Q-7 关闭任何 Gate/Stage/release；
- 不宣称本 ADR 替代 AIRR/ADR/CCB/ARB/Security 评审；
- 不宣称 ADR-MAP-16 因本修订而变成已批准；它仍是 DRAFT。

---

## 9. 红队 finding 处置（Owner 2026-12-07 裁决后更新）

> Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06。下表只记录设计处置；
> 不是 ARB 批准，不是实现完成。未列出的 finding 属于其他 ADR/计划。

| Finding | 处置 |
|---|---|
| RT-07 (Critical) | **Resolved by design**：§3.3 规则 6 + §3.9(4) 定义 same-pinned-revision `historyPosition`、token/position 不匹配拒绝、undo/redo/reorder/push/rebase/copy/fork 语义；Q7-T13/T14 覆盖。实现仍未开始。 |
| RT-09 (High) | **Resolved by design**：§3.3.1 MS 签发 handshake、document/workspace/tenant 绑定、跨文档拒绝、仅 `changesetId` pin；`namedVersionId`/`changesetIndex` 显式 out of scope；Q7-T15 覆盖。 |
| RT-22 (High) | **Explicitly deferred**：Query Variable 历史行（WP-06B/AG4）不在 G-J0；Q-7 返回 `unsupported(variable-not-ready)`；映射与 Q7-T16 已固定。 |
| RT-25 (Medium) | **Design fixed / numbers deferred**：配额维度为 per user/tenant/document/pool；具体数值仍待 Q-4/S-4/AT-12 Owner 批准；未批准前 feature flag off。 |
| RT-33 (Medium) | **Resolved by adoption**：未知→`stale(missing)`；前向/循环/legacy-row→`unsupported`；多可见→`ambiguous`；不新增 stale reason。 |
| RT-36 (Medium) | **Explicitly deferred**：ADR-MAP-16 §2.4 修订仍是提案；ADR-MAP-16 被批准时必须折入其正文；本 ADR 不构成其批准。 |
| RT-39 (Low) | **Resolved for this slice / partially deferred**：第三参已定为必填 `sessionId`（`partStudioId` 不再进入 Q-7 方法面，canonical scope=`request.scope.workspaceRef`）；初始 `resolverVersion` 字符串仍属 Q7-P2 实现评审；不得增加第二 scope DTO。 |
| RT-19/RT-23/RT-30 | **Plan-level gates**：shared modeling freeze/`check-modeling-freeze`、AIRR/ARB 入口门与 manifest anchor 排序见 `AG1-QUERY-GS-MANIFEST-IMPLEMENTATION-PLAN-2026-12-07.md`。 |

---

## 10. 签字块（Owner-acting sign-off；非独立 ARB；未冻结/未发布）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner（方向 + owner-acting ARB） | chenjinxian | 2026-12-07 / 2026-12-08 | **Approved direction（Q7-A）；owner-acting ARB sign-off（非独立 ARB）；default-off shared 实现授权** |
| ARB（独立） | TBD | — | **未签（仍非独立 ARB 批准）** |
| Security（如适用） | TBD | — | 未签 |
| CCB（版本） | TBD | — | 1.89.0 列车由 D-2026-12-08-06 批准；本方法未单独 CCB 签核，未发布 |
| Legal（如涉及许可/分发） | — | — | 不适用/许可项仍 blocked |

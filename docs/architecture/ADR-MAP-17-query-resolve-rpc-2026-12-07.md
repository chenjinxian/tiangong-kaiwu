# ADR-MAP-17：Q-7 `resolveQuerySpec` 只读 RPC（实现级 ADR）

> 状态：**Proposed for ARB review; Owner approved direction 2026-12-07; not frozen/not implemented.**
> （中文：提议供 ARB 评审；Owner 已于 2026-12-07 批准方向；未冻结、未实现。）
> **RED-TEAMED 2026-12-07:** findings RT-07/RT-09 (`ADR-MAP-17-21-REDTEAM-2026-12-07.md`)
> block Q-7 coding until `historyPosition`/`sourceToken` semantics and token acquisition are resolved.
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

---

## 1. 决策摘要

| 项 | 决定 |
|---|---|
| RPC 面 | **Q7-A**：在现有 `LubanFeatureRpcInterface` 上新增**恰好一个 additive 只读方法** `resolveQuerySpec`。 |
| 新增方法数 | **1**。不新增写方法、不新增第二接口、不改变现有方法签名/返回类型。 |
| DTO | 复用 `QuerySpecV2`、`PersistedRefScope`、`SnapshotToken`、`ConfigContext`、`QueryResolutionV2`、`ResolvedAnchorBindingV2`、`ResolvedOutputAnchorBindingV2`、`QueryDiagnostic`；只新增请求/响应**信封**与 limits/error-code 类型，不定义第二套 QuerySpec/Ref/Resolution DTO。 |
| preview/compile | preview 是同一 resolver 的 `previewOnly` 零写调用；compile 是 shared 纯函数流水线，不新增 RPC、不新增 plan DTO。commit 必须在 FeatureOp 写事务内重新解析，禁止复用 Q-7 结果。 |
| 原子性 | 全有或全无：一个请求一个 QuerySpec；任一 anchor 失败即整体 stale/ambiguous/unsupported/blocked；不返回可拼接的 partial refs。 |
| 前置门 | **最小持久 journal/sourceToken/historyPosition 权威**必须先就绪（G-J0）；不得用合成/内存 token。 |
| MS/GS | Q-7 只解析 MS 文档锚点；op-local/mixed 返回 `unsupported(op-local-domain)`；GS 不在调用链内、不回调。 |
| 版本 | `LubanFeatureRpcInterface` additive minor bump，提议 **1.88.0 → 1.89.0**（最终由 CCB 定，本 ADR 不冻结）。 |
| ADR-MAP-16 | 显式修订其 §2.4“不新增 `resolveQuerySpec` / 不新增任何 RPC 方法”的非目标，仅对 Q7-A 单方法开例外；其余非目标不变。 |
| 状态 | 本文不是 ARB 批准、不是接口冻结、不是实现完成、不是发布/Gate 证据。 |

> **不宣称**：不宣称 `resolveQuerySpec` 已批准/已实现/已接线/已发布；不宣称 Q-4 数值上限已批准；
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
  _partStudioId?: string,
): Promise<QueryResolveResponseV2> { return this.forward(arguments); }
```

约束：

1. **只读**：方法不获取写租约、不写 BIS/EC、不写 cache、不写 journal、不建 OpLog、不分配
   持久 ID、不建 `TopologyBinding`、不物化 artifact、不推进 undo。
2. **不新增其他方法**：本 ADR 只授权 `resolveQuerySpec` 一个方法；不授权 `resolveQuerySpecBatch`、
   `compileQuerySpec`、`previewQuerySpec`、`resolveSelection`、任何写方法或第二接口。
3. **`partStudioId` 只是 legacy scope 提示**：现有读面（`getFeatureTree`/`getSketch` 等）用
   optional `partStudioId` 选择 Part Studio。Q-7 的 canonical scope 是
   `request.scope.workspaceRef`；若 `partStudioId` 提供，MS 必须解析为同一 workspace，
   不一致 -> blocked `query/scope-mismatch`。若调用方不提供，MS 从 `scope` 解析。
   **最终参数顺序/是否保留 `partStudioId` 属实现评审项（Q7-P1）**；在评审前不得增加第二个
   scope 参数或第二套 scope DTO。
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
  /** 真实持久 token；不得合成。 */
  readonly sourceToken: SnapshotToken;
  /** 必须与 scope.configContext canonical 相等。 */
  readonly config: ConfigContext;
  /** 消费方历史位置；非负整数；只读。 */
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
5. `sourceToken` 必须通过 G-J0 持久 token 权威校验；`scope.versionRef.changesetId` 若存在，
   必须等于 `sourceToken.changesetId`；否则 MS 必须解析 named version/index 并验证，不能猜。
6. `historyPosition` 必须在 `[0, currentHistoryLength]`；消费方按该位置解析 Query Variable；
   前向/未知名/重复/循环 -> stale/unsupported。
7. **不采用 `clientCaps` bag**：capability 由 RPC `interfaceVersion` 握手 + `spec.queryVersion`
   门控。若未来需要 per-request caps，必须 additive 增加并另立 ADR；不得在本切片偷渡。
8. **不采用 `preview:` nodeId**：见 §3.5。

### 3.4 响应 DTO（精确形状提案）

```ts
export type QueryResolveErrorCode =
  | QueryV2ContractErrorCode
  | "query/invalid-request"
  | "query/missing-scope"
  | "query/scope-mismatch"
  | "query/invalid-source-token"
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
4. `sourceToken` 必须真实持久；`journalSeq` 不得超前于 journal head；不符 ->
   blocked `query/invalid-source-token`。
5. `historyPosition` 必须在该 workspace 的合法范围；前向/越界 -> blocked/stale。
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
- 未获 Owner 数值批准前：使用实现内部保守默认、默认 feature flag off、**不得对产品开放**、
  不得宣称“安全上限已完成”。
- 解析必须 own-data/strict：拒绝原型污染、accessor、非 plain、未知 key、函数、kernel handle、
  ECInstanceId、屏幕坐标/行号；不得执行任意 ECSQL/脚本。

### 3.9 前置门 G-J0：持久 journal / sourceToken / historyPosition 权威

**这是 Q-7 实现的硬前置门；未关闭前 Q-7 只能保留设计，不得接线、不得用合成 token 通过验收。**

G-J0 必须交付（shared 契约已存在，缺的是 MS 持久权威）：

1. **持久 journal**：至少含 `opId/baseRevision/groupId/actor/sessionId/branchId/
   idempotencyKey/payloadHash/status/resultRevision`；append-only；崩溃后可恢复 head；
   `journalSeq` 在 epoch 内单调，undo/redo/rebase 只追加、不回退、不复用。
2. **只读 token 权威**：Q-7 能验证 `sourceToken` 对应真实持久记录/head；未知/超前/跨
   epoch 误用 -> 稳定错误。不得由 Q-7 自己 mint token，不得用内存计数器。
3. **historyPosition 权威**：可查询 workspace 的当前历史位置/行可见性；Q-7 只读消费，
   不推进、不写。
4. **epoch/ancestry/fencing**：同 epoch 用 `journalSeq`；跨 epoch 用 changeset 祖先 +
   branch fencing（`compareSourceTokens`）；不得跨 branch 比较裸序号。
5. **证据**：持久化/崩溃恢复/undo/redo/push/rebase 的 StandaloneDb + 真栈测试；只读 token
   校验零写；不得用 shared 参考实现 `createCommandJournal` 冒充生产权威。

G-J0 关闭条件（建议）：契约评审 + 私有 backend 持久化评审 + StandaloneDb 测试 + 真栈 e2e +
回滚/恢复演练。G-J0 不关闭任何 Gate/Stage/release。

### 3.10 版本、配对发布与 freeze/bundle

| 项 | 计划 |
|---|---|
| 版本 | `LubanFeatureRpcInterface.interfaceVersion` **1.88.0 → 1.89.0**（additive minor；最终由 CCB 定，本 ADR 不冻结） |
| 握手 | iTwin `RpcInterface.isVersionCompatible`：同 major 且 backend minor >= frontend minor。**1.88 backend 不能服务 1.89 web**；**1.89 backend 可服务 1.88 web**（旧 web 不调用新方法）。不得声称“精确握手保护”。 |
| 能力门 | 服务端必须对未知高 `requestVersion`/`queryVersion` fail-closed；不得向未声明能力的客户端下发新结果。Q-7 方法本身是显式调用，旧客户端不会触发。 |
| 契约变更 | DTO/方法进 shared；`contract-freeze.json`、`docs/contracts/contract-bundle.json`、`INTERFACE-FREEZE-MATRIX.md` 同 PR 更新；`check-contract-freeze`/`check-contract-bundle` 同 PR 通过。 |
| 配对发布 | shared → backend → web 同批；PR 互相链接；backend 产物 provenance 记录同一 contract bundle；release owner 执行；本 ADR 不授权发布。 |
| freeze/bundle | 发布候选必须在 clean commit 上重新生成 bundle（`source.dirty=false`），`--mode release` PASS；dirty bundle 不得作为 release 证据；不得单独 `--update` 掩盖未配对变更。 |
| 回滚 | contract 层回退 `interfaceVersion`/方法/DTO，重生成 freeze/bundle；Q-7 无数据迁移，回滚不删除任何已持久 journal/token；旧 reader 保持只读。 |

**记录值（起草时点，必须在实现前复核）**：当前源码为 1.88.0；ADR-MAP-16 §6 记录 Feature RPC
sourceHash `sha256:b284cad9…`、`contract-freeze.json` `sha256:e8379fed…`、clean bundle
`sha256:15c234d9…`（source `0e04e95d…`）。Q-7 变更后这些值必然变化；**本文不把任何记录值
当冻结/发布证据**，实现必须重新生成并在 PR 中记录新值。

---

## 4. 稳定错误码与状态映射

| 场景 | 结果 | 稳定码/状态 |
|---|---|---|
| 未知 key/非 plain/accessor/函数 | blocked | `query/unknown-key` / `query/invalid-request` |
| `requestVersion`/`queryVersion` 高版本 | blocked | `query/unsupported-version`（或 `query/high-version`） |
| 缺 scope / scope 不完整 / head fallback | blocked | `query/missing-scope` / `query/forbidden-fallback` |
| `config != scope.configContext`；partStudioId 不一致 | blocked | `query/scope-mismatch` |
| token 非持久/超前/伪造 | blocked | `query/invalid-source-token` |
| 无读权限 | blocked | `query/not-authorized` |
| 深度/节点/结果/时间/payload 超限 | blocked | `query/limit-exceeded` / `query/timeout` / `query/payload-too-large` |
| 速率/并发 | blocked | `query/rate-limited` / `query/backpressure` |
| 快照不可用 | blocked 或 stale | `query/read-consistency-unavailable` / `stale(revision)` |
| anchor 缺失/重复/hash 不符 | 四态失败 | `stale`/`ambiguous` + shared diagnostic code（`query/missing-anchor-binding` 等） |
| op-local/mixed | unsupported | reason `op-local-domain` + `query/op-local-domain` |
| 旧数组无法唯一映射 | stale | reason `legacy` + `query/legacy-unresolved` |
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

- 不宣称 `resolveQuerySpec` 已获 ARB 批准、已冻结、已实现、已接线或已发布；
- 不宣称 Q-7 现状是“已批准契约”；Owner 只批准方向，本 ADR 仍是 Proposed；
- 不宣称 QueryEngine、Selection UI、Query Variable、compile API 已实现；
- 不宣称 Q-4/S-4/AT-12 的复杂度/限流/性能数值已批准；
- 不宣称 G-J0 已交付；未交付前 Q-7 不得接线；
- 不宣称 Q-7 关闭任何 Gate/Stage/release；
- 不宣称本 ADR 替代 AIRR/ADR/CCB/ARB/Security 评审；
- 不宣称 ADR-MAP-16 因本修订而变成已批准；它仍是 DRAFT。

---

## 9. 签字块（Proposed；未签）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner（方向） | chenjinxian | 2026-12-07 | **Approved direction only（Q7-A；非 ARB/非冻结）** |
| ARB | TBD | — | **未签（Proposed）** |
| Security（如适用） | TBD | — | 未签 |
| CCB（版本） | TBD | — | 未签（1.89.0 仅为提议） |
| Legal（如涉及许可/分发） | — | — | 不适用/许可项仍 blocked |

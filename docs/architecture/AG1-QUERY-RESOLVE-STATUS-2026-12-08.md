# AG1 Q-7 QueryResolve 状态（2026-12-08）

> **2026-12-09 更新（工作树；CCB 未签字/未发布）**：Feature RPC
> `interfaceVersion` 已进入 **1.90.0** 列车（SK-C13 additive）。
> `resolveQuerySpec` 方法自 1.89.0 起未变、无第二次 bump；其契约/行为不受
> 1.90.0 影响。下文 1.89.0/freeze hash 为 2026-12-08 历史状态。

状态：**Shared 1.89.0 方法 + 私有内部 resolver + RPC handler 已实现（默认 off）；
未产品启用、未真栈、未发布；不勾 Gate/Stage。**

## 1. Shared 契约（public）

- 新模块 `src/modeling/query-resolve.ts`：严格 `QueryResolveRequestV2`/
  `QueryResolveResponseV2`/`QuerySourceToken*V2`；复用 `QuerySpecV2`/
  `QueryResolutionV2`/`PersistedRefScope`/`SnapshotToken`/`ConfigContext`，无第二 Query DTO。
- 语义：changeSetId-only pin、same-pinned-revision `historyPosition`、document/workspace/
  tenant/config 绑定、all-or-nothing、preview/compile、server-only limit 收紧、
  canonical queryHash/response hash；零写/只读/MS-only minting。
- 方法：`LubanFeatureRpcInterface.resolveQuerySpec(iModelKey, request, sessionId)` 已加入，
  只读 additive；与 sketch v2 同批 **1.89.0**（不再 bump）。
- 测试/门：shared **50 files / 1717 passed**；contract freeze `1.89.0`（`64103460…`）、
  validator `f11adf21…`、modeling `9d0ed436…` 不变；bundle `a0d86210…`
  （dirty source；release 需 clean 重建）。

## 2. 私有内部 resolver（modeling-server）

- `QueryResolveService`：`RPC_QUERY_RESOLVE_MODE=off|shadow|enforce`（默认 off）。
  off 不解析/不查 token/不 ACL；shadow 全流程但返回 blocked、永不服务；enforce 服务只读结果；
  三模式均零写。
- 严格 shared parse；token 只来自 MS `QueryResolveTokenLookup` 端口并经
  `QuerySourceTokenService.consume` 对 Naming ledger/CommandJournal/session tenant/
  same-revision position 复核；无合成 token/第二 journal。
- 解析仅用现有 `QueryAnchorResolver`/`NamingService`；无第二 query engine、无 client
  compiled refs；ACL seam；server limits（非 Q-4 批准数值）；all-or-nothing；
  response re-parse/digest。
- 测试：**22/22** 新套件；相关 89/89；全量 backend **4038 passed / 1 expected fail /
  24 skipped**；tsc/eslint clean。
## 2.1 RPC handler（2026-12-08）

- `LubanFeatureRpcImpl.resolveQuerySpec` 为唯一 Q-7 入口；注册仅在 shared 1.89.0
  声明该方法且 impl override 存在时通过，否则 `RPC_QUERY_RESOLVE_HANDLER_MISSING`。
- 边界顺序：guardKey → Hub `doc.read`/`feature.read` → active session → sessionId 等值 →
  strict scope parse → journal-backed token 重建 → `QueryResolveService` under
  document read lease。
- Token authority 仅由 MS 事实重建：request scope、authenticated session/tenant、
  durable CommandJournal head；token 的 session/branch/changeset/journalSeq/position
  必须等于 head；forged/cross-scope/stale/named-version fail-closed。
- 已知残余：四字段 `SnapshotToken` 不含 document/workspace，无法重建原始 envelope 的
  workspace 绑定；有效绑定为 session + ledger-validated scope + document head（无提权）。
  严格 workspace 绑定需 contract change 或持久 mint registry。
- 证据：18/18 新套件；83/83 相关；全量 backend **4118 passed / 1 expected fail /
  24 skipped**；tsc/eslint clean。
- 未加 web/schema/native；默认 off。

## 3. 仍 fail-closed 的缺口

1. **Token envelope workspace 绑定（残余）**：handler 已用 journal-backed 重建并严格验证
   session/scope/head；但四字段 token 无 workspace，原始 envelope 的 workspace 无法重建。
   严格绑定需 contract change（carry envelope/token id）或持久 mint registry。
2. **Head-only token 语义**：任何 handshake 后的写都会使 token 失效、需要重新 handshake；
   比“同 changeset 任意 position”更严格，是当前 resolver 的诚实读一致性选择。
2. **Ambiguous anchors**：shared `QueryResolutionV2` 要求候选 materialized refs；
   resolver 只有候选 id 时返回 `query/internal` + `ambiguous-candidates-unavailable`，
   不伪造候选。
3. **Hub read ACL**：默认仅 token/session/tenant/ledger 绑定；`readAccessGate`/Hub
   `doc.read` 需 handler 注入（`AUTH_B3_READ_MODE=off`）。
4. **Output/anchors**：upstreamFeature/output anchors 未 materialize，返回
   `query/output-not-materialized`；mateConnector companion 未做。
5. **Variables**：Query Variable 返回 `unsupported(variable-not-ready)`（WP-06B/AG4 未落地）。
6. **Limits/quota**：Q-4 数值、rate/backpressure/payload caps 未批；当前为保守默认。
7. 无真栈 e2e、web 只读消费、产品 enablement、clean freeze/bundle、paired release。

## 4. 不宣称

不宣称 Q-7 产品可用、默认启用、token workspace 绑定已闭环、变量/输出锚点可用、
性能/配额达标、真栈通过、release/Gate/Stage。

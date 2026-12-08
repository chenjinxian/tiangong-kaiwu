# AG1 Q-7 QueryResolve 状态（2026-12-08）

状态：**Shared 契约 + 私有内部 resolver 已实现（默认 off）；未加公共 RPC 方法、
interfaceVersion 仍 1.88.0；未产品启用、未真栈、未发布；不勾 Gate/Stage。**

## 1. Shared 契约（public）

- 新模块 `src/modeling/query-resolve.ts`：严格 `QueryResolveRequestV2`/
  `QueryResolveResponseV2`/`QuerySourceToken*V2`；复用 `QuerySpecV2`/
  `QueryResolutionV2`/`PersistedRefScope`/`SnapshotToken`/`ConfigContext`，无第二 Query DTO。
- 语义：changeSetId-only pin、same-pinned-revision `historyPosition`、document/workspace/
  tenant/config 绑定、all-or-nothing、preview/compile、server-only limit 收紧、
  canonical queryHash/response hash；零写/只读/MS-only minting。
- 测试：shared 48 files / **1678 passed**；build/lint PASS。
- 契约表面未变：RPC `1.88.0`（`b284cad9…`）、modeling freeze 34 modules
  `3adaae24…`、bundle `092dd50f…`（dirty source；release 需 clean 重建）。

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
- 未加 RPC 方法、未 bump 1.89.0、无 web/schema/native。

## 3. 仍 fail-closed 的缺口

1. **Token envelope durable lookup**：J-02a 可 mint 但无持久 envelope store；
   resolver 无 lookup 端口时 `query/read-consistency-unavailable`。需 Q-03 handler 明确
   client-carried envelope + consume 或 durable store。
2. **Ambiguous anchors**：shared `QueryResolutionV2` 要求候选 materialized refs；
   resolver 只有候选 id 时返回 `query/internal` + `ambiguous-candidates-unavailable`，
   不伪造候选。
3. **Hub read ACL**：默认仅 token/session/tenant/ledger 绑定；`readAccessGate`/Hub
   `doc.read` 需 handler 注入（`AUTH_B3_READ_MODE=off`）。
4. **Output/anchors**：upstreamFeature/output anchors 未 materialize，返回
   `query/output-not-materialized`；mateConnector companion 未做。
5. **Variables**：Query Variable 返回 `unsupported(variable-not-ready)`（WP-06B/AG4 未落地）。
6. **Limits/quota**：Q-4 数值、rate/backpressure/payload caps 未批；当前为保守默认。
7. 无真栈 e2e、web 只读消费、公共 RPC/1.89.0、paired release。

## 4. 不宣称

不宣称 Q-7 可用、公共 RPC 已暴露、token 获取已闭环、变量/输出锚点可用、性能/配额达标、
真栈通过、release/Gate/Stage。

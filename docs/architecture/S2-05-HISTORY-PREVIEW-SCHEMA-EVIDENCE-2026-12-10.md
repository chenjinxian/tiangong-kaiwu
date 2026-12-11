# S2-05 预览/提交计划内部 schema 共享切片证据（2026-12-10）

> 状态：**Internal shared schema-slice evidence；不是 RPC/产品接口、不是执行器、
> 不是持久化/事务/undo/缓存实现、不是 receipt 持久化、不是冷缓存产品行为、
> 不是 Onshape 1:1、不是 Gate/release 证据。**
> 默认内部模块、**默认 off**（未接 RPC/执行器/持久化/缓存/UI/能力开关），不导出到
> frozen public modeling surface；未 commit/push。
> AIRR `AIRR-P1A-PREVIEW-PLAN-2026-12-08` 仍为 **Draft / Pending**；
> **D-R5（Ports/multi-output 范围）与此切片无直接依赖**（本切片只消费 canonical
> rows 与 S2-03/04 纯计划），但 **D-R6（legacy snapshot/迁移）仍未决**；执行、
> 持久化、RPC、undo 组、真实缓存、receipt 持久化均未实现。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。

---

## 1. 实现范围（仅计划 / digest / 校验 / receipt 形状）

新增 internal shared 模块（不在 `src/modeling/index.ts` 导出）：

- `luban-cad/packages/shared/src/modeling/history-preview.ts`
  - `HISTORY_PREVIEW_SCHEMA_VERSION = 'map-history-preview/1'`（plan/commit
    请求信封）；`HISTORY_PREVIEW_BASE_SCHEMA_VERSION =
    'map-history-preview-base/1'`；`HISTORY_PREVIEW_PLAN_SCHEMA_VERSION =
    'map-history-preview-plan/1'`；`HISTORY_PREVIEW_RECEIPT_SCHEMA_VERSION =
    'map-history-preview-receipt/1'`。
  - **单一 validate→plan 入口**：`planHistoryPreview(request)` 是唯一计划入口；
    preview 直接调用；commit 调用 `commitHistoryPreview(request)`，在**当前可验证
    base** 上重跑同一 builder，并要求重算 digest 等于提交的 digest。相同输入
    （rows/base/intent）⇒ 同一 canonical plan/digest，preview=commit。
  - **base 标识**：plan 固定 `{schemaVersion, revision, journalSeq, rowsHash}`；
    `revision`/`journalSeq` 为调用方声明的非负安全整数，`rowsHash` 永远由**已验证的
    canonical rows**（按 `historyPosition` 排序）计算，不信任调用方输入：
    `sha256:` + 规范化 rows 的 SHA-256。输入 `rows` 数组顺序不影响 `rowsHash`/
    digest。
  - **确定性 planDigest**：`sha256:` + `stableStringify`（对象键排序、数组顺序保持、
    省略 `undefined`）后 `sha256Hex`；payload 为
    `{schemaVersion, base, intent, rows, order, summary}`。使用 shared 内既有
    无依赖 `sha256Hex`/`stableStringify`，无 Node-only crypto 导入。**无时钟、
    无随机**。
  - **intent 归一化**：10 种编辑意图复用既有纯计划——S2-03
    `insert/delete/reorder/rollback-clip`，S2-04
    `suppress/unsuppress/set-fault/clear-fault/set-pending/clear-pending`。
    plan 内保存的是**可再次提交的归一化 intent**（例如 reorder 使用计划后的
    `movedRowIds` 保持顺序、set-pending 使用计划后已按 `historyPosition` 排序的
    `pending` 状态），因此语义等价的请求（如 reorder 组请求顺序不同）得到同一
    digest。未知 kind → `history-preview/unknown-edit-intent`；非法信封 →
    `history-preview/invalid-edit-intent`；合法意图但违反 canonical/S2-03/S2-04
    规则时**保留原稳定码**，不复刻第二套规则。
  - **计划后 rows/order**：结果返回按 `historyPosition` 排序的计划后 rows、order、
    summary；`rowId`/`featureInstanceId`/output 身份与 revision 不被本切片改写
    （S2-04 只按状态投影 validity；S2-03 只重排/重编号）。
  - **summary（preview 结果摘要）**：`rowCount`、`outputCount`、`order`、
    `addedRowIds`（计划序）、`removedRowIds`（base 序）、`changedRowIds`
    （canonical JSON 不同于 base 的行，计划序）、五状态有效计数、`warnings`/
    `errors`。纯 schema 切片不执行任何求值，故两者恒为空数组；summary 被
    planDigest 覆盖，plan 解析会交叉校验 order/计数。
  - **commit 校验顺序**：
    1. 严格重解析 plan（含 digest 重算；篡改 → `history-preview/digest-mismatch`）；
    2. 当前 base 必须**可验证**：`available:false`（冷/不可用）→
       `history-preview/cold-cache-unavailable`，不读取真实缓存；缺失/非法
       availability/rows/revision/journalSeq → `history-preview/invalid-base`；
    3. 比较 `revision`、`journalSeq`、`rowsHash`（顺序固定），不一致 →
       `history-preview/stale-base`，details 带 `component`；
    4. 用当前 base rows + 归一化 intent 重跑同一 builder，重算 digest 不一致 →
       `history-preview/digest-mismatch`；
    5. 成功返回当前 base、重算 plan、planDigest、rows/order。
    全流程**零执行、零写、零事务、零缓存访问**。
  - **receipt 形状**：`buildHistoryPreviewReceipt(plan, idempotencyKey)` 返回
    `{schemaVersion, planDigest, base, summary, idempotencyKey}`；plan 重新严格校验
    （含 digest），idempotency key 必须为非空字符串；**不持久化、不去重、不执行**。
  - **失败形状**：每次失败 `plan`/`receipt`/`planDigest` 未定义，`rows: []`、
    `order: []`，恰好一条 path-addressed 诊断；输入数组/对象不变；无部分结果、
    无半计划树。

- `luban-cad/packages/shared/src/modeling/history-preview.test.ts`（**29 tests**）。
- `luban-cad/packages/shared/tsconfig.test.json`：新增该测试到测试类型检查范围
  （一行 include）。

### 1.1 稳定错误码

新增（`history-preview/*` 计划/提交族）：

| code | 含义 |
|---|---|
| `history-preview/unknown-version` | 请求/base/plan 的 schemaVersion 缺失或不匹配 |
| `history-preview/invalid-request` | 请求信封非对象、rows 非数组、含未知键、意外内部错误兜底 |
| `history-preview/invalid-base` | revision/journalSeq 非非负安全整数、rowsHash 非 `sha256:`+64 hex、current base 形状非法 |
| `history-preview/cold-cache-unavailable` | 当前 base 不可验证（冷缓存/不可用）；纯校验层 fail-closed，不读真实缓存 |
| `history-preview/stale-base` | plan 的 revision/journalSeq/rowsHash 与当前 base 不一致（details.component） |
| `history-preview/digest-mismatch` | plan digest 与重算不一致，或 commit 重跑 digest 不一致 |
| `history-preview/unknown-edit-intent` | intent.kind 未知/非字符串 |
| `history-preview/invalid-edit-intent` | intent 信封/字段类型/rowId/缺 payload 非法 |
| `history-preview/invalid-plan` | plan 形状、order/summary 交叉校验、归一化 intent 非 canonical |
| `history-preview/invalid-idempotency-key` | idempotency key 非非空字符串 |

复用（不新增第二族）：canonical `history/*`、S2-01 `history-schema/*`、
S2-03 `history-edit/*`、S2-04 `history-state/*`。`HistoryPreviewErrorCode` 是上述
族的类型组合；失败结果保留底层稳定码（如 `history-edit/delete-row-in-use`、
`history-state/invalid-fault`）。

### 1.2 API（内部，未导出到 public modeling surface）

- `planHistoryPreview(request)`（单一 validate→plan 入口）
- `commitHistoryPreview(request)`（纯 base 校验 + 同源重算）
- `buildHistoryPreviewReceipt(plan, idempotencyKey)`（纯 receipt 形状）
- `parseHistoryPreviewPlanV1(plan)` / `parseHistoryPreviewBaseV1(base)` /
  `parseHistoryPreviewIntentV1(intent)`（严格解析；前两者会重算/校验 digest 与
  plan 内容）
- 常量/类型：四个 schemaVersion、`HISTORY_PREVIEW_ISSUE_CODES`、
  `HISTORY_PREVIEW_EDIT_KINDS`、`HistoryPreviewError`、
  `HistoryPreviewBaseV1`、`HistoryPreviewPlanV1`、`HistoryPreviewSummaryV1`、
  `HistoryPreviewIntentInputV1`/`HistoryPreviewEditIntentV1`、
  `HistoryPreviewReceiptV1`、三个结果类型。

## 2. 测试与验证（真实结果，2026-12-10 实际运行）

- 新 suite：**29/29 PASS**（`history-preview.test.ts`）。
- S2 系列回归（未改 S2-01..04 源码/测试）：canonical
  `history-contract.test.ts` **50/50**、S2-01 `history-schema.test.ts`
  **32/32**、S2-02 `history-ports.test.ts` **22/22**、S2-03
  `history-edit.test.ts` **26/26**、S2-04 `history-state.test.ts` **31/31**、
  S2-05 **29/29**；六 suite 合计 **190/190 PASS**。
- shared 全量：**67 files / 2327 tests PASS**
  （`corepack pnpm@10 --filter @luban-cad/shared run test`，含
  `tsc -p tsconfig.test.json`）。
- shared build：**PASS**（`tsc`）。
- test 类型检查：**PASS**（`tsc -p tsconfig.test.json --noEmit`）。
- 新文件 scoped eslint：**PASS**（未跑/未宣称全仓 lint 无既存无关错误）。
- 覆盖：
  - 计划确定性（同请求同 plan/digest；输入 rows 乱序同 `rowsHash`/digest；
    reorder 组请求顺序不同归一化同 digest；语义变化时 digest 变化；
    `revision`/`journalSeq`/base rows 变化时 digest 变化；deep-frozen 输入不变）。
  - **preview=commit 同源**：10 种 intent 逐一 preview→commit，digest/plan/
    rows/order 一致；current rows 数组乱序仍通过（`rowsHash` 规范化）。
  - stale base：revision、journalSeq、rowsHash 分别拒绝并带 component；
    零部分结果。
  - digest mismatch：篡改 planDigest、语义合法地篡改计划行、receipt 用篡改 plan。
  - 冷缓存 fail-closed：`available:false` 拒绝；非法 availability/缺 rows 拒绝；
    不在任何路径读取真实缓存。
  - 未知版本（请求/base/plan/current）稳定码；非法请求/负/小数 revision。
  - 未知/非法 intent；底层 S2-03/S2-04 稳定码透传（delete-in-use、
    reorder-not-contiguous、invalid-rollback-cursor、invalid-fault、
    invalid-reason、canonical duplicate feature instance）。
  - 失败零部分结果、单诊断、path 非空；receipt 失败无 receipt。
  - summary 语义（insert/delete/reorder/clip 的 added/removed/changed/计数/
    输出数）；suppress 的状态计数与空 warnings/errors。
  - receipt 形状（schemaVersion/planDigest/base/summary/idempotencyKey、
    两调用相同、不同 key 只差 key、无额外 rows 字段）。
  - 无执行：set-pending 计划只把 validity 投影为 `stale`，不推进 output
    revision、不产生新输出；位置 canonical 1..N、身份不变。
  - base 树非法时先于 intent 失败（canonical 码）。

## 3. 冻结确认（未 `--update`）

| 检查 | 结果 |
|---|---|
| `node scripts/check-modeling-freeze.mjs` | PASS：modeling-contract/1 + **36 modules**（sha256:1107c3542b1a…）；`history-preview.ts` 不在导出图/冻结表面 |
| `node scripts/check-contract-freeze.mjs` | PASS：Feature RPC 1.90.0（sha256:7ac34ebd…）、LubanRpc 1.1.0（sha256:f0992a0c…） |
| `node scripts/check-rpc-validator-freeze.mjs` | PASS（sha256:999a686d…） |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；仅 `WARN source.dirty=true`（工作树未提交，release mode 会拒绝；本切片不发布） |

未改 `src/modeling/index.ts`、`src/index.ts`、`interfaceVersion`、RPC、
backend/web/viewer、BIS/schema 迁移或能力账本总表；未改 S2-01/S2-02/S2-03/S2-04
源码与其测试；未新增 RPC/能力开关。

## 4. 仍开放 / 阻塞（不假实现）

- **AIRR 未批准**：`AIRR-P1A-PREVIEW-PLAN-2026-12-08` 仍 Draft/Pending；
  **D-R6 未决**（legacy snapshot/迁移）。**D-R5 与此切片无直接依赖**，但
  ports/multi-output 的执行侧仍由 S2-02 内部切片与 D-R5 阻塞。
- **执行/持久化未做**：preview/commit 的真实 validate→plan 执行器接线、
  `previewOp` RPC、`interfaceVersion` bump、backend/web 配对、EditTxn、零写负例、
  ID 分配、OpLog、push/autosave、undo 组（S2-06）均未实现。
- **缓存未做**：冷缓存只在纯校验层以 `available:false` 建模；真实
  paramsHash/paramsVersion/config/kernel/solver/revision 缓存键、stale cache 读取、
  `ensureWarm` 路径均未触碰；未验证任何缓存行为。
- **receipt 未持久化**：无持久化/审计/幂等去重；idempotency key 只校验形状。
- **commit base 语义为调用方声明**：shared 内没有真实 revision/journal/ledger；
  `revision`/`journalSeq` 由调用方提供，真实账本/父链/校验和属 S1/S2 后端工作。
- **summary 无执行诊断**：warnings/errors 在纯计划中恒空；outputs/affected 的
  真实执行结果、失败 receipt、持久 fault 的产品化未实现。
- **测试边界**：纯单元/契约；无 StandaloneDb、真栈 e2e、worker/native、
  Onshape live 1:1（W0-B P1A / W0-C 仍 not-collected）、性能/取消。
- 任何未来把该内部模块提升为导出/RPC/产品行为，都需要批准的 AIRR/ADR + CCB +
  配对发布。

## 5. 不宣称

- 不宣称 S2-05 完成、AIRR 批准、D-R5/D-R6 已决、preview/commit 已产品化、
  planDigest 已在真实执行链生效、receipt 可持久化、冷缓存 fail-closed 已在产品
  验证、undo 组可用、P1-A/Phase 1/Onshape 1:1、Gate/Stage/release。
- 不宣称任何执行、持久化、事务、BIS、缓存、RPC 或下游传播行为已验证；本证据只
  覆盖 shared 内部纯计划/digest/校验/receipt 形状。
- Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。

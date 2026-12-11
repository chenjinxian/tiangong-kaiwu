# S2-06 Undo 组内部 schema 共享切片证据（2026-12-10）

> 状态：**Internal shared schema-slice evidence；不是 RPC、不是执行/持久化/事务、
> 不是 CommandJournal 接线、不是 push/autosave 实现、不是 undo 产品行为、
> 不是 Onshape 1:1、不是 Gate/release 证据。**
> 默认内部模块、**未导出**（不在 `src/modeling/index.ts`，不在 frozen public
> modeling surface），未接 RPC/执行器/CommandJournal/持久化/UI/能力开关；
> 未 commit/push。
> AIRR `AIRR-P1A-UNDO-GROUP-2026-12-08` 仍为 **Draft / Pending，Owner 未签字**；
> 本文件只记录工作树 schema 切片+证据，**不是 S2-06 完成/批准**。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。

---

## 1. 实现范围（仅 schema / 校验 / 纯计划）

新增 internal shared 模块（**不从 `src/modeling/index.ts` 导出**）：

- `luban-cad/packages/shared/src/modeling/history-undo-group.ts`
  - `HISTORY_UNDO_GROUP_SCHEMA_VERSION = 'map-history-undo-group/1'`。
  - `UNDO_GROUP_STATES = ['open', 'closed']`；
    `UNDO_GROUP_CLOSE_REASONS = ['commit', 'push-boundary']`；
    `UNDO_GROUP_MEMBER_KINDS = ['feature-op', 'direct-edit', 'sketch-edit',
    'variable-edit', 'tree-edit']`。
  - **`UndoGroupV1`**：`{schemaVersion, groupId, owner, base, state,
    closeReason?, idempotencyKey, members}`。
    - `groupId` 为 opaque、非数字/位置、prototype-safe 的组 id。
    - `owner = {userId, sessionId, workspaceRef, briefcaseId}`（per-user；
      与 command session 所有权键同形）。
    - `base` **直接复用 S2-05 `HistoryPreviewBaseV1`**
      `{schemaVersion, revision, journalSeq, rowsHash}`，由 S2-05
      `parseHistoryPreviewBaseV1` 解析；本切片不定义第二 base、不计算 `rowsHash`
      （无 rows 事实）。`revision`/`journalSeq`/`rowsHash` 三字段精确相等才算同
      base（`basePinEquals`）。
    - `members` 为**非空有序列表**；成员 `sequence` 必须连续 1..N 且等于数组
      位置；`planUndoGroupUndo` 的 undo 顺序为逆序（newest-first）。
    - `idempotencyKey` 为组级 open 幂等 key；`state='closed'` 时必须且只能带一个
      `closeReason`，`open` 时禁止携带。
  - **`UndoGroupMemberRefV1` / `UndoGroupMemberV1`**：只引用事实，不复制事实。
    - `opId`（opaque 命令 id）、`planDigest`（`sha256:` + 64 hex；S2-05 编辑计划
      成员使用其 `planDigest`，S2-03/04 的 intent/rows/summary 不复制）、
      `kind`（可成组的用户可见操作族）、`ownerUserId`（必须等于组 owner）、
      `base`（必须等于组 base）、`reversible: true`、可选
      `receiptIdempotencyKey`（S2-05 receipt 幂等 key 引用，不复制 receipt body）。
    - 存储成员额外带 `sequence` 与 `appendKey`（append 请求幂等 key）。
    - 严格解析拒绝任何额外字段（`rows`/`intent`/`summary`/`transactions`/`params`
      等一律 `history-undo/invalid-member`）。

### 1.1 组规则（纯校验）

| 规则 | 语义 | 稳定码 |
|---|---|---|
| 一组 = 一次 undo | 非空成员、确定顺序、关闭后才可作为一个 undo 单元 | `empty-group` / `group-open` |
| 同 owner | 每个成员 `ownerUserId` 必须等于组 `owner.userId` | `cross-user-member` |
| 同 base | 每个成员 base 必须精确等于组 base（不得跨 push/re-anchor） | `mixed-base` |
| 可成组命令 | 仅 5 个用户可见操作族；`reversible: true` | `invalid-member` / `irreversible-member` |
| 无重复 | 组内 `opId`、`planDigest`、`appendKey` 唯一 | `duplicate-member` / `duplicate-plan-digest` |
| 无跨组重叠 | 一个 `opId` 只能属于一个组；groupId 不得复用为不同内容 | `member-overlap` / `group-id-conflict` |
| 关闭后不可追加 | `closed` 组不可变 | `group-closed` |
| 已知成员 | 调用方提供权威 known-member 列表（命令 journal 事实）；未知即拒绝 | `unknown-member` |
| 幂等重放 | open：同 key+同内容返回原组；append：同 appendKey+同成员返回原组不变 | `idempotency-conflict`（同 key 异内容） |
| push 边界 | `push-boundary` 关闭只允许 forward-revert，不允许 session undo | `pushed-boundary` |

- **stale/执行语义不在此切片**：base 是否真实 stale、push 是否发生、命令是否已
  提交，均由 CommandJournal/后端提供；本切片只校验调用方声明的引用与状态。
- **无时钟/随机**：groupId/idempotencyKey 全部调用方提供；所有输出是输入的函数。
- **零部分结果、不突变**：失败不返回 `group`/`undoOrder`，恰好一条 path-addressed
  诊断；输入数组/对象只读（测试用 deep-frozen 输入验证）。

### 1.2 API（内部，未导出到 public modeling surface）

- `planOpenUndoGroup(request)`：打开组（含首个成员）。
- `planAppendUndoGroupMember(request)`：向 open 组追加成员（先幂等重放，后校验）。
- `planCloseUndoGroup(group, reason)`：`commit` / `push-boundary` 关闭。
- `planUndoGroupUndo(group)`：**一次 undo 的纯计划**，只返回 `undoOrder`（opId
  逆序）、并行 `planDigests` 和 `undoDigest`；不执行命令。
- `parseUndoGroupV1` / `validateUndoGroupV1` / `isUndoGroupV1`；
  `parseUndoGroupOwnerV1` / `parseUndoGroupMemberRefV1`；
  `computeUndoGroupDigestV1`（`sha256:` canonical group digest）；
  `ownerEquals` / `basePinEquals`。
- 常量/类型：`HISTORY_UNDO_GROUP_SCHEMA_VERSION`、`UNDO_GROUP_STATES`、
  `UNDO_GROUP_CLOSE_REASONS`、`UNDO_GROUP_MEMBER_KINDS`、
  `HISTORY_UNDO_GROUP_ISSUE_CODES`、`HistoryUndoGroupError`、`UndoGroupV1`、
  `UndoGroupMemberRefV1`/`UndoGroupMemberV1`、四个结果类型。

### 1.3 稳定错误码（新 `history-undo/*` 族，22 个）

| code | 含义 |
|---|---|
| `history-undo/unknown-version` | schemaVersion 缺失/不匹配 |
| `history-undo/invalid-request` | 请求信封/列表/未知键/兜底错误 |
| `history-undo/invalid-group` | 组形状、组 id、state、open 携带 closeReason、appendKey 重复 |
| `history-undo/invalid-owner` | owner 字段缺失/非字符串/未知键 |
| `history-undo/invalid-base` | S2-05 base 形状/revision/journalSeq/rowsHash 非法（映射自 S2-05） |
| `history-undo/invalid-member` | 成员形状/kind/planDigest/receipt key/额外事实字段 |
| `history-undo/invalid-sequence` | sequence 非正整数、不连续或与数组位置不一致 |
| `history-undo/empty-group` | 空成员列表/空组关闭/空组 undo |
| `history-undo/duplicate-member` | 组内或 known 列表重复 opId |
| `history-undo/duplicate-plan-digest` | 组内重复 planDigest |
| `history-undo/unknown-member` | 成员不在调用方提供的 known-member 事实列表 |
| `history-undo/cross-user-member` | 成员 ownerUserId 与组 owner 不同 |
| `history-undo/mixed-base` | 成员 base 与组 base 不同 |
| `history-undo/irreversible-member` | `reversible:false` 的命令试图成组 |
| `history-undo/group-closed` | 对 closed 组 append/再次 close |
| `history-undo/group-open` | 对 open 组执行一次 undo |
| `history-undo/group-id-conflict` | groupId 已被不同组/不同内容占用 |
| `history-undo/member-overlap` | opId 已属于其他组 |
| `history-undo/idempotency-conflict` | open/append key 重用但内容不同 |
| `history-undo/invalid-idempotency-key` | open/append key 非非空字符串 |
| `history-undo/invalid-close-reason` | close reason 缺失/未知 |
| `history-undo/pushed-boundary` | push-boundary 组不能 session undo，需 forward-revert |

本切片不引入第二套规则：base 解析复用 S2-05，S2-05 错误映射到
`history-undo/invalid-base`；成员只引用 S2-05 `planDigest`/receipt key，不复刻
S2-03/S2-04 计划规则。

## 2. 测试与验证（真实结果，2026-12-10 实际运行）

- 新 suite：`history-undo-group.test.ts` **43/43 PASS**。
- S2 系列回归（未改 S2-01..05 源码/测试）：
  - canonical `history-contract.test.ts` **50/50**
  - S2-01 `history-schema.test.ts` **32/32**
  - S2-02 `history-ports.test.ts` **22/22**
  - S2-03 `history-edit.test.ts` **26/26**
  - S2-04 `history-state.test.ts` **31/31**
  - S2-05 `history-preview.test.ts` **29/29**
  - S2-06 `history-undo-group.test.ts` **43/43**
  - 七 suite 合计 **233/233 PASS**。
- shared 全量：**68 files / 2370 tests PASS**
  （`corepack pnpm@10 --filter @luban-cad/shared run test`，含
  `tsc -p tsconfig.test.json && vitest run`）。
- shared build：**PASS**（`tsc`）。
- test 类型检查：**PASS**（`tsc -p tsconfig.test.json --noEmit`）。
- 新文件 scoped eslint：**PASS**（未跑/未宣称全仓 lint 无既存无关错误）。
- `tsconfig.test.json`：新增 `src/modeling/history-undo-group.test.ts` 一行。
- 覆盖：
  - 正例：open 组字段/序列/幂等 key/base/owner 完整 round-trip；append 序列
    N+1；commit close；一次 undo 逆序。
  - 空组：parse/open 组空成员拒绝；空组 close/undo 拒绝。
  - 重复：组内重复 opId、重复 planDigest、known 列表重复 opId。
  - 未知成员：open/append 不在 known-member 事实列表。
  - 跨用户：open/append/parse 三路径 `ownerUserId` 不同。
  - 混 base：open/append/parse 三路径 base 任一字段不同。
  - 关闭后追加：`closed` 组 append 拒绝；push-boundary 关闭同样拒绝。
  - 重叠组：opId 已在其他组时 open/append 拒绝。
  - 幂等重放：open 相同请求返回原组；append 相同 appendKey+成员（含组已关闭）
    返回原组不变；同 key 异内容拒绝。
  - 确定性：同请求两次 plan/parse/digest 完全一致；groupId 不生成、无时钟/
    随机；成员/状态/base 变化会改变 canonical digest。
  - 无突变：deep-frozen 组/请求输入在 open/append/close/undo 失败与成功路径均
    不被修改。
  - 失败零部分结果：失败无 `group`/`undoOrder`，单诊断，path 非空。
  - 不复制事实：成员严格键集与序列化断言不含 `rows`/`intent`/`summary`/
    `transactions`/`params`。
  - irreversible/kind 边界：`reversible:false` 与 internal/preview kind 拒绝。
  - push 边界：`push-boundary` 关闭可解析但一次 undo 拒绝
    (`history-undo/pushed-boundary`)。

## 3. 冻结确认（未 `--update`）

| 检查 | 结果 |
|---|---|
| `node scripts/check-modeling-freeze.mjs` | PASS：modeling-contract/1 + **36 modules**（sha256:1107c3542b1a…）；`history-undo-group.ts` 不在导出图/冻结表面 |
| `node scripts/check-contract-freeze.mjs` | PASS：Feature RPC 1.90.0（sha256:7ac34ebd…）、LubanRpc 1.1.0（sha256:f0992a0c…） |
| `node scripts/check-rpc-validator-freeze.mjs` | PASS（sha256:999a686d…） |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；仅 `WARN source.dirty=true`（工作树含本切片之外的未提交改动；release mode 会拒绝；本切片不发布） |

未改 `src/modeling/index.ts` 来导出本模块、未改 `interfaceVersion`、RPC、
backend/web/viewer、BIS/schema 迁移或能力账本总表；未改 S2-01/S2-02/S2-03/
S2-04/S2-05 源码与其测试；未新增 RPC/能力开关。

## 4. 仍开放 / 阻塞（不假实现）

- **AIRR 未批准**：`AIRR-P1A-UNDO-GROUP-2026-12-08` 仍 Draft/Pending；
  实现级 ADR（命令/journal/RPC schema）未完成；Onshape live 1:1 undo/redo/
  push/version 证据未采集。
- **CommandJournal 未接线**：真实 journalSeq/lease/actor/idempotency/receipt、
  group 持久化、高水位、append-only 事件、native undo 对账均未接入；本切片
  的 known-member 与 existing-groups 全部为调用方输入。
- **执行/持久化未做**：无 EditTxn、无 `BriefcaseTxns`、无 OpLog、无 BIS/iModel
  写入、无零写负例、无 ID 分配、无失败注入；`planUndoGroupUndo` 不执行 undo。
- **push/autosave 未做**：`push-boundary` 仅为纯状态/原因建模；真实 20s
  autosave、forward-revert/re-anchor、冷开/重开一致性未实现、未验证。
- **RPC/UI/能力未做**：无 RPC 方法、无 `interfaceVersion` bump、无 backend/web
  配对、无 UI、无能力开关；不启用任何产品行为。
- **协作未做**：只预留 per-user/session/workspace/briefcase 所有权；无多写者/
  OT/CRDT、无 server-authoritative 协作验证。
- **测试边界**：纯单元/契约；无 StandaloneDb、真栈 e2e、worker/native、
  Onshape live、性能/取消证据。
- 任何未来把该内部模块提升为导出/RPC/产品行为，都需要批准的 AIRR/ADR + CCB +
  配对发布。

## 5. 不宣称

- 不宣称 S2-06 完成、AIRR 批准、undo 组已产品化、一次操作一次 undo 已实现、
  CommandJournal 已接线、push 边界已实现、per-user undo 已完成。
- 不宣称任何执行、持久化、事务、BIS、缓存、RPC、UI 或协作行为已验证；本证据只
  覆盖 shared 内部纯 schema/校验/计划/digest 形状。
- Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。

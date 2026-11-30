# ADR-G2-08：Undo、Pull/Rebase 与缓存失效边界

> 状态：**Proposed under P1 route validation 2026-11-30；不是 ARB 签字、不是冻结、不是实现授权。**
> 日期：2026-11-30
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §2.5/§3.3、
> `STAGE-0-DECISION-REGISTER-2026-12.md` D20、S4/S5/S6、C3/C7、W4 CACHE、
> `ADR-G2-04-session-command-undo-ownership.md`、`AIRR-2026-12-C3-C7-UNDO-BOUNDARY-OPERATION-GROUP.md`、
> `AIRR-2026-12-CACHE-UNDO-INVALIDATION.md`。
> 影响面：前端 EditTxn/undo、后端 planner/cache、changeset push/pull、BIS 事务、
> 用户/标签页/会话隔离、旧文档迁移。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **一次用户操作可能跨多个 txn。** 特征求值、EDE indirect writes、几何写回
   可能产生多个 EditTxn；native undo 若逐 txn 记录，会把一次操作拆成多次 undo。
   C3/C7 已证应用层 operation group 可把一组 txn 绑定为一次 undo/redo。
2. **push 会切掉 undo。** native `startCreateChangeset` 立即清 undo；不能把
   “undo 跨 push”伪装成 native undo。跨 push 只能定义 forward revert/新版语义。
3. **raw applyChangeset 不安全。** S5 证明：apply 不跑 EDE 回调；重复 apply 会走
   reverse 分支回退数据；本地 pending 时 raw apply 会静默覆盖。必须走
   rebase-manager 序列并加 idempotency guard。
4. **rebase 后的 EDE 回调不保证派生一致。** S5 冲突 rebase：本地值胜出后，
   EDE 仍按 incoming 值写下游，最终 `B != A+1`；L2 必须在 pull 后重新计算
   derived state，不能信任 rebase 回调的间接写入。
5. **缓存与版本门是同一问题。** 当前 solved 坐标/特征输出缓存缺少
   params/config/solver/kernel/revision 锚点；旧文档、未知高版本、pull/undo 后
   可能返回 stale 结果。S6 证明 native 不 fail-closed，应用层必须门控。

## 2. 决策

### 2.1 应用层 operation group 是 undo 权威

- 每个用户/Agent 操作创建一个应用层 operation group；包含其所有 EditTxn、
  EDE indirect writes、几何写回和审计记录。
- 一组对应一次 undo/redo；失败/空组有明确语义：失败组不得留下半成功，
  空组不得产生 no-op undo 项；fatal 组失败后第一成员仍保持组语义。
- per user/tab/session 隔离；不同标签页/会话不得共享 undo 栈或写租约。
- preview 零写；Final preview 与 committed 结果必须可区分。

### 2.2 push 边界诚实

- push 使用 changeset/version 语义；native undo 不得跨 push 冒充。
- 跨 push 的“撤销”定义为 forward revert/new version，并记录到 changeset/
  audit；不得删除/改写历史 changeset。
- 每个操作记录 user attribution、opId、idempotency key；重复请求不得重复
  undo/写。

### 2.3 pull/rebase 安全序列

产品 pull wrapper 必须：

1. 先读本地未保存改动；未保存时禁止 pull（或显式 save/abandon，由用户确认）。
2. 使用 outer `BriefcaseDb.pullChanges`/等价 rebase-manager 路径；不得把
   raw `applyChangeset` 暴露为可重试产品操作。
3. idempotency guard：
   - 同 changeset id 已应用 → skip；
   - 同/低 index 但不同 id → stale/fork，拒绝；
   - parent id 不匹配 → out-of-order，拒绝；
   - 任何拒绝在 native 变更前发生。
4. `pullMergeReverseLocalChanges(false)` → `applyChangeset(next, fastForward=false)`
   → `rebaser.resume()`；不得跳过 reverse/resume。
5. pull 完成后**强制 L2 重新计算 derived state**（不信任 rebase EDE 间接写入），
   并重算/失效 cache。
6. undo 边界记录为 “after incoming”：本地 pending 被 reverse/reinstate 后，
   undo 回到 incoming 值，而不是 pre-pull 旧值；该语义必须可见/可测试。
7. 冲突本地改动：本地值可胜出，但所有派生输出必须按新值重算；若无法一致，
   fail-closed 并给结构化冲突报告。

### 2.4 版本门先于求值

- 求值前只读 `querySchemaVersion` + ECSQL 检查 schema/paramsVersion；
- 未知高 schema/params、缺失版本、legacy 1.0.0 → fail-closed；
- legacy 需显式 additive migration（含 `paramsVersion` 升级）后才允许 solve；
- native 自身不 fail-closed，不能依赖 native 导入/读取行为；
- 外部 SQL 直改不在支持路径。

### 2.5 缓存 key 与失效

- cache key 至少含：feature/port、`paramsHash`、`paramsVersion`、config id、
  suppression、kernel/solver id/version/schema、tolerance/seed、revision。
- pull/rebase/undo/redo/参数变更/配置切换/抑制变更必须失效相关 cache；
  不得只按 feature id 或时间戳缓存。
- solved state 使用独立 envelope（见 ADR-G2-06）；feature geometry cache 与
  solved cache 分离；不得让 diagnostics 与 consumed geometry 不同代。
- 旧/未知版本返回 fail-closed 或显式重算标记，不得静默用 stale 解。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 逐 native txn undo | 拒绝 | 一次操作被拆成多次 undo；C3/C7 已证不可接受 |
| 跨 push native undo | 拒绝 | `startCreateChangeset` 清 undo；语义不可实现 |
| raw applyChangeset 作为 pull | 拒绝 | 不跑 EDE、重复反向、覆盖 pending |
| 应用层 operation group + rebase-manager + L2 重算 | 采用 | S4/S5 本地证据；语义诚实、可测试 |
| 只按 feature id 缓存 | 拒绝 | config/solver/kernel/pull 变更会 stale |
| 版本门 + envelope/cache key | 采用 | S6/N9 证据；旧文档可 fail-closed/迁移 |

## 4. 后果

### 正面

- 一次用户操作一次 undo，失败/空组语义清晰；Agent 与人工共享同一 group。
- pull 不再静默覆盖/回退；重复/乱序/分叉可拒绝；rebase 后派生值一致。
- 缓存/旧文档行为可预测，支持冷开/undo/pull 的可复现验证。

### 负面/风险

- operation group 需要跨 txn/EDE 的应用层协调，不能只靠 native undo。
- pull 后 L2 全量重算可能有性能成本；需要增量/dirty closure 预算。
- undo 边界 “after incoming” 与用户直觉可能不同，需要 UI/文档明确。
- 旧文档迁移/参数版本升级是长期兼容负担。
- HubMock outer pull 已过，但真实 iModelHub 网络/OAuth/lock/归因尚未跑；
  HubMock/本地 rebase 证据不能替代真实 Hub 证据。

## 5. 证据

- S4：multi-txn/EDE indirect writes 一组一次 undo/redo；空组 no-op；push 清 undo。
- S5：本地 rebase 8/8；重复/乱序/stale/冲突/本地 pending；HubMock outer
  `pullChanges`（下载/lock/push/rebase）PASS；真实 iModelHub 网络/OAuth/lock/
  `userCreated` 归因 UNKNOWN。
- S6：read-only + temp 7 入口写/import 门 6/6；未知高版本/legacy/缺失版本/
  downgrade 在 native 前拒绝且零变更；产品入口 inventory 未完成。
- C3/C7：一次 undo 整组、失败无半成功；W4 CACHE。
- EDE manifest：`%TEMP%\p1-stage0-ede\run\STAGE0B-EVIDENCE-MANIFEST.txt`，
  SHA-256 `b8dde77f...fc17013`；temp-only。

## 6. 未决 owner/ARB 事项

- U7：undo authority/push/per-tab/per-user/跨 push；
- U10：EDE gating/pull；若失败是否改用应用层 edge store；
- U6：config overlay/cache/release identity；
- hub 真实 pull/push 的 lock/attribution/跨 push 证据。

## 7. 不宣称

- 不宣称跨 push undo 已实现；只定义 forward revert/new version。
- 不宣称真实 iModelHub pull/push 已通过；HubMock 不等于生产网络/OAuth/lock。
- 不宣称 S6 产品写入口/RPC 已封；temp gate 仅覆盖 7 个 element/relationship/
  import 入口。
- 不宣称缓存/旧文档迁移已产品化；S6/N9 仅为 temp 证据。
- 不勾 G0/G1/G2/G3；不替代 owner/ARB/法务签字。

# B4/C2 计数对账与重复扣除（2026-11-29）

> **状态：docs-only 更正记录，不是 Gate/批准/完成声明。**
> 本文纠正 Phase 20/21 公共文档中的 B4 aggregate 重复计数；不改变任何
> per-route canary 结果，不改变默认值，不宣称 B4/B6/C2/Gate 完成。
> 不包含私有源码路径、私有提交 SHA、token、宿主路径或 canary 归档路径。

## 0. 结论

早期 Phase 20/21 文档把“已有 Phase 9 基线路由”再次计入 B4 full-success/
exercised 的增量，导致公共计数偏高。逐 route 去重后的真实进度是：

| 时点 | 真实 B4 full-success 2xx | 真实 B4 exercised | 说明 |
|---|---|---|---|
| Phase 9 基线 | 4/50 | 5/50 | 4 条 business 2xx + 1 条 checkpoint auth-only |
| Phase 19 | 7/50 | 8/50 | +3 NV user writes |
| Phase 20 | **19/50** | **20/50** | Phase20 列表 13 条中 `nestedCreate` 是 Phase 9 已计路由；真实新增 **12 doc.write** |
| Phase 21 | **27/50** | **28/50** | Phase21 列表 9 条中 `PATCH /briefcases/:briefcaseId` 是 Phase 9 已计路由；真实新增 **8**（5 briefcase.write + 3 changeset.push） |
| Phase 22 | **39/50** | **40/50** | +12 doc.manage；不重复计 Phase9/20/21 |
| Phase 23 | **49/50** | **50/50** | +10 new doc.write；**只有 checkpoint PUT auth-only**；full C2 仍未完成 |
| Phase 24（2026-11-30） | **50/50** | **50/50** | checkpoint PUT 在隔离 action+write canary 中返回 **200 scheduled**（+1，composed；不是 full 50-route rerun）；B4U 仍 30/50 |
| **Phase 28 / B4 full C2（2026-11-30）** | **50/50** | **50/50** | **当前 HEAD 单隔离栈、分组顺序、单一聚合矩阵的 full C2 business allow/deny 重跑**：admin/editor 2xx 50/50，viewer/outsider 403 50/50；#38 仍为 `200 scheduled` scoped；B4U 仍 30/50，activation/B6/Gate 未宣称 |

- **B4U 仍为 30/50**（unit guard coverage；不采用 42/50 说法）。
- Phase 24 时点的 50/50 是 composed，不是 full 50-route rerun；Phase 28
  （2026-11-30）已在**当前 HEAD、单一隔离栈、分组顺序执行**下完成一次
  full C2 business allow/deny：admin/editor 2xx **50/50**、viewer/outsider
  403 **50/50**、missing/duplicates/deviations **0**、deny 无 mutation、
  聚合 50 route 全部 PASS。它仍**不是** B4 激活/B6/Gate 完成，也不把
  B4U 从 30/50 推进；#38 仍是 `200 scheduled`（无 worker/字节/readback）。
- Phase 23 后唯一非 2xx 是 checkpoint PUT（auth-only 404/409）；Phase 24 用
  `CHECKPOINT_GENERATION_ENABLED=true` 补齐其业务 2xx。checkpoint-worker 401
  route-pin 偏差和 checkpoint PUT 无 B7 audit row 仍记录为缺口。
- B4 per-route matrices 仍然有效：20C 的 119/119、21B 的 75/75、22C 的
  108/108、23C 的 96/96、23D 的 40/40 都是各自 route set 的检查，不是
  可相加的累计数。
- B6 19/19 composed、backlog 2、Gate 均不变；本文不构成 B4/B6/C2 完成。

## 1. 两次重复的来源

### 1.1 Phase 20 / Phase 9：`nestedCreate`

Phase 9 baseline 的 4 条 full-success 路由是：

- `POST /changesets`
- `PATCH /briefcases/:briefcaseId`
- `POST /changesets/:changesetId/groups`（nested group create）
- `PATCH /changesets/:changesetId`

Phase 20 的 13-route 列表包含 `nestedCreate`，它正是 Phase 9 已经计入的
`POST /changesets/:changesetId/groups`。因此 Phase 20 的真实新增是 **12
doc.write**，不是 13；Phase 20 后的真实累计是 **19/50 2xx、20/50
exercised**，不是 20/21。

### 1.2 Phase 21 / Phase 9：`PATCH /briefcases/:briefcaseId`

Phase 21 的 9-route 列表包含 `PATCH /briefcases/:briefcaseId`，它也是
Phase 9 baseline 的 4 条之一。因此 Phase 21 的真实新增是 **8**（5
`briefcase.write` + 3 `changeset.push`），不是 9；Phase 21 后的真实累计是
**27/50 2xx、28/50 exercised**，不是 29/30。

Phase 21 的 6 briefcase.write 中只有 5 条是 B4 的**新**路由；另 1 条是
Phase 9 已计路由。21B 的 75/75 仍然是对该 9-route 集合的有效检查，但
不能把 9 直接加到累计 full-success。

### 1.3 Phase 22：12 doc.manage

Phase 22 的 12 条均为 `doc.manage`，并明确跳过 Phase 9 已计的
`PATCH /changesets/:changesetId`。因此 Phase 22 可以按 **+12** 计入：

- Phase21 真实 27/50 + 12 = **39/50 full-success 2xx**；
- Phase21 真实 28/50 + 12 = **40/50 exercised**。

B4U 未因 Phase22 增加 unit coverage，保持 **30/50**。

### 1.4 Phase 23：10 new doc.write

Phase 23 的 10 条均为新 `doc.write`，没有重复 Phase9/20/21 基线路由：

- Phase22 真实 39/50 + 10 = **49/50 full-success 2xx**；
- Phase22 真实 40/50 + 10 = **50/50 exercised**。

B4U 未因 Phase23 增加，保持 **30/50**。23C 的 10/10 与 23D 的
range-fix 检查仍有效；没有 full 50-route rerun。

## 2. 当前 50/50 composed 与 checkpoint

50 条 action 路由中：

- **50** 条 business full-success 2xx（Phase 28 当前 HEAD full C2 重跑；
  Phase 24 先补齐 checkpoint PUT）；
- checkpoint PUT 的 200 只表示 **Hub 调度成功**（`state=scheduled` + queued/
  dispatched job），**不是**真实 checkpoint 字节、readback 或 NV 只读打开；
- Phase 28 已完成 50-route business allow/deny 全量重跑（单栈分组、单一聚合），
  但 checkpoint 业务允许仍用 owner 批准的 `200 scheduled` scoped 口径。

因此不要把 `50/50 current-HEAD C2` 写成“B4 完成”“B6 完成”或“Gate 通过”，
也不要把 checkpoint 的 scheduled 写写成 `state=successful`。B4U 仍 30/50；B6
19/19 composed；Gate 不变。Phase 22 的 39/40、Phase 23 的 49/50 是历史时点。

## 3. 哪些内容仍然有效

- 每个 Phase 的 route matrix 本身仍有效：Phase 20 20C（119/119 action +
  119/119 legacy）、Phase 21 21B（75/75 + 75/75）、Phase 22 22C（108/108 +
  108/108）、Phase 23 23C（96/96 + 96/96）与 23D（40/40 + 40/40）分别
  证明其 route set 的 allow/deny 行为。
- Phase 22 的 12/12 doc.manage qualification 有效，使真实累计在 Phase22
  达到 39/40；Phase23 的 10 条新 doc.write 使其达到 49/50；Phase24 的
  checkpoint PUT 隔离 canary 使其达到 **50/50 composed**，B4U 仍 30/50。
- B6 19/19 composed 不变；NV/extended-data/groups 仍 user-only；checkpoint
  service 非 OBO；Phase24 只有 Hub 调度写成功，没有真实 checkpoint 生成。
- B4U 30/50 不变；Phase 22/23/24 不增加 B4U unit coverage。
- 所有历史文本（Phase20 的 20/21、Phase21 的 29/30、Phase22 的 39/40、
  Phase23 的 49/50）保留为历史记录，但在当前/累计上下文必须附本文更正，
  不得继续把 49/50 当作当前 B4 计数。

## 3.1 Phase 28 full C2 最终运行（2026-11-30，私有隔离栈）

- 口径：当前 Hub HEAD + 未提交 ready-metrics diff；单隔离栈
  `p1-c2-canary`、分组顺序执行、单一 50-route 聚合矩阵；不复用历史 50/50。
- 结果：`allow2xxAdmin=50/50`、`allow2xxEditor=50/50`、
  `denyViewer403=50/50`、`denyOutsider403=50/50`、
  `guardAllow=50/50`（单独记录，不计 business allow）、
  `denyMutationUnchanged=true`、`missing=0`、`duplicates=0`、
  `deviations=0`；50 route 全部 `PASS`。断言 **40/40**、cleanup **11/11**。
- 分组：G1 P18 deny 侧 50/50（100 条 expected deny 日志）；G2 最小 P9
  #1/#5；G3 20C 16 路由；G4 21B 9 路由；G5 22C 12 路由；G6 23C 10 路由；
  G7 24 checkpoint PUT；G8 聚合/断言/清理。
- #38：admin+editor 均 **200**，checkpoint 恰好 1 行 `scheduled`、1 个
  `dispatched` job、0 binding、无 checkpoint bytes/readback；scoped
  limitation 已归档。
- 边界：service/OBO/legacy 未跑；B7 checkpoint PUT 无 write-audit、lock/
  briefcase/ext/group 无 audit、checkpoint-worker 401 route-pin、
  `CheckpointNotReady` 公开码为 generic `Conflict`、cross-user
  document-scoped 语义均作为 gap 记录，不是 C2 matrix 通过；B4U 仍 30/50，
  B4 activation/B6/Gate 未宣称。
- 运行 `c2-20261130015433-66efbc13` 为最终成功证据；此前 **4 次中断**均为
  harness 问题（checkpoint interval 上限、PowerShell `Start-Process` 管道、
  P9 deny 快照 null 断言、P22 fixture 未等待 `initialized` 导致全局快照
  漂移），不计产品通过；失败运行已 `down -v` 并保留 partial-no-claim。
  live 栈前后 hash 不变。

## 4. 参考

- [P1-STATUS §36–§39](./P1-STATUS-2026-11-25.md)（Phase 20/21/22/23 历史证据与当前收口）
- [P1-STATUS §41](./P1-STATUS-2026-11-25.md)（Phase 24 checkpoint PUT 50/50 composed 证据）
- [B4/B6 路由覆盖审计 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)（当前计数与 Phase23 行）
- [P1 总任务清单](./P1-MASTER-TASK-LIST-2026-11-29.md)
- [TEAM-BOARD](./TEAM-BOARD-2026-11-25.md)
- [B6 classification](./B6-NV-EXTENDED-GROUPS-CLASSIFICATION-2026-11-29.md)（B6 19/19 不变）

> 结束语：这是簿记/去重更正，不是功能回退。路线矩阵、源码修复和 live
> canary 结果仍按原 Phase 文档解释；只有累计 B4 计数按本文修正。

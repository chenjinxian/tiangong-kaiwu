# AIRR：G1 B7 锁与锁释放写审计（Proposed）

- 标题：B7 锁/锁释放写审计 — 同事务 `write_audit_events` 覆盖 lock acquire/release/delete 与 changeset locks-release
- 日期：2026-11-29
- Owner：平台/安全（Hub API + Security/Compliance）
- 关联：`G1-EXECUTION-PLAN.md` B7；`10-ARCHITECTURE-HARDENING-PLAN.md` B7；[B7 v1 AIRR](./AIRR-2026-11-23-B7-AUDIT-V1.md)；[B2.2 归因 AIRR](./AIRR-2026-11-24-B2.2-ATTRIBUTION.md)；[B4-B6 路由审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md) §5 D-12、§8.3 Phase 16/17/19；[P1-STATUS](./P1-STATUS-2026-11-25.md) §35；[EXCEPTIONS](./EXCEPTIONS.md) X-26；[AIRR 模板](./AIRR-TEMPLATE.md)
- 预计影响仓：私有 Hub（lock controller/service/relational repository、changeset 锁释放调用面、authz 写审计 writer、测试）。公共仓仅本 AIRR。**不改** `luban-cad/**`、`@luban-cad/shared`、MS/BFF/webhook-agent、native、官方 REST DTO 或 OpenAPI 路由。
- 是否需要 ADR：**Option A 否**（复用现有 `write_audit_events`、`write-audit.v1` writer 与受控事务，不新增 schema/公共契约）；**Option B 是**（resource 类型 CHECK/迁移；若需锁级 level/state 还需链 v2）。本 AIRR 不建议 B。

> 状态：**Proposed；未批准、未实现、未选定。** 需要 owner/ARB 决策；不改变任何默认值。
> 本文**不关闭 X-26，也不关闭 B7**；不勾选 G1 Gate，不构成安全/合规/发布批准。
> 文中的“当前”仅指 2026-11-29 对私有 Hub 的只读走查；所有设计/测试均为计划，不是结果。

---

## 0. 结论摘要

1. **缺口**：8 条 lock 写路由与 changeset locks-release 已挂 `WriteAttributionGuard`，但没有任何 lock 动作/审计行。Phase 16 证据显示审计只有 `briefcase.acquire` ×8；Phase 17 无 locks-release 行；Phase 19 backlog 仍为 lock/locks-release audit gap。
2. **锁是 briefcase 的可变子行状态机**（`active/released`、shared/exclusive、软删除），不是不可变资源。应审计“已提交的锁写事件”，而不是把锁行当前状态当审计事实。
3. **当前事务不齐**：`acquire`/`acquireBatch` 有单事务 + 每 iModel 咨询锁；单条 release 有事务但无咨询锁；release-chunk、release-all、DELETE、changeset 锁释放的批量更新不在事务内，changeset 释放计数还是更新后另读。
4. **建议（Proposed，未批准、未选定）：Option A**——按父资源粒度复用 `write_audit_events`：briefcase 范围锁写记 `businessRowType='briefcase'` + briefcase 行 UUID；changeset 锁释放记 `'changeset'` + changeset id。无需迁移，但无 per-lock objectId/level 细节。
5. **同事务设计**：归因上下文从 guard 进入 lock service；service 拥有一个事务；repository 增加接受 `EntityManager` 的内层方法；固定顺序“每 iModel 业务咨询锁 → 审计链咨询锁”；每个请求在确有 ≥1 行锁变更时只写一行审计；拒绝/404/0 行 no-op 不写。
6. **边界**：无 schema/DTO/shared/MS 变更；不是 WORM；不含 per-lock 细节；briefcase release/delete 的级联清锁审计另案；X-26/B7 保持 open。

---

## 1. 问题、范围与非目标

### 1.1 问题

B7 v1 的 `audit_events` 只覆盖授权决策；`write_audit_events` 目前只覆盖 changeset create/complete、briefcase create/acquire、named-version create/update/delete。锁的获取、升级、释放、批量释放与删除均没有审计行。结果是：

- 无法回答“谁在何时获取/释放/删除了某 briefcase 的锁、代表哪个服务/会话”；
- `releasedBy` 是请求体/响应字段，不能当审计身份；
- D-12 要求“至少覆盖 lock/release/NV、service actor、requestedBy/on-behalf、失败回滚”，当前 lock/release 未满足。

### 1.2 本切片范围（9 个写面）

| # | 入口 | 当前变更 | 当前事务/串行 | 当前审计 |
|---|---|---|---|---|
| 1 | `POST /imodels/{iModelId}/locks` | 单条 insert 或 shared→exclusive upgrade | 事务 + 每 iModel 咨询锁 | 无 |
| 2 | `PATCH /imodels/{iModelId}/locks` | 官方集合批：insert/upgrade/释放（`lockLevel:none`） | 事务 + 每 iModel 咨询锁 | 无 |
| 3 | `POST /imodels/{iModelId}/locks/batch` | 旧 batch，委托同一集合实现 | 同上 | 无 |
| 4 | `PATCH /imodels/{iModelId}/locks/{lockId}` | 单锁 upgrade；idempotent/降级请求不写 | 事务 + 每 iModel 咨询锁 | 无 |
| 5 | `POST /imodels/{iModelId}/locks/{lockId}/release` | 本人 active→released | 事务，无咨询锁 | 无 |
| 6 | `POST /imodels/{iModelId}/locks/release-chunk` | 本人 active 批量→released | **无事务** | 无 |
| 7 | `POST /imodels/{iModelId}/locks/briefcase/{briefcaseId}/release-all` | 该池号 briefcase 全部 active→released | **无事务** | 无 |
| 8 | `DELETE /imodels/{iModelId}/locks/{lockId}` | 软删除锁行 | **无事务** | 无 |
| 9 | `POST /imodels/{iModelId}/changesets/{changesetId}/locks/release` | changeset→briefcase 后批量释放，再统计 released | **无事务**；计数为更新后另读 | 无 |

锁行按 `(iModelId, briefcaseId 池号, objectId)` 建模；briefcase 池号不是 briefcase 行 UUID。锁行没有官方 owner 列；所有权由 briefcase 的 `userId` 判定。

### 1.3 非目标

- 不做 per-lock objectId/level/from-state 审计（除非 owner 选择 Option B/链 v2）。
- 不做 briefcase update/keep-alive/release/delete 审计，也不做其级联清锁的独立审计行（另属 briefcase 审计 gap）。
- 不做 extended-data/groups、checkpoint、storage、webhook 等其余高风险写审计。
- 不新增/修改官方 REST DTO、路由、状态码、OpenAPI、shared 契约、MS/BFF、native。
- 不做 WORM/DB 触发器/异地副本/保留期/legal hold/链头锚定；不改 `audit_events` v1。
- 不改任何默认值；不启用 enforce；不勾 Gate。

---

## 2. 当前架构事实（只读）

### 2.1 归因与审计基础设施

- 锁写 controller 已有 `@RequireWriteAttribution` + `WriteAttributionGuard`（Phase 16 已对 8/8 lock 路由做 live 验证，但当时无 lock 审计行）；`AUTH_WRITE_ATTRIBUTION_MODE` 默认 `off`，`shadow`/`enforce` 才在请求上挂 `WriteAttributionContext`（含 `actor`、`mode`、仅 enforce+OBO 有效的 `effectiveUserId`）。
- lock controller 目前只把 `requesterUserId`（enforce 时可为 OBO 用户）与请求体 `releasedBy` 传给 service；**归因上下文没有进入 lock service**。
- `write_audit_events`：`businessRowType` 受 CHECK 限制为 `changeset|briefcase|named_version`；`action` 是 `varchar(48)` 且**无 CHECK**；`businessRowId` 为 `varchar(64)`；无 `objectId/lockLevel` 列。
- 链为应用级 `write-audit.v1`：同一 `EntityManager` 事务、链咨询锁串行、`prevHash/entryHash`、仅插入端口。**不是 WORM**：无 DB 触发器、无异地副本/保留期/锚定。
- writer 语义：`shadow` 用 savepoint 隔离审计失败并保留业务结果；`enforce` 审计失败使调用方事务回滚。锁顺序被冻结为“业务资源锁先、审计链锁后”。
- `audit_events` 是另一张已冻结的决策链（`audit.v1`），**不得**把决策行当锁写审计，也不得原地扩字段。
- 现有源码注释明确：lock release 因“可能更新多行且无 per-row resource type”未纳入；扩展 action 列表不需要 schema 变更，但每条路径必须有同事务 writer。

### 2.2 事务现状与嵌套风险

- `acquire`/`acquireBatch` 在 repository 内自开 `runInTransaction` 并先取每 iModel 咨询锁；单条 release 有事务但无咨询锁。
- `releaseChunk`/`releaseByBriefcase`/`remove` 直接 `update`/`softDelete`，**无事务**；changeset 释放也走无事务的 bulk update，随后另读统计。
- TypeORM `dataSource.transaction` 会开新事务（不是 savepoint）。若在同一次请求里为审计再开一个事务，无法保证“锁行与审计同生共死”。必须把同一个 `EntityManager` 传入两种写。

### 2.3 复用矩阵

| 能力 | 现有实现 | 决策 | 理由 |
|---|---|---|---|
| 审计事实源 | `write_audit_events` + `write-audit.v1` | **复用/扩展 action** | 不建第二张写审计表 |
| 同事务 writer | `WriteAuditService.appendInTransaction` | **复用** | 已有 enforce/shadow 语义 |
| 归因来源 | `WriteAttributionGuard`/`WriteAttributionContext` | **复用** | 9 条写路由已挂守卫 |
| 事务 | `runInTransaction` | **复用** | service 持有一个事务 |
| 锁状态串行化 | 每 iModel 咨询锁（acquire/batch） | **扩展到释放/删除路径** | 固定锁顺序，减少 check-then-act |
| 每锁详情 | 无 | **本切片不新建** | Option A 的已知代价；B 另议 |

---

## 3. 选项与权衡

| 选项 | 做法 | 优点 | 缺点/风险 | 成本 |
|---|---|---|---|---|
| **A（建议）** | 父资源粒度：briefcase 范围锁写 `businessRowType='briefcase'` + briefcase **行 UUID**；changeset 锁释放 `'changeset'` + changeset id；action 用 `lock.*` | 无迁移，符合既有 CHECK；复用 writer/事务/归因；一个请求一行 | 无 per-lock objectId/level/from-state；批量折叠为一行；父行与锁动作语义需靠 `lock.` 命名区分 | 小；Hub-only |
| **B** | additive migration 将 `'lock'` 加入 `businessRowType` CHECK；`businessRowId` 用锁行 id，per-lock 写行 | 可定位具体锁行；批量/释放可按锁追溯 | 迁移/ADR；batch/release-all fan-out 行数与链锁持有时间放大；enforce 下 N 行任一失败需整批回滚，shadow 部分行语义复杂；仅换 id，仍无 level/from-state（要加字段则需链 v2 与重算/迁移） | 大；ARB |
| **C（窄）** | 只审计 changeset locks-release（`'changeset'`），其余 lock 路由全部延期 | 最小切片、最易 canary | 8 条 lock 写仍无审计；不满足 D-12 的 lock/release 最低覆盖；缺口最大 | 小但不达标 |

**建议：Option A（Proposed，未批准、未选定）。** 理由：D-12 的最低覆盖可在不新增 schema、不动公共契约的前提下达成；复用既有同事务 writer 与 guard；一个请求一行限制锁链热度和批量放大；若 Security/Compliance 要求 per-lock object/level 追溯，则 A 明确不足，须转 B 并补 ADR/链版本决策。

**Option A 的已知歧义**：`businessRowType='briefcase'` + `action='lock.release'` 表示“该 briefcase 的子资源锁发生释放”，不表示 briefcase 行被修改。查询方必须以 `action` 前缀 `lock.` 区分；此约定需写入审计查询文档/测试，避免把 lock 行误当 briefcase 变更。

---

## 4. 推荐方案（Option A）的事务与集成设计

> 以下全部为 Proposed；未实现。

### 4.1 归因上下文入口

- lock controller 在 `off` 时 `req.writeAttribution` 为 `undefined`；`shadow/enforce` 时传入 lock service。service 新增可选 `attribution?: WriteAttributionContext`，**只用于审计**，不改变所有权/响应语义。
- `releasedBy`（请求体）与 `X-Service-Name` 永远不是审计身份；审计 actor 只来自 guard 派生。
- 归因开启但缺少 `DataSource`/`WriteAuditService` 时 **fail closed 500**，与 Phase 19 named-version 语义一致；不能在归因开启时静默跳过审计。
- 在事务内解析父资源：pool number → briefcase 行 UUID；changeset 路由用 changeset 行 id。所有权断言与父行解析应在同一事务内完成（审计路径），避免 check-then-act；`off` 路径保持现状。

### 4.2 路由映射（action / 父资源）

| 入口 | action（建议） | businessRowType | businessRowId | 写审计条件 |
|---|---|---|---|---|
| `POST /locks` | `lock.acquire` | `briefcase` | briefcase 行 UUID | 实际 insert 或 upgrade ≥1 |
| `PATCH /locks` | `lock.batch` | `briefcase` | 同上 | 任一 insert/upgrade/release ≥1 |
| `POST /locks/batch` | `lock.batch` | `briefcase` | 同上 | 同上 |
| `PATCH /locks/{lockId}` | `lock.update` | `briefcase` | 同上 | 实际 upgrade =1；idempotent/降级无写则不写 |
| `POST /locks/{lockId}/release` | `lock.release` | `briefcase` | 同上 | `affected ≥ 1` |
| `POST /locks/release-chunk` | `lock.release_chunk` | `briefcase` | 同上 | `affected ≥ 1` |
| `POST /locks/briefcase/{id}/release-all` | `lock.release_all` | `briefcase` | 同上 | `affected ≥ 1` |
| `DELETE /locks/{lockId}` | `lock.delete` | `briefcase` | 同上 | 软删除 =1 |
| `POST /changesets/{id}/locks/release` | `lock.release_changeset` | `changeset` | changeset 行 id | `affected ≥ 1` |

- 所有 action ≤ 48 字符，无需迁移；TS `WRITE_AUDIT_ACTIONS` union 扩展即可。owner 可把 4 个 release action 收敛为 `lock.release`（D-L3），代价是丢失入口粒度。
- `releaseByChangeset` 的对外 `releasedCount` 现有语义是“更新后该 briefcase 全部 released 行数”（含历史 released），**本切片不改**；审计只依据同一 UPDATE 的 `affected`。

### 4.3 同事务与 manager 传递

- repository 增加/抽取接受 `EntityManager` 的内层方法（acquire/acquireBatch/release/releaseChunk/releaseByBriefcase/remove）；现有公开方法继续自开事务以保持 legacy 调用。**禁止嵌套 `dataSource.transaction`**。
- service 在 `attribution` 存在时：
  1. `runInTransaction(dataSource, manager => ...)`；
  2. 先取每 iModel 咨询锁（见 4.4）；
  3. 解析父行 + 所有权断言 + 执行锁变更（同一 manager）；
  4. 若确有变更，用同一 manager 调 `appendInTransaction`；
  5. 返回业务结果。
- repository 需返回内部变更摘要（`changed`/`changedCount`，不改公共 DTO），用于 0 行判定；不能只看“请求 2xx”。
- `off`（无 attribution）时不加包装、不取额外咨询锁、不写审计，legacy 响应逐字保持。

### 4.4 锁顺序

固定顺序：**每 iModel 业务咨询锁（`hashtext(iModelId)`）→ 审计链咨询锁（`lubancad.write_audit_events.chain`）**。禁止反向。

- acquire/acquireBatch 已是此顺序；审计在变更后追加，保持链锁最后。
- release/delete 当前无 iModel 咨询锁。审计路径建议补取该锁：使释放与获取/批量互斥，令 `affected` 判定稳定，并维持全局锁顺序。代价是同一 iModel 的锁写进一步串行、链锁持有时间包含释放扫描；这是时序/吞吐变化，不是响应语义变化，且 `off` 路径不变（D-L5）。
- changeset 锁释放同样先取每 iModel 锁（锁状态串行化），changeset 行只读；链锁最后。

### 4.5 基数、0 行与幂等

- **一个 HTTP 请求一行审计**（非每锁一行）：`lock.batch` 即使涉及多 object 也只写一行；释放 1000 把锁仍一行。
- **0 行/no-op 不写**：幂等释放、重复 DELETE 404、全 idempotent batch、audit 前被拒绝的请求均无行。审计只记录已提交的实际锁行变更，符合现有 `decision='committed'` 约束。
- 并发重复释放：只有一个事务 `affected ≥ 1`，另一个 0 行且不写审计；不产生重复事实。
- 失败/冲突（409）回滚：同事务内锁行与审计一起消失；不写“失败审计”。

### 4.6 拒绝/404 路径

- guard 的 401/403、iModel/briefcase/lock/changeset 404、所有权 403、锁冲突 409 均不产生已提交的锁变更 → **零审计行**；由 authz 决策/安全日志覆盖，不写入 `write_audit_events`（该表无 `denied` 决策值）。
- DELETE 已删除/不可见锁 → 404，零审计；与 Phase 19 NV missing DELETE 口径一致。

### 4.7 shadow / enforce

- 复用 `AUTH_WRITE_ATTRIBUTION_MODE`：`off` 不写；`shadow` 尽力写、savepoint 失败回滚审计行但保留锁变更；`enforce` 审计失败抛错、整个事务回滚（无锁行、无审计行）。
- shadow 的 actor 可能是 `unknown`/`legacy_service_account`（与现有写审计一致）；enforce 下这些用户面锁路由已由 guard 要求用户/OBO，正常路径 actor 为 `user`/`user_via_service`。
- 不新增独立默认开关。若 owner 要单独灰度 lock 审计，可加可选开关，但**默认必须 off/shadow 且不改现有默认值**；本 AIRR 不提议。

---

## 5. 失败、回滚与边界

- **enforce 审计失败**：同一事务回滚该请求的全部锁行变更；无部分锁状态、无孤儿审计行。HTTP 错误由现有异常映射（审计基础设施缺失为 500）；不返回假成功。
- **shadow 审计失败**：savepoint 仅回滚审计插入；锁行按 legacy 提交；日志只含错误类名/action，不含 token/SAS/OBO。
- **已提交审计行**：append-only；后续请求回滚不删除、不补偿、不产生空洞（同事务保证 seq 连续）。历史锁行后续被清理不影响审计行。
- **父行后续删除**：`write_audit_events` 无 FK；审计行保留父 UUID。briefcase/changeset 软删除期间仍可解析；硬删除后 UUID 仍是审计事实，只是不可再 join。
- **回滚/迁移**：Option A 无 schema/迁移，因此无 down-migration 声明；关闭归因即停止新增行，历史行保留。Option B 若实施，迁移 down 必须在表非空时 fail closed（沿用现有模式），不得声称已具备 down/归档能力。
- **无 WORM**：仅应用级哈希链；DB owner 可改行/重写链；无异地副本、保留期、legal hold、链头锚定。锁审计行不会自动随 released 锁清理而删除。
- **不覆盖**：briefcase 级联清锁、briefcase update/keep-alive/release/delete 审计、per-lock 细节、查询/校验 API（当前 `write_audit_events` 只有写入端口）。

---

## 6. 测试与证据计划（未执行）

### 6.1 单元/契约

1. 同 manager：mock/spy 断言锁变更与审计插入使用同一个 `EntityManager`，不新开事务。
2. enforce 失败：审计插入抛错 → 锁变更回滚、无审计行、HTTP 5xx。
3. shadow savepoint：审计失败 → 锁变更提交、审计行回滚、日志无敏感值。
4. 0 行：幂等释放、全 idempotent batch、重复 DELETE 404 → 零审计。
5. 拒绝/404：无身份/错误用户/缺失资源 → 零审计（与 authz 日志区分）。
6. fail-closed：attribution 存在但 writer/DataSource 缺失 → 500，无锁行。
7. 映射：9 个入口的 action、`businessRowType`、briefcase 行 UUID（非池号）/changeset id 断言。
8. 锁顺序：每 iModel 咨询锁先于链咨询锁（SQL 调用序）。
9. 链：action 长度/字符满足 varchar(48)，resource 符合现有 CHECK，hash 规范不变。

### 6.2 路由元数据

- 9 条写路由均保留 `WriteAttributionGuard` 与 opt-in 元数据；B4 `@RequireAction` 50/50 目录不变；无新增路由/OpenAPI 变化；B6 8 条 lock 路由与 5 条 changeset handler 计数不变。
- 断言这些路由的 action 元数据与审计 action 映射一一对应，防止后续漂移。

### 6.3 隔离 live canary（未跑）

环境：fresh Postgres + 真实 Hub 进程；真实 JWT/ACL；A/B 两用户 + viewer/outsider；A 的 iModel/briefcase；需要时使用真实 service token/OBO。**不碰 live、不部署、不启用生产 enforce。**

| # | 用例 | 预期 |
|---|---|---|
| 1 | owner A 各写路由成功 | 2xx/201/204；每次成功恰好 1 行审计（批量也 1 行） |
| 2 | viewer/outsider 各写路由 | 403，零审计行 |
| 3 | B 改/释放/删除 A 的锁 | 403，零审计行 |
| 4 | batch 混合 acquire/release | 1 行 `lock.batch`；全 idempotent 重放 0 行 |
| 5 | release-chunk / release-all / changeset 释放 | 各 1 行；重复 0 行；changeset 行 `businessRowType='changeset'`、id=changeset id |
| 6 | DELETE | 204 + 1 行；重复 404 + 0 行 |
| 7 | DB 审计行 | action/resource 合法；seq 连续、prevHash 链接有效；actor 字段正确；无 token/SAS/OBO/email |
| 8 | 并发（8–12 路同 iModel） | seq 连续无分叉；锁状态符合矩阵；无 500；链可校验 |
| 9 | shadow 故障注入 | 锁业务 2xx 保留；审计行缺失/回滚；无敏感日志 |
| 10 | enforce 故障注入 | 锁行全部回滚；无审计行；5xx |
| 11 | legacy baseline（attribution off） | 与改造前相同状态/锁行；**零**审计行 |
| 12 | 卫生 | 无 invalid-UUID/22P02/QueryFailed/append-only 违规；隔离栈清理；live hashes 未变 |

> `write_audit_events` 当前无查询/verify API；链校验需用测试侧校验器或 DB 查询，不得把“无 API”写成“无证据”。

### 6.4 证据诚实

- 本 AIRR 不提供任何测试计数或 canary 结果；实现后必须记录真实命令、环境、通过/失败。
- 单元不能替代 live；live 不能替代生产；`shadow` 不能写成 `enforce`。
- 不宣称 B7/X-26/Gate 通过。

---

## 7. 跨仓与契约影响

| 仓/层 | 契约 | schema/迁移 | 路由/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| 私有 Hub | 无公共 DTO 变化；仅内部 action union/repository 方法 | **Option A 无**；B 有 additive 迁移 | 无新路由 | unit + route metadata + 隔离 canary | 随 Hub 正常发布 |
| `luban-cad/**` | 无 | 无 | 无 | 无 | 无 |
| `@luban-cad/shared` | 无 | 无 | 无 | 无 | 无 |
| MS/BFF/webhook-agent | 无 | 无 | 无 | 无 | 无 |
| 公共仓 | 仅本 AIRR | 无 | 无 | 无 | 无 |

- `INTERFACE-FREEZE-MATRIX` 无新条目；官方 REST DTO/OpenAPI 不变。
- Option B 需 ADR + 迁移 + ARB；若还需锁 level/from-state，需链 v2/新字段决策，不得原地改 `write-audit.v1`。
- 公共仓不编辑 `docs/README.md`（由 controller 统一索引），本文件是唯一新增资产。

---

## 8. Owner、审批与待决事项

| 角色 | 责任 |
|---|---|
| 平台/安全（Owner） | 方案取舍、风险接受、灰度/回滚批准 |
| Hub API Owner | 事务/repository/service/测试实现 |
| Security/Compliance | per-lock 细节、action 语义、保留期、审计 sink 可接受性 |
| ARB | Option B 或链/审计语义变更的审批 |
| Data/DB（建议参与） | 链锁热点、批量体积、保留/清理 |

| # | 决策 | 建议 | 失败判据 |
|---|---|---|---|
| D-L1 | A/B/C 选择 | A（Proposed） | 无法满足 lock/release 最低覆盖 |
| D-L2 | 是否要求 per-lock objectId/level | 本切片否；若要求则 B+ADR | 审计无法回答具体锁对象 |
| D-L3 | action 粒度 | 保留 8 个 `lock.*` action（9 入口；batch 共用） | 仅 `lock.release` 导致入口不可辨 |
| D-L4 | 0 行/no-op 是否审计 | 不写 | 有已提交锁变更却无行 |
| D-L5 | 释放/删除是否补 iModel 咨询锁 | 是（审计路径） | 死锁/不可接受延迟 |
| D-L6 | briefcase 级联清锁是否纳入 | 否，另案 | 级联释放无归因被接受 |
| D-L7 | `write_audit_events` 查询/校验面 | 另立实现决策 | 安全/运营无法取证 |
| D-L8 | 保留、体积、sink | 本 AIRR 不定；需 Data/Security | 无界增长或不可保留 |
| D-L9 | 灰度方式 | 复用 off→shadow→enforce；不新增默认 | 未批默认变更 |

**Open questions**：per-lock 追溯是否合规硬要求？锁写频率/单次 release-all 规模？审计行保留多久、是否需独立 sink？是否需要 `on-behalf/requestId`（本表当前无这些列）？是否接受 `lock.*` action 与父行审计共用表？

---

## 9. 明确不宣称

- **未实现**、未批准、未选定、未提交私有仓源码；本文件只是 Proposed AIRR。
- **不关闭 X-26，也不关闭 B7**；不是 WORM、不是全量高风险审计、不是合规审计。
- 不宣称 G1 Gate/发布/安全/合规批准；不改变任何默认值或配置默认。
- 不宣称 per-lock object/level、级联清锁、briefcase 其他写审计、查询/校验 API 已完成。
- 不宣称任何单元/canary/生产证据；§6 全部是计划。
- 不宣称 `releasedBy`/body/X-Service-Name 可作为审计身份；身份只来自已验证归因。

---

## 10. 评审结论

- 复用矩阵：完成（复用 `write_audit_events`/writer/guard/事务/锁串行化；无第二审计栈）。
- 跨仓影响：Hub-only；公共契约/schema（Option A）不变。
- P0 例外：**X-26 保持 open**；本切片若实现只收窄 lock/release 缺口，不关闭 B7。
- ADR：Option A 不需要；Option B 需要（迁移 + ARB）。
- Owner 签字：无。
- 结论：**Proposed；待 owner/ARB 就 D-L1..D-L9 决策；未批准、未实现。**

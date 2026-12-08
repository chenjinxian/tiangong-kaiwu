# B6 Named Version / 扩展数据 / Changeset 分组分类决策包（2026-11-29）

> **状态：Proposed，未批准、未选择、未实现。**
> 本文件是决策包，不是 AIRR/ADR 批准，不是 B6 完成声明，不是 Gate 记录。
> 文中的建议只用于 owner/ARB 讨论；在 owner/ARB 正式选择前，不改变任何
> 默认值，不新增/修改服务身份、OBO、scope、路由、迁移或测试。
>
> **编号说明**：本文件的 D-2/D-6 专指 B4-B6 路由覆盖的 owner 决策
> （`version.write`/`doc.manage` OBO 范围；NV/extended-data/groups 分类），
> 不是 B6 P4b 中同号的 service-token transport/KMS 决策，也不是 B2.2 的
> historical attribution backfill D-6。引用时必须带“B4-B6 D-2/D-6”。
>
> 关联：[D-2/D-6 登记](./P1-MASTER-TASK-LIST-2026-11-29.md) §8.1、
> [B4/B6 路由覆盖审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)、
> [B6 P4b/退役 AIRR](./AIRR-2026-11-24-B6-P4B-AND-RETIREMENT.md)、
> [B6 数据面 P3 AIRR](./AIRR-2026-11-23-B6-DATA-PLANE-P3.md)、
> [B2.2 归因 AIRR](./AIRR-2026-11-24-B2.2-ATTRIBUTION.md)、
> [B4 Write/Share/Link AIRR](./AIRR-2026-11-24-B4-WRITE-SHARE-LINK.md)、
> [B7 审计 v1 AIRR](./AIRR-2026-11-23-B7-AUDIT-V1.md)、
> [接口冻结矩阵](./INTERFACE-FREEZE-MATRIX.md)、
> [契约变更板](./CONTRACT-CHANGE-BOARD.md)、[EXCEPTIONS](./EXCEPTIONS.md)。

## 0. 摘要

本决策包处理四个**不同**但常被混写的对象：

1. **Named Version 写**：`POST/PATCH/DELETE namedversions`（3 条用户写路由）。
2. **Named Version checkpoint PUT**：`PUT .../checkpoint`；它已有 user JWT 或
   **签名 modeling-server service**（`data.checkpoints.write`，无 OBO）通道，
   必须与 NV 写分类分开。
3. **Changeset extended-data 写**（6 条路由）。
4. **Changeset groups 写**（7 条路由：2 条 nested + 5 条 `/changesetgroups`）。

当前事实：NV create/update/delete、extended-data、groups 仍 **user-only**，
没有 service 通道、没有 OBO 交换；Phase 19 已为 NV create/update/delete 加
同事务 `write_audit_events` 行并取得 live allow/deny；Phase 20 的 20C 已
覆盖 extended-data 6 + groups 7（13/13 user-only 子集，20C 总 16 条含 NV 3
reference），但 ext/groups 仍无审计。checkpoint PUT 是唯一的签名 service
通道，但**无 OBO、无成功写证据**，且不被计入 B6 19/19 composed。D-2/D-6
只有建议，没有 ARB 签字。

> **范围提示（Phase 21）**：Phase 21 的 briefcase keep-alive/DELETE 与
> 6 条 `briefcase.write` + 3 条 `changeset.push` 属于 **B6 owner-route/
> service+OBO 范围**，不属于本决策包的 NV/extended-data/groups 分类；
> B6 **19/19 composed 不变**。本决策包不因 Phase 21 改变 Proposed D 或
> D-2/D-6 未决状态。

**建议（Proposed，未选择）**：采用 **D. 按路由拆分**：
- NV create/update/delete：暂保持 **A. user-only**，直到 D-2 对 OBO 范围作出
  ARB 决定；
- extended-data / changeset groups：在 AIRR/ADR、审计扩展和隔离 canary 后，
  走 **B. service + OBO enforce**；
- checkpoint PUT：保留现有 **C. 签名 service-scope** 通道，明确它不是 OBO
  owner 路由，也不作为“NV 已服务化”的证据。

该建议不授权实现，不改变默认值，不勾 Gate，不宣称 B6 完成。

## 1. 当前默认与覆盖边界

| 项 | 当前值/状态 | 来源 |
|---|---|---|
| B4 action 元数据 | `AUTHZ_ACTION_METADATA=legacy`（默认）；`@RequireAction` 50 条但默认 inert | B4-B6 审计 §0/§2 |
| B4 写语义 | `AUTHZ_WRITE_SEMANTICS=manage_compat`（默认）；`write` 单独不改变 legacy 路由守卫 | 同上 |
| B4 enforce | `AUTHZ_ENFORCE=off`（默认） | 同上 |
| B6 service clients | `AUTH_SERVICE_CLIENTS_ENABLED=off`（默认）；`shadow` 才验证签名 service token | 同上 |
| B6 归因 | `AUTH_WRITE_ATTRIBUTION_MODE=off`（默认）；`enforce` 非默认 | 同上 |
| 公开 mutation | 100 handlers / 100 unique paths（scoped） | 同上 |
| service-enabled | 27（22 公开 + 5 internal） | 同上 |
| B6 服务+OBO | 19/19 **composed**（6 briefcase + 8 locks + 5 changeset handlers）；不是单次 run | 同上 |
| OBO closed scope | 仅 `doc.read`、`doc.write`、`briefcase.write`、`changeset.push`；`version.write`/`doc.manage` 不在其中 | B4 AIRR §8.2、B4-B6 §2.3 |
| data scope | 10 个 closed `data.*` scope；**无 `data.namedversions.write`**；无 `data.locks.write`；checkpoint 有 `data.checkpoints.write` | B6 P3 §4.1、B4-B6 §3.4 |
| 服务 scope 绑定 | service-wide，未绑定单 iModel；跨 iModel 200 是 known gap（D-8） | B4-B6 §5 D-8 |
| 审计 | Phase 19 新增 NV create/update/delete + changeset.complete 同事务行；Phase 20 ext/group audit delta **0**（无 ext/group audit actions）；已有 briefcase create/acquire + changeset.create；仍缺 lock/locks-release、briefcase update/keep-alive/release/delete；`/file` initiate 是 read/presign，不计入；B7 v1 不是 WORM；lock/release AIRR Proposed | B7 AIRR §8、B4-B6 §5 D-12、P1-STATUS §36、[B7 lock AIRR](./AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md) |
| Gate | G0 NO-GO；G1 0/15；G2 未冻结；G3 未开始 | P1-STATUS §10.4 |

## 2. 逐路由现状

### 2.1 Named Versions（NV）

| 路由 | action/legacy | service/OBO | 当前证据 | 缺口 |
|---|---|---|---|---|
| `POST /imodels/{iModelId}/namedversions` | `version.write`；legacy `IMODELS_MANAGE`；W=Y | 无 service 通道；有 OBO/归因元数据但**不可交换** | `createdBy=req.user.id`；service token + OBO 在 shadow/enforce 实测 **401**；Phase 19 live：admin/editor **201**，viewer/outsider 403；同事务 nv.create audit | `version.write` 不在 OBO；MS 不分类 NV 写；**仍 user-only/no service**；无 OBO；checkpoint 通道不适用 |
| `PATCH /imodels/{iModelId}/namedversions/{versionId}` | `version.write`；legacy `IMODELS_MANAGE`；W=Y | 无 service；Phase 19 起有内部归因 opt-in（`WriteAttributionGuard`，不构成 OBO 交换） | 用户 JWT RBAC；Phase 19 live：admin/editor **200**，viewer/outsider 403；missing **404 `NamedVersionNotFound`**；同事务 nv.update audit | 无 service/OBO；no OBO live；仍 user-only |
| `DELETE /imodels/{iModelId}/namedversions/{versionId}` | 同上 | 无 service；Phase 19 起有内部归因 opt-in（不构成 OBO 交换） | 用户 JWT RBAC；Phase 19 live：admin/editor **204**，viewer/outsider 403；missing/soft-deleted **404**；顺序 **204→404**、并发 **204+404**、一个软删除行/一个 delete audit fact | Hub 本地扩展；无 service/OBO；仍 user-only；missing DELETE 修复不改变分类 |
| `PUT /imodels/{iModelId}/namedversions/{namedVersionId}/checkpoint` | user：legacy `IMODELS_MANAGE`，action 模式 `version.write`；service：`data.checkpoints.write` | **签名 modeling-server service**；显式 default-deny `route-scope-authorized` opt-in；pin `modeling-server`；`allowLegacyApiKey:false`；**无 OBO** | P6/P9 auth probe：admin 404 `NamedVersionNotFound`、outsider 403、signed MS 404、anonymous 401、malformed 400；Phase 19 19B：admin/editor **409 handler-reached**，viewer/outsider 403，missing 404；worker 无 scope **401 `Invalid service token`**（route pin 只允许 modeling-server，fail-closed deviation，不是 pass）；**无成功写** | 无成功 checkpoint 写；无 OBO；GET 仍 shared-key legacy（X-27）；D6 native worker/G-H3 未解 |

> **关键区分**：checkpoint PUT 是**系统/调度路由**（签名 service scope），不是
> owner 写的通用服务化；不能拿它证明 NV create/update/delete 已支持 service。
>
> **Phase 19 更新（不改变分类）**：NV create/update/delete 现在有 19B/19C
> live allow/deny 和同事务 `write_audit_events` 行；missing/已软删除 DELETE
> 返回 404，顺序/并发 delete 为 204/404。它们仍是 **user-only、无 service/
> OBO**，因此选项 A 的事实基础更新，但 D-2/D-6 仍未选择/批准；checkpoint
> 仍无成功写。

### 2.2 Changeset extended-data（6 条）

| 路由族 | action/legacy | service/OBO | 当前证据 | 缺口 |
|---|---|---|---|---|
| extended-data：`POST .../changesets/{changesetId}/extendeddata`、`POST .../extended-data`、`PATCH .../extendeddata`、`PATCH .../extended-data`、`DELETE .../extendeddata`、`DELETE .../extended-data` | `doc.write`；legacy `IMODELS_MANAGE`；W=Y | **无 service；无 OBO** | handler 读 `req.user`；官方形态 `createdBy=req.user?.id`，本地形态 `req.user.id`；Phase 20 20C live：admin/editor 2xx、viewer/outsider 403；missing DELETE **404 `ChangesetExtendedDataNotFound`**；仍无 audit | B6 明确 legacy-user-write；G-A5/G-C3；MS 归因不分类 `extendeddata`；无 audit；仍 user-only |

### 2.3 Changeset groups（7 条）

| 路由族 | action/legacy | service/OBO | 当前证据 | 缺口 |
|---|---|---|---|---|
| nested：`POST .../changesets/{changesetId}/groups`、`DELETE .../groups/{groupId}` | `doc.write`；legacy `IMODELS_MANAGE`；W=Y | 无 service；无 OBO | Phase 20 20C live：admin/editor 2xx、viewer/outsider 403；missing/repeat DELETE **404 `ChangesetGroupNotFound`**；仍无 audit | 无 service/OBO；仍 user-only；无 audit |
| `/changesetgroups`：`POST /imodels/{iModelId}/changesetgroups`、`PATCH .../{id}`、`DELETE .../{id}`、`POST .../{id}/changesets/{changesetId}`、`DELETE .../{id}/changesets/{changesetId}` | 同上 | 无 service；无 OBO | Phase 20 20C live：5 条纳入 16-route 矩阵；admin/editor 2xx、viewer/outsider 403；missing/duplicate 4xx 或预期 idempotent 204、零 mutation | G-A5/G-C3；无 audit；仍 user-only |

> 合计 **6 + 7 = 13 条**：全部 user-JWT-only；Phase 20 的 20C 已给出
> user-only live allow/deny（13/13 doc.write 子集），但仍无签名 service
> token/OBO，也无 `write_audit_events` 行。cross-user 写为 document-scoped
> 是待 owner/ARB 裁决的安全语义问题。

## 3. 问题定义（D-2 / D-6）

### 3.1 D-2：`version.write` / `doc.manage` 是否进入 OBO closed scope

- 当前 OBO closed scope 只有四个 action：`doc.read`、`doc.write`、
  `briefcase.write`、`changeset.push`。
- `version.write` 是 4 条 NV 路由的 action 元数据，但**不在 OBO**；
  `doc.manage` 同样不在 OBO。
- 若要让 MS 以“服务身份 + 用户 OBO”写 NV，必须：
  - 由 ARB 批准把 `version.write`（或明确映射 `doc.write`）纳入 OBO；
  - 做 additive scope/迁移、DB CHECK/allowlist、接口冻结矩阵更新；
  - 处理 P4b 与 Hub 路由元数据之间的映射不一致（见 §8）。
- B4-B6 D-2 的建议是“本阶段不进；NV 维持 user-only；若 MS 需要 NV OBO，
  另立 ADR/迁移”。**这是建议，不是批准。**

### 3.2 D-6：NV / extended-data / groups 的 user-only vs OBO

- B4-B6 D-6 建议：extended-data/groups 先 user-only；NV create/update/delete
  维持 user-only，待 D-2 后决定是否 OBO `version.write`；checkpoint PUT 的
  签名 service 通道已存在（`data.checkpoints.write`，无 OBO），但不得据此
  宣称 NV 写已服务化。
- 现状与此建议基本一致，但**没有任何 ARB 选择**；因此这些路由仍是“未分类
  完成”的状态，而不是“已决定 user-only”的最终契约。
- owner 角色（文档口径）：D-2 = ARB + Hub API + Security；
  D-6 = Hub API + Platform/Security + MS。

## 4. 选项与后果

### A. 保持 user-only

**行为**：NV create/update/delete、extended-data、groups 全部只接受 user JWT；
service token 一律 401/403；checkpoint PUT 继续走独立签名 service 通道。
不新增 OBO action、不新增 service scope、不新增迁移。

**优点**
- 与当前 de facto 行为一致，风险和改动最小；
- 避免在未批准的 OBO 范围上做迁移；
- 用户归因直接（handler 使用 `req.user`），不需要“service + on-behalf”语义。

**代价/后果**
- MS/后台服务无法为这些对象执行 owner 写；任何“服务化写”需求会被 401/403；
- Phase 19 已给 NV create/update/delete 加同事务 `write_audit_events`；但
  extended-data/groups 仍无审计行，B7/X-26 缺口仍在；
- B6 C3 不能宣称完成；B4/B6 路由分类仍需显式记录；
- 如果某条路由实际已有 service 依赖，必须显式登记并阻止，不得默认放行。

**需要的工件**
- owner 决策记录/AIRR 实现记录，明确“user-only”是分类而不是遗漏；
- 路由级 allow/deny + service-token 401 负例；
- NV 审计已由 Phase 19 补；extended-data/groups 若继续无 audit，需在
  B7/例外中显式接受，不得静默；
- 无公共 DTO 变更；无 scope 迁移。

### B. service + OBO enforce（全部三类）

**行为**：三类写路由接受签名 service token + OBO 用户；enforce 下要求
owner/on-behalf 用户、service scope、route scope/pin；写入归因
`user_via_service`；审计记录 actor/onBehalfOf。

**优点**
- 与 P4b owner-route 原则一致：owner 路由 = user JWT 或 service + OBO；
- 适合 MS/worker/后台为用户执行 NV/extended/groups 写；
- 可与 P15/P16/P17 的 enforce 矩阵复用测试方法。

**代价/后果**
- **NV 需要 D-2 批准**：`version.write` 不在 OBO；P4b 曾提 OBO `doc.write`，
  与 Hub 路由 `version.write` 不一致，必须先解决映射；
- extended-data/groups 虽用 `doc.write`（已在 OBO），但没有 service 通道/
  data scope/pin；需要证明 scope 与资源绑定；
- 需要 additive OBO scope/迁移、DB CHECK/allowlist、接口冻结矩阵、
  MS OBO/归因代码与 canary；
- D-8 未解决前，service token 仍 service-wide，跨 iModel 200 是已知缺口；
- 若审计未扩展，仍无法满足 B7 高风险写要求。

**需要的工件**
- ARB 对 D-2/D-6 的明确裁决；AIRR + ADR（若新增 OBO action/服务契约）；
- OBO scope 迁移、allowlist、接口冻结/契约变更板（如触发）；
- MS 侧 OBO 传输/归因；B7 审计扩展；
- 隔离 fresh stack 的 enforce + shadow 矩阵；
- 回滚开关（attribution/OBO/service clients）与 C10 生产激活审批。

### C. service-scope-only（全部三类）

**行为**：接受签名 service token，用专用 `data.*` scope + pin 访问；不做
OBO；服务 actor 直接写，`createdBy`/actor 由 service principal 决定。

**优点**
- 与 checkpoint PUT 的现有模式相似（`data.checkpoints.write` + pin +
  default-deny opt-in，无 OBO）；
- 对纯系统/运维路由简单，避免 OBO 交换链。

**代价/后果**
- **NV 无 `data.namedversions.write`**；必须新增 closed scope + DB CHECK +
  `SERVICE_SCOPE_ALLOWLIST` + ADR/迁移；
- extended-data/groups 没有专用 scope；复用 `data.changesets.write` 未在文档
  中定义，属于新契约；
- 与 P4b 原则“service principal 不是用户；owner 路由用 OBO”冲突；NV 官方
  `createdBy` 是用户 id，service actor 的 DTO/归因语义未定义；
- 跨 iModel 资源绑定（D-8）未解决；审计需新增 service actor 行；
- 容易被误写成“B6 已完成”，但实际不是 owner-attributed 写。

**需要的工件**
- 新 scope ADR/迁移、allowlist、route metadata/pin、接口冻结矩阵；
- service actor 归因/审计 schema/测试；
- 用户 JWT 回归；service-only 负例、错误 scope/pin/service/expiry/rotation；
- C10 owner/ARB 生产激活审批。

### D. 按路由拆分（推荐，Proposed）

**行为**
- NV create/update/delete：**A. user-only**，直到 D-2 的 OBO 范围决定；
- extended-data + groups：**B. service + OBO enforce**，在 AIRR/ADR、审计扩展、
  隔离 canary 通过后启用；
- checkpoint PUT：**C. 签名 service-scope**，保持现有 `data.checkpoints.write`
  + pin + default-deny/no OBO；不把它当作 NV 写服务化。

**优点**
- 与现有事实和 D-2/D-6 建议最接近，按风险/证据分阶段；
- 最小化 NV 的 OBO 迁移风险（NV 绑定真实 checkpoint、官方 DTO 和审计语义）；
- 允许 extended-data/groups 先在 `doc.write` 的 OBO 范围内做服务写试点；
- 每个子集有独立 allow/deny/rollback，避免“一刀切”激活。

**代价/后果**
- 分类更多，测试/文档必须逐子集给出，不能一句“B6 完成”；
- 仍需 B 子集的 OBO/审计/AIRR/ADR/CCB 和 D-8 资源绑定；
- NV 仍 user-only，MS 若需要 NV 写会被阻塞，直到 D-2；
- checkpoint PUT 仍无 OBO/无成功写，不能作为 NV 服务化证据；
- 任何子集默认开启都属于 C10，需 owner/ARB 签字。

**为什么推荐 D**
- Phase 20 的 20C 已证明 ext/groups 的 **user-only** live allow/deny，但
  没有证明 service/OBO 或审计；推荐 D 因此仍保持 proposed，不改变
  D-2/D-6 未决状态；
- 它不把未批准的 `version.write` 塞进 OBO，也不把 checkpoint 系统路由
  错当 owner-route；
- 它允许 extended-data/groups 在已批准的 `doc.write` 范围内推进，
  同时将 NV 留给 D-2 的正式裁决；
- 它保留“每个子集独立证据/回滚”的最小爆炸半径，符合 P0-04、P0-07、
  P0-10 和 C10 的审批边界。

> **重要**：推荐 D 只是本决策包的 Proposed 建议。没有 owner/ARB 选择前，
> 不得实现、不得删除 user-only 守卫、不得把任何子集写成“已批准/已完成”。

## 5. 必需契约、AIRR/ADR 与 CCB

| 事项 | 适用选项 | 要求 |
|---|---|---|
| AIRR | A/B/C/D 均适用 | 每个被改变的写子集要有 AIRR（目标、接口、数据、回滚、测试、证据） |
| ADR | B/C/D（涉及 OBO action、service scope、跨仓契约） | OBO scope 扩展/新 `data.*` scope/服务契约必须 ADR；D-2 的映射也必须记录 |
| 公共契约 | 所有 | 不预期 `@luban-cad/shared` DTO 变更；若发生跨仓契约/版本变化，按 CONTRACT-CHANGE-BOARD + INTERFACE-FREEZE-MATRIX 双端同发布 |
| Hub REST | 所有 | 保持官方 Hub REST 语义；OBO/service 头是内部传输，不改变公共 DTO；新增/修改路由须矩阵登记 |
| OBO scope | B/D | additive 迁移 + DB CHECK/allowlist；`version.write` 必须由 D-2 明确批准；不能用 `doc.manage` 偷换 |
| service scope | C/B/D | 新 scope 需 ADR/迁移、service allowlist、route pin、default-deny opt-in；D-8 资源绑定必须在宣称跨 iModel 隔离前解决 |
| 审计 | A/B/C/D | B（以及 C 的 service actor）需 B7 扩展；A 若继续无 audit，需显式例外/接受；不得审计失败仍放行 |
| CCB | 若触发契约变更 | 通过 CONTRACT-CHANGE-BOARD；未批准前不冻结/不双端发布 |
| 例外 | A/B/C/D | X-21（服务身份）、X-26（审计）、X-27（PEP 例外）不得因本决策静默关闭；状态以 EXCEPTIONS 为准 |

**owner/security 角色**
- 决策：ARB + Security Owner + Hub API；D-2 必须含 ARB；
- B6 路由/服务身份：Hub API + Platform/Security + MS Owner；
- NV/账本语义：Hub Ledger/Data Owner；
- 审计：Security/Compliance + Hub API；
- 生产激活：C10 owner/ARB + Product/Release Owner（如涉及发布）；
- 不写人名；所有角色签字为空即未批准。

## 6. 测试、canary、回滚

### 6.1 测试矩阵（逐子集）

| 子集 | 必须覆盖 |
|---|---|
| NV user-only（A） | user JWT owner/allowed 2xx；viewer/outsider 403；service token 401/403；cross-iModel 403；OBO 只读/不适用；NV create/update/delete 同事务 audit 行断言；missing/soft-deleted DELETE 404；extended/groups 若继续无 audit 需显式例外 |
| NV service+OBO（B，若 D-2 批准） | service+OBO owner 2xx；service-only 403 `attribution_required`；body/OBO mismatch 403；cross-iModel 403；missing scope 403；user JWT 回归；`createdBy`/actor 正确；audit 行 |
| extended-data（B） | 6 条路由的 owner OBO 2xx；service-only 403；other-user 403；cross-iModel 403；doc.write scope；无 body 身份回退；audit 行 |
| groups（B） | 7 条路由；nested POST/DELETE + `/changesetgroups` 全部；owner OBO；service-only/other-user 403；cross-iModel 403；audit |
| checkpoint PUT（C） | user JWT 与签名 MS service 路径；`allowLegacyApiKey:false`；wrong service/scope/pin 401/403；worker 是否允许（当前 401 deviation）需 owner 决定；**不得把 auth probe 当成功写** |
| 所有 | fresh Postgres/Redis/Azurite/Maildev；order bootstrap；enforce+shadow；token/secret 日志 0；invalid UUID 400；无 500；DB/audit 行断言；回滚演练 |

### 6.2 Canary 顺序

1. 只在隔离 compose/独立 DB/独立进程 env；默认值不改、不碰 live、不部署。
2. A 子集先做 user-only 回归和 service-token 401 负例。
3. B 子集先做 AIRR/ADR、OBO/scope 迁移评审、审计扩展，再做 enforce + shadow。
4. C 子集不重开 checkpoint 路由；只补 owner 决定的 worker/pin/无成功写边界。
5. 最后才讨论 C10 默认/生产激活；C10 需 C1–C9 全绿、owner/ARB 签字、回滚演练。

### 6.3 回滚

- 全部子集：`AUTH_SERVICE_CLIENTS_ENABLED=off`、
  `AUTH_WRITE_ATTRIBUTION_MODE=off`，关闭 route opt-in；保留表/行/审计，
  不做破坏性 down migration；
- B 子集：OBO action/scope 保持 additive；关闭 OBO 路径后回到 user-only；
- C 子集：关闭 service pin/route scope，保留 checkpoint 表/行；不自动 resume；
- 任何回滚都要有隔离 canary 证据；回滚不是“默认开启”的替代品；
- C5 外部 lease 不因本决策启用（仍 Proposed/BLOCKED）。

## 7. 推荐与待 owner/ARB 决策

**Proposed 推荐：D. 按路由拆分。**

理由摘要：
1. NV 的 `version.write` 不在 OBO；未获 D-2 前不应做 OBO 迁移。
2. extended-data/groups 使用 `doc.write`，具备先做 OBO 试点的基础，但当前
   没有 service 通道、没有 audit，必须先补齐。
3. checkpoint PUT 是签名 service scope 的系统路由，不是 OBO owner 路由；
   现有证据只有 auth probe，不能当成功写或 NV 服务化。
4. 拆分能让每个子集独立证明 allow/deny、审计、跨 iModel、回滚，避免
   “一刀切”激活和“B6 完成”的误写。

**待决问题（owner/ARB）**
- D-2 是否允许 `version.write` 进 OBO，或明确 NV 只走 user JWT？
- extended-data/groups 是否批准走 service+OBO？若是，使用哪个 service scope/
  pin，MS 哪个调用方需要？
- checkpoint worker 是否允许 checkpoint PUT？当前 401 是 fail-closed
  deviation，需 owner 决定是否保留；
- D-8：接受 service-wide scope，还是新增 iModel 资源绑定？
- B7 审计扩展的范围/失败阻断/保留期；A 子集继续无 audit 是否可接受？
- cross-user 写为 document-scoped（editor2 可 PATCH/DELETE editor1 的
  ext/group）是否是接受的权限语义？当前没有 per-user ownership contract，
  需 owner/ARB 记录为决策，不得自行认定为缺陷或隔离通过。
- concurrent group-member add 的 FK/count race（unique conflicts 409，FK
  race 未复现/未关闭）是否需要单独切片？
- 是否需要 CCB/接口冻结矩阵更新；是否需要 public DTO/双端发布？

**没有这些回答前**：不实现、不选择、不改默认、不生产激活、不宣称 B6/B4/
Gate 完成。

## 8. UNKNOWN / 未证实

1. **无 ARB 决策/签字**：D-2/D-6、P4b D-1、B4 AIRR D-2 都只有建议；G0
   16/16 未签；20 份 ADR Proposed。
2. **无成功 checkpoint service 写**：P6/P9 只到 handler 404
   `NamedVersionNotFound`；Phase 19 19B admin/editor 409 handler-reached，
   无 checkpoint/NV/job 行；worker → PUT 401 `Invalid service token`
   （route-pin deviation，不是 pass）。
3. **NV 已有 Phase 19 live allow/deny**（create/PATCH/DELETE；19B/19C），但
   仍 user-only/no OBO；Phase 20 20C 已给 extended-data 6 + groups 7
   user-only live（13/13 doc.write 子集；20C 总 16 含 NV 3 reference），
   但仍无 ext/group audit、无 service/OBO live。
4. **P18 admin 状态映射不是路由级**：18 个 404 中 2 个 `NamedVersionNotFound`
   未注明具体 NV 路由；admin 2xx/404/422 是 guard-allow，不是业务成功。
5. **OBO closed-scope 实现在 Hub 私有侧**：公开文档只记录四 action 和
   migration 名称/语义；实际 DB/迁移内容未在公开仓验证。
6. **MS 对齐未 live 验证**：Hub NV=`version.write`，MS `pepCoverage` 将
   NV/checkpoint 归 `doc.manage`/`p0-not-covered`；MS 归因测试不分类
   `namedversions`/`extendeddata`；仅 fake-Hub/单测。
7. **OBO 映射不一致**：P4b §2.2 目标提 OBO `doc.write`（或 user JWT）用于 NV，
   Hub 路由用 `version.write`；D-2 讨论 `version.write` 进 OBO。Option B
   究竟映射哪个 action，未裁决。
8. **审计部分补齐、部分缺失**：Phase 19 已给 NV create/update/delete +
   changeset.complete 加同事务 `write_audit_events` 行（19B/19C live）；
   Phase 20 ext/group audit delta **0**、无 ext/group audit actions；
   lock/locks-release、briefcase update/keep-alive/release/delete 等仍缺；
   lock/release AIRR **Proposed**、未批准/未实现；B7 `audit_events` 只覆盖
   authz decision；X-26 open；B7 不是 WORM。
9. **service scope 资源绑定未证**：D-8 service-wide；跨 iModel 200 known gap；
   任一 C 选项必须先解决。
10. **接口冻结矩阵可能漂移**：服务 token 行未列全部 10 个 `data.*` scope；
    P3/P4b 要求更新；当前视为 UNKNOWN/未证实。
11. **命名未统一**：`IDENTITY-ACL-DESIGN.md` 用 `version.create`，B4/B4-B6 用
    `version.write`；未对齐。
12. **请求的部分 2026-11-24 B6 P0/P3 变体不存在**；本包使用现有 2026-11-23
    B6 P0/P3 版本与 P4b/B2.2 文档。
13. **checkpoint GET 仍 shared-key legacy（X-27）**；PUT 关闭不等于 GET 关闭。
14. **无 MS/BFF/browser/release canary**：本决策涉及的 evidence 均为 Hub 隔离
    HTTP 或 fake-Hub/单测；不能宣称端到端。

## 9. 证据入口

- [B4/B6 路由覆盖审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md) §0（默认/计数）、
  §2.1–§2.3（action/OBO）、§3.1（changesets/groups）、§3.4（NV/checkpoint）、
  §4（G-A4/A5/C3/C5）、§5（D-2/D-6/D-8/D-12）、§6（C0–C10）、§7（非声明）、
  §8.3（Phase 19 行）。
- [B6 P4b/退役 AIRR](./AIRR-2026-11-24-B6-P4B-AND-RETIREMENT.md) §2.2、§3.1–3.5、
  §9.2 D-1、§11.2（NV 401）、§11.3（MS 不分类 NV/extended）、§11.5。
- [B6 数据面 P3 AIRR](./AIRR-2026-11-23-B6-DATA-PLANE-P3.md) §3（endpoint）、
  §4.1（scopes）、§4.3（pin）、§6（deferred routes）、§7（tests）。
- [B2.2 归因 AIRR](./AIRR-2026-11-24-B2.2-ATTRIBUTION.md) §2.3、§9.2 D-4/D-6、
  §11.2、§12.5。
- [B4 Write/Share/Link AIRR](./AIRR-2026-11-24-B4-WRITE-SHARE-LINK.md) §8.2 D-2。
- [B7 审计 v1 AIRR](./AIRR-2026-11-23-B7-AUDIT-V1.md) §8。
- [D6 NV-checkpoint AIRR](./AIRR-2026-11-24-D6-NV-CHECKPOINT-BINDING.md) §7.3、§8。
- [接口冻结矩阵](./INTERFACE-FREEZE-MATRIX.md)、[契约变更板](./CONTRACT-CHANGE-BOARD.md)、
  [EXCEPTIONS](./EXCEPTIONS.md) X-17/X-21/X-26/X-27。
- [P1-STATUS](./P1-STATUS-2026-11-25.md) §7.3–§7.6、§31–§36。
- [P1 总任务清单](./P1-MASTER-TASK-LIST-2026-11-29.md) §8.1。
- [B7 锁/锁释放写审计 AIRR（Proposed；未批准/未实现）](./AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md)（仅审计 gap 相关，不改变本决策包分类）。

> 结束语：本文件只提供 Proposed 选项和推荐，不选择、不实现、不批准。选择
> 必须由 owner/ARB 在正式记录中作出；在此之前保持 user-only，保持默认关闭。

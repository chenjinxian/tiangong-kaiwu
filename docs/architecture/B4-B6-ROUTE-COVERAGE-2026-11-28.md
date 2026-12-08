# B4/B6 路由级覆盖审计与决策包（2026-11-28，Phase 5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/21/22/23 更新）

> **状态：审计/决策包，不是批准；Phase 5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/21/22/23 只收口
> 路由卫生、四族隔离 live、G-X6/G-X7 修复、B4 C1 canary、B4 C2 deny-side/
> guard-allow、B6 C4 service-token 负例、image/favorites 卫生、系统性
> guard-side UUID 校验、briefcase/resource/facade malformed-ID 修复、
> image storage hardening、B6 C3 briefcase/lock owner-route matrix、
> changeset owner-route/`/file` 修复、Phase 19 NV DELETE 修复/B7 同事务
> write audit/19B/19C focused canary、Phase 20 extended-data/groups 缺陷/
> cascade/20C/20D/20E canary、Phase 21 briefcase keep-alive/DELETE 修复/
> 21B/21C canary、Phase 22 permission malformed-ID/22C canary、Phase 23
> lock/pool malformed-ID/23C/23D canary，不改变激活状态。** 本文不改变任何
> 默认值，不勾选任何 Gate 项，不构成 B4/B6 完成、生产激活、共享 key 或人类
> admin 退役、X-21/X-27 关闭。当前默认仍为 B4
> `AUTHZ_ACTION_METADATA=legacy` + `AUTHZ_WRITE_SEMANTICS=manage_compat`；
> B6 `AUTH_SERVICE_CLIENTS_ENABLED=off`、`AUTH_WRITE_ATTRIBUTION_MODE=off`，
> 共享 key 与人类 admin 服务登录未退役。**G0 仍 NO-GO、G1 仍 0/15；
> X-21/X-27/X-20 仍 open。**
>
> **2026-11-30 Phase 28 追加**：B4 full C2 business allow/deny 已在当前
> Hub HEAD 的单隔离栈、分组顺序、单一 50-route 聚合中完成（run
> `c2-20261130015433-66efbc13`）：admin/editor 2xx 50/50、
> viewer/outsider 403 50/50、missing/duplicates/deviations 0、deny 无
> mutation、50 行全 PASS；断言 40/40、cleanup 11/11。#38 仍为 owner 批准的
> `200 scheduled` scoped（无 worker/字节/readback）；service/OBO/legacy
> 未跑；B4U 仍 30/50；B4 activation/B6/Gate 仍未宣称。本文下方各 Phase
> 的历史“full C2 未完成”句子保留为当时状态，以本注和
> [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md) §3.1 为当前口径。
>
> 本文在公共仓是 docs-only：未改公共代码/配置/迁移/测试。Phase 5 的代码/
> 测试修复、Phase 6 四族 live canary、Phase 7 G-X6、Phase 8 G-X7、
> Phase 9 B4 C1 修复/live、Phase 10 ServiceAuthGuard 修复/B6 C4 live、
> Phase 11 image/favorites 修复/live、Phase 12 guard-side UUID 修复/live、
> Phase 13 briefcase/resource/facade malformed-ID 修复/live、Phase 14
> image storage hardening/live、Phase 15 B6 C3 briefcase owner-route
> enforce/shadow matrix、Phase 16 B6 C3 lock owner-route matrix/lock
> ownership fix、Phase 17 changeset owner-route/`/file` ownership fix、
> Phase 18 B4 C2 deny-side/guard-allow matrix、Phase 19 NV DELETE 修复/
> B7 同事务 write audit/19B/19C focused canary、Phase 20 extended-data/
> groups 缺陷修复/cascade/20C/20D/20E live、Phase 21 briefcase
> keep-alive/DELETE 修复/21B/21C live、Phase 22 permission
> malformed-ID 修复/22C live、Phase 23 lock/pool malformed-ID 修复/
> 23C/23D live 均在私有 Hub 完成；本文只
> 记录脱敏计数与
> 结论。Phase 6 证据是 isolated real-HTTP canary（fresh Postgres/Azurite；
> 真实 guard/JWT/ACL/service token），仅覆盖 checkpoint/image/group/
> favorites 四族；Phase 7 仅覆盖 G-X6 group-add；Phase 8 仅覆盖 G-X7
> direct-member re-add/facade；Phase 9 仅覆盖 B4 C1 的 5 条代表路由；
> Phase 10 仅覆盖 C4 service-token 负例样本；Phase 11 仅覆盖 per-image
> DELETE 与 5 条 favorites writes；Phase 12 仅覆盖 guard-side UUID 的
> legacy/action/service 样本；Phase 13 仅覆盖 briefcase/resource/facade
> malformed-ID 样本；Phase 14 仅覆盖 image aggregate DELETE 的 lowercase
> keyspace/storagePath/trailing-slash 样本；Phase 15 仅覆盖 6 条 briefcase
> owner routes 的 enforce 矩阵与 shadow 残余行为样本；Phase 16 仅覆盖 8 条
> lock owner routes、`POST /locks` ownership fix 与 24/24 shadow residual
> observations；Phase 17 仅覆盖 5 个 changeset handlers、owner assertion/
> `/file` 修复与 24/24 shadow observations；Phase 18 仅覆盖 50 条固定
> `@RequireAction` 路由的 C2 deny-side/guard-allow（viewer/outsider 403
> 50/50、admin/owner non-403 50/50）；**Phase 19 仅覆盖 NV DELETE 404 修复、
> B7 NV/changeset.complete 同事务审计、19B action/legacy 矩阵与 19C
> focused delete/complete 行为**；**Phase 20 仅覆盖 extended-data/groups/
> NV reference 的 16-route 20C 矩阵、20D cascade/stale-child 与 13-route
> regression**；**Phase 21 仅覆盖 9 条 briefcase.write/changeset.push 的
> 21B/21C 矩阵、keep-alive/DELETE 修复与 file 201 annotation**；
> **Phase 22 仅覆盖 12 条 doc.manage 的 22C 矩阵、permission
> malformed-ID 修复与 22B 停止记录**；**Phase 23 仅覆盖 lock/pool
> malformed-ID 修复、23C 10-route 与 23D range-fix 矩阵；没有 full
> 50-route rerun**；以上**不是完整 C2 business
> allow/deny 矩阵、B4 激活/完成**；
> **combined B6 live 19/19 是跨阶段组合计数，不是一次运行**；**均不是完整
> 矩阵、MS/BFF/browser/release 或生产 canary**。
>
> **2026-11-28 Phase 4 Task 4 收口注（历史时点）**：本文已登记入
> `docs/README.md`；PEP 例外计数已按本文的 **42** 对齐到
> P1-STATUS/TEAM-BOARD/EXCEPTIONS/B3（历史 AIRR 的 43 保留原文并加日期
> 注记）；当时本文计数与不宣称未改；仍不是批准。
>
> **2026-11-28 Phase 5 收口注**：私有 Hub 已收敛公共 checkpoint 重复路由
> （G-X1 关闭），并补齐 3 条官方 method/path 路由（G-X4 的路径/方法部分
> 关闭）。计数更新为 **100 handler / 100 唯一路径、`@RequireAction` 50、
> service-enabled 22 公开且 22/22 注册可达、官方 67 = 49 精确 + 0 变体 +
> 18 缺失**。Phase 5 当时证据仅为 Hub 单测 + Nest/supertest（service mock），
> 无 live canary；Phase 6 后来为四族补了隔离 live 证据（见下）。
>
> **2026-11-28 Phase 6 隔离 live canary（P6）**：在 fresh Postgres/Redis/
> Azurite/Maildev 的 `p1-p5-canary` 上，Hub Phase 5+6 代码、ordered
> migrations 59/59；真实 JWT 用户（admin/editor/viewer/outsider/groupuser）、
> 真实 ACL 行、签名 service clients（modeling-server `data.*` 含
> `data.checkpoints.write`；checkpoint-worker 仅 `data.briefcases.read`）。
> 真实 HTTP 覆盖 checkpoint/image/group/favorites 四族；image upload 修复后
> live 通过；Hub 全量单测 **200 suites / 1914 tests passed**，build/lint
> clean。计数不变（100/100、50 action、22 公开/27 total、49 精确 + 0 变体 +
> 18 缺失、PEP 42、EXCEPTIONS 27）；B4 full-success live 仍 **1/50**，B6
> live service+OBO 仍 **7/19**。**不是完整矩阵/生产 canary；无 MS/BFF/
> browser/release 测试。Live 栈未碰；隔离栈已清理。**
>
> **2026-11-28 Phase 7 G-X6 closure（P7）**：G-X6（addGroupMember 重复
> direct member 500）已修复并 live-verified。隔离 fresh Postgres/Redis/
> Azurite/Maildev、Hub source with fix、ordered migrations 59/59；live checks
> **53/53**（main 36/36 + supplemental 17/17）：existing direct editor + new
> group 201（not 500；repeat 201 无重复）；soft-deleted direct member 经
> group-add reactivation 201（active、stored email `editor@canary.local`
> preserved、roleIds empty、access 200、cache no old manage）；cross-iTwin/
> missing group 404 无 mutation；outsider 403 无 rows；HTTP 500 count 0；
> validation negatives 400 `BadRequest` 且无 mutation/cache change。targeted
> **8 suites/67 tests**；Hub 全量 **203 suites / 1944 tests**；build/lint
> clean。计数不变（100/100、50 action、22/27、49+0+18、PEP 42、EXCEPTIONS
> 27）；B4 full-success live 仍 **1/50**、B6 live service+OBO 仍 **7/19**、
> B4U 仍 **30/50**；无 MS/BFF/browser/release；live 栈未碰、隔离栈已清理。
> **G-X6 closed；concurrent first add 与 sibling direct-member re-add paths
> 仍开放（私有 backlog 6，不是 G-X6 重开）。** Gate 不变。
>
> **2026-11-28 Phase 8 G-X7 closure（P8）**：G-X7（sibling direct-member
> re-add 500）已修复并 live-verified。原因：`POST /accesscontrol/itwins/{id}/
> members/users` 与 `POST /itwins/{id}/members` 无条件创建 direct row；
> soft-deleted row 仍占用 `UNIQUE(iTwinId,userId)`，re-add 500；active
> duplicate 与 identity alias 也可能分叉。修复：active direct member/owner
> （resolved userId + normalized email）→ 409 facade-style conflict，无
> write/event/cache invalidation；soft-deleted row reactivation 清
> `deletedAt`、应用 requested email/roleIds、不复活旧 roles；legacy
> email-keyed alias 有 resolved numeric userId 时 canonicalize，unresolved
> email fallback 不 re-key numeric rows；emails trim+lowercase、userIds
> trimmed；service-level invalid IDs 400，HTTP DTO invalid bodies 走既有
> 全局 **422 UnprocessableEntity**；owner conflict 在 shared direct-add path
> 强制；23505 race re-read 后若可见 active identity → 409，unattributable
> 23505 仍 500（已记录）；webhook enqueue failure 在 commit 后 catch/log，
> 不把成功 add 变成错误。隔离 fresh Postgres/Redis/Azurite/Maildev、Hub
> source with fix、ordered migrations 59/59；live **43/43**：active
> duplicate 409；case-normalized email + padded userId 409（one normalized
> row/0 untrimmed）；owner conflict 409 no row；soft-delete 后 uppercase
> email re-add 201（one active row、stored lowercase email、requested Viewer
> role、outbox 1、access 200/cache without old manage）；legacy email-keyed
> alias active 409 / soft-delete 后 numeric re-add 201（canonicalized
> numeric userId、no alias row、requested role）；facade active 409 /
> soft-deleted 201 / Owner 403；validation V1–V8 → 422 existing policy、
> exact field errors、no DB/cache/outbox mutation；parallel first adds
> 201+409、one row、no 500、outbox delta 1；G-X6 group-add smoke 201/201
> （one group + one direct row）；HTTP 500s 0。targeted **5 suites/49 tests**；
> Hub 全量 **206 suites / 1980 tests**；build/lint clean。计数不变
> （100/100、50 action、22/27、49+0+18、PEP 42、EXCEPTIONS 27）；B4
> full-success live 仍 **1/50**、B6 live service+OBO 仍 **7/19**、B4U 仍
> **30/50**；无 MS/BFF/browser/release；live 栈未碰、隔离栈已清理。
> **G-X7 closed；residual：unattributable 23505 仍可 500、multiple
> historical soft-deleted alias rows 只恢复 one、historic emails 未
> backfill、owner legacy alias keys 可能 missed、group-add concurrent
> first-add race 仍在、validation HTTP status 是 422 不是 400（私有 backlog
> 5）。Gate 不变。**
>
> **2026-11-28 Phase 9 B4 C1 action+write canary（P9）**：isolated fresh
> Postgres/Redis/Azurite/Maildev、ordered migrations 59/59、Hub Phase 8
> merged、`E2E_AUTO_INIT=true` test initializer only、checkpoint generation
> off；真实 JWT/ACL/share/service tokens。C1 在 5 条代表 annotated routes 上
> 完成 **25/25** action checks 与 **42/42** legacy+write baseline：
> changeset.push `POST /imodels/:id/changesets`（admin/editor/share-Edit
> writer 201，viewer/outsider 403）；briefcase.write `PATCH /imodels/:id/
> briefcases/:briefcaseId`（admin/editor 200，viewer/outsider 403）；
> doc.write `POST /imodels/:id/changesets/:changesetId/groups`（admin/editor/
> writer 201，viewer/outsider 403）；version.write `PUT /imodels/:id/
> namedversions/{randomUuid}/checkpoint`（admin/editor/writer 404
> `NamedVersionNotFound` auth-reached，viewer/outsider 403，signed
> modeling-server 404；**无成功 checkpoint write**）；doc.manage `PATCH
> /imodels/:id/changesets/:changesetId`（admin/editor 200，writer/viewer/
> outsider 403）。Legacy+write baseline 42/42：admin/editor allowed；
> share-Edit writer 403 on changeset.push/doc.write/version.write/doc.manage；
> viewer/outsider denied；证明 `write` 单独打开不改变 legacy 路由行为。
> **计数：**B4 live action-route **exercised 5/50**（4 full-success 2xx + 1
> version.write auth-only 404）；B4 live full-success 2xx **4/50**（此前
> 1/50）；B4U 仍 30/50；B6 live service+OBO 仍 7/19；route catalog 仍 50
> （4 changeset.push / 6 briefcase.write / 23 doc.write / 4 version.write /
> 13 doc.manage）；PEP 42、EXCEPTIONS 27；Phase 9 时点 tests **206 suites /
> 1980 tests**（no code changes；Phase 10 时点 206/1990；Phase 11 时点
> 207/2016；Phase 12 时点 209/2064；Phase 13 时点 2111；Phase 14 当前
> 214/2123，见下）。OBO：admin/editor/writer 四动作 allow；viewer
> 仅 doc.read（doc.write denied `insufficient_scope`）；outsider OBO exchange
> 403 `insufficient_permission`。DB：action-phase changesets 2→5、groups
> 0→3、denied rows 0、checkpoints 1、named versions 0、audit 0→16；
> legacy changesets 5→7、groups 3→5、denied rows 0、audit 16→16；briefcase
> fields 仅 allowed callers。**元数据更正：**`PATCH /imodels/{id}` 在
> source/reflected metadata 是 **doc.write**，不是 doc.manage；live 行为
> 确认 doc.write（action+write share-Edit writer 200；legacy 403）；
> doc.manage 在 `PATCH /imodels/:id/changesets/:changesetId` 上实测通过。
> **残余：**仅 C1；C2/C3/C4 未跑；version.write 无成功写；signed service
> 仅 auth probe；无 MS/BFF/browser/release；无 HTTP 500；不宣称 B4/B6/Gate。
>
> **2026-11-28 Phase 10 B6 C4 service-token canary（P10）**：隔离栈先复现
> 并修复 `ServiceAuthGuard` 在 `allowBearerServiceToken:true` 路由同时接受
> `X-Service-Token` 与 `Authorization: Bearer <service JWT>` 的歧义
> （`DataPlaneAuthGuard` 已正确拒绝）。修复：验证前两者同时存在且路由已
> opt-in → **401 `conflicting_service_credentials`**，不进入 handler/
> principal，不写 token/query guard 日志；单 header-only、单 Bearer-only
> 与非 opt-in legacy pairing 不变。修复后 fresh Postgres/Redis/Azurite/
> Maildev、ordered migrations 59/59、真实 JWT/ACL/service clients、TTL=300
> （valid 300–900；TTL=1 invalid，未使用）上 **C4 36/36**：valid MS token
> `data.changesets.read` GET 200；worker token scope 403；worker 到
> MS-only checkpoint PUT 401 `service_not_allowed`；bad `X-Service-Token` +
> valid `X-API-Key` 401 无 shared-key 回落；service token 到 user-only GET
> 401 `route_not_service_enabled`（`/itwins` 为 generic passport 401）；
> disable 后 401 `unknown_or_disabled` / re-enable fresh 200；rotate 后旧
> token 401 `rotated` / 新 secret 200；单 header-only 与单 Bearer internal
> claim auth accepted（handler 409 generation-disabled）；双有效凭证 401
> conflict 且无 handler；malformed/empty Bearer + header 401 conflict
> fail-closed；query-sentinel 401 且 guard 行 query-free；expiry 306.322s >
> TTL=300 → 401 `token_rejected`/`verify_TokenExpiredError`；fresh token
> 恢复；clients final both enabled（MS v2、worker v1）；checkpoint job side
> effect 0；token/secret log hits 0。**计数不变：B4 4/50 2xx、5/50
> exercised、B4U 30/50、B6 7/19；C4 36/36 只是 service-token 负例样本，
> 不是完整 C4/C2/C3 矩阵，不增加 7/19。** 残余：generic pino access log
> 仍输出 originalUrl/query（pre-existing；测试无 token 泄露）；无 MS/BFF/
> browser/release；Phase 10 时点 tests **206 suites / 1990 tests**；Phase 11
> 时点 **207 suites / 2016 tests**；Phase 12 时点 **209 suites / 2064
> tests**；Phase 13 时点 **214 suites / 2111 tests**；Phase 14 当前
> **214 suites / 2123 tests**；Gate 不变。
>
> **2026-11-28 Phase 11 image/favorites live hygiene（P11）**：per-image
> iTwin DELETE 现删除 managed blob（注入 StorageService；path-iTwin 绑定后
> 仅删 row 的 storagePath，条件是位于 `itwins/{iTwinId}/images/` 且为单一
> 安全对象名；missing/blank path 删 row；missing blob 删 row；非 404 storage
> failure 留 row；foreign/traversal path fail-closed；cross-iTwin/missing 404
> 不触 storage）。隔离 live **23/23**：2 uploads → 删一条 row/blob、删第二条
> →0/0；missing blob →204；cross-iTwin 404 不触 storage；Azurite stop →
> 500 且 row 保留、restart retry 204；traversal path fail-closed 500 且 row
> 保留；aggregate DELETE 回归 204（typed/scalar/blobs 0）。Favorites write
> hygiene：ParseUUIDPipe 单独无效（guards 先于 pipes；ResourceAccessGuard
> 先做 uuid DB 查询并 500）；在 5 条 favorites write 的
> `ResourceAccessGuard` 前加 route-scoped
> `UuidParamGuard`（loose UUID 8-4-4-4-12 hex）：malformed/missing id 现在
> 在 authorization/DB 前 400 `id must be a UUID`；valid 204 不变；
> `addToFavorites` 并发重复 23505 →幂等 204（仅该路径；23503/其他错误仍
> 传播）。隔离 live **26/26**：5 条 malformed write 400、无 DB mutation、
> 0 invalid-uuid SQL；valid PUT 204 一行；repeat 204 一行；parallel PUT
> 204/204 一行且无 500；POST alias、DELETE、deprecated aliases 204 且行数
> 正确；outsider 403 无行。**计数不变：B4 4/50 2xx、5/50 exercised、B4U
> 30/50、B6 7/19；route totals不变；PEP 42、EXCEPTIONS 27。** Phase 11
> 时点 tests **207 suites / 2016 tests**（targeted 9 suites/165；live 49/49
> = Task A 23 + Task B 26）；fresh isolated stack、migrations 59/59；live
> 栈未碰、隔离栈已清理。**残余（Phase 13 后更新）：**系统性
> guard-before-pipe UUID 已由 Phase 12 关闭；briefcaseId/resourceId/
> facade repositoryId 500 已由 Phase 13 关闭；image prefix casing 与
> aggregate DELETE trailing slash 已由 Phase 14 关闭；group soft-delete/
> direct-member default-viewer、23505 SQLSTATE-only、uppercase orphan
> narrow caveat 仍开放。**无完整 image/favorites matrix、C2/C3、B4/B6
> 完成、Gate/release/production 声明。**
>
> **2026-11-28 Phase 12 systemic guard-side UUID validation（P12）**：shared
> loose-UUID helper；`ResourceAccessGuard` 在 authorization DB 查询前校验
> itwin/iModel/repository path params（missing 保持 404；present malformed
> →400）；`SystemAgentOrResourceGuard` branch 3 同样；`ActionAccessGuard`
> 在 action+dual 的 action mode 校验 iModel →400，且无 observation/
> resolver；signed service-principal branch 1 在 scope/pin 检查后校验
> （wrong scope/pin 仍 401/403 precedence；malformed →400）；branch 2/
> legacy 行为不变；favorites `UuidParamGuard` 重构为 shared helper。
> 隔离 live matrix（fresh stack、migrations 59/59）：legacy malformed
> iModel →400 `iModelId must be a UUID`、valid nonexistent →404、existing
> →200、viewer 200/outsider 403；malformed iTwin →400 `id must be a UUID`、
> valid nonexistent iTwin →**403**（pre-existing RBAC-before-404 product/
> security decision，不是 Phase 12 failure）、editor/viewer 200/200、
> outsider 403；malformed repository →400、nonexistent →404；action-mode
> malformed PATCH `/imodels/not-a-uuid` →400、无 resolver/observation、
> 7/7；signed service malformed iModel on changesets/briefcases →400、无
> handler、无 invalid-UUID SQL、valid 200、wrong scope 403 precedence、
> wrong pin/invalid token 401；guard-covered malformed requests 0 UUID SQL/
> 22P02/QueryFailed；token/secret logs 0。**无 live data-plane route 声明
> itwinParam/repositoryParam；service iTwin/repository 校验仅 unit/
> synthetic（N/A live）。** 计数不变：B4 4/50 2xx、5/50
> exercised、B4U 30/50、B6 7/19；PEP 42、EXCEPTIONS 27；Phase 12 时点
> tests **209 suites / 2064 tests**；Phase 13 时点 **214 suites / 2111
> tests**；Phase 14 当前 **214/2123**。**残余（Phase 12 时点；Phase 13
> 关闭 briefcaseId/resourceId 500；Phase 14 关闭 image casing/trailing
> slash）：**malformed `changesetId` →404 handled；no full C2/C3；
> group soft-delete；23505 SQLSTATE-only；uppercase orphan narrow caveat。
> 私有 backlog open count **1**（group soft delete）。**无 B4/B6/Gate/
> release/production 声明。**
>
> **2026-11-28 Phase 13 malformed briefcase/resource/facade IDs（P13）**：
> briefcase UUID-only GET/PATCH/keep-alive/release/sync 在 service/DB 前
> 拒绝 malformed `briefcaseId` →400；`DELETE /:briefcaseId` 保留 all-digit
> pool-number 解析和 UUID 支持，malformed→400；numeric locks briefcaseId
> 语义不动；checkpoint 已用 ParseUUIDPipe。`/repositories/:id/resources/
> :resourceId` GET/PATCH/DELETE 在 service 前 400；iTwin facade resourceId
> 路由同样；**全部 8 条 iTwin facade `/itwins/:iTwinId/repositories/
> :repositoryId...` 在 service/DB 前校验 `repositoryId`→400**，关闭该
> 区域最后一个已知 malformed-ID 500 surface。隔离 live **57/57**：
> fixed-route malformed 400；valid/nonexistent 行为不变（200/404/204；
> numeric pool DELETE 204；release state mutation）；facade 8/8 malformed
> 400；briefcase/resource regression smoke；**该 surface 无当前 residual
> 500**；fixed-route UUID SQL/invalid-UUID/QueryFailed/22P02 0；token/
> secret logs 0；隔离栈已清理、live hashes 未变。**仅 legacy auth mode；
> 不对这些路由宣称 action-mode。** 计数不变：B4 4/50 2xx、5/50 exercised、
> B4U 30/50、B6 7/19；PEP 42、EXCEPTIONS 27；Phase 13 时点 tests
> **214/2111**；Phase 14 当前 **214/2123**。私有 backlog 在 Phase 13 时点
> 为 3；Phase 14 已关闭 image prefix casing 与 aggregate DELETE trailing
> slash，当前为 **1**（group soft-delete/direct-member default viewer）；
> 23505 SQLSTATE-only 与 uppercase orphan narrow caveat 保留；**无完整
> briefcase/resource/facade matrix、C2/C3、B4/B6 完成、Gate/release/
> production 声明。**
>
> **2026-11-28 Phase 14 image storage hardening（P14）**：
> `StorageService.getiTwinImagesPrefix`/`getiTwinImagePath` 将 iTwin UUID
> 小写化，upload 与 prefix sweep 共享一个 canonical keyspace。aggregate
> DELETE 在 canonical prefix sweep 之外，**删除每行存储的 storagePath**
> （校验必须位于 managed prefix 且单一安全对象名），并在 DB 事务前执行；
> null/blank path 跳过；missing blob 视作 absent；unsafe/foreign path
> fail-closed；非 404 storage failure 保留 DB 不变；storagePath 不暴露在
> API DTO。aggregate DELETE 对 trailing-slash `/itwins/:id/image/` 在
> state/storage/DB 前 handler-level 404；normal `/image` 仍 204。隔离 live
> **35/35**：mixed-case upload path→200、canonical lowercase DB storagePath、
> lowercase prefix 1 blob/uppercase 0；GET 200；aggregate DELETE via
> lowercase 204（typed/scalar/lower/upper blobs 0）；repeat 404
> `ImageNotFound`；historical mixed-case row path with real mixed blob→
> aggregate DELETE 204（row/mixed blob/lower prefix 0）；trailing slash→404
> 且 row+blob 保留，normal delete 204/0/0；NULL/blank path rows→204；
> missing blob→204；traversal path→500 fail-closed 且 row/blob retained then
> recovered；Azurite stop→500 DB intact、restart retry 204/0/0；final image
> rows 0、blobs under `itwins/` 0、uppercase orphans 0；invalid-UUID SQL/
> QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；
> **legacy auth only；无 B4/B6/Gate 声明。** tests **214/2123**；私有
> backlog open count **1**（group soft-delete/direct-member default viewer）；
> image casing 与 aggregate trailing slash 已关闭。**窄 caveat：** 无
> itwin_images 行的 uppercase orphan blobs 可能绕过 lowercase sweep；
> row-referenced historical blobs 已处理；23505 SQLSTATE-only caveat 保留；
> no other image residual 500 in tested surface；无完整 image matrix、C2/C3、
> B4/B6 完成、Gate/release/production 声明。
>
> **2026-11-28 Phase 15 B6 C3 briefcase owner-route matrix（P15）**：
> isolated fresh stack、migrations 59/59、`E2E_AUTO_INIT` test initializer、
> 真实 service token + OBO；同一 DB 上先 enforce、后 shadow 重启。enforce
> 下 6 条 briefcase owner routes **43/43** executed checks：
> `POST /imodels/:id/briefcases` OBO + body `userId=editor` → 201 owner
> editor1；body other → 403；service-only → 403 `attribution_required`；
> cross-OBO → 403 `imodel_mismatch`；viewer → 403 `insufficient_scope`；
> OBO without service token → 401。`POST acquire` OBO → 201 owner；
> other/cross/service-only → 403/401。`PATCH` OBO owner 200；other OBO 403
> `Not your briefcase`；service-only 403；malformed 400；missing 404。
> keep-alive OBO owner 204 + `lastUsedAt` advanced；other/service-only 403。
> release OBO owner 200 inactive；second release 409；other/cross/
> service-only 403/401。DELETE UUID 204、numeric pool 204；other/
> service-only 403。DB rows owner=editor1、actorType=`user_via_service`、
> actorUserId=3、actorServiceName=`service:modeling-server`；releases
> inactive；deletes soft-deleted 且带 actor fields。**Prompt deviation：**
> OBO create 无 body `userId` 预期 401，实际 **201 owner=editor1**（current
> controller/prior D7 enforce behavior）；记录为未满足预期，不计为 401
> pass；create 路由由 explicit-body positive 证明。**Audit gap：**
> `write_audit_events` 只有 `briefcase.create`（4）与 acquire（4）；
> **无 update/release/delete audit rows**。shadow 矩阵 **23/23** 仅记录
> known residual behavior，不是 enforce passes：service-only create + body
> other → 201 body-authoritative；service-only no body/OBO no body/cross →
> 401；acquire/release service-only/OBO/cross → 401；PATCH/keep-alive/
> DELETE shadow 无 owner check（other OBO/service-only 200/204/204）。
> **不宣称 shadow 已修复。** enforce 下 distinct briefcase owner routes
> **6/6**；combined B6 live service+OBO **9/19**（6 briefcase + prior lock 1
> + changeset 2），composed/derived、非单次运行、非 B6 完成；C3 locks/
> changeset/NV 未跑。invalid-UUID SQL/QueryFailed/22P02 0；token/secret
> logs 0；隔离栈清理、live hashes 未变；tests **214/2123**；B4/B6
> counts/Gate 不变（B4 4/50 2xx、5/50 exercised、B4U 30/50；PEP 42、
> EXCEPTIONS 27；backlog 1（group soft-delete））。
>
> **2026-11-28 Phase 16 B6 C3 lock owner-route matrix（P16）**：先修复真实
> security blocker：`POST /imodels/:iModelId/locks` 曾接受 valid signed
> service token + another user's OBO，并在他人 briefcase 上创建 lock
> （201）。修复为 controller 传 effective requester（OBO/JWT），service 经
> existing P0-B2 owner check 强制 briefcase ownership；other-user OBO/JWT/
> missing identity → 403、no row；numeric pool IDs 保留。shadow 行为 delta：
> service-only/other-user lock create 现 fail closed 403（此前 201）。
> enforce rerun **62/62** checks 覆盖全部 8 lock routes：`PATCH /locks` 200；
> `POST /locks` 201 owner、other OBO 403 no row、service-only 403、
> cross-OBO 403、viewer 403、missing service 401、missing briefcase 404、
> numeric pool 201；batch 201；release-chunk 200；`PATCH /locks/:lockId`
> 200；release 201；release-all 204；DELETE 204；其余 other-user/
> service-only/cross/viewer/no-service negatives 403/401。DB 9 lock rows
> 全部 owner userId=3（editor1），无 other-user row。**Audit gap：**
> `write_audit_events` 只有 `briefcase.acquire` ×8，**无 lock audit
> actions**。shadow **24/24 observations** 全部 service-only/other-user/
> cross fail closed 403，仅记录 residual observations，不是 owner-route
> passes；**不宣称 shadow 已修复**。Initial harness bug 使用 undefined lock
> IDs 曾产生 500/invalid-UUID SQL，已在归档披露；final clean logs
> invalid-UUID/QueryFailed/22P02 0。enforce distinct lock owner routes
> **8/8**；combined B6 live service+OBO **16/19 composed**（6 briefcase +
> 8 locks + 2 changeset），非单次 run、非完整 C3/B6；C3 剩余 changeset
> file/complete/locks-release + NV/extended-data/groups。token/secret logs
> 0；隔离栈清理、live hashes 未变；tests **215/2133**；B4/B6 counts/Gate
> 不变（B4 4/50 2xx、5/50 exercised、B4U 30/50；PEP 42、EXCEPTIONS 27；
> backlog 2：group soft-delete + lock audit-event gap）。
>
> **2026-11-28 Phase 17 changeset owner-route 与 `/file` 修复（P17）**：
> 先修复真实 security blocker：changeset create/file/complete/locks-release
> 缺少 owner assertion，service+OBO other user 可操作另一用户 changeset
> （`POST /file` 201 on editor1's changeset）。修复：effective requester
> （OBO else JWT；service alone 永不是 user）传入 service；changeset
> ownership 经 briefcase owner 解析；create 在 transaction/chain/audit 前
> 检查 briefcase ownership；file/complete（POST/PATCH）/locks-release/
> generic PATCH `state=fileUploaded` 执行同一 assert；other-user/service-
> only/missing identity → 403；missing briefcase 404；duplicate 409；second
> root/missing/non-head parent 422 不变。**Functional `/file` fix：** 不再
> 更新 immutable `filePath`/`fileName`/`fileSize`/`state`（append-only 500
> 已移除）；owner different legacy fileName → 201 existing path；fileSize
> mismatch → 409 `ChangesetFileSizeMismatch`；missing filePath → 409
> `ChangesetFileDescriptorMissing`；sealed → 409 `ChangesetAlreadySealed`
> （error-code registry 注册，production nested `error.code` 已测）。
> enforce **29/29**：create owner 201 / other-service-only 403 no rows/
> audit；file owner 201 / other/service-only/cross 403 no URL/DB；complete
> POST owner 201、PATCH alias 200、other/service-only/cross 403；
> locks-release owner 200 `releasedCount=1`、other/service-only/cross 403
> 且 locks 仍 active。shadow **24/24 observations**：service-only changeset
> create/file/complete/locks-release 403；owner OBO file/complete/create/
> release 在 shadow 403；owner JWT succeeds；仅记录 residual behavior，
> 不是 passes。DB 15 changesets（4 `fileUploaded`），locks released by
> editor1；`write_audit_events` 只有 `briefcase.acquire` ×1 + `changeset.
> create`（14 user_jwt + 1 user_via_service）；**无 file/complete/
> locks-release audit rows；lock audit gap 仍在**。invalid-UUID SQL/22P02/
> QueryFailed/append-only 0；token/secret logs 0；隔离栈清理、live hashes
> 未变。B6 live service+OBO **19/19 composed**（6 briefcase + 8 locks + 5
> changeset handlers），composed/derived、非单次 run、非 B6 完成；C3
> changeset 子集完成，NV/extended-data/groups 仍 user-only/unrun；tests
> **217/2174**；B4/B6 counts/Gate 不变（B4 4/50 2xx、5/50 exercised、B4U
> 30/50；PEP 42、EXCEPTIONS 27；backlog 3：group + lock audit-event gap +
> changeset file/complete/locks-release audit gap）。
>
> **2026-11-29 Phase 18 B4 C2 deny-side/guard-allow matrix（P18）**：
> isolated action+write canary（`AUTHZ_ACTION_METADATA=action`、
> `AUTHZ_WRITE_SEMANTICS=write`、`AUTHZ_ENFORCE=off`、attribution shadow、
> 真实 JWT/ACL）；50 条固定 `@RequireAction` 路由从 PEP route-metadata test
> 机械提取。Viewer JWT **403 Forbidden / insufficient_permission 50/50**；
> outsider JWT **403 Forbidden / insufficient_permission 50/50**；
> admin/owner JWT **non-403 50/50**（guard-allow only）。Admin 状态分布：
> 18×422、18×404（ChangesetNotFound 6、generic 6、BriefcaseNotFound 2、
> LockNotFound 2、NamedVersionNotFound 2）、8×204、2×201、2×200、2×400；
> 12 admin 2xx 是 guard-allow observations，**不是 business-success
> claims**。分类 **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；100 条
> expected action-deny log lines、0 resolver errors；invalid-UUID SQL/
> QueryFailed/22P02/append-only 0；token/secret logs 0；隔离栈清理、live
> hashes 未变。**Scope：B4 C2 deny-side/guard-allow only**；不是完整 C2
> business allow/deny matrix、B4 activation/completion 或 B4/B6/Gate
> 完成；C1 5-route allow 与 P15/P16/P17 owner-route allow evidence 保持
> 独立；admin 2xx/400/404/422 是 guard outcomes，不是 business successes；
> action+write only with `AUTHZ_ENFORCE=off`；no service-token/OBO path。
> B4 full-success 2xx 仍 **4/50**、exercised **5/50**、B4U **30/50**；
> 新增 C2 deny-side **50/50** 与 admin guard-allow **50/50**；B6 19/19
> composed 不变；tests **217/2174**；PEP 42、EXCEPTIONS 27；backlog 3；
> Gate 不变。
>
> **2026-11-29 Phase 19 NV DELETE/B7 audit/19B/19C（P19）**：
> `DELETE /imodels/{id}/namedversions/{versionId}` 对缺失/已软删除版本
> 返回 **404 `NamedVersionNotFound`**（不再静默 204）；顺序删除 **204→404**、
> 并发删除 **204+404**，各只保留一个软删除行与一个 delete 审计事实。
> B7 同事务 `write_audit_events` 覆盖 `named_version.create/update/delete`
> 与 `changeset.complete`（POST/PATCH complete、generic PATCH seal）；
> PATCH/DELETE NV 与 generic PATCH changeset 显式 opt-in
> `WriteAttributionGuard`，默认仍 off/legacy；归因开启时缺审计基础设施对
> NV/changeset create+complete/briefcase create+acquire fail-closed。
> **19B（最终 SQL predicate 修复前）**：action+write **25/26**（1 个
> checkpoint-worker 401 route-pin deviation，不是 pass）、legacy+write
> **24/24**；NV admin/editor **201/200/204**、viewer/outsider 403；
> checkpoint admin/editor 409 handler-reached、viewer/outsider 403、missing
> 404；**无成功 checkpoint write**。19B audit **24 行**：nv.create 13、
> update 4、delete 4、changeset.complete 1、changeset.create 1、
> briefcase.acquire 1；seq 连续、prevHash 有效；missing DELETE 零审计；
> runtime numeric `actorSessionId` vs DB varchar canonicalization 为 residual。
> **19C（最终 `deletedAt IS NULL` 源码）**：顺序 DELETE 204→404、并发
> 204+404、无 500、各自一个审计事实；missing UUID 404 零审计；generic
> PATCH `fileUploaded` 首/重复 200 且恰好一个 changeset.complete 事实；
> 10 audit rows、seq/links 有效；HTTP 500/invalid-UUID SQL/QueryFailed/
> 22P02/append-only 0；隔离栈清理、live hashes 未变。**B4 当前
> full-success 7/50 2xx、exercised 8/50（composed；新增 3 条 NV；
> checkpoint auth-only；worker 401 不计入）、B4U 30/50；B6 19/19 composed
> 不变；NV/extended-data/groups 仍 user-only；checkpoint service 非 OBO、
> 无成功写；full C2 business allow/deny 未跑；tests 219/2192；backlog 2
> （group + lock/locks-release audit gap），`/file` initiate 为 read/presign
> 不计入审计 gap；Gate 不变。** 不是 B4/B6/Gate 完成或生产激活。
>
> **2026-11-29 Phase 20 extended-data/groups 缺陷/cascade/20C/20D/20E（P20）**：
> 修复 missing/deleted flat/nested group DELETE 与 extended-data DELETE 的
> 静默 204（coded `ChangesetGroupNotFound` / `ChangesetExtendedDataNotFound`；
> parent changeset `ChangesetNotFound`）；group member add 先验 changeset
> 避免 FK 500，remove 对 absent member 保持 idempotent 204，duplicate
> membership 409；malformed NV `versionId` GET/PATCH/DELETE 改为 400
> （ParseUUIDPipe）；移除 group-member `changesetId` 的错误 ParseUUIDPipe，
> 官方 40-hex id 可用。changeset DELETE 同事务清理 extended-data/legacy
> group/v2 membership 并重算 v2 计数；child delete 接受 soft-deleted
> parent 清理 stale rows，adds 仍要求 active parent。**20C（最终 route
> source）**：action+write **119/119**、legacy+write **119/119**、normalized
> mode differences 0；16 routes = NV 3 reference + extended-data 6 + groups 7；
> admin/editor business 2xx all、viewer/outsider 403 all；missing/malformed/
> invalid/duplicate 4xx 或预期 idempotent 204、零 DB/audit mutation；
> duplicate member 409；HTTP 500 0；DB delta 32 allow changed、denied/4xx
> unchanged。**focused 34/34**：missing/repeat flat+nested delete 404、
> ext delete 404/204/404、40-hex member add/remove 204、malformed NV 400、
> missing changeset/group coded 404。**20D**：changeset DELETE 204；C
> soft-deleted、C2 active；C ext/legacy group/v2 membership 消失；group
> changesetCount 2→1；collection GET 无 C；audit unchanged/chain valid；
> stale ext 204→404、v2 member 204→idempotent 204、nested group 204→404；
> 13-route regression 52/52；无 500。**B4 19/50 2xx、20/50 exercised
> （composed；**12 真实新增 doc.write**；13-route 列表含 Phase9 已计
> nestedCreate；见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、
> B4U 30/50；C3 13/13 user-only 子集 live-covered（20C 16-route 含 NV 3
> reference；ext 6 + groups 7 = 13 条 doc.write）；B6 19/19 composed 不变；ext/groups 仍
> user-only、无 service/OBO；checkpoint 无成功写；ext/group audit delta 0、
> 无 ext/group audit actions；cross-user ext/group 写是 document-scoped，
> 无 per-user ownership contract（owner/ARB 安全语义问题，不是 defect）；
> concurrent group-member FK/count race 未复现/未关闭；lock/locks-release
> audit 仍 open；[B7 lock/release AIRR](./AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md)
> **Proposed**；tests 221/2212；backlog 2；Gate 不变。** 不是 B4/B6/Gate
> 完成或生产激活，也不是完整 C2/C3。
>
> **2026-11-29 Phase 21 briefcase keep-alive/DELETE/21B/21C（P21）**：
> missing/soft-deleted briefcase keep-alive 与 DELETE 由静默 204 改为 coded
> **404 `BriefcaseNotFound`**；`updateLastUsed`/`remove` 使用 active-only
> 谓词，affected=0 → 404；DELETE 先检查 missing 再 cascade，repeat/
> concurrent DELETE 为 204+404；numeric pool miss 也 coded 404。
> `POST /changesets/:id/file` 的 Hub-local OpenAPI annotation 从 200 修正为
> **201**（实际 wire 已是 201，无 runtime 变化）。**21B（最终 keep-alive
> predicate 前）**：action+write **75/75**、legacy+write **75/75**；9 routes
> = 6 `briefcase.write` + 3 `changeset.push`（file/complete POST/complete
> PATCH）；admin/editor 2xx all、viewer/outsider 403 all；missing/malformed/
> invalid coded 4xx、deny/4xx 零 DB/audit mutation。**B4 19/50、20/50 →
> 27/50 2xx、28/50 exercised（composed；21B route set 9 含 Phase9 已计
> `PATCH /briefcases/:briefcaseId`，**真实新增 8** = 5 briefcase.write + 3
> changeset.push；见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、
> B4U 30/50。**
> File presign **201**（现行文档）、complete POST 201、PATCH 200、repeat
> PATCH 200；目标 changesets 均 fileUploaded；每个恰好一个
> `changeset.complete` fact。Cross-user action+write 均 403；legacy+write
> briefcase update/keep-alive/delete **200/204/204**（document-scoped
> `ownerScope`），release/file/complete 403；记录为 contract note，不是
> defect。**21C（最终源码）**：**51/51**；soft-deleted keep-alive（editor1/
> admin/editor2/repeat）**404**，`lastUsedAt` 在 keep-alive 尝试间不变；
> numeric pool 999999 DELETE **404 coded**、valid pool 204、repeat 404；
> active keep-alive 204 且推进 `lastUsedAt`；concurrent DELETE 204+404；
> 9-route regression 9/9；无 500。**Audit 每 mode 18 行**（briefcase.create
> 8、acquire 2、changeset.create 4、changeset.complete 4），链有效；
> briefcase update/keep-alive/release/delete 与 file **无 audit**；B7 不是
> WORM。**DELETE 本身经 `@UpdateDateColumn` 推进 lastUsedAt，后续 keep-alive
> 不变：semantics caveat，不是产品缺陷（除非 owner 要求删除时冻结）。**
> B6 19/19 composed 不变；checkpoint 无成功写；full C2 仍有未 qualified
> doc.write 路由，Phase22 后剩余 **10**；tests 221/2218；backlog 2；Gate
> 不变。** 不是 B4/B6/Gate 完成或生产激活。
>
> **2026-11-29 Phase 22 permission malformed-ID/22C（P22）**：22B 在第二个
> 500 停止；22C 修复后完成。malformed permission-template id
> （GET/PATCH/DELETE `/imodels/:id/permissions/templates/:permissionId`）
> 与 malformed user-permission id（PATCH
> `/imodels/:id/permissions/users/:permissionId`）经 ParseUUIDPipe **400**，
> 不再 500；valid missing **404**。22C action+write **108/108**、
> legacy+write **108/108**、normalized differences 0；all **12/12**
> remaining doc.manage（changeset delete、iModel delete、clone、fork、
> role/user permission updates、permission template create/update/delete、
> grant、user permission update/revoke）。clone/fork 201；flag-off history
> copy 501；changeset DELETE leaf 204/parent child 409/missing 404/malformed
> 400；permission malformed 400、valid missing 404、invalid body 422；
> cross-user editor2 document-scoped 2xx；0 HTTP 500/SQL；隔离栈清理、
> live hashes 未变。Audit 每 mode **11 行**（briefcase.create 4、
> changeset.create 6、changeset.complete 1），链有效；无 broad audit；
> briefcase update/keep-alive/release/delete 与 file 无 audit；B7 不是
> WORM。**B4 去重后 39/50 2xx、40/50 exercised；B4U 30/50；remaining 10
> doc.write；tests 222/2222；B6 19/19 composed 不变；backlog 2；Gate
> 不变。** 见 §8.3 与
> [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)。
>
> **2026-11-29 Phase 23 lock/pool malformed-ID/23C/23D（P23）**：malformed
> `lockId` GET/PATCH/release/DELETE 经 ParseUUIDPipe 改为 **400**；non-numeric/
> out-of-range briefcase pool 由 CreateLockDto/ParseIntPipe/service positive-
> int4 range check 收敛：malformed path 400、body shape 422、out-of-range
> 3,000,000,000/2,147,483,648/0 400、valid int4 max 404、无 integer SQL errors。
> legacy `POST /locks/batch` 与 `/locks/:id/release` annotation 200→201
> （无 runtime change）。23B 停在 malformed pool 500；23C（最终 route
> source、range fix 前）action+write **96/96**、legacy **96/96**、all
> **10/10** remaining doc.write；23D（range fix 后）action+write **40/40**、
> legacy **40/40**、out-of-range 400/no mutation、valid pools work、
> 9-route regression quick checks pass。**B4 49/50 2xx、50/50 exercised
> （10 new doc.write；B4U 30/50）；只有 checkpoint PUT auth-only（404/409），
> full C2 仍未完成；audit 每 mode 16 行（briefcase.create 14,
> changeset.create 2），链有效；cross-user lock 403、iModel PATCH cross-user
> 200 document-scoped；tests 223/2235；B6 19/19 composed 不变；backlog 2；
> Gate 不变。** 不是 B4/B6/Gate 完成或生产激活；见 §8.3 与
> [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)。

---

## 0. 结论摘要

1. **默认仍是 legacy/off。** Hub 所有公开 mutation 路由默认仍由旧
   `@RequirePermission`、iTwin `ITWINS_MODIFY`、service scope 或共享 key 决定；
   `@RequireAction` 元数据存在但不生效。只打开 `AUTHZ_WRITE_SEMANTICS=write`
   不会改变任何公开路由；`action` + `write` 同时打开才改变已标注的 50 条路由。
   单个 `write` 还会让 permissions projection 返回 `imodels_write`，而公开路由
   仍 403，**不得**只打开 `write`。
2. **B4 路由覆盖：** 本次审计范围内 **100** 个公开 mutation handler
   （**100** 条唯一路径；Phase 4 审计快照为 98 handler / 97 path，差异来自
   当时重复的 `PUT` checkpoint handler，已在 Phase 5 收敛）中，
   `@RequireAction` 覆盖 **50** 条；其中 37 条对
   `AUTHZ_WRITE_SEMANTICS=write` 敏感（`doc.write` 23、
   `briefcase.write` 6、`changeset.push` 4、`version.write` 4），13 条
   `doc.manage` 不因 Write 放宽。**B4 live full-success 2xx 当前 50/50
   （composed）**（Phase9 4 + Phase19 3 + Phase20 **12 真实新增** + Phase21
   **8 真实新增** + Phase22 12 doc.manage + Phase23 **10 新 doc.write** +
   Phase24 checkpoint PUT 200 scheduled；Phase20 的 13-list 含 nestedCreate、
   Phase21 的 9-list 含 briefcase PATCH，均已在 Phase9 计过，见
   [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）；
   **exercised 50/50**（Phase24 的 checkpoint PUT 是 Hub 调度写 200
   `state=scheduled`，不是 `state=successful`/真实字节/readback/NV 打开；
   checkpoint-worker 401 route-pin deviation 不计入）。**full C2 未跑**
   （无 50-route 全量 business allow/deny）；route-metadata 单测固定 50/50，
   运行时 guard 单测覆盖 **30/50**（Phase22/23/24 不增加 B4U；不采用
   42/50）。50 条公开 mutation 无 action。
   **Phase 18 C2 deny-side/guard-allow：** viewer JWT 403 50/50、outsider
   JWT 403 50/50、admin/owner JWT non-403 50/50（guard-allow only）；
   classification 50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A。Admin 2xx/400/
   404/422 是 guard outcomes，不是 business successes；full C2 business
   allow/deny 仍未跑；Phase 19/20/21/22 只增加列出的 route allow/deny 与
   审计，不构成完整 C2；剩余 **10 doc.write** 未 qualified。
3. **B6 路由覆盖：** 27 个 mutation handler 接受签名 service token
   （22 个公开 + 5 个内部 checkpoint agent）；Phase 5 收敛后公开侧
   **22/22 按注册可达**（Phase 4 为 21/22：公共 checkpoint `PUT` 被
   named-versions handler 遮蔽）。本次范围内 20 条公开写路由带 OBO
   enforce 元数据，其中 19 条可 service 到达；**live 通过 service+OBO 的
   公开写路由为 19/19（composed/derived）**：briefcase 6 条 enforce
   owner-route（Phase 15 6/6）+ lock 8 条 enforce owner-route（Phase 16
   8/8）+ changeset 5 条 handlers（Phase 17 owner assertion：create/file/
   POST complete/PATCH complete/locks-release）；不是一次运行、不是 B6
   完成。C3 的 NV create/update/delete 已有 19B/19C live allow/deny 和
   同事务审计；Phase 20 的 20C 进一步覆盖 extended-data 6 + groups 7
   （13 条 doc.write；20C 总计 16 条含 NV 3 reference），但全部仍
   user-only/no OBO、ext/groups 无审计。checkpoint `PUT` 已有
   user JWT 或签名 MS service（`data.checkpoints.write`）通道，无 OBO；
   Phase 6 live 以随机 namedVersion UUID 到达 handler 后返回 404（admin/
   signed service），并非成功写；checkpoint-worker 因 route pin 与 scope
   顺序返回 401（fail-closed deviation，见 §3.4），该路径不计入 19/19。
   baseline upload/complete 已 service-enabled（`data.baseline.write`，无 OBO、
   无 live canary）；baseline failed/requeue 与 admin repair 仍是 shared-key/
   X-27。shared-key `deny` 只在 2 个探针上实测。Phase 10 C4 的 36/36
   service-token 负例增加安全证据，但不改变当时的 7/19；Phase 17 后
   current composed count 为 19/19。
4. **官方表面：** 以 `docs/api-specs/*.json` 为准，本次十个族的官方 mutation
   路由共 **67** 条（不含 webhooks/users 的相邻表面）；Phase 5 后 Hub 精确
   method+path **49/67**、路径/method 变体 **0** 条、未实现 **18** 条
   （storage 17 + access-control accept invitation 1）。分 spec：
   imodels-v2 **25/25**、itwins 子集 **5/5**、access-control-v2 **19/20**、
   storage **0/17**。Phase 5 关闭的 3 条变体是：
   - 路径：`DELETE /itwins/{id}/image`（Phase 5 新增）；
   - 路径：`DELETE /accesscontrol/itwins/{id}/members/groups/{groupId}`
     （Phase 5 新增）；
   - method：官方 `PUT /imodels/favorites/{id}`（Phase 5 新增，Hub `POST`
     保留为 alias）。
   但**语义不宣称全覆盖**：Hub image 同时有 typed `itwin_images` rows 与
   scalar `itwins.image`/`imageName` 列，官方仍是 singular 模型；官方 image
   `GET/PUT` 仍与 Hub 的 typed+scalar 表示发散；group member DELETE 的
   detach 语义与 Hub soft-delete 不同（见 §3.6/§3.9/§3.12）。Phase 6 已
   live 证明 image upload/aggregate DELETE、group DELETE、favorites PUT
   的真实 HTTP 行为（P6），但**不改变官方路由计数**，也不构成语义等价。
   Hub 扩展 mutation 列表按本审计口径为 **48** 条（Phase 4 为 49，移除已
   收敛的重复 checkpoint handler）；该列表与官方语义有重叠，**不能与 100
   相加**。
5. **Phase 5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/21 收口与仍开放项：**
   - **已关闭：** G-X1（公共 checkpoint 重复路由）——NamedVersionsController
     上重复的 GET/PUT handler 已删除，CheckpointsController 成为唯一权威；
     `PUT` 单独设置 `allowLegacyApiKey:false`，共享 key 不再绕过写 RBAC。
     Phase 6 live 进一步证明 outsider + 有效 `X-API-Key` 返回 403（非 404），
     日志为 `legacy_api_key_denied_by_route`。
   - **路径/方法已关闭：** G-X4 的 3 条官方变体；Phase 6 live 证明 image
     upload/aggregate DELETE、group DELETE、favorites PUT 的真实 HTTP 行为，
     但 image/group 语义缺口仍在。
   - **已对齐：** `PEP_ROUTE_EXCEPTIONS` 当前反射 **42** 条；STATUS/board/
     EXCEPTIONS/B3 已按 42 对齐；历史 AIRR 的 43 保留原文并加日期注记。
   - **Phase 7 G-X6 关闭：** `POST /accesscontrol/itwins/{id}/members/groups`
     的 duplicate-direct-member 500 已修复并 live-verified（53/53）：existing
     direct editor + new group 201、repeat 201 无重复；soft-deleted direct
     member reactivation 201（active、stored email preserved、roleIds empty、
     access 200、cache no old manage）；cross-iTwin/missing 404 无 mutation；
     outsider 403；HTTP 500 count 0；validation 400 且无 mutation/cache
     change；targeted 8 suites/67，Hub 全量 203/1944。
   - **Phase 8 G-X7 关闭：** sibling direct-member re-add 500 已修复并
     live-verified（43/43）：active duplicate/owner 409 无 write；soft-delete
     后 uppercase email re-add 201（one active row、stored lowercase email、
     requested Viewer role、outbox 1、access 200/cache without old manage）；
     legacy email-keyed alias canonicalized numeric userId；facade active 409 /
     soft-deleted 201 / Owner 403；validation V1–V8 → 422 无 DB/cache/outbox
     mutation；parallel first adds 201+409、one row、no 500；G-X6 group-add
     smoke 201/201；HTTP 500s 0；targeted 5/49，Hub 全量 206/1980。
   - **Phase 8 仍开放残留（Phase 12 后更新）：** unattributable 23505 仍可
     500；multiple historical soft-deleted alias rows 只恢复 one；historic
     emails matched case-insensitively but not backfilled；owner legacy alias
     keys beyond resolved id/normalized email 可能 missed；group-add
     concurrent first-add race 仍在；validation HTTP status 是 422 不是 400
     （Phase 8 时点私有 backlog 5；G-X7 本身已关闭；Phase 14 当前
     backlog 1（group））。image prefix 大小写已由 Phase 14 关闭；3 个未
     live `@UploadedFile` 路由仍在；per-image blob 债务已由 Phase 11 关闭；
     favorites 五条写入的 UUID guard 已由 Phase 11 关闭；系统性
     guard-before-pipe UUID 已由 Phase 12 关闭；briefcaseId/resourceId
     500 已由 Phase 13 关闭。
   - **Phase 9 C1 完成：** 5 条代表 annotated routes（changeset.push、
     briefcase.write、doc.write、version.write、doc.manage）；**25/25**
     action checks + **42/42** legacy+write baseline；B4 live full-success
     **4/50**、exercised **5/50**（version.write 仅 auth-only 404）；OBO
     admin/editor/writer 四动作 allow，viewer 仅 doc.read，outsider 403；
     `PATCH /imodels/{id}` 是 **doc.write**（不是 doc.manage），doc.manage
     在 `PATCH /imodels/{id}/changesets/{changesetId}` 实测；Phase 9 时
     C2/C3/C4 均未跑。
   - **Phase 10 C4 采样完成：** `ServiceAuthGuard` 在
     `allowBearerServiceToken:true` 路由同时收到 `X-Service-Token` 与
     `Authorization: Bearer <service JWT>` 时曾接受歧义；现在验证前返回
     **401 `conflicting_service_credentials`**（不进入 handler/principal，
     不写 token/query guard 日志；单凭证与非 opt-in pairing 不变）。隔离
     fresh 栈 **36/36** service-token 负例：valid MS `data.changesets.read`
     GET 200；worker scope 403；worker 到 MS-only checkpoint PUT 401；
     bad header + valid shared key 401 无回落；user-only GET 401
     `route_not_service_enabled`；disable/rotate/expiry 均 401；单 header/
     Bearer internal claim auth accepted（handler 409 generation-disabled）；
     双凭证/malformed/empty Bearer 401 conflict fail-closed；query-sentinel
     401 且 guard 行 query-free；checkpoint job side effect 0；token/secret
     log hits 0。**C4 仅采样负例，不是完整 C4/C2/C3 矩阵，不增加 B6 7/19。**
     Phase 10 时点 tests **206/1990**；Phase 13 时点 **214/2111**；Phase 14
     当前 **214/2123**；generic pino access log 仍输出 originalUrl/query
     （pre-existing residual；测试无 token 泄露）。
   - **Phase 11 image/favorites 卫生修复：** per-image iTwin DELETE 现删除
     managed blob（path-iTwin 绑定后仅删 row 的 storagePath；`itwins/{id}/
     images/` 下单一安全对象名；missing/blank path 或 missing blob 删 row；
     非 404 storage failure 留 row；foreign/traversal fail-closed；
     cross-iTwin/missing 404 不触 storage）。隔离 live **23/23**：2 uploads
     → 删一条 row/blob、删第二条→0/0；missing blob 204；cross-iTwin 404 不触
     storage；Azurite stop 500 row 保留、restart retry 204；traversal
     fail-closed 500 row 保留；aggregate DELETE 204 typed/scalar/blobs 0。
     Favorites 5 条写路由加 route-scoped `UuidParamGuard`（loose UUID
     8-4-4-4-12）：malformed/missing id 在 authorization/DB 前 400 `id must
     be a UUID`；valid 204 不变；`addToFavorites` 并发 23505→幂等 204（仅
     该路径）。隔离 live **26/26**：5 条 malformed 400、0 DB mutation/0
     invalid-uuid SQL；valid PUT 204 一行；repeat 204 一行；parallel PUT
     204/204 一行无 500；POST alias/DELETE/deprecated aliases 204 行数正确；
     outsider 403 无行。Phase 11 时点 tests **207/2016**（targeted 9/165；
     live 49/49 = Task A 23 + Task B 26）。**残余（Phase 14 后更新）：**
     系统性 guard-before-pipe UUID 已由 Phase 12 关闭；briefcaseId/
     resourceId 500 已由 Phase 13 关闭；image prefix 大小写与 aggregate
     DELETE trailing slash 已由 Phase 14 关闭；group soft-delete/
     direct-member default-viewer、23505 SQLSTATE-only、uppercase orphan
     narrow caveat；私有 backlog 1（group）。**不改变 B4/B6 counts，也不
     宣称完整 image/favorites 矩阵。**
   - **Phase 12 系统性 guard-side UUID 完成：** shared loose-UUID helper；
     ResourceAccessGuard 在 authorization DB 前校验 itwin/iModel/repository
     path params（missing 404；present malformed 400）；SystemAgentOrResourceGuard
     branch 3 同样；ActionAccessGuard 在 action+dual action mode 校验
     iModel→400（无 observation/resolver）；signed service branch 1 在
     scope/pin 后校验（wrong scope/pin 仍 401/403 precedence；malformed
     400），branch 2/legacy 不变；favorites UuidParamGuard 重构为 shared
     helper。隔离 live：legacy malformed iModel 400 `iModelId must be a
     UUID`、valid nonexistent 404、existing 200、viewer 200/outsider 403；
     malformed iTwin 400 `id must be a UUID`、valid nonexistent iTwin 403
     （pre-existing RBAC-before-404 decision）、editor/viewer 200/200、
     outsider 403；malformed repository 400、nonexistent 404；action-mode
     malformed PATCH `/imodels/not-a-uuid` 400、无 resolver/observation
     7/7；signed service malformed iModel changesets/briefcases 400、无
     handler、无 invalid-UUID SQL、valid 200、wrong scope 403 precedence、
     wrong pin/invalid token 401；guard-covered malformed requests 0 UUID
     SQL/22P02/QueryFailed；token/secret logs 0。**无 live data-plane route
     声明 itwinParam/repositoryParam；service iTwin/repository 校验仅
     unit/synthetic（live N/A）。** **残余（Phase 14 后更新；Phase 12
     时点）：** changesetId malformed→404 handled；briefcaseId/resourceId/
     facade 500 已由 Phase 13 关闭；image prefix/trailing slash 已由
     Phase 14 关闭；其他 IDs handler/service-validated；group/23505/
     uppercase orphan caveat；no full C2/C3；私有 backlog 1（group）。
     Phase 12 时点 tests **209/2064**；B4/B6 counts 不变。
   - **Phase 13 malformed briefcase/resource/facade IDs：** briefcase
     UUID-only GET/PATCH/keep-alive/release/sync malformed→400 before
     service/DB；`DELETE /:briefcaseId` 保留 all-digit pool-number 解析与
     UUID 支持，malformed→400；numeric locks briefcaseId 语义不动；
     checkpoint 已用 ParseUUIDPipe。`/repositories/:id/resources/
     :resourceId` GET/PATCH/DELETE 在 service 前 400；iTwin facade
     resourceId 路由同样；全部 8 条 facade `/itwins/:iTwinId/
     repositories/:repositoryId...` 校验 repositoryId→400，关闭该区域最后
     一个已知 malformed-ID 500 surface。隔离 live **57/57**：fixed-route
     malformed 400；valid/nonexistent 行为不变（200/404/204；numeric pool
     DELETE 204；release state mutation）；facade 8/8 malformed 400；
     briefcase/resource regression smoke；该 surface 无当前 residual 500；
     fixed-route UUID SQL/invalid-UUID/QueryFailed/22P02 0；token/secret
     logs 0；隔离栈已清理、live hashes 未变。**仅 legacy auth mode；不
     对这些路由宣称 action-mode。** Phase 13 时点 tests **214/2111**；
     B4/B6 counts 不变；Phase 13 时 backlog 3（image casing/trailing
     slash/group soft delete），其中 image casing/trailing slash 已由
     Phase 14 关闭；23505 caveat 保留；no full briefcase/resource/facade
     matrix、C2/C3、B4/B6/Gate/release/production 声明。
   - **Phase 14 image storage hardening：** `getiTwinImagesPrefix`/
     `getiTwinImagePath` lowercase iTwin UUID；upload 与 prefix sweep 共享
     canonical keyspace；aggregate DELETE 在 canonical sweep 之外删除每行
     storagePath（validated managed prefix/safe object name，before DB
     transaction；null/blank skip、missing blob absent、unsafe/foreign
     fail-closed、non-404 storage failure DB intact；storagePath 不进 DTO）；
     trailing-slash `/itwins/:id/image/` handler-level 404 before state/
     storage/DB；normal `/image` 204。隔离 live **35/35**：mixed-case
     upload→200 canonical lowercase DB storagePath、lowercase prefix 1/
     uppercase 0；GET 200；aggregate DELETE via lowercase 204 typed/scalar/
     lower/upper blobs 0；repeat 404 ImageNotFound；historical mixed-case row
     path with real mixed blob→DELETE 204 row/mixed blob/lower prefix 0；
     trailing slash 404 row+blob retained，normal 204/0/0；NULL/blank 204；
     missing blob 204；traversal 500 fail-closed retained then recovered；
     Azurite stop 500 DB intact/restart 204/0/0；final rows 0、itwins/
     blobs 0、uppercase orphans 0；invalid-UUID SQL/QueryFailed/22P02 0；
     token/secret logs 0；隔离栈清理、live hashes 未变；legacy auth only、
     no B4/B6/Gate。tests **214/2123**；私有 backlog **1**（group soft-
     delete/direct-member default viewer）。**窄 caveat：** 无 itwin_images
     行的 uppercase orphan blobs 可能绕过 lowercase sweep；row-referenced
     historical blobs 已处理；23505 caveat 保留；no other image residual
     500 in tested surface；无完整 image matrix、C2/C3、B4/B6/Gate/release/
     production 声明。
   - **Phase 15 B6 C3 briefcase owner-route matrix：** enforce 下 6/6
     briefcase owner routes、**43/43** executed checks；create/acquire/
     PATCH/keep-alive/release/DELETE 的 owner、cross-OBO、service-only、
     viewer、malformed/missing 行为均按预期；OBO create 无 body `userId`
     预期 401 但实际 201 owner=editor1，记录为未满足预期而非 401 pass；
     DB owner=editor1、actorType=`user_via_service`、actorUserId=3、
     actorServiceName=`service:modeling-server`；releases inactive、
     deletes soft-deleted 且带 actor fields。**Audit gap：**
     `write_audit_events` 仅 create（4）/acquire（4），**无 update/release/
     delete audit rows**。shadow **23/23** 仅记录 known residual：body-
     authoritative create、acquire/release service-only/OBO/cross 401、
     PATCH/keep-alive/DELETE 无 owner check（200/204/204）；**不宣称
     shadow 已修复**。Phase 15 时点 combined B6 live service+OBO **9/19**
     （6 briefcase + lock 1 + changeset 2）为 composed/derived；C3
     locks/changeset/NV 未跑。
   - **Phase 16 B6 C3 lock owner-route matrix：** 先修复真实 security
     blocker：`POST /locks` 曾接受 signed service token + another user's
     OBO 并在他人 briefcase 创建 lock（201）；修复为 effective requester
     （OBO/JWT）+ existing P0-B2 ownership check；other-user/missing
     identity → 403、no row；numeric pool IDs 保留；shadow
     service-only/other-user lock create 现 fail closed 403（此前 201）。
     enforce **62/62** checks、**8/8** lock routes；DB 9 lock rows 均
     owner userId=3（editor1）、无 other-user row。**Audit gap：**
     `write_audit_events` 仅 `briefcase.acquire` ×8，**无 lock audit
     actions**。shadow **24/24** observations 全部 service-only/other-user/
     cross fail closed 403，仅记录 residual observations，不是 passes；
     initial harness bug 使用 undefined lock IDs 曾产生 500/invalid-UUID
     SQL，已披露；final clean logs invalid-UUID/QueryFailed/22P02 0。
     combined B6 live **16/19 composed**（6 briefcase + 8 locks + 2
     changeset），非单次 run；C3 剩余 changeset file/complete/
     locks-release + NV/extended-data/groups；tests **215/2133**；
     backlog 2（group + lock audit-event gap）。
   - **Phase 17 changeset owner-route 与 `/file` 修复：** 先修复 security
     blocker：changeset create/file/complete/locks-release 缺少 owner
     assertion，service+OBO other user 可操作另一用户 changeset（`POST
     /file` 201 on editor1's changeset）；effective requester（OBO else
     JWT；service alone 永不是 user）+ changeset ownership via briefcase
     owner；create 在 transaction/chain/audit 前检查；file/complete（POST/
     PATCH）/locks-release/generic PATCH `state=fileUploaded` 同一 assert；
     other-user/service-only/missing identity 403；missing briefcase 404；
     duplicate 409；second root/missing/non-head parent 422 不变。
     **Functional `/file` fix：** 不再更新 immutable `filePath`/`fileName`/
     `fileSize`/`state`（append-only 500 已移除）；owner different legacy
     fileName 201 existing path；fileSize mismatch 409
     `ChangesetFileSizeMismatch`；missing filePath 409
     `ChangesetFileDescriptorMissing`；sealed 409 `ChangesetAlreadySealed`
     （registry 注册，production nested `error.code` 已测）。enforce
     **29/29**；shadow **24/24 observations** 均记录 residual（service-
     only create/file/complete/locks-release 403；owner OBO file/complete/
     create/release 403 in shadow；owner JWT succeeds），不是 passes。DB 15
     changesets（4 `fileUploaded`）；audit 仅 `briefcase.acquire` ×1 +
     `changeset.create`（14 user_jwt + 1 user_via_service），**无 file/
     complete/locks-release audit rows；lock audit gap 仍在**。B6 live
     **19/19 composed**（6 briefcase + 8 locks + 5 changeset handlers）；
     C3 NV/extended-data/groups 仍 user-only/unrun；tests **217/2174**；
     backlog 3（group + lock audit-event gap + changeset file/complete/
     locks-release audit gap）。
   - **Phase 18 B4 C2 deny-side/guard-allow matrix：** isolated action+write
     canary（`AUTHZ_ACTION_METADATA=action`、`AUTHZ_WRITE_SEMANTICS=write`、
     `AUTHZ_ENFORCE=off`、attribution shadow、真实 JWT/ACL）；50 条固定
     `@RequireAction` 路由机械提取自 PEP route-metadata test。Viewer JWT
     403 `Forbidden`/`insufficient_permission` **50/50**；outsider JWT 同
     **50/50**；admin/owner JWT non-403 **50/50**（guard-allow only）。
     Admin status：18×422、18×404（ChangesetNotFound 6、generic 6、
     BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、
     2×201、2×200、2×400；12 admin 2xx 是 guard-allow observations，不是
     business-success claims。分类 **50 PASS / 0 DEVIATION / 0 FAIL /
     0 N/A**；100 expected action-deny log lines、0 resolver errors；
     invalid-UUID SQL/QueryFailed/22P02/append-only 0；token/secret logs 0；
     隔离栈清理、live hashes 未变。**Scope：C2 deny-side/guard-allow
     only**；不是完整 C2 business allow/deny、B4 activation/completion 或
     B4/B6/Gate 完成；C1 5-route allow 与 P15/P16/P17 owner-route allow
     evidence 独立；admin 2xx/400/404/422 不是 business successes；
     action+write only with `AUTHZ_ENFORCE=off`；no service-token/OBO path。
     B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；C2 deny-side
     50/50 + admin guard-allow 50/50；B6 19/19 composed 不变；backlog 3；
     Gate 不变。
   - **Phase 19 NV DELETE/B7 audit/19B/19C：** missing/soft-deleted NV
     DELETE 返回 **404 `NamedVersionNotFound`**；顺序 204→404、并发
     204+404、一个软删除行/一个 delete 审计事实；B7 同事务
     `write_audit_events` 覆盖 NV create/update/delete +
     `changeset.complete`；PATCH/DELETE NV 与 generic PATCH changeset
     opt-in `WriteAttributionGuard`（默认 off/legacy）；归因开启且缺审计
     基础设施时 NV/changeset create+complete/briefcase create+acquire
     fail-closed。19B action+write **25/26**（checkpoint-worker 401
     route-pin deviation，不是 pass）、legacy+write **24/24**；19B audit
     24 行（nv.create 13、update 4、delete 4、changeset.complete 1、
     changeset.create 1、briefcase.acquire 1），seq/prevHash 有效；
     missing DELETE 零审计；runtime numeric `actorSessionId` vs DB
     varchar canonicalization residual。19C 顺序/并发 DELETE 204/404、
     missing UUID 404 零审计、generic PATCH complete 幂等、10 audit rows、
     无 500/invalid-UUID SQL/QueryFailed/22P02/append-only。**B4 当前
     7/50 2xx、8/50 exercised、B4U 30/50；B6 19/19 composed 不变；
     NV/extended/groups 仍 user-only；checkpoint 无成功写；full C2
     business 未跑；tests 219/2192；backlog 2（group + lock/locks-release
     audit gap；`/file` 为 read/presign 不计入）；Gate 不变。**
   - **Phase 20 extended-data/groups 缺陷/cascade/20C/20D/20E：** flat/nested
     group DELETE、extended-data DELETE 静默 204 修复为 coded 404；
     parent changeset `ChangesetNotFound`；group member add 先验 changeset
     避免 FK 500，remove absent member idempotent 204、duplicate 409；
     malformed NV `versionId` 400；group-member `changesetId` 40-hex 可用；
     changeset DELETE 同事务清理 ext/legacy group/v2 membership，group
     changesetCount 2→1；child delete 接受 soft-deleted parent，adds 要求
     active。20C：action+write **119/119**、legacy+write **119/119**、
     normalized mode differences 0；16 routes（NV 3 reference + ext 6 +
     groups 7）；admin/editor 2xx all、viewer/outsider 403 all；missing/
     malformed/duplicate 4xx 或预期 idempotent 204、零 DB/audit mutation；
     duplicate member 409；无 500；DB delta 32 allow changed。20D：
     changeset DELETE 204、C soft-deleted/C2 active、C ext/legacy/v2 子行
     消失、collection GET 无 C、audit unchanged/chain valid；stale child
     204→404/204→idempotent 204；13-route regression 52/52。**B4 19/50
     2xx、20/50 exercised（去重；真实新增 12；13-list 含 Phase9 nestedCreate）、
     B4U 30/50；C3 13/13 user-only 子集 live-covered（ext 6 + groups 7 =
     13 条 doc.write；20C 16 条含 NV 3 reference）；B6 19/19 composed 不变；
     ext/groups 仍 user-only、无 service/OBO；checkpoint 无成功写；ext/group
     audit delta 0；cross-user 写为 document-scoped、无 per-user ownership
     contract；concurrent member FK/count race 未关闭；tests 221/2212；
     backlog 2；Gate 不变。** 见
     [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)。
   - **Phase 21 briefcase keep-alive/DELETE/21B/21C：** missing/soft-deleted
     keep-alive 与 DELETE 改为 coded **404 `BriefcaseNotFound`**；
     `updateLastUsed`/`remove` active-only、affected=0 → 404；DELETE 先
     missing 检查再 cascade；repeat/concurrent DELETE 204+404；numeric pool
     miss coded 404。`POST /changesets/:id/file` OpenAPI annotation
     **200→201**（wire 已 201，无 runtime 变化）。21B：action+write
     **75/75**、legacy+write **75/75**；9 routes = 6 briefcase.write + 3
     changeset.push；admin/editor 2xx all、viewer/outsider 403 all；
     missing/malformed/invalid coded 4xx、零 DB/audit mutation；B4
     **27/50 2xx、28/50 exercised**（去重；真实新增 8；9-list 含 Phase9
     briefcase PATCH）、B4U 30/50；file presign 201、complete
     POST 201/PATCH 200/repeat PATCH 200、目标 fileUploaded、每个一个
     changeset.complete fact；cross-user action+write 均 403；legacy
     briefcase update/keep-alive/delete 200/204/204（document-scoped
     `ownerScope`）、release/file/complete 403（contract note）。21C
     **51/51**：soft-deleted keep-alive editor1/admin/editor2/repeat 404，
     lastUsedAt 在 keep-alive 尝试间不变；numeric pool 999999 DELETE 404、
     valid 204、repeat 404；active keep-alive 204 推进 lastUsedAt；
     concurrent DELETE 204+404；9-route regression 9/9；无 500。Audit 每
     mode 18 行（briefcase.create 8、acquire 2、changeset.create 4、
     changeset.complete 4），链有效；briefcase update/keep-alive/release/
     delete 与 file 无 audit；B7 不是 WORM；DELETE 经 @UpdateDateColumn
     推进 lastUsedAt 是 semantics caveat（除非 owner 要求删除时冻结）。
     **B4 27/50、28/50（去重）、B4U 30/50；B6 19/19 composed 不变；
     checkpoint 无成功写；full C2 未完成；tests 221/2218；backlog 2；
     Gate 不变。**
   - **仍开放：** checkpoint `GET` 的既有共享 key legacy 行为（X-27 不变）；
     GET 现走 CheckpointsController 类级 `JwtUserValidationGuard`（user JWT
     必须仍映射到现有 user 行；收紧非扩权）；checkpoint `PUT` 无成功写
     live 证据；B4 `write` 单独打开时 decision/projection 已承认写权限而
     公开路由仍要求 Manage；任何灰度都必须把 `action`、MS 写门禁与 UI Write
     档一起评审，不能只切 `write`。Phase 21 后仍 open：briefcase shadow
     body-authoritative（不是 enforce）、lock/locks-release audit 缺失
     （AIRR Proposed）、changeset locks-release audit 缺失；briefcase
     update/keep-alive/release/delete audit 仍缺失；ext/groups 仍
     user-only、无 audit、无 service/OBO；C2 仅 deny-side/guard-allow
     完成，full business allow/deny per-route 未跑；admin 2xx/400/404/422
     不是 business success；B6 19/19 是组合计数，不表示 B6 完成。
6. **Owner 决策与顺序见 §5–§6。** 所有下一步 canary/实现均可在隔离环境
   default-off 下完成；默认值变更与生产激活必须另行 owner/ARB 批准。
   Phase 5 只完成 §6 的 C5（checkpoint 路由收敛）与官方路径补齐；Phase 6
   执行的是 checkpoint/image/group/favorites 四族 focused live canary；
   Phase 7 只做 G-X6 group-add 修复/live；Phase 8 只做 G-X7 direct-member
   re-add/facade 修复/live；Phase 9 完成 §6 的 **C1**（5 条代表路由，
   25/25 action，42/42 legacy）；Phase 10 只采样 §6 的 **C4** service-token
   负例（36/36）并修复 Bearer/header 冲突；Phase 11 只做 per-image blob
   cleanup 与 5 条 favorites write 的 UUID/23505 卫生；Phase 12 做系统性
   guard-side UUID 校验（itwin/iModel/repository + action + signed service
   branch 1）；Phase 13 关闭 briefcase/resource/facade malformed-ID 500
   surface；Phase 14 关闭 image casing/trailing slash（lowercase keyspace、
   per-row storagePath cleanup、trailing-slash 404）；Phase 15 完成 **C3
   briefcase 子集 6/6**（enforce 43/43；shadow 23/23 仅记录残余）；
   Phase 16 完成 **C3 lock 子集 8/8**（enforce 62/62；shadow 24/24
   observations），并修复 `POST /locks` ownership blocker；Phase 17 完成
   **C3 changeset 子集**（5 handlers、enforce 29/29；shadow 24/24
   observations，并修复 changeset owner 与 `/file` descriptor 问题）；
   Phase 18 完成 **C2 deny-side/guard-allow**（50 固定 action routes；
   viewer/outsider 403 50/50；admin/owner non-403 50/50 guard-allow；
   50 PASS/0 deviation/fail/N/A），**full C2 business allow/deny 未跑**；
   Phase 20 完成 ext/groups 20C/20D/20E；Phase 21 完成 briefcase
   keep-alive/DELETE 21B/21C；C3 NV/ext/groups 已有 user-only live，但仍
   无 service/OBO，ext/groups 无 audit；C4 不是完整矩阵；完整
   image/favorites、briefcase/resource/facade、image storage matrix 未跑；
   **Phase 24 当前 B4 50/50 2xx（composed）、50/50 exercised、B4U 30/50；
   tests 224/2239（G-H2 +1 suite/+4 tests）；backlog 2（group +
   lock/locks-release audit gap）；checkpoint PUT 已有 200 scheduled，但无
   successful/真实字节/readback/NV 打开；full C2 未完成**；C0/C5/C6–C10
   未完成。

---

## 1. 方法、边界与证据等级

### 1.1 审计范围

本次审计的“mutation”指 HTTP `POST`/`PATCH`/`PUT`/`DELETE`。范围按任务清单取
以下十族：

| # | 路由族 | 说明 |
|---|---|---|
| A | changesets 与 changeset groups | 创建/上传/完成 changeset、extended data、group、lock release、batch download |
| B | briefcases | create/acquire/release/patch/keep-alive/delete |
| C | locks | 全部锁写与释放 |
| D | named versions | create/update/delete/checkpoint |
| E | baseline | 官方 baselinefile complete + Hub upload/failed/requeue/admin repair |
| F | images/thumbnails | iTwin image、iModel thumbnail |
| G | favorites/recents | iModels 与 iTwin 的收藏/最近 |
| H | iModel lifecycle/permissions | create/update/delete/clone/fork/rolepermissions/userpermissions、permission templates/grant |
| I | access-control | roles/members/groups/invitations/shares/jobs |
| J | storage | 官方 folders/files/recyclebin（Hub 未实现 REST 面） |

内部 checkpoint agent（claim/storage-token/heartbeat/complete/failed）作为 B6
服务路由单独列出，不计入上面的公开计数。

**本次计数是 scoped，不是 Hub-wide。** 以下 5 个公开 mutation handler 不在
十族内，**未计入 100 公开 mutation / 27 service-enabled / 22 公开 service /
21 access-control handler 的计数**：

| 路由 | 现状 | 影响 |
|---|---|---|
| `POST /imodels/{iModelId}/versionrefs`；`PATCH /imodels/{iModelId}/versionrefs/{refId}`；`DELETE /imodels/{iModelId}/versionrefs/{refId}`（3 条） | `IMODELS_MANAGE`；无 action、无 service；`POST` 有 write-attribution 元数据但无 service 通道 | 不在 B4 action 面；不能 OBO；若未来 service 化必须补路由/attribution |
| `POST /imodels/{iModelId}/history/compare`（读类） | `IMODELS_WEBVIEW`；无 action/service | 不构成文档写；不在 B4/B6 路由覆盖 |
| `POST /imodels/{iModelId}/history/restore`（写类） | `IMODELS_MANAGE`；无 action/service | 未审计的写面；恢复语义需 owner 决定是否纳入 B4/B6 |

**其他不在本次范围：** iTwin create/update/delete、repositories、exports、
webhooks、users、account-settings、operations、本地 `/files/upload`。它们不
属于本次 B4/B6 文档内容写路由；webhooks 只有 JWT + WebhookAccessGuard，
不含 B4 action。Phase 13 修复了 repository/resource/facade malformed-ID
500（§3.13），但 repositories 仍不在 100 scoped count。上述 5 条
versionrefs/history 应进入下一轮 canary 清单或 owner 明确接受的
out-of-scope 记录（G-X5）。

### 1.2 方法与计数口径

1. 用公共 `docs/api-specs/{imodels-v2,itwins,access-control-v2,storage}.json`
   枚举官方 mutation 路由（operation 的 method + path）。
2. 只读对照 audited Hub tree 的路由装饰器/guard/service 元数据；与 D7 canary
   基线相比，B4/B6 相关路由与 authz/service-identity 代码无差异，因此 D7 的
   sanitized 结论仍适用于 audited tree。
3. 逐条映射：所需 action/permission、B4 两开关是否影响、B6 service scope/pin、
   OBO/owner 语义、现有单测/canary 证据与精确缺口。
4. “handler”按 Nest 控制器方法计数；“唯一路径”按 method + path 去重。
   **当前为 100 handler / 100 唯一 path。** Phase 4 审计快照为 98/97，
   当时有 1 条重复 `PUT` checkpoint 路径（见 §3.4）；Phase 5 已删除
   NamedVersionsController 上的重复 handler，CheckpointsController 成为
   单一权威，故 98/97 是历史口径，不是当前计数。
5. 图像聚合 DELETE 的表示法与事务证据见 §3.6：Hub 同时维护 typed
   `itwin_images` 行与 scalar `itwins.image`/`imageName` 列；两者在同一 DB
   事务中清除，且在 managed storage prefix 删除之后。Phase 5 仅以 mock
   EntityManager 单测；Phase 6 已在隔离真实 Postgres/Azurite 上 live 证明
   该顺序、事务与 blob 删除。
6. Phase 6 是 **isolated real-HTTP canary**：fresh Postgres/Redis/Azurite/
   Maildev 的 `p1-p5-canary`，Hub Phase 5+6 代码，ordered migrations 59/59；
   真实 JWT 用户（admin/editor/viewer/outsider/groupuser）、真实 ACL 行、
   真实签名 service clients（modeling-server `data.*` 含
   `data.checkpoints.write`；checkpoint-worker 仅 `data.briefcases.read`）。
   只覆盖 checkpoint/image/group/favorites 四族；无 MS/BFF/browser/release
   测试；不是完整路由矩阵或生产 canary；live 栈未碰，隔离栈已清理。
7. Phase 7 是 **G-X6 isolated live canary**：fresh Postgres/Redis/Azurite/
   Maildev、Hub source with fix、ordered migrations 59/59；真实 JWT/ACL；
   **53/53** checks（main 36/36 + supplemental 17/17），只覆盖
   `POST /accesscontrol/itwins/{id}/members/groups` 的重复/复活/校验/负例；
   无 MS/BFF/browser/release；不是完整矩阵或生产 canary；live 栈未碰，
   隔离栈已清理。
8. Phase 8 是 **G-X7 isolated live canary**：fresh Postgres/Redis/Azurite/
   Maildev、Hub source with fix、ordered migrations 59/59；真实 JWT/ACL；
   **43/43** checks，覆盖 direct-member re-add/soft-delete/reactivation/
   legacy alias/facade/validation/parallel first adds；无 MS/BFF/browser/
   release；不是完整矩阵或生产 canary；live 栈未碰，隔离栈已清理。
9. Phase 9 是 **B4 C1 isolated action+write canary**：fresh Postgres/Redis/
   Azurite/Maildev、ordered migrations 59/59、Hub Phase 8 merged、
   `E2E_AUTO_INIT=true` test initializer only、checkpoint generation off；
   真实 JWT/ACL/share/service tokens；5 条代表 action routes 上 **25/25**
   action checks + **42/42** legacy+write baseline；4 full-success 2xx +
   1 version.write auth-only 404 = **5/50 exercised** / **4/50 2xx**；
   Phase 9 时无 C2/C3/C4；无 MS/BFF/browser/release；不是完整矩阵或生产
   canary；live 栈未碰，隔离栈已清理。
10. Phase 10 是 **B6 C4 service-token isolated canary**：fresh Postgres/
    Redis/Azurite/Maildev、ordered migrations 59/59、真实 JWT/ACL/service
    clients、TTL=300（valid 300–900；TTL=1 invalid，未使用）；**36/36**
    service-token 负例/边界检查（wrong service/scope、shared-key fallback、
    user-only route、disable/re-enable、rotate、单 header/Bearer、双凭证
    conflict、malformed/empty Bearer、query sentinel、expiry）。先修复
    `ServiceAuthGuard` 的 Bearer+header 歧义（见 §4 G-C7/§6 C4）；C4 仅
    采样负例，不是完整 C4/C2/C3 矩阵；无 MS/BFF/browser/release；不是
    生产 canary；live 栈未碰，隔离栈已清理。
11. Phase 11 是 **image/favorites live hygiene**：per-image iTwin DELETE
    删除 managed blob（安全 storagePath 条件；missing/blank path 或 missing
    blob 删 row；非 404 storage failure 留 row；foreign/traversal fail-
    closed；cross-iTwin/missing 404 不触 storage）**23/23**；favorites 5 条
    write 前 route-scoped `UuidParamGuard` 使 malformed/missing id 在 auth/DB
    前 400，`addToFavorites` 并发重复 23505→幂等 204 **26/26**；总计
    **49/49**（Task A 23 + Task B 26）；fresh isolated stack、migrations
    59/59；targeted **9 suites/165**；Phase 11 时点 tests **207/2016**。
    **不改变 B4/B6 counts；不是完整 image/favorites matrix、C2/C3 或生产
    canary。**
12. Phase 12 是 **systemic guard-side UUID validation**：shared loose-UUID
    helper；ResourceAccessGuard 在 authorization DB 查询前校验 itwin/
    iModel/repository path params（missing 404；present malformed 400）；
    SystemAgentOrResourceGuard branch 3 同样；ActionAccessGuard 在 action+
    dual action mode 校验 iModel→400（无 observation/resolver）；signed
    service branch 1 在 scope/pin 后校验（wrong scope/pin precedence 401/
    403；malformed 400）；branch 2/legacy 不变；favorites UuidParamGuard
    重构为 shared helper。隔离 live matrix 覆盖 legacy/action/service
    样本；**service iTwin/repository 校验无 live data-plane route 声明，
    仅 unit/synthetic（N/A live）**；Phase 12 时点 tests **209/2064**；
    briefcaseId/resourceId 500 由 Phase 13 关闭；changesetId 404 handled
    等残余见 §3/§4。
13. Phase 13 是 **malformed briefcase/resource/facade ID 修复**：briefcase
    UUID-only GET/PATCH/keep-alive/release/sync 在 service/DB 前 400；
    `DELETE /:briefcaseId` 保留 all-digit pool-number 解析与 UUID 支持；
    numeric locks briefcaseId 语义不动；repository resourceId 与 iTwin
    facade resourceId 400；全部 8 条 facade repositoryId 路由 400；隔离
    live **57/57**；valid/nonexistent 行为不变；**该 surface 无当前
    residual 500**；Phase 13 时点 tests **214/2111**；仅 legacy auth mode。
14. Phase 14 是 **image storage hardening**：lowercase iTwin UUID keyspace；
    aggregate DELETE 逐行 storagePath cleanup + canonical prefix sweep；
    trailing-slash `/itwins/:id/image/` handler-level 404；隔离 live
    **35/35**；mixed-case upload/delete、historical mixed-case row、NULL/
    blank/missing/traversal/storage-failure、normal delete 均覆盖；tests
    **214/2123**；backlog 1（group soft-delete/direct-member default）；
    legacy auth only；no full image matrix/C2/C3/B4/B6/Gate。
15. Phase 15 是 **B6 C3 briefcase owner-route enforce/shadow 矩阵**：
    fresh stack、migrations 59/59、`E2E_AUTO_INIT` test initializer、真实
    service token + OBO；同一 DB 先 enforce 后 shadow 重启。enforce 下
    6 条 briefcase owner routes **43/43** executed checks，distinct routes
    **6/6**；shadow **23/23** 只记录 known residual behavior；DB actor
    fields 正确；audit 仅 create/acquire，**update/release/delete 无 audit
    rows**；OBO create 无 body userId 预期 401、实际 201 owner=editor1，
    记录为未满足预期而非 pass。combined B6 live service+OBO **9/19**
    （6 briefcase + lock 1 + changeset 2）为 composed/derived；C3 的 locks/
    changeset/NV 未跑；tests **214/2123**（no code changes）；invalid-UUID
    SQL/QueryFailed/22P02 0；token/secret logs 0；无 B4/B6/Gate 完成声明。
16. Phase 16 是 **B6 C3 lock owner-route enforce/shadow 矩阵**，先修复
    `POST /locks` 接受 signed service token + another user's OBO 的
    ownership blocker（effective requester + P0-B2 owner check；other-
    user/missing identity → 403 no row；numeric pool IDs 保留；shadow
    service-only/other-user create 现 403）。enforce **62/62** checks、
    8/8 lock routes；DB 9 rows 全 owner userId=3；shadow **24/24**
    observations 均 fail closed 403（residual observations，不是 passes）；
    `write_audit_events` 仅 `briefcase.acquire` ×8，**无 lock audit
    actions**；initial harness bug 的 undefined lock IDs 500/invalid-UUID
    SQL 已披露，final clean logs 0。combined B6 live **16/19 composed**
    （6 briefcase + 8 locks + 2 changeset）；C3 剩余 changeset file/
    complete/locks-release + NV/extended-data/groups；tests **215/2133**；
    backlog 2（group + lock audit-event gap）；无 B4/B6/Gate 完成声明。
17. Phase 17 是 **changeset owner-route 与 `/file` 修复**，先修复
    changeset create/file/complete/locks-release 缺少 owner assertion 的
    security blocker（effective requester + ownership via briefcase owner；
    other-user/service-only/missing identity 403；missing briefcase 404；
    duplicate 409；second root/missing/non-head parent 422 不变）。**`/file`
    functional fix：** 不再更新 immutable filePath/fileName/fileSize/state
    （append-only 500 移除）；owner different legacy fileName 201 existing
    path；fileSize mismatch 409 `ChangesetFileSizeMismatch`；missing
    filePath 409 `ChangesetFileDescriptorMissing`；sealed 409
    `ChangesetAlreadySealed`（registry 注册，production nested error.code
    已测）。enforce **29/29**；shadow **24/24 observations**（residual
    behavior，不是 passes）；DB 15 changesets（4 fileUploaded）；audit 仅
    acquire ×1 + changeset.create（14 user_jwt + 1 user_via_service），
    **无 file/complete/locks-release audit rows**；B6 live **19/19
    composed**（6 briefcase + 8 locks + 5 changeset handlers）；C3
    NV/extended-data/groups 仍 user-only/unrun；tests **217/2174**；
    backlog 3（group + lock audit-event gap + changeset file/complete/
    locks-release audit gap）；无 B4/B6/Gate 完成声明。
18. Phase 18 是 **B4 C2 deny-side/guard-allow matrix**：isolated action+
    write canary（`AUTHZ_ACTION_METADATA=action`、`AUTHZ_WRITE_SEMANTICS=
    write`、`AUTHZ_ENFORCE=off`、attribution shadow、真实 JWT/ACL）；50 条
    固定 `@RequireAction` 路由机械提取自 PEP route-metadata test。Viewer
    JWT 403 `Forbidden`/`insufficient_permission` **50/50**；outsider JWT
    同 **50/50**；admin/owner JWT non-403 **50/50**（guard-allow only）。
    Admin status：18×422、18×404（ChangesetNotFound 6、generic 6、
    BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、
    2×201、2×200、2×400；12 admin 2xx 是 guard-allow observations，不是
    business success。分类 **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；
    100 expected action-deny log lines、0 resolver errors；invalid-UUID
    SQL/QueryFailed/22P02/append-only 0；token/secret logs 0；隔离栈清理、
    live hashes 未变。**Scope：C2 deny-side/guard-allow only**；不是完整
    C2 business allow/deny、B4 activation/completion 或 B4/B6/Gate 完成；
    C1 5-route allow 与 P15/P16/P17 owner-route allow evidence 独立；
    action+write only with `AUTHZ_ENFORCE=off`；no service-token/OBO path。
    B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；C2 deny-side
    50/50 + admin guard-allow 50/50；B6 19/19 composed 不变；backlog 3；
    Gate 不变。

### 1.3 证据等级

| 标签 | 含义 |
|---|---|
| `RT` | Hub route-metadata 门禁：精确固定 50 条 action 路由的 action、iModel 参数、双声明与 `ActionAccessGuard` |
| `B4U` | B4 第二切片运行时 guard 单测：30 条路由的 legacy/dual/action、allow/deny、缺失 iModel 参数 |
| `B4C` | B4 live 路由 canary：P1-D7 `POST /changesets`（`action`+`write` 201；legacy 403；viewer/deny/outsider 403） |
| `B6U` | B6 service 元数据/owner-route/guard 单测：22 条公开 service mutation 的路由装配、owner 身份单测，以及 service-token 负例（后者 3 suites/31 tests） |
| `B6C` | B6 live canary：P1-D7 owner-route 矩阵 + P1-D4/B2.2 真实 changeset push + P15 briefcase owner-route matrix（6/6 enforce） |
| `P5` | Phase 5 路由证明：真实 guard + Nest/supertest，service 以 mock 替代；覆盖 checkpoint 单一所有权、image/group/favorites 新路由；**不是 live canary** |
| `P6` | Phase 6 隔离真实 HTTP canary：fresh Postgres/Azurite；真实 guard/JWT/ACL/service token；覆盖 checkpoint `PUT` auth probe、image、group、favorites；**不是完整矩阵/生产 canary；无 MS/BFF/browser/release** |
| `P7` | Phase 7 G-X6 live canary：isolated fresh Postgres/Redis/Azurite/Maildev；真实 JWT/ACL；group-add 重复/复活/校验/负例 53/53；**不是完整矩阵/生产 canary；无 MS/BFF/browser/release** |
| `P8` | Phase 8 G-X7 live canary：isolated fresh Postgres/Redis/Azurite/Maildev；真实 JWT/ACL；direct-member re-add/soft-delete/alias/facade/validation/race 43/43；**不是完整矩阵/生产 canary；无 MS/BFF/browser/release** |
| `P9`（B4C1） | Phase 9 B4 C1 isolated action+write canary：fresh Postgres/Redis/Azurite/Maildev；真实 JWT/ACL/share/service token；5 条代表 action routes 上 25/25 action + 42/42 legacy+write；**4/50 full-success 2xx + 1/50 version.write auth-only = 5/50 exercised**；不是 C2/C3/C4/完整矩阵/生产 canary；无 MS/BFF/browser/release |
| `P10`（B6C4） | Phase 10 B6 C4 isolated service-token canary：fresh Postgres/Redis/Azurite/Maildev；真实 JWT/ACL/service clients；TTL=300；**36/36** service-token 负例/边界检查；`ServiceAuthGuard` Bearer+header conflict 修复为 401 `conflicting_service_credentials`；**只是 C4 负例样本，不是完整 C4/C2/C3 矩阵/生产 canary；不增加 B6 7/19** |
| `P11`（IMG/FAV） | Phase 11 image/favorites isolated live hygiene：per-image iTwin DELETE blob cleanup **23/23**；5 条 favorites write 的 `UuidParamGuard` 400 与 `addToFavorites` 23505→204 **26/26**；总计 **49/49**；**不是完整 image/favorites/C2/C3 矩阵/生产 canary；不改变 B4/B6 counts** |
| `P12`（GUARD-UUID） | Phase 12 systemic guard-side UUID validation：shared loose-UUID helper；legacy/action/signed-service guard 样本；**live 覆盖 itwin/iModel/repository 的 legacy/action/service 样本；service iTwin/repository validation 无 live data-plane route（N/A live）；briefcaseId/resourceId 500 由 Phase 13 关闭**；**不是完整 C2/C3/生产 canary；不改变 B4/B6 counts** |
| `P13`（BRIEFCASE/REPO） | Phase 13 malformed briefcase/resource/facade ID 修复：briefcase UUID-only routes、`DELETE /:briefcaseId` pool/UUID、resourceId、8 条 facade repositoryId；隔离 live **57/57**；valid/nonexistent 行为不变；**该 surface 无当前 residual 500；仅 legacy auth mode；不是完整 matrix/C2/C3/生产 canary；不改变 B4/B6 counts** |
| `P14`（IMAGE-STORAGE） | Phase 14 image storage hardening：lowercase iTwin UUID keyspace；aggregate DELETE per-row storagePath + canonical prefix sweep；trailing-slash 404；隔离 live **35/35**；mixed-case/historical mixed-case row/NULL/blank/missing/traversal/storage-failure/normal delete；**legacy auth only；backlog 1；无完整 image matrix/C2/C3/B4/B6/Gate** |
| `P15`（B6C3-BRIEFCASE） | Phase 15 B6 C3 briefcase owner-route matrix：enforce **6/6 distinct routes / 43/43 checks**；shadow **23/23** 记录 known residual behavior（body-authoritative create、acquire/release 401、PATCH/keep-alive/DELETE 无 owner check）；DB owner/actor fields；**audit 仅 create/acquire，update/release/delete 无 rows**；OBO no-body create 实际 201 owner（未满足 401 预期）；combined B6 live **9/19 composed**（6 briefcase + lock 1 + changeset 2）；C3 locks/changeset/NV 未跑；**无 B4/B6/Gate 完成声明** |
| `P16`（B6C3-LOCK） | Phase 16 B6 C3 lock owner-route matrix：先修复 `POST /locks` signed-service + other-user OBO ownership blocker；enforce **62/62 checks / 8/8 lock routes**；DB 9 rows 全 owner userId=3；shadow **24/24** observations fail closed 403（residual observations，不是 passes）；`write_audit_events` 仅 acquire ×8，**lock audit actions 缺失**；initial harness undefined lock-ID bug 已披露，final clean logs 0；combined B6 live **16/19 composed**（6 briefcase + 8 locks + 2 changeset）；C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups；**无 B4/B6/Gate 完成声明** |
| `P17`（B6C3-CHANGESET） | Phase 17 changeset owner-route 与 `/file` 修复：changeset create/file/complete/locks-release owner assertion；effective requester + briefcase-owner ownership；other-user/service-only/missing identity 403；`/file` descriptor immutable fix（fileName legacy 201 existing path；fileSize mismatch 409 `ChangesetFileSizeMismatch`；missing filePath 409 `ChangesetFileDescriptorMissing`；sealed 409 `ChangesetAlreadySealed`）；enforce **29/29**；shadow **24/24 observations**（residual behavior，不是 passes）；DB 15 changesets（4 fileUploaded）；audit 仅 acquire ×1 + changeset.create，**无 file/complete/locks-release audit rows**；B6 live **19/19 composed**（6 briefcase + 8 locks + 5 changeset handlers）；C3 NV/extended-data/groups 仍 user-only/unrun；**无 B4/B6/Gate 完成声明** |
| `P18`（B4C2） | Phase 18 B4 C2 deny-side/guard-allow：50 条固定 `@RequireAction` 路由（action+write，`AUTHZ_ENFORCE=off`，attribution shadow，真实 JWT/ACL）；viewer/outsider 403 `insufficient_permission` **50/50**；admin/owner non-403 **50/50**（18×422、18×404、8×204、2×201、2×200、2×400，guard outcomes）；分类 **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；100 expected action-deny log lines、0 resolver errors；invalid-UUID/22P02/QueryFailed/append-only 0；token/secret logs 0；**deny-side/guard-allow only；admin 2xx/400/404/422 不是 business success；full C2 business allow/deny 未跑；B4 4/50 2xx、5/50 exercised、B4U 30/50 不变；无 B4/B6/Gate 完成声明** |
| `B3` | B3.1f/g 与 storage canary 的既有结论；不是 B4/B6 激活证据 |
| `—` | 只有代码/元数据，无路由级单测或 live canary |

**不许把 `RT`/`B4U`/`P5` 写成 live canary；`P6` 只证明四族真实 HTTP 行为，
`P7` 只证明 G-X6 group-add，`P8` 只证明 G-X7 direct-member re-add/facade，
`P9` 只证明 C1 的 5 条代表 action 路由，`P10` 只证明 C4 的 service-token
负例样本，`P11` 只证明 per-image DELETE 与 5 条 favorites write，`P12`
只证明 guard-side UUID 的 legacy/action/service 样本，`P13` 只证明
briefcase/resource/facade malformed-ID 样本，`P14` 只证明 image aggregate
DELETE/keyspace 样本，`P15` 只证明 6 条 briefcase owner routes 的 enforce
矩阵与 shadow 残余样本，`P16` 只证明 8 条 lock owner routes 的 enforce
矩阵、`POST /locks` ownership fix 与 24/24 shadow residual observations，
`P17` 只证明 5 个 changeset handlers、owner assertion/`/file` fix 与
24/24 shadow observations，`P18` 只证明 50 条固定 action 路由的 deny-side
403 与 admin guard-allow non-403，不是 business allow/deny 或 B4 完成；
均不得写成完整 live 矩阵或生产 canary；不许把 B3 矩阵的 pass 当成 B4/B6
路由通过。**

### 1.4 覆盖台账（本次审计口径）

| 路由族 | 公开 mutation handler | `@RequireAction` | service-enabled | B4 live 2xx（exercised） | B6 live 路由 canary | 主要缺口 |
|---|---:|---:|---:|---:|---:|---|
| changesets + groups | 21 | 20 | 5 | 3（3） | 5 | **P17** 5 handlers enforce 29/29（create/file/complete POST/PATCH/locks-release）；owner assertion via briefcase owner；`/file` descriptor immutable fix + 409 error codes；other-user/service-only/cross 403；DB 15 changesets（4 fileUploaded）；audit file/complete/locks-release rows 缺失；extended-data/groups 仍 user-only；P12 malformed iModel 400、changesetId malformed 404 handled |
| briefcases | 6 | 6 | 6 | 1（1） | 6 | **P15** enforce 6/6 owner routes、43/43 checks；shadow 23/23 为残余行为（body-authoritative create；PATCH/keep-alive/DELETE 无 owner check）；update/release/delete 无 audit rows；P12 malformed iModel 400；P13 briefcase UUID-only malformed→400、DELETE 保留 pool/UUID 204、numeric locks 语义不动 |
| locks | 8 | 8 | 8 | 0（0） | 8 | **P16** enforce 8/8 lock owner routes、62/62 checks；`POST /locks` signed-service + other-user OBO ownership blocker 已修复（effective requester + P0-B2 owner check；other-user/missing identity 403 no row；numeric pool 201）；shadow 24/24 observations fail closed 403（不是 passes）；DB 9 rows 全 owner userId=3；lock audit actions 缺失 |
| named versions | 3 | 3 | 0 | 0（0） | 0 | create/update/delete user-only；service 401；update/delete 无 attribution |
| public checkpoint handler | 1 | 1 | 1 | 0（1） | 0 | 单一权威 GET/PUT；PUT 支持 user JWT 或签名 MS service；`P6`/`P9` live auth probe：admin 404 handler-reached、outsider 403、signed service 404（无 successful write），checkpoint-worker 401 deviation；GET 仍共享 key legacy（X-27），另走类级 JwtUserValidationGuard（user 必须存在） |
| baseline + admin | 6 | 0 | 2 | 0（0） | 0 | upload/complete 仅 service 元数据、无 live canary；failed/requeue/admin 仍 shared key |
| images/thumbnails | 7 | 0 | 0 | 0（0） | 0 | 新增官方 DELETE；无 action 分类；user-only；`P6` live：multipart upload 200、aggregate DELETE 204、typed+scalar 清零、blob 0、repeat 404；`P11` live：per-image DELETE row+blob 清理、missing blob 204、cross-iTwin 404、Azurite stop 500 row 保留/restart 204、traversal fail-closed 500 row 保留；`P14` live：lowercase keyspace、aggregate DELETE per-row storagePath + prefix、mixed-case/historical row、trailing-slash 404、NULL/blank/missing/traversal/storage-failure；image casing/trailing slash 已关闭，窄 uppercase orphan caveat；Hub typed+scalar vs 官方 singular 语义缺口；`GET/PUT` 发散 |
| favorites/recents | 14 | 0 | 0 | 0（0） | 0 | 新增官方 PUT alias；非文档写；`P6` live：editor/viewer 204、repeat 204 一条、POST alias 204、outsider 403、DB 每用户一行；`P11` live：5 条 write 的 malformed/missing UUID 400 before auth/DB、repeat/parallel add 23505→204、deprecated aliases 204、outsider 403 无行；`P12` 系统性 guard-side UUID 关闭其他 iModelParam guard-before-pipe 风险；`P13` 关闭 briefcaseId/resourceId/facade repositoryId 500；iModels 无 B3.1f 覆盖 |
| iModel lifecycle/permissions | 13 | 12 | 0 | 0（0） | 0 | 管理动作未全量 canary；无 service；`P12` malformed iModel 400、action-mode PATCH `/imodels/not-a-uuid` 400 无 resolver/observation（7/7） |
| access-control | 21 | 0 | 0 | 0（0） | 0 | 新增官方 group-member DELETE；`P6` live：DELETE 204、GET/repeat 404、cross-iTwin 404、cache evicted、直接 user-member 行仍授予默认 viewer；`P7` live G-X6 53/53：重复 add 201 无重复、soft-deleted reactivation 201（email preserved、roleIds empty、access 200、cache old manage cleared）、cross-iTwin/missing 404、outsider 403、HTTP 500 count 0、validation 400；`P8` live G-X7 43/43：active duplicate/owner 409 无 write、soft-delete uppercase email re-add 201（lowercase email、Viewer role、outbox 1、access 200/cache without old manage）、legacy alias canonicalized numeric、facade 409/201/403、V1–V8 422、parallel 201+409 one row、HTTP 500s 0；residual unattributable 23505/multiple alias restore one/historic email not backfilled/owner legacy alias missed/group-add concurrency/422 status（Phase 8 时点 backlog 5；Phase 14 当前 backlog 1（group））；iTwin 级；无 action；`P12` malformed iTwin 400、valid nonexistent iTwin 403（RBAC-before-404 decision）；仍缺 accept |
| **公开合计** | **100** | **50** | **22** | **4（5）** | **19（composed）** | |
| internal checkpoint agent | 5 | 0 | 5 | n/a | 0 | 仅单测；无 live canary |
| **总计** | **105** | **50** | **27** | **4（5）** | **19（composed）** | |

**B4 C2 deny-side/guard-allow（P18，50 条固定 `@RequireAction` 路由）**

| 检查 | 结果 |
|---|---|
| Viewer JWT | **403 Forbidden / insufficient_permission 50/50** |
| Outsider JWT | **403 Forbidden / insufficient_permission 50/50** |
| Admin/owner JWT | **non-403 50/50**（guard-allow only） |
| Admin status distribution | 18×422、18×404（ChangesetNotFound 6、generic 6、BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、2×201、2×200、2×400 |
| Classification | **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；100 expected action-deny log lines、0 resolver errors |
| Boundary | deny-side/guard-allow only；admin 2xx/400/404/422 不是 business success；full C2 business allow/deny 未跑；B4 full-success 4/50、exercised 5/50、B4U 30/50 不变 |

补充：
- **100 handler / 100 唯一公开路径。** Phase 4 快照为 98/97（重复
  checkpoint handler 1 条）；Phase 5 收敛后已消除重复。
- **50 个公开 handler 无 `@RequireAction`**：changesets download/batch 1、
  baseline/admin 6、images 7、favorites 14、iModel create 1、access-control
  21。
- 37 条 action 路由对 `write` 敏感；13 条 `doc.manage` 不因 `write` 放宽。
- `B4U` 覆盖 30/50：覆盖全部 13 条 `doc.manage`、15/23 条 `doc.write`、
  2/6 条 `briefcase.write`、0/4 条 `changeset.push`、0/4 条 `version.write`。
- `B6U` 覆盖全部 22 条公开 service mutation 的元数据装配 + 5 条内部 agent
  guard；Phase 5 后公开 service mutation **22/22 注册可达**（Phase 4 为
  21/22）；`B6C` 覆盖 **19 条公开 service 写路由（composed：6 briefcase
  + 8 locks + 5 changeset handlers）**；Phase 15 新增 6 条 briefcase，
  Phase 16 新增 8 条 locks，Phase 17 新增 5 个 changeset handlers；C3
  NV/extended-data/groups 仍 user-only/unrun。
- Phase 5 的 checkpoint/image/group/favorites 路由证据为 `P5`（真实 guard +
  Nest/supertest、service mock）；Phase 6 在同一四族增加 `P6` 隔离真实 HTTP
  canary。P6/P7/P8 **不改变当时**的 B4 live 计数（Phase 9 前为 1/50
  full-success；checkpoint 仅 authorization probe）；Phase 9 C1 将其更新为
  **4/50 full-success + 1/50 auth-only = 5/50 exercised**；B6 live
  service+OBO 当前 **19/19 composed**（6 briefcase + 8 locks + 5
  changeset handlers；checkpoint service 为非 OBO 路径，404 不计入；
  Phase 16 前为 16/19，Phase 15 前为 9/19）。
- Phase 6 覆盖边界：checkpoint `PUT` auth probe + image/group/favorites；
  **无 MS/BFF/browser/release、无完整 C1/C2/C3/C4 矩阵**。image 只 live 了
  iTwin image upload/delete；树内 4 个 `@UploadedFile` 路由的其余 3 个未
  live。Phase 6 历史单测 **200 suites / 1914 tests**；Phase 5 历史 1908。
- Phase 7 覆盖边界：只测 G-X6 group-add（53/53），**无 MS/BFF/browser/
  release、无完整矩阵**；G-X6 closed，sibling direct-member re-add 与
  concurrent first add 当时仍开放（G-X7；Phase 8 closed）。Phase 7 历史单测
  **203 suites / 1944 tests**。
- Phase 8 覆盖边界：只测 G-X7 direct-member re-add/facade（43/43），
  **无 MS/BFF/browser/release、无完整矩阵**；G-X7 closed，residual
  unattributable 23505、multiple historical alias rows 只恢复 one、historic
  emails 未 backfill、owner legacy alias keys 可能 missed、group-add
  concurrent first-add race、validation 422 不是 400（私有 backlog 5）。
  Phase 8 时点 Hub 全量单测 **206 suites / 1980 tests**。
- Phase 9 B4 C1 覆盖边界：5 条代表 action 路由（changeset.push、
  briefcase.write、doc.write、version.write、doc.manage）上 **25/25**
  action + **42/42** legacy+write baseline；**4/50 full-success 2xx +
  1/50 version.write auth-only 404 = 5/50 exercised**；Phase 9 时
  C2/C3/C4 未跑；route catalog 50（4 changeset.push / 6 briefcase.write /
  23 doc.write / 4 version.write / 13 doc.manage）；无 HTTP 500；无 MS/
  BFF/browser/release。`PATCH /imodels/{id}` 是 **doc.write**（不是
  doc.manage）；doc.manage 在 `PATCH /imodels/{id}/changesets/{changesetId}`
  实测。Phase 9 时点 tests **206 suites / 1980 tests**（no code changes）。
- Phase 10 B6 C4 覆盖边界：只采样 service-token 负例/边界（**36/36**），
  包括 wrong service/scope、shared-key fallback、user-only route、disable/
  re-enable、rotate、单 header/Bearer、双凭证 conflict、malformed/empty
  Bearer、query sentinel、expiry；不覆盖 C2/C3 全矩阵，也不是完整 C4；
  **无 MS/BFF/browser/release**。`ServiceAuthGuard` 的 Bearer+header 歧义
  已修复并记录为 closed product gap（见 §4 G-C7/§6 C4）；C4 负例不改变
  B4 4/50、5/50、B4U 30/50、B6 7/19。Phase 10 时点 tests **206 suites /
  1990 tests**（build/lint clean）。
- Phase 11 覆盖边界：per-image iTwin DELETE blob cleanup **23/23**；5 条
  favorites write 的 UUID guard 与 concurrent 23505 **26/26**；总计
  **49/49**（Task A 23 + Task B 26）；fresh isolated stack、migrations
  59/59；targeted 9 suites/165；Phase 11 时点 tests **207/2016**。只覆盖
  该 image delete 与 5 条 favorites write，不覆盖完整 image/favorites
  matrix、C2/C3、MS/BFF/browser/release；B4/B6 live 计数不变。
- Phase 12 覆盖边界：shared loose-UUID helper；ResourceAccessGuard
  itwin/iModel/repository path param、SystemAgentOrResourceGuard branch 3、
  ActionAccessGuard action+dual action mode、signed service branch 1 的
  malformed 400；legacy/action/service 样本 live；**service iTwin/
  repository 校验无 live data-plane route 声明，仅 unit/synthetic（N/A
  live）**；Phase 12 时点 tests **209/2064**；briefcaseId/resourceId/
  facade repositoryId 500 由 Phase 13 关闭；不覆盖完整 C2/C3、B4/B6
  completion 或生产 canary。
- Phase 13 覆盖边界：briefcase UUID-only GET/PATCH/keep-alive/release/sync
  malformed→400；DELETE 保留 all-digit pool-number 与 UUID；numeric locks
  briefcaseId 语义不动；resourceId 与 8 条 facade repositoryId routes
  400；隔离 live **57/57**；valid/nonexistent 行为不变；**该 surface 无
  当前 residual 500**；only legacy auth mode；Phase 13 时点 tests
  **214/2111**；不覆盖完整 briefcase/resource/facade matrix、C2/C3、
  B4/B6 completion 或生产 canary。
- Phase 14 覆盖边界：lowercase iTwin UUID keyspace；aggregate DELETE
  per-row storagePath + canonical prefix sweep（before DB txn；null/blank
  skip、missing blob absent、unsafe/foreign fail-closed、non-404 storage
  failure DB intact、storagePath 不暴露 DTO）；trailing-slash 404 before
  state/storage/DB；隔离 live **35/35**；mixed-case upload、historical
  mixed-case row、NULL/blank/missing/traversal/storage-failure、normal
  delete；legacy auth only；tests **214/2123**；backlog 1；不覆盖完整
  image matrix、C2/C3、B4/B6 completion 或生产 canary。
- B4 D7 的 `POST /internal/v1/authz/decisions` 真值表覆盖四个 P0 action
  （`doc.read/doc.write/briefcase.write/changeset.push`）与两类主体；它是
  **decision 证据，不是公开路由 canary**，不能替代 §3 的路由级覆盖。

---

## 2. 开关矩阵与真实语义

### 2.1 开关

| 开关 | 默认 | 实际影响面 | 与 B4/B6 的关系 |
|---|---|---|---|
| `AUTHZ_WRITE_SEMANTICS` | `manage_compat` | action resolver、OBO exchange、decision、permissions projection | `write` 才把 `doc.write`/`briefcase.write`/`changeset.push`/`version.write` 从 Manage 降为 Write；不改变路由元数据 |
| `AUTHZ_ACTION_METADATA` | `legacy` | 50 条已标注路由的 `ActionAccessGuard` | `action` 使 action resolver 成为这些路由的权威；`dual` 只观察；`legacy` 忽略 action 元数据 |
| `AUTHZ_ENFORCE` | `off` | 旧 `@RequirePermission` 内容路由的 B3 PEP | 与 action 元数据独立；不会让未标注路由获得 action，也不会替代 `action` |
| `AUTH_WRITE_ATTRIBUTION_MODE` | `off` | 本次范围内 20 条 `@RequireWriteAttribution` 路由（19 条可 service 到达） | `enforce` 才要求 service-mediated 用户写带有效 OBO，并拒绝 service-only；非默认 |
| `AUTH_SERVICE_CLIENTS_ENABLED` | `off` | service token 校验总开关 | 只有 `shadow` 会验证签名 service token；`off` 下 service 路由拒绝 service 请求 |
| `AUTH_SERVICE_LEGACY_API_KEY` | 未设置 | 共享 key 兼容通道 | 显式 `deny` 才拒绝共享 key；`deny` + service clients `off` 需迁移确认，否则启动失败 |
| `AUTH_SERVICE_TOKEN_ALG` | `HS256` | service token 签名/验证 | 无 KMS/RS256/JWKS/撤销；见 §4(d) |
| MS `AUTH_B3_READ_MODE` / `AUTH_B3_WRITE_MODE` | `off` | MS 本地读/写门禁 | 未与本审计 canary 对齐；`enforce` 依赖 Hub decision 与 OBO |
| BFF `/api` | 透传 | JWT 终止后转发 MS | BFF 不是 Hub PEP；X-27 registered exception |

### 2.2 组合行为（关键）

| 组合 | 50 条已标注路由 | 50 条未标注路由 | projection/decision |
|---|---|---|---|
| 默认（legacy + manage_compat） | 旧 `IMODELS_MANAGE` 等仍权威；显式 Write/Edit 被拒绝 | 旧 guard/shared key 不变 | `imodels_write` 不返回（除非 Manage） |
| 只开 `write` | **仍按 Manage 拒绝**显式 Write/Edit；action 元数据不生效 | 不变 | decision/OBO 已按 Write 允许；projection 返回 `imodels_write` → 与路由不一致 |
| 只开 `action`（manage_compat） | action resolver 生效，但写动作仍要求 Manage；显式 Write 仍拒绝 | 不变 | decision 仍 Manage |
| `action` + `write` | 已标注写路由接受显式 Write/Edit；`doc.manage` 仍要求 Manage | 不变（仍是旧 guard/shared key） | decision/projection/route 一致（仅这 50 条） |
| action/dual/legacy 任一 + `AUTHZ_ENFORCE=off` | action 模式仍可拒绝已标注路由；未标注路由无 PEP 扩展 | 未标注路由仍可走 shared key | 不能宣称 Hub 全量 PEP |
| P18 C2 deny-side/guard-allow（action+write，`AUTHZ_ENFORCE=off`，attribution shadow） | viewer/outsider 403 `insufficient_permission` 50/50；admin/owner non-403 50/50（18×422、18×404、8×204、2×201、2×200、2×400） | 未标注路由不变 | guard outcomes，不是 business allow/deny；full C2 未跑；B4 4/50 2xx、5/50 exercised、B4U 30/50 不变 |

**结论：** 灰度必须同时评审 `action`、`write`、MS B3.1d 与 UI Write 档；
单独打开 `write` 会造成“UI 显示可编辑、公开路由 403”的假能力。
`action` 也不是 Hub 全量 PEP：50 条公开 mutation 与 X-27 例外仍走旧路径。

### 2.3 action 语义

| Action | write 模式要求 | 说明 |
|---|---|---|
| `doc.read` | 任一维度 Read / iTwin webview / share View | 读 |
| `doc.write` | briefcases **AND** changesets **AND** locks 均 Write | 编辑文档、锁写、extended data/groups |
| `briefcase.write` | briefcases Write | briefcase 生命周期 |
| `changeset.push` | changesets **AND** briefcases Write | changeset create/file/complete |
| `version.write` | versions Write | Named Version 创建/修改/删除/checkpoint；**不在 OBO closed scope** |
| `doc.manage` | Manage（任一维度或 iTwin manage）；**不因 Write 放宽** | 删除、secured、授权/角色模板、clone/fork；**不在 OBO closed scope** |

OBO/decision closed scope 仍只有 `doc.read/doc.write/briefcase.write/changeset.push`。
`version.write`/`doc.manage` 只存在于路由元数据层；不能通过 OBO 换发。

---

## 3. 路由级矩阵

**图例：**
- `A=action`：`@RequireAction`；仅 `AUTHZ_ACTION_METADATA=action` 时生效。
- `W=Y/N`：是否受 `AUTHZ_WRITE_SEMANTICS=write` 影响。
- `Perm`：当前默认权威的旧权限/guard。
- `Svc`：B6 签名 service token scope + pin；`OBO` 表示 `@RequireWriteAttribution`
  userFacing（enforce 下要求有效 OBO）。
- 证据标签见 §1.3。

### 3.1 Changesets 与 changeset groups（21 handler）

| 路由 | Action / Perm | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| `POST /imodels/{iModelId}/changesets` | A=`changeset.push` / `IMODELS_MANAGE` | action 才生效；W=Y | `data.changesets.write`@modeling-server；OBO（doc.write+changeset.push） | `RT` `B4C` `B6C` `P9` `P17` | Phase 9 C1（action+write）：admin/editor/share-Edit writer 201，viewer/outsider 403；legacy+write 时 share-Edit writer 403。201 只是 create（`waitingForFile`），不是 native push/上传/complete；B2.2 的 push 是 shadow 归因证据。**P17：** ownership assertion 在 transaction/chain/audit 前执行（effective requester；ownership 经 briefcase owner）；owner 201，other-service-only 403 no rows/audit；duplicate 409、second root/missing/non-head parent 422 不变 |
| `POST /imodels/{iModelId}/changesets/{changesetId}/file` | A=`changeset.push` / `IMODELS_MANAGE` | action；W=Y | `data.changesets.write`；OBO | `RT` `B6U` `P17` | **P17 owner fix：** effective requester + changeset ownership via briefcase owner；owner 201，other/service-only/cross 403 no URL/DB；missing briefcase 404；duplicate 409；second root/missing/non-head parent 422 不变。**Functional fix：** 不再更新 immutable `filePath`/`fileName`/`fileSize`/`state`（append-only 500 已移除）；owner different legacy fileName → 201 existing path；fileSize mismatch → 409 `ChangesetFileSizeMismatch`；missing filePath → 409 `ChangesetFileDescriptorMissing`；sealed → 409 `ChangesetAlreadySealed`（error-code registry 注册，production nested `error.code` 已测） |
| `POST /imodels/{iModelId}/changesets/{changesetId}/complete` | A=`changeset.push` / `IMODELS_MANAGE` | action；W=Y | `data.changesets.write`；OBO | `RT` `B6U` `P17` | **P17：** owner 201；other/service-only/cross 403；ownership 经 briefcase owner；POST/PATCH alias 同一 enforcement；B2.2 实际走 PATCH 别名 |
| `PATCH /imodels/{iModelId}/changesets/{changesetId}/complete` | A=`changeset.push` / `IMODELS_MANAGE` | action；W=Y | `data.changesets.write`；OBO | `RT` `B6U` `B6C` `P17` | **P17：** owner 200；other/service-only/cross 403；ownership 经 briefcase owner；B2.2 shadow push 走过该别名 |
| `PATCH /imodels/{iModelId}/changesets/{changesetId}` | A=`doc.manage` / `IMODELS_MANAGE` | action；W=N | 无 service（user JWT） | `RT` `B4U` `P9` `P17` | Phase 9 C1 doc.manage：admin/editor 200，writer/viewer/outsider 403；无 service/OBO；账本管理动作；P17 对 `state=fileUploaded` 的 generic PATCH 同样执行 owner assertion（other-user/service-only/missing identity 403） |
| `DELETE /imodels/{iModelId}/changesets/{changesetId}` | A=`doc.manage` / `IMODELS_MANAGE` | action；W=N | 无 service | `RT` `B4U` | 同上 |
| `POST /imodels/{iModelId}/changesets/{changesetId}/groups`；`DELETE .../groups/{groupId}` | A=`doc.write` / `IMODELS_MANAGE` | action；W=Y | 无 service（user JWT） | `RT` `B4U` `P9` | Phase 9 C1 doc.write：POST group admin/editor/writer 201，viewer/outsider 403；DELETE 未 live；无 service/OBO/attribution |
| `POST .../{changesetId}/extendeddata`、`POST .../extended-data`、`PATCH .../extendeddata`、`PATCH .../extended-data`、`DELETE .../extendeddata`、`DELETE .../extended-data`（6 条） | A=`doc.write` / `IMODELS_MANAGE` | action；W=Y | 无 service（user JWT） | `RT` `B4U` | 6 条均无 service/OBO；B6 明确列为 legacy-user-write；无 live canary |
| `POST /imodels/{iModelId}/changesets/{changesetId}/locks/release` | A=`doc.write` / `IMODELS_MANAGE` | action；W=Y | `data.locks.write`@modeling-server；OBO（doc.write） | `RT` `B4U` `B6U` `P17` | **P17：** owner 200 `releasedCount=1`；other/service-only/cross 403 且 locks 仍 active；ownership 经 briefcase owner；与锁写 owner 语义同批验证 |
| `POST /imodels/{iModelId}/changesets/download/batch` | 无 action / `IMODELS_MANAGE` + SystemAgentOrResourceGuard | 两开关均不影响 | 无 service | `RT`（PEP 门禁） | B4 D-3 决策点：保持 Manage（建议）还是降 Read；当前无 action；无 OBO |
| `POST /imodels/{iModelId}/changesetgroups`、`PATCH .../{id}`、`DELETE .../{id}`、`POST .../{id}/changesets/{changesetId}`、`DELETE .../{id}/changesets/{changesetId}`（5 条） | A=`doc.write` / `IMODELS_MANAGE` | action；W=Y | 无 service | `RT` `B4U` | 全部无 service/OBO；无 live canary |

**Phase 17 changeset owner-route 与 `/file` 修复（P17）：** 先修复真实
security blocker：changeset create/file/complete/locks-release 缺少 owner
assertion，service+OBO other user 可操作另一用户 changeset（`POST /file`
201 on editor1's changeset）。修复：effective requester（OBO else JWT；
service alone 永不是 user）传入 service；changeset ownership 经 briefcase
owner 解析；create 在 transaction/chain/audit 前检查 briefcase ownership；
file/complete（POST/PATCH）/locks-release/generic PATCH `state=fileUploaded`
执行同一 assert；other-user/service-only/missing identity → 403；missing
briefcase 404；duplicate 409；second root/missing/non-head parent 422 不变。
**Functional `/file` fix：** 不再写 immutable `filePath`/`fileName`/
`fileSize`/`state`（append-only 500 已移除）。Owner different legacy
fileName → 201 existing path；fileSize mismatch → 409
`ChangesetFileSizeMismatch`；missing filePath → 409
`ChangesetFileDescriptorMissing`；sealed → 409 `ChangesetAlreadySealed`
（error-code registry 注册，production nested `error.code` 已测）。
**Enforce 29/29：** create owner 201 / other-service-only 403 no rows/audit；
file owner 201 / other/service-only/cross 403 no URL/DB；complete POST owner
201、PATCH alias 200、other/service-only/cross 403；locks-release owner 200
`releasedCount=1`、other/service-only/cross 403 且 locks 仍 active。
**Shadow 24/24 observations：** service-only changeset create/file/complete/
locks-release 403；owner OBO file/complete/create/release 在 shadow 403；
owner JWT succeeds；仅记录 residual behavior，不是 passes。DB 15
changesets（4 `fileUploaded`），locks released by editor1；`write_audit_events`
只有 `briefcase.acquire` ×1 + `changeset.create`（14 user_jwt + 1
user_via_service）；**无 file/complete/locks-release audit rows；lock audit
gap 仍在**。invalid-UUID SQL/22P02/QueryFailed/append-only 0；token/secret
logs 0；隔离栈清理、live hashes 未变。B6 live service+OBO **19/19
composed**（6 briefcase + 8 locks + 5 changeset handlers），composed/
derived、非单次 run、非 B6 完成；C3 changeset 子集完成，NV/extended-data/
groups 仍 user-only/unrun；tests **217/2174**；B4 counts/Gate 不变；
backlog 3（group + lock audit-event gap + changeset file/complete/
locks-release audit gap）。

**Phase 12 guard scope（P12）：** iModel path param malformed→400；
`changesetId` malformed 仍为 404 handled（不在 P12 的 itwin/iModel/
repository guard scope，handler/service-validated）。

### 3.2 Briefcases（6 handler）

| 路由 | Action / Perm | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| `POST /imodels/{iModelId}/briefcases` | A=`briefcase.write` / `IMODELS_MANAGE` | action；W=Y | `data.briefcases.write`@modeling-server；OBO | `RT` `B6U` `B6C` `P15` | **P15 enforce 43/43：** OBO + body userId=editor → 201 owner=editor1；body other → 403；service-only → 403 `attribution_required`；cross-OBO → 403 `imodel_mismatch`；viewer → 403 `insufficient_scope`；OBO without service token → 401。**Deviation：** OBO create 无 body userId 预期 401、实际 201 owner=editor1（未满足预期，不计 401 pass；positive 由 explicit-body 证明）。shadow：service-only + body userId=201、body 权威；OBO + 不同 body 也记录 body；无 B4 action-mode canary |
| `POST /imodels/{iModelId}/briefcases/acquire` | A=`briefcase.write` / `IMODELS_MANAGE` | action；W=Y | `data.briefcases.write`；OBO | `RT` `B6U` `B6C` `P15` | **P15 enforce：** OBO → 201 owner；other/cross/service-only → 403/401。shadow 401（无有效用户）；无 B4 action-mode canary |
| `POST /imodels/{iModelId}/briefcases/{briefcaseId}/release` | A=`briefcase.write` / `IMODELS_MANAGE` | action；W=Y | `data.briefcases.write`；OBO | `RT` `B6U` `B6C` `P13` `P15` | **P15 enforce：** OBO owner 200 inactive；second release 409；other/cross/service-only 403/401；DB releases inactive。shadow 401；P13 UUID-only malformed `briefcaseId`→400 before service/DB；valid release state mutation；**update/release/delete 无 audit rows** |
| `DELETE /imodels/{iModelId}/briefcases/{briefcaseId}` | A=`briefcase.write` / `IMODELS_MANAGE` | action；W=Y | `data.briefcases.write`；OBO | `RT` `B6U` `B6C` `P13` `P15` | **P15 enforce：** UUID 204、numeric pool 204；other/service-only 403；soft-delete 带 actor fields。P13 保留 all-digit pool-number resolution 和 UUID 支持，malformed→400；shadow DELETE 无 owner check（other OBO/service-only 204）；**delete 无 audit rows** |
| `PATCH /imodels/{iModelId}/briefcases/{briefcaseId}` | A=`briefcase.write` / `IMODELS_MANAGE` | action；W=Y | `data.briefcases.write`；OBO | `RT` `B4U` `B6U` `P9` `P13` `P15` | Phase 9 C1 briefcase.write：admin/editor 200，viewer/outsider 403；P13 malformed `briefcaseId`→400 before service/DB；**P15 enforce：** OBO owner 200；other OBO 403 `Not your briefcase`；service-only 403；malformed 400；missing 404；shadow 无 owner check（other OBO/service-only 200）；**update 无 audit rows** |
| `POST /imodels/{iModelId}/briefcases/{briefcaseId}/keep-alive` | A=`briefcase.write` / `IMODELS_MANAGE` | action；W=Y | `data.briefcases.write`；OBO | `RT` `B4U` `B6U` `P13` `P15` | **P15 enforce：** OBO owner 204 + `lastUsedAt` advanced；other/service-only 403；shadow 无 owner check（other OBO/service-only 204）；P13 malformed `briefcaseId`→400 before service/DB |

**Phase 12/13 guard scope（P12/P13）：** iModel path param malformed→400；
Phase 13 为 briefcase UUID-only GET/PATCH/keep-alive/release/sync 加
malformed `briefcaseId`→400 before service/DB；`DELETE /:briefcaseId`
保留 all-digit pool-number 与 UUID，malformed→400；numeric locks
`briefcaseId` 语义不动；checkpoint 已用 ParseUUIDPipe。**该 surface 无
当前 residual 500。**

**Phase 13 live（P13）：** 57/57 probes/checks；fixed-route malformed 400；
valid/nonexistent 200/404/204；numeric pool DELETE 204；release state
mutation；briefcase/resource regression smoke；fixed-route UUID SQL/
invalid-UUID/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live
hashes 未变；仅 legacy auth mode，不对这些路由宣称 action-mode。

**Phase 15 B6 C3 briefcase owner-route enforce/shadow（P15）：** isolated
fresh stack、migrations 59/59、`E2E_AUTO_INIT` test initializer、真实
service token + OBO；同一 DB 先 enforce 后 shadow 重启。enforce **43/43**
executed checks 覆盖 6/6 distinct briefcase owner routes（create/acquire/
PATCH/keep-alive/release/DELETE）；owner=editor1、cross-OBO/body-other/
service-only/viewer/malformed/missing 行为见 §3.2。DB rows owner=editor1、
actorType=`user_via_service`、actorUserId=3、actorServiceName=
`service:modeling-server`；releases inactive；deletes soft-deleted 且带
actor fields。**Prompt deviation：** OBO create 无 body `userId` 预期 401，
实际 201 owner=editor1（current controller/prior D7 enforce behavior）；
记录为未满足预期，不计 401 pass；create positive 由 explicit-body 证明。
**Audit gap：** `write_audit_events` 只有 `briefcase.create`（4）与
acquire（4），**无 update/release/delete audit rows**。shadow **23/23**
记录 known residual：service-only create + body other → 201 body-
authoritative；service-only no body/OBO no body/cross → 401；acquire/
release service-only/OBO/cross → 401；PATCH/keep-alive/DELETE 无 owner
check（other OBO/service-only 200/204/204）；**shadow 未修复**。Phase 15
时点 combined B6 live service+OBO **9/19 composed**（6 briefcase + lock 1
+ changeset 2）；C3 locks/changeset/NV 未跑；invalid-UUID SQL/QueryFailed/
22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；B4/B6/Gate
不变。Phase 17 后 current B6 19/19 composed，见 §3.1/§3.3。

### 3.3 Locks（8 handler）

所有 8 条：`A=doc.write`、`W=Y`、`Svc=data.locks.write@modeling-server`、`OBO`
（requiredScopes `doc.write`）、`IMODELS_MANAGE`。

| 路由 | 证据 | 精确缺口 |
|---|---|---|
| `PATCH /imodels/{iModelId}/locks` | `RT` `B4U` `B6U` `B6C` `P16` | **P16 enforce 62/62：** 200；other-user/service-only/cross/viewer negatives 403/401；无 B4 action-mode canary |
| `POST /imodels/{iModelId}/locks` | `RT` `B4U` `B6U` `P16` | **Security fix：** 曾接受 signed service token + another user's OBO 并在他人 briefcase 创建 lock（201）；现 controller 传 effective requester（OBO/JWT），service 经 existing P0-B2 owner check 强制 ownership。enforce：owner 201、other OBO 403 no row、service-only 403、cross-OBO 403、viewer 403、missing service 401、missing briefcase 404、numeric pool 201。shadow delta：service-only/other-user create 现 fail closed 403（此前 201） |
| `POST /imodels/{iModelId}/locks/release-chunk` | `RT` `B4U` `B6U` `P16` | **P16 enforce：** 200；other-user/service-only/cross/viewer/no-service negatives 403/401 |
| `POST /imodels/{iModelId}/locks/batch` | `RT` `B4U` `B6U` `P16` | **P16 enforce：** 201；other-user/service-only/cross/viewer/no-service negatives 403/401 |
| `PATCH /imodels/{iModelId}/locks/{lockId}` | `RT` `B4U` `B6U` `P16` | **P16 enforce：** 200；other-user/service-only/cross/viewer/no-service negatives 403/401 |
| `POST /imodels/{iModelId}/locks/{lockId}/release` | `RT` `B4U` `B6U` `P16` | **P16 enforce：** 201；other-user/service-only/cross/viewer/no-service negatives 403/401 |
| `POST /imodels/{iModelId}/locks/briefcase/{briefcaseId}/release-all` | `RT` `B4U` `B6U` `P16` | **P16 enforce：** 204；other-user/service-only/cross/viewer/no-service negatives 403/401 |
| `DELETE /imodels/{iModelId}/locks/{lockId}` | `RT` `B4U` `B6U` `P16` | **P16 enforce：** 204；other-user/service-only/cross/viewer/no-service negatives 403/401 |

**Phase 16 B6 C3 lock owner-route enforce/shadow（P16）：** 先修复真实
security blocker：`POST /imodels/:iModelId/locks` 曾接受 valid signed
service token + another user's OBO 并在他人 briefcase 创建 lock（201）；
controller 现传 effective requester（OBO/JWT），service 经 existing P0-B2
owner check 强制 briefcase ownership；other-user OBO/JWT/missing identity →
403、no row；numeric pool IDs 保留。shadow delta：service-only/other-user
lock create 现 fail closed 403（此前 201）。enforce rerun **62/62** checks
覆盖全部 8 lock routes（PATCH /locks 200、POST /locks 201 owner、batch
201、release-chunk 200、PATCH /locks/:lockId 200、release 201、release-all
204、DELETE 204；other-user/service-only/cross/viewer/no-service negatives
403/401）；DB **9 lock rows** 全部 owner userId=3（editor1），无 other-user
row。**Audit gap：** `write_audit_events` 只有 `briefcase.acquire` ×8，
**无 lock audit actions**。shadow **24/24 observations** 全部 service-only/
other-user/cross fail closed 403，仅记录 residual observations，不是
owner-route passes；**不宣称 shadow 已修复**。Initial harness bug 使用
undefined lock IDs 曾产生 500/invalid-UUID SQL，已在归档披露；final clean
logs invalid-UUID/QueryFailed/22P02 0、token/secret logs 0；隔离栈清理、
live hashes 未变。enforce distinct lock owner routes **8/8**；combined B6
live service+OBO **16/19 composed**（6 briefcase + 8 locks + 2 changeset）；
C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups；
tests **215/2133**；B4/B6 counts/Gate 不变；backlog 2（group + lock audit-
event gap）。

### 3.4 Named versions 与 checkpoint（4 路径 / 4 handler）

| 路由 | Action / Perm | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| `POST /imodels/{iModelId}/namedversions` | A=`version.write` / `IMODELS_MANAGE` | action；W=Y（versions 维度） | 无 service（user JWT）；OBO 元数据存在但无 service 通道 | `RT` `B6U` `B6C`（service 401 负例） | service token 实测 401；无 OBO user 路径；`version.write` 不在 OBO closed scope |
| `PATCH /imodels/{iModelId}/namedversions/{versionId}` | A=`version.write` / `IMODELS_MANAGE` | action；W=Y | 无 service；**无 attribution** | `RT` `B6U` | 无 live canary；若未来 service 化必须补 attribution，否则只能 user-only |
| `DELETE /imodels/{iModelId}/namedversions/{versionId}` | A=`version.write` / `IMODELS_MANAGE` | action；W=Y | 无 service；**无 attribution** | `RT` `B6U` | 同上；该 DELETE 是 Hub 本地扩展，不在官方 spec |
| `PUT /imodels/{iModelId}/namedversions/{namedVersionId}/checkpoint` | A=`version.write` / `IMODELS_MANAGE`（user JWT）；`data.checkpoints.write`@modeling-server（service） | action；W=Y | user JWT 或签名 MS service；service principal 必须显式 `route-scope-authorized` opt-in，默认拒绝；无 OBO | `RT` `B6U` `P5` `P6` `P9` | 单一权威 handler（CheckpointsController）；Phase 6 live auth probe：admin 404 `NamedVersionNotFound` handler-reached、outsider 403、signed MS service 404（随机 NV UUID；无 successful write）；Phase 9 C1 version.write：admin/editor/writer 404 auth-reached，viewer/outsider 403，signed MS 404；**auth-only，不是成功 checkpoint write**；PUT `allowLegacyApiKey:false` live（outsider+valid X-API-Key 403 not 404，日志 `legacy_api_key_denied_by_route`）；checkpoint-worker 401 fail-closed deviation（route pin/scope 顺序）；PUT 无 OBO；GET 仍保留既有共享 key legacy 行为（X-27），另走类级 `JwtUserValidationGuard`（user JWT 必须映射现有 user 行；收紧非扩权） |

**Phase 5 checkpoint 收敛（G-X1 关闭）：**

- `NamedVersionsController` 上重复的公共 `GET/PUT .../checkpoint` handler 已删除；
  `CheckpointsController` 现在是唯一的 GET/PUT 权威 handler。
- `PUT` 接受 user JWT（`IMODELS_MANAGE`；`AUTHZ_ACTION_METADATA=action` 时
  走 `version.write`）和签名 modeling-server service
  （`data.checkpoints.write`）。service 分支通过显式、default-deny 的
  `servicePrincipal: 'route-scope-authorized'` opt-in 授权；未声明的 service
  principal 默认拒绝。
- `PUT` 单独设置 `allowLegacyApiKey: false`：user JWT + 有效共享
  `X-API-Key` 不能再绕过写 RBAC。`allowLegacyApiKey` 现在由
  `SystemAgentOrResourceGuard` 与 `ServiceAuthGuard` 共同遵守；其他路由未
  设置该开关。
- `GET` 的既有共享 key legacy 行为未改（X-27）；但 GET 现在由
  CheckpointsController 的类级 `JwtUserValidationGuard` 覆盖：user JWT 必须
  仍映射到现有 user 行。这是收紧，不是授权扩大。
- 行为差异：畸形 checkpoint UUID 现在返回 400；named-version `PUT` 不再校验
  它本来就忽略的 request body。
- 证据：Phase 5 为真实 guard + Nest/supertest，service 以 mock 替代，**当时
  无 live HTTP canary**；Phase 6 增加隔离真实 HTTP canary（P6），但 checkpoint
  仅做 authorization/handler-reached probe，**没有 successful write**。

**Phase 6 checkpoint live probe（P6）：** 同一 DB，canary 阶段 1
`legacy/manage_compat/shadow`、阶段 2 `action/write/shadow`；使用随机
namedVersion UUID，使 handler 可达但 NV 不存在。

| 主体/输入 | 阶段 1 | 阶段 2 | 解释 |
|---|---|---|---|
| admin `PUT` | 404 `NamedVersionNotFound` | 404 `NamedVersionNotFound` | authorization allowed；handler reached（NV 不存在） |
| outsider | 403 | 403 | deny |
| outsider + 有效共享 `X-API-Key` | 403（非 404） | 403（非 404） | 日志 `legacy_api_key_denied_by_route`；live 证明 `PUT allowLegacyApiKey:false` |
| 签名 modeling-server token | 404 | 404 | 阶段 2 无 `identity_required`；`route-scope-authorized` opt-in works |
| checkpoint-worker token | 401 | 401 | route pin `dataPlaneServices=['modeling-server']`；`DataPlaneAuthGuard` 在 scope 前以 `service_not_allowed` 拒绝；**fail-closed deviation，已记录** |
| anonymous | 401 | 401 | 未认证 |
| malformed UUID | 400 | 400 | 输入校验 |
| service without GET read scope（GET） | 403 | 403 | GET scope 拒绝 |

**边界：** 未写入 checkpoint/NV/job 行；checkpoint 无成功写、无 OBO；该
service 路径不计入 B6 live service+OBO 19/19（composed）；B4 full-success
在 Phase 6 时点为 1/50（Phase 9 后为 4/50 2xx、5/50 exercised，见
§1.4/§8.3）。
P6 不覆盖 named-version create/update/delete 或 checkpoint service 成功写。

**MS 对齐缺口：** MS `pepCoverage` 仍把 named-version/checkpoint 归类为
`doc.manage` 且 `p0-not-covered`；Hub 的 named-version handler 使用
`version.write`，checkpoint handler 在 action 模式下也使用 `version.write`，
两边 action 名称仍不一致；MS 未启用该路径，checkpoint service 分支也无 OBO。

### 3.5 Baseline 与 admin（6 handler）

| 路由 | Perm / Auth | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| `POST /imodels/{id}/baselinefile/upload` | `IMODELS_MANAGE` | 无 action；两开关不影响 | `data.baseline.write`@webhook-agent；无 OBO | `B6U` `B3` | 无 live service-token canary；本地扩展；WA baseline 既有 canary 是 legacy admin 数据面，不证明 service 通道 |
| `POST /imodels/{id}/baselinefile` | `IMODELS_MANAGE` | 无 action | `data.baseline.write`@webhook-agent；无 OBO | `B6U` `B3` | 官方 complete 路由；同上 |
| `POST /imodels/{id}/baselinefile/failed` | `AgentApiKeyGuard`（共享 key） | 无 action | 无 service；X-27 例外 | `B3`（X-27）；`B6C` 仅共享 key deny 的 admin GET 探针（非本路由） | 仍 shared key；`AUTH_SERVICE_LEGACY_API_KEY=deny` 下 401；未迁移；无 live 路由 canary |
| `POST /imodels/{id}/baselinefile/requeue` | `AgentApiKeyGuard`（共享 key） | 无 action | 无 service；X-27 例外 | `B3`（X-27） | 同上；B6 建议 service-token+requestedBy 或 retire |
| `POST /imodels/admin/repair-baselines` | `ApiKeyGuard`（共享 key） | 无 action | 无 service；X-27 例外 | `B6C`（仅 deny 的 GET `/imodels/admin/uninitialized` 401） | 管理面仍 shared key；repair POST 未 canary；未退役 |
| `POST /imodels/admin/repair/{id}` | `ApiKeyGuard`（共享 key） | 无 action | 无 service；X-27 例外 | `B6C`（同上） | 同上 |

### 3.6 Images 与 thumbnails（7 handler）

| 路由 | Perm | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| `PUT /itwins/{id}/image`；`DELETE /itwins/{id}/image`（Phase 5 新增）；`DELETE /itwins/{id}/image/{imageId}`（保留） | `ITWINS_MODIFY` | 无 action；iTwin 级 | 无 service | `B3`（B3.1f 图像归属/IDOR）；`P5` `P6` `P11` `P14` | 非 B4 文档写；无 action/service。官方 `DELETE /itwins/{id}/image` 已补齐：先删 managed storage prefix `itwins/{id}/images/`，再在**同一 DB 事务**中清除 typed `itwin_images` rows（thumbnail/banner/gallery）**和** scalar `itwins.image`/`itwins.imageName` 列，返回 204。host 缺失 404 `iTwinNotFound`；仅当 typed 与 scalar 都缺失时 404 `ImageNotFound`，scalar-only 或 typed-only 返回 204。测试安装真实 `ErrorSanitizationFilter` 并断言生产客户端可见的 `res.body.error.code`（`iTwinNotFound`/`ImageNotFound`）；畸形 path UUID 400。Phase 11 后 `DELETE /itwins/{id}/image/{imageId}` 会删除该 row 的 managed blob：path-iTwin 绑定后，仅当 row 的 storagePath 位于 `itwins/{iTwinId}/images/` 且为单一安全对象名时删除；missing/blank path 或 missing blob 删除 row；非 404 storage failure 保留 row；foreign/traversal path fail-closed；cross-iTwin/missing 404 不触 storage。官方 singular image 模型 vs Hub typed+scalar 表示仍是**语义缺口**；官方 image `GET/PUT` 仍与 Hub 不一致。**行为差异：** `GET /itwins/{id}/image` 对缺失 iTwin 现在返回 coded `iTwinNotFound` body（status 仍 404；与 DELETE 共用 `requireITwin`），此前为 plain 404。**Phase 14 P14：** `getiTwinImagesPrefix`/`getiTwinImagePath` lowercase iTwin UUID，upload 与 sweep canonical；aggregate DELETE 在 canonical sweep 之外逐行删除 stored storagePath（validated managed prefix/safe object name，before DB txn；null/blank skip、missing blob absent、unsafe/foreign fail-closed、non-404 storage failure DB intact；storagePath 不进 DTO）；trailing-slash `/image/` handler-level 404 before state/storage/DB，normal `/image` 204。**P14 live 35/35：** mixed-case upload→200 canonical lowercase DB path、lowercase prefix 1/uppercase 0；GET 200；aggregate DELETE lowercase 204 typed/scalar/lower/upper blobs 0；historical mixed-case row with real mixed blob→204 row/mixed/lower 0；trailing slash 404 row+blob retained、normal 204/0/0；NULL/blank 204；missing blob 204；traversal 500 fail-closed retained then recovered；Azurite stop 500 DB intact/restart 204/0/0；final rows 0、itwins blobs 0、uppercase orphans 0；invalid UUID SQL/QueryFailed/22P02 0；token/secret 0。**残余（narrow）：** uppercase orphan blobs 无 `itwin_images` row 可能绕过 lowercase sweep；row-referenced historical blobs 已处理；23505 caveat；no other image residual 500 in tested surface。**P6 live：** multipart upload 200（typed 1→2、prefix 2 blobs）；aggregate DELETE 204（typed 0、scalar 清零、prefix 0、日志 `deletePrefix ... deleted 2/2`）；repeat DELETE 404；scalar-only 204 后 repeat 404；per-image DELETE row 0 但 1 blob。**事务/顺序/blob 已由 P6 真实 Postgres/Azurite 证明，不再是 mock-only。** |
| `POST /imodels/{id}/thumbnail/upload` | `IMODELS_MANAGE` | 无 action | 无 service | `—` | 未分类；显式 Write 用户仍 403；需 owner 决定 manage-only 还是 doc.write |
| `PUT /imodels/{id}/thumbnail` | `IMODELS_MANAGE` | 无 action | 无 service | `—` | 官方 upload thumbnail；无 action/canary |
| `PUT /imodels/{iModelId}/thumbnail/{size}`；`DELETE /imodels/{iModelId}/thumbnail/{size}` | `IMODELS_MANAGE` | 无 action | 无 service | `—` | 本地扩展；无 action/canary |

**Phase 6 image live proof 与 upload 修复（P6）：**

- 真实 PNG multipart `PUT /itwins/:id/image` → 200；typed count 1→2；
  直接列 Azurite prefix 为 2 blobs。官方 `DELETE /itwins/:id/image` → 204；
  typed rows 0；scalar `image`/`imageName` 清零；prefix 0 blobs；日志
  `deletePrefix ... deleted 2/2`。repeat DELETE → 404 `ImageNotFound`；
  scalar-only iTwin delete → 204 后 repeat 404；per-image DELETE 对 fresh
  upload → 204、row 0、仍 1 blob（P6 时点 observation；Phase 11 P11 已
  关闭该 blob 债务，见下）。
- **Pre-existing upload blocker（Phase 6 修复）：** 全局 `InputSanitizationPipe`
  把 multer `file.buffer` 转成 plain object，导致 500
  `contentLength cannot be null or undefined`；首次 canary 发现。修复保留
  Buffer/ArrayBuffer/views/Date/readable streams，只 sanitize 其他对象；
  custom strings/classes 不再绕过 sanitization。
- 测试：pipe spec **33/33**；pipe+image upload/delete **4 suites/58 tests**；
  Hub 全量 **200 suites / 1914 tests**；build/lint clean。
- **覆盖边界：** 只有 iTwin image upload 这一条被 live-exercised；树内共有
  4 个 `@UploadedFile` 路由，其余 3 个（thumbnail/local files/S3 files）
  **未 live**。image aggregate DELETE 的 DB 事务/顺序/blob 删除已由 P6
  在真实 Postgres/Azurite 证明，不再是 mock-only；per-image blob 债务已由
  Phase 11 P11 关闭；Phase 14 P14 关闭 prefix casing 与 trailing slash，
  仅保留 uppercase orphan（无 row）narrow caveat；官方语义 parity 仍不宣称。

**Phase 11 per-image blob cleanup live proof（P11）：** fresh isolated
stack、migrations 59/59、真实 Postgres/Azurite；**23/23** checks：2 uploads
→ 删第一条 row+blob、删第二条 →0/0；missing blob →204 且 row 删除；
cross-iTwin 404 且 storage 未触碰；Azurite stop →500 且 row 保留、restart
retry →204；traversal storagePath →fail-closed 500 且 row 保留；aggregate
DELETE 回归 204（typed/scalar/blobs 0）。**Phase 14 P14 后：** prefix
casing 与 aggregate trailing slash 已关闭；narrow caveat 仅剩无
`itwin_images` row 的 uppercase orphan blobs（lowercase sweep 不覆盖）；
无完整 image matrix 或官方语义 parity。

**Phase 14 image storage hardening live proof（P14）：** 隔离栈
**35/35**：mixed-case upload→200、canonical lowercase DB storagePath、
lowercase prefix 1 blob/uppercase 0；GET 200；aggregate DELETE lowercase
204 typed/scalar/lower/upper blobs 0；repeat 404 `ImageNotFound`；
historical mixed-case row path with real mixed blob→aggregate DELETE 204
row/mixed blob/lower prefix 0；trailing slash 404 row+blob retained、
normal 204/0/0；NULL/blank 204；missing blob 204；traversal 500
fail-closed row/blob retained then recovered；Azurite stop 500 DB intact/
restart 204/0/0；final image rows 0、`itwins/` blobs 0、uppercase orphans
0；invalid UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、
live hashes 未变；legacy auth only、no B4/B6/Gate。**残余：** uppercase
orphan blobs 无 row 可能绕过 lowercase sweep；row-referenced historical
handled；23505 caveat；no other image residual 500 in tested surface；
backlog 1（group soft-delete/direct-member default viewer）。

### 3.7 Favorites / recents（14 handler）

| 路由组 | Perm | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| iModels：`POST /imodels/favorites/{id}`、`PUT /imodels/favorites/{id}`（Phase 5 新增）、`POST /imodels/{id}/favorite`、`DELETE /imodels/favorites/{id}`、`DELETE /imodels/{id}/favorite`、`POST /imodels/recents/{id}`、`POST /imodels/{id}/recents`、`DELETE /imodels/recents/{id}`（8 条） | `IMODELS_WEBVIEW` + ResourceAccessGuard | 无 action；user-private | 无 service | `P5` `P6` `P11` `P12`（PUT alias） | 无 action/B4/B6；仍是 B3 PEP 的未覆盖/例外簇；不应被写成 B4 写路由。官方 `PUT /imodels/favorites/{id}` 已补齐，返回 204，与 `POST` 共用 `IMODELS_WEBVIEW` guard 和 `addToFavorites`。**P6 live：** editor 204、viewer 204、GET favorites 含 iModel、repeat PUT 204 一条、POST alias 204、outsider 403；DB 每用户一行。**Phase 11 P11：** 在 5 条 favorites write（POST/PUT/DELETE `/imodels/favorites/:id`、deprecated POST/DELETE `/imodels/:id/favorite`）的 `ResourceAccessGuard` 前加 route-scoped `UuidParamGuard`（loose UUID 8-4-4-4-12 hex）；malformed/missing id 在 authorization/DB 前 400 `id must be a UUID`；valid 204 路径不变。`addToFavorites` 并发重复 23505→幂等 204（仅该路径；23503/其他错误仍传播）。**Phase 12 P12：** shared loose-UUID helper；ResourceAccessGuard 对 itwin/iModel/repository path params、SystemAgentOrResourceGuard branch 3、ActionAccessGuard action+dual action mode、signed service branch 1 均加 guard-side 400；其他 `iModelParam` 路由的 guard-before-pipe 风险已关闭。**Phase 13 P13：** briefcaseId/resourceId/facade repositoryId 500 已关闭。`POST /imodels/favorites/{id}` 保留为 Hub alias（G-X4 method 变体已关闭） |
| iTwin：`POST /itwins/favorites/{id}`、`POST /itwins/{id}/favorite`、`POST /itwins/recents/{id}`、`POST /itwins/{id}/recents`（4 条） | `ITWINS_WEBVIEW` + ResourceAccessGuard | 无 action | 无 service | `B3`（B3.1f 单测 + canary：viewer 204 / outsider 403） | 无 B4/B6；iTwin 级用户私有 |
| iTwin：`DELETE /itwins/favorites/{id}`、`DELETE /itwins/{id}/favorite`（2 条） | JWT-only（有意） | 无 action | 无 service | `B3`（B3.1f） | 失去访问后清理陈旧收藏；X-27 例外；不是缺陷但必须标注 |

**Phase 6 favorites live proof（P6）：** editor 204、viewer 204、GET favorites
含 iModel、repeat PUT 204 且仍一条、POST alias 204、outsider 403；DB 每用户
一行。**Phase 11 P11 live 26/26：** 5 条 malformed/missing write 均 400
`id must be a UUID`，0 DB mutation、0 invalid-uuid SQL；valid PUT 204 一行；
repeat 204 一行；两并行 PUT 204/204 一行且无 500；POST alias、DELETE、
deprecated aliases 204 且行数正确；outsider 403 无行。**残余（Phase 13 后更新）：** 系统性 guard-before-pipe UUID 已关闭；
briefcaseId/resourceId/facade repositoryId 500 已关闭；23505 仅 SQLSTATE
映射（当前只有一个 favorites unique）；无完整 favorites matrix。

### 3.8 iModel lifecycle 与 permission 管理（13 handler）

| 路由 | Action / Perm | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| `POST /imodels` | 无 action / `IMODELS_MANAGE`（body iTwin） | 两开关不影响 | 无 service | `RT`（PEP 门禁） | 创建动作不是 `doc.write`；iTwin 级 guard；无 action/canary |
| `PATCH /imodels/{id}` | A=`doc.write` / `IMODELS_MANAGE` | action；W=Y | 无 service | `RT` `B4U` `P12` | 路由级 action 覆盖整个 body；handler 对 `isSecured` 额外要求 iTwin manage，字段级分流未 canary。**Phase 9 metadata correction：**source/reflected metadata 是 **doc.write**，不是 doc.manage；live 行为确认 doc.write（action+write share-Edit writer 200；legacy 403）；该检查不计入 C1 的 5 条代表路由；doc.manage 在 `PATCH /imodels/{id}/changesets/{changesetId}` 实测。**P12 live：**action-mode malformed `PATCH /imodels/not-a-uuid` 400 无 resolver/observation（7/7） |
| `DELETE /imodels/{id}` | A=`doc.manage` / `IMODELS_MANAGE` + iTwin manage | action；W=N | 无 service | `RT` `B4U` | 无 live canary；`doc.manage` 不提升为 iTwin 管理；不能由显式 Write 触发 |
| `POST /imodels/{id}/clone`；`POST /imodels/{id}/fork` | A=`doc.manage` + iTwin manage | action；W=N | 无 service | `RT` `B4U` | 无 live canary；X-16 的 fail-closed 语义仍适用 |
| `PATCH /imodels/{id}/rolepermissions`；`PATCH /imodels/{id}/userpermissions` | A=`doc.manage` + iTwin manage | action；W=N | 无 service | `RT` `B4U` | 授权面仍 iTwin manage；无 action-mode canary |
| `POST /imodels/{iModelId}/permissions/templates`、`PATCH .../templates/{permissionId}`、`DELETE .../templates/{permissionId}`、`POST .../permissions/grant`、`PATCH .../permissions/users/{permissionId}`、`DELETE .../permissions/users/{userId}`（6 条） | A=`doc.manage` + iTwin manage | action；W=N | 无 service | `RT` `B4U` | 全部无 live canary；`doc.manage` 不因 Write 放宽；不可 OBO |

**Phase 12 ActionAccessGuard（P12）：** action+dual 的 action mode 在
authorization 前校验 iModel path param；malformed `PATCH /imodels/not-a-uuid`
→400 `iModelId must be a UUID`，**无 observation/resolver**（7/7）；legacy
行为不变。signed service branch 1 在 scope/pin 检查后校验；wrong scope/
pin precedence 仍 401/403，malformed→400；branch 2/legacy 不变。

### 3.9 Access-control（21 handler）

| 路由组 | Perm | B4 | B6 | 证据 | 精确缺口 |
|---|---|---|---|---|---|
| roles：`POST/PATCH/DELETE /accesscontrol/itwins/{id}/roles[/{roleId}]`（3 条） | `ITWINS_MODIFY` + ResourceAccessGuard | 无 action；iTwin 级 | 无 service | B3.1f/父绑定单测；`P12` | 非 B4 文档写；不由 `doc.manage` 放宽 |
| members users/owners：`POST/PATCH/DELETE /…/members/users[/{memberId}]`、`POST/DELETE /…/members/owners[/{memberId}]`（5 条） | `ITWINS_MODIFY` | 无 action | 无 service | B3.1f/父绑定单测；`P8` `P12` | 同上；**P8 G-X7 live 43/43：** active duplicate/owner 409 无 write；case-normalized email + padded userId 409（one normalized row/0 untrimmed）；soft-delete 后 uppercase email re-add 201（one active row、lowercase email、Viewer role、outbox 1、access 200/cache without old manage）；legacy email-keyed alias canonicalized numeric；facade 409/201/403；V1–V8 422；parallel first adds 201+409、one row、no 500；HTTP 500s 0。**残余：** unattributable 23505 仍 500；multiple historical soft-deleted alias rows 只恢复 one；historic emails 未 backfill；owner legacy alias keys 可能 missed；group-add concurrent first-add race；validation HTTP 422 不是 400（backlog 5；G-X7 closed） |
| groups：`POST/PATCH/DELETE /…/groups[/{groupId}]`（3 条） | `ITWINS_MODIFY` | 无 action | 无 service | B3.1f/父绑定单测；`P12` | 同上；IMS 组/嵌套组仍 fail-closed |
| members groups：`POST /…/members/groups`、`PATCH /…/members/groups/{groupId}`、`DELETE /…/members/groups/{groupId}`（Phase 5 新增）、`DELETE /…/members/groups/{groupId}/members/{userId}`（Hub 额外形态）（4 条） | `ITWINS_MODIFY` | 无 action | 无 service | B3.1f；`P5` `P6` `P7` `P12` | 同上。官方 group-member DELETE alias 已补齐（与既有 member-specific DELETE 并行）：返回 204、`ITWINS_MODIFY`，委托既有的 group soft-delete + authz cache invalidation。Hub 没有 detached iTwin-group membership 行；官方语义是 detach membership 并保留 group，Hub 是 soft-delete iTwin-scoped group（更强）。**P6 live：** official DELETE 204；GET group 404；repeat 404；cross-iTwin 404 且 group B 仍 200；groupuser authz cache key evicted；group soft-deleted；direct user-member 行仍存活并仍授予 default viewer 200（已披露）。**G-X6 已关闭（Phase 7，P7）：** 53/53 live；existing direct editor + new group 201、repeat 201 无重复；soft-deleted direct member reactivation 201（email preserved、roleIds empty、access 200、cache old manage cleared）；cross-iTwin/missing 404、outsider 403、HTTP 500 count 0、validation 400。**G-X7 sibling direct-member re-add 已关闭（Phase 8，P8）：** 43/43 live（见 members users/owners row）；group-add concurrent first-add race 仍开放（私有 backlog 5）；group soft-delete/direct-viewer 残余不变。权限映射为 Hub `ITWINS_MODIFY` vs 官方 `administration_remove_member`。既有 `/members/{userId}` DELETE 仍保留为 Hub 额外形态 |
| invitations：`POST /…/members/invitations`、`DELETE /…/members/invitations/{invitationId}`、`DELETE /…/groups/{groupId}/invitations/{invitationId}`（3 条） | `ITWINS_MODIFY` | 无 action | 无 service | B3.1f | 官方 `POST /…/members/invitations/{invitationId}/accept` **未实现**（唯一缺失的 access-control 官方路由）；Hub `POST /…/members/invitations` 是官方 spec 之外的本地扩展 |
| shares：`POST /accesscontrol/itwins/{id}/shares`；`DELETE /…/shares/{shareId}`（2 条） | `ITWINS_MODIFY` | 无 action | 无 service | P1-D7 seed 实际创建 share；B4 §11 share/deny 证据 | share 管理仍 iTwin manage；无 action；无 service；无 shares UI |
| jobs：`POST /accesscontrol/itwins/{id}/jobs`（1 条） | `ITWINS_MODIFY` | 无 action | 无 service | B3.1f | 无 B4/B6 |

**Phase 12 guard-side iTwin/repository（P12）：** `ResourceAccessGuard` 与
`SystemAgentOrResourceGuard` branch 3 在 authorization DB 查询前校验 path
params；malformed iTwin→400 `id must be a UUID`；valid nonexistent iTwin
→**403**（pre-existing RBAC-before-404 product/security decision，不是
Phase 12 failure）；editor/viewer 200/200、outsider 403；malformed
repository→400、nonexistent→404。**无 live data-plane route 声明
itwinParam/repositoryParam；service iTwin/repository 校验仅 unit/synthetic
（N/A live）。** guard-covered malformed requests 0 UUID SQL/22P02/
QueryFailed；token/secret logs 0。

对账：官方 20 条 access-control mutation 中，Phase 5 后 Hub 精确 19 + 路径/
method 变体 0，accept invitation 1 缺失；Hub 另有 create-invitation 1 与
`DELETE …/members/groups/{groupId}/members/{userId}` 1 条非官方 operation，
故 Hub 为 21 个 handler。语义上 group-member DELETE 仍是 soft-delete
iTwin-scoped group（更强但不等价），见上表残余。

**Phase 6 group live proof（P6）：** official group DELETE 204；GET group 404；
repeat 404；cross-iTwin 404 且 group B 仍 200；groupuser 的 authz cache key
被 evict；group soft-deleted；但 addGroupMember 留下的 direct user-member 行
仍存活，仍产生默认 viewer 访问 200。

**Phase 7 G-X6 closure（P7）：** 原因是对已是 direct iTwin member 的用户
再次 `POST /accesscontrol/itwins/{id}/members/groups` 时无条件插入
direct user-member，撞唯一键 `UQ_access_control_user_members_itwin_user`
返回 500。修复改为先读 group membership 与 convenience direct member，只写
缺失行；repeat add 返回现有 direct member，不重写其 roleIds。soft-deleted
direct member 行（仍占用唯一键）被 reactivation：`deletedAt` 清空、body
无 email 时保留 stored email（不以 raw userId 覆盖）、清空旧 direct
roleIds（不复活旧权限）；fresh create 保留 email-or-id fallback。
missing/empty/whitespace/non-string groupId/userId 在 repository reads 前
返回 400（避免 TypeORM 忽略 undefined predicate 而匹配/复活任意行）；
valid-but-wrong/cross-iTwin group 仍 404 且无 mutation。cache invalidation
覆盖 idempotent success、reactivation 与 validation 之后的失败。

Live **53/53**（main 36/36 + supplemental 17/17）：existing direct editor +
new group 201（not 500；group row 1、direct row 1、email/roles unchanged）；
repeat 201 无重复；soft-delete direct member 后 group-add 201，reactivated row
active、stored email `editor@canary.local` preserved、roleIds empty、access
200、cache no old manage；第二次 reactivation 无重复；cross-iTwin/missing
group 404 无 mutation；outsider 403 无 rows；HTTP 500 count 0；validation
negatives 400 `BadRequest` 且无 mutation/cache change。targeted **8 suites/67
tests**；Hub 全量 **203/1944**；build/lint clean。

**G-X6 残余（不重开）：** concurrent first adds 仍可能 race 唯一约束 500
（顺序 repeat 已幂等；并发未测/open）；sibling direct-member re-add paths
已在 Phase 8 关闭（G-X7，见下）；group soft-delete/direct-member default
viewer 残余不变。该 500 不作为新增 B4/B6 失败，但不得写成 idempotent
success。

**Phase 8 G-X7 closure（P8）：** 原因是 `POST /accesscontrol/itwins/{id}/
members/users` 与 `POST /itwins/{id}/members` 无条件创建 direct
user-member 行；soft-deleted 行仍占用 `UNIQUE(iTwinId,userId)`，re-add
500；active duplicate 与 identity alias 也可能分叉。修复：active direct
member/owner（resolved userId + normalized email）→ 409 facade-style
conflict，无 write/event/cache invalidation；soft-deleted direct row
reactivation 清 `deletedAt`、应用 requested email/roleIds、不复活旧 roles；
legacy email-keyed alias 有 resolved numeric userId 时 canonicalize，
unresolved email fallback 不 re-key numeric rows；emails trim+lowercase、
userIds trimmed；service-level invalid IDs 400，HTTP DTO invalid bodies 走
既有全局 **422 UnprocessableEntity**；owner conflict 在 shared direct-add
path 强制；PostgreSQL 23505 race re-read 后若可见 active identity → 409，
unattributable 23505 仍 500（已记录）；webhook enqueue failure 在 commit
后 catch/log，不把成功 add 变成错误。

Live **43/43**：active duplicate 409；case-normalized email + padded
userId → 409（one normalized row/0 untrimmed）；owner conflict 409 no row；
soft-delete 后 uppercase email re-add → 201（one active row、stored
lowercase email、requested Viewer role、outbox 1、access 200/cache without
old manage）；legacy email-keyed alias active 409 / soft-delete 后 numeric
re-add → 201（canonicalized numeric userId、no alias row、requested role）；
facade active 409 / soft-deleted 201 / Owner 403；validation V1–V8 → 422
existing global policy、exact field errors、no DB/cache/outbox mutation；
two parallel first adds → 201+409、one row、no 500、outbox delta 1；G-X6
group-add smoke 201/201（one group + one direct row）；HTTP 500s 0。targeted
**5 suites/49 tests**；Hub 全量 **206/1980**；build/lint clean。

**G-X7 残余（不重开）：** unattributable 23505 仍可能 500；multiple
historical soft-deleted alias rows 只恢复 one；historic emails matched
case-insensitively but not backfilled；owner legacy alias keys beyond
resolved id/normalized email 可能 missed；group-add concurrent first-add
race 仍在；validation HTTP status 是 422 不是 400。私有 backlog open count
5；G-X7 本身已关闭，以上不作为新增 B4/B6 失败。

### 3.10 Storage（官方 17 条；Hub 0 条）

Hub 没有 storage REST 控制器；官方 storage mutation 路由全部未实现，存储由
Azurite/Azure + WA 直接使用。因此这些路由**没有 B4 action、没有 B6 service
token、没有 Hub PEP**。

| 官方路由组 | Hub 状态 | 证据 | 缺口 |
|---|---|---|---|
| files：`PATCH /files/{fileId}`、`DELETE /files/{fileId}`、`POST /files/{fileId}/complete`、`POST /files/{fileId}/move`、`POST /files/{fileId}/updatecontent`（5 条） | 未实现 | B3 storage partial；STATUS §16/§17 | 无 Hub 路由；存储 SAS 仍是 bearer；逐用户 ACL 未证 |
| folders：`PATCH /folders/{folderId}`、`DELETE /folders/{folderId}`、`POST /folders/{folderId}/files`、`POST /folders/{folderId}/folders`、`POST /folders/{folderId}/lock`、`POST /folders/{folderId}/unlock`、`POST /folders/{folderId}/move`（7 条） | 未实现 | 同上 | 同上 |
| recyclebin：`POST /recyclebin/files/{fileId}/restore`、`POST /recyclebin/folders/{folderId}/restore`、`DELETE /recyclebin/folders/{folderId}`、`DELETE /recyclebin/files/{fileId}`（4 条） | 未实现 | 同上 | 同上 |
| legacy move：`POST /storage/files/{fileId}/move`（1 条） | 未实现 | 同上 | 同上 |

**边界：** Hub 另有本地 `/files/upload`（X-27 例外，JWT-only），它不是官方
storage files/folders 路由，未计入上面的 17 条。storage 的 dev/default
profile 已在 2026-11-27 加固（private baseline、非 tile `/azurite` 404），但
生产 Azure 账号、release/live edge、编辑器 tile 渲染与逐用户 tile 鉴权仍未证；
本审计不改变 B3 storage `partial` 或 tile `unproven` 结论。

### 3.11 Internal checkpoint agent（5 handler，B6）

| 路由 | Auth | B4 | B6 | 证据 | 缺口 |
|---|---|---|---|---|---|
| `POST /internal/imodels/{iModelId}/checkpoints/{checkpointId}/claim`、`.../storage-token`、`.../heartbeat`、`.../complete`、`.../failed`（5 条） | 类级 `ServiceAuthGuard`；profile `checkpoint-worker`；scope `checkpoint.agent`；`allowBearerServiceToken=true` | 无 action；非公开路由 | 签名 service token（Bearer 或 `X-Service-Token`），pinned worker；无 OBO | `B6U`（guard/control-plane 单测） | 无 live canary（token 曾签发但未发请求）；storage-token SAS 未在隔离栈验证；无审计/撤销 JWKS |

### 3.12 官方路由对账（`docs/api-specs/*.json`）

| Spec | 本审计族内官方 mutation 路由 | Hub 精确 method+path | Hub 变体 | 未实现 | 说明 |
|---|---:|---:|---:|---:|---|
| `imodels-v2.json` | 25 | 25 | 0 | 0 | Phase 5 补齐官方 `PUT /imodels/favorites/{id}`；Hub `POST` 保留为 alias |
| `itwins.json`（images + favorites/recents 子集） | 5 | 5 | 0 | 0 | Phase 5 补齐 `DELETE /itwins/{id}/image`；语义缺口：官方 singular image vs Hub typed rows + scalar columns，`GET/PUT` 仍发散 |
| `access-control-v2.json` | 20 | 19 | 0 | 1 | Phase 5 补齐官方 `DELETE /members/groups/{groupId}`；仍缺 `POST /.../members/invitations/{invitationId}/accept`；group DELETE 语义与权限映射见 §3.9 |
| `storage.json` | 17 | 0 | 0 | 17 | Hub 无 storage REST 面 |
| **合计** | **67** | **49** | **0** | **18** | **精确 method+path 49/67；路径/method 变体 0；未实现 18（storage 17 + accept 1）。Hub 相关官方路由（不含 storage）精确 49/50 + 1 缺失；语义不宣称全覆盖（image/group 缺口）** |

Hub 另实现 **48 个 SDK/本地扩展 mutation handler**（按本审计口径）：
changesets 13、changeset groups 3、briefcases 4、locks 6、named-version
delete 1、baseline 5、images/thumbnails 3、favorites 6、permission
templates/grant 6、access-control create-invitation 1。Phase 4 时该列表为
49，Phase 5 移除了已收敛的重复 checkpoint handler，故为 48。**注意：**该列表
与官方语义有重叠（例如 images/favorites 中部分 operation 也有官方对应），也
不穷尽所有 Hub 额外路径（如 §3.9 的 member-specific DELETE）；它**不能与 100
个公开 mutation handler 相加**，也不能用于宣称“官方能力全覆盖”。

### 3.13 Repository/resource 与 iTwin facade malformed-ID（P13，out-of-scope count）

Repositories 不属于本审计 100 公开 mutation 的十族 scoped count；以下只
记录 Phase 13 的 malformed-ID 卫生，**不改变 route totals / B4/B6 计数**。

| 路由组 | P13 行为 | 证据 | 残余 |
|---|---|---|---|
| `/repositories/:id/resources/:resourceId` GET/PATCH/DELETE | malformed `resourceId`→400 before service；valid/nonexistent 行为不变 | `P13` 57/57 live | 无当前 malformed-ID 500；无完整 repository/resource matrix |
| iTwin facade resourceId routes | malformed `resourceId`→400 before service | `P13` | 同上 |
| `/itwins/:iTwinId/repositories/:repositoryId...`（8 条 facade） | malformed `repositoryId`→400 before service/DB；8/8 live | `P13` | 无当前 malformed-ID 500；facade matrix 未跑 |
| briefcase UUID-only GET/PATCH/keep-alive/release/sync | malformed `briefcaseId`→400 before service/DB；见 §3.2 | `P13` | 无当前 malformed-ID 500 |
| `DELETE /imodels/:id/briefcases/:briefcaseId` | 保留 all-digit pool-number resolution 和 UUID；malformed→400 | `P13` | numeric pool DELETE 204 live；numeric locks briefcaseId 语义不动 |

**Phase 13 live（P13）：** 隔离栈 **57/57** probes/checks；fixed-route
malformed→400；valid/nonexistent 行为不变（200/404/204；numeric pool
DELETE 204；release state mutation）；facade 8/8 malformed→400；
briefcase/resource regression smoke；**该 surface 无当前 residual 500**；
fixed-route UUID SQL/invalid-UUID/QueryFailed/22P02 0；token/secret logs
0；隔离栈已清理、live hashes 未变。**仅 legacy auth mode；不对这些路由
宣称 action-mode。**

---

## 4. 优先缺口清单

### (a) action+write 已实现但未测（B4）

| ID | 路由/族 | 现状 | 缺口与失败判据 |
|---|---|---|---|
| G-A1 | changesets `file`、`complete`（POST/PATCH）、`locks/release`（4 条） | action 元数据 + service/OBO 已实现 | C1 did not live these 4；**P17 B6 owner-route live 29/29 覆盖这 4 条并修复 owner assertion**；仍无 B4 action-mode canary；失败判据：同一 principal 在 decision allow 而路由 403，或 deny 而 2xx |
| G-A2 | briefcases 6 条 | action + service/OBO 已实现 | C1 仅 live `PATCH /briefcases/{id}`（admin/editor 200，viewer/outsider 403）；其余 5 条无 B4 action-mode canary；4 条有 B6 canary；失败判据同上 + shadow body 权威仍开放 |
| G-A3 | locks 8 条 | action + service/OBO 已实现 | **P16：** 8/8 lock routes enforce live（62/62 checks），并修复 `POST /locks` signed-service + other-user OBO ownership blocker；无 B4 action-mode canary |
| G-A4 | named versions 3 条（create/update/delete） | action=version.write；无 service | C1 的 version.write 代表是 checkpoint `PUT` auth-only 404（无成功写）；named versions create/update/delete 仍无 live；service token 401；version.write 不在 OBO；失败判据：service/OBO 用户无法写 NV，或路由把 Manage 当 Write |
| G-A5 | extended-data 6 条、changeset groups 7 条 | action=doc.write；无 service/OBO | C1 仅 live `POST changeset groups`（admin/editor/writer 201，viewer/outsider 403）；DELETE group 与 extended-data 6 条无 live；失败判据：service-mediated 写无 OBO 仍 201 |
| G-A6 | iModel lifecycle/permissions 12 条 action | action 元数据 + iTwin manage | C1 doc.manage 在 `PATCH /changesets/{changesetId}` 实测（admin/editor 200，writer/viewer/outsider 403）；`PATCH /imodels/{id}` 是 **doc.write**，不是 doc.manage；其余 lifecycle/permissions 无 live action-mode canary；失败判据：显式 iModel Manage 被提升为 iTwin 管理，或 `isSecured` 被 doc.write 放宽 |
| G-A7 | `POST /changesets/download/batch` | 无 action，仍 Manage | D-3 未决；失败判据：Read 用户可批量下载 changeset |

**P18 对 G-A1–G-A6 的共同注记：** 50 条固定 action 路由在 deny-side/
guard-allow 矩阵中 viewer/outsider 403 50/50、admin/owner non-403 50/50
（18×422、18×404、8×204、2×201、2×200、2×400 均为 guard outcomes）；
deny-side 在 guard 层关闭，但 **allow/business per-route 仍不完整**，admin
2xx/400/404/422 不是 business success；G-A1–G-A6 的 allow/B4 action-mode
证据边界不变。

### (b) 仍为 legacy（默认）

| ID | 路由/族 | 现状 | 缺口与失败判据 |
|---|---|---|---|
| G-B1 | 全部 100 条公开 mutation | `AUTHZ_ACTION_METADATA=legacy` 默认；action 元数据不生效 | C1 legacy+write baseline 42/42：admin/editor allowed；share-Edit writer 403 on changeset.push/doc.write/version.write/doc.manage；viewer/outsider denied；证明 `write` 单独打开不改变 legacy。任何“B4 已覆盖全路由”的文案都是错误；失败判据：把元数据存在当成默认生效 |
| G-B2 | 50 条无 action 的 mutation | baseline/admin、images、favorites、iModel create、access-control、download/batch | 不在 B4 action 面；失败判据：把 iTwin `ITWINS_MODIFY`/shared key 当成 B4 action |
| G-B3 | baseline failed/requeue/admin 4 条 | X-27 例外；shared key | 共享 key 仍可达（默认）；失败判据：`deny` 后仍 2xx，或 service token 可替代未登记 |
| G-B4 | iModels favorites/recents 8 条 | `IMODELS_WEBVIEW`，B3.1f 未处理；Phase 11 为 5 条 favorites write 加 `UuidParamGuard`（400 before auth/DB）与 `addToFavorites` 23505→204；Phase 12 共享 helper 关闭其他 iModelParam guard-before-pipe 风险；Phase 13 关闭 briefcaseId/resourceId/facade repositoryId 500；仍非 B4 action | 无当前 malformed-ID 500 在本组 scope；失败判据：把 favorites/guard 卫生修复写成 B4 写覆盖 |

### (c) owner-route / OBO / service-token 缺口（B6）

| ID | 路由/族 | 现状 | 缺口与失败判据 |
|---|---|---|---|
| G-C1 | `POST /briefcases` shadow | service-only + body `userId`=201；OBO + 不同 body 记录 body；**P15 shadow 23/23 仍记录 body-authoritative**；P15 enforce 下 OBO + body userId=editor → 201 owner=editor1、body other → 403、service-only → 403 `attribution_required`、cross-OBO → 403 `imodel_mismatch`；OBO 无 body userId 实际 201 owner=editor1（未满足 401 预期，不是 pass）。**P17：changeset create 也加 owner assertion；service+OBO other user 403，shadow service-only create 403。** | 生产必须 `AUTH_WRITE_ATTRIBUTION_MODE=enforce`；失败判据：非 enforce 环境接受 body 身份或 OBO mismatch |
| G-C2 | 19 条 service+OBO 公开写路由 | **P17 后 combined live 19/19（composed）**：6 briefcase enforce owner-route（P15 6/6）+ 8 lock enforce owner-route（P16 8/8）+ 5 changeset handlers（P17 29/29）；Phase 6 checkpoint service 为非 OBO 路径且 404，不计入；C3 NV/extended-data/groups 仍 user-only/unrun | 失败判据：service-only 创建/修改 owner 数据；OBO 跨 iModel/缺 scope 未 403 |
| G-C3 | named versions create/update/delete、extended-data、groups | user-only；无 service/OBO（checkpoint `PUT` 的 service 通道单独见 G-C5）。**P16 完成 C3 lock 子集 8/8；P17 完成 changeset 子集（5 handlers、29/29）；剩余 NV/extended-data/groups 仍 user-only/unrun** | 需 owner 决定 user-only 还是 OBO；失败判据：无 OBO 的 service 写被接受，或 user-only 被误写成已服务化 |
| G-C4 | baseline failed/requeue/admin | shared key；无 service | 失败判据：共享 key 单独可调用；无 actor/requestedBy 审计 |
| G-C5 | public checkpoint `PUT` | **已关闭（Phase 5）**：重复 handler 已删除，CheckpointsController 单一权威；PUT user JWT 或签名 MS service（显式 default-deny opt-in），PUT `allowLegacyApiKey:false`；无 OBO | `P5` 单测/路由测试 + `P6` live auth probe：admin 404 handler-reached、outsider 403、signed service 404（无 successful write）；checkpoint-worker 401 fail-closed deviation；失败判据：把 auth probe 写成 successful write、或把该关闭写成 checkpoint service 已端到端生效。GET 仍共享 key legacy（X-27），另走类级 `JwtUserValidationGuard`（user JWT 必须映射现有 user 行；收紧非扩权） |
| G-C6 | service scope 资源绑定 | 跨 iModel 200（D6 known gap） | 失败判据：iModel A 的 service token 可读写 B |
| G-C7 | 官方 Bearer service JWT | 仅 internal agent `allowBearerServiceToken` opt-in；owner 路由未 opt-in。**Phase 10 修复并 live：**opted-in 路由同时带 `X-Service-Token` + Bearer 现返回 401 `conflicting_service_credentials`，不进入 handler/principal、不写 token/query guard 日志；单 header-only/单 Bearer-only 不变；service-token 负例/边界 **36/36** 已 live-sampled（不增加 B6 7/19；closed product gap，无新 open ID） | 失败判据：Bearer 与 `X-Service-Token` 冲突未 401、单凭证回归，或 owner 路由未评审即 opt-in；错误 alg 仍无 live 证据 |
| G-C8 | release 输入形态 | **P13 关闭**：release UUID-only malformed `briefcaseId`→400 before service/DB；valid release state mutation；`DELETE` 的 numeric pool 204；无当前 500 | 失败判据：合法官方调用 500 而非 400/404/200；或把 UUID-only release 与 DELETE pool 语义混写 |
| G-C9 | checkpoint agent 5 条 | 仅单测；storage-token 未 live canary | 失败判据：SAS 来源/短 TTL/续签/日志泄露无证据 |
| G-C10 | shadow `DELETE /briefcases/:pool` | **P15 shadow 23/23 实测：** other OBO/service-only DELETE 204（shadow 无 owner check），不是 inferred 401；enforce owner DELETE 204 | 失败判据：把 shadow 无 owner check 写成 enforce 已修复，或把 204 结果写成 401 |

### (d) 共享 key / admin 退役 / KMS / JWKS 阻塞

| ID | 阻塞 | 现状 | 失败判据/退出条件 |
|---|---|---|---|
| G-D1 | 共享 key 默认可达 | service clients `off`；未显式 deny；MS/WA/worker/脚本仍用 | 失败判据：生产仍接受 `X-API-Key`；退出=至少一个发布周期 `deny` + `legacy_key_hits=0` + 隐藏调用方清零 + 轮换销毁 |
| G-D2 | 人类/服务账号 email+password 未退役 | MS/WA/worker 仍读 admin/service 凭据 | 失败判据：进程 env 仍含密码或启动日志仍 email login；退出=ServiceTokenAuthorizationClient + 官方客户端全路由迁移 |
| G-D3 | KMS/RS256/JWKS/撤销 | 仍 HS256 共享 secret；无 kid/JWKS/jti denylist/tokenVersion | 失败判据：生产仍用 HS256 共享 secret；退出=按 §6 迁移并 canary 轮换/禁用/撤销 |
| G-D4 | TLS/mTLS | canary 全 HTTP loopback | 失败判据：生产内部链路无 TLS；退出=Hub/MS/WA/worker/DB/Redis/storage TLS + 证书轮换演练 |
| G-D5 | 审计覆盖 | 仅 briefcase create/acquire + changeset create；无 lock/release/NV；**P15 复核：`briefcase.create`（4）/acquire（4），update/release/delete 无 audit rows；P16 复核：`write_audit_events` 仅 acquire ×8，无 lock audit actions；P17 复核：仅 acquire ×1 + `changeset.create`（14 user_jwt + 1 user_via_service），无 file/complete/locks-release audit rows，lock audit gap 仍在** | 失败判据：高风险写无审计行；退出=B7 扩展 + 故障注入回滚 |
| G-D6 | 隐藏调用方 | 未盘点完 | 失败判据：删 key/admin 后脚本/DR/bench/verify-stack 断裂 |

### (e) BFF / MS transport

| ID | 表面 | 现状 | 缺口与失败判据 |
|---|---|---|---|
| G-E1 | BFF `/api/*` | JWT 终止 + 逐字透传；X-27 registered exception；无 per-route PEP | 失败判据：把 BFF 当 Hub PEP 或宣称 Hub ACL 覆盖 BFF |
| G-E2 | MS B3.1d 写门禁 | `AUTH_B3_WRITE_MODE=off` 默认；与 Hub `AUTHZ_ACTION_METADATA` 无关；依赖 Hub decision | 失败判据：Hub `write`/`action` 与 MS 模式不一致导致 MS 允许而 Hub 拒绝，或反之；无进程 canary |
| G-E3 | MS push/lock/NV 动作 | push=`doc.write`+`changeset.push`；NV/checkpoint 归类 `doc.manage`/p0-not-covered | 失败判据：Hub NV=`version.write` 与 MS `doc.manage` 不一致仍被宣称对齐 |
| G-E4 | MS service token + OBO 传输 | 仅 fake-Hub/单测 5 files/203 tests；默认 legacy | 失败判据：无进程 canary 即宣称 owner 写可用；Bearer owner 路由未 opt-in |
| G-E5 | UI Write 档 | 分享对话框仍 Read/Manage；`imodels_write` 仅影响 editable | 失败判据：UI 显示 Write/可编辑而路由仍 403；或分享控件由 Write 派生 |

**新增横切缺口：**

- **G-X1 路由重复（已关闭，2026-11-28 Phase 5）：** 公共 checkpoint 的重复
  GET/PUT handler 已从 NamedVersionsController 删除，CheckpointsController
  成为单一权威（§3.4）。仍不得把单测/路由测试写成 successful checkpoint
  write；P6 只是 auth probe，不是成功写。
- **G-X2 例外计数漂移（已对齐）：** 当前反射目录 **42** 条；
  STATUS/board/EXCEPTIONS/B3 已按 42 对齐，历史 AIRR 的 43 保留原文并加
  日期注记。不是 ACL 结论。
- **G-X3 投影/路由不一致：** 只开 `write` 时 `imodels_write` 会出现在
  permissions projection，但公开路由仍要求 Manage（D7 实测 403）。失败判据：
  任何环境中 projection 与路由对同一 principal 给出不同写结论。
- **G-X4 官方 method/path 变体（路径/方法已关闭；语义仍开放）：** Phase 5
  已补齐 `DELETE /itwins/{id}/image`、`DELETE /accesscontrol/itwins/{id}/
  members/groups/{groupId}`、`PUT /imodels/favorites/{id}`，官方变体降为 0。
  但语义等价仍未证明：Hub image 是 typed `itwin_images` rows + scalar
  `itwins.image`/`imageName` 列，官方是 singular 模型，官方 image `GET/PUT`
  仍发散；group-member DELETE 是 detach membership 并保留 group，Hub 是
  soft-delete iTwin-scoped group，且 P6 仍观察到直接 user-member 行存活并
  产生默认 viewer 200（§3.6/§3.9/§3.12）。**证据边界：**Phase 5 的聚合 DELETE
  storage-prefix-before-DB 顺序与 DB 事务为 mock EntityManager 单测；Phase 6
  已在隔离真实 Postgres/Azurite 上 live 证明该顺序、事务与 blob 删除（P6），
  但**仍无完整语义 parity**：官方 image `GET/PUT` 仍发散，group 仍
  soft-delete 而非 detach，direct user-member 行仍存活；G-X6 group-add
  duplicate 500 已在 Phase 7 fixed/live，G-X7 sibling direct-member re-add
  500 已在 Phase 8 fixed/live；group-add concurrent first-add race 与
  alias/23505/422 残余仍在；Phase 11 P11 已关闭 per-image DELETE 的 blob
  债务（23/23）；Phase 14 P14 已关闭 image prefix 大小写与 aggregate
  DELETE trailing slash（35/35），group soft-delete/direct-member
  default-viewer 与 image typed+scalar 语义缺口仍开放。失败判据：把“0
  变体”写成“官方语义全覆盖”；或按官方语义验证时发现 image/group 行为
  不一致。
- **G-X5 scoped 计数与未审计 mutation：** 本次十族的 scoped 计数是
  **100 公开 mutation / 27 service-enabled / 22 公开 service / 21
  access-control handler**，不是 Hub-wide；5 条 versionrefs/history mutation
  未计入（§1.1）。失败判据：把 scoped 计数写成“全部 Hub mutation 已审计”；
  或把 `POST /history/restore` 等写面当成已覆盖。
- **G-X6 本地组成员重复添加 500（已关闭，2026-11-28 Phase 7）：** 原因为
  `POST /accesscontrol/itwins/{id}/members/groups` 无条件插入 direct
  user-member，撞 `UQ_access_control_user_members_itwin_user`。修复先读
  group membership + convenience direct member、只写缺失行；repeat 返回现有
  direct member 不重写 roleIds；soft-deleted direct member reactivation 清
  `deletedAt`、保留 stored email、清空旧 direct roleIds；validation
  missing/empty/whitespace/non-string groupId/userId 400 before repository
  reads；valid-but-wrong/cross-iTwin 404 无 mutation；cache invalidation 覆盖
  idempotent success/reactivation/validation 后失败。P7 live **53/53**；
  targeted 8 suites/67；Hub 全量 203/1944。失败判据：把 G-X6 写成仍开放或
  把 sibling/concurrent 残余写成 G-X6 重开。
- **Phase 11 residuals（Phase 14 后更新）：** 系统性 guard-before-pipe
  UUID 已由 Phase 12 关闭；briefcaseId/resourceId/facade repositoryId 500
  已由 Phase 13 关闭；image prefix casing 与 aggregate DELETE trailing
  slash 已由 Phase 14 关闭；group soft-delete/direct-member default-viewer
  残余仍在；favorites 23505 映射仅 SQLSTATE（当前只有一个 favorites
  unique）；narrow caveat：无 `itwin_images` row 的 uppercase orphan
  blobs 可能绕过 lowercase sweep。Phase 11 已修复 per-image blob cleanup
  与 5 条 favorites write，但不构成完整 image/favorites matrix。
- **Phase 12 residuals（Phase 14 后更新）：** malformed `changesetId` →
  404 handled；briefcaseId/resourceId/facade repositoryId 500 由 Phase 13
  关闭；其他 IDs 仍由 handler/service 校验；service iTwin/repository
  validation 无 live data-plane route（unit/synthetic only，N/A live）；
  valid nonexistent iTwin 仍 **403**（pre-existing RBAC-before-404
  product/security decision，不是 Phase 12 failure）；无完整 C2/C3；
  image prefix/trailing slash 已由 Phase 14 关闭；group soft-delete/
  23505 SQLSTATE-only 仍开放。
- **Phase 13 closure（P13，2026-11-28）：** briefcase UUID-only
  GET/PATCH/keep-alive/release/sync malformed→400；DELETE 保留 all-digit
  pool-number 与 UUID；numeric locks briefcaseId 语义不动；resourceId 与
  8 条 facade repositoryId routes 400；隔离 live **57/57**；**该 surface
  无当前 residual 500**；仅 legacy auth mode，不宣称 action-mode。Phase
  13 时点 backlog 为 3；Phase 14 已关闭 image prefix casing/trailing
  slash；no full briefcase/resource/facade matrix、C2/C3 或 B4/B6
  completion。
- **Phase 14 closure（P14，2026-11-28）：** lowercase iTwin UUID
  keyspace；aggregate DELETE 在 canonical prefix sweep 之外逐行删除
  stored storagePath（validated managed prefix/safe object name，before
  DB txn；null/blank skip、missing blob absent、unsafe/foreign fail-
  closed、non-404 storage failure DB intact；storagePath 不暴露 DTO）；
  trailing-slash `/itwins/:id/image/` handler-level 404 before state/
  storage/DB；normal `/image` 204。隔离 live **35/35**；image casing 与
  trailing slash 关闭；私有 backlog open count 恢复为 **1**（group
  soft-delete/direct-member default viewer）；narrow caveat uppercase
  orphan blobs 无 row 可绕过 lowercase sweep；row-referenced historical
  handled；23505 caveat；no other image residual 500 in tested surface；
  no full image matrix、C2/C3、B4/B6 completion、Gate/release/production。
- **G-X7 sibling direct-member re-add 500（已关闭，2026-11-28 Phase 8）：**
  原因为 `POST /accesscontrol/itwins/{id}/members/users` 与
  `POST /itwins/{id}/members` 无条件创建 direct row，soft-deleted 行仍占用
  `UNIQUE(iTwinId,userId)`；active duplicate/identity alias 也可能分叉。
  修复：active direct member/owner（resolved userId + normalized email）→
  409 facade-style conflict 无 write；soft-deleted reactivation 清
  `deletedAt`、应用 requested email/roleIds、不复活旧 roles；legacy alias
  canonicalize numeric userId；emails trim+lowercase/userIds trimmed；
  service-level invalid IDs 400、HTTP DTO invalid bodies 422；23505 race
  re-read → 409（unattributable 仍 500）；webhook enqueue failure 不把成功
  add 变错。P8 live **43/43**：active duplicate/owner 409、uppercase email
  re-add 201（lowercase email/Viewer role/outbox 1/access 200/cache without
  old manage）、legacy alias canonicalized、facade 409/201/403、V1–V8 422、
  parallel 201+409 one row、HTTP 500s 0。targeted 5 suites/49；Hub 全量
  206/1980。**残余：** unattributable 23505 仍可 500、multiple historical
  soft-deleted alias rows 只恢复 one、historic emails 未 backfill、owner
  legacy alias keys 可能 missed、group-add concurrent first-add race 仍在、
  validation HTTP 422 不是 400（Phase 8 时点私有 backlog 5；Phase 14
  当前 backlog 1（group））。G-X7 本身已关闭；以上
  不作为新增 B4/B6 失败。失败判据：把 G-X7 写成仍开放或宣称所有 alias/
  concurrency 场景已修复；或把 HTTP 422 写成 400。

---

## 5. Owner 决策（角色，不写人名）

> 所有决策默认 **不改变生产默认值**；可在隔离环境 default-off 下先做 canary/
> 实现。只有明确标注“生产激活”的项才需要默认变更审批。

| ID | 决策 | Owner（角色） | 建议 | 失败判据 | 默认关闭可做 |
|---|---|---|---|---|---|
| D-1 | B4 `action`+`write` 的激活范围与顺序（哪些族/路由、灰度门、回滚） | Platform/Security + Hub API + Product | 先 canary 全部 50 条 action 路由；默认保持 legacy/manage_compat；不在 MS/UI 未对齐前激活 | decision 与路由不一致；任何 deny principal 2xx；任何合法 Write/Edit 403 | 是（canary/实现） |
| D-2 | `version.write` / `doc.manage` 是否进入 OBO closed scope | ARB + Hub API + Security | 本阶段不进入；NV 维持 user-only；若 MS 需要 NV OBO，另立 ADR/迁移 | OBO 可换发未批准 action；service NV 未定义 | 是（保持关闭） |
| D-3 | `POST /changesets/download/batch` 读语义 | Platform/Security + Product | 保持 Manage（缩小行为变化）；另立评估是否降 Read | Read 用户可批量下载 changeset | 是（不改） |
| D-4 | baseline/thumbnail/favorites/access-control 等非 action 写面的分类 | Platform/Security + Hub API + Product | 不新增 B4 action；明确 iTwin 级/服务级/user-private；文档不得写成 B4 覆盖 | 把 `ITWINS_MODIFY`/shared key 冒充 B4 action | 是（标注） |
| D-5 | B6 shadow body `userId` 权威（enforce 前置） | Hub API + Platform/Security | 生产 owner 写必须 `AUTH_WRITE_ATTRIBUTION_MODE=enforce`；enforce 默认化前不接受 owner-route 安全声明 | service-only + body 201；OBO/body mismatch 2xx | 是（enforce canary） |
| D-6 | NV / extended-data / groups 的 user-only vs OBO | Hub API + Platform/Security + MS | extended-data/groups 先 user-only；NV create/update/delete 维持 user-only，待 D-2 后决定是否 OBO `version.write`；**checkpoint `PUT` 的签名 MS service 通道已于 Phase 5 存在（`data.checkpoints.write`，无 OBO）**，但不得据此宣称 NV 写已服务化 | service 无 OBO 写入 2xx；user JWT 被错误拒绝；把 checkpoint service 通道写成 NV service 完成 | 是（测试/实现） |
| D-7 | baseline failed/requeue/admin 的 service-token 或退役 | Hub API + WA Owner + Platform/Security | 迁移到 `data.baseline.write`/新 `baseline.admin` + ops pin + requestedBy；不保留 shared key | shared key 仍可用；无 actor/requestedBy 审计 | 是（实现/canary） |
| D-8 | service scope 是否绑定单 iModel | Platform/Security + Hub API | 明确接受 service-wide 或加资源绑定；在有绑定前不得宣称跨 iModel 隔离 | token A 可读写 iModel B | 是（设计/负例） |
| D-9 | 共享 key/人类 admin 的退役窗口 | Platform/Security + SRE + MS/WA Owner | 先 service token/OBO 全覆盖，再 `deny` 一个周期、`legacy_key_hits=0`、轮换销毁，最后删除 admin 登录 | 任一 `legacy_key_hit`；任一进程仍 email login；key 未轮换 | 是（staging deny 观察） |
| D-10 | KMS/RS256/JWKS/撤销与 TLS | Security + Infrastructure + ARB | 服务 token 先行；用户 token 后迁；每项有 canary 与回退 | HS256 共享 secret 进生产；无 `kid`/JWKS；撤销依赖 TTL | 是（基础设施/隔离） |
| D-11 | MS/BFF/UI 对齐 | MS Owner + Web/Product + Platform/Security | MS B3.1d 与 Hub `write`/`action` 同批 canary；BFF 保持透传且不宣称 PEP；UI Write 档在路由批准后 | MS 与 Hub 结论冲突；BFF 被当 PEP；UI 假可编辑 | 是（canary/UI 隐藏） |
| D-12 | 审计/B7 扩展 | Hub API + Security/Compliance | 至少覆盖 lock/release/NV、service actor、requestedBy/on-behalf、失败回滚 | 高风险写无审计行；审计失败不阻断 | 是（实现） |

---

## 6. 最小下一步 canary / 实现顺序

> 所有步骤都在隔离 compose/独立 DB/独立进程 env；不改默认值、不碰 live、
> 不部署。C0–C9 可在默认关闭/隔离环境完成；只有 C10 的默认变更/生产激活
> 需要 owner/ARB 批准。

| 顺序 | 动作 | 覆盖 | 退出证据 | 是否需要默认变更 |
|---|---|---|---|---|
| C0 | 在当前 Hub 树重跑既有 unit gate；记录 B4/B6 路径无 diff | 50 路由元数据、30 路由 guard、service 负例 | 全绿 + tree diff 记录 | 否 |
| C1 | **Phase 9 已完成（2026-11-28）**：5 条代表 action routes（changeset.push、briefcase.write、doc.write、version.write、doc.manage） | 5/50 exercised（4 2xx + 1 auth-only） | action+write **25/25**；legacy+write **42/42**；changeset create 201、briefcase PATCH 200、changeset group 201、changeset PATCH 200；version.write checkpoint 404 auth-reached（无成功写）；viewer/outsider 403；仅 `write` 仍 403；doc.manage 在 PATCH changeset；`PATCH /imodels/{id}` 是 doc.write | 否 |
| C2 | B4 全 50 路由矩阵（**Phase 18 完成 deny-side/guard-allow；full C2 business allow/deny 未跑**） | deny-side/guard-allow **50/50**；business per-route 未跑 | viewer/outsider 403 50/50；admin/owner non-403 50/50（guard outcomes）；50 PASS/0 DEVIATION/0 FAIL/0 N/A；100 expected action-deny log lines、0 resolver errors；**admin 2xx/400/404/422 不是 business success；B4 4/50 2xx、5/50 exercised、B4U 30/50 不变** | 否 |
| C3 | B6 owner-route 全矩阵：6 briefcase + 8 lock + changeset create/file/complete/locks-release + NV/extended-data/groups 分类 | 19 条 OBO 路由 + 用户只读路由 | **Phase 15 完成 briefcase 子集 6/6（enforce 43/43；shadow 23/23 仅记录残余）；Phase 16 完成 lock 子集 8/8（enforce 62/62；shadow 24/24 observations）；Phase 17 完成 changeset 子集（5 handlers、enforce 29/29；shadow 24/24 observations；修复 owner assertion 与 `/file` descriptor）；Phase 19 NV create/update/delete 已有 live allow/deny + 同事务审计但仍 user-only/no OBO；Phase 20 20C 覆盖 extended-data 6 + groups 7（13 条 doc.write；16-route 含 NV 3 reference），13/13 user-only 子集 live-covered，仍无 ext/group audit、无 service/OBO**；enforce 下 OBO owner 一致、service-only 403、mismatch/跨 iModel 403；lock/locks-release audit rows 缺失；`/file` 为 read/presign，不计入审计 gap | 否 |
| C4 | **Phase 10 已采样（2026-11-28）**：service-token 负例/边界；先修复 `ServiceAuthGuard` 的 `X-Service-Token` + Bearer 歧义 | **36/36 sampled checks**（不是全 C4 矩阵） | valid MS `data.changesets.read` GET 200；wrong scope 403；wrong service 401 `service_not_allowed`；bad header + valid shared key 401 无回落；user-only GET 401；disable/rotate/expiry 401；单 header/Bearer auth accepted（handler 409 generation-disabled）；双凭证/malformed/empty Bearer 401 conflict 无 handler；query-sentinel guard 行 query-free；checkpoint job side effect 0；token/secret log hits 0 | 否 |
| C5 | **Phase 5 已实现（2026-11-28）**：删除 NamedVersionsController 的重复公共 GET/PUT checkpoint handler；CheckpointsController 为唯一权威；PUT 支持 user JWT/signed MS service（显式 default-deny opt-in），PUT `allowLegacyApiKey:false`；GET 保留既有 shared-key legacy（X-27） | public checkpoint | Phase 5 `P5` 单测/路由测试 + Phase 6 `P6` live auth probe（admin 404 handler-reached、outsider 403、signed service 404；**无 successful write**；checkpoint-worker 401 deviation）；GET 的 X-27 行为未改，但新增类级 `JwtUserValidationGuard`（user 必须存在；收紧非扩权） | 否（代码） |
| C6 | baseline failed/requeue + admin repair 的迁移或退役；baseline upload/complete 的 OBO/live-canary 决策；shared-key `deny` 观察 + 隐藏调用方盘点 | 4 条 shared-key handler + 2 条 baseline service 路由 + 全部 legacy key 调用方 | `legacy_key_hits=0`；负例 401；baseline service 正负例；回退演练 | 否（staging deny） |
| C7 | MS 进程 canary：B3.1d enforce + Hub `write`/`action` + service+OBO | push/lock/NV/acquire | Hub 与 MS allow/deny 一致；无 admin 密码；日志无 token | 否（进程 env） |
| C8 | BFF + UI：BFF 透传 401/403；UI Write 档仅在后端批准后开启 | BFF `/api`、分享对话框 | BFF 不替换结果；UI 不出现假可编辑 | 否（UI 隐藏） |
| C9 | KMS/RS256/JWKS/撤销/TLS | service token 全链 | kid/JWKS/轮换/撤销/TLS canary | 否（基础设施） |
| C10 | 默认/生产激活评审 | 全部 | C1–C9 全绿 + owner/ARB 签字 + 回滚演练 | **是** |

**Phase 5 收口说明（2026-11-28）：** 本切片只完成 C5（checkpoint 路由收敛）
并补齐 3 条官方 path/method（G-X4 路径/方法部分）。C0–C4、C6–C10 未因本切片
完成；Phase 5 当时没有 live-stack/e2e canary，没有默认值变更，没有生产激活
评审。此处“C5”是审计 canary 顺序中的 checkpoint 路由步骤，**不是** C5 外部
写租约/fencing（后者仍 Proposed/BLOCKED，见 §7）。

**Phase 6/7/8/9/10/11/12/13/14/15/16/17/18 focused route canary 说明（2026-11-28）：**
Phase 6 只执行 checkpoint/image/group/favorites 四族的 isolated live
canary；Phase 7/8 分别只测 G-X6 group-add 与 G-X7 direct-member re-add/
facade；Phase 9 完成 C1 的 5 条代表 action 路由（**5/50 exercised；4/50
full-success 2xx + 1/50 version.write auth-only 404；25/25 action；42/42
legacy+write**）；Phase 10 采样 C4 service-token 负例 **36/36** 并修复
Bearer+header 冲突；Phase 11 关闭 per-image blob 债务并修 5 条 favorites
write 的 UUID/23505（**23/23 + 26/26 = 49/49**）；Phase 12 加系统性
guard-side UUID 校验（legacy/action/service 样本；service itwin/repository
N/A live）；Phase 13 关闭 briefcase/resource/facade malformed-ID 500
surface（57/57）；Phase 14 关闭 image casing/trailing slash（lowercase
keyspace/per-row storagePath/35/35）；Phase 15 完成 **C3 briefcase 子集
6/6**（enforce 43/43；shadow 23/23 仅记录残余；update/release/delete
audit rows 缺失）；Phase 16 完成 **C3 lock 子集 8/8**（enforce 62/62；
shadow 24/24 observations；`POST /locks` ownership fix；lock audit actions
缺失）；Phase 17 完成 **C3 changeset 子集**（5 handlers、enforce 29/29；
shadow 24/24 observations；owner assertion + `/file` descriptor fix；
file/complete/locks-release audit rows 缺失）；Phase 18 完成 **C2
deny-side/guard-allow**（50 固定 action routes；viewer/outsider 403
50/50；admin/owner non-403 50/50 guard-allow；50 PASS/0 deviation/fail/
N/A）。C0 单测门重跑（Phase 23 当前 **223/2235**；Phase 22 时点
222/2222；Phase 21 时点 221/2218；Phase 20 时点 221/2212；Phase 19 时点
219/2192；Phase 18 时点 217/2174；Phase 16 时点 215/2133；Phase 15 时点
214/2123；Phase 10 时点
1990；Phase 11 时点 2016；Phase 12 时点 2064；Phase 13 时点 2111），但
**C2 full business allow/deny per-route 未跑；C3 的 NV/extended-data/
groups 已有 user-only live 但仍无 service/OBO，ext/groups 仍无 audit；
C4 只是采样负例，不等于完整 C4；完整 image/favorites、briefcase/
resource/facade、image storage matrix 未跑**。不得把
P6/P7/P8/P9/P10/P11/P12/P13/P14/P15/P16/P17/P18/P19 写成 C1–C4 完成或完整
live 矩阵。

---

## 7. 明确不宣称

- 不宣称 B4 完成、B6 完成、B3 完成或任何 Gate 通过；G0 仍 NO-GO、G1 仍 0/15。
- 不宣称 B4/B6 生产激活或默认值变更。Phase 5 仅有 Hub 单测 +
  Nest/supertest；Phase 6 增加了 checkpoint/image/group/favorites 四族的
  isolated real-HTTP canary（P6）；Phase 9 C1 增加了 5 条代表 action 路由
  的 live action+write canary；Phase 10 C4 增加 service-token 负例样本
  （36/36），但**均不是完整 live 矩阵、MS/BFF/browser/release 或生产
  canary**；B4 live full-success **4/50**、exercised **5/50**（1 条
  version.write auth-only 404），B6 live service+OBO 当前 **19/19
  composed**（6 briefcase + 8 locks + 5 changeset handlers）；C2 仅
  deny-side/guard-allow 50/50 完成，full business allow/deny 未跑；C3
  仅 briefcase 6/6 + locks 8/8 + changeset 子集完成，C4 仅采样 36/36。
- 不宣称 P6 覆盖全部路由/全部 `@UploadedFile`：只 live 了 checkpoint/
  image/group/favorites 四族；树内 4 个 `@UploadedFile` 路由只有 iTwin
  image upload 被 live；thumbnail/local files/S3 files 未 live；C2 full
  business/C3 full 仍未完成，C4 仅采样。
- 不宣称 P10/C4 是完整矩阵或 B6 完成：只 36/36 service-token 负例/边界
  样本，C2/C3 未跑，owner-route/KMS 等分别仍属 C3/C9 未完成；错误 alg
  仍无 live 证据；C4 负例不增加 B6 7/19。generic pino access log 仍输出
  originalUrl/query（pre-existing residual；测试无 token 泄露）；token/query
  guard 行为只在采样路径验证。
- 不宣称 P7 是完整矩阵或生产 canary：只测 G-X6 group-add（53/53）；
  group-add concurrent first add 未测/open；sibling G-X7 已在 Phase 8 关闭；
  无 MS/BFF/browser/release；不宣称 Gate/release。
- 不宣称 P8 是完整矩阵或生产 canary：只测 G-X7 direct-member re-add/
  facade（43/43）；unattributable 23505 仍可 500、multiple historical
  soft-deleted alias rows 只恢复 one、historic emails 未 backfill、owner
  legacy alias keys 可能 missed、group-add concurrent first-add race 仍在、
  validation HTTP 422 不是 400；无 MS/BFF/browser/release；不宣称 Gate/
  release。
- 不宣称 C1/P9 是 50 路由矩阵或 B4 完成：只 **5/50 exercised**（4 full-
  success 2xx + 1 version.write auth-only 404）；C2/C3 未跑，C4 仅由 P10
  采样 36/36；无 successful checkpoint write；signed service 仅 auth
  probe；`PATCH /imodels/{id}` 是 **doc.write**（不是 doc.manage），
  doc.manage 在 `PATCH /imodels/{id}/changesets/{changesetId}` 实测；无
  MS/BFF/browser/release。
- 不宣称 P12 覆盖所有路径参数或数据面路由：只 live 了 legacy iModel/
  iTwin/repository、action-mode iModel 与 signed-service changesets/
  briefcases 样本；service iTwin/repository 无 live data-plane route
  （unit/synthetic only，N/A live）；briefcaseId/resourceId 500 已由
  Phase 13 关闭；changesetId malformed→404 handled，其他 IDs 仍
  handler/service-validated；valid nonexistent iTwin 403 是 pre-existing
  RBAC-before-404 product/security decision，不是 Phase 12 failure；无完整
  C2/C3。
- 不宣称 P13 是完整 briefcase/resource/facade matrix 或已覆盖 action-mode：
  只 live 了 fixed-route malformed 400、valid/nonexistent 回归、facade
  8/8；仅 legacy auth mode；`DELETE /:briefcaseId` 的 numeric pool 语义
  与 UUID-only release 语义不同，不能混写；numeric locks briefcaseId 未
  加 UUID 校验；无完整 C2/C3、B4/B6 完成或 Gate/release/production。
- 不宣称 P15 是完整 C3/B6 矩阵或 shadow 已修复：只覆盖 6 条 briefcase
  owner routes（enforce 6/6、43/43）；shadow 23/23 仍显示 body-
  authoritative create、acquire/release service-only/OBO/cross 401、
  PATCH/keep-alive/DELETE 无 owner check（200/204/204）；OBO no-body
  create 实际 201 owner=editor1 是未满足预期，不是 401 pass；audit 仅
  create/acquire，update/release/delete 无 audit rows；Phase 15 时点 C3
  locks/changeset/NV 未跑（Phase 16 完成 lock 8/8，剩余 changeset/NV）；
  Phase 15 时点 B6 9/19 是 composed/derived，不是单次 run；无
  MS/BFF/browser/release、B6 完成或 Gate/release/production。
- 不宣称 P16 是完整 C3/B6 矩阵或 shadow 已修复：只覆盖 8 条 lock owner
  routes（enforce 8/8、62/62），并修复 `POST /locks` signed-service +
  other-user OBO ownership blocker；shadow 24/24 仅是 service-only/
  other-user/cross fail-closed 403 的 residual observations，不是
  owner-route passes；initial harness undefined lock-ID bug 的 500/
  invalid-UUID SQL 已披露，final clean logs 0；lock audit actions 缺失；
  Phase 16 时点 C3 剩余 changeset file/complete/locks-release + NV/
  extended-data/groups 未跑（P17 后 changeset 子集完成，NV/extended/
  groups 仍 unrun）；Phase 16 时点 B6 16/19 是 composed/derived，不是
  单次 run；无 MS/BFF/browser/release、B6 完成或 Gate/release/production。
- 不宣称 P17 是完整 C3/B6 矩阵、B6 完成或 shadow 已修复：只覆盖 5 个
  changeset handlers（enforce 29/29），并修复 changeset owner assertion 与
  `/file` descriptor 语义；shadow 24/24 仅是 service-only create/file/
  complete/locks-release 403、owner OBO file/complete/create/release 403、
  owner JWT succeeds 的 residual observations，不是 passes；audit 无
  file/complete/locks-release rows（lock audit gap 仍在）；C3
  NV/extended-data/groups 仍 user-only/unrun；B6 19/19 是 composed，不是
  单次 run 或完成；无 MS/BFF/browser/release、B6 完成或 Gate/release/
  production。
- 不宣称 P18 是完整 C2 或 B4 完成：只覆盖 50 条固定 action routes 的
  deny-side/guard-allow（viewer/outsider 403 50/50；admin/owner non-403
  50/50 guard-allow）；admin 2xx/400/404/422 是 guard outcomes，**不是
  business success**；full C2 business allow/deny per-route 未跑；C1
  5-route allow 与 P15/P16/P17 owner-route allow 证据独立；本矩阵只
  action+write 且 `AUTHZ_ENFORCE=off`、attribution shadow，无 service-
  token/OBO；B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；
  无 B4/B6/Gate 完成声明。
- 不宣称 P19 是完整 C2/B4/B6：B4 7/50 2xx / 8/50 exercised 是 composed；
  checkpoint 只是 auth-only 且有 worker 401 route-pin deviation；无成功
  checkpoint write；full C2 business allow/deny 未跑。
- 不宣称 P19 关闭全部 audit gaps 或 B7/WORM 完成：lock/locks-release、
  briefcase update/keep-alive/release/delete 等仍缺；`/file` initiate 是
  read/presign，不计入审计 gap，但仍不属于 B7 高风险覆盖。
- 不宣称 NV/extended-data/groups 已服务化：NV 仍 user-only/no OBO（仅新增
  同事务审计和 live allow/deny）；extended-data/groups 仍 user-only、无新增
  审计/live；checkpoint service 非 OBO。
- 不宣称 Write 生产可用、显式 Write/Edit 已端到端生效，或 `action`/`write`
  可以只开一个。
- 不宣称共享 key 已退役、人类 admin 服务登录已删除、服务身份与用户平面已分离。
- 不宣称 X-20/X-21/X-27 关闭；不宣称 43 条例外是已验证数字（当前目录为
  **42**，`EXCEPTIONS.md` 仍 27 条）。
- 不宣称 KMS/RS256/JWKS/撤销/TLS 已实现或已部署。
- 不宣称 owner 路由全量服务化；仅 6 条 briefcase（P15）+ 8 条 lock（P16）
  + 5 个 changeset handlers（P17）有 live enforce service+OBO 证据。
  checkpoint `PUT` 有签名 MS service 通道（无 OBO）；P6/P9 live 只到达
  handler 后 404，无成功写、无 OBO，不计入 19/19 composed；P10 C4 只
  采样 service-token 负例，也不增加 19/19；C3 NV/extended-data/groups 仍
  user-only/unrun。
- 不宣称 Named Version create/update/delete 已服务化（仍 user-only）；不宣称
  checkpoint service 写已端到端生效（P6 仅为 auth probe）；extended-data/
  groups 仍 user-only；baseline upload/complete 只有 service 元数据/单测、
  无 live canary；不宣称 baseline failed/requeue/admin 已迁移或退役。
- 不宣称官方路由语义全覆盖：path/method 变体虽为 0，但 Hub image 是 typed
  `itwin_images` rows + scalar `itwins.image`/`imageName` 列，官方仍是
  singular 模型，官方 image `GET/PUT` 仍发散；group-member DELETE 的 detach
  语义与 Hub soft-delete 不等价，且直接 user-member 行残余仍在；
  accept-invitation 与 storage 17 条仍未实现。
- 不宣称 image 语义 parity：P6 已在隔离真实 Postgres/Azurite 上 live 证明
  aggregate DELETE 的 storage-prefix-before-DB 顺序、DB 事务与 blob 删除；
  Phase 11 P11 已关闭 per-image blob 债务（23/23）；Phase 14 P14 已关闭
  image prefix casing 与 aggregate DELETE trailing slash（35/35），但
  official singular image vs Hub typed+scalar、`GET/PUT` 发散仍开放；
  不是完整 image matrix。
- 不宣称 lowercase UUID keyspace 能清理所有历史 orphan：Phase 14 P14 将
  upload/sweep canonical 到 lowercase，并处理 row-referenced historical
  mixed-case blobs；但**无 `itwin_images` row 的 uppercase orphan blobs
  可能绕过 lowercase sweep**（narrow caveat，无跨租户影响）；23505
  SQLSTATE-only caveat 保留。
- 不宣称 group-member DELETE 已语义等价：P6 live 证明了 204、GET/repeat
  404、cross-iTwin 404、cache eviction，但 group 仍是 soft-delete 而非
  detach，direct user-member 行仍产生默认 viewer 200。G-X6 group-add
  duplicate 500 已 fixed/live 53/53（repeat 201、reactivation email
  preserved/roleIds empty、validation 400、cross-iTwin/missing 404、
  outsider 403、HTTP 500 count 0）；G-X7 sibling direct-member re-add 已
  fixed/live 43/43（Phase 8；active duplicate/owner 409、soft-delete
  uppercase email re-add 201、legacy alias canonicalized、facade 409/201/
  403、V1–V8 422、parallel 201+409）。但 group-add concurrent first-add
  race 仍在，alias/23505/422 residuals 仍在；不是 G-X6/G-X7 重开。
- 不宣称 favorites 全矩阵或所有 UUID 校验：Phase 11 P11 已 live 5 条
  favorites write 的 malformed/missing 400（auth/DB 前）与
  `addToFavorites` 23505→204；Phase 12 shared helper 已关闭其他
  `iModelParam` guard-before-pipe 风险；Phase 13 P13 已关闭
  `briefcaseId`/`resourceId` 500；23505 仅 SQLSTATE 映射；不是完整
  favorites matrix。
- 不宣称 image 全矩阵：Phase 11 P11 已 live per-image blob cleanup 23/23
  （missing blob 204、cross-iTwin 404、storage failure row retained/retry
  204、traversal fail-closed）；Phase 14 P14 已 live mixed-case upload、
  historical mixed-case row、trailing-slash 404、NULL/blank/missing、
  traversal/storage-failure 与 normal delete **35/35**；prefix/trailing
  slash 已关闭；narrow uppercase orphan caveat 保留；官方 image `GET/PUT`
  与 typed+scalar 语义等价仍不宣称。
- 不宣称 `GET /itwins/{id}/image` 对缺失 iTwin 的 404 body 与旧行为相同：
  现在共享 `requireITwin` 并返回 coded `iTwinNotFound` body（status 仍 404）。
- 不宣称 checkpoint `GET` 的 X-27 共享 key legacy 行为已关闭；本次只收口
  `PUT` 的 `allowLegacyApiKey:false`。GET 现在走 CheckpointsController 的
  类级 `JwtUserValidationGuard`（user JWT 必须映射现有 user 行；收紧，不是
  授权扩大）。
- 不宣称 checkpoint-worker 401 是预期 403：P6 观测为 401，原因是 route pin
  `dataPlaneServices=['modeling-server']` 与 `DataPlaneAuthGuard` 在 scope
  前拒绝；记录为 fail-closed deviation，不是 ACL pass。
- 不宣称 C5 外部写租约/fencing 已实现；C5 仍 **Proposed/BLOCKED**、LS-01..07
  未运行。本文 §6 的 C5 是 checkpoint 路由收敛步骤，不是 C5 实现。
- 不宣称 storage/tile 逐用户鉴权；storage 仍 `partial`、tile 仍 `unproven`。
- 不宣称 BFF 是 PEP，或 MS 已完成进程级 B4/B6 canary。
- 不宣称 UI 有 Write 分享档，或 `imodels_write` 投影等于路由可写。
- 不宣称审计已覆盖 lock/release/NV 或高风险操作；B7 未完成。
- 不宣称任何“路由清单存在”即“ACL 已完成”。

---

## 8. 证据索引与公私边界

### 8.1 公共来源

- [B4 AIRR](./AIRR-2026-11-24-B4-WRITE-SHARE-LINK.md) §11（2026-11-25 真值表、
  action/projection、公开 mutation 残余）。
- [B6 P4b AIRR](./AIRR-2026-11-24-B6-P4B-AND-RETIREMENT.md) §11（owner-route
  canary、退役项、阻塞）。
- [B2.2 AIRR](./AIRR-2026-11-24-B2.2-ATTRIBUTION.md) §12（真实 hub/native
  changeset push 的 shadow 归因；不是 B4 action canary）。
- [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §7、§15.4、§21
  （Phase 5 收口）、§22（Phase 6 隔离 live canary）、§23（Phase 7 G-X6
  关闭）、§24（Phase 8 G-X7 关闭）、§25（Phase 9 B4 C1 canary）、§26
  （Phase 10 B6 C4 service-token canary/guard fix）、§27（Phase 11 image/
  favorites live hygiene）、§28（Phase 12 guard-side UUID）、§29（Phase 13
  briefcase/resource/facade malformed-ID）、§30（Phase 14 image storage
  hardening）、§31（Phase 15 B6 C3 briefcase owner-route matrix）、§32
  （Phase 16 B6 C3 lock owner-route matrix）、§33（Phase 17 changeset
  owner-route/`/file` 修复）、§34（Phase 18 B4 C2 deny-side/guard-allow）；
  [TEAM-BOARD-2026-11-25.md](./TEAM-BOARD-2026-11-25.md) P1-D7、
  P1-P5-T1..T3、P1-P6-T1..T3、P1-P7-T1..T3、P1-P8-T1..T2、
  P1-P9-T1..T2、P1-P10-T1..T2、P1-P11-T1..T2、P1-P12-T1..T2、
  P1-P13-T1..T2、P1-P14-T1..T2、P1-P15-T1..T2、P1-P16-T1..T2、
  P1-P17-T1..T2、P1-P18-T1..T2；
  [EXCEPTIONS.md](./EXCEPTIONS.md) X-21/X-27。
- 官方路由表面：[imodels-v2](../api-specs/imodels-v2.json)、
  [itwins](../api-specs/itwins.json)、
  [access-control-v2](../api-specs/access-control-v2.json)、
  [storage](../api-specs/storage.json)。
- [B3.1g 负例矩阵](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md)、
  [B3.1f IDOR](./AIRR-2026-11-24-B3.1f-HUB-IDOR-CLOSURE.md)（access-control/
  image/favorites/storage 边界）。

### 8.2 私有证据（只引用脱敏结论）

- D7 canary（B4/B6，2026-11-25）：真实用户/JWT/iTwin 角色/share/显式
  权限/本地组/签名 service token/OBO；一个数据集按阶段重启覆盖进程 env。
  本文只引用 sanitized status/reason 与计数；原始 harness/results/DB field
  notes 留在私有 canary archive（path withheld）。
- audited Hub tree 与 D7 canary 基线的 B4/B6 路由/authz/service-identity 代码
  无 diff；因此 D7 结论适用于 audited tree（Phase 5/6 之后，checkpoint/
  image/group/favorites 路由已有改动；本文按 Phase 5 单测/路由 + Phase 6
  四族 live 结果更新，不把 D7 canary 结果外推到这些新路由）。
- Phase 5 修复证据为私有 Hub 的单元测试 + Nest/supertest 路由测试（真实
  guard、service mock），当时没有 live-stack/e2e canary；image 聚合 DELETE
  的 DB 事务/顺序当时仅以 mock EntityManager 单测，错误码形状由真实
  `ErrorSanitizationFilter` 断言覆盖。**Phase 6 后注：** P6 已为
  checkpoint/image/group/favorites 增加隔离真实 HTTP canary，并在真实
  Postgres/Azurite 上 live 证明 image aggregate DELETE 的事务/顺序/blob
  删除；Phase 5 的“无 live”仍是当时历史事实。
- Phase 6 证据为隔离 `p1-p5-canary`：fresh Postgres/Redis/Azurite/Maildev、
  真实 JWT/ACL/签名 service token、真实 HTTP；只覆盖四族，**无 MS/BFF/
  browser/release**。本文只引用脱敏 status/count/行为结论；原始 harness/
  results/DB/storage 证据留在私有脱敏归档（路径不公开）。
- Phase 7 证据为 G-X6 isolated live canary：fresh Postgres/Redis/Azurite/
  Maildev、Hub source with fix、ordered migrations 59/59；真实 JWT/ACL；
  **53/53** checks（main 36 + supplemental 17）；targeted 8 suites/67、
  Hub 全量 203/1944；只覆盖 group-add，**无 MS/BFF/browser/release**；
  live 栈未碰、隔离栈已清理。concurrent first add 当时仍开放；sibling
  G-X7 后由 Phase 8 关闭。
- Phase 8 证据为 G-X7 isolated live canary：fresh Postgres/Redis/Azurite/
  Maildev、Hub source with fix、ordered migrations 59/59；真实 JWT/ACL；
  **43/43** checks；targeted 5 suites/49、Hub 全量 206/1980；只覆盖
  direct-member re-add/facade，**无 MS/BFF/browser/release**；live 栈未碰、
  隔离栈已清理。residual unattributable 23505/multiple alias rows one
  restored/historic email not backfilled/owner legacy alias missed/
  group-add concurrency/422 status 仍开放（Phase 8 时点私有 backlog 5；
  Phase 14 当前 backlog 1（group））。
- Phase 9 证据为 B4 C1 isolated action+write canary：fresh Postgres/Redis/
  Azurite/Maildev、ordered migrations 59/59、Hub Phase 8 merged、
  `E2E_AUTO_INIT=true` test initializer only、checkpoint generation off；
  真实 JWT/ACL/share/service tokens；5 条代表 action routes 上 **25/25**
  action + **42/42** legacy+write；4/50 full-success 2xx + 1/50
  version.write auth-only 404 = **5/50 exercised**；DB/audit 计数见 §8.3；
  Phase 9 时无 C2/C3/C4；无 MS/BFF/browser/release；live 栈未碰、隔离栈
  已清理；Phase 9 时 no code changes（tests 206/1980）。
- Phase 10 证据为 B6 C4 isolated service-token canary：fresh Postgres/
  Redis/Azurite/Maildev、ordered migrations 59/59、真实 JWT/ACL/service
  clients、TTL=300（valid 300–900；TTL=1 invalid，未使用）；先修复
  `ServiceAuthGuard` 在 `allowBearerServiceToken:true` 路由的 Bearer+
  header 歧义（401 `conflicting_service_credentials`，不进入 handler/
  principal，不写 token/query guard 日志；单凭证/非 opt-in 不变）；
  C4 **36/36** service-token 负例/边界（valid MS read 200、wrong scope
  403、wrong service 401、shared-key fallback 401、user-only route 401、
  disable/re-enable、rotate、单 header/Bearer、双凭证/malformed/empty
  Bearer conflict、query sentinel、expiry 306.322s > TTL=300 401、fresh
  token 恢复；clients final both enabled；checkpoint job side effect 0；
  token/secret log hits 0）。C4 只是采样，不是完整 C4/C2/C3；无 MS/BFF/
  browser/release；live 栈未碰、隔离栈已清理；Phase 10 时点 tests
  **206/1990**；Phase 11 时点 **207/2016**；Phase 12 时点 **209/2064**；
  Phase 13 时点 **214/2111**；Phase 14 当前 **214/2123**。residual：
  generic pino access log 仍输出 originalUrl/query（pre-existing；测试无
  token 泄露）。
- Phase 11 证据为 image/favorites isolated live hygiene：fresh isolated
  stack、migrations 59/59、真实 Postgres/Azurite/JWT/ACL；per-image iTwin
  DELETE blob cleanup **23/23**；5 条 favorites write 的 `UuidParamGuard`
  400 与 `addToFavorites` 23505→204 **26/26**；live 总计 **49/49**（Task A
  23 + Task B 26）；targeted 9 suites/165；Phase 11 时点 tests
  **207/2016**。只覆盖该 per-image DELETE 与 5 条 favorites write，不是
  完整 image/favorites/C2/C3 矩阵；无 MS/BFF/browser/release；live 栈
  未碰、隔离栈已清理。残余见 §4 Phase 11/12 residuals 与 §3.6/§3.7。
- Phase 12 证据为 systemic guard-side UUID isolated live：fresh stack、
  migrations 59/59、真实 JWT/ACL/service clients；shared loose-UUID helper；
  ResourceAccessGuard itwin/iModel/repository、SystemAgentOrResourceGuard
  branch 3、ActionAccessGuard action+dual action mode、signed service
  branch 1；legacy malformed iModel 400/nonexistent 404/existing 200、
  malformed iTwin 400/valid nonexistent 403（RBAC-before-404 decision）、
  malformed repository 400/nonexistent 404；action 7/7；signed service
  malformed 400/valid 200/scope 403/pin 401；guard-covered 0 UUID SQL/
  22P02/QueryFailed；token/secret logs 0。**service iTwin/repository 无
  live data-plane route（unit/synthetic only；N/A live）**；Phase 12 时点
  tests **209/2064**；briefcaseId/resourceId 500 由 Phase 13 关闭。
- Phase 13 证据为 malformed briefcase/resource/facade ID isolated live：
  fresh stack、migrations 59/59、legacy auth mode；briefcase UUID-only
  GET/PATCH/keep-alive/release/sync malformed→400；DELETE 保留 all-digit
  pool-number 与 UUID；numeric locks briefcaseId 语义不动；resourceId 与
  8 条 facade repositoryId routes 400；**57/57** probes/checks；fixed-route
  malformed 400；valid/nonexistent 200/404/204；numeric pool DELETE 204；
  release state mutation；facade 8/8 400；fixed-route UUID SQL/invalid-UUID/
  QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；
  Phase 13 时点 tests **214/2111**。**该 surface 无当前 residual 500；
  仅 legacy auth mode，不宣称 action-mode。**
- Phase 14 证据为 image storage hardening isolated live：fresh stack、
  migrations 59/59、legacy auth mode；lowercase iTwin UUID keyspace；
  aggregate DELETE per-row storagePath + canonical prefix sweep before DB
  txn；trailing-slash handler-level 404；**35/35** checks：mixed-case
  upload→200 canonical lowercase DB path、lowercase prefix 1/uppercase 0；
  GET 200；aggregate DELETE lowercase 204 typed/scalar/lower/upper 0；
  historical mixed-case row→204 row/mixed/lower 0；trailing slash 404
  row+blob retained、normal 204/0/0；NULL/blank 204；missing blob 204；
  traversal 500 fail-closed retained then recovered；Azurite stop 500 DB
  intact/restart 204/0/0；final rows 0/itwins blobs 0/uppercase orphans 0；
  invalid UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、
  live hashes 未变；tests **214/2123**；backlog 1（group soft-delete/
  direct-member default viewer）；narrow uppercase orphan caveat 保留。
- Phase 15 证据为 B6 C3 briefcase owner-route enforce/shadow isolated
  live：fresh stack、migrations 59/59、`E2E_AUTO_INIT` test initializer、
  真实 service token + OBO；同一 DB 先 enforce 后 shadow 重启。enforce
  **6/6 distinct briefcase owner routes、43/43 checks**；shadow **23/23**
  仅记录 known residual behavior；DB owner=editor1、actorType=
  `user_via_service`、actorUserId=3、actorServiceName=
  `service:modeling-server`；releases inactive、deletes soft-deleted 且带
  actor fields；audit 仅 `briefcase.create`（4）/acquire（4），**无
  update/release/delete rows**；OBO no-body create 实际 201 owner 是未满足
  401 预期；invalid-UUID SQL/QueryFailed/22P02 0；token/secret logs 0；
  隔离栈清理、live hashes 未变；tests **214/2123**（no code changes）；
  combined B6 live **9/19 composed**；C3 locks/changeset/NV 未跑。
- Phase 16 证据为 B6 C3 lock owner-route enforce/shadow isolated live：
  fresh stack、migrations 59/59、`E2E_AUTO_INIT` test initializer、真实
  service token + OBO；先修复 `POST /locks` signed-service + other-user OBO
  ownership blocker（effective requester + P0-B2 owner check；other-user/
  missing identity 403 no row；numeric pool IDs 保留）。enforce **8/8
  distinct lock routes、62/62 checks**；DB 9 lock rows 全 owner userId=3；
  shadow **24/24 observations** 全部 service-only/other-user/cross fail
  closed 403（residual observations，不是 passes）；`write_audit_events`
  仅 `briefcase.acquire` ×8，**无 lock audit actions**；initial harness
  undefined lock-ID bug 的 500/invalid-UUID SQL 已披露，final clean logs 0；
  invalid-UUID/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live
  hashes 未变；tests **215/2133**；combined B6 live **16/19 composed**；
  C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups。
- Phase 17 证据为 changeset owner-route 与 `/file` isolated live：fresh
  stack、migrations 59/59、`E2E_AUTO_INIT` test initializer、真实 service
  token + OBO；修复 changeset create/file/complete/locks-release 缺少
  owner assertion（effective requester + ownership via briefcase owner；
  other-user/service-only/missing identity 403；missing briefcase 404；
  duplicate 409；second root/missing/non-head parent 422 不变）。**`/file`
  functional fix：** 不再写 immutable filePath/fileName/fileSize/state；
  owner different legacy fileName 201 existing path；fileSize mismatch 409
  `ChangesetFileSizeMismatch`；missing filePath 409
  `ChangesetFileDescriptorMissing`；sealed 409 `ChangesetAlreadySealed`
  （registry 注册，production nested error.code 已测）。enforce **29/29**；
  shadow **24/24 observations**（service-only create/file/complete/
  locks-release 403；owner OBO file/complete/create/release 403 in shadow；
  owner JWT succeeds；residual observations，不是 passes）；DB 15
  changesets（4 fileUploaded）；audit 仅 acquire ×1 + changeset.create
  （14 user_jwt + 1 user_via_service），**无 file/complete/locks-release
  audit rows；lock audit gap 仍在**；invalid-UUID/22P02/QueryFailed/
  append-only 0；token/secret logs 0；隔离栈清理、live hashes 未变；tests
  **217/2174**；combined B6 live **19/19 composed**；C3 NV/extended-data/
  groups 仍 user-only/unrun。
- Phase 18 证据为 B4 C2 deny-side/guard-allow isolated action+write
  canary：`AUTHZ_ACTION_METADATA=action`、`AUTHZ_WRITE_SEMANTICS=write`、
  `AUTHZ_ENFORCE=off`、attribution shadow、真实 JWT/ACL；50 条固定
  `@RequireAction` 路由机械提取自 PEP route-metadata test。Viewer JWT 403
  `Forbidden`/`insufficient_permission` **50/50**；outsider JWT 同
  **50/50**；admin/owner JWT non-403 **50/50**（guard-allow only）。Admin
  status：18×422、18×404（ChangesetNotFound 6、generic 6、
  BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、
  2×201、2×200、2×400；12 admin 2xx 是 guard-allow observations，不是
  business success。分类 **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；
  100 expected action-deny log lines、0 resolver errors；invalid-UUID/
  22P02/QueryFailed/append-only 0；token/secret logs 0；隔离栈清理、live
  hashes 未变；tests **217/2174**；B4 full-success 4/50、exercised 5/50、
  B4U 30/50 不变；C2 deny-side 50/50、admin guard-allow 50/50；B6 19/19
  composed 不变；backlog 3。
- 公共文档不含私有源码路径/文件名、token、密钥、宿主绝对路径或 canary
  归档路径。

### 8.3 现有证据计数（含 Phase 5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/21/22/23 增量）

| 证据 | 计数 |
|---|---|
| 公共 mutation handler / 唯一路径 | **100 / 100**（Phase 4 快照 98/97） |
| `@RequireAction` / 无 action | **50 / 50**（Phase 4 无 action 48） |
| B4 route-metadata gate | 50/50 action 路由精确固定 |
| B4 运行时 guard 单测 | 30/50 路由（覆盖全部 13 条 doc.manage） |
| B4 full-success live 路由 canary | **50/50 2xx（composed）**（Phase9 4 + Phase19 NV 3 + Phase20 **12 真实新增 doc.write** + Phase21 **8 真实新增** + Phase22 12 doc.manage + Phase23 **10 新 doc.write** + Phase24 checkpoint PUT 200 scheduled；deduplicated，见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）；**exercised 50/50**；Phase24 只证明 Hub 调度写成功，**无 worker/真实 checkpoint 字节/readback/NV 打开**；B4U 30/50；**full C2 仍未完成**（无 50-route 全量 business allow/deny）；composed |
| B4 C2 deny-side（P18） | viewer/outsider JWT 403 `insufficient_permission` **50/50**；分类 50 PASS/0 DEVIATION/0 FAIL/0 N/A；100 expected action-deny log lines、0 resolver errors |
| B4 C2 admin guard-allow（P18） | admin/owner JWT non-403 **50/50**；18×422、18×404（ChangesetNotFound 6、generic 6、BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、2×201、2×200、2×400；12 admin 2xx 是 guard outcomes，不是 business success |
| Hub focused unit（D7 归档） | 11 suites / 162 tests |
| Service-token 负例（D7 归档） | 3 suites / 31 tests |
| MS transport 单测（D7 归档） | 5 files / 203 tests |
| 公共 web 分享/i18n（D7 归档） | 3 files / 49 tests |
| B6 live service+OBO 公开写路由 | **19/19 composed**（briefcase 6 enforce + lock 8 enforce + 5 changeset handlers enforce）；不是单次运行；checkpoint service 非 OBO 404 不计入；C3 NV/extended-data/groups 仍 user-only/unrun |
| B6 service-enabled mutation | 27 handler（22 公开 + 5 internal；公开 **22/22 注册可达**；Phase 4 为 21/22） |
| 官方 scoped 路由对账 | 67 条 = **49 精确 method+path + 0 变体 + 18 未实现**（storage 17 + accept 1）；method+path 49/67；语义不宣称全覆盖（image/group 缺口） |
| Hub SDK/本地扩展列表 | 48（Phase 4 为 49；移除重复 checkpoint handler；与官方语义重叠，不可与 100 相加） |
| Phase 5 Hub 全量单测（历史） | **200 suites / 1908 tests passed**；build/lint clean |
| Phase 5 路由测试（历史） | 真实 guard + Nest/supertest，service mock；无 live-stack/e2e canary |
| Phase 5 image DB 证据边界（历史） | storage-prefix-before-DB 顺序与 DB 事务当时仅 mock EntityManager；已被 Phase 6 P6 真实 DB/Azurite 证明超越 |
| Phase 5 route-hygiene residuals（历史） | Phase 5 时点：favorites `PUT` 仅串行幂等、无 `ParseUUIDPipe`；image prefix raw UUID 大小写 orphan；`GET /itwins/{id}/image` 缺失 iTwin 改 coded `iTwinNotFound`（404 status 不变）。favorites UUID/并发部分已由 Phase 11 关闭；image prefix 大小写已由 Phase 14 关闭 |
| **Phase 6 Hub 全量单测（历史）** | **200 suites / 1914 tests passed**；build/lint clean |
| **Phase 6 isolated live canary（P6）** | checkpoint/image/group/favorites 四族；fresh Postgres/Azurite；真实 JWT/ACL/service token；无 MS/BFF/browser/release；**不是完整矩阵/生产 canary** |
| **Phase 6 upload sanitizer 修复** | `InputSanitizationPipe` 保留 Buffer/ArrayBuffer/views/Date/readable streams；pipe spec **33/33**；pipe+image upload/delete **4 suites/58 tests**；只 live 了 iTwin image upload，树内其余 3 个 `@UploadedFile` 路由未 live |
| **Phase 6 image live proof** | multipart PUT 200；aggregate DELETE 204（typed+scalar 清零、prefix 0、`deleted 2/2`）；repeat 404；scalar-only 204 后 404；per-image row 0 但 1 blob（P6 时点 debt；P11 已修复）；事务/顺序/blob 已真实 DB/Azurite 证明 |
| **Phase 6 group live proof** | DELETE 204；GET/repeat 404；cross-iTwin 404 且 group B 200；cache evicted；direct user-member 仍产生 viewer 200；Phase 6 当时 G-X6 addGroupMember 500 开放（Phase 7 closed，见下） |
| **Phase 6 favorites live proof** | editor/viewer 204；repeat PUT 204 一条；POST alias 204；outsider 403；DB 每用户一行；P6 时点并发/`ParseUUIDPipe` 残余未变；P11 已修复 favorites 五条写与 23505 |
| **Phase 6 checkpoint live probe** | admin 404 handler-reached；outsider 403；key 403；signed service 404；checkpoint-worker 401 deviation；无 successful write；非 OBO 不计入 7/19 |
| **Phase 7 Hub 全量单测（历史）** | **203 suites / 1944 tests passed**；build/lint clean |
| **Phase 7 G-X6 targeted tests** | **8 suites / 67 tests** |
| **Phase 7 G-X6 live canary（P7）** | isolated fresh Postgres/Redis/Azurite/Maildev；真实 JWT/ACL；**53/53**（main 36 + supplemental 17）；无 MS/BFF/browser/release；不是完整矩阵/生产 canary |
| **Phase 7 G-X6 closure** | existing direct editor + new group 201（not 500）、repeat 201 无重复；soft-deleted direct member reactivation 201（email preserved、roleIds empty、access 200、cache no old manage）；cross-iTwin/missing 404 无 mutation；outsider 403；HTTP 500 count 0；validation 400 无 mutation/cache change |
| **Phase 7 residuals** | concurrent first add 仍可 race 500（顺序 repeat 已幂等；并发未测）；sibling direct-member re-add paths 当时开放（G-X7；Phase 8 closed，见下）；group soft-delete/direct-viewer 残余不变 |
| **Phase 8/9 Hub 全量单测（历史，no code changes）** | **206 suites / 1980 tests passed**；build/lint clean |
| **Phase 8 G-X7 targeted tests** | **5 suites / 49 tests** |
| **Phase 8 G-X7 live canary（P8）** | isolated fresh Postgres/Redis/Azurite/Maildev；真实 JWT/ACL；**43/43**；无 MS/BFF/browser/release；不是完整矩阵/生产 canary |
| **Phase 8 G-X7 closure** | active duplicate/owner 409 无 write；case-normalized email + padded userId 409（one normalized row/0 untrimmed）；soft-delete uppercase email re-add 201（lowercase email、Viewer role、outbox 1、access 200/cache without old manage）；legacy alias canonicalized numeric；facade 409/201/403；V1–V8 422；parallel 201+409 one row；G-X6 smoke 201/201；HTTP 500s 0 |
| **Phase 8 residuals** | unattributable 23505 仍可 500；multiple historical soft-deleted alias rows 只恢复 one；historic emails 未 backfill；owner legacy alias keys 可能 missed；group-add concurrent first-add race 仍在；validation HTTP 422 不是 400（私有 backlog 5；G-X7 closed） |
| **Phase 9 B4 C1 live canary（P9）** | 5 条代表 action routes；**25/25** action + **42/42** legacy+write；**4/50 full-success 2xx + 1/50 version.write auth-only 404 = 5/50 exercised**；route catalog 50（4 changeset.push / 6 briefcase.write / 23 doc.write / 4 version.write / 13 doc.manage）；HTTP 500s 0；无 C2/C3/C4；无 MS/BFF/browser/release；不是完整矩阵/生产 canary |
| **Phase 9 DB/audit/OBO** | action-phase changesets 2→5、groups 0→3、denied 0、checkpoints 1、named versions 0、audit 0→16；legacy changesets 5→7、groups 3→5、denied 0、audit 16→16；briefcase fields only allowed callers；OBO admin/editor/writer 四动作 allow，viewer 仅 doc.read，outsider 403 `insufficient_permission` |
| **Phase 9 metadata/residuals** | `PATCH /imodels/{id}` 是 **doc.write**（不是 doc.manage）；doc.manage 在 `PATCH /imodels/{id}/changesets/{changesetId}` 实测；Phase 9 时 C1 only、C2/C3/C4 未跑；version.write 无成功写、signed service 仅 auth probe；Phase 9 时点 tests 206/1980（no code changes）；PEP 42、EXCEPTIONS 27、route totals 不变 |
| **Phase 10 Hub 全量单测（历史）** | **206 suites / 1990 tests passed**；build/lint clean；历史 1908/1914/1944/1980 保留 |
| **Phase 10 B6 C4 live canary（P10）** | TTL=300（valid 300–900；TTL=1 invalid，未使用）；service-token 负例/边界 **36/36**：valid MS read 200、wrong scope 403、wrong service 401 `service_not_allowed`、bad header + valid shared key 401 no fallback、user-only 401、disable/re-enable、rotate、单 header/Bearer internal claim auth accepted（handler 409 generation-disabled）、双凭证/malformed/empty Bearer 401 conflict、query-sentinel 401 query-free、expiry 306.322s > TTL=300 401 `token_rejected`/`verify_TokenExpiredError`、fresh token 恢复；clients final both enabled（MS v2/worker v1）；checkpoint job side effect 0；token/secret log hits 0；**只是 C4 采样，不是完整矩阵；不增加 B6 7/19** |
| **Phase 10 ServiceAuthGuard conflict fix（closed product gap）** | `allowBearerServiceToken:true` 路由同时收到 `X-Service-Token` + `Authorization: Bearer <service JWT>`：验证前 401 `conflicting_service_credentials`，不进入 handler/principal，不写 token/query guard 日志；单 header-only、单 Bearer-only 与非 opt-in legacy pairing 不变；C4 live 覆盖双凭证/malformed/empty Bearer/query sentinel；无新 open gap ID |
| **Phase 10 residual** | generic pino access log 仍输出 originalUrl/query（pre-existing；测试无 token 泄露）；C4 仅采样；C2/C3 未跑；owner-route/KMS 分别属 C3/C9 未完成；错误 alg 仍无 live 证据；无 MS/BFF/browser/release |
| **Phase 11 Hub 全量单测（历史）** | **207 suites / 2016 tests passed**；build/lint clean；targeted **9 suites / 165 tests**；历史 1908/1914/1944/1980/1990 保留 |
| **Phase 12 Hub 全量单测（历史）** | **209 suites / 2064 tests passed**；build/lint clean；历史 1908/1914/1944/1980/1990/2016 保留 |
| **Phase 13 Hub 全量单测（历史）** | **214 suites / 2111 tests passed**；build/lint clean；历史 1908/1914/1944/1980/1990/2016/2064 保留 |
| **Phase 14 Hub 全量单测（历史）** | **214 suites / 2123 tests passed**；build/lint clean；targeted **1 suite / 26 tests**；历史 1908/1914/1944/1980/1990/2016/2064/2111 保留 |
| **Phase 15 Hub 全量单测（历史）** | **214 suites / 2123 tests**；Phase 15 未新增/修改源码或测试；历史 1908/1914/1944/1980/1990/2016/2064/2111 保留 |
| **Phase 16 Hub 全量单测（历史）** | **215 suites / 2133 tests**；Phase 16 修复 `POST /locks` ownership blocker；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123 保留 |
| **Phase 17 Hub 全量单测（历史）** | **217 suites / 2174 tests**；Phase 17 changeset owner assertion/`/file` descriptor fix；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133 保留 |
| **Phase 18 Hub 全量单测（历史，no code changes）** | **217 suites / 2174 tests**；Phase 18 C2 deny-side/guard-allow；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133 保留 |
| **Phase 19 Hub 全量单测（历史）** | **219 suites / 2192 tests passed**；build/lint 0 errors；Phase 19 NV DELETE/B7 audit/source fixes；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133/2174 保留 |
| **Phase 20 Hub 全量单测（历史）** | **221 suites / 2212 tests passed**；build/lint 0 errors；Phase 20 extended-data/groups/cascade/source fixes；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133/2174/2192 保留 |
| **Phase 21 Hub 全量单测（历史）** | **221 suites / 2218 tests passed**；build/lint 0 errors；Phase 21 briefcase keep-alive/DELETE/source fixes；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133/2174/2192/2212 保留 |
| **Phase 22 Hub 全量单测（历史）** | **222 suites / 2222 tests passed**；build/lint 0 errors；Phase 22 permission malformed-ID fixes；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133/2174/2192/2212/2218 保留 |
| **Phase 23 Hub 全量单测（历史）** | **223 suites / 2235 tests passed**；build/lint 0 errors；Phase 23 lock/pool malformed-ID fixes；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133/2174/2192/2212/2218/2222 保留 |
| **Phase 24 Hub 单测（no code changes）** | **223 suites / 2235 tests**；Phase 24 checkpoint PUT 隔离 canary 未改源码/测试 |
| **Phase 25 Hub 全量单测（当前）** | **224 suites / 2239 tests passed**；build/lint 0 errors；G-H2 changesetCount sync（+1 suite/+4 tests）；历史 1908/1914/1944/1980/1990/2016/2064/2111/2123/2133/2174/2192/2212/2218/2222/2235 保留 |
| **Phase 13 briefcase/resource/facade ID（P13）** | legacy auth mode；briefcase UUID-only GET/PATCH/keep-alive/release/sync malformed→400；DELETE 保留 all-digit pool-number + UUID；numeric locks briefcaseId 语义不动；resourceId 与 8 条 facade repositoryId 400；**57/57** live；valid/nonexistent 200/404/204；numeric pool DELETE 204；release state mutation；fixed-route UUID SQL/invalid-UUID/QueryFailed/22P02 0；token/secret logs 0；**该 surface 无当前 residual 500；无完整 matrix/C2/C3** |
| **Phase 12 systemic guard UUID（P12）** | shared loose-UUID helper；ResourceAccessGuard itwin/iModel/repository、SystemAgentOrResourceGuard branch 3、ActionAccessGuard action+dual action mode、signed service branch 1；legacy malformed iModel 400 `iModelId must be a UUID`/nonexistent 404/existing 200、viewer 200/outsider 403；malformed iTwin 400 `id must be a UUID`/valid nonexistent 403（RBAC-before-404 decision）、editor/viewer 200/200/outsider 403；malformed repository 400/nonexistent 404；action 7/7 no resolver/observation；signed service malformed 400/valid 200/scope 403/pin 401；guard-covered 0 UUID SQL/22P02/QueryFailed；token/secret logs 0；**service iTwin/repository N/A live（unit/synthetic only）** |
| **Phase 11 image per-image cleanup（P11A）** | isolated fresh stack、migrations 59/59、真实 Postgres/Azurite；**23/23**：2 uploads → 删 row+blob、第二条 0/0；missing blob 204 row 删除；cross-iTwin 404 storage untouched；Azurite stop 500 row retained、restart retry 204；traversal fail-closed 500 row retained；aggregate DELETE 204 typed/scalar/blobs 0 |
| **Phase 11 favorites guard/23505（P11B）** | 5 条 favorites write 前 `UuidParamGuard`（loose UUID 8-4-4-4-12）；**26/26**：malformed/missing 400 `id must be a UUID` before auth/DB、0 DB mutation/0 invalid-uuid SQL；valid/repeat 204 一行；parallel PUT 204/204 一行无 500；POST alias/DELETE/deprecated aliases 204 行数正确；outsider 403 无行；`addToFavorites` 23505→204（仅该路径） |
| **Phase 14 image storage hardening（P14）** | lowercase iTwin UUID keyspace；aggregate DELETE per-row storagePath + canonical prefix sweep before DB txn；trailing-slash 404；**35/35** checks：mixed-case upload→200 canonical lowercase DB path、lowercase prefix 1/uppercase 0；GET 200；aggregate DELETE lowercase 204 typed/scalar/lower/upper 0；historical mixed-case row→204 row/mixed/lower 0；trailing slash 404 row+blob retained、normal 204/0/0；NULL/blank 204；missing blob 204；traversal 500 fail-closed retained then recovered；Azurite stop 500 DB intact/restart 204/0/0；final rows 0/itwins blobs 0/uppercase orphans 0；invalid UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；**narrow uppercase orphan caveat；无完整 image matrix/C2/C3** |
| **Phase 15 B6 C3 briefcase owner-route（P15）** | enforce **6/6 distinct routes、43/43 checks**；create/acquire/PATCH/keep-alive/release/DELETE owner/cross-OBO/service-only/viewer/malformed/missing 行为见 §3.2；DB owner=editor1、actorType=`user_via_service`、actorUserId=3、actorServiceName=`service:modeling-server`；releases inactive、deletes soft-deleted 且带 actor fields；**shadow 23/23 仅记录残余**（body-authoritative create、acquire/release 401、PATCH/keep-alive/DELETE 无 owner check 200/204/204）；**audit 仅 create（4）/acquire（4），无 update/release/delete rows**；OBO no-body create 实际 201 owner 是未满足 401 预期；combined B6 live **9/19 composed**；C3 locks/changeset/NV 未跑；invalid-UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变 |
| **Phase 15 residuals（历史，Phase 15 时点）** | shadow body-authoritative 未修复；PATCH/keep-alive/DELETE shadow 无 owner check；briefcase update/release/delete audit rows 缺失；OBO no-body create 201 owner 是未满足预期；C3 locks/changeset/NV 未跑；B6 9/19 是 composed，不是单次 run 或完成；backlog 1（group）；无完整 C2/C3、MS/BFF/browser/release、Gate/release/production |
| **Phase 16 B6 C3 lock owner-route（P16）** | 先修复 `POST /locks` signed-service + other-user OBO ownership blocker；enforce **8/8 distinct lock routes、62/62 checks**；POST /locks 201 owner、other OBO 403 no row、service-only/cross/viewer 403、missing service 401、missing briefcase 404、numeric pool 201；batch 201、release-chunk 200、PATCH lockId 200、release 201、release-all 204、DELETE 204；DB 9 rows 全 owner userId=3；shadow 24/24 observations 全 fail closed 403（residual observations，不是 passes）；**audit 仅 `briefcase.acquire` ×8，无 lock actions**；initial harness undefined lock-ID bug 已披露，final clean logs 0；combined B6 **16/19 composed**；C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups；tests 215/2133 |
| **Phase 16 residuals（历史，Phase 16 时点）** | briefcase shadow body-authoritative 与 PATCH/keep-alive/DELETE 无 owner check 仍开放；briefcase update/release/delete audit rows 与 lock audit actions 缺失；C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups 未跑；B6 16/19 是 composed，不是单次 run 或完整 C3/B6；backlog 2（group + lock audit-event gap）；无完整 C2/C3、MS/BFF/browser/release、Gate/release/production |
| **Phase 17 changeset owner-route/`/file`（P17）** | security blocker：changeset create/file/complete/locks-release 缺少 owner assertion；fix effective requester + ownership via briefcase owner；create 在 transaction/chain/audit 前检查；file/complete POST/PATCH/locks-release/generic PATCH state=fileUploaded 同一 assert；other-user/service-only/missing identity 403；missing briefcase 404；duplicate 409；second root/missing/non-head parent 422 不变。**`/file` functional fix：** immutable filePath/fileName/fileSize/state 不再更新；owner different legacy fileName 201 existing path；fileSize mismatch 409 `ChangesetFileSizeMismatch`；missing filePath 409 `ChangesetFileDescriptorMissing`；sealed 409 `ChangesetAlreadySealed`（registry 注册，production nested error.code 已测）。enforce 29/29；shadow 24/24 observations（residual，不是 passes）；DB 15 changesets（4 fileUploaded）；audit 仅 acquire ×1 + changeset.create（14 user_jwt + 1 user_via_service），无 file/complete/locks-release rows；B6 19/19 composed；C3 NV/extended-data/groups 仍 user-only/unrun；tests 217/2174 |
| **Phase 17 residuals（历史，Phase 17 时点）** | briefcase shadow body-authoritative 与 PATCH/keep-alive/DELETE 无 owner check 仍开放；lock audit actions 与 changeset file/complete/locks-release audit rows 缺失；C3 NV/extended-data/groups 仍 user-only/unrun；B6 19/19 是 composed，不是单次 run 或 B6 完成；backlog 3（group + lock audit-event gap + changeset file/complete/locks-release audit gap）；无完整 C2/C3、MS/BFF/browser/release、Gate/release/production |
| **Phase 18 B4 C2 deny-side/guard-allow（P18）** | isolated action+write canary（action+write、`AUTHZ_ENFORCE=off`、attribution shadow、真实 JWT/ACL）；50 固定 `@RequireAction` 路由机械提取；viewer JWT 403 `insufficient_permission` 50/50；outsider JWT 50/50；admin/owner JWT non-403 50/50（guard-allow only；18×422、18×404、8×204、2×201、2×200、2×400）；分类 50 PASS/0 DEVIATION/0 FAIL/0 N/A；100 expected action-deny log lines、0 resolver errors；invalid-UUID/22P02/QueryFailed/append-only 0；token/secret logs 0；隔离栈清理、live hashes 未变；tests 217/2174；B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；B6 19/19 composed 不变；backlog 3 |
| **Phase 18 residuals（历史，Phase 18 时点）** | C2 仅 deny-side/guard-allow 完成，full business allow/deny per-route 未跑；admin 2xx/400/404/422 是 guard outcomes，不是 business success；C1/P15/P16/P17 allow evidence 独立；action+write 仅 `AUTHZ_ENFORCE=off`、attribution shadow，无 service-token/OBO；B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；无 B4/B6/Gate 完成 |
| **Phase 19 NV DELETE 修复（P19）** | missing/soft-deleted DELETE → **404 `NamedVersionNotFound`**；顺序 204→404、并发 204+404；一个软删除行、一个 delete 审计事实；missing UUID 404 零审计；无 500 |
| **Phase 19 B7 write audit（P19）** | same-transaction `named_version.create/update/delete` + `changeset.complete`；PATCH/DELETE NV 与 generic PATCH changeset opt-in `WriteAttributionGuard`，默认 off/legacy；归因开启时缺审计基础设施对 NV/changeset create+complete/briefcase create+acquire fail-closed；**不是 WORM、不是全量高风险审计** |
| **Phase 19 19B canary（P19）** | 最终 SQL predicate 修复前：action+write **25/26**（checkpoint-worker 401 route-pin deviation，不是 pass）；legacy+write **24/24**；NV admin/editor **201/200/204**、viewer/outsider 403；checkpoint admin/editor 409 handler-reached、viewer/outsider 403、missing 404；**无成功 checkpoint write**；audit 24 行（nv.create 13、update 4、delete 4、changeset.complete 1、changeset.create 1、briefcase.acquire 1）；seq/prevHash 有效；missing DELETE 零审计；runtime numeric `actorSessionId` vs DB varchar canonicalization residual |
| **Phase 19 19C focused canary（P19）** | 最终 `deletedAt IS NULL`：顺序 DELETE 204→404、并发 204+404、无 500、各一个审计事实；missing UUID 404 零审计；generic PATCH `fileUploaded` 首/重复 200 且恰好一个 changeset.complete 事实；10 audit rows、seq/links 有效；HTTP 500/invalid-UUID SQL/QueryFailed/22P02/append-only 0；隔离栈清理、live hashes 未变 |
| **Phase 19 residuals（历史，Phase 19 时点）** | B4 7/50 2xx、8/50 exercised（composed；3 NV added；checkpoint auth-only；worker 401 不计入）、B4U 30/50；B6 19/19 composed 不变；NV/extended-data/groups 仍 user-only；checkpoint service 非 OBO、无成功写；full C2 business allow/deny 未跑；backlog **2**（group soft-delete/direct-member default viewer；lock/locks-release audit gap）；`/file` initiate 为 read/presign，不计入审计 gap；仍缺 briefcase update/keep-alive/release/delete audit rows；B7 不是 WORM |
| **Phase 20 source fixes（P20）** | 修复 flat/nested group DELETE、extended-data DELETE 的静默 204：missing/deleted -> coded `ChangesetGroupNotFound` / `ChangesetExtendedDataNotFound`；parent changeset -> `ChangesetNotFound`；group member add 先验 changeset 避免 FK 500；remove absent member idempotent 204、duplicate 409；malformed NV `versionId` GET/PATCH/DELETE 400；移除 group-member `changesetId` 错误 ParseUUIDPipe（官方 40-hex 可用）；changeset DELETE 同事务清理 ext/legacy group/v2 membership 并重算 v2 count；child delete 接受 soft-deleted parent，adds 要求 active parent；`softDelete` affected=0 映射 404，顺序第二次/并发败者不再 204 |
| **Phase 20 20C full matrix（P20）** | 最终 route source：action+write **119/119**、legacy+write **119/119**、normalized mode differences 0；16 routes = NV 3 reference + extended-data 6 + groups 7；admin/editor business 2xx all、viewer/outsider 403 all；missing/malformed/invalid/duplicate 4xx 或预期 idempotent 204、零 DB/audit mutation；duplicate member 409；HTTP 500 0；DB delta 32 allow changed、denied/4xx unchanged；focused **34/34** |
| **Phase 20 20D cascade/stale-child（P20）** | changeset DELETE 204；C soft-deleted、C2 active；C ext/legacy group/v2 membership 消失；group changesetCount 2→1；collection GET 无 C；audit unchanged/chain valid；stale ext 204→404、v2 member 204→idempotent 204、nested group 204→404；13-route regression **52/52**；无 500 |
| **Phase 20 20E delete-concurrency（P20）** | 最终源码：顺序 DELETE **204 然后 404 `ChangesetNotFound`**；并发 DELETE **204 + 404**；parent 只软删除一次；ext/legacy/member 0、group count 0；audit 6 行不变/链有效；HTTP 500/SQL 异常 0 |
| **Phase 20 residuals（历史，Phase 20 时点；计数已更正）** | B4 **19/50 2xx、20/50 exercised**（composed；**12 真实新增 doc.write**；13-list 的 `nestedCreate` 是 Phase9 已计，见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、B4U 30/50；C3 **13/13 user-only 子集 live-covered**（20C 16-route 含 NV 3 reference；ext 6 + groups 7 = 13 doc.write）；B6 19/19 composed 不变；ext/groups 仍 user-only、no service/OBO；checkpoint 无成功写；ext/group audit delta 0、无 ext/group audit actions；cross-user ext/group 写为 document-scoped、无 per-user ownership contract（owner/ARB 问题，不是 defect）；concurrent group-member FK/count race 未复现/未关闭；lock/locks-release audit 仍 open；AIRR Proposed；tests 221/2212；backlog 2；Gate 不变 |
| **Phase 21 source fixes/contract（P21）** | missing/soft-deleted briefcase `POST /briefcases/:id/keep-alive` 与 `DELETE /briefcases/:id` 由静默 204 改为 coded **404 `BriefcaseNotFound`**；`updateLastUsed`/`remove` active-only（`deletedAt IS NULL`）且 affected=0 → 404；DELETE 先检查 missing 再 cascade；repeat/concurrent DELETE 204+404；numeric pool miss coded 404；`POST /changesets/:id/file` OpenAPI annotation **200→201**（wire 已 201，无 runtime 变化） |
| **Phase 21 21B matrix（P21）** | 最终 keep-alive predicate 前源码；action+write **75/75**、legacy+write **75/75**；9 routes = 6 briefcase.write + 3 changeset.push（file/complete POST/complete PATCH）；admin/editor 2xx all、viewer/outsider 403 all；missing/malformed/invalid coded 4xx、deny/4xx 零 DB/audit mutation；B4 19/50、20/50 → **27/50 2xx、28/50 exercised**（composed；**真实新增 8** = 5 briefcase.write + 3 changeset.push；9-list 的 `PATCH /briefcases/:briefcaseId` 是 Phase9 已计，见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、B4U 30/50；file presign 201、complete POST 201/PATCH 200/repeat PATCH 200、目标 fileUploaded、每个一个 changeset.complete fact；cross-user action+write 均 403，legacy briefcase update/keep-alive/delete 200/204/204（document-scoped ownerScope），release/file/complete 403（contract note） |
| **Phase 21 21C focused（P21）** | 最终源码 **51/51**；soft-deleted keep-alive editor1/admin/editor2/repeat 均 **404 `BriefcaseNotFound`**，`lastUsedAt` 在 keep-alive 尝试间不变；numeric pool 999999 DELETE **404**、valid pool 204、repeat 404；active keep-alive 204 推进 lastUsedAt；concurrent DELETE 204+404；9-route regression 9/9；无 500 |
| **Phase 21 residuals（历史，Phase 21 时点；计数已更正）** | B4 **27/50 2xx、28/50 exercised**（composed）、B4U 30/50；full C2 未完成；B6 19/19 composed 不变；checkpoint 无成功写；audit 每 mode 18 行（briefcase.create 8、acquire 2、changeset.create 4、changeset.complete 4），链有效；briefcase update/keep-alive/release/delete 与 file 无 audit；B7 不是 WORM；DELETE 经 @UpdateDateColumn 推进 lastUsedAt（semantics caveat，不是 defect，除非 owner 要求删除时冻结）；cross-user legacy document-scoped ownerScope contract note；tests 221/2218；backlog 2；Gate 不变 |
| **Phase 22 source fixes/22C（P22）** | 22B 在第二个 500 停止；22C 在修复后完成。malformed permission-template id（GET/PATCH/DELETE `/imodels/:id/permissions/templates/:permissionId`）与 malformed user-permission id（PATCH `/imodels/:id/permissions/users/:permissionId`）经 ParseUUIDPipe **400**，不再 500；valid missing **404**。behavior：clone/fork 201；flag-off history copy 501 documented；changeset DELETE leaf 204、parent with child 409、missing/malformed 404/400；permission invalid body 422；cross-user editor2 document-scoped 2xx（no per-user owner contract asserted）。 |
| **Phase 22 22C matrix（P22）** | action+write **108/108**、legacy+write **108/108**、normalized differences **0**；all **12/12 remaining doc.manage** qualified（changeset delete、iModel delete、clone、fork、role/user permission updates、permission template create/update/delete、grant、user permission update/revoke；跳过 Phase9 的 changeset PATCH，无第三处重复）；HTTP 500/SQL 异常 0；隔离栈清理、live hashes 未变。 |
| **Phase 22 B4/audit（P22）** | 真实累计 **39/50 2xx、40/50 exercised**（Phase21 27/28 + 12 doc.manage；deduplicated）；B4U **30/50**（Phase22 不增加 B4U；不采用 42/50）；剩余 **10/50 全部 doc.write** 未 qualified；checkpoint PUT auth-only；audit 每 mode **11 行**（briefcase.create 4、changeset.create 6、changeset.complete 1），链有效；无 broad audit claim；B6 19/19 composed 不变；backlog 2；Gate 不变 |
| **Phase 22 residuals（历史，Phase 22 时点）** | 39/40 是去重 composed 计数，不是 50 条全部成功；10 doc.write 未 qualified；checkpoint auth-only；B7 不是 WORM；briefcase update/keep-alive/release/delete 与 file 无 audit；lock/locks-release audit 仍 open；B6 19/19 不变；tests 222/2222；backlog 2；Gate 不变 |
| **Phase 23 source fixes（P23）** | malformed `lockId` GET/PATCH/release/DELETE 经 ParseUUIDPipe 400；CreateLockDto numeric-string validation、GET/release-all pool ParseIntPipe、service positive-int4 range check（verifyBriefcase/assertBriefcaseOwnership）；malformed path 400、body shape 422、out-of-range 3,000,000,000/2,147,483,648/0 400、valid int4 max 404、无 integer SQL errors；legacy `POST /locks/batch` 与 `/locks/:id/release` annotation 200→201（无 runtime change） |
| **Phase 23 23C/23D（P23）** | 23B 停在 malformed pool 500；23C（最终 route source、range fix 前）action+write **96/96**、legacy **96/96**、normalized diff 0、all **10/10** remaining doc.write；23D（range-fix 后）action+write **40/40**、legacy **40/40**、out-of-range pool 400/no mutation、valid pools work、9-route regression quick checks pass；无 full 50-route rerun |
| **Phase 23 B4/audit（P23）** | B4 **49/50 2xx、50/50 exercised**（Phase22 39/40 + 10 new doc.write；B4U 30/50）；只有 checkpoint PUT auth-only 404/409，不是 2xx；full C2 未完成；audit 每 mode **16 行**（briefcase.create 14、changeset.create 2），链有效；cross-user lock 403、iModel PATCH cross-user 200 document-scoped；tests 223/2235；B6 19/19 composed 不变；backlog 2；Gate 不变 |
| **Phase 23 residuals（历史，Phase 23 时点）** | 49/50 2xx、50/50 exercised 是 composed；checkpoint auth-only；full C2 未完成；body pool `-1`/`"not-a-number"` 为 422、valid int4 max 404（coded 4xx deviations，不是 500）；B7 不是 WORM；lock/locks-release audit 仍 open；B6 19/19 不变；tests 223/2235；backlog 2；Gate 不变 |
| **Phase 24 checkpoint PUT canary（P24）** | 隔离 `p1-p24-canary` fresh PG/Redis/Azurite/Maildev + ordered migrations 59/59；action+write + `CHECKPOINT_GENERATION_ENABLED=true`；真实 API seed（iTwin/iModel/briefcase/sealed changeset index1/NV）。admin/editor PUT **200 `state=scheduled`**、重复 PUT 200 同 id 不新增行；GET 409 `CheckpointNotReady` + `Retry-After: 30`/binding 0；viewer/outsider 403、missing 404、malformed 400、anonymous 401；signed modeling-server 200 复用；checkpoint-worker **401 route-pin deviation**（不计 pass）。DB 断言 **20/20**（checkpoint scheduled、job dispatched/attempt0/lease null、binding 0、audit delta 0=B7 gap、无 successful/字节/blob）。 |
| **Phase 24 B4/audit（P24）** | B4 **49/50→50/50 full-success 2xx、50/50 exercised（composed）**；B4U 30/50 不变；B6 19/19 composed 不变；checkpoint PUT 无 B7 audit row、checkpoint-worker 401 deviation、`CheckpointNotReady` 公开 envelope 仍为通用 `Conflict`；**无 worker/真实字节/readback/NV 打开；full C2 未跑**；Gate 不变；源码未改 |
| **Phase 28 B4 full C2（2026-11-30 final run）** | 当前 HEAD + 未提交 metrics diff；单隔离栈 `p1-c2-canary`、G1–G8 分组顺序、单一 50-route 聚合：admin **50/50** 2xx、editor **50/50** 2xx、viewer **50/50** 403、outsider **50/50** 403、guardAllow 50/50（另记）、denyMutation unchanged、missing/duplicates/deviations 0；#38 admin+editor **200 scheduled**（1 checkpoint/1 dispatched job/0 binding/无字节，owner scoped）；断言 40/40、cleanup 11/11、deny 日志 100、secret/path scan 0；**B4U 30/50、B4 activation/B6/Gate 未宣称**；service/OBO/legacy 未跑；B7 gaps 保留；最终 run `c2-20261130015433-66efbc13`（此前 4 次中断均为 harness 问题，不计产品） |
| **Phase 25 G-H2（P25，非 B4/B6）** | Hub 全量单测 **224/2239**（+1 suite/+4 tests）；`changesetCount` 在 complete/remove 后行锁重算并清缓存；隔离 canary 预热 0→complete 后缓存失效、1→重复 complete 1→2→删尾 1→单 changeset 删到 0、waitingForFile 不计；DB 15/15；backfill 8/8；A5c 删除剩余 changeset 409 是既有 history-hole guard 语义；详见 [P1-STATUS §42](./P1-STATUS-2026-11-25.md) |
| **Phase 11 residuals（Phase 14 后更新）** | 系统性 guard-before-pipe UUID 已由 Phase 12 关闭；briefcaseId/resourceId/facade repositoryId 500 已由 Phase 13 关闭；image prefix casing 与 aggregate DELETE trailing slash 已由 Phase 14 关闭；group soft-delete/direct-member default-viewer；23505 SQLSTATE-only；uppercase orphan narrow caveat；C2/C3、完整 image/favorites matrix、MS/BFF/browser/release 未完成 |
| **Phase 12 residuals（Phase 14 后更新）** | malformed `changesetId`→404 handled；briefcaseId/resourceId/facade repositoryId 500 由 Phase 13 关闭；其他 IDs handler/service-validated；valid nonexistent iTwin 403（RBAC-before-404 decision）；service iTwin/repository N/A live；image prefix/trailing slash 由 Phase 14 关闭；group/23505 仍开放 |
| **Phase 13 residuals（Phase 14 后更新）** | image prefix casing 与 aggregate DELETE trailing slash 已由 Phase 14 关闭；group soft-delete/direct-member default viewer、23505 SQLSTATE-only、uppercase orphan narrow caveat 仍开放；no full briefcase/resource/facade matrix、C2/C3、B4/B6 completion；private backlog open count **1**（group） |
| 例外目录 | **42** 条（已对齐；`EXCEPTIONS.md` 仍 27 条） |

---

## 9. 决策包结论

本审计把 B4/B6 的残余从“bounded 路由集/部分 owner-route”精确到逐路由矩阵。
Phase 5（2026-11-28）完成了**路由卫生**收口：公共 checkpoint 单一权威
（G-X1 关闭）、3 条官方 path/method 补齐（G-X4 路径/方法部分关闭）、PEP 42
对齐；当前计数为 **100/100 公开 mutation、50 action、50 无 action、22/22
公开 service 注册可达、官方 49 精确 + 0 变体 + 18 缺失**。Phase 6 在同一
四族增加了**隔离真实 HTTP canary（P6）**：checkpoint PUT 的 auth probe
（admin 404 handler-reached、outsider 403、signed service 404；无成功写；
checkpoint-worker 401 deviation）、image multipart upload/aggregate DELETE
（真实 Postgres/Azurite；typed+scalar 清零、blob 0、repeat 404）、group
DELETE（204/404/cross-iTwin 404/cache eviction；direct member viewer 200）、
favorites PUT（editor/viewer 204、repeat 204 一条、POST alias 204、outsider
403）。image upload 还修复了 `InputSanitizationPipe` 破坏 multer Buffer 的
pre-existing 500；Phase 6 历史 Hub 全量 **200/1914**。

Phase 7 关闭 G-X6（group-add duplicate 500）：隔离 fresh stack 上 **53/53**
（main 36 + supplemental 17）；existing direct editor + new group 201（repeat
201 无重复）、soft-deleted direct member reactivation 201（stored email
preserved、roleIds empty、access 200、cache old manage cleared）、cross-iTwin/
missing 404 无 mutation、outsider 403、HTTP 500 count 0、validation 400 无
mutation/cache change；targeted 8 suites/67；Phase 7 历史 Hub 全量
**203/1944**。

Phase 8 关闭 G-X7（sibling direct-member re-add 500）：isolated fresh stack
上 **43/43**；active duplicate/owner 409 无 write；soft-delete uppercase
email re-add 201（lowercase email、Viewer role、outbox 1、access 200/cache
without old manage）；legacy email-keyed alias canonicalized numeric；facade
409/201/403；V1–V8 422；parallel first adds 201+409 one row；G-X6 smoke
201/201；HTTP 500s 0；targeted 5 suites/49；Phase 8 时点 Hub 全量
**206/1980**（Phase 9 同值，no code changes；Phase 10 时点 1990；Phase 11
时点 2016；Phase 12 时点 2064；Phase 13 时点 2111；Phase 14 当前
**214/2123**）。

Phase 9 完成 B4 C1（5 条代表 action routes）：**25/25** action、**42/42**
legacy+write；B4 live full-success **4/50**（changeset create、briefcase
PATCH、changeset group、changeset PATCH），exercised **5/50**（第 5 条
version.write checkpoint 仅 auth-reached 404，无成功写）。OBO：admin/editor/
writer 四动作 allow，viewer 仅 doc.read，outsider 403；DB/audit 计数见
§8.3。元数据更正：`PATCH /imodels/{id}` 是 **doc.write**（不是 doc.manage）；
doc.manage 在 `PATCH /imodels/{id}/changesets/{changesetId}` 实测。Phase 9
时 C2/C3/C4 未跑。

Phase 10 采样 B6 C4 service-token 负例并先修复 `ServiceAuthGuard` 的
Bearer+header 歧义：opted-in 路由同时收到 `X-Service-Token` 与
`Authorization: Bearer <service JWT>` 现返回 401
`conflicting_service_credentials`（不进入 handler/principal，不写
token/query guard 日志；单凭证与非 opt-in pairing 不变）。隔离栈 **36/36**
checks：valid MS read 200、wrong scope 403、wrong service 401、shared-key
fallback 401、user-only route 401、disable/re-enable、rotate、单 header/
Bearer、双凭证/malformed/empty Bearer conflict、query sentinel、expiry
306.322s > TTL=300 401、fresh token 恢复；clients final both enabled；
checkpoint job side effect 0；token/secret log hits 0。C4 只是采样，不是
完整 C4/C2/C3 矩阵；B4 4/50、5/50、B4U 30/50、B6 7/19 均不变；Phase 10
时点 tests **206/1990**。generic pino access log 仍输出 originalUrl/query
（pre-existing residual；测试无 token 泄露）。

Phase 11 关闭 per-image iTwin DELETE 的 blob 债务并修 favorites 写卫生：
per-image 23/23（2 uploads → 删 row+blob、第二条 0/0、missing blob 204、
cross-iTwin 404 不触 storage、Azurite stop 500 row retained/restart 204、
traversal fail-closed 500 row retained、aggregate DELETE 204 typed/scalar/
blobs 0）；favorites 26/26（5 条 malformed/missing UUID 在 auth/DB 前 400、
valid/repeat 204 一行、parallel PUT 204/204 一行、POST alias/DELETE/
deprecated aliases 204、outsider 403 无行；`addToFavorites` 23505→204）。
live 49/49（Task A 23 + Task B 26）；targeted 9 suites/165；Phase 11
时点 tests **207/2016**；B4/B6 counts 不变。C4 仍只是采样；C2/C3 未跑；
完整 image/favorites matrix 未跑。

Phase 12 加系统性 guard-side UUID 校验：shared loose-UUID helper；
ResourceAccessGuard 对 itwin/iModel/repository、SystemAgentOrResourceGuard
branch 3、ActionAccessGuard action+dual action mode、signed service
branch 1 在 authorization/resolver 前拒绝 malformed（400），missing 保持
404；signed service wrong scope/pin 仍 401/403 precedence；branch 2/legacy
不变；favorites UuidParamGuard 重构为 shared helper。隔离 live matrix：
legacy malformed iModel 400、valid nonexistent 404、existing 200、viewer
200/outsider 403；malformed iTwin 400、valid nonexistent iTwin 403
（pre-existing RBAC-before-404 decision）、editor/viewer 200/200、outsider
403；malformed repository 400、nonexistent 404；action malformed PATCH
`/imodels/not-a-uuid` 400 无 resolver/observation（7/7）；signed service
malformed 400、valid 200、wrong scope 403、wrong pin/invalid token 401；
guard-covered 0 UUID SQL/22P02/QueryFailed、token/secret logs 0。**service
iTwin/repository 无 live data-plane route（unit/synthetic only；N/A live）**；
Phase 12 时点 tests **209/2064**；B4/B6 counts 不变。

Phase 13 关闭 briefcase/resource/facade malformed-ID 500 surface：
briefcase UUID-only GET/PATCH/keep-alive/release/sync malformed→400；
`DELETE /:briefcaseId` 保留 all-digit pool-number 与 UUID，malformed→400；
numeric locks briefcaseId 语义不动；`/repositories/:id/resources/
:resourceId` 与 iTwin facade resourceId 400；8 条 facade
`/itwins/:iTwinId/repositories/:repositoryId...` 400。隔离 live **57/57**：
fixed-route malformed 400；valid/nonexistent 行为不变（200/404/204；
numeric pool DELETE 204；release state mutation）；facade 8/8 malformed
400；briefcase/resource regression smoke；该 surface 无当前 residual 500；
fixed-route UUID SQL/invalid-UUID/QueryFailed/22P02 0；token/secret logs 0；
隔离栈清理、live hashes 未变；仅 legacy auth mode，不宣称 action-mode。
Phase 13 时点 tests **214/2111**；B4/B6 counts 不变。

Phase 14 关闭 image casing/trailing slash：`getiTwinImagesPrefix`/
`getiTwinImagePath` lowercase iTwin UUID；aggregate DELETE 在 canonical
sweep 之外逐行删除 stored storagePath（validated managed prefix/safe
object name，before DB txn；null/blank skip、missing blob absent、unsafe/
foreign fail-closed、non-404 storage failure DB intact；storagePath 不进
DTO）；trailing-slash 404 before state/storage/DB。隔离 live **35/35**：
mixed-case upload→200 canonical lowercase DB path、lowercase prefix 1/
uppercase 0；GET 200；aggregate DELETE lowercase 204 typed/scalar/lower/
upper 0；historical mixed-case row→204 row/mixed/lower 0；trailing slash
404 row+blob retained、normal 204/0/0；NULL/blank 204；missing blob 204；
traversal 500 fail-closed retained then recovered；Azurite stop 500 DB
intact/restart 204/0/0；final rows 0/itwins blobs 0/uppercase orphans 0；
invalid UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、
live hashes 未变；legacy auth only、no B4/B6/Gate。tests **214/2123**；
backlog **1**（group soft-delete/direct-member default viewer）；narrow
uppercase orphan caveat；B4/B6 counts 不变。

Phase 15 完成 **B6 C3 briefcase 子集**：enforce 下 6/6 distinct owner
routes、**43/43** checks；create/acquire/PATCH/keep-alive/release/DELETE 的
owner、cross-OBO、service-only、viewer、malformed/missing 行为见 §3.2；
DB owner=editor1、actorType=`user_via_service`、actorUserId=3、
actorServiceName=`service:modeling-server`；releases inactive、deletes
soft-deleted 且带 actor fields。shadow **23/23** 仅记录 known residual
（body-authoritative create、acquire/release service-only/OBO/cross 401、
PATCH/keep-alive/DELETE 无 owner check 200/204/204），**不宣称 shadow 已
修复**。OBO no-body create 预期 401、实际 201 owner=editor1，记录为未满足
预期而非 pass。combined B6 live service+OBO **9/19 composed**（6 briefcase
+ lock 1 + changeset 2）；C3 locks/changeset/NV 未跑；tests **214/2123**
（no code changes）；**audit 仅 `briefcase.create`（4）/acquire（4），
update/release/delete 无 audit rows**；invalid-UUID SQL/QueryFailed/22P02 0；
token/secret logs 0。

Phase 16 完成 **B6 C3 lock 子集**，并先修复 `POST /locks` signed-service +
other-user OBO ownership blocker：controller 传 effective requester
（OBO/JWT）、service 经 existing P0-B2 owner check 强制 briefcase
ownership；other-user/missing identity → 403 no row；numeric pool IDs
保留；shadow service-only/other-user lock create 现 403（此前 201）。
enforce **8/8 distinct lock routes、62/62 checks**；POST /locks 201 owner、
other OBO 403 no row、service-only/cross/viewer 403、missing service 401、
missing briefcase 404、numeric pool 201；batch 201、release-chunk 200、
PATCH lockId 200、release 201、release-all 204、DELETE 204；其余 negatives
403/401。DB 9 lock rows 全 owner userId=3（editor1），无 other-user row。
shadow **24/24 observations** 全部 service-only/other-user/cross fail
closed 403，仅 residual observations，不是 owner-route passes；initial
harness undefined lock-ID bug 的 500/invalid-UUID SQL 已披露，final
clean logs 0。**audit 仅 `briefcase.acquire` ×8，无 lock audit actions**。
combined B6 live **16/19 composed**（6 briefcase + 8 locks + 2 changeset）；
C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups；
tests **215/2133**；backlog 2（group + lock audit-event gap）。

Phase 17 完成 **B6 C3 changeset 子集**，并先修复 changeset create/file/
complete/locks-release 缺少 owner assertion 的 security blocker：effective
requester（OBO else JWT；service alone 永不是 user）+ changeset ownership
via briefcase owner；create 在 transaction/chain/audit 前检查；file/
complete（POST/PATCH）/locks-release/generic PATCH `state=fileUploaded`
同一 assert；other-user/service-only/missing identity 403；missing
briefcase 404；duplicate 409；second root/missing/non-head parent 422 不变。
**`/file` functional fix：** 不再更新 immutable filePath/fileName/fileSize/
state（append-only 500 已移除）；owner different legacy fileName 201
existing path；fileSize mismatch 409 `ChangesetFileSizeMismatch`；missing
filePath 409 `ChangesetFileDescriptorMissing`；sealed 409
`ChangesetAlreadySealed`（registry 注册，production nested error.code 已
测）。enforce **29/29**：create owner 201/other-service-only 403 no rows/
audit；file owner 201/other/service-only/cross 403 no URL/DB；complete
POST owner 201、PATCH alias 200、other/service-only/cross 403；
locks-release owner 200 `releasedCount=1`、other/service-only/cross 403
且 locks 仍 active。shadow **24/24 observations**：service-only changeset
create/file/complete/locks-release 403；owner OBO file/complete/create/
release 在 shadow 403；owner JWT succeeds；仅 residual observations，不是
passes。DB 15 changesets（4 fileUploaded），locks released by editor1；
audit 仅 `briefcase.acquire` ×1 + `changeset.create`（14 user_jwt + 1
user_via_service），**无 file/complete/locks-release audit rows；lock
audit gap 仍在**。invalid-UUID/22P02/QueryFailed/append-only 0；token/
secret logs 0。combined B6 live **19/19 composed**（6 briefcase + 8 locks
+ 5 changeset handlers）；C3 NV/extended-data/groups 仍 user-only/unrun；
tests **217/2174**；backlog 3（group + lock audit-event gap + changeset
file/complete/locks-release audit gap）。

Phase 18 完成 **B4 C2 deny-side/guard-allow**：isolated action+write
canary（action+write、`AUTHZ_ENFORCE=off`、attribution shadow、真实
JWT/ACL），50 条固定 `@RequireAction` 路由机械提取自 PEP route-metadata
test。Viewer JWT 403 `Forbidden`/`insufficient_permission` **50/50**；
outsider JWT 同 **50/50**；admin/owner JWT non-403 **50/50**（guard-allow
only）。Admin status：18×422、18×404（ChangesetNotFound 6、generic 6、
BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、
2×201、2×200、2×400；12 admin 2xx 是 guard-allow observations，不是
business success。分类 **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；
100 expected action-deny log lines、0 resolver errors。**Scope：
C2 deny-side/guard-allow only**；不是完整 C2 business allow/deny、B4
activation/completion 或 B4/B6/Gate 完成；C1 5-route allow 与 P15/P16/P17
owner-route allow evidence 独立；action+write only with `AUTHZ_ENFORCE=off`；
no service-token/OBO path。Phase 18 时点 B4 full-success 4/50、exercised
5/50、B4U 30/50；C2 deny-side 50/50 + admin guard-allow 50/50；tests
217/2174；B6 19/19 unchanged；backlog 3。**Phase 19 时点：B4 full-success
7/50 2xx、exercised 8/50（composed；3 条 NV added；checkpoint auth-only；
worker 401 不计入）、B4U 30/50；tests 219/2192；backlog 2；B6 19/19
composed 不变。Phase 20 时点（去重后）：B4 **19/50 2xx、20/50 exercised**
（**12 真实新增 doc.write**；13-list 含 nestedCreate 重复）、B4U 30/50；
tests 221/2212；backlog 2；C3 13/13 user-only 子集 live-covered；B6 19/19
composed 不变。Phase 21 时点（去重后）：B4 **27/50 2xx、28/50 exercised**
（**8 真实新增**；21B 9-list 含 briefcase PATCH 重复）、B4U 30/50；tests
221/2218；backlog 2；B6 19/19 composed 不变。Phase 22 时点：B4 **39/50
2xx、40/50 exercised**（+12 doc.manage）、B4U 30/50；tests 222/2222；
remaining **10/50 doc.write** 未 qualified；B6 19/19 composed 不变。
Phase 23 历史：B4 **49/50 2xx、50/50 exercised**（+10 new doc.write）、
B4U 30/50；tests 223/2235；只有 checkpoint PUT auth-only。Phase 24 当前：
B4 **50/50 2xx、50/50 exercised（composed）**（checkpoint PUT 200
scheduled）；B4U 30/50；tests 223/2235；**full C2 未完成**（无 50-route
全量 business allow/deny；无真实 checkpoint worker/字节）；B6 19/19
composed 不变。**

但：**默认仍全部 legacy/off；B4 live full-success 当前 50/50 composed、
exercised 50/50（checkpoint PUT 已有 200 scheduled 调度写，但没有
`state=successful`/真实字节/readback/NV 打开；worker 401 route-pin
deviation 不计入）；C2 仅 deny-side/guard-allow
完成，full business allow/deny 未跑；admin 2xx/400/404/422 是 guard
outcomes，不是 business success；B6 live service+OBO 当前 19/19
composed（6 briefcase + 8 locks + 5 changeset handlers；checkpoint 非 OBO
404 不计入）；NV create/update/delete 仍 user-only，但已新增同事务审计和
19B/19C live allow/deny；Phase 20 extended-data 6 + groups 7 已有 20C
user-only live allow/deny，但无 ext/group audit、无 service/OBO；
Phase 21 keep-alive/DELETE 404 修复与 file 201 annotation 已 live；cross-user
legacy ownerScope 为 document-scoped contract note；DELETE 推进 lastUsedAt
为 semantics caveat；checkpoint `PUT` 无 OBO、无成功写；baseline upload/
complete 只有 service 元数据/单测，failed/requeue/admin 仍 shared-key；
image（typed+scalar vs singular）与 group（soft-delete/direct member）语义
缺口仍开放；Phase 11 已关闭 per-image blob 债务与 favorites 五条写的 UUID/
23505；Phase 12 已关闭系统性 guard-before-pipe UUID；Phase 13 已关闭
briefcaseId/resourceId/facade repositoryId 500；Phase 14 已关闭 image
prefix casing 与 aggregate DELETE trailing slash；Phase 15 完成 C3
briefcase 子集 6/6（enforce 43/43），Phase 16 完成 C3 lock 子集 8/8
（enforce 62/62），Phase 17 完成 C3 changeset 子集（5 handlers、enforce
29/29）并修复 changeset owner/`/file`；Phase 19 新增 changeset.complete
同事务审计并修复 NV DELETE 404；但 briefcase shadow body-authoritative、
PATCH/keep-alive/DELETE shadow 无 owner check、lock/locks-release audit
rows 缺失、changeset locks-release audit rows 缺失；NV/extended-data/
groups 全部仍 user-only（NV 有审计/live；Phase 20 ext 6 + groups 7 有
user-only live，但无 ext/group audit、无 service/OBO）；group
default-viewer 残余仍在，
uppercase orphan narrow caveat 保留；G-X6 与
G-X7 已关闭，但 group-add concurrent first-add race、unattributable
23505、multiple historical soft-deleted alias rows 只恢复 one、historic
emails 未 backfill、owner legacy alias keys 可能 missed、validation HTTP
422 不是 400 记录为 Phase 8 时点 residual（backlog 5；不是 G-X6/G-X7
重开）；Phase 18 时点 backlog 3；**Phase 21 当前 backlog 2（group
soft-delete/direct-member default viewer + lock/locks-release audit gap）；
`/file` initiate 为 read/presign，不计入审计 gap；仍缺 briefcase
update/keep-alive/release/delete audit rows；ext/group audit actions 仍为
0；cross-user ext/group 写为 document-scoped、无 per-user ownership
contract（owner/ARB 安全语义问题，不是 defect）；concurrent group-member
FK/count race 未复现/未关闭；lock/locks-release AIRR **Proposed**；B7 不是
WORM**；C2 full business allow/deny unrun；
仅 1/4
`@UploadedFile` 路由 live；shared key/admin/KMS 未退役；C5 外部 lease 仍
Proposed/BLOCKED。** 本文不宣称 C1 是 50 路由矩阵、C2/C3 完成、C4 是完整
矩阵、MS/BFF/browser/release 或生产 canary。

在下一次 owner/ARB 评审前，任何生产激活、默认值变更、X-20/X-21/X-27 关闭或
“B4/B6 完成”声明都没有证据支持。

本文不是批准；它只给出可执行的 canary 顺序、owner 角色决策与失败判据。
Phase 5 的证据是 Hub 单测 + Nest/supertest；Phase 6 的证据是四族 isolated
real-HTTP canary；Phase 7 的证据是 G-X6 isolated live canary；Phase 8 的
证据是 G-X7 isolated live canary；Phase 9 的证据是 B4 C1 5 条代表路由的
isolated action+write canary；Phase 10 的证据是 B6 C4 service-token 负例
样本（36/36）与 `ServiceAuthGuard` conflict fix；Phase 11 的证据是
per-image DELETE blob cleanup 23/23 与 favorites write guard/23505 26/26；
Phase 12 的证据是 systemic guard-side UUID 的 legacy/action/service 样本；
Phase 13 的证据是 briefcase/resource/facade malformed-ID 的 57/57 样本；
Phase 14 的证据是 image storage hardening 的 35/35 样本；Phase 15 的证据是
B6 C3 briefcase owner-route enforce 6/6（43/43）与 shadow 23/23 残余样本；
Phase 16 的证据是 B6 C3 lock owner-route enforce 8/8（62/62）、`POST
/locks` ownership fix 与 shadow 24/24 residual observations；Phase 17 的
证据是 5 个 changeset handlers enforce 29/29、changeset owner/`/file`
fix 与 shadow 24/24 observations；Phase 18 的证据是 50 条固定 action
routes 的 C2 deny-side/guard-allow（viewer/outsider 403 50/50；admin/
owner non-403 50/50）与 50 PASS/0 DEVIATION/0 FAIL/0 N/A；Phase 19 的证据
是 19B action+write 25/26（1 个 checkpoint-worker 401 route-pin
deviation，不是 pass）+ legacy+write 24/24，19C 顺序/并发 DELETE
204/404、missing UUID 404 零审计、generic PATCH complete 幂等与 10 行
审计链；Phase 20 的证据是 16-route 20C action+write 119/119 +
legacy+write 119/119、34/34 focused 修复、20D cascade/stale-child 与
13-route regression 52/52；Phase 21 的证据是 9-route 21B action+write
75/75 + legacy+write 75/75、21C 51/51 focused、9-route regression 9/9；
Phase 22 的证据是 12-route 22C action+write 108/108 + legacy+write
108/108（22B 在第二个 500 停止，22C 完成后）、12/12 doc.manage、
audit 11 行/mode；Phase 23 的证据是 23C 10/10 doc.write 96/96 + 96/96、
23D range-fix 40/40 + 40/40、9-route regression quick checks、audit 16 行/
mode；**均不是完整 live 矩阵或生产 canary**。

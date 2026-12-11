# 团队任务看板（2026-11-25）

> 状态：**历史团队看板（截至 2026-11-25；已被 Phase 1 backlog 取代）**。
> 现行执行状态见 [`PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`](../parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md)；
> 历史分工见 [`TEAM-EXECUTION-PLAN-2026-11-25.md`](./TEAM-EXECUTION-PLAN-2026-11-25.md)。
> 本看板只保留历史任务状态与证据，不替代 Gate/AIRR/ADR。
>
> 状态：⚪ 未开始 · 🟡 进行中 · ✅ 完成（有证据） · 🚫 阻塞 · ⏸ 暂缓。
> 完成定义：代码/文档 + 可复现证据；默认 off 切片不等于完成；P2/P3 预研/试点不勾 Gate。
> WIP：P1 同时 1 个大切片；P2 1 个学习/试点；P3 1 个实现 + 1 个审计。

---

## 检查点

| 时间 | 检查点 | 通过标准 | 状态 |
|---|---|---|---|
| W1 末 | 能起栈、能讲清架构、能列问题 | P2/P3 各交 10 个高质量问题；P1 已答 | ⚪ |
| W2 末 | P2 工具目录 + MCP 骨架；P3 gap 矩阵 + 实现指南 | 可演示；P1 评审通过 | ⚪ |
| W3 末 | P2 只读 MCP + 提案 demo；P3 试点实现中 | 真栈跑通 | ⚪ |
| W4 末 | P2 路线文档 + eval；P3 试点证据 + 审计计划 | go/no-go 进正式开发 | ⚪ |

> W1–W4 为 **P2/P3 交付检查点**；P1 不设交付检查点，但仍承担 **W1 答疑与 W2 评审**职责。
> 当前均未开始（⚪），不得作为 P1 完成、Gate 或发布证据。

---

## P1：平台/架构（未来 2 周）

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P1-D1 | D1 | 基线盘点：install/build/test/lint/contract/release hygiene | ✅ | [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §1：10/10 命令 exit 0（lockfile 未变）；`opDsl.test.ts` 类型检查仍红，不在必跑命令覆盖内 |
| P1-D2 | D2 | 修 CI 红：`opDsl.test.ts` 类型错误、shared build/test | ✅ | [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §2：opDsl 独立 typecheck RED（exit 2 / 5 errors）→ 0；`shared test` 12 files/343 tests exit 0（`tsconfig.test.json` 已含 opDsl，CI 同一命令即为永久门）；build exit 0；contract freeze 1.85.0/1.1.0 未漂移；补 `draft` 白名单 21/21 |
| P1-D3 | D3 | 发布门 + onboarding 包（2h）：release manifest/SBOM/signature 骨架 | ✅ | [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §3：`--mode release` exit 1（唯一 FAIL 为缺 manifest，waived=0；ci PASS）；9 项发布缺口（owner/失败判据/退出条件/证据/依赖）；[RELEASE-MANIFEST-TEMPLATE.md](./RELEASE-MANIFEST-TEMPLATE.md)（模板，非发布证据）；[G0-DECISION-REGISTER.md](./G0-DECISION-REGISTER.md) §5 七项 G0 缺口；[ONBOARDING-2026-11-25.md](../ONBOARDING-2026-11-25.md) |
| P1-D4 | D4 | B2.2 归因：隔离 Hub+MS OBO canary、actor 验证、enforce 阻塞项 | ✅ | [AIRR-B2.2](./AIRR-2026-11-24-B2.2-ATTRIBUTION.md) §12 + [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §4：隔离 shadow canary（fresh PG，**ordered harness** 59/59 migration）完成；真实 native FeatureOp+push 的 changeset 官方 `creatorId=NULL/creatorName=service:modeling-server`（shadow 不变），内部 `user_via_service/A` + `changeset.create` 审计（source `obo_token`）；OpLog author=`userId:3/session/briefcaseId:2`（单个 insertSketch）；service-only/user-JWT 对照、OBO 过期/撤销/跨 owner 负例均实测；briefcase 401 首次附 OBO、被拒后 shadow 无 OBO 重试。**B2.2 未完成**：MS 可写 download/acquire 仍 401、正常路径 FeatureOp 前置 lock 写 403；观察到写审计只有 create（acquire 已实现未成功执行）；Hub 日志 OBO 泄漏已修复（+单测）；fresh-DB 迁移排序缺陷已由 **P1-P2-T1** 修复（[P1-STATUS §11](./P1-STATUS-2026-11-25.md)；Hub 本地提交，CI 未首跑）；enforce 未启用/负例未证明。 |
| P1-D5 | D5 | D3/D6 账本：fresh PG 迁移、clone/fork、NV↔checkpoint、旧 fixture | 🟡 | [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §5 + [AIRR-D6](./AIRR-2026-11-24-D6-NV-CHECKPOINT-BINDING.md) §7.3：隔离 PG/Azurite canary 实测。D3：K=0 clone/fork 201（0 changesets、checkpoint `changesetId=NULL`、容器 baseline+manifest SHA 相等）；K=3 clone/fork 201（3 changesets/3 mappings/checkpoint 0/1/3/链重算/checkpoint 指向 target changeset/blob SHA 相等/**target 容器 baseline+manifest SHA 相等**）；mid index 2 201（同样容器断言）；fork duplicate 501、cross-iTwin 422、无 baseline 422、flag OFF 501/501，全部**断言 iModel 行 9→9、容器 9→9、泄漏 0**（**flag OFF 实测 501 而非验收 4xx，G-H5**）。D6：未 ready 409（`Retry-After: 30`）/ complete 后 2 NV 同 checkpoint 绑定（`verifiedAt` 非空）/ 删除 NV 409 / DB FK 23503 / legacy 单列 409 / seeded baseline-index-0 复用 200 / DTO exact key 断言；legacy 回填 3 行可重放（`FORCE_CLASS`）。raw results + DB/storage evidence + migration logs 已归档在 Hub 私有仓 canary 目录。**仍阻塞/部分**：G-H3 核心 canary（2026-11-30 §43）已证真实 worker/真实 checkpoint 字节/readback/NV 只读打开；ready event/counter、queue-mode/service-token、浏览器 UI、规模仍未证；G-H2 已修复（§42）。**G-H1 已由 P1-P2-T1 交付**：非改名有序 bootstrap（fresh 59/59、幂等、既有 subset 只补缺失、canonical 互操作）+ fresh-PG 本地证据 + `.github/workflows/ci.yml` fresh-migrations job（**configured-not-run**，未 push）；canonical `migration:run` 仍不得用于 fresh DB。 |
| P1-D6 | D6 | B3.1f/g ACL：MS 危险面 + Hub 路由 enforce canary、负例矩阵 | 🟡 | [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §6 + [B3.1g 矩阵](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md) §10：隔离 `p1-d6-canary` fresh 栈（真实用户/ACL/JWT/service token，默认值未改）。矩阵 check **61 pass/0 fail/8 unproven**（24 files/321 tests）；probe 原始 62/3/4（3 fail 为模式/CSRF 工件）。Hub：off outsider+key GET=200/POST=422、read GET=403/POST=422、write POST=403/key-only=401、admin=200 或 422、X-27 例外仍 legacy 200；匿名 iTwin 读=401、seeded Editor PATCH=403、真实 iTwin-B role 跨 iTwin=404、favorites viewer=204/outsider=403；group/job/image 的 404 仅来自未创建合成 UUID 的 missing-resource probe，父绑定仍为单测证明。MS：progress/retry 匿名=401、viewer/outsider=403（`*_surface_unbound`），**Hub 停机后状态不变**（无 Hub 网络依赖；progress-map/iTwin 查询顺序由单测支持）；HTTP export 被 C6 403（allow/deny 未证明）。BFF：MS 403 逐字透传、恰好 1 次上游、0 重试/成功替换；匿名/无效 401 0 上游。**仍 open**：Hub 数据面 PEP 完整、X-27/X-21、service scope 资源绑定（实测跨 iModel 200 known gap）、WA/storage/tile（**D6 时点 4 格 unproven**；2026-11-27 P1-P2-T4 后 storage **fail/security gap** + 4 格 unproven，见 [P1-STATUS §14](./P1-STATUS-2026-11-25.md)/P1-P2-T4；P1-P2-S1 后 storage **partial（dev/default 已加固）**，见 §16）、真实 `/ipc` 读写/native export、撤销窗口/p95。新发现：retry 的 CSRF 中间件先于认证（403 `CSRF_INVALID`，仍 fail-closed）。**P4-T2（2026-11-28）路由级审计**：当前反射 `PEP_ROUTE_EXCEPTIONS=42`（公开旧口径 43 为误写）；B4 action 50/98（live 1/50）；B6 service-enabled 27（live service+OBO 7/19）；公共 checkpoint `PUT` 重复路由遮蔽；官方 3 条 method/path 变体；详见 [B4-B6 审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)；B3 仍 open、未勾 Gate。**P5（2026-11-28）**：checkpoint 单一权威 + 3 条官方 path/method 变体关闭；当前 **100/100** 公开 mutation、action 50、无 action 50、service 22 公开/27 total、官方 **49 精确 + 0 变体 + 18 缺失**；无 live canary；P1-D6 仍 🟡/B3 open，不宣称 B4/B6 完成/激活。**P6（2026-11-28）**：checkpoint/image/group/favorites 四族隔离 live canary；B4 full-success 1/50、B6 service+OBO 7/19 不变；见 §22。**P7（2026-11-28）**：G-X6 closed/live 53/53；P7 时点单测 203/1944；G-X7/concurrency 当时开放；见 §23。**P8（2026-11-28）**：G-X7 closed/live 43/43；P8 时点单测 206/1980；alias/23505/422/concurrency 残余开放；见 §24。**P9（2026-11-28）**：B4 C1 5/50 exercised（4/50 2xx + 1 auth-only）；B4U 30/50、B6 7/19 不变；Phase 9 时 C2/C3/C4 未跑；tests 206/1980（Phase 9 时点）；见 §25；P10 B6 C4 36/36 service-token negative samples，ServiceAuthGuard conflict fix，Phase 10 时点 tests 206/1990，B6 7/19 不变；见 §26；P11 image 23/23 + favorites 26/26（49/49），Phase 11 时点 tests 207/2016，B4/B6 counts 不变；见 §27；P12 systemic guard UUID live matrix，Phase 12 时点 tests 209/2064，briefcaseId/resourceId 500 由 P13 关闭，B4/B6 counts 不变；见 §28；P13 briefcase/resource/facade malformed-ID 57/57，P13 时点 tests 214/2111，B4/B6 counts 不变；见 §29；P14 image storage hardening（lowercase keyspace、aggregate DELETE per-row storagePath + prefix sweep、trailing-slash 404）35/35，Phase 14 当前 tests 214/2123，B4/B6 counts 不变；见 §30；P15 B6 C3 briefcase owner-route enforce 6/6（43/43）+ shadow 23/23 residual，combined B6 live 9/19 composed，tests 214/2123（no code changes），audit update/release/delete gap 仍开放，C3 locks/changeset/NV 未跑；见 §31；P16 B6 C3 lock owner-route enforce 8/8（62/62）+ POST /locks ownership fix，shadow 24/24 observations，combined B6 live 16/19 composed，tests 215/2133，lock audit gap + backlog 2，C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups；见 §32；P17 changeset owner-route（5 handlers）enforce 29/29 + `/file` descriptor fix（409 error codes），shadow 24/24 observations，combined B6 live 19/19 composed，tests 217/2174，lock/changeset audit gaps + backlog 3，C3 NV/extended-data/groups 仍 unrun；见 §33；P18 B4 C2 deny-side/guard-allow 50/50 + admin guard-allow 50/50（50 fixed action routes；50 PASS/0，B4 4/50、5/50、B4U 30/50 不变；tests 217/2174；admin statuses 非 business success；full C2 business 未跑）；见 §34；**P19（2026-11-29）**：NV create/update/delete + changeset.complete 已加同事务 B7 write audit；NV DELETE 缺失/重复/并发 204/404 修复；19B action+write 25/26（worker 401 route-pin deviation，非 pass）+ legacy 24/24；19C delete/complete focused；tests 219/2192；B4 7/50 2xx、8/50 exercised、B4U 30/50；B6 19/19 composed 不变；NV/extended-data/groups 仍 user-only；backlog 2（group + lock/locks-release audit gap）；Gate 不变；见 §35；**P20（2026-11-29）**：extended-data/groups DELETE/member/cascade 修复；20C action+write 119/119 + legacy 119/119；20D cascade/stale-child + 13-route regression 52/52；B4 19/50 2xx、20/50 exercised（去重；12 真实新增）、B4U 30/50；C3 13/13 user-only 子集；B6 19/19 composed 不变；ext/group audit delta 0；cross-user 写 document-scoped（owner/ARB 问题）；lock/release audit AIRR Proposed；tests 221/2212；backlog 2；Gate 不变；见 §36；**P21（2026-11-29）**：briefcase keep-alive/DELETE 缺失/软删除 404 修复；file annotation 200→201；21B action+write 75/75 + legacy 75/75（9 routes）；21C 51/51；B4 27/50 2xx、28/50 exercised（去重；8 真实新增）、B4U 30/50；B6 19/19 composed 不变；audit 18 rows/mode，briefcase update/keep-alive/release/delete 与 file 无 audit；lastUsedAt DELETE 推进为 semantics caveat；cross-user legacy document-scoped ownerScope contract note；tests 221/2218；backlog 2；Gate 不变；见 §37；**P22（2026-11-29）**：permission malformed-id 500→400；22C 108/108 action+write + 108/108 legacy、12/12 doc.manage；tests 222/2222；B4 **39/50 2xx、40/50 exercised**（去重；Phase20 19/20、Phase21 27/28；remaining 10 doc.write）、B4U 30/50；B6 19/19 composed 不变；audit 11 rows/mode；backlog 2；Gate 不变；见 §38 与 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)；**P23（2026-11-29）**：lock/pool malformed-ID 修复；23C 10/10 doc.write 96/96 + 96/96；23D range-fix 40/40 + 40/40；tests 223/2235；B4 **49/50 2xx、50/50 exercised**（+10 new doc.write；B4U 30/50；只有 checkpoint auth-only）；B6 19/19 composed 不变；audit 16 rows/mode；backlog 2；Gate 不变；见 §39。 |
| P1-D7 | D7 | B4/B6 收口：Write/Share/Link 真值、P4b owner-route、key 退役 | 🟡 | [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md) §7 + [B4 AIRR](./AIRR-2026-11-24-B4-WRITE-SHARE-LINK.md) §11 + [B6 P4b AIRR](./AIRR-2026-11-24-B6-P4B-AND-RETIREMENT.md) §11：隔离 `p1-d7-canary` fresh 栈（真实用户/JWT/share/显式权限/组/service token/OBO）。**B4**：decision 表实测 share Edit/显式 Write 在 `write` 下四动作 allow、`manage_compat` 下写 deny；Viewer/share View 写 deny；denyList 全 deny；expiry 15:38:43 → 15:38:51 全 deny；本地组 Editor allow、IMS 组 roleIds 不应用；`imodels_write` 投影两模式符合。公开 `POST /changesets` 在 `write`/`manage_compat`（metadata 默认 `legacy`）均 403 `requires imodels_manage`，仅 `action`+`write` 下 share Edit/显式 Write=201、viewer/deny=403 —— **元数据已存在但默认不生效，仅一条路由已 canary**。Link 无实现且公共 UI 测试 3 files/49 tests 证明无假链接。**B6 P4b**：enforce 下 service+OBO acquire=201、lock=200、official DELETE release=204、create（无 body）owner=A；body 他人=403；service-only=403 `attribution_required`；**shadow 下 service-only + body userId=201（legacy 通道，body 权威）、acquire/lock 仍 401/403**；shadow DELETE 未实测（inferred 401）；NV service 401；audit 仅 create/acquire，无 lock/release/NV；`legacy key deny` 下 shared key 401、signed token 仍可用；service token 错误 service/scope/expired/disabled/rotation 为 **unit-only**（3 suites/31 tests）。MS transport 仅单测 5 files/203 tests（OBO 只在 signed service token 时附加；NV/extended-data/baseline 不分类）。**仍阻塞**：B4 生产激活/全路由覆盖/MS B3.1d/UI Write 档/`version.write`·`doc.manage` OBO；B6 P4b 路由不全、**shadow body userId 权威（enforce 非默认）**、service token 负例未 canary、共享 key/人类 admin 登录退役、KMS/RS256/JWKS/撤销/TLS、owner 路由 Bearer service JWT 未 opt-in/未实测、审计缺口。Hub 单测 11 suites/162 tests + 3 suites/31 service-token 负例。未改默认值、未部署、未碰 live 栈；G0 NO-GO / G1 0/15 不变。**P4-T2（2026-11-28）路由级复核**：B4 action 50 条中 live canary 仅 1 条；B6 service+OBO 7/19；公共 checkpoint `PUT` 重复路由遮蔽；NV/extended-data/groups 仍 user-only；另 5 条 versionrefs/history mutation 未计入 scoped 计数；**PEP 当前 42**（公开旧口径 43 为误写）；详见 [B4-B6 审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)。P1-D7 仍 🟡，不宣称 B4/B6 完成/激活。**P5（2026-11-28）**：checkpoint 单一权威 + 3 条官方 path/method 变体关闭；当前 **100/100** 公开 mutation、action 50、无 action 50、service 22 公开/27 total、官方 **49 精确 + 0 变体 + 18 缺失**；无 live canary；P1-D7 仍 🟡/B4/B6 open，不宣称完成/激活。**P6（2026-11-28）**：checkpoint/image/group/favorites 四族隔离 live canary；B4 1/50、B6 7/19 不变；见 §22。**P7（2026-11-28）**：G-X6 closed/live 53/53；P7 时点单测 203/1944；G-X7/concurrency 当时开放；见 §23。**P8（2026-11-28）**：G-X7 closed/live 43/43；P8 时点单测 206/1980；alias/23505/422/concurrency 残余开放；见 §24。**P9（2026-11-28）**：B4 C1 5/50 exercised（4/50 2xx + 1 auth-only）；B4U 30/50、B6 7/19 不变；Phase 9 时 C2/C3/C4 未跑；tests 206/1980（Phase 9 时点）；见 §25；P10 B6 C4 36/36 service-token negative samples，ServiceAuthGuard conflict fix，Phase 10 时点 tests 206/1990，B6 7/19 不变；见 §26；P11 image 23/23 + favorites 26/26（49/49），Phase 11 时点 tests 207/2016，B4/B6 counts 不变；见 §27；P12 systemic guard UUID live matrix，Phase 12 时点 tests 209/2064，briefcaseId/resourceId 500 由 P13 关闭，B4/B6 counts 不变；见 §28；P13 briefcase/resource/facade malformed-ID 57/57，P13 时点 tests 214/2111，B4/B6 counts 不变；见 §29；P14 image storage hardening（lowercase keyspace、aggregate DELETE per-row storagePath + prefix sweep、trailing-slash 404）35/35，Phase 14 当前 tests 214/2123，B4/B6 counts 不变；见 §30；P15 B6 C3 briefcase owner-route enforce 6/6（43/43）+ shadow 23/23 residual，combined B6 live 9/19 composed，tests 214/2123（no code changes），audit update/release/delete gap 仍开放，C3 locks/changeset/NV 未跑；见 §31；P16 B6 C3 lock owner-route enforce 8/8（62/62）+ POST /locks ownership fix，shadow 24/24 observations，combined B6 live 16/19 composed，tests 215/2133，lock audit gap + backlog 2，C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups；见 §32；P17 changeset owner-route（5 handlers）enforce 29/29 + `/file` descriptor fix（409 error codes），shadow 24/24 observations，combined B6 live 19/19 composed，tests 217/2174，lock/changeset audit gaps + backlog 3，C3 NV/extended-data/groups 仍 unrun；见 §33；P18 B4 C2 deny-side/guard-allow 50/50 + admin guard-allow 50/50（50 fixed action routes；50 PASS/0，B4 4/50、5/50、B4U 30/50 不变；tests 217/2174；admin statuses 非 business success；full C2 business 未跑）；见 §34；**P19（2026-11-29）**：NV create/update/delete + changeset.complete 已加同事务 B7 write audit；NV DELETE 缺失/重复/并发 204/404 修复；19B action+write 25/26（worker 401 route-pin deviation，非 pass）+ legacy 24/24；19C delete/complete focused；tests 219/2192；B4 7/50 2xx、8/50 exercised、B4U 30/50；B6 19/19 composed 不变；NV/extended-data/groups 仍 user-only；backlog 2（group + lock/locks-release audit gap）；Gate 不变；见 §35；**P20（2026-11-29）**：extended-data/groups DELETE/member/cascade 修复；20C action+write 119/119 + legacy 119/119；20D cascade/stale-child + 13-route regression 52/52；B4 19/50 2xx、20/50 exercised（去重；12 真实新增）、B4U 30/50；C3 13/13 user-only 子集；B6 19/19 composed 不变；ext/group audit delta 0；cross-user 写 document-scoped（owner/ARB 问题）；lock/release audit AIRR Proposed；tests 221/2212；backlog 2；Gate 不变；见 §36；**P21（2026-11-29）**：briefcase keep-alive/DELETE 缺失/软删除 404 修复；file annotation 200→201；21B action+write 75/75 + legacy 75/75（9 routes）；21C 51/51；B4 27/50 2xx、28/50 exercised（去重；8 真实新增）、B4U 30/50；B6 19/19 composed 不变；audit 18 rows/mode，briefcase update/keep-alive/release/delete 与 file 无 audit；lastUsedAt DELETE 推进为 semantics caveat；cross-user legacy document-scoped ownerScope contract note；tests 221/2218；backlog 2；Gate 不变；见 §37；**P22（2026-11-29）**：permission malformed-id 500→400；22C 108/108 action+write + 108/108 legacy、12/12 doc.manage；tests 222/2222；B4 **39/50 2xx、40/50 exercised**（去重；Phase20 19/20、Phase21 27/28；remaining 10 doc.write）、B4U 30/50；B6 19/19 composed 不变；audit 11 rows/mode；backlog 2；Gate 不变；见 §38 与 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)；**P23（2026-11-29）**：lock/pool malformed-ID 修复；23C 10/10 doc.write 96/96 + 96/96；23D range-fix 40/40 + 40/40；tests 223/2235；B4 **49/50 2xx、50/50 exercised**（+10 new doc.write；B4U 30/50；只有 checkpoint auth-only）；B6 19/19 composed 不变；audit 16 rows/mode；backlog 2；Gate 不变；见 §39。 |
| P1-D8 | D8 | C5/C7：外部 lease/fencing、recover/reattach、双实例测试计划 | 🟡 | **P0-04 owner 已批（2026-11-26）；实现为本地首切片（默认 off），未 push；merge/push 需集成授权，不得发布。** [P1-STATUS §8](./P1-STATUS-2026-11-25.md) + [AIRR-C7](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md) + [设计 §6.6](./SESSION-ISOLATION-DESIGN.md)：C5 仅设计（Postgres 条件写/epoch/TTL/push 屏障/释放语义 `expires_at=now()`）+ 唯一代码启动守卫（`EXTERNAL_LEASE_MODE`/`MS_INSTANCE_COUNT`，无 `writable:false` 旁路）；**LS-01..07 BLOCKED**（外部 lease 未实现，双实例未跑）。C7 默认 off：enforce 仅在可用 token（未过 24h）时 draining 并按已验证主体重接同一逻辑 session（tenant 严格、session principal 二次断言、不自动 push/不复用旧连接/不跨主体；旧 socket/撤销/过期/竞争者一律新建）；**shadow 只观察**——close 记 would-retain 后立即 finalize，不 drain/不保留 reservation；off 保持旧 release-on-close。证据：新增 41 例（writer conflict registry/lease、无 token/24h 过期不 drain、authRevoked finalize、多标签 cookie 覆盖、pending-txn 保留/延迟 close）、MS 全量 179 files/1918 pass +1 expected +8 skip（3 workers，排除环境性 `CorpusReplay`；该 native `bad allocation` 在当前 base 同样复现）、tsc/eslint 绿；MS-host 传输 canary（stub Hub）enforce/shadow/off 通过（cookie `Path=/ipc`）。**未部署**；**C7-A（P1-P2-T2，2026-11-27）已用真实 Hub JWT + 真实 native briefcase 在隔离全栈证明同主体 grace 内 reattach 同一逻辑 session/文件、旧 cookie 单次、异主体/旧 socket/写租约冲突/authRevoked/grace 过期 fail-closed、无 auto-push、dirty 保留（60/60 断言）**；浏览器 101 cookie 转发/TLS 已实测（P1-P2-T3/T3b；P1-STATUS §13/§13.6、AIRR §7.2c/§7.2d）；app HTTPS `ws://` 缺陷已由 T3b 在 viewer 调用点最小修复并真实 HTTPS app 22/22（含 native editor/grace reattach）；**P1-P3-T1（2026-11-28，[P1-STATUS §17](./P1-STATUS-2026-11-25.md)）后**：tracked release-edge 模板（临时自签证书/域名/secret；**不是** tracked release compose/生产 PKI）下 app 自身 wss/101/Secure/native editor/grace reattach 已实测（**29 recorded pass/1 fail**：27 independent + 1 informational + 1 duplicate；唯一 fail 为 `/login` Cache-Control 观察；harness 已 patch、未重跑）；**CR-04 21/21**（真实 MS 重启 + 旧 cookie → `unknown-token` 新 session、无 reattach、不同 session 文件、旧 dirty 文件保留、Hub changesets 不变）、**CR-06 16/16**（真实双页面旧 request 不跨入新页面）、**pending-txn 24/24**（committed dirty 保留、open direct-edit txn 不持久，不宣称持久性）；app tile **24×403**（0×200，渲染未证）；editor UI 连接/private baseline 已证（tile 渲染/逐用户 ACL 未证）。**仍未证收窄为**：tracked release compose 端到端、生产 PKI、>24h、逐用户 Hub ACL、tile 签名/渲染、双实例/C5（LS-01..07 BLOCKED）；grace lockout 已实测（B 在 draining 期间 `DocumentLocked`）；默认仍 `off`，不勾 Gate、不宣称 C7 完成/enforce/HTTPS 可部署。Phase 3 收口见 §18。MS 本地提交 `8b02c1c`（首切片）+ `57c2e72`（评审修复）+ `d16af64`（canary harness 卫生），未 push（列表不穷尽）；public 文档同批本地提交。**P4-T1（2026-11-28）B1.2b/X-20 收窄**：`/ipc`+`/ws` 每消息新鲜度门（`WS_AUTH_PER_MESSAGE_MAX_AGE_MS` 默认 5000ms；0=回滚）；活跃消息 logout 后 `4401`（`/ipc` 10ms）；队列 64 条/4 MiB→4408；post-close 晚到消息不派发；真实隔离栈 19/19（评审前）+ 评审后单测；**空闲 socket 仍约 30s 周期关闭，X-20 仍 open**；默认 C7 `off` 不变；详见 [P1-STATUS §19](./P1-STATUS-2026-11-25.md)。P4-T2 的 B4/B6 路由审计与 **PEP 当前 42** 见 P1-D6/P1-D7 与 [B4-B6 审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)。 |
| P1-D9 | D9 | G2 契约：manifest v0/opDsl 设计、契约变更板、P2/P3 契约问题 | ✅ | [FEATURE-MANIFEST-V0.md](./FEATURE-MANIFEST-V0.md)（**Proposed，未冻结/无实现**）：ADR-G2-01 附录；16 字段/生成边界/`paramsVersion`/`interfaceVersion`+`manifestHash` 握手/失败/回滚/L1–L3 计划；仅取代 D2 已改变的两条事实（opDsl 21/21、opDsl.test 入 typecheck）。[CONTRACT-CHANGE-BOARD.md](./CONTRACT-CHANGE-BOARD.md)：Process v1（模板/入口/P1 批准/P2/P3 不直改/双端发布/冻结矩阵）。[P1-STATUS §9](./P1-STATUS-2026-11-25.md)：contract freeze exit 0（1.85.0/1.1.0 未漂移），仅 docs 变更。**P2/P3 契约问题：无待处理；入口已建立**（owner：P1 契约 owner 角色）。未改 shared/FeatureType/版本；未冻结 G2；G1 仍 0/15。**评审修复第 1 轮**：target 仅经 `inputs.role:"target"`（含 newBody/cPlane 示例与负例）、`paramsVersion` 统一 N→current 迁移后按当前 schema 校验、ADR §2.4.4 冻结位置对齐、D-M0-2/D-M0-5 受 ADR 约束（sketch 延后为 S6 需 ARB）、ADR-G2-01/G2 计划事实勘误；7 篇文档链接 277/0，freeze exit 0。**评审修复第 2 轮**：`InputDecl` 增 `requiredWhen`/`forbiddenWhen`（单条目覆盖 extrude new/add/remove/intersect，zero-target≠zero-input）；示例改 `source:"param"`+`paramKey` 满足 source 不变量；`FEATURE_CONTRACT_READONLY_MODE` 仅 enforce；ADR §8 与 G2 Gate 行仅加事实注（Gate 保持 **Not met**）。**评审修复第 3 轮**：新增 `anchorWhen` 明确 target 写回/链锚定分界（单个 `targetBodyId`，`targetBodyIds` 不授权）；inline profile 标记 unsupported；模式冲突先于归一；package-version 为独立诊断子码；无 hash 读路径与只读开关对齐。 |
| P1-P2-T1 | Phase 2 | **G-H1**：fresh-DB 非改名有序 bootstrap + fresh-PG CI | ✅ | [P1-STATUS §11](./P1-STATUS-2026-11-25.md)：Hub `npm run migration:bootstrap`（同 59 个未修改迁移类按文件名顺序；TypeORM 同形 `migrations` 行；已记录名称跳过；每条迁移独立事务；失败回滚+非零退出；advisory lock；无业务 schema 新增）；`--check`/`:dist`/`:verify`/`:test:docker`；隔离 compose `p1-phase2-gh1`（PG 17.6:15533，`down -v`）实测 fresh **59/59**、二次 **applied=0 skipped=59**、行逐字节不变、canonical `migration:run` 识别 0 pending、canonical revert×2 后既有 subset bootstrap **applied=2 skipped=57** 且前 57 行不变、dist CLI 通过；半迁移 gate（canonical 53 行 → bootstrap/`--check` 均 exit 1 且不写入）与敌意 ambient `DATABASE_URL` 隔离 preflight 通过；单测 26/26（Hub 全量 197 suites/1,859 tests）、tsc/eslint 0；`.github/workflows/ci.yml` fresh-migrations job **configured-not-run**（未 push，无 GitHub 首跑）。未改默认/产品行为，未重命名迁移，G1 未勾。 |
| P1-P2-T2 | Phase 2 | **C7-A**：真实 Hub JWT + native briefcase reattach canary | ✅（canary 任务） | [P1-STATUS §12](./P1-STATUS-2026-11-25.md) + [AIRR-C7 §7.2b](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md)：隔离 `p1-phase2-c7a`（fresh PG bootstrap 59/59、真实 WA baseline、真实 Hub 用户 A/B JWT、MS `d16af64` 无代码改动、真实 native briefcase；legacy admin 数据面，B3 off）。`enforce` 仅进程 env，默认 off 未改。**60/60 client 断言**：同主体 grace 内 reattach 同一 sessionId/路径/briefcaseId、cookie 轮换且单次、旧 requestId 无响应帧、无 auto-push（Hub changesets 恒 `[1]`）、dirty 保留（`retained=1` + 4 MiB 文件 + 2 条 OpLog 同 S1/briefcase）、重连后再次 FeatureOp 成功；旧 socket OPEN/无/未知/过期 cookie/异主体/竞争者写租约/authRevoked(4401 无 drain)/grace 到期均 fail-closed，B 未获得 A 文件。定向单测 6 files/62 tests。私有 MS 归档（路径不公开；P1-P2-T2；脱敏；binary 只存 SHA-256）。**未证收窄**：~~浏览器 101 转发/TLS~~ 已由 P1-P2-T3/T3b 实测（§13/§13.6、AIRR §7.2c/§7.2d；app HTTPS 路径 22/22）；剩余：tracked deployment compose、生产 PKI、真实双页面迟到帧、>24h、双实例/外部 lease（C5）、CR-04、CR-06、pending-txn 崩溃窗口、逐用户 Hub ACL；不宣称 C7 完成或 enforce 可部署。清理 `down -v` + 临时凭据；未 push。 |
| P1-P2-T3 | Phase 2 | **C7-B**：真实浏览器经 Vite/nginx 的 101 Set-Cookie + grace lockout canary | ✅（canary 任务；app HTTPS 缺陷已由 P1-P2-T3b 修复） | [P1-STATUS §13](./P1-STATUS-2026-11-25.md) + [AIRR-C7 §7.2c](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md)：隔离 `p1-phase2-c7b`（fresh PG 59/59、真实 WA baseline、真实 Hub 用户 A、B iTwin/两个 iModel、MS `dfecb9a` 无代码改动；legacy 数据面）。**真实 Chromium + 真实 Vite dev proxy 30/30 记录（2 条断言在 T3b 收紧，HTTP 分支未重跑）**：101 Set-Cookie 转发、jar `Path=/ipc;HttpOnly;SameSite=Strict`（HTTP 无 Secure）、grace 内同 sessionId/同一 session briefcase 文件（内部 key 不公开）/同一 Part Studio reattach + cookie 轮换、多标签覆盖触发 `not-draining` 新建、第二标签 4.0 s 内 `DocumentLocked`、grace 到期后同一 Part Studio 打开。**临时 nginx TLS + 真实浏览器 wss 11 条记录（1 条 log-backed；T3b 隔离重跑修正后 12/12 独立）**：101 Set-Cookie 带 `Secure`、jar secure、Secure cookie 重连/轮换。**发现（已由 P1-P2-T3b 修复）**：生产 web build 在 HTTPS 下仍构造 `ws://`（`buildUrlForSocket` 硬编码），nginx 返回 `400 The plain HTTP request was sent to HTTPS port`，真实 app 的 HTTPS viewer 路径被阻断；非 Vite/nginx 101 转发缺陷。T3b 在 viewer 调用点按 base 协议修正（https→wss；itwinjs-core 未改）+ viewer 单测 + 真实 HTTPS app e2e（22/22 + 12/12），详见 §13.6/§7.2d。私有 MS 归档（路径不公开；P1-P2-T3；30/30 记录 + 11 条记录、CDP/jar/MS 日志/nginx/app gap、截图、secret scan、harness 占位）。**仍未证**：tracked deployment compose、生产 PKI、>24h、双实例/C5、CR-04、CR-06 迟到帧、pending-txn 崩溃窗口；T3b 已证明 app HTTPS 路径（§13.6）；不宣称 C7 完成或 enforce/HTTPS 可部署。清理 `down -v`；未 push。 |
| P1-P2-T3b | Phase 2 | **HTTPS blocker 修复**：viewer `wss` + T3 评审修复 + 真实 HTTPS app canary | ✅（握手/editor/reattach + 单测关闭；部署/生产项仍 open） | owner（角色）：**P1 Architecture/Platform/Viewer**；next action：本任务；关闭判据：真实 HTTPS app 握手 + editor 连接 + grace 内同 session reattach + viewer 单测（本 run 满足）。[P1-STATUS §13.6/§13.7](./P1-STATUS-2026-11-25.md) + [AIRR-C7 §7.2d](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md)：修复 `packages/viewer/src/host/web-initializer.ts:134`（https→wss，http→ws；上游 `buildUrlForSocket` 硬编码仅引用，itwinjs-core 未改/无需 P0-08）；单测定向 19/19 + 全量 167/167、lint/tsc、生产 web build 0。隔离 `p1-phase2-c7b2`（fresh PG bootstrap 59/59 + verify；真实 WA baseline；Hub `9ef307d`；MS `a8096a3` 无代码改动；生产 dist + 临时 nginx TLS）。**真实 HTTPS UI 登录全 app 22/22**：app 自身 `wss://…/ipc`、101、`Path=/ipc;HttpOnly;SameSite=Strict;Secure`、jar secure、native editor `已连接`、grace 内同 session/同一 session briefcase 文件（内部 key 不公开）reattach + 轮换、nginx 2×101/0×400；**隔离最小 TLS 12/12 独立**（修正 T3 硬编码 same-session 断言 + 空白页隔离）。T3 归档 HTTP 30/30 记录中 2 条断言已收紧、HTTP 分支未重跑。**仍未证**：tracked deployment compose、生产 PKI、>24h、C5/双实例、CR-04、CR-06 迟到帧、pending-txn 崩溃窗口；不宣称 C7 完成/enforce/HTTPS 可部署。私有 MS 归档（路径不公开；P1-P2-T3b）。清理 `down -v`；未 push。 |
| P1-P2-T4 | Phase 2 | **B3.1g 剩余 5 格隔离栈 probe**：Hub service scope / WA baseline / storage / SAS / tile | ✅（probe 任务；4 格 unproven + storage **fail/security gap**，owner 决策） | [P1-STATUS §14](./P1-STATUS-2026-11-25.md) + [B3 矩阵 §11](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md)：隔离 `p1-phase2-b3r`（fresh PG/Redis/Azurite/Maildev + tracked nginx 模板；Hub `9ef307d` fresh bootstrap **59/59**、WA/MS `1ea2dc0` 无代码改动；真实 seeded 用户/iTwin A/B/iModel A/B + 真实 JWT + 签名 service token；默认值/live 栈未动）。**Harness 原始 69 格 22 pass/3 fail/44 unproven（未计入裁定）**；**storage fail/security gap（development/default nginx profile）**：private WA source（file/line withheld）以 public blob access 创建 baseline 容器，隔离 Azurite/nginx 相同 ACL 无凭据 200（实际 WA-created 容器未执行，仅源码 + 等价 ACL；生产账号 public access 未验证，live 未碰；release edge 静态非 tile（含 baseline）404 + signed tile，release/live 未 probe；owner 优先决策）；其余 4 格 unproven：foreign-iModel service token A/B=200（服务级 scope known-gap，非 ACL pass）；WA 仅共享 `X-API-Key`（`X-Service-Token` 401），合法 key + 任意 iModel/job body=202（无作业绑定）；SAS 跨无 cookie/JWT 上下文 200（bearer known-gap）；tile 用真实 MS `PublicUrlTileStorage` 在 **dev/default profile** 证 URL/SAS 形状（`baseUrl=/azurite/...`、容器级 SAS），tile 形状 blob 无 SAS 403/带 SAS 200，但**无渲染/浏览器证据**，release edge 还需 `edge_exp`/`edge_sig` 且未 probe；`/tiles/` SAS 404→204 哨兵。未编辑 `EXCEPTIONS.md`（27 条不变）、`PEP_ROUTE_EXCEPTIONS=43` 不变、未改生产代码/配置、未勾 Gate；私有脱敏归档 Hub/backend 仓（`SHA256SUMS` + secret/path scan）；`down -v` 清理，仅本地提交，未 push。 |
| P1-P2-T5 | Phase 2 | Release Gate G-R1..R9 决策包（docs-only） | ✅（决策包）/ release 仍 blocked | [RELEASE-DECISION-PACKET-2026-11-27.md](./RELEASE-DECISION-PACKET-2026-11-27.md)：G-R1..R9 每项含 owner 角色/依赖/前置决策/失败判据/退出证据/所需凭据与环境/是否 RC-blocking/公共仓能做什么与不能做什么/建议决策；顺序 G-R9→G-R2→G-R3→G-R4→G-R5→G-R6→G-R1→G-R7→G-R8，并标注硬前置/可并行项与“任何重建回到 G-R2”规则；RC dry-run 9 项最小证据（准确 tag/commit、manifest+evidence、8 digest 对账、SBOM/签名验签、verify-files、artifact-mode 冒烟、release-gate、verify-stack、回滚/恢复）全部“未执行—需 release 环境”。只读现状：hygiene release **exit 1**（唯一 FAIL 缺 manifest，waived=0/skipped=2）、contract freeze **exit 0**（1.85.0/1.1.0 未漂移）、`render-release-images --check` **exit 2**（无 manifest）、fixture 检查不构成证据。**未生成 manifest/SBOM/签名/attestation/provenance，未打 tag/push/publish，未跑 release-gate/live verify-stack；RC 仍不可执行，release 仍 blocked by G-R1..R9；G0 NO-GO、G1 0/15 不变。** |
| P1-P2-T6 | Phase 2 | **G2 ARB 决策包**：S3–S6 / D-M0-1..9 逐项决策卡（docs-only） | ✅（决策包）/ G2 仍 unfrozen | [G2-ARB-DECISION-PACKET-2026-11-27.md](./G2-ARB-DECISION-PACKET-2026-11-27.md) + [P1-STATUS-2026-11-25.md](./P1-STATUS-2026-11-25.md)（Phase 2 §）：S1/S2 为事实勘误（`LubanFeatureType`/`opDsl` 21/21 含 `draft`、`opDsl.test.ts` 入 typecheck；不需 ARB）；S3–S6 为提议/未决/范围缩减（需 ARB）；D-M0-1..9 每项含问题/候选/v0 §15 建议/失败判据/回滚/依赖（S-G2-01、ARB、shared 流程）/影响仓/ARB 裁决点；权威顺序 ADR-G2-01 > v0、冻结计划条件 > 附录、契约变更走契约板、S6 sketch 缩减未批准；ARB 最小输入含 S-G2-01 **Not run** → 不能冻结。**G2 仍未冻结；ARB 未签字；G1 0/15；S-G2-01 Not run；未改 shared/FeatureType/RPC/schema/opDsl/包版本/代码；无签字/会议记录。** 链接 12/12；仅新增文档（T8 已提交），未 push。 |
| P1-P2-T7 | Phase 2 | C5 external lease AIRR（docs-only） | ✅（AIRR 提案） | [AIRR-C5](./AIRR-2026-11-27-C5-EXTERNAL-LEASE.md)：Proposed，未批准（owner/ARB 空白）；**C5 未实现**（仅既有 fail-closed 守卫，`EXTERNAL_LEASE_MODE=off`/`MS_INSTANCE_COUNT=1`；`shadow`/`enforce` 启动拒绝）；**LS-01..07 BLOCKED/未运行**；C7 reattach ≠ C5；无代码/迁移/配置/测试、无双实例证据；ADR 已由 P1-P3-T2 落盘为 Proposed（C5 仍未实现）；不勾 Gate、不宣称多实例/HA；未 push |
| P1-P2-T8 | Phase 2 | **Phase 2 收口**：T1–T8 状态/证据/阻塞与下一步（docs-only） | ✅（收口记录）/ 不勾 Gate | [P1-STATUS §15](./P1-STATUS-2026-11-25.md)：T1–T8 总表（状态/本地提交/证据/未证实）、Gate 不变（**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**）、C7 默认 off、C5 未实现（LS-01..07 BLOCKED）、B3 **4 unproven + 1 fail/security gap**（storage dev/default nginx；owner 决策）、release G-R1..R9 仍 blocked/RC 不可执行、G2 ARB 未签字；下两周剩余项（owner 角色/前置/证据/风险，不排期）；三份决策包登记（[Release](./RELEASE-DECISION-PACKET-2026-11-27.md)、[G2 ARB](./G2-ARB-DECISION-PACKET-2026-11-27.md)、[C5 AIRR](./AIRR-2026-11-27-C5-EXTERNAL-LEASE.md)）；`EXCEPTIONS.md` 27 条/`PEP_ROUTE_EXCEPTIONS=43` 不变；仅本地提交，未 push/tag/publish。 |
| P1-P2-S1 | Phase 2 | **B3 storage 安全修复**：WA baseline private ACL + dev `/azurite` 收敛（owner“立即修复”） | ✅（本地提交；dev/default 已加固；MS download/open 已证；release/live/生产账号/编辑器 UI/逐用户 ACL 未证） | [P1-STATUS §16](./P1-STATUS-2026-11-25.md) + [B3 §11.8](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md) + [AIRR](./AIRR-2026-11-27-WA-BASELINE-ACL-HARDENING.md)：隔离 `p1-p2-s1`（fresh Azurite + tracked dev nginx，loopback；live 未碰）。WA 新 baseline 容器 private；既有容器写入前 `setAccessPolicy(undefined, signedIdentifiers)`（signed id 保留），失败 fail-closed；backfill 默认 dry-run、`--apply` 幂等、只处理 `containertype=cloud-sqlite`、非 baseline skip、不删数据/不打印 key/SAS。真实生成/上传/read-back 4 MiB；ACL private；匿名直连 403、经 dev nginx 404、SAS/account key 200；tile 403/200/204 不回归；`= /azurite`/非 tile 404。**第二隔离栈 `p1-p2-s1-ms`（Hub `8cdeae1` + MS `132f3b0`，legacy admin 数据面）**：WA recovery 私有 baseline → Hub `state=initialized` → MS `downloadBriefcase`（briefcaseId 2/changeset 0）+ `openBriefcase` 成功、4,194,304 bytes；隔离 Azurite 侧 read SAS（`sp=rl`）200、匿名 403。**storage 由 fail 转 partial（dev/default 已加固）**；生产账号/release/live/逐用户 Hub ACL/tile 逐用户仍 unproven；编辑器 UI 由 P1-P3-T1 部分补齐（连接已证、tile 渲染未证）。WA 126/126、public 11/11、Vite 26/26、tsc 绿；`EXCEPTIONS.md` 27 条/`PEP_ROUTE_EXCEPTIONS=43` 不变；未勾 Gate、无 push（私有提交 `85a9760`/`40e1576`/`490ce82`/`e48e955`/`cb6d383`/`2c1c47d`/`9ee64f8`/`26dee6e`；评审修复：backfill ISO 时间戳、post-create 复读、Vite traversal 负例、harness 接受 dev/default 404、storage error 仅 name/code/status；public `7d95bd9b`/`0b879c6b`）。 |
| P1-P3-T1 | Phase 3 | **C7 部署形态 + CR-04/CR-06/pending-txn canary** | ✅（canary 任务；默认 off；不勾 Gate） | [P1-STATUS §17](./P1-STATUS-2026-11-25.md) + [AIRR-C7 §7.2e](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md) + [B3 §11.8](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md)：隔离 `p1-phase3-t1`（fresh PG/Redis/Azurite/Maildev；Hub `8cdeae1`/WA/MS `26dee6e`，MS 无代码改动；legacy 数据面）。edge 使用 **tracked** `deploy/release/nginx.conf` + `nginx-tls.conf.template`、临时自签 localhost 证书/域名/secret、生产 `apps/web/dist`、stand-in web/bff、Hub/WA 宿主进程——**不是 tracked release compose/生产 PKI**。**Release-edge app 29 recorded pass/1 fail（27 independent + 1 informational + 1 duplicate；harness 已 patch，未重跑）**：真实 HTTPS UI 登录、app 自身 `wss://`、101 `Path=/ipc;HttpOnly;SameSite=Strict;Secure`、native editor `已连接`、grace 内同 sessionId/briefcase reattach + cookie 轮换、nginx 2×101/0 `/ipc` 4xx；唯一 fail 为 `/login` SPA HTML 无 `Cache-Control`（header 观察；生产 `web-nginx.conf` SPA fallback 同缺，低优先级）；app 24 个 tile 请求（18 initial + 6 reattach）**全部 403、0×200**（未签名 fail-closed，**渲染未证**）；非 tile `/azurite` 404、未签名 403、过期 410 实测。**CR-04 21/21**：真实 MS 重启 + 旧 cookie → `unknown-token` 新 session、无 reattach、不同 session 文件、旧 dirty 文件保留 OpLog、Hub changesets `[1,2]` 不变。**CR-06 16/16**：真实双浏览器页面，旧 request 1001 不跨入新页面，新页面仅自有 2001。**Pending-txn 24/24**：committed dirty 保留、open direct-edit txn 不持久；grace drain 按设计 abandon direct-edit。Storage editor-UI 边界：private baseline + editor 连接已证，tile 渲染/逐用户 ACL 未证（storage 仍 partial）。默认 off、无产品代码改动、无 push；私有 MS 归档（路径不公开；P1-P3-T1）。 |
| P1-P3-T2 | Phase 3 | C5 Postgres external-lease ADR（Proposed，docs-only） | ✅（ADR 草案落盘）/ C5 仍 BLOCKED | [ADR-G1-C5-EXTERNAL-LEASE.md](./ADR-G1-C5-EXTERNAL-LEASE.md)：**Proposed；无 owner/ARB 签字；C5 未实现；LS-01..07 BLOCKED；P0-04 gate open**。决定 lease DB 拓扑/schema/迁移/DR、`now()` 时间语义与测试注入、acquire/renew/validate/release+epoch、`off/shadow/enforce` 与 `MS_INSTANCE_COUNT` 守卫、briefcase/session/manifest epoch 绑定与更高 epoch 新副本、写/push 屏障、超时/连接池/长操作/无 2PC、审计 sink（B7 v1 不覆盖；实施前登记例外或 B7 扩展）、LS-01..07/回滚/发布序列/非目标；T2 未改代码/迁移/配置/测试/shared/Hub，也未改 README/STATUS/board（由 T3 登记）；不勾 Gate、不宣称多实例/HA；未 push |
| P1-P3-T3 | Phase 3 | **Phase 3 收口**：T1–T2 状态/证据/阻塞与索引（docs-only） | ✅（收口记录）/ 不勾 Gate | [P1-STATUS §18](./P1-STATUS-2026-11-25.md)：T1（release-edge app 29 recorded/1 fail；CR-04 21/21；CR-06 16/16；pending-txn 24/24；tile 24×403；editor 连接/private baseline 已证、tile 渲染/逐用户 ACL 未证；默认 off）+ T2（ADR Proposed；C5 未实现；LS-01..07 BLOCKED；P0-04 open）；README 登记 C5 ADR 与 T1 证据；Gate 不变（**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**）；C7 默认 off；C5 仍 BLOCKED；storage 仍 partial；`EXCEPTIONS.md` 27 条/`PEP_ROUTE_EXCEPTIONS=43` 不变；仅本地提交，未 push/tag/publish |
| P1-P4-T1 | Phase 4 | **B1.2b/X-20 收窄**：既有 `/ipc`/`/ws` 每消息新鲜度门 | ✅（本任务完成；**X-20 仍 open**） | [P1-STATUS §19](./P1-STATUS-2026-11-25.md) + [AIRR-B1.2b §8](./AIRR-2026-11-23-B1.2b-WS-REVALIDATION.md)：`WS_AUTH_PER_MESSAGE_MAX_AGE_MS` 默认 **5000ms**（0=显式回滚）。过期消息在派发前先探针；`/ipc` 与 `/ws` 均覆盖；每 socket FIFO/探针合并；revoked 关闭 4401 且不派发；unavailable（429/5xx/网络）保持并按序派发、1×max-age 去抖；新鲜路径 0 探针。MS 本地提交 `f58892a`（首版代码+测试）、`ef09bb8`（首版脱敏 canary 归档）+ 评审修复提交（post-close no-entry 防漏派发、队列上限 64 条/4 MiB + 溢出 4408、空白配置默认、`/ws` 形状预校验；见 P1-STATUS §19.5）；无 Hub schema/RPC/shared 变更、无默认 C7/release/C5 变更。证据：定向 **22 files/263 tests**；全量评审后重跑 **180 files/1942 pass +1 expected +8 skip**（首次 4 个既有 native 15s 超时；flake 日志未归档）；tsc 0；真实隔离栈 canary **19/19**（Hub `8cdeae1` fresh 59/59、真实 login/JWT/session，MS 首版代码，故障注入仅 session-status；评审后未重跑）：A auth age≈6024ms 时 logout，随后消息触发探针，`/ipc`+`/ws` 4401，`/ipc` 在 logout HTTP 后 **10ms**（归档未独立记录 `/ws` 时间戳，harness 已改 per-socket `closedAt`）；操作 0 响应帧且日志无标记（B 上同操作控制标记可见）；B 不受影响；注入 429/503/reset 均保活并派发；恢复后 logout 被下一次探针发现。**剩余 gap：空闲 socket 不发消息时仍只由周期探针关闭（5.5s 实测仍打开；产品默认约 30s），故 X-20 未关闭**；关闭需 ≤5s 周期/主动关闭/推送，属 load/owner 决策，本次未改默认周期；队列上限是内存 fail-closed 兜底，不是传输层 backpressure。`EXCEPTIONS.md` X-20 保持 open（描述更新）；未碰 live、未 push/tag/publish、不勾 Gate。 |
| P1-P4-T2 | Phase 4 | **B4/B6 路由级覆盖审计与决策包（docs-only）** | ✅（审计包；非批准） | [B4-B6-ROUTE-COVERAGE-2026-11-28.md](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：scoped 98 公开 mutation handler/97 path；`@RequireAction` **50**（RT 50/50、B4U 30/50、live 1/50）；B6 service-enabled **27**（22 公开 + 5 internal；21 按注册顺序可达，1 checkpoint 遮蔽）；live service+OBO **7/19**；官方 **67**（46 精确 + 3 变体 + 18 未实现：storage 17 + accept 1）；49 SDK/本地扩展；默认 B4 legacy/manage_compat、B6 off；X-21/X-27 open；**PEP 当前 42**（公开旧口径 43 为误写）；owner D-1..D-12、C0–C10。**不宣称 B4/B6 完成/激活。** |
| P1-P4-T3 | Phase 4 | **Release-edge tile signing AIRR（Proposed，docs-only）** | ✅（AIRR 提案；未批准/未实现） | [AIRR](./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md) + [CCB-20261128-001](./CONTRACT-CHANGE-BOARD.md)：**Proposed**；私有 MS tile storage wrapper 对 canonical iModel scope `/azurite/<account>/<iModelId>` 签名；nginx `secure_link_md5` 由 `$uri` 改为 account/iModel captures；TTL 300s（60–300）、30s refresh margin、same-secret coordinated rotation（supersedes RELEASE-EDGE §4.1）、public secret regex gate、traversal/non-GET/case 测试；iModel-scoped bearer（非逐用户/逐对象）；当前 release tile **24×403（0×200）**，无实现/无 release 宣称；不勾 Gate。 |
| P1-P4-T4 | Phase 4 | **Phase 4 收口**：T1–T3 状态/证据/阻塞与索引（docs-only） | ✅（收口记录）/ 不勾 Gate | [P1-STATUS §20](./P1-STATUS-2026-11-25.md)：T1（X-20 收窄但仍 open）、T2（B4/B6 路由审计；PEP 42）、T3（tile AIRR + CCB Proposed）；README/EXCEPTIONS/B3 对齐；Gate 不变（**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**）；C7 默认 off；C5 Proposed/BLOCKED；storage partial；release blocked/RC 不可执行；`EXCEPTIONS.md` 27 条；仅本地提交，未 push/tag/publish |
| P1-P5-T1 | Phase 5 | **checkpoint 路由收敛**：公共 GET/PUT 单一权威 + guard 语义 | ✅（实现 + Hub 单测/HTTP 路由测试；非 live） | [P1-STATUS §21](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.4/§6](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：删除 `NamedVersionsController` 上重复的公共 `GET/PUT .../checkpoint` handler，`CheckpointsController` 成为唯一权威；`PUT` 接受 user JWT（`IMODELS_MANAGE`；action 模式 `version.write`）或签名 MS service（`data.checkpoints.write`，经显式 default-deny `servicePrincipal: 'route-scope-authorized'` opt-in）；`PUT` 单独 `allowLegacyApiKey:false`，共享 `X-API-Key` + user JWT 不再绕过写 RBAC，两个 guard 均遵守且无其他路由设置；`GET` 保留既有 shared-key legacy（X-27），但新增 CheckpointsController 类级 `JwtUserValidationGuard`（user JWT 必须映射现有 user 行；收紧非扩权）。行为差异：畸形 UUID 400；named-version `PUT` 不再校验 ignored body。证据：checkpoint route proof specs + Hub 全量 200 suites/1908 tests、build/lint clean；**无 live HTTP canary** |
| P1-P5-T2 | Phase 5 | **官方 path/method 变体补齐**：image/group/favorites | ✅（实现 + 测试；非 live；语义缺口保留） | [P1-STATUS §21](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.6/§3.7/§3.9/§3.12](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：新增 `DELETE /itwins/{id}/image`（先删 `itwins/{id}/images/`，再在同一 DB 事务中清除 typed `itwin_images` rows 与 scalar `itwins.image`/`imageName` 列；host 缺失 404 `iTwinNotFound`，仅两者都缺失才 404 `ImageNotFound`，scalar-only/typed-only 204；`GET /itwins/{id}/image` 缺失 iTwin 现返回 coded `iTwinNotFound` body（status 404 不变；此前 plain 404）；prefix 用 raw path UUID，跨大小写可 orphan blob（无跨租户；私有 backlog）；测试安装真实 `ErrorSanitizationFilter` 断言 `res.body.error.code`，畸形 UUID 400；事务/顺序仅 mock EntityManager 单测，无真实 DB；既有 per-image DELETE 仍 row-only 且留 blob）、`DELETE /accesscontrol/itwins/{id}/members/groups/{groupId}`（204、`ITWINS_MODIFY`、group soft-delete + cache invalidation；detach vs soft-delete 语义不等价；直接 user-member 行残余）、`PUT /imodels/favorites/{id}`（204、同 `IMODELS_WEBVIEW` guard、仅串行幂等（先查后插；并发 PUT/POST 可撞唯一约束 500，私有 backlog）；未挂 `ParseUUIDPipe`（非 UUID id 可能 500；既有 POST/DELETE 同模式；非新增 B4/B6 失败）；`POST` 保留 alias）。官方变体 3→0；**语义不宣称全覆盖**（官方 singular image vs Hub typed+scalar、image GET/PUT 仍发散、group detach 差异）；无 live canary |
| P1-P5-T3 | Phase 5 | **复核与收口**：计数/测试/文档/边界检查（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §21](./P1-STATUS-2026-11-25.md)：Hub 全量 **200 suites / 1908 tests passed**、build/lint clean、定向 image/group/favorites/checkpoint specs；当前 **100/100** 公开 mutation、`@RequireAction` 50、无 action 50、service 22/27、公开 service 注册可达 **22/22**、B4 live **1/50**、B6 live **7/19**、官方 **67 = 49 精确 + 0 变体 + 18 缺失**、Hub 扩展列表 48（与官方语义重叠，不可相加）；PEP 42、`EXCEPTIONS.md` 27；**无 live-stack/e2e canary**；B4/B6 未完成/未激活 |
| P1-P6-T1 | Phase 6 | **四族隔离 live canary**：checkpoint/image/group/favorites | ✅（隔离真实 HTTP；非完整矩阵/生产） | [P1-STATUS §22](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.4/§3.6/§3.7/§3.9](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：`p1-p5-canary` fresh Postgres/Redis/Azurite/Maildev、Hub Phase 5+6、ordered migrations 59/59、真实 JWT/ACL/service clients。checkpoint：admin 404 handler-reached、outsider 403、valid key 403（`legacy_api_key_denied_by_route`）、signed service 404、checkpoint-worker 401 deviation、anonymous 401、malformed UUID 400、无行写入。image：multipart PUT 200（typed 1→2、prefix 2 blobs）、aggregate DELETE 204（typed/scalar 清零、prefix 0、`deleted 2/2`）、repeat 404、per-image row 0 但 1 blob。group：DELETE 204、GET/repeat 404、cross-iTwin 404 且 B 200、cache evicted、direct member viewer 200。favorites：editor/viewer 204、repeat 204 一条、POST alias 204、outsider 403、每用户一行。**B4 full-success 1/50、B6 service+OBO 7/19、B4U 30/50 不变；无 MS/BFF/browser/release。** |
| P1-P6-T2 | Phase 6 | **Image upload sanitizer 修复 + 重跑**：`InputSanitizationPipe` | ✅（修复 + tests + image route live） | [P1-STATUS §22](./P1-STATUS-2026-11-25.md)：首次 canary 发现全局 pipe 把 multer `file.buffer` 转 plain object → 500 `contentLength cannot be null or undefined`；修复保留 Buffer/ArrayBuffer/views/Date/readable streams、sanitize 其他对象，custom strings/classes 不再绕过。pipe spec **33/33**；pipe+image **4 suites/58 tests**；Hub 全量 **200 suites / 1914 tests**；build/lint clean；image upload/aggregate DELETE live 通过，事务/顺序/blob 由真实 Postgres/Azurite 证明。**只 live 了 iTwin image upload；树内 4 个 `@UploadedFile` 路由其余 3 个未 live；per-image blob 债务仍在。** |
| P1-P6-T3 | Phase 6 | **归档、复核与文档**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §22](./P1-STATUS-2026-11-25.md)：四族 live 结果归档/复核；审计/STATUS/board/README 更新；计数保持 100/100、50 action、50 no-action、22/27、22/22、官方 49+0+18、PEP 42、EXCEPTIONS 27；B4 1/50、B6 7/19；**Gate 不变**；残留 G-X6 addGroupMember 500、per-image blob、prefix 大小写、favorites 并发/ParseUUIDPipe；仅本地提交，未 push |
| P1-P7-T1 | Phase 7 | **G-X6 修复**：addGroupMember duplicate direct-member 500 | ✅（实现 + targeted tests） | [P1-STATUS §23](./P1-STATUS-2026-11-25.md)：先读 group membership + convenience direct member、只写缺失行；repeat 返回 existing direct member 且不重写 roleIds；soft-deleted direct member reactivation 清 `deletedAt`、保留 stored email（无 raw userId 覆盖）、清空旧 roleIds；missing/empty/whitespace/non-string groupId/userId 400 before repository reads；valid-but-wrong/cross-iTwin 404 无 mutation；cache invalidation 覆盖 idempotent success/reactivation/validation 后失败。targeted **8 suites/67 tests**；build/lint clean。残留：concurrent first add 未测/可 race；sibling direct-member re-add paths G-X7/open（私有 backlog 6，不是 G-X6 重开）。 |
| P1-P7-T2 | Phase 7 | **G-X6 isolated live canary + 收口** | ✅（53/53 live + docs-only） | [P1-STATUS §23](./P1-STATUS-2026-11-25.md)：隔离 fresh Postgres/Redis/Azurite/Maildev、Hub source with fix、ordered migrations 59/59、真实 JWT/ACL；live **53/53**（main 36/36 + supplemental 17/17）。existing direct editor + new group 201（repeat 201 无重复）；soft-deleted reactivation 201（email `editor@canary.local` preserved、roleIds empty、access 200、cache no old manage）；second reactivation 无重复；cross-iTwin/missing 404 无 mutation；outsider 403；HTTP 500 count 0；validation 400 无 mutation/cache change。**G-X6 closed**；concurrent first add 与 sibling paths 仍开放（G-X7/私有 backlog 6）。Hub 全量 **203 suites / 1944 tests**；build/lint clean；B4 1/50、B6 7/19、B4U 30/50；计数/PEP 42/EXCEPTIONS 27 不变；无 MS/BFF/browser/release；Gate 不变；仅本地提交，未 push。 |
| P1-P8-T1 | Phase 8 | **G-X7 修复**：sibling direct-member re-add 500 | ✅（实现 + targeted tests） | [P1-STATUS §24](./P1-STATUS-2026-11-25.md)：原因：`POST /accesscontrol/itwins/{id}/members/users` 与 `POST /itwins/{id}/members` 无条件创建 direct row，soft-deleted row 仍占用 `UNIQUE(iTwinId,userId)`，re-add 500；active duplicate/identity alias 也可能分叉。修复：active direct member/owner（resolved userId + normalized email）→ 409 facade-style conflict 无 write；soft-deleted reactivation 清 `deletedAt`、应用 requested email/roleIds、不复活旧 roles；legacy alias canonicalize numeric userId；emails trim+lowercase/userIds trimmed；service-level invalid IDs 400、HTTP DTO invalid bodies 422；23505 race re-read → 409（unattributable 仍 500）；webhook enqueue failure 不把成功 add 变错。targeted **5 suites/49 tests**；build/lint clean。残留：unattributable 23505/multiple alias rows one restored/historic email not backfilled/owner legacy alias missed/group-add concurrency/422 status（私有 backlog 5；G-X7 closed）。 |
| P1-P8-T2 | Phase 8 | **G-X7 isolated live canary + 收口** | ✅（43/43 live + docs-only） | [P1-STATUS §24](./P1-STATUS-2026-11-25.md)：隔离 fresh Postgres/Redis/Azurite/Maildev、Hub source with fix、ordered migrations 59/59、真实 JWT/ACL；live **43/43**。active duplicate/owner 409 无 write；case-normalized email + padded userId 409（one normalized row/0 untrimmed）；soft-delete 后 uppercase email re-add 201（lowercase email、Viewer role、outbox 1、access 200/cache without old manage）；legacy email-keyed alias canonicalized numeric；facade 409/201/403；V1–V8 422；parallel 201+409 one row；G-X6 smoke 201/201；HTTP 500s 0。**G-X7 closed**；residual unattributable 23505/multiple alias one/historic email not backfilled/owner legacy alias missed/group-add concurrency/422（私有 backlog 5）。Hub 全量 **206 suites / 1980 tests**；build/lint clean；B4 1/50、B6 7/19、B4U 30/50；计数/PEP 42/EXCEPTIONS 27 不变；无 MS/BFF/browser/release；Gate 不变；仅本地提交，未 push。 |
| P1-P9-T1 | Phase 9 | **B4 C1 action+write 隔离 canary** | ✅（5/50 exercised；25/25 action） | [P1-STATUS §25](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §6/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：fresh Postgres/Redis/Azurite/Maildev、59/59、Hub Phase 8 merged、`E2E_AUTO_INIT=true` test initializer only、checkpoint generation off、真实 JWT/ACL/share/service token。5 条代表 routes：changeset create 201、briefcase PATCH 200、changeset group 201、changeset PATCH 200、version.write checkpoint 404 auth-reached；viewer/outsider 403。**action 25/25、legacy+write 42/42、4/50 2xx + 1/50 auth-only = 5/50 exercised**；B4U 30/50、B6 7/19 不变；HTTP 500s 0；tests 206/1980（Phase 9 时点）no code changes。**元数据更正：`PATCH /imodels/{id}` 是 doc.write，不是 doc.manage；doc.manage 在 PATCH changeset 实测。C1 only；Phase 9 时 C2/C3/C4 未跑（C4 后由 Phase 10 采样 36/36）。** |
| P1-P9-T2 | Phase 9 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §25](./P1-STATUS-2026-11-25.md)：C1 results/DB/audit/OBO 归档；审计/STATUS/board/README 更新；B4 live full-success 4/50、exercised 5/50；B4U 30/50、B6 7/19；tests 206/1980（Phase 9 时点，no code changes）；PEP 42、EXCEPTIONS 27；Gate 不变；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P10-T1 | Phase 10 | **ServiceAuthGuard conflict fix + B6 C4 service-token 隔离 canary** | ✅（C4 采样 36/36；非全 C4 矩阵） | [P1-STATUS §26](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §6/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：先复现并修复 `ServiceAuthGuard` 在 `allowBearerServiceToken:true` 路由同时接受 `X-Service-Token` + Bearer 的歧义；验证前 401 `conflicting_service_credentials`，不进入 handler/principal、不写 token/query guard 日志；单凭证/非 opt-in 不变。fresh Postgres/Redis/Azurite/Maildev、59/59、真实 JWT/ACL/service clients、TTL=300（valid 300–900；TTL=1 invalid，未使用）；**36/36** service-token 负例/边界（scope/service、shared-key fallback、user-only route、disable/re-enable、rotate、双凭证/malformed/empty Bearer、query sentinel、expiry）；clients final both enabled；checkpoint job side effect 0；token/secret log hits 0。**B4 4/50、5/50、B4U 30/50、B6 7/19 不变；C4 负例不增加 7/19；tests 206/1990（Phase 10 时点）。** residual：generic pino access log 仍输出 originalUrl/query（pre-existing；测试无 token 泄露）；C4 仅采样；C2/C3 未跑；owner-route/KMS 分别属 C3/C9 未完成；错误 alg 仍无 live 证据；无 MS/BFF/browser/release；未 push。 |
| P1-P10-T2 | Phase 10 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §26](./P1-STATUS-2026-11-25.md)：C4 results/guard fix 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50、B6 7/19 不变；tests 206/1990（Phase 10 时点）；PEP 42、EXCEPTIONS 27；Gate 不变；C4 仅采样、C2/C3 未跑；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P11-T1 | Phase 11 | **image/favorites 卫生修复 + 隔离 live** | ✅（live 49/49；非完整矩阵） | [P1-STATUS §27](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.6/§3.7/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：per-image iTwin DELETE 注入 StorageService，path-iTwin 绑定后仅删 row 的 storagePath（必须在 `itwins/{iTwinId}/images/` 下且单一安全对象名）；missing/blank path 或 missing blob 删 row；非 404 storage failure 留 row；foreign/traversal fail-closed；cross-iTwin/missing 404 不触 storage。favorites 5 条 write 的 `ResourceAccessGuard` 前加 route-scoped `UuidParamGuard`（loose UUID 8-4-4-4-12），malformed/missing 400 `id must be a UUID` before auth/DB；`addToFavorites` 并发 23505→幂等 204（仅该路径）。隔离 live **49/49**（image 23 + favorites 26）：2 uploads→删 row+blob/第二条 0/0、missing blob 204、cross-iTwin 404、Azurite stop 500 row retained/restart 204、traversal fail-closed 500 row retained、aggregate DELETE 204；5 条 malformed 400/0 mutation、valid/repeat/parallel 204 一行、deprecated aliases 204、outsider 403。**B4 4/50、5/50、B4U 30/50、B6 7/19 不变；Phase 11 时点 tests 207/2016；targeted 9/165。** residual（Phase 14 后更新）：系统性 guard-before-pipe UUID 已由 Phase 12 关闭；briefcaseId/resourceId 500 已由 Phase 13 关闭；image prefix 大小写与 aggregate trailing slash 已由 Phase 14 关闭；group default-viewer、23505 SQLSTATE-only、uppercase orphan narrow caveat；C2/C3、完整 image/favorites 矩阵未跑；无 MS/BFF/browser/release；未 push。 |
| P1-P11-T2 | Phase 11 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §27](./P1-STATUS-2026-11-25.md)：image/favorites 49/49 results 与 source fix 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50、B6 7/19 不变；tests 207/2016（Phase 11 时点）；PEP 42、EXCEPTIONS 27；Gate 不变；C2/C3、完整 image/favorites 矩阵未跑；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P12-T1 | Phase 12 | **系统性 guard-side UUID + branch 1 follow-up + 隔离 live** | ✅（live matrix；非完整 C2/C3） | [P1-STATUS §28](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.8/§3.9/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：shared loose-UUID helper；ResourceAccessGuard 在 authorization DB 前校验 itwin/iModel/repository path params（missing 404；present malformed 400）；SystemAgentOrResourceGuard branch 3 同样；ActionAccessGuard action+dual action mode 校验 iModel→400（无 observation/resolver）；signed service branch 1 在 scope/pin 后校验（wrong scope/pin precedence 401/403；malformed 400），branch 2/legacy 不变；favorites UuidParamGuard 重构为 shared helper。隔离 live：legacy malformed iModel 400/nonexistent 404/existing 200、viewer 200/outsider 403；malformed iTwin 400/valid nonexistent 403（RBAC-before-404 decision）、editor/viewer 200/200/outsider 403；malformed repository 400/nonexistent 404；action malformed PATCH `/imodels/not-a-uuid` 400 无 resolver/observation 7/7；signed service malformed changesets/briefcases 400、valid 200、wrong scope 403、wrong pin/invalid token 401；guard-covered 0 UUID SQL/22P02/QueryFailed；token/secret logs 0。**service iTwin/repository N/A live（unit/synthetic only）；B4 4/50、5/50、B4U 30/50、B6 7/19 不变；Phase 12 时点 tests 209/2064。** residual（Phase 14 后更新）：briefcaseId/resourceId 500 由 Phase 13 关闭；image prefix/trailing slash 由 Phase 14 关闭；valid nonexistent iTwin 403 decision、group default-viewer、23505 SQLSTATE-only、uppercase orphan narrow caveat；C2/C3、完整 matrix 未跑；无 MS/BFF/browser/release；未 push。 |
| P1-P12-T2 | Phase 12 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §28](./P1-STATUS-2026-11-25.md)：P12 live matrix/source fix 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50、B6 7/19 不变；tests 209/2064（Phase 12 时点）；PEP 42、EXCEPTIONS 27；Gate 不变；C2/C3、完整 matrix 未跑；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P13-T1 | Phase 13 | **briefcase/resource/facade malformed-ID 修复 + 隔离 live** | ✅（57/57 live；非完整矩阵） | [P1-STATUS §29](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.2/§3.13/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：briefcase UUID-only GET/PATCH/keep-alive/release/sync malformed→400 before service/DB；`DELETE /:briefcaseId` 保留 all-digit pool-number 与 UUID，malformed→400；numeric locks briefcaseId 语义不动；checkpoint 已用 ParseUUIDPipe；repository resourceId 与 iTwin facade resourceId 400；8 条 facade repositoryId 400；关闭该区域最后已知 malformed-ID 500 surface。隔离 live **57/57**：fixed-route malformed 400；valid/nonexistent 200/404/204；numeric pool DELETE 204；release state mutation；facade 8/8 400；briefcase/resource regression smoke；**该 surface 无当前 residual 500**；fixed-route UUID SQL/invalid-UUID/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；仅 legacy auth mode。**B4 4/50、5/50、B4U 30/50、B6 7/19 不变；Phase 13 时点 tests 214/2111。** residual（Phase 13 时点）：image prefix/trailing slash 后由 Phase 14 关闭；group default-viewer、23505 SQLSTATE-only；C2/C3、完整 matrix 未跑；无 MS/BFF/browser/release；未 push。 |
| P1-P13-T2 | Phase 13 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §29](./P1-STATUS-2026-11-25.md)：57/57 live 与 source fix 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50、B6 7/19 不变；Phase 13 时点 tests 214/2111；PEP 42、EXCEPTIONS 27；Gate 不变；C2/C3、完整 matrix 未跑；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P14-T1 | Phase 14 | **image storage hardening：lowercase keyspace + aggregate DELETE per-row blob cleanup + trailing-slash 404 + 隔离 live** | ✅（35/35 live；非完整 image matrix） | [P1-STATUS §30](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.6/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：`StorageService.getiTwinImagesPrefix`/`getiTwinImagePath` 将 iTwin UUID 小写化，upload 与 prefix sweep 共享 canonical keyspace；aggregate DELETE 在 canonical prefix sweep 外删除每行 `storagePath`（managed prefix + 单一安全对象名），均在 DB 事务前；null/blank 跳过、missing blob absent、unsafe/foreign fail-closed、非 404 storage failure DB intact、`storagePath` 不暴露 DTO；trailing-slash `/itwins/:id/image/` handler-level 404 before state/storage/DB，normal `/image` 204。隔离 live **35/35**：mixed-case upload 200/canonical lowercase path/lower prefix 1/upper 0；GET 200；aggregate DELETE lowercase 204 且 typed/scalar/lower/upper 0、repeat 404；historical mixed-case row 204/row+mixed+lower 0；trailing slash 404 row+blob retained、normal 204/0/0；NULL/blank 204；missing blob 204；traversal 500 fail-closed retained then recovered；Azurite stop 500 DB intact/restart 204/0/0；final rows 0/itwins blobs 0/uppercase orphans 0；invalid UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；仅 legacy auth mode。**B4 4/50、5/50、B4U 30/50、B6 7/19 不变；targeted 1 suite/26 tests；Phase 14 当前 tests 214/2123。** residual：窄 caveat（无 `itwin_images` 行的 uppercase orphan blobs 可能绕过 lowercase sweep；row-referenced historical blobs 已处理）、group soft-delete/direct-member default viewer、23505 SQLSTATE-only；C2/C3、完整 image matrix 未跑；无 MS/BFF/browser/release；未 push。 |
| P1-P14-T2 | Phase 14 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §30](./P1-STATUS-2026-11-25.md)：35/35 live 与 source fix 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50、B6 7/19 不变；tests 214/2123；PEP 42、EXCEPTIONS 27；Gate 不变；residual：group、23505、uppercase orphan caveat；C2/C3、完整 image matrix 未跑；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P15-T1 | Phase 15 | **B6 C3 briefcase owner-route enforce/shadow 矩阵 + 隔离 live** | ✅（enforce 6/6；43/43 checks；非完整 C3） | [P1-STATUS §31](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.2/§4/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：fresh stack、migrations 59/59、`E2E_AUTO_INIT` test initializer、真实 service token + OBO；同一 DB 先 enforce 后 shadow 重启。enforce 6/6 distinct briefcase owner routes、**43/43** checks：create OBO+body editor 201 owner=editor1、body other 403、service-only 403 `attribution_required`、cross-OBO 403 `imodel_mismatch`、viewer 403 `insufficient_scope`、OBO without service token 401；acquire OBO 201 owner、other/cross/service-only 403/401；PATCH owner 200、other OBO 403 `Not your briefcase`、service-only 403、malformed 400、missing 404；keep-alive owner 204 + lastUsedAt advanced、other/service-only 403；release owner 200 inactive、second 409、other/cross/service-only 403/401；DELETE UUID 204、numeric pool 204、other/service-only 403。DB owner=editor1、actorType=`user_via_service`、actorUserId=3、actorServiceName=`service:modeling-server`；releases inactive；deletes soft-deleted 且带 actor fields。**Deviation：** OBO create 无 body userId 预期 401、实际 201 owner=editor1（未满足预期，不计 401 pass）。**Audit gap：** `write_audit_events` 只有 create（4）/acquire（4），无 update/release/delete rows。**Shadow 23/23** 仅记录 residual：body-authoritative create、acquire/release service-only/OBO/cross 401、PATCH/keep-alive/DELETE 无 owner check（200/204/204）；不宣称 shadow 修复。**combined B6 live 9/19 composed（6 briefcase + lock 1 + changeset 2）；tests 214/2123（no code changes）；invalid-UUID SQL/QueryFailed/22P02 0；token/secret logs 0。** 证据：脱敏 live 43/43 + shadow 23/23；6/6 distinct；无私有路径/SHA。残留：shadow residual、audit update/release/delete gap、OBO no-body create 201 deviation、C3 locks/changeset/NV 未跑；无完整 C3/B6/Gate；未 push。 |
| P1-P15-T2 | Phase 15 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §31](./P1-STATUS-2026-11-25.md)：43/43 enforce + 23/23 shadow residual、DB/audit/deviation 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50 不变；B6 9/19 composed；tests 214/2123（no code changes）；PEP 42、EXCEPTIONS 27；Gate 不变；residual：shadow body-authoritative、update/release/delete audit gap、C3 locks/changeset/NV 未跑；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P16-T1 | Phase 16 | **B6 C3 lock owner-route matrix + `POST /locks` ownership fix + 隔离 live** | ✅（enforce 8/8；62/62 checks；非完整 C3） | [P1-STATUS §32](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.3/§4/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：先修复真实 security blocker：`POST /locks` 曾接受 signed service token + another user's OBO 并在他人 briefcase 创建 lock（201）；修复为 effective requester（OBO/JWT）+ existing P0-B2 owner check；other-user/missing identity 403 no row；numeric pool IDs 保留；shadow service-only/other-user create 现 403（此前 201）。enforce **62/62** checks、8/8 lock routes：PATCH /locks 200；POST /locks 201 owner、other OBO 403 no row、service-only 403、cross-OBO 403、viewer 403、missing service 401、missing briefcase 404、numeric pool 201；batch 201；release-chunk 200；PATCH /locks/:lockId 200；release 201；release-all 204；DELETE 204；其余 negatives 403/401。DB 9 rows 全 owner userId=3（editor1），无 other-user row；`write_audit_events` 仅 acquire ×8，无 lock actions。shadow 24/24 observations 全 fail closed 403（residual，不是 passes）；initial harness undefined lock-ID bug 的 500/invalid-UUID SQL 已披露，final clean logs 0。**combined B6 live 16/19 composed（6 briefcase + 8 locks + 2 changeset）；tests 215/2133；invalid-UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；backlog 2（group + lock audit-event gap）。** 证据：脱敏 live 62/62 + shadow 24/24 observations；8/8 distinct；无私有路径/SHA。残留：shadow observations 不是 owner-route passes；lock audit actions 缺失；ownership blocker 已修复但需回归；C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups 未跑；无完整 C3/B6/Gate；未 push。 |
| P1-P16-T2 | Phase 16 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §32](./P1-STATUS-2026-11-25.md)：ownership fix、62/62 enforce、24/24 shadow observations、DB/audit 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50 不变；B6 16/19 composed；tests 215/2133；PEP 42、EXCEPTIONS 27；Gate 不变；residual：lock audit gap、shadow observations residual、C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups；backlog 2；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P17-T1 | Phase 17 | **changeset owner-route + `/file` 修复 + 隔离 live** | ✅（enforce 29/29；5 handlers；非完整 C3/B6） | [P1-STATUS §33](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §3.1/§4/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：先修复 security blocker：changeset create/file/complete/locks-release 缺少 owner assertion，service+OBO other user 可操作另一用户 changeset（`POST /file` 201 on editor1's changeset）；fix effective requester（OBO else JWT；service alone 永不是 user）+ ownership via briefcase owner；create 在 transaction/chain/audit 前检查；file/complete POST/PATCH/locks-release/generic PATCH state=fileUploaded 同一 assert；other-user/service-only/missing identity 403；missing briefcase 404；duplicate 409；second root/missing/non-head parent 422 不变。**`/file` functional fix：** 不再更新 immutable filePath/fileName/fileSize/state；owner different legacy fileName 201 existing path；fileSize mismatch 409 `ChangesetFileSizeMismatch`；missing filePath 409 `ChangesetFileDescriptorMissing`；sealed 409 `ChangesetAlreadySealed`（registry 注册，production nested error.code 已测）。enforce **29/29**；DB 15 changesets（4 fileUploaded），locks released by editor1；audit 仅 acquire ×1 + changeset.create（14 user_jwt + 1 user_via_service），无 file/complete/locks-release rows；shadow **24/24 observations**（service-only create/file/complete/locks-release 403；owner OBO file/complete/create/release 403 in shadow；owner JWT succeeds；residual，不是 passes）。**combined B6 live 19/19 composed（6 briefcase + 8 locks + 5 changeset handlers）；tests 217/2174；token/secret/invalid-UUID/22P02/QueryFailed/append-only 0；隔离栈清理、live hashes 未变；backlog 3（group + lock audit-event gap + changeset file/complete/locks-release audit gap）。** 证据：脱敏 live 29/29 + shadow 24/24；5 handlers；无私有路径/SHA。残留：shadow observations 不是 passes；changeset audit rows 缺失；C3 NV/extended-data/groups 仍 user-only/unrun；无完整 C3/B6/Gate；未 push。 |
| P1-P17-T2 | Phase 17 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §33](./P1-STATUS-2026-11-25.md)：owner/`/file` fixes、error-code registry、29/29 enforce、24/24 shadow observations、DB/audit 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50 不变；B6 19/19 composed；tests 217/2174；PEP 42、EXCEPTIONS 27；Gate 不变；residual：lock/changeset audit gaps、shadow observations、C3 NV/extended-data/groups unrun；backlog 3；无 MS/BFF/browser/release；未 push/tag/publish。 |
| P1-P18-T1 | Phase 18 | **B4 C2 deny-side/guard-allow matrix** | ✅（50 PASS；不是 full C2） | [P1-STATUS §34](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §1.4/§2/§6/§8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：isolated action+write canary（AUTHZ_ACTION_METADATA=action、AUTHZ_WRITE_SEMANTICS=write、AUTHZ_ENFORCE=off、attribution shadow、真实 JWT/ACL）；50 条固定 `@RequireAction` 路由机械提取自 PEP route-metadata test。Viewer JWT 403 `Forbidden`/`insufficient_permission` 50/50；outsider JWT 同 50/50；admin/owner JWT non-403 50/50（guard-allow only）。Admin status 18×422、18×404（ChangesetNotFound 6、generic 6、BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、2×201、2×200、2×400；12 admin 2xx 是 guard outcomes，不是 business success。分类 50 PASS/0 DEVIATION/0 FAIL/0 N/A；100 expected action-deny log lines、0 resolver errors。证据：脱敏 live 50/50 deny + 50/50 admin guard-allow；无私有路径/SHA。残留：仅 deny-side/guard-allow；full C2 business allow/deny per-route 未跑；admin statuses 不是 business success；B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；C1/P15/P16/P17 allow evidence 独立；no service-token/OBO；未 push。 |
| P1-P18-T2 | Phase 18 | **归档与文档收口**（docs-only） | ✅（验证 + 收口）/ 不勾 Gate | [P1-STATUS §34](./P1-STATUS-2026-11-25.md)：50-route catalog、deny-side、admin guard-allow、status distribution 归档；审计/STATUS/board/README 更新；B4 4/50、5/50、B4U 30/50 不变；C2 deny 50/50 + admin guard 50/50；B6 19/19；tests 217/2174（no code changes）；PEP 42、EXCEPTIONS 27；Gate 不变；residual：full C2 business allow/deny、C3 NV/extended-data/groups 未跑；未 push/tag/publish。 |
| P1-P19-T1 | Phase 19 | **NV DELETE 修复 + B7 同事务 write audit + 19B canary** | ✅（source fix + audit + 19B；不是完整 C2/B4/B6） | [P1-STATUS §35](./P1-STATUS-2026-11-25.md) + [B4-B6 审计 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：`DELETE /imodels/{id}/namedversions/{versionId}` 缺失/已软删除版本返回 **404 `NamedVersionNotFound`**，不再静默 204；顺序 204→404、并发 204+404、一个软删除行/一个 delete 事实。B7 同事务 `write_audit_events` 覆盖 `named_version.create/update/delete` + `changeset.complete`；PATCH/DELETE NV 与 generic PATCH changeset opt-in `WriteAttributionGuard`，默认 off/legacy；归因开启时缺审计基础设施对 NV/changeset create+complete/briefcase create+acquire fail-closed。19B（最终 SQL predicate 前）：action+write **25/26**（checkpoint-worker 401 route-pin deviation，不是 pass）、legacy+write **24/24**；NV admin/editor 201/200/204，viewer/outsider 403；checkpoint admin/editor 409 handler-reached、missing 404；**无成功 checkpoint write**。19B audit 24 行（nv.create 13、update 4、delete 4、changeset.complete 1、changeset.create 1、briefcase.acquire 1），seq/prevHash 有效；missing DELETE 零审计；runtime numeric `actorSessionId` vs DB varchar canonicalization residual。Tests 219/2192；build/lint 0；B4 7/50 2xx、8/50 exercised（composed）、B4U 30/50；B6 19/19 composed 不变；backlog 2；Gate 不变。残留：full C2 business allow/deny 未跑；checkpoint 无成功写；NV/extended-data/groups 仍 user-only；B7 不是 WORM；未 push。 |
| P1-P19-T2 | Phase 19 | **19C focused delete/complete + 归档与文档收口**（docs-only） | ✅（19C focused + 收口）/ 不勾 Gate | [P1-STATUS §35](./P1-STATUS-2026-11-25.md)：最终 `deletedAt IS NULL` 源码下顺序 DELETE **204→404**、并发 **204+404**、无 500、各一个审计事实；missing UUID 404 零审计；generic `PATCH /changesets/{id}` `fileUploaded` 首/重复 200 且恰好一个 `changeset.complete` 事实；**10 audit rows**，seq/links 有效；HTTP 500/invalid-UUID SQL/QueryFailed/22P02/append-only 0；隔离栈清理、live hashes 未变。归档/更新 P1-STATUS §35、B4-B6 §8.3、TEAM-BOARD、master、B6 classification、docs/README；tests 219/2192；B4 7/50/8/50；B6 19/19 composed 不变；backlog 2（group + lock/locks-release audit gap；`/file` initiate 是 read/presign 不计入）；Gate 不变；未 push/tag/publish。 |
| P1-P20-T1 | Phase 20 | **20C extended-data/groups full live matrix** | ✅（119/119 action+write；119/119 legacy；不是完整 C2） | [P1-STATUS §36](./P1-STATUS-2026-11-25.md) + [B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：最终 route source；16 routes = NV 3 reference + extended-data 6 + groups 7；admin/editor business 2xx all、viewer/outsider 403 all；missing/malformed/invalid/duplicate 4xx 或预期 idempotent 204、零 DB/audit mutation；duplicate member 409；无 500；normalized mode differences 0；DB delta 32 allow changed、denied/4xx unchanged。Focused **34/34**（missing/repeat flat+nested delete 404、ext delete 404/204/404、40-hex member add/remove 204、malformed NV 400、missing changeset/group coded 404）。B4 **19/50 2xx、20/50 exercised**（composed；**12 真实新增 doc.write**；13-list 含 Phase9 已计 nestedCreate，见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、B4U 30/50；C3 13/13 user-only 子集 live-covered；B6 19/19 composed 不变；ext/group audit delta 0；无 ext/group audit actions；tests 221/2212；backlog 2；Gate 不变。残留：full B4 C2 business allow/deny 未跑；cross-user ext/group 写 document-scoped、无 per-user ownership contract；concurrent group-member FK/count race 未关闭；checkpoint 无成功写；未 push。 |
| P1-P20-T2 | Phase 20 | **extended-data/groups 缺陷 + cascade/20D/20E** | ✅（source fixes + 20D/20E；不是完整 C3/B6） | [P1-STATUS §36](./P1-STATUS-2026-11-25.md)：flat/nested group DELETE、extended-data DELETE 缺失/已删除返回 coded 404（`ChangesetGroupNotFound` / `ChangesetExtendedDataNotFound`），parent changeset `ChangesetNotFound`；group member add 先验 changeset 避免 FK 500，remove absent member idempotent 204、duplicate 409；malformed NV `versionId` GET/PATCH/DELETE 400；group-member `changesetId` 移除错误 ParseUUIDPipe，40-hex 可用；changeset DELETE 同事务清理 ext/legacy group/v2 membership 并重算 v2 count；child delete 接受 soft-deleted parent 清理 stale rows，adds 要求 active parent；`softDelete` affected=0 → 404。20D：DELETE changeset 204；C soft-deleted、C2 active；C ext/legacy/v2 子行消失；group changesetCount 2→1；collection GET 无 C；audit unchanged/chain valid；stale ext 204→404、v2 member 204→idempotent 204、nested group 204→404；13-route regression 52/52；无 500。20E：顺序 DELETE 204→404、并发 204+404、无 orphan/partial child、audit 6 行不变、无 500；tests 221/2212。不宣称 ext/group audit 覆盖或 B7/WORM。 |
| P1-P20-T3 | Phase 20 | **B7 lock/release audit AIRR（Proposed，docs-only）** | ✅（AIRR 提案；未批准/未实现） | [AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md](./AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md)：**Proposed；未批准、未实现、未选定**；建议 Option A 同事务 `write_audit_events`，覆盖 lock acquire/release/delete 与 changeset locks-release；不改 schema/DTO/shared/MS、不关闭 X-26/B7、不勾 Gate；lock/locks-release audit 仍 open；不宣称审计覆盖。 |
| P1-P21-T1 | Phase 21 | **21B briefcase.write/changeset.push live matrix** | ✅（75/75 action+write；75/75 legacy；不是完整 C2） | [P1-STATUS §37](./P1-STATUS-2026-11-25.md) + [B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：最终 keep-alive predicate 前源码；9 routes = 6 briefcase.write + 3 changeset.push（file、complete POST、complete PATCH）；action+write **75/75**、legacy+write **75/75**；admin/editor 2xx all、viewer/outsider 403 all；missing/malformed/invalid coded 4xx、deny/4xx 零 DB/audit mutation；B4 19/50、20/50 → **27/50 2xx、28/50 exercised**（composed；**真实新增 8** = 5 briefcase.write + 3 changeset.push；9-list 含 Phase9 已计 briefcase PATCH，见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、B4U 30/50；file presign **201**、complete POST 201/PATCH 200/repeat PATCH 200、目标 changesets fileUploaded、每个恰好一个 changeset.complete fact、无 duplicate；cross-user action+write 均 403，legacy briefcase update/keep-alive/delete 200/204/204（document-scoped ownerScope）、release/file/complete 403；tests 221/2218；B6 19/19 composed 不变；backlog 2；Gate 不变。残留：full C2 未完成；lastUsedAt caveat；cross-user contract note；未 push。 |
| P1-P21-T2 | Phase 21 | **keep-alive/DELETE 缺陷 + 21C + 收口** | ✅（source fixes + 21C；不是完整 B4/B6） | [P1-STATUS §37](./P1-STATUS-2026-11-25.md)：missing/soft-deleted briefcase keep-alive 与 DELETE 由静默 204 改为 coded **404 `BriefcaseNotFound`**；`updateLastUsed`/`remove` active-only，affected=0 → 404；DELETE 先 missing 检查再 cascade；repeat/concurrent DELETE 204+404；numeric pool miss coded 404；`POST /changesets/:id/file` OpenAPI annotation **200→201**（wire 已 201，无 runtime 变化）。21C **51/51**：soft-deleted keep-alive editor1/admin/editor2/repeat 404，lastUsedAt 在 keep-alive 尝试间不变；numeric pool 999999 DELETE 404、valid 204、repeat 404；active keep-alive 204 推进 lastUsedAt；concurrent DELETE 204+404；9-route regression 9/9；无 500。Audit 每 mode 18 行（briefcase.create 8、acquire 2、changeset.create 4、changeset.complete 4），链有效；briefcase update/keep-alive/release/delete 与 file 无 audit；B7 不是 WORM；DELETE @UpdateDateColumn 推进 lastUsedAt 是 semantics caveat。归档/更新 P1-STATUS §37、B4-B6 §8.3、TEAM-BOARD、master、docs/README；tests 221/2218；B4 **27/50/28/50**（去重后）；B6 19/19 composed 不变；backlog 2；Gate 不变；未 push/tag/publish。 |
| P1-P22-T1 | Phase 22 | **22C remaining doc.manage live matrix** | ✅（108/108 action+write；108/108 legacy；12/12 doc.manage；不是完整 B4） | [P1-STATUS §38](./P1-STATUS-2026-11-25.md) + [B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：22B 在第二个 500 停止；22C 修复后完成。action+write **108/108**、legacy+write **108/108**、normalized differences 0；all **12/12** remaining doc.manage（changeset delete、iModel delete、clone、fork、role/user permission updates、permission template create/update/delete、grant、user permission update/revoke）；clone/fork 201；flag-off history copy 501；changeset DELETE leaf 204/parent child 409/missing 404/malformed 400；permission malformed 400、valid missing 404、invalid body 422；cross-user editor2 document-scoped 2xx；无 500/SQL 异常；隔离栈清理、live hashes 未变。B4 去重后 **39/50 2xx、40/50 exercised**；B4U 30/50（不采用 42/50）；remaining 10 doc.write；tests 222/2222；B6 19/19 composed 不变；backlog 2；Gate 不变。 |
| P1-P22-T2 | Phase 22 | **permission malformed-ID 修复 + 归档与对账** | ✅（source fixes + docs correction；不是完整 B4/B6） | [P1-STATUS §38](./P1-STATUS-2026-11-25.md)：malformed permission-template id GET/PATCH/DELETE `/imodels/:id/permissions/templates/:permissionId` 与 malformed user-permission id PATCH `/imodels/:id/permissions/users/:permissionId` 经 ParseUUIDPipe **400**，不再 500；valid missing **404**。Audit 每 mode **11 行**（briefcase.create 4、changeset.create 6、changeset.complete 1），链有效；无 broad audit claim；briefcase update/keep-alive/release/delete 与 file 无 audit；B7 不是 WORM；lock/locks-release audit 仍 open（AIRR Proposed）。归档/更新 P1-STATUS §38、B4-B6 §8.3、TEAM-BOARD、master、B6 classification scope、docs/README；新增 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)，明确 Phase20/21 旧 20/21、29/30 重复计数并更正为 19/20、27/28，Phase22 后 39/40；B4U 30/50；tests 222/2222；B6 19/19；backlog 2；Gate 不变；未 push/tag/publish。 |
| P1-P23-T1 | Phase 23 | **23C/23D lock/pool live matrix** | ✅（96/96 + 96/96；40/40 + 40/40；不是完整 C2） | [P1-STATUS §39](./P1-STATUS-2026-11-25.md) + [B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)：23B 停在 malformed pool 500；23C（最终 route source、range fix 前）action+write **96/96**、legacy **96/96**、normalized 0、all **10/10** remaining doc.write；23D（range-fix 后）action+write **40/40**、legacy **40/40**、out-of-range pool 400/no mutation、valid pools work、9-route regression quick checks；无 full 50-route rerun。B4 **49/50 2xx、50/50 exercised**（+10 new doc.write；B4U 30/50）；只有 checkpoint PUT auth-only；tests 223/2235；B6 19/19 composed 不变；backlog 2；Gate 不变。 |
| P1-P23-T2 | Phase 23 | **lock/pool malformed-ID 修复 + 归档/对账** | ✅（source fixes + docs/accounting；不是完整 B4/B6） | [P1-STATUS §39](./P1-STATUS-2026-11-25.md)：malformed `lockId` GET/PATCH/release/DELETE 经 ParseUUIDPipe 400；CreateLockDto numeric-string、GET/release-all pool ParseIntPipe、service positive-int4 range check；malformed path 400、body shape 422、out-of-range 3,000,000,000/2,147,483,648/0 400、valid int4 max 404、无 integer SQL errors；legacy POST `/locks/batch` 与 `/locks/:id/release` annotation 200→201（无 runtime change）。Audit 每 mode **16 行**（briefcase.create 14、changeset.create 2），链有效；cross-user lock 403、iModel PATCH cross-user 200 document-scoped；body pool `-1`/`"not-a-number"` 422、valid int4 max 404 为 coded-4xx deviations。归档/更新 P1-STATUS §39、B4-B6 §8.3、TEAM-BOARD、master、docs/README、B4/C2 对账；tests 223/2235；B4 49/50 2xx、50/50 exercised、B4U 30/50；B6 19/19；backlog 2；Gate 不变；未 push/tag/publish。 |
| P1-P24-T1 | Phase 24 | **checkpoint PUT 业务 2xx（action+write 隔离 canary）** | ✅（10/10 counted + 20/20 DB；B4 50/50 composed）/ 不勾 Gate | [P1-STATUS §41](./P1-STATUS-2026-11-25.md) + [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)：隔离 fresh 栈、ordered migrations 59/59、真实 API seed（iTwin/iModel/briefcase/sealed changeset index1/NV）；`CHECKPOINT_GENERATION_ENABLED=true` 仅隔离。admin/editor PUT **200 scheduled**，重复 PUT 200 同 id 不新增行；GET 409 `Retry-After:30`/binding 0；viewer/outsider 403、missing 404、malformed 400、anonymous 401；signed MS 200 复用；checkpoint-worker 401 deviation（不计 pass）。DB 20/20：checkpoint scheduled、job dispatched/attempt0/lease null、binding 0、audit delta 0（B7 gap）、无 successful/字节/blob。B4 **49/50→50/50 2xx、50/50 exercised（composed）**；B4U 30/50；full C2 未完成（无 50-route 全量、无 worker/字节/readback/NV 打开）；Gate 不变；未 push。 |
| P1-P25-T1 | Phase 25 | **G-H2 count sync 源码 + 单测（本地未提交）** | ✅（224 suites/2239 tests；typecheck/build/lint 绿） | [P1-STATUS §42](./P1-STATUS-2026-11-25.md)：complete（含同摘要幂等 early return）与 remove 后行锁重算 `fileUploaded AND deletedAt IS NULL` 计数，失效 `imodels`/`imodel:<id>` 缓存；异常只 warn 不失败业务。新增 `changeset-count-sync` 4 例并更新 complete/remove mock；全量 224/2239（+1 suite/+4 tests）；sdk-compat e2e 加 detail count 断言（未跑）；无 schema/迁移；源码/测试未 commit/push，待授权。 |
| P1-P25-T2 | Phase 25 | **G-H2 隔离 canary + backfill（本地未提交）** | ✅（P25 硬化前 probe 11/12 + DB 13/13+2 记录；P25b 硬化后 12/12 counted + 1 recorded、DB 14/14、backfill 8/8+URL 4/4）/ 不勾 Gate | [P1-STATUS §42](./P1-STATUS-2026-11-25.md)：`p1-p25-canary`/`p1-p25b-canary` 真实 HTTP/PG/Redis。P25 硬化前：预热 0→complete 后缓存立即失效、detail/list/DB=1→重复 complete 仍 1→第二条=2→删尾=1→重复删 404；删除剩余 changeset 409（既有 history-hole guard，不是计数漂移）；单 changeset iModel 删到 0、waitingForFile 不计；backfill 8/8。P25b 硬化后（SET TRANSACTION READ COMMITTED + FOR NO KEY UPDATE + 1s cache cap + backfill URL/SSL）：12/12 counted PASS + 1 recorded A5c 409；DB/cache 14/14；backfill 8/8 + DATABASE_URL 4/4；日志两种 SQL 各 7 次/0 错误，sync/cache error/timeout 0；live 前后一致。残余：A5c 语义未改、并行 complete/delete 未重跑、best-effort 漂移、全局 tag 失效/backfill 分批为 follow-up、e2e 未执行；Gate 不变；未 commit/push。 |
| P1-P26 | Phase 26 | **G-H3 真实 native checkpoint worker canary** | ✅（核心切片：真实 worker/字节/readback/NV 只读打开）/ 不勾 Gate | [P1-STATUS §43](./P1-STATUS-2026-11-25.md)：隔离 `p1-p26-canary`；Hub ordered bootstrap 59/59；真实 WA baseline + 真实 MS native push（changeset 1，8,363 B，chainHash 非空）；Hub 调度 outbox job；worker one-job **6,001 ms exit 0**（claim→chain→storage-token→真实 briefcase→CloudSqlite 生成/上传→fresh-cache readback→complete）；Hub checkpoint `successful`、4,194,304 B、contentSha256/cloudSqliteHash/verifiedAt/chainRoot 齐全、job done；独立进程 account-key 自签 SAS + 新 cache 下载重算 23 checks 与 native 只读打开一致；NV PUT/GET 200、`downloadVersionBriefcase` readonly/briefcaseId 0/changeset 1/checkpoint 1、Part Studio 读取、写 FeatureOp 被只读 RPC 拒绝；未 claim/错误 leaseOwner complete 409。**未跑**：queue-mode、service-token、ready event/counter、浏览器 UI、规模/HA/DR/Gate；D5 仍 🟡；未改生产源码、未 commit/push；live 前后一致。 |
| P1-P27 | Phase 27 | **G-H3 queue-mode worker + service-token 内部认证** | ✅（queue 与 service-token 核心切片；含 1 次 rate-limit 失败记录）/ 不勾 Gate | [P1-STATUS §44](./P1-STATUS-2026-11-25.md)：隔离 `p1-p27-canary`；真实 baseline/MS push；Hub 调度 outbox；worker `node dist/main.js` 消费 BullMQ 29 s → checkpoint successful 4 MiB/job done；heartbeat 续租实测；duplicate `CheckpointJobBusy`、Redis down 无 claim；一次 Hub 登录限流 429 导致 index3 dead/failed（隔离修复后成功，不计 pass）；service-token worker（Hub shadow+legacy allow）one-job 成功，ServiceAuthGuard claim/chain/storage-token×3/complete 全部 `transport=token`/scope checkpoint.agent；错误 secret 401 无 shared-key fallback、wrong-name 401、low-scope 403；B data plane 仍 legacy；未跑 service-token queue/heartbeat/data-plane、ready event（AIRR Proposed）、浏览器 UI（UI 缺口/AIRR Proposed）、HA/scale/DR/Gate；D5 仍 🟡；未改源码、未 commit/push；live 一致。 |
| P1-P28 | Phase 28 | **B4 full C2（当前 HEAD 单栈分组）+ ready metrics/UI 实现** | ✅ full C2 50/50；metrics/UI 实现本地绿 / 不勾 Gate | [P1-STATUS §45](./P1-STATUS-2026-11-25.md)：最终 run `c2-20261130015433-66efbc13`（source dirty digest 固定、15m40s）。G1 deny 50/50、G2 #1/#5、G3 119/119、G4 75/75、G5 108/108、G6 96/96、G7 checkpoint 9/9；聚合 admin/editor 2xx **50/50**、viewer/outsider 403 **50/50**、missing/duplicates/deviations 0、deny mutation unchanged、全部 route PASS；断言 **40/40**、cleanup **11/11**；#38 `200 scheduled` scoped；B4U 30/50、B4/B6/Gate 未宣称；service/OBO/legacy 未跑，B7 gaps 保留。Hub ready metrics（Hub 分支 `p1-phase25-gh2-20261130`）225/2273 tests、隔离 `/metrics` 四 family 可抓取；web/viewer NV 只读 UI（public 分支 `p1-phase28-nv-ui-20261130`）viewer 175、web 2835 tests、build 绿，含打开前 auto-push flush 安全门；**严格 Playwright UI canary PASS（A/B/C 3/3，run `p28-ui-20261130T024523Z`）**：真实浏览器 NV1 readonly/briefcaseId0/changeset1/checkpoint1、服务端写 RPC 拒绝、head 不变；NV2 409 retry + 真实 worker2 checkpoint2；NV3 删除后 404 fail-closed；cleanup/live/source/sanitizer 全绿。仍不宣称 ACL/URL/scale/HA/release/Gate。此前 4 次 B4 中断与 3 次 UI canary 中断均为 harness 问题（不计产品失败）。 |
| P1-P29 | Phase 29 | **G-H3 service-token queue/heartbeat/data-plane + real metrics** | ✅ 核心切片 PASS / 不勾 Gate | [P1-STATUS §46](./P1-STATUS-2026-11-25.md)：isolated `p1-p29-canary`，59/59；真实 WA baseline/MS push index1；service client scopes checkpoint.agent+data.*.read；queue-mode worker（无 `--job-id`）真实 checkpoint 4 MiB/job done；Hub claim/chain/storage-token/heartbeat/complete **transport=token**；heartbeat 10s lease60 实测 renewal；worker data-plane mode=service-token，DataPlaneAuthGuard `transport=header` 实测 changesets/checkpoints read（briefcases scope 未请求）；`/metrics` success=1、ready=1（58.056s）、complete binding=1、failures=0；NV1 binding + MS download readonly/briefcaseId0/changeset1 + write RPC 拒绝。MS/WA 仍 legacy，shared-key 退役、真实 idempotent/conflict metrics、scale/HA/DR/release/Gate 未证；D5 仍 🟡；live hash 不变；未改产品源码；脱敏证据/harness 已提交 backend 审查分支 `p1-phase29-svctoken-20261130`（`f0404b8`）。 |
| P1-P30 | Phase 30 | **B3/C5/Release/DR owner 决策** | ✅ 方向批准；执行受外部输入/ARB 阻塞 / 不勾 Gate | [P1-STATUS §47](./P1-STATUS-2026-11-25.md) + [所有者决策](./OWNER-DECISIONS-2026-11-30-PHASE30.md)：Release 工业 RC 准备（G-R9 责任人/凭据待补；P29 证据已提交）；B3 生产存储模式批准（账号/KMS/PKI/tile/ACL 未证）；C5 ADR 方向+独立 lease DB 批准（ARB/实现/LS-01..07 未开始，不等同 HA）；DR RPO≤5m/RTO≤1h+隔离演练批准（provider/PITR/对象版本化未就绪）。无 storage/release/DR/HA/Gate 声明。 |
| P1-P31 | Phase 31 | **架构就绪本地修复（无云、无发布）** | ✅ 本地验证 PASS / 不勾 Gate | [P1-STATUS §48](./P1-STATUS-2026-11-25.md)：Hub 容器入口/docker-e2e 改用 ordered bootstrap（fresh 59/59、compiled CLI、half-migrated 拒绝；回归测试）；生产存储/密钥闸（显式 `BLOB_DRIVER`/`FILE_DRIVER`、拒 Azurite/minioadmin/loopback，dev waiver）；release compose 钉死三个 storage env + `hub-files`/`wa-data` 卷；backup/restore 纳入 `wa-queue-data.tar.gz`。证据：Hub 定向 50/50、build、隔离 bootstrap PASS、全量 2285/2286（1 无关时间抖动，alone 30/30）、public 72/72、dev compose config、PS parse、lint 全绿；未做真实恢复演练；live 未动；三仓 main 已包含（public 合并 `cc83a0dbca`、Hub `83bce16`、backend `f0404b8`）；Gate 不变。 |
| P1-P32 | Phase 32 | **建模架构与数据管理评估 + P1 下一阶段目标** | ✅ Assessment/Planning（本地文档，不勾 Gate） | [评估](./MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md) · [矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md) · [目标](./P1-NEXT-GOALS-2026-12.md)：Onshape 527 主题/Part Studio 153/数据管理 68；能力账本 126 行 `full=0`、0/12 数据管理家族完整、无 AML-4；关键风险 R1 草图/region 身份、R2 特征执行器、R3 数据管理平台、R4 信任边界；下一阶段五工作流 + 2/4/8 周决策/Spike/基础切片；Gate 不变。 |
| P1-P33 | Phase 32b | **D1 范围 + Phase 0.5 架构硬化计划** | ✅ D1 owner-approved；Phase 0.5 W1–W4 authorized / 不勾 Gate | [D1](./PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md) · [Phase 0.5](./PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md)：Phase 1 Full Part Studio 分 1A/1B/1C；**1C（曲面/曲线、钣金/框架、MBD/PMI）已批准纳入 Phase 1，独立子轨道**；排除 FeatureScript/CAM/PCB/Assembly/PDM/实时协同/许可导入；Phase 1 数据管理最小集 + Phase 2 预留；MCP manifest-first；8 周 Exit Gate 前不启动功能波次；Gate 不变。 |
| P1-P34 | Phase 32c | **Phase 0.5 W1–W2 草案** | ✅ Owner direction confirmed / Proposed / 不勾 Gate | [参考架构 v1](./REFERENCE-ARCHITECTURE-V1-2026-12.md) · [Sketch/Region AIRR](./AIRR-2026-12-SKETCH-REGION-IDENTITY.md) · [C1–C4 决策](./G2-DECISION-PACKAGE-C1-C4-2026-12.md) · [MCP 骨架](./MCP-INTERFACE-SPEC-SKELETON-2026-12.md) · [W3–W4 Spike 计划](./PHASE-0.5-W3-W4-SPIKE-PLAN-2026-12.md)：五层架构/stableId+region 签名/依赖守卫/Manifest shared JSON/paramsVersion/端口信封/TopologyRef/typed tabs/MCP manifest-first；W3 只读基线已开始、七个 Spike 未执行；ARB 未签字、Exit Gate 未完成；未改代码/未跑新测试。 |
| P1-D10 | D10 | 收口：release candidate dry run、DR 状态、Gate 仪表、下两周计划 | ✅ | [P1-STATUS §10](./P1-STATUS-2026-11-25.md)：D1–D10 总表（6 ✅ / 4 🟡；D8 的 P0-04 owner 门已批 2026-11-26）。RC dry-run 尝试；`release-gate.ps1` 未跑；RC 不可执行：`check-release-hygiene --mode release` **exit 1**（唯一 FAIL=缺 manifest；waived=0/skipped=2），`check-contract-freeze` **exit 0**（1.85.0/1.1.0 未漂移）；`release-gate.ps1` 未跑（无 manifest/RC tag/产物证据，且默认串联 live `verify-stack`）→ **RC 不可执行**，release 仍 blocked by G-R1..R9、无发布证据。DR 仅引用 Phase A 单次非破坏 roundtrip（rpo≈193.82s/rto≈38.78s，integrity exit 1=3 error+7 unverified）；RPO/RTO 未达标、无新演练、无 DR 宣称。Gate：G0 **NO-GO**、G1 **0/15**、G2 未冻结、G3 未开始，未勾任何项。下两周计划含 C7 集成/真实栈 canary（P0-04 owner 已批）、G-H1、G-R1..R9、B3/B4/B6（T4 后 storage fail/security gap + 4 格 unproven，见 [P1-STATUS §14](./P1-STATUS-2026-11-25.md)）、C5/LS-01..07、G2 ARB、P2/P3 契约入口、G-H3/WS-D D7/D8/规模、DR 前置；Phase 2 收口见 [P1-STATUS §15](./P1-STATUS-2026-11-25.md)。 |

> **D10 收口复核**：P1-D1..D9 状态与本表一致；D5/D6/D7 保持 🟡，D8 保持 🟡
> （**P0-04 owner 已批 2026-11-26 / LS-01..07 🚫**），未把任何未证实项翻为 ✅。D1–D4/D9/D10 的 ✅
> 只表示交付物与可复现证据完成，不表示其缺口关闭或 Gate/发布/DR 通过。

> **P1 Phase 2 收口（P1-P2-T1..T8，2026-11-27）**：G-H1 有序 bootstrap（CI
> configured-not-run）、C7-A 真实 Hub/native reattach 60/60、C7-B 浏览器/Vite
> 30/30 记录 + T3b HTTPS app 22/22 + 最小 TLS 12/12、B3.1g 剩余 5 格
> **4 unproven + 1 fail/security gap**（storage，development/default nginx
> profile；owner 决策）、Release/G2/C5 三份决策包（均未批准/未冻结/未实现）。
> **Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；C7 默认 off；C5 未实现
> （LS-01..07 BLOCKED）；release 仍 blocked、RC 不可执行；无 ARB/Release Owner
> 签字。** 所有提交仅本地，未 push/tag/publish；详见
> [P1-STATUS §15](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 3 收口（P1-P3-T1..T3，2026-11-28）**：T1 C7 部署形态 +
> CR-04/CR-06/pending-txn canary（release-edge app 29 recorded/1 fail；
> CR-04 21/21、CR-06 16/16、pending-txn 24/24；tile 24×403；默认 off）；
> T2 C5 ADR **Proposed**（C5 未实现、LS-01..07 BLOCKED、P0-04 open）；
> T3 本收口。**Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；C7
> 默认 off；C5 仍 BLOCKED；storage 仍 partial；release 仍 blocked、RC
> 不可执行；无 ARB/Release Owner 签字。** 仅本地提交，未 push/tag/publish；
> 详见 [P1-STATUS §18](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 4 收口（P1-P4-T1..T4，2026-11-28）**：T1 B1.2b/X-20
> 每消息新鲜度门（活跃消息 ≤5s/4401；**X-20 仍 open**，空闲 socket 仍约
> 30s 周期关闭）；T2 B4/B6 路由级审计（98/50/30/1、27/7-19、官方 67；
> **PEP 当前 42**，历史行 43 为公开旧口径）；T3 tile signing AIRR
> **Proposed** + CCB-20261128-001 **Proposed**（无实现、release tile 仍
> fail-closed）；T4 本收口。**Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、
> G3 未开始；C7 默认 off；C5 Proposed/BLOCKED；storage partial；
> release 仍 blocked、RC 不可执行；X-20/X-21/X-27 open。** 仅本地提交，
> 未 push/tag/publish；详见 [P1-STATUS §20](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 5 收口（P1-P5-T1..T3，2026-11-28）**：T1 checkpoint 重复路由
> 收敛（G-X1 关闭：公共 GET/PUT 单一权威；PUT user JWT 或签名 MS service，
> PUT `allowLegacyApiKey:false`；GET 仍 shared-key legacy/X-27）；T2 补齐
> 3 条官方 path/method（image/group/favorites；G-X4 路径/方法关闭，语义缺口
> 保留）；T3 复核与收口。当前 **100/100** 公开 mutation、`@RequireAction`
> 50、无 action 50、service 22/27、公开 service 注册可达 **22/22**；官方
> **67 = 49 精确 + 0 变体 + 18 缺失**；Hub 单测 **200 suites / 1908 tests**
> passed、build/lint clean；**无 live-stack/e2e canary**；B4 live 仍 1/50、
> B6 live service+OBO 仍 7/19。**Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、
> G3 未开始；B4/B6 未完成/未激活；X-20/X-21/X-27 open；C5 外部 lease 仍
> Proposed/BLOCKED；storage partial；release blocked；PEP 42、
> EXCEPTIONS 27。** 仅本地提交，未 push/tag/publish；详见
> [P1-STATUS §21](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 6 隔离 live canary（P1-P6-T1..T3，2026-11-28）**：隔离
> `p1-p5-canary`（fresh Postgres/Redis/Azurite/Maildev；Hub Phase 5+6；
> ordered migrations 59/59；真实 JWT/ACL/service clients）。checkpoint/
> image/group/favorites 四族真实 HTTP：checkpoint 为 auth probe（admin 404
> handler-reached、outsider 403、valid key 403、signed service 404；
> checkpoint-worker 401 deviation；**无成功写**）；image upload 200/
> aggregate DELETE 204/repeat 404（typed+scalar 清零、prefix 0）；group
> DELETE 204/cross-iTwin 404/cache evicted；favorites editor/viewer 204/
> repeat 204 一条/POST alias 204/outsider 403。修复了 pre-existing
> `InputSanitizationPipe` 破坏 multer Buffer 的 image upload 500；pipe
> **33/33**、pipe+image **4 suites/58 tests**、Hub 全量 **200 suites /
> 1914 tests**、build/lint clean。**B4 full-success 仍 1/50、B6 live
> service+OBO 仍 7/19、B4U 仍 30/50；计数/PEP 42/EXCEPTIONS 27 不变。
> 不是完整 C1–C4、MS/BFF/browser/release 或生产 canary；G-X6
> addGroupMember 500 当时 open（Phase 7 已关闭，见下）、G-X7 concurrent/
> sibling 重加当时 open；per-image blob 与 favorites 五条写 UUID/23505 已由
> Phase 11 关闭；image prefix 大小写、aggregate trailing slash、其他
> iModelParam guard-before-pipe UUID 仍在。Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、
> G3 未开始；B4/B6 未完成/未激活；X-20/X-21/X-27 open；C5 外部 lease
> 仍 Proposed/BLOCKED；storage partial；release blocked。** 仅本地提交，
> 未 push/tag/publish；详见 [P1-STATUS §22](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 7 G-X6 closure（P1-P7-T1..T2，2026-11-28）**：G-X6
> addGroupMember duplicate direct-member 500 已修复并 live-verified。隔离
> fresh Postgres/Redis/Azurite/Maildev、Hub source with fix、ordered
> migrations 59/59、真实 JWT/ACL；live **53/53**（main 36/36 + supplemental
> 17/17）：existing direct editor + new group 201（repeat 201 无重复）；
> soft-deleted direct member reactivation 201（email preserved、roleIds
> empty、access 200、cache no old manage）；cross-iTwin/missing 404 无
> mutation；outsider 403；HTTP 500 count 0；validation 400 无 mutation/cache
> change。targeted **8 suites/67 tests**；Hub 全量 **203 suites / 1944
> tests**；build/lint clean。**G-X6 closed；concurrent first add 与 sibling
> direct-member re-add paths 仍开放（G-X7/私有 backlog 6，不是 G-X6 重开；
> Phase 8 已关闭，见下）。
> B4 full-success 仍 1/50、B6 7/19、B4U 30/50；计数/PEP 42/EXCEPTIONS 27
> 不变；无 MS/BFF/browser/release；不是完整矩阵/生产 canary；Gate 不变：
> G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；B4/B6 未完成/未激活；
> X-20/X-21/X-27 open；C5 外部 lease 仍 Proposed/BLOCKED；storage partial；
> release blocked。** 仅本地提交，未 push/tag/publish；详见
> [P1-STATUS §23](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 8 G-X7 closure（P1-P8-T1..T2，2026-11-28）**：G-X7 sibling
> direct-member re-add 500 已修复并 live-verified。隔离 fresh Postgres/
> Redis/Azurite/Maildev、Hub source with fix、ordered migrations 59/59、
> 真实 JWT/ACL；live **43/43**：active duplicate/owner 409 无 write；
> soft-delete uppercase email re-add 201（lowercase email、Viewer role、
> outbox 1、access 200/cache without old manage）；legacy email-keyed alias
> canonicalized numeric；facade 409/201/403；V1–V8 422；parallel 201+409
> one row；G-X6 group-add smoke 201/201；HTTP 500s 0。targeted **5 suites/49
> tests**；Hub 全量 **206 suites / 1980 tests**；build/lint clean。
> **G-X7 closed；residual unattributable 23505/multiple historical alias
> rows one restored/historic email not backfilled/owner legacy alias missed/
> group-add concurrency/422 status（私有 backlog 5）。Phase 8 时点 B4
> full-success 1/50（Phase 9 后为 4/50 2xx / 5/50 exercised，见下）、B6
> 7/19、B4U 30/50；计数/PEP 42/EXCEPTIONS 27 不变；无 MS/BFF/
> browser/release；不是完整矩阵/生产 canary；Gate 不变：G0 NO-GO、G1
> 0/15、G2 未冻结、G3 未开始；B4/B6 未完成/未激活；X-20/X-21/X-27 open；
> C5 外部 lease 仍 Proposed/BLOCKED；storage partial；release blocked。**
> 仅本地提交，未 push/tag/publish；详见
> [P1-STATUS §24](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 9 B4 C1 canary（P1-P9-T1..T2，2026-11-28）**：隔离 fresh
> Postgres/Redis/Azurite/Maildev、ordered migrations 59/59、Hub Phase 8
> merged、`E2E_AUTO_INIT=true` test initializer only、checkpoint generation
> off；真实 JWT/ACL/share/service tokens。C1 5 条代表 action routes：
> changeset create 201、briefcase PATCH 200、changeset group 201、changeset
> PATCH 200、version.write checkpoint 404 auth-reached；viewer/outsider
> 403。**25/25 action + 42/42 legacy+write；B4 live full-success 4/50、
> exercised 5/50（4 2xx + 1 auth-only）；B4U 30/50、B6 7/19 不变；HTTP
> 500s 0；tests 仍 206/1980（Phase 9 时点；Phase 10 时点 206/1990；Phase 11
> 时点 2016；Phase 12 时点 209/2064；Phase 13 时点 214/2111；Phase 14
> 当前 214/2123，见下）。
> 元数据更正：`PATCH
> /imodels/{id}` 是 doc.write，不是 doc.manage；doc.manage 在 PATCH
> changeset 实测。C1 only；Phase 9 时 C2/C3/C4 未跑；无 MS/BFF/browser/
> release；不是完整矩阵/生产 canary。** 计数/PEP 42/EXCEPTIONS 27 不变；
> Gate 不变：
> G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；B4/B6 未完成/未激活；
> X-20/X-21/X-27 open；C5 外部 lease 仍 Proposed/BLOCKED；storage
> partial；release blocked。仅本地提交，未 push/tag/publish；详见
> [P1-STATUS §25](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 10 B6 C4 service-token canary（P1-P10-T1..T2，2026-11-28）**：
> 先复现并修复 `ServiceAuthGuard` 在 `allowBearerServiceToken:true` 路由
> 同时接受 `X-Service-Token` + Bearer 的歧义；验证前 401
> `conflicting_service_credentials`，不进入 handler/principal、不写
> token/query guard 日志；单凭证/非 opt-in 不变。隔离 fresh Postgres/
> Redis/Azurite/Maildev、59/59、真实 JWT/ACL/service clients、TTL=300
> （valid 300–900；TTL=1 invalid，未使用）；C4 **36/36** service-token
> 负例/边界通过（scope/service、shared-key fallback、user-only route、
> disable/re-enable、rotate、双凭证/malformed/empty Bearer、query sentinel、
> expiry）；clients final both enabled；checkpoint job side effect 0；
> token/secret log hits 0。**B4 4/50 2xx、5/50 exercised、B4U 30/50、B6
> 7/19 不变；C4 负例不增加 7/19；Phase 10 时点 tests 206/1990。** residual：generic
> pino access log 仍输出 originalUrl/query（pre-existing；测试无 token
> 泄露）；C4 仅采样；C2/C3 未跑；owner-route/KMS 分别属 C3/C9 未完成；
> 错误 alg 仍无 live 证据；无 MS/BFF/
> browser/release；不是完整 C4/C2/C3 矩阵或生产 canary。计数/PEP 42/
> EXCEPTIONS 27 不变；Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；
> B4/B6 未完成/未激活；X-20/X-21/X-27 open；storage partial；release
> blocked。仅本地提交，未 push/tag/publish；详见
> [P1-STATUS §26](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 11 image/favorites live hygiene（P1-P11-T1..T2，2026-11-28）**：
> per-image iTwin DELETE 现删除 managed blob（path-iTwin 绑定后仅删 row 的
> storagePath；`itwins/{id}/images/` 下单一安全对象名；missing/blank path
> 或 missing blob 删 row；非 404 storage failure 留 row；foreign/traversal
> fail-closed；cross-iTwin/missing 404 不触 storage）；favorites 5 条 write
> 的 `ResourceAccessGuard` 前加 route-scoped `UuidParamGuard`（loose UUID
> 8-4-4-4-12），malformed/missing 400 `id must be a UUID` before auth/DB；
> `addToFavorites` 并发 23505→幂等 204（仅该路径；23503/其他错误传播）。
> 隔离 live **49/49**（image 23 + favorites 26）：2 uploads→删 row+blob/
> 第二条 0/0、missing blob 204、cross-iTwin 404、Azurite stop 500 row
> retained/restart 204、traversal fail-closed 500 row retained、aggregate
> DELETE 204；5 条 malformed 400/0 mutation、valid/repeat/parallel 204 一行、
> deprecated aliases 204、outsider 403。**B4 4/50 2xx、5/50 exercised、
> B4U 30/50、B6 7/19 不变；Phase 11 时点 tests 207/2016；targeted 9/165。
> ** residual（Phase 14 后更新）：系统性 guard-before-pipe UUID 已由
> Phase 12 关闭；briefcaseId/resourceId 500 已由 Phase 13 关闭；image
> prefix 大小写与 aggregate trailing slash 已由 Phase 14 关闭；group
> soft-delete/direct-member default-viewer、23505 SQLSTATE-only、
> uppercase orphan narrow caveat；C2/C3、完整 image/favorites 矩阵、
> MS/BFF/browser/release 未跑；不是 Gate/release/生产 canary。计数/PEP
> 42/EXCEPTIONS 27 不变；Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、G3
> 未开始；B4/B6 未完成/未激活；X-20/X-21/X-27 open；storage partial；
> release blocked。Phase 12 时点 tests 209/2064；Phase 13 时点 214/2111；
> Phase 14 当前 214/2123，见下。仅本地提交，未 push/tag/publish；详见
> [P1-STATUS §27](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 12 systemic guard-side UUID（P1-P12-T1..T2，2026-11-28）**：
> shared loose-UUID helper；ResourceAccessGuard 在 authorization DB 前校验
> itwin/iModel/repository path params（missing 404；present malformed 400）；
> SystemAgentOrResourceGuard branch 3 同样；ActionAccessGuard action+dual
> action mode 校验 iModel→400（无 observation/resolver）；signed service
> branch 1 在 scope/pin 后校验（wrong scope/pin precedence 401/403；
> malformed 400），branch 2/legacy 不变；favorites UuidParamGuard 重构为
> shared helper。隔离 live：legacy malformed iModel 400/nonexistent 404/
> existing 200、viewer 200/outsider 403；malformed iTwin 400/valid
> nonexistent 403（RBAC-before-404 decision）、editor/viewer 200/200/
> outsider 403；malformed repository 400/nonexistent 404；action malformed
> PATCH `/imodels/not-a-uuid` 400 无 resolver/observation 7/7；signed
> service malformed changesets/briefcases 400、valid 200、wrong scope 403、
> wrong pin/invalid token 401；guard-covered 0 UUID SQL/22P02/QueryFailed；
> token/secret logs 0。**service iTwin/repository N/A live（unit/synthetic
> only）；B4 4/50 2xx、5/50 exercised、B4U 30/50、B6 7/19 不变；Phase 12
> 时点 tests 209/2064。** residual（Phase 14 后更新）：changesetId
> malformed→404 handled；briefcaseId/resourceId/facade repositoryId 500
> 已由 Phase 13 关闭；image prefix/trailing slash 已由 Phase 14 关闭；
> valid nonexistent iTwin 403 decision、group default-viewer、23505
> SQLSTATE-only、uppercase orphan narrow caveat；私有 backlog 1（group）；
> C2/C3、完整 matrix、MS/BFF/browser/release 未跑；不是 Gate/release/生产
> canary。计数/PEP 42/EXCEPTIONS 27 不变；Gate 不变：G0 NO-GO、G1 0/15、
> G2 未冻结、G3 未开始；B4/B6 未完成/未激活；X-20/X-21/X-27 open；
> storage partial；release blocked。仅本地提交，未 push/tag/publish；详见
> [P1-STATUS §28](./P1-STATUS-2026-11-25.md)。

> **P1 Phase 13 briefcase/resource/facade malformed-ID（P1-P13-T1..T2，
> 2026-11-28）**：briefcase UUID-only GET/PATCH/keep-alive/release/sync
> malformed→400 before service/DB；`DELETE /:briefcaseId` 保留 all-digit
> pool-number 与 UUID，malformed→400；numeric locks briefcaseId 语义不动；
> checkpoint 已用 ParseUUIDPipe。repository resourceId 与 iTwin facade
> resourceId 400；8 条 facade repositoryId 400；关闭该区域最后已知
> malformed-ID 500 surface。隔离 live **57/57**：fixed-route malformed
> 400；valid/nonexistent 200/404/204；numeric pool DELETE 204；release
> state mutation；facade 8/8 400；briefcase/resource regression smoke；
> **该 surface 无当前 residual 500**；fixed-route UUID SQL/invalid-UUID/
> QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；
> 仅 legacy auth mode。**B4 4/50 2xx、5/50 exercised、B4U 30/50、B6
> 7/19 不变；Phase 13 时点 tests 214/2111。** residual（Phase 13 时点）：
> image prefix/trailing slash 后由 Phase 14 关闭；group、23505；私有
> backlog 3（Phase 13 时点）；C2/C3、完整 matrix、MS/BFF/browser/release
> 未跑；不是 Gate/release/生产 canary。计数/PEP 42/EXCEPTIONS 27 不变；
> Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；B4/B6 未完成/
> 未激活；X-20/X-21/X-27 open；storage partial；release blocked。仅本地
> 提交，未 push/tag/publish；详见
> [P1-STATUS §29](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 14 image storage hardening（P1-P14-T1..T2，2026-11-28）**：
> `StorageService.getiTwinImagesPrefix`/`getiTwinImagePath` 将 iTwin UUID
> 小写化，upload 与 prefix sweep 共享 canonical keyspace。aggregate
> DELETE 在 canonical prefix sweep 外删除每行存储的 `storagePath`
> （managed prefix + 单一安全对象名），均在 DB 事务前；null/blank
> 跳过、missing blob absent、unsafe/foreign fail-closed、非 404 storage
> failure DB intact、`storagePath` 不暴露 DTO。trailing-slash
> `/itwins/:id/image/` handler-level 404 before state/storage/DB；normal
> `/image` 204。隔离 live **35/35**：mixed-case upload→200/canonical
> lowercase DB path/lower prefix 1/upper 0；GET 200；aggregate DELETE
> lowercase 204 且 typed/scalar/lower/upper 0；repeat 404；historical
> mixed-case row→204/row+mixed+lower 0；trailing slash 404 row+blob
> retained、normal 204/0/0；NULL/blank 204；missing blob 204；traversal
> 500 fail-closed retained then recovered；Azurite stop 500 DB intact/
> restart 204/0/0；final rows 0/itwins blobs 0/uppercase orphans 0；
> invalid UUID SQL/QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、
> live hashes 未变；仅 legacy auth mode。**B4 4/50 2xx、5/50 exercised、
> B4U 30/50、B6 7/19 不变；targeted 1 suite/26 tests；Phase 14 时点
> tests 214/2123。** residual：窄 caveat（无 `itwin_images` 行的
> uppercase orphan blobs 可能绕过 lowercase sweep；row-referenced
> historical blobs 已处理）；group soft-delete/direct-member default
> viewer、23505 SQLSTATE-only；私有 backlog 1（group）；C2/C3、完整
> image matrix、MS/BFF/browser/release 未跑；不是 Gate/release/生产
> canary。计数/PEP 42/EXCEPTIONS 27 不变；Gate 不变：G0 NO-GO、G1 0/15、
> G2 未冻结、G3 未开始；B4/B6 未完成/未激活；X-20/X-21/X-27 open；
> storage partial；release blocked。仅本地提交，未 push/tag/publish；
> 详见 [P1-STATUS §30](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 15 B6 C3 briefcase owner-route matrix（P1-P15-T1..T2，
> 2026-11-28）**：isolated fresh stack、migrations 59/59、
> `E2E_AUTO_INIT` test initializer、真实 service token + OBO；同一 DB 先
> enforce 后 shadow 重启。enforce 下 6/6 distinct briefcase owner routes、
> **43/43** executed checks：create OBO+body userId=editor → 201 owner
> editor1；body other → 403；service-only → 403 `attribution_required`；
> cross-OBO → 403 `imodel_mismatch`；viewer → 403 `insufficient_scope`；
> OBO without service token → 401；acquire OBO 201 owner、other/cross/
> service-only 403/401；PATCH owner 200、other OBO 403 `Not your
> briefcase`、service-only 403、malformed 400、missing 404；keep-alive
> owner 204 + lastUsedAt advanced、other/service-only 403；release owner
> 200 inactive、second 409、other/cross/service-only 403/401；DELETE UUID
> 204、numeric pool 204、other/service-only 403。DB owner=editor1、
> actorType=`user_via_service`、actorUserId=3、actorServiceName=
> `service:modeling-server`；releases inactive；deletes soft-deleted 且带
> actor fields。**Deviation：** OBO create 无 body userId 预期 401、实际
> 201 owner=editor1（未满足预期，不计 401 pass；explicit-body positive
> 证明 create）。**Audit gap：** `write_audit_events` 只有
> `briefcase.create`（4）/acquire（4），**update/release/delete 无 audit
> rows**。**Shadow 23/23** 仅记录 known residual：service-only create +
> body other → 201 body-authoritative；service-only no body/OBO no body/
> cross → 401；acquire/release service-only/OBO/cross → 401；PATCH/
> keep-alive/DELETE 无 owner check（other OBO/service-only 200/204/204）；
> **不宣称 shadow 修复**。**combined B6 live service+OBO 9/19 composed**
> （6 briefcase + lock 1 + changeset 2），非单次 run、非 B6 完成；C3
> locks/changeset/NV 未跑。**B4 4/50 2xx、5/50 exercised、B4U 30/50
> 不变；tests 214/2123（no code changes）；invalid-UUID SQL/QueryFailed/
> 22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变。** 仅
> legacy auth mode；PEP 42/EXCEPTIONS 27；Gate 不变；backlog 1（group）；
> 不是 Gate/release/生产 canary；未 push/tag/publish；详见
> [P1-STATUS §31](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 16 B6 C3 lock owner-route matrix（P1-P16-T1..T2，
> 2026-11-28）**：先修复真实 security blocker：`POST /locks` 曾接受
> valid signed service token + another user's OBO 并在他人 briefcase 创建
> lock（201）；修复为 effective requester（OBO/JWT）+ existing P0-B2
> owner check；other-user/missing identity → 403、no row；numeric pool IDs
> 保留；shadow service-only/other-user create 现 fail closed 403（此前
> 201）。enforce **62/62** checks 覆盖全部 8 lock routes：PATCH /locks
> 200；POST /locks 201 owner、other OBO 403 no row、service-only 403、
> cross-OBO 403、viewer 403、missing service 401、missing briefcase 404、
> numeric pool 201；batch 201；release-chunk 200；PATCH /locks/:lockId
> 200；release 201；release-all 204；DELETE 204；其余 negatives 403/401。
> DB 9 lock rows 全 owner userId=3（editor1），无 other-user row。
> **Audit gap：** `write_audit_events` 仅 `briefcase.acquire` ×8，无 lock
> audit actions。**Shadow 24/24 observations** 全 service-only/other-user/
> cross fail closed 403，仅 residual observations，不是 owner-route
> passes；initial harness undefined lock-ID bug 的 500/invalid-UUID SQL
> 已披露，final clean logs 0；**不宣称 shadow 修复**。**combined B6 live
> service+OBO 16/19 composed**（6 briefcase + 8 locks + 2 changeset），
> 非单次 run、非完整 C3/B6；C3 剩余 changeset file/complete/locks-release
> + NV/extended-data/groups 未跑。**B4 4/50 2xx、5/50 exercised、B4U
> 30/50 不变；tests 215/2133；token/secret logs 0；隔离栈清理、live
> hashes 未变。** PEP 42/EXCEPTIONS 27；Gate 不变；backlog 2（group +
> lock audit-event gap）；不是 Gate/release/生产 canary；未
> push/tag/publish；详见 [P1-STATUS §32](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 17 changeset owner-route 与 `/file` 修复（P1-P17-T1..T2，
> 2026-11-28）**：先修复 security blocker：changeset create/file/complete/
> locks-release 缺少 owner assertion，service+OBO other user 可操作另一
> 用户 changeset（`POST /file` 201 on editor1's changeset）；fix effective
> requester（OBO else JWT；service alone 永不是 user）+ ownership via
> briefcase owner；create 在 transaction/chain/audit 前检查；file/complete
> POST/PATCH/locks-release/generic PATCH state=fileUploaded 同一 assert；
> other-user/service-only/missing identity 403；missing briefcase 404；
> duplicate 409；second root/missing/non-head parent 422 不变。**`/file`
> functional fix：** 不再更新 immutable filePath/fileName/fileSize/state
> （append-only 500 移除）；owner different legacy fileName 201 existing
> path；fileSize mismatch 409 `ChangesetFileSizeMismatch`；missing filePath
> 409 `ChangesetFileDescriptorMissing`；sealed 409 `ChangesetAlreadySealed`
> （registry 注册，production nested error.code 已测）。enforce **29/29**：
> create owner 201/other-service-only 403 no rows/audit；file owner 201/
> other/service-only/cross 403 no URL/DB；complete POST owner 201、PATCH
> alias 200、other/service-only/cross 403；locks-release owner 200
> `releasedCount=1`、other/service-only/cross 403 且 locks 仍 active。
> DB 15 changesets（4 fileUploaded），locks released by editor1；audit 仅
> `briefcase.acquire` ×1 + `changeset.create`（14 user_jwt + 1
> user_via_service），无 file/complete/locks-release rows；shadow **24/24
> observations**（service-only create/file/complete/locks-release 403；
> owner OBO file/complete/create/release 403 in shadow；owner JWT
> succeeds；residual，不是 passes；不宣称 shadow 修复）。**combined B6
> live service+OBO 19/19 composed**（6 briefcase + 8 locks + 5 changeset
> handlers），非单次 run、非 B6 完成；C3 NV/extended-data/groups 仍
> user-only/unrun。**B4 4/50 2xx、5/50 exercised、B4U 30/50 不变；tests
> 217/2174；token/secret/invalid-UUID/22P02/QueryFailed/append-only 0；
> 隔离栈清理、live hashes 未变。** PEP 42/EXCEPTIONS 27；Gate 不变；
> backlog 3（group + lock audit-event gap + changeset file/complete/
> locks-release audit gap）；不是 Gate/release/生产 canary；未
> push/tag/publish；详见 [P1-STATUS §33](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 18 B4 C2 deny-side/guard-allow（P1-P18-T1..T2，2026-11-29）**：
> isolated action+write canary（AUTHZ_ACTION_METADATA=action、
> AUTHZ_WRITE_SEMANTICS=write、AUTHZ_ENFORCE=off、attribution shadow、真实
> JWT/ACL）；50 条固定 `@RequireAction` 路由从 PEP route-metadata test
> 机械提取。Viewer JWT **403 Forbidden/insufficient_permission 50/50**；
> outsider JWT 同 **50/50**；admin/owner JWT **non-403 50/50**（guard-allow
> only）。Admin status：18×422、18×404（ChangesetNotFound 6、generic 6、
> BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound 2）、8×204、
> 2×201、2×200、2×400；12 admin 2xx 是 guard outcomes，不是 business
> success。分类 **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；100 expected
> action-deny log lines、0 resolver errors；invalid-UUID SQL/QueryFailed/
> 22P02/append-only 0；token/secret logs 0；隔离栈清理、live hashes 未变。
> **Scope：C2 deny-side/guard-allow only**；不是完整 C2 business allow/
> deny、B4 activation/completion 或 B4/B6/Gate 完成；C1 5-route allow 与
> P15/P16/P17 owner-route allow evidence 独立；admin statuses 不是 business
> success；action+write only with AUTHZ_ENFORCE=off；no service-token/OBO。
> **B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；C2 deny-side
> 50/50 + admin guard-allow 50/50；B6 19/19 composed 不变；tests 217/2174
> （no code changes）；PEP 42/EXCEPTIONS 27；Gate 不变；backlog 3。** 不是
> Gate/release/生产 canary；未 push/tag/publish；详见
> [P1-STATUS §34](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 19 NV DELETE/B7 audit/19B/19C（P1-P19-T1..T2，2026-11-29）**：
> `DELETE /imodels/{id}/namedversions/{versionId}` 对缺失/已软删除版本返回
> **404 `NamedVersionNotFound`**（不再静默 204）；顺序 DELETE **204→404**、
> 并发 **204+404**，各一个软删除行/一个 delete 审计事实。B7 同事务
> `write_audit_events` 覆盖 `named_version.create/update/delete` +
> `changeset.complete`（POST/PATCH complete、generic PATCH seal）；PATCH/
> DELETE NV 与 generic PATCH changeset 显式 opt-in `WriteAttributionGuard`，
> 默认仍 off/legacy；归因开启时缺审计基础设施对 NV/changeset
> create+complete/briefcase create+acquire fail-closed。19B（最终 SQL
> predicate 修复前）：action+write **25/26**（checkpoint-worker 401
> route-pin deviation，不是 pass）、legacy+write **24/24**；NV admin/editor
> 201/200/204、viewer/outsider 403；checkpoint admin/editor 409
> handler-reached、missing 404；**无成功 checkpoint write**；audit 24 行
> （nv.create 13、update 4、delete 4、changeset.complete 1、changeset.create
> 1、briefcase.acquire 1），seq/prevHash 有效；missing DELETE 零审计；
> runtime numeric `actorSessionId` vs DB varchar canonicalization residual。
> 19C（最终 `deletedAt IS NULL`）：顺序 DELETE 204→404、并发 204+404、无
> 500、各一个审计事实；missing UUID 404 零审计；generic PATCH fileUploaded
> 首/重复 200 且恰好一个 changeset.complete 事实；10 audit rows，seq/links
> 有效；HTTP 500/invalid-UUID SQL/QueryFailed/22P02/append-only 0；隔离
> 栈清理、live hashes 未变。**Tests 219/2192；B4 7/50 2xx、8/50 exercised
> （composed；3 NV added；checkpoint auth-only；worker 401 不计入）、B4U
> 30/50；B6 19/19 composed 不变；NV/extended-data/groups 仍 user-only；
> checkpoint service 非 OBO、无成功写；full C2 business allow/deny 未跑；
> backlog 2（group + lock/locks-release audit gap；`/file` initiate 为
> read/presign 不计入）；B7 不是 WORM；Gate 不变。** 不是 B4/B6/Gate
> 完成/生产激活；未 push/tag/publish；详见
> [P1-STATUS §35](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 20 extended-data/groups 缺陷/cascade/20C/20D/20E（P1-P20-T1..T3，2026-11-29）**：
> flat/nested group DELETE、extended-data DELETE 缺失/已删除返回 coded
> 404（`ChangesetGroupNotFound` / `ChangesetExtendedDataNotFound`），parent
> changeset `ChangesetNotFound`；group member add 先验 changeset 避免 FK
> 500，remove absent member idempotent 204、duplicate 409；malformed NV
> `versionId` 400；group-member `changesetId` 40-hex 可用；changeset DELETE
> 同事务清理 ext/legacy group/v2 membership 并重算 v2 count；child delete
> 接受 soft-deleted parent，adds 要求 active parent。20C 最终 route source：
> action+write **119/119**、legacy+write **119/119**、normalized differences
> 0；16 routes = NV 3 reference + ext 6 + groups 7；admin/editor business
> 2xx all、viewer/outsider 403 all；missing/malformed/invalid/duplicate 4xx
> 或预期 idempotent 204、零 DB/audit mutation；duplicate member 409；无
> 500；DB delta 32 allow changed、denied/4xx unchanged；focused 34/34。20D：
> changeset DELETE 204；C soft-deleted、C2 active；C ext/legacy/v2 子行
> 消失；group changesetCount 2→1；collection GET 无 C；audit unchanged/
> chain valid；stale ext 204→404、v2 member 204→idempotent 204、nested
> group 204→404；13-route regression 52/52；无 500。**Tests 221/2212；B4
> 19/50 2xx、20/50 exercised（composed；**12 真实新增 doc.write**；13-list 含 nestedCreate 重复）、
> B4U 30/50；C3 13/13 user-only 子集 live-covered；B6 19/19 composed
> 不变；ext/groups 仍 user-only、无 service/OBO；ext/group audit delta 0；
> cross-user ext/group 写 document-scoped（无 per-user ownership contract，
> owner/ARB 问题）；concurrent group-member FK/count race 未关闭；
> lock/release audit 仍 open，AIRR Proposed；backlog 2；Gate 不变。** 不是
> B4/B6/Gate 完成或生产激活；未 push/tag/publish；详见
> [P1-STATUS §36](./P1-STATUS-2026-11-25.md) 与
> [B7 lock AIRR](./AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md)（Proposed）。
>
> **P1 Phase 21 briefcase keep-alive/DELETE/21B/21C（P1-P21-T1..T2，2026-11-29）**：
> missing/soft-deleted briefcase keep-alive 与 DELETE 改为 coded **404
> `BriefcaseNotFound`**；`updateLastUsed`/`remove` active-only，affected=0
> → 404；DELETE 先 missing 检查再 cascade；repeat/concurrent DELETE
> 204+404；numeric pool miss coded 404；`POST /changesets/:id/file` OpenAPI
> annotation **200→201**（wire 已 201，无 runtime 变化）。21B：action+write
> **75/75**、legacy+write **75/75**；9 routes = 6 briefcase.write + 3
> changeset.push；admin/editor 2xx all、viewer/outsider 403 all；
> missing/malformed/invalid coded 4xx、零 DB/audit mutation；B4 19/50、
> 20/50 → **27/50 2xx、28/50 exercised**（composed；**真实新增 8**；9-list
> 含 Phase9 briefcase PATCH 重复）、B4U 30/50；file
> presign 201、complete POST 201/PATCH 200/repeat PATCH 200、目标
> fileUploaded、每个一个 changeset.complete fact；cross-user action+write
> 均 403，legacy briefcase update/keep-alive/delete 200/204/204
> （document-scoped ownerScope）、release/file/complete 403（contract note）。
> 21C **51/51**：soft-deleted keep-alive editor1/admin/editor2/repeat 404，
> lastUsedAt 在 keep-alive 尝试间不变；numeric pool 999999 DELETE 404、
> valid 204、repeat 404；active keep-alive 204 推进 lastUsedAt；concurrent
> DELETE 204+404；9-route regression 9/9；无 500。Audit 每 mode 18 行
> （briefcase.create 8、acquire 2、changeset.create 4、
> changeset.complete 4），链有效；briefcase update/keep-alive/release/
> delete 与 file 无 audit；B7 不是 WORM；DELETE @UpdateDateColumn 推进
> lastUsedAt 是 semantics caveat。**Tests 221/2218；B4 去重后 27/50 2xx、
> 28/50 exercised、B4U 30/50；B6 19/19 composed 不变；full C2 未完成；
> backlog 2；Gate 不变。** 不是 B4/B6/Gate 完成或生产激活；
> 未 push/tag/publish；详见 [P1-STATUS §37](./P1-STATUS-2026-11-25.md)
> 与 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)
> （Phase21 旧 29/30 重复计，已更正 27/28）。
>
> **P1 Phase 22 permission malformed-ID/22C（P1-P22-T1..T2，2026-11-29）**：
> malformed permission-template id GET/PATCH/DELETE
> `/imodels/:id/permissions/templates/:permissionId` 与 malformed
> user-permission id PATCH `/imodels/:id/permissions/users/:permissionId`
> 经 ParseUUIDPipe **400**，不再 500；valid missing **404**。22B 在第二个
> 500 停止；22C 修复后完成：action+write **108/108**、legacy+write
> **108/108**、normalized differences 0；all **12/12** remaining
> doc.manage（changeset delete、iModel delete、clone、fork、role/user
> permission updates、permission template create/update/delete、grant、
> user permission update/revoke）；clone/fork 201；flag-off history copy
> 501；changeset DELETE leaf 204/parent child 409/missing 404/malformed
> 400；permission malformed 400、valid missing 404、invalid body 422；
> cross-user editor2 document-scoped 2xx；0 HTTP 500/SQL；隔离栈清理、
> live hashes 未变。Audit 每 mode **11 行**（briefcase.create 4、
> changeset.create 6、changeset.complete 1），链有效；无 broad audit；
> briefcase update/keep-alive/release/delete 与 file 无 audit；B7 不是
> WORM；lock/locks-release audit 仍 open（AIRR Proposed）。**B4 真实累计
> 39/50 2xx、40/50 exercised、B4U 30/50；remaining 10/50 doc.write 未
> qualified；tests 222/2222；B6 19/19 composed 不变；backlog 2；Gate
> 不变。** 计数更正见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)
> （Phase20 19/20、Phase21 27/28、Phase22 39/40）。不是 B4/B6/Gate 完成
> 或生产激活；未 push/tag/publish；详见 [P1-STATUS §38](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 23 lock/pool malformed-ID/23C/23D（P1-P23-T1..T2，2026-11-29）**：
> malformed `lockId` GET/PATCH/release/DELETE 经 ParseUUIDPipe 400；
> non-numeric/out-of-range briefcase pool 由 CreateLockDto numeric-string、
> GET/release-all ParseIntPipe、service positive-int4 range check 收敛：
> malformed path 400、body shape 422、out-of-range 3,000,000,000/2,147,483,648/0
> 400、valid int4 max 404、无 integer SQL errors；legacy POST `/locks/batch`
> 与 `/locks/:id/release` annotation 200→201（无 runtime change）。23B
> 停在 malformed pool 500；23C（range fix 前）action+write **96/96**、
> legacy **96/96**、all **10/10** remaining doc.write；23D（range fix 后）
> action+write **40/40**、legacy **40/40**、out-of-range 400/no mutation、
> valid pools work、9-route regression quick checks。**B4 49/50 2xx、
> 50/50 exercised（B4U 30/50）；只有 checkpoint PUT auth-only；full C2
> 未完成；audit 每 mode 16 行（briefcase.create 14、changeset.create 2）；
> cross-user lock 403、iModel PATCH cross-user 200 document-scoped；tests
> 223/2235；B6 19/19 composed 不变；backlog 2；Gate 不变。** 不是
> B4/B6/Gate 完成或生产激活；未 push/tag/publish；详见
> [P1-STATUS §39](./P1-STATUS-2026-11-25.md) 与
> [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)。
>
> **P1 Phase 24 checkpoint PUT 业务 2xx（P1-P24-T1，2026-11-30）**：
> 隔离 `p1-p24-canary`（fresh PG/Redis/Azurite/Maildev、ordered migrations
> 59/59、真实 Hub 用户/JWT/ACL）在 action+write +
> `CHECKPOINT_GENERATION_ENABLED=true` 下重跑 Named Version checkpoint PUT。
> admin/editor **200 `state=scheduled`**、重复 PUT 200 同 id 且不新增行；
> GET 409 `CheckpointNotReady` + `Retry-After: 30`/绑定 0；viewer/outsider
> 403、missing 404、malformed 400、anonymous 401；signed modeling-server
> 200 复用；checkpoint-worker **401 route-pin deviation**（不计 pass）。
> DB 断言 **20/20**（checkpoint scheduled、job dispatched/attempt0/lease=null、
> binding 0、audit delta 0=B7 gap、无 successful/字节/blob）。**B4
> 49/50 → 50/50 full-success 2xx、50/50 exercised（composed）；B4U 30/50
> 不变；full C2 仍未完成**（无 50-route 全量重跑、无 worker/字节/readback/
> NV 打开）；checkpoint-worker 401、checkpoint PUT 无审计行、
> `CheckpointNotReady` 通用 envelope 仍为缺口。Gate 不变；详见
> [P1-STATUS §41](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 25 G-H2 changesetCount（P1-P25-T1..T2，2026-11-30）**：
> 根因是 `imodels.changesetCount` 只在 iModel create/clone/fork 写，changeset
> complete/remove 从未接入，且 detail 缓存 TTL 300s。私有 Hub 修复：complete
> （含幂等 early return）与 remove 后行锁重算
> `fileUploaded AND deletedAt IS NULL` 计数并失效 `imodels`/`imodel:<id>`
> 缓存；新增默认 dry-run 的 backfill 脚本。单测 **224 suites/2239 tests**
> 通过（原 223/2235，+1 suite/+4 tests），typecheck/build/lint 通过；
> sdk-compat e2e 增加 detail count 断言（本切片未跑）。隔离
> `p1-p25-canary`：预热 0 → 首条 complete 后缓存立即失效、detail/list/DB=1 →
> 重复 complete 仍 1 → 第二条=2 → 删尾部=1（soft-deleted 不计）→ 重复删 404；
> 删除剩余 changeset 返回 **409**（既有 history-hole guard 把 soft-deleted
> 后继仍当 child；不是计数漂移）；补充单 changeset iModel 删到 0、
> waitingForFile 不计；DB 13/13 独立 invariant + 2 条 A5c 记录；backfill 隔离验证 8/8（dry-run/apply/
> 缓存清除/无 stale）。**硬化后 P25b**（SET TRANSACTION READ COMMITTED +
> FOR NO KEY UPDATE + 1s cache cap + backfill URL/SSL）真实栈 **12/12
> counted PASS + 1 recorded A5c 409**，DB/cache **14/14**，backfill **8/8 +
> DATABASE_URL 4/4**，两种 SQL 各 **7 次/0 错误**，sync/cache error/timeout 0；
> live 前后一致。残余：A5c 删除链语义未改、并行 complete/delete 未重跑、
> best-effort 同步失败可能漂移、全局 tag 失效/backfill 分批为 follow-up、
> e2e 未执行；**源码/测试/回填脚本为本地未提交改动，待 owner 授权**。
> Gate 不变；详见 [P1-STATUS §42](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 26 G-H3 真实 native checkpoint worker（P1-P26-T1，2026-11-30）**：
> 隔离 `p1-p26-canary` full-stack：Hub ordered bootstrap 59/59 + verify；真实
> WA baseline（index 0 successful）；真实 MS native push（changeset 1，
> 8,363 B，chainHash 非空）；Hub 自动调度 outbox job（job id 只读 SQL 获取）；
> worker one-job（native、legacy shared-key、storage hub）**6,001 ms exit 0**：
> claim→chain→storage-token→真实 briefcase 下载→CloudSqlite 生成/上传→
> fresh-cache readback→complete。Hub checkpoint `successful`、4,194,304 B、
> contentSha256/cloudSqliteHash/verifiedAt/chainRoot 齐全、job done；独立
> 进程 account-key 自签 SAS + 新 CloudSqlite cache 下载/重算 23 checks 与
> native 只读身份一致；NV PUT/GET 200，`downloadVersionBriefcase` 返回
> readonly/briefcaseId 0/changeset 1/checkpoint 1，Part Studio 读取成功，
> 写 FeatureOp 被只读 RPC 拒绝；未 claim/错误 leaseOwner complete 409。
> **未跑**：queue-mode、service-token、ready event/counter、浏览器 UI、
> 规模/HA/DR/Gate；D5 仍 🟡；未改生产源码、未 commit/push；live 前后一致。
> 详见 [P1-STATUS §43](./P1-STATUS-2026-11-25.md)。
>
> **P1 Phase 27 G-H3 queue-mode + service-token（P1-P27-T1，2026-11-30）**：
> 隔离 `p1-p27-canary`；真实 baseline/MS push；Hub 调度 outbox；worker
> `node dist/main.js` 消费 BullMQ **29 s** → checkpoint successful 4 MiB/job
> done；heartbeat 续租实测；duplicate `CheckpointJobBusy`、Redis down 无
> claim；一次 Hub 登录限流 429 导致 index3 dead/failed（隔离修复后成功，
> 不计 pass）。service-token worker（Hub shadow+legacy allow）one-job 成功，
> ServiceAuthGuard **claim/chain/storage-token×3/complete 全部
> `transport=token`/scope checkpoint.agent**；错误 secret 401 无 shared-key
> fallback、wrong-name 401、low-scope 403；B data plane 仍 legacy。未跑
> service-token queue/heartbeat/data-plane、ready event（AIRR Proposed）、
> 浏览器 UI（UI 缺口/AIRR Proposed）、HA/scale/DR/Gate；D5 仍 🟡；未改
> 源码、未 commit/push；live 一致。
>
> **P1 Phase 28 B4 full C2 + G-H3 ready/UI（P1-P28，2026-11-30）**：
> 最终 run `c2-20261130015433-66efbc13` 在当前 Hub HEAD + ready-metrics
> 工作树 diff（随后提交到 Hub 分支）上完成单隔离栈、分组顺序、单一
> 50-route 聚合：
> admin/editor **50/50 2xx**、viewer/outsider **50/50 403**、
> guardAllow 50/50（另记）、deny mutation unchanged、missing/duplicates/
> deviations **0**、全部 route PASS；断言 **40/40**、cleanup **11/11**；
> #38 `200 scheduled` scoped（1 checkpoint/1 dispatched job/0 binding/无字节）。
> B4U 仍 **30/50**；B4 activation/B6/Gate 未宣称；service/OBO/legacy 未跑；
> B7 gaps 保留。此前 **4 次 B4 中断**（interval、PowerShell 管道、P9 null
> 断言、P22 fixture 初始化）均为 harness 问题，不计产品失败。Hub ready
> metrics（Hub 分支 `p1-phase25-gh2-20261130`）225/2273 tests、隔离
> `/metrics` 四 family 可抓取；web/viewer NV 只读 UI（public 分支
> `p1-phase28-nv-ui-20261130`）viewer 175、web 2835 tests、build 绿，
> 含打开前 auto-push flush 门；**严格 Playwright UI canary PASS（A/B/C
> 3/3，run `p28-ui-20261130T024523Z`）**：真实浏览器 NV1 只读
> briefcaseId 0/changeset 1/checkpoint 1、服务端写 RPC 拒绝、head 不变；
> NV2 409 retry + 真实 worker2 checkpoint 2；NV3 删除后 404 fail-closed；
> cleanup/live/source/sanitizer 全绿。仍不宣称 ACL/版本 URL/规模/HA/
> release/Gate。live 前后 hash 不变；未 commit/push。

---

## P2：AI 建模预研（4 周）

### Week 1：架构与 FeatureOp 管道

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P2-W1D1 | D1 | 环境、起栈、web dev；读 CLAUDE.md/DEVELOPMENT-RULES | ⚪ | |
| P2-W1D2 | D2 | 读 PRODUCT-GOALS、09/10、AIRR-TEMPLATE、INTERFACE-FREEZE-MATRIX | ⚪ | |
| P2-W1D3 | D3 | 代码导览：part-studio、shared/rpc、viewer/tools、editor | ⚪ | |
| P2-W1D4 | D4 | FeatureOp（extrude）端到端跟踪 + RPC 载荷 | ⚪ | |
| P2-W1D5 | D5 | 读 ADR-G2-01、F10、opDsl、AI 注册规约、MCP 规范 | ⚪ | |

### Week 2：MCP 只读 + agent 提案设计

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P2-W2D1 | D6 | 工具目录盘点：FeatureOp/读 RPC → MCP schema、auth/scope | ⚪ | |
| P2-W2D2 | D7 | MCP server 骨架：stdio、只读工具 4 个 | ⚪ | |
| P2-W2D3 | D8 | 接入 MCP 客户端、只读 demo、日志脱敏 | ⚪ | |
| P2-W2D4 | D9 | agent harness 设计：plan→preview→confirm→commit、HITL、审计 | ⚪ | |
| P2-W2D5 | D10 | 提案原型：自然语言→FeatureOp plan JSON、opDsl 校验 | ⚪ | |

### Week 3：试点（只读 + 提案，不自动写）

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P2-W3D1 | D11 | 只读工具硬化：token/错误码/限流意识/无 secrets 日志 | ⚪ | |
| P2-W3D2 | D12 | agent 选特征/填参数、`previewFeatureOp` | ⚪ | |
| P2-W3D3 | D13 | HITL：确认后 `applyFeatureOp` + 审计 | ⚪ | |
| P2-W3D4 | D14 | 简单零件 extrude→fillet、undo/redo、push+冷重开 | ⚪ | |
| P2-W3D5 | D15 | 失败路径/权限边界、P1/P3 评审 | ⚪ | |

### Week 4：评测 + 技术路线收口

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P2-W4D1 | D16 | AI eval：3 个 parity 场景，P3 oracle 判卷 | ⚪ | |
| P2-W4D2 | D17 | 安全评审：prompt injection、破坏性操作、token 作用域 | ⚪ | |
| P2-W4D3 | D18 | 技术路线文档 v1 | ⚪ | |
| P2-W4D4 | D19 | Demo + go/no-go | ⚪ | |
| P2-W4D5 | D20 | 下 4 周计划/backlog/交接 | ⚪ | |

---

## P3：Onshape 建模能力/示例预研（4 周）

### Week 1：Onshape 领域与特征管道

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P3-W1D1 | D1 | 环境、起栈、示例；读 CLAUDE.md/luban-cad CLAUDE.md/DEVELOPMENT-RULES | ⚪ | |
| P3-W1D2 | D2 | 读 ONSHAPE-LIVE-REPLICATION、parity README、STATUS、feature-depth-matrix | ⚪ | |
| P3-W1D3 | D3 | 打开示例，对照 Onshape UI/树/对话框 | ⚪ | |
| P3-W1D4 | D4 | 特征（extrude）端到端跟踪 | ⚪ | |
| P3-W1D5 | D5 | 跑 ledger/verify、一个 parity e2e、看 oracle | ⚪ | |

### Week 2：能力 gap + 实现指南

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P3-W2D1 | D6 | 20 FeatureType × Onshape gap 矩阵、Top 10 缺口 | ⚪ | |
| P3-W2D2 | D7 | 《新增一个特征》实现指南 | ⚪ | |
| P3-W2D3 | D8 | 选 1–2 个契约兼容试点、确认 AIRR/ADR | ⚪ | |
| P3-W2D4 | D9 | 复现一个 parity 失败、定位根因 | ⚪ | |
| P3-W2D5 | D10 | 周评审：gap/指南/试点、向 P1 提契约问题 | ⚪ | |

### Week 3：试点实现

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P3-W3D1 | D11 | 试点 AIRR：复用矩阵、跨仓影响、测试/回滚 | ⚪ | |
| P3-W3D2 | D12 | shared 契约/params（如需）+ zod + 单测 | ⚪ | |
| P3-W3D3 | D13 | 私有 backend evaluator + web UI/ribbon（如需） | ⚪ | |
| P3-W3D4 | D14 | 真栈 e2e + 体积 oracle + undo/redo + push/冷重开 | ⚪ | |
| P3-W3D5 | D15 | 修失败、更新能力账本、P1 评审 | ⚪ | |

### Week 4：第二个试点 + 审计计划

| ID | Day | 任务 | 状态 | 证据 |
|---|---|---|---|---|
| P3-W4D1 | D16 | 第二个试点/parity 场景 + oracle | ⚪ | |
| P3-W4D2 | D17 | 示例回归 3–5 个、记录 strict/approx/blocked | ⚪ | |
| P3-W4D3 | D18 | BRepCore 审计计划：Top 10、ctest/interface-freeze、台账格式 | ⚪ | |
| P3-W4D4 | D19 | Demo + go/no-go | ⚪ | |
| P3-W4D5 | D20 | 下 4 周特征波次计划/backlog | ⚪ | |

---

## 更新规则

1. 每完成一项，把状态改为 ✅ 并在"证据"列填 commit/PR/测试输出/文档路径；没有证据不得标 ✅。
2. 阻塞项标 🚫，在证据列写阻塞原因和 owner；不要静默降级。
3. 每周一架构同步前更新一次；周五证据评审只认看板里的证据。
4. 新增任务必须关联 `TEAM-EXECUTION-PLAN-2026-11-25.md` 的目标或 Gate；不要在看板里塞未立项功能。
5. 本看板不替代 AIRR/ADR/Gate；P2/P3 的预研/试点完成不等于 Gate 通过。

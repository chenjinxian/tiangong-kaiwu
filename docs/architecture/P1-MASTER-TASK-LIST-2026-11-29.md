# P1 总任务清单（2026-11-29）

> **状态：历史任务盘点（2026-11-29），不是 Gate 记录、不是批准、不是完成声明。**
> 执行状态以 [`PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`](../parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md)
> 与 [`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)
> 为准；本文保留历史盘点与审计引用，不再作为当前任务总表。
> 本文件只汇总既有公开文档中的 P1 工作、证据、缺口、下一步与 owner/approver
> 角色；不新增已实现事实，不改变默认值，不替代 AIRR/ADR/ARB，不勾选任何
> Gate 项，也不构成发布、生产、合规或安全结论。
>
> 依据：[P1-STATUS](./P1-STATUS-2026-11-25.md) §§1–34、
> [TEAM-BOARD](./TEAM-BOARD-2026-11-25.md)、
> [B4-B6 路由审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)、
> [EXCEPTIONS](./EXCEPTIONS.md)、
> [G0 Gate 报告](./G0-GATE-REPORT-2026-11-24.md)、
> [G1 执行计划](./G1-EXECUTION-PLAN.md)、
> [G2 ARB 决策包](./G2-ARB-DECISION-PACKET-2026-11-27.md)、
> [发布决策包](./RELEASE-DECISION-PACKET-2026-11-27.md)、
> [C5 外部租约 ADR](./ADR-G1-C5-EXTERNAL-LEASE.md)、
> [Release-edge tile 签名 AIRR](./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md)、
> [工业就绪计划](./INDUSTRIAL-READINESS-PROGRAM-2026-11-24.md)、
> 架构评估 [08](../research/lubancad-architecture-assessment/08-ARCHITECTURE-EXTENSIBILITY.md)、
> [09](../research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md)、
> [10](../research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md)，
> 以及 [团队执行方案](./TEAM-EXECUTION-PLAN-2026-11-25.md)。

## 0. 使用方式、状态口径与快照

### 0.1 如何读、如何更新

- `✅`：该**任务/证据交付**完成；不等于 Gate 通过、能力完成、发布可用或生产启用。
- `🟡`：部分完成或证据不完整；必须看“残余/下一步”列。
- `🚫`：被 owner/ARB、决策、外部前置或证据门阻塞；不是“无工作”。
- `⚪`：未开始或没有可引用的 P1 证据。
- 没有证据、没有日期或没有签字的状态写 **UNKNOWN/未证实**，不猜测。
- 证据列优先链接公开文档和公开计数；历史时点的数字保留原日期/口径，
  当前值只在“当前快照/对照”中覆盖，见 §11。
- 更新顺序：先在 [P1-STATUS](./P1-STATUS-2026-11-25.md) 记录证据，再更新
  [TEAM-BOARD](./TEAM-BOARD-2026-11-25.md) 的任务状态，再更新本清单和
  [docs/README.md](../README.md)；例外变更同时更新 [EXCEPTIONS](./EXCEPTIONS.md)。
- owner/approver 列写**角色**，不写人名；角色出现不代表已签字，签字只在
  ADR/ARB/CCB/Release 记录中有效。

### 0.2 快照（截至 2026-11-30 的公开文档状态）

| 项目 | 当前值 | 口径/来源 |
|---|---|---|
| Gate | **G0 NO-GO；G1 0/15；G2 未冻结；G3 未开始** | [P1-STATUS §10.4](./P1-STATUS-2026-11-25.md)、[G0](./G0-GATE-REPORT-2026-11-24.md)、[G2 ARB](./G2-ARB-DECISION-PACKET-2026-11-27.md) |
| Hub 测试 | **224 suites / 2239 tests** | P1-STATUS §42；G-H2 source/test changes（原 223/2235） |
| P1-D1..D10 | **6 ✅ / 4 🟡**（D1/D2/D3/D4/D9/D10 ✅；D5/D6/D7/D8 🟡） | P1-STATUS §10.1 |
| B4 action 路由 | 50 条 `@RequireAction`；full-success **50/50 2xx（composed）**；exercised **50/50**；B4U **30/50**；checkpoint PUT 已在隔离 canary 返回 200 scheduled；**full C2 未完成** | P1-STATUS §39、§41；[B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md) |
| B4 C2 | deny-side **50/50**；admin guard-allow **50/50**；**full C2 business allow/deny 未跑**（无 50-route 全量重跑）；composed 50/50 不等于 full C2 | P1-STATUS §34–§41 |
| G-H2 changesetCount | **已修复（本地未提交，待授权）**（complete/remove 行锁重算 + 缓存失效 + backfill；单测 224/2239；P25b 硬化后真实栈 12/12 counted + 1 recorded、DB 14/14、backfill 8/8+URL 4/4、SET/FOR NO KEY UPDATE 7/7 无错误） | P1-STATUS §42；A5c history-hole guard 语义保留 |
| G-H3 真实 checkpoint | **核心切片 + queue-mode + service-token 已证**：真实 WA/MS push + Hub 调度 + one-job/queue worker native → 4 MiB checkpoint successful + 独立 SHA/readback + NV 只读打开；queue 29 s，service-token transport=token（worker 17/240 tests） | P1-STATUS §43/§44；未证 service-token queue/heartbeat/data-plane、ready event（AIRR Proposed）、浏览器 UI（缺口/AIRR Proposed）、规模；D5 仍 🟡 |
| B6 service+OBO | **19/19 composed**（6 briefcase + 8 locks + 5 changeset handlers）；不是单次运行、不是 B6 完成 | P1-STATUS §33–§39 |
| B6 C3 | briefcase 6/6、lock 8/8、changeset 5 handlers；NV 3 + extended-data 6 + groups 7 的用户只读 live 有覆盖（13/13 doc.write 子集）；**全部仍 user-only，ext/groups 无 audit/service/OBO** | B4-B6 审计 §6、§8.3；P1-STATUS §36–§39 |
| B7 审计 / lock AIRR | NV create/update/delete + changeset.complete 有同事务行；Phase 20 ext/group audit delta 0；Phase 21 briefcase update/keep-alive/release/delete 与 file 仍无 audit；Phase 22 audit 11 rows/mode；Phase 23 audit 16 rows/mode；lock/locks-release audit 仍 open；[B7 lock AIRR](./AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md) **Proposed**；B7 不是 WORM | P1-STATUS §36–§39 |
| Service-enabled | 22 条公开 + 5 条 internal = **27** | B4-B6 审计 |
| `PEP_ROUTE_EXCEPTIONS` | **42**（当前反射目录；历史 43 是已更正的公开误写） | P1-STATUS §20.2、§39 |
| `EXCEPTIONS.md` | **27 条**（X-01..X-27）；仅 X-01/X-02/X-03/X-14 关闭 | [EXCEPTIONS](./EXCEPTIONS.md) |
| 主线 backlog | **2**（group soft-delete/direct-member default viewer；lock/locks-release audit gap） | P1-STATUS §39 |
| 发布 | **blocked**；G-R1..R9 无退出证据；RC dry-run 不可执行 | [发布决策包](./RELEASE-DECISION-PACKET-2026-11-27.md) |
| DR | 仅 Phase A 单次非破坏 roundtrip；**RPO≤5m / RTO≤1h 未达标** | P1-STATUS §10.3 |
| C5 外部租约 | **Proposed / BLOCKED**；未实现；LS-01..07 BLOCKED | [C5 ADR](./ADR-G1-C5-EXTERNAL-LEASE.md) |
| tile 签名 | **Proposed**；未批准/未实现；release tile 24×403 / 0×200 | [tile AIRR](./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md) |

> **三条读表规则**：B4 的 50/50 是 deny-side/guard-allow，不是 50 条业务成功；
> B6 的 19/19 是 composed 证据，不是单次端到端；P1 的 ✅ 是交付/证据完成，
> 不是 Gate/发布/生产结论。任何一条都不得转写成“已完成 B4/B6/Gate”。

### 0.3 P1/P2/P3 执行方案口径

| 轨道 | 当前口径 | 对本清单的影响 | 来源 |
|---|---|---|---|
| P1 架构/平台 | 全速推进平台硬化与 Gate 证据 | 本文件主体 | [团队执行方案](./TEAM-EXECUTION-PLAN-2026-11-25.md) |
| P2 AI 建模 | MCP + 内嵌 agent harness **预研先行**；先研究后开工 | P1 任务不受阻；生产启用须过 P1 评审；不改变 Gate | 同上 |
| P3 Onshape 建模/示例 | 先研究后开工；示例/能力账本走既有程序 | 不把 P2/P3 预研写成 P1 完成；不新增 Gate | 同上 |

## 1. Gate、Release、DR、G2、G3 状态

### 1.1 Gate 总览

| Gate/门槛 | 状态 | 当前证据/阻塞 | Owner/approver | 默认变更 |
|---|---|---|---|---|
| **G0 决策基线** | 🚫 **NO-GO** | 16/16 决策未签；20 份 ADR 全 Proposed；16 个 Spike 仅 S0-4 真栈 PASS；法律 stop-ship 未解 | Owner/ARB + Legal + Product | 是（决策/准入） |
| **G1 平台正确性** | 🚫 **0/15** | 15 项均未勾；会话/账本/身份有代码和 canary，但部署形态双用户、归因、DR、规模、CI/发布未闭合 | Owner/ARB + Security/SRE/QA/Product | 是（Gate） |
| **G2 契约/工作区冻结** | 🚫 **未冻结** | ADR-G2-01/Feature Manifest v0 均 Proposed；S-G2-01 Not run；S3–S6/D-M0 未决；无 ARB 签字；G1 0/15 | Architecture/ARB + P1 Contract Owner | 是（契约冻结） |
| **G3 生产化** | ⚪ **未开始** | 无 HA/PITR/对象版本化/TLS/KMS/可观测/SLO/负载证据；单 MS 进程 | Owner/ARB + SRE/Data/Security | 是（生产） |
| **G4 Part Studio 深度** | ⚪ 未开 Gate | 研究/产品轨道；21 FeatureTypes 均 partial；图历史/多输出未完 | Product + Architecture | 是（新 Gate） |
| **G5 专业产品面** | ⚪ 未开 Gate | Assembly/Drawing/PDM/导入导出未形成产品域 | Product + Architecture | 是（新 Gate） |
| **Release** | 🚫 blocked | G-R1..R9 未退出；RC dry-run 不可执行；G-R9 未指派 | Release Owner + Backend Build + Security + SRE + Architecture/Product | 是（发布） |
| **DR** | 🚫 未达标 | Phase A 单次 roundtrip；无 PITR/对象版本化/HA；integrity exit 1；RPO/RTO 未达 | Data/SRE + Hub/Ledger Owner | 是（生产 DR） |

### 1.2 G1 十五项（当前 0/15，全部未勾）

> 下表是 [G1-EXECUTION-PLAN](./G1-EXECUTION-PLAN.md) §7 的 15 项；状态统一为
> “未勾”，只列已有部分证据/缺口，不把局部 canary 当成 Gate 通过。

| # | G1 项 | 状态 | 已有部分证据 / 未闭合缺口 |
|---|---|---|---|
| 1 | 同文档双用户（含只读）不踢人、IPC/命令/undo 不串扰 | 🚫 未勾 | C7 隔离 canary（60/60、22/22 等）仅证明同主体 reattach/旧 socket/异主体 fail-closed；**部署形态双用户**未证 |
| 2 | 非成员在所有入口 403（下载/打开/FeatureOp/直改/push/导出/openBriefcase/progress/retry/对象存储/WA） | 🚫 未勾 | B3.1g 基线 61 pass/0 fail/8 unproven；T4 后 4 格 unproven + storage partial；storage/tile/WA/export 未全证 |
| 3 | inactive/locked/soft-deleted 账号在登录/RPC/WS 拒绝；公开自注册关闭或受控 | 🚫 未勾 | 账号状态入口/软删除 token 仍有缺口；自注册未关闭 |
| 4 | token 不出现在 URL/控制台/nginx 日志；logout 使 access 失效并关闭 WS；撤销后下一次 IPC/RPC/WS 403 | 🚫 未勾 | B5a 默认 deny；X-20 空闲 socket 仍只靠约 30s 周期探针；X-18 回滚开关存在 |
| 5 | groups/shares/link 真正执行或从 UI/API 移除；无假共享 | 🚫 未勾 | group/share 有测试；link 未实现但 UI 不假称；X-27 42 条例外仍存 |
| 6 | changeset 不可变；DB append-only；complete 校验 blob+size+SHA-256；未完成行不可见 | 🚫 未勾 | D3 `(iModelId,id)` 身份/FK 真 Postgres；G0 S0-3 的 second-root/状态回退/链重写缺口未复测 |
| 7 | 悬挂 changeset 故障注入可恢复；NV 非 `Scheduled` 幽灵行 | 🚫 未勾 | D6 control-plane 绑定/409 有 canary；G-H3 核心 canary（§43）已证真实 worker successful/job done；ready event/counter、故障注入重试未证 |
| 8 | NV 有真实 checkpoint；version/changeset 只读打开；restore 新 head | 🚫 未勾 | G-H3 核心 canary（§43）已证真实 4 MiB checkpoint + 独立存储 SHA/readback + NV 只读打开；restore 生成新 head 未证；D7/D8 无 P1 证据 |
| 9 | checkpoint 后 fork 不 FK 失败；Duplicate 内容/History 语义 | 🚫 未勾 | D3 K=3/K=0 clone/fork 隔离 canary；默认 flag OFF；G-H5 返回 501 非验收 4xx |
| 10 | 200/1000 changeset 冷开 p50/p95；checkpoint 打开目标 | 🚫 未勾 | 200/1000 报告缺失；checkpoint 打开单例已有 G-H3 证据（§43），但性能/规模未跑 |
| 11 | 读路径不隐式 rebuild/写；pull 使缓存失效；undo 按 user/briefcase 过滤 | 🚫 未勾 | 部分设计/单测；真实读路径、缓存失效、undo 归属未闭环 |
| 12 | 备份/PITR + 对象版本化；DB+对象存储联合恢复演练；RPO≤5m/RTO≤1h | 🚫 未勾 | Phase A 单次非破坏 roundtrip；无 PITR/对象版本化/HA；integrity 3 errors + 7 unverified |
| 13 | 真实 userId 进入 changeset/briefcase/OpLog/audit | 🚫 未勾 | B2.2 canary 有 `user_via_service`/OpLog author；官方 changeset creator 仍 `service:modeling-server`；enforce 未默认 |
| 14 | interface-freeze/CI/契约门绿；RC 不跳完整 e2e | 🚫 未勾 | contract freeze exit 0；backend interface-freeze 仍红；CI 仅 types/limited tests/lint；native ctest/web prod/BFF/SBOM 缺失 |
| 15 | 没有依赖未决架构的新功能 | 🚫 未勾 | G2 未冻结；G0 决策未签；Feature/扩展仍受 G2/G4 约束 |

### 1.3 G0 与 G2/G3 的边界

- G0：16 项决策、20 份 ADR、16 个 Spike 的完整登记见
  [G0-DECISION-REGISTER](./G0-DECISION-REGISTER.md) 与
  [G0 Gate 报告](./G0-GATE-REPORT-2026-11-24.md)；本文件不复制未签决策为“已完成”。
- G2：本文件 §8.2 单列 S3–S6/D-M0-1..9；G2 未冻结，任何 Feature Manifest
  v0 内容均为 Proposed，不能当作共享契约冻结。
- G3：生产化项见 §7；没有任何 HA/SLO/容量/DR 生产证据，不能以 Phase A 或
  隔离 canary 代替。

## 2. P1-D1..D10 收口状态

| ID | 任务 | 状态 | 证据 | 仍 open 的缺口 / next action | Owner/approver | 默认变更 |
|---|---|---|---|---|---|---|
| P1-D1 | 基线盘点 | ✅ | [P1-STATUS §1](./P1-STATUS-2026-11-25.md)：10/10 必跑命令 exit 0；lockfile 未变 | 必跑清单外 e2e/native/DR/release 未跑；不得推断为通过 | P1 Architecture/Platform + Owner | 否 |
| P1-D2 | opDsl/draft 类型门 | ✅ | §2：typecheck RED→0；shared 12 files/343 tests；`tsconfig.test.json` 永久门 | shared 仍 `strict:false`；其余类型债；单一 manifest 来源未实现（D9 Proposed） | P1 Platform + Contract Owner | 否 |
| P1-D3 | 发布门缺口 + onboarding | ✅（交付） | §3；[release manifest 模板](./RELEASE-MANIFEST-TEMPLATE.md)；[G0 register](./G0-DECISION-REGISTER.md) §5；[ONBOARDING](../ONBOARDING-2026-11-25.md) | **release 仍 blocked**；G-R1..R9 无退出；无 manifest/SBOM/签名/attestation/provenance；G-R8 不可执行 | Release Owner + P1 Architecture/Platform | 是（发布） |
| P1-D4 | B2.2 真实归因 canary + OBO 日志修复 | ✅（canary） | §4；[B2.2 AIRR](./AIRR-2026-11-24-B2.2-ATTRIBUTION.md) §12 | **B2.2 未完成**：MS 可写 download/acquire 401、正常路径 lock 写 403；enforce 未启用/负例未证；B2.2 canary 写审计仅 create（Phase 19 另加 NV create/update/delete + changeset.complete）；G-H1 已由 P2-T1 交付有序 bootstrap，但 canonical 仍不可用/CI configured-not-run | Platform Security + MS Owner + Hub API | 否 |
| P1-D5 | D3/D6 账本与版本 canary | 🟡 | §5、§42–§44；[D6 AIRR](./AIRR-2026-11-24-D6-NV-CHECKPOINT-BINDING.md) §7.3 | **G-H1 历史阻塞**（canonical fresh-DB 53/59，42830）；P2-T1 已交付 ordered bootstrap 59/59，但 CI **configured-not-run**、canonical 仍不可用；**G-H3 核心 + queue-mode + service-token 已证**（§43/§44），但 service-token queue/heartbeat/data-plane、ready event（AIRR Proposed）、浏览器 UI（UI 缺口/AIRR Proposed）、规模未证；**G-H2 已修复**（§42）；G-H4/G-H5 仍在；flags 仅隔离 env 打开 | Hub Ledger/DB + Worker Owner + MS | 否 |
| P1-D6 | B3.1f/g ACL enforce canary | 🟡 | §6；[B3.1g 矩阵](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md) §10 | B3/X-21/X-27 open；B3.1g 基线 61 pass/0 fail/**8 unproven**；T4 后 **4 格 unproven + storage partial**（S1 后 storage 不再 fail）；service scope 跨 iModel=200；WA/storage/tile/export 未全证；真实 native/browser 未证 | Platform Security + Hub API + MS Owner | 否 |
| P1-D7 | B4/B6 收口真值 canary | 🟡 | §7、§35–§41；[B4 AIRR](./AIRR-2026-11-24-B4-WRITE-SHARE-LINK.md) §11；[B6 P4b AIRR](./AIRR-2026-11-24-B6-P4B-AND-RETIREMENT.md) §11 | B4 默认 legacy/未激活；Phase 24 后 B4 **50/50 2xx、50/50 exercised（composed）**（去重后；Phase20 19/20、Phase21 27/28、Phase22 39/40、Phase23 49/50、Phase24 checkpoint PUT 200 scheduled）；**full C2 未跑**；B6 19/19 composed 但 P4b 不全；shadow body userId 权威；共享 key/人类 admin 未退役；KMS/JWKS/撤销/TLS 未做；NV create/update/delete 已有同事务审计/live allow-deny，但仍 user-only；ext/groups 已有 20C user-only live 但无 audit/service/OBO；Phase 21 briefcase keep-alive/DELETE 404/file 201、cross-user legacy ownerScope 合同注记；Phase 22 permission malformed 400、valid missing 404，12 doc.manage；Phase 23 lock/pool malformed 400/404/422、cross-user lock 403；checkpoint PUT 无 B7 audit row、checkpoint-worker 401 deviation；lock/locks-release audit 缺；AIRR Proposed；B7 不是 WORM | Platform Security + Hub API + MS Owner | 否 |
| P1-D8 | C5/C7 会话切片 | 🟡（仅 C7 AIRR/首切片 owner 批准 2026-11-26） | §8；[C7 AIRR](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md)；[设计 §6.6](./SESSION-ISOLATION-DESIGN.md) | C7 代码默认 off、未 push/未集成；浏览器/native/Hub canary 有部分证据；**C5 仅设计 + 启动守卫，LS-01..07 🚫**；真实双实例/HA 未证 | P1 Architecture/Platform + MS + Session Owner | 否（默认 off） |
| P1-D9 | G2 Feature Manifest v0 + 契约变更板 | ✅（文档） | §9；[FEATURE-MANIFEST-V0](./FEATURE-MANIFEST-V0.md)；[CONTRACT-CHANGE-BOARD](./CONTRACT-CHANGE-BOARD.md) | 均为 **Proposed/未冻结/无实现**；ARB 待决 S3–S6、D-M0-1..9；shared 1.0.0 vs interfaceVersion 1.85.0 未对齐；G2 未冻结 | Architecture/ARB + P1 Contract Owner | 是（契约变更需批准） |
| P1-D10 | 收口：RC dry-run、DR、Gate、两周计划 | ✅（收口记录） | §10.2–§10.5 | 本任务不新增完成项；release/DR/Gate/C5/G2 缺口全部保留；任何 ✅ 不得转写为 Gate/发布/DR 通过 | P1 Architecture/Platform + Owner | 否 |

## 3. P1 Phase 2–23 任务执行记录

> 任务级原始记录在 [TEAM-BOARD](./TEAM-BOARD-2026-11-25.md)；本表按 Phase 汇总，
> 列出全部任务 ID，避免把“任务 ✅”误读为“能力完成”。所有 Phase 行均为
> **✅ 任务交付/证据，不勾 Gate**。

| Phase | 任务 ID | 状态 | 证据 | 残余 / next action | Owner/approver | 默认变更 |
|---|---|---|---|---|---|---|
| P1-P2 | T1 G-H1；T2 C7-A；T3 C7-B；T3b HTTPS 修复；T4 B3.1g；T5 Release 决策包；T6 G2 ARB；T7 C5 AIRR；T8 收口；S1 storage 修复 | ✅ | [§11–§16](./P1-STATUS-2026-11-25.md) | G-H1 CI configured-not-run；C7 默认 off；B3 storage partial + 4 unproven；release blocked；C5 BLOCKED；G2 未冻结 | P1 Architecture/Platform | 否（S1 已修复 dev/default storage；无默认生产变更） |
| P1-P3 | T1 C7 部署形态/CR-04/CR-06/pending-txn；T2 C5 ADR；T3 收口 | ✅ | §17–§18 | release-edge app 29 recorded/1 fail；tile 24×403；C5 ADR Proposed；storage partial；C7 默认 off | P1 Architecture/Platform + MS | 否 |
| P1-P4 | T1 B1.2b/X-20 收窄；T2 B4/B6 审计；T3 tile 签名 AIRR；T4 收口 | ✅ | §19–§20 | X-20 仍 open（空闲 socket 约 30s）；B4/B6 未完成；tile AIRR Proposed | Platform Security + Session + P1 Architecture | 否 |
| P1-P5 | T1 checkpoint 路由收敛；T2 官方 method/path 变体；T3 复核收口 | ✅ | §21 | 无 live；checkpoint PUT 无成功写；GET 仍 X-27 legacy；语义 parity 未证 | Hub API + Platform Security | 否 |
| P1-P6 | T1 四族隔离 live；T2 image sanitizer 修复；T3 收口 | ✅ | §22 | B4 1/50、B6 7/19（历史）；per-image blob/prefix；favorites 并发；G-X6 当时 open | Hub API + Platform Security | 否 |
| P1-P7 | T1 G-X6 修复；T2 G-X6 live + 收口 | ✅ | §23 | G-X6 closed；concurrent first add/sibling 残余；私有 backlog 6 | Hub API + Platform Security | 否 |
| P1-P8 | T1 G-X7 修复；T2 G-X7 live + 收口 | ✅ | §24 | G-X7 closed；alias/23505/422/concurrency 残余；backlog 5 | Hub API + Platform Security | 否 |
| P1-P9 | T1 B4 C1 action+write；T2 收口 | ✅（5/50 exercised） | §25 | C1 only；C2/C3/C4 当时未跑；B4 4/50 2xx、5/50 exercised；B4U 30/50 | Platform Security + Hub API | 否 |
| P1-P10 | T1 ServiceAuthGuard conflict + C4 采样；T2 收口 | ✅（36/36 采样） | §26 | C4 仅采样；C2/C3 未跑；generic pino access log 仍输出 originalUrl/query；错误 alg 无 live | Platform Security + Hub API | 否 |
| P1-P11 | T1 image/favorites 卫生 + live；T2 收口 | ✅（49/49） | §27 | 非完整矩阵；group default-viewer/23505/uppercase orphan 窄 caveat；C2/C3 未跑 | Hub API + Platform Security | 否 |
| P1-P12 | T1 系统性 guard UUID + live；T2 收口 | ✅（live matrix） | §28 | service iTwin/repository 仅单测；valid nonexistent iTwin 403 决策；C2/C3 未跑 | Hub API + Platform Security | 否 |
| P1-P13 | T1 briefcase/resource/facade malformed-ID + live；T2 收口 | ✅（57/57） | §29 | 该 surface 无当前 residual 500；C2/C3 未跑 | Hub API + Platform Security | 否 |
| P1-P14 | T1 image storage hardening + live；T2 收口 | ✅（35/35） | §30 | uppercase orphan 窄 caveat；group/23505；C2/C3、完整 image matrix 未跑 | Hub API + Platform Security | 否 |
| P1-P15 | T1 B6 C3 briefcase owner-route；T2 收口 | ✅（enforce 6/6，43/43） | §31 | shadow 23/23 residual；update/release/delete audit 缺失；OBO no-body create 201 deviation；C3 locks/changeset/NV 未跑 | Hub API + MS + Platform Security | 否 |
| P1-P16 | T1 B6 C3 lock owner-route + `POST /locks` 修复；T2 收口 | ✅（enforce 8/8，62/62） | §32 | lock audit actions 缺失；shadow 24/24 是观察非 pass；backlog 2；C3 剩余 changeset/NV | Hub API + MS + Platform Security | 否 |
| P1-P17 | T1 changeset owner-route + `/file` 修复；T2 收口 | ✅（enforce 29/29） | §33、§35–§36 | Phase 17 时点 changeset file/complete/locks-release audit 缺失；Phase 19 已补 changeset.complete，`/file` 为 read/presign 非 gap；lock/locks-release audit 仍缺；backlog 2；Phase 19 NV live/audit；Phase 20 ext/groups 13/13 live 但仍无 audit/service | Hub API + MS + Platform Security | 否 |
| P1-P18 | T1 B4 C2 deny-side/guard-allow；T2 收口 | ✅（50 PASS） | §34 | **full C2 business allow/deny 未跑**；admin 2xx/400/404/422 是 guard outcome；Phase 18 时点 C3 NV/extended/groups unrun；Phase 19 NV live/audit；Phase 20 ext/groups 13/13 live，仍无 audit/service；B4 未激活 | Platform Security + Hub API + Product | 否 |
| P1-P19 | T1 NV DELETE 修复 + B7 同事务 write audit + 19B；T2 19C focused + 收口 | ✅（source fix + audit + 19B/19C；不是完整 C2/B4/B6） | §35；[B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md) | NV DELETE 缺失/重复/并发 404/204 修复；B7 `write_audit_events` 覆盖 NV create/update/delete + changeset.complete；19B action+write 25/26（worker 401 route-pin deviation，非 pass）+ legacy 24/24；19C delete/complete focused；tests 219/2192；B4 7/50 2xx、8/50 exercised、B4U 30/50；B6 19/19 composed 不变；NV/extended/groups 仍 user-only；backlog 2；full C2 business allow/deny 未跑；checkpoint 无成功写 | Platform Security + Hub API + MS + Product | 否 |
| P1-P20 | T1 20C full matrix；T2 缺陷/cascade/20D/20E；T3 B7 lock audit AIRR Proposed | ✅（20C/20D/20E + source fixes + AIRR；不是完整 C2/B4/B6） | §36；[B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md) | ext/group DELETE/member/cascade 修复；20C action+write 119/119 + legacy 119/119、normalized diff 0；20D cascade/stale-child + 13-route regression 52/52；20E 顺序 204→404、并发 204+404、无 orphan；tests 221/2212；B4 **19/50 2xx、20/50 exercised**（去重后；12 真实新增 doc.write；见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、B4U 30/50；C3 13/13 user-only 子集 live-covered；B6 19/19 composed 不变；ext/groups 仍 user-only、无 audit/service/OBO；cross-user ext/group 写 document-scoped（owner/ARB 问题）；lock/release AIRR Proposed；backlog 2；full C2 未跑；checkpoint 无成功写 | Platform Security + Hub API + MS + Product + ARB | 否 |
| P1-P21 | T1 21B briefcase.write/changeset.push matrix；T2 keep-alive/DELETE/21C/收口 | ✅（21B/21C + source fixes；不是完整 C2/B4/B6） | §37；[B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md) | keep-alive/DELETE 缺失/软删除 404 修复；file annotation 200→201（wire 已 201）；21B action+write 75/75 + legacy 75/75（9 routes = 6 briefcase.write + 3 changeset.push）；21C 51/51；B4 **27/50 2xx、28/50 exercised**（去重后；真实新增 8 = 5 briefcase.write + 3 changeset.push；9-list 含 Phase9 已有 briefcase PATCH；见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)）、B4U 30/50；tests 221/2218；B6 19/19 composed 不变；audit 18 rows/mode；briefcase update/keep-alive/release/delete 与 file 无 audit；lastUsedAt DELETE 推进 semantics caveat；cross-user legacy ownerScope contract note；backlog 2；full C2 未完成；checkpoint 无成功写 | Platform Security + Hub API + MS + Product | 否 |
| P1-P22 | T1 22C 12 doc.manage matrix；T2 permission malformed-ID 修复/对账/收口 | ✅（22C + source fixes + 对账；不是完整 B4/B6） | §38；[B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)；[B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md) | 22B 第二个 500 停止；22C action+write 108/108 + legacy 108/108、normalized diff 0、12/12 doc.manage；malformed permission-template/user-permission 400、valid missing 404；clone/fork 201、flag-off history copy 501、changeset DELETE leaf 204/parent 409/missing 404、invalid body 422；audit 11 rows/mode；tests 222/2222；B4 **39/50 2xx、40/50 exercised**（Phase20 19/20、Phase21 27/28、Phase22 +12；去重）、B4U 30/50；remaining 10 doc.write；B6 19/19 composed 不变；backlog 2；Gate 不变；checkpoint 无成功写 | Platform Security + Hub API + Security/Compliance + Product | 否 |
| P1-P23 | T1 23C/23D lock/pool matrix；T2 lock/pool malformed-ID 修复/收口 | ✅（23C/23D + source fixes；不是完整 B4/B6） | §39；[B4-B6 §8.3](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)；[B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md) | 23B malformed pool 500 停止；23C range fix 前 action+write 96/96 + legacy 96/96、10/10 remaining doc.write；23D range fix 后 40/40 + 40/40、out-of-range 400/no mutation、valid pools work、9-route regression；malformed lockId 400、pool path 400/body 422/valid max 404、无 SQL 错误；annotation 200→201（无 runtime）；tests 223/2235；B4 **49/50 2xx、50/50 exercised**（+10 new doc.write；B4U 30/50；只有 checkpoint auth-only）；audit 16 rows/mode；cross-user lock 403、iModel PATCH cross-user 200 document-scoped；B6 19/19 composed 不变；backlog 2；Gate 不变 | Platform Security + Hub API + MS + Product | 否 |
| P1-P24 | T1 checkpoint PUT 业务 2xx 隔离 canary | ✅（10/10 counted + 20/20 DB；B4 50/50 composed）/ 不勾 Gate | §41；[B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md) | 隔离 fresh 栈 + `CHECKPOINT_GENERATION_ENABLED=true`；admin/editor PUT 200 scheduled、重复 PUT 200 同 id 不新增行；GET 409 Retry-After 30/binding 0；viewer/outsider 403、missing 404、malformed 400、anonymous 401；signed MS 200 复用；checkpoint-worker 401 deviation；DB 20/20（scheduled、job dispatched/attempt0/lease null、binding 0、audit delta 0=B7 gap、无 successful/字节/blob）；B4 **50/50 2xx、50/50 exercised（composed）**；B4U 30/50；full C2 未跑；无 worker/字节/NV 打开；Gate 不变 | Platform Security + Hub API + Product | 否 |
| P1-P25 | T1 G-H2 源码/单测；T2 隔离 canary + backfill（含硬化复验） | ✅（本地未提交；224/2239 tests；P25 硬化前 11/12 + DB 13/13+2；P25b 硬化后 12/12 counted + 1 recorded、DB 14/14、backfill 8/8+URL 4/4）/ 不勾 Gate | §42 | complete（含幂等）与 remove 后行锁重算 changesetCount、失效缓存；新增 4 例单测；全量 224/2239（+1 suite/+4 tests）；P25 硬化前 canary 预热 0→complete 后缓存失效、1→重复 complete 1→2→删尾 1→单 changeset 删到 0、waitingForFile 不计；P25b 硬化后（SET READ COMMITTED/FOR NO KEY UPDATE/1s cache cap/backfill URL）真实栈 12/12 counted + 1 recorded A5c 409、DB 14/14、backfill 8/8+DATABASE_URL 4/4、SQL 7/7 无错误；A5c 语义未改、并行竞态未跑、全局 tag/分批 follow-up、e2e 未执行；Gate 不变 | Hub API + Platform/Security | 否 |
| P1-P26 | T1 G-H3 真实 native checkpoint worker canary | ✅（核心切片）/ 不勾 Gate | §43 | 隔离 full-stack：59/59；真实 WA baseline + 真实 MS native push（changeset 1/8,363 B）；Hub 调度 outbox job；worker one-job 6,001 ms exit 0（claim→chain→storage-token→briefcase→CloudSqlite→readback→complete）；checkpoint successful 4,194,304 B、sha/cloudSqliteHash/verifiedAt/chainRoot 齐全、job done；独立进程 account-key 自签 SAS + 新 cache 重算 23 checks + native 只读身份；NV PUT/GET 200、readonly/briefcaseId 0/changeset 1/checkpoint 1、Part Studio 读取、写 RPC 拒绝；未 claim/错误 leaseOwner 409；未跑 queue-mode/service-token/ready event/浏览器/规模/DR/Gate；D5 仍 🟡；未改生产源码、未 commit/push；live 一致 | Hub + Worker + MS + WA + Product | 否 |
| P1-P27 | T1 G-H3 queue-mode + service-token 内部认证 | ✅（queue/service-token 核心切片；含 rate-limit 失败记录）/ 不勾 Gate | §44 | 隔离 `p1-p27-canary`；真实 baseline/MS push；Hub outbox→BullMQ；worker queue-mode 消费 29 s → checkpoint successful 4 MiB/job done；heartbeat 续租实测；duplicate deferred、Redis down 无 claim；一次 Hub 登录限流 429→index3 dead/failed（隔离修复后成功，不计 pass）；service-token worker（Hub shadow+legacy allow）one-job 成功，claim/chain/storage-token×3/complete 全 `transport=token`/scope checkpoint.agent；wrong secret 401 无 fallback、wrong-name 401、low-scope 403；B data plane 仍 legacy；未跑 service-token queue/heartbeat/data-plane、ready event（AIRR Proposed）、浏览器 UI（缺口/AIRR Proposed）、HA/scale/DR/Gate；D5 仍 🟡；未改源码、未 commit/push；live 一致 | Hub + Worker + MS + WA + Product | 否 |
| P1-P28 | T1 B4 full C2；T2 ready metrics；T3 NV UI；T4 strict UI canary | ✅ T1 full C2 50/50；T2/T3 实现绿；**T4 UI canary A/B/C 3/3 PASS** / 不勾 Gate | §45 | `c2-20261130015433-66efbc13` 当前 HEAD 单隔离栈分组顺序 full C2：admin/editor 2xx **50/50**、viewer/outsider 403 **50/50**、guardAllow 50/50（另记）、missing/duplicates/deviations 0、deny mutation unchanged、全部 route PASS；断言 40/40、cleanup 11/11；#38 200 scheduled scoped；B4U 30/50、B4/B6/Gate 未宣称；service/OBO/legacy 未跑；B7 gaps 保留。Hub ready metrics（Hub 分支）225/2273 tests、隔离 `/metrics` 四 family；web/viewer NV UI（public 分支 `p1-phase28-nv-ui-20261130`）viewer 175、web 2835 tests、build 绿，含 auto-push flush 门；**strict Playwright UI canary PASS（A/B/C 3/3，run `p28-ui-20261130T024523Z`）**：真实浏览器只读/open/write RPC 拒绝/head 不变、409 retry+真实 worker2 checkpoint2、404 fail-closed、cleanup/live/source/sanitizer 全绿。仍不宣称 ACL/URL/scale/HA/release/Gate。此前 4 次 B4（interval/PowerShell/P9 null/P22 fixture）与 3 次 UI canary 中断均为 harness 问题，不计产品失败。 | Platform + Hub + Web/Viewer + Product | 否 |
| P1-P29 | T1 service-token queue-mode/heartbeat；T2 worker data-plane service-token；T3 real metrics success；T4 NV binding/read-only | ✅ 核心切片 PASS / 不勾 Gate | §46 | isolated `p1-p29-canary` 59/59；真实 WA baseline/MS push index1；service client scopes checkpoint.agent+data.*.read；queue worker（无 `--job-id`）job done/checkpoint 4 MiB；Hub claim/chain/storage-token/heartbeat/complete `transport=token`；heartbeat 10s/lease60 renewal；worker data-plane mode=service-token，DataPlaneAuthGuard `transport=header` changesets/checkpoints read（briefcases scope 未请求）；metrics success=1、ready=1（58.056s）、complete binding=1、failures=0；NV1 binding + MS download readonly/briefcaseId0/changeset1 + write RPC 拒绝。MS/WA legacy、shared-key 退役、真实 idempotent/conflict metrics、scale/HA/DR/release/Gate 未证；D5 🟡；live hash 不变；未改产品源码；脱敏证据/harness 已提交 backend 审查分支 `p1-phase29-svctoken-20261130`（`f0404b8`）。 | Hub + Worker + MS + WA | 否 |
| P1-P30 | T1 Release/B3/C5/DR owner decisions | ✅ 方向批准；执行受 ARB/外部输入阻塞 / 不勾 Gate | §47；[D30 决策](./OWNER-DECISIONS-2026-11-30-PHASE30.md) | Release：批准工业 RC 准备（G-R9 责任人/凭据待补；P29 证据已提交，release 仍 blocked）；B3：采用托管对象存储+私有端点+短时凭证+tile 签名+逐用户 ACL（账号/KMS/PKI/release edge/ACL 未证，storage 仍 partial）；C5：批准 ADR 方向+独立 HA lease DB（ARB/实现/LS-01..07 未开始，不等同 HA）；DR：采用 RPO≤5m/RTO≤1h+3 样例+clean integrity+HITL，授权隔离生产级演练（provider/PITR/对象版本化/凭证未就绪，Phase A 非生产证据）。无 storage/release/DR/HA/Gate 声明。 | Product + Architecture/Platform + Security + Data/SRE | 否 |
| P1-P31 | T1 架构就绪本地修复；T2 release storage env/卷；T3 WA 队列备份 | ✅ 本地验证 PASS / 不勾 Gate | §48 | Hub ordered bootstrap 入口（fresh 59/59、compiled CLI、half-migrated 拒绝 + 回归）；存储/密钥 fail-closed（显式 driver、拒 Azurite/minioadmin/loopback，dev waiver）；release compose 钉死 `BLOB_DRIVER`/`STORAGE_BASE_URL`/`FILE_DRIVER` + `hub-files`/`wa-data` 卷；backup/restore 增 `wa-queue-data.tar.gz`（manifest/停止硬门/顺序，兼容旧备份）。证据：Hub 定向 50/50、build、Docker bootstrap PASS、全量 2285/2286（1 无关抖动，alone 30/30）、public 72/72、compose config、PS parse、lint 绿；未做真实恢复演练；live 未动；无云/无发布；三仓 main 已包含（public `cc83a0dbca`/Hub `83bce16`/backend `f0404b8`）；Gate 不变。 | Product + Architecture/Platform + Hub + Web/Viewer | 否 |
| P1-P32 | T1 建模架构/数据管理评估；T2 能力矩阵；T3 P1 角色/下一阶段目标 | ✅ Assessment/Planning（本地文档）/ 不勾 Gate | §50；[评估](./MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md) · [矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md) · [目标](./P1-NEXT-GOALS-2026-12.md) | Onshape 527 主题/Part Studio 153/数据管理 68；能力账本 126 行 `full=0`、0/12 数据管理家族完整、无 AML-4；结构限制：草图/region 身份、特征单源线性/单输出、typed tabs/version graph/config/reference/PDM 缺失；风险 R1–R12；下一阶段五工作流（草图/约束、Manifest/DAG、数据管理、验证/账本、平台安全）+ 决策日历 + 2/4/8 周计划；无 Onshape 全量/完整数据管理/PDM/HA/Gate 宣称。 | Architecture/Platform + Hub + Web/Viewer + Product | 否 |
| P1-P33 | T1 D1 Phase 1 范围；T2 Phase 0.5 8 周硬化计划 | ✅ D1 owner-approved；Phase 0.5 W1–W4 authorized / 不勾 Gate | §50；[D1](./PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md) · [Phase 0.5](./PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md) | Phase 1 Full Part Studio 分 1A/1B/1C；**1C（曲面/曲线、钣金/框架、MBD/PMI）已批准纳入 Phase 1，独立子轨道**；排除 FeatureScript/CAM/PCB/Assembly/PDM/实时协同/许可导入；Phase 1 数据管理最小集 + Phase 2 occurrence/part/typed tabs/version refs 预留；MCP manifest-first；W1–W8 决策/Spike/基础切片 + Exit Gate，未过不启动 Phase 1 功能波次；无 Onshape 全量/完整数据管理/PDM/HA/Gate 宣称。 | Architecture/Platform + Hub + Web/Viewer + Product | 否 |
| P1-P34 | T1 Phase 0.5 W1–W2 参考架构；T2 Sketch/Region AIRR；T3 C1–C4 决策；T4 MCP 骨架 | ✅ Owner direction confirmed / Proposed / 不勾 Gate | §51；[参考架构 v1](./REFERENCE-ARCHITECTURE-V1-2026-12.md) · [AIRR](./AIRR-2026-12-SKETCH-REGION-IDENTITY.md) · [C1–C4](./G2-DECISION-PACKAGE-C1-C4-2026-12.md) · [MCP](./MCP-INTERFACE-SPEC-SKELETON-2026-12.md) · [W3–W4 Spike](./PHASE-0.5-W3-W4-SPIKE-PLAN-2026-12.md) | 五层参考架构；stableId/region 签名/依赖索引/平面源/paramsVersion；Manifest shared JSON/paramsVersion 顶层/拒绝 S6/端口信封先行/TopologyRef/typed tabs；MCP manifest-first；W3 只读基线已启动、七个 Spike 未执行；ARB 未签字、Exit Gate 未完成；未改代码/未跑新测试；无 Onshape 全量/完整数据管理/PDM/HA/Gate 宣称。 | Architecture/Platform + Hub + Web/Viewer + Product | 否 |

## 4. B1–B7 及 B10 剩余缺口

| 工作流 | 状态 | 当前证据 | 剩余 / next action | Owner/approver | 默认变更 |
|---|---|---|---|---|---|
| **B1 会话/身份** | 🟡 | C7 隔离 canary、B1.2b 每消息新鲜度门、CR-04/CR-06/pending-txn | C7 默认 off、未集成/部署；**X-20 空闲 socket 仍约 30s 周期关闭**；真实部署双用户/浏览器/native 不全；账号状态/自注册缺口 | Platform Security + Session + MS | 否（默认 off） |
| **B2 归因** | 🟡 | B2.2 shadow canary；`user_via_service`/OpLog author；OBO 日志泄漏已修；Phase 19 新增 NV/changeset.complete 同事务审计 | B2.2 未完成：MS 可写 download/acquire 401、正常 lock 写 403；enforce 非默认；B2.2 canary 写审计仅 create（Phase 19 仅补列出的写类）；官方 changeset creator 未归因 | Platform Security + Hub API + MS | 否 |
| **B3 ACL/PEP** | 🟡 | B3.1g 基线 61 pass/0 fail/8 unproven；T4 后 4 格 unproven + storage partial；B3.1f 关闭一批 IDOR；B3.1e Hub 内容路由默认 off enforce | X-21/X-27 open；42 条 PEP 例外；service scope 跨 iModel=200；WA/storage/tile/export 未全证；storage partial | Platform Security + Hub API + MS + SRE | 否 |
| **B4 action/write** | 🟡 | 50 条 action 路由；C1 5/50；C2 deny/guard 50/50；B4U 30/50；Phase 24 后 B4 **50/50 2xx、50/50 exercised（composed）**（去重；Phase20 19/20、Phase21 27/28、Phase22 39/40、Phase23 49/50、Phase24 checkpoint PUT 200 scheduled）；**full C2 未完成** | 默认 `AUTHZ_ACTION_METADATA=legacy`、`AUTHZ_WRITE_SEMANTICS=manage_compat`、`AUTHZ_ENFORCE=off`；full C2 business 未跑；生产激活未批准；MS B3.1d/UI Write 未对齐；checkpoint PUT 无 B7 audit row；D-1..D-4 | Platform/Security + Hub API + Product + MS/Web | 是（生产激活需 owner/ARB） |
| **B5 token/transport** | 🟡 | B5a query token 默认 deny；X-18 回滚开关；会话撤销部分 | logout/撤销/旧 WS 仍受 Hub B1.2 阻塞；X-18/X-20 open；token 不进日志的完整证据未闭环 | Platform Security + Hub API | 否（默认 deny） |
| **B6 service identity/OBO** | 🟡 | 19/19 composed（6 briefcase + 8 locks + 5 changeset）；checkpoint PUT 签名 MS service（无 OBO）；NV 3 + ext 6 + groups 7 已有 user-only live，但仍无 service/OBO；Phase 21 briefcase.write 仍属 B6 owner-route | P4b 不全；shadow body userId 权威；ext/groups user-only、无 audit/service/OBO；NV 有审计/live 但仍 user-only；共享 key/人类 admin 未退役；KMS/JWKS/撤销/TLS 未做；D-5/D-6/D-8 未批 | Hub API + Platform/Security + MS | 是（若启用 OBO/服务写） |
| **B7 审计** | 🟡 | B7 v1 append-only 哈希链、service-only 查询；`write_audit_events` 覆盖 briefcase create/acquire、changeset create、Phase 19 NV create/update/delete + changeset.complete；Phase 20 ext/group audit delta 0；Phase 21 audit 18 rows/mode，Phase 22 audit 11 rows/mode，但 briefcase update/keep-alive/release/delete 与 file 仍无 audit；lock/release AIRR **Proposed**；仍非 WORM | X-26：无 WORM/对象锁/异地副本/legal hold；高风险写未全覆盖；覆盖路径在 attribution enforce 下审计失败回滚（shadow 保留业务结果），未覆盖路径仍无审计；lock/locks-release、briefcase update/keep-alive/release/delete 等仍缺；`/file` initiate 是 read/presign，不计入审计 gap；extended/groups 仍无审计；lock AIRR 未批准 | Security/Compliance + Hub API | 是（实现/生产） |
| **B10 多租户** | 🚫 | `tenantId` nullable 占位且恒 NULL；跨租户负例 blocked；X-22 | 需 tenant 映射/RLS/每入口 PEP/配额/删除隔离；完成前不得宣称多租户 | Security/Data + Platform | 是（B10） |

## 5. B4/B6 路由覆盖、C0–C10 与 D-1..D-12

### 5.1 B4/B6 覆盖快照

| 指标 | 当前值 | 说明 |
|---|---|---|
| 公开 mutation handler / unique path | 100 / 100（scoped） | 不是 Hub-wide 全量；5 条 versionrefs/history mutation 未计入 |
| `@RequireAction` | 50 | 元数据存在不等于默认生效 |
| service-enabled | 27（22 公开 + 5 internal） | 公开 service 注册可达 22/22 |
| B4 live full-success | **50/50 2xx（composed）** | Phase24 补齐 checkpoint PUT 200 scheduled；总计 50/50 exercised；Phase20 19/20、Phase21 27/28、Phase22 39/40、Phase23 49/50、Phase24 +1；**full C2 未跑**（无 50-route 全量 business allow/deny；无真实 checkpoint worker/字节） |
| B4 C2 deny/guard | viewer/outsider 403 50/50；admin/owner non-403 50/50 | **guard outcomes，不是 business success** |
| B6 service+OBO | 19/19 composed | 6 briefcase + 8 locks + 5 changeset；不是单次 run |
| B6 C3 | briefcase 6/6、lock 8/8、changeset 5 handlers；NV 3 + ext 6 + groups 7 user-only live 覆盖 | 全部仍 user-only；ext/groups 无 audit/service/OBO |
| 审计 mutation | 官方 67 = 49 精确 + 0 变体 + 18 缺失 | 官方 parity 未完成 |
| 审计写行 | Phase 19 NV create/update/delete + changeset.complete；Phase 20 ext/group audit delta 0；lock/locks-release 等仍缺 | B7 不是 WORM；`/file` initiate 为 read/presign，不计入审计 gap；lock AIRR Proposed |
| PEP 例外 | 42 | 历史 43 已更正 |
| 主线 backlog | **2** | group soft-delete/direct-member default viewer + lock/locks-release audit gap |

### 5.2 B4 缺口登记（G-A/G-B）

| ID | 范围 | 状态 | 当前事实/缺口 | Owner/approver | 默认变更 |
|---|---|---|---|---|---|
| G-A1 | changesets file/complete、locks/release（4） | 🟡 | action+service/OBO 已实现；P17 B6 live 29/29 覆盖并修 owner assertion；**无 B4 action-mode canary** | Platform/Security + Hub API | 否（canary） |
| G-A2 | briefcases（6） | 🟡 | Phase 21 21B 已覆盖 6 `briefcase.write` routes 的 action+write/legacy 矩阵（admin/editor 2xx、viewer/outsider 403）；仍非完整 C2；briefcase update/keep-alive/release/delete audit 缺失；shadow body 权威仍开放 | Platform/Security + Hub API + MS | 否 |
| G-A3 | locks（8） | 🟡 | P16 8/8 enforce live（62/62）并修 `POST /locks` ownership；无 B4 action-mode canary | Platform/Security + Hub API + MS | 否 |
| G-A4 | Named Versions create/update/delete（3） | 🟡 | `version.write`；无 service/OBO，仍 user-only；**Phase 19 已 live allow/deny**（admin/editor 201/200/204；viewer/outsider 403）并新增同事务审计；**已修复 missing/soft-deleted DELETE 404 + 顺序/并发 204/404**；service token 仍 401；version.write 不在 OBO；checkpoint PUT 的 409/404 仍是 auth probe、无成功写 | ARB + Hub API + Security + MS | 是（若进 OBO） |
| G-A5 | extended-data（6）+ changeset groups（7） | 🟡 | `doc.write`；无 service/OBO；仅 group POST 有 live；DELETE/6 条 extended-data 无 live | Hub API + Platform/Security + MS | 是（若进 OBO） |
| G-A6 | iModel lifecycle/permissions（12 action） | 🟡 | 仅 PATCH changeset 的 doc.manage 实测；其余无 live action-mode；`PATCH /imodels/{id}` 是 doc.write | Platform/Security + Hub API | 否 |
| G-A7 | `POST /changesets/download/batch` | 🟡 | 无 action，仍 Manage；D-3 未决 | Platform/Security + Product | 是（读语义） |
| G-B1 | 全部 100 条公开 mutation | 🟡 | 默认 legacy；C1 legacy+write 42/42；不得把元数据存在当默认生效 | Platform/Security + Hub API | 否 |
| G-B2 | 50 条无 action mutation | 🟡 | baseline/admin、images、favorites、iModel create、access-control、download/batch 不在 B4 action 面 | Platform/Security + Hub API | 否 |
| G-B3 | baseline failed/requeue/admin（4） | 🚫 | X-27 例外；shared key 默认可达；service token 可替代未登记 | Hub API + WA Owner + Platform/Security | 是（迁移/退役） |
| G-B4 | favorites/recents（8） | 🟡 | guard 卫生修复；仍非 B4 action；无关键 malformed-ID 500 | Hub API + Platform/Security | 否 |

### 5.3 B6 缺口登记（G-C/G-D/G-E/G-X）

| ID | 范围 | 状态 | 当前事实/缺口 | Owner/approver | 默认变更 |
|---|---|---|---|---|---|
| G-C1 | briefcase shadow body userId 权威 | 🟡 | shadow service-only+body=201；enforce 下 body mismatch 403；**enforce 非默认** | Hub API + Platform/Security + MS | 是（enforce） |
| G-C2 | 19 条 service+OBO 公开写 | 🟡 | 19/19 composed；checkpoint service 非 OBO 且 404；C3 NV 已新增 user-only allow/deny + audit，extended/groups 仍未跑 | Hub API + Platform/Security + MS | 否（canary） |
| G-C3 | NV/extended-data/groups | 🚫 | 全部仍 user-only/no OBO；NV 3 + extended-data 6 + groups 7 已有 20C user-only live（13/13 doc.write 子集；20C 总 16 含 NV 3 reference）；**ext/groups 仍无审计、无 service/OBO**；**需 owner 在 D-2/D-6 决策** | Hub API + Platform/Security + MS | 是（若服务化） |
| G-C4 | baseline failed/requeue/admin | 🚫 | shared key；无 service；无 actor/requestedBy 审计 | Hub API + WA + Security | 是 |
| G-C5 | 公共 checkpoint `PUT` | 🟡 | 单一权威；user JWT 或签名 MS service（default-deny opt-in）；PUT 禁 legacy key；无 OBO；**无成功写**；worker 401 deviation；GET 仍 X-27 | Hub API + MS + Platform/Security | 否（代码已收敛） |
| G-C6 | service scope 资源绑定 | 🚫 | service scope 是 service-wide；跨 iModel 200 known gap；D-8 未批 | Platform/Security + Hub API | 是（设计/绑定） |
| G-C7 | 官方 Bearer service JWT | 🟡 | 仅 internal agent opt-in；双凭证冲突 401 已 live；owner 路由未 opt-in；错误 alg 无 live | Platform/Security + Hub API | 是（opt-in） |
| G-C8 | release 输入形态 | ✅（产品缺口关闭） | UUID-only malformed briefcase 400；release state mutation；pool DELETE 204；无当前 500 | Hub API + Platform/Security | 否 |
| G-C9 | checkpoint agent（5） | ⚪ | 仅单测；storage-token 未 live；SAS 来源/TTL/续签/日志证据不足 | Hub API + Worker + Platform/Security | 是（基础设施） |
| G-C10 | shadow `DELETE /briefcases/:pool` | 🟡 | shadow other OBO/service-only DELETE 204（无 owner check）；enforce owner 204；不得写成 401 | Hub API + Platform/Security | 是（enforce） |
| G-D1 | 共享 key 默认可达 | 🚫 | service clients off；未显式 deny；MS/WA/worker/脚本仍用；退出=一个发布周期 deny + hits=0 + 隐藏调用方清零 + 轮换销毁 | Security + SRE + MS/WA | 是（退役） |
| G-D2 | 人类/服务账号 email+password 未退役 | 🚫 | MS/WA/worker 仍读 admin/service 凭据 | Platform/Security + MS/WA | 是（退役） |
| G-D3 | KMS/RS256/JWKS/撤销 | 🚫 | 仍 HS256 共享 secret；无 kid/JWKS/jti denylist/tokenVersion | Security + Infrastructure + ARB | 是 |
| G-D4 | TLS/mTLS | 🚫 | canary 全 HTTP loopback；生产内部链路无 TLS | Security + Infrastructure/SRE | 是 |
| G-D5 | 审计覆盖 | 🚫 | Phase 19 新增 NV create/update/delete + changeset.complete 同事务行；Phase 20 ext/group audit delta **0**；仍缺 lock/locks-release、briefcase update/keep-alive/release/delete 等；`/file` initiate 是 read/presign，不计入；lock AIRR **Proposed**；B7 不是 WORM | Security/Compliance + Hub API | 是 |
| G-D6 | 隐藏调用方 | 🚫 | 未盘点完；删 key/admin 可能断脚本/DR/bench/verify-stack | Platform/Security + SRE | 是 |
| G-E1 | BFF `/api/*` | 🟡 | JWT 终止 + 逐字透传；X-27 例外；无 per-route PEP | Web/Product + Platform/Security | 否（不得宣称 PEP） |
| G-E2 | MS B3.1d 写门禁 | 🚫 | `AUTH_B3_WRITE_MODE=off` 默认；与 Hub action 模式无关；无进程 canary | MS Owner + Platform/Security | 是（对齐） |
| G-E3 | MS push/lock/NV 动作 | 🚫 | push=doc.write+changeset.push；NV/checkpoint 归类 doc.manage/p0-not-covered；与 Hub version.write 不一致 | MS Owner + Hub API | 是（对齐） |
| G-E4 | MS service token + OBO 传输 | 🟡 | 仅 fake-Hub/单测 5 files/203 tests；默认 legacy | MS Owner + Platform/Security | 是（canary） |
| G-E5 | UI Write 档 | 🚫 | 分享对话框仍 Read/Manage；`imodels_write` 仅影响 editable | Web/Product + Platform/Security | 是（UI 批准后） |
| G-X1 | checkpoint 重复路由 | ✅ 已关闭 | NamedVersionsController 重复 GET/PUT 删除；CheckpointsController 单一权威；auth probe ≠ 成功写 | Hub API | 否 |
| G-X2 | 例外计数漂移 | ✅ 已对齐 | 当前 42；历史 43 保留原文并加注；不是 ACL 结论 | Platform/Security | 否 |
| G-X3 | 投影/路由不一致 | 🚫 | 仅 `write` 时 `imodels_write` 出现在 projection，路由仍要 Manage；失败判据=同一 principal 两种结论 | Platform/Security + Hub API | 是（语义） |
| G-X4 | 官方 method/path 变体 | 🟡 | 路径/方法已关闭；语义仍开放：image typed+scalar、group soft-delete vs detach、direct-user default viewer | Hub API + Platform/Security | 是（语义） |
| G-X5 | scoped 计数/未审计 mutation | 🚫 | 100/27/22/21 是 scoped；5 条 versionrefs/history 未计；不得称全部 Hub mutation 已审计 | Platform/Security + Hub API | 否（审计） |
| G-X6 | group-add duplicate 500 | ✅ 已关闭 | P7 live 53/53；concurrent first add/sibling 残余不是重开 | Hub API | 否 |
| G-X7 | sibling direct-member re-add 500 | ✅ 已关闭 | P8 live 43/43；alias/23505/422/concurrency 残余为私有 backlog 5 | Hub API | 否 |

### 5.4 最小下一步 canary / 实现顺序（C0–C10）

| 顺序 | 动作 | 状态 | 当前证据/边界 | Owner/approver | 默认变更 |
|---|---|---|---|---|---|
| C0 | 当前 Hub 树重跑 unit gate + tree-diff 记录 | 🟡 | **223/2235 已重跑**；build/lint 0；**tree-diff 记录 UNKNOWN/未证实** | Platform/Security + Hub API | 否 |
| C1 | 5 条代表 action routes | ✅ | 5/50 exercised（4 2xx + 1 auth-only）；action 25/25；legacy+write 42/42；viewer/outsider 403 | Platform/Security + Hub API | 否 |
| C2 | B4 全 50 路由矩阵 | 🟡 | **仅 deny-side/guard-allow**：50/50 + 50/50；full business allow/deny 未跑；admin 状态非 business success | Platform/Security + Hub API + Product | 否 |
| C3 | B6 owner-route 全矩阵 | 🟡 | briefcase 6/6、lock 8/8、changeset 5 handlers；**NV 3 + ext 6 + groups 7 全部 user-only live 覆盖**（13 条 doc.write 子集；20C 总 16 含 NV 3 reference）；ext/groups 仍无 audit/service/OBO；lock/locks-release 等 audit 缺行 | Hub API + Platform/Security + MS | 否 |
| C4 | service-token 负例/边界 | 🟡 | 36/36 采样；不是全矩阵；错误 alg 无 live | Platform/Security + Hub API | 否 |
| C5 | checkpoint 路由收敛 | ✅（仅路由） | 单一权威；PUT user/签名 MS service；无成功写；worker 401 deviation；GET 仍 X-27 | Hub API + MS + Platform/Security | 否（代码） |
| C6 | baseline failed/requeue + admin 迁移/退役 | ⚪ | 未做；shared key；4 条 handler + 2 条 baseline service；`legacy_key_hits=0` 未证 | Hub API + WA + Platform/Security | 是（staging deny） |
| C7 | MS 进程 canary：B3.1d + Hub action/write + service+OBO | ⚪ | 未做；B3.1d 默认 off；push/lock/NV/acquire 未对齐 | MS Owner + Platform/Security | 是（进程 env） |
| C8 | BFF + UI：401/403 透传、Write 档 | ⚪ | 未做；UI 仍 Read/Manage；BFF 无 per-route PEP | Web/Product + Platform/Security | 是（UI 批准后） |
| C9 | KMS/RS256/JWKS/撤销/TLS | ⚪ | 未做；HS256 共享 secret；无 kid/JWKS/TLS | Security + Infrastructure | 是 |
| C10 | 默认/生产激活评审 | 🚫 | 需 C1–C9 全绿 + owner/ARB 签字 + 回滚演练；当前无签字 | Owner/ARB + Platform/Security + Product | 是（生产激活） |

> **C5 命名区分**：本表的 C5 是审计 canary 顺序中的 **checkpoint 路由步骤**；
> 外部写租约/fencing 的 C5 见 §8.3，仍 **Proposed/BLOCKED**。

## 6. 例外登记（EXCEPTIONS，27 条）

> 仅 X-01/X-02/X-03/X-14 关闭；其余 23 条 open。任何例外都不得只存在于本表
> 摘要中；权威定义、失败判据和退出条件见 [EXCEPTIONS](./EXCEPTIONS.md)。
> 违规/到期处理以原文件为准；本表不改例外状态。

| ID | 状态 | Owner/角色 | 到期/复核 | 关键残余 |
|---|---|---|---|---|
| X-01 | ✅ 已关闭（2026-11-04） | 平台/编辑器 | 2026-12-31 | 旧 RPC 三方法删除；MS 产物重建属发布前置 |
| X-02 | ✅ 已关闭（2026-11-04） | 编辑器/草图 | 2026-12-31 | 单一 Sketch 工具族；真栈 Tutorial2 通过 |
| X-03 | ✅ 已关闭（2026-11-04） | 编辑器/选择 | 2026-12-31 | store 唯一权威；真栈选择/undo 通过 |
| X-04 | 🟡 open | 前端/平台 | 2027-03-31 | 自定义 display sync/事件总线；接标准事件 |
| X-05 | 🟡 open | 后端/草图 | 2026-12-31 | 草图 op 非可逆；补可逆 op 或 HITL/审计 |
| X-06 | 🟡 open | 后端/平台 | 多实例立项前 | 单进程 30s 内存租约；多实例前需持久租约 |
| X-07 | 🟡 open | Native/架构 | 2027-03-31 | 静态 ABI；TrueForm 第二后端未落地 |
| X-08 | 🟡 open | 后端/合规 | 绳墨平替/合规方案前 | libslvs GPL-3.0-only；仅纯云 SaaS；禁止 on-prem |
| X-09 | 🟡 open | 平台/CI | 2026-12-31 | backend feature/native/editor-backend 未进托管 CI |
| X-10 | 🟡 open | 架构/DanQing | 接入 ADR 前 | DanQing 未接入；保持独立 |
| X-11 | 🟡 open | 平台/后端 | 2026-12-31 | shared `strict:false`；无 runtime handshake |
| X-12 | 🟡 open | Native/发布 | 2026-12-31 | 多份 native checkout/zip；provenance 不确定 |
| X-13 | 🟡 open | 文档/平台 | 2026-12-31 | 过期数字/基线；改脚本生成与 PR 同步 |
| X-14 | ✅ 已关闭（2026-11-04） | Web/编辑器 | 已关闭 | tutorial2 视口/取点修复；禁止放宽断言 |
| X-15 | 🟡 open | 编辑器/平台 | 2027-03-31 | 自动保存后 undo 深度边界；需声明真实边界 |
| X-16 | 🟡 open | 平台/账本（Hub） | 2027-03-31 | fork preserveHistory=true 501；非 head checkpoint 409；Duplicate 未实现 |
| X-17 | 🚫 open（默认 OFF） | 平台/账本（Hub） | 2027-03-31 | 真实 checkpoint worker/readback 未执行；flag OFF；G-H3 |
| X-18 | 🟡 open（回滚窗口） | 平台/安全 | 2026-12-31 | `SESSION_TOKEN_VIA_QUERY=allow` 回滚开关；默认 deny；到期删除 |
| X-19 | 🟡 open（回滚窗口） | 平台/安全 | 2026-12-31 | `HTTP_STATEFUL_RPC_MODE=allow`；默认 deny；到期删除 |
| X-20 | 🟡 open（已收窄） | 平台/会话（B1.2b） | 2027-03-31 | 活跃消息 ≤5s 复验；空闲 socket 约 30s 周期；无 Hub→MS 主动关闭 |
| X-21 | 🟡 open | 平台/安全 | 2027-03-31 | B6 服务身份未完成；owner 写仍 legacy；共享 key/admin 未退役；KMS/撤销/TLS 未做 |
| X-22 | 🚫 open（B10 blocked） | 安全/数据 | 多租户立项或 2027-03-31 | tenantId NULL；无 RLS/对象前缀/配额；不得宣称多租户 |
| X-23 | 🟡 open（code exit） | 平台/账本（作业面） | 2027-03-31 | Hub 契约/worker code exit；native canary/部署实机未证 |
| X-24 | 🟡 open（code exit） | 平台/账本（Hub+作业面） | 2027-03-31 | iTwin/链根双算 code exit；native canary 未证 |
| X-25 | 🟡 open | 平台/账本（MS+shared） | 2027-03-31 | D5 版本打开重跑通过；native loader 绝对路径/err.stack、B3 ACL/200–1000 未证 |
| X-26 | 🟡 open | 平台/安全 | 2027-03-31 | B7 v1 仅 authz shadow；无 WORM/异地锚定/高风险覆盖/失败阻断 |
| X-27 | 🟡 open | 平台/安全 | 2027-03-31 | B3.1d 默认 off；42 条 PEP 例外；storage/tile/WA/MS 未全接 PEP |

## 7. Release、DR、规模/HA、PDM、可观测、配额、备份与可复现

### 7.1 Release Gate G-R1..R9

| ID | 发布项 | 状态 | 当前事实/退出条件 | Owner/approver | 默认变更 |
|---|---|---|---|---|---|
| G-R1 | Release manifest | 🚫 | 缺失；`--mode release` exit 1，唯一 FAIL 即缺 manifest（waived=0/skipped=2）；manifest 是单一点部署来源 | Release Owner + Backend Build | 是（发布） |
| G-R2 | 镜像 digest 对账 | 🚫 | 8 个镜像 digest 未生成/未对账；任何重建回到 G-R2 | Release Owner + Backend Build + SRE | 是（发布） |
| G-R3 | SBOM | 🚫 | 未生成；依赖/许可清单不可对账 | Release Owner + Security/Supply Chain | 是（发布） |
| G-R4 | 签名/attestation | 🚫 | 未生成/未验签；provenance 不能与 digest 对账 | Security + Release Owner | 是（发布） |
| G-R5 | native provenance/产物冒烟 | 🚫 | 缺 provenance/artifact smoke；已知 `backend-20261125` tgz 的 native Delivery 在打开 briefcase 时挂起；`20261125b` 是预览非工业发布 | Native/Release + Backend Build + SRE | 是（发布） |
| G-R6 | 契约版本对齐 | 🚫 | 源码契约 1.85.0 vs 最后工业产物 1.64.0；最终产物必须用冻结契约版本 | Architecture/Contract Owner + Backend Build | 是（发布） |
| G-R7 | RELEASE_* 输入 | 🚫 | 20 个 RELEASE_* 输入缺失；staging 同形配置未证 | Release Owner + SRE + Product | 是（发布） |
| G-R8 | RC dry-run | 🚫 | 未执行；9 项最小证据均“未执行—需 release 环境”；`release-gate.ps1` 未跑 | Release Owner + SRE + Architecture | 是（发布） |
| G-R9 | Release Owner/标签批准 | 🚫 | 未指派/无 tag 批准；必须先于 G-R1..R8 | Product/Architecture Owner + Release Owner | 是（发布） |

> 顺序：G-R9 → G-R2 → G-R3/G-R4 → G-R5 → G-R6 → G-R1 → G-R7 → G-R8；
> 任何重建回到 G-R2。RC 当前不可执行，release 仍 blocked。

### 7.2 DR、备份、PITR、对象版本化

| 项目 | 状态 | 当前事实/缺口 | Owner/approver | 默认变更 |
|---|---|---|---|---|
| RPO/RTO | 🚫 未达标 | 仅 Phase A 单次非破坏 roundtrip：rpo≈193.82s、rto≈38.78s；目标 RPO≤5m/RTO≤1h 未达 | Data/SRE + Hub/Ledger | 是（生产 DR） |
| Postgres PITR/HA | 🚫 未做 | 无 WAL 归档/PITR/HA；单实例；无故障注入 | Data/SRE + Hub | 是 |
| 对象存储版本化/不可变 | 🚫 未做 | 无 object versioning/object lock/CRR/KMS；仅 dev Azurite 路径 | Data/SRE + Security | 是 |
| 联合恢复演练 | 🚫 未做 | 无 DB+对象存储联合恢复；integrity 扫描 exit 1（3 errors + 7 unverified） | Data/SRE + Hub/Ledger | 是 |
| 备份保留/离站/合规 | 🚫 未做 | 无生产备份策略、离站副本、保留期/DSR | Security/Compliance + SRE | 是 |

### 7.3 规模/HA、PDM、可观测、配额、可复现、租户、合规

| 项目 | 状态 | 当前事实/缺口 | Owner/approver | 默认变更 |
|---|---|---|---|---|
| 200/1000 冷开与 checkpoint 基线 | 🚫 未做 | 200/1000 报告缺失；checkpoint arm 被 G-H3 阻塞；1000 未跑 | Hub + Worker + MS | 是（性能证据） |
| 24h soak/chaos/容量 | 🚫 未做 | 无 24h soak/故障注入/容量模型；单 MS 进程；内存 lease/limit/progress | Platform/MS + SRE + Data | 是 |
| HA/多实例/队列/Redis | 🚫 未做 | 无 HA/队列/Redis HA/分布式 cron；C5 外部 lease 未实现；LS-01..07 BLOCKED | Platform/MS + Data + SRE | 是 |
| PDM（Release/BOM/Approval/Revision/WhereUsed） | ⚪ 未实现 | G5 未开始；无 PDM 服务/状态机/BOM/审批/修订/WhereUsed；无 checkpoint 绑定/outbox/audit；owner 未指派 | Product/Architecture（owner UNKNOWN/未证实） | 是（G5） |
| 可观测/SLO/on-call | 🚫 未做 | 无统一 requestId/traceId/metrics/traces；health 静态；无 SLO/alert/on-call/日志轮转；成熟度 L0–L1 | SRE + Security | 是 |
| 配额/容量/缓存/队列 | 🚫 未做 | 无 tenant/user/document/storage/daily-changeset/checkpoint/session 配额；cache/briefcase 上限/清理未做；OpLog 分页/tile orphan GC 未做 | Data/SRE + Platform | 是 |
| 可复现构建/CI/CD | 🚫 未做 | MS 构建带宿主绝对路径、锁文件/类型检查不满足；CI 仅 types/limited tests/lint；native ctest/web prod/BFF/SBOM/security scan 缺失；true-stack e2e 手工 | SRE + Backend Build + Architecture | 是 |
| 产物信任/N-2 升级/回滚 | 🚫 未做 | 无 manifest/SBOM/签名/attestation；无 staging 同形、N-2 原子升级/回滚、graceful stop/restart | Release Owner + SRE + Security | 是 |
| 多租户/数据隔离 | 🚫 B10 blocked | tenantId NULL；无 RLS/对象前缀/KMS key/配额/删除隔离；跨租户负例 blocked；X-22 | Security/Data + Platform | 是（B10） |
| 合规/许可 | 🚫 stop-ship | 无 ACIS 分发/libslvs/STEP 书面法律结论；ThickenSheet blocked-license fail-open；TrueForm M0；无 SBOM/许可矩阵/数据驻留/SOC2/ISO | Security/Legal + Product + Architecture | 是（合规） |

### 7.4 I0–I9 工业门槛（09，状态不改写）

| ID | 门槛 | 状态 | 当前状态/缺口 | 角色（建议；未签字） |
|---|---|---|---|---|
| I0 | 架构治理 | 🟡 partial | 16 决策未签；20 ADR Proposed；interface-freeze 未绿；契约未冻结 | Architecture/ARB |
| I1 | 功能正确性 | 🟡 Part Studio subset | 21 FeatureTypes 全 partial；capability ledger full=0；无 Assembly/Drawing/PDM/导入导出 | Product/Feature + Architecture |
| I2 | 几何稳健性 | 🟡 Part Studio subset | 无 fuzz/property/大模型/统一质量属性/SAB/高级 fillet 证据 | Kernel/Geometry |
| I3 | 数据完整性 | 🚫 未达 | ledger 可重写/悬挂；无真实 checkpoint/NV 只读打开；无 PITR/对象版本化/DR；fork 语义不全 | Hub/Ledger + Data |
| I4 | 安全/租户 | 🚫 未达 | MS 服务账号/共享 key；无逐 iModel ACL 端到端；groups/shares 未全执行；共享 briefcase/IPC；无 WORM/RLS/pentest | Security/Platform |
| I5 | 规模/SLA | 🚫 未达 | 单 MS；内存租约/缓存/限额；无 HA/队列/配额/容量；200/1000 未完成；24h soak 未跑 | SRE/Platform |
| I6 | 协作 | 🚫 未达 | 单写者；异步多 briefcase 未接；undo 归属未证；实时为可选 | Session/Platform + MS |
| I7 | 发布/运维 | 🚫 未达 | CI 部分/红；无 manifest/SBOM/签名/attestation；无 staging/IaC；无 requestId/metrics/SLO/on-call；release blocked | Release/SRE |
| I8 | 合规/许可 | 🚫 未达 | 无 ACIS/libslvs/STEP 法律结论；ThickenSheet fail-open；TrueForm M0；无 SBOM/许可矩阵/数据驻留/SOC2/ISO | Security/Legal + Product |
| I9 | 产品面 | 🚫 未达 | 仅 Part Studio；无 Assembly/Drawing/PDM/导入导出；capability ledger 非产品证据 | Product + Architecture |

> 09 的成熟度：CI/质量 L1、发布/追溯 L1−、环境一致性 L1、可观测 L0–L1、
> 数据完整性 L0–L1、迁移/兼容 L1、DR L0、规模/HA L0–L1；目标 L3+，DR 目标 L3。

## 8. Owner/ARB 决策登记与 Proposed 决策包

### 8.1 D-1..D-12（B4/B6，全部为建议，不是批准）

| ID | 决策 | 建议（文档原文口径） | Owner/approver | 失败判据 | 默认变更 |
|---|---|---|---|---|---|
| D-1 | B4 action+write 激活范围/顺序 | 先 canary 全 50 条；默认 legacy/manage_compat；MS/UI 未对齐前不激活 | Platform/Security + Hub API + Product | decision 与路由不一致；deny principal 2xx；合法 Write/Edit 403 | 是（生产激活） |
| D-2 | `version.write`/`doc.manage` 是否进 OBO closed scope | 本阶段不进；NV 维持 user-only；MS 需要 NV OBO 另立 ADR/迁移 | ARB + Hub API + Security | OBO 换发未批准 action；service NV 未定义 | 是（范围变更） |
| D-3 | `POST /changesets/download/batch` 读语义 | 保持 Manage；另评估是否降 Read | Platform/Security + Product | Read 用户可批量下载 changeset | 是（读语义） |
| D-4 | baseline/thumbnail/favorites/access-control 等非 action 写分类 | 不新增 B4 action；明确 iTwin/服务/user-private；不得写成 B4 覆盖 | Platform/Security + Hub API + Product | 把 `ITWINS_MODIFY`/shared key 冒充 B4 action | 否（标注） |
| D-5 | B6 shadow body userId 权威 | 生产 owner 写必须 `AUTH_WRITE_ATTRIBUTION_MODE=enforce` | Hub API + Platform/Security | service-only+body 201；OBO/body mismatch 2xx | 是（enforce） |
| D-6 | NV/extended-data/groups 的 user-only vs OBO | extended-data/groups 先 user-only；NV create/update/delete 维持 user-only，待 D-2；checkpoint PUT 签名 MS service 不得写成 NV 服务完成 | Hub API + Platform/Security + MS | service 无 OBO 写 2xx；user JWT 误拒；checkpoint 通道当 NV 服务 | 是（若服务化） |
| D-7 | baseline failed/requeue/admin 的 service-token 或退役 | 迁移到 `data.baseline.write`/新 `baseline.admin` + ops pin + requestedBy；不保留 shared key | Hub API + WA + Platform/Security | shared key 仍可用；无 actor/requestedBy 审计 | 是 |
| D-8 | service scope 是否绑定单 iModel | 明确接受 service-wide 或加资源绑定；未绑定前不得宣称跨 iModel 隔离 | Platform/Security + Hub API | token A 可读写 iModel B | 是 |
| D-9 | shared key/人类 admin 退役窗口 | 先 service token/OBO 全覆盖，再 deny 一个周期/hits=0/轮换销毁，最后删 admin 登录 | Platform/Security + SRE + MS/WA | 任一 legacy_key_hit；进程仍 email login；key 未轮换 | 是 |
| D-10 | KMS/RS256/JWKS/撤销/TLS | 服务 token 先行，用户 token 后迁；每项有 canary/回退 | Security + Infrastructure + ARB | HS256 进生产；无 kid/JWKS；撤销依赖 TTL | 是 |
| D-11 | MS/BFF/UI 对齐 | MS B3.1d 与 Hub write/action 同批 canary；BFF 保持透传不宣称 PEP；UI Write 档路由批准后 | MS Owner + Web/Product + Platform/Security | MS/Hub 结论冲突；BFF 当 PEP；UI 假可编辑 | 是 |
| D-12 | 审计/B7 扩展 | 至少覆盖 lock/release/NV、service actor、requestedBy/on-behalf、失败回滚 | Hub API + Security/Compliance | 高风险写无审计行；未覆盖路径审计失败不阻断（Phase 19 已覆盖 NV/changeset.complete，enforce 下回滚） | 是 |

> D-2/D-6 的具体选项、后果与推荐见
> [B6 NV/extended-data/groups 分类决策包](./B6-NV-EXTENDED-GROUPS-CLASSIFICATION-2026-11-29.md)；
> 该决策包也是 **Proposed，未选择、未批准**。

### 8.2 C10 与 G2 ARB

| 项 | 状态 | 当前事实 | Owner/approver | 默认变更 |
|---|---|---|---|---|
| C10 生产激活 | 🚫 | C1–C9 未全绿；无 owner/ARB 签字；无回滚演练 | Owner/ARB + Platform/Security + Product | 是（生产） |
| G2 冻结总状态 | 🚫 未冻结 | ADR-G2-01 Proposed；Feature Manifest v0 Proposed/无实现；S-G2-01 Not run；G1 0/15；无 ARB 签字 | Architecture/ARB + P1 Contract Owner | 是（契约） |

| G2 未决项 | 状态 | 当前提议/问题 | ARB 裁决点 |
|---|---|---|---|
| S3 / D-M0-2 | 🟡 Proposed | `paramsVersion` 位置 | 冻结前确认 paramsVersion 的契约位置/迁移语义 |
| S4 / D-M0-4 | 🟡 Proposed | `formSchema` 位置/生成边界 | 确认表单 schema 是否随 manifest 冻结 |
| S5 / D-M0-1 | 🚫 未决 | Feature Manifest 存储位置 | 选择存储/冻结位置 |
| S6 / D-M0-5 | 🟡 Proposed | sketch params 延后 | ARB 决定延后是否成立 |
| D-M0-3 | 🟡 Proposed | package/interface 版本不一致 | 版本对齐/诊断子码 |
| D-M0-6 | 🟡 Proposed | handshake enforce 时机 | 何时强制 runtime handshake |
| D-M0-7 | 🟡 Proposed | migration owner | 迁移责任人/流程 |
| D-M0-8 | 🟡 Proposed | manifest hash 形状 | hash 覆盖范围/生成方式 |
| D-M0-9 | 🟡 Proposed | anchor envelope | target 写回/链锚定边界 |

> S1/S2 是事实勘误，不需 ARB；G2 仍未冻结，S3–S6/D-M0 的提案不得当成冻结契约。

### 8.3 C5 外部写租约/ fencing（与 checkpoint C5 区分）

| 项 | 状态 | 当前事实 | Owner/approver | 默认变更 |
|---|---|---|---|---|
| C5 ADR | 🚫 Proposed/未批准 | [ADR-G1-C5-EXTERNAL-LEASE](./ADR-G1-C5-EXTERNAL-LEASE.md) 无 owner/ARB 签字；C5 未实现 | Architecture + Platform/MS + Data + SRE + Security + ARB | 是（多实例） |
| C5 实现 | 🚫 未实现 | 仅 fail-closed 启动守卫：`EXTERNAL_LEASE_MODE=off`、`MS_INSTANCE_COUNT=1`；`shadow`/`enforce` 启动拒绝 | Platform/MS + Data | 是 |
| LS-01..LS-07 | 🚫 全部 BLOCKED/未运行 | 外部 lease/双实例/fencing/epoch/写屏障/DR/审计等逐项未证 | ARB + Platform/MS + Data + SRE | 是 |
| 回滚 | 🟡 已有设计 | enforce→off + 单实例；保留 lease 表/行；不自动 resume、不自动多实例 | Platform/MS + SRE | 否 |
| C7 reattach | 🟡 有 canary | C7 同主体 grace reattach 不等于 C5；C7 默认 off | Session + MS | 否 |

### 8.4 Release-edge tile 签名（Proposed）

| 项 | 状态 | 当前事实/阻塞 | Owner/approver | 默认变更 |
|---|---|---|---|---|
| tile 签名 AIRR | 🚫 Proposed | [AIRR](./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md) 未批准/未实现；CCB-20261128-001 Proposed 无签字 | P1 Architecture/Platform + MS Owner + Release Owner | 是（发布边缘） |
| release 现状 | 🚫 | release tile **24×403 / 0×200**；editor 可连接但 tile 渲染未证；静态 release-edge 测试 11/11 仅 fail-closed；设计公式 probe 不是证据 | Release Owner + Edge/Ops | 是 |
| 未决安全项 | 🚫 | iModel-scoped 签名/formula/TTL/secret rotation/secure_link 语义/secret regex/CCB；`RELEASE-EDGE.md` §4.1 轮换冲突需先解 | Security + Edge/Ops + ARB | 是 |

## 9. UNKNOWN / 未证实清单

以下项目**没有足够公开证据**，不得按“已通过/已完成”填写；需要 next action 时先补证据。

- C0 的 tree-diff 记录（224/2239 已重跑，build/lint 0，但 tree diff 记录 UNKNOWN/未证实）。
- B3 的 4 个 unproven 格：foreign-iModel service scope（A/B 200，服务级 scope 不是 ACL pass）、WA baseline（仅共享 key，任意 iModel/job 202）、SAS replay（bearer 无用户/session 绑定）、tile public URL（形状 only，无浏览器/渲染证据）。
- 生产 Azure 账号级 public-access 设置；release/live edge；storage 仍为 **partial**。
- tile 渲染/逐用户 tile auth；release-edge app tile 24×403。
- export `/ipc` ACL/native export；revocation window/p95；浏览器/WS 全负例；retry CSRF 中间件先于认证（仍 fail-closed，但不是 handler 401）。
- G-H3：核心 + queue/service-token 内部 agent 已证（§43/§44）；ready metrics 与 NV 只读 UI 已实现并提交审查分支（§45）；严格 Playwright UI A/B/C 3/3 PASS；**P29 service-token queue/heartbeat + worker data-plane changesets/checkpoints token + metrics success/ready/binding 真栈 PASS（§46）**；仍缺 MS/WA shared-key 退役、`data.briefcases.read` worker 路由、真实 idempotent/conflict metrics、scale/HA/DR/release/Gate；**G-H2 已修复**（§42，complete/remove 同步 + backfill，P25b 硬化后真实栈复验；A5c 为既有 history-hole guard，不是计数漂移）；G-H4：无 HTTP checkpoint delete route；G-H5：flag OFF 501 不是验收 4xx。
- G-H1：canonical `migration:run` 仍不支持 fresh DB；ordered bootstrap 59/59 已有，CI job **configured-not-run**。
- D5/D6/D7/D8 的早期 default-off 实现不是 P1 证据；restore/compare/refs/Where Used 未证。
- C5 外部 lease、双实例、fencing、epoch、lease DB RPO/RTO、审计 sink、C7 dirty reattach 未证。
- C7 tracked release compose、生产 PKI、>24h、逐用户 Hub ACL、tile 签名/渲染、pending-txn 崩溃持久性未证。
- B4 full C2 business allow/deny per-route 已在 Phase 28 单隔离栈分组顺序完成（当前 HEAD，`c2-20261130015433-66efbc13`）：admin/editor 2xx 50/50、viewer/outsider 403 50/50、missing/duplicates/deviations 0、deny 无 mutation、全部 route PASS；断言 40/40、cleanup 11/11。#38 仍为 `200 scheduled` scoped（无 worker/字节/readback）；service/OBO/legacy 未跑；B4U 仍 30/50，**B4 activation/B6/Gate 未宣称**。Phase 24 的 composed 50/50 是历史时点。
- **Phase 23/24 coded-4xx deviations**：POST body pool `-1` 为 422（不是 400）；`"not-a-number"` 为 422；valid int4 max 404；checkpoint-worker 401 route-pin deviation；均为 coded 4xx/401，不是 500。没有 full 50-route rerun；50/50 是 composed，不是 full C2/B4 完成。
- **B4 计数更正**：Phase 20 的 13-list 含 Phase9 nestedCreate、Phase 21 的 9-list 含 Phase9 briefcase PATCH；真实新增分别为 12、8，Phase22 后为 39/40。per-route 20C/21B/22C 矩阵仍有效；见 [B4/C2 对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)。
- **Phase 21 lastUsedAt semantics caveat**：DELETE 经 `@UpdateDateColumn` 推进 `lastUsedAt`；后续 keep-alive 尝试不再改变。除非 owner 明确要求删除时冻结，否则不按产品缺陷处理。
- **Cross-user briefcase legacy ownerScope**：Phase 21 legacy+write 的 briefcase update/keep-alive/delete 为 document-scoped 200/204/204；release/file/complete 403；记录为 contract note，不是 per-user ownership 通过。`POST /file` 的 201 是 OpenAPI annotation 修正（wire 已 201）。
- NV create/update/delete 已有 19B/19C live allow/deny + 同事务审计，但仍 user-only/no OBO；extended-data 6 + groups 7 已有 20C user-only live（13 条 doc.write），但仍无 audit、无 service/OBO；checkpoint PUT 已有 200 scheduled（Phase 24 隔离 canary），但没有 `state=successful`/真实字节/readback/NV 打开；worker 401 是 fail-closed route-pin deviation；`G-C9` checkpoint agent 仅单测。
- **Cross-user ext/group 写为 document-scoped**：editor2 可 PATCH/DELETE editor1 创建的 ext/group；当前无 per-user ownership contract。这是 owner/ARB 要裁决的安全语义问题，不是已确认 defect；不得写成逐用户隔离通过。
- **Concurrent group-member add FK/count race** 未复现/未关闭；unique conflicts 409，FK race 未证明关闭。
- B6 审计：NV create/update/delete + changeset.complete 已有行；ext/group audit delta 0、无 ext/group audit actions；仍缺 lock/locks-release、briefcase update/keep-alive/release/delete 等；lock/release AIRR **Proposed**；`/file` initiate 是 read/presign，不计入；B7 不是 WORM。
- shared key/人类 admin 退役、KMS/RS256/JWKS/撤销/TLS、owner-route Bearer service JWT opt-in 未做。
- 200/1000 冷开、24h soak/chaos、容量/SLO/on-call、配额、PITR/对象版本化/联合恢复未做。
- PDM/Assembly/Drawing/导入导出无实现证据；G5 未开；PDM owner 未指派。
- `EXCEPTIONS.md` 27 条不变；PEP 42 是当前反射计数；历史 43 是已更正误写。

## 10. 对照与历史口径（避免误读）

| 项目 | 历史时点 | 当前口径 | 说明 |
|---|---|---|---|
| B4 live | D7/P4–P8 1/50 | **Phase 28 full C2 50/50 allow/deny（当前 HEAD）；B4 未完成** | Phase 18 4/50、5/50；Phase 19 3 NV；Phase 20 19/20（12 true new）；Phase 21 27/28（8 true new）；Phase 22 39/40（+12 doc.manage）；Phase 23 49/50（+10 doc.write）；Phase 24 checkpoint PUT 200 scheduled；Phase 28 单栈分组 full C2 admin/editor 50/50、viewer/outsider 50/50、#38 200 scheduled scoped；B4U 30/50，B4/B6/Gate 未宣称 |
| B6 live service+OBO | D7/P4–P14 7/19 | **19/19 composed** | 19/19 不是单次 run，不是 B6 完成；Phase 19/20/21 不变 |
| PEP 例外 | 公开文档旧口径 43 | **42** | 43 已由 2026-11-28 P4 审计更正；历史文本保留并加注 |
| Phase 9 测试 | 206/1980 | **224/2239** | 后续 Phase 10–25 代码/测试推进（+G-H2 1 suite/4 tests） |
| Phase 10 测试 | 206/1990 | **224/2239** | 同上 |
| Phase 16 测试 | 215/2133 | **223/2235** | 同上 |
| Phase 18 测试 | 217/2174 | **223/2235** | Phase 19/20/21/22/23 source/test changes |
| Phase 19 测试 | 219/2192 | **223/2235** | Phase 20/21/22/23 source/test changes |
| Phase 20 测试 | 221/2212 | **224/2239** | Phase 21/22/23/25 source/test changes（+G-H2 1 suite/4 tests） |
| Phase 21 测试 | 221/2218 | **224/2239** | Phase 22/23/25 source/test changes |
| Phase 22 测试 | 222/2222 | **225/2273** | Phase 23/25/28 Hub source/test changes（ready metrics 新增 registry/control-plane tests）；web/viewer UI tests 单列 |
| 主线 backlog | 1 → 2 → 3 | **2** | Phase 19/20/21 后为 group + lock/locks-release audit gap；另有私有 backlog 5/6，不是同一计数 |
| storage | fail/security gap → partial | **partial** | dev/default 已加固；生产/release/live/逐用户 ACL/tile 渲染未证 |
| C5 checkpoint 路由 | Phase 5 收敛 | **代码单一权威；Phase24 有 200 scheduled 调度写，无 `state=successful` 生成写** | 与外部 lease C5 不同 |
| D5 G-H1 | “blocked” 快照 | **ordered bootstrap 已交付；canonical 仍不可用；CI 未首跑** | D5 仍 🟡，G-H3 未解；G-H2 已修复（§42） |

## 11. 相关文档

- [P1-STATUS](./P1-STATUS-2026-11-25.md)（任务级证据与 §36 当前收口）
- [TEAM-BOARD](./TEAM-BOARD-2026-11-25.md)（Phase 2–20 原始任务行）
- [B4/B6 路由覆盖审计](./B4-B6-ROUTE-COVERAGE-2026-11-28.md)
- [B4/C2 计数对账](./B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)
- [B6 NV/extended-data/groups 分类决策包](./B6-NV-EXTENDED-GROUPS-CLASSIFICATION-2026-11-29.md)
- [B7 锁/锁释放写审计 AIRR（Proposed）](./AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md)
- [EXCEPTIONS](./EXCEPTIONS.md)
- [G0 Gate 报告](./G0-GATE-REPORT-2026-11-24.md) / [G0 决策登记](./G0-DECISION-REGISTER.md)
- [G1 执行计划](./G1-EXECUTION-PLAN.md)
- [G2 ARB 决策包](./G2-ARB-DECISION-PACKET-2026-11-27.md) / [G2 契约冻结计划](./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md)
- [Release 决策包](./RELEASE-DECISION-PACKET-2026-11-27.md)
- [C5 外部租约 ADR](./ADR-G1-C5-EXTERNAL-LEASE.md)
- [Release-edge tile 签名 AIRR](./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md)
- [工业就绪计划](./INDUSTRIAL-READINESS-PROGRAM-2026-11-24.md)
- 架构评估 [08](../research/lubancad-architecture-assessment/08-ARCHITECTURE-EXTENSIBILITY.md)、[09](../research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md)、[10](../research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md)
- [团队执行方案](./TEAM-EXECUTION-PLAN-2026-11-25.md)
- [文档索引](../README.md)

> 结束语：本清单的用途是让 owner 直接看到“做了什么、证据在哪、还差什么、
> 谁批、是否改默认值”。任何 Gate/Release/DR/生产结论必须以正式签字记录为准。

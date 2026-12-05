# G1 工程关闭状态（2026-12-05）

> 性质：**工程证据状态更新，不是 G1 Gate 签字。** G0 仍 NO-GO；G1 formal
> 仍 **0/15**；G2 未冻结；Stage 1 未启动。Owner D28 的 S1–S10 合并签字是
> 政策/责任记录，不改变 Gate。
>
> 本轮在三仓推进了 G1 工程项：Hub main `0e9948c`、public `68a469652b`、
> private Stage 0b `8432eaf`。以下“工程状态”只描述代码/测试/证据，不等于
> Gate 关闭；每个 criterion 仍需冻结点复核与 Gate 记录。

## 1. 逐项状态

| # | G1 criterion | 工程状态 | 本轮证据 | 仍缺（Gate/工程） |
|---|---|---|---|---|
| 1 | 双用户同文档隔离 | **实现级关闭（本地/LAN 单实例形态）** | 隔离真实栈 editor + viewer 36/36：无 kick、requestId 不串、命令/undo 不泄漏；B 读只读副本，A undo 正常；deterministic isolation tests | 浏览器双页真实栈；per-user Hub ACL download/open 仍属 #2 |
| 2 | 非成员全入口 403 | **PARTIAL（Hub + MS/WA 产品数据面关闭；system/worker 未迁移）** | signed service token 必须同 iModel OBO；8 读 + 4 写 + 管理路由 outsider 403；export 501；share deny 阻断 iTwin 管理；MS/WA 全产品数据面读（changesets/briefcases/checkpoints/locks/namedversions）+ 写改发 service token+OBO，enforce 无 legacy 回退；BFF 剥离浏览器 service 头；聚焦 190 + WA 129 + BFF 39 绿；X-27 仍 open | checkpoint worker 仍随请求发共享 key；Hub 默认 off，Stage 1 需显式组合（模板见 `.env.example`）；unclassified system 路由（baselinefile/admin/retry/WA 内部）仍共享 key；checkpoint worker scope-only；object storage；real-stack canary；X-21/X-27 未关闭 |
| 3 | inactive/locked/deleted + 注册 | **实现级关闭（Hub/Stage 1 auth 范围）** | `AUTH_REGISTRATION_MODE` 默认 closed；login/JWT/WS probe 拒绝 locked/soft-deleted；UserMapper lock 字段修复；unit 2340 + e2e 22/22 | 实验 OIDC/device 非 Stage 1 入口未改；Gate 签字 |
| 4 | Token/注销/WS 撤销 | **PARTIAL** | query credential 拒绝+日志脱敏；logout 下一请求 401；5s revalidate；真实隔离栈 idle `/ipc`/`/ws` 在 ~3.5s 关闭 4401 | 轮询非主动 push；Hub slow/outage 可延后；nginx error_log 仍可能回显 request line；需 ARB 接受范围 |
| 5 | Groups/shares/link shares | **PARTIAL（Hub authz 语义大幅关闭）** | share deny 先于 cache，阻断 iTwin 管理；Edit share 422 `WriteSemanticsDisabled`；write 不能半激活；无 fake link API；group detach 不删组/成员，detached 不授权；group-member role PATCH 仅 roleIds 且校验 path iTwin；group-add viewer 行按 origin 清理；deny break-glass `off` 默认 fail-closed / `owner` opt-in+audit；Hub unit 2417/2417、DB integration 20/20、migration 61/61 | iTwin share 仅 API、无 UI；detach/cleanup 无 webhook/audit；无 re-attach API；pre-migration 行按 direct 处理；默认 manage_compat/legacy；Gate 签字 |
| 6 | Changeset 不可变 | **关闭（请求的 DB 边界范围）** | PG 17 真实 DB 15/15：第二 root/parentId 改写/checksum+chainHash 协调重写/hole-punch/TRUNCATE/未完成行不可见；409/422 稳定码；migration 60/60 与回滚 | DB 无法证明 blob size/SHA；自洽伪造 sealed tip 仅能靠 DML 角色/外部审计 |
| 7 | Hanging changeset + NV ghost | **关闭（请求范围）** | 同 id 重试 reactivate/reuse；reaper-retired 恢复；outbox job 先于 ready、无提前 binding；真实 PG 15/15 | 当前代码 fault-injection 真实 worker 重演与 ready event/counter 仍需冻结点证据（G-H3 部分） |
| 8 | NV checkpoint/版本只读/restore | **PARTIAL（实现完成，flag 默认 OFF）** | NV→checkpoint binding/read-only/compare exact checkpoint/ACL；restore plan append-only newHead；真实 e2e 11/11；host-native spike PASS；`HISTORY_RESTORE_ENABLED` ON：sealed T+1..H range、job-scoped staging upload、H+1 append、head-moved 409、旧行不变；worker tracking guard/revert/schema-crossing/语义回读；Hub unit 2468、restore e2e 4/4、worker 274 + native restore 5/5、migration 63；restore changeset 记录 requester actor | 默认 OFF；无 live release-stack canary；Hub 不能独立重算 native LZMA id（worker-attested+shape/parent/index/chain）；head_moved 完成冲突留 job 至 lease/reaper；canonical copy→DB append 窄竞态；元素/特征级 content diff 未接 |
| 9 | Fork/Duplicate/History | **PARTIAL（实现完成，flag 默认 OFF）** | history copy 默认 ON（kill switch）+ checkpoint FK safe 真实 e2e；K=0 duplicate；native spike PASS；`FORK_DUPLICATE_ENABLED` ON 路径：空目标容器、notInitialized+Create op+durable job+`materializationJobId`、recovery exclusion、native strip/fingerprint、CloudSqlite init/upload/readback（真实 Azurite bridge PASS）、index-0 checkpoint+Initialized、failure compensation；Hub unit 2435、duplicate e2e 5/5、worker 260 + 1 opt-in bridge、migration 62 | 默认 OFF；无 live release-stack canary；ARB 需接受 snapshot 语义（目标无源 history）；terminal failure 无自动清理；worker/native 仍需真实 Hub 下载/SAS/lock 全链 |
| 10 | 200/1000 cold-open | **证据完整** | same-fixture 1000b baseline+checkpoint 各 PASS 3/3；baseline pull p50 93,259ms→checkpoint 0；open 39.6→14.8ms；checkpoint 4,194,304B SHA readback；RPO/RTO 报告 | Gate 0 target 数值未定；checkpoint 依赖已提交 worker grant-rewrite fix（`12a9db9`）；200 baseline 未本机重跑 |
| 11 | 读纯性/cache/undo 归属 | **实现级关闭** | 默认 enforce；read-only zero-write/pull invalidation/undo ownership 真实 DB；ChangeSet0 first-push bug 修复；OpLog author pull 隔离 | 非默认 rollback flags 仅显式回滚；Gate 签字 |
| 12 | 备份/PITR/对象版本/DR | **PARTIAL（本地真实 S3 服务已补证）** | 多次隔离 PITR+对象版本联合恢复（PG WAL/basebackup + S3Mock/MinIO versioning）；2026-12-05 单节点 MinIO：object-lock GOVERNANCE 阻止受保护版本删除、lifecycle 规则回读、永久版本删除有效、合成 Hub/MS 风格 schema 14 项形状检查；RPO ~2.0s/RTO ~4.96–5.5s；联合 6 行/6 版本 SHA 校验；101/101 unit | 单节点 MinIO（无 HA/CRR/KMS/离站备份）；lifecycle 未等待实际过期；retention 治理/备份策略未证；synthetic schema 非真实 Hub/MS；HITL 签字；不宣称生产 DR |
| 13 | 真实 userId 归因 | **实现级关闭（enforce）** | OpLog author 服务端派生、client 不可覆盖；Hub changset/briefcase/write_audit `actorUserId` 真实用户；真实栈 attribution 12/12；first attribution OBO hint 修复 | 默认仍 off；enforce 需 Hub OBO/服务 token 配置；ConfigAudit stable userId 需 schema/ARB；NV 写入仍 legacy |
| 14 | Interface-freeze/CI/contract/full e2e | **PARTIAL** | public hosted CI 47493420404 全绿（含 DR unit）；private hosted CI、interface-freeze、contract freeze 1.87/1.1 绿；backend 291 files/3358；Hub unit 2468；e2e Azurite endpoint fail-closed（14 unit）+ 隔离端口文档 | native ctest 29/54 runnable（24 missing executables、7 parity fail）；full e2e 未跑（live 禁止，无隔离全栈）；local release hygiene 仍用 1.86 dist-backend |
| 15 | 无未决架构依赖的新功能 | **NOT MET / 决策包已备，待 ARB 裁决** | 审计未发现 G1 窗口后新增产品功能广度；`G1-15-SCOPE-DECISION-PACKET-2026-12-05.md` 给出 A/B/A+ 解释、基线 `b92a2d8fa4` 变更分类、Q1–Q8 模板；applyFeatureOps/stableId/tree DTO/1.0.3 属平台/gate，但依赖 D0-10/D0-11/D0-15、ADR-G2-04/05/08/12 等 Proposed | Owner/ARB 选择解释与基线；补 CCB 1.86/1.87 记录、G0-GAP-06、schema/config/undo 签字 |

## 2. 结论

- **工程上**：G1 的 #3/#6/#7/#11/#13 已达到实现级关闭；#1/#10 证据完整但
  仍有 Gate/环境限定；#2/#4/#5/#8/#9/#12/#14 partial；#15 需 ARB 范围决定。
- **Gate 上**：**G1 仍 0/15**。没有任何 criterion 同时具备完整证据和 Gate
  签字；G0 仍 NO-GO；G2 未冻结；Stage 1 未启动。
- 所有 partial 项的具体缺口见上表和
  `G0-G1-INDEPENDENT-ASSESSMENT-2026-12.md`。

## 3. 冻结点与证据

- Hub main `92ca227`；public `52786438`；private Stage 0b `a6fb670`（含 native
  spike、Duplicate/restore worker）。
- 新增 Hub 迁移 63/63；Hub unit 2468/2468、DB integration 20/20、duplicate
  relational e2e 5/5、restore relational e2e 4/4；backend 291 files/3358 pass
  （1 expected/24 skipped，tsc 0）；BFF 39/39、WA 129/129、worker 274 + 1 opt-in
  Azurite bridge + native restore 5/5；public G1 hosted CI 47493420404 全绿。
- 证据目录：`docs/canary/g1-session-20261205/`（#1/#4/#13）、
  `g1authz`/`g1-groups`/Hub 分支测试、`scripts/dr/`（#12）、
  `bench-out/run-1000*`（#10）。
- 无 release/tag/publish；除下述一次性 e2e 事故外，live release stack 未触碰：
  隔离 full-e2e 因 `e2e/seed.ts` 旧硬编码向 live Azurite 写入 1 个未被 live DB
  引用的 orphan blob（container `imodelhub`，`imodels/29a16e31-88bd-442c-bd09-fcb54aaf8838/baseline/baseline.bim`，
  1,409,024 bytes）。Owner 已批准；2026-12-05 已通过 Blob API（`deleteSnapshots:'include'`）
  删除，复核 blob 404、该 iModel 前缀 0 对象，live Azurite 仍 healthy。Azurite 卷内
  raw extent `9e837253-6abf-4aae-a57b-e8c20e1c7bc2`（1,409,024 bytes）仍为未引用
  残留，未改写/重启 live Azurite；若要物理回收需另行批准停机维护。e2e 已改为 fail closed。

## 4. 下一步（Gate 关闭前）

1. #2/#4/#5：完成 checkpoint worker/剩余 system 路由 shared key 退役、真实栈
   OBO canary、group detach audit/re-attach 与默认策略的 Owner/ARB 决策。
2. #8/#9：spike 与两条执行路径均已实现（flag 默认 OFF）。仍需真实 Hub
   下载/SAS/lock 全链 canary、native LZMA id 独立校验、restore head-moved
   job 自动终结、自动清理与 ARB snapshot 语义接受。
3. #12：真实对象存储 retention + Hub/MS 业务 schema + 备份计划/HITL。
4. #14：native ctest 缺失可执行文件/7 parity 修复；隔离全栈 e2e（必须显式
   `E2E_AZURITE_ENDPOINT`）；重建本地 dist-backend 至 1.87。
5. #15：Owner/ARB 按决策包选择 A/B/A+，并补 CCB/G0-GAP-06 记录。
6. G0：16 decisions/20 ADRs/S0 spikes/legal 结论仍待 Owner/ARB/Legal；在这些
   关闭前，G0 NO-GO、Stage 1 不能启动。

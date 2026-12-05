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
| 2 | 非成员全入口 403 | **PARTIAL（Hub 侧大幅关闭）** | service token 必须同 iModel OBO；8 读 + 4 写 + 管理路由 outsider 403；export 501；share deny 阻断 iTwin 管理；X-27 42→41 | 旧 X-API-Key service-wide bypass（AUTHZ_ENFORCE=off）；MS/BFF/WA OBO 迁移；checkpoint worker scope-only；object storage |
| 3 | inactive/locked/deleted + 注册 | **实现级关闭（Hub/Stage 1 auth 范围）** | `AUTH_REGISTRATION_MODE` 默认 closed；login/JWT/WS probe 拒绝 locked/soft-deleted；UserMapper lock 字段修复；unit 2340 + e2e 22/22 | 实验 OIDC/device 非 Stage 1 入口未改；Gate 签字 |
| 4 | Token/注销/WS 撤销 | **PARTIAL** | query credential 拒绝+日志脱敏；logout 下一请求 401；5s revalidate；真实隔离栈 idle `/ipc`/`/ws` 在 ~3.5s 关闭 4401 | 轮询非主动 push；Hub slow/outage 可延后；nginx error_log 仍可能回显 request line；需 ARB 接受范围 |
| 5 | Groups/shares/link shares | **PARTIAL（Hub authz 语义关闭）** | share deny 先于 cache，阻断 iTwin 管理；Edit share 422 `WriteSemanticsDisabled`；write 不能半激活；无 fake link API | group membership 数据模型 backlog（删除成员软删组/角色语义）；iTwin share 仅 API、无 UI；deny 可锁死唯一 admin，无 break-glass；默认 manage_compat/legacy |
| 6 | Changeset 不可变 | **关闭（请求的 DB 边界范围）** | PG 17 真实 DB 15/15：第二 root/parentId 改写/checksum+chainHash 协调重写/hole-punch/TRUNCATE/未完成行不可见；409/422 稳定码；migration 60/60 与回滚 | DB 无法证明 blob size/SHA；自洽伪造 sealed tip 仅能靠 DML 角色/外部审计 |
| 7 | Hanging changeset + NV ghost | **关闭（请求范围）** | 同 id 重试 reactivate/reuse；reaper-retired 恢复；outbox job 先于 ready、无提前 binding；真实 PG 15/15 | 当前代码 fault-injection 真实 worker 重演与 ready event/counter 仍需冻结点证据（G-H3 部分） |
| 8 | NV checkpoint/版本只读/restore | **PARTIAL** | NV→checkpoint binding/read-only/compare exact checkpoint/ACL；restore plan append-only newHead；真实 e2e 11/11 | restore **执行**需 native content materializer；元素/特征级 content diff 未实现；只读 ledger compare |
| 9 | Fork/Duplicate/History | **PARTIAL** | history copy 默认 ON（kill switch），head/mid-history K copy + checkpoint FK safe 真实 e2e；K=0 duplicate | `Duplicate` K>0 仍 501 `ForkDuplicateUnsupported`（需 native squash）；默认行为变更需 Gate/ARB |
| 10 | 200/1000 cold-open | **证据完整** | same-fixture 1000b baseline+checkpoint 各 PASS 3/3；baseline pull p50 93,259ms→checkpoint 0；open 39.6→14.8ms；checkpoint 4,194,304B SHA readback；RPO/RTO 报告 | Gate 0 target 数值未定；checkpoint 依赖已提交 worker grant-rewrite fix（`12a9db9`）；200 baseline 未本机重跑 |
| 11 | 读纯性/cache/undo 归属 | **实现级关闭** | 默认 enforce；read-only zero-write/pull invalidation/undo ownership 真实 DB；ChangeSet0 first-push bug 修复；OpLog author pull 隔离 | 非默认 rollback flags 仅显式回滚；Gate 签字 |
| 12 | 备份/PITR/对象版本/DR | **PARTIAL** | 5 次隔离 PITR+对象版本联合恢复（PG WAL/basebackup + S3Mock versioning）；RPO ~2.0s/RTO ~4.3–5.5s；联合 6 行/6 版本 SHA 校验 | 对象 store 为 emulator；retention enforcement 未证；synthetic schema 非 Hub/MS；单节点/无 HA/无生产/HITL；不宣称生产 DR |
| 13 | 真实 userId 归因 | **实现级关闭（enforce）** | OpLog author 服务端派生、client 不可覆盖；Hub changset/briefcase/write_audit `actorUserId` 真实用户；真实栈 attribution 12/12；first attribution OBO hint 修复 | 默认仍 off；enforce 需 Hub OBO/服务 token 配置；ConfigAudit stable userId 需 schema/ARB；NV 写入仍 legacy |
| 14 | Interface-freeze/CI/contract/full e2e | **PARTIAL** | public hosted CI 47475364877 全绿；private hosted CI、interface-freeze、contract freeze 1.87/1.1 绿；backend 291 files/3358；Hub unit 2387 | native ctest 29/54 runnable（24 missing executables、7 parity fail）；full e2e 未跑（live 禁止，无隔离全栈）；local release hygiene 仍用 1.86 dist-backend |
| 15 | 无未决架构依赖的新功能 | **NOT MET / 需 ARB 范围裁决** | 审计未发现 G1 窗口后新增产品功能广度；applyFeatureOps/stableId/tree DTO/1.0.3 属平台/gate，但依赖 D0-10/D0-11/D0-15、ADR-G2-04/05/08/12 等 Proposed | ARB 需明确 #15 是“产品广度”还是“字面依赖”；补 CCB 1.86/1.87 记录、G0-GAP-06、schema/config/undo 签字 |

## 2. 结论

- **工程上**：G1 的 #3/#6/#7/#11/#13 已达到实现级关闭；#1/#10 证据完整但
  仍有 Gate/环境限定；#2/#4/#5/#8/#9/#12/#14 partial；#15 需 ARB 范围决定。
- **Gate 上**：**G1 仍 0/15**。没有任何 criterion 同时具备完整证据和 Gate
  签字；G0 仍 NO-GO；G2 未冻结；Stage 1 未启动。
- 所有 partial 项的具体缺口见上表和
  `G0-G1-INDEPENDENT-ASSESSMENT-2026-12.md`。

## 3. 冻结点与证据

- Hub main `0e9948c`；public `68a469652b`；private Stage 0b `8432eaf`。
- 新增 Hub 迁移 60/60；Hub unit 2387/2387；backend final11 291 files/3358
  pass（1 expected/24 skipped，tsc 0）；public G1 hosted CI 全绿。
- 证据目录：`docs/canary/g1-session-20261205/`（#1/#4/#13）、
  `g1authz`/Hub 分支测试、`scripts/dr/`（#12）、`bench-out/run-1000*`（#10）。
- 无 release/tag/publish；live release stack 未触碰。

## 4. 下一步（Gate 关闭前）

1. #2/#4/#5：完成 MS/BFF/WA OBO 迁移、旧 shared key 退役、group 数据模型/
   break-glass/默认策略的 Owner/ARB 决策。
2. #8/#9：实现 native content materializer（restore 执行与 Duplicate squash）。
3. #12：真实对象存储 retention + Hub/MS 业务 schema + 备份计划/HITL。
4. #14：native ctest 缺失可执行文件/7 parity 修复；隔离全栈 e2e；
   重建本地 dist-backend 至 1.87。
5. #15：ARB 对“产品广度 vs 字面依赖”的范围裁决与 CCB/G0-GAP-06 记录。
6. G0：16 decisions/20 ADRs/S0 spikes/legal 结论仍待 Owner/ARB/Legal；在这些
   关闭前，G0 NO-GO、Stage 1 不能启动。

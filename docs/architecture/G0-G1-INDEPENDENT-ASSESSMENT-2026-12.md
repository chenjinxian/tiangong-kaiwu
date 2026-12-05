# G0/G1 独立架构评估（2026-12-05）

> 性质：**独立只读评估**。基于公开仓代码/文档、公开证据摘要和冻结点（public
> `5a6eedc45d`、private 证据见受控 store）进行复核；不启动栈、不修改代码、不
> 替代 ARB 签字。**评估不改变任何 Gate 状态，也不宣称生产可用或 Stage 1 入口。**
>
> 结论先行：**G0 = NO-GO；G1 = 0/15。** 近期 Owner/Stage 1 签字是政策/范围
> 决定，不是 G0/G1 工程证据，也不改变本结论。

## 1. G0 评估

### 1.1 定义与判据

G0 是“决策基线”门：所有 one-way doors 必须有决定/原型计划；只允许架构文档、
ADR、spike、威胁模型，不允许依赖未决决策的功能代码。G0 出口要求：

1. `09-INDUSTRIAL-TARGET-ARCHITECTURE.md`、`10-ARCHITECTURE-HARDENING-PLAN.md`
   与 G0 计划获批；
2. D0-1..D0-16 有选项/建议/决定人/日期/状态/条件/失败判据/回滚；
3. S0-1..S0-16 有结论与可复现证据，不得把 Partial 记为 PASS；
4. 20 个 ADR 已评审；
5. one-way-door register 无未决项，或每项有 owner/deadline/gate；
6. ACIS 分发、libslvs/GPL、STEP/IGES/Parasolid 等有书面法务结论；
7. 证据可复现/脱敏，无私有源码/密钥/native 证据；
8. G0 前不得新增功能/schema/native 代码或发布，除非有明确 owner 接受。

### 1.2 证据复核

| 项 | 当前状态 | 证据/缺口 |
|---|---|---|
| 09/10/G0 计划批准 | **FAIL** | 09/10 仍标注 Proposed；无 ARB 签字 |
| 16 个决定 | **PARTIAL** | G0 决策登记册中 D0-1..D0-16 仍为 Proposed；签名表为空 |
| 16 个 Spike | **FAIL** | 仅 S0-4 有真实栈 PASS；S0-2/3/13 为 partial，S0-5 fail-closed，S0-12 blocked，其余未运行/延期 |
| One-way-door register | **FAIL** | G0-GAP-01..07 仍开放；D0-9/D0-13/D0-16/D0-4/D0-2/D0-5 冲突未决 |
| 20 个 ADR | **PARTIAL** | 文件存在，但全部仍为 Proposed/未 ARB 签署 |
| 法务结论 | **FAIL** | ACIS 分发、GPL/slvs、STEP/IGES 等无书面结论；`slvs.node` 仍 stop-ship |
| 证据可复现/脱敏 | **PARTIAL** | 受控 store 与隔离 canary 已有，但 spike register 陈旧，部分证据仅摘要 |
| G0 前无功能代码 | **FAIL（历史偏差）** | 已有 G1/gate-only 代码在 G0 未 GO 时实现；需 owner 明确接受偏差的范围/风险/回滚 |

**G0 结论：NO-GO。** 现有“CONDITIONAL GO for G1 work packages”只是有限工作
授权，不是 G0 通过。

## 2. G1 评估

采用 `G1-EXECUTION-PLAN.md` §7 的 15 项作为口径；`10` 的 §5 列表与其存在一项
差异（WA/默认密钥/ingress TLS vs interface-freeze/CI/e2e），建议 ARB 统一。
无论采用哪份列表，当前均为 **0/15**。

| # | G1 判据 | 状态 | 主要证据/缺口 |
|---|---|---|---|
| 1 | 双用户同文档隔离 | PARTIAL | 本地/LAN 会话隔离、C7 等已有；缺部署态双浏览器同文档、无 kick/无 IPC requestId/命令/undo 串扰证据；S0-1 未按定义运行 |
| 2 | 非成员全入口 403 | PARTIAL | ACL/PEP 多入口已实现；42 个 X-27 例外、WA/storage/tile/export 未全证；enforce 默认 off |
| 3 | inactive/locked/deleted + 注册 | PARTIAL | inactive/软删/WS 复核已有；locked 全入口未证；`/register` 仍开放 |
| 4 | Token 传输/注销/撤销 | PARTIAL | URL token 拒绝、WS 4401、日志净化已有；X-20 约 30s 关闭不满足 ≤5s；X-18 回滚开关；证据为 401 非 403 |
| 5 | Groups/shares/link shares | PARTIAL | 解析器/C2 50/50；默认 `manage_compat`，iTwin 管理路由/dynamic share deny 未全闭 |
| 6 | Changeset 不可变 | PARTIAL | HTTP fail-closed、blob/size/SHA-256 已有；DB 层第二根/状态翻转/校验链重写仍可绕；S0-3 PARTIAL |
| 7 | Hanging changeset 恢复 | PARTIAL | 旧 fault injection 成功；当前代码未重演；ready event/counter AIRR 未批 |
| 8 | NV 真 checkpoint/只读/restore | PARTIAL | D5/D6/G-H3 已证 NV 绑定与只读；D7 restore/compare 未实现，X-25 open |
| 9 | Fork/Duplicate/History | **NOT MET** | flag 默认 off；`preserveHistory=true`/Duplicate 501；非 head checkpoint 409 |
| 10 | 200/1000 cold-open | **NOT MET** | 200 有样本；1000 缺失；checkpoint arm 被 flag 阻塞；无 SLO 结论 |
| 11 | 读纯性/缓存失效/undo 归属 | PARTIAL | W3/C3/C7/D20 证据；flags/rollback 非默认；真实读路径/缓存/undo 归属未全证 |
| 12 | 备份/PITR/对象版本/DR | **NOT MET** | 单次 backup→restore 有样本，RPO/RTO target 未达；无 PITR/对象版本/HA/联合演练 |
| 13 | 真实 userId 归因 | PARTIAL | shadow `user_via_service`；官方 changeset creator 仍为 service；B2.2 enforce 未默认 |
| 14 | Interface-freeze/CI/contract + full e2e | **NOT MET** | 公共 contract freeze 1.87.0/1.1.0 通过；backend interface-freeze 曾红、native ctest/backend 全量未入 CI、冻结分支无 CI run |
| 15 | 无未决架构依赖的新功能 | **NOT MET/UNVERIFIED** | 无正式 feature-freeze audit；shared 已到 1.86/1.87，G0/G2 未冻 |

### 2.1 计数

- **完全关闭：0/15**
- **有实质 partial 证据：10/15**（1、2、3、4、5、6、7、8、11、13）
- **无充分证据：5/15**（9、10、12、14、15）
- **G1 结论：NO-GO / 0/15**，无 Gate 签字记录。

## 3. 近期 Stage 0b/Stage 1 工作能否关闭 G0/G1？

不能。Stage 0b 的 S6/N9/N10/config/stableId 工作提高了 G1 部分证据质量（会话隔离、
ACL、ledger/checkpoint、本地/LAN），但：

- G0 的决策/ADR/spike/法务/one-way-door 仍未签；
- G1 无任一 criterion 同时具备完整证据与 Gate 签字；
- Stage 1 S1–S10 合并签字是 policy/责任记录，不是独立 ARB/Security/Legal 意见；
- G0/G1 状态未被任何近期 commit 或签字改变。

## 4. 关闭顺序（建议）

### G0

1. ARB 对 D0-1..D0-16 做 Accept/Modify/Reject/Defer 并记录条件；
2. 评审 20 个 ADR，解决 D0-9/D0-13/D0-16 等冲突；
3. 批准 09/10/G0 计划或记录带 blocking 的 conditional approval；
4. 关闭/显式延期每个 S0 spike，Partial 不得记 PASS；
5. 取得 ACIS/GPL/STEP 等书面法务结论；
6. 关闭/指派 one-way-door register；
7. 明确接受或回滚 G0 前实现偏差；
8. 发布 G0 Gate report v2。

### G1

按 G1-EXECUTION-PLAN 并行推进四组：身份/ACL/会话（1–5）、账本/checkpoint（6–10）、
读纯性/归因（11/13）、DR/CI/feature-freeze（12/14/15）。每组必须有冻结点重跑、
真实栈/部署态证据和 Gate 签字；不得以本地/LAN 摘要替代。

## 5. 公开结论

> 截至 2026-12-05，公开证据不支持 G0 或 G1 通过。G0 仍为 NO-GO：16 个决定、20 个
> ADR 未签，16 个 spike 仅 1 个真实栈 PASS，one-way-door 与法务 stop-ship 未闭。
> G1 仍为 0/15：多个领域有 partial 证据，但无任一 criterion 完整关闭并经 Gate
> 签字。近期 Owner/Stage 1 签字是政策决定，不改变 G0/G1，也不构成生产可用、
> 多用户或发布授权。

## 6. 参考

- `docs/research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md`
- `docs/architecture/G0-DECISION-REGISTER.md`
- `docs/architecture/G0-GATE-REPORT-2026-11-24.md`
- `docs/architecture/G1-EXECUTION-PLAN.md`
- `docs/architecture/STAGE-1-ENTRY-SIGNOFF-MATRIX-2026-12.md`
- `docs/architecture/EXCEPTIONS.md`

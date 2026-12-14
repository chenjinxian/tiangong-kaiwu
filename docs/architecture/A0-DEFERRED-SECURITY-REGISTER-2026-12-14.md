# A0 延期安全登记（SEC-006 / SEC-007 / SEC-009）

> 日期：2026-12-14
> 槽位：A0（治理 / 接口 / 许可 / 人员）
> 状态：**A0 工程侧交付（E0）；仅登记；deferred-by-P17；不排产、不计完成度；非批准、非证据、非发布**
> 关联 taskId：SEC-006、SEC-007、SEC-009（`phase1-task-registry.json`，
> `phase1Status:"deferred"`，`gate:"D（deferred；不进入 W0–W6）"`）
> 证据等级：E0（登记）
> 交叉引用：SEC-008（Q1）、SEC-010（H1）——**非 A0 主责**，仅列出避免遗漏

本文件只把 P-17=B 下已延后的安全任务登记为**不可排产、不可计完成度**的
延期项。它不提供实现计划、不写排期/KPI/预算、不进入 W0–W6/19 槽/330 行
任务登记册、不改变 Gate，也不代表任何供应链/SBOM/provenance/监控/HA 能力
已具备。

## 1. 判据与出处

| 事实 | 内容 | 树内来源 |
|---|---|---|
| P-17 裁决 | **B（延后）**；不启动 A/C；不承诺多用户/DR/HA/发布硬化 | `docs/architecture/OWNER-APPROVAL-2026-12-12.md` §2.6、§5.7 |
| 决策快照 | `"P-17":"B"`（同时 `capabilityLedger:"127 行 / full=0"`、`release:"无"`） | `docs/superpowers/specs/phase1-decisions.json` `gateSnapshot` |
| 任务状态 | SEC-006/007/009 均 `deferred`；SEC-008（Q1）、SEC-010（H1）也 `deferred` | `docs/superpowers/specs/phase1-task-registry.json` 对应行 |
| 派工口径 | “SEC-006..010 仅登记” | `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`（SEC-C1 相关行） |
| 供应链 ADR | **ADR-G0-19 为 Proposed / not ARB-signed**；自述“无 SBOM/签名/扫描证据”“供应链事件响应未建立” | `docs/architecture/ADR-G0-19-supply-chain-sbom-license.md` 状态行与 §1 |

> **出处诚实说明**：`OWNER-APPROVAL-2026-12-12.md` 引用的 P-17 源文件
> `docs/superpowers/specs/2026-12-11-p17-session-acl-release-decision.md`
> **在当前树中不存在**（`docs/superpowers/specs/` 仅有 `phase1-decisions.json`
> 与 `phase1-task-registry.json`）。因此本登记只引用树内可核验的
> `OWNER-APPROVAL-2026-12-12.md` §2.6/§5.7、`phase1-decisions.json`
> `gateSnapshot` 与 registry 行；不虚构 P-17 原文。

## 2. 延期登记表

`当前完成度`一列刻意写“不计（deferred）”，不是 0%、不是 N/A 完成、不是任何
进度声明。

| taskId | 名称 | 状态 | P-17 出处 | 依赖（重开前置） | 目标证据 | owner 槽 | 重开触发 | 当前完成度（不计） |
|---|---|---|---|---|---|---|---|---|
| **SEC-006** | 供应链 / SBOM 与产物 provenance | **deferred-by-P17** | `OWNER-APPROVAL-2026-12-12.md` §2.6/§5.7；`phase1-decisions.json` gateSnapshot `P-17:"B"` | P-17 重新批准；X-008；Legal（ACIS/libslvs）书面结论 | E4（目标） | A0 | P-17 重新裁决为 A/C；X-008 关闭；Legal 书面结论与发布硬化批准 | **不计（deferred）** |
| **SEC-007** | 部署 / 监控 / 日志 | **deferred-by-P17** | 同上 | P-17 重新批准；发布/运维批准；Q-005/Q-007 | E4（目标） | A0 | P-17 重开且产生生产部署决策；监控 SLO/日志 schema 进入正式范围 | **不计（deferred）** |
| **SEC-009** | HA / 规模 / 故障切换 | **deferred-by-P17** | 同上 | P-17 重新批准；SEC-008；部署批准 | E4（目标） | A0 | P-17 重开；SEC-008 有真实恢复演练证据；部署批准 HA 范围 | **不计（deferred）** |
| SEC-008（交叉引用） | 备份 / 恢复 / DR | deferred-by-P17 | 同上 | P-17 重新批准；存储/DB；P-18=A | E4（目标） | **Q1（非 A0 主责）** | Q1 范围重开 | **不计（deferred）** |
| SEC-010（交叉引用） | ACL 硬化 / 多用户隔离 | deferred-by-P17 | 同上 | P-17 重新批准；SEC-001/002/003；per-session ADR | E3/E4（目标） | **H1（非 A0 主责）** | H1 范围重开 | **不计（deferred）** |

## 3. 登记口径（硬约束）

1. **不排产、不计完成度、无完成率、不提供实现计划**：本表不是 WBS、不是
   里程碑、不是容量/预算输入，不进入 W0–W6、19 槽负载或 330 行任务账。
2. **Gate 不变**：三项保持 `gate:"D（deferred；不进入 W0–W6）"`；不因本
   登记改变 G0/G1/G2/G3/Stage 1/Release 任何状态。
3. **ADR-G0-19 只是草案**：其 Proposed/not ARB-signed 状态与“无 SBOM/签名/
   扫描证据”自述不变；本登记不把 ADR 的存在写成实现或批准。
4. **重开才立项**：任何实现开工必须先获得 P-17 重新批准（A/C）与对应 Owner/
   模块 owner 授权，再按 P0-04 完成 AIRR/ADR、复用矩阵、跨仓影响与回滚计划；
   未重开前不得写代码、不得接 CI、不得宣称能力。
5. **不写人名/日期/价格**：owner 只写槽位；重开触发只写条件，不写日期。
6. **交叉引用不转移主责**：SEC-008（Q1）与 SEC-010（H1）只在表中出现以避免
   遗漏；A0 不对其进度、证据或完成度负责。

## 4. 不宣称清单

- 不宣称 SEC-006/007/009 已完成、已实现、已部分实现、已排期或已获资源。
- 不宣称具备 SBOM、镜像/产物签名、attestation、provenance、漏洞/许可扫描、
  供应链事件响应、监控 SLO、日志 schema、HA/failover 或恢复演练能力。
- 不宣称 ADR-G0-19 已批准/ARB 签署，或本登记改变其状态。
- 不宣称 P-17 源文件已被找到；只引用树内可核验记录。
- 不宣称任何延期项可被计入完成度、可被引用为发布/合规依据。
- 不宣称 SEC-008/SEC-010 由 A0 负责或已启动。

## 5. 关联任务与验收对照（SEC-006/007/009）

| 验收/约束（brief / registry） | 本文对应 | 结论 |
|---|---|---|
| 表：taskId / 名称 / 状态 / P-17 出处 / 依赖 / 目标证据 / owner 槽 / 重开触发 / 当前完成度 | §2 | 已登记 |
| 状态统一 `deferred-by-P17` | §2 每行 | 满足 |
| SEC-008（Q1）/SEC-010（H1）交叉引用，注明非 A0 主责 | §2 末两行 | 满足 |
| 不排产、不计完成度、无完成率、不提供实现计划 | §3.1、§2 列头、§4 | 满足 |
| 引用 ADR-G0-19 仅草案（无 SBOM/签名/扫描证据） | §1、§3.3、§4 | 满足 |
| 不宣称 deferred=完成/已验证/covered | §4 | 满足 |

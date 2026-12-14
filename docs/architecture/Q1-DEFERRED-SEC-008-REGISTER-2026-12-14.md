# Q1 延期安全登记：SEC-008 备份/恢复/DR

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：**Q1 工程侧交付（E0）；仅登记；deferred-by-P17；不排产、不计完成度；非批准/非证据/非发布**
> **关联 taskId**：SEC-008（registry `phase1Status:"deferred"`；`gate:"D（deferred；不进入 W0–W6）"`）
> **证据等级**：E0（登记）
> **交叉引用**：`docs/architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md`（SEC-008 已作交叉引用，**非 A0 主责**；主责槽位为 Q1）

本文件只把 P-17=B 下已延后的 SEC-008 登记为**不可排产、不可计完成度**的延期项。它不提供
实现计划、不写排期/日期/预算/里程碑、不进入 W0–W6/19 槽/330 行任务登记册、不改变 Gate，
也不代表任何备份/恢复/DR/损坏检测能力已具备。

---

## 1. 判据与出处（树内可核验记录）

| 事实 | 内容 | 树内来源 |
|---|---|---|
| registry 行 | SEC-008 `备份/恢复/DR`；repo `imodelhub-services；A0；QA`；slot `Q1`；dependencies `P-17 重新批准、存储/DB、P-18=A`；acceptance `恢复演练 PASS；RPO/RTO 有记录；损坏检测；无数据丢失声明无证据；不迁移旧数据`；evidenceLevel `E4（目标）`；phase1Status `deferred`；gate `D（deferred；不进入 W0–W6）`；notes `deferred-by-P17；不写旧数据迁移` | `docs/superpowers/specs/phase1-task-registry.json` L8013-8035（acceptance L8024；notes L8029） |
| P-17 裁决 | **B（延后）**；不启动 A/C；不承诺多用户/DR/HA/发布硬化（L110）；P-18 **A（不回填/不迁移）**；无迁移脚本/回填/旧数据兼容承诺（L111） | `docs/architecture/OWNER-APPROVAL-2026-12-12.md` L106-111（P-17 出处 L110；P-18 出处 L111） |
| 决策快照 | `"P-17":"B"`、`"P-18":"A"`（同快照 `release:"无"`、`SolverCore:"不存在"`） | `docs/superpowers/specs/phase1-decisions.json` L24-25（`gateSnapshot`）；`release` L13 |
| 派工口径 | “SEC-006..010 仅登记” | `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` L172 |
| 槽位“兼做” | SLOT-Q1 任务清单列 `SEC-C1（1）：SEC-008`（L25）；第一交付写“SEC-008、…兼做；独立签收”（L36）——**“兼做”不等于排产/开工**（见 §4） | `docs/dispatch/2026-12-14/SLOT-Q1.md` L24-25、L36 |
| A0 交叉引用 | A0 延期安全登记将 SEC-008 列为交叉引用（“**Q1（非 A0 主责）**”，重开触发“Q1 范围重开”，完成度“不计（deferred）”）；并声明“不宣称 SEC-008/SEC-010 由 A0 负责或已启动” | `docs/architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md` L9、L43、L69 |

> **出处诚实说明**：`OWNER-APPROVAL-2026-12-12.md` 所引 P-17/P-18 源文件
> `docs/superpowers/specs/2026-12-11-p17-session-acl-release-decision.md`、
> `docs/superpowers/specs/2026-12-11-p18-migration-backfill-decision.md` 在当前树中**不存在**
> （同 A0 延期登记 L26-31 的出处说明）。因此本登记只引用树内可核验的
> `OWNER-APPROVAL-2026-12-12.md` L106-111、`phase1-decisions.json` L24-25 与 registry L8013-8035；
> 不虚构 P-17/P-18 原文。

---

## 2. 延期登记表

`当前完成度`一列刻意写“不计（deferred）”，不是 0%、不是 N/A 完成、不是任何进度声明。

| taskId | 名称 | 状态 | P-17 出处 | 依赖（重开前置） | 目标证据 | owner 槽 | 重开触发 | 当前完成度 |
|---|---|---|---|---|---|---|---|---|
| **SEC-008** | 备份/恢复/DR | **deferred-by-P17** | `docs/architecture/OWNER-APPROVAL-2026-12-12.md` L110（P-17=B）；`docs/superpowers/specs/phase1-decisions.json` L24（`"P-17":"B"`） | P-17 重新批准；存储/DB；P-18=A（`OWNER-APPROVAL-2026-12-12.md` L111；`phase1-decisions.json` L25；registry L8023） | E4（目标） | Q1 | P-17 重裁为 A/C + Owner/模块 owner 授权 + AIRR/ADR | **不计（deferred）** |

---

## 3. P-18=A：不回填 / 不迁移 → 不写旧数据迁移

- P-18 裁决为 **A（不回填/不迁移）**：`OWNER-APPROVAL-2026-12-12.md` L111 逐字“**A（不回填/不迁移）** |
  批准裁决文件；A 不变；无迁移脚本/回填/旧数据兼容承诺”；L169“**P-17=B / P-18=A 不变**：不承诺
  多用户/协作/生产级 ACL/DR/HA/发布硬化；不写迁移/回填脚本、不做旧数据兼容承诺”；L283“P-17=B /
  P-18=A 不变”；L311“不迁移/不回填（P-18 A 保持）”。
- registry SEC-008 验收逐字含“不迁移旧数据”，notes 逐字“deferred-by-P17；不写旧数据迁移”
  （`phase1-task-registry.json` L8024、L8029）。
- 因此本登记及 Q1 范围**不写旧数据迁移/回填**，也不包含任何迁移脚本或兼容承诺。

---

## 4. 口径与硬约束

1. **仅登记、不排产、不计完成度**：SEC-008 保持 `deferred` / `deferred-by-P17` / gate `D（deferred；
   不进入 W0–W6）`；不进入 W0–W6 负载、19 槽负载或 330 行任务账；不提供实现计划/排期/日期/
   预算/里程碑。
2. **SLOT-Q1“兼做”不等于排产/开工**：`docs/dispatch/2026-12-14/SLOT-Q1.md` L25、L36 把 SEC-008
   列为“兼做；独立签收”，只是槽位任务归属说明；它不改变 registry `deferred` 与 gate D，不构成
   Owner/模块 owner 开工授权，也不改变 P-17=B。
3. **不修改 A0 文件、不新增 taskId/行、不改 330 计数**：本文件不修改
   `A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md` 或 registry；不新增 taskId、不新增/删除行，
   canonical 46 包/330 行不变（`phase1-decisions.json` L42）。
4. **重开才立项**：任何实现/证据工作必须先由 P-17 重裁为 A/C、取得 Owner/模块 owner 授权，并按
   P0-04 完成 AIRR/ADR、复用矩阵、跨仓影响与回滚计划；未重开前不写代码、不接 CI、不宣称能力。
5. **交叉引用不转移主责，也不转移回 A0**：A0 登记只在表中交叉引用 SEC-008（
   `A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md` L9、L43、L69），注明“非 A0 主责”“不宣称
   SEC-008/SEC-010 由 A0 负责或已启动”；SEC-008 的 owner 槽为 Q1。
6. **不宣称/不伪造**：不伪造恢复演练结果、RPO/RTO 记录、损坏检测或无数据丢失声明。

---

## 5. SEC-008 验收项现状（均未达成/无证据）

> registry SEC-008 验收逐字：“恢复演练 PASS；RPO/RTO 有记录；损坏检测；无数据丢失声明无证据；
> 不迁移旧数据”（`phase1-task-registry.json` L8024）。下表只说明**当前不存在对应证据**，
> 不构成能力声明。

| 验收点（逐字） | 当前状态 | 依据 |
|---|---|---|
| 恢复演练 PASS | **未执行 / 无 SEC-008 证据**（不宣称 PASS） | registry L8024；下文 §6 旧资产仅为开发基线 |
| RPO/RTO 有记录 | **未记录 / 未达成**（不宣称达标） | `docs/operations/PRODUCTION-DR-DRILL.md` L11-12（“RPO≤5m / RTO≤1h 未达成”）；`docs/operations/BACKUP-RESTORE.md` L12-13 |
| 损坏检测 | **无证据**（未建立 SEC-008 范围的损坏检测证据） | registry L8024；旧 integrity scan 为开发/隔离 drill 资产，非 SEC-008 证据（`docs/operations/DR-DRILL.md` L301-308） |
| 无数据丢失声明无证据 | **无证据**（不得作无数据丢失声明） | registry L8024；`docs/operations/PRODUCTION-DR-DRILL.md` L3-5、L23 |
| 不迁移旧数据 | **约束保持（非能力/非演练证据）**：P-18=A 不回填/不迁移；不写旧数据迁移/回填 | `OWNER-APPROVAL-2026-12-12.md` L111、L169、L311；registry L8029 |

---

## 6. 既有 operations 资产定位（只读引用；开发基线/未达成/未执行；不作 SEC-008 证据）

以下运维资产仅作为**开发/隔离环境基线**被引用；**逐字说明“开发基线/未达成/未执行”**，均
**不是** SEC-008 的 E4 证据，不得把其中的历史演练计时/结果当作 SEC-008 证据：

| 资产 | 定位（逐字/摘要） | 来源 |
|---|---|---|
| `docs/operations/BACKUP-RESTORE.md` | **开发基线**（“基线”，单机开发/内网验证栈）；“**不是**生产 HA/PITR 方案”；“RPO≤5m / RTO≤1h **未达成**，G1 E1/E2/E8 与 DR Gate **未勾选**”（L12-13）；“本基线不满足 D0-14 的生产灾备等级”（L164）；“没有任何通过的生产级演练可支撑 RPO≤5m/RTO≤1h”（L168-169） | L1-5、L12-13、L27-28、L164-171 |
| `docs/operations/DR-DRILL.md` | 2026-11-24 隔离 drill 的 Phase A harness；只覆盖开发基线（Azurite + `pg_dump` 卷 tar）；**未执行** S3 故障注入、**未执行** S5/S6 生产演练（L237-238）；“不能证明生产 RPO/RTO 达标”、不能证明生产 PITR/对象版本化/故障检测（L301-308）；不宣称生产 HA/PITR（L6） | L3-6、L13、L237-238、L267-269、L275-308 |
| `docs/operations/PITR-OBJECT-STORE-DRILL.md` | 本地/LAN 一次性演练（S3Mock/单节点 MinIO），**不是生产灾备**，不改变 G1 #12 的 PARTIAL 状态，不构成 RPO≤5m/RTO≤1h 持续合规证据；生产 DR 行“**未执行**；本仓无生产证据” | L3-6、L23-26 |
| `docs/operations/PRODUCTION-DR-DRILL.md` | **Definition v1 — 未执行**（2026-11-25）；只定义输入/预检/步骤/证据字段等；“**未执行、未达成**”；“RPO≤5m / RTO≤1h **未达成**” | L3-5、L11-12、L23 |
| `scripts/backup-stack.ps1` | 硬限制（L15-20）：时点基线，**不是** HA、**不是** PITR，单靠本脚本不能满足 RPO≤5m；DB dump 与 Azurite 卷 tar 非跨存储原子快照；Azurite 仅开发用 | L15-25 |
| `scripts/restore-stack.ps1` | 硬限制（L16-20）：不提供 HA/PITR，只做一次时点恢复；不恢复 Redis/briefcase/宿主文件或镜像；`-Confirm` 为 HITL 闸门 | L1-20 |

> 说明：以上旧 drill 的计时/测量值**不得**作为 SEC-008 证据被引用（本登记也不复述任何数值）。
> 它们与 SEC-008 目标证据 E4 不在同一能力层。

---

## 7. 重开条件（条件描述；不写日期/计划/预算）

SEC-008 从 `deferred` 重开须同时满足（registry L8023；`OWNER-APPROVAL-2026-12-12.md` L110-111）：
1. P-17 重新裁决为 **A 或 C**（不再为 B），并有 Owner 记录；
2. Owner 与模块 owner 明确授权开工；
3. 按 P0-04 完成 AIRR/ADR（含复用矩阵、跨仓影响、回滚计划与证据计划）；
4. 依赖“存储/DB”具备（registry L8023）且生产级隔离演练环境条件具备（`PRODUCTION-DR-DRILL.md` 的未执行前提）；
5. P-18=A 约束保持不变——重开项不得包含旧数据迁移/回填，除非 P-18 另行重裁。

**当前**：上述条件均未满足，P-17 仍为 B，SEC-008 保持 deferred-by-P17。

---

## 8. 不宣称清单

- 不宣称恢复演练 PASS；不宣称 RPO/RTO 有记录或达标；不宣称损坏检测已实现；不宣称无数据丢失。
- 不宣称 SEC-008 已启动、已排期、有进度或计完成度；不宣称 P-17 已重开。
- 不把 2026-11-24 drill 或任何旧计时/测量数据当作 SEC-008 证据。
- 不宣称旧数据迁移/回填；不宣称多用户/DR/HA/发布硬化。
- 不宣称 SEC-008 由 A0 负责或已启动；不改变 A0 登记文件或 330 计数。
- 本文未修改产品代码/契约/测试/冻结记录/A0 登记/registry；未运行任何备份/恢复/演练/构建/测试
  命令；未运行 git。

---

## 9. 关联任务与验收对照

| taskId | registry 验收/notes（逐字） | 本文对应章节 | 当前结论 |
|---|---|---|---|
| **SEC-008** | 验收：`恢复演练 PASS；RPO/RTO 有记录；损坏检测；无数据丢失声明无证据；不迁移旧数据`（L8024）；notes：`deferred-by-P17；不写旧数据迁移`（L8029）；`deferred`（L8026）；gate `D（deferred；不进入 W0–W6）`（L8027） | §1 判据/出处；§2 延期登记表；§3 P-18=A；§4 口径；§5 验收现状；§6 旧资产定位；§7 重开条件 | 仅登记完成（E0）；**验收全部未达成/无证据**；任务保持 `deferred-by-P17`，不计完成度、不排产 |
| 交叉引用（A0 延期安全登记） | A0 表行 SEC-008：“Q1（非 A0 主责）”“不计（deferred）”（L43）；“不宣称 SEC-008/SEC-010 由 A0 负责或已启动”（L69） | §1、§4.5 | 主责槽位为 Q1；未修改 A0 文件 |
| SLOT-Q1（派工卡） | “SEC-C1（1）：SEC-008”（L25）；“兼做；独立签收”（L36） | §4.2 | “兼做”≠排产/开工；不改变 `deferred` |

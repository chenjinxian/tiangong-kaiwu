# A0-SLOT-HANDOVER-INDEX-2026-12-14 — A0 槽位 25 任务交付与交接总表

> **状态：A0 工程侧交付包（E0/E1）；认领/开工授权仍待 Owner；非冻结/非发布/非法律意见。**
> 日期：2026-12-14；槽位：A0（SP1/SP8；X-C1、H-C1、X-C2、SEC-C1、LGL-C1、PAR-C1、STF-C1）；
> 关联任务：25 个 taskId（逐项映射见 §1）；证据等级：E0/E1（治理工件）。
> 基线：分支 `docs/m14-a0-slot-governance`，本批 W1-A..W1-G 交付；registry 状态逐字引用
> `docs/superpowers/specs/phase1-task-registry.json`（2026-12-14 只读）。
>
> 本文件是**交接索引**：不是 Owner 开工授权、不是 CCB/ARB/Legal/QA 签字、不是接口/schema
> 冻结、不是发布记录，也不是能力声明。**Legal 未确认；本文件是工程侧处置，不是法律意见，
> 不构成授权。** 本文件不修改任何既有 ADR/AIRR/CCB/registry/JSON 生成物；除链接与索引外
> 不改变任何文档正文。

---

## 1. 任务 → 交付物映射（25/25）

> 列口径：`包` 取 registry `packageNormalized`；`registry 状态` 逐字引用任务字典；
> `交付物` 为相对 `docs/` 的路径；`证据等级` 取自各交付物头部；`备注` 注明共用文件与边界。
> 分布核对：listed-blocked 12 / listed 8 / disposition 1 / pending-decision 1 / deferred 3 = 25。

| taskId | 包 | registry 状态 | 交付物（相对路径） | 已交付内容 | 未达成/外部阻塞 | 证据等级 | 备注 |
|---|---|---|---|---|---|---|---|
| **X-001** | X-C1 | listed-blocked | [architecture/A0-CONTRACT-VERSION-TRAIN-REGISTER-2026-12-14.md](./A0-CONTRACT-VERSION-TRAIN-REGISTER-2026-12-14.md) | 1.85→1.95 版本列车表（CCB 签字事实/freezeStatus/发布状态分列）；D-192=C 双状态登记；机械事实快照；冻结/配对待办清单 | G2 未冻结；1.90 CCB/ARB 未签；D-192-01 仍 `PENDING_CCB`；1.92 回滚对不存在；bundle `source.dirty` 快照口径差异未裁决 | E0/E1 | 列车定义为治理提议（首次成文）；未改 CCB/矩阵/bundle |
| **X-002** | X-C1 | listed-blocked | [architecture/A0-NATIVE-INTERFACE-DELIVERY-MATRIX-2026-12-14.md](./A0-NATIVE-INTERFACE-DELIVERY-MATRIX-2026-12-14.md) | SolidKernel 116 exports / PSBRep 39 ops / `interfaceVersion 2` 基线；编译期+运行时握手门禁；稳定错误码与零 native op；交付/provenance 要求；native→backend 配对规则 | 接口未冻结；provenance pin `MISSING/不可信`；X-07 仍 open；许可依赖 X-005（Legal 未确认） | E0/E1 | 未运行 ctest/构建/真栈；共同 Owner A0+N1 |
| **X-003** | H-C1 | listed-blocked | [architecture/A0-HUB-REST-CONTRACT-ALIGNMENT-2026-12-14.md](./A0-HUB-REST-CONTRACT-ALIGNMENT-2026-12-14.md) | 7 份 OpenAPI 规格（6 官方 Hub + 1 自生成 RPC）与 3 个官方 client 封装登记；本地 Hub 镜像基线事实；对齐矩阵/冻结判据 | API 未冻结；本地 Hub 版本未冻结；官方-vs-本地逐端点差异未执行；H-001 基线评估未做 | E0/E1 | registry `packageNormalized=H-C1`、`primarySlot=A0`；A0+H1 共同 |
| **X-004** | X-C2 | listed | [evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md](../evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md) | 2026-09-22/23/26、10-03 同步台账 + 2026-12-13 本机构建单列行；构建顺序（shared→editor→viewer→web）/editor 收编/lockfile 规则；未执行清单 | 2026-10-03 后无真实同步；editor 删除检查单未演练；viewer `dist` 专项比对未执行；本批未运行构建 | E0/E1 | 历史结果引用 `UPSTREAM_SYNC.md`，不是本批复测 |
| **X-005** | X-C2 | disposition | [architecture/A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md](./A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md) | ACIS Register v0.1：授权基础（Modeler+Polyhedra）/使用类别（工程口径）/逐模块处置/门禁与稳定码/变更版本化规则 | Legal 未书面确认；供应商再分发条款缺失；逐符号原生证据不入公开仓；LGL-001 仍 listed-blocked | E0 | 与 LGL-001 共用同一 Register 文件；不是法律意见 |
| **X-006** | X-C2 | listed-blocked | [architecture/A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md](./A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md) | X-006a（接口 v0）/X-006b（后端交付冻结）两段登记；SF-01..15 逐项状态；现状基线（无 SolverCore/无 native op 基线） | SolverCore 不存在、接口未冻结；NS-009 未闭合；ARB 未会签；2D/3D 差分/确定性/DOF 未执行 | E0/E1 | 非实现、非冻结；共同 Owner A0+N4 |
| **X-007** | X-C2 | listed-blocked | [architecture/A0-MCP-SCHEMA-G1-STUB-FRAMEWORK-2026-12-14.md](./A0-MCP-SCHEMA-G1-STUB-FRAMEWORK-2026-12-14.md) | G1 stub/契约框架（工具身份/唯一 manifest 引用/HITL/零写/审计/错误码复用）；shadow manifest `frozen 0/21` 与 enforce 规则登记 | schema 未生成/未冻结；G2 v1 前置 C-001+C-009+21/21 未达成；未注册 RPC/未启用运行时 | E0/E1 | 仅 G1 框架；X-007a 交付、X-007b 未开始 |
| **X-008** | X-C1 | listed-blocked | [architecture/A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14.md](./A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14.md) | shared→backend→web、native→backend、Hub/WA/BFF 配对矩阵；当前基线/回滚事实；发布门与 manifest 必填字段；可执行检查清单 | 无 release manifest；SBOM/签名/attestation/独立 QA/Legal 门缺失；native provenance 未闭合；1.92 回滚对不存在 | E0/E1 | 只出配对计划；全部发布步骤标“未执行” |
| **X-010** | X-C1 | pending-decision | [architecture/A0-ONSHAPE-REGISTRY-X-010A-POLICY-2026-12-14.md](./A0-ONSHAPE-REGISTRY-X-010A-POLICY-2026-12-14.md) | X-010a schema/身份策略 v0（interfaceId 规则/字段矩阵/evidenceStatus 冻结禁令/NR-001..010 记账框架/validator-page-map 对接） | X-010b 依赖 C-001 和解（126/122/153 差集）；registry `unreconciled`；行内容未冻结；registry v1 未开始 | E0/E1 | 仅只读运行默认结构门；未运行 `--expect 122` |
| **STF-001** | STF-C1 | listed | [architecture/A0-STF-001-ROLE-PROFILES-2026-12-14.md](./A0-STF-001-ROLE-PROFILES-2026-12-14.md) | 19/19 槽角色画像 + P-SUP-01..09 补充包设计（职责/KPI/边界）+ 与 19 槽关系/RACI | Owner 确认缺失；P-SUP 是提案不是已定义角色；未排期、无预算 | E0 | A0 设计提案；不写人名/日期 |
| **STF-002** | STF-C1 | listed | [architecture/A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md](./A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md) | 19+9=28 行 KPI 表；容量模型与 S19/S21/S8/S4 场景；瓶颈表（N4/N1/B2/B3/C5/Q1 + B4 对比 B6/C6）；重算规则 | 待 Owner 确认；未排期；层 span/峰值重算 `pending`（D-WAVE-01 `PENDING_CCB`） | E0 | 只建模不排期、不写工期 |
| **STF-003** | STF-C1 | listed | [architecture/A0-STF-003-COST-LICENSE-BUDGET-2026-12-14.md](./A0-STF-003-COST-LICENSE-BUDGET-2026-12-14.md) | 预算科目/计费口径；许可预算单列；采购触发条件；全部状态“未询价/未批准” | 非预算承诺；无金额/供应商价格；Owner 批准前不构成授权 | E0 | A0 提案 |
| **STF-004** | STF-C1 | listed | [architecture/A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md](./A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md) | LB-0..LB-5 依赖波次（L0–L21 唯一执行顺序）、资源负载、采购/许可里程碑、并表后重算规则 | 待 Owner 确认；不承诺日期；Gate 顺序授权仍是前置 | E0 | W 仅预算/报告标签；不写日历日期 |
| **LGL-001** | LGL-C1 | listed-blocked | [architecture/A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md](./A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md)（与 X-005 共用） | 每 API 家族/符号有处置、门禁位置、来源与 Legal 状态字段；Register 版本化规则 | Legal 书面确认/证据编号未取得；工程分类不构成授权；仍 listed-blocked | E0 | Register v0.1 |
| **LGL-002** | LGL-C1 | listed-blocked | [architecture/A0-UNAUTHORIZED-CAPABILITY-DISPOSITION-MATRIX-2026-12-14.md](./A0-UNAUTHORIZED-CAPABILITY-DISPOSITION-MATRIX-2026-12-14.md) | 逐能力处置矩阵：结论/依据/fail-closed 门/不接线/不进 conformance/结论版本化 | 全部条目“拒绝（未获书面结论）”；无“条件允许-书面”项；Legal `not-confirmed` | E0 | 结论版本 v0.1 |
| **LGL-003** | LGL-C1 | listed-blocked | [architecture/A0-LGL-003-NODS-DISPOSITION-AND-RELEASE-REJECT-2026-12-14.md](./A0-LGL-003-NODS-DISPOSITION-AND-RELEASE-REJECT-2026-12-14.md) | NODS 3 处原文逐字引用；“待 Owner/N1/Legal 提供定义”；候选状态 `prohibited-until-legal`；release/packaging 硬拒绝目标规则与缺口；重开条件 | 公开树无 NODS 定义；release/packaging 自动硬拒绝未接线；Legal 未确认 | E0 | A0 不自行定义 NODS |
| **LGL-004** | LGL-C1 | listed-blocked | [architecture/A0-LGL-004-GPL-ONPREM-POSTURE-2026-12-14.md](./A0-LGL-004-GPL-ONPREM-POSTURE-2026-12-14.md) | 分发形态×后端×链接方式×义务×源 offer 矩阵；D10 姿态定位；r1a 含 `slvs.node` 且无合规方案的事实登记；on-prem/客户端红线 | Legal/Release 书面复核未取得；GPL/LGPL 义务未确认；on-prem 红线未变 | E0 | 非许可结论、非合规结论 |
| **LGL-005** | LGL-C1 | listed-blocked | [architecture/A0-LGL-005-COMMERCIAL-FALLBACK-AND-PROCUREMENT-PATH-2026-12-14.md](./A0-LGL-005-COMMERCIAL-FALLBACK-AND-PROCUREMENT-PATH-2026-12-14.md) | 六项商业兜底候选/触发条件/依赖/预算科目占位/决策门；采购路径；与 STF-002/003 联动 | 评估未做/未询价/未承诺；无预算/无价格；Legal 未预审 | E0 | 不承诺采购 |
| **LGL-006** | LGL-C1 | listed-blocked | [architecture/A0-LGL-006-COMPLIANCE-EVIDENCE-RELEASE-GATE-REVIEW-2026-12-14.md](./A0-LGL-006-COMPLIANCE-EVIDENCE-RELEASE-GATE-REVIEW-2026-12-14.md) | 现存门清单（证明/不证明）；发布等级 L0–L4 草案（`proposed`）；发布候选扫描清单；复审 triggers；签收矩阵（未签） | 合规级门不存在/未实现；Legal/QA/Release 未签；release 仍 blocked；r1a 全量发布门未通过（事实登记） | E0 | 等级定义未获批准 |
| **SEC-004** | SEC-C1 | listed | [operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md](../operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md)；[operations/A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md](../operations/A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md)；[evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md](../evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md) | 配置变量 schema/默认策略/日志脱敏 gap；类别级轮换 runbook（未演练）；公开工作树只读扫描 E1（扫描范围内无高危命中；1 项待复核 + waiver 债务） | 私有仓/secret store/CI secrets/镜像/git 历史未扫描；日志脱敏未实现；release 模式 hygiene 未执行；runbook 未演练 | E0/E1 | 结论仅限扫描范围；不得写成“全平台无高危” |
| **SEC-006** | SEC-C1 | deferred | [architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md](./A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md) | 供应链/SBOM/provenance 延期登记（deferred-by-P17）；重开触发与依赖；完成度“不计” | P-17 重开裁决；X-008；Legal（ACIS/libslvs）书面结论 | E0 | 仅登记；不排产、不计完成度 |
| **SEC-007** | SEC-C1 | deferred | [architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md](./A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md)（共用） | 部署/监控/日志延期登记；重开触发与目标证据 E4 | P-17 重开；发布/运维批准；Q-005/Q-007 | E0 | 仅登记 |
| **SEC-009** | SEC-C1 | deferred | [architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md](./A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md)（共用） | HA/规模/故障切换延期登记；重开触发 | P-17 重开；SEC-008 真实恢复演练；部署批准 HA 范围 | E0 | 仅登记 |
| **PAR-001** | PAR-C1 | listed | [parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md](../parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md)；[parity/a0-par-001-row-disposition-register-2026-12-14.json](../parity/a0-par-001-row-disposition-register-2026-12-14.json) | 147/147（C0）+ 48/48（C002）= 195 行 disposition/owner/证据目标登记；口径规则；120 项标“需完整 AIRR”；基线变更规则 | 无 `supported`；120 项仅 catalog-only 草案；C-001 和解未做；矩阵生成物未改 | E0 | 未改 C0/C002 原文件；owner 为主槽/包，不写人名 |
| **PAR-005** | PAR-C1 | listed | [parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md](../parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md)；[parity/a0-par-005-ledger-change-log.json](../parity/a0-par-005-ledger-change-log.json) | evidenceId 规则/升级降级规则/override 规则/verify 覆盖边界；账本-矩阵差异解释；append-only 空变更台账骨架 | evidenceId 未机器强制；账本仍 `full=0`；overrides 无 evidenceId/批准人；旧快照 127→136 更正建议未执行 | E0/E1 | 未改账本/overrides/overlay/生成器 |

**共用与覆盖核对**：25 个 taskId 均有交付物；X-005 与 LGL-001 共用 ACIS Register；SEC-006/007/009 共用延期登记；其余 taskId 一一对应独立文件。A-C0（R1 决策登记）为包级治理工件，不占 25 行（见 §2）。

---

## 2. 交付物清单（按包分组）

> 本批新增 27 个文件（25 份 Markdown + 2 份 JSON）；另含 W1-G 对两份共享文档的**仅追加**编辑
> 与本交接总表自身。所有路径相对 `docs/`。

### 2.1 X-C1

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/A0-CONTRACT-VERSION-TRAIN-REGISTER-2026-12-14.md](./A0-CONTRACT-VERSION-TRAIN-REGISTER-2026-12-14.md) | shared 契约版本列车/冻结/配对状态登记（1.85→1.95 + 1.96/1.97 提案） | X-001 |
| [architecture/A0-NATIVE-INTERFACE-DELIVERY-MATRIX-2026-12-14.md](./A0-NATIVE-INTERFACE-DELIVERY-MATRIX-2026-12-14.md) | Native 接口/SolidKernel/op 契约/交付/provenance 登记 | X-002 |
| [architecture/A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14.md](./A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14.md) | shared→backend→web / native→backend 配对计划与回滚事实 | X-008 |
| [architecture/A0-ONSHAPE-REGISTRY-X-010A-POLICY-2026-12-14.md](./A0-ONSHAPE-REGISTRY-X-010A-POLICY-2026-12-14.md) | X-010a registry schema/身份策略 v0 与 NR 记账框架 | X-010 |

### 2.2 H-C1

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/A0-HUB-REST-CONTRACT-ALIGNMENT-2026-12-14.md](./A0-HUB-REST-CONTRACT-ALIGNMENT-2026-12-14.md) | Hub REST 官方规格/官方 client/本地 Hub 对齐矩阵 | X-003（A0+H1） |

### 2.3 X-C2

| 文件 | 用途 | taskId |
|---|---|---|
| [evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md](../evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md) | iTwin fork 同步/重建台账与构建顺序规则 | X-004 |
| [architecture/A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md](./A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md) | ACIS 许可/模块处置 Register v0.1 | X-005、LGL-001 |
| [architecture/A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md](./A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md) | SolverCore X-006a/X-006b 冻结状态登记 | X-006 |
| [architecture/A0-MCP-SCHEMA-G1-STUB-FRAMEWORK-2026-12-14.md](./A0-MCP-SCHEMA-G1-STUB-FRAMEWORK-2026-12-14.md) | MCP schema G1 stub/契约框架 | X-007 |

### 2.4 STF-C1

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/A0-STF-001-ROLE-PROFILES-2026-12-14.md](./A0-STF-001-ROLE-PROFILES-2026-12-14.md) | 19 槽角色画像与 P-SUP 补充包提案 | STF-001 |
| [architecture/A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md](./A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md) | KPI/容量与人力模型 | STF-002 |
| [architecture/A0-STF-003-COST-LICENSE-BUDGET-2026-12-14.md](./A0-STF-003-COST-LICENSE-BUDGET-2026-12-14.md) | 成本与许可预算模型（科目占位，无金额） | STF-003 |
| [architecture/A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md](./A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md) | 依赖驱动排期与采购/许可联动 | STF-004 |

### 2.5 LGL-C1

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md](./A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md) | ACIS License/Module Disposition Register（见 §2.3，共用） | LGL-001 |
| [architecture/A0-UNAUTHORIZED-CAPABILITY-DISPOSITION-MATRIX-2026-12-14.md](./A0-UNAUTHORIZED-CAPABILITY-DISPOSITION-MATRIX-2026-12-14.md) | 未授权能力逐项处置矩阵 v0.1 | LGL-002 |
| [architecture/A0-LGL-003-NODS-DISPOSITION-AND-RELEASE-REJECT-2026-12-14.md](./A0-LGL-003-NODS-DISPOSITION-AND-RELEASE-REJECT-2026-12-14.md) | NODS 处置登记与 release 硬拒绝目标规则 | LGL-003 |
| [architecture/A0-LGL-004-GPL-ONPREM-POSTURE-2026-12-14.md](./A0-LGL-004-GPL-ONPREM-POSTURE-2026-12-14.md) | GPL/LGPL/第三方发布与 on-prem 姿态 | LGL-004 |
| [architecture/A0-LGL-005-COMMERCIAL-FALLBACK-AND-PROCUREMENT-PATH-2026-12-14.md](./A0-LGL-005-COMMERCIAL-FALLBACK-AND-PROCUREMENT-PATH-2026-12-14.md) | 商业兜底与许可采购路径（未询价/未承诺） | LGL-005 |
| [architecture/A0-LGL-006-COMPLIANCE-EVIDENCE-RELEASE-GATE-REVIEW-2026-12-14.md](./A0-LGL-006-COMPLIANCE-EVIDENCE-RELEASE-GATE-REVIEW-2026-12-14.md) | 合规证据、发布门与复审机制登记 | LGL-006 |

### 2.6 SEC-C1

| 文件 | 用途 | taskId |
|---|---|---|
| [operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md](../operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md) | 密钥/配置卫生与配置变量 schema | SEC-004 |
| [operations/A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md](../operations/A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md) | 类别级轮换 runbook（草案，未演练） | SEC-004 |
| [evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md](../evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md) | 公开工作树只读密钥扫描证据（E1，限定范围） | SEC-004 |
| [architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md](./A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md) | SEC-006/007/009 延期登记（deferred-by-P17） | SEC-006、SEC-007、SEC-009 |

### 2.7 PAR-C1

| 文件 | 用途 | taskId |
|---|---|---|
| [parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md](../parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md) | C0/C002 矩阵基线与行处置口径 | PAR-001 |
| [parity/a0-par-001-row-disposition-register-2026-12-14.json](../parity/a0-par-001-row-disposition-register-2026-12-14.json) | 195 行逐行 disposition/owner/证据目标登记 JSON | PAR-001 |
| [parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md](../parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md) | 能力账本升级/降级与变更控制规则 | PAR-005 |
| [parity/a0-par-005-ledger-change-log.json](../parity/a0-par-005-ledger-change-log.json) | append-only 账本变更台账空骨架 | PAR-005 |

### 2.8 A-C0（包级治理，不占 25 行）

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/R1-DECISION-STATUS-REGISTER-2026-12-14.md](./R1-DECISION-STATUS-REGISTER-2026-12-14.md) | R1-2/R1-3/R1-4 的 26 条 D-R12/D-R13/D-R14 决策状态登记（全部待决） | A-C0（语境 X-001；不是 X-001 冻结） |
| [architecture/CONTRACT-CHANGE-BOARD.md](./CONTRACT-CHANGE-BOARD.md)（仅追加） | 追加 CCB-20261214-002/003/004（Proposed，A0 建议号）与 CCB-20261214-001 的 Decision update（事实登记，不改原签字） | A-C0 |
| [architecture/INTERFACE-FREEZE-MATRIX.md](./INTERFACE-FREEZE-MATRIX.md)（仅追加 §2.5） | 追加“A0 登记：R1 决策状态（非冻结）”；无新冻结行、无版本/hash 变更 | A-C0 |
| [architecture/A0-SLOT-HANDOVER-INDEX-2026-12-14.md](./A0-SLOT-HANDOVER-INDEX-2026-12-14.md)（本文件） | 25 任务交付/阻塞/后续动作总表与索引 | INTEGRATION（覆盖全部 25 个 taskId） |

---

## 3. 未闭合/外部阻塞汇总

> 以下各项**均未闭合**；本批只登记，不代替任何签字/裁决/发布。

| # | 未闭合项 | 影响任务/文件 | 现状（限定） | 关闭判据（谁） |
|---:|---|---|---|---|
| 1 | **CCB/ARB 签字** | X-001（1.90 条目）、X-002、X-003、X-006、X-007、X-008、R1-DECISION-STATUS-REGISTER | 1.90 CCB 未签；接口/schema 均未冻结；D-R12/D-R13/D-R14 26 条全部待决；X-35..X-43 单人例外只引用不扩展 | CCB/ARB 正式受理并签字（Owner/CCB/ARB） |
| 2 | **Legal 书面结论** | X-005、LGL-001..006、STF-003、STF-004、SEC-006 | ACIS 分发/InterOp、GPL/LGPL、NODS、商业兜底全部 `not-confirmed`；LGL 文档均为工程侧处置，不是法律意见 | Legal 书面意见（受控编号） |
| 3 | **QA 独立签收** | 全部 25 任务 | 本批全部为 E0/E1；无 E2/E3；SEC-004 扫描为 E1 本地只读，非 QA；实现者未自证 | Q1/独立 runner 复核与签收 |
| 4 | **Release owner 发布门** | X-008、LGL-006、SEC-006 | 无 release manifest/SBOM/产物签名/已验签 attestation（r1a web 镜像仅有 BuildKit 内建 provenance attestation，未签名、未验签）/回滚对；r1a 公开预览为非生产事实，不是本批发布 | Release owner 执行发布门并归档 |
| 5 | **Owner 认领/开工授权** | 全部 25 任务 | `docs/dispatch/2026-12-14/SLOT-A0.md` 仍为“待认领（草案）”；本批不认领、不填名 | Owner/模块 owner 确认认领 |
| 6 | **C-001 和解** | X-010（X-010b）、X-007（G2） | registry 126 行 `unreconciled`；126/122/153 差集与 NR-001..010 处置未完成；X-010b 未开始 | C-001 和解 + 行 owner/证据目标 |
| 7 | **NS-009** | X-006（X-006b） | SolverCore 不存在、接口未冻结；NS-001/002/007 仍 `listed`；X-006b 后端/交付冻结未开始 | NS-009 完成并评审 |
| 8 | **native provenance pin** | X-002、X-008 | S5 runbook 原文记 `MISSING / 不可信（VS-0）`；无 pin 不得声明 target | canonical native pin/Delivery + provenance 重算 |
| 9 | **1.92 回滚对** | X-001、X-008 | 1.92 回滚对**不存在**；回滚基线为 1.85 `backend-20261129b`；不得以 1.92 作回滚基线 | Release owner 生成并验证回滚对 |
| 10 | **P-17=B 延期** | SEC-006/007/009 | 三项 `deferred`、不计完成度、不排产；SEC-008（Q1）/SEC-010（H1）同为 deferred | Owner 重新裁决 P-17 |
| 11 | **X-07 例外** | X-002、X-005 | native 入口残余（真栈 e2e、发布产物、托管 CI 等）仍 open；不得写成全绿/已关闭 | EXCEPTIONS X-07 退出条件满足 |
| 12 | **evidenceId 未机器强制** | PAR-005 | 账本 136 行均无 evidenceId；overrides 25 条无 evidenceId/批准人；verify 不检查 | 生成器/verify 门实现并由 C1/Q1 复核 |
| 13 | **合规级门不存在** | LGL-006、SEC-004 | 无 SBOM 语义校验、签名验签、许可证扫描、GPL/NODS artifact 扫描；release 模式 hygiene 未执行 | 合规门实现并纳入发布门 |
| 14 | **1.96/1.97 提案待决** | X-001、R1-DECISION-STATUS-REGISTER | 仅 AIRR 提案；无冻结行、无实施；CCB-20261214-002/003/004 为 Proposed（A0 建议号） | Owner/ARB/CCB 决策 |

---

## 4. 建议的后续动作（按角色；不含日期/人名）

| 角色 | 建议动作 |
|---|---|
| **Owner** | 确认 `SLOT-A0` 认领与开工边界；对 STF-001..004/P-SUP 提案、D-192=C、26 条 R1 决策与 1.96/1.97 版本提案作出裁决或退回；决定 P-17 是否重开（SEC-006/007/009）。 |
| **CCB** | 受理/决策 1.90 未签条目与 CCB-20261214-002/003/004（Proposed）；按 §11 以追加 Decision update 更正 1.92 双状态明细；确认 1.96/1.97 是否有版本行。 |
| **ARB** | 评审 X-002/X-003/X-006/X-007 的冻结判据与 SolverCore/native 边界；确认 X-010a 身份策略与字段矩阵（不冻结行内容）；审阅 R1 决策登记与 X-44 是否登记。 |
| **Legal** | 出具 ACIS 再分发/InterOp、GPL/LGPL 分发形态、NODS、商业兜底（ACIS InterOp/HOOPS/D-Cubed/ODA/OCCT/Ansatz）的书面结论与证据编号；确认 LGL-001..006 登记口径可作为后续处置依据。 |
| **QA** | 独立复核 SEC-004 E1 扫描范围与结论；为 X-004/X-002/X-008 的后续 E2/E3/真栈证据制定验收；检查 PAR-001 195 行与 PAR-005 规则的一致性（不采信实现者自证）。 |
| **Release** | 按 A0-PAIRED-RELEASE-MATRIX-PLAN 生成 release manifest/SBOM/签名/attestation 与回滚对；补齐 native provenance pin；执行 release 模式 hygiene 与 `verify-stack` Release；明确 1.92 回滚对缺失的发布门影响。 |
| **SP1/C1（契约）** | 对 C-001 和解、registry 冻结、MCP G2 生成器（C-009）与 evidenceId 机器强制给出实现计划；复核 X-001 列车定义与 bundle 快照口径差异。 |

---

## 5. 不宣称清单

- **未认领、未开工授权**：`SLOT-A0` 仍为待认领草案；本批交付不等于 Owner 授权实现或排期。
- **未冻结**：任何接口、schema、registry 行、MCP schema、SolverCore 接口、native op 契约均未冻结；1.96/1.97 无冻结行。
- **未发布**：本批不构成发布；无 release manifest、SBOM、产物签名、已验签 attestation（r1a web 镜像仅有 BuildKit 内建 provenance attestation，未签名、未验签）、独立 QA 或回滚对；`backend-20261214-r1a` 仅为公开预览 Pre-release 的事实登记（非生产），不是本批发布。
- **未签**：CCB/ARB/Legal/QA/Release 均未对本批签字；X-35..X-43 单人例外只引用、不扩展、不代签 D-R12/D-R13/D-R14。
- **非法律意见**：LGL/ACIS/NODS/GPL/商业兜底全部为工程侧处置；Legal 未确认，不构成授权或合规结论。
- **能力未升级**：能力账本仍 `full=0`；`covered`/`catalog-only`/`gap 0` 不是 `supported`/`full`；无 E2/E3 支撑任何升级。
- **延期项不计完成度**：SEC-006/007/009 为 `deferred-by-P17`，不计完成度、不排产。
- **未和解/未对账**：registry 仍 `unreconciled`；X-010b、MCP G2、C-001 相关差集未关闭。
- **未执行即未执行**：所有“未执行”项（构建、ctest、真栈、release 门、轮换演练、端点差异等）保持未执行，不得以本索引写成 PASS。

---

## 6. 关联任务与验收对照

> 本文件为交接索引，验收点对应 §1 的 25/25 映射与 §3 的未闭合登记；各交付物内部的
> “关联任务与验收对照”章节（25 份统一含该标题；部分保留“不宣称”子节）逐 taskId 列出验收点 → 章节。

### 6.1 7 份 brief → taskId 覆盖（25/25）

| brief | 覆盖 taskId | 数量 | 交付文件数 |
|---|---|---:|---:|
| W1-A | X-001、X-008、X-010 | 3 | 3 |
| W1-B | X-002、X-003、X-007 | 3 | 3 |
| W1-C | X-004、X-006 | 2 | 2 |
| W1-D | X-005、LGL-001..006 | 7 | 6（X-005/LGL-001 共用 1 份） |
| W1-E | STF-001..004 | 4 | 4 |
| W1-F | SEC-004、SEC-006、SEC-007、SEC-009、PAR-001、PAR-005 | 6 | 8（SEC-004 3 份；PAR 各 1 份文档 + 1 份 JSON） |
| W1-G | A-C0（R1 决策登记；不占 25 行） | 0（包级） | 1 + 2 处仅追加编辑 |
| **合计** | **25 个 taskId 全覆盖** | **25** | **27 个新文件（25 md + 2 JSON）** |

### 6.2 链接与索引核对（2026-12-14，本文件编写时）

- 本批 27 份交付文件的 Markdown 链接（相对路径）全部解析到树内真实文件；0 个缺失链接。
- `docs/README.md` 已按现有分区登记本批文档（§2/§3/§4/§6）；`docs/parity/README.md` 已把
  PAR-001/PAR-005 文档与两个 JSON 登记到单一事实源表，注明“新增，未改变生成物”。
- registry 状态 25/25 与 `docs/superpowers/specs/phase1-task-registry.json` 一致
  （listed-blocked 12 / listed 8 / disposition 1 / pending-decision 1 / deferred 3）。
- 本文件未运行构建/测试/生成器/真栈；索引核对为文档层只读检查（E0）。

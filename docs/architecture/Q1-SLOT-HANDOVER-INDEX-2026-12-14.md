# Q1-SLOT-HANDOVER-INDEX-2026-12-14 — Q1 槽位 18 任务交付与交接总表

> **状态：Q1 工程侧交付包（E0/E1）；认领/开工授权仍待 Owner；非证据执行/非签收/非发布。**
> 日期：2026-12-14；槽位：Q1（独立 QA / 证据；SP7；Q-C1、SEC-C1、QN-C1、PERF-C1、PAR-C1）；
> 关联任务：18 个 taskId（逐项映射见 §1）；另 Q1-R1 独立证据计划**无独立 taskId**（挂靠 Q-001/Q-006、支持 X-009，见 §3）；
> 证据等级：E0/E1（治理/规则/计划/登记；无 E2/E3 执行证据）。
> 基线：分支 `docs/m12-q1-evidence-plan`，本批 W1-A..W1-D 交付 + W1-A 修复；registry 状态逐字引用
> `docs/superpowers/specs/phase1-task-registry.json`（2026-12-14 只读）。
>
> 本文件是**交接索引**：不是 Owner 开工授权、不是 CCB/ARB/Legal/QA 签字、不是接口/schema 冻结、
> 不是发布记录，也不是能力声明。本文件不修改任何既有 ADR/AIRR/CCB/registry/矩阵/账本/JSON 生成物；
> 不改变 `docs/dispatch/2026-12-14/SLOT-Q1.md` 的认领状态（仍为“待认领（草案）”）；
> 除链接与索引外不改变任何文档正文。

---

## 1. 任务 → 交付物映射（18/18）

> 列口径：`包` 取 registry `packageNormalized`；`registry 状态` 逐字引用任务字典；`交付物` 为相对
> `docs/` 的路径；`证据等级` 取自各交付物头部（“目标”表示 registry 目标等级，本期未执行）。
> 分布核对：**listed-blocked 10 / listed 6 / disposition 1 / deferred 1 = 18**；
> 另 Q1-R1 独立证据计划不占 18 行（§3）。全部交付物均为 E0/E1 治理/计划/登记，**非执行证据、非签收**。

| taskId | 包 | registry 状态 | 交付物（相对路径） | 已交付内容 | 未达成/外部阻塞 | 证据等级 | 备注 |
|---|---|---|---|---|---|---|---|
| **X-009** | Q-C1 | listed-blocked | [evidence/Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md](../evidence/Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md) | 现状基线 19 项；CI 门覆盖/不覆盖清单（file:line）；证据状态表（0 evidenceId、全未签收）；known-red K1–K3/A1–A8/B1–B7/C1–C9 只读转录；阻塞与关闭判据（角色） | Q-005/Q-007 未实现；独立 runner/真栈资源未排期；CI 证据/evidenceId 门不存在；known-red 未关闭 | E0（登记；E2/E3 目标未执行） | 不新造红测试、不宣称修复；引用 A0 交接总表 :149/:150 |
| **Q-001** | Q-C1 | listed | [evidence/Q1-TEST-STRATEGY-2026-12-14.md](../evidence/Q1-TEST-STRATEGY-2026-12-14.md) | E0–E4 分层（逐字引模板/AIRR-CATALOG-CROSS/STATUS-DEFINITIONS）；反 jsdom/mock/StandaloneDb 规则 R1–R9；CI/按需门现状；红测试/known-red 登记规则；独立性与签收规则 | 策略未采纳/未签收；未执行任何测试/构建；RUNBOOK 开工前置（Q-001/Q-006 批准、Q-005/Q-007 资源）未满足 | E0（目标 E0/E1） | 策略草案；不改模板/RUNBOOK/CI |
| **Q-002** | Q-C1 | listed-blocked | [parity/Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md](../parity/Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md)；[parity/solver-corpus/2d/corpus-manifest.draft.json](../parity/solver-corpus/2d/corpus-manifest.draft.json) | 2D 语料域/规模梯度（H-04）/caseId/版本/断言冻结规则；骨架 JSON `cases:[]`、`corpusVersion:null`、`executed:false` | NS-003/004 未实现；SolverCore 不存在；AP-11 数值门槛未定；0 条采集、未版本化、未实测 | E0（计划/骨架） | not-collected；不填 benchmark 数值 |
| **Q-003** | Q-C1 | listed-blocked | [parity/Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md](../parity/Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md)；[parity/solver-corpus/3d/corpus-manifest.draft.json](../parity/solver-corpus/3d/corpus-manifest.draft.json) | 10 Mate + 4 Relations 逐类 case 计划；分类维度/负例；caseId/版本/断言冻结规则；骨架 JSON 为空 | NS-005/006 未实现；10 Mate/4 Relations 语料未建；0 条采集、未版本化、未实测 | E0（计划/骨架） | not-collected；语义来源均未冻结 |
| **Q-004** | Q-C1 | listed-blocked | [parity/Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md](../parity/Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md)；[parity/kernel-conformance-harness.contract.draft.json](../parity/kernel-conformance-harness.contract.draft.json) | harness 边界（仅真实 native addon、exact-match 握手+digest、未知/未授权 op fail-closed）；记录字段；不变量 I-K1..I-K8（全 `not-run`）；契约 draft `executed:false`、`results:[]` | N-C1/N-201..204 未交付；DS oracle 覆盖/容差待 P-02 OD#6；harness 未建立/不可运行 | E0（设计/草案） | 不得用 mock/StandaloneDb 证明 native；2/39 基线与 116 exports 仅引用、非执行证据 |
| **Q-005** | Q-C1 | listed-blocked | [evidence/Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md](../evidence/Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md) | CI/按需门覆盖清单（file:line）；隔离真栈 runner 规格（RUNBOOK 源）；CI 门提案 G1–G5（**未接线**）；独立 runner/资源现状（未排期）；阻塞与关闭判据 | 真栈资源/独立 runner 未排期；Q-001/Q-006 前置未满足；S5 前置 0 MET；1.92 回滚对不存在；native provenance pin 缺失 | E0（计划；E2/E3 目标未执行） | 不改 `.github/`/`scripts/`；不写排期承诺 |
| **Q-006** | Q-C1 | disposition | [evidence/Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md](../evidence/Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md)；[evidence/q1-evidence-record.schema.json](../evidence/q1-evidence-record.schema.json)；[evidence/q1-evidence-ledger.json](../evidence/q1-evidence-ledger.json) | 三套 ID 口径边界；记录 schema（draft 2020-12、`status:"proposed"`）；append-only 与 `recordHash`/`prevRecordHash` 规范化；公共/私有边界；更正/保留策略；校验器 V1–V5 待实现 | 规则未批准/未生效/未被 CI 校验；台账 `entries:[]`；evidenceId 未机器强制；未签发任何 ID | E0（规则+空骨架） | 不是证据执行；不改 PAR-005/Onshape schema |
| **Q-007** | Q-C1 | listed-blocked | [evidence/Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md](../evidence/Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md) | S1–S4 切片编排矩阵；跨仓配对顺序（shared→native→backend→web）；场景/seed/负例映射（S5 记录只读转录）；资源/角色前置（全部标“未排期”） | 依赖 Q-005、S1–S3/S4/S5 未闭合；配对 backend 产物/1.92 回滚对缺失；R1 26 条决策待决；独立 runner 未排期 | E0（计划；E2/E3 目标未执行） | 不写排期承诺/日期/人名 |
| **SEC-008** | SEC-C1 | deferred | [architecture/Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md](./Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md) | P-17=B/P-18=A 依据；延期登记表（完成度“不计（deferred）”）；旧 operations 资产定位（开发基线/未达成/未执行）；验收现状（全部无证据）；重开条件 | P-17 重开未发生；恢复演练/RPO-RTO/损坏检测无证据；不计完成度、不排产 | E0（登记；E4 目标） | deferred-by-P17；不写旧数据迁移 |
| **QN-004** | QN-C1 | listed | [architecture/Q1-QN-004-TELEMETRY-ANALYTICS-SPEC-AND-PRIVACY-PLAN-2026-12-14.md](./Q1-QN-004-TELEMETRY-ANALYTICS-SPEC-AND-PRIVACY-PLAN-2026-12-14.md) | 事件 schema v0 草案（default-off、白名单/禁止清单/版本规则）；隐私评审清单 13 项（未执行）；opt-out 设计；采样/看板规格（`TBD`）；E0/E1 验证计划（未执行） | Q-006/AI-007/SEC-003 未交付；服务端后端待定；隐私评审未执行；opt-out 未实现/未生效 | E0（规格草案；目标 E0+E1） | 非实现/非隐私评审通过/非批准 |
| **QN-008** | QN-C1 | listed | [architecture/Q1-QN-008-NFR-REGISTER-AND-QUALITY-GATE-2026-12-14.md](./Q1-QN-008-NFR-REGISTER-AND-QUALITY-GATE-2026-12-14.md) | NFR 登记表 v0（28 行，全部 `TBD`/`TBD-BM`/`not-evidenced`）；门定义（E0–E4/状态词/Gate 建议包）；未测 TBD 清单；红测试规则 + 15 行既有 known-red 引用（全 open）；看板规格 | QN-001..007 均 `listed`（未实现）；P-12/P-16 源不在当前树；无已登记/签收 evidenceId（既有执行记录未按模板登记/签收） | E0（登记表/门定义；目标 E0/E1） | 只出 Gate 建议包，非 Gate 结论；不填性能数值 |
| **PF-001** | PERF-C1 | listed-blocked | [operations/Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md](../operations/Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md) | 基准机登记模板（`not-registered`）；语料 v0 36 BM 模板（`TBD-BM`；10+8+11+4+3=36）；运行协议（复用冷开 harness + 分位法统一）；`validateReport` 校验现状（未执行）；门槛校准流程（`proposed`） | 无基准机/语料/36 BM/36 PT 定义；P-16/P-12 源不在当前树；X-009 `listed-blocked`；无批准 | E0（模板；E1 目标未执行） | 不填性能数值；占位 ID 非正式定义 |
| **PF-005** | PERF-C1 | listed-blocked | [operations/Q1-PF-005-UI-TREE-INTERACTION-BENCHMARK-PLAN-2026-12-14.md](../operations/Q1-PF-005-UI-TREE-INTERACTION-BENCHMARK-PLAN-2026-12-14.md) | BM-U01..U04 候选矩阵（`candidate/pending-owner-confirm`）；既有探针差异盘点（三套分位法）；E3 运行协议（trace + PerformanceObserver）；jsdom 不算规则 | PF-001 未登记；C-024/C-027、C-040..C-048 多数 blocked；真栈 UI 未排期；0 项确认/执行 | E0（计划；E3 目标未执行） | `TBD-BM`；不宣称 4/4 |
| **PF-006** | PERF-C1 | listed-blocked | [operations/Q1-PF-006-RELIABILITY-REGRESSION-GATE-CALIBRATION-2026-12-14.md](../operations/Q1-PF-006-RELIABILITY-REGRESSION-GATE-CALIBRATION-2026-12-14.md) | 36 PT 模板（全占位 `BLOCKED`/`TBD-BM`）；3 个 BM-R 候选（`BLOCKED`）；门校准状态机；证据要求；known-red 引用表（15 open） | PF-002..PF-005 全 `listed-blocked`；无候选值/批准；相对退化阈值未批准；未实测 | E0（模板；目标 E1+E2、E2+E3） | 不伪造数字；36/36 模板不视为验收达成 |
| **PAR-002** | PAR-C1 | listed | [parity/Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md](../parity/Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md)；[parity/q1-par-002-c0-row-evidence-register-2026-12-14.json](../parity/q1-par-002-c0-row-evidence-register-2026-12-14.json) | C-C0 147 行逐行登记（141 `evidenceState=not-evidenced` + 6 disposition-only）；0 evidenceId；covered 证据覆盖 0/141；120 AIRR 缺口显式；`ledgerCrossRef` 147/147 `not-mapped`；只读哈希复算 | C-001 未和解；矩阵-账本 crosswalk 未做；无 E2/E3 parity 证据；0 条采集 | E0（登记） | 非 supported/full；未改矩阵/账本/生成物 |
| **PAR-003** | PAR-C1 | listed | [parity/Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md](../parity/Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md)；[parity/q1-par-003-c002-row-evidence-register-2026-12-14.json](../parity/q1-par-003-c002-row-evidence-register-2026-12-14.json) | C-002 48 行 disposition（41/3/4）；41/41 `not-evidenced`；7/7 Owner 记录 `pending-owner-record`；10 Mate 行 + 4 Relation 类（另 1 行通用 `ASM-RELATIONS`，共 5 行）逐类；哈希复算 | 7 行 Owner 书面记录 pending；账本无 assembly family/crosswalk；依赖 B-003/B-150..B-157/NS-005/006/008/X-003 未闭合 | E0（登记） | 不把 excluded 当 gap；非 supported/full |
| **PAR-004** | PAR-C1 | listed-blocked | [parity/Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md](../parity/Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md)；[parity/q1-par-004-f-2-01-blocked-evidence-2026-12-14.json](../parity/q1-par-004-f-2-01-blocked-evidence-2026-12-14.json) | blocked-evidence 草案（scope/deadline/responsibleRoles/claimsNotMade/publicPointerRule）；PR-02 与 D-R0-EX-01 衔接；schemaGap 3 项；升级路径 A/B（append-only） | F-2-01 `not-collected`；Owner 书面签收 pending（`PENDING_EVIDENCE`）；live 访问/合规限制未取得；`OS-LIVE-F-2-01-*` 记录 0 条 | E0（blocked-evidence 草案） | 非 live 证据；不代签 Owner/Legal |
| **PAR-006** | PAR-C1 | listed | [parity/Q1-PAR-006-PARITY-AUDIT-2026-12-14.md](../parity/Q1-PAR-006-PARITY-AUDIT-2026-12-14.md)；[parity/q1-par-006-parity-audit-2026-12-14.json](../parity/q1-par-006-parity-audit-2026-12-14.json) | 147+48=195 只读审计与复算；证据覆盖 0/195；`supported` 词频扫描（9 文件，局限声明）；差异 D-01..D-15（全未关闭）；整改项 R-01..R-11（pending）；Gate 快照引用 | 差异/整改全 pending；C-001 未和解；审计不宣称穷尽；无 release/full 依据 | E0（审计报告） | 非证据/非签收/非 release；不改账本 |

**共用与覆盖核对**：18 个 taskId 均有交付物，无共用主文件冲突（PAR-004/006 均为独立文档 + JSON）；
Q1-R1 证据计划不占 18 行（§3）。registry 状态分布 10/6/1/1 与任务字典一致（§6.2）。

---

## 2. 交付物清单（按包分组）

> 本批新增 28 个文件（19 份 Markdown + 9 份 JSON），另含本交接总表自身（第 29 个新文件）。
> 所有路径相对 `docs/`；`Q1-R1-INDEPENDENT-EVIDENCE-PLAN` 挂靠 Q-C1/Q-001/Q-006，不占独立 taskId。

### 2.1 Q-C1（X-009、Q-001..Q-007）

| 文件 | 用途 | taskId |
|---|---|---|
| [evidence/Q1-TEST-STRATEGY-2026-12-14.md](../evidence/Q1-TEST-STRATEGY-2026-12-14.md) | 测试策略草案（E0–E4 分层/反 mock 规则/门现状/红测试/独立性） | Q-001 |
| [evidence/Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md](../evidence/Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md) | 证据登记规则草案（ID 口径/schema/append-only/边界/校验器待办） | Q-006 |
| [evidence/q1-evidence-record.schema.json](../evidence/q1-evidence-record.schema.json) | 证据记录 JSON Schema 草案（`status:"proposed"`，未被 CI 校验） | Q-006 |
| [evidence/q1-evidence-ledger.json](../evidence/q1-evidence-ledger.json) | append-only 空台账骨架（`entries:[]`） | Q-006 |
| [evidence/Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md](../evidence/Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md) | 真栈 e2e / CI 门计划（隔离 runner 规格、G1–G5 提案未接线） | Q-005 |
| [evidence/Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md](../evidence/Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md) | 跨仓 e2e 编排计划（S1–S4 编排、配对顺序、场景/负例映射） | Q-007 |
| [evidence/Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md](../evidence/Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md) | 跨仓证据/真栈/CI 门登记册（现状、证据状态、known-red 转录） | X-009 |
| [evidence/Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md](../evidence/Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md) | R1-2/R1-3/R1-4 独立证据计划（零写/StandaloneDb/X-41/负例；§3） | Q-001/Q-006 挂靠；支持 X-009（非独立 taskId） |
| [parity/Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md](../parity/Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md) | 2D solver 语料/基准计划（草案骨架） | Q-002 |
| [parity/solver-corpus/2d/corpus-manifest.draft.json](../parity/solver-corpus/2d/corpus-manifest.draft.json) | 2D 语料骨架清单（`skeleton`/`not-collected`） | Q-002 |
| [parity/Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md](../parity/Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md) | 3D solver 语料/基准计划（10 Mate + 4 Relations） | Q-003 |
| [parity/solver-corpus/3d/corpus-manifest.draft.json](../parity/solver-corpus/3d/corpus-manifest.draft.json) | 3D 语料骨架清单（`skeleton`/`not-collected`） | Q-003 |
| [parity/Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md](../parity/Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md) | 内核一致性 harness 设计（边界、字段、I-K1..I-K8） | Q-004 |
| [parity/kernel-conformance-harness.contract.draft.json](../parity/kernel-conformance-harness.contract.draft.json) | harness 契约草案（`status:"draft"`、`executed:false`、`results:[]`） | Q-004 |

### 2.2 SEC-C1（SEC-008）

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md](./Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md) | SEC-008 备份/恢复/DR 延期登记（deferred-by-P17；不计完成度） | SEC-008 |

### 2.3 QN-C1（QN-004、QN-008）

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/Q1-QN-004-TELEMETRY-ANALYTICS-SPEC-AND-PRIVACY-PLAN-2026-12-14.md](./Q1-QN-004-TELEMETRY-ANALYTICS-SPEC-AND-PRIVACY-PLAN-2026-12-14.md) | 遥测事件 schema 草案与隐私评审计划（未实现/未评审） | QN-004 |
| [architecture/Q1-QN-008-NFR-REGISTER-AND-QUALITY-GATE-2026-12-14.md](./Q1-QN-008-NFR-REGISTER-AND-QUALITY-GATE-2026-12-14.md) | NFR 登记表 v0 与质量门定义（全部 `TBD`/`TBD-BM`） | QN-008 |

### 2.4 PERF-C1（PF-001、PF-005、PF-006）

| 文件 | 用途 | taskId |
|---|---|---|
| [operations/Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md](../operations/Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md) | 基准机/语料登记与运行协议模板（36 BM 算术；未实测） | PF-001 |
| [operations/Q1-PF-005-UI-TREE-INTERACTION-BENCHMARK-PLAN-2026-12-14.md](../operations/Q1-PF-005-UI-TREE-INTERACTION-BENCHMARK-PLAN-2026-12-14.md) | UI/树/交互 benchmark 计划（BM-U01..U04 候选；E3 协议） | PF-005 |
| [operations/Q1-PF-006-RELIABILITY-REGRESSION-GATE-CALIBRATION-2026-12-14.md](../operations/Q1-PF-006-RELIABILITY-REGRESSION-GATE-CALIBRATION-2026-12-14.md) | 可靠性与回归门校准模板（36 PT + BM-R；未实测） | PF-006 |

### 2.5 PAR-C1（PAR-002、PAR-003、PAR-004、PAR-006）

| 文件 | 用途 | taskId |
|---|---|---|
| [parity/Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md](../parity/Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md) | C-C0 147 行逐行证据登记（141 `not-evidenced` + 6 disposition-only） | PAR-002 |
| [parity/q1-par-002-c0-row-evidence-register-2026-12-14.json](../parity/q1-par-002-c0-row-evidence-register-2026-12-14.json) | 147 行证据登记 JSON（0 evidenceId、`ledgerCrossRef:not-mapped`） | PAR-002 |
| [parity/Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md](../parity/Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md) | C-002 48 行逐行处置与证据登记 | PAR-003 |
| [parity/q1-par-003-c002-row-evidence-register-2026-12-14.json](../parity/q1-par-003-c002-row-evidence-register-2026-12-14.json) | 48 行处置登记 JSON（41/3/4；7 行 Owner 记录 pending） | PAR-003 |
| [parity/Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md](../parity/Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md) | F-2-01 Extrude blocked-evidence 登记草案（not-collected） | PAR-004 |
| [parity/q1-par-004-f-2-01-blocked-evidence-2026-12-14.json](../parity/q1-par-004-f-2-01-blocked-evidence-2026-12-14.json) | blocked-evidence 草案 JSON（未获 Owner 书面签收） | PAR-004 |
| [parity/Q1-PAR-006-PARITY-AUDIT-2026-12-14.md](../parity/Q1-PAR-006-PARITY-AUDIT-2026-12-14.md) | 全量 parity 只读审计与差异报告（D-01..D-15） | PAR-006 |
| [parity/q1-par-006-parity-audit-2026-12-14.json](../parity/Q1-PAR-006-PARITY-AUDIT-2026-12-14.json) | 审计 JSON（195 行、0/195 覆盖、差异/整改 pending） | PAR-006 |

### 2.6 本索引

| 文件 | 用途 | taskId |
|---|---|---|
| [architecture/Q1-SLOT-HANDOVER-INDEX-2026-12-14.md](./Q1-SLOT-HANDOVER-INDEX-2026-12-14.md)（本文件） | 18 任务交付/阻塞/证据总表与索引；R1 计划挂靠（§3） | INTEGRATION（覆盖全部 18 个 taskId） |

---

## 3. 第一交付附加项：Q1-R1 独立证据计划（无独立 taskId）

> 依据：`docs/dispatch/2026-12-14/SLOT-Q1.md:35`「2. R1-2/R1-3/R1-4 独立证据计划：零写、StandaloneDb、
> X-41、失败负例。」——该项**不占 Q1 的 18 任务计数**，挂靠 Q-001（测试策略）/Q-006（证据登记规则），
> 支持 X-009（跨仓证据/CI 门）。

| 项 | 内容 | 当前状态 |
|---|---|---|
| 文件 | [evidence/Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md](../evidence/Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md) | E0 计划草案 |
| 三切片依据 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md`、`AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md`、`AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md` | 均 Proposed/未批准 |
| 覆盖要素 | 零写（过程/读/W-frames）、StandaloneDb/最小真栈 smoke、X-41 旧文档只读回归（含 `.bim` fixture 缺口）、失败负例与稳定码、known-red 显式、独立 runner/QA 签收、未执行字样 | 全部为计划、**未执行** |
| 决策前置 | R1-2/R1-3/R1-4 共 26 条决策（D-R12-1..8、D-R13-1..8、D-R14-1..10）全部待决；X-44 未登记；1.96/1.97 未实施/未冻结 | `pending-decision` |
| 证据/签收 | 未签发任何 evidenceId；无 Q1/独立 runner 签收；台账 `entries:[]` | `not-evidenced` |
| 与 18 行关系 | 不新增 taskId、不改变 330 行计数；在 §1 中不单独成行 | 登记在案 |

---

## 4. 未闭合/外部阻塞汇总

> 以下各项**均未闭合**；本批只登记，不代替任何签字/裁决/排期/发布。所有条目均为现状限定，
> 不作为完成度、能力或 Gate 变更依据。

| # | 未闭合/外部阻塞 | 影响任务 | 现状（限定） | 来源/依据 |
|---:|---|---|---|---|
| 1 | **独立 runner / 真栈资源未排期** | Q-005、Q-007、X-009、PF-005、PF-006 | 无指定独立 runner；无隔离真栈资源记录；E2/E3 未执行 | registry Q-005 `:7021`、Q-007 `:7069`、X-009 `:6877`；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:140` |
| 2 | **Owner 认领/开工授权未发生** | 全部 18 | `SLOT-Q1.md` 仍为“待认领（草案）”；本批交付不构成认领或开工授权 | `docs/dispatch/2026-12-14/SLOT-Q1.md:1-4`；本索引不改变认领状态 |
| 3 | **R1 26 条决策待决** | X-009、Q-005、Q-007（R1 证据计划） | D-R12/D-R13/D-R14 全部 `pending-decision`；三份 AIRR Proposed/未批准 | `R1-DECISION-STATUS-REGISTER-2026-12-14.md:24-34`、`:42-44`；`Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md` §1.2 |
| 4 | **C-001 未和解** | PAR-002、PAR-003、PAR-006、X-009 | registry 126 行 `unreconciled`；126/122/153 差集与 NR-001..010 处置未完成 | registry `:5012-5034`（`:5028`）；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:143`；`Q1-PAR-006-PARITY-AUDIT-2026-12-14.md` D-13/D-14 |
| 5 | **NS-003..008 未实现** | Q-002、Q-003 | NS-003/004（2D）、NS-005/006（3D）、NS-007/008（语料/benchmark）均未实现或未开始；SolverCore 不存在 | registry Q-002 notes `:6949`、Q-003 notes `:6973`；`Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md` §9；`Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md` §10 |
| 6 | **N-C1/N-201..204 未交付** | Q-004 | N-C1 与 N-201..204 未交付；DS oracle 覆盖/容差待 P-02 OD#6；harness 未建立/未运行 | registry Q-004 notes `:6997`；`Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md` §3、§9 |
| 7 | **P-17=B（SEC-008 deferred）** | SEC-008 | `deferred-by-P17`；不排产、不计完成度；无恢复演练/RPO-RTO/损坏检测证据 | `phase1-decisions.json` L24-25；`OWNER-APPROVAL-2026-12-12.md` L110-111；`Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md` §1-§2 |
| 8 | **P-16/P-12 源不在当前树** | PF-001、QN-008（及 X-009/Q-005 的性能引用） | 门槛/性能数值输入无法在当前树核对；引用只落到实际存在的 registry/decisions/OWNER-APPROVAL 与现行文档 | `Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md` §0；`Q1-QN-008-NFR-REGISTER-AND-QUALITY-GATE-2026-12-14.md` §6 |
| 9 | **PAR-004 blocked-evidence 未签收** | PAR-004、PAR-006 | F-2-01 `not-collected`；D-R0-EX-01 `PENDING_EVIDENCE`；Owner 书面签收与 live 采集均未发生；`OS-LIVE-F-2-01-*` 记录 0 条 | `Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md` §1-§2；`phase1-decisions.json:513-540`；`Q1-PAR-006-PARITY-AUDIT-2026-12-14.md` D-15/R-02 |
| 10 | **C002 7 行 Owner 记录 pending** | PAR-003、PAR-006 | 7 行（excluded 3 + out-of-scope 4）`ownerRecord.status=pending-owner-record`；无 Owner/CCB 书面确认 | `Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md` §4；registry C-002 `:5036-5053`；`Q1-PAR-006-PARITY-AUDIT-2026-12-14.md` D-11/R-01 |
| 11 | **evidenceId 未机器强制 / 无证据校验器** | Q-006、X-009、PAR-002/003/006 | 账本 136 行均无 evidenceId；overrides 25 条无 evidenceId/批准人；`grep evidenceId scripts/ .github/` 仅命中私有队列文案；台账 `entries:[]`；校验器 V1–V5 待实现 | `A0-SLOT-HANDOVER-INDEX-2026-12-14.md:149`；`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:50-52`、`:93`；`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md` §8；`Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md` §1-§2 |
| 12 | **Gate/Stage/Release 不变** | 全部 18 | G0 NO-GO；G1 formal 0/15；G2 未冻结；G3 未开始；Stage 1 未启动；能力账本 `full=0`；无 release；S0 CONDITIONAL（有限子集）；S1–S4 NO-GO；P-17=B；PERF 全 `TBD-BM`；PAR 未执行 | `phase1-decisions.json` `gateSnapshot` L6-26；registry `:7`；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:176` |

**补充未闭合事实（同批登记，不扩展上表）**：

- S5 前置 11 项 `MET=0`、PARTIAL=3、NOT MET=6、DRAFT=1、DRAFT-IN-PROGRESS=1，S5=BLOCKED（`S5-PREREQ-LEDGER-2026-12-13.md:28-29`；`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md` §1.3）。
- 1.92 回滚对不存在（上一公开版本 1.85）；发布门缺 SBOM/签名/独立 QA（`docs/dispatch/2026-12-14/README.md:44`；`Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md` §6）。
- known-red 未关闭：`feature-manifest.test.mjs` 6/39 fail（main）；KI-2026-12-13-01 OPEN；`variables-ui` BLOCKED（`docs/dispatch/2026-12-14/README.md:45`；`KNOWN-ISSUES-2026-12-13.md:7-20`；`Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md` §4）。
- AIRR 卷内已执行 E0–E4 证据 0 条（`AIRR-VOLUME-INDEX-2026-12-12.md:58` 口径）；全仓无已登记/签收 evidenceId；`OS-LIVE-*` 记录 0 条（`Q1-PAR-006-PARITY-AUDIT-2026-12-14.md` §3）。

---

## 5. 不宣称清单

- **未认领、未开工授权**：`SLOT-Q1` 仍为待认领草案；本批交付不等于 Owner 授权实现或排期。
- **非证据执行**：不宣称任何测试、构建、StandaloneDb、隔离栈、真栈 e2e、E2/E3、E4、live 采集或 benchmark 已执行/已通过；无任何 PASS/计数/测量值/签名/digest 由本批产生。
- **非签收/非批准**：不宣称 Owner/CCB/ARB/Legal/QA 已签字或批准；Q1 签收是过程角色，本批未发生；不代替任何签字。
- **非冻结**：不宣称任何接口、schema、registry 行、证据 schema、语料、harness 契约或 NFR 门已冻结；`q1-evidence-record.schema.json` 为 `proposed`，语料/manifest 为 `skeleton`，harness 契约为 `draft`。
- **非证据/非 supported/full**：不宣称任何 C-C0/C-002 行、能力或 NFR 已验证/已实现/`supported`/`full`；`covered`/`gap 0`/`catalog-only`/`approx` 不是证据；`full=0` 不变。
- **非发布**：本批不是 release 记录；无 release manifest/SBOM/签名/attestation/独立 QA/回滚对；r1a 预览候选不是本批发布。
- **未排期**：不写排期承诺、日期、工期、预算或人名；独立 runner/真栈资源保持“未排期”。
- **延期项不计完成度**：SEC-008 保持 `deferred-by-P17`、不排产、不计完成度。
- **不改既有文件**：未改任何 ADR/AIRR/CCB/registry/矩阵/账本/生成物/版本/hash；未改 `SLOT-Q1` 认领状态；未运行 git。

---

## 6. 关联任务与验收对照

> 本文件为交接索引，验收点对应 §1 的 18/18 映射、§2 的交付物清单与 §3 的 R1 挂靠；
> 每个交付物自身均含“关联任务与验收对照”小节（逐 taskId 列出验收点 → 章节 → 结论）。
> 下表验收文字逐字引用 `docs/superpowers/specs/phase1-task-registry.json`；结论均为当前限定状态。

| taskId | 验收点（registry 原文） | 本文对应 | 交付物内对照 | 当前结论（限定） |
|---|---|---|---|---|
| X-009 | 「CI 门/证据；E2/E3 由 Q1/独立 runner 签收；红测试登记」 | §1 第 1 行；§2.1 | `Q1-X-009-…` §8 | 现状已登记（E0）；CI 门未建成、E2/E3 未签收（未执行）；红测试只读转录、不新造 |
| Q-001 | 「策略；E0–E4 分层与反 jsdom/mock 规则」 | §1 第 2 行；§2.1 | `Q1-TEST-STRATEGY-…` §9 | 策略草案已登记（E0）；未采纳/未签收；未执行任何测试 |
| Q-002 | 「corpus；2D 语料/基准；版本化」 | §1 第 3 行；§2.1 | `Q1-Q-002-…` §11 | 计划/骨架已登记（E0）；0 条采集、未版本化、未实测 → 未达成 |
| Q-003 | 「corpus；3D 语料/基准；版本化」 | §1 第 4 行；§2.1 | `Q1-Q-003-…` §12 | 计划/骨架已登记（E0）；0 条采集、未版本化、未实测 → 未达成 |
| Q-004 | 「harness；DS oracle/分域一致性可跑基线」 | §1 第 5 行；§2.1 | `Q1-Q-004-…` §11 | 设计/契约草案已登记（E0）；harness 未建立/未运行、无可跑基线 → 未达成 |
| Q-005 | 「CI 门；隔离真栈 e2e；独立 runner 签收」 | §1 第 6 行；§2.1 | `Q1-TRUE-STACK-…` §9 | 现状/规格/提案已登记（E0）；门未接线、e2e 未执行、无签收 → 未达成 |
| Q-006 | 「证据规则；evidence schema/append-only；公开仓只写类别/相对路径」 | §1 第 7 行；§2.1 | `Q1-EVIDENCE-REGISTRATION-RULES-…` §11 | 规则/schema/空台账已登记（proposed）；未生效、未机器强制、未登记任何证据 |
| Q-007 | 「e2e 计划；S1–S4 编排；资源/排期」 | §1 第 8 行；§2.1 | `Q1-CROSS-REPO-…` §8 | 编排计划已登记（E0）；资源/排期标“未排期”、未执行 → 资源/排期项未达成 |
| SEC-008 | 「恢复演练 PASS；RPO/RTO 有记录；损坏检测；无数据丢失声明无证据；不迁移旧数据」（registry 原文；本索引不宣称该验收已达成/已 PASS） | §1 第 9 行；§2.2；§4 第 7 项 | `Q1-DEFERRED-SEC-008-…` §9 | 仅登记（E0）；验收全部无证据；`deferred-by-P17`、不计完成度 |
| QN-004 | 「事件 schema；隐私评审；opt-out 生效；无 PII/模型内容；采样；看板规格」 | §1 第 10 行；§2.3 | `Q1-QN-004-…` §9 | 规格草案已登记（E0）；隐私评审未执行、opt-out 未生效、未验证 → 未达成 |
| QN-008 | 「NFR 登记表；门定义；未测项 TBD；红测试 ID；看板规格」 | §1 第 11 行；§2.3 | `Q1-QN-008-…` §8 | 登记表/门定义/红测试规则/看板规格已登记（E0）；全部 `TBD`/`TBD-BM`/`not-evidenced`；非 Gate 结论 |
| PF-001 | 「基准机登记完整；语料 v0 版本化；运行协议可复现；证据 schema 校验通过；门槛校准流程获 Owner/架构批准；不填性能数值」 | §1 第 12 行；§2.4 | `Q1-PF-001-…` §8 | 模板已登记（E0）；未登记/未版本化/未校验/未批准 → 未达成；无数值 |
| PF-005 | 「4/4 benchmark；Playwright trace/PerformanceObserver；首屏/滚动/长任务/帧时间；jsdom 不算」 | §1 第 13 行；§2.4 | `Q1-PF-005-…` §7 | 候选/协议/负例规则已登记（E0）；0 项确认/执行、`TBD-BM` → 未达成 |
| PF-006 | 「3/3 可靠性 benchmark；36/36 PT 有候选值或显式 BLOCKED；Owner/架构批准并版本化；相对退化阈值另行批准；RED/BLOCKED 显式；无伪造数字」 | §1 第 14 行；§2.4 | `Q1-PF-006-…` §8 | 模板已登记（E0）；无候选值/批准；36/36 模板不视为验收达成；无伪造数字 |
| PAR-002 | 「147 行每行有 evidenceId 或 `not-evidenced`；无 E2/E3 不得写 supported/full；120 项 AIRR 缺口显式；矩阵/账本可追溯」 | §1 第 15 行；§2.5 | `Q1-PAR-002-…` §6 | 147 行逐行登记（E0）；0 evidenceId；矩阵侧可追溯、账本 crosswalk 未执行 → 证据项未达成 |
| PAR-003 | 「48/48 disposition；41/41 covered 有证据或 `not-evidenced`；7/7 排除/超范围有 Owner 记录；10 Mate/4 Relations 逐类；不把 excluded 当 gap」 | §1 第 16 行；§2.5 | `Q1-PAR-003-…` §7 | 48/48 disposition 与 41/41 not-evidenced 已登记（E0）；7/7 Owner 记录 pending → 该项未满足 |
| PAR-004 | 「`OS-LIVE-F-2-01-*` 证据或书面 blocked-evidence（范围/期限/责任人/不宣称 aligned）；不伪造；公开仓只写 pointer」 | §1 第 17 行；§2.5 | `Q1-PAR-004-…` §8 | blocked-evidence 草案已登记（E0）；两项路径均未发生、Owner 签收 pending → 未达成（not-collected） |
| PAR-006 | 「报告含 147+48 计数与证据覆盖；无 unsupported 声明；差异可追溯；Owner 确认/整改项；不宣称 release/full」 | §1 第 18 行；§2.5 | `Q1-PAR-006-…` §9 | 只读审计报告已登记（E0，0/195 覆盖）；差异/整改全 pending → 整改项未达成 |
| Q1-R1（挂靠） | 「R1-2/R1-3/R1-4 独立证据计划：零写、StandaloneDb、X-41、失败负例」（`SLOT-Q1.md:35`；非独立 taskId、不占 18） | §3 | `Q1-R1-INDEPENDENT-EVIDENCE-PLAN-…` §9 | 计划已登记（E0）；全部未执行、无 evidenceId、无签收 |

### 6.1 关卡与覆盖核对（汇总）

- **18/18 taskId 覆盖**：X-009、Q-001..Q-007（8）、SEC-008、QN-004、QN-008、PF-001、PF-005、PF-006、PAR-002、PAR-003、PAR-004、PAR-006 全部在 §1 有行、在 §2 有文件、在 §6 有对照。
- **registry 状态分布 18/18 一致**：listed-blocked 10 / listed 6 / disposition 1 / deferred 1（与 `SLOT-Q1.md:21` 及 registry 逐行一致）。
- **R1 计划挂靠**：无独立 taskId、不改变 330 行计数、不新增任务；挂靠 Q-001/Q-006、支持 X-009（§3）。
- **Gate 不变**：本索引全部为 E0/E1 工程侧登记，不改变 G0/G1/G2/G3/Stage/Release/能力账本（§4 第 12 项）。

### 6.2 链接与索引核对（2026-12-14，本文件编写时）

- 本批 28 份交付文件 + 本索引共 29 个新文件；Markdown 相对链接只读核对（29 文件合计）98 处、46 个唯一目标 → **0 个缺失**；`Q1-*` 文件名引用基名 20/20 存在（20 个唯一基名）。
- `docs/...` 路径引用中，仅 2 条真实源路径（P-17/P-18 决策源）在当前树不存在（其余 `docs/...` 为占位/通配写法，不是可解析链接），且 `Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md` §1 已显式声明“不存在、只引用树内可核验记录”，**不虚构原文**。
- `docs/README.md` 已按现有分区登记本批文档（§3/§4/§6），含本交接总表自身；`docs/parity/README.md` 已把 Q1 PAR-002/003/004/006 文档与 JSON、solver-corpus manifest drafts、kernel-conformance contract draft 登记到单一事实源表，注明“新增，未改变生成物；E0 登记/计划；非证据/非 supported/full”。
- 本文件未运行构建/测试/生成器/真栈/live 采集/git；索引核对为文档层只读检查（E0）。

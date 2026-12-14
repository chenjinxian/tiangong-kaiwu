# Q1-QN-008：NFR 登记表与质量门定义（v0，未测）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0 登记表/门定义）；registry `listed`；**非实测 / 非证据 / 非签收 / 非批准 / 非发布 / 非 Gate 结论**
> **关联 taskId**：QN-008（`docs/superpowers/specs/phase1-task-registry.json:8253-8275`）
> **证据等级**：E0/E1（目标）；**未执行**

本文件定义 NFR 登记表 v0、质量门状态词与证据分层、未测项 TBD 清单、红测试 ID 规则与既有 known-red 引用、看板规格。
**不填任何性能/可靠性/遥测数值，不宣称任何 NFR 达标、红测试清零、Gate 结论、看板已上线或 QN-001..007 已实现。**

---

## 0. 验收、依赖与 blocked 状态

| 事实 | 值/口径 | 来源 |
|---|---|---|
| QN-008 标题 | 质量/NFR 门 | `phase1-task-registry.json:8254` |
| 依赖 | P-12、P-16、QN-001..QN-007 | `phase1-task-registry.json:8263` |
| 验收原文 | NFR 登记表；门定义；未测项 TBD；红测试 ID；看板规格 | `phase1-task-registry.json:8264` |
| 证据等级 | E0/E1 | `phase1-task-registry.json:8265` |
| 状态 | `listed` | `phase1-task-registry.json:8266` |
| gate | G7（证据门；不变） | `phase1-task-registry.json:8267` |
| notes | 规划候选；性能数值仍以 P-16 `TBD-BM` 为准 | `phase1-task-registry.json:8269` |
| registry 自析 | 验收含 TBD 的 2 行之一（SEC-009、QN-008）；分类“验收列非空但含 TBD；属于范围/门槛待定，不计无验收” | `phase1-task-registry.json:1161-1167` |
| 全局基线 | `PERF 全 TBD-BM` | `phase1-task-registry.json:7`；`phase1-decisions.json:22` |
| QN-001 | i18n 基础；`listed`；notes“规划候选；未实现” | `phase1-task-registry.json:8085-8107`（`:8096`、`:8101`） |
| QN-002 | 可访问性基线；`listed`；notes“WCAG 2.2 AA 目标，不是认证” | `phase1-task-registry.json:8109-8131`（`:8125`） |
| QN-003 | 可用性与交互一致性；`listed`；notes“未实现” | `phase1-task-registry.json:8133-8155`（`:8144`、`:8149`） |
| QN-004 | 遥测/分析；`listed`；notes“服务端后端待定” | `phase1-task-registry.json:8157-8179`（`:8168`、`:8173`） |
| QN-005 | 用户文档/教程；`listed`；notes“未实现” | `phase1-task-registry.json:8181-8203`（`:8197`） |
| QN-006 | 支持/反馈；`listed`；notes“未实现” | `phase1-task-registry.json:8205-8227`（`:8221`） |
| QN-007 | 错误恢复；`listed`；notes“未实现” | `phase1-task-registry.json:8229-8251`（`:8245`） |
| 质量/证据路线 | E0–E4、golden loops、证据 schema、CI/负例/known-red；`covered/partial` 不升级 `full` | `docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md:531-547` |
| 证据模板 | E0–E4 分层；必填字段；append-only；独立 runner/QA 签收 | `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:17-37`、`:41-74`、`:198-207`、`:211-222` |
| 架构硬化计划 Gate | G0–G5 模型（G0 决策 / G1 平台正确性 / G2 契约冻结 / G3 生产就绪 / G4 Part Studio / G5 专业产品面）；S0-14 冷开基线、S0-15 DR 演练；J1/J5/J6/J7/J9；G1/G3/G4 验收条目 | `docs/research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md:75-96`、`:142-143`、`:283-294`、`:418`、`:445-465` |
| Gate 命名区别 | registry 任务行的 `G2/G4/G6/G7` 等来自 registry 的 gate 字段（源 §7.4），与 `10-ARCHITECTURE-HARDENING-PLAN.md` 的 G0–G5 **不是同一命名体系**；本文引用时分别标注，**不得混用** | 本表两行；`phase1-task-registry.json:8771` |
| 脱敏/日志 gap | R-SEC-004-02 产品日志脱敏未实现/未验证；`redactSecrets` 仅 benchmark 报告 | `docs/operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md:130-152`（`:141`）、`:184` |
| 数据分类 | 模型/身份/日志分类与保护；日志缺统一 requestId/redact、需 PII 策略与保留期 | `docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md:234-249` |
| 公私边界 | 公共仓只写脱敏/类别/相对路径；原始证据在受控区 | `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:225-237` |
| 状态词/口径 | `covered`/`gap 0`/`catalog-only`/`approx` 不是 `supported`/`full` | `docs/parity/README.md:43`；`docs/parity/STATUS-DEFINITIONS.md:20-50`（`approx` 在 `:48-50`） |

**当前结论（事实）**：当前树无 NFR 登记表、无质量门定义文档、无红测试统一登记、无质量看板规格；QN-001..007 全部为 `listed` 规划候选（未实现）；性能数值全部 `TBD-BM`，**不得由 QN-008 填数**。

---

## 1. NFR 登记表 v0（`PROPOSED-V0`，全部 `not-evidenced` / `TBD` / `TBD-BM`）

> 状态列只使用 `TBD` / `TBD-BM` / `not-evidenced`；`owner` 只写角色/包，不写人名。
> 性能类 NFR 委托 PF-001/PF-005/PF-006 与 PF-002..PF-004；QN-008 不定义、不校准、不填写性能值。

| NFR id | 类别 | 要求（草案） | 指标 / 证据方法 | 目标 / 状态 | owner 角色/包 | 门（来源区分） |
|---|---|---|---|---|---|---|
| NFR-PERF-01 | 性能 | 内核 benchmark（BM-K01..K10） | 委托 PF-002/PF-001 协议；E1+E2 | `TBD-BM` / `not-evidenced` | N1 + Q1（PERF-C1） | registry gate：G2/G4/G6/G7（PF-002 `:8795`） |
| NFR-PERF-02 | 性能 | 求解 benchmark（BM-S01..S05、BM-A01..A03） | 委托 PF-003/PF-001；E1+E2；2D/3D 分开 | `TBD-BM` / `not-evidenced` | N4 + Q1（PERF-C1） | registry gate：G2/G4/G6/G7（PF-003 `:8819`） |
| NFR-PERF-03 | 性能 | 特征链/大模型/装配规模（BM-F/M/A） | 委托 PF-004/PF-001；E2/E3；冷热/全量增量/undo 分开 | `TBD-BM` / `not-evidenced` | B4 + Q1（PERF-C1） | registry gate：G2/G4/G6/G7（PF-004 `:8843`） |
| NFR-PERF-04 | 性能 | UI/树/交互（BM-U01..U04） | 委托 PF-005；E3；trace + PerformanceObserver | `TBD-BM` / `not-evidenced` | Q1 + C2（PERF-C1） | registry gate：G2/G4/G6/G7（PF-005 `:8867`） |
| NFR-PERF-05 | 性能 | 冷开 200/1000 changeset 基线 | 现有 harness `COLD-OPEN-BENCHMARK.md`；Gate 0 目标表全 open/TBD；仅记录 | `TBD` / `not-evidenced` | Q1 + H1 | 10 §1：G1（`:418`）、G3（`:447`）；非 release 基线（`COLD-OPEN-BENCHMARK.md:411-415`） |
| NFR-PERF-06 | 性能 | 回归门与相对退化阈值 | 委托 PF-006；Owner/架构批准并版本化；相对阈值另行批准 | `TBD-BM` / `not-evidenced` | Q1（PERF-C1） | registry gate：G2/G4/G6/G7（PF-006 `:8891`） |
| NFR-PERF-07 | 性能 | 草图/树等 AIRR 性能预算（拟议） | AIRR 只列语料/方法；数值 `TBD`；未设门槛前只记录 | `TBD` / `not-evidenced` | N4/C2 + Q1 | 10 §1：G4（`:465`）；AIRR-SKETCH `:840-853`、AP-11 `:103`；AIRR-FT `:670-682` |
| NFR-REL-01 | 可靠性/可用性 | soak/chaos 与故障恢复 | 10 J7（`:289`）；目标 p95/无 OOM/故障自动恢复（数值不复述、`TBD`） | `TBD` / `not-evidenced` | J owner + Q1 | 10 §1：G3（`:445-447`） |
| NFR-REL-02 | 可靠性/DR | DR 演练（备份恢复 DB+对象存储） | 10 S0-15（`:143`）、J9（`:291`）；RPO/RTO 目标见 10，数值不复述 | `TBD` / `not-evidenced` | J owner + Q1 | 10 §1：G1（`:420`）、G3（`:455`） |
| NFR-REL-03 | 可靠性/SLO | SLO/告警/on-call | 10 J6（`:288`）；演练/告警可达 | `TBD` / `not-evidenced` | J owner | 10 §1：G3（`:445`） |
| NFR-REL-04 | 数据完整性 | changeset 不可变/append-only/hash chain/无悬挂 | 10 E8（`:221`）、D1/D2；负例与 scrubber | `TBD` / `not-evidenced` | SP5/SP3 + Q1 | 10 §1：G1（`:414-415`） |
| NFR-REL-05 | 持久化语义 | 无假成功、本地/云端持久化边界 | 10 D0-13（`:118`）、G1（`:419`）；负例 | `TBD` / `not-evidenced` | SP3/SP5 + Q1 | 10 §1：G1 |
| NFR-SEC-01 | 安全/隐私 | 日志脱敏、无 PII/密钥入日志、审计安全 | `A0-SEC-004...:130-152`、`:184`（R-SEC-004-02 gap）；09 `:238-243`、`:247` | `TBD` / `not-evidenced` | SP3/SP5/SP8 日志 owner + A0 | registry SEC-004/003；10 §1：G1/G3 |
| NFR-SEC-02 | 安全/隐私 | 遥测无 PII/模型内容、opt-out | 委托 QN-004（schema/隐私评审/opt-out 均未执行） | `TBD` / `not-evidenced` | Q1 + A0 | registry QN-004 gate：G7（`:8171`） |
| NFR-SEC-03 | 安全/许可 | 未授权 ACIS/格式能力 fail-closed | LGL/SEC 登记；`blocked-license` 负例 | `TBD` / `not-evidenced` | LGL owner + A0 | registry LGL-C1（`listed-blocked`）；Legal 未闭合（`phase1-decisions.json:21`） |
| NFR-OBS-01 | 可观测性 | 日志/指标/追踪/requestId 全链 | 10 J5（`:287`）；09 `:247`（当前无统一 requestId/redact） | `TBD` / `not-evidenced` | SP5/SP3 + A0 | 10 §1：G3（`:445`） |
| NFR-A11Y-01 | 可访问性 | 可访问性基线 | QN-002：axe/Playwright a11y、键盘路径、焦点陷阱、对比度、手工清单、例外登记；E0+E3；WCAG 2.2 AA 目标，不是认证 | `TBD` / `not-evidenced` | C2 + QA（QN-C1） | registry QN-002（`:8120`、`:8125`）；gate G3/G6 |
| NFR-I18N-01 | 国际化 | i18n 基础 | QN-001：key 目录、无硬编码 lint、locale 切换/回退、翻译完整性；E0+E3 | `TBD` / `not-evidenced` | C2 + QA（QN-C1） | registry QN-001（`:8096`）；gate G1/G3 |
| NFR-UX-01 | 可用性 | 可用性与交互一致性 | QN-003：启发式评审、任务型脚本、一致性矩阵；未执行不得写“用户已测试” | `TBD` / `not-evidenced` | C2 + A0（QN-C1） | registry QN-003（`:8144`）；gate G1/G3 |
| NFR-ERR-01 | 错误恢复 | 错误消息目录/断连/超时/保存失败/AI 失败负例/无假成功/恢复路径 | QN-007；E1+E3 | `TBD` / `not-evidenced` | C2 + backend（QN-C1） | registry QN-007（`:8240`）；gate G3/G6 |
| NFR-TEL-01 | 遥测 | 事件 schema/隐私评审/opt-out/采样/看板 | QN-004；E0+E1；全部未执行 | `TBD` / `not-evidenced` | Q1（QN-C1） | registry QN-004（`:8168`）；gate G7 |
| NFR-DOC-01 | 文档/教程 | 每工作流文档映射；链接/截图检查；版本对齐；不称全接口覆盖 | QN-005；E0 | `TBD` / `not-evidenced` | A0 + C2（QN-C1） | registry QN-005（`:8192`）；gate G1/G3 |
| NFR-SUP-01 | 支持/反馈 | 反馈流测试/脱敏/同意/离线或上传失败行为/支持 runbook | QN-006；E0+E3 | `TBD` / `not-evidenced` | C5 + A0 + QA（QN-C1） | registry QN-006（`:8216`）；gate G6 |
| NFR-LIC-01 | 许可合规 | ACIS/libslvs/第三方许可边界与发布门 | Legal 未闭合；`A0-SEC-004...:197` 不宣称 Legal 结论；LGL 登记 | `TBD` / `not-evidenced` | LGL owner + A0 + Legal | registry LGL-C1 `listed-blocked`；`phase1-decisions.json:21` |
| NFR-CAP-01 | 容量/配额 | 缓存/配额/生命周期/容量模型 | 10 E7（`:220`）；target 负载/soak 不超限 | `TBD` / `not-evidenced` | SP5 + Q1 | 10 §1：G3（`:447-448`） |
| NFR-MIG-01 | 迁移/兼容 | schema/params 版本化、旧 fixture、dry-run/verify/rollback | 10 E4/E5（`:217-218`）；旧 `.bim` fixture 缺口见 known-red | `TBD` / `not-evidenced` | SP5/SP3 + Q1 | 10 §1：G3（`:451`） |
| NFR-CI-01 | 质量/CI | CI 全矩阵、发布候选全量 e2e、无过期测试基线 | 10 J1（`:283`）；`verify-stack`/契约门 | `TBD` / `not-evidenced` | A0/QA + CI owner | 10 §1：G3（`:439`） |
| NFR-COMP-01 | 契约/冻结 | 接口冻结与契约冻结门 | registry 基线：G2 未冻结；shared 1.92 双状态（ccbApproval=Approved default-off，freezeStatus=NotFrozen）；`phase1-decisions.json:7-11`（`:9` G2 未冻结） | `TBD` / `not-evidenced` | C1 + A0 | registry gateBaseline `:7` |

> 表中所有“目标/状态”列均为 `TBD`/`TBD-BM`/`not-evidenced`；本文件未执行任何测量、评审或验收。`owner` 为建议角色/包，最终以 `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` 与 registry 为准。

---

## 2. 门定义

### 2.1 证据分层（E0–E4）

| 层 | 定义 | 能/不能替代 | 来源 |
|---|---|---|---|
| E0 | 纯函数/契约/解析器/单元 | 不能替代 E1/E2/E3 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:17-23`；`MODULE-TECHNICAL-ROUTES-2026-12-12.md:537` |
| E1 | 组件边界/StandaloneDb/契约冻结/生成物校验 | 不能替代 E2/E3 | 同上 |
| E2 | 真实服务/iModel/IPC/native 的隔离真栈 | 不能替代 E3（用户可见 UI 需 E3） | 同上；`AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md:686-703` |
| E3 | 真实 UI/Agent/MCP 端到端（非 jsdom） | 需真实前端+MS+iModel+native | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:22-23`；`TRUE-STACK-RUNBOOK-2026-12-12.md:17-27` |
| E4 | 目标/工业/发布/规模（不在模板范围） | 不要求、不宣称 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:7`；`AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md:700` |

独立性：E2/E3 由 **Q1 或 Owner 指定的独立 runner** 执行；**QA/Q1 签收**；实现 Owner 不能自证（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:24-26`、`:211-222`；`TRUE-STACK-RUNBOOK-2026-12-12.md:35-41`）。jsdom/mock/StandaloneDb 不能冒充 E2/E3（同上 `:23`；`TRUE-STACK-RUNBOOK-2026-12-12.md:24`）。

### 2.2 判定状态词

| 状态 | 含义 | 约束 |
|---|---|---|
| `TBD` / `TBD-BM` | 目标/门槛/性能候选值未定义 | 不构成通过或失败；不得填假数；性能以 `TBD-BM` 为准（`phase1-task-registry.json:7`、`:8269`） |
| `not-evidenced` / `not-collected` | 未执行或未采集 | 不得读作通过 |
| `PASS` | 仅当实际执行 + 满足验收 + 独立 runner/Q1 签收 | 本文件无任何 PASS 声明 |
| `FAIL` | 实际执行但断言失败 | 必附 `redTestIds`、错误码/日志 |
| `BLOCKED` / `blocked-evidence` | 依赖/环境/定义阻塞，无法执行 | 必附阻塞原因与 `redTestIds`；不得用 skip 变绿 |
| `RED` | 红测试未关闭（`redTestIds` 非空） | 显式登记；不得隐藏（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:29-30`、`:65`、`:204`） |
| `NOT-RUN` | 未执行（未运行） | 必填 `redTestIds`（无则显式 `none`）；不得当作 PASS（`q1-evidence-record.schema.json:297-299`） |

- `result` 采用 Q-006 记录的枚举 `PASS`/`FAIL`/`BLOCKED`/`RED`/`NOT-RUN`（`docs/evidence/q1-evidence-record.schema.json:297-299`；`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md:119`；模板 `:67` 定义 `PASS`/`FAIL`/`BLOCKED`，`RED` 用于红测试登记 `:29-30`）；`RED`/`BLOCKED` 必须带 `redTestIds`（无则显式 `["none"]`，模板 `:65`）；`NOT-RUN` 表示未执行，不得当作 PASS；`TBD-BM` 不是结果，只是门槛未定。
- 本文件只定义状态词，不产生任何 PASS/FAIL 记录。

### 2.3 只出 Gate 建议包，不作 Gate 结论

- Q1 只汇总证据、未测项、红测试与风险，形成 **Gate 建议包**；不替代 Owner/CCB/ARB 签字，不改变 Gate/Stage/Release（`docs/dispatch/2026-12-14/SLOT-Q1.md:42-44`、`:46-50`）。
- Gate 结论只依据治理流程与已签收证据；当前 registry 基线：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage1 未启动（`phase1-decisions.json:7-11`），本文不改变。
- 命名区分：`10-ARCHITECTURE-HARDENING-PLAN.md:75-96` 的 G0–G5 与 registry 任务行 gate 字段（如 G7、G2/G4/G6/G7）**分属不同体系**；写作/引用必须标明来源，不得互相换算或混用。

### 2.4 证据记录要求

按 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:41-74` 的必填字段与 `:198-207` 的 append-only/evidenceId 规则：每条记录一个证据单元、一个 `evidenceId`（`E<level>-<YYYY-MM-DD>-<NNNN>`）、`commitSha`（40 位）/`worktreeDirty`、bundle/freeze hash、`interfaceVersion`、`nativeAddonDigest`（适用时）、环境/隔离/命令/测试 ID/`redTestIds`/日志/trace/`runner`/`signer`/`result`/`timestamp`；更正用新 ID + `supersedes`；公共仓只写脱敏/类别/受控区引用（`:225-237`）。

---

## 3. 未测项 TBD 清单

> **全部登记行当前均为未测/TBD；无一项达到 verified。** 性能数值一律以 `TBD-BM` 为准，QN-008 不填数。

| 项 | 当前值/状态 | 说明 |
|---|---|---|
| 全部性能 NFR（NFR-PERF-01..07） | `TBD-BM` / `TBD` / `not-evidenced` | 委托 PF-001/PF-002..PF-006；`PERF 全 TBD-BM`（`phase1-task-registry.json:7`；`phase1-decisions.json:22`） |
| 冷开 Gate 0 目标（8 项） | `TBD` / open | `COLD-OPEN-BENCHMARK.md:368-382` |
| 可靠性/soak/chaos（NFR-REL-01） | `TBD` / `not-evidenced` | 10 J7 `:289` |
| DR 演练（NFR-REL-02） | `TBD` / `not-evidenced` | 10 S0-15 `:143`、J9 `:291` |
| SLO/告警/on-call（NFR-REL-03） | `TBD` / `not-evidenced` | 10 J6 `:288` |
| 数据完整性/持久化（NFR-REL-04/05） | `TBD` / `not-evidenced` | 10 E8 `:221`、D0-13 `:118` |
| 安全/日志脱敏（NFR-SEC-01） | `TBD` / `not-evidenced` | R-SEC-004-02 gap（`A0-SEC-004...:184`） |
| 遥测隐私（NFR-SEC-02、NFR-TEL-01） | `TBD` / `not-evidenced` | QN-004 全部未执行 |
| 许可（NFR-SEC-03、NFR-LIC-01） | `TBD` / `not-evidenced` | Legal 未闭合（`phase1-decisions.json:21`） |
| 可观测性（NFR-OBS-01） | `TBD` / `not-evidenced` | 09 `:247`；10 J5 `:287` |
| 可访问性（NFR-A11Y-01） | `TBD` / `not-evidenced` | QN-002 `listed`；WCAG 目标非认证 |
| i18n（NFR-I18N-01） | `TBD` / `not-evidenced` | QN-001 `listed` |
| 可用性（NFR-UX-01） | `TBD` / `not-evidenced` | QN-003 `listed` |
| 错误恢复（NFR-ERR-01） | `TBD` / `not-evidenced` | QN-007 `listed` |
| 文档/支持（NFR-DOC-01、NFR-SUP-01） | `TBD` / `not-evidenced` | QN-005/QN-006 `listed` |
| 容量/配额、迁移、CI、契约冻结（NFR-CAP/MIG/CI/COMP-01） | `TBD` / `not-evidenced` | 10 E7/E4/E5/J1；registry `:7` |

---

## 4. 红测试 ID 规则与既有 known-red 引用表

### 4.1 规则

1. 所有证据记录必须填 `redTestIds`（无则显式 `none`，不得留空）（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:65`）。
2. 失败/跳过/阻塞必须登记红测试 ID、原因、错误码/日志；不得用 skip/重跑/改断言变绿（`:29-30`、`:204`）。
3. 红测试 ID 采用稳定可定位格式（如 `e2e/<spec>.spec.ts::<test>` 或 `<path>::<case>`）；同一测试 ID 跨记录稳定。
4. 既有 known-red 在被对应 owner 修复并有新证据前保持 `open`；QN-008/PF-006 只登记引用，不修复、不清零、不自证。
5. `result=FAIL/BLOCKED` 必附红测试 ID 与阻塞原因（`:204`）。

### 4.2 既有 known-red 引用表（状态 `open`）

| # | 既有 known-red | 来源（文件:行） | 状态 |
|---|---|---|---|
| 1 | `scripts/feature-manifest/feature-manifest.test.mjs` 6/39 fail（anchor/golden/21-22 漂移） | `docs/architecture/AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1039-1051`（`:1043`）；`docs/dispatch/2026-12-14/README.md:45` | `open` |
| 2 | manifest `paramsSchema` shadow 字段与真实 `FeatureParams` 不符 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1044` | `open` |
| 3 | `golden-vectors.json` 与 artifact 不一致 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1045` | `open` |
| 4 | `verify-feature-platform-consistency` 2 warnings | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1046` | `open` |
| 5 | `FeatureFormModel` 无消费者 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1047` | `open` |
| 6 | `feature-executor.ts` 仍从 barrel 导出 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1048`；`docs/architecture/AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:972` | `open` |
| 7 | shared lint 8 个既有错误 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1049`；`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:976` | `open` |
| 8 | 旧 `.bim` fixture 缺口 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1050`；`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:977` | `open` |
| 9 | 1.96 工作树 train 未冻结 / 1.95 预览候选 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1051`；`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:978` | `open` |
| 10 | `HistoryRowV192`/`HistoryPortV192` 等重复形状 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:971` | `open` |
| 11 | `getHistoryTree` default-off、web 仅诊断 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:973` | `open` |
| 12 | `getFeatureTree` 仍是产品树且决定只读 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:974` | `open` |
| 13 | native `Undo`/`Redo` 仍是产品 undo | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:975` | `open` |
| 14 | 纯 Bottom 视图面拾取回退可能解析到平行顶面（KI-2026-12-13-01） | `docs/evidence/KNOWN-ISSUES-2026-12-13.md:7-20` | `open`（产品未修） |
| 15 | AIRR-EVALUATOR 登记的 known-red（服务端 insert undo、R2 shadow、1.92 V2 真栈等） | `docs/architecture/AIRR-EVALUATOR-2026-12-12.md:296-298` | `open` |

> 注：`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:980-981` 记录 1.95 行 C-1/C-2 状态冲突已由 A0 更正、不再列为当前 known-red。本表不新增/不裁定任何红测试状态，也不宣称已修复或清零。

---

## 5. 看板规格（`proposed`，未上线）

| 项 | 规格（`proposed`） |
|---|---|
| 目的 | 呈现证据覆盖、未测项、红测试与 Gate 建议包状态；不作 Gate 结论 |
| 数据源 | 证据台账（**尚未建立**：`phase1-task-registry.json:7042`、`:7045`）+ `phase1-task-registry.json` + `phase1-decisions.json`；不接未登记/未签收数据 |
| 指标/视图 | ① 任务/包级证据覆盖（按 E0–E4，仅显示已登记 evidenceId 链）；② 未测项/TBD 清单计数（`TBD`/`TBD-BM`/`not-evidenced`）；③ 红测试列表（`redTestIds` 汇总、状态 `open`）；④ Gate 建议包状态（只显示“建议/待决”，不显示“通过”） |
| 诚实性 | 无证据显示 `not-evidenced`/`TBD-BM`，不得用占位/推断显示 PASS；不得手填数字；不得把 `covered`/`gap 0`/`catalog-only`/`approx` 显示为 `supported`/`full`（`docs/parity/README.md:43`） |
| 访问控制 | 按角色授权；公共视图只放脱敏字段；原始证据/日志/trace 在受控区（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:225-237`） |
| 刷新 | 批次/按需刷新（频率 `TBD`）；无实时数据；append-only 对账 |
| 上线状态 | 未构建、未上线、未验证；本文件只定义规格 |

---

## 6. blocked 与重开条件

**当前状态**：`listed`（`phase1-task-registry.json:8266`）。阻塞原因：
- 依赖 QN-001..QN-007 全为 `listed` 规划候选（未实现，§0）；
- P-12/P-16 源文件不在当前树，门槛/性能数值未在当前树可核对；
- Q-006 证据台账未建立（`:7042`、`:7045`）；
- X-009 `listed-blocked`（独立 runner/真栈未排期：`:6874`、`:6877`）；
- 无已登记/签收的 evidenceId（台账 `entries:[]`）；既有执行记录未按模板登记/签收；无红测试统一登记工具。

**重开条件**：
1. 证据台账/登记规则建立（Q-006）并可被看板读取。
2. QN-001..QN-007 交付或由 Owner 明确 disposition；相应证据按 E0–E4 分层签收。
3. 性能门槛/数值经 Owner/架构批准并版本化（PF-001/PF-006）。
4. 独立 runner/真栈资源排期（X-009）。
5. 既有 known-red 由对应 owner 逐项处理/更新状态；Q1 只登记。
6. 本登记表/门定义/看板规格经评审；不改变 Gate/Stage/Release。

---

## 7. 不宣称

- 不宣称任何 NFR 达标/通过/verified；不宣称性能数值、P-16 已批准或门槛已定。
- 不宣称红测试已修复/清零；不宣称任何 Gate 结论或 Stage/Release 变化。
- 不宣称看板已上线/已构建/有数据；不宣称 QN-001..QN-007 已实现。
- 不宣称任何 E0–E4 测试/评审已执行；不伪造 evidenceId/commit/hash/digest/签字。
- 不宣称 `covered`/`gap 0`/`catalog-only`/`approx` 等于 `supported`/`full`。
- 不引用本机未跟踪输出数值；不改既有文件/脚本/模板。

---

## 8. 关联任务与验收对照（QN-008）

| 验收点（`phase1-task-registry.json:8264`） | 本文对应 | 结论 |
|---|---|---|
| NFR 登记表 | §1（28 行：性能/可靠/安全/可观测/可访问性/i18n/可用性/错误恢复/遥测/文档/支持/许可/数据完整性/容量/迁移/CI/契约） | 登记表 v0 已定义；**全部 `TBD`/`TBD-BM`/`not-evidenced`** |
| 门定义 | §2（E0–E4 分层、独立性、状态词、Gate 建议包、Gate 命名区分） | 定义已给；只出建议包、**非 Gate 结论** |
| 未测项 TBD | §3 全量清单 | 全部未测；性能以 `TBD-BM` 为准（`:8269`） |
| 红测试 ID | §4 规则 + 15 行既有 known-red 引用（全 `open`） | 规则与引用已列；**不宣称修复/清零** |
| 看板规格 | §5 规格 | 规格草案；**未上线** |
| 依赖/状态 | §0、§6（QN-001..007 全 `listed`；X-009 blocked） | 保持 `listed`；无实现/证据/批准 |

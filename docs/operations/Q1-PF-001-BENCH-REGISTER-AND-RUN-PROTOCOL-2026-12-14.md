# Q1-PF-001：基准机/语料登记与运行协议（模板，未实测）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0）；registry `listed-blocked`；**非实测 / 非证据 / 非签收 / 非批准 / 非发布**
> **关联 taskId**：PF-001（`docs/superpowers/specs/phase1-task-registry.json:8757-8779`）
> **证据等级**：E0（登记模板与协议草案）；E1 证据 schema 校验与执行**未执行**

本文件只定义**将来**基准机登记、语料 v0 登记、可复现运行协议与门槛校准流程的模板/规则。
**不填任何性能/基准数值，不宣称任何门槛、PASS、批准或已执行结果。** 模板中的占位符不是证据。

---

## 0. 事实基线与边界

| 事实 | 值/口径 | 来源 |
|---|---|---|
| PF-001 标题 | 基准语料/基准机/版本登记/运行协议 | `phase1-task-registry.json:8758` |
| PF-001 依赖 | P-16、P-12、X-009 | `phase1-task-registry.json:8767` |
| PF-001 验收原文 | 基准机登记完整；语料 v0 版本化；运行协议可复现；证据 schema 校验通过；门槛校准流程获 Owner/架构批准；不填性能数值 | `phase1-task-registry.json:8768` |
| PF-001 证据等级 | E0/E1 | `phase1-task-registry.json:8769` |
| PF-001 状态 | `listed-blocked` | `phase1-task-registry.json:8770` |
| PF-001 gate | G2/G4/G6/G7（源 §7.4）；与 `10-ARCHITECTURE-HARDENING-PLAN.md` 的 G0–G5 是不同命名体系，**不得混用** | `phase1-task-registry.json:8771`；`docs/research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md:75-96` |
| PF-001 notes | 未实测；36 BM/36 PT 全 `TBD-BM`；基准机/语料未登记 | `phase1-task-registry.json:8773` |
| 全局 PERF 口径 | `gateBaseline`“PERF 全 TBD-BM”；`gateSnapshot.PERF`“全 TBD-BM” | `phase1-task-registry.json:7`；`phase1-decisions.json:22` |
| P-16 口径 | “全部门槛仍为 `TBD-BM`，本批准不构成数值承诺或达标声明” | `docs/architecture/OWNER-APPROVAL-2026-12-12.md:61` |
| X-009 状态 | `listed-blocked`；notes 阻塞：Q-005/Q-007 未实现、独立 runner/真栈资源未排期；执行归 Q1；实现 Owner 不能自证 | `phase1-task-registry.json:6874`、`:6877` |
| PF-004 口径 | `listed-blocked`、`TBD-BM`、未实测；计入覆盖不计入扣减后计数 | `docs/architecture/A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md:114` |
| 现行冷开 harness | 仅 200/1000 changeset 冷开（Hub resolve/download/native pull/open/ECSql 探针）；**harness only**；不证明完整 UI/FeatureOp/渲染树/任何 Gate 0 门槛 | `docs/operations/COLD-OPEN-BENCHMARK.md:1-5`、`:33-52`、`:339-366` |
| 现行 Gate 0 目标 | 全部 `TBD` / open；harness 不编码任何阈值 | `docs/operations/COLD-OPEN-BENCHMARK.md:368-382` |
| 证据记录模板 | Proposed 模板，非证据；必填字段/append-only/独立 runner/QA 签收 | `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:1-11`、`:41-74`、`:198-207`、`:211-222` |
| 真栈执行手册 | Proposed；E2/E3 隔离、`workers=1/retries=0/fullyParallel=false` | `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md:1-11`、`:17-27`、`:68-70` |
| 源文件缺口 | P-16/P-12/WBS 源文件不在当前树；本文只引用实际存在的 registry/decisions/OWNER-APPROVAL 与现行文档 | 全局约束；`docs/superpowers/specs/` 当前仅 `phase1-*.json` |

**当前结论（事实）**：无基准机登记、无语料 v0 文件、无 36 BM/36 PT 登记、无门槛校准批准、无通过 `validateReport` 的登记证据。
本机临时输出（如未跟踪的 `bench-out/` 等）不是登记语料或证据，**不得**写入公开文档或作为数值来源。

---

## 1. 基准机登记模板（machine register v0，`proposed`）

### 1.1 登记规则

1. 一台物理/虚拟宿主 × 一个角色 = 一个 `machineId`；登记后不可变，变更以新版本/新 `machineId` 追加（append-only）。
2. 公开仓只写硬件/软件类别与版本事实，**不写人名、账号、宿主绝对路径、密钥**。
3. 未采集字段一律写 `not-recorded`；`not-recorded` 行不得作为任何证据的基准机。
4. 与 harness 自动采集的环境块对齐：`scripts/bench/lib/env.mjs:152-173` 采集 `node/nodeVersions/platform/arch/osRelease/cpuModel/cpuCount/totalMemoryBytes/freeMemoryBytes/repo/hubUrl/nativePackageDir`；`scripts/bench/lib/report.mjs:130-138` 要求 `environment.node/platform/arch/repo{commit,tag,describe,dirty}` 存在。
5. 基准机登记须覆盖 `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:57` 的 `environment` 与 `:70-71` 的隔离/网络策略字段。

### 1.2 字段模板（值一律 `not-recorded`）

| 字段 | 说明 | 值 | 状态 |
|---|---|---|---|
| `machineId` | 稳定标识（建议 `q1-bm-<class>-<nn>`） | `not-recorded` | `not-registered` |
| `role` | 角色：kernel / solver / backend-scale / web-ui / reliability | `not-recorded` | `not-registered` |
| `os` + `osRelease` | 操作系统与发行版本 | `not-recorded` | `not-registered` |
| `arch` | CPU 架构 | `not-recorded` | `not-registered` |
| `cpuModel` / `cpuCount` | CPU 型号与逻辑核数 | `not-recorded` | `not-registered` |
| `totalMemoryBytes` | 内存总量 | `not-recorded` | `not-registered` |
| `gpu` / `driver` | GPU 型号/驱动（Web 渲染类基准需要） | `not-recorded` | `not-registered` |
| `node` / `nodeVersions` | Node/V8/modules 版本 | `not-recorded` | `not-registered` |
| `pnpm` / `corepack` | 包管理器版本（统一 `corepack pnpm@10` 口径） | `not-recorded` | `not-registered` |
| `docker` / `compose` | Docker Engine / Compose 版本 | `not-recorded` | `not-registered` |
| `timezone` | 时区（ISO 时间戳记录需要） | `not-recorded` | `not-registered` |
| `disk` | 类型/可用空间（briefcase 不得放网络驱动器） | `not-recorded` | `not-registered` |
| `networkMapping` | 隔离栈 loopback 端口映射；是否允许外网（默认禁止） | `not-recorded` | `not-registered` |
| `virtualization` / `powerPolicy` | 虚拟化/电源/热策略（影响样本方差） | `not-recorded` | `not-registered` |
| `registeredBy` | 角色（如 Q1），不写人名 | `not-recorded` | `not-registered` |
| `machineRegisterVersion` | 登记版本 | `proposed-v0` | `not-registered` |

### 1.3 基准机占位表（全部 `not-registered`）

| machineId（占位） | role | 覆盖 BM 家族（候选） | 状态 |
|---|---|---|---|
| `q1-bm-kernel-01` | kernel / solver | BM-K、BM-S、BM-A（PF-002/PF-003） | `not-registered` |
| `q1-bm-backend-01` | backend-scale | BM-F/M/A（PF-004） | `not-registered` |
| `q1-bm-web-01` | web-ui | BM-U01..U04（PF-005） | `not-registered` |
| `q1-bm-reliability-01` | reliability | BM-R01..R03（PF-006） | `not-registered` |

> 角色与家族映射为 `proposed`，待 Owner/ARB 确认；**不得**把占位 `machineId` 当已登记机器。

---

## 2. 语料 v0 登记模板（corpus v0，`not-registered`）

### 2.1 BM 家族映射与 36 的算术

| 家族 | 关联任务 | 计数 | 当前树定义程度 | 状态 |
|---|---|---:|---|---|
| BM-K01..K10 | PF-002 内核 benchmark | 10 | registry 标题给出区间 `BM-K01..K10` | `not-registered` / `TBD-BM` |
| BM-S01..S05、BM-A01..A03 | PF-003 求解 benchmark（2D/3D 分开） | 8 | registry 标题给出区间 | `not-registered` / `TBD-BM` |
| BM-F/M/A | PF-004 特征链/大模型/装配规模 | 11 | 仅家族字母（F/M/A）；**逐项 ID 未在当前树定义**，待 Owner/ARB 确认 | `not-registered` / `TBD-BM` |
| BM-U01..U04 | PF-005 UI/树/交互 | 4 | 标题给出区间；场景/指标定义不存在（候选见 `Q1-PF-005-UI-TREE-INTERACTION-BENCHMARK-PLAN-2026-12-14.md`） | `not-registered` / `TBD-BM` |
| BM-R01..R03 | PF-006 可靠性与回归门校准 | 3 | 标题给出区间；范围待确认（候选见 `Q1-PF-006-RELIABILITY-REGRESSION-GATE-CALIBRATION-2026-12-14.md`） | `not-registered` / `TBD-BM` |
| **合计** | — | **36** | **10 + 8 + 11 + 4 + 3 = 36** | 全 `not-registered` / `TBD-BM` |

来源：PF-002 `phase1-task-registry.json:8782,8792`（10 项；验收原文 10/10）；PF-003 `:8806,8816`（8 项；验收原文 8/8）；PF-004 `:8830,8840`（11 项；验收原文 11/11）；PF-005 `:8854,8864`（4 项；验收原文 4/4）；PF-006 `:8878,8888`（3 项；验收原文 3/3）；PF-001 notes `:8773`（36 BM/36 PT 全 `TBD-BM`）。

> **36 PT 定义**：当前树**不存在**逐项 ID/定义（无 PT-01..PT-36 的文本来源）。**不得假定 36 PT 与 36 BM 一一映射**；PT 登记模板见 PF-006 文档，状态为“待 Owner/ARB 确认”。

### 2.2 逐行登记模板（36 行，全部 `not-registered`）

字段含义：`规模`（语料规模/形态，`TBD-BM` 直至 Owner/ARB 确认）；`fixture`（fixture 路径/ID，`not-registered`）；`seed`（固定 seed，`not-registered`）；`版本`（语料版本，`not-registered`）；`checksum`（SHA-256，`not-registered`）；`状态`（`not-registered`）；`门槛值`（`TBD-BM`）。

| BM id | 家族/任务 | 规模 | fixture | seed | 版本 | checksum | 状态 | 门槛值 |
|---|---|---|---|---|---|---|---|---|
| BM-K01 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K02 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K03 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K04 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K05 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K06 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K07 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K08 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K09 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-K10 | K / PF-002 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-S01 | S / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-S02 | S / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-S03 | S / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-S04 | S / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-S05 | S / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-A01 | A / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-A02 | A / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-A03 | A / PF-003 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-01`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-02`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-03`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-04`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-05`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-06`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-07`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-08`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-09`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-10`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| `TBD-FMA-11`（占位，非正式 ID） | F/M/A / PF-004 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-U01 | U / PF-005 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-U02 | U / PF-005 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-U03 | U / PF-005 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-U04 | U / PF-005 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-R01 | R / PF-006 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-R02 | R / PF-006 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |
| BM-R03 | R / PF-006 | `TBD-BM` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `not-registered` | `TBD-BM` |

> `TBD-FMA-01..11` 是**占位标签，不是正式 BM ID**；正式 ID 由 Owner/ARB 确认后替换。其余家族逐项语义（规模/fixture/seed）当前树未定义，一律 `TBD-BM`/`not-registered`。

### 2.3 语料 v0 规则

1. **fixture 真实且隔离**：沿用 `COLD-OPEN-BENCHMARK.md:17-29` 的纪律——真实在隔离栈生成，不写假 changeset 行/假 `.changeset` 文件；fixture 含真实 changeset 字节与存储元数据，**不入库**（`COLD-OPEN-BENCHMARK.md:386-388`）。
2. **版本化**：每条语料行登记 `corpusVersion`、fixture manifest、seed、SHA-256 checksum；变更即新版本，append-only。
3. **草图语料参考**：`AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md:840-853` 已列“首切片最小语料/方法”（小/中规模、region 边界点数；数值门槛全 TBD）；`AIRR-SKETCH-BLOCKER-RESOLUTION-2026-12-12.md:77` 记“语料/方法已定；数值门槛 — OWNER/CCB DECISION REQUIRED（AP-11）”。该表只作**候选语料形态**，不是 PF-001 的 36 BM 定义或门槛。
4. **36 PT**：当前树不存在定义；不得由本文或 PF-006 模板“发明”为已确认定义。

---

## 3. 运行协议（复用冷开 harness 契约 + 扩展到 36 BM，`proposed`）

### 3.1 复用现行冷开 harness 的硬约束（逐字引用现状）

| 约束 | 内容 | 来源 |
|---|---|---|
| 隔离栈 | 独立 compose project（如 `tkbench-<时间戳>`）；端口移出 live 栈（imodelhub 15400 / webhook-agent 15402 / azurite 11500-11502 / maildev 11080）；webhook-agent 指向不可达 MS | `COLD-OPEN-BENCHMARK.md:118-152` |
| loopback 强制 | `create`/`cleanup` 拒绝非 loopback Hub；拒绝 live 栈端口（5400/5401/5402/5301） | `scripts/bench/lib/args.mjs:201-225`、`:237-250` |
| 资源命名与 HITL | 仅 `bench-` / `bench-cold-open-*` 前缀可删；`--yes` 确认 | `args.mjs:253-263`、`:265-269`；`COLD-OPEN-BENCHMARK.md:298-299` |
| 新进程 | 每个样本一个全新 Node 进程；cold 模式另用全新本地 briefcase 缓存（不清 OS 页缓存/DNS/网络缓存） | `COLD-OPEN-BENCHMARK.md:24-28`、`:64-70`；`scripts/bench/run.mjs:1-13` |
| 正确性门 | 6 条：运行前后 Hub head/target 与 manifest 一致；每个样本 ends at target；head 不变；每样本 `ok:true`；无 fatal blocker | `COLD-OPEN-BENCHMARK.md:74-85` |
| 阻断码（摘录；完整见 `:320-337`） | `NATIVE_RUNTIME_UNAVAILABLE`、`NATIVE_HOST_START_FAILED`（`:325`）、`AUTH_CREDENTIALS_MISSING`、`HUB_*`、`BASELINE_*`、`NATIVE_PREPARE_FAILED`、`PREPARE_TIME_BUDGET_EXCEEDED`、`CHECKPOINT_ARM_UNAVAILABLE`、`BASELINE_CHECKPOINT_MISSING`、`NATIVE_TARGET_MISMATCH`、`FIXTURE_TARGET_MISMATCH`、`RUN_TIME_BUDGET_EXCEEDED`、`SAMPLE_TIMEOUT`/`SAMPLE_NO_RESULT`、`REPORT_INVALID` | `COLD-OPEN-BENCHMARK.md:320-337` |
| 报告 schema | `report.json` schema `bench.cold-open.report.v1`；另出 `report.md`；报告不含口令/令牌/API key/SAS 签名 | `COLD-OPEN-BENCHMARK.md:30-31`、`:301-318`；`scripts/bench/lib/report.mjs:14`、`:207-232` |
| 判定 | 报告 verdict 仅 `pass` / `fail` / `blocked`；`pass` 要求 `correctness.pass` 且无 blockers | `report.mjs:16`、`:44-108`、`:190-192` |
| 模板证据字段 | E2/E3 需 `evidenceId/commitSha/bundleHash/freezeHashes/interfaceVersion/nativeAddonDigest/environment/composeProject/ports/volumes/seed/workers/commands/testIds/redTestIds/logs/trace/runner/signer/result/...` | `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:41-74` |

### 3.2 36 BM 通用运行协议字段（`proposed`）

非冷开类 benchmark（BM-K/S/A/F/M/U/R）当前**没有**已定义的机器可读报告 schema。
任何超出 `bench.cold-open.report.v1` 的新报告 schema/字段一律 `proposed`，落地前须 ADR/架构批准（P0-04），本文不冻结。

每条 BM 运行记录至少绑定：

| 组 | 字段 | 说明 |
|---|---|---|
| 身份 | `runId`、`taskId`、`bmId`、`family`、`corpusVersion`、`fixtureChecksum`、`seed` | 与 §2 登记一致 |
| 模式 | `mode`（cold/warm）、`arm`/`variant`、`requestedSamples`、`completedSamples` | 样本数由协议/门槛批准时定，本文不写数值 |
| 计时 | `metricNames[]`、`unit`、`percentileMethod`、每样本原始值 + 汇总 | 分位法统一见 §3.4 |
| 正确性 | `correctness{pass, failures[]}`、目标身份前后一致性 | 复用冷开正确性门语义 |
| 阻断 | `blockers[]{code,message,blocker}`、稳定阻断码 | 复用/extend §3.1 阻断码词表 |
| 环境 | `environment`（同 §1.2 / `env.mjs:152-173`） | 必须绑定已登记 `machineId` |
| 来源 | `repo{commit,tag,describe,dirty}`、bundle/freeze hash、`interfaceVersion`、`nativeAddonDigest`、`imageDigests` | 见 §4 |
| 证据 | `evidenceId`、`runner`、`signer`（Q1/QA）、`timestamp{start,end}`、`redTestIds`、`limitations[]` | 见模板 `:41-74` |

### 3.3 `validateReport` 与证据 schema 校验

- 现行可机器校验的报告契约是 `scripts/bench/lib/report.mjs:111-194` 的 `validateReport`：校验 `schemaVersion`、`kind`、`verdict`、`config.count ∈ {200,1000}`、`percentileMethod`、`environment`、`fixture`、`samples`、`metrics`、`correctness`、`blockers` 等；`createReport` 在生成时调用（`:44-108`），`renderMarkdown` 在渲染时调用（`:236`）。
- 失败以 `REPORT_INVALID` fail-closed（`COLD-OPEN-BENCHMARK.md:337`）。
- **现状**：仅存在该 schema 的 harness 与单测脚本（`scripts/bench/lib/*.test.mjs` 存在）；**本次未运行任何测试，也无登记在案、通过 `validateReport` 且与当前基线绑定的运行报告**。因此 PF-001 验收点“证据 schema 校验通过”**未执行 / 未达成**。
- 证据记录模板（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md`）是记录模板而非机器 schema；Q-006 证据台账未建立（`phase1-task-registry.json:7029-7051`，`:7042`、`:7045`）。

### 3.4 分位法统一（必须记录）

现行三处分位法不一致，**必须统一并写入报告 `percentileMethod`、不得混用**：

| 位置 | 现行方法 | 来源 |
|---|---|---|
| 冷开 harness | R-7 / 线性插值 `r7-linear-interpolation`（`rank=(n-1)*p/100`） | `scripts/bench/lib/stats.mjs:4-13`、`:17`、`:30-46`；`report.mjs:89-94`、`:128` |
| `perf.spec.ts` | 排序后 `ceil(p/100*n)-1` 序位法 | `luban-cad/apps/web/e2e/perf.spec.ts:82-87` |
| `multibody-perf.spec.ts` | 排序前切掉首样本 + `floor(n*0.95)` 下标 | `luban-cad/apps/web/e2e/multibody-perf.spec.ts:39-42` |

**提议（`proposed`）**：36 BM 统一为 R-7 线性插值并在报告显式记录 `percentileMethod`；任何 UI 探针若要接入 BM-U 证据，须改为同一实现或明确标注不可跨方法比较。统一前，三处数值**不得互相比较**。

### 3.5 执行角色与独立性

- 执行者：Q1 或 Owner 指定的独立 runner；**实现该能力的 Owner 不得自证 E2/E3**（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:24-26`、`:211-219`；`TRUE-STACK-RUNBOOK-2026-12-12.md:17-27`）。
- 签收者：QA/Q1（过程角色）；不替代 Owner/CCB/ARB 签字（`docs/dispatch/2026-12-14/SLOT-Q1.md:42-44`、`:46-50`）。
- 红即红：失败/跳过/阻塞登记 `redTestIds` 与原因（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:29-30`、`:65`）。

---

## 4. 版本 / provenance 绑定

| 绑定项 | 来源/规则 | 现状 |
|---|---|---|
| `commitSha`（40 位）与 `worktreeDirty` | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:51-52`；dirty 工作树不得作为 supported 证据；harness 自动采集 `repo{commit,branch,tag,describe,dirty,statusEntryCount}`（`env.mjs:140-150`；`report.mjs:130-138`） | 未记录 |
| `bundleHash` + bundle `source.commit`/`source.dirty` + RPC `interfaceVersion` | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:53`、`:55` | 未记录 |
| `freezeHashes`（contract / modeling / rpc-validator） | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:54` | 未记录 |
| `nativeAddonDigest`（SHA-256 + interfaceVersion/opCount + 握手） | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:56`；公共仓只写受控区引用，不写私有路径/native 构建证据 | 未记录 |
| 镜像 digest（isolated stack 镜像） | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:57`；不使用 `latest` 漂移镜像 | 未记录 |
| `artifactMode` | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:62` | 未记录 |
| `environment`（OS/arch/Node/CPU/内存/browser/image digests） | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:57`；`env.mjs:152-173` | 未记录 |
| 隔离栈（`composeProject`/`ports`/`volumes`/`seed`/`networkPolicy`） | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:58-60`、`:70-71` | 未记录 |
| `runner`/`signer`/`timestamp` | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:68-69` | 未记录 |

规则：commit / bundle / freeze / native digest / 镜像 digest / 机器 / 语料任何一项漂移 → fail-closed，不进入基线或比较；不得用旧产物冒充当前 commit。

---

## 5. 门槛校准流程（全部 `proposed`，无数值）

| 步骤 | 内容 | 角色 | 产物/状态 |
|---|---|---|---|
| 1. 定义 | 确认 BM/PT 逐项定义、语料规模、机器角色与指标单位 | Owner/架构（定义者）+ Q1（登记） | `proposed` |
| 2. 基线与候选 | 在已登记机器/语料上按 §3 协议由独立 runner 执行，产生候选观测（无观测不得填候选） | 独立 runner + Q1 签收 | `not-executed` |
| 3. 校准提案 | 基于真实候选与样本方差提出门槛草案、允许方差/相对退化策略 | Q1/架构 owner 提案 | `proposed` |
| 4. 审批 | Owner/架构（或 CCB，按治理流程）书面批准目标值与相对退化阈值；相对退化阈值**另行批准**，不随绝对目标自动生效 | Owner/架构/CCB | `pending` |
| 5. 版本化 | 写入带版本的阈值登记（`thresholdVersion`、批准角色、应用范围：machineId/corpusVersion/commit/kind） | Q1 登记 | 未建立 |
| 6. 生效/变更 | 只有已批准且版本化的门槛可作为门；任何修改走新版本 + 重新批准；不得就地改数 | 变更 owner → Owner/架构 | 未建立 |

- 当前全部阈值状态：`TBD-BM`（`phase1-task-registry.json:7`、`:8773`；`phase1-decisions.json:22`）。
- 冷开 Gate 0 目标表 8 项均 `TBD`/open（`COLD-OPEN-BENCHMARK.md:368-382`）。
- 本文不写任何目标值、容忍带、相对退化比例或样本数。

---

## 6. blocked 与重开条件

**当前状态**：`listed-blocked`（`phase1-task-registry.json:8770`）。阻塞原因：
- 依赖 P-16/P-12 源文件不在当前树，门槛/语料输入未在当前树可核对；
- X-009 `listed-blocked`（Q-005/Q-007 未实现、独立 runner/真栈未排期：`:6874`、`:6877`、`:7018`、`:7066`）；
- 基准机/语料/36 BM/36 PT 定义均未登记；无 Owner/架构批准；无独立 runner 执行。

**重开条件（全部满足才可解除，缺一仍 `listed-blocked`）**：
1. Owner/ARB 确认 36 BM、36 PT 与语料 v0 的逐项定义/ID（尤其 BM-F/M/A 11 项与 36 PT）。
2. 基准机登记（§1）至少覆盖所需角色且字段完整。
3. 语料 v0（§2）版本化，含 fixture/seed/checksum，且不入库真实 fixture 字节。
4. 运行协议（§3）与任何新报告 schema 经评审/ADR（P0-04）并批准；分位法统一。
5. 独立 runner/真栈资源排期，Q1 或独立 runner 执行并签收（X-009 相关解除）。
6. 门槛校准流程（§5）获 Owner/架构批准并版本化。
7. 所有证据满足 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` 与 `TRUE-STACK-RUNBOOK-2026-12-12.md` 要求。

---

## 7. 不宣称

- 不宣称基准机已登记、语料 v0 已建立或任何 36 BM/36 PT 已有定义/候选值。
- 不宣称运行协议已验证/可复现；未执行任何 benchmark/测试。
- 不宣称证据 schema 校验通过（无运行报告通过 `validateReport`）。
- 不宣称门槛校准流程获批准、任何阈值已定或 P-16 已批准。
- 不写任何性能/基准数值、p50/p95、PASS/通过计数。
- 不引用本机临时输出（含未跟踪的 `bench-out/`）的任何数值；不改 scripts/COLD-OPEN-BENCHMARK/模板等既有文件。
- 不宣称任何 Gate/Stage/Release 变化或能力 `supported`/`full`。

---

## 8. 关联任务与验收对照（PF-001）

| 验收点（`phase1-task-registry.json:8768`） | 本文对应 | 结论 |
|---|---|---|
| 基准机登记完整 | §1 模板（字段 + 占位表，值 `not-recorded`/`not-registered`） | 模板已定义；**未登记/未达成** |
| 语料 v0 版本化 | §2 家族映射 + 36 行模板 + 规则 | 模板已定义；**语料未建/未版本化**；36 算术 10+8+11+4+3=36 |
| 运行协议可复现 | §3 复用冷开 harness + 36 BM 扩展字段 + 分位法统一 + §4 provenance | 协议草案 `proposed`；**未执行** |
| 证据 schema 校验通过 | §3.3 `validateReport` / `REPORT_INVALID` | 现有 schema 存在；**无登记报告通过校验（未执行）** |
| 门槛校准流程获 Owner/架构批准 | §5 流程（全部 `proposed`） | 流程草案；**无批准**；全部 `TBD-BM` |
| 不填性能数值 | 全文（无任何性能/基准数值） | 满足：无数值 |
| 36 BM/36 PT 全 `TBD-BM`（notes `:8773`） | §2.1/§2.2、§2.3；PF-006 模板 | 保持 `TBD-BM`/`not-registered` |

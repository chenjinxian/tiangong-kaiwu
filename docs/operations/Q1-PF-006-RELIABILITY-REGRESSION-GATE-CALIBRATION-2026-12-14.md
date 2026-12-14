# Q1-PF-006：可靠性与回归门校准（BM-R、36 PT，模板，未实测）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0 模板/规则）；registry `listed-blocked`；**非实测 / 非证据 / 非签收 / 非批准 / 非发布**
> **关联 taskId**：PF-006（`docs/superpowers/specs/phase1-task-registry.json:8877-8899`）
> **证据等级**：E1+E2、E2+E3；Q1 签收（目标）；**未执行**

本文件定义 36 PT 与 3 个 BM-R 的登记模板、门校准状态机、证据要求与既有红测试引用登记。
**不填任何候选值/门槛数值，不宣称 3/3、36/36 有候选值、Owner/架构已批准或 RED/BLOCKED=0。**

---

## 0. 验收、依赖与 blocked 状态

| 事实 | 值/口径 | 来源 |
|---|---|---|
| PF-006 标题 | 可靠性与回归门校准（BM-R、36 PT） | `phase1-task-registry.json:8878` |
| 依赖 | PF-002..PF-005、P-16 §3/§5、X-009 | `phase1-task-registry.json:8887` |
| 验收原文 | 3/3 可靠性 benchmark；36/36 PT 有候选值或显式 BLOCKED；Owner/架构批准并版本化；相对退化阈值另行批准；RED/BLOCKED 显式；无伪造数字 | `phase1-task-registry.json:8888` |
| 证据等级 | E1+E2、E2+E3；Q1 签收 | `phase1-task-registry.json:8889` |
| 状态 | `listed-blocked` | `phase1-task-registry.json:8890` |
| gate | G2/G4/G6/G7（源 §7.4）；与 `10-ARCHITECTURE-HARDENING-PLAN.md` 的 G0–G5 不同命名体系，不得混用 | `phase1-task-registry.json:8891` |
| notes | 未实测；36 PT 全 `TBD-BM`；不伪造 | `phase1-task-registry.json:8893` |
| 上游 PF 状态 | PF-002 `listed-blocked`（`:8794`，notes `:8797` 未实测/`TBD-BM`）；PF-003 `listed-blocked`（`:8818`，`:8821`）；PF-004 `listed-blocked`（`:8842`，`:8845`）；PF-005 `listed-blocked`（`:8866`，`:8869`） | `phase1-task-registry.json:8794-8869` |
| X-009 | `listed-blocked`；Q-005/Q-007 未实现、独立 runner/真栈未排期；实现 Owner 不能自证 | `phase1-task-registry.json:6874`、`:6877` |
| 全局 PERF | `PERF 全 TBD-BM` | `phase1-task-registry.json:7`；`phase1-decisions.json:22` |
| PF-004 口径 | `listed-blocked`、`TBD-BM`、未实测 | `docs/architecture/A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md:114` |
| 冷开 Gate 0 目标 | 全部 `TBD`/open；harness 不编码阈值 | `docs/operations/COLD-OPEN-BENCHMARK.md:368-382` |
| 冷开阻断码 | 稳定词表（含 `CHECKPOINT_ARM_UNAVAILABLE`、`REPORT_INVALID` 等） | `COLD-OPEN-BENCHMARK.md:320-337` |
| 报告判定 | verdict `pass`/`fail`/`blocked`；`pass` 需 `correctness.pass` 且无 blockers；schema 校验 `validateReport` | `scripts/bench/lib/report.mjs:16`、`:68-76`、`:111-194` |
| 红即红 | 失败/跳过/阻塞登记 `redTestIds` 与原因；不得 skip/重跑/放宽断言 | `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:29-30`、`:65`、`:204` |
| 未设门槛前 | 只记录、不宣称达标；known-red 显式 | `docs/architecture/AIRR-EVALUATOR-2026-12-12.md:275-278`、`:296-298`、`:311` |
| M12 质量与证据 | Golden loops、证据 schema、CI/负例/known-red、失败显式；`covered/partial` 不升级 `full` | `docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md:531-547` |

**当前结论（事实）**：3 个 BM-R 与 36 个 PT 的逐项定义/ID 不在当前树；无任何候选值（全 `TBD-BM`）；无 Owner/架构批准；相对退化阈值未批准；PF-002..PF-005 与 X-009 均 `listed-blocked`。

---

## 1. 36 PT 登记模板（`PROPOSED-V0`，全 `BLOCKED`/`TBD-BM`）

> **ID 声明**：当前树不存在 `PT-01..PT-36` 的原始定义或映射。下表的 `PT-01..PT-36` 是**占位候选 ID**（`candidate-id`，待 Owner/ARB 确认），**不得**当作原定义或已确认登记。**不得假定 PT 与 BM 一一对应。**

字段约定：`关联 BM` = 待 Owner/ARB 确认；`指标` = 待定义（`TBD-BM`）；`候选值` = `TBD-BM`；`状态` = `BLOCKED`（原因：无定义/无基准机语料/未实测）；`基准机/语料版本` = `not-registered`/`not-registered`；`批准` = `none`；`版本` = `proposed-v0`。

| PT id（占位） | 关联 BM | 指标 | 候选值 | 状态 | 基准机 / 语料版本 | 批准 | 版本 |
|---|---|---|---|---|---|---|---|
| PT-01 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-02 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-03 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-04 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-05 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-06 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-07 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-08 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-09 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-10 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-11 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-12 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-13 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-14 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-15 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-16 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-17 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-18 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-19 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-20 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-21 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-22 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-23 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-24 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-25 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-26 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-27 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-28 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-29 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-30 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-31 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-32 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-33 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-34 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-35 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |
| PT-36 | `TBD`（待确认） | `TBD-BM` | `TBD-BM` | `BLOCKED`（无定义/未实测） | `not-registered` / `not-registered` | `none` | `proposed-v0` |

> 说明：本表为**模板层**的 36 行显式 `BLOCKED` 占位；PT 逐项定义/关联 BM/指标仍待 Owner/ARB 确认，**不视为验收“36/36 PT 有候选值或显式 BLOCKED”已达成**。任何后续候选值必须来自真实执行并经 Q1 签收，不得编造。

---

## 2. 3/3 BM-R 登记模板（`candidate/pending-owner-confirm`）

| 候选 id | 候选范围（待确认） | 候选指标（待确认） | 候选值 | 门槛 | 基准机/语料 | 批准 | 状态 |
|---|---|---|---|---|---|---|---|
| BM-R01 | `TBD`（待 Owner/ARB 确认；范围/场景当前树未定义） | `TBD-BM`（候选方向：失败恢复/可靠性，待确认） | `TBD-BM` | `TBD-BM` | `not-registered` / `not-registered` | `none` | `BLOCKED`（`candidate/pending-owner-confirm`） |
| BM-R02 | `TBD`（待 Owner/ARB 确认） | `TBD-BM`（待确认） | `TBD-BM` | `TBD-BM` | `not-registered` / `not-registered` | `none` | `BLOCKED`（`candidate/pending-owner-confirm`） |
| BM-R03 | `TBD`（待 Owner/ARB 确认） | `TBD-BM`（待确认） | `TBD-BM` | `TBD-BM` | `not-registered` / `not-registered` | `none` | `BLOCKED`（`candidate/pending-owner-confirm`） |

- registry 仅给出标题“可靠性与回归门校准（BM-R、36 PT）”与验收“3/3 可靠性 benchmark”（`phase1-task-registry.json:8878`、`:8888`），未定义 BM-R01..R03 的逐项语义。
- 3 项候选登记为 `BLOCKED`；**未实测、未达标、未批准**。

---

## 3. 门校准定义（`proposed`，无数值）

### 3.1 状态机（PT/BM-R 门槛行）

```
TBD-BM ──(真实运行 + Q1 签收)──▶ proposed（候选值提案） ──(Owner/架构书面批准 + 版本化)──▶ 生效
   ▲                                                                                     │
   └────────── 无执行/无证据/依赖 blocked ◀── BLOCKED / blocked-evidence ◀───────────────┘
```

| 状态/阶段 | 含义 | 允许写入的字段 | 备注 |
|---|---|---|---|
| `TBD-BM` | 无目标值/无候选值 | 指标名（可 `TBD-BM`） | 当前 36 PT 全在此 |
| `proposed` | 候选值来自真实执行且有 Q1 签收证据 | 候选值 + evidenceId | 仍不具门效力 |
| `pending-decision` | 候选已提交，待 Owner/架构批准并版本化 | 候选值 + 审批单引用 | 不写“已批准” |
| `BLOCKED` / `blocked-evidence` | 依赖/定义/环境阻塞；显式列原因 | 原因 + `redTestIds` | 不得用 `TBD-BM` 掩盖阻塞 |
| 生效门槛 | 仅经 Owner/架构书面批准并写入带版本的门槛登记 | `thresholdVersion` + 批准角色 + 范围绑定 | 本文不建立任何生效门槛 |

规则：
1. **无数字不得填**：没有真实执行与签收不得写候选值；缺省写 `TBD-BM` 或 `BLOCKED`。
2. **相对退化阈值另行批准**：绝对目标与相对退化阈值是两条独立审批，不随之一并生效（`phase1-task-registry.json:8888`）。
3. **RED/BLOCKED 显式**：失败/跳过/阻塞必须登记 `redTestIds` 与原因；不得隐藏或用 skip 变绿（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:29-30`、`:65`、`:204`）。
4. **版本化**：任何门槛/候选修订 append-only，旧版本保留；不得就地改数。
5. **不伪造**：`phase1-task-registry.json:8893`“不伪造”；`COLD-OPEN-BENCHMARK.md:441`“no fake latency emitted”同类纪律（`:361-362` 为另一句“reported unsupported rather than fabricated”）。

### 3.2 当前状态

- 36 PT：全 `TBD-BM` + `BLOCKED` 占位（§1）。
- BM-R01..R03：全 `BLOCKED` 候选占位（§2）。
- 候选值：0 项实测；批准：`none`；生效门槛：无。
- 相对退化阈值：未定义、未批准。

---

## 4. 证据要求

| 要求 | 内容 | 来源 |
|---|---|---|
| 等级 | E1+E2、E2+E3（按任务）；Q1 签收 | `phase1-task-registry.json:8889` |
| 独立性 | Q1 或独立 runner 执行；实现 Owner 不得自证 E2/E3 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:24-26`、`:211-222` |
| 必填字段 | `evidenceId/level/taskId/capabilityId/claim/commitSha/worktreeDirty/bundleHash/freezeHashes/interfaceVersion/nativeAddonDigest/environment/composeProject/ports/volumes/seed/workers/commands/testIds/redTestIds/logs/screenshots/trace/result/timestamp/runner/signer/isolation/networkPolicy/publicPrivate/limitations/reproduce` | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:41-74` |
| 绑定 PF-001 | 基准机（`machineId`）、语料版本/checksum/seed；commit（40 位）、bundle/freeze、native digest、镜像 digest | `Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md` §1/§2/§4；`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:51-62` |
| 隔离 | 独立 compose project/端口/卷/seed；`workers=1`、`retries=0`、`fullyParallel=false` | `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md:17-27`、`:68-70` |
| 报告契约 | 冷开类报告须通过 `validateReport`；`fail`/`blocked` 显式；`REPORT_INVALID` fail-closed | `scripts/bench/lib/report.mjs:111-194`；`COLD-OPEN-BENCHMARK.md:320-337` |
| 红测试 | `redTestIds` 必填（无则 `none`）；FAIL/BLOCKED 附原因/错误码/日志 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:65`、`:204` |
| 公共/私有边界 | 公共仓只写脱敏/类别/受控区引用；不写私有路径/native 构建证据/密钥/客户数据 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:225-237` |

---

## 5. 红测试登记（只登记既有 known-red，不宣称修复）

### 5.1 规则

- 规则：`redTestIds` 必填且不得留空；记录测试 ID/失败/跳过/阻塞与原因；不得改断言/重跑至绿/隐藏（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:29-30`、`:65`、`:204`）。
- 下表只是从既有文档逐字汇集的**既有 known-red 事实**；**QN-008/PF-006 不修复、不清零**，状态保持 `open`。修复由对应 owner 另行完成并产生新证据。

### 5.2 既有 known-red 引用表（状态 `open`）

| # | 既有 known-red | 来源（文件:行） | 状态 | 备注 |
|---|---|---|---|---|
| 1 | `scripts/feature-manifest/feature-manifest.test.mjs` 6/39 fail（anchor/golden/21-22 漂移） | `docs/architecture/AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1039-1051`（`:1043`）；`docs/dispatch/2026-12-14/README.md:45` | `open` | 已登记 R1-4 known-red，未修复 |
| 2 | manifest `paramsSchema` 是 shadow，字段名与真实 `FeatureParams` 不符 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1044` | `open` | 重大 known-red；禁止逐字迁移为可执行 wire schema |
| 3 | `golden-vectors.json` 与 artifact 不一致 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1045` | `open` | 有意更新 golden 并评审 |
| 4 | `verify-feature-platform-consistency` 2 warnings | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1046` | `open` | 不伪造证据 |
| 5 | `FeatureFormModel` 无消费者 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1047` | `open` | R3 才消费 |
| 6 | `feature-executor.ts` 仍从 barrel 导出 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1048`；`docs/architecture/AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:972` | `open` | R1-2 处理 |
| 7 | shared lint 8 个既有错误 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1049`；`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:976` | `open` | 既有债务；不得新增 |
| 8 | 旧文档 `.bim` fixture 缺口 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1050`；`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:977` | `open` | R1-3/R1-5；不宣称完整回归 |
| 9 | 1.96 工作树 train 未冻结 / 1.95 预览候选 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1051`；`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:978` | `open` | 不得当工业冻结/生产发布 |
| 10 | `HistoryRowV192`/`HistoryPortV192` 等重复形状 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:971` | `open` | R1-2 实现后移除 |
| 11 | `getHistoryTree` default-off、web 仅诊断 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:973` | `open` | R2/R3 才切产品 |
| 12 | `getFeatureTree` 仍是产品树且决定只读 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:974` | `open` | R3/2.0 才替换 |
| 13 | native `Undo`/`Redo` 仍是产品 undo | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:975` | `open` | R2/R3 才统一 |
| 14 | 纯 Bottom 视图面拾取回退可能解析到平行顶面（KI-2026-12-13-01） | `docs/evidence/KNOWN-ISSUES-2026-12-13.md:7-20` | `open`（产品未修） | test-only 规避不等于产品修复 |
| 15 | AIRR-EVALUATOR 登记的 known-red（服务端 insert undo、R2 shadow、1.92 V2 真栈等） | `docs/architecture/AIRR-EVALUATOR-2026-12-12.md:296-298` | `open` | 显式登记；不得静默 skip |

> 注：`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:980-981` 记录冻结矩阵 1.95 行的 C-1/C-2 状态冲突已于 2026-12-14 由 A0 更正，不再列为当前 known-red。本表不新增/不裁定任何红测试状态。

---

## 6. 重开条件

**当前状态**：`listed-blocked`（`phase1-task-registry.json:8890`）。**重开（可执行）须全部满足**：
1. PF-002..PF-005 产生经 Q1 签收的真实证据（解除 `listed-blocked`：`:8794`、`:8818`、`:8842`、`:8866`）。
2. PF-001 基准机/语料 v0 已登记并可绑定（见 PF-001 文档重开条件）。
3. X-009/Q-005/Q-007 相关独立 runner/真栈资源排期已落实（`:6874`、`:6877`、`:7018`、`:7066`）。
4. Owner/ARB 确认 36 PT 与 BM-R01..R03 的逐项定义/ID/关联。
5. 候选值来自真实执行 + Q1 签收；RED/BLOCKED 显式并登记 `redTestIds`。
6. Owner/架构书面批准并版本化阈值；相对退化阈值另行批准。
7. 任何新报告 schema/字段已有 ADR/批准（P0-04）。

---

## 7. 不宣称

- 不宣称 3/3 可靠性 benchmark 达标、36/36 PT 有候选值、任何候选值/门槛已定。
- 不宣称 Owner/架构已批准或已版本化；不宣称相对退化阈值已定义/批准。
- 不宣称 RED/BLOCKED=0、红测试已修复/清零；不伪造任何数字。
- 不宣称任何测试/真栈已执行、任何 PASS、任何 Gate/Stage/Release 变化或能力 `supported`/`full`。
- 不引用本机未跟踪输出数值；不修改既有脚本/模板/探针。

---

## 8. 关联任务与验收对照（PF-006）

| 验收点（`phase1-task-registry.json:8888`） | 本文对应 | 结论 |
|---|---|---|
| 3/3 可靠性 benchmark | §2 BM-R01..R03 候选登记（全 `BLOCKED`） | 候选模板已备；**0 项实测/未达成** |
| 36/36 PT 有候选值或显式 BLOCKED | §1 36 行模板（全占位 `BLOCKED`/`TBD-BM`） | 模板层显式 `BLOCKED` 占位；**定义待确认、未实测，不视为达成** |
| Owner/架构批准并版本化 | §3 状态机（`proposed`） | **无批准、无版本化门槛** |
| 相对退化阈值另行批准 | §3.1 规则 2 | 未定义/未批准 |
| RED/BLOCKED 显式 | §3.1 规则 3；§5 红测试引用表 | 规则与既有 open 登记已列；无清零宣称 |
| 无伪造数字 | 全文无数值；§3.1 规则 1/5 | 满足：无非实测数值 |

# S4f 决策包（2026-12-12）

> **状态：Owner 2026-12-13 已对四项各选 A（记录见 §5）；CCB/ARB、release、QA 决策仍待。**
> **Owner 选择不是 CCB/ARB 批准，也不是实现授权。**
> 对应 AIRR：`AIRR-FT08-S4F-PRODUCTIZATION-2026-12-12.md`。
> 目标是把 S4f 的四个阻塞决策摆到台面；当前代码事实与记录如下。

## 1. D-A13 欠约束可消费策略

**当前实现（保守）**：shared 校验拒绝 `underConstrained + outputEligible=true`
（`sketch-ir.ts:8305-8332`）；backend output gate 只允许 eligible
（`SketchOutputGate.ts:199-203`）；consumer 拒绝 under-constrained
（`SketchOutputConsumption.ts:156-174`）；web fail-closed（`FeatureDialog.tsx:3053-3059`）。
E3 负例已断言该行为与零写。

**目标策略（Proposed；S4f 经 Owner 2026-12-13 选择 defer，目标策略另立 ADR/CCB）**：
under-constrained 可生成/消费区域并给 DOF 警告；strict 可选；failed/overConstrained 永不可消费
（TECHNICAL-ARCHITECTURE:285、FEATURE-TREE-ARCHITECTURE:440、ADR-FT-04:84；状态 Proposed，
ARB/CCB 未签）。

| 选项 | 形态 | 影响 | 评价 |
|---|---|---|---|
| **A（Owner 2026-12-13 选，用于 S4f）** | 保持保守 fail-closed；记录 S4f 对目标策略的 deferral | 无代码/契约变化；与通过 E3 一致 | 最小风险；目标策略另立 ADR/CCB |
| B | additive 策略字段/消费开关（document/feature 级），consumer/web 按策略警告 | shared additive + 版本/CCB + backend/web + E2/E3 | 若 Owner 必须在 S4f 前达目标，选 B；不得重定义已有字段 |
| C | 重定义 `outputEligible` 允许欠约束 | 语义变更、持久记录/下游兼容风险 | **拒绝** |
| D | 仅 UI 警告、仍不可消费 | web-only | 非 D-A13 决策，只是 UX |

**Owner 决定（2026-12-13，选项 A）**：S4f 保持保守 fail-closed；under-constrained 继续不可
消费；记录目标策略 deferral，无代码/契约变化；目标策略（under-constrained 可消费）需另立
ADR 并经 CCB。CCB/ARB 尚未签；S4f 发布记录仍须写“D-A13 target deferred”，并保留后续 ADR
入口。

## 2. D-A14 / DQ-03 / P-09：output enforce 与 undo group 同批

**事实**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 默认 off；on + output enforce 时设计+输出为一个
多事务用户 undo 单元（`SketchOutputUndoGroup.ts:28-32,66-71`；`FeatureRpcImpl.ts:1428-1430`）。
E2/E3 测试 profile 已开启；E3 create/extrude 仅证 extrude undo；2026-12-12 source-mode mirror 正例已证一次 undo 同时移除 Mirror relation 与输出区域（regions 2→1）；candidate artifact-layout (local, non-release) full mirror 正例+负例已复现分组 undo；release artifact-mode 分组 undo E3 仍未完成。

| 选项 | 形态 | 评价 |
|---|---|---|
| **A（Owner 2026-12-13 选）** | `OUTPUT_MODE=enforce` + `OUTPUT_UNDO_GROUP=on` 同批；发布门要求一条通过的分组 undo E3 | 符合一次操作一次 undo |
| B | output enforce、undo group off | 两次 undo；需 Owner/ARB 书面接受，发布记录限制 |
| C | output off | 非产品化 |

**Owner 决定（2026-12-13，选项 A）**：`SKETCH_V2_OUTPUT_MODE=enforce` +
`SKETCH_V2_OUTPUT_UNDO_GROUP=on` 同批，不独立翻转；发布门要求一条通过的分组 undo E3。
candidate artifact-layout (local, non-release) full mirror 正例已复现分组 undo；release
artifact-mode 分组 undo E3 仍待 QA。CCB/release profile 冻结未完成。

## 3. `outputState` receipt

**事实**：设计先提交、输出第二内部事务；输出失败不影响设计，诊断只内部
（`FeatureRpcImpl.ts:1417-1431`）。**初始事实（2026-12-12）**：公开
`SketchEditSuccessV2` 无 `outputState`；**2026-12-13 shared 工作树已追加 additive
`outputState`（Feature RPC 1.93.0 + 严格 parser/测试），backend 回传与 web 消费仍未实现。**
目标要求见 AIRR-S4:163 与 FEATURE-TREE-ARCHITECTURE:474,680。

| 选项 | 形态 | 影响 | 评价 |
|---|---|---|---|
| **A（Owner 2026-12-13 选）** | additive `outputState`（produced/failed/disabled + stable reason）到 edit receipt | shared additive + 版本/CCB + backend/web + E2/E3 | 满足目标；release 前需排期 |
| **B** | 不改契约；web 每次编辑后 `getSketchV2Output` 重读并 fail-closed/警告 | 无契约变更 | 低成本；但仍是目标偏差，需书面接受 |

**Owner 决定（2026-12-13，选项 A）**：采用 additive receipt `outputState`
（produced/failed/disabled + stable reason）。**shared 契约实现已开始（2026-12-13
工作树）**：Feature RPC **1.93.0** additive 类型/字段 + `v2-fields.ts` 严格 parser
（接入 `applySketchEdit`/`createSketchV2` 结果 parser），shared build/全量测试 PASS；
CCB-20261213-001 受理/未签。**backend 回传与 web 消费未实现，配对发布/真栈证据未执行；
S4F-06 未完成，不得宣称端到端已实现。**

## 4. `SKETCH_V2_RELATIONS` 产品 profile

**事实**：S3 §8 的 11 gates 不含 `SKETCH_V2_RELATIONS`；web 产品路由硬编码 relations enforce；
mirror E3 需要后端 `SKETCH_V2_RELATIONS=on`（`scripts/e2e-sketch-v2-mirror-relation.ps1:18-31`；其 gate 列表也缺 `SKETCH_V2_DELETE`/`DIMENSION_EXPRESSION`），证明该测试 profile ≠产品 profile。

| 选项 | 形态 | 影响 | 评价 |
|---|---|---|---|
| **A（Owner 2026-12-13 选）** | 纳入产品 profile，要求 mirror E3 通过 | backend gate+profile；mirror 证据 | 与 web 行为一致；需修 mirror harness |
| **B** | 显式排除，web 关系路径 fail-closed | web gate/UX；无需 mirror | 若 S4f 不承诺 relations |

**Owner 决定（2026-12-13，选项 A）**：`SKETCH_V2_RELATIONS` 纳入产品 profile，要求 mirror
E2/E3。candidate artifact-layout (local, non-release) full mirror 正例+负例已通过；**release
artifact-mode、profile 冻结与 CCB 仍待，产品 profile 尚未冻结**。不得 web 宣称可用而 backend
gate 未开。

## 5. 决策记录（Owner 2026-12-13；CCB/ARB 待签）

| 决策 | 建议 | Owner | CCB/ARB | 日期 | 结论 |
|---|---|---|---|---|---|
| D-A13 | A（S4f 保守；deferral 记录） | A（2026-12-13） | 待 | 2026-12-13 | Owner 选 A；CCB/ARB 待 |
| D-A14/DQ-03 | A（同批 + 分组 undo E3 门） | A（2026-12-13） | 待 | 2026-12-13 | Owner 选 A；CCB/release profile 待 |
| outputState | A（additive receipt） | A（2026-12-13） | 待 | 2026-12-13 | Owner 选 A；shared 契约实现已开始（1.93.0 + parser，工作树），backend/web 未实现；CCB/配对未完成 |
| relations profile | A（纳入） | A（2026-12-13） | 待 | 2026-12-13 | Owner 选 A；profile 未冻结，release artifact-mode/E2/E3 与 CCB 待 |

> Owner 选择仅为 Owner 决策，不是 CCB/ARB 签字，不是实现授权。CCB/ARB 列保持待签；
> outputState 仅 shared 契约实现已开始（backend/web 未实现）、relations profile 未冻结前
> 不得宣称已落地。S4f release 前四项仍须完成 CCB/ARB/release 门。

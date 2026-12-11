# Parity 能力与示例对齐程序（公共索引）

> 现行计划：[`docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](../architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)
> 与 [`phase1-parity-matrix.json`](./phase1-parity-matrix.json)（145 行）。
> 历史主线（superseded）：[`2026-11-19-onshape-full-parity.md`](../superpowers/plans/2026-11-19-onshape-full-parity.md)。
>
> 本目录只放**脱敏、可公开**的对齐状态与判定规则。原始 live 证据、逐示例
> oracle、原始内核错误码与私有仓路径一律留在私有仓（`onshape-parity-data`、
> `imodel-native`、`luban-backend`）。

## 1. 三份单一事实源

| 事实源 | 位置 | 作用 |
|---|---|---|
| 能力账本 | `docs/parity/capability-ledger.json`（生成） / `CAPABILITY-LEDGER.md`（可读视图） | 每个工具/约束/特征族/参数分支的唯一状态 |
| ACIS 暴露面 | 公共：`docs/parity/KERNEL-BOUNDARIES.md`；私有：imodel-native 探针矩阵 | 内核能力/许可/边界结论，驱动 blocked 判定 |
| 示例三态 registry | 私有 `onshape-parity-data/manifest/tri-state-registry.json`；公共只由 strict 生成 catalog | 1,685 个 API Part Studio 的严格/近似/阻塞状态 |

状态词与容差以 [`STATUS-DEFINITIONS.md`](./STATUS-DEFINITIONS.md) 为准。

## 2. 目录内容

| 文件 | 说明 |
|---|---|
| [`STATUS-DEFINITIONS.md`](./STATUS-DEFINITIONS.md) | `full/partial/gated/blocked-*/excluded` 与 `strict/approx/blocked` 的判定、容差、升降级与 fail-closed 不变量 |
| [`capability-ledger.json`](./capability-ledger.json) | 能力账本（机器可读，生成产物） |
| [`CAPABILITY-LEDGER.md`](./CAPABILITY-LEDGER.md) | 能力账本（可读视图，生成产物） |
| [`phase1-parity-matrix.json`](./phase1-parity-matrix.json) | **Phase 1 Onshape 1:1 规划矩阵（生成产物；不是能力账本）**：145 行（21 草图创建/10 编辑/18 约束/10 尺寸/11 诊断/53 特征/12 树/10 UI 框架）；每行含 Onshape 基准、XJ 现状、FreeCAD 参考度、结构前置、证据等级、P1A/P1B/P2 阶段与 `onshapeEvidence` 状态；Owner 2026-12-08 选 A（两环 Phase 1），Onshape 1:1 为规范，FreeCAD 仅实现参考 |
| [`ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`](./ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md) | **Onshape 1:1 证据采集计划**：规范源优先级（live > Help > 示例 > FreeCAD 参考）、证据类型/状态/ID/脱敏指针、逐家族采集要求、复核与 JSON 更新流程、公私边界与 blocked-evidence |
| [`ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`](./ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md) | **W0-A 草图证据 Checklist（生成物）**：70 行（21 创建/10 编辑/18 约束/10 尺寸/11 诊断），逐行带 Onshape 基准、XJ 现状、FreeCAD 参考、采集重点、证据状态/指针/类型；首批优先 conic/text/normal/curvature/flow/accept-as-driven/drag 等 FreeCAD 无等价项；状态由矩阵 JSON 生成，更新 JSON 后重跑 |
| [`ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`](./ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md) | **W0-B 特征证据 Checklist（生成物）**：53 行（F-1..F-17；基础造体/Blend/壁孔螺纹/Pattern/直接编辑/构造/参数化复用/曲面曲线/钣金框架/MBD/配置等），逐行 Onshape 基准/XJ 现状/FreeCAD 参考/阶段/采集重点/证据状态/指针/类型；首批优先 Thicken/Enclose/Face Blend/Body Draft/Rib/Thread/Curve Pattern/Wrap/Derived/曲面/钣金/MBD/Configurations；状态由矩阵 JSON 生成 |
| [`ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`](./ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md) | **W0 证据执行队列（生成物）**：从矩阵筛出未 accepted 行，按 W0-A 草图/W0-B P1A 特征/W0-C 树-UI/P1B 分组，列出必采 OS-* 类型与建议下一个证据 ID；P2/X out-of-scope 单列、不采集；不创建证据 |
| [`ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md`](./ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md) | **W0 live 证据执行 Runbook**：角色/前置/单行脚本/证据记录/复核/accepted/blocked/superseded/批次节奏；实际采集需 live 访问与私有通道；公共仓只留脱敏状态 |
| [`onshape-evidence-record.schema.json`](./onshape-evidence-record.schema.json) | **私有证据记录 schema（公开、无路径）**：evidenceId/rowId/status/types/capturedAt/capturedBy/environment/privateArtifactRef/summary/reviewed/blocked/superseded；约束无 URL/绝对路径/token/邮箱 |
| [`AIRR-COVERAGE-2026-12-08.md`](./AIRR-COVERAGE-2026-12-08.md) | **AIRR 规划覆盖矩阵（生成物；非批准/非证据）**：145/145 行有 Draft AIRR、未覆盖 0；证据状态 `reviewed=5 / not-collected=140 / accepted=0`；按行列出覆盖 AIRR 与证据状态；机器可读 `airr-coverage.json`；覆盖不等于批准/实现/full |
| [`ONSHAPE-1TO1-W0A-SESSION-1-WORKSHEET-2026-12-08.md`](./ONSHAPE-1TO1-W0A-SESSION-1-WORKSHEET-2026-12-08.md) | **W0-A Session 1 worksheet（非证据）**：Conic/Text/Normal/Curvature/Flow 5 行；逐行入口/默认/选择/行为/失败/undo/几何 oracle；私有证据/复核/JSON 更新收尾 |
| [`ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`](./ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md) | **W0-A Session 1 结果（reviewed only；非 accepted）**：5 行 Owner-reviewed（C13/C20/K10/K14/K15）；Conic rho 0.5/0.3/0.7、Text 默认 Open Sans/250/多字体/Bold-Italic/表达式字面、Normal/Curvature/Flow 人工应用+glyph；仍缺 error/undo/invalid/exact font/expression 求值；原始证据私有通道；accepted=0 |
| [`PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`](./PHASE-1-EXECUTION-BACKLOG-2026-12-08.md) | **Phase 1 执行 backlog（生成物；非批准/非证据）**：437 任务（35 AIRR/5 ADR/59 enabler/145 matrix-row/145 evidence-row/17 内核许可/10 测试/7 发布/14 carry-over）；按 kind/波次/状态分组；无 done/approved；`scripts/parity/build-phase1-execution-backlog.mjs` 生成、`verify-phase1-execution-backlog.mjs` 校验 |
| [`phase1-execution-backlog.json`](./phase1-execution-backlog.json) | **机器可读执行 backlog（生成物）**：每任务 id/kind/title/source/phase/wave/status/blockedBy/gate/ownerType/notes；矩阵 145/145、证据 145/145、AIRR 35、ADR 5；任务状态单一事实源 |
| [`ONSHAPE-1TO1-W0A-SESSION-1-GAP-CAPTURE-2026-12-08.md`](./ONSHAPE-1TO1-W0A-SESSION-1-GAP-CAPTURE-2026-12-08.md) | **W0-A Session 1 缺口补采脚本（人工；非证据）**：K10/K14/K15 error/undo/conflict、C13 invalid/high rho/degenerate、C20 exact font/expression/failure；逐项步骤/选择/观察/截图 DOM trace/失败判据；不自动 accepted |
| [`ONSHAPE-1TO1-W0A-SESSION-PLAN-2026-12-08.md`](./ONSHAPE-1TO1-W0A-SESSION-PLAN-2026-12-08.md) | **W0-A 剩余 64 行会话计划（Proposed；非证据）**：7 会话 S2–S8；逐行工具/OS-* 类型/步骤/边界/几何 oracle/私有包/复核；5 reviewed 缺口另文；新增 `SK-K18` 1 行待并入 S5/S6 或新会话 |
| [`ONSHAPE-1TO1-W0B-P1A-SESSION-PLAN-2026-12-08.md`](./ONSHAPE-1TO1-W0B-P1A-SESSION-PLAN-2026-12-08.md) | **W0-B P1A 34 行会话计划（Proposed；非证据）**：5 会话 B1–B5；特征族主路径+失败/边界+质量 oracle；P1B 17 行/P2 2 行排除 |
| [`ONSHAPE-1TO1-W0C-TREE-UI-SESSION-PLAN-2026-12-08.md`](./ONSHAPE-1TO1-W0C-TREE-UI-SESSION-PLAN-2026-12-08.md) | **W0-C 22 行树/UI 会话计划（Proposed；非证据）**：4 会话 C1–C4；树 insert/delete/reorder/rollback/suppress/Final/undo、Ribbon/对话框/选择/预览/HITL/i18n |
| [`KERNEL-BOUNDARIES.md`](./KERNEL-BOUNDARIES.md) | 内核边界与许可结论（脱敏） |
| [`public-catalog-downgrade-20261119.md`](./public-catalog-downgrade-20261119.md) | 旧 22 条公共 strict 的重审/降级清单（2026-11-19） |
| `feature-depth-matrix.md` | 20 个既有 FeatureType 的逐参数分支状态（W0/W3 产出） |

## 3. 生成与校验

> 生成脚本位于 `scripts/parity/`。生成器只读源文件，不写业务代码；所有产物
> 必须可通过 `verify-*` 复现。

```bash
# 能力账本：从 shared / web gating / 私有后端 registry 导出（导出文件脱敏）
node scripts/parity/build-capability-ledger.mjs
node scripts/parity/verify-capability-ledger.mjs

# 公共示例目录：输入 = docs/parity/public-catalog.input.json（脱敏投影）
# legacy=true 时页面必须显示“旧演示 approx（重审中）”，不得宣称 strict；
# strict 重审晋级后把 legacy 置 false 并重新生成。
node scripts/parity/build-public-catalog.mjs
node scripts/parity/verify-public-catalog.mjs

# Corpus 批处理（真栈）：ONSHAPE_BATCH_FILE -> e2e/examples/corpus/batch.spec.ts
node scripts/parity/run-batch.mjs --batch <batch.json> [--out <report.jsonl>] [--grep <regex>]

# Phase 1 Onshape 1:1 规划矩阵（生成/校验；不是能力账本）
node scripts/parity/build-phase1-parity-matrix.mjs
node scripts/parity/verify-phase1-parity-matrix.mjs

# W0-A/W0-B 证据 checklist（从矩阵 JSON 生成；状态随 onshapeEvidence 更新）
node scripts/parity/build-onshape-w0a-checklist.mjs
node scripts/parity/build-onshape-w0b-checklist.mjs

# W0 证据执行队列 + 证据状态校验（不创建证据）
node scripts/parity/build-onshape-w0-queue.mjs
node scripts/parity/verify-onshape-evidence.mjs

# AIRR 规划覆盖矩阵（145 行；不判断批准/实现/证据）
node scripts/parity/build-airr-coverage.mjs
```

批处理文件逐条跑独立 iModel，复用 scenario-file 管线（建链 → tree/status/逐 body
体积 → push + 冷重开）；条目携带 `expectedBodies`（含 centroid）时额外按质心一对一
配对复核，禁止用总体积替代。

私有仓命令见 `onshape-parity-data` 的 README；公共仓不复制其数据。

## 4. 当前状态（2026-11-19 基线）

- 公共前端：20 个草图工具、17 种约束、**20 个 FeatureType（2026-11-19 基线；
  2026-12-08 当前 21，含 `draft`）**、55 个 gated key；大量入口为可见但未实现/半实现。
- 私有后端：libslvs 17 种约束；缺 ellipse/conic/text、N 点样条、
  PROJECTED/PIERCE/INTERSECTED/SILHOUETTED 外部引用、symmetric/normal 等。
  2026-12-08：shared 已有 conic v2 schema 与 normal 目标策略（default off）；
  backend 求解/显示/证据仍 pending，不改变本条历史基线。
- 内核：ACIS `SolidKernel.h` 111 个 static API、PSBRep opcode 0–36；后端仅用
  其中一部分；删除面/替换面/抽壳/曲面/螺纹等受 API/许可/行为边界约束。
- 示例：526 文档 / 1,505 PS 目录 / 1,685 API PS。三态 registry v0 已建立
  （1,685 行；local 1,505 + API-only 180；approx 50 / blocked 1,508 / excluded 127）。
  旧 22 条 strict 已按新四维门重审：**22/22 降级 approx、publicEligible=0**
  （缺逐 body centroid、约束 oracle、树名称/顺序、undo/redo；3 个 WARNING LABEL
  场景还缺 decal/mateConnector）。公共 catalog 由 `public-catalog.input.json`
  生成，当前 `legacy=true`：`/examples` 只作旧演示导航、显示 approx 横幅且明确
  0 个 strict；strict 目录待 W6 按四维门重审晋级后置 `legacy=false` 重新生成。
- 公共仓已具备：能力账本生成/校验、catalog 生成/校验（含严格输入校验与私有
  标记扫描）、corpus batch spec（逐 body 质心配对 + JSONL 报告）。私有数据仍
  只留在私有仓。
- 结论：在能力账本、内核探针矩阵、三态 registry 建立前，任何“全绿”结论
  均不可信；三份事实源建立后，所有进度以账本/registry 为准。

## 5. 公私边界

- 公共可写：状态定义、能力账本（脱敏）、内核结论（不含 raw 错误码）、
  只含 strict 的示例目录、公开测试路径。
- 私有保留：live 截图/DOM、DXF、逐 body oracle、场景原文、内核复现、限流
  记录、私有仓路径、账号信息。
- 任何 PR 若把私有内容带入公共仓，按 P0 缺陷打回。

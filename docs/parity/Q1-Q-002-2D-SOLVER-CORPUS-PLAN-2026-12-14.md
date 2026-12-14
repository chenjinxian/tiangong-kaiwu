# Q1 Q-002：2D solver 语料/基准计划（草案骨架）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0）；计划/草案骨架；**blocked / not-collected**；非证据、非签收、非冻结、非发布
> **关联 taskId**：Q-002（registry `phase1Status:"listed-blocked"`；前置 Q-001；供 NS-007）
> **证据等级**：E0（计划/规则/骨架）；不含任何 E1–E4 执行结果

---

## 1. 目的与边界

- 本文为 Q-002（2D solver 语料/基准）建立**可评审的语料域、caseId 规则、版本/断言冻结规则
  与重开条件**；它只是 Q1 工程侧计划（E0），**不是语料本体、不是接口冻结、不是证据**。
- **当前没有已采集的 2D 语料**：`cases: []`、`corpusVersion: null`、`executed: false`；
  当前 **0 条已采集、未执行**。
- 本文不填写任何 benchmark / 收敛 / 性能 / 通过率 / 覆盖数值或门槛。
- 配套骨架清单：`docs/parity/solver-corpus/2d/corpus-manifest.draft.json`（`skeleton` /
  `not-collected`）。

---

## 2. registry 逐字依据

以下字段逐字引自 `docs/superpowers/specs/phase1-task-registry.json`（按 JSON 行号）：

| 字段 | 逐字内容 | 行 |
|---|---|---|
| taskId / title | `Q-002` / `2D solver 语料/基准` | L6933-6934 |
| dependencies | `Q-001；供 NS-007` | L6943 |
| acceptance | `corpus；2D 语料/基准；版本化` | L6944 |
| evidenceLevel | `E0/E1` | L6945 |
| phase1Status | `listed-blocked` | L6946 |
| gate | `G1/G2 + NS-003/004` | L6947 |
| notes | `阻塞：NS-003/004 未实现、SolverCore 不存在；无实测；不得填 benchmark 数值。` | L6949 |

前置/关联行：Q-001 `listed` / gate `S0-limited`（`phase1-task-registry.json` L6909-6931，L6922-6923）；
NS-003 `listed`（L2540-2562，L2553，2D SolveSpace/libslvs）；NS-004 `listed`（L2564-2586，L2577，
2D PlaneGCS）；NS-007 `listed`、gate `G2/G5（未开始）`（L2636-2658，L2649-2650，notes L2652
“NS-007=2D 语料/benchmark；Q-002 供语料”）。

---

## 3. 事实基线（引用主树，均有文件:行）

1. **当前没有 SolverCore。** 逐字引用 `docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L50-53：
   “当前没有 SolverCore。无 `ConstraintSolver.h`/`SketchSolver.h`/`MateSolver.h`、无 native op
   基线、无版本握手、无 2D/3D conformance 报告、无 backend adapter 交付、无 backend 消费证据。
   现有 v1 草图求解路径仍在，但不在本文定义的 SolverCore 接口下。”
2. `docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md` L15 逐字：
   “`imodel-native` 没有 SolverCore/原生求解器；2D 实际在 backend libslvs/worker；
   PlaneGCS/OndselSolver 只有候选名；3D Mate 仅 test prototype。”
3. **SF-11（2D 语料 NS-007）状态为“不存在”**：`docs/architecture/SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md`
   L54（Owner Q1 + N4；变更规则“语料版本化；不得静默改断言”）。提案 §7（L285-295）给出
   2D 语料类别并明确“benchmark 门槛/指标由 P-16/CCB 定；本文不填数字、不宣称达标”（L294）。
   ADR-SOLVERCORE L173-174 列出 2D 语料范围（实体/约束/尺寸/表达式/DOF/冗余/冲突/退化/奇异/
   确定性/性能/规模）；L219-221 明确“本 ADR 不填具体数字”；L291 记录“无公开 benchmark 基线”。
4. **A0 冻结状态登记**：`docs/architecture/A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md`
   L91（SF-11 当前状态“**不存在**”，证据“未执行”）、L133（2D/3D 语料版本“**空**”）、
   L142（确定性/DOF/冲突诊断“**未执行**”）、L149（G2 v1 前置“当前 0 项满足”）。
5. **治理裁决仍待**：`docs/superpowers/specs/phase1-decisions.json` L423-451（D-R0-SK-01 选 B
   “Owner/ARB 书面延后并登记”，X-006 ADR/P0 例外、接口/版本/能力握手、NS-003/004 选择、
   NS-007 benchmark 均保持 open）；status `PENDING_CCB`（L447）。
6. **能力账本与合成参考不是证据**：`docs/parity/README.md` L13（能力账本当前 `full=0`）、
   L43（“`covered` / `gap 0` / `catalog-only` / `strict` 都不是 `supported`/`full`；状态只按
   证据升级”）；`scripts/map-harness/README.md` L55-60（runner PASS 只证明合成参考模型，
   不等于产品代码已实现/真实栈证据）；`docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
   L1002-1003、L1098-1100（参考 harness 是合成模型，PASS 不等于产品实现/Onshape 对拍/Gate 证据）。
7. **Gate 基线不变**（逐字，`docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L12-14）：
   “G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
   accepted=0；能力账本 full=0；v1 仍是产品默认写路径。”

**结论事实**：SolverCore 不存在；NS-003/004 均 `listed`、未实现；NS-007 未开始；公开树无 2D
solver 语料/清单/schema；无实测；无 benchmark 数值；数值门槛 open。

---

## 4. 语料域定义（计划；均 not-collected）

> 下表只定义**待采集的语料类别与覆盖目标**；`status` 一律 `not-collected`，`expected` 一律
> 为 `null`（断言需在接口与语义经 CCB/ARB 冻结后填写）。语义来源为提案 §3.3（L90-101）、
> §5（L195-265）与 §7（L285-289）、ADR-SOLVERCORE L173-174；均为**草案/未冻结**。

| 类别（category） | 计划覆盖内容（草案） | 语义来源（未冻结） | 当前状态 |
|---|---|---|---|
| 实体（entities） | 点、线、圆、圆弧、椭圆、样条、构造线等实体组合 | 提案 L92、L287 | not-collected |
| 约束（constraints） | 重合、水平、垂直、平行、相切、同心、等长、对称、固定、点在线上、中点、角度等 | 提案 L93-95、L287 | not-collected |
| 尺寸（dimensions） | 距离/长度/半径/直径/角度等尺寸与驱动语义 | 提案 L96、L287 | not-collected |
| 表达式（expressions） | 变量/参数表引用、表达式关联与驱动/从动区分 | 提案 L96-97、L287 | not-collected |
| DOF | solved 后的残余 DOF、欠约束/过约束语义与可归因诊断 | 提案 L98、L238-245；ADR L173-174 | not-collected |
| 冗余（redundancy） | 结构相关但一致的约束组；稳定排序且可归因到约束/实体 id | 提案 L98、L249-255 | not-collected |
| 冲突集（conflict sets） | 不一致/无解约束组的最小或可解释冲突集（或声明近似集） | 提案 L249-255 | not-collected |
| 退化（degenerate） | 退化几何/非法输入的结构化错误与 fail-closed | 提案 L180-188（fail-closed 矩阵）、L224 | not-collected |
| 奇异（singular） | 奇异/不可解场景及稳定错误码 | 提案 L223-231 | not-collected |
| 确定性（determinism） | 同一 canonical 输入 + 后端/版本/容差/seed/顺序 → 相同状态/DOF/诊断排序 | 提案 L257-265 | not-collected |
| 驱动/从动（driving/driven） | 驱动与从动尺寸/约束的区分与诊断 | 提案 L96、L287 | not-collected |
| 区域后处理输入 | SolverCore 只做求解后处理输入/输出形状；Region 身份/端口/持久化在 backend/shared | 提案 L100-101、L288 | not-collected |
| 规模（scale） | 只沿用 H-04 的最小语料/方法梯度，见 §5 | H-04；AP-11 | not-collected |

---

## 5. 规模梯度（H-04 同源引用；数值门槛未定（AP-11））

`docs/architecture/AIRR-SKETCH-BLOCKER-RESOLUTION-2026-12-12.md` L77（H-04）记录的最小语料与
测量方法为逐字：“小：20 实体/30 约束；中：100 实体/200 约束；region 边界 ≤200/≤2000 点；
iters/时间/内存/DOF”，并明确“**数值门槛不伪造**”“**数值门槛 — OWNER/CCB DECISION REQUIRED
（AP-11）**”（L77、L103）。“修订后 AIRR §11”（`docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md`
L842-853，为 H-04 同一来源的修订后 AIRR 引用）同样将各项数值标注“数值 TBD”，由 P-16/NS-007 与 CCB 定。

- 上述梯度仅作为**最小语料规模/测量方法**的引用；**不是** benchmark 门槛，也**不是**已采集规模。
- **数值门槛未定（AP-11）**；在 Owner/CCB 裁决前，本文与配套 JSON **不得**填写任何性能/收敛/
  资源数值或通过标准。
- 性能/规模指标的报告格式见提案 §7（L287-291：NS-007/NS-008 语料类别；L294：benchmark 门槛/指标由 P-16/CCB 定）与 `docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L251（性能行：规模/迭代/时间/内存/确定性；门槛由 P-16/CCB 定），仅为提议。

---

## 6. caseId 规则、版本与断言冻结（草案）

1. **caseId 规则（提议）**：`solver-2d/<category>/<case-slug>`；全小写 kebab-case；
   `<category>` 取自 §4 类别；`<case-slug>` 稳定、可读、不含序号代际词（不新增 V1/V2/V3 命名）。
   caseId 一经登记不复用/不改义；更正以新 caseId + `supersedes` 追加（对齐 `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md`
   L83 的 append-only 更正原则）。
2. **corpusVersion**：当前 `null`（未版本化、未冻结）。语料版本化规则沿用提案 L54/L138-139
   （“语料变更须版本化；不得静默改断言”）；只有经 CCB/ARB 受理并登记后才能写入非空版本值。
3. **断言冻结**：每个 case 的 `expected` 当前为 `null`；断言/容差/oracle 必须在
   solver-neutral 输入/结果契约与错误码/DOF/确定性词表（SF-02/04/05/07/08/09，均“不存在”，
   提案 L44-53）经 CCB/ARB 冻结后才可填写；不得静默放宽或事后改写。
4. **不得填数值**：JSON 与文档不得包含实测值、容差、阈值、通过计数或解/几何 fixture
   （registry L6949：“不得填 benchmark 数值”）。

---

## 7. 当前状态（如实记录）

- **当前 0 条已采集**；`executed: false`；`corpusVersion: null`；`benchmark.status: "not-collected"`、
  `benchmark.values: null`。
- **未执行**任何求解、conformance、benchmark、差分或真栈命令；无任何 E1–E4 证据。
- 本文不产生 evidenceId，也不登记任何 PASS/FAIL/BLOCKED 结果。

---

## 8. 与 NS-003 / NS-004 / NS-007、Q-001、Q-003 的关系

| 任务 | registry 状态/要点 | 与 Q-002 的关系 |
|---|---|---|
| NS-003（2D 后端 SolveSpace/libslvs） | `listed`（registry L2540-2562；acceptance“适配器 + 语料”L2551；notes“D10 纯云姿态；GPL 许可登记”L2556） | 语料消费者/适配器对齐对象之一；尚未实现 |
| NS-004（2D 后端 PlaneGCS） | `listed`（registry L2564-2586；acceptance“适配器 + 语料”L2575） | 语料消费者/适配器对齐对象之一；尚未实现 |
| NS-007（2D solver 语料/benchmark/conformance） | `listed`，gate `G2/G5（未开始）`（registry L2636-2658）；notes“NS-007=2D 语料/benchmark；Q-002 供语料”（L2652） | Q-002 为其供语料；NS-007 产出“报告”（L2647） |
| Q-001（测试策略） | `listed`，gate `S0-limited`（registry L6909-6931；acceptance“策略；E0–E4 分层与反 jsdom/mock 规则”L6920） | Q-002 的前置；证据分层/独立 runner 规则来源（`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` L18-26） |
| Q-003（3D solver 语料/基准） | `listed-blocked`（registry L6957-6979） | 平行计划；2D/3D 分域，不得用 2D 草图 solver 充当 Mate solver（ADR-SOLVERCORE L76-77、L292） |

---

## 9. 阻塞与重开条件

**当前阻塞**（registry Q-002 notes L6949；gate L6947）：
1. NS-003/NS-004 未实现；
2. SolverCore 不存在（ADR-SOLVERCORE L50-53），solver-neutral 输入/结果契约与 SF-11 均未冻结
   （提案 L44-54）；
3. 数值门槛未定（AP-11）；D-R0-SK-01 仍 `PENDING_CCB`（decisions L447）。

**重开条件（草案；满足后才可开始采集/执行，仍需 Owner/CCB/ARB 授权）**：
- X-006 接口/版本/握手及相关 SF 契约经 CCB/ARB 冻结，或获书面范围决定并登记；
- NS-003/004 适配器与 NS-007 具备可执行且有独立 runner 的执行条件；
- `corpusVersion` 与断言/容差/oracle 的冻结流程获 CCB/ARB 确认；
- 数值门槛或“延后数值门槛”的书面裁决（AP-11）登记；
- 重开本身不改变 Gate（G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release）。

---

## 10. 不宣称清单

- 不宣称 2D 语料已建、已采集、已版本化、已实测或已覆盖；不宣称存在任何 benchmark 数值/
  门槛/性能/通过率。
- 不宣称 SolverCore 存在/实现/冻结/可调用/已握手/已交付；不宣称 NS-003/004/007 已实现或完成；
  不宣称 PlaneGCS 或 SolveSpace/libslvs 已选为产品主后端。
- 不宣称 DS oracle/Onshape live/FreeCAD 已采集或已对齐。
- 不宣称 E0/E1 已升级为证据或改变 Gate/Stage/Release/能力账本（full=0 不变）。
- 本文未修改产品代码/契约/测试/冻结记录；未运行任何构建/测试/benchmark/真栈命令；
  未运行 git。

---

## 11. 关联任务与验收对照

| taskId | registry 验收/notes（逐字） | 本文对应章节 | 当前结论 |
|---|---|---|---|
| **Q-002** | 验收：`corpus；2D 语料/基准；版本化`（L6944）；notes：`阻塞：NS-003/004 未实现、SolverCore 不存在；无实测；不得填 benchmark 数值。`（L6949）；`listed-blocked`（L6946） | §2 registry 依据；§4 语料域；§5 规模梯度（H-04/AP-11）；§6 caseId/版本/断言冻结；§7 当前状态；§9 阻塞/重开 | 计划/骨架完成（E0）；**验收未达成**：0 条采集、未版本化、未实测；任务仍 `listed-blocked` |
| NS-007（供） | 验收：`报告`（L2647）；notes：`NS-007=2D 语料/benchmark；Q-002 供语料`（L2652） | §8 关系 | 未开始；本文只提供语料计划/骨架，不提供报告或数值 |
| Q-001（前置） | 验收：`策略；E0–E4 分层与反 jsdom/mock 规则`（L6920）；`listed`（L6922） | §8 关系；§10 不宣称 | 未作为证据产出；证据模板保持 Proposed（`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` L3） |

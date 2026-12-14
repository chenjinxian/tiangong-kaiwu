# Q1 Q-003：3D solver 语料/基准计划（草案骨架）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0）；计划/草案骨架；**blocked / not-collected**；非证据、非签收、非冻结、非发布
> **关联 taskId**：Q-003（registry `phase1Status:"listed-blocked"`；前置 Q-001；供 NS-008）
> **证据等级**：E0（计划/规则/骨架）；不含任何 E1–E4 执行结果

---

## 1. 目的与边界

- 本文为 Q-003（3D solver 语料/基准）建立**可评审的 10 Mate + 4 Relations 逐类 case 计划、
  分类维度、负例、caseId/版本/断言冻结规则与重开条件**；它只是 Q1 工程侧计划（E0），
  **不是语料本体、不是接口冻结、不是证据**。
- **当前没有已采集的 3D 语料**：`cases: []`、`corpusVersion: null`、`executed: false`；
  当前 **0 条已采集、未执行、无数值门槛**。
- 本文不填写任何 benchmark / 收敛 / DOF / 性能 / 通过率 / 覆盖数值或门槛；语义表引用草案
  文本并逐处注明“未冻结”，仅用于定义 case 分类，不构成契约。
- 配套骨架清单：`docs/parity/solver-corpus/3d/corpus-manifest.draft.json`（`skeleton` /
  `not-collected`）。

---

## 2. registry 逐字依据

以下字段逐字引自 `docs/superpowers/specs/phase1-task-registry.json`（按 JSON 行号）：

| 字段 | 逐字内容 | 行 |
|---|---|---|
| taskId / title | `Q-003` / `3D solver 语料/基准` | L6957-6958 |
| dependencies | `Q-001；供 NS-008` | L6967 |
| acceptance | `corpus；3D 语料/基准；版本化` | L6968 |
| evidenceLevel | `E0/E1` | L6969 |
| phase1Status | `listed-blocked` | L6970 |
| gate | `G1/G2 + NS-005/006` | L6971 |
| notes | `阻塞：NS-005/006 未实现；无实测；10 Mate/4 Relations 语料未建。` | L6973 |

前置/关联行：NS-005 `listed`（L2588-2610，L2601，3D OndselSolver）；NS-006 `pending-decision`
（L2612-2634，L2625，3D Ansatz 候选；notes L2628“采用由 benchmark/Legal 决定”）；NS-008 `listed`、
gate `G2/G5（未开始）`（L2660-2682，L2673-2674，notes L2676“NS-008=3D 语料/benchmark；Q-003 供语料”）。

---

## 3. 事实基线（引用主树，均有文件:行）

1. **当前没有 SolverCore。** 逐字引用 `docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L50-53：
   “当前没有 SolverCore。无 `ConstraintSolver.h`/`SketchSolver.h`/`MateSolver.h`、无 native op
   基线、无版本握手、无 2D/3D conformance 报告、无 backend adapter 交付、无 backend 消费证据。
   现有 v1 草图求解路径仍在，但不在本文定义的 SolverCore 接口下。”
   `docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md` L15 逐字：
   “`imodel-native` 没有 SolverCore/原生求解器；2D 实际在 backend libslvs/worker；
   PlaneGCS/OndselSolver 只有候选名；3D Mate 仅 test prototype。”
2. **SF-12（3D 语料 NS-008）状态为“不存在”**：`docs/architecture/SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md`
   L55（Owner Q1 + N4；变更规则“语料版本化；不得静默改断言”）。提案 §3.4（L103-114）与 §7
   （L289-291）给出 3D 语料范围并明确“不填数字”（L294）。
   ADR-SOLVERCORE L175-176 列 3D 语料范围（10 类 Mate + 4 类 Relations/连接器/grounded/收敛/
   多解/闭环/性能/失败回滚）；L248 为 E1 3D conformance 计划行；L179-180 要求 DS oracle/Onshape
   live/FreeCAD 参考用例“须先登记采集状态；不得把未采集写成已对齐”。
3. **A0 冻结状态登记**：`docs/architecture/A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md`
   L92（SF-12 当前状态“**不存在**”，证据“未执行”）、L133（2D/3D 语料版本“**空**”）、
   L149（G2 v1 前置“当前 0 项满足”）。
4. **治理裁决仍待**：`docs/superpowers/specs/phase1-decisions.json` L423-451（D-R0-SK-01 选 B，
   接口/握手/后端选择/benchmark 保持 open）；status `PENDING_CCB`（L447）。
5. **C-002 矩阵不是证据**：`docs/parity/C002-ASSEMBLY-CAPABILITY-MATRIX.md` L4-5（“机器生成矩阵；
   **不是**实现/验收证据”）；Mate 行 L55-64 与 Relations 行 L73-77 的 `covered` 只是规划覆盖；
   `docs/parity/README.md` L43（`covered`/`gap 0`/`catalog-only`/`strict` 都不是 `supported`/`full`）。
6. **合成参考不是产品证据**：`scripts/map-harness/README.md` L55-60 与
   `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md` L1002-1003、
   L1098-1100（参考 harness 为合成模型，PASS 不等于产品实现或对齐证据）。
7. **Gate 基线不变**（逐字，`docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L12-14）：
   “G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
   accepted=0；能力账本 full=0；v1 仍是产品默认写路径。”

**结论事实**：NS-005/006 未实现；10 Mate/4 Relations 语料未建（registry L6973 原文）；公开树无
3D solver 语料文件；无实测；3D 合约仍为草案；数值门槛未定。

---

## 4. 10 Mate 逐类 case 计划（语义来源为草案，未冻结）

> **语义来源与未冻结声明**：类型名单逐字来自
> `docs/architecture/SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md` L107-108
> （“10 类 Mate：Fastened、Revolute、Slider、Planar、Cylindrical、Pin Slot、Ball、Parallel、
> Tangent、Width；名称以 C-002/Onshape Help 为准”），逐类约束含义/DOF 语义/边界参考
> `docs/architecture/ADR-MAP-12-mate-3d-solver-and-assembly-boundary-DRAFT.md` L124-148
> （该 ADR 为 Draft；提案与 ADR-MAP-12 均为**未冻结草案**，最终以 CCB/ARB 冻结记录为准）。
> 下表**不重述 DOF 数值**，只引用语义行号；每类当前 `status: not-collected`、`expected: null`。

| # | Mate 类型 | 语义来源（未冻结） | case 计划（每类至少覆盖的分类，草案） |
|---|---|---|---|
| 1 | **Fastened** | ADR-MAP-12 L126；C002 L55 | 基准 case：connector 对齐；offset/limits 拒绝或允许范围按类型语义；grounded 组合；冗余/冲突；确定性与多解。 |
| 2 | **Revolute** | ADR-MAP-12 L127；C002 L56 | 单轴转动 + offset + limits（min/max、limitContactState）；grounded；与 Relations（gear 等）耦合；冗余/冲突；确定性。 |
| 3 | **Slider** | ADR-MAP-12 L128；C002 L57 | 单轴平移 + offset + limits；connector/grounded；与 rack/linear 等耦合；限位状态；确定性。 |
| 4 | **Planar** | ADR-MAP-12 L129；C002 L58 | 平面约束 + offset；connector/grounded；多 mate 组合；冗余/冲突；确定性。 |
| 5 | **Cylindrical** | ADR-MAP-12 L130；C002 L59 | 同轴平移+转动 + offset + limits；与 screw 耦合；grounded；闭环/冗余；确定性。 |
| 6 | **Pin Slot** | ADR-MAP-12 L131；C002 L60 | 槽向平移+转动 + offset/limits；connector/grounded；闭环；冗余/冲突；确定性。 |
| 7 | **Ball** | ADR-MAP-12 L132；C002 L61 | 三点转动 + limits；connector/grounded；冗余/冲突；欠定多解与确定性。 |
| 8 | **Parallel** | ADR-MAP-12 L133；C002 L62 | 轴平行 + limits；connector/grounded；多 mate 组合；冗余/冲突；确定性。 |
| 9 | **Tangent** | ADR-MAP-12 L134、L137-139、L143-145；C002 L63 | **不用 connectors**；接触几何 Query 解析；奇异/多接触/分支切换 fail-closed；真实 DOF 报告；relation 负例（见 §6）。 |
| 10 | **Width** | ADR-MAP-12 L135、L140-142、L143-145；C002 L64 | 标量宽度约束族；Tab（≤2，role-labelled）与 Width（恰好两个）角色/基数；非平行/奇异/多接触 fail-closed；`relationEligible:false` 负例（见 §6）。 |

**补充（非 Mate）**：
- **Fix 是装配局部状态，不是 Mate**（提案 L110 逐字：“Fix 是装配局部状态，不是 Mate；不得作为
  Mate 类型进入 wire”）；不得列入 10 类 Mate 语料，只能作为 grounded/局部状态分类覆盖，并设负例。
- **同一 occurrence pair 至多一个 active mate**（ADR-MAP-12 L117-119；验收 L292）；重复 active
  mate 应被拒绝，作为负例登记。
- 10 Mate 之外不得擅自扩展为已支持类型；未列/未知 Mate 类型按 fail-closed 处理（提案 L120-127、
  L176-188）。

---

## 5. 4 Relations 逐类 case 计划（Relations 不是 Mate；未冻结）

> **名单逐字来源**：提案 L109：“Relations（不是 Mate）：Gear、Rack and Pinion、Screw、Linear。”
> 语义参考 ADR-MAP-12 L149-156（Draft，未冻结）与 C002 L73-77（规划覆盖，非证据）。

| # | Relation | 语义来源（未冻结） | case 计划（草案；当前 not-collected） |
|---|---|---|---|
| 1 | **Gear** | 提案 L109；ADR-MAP-12 L149-150；C002 L74 | 耦合已有 mate 的旋转 DOF；ratio/方向/量纲；非法 DOF/环路/冗余；负例（引用非旋转 DOF、无 mate 引用）；确定性。 |
| 2 | **Rack and Pinion** | 提案 L109；ADR-MAP-12 L149-150；C002 L75 | 耦合旋转与平移 DOF；ratio/方向/量纲；非法 DOF/环路/冗余；负例；确定性。 |
| 3 | **Screw** | 提案 L109；ADR-MAP-12 L150；C002 L76 | 同 Cylindrical 转动/平移对以 pitch 耦合；pitch/方向/量纲；非法 DOF/环路/冗余；负例；确定性。 |
| 4 | **Linear** | 提案 L109；ADR-MAP-12 L150；C002 L77 | 以 ratio 耦合平移 DOF；ratio/方向/量纲；非法 DOF/环路/冗余；负例；确定性。 |

**Relations 边界（草案）**：Relations 只耦合已存在 mate 的 DOF，不创建新 occurrence，也不把 DOF
塞回自由文本参数（ADR-MAP-12 L149-152）；每项引用 mateId+dof+方向并做量纲、类型、环路与冗余
检查（L151-152）。**Relations 语料不是 Mate 语料的子集**，须独立成类登记与计数。

---

## 6. 分类维度与负例计划（均未采集/未冻结）

### 6.1 分类维度（每一 Mate / Relation case 按适用维度标注，草案）

| 维度 | 计划内容 | 来源（草案/未冻结） |
|---|---|---|
| DOF | 逐 mate 局部相对自由集、组合后全局 DOF 语义、欠约束/过约束语义（不写数值，语义见 ADR-MAP-12 L120-135） | ADR-MAP-12 L120-135、L174-177、L198-200 |
| offset | 带长度/角度量纲的 offset；单位错误拒绝 | ADR-MAP-12 L100、L146-148 |
| limits | `limitsState` 开关；inactive/atMin/atMax/violated 报告；不得静默 clamp；min>max/未知 DOF 拒绝 | ADR-MAP-12 L101-107、L146-148 |
| grounded | grounded 集合与 grounded 修正；grounded 与 mate 组合 | 提案 L105-106、L111-113；ADR-MAP-12 L69（每个求解岛须有 grounded occurrence 或显式参考系）、L163（IR `occurrences[]` 的 grounded 注释） |
| connector | occurrence-qualified MateConnectorRef；Tangent 用几何 Query；Width 用 role-labelled auxiliary refs；无 head fallback | ADR-MAP-12 L104-119、L140-145 |
| 收敛 | 收敛/迭代/残差诊断字段与失败语义（无数值门槛） | 提案 L111-113、L289-291；ADR-MAP-12 L173-177 |
| 多解 | 多解/欠定分支诊断与确定性重放（相同确定性键） | 提案 L254-255、L257-265；ADR-MAP-12 L194-197 |
| 闭环 | 闭环/环路与冗余检测 | 提案 L289-291；ADR-MAP-12 L149-152 |
| 失败回滚 | 失败零写、stale-base 零写入、worker 崩溃隔离与 last-healthy 不作 current | ADR-MAP-12 L270-277、L297-298；提案 L178-188 |
| 规模 | 装配规模/性能分类（**无数值门槛**；数值待 NS-008/CCB，本文不填） | 提案 L289-291、L294；ADR-SOLVERCORE L175-176、L251 |

### 6.2 负例计划（草案；当前未执行）

1. **Tangent/Width 参与 Relations 拒绝**：ADR-MAP-12 L153-156 逐字“Relations 排除（Onshape
   语义）：**Tangent 与 Width 不得参与 Relations**”；`relationEligible:false`（L154-156、L289-291），
   两条请求必须被拒绝并给出结构化错误（L155-156）。
2. **Fix 不作 Mate**：提案 L110 — Fix 不得作为 Mate 类型进入 wire；不得生成 Fix-Mate 语料。
3. **unknown/unsupported fail-closed**：未知 op/字段/能力/高版本 fail-closed 零求解调用（提案
   L120-127、L176-188）；不支持的多实体 Tangent/Width 形式显式 unsupported（ADR-MAP-12
   L142-145）；`overConstrained`/`failed`/`unsupported` 不得伪装 `ok:true`（L198-200）。
4. **重复 active mate**：同一 Assembly scope 内同一无序 occurrence pair 至多一个 active mate
   （ADR-MAP-12 L117-119）；重复须拒绝。
5. **非法 limits/offset**：min>max、单位错误、未知 DOF 均拒绝（ADR-MAP-12 L146-148）；越界不得
   静默 clamp 成成功（L147-148）。
6. **stale-base 零写入**：sourceToken/config/ref digest 变化时响应拒绝且零写入（ADR-MAP-12
   L270-277）。

---

## 7. caseId 规则、版本与断言冻结（草案）

1. **caseId 规则（提议）**：`solver-3d/mate/<mate-slug>/<case-slug>` 或
   `solver-3d/relation/<relation-slug>/<case-slug>`；全小写 kebab-case；不含代际词（不新增
   V1/V2/V3 命名）；caseId 一经登记不复用/不改义，更正以新 caseId + `supersedes` 追加。
2. **corpusVersion**：当前 `null`（未版本化、未冻结）；语料变更须版本化且不得静默改断言
   （提案 L55、L138-139）。
3. **断言冻结**：所有 `expected: null`；Mate/Relations 语义、3D IR（SF-03/SF-04）、错误码/状态、
   DOF/确定性词表（SF-07/08/09，均“不存在”，提案 L44-55）经 CCB/ARB 冻结后才可填写断言/
   容差/oracle；不得静默放宽。
4. **无数值**：不得包含实测值、容差、阈值、通过计数、解或几何 fixture（registry L6973）。

---

## 8. 当前状态（如实记录）

- **0 条采集 / 未执行 / 无数值门槛**：`cases: []`、`executed: false`、`corpusVersion: null`、
  `benchmark.status: "not-collected"`、`benchmark.values: null`。
- **未执行**任何求解、conformance、benchmark、差分或真栈命令；无任何 E1–E4 证据。
- 本文不产生 evidenceId，不登记 PASS/FAIL/BLOCKED。

---

## 9. 与 NS-005 / NS-006 / NS-008、Q-001、Q-002 的关系

| 任务 | registry 状态/要点 | 与 Q-003 的关系 |
|---|---|---|
| NS-005（3D 后端 OndselSolver） | `listed`（registry L2588-2610；acceptance“适配器 + 语料”L2599） | 语料消费者/适配器对齐对象之一；尚未实现 |
| NS-006（3D 后端 Ansatz 候选） | `pending-decision`（registry L2612-2634；notes“采用由 benchmark/Legal 决定（P-03 OD#1）”L2628） | 候选/差分对象；未实现、未采用 |
| NS-008（3D solver 语料/benchmark/conformance） | `listed`，gate `G2/G5（未开始）`（registry L2660-2682）；notes“NS-008=3D 语料/benchmark；Q-003 供语料”（L2676） | Q-003 为其供语料；NS-008 产出“报告”（L2671） |
| Q-001（测试策略） | `listed`，gate `S0-limited`（registry L6909-6931） | Q-003 的前置；证据分层/独立 runner 规则来源 |
| Q-002（2D solver 语料/基准） | `listed-blocked`（registry L6933-6955） | 平行计划；2D/3D 分域，禁止 2D solver 充当 Mate solver（ADR-SOLVERCORE L76-77、L292；ADR-MAP-12 L244） |

---

## 10. 阻塞与重开条件

**当前阻塞**（registry Q-003 notes L6973；gate L6971）：
1. NS-005/NS-006 未实现；
2. SolverCore 不存在（ADR-SOLVERCORE L50-53），SF-12 与 3D 接口/IR/op/错误码/DOF 词表未冻结
   （提案 L46-55）；
3. 10 Mate/4 Relations 语料未建；数值门槛未定；D-R0-SK-01 仍 `PENDING_CCB`（decisions L447）。

**重开条件（草案；满足后才可开始采集/执行，仍需 Owner/CCB/ARB 授权）**：
- X-006/SF-03/04/07/08/09 等 3D 契约经 CCB/ARB 冻结或获书面范围决定并登记；
- NS-005/006 适配器与 NS-008 具备可执行且有独立 runner 的执行条件；
- `corpusVersion` 与断言/容差/oracle 冻结流程获 CCB/ARB 确认；
- 规模/性能门槛或“延后数值门槛”的书面裁决登记；
- 重开不改变 Gate（G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release）。

---

## 11. 不宣称清单

- 不宣称 10 Mate/4 Relations 语料已建、已采集、已版本化、已覆盖、已测试或已对齐；不宣称任何
  benchmark/收敛/DOF/性能数值、门槛或通过率。
- 不宣称 SolverCore 存在/实现/冻结/可调用/已握手/已交付；不宣称 NS-005/006/008 已实现或完成；
  不宣称 OndselSolver 或 Ansatz 已选型、已达标或已可分发。
- 不宣称 C002 的 `covered` 等于能力或证据；不宣称与 FreeCAD/OndselSolver 已对齐。
- 不宣称 E0/E1 已升级为证据或改变 Gate/Stage/Release/能力账本（full=0 不变）。
- 本文未修改产品代码/契约/测试/冻结记录；未运行任何构建/测试/benchmark/真栈命令；未运行 git。

---

## 12. 关联任务与验收对照

| taskId | registry 验收/notes（逐字） | 本文对应章节 | 当前结论 |
|---|---|---|---|
| **Q-003** | 验收：`corpus；3D 语料/基准；版本化`（L6968）；notes：`阻塞：NS-005/006 未实现；无实测；10 Mate/4 Relations 语料未建。`（L6973）；`listed-blocked`（L6970） | §2 registry 依据；§4 10 Mate 计划；§5 4 Relations 计划；§6 分类维度/负例；§7 caseId/版本/断言；§8 当前状态；§10 阻塞/重开 | 计划/骨架完成（E0）；**验收未达成**：0 条采集、未版本化、未实测、无数值门槛；任务仍 `listed-blocked` |
| NS-008（供） | 验收：`报告`（L2671）；notes：`NS-008=3D 语料/benchmark；Q-003 供语料`（L2676） | §9 关系 | 未开始；本文只提供语料计划/骨架，不提供报告或数值 |
| Q-001（前置） | 验收：`策略；E0–E4 分层与反 jsdom/mock 规则`（L6920）；`listed`（L6922） | §9 关系；§11 不宣称 | 证据模板保持 Proposed（`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` L3）；未作为证据产出 |

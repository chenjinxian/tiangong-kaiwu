# A0 SolverCore X-006 冻结状态登记（2026-12-14）

> **状态：A0 工程侧交付（E0/E1）；非冻结/非实现/非法律意见。**
>
> 日期：2026-12-14；槽位：A0（X-006 伞形共同 Owner：A0+N4）；
> 关联 taskId：X-006（`listed-blocked`）、X-006a（接口 v0 标签）、
> X-006b（后端/交付冻结标签）；证据等级：E0/E1（状态登记；不含任何接口、
> 实现、构建或测试）。
>
> **Legal 未确认；本文件是工程侧处置，不是法律意见，不构成授权。**

---

## 1. 目的与边界

- **登记两段**：
  - **X-006a**：接口 v0（由 NS-001/NS-002 产出；是标签，不是新 ID）；
  - **X-006b**：后端/交付冻结（在 NS-009 之后）。
  依据 registry X-006 notes（`docs/superpowers/specs/phase1-task-registry.json`
  L6805）：“X-006 保留为伞形行，不新增 ID；X-006a=接口 v0；X-006b=后端/交付
  冻结；共同 Owner：A0+N4”。
- **非冻结/非实现**：本文不创建头文件，不建立 op 表，不登记冻结 manifest，
  不 bump 任何版本，不修改 `contract-freeze.json`/`modeling-contract-freeze.json`/
  `contract-bundle.json` 或任何生成物；不代表 CCB/ARB 受理或 Legal 评审。
- **状态口径**：只使用 registry 既有状态词（X-006 为 `listed-blocked`；
  NS-001/NS-002/NS-007/NS-008/NS-009 为 `listed`）；不把提案写成已冻结。
- **证据**：全部为文档/registry 引用；本次未运行构建、ctest、conformance、
  benchmark 或真栈命令。

---

## 2. 事实基线（截至 2026-12-14，公开树）

1. **当前没有 SolverCore。** 逐字引用
   `docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L50-53：
   “当前没有 SolverCore。无 `ConstraintSolver.h`/`SketchSolver.h`/
   `MateSolver.h`、无 native op 基线、无版本握手、无 2D/3D conformance 报告、
   无 backend adapter 交付、无 backend 消费证据。现有 v1 草图求解路径仍在，
   但不在本文定义的 SolverCore 接口下。”
2. **native 侧边界事实**（`docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md`
   L15 逐字）：“`imodel-native` 没有 SolverCore/原生求解器；2D 实际在
   backend libslvs/worker；PlaneGCS/OndselSolver 只有候选名；3D Mate 仅
   test prototype。”
3. **2D 过渡后端**：当前为 backend 内 SolveSpace/libslvs（GPL-3.0-only）与
   PlaneGCS（LGPL-2.1-or-later）候选；libslvs 为已有集成，PlaneGCS 为
   候选/基线（`ADR-SOLVERCORE-2026-12-12.md` L31-36）。既有集成形态为
   node-gyp `slvs.node` + JSON 同步调用，无 C ABI/队列/取消，且 libslvs 不可
   进程内安全隔离（`ADR-G2-06-native-constraint-solver.md` L16-24）。libslvs
   仅纯云 SaaS 姿态，on-prem/客户端交付红线见 X-08
   （`docs/architecture/EXCEPTIONS.md` L17）；不得打包进客户侧产物。
4. **3D 过渡后端**：OndselSolver（LGPL-2.1）为主后端候选，Ansatz（MIT，待
   Legal 确认）为候选/观察，SolveSpace 3D 仅原型参考；本 ADR 不预先宣称任一
   后端已产品化或已胜出（`ADR-SOLVERCORE-2026-12-12.md` L33-36、L107-121）。
5. **接口/版本/握手/错误码/DOF/确定性词表仅有提案文本**
   （`docs/architecture/SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md`
   §4-§5，L118-265），无任何冻结基线；`solverInterfaceVersion`/
   `solverOpCount` 基线为空，ADR 明确“本 ADR 不填具体数字”
   （`ADR-SOLVERCORE-2026-12-12.md` L219-221）。
6. **registry 状态**：X-006 为 `listed-blocked`，notes 记“阻塞：SolverCore
   不存在、接口未冻结；ADR Owner-approved 但非 ARB 会签；D10 过渡姿态不是
   许可结论”（`phase1-task-registry.json` L6802-6805）。NS-001/NS-002
   （`listed`，G1/G2 未冻结，L2492-2538）、NS-007（`listed`，G2/G5 未开始，
   L2636-2658）、NS-009（`listed`，G2/G5 未开始，L2684-2706）均未产出。
7. **Gate 基线（逐字）**：“G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
   Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
   v1 仍是产品默认写路径”（`ADR-SOLVERCORE-2026-12-12.md` L12-14）。

---

## 3. X-006a：接口 v0 冻结状态（SF-01..15）

> 下表逐项来自 `SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md` §2
> （L42-58）。“文档来源”给提案行与相关 ADR/registry 章节；“当前状态”为提案
> 原文“**不存在**”（逐字）；“提议冻结点”沿用 X-006 冻结点 G1 v0 / G2 v1
> （提案 L60-62；registry NS-001 notes L2508、NS-002 notes L2532）；
> “提议 Owner”为提案 §2 行内 owner，X-006 伞形共同 Owner 为 A0+N4
> （registry L6805）；“证据”一律为“未执行”。

| SF | 接口面 | 文档来源 | 当前状态 | 提议冻结点 | 提议 Owner | 变更流程 | 冻结/解冻条件 | 证据 |
|---|---|---|---|---|---|---|---|---|
| SF-01 `ConstraintSolver.h` | 通用 C ABI：生命周期/solve/analyze/version/capabilities/cancel/budget | 提案 L44；ADR §4 L211-218 | **不存在** | G1 v0 / G2 v1 | N4 + A0 | ADR + CCB/ARB + bump + 下游回归 | 提案 §11.1（G1 v0）与 §11.2（G2 v1）全部满足；当前 0 项满足 | 未执行（头文件/ABI/ctest/负例均无） |
| SF-02 `SketchSolver.h` | 2D 实体/约束/尺寸/组/参数/结果/诊断 | 提案 L45；提案 §3.3 L90-101 | **不存在** | G1 v0 / G2 v1 | N4 + 2D backend owner | 同上 | 同上 | 未执行（2D conformance 无） |
| SF-03 `MateSolver.h` | 3D 刚体/标记/关节/Mate/grounded/变换/结果 | 提案 L46；提案 §3.4 L103-114 | **不存在** | G1 v0 / G2 v1 | N4 + 3D backend | 同上 | 同上 | 未执行（3D conformance 无） |
| SF-04 op 协议 | op id 表、请求/响应类型、append-only、未知 op fail-closed | 提案 L47、§4.1 L120-127 | **不存在** | G1 v0 / G2 v1 | N4 | op 表变更 = 版本 bump + CCB/ARB | 同上 | 未执行（协议/生成物/握手测试无） |
| SF-05 版本/握手 | `solverInterfaceVersion`/`solverOpCount`/`backendId`/digest、exact-match | 提案 L48、§4.2-4.3 L129-154 | **不存在** | G1 v0 / G2 v1 | N4 + A0 | 基线变更须 ADR + native ctest + 下游回归 | 同上 | 未执行（握手测试/真实 addon 无） |
| SF-06 capability | capability bits 与 required/optional 语义 | 提案 L49、§4.5 L168-174 | **不存在** | G1 v0 / G2 v1 | N4 | 新增能力 additive；移除/改义 = major | 同上 | 未执行（capability 负例无） |
| SF-07 错误码/状态 | 稳定错误码、状态机、诊断结构 | 提案 L50、§5.1-5.2 L195-234 | **不存在** | G1 v0 / G2 v1 | N4 + B1 | 词表变更须 CCB；不得复用/改义 | 同上 | 未执行（错误码单测/负例无） |
| SF-08 DOF/冗余/冲突 | DOF 语义、冗余/冲突定义、诊断排序 | 提案 L51、§5.3-5.4 L236-255 | **不存在** | G1 v0 / G2 v1 | N4 + Q1 | 语义变更须 ADR/CCB | 同上 | 未执行（语料/差分无） |
| SF-09 确定性 | 初值/顺序/容差/seed/多解策略 | 提案 L52、§5.5 L257-265 | **不存在** | G1 v0 / G2 v1 | N4 + Q1 | 策略变更须 CCB | 同上 | 未执行（确定性语料无） |
| SF-10 后端适配器 ABI | core↔backend 的内部/plugin ABI（若动态） | 提案 L53、§6 L269-281 | **不存在** | G1 v0 / G2 v1 | N4 | ABI 版本化；未知 ABI 拒绝 | 同上 | 未执行（adapter conformance 无） |
| SF-11 2D 语料 NS-007 | 约束/尺寸/表达式/DOF/冗余/冲突/退化/确定/性能 | 提案 L54、§7 L285-295；registry NS-007 L2636-2658 | **不存在** | G1 v0 / G2 v1 | Q1 + N4 | 语料版本化；不得静默改断言 | 同上；NS-007 gate G2/G5（未开始） | 未执行（E1/E2 报告无） |
| SF-12 3D 语料 NS-008 | 10 Mate/4 Relations/连接器/grounded/收敛/多解/闭环/性能 | 提案 L55、§7 L285-295；registry NS-008 L2660-2682 | **不存在** | G1 v0 / G2 v1 | Q1 + N4 | 同上 | 同上；NS-008 gate G2/G5（未开始） | 未执行（E1/E2 报告无） |
| SF-13 交付 NS-009 | 版本/op count/backend/digest/provenance/SBOM | 提案 L56、§8 L298-306；registry NS-009 L2684-2706 | **不存在** | G1 v0 / G2 v1 | N4 + A0 | 交付清单变更须 ARB/Release | 同上；NS-009 未开始 | 未执行（artifact-mode 无） |
| SF-14 自研一致性 NS-010/011/012 | 同接口、差分、替换标准 | 提案 L57、§9 L310-319 | **不存在** | G2+（不阻塞过渡后端） | N4 | 替换须差分/性能/CCB | NS-010/011/012 差分/性能证据 + 替换决策；当前未开始 | 未执行（差分报告无） |
| SF-15 消费面（backend） | B-002/B-003/B-141/B-151b 的接口引用 | 提案 L58、§10 L323-345 | **不存在** | 随 SF-01..07 | B1/B3/B4 | 版本门/握手/回滚 | 随 SF-01..07 冻结；消费面未开工 | 未执行（E2 真栈无） |

**X-006a 结论**

- 15 项当前状态均为提案原文“**不存在**”（提案 L44-58）；没有任何头文件、
  op 表、版本基线、握手、错误码词表或语料被冻结。
- X-006a 只是 registry 标签（“接口 v0；标签，非新 ID”），**不是冻结版本**；
  其产出责任在 NS-001/NS-002（registry notes L2508/L2532），二者 status 仍
  `listed`（L2505/L2529），尚未产出。
- 冻结后任何变更须按 append-only 与 fail-closed 规则（提案 §4.1 L120-127）；
  本文不创建冻结记录。

---

## 4. X-006b：后端/交付冻结（NS-009 后）

### 4.1 触发与前置链

- **触发**：X-006b 在 NS-009（SolverCore 交付/握手/provenance）之后登记/冻结
  （registry X-006 dependencies L6799）；“本任务同时是 X-006b 的前置（R-11）”
  （NS-009 notes L2700）。
- **前置链（registry）**：
  - NS-001/NS-002 产出 X-006a 接口 v0 / op 协议 v0（L2508/L2532），二者
    `listed`；
  - NS-007 2D 语料/benchmark/conformance（L2636-2658，`listed`，G2/G5 未开始）
    及 3D 对应的 NS-008（L2660-2682，`listed`）；
  - NS-009 自身依赖 NS-002/007/008/X-006a（L2694），`listed`，G2/G5 未开始。
- **状态**：全部前置为 `listed`、未开始；无任何一项完成。

### 4.2 接口版本/opCount 基线与交付物：空

| 项 | 当前值 | 依据 |
|---|---|---|
| `solverInterfaceVersion` | **空/未登记** | `ADR-SOLVERCORE-2026-12-12.md` L50-53；提案 §4.2 L129-139（仅版本域草案） |
| `solverOpCount` | **空/未登记** | 同上；ADR L219-221“本 ADR 不填具体数字（不得把 BRep 的 2/39 或其他模块基线当作 SolverCore 基线）” |
| `backendId`/`backendVersion` | **空** | 提案 §4.2 L136（仅字段语义草案） |
| `deliveryDigest`/provenance/SBOM | **空/无交付物** | 提案 §8 L298-306（计划）；ADR L238“以上均未实现；不宣称已有交付物、握手或 provenance” |
| exact-match 握手基线 | **空** | 提案 §4.3 L145-154（草案，未登记基线） |
| 2D/3D 语料版本 | **空** | 提案 §7 L285-295；SF-11/12“不存在”（本文 §3） |

### 4.3 X-006 验收项状态（逐项）

| X-006 验收点（registry L6800） | 当前状态 | 依据 |
|---|---|---|
| 接口冻结 | **未达成** | SF-01..15 全部“不存在”（提案 L44-58）；无 CCB/ARB 受理（ADR L356-366）；无冻结 manifest |
| 差分 | **未执行** | NS-012 未开始（提案 §9 L310-319）；无 conformance/benchmark/差分报告 |
| 2D/3D 可调用 | **未达成** | 无 SolverCore、无 backend adapter、无版本握手、无 backend 消费证据（ADR L50-53） |
| 确定性/DOF/冲突诊断 | **未执行** | 仅提案 §5 词表草案（L236-265）；无语料/报告/证据 |

### 4.4 冻结条件

提案 §11.2（L368-384）列出的 G2 v1 前置全部满足后才可登记接口冻结：
CCB/ARB 签字与 SF-01..15 冻结记录、错误码/DOF/冗余/冲突/确定性词表冻结、
E1+E2 证据、NS-009 交付/provenance/SBOM/artifact-mode 冒烟、release/on-prem
许可结论、迁移/回滚、下游回归。**当前 0 项满足**；X-006b 仍为 `listed-blocked`
伞形行的组成部分，本文不新增 ID/状态（registry L6805）。

---

## 5. 批准状态（Owner Approved ≠ ARB ≠ Legal ≠ 接口冻结）

| 角色/面 | 记录 | 含义 | 来源 |
|---|---|---|---|
| Owner | Owner Approved（2026-12-12，指令“全部批准”） | 只覆盖 ADR/提案**文档与方向**；不是实现授权 | `ADR-SOLVERCORE-2026-12-12.md` L3-10、L356-366；`SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md` L3-11 |
| ARB | **未受理** | 非 ARB 会签；与 ADR-G2-06 的合并/取代关系待裁 | `ADR-SOLVERCORE-2026-12-12.md` L357-362、§9 L298-300 |
| CCB | **未受理** | 接口冻结提案另行受理 | `ADR-SOLVERCORE-2026-12-12.md` L362 |
| Legal | **未评审** | 非许可结论；D10 不豁免 P0-09/X-08 | `ADR-SOLVERCORE-2026-12-12.md` L363、L42-44；`EXCEPTIONS.md` L17 |
| 接口冻结 | **无** | 无冻结 manifest、无版本/op 基线（本文 §4.2） | 提案 L9-11；本文 §3 |
| ADR-G2-06 | Proposed（2026-11-30） | 已记录 native solver 边界文本；本 ADR 不自动取代 | `ADR-G2-06-native-constraint-solver.md` L3、L154-159；`ADR-SOLVERCORE-2026-12-12.md` L54-58 |
| ADR-FT-07 | Conditionally Approved（2026-12-12；其抬头记 Owner/ARB/CCB 由 Owner 在 X-39 单人治理例外下签署；同文自述“不是 ARB/CCB 签字、不是接口冻结”） | 只冻结**边界**；SolverCore 详细接口“另立 ADR、开工前冻结”；冻结检查表未勾 | `ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md` L3-6、L38、L89-97；`EXCEPTIONS.md` L50 |

**D10 定位（逐字）**：“过渡后端短期使用，当前规划不做 GPL/LGPL 商业授权门；
开发/纯云阶段不对外分发含 GPL 的产物；正式发布/on-prem 前另行评估。该姿态是
**路线/排期姿态，不是许可结论**，不豁免 P0-09 与 X-08。”
（`ADR-SOLVERCORE-2026-12-12.md` L42-44）

**Legal 状态**：Legal 未确认；本文件是工程侧处置，不是法律意见，不构成授权。
X-39 只登记 FT-01..07 边界的单人 CCB/ARB 签署例外，条件含“FT-07 只先冻结
边界（native v3/SolverCore 另立 ADR、Legal 许可结论待补）”
（`EXCEPTIONS.md` L50）；不得扩展为 SolverCore 接口冻结或 Legal 结论。
FT-07 冻结检查表（L91-97）包括“native v3/SolverCore 详细接口另立 ADR”
（L92）与“SolverCore C ABI/2D/3D/版本/握手/诊断/替换判据在该路径开工前冻结”
（L94），均未勾选。

---

## 6. 不宣称清单 + 关联任务与验收对照

### 6.1 不宣称

- 不宣称 SolverCore 已存在、已实现、已可调用、已冻结、已交付或已握手。
- 不宣称任一后端（PlaneGCS/SolveSpace/libslvs/OndselSolver/Ansatz/自研）已
  选型、已产品化、已达标、已可分发或已满足 on-prem。
- 不宣称 ARB/CCB 已会签、已受理或接口已冻结；不宣称 Legal 已评审；
  不把 X-39 单人治理例外扩展为 SolverCore 接口冻结或 Legal 结论。
- 不宣称任何测试/ctest/conformance/benchmark/真栈/性能/发布结果；本文未运行
  任何命令。
- 不宣称 D10 是许可结论。
- 不改变 Gate/Stage/Release/能力账本（G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release；`ADR-SOLVERCORE-2026-12-12.md`
  L12-14）。
- 本文未修改产品代码、契约、测试或冻结记录；未 push/未发布（实现子代理未运行 git；提交由控制者统一完成）。

### 6.2 关联任务与验收对照

| taskId | registry 验收/notes | 本文对应 | 当前结论 |
|---|---|---|---|
| X-006 | 验收“接口冻结/差分；2D/3D 可调用；确定性/DOF/冲突诊断”；`listed-blocked`；notes“阻塞：SolverCore 不存在、接口未冻结；ADR Owner-approved 但非 ARB 会签；D10 过渡姿态不是许可结论；X-006a=接口 v0；X-006b=后端/交付冻结；共同 Owner：A0+N4”（`phase1-task-registry.json` L6789-6811） | §2 基线；§3 X-006a；§4 X-006b；§5 批准状态 | 验收 4 项**全部未达成**；状态登记完成（E0/E1）；任务仍 `listed-blocked` |
| X-006a | registry NS-001 notes：“本任务产出 X-006a 接口 v0（标签，非新 ID）”（L2508）；NS-002 notes：“本任务产出 X-006a op 协议 v0（标签，非新 ID）”（L2532） | §3 全表 | X-006a 无产物（SF-01..15 均“不存在”）；NS-001/NS-002 仍 `listed` |
| X-006b | registry X-006 note：“X-006b=后端/交付冻结”；NS-009 note：“本任务同时是 X-006b 的前置（R-11）”（L2700） | §4 | NS-009 未开始；接口版本/opCount 基线空；差分/确定性/DOF/冲突诊断**未执行** |

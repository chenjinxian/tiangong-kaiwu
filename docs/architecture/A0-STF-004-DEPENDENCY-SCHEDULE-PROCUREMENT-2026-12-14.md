# A0-STF-004：依赖驱动排期与采购/许可联动（A0 提案）

> **日期**：2026-12-14
> **槽位**：A0（STF-C1 / SP1、SP8）
> **状态**：A0 设计提案（E0）；registry 状态 `listed`；待 Owner 确认。**非排期、非工期承诺、非采购计划、非预算、非 Gate 结论。**
> **关联任务**：STF-004（`docs/superpowers/specs/phase1-task-registry.json:9117-9139`）
> **证据等级**：E0（文档与模型）。本文件未执行任何排期评审、询价、Legal 结论、采购或 Gate/Release 动作。

## 0. 口径与事实基线

| 事实 | 值/口径 | 来源 |
|---|---|---|
| STF-004 验收 | 依赖波次/资源负载/采购许可里程碑；明确不承诺日期；并表后重算 330 行容量；Gate 顺序授权仍是前置 | `phase1-task-registry.json:9128` |
| STF-004 notes | 未开始；不写日历日期；不再作为 LGL-004 的前置；排期消费 STF-002 量级 | `phase1-task-registry.json:9133` |
| 执行顺序 | D-WAVE-01=A：L0–L21（22 层）唯一执行顺序；W 只是预算/报告标签；不把 W 当执行顺序 | `docs/superpowers/specs/phase1-decisions.json:893-919`（chosen `:896`） |
| 决策状态 | D-WAVE-01 状态 `PENDING_CCB`；19 槽层 span/峰值重算 pending | `phase1-decisions.json:916`、`:907` |
| 报告里程碑 | M0–M5 只是报告里程碑，层号小不等于可开工；同一包可跨多个 M；包内任务串行 | `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:66`、`:205-216` |
| 模块 DAG | 21 条边、0 个非平凡 SCC（模块级） | `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:52` |
| 包级前置 | 逐包前置见 assignment §3；包级存在互引（如 X-C1 ⇄ N-C1） | `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:87-173`、`:97-98` |
| Gate 快照 | G0 NO-GO；G1 formal 0/15；G2 未冻结；G3 未开始；Stage1 未启动 | `phase1-decisions.json:7-11` |
| 候选 | 49 包 / 354 行未并表（D-CAND-01=C）；canonical 46/330 | `phase1-decisions.json:75-94` |
| M15 | 第一闭环 VS-0→VS-C0→VS-SK→VS-EX→VS-TR→VS-BIS→VS-PS→VS-QA；叠加层，不改变 canonical 计数 | `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:240-255` |
| Legal | 未闭合（`phase1-decisions.json:21`）；许可项状态见 `A0-STF-003-COST-LICENSE-BUDGET-2026-12-14.md` | 同左 |

> **路径约定**：`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` = `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`；`phase1-task-registry.json` / `phase1-decisions.json` = `docs/superpowers/specs/` 下同名文件。
>
> 本文件用 **LB-0..LB-5 层带波次**表达依赖分组；LB 不是 W0–W6，也不是日历阶段。L0–L21 仍是唯一执行顺序；Gate 顺序授权、AIRR/ADR、接口冻结、Owner 开工授权仍是前置。全文不写日历日期、不写工期。

---

## 1. 执行顺序口径

1. **唯一执行顺序**：L0–L21（22 层）。D-WAVE-01=A 记录“W 不当作执行顺序；L0–L21 为唯一执行顺序；W 保留为预算/报告标签”（`phase1-decisions.json:896`）。本文件不使用 W0–W6 作为执行顺序。
2. **W 的用途**：如未来需要预算/报告分组，W 只能作为**标签**，不得反过来改写 L 层顺序；该项仍为 `PENDING_CCB`（`:916`）。
3. **M0–M5 是报告里程碑**：assignment §5 把 M0–M5 映射到层带（`:205-214`），用于汇报，不是日期、不是 Gate 结论；同一包可跨多个 M。
4. **Gate 顺序授权是前置**：Owner 明确开工授权、AIRR/ADR、接口冻结/CCB、证据门仍先于实现；当前 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage1 未启动（`phase1-decisions.json:7-11`）。本文件不改变 Gate/Stage/Release。
5. **层号小不等于可开工**：`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:216` 原话；“先开工”只是候选集，仍受前置包/冻结/授权约束。

### 1.1 报告里程碑与层带（引用 assignment §5，不是日期）

| 报告里程碑 | 层带 | 先开工包（assignment §5 原列） | 出口判据（目标） |
|---|---|---|---|
| M0 治理/契约/基线 | L0–L2 | SP1：C-C1、C-C1a、X-C1、X-C2、A-C0、STF-C1；SP2：N-C1、N-C6；SP5：H-C1；SP7：Q-C1；SP8：LGL-C1 | 契约 v0、许可 Register、native/solver/Hub 基线、证据模板 |
| M1 内核/求解器接口 | L3–L5 | SP2：N-C1..N-C7；SP1：X-001/X-002/X-010；SP7：Q-C1 语料/基准协议 | op schema v2、SolidKernel 语义、SolverCore v0 + ≥1 个 2D/3D 适配器 |
| M2 evaluator/Hub/数据契约 | L6–L8 | SP3：B-C1、B-C5；SP5：H-C1、DM-C1、SCH-C1、IO-C1；SP6：C-C2、C-C3、B-C9；SP7：PF/PAR 基线 | evaluator 影子链、Hub/数据契约、草图后端、Web 壳 |
| M3 特征/树/装配/MCP 写 | L9–L11 | SP3：B-C2、B-C3、B-C4、B-C1a、B-C8、B-C6；SP4：B-C7；SP6：C-C4、C-C2a、C-C6、C-C5、C-C7、C-C8、B-C10；SP2：N-C5、SOL-C1 | 首批特征、树子集、装配后端、MCP 写 + HITL |
| M4 Harness/AI 安全/单写者安全 | L12–L15 | SP4：B-C7 Harness、AI-C1；SP8：SEC-C1；SP6：C-C5 AI UI；SP5：DM/SCH/IO 收口 | Harness/eval、权限矩阵、SEC-003/004/005 |
| M5 AI eval/质量门 | L16–L21 | SP4：AI-001/003/005/006/007；SP7：QN-C1、PERF-C1、PAR-C1；SP1：STF-C1 收口 | AI eval、NFR/性能/Parity 证据；只出 Gate 建议包 |

> 表内“先开工包”是 assignment §5 原列；本文件不增加/删除包，不把 M 当日期。TF-C1（6 行）未列入 §5 的 M0–M5 先开工清单，且未立项（见 §3 注）。

---

## 2. 依赖波次（LB-0..LB-5）

> **波次定义**：按 assignment §5 的层带分组，用于表达“何时具备入口条件、哪些包可以并行、出口是什么”。**LB 不是 W0–W6，不是日历阶段，不是承诺顺序**；每个包的实际开工仍受前置包、AIRR/ADR、冻结、Owner 授权约束。包内任务默认串行；跨包并行须文件/目录不相交（**文件级核对未执行**）。

| 波次（层带） | 入口条件 | 可并行包集（包级；文件不相交约束） | 显式依赖链（节选） | 出口判据（目标证据） | 备注 |
|---|---|---|---|---|---|
| **LB-0（L0–L2）** | Owner 开工授权；registry 状态允许；无未批准的新契约/新 op；C-C1 可启动 | A-C0、STF-C1、C-C1、C-C1a（后于 C-C1）、N-C6、H-C1、Q-C1、LGL-C1；X-C1/X-C2 在 C-C1 与 N-C1/N-C6/N-C7 就绪后进入 | X-C1 前置 C-C1、N-C1；N-C1 前置 X-C1/X-C2（**包级互引**）；X-C2 前置 C-C1、N-C6/N-C7 | 契约 v0、许可 Register、native/solver/Hub 基线、证据模板 | LGL-C1 为 `listed-blocked`（Legal 未闭合）；不得把“先开工”当许可已清 |
| **LB-1（L3–L5）** | LB-0 契约/native 基线；X-002 op 协议；Q-C1 语料协议 | N-C2、N-C3、N-C4、N-C5、N-C7（N-C1/N-C6 已先行）、X-001/X-002/X-010 的后续任务；Q-C1 语料/基准 | N-C1→N-C2→N-C3→N-C4→N-C5；N-C6→N-C7；X-C2 依赖 N-C6/N-C7 | op schema/语义、SolverCore v0 + ≥1 个 2D/3D adapter | N-C5 依赖 N-C1..N-C4、X-C1；N-C7 依赖 Q-C1、X-C2 |
| **LB-2（L6–L8）** | LB-0 契约；LB-1 native op 语义；H-C1 API 基线；X-C1 配对 | B-C1、B-C5、DM-C1、SCH-C1、IO-C1、C-C2、C-C3、B-C9；PERF-C1/PAR-C1 基线（已出现的包继续；**PF-004 部分不计入扣减后计数**） | B-C1 前置 C-C1/H-C1/X-C1；B-C5 前置 B-C1 + N-C2/N-C4/N-C6；C-C2 前置 C-C1/X-C1；H-C1→DM-C1→SCH-C1；N-C1..N-C4→IO-C1；C-C1→C-C2→C-C3 | evaluator 影子链、Hub/数据契约、草图后端、Web 壳 | DM/SCH/IO 为多仓包，按任务行拆；文件级核对未执行 |
| **LB-3（L9–L11）** | LB-2 evaluator/草图/Hub/壳；B-C1/FeatureOp 契约；N-C2..N-C4 | B-C2、B-C3、B-C4、B-C1a、B-C8、B-C6、B-C7、C-C4、C-C2a、C-C6、C-C5、C-C7、C-C8、B-C10、N-C5 | B-C1→B-C2/B-C3→B-C6；B-C1→B-C5→B-C2；C-C2→C-C3/C-C4/C-C5；C-C1a/C-C4→C-C6/C-C8；B-C6→C-C5 | 首批特征、树子集、装配后端、MCP 写 + HITL | **SOL-C1 未立项（`listed-blocked`），已从“可并行包集”移除；仅计入 330 总量与覆盖行数，不计入扣减后计数** |
| **LB-4（L12–L15）** | LB-3 MCP 写/HITL、特征/装配后端；SEC-C1 前置 H-C1/B-C1/B-C7/Q-C1/X-C1 | B-C7 Harness、AI-C1、SEC-C1（**SEC-001..005 5 行 / deferred SEC-006..010 5 行**）、C-C5 AI UI；DM/SCH/IO 收口 | B-C7→AI-C1；B-C1/B-C2/B-C3/C-C1→B-C7；C-C5 需 B-C6；SEC-C1 需 H-C1/B-C1/B-C7/Q-C1/X-C1 | Harness/eval、权限矩阵、SEC-003/004/005 | `SEC-006..010` 仅登记/不排产（`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:172`）；deferred 计入覆盖、不计入扣减后计数 |
| **LB-5（L16–L21）** | LB-3/LB-4 证据；AI/MCP 写路径；NFR/Parity 输入 | AI-001/003/005/006/007、QN-C1、PERF-C1、PAR-C1、STF-C1 收口 | C-C2/C-C5→QN-C1；N-C2..N-C5/B-C2/B-C3/B-C6/C-C1a/C-C2a→PERF-C1；C-C1/C-C2/C-C5/B-C6/N-C6/N-C7→PAR-C1 | AI eval、NFR/性能/Parity 证据；只出 Gate 建议包 | Q1 独立签收；实现者不自证；不把建议包当 Gate 结论 |

### 2.1 显式依赖链（**节选，非完整拓扑**；必须显式，禁止范围依赖）

- **跨仓接口**：X-C1 前置 C-C1、N-C1；X-C2 前置 C-C1、N-C6/N-C7（`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:97-98`）。
- **native/solver**：N-C1 → N-C2 → N-C3 → N-C4 → N-C5；**N-C5 依赖 N-C1..N-C4 与 X-C1**；N-C6 → N-C7；TF-C1 前置 LGL-C1、N-C1、N-C5（`:105-113`）。
- **backend**：B-C1 → B-C2 / B-C3 → B-C6；B-C1 → B-C5 → B-C2；B-C1 → B-C1a；**B-C8 依赖 B-C1 与 N-C4**（`:119-126`）。
- **web**：C-C1 → C-C2 → C-C3 / C-C4 / C-C5；**C-C4 依赖 C-C1、C-C1a、C-C2**；C-C1 → C-C1a → C-C4 / C-C6；C-C2 → C-C2a / C-C7；**C-C5 依赖 B-C6、C-C1、C-C2**（`:148-157`）。
- **Hub/数据**：H-C1 → DM-C1 → SCH-C1；H-C1 → IO-C1；N-C1..N-C4 → IO-C1；N-C1 → SCH-C1（`:139-142`）。
- **AI/QA/Parity**：B-C1/B-C2/B-C3/C-C1 → B-C7 → AI-C1；C-C2/C-C5 → QN-C1；N-C2..N-C5/B-C2/B-C3/B-C6/C-C1a/C-C2a → PERF-C1；C-C1/C-C2/C-C5/B-C6/N-C6/N-C7 → PAR-C1（`:132-133`、`:163-166`）。

> **包级互引警告**：X-C1 ⇄ N-C1、X-C2 ⇄ N-C6/N-C7 是包级互引；不能把包名当严格串行拓扑。执行必须按任务行/子集拆分，并以文件不相交作为并行条件。模块级“21 条边、0 个非平凡 SCC”（`:52`）不外推到包级。

### 2.2 M15 第一闭环（叠加层，不改变 canonical 计数）

| 门 | 主责槽 | 入口（必须已具备） | 出口（E2/E3 目标） | 与 LB 的关系 |
|---|---|---|---|---|
| VS-0 基线 | B3（B2 参与） | 当前产品路径可运行；无新契约 | E2/E3 baseline | 横跨 LB-2/LB-3 的既有能力证明 |
| VS-C0 | C1（A0 评审） | Owner/CCB 授权；现有契约与 registry | E0/E1 合同；明确 task ID | LB-0/LB-2 契约门 |
| VS-SK | B3 | VS-C0 出口；v1 求解路径或 Track A 决策 | E2/E3：草图单区域、状态/DOF、undo | LB-2/LB-3 |
| VS-EX | B2 | VS-SK 出口；native 证据；B-011S 单输出计划 | E2/E3：单区域 Solid/Blind/New→一个 main body；fault 零写 | LB-3 |
| VS-TR | B1 | VS-EX 出口；VS-C0 树契约 | E2/E3：单树；读零写；每操作一个 undo | LB-3 |
| VS-BIS | H1（N1/B1/C1 参与） | FT-01/02/03、FT-05 草案；隔离栈；无产品 flag | E1/E2 spike 证据 + Go/No-Go | LB-0/LB-2；可与 VS-SK/VS-EX 并行，但须在 VS-PS 前关闭 |
| VS-PS | H1 | VS-TR 出口；undo 证据 | E2：重开/冷重建；版本 fail-closed；无 ghost body | LB-3/LB-2 |
| VS-QA | Q1 | 每个 Gate 交付 | 独立 E2/E3/evidenceId/签收 | 全部 LB |

**第一闭环**：VS-0 → VS-C0 → VS-SK → VS-EX → VS-TR → VS-BIS → VS-PS → VS-QA；**VS-BIS 可与 SK/EX 并行，但必须在 VS-PS 前关闭**；VS-AI 与 VS-4 是后续门，不阻塞第一闭环（**VS-AI/VS-4 后续门见 `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:240`；第一闭环顺序见 `:255`**）。M15 是交付叠加层，不新增 canonical 包计数，不改变 Gate；S/V1/F/H/R/M/E 切片在并入 registry 前只是派工提案（`:7`、`:294-309`）。

---

## 3. 资源负载模型（包首次进入，不重复计；**覆盖 ≠ 扣减后计数 ≠ 可开工**）

> 本表按**包首次进入波次**记账，避免跨波重复计数；多槽包（X-C1/X-C2/DM/SCH/IO/SEC/PAR/PF/QN/AI）按任务行归属，**不把包整行归给单槽**。精确到 slot×wave 的峰值重算仍为 pending（`phase1-decisions.json:907`），本表只给包级负载与涉及槽清单；槽位总量以 assignment §4 与 STF-002 §2.2 为准，本表不按槽累计。

| 波次 | 首次进入包（行数） | 新增覆盖行数 | 涉及槽（按包/任务行，不做槽级求和） | 备注 |
|---|---|---|---:|---|
| **LB-0** | C-C0(0)、C-C1(20)、C-C1a(2)、X-C1(4)、X-C2(4)、A-C0(0)、STF-C1(4)、N-C1(11)、N-C6(6)、H-C1(7)、Q-C1(8)、LGL-C1(6) | **72** | A0（X-C1/X-C2/STF-C1/LGL-C1）、C1（C-C0/C-C1/C-C1a）、N1（N-C1）、N4（N-C6）、H1（H-C1）、Q1（Q-C1） | C-C0/A-C0 为 0 行包；LGL-C1 为 `listed-blocked`；X-C1/X-C2 的 A0 行与 C1/N1 行按 task-level 拆分 |
| **LB-1** | N-C2(11)、N-C3(19)、N-C4(6)、N-C5(6)、N-C7(6) | **48** | N2（N-C2）、N3（N-C3/N-C4）、N1（N-C5）、N4（N-C7） | N-C5 依赖 N-C1..N-C4；N-C7 依赖 Q-C1 |
| **LB-2** | B-C1(8)、B-C5(11)、DM-C1(10)、SCH-C1(6)、IO-C1(8)、C-C2(5)、C-C3(6)、B-C9(1)、PERF-C1(6)、PAR-C1(6) | **67** | B1（B-C1、IO-001/007、DM-004/009、SCH-003/006）、B3（B-C5）、C2（DM-001/010、C-C2）、H1（DM-002/003/005..008）、C1（SCH-001/002/005）、C3、B6、Q1/A0/N1/N4/B4（PERF/PAR 按任务行）、C4（IO-002/008）、N1（IO-003..006、SCH-004） | 多仓包按任务行拆；**PERF-C1 含 PF-004 1（`listed-blocked`，计入覆盖、不计入扣减后计数）**；文件级核对未执行 |
| **LB-3** | B-C2(13)、B-C3(13)、B-C4(7)、B-C1a(1)、B-C8(1)、B-C6(32)、B-C7(5)、C-C4(9)、C-C2a(1)、C-C6(1)、C-C5(17)、C-C7(1)、C-C8(1)、B-C10(1)、SOL-C1(8) | **111** | B2（B-C2/B-C3）、B3（B-C4/B-C10）、B1（B-C1a/B-C8）、B4（B-C6）、B5（B-C7）、C4、C2（C-C2a/C-C6）、C5（C-C5）、C6、N4（SOL-C1） | **111 含 SOL-C1 8（未立项，计入覆盖、不计入扣减后计数）**；B4 的 PF-004(1) 在 LB-2 的 PERF-C1 记账（计入覆盖、不计入扣减后计数） |
| **LB-4** | AI-C1(8)、SEC-C1(10) | **18** | B5（AI-001..007）、C5（AI-008）、H1（SEC-001/002/003/005；SEC-010 登记不排产）、A0（SEC-004/006/007/009）、Q1（SEC-008） | **SEC-C1 非 deferred 5（SEC-001..005）/ deferred 5（SEC-006..010）**；deferred 计入覆盖、不计入扣减后计数；B-C7 Harness 已计；C-C5 AI UI 已计；DM/SCH/IO 收口不再计 |
| **LB-5** | QN-C1(8) | **8** | C2（QN-001/002/003/005/007）、Q1（QN-004/008）、C5（QN-006） | AI 子任务含在 AI-C1；PERF/PAR/STF 已在前面波次 |
| **未进入波次** | TF-C1(6) | **6** | N1（4）、N2（2） | `listed-blocked`、未立项；在 330 总量中保留，但不计入扣减后计数 |
| **合计** | — | **330** | — | 72+48+67+111+18+8+6 = **330**；其中波次覆盖 **324**、TF-C1 6 行在波次外；扣减后计数 **310**（非可开工数；见下） |

**负载读数（覆盖 vs 扣减后计数，必须分开）**：

- **波次覆盖行数（含未立项/deferred/blocked 行）** = 72+48+67+111+18+8 = **324**；加上未进入波次的 TF-C1 6 行 = **330**。覆盖率不等于可开工率；扣减后计数也不是可开工数。
- **扣减后计数（含治理预备；非可开工数）** = 324 − SOL-C1 8（未立项）− SEC-006..010 5（deferred）− PF-004 1（`listed-blocked`）= **310**。未计入合计 20 = TF-C1 6 + SOL-C1 8 + SEC-006..010 5 + PF-004 1；330 − 20 = 310；再按产品实现口径扣除 LGL-C1 6 得 **304**（见下条）。**310/304 仍含 `listed-blocked` 行，不是可开工数**：按 `phase1-task-registry.json` 的 `phase1Status` 复算（330 行中 `listed-blocked` 共 86 行，减去不在 310 内的 TF-C1 6、SOL-C1 8、PF-004 1），310 内残余 `listed-blocked` **71 行**（LGL-C1 6 + 非 LGL 65，如 X-001/002/003/006/007/008/009、Q-002..005/007、C-005/007..011 等）；304（再扣 LGL-C1 6）内残余 **65 行**。
- **PF-004 口径**：PF-004（PERF-C1，B4）`phase1Status=listed-blocked`、`TBD-BM`、未实测；在本表中**计入覆盖 1 行、不计入扣减后计数**。若未来 PF-004 解除 blocked，扣减后计数才相应 +1（仍非可开工数）。
- **LGL-C1 口径**：LGL-C1 6 行为 `listed-blocked`（Legal 未闭合）。本表将其计入覆盖 324，作为**治理预备**（Register/处置草案）可开展，但不构成 Legal 结论、不构成产品实现；若按“产品实现”口径再扣 LGL 6，则 310 − 6 = **304**（304 内仍残余 65 行 `listed-blocked`，非可开工数）。
- **SEC-C1 口径**：SEC-C1 10 行中 SEC-001..005 为 5 行（非 deferred）；SEC-006..010 为 `deferred`（assignment `:172`“仅登记”），计入覆盖、不计入扣减后计数。
- **SOL-C1 口径**：SOL-C1 8 行为 `listed-blocked`/未立项，已从 LB-3“可并行包集”移除；仅计入 330 总量与覆盖行数，不计入扣减后计数。
- 最大单包在 LB-3：B-C6 32 行（B4）；加上 LB-2 PERF-C1 中的 PF-004 1 行为槽位 33 行。LB-3 也是包级覆盖行数最高波次（111，含 SOL 8）。
- 波次内并行度不是“包数”，而是“文件不相交且前置完成的包数”；文件级核对**未执行**。
- 槽位总量与瓶颈（B4 33、N1 27、B2 26、B3 19、C5 19、Q1 18；N4 21 含 SOL 8、扣减后 13）见 `A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md` §2.2/§4；本表不重复排期，也不把多槽包整包计给单槽。

**场景引用与合并/拆包选项摘要**（详见 STF-002 §3/§4，不在此排期）：

- **S19 满编 / S21 治理-QA 独立 / S8 8 人 / S4 4 人**：本表只提供波次覆盖与扣减后计数口径；S8/S4 是算术/容量下界，文件级不相交未核对，不是可执行计划。
- **拆包优先**：B-C6（B4）按 Mate IR / BOM / 干涉 / 性能拆任务行；N-C1/N-C5/TF 分离；B-C2/B-C3 按 API 家族拆；C-C5 拆装配 UI / AI UI / C-070 证据；Q1 保持独立。
- **合并限制**：仅在文件/目录不相交且主槽唯一的包之间合并；A0/Q1 不得与实现合并签收；B4/B6/C6 的负载差不能靠“并行计划”掩盖。
- **后置选项**：BOM/干涉、AI UI、C-070 证据可在前置不满足时后置，但不得砍验收或把后置写成已完成。

---

## 4. 采购/许可里程碑（触发式，不是日期）

> 本节把 STF-003 的许可触发条件嵌入依赖波次：**采购/许可动作必须发生在受影响实现开工之前**，但里程碑本身不写日期、不承诺采购。所有状态为“未询价/未启动/未闭合”。

| 里程碑 | 触发条件（何时必须启动） | 前置/决策门 | 受影响包/任务 | 状态 |
|---|---|---|---|---|
| **ML-1 许可 Register 与未授权处置** | X-005/LGL-001/002 开工；native 能力台账建立前 | LGL-001/002（`listed-blocked`）；X-005；Legal 书面 | N-C1 能力台账、N-C3/N-C4 未授权 op、IO-003..006 | 未开始；Legal 未闭合 |
| **ML-2 ACIS 公开发布许可** | 对外分发含 ACIS 的 MS 产物前 | LGL-001/002 + Legal（再分发/通知/出口）+ Release 门 | 发布产物、Release manifest/SBOM | 未确认；无法务书面结论 |
| **ML-3 ACIS InterOp/STEP/healing 采购** | STEP/精确导入立项前；**须在 STEP 实现开工前完成 Legal + 采购门** | LGL-002/005；ADR-G0-07/ADR-MAP-11；Legal | IO-C1、N-C2..N-C4 相关格式门 | 未授权/未接线/未询价 |
| **ML-4 GPL/on-prem 姿态** | on-prem/客户端交付形态或 GPL 产物进入发布物 | LGL-004；SOL-007；Legal/Release | libslvs、PlaneGCS、OndselSolver 相关后端 | `listed-blocked`；未询价 |
| **ML-5 商业求解器兜底** | NS-007/008 benchmark/稳定性/覆盖不达标，经 Owner/ARB 阈值 | LGL-005；Owner/ARB | N-C6/N-C7、SOL-C1 | 未询价/未启用 |
| **ML-6 DWG/ODA** | DWG 范围批准（S4E-01/S4E-08） | LGL-005 + Legal + 采购 | IO-C1/DWG 相关（S4E） | `blocked-license`；未询价 |
| **ML-7 商业互操作/OCCT** | ADR-MAP-11 路线 (c)/(b) 评估启动 | ADR-MAP-11 + LGL-005 | IO-C1/STEP 互操作 | 未评估/未询价 |
| **ML-8 SBOM/notice/合规发布门** | 每次 release candidate | LGL-006；X-008；Release owner | 全部发布产物 | 未执行 |

**联动规则**：

1. **Legal 先于实现**：ML-3/ML-6 的 Legal + 采购门必须在对应实现开工前关闭；未关闭时仅可做 fail-closed/负例，不得接假入口。
2. **无预算自动采购**：里程碑触发不等于采购决定；仍需 Owner 批准与 STF-003 科目；本文件不写金额。
3. **不写日期**：里程碑以“开工前/发布前/候选前”表达；不写日历日期或采购周期。
4. **引用 LGL-005**：商业兜底/采购路径按 LGL-005 验收口径（`phase1-task-registry.json:8720`）；STF-004 不再是 LGL-004 的前置（`phase1-task-registry.json:9133`）。

---

## 5. 并表后重算 330 行容量（当前不重算、不扩容）

### 5.1 当前口径

- canonical 46 包 / 330 行 / 331 展示 / 19 槽；本文件 §2/§3 的波次与负载均按此口径。
- 候选 49/354 未并表（D-CAND-01=C，`phase1-decisions.json:75-94`）；M15 的 S/V1/F/H/R/M/E 切片未并入 registry，不计数（`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:7`、`:294-309`）。
- 当前**不重算、不扩容**：330 不变；不把 49/354 当 canonical；不把 M15 当计数。

### 5.2 并表后的重算规则（未来触发，未执行）

1. **触发**：候选正式并入（D-CAND 改为 A/B），或 M15 切片/新任务正式并入 registry，或包/任务行/`primarySlot` 变更。
2. **重算内容**：
   - 46→49、330→354、295/319 基础 ID、35 子任务；
   - 19 槽负载、层 span/峰值（当前 pending，`phase1-decisions.json:907`）；
   - 331 展示差（若 C-024 双展示规则不变，差仍为 1；否则重算）；
   - §3 波次负载表（包级首次进入/多槽拆分）；
   - 354 节点依赖图重跑，确认 0 个新非平凡 SCC（`phase1-decisions.json:94`）；
   - 瓶颈表与场景倍数（STF-002 §4）。
3. **同步更新**：`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`、registry、STF-001/002/004 同批更新；不得单改一份造成口径漂移。
4. **仍不承诺日期**：重算是容量模型刷新，不是排期、不是工期承诺、不是资源承诺。
5. **未执行**：本轮未并表，故所有重算**未执行**。

---

## 6. 关联任务与验收对照（STF-004）与不宣称

**不宣称**：

- 不承诺任何日历日期、工期、里程碑日期或交付时间；
- 不承诺预算、采购、许可或供应商动作；
- 不宣称 L0–L21 已获 CCB 批准（D-WAVE-01 状态 `PENDING_CCB`）；
- 不宣称 Gate/Stage/Release 已推进或已完成；
- 不宣称包级文件不相交已核对（未执行）；
- 不宣称 TF-C1/SOL-C1 已立项或可执行；
- 不把 LB 波次当作 W0–W6 或执行顺序的替代。

| 验收点（STF-004） | 本文对应章节/结论 | 状态 |
|---|---|---|
| 依赖波次/资源负载/采购许可里程碑 | §2 LB-0..LB-5 + 显式依赖链 + M15 叠加；§3 覆盖 324 / 扣减后计数 310（产品实现口径 304；非可开工数）/ 总量 330；§4 ML-1..ML-8 | 满足（E0 模型） |
| 明确不承诺日期 | §0、§1、§4、§6；全文无日历日期/工期 | 满足 |
| 并表后重算 330 行容量 | §5：当前不重算；并表规则与触发明确；未执行 | 满足（规则） |
| Gate 顺序授权仍是前置 | §1 第 4 条；Gate 快照引用；M15 不改变 Gate | 满足 |
| notes：不写日历日期；不再作为 LGL-004 前置；消费 STF-002 量级 | §0、§3、§4 第 4 条；引用 STF-002 负载模型 | 满足（未执行） |

**未执行**：排期评审、文件级不相交核对、slot×wave 峰值重算、Owner/CCB 对 D-WAVE-01 的批准、询价/Legal/采购、任何 Gate/Release 动作，均**未执行**。本文件为 A0 工程侧依赖/采购联动模型（E0），不构成排期、预算、采购或 Gate 结论。

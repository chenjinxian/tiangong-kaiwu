# 玄镜CAD 团队工作安排（子项目 / 模块 / 分层 / 依赖）

> **用途**：按人派工。每个工作包只有一个主槽位、一个主仓、一个负责人；包内任务默认串行；跨仓协作只走 X 接口项。
>
> **基线**：canonical **46 工作包 / 330 行 = 295 基础 ID + 35 子任务 / 19 实现槽位**。本文按包派工，不重复 330 行任务验收文本；逐任务标题、依赖、验收、证据回查 `docs/superpowers/specs/phase1-task-registry.json`。
>
> **状态**：任务理清阶段（Proposed）。未开工、未排期、未批准 AIRR/ADR、无 E0–E4 证据；Gate 不变。里程碑是目标口径，不是日期承诺。
>
> **旧文档**：`PROJECT-WORK-BREAKDOWN-DETAILED-2026-12-12.md` 保留为参考；团队派工以本文为准。

---

## 1. 一页总览

| 子项目 | 目标 | 模块 | 包/任务 | 主槽位 | 主仓 | 完成判据（目标） |
|---|---|---|---|---|---|---|
| **SP1 契约与治理** | shared 唯一契约、版本/冻结、跨仓接口、治理/人员 | M01、M14 | 7 / 34 | C1、A0 | shared + 跨项目 | 契约 v1 + 双端配对 + 冻结/评审记录 |
| **SP2 内核与求解器** | ACIS 授权内封装、SolidKernel、SolverCore | M02、M03、M14（TF） | 9 / 79 | N1–N4 | imodel-native | ctest/conformance + fail-closed + 交付 provenance |
| **SP3 建模后端** | Evaluator、草图、特征、树、装配后端 | M04–M08 | 8 / 86 | B1–B4 | luban-backend | E2 + undo/失败零写 + 每特征证据 |
| **SP4 AI 建模** | MCP + Harness，复用同一工具面 | M09 | 2 / 13 | B5 | backend + web | MCP/Harness e2e + HITL 拒绝路径 |
| **SP5 数据与文档** | Hub、文档/版本、schema、导入导出 | M10 | 4 / 31 | H1、C1、B1、C2、C4、N1 | hub + backend/native/web | Hub API 冻结 + relational e2e + checkpoint/restore |
| **SP6 前端与交互** | 壳、Viewer/Editor、草图/特征/树/装配/AI UI、材质/配置 | M05–M09 UI、M11 | 10 / 43 | C2–C6、B3、B6 | web/editor/viewer（+ B-C9/B-C10 后端） | E3 UI + artifact-mode + 无第二渲染器 |
| **SP7 质量与证据** | 测试、证据、CI、性能、Parity | M12 | 4 / 28 | Q1 | QA / docs/parity | 独立 E2/E3 + evidenceId + 门建议包 |
| **SP8 安全与合规** | 单写者安全、Legal/许可 | M13 | 2 / 16 | A0、H1、Q1 | hub/web/backend/docs | SEC 基线 + LGL 书面结论 + fail-closed |
| **合计** | — | 14 模块 | **46 / 330** | **19 槽** | — | — |

**任务前缀**：`N`=imodel-native；`NS`=SolverCore；`B`=luban-backend；`C`=web/editor/viewer；`H`=imodelhub-services；`DM/SCH/IO`=数据/文档/互操作；`AI`=AI 建模；`SEC/LGL`=安全/合规；`TF/STF/X`=内核预研/人员/跨仓接口。

**人数口径**：19 槽 = 19 个可并行的成员角色。人多时按包拆；人少时只能合并互不共享文件的包，主槽位和主包仍唯一。A0/Q1 是横向角色，不写产品代码。

---

## 2. 分层与依赖

### 2.1 架构分层

| 层 | 模块 | 子项目 | 跨层边界（只许走冻结接口） |
|---|---|---|---|
| L1 契约层 | M01 | SP1 | X-001 shared 版本列车；X-010 registry；C-003a–h |
| L2 内核/求解器层 | M02、M03 | SP2 | X-002 native op；X-006 SolverCore |
| L3 执行平台层 | M04 | SP3 | C-003a–d；B-C1 evaluator/EditTxn |
| L4 建模域层 | M05、M06、M07 | SP3（后端）+ SP6（UI） | C-004 草图 IR；C-007/C-008 manifest/parser/forms；C-C1a 树契约 |
| L5 装配/AI 层 | M08、M09 | SP3/SP4（后端）+ SP6（UI） | C-003f/C-005/C-006 装配；X-007 MCP schema |
| L6 前端/数据层 | M10、M11 | SP5 + SP6 | X-003 Hub API；RPC/DTO；iTwin WebGL |
| L7 横切门禁层 | M12、M13、M14 | SP1/SP7/SP8 | X-005 许可；X-008 发布配对；X-009 证据；SEC/LGL fail-closed |

### 2.2 产品模块 DAG（唯一拓扑权威）

`A -> B` 表示 **B 依赖 A**；共 21 条边、0 个非平凡 SCC。

```text
M01 -> M02 / M03 / M04 / M10
M02 -> M06 / M08
M03 -> M05 / M08
M04 -> M05 / M06 / M07 / M08 / M09 / M11
M05 -> M06
M06 -> M07 / M08 / M09
M07 -> M08
M08 -> M09
M10 -> M11
```

> M12/M13/M14 是横切门禁/证据反馈，不进入产品 DAG。任务执行层是 L0–L21；M0–M5 只是报告里程碑。

### 2.3 跨子项目接口（X 项）

| 接口 | 产出 | 消费 | 内容 | 冻结条件（目标） |
|---|---|---|---|---|
| **X-001** | SP1 / C1 | 全部 | shared 版本列车、冻结、双端配对 | C-003a–d + X-010 评审 |
| **X-002** | SP2 / N1 | SP3、SP5 | native op schema、SolidKernel 语义、交付契约 | N-010/011/012 + N-301/302 |
| **X-003** | SP5 / H1 | SP3、SP6 | Hub API、文档/版本/checkpoint | H-002..006 |
| **X-004** | SP1 / A0 | SP6 | iTwin fork 同步、重建、link 消费 | 导出变更 + viewer dist 重建 |
| **X-005** | SP8 / A0 | SP2、SP3 | ACIS 许可/模块处置、未授权能力 | LGL-001/002 书面结论 |
| **X-006** | SP2 / N4 | SP3 | SolverCore 接口、后端、替换判据 | NS-001/002 v0 |
| **X-007** | SP1 / C1 | SP4 | MCP schema、工具清单 | C-009 + X-007 冻结 |
| **X-008** | SP1 / A0 | 全部 | shared→backend→web、native→backend 发布配对 | 版本一致 + 回归 |
| **X-009** | SP7 / Q1 | 全部 | 证据格式、真栈、CI 门 | Q-001 + X-009 |
| **X-010** | SP1 / C1 | SP2、SP3 | Onshape registry 基线 | C-001/C-003e |

---

## 3. 子项目派工

> 表头说明：`包（模块/槽/仓）` 给出唯一归口；`任务` 是包内行数 + taskId；`前置` 是开工前必须就绪的包/接口。包内任务默认串行；只有文件不相交才可并行。

### 3.1 SP1 契约与治理（7 包 / 34 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **C-C0**（M01/C1/shared） | 0：包级矩阵 | — | M0 | C-C0 147 行能力矩阵与覆盖维护；任务落在 C-C1 |
| **C-C1**（M01/C1/shared） | 20：C-001..012 + C-003a..h | — | M0–M2 | shared 契约与生成器：FeatureOp v2、身份、端口、历史、manifest、装配、版本、审计 |
| **C-C1a**（M01/C1/shared） | 2：C-024、C-026 | C-C1 | M0–M2 | 特征树 9 类/5 态、read DTO、编辑契约；C-024 UI 由 C2 消费 |
| **A-C0**（M14/A0/跨项目） | 0：包级 | — | M0–M5 | ADR/CCB/冻结矩阵/架构评审/版本列车 |
| **X-C1**（M14/A0/跨项目） | 4：X-001、X-002、X-008、X-010 | C-C1、N-C1 | M0–M1 | shared/native/registry 接口与发布配对 |
| **X-C2**（M14/A0/跨项目） | 4：X-004..007 | C-C1、N-C6/N-C7 | M0–M1 | iTwin fork、ACIS 许可、SolverCore、MCP schema 接口 |
| **STF-C1**（M14/A0/docs） | 4：STF-001..004 | —（LGL 输入） | M0 | 19 槽人员/容量/预算/排期模型 |

### 3.2 SP2 内核与求解器（9 包 / 79 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **N-C1**（M02/N1/native） | 11：N-001..003、N-010..017 | X-C1/X-C2 | M0–M1 | 许可/能力台账、构建基线、SolidKernel v2、op 协议、gate、身份、SAB、facet、线程、握手 |
| **N-C2**（M02/N2/native） | 11：N-101..109、N-126、N-132 | N-C1 | M1–M2 | primitive/boolean/intersection/euler/extrude/revolve/sweep/skin/cover/split/surface |
| **N-C3**（M02/N3/native） | 19：N-110..123、N-127..129、N-134、N-136 | N-C1、N-C2 | M1–M2 | fillet/chamfer/shell/offset/thicken/direct/warp/defeature/repair/heal/stitch/HLC/draft/rib/hole/imprint/thread |
| **N-C4**（M02/N3/native） | 6：N-124、N-125、N-130、N-131、N-133、N-135 | N-C1..N-C3 | M1–M2 | query/facet/mass/curve/sheet/Polyhedra |
| **N-C5**（M02/N1/native） | 6：N-201..204、N-301..302 | N-C1..N-C4、X-C1 | M2 | oracle/conformance/CI/内核基线/交付 |
| **N-C6**（M03/N4/native） | 6：NS-001..006 | — | M0–M1 | SolverCore 统一接口 + 2D/3D 适配器 |
| **N-C7**（M03/N4/native） | 6：NS-007..012 | N-C6、Q-C1、X-C2 | M1–M2 | 语料/benchmark/交付/自研求解器/差分 |
| **SOL-C1**（M03/N4/native） | 8：SOL-001..008 | N-C6、N-C7 | M1–M3 | 自研求解器路线/原型/替换判据（未立项） |
| **TF-C1**（M14/N1–N2/私有内核） | 6：TF-001..006 | LGL-C1、N-C1、N-C5 | M0–M2 | 第二内核 ADR/M1、SAB、双后端、迁移/回滚（未立项） |

### 3.3 SP3 建模后端（8 包 / 86 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **B-C1**（M04/B1/backend） | 8：B-001、B-010..016 | C-C1、H-C1、X-C1 | M2 | FeatureOp v2、ordered evaluator、多输出、preview/commit、EditTxn/undo、typed history、错误模型 |
| **B-C5**（M05/B3/backend） | 11：B-002、B-122..125、B-140..144、B-142a | B-C1、C-C1、N-C2、N-C4、N-C6 | M2–M3 | 草图 IR/2D 集成/约束尺寸/外部引用/变量/区域端口 |
| **B-C2**（M06/B2/backend） | 13：B-101..110、B-145..147 | B-C1、B-C5、N-C2..N-C4 | M3 | 实体核心特征：extrude/revolve/sweep/loft/boolean/split/hole/pattern/mirror/transform/enclose/plane/helix |
| **B-C3**（M06/B2/backend） | 13：B-111..121、B-148..149 | B-C1、B-C2、N-C3 | M3 | fillet/chamfer/shell/draft/rib/thicken/face blend/直接编辑/body draft/thread |
| **B-C4**（M06/B3/backend） | 7：B-126..132 | B-C1、N-C2、N-C4 | M3 | 曲面/曲线/钣金/框架/MBD |
| **B-C1a**（M07/B1/backend） | 1：B-017 | B-C1 | M2–M3 | 特征树编辑后端 |
| **B-C8**（M07/B1/backend） | 1：B-018 | B-C1、N-C4 | M2–M3 | 建模编辑后端 |
| **B-C6**（M08/B4/backend） | 32：B-003、B-150..157 + 23 子任务 | B-C1、B-C2/B-C3、N-C4、N-C6、N-C7、C-C1 | M3–M4 | 装配 occurrence/Mate/Relations/BOM/干涉/性能 |

### 3.4 SP4 AI 建模（2 包 / 13 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **B-C7**（M09/B5/backend） | 5：B-160..163、B-170 | B-C1、B-C2、B-C3、C-C1 | M3–M4 | MCP 只读/写+HITL、Harness、AI 评测/安全、真栈证据 |
| **AI-C1**（M09/B5/backend+web） | 8：AI-001..008 | B-C7、C-C1、H-C1、Q-C1、SEC-C1 | M4–M5 | 模型网关/key/成本/注入防线/记忆/MCP 认证/eval/工具权限矩阵 |

### 3.5 SP5 数据与文档（4 包 / 31 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **H-C1**（M10/H1/hub） | 7：H-001..006、X-003 | — | M0–M2 | Hub API、checkpoint/storage/webhook/ACL/typed tabs |
| **DM-C1**（M10/C2、H1、B1/hub+web+backend） | 10：DM-001..010 | H-C1、C-C1、X-C1 | M2–M3 | 文档中心/搜索/文件夹/回收站/版本/checkpoint/自动保存/分享 |
| **SCH-C1**（M10/C1、B1、N1/shared+backend+native+hub） | 6：SCH-001..006 | H-C1、N-C1、DM-C1、C-C1 | M2–M3 | schema 版本门、fixture、迁移/回滚、BIS additive |
| **IO-C1**（M10/B1、C4、N1/backend+native+web） | 8：IO-001..008 | H-C1、N-C1..N-C4、C-C1 | M2–M3 | ImportExportJob/SPI、DXF/STL/OBJ/3MF、许可格式门 |

### 3.6 SP6 前端与交互（10 包 / 43 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **C-C3**（M05/C3/web） | 6：C-030..035 | C-C1、C-C2 | M2–M3 | 草图创建/编辑/约束/尺寸/外部引用 UI |
| **C-C4**（M06/C4/web） | 9：C-040..048 | C-C1、C-C1a、C-C2 | M3 | 特征/布尔/阵列/圆角/直改/变量/曲面/钣金/MBD 对话框 |
| **C-C2a**（M07/C2/web） | 1：C-027 | C-C1a | M3 | 特征树编辑 UI |
| **C-C6**（M07/C2/web） | 1：C-028 | C-C1a、C-C4 | M3 | 建模编辑 UI |
| **C-C5**（M08/C5/web） | 17：C-050..052、C-060/061、C-070 + 11 子任务 | B-C6、C-C1、C-C2 | M3–M4 | 装配 UI + AI 面板/HITL UI + C-070 证据；C-060/061 归 M09，C-070 归 M12 |
| **C-C2**（M11/C2/web+editor+viewer） | 5：C-020..023、C-025 | C-C1、X-C1 | M1–M2 | Web 壳/typed tabs/RPC/Editor/Viewer/生成表单 |
| **B-C9**（M11/B6/backend） | 1：B-019 | B-C1 | M2 | 材质/外观后端（iTwin WebGL） |
| **B-C10**（M11/B3/backend） | 1：B-020 | B-C1、B-C6 | M3 | 配置/在上下文后端 |
| **C-C7**（M11/C6/web+viewer） | 1：C-029 | C-C2 | M3 | 材质/外观/渲染 UI |
| **C-C8**（M11/C6/web） | 1：C-036 | C-C1a、C-C4 | M3 | 配置/在上下文 UI |

### 3.7 SP7 质量与证据（4 包 / 28 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **Q-C1**（M12/Q1/跨项目） | 8：X-009、Q-001..007 | —（语料依赖 N-C5/N-C7） | M0–M5 | 测试策略、语料、harness、真栈 e2e、CI、证据 |
| **QN-C1**（M12/C2、Q1、C5/web+QA） | 8：QN-001..008 | C-C2、C-C5 | M4–M5 | i18n/a11y/可用性/遥测/文档/支持/错误恢复/NFR 门 |
| **PERF-C1**（M12/Q1、N1、N4、B4/跨项目） | 6：PF-001..006 | N-C2..N-C5、B-C2/B-C3/B-C6、C-C1a/C-C2a | M2–M5 | 36 项 benchmark、基准机/协议、回归门 |
| **PAR-C1**（M12/A0、Q1/docs） | 6：PAR-001..006 | C-C1、C-C2、C-C5、B-C6、N-C6、N-C7 | M2–M5 | 147/48 行 parity 证据、账本规则、审计 |

### 3.8 SP8 安全与合规（2 包 / 16 行）

| 包（模块/槽/仓） | 任务 | 前置 | 里程碑 | 交付 |
|---|---|---|---|---|
| **SEC-C1**（M13/H1、A0、Q1/hub+web+backend） | 10：SEC-001..010 | H-C1、B-C1、B-C7、Q-C1、X-C1 | M2–M4 | 认证/会话/写租约/审计/密钥/HTTP 基线；SEC-006..010 仅登记 |
| **LGL-C1**（M13/A0/docs+Legal） | 6：LGL-001..006 | N-C1、N-C3、N-C4、SOL-C1、X-C1、X-C2 | M0–M3 | ACIS Register、未授权能力处置、NODS、GPL/on-prem、合规发布门 |

---

## 4. 19 槽位派工

| 槽位 | 主 SP | 主包 | 兼做 | 行数 | 层跨度 | 派工要点 |
|---|---|---|---|---:|---|---|
| **A0** | SP1/SP8 | A-C0、X-C1、X-C2、STF-C1 | LGL-C1、SEC-004/006/007/009、PAR-001/005 | 25 | L0–L15 | 只出治理/接口/许可/人员工件，不写产品代码 |
| **N1** | SP2 | N-C1、N-C5、TF-C1（4/6） | IO-003..006、SCH-004、PF-002 | 27 | L0–L14 | native 基础+交付+私有内核预研；先 N-C1，后 N-C5/TF |
| **N2** | SP2 | N-C2、TF-C1（2/6） | TF-003/005 | 13 | L5–L13 | 基础实体/布尔/扫掠，按 API 家族串行 |
| **N3** | SP2 | N-C3、N-C4 | — | 25 | L5–L6 | 域 op 最密集；先 N-C3 后 N-C4 |
| **N4** | SP2 | N-C6、N-C7、SOL-C1 | PF-003 | 21 | L0–L10 | 求解器接口/适配器/语料；SOL 未立项 |
| **B1** | SP3 | B-C1、B-C1a、B-C8 | DM-004/009、IO-001/007、SCH-003/006 | 16 | L1–L10 | evaluator + 树/编辑后端；FeatureOp v2 产品化门 |
| **B2** | SP3 | B-C2、B-C3 | — | 26 | L9–L11 | 21 行集中 L10，特征逐个放行 |
| **B3** | SP3 | B-C4、B-C5、B-C10 | — | 19 | L1–L11 | 草图/高级特征/配置，跨度大 |
| **B4** | SP3 | B-C6 | PF-004 | 33 | L1–L11 | 装配后端 32 行 + 性能；先 Mate IR 后 BOM/干涉 |
| **B5** | SP4 | B-C7 | AI-C1（AI-001..007） | 12 | L7–L18 | MCP 只读→写+HITL→Harness→eval；AI-008 在 C5 |
| **B6** | SP6 | B-C9 | — | 1 | L7 | 材质/外观后端 |
| **C1** | SP1 | C-C0、C-C1、C-C1a | SCH-001/002/005 | 25 | L0–L7 | shared 契约根；C-024 契约部分 |
| **C2** | SP6 | C-C2、C-C2a、C-C6 | DM-001/010、QN-001/002/003/005/007 | 15 | L0–L9 | 壳/树 UI/编辑 UI；C-024 UI 部分 |
| **C3** | SP6 | C-C3 | — | 6 | L3–L5 | 草图 UI |
| **C4** | SP6 | C-C4 | IO-002/008 | 11 | L2–L8 | 特征对话框 |
| **C5** | SP6 | C-C5 | AI-008、QN-006 | 19 | L3–L20 | 装配/AI UI + C-070 证据；跨度最大 |
| **C6** | SP6 | C-C7、C-C8 | — | 2 | L1/L4 | 材质/配置 UI |
| **H1** | SP5 | H-C1 | DM-002/003/005/006/007/008、SEC-001/002/003/005（SEC-010 登记不排产） | 17 | L0–L15 | Hub 主入口；SEC 基线 |
| **Q1** | SP7 | Q-C1 | SEC-008、QN-004/008、PF-001/005/006、PAR-002/003/004/006 | 18 | L0–L21 | 独立 QA/证据；实现者不得自证 |

> 行数为官方槽位负载；因 C-024 在 C1/C2 双展示，槽位合计为 331 个展示分配、唯一任务仍 330 行。A0/Q1 不是实现仓；B5/C2/C5 的兼做项是任务级消费，不改变包归口。

---

## 5. 开工顺序（M0–M5 / L0–L21）

| 阶段 | 层带 | 先开工（包） | 交接/出口（目标） |
|---|---|---|---|
| **M0 治理/契约/基线** | L0–L2 | SP1：C-C1、C-C1a、X-C1、X-C2、A-C0、STF-C1；SP2：N-C1、N-C6；SP5：H-C1；SP7：Q-C1；SP8：LGL-C1 | 契约 v0、许可 Register、native/solver/Hub 基线、证据模板 |
| **M1 内核/求解器接口** | L3–L5 | SP2：N-C1..N-C7；SP1：X-001/X-002/X-010；SP7：Q-C1 语料/基准协议 | op schema v2、SolidKernel 语义、SolverCore v0 + ≥1 个 2D/3D 适配器 |
| **M2 evaluator/Hub/数据契约** | L6–L8 | SP3：B-C1、B-C5；SP5：H-C1、DM-C1、SCH-C1、IO-C1；SP6：C-C2、C-C3、B-C9；SP7：PF/PAR 基线 | evaluator 影子链、Hub/数据契约、草图后端、Web 壳 |
| **M3 特征/树/装配/MCP 写** | L9–L11 | SP3：B-C2、B-C3、B-C4、B-C1a、B-C8、B-C6；SP4：B-C7；SP6：C-C4、C-C2a、C-C6、C-C5、C-C7、C-C8、B-C10；SP2：N-C5、SOL-C1 | 首批特征、树子集、装配后端、MCP 写+HITL |
| **M4 Harness/AI 安全/单写者安全** | L12–L15 | SP4：B-C7 Harness、AI-C1；SP8：SEC-C1；SP6：C-C5 AI UI；SP5：DM/SCH/IO 收口 | Harness/eval、权限矩阵、SEC-003/004/005 |
| **M5 AI eval/质量门** | L16–L21 | SP4：AI-001/003/005/006/007；SP7：QN-C1、PERF-C1、PAR-C1；SP1：STF-C1 收口 | AI eval、NFR/性能/Parity 证据；只出 Gate 建议包 |

> 同一包可跨多个 M；包内任务串行。层号小不等于可开工：仍需前置包、AIRR/ADR、接口冻结和 Owner 授权。

---

## 6. 派工规则

1. **一人一槽，一包一主**：每个包只归一个主槽位；同包内默认串行。要并行，先证明文件不相交。
2. **跨仓只走 X 项**：不得直接改对方仓、对方 shared/native/Hub/UI 文件；跨仓需求由 A0 冻结并配对。
3. **先论证后编码**：新特征、新 op、新 schema、新 RPC、新渲染/求解器接口先 AIRR/ADR；未批准只做设计、模板、负例。
4. **许可 fail-closed**：未授权 ACIS 能力只做 fail-closed/负例，不接假入口，不计入 conformance。
5. **E2/E3 独立签收**：实现者不能自证；真栈 e2e 由 Q1/独立 runner 执行；`covered`、`gap 0`、`catalog-only` 不等于 `supported`/`full`。
6. **候选不派工**：24 个候选（SKD/ORC/AUD + 8 个新 ID）未并表（D-CAND=C）；不得进入 19 槽负载或本表计数。
7. **当前不开工**：Owner 明确“进入开发”前，不写产品代码、不跑实现测试、不 commit/push。

---

*本文是团队派工入口（Proposed）。任务总量、包归口与槽位负载引用 canonical 登记册；不替代 AIRR/ADR/CCB/ARB，不构成实现授权或 Gate 结论。*

# A0-STF-001：19 槽角色画像与 P-SUP 补充包设计（A0 提案）

> **日期**：2026-12-14
> **槽位**：A0（STF-C1 / SP1、SP8）
> **状态**：A0 设计提案（E0）；registry 状态 `listed`；待 Owner 确认。**非冻结、非批准、非排期、非预算承诺、非法律意见、非人事任命。**
> **关联任务**：STF-001（`docs/superpowers/specs/phase1-task-registry.json:9045-9067`）
> **证据等级**：E0（文档与治理模型）。本文件未执行任何评审、测试、询价、Legal 结论或角色任命。

## 0. 口径与事实基线

| 事实 | 值/口径 | 来源 |
|---|---|---|
| canonical 规模 | 46 工作包 / 330 行 = 295 基础 ID + 35 子任务 / 19 实现槽位 | `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:5` |
| 槽位负载 | 19 槽展示分配合计 331；唯一任务 330（C-024 在 C1/C2 双展示） | `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:201` |
| 人数口径 | 19 槽 = 19 个可并行的成员角色；人少时只能合并互不共享文件的包，主槽位和主包仍唯一；A0/Q1 横向，不写产品代码 | `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:32` |
| STF-C1 目标 | 19 槽人员/容量/预算/排期模型 | `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:99` |
| STF-001 验收 | 19/19 槽有角色画像；P-SUP-01..09 有职责/KPI/边界；补充包不拥有产品文件；不写人名/日期 | `phase1-task-registry.json:9056` |
| STF-001 notes | 仅文档；Owner 文档/方向批准（第二轮）；未排期；无预算 | `phase1-task-registry.json:9061` |
| P-SUP 现状 | **当前树中无任何 P-SUP 定义**，仅 registry 标题与验收两处提及 | `phase1-task-registry.json:9046`、`:9056`（本文件编写时全仓检索仅此两处） |
| 单人治理缺口 | X-35..X-40/X-43 为单人 CCB/ARB 签署例外（Owner 签署），仅覆盖指定 CCB 条目；X-41/X-42 为数据迁移/lint 债务登记；均不得扩展，不得宣称多人治理 | `docs/architecture/EXCEPTIONS.md:46-54` |
| 技术与许可缺口 | X-07（native 握手/入口残余，仍 open）、X-08（libslvs GPL-3.0-only，仅纯云 SaaS 姿态） | `EXCEPTIONS.md:16-17` |
| 本文件边界 | 只设计角色画像与治理补充包；不新增实现槽、不改 19 槽/46 包/330 行、不改 Gate | 本文件 §3 |

> **路径约定**：`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` = `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`；`phase1-task-registry.json` / `phase1-decisions.json` = `docs/superpowers/specs/` 下同名文件；`EXCEPTIONS.md` = `docs/architecture/EXCEPTIONS.md`；其余 ADR/AIRR/ADR-G0/ADR-MAP 文档均在 `docs/architecture/`。
>
> **P-SUP-01..09 是 A0 提案，待 Owner 确认；不是已定义、已批准、已编制或已预算的角色。** 在 Owner 确认前，现行治理仍按 19 槽与 X-35..X-40/X-43 单人例外运行；本文件不替代 Owner/CCB/ARB/Legal/QA 的任何签字。
>
> 另：§0 表中 STF-001 notes 的“Owner 文档/方向批准（第二轮）”是 registry 对该**任务文档/方向**的记录，不是 P-SUP 角色批准，也不是预算、排期、编制或人事批准。

---

## 1. 19 槽角色画像

> 行数取自 assignment §4（`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:181-199`），为**官方槽位负载**；19 行合计 331 个展示分配、唯一任务 330 行（C-024 双展示，`:201`）。本表每槽一行，19/19 齐全。
>
> KPI 编号引用 `A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md` §1。决定权一律指**技术/工程侧**；产品范围、预算、许可、Gate、Release 与人事业由 Owner/CCB/ARB/Legal/QA 按现行规则保留。

| 槽位 | 主 SP | 主包 | 兼做 | 行数 | 层跨度 | 使命 | 主要工件 | 输入接口 | 输出接口 | KPI 引用 | 决定权（工程侧） | 非目标/禁止 |
|---|---|---|---|---|---:|---|---|---|---|---|---|---|
| **A0** | SP1/SP8 | A-C0、X-C1、X-C2、STF-C1 | LGL-C1、SEC-004/006/007/009、PAR-001/005、X-003（H-C1 交叉） | 25 | L0–L15 | 治理/接口/许可/人员工件与发布配对；不写产品代码 | X 项配对记录、ACIS 许可 Register、STF-001..004、CCB/例外台账（登记不代签） | registry/decisions、EXCEPTIONS、LGL/SEC/PAR、各包 X 项请求 | X-001/X-002/X-008/X-010 配对记录、X-005 许可边界、STF-002 量级给 LGL-004/005 | K-A0 | 治理口径与接口项编目；**无产品功能、许可、Gate、Release 签字权** | 不写产品代码；不代替 Owner/CCB/ARB/Legal/QA；不冻结未评审接口；不写私有仓路径/密钥 |
| **N1** | SP2 | N-C1、N-C5、TF-C1（4/6） | IO-003..006、SCH-004、PF-002 | 27 | L0–L14 | native 基础 + 交付 + 私有内核预研；SolidKernel v2、op 协议、构建/握手 | N-010..017、N-201..204、N-301/302、TF-001..004 设计材料 | C-C1 shared、X-C1/X-C2、LGL-C1 | X-002 native op schema、SolidKernel 语义、交付 provenance | K-N1 | op 语义/能力位提案；冻结与发布需 X/CCB | 未授权 ACIS 能力接线；第二 native checkout；手改生成物；把 TF 预研当立项 |
| **N2** | SP2 | N-C2、TF-C1（2/6） | TF-003/005 | 13 | L5–L13 | 基础实体/布尔/扫掠 op | N-101..109、N-126、N-132 的 ctest/conformance | N-C1 op 协议、X-002 | op 实现、负例、conformance 证据（供 X-002 消费） | K-N2 | op 级实现与测试设计（API 家族内） | 绕过 `SolidKernel.h`/第二建模 API；近似冒充精确；未授权 healing |
| **N3** | SP2 | N-C3、N-C4 | — | 25 | L5–L6 | 域 op 最密集：fillet/chamfer/shell/offset/thicken/query/facet/mass 等 | N-110..123、N-127..129、N-134、N-136、N-124/125/130/131/133/135 | N-C1、N-C2 | 域 op conformance、负例、blocked-license fail-closed 证据 | K-N3 | 域 op 切分与负例优先级；**不得自升能力账本状态** | ThickenSheet 等未授权能力接线；把 partial/approx 当 full；隐藏未授权入口 |
| **N4** | SP2 | N-C6、N-C7、SOL-C1 | PF-003 | 21 | L0–L10 | solver-neutral 接口/适配器/语料；SOL 未立项 | NS-001..006 接口、NS-007..012 语料/benchmark、SOL-001..008 路线材料 | X-C2、Q-C1 语料、LGL-C1 | X-006 SolverCore 接口 v0、后端替换判据（E0/E1） | K-N4 | solver-neutral 契约形状提案；后端选择建议（Owner/ARB 决定） | 业务层泄漏具体后端；宣称自研求解器已立项/可用；GPL on-prem；第二套求解语义 |
| **B1** | SP3 | B-C1、B-C1a、B-C8 | DM-004/009、IO-001/007、SCH-003/006 | 16 | L1–L10 | ordered evaluator + FeatureOp v2 + EditTxn/undo + 树/编辑后端 | B-001、B-010..018 | C-C1、H-C1、X-C1 | FeatureOp 后端、ordered history 投影、undo/失败零写证据 | K-B1 | evaluator/错误模型实现（冻结契约内） | 第二 evaluator/undo 权威；读 API 触发 rebuild；旁路 EditTxn |
| **B2** | SP3 | B-C2、B-C3 | — | 26 | L9–L11 | 实体核心特征 21 行 + 高级特征 | B-101..110/145..147、B-111..121/148..149 | B-C1、B-C5、N-C2..N-C4 | 每特征 E2、zero-write fault、参数/端口契约 | K-B2 | 特征实现/测试（Manifest 契约内） | 跳过 ordered evaluator；未 AIRR 新特征；把近似结果当 full |
| **B3** | SP3 | B-C4、B-C5、B-C10 | — | 19 | L1–L11 | 草图 IR/2D 集成/约束尺寸/外部引用/变量；曲面/曲线/钣金/框架/MBD；配置 | B-002、B-122..125、B-140..144/142a、B-126..132、B-020 | B-C1、N-C2/N-C4/N-C6、C-C1 | VS-SK 后端、草图 IR、约束/尺寸、外部引用证据 | K-B3 | 草图后端实现与求解集成（solver-neutral 内） | 第二草图数据源；旧写路径；on-prem GPL；自管约束状态 |
| **B4** | SP3 | B-C6 | PF-004 | 33 | L1–L11 | 装配 occurrence/Mate/Relations/BOM/干涉/性能 32 行 + 性能 | B-003、B-150..157 + 23 子任务、PF-004 | B-C1、B-C2/B-C3、N-C4、N-C6/N-C7、C-C1 | Mate IR、BOM/干涉、装配性能证据 | K-B4 | 装配后端分片顺序（先 Mate IR，后 BOM/干涉） | 把装配塞进 Part Studio 特征链；未立项 3D solver 当产品；把 B4/B6/C6 当可执行并行计划 |
| **B5** | SP4 | B-C7 | AI-C1（AI-001..007） | 12 | L7–L18 | MCP 只读 → 写 + HITL → Harness → eval | B-160..163/170、AI-001..007 | B-C1/B-C2/B-C3、C-C1、X-007 | MCP 工具面（同 toolId/FeatureOp/事务/审计）、HITL 拒绝路径、eval 证据 | K-B5 | Harness/评测设计；AI 权限矩阵需 A0/SEC 评审 | 第二工具管道；绕过 FeatureOp/EditTools；AI 写无 HITL；密钥进公开仓 |
| **B6** | SP6 | B-C9 | — | 1 | L7 | 材质/外观后端（iTwin WebGL） | B-019 | B-C1 | 材质/外观后端契约与 E2 | K-B6 | 材质数据投影实现 | 第二渲染/材质管线；把 1 行当满载槽位 |
| **C1** | SP1 | C-C0、C-C1、C-C1a | SCH-001/002/005 | 25 | L0–L7 | shared 契约根：FeatureOp v2/身份/端口/历史/manifest/装配/版本/审计/树契约 | C-001..012、C-003a..h、C-024 契约部分、C-026 | 架构冻结包、X-010 registry、消费方接口请求 | X-001 shared 版本列车、X-007 MCP schema、X-010 基线 | K-C1 | shared 契约形状/版本提案；冻结/发布需 CCB/ARB | 并行 REST DTO；代际命名；手改生成契约；单边 breaking；未评审升版本 |
| **C2** | SP6 | C-C2、C-C2a、C-C6 | DM-001/010、QN-001/002/003/005/007 | 15 | L0–L9 | Web 壳/typed tabs/RPC/Editor/Viewer/生成表单 + 树 UI/编辑 UI + C-024 UI | C-020..023/025、C-027、C-028、C-024 UI | C-C1/X-C1、C-C1a | RPC 消费、typed tab、编辑器/查看器注册、生成表单 | K-C2 | 宿主/注册/表单实现（标准基类内） | 绕过 shared DTO；第二 Viewer/Editor；删导出不重建 viewer dist；自管 undo |
| **C3** | SP6 | C-C3 | — | 6 | L3–L5 | 草图 UI | C-030..035（含切片提案） | C-C1/C-C2、B-C5 | 草图创建/编辑/约束/尺寸/外部引用 UI（E3） | K-C3 | 草图 UI 交互实现 | 第二草图工具族；UI 自管 undo；近似约束；绕过标准命令 |
| **C4** | SP6 | C-C4 | IO-002/008 | 11 | L2–L8 | 特征/布尔/阵列/圆角/直改/变量/曲面/钣金/MBD 对话框 | C-040..048、IO-002/008 | C-C1/C-C1a/C-C2、B-C2/B-C3/B-C4 | 特征对话框与生成表单（E3） | K-C4 | 对话框/表单交互实现 | 前端自算几何；第二表单/工具注册；绕过 Feature Manifest |
| **C5** | SP6 | C-C5 | AI-008、QN-006 | 19 | L3–L20 | 装配 UI + AI 面板/HITL UI + C-070 证据 | C-050..052、C-060/061、C-070 + 11 子任务、AI-008、QN-006 | B-C6、C-C1/C-C2、B-C7 | 装配/AI UI E3、C-070 证据包 | K-C5 | 装配/AI UI 切片实现 | HITL 假确认；绕过 MCP 工具面；把 C-070 证据当产品能力完成 |
| **C6** | SP6 | C-C7、C-C8 | — | 2 | L1/L4 | 材质/配置 UI | C-029、C-036 | C-C2、C-C1a/C-C4 | 材质/配置 UI E3 | K-C6 | 材质/配置 UI 交互实现 | 第二渲染/材质管线；把 2 行当满载槽位 |
| **H1** | SP5 | H-C1 | DM-002/003/005/006/007/008、SEC-001/002/003/005（SEC-010 登记不排产） | 17 | L0–L15 | Hub API、checkpoint/storage/webhook/ACL/typed tabs；VS-BIS/VS-PS | H-001..006、X-003、DM-002/003/005..008、SEC-001..005 | C-C1、X-C1 | X-003 Hub API、checkpoint/restore、ACL、typed tabs | K-H1 | Hub API/数据路径实现；冻结需 CCB | 绕过 Hub 单一入口；容器挂宿主 dist；未隔离承诺多写者/多租户；把 Azurite 当生产 |
| **Q1** | SP7 | Q-C1 | SEC-008、QN-004/008、PF-001/005/006、PAR-002/003/004/006 | 18 | L0–L21 | 独立 QA/证据/CI/性能/Parity；实现者不得自证 | X-009、Q-001..007、QN-004/008、PF-001/005/006、PAR-002/003/004/006 | 各 Gate 交付、registry 验收 | X-009 证据格式、独立 E2/E3、evidenceId、Gate 建议包 | K-Q1 | 证据判定、红测试、门建议；**不做 Gate 结论、不代签** | 自证实现；把 deferred/covered 当完成；伪造计数/digest；与实现者合并签收 |

**计数核对**：25+27+13+25+21+16+26+19+33+12+1+25+15+6+11+19+2+17+18 = **331**（展示分配）；唯一任务 **330**，差额为 C-024 在 C1/C2 的双展示（`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:201`）。19 槽逐行齐全；A0/Q1 为横向角色，不写产品代码。

---

## 2. P-SUP-01..09 补充包设计（A0 提案，待 Owner 确认）

> **设计目的**：现有 19 槽把治理、许可、QA、发布、安全、数据、运维、Owner 办公职责压在 A0/Q1/H1 与 Owner 个人身上；X-35..X-40/X-43 表明项目缺少独立 CCB/ARB 评审者，X-41/X-42 表明迁移/lint 债务仍待关闭，X-07/X-08 表明 native 交付、安全/许可门仍依赖单点。P-SUP 只补**治理职责的独立性与连续性**，不新增实现槽、不持有产品文件、不进入 330 行负载。
>
> **状态**：全部 `proposed`；未任命、未预算、未排期、未培训。只有在 Owner 明确确认并给出职责/授权边界后，相关角色才可实际承担工作；此前不得引用本表宣称项目已具备独立评审/QA/Legal/Release/Security 能力。

| ID | 暂定名 | 使命 | 职责 | 治理工件 | 输入/输出 | KPI | 决定权/RACI（提案） | 边界（不拥有产品文件） | 归属/协作槽 |
|---|---|---|---|---|---|---|---|---|---|
| **P-SUP-01** | 独立 CCB/ARB 评审者 | 为契约/schema/native/求解器变更提供非 requester 的独立评审与签署，替代单人例外 | 评审 CCB 提案、冻结包、additive/breaking 判定；复核例外退出；记录条件 | CCB/ARB 结论、冻结矩阵会签、例外退出记录 | 输入：变更包、AIRR/ADR、X 项、影响/回滚/测试；输出：批准/拒绝/条件（书面） | K-SUP01 | A/R（仅 CCB/ARB 域，待 Owner 设定）；对产品范围仅 C | 不拥有产品文件；不写产品代码；不代 Owner 做业务/预算决定 | Owner office；与 A0/C1 协作（A0 供证据，不投票） |
| **P-SUP-02** | Legal/许可顾问 | 对 ACIS 分发、GPL/LGPL、Wasm、格式许可给出书面结论 | 复核 LGL-001..006；许可矩阵、SBOM/notice、出口分类、on-prem 红线 | 书面法律意见（受控区）、License Register 签署、发布许可门结论 | 输入：Register、SBOM、分发形态；输出：书面结论/条件/否决 | K-SUP02 | A/R（Legal 门）；工程侧为 C；不得由工程代签 | 不拥有产品文件；不改架构/代码；不执行采购 | Owner office/Legal；A0 工程对接；SP8 |
| **P-SUP-03** | 独立 QA/证据 runner | 独立执行 E2/E3 真栈、复核计数/证据、签收 | 运行 e2e/benchmark/负例；核对 evidenceId；复现 Gate 建议；红测试登记 | 独立证据包、runner 记录、红测试清单、签收记录 | 输入：各 Gate 交付、X-009 证据格式；输出：独立结论/证据等级 | K-SUP03 | A/R（证据是否成立的技术判定）；不做 Gate/Release 结论 | 不拥有产品文件；不实现功能；不改被测代码 | SP7/Q1 方法；独立于实现槽；与 A0 登记协作 |
| **P-SUP-04** | Release owner | 唯一发布执行/凭据/清单责任，确保发布可复现 | manifest/digest/provenance、verify-stack、artifact 冒烟、许可门、回滚演练 | release manifest、发布记录、回滚证据 | 输入：全绿门、独立 QA、Legal 许可门；输出：发布/拒绝 | K-SUP04 | A/R（发布执行，仅在门通过后）；无权绕过门 | 不拥有产品文件（不改源码）；不代 Legal/QA/CCB | A0/Q1/SP8；发布窗口由 Owner 授权 |
| **P-SUP-05** | Security/PEP owner | 单写者安全、会话隔离、ACL/PEP、密钥/审计基线的独立 owner | SEC 基线、fail-closed 门、密钥轮换、审计、威胁模型 | SEC 证据、PEP 覆盖矩阵、轮换 runbook | 输入：Hub/MS 入口、X 项；输出：安全门结论/整改 | K-SUP05 | A/R（P0 安全门判定，可阻断发布）；功能范围仅 C | 不拥有产品业务文件；不改功能范围 | SP8；H1/Q1/A0 |
| **P-SUP-06** | Data/ledger owner | 账本/changeset/checkpoint/审计不可变性与迁移的独立 owner | 账本 schema/迁移/回滚、fixture、DR 演练（目标）、数据完整性 | 迁移/回滚记录、ledger 完整性证据、DR runbook | 输入：BIS/schema ADR、H1；输出：数据门结论 | K-SUP06 | A/R（数据迁移/回滚门）；schema 变更无迁移不得发布 | 不拥有产品 UI/特征文件；不改几何算法 | SP5/数据；H1/C1；A0（X-41 旧文档只读） |
| **P-SUP-07** | Hub/运维 owner | Hub/存储/部署/监控/灾备运行责任 | 环境/端口/镜像/备份恢复/配额/审计日志运行 | 运维 runbook、备份/恢复演练、SLO 草案 | 输入：release checklist、compose/deploy；输出：运行就绪/不就绪 | K-SUP07 | A/R（运行环境就绪）；不改变产品功能 | 不拥有产品文件；不审批许可 | SP5/运维；H1/Release owner/Q1 |
| **P-SUP-08** | 架构仲裁副手（A0 deputy） | 为 A0 提供独立第二意见与仲裁连续性，降低单点 | 复核 X 项/ADR 边界/例外；A0 缺席时维持治理连续性 | 仲裁记录/复核意见、例外退出建议 | 输入：A0 工件、ADR/AIRR；输出：书面意见 | K-SUP08 | C/R（建议与复核）；**不新增签字权**；最终签字仍按 CCB/ARB/Owner | 不拥有产品文件；不替代 CCB/ARB 签字 | SP1/A0 |
| **P-SUP-09** | Owner office/PMO | 决策节奏、任务台账、证据索引与跨队协调；不决策技术 | 维护 registry/决策/派工一致；跟踪阻塞/依赖；组织评审；记录 Owner 决定 | 决策日志、状态看板、风险/依赖登记 | 输入：各槽交接包；输出：决策请求/状态报告 | K-SUP09 | R（流程与记录）；无技术/预算决定权 | 不拥有产品文件；不写代码；不代 Owner 决策 | Owner office；A0/Q1/全部槽 |

**P-SUP 现状声明**：以上 9 个角色在当前树中**没有定义、没有任命、没有预算、没有排期**；仅 registry 标题与验收两处提到 P-SUP-01..09（`phase1-task-registry.json:9046`、`:9056`）。本表是 A0 设计提案，不是已批准组织设计，也不构成任何资源承诺。

---

## 3. 补充包与 19 槽的关系（不改变 19 槽边界）

1. **不改变 19 槽**：P-SUP 不是实现槽位，不进入 19 槽表、不进入 330/331 负载、不进入 46 包计数；产品任务仍按 `primarySlot` 唯一归口（`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:32`、`:222`）。
2. **不新增实现槽**：P-SUP 只承担治理/评审/运行责任；不设产品代码 owner，不持有 `apps/web`、`packages/*`、`luban-backend`、`imodel-native`、Hub 或 shared 的任何产品文件。
3. **不拥有产品文件**：P-SUP 的工件限于治理记录、评审结论、证据签收、运行 runbook、决策日志；不得以“补充包”名义直接改产品文件、生成物或契约。
4. **RACI 是提案口径，不是现行授权**：P-SUP-01..09 的 A/R 仅在其治理域内、且需 Owner 明确确认后才成立；未确认前仍由现有 19 槽与 Owner 按现行规则承担。
5. **与单人例外的关系**：X-35..X-40/X-43 的独立签署例外只有在独立评审者出现后才失效；X-41/X-42 分别按数据迁移与 lint 退出计划关闭（`EXCEPTIONS.md:46-54`）。本文件**不创建**该评审者，也不把 P-SUP-01 当作已存在。Legal/QA 仍须独立取得，不由 A0 或实现者自证。
6. **与 19 槽的 RACI 提案**（示例活动，不是完整矩阵）：

| 活动 | 19 槽（主责示例） | P-SUP（提案） | Owner |
|---|---|---|---|
| 产品任务执行 | 各槽 R/A | C/I（仅治理边界） | I |
| 契约/冻结变更 | C1/A0 准备 | P-SUP-01 A/R（独立评审） | A（业务） |
| Legal/许可结论 | A0 工程侧 R | P-SUP-02 A/R | A |
| E2/E3 独立签收 | Q1 方法/工具 | P-SUP-03 A/R | I |
| Release | A0/Q1/SP8 供门 | P-SUP-04 A/R | A |
| 安全/PEP 门 | H1/SP8 R | P-SUP-05 A/R | I |
| 数据/账本迁移 | H1/C1 R | P-SUP-06 A/R | I |
| Hub 运行/灾备 | H1 R | P-SUP-07 A/R | I |
| 架构仲裁第二意见 | A0 A | P-SUP-08 C/R | I |
| 决策记录/台账 | A0/Q1 供输入 | P-SUP-09 R | A |

> 表中的 A/R/C/I 是**设计建议**，不是已生效的组织授权；任何 P-SUP 角色启用都必须由 Owner 另行确认职责、权限、预算与交接边界。

---

## 4. 关联任务与验收对照

| 验收点（STF-001） | 本文对应章节/结论 | 状态 |
|---|---|---|
| 19/19 槽有角色画像 | §1 表 19 行，逐槽给出主 SP/主包/兼做/行数/层跨度/使命/工件/输入输出/KPI/决定权/非目标；§1 计数核对 331/330 | 满足（E0 文档） |
| P-SUP-01..09 有职责/KPI/边界 | §2 表 9 行，每行含使命、职责、治理工件、输入/输出、KPI、RACI、边界、归属/协作槽 | 满足（E0 提案） |
| 补充包不拥有产品文件 | §2“边界（不拥有产品文件）”列 + §3 第 1–4 条；不进入 19 槽/330/46 包 | 满足（E0 提案） |
| 不写人名/日期 | 全文无人员姓名与日历排期；仅文档日期 2026-12-14 与引用文件名中的日期 | 满足 |
| notes：仅文档；未排期；无预算 | 头部状态、§0、§3；未生成排期/预算/任命 | 满足（未排期/无预算） |
| P-SUP 不是已定义/已批准 | §2 现状声明；仅 registry 两处提及；全部 `proposed`、待 Owner 确认 | 满足（不虚构） |

**未执行**：Owner 对 P-SUP 的确认、角色任命、职责授权、预算/编制、Legal/QA/Release/Security 独立取得、任何评审或测试，均**未执行**。本文件只是 A0 工程侧设计提案（E0），不构成批准或资源承诺。

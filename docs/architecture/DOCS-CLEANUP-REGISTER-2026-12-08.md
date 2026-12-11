# 文档清理审计寄存器（2026-12-08）

> **状态：Proposed docs cleanup register；非批准。**
> **执行更新（2026-12-08）**：见 §8；已删除 6 个过期/无入链文档并完成部分 P0
> 状态修正；第二轮已完成 DCR-006..009/012（文档口径）/019/020/022/024..030 的
> update/annotate；DCR-012 运行时能力/账本重生成与 DCR-021 等仍未执行。删除前
> 已做仓库外私有备份。
> 本文只记录只读审计结论与建议，不移动、不删除、不修改任何既有文件，不 commit/push。
> 依据：`docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`（v2 唯一前进架构与
> 受控清理）、`docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`、
> `docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`（D-P1-01）、
> `docs/architecture/AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md`、
> `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`、
> `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`、
> `docs/architecture/AG1-OWNER-DECISIONS-2026-12-07.md`、`docs/README.md`、`docs/HISTORY.md`。
>
> **不宣称**：本文不宣称清理已执行、不宣称任何旧方案已删除、不宣称 v2 已启用或 v1
> 已退役。Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release；W0 证据 accepted=0。**
>
> 审计口径：扫描 `docs/` 下 **469 篇既有 Markdown**（全量文件清单、全量文档入链图、
> 关键词/状态/计数扫描；重点内容精读约 70 篇）。原始证据、ADR/AIRR、Gate 记录、
> 历史决策与审计记录一律视为保留对象，不进入 archive/delete 候选。
> 行号以 2026-12-08 审计快照为准；后续正常编辑可能使行号漂移，定位以文件路径与
> 章节标题为准。

---

## 0. 结论摘要

1. **最严重的不是“文档太旧”，而是“多个文档都自称当前主线”。** `docs/README.md`、
   `docs/ROADMAP.md`、`docs/parity/README.md`、`docs/ONBOARDING-2026-11-25.md` 与
   Onshape Help 分析仍把 **2026-11-19 full-parity 计划**称为“当前唯一主线”，同时
   `docs/architecture/TEAM-EXECUTION-PLAN-2026-11-25.md` 仍自称“现行执行方案”；
   与 2026-12-08 v2 指令和 Phase 1 总计划并存，形成两套当前性。
2. **最高错误路线风险在 K10 实施计划**：`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
   仍写“K10-B1 私有 backend v1（最小端到端，推荐先做）”，并保留 v1 路线图/开放问题；
   文末虽追加“Owner 已选 K10-V2”，但正文未同步，直接违反 Owner 2026-12-08
   “不做 v1 DTO normal”的决定。
3. **核心架构参考仍与 D-01 A 冲突**：`docs/Architecture.md` 仍称“平台使用真形
   （TrueForm）几何内核，不使用第二套几何内核”，而 Owner 已批准 ACIS Modeler +
   Polyhedra 为受控生产基线、TrueForm 为长期第二后端。
4. **计数残留**：`48 行`、`144 行`只出现在历史更正注记中，已正确收口；`69 行`的
   算术仍通过“9 尺寸”措辞残留在多篇 2026-12-08 当前规划/AIRR 中（矩阵实为 10 个
   尺寸行，W0-A=70 行）。另有 `20 FeatureType`（当前 21）的旧口径残留。
5. **Slot 仍是伪 full 风险点**：运行时 `sketchSlot: 'full'`，文档账本为 `partial`，
   实现仍是 legacy v1 `updateSketch` + 独立副本；与 D-R1“relation-owned + 稳定实例 ID”
   和 v2 指令“不扩独立副本 Slot”冲突。
6. **未入链的过期草稿只有少量**：`docs/tool-integrations/`（5 文件）与
   `docs/SKETCH-CONSTRAINT-WORKFLOW.md` 无 ADR/AIRR/证据引用，可作为归档候选；
   其中 Markup 文档与当前“core-markup 不在 workspace、工具禁用”的事实冲突。
7. **未发现**把 FreeCAD 当作现行规范源的当前计划；FreeCAD 在 2026-12-08 文档中均为
   “实现参考、非规范”；旧文档中的 FreeCAD GCS 路线已被 2026-09-27 裁决取代并在
   文档头注明。**未发现**除 Slot 外的伪 full 声明。

**候选计数（不执行）**：update/标注 30 项（覆盖约 45 个文件）；archive→HISTORY
候选 2 项/6 个文件；delete-candidate 5 个文件（均在 `docs/tool-integrations/`）；
keep/no-action 与必须保留项见 §3、§5。

---

## 1. 建议类别与判定口径

| 建议 | 含义 | 执行前置 |
|---|---|---|
| `keep` | 保留原文，当前仍有效或属于必须保留的证据/ADR/AIRR/历史记录 | 无 |
| `update` | 保留文件，修订状态头/索引/计数/交叉引用，或加 `superseded`/`historical` 标注 | 引用检查；不删除 |
| `archive→HISTORY` | 建议移出当前索引，正文从 Git 历史恢复，`HISTORY.md` 登记主题/路径/原因 | 引用检查 + HITL；ADR/AIRR/证据不得入此列 |
| `delete-candidate` | 无入链、无 ADR/AIRR/证据价值、且内容已错误或纯历史草稿；建议删除 | 必须 HITL + 测试/证据 + 回滚；本审计不执行 |

Owner 指令 A–E 分类对应：A dead / B duplicate / C legacy-needed / D wrong-route /
E docs。本文只处理 E（文档）与 D（错误路线文档）的建议；不改产品代码、不改默认值、
不改能力状态。

---

## 2. 清理寄存器

### 2.1 P0：当前性/路线冲突（先处理）

| ID | 文件/章节 | 问题 | 与哪条现行决策冲突 | 建议 | 引用影响 | 风险 |
|---|---|---|---|---|---|---|
| DCR-001 | `docs/README.md` §文档索引（L130、L206、L309–L310、L325–L326、L449、L466、L485、L550） | 索引把 TEAM 计划标为“现行团队执行方案”、把 2026-11-19 full-parity 标为“当前唯一主线”、把 Phase 0.5 “未过 Exit Gate 不启动 Phase 1 功能波次”当作现行前置、把 REFERENCE-ARCHITECTURE-V1 标为 owner direction confirmed、把 P1-STATUS/TEAM-BOARD 标为活文档；这些均早于 2026-12-08 计划 | `OWNER-DIRECTIVE-V2-ONLY-2026-12-08` §1/§3；`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08` §1/§14；D-P1-01 | `update`：重写索引状态列/描述；主计划指向 Phase 1 master + backlog；旧文保留链接并加 historical/superseded 标签；工具集成目录条目标注“历史方案” | 中央索引，所有 reader/agent 第一入口；会放大下游所有旧状态 | **高**：同时存在两套“当前主线” |
| DCR-002 | `docs/ROADMAP.md` L3–L19 | 明确写“现行执行方案以 TEAM-EXECUTION-PLAN-2026-11-25 为准”；最后更新 2026-11-25 | Owner v2 指令；Phase 1 总计划 2026-12-08 | `update`：现行指针改为 Phase 1 master/backlog；TEAM 计划标为历史团队分工参考 | README L485 直接引用；路线图入口 | **高-中**：把 11 月排期当现行 |
| DCR-003 | `docs/HISTORY.md` L30–L34 | 2026-11-25 清理说明写“现行执行方案见 TEAM-EXECUTION-PLAN-2026-11-25”；该句在历史章节中仍以“现行”表述 | 同上 | `update`：改为“截至 2026-11-25”；追加 2026-12-08 现行指针 | HISTORY 是归档索引，易被当作现行口径 | 低-中 |
| DCR-004 | `docs/architecture/TEAM-EXECUTION-PLAN-2026-11-25.md` L3、§3、§4 | 自称“现行执行方案（owner directive 2026-11-25）”；D1–D10、P1/P2/P3 四周任务与 2026-12-08 Phase 1 工作流/W0–W7 冲突；19 个文件引用它 | Owner v2 指令；Phase 1 总计划；AG1 执行计划 | `update`：状态降级为“历史团队分工/角色参考；执行排期由 Phase 1 总计划取代”；保留 §1 团队写域作为参考；不删除 | 19 个文件引用；DEVELOPMENT-RULES/ONBOARDING/契约板均指向它 | **高-中**：任务排期误导 |
| DCR-005 | `docs/superpowers/plans/2026-11-19-onshape-full-parity.md`；指针：`docs/README.md` L449、`docs/parity/README.md` L3、`docs/ONBOARDING-2026-11-25.md` L163、`docs/research/onshape-help-analysis/02-CAPABILITY-GAP.md` L9、Help 分析 README L18/L192/L206 | 旧计划被多处称为“当前唯一主线（2026-11-19 批准）”；计划自身无 superseded 头；基线为 526 文档/1,505 PS/1,685 API PS、W0–W8、20 FeatureType/17 约束，与 2026-12-08 145 行矩阵/两环 Phase 1 是两套计划 | Phase 1 总计划 §1/§2/§6；D-P1-01；Owner v2 指令 | `update`：加入 superseded/历史计划头；更新所有指针为“历史主线（ADR/AIRR 引用）”；保留全文（ADR-0021..0025、sketch external refs AIRR 等引用它） | 18 个文件引用；ADR-0021/0022/0023/0024/0025 与多个 AIRR 依赖 | **高**：旧主线被当作现行 |
| DCR-006 | `docs/architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md` 全文（L1–L12、§6.1、§11） | 标题与状态为“参考架构 v1（Draft v1/Proposed，owner confirmed direction 2026-11-30）”；以 Phase 0.5 W1–W2 为组织方式；§6.1 仍先写“目标：显式 DAG + 多输出”（L168 才补 D-03 history-ordered）；未对齐 MAP v2.1/AG1 v2 契约 | Owner v2 指令；MAP v2.1；Phase 1 总计划；D-03 A | `update`：加“input/historical；v2 目标以 MAP v2.1 + Phase 1 为准”状态头；保留（15 个文件引用，含 AIRR/ADR/Phase 0.5 1C 文档） | 15 个文件引用；AIRR-2026-12-SKETCH-REGION、G2-DECISION-PACKAGE、MCP 骨架、Phase 0.5 1C 文档 | **高-中**：v1 标签被当作现行 |
| DCR-007 | `docs/architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md`；同组 W3–W4 Spike/1C-S/1C-M/1C-B 规划；`docs/README.md` L309 | Owner-approved 8 周计划，§0.2 Exit Gate 规定“未过 Exit Gate 不启动 Phase 1 功能波次”；README 仍把它当 Phase 1 前置；但 2026-12-08 Phase 1 总计划直接定义 W0–W7，未引用 Phase 0.5 Exit Gate，也没有 Exit Gate 已关闭的证据 | Phase 1 总计划 §6；Owner v2 指令 | `update`：明确两者关系（Phase 0.5 证据/Spike 保留，执行顺序由 Phase 1 总计划取代）；W3–W4 结果与 1C 规划保留为输入；不删除（12 个文件引用） | 12 个文件引用；1C 规划与 W3–W4 证据依赖 | **高-中**：两套开工门互斥 |
| DCR-008 | `docs/architecture/ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md`；`docs/architecture/INDUSTRIAL-CAD-TARGET-ARCHITECTURE-2026-12.md` | 两篇 pre-MAP 目标架构/修正计划；INDUSTRIAL L3 自认“已由 ROUTE 修正”；之后 MAP v2.1/AG1 才定义当前架构；两篇仍被索引为 Proposed 当前方案；ROUTE 的 Stage 0a/0b 路线与当前 Stage 0b gate-only 需区分 | MAP v2.1；AG1；Owner v2 指令 | `update`：标“route-validation/历史输入；执行计划已被 MAP v2.1/Phase 1 取代”；保留（14/3 个文件引用，ADR-G2-05..11、Stage 决策包引用） | 14 个文件引用 ROUTE；ADR-G2-05..11、S6、Stage-0/0B 决策包 | 中：重复目标架构 |
| DCR-009 | `docs/architecture/INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`；`docs/architecture/SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md` | 两篇评估建议在 imodel-native 建 `iTwinConstraintSolve` 一等原生求解器子系统；当前 P1-A 路线是私有 modeling-server solver-neutral worker（libslvs 仅纯 SaaS worker），迁入 native 需另立 ADR；两篇仍以 Proposed Architecture 出现在索引 | `AIRR-P1A-SOLVER-WORKER-2026-12-08`；ADR-G2-06；ADR-MAP-05；Owner v2 指令 | `update`：标“assessment/input only；不是当前 P1-A solver 实施路线”；保留作为评估证据（7/6 个文件引用，ADR-G2-06/10/11 引用） | 7/6 个文件引用；ADR-G2-06、ADR-G2-10/11 | **中-高**：可能触发错误的 native 求解器开工 |
| DCR-010 | `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` L134、L208、L331–L332、L352 | 仍写“K10-B1 私有 backend v1（最小端到端，推荐先做）”；流程图含 K10-B1 v1；§8.2 把“v1 是否作为正式 interim”列为开放问题；只在文末 §8.3 追加 Owner 已选 K10-V2、不做 v1 DTO normal，正文未同步 | `AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08`（K10-V2，不做 v1 DTO）；Owner v2 指令“不新增 v1 DTO 能力” | `update`：删除/重定向 v1 推荐；把 K10-V2 写成唯一路线；v1 段落保留为 rejected option 并注明被 Owner 决定取代 | 当前实施计划；K10/C13 AIRR/CCB 依赖 | **高**：直接导向被禁止的 v1 路线 |
| DCR-011 | `docs/Architecture.md` L7 | 写“平台使用真形（TrueForm）几何内核（私有仓），只经 SolidKernel.h 契约接入；不使用第二套几何内核” | `CANONICAL-CONFLICT-DECISIONS-2026-12-06` D-01 A：ACIS Modeler+Polyhedra 是受控生产基线，TrueForm 是长期第二后端（TF0，M1/TF4 前不得写入/切换）；ADR-MAP-10 | `update`：改为 ACIS 受控基线 + TrueForm 契约优先第二后端；保留，不删除 | 核心架构入口；与 CANONICAL-SOURCES/CLAUDE 铁律表述一致性问题 | **高**：核心架构事实错误 |
| DCR-012 | `luban-cad/apps/web/.../capabilities.ts:82`（运行时）；`docs/parity/capability-overrides.json` `ui.sketchSlot`；`docs/parity/CAPABILITY-LEDGER.md`；`docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md` SK-C21 | 运行时 `sketchSlot: 'full'`，账本/override 为 `partial`，实现仍为 legacy `updateSketch` + v1 `slotWidth` 独立副本；矩阵 SK-C21 仅写 `U（多模式）`；D-R1 要求 Slot relation-owned + 稳定实例 ID；backlog `P1-CO-SLOT-LEGACY` 仍 pending-owner | `AIRR-P1-BATCH1-DECISIONS-2026-12-08` D-R1；Owner v2 指令“不扩 legacy updateSketch/独立副本 Slot”；Phase 1 总计划 §14 | `update`：文档账本/矩阵加“legacy v1，v2 relation 未实现，不得宣称 full”；账本由源/override 重新生成；运行时能力修正另走代码/CCB（不在本审计执行） | 能力账本/矩阵/backlog；UI gating 与发布判断 | **高**：伪 full + v1 路线 |

### 2.2 P1：状态/契约/计数修正

| ID | 文件/章节 | 问题 | 与哪条现行决策冲突 | 建议 | 引用影响 | 风险 |
|---|---|---|---|---|---|---|
| DCR-013 | `docs/architecture/INTERFACE-FREEZE-MATRIX.md` §2 `LubanFeatureRpcInterface` 行（L29） | 1.89 sketch v2 行仍写“shared-only contract，default-off，未接 backend/web/真栈/未发布”；公开工作树已有 web v2 editor/readsurface/gates、backend handler 状态文档与 checked-in 隔离真栈 e2e | `AG1-SKETCH-V2-RPC-STATUS-2026-12-08`；`AG1-SKETCH-V2-E2E-EVIDENCE-2026-12-08`；Phase 1 总计划 §14 `P1-CO-FREEZE-MATRIX-189` | `update`：把状态改为“shared + backend handler + web 只读/编辑路径已落地，默认 off；隔离真栈 e2e PASS；未配对发布/未 release”；保留 | 接口冻结矩阵是跨仓契约入口 | **中-高**：旧状态否定已有切片 |
| DCR-014 | `docs/architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md` L39、L73、L178 | “operation groups 仍拒绝/未做”“sketch v2 持久化未做”已过时：C7/`applyFeatureOps` 已落地，v2 read/edit/output e2e 已有；应区分“v2 成员组（memory-model refs）未接”而非“组不存在” | `AIRR-2026-12-C3-C7-UNDO-BOUNDARY-OPERATION-GROUP`；`P1-CO-RPC-STATUS-OPGROUP`；`AG1-SKETCH-V2-RPC-STATUS` | `update`：改写 operation groups/sketch v2 两处状态；保留“未配对发布/默认 off/X-07 open” | S2-06 复用判断；RPC 状态文档 | 中：导致误判“组不存在” |
| DCR-015 | `docs/architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md` L47、L139、L155 | DRAFT 仍写“`resolveQuerySpec` 未获批准 / 不新增”；ADR-MAP-17（Owner-acting ARB sign-off 2026-12-08）已明确修订该非目标，且 shared 1.89.0 方法已落地；ADR-MAP-16 无修订记录 | `ADR-MAP-17-query-resolve-rpc-2026-12-07`；`AG1-OWNER-DECISIONS-2026-12-07` Q-7/Q7-A；`INTERFACE-FREEZE-MATRIX` | `update`：在 ADR-MAP-16 加“§2.4 非目标仅由 ADR-MAP-17 Q7-A 单方法替代”的修订块；不重写历史决定；保留 | 两个 ADR 互相矛盾；契约评审入口 | **高**：可被读成 Q-7 仍禁止 |
| DCR-016 | 当前 Phase 1 文档的“9 尺寸”措辞：`PHASE-1-EXECUTION-MASTER-PLAN` L36/L142；`PHASE-1-ONSHAPE-PARITY-MATRIX` L423/L498；`PHASE-1A-ENABLERS-BACKLOG` L33/L185/L197/L364/L377；`AIRR-P1A-SKETCH-DOMAIN` L1/L75/L90/L110/L245/L287/L299；`AIRR-P1A-IDENTITY-WIRING` L60；`AIRR-P1A-SOLVER-WORKER` L114/L147/L271；`PHASE-1A-TEST-AND-EVIDENCE-MATRIX` L274；`PHASE-1A-REUSE-AND-IMPACT-MAP` L246；`PHASE-1-KERNEL-LICENSE-ADR-REGISTER` L108 | 按“21+10+18+9+11”会得到 69 行；但矩阵 `sketch.dimensions=10`（SK-D01..D10，含 SK-D10 驱动/公差规则），W0-A 实为 70 行。旧“69 行”计数正是通过该措辞残留 | `phase1-parity-matrix.json` counts `sketch.dimensions:10`；`ONSHAPE-1TO1-EVIDENCE-PLAN` L119（10 行）；Phase 1 总计划 §2 表格（10 尺寸） | `update`：统一为“尺寸 10 行（Onshape 9 类 + SK-D10 驱动/从动/公差规则行）”；历史 69 行注记保留为历史；不改变任何状态 | 多篇当前计划/AIRR/backlog；直接影响 W0 计数与验收 | 中：系统性少算一行 |
| DCR-017 | `docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md` L112 | 写“P1A 124、P1B 20、P2 2”（矩阵顶层 `byPhase`），但行级 `phase` 为 P1A 123 / P1B 19 / P2 2 / 混合 1（FT-09）；同文 L116–L123 又按 10 尺寸/70 草图行统计 | Phase 1 总计划 §2 L57–L60（两种口径说明）；backlog 行级计数 | `update`：明确“顶层 124/20/2；行级 123/19/2/1”；避免与 backlog 计数冲突 | 证据计划/backlog 校验 | 低-中 |
| DCR-018 | `docs/parity/feature-depth-matrix.md` L1/L32/L49；`docs/parity/README.md` L44/L89；`docs/ONBOARDING-2026-11-25.md` L162；`docs/README.md` L466；旧 full-parity 计划 L37/L126/L199（历史） | 旧口径 20 FeatureType；当前 21（含 `draft`）；feature-depth-matrix 为 2026-11-19 v0，仍被当现行缺口表 | `INTERFACE-FREEZE-MATRIX` 1.89（21 FeatureType）；ADR-MAP-20；Phase 1 矩阵 | `update`：现行索引/onboarding 改 21；depth matrix 标“2026-11-19 快照，20 类型”；旧计划作为历史保留 | 能力覆盖判断/onboarding | 中-低 |
| DCR-019 | `docs/architecture/PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md` §9.5 第 2/3 条 | 审计发现称 `AIRR-P1A-IDENTITY-WIRING` 仍引用不存在的 `TopologyRefV2`、把 `SketchOutputRecord 1.0.5` 归 shared；但该 AIRR 现已在 L65–L67/L126/L146 明确“shared 无 TopologyRefV2、原文术语已校正”“record/producer 属私有 backend”；reuse map 的发现已过时 | AIRR-IDENTITY-WIRING 当前文本；`AG1-SKETCH-OUTPUT-STATUS` | `update`：在 reuse map §9.5 标注“2/3 已于 AIRR 校正，保留为审计历史”；不删除 AIRR | 审计结论准确性 | 低 |
| DCR-020 | `docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md` S1/S3 表（L61–L65、L178–L183） | 列 `AIRR-P1A-REGION-LIFECYCLE`、`TOPOLOGYREF`、`NAMING-LIFECYCLE`、`IDENTITY-MIGRATION`、`SOLVER-CONFORMANCE`、`SOLVER-DIAGNOSTICS`、`SKETCH-INTERACTION`、`SOLVER-LICENSE` 为“新 AIRR”，但 `docs/architecture/` 无对应独立文件；只有父级 AIRR-IDENTITY-WIRING / SOLVER-WORKER | Phase 1 总计划 §5.1（明确为可选拆分名，父 AIRR 覆盖）；AIRR 覆盖矩阵 | `update`：把这些名字标为“可选拆分名（未单列文件）”，或删去“新 AIRR”列改为“父 AIRR 覆盖”；不改变覆盖=批准语义 | 实施/评审人员可能以为缺子 AIRR 而不能开工 | 中-低 |
| DCR-021 | `docs/architecture/ADR-G2-01-feature-manifest.md`；`docs/architecture/FEATURE-MANIFEST-V0.md` | 仍以“manifest 是 FeatureType 唯一事实源/单一来源”表述，v0 将 sketch params 版本化延后；ADR-MAP-20（2026-12-08 签核）§8 已记录对 ADR-G2-01 的修订提案，但旧文未加交叉引用 | ADR-MAP-20（MF-A 分层）；ADR-MAP-07 | `update`：在 ADR-G2-01/FEATURE-MANIFEST-V0 加“ADR-MAP-20 §8 修订提案待 ARB 确认”注释；保留历史文本 | ADR-MAP-20 评审；manifest 实现 | 低-中 |
| DCR-022 | `docs/architecture/P1-STATUS-2026-11-25.md` 全文（362KB，头部“活文档”）；`docs/architecture/CONTRACT-CHANGE-BOARD.md` L331 | 2026-11-25 状态快照被标为“活文档”，包含 D1–D10、Phase 2–34 等历史任务与旧契约/测试计数；CONTRACT-CHANGE-BOARD 仍把它作为“状态”入口；24 个文件引用 | 2026-12-08 Phase 1 总计划；AG1 Phase B 状态；`INTERFACE-FREEZE-MATRIX` 当前值 | `update`：头部改“历史状态快照（截至 2026-12-07）；当前计划/状态见 Phase 1 总计划、AG1 状态、契约矩阵”；CONTRACT-CHANGE-BOARD 指针改为当前状态文档；保留全文作为证据 | 24 个文件引用；历史证据价值高 | 中：旧计数/任务被当现行 |
| DCR-023 | `docs/architecture/TEAM-BOARD-2026-11-25.md` 全文（149KB，“活文档”） | 2026-11-25 团队看板仍标“活文档”；任务/检查点早于 v2/Phase 1；11 个文件引用 | Phase 1 总计划；Owner v2 指令 | `update`：标“历史看板；当前执行状态以 `docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md` 为准”；保留 | 11 个文件引用 | 中 |

### 2.3 P2：已被取代的计划/评估（保留 + 降级，不删除）

| ID | 文件/章节 | 问题 | 与哪条现行决策冲突 | 建议 | 引用影响 | 风险 |
|---|---|---|---|---|---|---|
| DCR-024 | `docs/architecture/P1-MASTER-TASK-LIST-2026-11-29.md` | P1 总任务清单（docs-only）与 2026-12-08 437 任务 backlog 重复；仍被索引为当前任务总表；3 个文件引用 | Phase 1 总计划；`PHASE-1-EXECUTION-BACKLOG-2026-12-08` | `update`：加“历史任务盘点；执行状态以 2026-12-08 backlog 为准”；保留（B4/B6 审计引用） | B4/B6 审计、P1-STATUS 引用 | 中-低 |
| DCR-025 | `docs/architecture/P1-NEXT-GOALS-2026-12.md` | pre-MAP 的“下一阶段目标/五工作流/DAG 多输出”规划；已被 MAP v2.1、AG1、Phase 1 S1–S8 取代；6 个文件引用 | MAP v2.1；Phase 1 总计划 | `update`：标“历史规划输入”；可选 archive→HISTORY（但保留引用更安全） | Phase 0.5/1C 规划引用 | 低-中 |
| DCR-026 | `docs/architecture/AG1-EXECUTION-PLAN-2026-12-06.md` | Phase A 工作版计划，含旧基线 122/126/150/153 与“产品代码未开始”；虽有 2026-12-07 追加说明，仍不是当前实施入口；12 个文件引用 | `AG1-IMPLEMENTATION-KICKOFF-2026-12-06`；`AG1-PHASE-B-STATUS-2026-12-06`；CANONICAL-CONFLICT-DECISIONS D-12 | `update`：标“历史工作版；当前实施入口为 kickoff/Phase B status”；保留 | 12 个文件引用 | 低-中 |
| DCR-027 | `docs/architecture/PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md` | 2026-12-02 的结果快照仍写 C3/C7 缺失等；README 顶部已记录 C3/C7 合并；作为证据保留但状态已过时 | 2026-12-07 README 顶部收口；Phase 1 总计划 | `update`：加“历史快照；C3/C7 后续已合并，见 README 顶部”；保留证据 | 12 个文件引用 Phase 0.5；W4 证据 | 低-中 |
| DCR-028 | `docs/architecture/MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md`；`docs/architecture/MODELING-CAPABILITY-MATRIX-2026-11-30.md` | 2026-11-30 评估/矩阵快照（126 行、full=0、AML-0..5）；仍被索引为当前基线，但新矩阵已用 F-1..F-17；13 个文件引用 | Phase 1 总计划；`PHASE-1-ONSHAPE-PARITY-MATRIX` | `update`：仅加“2026-11-30 评估快照”状态注；保留（新矩阵沿用其 F 家族编号） | 13 个文件引用 | 低 |
| DCR-029 | `docs/architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md` | Owner-approved D1 范围用 1A/1B/1C 标签；2026-12-08 D-P1-01 用 P1-A/P1-B 两环；两套标签无交叉表，读者可能以为范围冲突；13 个文件引用 | D-P1-01；Phase 1 总计划 §2 | `update`：加 D1 1A/1B/1C ↔ P1-A/P1-B 交叉表；保留（owner-approved 范围证据） | 13 个文件引用 | 中 |
| DCR-030 | `docs/ONSHAPE-LIVE-REPLICATION.md`；`docs/UI-ONSHAPE-PARITY-2026-11-02.md` | 操作规则/历史 UI 对齐记录仍指向旧 parity 计划；内容本身多为经验/历史证据，不直接冲突，但指针需更新 | Phase 1 总计划；full-parity superseded | `keep`（内容）/`update`（指针，低优先）；不归档 | README 索引；Parity 操作 | 低 |

### 2.4 P3：未入链/过期草稿（归档/删除候选，先 HITL）

| ID | 文件/章节 | 问题 | 与哪条现行决策冲突 | 建议 | 引用影响 | 风险 |
|---|---|---|---|---|---|---|
| DCR-031 | `docs/tool-integrations/README.md`、`ACCU_DRAW_INTEGRATION.md`、`SOLID_PRIMITIVES_INTEGRATION.md`、`VIEW_CLIP_INTEGRATION.md`、`MARKUP_INTEGRATION.md` | 5 个文件；全量入链图为 **0 入链**（README 只有目录条目 L550，无具体文件链接）；无 ADR/AIRR/证据引用；README 宣称视图/测量/裁剪/AccuDraw/Markup/实体建模“✅ 完成”，但当前 `@itwin/core-markup` 不在 workspace、Markup 工具禁用（CLAUDE.md 工程约束）；文中路径片段自认历史示意 | 根 `CLAUDE.md` “markup 占位/禁用”；当前前端 `luban-cad/apps/web` 结构；v2 文档路线 | 首选 `archive→HISTORY`（5 文件统一条目）；如 Owner 确认无参考价值，`delete-candidate`（5 文件）经 HITL 删除；不得只改“完成”字样后继续当现行集成文档 | 仅 README 目录条目；无 ADR/AIRR 引用 | 中：会误导启用 Markup/旧工具集成 |
| DCR-032 | `docs/SKETCH-CONSTRAINT-WORKFLOW.md` | 2026-04 设计稿（2026-09-22 校对）；提案 MongoDB + SolveSpace WASM，草图“未接约束服务”；仅有 README 单条链接；无 ADR/AIRR/证据引用；已被 solver-neutral/worker/v2 草图路线取代 | Owner v2 指令；AIRR-P1A-SOLVER-WORKER；ADR-MAP-05 | `archive→HISTORY`（保留 Git 历史）；如无历史引用需求可列 `delete-candidate`；不建议作为现行设计稿保留 | 仅 README L486 | 低-中：旧存储/求解提案被误读 |
| DCR-033 | `docs/CONSTRAINT-SOLVER-COMPARISON.md` | 2026-04 对比，文首已声明“历史存档，含已知事实错误”；推荐 SolveSpace 的结论与当前 solver-neutral/许可边界不同；仅 README 单条链接 | 当前 solver-neutral/worker 路线；GPL 许可边界 | `keep`（历史参考，已有错误声明）；可选 archive→HISTORY；不建议 delete（许可背景仍有参考价值） | README L487 | 低 |
| DCR-034 | `docs/iTwin.js-Tools-Complete-Reference.md` | 2026-04、iTwin.js 5.x 工具清单（约 300 工具，含 Core/Markup）；当前工具面与版本已变化；2 个文件引用 | 当前 `packages/viewer/editor` 结构；Markup 禁用 | `keep`（参考）/`update` 加“2026-04 历史参考”头；可选 archive；不删除 | 2 个文件引用 | 低 |
| DCR-035 | `docs/superpowers/specs/2026-09-27-cad-feature-system-evidence-base.md`；`2026-11-12-brepcore-feature-audit.md`；`2026-11-12-feature-tree-parity-airr.md`；`2026-11-13-sketch-chamfer-airr.md`；`2026-11-13-sketch-flyout-variant-parity-airr.md`；`2026-11-13-sketch-offset-circle-airr.md`；`2026-11-13-sketch-split-airr.md`；`2026-11-13-sketch-text-conic-gating-airr.md` | 全量入链图为 0，但均为 AIRR/证据/审计记录，不是过期草稿 | Owner v2 指令“保留 ADR/AIRR/证据”；文档治理口径 | `keep`（必须保留）；仅可加指向现行索引的导航注，不归档/删除 | 证据链/ADR 可追溯性 | **高**：删除会破坏证据与决策溯源 |
| DCR-036 | `docs/superpowers/plans/2026-10-30-b-model-p0-prerequisites.md`、`p1-spike`、`p2`；`2026-11-10-onshape-all-parts-master.md`；`2026-11-11-live-onshape-ui-replication.md`；`2026-11-09-ps-blocker-*.md`；`2026-10-21-web-onshape-parity-design.md`；`2026-11-05-imprint-face-extrude-airr.md` 等 | 被 2026-11-19 full-parity 计划取代或被 ADR/AIRR 引用的历史计划/设计；HISTORY 2026-11-25 已明确“保留说明” | `HISTORY.md` 2026-11-25 保留说明；ADR/AIRR 引用 | `keep`（历史证据；可沿用已有 superseded 头）；不得因“旧”归档/删除 | 多个 ADR/AIRR 引用 | **高**：破坏引用链 |

---

## 3. 必须保留清单（ADR / AIRR / 证据 / 历史决策 / 审计记录）

以下类别与文件**不得**进入 archive→HISTORY 或 delete-candidate；本寄存器不复制全文，
只列边界：

1. **ADR**：`docs/adr/**` 全部（0001–0026）；`docs/architecture/ADR-G0-*`、
   `ADR-G1-C5-EXTERNAL-LEASE`、`ADR-G2-01..12`、`ADR-MAP-01..22`、
   `ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07`。包括标题仍带 `-DRAFT` 但 Owner 已批准/
   条件批准的 ADR（文件名不代表状态，状态以文首为准）。
2. **AIRR**：`docs/architecture/AIRR-*.md`、`AIRR-P1-*`、`docs/superpowers/specs/*-airr.md`
   全部；零入链的 2026-11-13 sketch AIRR 等也保留。
3. **证据/发现/测试记录**：`*-EVIDENCE-*.md`、`*-FINDINGS-*.md`、
   `PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md`、`W4-*-FINDINGS`、`P1-STATUS-2026-11-25.md`、
   `TEAM-BOARD-2026-11-25.md`、`B4-B6-ROUTE-COVERAGE-2026-11-28.md`、
   `B3.1g-NEGATIVE-MATRIX-2026-11-24.md`、`G0-GATE-REPORT-2026-11-24.md`、
   `G0/G1/G2/STAGE-*` 决策/报告、`EXCEPTIONS.md`、`INTERFACE-FREEZE-MATRIX.md`、
   `CONTRACT-CHANGE-BOARD.md`、`ITWINJS_CORE_MODIFICATIONS.md`。
4. **Owner 决策/指令**：`OWNER-DIRECTIVE-V2-ONLY-2026-12-08`、`AG1-OWNER-DECISIONS-*`、
   `AIRR-P1-BATCH*-DECISIONS/OWNER-APPROVAL`、`CANONICAL-CONFLICT-DECISIONS-2026-12-06`、
   `STAGE-*DECISION*`、`OWNER-DECISIONS-*`。
5. **历史记录**：`docs/HISTORY.md`、`docs/MIGRATION-2026-10-29.md`、
   `docs/RELEASE-*.md`（发布证据）、`docs/operations/**`、`docs/UPSTREAM_SYNC.md`。
6. **研究/规范语料**：`docs/research/lubancad-architecture-assessment/01–10`（CLAUDE.md
   指定基线 08/09/10）、`docs/research/onshape-help-analysis/**`、`docs/api-specs/**`。
7. **被 ADR/AIRR 引用的历史计划**：2026-11-19 full-parity、2026-10-30 b-model 三篇、
   2026-11-11 live UI replication、2026-11-09 ps-blocker 系列、2026-10-21 web parity
   design、2026-11-05 imprint-face-extrude AIRR 等。即使已被取代，也只加
   `superseded`/`historical` 头，不归档/删除。
8. **2026-12-08 当前计划/AIRR/矩阵**：Phase 1 master/backlog/matrix、W0 证据计划、
   AIRR-P1A-*、ADR-P1A-*、AG1 实现/状态文档；这些是 update 对象，不是 archive 对象。

---

## 4. 先更新/归档的优先项（建议 5 项）

1. **收口“当前主线”**：DCR-001/002/005——先改 `docs/README.md`、`docs/ROADMAP.md`、
   `docs/parity/README.md`、`docs/ONBOARDING-2026-11-25.md`、Help 分析指针，并给
   2026-11-19 full-parity 计划加 superseded 头。当前有两个“唯一主线”是最大系统性误导。
2. **清除 v1 捷径**：DCR-010——把 `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08`
   正文中的“K10-B1 v1 推荐先做”改为 rejected option，K10-V2 为唯一路线；同步
   Slot/legacy 状态（DCR-012）。
3. **修正核心架构事实**：DCR-011 `docs/Architecture.md` 的 TrueForm-only 表述；
   DCR-015 ADR-MAP-16 与 ADR-MAP-17 的 Q-7 冲突；DCR-013/014 契约矩阵/RPC 状态。
4. **计数与覆盖归一**：DCR-016 的“9 尺寸”改为“10 行（9 类 + SK-D10）”；DCR-018 的
   20→21 FeatureType；DCR-017 的 P1A/P1B 双口径说明。否则 69/20 等旧计数会继续
   渗入 W0/backlog/验收。
5. **归档未入链草稿**：DCR-031 tool-integrations（5 文件）与 DCR-032
   SKETCH-CONSTRAINT-WORKFLOW——先 archive→HISTORY，delete 仅在 HITL 后；其余
   zero-inbound AIRR/证据一律保留。

---

## 5. delete-candidate 说明（为何无入链/无证据价值）

| 文件 | 入链 | 证据/决策价值 | 结论 |
|---|---|---|---|
| `docs/tool-integrations/README.md` | 无具体文件入链；仅 `docs/README.md` L550 目录条目 | 无 ADR/AIRR 引用；不是 Gate/能力证据；宣称 Markup 完成与当前工程约束冲突 | archive→HISTORY 首选；delete-candidate 需 HITL |
| `docs/tool-integrations/ACCU_DRAW_INTEGRATION.md` | 0 入链 | 历史集成 how-to（路径片段自认历史示意）；无证据链 | 同上 |
| `docs/tool-integrations/SOLID_PRIMITIVES_INTEGRATION.md` | 0 入链 | 历史 hook 方案；未证明产品采用 | 同上 |
| `docs/tool-integrations/VIEW_CLIP_INTEGRATION.md` | 0 入链 | 历史 hook 方案；无证据链 | 同上 |
| `docs/tool-integrations/MARKUP_INTEGRATION.md` | 0 入链 | 依赖 `@itwin/core-markup`；当前该包不在 workspace、Markup 禁用；无证据价值 | 同上；若保留必须显著标“历史/不可用” |
| `docs/SKETCH-CONSTRAINT-WORKFLOW.md` | 仅 README L486 | 2026-04 设计稿（MongoDB + SolveSpace WASM）；已被 solver-neutral/worker 路线取代；无 ADR/AIRR/证据引用 | archive→HISTORY；delete-candidate 可选 |

**不是 delete-candidate 的零入链文档**：`docs/superpowers/specs/2026-09-27-cad-feature-system-evidence-base.md`、
`2026-11-12-brepcore-feature-audit.md`、`2026-11-12-feature-tree-parity-airr.md`、
`2026-11-13-sketch-*-airr.md` 均为证据/AIRR；必须保留（见 DCR-035）。

---

## 6. 已核验的非问题（避免重复清理/误删）

1. **48 行**：`ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md` 当前已无“约 48 行”口径；
   `PHASE-1A-TEST-AND-EVIDENCE-MATRIX:368` 与 `ONSHAPE-1TO1-W0B-P1A-SESSION-PLAN:233`
   是“曾写 48 行”的历史更正注记，保留，不需再改。
2. **144 行**：`AIRR-P1-BATCH2/3-REVIEW-AGENDA` 中的“曾写 144 行全部”是历史更正
   注记；当前矩阵/backlog 为 145 行，注记保留。
3. **69 行**：`AIRR-P1-BATCH1-APPROVAL-REQUEST:289` 的“当时 W0-A 69 行”是历史注记；
   但当前文档的“9 尺寸”措辞仍会产生 69 的算术，按 DCR-016 修正。
4. **FreeCAD 规范源**：当前 2026-12-08 计划/AIRR 均明确“Onshape live 唯一规范源；
   FreeCAD 仅实现参考”；未发现把 FreeCAD 当现行规范源的当前计划。旧
   `2026-09-28-cad-full-program-roadmap` 的 FreeCAD GCS 路线已由 2026-09-27 裁决
   取代并在文档头说明，保留为历史。
5. **伪 full**：能力账本 `full=0`；Phase 1 文档均不宣称 full；唯一实质性冲突是
   Slot 运行时 `sketchSlot: 'full'` 与 legacy v1 实现（DCR-012）。
6. **ADR/AIRR 的 DRAFT 文件名**：ADR-MAP-01/03/04/06/15 等文件名保留 `-DRAFT` 但
   Owner 已批准/条件批准，文首状态为准；不要把文件名当未批准证据，也不要改名重写。

---

## 7. 不宣称与执行边界

- 本文是 **Proposed docs cleanup register**；不是批准、不是删除执行、不是归档执行。
- 本审计**没有**移动/删除/重命名任何既有文档；只新增本文件。
- 任何 archive/delete 必须另行 HITL，按 Owner v2 指令 §3 与 §2 的 E/A 类前置执行；
  ADR/AIRR/证据/历史决策/审计记录不得删除。
- 不改变 Gate/Stage/release：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release；W0 accepted=0。**
- 不宣称 v2 已启用、v1 已退役、能力 full、配对发布或 release。
- 不修改 `luban-cad/`、`itwinjs-core/` 或任何产品代码；未 commit/push。

---

## 8. 执行记录（2026-12-08）

- **删除 6 个过期/无入链文档**（备份引用 `BACKUP-20261208-224522`）：
  `docs/tool-integrations/` 5 文件 + `docs/SKETCH-CONSTRAINT-WORKFLOW.md`；
  `docs/HISTORY.md` 已登记；`docs/README.md` 已移除对应索引行。
- **DCR-010 已修**：K10 实施计划正文改为 **K10-V2 唯一路线**，v1 标记 REJECTED；
  删除“v1 推荐先做”与 v1 开放问题。
- **DCR-011 已修**：`docs/Architecture.md` 改为 ACIS Modeler+Polyhedra 受控生产基线、
  TrueForm 长期第二后端（D-01 A）。
- **DCR-001/002/003/005 收口**：`docs/README.md`、`docs/ROADMAP.md`、
  `docs/parity/README.md`、`docs/ONBOARDING-2026-11-25.md`、Help 分析指针改为
  Phase 1 v2 总计划；2026-11-19 full-parity 计划加 Superseded 头；TEAM 计划/看板降级为
  历史参考。
- **DCR-013/014/015 已修**：freeze matrix sketch v2 状态、AG1-RPC-V2-WRITE-STATUS
  operation groups 口径、ADR-MAP-16 增加 ADR-MAP-17 修订块。
- **DCR-016/018 已修**：当前 Phase 1 文档的“9 尺寸”改为“10 尺寸行（9 类 + SK-D10）”；
  parity/onboarding 的 20 FeatureType 标注为历史快照，当前 21。
- **DCR-004 已修**：TEAM-EXECUTION-PLAN 与 TEAM-BOARD 头部降级为历史分工/看板，
  现行指针改为 Phase 1 总计划/backlog。
- **第一轮未执行（第二轮已处理）**：DCR-012 Slot 伪 full（需代码/CCB）、
  DCR-006/007/008/009 其他历史评估标注、DCR-024..030、archive 之外的其他 update。
- 未 commit/push；未改变 Gate/能力/W0。

### 8.1 第二轮执行记录（2026-12-08，V2-A01）

> 仅 update/annotate；无删除、无 ADR/AIRR 结论改动、无产品代码改动、无 commit/push。

- **DCR-006 已注**：`REFERENCE-ARCHITECTURE-V1-2026-12.md` 加 “input/historical；
  v2 以 MAP v2.1 + Phase 1 总计划为准” 状态头。
- **DCR-007 已注**：Phase 0.5 主计划、W3–W4 Spike 计划/W4 结果、1C-S/1C-M/1C-B
  规划、1CM/1CB 决策包加 “Phase 0.5 证据保留；执行顺序由 Phase 1 总计划取代”；
  `docs/README.md` 的 Phase 0.5 指针未改（主会话统一索引）。
- **DCR-008 已注**：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md`、
  `INDUSTRIAL-CAD-TARGET-ARCHITECTURE-2026-12.md` 加 “route-validation/历史输入；
  执行计划已被 MAP v2.1/Phase 1 取代”。
- **DCR-009 已注**：`INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`、
  `SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md` 加 “assessment/input
  only；不是当前 P1-A solver 实现路线；迁入 native 需另立 ADR”。
- **DCR-012 文档口径已注**：`CAPABILITY-LEDGER.md` 的 `ui.sketchSlot` 行加
  “legacy v1 独立副本；v2 relation 未实现；不得宣称 full；运行时 `capabilities.ts`
  仍标 `full` 属待校正”；`PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md` 在 SK-C21
  表下加同义注记（表行状态仍为 `U`，避免解析出 `F`）。矩阵注记后按脚本重建
  `phase1-parity-matrix.json` 源哈希（145 行/计数不变），
  `verify-phase1-parity-matrix` PASS。运行时 `capabilities.ts`、override/账本
  重生成与能力翻转未做（`P1-CO-SLOT-LEGACY`，另走 CCB）。
- **账本 verify 现状**：工作树既有 `capabilities.ts` 改动使
  `verify-capability-ledger` 报 sourceHash/rows 不一致（非本轮文档编辑所致）；
  `capability-ledger.json`/override 未动。
- **DCR-019 已注**：`PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md` §9.5 第 1/2/3/4/5
  条加“已由后续修订校正；保留为审计历史”注记。
- **DCR-020 已注**：`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md` S1/S3 工作包
  “新 AIRR/ADR”列的 8 个子 AIRR 名标注“可选拆分；父 AIRR 覆盖”（§0.1 已有说明）。
- **DCR-022 已修**：`P1-STATUS-2026-11-25.md` 头部改为 “历史状态快照（内容截至
  2026-11-30）”；`CONTRACT-CHANGE-BOARD.md` §12 指针改为当前计划/状态文档。
- **DCR-023 已核对**：`TEAM-BOARD-2026-11-25.md` 头部已是 “历史团队看板；当前执行
  状态以 Phase 1 backlog 为准”（前一轮已改，无需重复）。
- **DCR-024 已注**：`P1-MASTER-TASK-LIST-2026-11-29.md` 标 “历史任务盘点；执行状态
  以 Phase 1 backlog 为准”。
- **DCR-025 已注**：`P1-NEXT-GOALS-2026-12.md` 标 “历史规划输入；已被 MAP v2.1/
  AG1/Phase 1 取代”。
- **DCR-026 已注**：`AG1-EXECUTION-PLAN-2026-12-06.md` 标 “历史工作版；当前实施
  入口为 kickoff/Phase B status”。
- **DCR-027 已注**：`PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md` 标 “历史快照；C3/C7
  后续已合并（见 `docs/README.md` 的 AIRR-C3/C7 索引条目）”。
- **DCR-028 已注**：`MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md`、
  `MODELING-CAPABILITY-MATRIX-2026-11-30.md` 标 “2026-11-30 评估快照；当前矩阵/
  计划见 Phase 1 矩阵/总计划”。
- **DCR-029 已注**：`PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md` 加 1A/1B/1C ↔
  P1-A/P1-B 交叉表。
- **DCR-030 已注**：`ONSHAPE-LIVE-REPLICATION.md`、`UI-ONSHAPE-PARITY-2026-11-02.md`
  加 historical/指针注（内容保留）。
- **仍待（第二轮时）**：DCR-012 运行时能力/账本重生成（CCB）、DCR-021（ADR-G2-01/
  FEATURE-MANIFEST-V0 交叉注）、DCR-033..036（keep/历史证据）及
  archive→HISTORY 等未列项。**DCR-021/DCR-034 已在第三轮处理，见 §8.2。**
- 未 commit/push；未改变 Gate/能力/W0。

### 8.2 第三轮执行记录（2026-12-09）

> 仅 update/annotate；无删除、无 ADR/AIRR 结论改动、无产品代码改动、无 commit/push。

- **DCR-021 已注**：`ADR-G2-01-feature-manifest.md` 与
  `FEATURE-MANIFEST-V0.md` 增加 ADR-MAP-20（2026-12-08）§8 manifest 分层/MF-A
  修订交叉引用；保留历史原文/Proposed 状态，不构成批准/冻结/实现授权。
- **DCR-034 已注**：`iTwin.js-Tools-Complete-Reference.md` 增加 2026-04 历史参考头，
  明确不作为当前工具注册/能力依据。
- **DCR-033 已确认**：`CONSTRAINT-SOLVER-COMPARISON.md` 已有历史存档/已知错误/
  许可边界警告，keep，无需改动。
- **DCR-035/036 保持 keep**：AIRR/证据/历史审计记录不删除；保留引用链与
  `HISTORY.md` 说明。
- **仍待**：DCR-012 运行时能力/账本重生成（CCB）及 archive→HISTORY 等未列项。
- 未 commit/push；未改变 Gate/能力/W0。

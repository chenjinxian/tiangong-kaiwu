# 玄镜平台文档目录（docs/）

> **命名口径（2026-12-12 Owner 指令）**：平台 **玄镜**；产品 **玄镜CAD（Xuanjing CAD）**；自研几何内核 **玄机几何内核**；自研约束求解器 **玄机约束求解器**；公司 **云基智慧工程股份有限公司**。代码标识符、包名与路径（`luban-cad`、`@luban-cad/*`、`Luban*`、`luban-backend` 等）暂不重命名，以代码为准。
>
> **当前阶段（历史快照，2026-12-12）**：任务理清 + 目标架构（Proposed）。**Owner 2026-12-12 已决单轨收敛：SketchDesign v2-only 产品路线 + RPC 1.92 下限（ADR-FT-08 / CCB-20261212-002 / X-40 / X-41；旧 v1 草图文档只读、不迁移；无 v2 写路径的工具在补齐前禁用；V1 wire 删除另立 S5 breaking/major；实现按 S1–S6；S3 web 路由已合入（cfda415e/c5752d54/8bbb1c7a），静态门通过、真栈 e2e 未执行）。** **7 个 ADR/冻结包已条件批准（Owner/ARB/CCB signed by chenjinxian under X-39；CCB-20261212-001 Conditional Approved；冻结矩阵 §2.4 architecture conditional；interface/schema 未冻结）；VS-0 spec 已建、typecheck/list/lint 通过，但 true-stack 预检 BLOCKED（契约/MS 产物/Hub fresh-DB/native digest）；M15 无 E2/E3 证据；v1 wire 仍在但产品写路径 fail-closed（S5 BLOCKED），契约源码 1.94.0（2.0 WIP 分支未合并）；S4 补齐计划/S5 退役 ADR 已建（Proposed）；Owner 已批准部分 AIRR/ADR 文档方向，但无独立 CCB/ARB/G2 冻结、无发布（CCB-20261212-002 为单人签署的产品路线记录）；Gate 不变。** 团队派工见 `architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`。**2026-12-13 第四轮 Owner 指令：架构统一/单一命名/直接重构优先；见 [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](./architecture/ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md) 与 [FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13](./architecture/FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13.md)。**
>
> **2026-12-14 状态**：R1-1a/1.95.0 已合入公开 `main` 并发布公开预览候选 `backend-20261214-r1a`（GitHub **Pre-release**；四镜像同 tag；无 SBOM/签名/独立 QA、无 1.92 回滚对，不得用于生产；见 [RELEASE-backend-20261214-r1a.md](./RELEASE-backend-20261214-r1a.md)）。团队统一以 `main` 为代码基线；能力账本 full=0，S4c/S4d/S4f/S5 未闭合。
>
> **2026-12-12 清理**：保留当前规则/架构/派工/当前 AIRR 卷与目录/当前 ADR/能力矩阵/研究/运维/证据模板；清理约 551 篇历史 ADR、旧 AIRR、旧状态/审计/证据、superpowers 计划稿和旧 release notes（另 3 个旧 JSON）。删除记录见 [HISTORY.md](./HISTORY.md)。

---

## 1. 当前入口

| 文档 | 用途 |
|---|---|
| [CLAUDE.md](../CLAUDE.md) | 整体架构、开发规范、P0 红线、团队协作、Git 分支/提交/合并规则 |
| [README.md](../README.md) | 产品与子项目总览、快速开始、技术底座 |
| [DEVELOPMENT-RULES.md](./DEVELOPMENT-RULES.md) | **开发规则唯一权威（v1.2）**：P0 平台宪法（含 P0-11 单一架构/单一命名/直接重构）+ P1 工程规则 + AIRR/例外机制 |
| [architecture/ADR-FREEZE-PACK-2026-12-12.md](./architecture/ADR-FREEZE-PACK-2026-12-12.md) | **7 个 ADR/冻结包入口**：有序历史、身份、端口、Feature layer/q*、命令/undo/版本、BIS 底座、内核/求解器 |
| [architecture/ADR-FREEZE-REVIEW-PACKET-2026-12-12.md](./architecture/ADR-FREEZE-REVIEW-PACKET-2026-12-12.md) | **Owner/ARB/CCB 评审包**（Conditionally Approved；含条件、签字表） |
| [architecture/ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md](./architecture/ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md) | **单轨收敛（v2-only + RPC 1.92 下限）**：Owner 决策、CCB/X-40/X-41、S1–S6 |
| [architecture/TECHNICAL-ARCHITECTURE-2026-12-12.md](./architecture/TECHNICAL-ARCHITECTURE-2026-12-12.md) | **目标技术架构与建模闭环**：分层、数据模型、执行、版本、模块地图 |
| [architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md) | **特征树全架构**：草图→约束→区域→特征→树编辑→undo→持久化 |
| [architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md](./architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md) | **M01–M15 模块技术路线/实现原理** |
| [architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md](./architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md) | as-built/default-off 状态快照（当前实现状态） |
| [architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) | **团队派工入口**：8 子项目 / 14 模块 / 46 包 / 330 行 / 19 槽位；M15 闭环集成叠加层 |
| [superpowers/specs/phase1-task-registry.json](./superpowers/specs/phase1-task-registry.json) | **330 行任务字典** |
| [superpowers/specs/phase1-decisions.json](./superpowers/specs/phase1-decisions.json) | Owner 决策记录 |
| [architecture/OWNER-APPROVAL-2026-12-12.md](./architecture/OWNER-APPROVAL-2026-12-12.md) | Owner 文档/方向批准记录入口 |

### 子项目 README

| 子项目 | 文档 |
|---|---|
| 总仓/产品总览 | [../README.md](../README.md) |
| 应用仓（web/viewer/editor/shared） | [../luban-cad/README.md](../luban-cad/README.md) |
| 产品 Web | [../luban-cad/apps/web/README.md](../luban-cad/apps/web/README.md) |
| Shared 契约 | [../luban-cad/packages/shared/README.md](../luban-cad/packages/shared/README.md) |
| Viewer 基座 | [../luban-cad/packages/viewer/README.md](../luban-cad/packages/viewer/README.md) |
| Editor 基座 | [../luban-cad/packages/editor/README.md](../luban-cad/packages/editor/README.md) |
| 脚本 | [../scripts/README.md](../scripts/README.md) |
| 部署 | [../deploy/README.md](../deploy/README.md) |

## 2. 工作安排与任务

| 文档 | 用途 |
|---|---|
| [architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) | 子项目→模块→包→任务→槽位→依赖；§7 M15 闭环集成视图 |
| [architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md) | 特征树闭环：VS-C0/SK/EX/TR/PS/AI/QA 与验收 |
| [superpowers/specs/phase1-task-registry.json](./superpowers/specs/phase1-task-registry.json) | 机器可读任务登记册（canonical 46/330/19；M15 为叠加层） |
| [superpowers/specs/phase1-decisions.json](./superpowers/specs/phase1-decisions.json) | 决策/待办门登记 |
| [architecture/A0-SLOT-HANDOVER-INDEX-2026-12-14.md](./architecture/A0-SLOT-HANDOVER-INDEX-2026-12-14.md) | **A0 槽位 25 任务交接总表（登记）**：taskId→交付物/阻塞/证据映射（25/25）、7 brief 覆盖、按角色后续动作；认领/开工授权待 Owner；非冻结/非发布/非法律意见 |
| [architecture/A0-STF-001-ROLE-PROFILES-2026-12-14.md](./architecture/A0-STF-001-ROLE-PROFILES-2026-12-14.md) | **STF-001 提案（E0；registry `listed`）**：19/19 槽角色画像 + P-SUP-01..09 补充包设计；待 Owner 确认，非批准/非排期/非人事任命 |
| [architecture/A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md](./architecture/A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md) | **STF-002 提案（E0；`listed`）**：19+9 KPI 表、容量场景（S19/S21/S8/S4）、瓶颈表与重算规则；待 Owner 确认，非工期/非预算承诺 |
| [architecture/A0-STF-003-COST-LICENSE-BUDGET-2026-12-14.md](./architecture/A0-STF-003-COST-LICENSE-BUDGET-2026-12-14.md) | **STF-003 提案（E0；`listed`）**：预算科目/计费口径/许可预算单列/采购触发；全部未询价/未批准，无金额/供应商价格 |
| [architecture/A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md](./architecture/A0-STF-004-DEPENDENCY-SCHEDULE-PROCUREMENT-2026-12-14.md) | **STF-004 提案（E0；`listed`）**：LB-0..LB-5 依赖波次、资源负载、采购/许可里程碑；L0–L21 唯一执行顺序（W 仅标签）；不承诺日期 |
| [architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md](./architecture/A0-DEFERRED-SECURITY-REGISTER-2026-12-14.md) | **SEC-006/007/009 延期登记（仅登记；deferred-by-P17）**：不排产、不计完成度；不改变 Gate |

## 3. 架构、契约与决策

| 文档 | 用途 |
|---|---|
| [architecture/ADR-FREEZE-PACK-2026-12-12.md](./architecture/ADR-FREEZE-PACK-2026-12-12.md) | 7 个 ADR/冻结包与审批路径（开发前必须冻结） |
| [architecture/ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md](./architecture/ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md) | **单轨收敛决策**：v2-only 产品路线 + RPC 1.92 下限；旧 v1 文档只读；S1–S6 切片与门 |
| [architecture/AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md](./architecture/AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md) | **S3 代码已落地（cfda415e/c5752d54 + residuals R1–R4），静态门通过**：v2-only 路由、全文档只读（含边删除/命令面板/undo）、v1 写 fail-closed、工具禁用、v2 输出接线；R1 稳定码、R2 逐命令账本（136 行）、R3 e2e 静态盘点/退役、R4 残留 v1 写删除；真栈未执行，UI e2e 迁移（95 spec）仍为 QA 残余 |
| [architecture/AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md](./architecture/AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md) | **S4 补齐计划（Proposed）**：工具/实体/外部引用/求解/输出/undo 差距、切片 S4a–S4f、blocker 矩阵；不是实现授权 |
| [architecture/ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md](./architecture/ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md) | **单一技术架构 ADR（Proposed；Owner 2026-12-13 方向）**：草图/约束、特征/求值、特征树/BIS、命名的推荐决策与 R0–R5 重构门；禁止 V1/V2/V3 并行实现/命名，唯一兼容面为旧文档只读解码；不是实现授权/发布 |
| [architecture/ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md](./architecture/ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md) | **四域架构评审登记册（只读）**：草图/约束、特征/求值、特征树/BIS、命名/重构评审 ID、范围、方法与关键结论；不是 ARB/CCB/QA 签字；完整输出不入公开仓 |
| [architecture/R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md](./architecture/R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md) | **R0 allowlist 与 R1 共享契约切片（Owner 2026-12-14 确认进入 R0/R1）**：现存 V1/V2 标识符冻结只减不增、22 legacy FeatureType→17 canonical 映射、R1-1..5 切片/门；ARB/CCB 未签，非实现/发布 |
| [architecture/AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md](./architecture/AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md) | **R1-1a identity/refs 单一规范命名 AIRR（Owner 2026-12-14 批准 D-R1A-1..11 并授权实现）**：`identity-v2`→canonical `identity`、v1 拆 `unpinned-identity`/`legacy-identity`、query 碰撞下沉 `Query*`、`SketchVertexRole` RT-16 命名消歧、RPC `SketchRef`→`SketchSubEntityRef`、wire 字面值冻结；已配对/真栈验证、push 并随 `backend-20261214-r1a` 发布 Pre-release（非生产） |
| [architecture/AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md](./architecture/AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md) | **R1-2 history/command/read 底座 AIRR 草案（Proposed/未批准）**：单一 `HistoryRow`/`InputEdge`/`OutputPort`/`FeatureCommand`/journal/undo；preview=commit planDigest、幂等、零写、Legacy 只读；建议 1.96.0；无实现/证据/冻结/发布 |
| [architecture/AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md](./architecture/AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md) | **R1-3 草图语义 AIRR 草案（Proposed/未批准）**：RegionRef live/pinned、平面/面引用与 imprint、顶点语义 designHash、`SketchSolveInput/Result/View`、preview/幂等/undo、下游重算与 X-41 回归；建议 1.97.0；无实现/证据/冻结/发布 |
| [architecture/AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md](./architecture/AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md) | **R1-4 FeatureDefinition 单一源 AIRR 草案（Proposed/未批准）**：definition-first、17 canonical + 21 variants + 22 legacy alias、生成链/`--check`/golden、删除 shadow 源；含既有 golden/anchor known-red；无实现/证据/冻结/发布 |
| [architecture/DECISION-WIP-HUB-NATIVE-ACIS-ALIGNMENT-2026-12-14.md](./architecture/DECISION-WIP-HUB-NATIVE-ACIS-ALIGNMENT-2026-12-14.md) | **Hub/native/ACIS WIP 对齐决策（Owner 2026-12-14 授权）**：公开 2.0 WIP 分支 park 只读、native 工作线保留、ACIS 仅 Modeler+Polyhedra、Hub/backend/DanQing 隔离、破坏性动作 HITL；D-WIP-1..10；不是清理/合并/发布 |
| [architecture/TEAM-DISPATCH-SKETCH-CONSTRAINTS-FEATURES-2026-12-14.md](./architecture/TEAM-DISPATCH-SKETCH-CONSTRAINTS-FEATURES-2026-12-14.md) | **草图/约束/特征/特征树槽位分派包（Owner 2026-12-14 授权分派）**：按 19 槽位/46 包映射到三个核心流程与特征树，含依赖、AIRR/ADR 前置、证据等级、前两周交付、交接模板与 Owner 未决项；姓名由 Owner/模块 owner 填，不是 AIRR/证据/发布 |
| [dispatch/2026-12-14/README.md](./dispatch/2026-12-14/README.md) | **19 槽位可认领派工单**：每槽一张 `SLOT-<id>.md` 卡（任务 ID、第一交付、门禁、证据、边界、风险、交接/回滚），由 registry 生成；待 Owner/模块 owner 填名确认，不是开工授权/AIRR/证据/发布 |
| [architecture/FEATURE-TREE-DEEP-DIVE-AND-REFACTOR-2026-12-14.md](./architecture/FEATURE-TREE-DEEP-DIVE-AND-REFACTOR-2026-12-14.md) | **特征树深挖与重构路线（Owner 2026-12-14 授权研究）**：当前 legacy/canonical 双读、双行/ports 三形状、undo/cursor/持久化差距（P0）、R1-2→R1-4→R2→R3→R4 切片、TR-1..5 建议、槽位映射与持续研究机制；不是 AIRR/证据/发布 |
| [architecture/FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13.md](./architecture/FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13.md) | **建模功能全面审计与 19 槽位工作包（Proposed）**：22 FeatureType + 17 未建模接口 A–F 审计/重做表、WP-FA-0..8、逐槽位工作流；姓名由 Owner 填；不替代 CCB/ARB/QA 签字 |
| [architecture/REMAINING-WORK-UNIFIED-PLAN-2026-12-13.md](./architecture/REMAINING-WORK-UNIFIED-PLAN-2026-12-13.md) | **剩余工作统一计划（Proposed；Owner 授权 1.94 统一+清理，不推送/不发布）**：P0 卫生/清理登记恢复、P1 版本配对与逐仓推送（需逐项授权）、P2 S4a–d/f/M15 功能门（S4e 仅排期）、P3 S5 完成与 1.92 回滚基线、P4 2.0 配对发布（Owner 已决）、P5 发布后清理；含 2026-12-13 只读审计差距、owner/门禁/回滚/“不做” |
| [architecture/OLD-CODE-CLEANUP-REGISTER-2026-12-13.md](./architecture/OLD-CODE-CLEANUP-REGISTER-2026-12-13.md) | **旧代码清理登记册（执行记录）**：恢复 2026-12-11 计划的可追溯性；A1 7 项/A2-01 已删、A2-02 本分支删除、A2-03 接线保留；34 条已合并分支删除；旧 tgz/备份/6 个镜像删除（名义约 4.8GB）；V1 旧路径按 2.0 breaking 未执行；feature-manifest 6 个 pre-existing 失败已登记；native/ACIS/Hub WIP 未动 |
| [architecture/AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md](./architecture/AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md) | **S4a 切片 AIRR（Owner 已授权；E1 已实现）**：Offset/Slot/Fillet/Chamfer/剪贴板纯规划器与单批提交；工具保持禁用，真栈未执行 |
| [architecture/AIRR-FT08-S4F-PRODUCTIZATION-2026-12-12.md](./architecture/AIRR-FT08-S4F-PRODUCTIZATION-2026-12-12.md) | **S4f 产品化 AIRR（Proposed）**：solver/output/undo/feature-consume、artifact-mode E2/E3、release/QA 门；source-mode 与 candidate artifact-layout (local, non-release) 证据、solver 冲突零写负例、output 原因/RegionRefV2 10-cell 负例矩阵、output stale-revision test-only off-group 变体（2 passed/18.5s；非产品 ON profile、ready-redo 未证）与冗余 warning（成功非零写）已记录；S4F-05/08/11 仅部分覆盖，非发布 |
| [architecture/OWNER-AUTHORIZATION-2026-12-13.md](./architecture/OWNER-AUTHORIZATION-2026-12-13.md) | **Owner 2026-12-13 第二/三/四轮授权**：第二轮 S4b/S4c/S4d/S4f/S5（S4e 仅排期；S4f/S5 条件性发布）；第三轮 1.94 统一+清理（V1 删除升 2.0 breaking，不推送/不发布）；第四轮架构优先、单一命名/直接重构、22 特征审计/重做与 19 槽位派工；不等于 CCB/ARB/Legal/QA 签字 |
| [architecture/S4E-WORK-BREAKDOWN-2026-12-13.md](./architecture/S4E-WORK-BREAKDOWN-2026-12-13.md) | **S4e 工作拆解（仅排期，不实现）**：DXF 导入/导出、DWG/ODA、字体/文本、图像 WBS 与许可门禁；未接入口，能力不变 |
| [architecture/AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md](./architecture/AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md) | **S4b 切片 AIRR（Owner 2026-12-13 授权 E1/产品化；E1 已实现；E2 test-only + E2/E3 产品路径 PASS）**：Midline line+point+midpoint、Transform translation-only v1-equivalent 规划器；E2 产品 2 passed/49.8s（output off）；E3 产品 2 passed/37.3s（output ON、extrude 体积 1000、Midline 共存非 profile）；source-mode 配对 1.93 MS；非 artifact-mode/live/1:1/QA |
| [architecture/S4C-DECISION-PACKET-2026-12-13.md](./architecture/S4C-DECISION-PACKET-2026-12-13.md) | **S4c 决策包（Proposed）**：entityClass 微批、实体白名单扩展、rectangle/polygon freeze、chain offset/slot width；**S4c-1 entityClass 1.94 + web E1 + 私有配对 default-off 已实现**；E2/CCB/ARB 与其余子项未完成/blocked |
| [architecture/AIRR-S4C-1-ENTITYCLASS-2026-12-13.md](./architecture/AIRR-S4C-1-ENTITYCLASS-2026-12-13.md) | **S4c-1 AIRR**：`updateEntity.entityClass` 1.94 additive、default-off、私有配对 + web E1；CCB/ARB 未签；无能力/E2/发布声明 |
| [architecture/ADR-S4D-EXTERNAL-REFS-2026-12-13.md](./architecture/ADR-S4D-EXTERNAL-REFS-2026-12-13.md) | **S4d 外部引用 ADR/AIRR 草案（Proposed）**：externalRef 写 op/external binding/Use/Pierce/Intersection 分期、pin/失败零写/后端 X 项；依赖 S4c，CCB/配对 backend 未批 |
| [architecture/S4F-DECISION-PACKET-2026-12-12.md](./architecture/S4F-DECISION-PACKET-2026-12-12.md) | **S4f 决策包（Owner 2026-12-13 四项选 A；CCB/ARB 待；outputState 1.93 已实现）**：D-A13 保守 deferral、D-A14 enforce+undo group 同批、outputState additive（1.93 已实现）、relations 纳入产品 profile（未冻结） |
| [evidence/S4F-EVIDENCE-PACKAGE-SKELETON-2026-12-12.md](./evidence/S4F-EVIDENCE-PACKAGE-SKELETON-2026-12-12.md) | **S4f 发布/QA 证据包骨架（占位）**：artifact-mode 矩阵、负例、release 门与签收；非 PASS |
| [evidence/RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md](./evidence/RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md) | **backend-20261214-r1a 发布真栈证据**：契约门 release 模式、artifact 握手 1.95.0、verify-stack 16/17+1 WARN、发布镜像 UI smoke 2 passed、发布资产/镜像 digest；非全量 e2e/独立 QA/签名 |
| [architecture/X-42-SKETCH-TREE-V2-PROJECTION-2026-12-12.md](./architecture/X-42-SKETCH-TREE-V2-PROJECTION-2026-12-12.md) | **X-42 跨仓接口项（私有本地已修复，未发布）**：`getFeatureTree` sketch 行投影 `paramsVersion:2`；UI 已越过只读分类；native 39-op 已本地对齐，E3 source-mode 与 candidate artifact-layout 通过（非 release/QA）；无 shared/版本变更 |
| [architecture/ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md](./architecture/ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md) | **S5 V1 wire 退役 ADR/检查单（Proposed，BLOCKED）**：V1 方法/字段/接口、2.0 major 建议、配对发布/证据/回滚门；调用方 inventory 已按当前代码修正（产品 web 0 处 V1 草图写） |
| [architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md](./architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md) | **S5 配对发布/回滚 runbook 草案（Proposed，BLOCKED）**：backend→web、fail-closed 窗口、manifest/hygiene/SBOM/native digest、verify-stack Release、digest-pinned 回滚对、CCB breaking 草稿；无批准、无 tag/digest |
| [architecture/ADR-FREEZE-REVIEW-PACKET-2026-12-12.md](./architecture/ADR-FREEZE-REVIEW-PACKET-2026-12-12.md) | Owner/ARB/CCB 评审包与签字表（Conditional Approved） |
| [architecture/TECHNICAL-ARCHITECTURE-2026-12-12.md](./architecture/TECHNICAL-ARCHITECTURE-2026-12-12.md) | 目标技术架构、数据模型、建模闭环、部署/版本 |
| [architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md) | 特征树全部架构与技术方案（草图/约束/特征/树编辑/undo） |
| [architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md](./architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md) | M01–M15 每模块技术路线、实现原理、验收/风险 |
| [architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md](./architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md) | 产品目标与工程原则 |
| [architecture/INTERFACE-FREEZE-MATRIX.md](./architecture/INTERFACE-FREEZE-MATRIX.md) | 跨仓接口冻结与变更规则 |
| [architecture/CANONICAL-SOURCES.md](./architecture/CANONICAL-SOURCES.md) | 规范来源与参考实现优先级 |
| [architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md](./architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md) | 关键架构冲突裁决 |
| [architecture/EXCEPTIONS.md](./architecture/EXCEPTIONS.md) | P0/P1 例外与债务登记 |
| [architecture/CONTRACT-CHANGE-BOARD.md](./architecture/CONTRACT-CHANGE-BOARD.md) | 契约变更板 |
| [architecture/AIRR-TEMPLATE.md](./architecture/AIRR-TEMPLATE.md) | AIRR 模板与开工门 |
| [architecture/AIRR-VOLUME-INDEX-2026-12-12.md](./architecture/AIRR-VOLUME-INDEX-2026-12-12.md) | 当前 AIRR 卷索引 |
| `architecture/ADR-MAP-*`、`ADR-P1A-*`、选定的 `ADR-G2-*`/`ADR-G0-*`、`ADR-SOLVERCORE-*` | 当前架构/契约/特征决策 |
| `architecture/AIRR-{VOLUME,CATALOG}-*`、`AIRR-*-VERTICAL-SLICE-*`、`AIRR-*-BLOCKER-RESOLUTION-*` | 当前 AIRR 卷/目录/首切片/阻断处置 |
| [architecture/ADR-SOLVERCORE-2026-12-12.md](./architecture/ADR-SOLVERCORE-2026-12-12.md) | SolverCore 模块边界/接口/后端/许可 |
| [architecture/SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md](./architecture/SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md) | NS-001..012 接口冻结提案（未冻结） |
| [architecture/AIRR-EVALUATOR-2026-12-12.md](./architecture/AIRR-EVALUATOR-2026-12-12.md) | Evaluator v2/多输出/undo 设计 |
| [architecture/A0-CONTRACT-VERSION-TRAIN-REGISTER-2026-12-14.md](./architecture/A0-CONTRACT-VERSION-TRAIN-REGISTER-2026-12-14.md) | **X-001 版本列车/冻结/配对状态登记（登记；非冻结/非发布）**：1.85→1.95 列车表（CCB 签字事实与 freezeStatus 分列）、D-192=C 双状态、1.92 回滚对不存在；列车定义为治理提议 |
| [architecture/A0-NATIVE-INTERFACE-DELIVERY-MATRIX-2026-12-14.md](./architecture/A0-NATIVE-INTERFACE-DELIVERY-MATRIX-2026-12-14.md) | **X-002 Native 接口交付矩阵（登记；接口未冻结）**：116 exports/39 ops/`interfaceVersion 2` 基线、编译期+运行时握手、稳定错误码、交付/provenance 要求；provenance pin 未闭合、X-07 仍 open |
| [architecture/A0-HUB-REST-CONTRACT-ALIGNMENT-2026-12-14.md](./architecture/A0-HUB-REST-CONTRACT-ALIGNMENT-2026-12-14.md) | **X-003 Hub REST 契约对齐矩阵（登记；API 未冻结）**：6 份官方 Hub 规格 + 1 份自生成 RPC 规格、3 个官方 client 封装、本地 Hub 基线；逐端点差异未执行（A0+H1） |
| [architecture/A0-MCP-SCHEMA-G1-STUB-FRAMEWORK-2026-12-14.md](./architecture/A0-MCP-SCHEMA-G1-STUB-FRAMEWORK-2026-12-14.md) | **X-007 MCP schema G1 stub 框架（仅 G1 框架；未生成/未冻结/未启用）**：工具身份/唯一 manifest 引用/HITL/零写/审计；shadow manifest `frozen 0/21`；G2 前置（C-001+C-009+21/21）未达成 |
| [architecture/A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md](./architecture/A0-SOLVERCORE-X-006-FREEZE-STATUS-REGISTER-2026-12-14.md) | **X-006 SolverCore 冻结状态登记（登记；非冻结/非实现）**：X-006a 接口 v0 / X-006b 后端交付冻结两段；SolverCore 不存在、接口未冻结；NS-009 未闭合 |
| [architecture/A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14.md](./architecture/A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14.md) | **X-008 发布配对矩阵计划（只出计划；非发布）**：shared→backend→web、native→backend、Hub/WA/BFF 配对；manifest/SBOM/签名/独立 QA/Legal 缺口与 1.92 回滚对不存在 |
| [architecture/A0-ONSHAPE-REGISTRY-X-010A-POLICY-2026-12-14.md](./architecture/A0-ONSHAPE-REGISTRY-X-010A-POLICY-2026-12-14.md) | **X-010a Onshape registry schema/身份策略 v0（登记；行内容未冻结/未和解）**：interfaceId 规则、字段矩阵、evidenceStatus 冻结禁令、NR-001..010 框架；X-010b 待 C-001 |
| [architecture/A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md](./architecture/A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md) | **X-005/LGL-001 ACIS 许可/模块处置 Register v0.1（工程侧登记；Legal 未确认；非授权/非法律意见）**：Modeler+Polyhedra 授权基础、使用类别（工程口径）、逐模块处置、门禁与稳定码、版本化规则 |
| [architecture/A0-UNAUTHORIZED-CAPABILITY-DISPOSITION-MATRIX-2026-12-14.md](./architecture/A0-UNAUTHORIZED-CAPABILITY-DISPOSITION-MATRIX-2026-12-14.md) | **LGL-002 未授权能力逐项处置矩阵 v0.1（工程侧登记；Legal 未确认）**：全部条目“拒绝（未获书面结论）”；不接线、不进 conformance、结论版本化 |
| [architecture/A0-LGL-003-NODS-DISPOSITION-AND-RELEASE-REJECT-2026-12-14.md](./architecture/A0-LGL-003-NODS-DISPOSITION-AND-RELEASE-REJECT-2026-12-14.md) | **LGL-003 NODS 处置登记（仅登记；Legal 未确认）**：3 处原文引用、候选 `prohibited-until-legal`、release/packaging 硬拒绝目标规则；NODS 定义待提供、自动硬拒绝未接线 |
| [architecture/A0-LGL-004-GPL-ONPREM-POSTURE-2026-12-14.md](./architecture/A0-LGL-004-GPL-ONPREM-POSTURE-2026-12-14.md) | **LGL-004 GPL/LGPL/on-prem 姿态登记（工程侧姿态；Legal 未确认；非许可结论）**：分发形态×后端×链接方式×义务矩阵；libslvs 仅纯云 SaaS、on-prem/客户端红线；D10 不豁免 P0-09 |
| [architecture/A0-LGL-005-COMMERCIAL-FALLBACK-AND-PROCUREMENT-PATH-2026-12-14.md](./architecture/A0-LGL-005-COMMERCIAL-FALLBACK-AND-PROCUREMENT-PATH-2026-12-14.md) | **LGL-005 商业兜底与采购路径登记（登记；未询价/未选型/未承诺）**：ACIS InterOp/HOOPS/OCCT/D-Cubed/ODA/Ansatz 候选、触发条件、预算科目占位；无价格、不承诺采购 |
| [architecture/A0-LGL-006-COMPLIANCE-EVIDENCE-RELEASE-GATE-REVIEW-2026-12-14.md](./architecture/A0-LGL-006-COMPLIANCE-EVIDENCE-RELEASE-GATE-REVIEW-2026-12-14.md) | **LGL-006 合规证据/发布门/复审机制登记（登记；Legal/QA 未签；release 仍 blocked）**：现存门证明边界、发布等级 L0–L4 草案（`proposed`）、发布候选扫描清单、复审 triggers |
| [architecture/R1-DECISION-STATUS-REGISTER-2026-12-14.md](./architecture/R1-DECISION-STATUS-REGISTER-2026-12-14.md) | **A-C0 R1 决策状态登记（全部待决；非批准/非签字/非冻结）**：R1-2/R1-3/R1-4 的 26 条 D-R12/D-R13/D-R14；1.96/1.97 仅提案；CCB-20261214-002/003/004 为 Proposed |
| [architecture/Q1-QN-004-TELEMETRY-ANALYTICS-SPEC-AND-PRIVACY-PLAN-2026-12-14.md](./architecture/Q1-QN-004-TELEMETRY-ANALYTICS-SPEC-AND-PRIVACY-PLAN-2026-12-14.md) | **QN-004 遥测/分析 schema 与隐私计划（E0 规格草案；registry `listed`；未实现/未证据/未批准）**：事件白名单/禁止清单/default-off、隐私评审清单（未执行）、opt-out/采样/看板规格（`TBD`）；服务端后端待定；非证据/非发布 |
| [architecture/Q1-QN-008-NFR-REGISTER-AND-QUALITY-GATE-2026-12-14.md](./architecture/Q1-QN-008-NFR-REGISTER-AND-QUALITY-GATE-2026-12-14.md) | **QN-008 NFR 登记表与质量门定义 v0（E0 登记；`listed`；未测）**：28 行 NFR 全 `TBD`/`TBD-BM`/`not-evidenced`；门定义/状态词/红测试引用（15 行 open）/看板规格；只出 Gate 建议包，非 Gate 结论 |
| [architecture/Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md](./architecture/Q1-DEFERRED-SEC-008-REGISTER-2026-12-14.md) | **SEC-008 备份/恢复/DR 延期登记（仅登记；deferred-by-P17）**：P-17=B/P-18=A 依据、验收现状（全部无证据）、旧 operations 资产非证据定位；不排产/不计完成度；非批准/非发布 |
| [architecture/Q1-SLOT-HANDOVER-INDEX-2026-12-14.md](./architecture/Q1-SLOT-HANDOVER-INDEX-2026-12-14.md) | **Q1 槽位 18 任务交接总表（E0/E1 登记；认领/开工授权待 Owner）**：18/18 taskId→交付物/阻塞/证据映射、R1 独立证据计划挂靠、未闭合清单；非证据执行/非签收/非发布 |

## 4. 能力、证据与质量

| 文档 | 用途 |
|---|---|
| [parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md](./parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md) | C-C0 147 行能力追踪矩阵（规划覆盖，非证据） |
| [parity/C002-ASSEMBLY-CAPABILITY-MATRIX.md](./parity/C002-ASSEMBLY-CAPABILITY-MATRIX.md) | C-002 48 行装配能力矩阵 |
| [parity/CAPABILITY-LEDGER.md](./parity/CAPABILITY-LEDGER.md) | 能力账本 |
| [parity/STATUS-DEFINITIONS.md](./parity/STATUS-DEFINITIONS.md) | 能力状态口径 |
| [parity/KERNEL-BOUNDARIES.md](./parity/KERNEL-BOUNDARIES.md) | 内核边界 |
| [evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md](./evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md) | E0–E4 证据记录模板 |
| [evidence/TRUE-STACK-RUNBOOK-2026-12-12.md](./evidence/TRUE-STACK-RUNBOOK-2026-12-12.md) | 真栈验证手册 |
| [evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md](./evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md) | VS-0 v1 基线 preflight：**已 BLOCKED，且 v1 spec 已按 FT-08 退休**；不得作为 v2 证据 |
| [evidence/S2-DEAD-CODE-AUDIT-2026-12-12.md](./evidence/S2-DEAD-CODE-AUDIT-2026-12-12.md) | S2 单轨清理 E1 审计：内部 V1 信封/8 组死代码删除/OpenAPI 重生成；真栈未执行 |
| [evidence/S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md](./evidence/S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md) | S3 v2-only 路由 E1 静态证据：typecheck/lint/unit、freeze/bundle、工具/能力降级；真栈/e2e 未执行 |
| [evidence/S3-E2E-V2-ONLY-INVENTORY-2026-12-12.md](./evidence/S3-E2E-V2-ONLY-INVENTORY-2026-12-12.md) | S3 e2e 静态盘点：3 组 off/shadow 场景退役、忽略 env 清理、legacy-wire 头注、95 个待重写 UI spec；true-stack 未执行 |
| [evidence/S4A-WEB-PLANNERS-STATIC-2026-12-12.md](./evidence/S4A-WEB-PLANNERS-STATIC-2026-12-12.md) | S4a 规划器 E1 静态证据：单批计划层、Offset/Slot/Fillet/Chamfer/剪贴板/树粘贴规划器、单测与禁用门；入口未启用，真栈未执行 |
| [evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md](./evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md) | S4b 规划器 E1 静态证据：Midline/Transform 纯规划器、共享顶点 helper 抽取、targeted 116 tests + web 全量 272 files/4993 tests、`tsc --noEmit`/targeted eslint 通过；工具/入口未接线仍禁用，E1 时真栈/产品 E2/E3/QA 未执行（后续 E2 test-only 集成见下行） |
| [evidence/S4B-PRODUCT-E3-2026-12-13.md](./evidence/S4B-PRODUCT-E3-2026-12-13.md) | **S4b 产品 E3（2026-12-13）**：output ON；真实 v2 UI/Transform/Midline Ribbon/FeatureDialog/applyFeatureOp；2 passed/37.3s；Transform/Midline/extrude（体积 1000）/undo/redo/冷重开全 PASS；Midline 为共存几何、不属于 profile；source-mode 配对 1.93；1.94 local candidate artifact-layout 复跑 E2/E3 passed；非 release/live/QA |
| [evidence/S4F-REASON-MATRIX-2026-12-13.md](./evidence/S4F-REASON-MATRIX-2026-12-13.md) | **S4F 读取原因矩阵（2026-12-13，test-only）**：私有 `d130e8a` 覆盖 unsupported-version/scope-mismatch/solve-mismatch/not-solved/invalid-envelope/legacy stub/not-v2，零写/严格 envelope；19/19 + 相关 86/118/134 tests；artifact-mode/QA/release 未完成 |
| [evidence/S4F-OUTPUTSTATE-2026-12-13.md](./evidence/S4F-OUTPUTSTATE-2026-12-13.md) | **S4F outputState（2026-12-13）**：shared 1.93 + 私有配对 + web 消费；严格 produced/failed/disabled；E3 真栈观测 produced rev1/rev2；旧客户端省略/失败/disabled 单测；1.94 候选 tgz 已安装并 artifact-layout 复跑（E2/E3 2+2 passed）；非 release/QA；S4F 未完成 |
| [evidence/S4B-PRODUCT-E2-2026-12-13.md](./evidence/S4B-PRODUCT-E2-2026-12-13.md) | **S4b 产品 E2（2026-12-13）**：真实 Ribbon + canvas 工具/gizmo + 选择权威；2 passed/49.8s；Midline 3-op、Transform 平移/共享顶点、undo/redo、零写失败、push、冷重开全 PASS；配对 1.93 source-mode MS + release 栈代理、output off；非 artifact-mode/live/1:1/独立 QA；E3 已另行通过（output ON）；1.94 local candidate artifact-layout 复跑 E2 2 passed/1.3m（见 E2/E3 证据） |
| [evidence/S4B-TESTONLY-E2-PLANNERS-2026-12-13.md](./evidence/S4B-TESTONLY-E2-PLANNERS-2026-12-13.md) | S4b E2 test-only 规划器集成：独立 spec/config/runner；既有 release 栈（291xx 代理）+ candidate MS（local, non-release，`:29101`），非隔离栈/fresh DB、gates operator 声明；test-only 页面适配器走真实 `createSketchEditBatch`/shared 严格 `build()`/`commitSketchV2Edit`/`applySketchEdit`；2 passed/20.0s，A–E rev2/seq2→rev6/seq6、undo/redo（5 sends）、零长 Midline 失败零写、push、冷重开 attempt 1；**非产品 E2/UI/live/1:1；合成页面 session 不是真实租约；该 test-only 运行未启用工具；E3/live/QA 不在其范围，产品 E3 另见 `S4B-PRODUCT-E3-2026-12-13.md`** |
| [evidence/S4-S5-GATE-MATRIX-2026-12-12.md](./evidence/S4-S5-GATE-MATRIX-2026-12-12.md) | **S4/S5 剩余门禁矩阵**：S4a DONE(E1)；S4b E1 已实现 + E2 test-only 规划器集成通过（2 passed/20.0s；非产品 E2/UI）；Stage-1 接线已提交，Stage-2 入口启用仅在本分支（未合并；Midline/Transform 出 disabled set 并翻 full，v1-equivalent/translation-only caveat 与账本 partial 保留），产品 E2/E3 已通过（source-mode；E3 output ON）；live/QA 未执行；S4c/S4d CCB+配对、S4e 许可、S4f E2 RPC + E3 create/extrude（source-mode）及 candidate artifact-layout 复跑通过，solver 冲突零写负例、output 原因（含 stale-revision test-only off-group 变体）/RegionRefV2 10-cell 负例矩阵、冗余 warning 与 mirror 全量正例+负例通过；S5 仍 BLOCKED（0 MET/11 前置；2026-12-13 test-only v2 seed pilot 2 passed/1.1m、0 V1 草图写，仅 1/111 spec，非完成/QA/隔离栈）；release artifact/QA 仍 BLOCKED，无 S4f/S5 完成或发布 |
| [evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md](./evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md) | **S4f E2/E3 真栈证据（source-mode + candidate artifact-layout）**：source-mode v2 RPC、E3 create/extrude 主运行+独立复跑、mirror 正例；candidate artifact-layout (local, non-release) E2 2 passed（17.8s；solver-conflict 首次 18.6s + 提交后 deep-equal 复跑 2 passed/20.2s；output 原因+冗余矩阵 2 passed/18.8s）、E3 2 passed（33.8s；RegionRefV2 10-cell 负例矩阵 35.3s、最终复跑 2 passed/52.4s）、mirror 正例 2 passed（1.5m）、mirror 全量正例+负例 3 passed（2.7m，负例零写/500 mm³ unchanged）、output stale-revision test-only off-group 变体 E2 2 passed（18.5s，非产品 ON profile）；首次全量尝试因 Hub 4×429 失败，冷却后 0 429 通过；solver 冲突零写已覆盖但公共码通用，冗余为 warning 成功（非零写）；stale-revision 仅 test-only off-group 变体覆盖（产品 ON profile/ready-redo 未证），tampered 等更多负例、公共结构化 reason、区域选择 UI 手势仍缺；非 S4f 完成、无 release artifact/QA |
| [evidence/S5-PREREQ-LEDGER-2026-12-13.md](./evidence/S5-PREREQ-LEDGER-2026-12-13.md) | **S5 11 项前置 ledger（审计）**：0 MET/3 PARTIAL/6 NOT MET/1 DRAFT/1 DRAFT-IN-PROGRESS；#11 仍 DRAFT-IN-PROGRESS（6 个 spec test-only 迁移：face-plane pilot + Batch1 5；当前 105 spec/190 insertSketch、3 updateSketch、6 个 spec/18 处 updateSketchConstraint kind 写调用，当前树 19 个 spec 引用（6 kind 写 + 13 仅注释/名单/spy）；无 wire 删除）；S5 BLOCKED |
| [evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md](./evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md) | **S5 e2e V1 seed 盘点/迁移设计（pilot+Batch1 后更新）**：111 spec 基线处置（63 migrate/23 retire/25 legacy-only）；6 个 spec 已迁移 test-only（face-plane + Batch1 5），`variables-ui` BLOCKED，其余 105 spec 未迁移；当前 105 spec/190 insertSketch、3 updateSketch、6 spec/18 updateSketchConstraint kind 写；无 wire 删除 |
| [evidence/S5-BATCH1-E2E-2026-12-13.md](./evidence/S5-BATCH1-E2E-2026-12-13.md) | **S5 e2e Batch1（test-only，真栈绿色）**：draft-ui/move-face-ui/mirror-face-ui/part-rename×2/chamfer-expression 迁到 v2 seed + full-pin RegionRefV2；1.94 candidate artifact 真栈 **7 passed/6.0m**；variables-ui BLOCKED；当前 105 spec/190 insertSketch；非 QA/release，S5 仍 BLOCKED |
| [evidence/VERSION-UNIFICATION-2026-12-13.md](./evidence/VERSION-UNIFICATION-2026-12-13.md) | **1.94 版本统一执行记录（本地；† 本机执行）**：私有 backend local main fast-forward + build + reason matrix 19/19；公开 shared→editor→viewer→web 生产构建通过；shared 1.94.0；运行镜像/Hub/native/ACIS 未对齐；未推送/未发布 |
| [evidence/KNOWN-ISSUES-2026-12-13.md](./evidence/KNOWN-ISSUES-2026-12-13.md) | 已知问题登记（2026-12-13）：纯 Bottom 视图客户端面拾取回退可能解析平行顶面（Edge 预热缺失）；test-only 用 dev 观测面 + resolveFaceRef 规避；SP6 owner，**OPEN，产品未修** |
| [evidence/S5-SEED-PILOT-E2E-2026-12-13.md](./evidence/S5-SEED-PILOT-E2E-2026-12-13.md) | **S5 v2 seed e2e pilot（test-only，单次绿色）**：`sketch-face-plane.spec.ts` 迁移（`0dcf747c42` 共 6 个测试资产：helper/单测/spec/config/runner/tsconfig）；2 passed/1.1m，pilot 61.3s；plate 4 线/7 约束/400 mm²/体积 1999.9999999999998，face frame z=5/+Z、1 圆/2 约束/体积 2056.5468 vs 2056.549；full-pin refs deep-equal、冷重开保持、transport 0 V1 草图写；**仅 1/111 spec，非隔离栈/fresh DB、candidate gates operator 声明、单次运行/无独立 QA，不解除 S5 BLOCKED** |
| [evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md](./evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md) | **X-004 iTwin fork 同步/重建登记（E0/E1；登记）**：2026-09-22/23/26、10-03 同步台账 + 2026-12-13 本机构建行；构建顺序/editor 收编/lockfile 规则；历史引用非本批复测，viewer `dist` 专项未执行 |
| [evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md](./evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md) | **SEC-004 密钥扫描证据（E1；限定范围）**：公开工作树只读扫描（ripgrep + release hygiene ci），范围内无高危命中、1 项待复核 + waiver 债务；未扫描私有仓/secret store/CI secrets/镜像/git 历史，非全平台结论/非 QA |
| [parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md](./parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md) | **PAR-001 矩阵基线与行处置登记（E0；登记；非证据/非 `supported`）**：C0 147/147 + C002 48/48 = 195 行 disposition/owner/证据目标（JSON 见 `a0-par-001-row-disposition-register-2026-12-14.json`）；120 项标“需完整 AIRR”；未改生成物 |
| [parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md](./parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md) | **PAR-005 能力账本变更控制规则（E0/E1；规则登记；账本仍 `full=0`）**：evidenceId 规则/升级降级/override/verify 边界；append-only 空台账（JSON）；evidenceId 未机器强制 |
| [evidence/Q1-TEST-STRATEGY-2026-12-14.md](./evidence/Q1-TEST-STRATEGY-2026-12-14.md) | **Q-001 测试策略草案（E0；`listed`；未采纳/未签收/未执行）**：E0–E4 分层、反 jsdom/mock/StandaloneDb 规则、CI/按需门现状、红测试与独立性规则；非证据 |
| [evidence/Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md](./evidence/Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md) | **Q-006 证据登记规则草案（proposed；`disposition`；未生效）**：三套 ID 口径边界、append-only/`recordHash` 链、公共私有边界；校验器 V1–V5 待实现；非证据执行 |
| [evidence/q1-evidence-record.schema.json](./evidence/q1-evidence-record.schema.json) | **Q-006 证据记录 Schema 草案（`status:"proposed"`）**：draft 2020-12、`additionalProperties:false`、必填/条件字段；未被 CI 校验 |
| [evidence/q1-evidence-ledger.json](./evidence/q1-evidence-ledger.json) | **Q-006 append-only 空台账骨架（`status:"proposed"`；`entries:[]`）**：未登记任何 evidenceId/证据 |
| [evidence/Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md](./evidence/Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md) | **Q-005 真栈 e2e/CI 门计划（E0；`listed-blocked`；未接线/未执行）**：CI/按需门清单、隔离 runner 规格、G1–G5 提案；独立 runner/真栈资源未排期；非执行证据 |
| [evidence/Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md](./evidence/Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md) | **Q-007 跨仓 e2e 编排计划（E0；`listed-blocked`；未执行）**：S1–S4 编排、配对顺序、场景/seed/负例映射；不写排期承诺；非证据 |
| [evidence/Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md](./evidence/Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md) | **X-009 证据/真栈/CI 门登记册（E0；`listed-blocked`；非签收）**：现状基线、CI 门覆盖/不覆盖、证据状态（0 evidenceId/全未签收）、known-red 只读转录、关闭判据 |
| [evidence/Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md](./evidence/Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md) | **R1-2/R1-3/R1-4 独立证据计划（E0；无独立 taskId，挂靠 Q-001/Q-006、支持 X-009）**：零写/StandaloneDb/X-41/负例/签收要素；全部为计划、未执行 |
| [parity/Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md](./parity/Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md)；[parity/q1-par-002-c0-row-evidence-register-2026-12-14.json](./parity/q1-par-002-c0-row-evidence-register-2026-12-14.json) | **PAR-002 C-C0 147 行逐行证据登记（E0；`listed`；非证据/非 supported/full）**：147/147 `not-evidenced`、0 evidenceId、0/141 覆盖、120 AIRR 缺口；JSON 同名登记；未改生成物 |
| [parity/Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md](./parity/Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md)；[parity/q1-par-003-c002-row-evidence-register-2026-12-14.json](./parity/q1-par-003-c002-row-evidence-register-2026-12-14.json) | **PAR-003 C-002 48 行处置与证据登记（E0；`listed`；非证据）**：41/3/4 disposition、41/41 `not-evidenced`、7/7 Owner 记录 pending、10 Mate/4 Relations 逐类；未改生成物 |
| [parity/Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md](./parity/Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md)；[parity/q1-par-004-f-2-01-blocked-evidence-2026-12-14.json](./parity/q1-par-004-f-2-01-blocked-evidence-2026-12-14.json) | **PAR-004 F-2-01 blocked-evidence 草案（E0；`listed-blocked`；not-collected/未签收）**：范围/期限/责任人/不宣称 aligned、schemaGap、升级路径；Owner 书面签收与 live 采集均未发生；非 live 证据 |
| [parity/Q1-PAR-006-PARITY-AUDIT-2026-12-14.md](./parity/Q1-PAR-006-PARITY-AUDIT-2026-12-14.md)；[parity/q1-par-006-parity-audit-2026-12-14.json](./parity/q1-par-006-parity-audit-2026-12-14.json) | **PAR-006 全量 parity 只读审计（E0；`listed`；非 release/full）**：147+48=195、0/195 证据覆盖、D-01..D-15 全未关闭、R-01..R-11 pending；不改账本 |
| [parity/Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md](./parity/Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md)；[parity/solver-corpus/2d/corpus-manifest.draft.json](./parity/solver-corpus/2d/corpus-manifest.draft.json) | **Q-002 2D solver 语料/基准计划（E0；`listed-blocked`；not-collected）**：语料域/caseId/版本/断言冻结规则；骨架 JSON `cases:[]`/`executed:false`；SolverCore 不存在、NS-003/004 未实现；不填数值 |
| [parity/Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md](./parity/Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md)；[parity/solver-corpus/3d/corpus-manifest.draft.json](./parity/solver-corpus/3d/corpus-manifest.draft.json) | **Q-003 3D solver 语料/基准计划（E0；`listed-blocked`；not-collected）**：10 Mate + 4 Relations 逐类计划；骨架 JSON 为空；NS-005/006 未实现；语义未冻结 |
| [parity/Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md](./parity/Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md)；[parity/kernel-conformance-harness.contract.draft.json](./parity/kernel-conformance-harness.contract.draft.json) | **Q-004 内核一致性 harness 设计（E0；`listed-blocked`；not-run）**：边界/记录字段/I-K1..I-K8（全 `not-run`）；契约 draft `executed:false`；N-C1/N-201..204 未交付；非证据 |

## 5. 研究、规格与参考

- [research/lubancad-architecture-assessment/](./research/lubancad-architecture-assessment/)：08 扩展性、09 工业目标架构、10 硬化计划。
- [research/onshape-help-analysis/](./research/onshape-help-analysis/)：Onshape Help 全量语料与工具目录。
- `docs/api-specs/*.json`：iTwin Platform 官方 REST 规格。
- [architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md](./architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md)：as-built/default-off 状态快照；目标架构见 `TECHNICAL-ARCHITECTURE-2026-12-12.md`。旧 Architecture/ROADMAP 已清理。

## 6. 部署、发布与运维

| 文档 | 用途 |
|---|---|
| [Deployment-Guide.md](./Deployment-Guide.md) | 本地栈部署/升级/排障 |
| [PORTS.md](./PORTS.md) | 宿主端口登记 |
| [RELEASE-CHECKLIST.md](./RELEASE-CHECKLIST.md) | 发布检查清单 |
| [UPSTREAM_SYNC.md](./UPSTREAM_SYNC.md) | iTwin.js 上游同步记录 |
| [ITWINJS_CORE_MODIFICATIONS.md](./ITWINJS_CORE_MODIFICATIONS.md) | fork/native 修改台账 |
| [WEBHOOK_CONFIG.md](./WEBHOOK_CONFIG.md) | Webhook 配置 |
| [operations/](./operations/) | 备份/恢复、DR、PITR、完整性、发布边缘 |
| [RELEASE-backend-20261214-r1a.md](./RELEASE-backend-20261214-r1a.md) | 最新公开预览候选（1.95.0 R1-1a；Pre-release；无 SBOM/签名/独立 QA，非生产） |
| [RELEASE-backend-20261129b.md](./RELEASE-backend-20261129b.md) | 上一公开预览（1.85.0；本候选回滚目标） |
| [operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md](./operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md) | **SEC-004 密钥/配置卫生（E0/E1；登记；非生产就绪声明）**：配置变量 schema（敏感级/默认策略/来源/生产限制）、日志脱敏 gap、扫描范围；release 路径无明文默认以 release 门证据为准 |
| [operations/A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md](./operations/A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md) | **SEC-004 密钥轮换 runbook 草案（E0；未演练/未执行）**：类别级密钥清单、生命周期、轮换触发与相对周期、双写→切换→吊销→验证→回滚；非批准政策 |
| [operations/Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md](./operations/Q1-PF-001-BENCH-REGISTER-AND-RUN-PROTOCOL-2026-12-14.md) | **PF-001 基准机/语料登记与运行协议模板（E0；`listed-blocked`；未实测）**：36 BM（10+8+11+4+3）、分位法统一、`validateReport` 现状、门槛校准流程（`proposed`）；全 `TBD-BM`/`not-registered`，无性能数值 |
| [operations/Q1-PF-005-UI-TREE-INTERACTION-BENCHMARK-PLAN-2026-12-14.md](./operations/Q1-PF-005-UI-TREE-INTERACTION-BENCHMARK-PLAN-2026-12-14.md) | **PF-005 UI/树/交互 benchmark 计划（E0；`listed-blocked`；未实测）**：BM-U01..U04 候选（待 Owner/ARB 确认）、既有探针差异、E3 trace/PerformanceObserver 协议、jsdom 不算规则；`TBD-BM`，非 4/4 |
| [operations/Q1-PF-006-RELIABILITY-REGRESSION-GATE-CALIBRATION-2026-12-14.md](./operations/Q1-PF-006-RELIABILITY-REGRESSION-GATE-CALIBRATION-2026-12-14.md) | **PF-006 可靠性与回归门校准模板（E0；`listed-blocked`；未实测）**：36 PT 占位 `BLOCKED`、BM-R01..R03 候选、门校准状态机、known-red 引用（15 open）；无候选值/批准，不伪造数字 |

## 7. 历史与清理

- [HISTORY.md](./HISTORY.md)：已删除文档索引与恢复方法。
- 旧状态/审计/证据、历史 ADR/AIRR、superpowers 计划稿和旧 release notes 已于 2026-12-12 清理；当前只保留当前规则/架构/派工/能力/研究/运维/证据模板。
- 保留的 ADR/AIRR/Owner 记录可能引用已清理的过程稿；原文从 Git 或仓库外备份恢复，不在当前树回填。
- 清理前 docs 与 memory 备份在仓库外：`tiangong-cleanup-20261212/docs-before-prune2.tar.gz`（第二轮）、`docs-before-cleanup.tar.gz`（第一轮）。

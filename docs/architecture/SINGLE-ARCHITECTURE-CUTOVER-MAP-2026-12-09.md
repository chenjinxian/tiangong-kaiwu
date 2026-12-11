# 单一最新草图架构 Cutover 图（2026-12-09）

> **状态：Proposed；非批准、非实现授权、非删除执行、非完成、非能力 full、非 1:1、非 Gate/Stage/release 证据。**
> 本文件只新增计划；不修改产品代码、不移动/删除既有文档、不 commit/push。
>
> 依据：
> - `docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`（含 2026-12-09 §6
>   cutover 方式确认：受控 cutover + 迁移 + X-30 recreate-only）
> - `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`
> - `docs/architecture/V2-ONLY-PUBLIC-CLEANUP-REGISTER-2026-12-08.md`
> - `docs/architecture/DOCS-CLEANUP-REGISTER-2026-12-08.md`
> - `docs/architecture/V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`
> - `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
> - `docs/architecture/AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md`
> - 私有 backend 审计（只使用类别级结论；本文件不写私有路径、源码、日志、native
>   证据或内部测试标识）
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。
>
> **不宣称**：v1 已退役、v2 已全量/对等/full、任何删除已执行、任何数据已迁移、
> 任何能力已翻转、任何 Gate/Stage/release 变化。

---

## 0. 先回答：为什么今天还有 v1/v2，如何彻底删除

### 0.1 共存不是“双架构战略”，而是未完成的迁移

v1 是**当前完整产品路径**：草图创建、全部创建/编辑工具、尺寸、约束、Slot/镜像/
阵列/变换、v1 DTO、v1 求解、v1 特征输入和既有文档数据全部仍走 v1。v2 是**目标
架构**，按“shared 契约 → 私有 backend → web 只读 → 显示/拾取 → 编辑器”的自下而上
顺序交付，尚未接到工具/尺寸/约束/Region/特征平台。于是形成了“v2 设计事实已存在、
v1 仍是唯一可用产品面”的并存期。

具体原因：

1. **v2 起步切片刻意只做持久化核心**。ADR-MAP-21 的首切片（内部持久化）是设计
   事实、revision/journal、`applySketchEdit` 批次和默认 off，明确不打开 RPC/UI/
   工具；后续 §10 只增加了 shared-only RPC 契约，backend handler/UI/工具仍另立门。
2. **产品工具仍全部消费 v1 wholesale 写**。`useSketchSystem.applyUpdate` →
   `updateSketch` 是所有现有草图工具的唯一提交通道；`applyV2Edit` 只有单测/默认 off
   的 C13 W1 圆锥工具壳消费，尚未注册为产品工具。
3. **v2 求解/输出/Region 只覆盖部分 kind，且默认 off**。v2 solver port 以
   point/line/circle/arc 为核心；fitSpline capability spike 完成（B Hermite
   精确/A 通用候选），A/B/C 待 Owner（K02），conic 仍有限制，
   闭环 Region 受共享顶点/merge 编辑 op 阻塞；v2 output/Region 默认 off。
4. **下游特征仍只消费 v1 草图读面**。Extrude/Revolve 等对话框通过 `getSketch`
   读取 v1 regions/实体/顶点；v2 `SketchOutput`/Region 尚未成为特征输入权威。
5. **v1/v2 同时存在于契约与数据代际**。`SketchDto`/`SketchConstraintDto`（v1）与
   `SketchDefinitionV2`/`getSketchDesign`/`applySketchEdit`（v2）并存；`paramsVersion:1`
   与 `2` 是持久化代际，不只是 UI 标签。契约版本 1.89.0/1.90.0 均采用 additive
   方式，legacy 方法“逐字不变”（1.90.0 为 2026-12-09 工作树，CCB 未签字）。
6. **治理上 v1 ADR/AIRR/证据被正确保留**。`DOCS-CLEANUP-REGISTER` 把 v1 设计记录、
   ADR/AIRR/证据列为必须保留；它们不是“过期草稿”，不能按清理文档删除。

因此，v1/v2 并存是**迁移未闭环**，不是长期架构选择。Owner 2026-12-08/12-09 已明确：
v2 是唯一前进路线，不接受 v1/v2 长期并存；清理必须受控、先审计/HITL/备份。

### 0.2 彻底删除旧方案的正确方式

采用 **受控 cutover（Owner 2026-12-09 已选）**：

1. **C0 冻结**：不再新增 v1 能力；v1 进入“只读/迁移”目标态，但在 v2 对等 +
   迁移/重建门通过前，现有 v1 写路径仍保持可用，不提前破坏产品。
2. **C1–C3 完成 v2 对等**：显示/拾取 → 工具/尺寸/约束/编辑/关系 → solver/output/
   Region/history/feature 平台。每项默认 off、真栈证据、失败零写、undo/冷开。
3. **C4 数据迁移/重建**：可无损映射的 v1 草图迁移到 v2；不可映射的旧版走
   X-30 recreate-only；保留旧 fixture、迁移报告与回滚。细化盘点/分类器/报告/
   回滚计划见 `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`（Proposed）。
4. **C5 一次性删除**：只有在 C2–C4 全部达到退出条件、产品不再依赖 v1 后，才一次性
   删除 v1 代码/DTO/RPC/工具/私有 v1 路径，归档文档，移除 v1/v2 标签与 cutover flags。

**不是**“立即硬切”，**不是**“全量重写后再删”，**不是**按日期删除。删除由证据门
和 HITL 决定，不由日历决定。

### 0.3 关键结论

- **v1 今日仍是产品依赖，不能删**。硬切会立即失去创建、编辑、尺寸、约束、Slot/
  镜像/阵列/变换、特征输入、既有文档打开/编辑与 Agent 工具面。
- **v2 今日可用范围很窄**：design-nominal 显示/拾取（line/circle/arc/conic + 顶点）、
  只读设计摘要、默认 off 的后端读/写/求解/输出切片、未注册的 conic 工具壳。
  **不足以承载产品**。
- **最大 cutover 风险不是“代码删不掉”，而是数据与下游**：v1 草图被特征引用；
  v2 output/Region 未成为特征输入；v2 写一旦落到文档，v1 工具不能再编辑该草图
  （web/tree 已 fail-closed），这是一条编辑单行道。
- **推荐关键路径**：C0 → C1 → C2 核心工具（与 C3 并行实现）→ C3 下游消费就绪 →
  C4 迁移/重建 → C2 产品写翻转（按族）→ C5 一次性删除与标签清理。
- **C5 前不得移除 `paramsVersion` 等持久化版本号**：它们是数据/schema 代际，不是
  v1/v2 架构标签；只移除代际标签、flags 与 v1 产品路径。

---

## 1. 定义、判定与不变量

### 1.1 v1 / v2 在本文件中的含义

| 术语 | 含义 |
|---|---|
| **v1（legacy）** | `SketchDto`/`SketchConstraintDto`/v1 `Sketch.params`（`paramsVersion` 缺省或 1）、wholesale `updateSketch`、`updateSketchConstraint`、v1 solver/output、v1 工具/显示/特征输入。 |
| **v2（target）** | `SketchDefinitionV2` 设计事实（`paramsVersion:2`）、`getSketchDesign`/`applySketchEdit`、逐 op 编辑、服务端稳定 ID、`SolverNeutralSketchIR`、v2 solver port、`SketchOutputRecord`/RegionId、v2 显示/工具/特征消费。 |
| **v1/v2 标签** | 迁移期用于区分 legacy 与目标架构的文案、类型后缀、flag、文档状态。**不等于**持久化版本字段。 |
| **持久化版本号** | `paramsVersion:1/2`、`requestVersion:2`、output record 1.0.4/1.0.5 等。C5 后仍保留作为 schema/history 语义。 |
| **删除** | 从活跃产品源码/契约/工具/私有路径移除；ADR/AIRR/证据/历史记录**不删除**，只归档/加横幅/更新索引。 |
| **退役** | 产品不再提供该路径；不等于源码已删除。 |
| **对等** | 目标能力有实现、测试、真栈证据和（按矩阵）accepted 或 Owner 批准的 blocked-evidence；不是“能画一笔”。 |
| **可映射** | v1 设计可**无损**转为 v2 设计（几何、约束、尺寸、身份、语义均保留）。任何降级/丢语义都不叫可映射。 |
| **recreate-only** | 旧文档保留只读；用户在 v2 中重新创建草图；不构建 in-place repair。X-30 已对 pre-M3 1.0.4 采用此策略；Owner 2026-12-09 将其扩展到不可映射的 v1 草图。 |

### 1.2 依赖判定

| 级别 | 判定 | 本文件动作 |
|---|---|---|
| **D1 产品关键** | 当前用户路径直接依赖，删除即功能/数据损失 | 保留到 v2 对等 + 迁移/重建 + HITL |
| **D2 兼容/迁移** | 旧数据/旧客户端/迁移读取需要，非新写路径 | 保留只读/迁移；C5 前决定是否保留冻结 decoder |
| **D3 dead/duplicate** | 无产品调用/重复注册/仅测试引用 | 审计 + 测试证明后删除（不等待草图 parity，但需 HITL） |
| **D4 docs** | 历史 ADR/AIRR/证据或过期计划 | 保留/加横幅/归档；不删除证据 |

### 1.3 不变量（cutover 不得违反）

1. **单一模型/选择/undo/预览权威**：v2 不得另建第二套；P0-01/P0-05。
2. **草图设计事实唯一**：v1 `Sketch.params` 与 v2 `SketchDesign` 不得双存、不得互相
   覆写；v2 行不得回退 legacy 写；v1 行不得被静默升 v2。P0-06。
3. **契约唯一/配对发布**：shared 变更必须版本列车 + 双端同发布；不得只改一侧。
4. **可撤销/HITL**：任何不可逆数据动作（迁移、删除、schema 变更）必须预览→确认→
   提交+审计；不得静默迁移/假成功。P0-10。
5. **默认 off/CCB**：v2 能力未过证据/CCB 不得产品启用；不得用 cutover 计划跳过
   AIRR/ADR/证据门。
6. **不删证据**：ADR/AIRR/证据/历史决策/审计记录不进入删除清单。
7. **不伪造状态**：C2 完成前不得宣称 v1 已只读；C5 完成前不得宣称 v1 已退役或
   v2 已全量。

---

## 2. 当前基线（2026-12-09，公共可见；本审计未运行测试）

### 2.1 v2 已具备（默认 off；不等于产品可用）

| 项 | 事实 | 证据/状态 |
|---|---|---|
| shared v2 设计契约 | `SketchDefinitionV2` 严格 parser；14 entity kinds（含 conic）；16 手动约束 + 10 尺寸子族；Normal 目标策略（line+fitSpline，v2 only）；v1 拒绝 conic。 | `sketch-ir.ts`；shared 测试记录 1843 PASS（历史记录，未复跑） |
| RPC 契约 | `interfaceVersion=1.90.0`（工作树；1.89.0 为 sketch v2/Q-7 列车）；additive `getSketchDesign`/`applySketchEdit`/`FeatureOpResult.sketch` + SK-C13 `vertexAttachments`/`mergeVertices`；legacy `getSketch`/`updateSketch`/`insertSketch` 不变。 | `LubanFeatureRpcInterface.ts`；ADR-MAP-21 §10；CCB 未签字 |
| v2 编辑器 | `applyV2Edit` 构建/严格校验六类 op；shadow 零写、enforce 一次 RPC；三 base pins + idMap。 | `useSketchSystem.ts`、`sketch-v2-editor.ts`；默认 off |
| v2 显示/拾取 | S0/S1/S2：line/circle/arc/conic 曲线 + 持久顶点；fitSpline 仅 fit-point 顶点；轨迹/顶点稳定 `lbid_`；v1 覆盖层在 v2 active 时不挂载；零写。 | `V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`：2/2 ×3 |
| v2 工具壳 | C13 W1 `Sketch.Conic` 工具壳（3 点 + rho，默认 off，**不注册**）；2026-12-09 已通过 test-only 隔离真栈 UI 2/2（含写目标切换零写）并完成 pin/右键退出硬化；仍未产品注册。 | `SketchConicTool.ts`、`sketch-conic-logic.ts`、测试/e2e 证据；非产品注册 |
| 私有 backend v2 切片 | `RPC_SKETCH_V2_MODE` 默认 off；`getSketchDesign`/`applySketchEdit` handler；solver port；output/Region 1.0.5 默认 off；C13 conic 设计/profile/output 切片。 | 类别级状态；见 `AG1-SKETCH-*`、C13 计划 §8.4 |
| v2 证据 | C13 隔离真栈 193/193 checks；v2 read/edit e2e 2/2；v2 output/Region e2e 2/2；B01 2/2 ×3。 | 历史记录；非 Gate/Stage；accepted=0 |

> 以上测试/证据计数均来自已有文档，本审计**没有复跑**；不得当成本次验证、能力
> accepted 或 release 证据。测试数量会随工作树变化，执行 cutover 前必须以当时的
> 合并基线重跑。

### 2.2 v2 尚未具备 / v1 仍是唯一完整路径

> 2026-12-10 更新：以下“缺口”按工作树实现更新；**实现 ≠ 产品启用 ≠ accepted**。
> 产品默认写路径仍是 v1，全部 v2 能力默认 off/test-only，Gate/Stage 不变。

| 缺口 | 影响 |
|---|---|
| **v2 创建入口未产品启用** | `createSketchV2` 已实现（默认 off；SketchDialog enforce 分支；真栈 50/50）；产品仍默认走 v1 `insertSketch`，翻转到 CCB。 |
| **v2 工具族未产品注册** | 创建/编辑/约束/尺寸/Trim/Extend/Split/关系工具均已默认 off 实现（conic 壳测试内注册）；产品注册/启用门未过。 |
| **v2 尺寸/约束 UI、glyph、DOF/Region 显示未完成** | 约束 glyph/尺寸显示/创建/内联编辑/拾取/Delete 已默认 off；DOF/status 展示与剩余子族（arcLength/splinePoint/centerline 等）仍开放。 |
| **v2 solver/output 部分 kind 与语义待裁决** | fitSpline A1/A2、conic attach/merge/rho 已完成；闭环 Region 生产已实现（真栈 240/240）；部分尺寸映射/表达式 auto-driven/传播待裁。 |
| **v2 output 已成为特征输入但未产品启用** | extrude/revolve/hole/loft/sweep/upToVertex 已消费 v2 output（真栈各切片 PASS）；产品对话框仍默认 v1 通道，翻转待 CCB。 |
| **v2 关系未完成全部 kind** | Mirror 全栈默认 off（真栈 UI e2e 3/3）；linear/circular pattern shared schema/展开完成（私有/Web 进行中）；Slot 仍 blocked（SK-C21）、Transform 一次性 op 待裁；relation ADR 仍 Draft。 |
| **无 v2 external refs/Use/Pierce** | v2 externalRefs 在编辑首切片只读/空；ADR/决策未批；v1 仍是产品路径。 |
| **v2 expressions 仅 Phase A** | 表达式+nominal 快照、driven/reference 切换已默认 off；auto-driven（D-R4）/变量传播（Phase D）未裁。 |
| **v2 写/undo/identity 仍有开放门** | one-undo 实现（`SKETCH_V2_OUTPUT_UNDO_GROUP` 默认 off）；solver identity 已修；D-07 StandaloneDb 10/10 + 真栈裸 RPC 2 跑 65/65（零写/冷开）已补齐；仍开放 web/UI 组合、one-undo 默认值/CCB、产品注册。 |
| **迁移未真实执行** | C4 report/apply/verify + Web HITL UI 已默认 off（真栈 75/75）；真实文档盘点/迁移/recreate-only 未做，旧数据仍 recreate-only。 |

### 2.3 当前工作树注意事项

本审计看到工作树包含未提交的 B01 显示/拾取、C13 W1 conic 工具壳、shared conic 等
变更。它们只能作为**工作树事实**，不是已合并/已发布/已 accepted 证据；C5 的删除
判断必须基于合并后的基线，而不是本地未提交文件。

---

## 3. v1 依赖清单

> 说明：以下 `delete precondition` 是**最早**允许删除的条件，不是当前动作。
> `migrate/rebuild` 列区分“可无损迁移”与“必须重建/ recreate-only”。
> 清单覆盖：shared 11 项（S-01..S-11）、web 19 项（W-01..W-19）、viewer/editor
> 5 项（V-01..V-05）、私有 backend 10 类（P-01..P-10）、文档 17 类（DOC-01..DOC-17）。

### 3.1 shared 契约与运行时

| ID | 项（公共证据） | 当前产品依赖 | v2 对等状态 | 删除前置 | 迁移/重建 | 风险 |
|---|---|---|---|---|---|---|
| **S-01** | `SketchEntityDto`：point/line/circle/arc/spline（`LubanFeatureRpcInterface.ts`） | **D1**：全部 v1 工具、读面、显示、特征预览 | 部分：`SketchDefinitionV2` 有 14 kinds；v2 可写白名单仅 point/line/circle/arc/fitSpline/conic；显示仅 4 曲线 + fitSpline 顶点 | 所有 v1 文档迁移/重建；所有工具/显示/特征消费 v2 | point/line/circle/arc 可映射；v1 spline（4 控制点）与 v2 bezier/fitSpline 未闭环，按 gap 处理；其余重建 | 高：几何/身份丢失 |
| **S-02** | `SketchConstraintDto`：19 kinds（含 `mirror`、`slotWidth`）+ `expression`/`driven` | **D1**：约束/尺寸工具、v1 solver、旧文档 | 部分：v2 16 manual + 10 dimension subfamilies；无 `slotWidth`/`mirror`/表达式；solver 部分支持 | v2 relation/width binding/表达式 + 迁移/重建 | 可映射子集迁移；Slot/Mirror/表达式按 recreate-only 或等待 v2 | 高：设计意图丢失 |
| **S-03** | `SketchDto`/`SketchSummaryDto`/`SketchRegionDto`/`SketchPlaneDto`/projection DTO | **D1**：草图画布、树、特征对话框、显示 | 部分：`getSketchDesign` 返回设计，不含 solved/Region；v2 output/Region 独立 | v2 读面 + output/Region 被下游消费；旧文档迁移/重建 | v2 设计读 + legacy snapshot；Region 由 v2 output 生成 | 高：读面/Region 断链 |
| **S-04** | `FeatureOp`：`insertSketch`/`updateSketch`/`updateSketchConstraint`/`deleteSketch` | **D1**：创建、编辑、尺寸、删除草图 | 部分：`applySketchEdit` 只做设计编辑；无 `createSketchV2`；`deleteSketch` 仍 v1 | v2 草图创建/删除生命周期 RPC + 工具/树接线 | 重建 v2 生命周期；删除 v1 op | 高：无草图创建 |
| **S-05** | `getSketch`/`listSketches` | **D1**：活动草图读、树/侧栏、特征对话框 | 部分：`getSketchDesign` 单草图；无 v2 列表读面 | v2 列表/树投影 + 下游 v2 读 | 迁移 v2 读面 | 中-高：树/列表断链 |
| **S-06** | v1/v2 dual-read：`readSketchParams`、`createLegacySolvedSnapshot`、`planSketchV2Write`、v1 conic 拒绝 | **D2**：迁移/兼容读取 | v2 strict parser；dual-read 仍必要 | C4 迁移完成且所有旧文档 classified/migrated/recreated | 迁移工具消费；不进入新写 | 中：静默迁移/降级风险 |
| **S-07** | `FeatureTreeEntry.params` 内嵌 v1 sketch entities/plane | **D1**：特征树显示、非编辑态草图叠加、特征预览 | v2 identity additive，但树仍读 v1 params | v2 tree/read projection 覆盖草图 | 迁移投影 | 高：树显示/预览 |
| **S-08** | Agent 工具族白名单（`agent.ts`）：旧尺寸 trio、`Sketch.Slot`、`Sketch.Mirror` 等 | **D1**：Agent 可创建 v1 独立副本数据 | 无 v2 Agent 路由/toolId 迁移 | v2 工具/FeatureOp 对等 + shared 契约版本列车 | 迁移 toolId；旧 ID 标 deprecated | 高：Agent 行为/契约 |
| **S-09** | `opDsl` v1 FeatureOps | **D2**：自动化/DSL 兼容 | v2 edit ops 未进入 DSL | v2 DSL 或与 v1 一起删除 | 重建或删除 | 中：自动化断链 |
| **S-10** | `LubanRpcInterface`（非草图旧 RPC 面；仍在 viewer RPC 注册表） | **D3 候选**：web 无直接调用 | 与草图 v2 无关 | 静态/运行证明无调用 + 契约版本列车 | 删除 | 低：旧表面，勿与草图 RPC 混淆 |
| **S-11** | `interfaceVersion=1.90.0`（工作树；1.89.0 为上一列车）的 additive v1/v2 共存 | **D1/D2**：跨仓契约 | v2 方法已落地；v1 方法不变 | C5 主版本 bump + 配对发布 + 旧客户端 fail-closed | 版本列车 | 高：跨仓断裂 |

### 3.2 web 工具/UI/显示

> 路径缩写：`.../part-studio/` = `luban-cad/apps/web/src/modules/part-studio/`。

| ID | 工具/入口 | 当前产品依赖 | v2 对等状态 | 删除前置 | 迁移/重建 | 风险 |
|---|---|---|---|---|---|---|
| **W-01** | `useSketchSystem.applyUpdate` → `updateSketch` 整表覆写 | **D1**：所有现有草图工具的提交通道；登记 X-05 | `applyV2Edit` 存在但只有未注册的 conic 壳消费 | 全部工具迁移 v2 op + 迁移/重建 + 一次 undo/冷开 | 逐工具重建为 v2 批次 | 高：整表覆写/undo 缺口 |
| **W-02** | `applyConstraintValue` → `updateSketchConstraint` | **D1**：尺寸内联编辑/值弹窗唯一通道 | v2 `updateConstraintDimension` builder 存在；无 UI/工具 | v2 尺寸 UI + solver + 显示 | 重建 v2 尺寸编辑 | 高：尺寸不可编辑 |
| **W-03** | `SketchDialog` → `insertSketch` 创建空草图 | **D1**：唯一创建入口 | 无 `createSketchV2` | v2 创建 RPC + UI | 重建 | 高：无新草图 |
| **W-04** | v1 创建工具族：Line/Midline/Rectangle 三变体/Circle 两变体/Polygon 两变体/Arc 两变体/Spline/Bezier/Point/TangentArc（`SketchCreateTool.ts` 等） | **D1** | 仅 conic 工具壳（未注册）；无 line/rect/circle/arc/spline v2 工具 | 逐工具对等 + 显示 + solver + 真栈 | 保留 toolId，换 v2 实现 | 高：无法建模 |
| **W-05** | v1 编辑工具族：Trim/Extend/Split/Offset/Fillet/Chamfer/Delete/Drag | **D1** | 无 v2 工具 | 逐工具对等 + solver/undo | 重建 | 高：无法编辑 |
| **W-06** | v1 约束工具族：Coincident/Horizontal/Vertical/Parallel/Perpendicular/Equal/Midpoint/Tangent/Concentric/Symmetric/Fixed/Pierce + Normal（gated） | **D1** | 无 v2 约束工具；Normal 仅 shared 目标策略 | v2 约束 UI/glyph/solver + K10 | 重建 | 高：约束不可用 |
| **W-07** | v1 尺寸族：`Sketch.Dimension` 统一工具 + 旧 `Sketch.Dimension.Distance/Radius/Length` + 编辑器/值弹窗 | **D1** | v2 `updateConstraintDimension` 仅 builder；无 v2 标签/glyph | v2 尺寸 UI + solver + 显示 | 重建；旧 trio 合并 | 中-高：契约/Agent/入口 |
| **W-08** | Slot：`SketchSlotTool.ts` + slot logic；一次 `updateSketch` 写独立几何副本 + v1 `slotWidth` | **D1**（capability 伪 full） | 无 v2 slot relation；ADR 仍 Draft；SK-C21 未采 | v2 Slot relation + width binding + 迁移/重建 | 重建 relation；旧副本不自动转 | 高：设计意图/能力口径 |
| **W-09** | Mirror：`SketchMirrorTool.ts` + `sketch-mirror-logic.ts`；独立副本 + v1 `mirror` 约束 | **D1** | 无 v2 mirror relation；SK-E07 未采 | v2 Mirror relation + 迁移/重建 | 重建 relation；旧副本不自动转 | 高：改 seed 不传播 |
| **W-10** | Pattern/Transform：`SketchPatternGizmo.tsx` + `sketch-pattern.ts`；独立副本、改动不联动 | **D1** | 无 v2 relation | v2 editRelations + SK-E08/E09 + 迁移/重建 | 重建 relation；旧副本不自动转 | 高：实例身份/联动 |
| **W-11** | Use/Pierce/external refs：`SketchUseOverlay.tsx`、`SketchPierceTool.ts`、`sketch-use.ts`、`sketch-use-candidates.ts` | **D1** | v2 externalRefs 编辑首切片只读/空；B-15-11 未开 | v2 external binding/readiness + 迁移/重建 | 重建 | 高：投影/穿透丢失 |
| **W-12** | DXF import、clipboard/paste、auto-weld、delete、drag | **D1** | 无 v2 等价 | v2 edit ops + 迁移 | 重建 | 中-高：数据入口/交互 |
| **W-13** | v1 显示/标注：`sketch-curves.ts`、`useSketchAnnotations`、dimension/glyph decorations、region fills、status readout | **D1**：v1 草图可见/可诊断 | v2 仅 design-nominal 曲线/顶点；无 constraint glyph/dimension/Region/DOF | v2 显示对等 + 真栈 | 重建 v2 显示；复用曲线 decoration | 高：写入不可见 |
| **W-14** | v1 picker：`SketchEntityPicker`、dimension picker | **D1** | v2 `SketchV2EntityPicker` 曲线/顶点；无约束/尺寸 pick | v2 pick 对等 + 工具接线 | 扩展 v2 pick | 中-高：工具选择 |
| **W-15** | FeatureDialog/HoleDialog 读 `getSketch` regions/实体/顶点 | **D1**：特征创建/编辑 | v2 output/Region 未作为特征输入；对话框无 v2 读 | C3 v2 output/Region + 特征平台 | 重建下游读 | 高：特征不可建 |
| **W-16** | FeatureTree 双击/右键编辑、PartStudioSidebar、SketchUseOverlay 的 v1 读/路由 | **D1**：进入草图编辑 | v2 行被严格禁止 legacy 编辑；无 v2 编辑入口 | v2 创建/编辑 UI + 工具 | 重建入口 | 高：无法进入 v2 编辑 |
| **W-17** | Ribbon/ribbon-registry/Agent 的旧 toolId 与能力解析 | **D1**：UI/Agent 入口 | 无 v2 toolId 迁移；`Sketch.Conic` 菜单已存在但 gated | v2 工具注册 + capability descriptor + 契约列车 | 迁移 toolId/能力 | 中-高：双语义/B-03 |
| **W-18** | v2 只读/显示/拾取（`sketch-v2-readsurface.ts`、`sketch-v2-display.ts`、`sketch-v2-pick.ts`、`SketchV2DesignReadout.tsx`） | **非 v1**；已有 | S0/S1/S2 完成；仅部分 kind/无 glyph/dimension/Region | 不删除；扩展 | 保留/扩展 | 低-中：范围有限 |
| **W-19** | `applyV2Edit` + C13 W1 conic 壳（测试内注册真栈 PASS；未产品注册） | **非产品**：默认 off/不注册 | 可构造六类 op；conic 工具壳 fail-closed；pin/右键硬化 | C2 注册前需显示/尺寸/solver/CCB | 扩展为工具族 | 中：误启用风险 |

### 3.3 viewer / editor

| ID | 项 | 当前产品依赖 | v2 对等状态 | 删除前置 | 迁移/重建 | 风险 |
|---|---|---|---|---|---|---|
| **V-01** | `SketchCurvesDecoration`（solve/designNominal 双模） | **D1**：v1/v2 曲线显示 | v2 designNominal 已复用 | C5 可只保留单一显示模式 | 保留/改名 | 低 |
| **V-02** | `SketchConstraintGlyphsDecoration`（v1 DTO 驱动） | **D1**：约束 glyph | 无 v2 glyph | v2 glyph 实现 + 真栈 | 重建 | 高：v2 约束不可见 |
| **V-03** | `SketchDimensionsDecoration`（v1 DTO/annotation） | **D1**：尺寸标注 | 无 v2 尺寸显示 | v2 尺寸显示 + 真栈 | 重建 | 高：v2 尺寸不可见 |
| **V-04** | editor vendored `SketchTools` 六件（`CreateLineString` 等） | **D3 duplicate**：产品 `registerSketchTools:false` 已关闭 | 非 v2 | editor API/上游同步 AIRR + 真栈工具清单 | 删除或改 opt-in 默认 false | 中-高：误复活双实现 |
| **V-05** | viewer v2 selection adapter（`modeling-selection-adapter`） | 非 v1；v2 目标 | entity/vertex 可映射 `PersistentRef`；constraint 无 shared ref | 不删除；扩展 | 保留/扩展 | 低-中：约束选择 |

### 3.4 私有 backend（仓外；仅类别级）

> 本表只列能力类别，不含私有路径、源码、日志、native 证据或测试标识。公共仓不能
> 独立验证这些状态；C5 必须由私有仓负责人提供同等级证据。

| ID | 能力类别 | 当前产品依赖 | v2 对等状态 | 删除前置 | 迁移/重建 | 风险 |
|---|---|---|---|---|---|---|
| **P-01** | v1 设计/持久化：`Sketch.params` + solved/几何流 | **D1**：所有现有草图 | v2 `SketchDesign` 默认 off；ADR-MAP-21 D-21.1 禁止双存 | 所有文档迁移/重建；特征消费 v2 output | 迁移/recreate；legacy snapshot 只读 | 高：数据丢失 |
| **P-02** | v1 求解：约束 kind 类型/归一化/求解映射 | **D1**：v1 尺寸/约束/slot/mirror | v2 solver port 默认 off；fitSpline/conic/尺寸覆盖有限 | v2 solver conformance 覆盖全部 v2 工具 kind | 重建 v2 求解；旧解只读 | 高：求解不等价 |
| **P-03** | v1 FeatureOp handler：insert/update/updateConstraint/delete sketch | **D1**：创建/写入/尺寸/删除 | v2 `applySketchEdit` 默认 off；无 v2 创建/删除生命周期 | v2 生命周期 RPC + 工具迁移 | 重建 | 高：写路径断裂 |
| **P-04** | v1 profile/Region/特征输出消费 | **D1**：Extrude/Revolve/Hole 等 | v2 output/Region 1.0.5 默认 off；简单 kind 已接；闭环 conic Region 受共享顶点/merge 阻塞 | v2 output 被全部特征消费；RegionId 稳定；cold reopen | 重建下游消费 | 高：特征重建失败 |
| **P-05** | v2 `getSketchDesign`/`applySketchEdit` handler | **非产品**：默认 off | 已实现默认 off；C13 e2e PASS | 产品启用需 CCB/配对发布 | 启用/扩展 | 中：solver identity/undo |
| **P-06** | v2 solver port | **非产品**：默认 off | point/line/circle/arc 核心；fitSpline/conic 有限；部分尺寸 unsupported | K02 fitSpline + conic conformance | 扩展 | 高：对等不足 |
| **P-07** | v2 output/Region producer | **非产品**：默认 off | 1.0.5 默认 off；开放 conic wire；闭环 Region blocked | shared-vertex/merge ADR + 输出 schema 稳定 | 扩展 | 高：Region 语义 |
| **P-08** | v2 Naming/CommandJournal | **非产品**：默认 off | 已实现默认 off；one-undo 组已实现默认 off | 产品启用 + one-undo 默认值/CCB | 启用/扩展 | 中-高：身份/undo |
| **P-09** | `createSketchV2` 创建入口 | 无 | **缺失** | v2 创建实现 + UI | 新建 | 高：无 v2 创建 |
| **P-10** | M3 `SketchV2Migration` | **D2**：迁移/兼容 | StandaloneDb-only；分类器/报告/回滚未完成 | C4 迁移产品化 + 旧 fixture + 回滚 | 扩展 | 高：数据迁移 |

### 3.5 文档：v1 ADR/AIRR/旧计划

> 文档处理原则：ADR/AIRR/证据**不删除**；过期计划可归档/加横幅/更新索引。C4/C5
> 的“旧文档重建”指**旧 CAD 文档**（iModel）的迁移/recreate，不是删除 Markdown 证据。

| ID | 文档 | 当前依赖/性质 | v2 对等/处理 | 删除前置 | 迁移/重建 | 风险 |
|---|---|---|---|---|---|---|
| **DOC-01** | `docs/adr/0004-sketch-contract-onshape-parity.md`（Accepted，v1） | v1 规范/历史 | v2 由 ADR-MAP-15/21 + ADR-P1A 承担；加横幅 | 不删除；索引降级 | 仅文档归档 | 低：误读为现行 |
| **DOC-02** | `docs/adr/0009-sketch-external-references.md`（Accepted；切片 1a） | v1 外部引用历史 | v2 external 未完成；加 legacy 横幅 | 不删除 | 不迁移代码 | 中：误当现行 |
| **DOC-03** | `docs/adr/0018-sketch-direct-manipulation.md`（Proposed） | v1 交互/Proposed | v2 显示/工具切片取代；标 historical | 不删除 | 不迁移代码 | 低 |
| **DOC-04** | `docs/adr/0020-sketch-expressions-and-variables.md`（Accepted；已有历史注记） | v1 表达式/变量 | v2 表达式未裁决；加横幅 | 不删除 | 迁移参考 | 中：表达式迁移 |
| **DOC-05** | `docs/adr/0022-sketch-symmetric-slot.md`（Accepted） | v1 对称/Slot | v2 relation ADR Draft；加“独立副本→relation”横幅 | 不删除 | 旧副本不自动转 | 中 |
| **DOC-06** | `docs/adr/0023-sketch-slot-width.md`（Accepted） | v1 `slotWidth` | v2 width binding 未实现；加只读兼容横幅 | 不删除 | 旧约束只读 | 中 |
| **DOC-07** | `docs/adr/0024-sketch-external-refs-model-topology.md`（Accepted） | v1 外部引用 | v2 external 未完成；加 legacy 横幅 | 不删除 | 不迁移代码 | 中 |
| **DOC-08** | `docs/adr/0025-solver-fixed-reference-geometry.md` | v1 求解参考几何 | v2 fix/normal 可参考；保留 | 不删除 | 迁移语义参考 | 低 |
| **DOC-09** | `docs/superpowers/specs/2026-11-12-sketch-linear-pattern-airr.md` | v1 阵列独立副本 | v2 relation 取代；加横幅 | 不删除 | 旧副本不自动转 | 中 |
| **DOC-10** | `docs/superpowers/specs/2026-11-19-sketch-entity-constraint-expansion-airr.md`、`2026-11-20-slot-width-constraint-airr.md` | v1 实体/约束/Slot | v2 S4 AIRR/ADR 承担；加横幅 | 不删除 | 迁移参考 | 中 |
| **DOC-11** | `docs/superpowers/specs/2026-11-12-sketch-interaction-airr.md`、`2026-11-13-sketch-*-airr.md`（trim/split/chamfer/concentric/offset-circle/midline/continuous/camera/dialog/flyout/text-conic gating/use 等） | v1 工具/交互证据 | v2 S4 工具对等参考 | 不删除 | 参考 | 低 |
| **DOC-12** | `docs/superpowers/specs/2026-11-09-sketch-external-refs-async-airr.md`、`2026-11-21-sketch-external-references-airr.md` | v1 external refs 证据 | v2 external 另立；加横幅 | 不删除 | 不迁移代码 | 中 |
| **DOC-13** | `docs/superpowers/plans/2026-11-19-onshape-full-parity.md` | 已 superseded 旧主线 | v2 Phase 1 总计划取代；保留 | 不删除 | 不迁移代码 | 低 |
| **DOC-14** | Phase 0.5/W4、P1-STATUS、TEAM-BOARD 等历史快照 | 历史快照 | 当前 v2 计划/backlog 取代；已加注 | 不删除 | 不迁移代码 | 低 |
| **DOC-15** | `docs/SKETCH-CONSTRAINT-WORKFLOW.md`、`docs/tool-integrations/*` | 过期草稿/无产品依赖 | 无 v2 对等；此前已按 `DOCS-CLEANUP-REGISTER` 删除并登记 `HISTORY.md` | 此前已完成 | 不迁移 | 低：不得引用为现行 |
| **DOC-16** | v2 当前文档：ADR-MAP-15/21、ADR-P1A-*、AIRR-P1A-S4-*、V2-ONLY-*、B01、Phase 1 总计划/backlog | 目标架构/当前计划 | 保留并更新；C5 后去掉 v1/v2 现行标签 | 不删除 | n/a | 低 |
| **DOC-17** | `docs/README.md`、`ROADMAP.md`、`INTERFACE-FREEZE-MATRIX.md`、能力账本、`P1-STATUS`、`AG1-RPC-V2-WRITE-STATUS` | 状态/索引 | C4/C5 更新 currentness/口径；保留历史 | 不删除 | n/a | 中：双主线误导 |

### 3.6 清理寄存器到 cutover 波的映射

| 清理项 | 内容 | 波次 |
|---|---|---|
| A-01 | 空 `SKETCH_PLACEHOLDER_IDS` 已删除 | C0（已完成） |
| B-01 | editor vendored SketchTools 重复族 | C5（editor AIRR 后） |
| B-02 | 旧尺寸 trio 与统一尺寸双入口 | C2/C5 |
| B-03 | Mirror/Pattern 同 toolId 双语义（UI FeatureDialog vs editor 直改） | C2 |
| C-01 | `applyUpdate`/`updateSketch` | C2/C4 |
| C-02 | `updateSketchConstraint` | C2 |
| C-03 | v1 `SketchDto`/`SketchConstraintDto` | C5 |
| C-04 | v1 external/Pierce/Use | C2/C3 |
| C-05 | v1 显示/装饰 | C2/C3 |
| D-01 | Slot 独立副本 + `slotWidth` | C2/C4 |
| D-02 | Mirror 独立副本 + `mirror` | C2/C4 |
| D-03 | Pattern/Transform 独立副本 | C2/C4 |
| D-04/E-10 | `sketchSlot: full` 与 ledger `partial` 口径差 | C0（口径修正）/C4 |
| D-05 | v2 曲线显示/拾取缺失 | C1（S0/S1/S2 已做；残余 C2/C3） |
| D-06 | `applyV2Edit` 休眠写路径 | C2 |
| D-07 | v2 行 legacy 写门 | C0（已做部分；后端配对仍待） |
| D-08 | Agent 旧 toolId | C2 |
| E-01..E-15 | 文档/注释/能力口径 | C4/C5 |

---

## 4. Cutover 波次 C0–C5

> **波次语义**：C0–C5 是**门**，不是按日期排期。C2/C3 的实现可并行；产品启用必须
> 按依赖门顺序，不得因为“代码写完了”就翻产品开关。

| 波次 | 目标 | 当前状态 | 出口一句话 | 依赖 |
|---|---|---|---|---|
| **C0** | 冻结 v1 新增 | 策略已记录；部分清理已做；机械 guard 未做 | 无新增 v1 能力 + freeze 检查 | — |
| **C1** | v2 显示/拾取 | S0/S1/S2 完成 | v2 kind 可见可拾取、v1 overlay 不挂载、零写 | C0 |
| **C2** | v2 工具/尺寸/约束/编辑/关系对等 | 仅 conic 壳（未注册） | 每个 v1 工具都有 v2 等价、默认 off、真栈证据 | C1/C3/ADR |
| **C3** | v2 solver/output/Region/history/feature 平台 | 默认 off 切片；下游未接 | v2 output/Region 被至少一个真实特征消费、undo/cold 通过 | C2/ADR |
| **C4** | 迁移/重建/文档归档 | 分类器/报告/回滚未完成 | 100% v1 文档分类；mappable 迁移；其余 recreate-only | C2/C3 |
| **C5** | 一次性删除 + 标签清理 | 未开始 | 无 v1 产品依赖、契约主版本、HITL/备份、单一架构 | C0–C4 |

### C0 — 冻结 v1 新增（保持/收紧）

**目标**：从今天起不新增 v1 能力；把 v1 固定在“可用但不再扩展”的状态，直到
逐族转为只读/迁移。

**范围**：shared v1 DTO/kind/FeatureOps/RPC；web v1 工具/尺寸/Slot/镜像/阵列；
私有 v1 设计/求解/输出；v1-only 文档。

**目标态 vs 当前态**：Owner 2026-12-09 的“v1 仅只读/迁移”是**目标态**；当前 v1
写仍是完整产品路径，C0 不得提前禁用。C2/C4 在 v2 对等 + 迁移/重建后逐族把 v1
写入口转只读；C5 才删除。

**当前状态**：
- Owner v2-only 指令已记录；K10 v1 路线已 REJECTED；v1 不新增 normal；v1 拒绝 conic。
- A-01（空占位）已删除；D-07（v2 行 legacy 写门与 mode 解耦）已做部分；
  6 个过期文档已删并登记 HISTORY。
- **未做**：机械化 v1 freeze guard；`sketchSlot` 伪 full 口径修正；v1 写路径逐族
  只读化；v1 文档 currentness 全部收口。

**退出条件**：
1. 评审清单明确：任何新增 v1 `SketchConstraintDto.kind`、v1 entity kind、v1
   FeatureOp/RPC 字段、v1 工具/尺寸子域均拒收；变更只能删除/迁移。
2. 机械化检查（建议新增测试）：v1 kind 集合、v1 FeatureOp 集合、旧 RPC 方法集合
   在 cutover 期间不变；工具注册数不增加。
3. `sketchSlot: full` 与 ledger `partial` 的口径差已登记并准备修正（不在 C0 翻转
   运行时能力）。
4. v1-only ADR/AIRR 已加 legacy 横幅；不再新增 v1-only 计划。
5. D-07 配对：`VITE_SKETCH_V2_MODE=off` 时对 v2 行调用 legacy
   `updateSketch`/`updateSketchConstraint` 的后端零写有真栈/契约测试（web 门与
   mode 解耦已完成部分；后端 fail-closed 仍未验证）。

**证据**：Owner 指令 §6；`V2-ONLY-PUBLIC-CLEANUP-REGISTER` §9；contract/freeze
检查；工具注册测试；文档引用检查。

**回滚**：C0 只有策略/测试，无数据动作；若 Owner 改路线，撤销 freeze 规则即可。

**依赖**：无。**不得做**：不得在 C0 删除仍被产品依赖的 v1；不得提前禁用 v1 写。

### C1 — v2 显示/拾取（S0/S1/S2 已完成；残余显示另计）

**目标**：v2 design-nominal 曲线/顶点可见、可拾取、身份稳定；v2 active 时 v1
显示/拾取不参与；零写。

**当前状态**：
- S0/S1/S2 完成：line/circle/arc/conic 曲线 + 持久顶点；fitSpline 仅 fit-point 顶点；
  稳定 `lbid_`；生产 picker 真实 pointer；v1 picker/annotations/glyph/status/region/
  dimension label 在 v2 active 时不挂载；失败态/非法 frame/unsupported 有稳定诊断；
  ECSql/选择/事务零写。
- 证据：B01 隔离真栈 2/2 ×3；web 214/3575、viewer 20/217（历史记录，未复跑）。

**退出条件（C1 范围）**：
1. v2 支持 kind 的曲线/顶点显示与拾取在真栈稳定（当前 line/circle/arc/conic；
   fitSpline 只显示 fit point，不画假曲线）。
2. v1 overlay 在 v2 active 时确实不挂载；切换草图不串显。
3. 非法帧/非法几何/未知 kind/设计读失败均 fail-closed，零伪显示、零写。
4. 选择只写唯一权威 `store.canvas.selection`；不建第二套选择状态。

**残余（不在 C1 完成范围，进入 C2/C3）**：
- 约束 glyph、尺寸标注、DOF/solve 状态、Region fill/边界、fitSpline 曲线求值显示、
  其它 v2 kind 显示、约束/尺寸拾取。

**证据**：`V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`；web/viewer 单测；
`e2e/sketch-v2-display.spec.ts`；真实 fixture。

**回滚**：关闭 `VITE_SKETCH_V2_MODE` 即回 v1 显示；无数据写入。

**依赖**：shared strict parser、`getSketchDesign`、v2 fixture。**不得做**：不得用
v1 DTO 承载 v2 坐标；不得把显示当设计事实。

### C2 — v2 工具/尺寸/约束/编辑/Slot/Mirror/Pattern/Transform 对等

**目标**：每个当前 v1 产品工具都有 v2 等价实现，默认 off、同一 `Sketch.*` toolId、
只消费 `applyV2Edit`；显示/拾取/undo/失败零写/冷开完整。实现完成后，按族把 v1
写路径转为只读/迁移入口，但**代码删除仍留到 C5**。

> C2 的退出是“实现对等 + 默认 off 证据”；**产品写翻转是独立 CCB 动作**，必须在
> C4 迁移/重建就绪后按族执行。不要把“工具已实现”误当成“可以写用户文档”。

**建议子波**：

| 子波 | 范围 | 依赖 |
|---|---|---|
| **C2.1** | 核心创建：line/midline/rectangle 三变体/circle 两变体/polygon 两变体/arc 两变体/spline/bezier/point/tangent arc | C1；v2 solver/output 支持对应 kind |
| **C2.2** | 编辑：trim/extend/split/offset/fillet/chamfer/delete/drag | C2.1；v2 solver/undo |
| **C2.3** | 约束/尺寸：12 约束工具 + Normal + 统一尺寸/旧 trio 合并 + 10 尺寸子族 | v2 solver；glyph/dimension 显示；K10；表达式裁决 |
| **C2.4** | 关系：Slot/Mirror/Pattern/Transform relation-owned、稳定实例 ID、skip、预览/提交/undo | relation ADR；SK-C21/SK-E07/E08/E09；私有 regeneration |
| **C2.5** | 外部：Use/Pierce/Intersection/Quadrant、external refs | v2 external binding/readiness；ADR；迁移 |
| **C2.6** | Agent/ribbon/capability：旧 toolId 迁移、能力 descriptor、scope note | shared 契约版本列车；CCB |

> C2.1 的 spline/bezier 子项受 K02 fitSpline 求值与 v2 writer 无 bezier 的限制；
> 未就绪前只能先完成 line/rect/circle/arc/point/midline/polygon 等，spline/bezier
> 保持 v1 或列为 recreate-only，**不算 C2 全量完成**。同样，C2.3 的表达式/尺寸
> 子族、C2.4 的 relation、C2.5 的 external 未就绪时，对应能力不得标 full。
>
> 本波的“对等”指 **v1 产品面可替代**，不是 Onshape 145 行全量 1:1。v1 没有的
> 新 kind/工具（text/image/ellipse/ellipticalArc 等）按 Phase 1 矩阵另行推进，
> 不作为删除 v1 的前置；但一旦 v1 文档包含它们，C4 仍需按可映射/重建处理。

**退出条件**：
1. 每个 v1 产品工具都有 v2 等价工具/操作；**同一 toolId**，不新增 `V2` 后缀工具；
   不出现“工具壳是 v1、数据是 v2”的混写。
2. 工具只经 `applyV2Edit` 写 v2；v2 行 legacy `updateSketch`/`updateSketchConstraint`
   在所有模式下零写；v1 行不回退写 v2。
3. 显示先于写入：任何工具提交的 kind/约束/尺寸都有 v2 显示/拾取；不产生不可见写。
4. 真栈：create/update/delete/undo/redo/cold reopen/失败零写/非法输入/冲突诊断；
   一次用户操作=一个 undo 组（含 output 时需 undo 组决策）。
5. 每工具/子域有 AIRR/证据（accepted 或 Owner 批准的 blocked-evidence）；能力账本
   状态诚实（legacy 近似不得标 full 关系语义）。
6. 迁移/重建门：v2 写只允许在已迁移/已重建/新建 v2 文档上产品启用；未迁移 v1
   文档仍走 v1 只读或迁移入口。**不得在 C4 前对既有 v1 文档批量启用 v2 写**。

**证据**：逐工具真栈 e2e；shared/web/viewer 测试；contract/freeze/bundle；
capability ledger；C13 W1 conic（当前仅默认 off/不注册）；B01 显示/拾取。

**回滚**：
- 未产品启用：工具不注册/flag off，零产品行为。
- 已产品启用：关闭该族 v2 工具/flag；已写 v2 设计保留只读；**不回退为 v1 编辑**，
  不做 schema downgrade；未迁移 v1 文档不受影响。
- v2 写是编辑单行道：产品启用前必须有 C4 迁移/重建与 Owner 接受。

**依赖**：C1；C3 的 solver/output/Region（部分 kind）；relation ADR；K02；external
refs；表达式裁决；契约版本列车。**不得做**：不得以 v1 工具壳冒充 v2；不得新增
v1 DTO kind；不得用独立几何副本实现 Slot/Mirror/Pattern/Transform。

### C3 — v2 solver/output/Region/history/feature 平台

**目标**：v2 设计能被 v2 solver 求解、生成 `SketchOutput`/Region，并被特征平台和
下游特征消费；history/ports/undo 组/冷开达到产品门。

**范围**：
- v2 solver port：point/line/circle/arc 核心 + K10 fitSpline + C13 conic + 尺寸映射；
  G1/G2/G3 连续性按能力门。
- Output/Region：1.0.5 record、RegionId/signature、开放/闭环 profile、shared-vertex/
  merge 编辑 op、嵌套/洞/岛/自交/退化失败语义。
- 下游：Extrude/Revolve/Hole 等特征对话框与 evaluator 消费 v2 output/Region；
  `sketch/output-unavailable` 硬门；无 v1 fallback。
- 平台：history/ports/多输出、`applyFeatureOps` sketch 结果、undo 组（设计+output
  一次 undo）、solver identity（worker 模式）、cold reopen。

**退出条件**：
1. v2 支持的全部 kind/constraint/dimension 可 solve，solver conformance/诊断/
   under/over/failed 语义稳定；fitSpline 不得用 cubic/折线冒充；conic 退化/rho 按
   Owner 裁决。
2. 每次成功设计写生成可校验的 output/Region（output 默认 off 时也要有测试）；
   RegionId 稳定、ID-first、无 area/index fallback；closed Region 由共享顶点/merge
   正确闭合。
3. 至少一个真实下游特征在真栈消费 v2 output/Region 并重建；无 v1 `Sketch.params`
   fallback；无 output 时 `sketch/output-unavailable` 零写。
4. 一次用户设计+output 操作一次 undo（或 Owner 批准的 undo 组语义）；history/
   ports/多输出/operation group 与 FeatureOp 集成通过；冷开/重开一致；solver
   identity 在 worker 模式通过。
5. 证据：C13 193/193、v2 output e2e 2/2、solver port/conformance、真栈下游特征；
   矩阵行 accepted 或 blocked-evidence；CCB。

**已知阻塞**（必须在 C3 关闭或 Owner 接受）：
- K02 fitSpline 精确求值语义：spike 已完成（B 精确 Hermite/A 通用候选；
  `K10-FITSPLINE-CAPABILITY-SPIKE-EVIDENCE-2026-12-09.md`），Owner A/B/C 决策
  未定；Normal（K10-V2）仍不得先于 fitSpline。
- C13 退化/共线/rho 创建期语义。
- 闭环 Region 的 shared-vertex/merge 编辑 op（ADR Draft）。
- output 第二事务与一次 undo 的冲突。
- worker 模式 v1 运行时 solver 身份与 v2 conic 端口校验不一致。
- 部分尺寸/约束映射 unsupported。

**证据**：`AG1-SKETCH-SOLVER-STATUS`、`AG1-SKETCH-OUTPUT-STATUS`、
`AG1-SKETCH-V2-RPC-STATUS`、C13 计划 §8.4；隔离真栈；几何 oracle。

**回滚**：关闭 `SKETCH_V2_SOLVER_MODE`/`SKETCH_V2_OUTPUT_MODE`；设计保留只读；
output 是可丢弃派生 cache；v1 路径仍在。**不得**删除 v2 设计或降级 schema。

**依赖**：C2 的 kind/约束覆盖；ADR-K02/C13/shared-vertex/merge/undo；私有 backend；
CCB/配对发布。

### C4 — 数据迁移 / 旧 CAD 文档重建 / 旧 Markdown 文档归档

**目标**：把 v1 数据从“产品事实”转为“已迁移/已重建/只读历史”；可无损映射的
迁移到 v2，不可映射的走 X-30 recreate-only；文档同步归档/标注，不删证据。

**范围**：
- **分类器**：逐草图/逐文档判定 mappable / legacy-unresolved / recreate-only。
- **M3 迁移产品化**：显式 opt-in、单事务、幂等、失败零写、`legacySolvedSnapshot`、
  `nominalSource`、`migrationId`、`sourceParamsHash`；分类器/报告/回放/审计/回滚。
- **旧 CAD 文档**：pre-M3 1.0.4 → X-30 recreate-only；不可映射 v1（Slot/Mirror/
  Pattern/Transform 独立副本、`slotWidth`、表达式、external refs、无法精确映射的
  spline 等）→ recreate-only 或等待对应 v2 能力；**不做 in-place repair、不做静默
  降级、不猜测**。
- **旧 Markdown 文档**：v1 ADR/AIRR 加 legacy 横幅；过期计划归档/索引降级；
  ADR/AIRR/证据不删除；README/ROADMAP/parity/冻结矩阵/能力账本 currentness 收口。
- **用户沟通**：迁移提示、重选/重建指引、旧文档只读状态、报告；不假成功。

**退出条件**：
1. 已建立完整（已知/可访问）v1 文档/草图清单（数量、类型、依赖特征、不可映射
   原因）；本审计未测量数量，C4 必须测量并登记。
2. 每个 v1 草图有分类结论：migrated / legacy-unresolved / recreate-only；无未分类。
3. mappable 迁移：几何/约束/尺寸/身份/语义无损；legacy snapshot/hash 保留；失败
   零写；重复迁移幂等；报告/回放/审计可核验。
4. 不可映射：旧文档只读；recreate 指引/记录；X-30 扩展到非映射 v1 的决策已登记
   `EXCEPTIONS.md`/发布说明（C4 执行时，不在本文件修改）。
5. 迁移后下游特征仍可重建（依赖 C3 v2 output/Region）；cold reopen/rollback 演练。
6. 旧文档归档完成：不再有 v1-only 计划自称“当前”；ADR/AIRR/证据保留；索引指向
   单一当前架构。
7. 迁移/回滚证据不含私有路径/日志/native 证据入公共仓。

**可映射判定（建议；C4 需细化并测试）**：

| 类别 | 可映射条件 | 不可映射 → recreate-only |
|---|---|---|
| 实体 | point/line/circle/arc 在方向/side 可解析时精确；v1 spline 仅在 v2 有精确表示时（当前 writer 无 bezier；fitSpline 求值未定 → 视为 gap） | 无法精确表达的 spline/圆弧 side 歧义/未知 kind |
| 约束 | 与 v2 catalog 一一对应且 cardinality/binding 可精确转换 | `mirror`、`slotWidth`、v1-only/未知约束 |
| 尺寸 | v2 10 子族可精确映射且 branch/driving/tolerance 语义保留 | 表达式、v1 offset/length 等未映射语义、歧义 branch |
| 外部引用 | v2 external binding 已支持且 refs 可精确解析 | projected/pierce/external refs（B-15-11 前） |
| Region/身份 | 稳定 ID/共享顶点/拓扑可精确重建；无 area/index 猜测 | 破坏性编辑/split/merge/cross-sketch/area reorder/无 preMigrationHash |
| 文档代际 | 已知 1/2 生成且迁移器支持 | pre-M3 1.0.4（X-30）；未知高版本（fail-closed） |

**重要**：在 C2.4/C2.5、C3 的 relation/external/表达式/spline 能力就绪前，上述
不可映射文档只能 **recreate-only**。不得为了提高“迁移率”做降级迁移（丢关系/
宽度/对称/表达式/外部引用/样条语义）；这类降级不是“可无损映射”，会违反 Owner
2026-12-09 决定。

**证据**：迁移报告/回放/审计；旧 fixture；rollback 演练；分类器测试；cold open；
`AIRR-P1A-S4-MIGRATION` 的 S4M-A1..A11；ADR-MAP-15/21；X-30。

**回滚**：迁移前 backup/manifest；保留 v1 `Sketch.params`/legacy snapshot；关闭 v2
写；v2 只读；不做 schema downgrade；恢复迁移前副本。**不得**删除旧 params 或把
v2 展开为旧 int/area。

**依赖**：C2 relation/external/表达式（决定可映射范围）；C3 output/Region/特征
消费；M3；ADR-MAP-15/21；CCB。

**不得做**：不得读时静默迁移；不得批量改写旧文档；不得把未解析项猜成 v2；不得
把 recreate-only 说成“兼容已修复”。

### C5 — 一次性删除 v1 + 标签/flag 清理

**目标**：在 C2–C4 全部退出条件满足后，一次性删除 v1 产品路径，归档文档，移除
v1/v2 代际标签与 cutover flags，形成单一最新架构。

**删除范围**：
- **shared**：v1 `SketchDto`/`SketchEntityDto`/`SketchConstraintDto`/`SketchSummaryDto`/
  `SketchRegionDto` 等 v1 草图 DTO；v1 sketch FeatureOps；`getSketch`/`listSketches`；
  v1 `Sketch.params` 写路径；`readSketchParams`/`createLegacySolvedSnapshot`（若 C4
  后仍有未迁移归档文档，则改为冻结只读 decoder，另立 ADR；否则删除）。
- **web**：`applyUpdate`/`applyConstraintValue`；v1 创建/编辑/约束/尺寸/Slot/Mirror/
  Pattern 工具与 UI；v1 picker/annotations/glyph/dimension/region/status 路径；
  `SketchDialog` v1 创建；FeatureTree/FeatureDialog v1 读面；旧 toolId/Agent 白名单。
- **viewer/editor**：v1 glyph/dimension decorations；editor vendored SketchTools
  六件（或永久 opt-in 默认 false）。
- **私有 backend**（仓外；类别级）：v1 设计/持久化、v1 solver 类型/归一化/映射、
  v1 sketch FeatureOp handler、v1 profile/Region/特征输出消费路径；保留 v2 路径。
- **flags**：`VITE_SKETCH_V2_MODE`、`VITE_SKETCH_V2_EDITOR`、`RPC_SKETCH_V2_MODE`、
  `SKETCH_V2_SOLVER_MODE`、`SKETCH_V2_OUTPUT_MODE` 等 cutover flags；见 §6。
- **标签**：活跃代码/文档中表示架构代际的 `v1`/`v2` 名称；保留持久化版本号与历史
  ADR/AIRR/证据。

**退出条件**：
1. C0–C4 全部退出条件满足；无产品路径依赖 v1；无 v1 文档需要产品编辑；所有已知
   文档 migrated/recreated/只读归档。
2. 引用扫描：shared/web/viewer/editor/private 无 v1 草图符号/工具/RPC/FeatureOp
   产品引用（历史/测试 fixture 除外）；无第二套选择/undo/预览权威。
3. 契约：主版本 bump（破坏性删除）+ 双端同发布 + freeze/bundle/release manifest；
   旧客户端 fail-closed、不静默降级；`paramsVersion:2`/`requestVersion:2` 等持久化
   版本保留。
4. 测试：完整单元/契约/StandaloneDb/真栈 e2e/失败/undo/冷开/迁移/回滚；`verify-stack`
   全绿（按 release 门）。
5. 文档：v1 ADR/AIRR/证据保留并归档；活跃索引只指向单一架构；不再有 v1-only
   “当前”文档；C5 标签清理完成。
6. HITL/备份/回滚：删除前备份（仓库外私有位置，公共仓只写不透明引用）；删除清单
   （原路径/类别/引用检查/恢复来源）；Owner 签署；可恢复。
7. 不宣称 release/Gate/Stage；release 由 release owner 独立执行。

**证据**：引用扫描报告；删除清单；契约/发布证据；完整测试/真栈；HITL 记录；
备份引用。

**回滚**：VCS tag/branch + 删除前备份；恢复上一发布/提交；契约回滚只能随配对
release 回滚；数据不降级（已迁移文档保留 legacy snapshot/备份）。C5 是最高风险
动作，必须独立 HITL。

**依赖**：C0–C4 全部；CCB/release owner；Legal/许可状态不变（本图不改变许可结论）。

---

## 5. 如果现在“立即硬切”：会失去什么

### 5.1 会立即失去的产品能力

| 失去项 | 现状 | 后果 |
|---|---|---|
| 草图创建 | 仅 v1 `insertSketch`；`createSketchV2` 未实现 | 无法新建草图 |
| 全部创建工具 | 约 20+ v1 工具；v2 仅未注册 conic 壳 | 无法画线/矩形/圆/弧/样条/多边形等 |
| 全部编辑工具 | trim/extend/split/offset/fillet/chamfer/delete/drag 全 v1 | 无法编辑几何 |
| 全部约束/尺寸 | v1 12 约束 + 尺寸工具/编辑器/表达式 | 无法约束/标注/改值 |
| Slot/Mirror/Pattern/Transform | v1 独立副本 | 无法创建/编辑这些特征；已有副本无关系语义 |
| Use/Pierce/external refs | v1 | 无法投影/穿透/引用模型边面 |
| DXF/剪贴板/粘贴/自动焊接 | v1 | 数据入口丢失 |
| 显示/诊断 | v1 曲线/控制点/约束 glyph/尺寸/Region/状态 | v2 仅 line/circle/arc/conic + 顶点；设计可见但不可完整编辑/诊断 |
| 特征输入 | 对话框/evaluator 读 v1 `getSketch` regions/实体/顶点 | Extrude/Revolve/Hole 等无法使用草图 |
| 既有文档 | v1 `Sketch.params` 是事实源 | 旧草图不可读/不可编辑；特征无法重建 |
| Agent 工具 | 白名单仍指向 v1 toolId/独立副本 | Agent 无法建模或写入旧数据 |
| 旧客户端/契约 | shared 1.89 v1 方法/DTO | 未配对客户端断裂；违反配对发布 |

### 5.2 现在真正可用的 v2

- design-nominal 显示/拾取：line/circle/arc/conic + 持久顶点；fitSpline 仅 fit point。
- 只读设计摘要（revision/designHash/entity/constraint 计数）。
- 默认 off 的 `applyV2Edit`/后端 v2 读/写/求解/output 切片；C13 W1 conic 工具壳
  （截至本审计工作树未提交、不注册）。
- **不可用**：创建、完整工具、尺寸/约束 UI、Slot/Mirror/Pattern/Transform、external
  refs、Region/DOF 显示、特征消费、产品迁移、产品启用。

### 5.3 不可接受的风险

| ID | 风险 | 说明 |
|---|---|---|
| **H-01** | 用户数据不可访问/不可编辑 | v1 文档是既有资产；v2 无产品创建/编辑/迁移 |
| **H-02** | 特征重建失败 | v1 features 依赖 v1 regions/solved；v2 output 未成为输入 |
| **H-03** | 不可见写入/不可诊断 | v2 无 glyph/尺寸/Region/DOF；工具写完用户看不到 |
| **H-04** | 契约单边断裂 | 删除 v1 DTO/RPC 是破坏性 shared 变更；未配对发布违反 P0-07 |
| **H-05** | undo/事务/身份缺口 | C13 记录 output 第二事务 undo、worker solver identity 未解 |
| **H-06** | 无迁移/回滚 | M3 未产品化；无可核验分类器/报告/回滚；静默迁移风险 |
| **H-07** | 删除证据/历史 | 违反 Owner 指令与文档治理；ADR/AIRR/证据不得删 |
| **H-08** | 假成功/能力口径 | 硬切后只能宣称“v2 全量”或“v1 退役”，两者都不真；违反 P1-09 |

**结论：立即硬切不可接受**。它同时触发数据、功能、下游、契约与可撤销性风险，
且违反 Owner 2026-12-09 的受控 cutover 决定。

---

## 6. 标签与 flag 清理策略

### 6.1 四类“v1/v2”必须分开处理

| 类别 | 例子 | 迁移期 | C5 后 |
|---|---|---|---|
| **架构代际标签** | 文档标题/状态中的 v1/v2；代码模块名 `sketch-v2-*`；类型 `SketchDesignV2Read`/`SketchEditRequestV2`；错误码 `web-sketch-v2/*` | 保留，用于区分 legacy 与目标；不新增 `V2` 后缀工具 ID | 从活跃代码/文档移除/改名；历史 ADR/AIRR/证据保留 |
| **持久化版本号** | `paramsVersion:1/2`、`SketchEditRequestV2.requestVersion:2`、output record 1.0.4/1.0.5 | 保留；迁移/读面依赖 | **保留**；这是 schema/history，不是并存标签 |
| **cutover flags** | `VITE_SKETCH_V2_MODE`、`VITE_SKETCH_V2_EDITOR`、`RPC_SKETCH_V2_MODE`、`SKETCH_V2_SOLVER_MODE`、`SKETCH_V2_OUTPUT_MODE` | 保留默认 off/三态；用于证据与回滚 | 删除（或改为无 v2 标签的通用 kill switch，需 Owner/CCB） |
| **历史记录** | ADR/AIRR/证据文件名与正文中的 v1/v2 | 保留 | 保留；可加“historical/单一架构后”导航注，不改写历史 |

**注意**：`SKETCH_OUTPUT_RECORD_V105_ENABLED` 是 schema 版本门，不是 v1/v2 架构
标签；在 1.0.5 成为默认前保留，之后按 schema 版本策略处理。`NAMING_V2_ENABLED`、
`RPC_V2_FIELDS_MODE`、`VITE_RPC_V2_WRITE_MODE` 属于更广的身份/特征平台代际，不由
草图 C5 单方面删除；需在各自 cutover 完成后再清理。

能力键 `sketchConic`/`sketchNormal`/`sketchSlot` 是**能力名**，不是 v1/v2 代际标签；
保留并按真实状态更新（例如 `sketchSlot` 的 legacy 独立副本不得标 full 关系语义），
不新增 `...V2` 能力键。

### 6.2 迁移期边界（C0–C4）

允许：
- 用 v1/v2 区分数据代际、写门、迁移报告、contract 类型、证据状态。
- 在 v1 ADR/AIRR 上加 “legacy v1；v2 取代” 横幅。
- 在 v2 默认 off 功能/证据文件里保留 `V2` 名称。

禁止：
- 新增 `Sketch.*V2` 工具 ID、`v2` capability 键或用户可见“v2 草图”作为长期产品名。
- 新增 v1 能力或 v1-only 计划。
- 在活跃文档中把 v1 说成“当前唯一主线”或把 v2 说成“已全量”。
- 用“v2”掩盖未对等（如把 legacy 独立副本标 full）。

### 6.3 C5 后的清理动作

1. **代码**：删除 v1 模块/工具/DTO/RPC；把 `sketch-v2-*` 模块改名为 `sketch-*`
   （或等价中性名）；把 `SketchDesignV2Read`/`SketchEditRequestV2` 等架构后缀在
   主版本契约变更中改为中性名；保留 `requestVersion`/`paramsVersion`。
2. **错误码/日志**：`web-sketch-v2/*` 等稳定码如属公共契约，随主版本重命名；
   未对外承诺的可直接改；保留迁移期映射表一个 release。
3. **flags**：删除 cutover flags；必要时保留无 v2 标签的 emergency kill switch，
   但不得作为常态开关。
4. **UI**：移除“v2/read-only/legacy”提示，恢复单一草图 UI；迁移期提示只存在于
   迁移向导/历史文档。
5. **文档**：活跃索引/计划/状态文档不再用 v1/v2；历史 ADR/AIRR/证据保留；新增
   “单一架构”说明替代“v1/v2 并存”。
6. **能力账本**：以单一实现状态为准；不得再出现 `legacy full` 与 `v2 partial`
   两套口径。

### 6.4 何时改

- **C0–C1**：不改标签；只做 freeze/显示。
- **C2**：新工具继续用既有 `Sketch.*` ID；不新增 V2 后缀；内部模块可保留 `v2`。
- **C3**：证据/状态文档继续用 v2 区分；不清理。
- **C4**：文档归档/横幅；迁移 UI 用“legacy/迁移”文案；不删历史。
- **C5**：一次性清理活跃代码/文档/flag 标签；历史保留。

---

## 7. 证据、回滚与门（汇总）

### 7.1 每波证据/回滚

| 波次 | 最小证据 | 回滚 | HITL/CCB |
|---|---|---|---|
| C0 | freeze 清单/测试；contract diff；文档横幅 | 撤销策略；无数据 | 普通 PR |
| C1 | B01 真栈 2/2 ×3；web/viewer 测试；零写 | 关闭 v2 mode → v1 显示 | UI 启用需 CCB（当前未启用） |
| C2 | 逐工具真栈 create/edit/delete/undo/cold/failure；契约/freeze；能力账本 | 工具不注册/flag off；v2 数据只读；不降级 | 产品写翻转需 CCB；relation/external 需 ADR |
| C3 | solver conformance；output/Region e2e；下游特征真栈；undo/cold | flags off；设计只读；output 丢弃 | CCB/配对发布 |
| C4 | 分类器/报告/回放/审计；旧 fixture；rollback 演练；用户沟通 | 迁移前备份；v1 snapshot；v2 只读；不降级 | 迁移/重建需 HITL；X-30 扩展登记 |
| C5 | 引用扫描；删除清单；完整测试/真栈；契约/发布证据；备份 | VCS/备份恢复；release 回滚；数据不降级 | Owner 签署 + HITL |

### 7.2 统一门禁

- **实现门**：AIRR/ADR 批准 + 默认 off + 测试。
- **产品门**：真栈/失败零写/undo/冷开 + 证据 reviewed/accepted 或 Owner 批准的
  blocked-evidence + CCB。
- **删除门**：C0–C4 全绿 + 无产品依赖 + 迁移/重建完成 + 备份/HITL + Owner 签署。
- **发布门**：shared → backend → web 同批；release owner；`verify-stack`；不伪造
  Gate/Stage/release。

---

## 8. 方案比较与建议

### 8.1 三个选项

| 选项 | 做法 | 优点 | 缺点 | 结论 |
|---|---|---|---|---|
| **立即硬切** | 现在删 v1，只留 v2 | 代码最快“干净” | 失去创建/编辑/尺寸/约束/关系/特征输入/旧数据；契约断裂；无迁移；违反 P0-10/OWNER | **不可接受** |
| **全量重写** | 不用 v2 现有切片，另起一套新草图再切 | 理论上“全新” | 重复 v1/v2 工作；第二套模型/选择/undo 风险；无数据路径；成本最高 | **不推荐** |
| **受控 cutover** | C0–C5，v2 对等 + 迁移/重建 + 一次性删除 | 保数据/功能；复用 v2 切片；可回滚；符合 Owner | 周期长；需跨仓/证据/CCB；标签并存期继续 | **推荐（Owner 已选）** |

### 8.2 推荐路线与关键路径

**推荐：受控 cutover + 迁移 + X-30 recreate-only（Owner 2026-12-09 已选）。**

关键路径：

```text
C0 freeze
  └─► C1 v2 display/pick（S0/S1/S2 已完成；glyph/dimension/Region 残余）
        ├─► C2.1/2.2 核心创建/编辑工具（v2，默认 off）
        │     └─► C2.3 约束/尺寸（需 v2 solver/glyph）
        │           └─► C2.4 关系 Slot/Mirror/Pattern/Transform（需 relation ADR）
        │                 └─► C2.5 external/Use/Pierce（需 v2 external）
        └─► C3 solver/output/Region/history/feature 平台
              ├─► C3 下游特征消费 v2 output/Region
              └─► C4 迁移/重建（可并行分类；产品迁移依赖 C3）
                    └─► C2 产品写翻转（按族，迁移后）
                          └─► C5 一次性删除 + 标签/flag 清理
```

**实施可并行，产品启用按门顺序**：C2 与 C3 可并行开发；但 **C3 下游消费先于 C2
产品写翻转**，C4 迁移/重建先于对既有文档启用 v2 写，C5 最后。

### 8.3 现在可以开始的事（不需要产品启用）

1. **C0**：机械化 v1 freeze guard；`sketchSlot` 能力口径修正；v1 ADR/AIRR 横幅。
2. **C1 残余**：v2 约束 glyph/尺寸/Region/DOF 显示设计；fitSpline 显示待 K02。
3. **C2**：核心 v2 工具（line/circle/arc/point/rectangle 等）默认 off 实现；
   **不注册**；显示/拾取/失败零写测试。
4. **C2.4**：relation ADR 评审；Slot/Mirror/Pattern/Transform schema/ID/skip；
   不实现独立副本。
5. **C3**：K02 fitSpline 求值 ADR；C13 退化/rho 裁决；shared-vertex/merge ADR；
   one-undo 默认值/CCB（已实现默认 off；solver identity 已修）；output/Region
   下游特征切片。
6. **C4**：迁移分类器/旧 fixture/报告/回滚设计；先做只读盘点，不迁移产品数据。
   **2026-12-09 状态**：private default-off classifier/report/commit/rollback CLI
   已实现（synthetic fixtures；18/18 targeted；私有全量 4439 pass + 1 expected
   + 24 skipped）；真实迁移/RPC/Web/真栈未做。证据
   `C4-MIGRATION-IMPLEMENTATION-EVIDENCE-2026-12-09.md`。
7. **文档**：v1 文档 legacy 横幅；当前主线指针；不删 ADR/AIRR/证据。

### 8.4 主要风险与缓解

| 风险 | 缓解 |
|---|---|
| v2 对等范围失控 | 按工具族/kind 切片；每片默认 off + 证据；不追求“一次性全量” |
| 数据迁移不可逆 | 迁移前备份；单事务/幂等/报告/回滚；不可映射直接 recreate-only |
| v2 写单行道 | C4 迁移/重建 + Owner 接受前，不对既有 v1 文档启用 v2 产品写 |
| 下游特征不支持 v2 | C3 先做至少一个真实特征消费 + `output-unavailable` 硬门 |
| 私有 backend 不可公开验证 | 类别级审计 + 私有负责人证据 + 配对发布；公共仓不写私有路径/证据 |
| undo/solver identity | solver identity 已修；one-undo 已实现默认 off（on 195/off 194）；C3 仍需关闭默认值/CCB 与产品启用 |
| 标签/flags 混乱 | §6 分类；C5 前不新增 V2 工具 ID；C5 统一清理 |
| 文档再次出现“双主线” | C4 收口 README/ROADMAP/parity/freeze/capability；单一当前入口 |

---

## 9. 待 Owner 决策

| ID | 决策 | 为什么必须由 Owner/ARB 决定 |
|---|---|---|
| **O-01** | 批准本 cutover 图为执行计划（仍不是实现授权） | 涉及跨仓/删除/迁移/HITL |
| **O-02** | 批准 relation ADR（Slot/Mirror/Pattern/Transform）与 external refs v2 范围 | 决定 C2.4/C2.5 能否对等；当前 ADR Draft |
| **O-03** | 确认 mappability 判据与“不可映射 → recreate-only”；登记 X-30 扩展到非映射 v1 | 数据损失/用户预期；不得静默降级 |
| **O-04** | 裁决 K02 fitSpline 精确求值；C13 退化/共线/rho 创建期语义 | 决定 K10/C13/C2 能否对等 |
| **O-05** | 裁决 `SKETCH_V2_OUTPUT_UNDO_GROUP` 是否默认启用（设计+output 一次 undo）；worker solver identity 已修 | C13 e2e 已证明 on/off 行为；默认值影响 P0-10 与产品启用 |
| **O-06** | 裁决 v2 表达式支持（迁移保留 vs recreate-only） | v1 表达式无 v2 字段；影响可映射范围 |
| **O-07** | 决定 C5 契约主版本/配对发布/旧客户端 fail-closed 方案 | 破坏性 shared 变更；P0-07 |
| **O-08** | 决定 C5 是否保留冻结只读 v1 decoder（用于未迁移归档） | 影响“删除 v1 DTO”范围与旧档访问 |
| **O-09** | 批准 C5 删除清单、备份/HITL、标签/flag 清理时点 | 不可逆；必须 HITL |
| **O-10** | 批准能力口径修正（`sketchSlot` full→partial 等）与用户沟通 | 能力状态/CCB；不得伪造 full |

---

## 10. 不宣称

- 本文件不是 AIRR/ADR 批准、不是实现授权、不是删除执行、不是迁移执行、不是
  Gate/Stage/release 证据。
- 不宣称 v1 已退役/已只读；v1 当前仍是产品写路径，C2/C4 门通过前不得改变。
- 不宣称 v2 已全量/对等/full/1:1；B01 只覆盖 S0/S1/S2；C13/K10 仍有开放门；
  accepted=0。
- 不宣称任何文档已归档/删除；除 DOC-15 已按既有清理寄存器执行外，本文件不移动
  任何文件。
- 不宣称任何私有 backend 状态可公共验证；私有内容仅类别级引用。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
  不改变 W0 reviewed=5/accepted=0、能力账本、冻结矩阵或任何 Gate 结论。

---

## 11. 2026-12-09 执行进展补遗（default off；不改变门/权威）

> 仅记录同日已交付的默认 off 实现与证据；不改变本文件的 C0–C5 门、Gate/Stage、
> 能力账本或 W0 状态；产品仍 v1 写路径为默认。

- **W-04（创建工具）**：`Sketch.Line`（链式共享端点）、Rectangle 三变体、
  Circle 两变体、Point、Arc3Point/CenterArc/TangentArc、内切/外切 Polygon、
  `Sketch.Spline`（v2 fitSpline）的 v2 写路径已实现（默认 off，active v2
  design + editor enforce 才走 v2）；证据 `C2-W04-*`；Bezier/ControlPoint/
  Midline 仍 v1-only/后置。
- **W-15（下游消费）**：Web FeatureDialog/HoleDialog v2 output 读（默认 off）+
  私有 extrude v2 profile resolver（真栈 52/52）+ revolve v2 profile/axisRefV2
  （真栈 45/45，1000π/250π）+ RegionRef 选择（真栈 70/70，默认 10π vs 单 ref
  5π）+ **UI 端到端 v2 草图→extrude 真栈 3 跑 2/2**（1570.78 mm³/undo/redo/
  冷开/underconstrained 零写）+ Web v2 revolve（稳定轴/regionRefs）+ hole
  `positionRefsV2` 稳定孔位（真栈 45/45，500−15π / 500−23.4375π）+ Web
  HoleDialog 默认 off 接线（jsdom；候选仅来自 output）+ loft 有序
  `sectionRefs` / sweep `profileRegionRefs`+`pathRefV2`（真栈 63/63，500、
  1750/3→1000）+ extrude upToVertex `endVertexRefV2`（真栈 65/65，500→800）；
  Web loft/sweep UI 与 Web upToVertex 拾取默认 off 接线（jsdom）已做；Hole
  Web 真栈 UI e2e 标准矩形 3/3 PASS（500→484.2928；并修复 A/B/C 三缺陷）；
  loft/sweep/upToVertex UI 真栈 e2e 3 跑 4/4 PASS（sweep 500、upToVertex 500、
  loft 1000）；孔变体+画布拾取 3 跑 6/6；delete/trim UI 真栈 e2e 已 PASS。
- **W-08（编辑工具）**：v2 Trim/Extend/Split 写路径（默认 off/jsdom）已实现：
  复用现有 `applyV2Edit` ops、拓扑保持保 ID、拓扑变化退役+新建+
  `vertexAttachments`/`transferVertexLineage`、约束显式删除并报告、共享端点
  all-owner 同批、fail-closed；证据 `C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md`；
  真栈 UI e2e Phase B run4–6 各 7/7：Trim/Split（D1 修复）/Extend A1 端点
  合并均 PASS（Split 后重新约束达 500；A1 闭环体积 507.848）；内部交点 A2
  仍 BLOCKED；Offset/Fillet/Chamfer 仍后置。
- **W-06（约束工具）**：Coincident/Horizontal/Vertical/Parallel/Perpendicular/
  Equal + Tangent/Concentric/Midpoint/Symmetric/Fix 的 v2 写路径已实现
  （**Pierce 仍缺**）；v2 约束 glyph 显示/拾取/Delete/hover 已实现。证据
  `C2-W06-*`。
- **W-19（conic 壳/注册）**：`Sketch.Conic` build-time 受门控注册（enforce +
  v2≠off；capability 仍 gated）；顶点附着用户路径 + 隔离真栈 UI 3/3 ×2；
  证据 `C13-PRODUCT-REGISTRATION-GATED-EVIDENCE`、`C13-CONIC-ATTACH-UI-E2E-EVIDENCE`。
- **C13 Region**：attach/merge/transfer/批次移动 + 真栈 240/240；O-14/CCB 未签。
- **v2 尺寸表达式 Phase A**：shared `expression?` + nominal 快照 / 11 子族域门 +
  私有权威求值/漂移零写/`updateVariables` 拒收守卫（默认 off；shared 64/2241、
  私有定向 394、真实 worker area≈100）；证据
  `V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A-EVIDENCE-2026-12-10.md`；Web 表达式
  输入/显示（默认 off，jsdom；`V2-SKETCH-DIMENSION-EXPRESSIONS-WEB-EVIDENCE`）
  已做；Web driven/reference 切换/显示（默认 off，jsdom；solved 可用则显示、
  否则 nominal+ref）已做；auto-driven/传播/真栈后置。
- **v2 删除生命周期**：`deleteSketchV2`（shared additive + 私有单事务；默认 off；
  严格 pins/幂等、target-only refs 引用守卫、身份 tombstone、undo；真栈 82/82）
  已实现；证据 `V2-SKETCH-DELETE-IMPLEMENTATION-EVIDENCE-2026-12-10.md`；
  Web 取消新建/树删除接线默认 off 已做（jsdom；证据
  `V2-SKETCH-DELETE-WEB-EVIDENCE-2026-12-10.md`）；Web 真栈 UI e2e 3 跑全绿
  （取消/树删/引用 fail-closed/解引用）；durable receipt 与 CCB 后置。
- **relations（W-09/W-10/W-11 共同前置）**：shared 契约骨架 + Mirror + linear/
  circular pattern 关系模型 + 确定性展开计划 + 实例账本 + additive relation RPC
  类型已实现（默认 off；shared 70/2428；证据
  `R-SKETCH-RELATIONS-SHARED-MIRROR-EVIDENCE-2026-12-10.md`、
  `R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`）；私有 Mirror
  materializer/持久化、Web Mirror 工具亦已默认 off 落地（私有 StandaloneDb
  21/21）；Mirror 真栈 UI e2e 3/3（2 Regions→1000 mm³）；Web Pattern 工具
  默认 off 落地（23/23，`R-SKETCH-RELATIONS-PATTERN-WEB-EVIDENCE-2026-12-10.md`）；
  私有 Pattern materializer 默认 off 完成（relation 33/33、私有全量 4776 pass；
  `R-SKETCH-RELATIONS-PATTERN-PRIVATE-EVIDENCE-2026-12-10.md`）；隔离真栈裸
  RPC 2×106/106（create/update/count 收缩恢复/skip/delete/零写/undo/冷开；
  `R-SKETCH-RELATIONS-PATTERN-TRUE-STACK-EVIDENCE-2026-12-10.md`）；Pattern
  create UI e2e 2 跑 4/4 全绿（60 / 1500π mm³，负例零写；
  `R-SKETCH-RELATIONS-PATTERN-UI-E2E-EVIDENCE-2026-12-10.md`）；update/skip/
  delete UI 默认 off 实现（edit/skip/delete；`R-SKETCH-RELATIONS-MANAGE-WEB-
  EVIDENCE-2026-12-10.md`）；manage 真栈 e2e 2 跑 6/6 全绿；发现关系编辑后
  下游 extrude RegionRefV2 陈 pin fail-closed（无自动 re-pin，R-SKETCH-26）；
  Slot/Transform 与 SK-E07..E09 live 证据仍后置。
- **W-03（v2 创建）**：`createSketchV2` 原子元素+空 v2 design（默认 off；
  SketchDialog enforce 分支；真栈 50/50；output enforce 下 undo 2 步）。
- **C4**：迁移服务 + additive RPC（真栈 75/75）+ default-off Web HITL UI。
- **K10**：A1 worker/真栈 63/63；A2 四阶段 265/265；A1 spanIndex 缺陷修复。
- **S1/S2-01/S5-01/S5-02**：internal shared 切片完成（未接 RPC/产品）。
- **仍待**：W-08 的 Offset/Fillet/Chamfer、W-09/W-10/W-11（relation/external
  refs 实现）、W-13 剩余 DOF/status、W-14 剩余约束/尺寸 pick、W-17 能力/工具
  注册收口、C5 删除 v1、产品启用/CCB/配对发布；`C2/C4` 门未过，v1 未退役、
  v2 未 full/1:1。C5 就绪审计见 `C5-V1-RETIREMENT-READINESS-2026-12-10.md`
  （结论：未就绪，不可提前删 v1）。

---

*Proposed cutover map；2026-12-09；只读审计 + 新文档；未修改产品代码、未 commit/push。*

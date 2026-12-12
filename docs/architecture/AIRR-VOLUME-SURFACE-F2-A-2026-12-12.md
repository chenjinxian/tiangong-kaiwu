# AIRR 卷 — F2 曲面/曲线 A（9 项）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed；catalog-only 展开；未批准、未立项、未实现、未运行测试/构建/真栈、未 commit/push、未发布。**
>
> 本文是 `docs/architecture/AIRR-CATALOG-SURFACE-SHEET-2026-12-12.md` 中 F2-01..F2-09 的逐项 AIRR 卷，**不是 9 篇已批准 AIRR 的集合**；每项仍需按 P-13 独立完成正式评审与批准（Owner 签字、ADR/CCB/ARB、Legal/许可书面结论按各自门执行）。本文不构成批准、实现授权、接口冻结、验收或发布证据。
>
> **Gate 基线（2026-12-12，固定快照）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5、accepted=0；v1 仍是产品默认写路径；shared 1.92 状态冲突未统一（`CONTRACT-CHANGE-BOARD` 记 CCB-20261211-003 Approved default-off；`INTERFACE-FREEZE-MATRIX` 记 Proposed/未签）——本卷**保守视为未冻结**，不宣称已冻结。本文不改变任何 Gate/Stage/Release/能力状态。
>
> **文件头计数（先读）**：
> - 条目：**9**（F2 曲面 **6** + F2 曲线 **3**）；本卷 A 为 **F2-01..F2-09** 子集；F2 全量 18，另 9 项（F2-10..F2-18）不在本卷。
> - 许可行数：**9 行** = **条件 BLOCKED-LICENSE 5 行**（F2-A-02/F2-A-03/F2-A-07/F2-A-08/F2-A-09；目录 F2-02/F2-03/F2-07/F2-08/F2-09）+ **LICENSE-CHECK 主路径 4 行**（F2-A-01/F2-A-04/F2-A-05/F2-A-06；目录 F2-01/F2-04/F2-05/F2-06，其中 F2-A-01 含 Advanced Covering 条件 blocked 子项）；**严格 blocked（整行）0 行**；**EXCLUDED 0 行**；合计 **9 行**。
> - blocked-license 计数：**条件 5**；**严格 0**；**含 blocked 子项的 LICENSE-CHECK 1**（boundary_surface 的 Advanced Covering 子项，不重复计入行数）。
> - NO-FINE-TASK：**9**（逐 interface 专属细任务 **0/9**；组级共享任务覆盖 **9/9**；Solver 专属 **0/9**；AI 专属 **0/9**；详见 §0.4）。
> - 证据/实现/批准：**0 / 0 / 0**；能力账本 `full=0`；无 `supported`、无 `full`、无 frozen 声明。
> - **文件头索引（9 项）**：`PartStudio/boundary_surface` / `PartStudio/fill` / `PartStudio/offset_surface` / `PartStudio/constrained_surface` / `PartStudio/ruled_surface` / `PartStudio/mutual_trim` / `PartStudio/curve_pattern` / `PartStudio/3d_fit_spline` / `PartStudio/bridging_curve`。
> - 索引表：§0.2；许可分布：§0.3；任务口径：§0.4；逐项：§1..§9；卷级开放决策：§10；评审结论：§11。

- 标题：F2 曲面/曲线 A 卷 — Boundary Surface / Fill / Offset Surface / Constrained Surface / Ruled Surface / Mutual Trim / Curve Pattern / 3D Fit Spline / Bridging Curve
- 日期：2026-12-12
- Owner：Owner 文档/方向批准（2026-12-12 第二轮）；Draft / Proposed；无正式签字栏；不代签
- 关联需求/程序：P-13 逐特征 AIRR 程序；C-C0 F2 18 行；WBS 附录 A/B；P-02/P-04/P-10/P-12/P-15
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、`luban-cad/packages/viewer`（预期复用/扩展）、私有 `luban-backend`（modeling-server，仓外）、私有 `imodel-native`（仓外）；`editor`/`itwinjs-core`/`hub`/`webhook-agent` 预期不改
- 是否需要 ADR：**条件性“是”**。若仅复用既有 FeatureOp/事务/DTO 形态，不新增契约面，则不需要新 ADR；若新增 `*Target` DTO、`LubanFeatureType`、manifest、PSBRep op、RPC 字段/版本、schema/迁移、UI 工具或 AI schema，则**必须另立 ADR/CCB**，不得以本卷代替。

---

## 0. 卷级速览

### 0.1 范围与口径

1. **F2 唯一**：本卷 9 项全部是 registry `family=F2` 的**曲面/曲线** interface。它们**不是 F1 实体特征**（不是 Extrude/Revolve/Sweep/Loft/Thicken/Enclose/Fillet/Shell/Draft/Rib/Pattern/Mirror/Boolean/Split/Transform/Plane/Helix 等），**也不是 F3 钣金/框架/Flex PCB**。
2. **卷内子类**：曲面 6 项（boundary_surface、fill、offset_surface、constrained_surface、ruled_surface、mutual_trim）；曲线 3 项（curve_pattern、3d_fit_spline、bridging_curve）。
3. **不是实现**：9 项均无 executable FeatureType、无 target DTO 落地、无 manifest、无 backend 实现、无 UI 工具、无 native op、无测试证据。shared `GS_FEATURE_SPI_UNSUPPORTED_INTERFACES` 明确把 9 项列为 `gs-feature/unsupported-feature`（reason `no-executable-feature-type`）；`LubanFeatureType` 无这 9 个类型；能力账本对应 UI 入口为 `gated`。
4. **不是批准**：本卷是逐项 AIRR 的 Draft/Proposed 汇总；每项的正式批准、Owner 签字、ADR/CCB/ARB、Legal/许可结论与证据均未完成。
5. **不是证据**：本卷不提供 E0–E4 任何执行结果；W0-B `F-10-01/02` 仍为 `not-collected / not-started`；不得把 catalog 的 `covered` 写成实现或验收。
6. **许可 fail-closed**：条件 blocked-license 子项在 Legal/Register 书面结论前只允许稳定错误、零 native op、零写、负例；不得产品接线、不得计入 conformance/baseline v1。
7. **任务口径**：WBS/P-15 只有组级共享任务（N/B/C），没有逐 interface 专属细任务；本卷 9 项均标 **NO-FINE-TASK**（专属），并登记开放决策。详见 §0.4。
8. **B-C4 / N 任务边界**：B-C4 的 **B-126..B-129** 对应本卷 F2；**B-130（钣金）/B-131（框架）/B-132（MBD）不属于本卷 F2**，不得混入。N-133（钣金 unfold/flat pattern，HLC）与 N-134（Imprint/emboss）不用于本卷 9 项，不得混入。
9. **单一写管道**：任何未来实现只能走 FeatureOp / ordered evaluator / `BriefcaseTxns` / 标准事件；禁止第二套建模 API、自管 undo、客户端伪造身份或应用层近似实现未授权内核能力。

### 0.2 索引

> 卷内序号 `F2-A-01..F2-A-09` 按顺序对应目录 `F2-01..F2-09`；`F2-10..F2-18` 不在本卷。

| # | interfaceId | 名称 | 子类 | target DTO | kernel | backend | UI | 许可门 | 专属细任务 | 章节 |
|---|---|---|---|---|---|---|---|---|---|---|
| F2-A-01 | `PartStudio/boundary_surface` | 边界曲面 (Boundary Surface) | 曲面 | `BoundarySurfaceTarget` | N-C2 / N-132（+N-109） | B-126 | C-046 | LICENSE-CHECK（Advanced Covering 条件） | NO-FINE-TASK | §1 |
| F2-A-02 | `PartStudio/fill` | 填充曲面 (Fill) | 曲面 | `FillTarget` | N-C2 / N-109 + N-132 | B-126 | C-046 | 条件 BLOCKED-LICENSE（Advanced Covering） | NO-FINE-TASK | §2 |
| F2-A-03 | `PartStudio/offset_surface` | 偏移曲面 (Offset Surface) | 曲面 | `OffsetSurfaceTarget` | N-C3 / N-115 + N-C2 / N-132 | B-127 | C-046 | 条件 BLOCKED-LICENSE（SPAoff/offset） | NO-FINE-TASK | §3 |
| F2-A-04 | `PartStudio/constrained_surface` | 约束曲面 (Constrained Surface) | 曲面 | `ConstrainedSurfaceTarget` | N-C2 / N-132 + N-C4 / N-135 | B-127 | C-046 | LICENSE-CHECK（Polyhedral 新增暴露） | NO-FINE-TASK | §4 |
| F2-A-05 | `PartStudio/ruled_surface` | 直纹面 (Ruled Surface) | 曲面 | `RuledSurfaceTarget` | N-C2 / N-132 | B-127 | C-046 | LICENSE-CHECK（N-132 ruled） | NO-FINE-TASK | §5 |
| F2-A-06 | `PartStudio/mutual_trim` | 互剪 (Mutual Trim) | 曲面 | `MutualTrimTarget` | N-C2 / N-103 + N-132 | B-127 | C-046 | LICENSE-CHECK（N-132 trim；N-103 USE） | NO-FINE-TASK | §6 |
| F2-A-07 | `PartStudio/curve_pattern` | 曲线阵列 (Curve Pattern) | 曲线 | `CurvePatternTarget` | N-C4 / N-131 | B-129 | C-046 | 条件 BLOCKED-LICENSE（SPAcs） | NO-FINE-TASK | §7 |
| F2-A-08 | `PartStudio/3d_fit_spline` | 3D 拟合样条 (3D Fit Spline) | 曲线 | `FitSpline3DTarget` | N-C4 / N-130 | B-128 | C-046 | 条件 BLOCKED-LICENSE（SPAcs） | NO-FINE-TASK | §8 |
| F2-A-09 | `PartStudio/bridging_curve` | 桥接曲线 (Bridging Curve) | 曲线 | `BridgingCurveTarget` | N-C4 / N-130 | B-128 | C-046 | 条件 BLOCKED-LICENSE（SPAcs） | NO-FINE-TASK | §9 |

### 0.3 许可计数与分布（许可行数）

> 口径来自 `AIRR-CATALOG-SURFACE-SHEET-2026-12-12.md` §1.6 与 P-02 §3.2；**行数按 interface 计**，机制可叠加，机制计数不可相加为条目数。

| 许可分类 | 行数 | 条目 |
|---|---:|---|
| 严格 BLOCKED-LICENSE（整行 LICENSE-GAP） | 0 | — |
| 条件 BLOCKED-LICENSE（含未授权路径/子项） | 5 | F2-A-02 `fill`、F2-A-03 `offset_surface`、F2-A-07 `curve_pattern`、F2-A-08 `3d_fit_spline`、F2-A-09 `bridging_curve` |
| LICENSE-CHECK 主路径 | 4 | F2-A-01 `boundary_surface`、F2-A-04 `constrained_surface`、F2-A-05 `ruled_surface`、F2-A-06 `mutual_trim` |
| 其中含条件 blocked 子项（不额外加行） | (1) | F2-A-01 `boundary_surface`（若走 N-109 Advanced Covering） |
| EXCLUDED（D13） | 0 | — |
| **合计** | **9** | 全部 9 项 |

| 许可机制 | 涉及条目 | 处置 |
|---|---|---|
| Advanced Covering（`SPAcov` 高级子项） | F2-A-01（条件子项）、F2-A-02（主路径含该子项） | LICENSE-GAP / blocked-license；仅 fail-closed/负例 |
| Basic cover/fill（`SPAcov` 基本路径） | F2-A-01、F2-A-02 | LICENSE-CHECK；Register 关闭前不计 conformance |
| SPAoff / offset 路径 | F2-A-03 | LICENSE-CHECK；未查清部分 conditional blocked；P-02 与旧 replan 表存在口径冲突，按保守 blocked 处理 |
| SPAcs 曲线/曲面路径 | F2-A-07、F2-A-08、F2-A-09 | LICENSE-CHECK；未授权路径 blocked-license；不得接线 |
| N-135 Polyhedral 新增暴露 | F2-A-04 | LICENSE-CHECK；名称映射/运行时待 L-03/L-05 |
| N-132 曲面路径 | F2-A-01、F2-A-03、F2-A-04、F2-A-05、F2-A-06 | LICENSE-CHECK；Register 关闭前不计 conformance |
| N-130/N-131 曲线路径 | F2-A-07、F2-A-08、F2-A-09 | LICENSE-CHECK（SPAcs 路径 blocked） |
| N-103 intersection/trim | F2-A-06 | USE；不等于 Legal 已确认 |
| N-115 offset body/faces/edges | F2-A-03 | LICENSE-CHECK（`SPAoff` 部分未授权） |

**许可结论（本卷）**：严格 blocked **0 行**；条件 blocked **5 行**；LICENSE-CHECK 主路径 **4 行**（其中 1 行含条件 blocked 子项）；合计 **9 行**。在不清楚子项前，不得把任何一行写成 `supported`/`full`/`已实现`，不得把 blocked 子项计入 conformance 或 baseline v1。

### 0.4 任务覆盖与 NO-FINE-TASK 计数

**NO-FINE-TASK 定义（本卷唯一口径）**：WBS 附录 B / P-15 任务表中，**没有以该 interface 为唯一或独立对象的专属细任务 ID**；只有组级共享任务覆盖。标 `NO-FINE-TASK` **不等于**无工作、无依赖、无 Owner 或无证据目标；它表示：不得声称存在逐 interface 专属任务，不得自行发明 N/B/C 新 ID；需在开工前由 Owner 决定是否拆分专属任务、如何验收逐项证据。若拆分，必须先更新 WBS/P-15，再回到本卷补映射。

| 条目 | 组级共享覆盖（N / B / C） | 逐 interface 专属细任务 | Solver 专属 | AI 专属 |
|---|---|---|---|---|
| F2-A-01 boundary_surface | N-132（N2）/ B-126（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-02 fill | N-109 + N-132（N2）/ B-126（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-03 offset_surface | N-115（N3）+ N-132（N2）/ B-127（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-04 constrained_surface | N-132（N2）+ N-135（N3）/ B-127（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-05 ruled_surface | N-132（N2）/ B-127（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-06 mutual_trim | N-103 + N-132（N2）/ B-127（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-07 curve_pattern | N-131（N3）/ B-129（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-08 3d_fit_spline | N-130（N3）/ B-128（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |
| F2-A-09 bridging_curve | N-130（N3）/ B-128（B3）/ C-046（C4） | **NO-FINE-TASK** | NO-FINE-TASK（不适用） | NO-FINE-TASK |

**计数**：专属细任务 **0/9** → **NO-FINE-TASK 9**；组级共享覆盖 **9/9**；Solver 专属 **0/9** → **NO-FINE-TASK 9**；AI 专属 **0/9** → **NO-FINE-TASK 9**。这三个 9 是不同维度，不得合并成“27 个任务”。若按“是否有任何组级任务覆盖”计，则 **0 项无任务**；本卷的 NO-FINE-TASK 9 专指“无逐 interface 专属细任务”，两者不矛盾。

### 0.5 证据与状态口径

| 项 | 本卷口径 |
|---|---|
| 当前状态 | 9/9 **Draft / Proposed / catalog-only**；未实现、未测试、无证据、未批准 |
| registry evidenceStatus | 9/9 `doc-explicit`（规格有文字，不等于 live/实现证据） |
| defaultsEvidence | 9/9 未给出权威默认；需 live UI capture 后才能推进 `paramsVersion`（ruled_surface 的 Show ruled lines 例外：1..100、默认 40 有文字） |
| W0-B live | `F-10-01`（Surface 7）与 `F-10-02`（Curve 11）均 `not-collected / not-started` |
| 旧 F-10 AIRR | `AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md` 为 Draft/Pending，不是本卷批准依据 |
| 能力账本 | `ui.surfaces`、`ui.curves`、`ui.curvePattern` 均 `gated`；`full=0` 不变 |
| 代码事实 | shared SPI 明确 unsupported；`LubanFeatureType` 无类型；无 DTO/manifest/工具；这些是**状态基线**，不是 feature 证据 |
| 证据等级 | 按 P-12 E0–E4；本卷目标最低 E1（native op/契约）+ E2（后端隔离真栈）+ E3（UI 真栈），E2/E3 由 Q1 或独立 runner 执行并签收 |

### 0.6 共用基线与不变量（9 项均适用）

1. **单一写管道**：参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；直改只走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；AI 复用同一 `toolId`/事务/审计。不得新建第二套曲面/曲线建模 API。
2. **params 事实源**：特征参数是事实；几何/显示是求值产物；不另存“native geometry stream”作为第二事实源。
3. **单一有序执行**：`historyPosition` 为唯一执行序；DAG 只做依赖/cycle/dirty/失效校验；不另起一套求值。多输出 evaluator 当前未实现（P-04）。
4. **预览=提交**：preview/commit 同代码路径；只有提交持久化；预览不得写 BIS/params/历史。
5. **失败零写**：无半成功、无部分持久化；错误可见、事务回滚、幂等可重试；不得假成功 no-op。
6. **读面不写**：`getFeatureTree` / `getHistoryTree` 不得触发 rebuild/写事务；读 API 不是实现证据。
7. **服务端身份**：actor/groupId/幂等键由服务端绑定；不信任客户端伪造。
8. **可撤销**：每次提交在 `BriefcaseTxns` 内；undo/redo 覆盖整组；冷重建按序重放；失败 fail-closed。
9. **标准事件**：`onCommitted` / `onModelGeometryChanged` 是唯一提交/几何变更信号；不得自定义事件替代。
10. **渲染边界**：曲面/曲线显示与等参线/偏差显示只走 iTwin WebGL；不得引入第二渲染平台；PBR/DanQing/离线渲染另立 ADR。
11. **许可 fail-closed**：未授权能力在 native/服务入口返回稳定 `blocked-license`/`blocked-kernel` 错误、零 native op、零写；不得应用层近似、不得静默回退。
12. **HITL**：AI/Agent 或破坏性操作必须预览→确认→提交并审计；blocked-license 路径永不暴露给 AI/UI。
13. **P0 红线**：iTwin/BIS 唯一底座、源码唯一事实源、参考优先、先论证后编码、单一建模/编辑管道、契约唯一、内核/求解器冻结、可撤销或 HITL。

### 0.7 依据（必读/引用）

- `docs/architecture/AIRR-TEMPLATE.md`
- `docs/architecture/AIRR-CATALOG-SURFACE-SHEET-2026-12-12.md`（F2-01..F2-09 行）
- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`（F2 18 行；covered 只是计划覆盖）
- `docs/parity/part-studio-interface-registry.json`（registryVersion 0.1.0；126 行；9 行 F2 字段/DTO/contractHash）
- `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md`（N-C2/N-C3/N-C4；N-109/N-130..135；License/Disposition）
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`（FeatureOp/ordered evaluator/多输出/undo/失败零写）
- `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md`（C-C4/C-046；E3 真栈）
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`（E0–E4；Q1 独立执行/签收；证据 schema）
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`（B-126..B-129/C-046 槽位；B-130..B-132 不属本卷）
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（附录 A/B：N-109/N-130..135、B-126..132、C-046）
- `docs/parity/ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`（F-10-01/02 not-collected）
- `docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md`（旧 Draft；仅参考，不是批准）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 与 `docs/architecture/CONTRACT-CHANGE-BOARD.md`（1.92 状态冲突）
- `docs/parity/STATUS-DEFINITIONS.md`（`blocked-license`/`gated`/`partial` 语义）

### 0.8 术语

| 术语 | 本卷含义 |
|---|---|
| **Draft / Proposed** | 仅文档提案；无批准、无实现、无证据 |
| **catalog-only** | 只有目录/字段/映射；无 detailed 实现或验收 |
| **blocked-license** | 所需能力超出 ACIS Modeler+Polyhedra 授权记录或无书面许可；只允许 fail-closed/负例 |
| **LICENSE-CHECK** | 模块/路径可能有部分授权或分类冲突；书面结论/Register 关闭前不计 conformance |
| **LICENSE-GAP** | 未授权或未确认；一律 blocked-license，不得产品接线 |
| **NO-FINE-TASK** | 无逐 interface 专属细任务 ID；只有组级共享任务覆盖；见 §0.4 |
| **E0–E4** | P-12 证据等级；E2/E3 由 Q1 独立执行/签收；jsdom/StandaloneDb 不能替代 |
| **ports** | 输出端口/`OutputRef`/`OutputRevision`；本卷 9 项均为 `[]` |
| **paramsVersion / definitionVersion** | 均 `0`；默认/枚举/单位尚未被 live UI 证据冻结 |

### 0.9 本卷明确不覆盖

- **F1 实体特征**：Thicken、Enclose、Move Boundary、Plane、Helix、Rib、Face Blend、External Thread、Pattern/Mirror/Boolean/Split/Transform 等不是本卷对象；`PartStudio/move_boundary` 属 F1，虽然旧 F-10 AIRR 曾把它算入 “Surface 7”，本卷按 registry/C0 不纳入。
- **F3 钣金/框架/Flex PCB**：`PartStudio/sheet_metal_*`、`PartStudio/frame*`、`PartStudio/gusset`、`PartStudio/end_cap`、`PartStudio/cut_list`、`PartStudio/flex_pcb_model` 等不在本卷；**B-130/B-131/B-132、N-133 不属本卷 F2**。
- **F2 其余 9 项**：`composite_curve`、`edit_curve`、`intersection_curve`、`isocline`、`isoparametric_curve`、`offset_curve`、`projected_curve`、`routing_curve`、`trim_curve` 不在本卷；本卷只做 F2-A 子集。
- **求解器/AI 实现**：无 SolverCore 建模求解；无 MCP/Harness 实现；无 AI 工具 schema；不把通用 B-C7/C-C5 写成 feature 实现。
- **发布/迁移/回填**：无 release、无 schema 迁移、无回填、无默认启用。

---

## 1. F2-A-01 `PartStudio/boundary_surface` — 边界曲面 (Boundary Surface)

### 1.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared `GS_FEATURE_SPI_UNSUPPORTED_INTERFACES` 明确列为 unsupported（`gs-feature/unsupported-feature` / `no-executable-feature-type`）；`LubanFeatureType` 无此类型；无 DTO/manifest/UI 工具。范围为“由 U/V 边界轮廓创建或添加曲面；每个轮廓可选边界条件与 Magnitude；支持 isocurves 与 Merge”。族：F2 曲面（非 F1 实体、非 F3 钣金/框架）。 |
| **参考/验收** | Onshape Help §3.11.1；registry `acceptance` 摘要见 §1.2；`evidenceStatus=doc-explicit`；`defaultsEvidence` 无权威默认，需 live capture；W0-B `F-10-01` 为 not-collected/not-started；旧 F-10 AIRR 为 Draft，不是批准。目标证据级 E1+E2+E3（Q1 独立签收）。 |
| **参数/DTO** | target DTO `BoundarySurfaceTarget`（registry 目标名；shared 无此类型）；`paramsVersion=0`、`definitionVersion=0`；字段明细见 §1.3；默认/枚举/单位未冻结。 |
| **契约** | C-C1 唯一跨仓契约；registry `contractHash=sha256:fb0fd9bca6aefb5abaf92b320c76c2c3723646921beaff8639c9d0988d1e2ca6`（registry 行哈希，不是冻结/批准）；`ports=[]`；无 shared DTO/FeatureType/manifest；1.92 状态冲突未统一，保守视为未冻结；新 DTO/schema/RPC 需 ADR/CCB。 |
| **kernel** | N-C2：**N-132**（boundary 主路径，LICENSE-CHECK）；**N-109**（basic cover/fill 候选，LICENSE-CHECK；Advanced Covering 子项 LICENSE-GAP/blocked-license）；门 N-010/011/012（许可另走 X-005）。无 PSBRep op 注册；39 op baseline；新 op 需 ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-126** Surface boundary/fill；依赖 B-011/012/N-109/N-132；无实现；目标 E2。B-130..B-132 不适用。 |
| **UI** | C-C4：**C-046** 曲面/曲线 UI；能力账本 `ui.surfaces` 为 `gated`；无工具；目标 E3；jsdom 不算。 |
| **solver** | 不适用；C-C0 solver 列为 `—`；无 NS-001..012 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | interfaceId 唯一；无 `FeatureInstanceId`/`OutputRef`/`OutputRevision`；`ports=[]`；无 history row/typed row；输出曲面身份、Merge 后身份、源 profile 保留均为开放决策；1.92 typed rows 仅 sketch/default off，不覆盖本项。 |
| **事务/undo** | 必须走 FeatureOp + `BriefcaseTxns`/`saveChanges`；preview=commit 同路径；整组 undo/redo；失败零写；幂等；标准事件。未实现、无 undo 证据。 |
| **权限/审计** | 沿用 §0.6；ACL/租户/文档权限、写租约、服务端 actor/groupId/幂等、OpLog/audit；blocked-license 路径 fail-closed 并审计；AI 不得绕过 HITL。本项无额外权限模型。 |
| **测试证据** | 目标：E1 ctest/op conformance + E2 隔离真栈 + E3 UI；正例 oracle：面积/bbox/G0/G1/G2 连续性/isocurve 数（容差待批）；负例：U/V 缺失、轮廓无效、条件与几何不匹配、Advanced Covering blocked fail-closed；当前：0 执行、0 证据；代码事实仅为 SPI unsupported 等状态基线。 |
| **AI/HITL** | 无逐 feature AI schema；通用 B-C7/C-C5 不构成本项工具；**NO-FINE-TASK（AI 专属）**；未来若暴露，复用 FeatureOp/`toolId`，HITL 预览→确认→提交；blocked-license 永不暴露。 |
| **许可/Disposition** | **LICENSE-CHECK（主路径）**：N-132 boundary 为 CHECK；N-109 basic cover/fill 为 CHECK。若实现使用 N-109 **Advanced Covering** 子项，则该子项为 **LICENSE-GAP / blocked-license**，只允许稳定错误、零 native op、零写、负例；不得产品接线、不得计入 conformance/baseline v1。非整行严格 blocked（严格 blocked=0）。 |
| **版本/default off** | `paramsVersion=0`/`definitionVersion=0`；无 FeatureType/manifest/flag；按“缺席”即 default off；v1 产品默认写路径不变；无 release；未来推进 `paramsVersion` 需 live capture + CCB；shared 1.92 状态冲突未统一。 |
| **回滚** | 未实现→无数据可回滚。未来：disable FeatureType/default-off；保留旧 params 可读；不 downgrade/不 backfill；native op 走 capability gate；无 release。 |
| **任务/归属（NO-FINE-TASK）** | 组级覆盖：N-132（N2）、B-126（B3）、C-046（C4）。逐 interface 专属细任务：**NO-FINE-TASK**（0/9）；WBS/P-15 未定义专属 ID；不得自行发明；见 OD-BND-06。 |
| **开放决策** | 见 §1.4。 |

### 1.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.1（Boundary Surface） |
| 正常验收 | U/V 各一条 None；Normal/Tangent to profile；Match tangent/curvature + Faces；Normal/Tangent direction + Magnitude |
| 边界验收 | 多 U/V 轮廓；Show isocurves；Merge |
| 失败验收 | U/V 缺失；轮廓无效；条件与几何不匹配 |
| 证据状态 | registry `doc-explicit`；live UI 未采集（W0-B F-10-01 not-collected）；无本项 E1/E2/E3 |
| 目标证据 | E1（native op/契约）+ E2（后端隔离真栈）+ E3（UI 真栈）；Q1 独立执行/签收；不接受 jsdom/StandaloneDb 替代 |

### 1.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `operation` | list / enum | 创建或添加曲面；枚举值/默认未冻结 |
| `uProfiles` | selection / array | min 1，ordered；U 向轮廓 |
| `uProfiles[].condition.kind` | list / enum | 边界条件类型；枚举未冻结 |
| `uProfiles[].condition.magnitude` | keyboard / quantity | unit `number`；Magnitude |
| `uProfiles[].condition.faces` | selection / array | 条件引用面 |
| `vProfiles` | selection / array | min 1，ordered；V 向轮廓 |
| `vProfiles[].condition.kind` | list / enum | 同上 |
| `vProfiles[].condition.magnitude` | keyboard / quantity | 同上 |
| `vProfiles[].condition.faces` | selection / array | 同上 |
| `showIsocurves.count` | keyboard / number | min 1；显示等参线数量 |
| `mergeScope` | selection / array | Merge 范围；语义未冻结 |

- **Target DTO**：`BoundarySurfaceTarget`（registry 名；shared 无此类型）。
- **版本**：`paramsVersion=0`、`definitionVersion=0`；无 manifest freeze。
- **默认值**：registry 明示“未给权威默认，需 live UI capture”；本卷不猜默认。

### 1.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-BND-01 | U/V 条件枚举（None/Tangent/Curvature/Normal + Magnitude/Faces）与默认，需 live UI 采集 | paramsVersion 推进前置 |
| OD-BND-02 | `operation`（创建/添加）与 Merge 语义；输出曲面身份、源 profile 保留 | 身份/ports |
| OD-BND-03 | 是否复用 N-109 Advanced Covering；若复用则子项 blocked-license，仅 fail-closed | Legal/Register |
| OD-BND-04 | `showIsocurves.count` 是显示态还是持久参数；性能预算 | UI/性能 |
| OD-BND-05 | 稳定错误码与零写判据（U/V 缺失、轮廓无效、条件不匹配） | 后端/证据 |
| OD-BND-06 | 是否拆分逐 interface 专属 N/B/C 细任务（当前 NO-FINE-TASK） | WBS/P-15 Owner |
| OD-BND-07 | 新 DTO/schema/manifest/RPC 的 ADR/CCB 与配对发布 | 契约治理 |

### 1.5 本项不宣称

不宣称已批准、已实现、已支持、已冻结、有证据或可发布；不改变 Gate/Stage/Release；不把 catalog `covered` 写成能力 `full`。

---

## 2. F2-A-02 `PartStudio/fill` — 填充曲面 (Fill)

### 2.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI 明确 unsupported（`gs-feature/unsupported-feature`）；`LubanFeatureType` 无此类型；无 DTO/manifest/UI 工具。范围为“用闭合边界链填充曲面；可用点/曲线引导，控制 Position/Tangency/Curvature 连续性”。族：F2 曲面（非 F1 Thicken/Enclose，非 F3 钣金）。 |
| **参考/验收** | Onshape Help §3.11.2；验收见 §2.2；`doc-explicit`；默认未冻结；W0-B F-10-01 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `FillTarget`；paramsVersion 0 / definitionVersion 0；字段见 §2.3。 |
| **契约** | C-C1；contractHash `sha256:d6d675170a5310668e1dade4856a7fac87d0505cc848279ab9e32ee0c2a687f4`（registry 行哈希，不是冻结）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C2：**N-109**（cover/fill；basic LICENSE-CHECK，Advanced Covering LICENSE-GAP/blocked-license）+ **N-132**；门 N-010/011/012/X-005；无 op 注册；39 op baseline；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-126** Surface boundary/fill；依赖 B-011/012/N-109/N-132；无实现；目标 E2。B-130..B-132 不适用。 |
| **UI** | C-C4：**C-046**；`ui.surfaces` gated；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；无 history row；输出曲面/相邻面 Merge 身份、源边界保留开放；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；license-blocked 路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：面积/bbox/G0/G1/G2 连续性/guide 偏差；负例：边界不闭合、guide 不接触（Precise）、连续性与几何不匹配、Advanced Covering blocked fail-closed；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL；blocked 永不暴露。 |
| **许可/Disposition** | **条件 BLOCKED-LICENSE**：N-109 的 **Advanced Covering** 子项为 LICENSE-GAP（blocked-license）；basic cover/fill 为 LICENSE-CHECK。Legal/Register 关闭前，Advanced Covering 子项只允许稳定 blocked-license、零 native op、零写、负例；不得产品接线、不得计入 conformance/baseline v1。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留 params 可读；不 downgrade/backfill；native op capability gate。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-109 + N-132（N2）、B-126（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-FILL-07。 |
| **开放决策** | 见 §2.4。 |

### 2.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.2（Fill） |
| 正常验收 | 闭合边界 Position；Tangency/Curvature；Guide 点；Guide 曲线 Sampled/Precise |
| 边界验收 | 多段边界；Adjacent faces；Show isocurves |
| 失败验收 | 边界不闭合；Guide 不与边界接触（Precise）；连续性条件与几何不匹配 |
| 证据状态 | `doc-explicit`；W0-B F-10-01 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 2.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `operation` | list / enum | 创建/添加；枚举未冻结 |
| `boundary` | selection / array | min 1，ordered；闭合边界链 |
| `continuity` | list / array | min 1；每边连续性 |
| `continuity[].kind` | list / enum | Position/Tangency/Curvature 等；枚举未冻结 |
| `continuity[].adjacentFaces` | selection / array | 相邻面引用 |
| `guides` | list / array | 引导点/曲线 |
| `guides[].kind` | list / enum | 点或曲线；枚举未冻结 |
| `guides[].point` | selection / reference | Guide 点 |
| `guides[].curve` | selection / reference | Guide 曲线 |
| `guides[].method` | list / enum | Sampled/Precise |
| `guides[].sampleSize` | keyboard / number | min 1；采样数量 |
| `showIsocurves.count` | keyboard / number | min 1 |

- **Target DTO**：`FillTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；无 manifest。
- **默认值**：未给权威默认；需 live capture。

### 2.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-FILL-01 | 每边 Position/Tangency/Curvature 默认与容差；枚举/单位 | live capture |
| OD-FILL-02 | Guide Sampled/Precise 判定与 `sampleSize` 语义 | live capture |
| OD-FILL-03 | Advanced Covering 许可；未授权子项 fail-closed | Legal/Register |
| OD-FILL-04 | 边界不闭合/guide 不接触的稳定错误码与零写 | 后端/证据 |
| OD-FILL-05 | Adjacent faces/Add-to-body/Merge 输出身份 | 身份/ports |
| OD-FILL-06 | Show isocurves 显示态 vs 持久参数 | UI/性能 |
| OD-FILL-07 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |
| OD-FILL-08 | DTO/schema/manifest/RPC 的 ADR/CCB | 契约治理 |

### 2.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；Advanced Covering 未授权前不得产品接线；Gate 不变。

---

## 3. F2-A-03 `PartStudio/offset_surface` — 偏移曲面 (Offset Surface)

### 3.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI unsupported；无 FeatureType/DTO/manifest/UI 工具。范围为“对现有面、曲面或草图区域做偏移生成新曲面；距离 0 表示原位复制；支持反向”。族：F2 曲面（非 F1 Thicken/Move Boundary，非 F3 钣金）。 |
| **参考/验收** | Onshape Help §3.11.3；验收见 §3.2；`doc-explicit`；默认未冻结；W0-B F-10-01 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `OffsetSurfaceTarget`；paramsVersion 0 / definitionVersion 0；字段见 §3.3。 |
| **契约** | C-C1；contractHash `sha256:29ed696e9fdbcf4771e2c35e452542303beb7c47dfddfb2fba254e3dd1ab7e2b`（registry 行哈希）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C3：**N-115**（offset body/faces/edges，LICENSE-CHECK，`SPAoff` 部分未授权）；N-C2：**N-132**（offset 子项，LICENSE-CHECK）；门 N-010/011/012/X-005；无 op 注册；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-127** Surface offset/ruled/trim/constrained；WBS 依赖 B-011/012/N-132；offset 内核另依赖 N-115（N-C3）；无实现；目标 E2。B-130..132 不适用。 |
| **UI** | C-C4：**C-046**；`ui.surfaces` gated；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；距离 0 复制是否生成新曲面身份、源面保留、多面偏移输出数均为开放决策；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；未授权 offset 路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：单面/多面/曲面/草图区域偏移、距离 0 复制、反向；oracle：偏移距离误差/bbox/面积（容差待批）；负例：无有效面、距离非法、SPAoff 未授权 fail-closed；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL。 |
| **许可/Disposition** | **条件 BLOCKED-LICENSE**：N-115（offset body/faces/edges）与 N-132 的 offset/`SPAoff` 路径为 LICENSE-CHECK；其中未授权或未查清部分为 blocked-license。未查清路径不得产品接线、不得计入 conformance；其余路径按 LICENSE-CHECK。注意：P-02 §2 将 `SPAoff` 部分列为未授权、P-02 §3.5 标 N-115 LICENSE-CHECK，旧 replan 模块表把 `ofst` 写 USE；口径冲突未统一，本卷按**保守 blocked**处理。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留旧 params；不 downgrade/backfill；native op capability gate。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-115（N3）+ N-132（N2）、B-127（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-OFF-06。 |
| **开放决策** | 见 §3.4。 |

### 3.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.3（Offset Surface） |
| 正常验收 | 单面偏移；多面偏移；曲面/草图区域；距离 0 复制 |
| 边界验收 | Opposite direction；距离 0 合法 |
| 失败验收 | 无有效面/曲面；距离非法 |
| 证据状态 | `doc-explicit`；W0-B F-10-01 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 3.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `entities` | selection / array | min 1；面/曲面/草图区域 |
| `distance` | keyboard / quantity | unit `length`；0 表示原位复制；非法值待定义 |
| `oppositeDirection` | toggle / boolean | 反向 |

- **Target DTO**：`OffsetSurfaceTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；无 manifest。
- **默认值**：未给权威默认；需 live capture；距离 0 的合法性来自 registry 验收文字，不等于默认。

### 3.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-OFF-01 | `SPAoff` 授权范围与未授权路径 fail-closed；P-02/旧 replan/目录口径冲突裁决 | Legal/Register |
| OD-OFF-02 | 距离 0 复制是否生成新曲面身份；源面保留 | 身份/ports |
| OD-OFF-03 | 多面/草图区域偏移生成一张还是多张曲面；Merge 语义 | 内核/后端 |
| OD-OFF-04 | 反向、退化、自交/偏移失败的稳定错误码与零写 | 后端/证据 |
| OD-OFF-05 | 输出 DTO/输出端口/下游引用 | 契约/身份 |
| OD-OFF-06 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |
| OD-OFF-07 | DTO/schema/manifest/RPC 的 ADR/CCB | 契约治理 |

### 3.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；SPAoff 未授权/未查清路径不得产品接线；Gate 不变。

---

## 4. F2-A-04 `PartStudio/constrained_surface` — 约束曲面 (Constrained Surface)

### 4.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI unsupported；无 FeatureType/DTO/manifest/UI 工具。范围为“用点或网格数据在给定容差内创建曲面；可显示偏差并选择优化性能/光滑度”。族：F2 曲面（非 F1，非 F3）。 |
| **参考/验收** | Onshape Help §3.11.4；验收见 §4.2；`doc-explicit`；默认未冻结；W0-B F-10-01 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `ConstrainedSurfaceTarget`；paramsVersion 0 / definitionVersion 0；变体 `points; mesh`；字段见 §4.3。 |
| **契约** | C-C1；contractHash `sha256:61d77e44ddbd34c912af03537ce398e148c2f5898ddfdc1e89e487444683cce9`（registry 行哈希）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C2：**N-132**（constrained 路径，LICENSE-CHECK）；N-C4：**N-135**（Polyhedral 网格路径，LICENSE-CHECK；既有 Polyhedra 行为 USE，新增暴露待名称映射/运行时 L-03/L-05）；门 N-010/011/012/X-005；无 op 注册；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-127** Surface offset/ruled/trim/constrained；WBS 依赖 B-011/012/N-132；constrained 内核另依赖 N-135（N-C4）；无实现；目标 E2。B-130..132 不适用。 |
| **UI** | C-C4：**C-046**；`ui.surfaces` gated；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；点/网格输入不产生源实体消费；输出曲面身份、偏差显示是否持久为开放决策；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；点云/网格资产按文档/租户权限处理；license-blocked 路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：点曲面+法向、网格曲面、容差、优化模式；oracle：最大偏差/容差/bbox；负例：点不足、网格无效、容差非法、N-135 未确认暴露 fail-closed；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL；点云/网格输入需权限与 HITL。 |
| **许可/Disposition** | **LICENSE-CHECK**：N-132 constrained 路径 + **N-135 Polyhedral 新增暴露**（名称映射/运行时待确认，L-03/L-05）。Register/书面结论关闭前不计 conformance；未授权路径 fail-closed。非 blocked 整行。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留旧 params/资产；不 downgrade/backfill；native op capability gate。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-132（N2）+ N-135（N3）、B-127（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-CON-07。 |
| **开放决策** | 见 §4.4。 |

### 4.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.4（Constrained Surface） |
| 正常验收 | 点曲面 + 法向；网格曲面；容差；优化模式 |
| 边界验收 | 点数量必须足够；容差范围未给出—live verification required |
| 失败验收 | 点不足；网格无效；容差非法 |
| 证据状态 | `doc-explicit`；W0-B F-10-01 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 4.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `source.kind` | list / enum | `points` 或 `mesh` |
| `source.points` | selection / array | 条件 `source.kind == points` |
| `source.normal` | selection / reference | 条件 points；法向 |
| `source.flipNormal` | toggle / boolean | 翻转法向 |
| `source.meshes` | selection / array | 条件 `source.kind == mesh` |
| `tolerance` | keyboard / quantity | unit `length`；范围未给出 |
| `optimize` | list / enum | 优化性能/光滑度；枚举未冻结 |

- **Target DTO**：`ConstrainedSurfaceTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；变体 `points; mesh`。
- **默认值**：未给权威默认；需 live capture；容差范围待 live。

### 4.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-CON-01 | 最小点数、容差范围/单位、网格有效性判据 | live capture/内核 |
| OD-CON-02 | N-135 新增暴露的名称映射/运行时（L-03/L-05） | Legal/内核 |
| OD-CON-03 | `optimize` 模式语义（性能 vs 光滑度）与默认 | live capture |
| OD-CON-04 | 偏差显示是 preview-only 还是持久参数 | UI/性能 |
| OD-CON-05 | 点云/网格混合、单位、法向翻转语义 | 内核/后端 |
| OD-CON-06 | 失败零写与稳定错误码（点不足/网格无效/容差非法） | 后端/证据 |
| OD-CON-07 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |
| OD-CON-08 | DTO/schema/manifest/RPC 的 ADR/CCB | 契约治理 |

### 4.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；N-135 新增暴露未确认前不得接线；Gate 不变。

---

## 5. F2-A-05 `PartStudio/ruled_surface` — 直纹面 (Ruled Surface)

### 5.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI unsupported；无 FeatureType/DTO/manifest/UI 工具。范围为“沿边/草图线/曲线生成直纹面；支持 Normal/Tangent/Aligned/Angled 四种类型、vertex overrides、cubic interpolation 与四种 corner”。族：F2 曲面（非 F1，非 F3）。 |
| **参考/验收** | Onshape Help §3.11.5；验收见 §5.2；`doc-explicit`；仅 Show ruled lines 1..100/默认 40 有文字，其余默认未冻结；W0-B F-10-01 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `RuledSurfaceTarget`；paramsVersion 0 / definitionVersion 0；变体 `normal; tangent; alignedWithDirection; angledFromDirection`；字段见 §5.3。 |
| **契约** | C-C1；contractHash `sha256:7f3aae7ccc8df4dafa8bdfe3301868a23d9782e077873003b679a67341406139`（registry 行哈希）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C2：**N-132**（ruled 路径，LICENSE-CHECK）；门 N-010/011/012；无 op 注册；39 op baseline；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-127** Surface offset/ruled/trim/constrained；依赖 B-011/012/N-132；无实现；目标 E2。B-130..132 不适用。 |
| **UI** | C-C4：**C-046**；`ui.surfaces` gated；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；输出曲面身份、与源边/曲线关联、corner/vertex override 的下游引用开放；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；license-blocked 路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：四种类型、Angle/Distance、vertex overrides、cubic interpolation、Show ruled lines、四种 corner；oracle：角度/距离/直纹线数/角连接；负例：无边/曲线、方向无效、距离/角度非法；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL。 |
| **许可/Disposition** | **LICENSE-CHECK**：N-132 ruled 路径。Register/书面结论关闭前不计 conformance；未授权路径 fail-closed。非 blocked 整行。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留旧 params；不 downgrade/backfill；native op capability gate。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-132（N2）、B-127（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-RUL-08。 |
| **开放决策** | 见 §5.4。 |

### 5.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.5（Ruled Surface） |
| 正常验收 | 四种类型；Angle/Distance；Vertex overrides；Cubic interpolation；Show ruled lines；四种 corner |
| 边界验收 | Show ruled lines 1..100，默认 40；corner 类型四选一 |
| 失败验收 | 无边/曲线；方向无效；距离/角度非法 |
| 证据状态 | `doc-explicit`；W0-B F-10-01 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 5.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `edges` | selection / array | min 1；边/草图线/曲线 |
| `type` | list / enum | Normal/Tangent/Aligned with direction/Angled from direction |
| `direction` | selection / reference | 方向引用 |
| `angle` | keyboard / quantity | unit `angle` |
| `distance` | keyboard / quantity | unit `length` |
| `reverseAngle` | toggle / boolean | 反向角度 |
| `reverseDistance` | toggle / boolean | 反向距离 |
| `vertexOverrides` | selection / array | 顶点覆盖 |
| `cubicInterpolation` | toggle / boolean | 三次插值 |
| `showRuledLines.count` | keyboard / number | min 1，max 100，default 40（registry 明示） |
| `cornerType` | list / enum | 四种 corner；枚举未冻结 |

- **Target DTO**：`RuledSurfaceTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；变体 4 种。
- **默认值**：仅 `showRuledLines.count=40` 有文字；其余需 live capture。

### 5.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-RUL-01 | 四种 `type` 枚举与默认；Aligned/Angled 的 direction 语义 | live capture |
| OD-RUL-02 | 四种 `cornerType` 枚举与默认 | live capture |
| OD-RUL-03 | `vertexOverrides` 的字段结构/选择规则/下游身份 | DTO/内核 |
| OD-RUL-04 | `cubicInterpolation` 的可观察语义与失败边界 | 内核/证据 |
| OD-RUL-05 | `showRuledLines.count` 1..100/默认 40 的 live 复核；显示态 vs 持久 | live/UI |
| OD-RUL-06 | 方向无效/互穿的稳定错误码与零写 | 后端/证据 |
| OD-RUL-07 | 输出曲面身份/与源边曲线关联/merge | 身份/ports |
| OD-RUL-08 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |

### 5.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；Gate 不变。

---

## 6. F2-A-06 `PartStudio/mutual_trim` — 互剪 (Mutual Trim)

### 6.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI unsupported；无 FeatureType/DTO/manifest/UI 工具。范围为“通过延伸交线互剪两组相邻曲面；每组可选保留侧；可 Merge 或保留全部裁剪面”。族：F2 曲面（非 F1 Split/Trim，非 F3）。 |
| **参考/验收** | Onshape Help §3.11.6；验收见 §6.2；`doc-explicit`；默认未冻结；W0-B F-10-01 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `MutualTrimTarget`；paramsVersion 0 / definitionVersion 0；字段见 §6.3。 |
| **契约** | C-C1；contractHash `sha256:e73adc4918eda98b6e7ee8f6fa4e0cafec753ce107eba554599873f7972d2896`（registry 行哈希）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C2：**N-103**（intersection/trim，USE）+ **N-132**（trim，LICENSE-CHECK）；门 N-010/011/012；无 op 注册；39 op baseline；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-127** Surface offset/ruled/trim/constrained；依赖 B-011/012/N-132；无实现；目标 E2。B-130..132 不适用。 |
| **UI** | C-C4：**C-046**；`ui.surfaces` gated；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；两组曲面身份、Merge 后身份、保留全部裁剪面时的输出数开放；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；license-blocked 路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：两组互剪、翻转保留侧、Merge/不 Merge；oracle：裁剪面积/bbox/边界连接；负例：曲面不相邻/不相交、组无效；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL。 |
| **许可/Disposition** | N-103（intersection/trim）为 **USE**；N-132（trim）为 **LICENSE-CHECK**。无 blocked 子项；Register 关闭前 N-132 部分不计 conformance；未授权路径 fail-closed。非 blocked 整行。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留旧 params；不 downgrade/backfill；native op capability gate。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-103 + N-132（N2）、B-127（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-MT-07。 |
| **开放决策** | 见 §6.4。 |

### 6.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.6（Mutual Trim） |
| 正常验收 | 两组互剪；翻转保留侧；Merge/不 Merge |
| 边界验收 | 两组均非空；merge 为显式布尔 |
| 失败验收 | 曲面不相邻/不相交；组无效 |
| 证据状态 | `doc-explicit`；W0-B F-10-01 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 6.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `first` | selection / array | min 1；第一组曲面 |
| `second` | selection / array | min 1；第二组曲面 |
| `keepOppositeSide.first` | toggle / boolean | 第一组翻转保留侧 |
| `keepOppositeSide.second` | toggle / boolean | 第二组翻转保留侧 |
| `merge` | toggle / boolean | Merge 开关（显式） |

- **Target DTO**：`MutualTrimTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；无 manifest。
- **默认值**：未给权威默认；需 live capture；merge 为显式布尔。

### 6.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-MT-01 | 两组非空/相邻/相交的前置校验与错误码 | 后端/证据 |
| OD-MT-02 | `keepOppositeSide` 默认与翻转语义 | live capture |
| OD-MT-03 | `merge` 开/关的输出身份、曲面数与下游引用 | 身份/ports |
| OD-MT-04 | 保留全部裁剪面 vs Merge；源曲面保留 | 内核/身份 |
| OD-MT-05 | N-132 trim 许可核查与 Register 关闭前不计 conformance | Legal/内核 |
| OD-MT-06 | 失败零写与稳定错误码 | 后端/证据 |
| OD-MT-07 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |

### 6.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；N-132 trim 未查清前不得计入 conformance；Gate 不变。

---

## 7. F2-A-07 `PartStudio/curve_pattern` — 曲线阵列 (Curve Pattern)

### 7.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI unsupported；无 FeatureType/DTO/manifest/UI 工具。范围为“沿草图曲线/相邻曲线/实体边/线框边按选择顺序复制 Part/Face/Feature；支持多段路径、Skip、Reapply、Merge”。族：F2 曲线（**不是 F1 `PartStudio/pattern` 实体阵列**；非 F3）。 |
| **参考/验收** | Onshape Help §3.11.7；验收见 §7.2；`doc-explicit`；默认未冻结；W0-B F-10-02 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `CurvePatternTarget`；paramsVersion 0 / definitionVersion 0；变体 `part; feature; face`；字段见 §7.3。 |
| **契约** | C-C1；contractHash `sha256:8a5da8760e11605b514e7b0d6d149dc4dd808d7850d49069b222c4514908e36e`（registry 行哈希）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C4：**N-131**（curve pattern 路径，LICENSE-CHECK；SPAcs 未授权路径 blocked-license）；门 N-010/011/012；无 op 注册；39 op baseline；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-129** 曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012/N-131；无实现；目标 E2。B-130..132 不适用。 |
| **UI** | C-C4：**C-046**；能力账本 `ui.curvePattern` 为 `gated`；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；Part/Feature/Face 实例输出身份、Skip 后实例编号、Merge 后身份、多段路径引用均开放；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo（一次撤销整组实例）；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；SPAcs 未授权路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：Part/Feature/Face、多段路径、Skip、Reapply、Merge；oracle：实例数/位置/路径顺序/跳过集合；负例：路径无效/不连续、count<1、SPAcs 未授权 fail-closed；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL。 |
| **许可/Disposition** | **条件 BLOCKED-LICENSE**：N-130/N-131 为 LICENSE-CHECK；**SPAcs 未授权路径为 blocked-license**。未查清路径不得产品接线、不得计入 conformance；其余路径按 LICENSE-CHECK。非整行严格 blocked。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留旧 params；不 downgrade/backfill；native op capability gate；Skip/Reapply 的实例编号不得破坏旧数据。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-131（N3）、B-129（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-CP-08。 |
| **开放决策** | 见 §7.4。 |

### 7.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.7（Curve Pattern） |
| 正常验收 | Part/Feature/Face；多段路径；Skip；Reapply；Merge |
| 边界验收 | count ≥1；路径必须连续且有序 |
| 失败验收 | 路径无效；count <1；路径不连续 |
| 证据状态 | `doc-explicit`；W0-B F-10-02 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 7.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `scope` | list / enum | `part`/`feature`/`face`；枚举未冻结 |
| `entities` | selection / array | min 1，ordered |
| `path` | selection / array | min 1，ordered；草图曲线/相邻曲线/实体边/线框边 |
| `count` | keyboard / number | min 1 |
| `operation` | list / enum | 条件 `scope == part`；枚举未冻结 |
| `skipInstances` | keyboard / array | 跳过实例编号 |
| `reapplyFeatures` | toggle / boolean | 重新应用特征 |
| `mergeScope` | selection / array | Merge 范围 |

- **Target DTO**：`CurvePatternTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；变体 `part; feature; face`。
- **默认值**：未给权威默认；需 live capture。

### 7.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-CP-01 | 路径连续/有序/多段判定；路径引用类型 | 内核/后端 |
| OD-CP-02 | `count ≥1`、`skipInstances`、`reapplyFeatures`、`mergeScope` 语义 | live capture |
| OD-CP-03 | Part/Feature/Face 输出身份/实例编号/端口 | 身份/ports |
| OD-CP-04 | 与 F1 `PartStudio/pattern` 的边界：本项只做曲线路径阵列，不做实体阵列 | 族边界 |
| OD-CP-05 | SPAcs 未授权路径 fail-closed 与 Register 关闭前不计 conformance | Legal/内核 |
| OD-CP-06 | `scope == part` 时 `operation` 枚举（New/Add/Remove/Intersect 等） | DTO/内核 |
| OD-CP-07 | 失败零写与稳定错误码（路径无效/不连续/count<1） | 后端/证据 |
| OD-CP-08 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |

### 7.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；本项不是 F1 实体阵列；SPAcs 未授权路径不得接线；Gate 不变。

---

## 8. F2-A-08 `PartStudio/3d_fit_spline` — 3D 拟合样条 (3D Fit Spline)

### 8.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI unsupported；无 FeatureType/DTO/manifest/UI 工具。范围为“通过顶点或边/曲线序列拟合 3D 样条；可闭合、指定起止方向/曲率匹配、近似简化”。族：F2 曲线（非 F1，非 F3）。 |
| **参考/验收** | Onshape Help §3.11.8；验收见 §8.2；`doc-explicit`；默认未冻结；W0-B F-10-02 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `FitSpline3DTarget`；paramsVersion 0 / definitionVersion 0；变体 `vertices; edges`；字段见 §8.3。 |
| **契约** | C-C1；contractHash `sha256:572a4a35773dfd1452ca15b22ae05ab041697311a0ff776421c176fa5b8c96e1`（registry 行哈希）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C4：**N-130**（3D spline 路径，LICENSE-CHECK；SPAcs 未授权路径 blocked-license）；门 N-010/011/012；无 op 注册；39 op baseline；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-128** 曲线 3D spline/bridging/composite/edit；依赖 B-011/012/N-130；无实现；目标 E2。B-130..132 不适用。 |
| **UI** | C-C4：**C-046**；`ui.curves` gated；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；输出曲线身份、闭合/起止方向/近似后源保留开放；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；SPAcs 未授权路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：顶点序列、边/曲线序列、闭合、起止方向、近似；oracle：端点/闭合/G0/G1/G2 连续性/最大偏差；负例：点不足、序列不连续、近似参数非法、SPAcs 未授权 fail-closed；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL。 |
| **许可/Disposition** | **条件 BLOCKED-LICENSE**：N-130/N-131 为 LICENSE-CHECK；**SPAcs 未授权路径为 blocked-license**。未查清路径不得产品接线、不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留旧 params；不 downgrade/backfill；native op capability gate。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-130（N3）、B-128（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-FIT-08。 |
| **开放决策** | 见 §8.4。 |

### 8.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.8（3D Fit Spline） |
| 正常验收 | 顶点序列；边/曲线序列；闭合；起止方向；近似 |
| 边界验收 | 点/序列数量必须足够；近似参数必须有效 |
| 失败验收 | 点不足；序列不连续；近似参数非法 |
| 证据状态 | `doc-explicit`；W0-B F-10-02 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 8.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `source.kind` | list / enum | `vertices` 或 `edges` |
| `source.points` | selection / array | 条件 vertices；ordered |
| `source.curves` | selection / array | 条件 edges；ordered |
| `closed` | toggle / boolean | 闭合 |
| `startDirection.direction` | selection / reference | 起始方向 |
| `startDirection.magnitude` | keyboard / quantity | unit `number` |
| `startDirection.matchCurvature` | toggle / boolean | 起始曲率匹配 |
| `startDirection.opposite` | toggle / boolean | 起始反向 |
| `endDirection.direction` | selection / reference | 终止方向 |
| `endDirection.magnitude` | keyboard / quantity | unit `number` |
| `endDirection.matchCurvature` | toggle / boolean | 终止曲率匹配 |
| `endDirection.opposite` | toggle / boolean | 终止反向 |
| `approximate.targetDegree` | keyboard / number | min 1 |
| `approximate.maxControlPoints` | keyboard / number | min 1 |
| `approximate.tolerance` | keyboard / quantity | unit `length` |
| `approximate.keepStartDerivative` | toggle / boolean | 保留起始导数 |
| `approximate.keepEndDerivative` | toggle / boolean | 保留终止导数 |
| `approximate.showDeviation` | toggle / boolean | 显示偏差 |

- **Target DTO**：`FitSpline3DTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；变体 `vertices; edges`。
- **默认值**：未给权威默认；需 live capture；近似上界待定。

### 8.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-FIT-01 | 顶点/边序列最小数量；闭合语义 | live capture |
| OD-FIT-02 | 起止方向/Magnitude/曲率匹配/反向的可观察语义 | live capture |
| OD-FIT-03 | `targetDegree`/`maxControlPoints`/`tolerance` 上界与失败判据 | 内核/证据 |
| OD-FIT-04 | `showDeviation` 显示态 vs 持久；偏差 oracle 容差 | UI/证据 |
| OD-FIT-05 | 输出曲线身份/源保留/近似前后关系 | 身份/ports |
| OD-FIT-06 | SPAcs 未授权路径 fail-closed 与 Register 关闭前不计 conformance | Legal/内核 |
| OD-FIT-07 | 序列不连续/点不足的稳定错误码与零写 | 后端/证据 |
| OD-FIT-08 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |

### 8.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；SPAcs 未授权路径不得接线；Gate 不变。

---

## 9. F2-A-09 `PartStudio/bridging_curve` — 桥接曲线 (Bridging Curve)

### 9.1 AIRR 字段

| 字段 | 内容 |
|---|---|
| **状态/范围** | **Draft / Proposed；catalog-only；未批准、未实现、未测试、无证据。** shared SPI unsupported；无 FeatureType/DTO/manifest/UI 工具。范围为“连接任意两点/顶点/Mate connector；可匹配切线/位置/曲率/G3 流；支持 Magnitude/bias 或 Control points”。族：F2 曲线（非 F1，非 F3）。 |
| **参考/验收** | Onshape Help §3.11.9；验收见 §9.2；`doc-explicit`；默认未冻结；W0-B F-10-02 not-collected；目标 E1+E2+E3。 |
| **参数/DTO** | `BridgingCurveTarget`；paramsVersion 0 / definitionVersion 0；变体 `magnitude; controlPoints`；字段见 §9.3。 |
| **契约** | C-C1；contractHash `sha256:bb7343e66feb982bae69d6ac4d2e43b469087a05886fe9c4eb39d142cd9bd636`（registry 行哈希）；ports=[]；无 DTO/FeatureType/manifest；1.92 未冻结；新契约需 ADR/CCB。 |
| **kernel** | N-C4：**N-130**（bridging 路径，LICENSE-CHECK；SPAcs 未授权路径 blocked-license）；门 N-010/011/012；无 op 注册；39 op baseline；新 op ADR/CCB。目标 E1+E2。 |
| **backend** | B-C4：**B-128** 曲线 3D spline/bridging/composite/edit；依赖 B-011/012/N-130；无实现；目标 E2。B-130..132 不适用。 |
| **UI** | C-C4：**C-046**；`ui.curves` gated；无工具；目标 E3。 |
| **solver** | 不适用；无 NS 任务；**NO-FINE-TASK（solver 专属）**。 |
| **身份/历史/ports** | 无 FeatureInstanceId/OutputRef/OutputRevision；ports=[]；输出曲线身份、端点/Mate connector 关联、magnitude/control points 切换后的身份开放；1.92 typed rows 不覆盖。 |
| **事务/undo** | FeatureOp + BriefcaseTxns；preview=commit；整组 undo；失败零写；幂等；标准事件。未实现。 |
| **权限/审计** | 同 §0.6；SPAcs 未授权路径 fail-closed 并审计；AI HITL。 |
| **测试证据** | 目标 E1+E2+E3；正例：四种连续性、Magnitude、Control points、Edit control points；oracle：端点/G0/G1/G2/G3 gap/曲率流；负例：起终点无效、连续性与几何不匹配、SPAcs 未授权 fail-closed；当前 0 证据。 |
| **AI/HITL** | 无逐 feature schema；**NO-FINE-TASK（AI 专属）**；未来复用 FeatureOp/toolId + HITL。 |
| **许可/Disposition** | **条件 BLOCKED-LICENSE**：N-130/N-131 为 LICENSE-CHECK；**SPAcs 未授权路径为 blocked-license**。未查清路径不得产品接线、不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| **版本/default off** | paramsVersion 0/definitionVersion 0；无 FeatureType/manifest/flag；default off by absence；v1 默认不变；无 release；shared 1.92 未冻结。 |
| **回滚** | 未实现→无数据。未来：disable/default-off；保留旧 params；不 downgrade/backfill；native op capability gate。 |
| **任务/归属（NO-FINE-TASK）** | 组级：N-130（N3）、B-128（B3）、C-046（C4）；专属：**NO-FINE-TASK**；见 OD-BRG-08。 |
| **开放决策** | 见 §9.4。 |

### 9.2 参考与验收明细

| 项 | 内容 |
|---|---|
| Onshape 参考 | Help §3.11.9（Bridging Curve） |
| 正常验收 | 四种连续性；Magnitude；Control points；Edit control points |
| 边界验收 | start/end 连续性 ∈ {matchTangent, matchPosition, matchCurvature, matchFlow}；method 二选一 |
| 失败验收 | 起终点无效；连续性条件与几何不匹配 |
| 证据状态 | `doc-explicit`；W0-B F-10-02 not-collected；无本项证据 |
| 目标证据 | E1+E2+E3；Q1 独立签收 |

### 9.3 参数/DTO 明细

| 字段 | 输入/值类型 | 约束/说明 |
|---|---|---|
| `start.point` | selection / reference | 起点/顶点/Mate connector |
| `start.face` | selection / reference | 起点参考面 |
| `start.continuity` | list / enum | matchTangent/matchPosition/matchCurvature/matchFlow |
| `end.point` | selection / reference | 终点/顶点/Mate connector |
| `end.face` | selection / reference | 终点参考面 |
| `end.continuity` | list / enum | 同上 |
| `method.kind` | list / enum | magnitude 或 controlPoints |
| `method.value` | keyboard / quantity | 条件 `method.kind == magnitude`；unit `number` |
| `method.editControlPoints` | toggle / boolean | 条件 `method.kind == controlPoints` |
| `method.magnitude` | keyboard / quantity | unit `number` |
| `method.startCurvatureOffset` | keyboard / quantity | unit `number` |

- **Target DTO**：`BridgingCurveTarget`；shared 无此类型。
- **版本**：paramsVersion 0 / definitionVersion 0；变体 `magnitude; controlPoints`。
- **默认值**：未给权威默认；需 live capture；G0–G3 可达性待定。

### 9.4 开放决策

| ID | 决策 | 依赖/备注 |
|---|---|---|
| OD-BRG-01 | 四种连续性枚举与 G3 flow 可达性判定 | live capture/内核 |
| OD-BRG-02 | Magnitude/bias 默认；`method` magnitude vs controlPoints 切换 | live capture |
| OD-BRG-03 | `startCurvatureOffset` 语义与单位 | 内核/DTO |
| OD-BRG-04 | Control points 编辑、固定层级与下游关联 | UI/身份 |
| OD-BRG-05 | SPAcs 未授权路径 fail-closed 与 Register 关闭前不计 conformance | Legal/内核 |
| OD-BRG-06 | 起终点无效/连续性不可达的稳定错误码与零写 | 后端/证据 |
| OD-BRG-07 | 端点/面/Mate connector 引用与输出曲线身份 | 身份/ports |
| OD-BRG-08 | 是否拆分专属细任务（当前 NO-FINE-TASK） | WBS/P-15 |

### 9.5 本项不宣称

不宣称已批准/已实现/已支持/已冻结/有证据；SPAcs 未授权路径不得接线；Gate 不变。

---

## 10. 卷级开放决策与审批前置

### 10.1 卷级开放决策

| ID | 决策 | Owner/依赖 | 阻塞 |
|---|---|---|---|
| OD-V-01 | **NO-FINE-TASK 处置**：是否为 9 项拆分专属 N/B/C 细任务、指定 Owner/验收人；若不拆，逐项证据如何归属组级任务 | Owner + WBS/P-15 | 开工前 |
| OD-V-02 | **许可结论**：Advanced Covering、SPAoff/offset、SPAcs、N-135 Polyhedral 新增暴露的 Legal/Register 书面结论 | Legal + X-005/N-001 | blocked 路径开工/接线前 |
| OD-V-03 | **参数默认与 live 采集**：9 项 `paramsVersion 0`→1 所需的 live UI 证据（W0-B F-10-01/02）；默认/枚举/单位/禁用条件 | C4 + Q1 | manifest/params 冻结前 |
| OD-V-04 | **DTO/身份/ports**：9 个 `*Target` 是否落地 shared、输出 `OutputRef`/`OutputRevision`、多输出 evaluator 端口 | C1 + B1 + ARB | 契约/实现前 |
| OD-V-05 | **执行器位置与版本**：v1 `LubanFeatureRpcInterface` vs v2 信封/ordered evaluator；feature 在过渡 modeling-server 或目标 geometry-service 的落点 | ARB + B1 | 实现前 |
| OD-V-06 | **shared 1.92 状态冲突**：`CONTRACT-CHANGE-BOARD` Approved default-off 与 `INTERFACE-FREEZE-MATRIX` Proposed/未签不一致；由 CCB/ARB/Owner 统一记录 | CCB/ARB | 任何 1.92 依赖前 |
| OD-V-07 | **UI 门控与账本升级**：`ui.surfaces`/`ui.curves`/`ui.curvePattern` 从 `gated` 升级所需 E3 证据与门控策略 | C4 + Q1 | UI 开工/启用前 |
| OD-V-08 | **AI 暴露**：是否/何时为 9 项定义 MCP/Harness tool schema；HITL 级别；blocked-license 永不暴露 | B-C7 + C-C5 | AI 接入前 |
| OD-V-09 | **错误码/诊断**：9 项稳定错误码、警告、零写判据、可诊断消息 | 后端 + 内核 + 前端 | 实现前 |
| OD-V-10 | **逐项 AIRR 批准顺序**：本卷是合订 Draft；9 项是否逐项评审/批准，还是按曲面/曲线两批批准 | Owner + P-13 | 开工前 |
| OD-V-11 | **F1 互操作**：曲面/曲线作为 F1 的 profile/guide/path/trim 目标时的引用与身份边界 | ARB + C1 | 跨族功能前 |
| OD-V-12 | **性能/规模**：大曲面/点云/网格/多段路径/多实例的预算、取消、LOD/偏差显示 | N + B + C + Q1 | 性能门 |

### 10.2 审批前置（Approval Prerequisites；未关闭前不得开工）

| ID | 前置 | 关联 |
|---|---|---|
| AP-01 | 9 项各自的完整 AIRR + Tool Spec 已评审；本卷不能替代逐项批准 | P-13 |
| AP-02 | Legal/Register 对 Advanced Covering、SPAoff、SPAcs、N-135 的书面结论；blocked 子项 fail-closed 负例计划 | X-005/N-001 |
| AP-03 | W0-B F-10-01/02 live UI 证据采集；默认/枚举/单位/禁用条件可复核 | P-12/Q1 |
| AP-04 | NO-FINE-TASK 处置：专属任务/ Owner/验收人已定，或明确由组级任务验收逐项证据 | OD-V-01 |
| AP-05 | 新增 DTO/schema/native op/manifest/RPC/UI 工具的 ADR/CCB/ARB；shared 1.92 冲突统一 | OD-V-04/05/06 |
| AP-06 | E1/E2/E3 证据计划、隔离栈资源、Q1 独立 runner/签收人 | P-12 |
| AP-07 | default off/feature flag、回滚、无迁移/无回填计划 | §0.6/本卷各项 |
| AP-08 | P0 例外检查：本卷不申请新例外；若实现触发新例外，先登记 `EXCEPTIONS.md` | P0-04/P0-09 |
| AP-09 | 发布门：无 release；未来启用需 shared→backend→web 配对、provenance、`verify-stack` | 发布规则 |

---

## 11. 评审结论（Draft / Proposed）

| 项 | 结论 |
|---|---|
| 复用矩阵完成 | **是（Draft）**：按 registry/P-02/P-04/P-10/P-12/P-15 建立；未替代逐项详细复用矩阵 |
| 跨仓影响明确 | **是（Draft）**：shared/web/viewer/私有 backend/私有 native；editor/itwinjs-core/hub/webhook-agent 预期不改 |
| P0 例外 | **无新增**：许可受限项按 blocked-license/License-check 管，不构成 P0 例外；若实现触发新例外，另登记 |
| ADR | **需要（条件性）**：新 DTO/schema/native op/manifest/RPC/UI 工具/AI schema 时；否则按既有边界 |
| Owner 签字 | **Owner 文档/方向批准（2026-12-12 第二轮）；无正式签字栏** |
| 结论 | **Pending / Draft / Proposed**：不是批准、不是修改后批准、不是拒绝；每项仍需按 P-13 走正式评审 |
| Gate/Stage/Release | **不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release |
| 证据 | **无**：本卷 0 执行、0 证据；W0-B F-10-01/02 仍 not-collected |

### 11.1 本卷不替代

- 不替代 9 篇逐项 AIRR/Tool Spec 的正式批准；
- 不替代 ADR/CCB/ARB 对 DTO/schema/native/RPC/manifest 的决策；
- 不替代 Legal/Register 的许可书面结论；
- 不替代 E1/E2/E3 实际执行与 Q1 签收；
- 不替代发布评审与配对发布记录。

---

## 12. 不宣称

- 不宣称本卷已批准、已实现、已产品启用、已冻结或已有证据。
- 不宣称 9 项中任何一项 `supported`/`full`/`已对齐`/`已验收`；能力账本 `full=0` 不变。
- 不宣称 Advanced Covering、SPAoff、SPAcs、N-135 新增暴露已获授权；blocked-license/License-check 结论以 Legal/Register 为准。
- 不宣称 9 项有逐 interface 专属任务；本卷明确 **NO-FINE-TASK 9**，组级共享任务覆盖不等于逐项任务完成。
- 不宣称 F2 曲面/曲线是 F1 实体特征或 F3 钣金/框架；不把 `PartStudio/move_boundary`、`PartStudio/thicken`、`PartStudio/enclose`、`PartStudio/plane`、`PartStudio/helix` 等 F1 项混入本卷。
- 不宣称 B-130/B-131/B-132、N-133 属于本卷 F2；它们是 F3/MBD/钣金范围，本卷只映射 B-126..B-129。
- 不宣称 shared 1.92 已冻结；状态冲突未统一，保守视为未冻结。
- 不改变 Gate 基线：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5、accepted=0；v1 仍是产品默认写路径。
- 本文只新增文档；未修改产品代码、契约、schema、native、测试、冻结记录；未 commit/push/发布。

---

## 13. 修订记录

- 2026-12-12：创建 F2 曲面/曲线 A 卷（9 项；F2-01..F2-09）；按 AIRR-TEMPLATE、AIRR-CATALOG-SURFACE-SHEET、C0/registry、P-02/P-04/P-10/P-12/P-15、WBS 编写。状态 Draft/Proposed；未批准、未实现、无证据；Gate 不变。

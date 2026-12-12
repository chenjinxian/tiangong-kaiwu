# AIRR-lite / Tool Spec 目录 — F2 曲面/曲线（18）与 F3 钣金/框架（22）

> **审计后状态口径（2026-12-12）**：
> - Surface/Sheet：无 detailed AIRR；全部 catalog-only，开工前需完整 AIRR。
> - shared 1.92：`CONTRACT-CHANGE-BOARD` 记录 CCB-20261211-003 为 Approved default-off，
>   而 `INTERFACE-FREEZE-MATRIX` 存在 Proposed/未签条目冲突；在正式冻结记录统一前，
>   本文按“状态冲突未统一、保守视为未冻结”处理，不宣称已冻结。
> - C-C0 JSON 的 `generatedAt` 以 `docs/parity/c0-capability-traceability-matrix.json` 为准；
>   MD 头部时间可能有差异。

> **状态：Draft / Proposed；catalog-only。**
>
> 本文是 **AIRR-lite / Tool Spec 目录**，**不是完整 AIRR**，也**不替代**每个 interface 开工前必须完成的完整 AIRR、复用矩阵、跨仓影响与回滚计划（P0-04、P-13）。本文不构成批准、实现、验收、冻结或发布证据。
>
> **Gate 基线（2026-12-12）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径；shared 1.92 为 Proposed（CCB-20261211-003 未签）。本目录不改变上述任何状态。

## 依据与边界

- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`（2026-12-11 生成；147 行；F2 18/18 covered，F3 22/20 covered + 2 excluded）。
- `docs/parity/part-studio-interface-registry.json`（Node 读取；registryVersion 0.1.0；126 行；reconciliation=unreconciled）。
- `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md`（内核任务、License/Disposition：USE / LICENSE-CHECK / LICENSE-GAP / PLATFORM-CONFLICT）。
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`（FeatureOp/evaluator/undo/失败零写约束）。
- `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`（逐特征 AIRR/Tool Spec 必填与流程）。
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`（B/C/N 任务槽位与归属）。
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`（E0–E4 证据等级、独立 runner、ledger 权威）。
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（WBS 附录 A/B：N-109/N-130..135、B-126..132、C-046/C-047）。
- 既有 Draft 参考：`docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md`、`docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md`（均 Draft/Pending，不是本目录的批准依据）。

**边界**：本目录只覆盖 C-C0/registry 的 F2（18）与 F3（22），共 40 个 interface；不覆盖 F1（33 实体特征）、S1/S2（草图）、X（变量/标签）、TREE/EDIT/ASM 等。F2/F3 的 `covered` 只是计划覆盖，不是 `supported`、不是任务完成、不是验收证据。

## 0. AIRR-lite 的定位与使用规则

1. **目录不是开工令**：每行只登记身份、范围、契约、内核/后端/UI 映射、验收目标、证据目标、许可门与开放决策；不包含完整参数默认、manifest、preview/undo、ACL、AI 工具 schema、发布/回退细节。
2. **逐项 AIRR**：按 P-13，每个 interface 开工前必须有自己的完整 AIRR + Tool Spec；同一家族可共享模板/表单/测试，但不得用“家族完成”代替逐项 AIRR 与逐项证据。
3. **无批准/无实现**：本目录全部为 catalog-only；未立项、未批准、未实现、未运行测试/构建/真栈/发布；不得在 UI/API/native 暴露。
4. **许可先行**：`blocked-license` 行在 Legal/许可书面结论前只允许 fail-closed/负例；不得产品接线，不得计入 conformance 或 baseline v1。
5. **单一写管道**：后端实现必须走 FeatureOp / ordered evaluator / BriefcaseTxns / 标准事件；禁止第二套建模 API 或自管 undo。

## 1. 计数、族边界与 registry 核验

### 1.1 计数（C-C0 与 registry 对账）

| family | registry 行 | C-C0 covered | C-C0 excluded | 本目录条目 |
|---|---:|---:|---:|---:|
| F2 | 18 | 18 | 0 | 18 |
| F3 | 22 | 20 | 2 | 22 |
| **合计** | **40** | **38** | **2** | **40** |

### 1.2 子类拆分

| family | 子类 | 数量 | interfaceId |
|---|---|---:|---|
| F2 | 曲面 | 6 | `PartStudio/boundary_surface`、`PartStudio/fill`、`PartStudio/offset_surface`、`PartStudio/constrained_surface`、`PartStudio/ruled_surface`、`PartStudio/mutual_trim` |
| F2 | 曲线 | 12 | `PartStudio/curve_pattern`、`PartStudio/3d_fit_spline`、`PartStudio/bridging_curve`、`PartStudio/composite_curve`、`PartStudio/edit_curve`、`PartStudio/intersection_curve`、`PartStudio/isocline`、`PartStudio/isoparametric_curve`、`PartStudio/offset_curve`、`PartStudio/projected_curve`、`PartStudio/routing_curve`、`PartStudio/trim_curve` |
| F3 | 钣金模型/工具 | 15 | `PartStudio/sheet_metal_model` … `PartStudio/finish_sheet_metal_model`（F3-01..F3-15） |
| F3 | Flex PCB（D13 排除） | 2 | `PartStudio/flex_pcb_model`、`PartStudio/finish_flex_pcb_model` |
| F3 | 框架/切割清单 | 5 | `PartStudio/frame`、`PartStudio/frame_trim`、`PartStudio/gusset`、`PartStudio/end_cap`、`PartStudio/cut_list` |

### 1.3 F2/F3 不得与 F1 混淆

- **F1（33）** 是实体特征族，例如 Extrude/Revolve/Sweep/Loft/Thicken/Enclose/Fillet/Shell/Draft/Rib/Pattern/Mirror/Boolean/Split/Transform/Plane/Helix/Mate Connector/Derived/Composite Part 等；它们不是本目录对象。
- **F2（18）** 是曲面/曲线族：6 个曲面 + 12 个曲线，逐项见 §2。`PartStudio/move_boundary`、`PartStudio/thicken`、`PartStudio/enclose`、`PartStudio/plane`、`PartStudio/helix` 等属于 F1，**不**因与曲面/曲线相关而改归 F2。
- **F3（22）** 是钣金/框架/Flex PCB 族：15 个钣金模型/工具 + 2 个 Flex PCB（D13 排除）+ 5 个框架/切割清单，逐项见 §3。Frame 工具虽是 `sheet-metal-frame` 族，但不属于 `SPAsheet` 内核门；Flex PCB 不是“钣金产品化”，而是 D13 排除项。
- **既有 F-10 AIRR 的口径差异**：`AIRR-P1B-F10` 的 “Surface 7” 把 `PartStudio/move_boundary`（F1）算入曲面，并未列 `PartStudio/curve_pattern`；本目录严格按 registry/C-C0，F2 为 18 行、含 curve_pattern、不含 move_boundary。F-11 的 “Sheet Metal 14 工具” 与本目录 15 行（含 Sheet Metal Model 父特征）的差异按 registry 行计数，不新增/不删除 ID。
- **不是特征树**：F2/F3 是建模接口，不是 `FT-READ`/`FT-EDIT`（特征树读取/编辑）；不要混用。

### 1.4 registry Node 读取与核验

2026-12-12 用 Node 读取 `docs/parity/part-studio-interface-registry.json`：

```js
const r = require('./docs/parity/part-studio-interface-registry.json');
const f2 = r.interfaces.filter(x => x.family === 'F2');
const f3 = r.interfaces.filter(x => x.family === 'F3');
// 观测：F2=18，F3=22，total=40，unique=40
```

- 计数：**F2 = 18，F3 = 22，合计 = 40，唯一 interfaceId = 40**。
- 全部 40 行：`paramsVersion = 0`、`definitionVersion = 0`、`ports = []`。
- F2 `needs-review = 0`；F3 `needs-review = 4`：`PartStudio/sheet_metal_model`、`PartStudio/sheet_metal_bend`、`PartStudio/sheet_metal_bend_relief`、`PartStudio/sheet_metal_joint`。
- F3 `excluded = 2`：`PartStudio/flex_pcb_model`、`PartStudio/finish_flex_pcb_model`（D13）。
- `registryVersion = 0.1.0`；`reconciliation.status = unreconciled`（126/122/153 未和解）；本目录不改变 registry 行内容，不新增/不删除 ID。

### 1.5 契约状态

- 全部 F2/F3 行使用 `C-C1`（唯一跨仓契约）；每行登记的 `contractHash` 是 registry 行哈希，**不是**接口冻结、评审批准或 manifest 冻结。
- 全部 `paramsVersion = 0`：字段默认/枚举/单位/禁用条件尚未被 live UI 证据冻结；`needs-review` 行（F3 4 行）明确保留 NR 交叉引用，不得标 full/frozen。
- `ports = []`：输出端口/`OutputRef`/`OutputRevision` 尚未定义；多输出 evaluator 未实现（P-04）。

### 1.6 许可门图例与计数

| 记号 | 含义 | 允许工作 | 禁止/不计入 |
|---|---|---|---|
| **严格 BLOCKED-LICENSE** | 整行受 `LICENSE-GAP` 阻断（如 SPAsheet/HLC） | 只允许 E0/E1 fail-closed/负例与登记 | 产品接线、UI/API 暴露、conformance 退出标准、baseline v1 交付集 |
| **条件 BLOCKED-LICENSE** | 子项/路径未授权或未查清前 blocked（Advanced Covering、SPAoff/offset、SPAcs） | 已查清路径按 LICENSE-CHECK；未查清子项 fail-closed | 未查清子项产品接线、计入 conformance |
| **LICENSE-CHECK** | 模块/路径在既有授权边界外或分类冲突 | 查核、负例、已登记基线内工作 | 书面结论/Register 关闭前不计入 conformance |
| **EXCLUDED（D13）** | 本期排除（Flex PCB） | 不立项、不开工 | 任何产品接线/许可接线 |

| 许可门 | F2 | F3 | 合计 | 行 |
|---|---:|---:|---:|---|
| 严格 BLOCKED-LICENSE | 0 | 15 | 15 | F3-01 `PartStudio/sheet_metal_model`；F3-02 `PartStudio/sheet_metal_bend`；F3-03 `PartStudio/sheet_metal_bend_relief`；F3-04 `PartStudio/sheet_metal_corner`；F3-05 `PartStudio/sheet_metal_corner_break`；F3-06 `PartStudio/sheet_metal_flange`；F3-07 `PartStudio/sheet_metal_form`；F3-08 `PartStudio/sheet_metal_hem`；F3-09 `PartStudio/sheet_metal_jog`；F3-10 `PartStudio/sheet_metal_joint`；F3-11 `PartStudio/sheet_metal_loft`；F3-12 `PartStudio/sheet_metal_make_joint`；F3-13 `PartStudio/sheet_metal_tab`；F3-14 `PartStudio/sheet_metal_table`；F3-15 `PartStudio/finish_sheet_metal_model` |
| 条件 BLOCKED-LICENSE | 14 | 0 | 14 | F2-02、F2-03、F2-07、F2-08、F2-09、F2-10、F2-11、F2-12、F2-13、F2-14、F2-15、F2-16、F2-17、F2-18（Advanced Covering/SPAoff/SPAcs 子项） |
| LICENSE-CHECK（主路径；含条件子项风险） | 4 | 5 | 9 | F2-01、F2-04、F2-05、F2-06、F3-18、F3-19、F3-20、F3-21、F3-22 |
| EXCLUDED（D13） | 0 | 2 | 2 | F3-16、F3-17 |
| **合计** | **18** | **22** | **40** | — |

**结论（计数）**：严格 blocked-license **15 行**（全部为 F3 钣金 SPAsheet/HLC 族）；条件 blocked-license **14 行**（F2-02/F2-03/F2-07..F2-18 的 Advanced Covering/SPAoff/SPAcs 子项）；主路径为 LICENSE-CHECK、但含条件子项风险的 **9 行**（F2-01、F2-04..F2-06、F3-18..F3-22）；D13 排除 **2 行**；合计 **40**。

## 2. F2 曲面/曲线（18）

F2 共 18 行：6 曲面 + 12 曲线。Boundary Surface 主路径为 N-132（LICENSE-CHECK；若复用 N-109 Advanced Covering 则子项 blocked）；Fill 的 Advanced Covering 子项、Offset Surface 的 SPAoff/offset 子项为条件 blocked-license；12 曲线行均受 SPAcs 未授权路径的条件 blocked-license。所有行均为 catalog-only，未实现、未冻结。

### 2.1 F2 总表

| # | interfaceId | name | 内核 | backend | UI | 许可门 | AIRR |
|---|---|---|---|---|---|---|---|
| F2-01 | `PartStudio/boundary_surface` | 边界曲面 (Boundary Surface) | N-C2 / N-132（+N-109） | B-126 | C-046 | LICENSE-CHECK（Advanced Covering 条件） | catalog-only |
| F2-02 | `PartStudio/fill` | 填充曲面 (Fill) | N-C2 / N-109+N-132 | B-126 | C-046 | 条件 BLOCKED（Advanced Covering） | catalog-only |
| F2-03 | `PartStudio/offset_surface` | 偏移曲面 (Offset Surface) | N-C3 / N-115+N-132 | B-127 | C-046 | 条件 BLOCKED（SPAoff/offset） | catalog-only |
| F2-04 | `PartStudio/constrained_surface` | 约束曲面 (Constrained Surface) | N-C2 / N-132+N-135 | B-127 | C-046 | LICENSE-CHECK | catalog-only |
| F2-05 | `PartStudio/ruled_surface` | 直纹面 (Ruled Surface) | N-C2 / N-132 | B-127 | C-046 | LICENSE-CHECK | catalog-only |
| F2-06 | `PartStudio/mutual_trim` | 互剪 (Mutual Trim) | N-C2 / N-103+N-132 | B-127 | C-046 | LICENSE-CHECK（N-103 USE） | catalog-only |
| F2-07 | `PartStudio/curve_pattern` | 曲线阵列 (Curve Pattern) | N-C4 / N-131 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-08 | `PartStudio/3d_fit_spline` | 3D 拟合样条 (3D Fit Spline) | N-C4 / N-130 | B-128 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-09 | `PartStudio/bridging_curve` | 桥接曲线 (Bridging Curve) | N-C4 / N-130 | B-128 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-10 | `PartStudio/composite_curve` | 复合曲线 (Composite Curve) | N-C4 / N-130 | B-128 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-11 | `PartStudio/edit_curve` | 编辑曲线 (Edit Curve) | N-C4 / N-130 | B-128 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-12 | `PartStudio/intersection_curve` | 交线 (Intersection Curve) | N-C4 / N-131+N-103 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-13 | `PartStudio/isocline` | 等倾线 (Isocline) | N-C4 / N-131 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-14 | `PartStudio/isoparametric_curve` | 等参曲线 (Isoparametric Curve) | N-C4 / N-131 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-15 | `PartStudio/offset_curve` | 偏移曲线 (Offset Curve) | N-C4 / N-131 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-16 | `PartStudio/projected_curve` | 投影曲线 (Projected Curve) | N-C4 / N-131 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-17 | `PartStudio/routing_curve` | 布线曲线 (Routing Curve) | N-C4 / N-131 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |
| F2-18 | `PartStudio/trim_curve` | 修剪曲线 (Trim Curve) | N-C4 / N-131+N-103 | B-129 | C-046 | 条件 BLOCKED（SPAcs） | catalog-only |

### 2.2 F2 逐项目录

#### F2-01 `PartStudio/boundary_surface` — 边界曲面 (Boundary Surface)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/boundary_surface` |
| family | F2（曲面/曲线；非 F1） |
| name | 边界曲面 (Boundary Surface) |
| 范围 | 由 U/V 边界轮廓创建或添加曲面；每个轮廓可选边界条件与 Magnitude；支持 isocurves 与 Merge。 |
| contract | C-C1（唯一跨仓契约）；target DTO `BoundarySurfaceTarget`；registry contractHash `sha256:fb0fd9bca6aefb5abaf92b320c76c2c3723646921beaff8639c9d0988d1e2ca6`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-132（boundary/ruled/trim/extend/offset/constrained）为主路径；N-109（basic cover/fill）为候选复用，Advanced Covering 子项 LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-126（Surface boundary/fill；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：U/V 各一条 None；Normal/Tangent to profile；Match tangent/curvature + Faces；Normal/Tangent direction + Magnitude（§3.11.1）。<br>边界：多 U/V 轮廓；Show isocurves；Merge。<br>失败：U/V 缺失；轮廓无效；条件与几何不匹配。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | LICENSE-CHECK：N-132（boundary）为主路径；N-109（basic cover/fill）为候选复用。若 Boundary 实现使用 N-109 的 Advanced Covering 子项，则该子项为 LICENSE-GAP（blocked-license），只允许 fail-closed/负例；若不走 advanced 子项，则本条按 LICENSE-CHECK。Register/Legal 关闭前不计入 conformance。 |
| 开放决策 | U/V 轮廓条件枚举、Magnitude 默认、Show isocurves/Merge 的 live 语义；Boundary 是否复用 N-109/Advanced Covering（若复用则子项 blocked）；条件与几何不匹配的稳定错误码。 |

#### F2-02 `PartStudio/fill` — 填充曲面 (Fill)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/fill` |
| family | F2（曲面/曲线；非 F1） |
| name | 填充曲面 (Fill) |
| 范围 | 用闭合边界链填充曲面；可用点/曲线引导，控制 Position/Tangency/Curvature 连续性。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FillTarget`；registry contractHash `sha256:d6d675170a5310668e1dade4856a7fac87d0505cc848279ab9e32ee0c2a687f4`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-109（cover/fill；Advanced Covering 子项 LICENSE-GAP）+ N-132；门 N-010/011/012。 |
| backend | B-C4：B-126（Surface boundary/fill；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：闭合边界 Position；Tangency/Curvature；Guide 点；Guide 曲线 Sampled/Precise（§3.11.2）。<br>边界：多段边界；Adjacent faces；Show isocurves。<br>失败：边界不闭合；Guide 不与边界接触（Precise）；连续性条件与几何不匹配。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-109 的 Advanced Covering 子项为 LICENSE-GAP（blocked-license）；basic cover/fill 为 LICENSE-CHECK。Legal/Register 关闭前，子项只允许 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线，不得计入 conformance。 |
| 开放决策 | 每边 Position/Tangency/Curvature 默认与容差；Guide Sampled/Precise 判定；Advanced Covering 许可；边界不闭合/guide 不接触的零写语义。 |

#### F2-03 `PartStudio/offset_surface` — 偏移曲面 (Offset Surface)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/offset_surface` |
| family | F2（曲面/曲线；非 F1） |
| name | 偏移曲面 (Offset Surface) |
| 范围 | 对现有面、曲面或草图区域偏移生成新曲面；距离 0 表示原位复制；支持反向。 |
| contract | C-C1（唯一跨仓契约）；target DTO `OffsetSurfaceTarget`；registry contractHash `sha256:29ed696e9fdbcf4771e2c35e452542303beb7c47dfddfb2fba254e3dd1ab7e2b`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C3：N-115（offset body/faces/edges，LICENSE-CHECK）；N-C2：N-132（offset 子项，LICENSE-CHECK）；门 N-010/011/012。 |
| backend | B-C4：B-127（Surface offset/ruled/trim/constrained；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：单面偏移；多面偏移；曲面/草图区域；距离 0 复制（§3.11.3）。<br>边界：Opposite direction；距离 0 合法。<br>失败：无有效面/曲面；距离非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-115（offset body/faces/edges）与 N-132 的 offset/SPAoff 路径为 LICENSE-CHECK；其中未授权或未查清部分为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | SPAoff 授权范围与 offset 退化策略；距离 0 复制是否生成新曲面身份；多面/草图区域/Merge 语义。 |

#### F2-04 `PartStudio/constrained_surface` — 约束曲面 (Constrained Surface)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/constrained_surface` |
| family | F2（曲面/曲线；非 F1） |
| name | 约束曲面 (Constrained Surface) |
| 范围 | 用点或网格数据在给定容差内创建曲面；可显示偏差并选择优化性能/光滑度。 |
| contract | C-C1（唯一跨仓契约）；target DTO `ConstrainedSurfaceTarget`；registry contractHash `sha256:61d77e44ddbd34c912af03537ce398e148c2f5898ddfdc1e89e487444683cce9`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-132（constrained）；N-135（Polyhedral 网格路径，LICENSE-CHECK）；门 N-010/011/012/X-005。 |
| backend | B-C4：B-127（Surface offset/ruled/trim/constrained；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：点曲面 + 法向；网格曲面；容差；优化模式（§3.11.4）。<br>边界：点数量必须足够；容差范围未给出—live verification required。<br>失败：点不足；网格无效；容差非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | LICENSE-CHECK：N-132 constrained 路径 + N-135 Polyhedral 新增暴露（名称映射/运行时待确认，L-03/L-05）。Register/书面结论关闭前不计入 conformance；未授权路径 fail-closed。 |
| 开放决策 | 点/网格拟合容差与偏差上限；N-135 新增暴露的名称映射/运行时确认；优化模式与失败零写判据。 |

#### F2-05 `PartStudio/ruled_surface` — 直纹面 (Ruled Surface)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/ruled_surface` |
| family | F2（曲面/曲线；非 F1） |
| name | 直纹面 (Ruled Surface) |
| 范围 | 沿边/草图线/曲线生成直纹面；支持 Normal/Tangent/Aligned/Angled 四种类型、vertex overrides、cubic interpolation 与四种 corner。 |
| contract | C-C1（唯一跨仓契约）；target DTO `RuledSurfaceTarget`；registry contractHash `sha256:7f3aae7ccc8df4dafa8bdfe3301868a23d9782e077873003b679a67341406139`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-132（ruled）；门 N-010/011/012。 |
| backend | B-C4：B-127（Surface offset/ruled/trim/constrained；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：四种类型；Angle/Distance；Vertex overrides；Cubic interpolation；Show ruled lines；四种 corner（§3.11.5）。<br>边界：Show ruled lines 1..100，默认 40；corner 类型四选一。<br>失败：无边/曲线；方向无效；距离/角度非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | LICENSE-CHECK：N-132 ruled 路径。Register/书面结论关闭前不计入 conformance；未授权路径 fail-closed。 |
| 开放决策 | 四种类型/四种 corner/vertex overrides 的枚举与默认；Show ruled lines 1..100、默认 40 的 live 复核；方向无效/互穿错误码。 |

#### F2-06 `PartStudio/mutual_trim` — 互剪 (Mutual Trim)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/mutual_trim` |
| family | F2（曲面/曲线；非 F1） |
| name | 互剪 (Mutual Trim) |
| 范围 | 通过延伸交线互剪两组相邻曲面；每组可选保留侧；可 Merge 或保留全部裁剪面。 |
| contract | C-C1（唯一跨仓契约）；target DTO `MutualTrimTarget`；registry contractHash `sha256:e73adc4918eda98b6e7ee8f6fa4e0cafec753ce107eba554599873f7972d2896`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-103（intersection/trim，USE）+ N-132（trim，LICENSE-CHECK）；门 N-010/011/012。 |
| backend | B-C4：B-127（Surface offset/ruled/trim/constrained；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：两组互剪；翻转保留侧；Merge/不 Merge（§3.11.6）。<br>边界：两组均非空；merge 为显式布尔。<br>失败：曲面不相邻/不相交；组无效。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | N-103（intersection/trim）为 USE；N-132（trim）为 LICENSE-CHECK。无 blocked 子项；Register 关闭前 N-132 部分不计入 conformance。 |
| 开放决策 | 两组非空/相邻/相交前置校验；Merge 后曲面身份与下游关联；Keep opposite 默认。 |

#### F2-07 `PartStudio/curve_pattern` — 曲线阵列 (Curve Pattern)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/curve_pattern` |
| family | F2（曲面/曲线；非 F1） |
| name | 曲线阵列 (Curve Pattern) |
| 范围 | 沿草图曲线/相邻曲线/实体边/线框边按选择顺序复制 Part/Face/Feature；支持多段路径、Skip、Reapply、Merge。 |
| contract | C-C1（唯一跨仓契约）；target DTO `CurvePatternTarget`；registry contractHash `sha256:8a5da8760e11605b514e7b0d6d149dc4dd808d7850d49069b222c4514908e36e`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（curve pattern 路径）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：Part/Feature/Face；多段路径；Skip；Reapply；Merge（§3.11.7）。<br>边界：count ≥1；路径必须连续且有序。<br>失败：路径无效；count <1；路径不连续。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | 路径连续/有序、count≥1 的校验；Part/Feature/Face 输出身份；Skip/Reapply/Merge 与 F1 PartStudio/pattern 的边界（本项是曲线路径阵列，不是 F1 实体阵列）。 |

#### F2-08 `PartStudio/3d_fit_spline` — 3D 拟合样条 (3D Fit Spline)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/3d_fit_spline` |
| family | F2（曲面/曲线；非 F1） |
| name | 3D 拟合样条 (3D Fit Spline) |
| 范围 | 通过顶点或边/曲线序列拟合 3D 样条；可闭合、指定起止方向/曲率匹配、近似简化。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FitSpline3DTarget`；registry contractHash `sha256:572a4a35773dfd1452ca15b22ae05ab041697311a0ff776421c176fa5b8c96e1`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-130（3D spline）；门 N-010/011/012。 |
| backend | B-C4：B-128（曲线 3D spline/bridging/composite/edit；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：顶点序列；边/曲线序列；闭合；起止方向；近似（§3.11.8）。<br>边界：点/序列数量必须足够；近似参数必须有效。<br>失败：点不足；序列不连续；近似参数非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | 顶点/边序列最小数量、闭合/起止方向/曲率条件 live 语义；近似参数上界；输出曲线身份与源保留。 |

#### F2-09 `PartStudio/bridging_curve` — 桥接曲线 (Bridging Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/bridging_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 桥接曲线 (Bridging Curve) |
| 范围 | 连接两点/顶点/Mate connector；可匹配切线/位置/曲率/G3 流；支持 Magnitude/bias 或 Control points。 |
| contract | C-C1（唯一跨仓契约）；target DTO `BridgingCurveTarget`；registry contractHash `sha256:bb7343e66feb982bae69d6ac4d2e43b469087a05886fe9c4eb39d142cd9bd636`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-130（bridging）；门 N-010/011/012。 |
| backend | B-C4：B-128（曲线 3D spline/bridging/composite/edit；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：四种连续性；Magnitude；Control points；Edit control points（§3.11.9）。<br>边界：start/end 连续性 ∈ {matchTangent,matchPosition,matchCurvature,matchFlow}；method 二选一。<br>失败：起终点无效；连续性条件与几何不匹配。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | G0–G3 可达性判定与 Magnitude/bias 默认；Control points 与 magnitude 二选一切换；不可达稳定失败码。 |

#### F2-10 `PartStudio/composite_curve` — 复合曲线 (Composite Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/composite_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 复合曲线 (Composite Curve) |
| 范围 | 把多条相邻边/草图/曲线合并为一条 Curve；不消耗源实体；可按近似参数简化。 |
| contract | C-C1（唯一跨仓契约）；target DTO `CompositeCurveTarget`；registry contractHash `sha256:01e9f77823fe1278d7afc3f023a89ae9949ec7ae3336ec287f55d1a95804878a`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-130（composite）；门 N-010/011/012。 |
| backend | B-C4：B-128（曲线 3D spline/bridging/composite/edit；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：相邻实体合并；多组曲线；近似；保留源实体（§3.11.10）。<br>边界：实体必须连续/不重叠；近似参数必须有效。<br>失败：不连续/重叠；近似失败。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | 相邻/不重叠判定；保留源实体与复合曲线身份；近似参数与多组曲线输出端口。 |

#### F2-11 `PartStudio/edit_curve` — 编辑曲线 (Edit Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/edit_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 编辑曲线 (Edit Curve) |
| 范围 | 对曲线做 Approximate/Elevate/Planarize/控制点编辑，保持下游关联。 |
| contract | C-C1（唯一跨仓契约）；target DTO `EditCurveTarget`；registry contractHash `sha256:b8d02c828522233cc2e42555c4fbd33d5cb6c88e630b3ccf37190ad9e91972d6`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-130（edit）；门 N-010/011/012。 |
| backend | B-C4：B-128（曲线 3D spline/bridging/composite/edit；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：Approximate/Elevate/Planarize/Edit control points；保持下游关联（§3.11.11）。<br>边界：控制点索引必须在范围内；目标阶数必须有效。<br>失败：曲线无效；平面不合法；控制点索引越界。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | 各模式对下游关联的影响；控制点索引/目标阶数边界；是否生成新曲线版本/身份。 |

#### F2-12 `PartStudio/intersection_curve` — 交线 (Intersection Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/intersection_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 交线 (Intersection Curve) |
| 范围 | 在两组曲面/面/平面/零件相交处创建 3D 曲线；同组内不相交。 |
| contract | C-C1（唯一跨仓契约）；target DTO `IntersectionCurveTarget`；registry contractHash `sha256:60ae3a247123b592ab960b4045e0ef642267e820bbf36559c08029cdaba14540`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（intersection）+ N-103（intersection/trim，USE）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：两组相交；多曲线；近似（§3.11.12）。<br>边界：两组均非空；同组内不得相交。<br>失败：组内相交/两组不相交；组为空。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | 同组内不相交的强制校验；工具限制枚举；多曲线输出与近似容差。 |

#### F2-13 `PartStudio/isocline` — 等倾线 (Isocline)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/isocline` |
| family | F2（曲面/曲线；非 F1） |
| name | 等倾线 (Isocline) |
| 范围 | 在斜面上按相对参考方向的给定角度生成等倾线；可沿等倾线分割面。 |
| contract | C-C1（唯一跨仓契约）；target DTO `IsoclineTarget`；registry contractHash `sha256:2ca73bea4be4df745b69d5cd4fd3a77310612e8c5b6efc18209c232a76149966`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（isocline）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：单面/多面；方向/反向；角度；Split（§3.11.13）。<br>边界：角度范围未给出—live verification required；面必须存在斜率。<br>失败：面无斜率；方向无效；角度非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | 角度范围与面斜率前置条件；Split 是否生成新面/边身份；方向/反向默认。 |

#### F2-14 `PartStudio/isoparametric_curve` — 等参曲线 (Isoparametric Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/isoparametric_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 等参曲线 (Isoparametric Curve) |
| 范围 | 沿面/曲面 U 或 V 方向生成曲线；可等距（Instance count）或按位置（0–1/点）。 |
| contract | C-C1（唯一跨仓契约）；target DTO `IsoparametricCurveTarget`；registry contractHash `sha256:5699cd480e6ea5f3805267d55d7682a08e9b53f2e956b018a098f71b22ecb137`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（isoparametric）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：U/V；等距；位置；多点（§3.11.14）。<br>边界：count ≥1；location ∈ [0,1]。<br>失败：面无 UV；位置越界；计数 <1。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | U/V、count≥1、location∈[0,1] 的 live 复核；多点/滚轮步进交互；面无 UV 失败码。 |

#### F2-15 `PartStudio/offset_curve` — 偏移曲线 (Offset Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/offset_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 偏移曲线 (Offset Curve) |
| 范围 | 沿周围面的边偏移生成/延伸/分割曲线；支持 Geodesic/Euclidean、Gap fill、Scope、Trim、近似。 |
| contract | C-C1（唯一跨仓契约）；target DTO `OffsetCurveTarget`；registry contractHash `sha256:5476e238caef774158875b1b76b660496d628171955d3fd7b0261bd336dafffc`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（offset curve）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：Geodesic/Euclidean；Gap fill；两种 Scope；Trim/Equal trim；Targets；近似（§3.11.15）。<br>边界：Targets 必须包含源面；trim 参数与 scope 组合必须有效。<br>失败：边无效；偏移自交；Targets 不包含源面。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | Geodesic/Euclidean 默认与 Gap fill 规则；Scope/Targets/Trim/Equal trim 组合校验；SPAcs 未授权路径 fail-closed 边界。 |

#### F2-16 `PartStudio/projected_curve` — 投影曲线 (Projected Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/projected_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 投影曲线 (Projected Curve) |
| 范围 | 两草图投影相交，或曲线投影到面；投影需连续相交。 |
| contract | C-C1（唯一跨仓契约）；target DTO `ProjectedCurveTarget`；registry contractHash `sha256:218f40b84e46f8f52eff5374e44817b7ba45ed09f5976201b6216071a7b85e64`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（projected）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：两草图；Curve to face + Normal/Direction；Target；近似（§3.11.16）。<br>边界：mode 决定 firstSketch/secondSketch 与 curve/target 的条件必填。<br>失败：投影不相交/不连续；目标面无效。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | twoSketches vs curveToFace 条件必填与默认；不相交/不连续失败码；Target 与近似参数。 |

#### F2-17 `PartStudio/routing_curve` — 布线曲线 (Routing Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/routing_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 布线曲线 (Routing Curve) |
| 范围 | 跨一个或多个平面创建多点 3D 路径；支持插值样条/折线/弯管半径/目标长度。 |
| contract | C-C1（唯一跨仓契约）；target DTO `RoutingCurveTarget`；registry contractHash `sha256:ae60b30dcfea9a7182df420aed97d99491a6f4500d8b7dbc14a56f8908dd9bed`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（routing）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：插值样条；折线；Bend radius；Target length（§3.11.17）。<br>边界：点数量必须足够；弯管半径/目标长度范围未给出—live verification required。<br>失败：点不足；弯管半径非法；目标长度不可达。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | Interpolated/Polyline 默认；Bend radius/Target length 范围；CSV/表格/正交段是否纳入首版（registry 字段未列 CSV）。 |

#### F2-18 `PartStudio/trim_curve` — 修剪曲线 (Trim Curve)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/trim_curve` |
| family | F2（曲面/曲线；非 F1） |
| name | 修剪曲线 (Trim Curve) |
| 范围 | 按距离或边界修剪/延伸曲线；支持边界实体/Mate connector、Help point、反向。 |
| contract | C-C1（唯一跨仓契约）；target DTO `TrimCurveTarget`；registry contractHash `sha256:1013cf9587bcbe1b7d7ac12f0209e716ce6b79df89f7e914913a3ce89689c659`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-131（trim）+ N-103（intersection/trim，USE）；门 N-010/011/012。 |
| backend | B-C4：B-129（曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing；依赖 B-011/012）。 |
| UI | C-C4：C-046（曲面/曲线 UI）。 |
| 验收 | 正常：Trim/Extend；Up to entity/Mate connector；Help point；Opposite direction（§3.11.18）。<br>边界：曲线必须与边界相交；upTo 类型必须有效。<br>失败：曲线不与边界相交；边界无效。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 条件 BLOCKED-LICENSE：N-130/N-131 为 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license。未查清路径不得产品接线，不得计入 conformance；其余路径按 LICENSE-CHECK。 |
| 开放决策 | Trim/Extend、Up to entity/Mate connector、Help point、Opposite direction 枚举与默认；不相交失败码与零写。 |

## 3. F3 钣金/框架/Flex PCB（22）

F3 共 22 行：15 个钣金模型/工具（F3-01..F3-15）、2 个 Flex PCB（F3-16..F3-17，D13 排除）、5 个框架/切割清单（F3-18..F3-22）。**钣金 15 行整行为严格 blocked-license**：`SPAsheet` LICENSE-GAP、N-133（unfold/flat pattern，HLC）LICENSE-GAP、N-123（HLC unfold/wrap/snap/compare）LICENSE-GAP；Legal/许可书面结论前只允许 fail-closed/负例，**不得产品接线**。这 15 行包含 Model/Bend 等工具，也包含 Finish/Table 等生命周期/派生视图；因它们所属钣金父特征族依赖 SPAsheet/N-133，本目录按整行 blocked 管；若 Legal 结论只限制 unfold 而允许某些非 unfold 操作，必须由 ADR/AIRR 重新分类，不得自行放宽。框架 5 行不受 SPAsheet 门，但标准型材库/表许可与版本仍待定；Flex PCB 2 行为 D13 排除。

### 3.1 F3 总表

| # | interfaceId | name | 内核 | backend | UI | 许可门 | AIRR |
|---|---|---|---|---|---|---|---|
| F3-01 | `PartStudio/sheet_metal_model` | 钣金模型 (Sheet Metal Model) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-02 | `PartStudio/sheet_metal_bend` | 钣金折弯 (Sheet Metal Bend) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-03 | `PartStudio/sheet_metal_bend_relief` | 折弯释放 (Sheet Metal Bend Relief) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-04 | `PartStudio/sheet_metal_corner` | 钣金角 (Sheet Metal Corner) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-05 | `PartStudio/sheet_metal_corner_break` | 角断裂 (Sheet Metal Corner Break) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-06 | `PartStudio/sheet_metal_flange` | 法兰 (Sheet Metal Flange) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-07 | `PartStudio/sheet_metal_form` | 成形 (Sheet Metal Form) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-08 | `PartStudio/sheet_metal_hem` | 折边 (Sheet Metal Hem) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-09 | `PartStudio/sheet_metal_jog` | 错折 (Sheet Metal Jog) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-10 | `PartStudio/sheet_metal_joint` | 修改接缝 (Sheet Metal Modify Joint) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-11 | `PartStudio/sheet_metal_loft` | 钣金放样 (Sheet Metal Loft) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-12 | `PartStudio/sheet_metal_make_joint` | 创建接缝 (Sheet Metal Make Joint) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-13 | `PartStudio/sheet_metal_tab` | 钣金标签 (Sheet Metal Tab) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-14 | `PartStudio/sheet_metal_table` | 钣金表/展开图 (Sheet Metal Table and Flat View) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-15 | `PartStudio/finish_sheet_metal_model` | 结束钣金 (Finish Sheet Metal Model) | N-C4 / N-133+N-123 | B-130 | C-047 | 严格 BLOCKED（SPAsheet/HLC） | catalog-only |
| F3-16 | `PartStudio/flex_pcb_model` | Flex PCB 模型 (Flex PCB Model) | N-C4（无 N 任务；D13） | B-C4（D13） | C-047（D13） | EXCLUDED（D13） | catalog-only |
| F3-17 | `PartStudio/finish_flex_pcb_model` | 结束 Flex PCB (Finish Flex PCB Model) | N-C4（无 N 任务；D13） | B-C4（D13） | C-047（D13） | EXCLUDED（D13） | catalog-only |
| F3-18 | `PartStudio/frame` | 框架 (Frame) | N-C2 / N-107+N-102 | B-131 | C-047 | LICENSE-CHECK（标准库） | catalog-only |
| F3-19 | `PartStudio/frame_trim` | 框架修剪 (Frame Trim) | N-C2 / N-103+N-126 | B-131 | C-047 | LICENSE-CHECK（标准库） | catalog-only |
| F3-20 | `PartStudio/gusset` | 角撑 (Gusset) | N-C2 / N-105+N-102 | B-131 | C-047 | LICENSE-CHECK（标准库） | catalog-only |
| F3-21 | `PartStudio/end_cap` | 端盖 (End Cap) | N-C2 / N-105+N-102 | B-131 | C-047 | LICENSE-CHECK（标准库） | catalog-only |
| F3-22 | `PartStudio/cut_list` | 切割清单 (Cut List) | N-C2（无新增 op） | B-131 | C-047 | LICENSE-CHECK（表/库） | catalog-only |

### 3.2 F3 逐项目录

#### F3-01 `PartStudio/sheet_metal_model` — 钣金模型 (Sheet Metal Model)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_model` |
| family | F3（钣金；非 F1） |
| name | 钣金模型 (Sheet Metal Model) |
| 范围 | 把现有零件转换为钣金，或对草图/面加厚生成钣金；折弯/接缝生成钣金表与展开图；支持 Convert/Extrude/Thicken、厚度/半径/方向、Material/Relief。 |
| contract | C-C1（唯一跨仓契约）；target DTO `SheetMetalModelTarget`；registry contractHash `sha256:44ab95bf3f3ef3a3f0baccd07be90db2262773005fc5f877800ec4d3b272eb18`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133（unfold/flat pattern，HLC；blocked-license）+ N-123（HLC unfold/wrap/snap/compare；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金 model/bend/flange/hem/jog/relief/tab/loft/finish；依赖 B-011/012；WBS 标签列举子集，同包覆盖本族）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：Convert/Extrude/Thicken；折弯边/接缝；Include bends；Keep input；厚度/半径/方向；Material/Relief（§3.12.1）。<br>边界：Symmetric 端型正文写 Blind + Through all、步骤写 Blind only，标 needs-review（NR-001）；厚度/半径必须为正；数值上限未在规格中给出—live verification required。<br>失败：无可转换体；折弯边无效；厚度/半径非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | NR-001 Symmetrical/endBound 冲突裁决；厚度/半径默认 0.002 m 的 live 复核；Convert/Extrude/Thicken 三模式输出身份；SPAsheet/HLC 许可。 |

#### F3-02 `PartStudio/sheet_metal_bend` — 钣金折弯 (Sheet Metal Bend)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_bend` |
| family | F3（钣金；非 F1） |
| name | 钣金折弯 (Sheet Metal Bend) |
| 范围 | 沿参考线折弯钣金面；控制折弯对齐、角度、K 因子/半径。 |
| contract | C-C1（唯一跨仓契约）；target DTO `SheetMetalBendTarget`；registry contractHash `sha256:da7a39d9cd91657d7650d6fe13abaa152d88087c787f7fcfd639b2c74d8c417d`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：参考线/面；对齐六种；角度三种；自定义半径/K 因子（§3.12.2）。<br>边界：Symmetric 端型冲突（NR-001）；角度/K 因子范围未完全写死—live verification required。<br>失败：参考线/面无效；角度非法；非钣金面。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | NR-001 对齐六种/角度三种枚举与默认；K 因子/半径范围；非钣金面失败码；SPAsheet 许可。 |

#### F3-03 `PartStudio/sheet_metal_bend_relief` — 折弯释放 (Sheet Metal Bend Relief)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_bend_relief` |
| family | F3（钣金；非 F1） |
| name | 折弯释放 (Sheet Metal Bend Relief) |
| 范围 | 在折弯端部创建释放槽；控制类型/尺寸。 |
| contract | C-C1（唯一跨仓契约）；target DTO `BendReliefTarget`；registry contractHash `sha256:045ecab7dd8cdd2b3214ff422b59ecebfe1d444eac366896a0e0c94bc348d4d1`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：类型/尺寸；释放槽生成（§3.12.3）。<br>边界：depth scale 上限正文 5.00、步骤 2.00，冲突标 needs-review（NR-002）。<br>失败：边无效；尺寸非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | NR-002 depthScale 上限 5.00 vs 2.00 裁决；类型/尺寸枚举；SPAsheet 许可。 |

#### F3-04 `PartStudio/sheet_metal_corner` — 钣金角 (Sheet Metal Corner)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_corner` |
| family | F3（钣金；非 F1） |
| name | 钣金角 (Sheet Metal Corner) |
| 范围 | 修改单个钣金角；释放类型 Square/Rectangle/Round/Closed/Simple，Sized 或 Scaled。 |
| contract | C-C1（唯一跨仓契约）；target DTO `SheetMetalCornerTarget`；registry contractHash `sha256:f2541b3d04519df8ae4a3f5447b5964b744f4b4b9135747e44ff47dd4af50083`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：六种释放；Sized/Scaled；单角（§3.12.4）。<br>边界：scale 1..2；多角同选不满足单角定义。<br>失败：多角同选；角无效；scale 越界。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | 六种释放/Sized vs Scaled 默认；scale 1..2；单角限制与多角同选错误；SPAsheet 许可。 |

#### F3-05 `PartStudio/sheet_metal_corner_break` — 角断裂 (Sheet Metal Corner Break)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_corner_break` |
| family | F3（钣金；非 F1） |
| name | 角断裂 (Sheet Metal Corner Break) |
| 范围 | 对钣金角做断裂处理（单角/多角、尺寸、类型）。 |
| contract | C-C1（唯一跨仓契约）；target DTO `CornerBreakTarget`；registry contractHash `sha256:a4b8f082eb340c9191398153cb097d34824c9fdfdadc774c2ce45a7f4ea25b7c`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：单角/多角；尺寸；类型（§3.12.5）。<br>边界：No numeric bound specified in the spec—live verification required.；尺寸/类型限制未在规格中给出—live verification required。<br>失败：角无效；尺寸非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | 尺寸/类型限制与顺序限制未在规格给出；单角/多角语义；SPAsheet 许可。 |

#### F3-06 `PartStudio/sheet_metal_flange` — 法兰 (Sheet Metal Flange)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_flange` |
| family | F3（钣金；非 F1） |
| name | 法兰 (Sheet Metal Flange) |
| 范围 | 沿边/侧面创建壁，通过折弯连接；支持对齐、端条件、角度、Automatic miter、Partial、Second bound。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FlangeTarget`；registry contractHash `sha256:0adfe0647df48d1897f32a95bdf5f5259889db84181bb1114e3f461d769cabb2`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：边/侧面；对齐；三种端条件；三种角度控制；Automatic miter；自定义半径；Partial；Second bound（§3.12.6）。<br>边界：端条件必须可达；角度/距离范围未完全给出—live verification required。<br>失败：边无效；端条件不可达；角度非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | 三种端条件/三种角度控制/Automatic miter/Partial/Second bound 枚举与默认；端条件不可达失败码；SPAsheet 许可。 |

#### F3-07 `PartStudio/sheet_metal_form` — 成形 (Sheet Metal Form)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_form` |
| family | F3（钣金；非 F1） |
| name | 成形 (Sheet Metal Form) |
| 范围 | 在钣金上应用标准/自定义成形工具；支持当前文档/其它文档/库与定位/旋转。 |
| contract | C-C1（唯一跨仓契约）；target DTO `SheetMetalFormTarget`；registry contractHash `sha256:a3e3a3f1b00b1b7362403795cc88c30288c09a5cbcb27e8a94f67082fb68e034`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：当前文档/其它文档/库；定位/旋转（§3.12.7）。<br>边界：成形工具来源三选一；面无钣金时不得应用。<br>失败：成形工具无效；面无钣金。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | Form 库来源/版本/权限与许可；定位/旋转默认；无钣金面失败码；SPAsheet 许可。 |

#### F3-08 `PartStudio/sheet_metal_hem` — 折边 (Sheet Metal Hem)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_hem` |
| family | F3（钣金；非 F1） |
| name | 折边 (Sheet Metal Hem) |
| 范围 | 沿边/侧面创建 Straight/Rolled/Teardrop 折边；控制长度/内半径/角度/对齐/角类型。 |
| contract | C-C1（唯一跨仓契约）；target DTO `HemTarget`；registry contractHash `sha256:86c3c8c77729fedbac45c5f7fefc39e8e10f2f8ee295a934b49487bf51fe9dd5`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：三种类型；Flattened；内半径/长度/滚角；Minimal gap；对齐/角类型（§3.12.8）。<br>边界：Rolled 的 rollAngle 必须 >180；其它范围未给出—live verification required。<br>失败：边无效；滚角 ≤180；长度非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | Straight/Rolled/Teardrop 默认；rollAngle>180 校验；Minimal gap/角类型枚举；SPAsheet 许可。 |

#### F3-09 `PartStudio/sheet_metal_jog` — 错折 (Sheet Metal Jog)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_jog` |
| family | F3（钣金；非 F1） |
| name | 错折 (Sheet Metal Jog) |
| 范围 | 沿参考线对钣金做两反向折弯，形成 S/Z 形；支持 Offset/Angle/对齐/方向。 |
| contract | C-C1（唯一跨仓契约）；target DTO `JogTarget`；registry contractHash `sha256:e90ff86229c7e3949fb184e00b13e7c29b13f097c70125207685f8e8ca4af5dd`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：参考线/面；Offset；Angle；对齐/方向（§3.12.9）。<br>边界：No numeric bound specified in the spec—live verification required.；alignment/orientation 的完整枚举未在规格中给出—live verification required。<br>失败：面无效；偏移非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | alignment/orientation 完整枚举未在规格给出；Offset/Angle 范围；SPAsheet 许可。 |

#### F3-10 `PartStudio/sheet_metal_joint` — 修改接缝 (Sheet Metal Modify Joint)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_joint` |
| family | F3（钣金；非 F1） |
| name | 修改接缝 (Sheet Metal Modify Joint) |
| 范围 | 修改钣金接缝/折弯接缝类型与参数（Gap/Overlap）。 |
| contract | C-C1（唯一跨仓契约）；target DTO `ModifyJointTarget`；registry contractHash `sha256:d780dcc44b74ba945a7f7bfa39a3f4c8d95c739e3a131b707a16bc9ffe1dd631`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：接缝类型；Gap/Overlap（§3.12.10）。<br>边界：K Factor 原文 “-1000 to 1.00” 单位/范围可疑，标 needs-review（NR-003）。<br>失败：接缝无效；参数非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | NR-003 K Factor “-1000 to 1.00” 单位/范围裁决；Gap/Overlap 默认；SPAsheet 许可。 |

#### F3-11 `PartStudio/sheet_metal_loft` — 钣金放样 (Sheet Metal Loft)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_loft` |
| family | F3（钣金；非 F1） |
| name | 钣金放样 (Sheet Metal Loft) |
| 范围 | 在钣金截面之间放样；控制多截面/厚度/半径。 |
| contract | C-C1（唯一跨仓契约）；target DTO `SheetMetalLoftTarget`；registry contractHash `sha256:b4f89af89c5b837665d9edbb6ce7a0e9355e1a281b7dece16d7ca7f203b90433`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：多截面；厚度/半径（§3.12.11）。<br>边界：厚度必须为正；数值上限未给出—live verification required。<br>失败：截面无效；厚度非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | 多截面选择/厚度/半径范围；截面无效/厚度非法失败；SPAsheet 许可。 |

#### F3-12 `PartStudio/sheet_metal_make_joint` — 创建接缝 (Sheet Metal Make Joint)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_make_joint` |
| family | F3（钣金；非 F1） |
| name | 创建接缝 (Sheet Metal Make Joint) |
| 范围 | 在钣金边之间创建接缝（单边/多边、接缝类型、Gap）。 |
| contract | C-C1（唯一跨仓契约）；target DTO `MakeJointTarget`；registry contractHash `sha256:791607dce687d2e42466f334b90083bff65c31504d8203f9e8504fd85c2463f3`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：单边/多边；接缝类型；Gap（§3.12.12）。<br>边界：No numeric bound specified in the spec—live verification required.；接缝类型/Gap 范围未在规格中给出—live verification required。<br>失败：边无效；非钣金。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | 单边/多边与接缝类型/Gap 范围未在规格给出；SPAsheet 许可。 |

#### F3-13 `PartStudio/sheet_metal_tab` — 钣金标签 (Sheet Metal Tab)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_tab` |
| family | F3（钣金；非 F1） |
| name | 钣金标签 (Sheet Metal Tab) |
| 范围 | 在钣金上加标签/凸舌；控制边、长度/宽度/角度。 |
| contract | C-C1（唯一跨仓契约）；target DTO `SheetMetalTabTarget`；registry contractHash `sha256:9b24549bb48235b6e34b3543fb3e91ef4f4883033182bb5a74a805f82eb6e029`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：边；长度/宽度/角度（§3.12.13）。<br>边界：No numeric bound specified in the spec—live verification required.；尺寸/角度范围未在规格中给出—live verification required。<br>失败：边无效；尺寸非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | 长度/宽度/角度范围未在规格给出；边选择约束；SPAsheet 许可。 |

#### F3-14 `PartStudio/sheet_metal_table` — 钣金表/展开图 (Sheet Metal Table and Flat View)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/sheet_metal_table` |
| family | F3（钣金；非 F1） |
| name | 钣金表/展开图 (Sheet Metal Table and Flat View) |
| 范围 | 查看/编辑折弯与接缝表、3D 与展开视图（Folded/Flat/Table）。 |
| contract | C-C1（唯一跨仓契约）；target DTO `SheetMetalTableTarget`；registry contractHash `sha256:925558bbb706c788736be03a74baaff50e7947f7dfafbf5706b63b1cb7548ce1`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：Folded/Flat/Table；编辑半径/接缝类型（§3.12.14）。<br>边界：body 必须是钣金体；view 三选一。<br>失败：非钣金体。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | Folded/Flat/Table 视图只读/可编辑；表编辑生成 Modify joint 的双向关系；SPAsheet 许可。 |

#### F3-15 `PartStudio/finish_sheet_metal_model` — 结束钣金 (Finish Sheet Metal Model)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/finish_sheet_metal_model` |
| family | F3（钣金；非 F1） |
| name | 结束钣金 (Finish Sheet Metal Model) |
| 范围 | 停用钣金特征，之后的特征按普通 3D 模型处理。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FinishSheetMetalTarget`；registry contractHash `sha256:b0fb7deafc944bd8eba9d8858b65d342a9a792df61ddfa925bb5e7ff1873a4e0`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4：N-133 + N-123（均 HLC，blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。 |
| backend | B-C4：B-130（钣金族；依赖 B-011/012）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：结束当前钣金模型（§3.12.15）。<br>边界：必须有活动钣金模型；无额外数值参数。<br>失败：无活动钣金模型。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | Legal/许可书面结论前：仅 E0/E1 负例/fail-closed（稳定 blocked-license、零 native op、零写）；E2/E3 不得用于 conformance；当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | BLOCKED-LICENSE（严格）：SPAsheet 为 LICENSE-GAP；N-133（钣金 unfold/flat pattern，HLC）为 LICENSE-GAP；N-123（HLC unfold/wrap/snap/compare，N-133 依赖）为 LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 N-C3/N-C4 conformance 退出标准或 baseline v1 交付集；不得以应用层近似实现替代。 |
| 开放决策 | 活动钣金模型判定/Finish 后普通特征子集；无活动模型失败；SPAsheet 许可。 |

#### F3-16 `PartStudio/flex_pcb_model` — Flex PCB 模型 (Flex PCB Model)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/flex_pcb_model` |
| family | F3（Flex PCB；D13 排除） |
| name | Flex PCB 模型 (Flex PCB Model) |
| 范围 | 创建柔性 PCB 模型（Convert/Thicken；厚度/材料）。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FlexPcbModelTarget`；registry contractHash `sha256:77ee84ab3b0f98dbfbedfaab536d7220355b11296f07cdf5c1bf71e24708307f`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4 钣金属性；D13 排除，未分配 N 任务；不得接线。 |
| backend | B-C4（无独立任务 ID；D13 排除；不得借用 B-130）。 |
| UI | C-C4：C-047（钣金/框架 UI；D13 排除）。 |
| 验收 | 正常：转换/加厚；厚度/材料（§3.12.16）。<br>边界：No numeric bound specified in the spec—live verification required.；厚度范围/材料集合未在规格中给出—live verification required。<br>失败：实体无效；厚度非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | N/A（D13 排除）；若重启按 P-12 重新定级。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only / excluded（D13）；本期不立项、不开工；若重启需 Owner 新项目决定与完整 AIRR。 |
| 许可/blocked-license | EXCLUDED（D13）：本期排除，不开工、不产品接线；无内核/许可接线。若重启，需 Owner 新项目决定、完整 AIRR 与独立 Legal。 |
| 开放决策 | D13 排除本期；若重启需 Owner 立项、K 0/0.5、PCB Studio 集成、许可与 schema ADR。 |

#### F3-17 `PartStudio/finish_flex_pcb_model` — 结束 Flex PCB (Finish Flex PCB Model)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/finish_flex_pcb_model` |
| family | F3（Flex PCB；D13 排除） |
| name | 结束 Flex PCB (Finish Flex PCB Model) |
| 范围 | 结束柔性 PCB 模型。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FinishFlexPcbTarget`；registry contractHash `sha256:11ad1e567f15f48800e3e2285e9d2a7ca642b3db6d99ea462a9e2615f95bc2ab`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C4 钣金属性；D13 排除，未分配 N 任务；不得接线。 |
| backend | B-C4（无独立任务 ID；D13 排除；不得借用 B-130）。 |
| UI | C-C4：C-047（钣金/框架 UI；D13 排除）。 |
| 验收 | 正常：结束 Flex PCB（§3.12.17）。<br>边界：必须有活动 Flex PCB；无额外数值参数。<br>失败：无活动 Flex PCB。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | N/A（D13 排除）；若重启按 P-12 重新定级。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only / excluded（D13）；本期不立项、不开工；若重启需 Owner 新项目决定与完整 AIRR。 |
| 许可/blocked-license | EXCLUDED（D13）：本期排除，不开工、不产品接线；无内核/许可接线。若重启，需 Owner 新项目决定、完整 AIRR 与独立 Legal。 |
| 开放决策 | D13 排除；同 Flex PCB 重启条件。 |

#### F3-18 `PartStudio/frame` — 框架 (Frame)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/frame` |
| family | F3（框架/切割清单；非 F1） |
| name | 框架 (Frame) |
| 范围 | 沿路径草图用共享截面扫掠出框架段集合；支持标准/自定义截面、路径、Merge tangent、Angle、四种角、Corner override、Limit frame ends。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FrameTarget`；registry contractHash `sha256:b07f63b878cfaf0e16ce372c5d571178894a8f8c6dcef194f0a13eb24ca89cfd`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-107（sweep）+ N-102（boolean）；门 N-010/011/012。 |
| backend | B-C4：B-131（Frame profile/path/corner/gusset/end cap/cut list；依赖 B-011/012/N-107/N-102）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：自定义截面/标准库截面；路径；Merge tangent；Angle；四种角；Corner override；Limit frame ends（§3.12.18）。<br>边界：Profile/Path 必须存在；路径必须连续。<br>失败：Profile/Path 缺失；路径不连续；角类型不支持。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 非 blocked-license：N-107（sweep）/N-102（boolean）/N-103（intersection-trim）/N-126（split）为 USE 或 LICENSE-CHECK；标准型材库内容、版本与许可另立（F-11 AIRR 开放问题）。Frame 工具本身不在 SPAsheet 门内。 |
| 开放决策 | 标准型材库/Current-Other-Libraries 的版本/权限/许可；四种角/override/limit ends 枚举；路径连续/merge tangent 校验。 |

#### F3-19 `PartStudio/frame_trim` — 框架修剪 (Frame Trim)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/frame_trim` |
| family | F3（框架/切割清单；非 F1） |
| name | 框架修剪 (Frame Trim) |
| 范围 | 按有序组或面/平面修剪框架段；支持 Opposite 与 Trim to face boundaries。 |
| contract | C-C1（唯一跨仓契约）；target DTO `FrameTrimTarget`；registry contractHash `sha256:d0492837a342204a63a71fcdb62ad461ed1205d6740b94d589966ff379e64c46`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-103（intersection/trim）+ N-126（split）；N-107（框架段依赖）；门 N-010/011/012。 |
| backend | B-C4：B-131（Frame profile/path/corner/gusset/end cap/cut list；依赖 B-011/012/N-107/N-102）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：Ordered groups；Face/Plane；Opposite；Trim to face boundaries（§3.12.19）。<br>边界：type 决定 groups 或 parts/trimTo 的条件必填。<br>失败：组无效；面无效；不可修剪。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 非 blocked-license：N-107（sweep）/N-102（boolean）/N-103（intersection-trim）/N-126（split）为 USE 或 LICENSE-CHECK；标准型材库内容、版本与许可另立（F-11 AIRR 开放问题）。Frame 工具本身不在 SPAsheet 门内。 |
| 开放决策 | Ordered groups vs Face/Plane 条件必填；Trim to face boundaries；不可修剪失败码。 |

#### F3-20 `PartStudio/gusset` — 角撑 (Gusset)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/gusset` |
| family | F3（框架/切割清单；非 F1） |
| name | 角撑 (Gusset) |
| 范围 | 在相邻框架段之间创建 Triangle/Rectangle 角撑；控制长度/厚度/位置/偏移。 |
| contract | C-C1（唯一跨仓契约）；target DTO `GussetTarget`；registry contractHash `sha256:48a4af1b95b4d21250cd5809c4235f5a5f64ff68fe8115852669ff3f143c4c0b`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-105（extrude）+ N-102（boolean）；门 N-010/011/012。 |
| backend | B-C4：B-131（Frame profile/path/corner/gusset/end cap/cut list；依赖 B-011/012/N-107/N-102）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：三角/矩形；长度/厚度；居中/对齐；偏移（§3.12.20）。<br>边界：No numeric bound specified in the spec—live verification required.；长度/厚度/偏移范围未在规格中给出—live verification required。<br>失败：圆管/角类型 None；边无效；尺寸非法。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 非 blocked-license：N-107（sweep）/N-102（boolean）/N-103（intersection-trim）/N-126（split）为 USE 或 LICENSE-CHECK；标准型材库内容、版本与许可另立（F-11 AIRR 开放问题）。Frame 工具本身不在 SPAsheet 门内。 |
| 开放决策 | 三角/矩形、长度/厚度/偏移范围未在规格给出；圆管/角类型 None 禁止；框架段选择约束。 |

#### F3-21 `PartStudio/end_cap` — 端盖 (End Cap)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/end_cap` |
| family | F3（框架/切割清单；非 F1） |
| name | 端盖 (End Cap) |
| 范围 | 为框架段端面创建端盖；支持 Match profile/Rectangle/Circle/Internal、厚度/偏移/反向、矩形角处理。 |
| contract | C-C1（唯一跨仓契约）；target DTO `EndCapTarget`；registry contractHash `sha256:2aeffa27ab243011547a0f846c15f00e215bada8d044fc661d0b8ed112cf0444`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：N-105（extrude）+ N-107（框架段）+ N-102（boolean）；门 N-010/011/012。 |
| backend | B-C4：B-131（Frame profile/path/corner/gusset/end cap/cut list；依赖 B-011/012/N-107/N-102）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：四种截面；厚度/偏移/反向；矩形角处理；Internal 偏移（§3.12.21）。<br>边界：profileType 决定 rectangle/internal 的条件字段。<br>失败：端面无效；截面不支持。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E1（native op；N 任务）+ E2（backend 真栈）+ E3（web UI 真栈）；按 P-12，E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 非 blocked-license：N-107（sweep）/N-102（boolean）/N-103（intersection-trim）/N-126（split）为 USE 或 LICENSE-CHECK；标准型材库内容、版本与许可另立（F-11 AIRR 开放问题）。Frame 工具本身不在 SPAsheet 门内。 |
| 开放决策 | 四种截面/profileType 条件字段；厚度/偏移/反向；Internal 偏移；端面无效失败码。 |

#### F3-22 `PartStudio/cut_list` — 切割清单 (Cut List)

| 字段 | 内容 |
|---|---|
| interfaceId | `PartStudio/cut_list` |
| family | F3（框架/切割清单；非 F1） |
| name | 切割清单 (Cut List) |
| 范围 | 把选定框架段生成开放复合零件与属性表；支持全选/逐选、列覆盖、表编辑。 |
| contract | C-C1（唯一跨仓契约）；target DTO `CutListTarget`；registry contractHash `sha256:d3eef112b435ed9f2c99990ea73f97b3838dcc456c2d299448324257fc62a7e7`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结或批准。 |
| kernel | N-C2：无新增内核 op；派生表依赖 N-102/N-107 的框架段。 |
| backend | B-C4：B-131（Frame profile/path/corner/gusset/end cap/cut list；依赖 B-011/012/N-107/N-102）。 |
| UI | C-C4：C-047（钣金/框架 UI）。 |
| 验收 | 正常：全选/逐选；复合零件；列覆盖；表编辑（§3.12.22）。<br>边界：frames 可为空且 selectAll=true；列覆盖必须指定 column/value。<br>失败：无框架段。<br>（registry 原样摘要；未执行、未 live 验证。） |
| 证据级 | 目标最低：E0/E1（契约/表结构）+ E2（backend 真栈）+ E3（UI 真栈）；无新增 native op。当前：未执行、无证据（catalog-only）。 |
| AIRR 状态 | catalog-only；未立项、未批准；不得替代开工前完整 AIRR。开工前按 P-13 完成该 interface 的完整 AIRR（含复用矩阵、跨仓影响、回滚）；新契约/schema/native/迁移需 ADR。 |
| 许可/blocked-license | 无新增内核授权门：cut list 是派生表/元数据，依赖 N-102/N-107 的框架段；表/复合零件/权限与标准库许可待定，仍按 LICENSE-CHECK 管理。 |
| 开放决策 | selectAll/逐选、列覆盖 column/value 校验；复合零件/BOM 关系；表编辑/权限与派生视图定位。 |

## 4. 横切约束与任务映射

### 4.1 内核任务映射（N-C2/N-C3/N-C4）

| N 任务 | 内容 | 本目录使用 | License/Disposition |
|---|---|---|---|
| N-109 | Cover/fill（basic/advanced） | F2-01 boundary、F2-02 fill | LICENSE-CHECK；Advanced Covering 子项 LICENSE-GAP / blocked-license |
| N-115 | Offset body/faces/edges | F2-03 offset_surface | LICENSE-CHECK；SPAoff 未授权/未查清部分 blocked-license |
| N-123 | HLC unfold/wrap/snap/compare | F3-01..F3-15（经 N-133） | LICENSE-GAP / blocked-license |
| N-130 | 曲线 3D spline/bridging/composite/edit | F2-08..F2-11 | LICENSE-CHECK；SPAcs 路径 blocked-license |
| N-131 | 曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing | F2-07、F2-12..F2-18 | LICENSE-CHECK；SPAcs 路径 blocked-license |
| N-132 | 曲面 boundary/ruled/trim/extend/offset/constrained | F2-01..F2-06 | LICENSE-CHECK；offset 子项未查清前 blocked-license |
| N-133 | 钣金 unfold/flat pattern（HLC） | F3-01..F3-15 | LICENSE-GAP / blocked-license |
| N-134 | Imprint/emboss | **不用于 F2/F3**（属 S2/F1 邻近域） | 不在本目录虚构映射 |
| N-135 | Polyhedral modeling（Polyhedra） | F2-04 constrained_surface 的网格路径 | LICENSE-CHECK（新增暴露待 L-03/L-05） |
| N-102/N-103/N-105/N-107/N-126 | Boolean/intersection-trim/extrude/sweep/split | F3-18..F3-22 框架/切割清单 | USE 或 LICENSE-CHECK（按 N 任务） |

> N-134（imprint/emboss）不归 F2/F3；N-136（external thread）归 F1，不归 F3。不得把“N-130..N-135”当作可随意套用的范围。C-C0 对 F3 框架/切割清单只给 N-C2 包；本表按 P-02 任务语义列出候选 N-107/N-102/N-103/N-105/N-126，最终映射以 ADR/AIRR 为准。N-135 对 constrained_surface 是候选网格路径，尚待 ADR/许可确认；未确认前不得当作已授权内核路径。

### 4.2 后端任务映射（B-C4：B-126..B-132）

| B 任务 | WBS 摘要 | 本目录行 | 说明 |
|---|---|---|---|
| B-126 | Surface boundary/fill | F2-01、F2-02 | 依赖 B-011/012/N-109/N-132 |
| B-127 | Surface offset/ruled/trim/constrained | F2-03..F2-06 | 依赖 B-011/012/N-132（offset 子项另受 N-115 门） |
| B-128 | 曲线 3D spline/bridging/composite/edit | F2-08..F2-11 | 依赖 B-011/012/N-130 |
| B-129 | 曲线 intersection/isocline/isoparametric/offset/projected/trim/pattern/routing | F2-07、F2-12..F2-18 | 依赖 B-011/012/N-131 |
| B-130 | 钣金 model/bend/flange/hem/jog/relief/tab/loft/finish | F3-01..F3-15 | 依赖 B-011/012/N-133；WBS 标签列举子集，同包覆盖 F3 钣金 15 行；严格 blocked-license |
| B-131 | Frame profile/path/corner/gusset/end cap/cut list | F3-18..F3-22 | 依赖 B-011/012/N-107/N-102 |
| B-132 | MBD/PMI annotations | **不用于 F2/F3** | 本目录不虚构映射 |

> F3-16/F3-17（Flex PCB，D13）**没有**独立 B 任务；不得借用 B-130。B-C4 是包，`B-126..B-132` 是任务范围；B-132 是 MBD/PMI，不在本目录。

### 4.3 UI 映射（C-C4：C-046/C-047）

- **C-046（曲面/曲线 UI）**：F2 全部 18 行。
- **C-047（钣金/框架 UI）**：F3 全部 22 行（含 D13 排除项的占位，不实现）。
- C-C4 是包；C-046/C-047 是 WBS 任务。UI 证据按 P-12 需 E3 真栈，jsdom 不算。

### 4.4 后端执行约束（P-04）

- 单一写管道：参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；直改只走 `EditTools.startCommand` + 标准 IPC；AI 复用同一 `toolId`/事务/审计。
- 单一有序执行：`historyPosition` 为唯一执行序；DAG 只做依赖/cycle/dirty/失效校验；不做第二套求值。
- params 是事实源：几何/显示是求值产物；不写第二份几何 stream。
- preview=commit 同一路径；提交在 `BriefcaseTxns` 内；失败零写；无假成功 no-op；undo/redo 覆盖整组。
- 读面不写：`getFeatureTree`/`getHistoryTree` 不触发 rebuild/写事务。
- 当前 v1 仍是产品默认写路径；FeatureOp v2/多输出产品 evaluator 未实现；`feature-executor.ts` 只是 shared 参考模型，不是产品 evaluator。

### 4.5 证据级（P-12）

- 本目录的全部行均为 catalog-only：**未执行任何 E0/E1/E2/E3/E4 证据**；不得写“测试绿”“已支持”。
- 目标最低：native op E1 + backend E2 + web UI E3；E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收，实现 Owner 不能自证；jsdom/StandaloneDb 不能替代 E2/E3。
- 严格 blocked-license 行：Legal 前只允许 E0/E1 负例/fail-closed；E2/E3 不得用于 conformance；不得计入 `supported`/`full`。
- `docs/parity/CAPABILITY-LEDGER.md` 是能力状态的唯一权威（当前 full=0）；C-C0/C-002 的 `covered` 只是计划覆盖。

### 4.6 许可与 Legal 规则

- `SPAsheet`：LICENSE-GAP → **blocked-license**；F3 钣金 15 行全部受限。
- HLC（N-123/N-133）：LICENSE-GAP → **blocked-license**；覆盖钣金 unfold/flat pattern 与 unfold/wrap/snap/compare。
- Advanced Covering（N-109 子项）：LICENSE-GAP → **blocked-license**；Fill 的 advanced 子项确定受限；Boundary 若复用该子项同样受限，若只走 N-132 主路径则按 LICENSE-CHECK。basic cover/fill 仍为 LICENSE-CHECK。
- SPAoff/offset（N-115/N-132）：LICENSE-CHECK；未授权/未查清部分 **blocked-license**。
- SPAcs（N-130/N-131）：LICENSE-CHECK；未授权路径 **blocked-license**。
- 未授权能力不得以应用层近似实现替代；不得因“编译通过/ctest 通过/模块存在”推断为已授权或 supported；不得进入 conformance 退出标准或 baseline v1 交付集。
- Legal 前只允许稳定 `blocked-license`/`blocked-kernel` 错误、零 native op、零写、负例登记；不得产品接线。

### 4.7 完整 AIRR 必填（P-13）

每个 interface 开工前至少补齐：接口身份（interfaceId/name/family/C-C0 行/registry 版本）；用户语义（Onshape 参考/输入输出/预览/错误）；参数/DTO（类型/单位/默认/校验/表达式/manifest）；几何/内核（ACIS 模块/API 家族/PSBRep op/License 处置）；身份/历史（FeatureInstanceId/OutputRef/端口/historyPosition/失效/重算）；事务/undo（标准工具基类/FeatureOp/直改/receipt/失败零写）；权限/审计（ACL/租户/actor/AI-HITL）；测试/证据（单元/契约/真栈/e2e/DS oracle/红测试）；AI 工具（toolId/schema/HITL，如适用）；发布/回退（版本/门/default off/迁移/回滚）。

### 4.8 任务归属（P-15/WBS）

| 范围 | 槽位/包 | 任务 |
|---|---|---|
| F2 曲面/曲线内核 | N2/N3 | N-109/N-132（N2）；N-130/N-131/N-135（N3）；N-115/N-123（N3） |
| F2 后端 | B3/B-C4 | B-126..B-129 |
| F2 UI | C4/C-C4 | C-046 |
| F3 钣金内核 | N3 | N-133（+N-123），严格 blocked-license |
| F3 框架内核 | N2 | N-107/N-102/N-103/N-126 |
| F3 后端 | B3/B-C4 | B-130（钣金 15 行）、B-131（框架 5 行） |
| F3 UI | C4/C-C4 | C-047 |
| 证据 | Q1/P-12 | E2/E3 独立 runner/QA 签收 |

## 5. 开放决策汇总

1. **registry 和解**：126/122/153 仍未和解（reconciliation=unreconciled）；C-001/X-010 的行内容冻结未完成；本目录不改变 ID。
2. **FeatureOp v2 产品化**：B-010/B-011/B-012 未实现；v1 仍是默认写路径；B-126..B-131 不能绕过 evaluator 直接写几何。
3. **paramsVersion=0**：全部 40 行的默认/枚举/单位/禁用条件未被 live UI 冻结；F3 的 NR-001/NR-002/NR-003 仍 open；不得把 registry 摘要当冻结规格。
4. **许可结论**：SPAsheet/HLC/Advanced Covering/SPAoff/SPAcs 的 Legal 书面结论与 Register 关闭；严格 15 行 blocked，条件 14 行子项 blocked，另有 9 行为主路径 LICENSE-CHECK（含条件子项风险）；未关闭前不得产品接线。
5. **输出/身份/历史/undo**：`ports=[]`；`OutputRef`/`OutputRevision`/多输出 evaluator 未实现；F2/F3 的输出身份、下游关联与 undo 语义待 P-04/D-01/D-02。
6. **标准库**：Form 库、Frame profile 库、Cut list 表/复合零件的内容、版本、权限与许可（F-11 开放问题）。
7. **Flex PCB（D13）**：本期排除；若重启需 Owner 新项目决定、K 0/0.5、PCB Studio 集成、独立 Legal 与完整 AIRR。
8. **UI 1:1**：W0-B F-10-01/02、F-11-01..03 的 live 字段/默认/禁用/预览/失败尚未采集；未 accepted 前不得标 `F`。
9. **证据执行**：E2/E3 未运行；Q1/独立 runner/隔离栈资源未排期；`supported` 需不可伪造的 E2/E3 + evidenceId。
10. **P-17/P-18**：多用户/ACL/DR/HA/发布硬化延后；不迁移/不回填；本目录不承诺产品发布或数据迁移。

## 6. 不宣称与 Gate 基线

- 不宣称任何 F2/F3 interface 已 supported、已实现、已产品启用、已批准或已冻结。
- 不宣称本目录是完整 AIRR/ADR/CCB/ARB/Legal 结论；不替代逐项 AIRR。
- 不宣称 `covered` 等于任务完成或验收证据；不宣称能力账本 `full>0`。
- 不宣称任何 native op、FeatureType、RPC/schema、UI、迁移或发布已接线。
- 不改变 Gate 基线：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**。
- 编制说明：本目录为只读规划文档；未修改产品代码，未 commit/push。

## 附录 A：40 项计数自检

| family | 序号范围 | 数量 | registry 对账 |
|---|---|---:|---|
| F2 | F2-01..F2-18 | 18 | 与 `part-studio-interface-registry.json` F2=18 一致 |
| F3 | F3-01..F3-22 | 22 | 与 registry F3=22 一致（含 D13 排除 2） |
| **合计** | — | **40** | 唯一 ID 40；无新增/无遗漏 |

**F2 ID（18）**：`PartStudio/boundary_surface`、`PartStudio/fill`、`PartStudio/offset_surface`、`PartStudio/constrained_surface`、`PartStudio/ruled_surface`、`PartStudio/mutual_trim`、`PartStudio/curve_pattern`、`PartStudio/3d_fit_spline`、`PartStudio/bridging_curve`、`PartStudio/composite_curve`、`PartStudio/edit_curve`、`PartStudio/intersection_curve`、`PartStudio/isocline`、`PartStudio/isoparametric_curve`、`PartStudio/offset_curve`、`PartStudio/projected_curve`、`PartStudio/routing_curve`、`PartStudio/trim_curve`

**F3 ID（22）**：`PartStudio/sheet_metal_model`、`PartStudio/sheet_metal_bend`、`PartStudio/sheet_metal_bend_relief`、`PartStudio/sheet_metal_corner`、`PartStudio/sheet_metal_corner_break`、`PartStudio/sheet_metal_flange`、`PartStudio/sheet_metal_form`、`PartStudio/sheet_metal_hem`、`PartStudio/sheet_metal_jog`、`PartStudio/sheet_metal_joint`、`PartStudio/sheet_metal_loft`、`PartStudio/sheet_metal_make_joint`、`PartStudio/sheet_metal_tab`、`PartStudio/sheet_metal_table`、`PartStudio/finish_sheet_metal_model`、`PartStudio/flex_pcb_model`、`PartStudio/finish_flex_pcb_model`、`PartStudio/frame`、`PartStudio/frame_trim`、`PartStudio/gusset`、`PartStudio/end_cap`、`PartStudio/cut_list`

**blocked-license 行数**：严格 **15**（F3-01..F3-15，SPAsheet/HLC）；条件 **14**（F2-02、F2-03、F2-07..F2-18，Advanced Covering/SPAoff/SPAcs）；主路径 LICENSE-CHECK、含条件子项风险 **9**（F2-01、F2-04..F2-06、F3-18..F3-22）；D13 排除 **2**；合计 **40**。

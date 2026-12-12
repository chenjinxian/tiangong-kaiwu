# AIRR 卷 — F2 曲面/曲线族·曲线 B 卷（9 项，2026-12-12）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

- 标题：F2 曲面/曲线族·曲线 B 卷 — Composite / Edit / Intersection / Isocline / Isoparametric / Offset / Projected / Routing / Trim Curve
- 日期：2026-12-12
- Owner：Owner 文档/方向批准（2026-12-12 第二轮）；**Draft / Proposed；无正式签字栏**
- 关联需求：Onshape 全量能力对齐（F2 曲线族）；C-C0/registry F2 曲线行；WBS 附录 A/B（N-C4、B-C4、C-C4）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、`luban-cad/packages/{editor,viewer}`、私有 `luban-backend/modeling-server`（仓外）、`imodel-native`（仓外私有）；`itwinjs-core` 预期不改
- 是否需要 ADR：**是**。任何新 FeatureType / target DTO / paramsVersion / native op / manifest 条目 / UI 暴露 / 许可处置，均须先有 ADR，并按 P0-04、P0-07、P0-09 与 CCB/ARB/Legal 流程推进；本卷不是 ADR
- 文档类型：**完整 AIRR 卷草案（逐接口 17 字段 + 任务覆盖）**；Draft / Proposed；**不是批准、不是实现、不是验收证据、不是接口冻结、不是发布记录**

> **状态：Draft / Proposed；catalog-only + 逐接口 AIRR 草案；未立项、未批准、未实现、未冻结、未验收、未发布。**
>
> 本卷不替代每项开工前按 P-13/P0-04 完成的完整 AIRR 评审与批准；不替代复用矩阵、跨仓影响、ADR、CCB/ARB、Legal/许可结论；不改变任何 Gate、Stage、Release、产品默认或能力账本状态。
>
> **Gate 基线（2026-12-12）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径；shared 1.92 为 Proposed（CCB-20261211-003 未签；`INTERFACE-FREEZE-MATRIX` 存在 Proposed/未签条目冲突，在正式冻结记录统一前保守视为未冻结）。
>
> **许可基线**：本卷 9 项的行级许可门全部为 **条件 BLOCKED-LICENSE（SPAcs 未授权路径）**；内核主路径为 N-130/N-131 LICENSE-CHECK；**严格 blocked-license = 0**。Legal/Register 书面结论关闭前，只允许 E0/E1 fail-closed/负例（稳定 `blocked-license`、零 native op、零写）；不得产品接线、不得计入 conformance/baseline v1、不得宣称 supported/full/已实现。
>
> **文件头计数（先读）**：
> - 条目：**9**（全部 F2 曲线；F2 曲面 **0**；F1 **0**、F3 **0**）；对应目录 F2-10..F2-18；F2 全量 18，另 9 项 F2-01..F2-09 在 F2-A 卷。
> - 许可行数：**9 行** = **条件 BLOCKED-LICENSE 9 行**（全部 SPAcs）+ **行级已查清 LICENSE-CHECK 0 行**；内核主路径 LICENSE-CHECK **9**；严格 blocked（整行）**0**；EXCLUDED **0**；合计 **9 行**。
> - blocked-license 计数：**条件 9**；**严格 0**；USE 子项 **2**（N-103 在 F2-B-03/F2-B-09，不改变行级条件 blocked）。
> - NO-FINE-TASK：**9**（逐 interface 专属细任务 **0/9**；组级共享任务覆盖 **9/9**；Solver 专属 **0/9**；AI 专属 **0/9**）。
> - 证据/实现/批准：**0 / 0 / 0**；能力账本 `full=0`；无 `supported`、无 `full`、无 frozen 声明。
> - **文件头索引（9 项）**：`PartStudio/composite_curve` / `PartStudio/edit_curve` / `PartStudio/intersection_curve` / `PartStudio/isocline` / `PartStudio/isoparametric_curve` / `PartStudio/offset_curve` / `PartStudio/projected_curve` / `PartStudio/routing_curve` / `PartStudio/trim_curve`。
> - 索引表：§0.2；许可分布：§0.3；字段/证据计数：§0.4；共享基线：§2；逐项：§3.1..§3.9；覆盖/缺口：§4；测试证据：§5；回滚/发布：§6；开放决策：§7；不宣称：§8；评审结论：§9。

---

## 0. 头部计数、索引与许可行数

### 0.1 头部计数

| 计数项 | 值 | 说明 |
|---|---:|---|
| 本卷条目总数 | **9** | 逐项 §3.1–§3.9 |
| F2 曲线条目 | **9** | 全部 `family=F2`；**F1=0、F3=0** |
| F2 曲面条目 | **0** | 曲面 6 项不在本卷 |
| target DTO 数 | **9** | registry `targetDto` 名称；非 shared 已实现类型 |
| contractHash 数 | **9** | registry 行哈希；不是接口冻结/批准 |
| paramsVersion=0 | **9** | 字段默认/枚举/单位/禁用条件未冻结 |
| definitionVersion=0 | **9** | 定义版本未冻结 |
| ports=[] | **9** | OutputRef/OutputRevision/多输出未定义 |
| 严格 BLOCKED-LICENSE | **0** | 无整行 LICENSE-GAP |
| 条件 BLOCKED-LICENSE（SPAcs） | **9** | 未授权路径 fail-closed |
| 内核主路径 LICENSE-CHECK | **9** | N-130/N-131；行级许可门仍为条件 BLOCKED-LICENSE（SPAcs） |
| 行级 LICENSE-CHECK（已查清主路径行） | **0** | 按目录/F2-A 口径，9 行均归条件 blocked |
| EXCLUDED（D13 等） | **0** | 不适用 |
| NO-FINE-TASK（逐接口） | **9** | 仅有组级任务，无逐接口专属任务 |
| 组级任务覆盖 | **9** | N-130/N-131、B-128/B-129、C-046 |
| 已执行 E0/E1/E2/E3 证据 | **0** | 未运行测试/构建/真栈 |
| evidenceId | **0** | 无证据记录 |
| 已批准 / 已实现 / supported / full | **0** | 不得宣称 |

### 0.2 索引（9 项，逐项必达）

| 卷序 | 目录号 | interfaceId | 名称 | target DTO | kernel | backend | UI | 许可门 | 专属细任务 |
|---|---|---|---|---|---|---|---|---|---|
| F2-B-01 | F2-10 | `PartStudio/composite_curve` | 复合曲线 (Composite Curve) | `CompositeCurveTarget` | N-C4 / N-130 | B-C4 / B-128 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |
| F2-B-02 | F2-11 | `PartStudio/edit_curve` | 编辑曲线 (Edit Curve) | `EditCurveTarget` | N-C4 / N-130 | B-C4 / B-128 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |
| F2-B-03 | F2-12 | `PartStudio/intersection_curve` | 交线 (Intersection Curve) | `IntersectionCurveTarget` | N-C4 / N-131 + N-103 | B-C4 / B-129 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |
| F2-B-04 | F2-13 | `PartStudio/isocline` | 等倾线 (Isocline) | `IsoclineTarget` | N-C4 / N-131 | B-C4 / B-129 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |
| F2-B-05 | F2-14 | `PartStudio/isoparametric_curve` | 等参曲线 (Isoparametric Curve) | `IsoparametricCurveTarget` | N-C4 / N-131 | B-C4 / B-129 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |
| F2-B-06 | F2-15 | `PartStudio/offset_curve` | 偏移曲线 (Offset Curve) | `OffsetCurveTarget` | N-C4 / N-131 | B-C4 / B-129 | C-C4 / C-046 | 条件 blocked（SPAcs；非 SPAoff） | NO-FINE-TASK |
| F2-B-07 | F2-16 | `PartStudio/projected_curve` | 投影曲线 (Projected Curve) | `ProjectedCurveTarget` | N-C4 / N-131 | B-C4 / B-129 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |
| F2-B-08 | F2-17 | `PartStudio/routing_curve` | 布线曲线 (Routing Curve) | `RoutingCurveTarget` | N-C4 / N-131 | B-C4 / B-129 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |
| F2-B-09 | F2-18 | `PartStudio/trim_curve` | 修剪曲线 (Trim Curve) | `TrimCurveTarget` | N-C4 / N-131 + N-103 | B-C4 / B-129 | C-C4 / C-046 | 条件 blocked（SPAcs） | NO-FINE-TASK |

> 目录号沿用 `AIRR-CATALOG-SURFACE-SHEET-2026-12-12.md` 的 F2-10..F2-18 编号；本卷不新增、不删除 registry ID。F2 其余 3 个曲线行（`curve_pattern`、`3d_fit_spline`、`bridging_curve`）与 6 个曲面行不在本卷；它们仍是 F2，不得因本卷未列而改归 F1/F3。

### 0.3 许可行（9 行）

| 卷序 | interfaceId | 内核主路径 Disposition | 严格 blocked | 条件 blocked（SPAcs，行级） | 允许工作（许可关闭前） | 禁止 / 不计入 |
|---|---|---|---|---|---|---|
| F2-B-01 | `PartStudio/composite_curve` | N-130 LICENSE-CHECK | 否 | **是** | E0/E1 fail-closed/负例、登记 | 产品接线、UI/API/native 暴露、conformance、baseline v1、supported |
| F2-B-02 | `PartStudio/edit_curve` | N-130 LICENSE-CHECK | 否 | **是** | E0/E1 fail-closed/负例、登记 | 同上；不得编辑下游/写库 |
| F2-B-03 | `PartStudio/intersection_curve` | N-131 LICENSE-CHECK；N-103 USE | 否 | **是** | E0/E1 fail-closed/负例、N-103 已查清部分登记 | 同上；不得把 N-103 USE 扩张到 N-131 的 SPAcs 路径 |
| F2-B-04 | `PartStudio/isocline` | N-131 LICENSE-CHECK | 否 | **是** | E0/E1 fail-closed/负例、登记 | 同上；不得 split 写面身份 |
| F2-B-05 | `PartStudio/isoparametric_curve` | N-131 LICENSE-CHECK | 否 | **是** | E0/E1 fail-closed/负例、登记 | 同上 |
| F2-B-06 | `PartStudio/offset_curve` | N-131 LICENSE-CHECK | 否 | **是** | E0/E1 fail-closed/负例、登记 | 同上；不得混用 N-115/SPAoff 的处置 |
| F2-B-07 | `PartStudio/projected_curve` | N-131 LICENSE-CHECK | 否 | **是** | E0/E1 fail-closed/负例、登记 | 同上 |
| F2-B-08 | `PartStudio/routing_curve` | N-131 LICENSE-CHECK | 否 | **是** | E0/E1 fail-closed/负例、登记 | 同上 |
| F2-B-09 | `PartStudio/trim_curve` | N-131 LICENSE-CHECK；N-103 USE | 否 | **是** | E0/E1 fail-closed/负例、N-103 已查清部分登记 | 同上；不得把 N-103 USE 扩张到 N-131 的 SPAcs 路径 |

**许可行计数**：共 **9 行**；条件 blocked-license **9**；严格 blocked-license **0**；行级已查清 LICENSE-CHECK **0**；内核主路径 LICENSE-CHECK **9**（N-130/N-131，不等于行级已查清）；USE 子项 **2**（N-103 出现在 F2-B-03/F2-B-09）；EXCLUDED **0**。

### 0.4 字段覆盖与证据计数

| 字段/证据组 | 覆盖 | 说明 |
|---|---|---|
| P-13 十项（接口身份/用户语义/参数 DTO/几何内核许可/身份历史/事务 undo/权限审计/测试证据/AI 工具/发布回退） | 9/9 × 10/10 | 逐项在 §3 表中 |
| 补充字段（状态范围、参考验收、solver、版本 default off、回滚、开放决策、任务覆盖） | 9/9 | 同上 |
| E0 契约/DTO/字段 | 0/9 已执行 | 目标要求，非现状 |
| E1 native op / ctest / 握手 | 0/9 已执行 | native 基线 2/39，不等于本条已支持 |
| E2 后端真栈 | 0/9 已执行 | FeatureOp/事务/保存重开/冷重建均未跑 |
| E3 Web UI 真栈 | 0/9 已执行 | jsdom 不算 |
| 证据记录（commit SHA/bundle hash/addon digest/compose/端口/日志/trace/runner/签收） | 0/9 | 无 evidenceId |

---

## 1. 依据、范围与边界

### 1.1 依据（本卷只引用公开/脱敏材料）

- `docs/architecture/AIRR-TEMPLATE.md`（AIRR 模板：目标/复用/跨仓/事务/安全/测试/回滚/评审）。
- `docs/architecture/AIRR-CATALOG-SURFACE-SHEET-2026-12-12.md`（F2 18 行目录、F2-10..F2-18 逐项目录、许可门图例）。
- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`（2026-12-11；147 行；F2 18/18 covered；**covered 只是计划覆盖，不是实现/验收证据**）。
- `docs/parity/part-studio-interface-registry.json`（registryVersion 0.1.0；F2=18；本卷 9 行 `paramsVersion=0`、`definitionVersion=0`、`ports=[]`；`reconciliation=unreconciled`）。
- `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md`（N-C4/N-130/N-131；License/Disposition：USE / LICENSE-CHECK / LICENSE-GAP / PLATFORM-CONFLICT）。
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`（FeatureOp/ordered evaluator/undo/失败零写；v1 默认、v2 未启用）。
- `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md`（C-046 曲面/曲线 UI；E3 真栈；jsdom 不算）。
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`（E0–E4、Q1/独立 runner、证据记录 schema、CAPABILITY-LEDGER full=0）。
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`（N-130/N-131、B-128/B-129、C-046 槽位与证据等级）。
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（WBS 附录 A/B：N-C4、B-C4、C-C4；任务级参考清单；无逐接口细任务）。
- `docs/architecture/AIRR-CATALOG-CROSS-2026-12-12.md` §7 开工前检查清单（完整 AIRR 十项、复用矩阵、跨仓、回滚、证据、任务归位、许可门、HITL、排除项）。

### 1.2 范围（9 项，逐项）

本卷只覆盖以下 **9 个 F2 曲线 interface**：

1. `PartStudio/composite_curve`
2. `PartStudio/edit_curve`
3. `PartStudio/intersection_curve`
4. `PartStudio/isocline`
5. `PartStudio/isoparametric_curve`
6. `PartStudio/offset_curve`
7. `PartStudio/projected_curve`
8. `PartStudio/routing_curve`
9. `PartStudio/trim_curve`

### 1.3 明确非目标与防混淆

- **不是 F1**：本卷不是 Extrude/Revolve/Sweep/Loft/Thicken/Enclose/Fillet/Shell/Draft/Rib/Pattern/Mirror/Boolean/Split/Transform/Plane/Helix/Mate Connector/Derived/Composite Part 等 33 个实体特征（F1）。
- **不是 F3**：本卷不是钣金 15 项、Flex PCB 2 项（D13 排除）、框架/切割清单 5 项（F3）。
- **不是曲面**：`boundary_surface`、`fill`、`offset_surface`、`constrained_surface`、`ruled_surface`、`mutual_trim` 是 F2 曲面 6 项，不在本卷。
- **不是 F2 其余 3 个曲线**：`curve_pattern`（F2-07）、`3d_fit_spline`（F2-08）、`bridging_curve`（F2-09）不在本卷；仍属 F2，不得改归 F1/F3。
- **关键辨析**：
  - `PartStudio/offset_curve`（F2-15，N-131 曲线路径）≠ `PartStudio/offset_surface`（F2-03，N-C3/N-115/N-132 曲面路径）；不得把 SPAoff/N-115 的处置套到本卷 F2-B-06。
  - `PartStudio/trim_curve`（F2-18，N-131 曲线 trim + N-103）≠ `PartStudio/mutual_trim`（F2-06，N-C2/N-103/N-132 曲面互剪）。
  - `PartStudio/isocline`（F2-13，等倾线）≠ `PartStudio/draft`（F1，拔模）；MAP WBS 的 F-03 是 isocline 风险 spike，不是本卷的接口实现任务。
  - `PartStudio/edit_curve`（F2-11，曲线 Approximate/Elevate/Planarize/控制点）≠ 草图编辑工具（S2/C-032）。
  - `PartStudio/routing_curve`（F2-17，多点 3D 路径）≠ F1 `Sweep`（N-107/B-103）或 `Helix`（B-147）；本卷只走 N-131 曲线路径。
  - `PartStudio/intersection_curve`（F2-12，两组曲面/面/平面/零件交线）≠ Sketch/intersection（S2 草图外部引用）≠ F1 Boolean/Split。

### 1.4 证据与状态口径

- registry 的 `evidenceStatus=doc-explicit` 仅表示文档有明示描述，**不是 live 验证、不是实现、不是验收**；9 行的 `defaultsEvidence` 均要求 live UI capture 后 `paramsVersion` 才可前进。
- 本卷未执行任何测试/构建/ctest/StandaloneDb/真栈/UI/发布命令；无截图/DOM/日志/trace/证据记录。
- C-C0 的 `covered`、registry 的 `doc-explicit`、WBS 的组级任务覆盖、catalog 的目录登记，均**不等于** supported/full/任务完成/验收通过。
- 任何“supported/full/已实现/已验收/已发布”声明，必须有 CAPABILITY-LEDGER 行状态 + E2/E3 真栈证据 + evidenceId；本卷不提供。

---

## 2. 共享基线（9 项共用）

> 本节是 9 项共用的契约、写管道、身份、事务、权限、证据、AI、许可、版本与回滚基线；逐项差异在 §3 表中覆盖。

### 2.1 契约与版本

- **唯一跨仓契约**：C-C1。9 个 target DTO 名称来自 registry，**不是 shared 已发布类型**；不得据此声明 DTO 已存在、已导出、已冻结。
- **contractHash**：9 行均为 registry 行哈希（逐项见 §3），不是接口冻结、不是评审批准、不是 manifest 冻结。
- **paramsVersion=0 / definitionVersion=0**：字段默认、枚举、单位、条件必填、禁用条件均未被 live UI 证据冻结；任何默认推断都是开放决策。
- **ports=[]**：输出端口、`OutputRef`、`OutputRevision` 未定义；多输出 evaluator 未实现（P-04）。
- **registry 状态**：registryVersion 0.1.0；F2 `needs-review=0`；`reconciliation=unreconciled`（126/122/153 未和解）；本卷不改变 registry 行内容。
- **shared 1.92**：`CONTRACT-CHANGE-BOARD` 记录 CCB-20261211-003 为 Approved default-off，而 `INTERFACE-FREEZE-MATRIX` 存在 Proposed/未签条目冲突；在正式冻结记录统一前，本卷按“状态冲突未统一、保守视为未冻结”处理，不宣称已冻结。
- 新增/修改 DTO、manifest、params、FeatureType、native op，必须 ADR + CCB/ARB + shared→backend→web 同批发布；不得并行 REST DTO。

### 2.2 写管道与事务/undo

- **唯一写管道**：实现时只能走 `LubanFeatureRpcInterface` FeatureOp → 单一 ordered evaluator → `BriefcaseTxns`/`saveChanges`；禁止第二套建模 API、自管 undo 或前端合成身份。
- **现状**：v1 仍是产品默认写路径；v2 信封 internal/test-only；产品多输出 evaluator **未实现**；`getHistoryTree` default off；`getFeatureTree` 仍是唯一产品树。
- **事务语义**：preview 与 commit 同一代码路径；只有 commit 持久化；失败零写、无半成功、无“假成功 no-op”；一次操作一个 undo group；冷重建按 historyPosition 重放；失败 fail-closed。
- **不可逆/破坏性操作**：本卷的 `edit_curve`、`isocline(split=true)`、`offset_curve(trim/split)`、`trim_curve` 具有破坏性或下游影响，必须遵守 P0-10：预览→确认→提交 + 审计；不得静默不可逆。
- **只读面**：`getFeatureTree`/`getHistoryTree` 不得隐式触发 rebuild/写事务；本卷不新增读 API。

### 2.3 身份、历史与 ports

- **事实源**：iModel/BIS + `params` 是模型事实源；曲线几何是求值产物；不得把同一曲线既存 params 又存 native geometry stream（P0-06）。
- **历史**：线性 `historyPosition` 是唯一执行序；DAG 只做依赖/cycle/dirty/失效校验；不做第二套求值。
- **身份**：FeatureInstanceId、TopologyRef、OutputRef、OutputRevision 的持久化/投影未在本卷定义；不得读时合成 ID；下游关联（尤其 `edit_curve` 的“保持下游关联”）需要持久拓扑引用，当前未实现。
- **ports**：9 项均 `ports=[]`；单/多输出、输出修订、body/curve 生命周期均未定义。
- **v2 读面**：1.92 typed rows/`getHistoryTree` 仍 Proposed/未签/default off；本卷不依赖、不宣称。

### 2.4 权限与审计

- **PDP/PEP**：Hub 是 PDP；modeling-server/worker/storage 每个入口是 PEP；禁止服务账号直通用户路径。
- **身份绑定**：actor、groupId、幂等键由服务端绑定；不信任客户端伪造；AI 操作必须有真实用户归因。
- **写租约**：当前单写租约 + 单 briefcase 只支持单写者；多用户承诺前必须先做会话隔离（per-session IPC/briefcase/Editor/undo）。
- **审计**：每次提交产生 receipt/OpLog/audit 记录；破坏性操作（edit/trim/split）记录 before/after、选择集、参数摘要与失败原因；证据 append-only、可复核。
- **许可门**：blocked-license/未授权路径在 native/服务入口 fail-closed（稳定错误码、零 native op、零写），并记录拒绝审计；不得以应用层近似实现绕过。
- 本卷当前无产品入口、无实现、无审计记录。

### 2.5 测试与证据基线

- **等级**：E0 单元/契约；E1 组件/StandaloneDb/native op；E2 真栈隔离；E3 端到端 UI/Agent；E4 工业/发布。本卷 9 项目标最低见 §3 与 §5。
- **强制规则**（P-12）：
  - E1 StandaloneDb 不是真栈，不能替代 E2/E3；jsdom/mock 也不是 E2/E3。
  - `supported` 必须附不可伪造的 E2/E3 真栈证据；本卷当前最高只能到 `catalog-only/planned`。
  - E2/E3 由 Q1 或独立 runner 在隔离栈执行；实现 Owner 不能自证。
  - 证据记录必填：evidenceId、level、taskId/capabilityId、repo/package、commitSha（dirty=false）、bundleHash、nativeAddonDigest（条件；基线 2/39）、composeProject、ports、volumes/seed、artifactMode、command/testIds、redTestIds、logs/screenshots/trace、runner/signer、timestamp/result、environment。
  - 红测试必须登记 ID 并保留日志/trace；不得静默跳过。
- **现状**：0/9 执行；0 evidenceId；无红测试记录；无 native/artifact 证据；不宣称任何 supported。
- **artifact-mode**：editor/backend/native 变更必须做产物模式冒烟（E2）；web 需重建；viewer `dist` 一致性必须检查；native 握手必须 exact 2/39。

### 2.6 AI 与 HITL

- AI/MCP/Harness **只能复用现有 toolId/FeatureOp**；禁止第二套建模 API、禁止自管状态机、禁止绕过事务/权限/许可门。
- MCP schema 由 manifest/tool spec 生成（C-007/C-009），本卷尚无 schema；不得手写第二套参数。
- **HITL**：预览→确认→提交；拒绝/失败可见；AI 不得自动提交破坏性操作；破坏性操作必须明确用户确认并审计。
- 本卷 9 项虽多为“创建型”，仍须预览/确认；`edit_curve`/`isocline split`/`offset trim`/`trim_curve` 必须强 HITL，且展示下游影响。
- blocked-license 路径对 AI 返回稳定 `blocked-license`，不得重试为近似实现，不得静默降级。

### 2.7 许可与 Disposition（共享口径）

| Disposition | 本卷适用 | 允许 | 禁止/不计入 |
|---|---|---|---|
| USE | N-103（intersection/trim 内核基础）；仅 F2-B-03/F2-B-09 的子项 | 已登记基线内工作、负例 | 不得扩张到 SPAcs/N-131 未授权路径；不等于 Legal 已确认 |
| LICENSE-CHECK | N-130（composite/edit）；N-131（其余 7 项曲线路径） | 查核、负例、已登记基线内工作 | 书面结论/Register 关闭前不计入 conformance |
| LICENSE-GAP / blocked-license | SPAcs 未授权路径（条件） | 只允许 fail-closed/负例（稳定 `blocked-license`、零 native op、零写） | 产品接线、UI/API/native 暴露、conformance 退出标准、baseline v1、应用层近似替代 |
| PLATFORM-CONFLICT | 不适用 | — | 不得引入 SPApart/SPAasm/SPApid/rbase 平台职责 |

- **本卷 9 项均为条件 BLOCKED-LICENSE**；License/Register/Legal 关闭前，任何一项都不得标 supported/full，不得进入 baseline v1 交付集。
- **N-132..N-135 不在本卷消费**：N-132（曲面 boundary/ruled/trim/extend/offset/constrained）用于 F2 曲面；N-133（钣金 HLC）为 LICENSE-GAP；N-134（imprint/emboss）不适用于曲线工具；N-135（Polyhedra）用于 constrained_surface。不得在本卷虚增 kernel 映射。

### 2.8 版本、default off 与回滚基线

- **版本**：本卷无 shared 版本 bump；shared 1.92 仍 Proposed/未签；registry paramsVersion/definitionVersion 均为 0；不新增 manifest 条目。
- **default off**：任何未来实现必须 default off + 显式门控；未获 ADR/CCB/ARB/Owner 批准前不得在 UI/API/native 暴露；不得进入产品默认工具表。
- **回滚**：本卷无 schema/迁移/数据；回滚 = 不注册/不暴露工具 + 入口 fail-closed + 关闭 flag + 保留审计只读。若未来新增 schema/params 版本/迁移，必须提供旧库 fixture、迁移回滚、双读窗口、失败零写与回滚演练；不得依赖读时合成或静默降级。
- **发布**：无 release；未来发布顺序 shared→backend→web 同批；镜像/产物 commit/digest/provenance 可查；`verify-stack` 全绿；release owner 执行。当前不 commit/push/publish。

### 2.9 复用矩阵（简版，逐项开工前须补全）

| 能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 模型数据/事务/事件 | iTwin.js iModel/BIS、`BriefcaseTxns`、`onCommitted`/`onModelGeometryChanged` | 高 | 复用，不改 fork | P0-01/P0-05/P0-06 | iTwin 许可（既有） |
| 工具生命周期 | `packages/editor` 标准工具基类/`toolId`/IPC | 高 | 复用，不自造状态机 | 单一管道 | 项目许可 |
| 渲染/选择 | `packages/viewer` + iTwin WebGL | 高 | 复用 | D12；不做第二渲染平台 | iTwin WebGL（既有） |
| 跨仓契约 | `@luban-cad/shared` C-C1 | 中 | 扩展（需 ADR/CCB） | 唯一契约；DTO 未实现 | 项目许可 |
| 后端执行 | FeatureOp + ordered evaluator + EditTxn/CommandJournal | 高 | 复用，不新建 evaluator | P0-05/P-04 | 项目许可 |
| 曲线内核 | `SolidKernel.h`/PSBRep N-130/N-131 | 中 | 扩展（新 op 需 ADR/CCB，append-only） | P0-09；native 基线 2/39 | ACIS LICENSE-CHECK；SPAcs 条件 blocked |
| 官方 clients | 官方 iTwin REST clients | 高 | 复用；不加并行 DTO | P0-07 | 官方许可 |
| Hub | 文档/版本/checkpoint API | 高 | 复用；本卷无 Hub 变更 | — | 项目许可 |
| Onshape Help | §3.11.10–§3.11.18 语义 | 规格 | 仅作规范；不复制代码 | FeatureScript 排除（D11 #6） | 文档参考 |
| FreeCAD/其他 | 无 | — | 不适用 | 曲线工具无对应可复用产品实现 | — |

### 2.10 跨仓影响（计划，未执行）

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web (`apps/web`) | 工具表单/`toolId`/C-046 | 无 | RPC 客户端消费 | E3 真栈 | 无 |
| shared | 9 个 target DTO/params/manifest（未实现） | 无；未来需 ADR/版本 | 类型/parser | E0/E1 | 无；未来同批 |
| viewer | 选择/预览/显示 | 无 | 无 | E3 artifact | 无 |
| editor | 标准工具生命周期 | 无 | 无新 API | E2 artifact | 无 |
| itwinjs-core | 预期不改 | 无 | 无 | 回归 | 无 |
| imodel-native | N-130/N-131 op（未实现） | 无 | PSBRep op/握手 | E1+E2/ctest | 无 |
| modeling-server | B-128/B-129 FeatureType/evaluator（未实现） | 无 | FeatureOp | E2 | 无 |
| webhook-agent | 无 | 无 | 无 | 无 | 无 |
| Hub/DanQing | 无（DanQing 未接入） | 无 | 无 | 无 | 无 |

- **版本兼容矩阵**：shared 1.92 Proposed/未签；本卷不要求消费 1.92；不得以本卷为由 bump 版本。
- **配对 PR/发布**：无；未来 shared→backend→web 同批，native 交付配对（X-002/X-008），Hub API 版本另行。
- **接口冻结**：registry 126/122/153 仍 unreconciled；X-010b 未完成；本卷不冻结任何行。

### 2.11 性能与渲染（计划条件）

- 未测量、未设数值预算；未来开工须按 P-16 定义 preview/pick/rebuild/IPC/draw call 预算，并做 200/1000 规模测试。
- 渲染只走 iTwin WebGL（D12）；不做离线渲染、DanQing、自定义 PBR 管线或第二渲染平台；视觉基线未建立。
- 曲线预览/tessellation/facet 必须确定性；不得以显示结果替代几何 oracle。

---

## 3. 逐接口 AIRR（9 项）

> 以下 9 张表为逐接口 Draft AIRR。每张表的“参考/验收”均来自 registry 原样摘要（`doc-explicit`），**未执行、未 live 验证**；“当前”一律为 catalog-only、未实现、无证据。所有字段均不构成批准/冻结。

### 3.1 F2-B-01 `PartStudio/composite_curve` — 复合曲线 (Composite Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。把多条相邻边/草图/曲线合并为一条 Curve；不消耗源实体；可按近似参数简化。 |
| 参考/验收 | Onshape Help §3.11.10；registry `evidenceStatus=doc-explicit`；`defaultsEvidence` 要求 live UI capture。正常：相邻实体合并；多组曲线；近似；保留源实体。边界：实体必须连续/不重叠；近似参数必须有效。失败：不连续/重叠；近似失败。**未执行、未 live 验证；无截图/DOM。** |
| 参数/DTO | target DTO `CompositeCurveTarget`（registry 名称；非 shared 已实现类型）。字段：`entities` selection(array,min 1,ordered)；`approximate.targetDegree` number(min 1)；`approximate.maxControlPoints` number(min 1)；`approximate.tolerance` quantity(length)；`approximate.keepStartDerivative` boolean；`approximate.keepEndDerivative` boolean；`approximate.showDeviation` boolean。**默认值未权威；live 捕获前 paramsVersion 不得前进。** |
| 契约 | C-C1（唯一跨仓契约）；contractHash `sha256:01e9f77823fe1278d7afc3f023a89ae9949ec7ae3336ec287f55d1a95804878a`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；reconciliation=unreconciled。contractHash 是 registry 行哈希，不是冻结/批准；DTO 名称不是已发布类型。 |
| kernel | N-C4 / N-130（composite）；门 N-010/011/012；`SPAcs` 路径不得接线。N-131（其他曲线）、N-132（曲面）、N-133（钣金）、N-134（imprint）、N-135（Polyhedra）不适用于本条。 |
| backend | B-C4 / B-128（曲线 3D spline/bridging/composite/edit）；依赖 B-011/012；目标 E2（后端特征/工具），用户可见 E3 由 C-046 签收。B-126/B-127（曲面）、B-130（钣金）、B-131（框架）、B-132（MBD）不适用于本条。 |
| UI | C-C4 / C-046（曲面/曲线 UI）；依赖 C-040；目标 E3（真栈 UI；jsdom 不算）。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-130（N-C4）/B-128（B-C4）/C-046（C-C4）；**无逐接口细任务 → NO-FINE-TASK**；开工前须先在 WBS/P-15 补专属任务，不得用组级任务冒充完成。 |
| solver | —（无 NS-001..012 任务）；本工具不调用 SolverCore；输入草图/曲线由上游先求值。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | 复合曲线输出身份未定义；**不消耗源实体**必须作为不变量验证；源边/草图/曲线保留；`ports=[]`；OutputRef/OutputRevision 未定义；下游关联需持久拓扑引用（未实现）；historyPosition 线性、DAG 仅校验。 |
| 事务/undo | 创建型；FeatureOp → ordered evaluator → BriefcaseTxns/saveChanges；preview=commit；失败零写；一次 undo 移除复合曲线且源实体不变；无半成功/无假成功；v2 evaluator 未实现。 |
| 权限/审计 | Hub PDP；MS/worker/storage PEP；服务端绑定 actor/groupId/幂等键；单写租约；receipt/OpLog/audit；只读不 rebuild/写；AI 真实用户归因。当前无入口/无审计记录。 |
| 测试证据 | 目标：E0（DTO/字段 parser）+ E1（N-130 op/ctest/native 握手 2/39）+ E2（B-128 FeatureOp/事务/保存重开/冷重建）+ E3（C-046 真栈 UI）。负例：不连续/重叠/近似失败/源实体被误消耗。当前：**未执行、无 evidenceId、无红测试记录**；E2/E3 由 Q1/独立 runner 执行并签收，实现 Owner 不能自证；jsdom/StandaloneDb 不算 E2/E3。 |
| AI/HITL | AI 复用同一 `toolId`/FeatureOp；MCP schema 由 manifest 生成（C-009 未完成）；预览→确认→提交；拒绝/失败可见；不得绕过许可门。保留源实体但仍需预览/确认；当前无 AI schema/无入口；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-130 为 LICENSE-CHECK；`SPAcs` 未授权路径为 blocked-license。Legal/Register 关闭前只允许 E0/E1 fail-closed/负例（稳定 `blocked-license`、零 native op、零写）；不得产品接线、不得计入 conformance/baseline v1、不得宣称 supported；不得以应用层近似替代。 |
| 版本/default off | shared 1.92 为 Proposed（CCB-20261211-003 未签；状态冲突未统一，保守未冻结）；paramsVersion 0/definitionVersion 0；**default off**；未进 manifest/UI；无版本 bump；无 release。 |
| 回滚 | 本卷无 schema/迁移/数据；回滚=不注册/不暴露工具 + 入口 fail-closed + 关闭 flag。若未来新增 DTO/params/schema，须迁移+旧库 fixture+回读+回滚+双读窗口；不得依赖读时合成。 |
| 开放决策 | 相邻/重叠判定；保留源实体与复合曲线身份；近似参数上界/多组输出端口；`SPAcs` 授权范围；**NO-FINE-TASK：是否/何时拆分 N-130/B-128/C-046 的逐接口子任务**；失败稳定错误码。 |

### 3.2 F2-B-02 `PartStudio/edit_curve` — 编辑曲线 (Edit Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。对曲线做 Approximate/Elevate/Planarize/控制点编辑，保持下游关联。 |
| 参考/验收 | Onshape Help §3.11.11；registry `evidenceStatus=doc-explicit`；`defaultsEvidence` 要求 live UI capture。正常：Approximate/Elevate/Planarize/Edit control points；保持下游关联。边界：控制点索引必须在范围内；目标阶数必须有效。失败：曲线无效；平面不合法；控制点索引越界。**未执行、未 live 验证；无截图/DOM。** |
| 参数/DTO | target DTO `EditCurveTarget`（registry 名称；非 shared 已实现类型）。字段：`curve` selection(reference)；`approximate.targetDegree` number(min 1)；`approximate.maxControlPoints` number(min 1)；`approximate.tolerance` quantity(length)；`approximate.keepStartDerivative` boolean；`approximate.keepEndDerivative` boolean；`approximate.showDeviation` boolean；`elevate.targetDegree` number(min 1)；`planarize.plane` selection(reference)；`planarize.lockEnds` boolean；`editControlPoints` list(array)；`editControlPoints[].index` number(min 0)；`editControlPoints[].weight` quantity(number)；`editControlPoints[].reference` selection(reference)。**默认值未权威；paramsVersion 0 不得前进。** |
| 契约 | C-C1；contractHash `sha256:b8d02c828522233cc2e42555c4fbd33d5cb6c88e630b3ccf37190ad9e91972d6`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。contractHash 非冻结/批准。 |
| kernel | N-C4 / N-130（edit）；门 N-010/011/012；`SPAcs` 路径不得接线。N-131/N-132/N-133/N-134/N-135 不适用于本条。 |
| backend | B-C4 / B-128（曲线 composite/edit 等）；依赖 B-011/012；目标 E2；用户可见 E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3（真栈；jsdom 不算）。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-130 / B-128 / C-046；**无逐接口细任务 → NO-FINE-TASK**；开工前须补 WBS/P-15 专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore；下游关联不是求解器问题，而是身份/历史问题。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | “保持下游关联”是核心风险：曲线身份/版本是保持还是新建未定义；FeatureInstanceId/TopologyRef 持久化未实现；`ports=[]`；不得读时合成 ID；下游引用需真实拓扑身份；historyPosition 线性。 |
| 事务/undo | **破坏性/下游影响**：FeatureOp → ordered evaluator → BriefcaseTxns；preview=commit；一次 undo group 必须恢复曲线与下游重建；失败零写；无半成功；冷重建按序重放；v2 evaluator 未实现。 |
| 权限/审计 | 同上；破坏性操作记录 before/after 控制点、模式、下游影响与失败原因；HITL 确认；AI 归因；单写租约。当前无入口。 |
| 测试证据 | 目标：E0（DTO/parser/索引边界）+ E1（N-130 op/ctest）+ E2（B-128 编辑/下游重建/undo/保存重开）+ E3（C-046 真栈）。负例：曲线无效、平面不合法、控制点索引越界、下游更新失败零写。当前：0 证据；Q1 签收；jsdom/StandaloneDb 不算。 |
| AI/HITL | **强 HITL**：AI 必须展示 before/after、模式、影响的下游；预览→确认→提交；拒绝/失败可见；不得自动提交；不得绕过许可门；当前无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-130 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；关闭前只允许 fail-closed/负例；不得编辑下游/写库；不得计入 conformance/baseline v1；不宣称 supported。 |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；若未来引入曲线版本/身份 schema，须迁移+fixture+回读+回滚+双读；不得读时合成。 |
| 开放决策 | 各模式对下游关联的影响；控制点索引/目标阶数边界；是否生成新曲线版本/身份；失败零写判据；SPAcs 范围；**NO-FINE-TASK：是否拆分 N-130/B-128/C-046 的逐接口子任务**。 |

### 3.3 F2-B-03 `PartStudio/intersection_curve` — 交线 (Intersection Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。在两组曲面/面/平面/零件相交处创建 3D 曲线；同组内不相交。 |
| 参考/验收 | Onshape Help §3.11.12；registry `evidenceStatus=doc-explicit`；live UI capture 待做。正常：两组相交；多曲线；近似。边界：两组均非空；同组内不得相交。失败：组内相交/两组不相交；组为空。**未执行、未 live 验证。** |
| 参数/DTO | target DTO `IntersectionCurveTarget`。字段：`group1` selection(array,min 1)；`group2` selection(array,min 1)；`approximate.targetDegree` number(min 1)；`approximate.maxControlPoints` number(min 1)；`approximate.tolerance` quantity(length)；`approximate.keepStartDerivative` boolean；`approximate.keepEndDerivative` boolean；`approximate.showDeviation` boolean。**默认值未权威；paramsVersion 0。** |
| 契约 | C-C1；contractHash `sha256:60ae3a247123b592ab960b4045e0ef642267e820bbf36559c08029cdaba14540`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。非冻结/批准。 |
| kernel | N-C4 / N-131（intersection）+ N-103（intersection/trim，USE）；门 N-010/011/012；N-131 的 SPAcs 未授权路径不得接线。N-132..N-135 不适用于本条。 |
| backend | B-C4 / B-129（曲线 intersection/.../trim/pattern/routing）；依赖 B-011/012；目标 E2；E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-131 / B-129 / C-046；**无逐接口细任务 → NO-FINE-TASK**；开工前须补专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | 多曲线输出身份未定义；group1/group2 成员引用需持久身份；`ports=[]`；OutputRef/OutputRevision 未定义；输入变更后的更新/失效语义未定义；不得读时合成。 |
| 事务/undo | 创建型；一组 undo 移除生成曲线；失败（空组/组内相交/两组不相交）零写；preview=commit；无半成功；冷重建按序。 |
| 权限/审计 | 同上；记录两组选择集与输出曲线数；AI 归因；无入口。 |
| 测试证据 | 目标：E0（DTO/组校验）+ E1（N-131/N-103 op/ctest）+ E2（B-129 事务/保存重开/冷重建）+ E3（C-046 真栈）。负例：组为空、组内相交、两组不相交。当前：0 证据；Q1 签收。 |
| AI/HITL | 创建型仍需预览/确认；AI 不得自动提交；不得绕过许可门；无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-131 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；N-103 USE 仅覆盖 intersection/trim 基础，不扩张到 SPAcs 路径；关闭前只允许 fail-closed/负例；不计入 conformance/baseline v1。 |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；未来 schema 须迁移+fixture+回读+回滚+双读。 |
| 开放决策 | 同组内不相交的强制校验；工具限制枚举；多曲线输出与近似容差；输出身份/失效；`SPAcs` 范围；**NO-FINE-TASK：是否拆分 N-131/B-129/C-046 的子任务**。 |

### 3.4 F2-B-04 `PartStudio/isocline` — 等倾线 (Isocline)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。在斜面上按相对参考方向的给定角度生成等倾线；可沿等倾线分割面。 |
| 参考/验收 | Onshape Help §3.11.13；registry `evidenceStatus=doc-explicit`；live UI capture 待做。正常：单面/多面；方向/反向；角度；Split。边界：角度范围未给出—live verification required；面必须存在斜率。失败：面无斜率；方向无效；角度非法。**未执行、未 live 验证。** |
| 参数/DTO | target DTO `IsoclineTarget`。字段：`faces` selection(array,min 1)；`direction` selection(reference)；`oppositeDirection` boolean；`angle` quantity(angle)；`split` boolean。**默认值/角度范围未权威；paramsVersion 0。** |
| 契约 | C-C1；contractHash `sha256:2ca73bea4be4df745b69d5cd4fd3a77310612e8c5b6efc18209c232a76149966`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。非冻结/批准。 |
| kernel | N-C4 / N-131（isocline）；门 N-010/011/012；SPAcs 未授权路径不得接线。N-132..N-135 不适用于本条。 |
| backend | B-C4 / B-129；依赖 B-011/012；目标 E2；E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-131 / B-129 / C-046；**无逐接口细任务 → NO-FINE-TASK**；MAP WBS F-03 是 isocline 风险 spike，不是本接口实现任务；开工前须补专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | `split=true` 会创建新面/边身份；`split=false` 仅生成曲线；持久面/边身份未实现；`ports=[]`；下游关联/失效未定义；不得读时合成。 |
| 事务/undo | **split=true 破坏性**：FeatureOp → ordered evaluator → BriefcaseTxns；preview=commit；一次 undo 必须恢复面/边；失败（无斜率/方向无效/角度非法）零写；无半成功。 |
| 权限/审计 | 同上；split 记录面身份、方向、角度、结果拓扑与失败原因；HITL 确认；AI 归因；单写租约。 |
| 测试证据 | 目标：E0（DTO/枚举/角度边界）+ E1（N-131 op/ctest）+ E2（B-129 split/undo/保存重开/冷重建）+ E3（C-046 真栈）。负例：面无斜率、方向无效、角度非法、split 失败零写。当前：0 证据；Q1 签收。 |
| AI/HITL | **split=true 强 HITL**：AI 展示面、方向、角度与拓扑影响；预览→确认→提交；不得自动 split；不得绕过许可门；无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-131 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；关闭前只允许 fail-closed/负例；不得 split 写面身份；不计入 conformance/baseline v1。 |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；未来若拆分面身份/拓扑 schema，须迁移+fixture+回读+回滚+双读。 |
| 开放决策 | 角度范围与面斜率前置条件；Split 是否生成新面/边身份；方向/反向默认；失败错误码；`SPAcs` 范围；**NO-FINE-TASK：是否拆分 N-131/B-129/C-046 的子任务**。 |

### 3.5 F2-B-05 `PartStudio/isoparametric_curve` — 等参曲线 (Isoparametric Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。沿面/曲面 U 或 V 方向生成曲线；可等距（Instance count）或按位置（0–1/点）。 |
| 参考/验收 | Onshape Help §3.11.14；registry `evidenceStatus=doc-explicit`；live UI capture 待做。正常：U/V；等距；位置；多点。边界：count ≥1；location ∈ [0,1]。失败：面无 UV；位置越界；计数 <1。**未执行、未 live 验证。** |
| 参数/DTO | target DTO `IsoparametricCurveTarget`。字段：`faces` selection(array,min 1)；`direction` enum；`placement.kind` enum；`placement.count` number(min 1, conditional `placement.kind == equalSpacing`)；`placement.positions` array(conditional `placement.kind == positions`)；`placement.positions[].location` number(min 0,max 1)；`placement.positions[].point` selection(reference)；variant `U; V`。**默认值未权威；paramsVersion 0。** |
| 契约 | C-C1；contractHash `sha256:5699cd480e6ea5f3805267d55d7682a08e9b53f2e956b018a098f71b22ecb137`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。非冻结/批准。 |
| kernel | N-C4 / N-131（isoparametric）；门 N-010/011/012；SPAcs 未授权路径不得接线。N-132..N-135 不适用于本条。 |
| backend | B-C4 / B-129；依赖 B-011/012；目标 E2；E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-131 / B-129 / C-046；**无逐接口细任务 → NO-FINE-TASK**；开工前须补专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | 多曲线输出；面 UV 参数化需稳定/可回读；输出曲线身份未定义；`ports=[]`；输入面变更后的更新/失效未定义；不得读时合成。 |
| 事务/undo | 创建型；一组 undo 移除生成曲线；失败（面无 UV/位置越界/count<1）零写；preview=commit；无半成功。 |
| 权限/审计 | 同上；记录面、方向、placement 与输出数；AI 归因；无入口。 |
| 测试证据 | 目标：E0（DTO/条件必填/location 边界）+ E1（N-131 op/ctest）+ E2（B-129 事务/保存重开/冷重建）+ E3（C-046 真栈）。负例：面无 UV、location 越界、count<1。当前：0 证据；Q1 签收。 |
| AI/HITL | 创建型仍需预览/确认；多点/滚轮步进交互未定义；AI 不得自动提交；无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-131 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；关闭前只允许 fail-closed/负例；不计入 conformance/baseline v1。 |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；未来若持久化 UV/输出身份，须迁移+fixture+回读+回滚+双读。 |
| 开放决策 | U/V、count≥1、location∈[0,1] 的 live 复核；多点/滚轮步进交互；面无 UV 失败码；多输出端口/身份；`SPAcs` 范围；**NO-FINE-TASK：是否拆分 N-131/B-129/C-046 的子任务**。 |

### 3.6 F2-B-06 `PartStudio/offset_curve` — 偏移曲线 (Offset Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。沿周围面的边偏移生成/延伸/分割曲线；支持 Geodesic/Euclidean、Gap fill、Scope、Trim、近似。 |
| 参考/验收 | Onshape Help §3.11.15；registry `evidenceStatus=doc-explicit`；live UI capture 待做。正常：Geodesic/Euclidean；Gap fill；两种 Scope；Trim/Equal trim；Targets；近似。边界：Targets 必须包含源面；trim 参数与 scope 组合必须有效。失败：边无效；偏移自交；Targets 不包含源面。**未执行、未 live 验证。** |
| 参数/DTO | target DTO `OffsetCurveTarget`。字段：`edges` selection(array,min 1)；`distance` quantity(length)；`offsetType` enum；`flip` boolean；`gapFill` enum；`scope` enum；`trim.equal` boolean；`trim.value` quantity(length)；`targets` selection(array)；`approximate.targetDegree` number(min 1)；`approximate.maxControlPoints` number(min 1)；`approximate.tolerance` quantity(length)；`approximate.keepStartDerivative` boolean；`approximate.keepEndDerivative` boolean；`approximate.showDeviation` boolean；variant `geodesic; euclidean`。**默认值未权威；paramsVersion 0。** |
| 契约 | C-C1；contractHash `sha256:5476e238caef774158875b1b76b660496d628171955d3fd7b0261bd336dafffc`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。非冻结/批准。 |
| kernel | N-C4 / N-131（offset curve）；门 N-010/011/012；SPAcs 未授权路径不得接线。**本条不是 N-115（offset body/faces/edges）或 N-132（surface offset）**；不得套用 SPAoff/N-115 处置。N-132..N-135 不适用于本条。 |
| backend | B-C4 / B-129；依赖 B-011/012；目标 E2；E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-131 / B-129 / C-046；**无逐接口细任务 → NO-FINE-TASK**；开工前须补专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore；Geodesic/Euclidean 是曲面几何路径，不是求解器问题。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | 生成/延伸/分割曲线的身份未定义；trim/split 可能产生新端点/段；targets 面引用需持久身份；`ports=[]`；下游关联/失效未定义；不得读时合成。 |
| 事务/undo | **trim/split 破坏性**：FeatureOp → ordered evaluator → BriefcaseTxns；preview=commit；一次 undo 必须恢复源曲线/端点与下游；失败（边无效/偏移自交/Targets 不含源面）零写；无半成功。 |
| 权限/审计 | 同上；记录边、距离、scope/targets/trim 组合与结果；HITL 确认；AI 归因；单写租约。 |
| 测试证据 | 目标：E0（DTO/枚举/条件组合）+ E1（N-131 op/ctest）+ E2（B-129 trim/split/undo/保存重开/冷重建）+ E3（C-046 真栈）。负例：边无效、偏移自交、Targets 不含源面、scope/trim 组合非法。当前：0 证据；Q1 签收。 |
| AI/HITL | **trim/split 强 HITL**：展示源边、距离、方向、scope/targets 与结果；预览→确认→提交；不得自动提交；不得绕过许可门；无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-131 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；关闭前只允许 fail-closed/负例；不得产品接线；不计入 conformance/baseline v1。**注意：不是 SPAoff/N-115；不得混用。** |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；未来若持久化曲线段/端点身份，须迁移+fixture+回读+回滚+双读。 |
| 开放决策 | Geodesic/Euclidean 默认与 Gap fill 规则；Scope/Targets/Trim/Equal trim 组合校验；`SPAcs` 未授权路径 fail-closed 边界；偏移自交判定；失败码；**NO-FINE-TASK：是否拆分 N-131/B-129/C-046 的子任务**。 |

### 3.7 F2-B-07 `PartStudio/projected_curve` — 投影曲线 (Projected Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。两草图投影相交，或曲线投影到面；投影需连续相交。 |
| 参考/验收 | Onshape Help §3.11.16；registry `evidenceStatus=doc-explicit`；live UI capture 待做。正常：两草图；Curve to face + Normal/Direction；Target；近似。边界：mode 决定 firstSketch/secondSketch 与 curve/target 的条件必填。失败：投影不相交/不连续；目标面无效。**未执行、未 live 验证。** |
| 参数/DTO | target DTO `ProjectedCurveTarget`。字段：`mode` enum；`firstSketch` selection(reference, conditional `mode == twoSketches`)；`secondSketch` selection(reference, conditional `mode == twoSketches`)；`curve` selection(reference, conditional `mode == curveToFace`)；`direction.kind` enum；`direction.ref` selection(reference, conditional `direction.kind == direction`)；`target` selection(reference, conditional `mode == curveToFace`)；`approximate.targetDegree` number(min 1)；`approximate.maxControlPoints` number(min 1)；`approximate.tolerance` quantity(length)；`approximate.keepStartDerivative` boolean；`approximate.keepEndDerivative` boolean；`approximate.showDeviation` boolean；variant `twoSketches; curveToFace`。**默认值/条件必填未权威；paramsVersion 0。** |
| 契约 | C-C1；contractHash `sha256:218f40b84e46f8f52eff5374e44817b7ba45ed09f5976201b6216071a7b85e64`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。非冻结/批准。 |
| kernel | N-C4 / N-131（projected）；门 N-010/011/012；SPAcs 未授权路径不得接线。N-132..N-135 不适用于本条。 |
| backend | B-C4 / B-129；依赖 B-011/012；目标 E2；E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-131 / B-129 / C-046；**无逐接口细任务 → NO-FINE-TASK**；开工前须补专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore；输入草图由 S1/S2/B-C5 先求解后消费。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | 两草图/曲线+目标的引用需持久身份；结果曲线身份未定义；输入变更后更新/失效未定义；`ports=[]`；不得读时合成。 |
| 事务/undo | 创建型；一组 undo 移除结果曲线；失败（不相交/不连续/目标面无效）零写；preview=commit；无半成功。 |
| 权限/审计 | 同上；记录 mode、两个输入、方向/target 与结果；AI 归因；无入口。 |
| 测试证据 | 目标：E0（DTO/条件必填/枚举）+ E1（N-131 op/ctest）+ E2（B-129 事务/保存重开/冷重建）+ E3（C-046 真栈）。负例：投影不相交/不连续、目标面无效、mode 必填缺失。当前：0 证据；Q1 签收。 |
| AI/HITL | 创建型仍需预览/确认；AI 必须解析 mode 并校验条件必填；不得自动提交；无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-131 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；关闭前只允许 fail-closed/负例；不计入 conformance/baseline v1。 |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；未来若持久化投影曲线/输入引用，须迁移+fixture+回读+回滚+双读。 |
| 开放决策 | twoSketches vs curveToFace 条件必填与默认；不相交/不连续失败码；Target 与近似参数；结果身份/更新；`SPAcs` 范围；**NO-FINE-TASK：是否拆分 N-131/B-129/C-046 的子任务**。 |

### 3.8 F2-B-08 `PartStudio/routing_curve` — 布线曲线 (Routing Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。跨一个或多个平面创建多点 3D 路径；支持插值样条/折线/弯管半径/目标长度。 |
| 参考/验收 | Onshape Help §3.11.17；registry `evidenceStatus=doc-explicit`；live UI capture 待做。正常：插值样条；折线；Bend radius；Target length。边界：点数量必须足够；弯管半径/目标长度范围未给出—live verification required。失败：点不足；弯管半径非法；目标长度不可达。**未执行、未 live 验证。** |
| 参数/DTO | target DTO `RoutingCurveTarget`。字段：`points` selection(array,min 1,ordered)；`points[].bendRadius` quantity(length)；`curveType` enum；`bendRadius` quantity(length)；`targetLength` quantity(length)；variant `interpolatedSpline; polyline`。**默认值/范围未权威；paramsVersion 0。** |
| 契约 | C-C1；contractHash `sha256:ae60b30dcfea9a7182df420aed97d99491a6f4500d8b7dbc14a56f8908dd9bed`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。非冻结/批准。 |
| kernel | N-C4 / N-131（routing）；门 N-010/011/012；SPAcs 未授权路径不得接线。**本条不是 F1 Sweep（N-107/B-103）或 Helix（B-147）**；不要混用 kernel/backend 任务。N-132..N-135 不适用于本条。 |
| backend | B-C4 / B-129；依赖 B-011/012；目标 E2；E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-131 / B-129 / C-046；**无逐接口细任务 → NO-FINE-TASK**；开工前须补专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore；路径几何不是约束求解。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | 多点路径/弯段的身份未定义；点序列需顺序/持久引用；target length 调整语义未定义；`ports=[]`；不得读时合成。 |
| 事务/undo | 创建型；一组 undo 移除路径；失败（点不足/弯管半径非法/目标长度不可达）零写；preview=commit；无半成功。 |
| 权限/审计 | 同上；记录点序、curveType、bendRadius/targetLength 与结果；AI 归因；无入口。 |
| 测试证据 | 目标：E0（DTO/点序/范围）+ E1（N-131 op/ctest）+ E2（B-129 事务/保存重开/冷重建）+ E3（C-046 真栈）。负例：点不足、弯管半径非法、目标长度不可达。当前：0 证据；Q1 签收。 |
| AI/HITL | 创建型仍需预览/确认；AI 必须校验点序/半径/目标长度；不得自动提交；无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-131 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；关闭前只允许 fail-closed/负例；不计入 conformance/baseline v1。 |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；未来若持久化路径/弯段身份，须迁移+fixture+回读+回滚+双读。 |
| 开放决策 | Interpolated/Polyline 默认；Bend radius/Target length 范围；CSV/表格/正交段是否纳入首版（registry 字段未列 CSV）；路径/弯段身份；`SPAcs` 范围；**NO-FINE-TASK：是否拆分 N-131/B-129/C-046 的子任务**。 |

### 3.9 F2-B-09 `PartStudio/trim_curve` — 修剪曲线 (Trim Curve)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F2（曲线，非 F1/F3）。按距离或边界修剪/延伸曲线；支持边界实体/Mate connector、Help point、反向。 |
| 参考/验收 | Onshape Help §3.11.18；registry `evidenceStatus=doc-explicit`；live UI capture 待做。正常：Trim/Extend；Up to entity/Mate connector；Help point；Opposite direction。边界：曲线必须与边界相交；upTo 类型必须有效。失败：曲线不与边界相交；边界无效。**未执行、未 live 验证。** |
| 参数/DTO | target DTO `TrimCurveTarget`。字段：`curves` selection(array,min 1)；`mode` enum；`upTo.kind` enum；`upTo.ref` selection(reference)；`helpPoint` selection(reference)；`oppositeDirection` boolean；variant `trim; extend`。**默认值/枚举未权威；paramsVersion 0。** |
| 契约 | C-C1；contractHash `sha256:1013cf9587bcbe1b7d7ac12f0209e716ce6b79df89f7e914913a3ce89689c659`；paramsVersion 0 / definitionVersion 0；registryVersion 0.1.0；unreconciled。非冻结/批准。 |
| kernel | N-C4 / N-131（trim）+ N-103（intersection/trim，USE）；门 N-010/011/012；N-131 的 SPAcs 未授权路径不得接线。**本条不是 F2-06 mutual_trim（N-132）**。N-132..N-135 不适用于本条。 |
| backend | B-C4 / B-129；依赖 B-011/012；目标 E2；E3 由 C-046 签收。B-126/B-127/B-130/B-131/B-132 不适用于本条。 |
| UI | C-C4 / C-046；依赖 C-040；目标 E3。 |
| 任务/归属（NO-FINE-TASK） | 组级：N-131 / B-129 / C-046；**无逐接口细任务 → NO-FINE-TASK**；开工前须补专属任务。 |
| solver | —（无 NS 任务）；不调用 SolverCore。；solver 专属任务：NO-FINE-TASK。 |
| 身份/历史/ports | 修剪/延伸修改曲线长度；曲线身份、端点、边界引用需持久化；下游关联未定义；`ports=[]`；不得读时合成。 |
| 事务/undo | **破坏性**：FeatureOp → ordered evaluator → BriefcaseTxns；preview=commit；一次 undo 必须恢复原曲线与下游；失败（不相交/边界无效）零写；无半成功。 |
| 权限/审计 | 同上；记录曲线、mode/upTo/helpPoint/opposite、结果端点与失败原因；HITL 确认；AI 归因；单写租约。 |
| 测试证据 | 目标：E0（DTO/枚举/条件）+ E1（N-131/N-103 op/ctest）+ E2（B-129 trim/extend/undo/保存重开/冷重建）+ E3（C-046 真栈）。负例：曲线不与边界相交、边界无效、upTo 类型无效。当前：0 证据；Q1 签收。 |
| AI/HITL | **强 HITL**：AI 展示曲线、边界、help point、方向与结果；预览→确认→提交；不得自动 trim/extend；不得绕过许可门；无 AI schema；AI 专属任务：NO-FINE-TASK。 |
| 许可/Disposition | **条件 BLOCKED-LICENSE**：N-131 LICENSE-CHECK；SPAcs 未授权路径 blocked-license；N-103 USE 仅覆盖 intersection/trim 基础，不扩张到 SPAcs 路径；关闭前只允许 fail-closed/负例；不计入 conformance/baseline v1。 |
| 版本/default off | shared 1.92 Proposed/未签；paramsVersion 0；default off；未进 manifest/UI；无 bump；无 release。 |
| 回滚 | 无 schema/迁移；回滚=不注册/不暴露 + fail-closed + flag off；未来若持久化曲线端点/边界身份，须迁移+fixture+回读+回滚+双读。 |
| 开放决策 | Trim/Extend、Up to entity/Mate connector、Help point、Opposite direction 枚举与默认；不相交失败码与零写；端点/下游身份；`SPAcs` 范围；**NO-FINE-TASK：是否拆分 N-131/B-129/C-046 的子任务**。 |

---

## 4. 覆盖、缺口与任务核对

### 4.1 9/9 接口覆盖

| 检查 | 结果 |
|---|---|
| 任务要求的 9 个 interfaceId | 全部出现且逐项有独立 §3 表 |
| 多余/遗漏 interfaceId | 0/0 |
| F2 曲线族归属 | 9/9 `family=F2`；无 F1/F3 混入 |
| 9 个 target DTO | 9/9 登记（registry 名称，非实现） |
| 9 个 contractHash | 9/9 登记（registry 行哈希，非冻结） |
| 9 个 kernel 映射 | N-130×2、N-131×7、N-103×2（F2-B-03/F2-B-09） |
| 9 个 backend 映射 | B-128×2、B-129×7 |
| 9 个 UI 映射 | C-046×9 |
| solver 映射 | 0（无 NS 任务） |

### 4.2 NO-FINE-TASK（9）

- 9 项均只有**组级任务**（N-130/N-131、B-128/B-129、C-046），**没有逐接口专属任务 ID**。
- 按 `AIRR-CATALOG-CROSS-2026-12-12.md` §7 第 6 条：“无专属任务的项先补 WBS，不得用相邻任务冒充完成。”
- 因此 9 项均标 **NO-FINE-TASK**；开工前必须在 WBS 附录 B / P-15 补逐接口任务（含验收、证据等级、Owner），否则不得开工。
- 这不是“无工作”，而是“无细任务归位”；组级任务覆盖不等于逐接口完成。

### 4.3 许可缺口（9 条件 blocked / 0 严格）

- **9/9 条件 BLOCKED-LICENSE（SPAcs）**；**0/9 严格整行 blocked**；**0/9 EXCLUDED**。
- N-130/N-131 为内核主路径 LICENSE-CHECK；SPAcs 未授权路径为 blocked-license；按目录/F2-A 口径，9 行的行级许可门均归 **条件 BLOCKED-LICENSE**，不得写成行级 LICENSE-CHECK 已查清。
- N-103（intersection/trim）为 USE，但仅覆盖内核基础，不覆盖 N-131 的 SPAcs 路径。
- License/Register/Legal 关闭前：只允许 E0/E1 fail-closed/负例；不得产品接线；不得计入 conformance/baseline v1；不得宣称 supported/full。
- 本卷不判断“某个具体子功能是否走 SPAcs”；这是逐接口开工前必须由 Legal/Register 明确的开放决策。

### 4.4 Kernel/backend 映射不虚增

- **N-132..N-135 不在本卷消费**：N-132 曲面；N-133 钣金 HLC（LICENSE-GAP）；N-134 imprint/emboss；N-135 Polyhedra（constrained_surface 才用）。
- **B-126/B-127/B-130/B-131/B-132 不在本卷消费**：B-126/127 曲面；B-130 钣金；B-131 框架；B-132 MBD。
- **Solver 0**：本卷 9 项均无 NS-001..012 任务；不得虚增 solver 依赖。
- 若后续发现某接口实际需要上述任务，必须先修订本卷/WBS/P-15，并补许可/证据，不得在实现中临时借用。

### 4.5 Gate 与账本

- Gate 基线不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、full=0、无 release**。
- C-C0 F2 `covered=18/18` 只是计划覆盖；本卷 9 项仍是 catalog-only；CAPABILITY-LEDGER full=0。
- 本卷不改变 W0 reviewed=5/accepted=0，不改变 v1 默认写路径，不改变 shared 1.92 Proposed/未签状态。

---

## 5. 测试证据计划（卷级，未执行）

### 5.1 目标证据矩阵

| 卷序 | interfaceId | E0 | E1 | E2 | E3 | 关键负例 |
|---|---|---|---|---|---|---|
| F2-B-01 | composite_curve | DTO/字段/ordered | N-130 op/ctest/握手 2/39 | B-128 FeatureOp/事务/保存重开/冷重建 | C-046 真栈 UI | 不连续/重叠/近似失败/源实体误消耗 |
| F2-B-02 | edit_curve | DTO/索引边界 | N-130 op/ctest | B-128 编辑/下游重建/undo/重开 | C-046 真栈 UI | 曲线无效/平面不合法/索引越界/下游失败零写 |
| F2-B-03 | intersection_curve | DTO/组校验 | N-131+N-103 op/ctest | B-129 事务/重开/冷重建 | C-046 真栈 UI | 组为空/组内相交/两组不相交 |
| F2-B-04 | isocline | DTO/枚举/角度边界 | N-131 op/ctest | B-129 split/undo/重开/冷重建 | C-046 真栈 UI | 面无斜率/方向无效/角度非法/split 失败零写 |
| F2-B-05 | isoparametric_curve | DTO/条件必填/0..1 | N-131 op/ctest | B-129 事务/重开/冷重建 | C-046 真栈 UI | 面无 UV/location 越界/count<1 |
| F2-B-06 | offset_curve | DTO/枚举/组合校验 | N-131 op/ctest | B-129 trim/split/undo/重开 | C-046 真栈 UI | 边无效/偏移自交/Targets 不含源面/组合非法 |
| F2-B-07 | projected_curve | DTO/条件必填 | N-131 op/ctest | B-129 事务/重开/冷重建 | C-046 真栈 UI | 不相交/不连续/目标面无效/mode 缺字段 |
| F2-B-08 | routing_curve | DTO/点序/范围 | N-131 op/ctest | B-129 事务/重开/冷重建 | C-046 真栈 UI | 点不足/弯管半径非法/目标长度不可达 |
| F2-B-09 | trim_curve | DTO/枚举/条件 | N-131+N-103 op/ctest | B-129 trim/extend/undo/重开 | C-046 真栈 UI | 不相交/边界无效/upTo 类型无效 |

### 5.2 证据规则（强制）

- E2/E3 由 Q1 或独立 runner 在隔离 compose project 执行；实现 Owner 不能自证；Q1 签收 PASS/FAIL/BLOCKED。
- 每条证据必须含：evidenceId、commitSha（dirty=false）、bundleHash、nativeAddonDigest（条件；基线 2/39）、composeProject、ports、volumes/seed、artifactMode、command/testIds、redTestIds、logs/screenshots/trace、runner/signer、timestamp/result、environment。
- E1 StandaloneDb 不能替代 E2；jsdom/mock 不能替代 E3；不得用“现有测试绿”作为证据。
- 红测试必须登记 ID；不得 skip 让门变绿。
- 本卷当前**未执行任何一项**；无 evidenceId；不宣称 supported。

### 5.3 性能/规模

- 未测量；未来开工按 P-16 定义预算；至少覆盖 preview/pick、rebuild、IPC、draw call 与 200/1000 规模；曲线 facet/tessellation 必须确定性。
- 渲染只走 iTwin WebGL；视觉基线未建立；不得以截图替代几何 oracle。

---

## 6. 回滚与发布

### 6.1 回滚（当前）

- 本卷无 schema/迁移/数据/版本变更；回滚方式 = **不注册/不暴露工具** + 入口 fail-closed + 关闭 flag + 保留审计只读。
- 不得以“删除本地文件/手改 dist”作为回滚；不得静默降级为近似实现。
- 若未来引入 params/schema/identity 变更：必须提供旧库 fixture、迁移脚本、迁移回滚、双读窗口、失败零写、回滚演练与证据；不得依赖读时合成。
- 许可路径保持 fail-closed：即使回滚，也不得把未授权 SPAcs 路径变成可用。

### 6.2 发布（当前）

- **无 release**；本卷不触发版本 bump、镜像构建、产物发布或 Hub 变更。
- 未来发布门：shared→backend→web 同批；native 交付配对（X-002/X-008）；镜像/产物 commit/digest/provenance 可查；`verify-stack` 全绿；release owner 执行。
- 本卷不 commit/push/publish；不得将 Draft 评审文本当作发布说明。

---

## 7. 开放决策汇总

### 7.1 逐接口开放决策（覆盖 §3）

| 卷序 | 主要开放决策 |
|---|---|
| F2-B-01 composite_curve | 相邻/重叠判定；源保留与复合曲线身份；近似参数/多组输出端口；SPAcs；NO-FINE-TASK |
| F2-B-02 edit_curve | 各模式下游影响；控制点索引/阶数边界；新版本/身份；失败零写；SPAcs；NO-FINE-TASK |
| F2-B-03 intersection_curve | 同组不相交强制；工具限制枚举；多曲线输出/近似；身份/失效；SPAcs；NO-FINE-TASK |
| F2-B-04 isocline | 角度范围/面斜率；split 身份；方向默认；失败码；SPAcs；NO-FINE-TASK |
| F2-B-05 isoparametric_curve | U/V/count/location live 复核；多点交互；面无 UV 失败码；输出身份；SPAcs；NO-FINE-TASK |
| F2-B-06 offset_curve | Geodesic/Euclidean 默认；Gap fill；Scope/Targets/Trim 组合；自交判定；SPAcs（非 SPAoff）；NO-FINE-TASK |
| F2-B-07 projected_curve | mode 条件必填/默认；不相交/不连续失败码；Target/近似；输出身份；SPAcs；NO-FINE-TASK |
| F2-B-08 routing_curve | Interpolated/Polyline 默认；Bend radius/Target length 范围；CSV/表格/正交段；身份；SPAcs；NO-FINE-TASK |
| F2-B-09 trim_curve | Trim/Extend/upTo/helpPoint/opposite 枚举默认；不相交失败码/零写；端点/下游身份；SPAcs；NO-FINE-TASK |

### 7.2 跨接口开放决策

1. 是否为 9 项分别补 WBS/P-15 逐接口细任务与 Owner（当前 NO-FINE-TASK=9）；不得用相邻任务冒充完成。
2. 9 个 target DTO 是否进入 shared、何时冻结、是否需要 paramsVersion>0；当前均为 0。
3. 输出曲线身份/版本/下游关联（尤其 edit_curve）；TopologyRef 持久化方案未定。
4. 多输出/ports/OutputRevision 契约未定；当前 ports=[]。
5. SPAcs 授权范围与 Legal/Register 结论；9 项均条件 blocked；不得自行放宽。
6. live Onshape UI 捕获（默认/枚举/条件必填/禁用）未做；paramsVersion 不得前进。
7. 失败稳定错误码与零写判据（逐接口）。
8. shared 1.92 冻结状态冲突（CCB Approved default-off vs freeze matrix Proposed/未签）未统一。
9. 证据资源/隔离栈排期；E2/E3 由 Q1/独立 runner 执行；当前 0 证据。
10. 是否需要 ADR 拆分：FeatureType/DTO/native op/UI 暴露/许可例外分别立 ADR，不得合并绕过。

---

## 8. 不宣称

- 本卷不是 AIRR/ADR/CCB/ARB/Legal 批准；不是接口冻结；不是开工授权；不是实现完成；不是验收证据；不是发布记录。
- 不宣称 9 项中任何一项 `supported`/`full`/`已实现`/`已验收`/`已发布`；registry `doc-explicit`、C-C0 `covered`、组级任务覆盖均不等于能力完成。
- 不宣称任何 target DTO 已存在于 shared、任何 contractHash 已冻结、任何 paramsVersion/definitionVersion 已前进、任何 ports 已定义。
- 不宣称任何许可已清；9 项均条件 blocked-license（SPAcs）；N-130/N-131 为 LICENSE-CHECK；未授权路径只允许 fail-closed/负例。
- 不宣称任何 E0/E1/E2/E3 证据已执行；本卷 0 证据、0 evidenceId。
- 不宣称 F1/F3 已完成或被本卷覆盖；本卷只覆盖 9 个 F2 曲线接口。
- 不改变 Gate 基线：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5/accepted=0；v1 仍是产品默认写路径；shared 1.92 仍 Proposed/未签。
- 本卷未修改产品代码、未 commit、未 push、未发布。

---

## 9. 评审结论（模板映射）

| AIRR 模板项 | 本卷结论 |
|---|---|
| 复用矩阵完成 | **否**：本卷只给简版候选映射（§2.9）；逐接口完整复用矩阵待开工前补齐 |
| 跨仓影响明确 | **是（计划层面）**：§2.10 已列 shared/backend/native/web/editor/viewer/Hub；未执行 |
| P0 例外已登记 | **否**：本卷无新增 P0 例外；许可项按 blocked-license/License-check 处理，须 Legal/Register 另行关闭 |
| ADR | **需要**：新 DTO/FeatureType/params/native op/manifest/UI 暴露/许可处置均需 ADR |
| Owner 签字 | **无正式签字栏**（Owner 文档/方向批准，第二轮；Draft/Proposed） |
| 逐接口完整 AIRR | **否**：本卷是卷级草案；每项开工前仍须按 P-13 完成独立完整 AIRR 并经评审/批准 |
| 任务归位 | **否**：9 项均 NO-FINE-TASK；须先补 WBS/P-15 专属任务 |
| 证据 | **0**：未执行、无 evidenceId |
| 结论 | **不批准开工**；Draft/Proposed，待逐接口 AIRR + ADR/CCB/ARB + Legal/Register + 任务归位 + 证据计划完成后再评审 |

> **最终状态**：Draft / Proposed；catalog-only；9 项 F2 曲线；条件 blocked-license 9；严格 blocked 0；NO-FINE-TASK 9；已执行证据 0；Gate 不变。

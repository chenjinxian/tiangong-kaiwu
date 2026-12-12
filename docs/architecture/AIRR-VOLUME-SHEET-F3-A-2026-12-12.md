# AIRR 卷 — F3 钣金工具 11 项（Sheet Metal F3-01..F3-11）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed；catalog-only。本文是按 AIRR-TEMPLATE 字段逐项展开的完整 AIRR 草案卷，但不是批准、不是实现、不是验收证据、不是接口冻结、不是许可结论、不是发布承诺。**
>
> 日期：2026-12-12。Owner：Owner 文档/方向批准（2026-12-12 第二轮）；P-15 槽位 N3/B3/C4；无正式签字栏。
> 关联需求：C-C0 F3-01..F3-11；`part-studio-interface-registry.json`（registryVersion 0.1.0）；WBS 附录 A/B 的 N-133/N-123、B-130、C-047；P-13 逐项 AIRR；P-15 槽位归属。
> 预计影响仓：`luban-cad/packages/shared`（C-C1 契约消费/扩展，阻塞）、`luban-cad/apps/web`（C-047，阻塞）、私有 `luban-backend/modeling-server`（B-130，阻塞）、私有 `imodel-native`（N-133/N-123/SPAsheet，阻塞）；editor/viewer/itwinjs-core/Hub/webhook-agent 不在本卷产品改动范围。
> 是否需要 ADR：**是（阻塞）**。Sheet Metal 父特征/折弯/展开/表语义、SPAsheet/HLC 许可、FeatureType/DTO/schema、持久身份/端口、任何接口冻结或迁移，均须独立 ADR/CCB/ARB/Legal；本卷不授权上述任一变化。

> **卷计数（文件头自检）**
>
> - 条目：**11**（family = F3 钣金，F3-01..F3-11，11/11；本卷含 F1 **0**、F2 **0**；不含 Flex PCB、Frame、Finish/Make Joint/Tab/Table 等其余 F3 行）。
> - **许可行数：严格 blocked-license 11 行（11/11）**。每行 3 个 LICENSE-GAP 引用（SPAsheet、N-133 HLC、N-123 HLC），共 **33 个许可引用**；条件 blocked 0 行；LICENSE-CHECK 0 行；EXCLUDED 0 行。
> - **NO-FINE-TASK：11/11 条目至少一个维度无专属细任务（维度标记 26：kernel 11、backend 4、UI 11）**。其中 **backend 具名缺口 4 行**（F3-04 `sheet_metal_corner`、F3-05 `sheet_metal_corner_break`、F3-07 `sheet_metal_form`、F3-10 `sheet_metal_joint`；B-130 标签未具名，仅有包级回退）；kernel 11 行仅有 N-133/N-123 族级任务；UI 11 行仅有 C-047 族级任务。逐项见 §1.5。
> - needs-review：**4 行**（F3-01/F3-02/F3-03/F3-10，NR-001/NR-002/NR-003）；doc-explicit 7 行。
> - `paramsVersion=0`：**11/11**；`definitionVersion=0`：**11/11**；`ports=[]`：**11/11**。
> - 已实现 **0**；supported **0**；E2/E3 实测证据 **0**；能力账本 `full=0`；release **0**。
> - Gate 基线（精确，2026-12-12）：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5、accepted=0；v1 仍是产品默认写路径；shared 1.92 为 Proposed（CCB-20261211-003 未签）。
>
> **索引（11/11）**
>
> | # | interfaceId | name | target DTO | 许可 | 任务/NO-FINE-TASK 维度 |
> |---|---|---|---|---|---|
> | F3-01 | `PartStudio/sheet_metal_model` | 钣金模型 (Sheet Metal Model) | `SheetMetalModelTarget` | blocked-license | B-130 `model`；kernel、UI NO-FINE-TASK |
> | F3-02 | `PartStudio/sheet_metal_bend` | 钣金折弯 (Sheet Metal Bend) | `SheetMetalBendTarget` | blocked-license | B-130 `bend`；kernel、UI NO-FINE-TASK |
> | F3-03 | `PartStudio/sheet_metal_bend_relief` | 折弯释放 (Sheet Metal Bend Relief) | `BendReliefTarget` | blocked-license | B-130 `relief`（待确认）；kernel、UI NO-FINE-TASK |
> | F3-04 | `PartStudio/sheet_metal_corner` | 钣金角 (Sheet Metal Corner) | `SheetMetalCornerTarget` | blocked-license | kernel、backend、UI NO-FINE-TASK |
> | F3-05 | `PartStudio/sheet_metal_corner_break` | 角断裂 (Sheet Metal Corner Break) | `CornerBreakTarget` | blocked-license | kernel、backend、UI NO-FINE-TASK |
> | F3-06 | `PartStudio/sheet_metal_flange` | 法兰 (Sheet Metal Flange) | `FlangeTarget` | blocked-license | B-130 `flange`；kernel、UI NO-FINE-TASK |
> | F3-07 | `PartStudio/sheet_metal_form` | 成形 (Sheet Metal Form) | `SheetMetalFormTarget` | blocked-license | kernel、backend、UI NO-FINE-TASK |
> | F3-08 | `PartStudio/sheet_metal_hem` | 折边 (Sheet Metal Hem) | `HemTarget` | blocked-license | B-130 `hem`；kernel、UI NO-FINE-TASK |
> | F3-09 | `PartStudio/sheet_metal_jog` | 错折 (Sheet Metal Jog) | `JogTarget` | blocked-license | B-130 `jog`；kernel、UI NO-FINE-TASK |
> | F3-10 | `PartStudio/sheet_metal_joint` | 修改接缝 (Sheet Metal Modify Joint) | `ModifyJointTarget` | blocked-license | kernel、backend、UI NO-FINE-TASK |
> | F3-11 | `PartStudio/sheet_metal_loft` | 钣金放样 (Sheet Metal Loft) | `SheetMetalLoftTarget` | blocked-license | B-130 `loft`；kernel、UI NO-FINE-TASK |

> **读法**：本卷每个条目都给出“状态/范围、参考/验收、参数/DTO、契约、kernel、backend、UI、solver、身份/历史/ports、事务/undo、权限/审计、测试证据、AI/HITL、许可/blocked-license、版本/default off、回滚、任务/NO-FINE-TASK、开放决策”。所有“验收/证据/目标”均为**计划条件**，不是已执行结果；未执行任何构建、测试、真栈、native、发布命令。

---

## 0. 依据、边界与状态口径

### 0.1 依据

| 来源 | 本卷使用内容 |
|---|---|
| `docs/architecture/AIRR-TEMPLATE.md` | 字段骨架：目标/验收、能力清单、复用矩阵、跨仓影响、数据/事务/安全、测试、回滚、评审结论。本卷按字段展开，但状态仍为 Draft/Proposed。 |
| `docs/architecture/AIRR-CATALOG-SURFACE-SHEET-2026-12-12.md` | F3-01..F3-11 的 catalog-only 行、registry 哈希、许可门图例、B-130/N-133/N-123/C-047 映射、证据等级口径。 |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` | 147 行矩阵；F3 = 22 行、covered 20、excluded 2（Flex PCB，D13）；本卷 11 行均为 F3 钣金工具。 |
| `docs/parity/part-studio-interface-registry.json` | registryVersion 0.1.0；11 行的 `targetDto`、`contractHash`、`fieldMetadata`、`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`evidenceStatus`、`defaultsEvidence`。 |
| `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md` | N-C3/N-C4 任务语义；N-123/N-133 为 LICENSE-GAP/blocked-license；只允许 fail-closed/负例；不得进入 conformance 退出标准或 baseline v1。 |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | 单一 FeatureOp 写管道、ordered evaluator、preview=commit、失败零写、BriefcaseTxns、undo/receipt、读面不写、服务端身份。 |
| `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md` | C-047 钣金/框架 UI 的 E3 真栈要求；jsdom 不算；表单以 manifest/wire 为准；HITL。 |
| `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md` | E0–E4 证据等级；E2/E3 由 Q1/独立 runner 执行并签收；证据记录 schema；`supported` 必须有不可伪造 E2/E3；能力账本 `full=0`。 |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | N3（N-123/N-133）、B3（B-130）、C4（C-047）槽位；B-130 为 blocked-license；逐任务证据目标。 |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B：N-123、N-133、B-130、C-047 的原文语义与依赖。 |
| `docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md` | 既有 Draft/Pending 参考；只用于边界/开放问题对照，**不是**本卷的批准依据。 |

### 0.2 边界（F3 钣金 11 项）

- **是 F3**：本卷 11 项全部 `family=F3`，属 `sheet-metal-frame`，是钣金模型/工具接口；逐项 `interfaceId` 以 `PartStudio/sheet_metal_` 开头（`sheet_metal_loft` 同）。
- **不是 F1/F2**：不是实体特征族（F1 Extrude/Revolve/Sweep/Loft 等），也不是曲面/曲线族（F2 boundary/fill/offset/curve 等）；不得因“Loft/Form/Offset”等词把本卷行改归 F1/F2。
- **不是其余 F3**：不含 `sheet_metal_make_joint`、`sheet_metal_tab`、`sheet_metal_table`、`finish_sheet_metal_model`、Flex PCB 2 行（D13 排除）、Frame 5 行；这 11 项之外的行不在本卷计数。
- **不是特征树/UI 外壳**：本卷不是 `FT-READ`/`FT-EDIT`，不替代 C-047 的 UI 设计，也不替代 B-130 的 evaluator 实现。
- **不是 AIRR-lite**：本卷按 AIRR-TEMPLATE 字段逐项展开，信息量高于 catalog-only；但状态仍是 Draft/Proposed，不构成 Owner/CCB/ARB/Legal 的正式结论，也不替代逐项开工前的独立评审与证据。
- **非目标**：不做产品代码/原型；不做 UI 入口；不做 native op 暴露；不做 schema/迁移；不做能力账本升级；不做发布/配对；不宣称多用户/DR/HA；不把 FreeCAD/其它参考实现当规范；不复制外部工作台代码。

### 0.3 状态口径

1. **Draft/Proposed**：全部 11 行未立项、未批准、未实现、未运行测试、未冻结、未发布。
2. **catalog-only**：C-C0 `covered` 只表示计划覆盖，不等于能力 `supported`/`full`、不等于任务完成、不等于验收证据。
3. **paramsVersion=0**：字段默认/枚举/单位/禁用条件尚未被 live UI 证据冻结；不得把 registry 摘要当冻结规格。
4. **ports=[]**：输出端口/`OutputRef`/`OutputRevision` 尚未定义；多输出产品 evaluator 未实现（P-04）。
5. **contractHash 是 registry 行哈希**：不是接口冻结、评审批准或 manifest 冻结。
6. **blocked-license**：Legal/许可书面结论前只允许 E0/E1 fail-closed/负例；不得产品接线、不得 UI/API 暴露、不得计入 conformance 或 baseline v1。
7. **证据**：本卷未执行任何 E0/E1/E2/E3/E4；不得写“测试绿”“已支持”“已实现”。

### 0.4 Gate 基线（不因本卷改变）

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径；shared 1.92 为 Proposed（CCB-20261211-003 未签）。

---

## 1. 计数、索引、registry 核验与许可门

### 1.1 计数（self-check）

| 项 | 值 | 说明 |
|---|---:|---|
| 本卷条目 | 11 | F3-01..F3-11；11/11 逐项展开 |
| F1 条目 | 0 | 本卷不含 F1 |
| F2 条目 | 0 | 本卷不含 F2 |
| 严格 blocked-license 条目 | 11 | SPAsheet/HLC；见 §1.4 |
| 条件 blocked-license 条目 | 0 | 本卷无 Advanced Covering/SPAoff/SPAcs 子项 |
| LICENSE-CHECK 主路径条目 | 0 | 本卷 11 行均为严格 blocked |
| EXCLUDED 条目 | 0 | Flex PCB 不在本卷 |
| NO-FINE-TASK 条目（至少一个维度） | 11 | 全部 11 行；见 §1.5 |
| NO-FINE-TASK 维度标记 | 26 | kernel 11 + backend 4 + UI 11 |
| backend NO-FINE-TASK 条目 | 4 | F3-04/F3-05/F3-07/F3-10 |
| needs-review 条目 | 4 | F3-01/F3-02/F3-03/F3-10 |
| doc-explicit 条目 | 7 | 其余 7 行 |
| paramsVersion=0 | 11 | registry 观测 |
| definitionVersion=0 | 11 | registry 观测 |
| ports=[] | 11 | registry 观测 |
| 已实现 | 0 | 无产品代码 |
| supported | 0 | 能力账本 full=0 |
| E2/E3 实测证据 | 0 | 未执行 |
| release | 0 | 无发布 |

### 1.2 索引（interfaceId、DTO、registry 状态）

| # | interfaceId | target DTO | registry evidenceStatus | paramsVersion | definitionVersion | ports |
|---|---|---|---|---|---:|---|
| F3-01 | `PartStudio/sheet_metal_model` | `SheetMetalModelTarget` | needs-review（NR-001） | 0 | 0 | `[]` |
| F3-02 | `PartStudio/sheet_metal_bend` | `SheetMetalBendTarget` | needs-review（NR-001） | 0 | 0 | `[]` |
| F3-03 | `PartStudio/sheet_metal_bend_relief` | `BendReliefTarget` | needs-review（NR-002） | 0 | 0 | `[]` |
| F3-04 | `PartStudio/sheet_metal_corner` | `SheetMetalCornerTarget` | doc-explicit | 0 | 0 | `[]` |
| F3-05 | `PartStudio/sheet_metal_corner_break` | `CornerBreakTarget` | doc-explicit | 0 | 0 | `[]` |
| F3-06 | `PartStudio/sheet_metal_flange` | `FlangeTarget` | doc-explicit | 0 | 0 | `[]` |
| F3-07 | `PartStudio/sheet_metal_form` | `SheetMetalFormTarget` | doc-explicit | 0 | 0 | `[]` |
| F3-08 | `PartStudio/sheet_metal_hem` | `HemTarget` | doc-explicit | 0 | 0 | `[]` |
| F3-09 | `PartStudio/sheet_metal_jog` | `JogTarget` | doc-explicit | 0 | 0 | `[]` |
| F3-10 | `PartStudio/sheet_metal_joint` | `ModifyJointTarget` | needs-review（NR-003） | 0 | 0 | `[]` |
| F3-11 | `PartStudio/sheet_metal_loft` | `SheetMetalLoftTarget` | doc-explicit | 0 | 0 | `[]` |

### 1.3 registry 核验（Node 读取口径）

2026-12-12 以 Node 读取 `docs/parity/part-studio-interface-registry.json`：

```js
const r = require('./docs/parity/part-studio-interface-registry.json');
const ids = [
  'sheet_metal_model', 'sheet_metal_bend', 'sheet_metal_bend_relief',
  'sheet_metal_corner', 'sheet_metal_corner_break', 'sheet_metal_flange',
  'sheet_metal_form', 'sheet_metal_hem', 'sheet_metal_jog',
  'sheet_metal_joint', 'sheet_metal_loft',
];
const rows = ids.map((id) => r.interfaces.find((x) => x.interfaceId === `PartStudio/${id}`));
// 观测：11/11 存在；family=F3；paramsVersion=0；definitionVersion=0；ports=[]
```

- `registryVersion = 0.1.0`；`reconciliation.status = unreconciled`；本卷不改变 registry 行内容，不新增/不删除 ID。
- 全部 11 行 `contractHash` 是 registry 行哈希，不是冻结/批准（逐项哈希见 §1.6 与附录 B）。
- `needs-review = 4`（model/bend/bend_relief/joint）：明确保留 NR-001/NR-002/NR-003 交叉引用；不得标 full/frozen。

### 1.4 许可门（blocked-license 行数 = 11）

| # | interfaceId | SPAsheet | N-133（HLC unfold/flat pattern） | N-123（HLC unfold/wrap/snap/compare） | 许可门 |
|---|---|---|---|---|---|
| F3-01 | `PartStudio/sheet_metal_model` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-02 | `PartStudio/sheet_metal_bend` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-03 | `PartStudio/sheet_metal_bend_relief` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-04 | `PartStudio/sheet_metal_corner` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-05 | `PartStudio/sheet_metal_corner_break` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-06 | `PartStudio/sheet_metal_flange` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-07 | `PartStudio/sheet_metal_form` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-08 | `PartStudio/sheet_metal_hem` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-09 | `PartStudio/sheet_metal_jog` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-10 | `PartStudio/sheet_metal_joint` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |
| F3-11 | `PartStudio/sheet_metal_loft` | LICENSE-GAP | LICENSE-GAP | LICENSE-GAP | 严格 BLOCKED-LICENSE |

**许可规则（适用于 11/11）**：

- Legal/许可书面结论前，只允许 E0/E1 负例/fail-closed：稳定 `blocked-license`、零 native op、零写；不得产品接线、不得 UI/API 暴露。
- 不得以应用层近似实现替代授权内核；不得因“编译通过/ctest 通过/模块存在”推断为已授权或 supported。
- 不得进入 conformance 退出标准或 baseline v1 交付集；不得计入 `supported`/`full`。
- 若 Legal 结论只限制 unfold 而允许某些非 unfold 操作，必须由 ADR/AIRR 重新分类，**不得自行放宽**。

### 1.5 NO-FINE-TASK（维度级）与具名任务

**定义**：`NO-FINE-TASK` 指该 interface 在某个维度（kernel/backend/UI）**没有专属细任务 ID**，只能借用族级/包级任务。此时必须在“开放决策”中登记归位问题，开工前由 WBS/P-15/C-C0 Owner 补齐或书面确认；**不得虚构 ID，也不得把包级槽位当作逐项任务完成证据**。

| # | interfaceId | kernel | backend | UI | 说明 |
|---|---|---|---|---|---|
| F3-01 | `sheet_metal_model` | NO-FINE-TASK | B-130 `model` | NO-FINE-TASK | N-133/N-123 族级；C-047 族级 |
| F3-02 | `sheet_metal_bend` | NO-FINE-TASK | B-130 `bend` | NO-FINE-TASK | 同上 |
| F3-03 | `sheet_metal_bend_relief` | NO-FINE-TASK | B-130 `relief`（待确认） | NO-FINE-TASK | `relief` 是否等于 bend_relief 未裁决 |
| F3-04 | `sheet_metal_corner` | NO-FINE-TASK | **NO-FINE-TASK** | NO-FINE-TASK | B-130 标签未具名 corner |
| F3-05 | `sheet_metal_corner_break` | NO-FINE-TASK | **NO-FINE-TASK** | NO-FINE-TASK | B-130 标签未具名 corner_break |
| F3-06 | `sheet_metal_flange` | NO-FINE-TASK | B-130 `flange` | NO-FINE-TASK | N/C 族级 |
| F3-07 | `sheet_metal_form` | NO-FINE-TASK | **NO-FINE-TASK** | NO-FINE-TASK | B-130 标签未具名 form |
| F3-08 | `sheet_metal_hem` | NO-FINE-TASK | B-130 `hem` | NO-FINE-TASK | N/C 族级 |
| F3-09 | `sheet_metal_jog` | NO-FINE-TASK | B-130 `jog` | NO-FINE-TASK | N/C 族级 |
| F3-10 | `sheet_metal_joint` | NO-FINE-TASK | **NO-FINE-TASK** | NO-FINE-TASK | B-130 标签未具名 joint/modify joint |
| F3-11 | `sheet_metal_loft` | NO-FINE-TASK | B-130 `loft` | NO-FINE-TASK | N/C 族级 |

**计数**：

- **条目级（至少一个维度）**：**11/11**。
- **维度标记**：**26** = kernel **11** + backend **4** + UI **11**。
- **backend 具名缺口**：**4**（F3-04/F3-05/F3-07/F3-10）。
- **kernel 缺口**：**11/11**；N-133（N-C4）与 N-123（N-C3）是族级/展开路径任务，不是逐工具 N 任务（§4.3）。
- **UI 缺口**：**11/11**；C-047 是 F3 族级 UI 任务（覆盖 22 行），不是逐工具 C 任务。

**NO-FINE-TASK 规则**：标记不等于“没有包级任务”；B-130/C-047/N-133/N-123 仍是当前族级/包级回退，但无法逐项追溯验收/证据。开工前必须补具名细任务（或新 ID），或在 C-C0/registry 显式登记“包级覆盖”并由 Owner 签字；未完成前不得把族级证据写成逐项验收。

### 1.6 contractHash（registry 行哈希；不是冻结）

| # | interfaceId | contractHash |
|---|---|---|
| F3-01 | `PartStudio/sheet_metal_model` | `sha256:44ab95bf3f3ef3a3f0baccd07be90db2262773005fc5f877800ec4d3b272eb18` |
| F3-02 | `PartStudio/sheet_metal_bend` | `sha256:da7a39d9cd91657d7650d6fe13abaa152d88087c787f7fcfd639b2c74d8c417d` |
| F3-03 | `PartStudio/sheet_metal_bend_relief` | `sha256:045ecab7dd8cdd2b3214ff422b59ecebfe1d444eac366896a0e0c94bc348d4d1` |
| F3-04 | `PartStudio/sheet_metal_corner` | `sha256:f2541b3d04519df8ae4a3f5447b5964b744f4b4b9135747e44ff47dd4af50083` |
| F3-05 | `PartStudio/sheet_metal_corner_break` | `sha256:a4b8f082eb340c9191398153cb097d34824c9fdfdadc774c2ce45a7f4ea25b7c` |
| F3-06 | `PartStudio/sheet_metal_flange` | `sha256:0adfe0647df48d1897f32a95bdf5f5259889db84181bb1114e3f461d769cabb2` |
| F3-07 | `PartStudio/sheet_metal_form` | `sha256:a3e3a3f1b00b1b7362403795cc88c30288c09a5cbcb27e8a94f67082fb68e034` |
| F3-08 | `PartStudio/sheet_metal_hem` | `sha256:86c3c8c77729fedbac45c5f7fefc39e8e10f2f8ee295a934b49487bf51fe9dd5` |
| F3-09 | `PartStudio/sheet_metal_jog` | `sha256:e90ff86229c7e3949fb184e00b13e7c29b13f097c70125207685f8e8ca4af5dd` |
| F3-10 | `PartStudio/sheet_metal_joint` | `sha256:d780dcc44b74ba945a7f7bfa39a3f4c8d95c739e3a131b707a16bc9ffe1dd631` |
| F3-11 | `PartStudio/sheet_metal_loft` | `sha256:b4f89af89c5b837665d9edbb6ce7a0e9355e1a281b7dece16d7ca7f203b90433` |

---

## 2. 横切架构约束（适用于 11/11）

### 2.1 复用矩阵（family 级）

| 仓/层 | 相关能力 | 现有 API/工具/实现 | 结论 | 许可证/备注 |
|---|---|---|---|---|
| `itwinjs-core` | BIS/iModel、事务、显示、选择、undo 基础 | `BriefcaseTxns`、iTwin WebGL、标准事件 | **复用**；不改源码 | 无新增许可 |
| `luban-cad/packages/editor` | 标准工具基类/直改生命周期 | `EditTools.startCommand`、标准 IPC | **复用**；不新增第二套工具/状态机 | 无 |
| `luban-cad/packages/viewer` | 显示/选择/高亮 | 现有 viewer | **复用**；不新增渲染管线 | 无 |
| `luban-cad/packages/shared` | C-C1 跨仓契约 | 现有 shared 1.92（Proposed） | **扩展（阻塞）**：DTO/FeatureType 需 ADR/CCB；不得并行 REST DTO | 自研 |
| 私有 `luban-backend/modeling-server` | FeatureOp/evaluator/事务 | v1 `LubanFeatureRpcInterface` FeatureOp；v2/多输出未实现 | **新建/扩展（阻塞）**：B-130；单一写管道 | 自研 |
| 私有 `imodel-native` | 钣金展开/HLC/折弯内核 | N-133/N-123/SPAsheet（LICENSE-GAP） | **阻塞**：只允许 fail-closed/负例 | SPAsheet/HLC blocked-license |
| `imodelhub-services` | ACL/审计/checkpoint/版本 | 现有 Hub API | **复用**；不伪造多用户/DR/HA | 自研 |
| 官方 clients/BisSchemas | 参考实现/协议 | 官方 clients/schema | **参考**；不作为素材复制 | 官方许可 |
| Onshape live | 唯一产品语义参考 | W0-B F-11-01..03（未 accepted） | **参考/待采集**；未采集前不得标 `F` | 受控证据区 |
| FreeCAD/DanQing | 参考实现 | SheetMetal 工作台等 | **不适用/仅参考**；不复制代码 | 独立许可，需 Legal |

**规则**：优先复用；新建必须证明现有 API/工具/参考实现不满足；参考实现是规格，不是素材。任何阻塞能力不得以应用层近似实现替代。

### 2.2 跨仓影响（family 级）

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | C-C1 DTO/FeatureType（阻塞） | 无（类型层；paramsVersion 0） | 无 | E0/E1 负例 | 不发布 |
| web | C-047（阻塞） | 无 | 无 | E3 目标；jsdom 不算 | 不发布 |
| backend | B-130（阻塞） | 无迁移；params 事实源 | N-133/N-123 | E2 目标；Legal 前仅负例 | 不发布 |
| imodel-native | N-133/N-123/SPAsheet | 无 | blocked-license | E1 负例 | 不发布 |
| editor/viewer | 预期无产品改动 | 无 | 无 | 回归 | 不发布 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 回归 | 不发布 |
| Hub | ACL/审计/checkpoint | 无 | 无 | E1/E2 | 不发布 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| DanQing/参考项目 | 不接入 | 无 | 无 | 无 | 不涉及 |

- 配对：shared → backend → web；版本变更须同批发布并登记冻结矩阵；本卷不执行任何配对。
- 兼容：全部 default off；旧文档只读；不批量改写；不迁移。
- 发布门：Legal/许可、ADR/CCB/ARB、真栈 E2/E3、能力账本升级均未满足；本卷不发布。

### 2.3 单一写管道（P0-04/P-04）

1. 参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；直改只走 `EditTools.startCommand` + 标准 IPC；AI 复用同一 `toolId`/事务/审计。
2. 单一有序执行：`historyPosition` 为唯一执行序；DAG 只做依赖/cycle/dirty/失效校验；不做第二套求值。
3. `params` 是事实源；几何/显示是求值产物；不写第二份几何 stream。
4. preview=commit 同一路径；提交在 `BriefcaseTxns` 内；失败零写；无假成功 no-op；undo/redo 覆盖整组。
5. 读面不写：`getFeatureTree`/`getHistoryTree` 不触发 rebuild/写事务。
6. 服务端身份：actor/groupId/幂等键由服务端绑定；不信任客户端伪造。
7. **Legal 前例外**：11 行 blocked-license，不允许任何产品写路径；负例/fail-closed 必须零写。

### 2.4 kernel（N-C4/N-C3；N-133/N-123）

| 项 | 内容 |
|---|---|
| N-C4 | **N-133**：钣金 unfold/flat pattern（HLC）；`LICENSE-GAP` → blocked-license；依赖 N-123；门 N-010/011/012。 |
| N-C3 | **N-123**：HLC unfold/wrap/snap/compare；`LICENSE-GAP` → blocked-license；门 N-010/011/012。 |
| SPAsheet | LICENSE-GAP → blocked-license；不因“有模块/能编译”而视为已授权。 |
| 逐工具任务 | **无**：WBS 没有为 bend/flange/hem/jog/corner/form/joint/loft 等分配独立 N 任务；N-133/N-123 只覆盖展开/HLC 路径，不证明折弯/成形内核。该缺口见 §4.3。 |
| 允许工作 | E0/E1 fail-closed/负例：稳定 `blocked-license`、零 native op、零写。 |
| 禁止 | 产品接线、native op 暴露、UI/API 入口、conformance、baseline v1、以应用层近似替代。 |

### 2.5 backend（B-C4；B-126..B-132）

- **B-C4 是包**，任务范围为 B-126..B-132；本卷 11 行只映射 **B-130**（钣金 model/bend/flange/hem/jog/relief/tab/loft/finish；依赖 B-011/012/N-133）。
- B-126..B-129 属 F2 曲面/曲线；B-131 属 Frame；B-132 属 MBD/PMI；**不得借用**到本卷。
- B-130 在 P-15 中为 **blocked-license**：Legal 前只允许 E0/E1 负例/fail-closed，不得计为 E2 conformance。
- B-130 的 WBS 标签只具名 9 个子项；本卷 11 行中 7 行具名/可解释，4 行标 **backend NO-FINE-TASK**（条目级 11/11 至少一个维度；§1.5）。
- 后端实现必须走 FeatureOp/ordered evaluator；`feature-executor.ts` 只是 shared 参考模型，不是产品 evaluator；v1 仍是产品默认写路径。

### 2.6 UI（C-C4；C-047）

- 本卷 11 行均映射 **C-047**（钣金/框架 UI；依赖 C-040；WBS 产出“工具 e2e”）。
- C-047 是族级 UI 任务，覆盖 F3 22 行（含 D13 排除项的占位，不实现）；本卷不新增 C ID。
- UI 证据按 P-12 需 **E3 真栈**；jsdom-only/mock-only 不算。
- **Legal 前**：不得出现产品入口/表单/工具栏按钮；只允许负例/fail-closed 状态的设计与测试（稳定错误、无写、无半成功）。
- 表单/默认/禁用/单位/枚举必须来自 manifest/wire + live 证据；不得手写第二套参数；未 accepted 前不得标 `F`。

### 2.7 solver（玄机约束求解器/SolverCore）

- 本卷 11 项**不依赖约束求解器**：钣金折弯/展开/成形不是 2D 草图约束或 3D Mate 求解；无 NS-001..NS-012 任务、无 X-006 依赖、无 SolverCore 契约变更。
- K 因子/折弯扣除/展开长度是参数计算与几何求值，不是约束求解；不得把 SolverCore 引入本卷，也不得用求解器替代内核展开。
- 若未来将钣金参数做成变量表达式，仍走 shared 参数/表达式契约，不新增 solver 接口。

### 2.8 身份/历史/ports

1. **FeatureInstanceId**：每个钣金工具是一个有序特征实例；`sheet_metal_model` 是父特征，其余 10 项是作用于活动钣金体的子工具/编辑特征。
2. **TopologyRef**：选中的折弯边/面/角/接缝/端面必须持久化引用；不得用瞬时数组索引充当身份。
3. **historyPosition**：唯一执行序；重排/回滚/失效按 ordered evaluator；DAG 不做第二套执行。
4. **ports=[]**：11/11 未定义输出端口；不得把隐式 body 或派生 flat pattern 当作 `OutputRef`。
5. **OutputRef/OutputRevision**：未实现；多输出产品 evaluator 未实现（P-04）；本卷不定义端口/输出身份。
6. **派生对象**：flat pattern/钣金表/折弯表是派生视图，不是第二事实源；不作为独立模型或几何 stream 持久化。
7. **历史/undo**：父特征 + 子工具为同一有序历史；Finish（不在本卷）只停用不删除；undo/redo 覆盖整组。

### 2.9 事务/undo（Legal 后目标；Legal 前零写）

- 标准写路径：FeatureOp → ordered evaluator → `BriefcaseTxns` → `onCommitted`/`onModelGeometryChanged`。
- preview 与 commit 同一代码路径；preview 零写；失败零写、无半成功、无部分持久化；错误可诊断；幂等可重试。
- undo/redo 覆盖整组（父特征 + 子工具）；冷重建按序重放；失败 fail-closed。
- **Legal 前**：不存在产品事务；负例必须在入口 fail-closed，零 native op、零写；不得用“预览”绕过。

### 2.10 权限/审计

- Hub 是 PDP；MS/worker/storage 每个入口是 PEP；禁止服务账号直通用户路径。
- 写操作需要 ACL、写租约、租户/actor/groupId；真实用户归因进入 changeset/briefcase/OpLog/audit。
- 读取选中的边/面/体不隐式触发写；读面不写。
- AI/Agent 操作与用户操作同一 `toolId`/事务/审计；不得伪造 actor。
- 受阻能力不得返回“成功 no-op”；必须返回稳定 `blocked-license` 并记录审计（若存在入口）。

### 2.11 测试证据（P-12）

| 层 | 目标 | 当前 | blocked-license 允许 |
|---|---|---|---|
| E0 单元 | 纯函数/契约/解析器 | 未执行 | 允许（负例） |
| E1 契约/组件 | 契约/StandaloneDb/native op 负例 | 未执行 | 允许（fail-closed 负例） |
| E2 真栈隔离 | 后端/native/iModel/IPC | 未执行 | **不允许**用于 conformance |
| E3 端到端 | 真实 UI/Agent 流程 | 未执行 | **不允许**用于 conformance |
| E4 工业/发布 | 发布产物/DR/HA/规模 | 未执行 | 不适用 |

- E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收；实现 Owner 不能自证。
- 证据记录至少含 `evidenceId`、level、taskId/capabilityId、repo/package、commitSha、bundleHash、nativeAddonDigest（适用）、composeProject、ports、volumes/seed、artifactMode（适用）、command/testIds、redTestIds、logs/screenshots/trace、runner/signer、timestamp/result、environment。
- 无 E2/E3 时状态最高只能到 `partial`/`draft`/`gated`；不得写 `supported`/`full`。
- 本卷 11 行均为 blocked-license：Legal 前仅 E0/E1 负例；E2/E3 不得用于 conformance。

### 2.12 AI/HITL

- AI/MCP/Harness 只调用现有 FeatureOp 工具，复用同一 `toolId`/schema/事务/审计；禁止第二套建模 API。
- HITL：预览 → 确认 → 提交；破坏性/不可逆操作必须确认；拒绝/失败可见。
- **blocked-license**：不得向 AI 工具清单暴露该工具；若 AI 请求，入口返回稳定 `blocked-license`、零写；不得让 AI 绕过 Legal 门。
- AI 归因：actor/groupId/幂等键由服务端绑定；AI 不得伪造为用户。

### 2.13 版本/default off

- `paramsVersion=0`、`definitionVersion=0`：默认/枚举/单位/禁用条件未冻结。
- 全部 11 行 **default off**：不得产品启用、不得 UI/API 暴露、不得进入 baseline v1。
- shared 1.92 为 Proposed（CCB-20261211-003 未签）；本卷不 bump 版本、不冻结接口。
- 无 schema/迁移；不写 params；不新增 FeatureType 到产品 manifest。

### 2.14 回滚

- 默认关闭：关闭 feature flag/父特征即可回滚，不需要数据迁移。
- Legal 前不写 params/schema，因此无数据回滚对象；旧文档只读、不受影响。
- Legal 后若启用：schema/params 版本化 + 迁移 + 旧库 fixture + 回滚脚本；先 shadow 后 enforce；任何失败 fail-closed。
- 派生 flat pattern/表可重算；不得把派生数据当事实源回滚。

### 2.15 性能与渲染

- 渲染只走 **iTwin WebGL**（D12）；不新增 shader/离线渲染/DanQing/第二渲染管线。
- flat pattern/钣金表/折弯表是派生显示，不新增第二几何 stream；不写第二份几何事实源。
- 本卷 11 行均为 blocked-license：Legal 前不执行 E3/性能/大模型测试；任何性能预算需 P-16 校准，**不得写成完成条件**。
- 目标性能（Legal 后）：hover/pick、重建、IPC、draw call 按 P-16；当前未测量、无基线。

### 2.16 任务映射（族级）

| 层 | 任务 | 覆盖 | 限制 |
|---|---|---|---|
| kernel | N-C4 N-133 + N-C3 N-123 | 11/11（族级） | blocked-license；只覆盖展开/HLC；无逐工具 N 任务 |
| backend | B-C4 B-130 | 11/11（7 具名 + 4 包级） | blocked-license；B-130 标签未具名 4 项 |
| UI | C-C4 C-047 | 11/11（族级） | blocked-license；不得产品暴露 |
| evidence | Q1/P-12 | 11/11 | 仅 E0/E1 负例；E2/E3 不得计入 |

---

## 3. 逐项 AIRR（11/11）

### F3-01 `PartStudio/sheet_metal_model` — 钣金模型 (Sheet Metal Model)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：把现有零件转换为钣金，或对草图/面加厚生成钣金；折弯/接缝生成钣金表与展开图；支持 Convert/Extrude/Thicken、厚度/半径/方向、Material/Relief。 |
| 参考/验收 | 参考：Onshape Help §3.12.1；registry acceptance（原文摘要，未 live 验证）。正常：Convert/Extrude/Thicken；折弯边/接缝；Include bends；Keep input；厚度/半径/方向；Material/Relief。边界：Symmetric 端型正文写 Blind + Through all、步骤写 Blind only，标 needs-review（NR-001）；厚度/半径必须为正；数值上限未给出—live verification required。失败：无可转换体；折弯边无效；厚度/半径非法。 |
| 参数/DTO | target DTO `SheetMetalModelTarget`。registry fieldMetadata：`mode`（enum）、`entities`（selection array，min 1）、`excludeFaces`（selection array）、`bendEdges`（selection array）、`includeBends`（boolean）、`keepInputParts`（boolean）、`thickness`（quantity/length）、`thicknessDirection`（enum）、`bendRadius`（quantity/length）、`flipDirection`（boolean）、`material`（string）、`relief`（string）；variant = convert/extrude/thicken。paramsVersion=0，默认未冻结；registry defaultsEvidence：convert；thickness 0.002 m；bend radius 0.002 m；gap 0 m；include bends/keep input off（Appendix D live UI，非冻结）；NR-001 未决。 |
| 契约 | C-C1（唯一跨仓契约）；`contractHash sha256:44ab95bf3f3ef3a3f0baccd07be90db2262773005fc5f877800ec4d3b272eb18`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。contractHash 是 registry 行哈希，不是冻结/批准。 |
| kernel | N-C4：N-133（unfold/flat pattern，HLC；LICENSE-GAP → blocked-license）；N-C3：N-123（HLC unfold/wrap/snap/compare；LICENSE-GAP → blocked-license）；N-133 依赖 N-123；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133 直接对应展开/flat pattern，但不覆盖 Convert/Extrude/Thicken 的造体侧；无逐工具 N 任务（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4（B-126..B-132 包）；B-130（具名 `model`；依赖 B-011/012/N-133）；B-130 为 blocked-license（P-15：Legal 前仅 fail-closed/负例）。B-126..B-129 属 F2、B-131 属 Frame、B-132 属 MBD，不借用。 |
| UI | C-C4；C-047（钣金/框架 UI；依赖 C-040；目标 E3 真栈）。Legal 前不得产品暴露；仅允许负例/fail-closed 状态设计与测试；jsdom 不算。 |
| solver | **N/A**：不经玄机约束求解器/SolverCore；无 NS 任务、无 X-006；K/展开计算不是约束求解。 |
| 身份/历史/ports | `sheet_metal_model` 是父特征；FeatureInstanceId 持久；折弯边/面/接缝用 TopologyRef；`historyPosition` 有序；flat pattern/钣金表是派生视图（非第二事实源）。ports=[]；OutputRef/OutputRevision 未定义；不得把隐式 body 当输出端口。 |
| 事务/undo | Legal 后目标：FeatureOp → ordered evaluator → `BriefcaseTxns`；preview=commit；失败零写；父/子组 undo/redo；标准事件 `onCommitted`/`onModelGeometryChanged`。**Legal 前：无产品事务，负例零写、零 native op。** |
| 权限/审计 | 需 ACL/写租约/租户/actor/groupId；Hub PDP，MS/worker 每入口 PEP；真实用户归因进入 changeset/briefcase/OpLog/audit；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 native op + E2 backend 真栈 + E3 C-047 UI；独立 runner/Q1 签收。Legal 前仅 E0/E1 负例：无可转换体、折弯边无效、厚度/半径非法、NR-001、blocked-license 稳定错误；零写。E2/E3 不得用于 conformance。 |
| AI/HITL | 复用同一 FeatureOp/`toolId`；MCP/Harness 只调用现有工具；预览→确认→提交；转换/加厚等可能改变体，AI 必须 HITL；blocked-license 下不得暴露工具，请求返回稳定错误、零写；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet LICENSE-GAP；N-133 HLC LICENSE-GAP；N-123 HLC LICENSE-GAP。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线；不得进入 conformance/baseline v1；不得以应用层近似实现替代。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；不新增产品 FeatureType；shared 1.92 仍 Proposed；无 release、无迁移。 |
| 回滚 | 关闭父特征/feature flag；不写 params；无迁移；旧文档只读；Legal 后若启用，schema/params 版本化 + 迁移 + 旧库 fixture + 回滚；派生 flat pattern 可重算。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK（N-133/N-123 族级，无逐工具 N）；backend：B-130 具名 `model`；UI：NO-FINE-TASK（C-047 族级）。开放决策：逐工具 N/C 任务归位（§4.2/§4.3）。 |
| 开放决策 | NR-001 Symmetrical/endBound 裁决；厚度/半径默认 0.002 m 的 live 复核；Convert/Extrude/Thicken 三模式输出身份；flat pattern/表派生身份；SPAsheet/HLC 许可；逐工具内核任务分配；B-130 族级证据能否覆盖父特征。 |

### F3-02 `PartStudio/sheet_metal_bend` — 钣金折弯 (Sheet Metal Bend)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：沿参考线折弯钣金面；控制折弯对齐、角度、K 因子/半径。 |
| 参考/验收 | 参考：Onshape Help §3.12.2；registry acceptance（原文摘要，未 live 验证）。正常：参考线/面；对齐六种；角度三种；自定义半径/K 因子。边界：Symmetric 端型冲突（NR-001）；角度/K 因子范围未完全写死—live verification required。失败：参考线/面无效；角度非法；非钣金面。 |
| 参数/DTO | target DTO `SheetMetalBendTarget`。registry fieldMetadata：`bendLine`（reference）、`face`（reference）、`holdOppositeSide`（boolean）、`alignment`（enum）、`angleControl.kind`（enum）、`angleControl.value`（angle；kind==angle）、`angleControl.ref`（reference；kind∈{alignToGeometry, angleFromDirection}）、`angleControl.angle`（angle；kind==angleFromDirection）、`bendRadius`（length）、`kFactor`（number）。paramsVersion=0，无权威默认；NR-001 未决。 |
| 契约 | C-C1；`contractHash sha256:da7a39d9cd91657d7650d6fe13abaa152d88087c787f7fcfd639b2c74d8c417d`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（均 HLC；LICENSE-GAP → blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。**N-133/N-123 只覆盖展开/HLC，不覆盖折弯本身**；逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130（具名 `bend`；依赖 B-011/012/N-133）；blocked-license。不借用 B-126..B-129/B-131/B-132。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）。Legal 前不得产品暴露；只允许负例/fail-closed 状态。 |
| solver | **N/A**：无 SolverCore/NS 依赖；K 因子/角度是参数计算，不是约束求解。 |
| 身份/历史/ports | 作用于活动钣金体的子特征；bendLine/face 用持久 TopologyRef；`historyPosition` 有序；每次折弯生成/修改折弯特征；flat pattern 派生重算。ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → ordered evaluator → BriefcaseTxns；preview=commit；失败零写；undo/redo 整组；标准事件。Legal 前无产品事务，负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；选择引用必须同文档；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 独立签收。Legal 前 E0/E1 负例：非钣金面、参考线/面无效、角度非法、K 因子越界、NR-001、blocked-license；零写。E2/E3 不计入 conformance。 |
| AI/HITL | 同一 FeatureOp/`toolId`；AI 折弯必须预览→确认→提交；blocked-license 不暴露；拒绝/失败可见；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前只允许 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1；不得近似替代。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭子特征/flag；不写 params；无迁移；undo 恢复上一体与派生 flat pattern；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK（N-133/N-123 族级）；backend：B-130 具名 `bend`；UI：NO-FINE-TASK（C-047 族级）。开放决策：逐工具 N/C 任务归位。 |
| 开放决策 | NR-001 对齐六种/角度三种枚举与默认；K 因子/半径范围；非钣金面稳定失败码；折弯内核逐工具任务；SPAsheet/HLC 许可。 |

### F3-03 `PartStudio/sheet_metal_bend_relief` — 折弯释放 (Sheet Metal Bend Relief)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：在折弯端部创建释放槽；控制类型/尺寸。 |
| 参考/验收 | 参考：Onshape Help §3.12.3；registry acceptance（原文摘要，未 live 验证）。正常：类型/尺寸；释放槽生成。边界：depth scale 上限正文 5.00、步骤 2.00，冲突标 needs-review（NR-002）。失败：边无效；尺寸非法。 |
| 参数/DTO | target DTO `BendReliefTarget`。registry fieldMetadata：`edge`（reference）、`type`（string）、`size`（quantity/length）、`depthScale`（number）。paramsVersion=0；NR-002 未决；无冻结默认。 |
| 契约 | C-C1；`contractHash sha256:045ecab7dd8cdd2b3214ff422b59ecebfe1d444eac366896a0e0c94bc348d4d1`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖释放槽成形的逐工具内核；逐工具任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130（标签 `relief`；按 bend relief 解释，**待 WBS 逐项确认**；依赖 B-011/012/N-133）；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖；尺寸/比例是参数，不是求解。 |
| 身份/历史/ports | 作用于折弯的释放特征；edge 用 TopologyRef；`historyPosition` 有序；释放槽影响派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：边无效、尺寸非法、depthScale 越界（5.00 vs 2.00）、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须预览→确认→提交；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；undo 恢复；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK（N-133/N-123 族级）；backend：B-130 `relief`（视为具名，需确认是否等于 bend_relief；若否，则 backend 也 NO-FINE-TASK）；UI：NO-FINE-TASK（C-047 族级）。开放决策：`relief` 标签裁决 + 逐工具 N/C 任务归位。 |
| 开放决策 | NR-002 depthScale 上限 5.00 vs 2.00；`relief` 标签是否覆盖 bend relief；type 枚举/尺寸默认；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-04 `PartStudio/sheet_metal_corner` — 钣金角 (Sheet Metal Corner)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：修改单个钣金角；释放类型 Square/Rectangle/Round/Closed/Simple；Sized 或 Scaled。 |
| 参考/验收 | 参考：Onshape Help §3.12.4；registry acceptance（原文摘要，未 live 验证）。正常：六种释放；Sized/Scaled；单角。边界：scale 1..2；多角同选不满足单角定义。失败：多角同选；角无效；scale 越界。 |
| 参数/DTO | target DTO `SheetMetalCornerTarget`。registry fieldMetadata：`corner`（reference）、`reliefType`（enum）、`width`（length；conditional sized relief）、`scale`（number；min 1、max 2；conditional scaled relief）；variant = squareSized/rectangleScaled/roundSized/roundScaled/closed/simple。paramsVersion=0；spec 仅给 scale 1..2，其他默认未给。 |
| 契约 | C-C1；`contractHash sha256:f2541b3d04519df8ae4a3f5447b5964b744f4b4b9135747e44ff47dd4af50083`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖角释放的逐工具内核；逐工具任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130 **包级**（标签未具名 corner）；**NO-FINE-TASK**；依赖 B-011/012/N-133；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖。 |
| 身份/历史/ports | 单角编辑特征；corner 用 TopologyRef；`historyPosition` 有序；释放类型/尺寸改变派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：多角同选、角无效、scale 越界、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；undo 恢复；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK；backend：NO-FINE-TASK（B-130 标签未具名 corner，仅包级回退）；UI：NO-FINE-TASK。开放决策：补具名 B 细任务（建议 B-130a 或新 B ID）或 Owner 书面确认包级覆盖；逐工具 N/C 任务归位。 |
| 开放决策 | 六种释放/Sized vs Scaled 默认；scale 1..2；单角限制与多角同选错误；NO-FINE-TASK 分配；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-05 `PartStudio/sheet_metal_corner_break` — 角断裂 (Sheet Metal Corner Break)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：对钣金角做断裂处理（单角/多角、尺寸、类型）。 |
| 参考/验收 | 参考：Onshape Help §3.12.5；registry acceptance（原文摘要，未 live 验证）。正常：单角/多角；尺寸；类型。边界：No numeric bound specified—live verification required；尺寸/类型限制未在规格中给出。失败：角无效；尺寸非法。 |
| 参数/DTO | target DTO `CornerBreakTarget`。registry fieldMetadata：`corner`（reference）、`size`（quantity/length）、`type`（string）。paramsVersion=0；无权威默认；数值边界未给出。 |
| 契约 | C-C1；`contractHash sha256:a4b8f082eb340c9191398153cb097d34824c9fdfdadc774c2ce45a7f4ea25b7c`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130 **包级**（标签未具名 corner_break）；**NO-FINE-TASK**；依赖 B-011/012/N-133；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖。 |
| 身份/历史/ports | 角断裂特征；corner 用 TopologyRef；`historyPosition` 有序；影响派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：角无效、尺寸非法、类型非法、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；undo 恢复；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK；backend：NO-FINE-TASK（B-130 标签未具名 corner_break，仅包级回退）；UI：NO-FINE-TASK。开放决策：补具名 B 细任务或 Owner 书面确认包级覆盖；逐工具 N/C 任务归位。 |
| 开放决策 | 尺寸/类型限制与顺序限制未在规格给出；单角/多角语义；NO-FINE-TASK 分配；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-06 `PartStudio/sheet_metal_flange` — 法兰 (Sheet Metal Flange)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：沿边/侧面创建壁，通过折弯连接；支持对齐、端条件、角度、Automatic miter、Partial、Second bound。 |
| 参考/验收 | 参考：Onshape Help §3.12.6；registry acceptance（原文摘要，未 live 验证）。正常：边/侧面；对齐；三种端条件；三种角度控制；Automatic miter；自定义半径；Partial；Second bound。边界：端条件必须可达；角度/距离范围未完全给出—live verification required。失败：边无效；端条件不可达；角度非法。 |
| 参数/DTO | target DTO `FlangeTarget`。registry fieldMetadata：`edges`（selection array，min 1）、`alignment`（enum）、`endType`（enum）、`distance`（length；endType==blind）、`endRef`（reference；endType∈{upToEntity, upToEntityWithOffset}）、`endOffset`（length；endType==upToEntityWithOffset）、`angleControl.kind`（enum）、`angleControl.angle`（angle）、`angleControl.ref`（reference）、`automaticMiter`（boolean）、`miterAngle`（angle）、`useModelBendRadius`（boolean）、`bendRadius`（length）、`partial.offset`（length）、`partial.chain`（enum）、`partial.flip`（boolean）、`partial.holdAdjacentEdges`（boolean）、`secondBound.endType`（enum）、`secondBound.distance`（length）、`secondBound.endRef`（reference）、`secondBound.offset`（length）。paramsVersion=0；无权威默认。 |
| 契约 | C-C1；`contractHash sha256:0adfe0647df48d1897f32a95bdf5f5259889db84181bb1114e3f461d769cabb2`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖法兰折弯/端条件；逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130（具名 `flange`；依赖 B-011/012/N-133）；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖；端条件/角度是几何求值，不是约束求解。 |
| 身份/历史/ports | 法兰特征；edges/endRef 用 TopologyRef；`historyPosition` 有序；Partial/Second bound 影响体与派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：边无效、端条件不可达、角度非法、Second bound 无效、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；undo 恢复；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK（N-133/N-123 族级）；backend：B-130 具名 `flange`；UI：NO-FINE-TASK（C-047 族级）。开放决策：逐工具 N/C 任务归位。 |
| 开放决策 | 三种端条件/三种角度控制/Automatic miter/Partial/Second bound 枚举与默认；端条件不可达稳定失败码；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-07 `PartStudio/sheet_metal_form` — 成形 (Sheet Metal Form)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：在钣金上应用标准/自定义成形工具；支持当前文档/其它文档/库与定位/旋转。 |
| 参考/验收 | 参考：Onshape Help §3.12.7；registry acceptance（原文摘要，未 live 验证）。正常：当前文档/其它文档/库；定位/旋转。边界：成形工具来源三选一；面无钣金时不得应用。失败：成形工具无效；面无钣金。 |
| 参数/DTO | target DTO `SheetMetalFormTarget`。registry fieldMetadata：`face`（reference）、`form.documentId`（string）、`form.formId`（string）、`form.library`（string）、`position`（reference）、`rotation`（angle）。paramsVersion=0；无权威默认。 |
| 契约 | C-C1；`contractHash sha256:a3e3a3f1b00b1b7362403795cc88c30288c09a5cbcb27e8a94f67082fb68e034`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖成形工具应用；逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130 **包级**（标签未具名 form）；**NO-FINE-TASK**；依赖 B-011/012/N-133；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露；Form 库选择 UI 也不得产品化。 |
| solver | **N/A**：无 SolverCore/NS 依赖。 |
| 身份/历史/ports | 成形特征；face/position 用 TopologyRef；Form 资产以 documentId/formId/library 引用并需版本化；`historyPosition` 有序；影响派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；Form 资产来源/库需访问权限与审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：成形工具无效、面无钣金、库/文档引用无效、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；Form 库引用不得绕过权限；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Form 库内容/版本/权限/许可另立，未清前同样不得产品接线；Legal 前 fail-closed/负例；不得 conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；Form 库版本未冻结；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；移除 Form 引用；库版本 pin/回退；undo 恢复体与 flat pattern；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK；backend：NO-FINE-TASK（B-130 标签未具名 form，仅包级回退）；UI：NO-FINE-TASK。开放决策：补具名 B 细任务或 Owner 书面确认包级覆盖；Form 库另立许可/版本任务；逐工具 N/C 任务归位。 |
| 开放决策 | Form 库来源/版本/权限/许可；定位/旋转默认；无钣金面稳定失败码；NO-FINE-TASK 分配；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-08 `PartStudio/sheet_metal_hem` — 折边 (Sheet Metal Hem)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：沿边/侧面创建 Straight/Rolled/Teardrop 折边；控制长度/内半径/角度/对齐/角类型。 |
| 参考/验收 | 参考：Onshape Help §3.12.8；registry acceptance（原文摘要，未 live 验证）。正常：三种类型；Flattened；内半径/长度/滚角；Minimal gap；对齐/角类型。边界：Rolled 的 rollAngle 必须 >180；其它范围未给出—live verification required。失败：边无效；滚角 ≤180；长度非法。 |
| 参数/DTO | target DTO `HemTarget`。registry fieldMetadata：`edges`（selection array，min 1）、`flip`（boolean）、`type`（enum）、`flattened`（boolean）、`innerRadius`（length）、`totalLength`（length）、`rollAngle`（angle）、`useMinimalGap`（boolean）、`gap`（length）、`alignment`（enum）、`cornerType`（enum）；variant = straight/rolled/teardrop。paramsVersion=0；无权威默认。 |
| 契约 | C-C1；`contractHash sha256:86c3c8c77729fedbac45c5f7fefc39e8e10f2f8ee295a934b49487bf51fe9dd5`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖折边成形；逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130（具名 `hem`；依赖 B-011/012/N-133）；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖。 |
| 身份/历史/ports | 折边特征；edges 用 TopologyRef；`historyPosition` 有序；三种类型影响体与派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：边无效、rollAngle ≤180、长度非法、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；undo 恢复；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK（N-133/N-123 族级）；backend：B-130 具名 `hem`；UI：NO-FINE-TASK（C-047 族级）。开放决策：逐工具 N/C 任务归位。 |
| 开放决策 | Straight/Rolled/Teardrop 默认；rollAngle>180 校验；Minimal gap/角类型枚举；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-09 `PartStudio/sheet_metal_jog` — 错折 (Sheet Metal Jog)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：沿参考线对钣金做两反向折弯，形成 S/Z 形；支持 Offset/Angle/对齐/方向。 |
| 参考/验收 | 参考：Onshape Help §3.12.9；registry acceptance（原文摘要，未 live 验证）。正常：参考线/面；Offset；Angle；对齐/方向。边界：No numeric bound specified—live verification required；alignment/orientation 的完整枚举未在规格中给出。失败：面无效；偏移非法。 |
| 参数/DTO | target DTO `JogTarget`。registry fieldMetadata：`bendLine`（reference）、`face`（reference）、`holdOppositeSide`（boolean）、`offset`（length）、`angle`（angle）、`alignment`（string）、`orientation`（string）。paramsVersion=0；无权威默认；枚举/边界未冻结。 |
| 契约 | C-C1；`contractHash sha256:e90ff86229c7e3949fb184e00b13e7c29b13f097c70125207685f8e8ca4af5dd`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖错折；逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130（具名 `jog`；依赖 B-011/012/N-133）；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖。 |
| 身份/历史/ports | 错折特征；bendLine/face 用 TopologyRef；`historyPosition` 有序；两反向折弯影响体与派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：面无效、偏移非法、角度非法、枚举无效、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；undo 恢复；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK（N-133/N-123 族级）；backend：B-130 具名 `jog`；UI：NO-FINE-TASK（C-047 族级）。开放决策：逐工具 N/C 任务归位。 |
| 开放决策 | alignment/orientation 完整枚举未在规格给出；Offset/Angle 范围；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-10 `PartStudio/sheet_metal_joint` — 修改接缝 (Sheet Metal Modify Joint)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：修改钣金接缝/折弯接缝类型与参数（Gap/Overlap）。 |
| 参考/验收 | 参考：Onshape Help §3.12.10；registry acceptance（原文摘要，未 live 验证）。正常：接缝类型；Gap/Overlap。边界：K Factor 原文 “-1000 to 1.00” 单位/范围可疑，标 needs-review（NR-003）。失败：接缝无效；参数非法。 |
| 参数/DTO | target DTO `ModifyJointTarget`。registry fieldMetadata：`joint`（reference）、`type`（string）、`gap`（length）、`overlap`（length）。paramsVersion=0；NR-003 未决；无冻结默认。注意：NR-003 指 K Factor，但 registry fieldMetadata 未列 `kFactor` 字段—需裁决。 |
| 契约 | C-C1；`contractHash sha256:d780dcc44b74ba945a7f7bfa39a3f4c8d95c739e3a131b707a16bc9ffe1dd631`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖接缝修改；逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130 **包级**（标签未具名 joint/modify joint）；**NO-FINE-TASK**；依赖 B-011/012/N-133；blocked-license。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖。 |
| 身份/历史/ports | 修改接缝/折弯接缝特征；joint 用 TopologyRef；`historyPosition` 有序；Gap/Overlap 影响体与派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：接缝无效、参数非法、NR-003、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；恢复原接缝参数；undo；不写 params；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK；backend：NO-FINE-TASK（B-130 标签未具名 joint/modify joint，仅包级回退）；UI：NO-FINE-TASK。开放决策：补具名 B 细任务或 Owner 书面确认包级覆盖；逐工具 N/C 任务归位。 |
| 开放决策 | NR-003 K Factor “-1000 to 1.00” 单位/范围裁决；K Factor 字段是否进入 DTO；Gap/Overlap 默认；NO-FINE-TASK 分配；逐工具内核任务；SPAsheet/HLC 许可。 |

### F3-11 `PartStudio/sheet_metal_loft` — 钣金放样 (Sheet Metal Loft)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft/Proposed；catalog-only；未立项/未批准/未实现/无证据。** family=F3（钣金；非 F1/F2）。范围：在钣金截面之间放样；控制多截面/厚度/半径。 |
| 参考/验收 | 参考：Onshape Help §3.12.11；registry acceptance（原文摘要，未 live 验证）。正常：多截面；厚度/半径。边界：厚度必须为正；数值上限未给出—live verification required。失败：截面无效；厚度非法。 |
| 参数/DTO | target DTO `SheetMetalLoftTarget`。registry fieldMetadata：`profiles`（selection array，min 1，ordered）、`thickness`（length）、`bendRadius`（length）。paramsVersion=0；无权威默认；顺序/上限未冻结。 |
| 契约 | C-C1；`contractHash sha256:b4f89af89c5b837665d9edbb6ce7a0e9355e1a281b7dece16d7ca7f203b90433`；paramsVersion 0 / definitionVersion 0；ports=[]；registryVersion 0.1.0。哈希不是冻结/批准。 |
| kernel | N-C4 N-133 + N-C3 N-123（HLC；blocked-license）；SPAsheet LICENSE-GAP；门 N-010/011/012。N-133/N-123 不覆盖钣金放样；逐工具内核任务缺失（§4.3）。Legal 前只允许 fail-closed/负例。 |
| backend | B-C4；B-130（具名 `loft`；依赖 B-011/012/N-133）；blocked-license。注意：B-130 的 `loft` 是钣金放样，不是 F1 的实体 Loft；不得混用。 |
| UI | C-C4；C-047（依赖 C-040；E3 目标）；Legal 前不得产品暴露。 |
| solver | **N/A**：无 SolverCore/NS 依赖；截面/厚度是几何求值，不是约束求解。 |
| 身份/历史/ports | 钣金放样特征；profiles 有序且用持久引用；`historyPosition` 有序；厚度/半径影响体与派生 flat pattern；ports=[]；无 OutputRef/OutputRevision。 |
| 事务/undo | Legal 后：FeatureOp → BriefcaseTxns；preview=commit；失败零写；undo 整组；标准事件。Legal 前负例零写。 |
| 权限/审计 | ACL/写租约/租户/actor/groupId/审计；AI 同审计；不得服务账号直通。 |
| 测试证据 | 当前：未执行、无证据。目标（Legal 后）：E1 + E2 + E3；Q1 签收。Legal 前 E0/E1 负例：截面无效、厚度非法、半径非法、profile 顺序无效、blocked-license；零写；E2/E3 不计入 conformance。 |
| AI/HITL | 同一工具/事务；AI 必须 HITL；blocked-license 不暴露；禁止第二套 API。 |
| 许可/blocked-license | **严格 BLOCKED-LICENSE**：SPAsheet + N-133 + N-123。Legal 前 fail-closed/负例；不得产品接线/UI/API/conformance/baseline v1。 |
| 版本/default off | paramsVersion 0；definitionVersion 0；default off；不进入 baseline v1；无迁移；shared 1.92 Proposed。 |
| 回滚 | 关闭特征/flag；不写 params；profiles 保留；undo 恢复；flat pattern 重算；Legal 后 schema 版本化 + 回滚。 |
| 任务/NO-FINE-TASK | kernel：NO-FINE-TASK（N-133/N-123 族级）；backend：B-130 具名 `loft`；UI：NO-FINE-TASK（C-047 族级）。开放决策：逐工具 N/C 任务归位。 |
| 开放决策 | 多截面选择/order/厚度/半径范围；截面无效/厚度非法稳定失败码；逐工具内核任务；SPAsheet/HLC 许可；与 F1 Loft 的边界。 |

---

## 4. 横切任务、许可与开放决策

### 4.1 任务映射（11/11）

| 层 | 任务 | 覆盖 | 具名/包级 | 限制 |
|---|---|---|---|---|
| kernel | N-C4 N-133 + N-C3 N-123 | 11/11 | 族级/展开路径 | blocked-license；不覆盖逐工具折弯/成形；无逐工具 N 任务 |
| backend | B-C4 B-130 | 11/11 | 7 具名 + 4 包级 | blocked-license；4 行 backend NO-FINE-TASK |
| UI | C-C4 C-047 | 11/11 | 族级 | 不得产品暴露；E3 目标；jsdom 不算 |
| evidence | Q1/P-12 | 11/11 | 族级 | 仅 E0/E1 负例；E2/E3 不计入 conformance |

### 4.2 NO-FINE-TASK 与具名任务

**条目级**：**11/11** 至少一个维度 NO-FINE-TASK；**维度标记 26** = kernel **11** + backend **4** + UI **11**。

- **kernel（11/11）**：N-133（N-C4）与 N-123（N-C3）是族级/展开路径任务，不是逐工具 N 任务；不得把 N-133/N-123 的族级证据写成该工具的逐项内核验收。
- **backend（4/11）**：F3-04 corner、F3-05 corner_break、F3-07 form、F3-10 joint；B-130 的 WBS 标签为“钣金 model/bend/flange/hem/jog/relief/tab/loft/finish”，未具名上述 4 项，B-130 仅作包级回退。
- **UI（11/11）**：C-047 是 F3 族级 UI 任务（覆盖 22 行），不是逐工具 C 任务。

**开放决策（NO-FINE-TASK 归位）**：

1. kernel：由 N1/N3 在 N-C3/N-C4 下补逐工具内核任务，或明确“统一钣金建模 op”的覆盖范围；同步 P-02/P-15/WBS。
2. backend：补具名 B 细任务（建议 `B-130a` 或新 B ID，需同步 WBS/P-15/C-C0），或由 Owner 书面确认“B-130 包级覆盖”并登记到 registry/C-C0；未完成前，不得把 B-130 的族级证据写成该工具的逐项验收。
3. UI：补具名 C 子任务，或由 Owner 书面确认 C-047 的包级覆盖；未完成前，不得把 C-047 的族级 e2e 写成该工具的逐项 UI 证据。

**backend 具名/可解释（7）**：model、bend、bend_relief（`relief` 待确认）、flange、hem、jog、loft。

- `bend_relief` 依赖 `relief` 标签的字面解释；若 Owner 判定不覆盖，则 backend 也标 NO-FINE-TASK（backend 缺口变为 5，维度标记变为 27）。
- 具名不等于已批准/已实现；仍受 blocked-license、paramsVersion=0、ports=[]、无证据约束。

### 4.3 逐工具内核任务缺口（11/11）

- N-133 的 WBS 语义是“钣金 unfold/flat pattern（HLC）”；N-123 是“HLC unfold/wrap/snap/compare”。两者覆盖的是展开/HLC，不是 bend/flange/hem/jog/corner/form/joint/loft 的建模内核。
- 本卷 11 项均缺“逐工具 N 任务”；不得把 N-133/N-123 的族级任务当作逐工具内核验收。
- 开放决策：由 N1/N3 在 N-C3/N-C4 下补逐工具内核任务（或明确“统一钣金建模 op”覆盖范围），并同步 P-02/P-15/WBS；Legal 前所有相关任务仍为 blocked-license。

### 4.4 许可与 Legal 门（11/11）

1. SPAsheet、N-133、N-123 均为 LICENSE-GAP → blocked-license；Legal 书面结论前只允许 fail-closed/负例。
2. 不得产品接线、不得 UI/API 暴露、不得进入 conformance 退出标准或 baseline v1。
3. 不得以应用层近似实现替代；不得因“模块存在/编译通过/ctest 通过”推断为授权。
4. 若 Legal 只允许部分非 unfold 操作，必须由 ADR/AIRR 重新分类，逐项登记；不得自行放宽。
5. Form 库/标准件库/型材库等资产内容另有许可/版本/权限问题，不因 SPAsheet 结论自动解决。

### 4.5 身份/端口/执行器缺口（11/11）

- `ports=[]`：无 OutputRef/OutputRevision；多输出产品 evaluator 未实现；不得把隐式 body 当端口。
- 父特征/子工具关系、flat pattern/表派生身份、TopologyRef 持久化规则未冻结；需在 B-010/B-011/B-012 与 ADR 中解决。
- FeatureOp v2 产品化未完成；v1 仍是产品默认写路径；本卷不改变默认。

### 4.6 live 证据缺口（11/11）

- registry 的 acceptance/defaults 是文档摘要；W0-B F-11-01..03 未 accepted；live 字段/默认/禁用/预览/失败未采集。
- `paramsVersion=0`：默认/枚举/单位/禁用条件未冻结；NR-001/NR-002/NR-003 仍 open。
- 本卷未执行任何 live 采集；不得把文档摘要当 live 证据。

---

## 5. 测试证据计划（当前：未执行）

### 5.1 证据等级与 11 行状态

| # | interfaceId | 当前证据 | Legal 前允许 | Legal 后目标最低 | 备注 |
|---|---|---|---|---|---|
| F3-01 | `sheet_metal_model` | 无（catalog-only） | E0/E1 负例/fail-closed | E1+E2+E3 | 父特征/flat pattern |
| F3-02 | `sheet_metal_bend` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | 折弯/K 因子 |
| F3-03 | `sheet_metal_bend_relief` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | NR-002 |
| F3-04 | `sheet_metal_corner` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | NO-FINE-TASK |
| F3-05 | `sheet_metal_corner_break` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | NO-FINE-TASK |
| F3-06 | `sheet_metal_flange` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | 端条件 |
| F3-07 | `sheet_metal_form` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | NO-FINE-TASK；库许可 |
| F3-08 | `sheet_metal_hem` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | rollAngle>180 |
| F3-09 | `sheet_metal_jog` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | 枚举未冻结 |
| F3-10 | `sheet_metal_joint` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | NR-003；NO-FINE-TASK |
| F3-11 | `sheet_metal_loft` | 无 | E0/E1 负例/fail-closed | E1+E2+E3 | 钣金 Loft≠F1 Loft |

### 5.2 负例清单（Legal 前唯一允许的测试方向）

| # | 负例 | 期望 |
|---|---|---|
| F3-01 | 无可转换体；折弯边无效；厚度/半径非法；NR-001 | 稳定错误、零 native op、零写；不暴露产品入口 |
| F3-02 | 非钣金面；参考线/面无效；角度非法；K 因子越界；NR-001 | 同上 |
| F3-03 | 边无效；尺寸非法；depthScale 越界（5.00 vs 2.00） | 同上 |
| F3-04 | 多角同选；角无效；scale 越界（<1 或 >2） | 同上 |
| F3-05 | 角无效；尺寸非法；类型非法 | 同上 |
| F3-06 | 边无效；端条件不可达；角度非法；Second bound 无效 | 同上 |
| F3-07 | 成形工具无效；面无钣金；库/文档引用无效 | 同上 |
| F3-08 | 边无效；rollAngle ≤180；长度非法 | 同上 |
| F3-09 | 面无效；偏移非法；角度非法；枚举无效 | 同上 |
| F3-10 | 接缝无效；参数非法；NR-003 | 同上 |
| F3-11 | 截面无效；厚度非法；半径非法；profile 顺序无效 | 同上 |

### 5.3 证据记录 schema（E2/E3 必填，Legal 后）

`evidenceId`、`level`、`taskId`/`capabilityId`、`repo`/`package`、`commitSha`（dirty=false）、`bundleHash`、`nativeAddonDigest`（适用）、`composeProject`、`ports`、`volumes`/`seed`、`artifactMode`（适用）、`command`/`testIds`、`redTestIds`、`logs`/`screenshots`/`trace`、`runner`/`signer`、`timestamp`/`result`、`environment`。E2/E3 由 Q1/独立 runner 执行并签收；实现 Owner 不能自证；jsdom/StandaloneDb 不能替代。

### 5.4 当前结论

- 11/11 无 E0/E1/E2/E3/E4 证据；不得写“测试绿/已支持/已实现”。
- 11/11 blocked-license；E2/E3 不得用于 conformance；能力账本 `full=0` 不变。
- 任何“supported”声明需不可伪造的 E2/E3 + evidenceId + 能力账本升级；本卷不提供。

---

## 6. 许可门逐行（blocked-license = 11）

| # | interfaceId | 许可结论 | 允许工作 | 禁止/不计入 |
|---|---|---|---|---|
| F3-01 | `sheet_metal_model` | 严格 blocked-license（SPAsheet + N-133 + N-123） | E0/E1 fail-closed/负例与登记 | 产品接线、UI/API、conformance、baseline v1 |
| F3-02 | `sheet_metal_bend` | 同上 | 同上 | 同上 |
| F3-03 | `sheet_metal_bend_relief` | 同上 | 同上 | 同上 |
| F3-04 | `sheet_metal_corner` | 同上 | 同上 | 同上 |
| F3-05 | `sheet_metal_corner_break` | 同上 | 同上 | 同上 |
| F3-06 | `sheet_metal_flange` | 同上 | 同上 | 同上 |
| F3-07 | `sheet_metal_form` | 同上；Form 库许可另立 | 同上 | 同上 |
| F3-08 | `sheet_metal_hem` | 同上 | 同上 | 同上 |
| F3-09 | `sheet_metal_jog` | 同上 | 同上 | 同上 |
| F3-10 | `sheet_metal_joint` | 同上 | 同上 | 同上 |
| F3-11 | `sheet_metal_loft` | 同上 | 同上 | 同上 |

**计数**：严格 blocked-license **11 行**；每行 3 个 LICENSE-GAP 引用（33 个引用）；条件 0；LICENSE-CHECK 0；EXCLUDED 0。

---

## 7. 版本/default off 与回滚（11/11）

### 7.1 版本

- `paramsVersion=0`、`definitionVersion=0`：默认/枚举/单位/禁用条件未冻结；不得把 registry 摘要当冻结规格。
- 全部 default off；不新增产品 FeatureType/DTO 到 manifest；不 bump shared 版本；不冻结接口。
- shared 1.92 为 Proposed（CCB-20261211-003 未签）；本卷不改变 1.92 状态。

### 7.2 回滚

| 场景 | 回滚 |
|---|---|
| Legal 前 | 不写 params/schema；关闭 feature flag；删除负例入口；旧文档只读；无迁移对象 |
| Legal 后启用 | 先 shadow；schema/params 版本化 + 迁移 + 旧库 fixture；失败 fail-closed；可关闭 flag 回退 |
| 父特征/子工具 | 关闭父特征或子特征；undo 整组；flat pattern/表可重算 |
| Form/库引用 | 版本 pin/回退；移除引用；库资产独立回退 |
| 兼容窗口 | 不承诺；需 ADR/CCB 明确；本卷不发布 |

---

## 8. Gate 基线与不宣称

- 不宣称任何 F3 钣金 interface 已 supported、已实现、已产品启用、已批准、已冻结或已验收。
- 不宣称本卷是 ADR/CCB/ARB/Legal 结论；不替代逐项完整 AIRR 评审与 Owner 签字。
- 不宣称 `covered` 等于任务完成或证据；不宣称能力账本 `full>0`。
- 不宣称任何 native op、FeatureType、RPC/schema、UI、迁移或发布已接线。
- 不改变 Gate 基线：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**。
- 编制说明：本卷为只读规划文档；未修改产品代码，未 commit/push。

---

## 9. 评审结论（Draft）

| 项 | 结论 |
|---|---|
| 复用矩阵完成 | **family 级 Draft 完成**；逐项复用仍需开工前 AIRR/ADR 细化 |
| 跨仓影响明确 | **是（Draft）**：shared/backend/native/web/Hub 影响已列；无配对发布 |
| P0 例外已登记 | **无新增例外**；若未来需要，必须登记 `docs/architecture/EXCEPTIONS.md`，不得只写在 AIRR |
| ADR | **需要**：Sheet Metal 父特征/折弯/展开/表、SPAsheet/HLC 许可、FeatureType/DTO/schema、身份/端口、任何冻结/迁移 |
| Owner 签字 | **无正式签字栏**（Owner 文档/方向批准，第二轮；Draft/Proposed） |
| 结论 | **Draft/Proposed；不批准、不开工、不实现、不发布**。逐项开工前须完成：完整 AIRR 评审 + Legal/许可书面结论 + ADR/CCB/ARB（适用）+ 证据计划；blocked-license 关闭前只允许 fail-closed/负例。 |

---

## 附录 A：11 项字段自检

| # | interfaceId | 状态/范围 | 参考/验收 | 参数/DTO | 契约 | kernel | backend | UI | solver | 身份/历史/ports | 事务/undo | 权限/审计 | 测试证据 | AI/HITL | 许可 | 版本/default-off | 回滚 | 开放决策 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F3-01 | `sheet_metal_model` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-02 | `sheet_metal_bend` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-03 | `sheet_metal_bend_relief` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-04 | `sheet_metal_corner` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-05 | `sheet_metal_corner_break` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-06 | `sheet_metal_flange` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-07 | `sheet_metal_form` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-08 | `sheet_metal_hem` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-09 | `sheet_metal_jog` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-10 | `sheet_metal_joint` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3-11 | `sheet_metal_loft` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

## 附录 B：计数与 ID 自检

### B.1 计数

| 项 | 值 |
|---|---:|
| 条目总数 | **11** |
| F3 钣金条目 | **11** |
| F1/F2 条目 | **0/0** |
| blocked-license 条目 | **11** |
| LICENSE-GAP 引用（SPAsheet/N-133/N-123） | **33** |
| 条件 blocked-license | **0** |
| LICENSE-CHECK 主路径 | **0** |
| EXCLUDED（D13） | **0**（不在本卷） |
| NO-FINE-TASK 条目（至少一个维度） | **11** |
| NO-FINE-TASK 维度标记 | **26**（kernel 11、backend 4、UI 11） |
| backend NO-FINE-TASK | **4**（F3-04/F3-05/F3-07/F3-10） |
| needs-review | **4**（F3-01/F3-02/F3-03/F3-10） |
| doc-explicit | **7** |
| paramsVersion=0 | **11** |
| definitionVersion=0 | **11** |
| ports=[] | **11** |
| 已实现 | **0** |
| supported | **0** |
| E2/E3 实测证据 | **0** |
| release | **0** |

### B.2 ID 清单（11）

`PartStudio/sheet_metal_model`、`PartStudio/sheet_metal_bend`、`PartStudio/sheet_metal_bend_relief`、`PartStudio/sheet_metal_corner`、`PartStudio/sheet_metal_corner_break`、`PartStudio/sheet_metal_flange`、`PartStudio/sheet_metal_form`、`PartStudio/sheet_metal_hem`、`PartStudio/sheet_metal_jog`、`PartStudio/sheet_metal_joint`、`PartStudio/sheet_metal_loft`。

### B.3 NO-FINE-TASK ID 清单（11/11 条目；26 维度标记）

- **kernel（11/11）**：全部 11 个 ID；N-133/N-123 族级。
- **backend（4/11）**：`PartStudio/sheet_metal_corner`、`PartStudio/sheet_metal_corner_break`、`PartStudio/sheet_metal_form`、`PartStudio/sheet_metal_joint`。
- **UI（11/11）**：全部 11 个 ID；C-047 族级。
- **条目级（至少一个维度）**：全部 11 个 ID。

### B.4 blocked-license ID 清单（11）

与 B.2 的 11 个 ID 完全一致：11/11 严格 blocked-license（SPAsheet + N-133 + N-123）。

### B.5 索引与文件头一致性

- 文件头“条目 11 / blocked-license 11 / NO-FINE-TASK 11 条目（26 维度标记；backend 4）/ needs-review 4 / paramsVersion=0 11 / definitionVersion=0 11 / ports=[] 11”与附录 A/B 计数一致。
- 本卷所有行均为 Draft/Proposed；无批准、无实现、无证据、无 release。

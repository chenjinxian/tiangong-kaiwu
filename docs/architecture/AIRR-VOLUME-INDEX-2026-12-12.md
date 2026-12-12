# AIRR 卷索引（11 卷 / 120 项，2026-12-12）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed 索引。Owner 文档/方向批准（2026-12-12 第二轮）；
> 技术/证据/排期条件仍开放。不是 CCB/ARB 会签，不是接口冻结，不是实现，
> 不是证据，不是产品启用，不是发布。**
>
> 本索引登记 2026-12-12 产出的 **11 份完整 AIRR 草案卷**，覆盖 C-C0
> **120 个 catalog-only 行**，并给出与 C-C0 147 行的对账。索引只做登记、
> 计数与状态说明，**不代替各卷逐项 AIRR，也不升级任何 C-C0 行状态**。
>
> **Owner 批准边界（关键）**：Owner 2026-12-12 第一轮批准覆盖 P-01..P-18、
> 3 份首切片 AIRR、SolverCore ADR/接口冻结提案/Evaluator AIRR、4 份
> AIRR-lite 目录（147 行：detailed 27 + catalog-only 120）、P-15/P-16、
> S0/evidence 文档；**第二轮“全部批准”将本索引登记的 11 份完整 AIRR 卷
> （120 项）与索引本身纳入 Owner 文档/方向批准范围**（见
> `docs/architecture/OWNER-APPROVAL-2026-12-12.md` §8）。
> 各卷仍标注 Draft/Proposed；**Owner 文档/方向批准；技术/证据/并表条件
> 仍开放**。第二轮批准不改变逐项 AIRR 的正式批准、CCB/ARB 受理/签署与
> E0–E4 证据门。
>
> **Gate 快照（引用，不重算，不改变）**：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动；能力账本 full=0；无 release**；
> W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径；全部新能力 default
> off；shared 1.92 在 CCB 记录与冻结矩阵间存在状态冲突，按保守口径
> **视为未冻结**。
>
> **只写文档**：本索引未修改产品代码/测试/配置/冻结记录；未运行测试/
> 构建/StandaloneDb/真栈/发布命令；未 commit/push/publish。

---

## 0. 总览与校验

### 0.1 一句话结论

**11 卷 / 120 项 = C-C0 的 120 个 catalog-only 行；120 + detailed 27 =
147 C-C0 行。全部 11 卷为 Draft / Proposed；Owner 文档/方向批准（2026-12-12
第二轮）；6 个 Disposition；技术/证据/排期条件仍开放；0 实现、0 证据、
0 发布、Gate 不变。**

### 0.2 总计数

| 项 | 数值 | 口径 |
|---|---:|---|
| AIRR 卷 | **11** | 2026-12-12 产出，见 §1 |
| 卷覆盖条目 | **120** | C-C0 catalog-only 行；registry interfaceId 或 C-C0 非 registry ID |
| C-C0 总行 | **147** | 126 registry + 21 非 registry |
| detailed（不在 11 卷） | **27** | S1 23 + `Sketch/rectangle` + `PartStudio/extrude` + `FT-READ`/`FT-EDIT` |
| 120 + 27 | **147** | 与 C-C0 总行逐 ID 对账 |
| 120 中 C-C0 `covered` | **114** | 120 − 6 Disposition |
| detailed 中 C-C0 `covered` | **27** | 全部 |
| C-C0 `covered` 合计 | **141** | 114 + 27；与 C-C0 汇总一致 |
| Disposition | **6** | excluded 4 + deferred 1 + out-of-scope 1；见 §3 |
| NO-FINE-TASK（条目级，各卷自报口径） | **57** | 不可跨卷直接比较；见 §5 |
| Owner 文档批准 / 已实现 / 已验证 / 已冻结 / 已发布 | **11 卷（2026-12-12 第二轮）/ 0 / 0 / 0 / 0** | 仅文档/方向批准；逐项正式批准、证据与冻结仍开放 |
| 已执行 E0–E4 证据 | **0** | 全部为计划/目标 |

> **与 12 包/86 任务并表的关系**：产品级补充 12 包 / 86 任务已并入
> WBS/P-15（**46 包/330 行 = 295 基础 ID + 35 子任务**，见
> `docs/architecture/OWNER-APPROVAL-2026-12-12.md` §8.2 与
> `docs/superpowers/specs/2026-12-12-product-level-backlog-master.md`）。
> 本索引只登记 11 卷 AIRR 与 C-C0 对账，不重复该计数、不改变本索引
> 的 120 + 27 = 147 与 C-C0 `covered`/Disposition 状态。

### 0.3 120 项与 C-C0 147 行的校验

**校验方法（2026-12-12，只读）**：从 11 卷的标题/索引表中提取
`PartStudio/*`、`Sketch/*` 与非 registry ID（`EDIT-FEATURE`、`ASM-MATE`
等），去重后与 `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 的
147 行逐 ID 比对。**未修改 C-C0、registry 或任何产品文件。**

| 校验项 | 结果 |
|---|---|
| 11 卷提取条目 | **120** |
| 唯一 ID | **120**（0 重复） |
| 不在 C-C0 的 volume ID | **0** |
| C-C0 中未被 11 卷覆盖的行 | **27** |
| 余集 27 的构成 | S1 23 + `Sketch/rectangle` + `PartStudio/extrude` + `FT-READ` + `FT-EDIT` |
| 120 + 27 | **147** = C-C0 总行 |

> `Sketch/rectangle`、`PartStudio/extrude`、`FT-READ`/`FT-EDIT` 与 S1 23
> 属 C-C0 `detailed` 口径（来源：`AIRR-CATALOG-SKETCH-2026-12-12.md`
> 的 `detailed: AIRR-SKETCH` 24 = S1 23 + rectangle，以及 Extrude/Feature
> Tree 首切片 AIRR）。**`detailed` 只是已有草案，不是批准、不是证据**；
> 其 Conditional/blocking 与开放决策不因本索引改变。

### 0.4 120 项按家族/段对账

| 段 | 卷 | 条目 | detailed | 合计 |
|---|---|---:|---:|---:|
| S1 草图基础 | —（detailed） | 0 | 23 | 23 |
| S2 草图扩展 | S2-A + S2-B | 25（13 + 12） | 1（`Sketch/rectangle`） | 26 |
| F1 实体特征 | F1-A + F1-B + F1-C | 32（11 + 11 + 10） | 1（`PartStudio/extrude`） | 33 |
| F2 曲面/曲线 | F2-A + F2-B | 18（9 + 9） | 0 | 18 |
| F3 钣金/框架 | F3-A + F3-B | 22（11 + 11） | 0 | 22 |
| X registry | Cross-A | 4 | 0 | 4 |
| TREE 非 registry | —（detailed） | 0 | 2（`FT-READ`/`FT-EDIT`） | 2 |
| EDIT/CONFIG/RENDER 非 registry | Cross-A | 8 | 0 | 8 |
| CONTEXT/MBD/ASM/OTHER 非 registry | Cross-B | 11 | 0 | 11 |
| **合计** | **11 卷** | **120** | **27** | **147** |

> 说明：S2 的 1 个 detailed（rectangle）由 `AIRR-SKETCH-VERTICAL-SLICE`
> 覆盖，不属 S2-A/S2-B；F1 的 Extrude 由 `AIRR-EXTRUDE-VERTICAL-SLICE`
> 覆盖；TREE 2 行由 `AIRR-FEATURE-TREE-VERTICAL-SLICE` 覆盖。三份首切片
> AIRR 原文为 Draft/Conditional，Owner 2026-12-12 标记为 Owner Approved/
> 未实现；**其正式条件、CCB/ARB、live 证据仍开放**。

---

## 1. 逐卷登记（11 卷）

> `NO-FINE-TASK` 列使用**各卷自己的主口径**（接口级或条目级），括号内
> 给出该卷同时报告的维度标记数。不同卷的口径不完全相同，**不可把该列
> 直接相加当作统一指标**；详见 §5。

| # | 卷文件 | 家族 | 条目 | ID 范围（卷内 / interface） | Disposition | NO-FINE-TASK（自报口径；维度标记） |
|---:|---|---|---:|---|---:|---|
| 1 | [AIRR-VOLUME-SKETCH-S2-A-2026-12-12.md](./AIRR-VOLUME-SKETCH-S2-A-2026-12-12.md) | S2 草图 | **13** | 卷内 `S2-A-01..S2-A-13`；interface `Sketch/ellipse`..`Sketch/offset` | 0 | **4**（接口级；维度标记 29 = kernel 13 + backend 12 + UI 4） |
| 2 | [AIRR-VOLUME-SKETCH-S2-B-2026-12-12.md](./AIRR-VOLUME-SKETCH-S2-B-2026-12-12.md) | S2 草图 | **12** | 卷内 `S2B-01..S2B-12`；interface `Sketch/slot`..`Sketch/wrap`（registry S2-15..S2-26） | 0 | **4**（后端专项；维度标记 4） |
| 3 | [AIRR-VOLUME-FEATURES-F1-A-2026-12-12.md](./AIRR-VOLUME-FEATURES-F1-A-2026-12-12.md) | F1 实体特征 | **11** | 无卷内编号；interface `PartStudio/revolve`..`PartStudio/body_draft` | 0 | **3**（条目级；维度标记 5：enclose kernel+UI、thicken UI、body_draft kernel+UI） |
| 4 | [AIRR-VOLUME-FEATURES-F1-B-2026-12-12.md](./AIRR-VOLUME-FEATURES-F1-B-2026-12-12.md) | F1 实体特征 | **11** | 无卷内编号；interface `PartStudio/rib`..`PartStudio/modify_fillet` | 0 | **8**（条目级；维度标记 9 = kernel 3 + backend 2 + UI 4） |
| 5 | [AIRR-VOLUME-FEATURES-F1-C-2026-12-12.md](./AIRR-VOLUME-FEATURES-F1-C-2026-12-12.md) | F1 实体特征 | **10** | 无卷内编号；interface `PartStudio/delete_face`..`PartStudio/add_custom_features` | **1** | **3**（条目级：move_boundary / mate_connector / add_custom_features） |
| 6 | [AIRR-VOLUME-SURFACE-F2-A-2026-12-12.md](./AIRR-VOLUME-SURFACE-F2-A-2026-12-12.md) | F2 曲面/曲线 | **9** | 卷内 `F2-A-01..F2-A-09`（目录 F2-01..F2-09）；interface `PartStudio/boundary_surface`..`PartStudio/bridging_curve` | 0 | **9**（条目级；逐 interface 专属细任务 0/9） |
| 7 | [AIRR-VOLUME-SURFACE-F2-B-2026-12-12.md](./AIRR-VOLUME-SURFACE-F2-B-2026-12-12.md) | F2 曲面/曲线 | **9** | 卷内 `F2-B-01..F2-B-09`（目录 F2-10..F2-18）；interface `PartStudio/composite_curve`..`PartStudio/trim_curve` | 0 | **9**（条目级；逐 interface 专属细任务 0/9） |
| 8 | [AIRR-VOLUME-SHEET-F3-A-2026-12-12.md](./AIRR-VOLUME-SHEET-F3-A-2026-12-12.md) | F3 钣金 | **11** | 卷内 `F3-01..F3-11`；interface `PartStudio/sheet_metal_model`..`PartStudio/sheet_metal_loft` | 0 | **11**（条目级；维度标记 26 = kernel 11 + backend 4 + UI 11） |
| 9 | [AIRR-VOLUME-SHEET-F3-B-2026-12-12.md](./AIRR-VOLUME-SHEET-F3-B-2026-12-12.md) | F3 钣金/框架/Flex PCB | **11** | 卷内 `V-F3-01..V-F3-11`（目录 F3-12..F3-22）；interface `PartStudio/sheet_metal_make_joint`..`PartStudio/cut_list` | **2** | **2**（条目级：Flex PCB 2 行） |
| 10 | [AIRR-VOLUME-CROSS-A-2026-12-12.md](./AIRR-VOLUME-CROSS-A-2026-12-12.md) | X registry 4 + 非 registry 8 | **12** | X：`PartStudio/variable`、`query_variable`、`tag`、`variable_table`；非 registry：`EDIT-FEATURE`、`EDIT-BODY`、`VIEW-STATE`、`SELECT-MEASURE`、`CONFIG-PS`、`CONFIG-ASM`、`MATERIAL-APPEARANCE`、`RENDER-ITWIN` | 0 | **1**（条目级：`PartStudio/tag`；另 6 项仅共享父任务） |
| 11 | [AIRR-VOLUME-CROSS-B-2026-12-12.md](./AIRR-VOLUME-CROSS-B-2026-12-12.md) | 非 registry：CONTEXT 1 + MBD 3 + ASM 4 + OTHER 3 | **11** | `INCONTEXT`、`MBD-DIM`、`MBD-TOL`、`MBD-ANNOT`、`ASM-INSTANCE`、`ASM-MATE`、`ASM-BOM`、`ASM-INTERFERENCE`、`DRAWING`、`FEATURESCRIPT`、`PDM-RELEASE` | **3** | **3**（条目级：DRAWING / FEATURESCRIPT / PDM-RELEASE） |
| | **合计** | | **120** | | **6** | **57**（各卷自报口径之和；不可跨卷直接比较） |

### 1.1 逐卷状态（统一）

| 卷 | 状态 | Owner 批准/签字 | CCB/ARB | 实现 | 证据 | C-C0 状态升级 |
|---|---|---|---|---|---|---|
| 全部 11 卷 | **Draft / Proposed** | **Owner 文档/方向批准（2026-12-12 第二轮）；无正式签字栏** | **未受理/未签署** | **0** | **0（E0–E4 未执行）** | **无；120 项为 AIRR 草案；C-C0 仍 114 covered + 6 disposition，scope 未升级** |

> 每卷头部保留 Draft/Proposed，并写明“不是实现/不是证据/不是接口冻结/
> 不是产品启用/不是发布”；第二轮 Owner 文档/方向批准已记录在卷头。
> 逐项 AIRR 正式批准、CCB/ARB 受理/签署与证据门仍开放；本索引不改变该结论。

---

## 2. 6 个 Disposition（Draft 处置，不是批准）

| # | interfaceId / C-C0 ID | 卷 | C-C0 scope | 处置 | 依据（卷内） | 任务 | 本索引状态 |
|---:|---|---|---|---|---|---|---|
| 1 | `PartStudio/add_custom_features` | F1-C | excluded | **excluded** | FeatureScript 排除（D11 #6）；Disposition AIRR 1 | 无（NO-FINE-TASK） | Draft；非产品功能、不排期 |
| 2 | `PartStudio/flex_pcb_model`（V-F3-05） | F3-B | excluded | **excluded** | Flex PCB 本期排除（D13）；Disposition AIRR 2 | 无（NO-FINE-TASK） | Draft；重开条件见卷内 |
| 3 | `PartStudio/finish_flex_pcb_model`（V-F3-06） | F3-B | excluded | **excluded** | Flex PCB 本期排除（D13）；Disposition AIRR 2 | 无（NO-FINE-TASK） | Draft；重开条件见卷内 |
| 4 | `DRAWING` | Cross-B | deferred | **deferred** | D2/D11 #7；Disposition AIRR 3 | 无（NO-FINE-TASK） | Draft；不派任务 |
| 5 | `FEATURESCRIPT` | Cross-B | excluded | **excluded** | D11 #6；Disposition AIRR 3 | 无（NO-FINE-TASK） | Draft；不派任务 |
| 6 | `PDM-RELEASE` | Cross-B | out-of-scope | **out-of-scope** | D2；Disposition AIRR 3 | 无（NO-FINE-TASK） | Draft；不在本期 |

**对账**：6 = C-C0 的 **excluded 4 + deferred 1 + out-of-scope 1**；
120 卷条目 = **114 covered + 6 Disposition**；114 + detailed 27 = C-C0
**covered 141**。该一致性只证明登记口径一致，**不证明处置已获批准**；
排除/延后/超范围的最终变更仍需 Owner/CCB/ARB 决策。

> **术语区分**：本节 6 个 Disposition 指 C-C0 的 **excluded / deferred /
> out-of-scope** 处置；**不是** F2/F3 等卷内的 `blocked-license` /
> `LICENSE-CHECK` / `USE` 许可分类。许可分类不改变 C-C0 的 `covered`
> 计数，也不构成本节的 6 个 Disposition。

---

## 3. 状态、批准与证据边界

### 3.1 全部 Draft / Proposed；Owner 文档/方向批准（第二轮）；技术/证据/排期条件仍开放

| 声明 | 事实 |
|---|---|
| Owner 2026-12-12 批准 | 第一轮覆盖 P-01..P-18、3 份首切片 AIRR、SolverCore 文档、4 份 AIRR-lite 目录（147 行）、P-15/P-16、S0/evidence；**第二轮“全部批准”覆盖本索引的 11 份完整 AIRR 卷（120 项）与索引本身，性质为 Owner 文档/方向批准**；技术/证据/排期条件仍开放 |
| 11 卷状态 | **Draft / Proposed**；Owner 文档/方向批准（2026-12-12 第二轮）；无正式签字栏；CCB/ARB 未受理/未签署 |
| 每项开工 | 仍需按 P0-04/P-13 取得**该项**正式 AIRR 批准、复用矩阵、跨仓影响、回滚计划与 P-12 证据计划 |
| 目录状态 | 120 项在 C-C0 中对应 **114 covered + 6 disposition**；AIRR 状态仍 Draft/Proposed，未升级为逐项 approved；仅既有的 27 项 detailed 保持 detailed |
| 接口冻结 | 无；shared 1.92 冲突未统一，保守视为未冻结 |
| 能力账本 | `full=0` 不变；`covered`/`doc-explicit`/`needs-review` 不是 `supported`/`full` |

### 3.2 无证据、无实现

- 11 卷均未执行 E0–E4；无测试结果、无 StandaloneDb/真栈/UI 证据、
  无 Onshape live 采集、无 benchmark、无 release。
- 未修改产品代码/测试/配置/冻结记录；未 commit/push。
- 所有“验收/证据”均为**规划条件或目标等级**，不是已执行结果。
- 27 个 detailed 行同样未因本索引关闭条件；三份首切片 AIRR 的
  Conditional/blocking、开放决策与 CCB/ARB/证据门仍开放。

### 3.3 不宣称

- 不宣称任何能力已实现、已支持、已冻结、已验证、已发布或已产品启用。
- 不宣称 G0/G1/G2/G3/Stage 1/Release 有任何变化。
- 不宣称 Onshape 1:1、全量 parity、`full` 能力状态或 `paramsVersion` 推进。
- 不宣称 6 个 Disposition 已获 Owner/CCB/ARB 逐项批准；第二轮 Owner 批准
  是卷文档/方向基线，不代具体处置批准。
- 不宣称任何 NO-FINE-TASK 项“无需工作”或“可由包级任务直接完成”。

---

## 4. NO-FINE-TASK 口径说明

`NO-FINE-TASK` 表示 WBS 附录 B / P-15 中**没有逐字命名该 interface 或
其直接操作**的专属细任务；通用/包级任务（如 C-C1/C-C1a、B-C5、N-C4、
N-C6、NS-*、B-130、C-047 等）不视为专属细任务。它**不等于无工作**；
开工前必须由 WBS/P-15 Owner 归位或书面确认，且不得用包级任务完成冒充
该项完成。

| 卷 | 自报主口径 | 数值 | 同时报告的维度标记 |
|---|---|---:|---|
| S2-A | 接口级（UI 与 backend 均无逐字命名专属任务） | 4 | 29（kernel 13 + backend 12 + UI 4） |
| S2-B | 后端专项无专属任务 | 4 | 4 |
| F1-A | 至少一个维度无专属任务 | 3 | 5 |
| F1-B | 至少一个维度无专属任务 | 8 | 9（kernel 3 + backend 2 + UI 4） |
| F1-C | 条目级 | 3 | 3 |
| F2-A | 逐 interface 专属任务为 0/9 | 9 | 9（另 solver 0/9、AI 0/9，不合并计数） |
| F2-B | 逐 interface 专属任务为 0/9 | 9 | 9（另 solver 0/9、AI 0/9，不合并计数） |
| F3-A | 至少一个维度无专属任务 | 11 | 26（kernel 11 + backend 4 + UI 11） |
| F3-B | 无任何 B/C/N/NS 任务（Flex PCB 2 行） | 2 | 2 |
| Cross-A | 条目级（`PartStudio/tag`） | 1 | 1（另 6 项仅共享父任务） |
| Cross-B | 条目级（3 个 Disposition） | 3 | 3 |
| **合计** | **各卷自报口径之和** | **57** | 不可直接相加为统一指标 |

> 警告：S2-A 的 4 是“接口级”，S2-B 的 4 是“后端专项”，F2-A/B 的 9 是
> “无逐 interface 专属任务”，F3-B 的 2 是“无任何任务”；口径不同，
> **57 只表示 11 卷各自报告值的算术和，不是统一的“57 个接口无工作”**。
> 维度标记（如 29、26、9）也不能与条目数相加。

---

## 5. 维护规则

1. 新增 AIRR 卷必须在本索引登记：文件、家族、条目数、ID 范围、
   Disposition、NO-FINE-TASK 口径与数值。
2. 条目计数必须能与 C-C0 对账：**卷覆盖 + detailed = 147**；若 C-C0
   或 registry 发生 re-baseline，本索引必须同步重算并注明日期。
3. 不得手改 C-C0/registry 来“匹配”卷；不得把卷内计数写成 C-C0 状态升级。
4. 不得把 Owner 文档/方向批准写成 CCB/ARB 批准、接口冻结、实现、证据或
   冻结；Owner 第二轮批准 11 卷与索引的文档基线，但 CCB/ARB、逐项 AIRR、
   证据与冻结条件仍开放。
5. 逐项细节以各卷与 P-13/P-12/WBS/P-15 为准；本索引只做导航与对账。

---

## 6. 来源（仓库相对路径）

- 11 卷：`docs/architecture/AIRR-VOLUME-{SKETCH-S2-A,SKETCH-S2-B,FEATURES-F1-A,FEATURES-F1-B,FEATURES-F1-C,SURFACE-F2-A,SURFACE-F2-B,SHEET-F3-A,SHEET-F3-B,CROSS-A,CROSS-B}-2026-12-12.md`
- 对账矩阵：`docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` /
  `docs/parity/c0-capability-traceability-matrix.json`（147 行 = 126 +
  21；covered 141 / excluded 4 / deferred 1 / out-of-scope 1）
- 目录：`docs/architecture/AIRR-CATALOG-{SKETCH,FEATURES,SURFACE-SHEET,CROSS}-2026-12-12.md`
- 首切片（detailed 来源）：`docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md`、
  `AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md`、
  `AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`
- 批准边界：`docs/architecture/OWNER-APPROVAL-2026-12-12.md`
- 程序/证据/分配：`docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`、
  `2026-12-11-p12-q-evidence-plan.md`、
  `2026-12-11-p15-fine-task-assignment.md`、
  `2026-12-11-work-breakdown-and-teams.md`

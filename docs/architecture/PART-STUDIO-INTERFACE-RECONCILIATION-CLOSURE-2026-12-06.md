# Part Studio 接口 Registry 对账闭合报告（W1，2026-12-06）

> 状态：**证据报告；不是接口覆盖、实现状态或契约冻结声明。**
> 结论：`reconciliation.status` 保持 **`unreconciled`**。`153 → 122` 与 registry 122 行的规格条款枚举已证明；规格自身声明的 **158 页面 / 150 语义**两条上游口径已被 A-03 用本地语料枚举为候选，但仍无唯一集合、无规格 owner 确认，因此不闭合；缺口逐项列在 §8。
> 机器可读页面映射：`docs/parity/part-studio-interface-page-map.json`（154 行 = 153 页面 + 1 条无页面 Quadrant；新增 `evidenceChecks` 候选枚举）。
> 校验器：`docs/parity/validate-registry.mjs`（零外部依赖；本轮增加 page map count/status 校验，并对 `evidenceChecks` 做 527-topic 语料交叉检查）。
> 依据：`PART-STUDIO-INTERFACE-REGISTRY-RECONCILIATION-2026-12.md`、ADR-MAP-07 §1.3、AG1 执行计划 §2。规格原文为外部提供的 `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` v1.1，未入库。

---

## 1. 结论摘要

| 命题 | 结论 | 证据位置 |
|---|---|---|
| `153 = 56 Sketch Tools + 81 Feature Tools + 16 concept/UI/table/material` | **已证明** | `tool-catalog.md` Part Studios 段恰好 153 行；逐页映射在 page map |
| `153 → 122` 的非 X 计数 | **已证明** | `153 − 21 − 4 − 7 + 1 = 122`；见 §4 |
| registry 122 行与规格目标条款的枚举对应 | **已证明** | 规格 §3.1–§3.12 共 123 条非 X 条款实例；Wrap 两条合为一条接口后 122；见 §5 |
| `122 + 4 X = 126` registry 行 | **已证明** | registry 数组；page map 每行均有对应 |
| 规格的 `158` 页面 | **未证明（候选已枚举）** | §6.1：153 + 5 个 §2.5 共享 UI 页 = 158（加性；唯一并集 157，Tolerance options 重叠）；150 可用性主题 + 8 变体页 = 158（加性；唯一并集 157，Circular Pattern 重叠）。无 P0.0 抓取清单 |
| 规格的 `150` 语义接口 | **未证明（计数已定位）** | §6.2：语料中 `Available in` 含 Part Studio 的主题恰为 150，但它是跨章节可用性计数，不是语义清单；无 P0.1 page→semantic 映射 |
| `150 − 122 = 28` concept/metadata 语义主题 | **未证明（3 个精确候选）** | §6.3：23 §3.13 页 + 5 §2.5 页 = 28；19 §3.13 行 + 9 未命名本地概念页 = 28；21 concept + 7 variant = 28。规格未指定其一 |
| `122` 组成的唯一性 | **未证明** | 当前组成与替代组成都可得到 122；见 §7 |

**决策建议：保持 `unreconciled`，不强行把 122 写成已闭合。** 当前 122 行是“按规格条款的穷举 + 页面映射证据”，不是与规格 158/150 的已证明恒等式。只有 §9 的关闭条件全部满足后，才可改为 `reconciled` 并启用 `--expect 122` CI 门禁。

---

## 2. 证据基线

| 来源 | 内容 | 位置 |
|---|---|---|
| 规格 v1.1 | 声明 158 页面 / 150 语义 / 122 非 concept；122 条均有目标条款；19 个核心特征有 UI 默认值；5 项 needs-review；规格日期 2026-11-30 | 外部文件，未入库 |
| 本地 Onshape Help 语料 | 527 主题；Part Studios 段 153 主题；快照 2026-11-22（比规格早 8 天，5 页可能晚于快照） | `docs/research/onshape-help-analysis/data/toc-tree.md`、`tool-catalog.md`、`topics.json` |
| registry | 126 行 = 122 非 X + 4 X；validator PASS | `docs/parity/part-studio-interface-registry.json` |
| needs-review | 10 项（NR-001..NR-010），逐项有行级交叉引用 | `docs/parity/part-studio-interface-needs-review.json` |
| 本报告 page map | 153 页面逐行 + Quadrant 1 行；每行有 title/URL/子域/disposition/计数归属/证据 | `docs/parity/part-studio-interface-page-map.json` |

关键事实：规格自己写明“P0.1 产出‘页面 → 语义接口’映射后再定精确数量”（规格 §1）。**该 P0.1 映射与 P0.0 抓取清单（URL/时间/SHA256）均不在本仓，也未随规格正文提供。** A-03 已把本地语料能支持的候选逐项列出（§6、page map `evidenceChecks`），但 `158` 与 `150` 仍没有唯一、规格确认的集合，不能当作已复核的恒等式。

---

## 3. `153 = 56 + 81 + 16` 的页面证据

`tool-catalog.md` 的 `## Part Studios（153）` 段共 153 行，按子域拆分：

| 分域 | 页面数 | 映射结果 | 计入 122 |
|---|---:|---|---:|
| Sketch Tools | 56 | 47 interface 主页面 + 6 variant-collapsed + 3 concept/index | 47 |
| Feature Tools | 81 | 74 interface 主页面 + 1 variant-collapsed + 3 metadata + 3 concept/index | 74 |
| concept/UI/table/material（16 个非工具子域） | 16 | 15 concept/UI/table/material + 1 metadata（Variable Table） | 0 |
| **合计** | **153** | 121 个 page-backed 接口 + 7 个变体页 + 21 个概念页 + 4 个 metadata 页 | **121** |

> 121 个 page-backed 接口 + 1 条规格条款型 Quadrant（无页面）= **122**。

### 3.1 56 Sketch Tools

- 47 个 `interface` 主页面（含 16 个 §3.5.2 约束页、5 个实体页、Automatic Inferencing、26 个 S2 工具中的 25 个 Sketch Tools 页面；Wrap 页面属 Feature Tools 子域，计在 81 中）。
- 6 个 `variant-collapsed`：3 Point Circle、3 Point Arc、Tangent Arc、Center Point Rectangle、Aligned Rectangle、Circumscribed Polygon。
- 3 个 `concept/UI/table/material`：Sketch Tools（索引）、Working with Constraints、Troubleshooting Sketch Geometry。

### 3.2 81 Feature Tools

- 74 个 `interface` 主页面（F1 33、F2 18、F3 22、Sketch/wrap 1）。
- 1 个 `variant-collapsed`：Circular Pattern（并入 `PartStudio/pattern`，主页面 Linear Pattern）。
- 3 个 `metadata-interace`：Variable、Query Variable、Tag（family X）。
- 3 个 `concept/UI/table/material`：Feature Tools（索引）、Onshape Frame Profiles Library、Sheet Metal Form Library。

### 3.3 16 个 concept/UI/table/material 主题

| 主题 | disposition | 说明 |
|---|---|---|
| Part Studios | concept/UI/table/material | 容器根页 |
| Custom Tables | concept/UI/table/material | 表格 |
| Customizing Appearance | concept/UI/table/material | 外观 |
| Customizing Part Materials | concept/UI/table/material | 材料 |
| Onshape Material Library | concept/UI/table/material | 材料库 |
| Feature Basics | concept/UI/table/material | 概念 |
| Feature and Part Lists | concept/UI/table/material | UI |
| Hole Table | concept/UI/table/material | 表格 |
| Default Tolerances Library | concept/UI/table/material | 公差库/表格 |
| Inspection table | concept/UI/table/material | 表格 |
| Model-Based Definition (MBD) | concept/UI/table/material | 概念 |
| Onshape Default Tolerances Library | concept/UI/table/material | 公差库/表格 |
| Tolerance options | concept/UI/table/material | 共享 UI/公差规则 |
| Sketch Basics | concept/UI/table/material | 概念 |
| Surface modeling | concept/UI/table/material | 概念 |
| Variable Table (Part Studio) | metadata-interace | family X（§3.13.4） |

这 16 个页面构成 `153 − 137 = 16` 的非工具子域集合；其中只有 Variable Table 进入 registry 的 X 行，其余 15 个不产生接口。

---

## 4. `153 → 122` 的精确算术

```
153 页面
− 21 concept/UI/table/material 页面（3 Sketch Tools + 3 Feature Tools + 15 concept 组）
−  4 metadata 页面（Variable、Query Variable、Tag、Variable Table）
−  7 variant-collapsed 页面（circle 1 + arc 2 + rectangle 2 + polygon 1 + PartStudio pattern 1）
+  1 无页面接口（Sketch/quadrant，规格 §3.5.3 自动约束表）
= 122 非 X 接口
```

逐项核对：

| 项 | 数量 | 明细 |
|---|---:|---|
| concept/UI/table/material | 21 | Sketch Tools 3 + Feature Tools 3 + 16 组中的 15 |
| metadata | 4 | Variable、Query Variable、Tag（Feature Tools）+ Variable Table（16 组） |
| variant-collapsed | 7 | circle 2→1、arc 3→1、rectangle 3→1、polygon 2→1、PartStudio pattern 2→1 |
| 无页面接口 | +1 | Quadrant（§3.5.3；本地 527 主题无独立页） |
| **结果** | **122** | 121 page-backed + 1 spec-only |

按 family：

| family | 行数 | 页面依据 |
|---|---:|---|
| S1 | 23 | 22 个页面接口（5 实体 + 16 约束 + Automatic Inferencing）+ Quadrant |
| S2 | 26 | 26 个页面接口（含 Sketch/wrap；Sketch 线性/圆周阵列各一行） |
| F1 | 33 | 33 个页面接口（PartStudio/pattern 合并 Linear+Circular） |
| F2 | 18 | 18 个页面接口 |
| F3 | 22 | 22 个页面接口 |
| **合计** | **122** | |

**Sketch 阵列的处理是本组成的关键选择：** 规格 §3.7.7 与 §3.7.8 各给一条目标条款（线性/圆周），但都使用 `Sketch/pattern` 标识；registry 将其保留为 `Sketch/pattern_linear` 与 `Sketch/pattern_circular` 两行。若把两者合并为一行，则 153→122 的等式会变为 121（需要另加 PartStudio/wrap 才能回到 122，即 §7 的替代组成）。这不是文字游戏，而是 122 不唯一的直接原因。

---

## 5. registry 122 行与规格目标条款的枚举对应

按规格的汇总表/详细条款逐段点数（不含 §3.13 的 X 行）：

| 规格段 | 非 X 条款实例 | 说明 |
|---|---:|---|
| §3.1、§3.4.1–§3.4.4 | 5 | Point、Line、Circle、Arc、Spline |
| §3.5.2 | 16 | Coincident…Dimension（含 Dimension；正文“15 种”不含 Dimension，表中有 16 行） |
| §3.5.3 | 2 | Automatic Inferencing、Quadrant；Use/Intersection 折入 §3.7.10/§3.7.11 |
| §3.6 | 10 | Rectangle…Construction |
| §3.7 | 17 | Trim…Wrap；其中 Construction 与 §3.6 重复，去重后新增 16 |
| §3.8 | 6 | Extrude、Revolve、Sweep、Loft、Thicken、Enclose |
| §3.9 | 9 | Fillet、Face Blend、Chamfer、Draft、Body Draft、Rib、Shell、Hole、External Thread（§3.9.5/§3.9.6 的 Thicken/Enclose 详细条款已计入 §3.8 的 6 行，不重复计） |
| §3.10 | 19 | Pattern…Add Custom Features |
| §3.11 | 18 | Boundary Surface…Trim Curve |
| §3.12 | 22 | Sheet Metal Model…Cut List |
| 逐段实例合计 | 124 | 5+16+2+10+17+6+9+19+18+22 = 124 |
| 减去 Construction 重复 | −1 | Construction 同时出现在 §3.6 与 §3.7 |
| 减去 Wrap 重复 | −1 | §3.7.14 `SketchWrapTarget` 与 §3.10 summary `WrapTarget` 是同一帮助页/同一工具，只计一个 `Sketch/wrap` |
| **非 X 目标** | **122** | 124−1−1 = 122；与 registry 的 S1=23、S2=26、F1=33、F2=18、F3=22 完全一致 |
| §3.13 有详细条款的 X 行 | +4 | Variable、Query Variable、Tag、Variable Table |
| **registry 总行** | **126** | 122 + 4 |

因此：**“122 条非 concept 接口均有目标条款”可按规格条款枚举复核；** registry 不是把 122 当成自证常量，而是逐条对到规格的汇总表/详细条款。这条证明是 page map 与 registry 的逐 ID 交叉校验（每个非 X ID 恰好出现一次、每个 X ID 恰好出现一次）的结果。

> 这不等于“122 条已实现/已验证/已冻结”。registry 仍是目标目录；`paramsVersion` 全部为 0，needs-review/live-required 行未裁决。

---

## 6. 为什么 `158 / 150` 仍未闭合

### 6.1 `158 − 153 = 5`：五页有候选、无唯一集合

本地语料（2026-11-22 快照）的 Part Studios 段是 **153** 个主题，规格（2026-11-30）声明 **158**，差 **5**。本仓仍没有 P0.0 抓取清单（158 个 URL + 标题 + 时间 + SHA256），也没有规格 §1 承诺的 P0.1 映射；但 A-03 在本地语料与规格正文中找到了两组可精确复算的候选。

**候选 A：规格 §2.5 点名的 5 个共享 UI 页。** 这是规格正文中唯一明确给出 URL 的 5 页共享模型来源：

| 页面 | URL | 本地章节 | 是否已在 153 |
|---|---|---|---|
| Numeric Fields | `/Content/Home/numeric_fields.htm` | Getting Started with Onshape / User Interface Basics | 否 |
| Dialogs | `/Content/Home/dialogs.htm` | Getting Started with Onshape / User Interface Basics | 否 |
| Selection | `/Content/Home/selection.htm` | Getting Started with Onshape / User Interface Basics | 否 |
| Create Selection | `/Content/Home/create_selection.htm` | Getting Started with Onshape / User Interface Basics | 否 |
| Tolerance options | `/Content/Home/tolerance_options.htm` | Part Studios / Model-Based Definition (MBD) | **是（PS-094）** |

算术：`153 + 5 = 158`（加性）。但 Tolerance options 已计入 153，唯一并集是 **157**。规格没有说明 §2.5 的这 5 页就是 158−153 的差集，因此这只是候选，不能把 5 行直接补进 page map 的 153 页面集合。

**候选 B：150 个 Part Studio 可用性主题 + 8 个变体页。** 语料中 `Available in` 含 Part Studio 的主题恰为 150（§6.2）；closure §6.2 的 8 个变体页为 3 Point Circle、3 Point Arc、Tangent Arc、Center Point Rectangle、Aligned Rectangle、Circumscribed Polygon、Circular Sketch Pattern、Circular Pattern。算术：`150 + 8 = 158`（加性）。其中 Circular Pattern 本身 `Available in: Part Studio`，已含在 150 内，唯一并集同样是 **157**。

其他算术也能得到 158：例如 `/Content/PartStudio/` 96 个 URL + `/Content/Sketch/` 58 个 URL + 4 个 Home 共享 UI 页 = 158（唯一），但该边界漏掉 5 个 Library 页和 Tolerance options，规格没有支持这种边界。**结论：158 可由多种加性/URL 边界重建，但没有一个唯一、规格确认的 158 页面集合。** 另需注意：语料快照（2026-11-22）比规格（2026-11-30）早 8 天，缺失的 5 页可能是快照之后新增的页面，本地语料无法恢复。

### 6.2 `150`：语料可用性计数恰为 150，但仍不是语义清单

本地 153 页中可观察到 **8 个变体页缩减**：circle 2→1（1）、arc 3→1（2）、rectangle 3→1（2）、polygon 2→1（1）、Sketch pattern 2→1（1）、PartStudio pattern 2→1（1）。把同一 8 个缩减套到 158：`158 − 8 = 150`。

A-03 同时确认：`topics.json` 中 `Available in` 含 Part Studio 的主题**恰好 150 个**。这是可精确复算的语料索引计数，但它的集合分布是：

| 维度 | 数量 |
|---|---:|
| 位于 Part Studios 章节 | 95 |
| 位于其他章节 | 55 |
| 其中 interface 主页面 | 73 |
| 其中 variant-collapsed | 1 |
| 其中 concept/UI/table/material | 17 |
| 其中 metadata-interace | 4 |
| 其中不在 page map 的章节外页面 | 55 |

55 个章节外主题来自 Getting Started（9）、Documents（1）、Model Visualization（20）、Model Evaluation（15）、Shared Modeling Concepts（8）、Assemblies（2）。该集合只含 73/122 个目标接口，且排除了 58 个 Sketch-only 页面，因此**不是规格的 150 语义接口清单**；它是跨章节可用性计数，不能替代 P0.1。

目前能构造 150 语义清单的唯一方式是 `122 + 28`（28 见 §6.3），但这要求 owner 先选定一个 28 项候选。**150 仍未被规格映射证明。**

### 6.3 `150 − 122 = 28`：3 个精确候选，规格未指定

`150 − 122 = 28`。A-03 在本地语料中找到了 **3 个可精确复算的 28 项枚举**，但规格正文没有指定其中任何一个：

| 候选 | 算术 | 组成 | 性质 |
|---|---|---|---|
| A | `23 + 5 = 28` | 23 个 §3.13 主题展开页（16 在 153 内 + 7 在 Shared Modeling Concepts）+ 5 个 §2.5 共享 UI 页 | **28 个互不重叠的本地页面**；语义上最接近“concept/metadata 主题” |
| B | `19 + 9 = 28` | 19 行 §3.13 表 + 9 个未被 §3.13 点名的本地 concept/UI/library 页 | 行/页混合粒度：19 行中有的代表多个页面 |
| C | `21 + 7 = 28` | 21 个 concept/UI/table/material 页 + 7 个 variant-collapsed 页 | 精确的本地 disposition 计数，但 variant 不是 concept 语义 |

候选 A 的 23 个 §3.13 页为：Variable、Query Variable、Tag、Variable Table (Part Studio)、Custom Tables、Hole Table、Inspection table、Model-Based Definition (MBD)、Customizing Appearance、Customizing Part Materials、Onshape Material Library、Surface modeling、Part Studios、Feature Basics、Feature Tools、Feature and Part Lists，以及章节外的 Configurations、Configured Properties、Managing Configurations、Part Studio and Assembly Configurations、Visibility Conditions、Input Propagation、Mixed Modeling。5 个 §2.5 页为 Numeric Fields、Dialogs、Selection、Create Selection、Tolerance options；两组互不重叠。**假设：** §3.13 的 “Materials/Appearance” 展开为上述 3 个本地页面；若只算 2 个（不含 Onshape Material Library），候选 A 是 27 而不是 28，因此这个候选仍依赖一个规格未写明的展开规则。

候选 B 的 9 个未命名页为：Onshape Frame Profiles Library、Sheet Metal Form Library、Default Tolerances Library、Onshape Default Tolerances Library、Tolerance options、Sketch Basics、Sketch Tools、Troubleshooting Sketch Geometry、Working with Constraints。

因此 `150 → 122` 可以写成 `122 + 28`，但 28 不是唯一集合；只有 owner 选定一个候选并记录后，才能成为集合恒等式。完整 URL/章节见 `part-studio-interface-page-map.json` 的 `evidenceChecks.conceptCount28`。

### 6.4 候选的边界与必须排除的“假线索”

1. **150 可用性集合不能当 150 语义清单。** 它虽精确等于 150，但包含 55 个 Part Studios 段外主题、只覆盖 73/122 个目标接口，并排除 58 个 Sketch-only 页面；集合成员与规格语义不同，既多又少。只能作为“150 这个数字可能从何而来”的计数证据。
2. **`153 + 5 = 158` 仍是加性候选，不是集合证明。** 5 个 §2.5 页已在本地语料全部找到，但 `Home/tolerance_options.htm` 已在 153 的 MBD 子域内；直接加 5 会重复计入，唯一并集为 157。规格没有说明这 5 页就是缺失的 5 页；且语料快照早于规格 8 天，不能排除 5 页是快照后新增。
3. **URL 目录边界也能凑出 158，但不可采信。** `/Content/PartStudio/` 96 个 URL + `/Content/Sketch/` 58 个 URL + 4 个 Home 共享 UI 页 = 158（唯一），但该边界漏掉 5 个 Library 页和 Tolerance options，规格没有支持这种划分。它说明 158 可以有多种来源，不能反推页面集合。
4. **21 vs 16 的 concept 分类差也能解释 5 页，但不是不相交集合。** 137 个工具子域页 + 21 个 concept/UI/table/material 页 = 158（加性）；21 − 16 = 5。但 137 中已含 6 个 concept 页（3 Sketch Tools + 3 Feature Tools），因此这不是 5 个新增页面的并集，只是另一个可得到 5 的算术来源。

### 6.5 结论

`158` 与 `150` 是规格声明的上游口径；A-03 已把 158 的两个候选、150 的可用性计数与 28 的三个候选逐项列出，但仍**没有唯一页面/语义集合，也没有 owner 确认**。**这正是 `reconciliation.status` 保持 `unreconciled` 的原因。**

---

## 7. 两种 122 组成：当前 vs 替代

| 组成 | S1 | S2 | F1 | F2 | F3 | 合计 | page-backed | 无页面行 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **当前（registry 采用）** | 23 | 26 | 33 | 18 | 22 | **122** | 121 | 1（Quadrant） |
| **替代（registry notes (e)）** | 22 | 26 | 34 | 18 | 22 | **122** | 122 | 0 |

- **当前组成**：Wrap 只有一行 `Sketch/wrap`（§3.7.14 与 §3.10 summary 折叠）；Quadrant 作为 §3.5.3 自动约束计入；Sketch 线性/圆周阵列保留两行。
- **替代组成**：保留 `PartStudio/wrap` 作为 F1 的第二行（对应 §3.10 summary 的 `WrapTarget`）；去掉 Quadrant；Sketch 阵列仍两行。
- **替代的代价**：Onshape 只有一个 Wrap 帮助页（`/Content/Sketch/wrap.htm`）。替代组成要么把该页计两次（S2 的 `Sketch/wrap` + F1 的 `PartStudio/wrap`），要么把同一工具的两条规格条款当成两个独立接口。两者都削弱“一页一接口”的页面映射规则。当前组成的代价则是把规格同一 `Sketch/pattern` 标识拆成线性/圆周两行；这是为了在不重复计 Wrap 的前提下得到 122。
- **建议：保留当前组成。** 理由：(1) 每个帮助页最多对应一个计入 122 的接口；(2) Quadrant 是规格 §3.5.3 明确列出的自动约束，不应因为“没有独立页面”被丢掉；(3) 唯一的无页面行有明确规格条款，可追溯。**但这只是有记录的组成选择，不是“122 唯一”的证明。**

---

## 8. 缺口与 Owner Actions

| gapId | 缺口 | 本地证据（A-03） | 精确剩余 Owner action |
|---|---|---|---|
| `GAP-158-153` | 158 页面中 5 页无唯一身份；无 P0.0 抓取清单 | 候选 A：§2.5 的 5 个共享 UI 页全部在语料中（4 个在 153 外，Tolerance options 在 153 内）；`153 + 5 = 158` 加性 / 157 唯一。候选 B：150 可用性主题 + 8 变体页 = 158 加性 / 157 唯一。URL 边界 `154 + 4` 也能得 158 但漏 5 个 Library 页和 Tolerance options | 确认候选 A 或 B（或提供 P0.0 的 158 URL/标题/时间/SHA256）；明确 Tolerance options 只计一次；核对 2026-11-22→2026-11-30 的新增页 |
| `GAP-150-ENUMERATION` | 150 语义接口未按规格逐项枚举；无 P0.1 映射 | 语料 `Available in` 含 Part Studio 的主题恰为 150（95 段内 + 55 段外；73 interface + 1 variant + 17 concept + 4 metadata + 55 段外），但这不是规格语义清单 | 提供 P0.1 page→semantic 映射，或明确接受 `122 + 28`（28 需从 §6.3 候选中选定一个） |
| `GAP-150-122-CONCEPT-28` | `150 − 122 = 28` 个 concept/metadata 主题未由规格枚举 | 候选 A `23 + 5 = 28`（28 个互不重叠页面，最接近 concept/metadata）；候选 B `19 + 9 = 28`（行/页混合）；候选 C `21 + 7 = 28`（本地 disposition，算术） | Owner 选定一个候选（或提供规格清单）并写入 registry/page map；不得仅凭算术选定 |
| `GAP-122-COMPOSITION` | 当前组成 vs 替代组成未裁决 | 当前 S1=23/S2=26/F1=33/F2=18/F3=22；替代 S1=22/S2=26/F1=34/F2=18/F3=22。158−8 的变体规则含 Circular Sketch Pattern，而 registry 保留 Sketch 线性/圆周两行，使接口数差 1；这是同一组成歧义 | Owner 接受当前组成或替代组成，并写入 registry `dedupRules`/`notes` |

**精确剩余缺口清单（不满足则不得 `reconciled`）：**

1. **158 页面集合**：确认候选 A（153 + 5 §2.5 页；加性 158 / 唯一 157）或候选 B（150 + 8 变体页；加性 158 / 唯一 157），或提供 P0.0 清单；同时处理 Tolerance options 重叠与快照日期差。
2. **150/28 语义集合**：提供 P0.1 映射，或从候选 A/B/C 中选定一个 28 项集合，使 `122 + 28 = 150` 成为 owner 记录的集合恒等式。
3. **122 组成规则**：接受当前或替代组成，记录 Wrap/Quadrant/Sketch pattern 的计数规则。
4. **之后**：同步 registry 与 page map 的 `reconciliation.status`，才可启用 `--expect 122` CI 门禁。

补充：本轮已修正 registry `dedupRules[0]` 的内部矛盾——原文声称 Sketch pattern 线性/圆周合并，但 registry 实际保留两行。修正后规则与行、page map 一致。该修正是对账证据的一部分，不改变任何 source 常量。

---

## 9. 何时可以改为 `reconciled`

必须同时满足：

1. 规格 owner 提供 P0.0 清单，page map 能对 158 页逐页给出 title/URL/disposition；或 owner 明确接受 §6.1 的候选 A/B 之一并说明重叠页计数（或将 `source.pageCount` 经 owner 签字改为 153）；
2. 规格 owner 提供 P0.1 映射，150 语义逐项可查；或 owner 从 §6.3 的 28 项候选中选定一个并记录 `122 + 28 = 150`；
3. Owner 明确接受一种 122 组成（当前或替代），并记录在 `reconciliation.dedupRules`/`notes`；
4. registry 的 `reconciliation.status` 改为 `reconciled`，page map 的 `reconciliation.status` 同步；
5. 之后才允许在 CI 使用 `node docs/parity/validate-registry.mjs --expect 122`。

在这些条件满足前，validator 默认运行会 PASS（结构合法、诚实报告 122 行），但明确打印 `reconciliation=unreconciled`，且 `--expect 122` 会因状态未闭合而失败。这是刻意设计，防止把 122 当作已证明常量。

---

## 10. 不宣称

- 不宣称 122 接口已实现、已验证、已冻结或已覆盖；不宣称 full/frozen；
- 不宣称 158/150 已被证明或已被修正；
- 不宣称 `needs-review`/`live-required` 项已裁决；`paramsVersion` 全部保持 0；
- 不改 `source.pageCount/semanticCount/nonConceptCount`，不改 registry schema，不改 needs-review 文件；
- 不改变 G0/G1/Stage 1 结论，不涉及 live 栈、产品代码、提交或推送。

---

## 11. 校验器输出（2026-12-06）

```text
Part Studio interface registry validator (target catalogue)
Registry: docs\parity\part-studio-interface-registry.json
Needs-review items covered: 10/10
Page map evidence checks: 158 candidates=2 (unique-set=false); 150 availability topics=150; 28 candidates=3 (owner-selected=false)
Page map rows: 154 (153 page rows + 1 non-page)
Page map dispositions: interface=122, variant-collapsed=7, concept/UI/table/material=21, metadata-interace=4, out-of-scope=0
Page map sets: Sketch Tools=56, Feature Tools=81, concept/UI/table/material=16
Page map counted non-X: 122; metadata rows: 4
Page map reconciliation: unreconciled
Total rows: 126
Non-X rows: 122 (declared source.nonConceptCount: 122)
Family X rows: 4
Family counts (all rows): S1=23, S2=26, F1=33, F2=18, F3=22, X=4
Evidence status (all rows): doc-explicit=102, doc-implied=16, live-required=1, needs-review=7
Evidence status (non-X): doc-explicit=98, doc-implied=16, live-required=1, needs-review=7
Availability (non-X, row may appear in >1): Sketch=51, PartStudio=74, Assembly=0, Drawing=1
Reconciliation: unreconciled
Dedup rules: 7

PASS: registry is structurally valid; 122 non-X + 4 X rows; reconciliation=unreconciled.
Note: reconciliation is not closed; default run reports the honest count without forcing 122.
```

---

## 附录 A：变体页与主页面

| 语义接口 | 主页面（计数） | 变体页（不单独计数） | 缩减 |
|---|---|---|---:|
| `Sketch/circle` | Center Point Circle | 3 Point Circle | 1 |
| `Sketch/arc` | Center Point Arc | 3 Point Arc、Tangent Arc | 2 |
| `Sketch/rectangle` | Corner Rectangle | Center Point Rectangle、Aligned Rectangle | 2 |
| `Sketch/polygon` | Inscribed Polygon | Circumscribed Polygon | 1 |
| `PartStudio/pattern` | Linear Pattern | Circular Pattern | 1 |
| `Sketch/pattern_linear` | Sketch Pattern | —（保留独立行） | 0 |
| `Sketch/pattern_circular` | Circular Sketch Pattern | —（保留独立行） | 0 |
| **合计** | | | **7** |

## 附录 B：16 个非工具主题与 6 个索引/概念页

- 16 个非工具主题：见 §3.3。
- 6 个索引/概念页：Sketch Tools、Working with Constraints、Troubleshooting Sketch Geometry、Feature Tools、Onshape Frame Profiles Library、Sheet Metal Form Library。
- 4 个 metadata 主题：Variable、Query Variable、Tag、Variable Table (Part Studio)。
- 1 个无页面接口：Quadrant（§3.5.3 自动约束表）。

## 附录 C：A-03 机器可读候选索引

`docs/parity/part-studio-interface-page-map.json` 的 `evidenceChecks` 包含本轮全部候选的 title/URL/section：

- `evidenceChecks.corpusIndex`：527 主题、153 段内、150 个 Part Studio 可用性主题及其 95+55 分解；
- `evidenceChecks.candidateDeltaPages`：5 个 §2.5 候选页（含 1 个已在 153 内的 Tolerance options）；
- `evidenceChecks.declaredPageCount158`：`153+5` 与 `150+8` 两个加性候选、重叠说明和其他算术；
- `evidenceChecks.semanticCount150`：150 可用性计数与 `122+28` 候选组成；
- `evidenceChecks.conceptCount28`：`23+5`、`19+9`、`21+7` 三个 28 项候选的逐项列表。

validator 对上述计数与 527-topic 语料做交叉检查，并打印 `Page map evidence checks: ...`；状态未闭合时 `ownerSelection` 必须为 null、`uniqueSetReconstructed` 与 `enumerated` 必须为 false。

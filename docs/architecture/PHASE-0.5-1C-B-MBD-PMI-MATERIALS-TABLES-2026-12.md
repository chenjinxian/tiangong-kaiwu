# Phase 0.5 — 1C-B MBD/PMI/材料/外观/表格规划与决策包（2026-12）

> 状态：**Phase 0.5 规划/决策包草案（Draft；范围计数/表格归属 + Phase A/B 方向
> D2/D3/D5/D6/D7/D8/D9/D12 宣称 Owner-approved 2026-11-30；ADR/实现/ARB 未签字）**。
> 本文只做范围、
> 数据契约、内核/许可差距、分阶段与验收规划；**不实现 1C-B、不新增 FeatureType/
> DTO/schema、不改 shared/RPC/UI、不启动真栈/e2e/ctest、不访问私有 backend/native、
> 不宣称 MBD/PMI/STEP 或 Onshape 等价**。G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始
> 不变。
> **状态更新（2026-12-08）：Phase 0.5/1C 规划输入保留；执行顺序由 Phase 1 总计划
> （[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代（1C 对应 P1-B）；本文不是当前开工门。**
>
> 关联：`PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md`（1C 纳入 Phase 1，owner-approved）、
> `PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md`（1C 只规划）、
> `PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md`（同批规划格式）、
> `PHASE-0.5-1CM-1CB-DECISION-PACKET-2026-12.md`（剩余决策分类/Phase A 签核）、
> `G2-DECISION-PACKAGE-C1-C4-2026-12.md`（C1–C4 依赖）、
> `REFERENCE-ARCHITECTURE-V1-2026-12.md`（契约/身份/TopologyRef）、
> `docs/parity/KERNEL-BOUNDARIES.md`（许可边界）、
> `docs/research/onshape-help-analysis/sections/ps-advanced-mbd.md`（Help 语料）。

## 0. 结论摘要

1. **“32 主题”不是 1C-B 的净范围**。Onshape Help 组 4/14 的 32 主题混合了 1C-S
   曲面/曲线 18、1C-M 钣金收尾 1、共享列表/工具 2、以及 MBD/PMI/材料/外观/表格
   相关的 11 个主题。把这 32 个整体标成 1C-B 会重复计算 1C-S/1C-M 并夸大范围。
   **本计划按“1C-B 核心 8 主题 + 3 个表格主题拆分”规划；Owner 已于 2026-11-30
   批准该计数与拆分（1CB-D1 已决）**，D1/能力矩阵已同步加计数勘误。
2. **公开产品在 1C-B 上仍为 0/gated**：账本 126 行、`full=0`；`ui.appearance`/
   `ui.material` 为 `gated`；没有 MBD/PMI/公差/检验表/表格的能力行；shared 没有
   annotation/tolerance/material/appearance/table DTO；UI 右缘 5 个按钮里只有
   Appearances 有真实面板，其余是诚实占位；尺寸对话框的公差图标是禁用占位。
3. **首切片方向（Owner-approved 2026-11-30）：材料 + 零件级外观**。它是唯一
   不依赖 C3 面引用、D17 尺寸稳定 ID、D17-3 区域身份或 configurations 的 1C-B
   切片；可用现有只读精确体积 RPC 建立
   `mass = density × volume` 的真实 oracle，并先建立“版本化库资产 + 显式 Update +
   不追溯旧赋值”的模式，后续默认公差库可复用。
4. **MBD/公差/检验被身份阻塞**：MBD 标注只引用面；C3 的 face 引用仍是提案，
   vertex 明确 unsupported；草图尺寸 ID 仍是局部整数，D17 的 additive `stableId`
   未实现；D17-3 区域身份未冻结且真实集成已发现静默改指/签名碰撞；configurations
   仍为 AML-0，而 Onshape 的 MBD/材料/外观有逐配置分支。
5. **1C-B 大部分是元数据，但不是全部**：材料库、CSV、公差字段、标注记录、表格
   投影不需要新的 ACIS 操作；检验表的实际测量/面分类、混合/面级材料质量、五档
   tessellation 属于 **Unknown**，必须逐项做许可/内核 gate；MBD 的 STEP 导出属于
   InterOp/STEP，明确排除。
6. **Top 5 阻塞/决策**：① 范围（1CB-D1 已于 2026-11-30 批准 8 核心 + 表格拆分；
   剩余表格投影细节）；② PMI/公差/材料/外观/表格数据模型与事实源（1CB-D3
   方向已批，ARB schema 冻结待办）；③ 稳定面/尺寸引用（1CB-D4）；④
   configurations（1CB-D8 fail-closed 方向已批；逐配置分支仍 deferred）；⑤
   测量/tessellation 许可与 1C-B owner/法务签字（1CB-D10/D12）。

> 本文没有运行任何栈/e2e/live Onshape，也没有检查私有 backend/native；所有
> “Unknown/Not run” 均按实际状态登记，不臆造。

---

## 1. 范围、口径与不做什么

### 1.1 D1 与 Phase 0.5 口径

- D1 owner-approved：Phase 1 = Full Part Studio（1A+1B+1C），1C 是独立子轨道；
  1C-B 原文列 “MBD/PMI/材料/外观/表格 32 主题”（2026-11-30 Owner-approved
  计数勘误见 §1.2），Phase 0.5 只做依赖 ADR 与
  PMI/公差/材料/表格数据模型，不实现 MBD/PMI
  （`PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md:121-133,143`；
  `PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md:42-43,58-66`）。
- D1 同时把 Variable/Hole/Custom/Routing 表纳入 1B 的 Part Studio 表格
  （`D1:112-113`），与 1C-B 的“表格”存在重叠；本文按已批准的拆分登记，D1 已加勘误。
- D1 明确排除 Drawing、MBD 发布、PDM/Release/BOM 等
  （`D1:143`）；MBD 的 STEP 导出属 InterOp/STEP，另受许可排除。

### 1.2 32 主题的真实构成（Help 组 4/14）

Help 组 “曲线/曲面/MBD/表格/材料外观（组 4/14）” 自报 32 主题
（`docs/research/onshape-help-analysis/sections/ps-advanced-mbd.md:1-8,25-58`）：

| 组成 | 主题数 | 归属 |
|---|---:|---|
| 曲面 7 + 曲线 11 | 18 | 1C-S（已完成规划） |
| Finish Sheet Metal Model | 1 | 1C-M（独立规划） |
| Feature and Part Lists、Feature Tools | 2 | 1B/平台共享 UI（非 1C-B） |
| MBD/PMI/公差 | 5 | **1C-B 核心**：MBD、Tolerance options、Inspection table、Onshape Default Tolerances Library、Default Tolerances Library |
| 材料 | 2 | **1C-B 核心**：Customizing Part Materials、Onshape Material Library |
| 外观 | 1 | **1C-B 核心**：Customizing Appearance |
| 表格 | 3 | Custom Tables（FeatureScript → 排除）；Variable Table、Hole Table（建议归 1B/共享投影，1C-B 消费） |
| **合计** | **32** | |

因此本文的工作口径是：

- **1C-B 自有的 8 个核心主题**：5 MBD/PMI/公差 + 2 材料 + 1 外观。
- **3 个表格主题**：Custom Tables 因 FeatureScript 被 D1 排除；Variable/Hole 表
  建议归 1B/平台共享投影，1C-B 只规定“表格是投影、不是第二事实源”的契约。
- **2 个共享列表/工具主题**：归 1B/平台，不塞进 1C-B。
- **范围修正（Owner-approved 2026-11-30）**：D1/能力矩阵中的 “32 主题” 已改为
  “1C-B 核心 8 主题 + 3 表格主题拆分（Variable/Hole→1B，Custom 排除，
  Routing→1C-S）”；1CB-D1 的计数/归属已决。

### 1.3 关键歧义（必须在冻结前决定）

1. **MBD vs Drawing**：Part Studio MBD 把尺寸/公差/标注嵌在模型中，明确
   “不替代 Drawings”；Drawing 的 MBD Status、图纸标注、图纸检验表、图纸表格是
   另一个产品域，D1 已排除。1C-B 只指 **Part Studio MBD**；Drawing 集成属 Phase 2+，
   STEP MBD 导出受许可排除。
2. **表格归属**：Variable/Hole 表与 1B 重叠；Custom Tables 依赖 FeatureScript
   （D1 排除）；Routing 表是 1C-S Routing Curve 的子面板；Inspection 表属于 MBD。
   不能把“表格”当作一个能力开发。
3. **Appearance vs Render Studio**：Part Studio appearance 是显示元数据（颜色、
   透明度、tessellation），作用于 Part/Face/Feature/Sketch/Curve；Render Studio
   的 PBR/纹理/环境是另一产品域，D1 排除。
4. **材料库 vs 渲染材质**：Onshape Material Library 是密度 + 力学属性，用于质量；
   不是 PBR 材质库。默认公差库是“文件夹 + Variable Studio + 显式 Update”的另一个
   文档资产；两者不能混为一个“library”概念。
5. **公差类型计数**：Help 的绘图面板列 10 类（无 Default），Part Studio MBD 对话框
   另有 Default 解析来源，UI 可见 11 项（7 常规 + 3 Fit + Default）；语料自身
   有“10 类”的表述差异。需要 live 对拍确认字段顺序/计数。
6. **Weld / Surface Finish**：Part Studio Inspection 工具栏含 Weld symbol；Surface
   Finish 在语料中是 Drawing 标注。建议 Weld 作为条件第二波，Surface Finish 归
   Drawing 排除；不得静默扩范围。
7. **逐配置分支**：面颜色、公差、材料/外观均可能按配置变化；configurations 当前
   AML-0。Phase 1 必须拒绝或省略逐配置输入，不得静默使用默认值。
8. **库/页签身份**：材料库在 Onshape 是文档 tab；默认公差库是文件夹 + Variable
   Studio。C4 Phase 1 只保留 `partStudio`/`variableStudio` tab kind，没有
   material-library tab kind；需要“非 tab 文档资产”或 C4 扩展决策，本文不改 C4。

### 1.4 明确不做（本文与 Phase 0.5）

- 不实现任何 1C-B 主题、DTO、schema、UI 行为、材料/公差/标注/表格持久化。
- 不做 Drawing / MBD 发布 / STEP/IGES / InterOp/healing / Render Studio / PBR。
- 不做 FeatureScript Custom Tables（D1 排除；需单独语言/运行时平台）。
- 不做 PDM/Release/BOM/Part Number/Approval/Revision。
- 不做 configurations 或逐配置材料/外观/公差分支。
- 不修改 C1–C4；不把 `gated` 当作隐藏数据模型/许可缺口的工具。
- 不勾 Gate、不宣称 1C-B 完成或 MBD/PMI “full”。

---

## 2. 主题矩阵

> 动作定义：**Plan** = 可写规格/oracle 草案，不冻结；**Gate** = 冻结/接线等待
> 指定决策或探针；**Defer/Exclude** = 后续波次或范围外。层次：L0 文档/资产、
> L1 共享契约、L2 后端/执行、UI、R 渲染/显示、K? 内核/几何查询未知。

| # | 主题 | Onshape 语义 / 输入→输出 | 关键参数/分支 | 主要依赖 | 层次 | Phase 0.5 |
|---|---|---|---|---|---|---|
| B1 | **MBD** | 在 Part Studio 内嵌尺寸/公差/标注（PMI/MBE）；模型成为事实源；不替代 Drawings；输出模型标注、检验行、CSV、后续建议视图 | 驱动/从动；仅面引用标注；逐零件校验；缺失引用 vs 值不匹配；派生只读；孔尺寸只在表中；tip angle 不支持；逐配置后续 | C3 面引用、D17 尺寸 ID、标注数据模型、测量校验、configurations 后续 | L1+L2+UI；测量内核未知 | Gate |
| B2 | **Tolerance options** | 草图尺寸/特征参数的公差对话框；输出公差元数据，不改几何 | Precision 0–6；7 常规 + 3 Fit + Default（UI 11 项；绘图面板 10 类）；对称/偏差/极限需上下限；Basic/Min/Max 无数值；Fit/Fit with tolerance/Fit (tolerance only) + ANSI/ISO + hole/shaft class；可公差化字段见 §2.1 | 稳定尺寸 ID、`paramsVersion`/manifest（若入 params）、默认公差库、configurations 后续 | L1+L2+UI；无内核 | Plan（特征参数）；Gate（草图尺寸/配置） |
| B3 | **Inspection table** | Part Studio 的 Datums/Characteristics 表；标注工具栏；过滤；校验；CSV | Model 下拉；Datum/Dimension/Fillet/Min/Max/GT/Weld；派生默认隐藏；类型过滤；孔行需 Datum；CSV 5 列；Copy link 视图状态 | MBD 数据、C3 面引用、实际值测量、默认公差库、表格投影契约 | UI+L2 投影；测量内核未知 | Gate |
| B4 | **Onshape Default Tolerances Library** | ISO 2768-c/f/m/v + Precision 的线性/角度/倒角距离/圆角半径参考表；可复制为自定义库起点 | ISO 2768 类别；Precision 数值；复制到文档流程 | 库资产/版本、单位、公差库契约、参考数据许可 | L0+L1+UI；无内核 | Gate |
| B5 | **Default Tolerances Library** | 企业/个人默认公差库：文件夹 Library/Standard/Type + Variable Studio；创建→建版本→更新库→Inspection 选用 | Constant/Precision/Range；Up to/Over；Custom class Display name + Custom Feature Class ID；显式 Update | C4 Variable Studio、文档文件夹、版本/权限、库资产模型 | L0+C4+L1+UI；无内核 | Gate |
| B6 | **Customizing Part Materials** | 给零件/面/特征/草图赋材料；Library 或 Custom；CSV 库创建/编辑/共享/更新；未赋材料质量=0；材料驱动质量 | Library vs Custom；8 字段（Name/Density/Poisson/Young/Tensile yield/Ultimate tensile/Compressive yield/Ultimate compressive）；CSV UTF-8 `Category,Name,Density`；更新不追溯已赋值；移除立即生效 | body/part 身份、材料库资产、质量属性契约、面/特征/草图体积归因后续、undo/持久化 | L0+L1+L2+UI；现有精确体积 | Plan（首切片 body 级） |
| B7 | **Onshape Material Library** | 约 200 种材料的官方库（9 列）；std.mat CSV；Onshape 维护 | 类别/名称/密度/泊松/杨氏模量/抗拉屈服/极限抗拉/抗压屈服/极限抗压；单位 | 库资产/版本；参考数据复用法务审查；不得整库照抄 | L0+L1+UI；无内核 | Plan 格式；目录内容待法务 |
| B8 | **Customizing Appearance** | Part/Face/Feature/Sketch/Curve 的显示元数据；颜色/透明度/tessellation；Appearances 面板；面外观；后续逐配置面颜色；Alt-through 透明选择 | 8 色默认循环；opacity 0–1；5 档 tessellation（Auto/Coarse/Medium/Fine/Very fine；Auto 默认；Very fine 不自动）；pattern 复制外观；导入面外观后续 | part 身份、C3 面引用、特征/草图 ID、1C-S 曲线身份、持久化、渲染管线、configurations 后续 | UI+L0+R；无 ACIS | Plan（part 级颜色/透明度）；Gate（面/特征/草图/曲线与 tessellation） |
| B9 | **Custom Tables** | Feature Studio 表定义 + Part Studio 数据；仅版本化 FeatureScript 有效；企业级表；列移动/隐藏/恢复；后续插入 Drawing | FeatureScript 表定义/版本/企业 vs 个人/列操作 | FeatureScript 解释器（D1 排除）、表格投影契约 | UI+FeatureScript（排除） | Defer/Exclude |
| B10 | **Variable Table (Part Studio)** | 创建/查看/编辑变量；本地表或插入 Variable Studio；变量名须 FeatureScript 标识符；跨文档引用只读且需版本；同名最后表优先 | 名称/类型/值/描述；CSV 导入；Variable Studio 插入；last-table-wins；复制/引用管理；config variables 后续 | 现有 `VariableDto`/`getVariables`/`updateVariables`、C4 Variable Studio、表格投影 | UI+L2 现有；无内核 | Plan（1B/共享；非新事实源） |
| B11 | **Hole Table** | Hole 特征后出现；列出 Part Studio 全部孔；hover/点击高亮；复制表；列操作；Drawing 孔表另属 | 仅 Hole 后；全部孔；列移动/隐藏/恢复；Drawing 版排除 | Hole 特征当前 partial（simple/counterbore/countersink；无钻/间隙/攻丝/PEM/start plane/Mate 轴）；投影契约 | UI+L2 投影；无内核 | Plan（1B/共享）；完整 Hole parity 需 Gate |
| B12 | **Feature and Part Lists**（相邻） | 特征/零件列表、搜索前缀、文件夹、抑制、回滚、重建时间、暂停重建、零件属性 | 列表/显示管理；非 1C-B 数据 | 1B/平台特征历史与 UI；不属 1C-B | UI/平台 | Defer 到 1B/平台 |
| B13 | **Feature Tools**（相邻） | 通用 Feature 工具栏/快捷键/搜索/Preview/Final 生命周期 | 共享工具生命周期 | 已是平台关注点 | UI/平台 | Defer 到 1B/平台 |

### 2.1 语义要点（实现前必须冻结）

- **公差类型**：数学集合按 7 个非 Default 常规类型（No tolerance/Symmetrical/
  Deviation/Limits/Min/Max/Basic）+ 3 个 Fit 变体；`Default` 是解析来源，不是
  类型（UI 可见 11 项，绘图面板列 10 类）。Fit 仅孔/草图直径。
  Single line distance、Arc length 不支持公差。可公差化的草图尺寸与特征参数见
  `ps-advanced-mbd.md:203-218`；其中部分依赖单零件以外的点/面，Inspection 表不会
  生成可视尺寸（`ps-advanced-mbd.md:211`）。
- **几何公差 14 符号**：Position、Concentricity、Symmetry、Parallelism、
  Perpendicularity、Angularity、Cylindricity、Flatness、Roundness、Straightness、
  Profile (Surface)、Profile (Line)、Circular runout、Total runout；上下文本
  50/200 字符、前后缀 20、Datum 最多 3 字段、最多 5 框；一面可多框、一尺寸仅一框
  （`ps-advanced-mbd.md:236-242`）。
- **Datum**：一个或多个大写字母 + 零或多个数字；无空格/连字符/破折号/特殊字符；
  非空；超 7 字符拒绝；非法字符会变红但仍可能接受（语料矛盾，需 live 确认）
  （`ps-advanced-mbd.md:93,232`）。
- **Inspection table**：Datums + Characteristics；默认公差默认显示、派生默认隐藏；
  类型过滤；孔行需 Datum；每个 Hole 特征一组 Diameter/Distance/Angle；tip angle
  不支持；CSV 列为 Type/Nominal value/Tolerance/Upper limit/Lower limit
  （`ps-advanced-mbd.md:222-250`）。Drawing 的 8 列检验表是另一产品面，排除。
- **材料 8 字段**：Name、Density、Poisson's ratio、Young's modulus、Tensile yield
  strength、Ultimate tensile strength、Compressive yield strength、Ultimate
  compressive strength；官方库另有 Category，共 9 列；自定义值不保存复用；未赋
  材料质量为 0；库更新不追溯已赋零件；移除立即生效（`ps-advanced-mbd.md:74-79,166-174`）。
- **Appearance**：作用于 Part/Face/Feature/Sketch/Curve；8 色循环；opacity 0–1；
  5 档 tessellation；Appearances 面板；面外观；pattern 复制；tessellation 是显示，
  不得改变质量/几何（`ps-advanced-mbd.md:74-77,146-160`）。
- **表格**：Part Studio 表格 = Custom（FeatureScript）、Variable、Hole、Routing
  （Routing Curve 内）、Inspection；Drawing 表格（Table/BOM/Cut List/Hole/Custom/
  Revision/Inspection）全部 Phase 2+，不属 1C-B（`01-PRODUCT-SURFACE.md:92`；
  `sections/drawings.md:73-78`）。

---

## 3. 当前状态与缺口

| 层 | 当前公开事实 | 1C-B 缺口 |
|---|---|---|
| 能力账本 | 126 行、`full=0`；`ui.appearance`/`ui.material` 为 `gated`；无 MBD/PMI/公差/检验/表格行；`feature.hole` partial；`ui.variable` gated 但已有变量数据 | 0 条逐主题能力行；账本 v2 需区分 `planned`/`gated`/`blocked-design`/`blocked-license`；`gated` 不得掩盖数据模型缺口 |
| shared 契约 | 21 FeatureType；interface 1.86.0；无 annotation/tolerance/material/appearance/table DTO；`MassPropertiesDto` 仅 volume/centroid/surfaceArea；`VariableDto`/`updateVariables` 存在；`HoleParams` 仅 simple/counterbore/countersink；`bodyType` 仅 `SOLID|THIN` | 无 1C-B 版本化 schema；无稳定面/尺寸标注引用；无材料/外观持久化；无表格投影 DTO；无密度/材料质量契约 |
| UI | 右缘 5 钮（appearances/configurations/featurescript-table/model-based-definition/variable-table）；仅 appearances 打开真实面板；其余 4 个无 tab/无行为；appearance 仅会话内颜色/透明度；右键 assign-material/edit-appearance 是诚实占位；尺寸对话框公差图标禁用 | 无真实材料对话框、外观持久化、MBD/PMI UI、Datum/GT/Weld UI、Inspection 表、Hole 表、Variable 表投影；占位必须保持诚实直到后端存在 |
| 持久化/后端 | 无公开的材料/外观/标注/公差/表格持久化；无库资产；`getMassProperties` 只读几何属性；零件属性仅显示体积；UI 明确避免伪造材料/质量 | 无任何 1C-B 对象的写/读/undo/push/冷重开；无库版本/更新；无标注引用解析/校验；私有后端未检查 |
| 可复用基础 | 变量对话框/表达式/`updateVariables`；Hole 特征；只读精确体积；`BodyInfo.bodyKey` | 这些是基础，不是表格/材料/MBD；Variable table UI 仍是占位；Hole table 不存在；质量没有密度/质量/惯量 |
| Configurations | AML-0；按钮占位；仅保留 `configId` | 逐配置公差/外观/材料不能宣称；必须 defer/fail-closed |

### 3.1 必须澄清的两个“已有”概念

- **质量属性 ≠ 材料质量**：现有 `getMassProperties` 是 body 的只读 volume/centroid/
  surfaceArea，用于体积显示与几何验收；材料质量需要密度与单位换算契约；面/特征/
  草图级材料还需要体积归因（当前没有）。不得把体积 RPC 当作材料质量已实现。
- **表格 ≠ 一个能力**：Variable 数据与 Hole 特征存在，但没有 Table DTO/UI；Custom
  表需要 FeatureScript（排除）；Routing 表依赖 1C-S Routing Curve（defer）；
  Inspection 表依赖 MBD 标注。四类表格依赖完全不同，必须分开规划。

---

## 4. 许可评估

### 4.1 操作分类

| 操作组 | 公开证据 | 候选分类 | 需要证明 | 处置 |
|---|---|---|---|---|
| 材料库存储、CSV 导入/导出、8 自定义字段、赋值元数据 | 纯元数据 | **应用元数据 / 无新 ACIS op** | 契约、持久化、质量推导 | Plan |
| Part/body 颜色、透明度、外观赋值 | 显示元数据；iTwin 渲染 | **应用/显示元数据 / 无新 ACIS op** | 持久化、透明选择、渲染状态 | Plan（part 级） |
| 公差字段、precision、上下限、Fit class、Datum/GT/Weld 记录 | 纯元数据 | **应用元数据 / 无新 ACIS op** | schema/oracle、标注引用解析 | Plan/Gate（按引用） |
| 默认公差库、材料库资产 | 文档/版本/CSV 资产 | **应用/文档元数据** | 版本/更新/权限语义 | Gate（资产模型） |
| 检验实际值：面-面距离、圆柱轴线距离、角度、圆角半径、最小/最大距离 | 需要 BRep 面分类与测量 | **Unknown**；可能是 Modeler 或应用数学；公开无 API 映射 | 公开边界检查 + 原生探针/ctest（若内核支持） | Gate；不得臆造 |
| 混合/面级材料质量 | 需要逐区域体积归因；body 级已有精确体积 | **Unknown**（面级）；body 级用现有精确体积 | 体积归因设计与 oracle | Plan body 级；Gate 面级 |
| Tessellation 五档 | 渲染/tile 质量；公开评估 B、无产品级档位 | **Unknown / 渲染层**；不是 ACIS Modeler 证明 | iTwin 渲染能力与基线 | Gate；不宣称 parity |
| MBD STEP 导出 / 模型导入 / healing | InterOp/STEP/healing | **Excluded / blocked-license** | 无授权；不接线 | Excluded；fail-closed |
| Custom Tables | FeatureScript 运行时 | **Excluded-custom-feature** | D1 排除；如将来需要另立 ADR | Defer/Exclude |

### 4.2 必须 fail-closed 的规则

1. 不得用 STEP/IGES/Parasolid/InterOp/healing 让 MBD 导出、模型导入或材料/外观
   工作；MBD STEP 导出必须不可用且给出明确原因，不得放假按钮。
2. 检验实际值若依赖未批准的 kernel 能力，该行必须 `blocked-license`/`blocked-kernel`；
   文本公差存储本身不足以宣称 “MBD full”。
3. Tessellation 不得作为几何或质量 oracle；只暴露已支持的档位，其余标 blocked；
   不得把 “Very fine” 静默映射为粗档。
4. 材料质量必须使用精确体积，不得用 facet 体积；body 类型没有精确体积时失败，
   不得近似。
5. 未知/歧义标注引用必须失败（`missing`/`ambiguous`/`unsupported`），不得按最近
   面/位置/面积回退。
6. 未有七维证据前，不宣称 “MBD”、“PMI-complete”、“替代 Drawings”、“STEP 导出”
   或 Onshape parity。

### 4.3 法务/owner 待答问题（不宣称授权）

1. 测量/面分类（平面/圆柱/部分圆柱、轴/角/半径、最小/最大距离）属于 ACIS Modeler
   还是应用数学？逐 op 分类由谁签字？
2. Tessellation 质量是 Modeler/Polyhedral 操作、iTwin 渲染设置，还是原生 tile
   生成？哪些被授权？
3. Onshape 材料目录（约 200 种、9 列）可否复用，还是必须自建库/fixture？语料是
   参考，不是许可授予。
4. Onshape Help 文本与 ISO 2768 表是否足够作为公开规格来源，还是需要单独的
   参考数据审查？
5. “MBD” 公开宣称与 Drawing/PDM 边界由谁拥有？最终排除清单由谁签？
6. 若测量 API 超出 Modeler+Polyhedra，是永久 blocked，还是另立许可申请？在回答
   前保持 blocked，不是 “planned full”。

---

## 5. 数据契约问题（消费 C1–C4，不修改它们）

### 5.1 公差/PMI 数据放在哪里

- 选项：① 扩展 feature/sketch `params` 存公差元数据；② 独立 BIS annotation/
  tolerance 元素引用 feature/dimension/face ID；③ 混合：尺寸公差留在 `params`
  （它是尺寸的属性），Datum/GT/Weld 标注走独立 annotation 元素。
- **建议混合模型**（待 ARB）：保持 `params` 为几何事实源，避免新增 21 个
  FeatureType，并让标注有自己的生命周期。仍需要版本化契约，且必须先有 C1/C3
  决策；本文不实现。

### 5.2 标识（identity）

- **尺寸 ID**：当前 `SketchConstraintDto.id` 是局部整数；D17 提案 additive
  `stableId` 与 legacy 映射；D17-3 区域身份未冻结且真实集成发现静默改指/签名
  碰撞（`AIRR-2026-12-SKETCH-REGION-IDENTITY.md`；
  `W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md`）。MBD/公差必须引用稳定
  尺寸 ID，否则 fail-closed；特征参数公差初期可用 `{featureId, paramKey}`，但仍需
  稳定 feature/version key。
- **面 ID**：C3 提案 `TopologyRef{document, workspace/version, body, kind,
  nodeId/entityId, validity}`，vertex 明确 unsupported；当前 shared `topologyRef`
  只是 `{nodeId, entityId}`（`opDsl.ts`），不是 C3 契约。MBD 只标面，因此 face
  引用是首要不变量；不得声称 C3 已实现。
- 曲线端点、边、顶点身份属于 1C-S/C3；1C-B 第一波不需要。

### 5.3 公差/Datum 模型

- 版本化 schema 必须能表达：7 个非 Default 常规类型 + 3 Fit 变体、Default 解析来源、Precision
  0–6、上下限、ANSI/ISO、Fit type/Hole class/Shaft class、Datum 标签校验、GT 框/
  Datum 字段、Inspection 行、derived vs explicit。
- 不得用渲染文本作为事实源；公差值、解析结果、显示文本分离。
- 检验校验：缺失引用与值不匹配是两种错误；值不匹配需要实际测量值对 nominal +
  tolerance。测量不可用时，表可显示 nominal/tolerance 行，但不得宣称校验通过；
  能力标 partial/blocked。

### 5.4 默认公差库版本化

- Onshape 模型 = 文件夹 Library/Standard/Type + 文档内 Variable Studio +
  Constant/Precision/Range + Up to/Over + 显式 Update；是文档资产。
- 必须决定：已有 Inspection 行是快照解析后的公差，还是保持活库引用？语料未完全
  解决；这是 1CB-D3/D5/D9 的契约决策。
- 库更新不得静默改变已存在行；若选择活引用，必须显式定义更新语义与审计。

### 5.5 材料赋值与材料库资产

- 材料赋值方向（Owner-approved 2026-11-30）：先 body/part 级，后 face/feature/
  sketch 级；保存材料快照（名称、密度、力学属性、来源库/版本），使库更新不追溯
  旧赋值（与文档行为一致）。若选择活引用，必须显式实现同样的“不追溯”语义。
- 材料库是文档资产，有 CSV 导入/导出与显式 Update；不是 Render Studio 场景。
  C4 当前没有 material-library tab kind，需要在“非 tab 文档资产”与“C4 扩展”之间
  决策；本文不改 C4。
- 官方材料目录的参考数据复用未获授权；默认自建 fixture 库，不整库照抄。

### 5.6 外观记录

- 记录 = target kind + target ID + color + opacity + 可选 tessellation。
  Part 级用 bodyKey；Face 级需要 C3；Feature/Sketch 级需要各自 ID；Curve 级属于
  1C-S 曲线身份。
- 外观是显示元数据，不得写进几何流或作为模型事实；tessellation 不得影响质量/
  几何 oracle。

### 5.7 表格 = 投影

- 表格投影方向（Owner-approved 2026-11-30）：Variable 表是 `variables` 的编辑面，
  必须走 `updateVariables`；Hole/Inspection 表是特征/标注的只读投影；
  Custom/Routing 表是 FeatureScript/Routing Curve 的投影，不在 1C-B。
- 表内容、列顺序、隐藏列、CSV 必须有单一来源；不得复制模型状态；不得制造第二套
  变量/孔/公差事实源。

### 5.8 Configurations 与序列化

- Configurations AML-0；逐配置公差/颜色/材料必须拒绝或省略，不得静默默认。
- 新元素/元数据需要 BIS/schema 版本、旧 fixture、冷重开、undo/redo、push/ack、
  回滚；未知 schema/版本/引用 fail-closed；不批量重写。
- 1C-B 对象不应变成 FeatureType；若提出新特征，先停并走 C2/ARB。

### 5.9 对 C1–C4/D11/D20 的依赖（不改变它们）

| 决策域 | 1C-B 问题 | 需要的结果 | 未决影响 |
|---|---|---|---|
| C1 manifest/paramsVersion | 公差元数据是否入 feature/sketch params？版本/manifest 如何表达？ | C1/ARB 决策 | 公差/特征参数阻塞 |
| C2 端口/多输出 | 1C-B 对象不应是 FeatureType/端口；若例外需 C2 | 书面确认 | 防止范围蔓延 |
| C3 拓扑 | face 引用（MBD 必需）、edge/vertex 不支持；曲线引用属 1C-S | C3 face 决策 | MBD/检验阻塞 |
| C4 typed tabs | Variable Studio/文档资产/材料库 tab kind；默认公差库文件夹 | C4/资产决策 | 库/表阻塞 |
| D11 DAG | 1C-B 元数据不需要 DAG；不要扩范围 | 书面确认 | 防止错误依赖 |
| D20 undo/cache | 材料/外观/标注/库写入的 undo/redo/push/冷重开 | D20 切片 | 验收阻塞 |
| D17/D17-3 | 草图尺寸稳定 ID/区域身份 | ARB/AIRR 决策 | MBD/公差阻塞 |

---

## 6. 分阶段计划（Phase 1 候选顺序；现在不执行）

### 6.1 首切片：材料 + 零件级外观（Owner-approved direction；Wave B1）

**为什么先做这个**：

- 纯元数据，不依赖 C3 面引用、D17 尺寸 ID、D17-3 区域签名、configurations。
- 复用现有只读精确 body 体积，建立 `mass = density × exact volume` 的真实 oracle，
  用户可见，不需要新 kernel op。
- 先建立版本化库资产模式（CSV、8 字段、显式 Update、不追溯、版本），后续默认
  公差库复用。
- 负例清晰：未赋材料质量 0、更新不追溯、非法 CSV、面级不支持；不触碰 Drawing/
  PDM/Render 声明。

**首切片范围**：

1. 材料库资产：CSV 导入/导出、UTF-8 `Category,Name,Density`、8 自定义字段、显式
   Update、版本；首版用自建小 fixture 库，不复制 Onshape 目录。
2. body/part 级材料赋值（先单 body 零件）；未赋材料质量 0；质量由精确体积 × 密度
   推导；单位换算有文档与测试。
3. Part 级外观：颜色、透明度持久化；8 色循环；不做 face/feature/sketch/curve。
4. 只读质量显示（volume、mass、density 来源），明确 “未赋材料=质量 0”；不做
   惯量/面级页。
5. 材料/外观赋值的 undo/redo/push/冷重开；失败零变更。

**首切片明确不做**：face/feature/sketch/curve 外观；tessellation 档位；面级/
多材料质量；逐配置材料/颜色；公差/PMI/检验；表格；Custom/Routing；Drawing/MBD；
STEP；Render Studio。

### 6.2 后续波次

| 波次 | 内容 | 进入条件 |
|---|---|---|
| **B2** | 默认公差库 + 特征参数公差；Variable/Hole 表投影（若 1B 未交付） | B1 验收；公差库资产决策；C1 params/version；1B 表格归属 |
| **B3** | 草图尺寸公差；Datum/GT/Weld 标注；Inspection 表投影；实际值校验 | D17 稳定尺寸 ID；C3 面引用；测量许可/API gate；表格投影契约；oracle |
| **B4** | Face/Feature/Sketch/Curve 外观；逐配置分支；Custom/Routing 表决策；MBD/Drawing 集成（Phase 2+） | C3/1C-S 身份；configurations；Custom/Routing 决策；Drawing/PDM 阶段；法务/owner 宣称 |
| **Out** | STEP/IGES/InterOp/healing MBD 导出；Render Studio PBR；FeatureScript Custom Tables；Drawing 表格；PDM/Release/BOM | 非 Phase 1；需许可或 owner 决策 |

### 6.3 前置条件与 gate

- Phase 0.5 Exit Gate；1C-B 范围修正与 owner 批准；1C-B lead 任命。
- C3 face 引用决策与 Spike；D17 stable constraint/dimension ID；D17-3 未冻结，
  不作 identity 宣称。
- C4 Variable Studio/资产决策；材料/公差库资产模型。
- D20 undo/cache/persistence 切片，覆盖元数据写入。
- 测量/tessellation 的法务/kernel 分类；InterOp/STEP 明确排除。
- WS4 oracle/账本 v2 行与负例。

### 6.4 Phase 1 vs Phase 2 边界

1C-B 是 Part Studio MBD **数据与工具**，不是 Drawing、MBD 发布、PDM、Release、
BOM 或 PLM。D1 已排除 Drawing/MBD 发布/PDM；不能让 “表格” 拉入 Drawing 表或
BOM，也不能让 “MBD” 拉入 STEP 导出或发布流程。Phase 2 可以消费 1C-B 数据做图纸，
但必须复用同一身份/标注模型，不能另建图纸专用事实源。

---

## 7. Owner / RACI（建议；具体人名 TBD）

| 角色 | RACI | 1C-B 职责 |
|---|---|---|
| 产品 owner | **A** | 范围、优先级、公开措辞、排除清单 |
| 技术负责人 | **A/R** | 1C-B 范围、退出标准、资源、风险接受 |
| 总架构师 | **A/R** | 数据模型、契约、C1–C4 对齐、ARB 材料 |
| 1C-B lead（TBD） | **R** | 规格、探针、证据、排期、法务/内核对接 |
| WS1（身份） | **R/C** | 稳定草图/尺寸/面引用 |
| WS2（特征平台） | **R/A** | 契约/版本/manifest（若公差入 params）、UI 对话框模式 |
| WS3（数据平台） | **R/A** | 库资产、BIS/存储、版本/更新、迁移 |
| WS4（验证/账本） | **R** | 账本 v2、oracle、七维证据、负例 |
| WS5（平台安全） | **C** | 1C-B 触及信任边界时的 ACL/lease/审计 |
| 内核 owner/native | **R/A** | 测量/面分类/tessellation 事实；只做私有探针 |
| 法务/合规 | **A** | ACIS/InterOp/参考数据分类；书面签字 |
| ARB | **A** | ADR/契约批准；无证据不冻结 |
| P2/P3 | **C** | 消费契约；不改 shared/schema |

> 公开文档不写具体人名；1C-B lead 与法务签字人当前 **TBD**（1CB-D12）。

---

## 8. 验收与 oracle 计划

### 8.1 七维验收（逐主题）

| 维度 | 1C-B 验收 | 当前证据 |
|---|---|---|
| ① UI/live | 字段顺序/缺省/禁用态/菜单与 Onshape 一致；无假控件；未验证保持 gated | **Not run**（需 live 对拍） |
| ② 契约 | 版本化 DTO/schema；未知版本/键 fail-closed；若改 params 则 hash/package 对齐 | **Not run** |
| ③ 后端 | 创建/更新/读取/删除/抑制；失败零变更；持久化；库更新 | **Not run** |
| ④ 内核/几何 | 元数据无需内核；测量需精确原生或显式 blocked；质量用精确体积；tessellation 不是几何事实 | **Not run** |
| ⑤ 事务/undo | 材料/外观/标注编辑是用户可见操作组；undo/redo/push；冷重开 | **Not run** |
| ⑥ 测试 | 单元 + 契约 + StandaloneDb + 真栈 e2e；负例；不得 jsdom-only | **Not run** |
| ⑦ 示例/oracle | 至少一个受影响示例 strict 或明确 blocked；独立 oracle | **Not run** |
| 负例 | 缺失/歧义面或尺寸；源删除；非法 CSV；库版本缺失；跨零件测量；不支持配置；FeatureScript 表；tessellation 不可用 | **Not run** |
| 性能 | 可选 p50/p95（库大小/表大小）；无数据不宣称 | **Not run** |

### 8.2 Oracle 细节

- **公差语义**：每个类型的机器可读期望表（nominal、upper、lower、precision、
  fit class、库解析结果）；不得用渲染文本/截图作 oracle。
- **材料质量**：期望 `mass = density × exact body volume`，单位换算有文档；
  未赋材料 mass=0；更新不追溯；多 body 逐 body 结果。体积容差沿用严格口径
  （相对 ≤0.5%；难例 ≤1% 仅可标 approx，不能 strict）
  （`docs/parity/STATUS-DEFINITIONS.md:48,53-60`）。
- **外观状态**：持久化颜色/透明度/tessellation 设置；8 色循环；Alt-through 选择；
  不改变几何/质量；tessellation 不得进入质量 oracle。
- **表格内容**：行必须是源特征/变量/公差的精确投影；顺序稳定；CSV 列精确；
  隐藏/移动列不改数据；无第二事实源。
- **稳定引用**：重开、undo/redo、抑制/删除/重排/源变化；缺失/歧义 fail-closed；
  无最近匹配回退。

### 8.3 测试与回滚

- 测试：单元、契约、StandaloneDb、真栈 e2e；失败路径、旧 fixture、迁移、负例
  矩阵；不得用 jsdom-only 宣称完成。
- 回滚：新对象默认 off/gated；加法式 schema；未知版本 fail-closed；不批量重写；
  旧文档可读；禁用工具/资产不删数据；元数据无需 kernel 回滚。
- 证据边界：公开仓只放脱敏 pass/fail 指针；原始 native 日志/路径留私有。

---

## 9. 风险

| ID | 风险 | 严重度 | 缓解 | Owner |
|---|---|---|---|---|
| R1 | 范围误计/蔓延：“32 主题”拉入 18 曲面/曲线、钣金、Drawing/Render | High | D1/矩阵已修正（2026-11-30）；明确 8 核心；表格归属已决 | 产品 owner+技术负责人 |
| R2 | 无稳定面/尺寸身份；C3/D17 未解；D17-3 未冻结 | High | MBD/公差 gate 在 C3/D17；fail-closed；无最近匹配 | WS1+WS2+ARB |
| R3 | 无 PMI/公差/材料/外观数据模型或持久化 | High | 混合数据模型 ADR；版本化契约；旧 fixture | 总架构师+WS3 |
| R4 | 表格变成第二事实源；Custom 依赖被排除的 FeatureScript；Routing 依赖 1C-S | High | 投影契约；Variable 表写现有 variables；Custom 排除；Routing defer | WS2+WS4 |
| R5 | Configurations AML-0，而 Onshape 文档有逐配置分支 | High | defer/fail-closed；不静默默认 | WS2+WS3 |
| R6 | 测量/tessellation 许可或内核未知；STEP 排除 | High | 逐 op 法务/kernel gate；blocked vs planned；不虚假宣称 | 法务+内核 owner |
| R7 | 虚假 MBD/Drawing/STEP/parity 宣称 | High | 七维证据；明确非目标；owner 措辞 | 产品 owner |
| R8 | 库更新/版本语义错误（自动传播 vs 显式 Update） | Medium | 快照 vs 活引用决策；版本/更新测试 | WS3 |
| R9 | 新元数据的迁移/undo/冷重开/push 失败 | High | D20 切片；旧 fixture；回滚设计 | WS2+WS3 |
| R10 | owner/团队/资源 TBD；共享表格 UI 扩张 | Medium/High | 任命 lead；8 核心范围；与 1B 拆分表格 | 技术负责人 |

---

## 10. 待决事项（1CB-D1 计数/归属与 Phase A/B 方向已决；其余待登记）

| ID | 决策 | Owner | 需要时点 | 阻塞 |
|---|---|---|---|---|
| **1CB-D1（已决 2026-11-30）** | 范围：1C-B 核心 8 主题；表格拆分 Variable/Hole→1B、Custom→排除、Routing→1C-S；修正 32 主题标签；Drawing/Render/FeatureScript 排除（Owner-approved） | 产品 owner + 技术负责人 | 已决 | 全部 |
| **1CB-D2（方向已决 2026-11-30）** | 首切片与跨轨顺序：材料/外观先行 vs 等 1C-S | 产品 owner + 技术负责人 | W5 | Wave B1 |
| **1CB-D3（方向已决 2026-11-30）** | PMI/公差数据模型与事实源（params vs 独立标注元素；建议混合） | 总架构师 + WS2/WS3 | W6 | MBD/公差 |
| **1CB-D4** | 稳定面/尺寸引用；C3 face、D17 stableId；vertex 不支持；本文不改 C3 | WS1 + WS2 + ARB | W6 | MBD/检验 |
| **1CB-D5（方向已决 2026-11-30）** | 材料库资产 + 质量属性契约（密度/质量/单位；快照 vs 引用） | WS3 + WS2 | W6 | 材料 |
| **1CB-D6（方向已决 2026-11-30）** | 外观模型/持久化与 Render Studio 边界（part 级先行；面/特征/草图/曲线后续；tessellation Gate） | WS2 + WS3 + 产品 owner | W6 | 外观 |
| **1CB-D7（方向已决 2026-11-30）** | 表格投影契约：Variable/Hole/Inspection 行、CSV 列、隐藏列；无第二事实源 | WS2 + WS4 | W6 | 表格 |
| **1CB-D8（方向已决 2026-11-30）** | Configurations 交互与 fail-closed 政策；configurations 存在前 defer 逐配置分支 | WS2 + WS3 | W6 | 配置分支 |
| **1CB-D9（方向已决 2026-11-30）** | Oracle/七维验收：公差语义、质量、外观状态、表格内容、稳定引用 | WS4 + 1C-B lead | W6 | 波次退出 |
| **1CB-D10** | 内核/许可边界：测量/面分类/tessellation；InterOp/STEP 排除；法务签字 | 法务 + 内核 owner | W5–W6 | 检验/MBD |
| **1CB-D11** | 序列化/迁移/回滚；BIS/资产/typed-tab 影响；旧 fixture | WS3 + ARB | W7 | 实现 |
| **1CB-D12（宣称方向已决 2026-11-30；lead/法务待定）** | 1C-B lead/团队/RACI 与公开宣称/排除措辞 | 技术负责人 + 产品 owner | W5 | 全部 |

> 编号为本文建议，尚未登记到正式决策册/ARB 包；正式编号以登记结果为准。

---

## 11. 回滚与不宣称

- **回滚**：本文为纯文档，无运行代码；删除/替换本文不影响产品。未来实现必须
  保持“禁用工具/资产即回滚、保留旧数据、不批量迁移”的原则。
- **不宣称**：
  - 不宣称 1C-B 已开工、已实现或已验收；所有七维证据为 Not run。
  - 不宣称 MBD/PMI/公差/检验/材料/外观/表格已可用。
  - 不宣称材料质量 = 现有体积；不宣称 tessellation 可作几何/质量依据。
  - 不宣称 STEP/InterOp/healing/Drawing/PDM 能力。
  - 不把本文当作 ADR/实现/ARB 批准；1CB-D1 计数/归属与 Phase A/B 方向
    （D2/D3/D5/D6/D7/D8/D9/D12 宣称）已获 Owner 批准，1CB-D4/D10/D11 与
    D12 lead/法务仍待决。
  - 不勾 G0/G1/G2/G3 或 Phase 0.5 Exit Gate。

---

## 12. 公开证据与未知项

### 12.1 主要公开依据

| 依据 | 用途 |
|---|---|
| `docs/architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md:112-113,121-133,143` | 1C 纳入/只规划；1B 表格重叠；Drawing/PDM 排除 |
| `docs/architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md:42-43,58-66` | 1C-B 交付与“不实现” |
| `docs/architecture/PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md` | 同批规划格式/决策编号风格 |
| `docs/research/onshape-help-analysis/sections/ps-advanced-mbd.md:1-8,25-58,74-98,198-250` | 32 主题组构成；MBD/公差/检验/材料/外观/表格语义 |
| `docs/research/onshape-help-analysis/01-PRODUCT-SURFACE.md:85-92` | MBD/材料/外观/表格摘要 |
| `docs/research/onshape-help-analysis/02-CAPABILITY-GAP.md:49,64-68` | 32 主题组/缺失行 |
| `docs/research/onshape-help-analysis/03-DOC-DERIVED-REQUIREMENTS.md:229-235,259` | 规格顺序；MBD/材料/表格在曲线曲面之后 |
| `docs/research/onshape-help-analysis/sections/drawings.md:73-78,232,274` | Drawing 表格/MBD/检验另属；10 类绘图公差 |
| `docs/architecture/MODELING-CAPABILITY-MATRIX-2026-11-30.md:152,156,206-216` | F-12 32 主题标签原文 + 2026-11-30 计数勘误；configurations AML-0 |
| `docs/parity/capability-ledger.json` | 126 行、`full=0`、`ui.appearance`/`ui.material` gated、无 MBD/表行 |
| `docs/parity/STATUS-DEFINITIONS.md:20-29,48,53-60` | full/partial/gated 定义；strict 体积容差 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:250,449-452,483-490,1140,1196,1536` | 21 FeatureType；`SOLID\|THIN`；MassProperties；VariableDto/updateVariables；getMassProperties |
| `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts:126-131` | material/appearance/render/drawing gated |
| `luban-cad/apps/web/src/modules/part-studio/components/PartStudioDock.tsx:38-52` | 右缘 5 钮；仅 appearances 有真实 tab |
| `docs/parity/KERNEL-BOUNDARIES.md:9-13,39-52` | Modeler+Polyhedra；InterOp/healing/STEP 排除；fail-closed |
| `docs/research/lubancad-architecture-assessment/07-KERNEL-AND-NATIVE.md:22,129-133,152-153` | Tessellation B/无产品档位；TrueForm M0 |
| `docs/architecture/AIRR-2026-12-SKETCH-REGION-IDENTITY.md` | stableId/区域签名提案 |
| `docs/architecture/W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md` | 静默改指/签名碰撞；D17-3 未冻结 |
| `luban-cad/packages/shared/src/opDsl.ts:239-270` | 当前 `topologyRef` 只是 `{nodeId,entityId}` |

### 12.2 Unknown / Not run

| 项 | 状态 | 需确认者 |
|---|---|---|
| 1C-B 的私有 backend 实现 | **Unknown / 未检查** | 私有后端 owner；公开只写脱敏结论 |
| 内核测量/面分类（距离/轴/角/圆角半径/最小最大距离） | **Unknown** | 内核 owner + 法务；逐 op 边界检查 |
| Tessellation 五档能否全部支持 | **Unknown** | iTwin 渲染/native 探针 |
| Onshape MBD/材料/外观/表格对话框字段顺序/默认值 | **Not run** | 未来 live UI 采集 |
| 公差 10 vs 11 类计数 | **语料不一致 / 需 live 确认** | Live Onshape |
| Datum 非法字符行为/7 字符限制 | **语料不一致 / 需 live 确认** | Live Onshape |
| 默认公差库快照 vs 活引用 | **Unknown / 契约决策** | 1CB-D3/D5/D9 |
| 材料目录参考数据许可 | **Unknown** | 法务 |
| C3 face 身份实现 | **提案，未实现** | WS1/WS2 + ARB |
| D17 稳定尺寸 ID / D17-3 区域身份 | **提案；D17-3 未冻结** | WS1 + ARB |
| Configurations | **AML-0 / 占位** | WS2 + WS3 |
| 栈/e2e/ctest/live Onshape | **本轮未运行** | 未来获批工作 |
| 任何 FeatureType/schema/UI/账本变更 | **未做** | 未来获批工作 |

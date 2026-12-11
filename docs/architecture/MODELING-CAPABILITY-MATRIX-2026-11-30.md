# 建模能力与架构成熟度矩阵（2026-11-30）

> 状态：**Assessment / Proposed；不是 Gate、不是冻结、不是完成证据。**
> **2026-11-30 评估快照**（126 行/AML 口径）：当前能力/矩阵以
> [`PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`](./PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md)
> 与 [`docs/parity/CAPABILITY-LEDGER.md`](../parity/CAPABILITY-LEDGER.md) 为准；新矩阵沿用
> 本文 F 家族编号。本文保留为评估输入。
> 证据截止：2026-11-30；能力账本快照为 2026-11-19（overrides 至 2026-11-21）。
> **版本口径（2026-12-06）：本文件主体是 2026-11-30 历史快照；正文中标注“2026-12-06”
> 的补充为当前账本/契约增量（RPC 1.85.0→1.87.0；gated 51→49、blocked-kernel 1→2、
> 新增 blocked-license 1）。**2026-12-07 DOCS-FINAL2 更新：当前源码 RPC 为
> **1.88.0**（ADR-MAP-16 DRAFT）；1.87.0 为 2026-12-06 补充时点。** 未标注日期的
> 计数按历史快照理解，不得与当前值混用。**
> 范围：Onshape 对标下的草图/约束/参数化特征建模，以及完整数据管理流程。
> 来源：Onshape Help 527 主题语料、`docs/parity/` 能力账本、公开契约/前端代码、
> 私有 Hub/后端类别级审计、既有架构评估 03/04/06。
> 边界：公共文档不复制私有源码、密钥、原始 canary 或客户数据；私有事实只做
> 类别级描述。Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 读法与基线

### 0.1 两套“状态”不能混用

| 术语 | 含义 | 当前值 |
|---|---|---|
| 能力账本 `full` | 通过 `STATUS-DEFINITIONS.md` 七维门的用户可见能力 | **0/126** |
| 运行时 UI `full` | 入口可打开、工具已接线（不等于七维完整） | 25 个 key |
| 账本 `gated` | 入口可见但后端未实现 | 49 个 key（当前；2026-11-30 快照为 51） |
| 账本 `blocked-*` | 入口可见但被内核/许可/设计门阻塞 | blocked-kernel 2 / blocked-license 1 / blocked-design 1（当前；2026-11-30 快照为 blocked-kernel 1 / blocked-design 1） |
| 架构成熟度 AML | 本文引入的架构/数据闭环等级（§0.2） | 无家族达到 AML-4 |

> 当前完整分布（2026-12-06）：`partial=73`、`gated=49`、`blocked-kernel=2`、
> `blocked-license=1`、`blocked-design=1`、`full=0`（共 126 行）。

**纪律**：任何“已完成/已实现”的表述必须说明是 UI 入口、账本七维门，还是本文的
AML。不得用运行时 `full` 替代账本 `full`。

### 0.2 架构成熟度等级（AML）

| 等级 | 定义 |
|---|---|
| **AML-0** | 未建模：没有契约、数据模型或实现 |
| **AML-1** | 仅契约/设计：ADR/AIRR/DTO/提案存在，无可执行路径 |
| **AML-2** | 可执行子集：代码可跑通窄切片，但身份/生命周期/数据完整性未闭环 |
| **AML-3** | 闭环子集：稳定身份 + 事务 + undo + 冷重开 + 可复现证据，且已知失败显式 |
| **AML-4** | 家族完整：全部分支/选项/输出/引用/迁移与负例；数据管理闭环 |
| **AML-5** | Onshape 级生产：规模、多用户、ACL、PDM、独立 oracle、无静默缺口 |

AML 是架构评估等级，不替代七维能力账本，也不构成 Gate 证据。

### 0.3 基线规模

| 维度 | 数值 | 说明 |
|---|---:|---|
| Onshape Help 主题 | 527 / 861,649 词 | 2026-11-20 更新，2026-11-22 抓取 |
| Part Studio 主题 | 153 | 其中草图 58、核心特征 40、Feature Tools 合计 81 |
| 草图工具/诊断页 | 55 | 21 创建实体、10 编辑工具、15 手动约束、1 Dimension 工具（9 类尺寸） |
| 数据管理主题 | 68 / 12 家族 | 58 核心 + 7 configurations + 2 linked references + 1 PDM overview |
| 能力账本 | 126 行 | 当前（2026-12-06）：`partial=73`、`gated=49`、`blocked-kernel=2`、`blocked-license=1`、`blocked-design=1`、`full=0`；2026-11-30 快照：`partial=73`、`gated=51`、`blocked-kernel=1`、`blocked-design=1`、`full=0` |
| 账本证据覆盖 | 11/126 | 大多数行仍是“契约存在、组合未审计”的 W0 基线（2026-11-30 快照） |
| 共享接口 | 1.88.0（2026-12-07 当前；1.87.0 为 2026-12-06 补充、1.85.0 为 2026-11-30 快照） | 21 个 `LubanFeatureType`，`opDsl` 21/21（含 `draft`） |
| 求解实体/约束 | 5 种 / 19 种 | 实体：point/line/circle/arc/cubic-Bezier spline；约束见 §1.3 |
| 数据管理账本行 | 0 | 12 个家族全部没有能力账本行 |
| G2 契约 | Proposed | ADR-G2-01..04 未签字；Feature Manifest v0 未冻结；S-G2-01..06 均 Not run |

---

## 1. 草图 / 约束 / 变量 / Profile 家族

### 1.1 家族矩阵

| ID | 家族 | Onshape 基准 | 当前实现/账本 | AML | 关键缺口 | 下一步 |
|---|---|---|---|---|---|---|
| SK-1 | 草图容器、平面、选项 | 1 流程 / 3 平面源 / 3 选项 | 1 个通用 `ui.sketch` `partial` | AML-2 | 平面是快照；选项/平面源/类型未按家族建模 | WS1 + WS4 |
| SK-2 | 创建实体 | 21 个工具 | 5 个实体行，全 `partial` | AML-2 | ellipse/椭圆弧/conic/text/polygon/slot 等 16 类无实体行 | WS1 |
| SK-3 | 约束 | 15 个手动约束 + 自动推断 | 19 个 kind，全 `partial` | AML-2 | 与 Onshape 不是 1:1；normal/curvature/flow 等缺失；自动推断/诊断未成家族 | WS1 |
| SK-4 | 尺寸 | 1 工具 / 9 类尺寸 | 0 个专门行 | AML-2 | 从动/驱动、公差、单位、放置规则未成契约；数值/表达式两条写路径 | WS1 |
| SK-5 | 变量/表达式 | Variable Table / Variable Studio / config vars | `ui.variable` 仍 `gated`（陈旧）；每 PS 变量表 | AML-2 | 无文档级变量、无 units/functions/cross-scope、无 configuration 叠加 | WS1 + WS3 |
| SK-6 | Profile / Region | 闭环、嵌套、imprint、Profile inspector | 0 行；提取已实现 | AML-2 | **region 用面积排序索引，无持久 ID**；下游可静默改指 | WS1（关键） |
| SK-7 | 外部引用 | 同文档 + linked documents | 5 行：bodyEdge/bodyFace/PIERCE `partial`；INTERSECTED `blocked-kernel`；SILHOUETTED `blocked-design` | AML-2 | 仅同文档；无跨文档/版本；sketch→sketch 仍是旧通道 | WS1 + WS3 |
| SK-8 | 编辑工具 | 10 个工具 | 2 个专门行 + 通用入口 | AML-2 | trim/extend/split/offset/fillet/pattern/transform 无逐工具契约 | WS1 |
| SK-9 | 诊断 | 3 页 + Constraint manager/Profile inspector | 0 行；仅为 UI 片段 | AML-1 | 无 DOF/冲突/redundant 的完整诊断家族，无 Profile inspector 契约 | WS1 + WS4 |
| SK-10 | 生命周期/事务 | accept/cancel/restore/tab-switch | 0 行；行为存在 | AML-2 | 原生 undo 与 OpLog undo 分裂；push 清空 undo | WS1 + WS2 |
| SK-11 | 全局 UI 契约 | 选择/数值/对话框/推断 | `ui.selection` `partial` | AML-1 | 数值解析、对话框事务、Shift 抑制、undo 粒度未成为跨工具契约 | WS4 |

### 1.2 创建实体：21 个 Onshape 工具 vs 5 个求解实体

Onshape 创建工具：line、midpoint line、3 种 rectangle、2 种 circle、ellipse、
3 种 arc、elliptical arc、conic、2 种 polygon、spline、Bezier、spline control point、
point、text、slot。

当前求解实体仅：**point、line、circle、arc、cubic-Bezier spline**。

结论：**16 类工具没有一等实体/约束槽位**。这不是 UI 缺口；每新增一类实体都要经过
DTO、normalizer、solver、region、投影/约束、UI 与测试。**AML-2，不可宣称家族完整。**

### 1.3 约束：15 个 Onshape 手动约束 vs 19 个内部 kind

Onshape 手动约束：coincident、concentric、parallel、tangent、horizontal、vertical、
perpendicular、equal、midpoint、normal、pierce、symmetric、fix、curvature、flow。

当前 19 kind：coincident、horizontal、vertical、parallel、perpendicular、equal、
distance、radius、diameter、concentric、angle、length、midpoint、tangent、offset、
fixed、mirror、symmetric、slotWidth。

- 两套集合**不是 1:1**：normal/curvature/flow 缺失或 gated；内部 offset/mirror/
  length/distance 是求解器需要的补充。
- 自动推断、auto-constraint、外部约束、DOF/冲突诊断没有独立能力家族。
- 约束 `refs` 是 solver-shaped 的几何组合表，不是通用 constraint IR；换绳墨不是
  “插一个 solver”，而是重实现同一语义。
- 账本 18/19 约束行无证据；slotWidth 是唯一证据充分的行。**AML-2。**

### 1.4 尺寸与表达式

- Onshape 的 Dimension 工具包含 9 类尺寸族（线性/距离、角度、直径、半径、弧长、
  样条点间距、草图到平面、中心线、水平/垂直/最短变体），并区分驱动/从动、公差、
  表达式、负值规则、过定义自动转从动。
- 当前：length/distance/radius/diameter/angle 有点级实现；无 dimension 家族账本；
  无公差/单位系统；数值编辑走 `updateSketchConstraint`，表达式编辑走整表
  `updateSketch`，**两条写路径**。
- 表达式是计算器语法：`#name`、算术、类型门；无函数、无单位、无跨 scope、
  无 configuration 叠加；写入时物化，读取/冷重建使用物化值。
- **AML-2；数据漂移风险 Medium/High。**

### 1.5 Profile / Region 身份（关键数据完整性）

- region 提取是确定性的（闭环、包含树、孔、面积），但 `SketchDto.regions` 按净面积
  降序排序，下游特征存 `regions: number[]` 索引。
- **没有持久 region ID、没有实体集签名**；草图编辑改变相对面积时，下游 extrude/
  revolve 可能静默消费另一个 region。
- region 外/孔实体通过最近曲线匹配恢复，重合/重叠曲线可能歧义。
- **AML-2；这是全建模数据完整性的最高风险之一。**

### 1.6 外部引用

- bodyEdge S1、PIERCE S2、bodyFace 外环 S3 有真实实现与公共 e2e；fail-closed
  错误码、快照键、删除/抑制/环/跨 scope 守卫存在。
- INTERSECTED：内核有精确切片但未暴露为产品接口，`blocked-kernel`。
- SILHOUETTED：语义未定，`blocked-design`。
- 仅同文档；无 linked document/version/config 引用。sketch→sketch 仍走旧
  `projected` 标记，和 `externalRefs` 表并存。
- **AML-2；方向正确，家族不完整。**

---

## 2. 参数化特征家族

### 2.1 家族矩阵

| ID | 家族 | Onshape 基准 | 当前实现/账本 | AML | 关键缺口 | 下一步 |
|---|---|---|---|---|---|---|
| F-1 | 特征框架/对话框/树 | 2 核心主题 + 全局规则 | 树/对话框/预览有；框架 0 行 | AML-2 | 无 feature history/rollback/pause/状态家族；预览验证是镜像路径 | WS2 |
| F-2 | 基础实体/曲面/薄壁 | 6 工具（Extrude/Revolve/Sweep/Loft/Thicken/Enclose） | 4 个 `partial`；Thicken `blocked-license`（public core/editor/web 已 fail-closed；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open；真栈未跑）；Enclose 无 | AML-2 | 端条件×创建类型×结果操作×第二方向×薄壁×merge scope 未逐分支 | WS2 |
| F-3 | Blend/Draft | 5 工具（Fillet/Face Blend/Chamfer/Draft/Body Draft） | Fillet/Chamfer/Draft `partial`；Face Blend gated；Body Draft 无 | AML-2 | 半径/宽度×距离/圆锥/曲率×非对称/部分/变半径/溢出/平滑角 | WS2 |
| F-4 | 壁/孔/螺纹 | 4 工具（Rib/Shell/Hole/External Thread） | Shell/Hole `partial`；Rib/Thread gated | AML-1/2 | 钻表/螺纹/起始面/Mate 轴/标准孔径缺失 | WS2 |
| F-5 | Pattern/Mirror/Boolean/Split/Transform | 7 工具 | 21 FeatureTypes 中的对应项全 `partial`；Curve Pattern gated | AML-2 | skip/centered/第二方向/多目标/双侧 split/new-body mirror 无端口 | WS2 |
| F-6 | Wrap/Emboss/Decal | 2 工具 | 仅 gated UI | AML-1 | 无 FeatureType/内核暴露 | 后置 |
| F-7 | 直接编辑 | 5 工具（Delete Part/Modify Fillet/Delete Face/Move Face/Replace Face） | Move Face `partial`；Delete Face `blocked-kernel`（public core/editor/web face 路径已 fail-closed；edge-only 删除保留；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open；真栈未跑）；其余 gated | AML-1/2 | 面/边/体直接编辑的数据身份与 reapply fillet 未闭环 | WS2 |
| F-8 | 构造/参考几何 | 3 工具（Plane/Helix/Mate Connector） | cPlane `partial`；MC gated；Helix 无 | AML-1/2 | 任意面/边参考、非世界帧、方向约束缺失 | WS2 |
| F-9 | 参数化数据复用 | 6 工具（Derived/Variable/Query Variable/Composite/Tag/Custom） | 全部 gated/无 | AML-1 | 无 Derived/Query/Composite/Tag FeatureType；无版本引用 | WS2 + WS3 |
| F-10 | 曲面/曲线 | 18 工具（7 曲面 + 11 曲线） | 0 行；`ui.surfaces`/`ui.curves` 各一个 gated key | AML-0 | 整族无契约/无执行器 | 后置（需子系统 ADR） |
| F-11 | 钣金/框架/Flex PCB | 24 文档（22 工具 + 2 库；Owner-approved 2026-11-30 计数修正） | 仅 gated key | AML-0 | 独立子系统，未立项 | 后置 |
| F-12 | MBD/材料/外观/表格 | 1C-B 核心 8 主题 + 3 表格拆分（Owner-approved 2026-11-30；32 为 Help 组混合计数） | 仅 gated key | AML-0/1 | MBD/PMI/公差/表格/材料投影无数据模型 | 后置 |
| F-13 | 选项/端条件 | 3 创建类型 × 4 结果 × 6 端条件 + 第二端/薄壁/merge | 0 行；`feature-depth-matrix` 只覆盖 20 类型 | AML-1 | 账本一行/类型无法表达互斥矩阵 | WS2 + WS4 |
| F-14 | 输出/body/拓扑 | 多输出、消费/保留工具体、merge、双侧 split、pattern 实例、持久面/边/顶点 | 0 行；每特征单输出、每 body 单源、tail-only 删除 | AML-1/2 | 无输出端口表/DAG 调度；多目标输出是终端特例 | WS2（关键） |
| F-15 | 特征状态/重建 | rollback/suppression/dynamic suppress/pause rebuild/Final/失败/重建时间 | 部分 UI gated；无状态家族 | AML-1/2 | 无 feature history/回滚条/暂停重建执行器 | WS2 |
| F-16 | Configurations | configure 参数/抑制/属性/part number/颜色/材料/可见性 | 0；按钮占位；仅保留 `configId` | AML-0 | 无 config set/override/evaluator/cache key | WS2 + WS3 |
| F-17 | Custom Features/FeatureScript | 1 工具 + Studio | gated；明确排除 | AML-0 | 不在当前范围 | 保持 excluded |

### 2.2 21 个 FeatureType 的成熟度

所有 21 行账本状态均为 `partial`；UI 入口不等于七维完整。

| FeatureType | UI | AML | 主要缺口 |
|---|---|---|---|
| extrude | 有 | AML-2 | 全端条件/第二方向/薄壁/多区域 NEW/up-to-part |
| booleanAdd / booleanSubtract | 有 | AML-2 | 多区域/scope/intersect/薄壁组合 |
| fillet | 有 | AML-2 | full-round、变半径、非对称、face blend、溢出、内核边界 |
| chamfer | 有 | AML-2 | mode 0/4、面/边混合、逐边 UI、partner coedge |
| shell | 有 | AML-2 | closed hollow、逐面厚度、0 距离边界 |
| revolve | 有 | AML-2 | thin/surface、intersect 全形态、任意轴 UI、区域完整 |
| loft | 有 | AML-2 | guides、端条件、thin/surface、编辑/重算、全区域 |
| sweep | 有 | AML-2 | 曲线路径/guides/twist/scale/lock、多 profile、曲面 |
| mirror | 有 | AML-2 | 面/基准轴、new-body port、源链 status、完整编辑 |
| pattern | 有 | AML-2 | skip、curve pattern、任意轴、count 表达式 |
| featurePattern / featureMirror | 有（插入受限） | AML-2 | 树插入、源编辑、skip、源引用缺少显式依赖边 |
| booleanBodies | 有 | AML-2 | 多 target 全过程、结构可编辑、offset/reFillet、预览/回滚 |
| hole | 有 | AML-2 | thread/钻表、up-to-surface/vertex、start plane、MC 轴、标准孔径 |
| cPlane | 有 | AML-2 | 任意面/边参考、非世界帧编辑、表达式、方向约束 |
| faceExtrude | **无专门入口** | AML-2 | UI、面集/offset/draft 全形态、多区域 |
| transform | 有 | AML-2 | 7 模式、任意轴/基点、组件编辑、剪切 |
| splitPart | 有 | AML-2 | 双侧、面驱动、keep tools、trim boundary、任意平面 |
| moveFace | 有 | AML-2 | 旋转/替换面、reapply fillet、逐面 UI、deleteFace 边界 |
| draft | 有 | AML-2 | 其他拔模模式、跨 body 中性面、独立 neutral face UX、示例 |

> **2026-12-06 N3 状态补充 / 2026-12-07 N7-FIX3 更新**：Thicken/DeleteFaces 的
> public core/editor/web 入口已按 ADR-MAP-10 fail-closed（Thicken=
> `blocked-license`；DeleteFaces face=`blocked-kernel`；edge-only 删除保留）。
> native 运行时握手已实现（X-07 退出项），N7-FIX3 已把剩余 public core 非 op
> BRep 入口（snap/containment/export/part graphics/generateElementMeshes/
> simplifyElementGeometry/native tile generation/`ElementGraphics.ts` helper）前置
> 同一握手；但 **X-07 例外仍 open**：进程内 `_nativeDb` 旁路、N3C 未知数值 op、
> N3D 请求快照负例、三个非 op 入口真栈、发布产物、托管 native CI 未做，N9C 仅
> N3B narrow PASS（G3 已完成 N3C 握手正向/缺失与 N3E editor IPC 门真栈 PASS）；
> native ctest 已跑定向、完整真栈未跑；**S-11 未关闭，Gate/Stage 不变**。X-29
> 已由 N8 关闭。详见 `PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`。

### 2.3 缺失的特征族

| 家族 | 现状 | 判定 |
|---|---|---|
| 曲面（Boundary/Fill/Ruled/Offset/Mutual Trim/Enclose/Face Blend/Modify Fillet） | 无 FeatureType；UI gated | 子系统 + 内核暴露，不是加一行账本 |
| 钣金 / 框架 / Flex PCB | gated；明确排除 | 独立轨道 |
| 曲线（Projected/3D Fit/Bridge/Composite/Trim/Isocurve/Offset） | gated；只有草图投影 | 无曲线特征族 |
| MBD/PMI/GD&T/Inspection | 无 | 独立产品/子系统 |
| Thread/Helix | gated | 独立几何/ADR |
| Wrap/Emboss | gated；内核未暴露 | 需内核接线 |
| Decal | gated；非几何 | 外观子系统 |
| Derived | gated | 无 Derived FeatureType/版本引用消费 |
| Variable Studio / Query Variable / Composite / Tag | 只有变量表/表达式 | 无完整家族 |
| Custom Features/FeatureScript | 排除 | 明确 out-of-scope |

---

## 3. 数据管理家族（Onshape 68 主题 / 12 家族）

> 能力账本对数据管理 **0 行**；以下 AML 基于代码/文档/隔离证据，不是账本状态。

| ID | 家族 | 主题数 | 当前实现 | AML | 关键缺口 |
|---|---|---:|---|---|---|
| DM-1 | Document / typed tabs / document center | 28 | iModel 文档 + Part Studio scope；Part Studio 页签 | AML-2 | 无 `LubanTab`/`listTabs`/`TabDirectory`/`WorkspaceModule`；无文件夹/标签/回收站/高级搜索 |
| DM-2 | Version / Named Version / checkpoint | 7（版本/历史主题） | changeset + NV + checkpoint 控制面/worker + 只读版本打开 | AML-3（窄切片） | checkpoint 生成默认 OFF、无 GC/scrubber、无 200/1000 基线；NV 计数/事件疑似未维护 |
| DM-3 | Workspace / branch / merge / restore / compare / protections | 5 | 线性 changeset；compare 仅 ledger 范围；restore 仅 dry-run | AML-1 | 无 branch 对象/版本图/merge/可执行 restore/content diff/protection |
| DM-4 | References / linked documents / Where Used | 3 | version-ref 表存在但 flag OFF、无消费者；草图仅同文档 | AML-1 | 无 Reference Manager/Where Used/引用索引/跨文档版本 pin |
| DM-5 | Configurations | 7 | 按钮占位；`configId` 仅保留 | AML-0 | 无 config set/inputs/overrides/可见性/缓存键/迁移 |
| DM-6 | Sharing / permissions / ownership | 8 | Hub 解析器判 groups/shares/deny/expiry；B 文档 Read/Manage | AML-2 | MS B3 默认 OFF；无 link/public/teams/guest/folder inheritance/ownership transfer |
| DM-7 | Comments / tasks / Follow / View Only | 8 | 图标占位；无后端 | AML-0 | 整个协作语义缺失 |
| DM-8 | Metadata / properties / revision / part number / state | — | 仅重命名 | AML-0 | 无属性/修订/part number/状态服务 |
| DM-9 | Release Management | 9 | 无 PDM release 服务 | AML-0 | Candidate/Approval/Revision/PN/Obsolete/Watermark/配置发布全缺；与部署 release 术语混淆 |
| DM-10 | Publications | 1 | 无 | AML-0 | 无只读发布/共享语义 |
| DM-11 | Import / export | 6 | GLTF 导出、DXF 草图导入 | AML-0/1 | 无 STEP/IGES/Parasolid/DWG/DWT/模型导入；许可未决 |
| DM-12 | PLM / Arena | 6 | 无 | AML-0 | 无 BOM/Where Used/Arena 映射/同步/审批回传 |

### 3.1 数据管理横切断面

| ID | 断面 | 当前 | AML | 缺口 |
|---|---|---|---|---|
| DM-X1 | 端到端权限/归因/审计 | Hub 解析器增强；MS B3 默认 OFF；共享 key 旁路；归因默认 OFF；B7 非 WORM、覆盖有洞 | AML-2 | 每个入口的 PEP；真实用户归因；共享 key 退役；WORM/保留 |
| DM-X2 | 冷开/checkpoint 生命周期/规模 | checkpoint worker 真实；生成 OFF；无 GC/scrubber；无 200/1000 p50/p95 | AML-2/3 | 保留策略、GC、规模基线、读路径无写、pull 缓存失效 |
| DM-X3 | 持久化 pending/outbox | 20s autosave；客户端内存重试；无服务端 outbox | AML-1 | reload 丢窗口；无 ack/幂等/对账 |
| DM-X4 | 租户/多实例 | `tenantId` NULL 占位；单 MS；C5 设计-only；C7 默认 OFF | AML-1 | 多租户/RLS/外部 lease/fencing/HA |
| DM-X5 | 存储/灾备 | 对象存储适配、短时 SAS、备份基线；无版本化/PITR/异地 | AML-2 | 生产对象版本化、PITR、DR 演练 |

**完整家族：0/12；部分：4（DM-1/2/6、DXF 导入）；缺失：8。**

---

## 4. 建模平台横切契约

| ID | 契约/机制 | 当前实现 | AML | 缺口 | 依赖 |
|---|---|---|---|---|---|
| C-1 | Feature Manifest / 单一来源 | ADR-G2-01 + v0 Proposed；21/21 类型靠手写注册点 | AML-1 | 无机器 manifest/生成器/hash/握手；package 1.0.0 vs interface 1.88.0（2026-12-07 当前；1.87.0 为 2026-12-06 补充、1.85.0 为 2026-11-30 快照） | WS2/WS4 |
| C-2 | paramsVersion / 迁移 | sketch/feature params 无版本；变量表仅 `version:1`；未知字段可能被 strip/持久 | AML-0/1 | 版本字段、严格 schema、旧 fixture、迁移/回滚 | WS2 |
| C-3 | inputs/outputs/ports | `FeatureTreeEntry` 无 ports；单输出；下游用 feature id | AML-0/1 | port ID/cardinality、legacy `main` 合成、下游 port 引用 | WS2 |
| C-4 | 特征图/执行器 | `FeatureDrives` 有边与脏闭包，但执行按 `orderKey`（当前不是 history-ordered）；单源/单输出/tail-only | AML-1/2 | history-ordered evaluator、任意插入/删除、rollback、多输出；DAG 仅依赖校验/失效（D-03 A，2026-12-06） | WS2 |
| C-5 | TopologyRef/SelectionRef | 内核面/边 ID 在测试的 split/rebuild 稳定；部分 face ref 无 body/workspace；无 vertex/validity | AML-1/2 | 类型化身份、跨 body/workspace/occurrence、unsupported 语义 | WS2 |
| C-6 | 选择/批量 pick | ownerBodyKey + topologyId；无文档/工作区/occurrence | AML-1/2 | SelectionDomain、批量预算、歧义 fail-closed | WS2/WS4 |
| C-7 | 特征状态/历史 | 树/抑制/部分预览；无 feature history/rollback bar/pause executor | AML-1/2 | 可编辑历史、重建状态、Final/rollback 语义 | WS2 |
| C-8 | 预览/验证 | preview 与 commit 镜像验证；冷缓存 preview 可 `ensureWarm` 写几何 | AML-1/2 | 单一 validate/plan；preview 零副作用契约 | WS2 |
| C-9 | 缓存/重算 | 进程内按 dbKey；pull/native undo 无显式失效；变量全量 rebuild | AML-1/2 | revisioned cache、失效钩子、增量重算 | WS2/WS3 |
| C-10 | Undo/所有权 | 原生 tx + OpLog 部分 op；20s push 清空；作者过滤存在但默认/覆盖不完整 | AML-1/2 | 单一 undo 语义、操作组、per-user/session、push 兼容 | WS2/WS3 |
| C-11 | 审计/幂等/幂等键 | 无 opId/baseChangeset/idempotency/output receipt | AML-1 | Agent/重试幂等、输出 provenance | WS2 |
| C-12 | 诊断/警告 | 树有 warning filter 但无生产者；失败主要 status=1 | AML-1 | 结构化 warning/error、DOF/冲突/修复建议 | WS1/WS2 |
| C-13 | 性能/规模 | 无 200/1000 cold-open p50/p95；大草图同步 native | AML-0/1 | 基准、增量、worker/队列 | WS2/WS3 |
| C-14 | 证据/oracle/ledger | 126 行、11 行证据、0 full；缺 dimension/expression/variable/profile/DM family | AML-1/2 | 家族级矩阵、证据覆盖、Onshape corpus 映射 | WS4 |

---

## 5. 覆盖结论与口径

### 5.1 覆盖事实

| 领域 | Onshape 基准 | 当前覆盖 | 结论 |
|---|---|---|---|
| 草图创建实体 | 21 工具 | 5 求解实体 | 约 1/4，家族不完整 |
| 草图约束 | 15 手动 + 自动推断 | 19 kind（非 1:1） | 子集 + 内部补充，缺 normal/curvature/flow/自动推断 |
| 尺寸 | 9 类尺寸族 | 0 账本行，点级实现 | 未成家族 |
| 草图编辑工具 | 10 | 2 专门行 + 通用 | 约 1/5 |
| 核心特征 | 38 工具 | 21 FeatureType；17 映射 | 约 45% 映射；18 gated-only、3 无入口；全 partial |
| 全部 Feature Tools | 81 主题 | 21 FeatureType | 曲面/钣金/框架/曲线/MBD 等大块缺失 |
| 数据管理 | 68 主题 / 12 家族 | 0 账本行；1 个 AML-3 窄切片 | 0/12 完整；4 部分、8 缺失 |

### 5.2 不能宣称

- 不得宣称“Onshape 全量建模能力”“全部草图/约束/特征已完成”。
- 不得用运行时 25 个 `full` key 宣称能力完成；账本 `full=0`。
- 不得宣称“完整数据管理流程”；branch/merge/restore/config/reference/release/PDM 缺失。
- 不得把 gated 入口当作 planned 能力；gated 只是诚实禁用。
- 不得把“部署 release”与 Onshape “PDM Release Management”混为一谈。

### 5.3 应该怎么说

- “Part Studio 子集，单写管道可运行；七维 `full=0`；多数家族 partial/AML-2。”
- “数据管理已有 changeset/checkpoint/NV/只读版本打开的窄闭环；版本图/分支/配置/引用/PDM 未实现。”
- “架构可扩展，但身份、执行器、契约版本化、数据管理平台需要先补。”

---

## 6. 证据与限制

- 能力账本生成于 2026-11-19，未覆盖 2026-11-23..30 的 checkpoint/NV/UI/数据管理代码；
  本矩阵用代码/文档审计补充，但仍以“证据等级”标注。
- Onshape Help 主题数是**文档数**，不是实现数；一个主题可含多个模式/选项。
- 私有 Hub/后端仅做类别级审计；未运行新 canary，未读取/复制原始证据。
- 所有 AML 是评估判断；升级到 AML-3/4 必须有可复现测试/隔离证据，不能靠文档。

> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。本矩阵不是 Gate 证据。

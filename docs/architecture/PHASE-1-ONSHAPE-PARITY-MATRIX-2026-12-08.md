# Phase 1 Onshape 一致性矩阵与范围决策（2026-12-08）

> 状态：**Owner 已选 D-P1-01 选项 A（2026-12-08）；1:1 Onshape 为规范源；FreeCAD 仅为实现参考。**
> 本文件仍是规划/验收工具，不是 Gate、不是冻结、不是实现授权；Gate/Stage 不变。
> 用途：把“第一阶段完成 Onshape 全部草图、约束、特征功能，包括全部 UI”从口号变成
> 可逐行验收的矩阵；明确结构层是否属于 Phase 1；明确 FreeCAD 只回答“怎么做”，
> 不回答“做成什么样”。
> 基线：`stage0b-gate-only-20261202` / HEAD `9cef2fd90b`（2026-12-08）；
> FreeCAD 参考基线 `weekly-2026.12.02` / HEAD `666ed18112`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
> 本文件不替代 AIRR/ADR；任何实现仍须按 `docs/DEVELOPMENT-RULES.md` 与 AIRR/ADR 流程。

---

## 0. 决策记录（建议）

### D-P1-01 “全部”的可验收定义

“全部草图/约束/特征 + 全部 UI”不按“工具入口数量”或“对话框是否存在”判定，而按本矩阵
每一行的 **七维验收 + 证据等级** 判定。任何一个 Onshape 家族/参数分支/UI 交互缺证据，
该行不得标 `F`（full）。

**“Phase 1 完成”的定义（Owner 2026-12-08 已选 A；B 保留为备选记录）：**

| 选项 | 范围 | 结论/代价 |
|---|---|---|
| **A（Owner 已选，2026-12-08）两环定义** | **P1-A 核心环**：全部草图实体/约束/尺寸/编辑/诊断 + 核心实体特征（F-1..F-5、F-7、F-8、F-13..F-15）+ 完整 UI 框架；**P1-B 全量环**：曲面/曲线、钣金/框架/Flex PCB、MBD/材料/表格、Derived/Composite/Query、Configurations、Wrap/Emboss/Decal、External Thread 等 1C/配置家族。两环都属于 Phase 1，但独立门禁：P1-A 通过前 P1-B 不得产品化；P1-B 的内核/许可/数据 ADR 未过不得开工。 | 满足“全部 Part Studio 功能”的字面目标，同时不把 1C 的 kernel/license 风险混入核心环；时间/团队需按两环排。 |
| **B（字面全量单环）** | 矩阵中所有标 P1A/P1B 的行都必须在 Phase 1 内达到 `F`；P2 仍为装配/工程图/PDM/FeatureScript 等 Part Studio 之外的能力。 | 需要重估工期、团队、内核/许可/法务；FreeCAD 参考不能覆盖 1C/配置/派生；Phase 1 退出点显著后移。 |

> **Owner 决定（2026-12-08）**：选 A（两环 Phase 1），并明确：
> **所有功能和 UI 交互必须对照 Onshape 1:1 实现；FreeCAD 只是当前平台阶段的重要
> 实现参考，不是规范源。** 若未来改选 B，只需把表中 P1B 全部提升为 P1A，并把
> §7 的退出条件扩展到全部 P1B 行；**不得**在 P1B 未完成时宣称“全部完成”。

### D-P1-02 结构层属于 Phase 1

以下结构能力是 P1-A 的退出条件，不是“以后架构波次”：

1. **身份**：stableId / RegionRef / TopologyRef；0 silent retarget。
2. **执行器**：ports/多输出/history-ordered evaluator；任意 insert/delete/reorder、
   rollback cursor、suppression 级联；preview=commit plan。
3. **求解器**：solver-neutral IR + worker + conformance + 失败零写 + 许可隔离。
4. **草图域**：v2 全实体/约束/尺寸/诊断契约；图元/约束/尺寸家族与 Onshape 对齐。
5. **特征平台**：manifest/paramsVersion/ports/迁移；21+ FeatureType 与 1C 家族登记。
6. **数据最小集**：typed tabs/version refs/config 身份；否则配置/派生/复合无法建。
7. **UI**：Onshape live 作为唯一 UI oracle；草图诊断/特征树操作/对话框全选项。
8. **证据/规模**：真栈 e2e、live oracle、200/1000 特征与大草图基准。

**理由**：如果 Phase 1 只追功能/UI 数量而不做上述结构，交付物会是“FreeCAD 式宽功能
原型”——单用户式、单输出、无端口/配置、身份/undo 脆弱；后续会被数据固化，返工面
比现在更大。项目路线评估已明确警告该路径。

### D-P1-03 FreeCAD 的参考边界

- **A 类：算法参考**（可直接借鉴公式/数据/流程，但不复制代码/架构）：planegcs 约束
  误差/gradient、tag 分组、QR 诊断、删除-重解；Sketch 几何/约束翻译矩阵；PartDesign
  各特征的 OCCT 调用矩阵（只借算法意图）。
- **B 类：交互/工程模式参考**（借工作流，不借实现）：Sketch Task 三面板、Tip 回滚、
  插入/删除/重排/抑制、booked 事务 + 对话框 abort、迁移钩子、ElementMap 缺失显式化。
- **C 类：需改造的架构模式**：BaseFeature 链、Group 持久顺序、treeRank 分离；可先落地
  单输出语义，再接 ports/history。
- **D 类：不适用**：GeoId+PointPos 约束引用、单 Tip/单输出、同步全量求解、Qt/Coin +
  Python 命令 UI、文件路径外部链接、OCCT 特定分支直接移植。
- **许可**：planegcs 为 LGPL-2.1-or-later；任何代码/派生使用需法务确认。研究 B 的
  算法清单只作参考，不构成复制授权。
- **规范源优先级（Owner 2026-12-08）**：Onshape live > Onshape Help/语料 > Onshape
  示例/导出 > FreeCAD（实现参考）> 内部惯例。若 FreeCAD 与 Onshape 行为/默认/UI
  冲突，**以 Onshape 为准**；FreeCAD 的差异是缺陷，不是设计依据。FreeCAD 只回答
  “如何在当前平台实现”，不回答“应该实现成什么样”。

### D-P1-04 状态诚实

- `F`（full）只在七维证据齐全时使用；`S`（closed slice default off）不叫完成；
  `U`（product enabled）不自动等于 `F`；`gated` 入口不是 planned/full。
- 本矩阵是规划工具，不改变 Gate/Stage；所有实现仍须 AIRR/ADR、Owner/ARB 与真栈证据。

### D-P1-05 Onshape 1:1 规范（Owner 2026-12-08）

- **功能 1:1**：工具/入口/选项/分支/默认值/禁用态/错误恢复必须与 Onshape live 一致；
  Onshape Help 只作补充，live 冲突时以 live 为准。
- **UI 交互 1:1**：入口位置/图标/文案/字段顺序/默认值/单选复选/菜单/上下文菜单/
  选择过滤器/预览/拖拽/HITL/快捷键/撤销粒度/树操作/状态提示均需逐项对齐。
- **数据 1:1**：特征类型/顺序/参数/抑制/回滚/配置/命名/持久化语义与 Onshape 对齐；
  不能以“FreeCAD 也这样”作为例外。
- **证据 1:1**：UI/交互行必须 E3（Onshape live/DOM/截图/行为）；功能行必须有
  Onshape 行为 oracle 或 Onshape 示例质量属性；FreeCAD 行为不计入验收。
- **例外**：仅当 Onshape live 无法采集（授权/限流/平台限制）时，才允许以 Help/
  示例/书面规格替代，并登记 `blocked-evidence`；不得用 FreeCAD 默认值补洞。

---

## 1. 口径与图例

### 1.1 状态码

| 码 | 含义 |
|---|---|
| `M` | Missing：无契约/无实现 |
| `C` | Contract only：契约/设计存在，无执行路径 |
| `P` | Partial：真实实现，但七维/家族/分支不完整 |
| `S` | Closed slice, default off：有真栈/隔离证据，但默认 off、未产品启用 |
| `U` | Product enabled：入口可用；不等于七维 `F` |
| `F` | Full：七维证据齐全（STATUS-DEFINITIONS §1） |
| `B` | Blocked：blocked-license / blocked-kernel / blocked-design |

### 1.2 FreeCAD 参考度

| 码 | 含义 |
|---|---|
| `A` | 算法/公式/数据结构可直接参考（不复制代码） |
| `B` | 交互/工作流/工程模式可参考 |
| `C` | 架构模式可参考，但需改造（如 BaseFeature/Tip/Group 顺序） |
| `D` | 不适用或不可作为目标（如 GeoId 索引、Qt UI、单输出） |

### 1.3 结构前置

| 码 | 前置 |
|---|---|
| `ID` | 持久身份：stableId/RegionRef/TopologyRef/服务端 Naming |
| `EX` | 执行器：ports/多输出/history-ordered/rollback/suppression |
| `SO` | 求解器：solver-neutral IR + worker + conformance + 许可 |
| `DA` | 数据：paramsVersion/manifest/typed tabs/version refs/config |
| `UI` | UI 框架：Onshape live oracle、对话框全选项、诊断/树交互 |
| `KN` | 内核/许可：SolidKernel 能力、ACIS/TrueForm、GPL 边界 |
| `EV` | 证据/规模：真栈 e2e、live oracle、几何 oracle、200/1000 基线 |

### 1.4 验收证据等级

| 码 | 证据 |
|---|---|
| `E0` | 契约/严格 parser/版本/迁移/旧 fixture |
| `E1` | 单元 + StandaloneDb/契约 |
| `E2` | 真栈 e2e（真实 web + MS + iModel + native） |
| `E3` | Onshape live/DOM/截图/行为逐项 1:1 对齐（UI + 交互 + 默认值/禁用态） |
| `E4` | 几何 oracle：逐 body volume/centroid/bbox/实体数 |
| `E5` | 失败零写/undo/redo/push/冷重开/跨 scope |
| `E6` | 规模/性能：200/1000 特征、大草图 p50/p95 |

> 一行标 `F` 通常需 E0–E5（几何行加 E4；UI/交互行加 E3；性能敏感行加 E6）。
> **FreeCAD 行为/默认值/UI 不能替代 E3/E4；FreeCAD 只用于实现参考。**
> 只有 E1/E2 的 default-off 切片标 `S`，不标 `F`。

### 1.5 阶段

| 码 | 含义 |
|---|---|
| `P1A` | Phase 1 核心环：草图/约束/尺寸/编辑/诊断 + 核心实体特征 + 树/UI 框架 + 结构层 |
| `P1B` | Phase 1 全量环（推荐两环定义）：曲面/曲线、钣金/框架、MBD/材料、派生/复合/查询、配置、Wrap/Emboss/Decal、External Thread 等 |
| `P2` | Part Studio 之外：装配、工程图、PDM/Release、Render、FeatureScript 自定义特征解释器 |

### 1.6 1:1 验收协议（Owner 2026-12-08）

每一行按以下顺序验收；任一不满足不得标 `F`：

| # | 检查 | 证据 |
|---|---|---|
| 1 | 入口存在且与 Onshape 同名/同位/同层级 | E3 |
| 2 | 对话框字段顺序/标签/单位/默认值/禁用态一致 | E3 |
| 3 | 所有选项/分支/端条件/结果操作/merge scope 行为一致 | E3 + E4 |
| 4 | 选择/拾取/预览/HITL/失败恢复/撤销粒度一致 | E3 + E5 |
| 5 | 特征树/回滚/抑制/重排/配置/变量行行为一致 | E3 + E5 |
| 6 | 持久化/冷开/push/版本/pin 行为一致 | E0 + E2 + E5 |
| 7 | 几何结果有 Onshape 质量属性/示例 oracle | E4 |
| 8 | 规模/性能有基线 | E6 |

> “1:1”不要求像素级复刻 Onshape 内部实现；但**用户可见的功能、默认、交互与失败
> 语义必须一致**。像素/布局以 Onshape live 的 DOM/截图为证据；无法采集时登记
> `blocked-evidence`，不得用 FreeCAD 视觉替代。

---

## 2. 矩阵 A：草图创建实体（Onshape 21 工具）

> 基准：Onshape Help `ps-sketch` 21 创建工具。XJ 当前 UI 约 16 个创建/绘制入口；
> 求解实体仅 5 类；v2 契约 13 类、首切片 5 类且默认 off。

| ID | Onshape 基准 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| SK-C01 | Line | `U`（Sketch.Line） | A | ID/SO/UI | E0–E4 | P1A |
| SK-C02 | Midpoint line | `U`（Sketch.Midline） | B | ID/SO/UI | E0–E4 | P1A |
| SK-C03 | Rectangle (corner) | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C04 | Center rectangle | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C05 | Aligned rectangle | `U` | A/B | ID/SO/UI | E0–E4 | P1A |
| SK-C06 | Circle (center) | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C07 | Circle (3-point perimeter) | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C08 | Ellipse | `M`（gated） | A | ID/SO/UI/KN | E0–E4 | P1A |
| SK-C09 | Elliptical arc | `M`（gated） | A | ID/SO/UI/KN | E0–E4 | P1A |
| SK-C10 | Arc (3-point) | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C11 | Center arc | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C12 | Tangent arc | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C13 | Conic | `M`（gated；shared 无 conic kind） | D | ID/SO/UI/KN | E0–E4 | P1A |
| SK-C14 | Polygon (inscribed) | `U` | A/B | ID/SO/UI | E0–E4 | P1A |
| SK-C15 | Polygon (circumscribed) | `U` | A/B | ID/SO/UI | E0–E4 | P1A |
| SK-C16 | Spline | `U`（v1 4 控制点） | A | ID/SO/UI | E0–E4 | P1A |
| SK-C17 | Bezier | `U` | B | ID/SO/UI | E0–E4 | P1A |
| SK-C18 | Spline control point | `M`（gated） | B | ID/SO/UI | E0–E4 | P1A |
| SK-C19 | Point | `U` | A | ID/SO/UI | E0–E4 | P1A |
| SK-C20 | Text | `M`（gated；需字体轮廓引擎） | D | ID/SO/UI/KN | E0–E4 | P1A |
| SK-C21 | Slot | `U`（多模式） | A/B | ID/SO/UI | E0–E4 | P1A |

**矩阵 A 结论**：

- 当前 16/21 有入口，但求解实体只有 5 类；椭圆/椭圆弧/conic/文本/控制点/Spline 等
  需要 v2 全实体契约 + solver 映射 + profile/region + UI，不能只加按钮。
- FreeCAD 可覆盖约 15/21 的几何/工具语义；conic/text 是 FreeCAD 也没有的（D 类），
  必须新做字体轮廓与 conic 求解。
- P1-A 全 21 行达到 `F` 才可宣称“草图创建全部完成”。
- SK-C21 Slot 当前是 legacy v1 独立副本（`updateSketch` + v1 `slotWidth`）；D-R1 的
  relation-owned + 稳定实例 ID v2 未实现，不得据此宣称 full；v2 化按
  `P1-CO-SLOT-LEGACY` 另行立项。

---

## 3. 矩阵 B：草图编辑工具、约束、尺寸与诊断/生命周期

### 3.1 编辑工具（Onshape 10 工具）

| ID | Onshape 基准 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| SK-E01 | Trim | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-E02 | Extend | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-E03 | Split | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-E04 | Offset | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-E05 | Fillet | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-E06 | Chamfer | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-E07 | Mirror | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-E08 | Linear/Circular Pattern | `U`（独立副本，非参数化关系） | B | ID/EX/UI | E0–E5 | P1A |
| SK-E09 | Transform (move/rotate/scale) | `U` | B | ID/EX/UI | E0–E5 | P1A |
| SK-E10 | Use/Project | `U`（use/projection） | A/B | ID/SO/UI | E0–E5 | P1A |

### 3.2 约束（Onshape 15 手动 + 自动推断/交点/象限）

| ID | Onshape 基准 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| SK-K01 | Coincident | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K02 | Concentric | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K03 | Parallel | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K04 | Tangent | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K05 | Horizontal | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K06 | Vertical | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K07 | Perpendicular | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K08 | Equal | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K09 | Midpoint | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K10 | Normal | `M`（gated） | D | ID/SO/UI | E0–E5 | P1A |
| SK-K11 | Pierce | `U`（line/arc；spline/ellipse fail-closed） | B | ID/SO/UI | E0–E5 | P1A |
| SK-K12 | Symmetric | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K13 | Fix | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-K14 | Curvature | `M`（gated） | D | ID/SO/UI | E0–E5 | P1A |
| SK-K15 | Flow | `M`（gated） | D | ID/SO/UI | E0–E5 | P1A |
| SK-K16 | Auto inference/auto constraints | `P`（仅 1.0mm 端点焊接） | B | ID/SO/UI | E0–E5 | P1A |
| SK-K17 | Intersection | `M`（gated） | B | ID/SO/UI | E0–E5 | P1A |
| SK-K18 | Quadrant（椭圆/圆弧象限点） | `M`（catalog 无 Quadrant kind） | D | ID/SO | E0–E4 | P1A |

### 3.3 尺寸（Onshape 9 类）

| ID | Onshape 基准 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| SK-D01 | Linear/distance | `U/P` | A | ID/SO/UI | E0–E5 | P1A |
| SK-D02 | Angle | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-D03 | Radius | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-D04 | Diameter | `U` | A | ID/SO/UI | E0–E5 | P1A |
| SK-D05 | Arc length | `M` | B | ID/SO/UI | E0–E5 | P1A |
| SK-D06 | Spline point spacing | `M` | D | ID/SO/UI | E0–E5 | P1A |
| SK-D07 | Sketch-to-plane | `M` | D | ID/SO/UI | E0–E5 | P1A |
| SK-D08 | Centerline | `M` | B | ID/SO/UI | E0–E5 | P1A |
| SK-D09 | Horizontal/vertical/min-distance variants | `U/P` | A | ID/SO/UI | E0–E5 | P1A |
| SK-D10 | Driven/driving + tolerance/units/negative rules | `P` | A | ID/DA/UI | E0–E5 | P1A |

### 3.4 诊断与生命周期（Onshape 诊断/会话）

| ID | Onshape 基准 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| SK-G01 | DOF/Fully/Under/Over 展示 | `P`（仅颜色/status，无面板） | A | ID/SO/UI | E0–E5 | P1A |
| SK-G02 | Constraint manager（Type/Mode/Status） | `M` | A | ID/SO/UI | E0–E5 | P1A |
| SK-G03 | Profile inspector / open loops | `M` | B | ID/SO/UI | E0–E5 | P1A |
| SK-G04 | Conflict/redundant/partial redundant 定位 | `P`（仅 status；无完整诊断） | A | ID/SO/UI | E0–E5 | P1A |
| SK-G05 | Auto-inference/auto-constraint on draw/drag | `P`（1.0mm 焊接；无完整推断） | B | ID/SO/UI | E0–E5 | P1A |
| SK-G06 | Drag solving（拖拽时连续求解） | `P`（客户端预览 + 一次整表提交） | A | ID/SO/UI | E0–E5 | P1A |
| SK-G07 | Accept-as-driven | `M` | D | ID/SO/UI | E0–E5 | P1A |
| SK-G08 | Session grouping/undo/cancel | `P`（逐工具事务；取消不回滚子工具） | A | ID/EX/UI | E0–E5 | P1A |
| SK-G09 | Variables/expressions/units | `U/P`（v1 算术；v2 单位感知但草图尺寸未持久表达式） | A | ID/DA/UI | E0–E5 | P1A |
| SK-G10 | External refs/projection | `U/P`（fail-closed；同文档） | A/B | ID/SO/UI | E0–E5 | P1A |
| SK-G11 | v2 design/persist/edit batch | `S`（default off；隔离真栈 PASS） | C | ID/DA/EX | E0–E2 | P1A |

**矩阵 B 结论**：

- 约束入口 12/15，法向/曲率/流缺失；尺寸 9 类只覆盖约 5 类；诊断没有面板；
  auto-inference/accept-as-driven 基本缺失。
- FreeCAD 在约束/诊断/拖拽/自动约束上可提供高价值参考；但 normal/curvature/flow/
  accept-as-driven 它也没有，必须自研或找其他规格。
- P1-A 必须把“草图诊断 + 自动推断 + accept-as-driven + 尺寸 9 族”作为退出条件，
  否则“草图全部完成”不成立。

---

## 4. 矩阵 C：特征家族（Part Studio 全部 Feature Tools）

> 家族 ID 沿用 `MODELING-CAPABILITY-MATRIX-2026-11-30.md` 的 F-1..F-17；
> 工具行按 Onshape `ps-core` / Feature Tools 核对。XJ 当前 21 FeatureType 全 `P`，
> UI 20/21 有入口、19 可创建、16 可编辑。

### 4.1 框架、基础造体、Blend、壁/孔/螺纹、Pattern/Boolean

| ID | Onshape 家族/工具 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| F-1 | Feature framework/dialog/tree | `P` | C | EX/UI | E0–E5 | P1A |
| F-2-01 | Extrude | `P` | A | EX/ID | E0–E5 | P1A |
| F-2-02 | Revolve | `P` | A | EX/ID | E0–E5 | P1A |
| F-2-03 | Sweep | `P` | A | EX/ID | E0–E5 | P1A |
| F-2-04 | Loft | `P` | A | EX/ID | E0–E5 | P1A |
| F-2-05 | Thicken | `B`（blocked-license） | B | KN/EX | E0–E5 | P1A |
| F-2-06 | Enclose | `M` | D | KN/EX | E0–E5 | P1A |
| F-3-01 | Fillet（含 variable/partial/full round） | `P` | A | EX/ID | E0–E5 | P1A |
| F-3-02 | Face Blend | `M`（gated） | D | KN/EX | E0–E5 | P1A |
| F-3-03 | Chamfer（含 distance-angle 等） | `P` | A | EX/ID | E0–E5 | P1A |
| F-3-04 | Draft | `P` | A | EX/ID | E0–E5 | P1A |
| F-3-05 | Body Draft | `M` | D | KN/EX | E0–E5 | P1A |
| F-4-01 | Rib | `M`（gated） | D | KN/EX | E0–E5 | P1A |
| F-4-02 | Shell（含 hollow） | `P` | A | EX/ID | E0–E5 | P1A |
| F-4-03 | Hole（含标准孔径/钻表/螺纹） | `P` | A | EX/DA | E0–E5 | P1A |
| F-4-04 | External Thread | `M`（gated） | D | KN/DA | E0–E5 | P1B |
| F-5-01 | Linear Pattern | `P` | A | EX | E0–E5 | P1A |
| F-5-02 | Circular Pattern | `P` | A | EX | E0–E5 | P1A |
| F-5-03 | Curve Pattern | `M`（gated） | D | EX/KN | E0–E5 | P1A |
| F-5-04 | Mirror（part/feature/face/new body） | `P` | A | EX | E0–E5 | P1A |
| F-5-05 | Boolean（Union/Subtract/Intersect/Bodies） | `P` | A | EX | E0–E5 | P1A |
| F-5-06 | Split（both sides/surface/keep tools） | `P` | B | EX/KN | E0–E5 | P1A |
| F-5-07 | Transform（7 modes） | `P` | B | EX | E0–E5 | P1A |
| F-6-01 | Wrap | `M`（gated） | D | KN/EX | E0–E5 | P1B |
| F-6-02 | Emboss | `M` | D | KN/EX | E0–E5 | P1B |
| F-6-03 | Decal | `M`（gated；非几何） | D | DA/UI | E0–E5 | P1B |

### 4.2 直接编辑、构造/参考、参数化复用

| ID | Onshape 家族/工具 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| F-7-01 | Delete Part | `M`（gated） | B | EX | E0–E5 | P1A |
| F-7-02 | Delete Face（Heal/Cap/Leave open） | `B`（blocked-kernel；edge-only） | B | KN/EX | E0–E5 | P1A |
| F-7-03 | Move Face（offset/translate/rotate） | `P`（仅 offset） | D | KN/EX | E0–E5 | P1A |
| F-7-04 | Replace Face | `M`（gated） | D | KN/EX | E0–E5 | P1A |
| F-7-05 | Modify Fillet | `M`（gated） | D | KN/EX | E0–E5 | P1A |
| F-8-01 | Plane（任意面/边参考） | `P`（cPlane 基准面/偏移） | A | ID/EX | E0–E5 | P1A |
| F-8-02 | Helix | `M` | A | EX/ID | E0–E5 | P1A |
| F-8-03 | Mate Connector | `M`（gated） | D | ID/EX | E0–E5 | P1A |
| F-9-01 | Derived | `M`（gated） | D | DA/EX/ID | E0–E5 | P1B |
| F-9-02 | Variable（Variable Studio/文档级） | `P`（per-PS 变量表） | B | DA/EX | E0–E5 | P1A |
| F-9-03 | Query Variable | `M`（gated） | D | DA/EX | E0–E5 | P1B |
| F-9-04 | Composite Part | `M`（gated） | D | DA/EX | E0–E5 | P1B |
| F-9-05 | Tag | `M`（gated） | D | DA/EX | E0–E5 | P1B |
| F-9-06 | Add Custom Features（FeatureScript） | `M` / out-of-scope | B | DA/EX | E0–E5 | P2 |
| F-10-01 | Surface 7 tools（Offset/Boundary/Fill/Move Boundary/Ruled/Mutual Trim/Constrained） | `M`（gated） | C | KN/EX/DA | E0–E5 | P1B |
| F-10-02 | Curve 11 tools（Projected/3D Fit/Bridging/Composite/Intersection/Trim/Isocline/Offset/Isoparametric/Edit/Routing） | `M`（gated） | C | KN/EX/DA | E0–E5 | P1B |
| F-11-01 | Sheet Metal（14+ 工具/表/展开图） | `M`（gated） | D | KN/DA/EX | E0–E5 | P1B |
| F-11-02 | Frames（profile/path/corner/cut list） | `M`（gated） | D | KN/DA/EX | E0–E5 | P1B |
| F-11-03 | Flex PCB | `M` | D | KN/DA | E0–E5 | P1B |
| F-12-01 | MBD/PMI/GD&T/Inspection | `M` | D | DA/EX | E0–E5 | P1B |
| F-12-02 | Materials/Appearance | `M`（部分 gated） | D | DA/UI | E0–E5 | P1B |
| F-12-03 | Tables（Hole/Variable/Inspection/Custom） | `M` | D | DA/EX | E0–E5 | P1B |
| F-13-01 | Creation type / result operation / end conditions 矩阵 | `P` | A | EX/DA | E0–E5 | P1A |
| F-14-01 | Outputs/ports/多输出/多 body/merge scope | `P`（无 ports） | B | EX/ID | E0–E5 | P1A |
| F-15-01 | Feature state/rebuild/rollback/suppression | `P` | C | EX/UI | E0–E5 | P1A |
| F-16-01 | Configurations | `M`（按钮占位） | D | DA/EX/UI | E0–E5 | P1B |
| F-17-01 | Custom Features/FeatureScript | out-of-scope | B | DA/EX | E0–E5 | P2 |

**矩阵 C 结论**：

- “全部特征”在 Part Studio 内意味着 **P1A 核心环 + P1B 1C/配置环**；任何只做 21 个
  现有 FeatureType 的路线都不满足字面全量。
- FreeCAD 对 F-2/F-3/F-4（部分）/F-5/F-8 的算法覆盖最好；对 F-6/F-7（面编辑）/
  F-9/F-10/F-11/F-12/F-16 基本不可用或只有独立 workbench/插件，不能作为目标架构。
- 直接编辑（F-7）与曲面/钣金（F-10/F-11）是内核/许可/ADR 密集型家族，必须先立项，
  不能靠“加一个 FeatureType”解决。

---

## 5. 矩阵 D：特征树、历史、Undo 与 UI 框架

### 5.1 特征树/历史

| ID | Onshape 语义 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| FT-01 | 持久有序树 + typed rows | `P`（扁平 FeatureTreeEntry） | C（Group/claimChildren） | EX/DA | E0–E5 | P1A |
| FT-02 | 任意位置 insert | `M`（永远 append） | C（Body::insertObject） | EX | E0–E5 | P1A |
| FT-03 | 任意中间 delete | `M`（tail-only） | C（Body::removeObject） | EX | E0–E5 | P1A |
| FT-04 | 任意 reorder（依赖守卫） | `C`（RPC 有；UI 无；纯链被拒） | C（MoveFeatureInTree/拖拽） | EX/UI | E0–E5 | P1A |
| FT-05 | Rollback cursor/Final 预览 | `M`（装饰条） | C（Tip） | EX/UI | E0–E5 | P1A |
| FT-06 | Suppression 透明跳过/级联 | `P`（boolean；NEW-body 冻结旧几何） | C（Suppressed=BaseFeature 形状） | EX | E0–E5 | P1A |
| FT-07 | 查看依赖/依赖边 | `M`（禁用） | C（BaseFeature/FeatureDrives） | EX/UI | E0–E5 | P1A |
| FT-08 | 诊断/warning/fault 状态 | `P`（仅 status 红显） | B（错误过滤/Tip 图标） | EX/UI | E0–E5 | P1A |
| FT-09 | Variables/Variable Studio 行 | `P`（独立变量段） | B（VarSet/Spreadsheet） | DA/EX | E0–E5 | P1A/P1B |
| FT-10 | Configurations | `M` | D | DA/EX/UI | E0–E5 | P1B |
| FT-11 | 一组=一次 undo；push 边界 | `P`（C7 组未接产品；push 清 undo） | C（booked tx/命令组） | EX/ID | E0–E5 | P1A |
| FT-12 | ports/多输出消费 | `C`（参考模型） | B（AddSubShape 折中） | EX | E0–E5 | P1A |

### 5.2 UI 框架（全部 UI 的前提）

| ID | 能力 | XJ 现状 | FC 参考 | 结构前置 | 验收证据 | 阶段 |
|---|---|---|---|---|---|---|
| UI-01 | Ribbon/命令/能力门禁 | `U`（76 项：25 full/51 gated） | B | UI | E3/E5 | P1A |
| UI-02 | 特征对话框全选项/默认值 | `P`（大量 disabled） | B | UI/EX | E3/E5 | P1A |
| UI-03 | 草图工具条/约束/尺寸 | `U/P`（12 约束；5 尺寸） | B | UI/SO | E3/E5 | P1A |
| UI-04 | 草图诊断三面板 | `M` | B（Messages/Constraints/Elements） | UI/SO | E3/E5 | P1A |
| UI-05 | 特征树交互（insert/delete/reorder/rollback/suppress） | `P` | B/C | UI/EX | E3/E5 | P1A |
| UI-06 | 选择/预览/HITL/失败恢复 | `P` | B | UI/EX | E3/E5 | P1A |
| UI-07 | 变量/表达式/单位 UI | `P` | B | UI/DA | E3/E5 | P1A |
| UI-08 | 配置 UI | `M` | D | UI/DA | E3/E5 | P1B |
| UI-09 | v2 sketch read/edit UI | `S`（默认 off；无 React 调用） | D | UI/EX | E3/E5 | P1A |
| UI-10 | 全量入口覆盖（含 gated 诚实禁用） | `P`（25/76 可用） | B | UI | E3 | P1A |

**矩阵 D 结论**：

- 特征树是当前最大结构缺口：insert/delete/reorder/rollback/suppress 还不满足
  Onshape 语义；FreeCAD 的 Tip/Group/删除重接是可直接参考的实现。
- “全部 UI”必须先把 UI-01..UI-10 做成框架，再逐家族填选项；否则会在 7,277 行
  FeatureDialog 上继续堆 disabled 控件。

---

## 6. 结构前置工作流（Phase 1 必须并行）

| 工作流 | 内容 | 退出条件 | 对矩阵的影响 |
|---|---|---|---|
| S1 身份 | stableId/RegionRef/TopologyRef；Naming；0 silent retarget | W4 11 类 + 签名碰撞唯一或 fail-closed；v2 真栈 | 所有 SK/FT/F 行的 ID 前置 |
| S2 执行器 | ports/多输出/history-ordered；insert/delete/reorder/rollback/suppress | split 双端口/mirror new-body 下游消费；中间编辑/回滚/抑制 e2e；一组=一次 undo | F-5/F-14/FT-02..07/12 |
| S3 求解器 | solver-neutral IR + worker + conformance + 许可 | 代表子集双跑；无 GPL 进客户端；大草图基准 | 所有 SK-K/D/G 行 |
| S4 草图域 | v2 全实体/约束/尺寸/诊断/输出 | 21 实体 × 15 约束/10 尺寸行（9 类 + SK-D10）矩阵；真栈；UI | 矩阵 A/B |
| S5 特征平台 | manifest/paramsVersion/ports/迁移；21+ 类型 + 1C 登记 | manifest 21/21+sketch；旧 fixture；unknown version 拒绝 | 矩阵 C |
| S6 数据最小集 | typed tabs/version refs/config 身份 | 一个真实版本 pin；一个 config override | FT-09/10、F-16、F-9 |
| S7 UI | Onshape live oracle；诊断/树/对话框 | 每个 UI 行 E3；无 disabled 假完成 | 矩阵 D |
| S8 证据/规模 | 真栈、live、几何 oracle、200/1000 | 每行 E0–E5；性能 E6 | 全矩阵 |

> **顺序约束**：S1/S2/S3 必须先于对应功能行的 `F` 判定；S5 的 manifest 必须先于
> 新增 FeatureType；S6 必须先于 Configurations/Derived/Composite；S7 的 UI 框架必须
> 先于“全部 UI”宣称。

---

## 7. Phase 1 退出条件（建议）

### 7.1 P1-A 核心环退出

1. 矩阵 A/B/C（P1A 行）/D（P1A 行）全部达到 `F`，且每行证据 E0–E5（UI/交互行 E3、
   几何行 E4、性能敏感行 E6）；**每行必须有 Onshape 1:1 证据，FreeCAD 行为不计入**。
2. **0 silent retarget**：删除/重编号/area flip/split/merge/镜像/冷开/undo 后，
   下游引用解析同一几何或 fail-closed。
3. **ports/多输出**：至少 split 双侧与 mirror new-body 两个输出可被真实下游消费；
   每端口单生产者；无隐藏 cache 读。
4. **历史/树**：中间 insert/delete/reorder、rollback、suppression 级联、pause/Final
   有真实执行语义；树 DTO 带 inputs/outputs/history/diagnostics。
5. **undo/事务**：一个用户动作=一个 undo；失败零变更；push/autosave 边界显式；
   preview 零副作用；opId/idempotency 进入 Agent 路径。
6. **缓存/冷开**：pull/native undo/edit 后无陈旧几何；冷开确定；200/1000 基线。
7. **UI/交互 1:1**：每个入口 Onshape live 逐项对齐（入口/标签/字段顺序/默认值/
   禁用态/菜单/选择/预览/HITL/快捷键/撤销）；无假控件；诊断面板与选择联动；
   FreeCAD 的 UI/默认值不作为验收依据。
8. **证据**：真栈 + StandaloneDb + live + oracle；无 release/Gate 宣称。

### 7.2 P1-B 全量环退出（若选选项 A）

- 矩阵 C 的 P1B 行全部 `F`：曲面/曲线 18、钣金/框架/Flex PCB、MBD/材料/表格、
  Derived/Composite/Query/Tag、Configurations、Wrap/Emboss/Decal、External Thread。
- 每个 1C 家族有独立 ADR/内核/许可/验收；不得混入主执行器。
- Configurations 必须有 config set/override/evaluator/cache key；不能只有按钮占位。
- 数据最小集（typed tabs/version refs/Where Used 预留）完成。

### 7.3 选选项 B（字面全量单环）时

- 上述 P1B 行全部进入 Phase 1 退出条件；Phase 1 工期/团队/内核许可需重估。
- FreeCAD 参考不能覆盖 P1B 的曲面/钣金/MBD/配置/派生；必须新增独立 ADR 与许可决定。
- 在 P1B 未完成前，任何“全部草图/约束/特征完成”的表述都是不诚实的。

---

## 8. 与 FreeCAD 的分工（执行口径）

> **口径（Owner 2026-12-08）**：FreeCAD 只回答“怎么做”，不回答“做成什么样”；
> 所有功能/UI 的“做成什么样”以 Onshape live 1:1 为准。

| 领域 | FreeCAD 用法 | 玄镜必须自有的部分 |
|---|---|---|
| 草图几何/编辑 | 工具语义、约束组合、Task 三面板、诊断流程 | v2 身份/版本、Web UI、求解器边界、性能 |
| 约束/尺寸 | planegcs 误差/gradient、tag/QR/删除-重解、驱动/参考 | solver-neutral IR、worker、accept-as-driven、完整尺寸族、UI |
| 特征算法 | Pad/Pocket/Revolve/Loft/Pipe/Hole/DressUp/Pattern 的算法意图与失败模式 | SolidKernel 抽象、ports/多输出、history evaluator、manifest |
| 特征树 | Tip/Group/插入/删除/重排/抑制/迁移钩子 | historyPosition/treeIndex/rowId、ports、typed rows、配置 |
| UI | Sketch 三面板、Task 对话框、Tip 图标/删除线等交互模式 | React/iTwin 全量 UI、live oracle 对齐、HITL |
| 数据/版本 | 迁移钩子、Save/Restore 分阶段模式 | iModel/BIS changeset、typed tabs、config、version refs |
| TNP | 元素历史/缺失显式化/唯一命中救援 | 持久 TopologyRef/RegionRef；不把 ElementMap 当最终身份 |

---

## 9. 立即下一步（不改代码）

1. **D-P1-01 已定（Owner 2026-12-08）**：选 A（两环 Phase 1）；1:1 Onshape；
   FreeCAD 仅实现参考。下一步把 A 的范围转成 registry/AIRR。
2. **把本矩阵转成 parity registry 行**（建议后续新增 `docs/parity/phase1-parity-matrix.json`
   与 validator），每行绑定 `uiRef/contractRef/backendRef/kernelRef/evidence`。
3. **按 S1–S3 先开 AIRR/ADR**：身份、端口/历史执行器、solver worker；未过不得开
   功能广度。
4. **Onshape live 1:1 采集计划**：按矩阵行逐项采集 UI/DOM/行为/默认值/禁用态/错误
   恢复；建立 `blocked-evidence` 登记；FreeCAD 只作算法/交互参考，不补规范空洞。
5. **P1A 先行**：先做草图 21 实体/15 约束/10 尺寸行（9 类 + SK-D10） + 核心实体特征 + 树操作 + 诊断 UI；
   P1B 的 1C/配置只在独立 ADR/许可通过后启动。
6. **Gate/Stage 不变**：本矩阵不是 G0/G1/G2/G3 证据；任何“完成”宣称需真栈 + live +
   oracle + 七维证据。

---

## 10. 不宣称

- 不宣称 Phase 1 已完成、Onshape 全量已覆盖、FreeCAD 架构可直接复用；
- 不把 FreeCAD 的行为/默认值/UI 当作 Onshape 规范；FreeCAD 只是实现参考；
- 不以“FreeCAD 能做”作为 Onshape 1:1 已实现的证据；
- 不宣称 G0/G1/G2/G3 通过；当前仍 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始；
- 不把 UI 入口、gated 能力、单测/局部 canary 当作 `F`；
- 不把 FreeCAD 的 OCCT 特定实现当作 ACIS/TrueForm 的可移植代码；
- 不把本矩阵当作实现授权；任何实现仍须 AIRR/ADR/Owner/ARB 与证据门。

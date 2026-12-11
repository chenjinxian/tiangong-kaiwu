# Phase 0.5 — 1C-M 钣金/框架/Flex PCB 规划与决策包（2026-12）

> 状态：**Phase 0.5 规划/决策包草案（Draft；范围计数 + Phase A 方向 D3–D7/D12
> 宣称 + 首切片 Frame core 方向 Owner-approved 2026-11-30；ADR/实现/ARB 未签字）**。
> 本文只做范围、
> 数据契约、内核/许可差距、分阶段与验收规划；**不实现 1C-M、不新增 FeatureType/
> DTO/schema、不改 shared/RPC/UI、不启动真栈/e2e/ctest、不访问私有 native 源码、
> 不宣称 Onshape 等价**。G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始不变。
> **状态更新（2026-12-08）：Phase 0.5/1C 规划输入保留；执行顺序由 Phase 1 总计划
> （[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代（1C 对应 P1-B）；本文不是当前开工门。**
>
> **2026-12-06 N3 状态补充**：本文中“ThickenSheet fail-open”等表述是 N3 前审计
> 时点事实；当前 public core/editor/web 入口已 fail-closed（Thicken=
> `blocked-license`；DeleteFaces face=`blocked-kernel`）。native 运行时握手已实现
> （X-07 退出项），但 X-07 例外仍 open（G3 已完成 N3C 握手正向/缺失与 N3E
> editor IPC 门真栈 PASS；N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口、
> 发布产物、托管 CI 未做；N9C 仅 N3B narrow PASS），完整真栈未跑，S-11 未关闭；
> 见 `PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`。
>
> 关联：`PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md`（1C 纳入 Phase 1，owner-approved）、
> `PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md`（1C 只规划）、
> `PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md`（同批规划格式）、
> `PHASE-0.5-1C-B-MBD-PMI-MATERIALS-TABLES-2026-12.md`（材料/厚度依赖）、
> `PHASE-0.5-1CM-1CB-DECISION-PACKET-2026-12.md`（剩余决策分类/Phase A 签核）、
> `G2-DECISION-PACKAGE-C1-C4-2026-12.md`（C1–C4 依赖）、
> `docs/parity/KERNEL-BOUNDARIES.md`（许可边界）、
> `docs/research/lubancad-architecture-assessment/07-KERNEL-AND-NATIVE.md`（内核评估）、
> `docs/research/onshape-help-analysis/sections/ps-sheet-frame.md`（Help 语料）。

## 0. 结论摘要

1. **23 是分组计数，不是干净的工具数**：Help `ps-sheet-frame` 自报 23 主题
   （15 钣金 / 6 框架 / 2 Flex），其中 2 个是数据库页（Sheet Metal Forms Library、
   Frame Profiles Library），不是工具；另有 **Finish Sheet Metal Model** 在
   `ps-advanced-mbd` 是独立主题，未计入 23。因此语料实际是 **24 个文档 = 22 个工具
   + 2 个数据库**（15 钣金工具含 Finish、5 框架工具、2 Flex 工具）。**Owner 已于
   2026-11-30 批准改为 24 文档口径（1CM-D1 已决）**；D1/矩阵已同步加计数勘误。
2. **公开产品在 1C-M 上仍为 0**：账本 126 行、`full=0`；只有 `ui.sheetMetal`/
   `ui.frames` 两个 `gated` UI 键；没有任何钣金/框架/Flex FeatureType；body 契约
   只有 `LubanCAD.BodySolid` 且无 body kind；没有钣金模型状态、折弯/接缝表、展开图、
   复合零件、型材库、切料表；Flex PCB 连 UI 键/账本行都没有。
3. **内核/许可阻塞在钣金侧尤其高**：公开评估明确 **Sheet Metal / Frame 无内核通道**；
   `ThickenSheet` 是 `blocked-license`，且审计发现其仍经 PSBRep op16 暴露给 JS，
   是 P0-09 的 fail-open 点——1C-M 绝不能利用；`ConvertSolidToSheet` 只是待暴露；
   折弯/展开、平展算法、DWG 导出、型材/Form 库内容的许可均未证。
4. **首切片方向（Owner-approved 2026-11-30）：Frame core（框架核心），不是钣金**。
   Frame 体是扫掠实体，可组合现有
   Sweep/Boolean，不需要新 body kind、折弯表、展开图或 unfold 数学；先用它验证
   跨 Part Studio profile 引用、路径连续性、段身份、多体输出、Miter/Butt 修剪、
   Gusset 布尔与回滚。Sheet Metal 应先在 Phase 0.5 做 Foundation ADR/探针，后实现。
   这与语料“先 Sheet Metal Model + Flange + Table/Flat View”的工作流建议不同，
   因为那是 Onshape 理想流程，不是我们的内核就绪度（1CM-D1）。
5. **Top 5 阻塞/决策**：① 首切片 Frame core 已获方向批准 2026-11-30；后续波次/
   Flex PCB 边界/排除清单仍待决（1CM-D1）；② 逐 op 内核/许可
   （Convert/Thicken/折弯/展开/缝合/DWG）（1CM-D2）；③ 钣金 model/body/表/展开图
   契约（1CM-D3/D5 方向已批 2026-11-30，ARB 冻结待办）；④ 接头/折弯身份与
   表↔特征同步（1CM-D4 方向已批，实现待）；⑤ Frame 型材库/引用与 Cut List/
   复合零件/BOM 边界（1CM-D6/D7 方向已批，库许可/复合件待）。

> 本文没有运行任何栈/e2e/ctest/live Onshape，也没有检查私有 native 源码；所有
> “Unknown/Not run” 均按实际状态登记，不臆造。

---

## 1. 范围、口径与不做什么

### 1.1 D1 与 Phase 0.5 口径

- D1 owner-approved：Phase 1 = Full Part Studio（1A+1B+1C），1C 是独立子轨道；
  1C-M 原文列 “钣金/框架/Flex PCB 23 主题（15 钣金 / 6 框架 / 2 Flex）”（计数
  勘误见 §1.2，Owner-approved 2026-11-30）；Phase 0.5
  只做独立子系统 ADR、折弯表/展开图/框架 profile 数据模型、许可/内核，不实现
  （`PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md:125-133`；
  `PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md:58-66`）。
- D1 明确排除 Drawing、MBD 发布、PDM/Release/BOM、CAM/PCB Studio 等
  （`D1:143-147`）；1C-M 只做 Part Studio 内的钣金/框架/Flex 数据与工具。

### 1.2 23 vs 24：范围发现

Help `ps-sheet-frame` 的 23 主题分组（`ps-sheet-frame.md:5-9`）：

| 组 | 主题 | 数量 | 其中数据库 |
|---|---|---:|---|
| Sheet Metal | Sheet Metal Model、Flange、Hem、Tab、Bend、Jog、Form、**Onshape Sheet Metal Forms Library**、Loft、Make Joint、Corner、Bend Relief、Modify Joint、Corner Break、Table and Flat View | 15 | 1（Forms Library） |
| Frame | Frame、**Onshape Frame Profiles Library**、Frame Trim、Gusset、End cap、Cut List | 6 | 1（Frame Profiles Library） |
| Flex PCB | Flex PCB Model、Finish Flex PCB Model | 2 | 0 |
| **23** | | **23** | **2** |

该节明确写 “Finish Sheet Metal Model 在本组没有独立主题”，其行为只在 Sheet Metal
Model 正文描述（`ps-sheet-frame.md:15`）。但 `ps-advanced-mbd` 另有一个独立
Finish Sheet Metal Model 主题页（`ps-advanced-mbd.md:58,364-368`），且它是实际
工具（停用活动钣金模型，按普通实体处理，展开图/表值冻结）。因此：

- **24 个文档** = 23 个 `ps-sheet-frame` 主题 + 1 个 `ps-advanced-mbd` 的 Finish。
- **22 个工具** = 15 个钣金工具（14 工具 + Finish）+ 5 个框架工具 + 2 个 Flex 工具。
- **2 个数据库** = Sheet Metal Forms Library、Frame Profiles Library（内容/许可，
  不是特征工具）。
- **Owner 已于 2026-11-30 批准按 24 文档/22 工具 + 2 库计**（1CM-D1 已决）；
  D1/矩阵已同步加计数勘误。若按 23 直接实现，会静默漏掉 Finish 工具并把两个库
  当工具计数。

### 1.3 关键歧义（冻结前必须决定）

1. **Flex PCB 边界**：1C-M 只含两个 Part Studio 主题；PCB Studio/Rigid-Flex/
   copper/silkscreen/IDX 导出是另一产品域，D1 的 CAM/PCB 排除适用
   （`D1:147`；`03-DOC-DERIVED-REQUIREMENTS.md:245`）。Flex PCB Model 不是 PCB Studio。
2. **Sheet Metal Table and Flat View** 是打包主题：可编辑 Rip/Bend 表、展开图、
   展开图草图/拉伸、DXF/DWG 导出（`ps-sheet-frame.md:405-425`）。它不是 Drawing
   的 Flat Pattern View/Cut List Table（后者属 Phase 2+）。
3. **库是数据不是工具**：Forms Library/Frame Profiles Library 是目录/内容页；
   把它们算成工具会虚增工具数并掩盖内容许可问题。
4. **Cut List 是 BOM 邻近物**：生成开放复合零件 + Item/Qty/Length/Angle 1/2 表
   （`ps-sheet-frame.md:471-478`）。必须与 Assembly BOM/PDM 分开；Phase 1 只做
   Part Studio 表，不做 BOM/Release。
5. **语料内部不一致**：Symmetric 的 End type（Blind and Through all vs Blind only）、
   Bend relief depth scale（1.00–2.00 vs 1.00–5.00）、Modify joint 的 K Factor
   写作 “-1000 to 1.00”（`ps-sheet-frame.md:16`；`03:347`）。需要 live 对拍；
   图片只有 alt，不能从文本确认对话框。
6. **移动端**：部分工具只允许查看/编辑桌面创建的数据；不是桌面语义，需 live 裁决。

### 1.4 明确不做（本文与 Phase 0.5）

- 不实现任何 1C-M 主题、FeatureType、DTO、schema、UI、数据模型或内核 op。
- 不做 PCB Studio/Rigid-Flex/IDX/CAM；不做 Drawing Flat Pattern View/Cut List
  Table；不做 Assembly BOM/PDM/Release。
- 不接 InterOp/healing/STEP/IGES/Parasolid；不使用 tolerant stitch；不使用
  `ThickenSheet`/`ReplaceFace`/`DeleteFaces` 作为捷径。
- 不依赖 TrueForm 钣金/框架能力（M0 私有）。
- 不修改 C1–C4；不把 `gated` 当作隐藏内核/数据模型缺口。
- 不勾 Gate、不宣称 1C-M 完成或 Onshape parity。

---

## 2. 24 文档矩阵

> 内核列只基于公开证据；`Modeler*` 表示公开边界有相关 op 但映射未证，**不是授权**；
> `App/拓扑` 是可用现有图元 + 应用拓扑组合的假设；`Unknown` 表示无公开 op 证据；
> `Blocked` 表示公开 blocked/excluded；`Data` 表示无几何内核。
> 动作：**Plan** 可写规格/oracle 草案；**Gate** 冻结/接线等待决策或探针；**Defer**
> 后续波次。

### 2.1 钣金（15 工具 + 1 库 = 16 文档）

| # | 主题 | Onshape 输入 → 输出 | 关键参数/分支 | 主要依赖 | 内核/许可候选（公开） | P0.5 |
|---|---|---|---|---|---|---|
| S1 | **Sheet Metal Model** | 零件/曲面（Convert）、草图曲线（Extrude）、面/曲面/草图区域（Thicken）→ 活动钣金模型（可多零件）+ 展开图 + Rip/Bend 表 | Convert/Extrude/Thicken；Faces to exclude；Edges/cylinders to bend；clearance/include bends/keep input；厚度；折弯半径；flip up；K/BA/BD；默认 K 0.45、rolled 0.5；minimal gap；6 角释放；3 折弯释放；end types；symmetric；second end；arcs-as-bends | body/face/sketch 引用；稳定边引用；厚度/材料；表/展开；config/variables | 混合：Extrude Modeler*；Convert `ConvertSolidToSheet` Modeler* 待暴露 + healing 风险；Thicken 路径不得用 `ThickenSheet`（Blocked）；bend/unfold Unknown | Gate |
| S2 | **Sheet Metal Flange** | 边/侧面 → 通过折弯连接的壁 | Inner/Outer/Middle/Hold-line 对齐；Blind/up-to-entity/up-to-entity+offset；角度 1–359；自动 miter；model/custom radius；逐边/链部分；第二端 | 稳定边引用；相邻 flange 修剪；折弯表/展开 | 折弯+壁 Unknown；miter 修剪 App/拓扑；Modeler 候选未证 | Gate |
| S3 | **Sheet Metal Hem** | 边/侧面 → hem | Straight（flattened/inner radius/total length）；Rolled（inner radius/angle>180°）；Teardrop（min gap/gap/total length）；Outer/In-place；Simple/Closed；记住缺省 | 边引用；折弯表（hem 行）；展开 | 曲面壁/sweep Unknown；展开表示 Unknown | Defer |
| S4 | **Sheet Metal Tab** | 平行草图 + flange → tab/桥；减去干涉材料 | Flanges to merge；subtraction scope 含普通零件；offset（示例最小 0.05） | 草图轮廓；flange 引用；布尔减；展开 | Extrude+布尔 App/拓扑；映射未证 | Defer |
| S5 | **Sheet Metal Bend** | 一个片体面上的折弯线（线/边）→ 折弯片体；展开尺寸不变 | Hold opposite side；6 对齐；角度 1–359；反向；align-to-geometry/from-direction；model/custom radius；model/custom K（仅 3D）；对话框无 BA/BD | 面/边/线引用；现有 bend/corner 冲突；表/展开 | 折叠/折弯变形 Unknown；无公开通道 | Gate |
| S6 | **Sheet Metal Jog** | 折弯线 → 两个反向折弯的 S/Z jog | 6 对齐；角度 1–180；Blind/up-to-entity/thickness factor；offset anchor Inside/Nominal/Outside；preserve material 缺省 | 单面；折弯表；展开尺寸 | 双折弯变形 Unknown | Defer |
| S7 | **Sheet Metal Form** | 带 tag 的 form 零件（厚度配置）+ 位置 + 目标面 → 通过加/减 body 成形 | Source current/other/library；config variables；location 草图点/MC；目标面；reverse；边界限制 | Tag；`thickness:Length` config；库版本；布尔；展开轮廓/中心标记 | 布尔 App/拓扑；form 厚度绑定 Data/App；Unknown | Defer |
| S8 | **Onshape Sheet Metal Forms Library** | 目录 → 9 个官方 form 模板及变量 | 库层级；form 变量；版本 | 文档/库/版本；内容许可 | **Data** | Defer |
| S9 | **Sheet Metal Loft** | 两个 profile（region/face/edge/point）→ 片体过渡 | New/Add；厚度/半径/flip/K/relief；connections/match；rip；chordal tolerance；merge scope 单活动模型 | profile 引用；片体 body；精确缝合；展开 | Loft Modeler*（受限）；sheet loft/unfold Unknown；merge 仅精确缝合 | Defer |
| S10 | **Sheet Metal Make Joint** | 两个选择（边/面）的相交壁 → bend 或 rip 行 | 折弯半径；Rip edge/butt D1/D2（仅 90°）；minimal gap | 壁边引用；joint 身份；表 | 折弯/rip 创建 Unknown；修剪 Unknown | Gate |
| S11 | **Sheet Metal Corner** | 一个角边/顶点/面 → 角释放 | 6 种释放；scale/width | 角引用；钣金模型；展开 | 释放切除 App/拓扑；角语义 Unknown | Plan |
| S12 | **Sheet Metal Bend Relief** | 折弯端面/顶点/边 → 释放切口 | Square/Rectangle/Obround/Tear；sized/scaled 深度/宽度；extend | 折弯端引用；表 | 切除 App/拓扑；Unknown | Defer |
| S13 | **Sheet Metal Modify Joint** | 表编辑 → Modify-joint 特征 | Entity；Bend/Rip/Tangent；radius；K/BA/BD；rip style | 表；joint 身份；特征列表；undo | Data/App；身份/同步是难点 | Gate |
| S14 | **Sheet Metal Corner Break** | 角边/顶点 → fillet/chamfer | Radius/Width；Distance/Conic/Curvature；asymmetric；edge overflow；chamfer Offset/Tangent、Equal/Two/Angle、45° | 边引用；钣金面；排序/冻结；展开 | Blend/Chamfer Modeler*（受限）；片体边语义 Unknown | Plan |
| S15 | **Sheet Metal Table and Flat View** | 模型 → 可编辑表 + 展开图 + DXF/DWG；展开图草图/拉伸 | 行列编辑；交叉高亮；convert rip/bend；joint type；radius/K/BA/BD；导出 scope/all-parts/model；导出选项 | 折弯表；展开推导；DXF/DWG writer；undo；flat sketch/extrude | 展开/unfold Unknown；表 Data/App；导出许可 Unknown | Gate |
| S16 | **Finish Sheet Metal Model**（第 24 文档） | 活动模型 → 普通 body；展开图/表冻结 | 无；删除/抑制恢复 | 状态机；展开快照 | **Data/App** | Plan |

> 钣金矩阵按 16 文档计（15 个 `ps-sheet-frame` 钣金主题 + Finish）；其中 S8 是库页，
> 不是工具，因此钣金工具为 15 个。

### 2.2 框架（5 工具 + 1 库 = 6 文档）

| # | 主题 | Onshape 输入 → 输出 | 关键参数/分支 | 主要依赖 | 内核/许可候选（公开） | P0.5 |
|---|---|---|---|---|---|---|
| F1 | **Frame** | 另一 Part Studio 的 profile 草图 + 连续路径（草图/顶点/边/面）→ 扫掠体/复合件 | 型材来源/standard/type/size/config + Generate；居中；lock faces；merge tangent 默认开；角度/参考；Miter/Butt/Coped Butt/None + 逐角覆盖；limit ends | 跨 Part Studio profile 引用/版本；路径连续；段 ID；复合件；多输出 | Sweep Modeler*（受限）；miter/coped 修剪 App/拓扑；无公开通道 | Plan（首切片候选） |
| F2 | **Onshape Frame Profiles Library** | 目录/库 → 型材选择 | Library labels Standard/Type/Profile；公司/个人；版本；显式 update；>3 层标签 | 文档/文件夹/版本/ACL；内容许可 | **Data** | Defer |
| F3 | **Frame Trim** | Frame + 有序组或面/平面/MC → 修剪后的 frame | Ordered groups/Face；parts；face；opposite；trim-to-face-boundaries | Frame body 引用；面/平面/MC；布尔修剪 | App/拓扑；映射未证 | Plan |
| F4 | **Gusset** | frame 切口面的线性边 → gusset 零件 | Triangle/Rectangle；length；thickness；centered/aligned；offset；圆管/None 限制 | Frame 边引用；extrude/布尔；零件 | App/拓扑 | Plan |
| F5 | **End cap** | frame 端面 → 端盖零件 | Match profile/Rectangle/Circle/Internal；thickness/offset；rectangle corner；internal offset | 端面引用；profile；extrude/布尔 | App/拓扑；profile match Unknown | Defer |
| F6 | **Cut List** | frame 段 → 开放复合件 + 表 | Select all；Item/Qty/Length/Angle 1/2 不可覆盖；overrides；Description | 复合件；表；多输出；BOM 边界 | **Data**；复合件契约 | Gate |

### 2.3 Flex PCB（2 工具）

| # | 主题 | Onshape 输入 → 输出 | 关键参数/分支 | 主要依赖 | 内核/许可候选（公开） | P0.5 |
|---|---|---|---|---|---|---|
| X1 | **Flex PCB Model** | 零件/草图/面 → flex PCB + 展开 + 表 | Convert/Extrude/Thicken；与 S1 同族；K 默认 0（Part Studio）/0.5（PCB Studio） | 同 S1；PCB Studio/IDX 排除 | 同 S1；`ThickenSheet` Blocked | Defer |
| X2 | **Finish Flex PCB Model** | 选中 flex 模型 → 停用；unfold all/selected/none；hold face/edge；删除展开视图 | Unfold 类型；hold wall/bounding edge | 状态；展开快照 | **Data/App** | Defer |

### 2.4 跨工具结论

1. **没有钣金工具是就绪的**：公开评估明确 “Sheet Metal / Frame 无内核通道”
   （`07-KERNEL-AND-NATIVE.md:85`），且钣金整体评 C（`07:17,25`）。
2. **钣金是有状态子系统，不是一组 FeatureType**：模型是可激活/停用状态，可含多个
   零件、实时展开图、折弯/接缝表；表编辑生成 Modify-joint 特征；Corner Break
   冻结接头 Type/Style（`ps-sheet-frame.md:66-67,376-384,399-403`）。简单加
   FeatureType 无法表达。
3. **Frame 是内核风险更低的组合**：frame 是扫掠实体；profile/path、corner trim、
   gusset/end cap 布尔、Cut List 数据可组合现有 Sweep/Boolean；未解的是 profile
   引用/库与复合件/Cut List，不是折弯/展开。
4. **Flex PCB 继承全部钣金风险**，再加 PCB Studio/IDX 排除；应排在钣金之后。

---

## 3. 当前状态与缺口

| 层 | 当前公开事实 | 1C-M 缺口 |
|---|---|---|
| 能力账本 | 126 行、`full=0`；`ui.sheetMetal`/`ui.frames` 为 `gated`；`ui.compositePart`/`ui.tag` 也 gated；无 Flex PCB 行/键 | 无逐工具 `sheetMetal.*`/`frame.*`/`flexPcb.*` 行；无折弯表/展开图/Form 库/Cut List 行；`gated` 不得长期掩盖子系统缺口 |
| shared 类型 | 21 FeatureType；`opDsl` 21/21；无钣金/框架/Flex FeatureType；manifest v0 是封闭 21 类型，新增必须先有条目 | 无钣金/框架/Flex 契约；manifest/paramsVersion/ports 未定；新增不是局部编辑 |
| body/几何契约 | 仅 `LubanCAD.BodySolid`；`BodyInfo` 无 kind；`bodyType` 仅 `SOLID|THIN`，`SURFACE 未实现` | 无 sheet-metal model 状态、sheet body、复合件、展开图、折弯行、型材库、切料表；声明层的 `sheet`/`curve` 词表不是运行时支持 |
| UI | ribbon `sheetMetalStart` 有 11 个子项（flange/hem/tab/bend/forming/loft/joint/corner/bendRelief/cornerBreak/endSheetMetal），`frame` 有 4 个子项（frameTrim/gusset/endCap/cutList）；全部走 gated 能力引导；注释明确 “无 SMJog/PCB 项” | 无 Jog、Flex PCB、Sheet Metal Table/Flat View、Forms Library、Modify Joint、Frame Profiles Library 入口；无对话框/选择器/表面板/展开视图/后端调用 |
| 后端/native | 公开架构文档称钣金/框架无内核通道；`ThickenSheet` 为 `blocked-license`；`ConvertSolidToSheet` 待暴露；无公开钣金/框架 RPC/DTO | 无 evaluator/状态机/表同步/展开推导/持久化；私有后端未检查，不作推断 |
| 显示 | iTwin 视口；无展开图、折弯表、切料表、flat 草图面 | 无 sheet body/展开图/折弯中心线/切线/Form 轮廓/Cut List 的显示与列表契约 |
| 测试/oracle | 无 1C-M 单元/契约/StandaloneDb/真栈证据；无示例/oracle | 24 文档七维证据为 0；无厚度/折弯角/展开长度/Cut List/profile oracle |

---

## 4. 许可评估

### 4.1 公开许可基线

- ACIS 授权仅 **Modeler + Polyhedra**；InterOp/healing/STEP/IGES/Parasolid 未授权，
  一律不接线；Delivery 无 STEP/IGES DLL
  （`KERNEL-BOUNDARIES.md:9-13,39-43`；`07-KERNEL-AND-NATIVE.md:140`）。
- `ThickenSheet` 是 `blocked-license`（InterOp 路径），且审计发现它仍是 PSBRep
  op16、经 `createBRepGeometry` 的 Thicken 暴露给 JS——这是 P0-09 的 fail-open
  点，必须原生入口 fail-closed 或编译期移除；1C-M 不得利用
  （`KERNEL-BOUNDARIES.md:39-40`；`07-KERNEL-AND-NATIVE.md:141,163`）。
- `ConvertSolidToSheet` 是 Modeler 但 “待暴露”；`SewBodies` 仅 pairwise 精确
  stitch，tolerant stitch 未授权（`KERNEL-BOUNDARIES.md:23`；
  `07-KERNEL-AND-NATIVE.md:82`）。
- 新 ACIS op 按 ADR-0021 协议：许可审计 → 原生 ctest → PSBRep op → editor IPC →
  backend evaluator → 真栈 → 示例批次（`KERNEL-BOUNDARIES.md:49-51`）。
- 公开评估：Sheet Metal / Frame 无内核通道；钣金整体 C
  （`07-KERNEL-AND-NATIVE.md:17,25,85`）。

### 4.2 操作分类（候选，不是法律意见）

| 操作组 | 公开证据 | 候选分类 | 需要证明 | 处置 |
|---|---|---|---|---|
| Sheet Metal Model — Extrude 创建 | Extrude 体是 Modeler、已用 | **Modeler* + App** | 授权 op + 折弯/展开路径 | Gate |
| Sheet Metal Model — Convert | `ConvertSolidToSheet` Modeler、待暴露 | **Modeler*，映射未证** | 许可审计 + ctest + 无 healing/tolerant stitch | Gate |
| Sheet Metal Model — Thicken | `ThickenSheet` blocked-license | **Blocked**，除非证明有授权替代 | 明确证明不走 `ThickenSheet` | Gate/Blocked |
| Flange/Hem/Bend/Jog | 无公开钣金 op/通道 | **Unknown** | 逐 op 探针 + 许可 | Gate/Defer |
| Tab/Form | 布尔 Modeler、已用；Form 是 tagged part | **App/拓扑** | 布尔 + 厚度绑定 + 边界规则 | Defer |
| Loft | Body Loft Modeler、已用（受限） | **Modeler*** | sheet loft/merge/unfold | Defer |
| Make Joint/Modify Joint | 无公开 op；joint 是表记录 + 几何 | **Unknown/App** | 折弯/rip 几何 + 稳定 joint 身份 | Gate |
| Corner/Bend Relief/Corner Break | 布尔/Blend/Chamfer Modeler、已用（受限） | **App/拓扑 + Modeler*** | 片体边语义/释放切除/冻结规则 | Plan/Defer |
| Table/Flat View/DXF-DWG | 无公开 unfold op；导出许可未知 | **Unknown** | 展开数学 + oracle + 导出许可 | Gate |
| Frame sweep/trim/gusset/end cap | Sweep/Boolean Modeler、已用（受限） | **App/拓扑** | profile sweep、miter/coped trim、多段连接 | Plan |
| Frame/Cut List 表；profile/forms 库 | 数据/库，无内核 | **Data** | 内容许可 | Defer |
| Flex PCB | 同钣金；PCB Studio/IDX 排除 | **Unknown/Blocked** | 钣金 gate + PCB 边界 | Defer |
| InterOp/healing/tolerant stitch/STEP | 未授权 | **Blocked/Excluded** | 不接线 | Blocked |
| DWG 导出 | 无公开许可声明 | **Unknown** | 法务/格式许可 | Gate |
| TrueForm 钣金 | TrueForm M0 私有 | 不适用 | 不作依赖 | Excluded |

### 4.3 必须 fail-closed 的操作/选项

1. 任何走到 `ThickenSheet` 的钣金/Flex 加厚路径 → `blocked-license`；原生/产品
   入口必须 fail-closed。
2. 需要 healing/tolerant stitch/InterOp 的 Convert → 失败，不得近似。
3. 任何 merge/rip/bend 需要 tolerant stitch 的场景 → 失败或禁用；公开只有精确
   `SewBodies`。
4. 需要曲面 healing 的 Coped Butt/miter trim → 未探针证明 Modeler 安全前失败。
5. 非 90° Butt joint → 强制 Edge joint 或拒绝（`ps-sheet-frame.md:69,358,411`）。
6. K/BA/BD 超范围 → 红色失败/提示；不得 clamp 或静默接受
   （`ps-sheet-frame.md:412-414`）。
7. Form 触到侧壁、卷壁、rip、joint、corner 边界 → 失败
   （`ps-sheet-frame.md:308-314`）。
8. Corner Break 后的接头 Type/Style 必须冻结；不得静默重写 joints
   （`ps-sheet-frame.md:399-403`）。
9. 不支持的展开（tangent/rolled/非圆柱折弯）→ 显式 blocked/approx，不得静默平展。
10. 歧义拓扑引用/未知 paramsVersion/schema → fail-closed；禁止最近匹配。
11. 预览/提交/表编辑不得假成功或静默 no-op。

### 4.4 法务/owner 待答问题（不宣称授权）

1. Modeler 许可是否覆盖钣金折弯/展开 API，还是 “Advanced Sheet Metal” 单独授权？
2. `ConvertSolidToSheet` 是否被授权产品使用？条件是什么？
3. 展开/unfold 是 ACIS API、自研算法还是单独授权能力？自研 unfold 是否有专利/
   许可约束？
4. DWG 导出是否有 writer/SDK 许可？DXF 是文本但仍需产品决策。
5. 能否发布含 AISC/ISO/ANSI/8020/AS 尺寸数据的型材库？标准与 Onshape 目录可能
   有单独权利；不得整库照抄。
6. 能否复用 Onshape Sheet Metal Forms Library？它是 Onshape 创建内容；默认不可，
   自建库。
7. 逐 op 许可 gate 由谁签（法务/内核 owner/两者）？答案为 unknown 时的停止条件？
8. 法务签字前能否公开把某 op 标为 “Modeler”？建议不能，只用 “candidate/unproven”。

---

## 5. 数据契约问题（消费 C1–C4，不修改它们）

### 5.1 Body kind vs 模型状态

- Onshape 钣金模型是可激活/停用状态，可含多个零件、展开图、折弯/接缝表
  （`ps-sheet-frame.md:66-67`）。当前只有 `BodySolid`，`BodyInfo` 无 kind。
- 决策：新增 `SheetMetalModel` 元素/特征 + body 成员关系，或 body kind，或两者；
  不得静默复用 `BodySolid`。Sheet Metal Model 是多体状态，不是单个 body。

### 5.2 折弯/接缝表

- 表是模型事实的投影：bend/rip/tangent 行、半径/角度/K/BA/BD、joint type/style、
  顺序；表编辑生成 Modify-joint 特征；Hem 行可移动不可编辑；Corner Break 后
  Type/Style 冻结（`ps-sheet-frame.md:376-384,405-415`）。
- 需要稳定行/joint ID、顺序语义、表↔特征双向同步；表不能成为第二事实源。

### 5.3 展开图：派生物还是特征

- Onshape 同步 folded/flat/table 三视图；Finish 后冻结展开图/表；展开图上可建
  草图与精简 Extrude（仅加/减料），不能复用 3D Extrude 特征
  （`ps-sheet-frame.md:66-67,405-425`；`ps-advanced-mbd.md:366`）。
- 建议：展开图是派生物，有显式快照/导出语义，不是第二模型事实源；必须定义
  可见性、undo、冷重开、flat sketch/extrude 所有权、DXF 导出。

### 5.4 Frame profile 引用/库

- Profile 草图必须位于**另一个 Part Studio**（可同文档），外部文档必须有 version；
  库用 Standard/Type/Profile 标签、公司/个人作用域、显式 `Update my library`、
  >3 层标签规则（`ps-sheet-frame.md:166-201`）。
- 需要 `ReferenceId`/`versionRef`、profile 目录、tab 级草图引用、内容许可。
  首切片只允许**同文档** profile Part Studio；外部文档/库引用后置。

### 5.5 Cut List / 复合件 / BOM

- Cut List 生成开放复合零件 + 表；Item/Qty/Length/Angle 1/Angle 2 不可覆盖；
  overrides 与 gusset/end-cap Description；`ui.compositePart` 当前 gated
  （`ps-sheet-frame.md:471-478`；`capabilities.ts:101`）。
- 决策：Phase 1 只做 Part Studio Cut List 表，Assembly BOM/结构化 BOM 留 Phase 2；
  Cut List 不是 PDM/Release 对象。

### 5.6 Configurations / variables / 材料

- 钣金厚度与折弯表值必须 config-aware；Form 模板要求 `thickness` config 变量
  （Type=Length）；Frame 型材有 Size/Configuration + `Generate`
  （`ps-sheet-frame.md:172-177,318-319`）。Configurations 当前 AML-0。
- 厚度是一等 Length 参数，不是显示值；材料身份/密度属 1C-B，1C-M 依赖材料/厚度
  契约，不建第二套材料系统。

### 5.7 稳定拓扑引用

- Flange/Bend/Corner/Relief/Form 输入是边、面、顶点、边对；C3 提案含
  face/edge/vertex，但 vertex 明确 unsupported。
- 需要稳定 joint ID（边对关系）、展开图面/边 ID、歧义 fail-closed；禁止最近匹配。

### 5.8 输出/端口 / undo / 序列化

- 钣金模型可含多 body/展开零件；Frame 可产生多段 body + 复合件；Cut List 加
  复合件。C2 只冻结端口信封与 `main`，多输出/DAG 属 D11；1C-M 不能假设多输出
  已可用。
- 激活/Finish、表编辑、joint 转换、Corner Break 必须是同一用户可见操作组；
  预览 folded/flat 均无副作用；失败零变更。
- 新 feature params/model state/bend table/flat pattern/body kind 需要
  `paramsVersion`、严格 schema、旧 fixture、可逆迁移、回滚；不批量重写；shared/
  backend/web 同批发布。

### 5.9 对 C1–C4/D11/D20 的依赖（不改变它们）

| 决策域 | 1C-M 问题 | 需要的结果 | 未决影响 |
|---|---|---|---|
| C1 manifest/paramsVersion | 封闭 21 类型如何加钣金/框架/Flex 条目/hash？ | C1/ARB 决策 | 规格/发布 |
| C2 端口/多输出 | 多 body/展开/复合件是否符合信封？ | C2/ARB 决策 | Cut List/Frame |
| C3 拓扑 | edge/face/vertex/joint 引用；顶点不支持 | C3 扩展 | 钣金/框架输入 |
| C4 typed tabs | 确认 Part Studio 内容无需新 tab kind；Variable Studio 可放厚度变量 | 书面确认 | 数据模型 |
| D11 DAG/多输出 | 钣金多体、Frame 多段 | D11 计划 | 执行器 |
| D20 undo/cache | 激活/Finish/表/展开图 | D20 切片 | 验收 |
| 1B 依赖 | Composite Part、Tag、feature configurations | 1B 交付 | Frame 完整性 |
| 1C-B 依赖 | 材料/密度/厚度元数据 | 1C-B 契约 | 质量/oracle |

---

## 6. 分阶段计划（Phase 1 候选顺序；现在不执行）

### 6.1 Phase 0.5 交付物

1. **本文**：23/24 范围核对、24 文档矩阵、差距、许可/数据问题。
2. 1C-M 范围决定（Owner-approved 2026-11-30）：24 文档 = 22 工具 + 2 数据库，
   Finish 纳入、库只算数据；Flex PCB 边界与首切片（Frame vs Sheet Metal）仍待决。
3. **Sheet Metal Subsystem ADR**：可激活模型状态、body 成员、折弯/接缝表、展开图、
   Finish 语义、稳定 joint ID、序列化/迁移。
4. **Frame Subsystem ADR**：profile 引用/库、路径连续、角覆盖、复合件、Cut List/
   BOM 边界。
5. 逐 op 内核/许可 gate 矩阵与探针计划：公开证据、未知项、私有 ctest 计划、
   停止条件、法务问题；公开只写脱敏结论。
6. 契约骨架：manifest/params/ports/topology 问题；不新增 FeatureType/schema。
7. 验收/oracle 计划：厚度、折弯角、展开长度、Cut List、profile 几何、负例。
8. 账本 v2 提案：`sheetMetal.*`/`frame.*`/`flexPcb.*` 行登记 `planned`/`blocked-*`；
   不用 `gated` 掩盖内核缺口。
9. Owner/RACI 与法务签字人；1C-M lead 当前 TBD。

### 6.2 首个实现切片：Frame core（Owner-approved direction；Wave 1）

**批准顺序**：首切片 = 同文档 profile Part Studio + 连续路径 + Frame + Frame Trim +
Gusset（可选）；Miter/Butt；不做库/外部文档/Cut List/Coped Butt；Merge tangent
segments 在 1B Composite Part 就绪前显式关闭。

**理由**：

- Frame 是扫掠**实体**：不需要新 body kind、展开图、折弯表、unfold 数学；钣金四者
  全需要，且无公开内核通道（`07:85`）。
- 可组合现有 Modeler 原语：Sweep/Loft body（已用，受限）与 Boolean（已用）
  （`KERNEL-BOUNDARIES.md:19-20`）；映射未证但比折弯/展开更接近现有能力。
- 提前解决 1C-M 必然要面对的数据问题：跨 Part Studio profile 引用、路径连续、
  段身份、多体输出、角覆盖、trim，后续 Cut List。
- 现有严格 oracle（body volume/centroid/bbox）可直接验证 frame 体，首切片不需要
  新的展开图 oracle（`STATUS-DEFINITIONS.md:53-60`）。
- 避免两个最难未知（折弯变形/unfold 与折弯表同步），直到 Sheet Metal ADR 与
  内核/许可 gate 关闭。
- 这与语料“先 Sheet Metal Model + Flange + Table/Flat View”的工作流建议不同
  （`03:233`）；那是 Onshape 理想流程，不是内核就绪度。owner 需裁决（1CM-D1）。

**首切片约束**：

- Profile 与 path 必须在**不同 Part Studio**（Onshape 硬规则；
  `ps-sheet-frame.md:166-169`）；同 Part Studio 拒绝。
- 只支持同文档；外部文档/库 profile 等引用/版本契约。
- 路径必须连续；可来自草图曲线/顶点/边/面。
- **Merge tangent segments** 默认开会生成复合件（`ps-sheet-frame.md:95,180`），
  而 `ui.compositePart` gated；Wave 1 要么等 1B Composite Part，要么显式关闭并
  记录 parity 缺口；不得伪造复合件。
- 不做 Cut List；不做 Coped Butt；不做库/End cap/Tag 依赖的对齐点（Tag gated，
  只用默认居中）。
- 首切片证明：跨 Part Studio 草图引用、profile/path 分段、Miter/Butt 修剪、
  多体输出、Gusset 布尔、零件列表身份、回滚/undo/冷重开；**不证明**钣金、展开图、
  折弯表、Cut List、库。

### 6.3 后续波次

| 波次 | 范围 | Gate/原因 |
|---|---|---|
| **1** | Frame core：Frame + Frame Trim + Gusset；同文档 profile；Miter/Butt；merge 关闭直到 Composite Part | 无新 body kind；内核风险最低；验证引用/路径/多体 |
| **2** | Frame 完整：End cap、Cut List + overrides、复合件、profile 库（同文档→跨文档）、Coped Butt | 需 1B Composite Part/Tag/config、C2 多输出、BOM 边界、内容许可 |
| **3** | Sheet Metal Model（先 Extrude-only）+ Flange + Table/Flat View + Finish | 需 sheet-metal body/state、折弯表、展开图 oracle、内核/许可；Convert/Thicken gated |
| **4** | 钣金 joint/relief：Make Joint、Bend、Jog、Hem、Tab、Corner、Bend Relief、Modify Joint、Corner Break | 需 Wave 3 身份/表/展开；Corner Break 最后 |
| **5** | Sheet Metal Form、Loft、Forms Library；Flex PCB Model/Finish | Form 库内容许可；Flex 随钣金；PCB Studio/IDX 排除 |
| **Excluded/Deferred** | Convert 直到 `ConvertSolidToSheet` + 无 healing + 许可；Thicken blocked；DXF/DWG 直到许可；Drawing flat view；Assembly BOM/PDM；导入钣金；TrueForm 钣金 | 不宣称 parity |

### 6.4 前置条件与 gate

- Phase 0.5 Exit Gate；1C-M owner/lead/法务签字；owner 范围决策。
- C1 manifest/paramsVersion 封闭集扩展；C2 端口/多输出信封；C3 拓扑引用；C4 typed
  tabs；D11 DAG；D20 undo/预览/持久化。
- 1B Composite Part、Tag、feature configurations；1A 稳定草图/区域身份；1C-B 材料/
  厚度元数据。
- 逐 op 内核/许可探针（私有 ctest）与停止条件；ADR-0021 协议前不接线。
- 厚度/折弯/展开长度/Cut List/profile 几何 oracle；独立 Onshape oracle。
- 账本 v2 逐工具行；MCP manifest-first 骨架；旧 fixture/迁移/回滚计划。

### 6.5 非目标

- Phase 0.5 不实现 1C-M；不新增 FeatureType/schema/UI/账本。
- 不做 PCB Studio/Rigid-Flex/IDX/CAM/PCB。
- 不做 Drawing Flat Pattern View/Cut List Table；不做 Assembly BOM/PDM/Release。
- 不做 InterOp 导入/修复；不用 `ThickenSheet`/`ReplaceFace`/`DeleteFaces` 捷径。
- 不依赖 TrueForm 钣金；不建第二内核。
- 不宣称 Onshape parity/full；不宣称实时协同。

### 6.6 Phase 1 vs 后续 PDM/BOM

Phase 1 可含 Part Studio Cut List 表与 flat view；不含 Assembly BOM、结构化 BOM、
Release/PDM、where-used、Drawing flat-pattern view。Cut List 生成复合件 + 制造表，
不是 BOM/PDM 对象；材料库属 1C-B；Drawing flat pattern 属 Phase 2+；Assembly BOM/
PDM 属 Phase 2+。该边界必须写入 MCP 规格，避免把 “Cut List” 当 BOM 工具。

---

## 7. Owner / RACI（建议；具体人名 TBD）

| 角色 | RACI | 1C-M 职责 |
|---|---|---|
| 产品 owner | **A**（范围/宣称） | 批准 23 vs 24、首切片、排除、公开措辞 |
| 技术负责人 | **A**（1C-M 范围/退出）/ R（任命 lead） | 任命 1C-M lead；拥有退出/风险/资源 |
| 总架构师 | **A/R**（ADR/契约） | 1C-M ADR、body/表/展开图/库契约、C1–C4 对齐 |
| 1C-M lead（TBD） | **R**（日常） | 规格、探针、证据、排期、内核/法务对接 |
| WS1（草图/身份） | **R**（边/顶点/joint 引用）/ C | 稳定 ID、TopologyRef 扩展、歧义守卫 |
| WS2（特征平台） | **R/A**（manifest/端口/DAG） | manifest/params、ports、表↔特征执行、undo/预览 |
| WS3（数据平台） | **R**（模型/body/展开图/库数据）/ C | body/model 状态、序列化、版本引用、BIS/schema |
| WS4（验证/账本） | **R**（oracle/证据） | 逐工具账本行、厚度/折弯/展开/Cut List/profile oracle |
| WS5（平台安全） | **C** | 1C-M 触及写/信任边界时的 ACL/lease/审计 |
| 内核 owner/native | **R/A**（内核事实） | ACIS 探针/ctest、许可审计输入、脱敏公开结论 |
| 法务/合规 | **A**（许可）/ C | Modeler/Polyhedra vs 钣金/展开/DWG/内容许可 |
| ARB | **A**（ADR/契约）/ C | 批准 ADR、manifest/端口/拓扑变更 |
| P2/P3 | **C** | 消费契约；不改 shared/schema |

> 公开文档不写具体人名；1C-M lead 与法务签字人当前 **TBD**（1CM-D11）。

---

## 8. 验收与 oracle 计划

### 8.1 七维验收（逐工具）

| 维度 | 1C-M 验收 | 当前证据 |
|---|---|---|
| ① UI/live | 字段顺序/缺省/禁用态/菜单与 Onshape 一致；无假控件；未完成前 gated | **Not run** |
| ② 契约 | manifest/paramsVersion/schema/ports；未知版本/键 fail-closed；hash 对齐 | **Not run** |
| ③ 后端 | 预览/提交/更新/抑制/删除；失败零变更；sheet body/展开图/复合件 | **Not run** |
| ④ 内核 | 逐 op ctest；厚度/折弯角/展开长度/profile 几何；folded 与 flat 质量属性 | **Not run** |
| ⑤ 事务/undo | 激活/Finish、表编辑、Corner Break 同一用户可见操作；undo/redo/push；冷重开 | **Not run** |
| ⑥ 测试 | 单元 + 契约 + StandaloneDb + 真栈 e2e；不得 jsdom-only | **Not run** |
| ⑦ 示例/oracle | 至少一个受影响示例 strict 或明确 blocked；独立 Onshape oracle | **Not run** |
| 负例 | 非 90° Butt；Corner Break 冻结；Form 边界；同 Part Studio profile；Cut List 不可覆盖列；K/BA/BD 超范围；Finish 不改展开；歧义引用 | **Not run** |
| 性能 | 可选 p50/p95；无数据不宣称 | **Not run** |

### 8.2 Oracle 细节

- **折叠钣金**：逐 body volume/centroid/bbox（现有严格 oracle）、采样点厚度、折弯
  半径/角度/数量；容差由 WS4/ARB 定义。
- **展开图**：展开长度、折弯线位置、blank 面积/周长/bbox、折弯数、DXF 实体数/
  layers、Form 轮廓/中心标记；公开无严格展开图 oracle，必须先定义。
- **Cut List**：Qty/Length/Angle 1/Angle 2 对独立段几何；不可覆盖列行为；override
  行为。
- **Frame**：逐段 volume/centroid/bbox、profile 截面积、路径长度、方向、Gusset/
  End cap 零件身份、复合件分组。
- **Flex PCB**：同钣金 + K 默认 0/0.5 + unfold all/selected/none 语义。
- 现行公开严格 oracle 只覆盖 body volume/centroid/bbox；厚度/折弯/展开/Cut List/
  profile 的 strictness 未定义，需 WS4/ARB 决策（1CM-D9）。

### 8.3 测试与回滚

- **本文**：无栈、e2e、ctest、live Onshape；所有证据 Not run。私有探针获批后只在
  私有内核仓；公开只写脱敏 pass/fail/blocked 指针。
- **实现测试**：单元 + 契约 + StandaloneDb + 真栈 e2e；冷重开；undo/redo；push/ack；
  失败零变更；负例矩阵。
- **回滚**：禁用/移出 manifest；保留旧几何；native 回退到已知良好 op；feature/
  capability flag 默认关；不批量迁移；旧 fixture 可读；schema/body-kind 变更必须
  先有可逆迁移，否则不发布。
- **不自证**：独立 Onshape oracle；近似几何不得 strict。

---

## 9. 风险

| ID | 风险 | 严重度 | 缓解 | Owner |
|---|---|---|---|---|
| R1 | 钣金/框架无内核通道，工具被阻塞 | High | 逐 op 探针；Frame 先行；显式 blocked 行 | 内核 owner |
| R2 | 许可模糊（Modeler vs 钣金/展开/DWG/内容） | High | 逐 op 法务签字；签字前不宣称 | 法务 |
| R3 | 无 body/model/展开图/折弯表数据模型 | High | 规格冻结前完成子系统 ADR | 总架构师/WS3 |
| R4 | 接头/折弯身份与表↔特征同步 | High | 稳定 joint ID；单操作组；负例 | WS1/WS2 |
| R5 | 展开/unfold/oracle 未证 | High | 独立 oracle；fail-closed；approx 显式 | WS4/内核 |
| R6 | Frame 型材库/跨文档版本/内容许可 | High | 同文档先行；版本 pin；自有/授权库 | WS3/法务 |
| R7 | Cut List/复合件/BOM 范围蔓延 | Medium/High | Phase 1 只做 Part Studio 表；BOM Phase 2 | 产品 owner/WS3 |
| R8 | 语料/UI/范围不一致（Jog/PCB/Table/Finish） | Medium | 修正 24 文档范围；账本 v2；不用 gated 隐藏 | WS4 |
| R9 | 公私证据边界；复制 Onshape 内容 | High | 脱敏指针；不复制库 | 总架构师/法务 |
| R10 | Gate/资源/owner 未分配；1C-M 无人 | Medium/High | 任命 lead；1C-M 独立；不勾 Gate | 技术负责人 |

---

## 10. 待决事项（1CM-D1 计数/首切片与 Phase A/B 方向已决；其余待登记）

| ID | 决策 | Owner | 需要时点 | 阻塞 |
|---|---|---|---|---|
| **1CM-D1（计数/首切片已决 2026-11-30）** | 范围计数：24 文档 = 22 工具 + 2 数据库；Finish 纳入；库算数据；首切片 = Frame core（Owner-approved）。仍待决：Flex PCB 边界细节、后续波次、排除清单 | 产品 owner + 技术负责人 | 已决（计数/首切片）；W5（其余） | 全部 |
| **1CM-D2** | 逐 op 内核/许可策略：Convert、Thicken、bend/unfold、精确缝合、DWG；探针与停止条件 | Owner + 法务 + 内核 owner | W5 | 全部钣金 |
| **1CM-D3（方向已决 2026-11-30）** | 钣金数据模型：model state/body kind/多体成员；展开图表示；序列化 | 总架构师 + WS3 + WS2 | W6 | 钣金 |
| **1CM-D4（方向已决 2026-11-30）** | 折弯/rip/joint 表契约；稳定 joint ID；Modify-joint 同步；Corner Break 冻结 | WS2 + WS4 + ARB | W6 | 钣金编辑 |
| **1CM-D5（方向已决 2026-11-30）** | 展开图契约：派生物 vs 特征；可见性；flat sketch/extrude；导出；冷重开 | WS2 + WS3 + WS4 | W6 | 表/展开/导出 |
| **1CM-D6（方向已决 2026-11-30）** | Frame profile 引用/库契约；公司/个人作用域；版本 pin；内容许可 | WS3 + 法务 + ARB | W6 | Frame 完整性 |
| **1CM-D7（方向已决 2026-11-30）** | Cut List/复合件/BOM 边界；merge-tangent/composite 依赖；Phase 1 vs Phase 2 | 产品 owner + WS3 + ARB | W6 | Cut List/Frame |
| **1CM-D8** | FeatureType/manifest 封闭集扩展；ports/多输出；拓扑引用；typed tabs（C1–C4、D11） | WS2 + ARB | W6 | 规格/实现 |
| **1CM-D9（方向已决 2026-11-30）** | 验收/oracle：厚度、折弯角、展开长度、Cut List、profile 几何、容差 | WS4 + 1C-M lead | W6 | Wave 1 |
| **1CM-D10** | undo/预览/持久化（D20）覆盖激活/Finish/表编辑/展开图 | WS2 + WS3 | W7 | 验收 |
| **1CM-D11** | 1C-M lead/团队/RACI/法务签字人；资源计划 | 技术负责人 | W5 | 全部 |
| **1CM-D12（宣称方向已决 2026-11-30）** | 公开宣称/排除：保持 gated/planned/blocked；不宣称 Onshape parity；不宣称 PDM/BOM | 产品 owner | W5 | 宣称 |

> 编号为本文建议，尚未登记到正式决策册/ARB 包；正式编号以登记结果为准。

---

## 11. 回滚与不宣称

- **回滚**：本文为纯文档，无运行代码；删除/替换本文不影响产品。未来实现必须
  保持“禁用工具/类型即回滚、保留旧几何、不批量迁移”的原则。
- **不宣称**：
  - 不宣称 1C-M 已开工、已实现或已验收；24 文档七维证据为 0。
  - 不宣称任何 op 已获 Modeler 授权；所有 “Modeler*” 是待证假设。
  - 不宣称 sheet body/展开图/折弯表/复合件/Cut List/型材库已可用。
  - 不宣称 DWG/DXF/STEP/InterOp/healing/PCB Studio 能力。
  - 不把本文当作 ADR/实现/ARB 批准；1CM-D1 计数/首切片与 Phase A/B 方向
    （D3–D7/D9/D12 宣称）已获 Owner 批准；Flex 边界/后续波次及
    1CM-D2/D8/D10/D11 仍待决。
  - 不勾 G0/G1/G2/G3 或 Phase 0.5 Exit Gate。

---

## 12. 公开证据与未知项

### 12.1 主要公开依据

| 依据 | 用途 |
|---|---|
| `docs/architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md:125-133,143-147` | 1C 纳入/只规划；23 主题原文 + 2026-11-30 计数勘误；Drawing/PCB 排除 |
| `docs/architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md:58-66` | 1C-M 交付与“不实现” |
| `docs/architecture/PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md` | 同批规划格式/决策编号风格 |
| `docs/research/onshape-help-analysis/sections/ps-sheet-frame.md:5-9,15-16,66-99` | 23 主题/15-6-2；Finish 不在本组；钣金/框架对象模型 |
| `.../ps-sheet-frame.md:116-160` | Sheet Metal Model/Convert/Extrude/Thicken/K/释放/卷壁规则 |
| `.../ps-sheet-frame.md:166-201` | Frame profile/path/corner/library 规则 |
| `.../ps-sheet-frame.md:203-336` | 附加工具/Flange/Hem/Tab/Bend/Jog/Form/Forms Library |
| `.../ps-sheet-frame.md:338-403` | Loft/Make Joint/Corner/Bend Relief/Modify Joint/Corner Break |
| `.../ps-sheet-frame.md:405-492` | Table/Flat View/Flex/Frame Trim/Gusset/End cap/Cut List/Profile Library |
| `docs/research/onshape-help-analysis/sections/ps-advanced-mbd.md:58,364-368` | Finish Sheet Metal Model 独立主题（第 24 文档） |
| `docs/research/onshape-help-analysis/01-PRODUCT-SURFACE.md` | 23 主题摘要/默认值 |
| `docs/research/onshape-help-analysis/02-CAPABILITY-GAP.md` | 当前 gated/excluded、缺失行 |
| `docs/research/onshape-help-analysis/03-DOC-DERIVED-REQUIREMENTS.md:233,245,299-302,347` | 工作流优先级；PCB 边界；规则；live 冲突 |
| `docs/architecture/MODELING-CAPABILITY-MATRIX-2026-11-30.md:151,156` | F-11 AML-0；configurations AML-0 |
| `docs/parity/capability-ledger.json` | 126 行、`full=0`、`ui.sheetMetal`/`ui.frames` gated |
| `docs/parity/STATUS-DEFINITIONS.md:22-28,53-60` | 七维定义；strict 仅 volume/centroid/bbox |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:250,449-452,467-497` | 21 FeatureType；`SOLID\|THIN`；仅 BodySolid、无 kind |
| `docs/architecture/FEATURE-MANIFEST-V0.md:57,76,121-125` | 封闭 21 类型；新增必须先有条目 |
| `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts:101-102,124-125` | sheetMetal/frames/compositePart/tag gated |
| `luban-cad/apps/web/src/modules/part-studio/ribbon/ribbon-registry.ts:754-786` | 4 frame + 11 sheet-metal 子项；无 Jog/PCB/table |
| `docs/parity/KERNEL-BOUNDARIES.md:9-13,19-35,39-43,47-52` | Modeler+Polyhedra；op 边界；ThickenSheet blocked；sheet metal/frame 排除；ADR-0021 |
| `docs/research/lubancad-architecture-assessment/07-KERNEL-AND-NATIVE.md:17,25,82,85,140-141,163` | 钣金 C；无内核通道；精确缝合；Thicken fail-open |
| `docs/architecture/G2-DECISION-PACKAGE-C1-C4-2026-12.md` | C1–C4 envelope/params/TopologyRef/tabs 依赖 |
| `docs/architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md` | 分层/身份/契约/undo/invariants |

### 12.2 Unknown / Not run

| 项 | 状态 | 需确认者 |
|---|---|---|
| 私有 ACIS 暴露矩阵/逐 op ctest | **Unknown / 未检查** | 内核 owner（私有证据；公开只写脱敏结论） |
| Modeler 是否覆盖钣金/展开/Convert/DWG | **Unknown** | 法务 + 内核 owner |
| 23 vs 24 范围与 Finish 纳入 | **未决** | 产品 owner + 技术负责人 |
| 钣金 model/body/展开图/折弯表数据模型 | **Unknown / 未实现** | 总架构师 + WS3 + WS2 |
| joint/折弯表身份与表↔特征同步 | **Unknown** | WS1/WS2/ARB |
| 展开/unfold 算法与严格 oracle | **Unknown / 未运行** | WS4 + 内核 owner |
| Frame 型材库内容许可 | **Unknown** | 法务 |
| Cut List/复合件/BOM 边界 | **未决** | 产品 owner + WS3/ARB |
| C1–C4/D11/D20 对 1C-M 的支持 | **未冻结** | WS2/ARB |
| 任何栈/e2e/ctest/live Onshape | **本轮未运行** | 未来获批工作 |
| 任何 FeatureType/UI/schema/账本变更 | **未做** | 未来获批工作 |
| 私有 backend/native 内部 | **未检查** | 不作推断 |

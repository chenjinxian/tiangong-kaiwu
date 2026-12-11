# W0-A Onshape 1:1 草图证据 Checklist（2026-12-08）

> 状态：**生成物 / Planning；不是 Gate、不是能力 full、不是实现授权。**
> 来源：`docs/parity/phase1-parity-matrix.json`（145 行；本表只列 `SK-*` 70 行）。
> 规范：Onshape live 1:1；Help 只作补充；FreeCAD 只作实现参考。
> 不要手工改本表的状态列：更新矩阵 JSON 的 `onshapeEvidence`/`acceptanceStatus`，
> 然后运行 `node scripts/parity/build-onshape-w0a-checklist.mjs` 重新生成。

## 0. 使用规则

- 证据状态生命周期：`not-collected → captured → reviewed → accepted`；只有 `accepted` 可支撑 `F`。
- 原始 DOM/截图/行为 trace/几何 oracle 留私有仓；本表/JSON 只放脱敏指针。
- 每行至少采：入口/默认态 → 选项/分支 → 预览 → 提交/取消 → 失败 → undo/重做 → 树/持久化。
- 无法采集时登记 `blocked-evidence`（原因/替代），**不得用 FreeCAD 补洞**。
- `accepted` 不等于 `F`：仍需玄镜 E0–E5（E3 UI/行为、E4 几何、E5 失败/undo/冷开）。

### 首批优先级（FreeCAD 无等价/缺口，必须 live）

`SK-C08` 椭圆、`SK-C09` 椭圆弧、`SK-C13` conic、`SK-C18` 控制点、`SK-C20` 文本、
`SK-K10` 法向、`SK-K14` 曲率、`SK-K15` flow、`SK-K16` 自动推断、`SK-D05` 弧长、
`SK-D06` 样条点间距、`SK-D07` 草图到平面、`SK-D08` 中心线、`SK-G02` 约束管理器、
`SK-G03` Profile inspector、`SK-G06` 拖拽、`SK-G07` accept-as-driven、`SK-G11` v2 持久化。

## 1. 进度总览

| 家族 | 行数 | not-collected | captured | reviewed | accepted |
|---|---:|---:|---:|---:|---:|
| 草图创建实体（21） | 21 | 19 | 0 | 2 | 0 |
| 草图编辑工具（10） | 10 | 10 | 0 | 0 | 0 |
| 草图约束（18） | 18 | 15 | 0 | 3 | 0 |
| 草图尺寸（10） | 10 | 10 | 0 | 0 | 0 |
| 草图诊断/生命周期（11） | 11 | 11 | 0 | 0 | 0 |
| **合计** | **70** | **65** | **0** | **5** | **0** |

## 草图创建实体（21）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|
| [ ] | SK-C01 | Line | U（Sketch.Line） | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C02 | Midpoint line | U（Sketch.Midline） | B | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C03 | Rectangle (corner) | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C04 | Center rectangle | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C05 | Aligned rectangle | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C06 | Circle (center) | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C07 | Circle (3-point perimeter) | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C08 | Ellipse | M（gated） | A | 椭圆：激活/三点或中心+轴序列、默认长/短轴、预览、约束/推断、DOF、退化（零轴/重合焦点）、编辑/重开。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C09 | Elliptical arc | M（gated） | A | 椭圆弧：激活、起点/终点/方向、参数范围、约束/推断、退化、编辑/重开。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C10 | Arc (3-point) | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C11 | Center arc | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C12 | Tangent arc | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C13 | Conic | M（gated；shared 无 conic kind） | D | 圆锥曲线：Onshape conic 定义/控制点/rho、选择序列、默认、预览、约束/推断、退化/失败；FreeCAD 无 conic，必须 live。 | reviewed / not-started | OS-LIVE-SK-C13-01 | OS-UI, OS-DEF, OS-BEH, OS-GEO |
| [ ] | SK-C14 | Polygon (inscribed) | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C15 | Polygon (circumscribed) | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C16 | Spline | U（v1 4 控制点） | A | 样条：控制点数量/阶数、切线手柄、闭合/周期、预览、约束、编辑/重开。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C17 | Bezier | U | B | Bezier：最大阶数（Onshape 规则）、控制点、闭合限制、预览、编辑、失败提示。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C18 | Spline control point | M（gated） | B | 样条控制点创建模式：入口、控制点/切线、与普通样条差异、默认、编辑；FreeCAD 仅参考。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C19 | Point | U | A | 工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |
| [ ] | SK-C20 | Text | M（gated；需字体轮廓引擎） | D | 文本：文本对话框、字体/大小/对齐/方向、250 字符限制、轮廓/求解行为、放置/编辑、失败；FreeCAD 无等价，必须 live。 | reviewed / not-started | OS-LIVE-SK-C20-01 | OS-UI, OS-DEF, OS-BEH, OS-GEO |
| [ ] | SK-C21 | Slot | U（多模式） | A | 槽：直线/弧/线链/混合/整圆等模式、选择序列、默认宽度、约束/尺寸、退化、编辑。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-GEO |

## 草图编辑工具（10）

> 必采证据类型：OS-UI / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|
| [ ] | SK-E01 | Trim | U | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E02 | Extend | U | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E03 | Split | U | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E04 | Offset | U | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E05 | Fillet | U | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E06 | Chamfer | U | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E07 | Mirror | U | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E08 | Linear/Circular Pattern | U（独立副本，非参数化关系） | B | 草图阵列：线性/圆周、实例数/间距/角度/closed、>10 预览规则、参数化关系（是否可编辑实例）、undo；FreeCAD 独立副本不是规范。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E09 | Transform (move/rotate/scale) | U | B | 变换：平移/旋转/缩放、基点/轴、副本/原对象、约束/尺寸、undo。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-E10 | Use/Project | U（use/projection） | A | 选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR / OS-GEO |

## 草图约束（18）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|
| [ ] | SK-K01 | Coincident | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K02 | Concentric | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K03 | Parallel | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K04 | Tangent | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K05 | Horizontal | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K06 | Vertical | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K07 | Perpendicular | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K08 | Equal | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K09 | Midpoint | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K10 | Normal | M（gated） | D | 法向：可选实体/曲线、选择顺序、glyph、求解/诊断、失败；FreeCAD 无等价，必须 live。 | reviewed / not-started | OS-LIVE-SK-K10-01 | OS-UI, OS-DEF, OS-BEH |
| [ ] | SK-K11 | Pierce | U（line/arc；spline/ellipse fail-closed） | B | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K12 | Symmetric | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K13 | Fix | U | A | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K14 | Curvature | M（gated） | D | 曲率：连续条件/G1-G3、可选实体、glyph、求解/诊断、失败；FreeCAD 无等价，必须 live。 | reviewed / not-started | OS-LIVE-SK-K14-01 | OS-UI, OS-DEF, OS-BEH |
| [ ] | SK-K15 | Flow | M（gated） | D | Flow：连续/流条件、可选实体、glyph、求解/诊断、失败；FreeCAD 无等价，必须 live。 | reviewed / not-started | OS-LIVE-SK-K15-01 | OS-UI, OS-DEF, OS-BEH |
| [ ] | SK-K16 | Auto inference/auto constraints | P（仅 1.0mm 端点焊接） | B | 自动推断：触发条件（水平/垂直/相切/重合/等长/中点等）、吸附提示、Shift 抑制、自动约束设置、关闭后差异、provenance。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K17 | Intersection | M（gated） | B | 交点：选择两条曲线/边、生成点/约束、外部引用、失败/退化、glyph。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |
| [ ] | SK-K18 | Quadrant（椭圆/圆弧象限点） | M（catalog 无 Quadrant kind） | D | 可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR |

## 草图尺寸（10）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|
| [ ] | SK-D01 | Linear/distance | U/P | A | 拾取序列、值输入、单位、负值、表达式、放置、驱动/从动、公差/精度。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D02 | Angle | U | A | 拾取序列、值输入、单位、负值、表达式、放置、驱动/从动、公差/精度。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D03 | Radius | U | A | 拾取序列、值输入、单位、负值、表达式、放置、驱动/从动、公差/精度。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D04 | Diameter | U | A | 拾取序列、值输入、单位、负值、表达式、放置、驱动/从动、公差/精度。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D05 | Arc length | M | B | 弧长：拾取、值/单位/负值、放置、驱动/从动、过定义。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D06 | Spline point spacing | M | D | 样条点间距：点对选择、值/单位、驱动/从动、放置、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D07 | Sketch-to-plane | M | D | 草图到平面：选择草图实体/平面、值/单位/负值、驱动/从动、放置。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D08 | Centerline | M | B | 中心线尺寸：中心线创建/选择、尺寸行为、驱动/从动、放置。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D09 | Horizontal/vertical/min-distance variants | U/P | A | 拾取序列、值输入、单位、负值、表达式、放置、驱动/从动、公差/精度。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | SK-D10 | Driven/driving + tolerance/units/negative rules | P | A | 驱动/从动+公差/单位/负值：9 类尺寸的驱动切换、单位显示、负值规则（距离/角度/线长/样条 vs 弧/半径/直径）、公差 UI、过定义自动转从动。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## 草图诊断/生命周期（11）

> 必采证据类型：OS-UI / OS-BEH / OS-ERR

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|
| [ ] | SK-G01 | DOF/Fully/Under/Over 展示 | P（仅颜色/status，无面板） | A | DOF 展示：欠/全/过颜色、状态文字、图标、选择联动、空草图。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G02 | Constraint manager（Type/Mode/Status） | M | A | Constraint manager：列/Type/Mode/Status 过滤、选择/删除/重命名、驱动/从动/虚拟空间、与 3D 选择联动。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G03 | Profile inspector / open loops | M | B | Profile inspector：未闭合环/开放顶点、zoom/select、修复、与草图区域关系。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G04 | Conflict/redundant/partial redundant 定位 | P（仅 status；无完整诊断） | A | 冲突/冗余/部分冗余：文案、颜色、定位、选择、删除/修复/转从动、过定义整体行为。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G05 | Auto-inference/auto-constraint on draw/drag | P（1.0mm 焊接；无完整推断） | B | 绘制/拖拽自动推断：触发条件、接受/拒绝、Shift 抑制、自动约束 provenance、关闭后差异。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G06 | Drag solving（拖拽时连续求解） | P（客户端预览 + 一次整表提交） | A | 拖拽求解：哪些点/线/圆/弧移动、约束保持、预览帧、失败/回弹、松开一次 undo、取消。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G07 | Accept-as-driven | M | D | Accept-as-driven：过定义 UI、接受为从动、驱动↔从动切换、删除/修复、负值/单位/表达式；FreeCAD 无等价，必须 live。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G08 | Session grouping/undo/cancel | P（逐工具事务；取消不回滚子工具） | A | 会话分组/undo/取消：连续绘制/约束/尺寸/拖拽的 undo 粒度、取消草图是否回滚子工具、完成草图、重开。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G09 | Variables/expressions/units | U/P（v1 算术；v2 单位感知但草图尺寸未持久表达式） | A | 变量/表达式/单位：变量表/Variable Studio、#引用、单位/函数/幂、错误、跨 scope、配置叠加。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G10 | External refs/projection | U/P（fail-closed；同文档） | A | 外部引用/投影：模型边/面/平面、Use/Project、版本 pin、缺失/重选、方向翻转、更新。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |
| [ ] | SK-G11 | v2 design/persist/edit batch | S（default off；隔离真栈 PASS） | C | v2 设计/持久化/编辑批：Onshape 的编辑/重开/undo/版本行为作为参照；XJ v2 切片需真实栈证据；不要用 FreeCAD 默认替代。 | not-collected / not-started | — | OS-UI / OS-BEH / OS-ERR |

## 2. W0-A 完成条件

- 70 行全部至少 `reviewed`；准备进入 `F` 评审的行必须 `accepted`。
- 每行有脱敏 pointer；blocked 行有原因/替代/owner 裁决。
- 关键缺口（conic/text/normal/curvature/flow/accept-as-driven/drag/inference/尺寸族）
  必须有 live 证据，不能以“FreeCAD 也没有/FreeCAD 这样做”作为理由。
- 通过后仍需玄镜 E0–E5 证据；W0-A 只证明“规范已采集/复核”，不证明实现完成。

## 3. 生成与校验

```bash
node scripts/parity/build-onshape-w0a-checklist.mjs
node scripts/parity/verify-phase1-parity-matrix.mjs
```

> 本表不是能力账本；`accepted` 不等于 `F`；Gate/Stage/release 不变。


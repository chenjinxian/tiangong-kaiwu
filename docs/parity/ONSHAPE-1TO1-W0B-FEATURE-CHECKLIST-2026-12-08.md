# W0-B Onshape 1:1 特征证据 Checklist（2026-12-08）

> 状态：**生成物 / Planning；不是 Gate、不是能力 full、不是实现授权。**
> 来源：`docs/parity/phase1-parity-matrix.json`（145 行；本表只列 `F-*` 53 行）。
> 规范：Onshape live 1:1；Help 只作补充；FreeCAD 只作实现参考。
> 不要手工改本表的状态列：更新矩阵 JSON 的 `onshapeEvidence`/`acceptanceStatus`，
> 然后运行 `node scripts/parity/build-onshape-w0b-checklist.mjs` 重新生成。

## 0. 使用规则

- 证据状态：`not-collected → captured → reviewed → accepted`；只有 `accepted` 可支撑 `F`。
- 每行至少采：入口/默认态 → 选项/分支/端条件 → 预览 → 提交/取消 → 失败 → undo/重做 → 树/body/持久化。
- 原始 DOM/截图/行为 trace/质量属性留私有仓；本表/JSON 只放脱敏指针。
- 无法采集登记 `blocked-evidence`；**不得用 FreeCAD 补洞**。
- `accepted` 不等于 `F`：仍需玄镜 E0–E5（E2 真栈、E3 UI/行为、E4 几何、E5 失败/undo/冷开）。

### 首批优先级（FreeCAD 无等价/结构缺口）

`F-2-05` Thicken、`F-2-06` Enclose、`F-3-02` Face Blend、`F-3-05` Body Draft、
`F-4-01` Rib、`F-4-04` External Thread、`F-5-03` Curve Pattern、`F-6-*` Wrap/Emboss/Decal、
`F-7-03/04/05` Move/Replace/Modify、`F-9-*` Derived/Query/Composite/Tag、
`F-10-*` 曲面/曲线、`F-11-*` 钣金/框架/Flex、`F-12-*` MBD/材料/表格、
`F-16-01` Configurations。

## 1. 进度总览

| 家族 | 行数 | not-collected | captured | reviewed | accepted |
|---|---:|---:|---:|---:|---:|
| F-1 特征框架 / 树 | 1 | 1 | 0 | 0 | 0 |
| F-2 基础造体（Extrude/Revolve/Sweep/Loft/Thicken/Enclose） | 6 | 6 | 0 | 0 | 0 |
| F-3 Blend / Draft（Fillet/Face Blend/Chamfer/Draft/Body Draft） | 5 | 5 | 0 | 0 | 0 |
| F-4 壁 / 孔 / 螺纹（Rib/Shell/Hole/External Thread） | 4 | 4 | 0 | 0 | 0 |
| F-5 Pattern / Mirror / Boolean / Split / Transform | 7 | 7 | 0 | 0 | 0 |
| F-6 Wrap / Emboss / Decal | 3 | 3 | 0 | 0 | 0 |
| F-7 直接编辑（Delete Part/Face、Move/Replace Face、Modify Fillet） | 5 | 5 | 0 | 0 | 0 |
| F-8 构造 / 参考（Plane/Helix/Mate Connector） | 3 | 3 | 0 | 0 | 0 |
| F-9 参数化复用（Derived/Variable/Query/Composite/Tag/Custom） | 6 | 6 | 0 | 0 | 0 |
| F-10 曲面 / 曲线 | 2 | 2 | 0 | 0 | 0 |
| F-11 钣金 / 框架 / Flex PCB | 3 | 3 | 0 | 0 | 0 |
| F-12 MBD / 材料 / 外观 / 表格 | 3 | 3 | 0 | 0 | 0 |
| F-13 选项 / 端条件 | 1 | 1 | 0 | 0 | 0 |
| F-14 输出 / ports / 多 body | 1 | 1 | 0 | 0 | 0 |
| F-15 特征状态 / 重建 | 1 | 1 | 0 | 0 | 0 |
| F-16 Configurations | 1 | 1 | 0 | 0 | 0 |
| F-17 Custom Features / FeatureScript | 1 | 1 | 0 | 0 | 0 |
| **合计** | **53** | **53** | **0** | **0** | **0** |

## F-1 特征框架 / 树

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-1 | Feature framework/dialog/tree | P | C | P1A | 特征入口/对话框/树/预览/OK/Cancel；feature framework 的 Onshape 1:1。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-2 基础造体（Extrude/Revolve/Sweep/Loft/Thicken/Enclose）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-2-01 | Extrude | P | A | P1A | Extrude：创建类型/结果操作/六端条件（Blind/UpToNext/UpToFace/UpToPart/UpToVertex/ThroughAll）、第二方向、薄壁、拔模、merge scope、target body、预览/失败/树/body。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-2-02 | Revolve | P | A | P1A | Revolve：实体/曲面/薄壁、轴/方向、角度/端条件、两侧、merge scope、预览/失败/树。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-2-03 | Sweep | P | A | P1A | Sweep：profile/path、profile control（四类）、twist/scale、guide、端条件、薄壁/曲面、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-2-04 | Loft | P | A | P1A | Loft：多截面顺序/连接、guides/path、端条件、thin/surface、closed/ruled、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-2-05 | Thicken | B（blocked-license） | B | P1A | Thicken：曲面/面选择、厚度/方向/两侧、结果、失败；Onshape 1:1（FreeCAD Thickness 不等价）。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-2-06 | Enclose | M | D | P1A | Enclose：封闭面组、结果、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-3 Blend / Draft（Fillet/Face Blend/Chamfer/Draft/Body Draft）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-3-01 | Fillet（含 variable/partial/full round） | P | A | P1A | Fillet：半径/宽度、Conic Rho、Curvature Magnitude、Variable/Partial/Full round、非对称、溢出、smooth corners、面/边选择、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-3-02 | Face Blend | M（gated） | D | P1A | Face Blend：Rolling ball/Swept profile、hold lines、cliff edges、caps、limits、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-3-03 | Chamfer（含 distance-angle 等） | P | A | P1A | Chamfer：等距/双距离/距离-角度、面/边混合、逐边 UI、partner coedge、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-3-04 | Draft | P | A | P1A | Draft：中性面/分型线、方向、角度、tangent propagation、添加台阶面、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-3-05 | Body Draft | M | D | P1A | Body Draft：整体拔模、中性面/等倾线、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-4 壁 / 孔 / 螺纹（Rib/Shell/Hole/External Thread）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-4-01 | Rib | M（gated） | D | P1A | Rib：草图线/目标零件/方向 Normal-Parallel/厚度/Draft/Extend profiles/Merge ribs、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-4-02 | Shell（含 hollow） | P | A | P1A | Shell：移除面/厚度/方向/hollow、逐面厚度、0 距离、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-4-03 | Hole（含标准孔径/钻表/螺纹） | P | A | P1A | Hole：Simple/Counterbore/Countersink、Drilled/Clearance/Tapped/PEM、钻表/标准孔径、Tip angle、start plane、深/through、多孔、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-4-04 | External Thread | M（gated） | D | P1B | External Thread：ANSI/ISO、Size/TPI/Pitch、Blind/UpToNext、chamfer/undercut/split face、仅装饰螺纹、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-5 Pattern / Mirror / Boolean / Split / Transform

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-5-01 | Linear Pattern | P | A | P1A | Linear Pattern：Part/Feature/Face × New/Add/Remove/Intersect；方向/Distance/Count/Centered/第二方向/Skip/Reapply/merge scope、实例/body。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-5-02 | Circular Pattern | P | A | P1A | Circular Pattern：Part/Feature/Face × Result；轴/Angle/Count/Equal spacing/Centered/反向/Skip/Reapply、body。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-5-03 | Curve Pattern | M（gated） | D | P1A | Curve Pattern：路径（草图/边/wire）/Equal spacing-Distance/Orientation Tangent-Normal-Locked/Lock faces/Count/Skip、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-5-04 | Mirror（part/feature/face/new body） | P | A | P1A | Mirror：Part/Feature/Face × Result；plane/标准平面/Plane/MC/Reapply/Merge/无 skip、body/parts。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-5-05 | Boolean（Union/Subtract/Intersect/Bodies） | P | A | P1A | Boolean：Union/Subtract/Intersect、Tools/Targets、Keep tools、Subtract Offset/Offset all/Faces/Opposite/Reapply fillet、consumed、body/parts。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-5-06 | Split（both sides/surface/keep tools） | P | B | P1A | Split：Part/Surface/Face、平面/圆柱/MC/曲面/面工具、Keep tools/Trim boundary/Keep both sides/投影方向、body/ports。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-5-07 | Transform（7 modes） | P | B | P1A | Transform：Translate line/distance/XYZ、MC、Rotate、Copy in place、Scale uniform/XYZ、copy、body。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-6 Wrap / Emboss / Decal

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-6-01 | Wrap | M（gated） | D | P1B | Wrap：面/草图区域→圆柱/圆锥；Angle/U/V；Solid New/Add/Remove/Intersect+厚度/Trim/anchor/Merge；Surface；Split；失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-6-02 | Emboss | M | D | P1B | Emboss：入口/文本/轮廓/深度/结果/预览/失败/树；仓内 Help 无页面，必须 live 采集；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-6-03 | Decal | M（gated；非几何） | D | P1B | Decal：图片 Current/Other/Libraries/Import、PNG/JPG/GIF/BMP/4096、平面/圆柱面、Angle/Angle opposite/U/V、Placement origin/9 点/Horizontal reference、aspect/Width/Height、透明、非几何、失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-7 直接编辑（Delete Part/Face、Move/Replace Face、Modify Fillet）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-7-01 | Delete Part | M（gated） | B | P1A | Delete Part：入口/多选/复合件 Dissolve-Ignore/Feature list/Parts/颜色/undo/失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-7-02 | Delete Face（Heal/Cap/Leave open） | B（blocked-kernel；edge-only） | B | P1A | Delete Face：Heal/Cap/Leave open/Delete fillet faces/Create Selection/曲面化/失败；blocked-kernel；FreeCAD Defeaturing 仅参考。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-7-03 | Move Face（offset/translate/rotate） | P（仅 offset） | D | P1A | Move Face：Offset/Translate/Rotate、Blind/UpToEntity、方向 MC/轴/边/面法向、Offset distance、Reapply fillet、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-7-04 | Replace Face | M（gated） | D | P1A | Replace Face：replace/with、Offset distance、Flip alignment、多面/曲面、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-7-05 | Modify Fillet | M（gated） | D | P1A | Modify Fillet：Change radius/Remove fillet/Reapply fillet/多圆角交汇、失败；FreeCAD 无等价。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-8 构造 / 参考（Plane/Helix/Mate Connector）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-8-01 | Plane（任意面/边参考） | P（cPlane 基准面/偏移） | A | P1A | Plane：8 类型 Offset/Plane point/Line angle/Point normal/Three point/Mid plane/Curve point/Tangent；基础实体 Plane/Point/Line；Flip normal/类型记忆/Size/Section/显隐/失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-8-02 | Helix | M | A | P1A | Helix：Cylinder-Cone/Axis/Circle；Turns/Pitch/Turns and pitch；Start angle-point；Height/End point；Computed revolutions/Rounding；Target；CW/CCW；Start/End radius；不消耗；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-8-03 | Mate Connector | M（gated） | D | P1A | Mate Connector：On entity/Between entities；推理点/Shift 锁定；Primary/Secondary axis；Realign/Move/Rotate/Flip/Reorient；Owner/Attachment；显隐/快捷键；Part Studio 复用/消费。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-9 参数化复用（Derived/Variable/Query/Composite/Tag/Custom）

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-9-01 | Derived | M（gated） | D | P1B | Derived：对象/同-其他文档/版本/released/搜索/过滤；Placement origin/MC/Base MC；Include MC-properties；子特征；版本链接/更新/单向/无环/不可重复/失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-9-02 | Variable（Variable Studio/文档级） | P（per-PS 变量表） | B | P1A | Variable：Variable Studio/文档级 vs per-PS；Assigned/Measured；CSV；#/表达式/自动补全/数组/即时创建/Update all/Feature 位置/失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-9-03 | Query Variable | M（gated） | D | P1B | Query Variable：Created-Owned by/准则/All bodies/Edge convexity/Adjacent-Shared；Evaluate on use/Show；附加查询 Union-Subtract-Intersection；空/首个有效/失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-9-04 | Composite Part | M（gated） | D | P1B | Composite Part：closed/open/成员消耗/MC 所有权/元数据/release/export/BOM/Dissolve-Ignore/显隐/失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-9-05 | Tag | M（gated） | D | P1B | Tag：Frame/Form/PCB holes/Standard Content/唯一性/Cut list 列/性能提示/失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-9-06 | Add Custom Features（FeatureScript） | M / out-of-scope | B | P2 | Add Custom Features：P2/out-of-scope；仅记录边界，不实现 FeatureScript 运行时/沙箱。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-10 曲面 / 曲线

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-10-01 | Surface 7 tools（Offset/Boundary/Fill/Move Boundary/Ruled/Mutual Trim/Constrained） | M（gated） | C | P1B | Surface 7：Offset/Boundary 7 条件/Fill 每边连续性+Guides/Move Boundary End+Maintain/Ruled 4 类型+corner+overrides/Mutual Trim/Constrained points-mesh+Tolerance+Optimize+Deviation；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-10-02 | Curve 11 tools（Projected/3D Fit/Bridging/Composite/Intersection/Trim/Isocline/Offset/Isoparametric/Edit/Routing） | M（gated） | C | P1B | Curve 11：Projected/3D Fit/Bridging G0-G3/Composite/Intersection/Trim-Extend/Isocline/Offset Geodesic-Euclidean+Scope/Isoparametric/Edit Approximate-Elevate-Planarize-Control/Routing points-CSV-bend-target length-table；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-11 钣金 / 框架 / Flex PCB

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-11-01 | Sheet Metal（14+ 工具/表/展开图） | M（gated） | D | P1B | Sheet Metal：Model Convert/Extrude/Thicken；父特征/Finish；K 0.45/BA/BD/Rolled 0.5；Corner 6 型/Bend relief 3 型；14 工具；Rip/Bend 表/flat pattern/表编辑生成 Modify joint；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-11-02 | Frames（profile/path/corner/cut list） | M（gated） | D | P1B | Frames：profile 库/Current-Other-Libraries/path/align/lock/merge/angle/corner/override/limit；Frame Trim/Gusset/End cap/Cut list/复合零件/表 override；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-11-03 | Flex PCB | M | D | P1B | Flex PCB：Convert/Extrude/Thicken；Default K 0（Part Studio）/0.5（PCB Studio）；Finish Unfold all-selected-none/hold wall/PCB part/删除 flat；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-12 MBD / 材料 / 外观 / 表格

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-12-01 | MBD/PMI/GD&T/Inspection | M | D | P1B | MBD/PMI：Tolerance options 11 类型/Fit/ANSI-ISO；Datum/Dimension/GTol/Weld/对齐；Inspection 表/过滤/高亮/Copy link/CSV；默认公差库 ISO 2768；面-only/同零件/派生只读/Hole 单组；STEP 导出许可边界；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-12-02 | Materials/Appearance | M（部分 gated） | D | P1B | Materials/Appearance：五级外观/颜色-透明-tessellation/Appearances/Add face/pattern/导入/配置；Material Library-Custom 8 属性/CSV/官方库/质量属性/零质量/共享；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |
| [ ] | F-12-03 | Tables（Hole/Variable/Inspection/Custom） | M | D | P1B | Tables：Hole Table 自动更新/高亮/Copy/列；Variable Table 标识符/类型/Variable Studio/同名覆盖/引用；Inspection Table 投影；Custom Tables P2 依赖。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-13 选项 / 端条件

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-13-01 | Creation type / result operation / end conditions 矩阵 | P | A | P1A | 创建类型/结果操作/端条件矩阵：Solid/Surface/Thin、New/Add/Remove/Intersect、六端条件、第二端/薄壁/merge；21 FeatureType 表单/默认/失败码。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-14 输出 / ports / 多 body

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-14-01 | Outputs/ports/多输出/多 body/merge scope | P（无 ports） | B | P1A | 输出/ports/多输出/多 body/merge scope/consumed：portId/kind/cardinality/role/单生产者；split/mirror/pattern/boolean 端口与下游选择；旧单输出兼容。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-15 特征状态 / 重建

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-15-01 | Feature state/rebuild/rollback/suppression | P | C | P1A | 特征状态/重建：rollback/suppression/dynamic suppress/pause/Final/fault/pending/状态优先级/失败/重建时间/树。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-16 Configurations

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-16-01 | Configurations | M（按钮占位） | D | P1B | Configurations：List/Checkbox/Configuration variable 5 类型/Default/Configure features/参数列/Configured properties/Exclude/part number；动态抑制/checkbox↔expression；Visibility/Option rules/Input propagation；插入实例/pattern seed/Select same；Variable Studio 配置/不可发布；失败。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## F-17 Custom Features / FeatureScript

> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO

| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |
|---|---|---|---|---|---|---|---|---|---|
| [ ] | F-17-01 | Custom Features/FeatureScript | out-of-scope | B | P2 | FeatureScript/Custom Features：P2/out-of-scope；Feature Studio/Custom Features/Custom Tables/链接/发布/沙箱均不实现、不占位；未知自定义特征/表 fail-closed。 | not-collected / not-started | — | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO |

## 2. W0-B 完成条件

- 53 行全部至少 `reviewed`；准备进入 `F` 评审的行必须 `accepted`。
- 每行有脱敏 pointer；blocked 行有原因/替代/owner 裁决。
- 无等价/结构缺口行（Thicken/Enclose/Face Blend/Body Draft/Rib/Thread/Curve Pattern/
  Wrap/Emboss/Decal/Move/Replace/Modify/Derived/Query/Composite/Tag/曲面/曲线/钣金/
  框架/MBD/材料/表格/Configurations）必须有 live 证据；不得以“FreeCAD 也没有/FreeCAD 这样做”
  作为理由。
- 通过后仍需玄镜 E0–E5 证据；W0-B 只证明“规范已采集/复核”，不证明实现完成。

## 3. 生成与校验

```bash
node scripts/parity/build-onshape-w0b-checklist.mjs
node scripts/parity/verify-phase1-parity-matrix.mjs
```

> 本表不是能力账本；`accepted` 不等于 `F`；Gate/Stage/release 不变。


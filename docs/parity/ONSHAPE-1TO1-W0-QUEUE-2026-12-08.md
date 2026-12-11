# Onshape 1:1 W0 证据执行队列（2026-12-08）

> **Proposed planning / execution queue；不是证据、不是批准、不是实现授权。**
> 本队列由 `scripts/parity/build-onshape-w0-queue.mjs` 从
> `docs/parity/phase1-parity-matrix.json` 生成；不创建任何证据。
> 原始 DOM/截图/trace/oracle 留私有仓；公共仓只放脱敏指针/状态。
> **禁止伪造/推断/用 FreeCAD 补洞**；未采集的行保持 `not-collected`。

## 0. 当前计数

- 矩阵总行：145；W0 待采集：143；out-of-scope（P2/X，不采集）：2。
- 状态分布：
  - `not-collected`: 140
  - `reviewed`: 5
## 0.1 out-of-scope（P2/X，不是 W0 采集任务）

| 行 | benchmark | phase | 状态 | 原因 |
|---|---|---|---|---|
| `F-9-06` | Add Custom Features（FeatureScript） | P2 | not-collected | P2/X；以 F-17 边界/out-of-scope 记录为准 |
| `F-17-01` | Custom Features/FeatureScript | P2 | not-collected | P2/X；以 F-17 边界/out-of-scope 记录为准 |

## 1. 执行规则

1. 每行至少采：入口/默认态 → 选项/分支/端条件 → 预览 → 提交/取消 → 失败 → undo/重做 → 树/持久化。
2. 每行证据 ID：`OS-LIVE-<rowId>-NN`；原始证据按 `<rowId>/<evidenceId>/` 留私有仓。
3. 公共 JSON 只更新 `onshapeEvidence`（status/pointer/types；blocked-evidence 加 blockedReason）与 `acceptanceStatus`。
4. 采集→第二人复核→accepted；只有 accepted + 玄镜 E0–E5 才能进入 `F` 评审。
5. 无法采集登记 `blocked-evidence` + 原因；不得用 Help/FreeCAD/内部惯例补洞。

## W0-A 草图（70 行）

| 行 | Onshape benchmark | phase | 证据状态 | 验收 | 必采类型 | 建议下一个证据 ID |
|---|---|---|---|---|---|---|
| `SK-C01` | Line | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C01-01` |
| `SK-C02` | Midpoint line | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C02-01` |
| `SK-C03` | Rectangle (corner) | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C03-01` |
| `SK-C04` | Center rectangle | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C04-01` |
| `SK-C05` | Aligned rectangle | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C05-01` |
| `SK-C06` | Circle (center) | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C06-01` |
| `SK-C07` | Circle (3-point perimeter) | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C07-01` |
| `SK-C08` | Ellipse | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C08-01` |
| `SK-C09` | Elliptical arc | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C09-01` |
| `SK-C10` | Arc (3-point) | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C10-01` |
| `SK-C11` | Center arc | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C11-01` |
| `SK-C12` | Tangent arc | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C12-01` |
| `SK-C13` | Conic | P1A | reviewed | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C13-02` |
| `SK-C14` | Polygon (inscribed) | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C14-01` |
| `SK-C15` | Polygon (circumscribed) | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C15-01` |
| `SK-C16` | Spline | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C16-01` |
| `SK-C17` | Bezier | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C17-01` |
| `SK-C18` | Spline control point | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C18-01` |
| `SK-C19` | Point | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C19-01` |
| `SK-C20` | Text | P1A | reviewed | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C20-02` |
| `SK-C21` | Slot | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-GEO | `OS-LIVE-SK-C21-01` |
| `SK-E01` | Trim | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E01-01` |
| `SK-E02` | Extend | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E02-01` |
| `SK-E03` | Split | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E03-01` |
| `SK-E04` | Offset | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E04-01` |
| `SK-E05` | Fillet | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E05-01` |
| `SK-E06` | Chamfer | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E06-01` |
| `SK-E07` | Mirror | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E07-01` |
| `SK-E08` | Linear/Circular Pattern | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E08-01` |
| `SK-E09` | Transform (move/rotate/scale) | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E09-01` |
| `SK-E10` | Use/Project | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-E10-01` |
| `SK-K01` | Coincident | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K01-01` |
| `SK-K02` | Concentric | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K02-01` |
| `SK-K03` | Parallel | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K03-01` |
| `SK-K04` | Tangent | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K04-01` |
| `SK-K05` | Horizontal | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K05-01` |
| `SK-K06` | Vertical | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K06-01` |
| `SK-K07` | Perpendicular | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K07-01` |
| `SK-K08` | Equal | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K08-01` |
| `SK-K09` | Midpoint | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K09-01` |
| `SK-K10` | Normal | P1A | reviewed | not-started | OS-UI / OS-DEF / OS-BEH | `OS-LIVE-SK-K10-02` |
| `SK-K11` | Pierce | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K11-01` |
| `SK-K12` | Symmetric | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K12-01` |
| `SK-K13` | Fix | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K13-01` |
| `SK-K14` | Curvature | P1A | reviewed | not-started | OS-UI / OS-DEF / OS-BEH | `OS-LIVE-SK-K14-02` |
| `SK-K15` | Flow | P1A | reviewed | not-started | OS-UI / OS-DEF / OS-BEH | `OS-LIVE-SK-K15-02` |
| `SK-K16` | Auto inference/auto constraints | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K16-01` |
| `SK-K17` | Intersection | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K17-01` |
| `SK-K18` | Quadrant（椭圆/圆弧象限点） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-SK-K18-01` |
| `SK-D01` | Linear/distance | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D01-01` |
| `SK-D02` | Angle | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D02-01` |
| `SK-D03` | Radius | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D03-01` |
| `SK-D04` | Diameter | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D04-01` |
| `SK-D05` | Arc length | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D05-01` |
| `SK-D06` | Spline point spacing | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D06-01` |
| `SK-D07` | Sketch-to-plane | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D07-01` |
| `SK-D08` | Centerline | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D08-01` |
| `SK-D09` | Horizontal/vertical/min-distance variants | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D09-01` |
| `SK-D10` | Driven/driving + tolerance/units/negative rules | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-SK-D10-01` |
| `SK-G01` | DOF/Fully/Under/Over 展示 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G01-01` |
| `SK-G02` | Constraint manager（Type/Mode/Status） | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G02-01` |
| `SK-G03` | Profile inspector / open loops | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G03-01` |
| `SK-G04` | Conflict/redundant/partial redundant 定位 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G04-01` |
| `SK-G05` | Auto-inference/auto-constraint on draw/drag | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G05-01` |
| `SK-G06` | Drag solving（拖拽时连续求解） | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G06-01` |
| `SK-G07` | Accept-as-driven | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G07-01` |
| `SK-G08` | Session grouping/undo/cancel | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G08-01` |
| `SK-G09` | Variables/expressions/units | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G09-01` |
| `SK-G10` | External refs/projection | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G10-01` |
| `SK-G11` | v2 design/persist/edit batch | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR | `OS-LIVE-SK-G11-01` |

## W0-B P1A 特征（34 行）

| 行 | Onshape benchmark | phase | 证据状态 | 验收 | 必采类型 | 建议下一个证据 ID |
|---|---|---|---|---|---|---|
| `F-1` | Feature framework/dialog/tree | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-1-01` |
| `F-2-01` | Extrude | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-2-01-01` |
| `F-2-02` | Revolve | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-2-02-01` |
| `F-2-03` | Sweep | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-2-03-01` |
| `F-2-04` | Loft | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-2-04-01` |
| `F-2-05` | Thicken | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-2-05-01` |
| `F-2-06` | Enclose | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-2-06-01` |
| `F-3-01` | Fillet（含 variable/partial/full round） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-3-01-01` |
| `F-3-02` | Face Blend | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-3-02-01` |
| `F-3-03` | Chamfer（含 distance-angle 等） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-3-03-01` |
| `F-3-04` | Draft | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-3-04-01` |
| `F-3-05` | Body Draft | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-3-05-01` |
| `F-4-01` | Rib | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-4-01-01` |
| `F-4-02` | Shell（含 hollow） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-4-02-01` |
| `F-4-03` | Hole（含标准孔径/钻表/螺纹） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-4-03-01` |
| `F-5-01` | Linear Pattern | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-5-01-01` |
| `F-5-02` | Circular Pattern | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-5-02-01` |
| `F-5-03` | Curve Pattern | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-5-03-01` |
| `F-5-04` | Mirror（part/feature/face/new body） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-5-04-01` |
| `F-5-05` | Boolean（Union/Subtract/Intersect/Bodies） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-5-05-01` |
| `F-5-06` | Split（both sides/surface/keep tools） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-5-06-01` |
| `F-5-07` | Transform（7 modes） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-5-07-01` |
| `F-7-01` | Delete Part | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-7-01-01` |
| `F-7-02` | Delete Face（Heal/Cap/Leave open） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-7-02-01` |
| `F-7-03` | Move Face（offset/translate/rotate） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-7-03-01` |
| `F-7-04` | Replace Face | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-7-04-01` |
| `F-7-05` | Modify Fillet | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-7-05-01` |
| `F-8-01` | Plane（任意面/边参考） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-8-01-01` |
| `F-8-02` | Helix | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-8-02-01` |
| `F-8-03` | Mate Connector | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-8-03-01` |
| `F-9-02` | Variable（Variable Studio/文档级） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-9-02-01` |
| `F-13-01` | Creation type / result operation / end conditions 矩阵 | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-13-01-01` |
| `F-14-01` | Outputs/ports/多输出/多 body/merge scope | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-14-01-01` |
| `F-15-01` | Feature state/rebuild/rollback/suppression | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-15-01-01` |

## W0-C 树/UI（22 行）

| 行 | Onshape benchmark | phase | 证据状态 | 验收 | 必采类型 | 建议下一个证据 ID |
|---|---|---|---|---|---|---|
| `FT-01` | 持久有序树 + typed rows | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-01-01` |
| `FT-02` | 任意位置 insert | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-02-01` |
| `FT-03` | 任意中间 delete | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-03-01` |
| `FT-04` | 任意 reorder（依赖守卫） | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-04-01` |
| `FT-05` | Rollback cursor/Final 预览 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-05-01` |
| `FT-06` | Suppression 透明跳过/级联 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-06-01` |
| `FT-07` | 查看依赖/依赖边 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-07-01` |
| `FT-08` | 诊断/warning/fault 状态 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-08-01` |
| `FT-09` | Variables/Variable Studio 行 | P1A/P1B | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-09-01` |
| `FT-10` | Configurations | P1B | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-10-01` |
| `FT-11` | 一组=一次 undo；push 边界 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-11-01` |
| `FT-12` | ports/多输出消费 | P1A | not-collected | not-started | OS-UI / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-FT-12-01` |
| `UI-01` | Ribbon/命令/能力门禁 | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-01-01` |
| `UI-02` | 特征对话框全选项/默认值 | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-02-01` |
| `UI-03` | 草图工具条/约束/尺寸 | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-03-01` |
| `UI-04` | 草图诊断三面板 | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-04-01` |
| `UI-05` | 特征树交互（insert/delete/reorder/rollback/suppress） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-05-01` |
| `UI-06` | 选择/预览/HITL/失败恢复 | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-06-01` |
| `UI-07` | 变量/表达式/单位 UI | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-07-01` |
| `UI-08` | 配置 UI | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-08-01` |
| `UI-09` | v2 sketch read/edit UI | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-09-01` |
| `UI-10` | 全量入口覆盖（含 gated 诚实禁用） | P1A | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR | `OS-LIVE-UI-10-01` |

## P1B 后续（17 行）

| 行 | Onshape benchmark | phase | 证据状态 | 验收 | 必采类型 | 建议下一个证据 ID |
|---|---|---|---|---|---|---|
| `F-4-04` | External Thread | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-4-04-01` |
| `F-6-01` | Wrap | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-6-01-01` |
| `F-6-02` | Emboss | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-6-02-01` |
| `F-6-03` | Decal | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-6-03-01` |
| `F-9-01` | Derived | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-9-01-01` |
| `F-9-03` | Query Variable | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-9-03-01` |
| `F-9-04` | Composite Part | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-9-04-01` |
| `F-9-05` | Tag | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-9-05-01` |
| `F-10-01` | Surface 7 tools（Offset/Boundary/Fill/Move Boundary/Ruled/Mutual Trim/Constrained） | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-10-01-01` |
| `F-10-02` | Curve 11 tools（Projected/3D Fit/Bridging/Composite/Intersection/Trim/Isocline/Offset/Isoparametric/Edit/Routing） | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-10-02-01` |
| `F-11-01` | Sheet Metal（14+ 工具/表/展开图） | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-11-01-01` |
| `F-11-02` | Frames（profile/path/corner/cut list） | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-11-02-01` |
| `F-11-03` | Flex PCB | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-11-03-01` |
| `F-12-01` | MBD/PMI/GD&T/Inspection | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-12-01-01` |
| `F-12-02` | Materials/Appearance | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-12-02-01` |
| `F-12-03` | Tables（Hole/Variable/Inspection/Custom） | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-12-03-01` |
| `F-16-01` | Configurations | P1B | not-collected | not-started | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | `OS-LIVE-F-16-01-01` |

## 2. 采集后更新

```bash
node scripts/parity/verify-onshape-evidence.mjs
node scripts/parity/verify-phase1-parity-matrix.mjs
node scripts/parity/build-onshape-w0a-checklist.mjs
node scripts/parity/build-onshape-w0b-checklist.mjs
node scripts/parity/build-onshape-w0-queue.mjs
```

> 本队列不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无 release。

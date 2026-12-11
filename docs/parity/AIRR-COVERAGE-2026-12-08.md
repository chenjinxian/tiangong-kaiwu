# AIRR 规划覆盖矩阵（2026-12-08）

> **Proposed planning-only；不是批准、不是实现授权、不是证据、不是 Gate/Stage 进度。**
> 覆盖 = 某个 **Draft AIRR** 把该行列为 in-scope；不代表 AIRR 已批准、已实现、
> 已有 accepted 证据或能力 full。
> 源：`docs/parity/phase1-parity-matrix.json`；机器可读：
> `docs/parity/airr-coverage.json`。

## 1. 汇总

- 矩阵行：145；有 Draft AIRR：145；未覆盖：0。
- 仍是 Draft/Pending；证据状态：not-collected=140, reviewed=5（见证据队列）。
- AIRR 计数（一行可被多个 AIRR 覆盖）：
  - `AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08`：26
  - `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08`：6
  - `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08`：5
  - `AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08`：4
  - `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08`：7
  - `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08`：5
  - `AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08`：3
  - `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08`：6
  - `AIRR-P1A-FEATURE-PLATFORM-2026-12-08`：2
  - `AIRR-P1A-HISTORY-EDIT-2026-12-08`：13
  - `AIRR-P1A-HISTORY-SCHEMA-2026-12-08`：2
  - `AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08`：1
  - `AIRR-P1A-S4-CONSTRAINTS-2026-12-08`：18
  - `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08`：9
  - `AIRR-P1A-S4-DIMENSIONS-2026-12-08`：10
  - `AIRR-P1A-S4-EDIT-2026-12-08`：10
  - `AIRR-P1A-S4-ENTITIES-2026-12-08`：21
  - `AIRR-P1A-S4-EXTERNAL-2026-12-08`：1
  - `AIRR-P1A-S4-MIGRATION-2026-12-08`：1
  - `AIRR-P1A-S4-OUTPUT-2026-12-08`：1
  - `AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`：13
  - `AIRR-P1A-UI-FRAMEWORK-2026-12-08`：24
  - `AIRR-P1B-F10-SURFACES-CURVES-2026-12-08`：2
  - `AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08`：3
  - `AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08`：3
  - `AIRR-P1B-F16-CONFIGURATIONS-2026-12-08`：1
  - `AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08`：3
  - `AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08`：2

## 2. 未覆盖行

无。

## 3. 跨切面 AIRR（不一一映射到单行）

| AIRR | 作用 |
|---|---|
| `AIRR-P1A-IDENTITY-WIRING-2026-12-08` | 持久身份/命名 |
| `AIRR-P1A-SOLVER-WORKER-2026-12-08` | solver worker/求解 |
| `AIRR-P1A-HISTORY-SCHEMA-2026-12-08` | history schema/ports 基础 |
| `AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08` | outputs/ports/多输出 |
| `AIRR-P1A-HISTORY-EDIT-2026-12-08` | 历史编辑/rollback |
| `AIRR-P1A-SUPPRESSION-FAULT-2026-12-08` | suppression/fault/pending |
| `AIRR-P1A-PREVIEW-PLAN-2026-12-08` | preview/commit plan |
| `AIRR-P1A-UNDO-GROUP-2026-12-08` | undo group/push 边界 |
| `AIRR-P1A-SKETCH-DOMAIN-2026-12-08` | 草图域父 AIRR |
| `AIRR-P1A-FEATURE-PLATFORM-2026-12-08` | 特征平台/manifest |
| `AIRR-P1A-DATA-MINIMUM-2026-12-08` | 数据最小集 |
| `AIRR-P1A-UI-FRAMEWORK-2026-12-08` | UI 框架/命令/树/预览 |
| `AIRR-P1A-EVIDENCE-SCALE-2026-12-08` | 证据/规模/oracle |

## 4. 逐行覆盖

| 行 | benchmark | phase | 覆盖 AIRR | 证据 |
|---|---|---|---|---|
| `SK-C01` | Line | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C02` | Midpoint line | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C03` | Rectangle (corner) | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C04` | Center rectangle | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C05` | Aligned rectangle | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C06` | Circle (center) | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C07` | Circle (3-point perimeter) | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C08` | Ellipse | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C09` | Elliptical arc | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C10` | Arc (3-point) | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C11` | Center arc | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C12` | Tangent arc | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C13` | Conic | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | reviewed |
| `SK-C14` | Polygon (inscribed) | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C15` | Polygon (circumscribed) | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C16` | Spline | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C17` | Bezier | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C18` | Spline control point | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C19` | Point | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-C20` | Text | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | reviewed |
| `SK-C21` | Slot | P1A | `AIRR-P1A-S4-ENTITIES-2026-12-08` | not-collected |
| `SK-E01` | Trim | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E02` | Extend | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E03` | Split | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E04` | Offset | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E05` | Fillet | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E06` | Chamfer | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E07` | Mirror | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E08` | Linear/Circular Pattern | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E09` | Transform (move/rotate/scale) | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-E10` | Use/Project | P1A | `AIRR-P1A-S4-EDIT-2026-12-08` | not-collected |
| `SK-K01` | Coincident | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K02` | Concentric | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K03` | Parallel | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K04` | Tangent | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K05` | Horizontal | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K06` | Vertical | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K07` | Perpendicular | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K08` | Equal | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K09` | Midpoint | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K10` | Normal | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | reviewed |
| `SK-K11` | Pierce | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K12` | Symmetric | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K13` | Fix | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K14` | Curvature | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | reviewed |
| `SK-K15` | Flow | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | reviewed |
| `SK-K16` | Auto inference/auto constraints | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K17` | Intersection | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-K18` | Quadrant（椭圆/圆弧象限点） | P1A | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | not-collected |
| `SK-D01` | Linear/distance | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D02` | Angle | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D03` | Radius | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D04` | Diameter | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D05` | Arc length | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D06` | Spline point spacing | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D07` | Sketch-to-plane | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D08` | Centerline | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D09` | Horizontal/vertical/min-distance variants | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-D10` | Driven/driving + tolerance/units/negative rules | P1A | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | not-collected |
| `SK-G01` | DOF/Fully/Under/Over 展示 | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G02` | Constraint manager（Type/Mode/Status） | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G03` | Profile inspector / open loops | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G04` | Conflict/redundant/partial redundant 定位 | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G05` | Auto-inference/auto-constraint on draw/drag | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G06` | Drag solving（拖拽时连续求解） | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G07` | Accept-as-driven | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G08` | Session grouping/undo/cancel | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G09` | Variables/expressions/units | P1A | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | not-collected |
| `SK-G10` | External refs/projection | P1A | `AIRR-P1A-S4-EXTERNAL-2026-12-08` | not-collected |
| `SK-G11` | v2 design/persist/edit batch | P1A | `AIRR-P1A-S4-OUTPUT-2026-12-08`<br>`AIRR-P1A-S4-MIGRATION-2026-12-08` | not-collected |
| `F-1` | Feature framework/dialog/tree | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08`<br>`AIRR-P1A-FEATURE-PLATFORM-2026-12-08` | not-collected |
| `F-2-01` | Extrude | P1A | `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | not-collected |
| `F-2-02` | Revolve | P1A | `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | not-collected |
| `F-2-03` | Sweep | P1A | `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | not-collected |
| `F-2-04` | Loft | P1A | `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | not-collected |
| `F-2-05` | Thicken | P1A | `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | not-collected |
| `F-2-06` | Enclose | P1A | `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | not-collected |
| `F-3-01` | Fillet（含 variable/partial/full round） | P1A | `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08` | not-collected |
| `F-3-02` | Face Blend | P1A | `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08` | not-collected |
| `F-3-03` | Chamfer（含 distance-angle 等） | P1A | `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08` | not-collected |
| `F-3-04` | Draft | P1A | `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08` | not-collected |
| `F-3-05` | Body Draft | P1A | `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08` | not-collected |
| `F-4-01` | Rib | P1A | `AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08` | not-collected |
| `F-4-02` | Shell（含 hollow） | P1A | `AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08` | not-collected |
| `F-4-03` | Hole（含标准孔径/钻表/螺纹） | P1A | `AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08` | not-collected |
| `F-4-04` | External Thread | P1B | `AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08` | not-collected |
| `F-5-01` | Linear Pattern | P1A | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | not-collected |
| `F-5-02` | Circular Pattern | P1A | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | not-collected |
| `F-5-03` | Curve Pattern | P1A | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | not-collected |
| `F-5-04` | Mirror（part/feature/face/new body） | P1A | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | not-collected |
| `F-5-05` | Boolean（Union/Subtract/Intersect/Bodies） | P1A | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | not-collected |
| `F-5-06` | Split（both sides/surface/keep tools） | P1A | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | not-collected |
| `F-5-07` | Transform（7 modes） | P1A | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | not-collected |
| `F-6-01` | Wrap | P1B | `AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08` | not-collected |
| `F-6-02` | Emboss | P1B | `AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08` | not-collected |
| `F-6-03` | Decal | P1B | `AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08` | not-collected |
| `F-7-01` | Delete Part | P1A | `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08` | not-collected |
| `F-7-02` | Delete Face（Heal/Cap/Leave open） | P1A | `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08` | not-collected |
| `F-7-03` | Move Face（offset/translate/rotate） | P1A | `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08` | not-collected |
| `F-7-04` | Replace Face | P1A | `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08` | not-collected |
| `F-7-05` | Modify Fillet | P1A | `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08` | not-collected |
| `F-8-01` | Plane（任意面/边参考） | P1A | `AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08` | not-collected |
| `F-8-02` | Helix | P1A | `AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08` | not-collected |
| `F-8-03` | Mate Connector | P1A | `AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08` | not-collected |
| `F-9-01` | Derived | P1B | `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08` | not-collected |
| `F-9-02` | Variable（Variable Studio/文档级） | P1A | `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08` | not-collected |
| `F-9-03` | Query Variable | P1B | `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08` | not-collected |
| `F-9-04` | Composite Part | P1B | `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08` | not-collected |
| `F-9-05` | Tag | P1B | `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08` | not-collected |
| `F-9-06` | Add Custom Features（FeatureScript） | P2 | `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08`<br>`AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08` | not-collected |
| `F-10-01` | Surface 7 tools（Offset/Boundary/Fill/Move Boundary/Ruled/Mutual Trim/Constrained） | P1B | `AIRR-P1B-F10-SURFACES-CURVES-2026-12-08` | not-collected |
| `F-10-02` | Curve 11 tools（Projected/3D Fit/Bridging/Composite/Intersection/Trim/Isocline/Offset/Isoparametric/Edit/Routing） | P1B | `AIRR-P1B-F10-SURFACES-CURVES-2026-12-08` | not-collected |
| `F-11-01` | Sheet Metal（14+ 工具/表/展开图） | P1B | `AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08` | not-collected |
| `F-11-02` | Frames（profile/path/corner/cut list） | P1B | `AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08` | not-collected |
| `F-11-03` | Flex PCB | P1B | `AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08` | not-collected |
| `F-12-01` | MBD/PMI/GD&T/Inspection | P1B | `AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08` | not-collected |
| `F-12-02` | Materials/Appearance | P1B | `AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08` | not-collected |
| `F-12-03` | Tables（Hole/Variable/Inspection/Custom） | P1B | `AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08` | not-collected |
| `F-13-01` | Creation type / result operation / end conditions 矩阵 | P1A | `AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08`<br>`AIRR-P1A-FEATURE-PLATFORM-2026-12-08` | not-collected |
| `F-14-01` | Outputs/ports/多输出/多 body/merge scope | P1A | `AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08`<br>`AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08`<br>`AIRR-P1A-HISTORY-SCHEMA-2026-12-08` | not-collected |
| `F-15-01` | Feature state/rebuild/rollback/suppression | P1A | `AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08`<br>`AIRR-P1A-HISTORY-SCHEMA-2026-12-08`<br>`AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08` | not-collected |
| `F-16-01` | Configurations | P1B | `AIRR-P1B-F16-CONFIGURATIONS-2026-12-08` | not-collected |
| `F-17-01` | Custom Features/FeatureScript | P2 | `AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08` | not-collected |
| `FT-01` | 持久有序树 + typed rows | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-02` | 任意位置 insert | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-03` | 任意中间 delete | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-04` | 任意 reorder（依赖守卫） | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-05` | Rollback cursor/Final 预览 | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-06` | Suppression 透明跳过/级联 | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-07` | 查看依赖/依赖边 | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-08` | 诊断/warning/fault 状态 | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-09` | Variables/Variable Studio 行 | P1A/P1B | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-10` | Configurations | P1B | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-11` | 一组=一次 undo；push 边界 | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `FT-12` | ports/多输出消费 | P1A | `AIRR-P1A-HISTORY-EDIT-2026-12-08`<br>`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`<br>`AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-01` | Ribbon/命令/能力门禁 | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-02` | 特征对话框全选项/默认值 | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-03` | 草图工具条/约束/尺寸 | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-04` | 草图诊断三面板 | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-05` | 特征树交互（insert/delete/reorder/rollback/suppress） | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-06` | 选择/预览/HITL/失败恢复 | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-07` | 变量/表达式/单位 UI | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-08` | 配置 UI | P1B | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-09` | v2 sketch read/edit UI | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |
| `UI-10` | 全量入口覆盖（含 gated 诚实禁用） | P1A | `AIRR-P1A-UI-FRAMEWORK-2026-12-08`<br>`AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | not-collected |

## 5. 已知边界/缺口

- **F-1** 没有单独 family AIRR；按 UI 框架 + F-13/14/15 横切覆盖。Owner 复核
  时可决定是否单列 Feature Entry AIRR。
- **SK-G10** 归 S4-EXTERNAL；**SK-G11** 归 S4-OUTPUT + S4-MIGRATION；
  不重复实现。
- **F-9-06/F-17-01** 为 P2/out-of-scope；只由 F-17 边界记录覆盖，不进入 W0
  实现队列。
- 所有 AIRR 仍 Draft/Pending；覆盖不等于批准，也不改变 Gate。

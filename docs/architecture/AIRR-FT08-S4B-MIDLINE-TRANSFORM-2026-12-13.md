# AIRR FT-08 / S4b — Midline 与 Transform v2 规划器（E1 implemented + E2 test-only + E2/E3 产品路径 PASS（source-mode）；Stage-1/2 已在本分支落地）

> **状态：E1 规划器已于 2026-12-13 实现（Midline + translation-only Transform）；**
> **E2 test-only 规划器集成已于 2026-12-13 通过（2 passed/20.0s）。**
> **Owner 2026-12-13 按 D-S4B-01 B 授权（显式 v1-equivalent、非 1:1 caveat）。**
> **Stage-1 工具接线已实现并提交；Stage-2 入口启用（disabled set 移除 +**
> **capability full + scope notes）已在本分支 `feat/web-s4b-product-midline-transform`**
> **落地，仅用于运行产品 E2/E3；尚未合并，证据通过前不得合并。**
> **E2 是 test-only 页面适配器集成；产品 E2/E3 已在 2026-12-13 通过**
> **（source-mode；E2 output off / E3 output ON），不是 artifact-mode、不是 live、**
> **不是 1:1、不是发布；live 证据与人类 QA 未执行；S4b 未完成。**
> 本文件定义 S4b 的 v1-equivalent 规划器方案、
> 门禁、测试与回滚；E1 静态证据见
> `../evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md`；E2 test-only 集成证据见
> `../evidence/S4B-TESTONLY-E2-PLANNERS-2026-12-13.md`。
>
> 依据：`../evidence/S4-S5-GATE-MATRIX-2026-12-12.md` S4b 行（AIRR 起草时 **BLOCKED**；
> E1 实现、E2 test-only 规划器集成通过后矩阵记为 E1 IMPLEMENTED + E2 TEST-ONLY
> PLANNER INTEGRATION PASS，见 §11）；
> `AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md` §2/§6/§7；
> `ADR-P1A-SKETCH-CURVE-BREADTH-DRAFT-2026-12-10.md`（SK-C02、OD-2）；
> `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`（SK-E09、ARB-4）；
> `AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md`（通用计划层与提交助手）；
> `ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md`。
>
> 分支：`docs/s4b-s4c-s4d-s5-prep`（AIRR 起草）；E1 实现与证据记录于
> `docs/s4b-e1-evidence`；E2 test-only 集成记录于 `test/web-s4b-e2-planners`
> （提交 `9455ebaed9`）；证据整理记录于 `docs/s4b-s4f-s5-test-evidence`。日期：2026-12-13。
> **证据等级：E1 静态/单元证据（2026-12-13，见
> `../evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md`）；E2 test-only 规划器集成证据
> （2026-12-13，见 `../evidence/S4B-TESTONLY-E2-PLANNERS-2026-12-13.md`）。**
> `SK-C02`（Midline）与 `SK-E09`（Transform）live 均为 `not-collected`；本文件不产生
> live 证据；产品 E2/E3 证据见 §7.2/§11，也不宣称任何能力 `supported/full`。

---

## 1. 目标与验收

### 1.1 目标

在 **E1 阶段不启用任何产品入口**的前提下，为 S4b 提供两个纯 web v2 规划器；
产品接线/启用按 D-S4B-06 B（§12）分阶段进行：

1. **Midline（中点线）**：按 v1-equivalent 语义，用一个批次产出
   `line + point + midpoint` 三条 v2 op；不新增 shared、RPC 或工具。
2. **Transform（草图变换）**：只做 **translation-only** 的 v1-equivalent 子集：
   对选中的 normal/user 曲线与其共享顶点 owner 同批发 `updateEntity`；
   旋转/缩放推迟（见 §4.3）。

两个规划器的产物都只能经既有唯一写管道提交：
`commitSketchV2EditPlan` → `UseSketchSystem.applyV2Edit` → `applySketchEdit`；
一次确认 = 一个有序批次 = 一次 undo。

### 1.2 可观察验收（E1）

- 每个规划器对成功/失败输入产出确定性 op 数组或稳定失败码；成功计划经
  `SketchEditBatchBuilder.build()` 的 shared 严格解析器通过。
- 规划失败时 **零 RPC、零 `applyV2Edit`、零本地 head 前进**；后端失败全有或全无。
- E1 阶段设备/工具禁用集、Ribbon、能力账本、`toolId` 注册不变；`Sketch.Midline`
  与 `sketchTransform` 仍 fail-closed（E1 历史证据口径）。Stage-2 已按 §12 在
  本分支工作区解除入口禁用；产品 E2/E3 已于 2026-12-13 通过（source-mode），
  但 live/独立 QA 未签收、尚未合并。
- 不新增 shared 字段/版本、不新增 RPC、不新增第二套写 API、不回落 v1
  `insertSketch/updateSketch`。
- E1 时明确写出 E2/E3 **未执行**，不以单测冒充真栈；后续 E2 test-only 集成
  （§7.5）与产品 E2/E3 已于 2026-12-13 通过（source-mode，§7.2/§11）。

### 1.3 非目标

- E1 阶段不启用 Midline/Transform 工具，不改 `v2CommitKind`，不改工具生命周期；
  产品接线按 D-S4B-06 B（§12）分阶段进行，启用前保持禁用。
- 不实现 Transform 的旋转、均匀缩放、复制模式、基点/轴交互或 gizmo v2 接线。
- 不实现 1:1 Onshape 语义；不宣称已对齐 SK-C02/SK-E09。
- 不改 shared 可写白名单（`conic` 仍 default-off；其它 kind 仍不可写）。
- 不处理 external/projected/imported/relation 实体、annotation/text/image。
- 不做求解/输出/region/feature-consume 产品化（S4f），不在本切片开闸。

---

## 2. 关联能力与复用矩阵

| 仓/层 | 相关能力 | 现有实现 | 结论 |
|---|---|---|---|
| itwinjs-core | 工具基类、事务/undo | `PrimitiveTool`、`BriefcaseTxns` | 复用；E1 不改工具生命周期；产品接线只复用标准生命周期 |
| packages/editor | 标准编辑命令/工具（本切片不涉及） | — | 不适用 |
| packages/viewer | 无 | — | 不适用 |
| packages/shared | v2 ops、严格 parser、批量上限、`midpoint` 约束目录、几何/身份 DTO | `LubanFeatureRpcInterface.ts:2269-2328`；`v2-fields.ts:1547-1599,2642-3045`；`sketch-ir.ts:926-1005` | **复用，零修改** |
| apps/web | 通用计划层、v2 批次构造器、单批提交、共享顶点 all-owner、工具禁用 | `internal/sketch-v2-edit-plan.ts`、`internal/sketch-v2-editor.ts:423-458`、`internal/sketch-v2-edit-tools.ts:1017-1163,2690-2712`、`internal/sketch-v2-disabled-commands.ts` | **E1 扩展**：新增纯规划器模块与测试；不改禁用集；产品接线按 §12 |
| 私有 backend | 现有 v2 handler/solver/output/SK-C13 gate | 私有仓；本切片不修改、不运行 | 仅作为未来产品 E2 依赖 |
| v1 参考 | Midline 几何/约束展开；Transform 数学 | `SketchCreateTool.ts:1026-1064`；`sketch-pattern.ts:66-74,187-254` | **作为规格**；不复用数值 id/整表覆写 |

**复用规则**：规划器只产出 `SketchV2EditPlan` 步骤；提交只经
`commitSketchV2EditPlan`。不新增工具、不新增写 RPC、不直接调用 `fs.applySketchEdit`。

---

## 3. 事实基线与门禁

### 3.1 Gate 事实

`../evidence/S4-S5-GATE-MATRIX-2026-12-12.md` S4b 行在 AIRR 起草时为 **BLOCKED**
（2026-12-13 E1 实现、E2 test-only 规划器集成通过后，矩阵记为 E1 IMPLEMENTED +
E2 TEST-ONLY PLANNER INTEGRATION PASS；本 AIRR §11）：

- `SK-C02`（Midline）与 `SK-E09`（Transform）live 证据 `not-collected`；
- 无 live 证据且无 Owner **显式 v1-equivalent evidence caveat** 时，实现 1:1
  会违反 P0-03/P0-04；
- 开工还需本切片 AIRR + Owner 实现授权；工具在 paired gates + 产品 E2 前保持禁用。

### 3.2 Midline v1 事实

- `SketchMidlineTool` 在 `SketchCreateTool.ts:1026-1064`：首击中点 `M`、次击端点
  `A`，计算 `B = 2M − A`；产出 `line` + 可见 `point` + `midpoint` 约束
  （refs `[idMid, idLine]`，`:1053`）。
- 该工具**没有** `v2CommitKind`（基类缺省 `undefined`，`:182-188`；注释明确
  Midline 走 v1 commit）；`Sketch.Midline` 在禁用集
  （`sketch-v2-disabled-commands.ts:24`），capability `gated`
  （`capabilities.ts:75`）。
- v2 已有 `midpoint` 约束 kind（`sketch-ir.ts:988-1005`；`midpoint` 目录行 `:996`，
  2-3 bindings）；
  web 已有两处 v2 midpoint 写法：约束工具用 point vertex `role:'point'` +
  line entity `role:'curve'`（`sketch-elementary-constraint-v2-logic.ts:600-613`）；
  矩形用中心 point draftEntity + 两顶点（`sketch-primitive-v2-logic.ts:388-405`）。
- v1 构造模式只作用于曲线、point 保持 normal（`SketchCreateTool.ts:163-170`）。

**结论**：Midline 的 v1-equivalent v2 计划可在现有 shared/web 能力内表达，
**不需要 shared change**；E2 test-only 已证本 fixture 的 point+line binding solver
映射（`underConstrained`/dof 12，§7.5）；其它形状/约束/产品路径仍未证。

### 3.3 Transform v1 事实

- `SketchTransformOptions` 在 `sketch-pattern.ts:66-74`：translation、rotation、
  均匀 scale、origin。
- `buildSketchTransform` 在 `:187-254`：对选中曲线及其直接引用 point 做
  scale→rotate→translate；**均匀缩放时同步缩放 refs 全在移动集内的
  radius/diameter/length/distance 驱动尺寸**（`:232-246`），其它约束保持不变。
  这不是 1:1 语义，不能直接宣称 Onshape 对齐。
- 几何变换分支覆盖 point/line/circle/arc/spline（`:139-180`），**不含 conic**；
  circle 缩放半径，arc 还要旋转 `startAngle`。
- 平移简写在 `:256-269`；v1 gizmo 调用在
  `components/SketchPatternGizmo.tsx:419`。
- `sketchTransform` 在禁用集（`sketch-v2-disabled-commands.ts:32`），capability
  `gated`（`capabilities.ts:95`）。

### 3.4 v2 契约事实

- `updateEntity` 只有 `{opId, entityId, geometry}`（`v2-fields.ts:1568,2787-2799`；
  `LubanFeatureRpcInterface.ts:2288-2293`），**没有 `entityClass`**。
- 可写实体 kind 仅 point/line/circle/arc/fitSpline/conic（`v2-fields.ts:1547-1554`）；
  conic 仍 default-off，未配对后端会稳定拒收。
- 通用计划步骤目前含 deleteConstraint/createEntity/updateEntity/mergeVertices/
  transferVertexLineage/deleteEntity/createConstraint
  （`sketch-v2-edit-plan.ts:48-92`），**不含 `updateConstraintDimension`**；
  builder 本身支持 `updateConstraintDimension`（`sketch-v2-editor.ts:442-458`）。
- 共享顶点 all-owner 展开在 `sketch-v2-edit-tools.ts:1017-1163`
  （`planSharedVertexUpdates`，当前模块私有）：对移动顶点在所有 co-owner 上同批
  `updateEntity`，并对 missing-entity/external-reference/unmapped-role/
  position-mismatch/incomplete-shared-move 做稳定 fail-closed。
- 批次上限 `SKETCH_EDIT_MAX_OPS_V2 = 1000`（`v2-fields.ts:1519`）。

---

## 4. 方案与 op 计划

### 4.1 Midline（v1-equivalent，单批 3 op）

**输入**（草图局部毫米（shared canonical mm））：`mid: {u,v}`、`end: {u,v}`、
`construction?: boolean`。`start = 2*mid - end`。

**失败分类与优先级（实现口径）**：

1. 缺失/非对象/字段缺失/非数字/非有限输入、非法 construction 标记
   → `midline-unsupported`（reason `missing-input` / `non-finite-input` /
   `invalid-construction-flag`）；
2. `mid == end` 精确重复（两个坐标逐位相等，先于 draftKey/几何检查）
   → `midline-unsupported`（reason `duplicate-input`）；
3. draftKey 非法/重复 → `midline-invalid-draft-key`；
4. 近似但可区分的近重合（`|end-start| < 1e-12`，严格小于）或计算溢出
   → `midline-degenerate`（reason `zero-length` / `non-finite-result`）。

即：精确重复输入归 `unsupported`（不是 `degenerate`），近重合零长归
`degenerate`；两者不混用。

**计划**（draftKey 固定以保证请求 JSON 确定性）：

| # | 步骤 | 关键字段 |
|---|---|---|
| 1 | `createEntity` line | draftKey `v2midline:line`；class = `construction ? 'construction' : 'normal'`；geometry `line{start,end}` |
| 2 | `createEntity` point | draftKey `v2midline:mid`；class `normal`（v1 构造模式不作用于 point）；geometry `point{position:mid}` |
| 3 | `createConstraint` midpoint | draftKey `v2midline:midpoint`；bindings：`draftVertex(v2midline:mid,'point')` role `point` + `draftEntity(v2midline:line)` role `curve` |

- **ID**：客户端只铸造批次内 draftKey，不铸造持久 ID；成功 `idMap` 预期为
  entity/entity/constraint 三条（line/point/midpoint），实际以服务端为准。
- **binding 选择**：采用与既有 v2 约束工具一致的 point vertex + line entity 形态
  （`sketch-elementary-constraint-v2-logic.ts:600-613`）。矩形路径的
  point draftEntity 形态也是既有代码事实，但 S4b 只选一种，禁止两套；若 E2 证明
  所选形态 solver 映射不成立，规划器稳定 fail-closed，**不得拆批、不得创建无约束
  线、不得回落 v1**。
- **失败码**（`web-sketch-v2-edit/*` 命名空间）：
  `midline-unsupported`（缺失/非有限输入、精确 `mid==end` 重复输入）、
  `midline-degenerate`（近重合零长/非有限结果）、
  `midline-invalid-draft-key`（空/超 200/纯数字/重复）。
- **不生成**：无第二套 toolId、无 relation、无 `symmetric`、无隐藏点、无
  额外自动约束（v1 只发 midpoint）。

### 4.2 Transform（translation-only，单批 `updateEntity`）

**输入**：严格解析的 `SketchDesignV2Read`、曲线选择（canonical `lbid_`）、
`delta {u,v}`、可选 tolerance。

**准入（S1）**：

- 选择必须全部是 `part:'curve'` 的实体；point-only 选择 →
  `transform-unsupported`。
- 实体必须 `origin:'user'`、`externalRefId === undefined`、非 relation-owned；
  external/projected/imported/relation → 稳定 fail-closed。
- `class` 仅接受 `normal`；`construction`/`annotation` 在本子集拒绝
  （construction 支持待 Owner 决策 D-S4B-04）。
- 支持 kind：line/circle/arc/fitSpline。conic/ellipse/ellipticalArc/bezier/
  polyline/rectangle/regularPolygon/text/image → `transform-unsupported`
  （v1 数学也没有 conic 分支）。
- `delta` 必须有限；零/近零 delta → 稳定失败，禁止静默 no-op。
- 批内实体数（含共享 owner 展开）必须 ≤ `SKETCH_EDIT_MAX_OPS_V2`，否则
  `web-sketch-v2-edit/too-many-ops`。

**移动集与共享顶点**：

1. 初始移动集 = 选中曲线。
2. 对每条曲线的每个结构顶点（start/end/center/…），按既有 all-owner 语义
   计算 co-owner；若顶点为 shared vertex，则**所有 owner 必须同批更新**。
   E1 已把 `sketch-v2-edit-tools.ts` 的共享顶点逻辑拆为导出的
   `expandSketchV2SharedVertexOwners` / `validateSketchV2SharedVertexMoves`；
   `planSharedVertexUpdates` 保留为薄封装（缺省选项 = C2-W08 原行为），
   **不复制第二套** role→geometry 映射与一致性预检。
3. **co-owner kind 白名单**：point/line/circle/arc/fitSpline；conic/ellipse/
   ellipticalArc/bezier/rectangle 等其它 kind → `transform-unsupported`
   （reason `unsupportedCoOwnerKind`）；允许 kind 但 role 不可映射 →
   `unmapped-role`；co-owner 为 external/relation → `external-reference`/
   `relation-product-hidden`；不完整共享移动 → `incomplete-shared-move`；
   位置不一致 → `position-mismatch`。
4. **co-owner class 不设限**（all-owner 拓扑完整性优先；construction/annotation
   co-owner 仍随批更新），但**选中实体**仍要求 `class:'normal'`（见上方准入）。
5. 同批发出 `updateEntity`，按 canonical entity id 排序以固定请求顺序；
   `idMap` 为空（无新身份）。

**已知残余（本切片）**：arc 两端点均为 shared vertex 而圆心未共享时，同批只移动
端点会使弧几何与圆心位置不一致，规划器按 `position-mismatch` 稳定 fail-closed——
这是本切片的**有意**行为（不是成功路径），E1 无该场景成功测试；完整处理需后续
切片的求解/约束拓扑能力。

**几何**：只平移。line 两端点、circle/arc 圆心、fitSpline 控制/拟合点均加
`(du,dv)`；半径不变、角度不变、约束不变。**不发** `createConstraint`/
`deleteConstraint`/`updateConstraintDimension`。

**失败码**：`transform-unsupported`、`transform-degenerate`（非有限/零 delta/
退化目标）、`transform-invalid-selection`；复用 `missing-entity`、
`external-reference`、`relation-product-hidden`、`unmapped-role`、
`position-mismatch`、`incomplete-shared-move`、`too-many-ops`。

**与 v1 的差异（必须登记）**：

1. **选择准入**：v1 只取 `part:'curve'` 且非 point 的实体，其余选择静默忽略
   （point-only 最终以 `no-selection` 失败，不是显式类型拒绝）；v2 对 mixed /
   point-only / 非曲线选择显式 fail-closed（`transform-unsupported` /
   `transform-invalid-selection`），不做部分移动。
2. **class 准入**：v1 不检查 `class`（construction/annotation 也会进入变换）；
   v2 只准入 `normal`，其余拒绝（construction 待 D-S4B-04）。
3. **kind 准入**：v1 的几何分支没有 default，不支持的 kind 被静默保持原样；
   v2 对 conic/ellipse/ellipticalArc/bezier/polyline/rectangle/regularPolygon/
   text/image 整批拒绝（`transform-unsupported`）。
4. **delta 准入**：v1 接受零 delta（返回成功且几何不变）；v2 对零/近零 delta
   稳定失败（`transform-degenerate`），禁止静默 no-op。
5. **共享顶点完整性**：v1 只改选中实体/直接引用 point；v2 为保证共享顶点与
   profile 闭合，采用 all-owner 同批更新；某些在 v1 会“只动一条边”的选择在 v2
   会 fail-closed（`incomplete-shared-move` 等）。

以上第 1-4 项是 **admission restrictions（准入限制）**、第 5 项是完整性约束，
都必须在差异台账/能力账本登记；这不是 1:1 差异修补，不得为了对齐 v1 而放宽
（P0-06）。

### 4.3 旋转/缩放（deferred，不在本切片）

- v1 语义：scale→rotate→translate；缩放时只改 refs 全在移动集内的
  radius/diameter/length/distance 驱动尺寸（`sketch-pattern.ts:232-246`）。
- v2 表达需要额外的 `updateConstraintDimension` 计划步骤：
  builder 已支持（`sketch-v2-editor.ts:442-458`），但通用计划类型未暴露
  （`sketch-v2-edit-plan.ts:48-92`）。这是一个 **web-only additive**，可另开
  S4b.2 AIRR addendum；不触碰 shared。
- 尺寸选择规则（哪些约束缩放、driving/expression/跨外部几何如何处理）仍缺
  SK-E09 证据；在证据或 Owner 显式 caveat 前**不得实现**，也不得用
  “只转不缩”冒充 rotate/scale。

### 4.4 工具接线

E1 只交付 **规划器 + 单测**，不改 `SketchMidlineTool` 的 `v2CommitKind`，不改
Transform gizmo/命令（E1 历史口径）。Owner 2026-12-13 第二轮授权 D-S4B-06 B：
Stage-1 工具接线已提交（Midline v2 提交 + Transform gizmo v2 translation-only）；
Stage-2 已在本分支工作区从 `SKETCH_V2_DISABLED_COMMANDS` 移除
`Sketch.Midline`/`sketchTransform` 并将 capability 翻 full，仅供运行产品
E2/E3。入口启用不等于 E2/E3 通过：证据未通过前不得合并；v1-equivalent
（auto-weld 未复制）/translation-only（无 rotate/scale/copy）caveat 仍有效，
账本记 `partial`。

---

## 5. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 无新 DTO；新增纯规划器模块与测试 | 无 | 无 | 单测 + 既有回归 | 无 |
| shared | **零修改**；不 bump `interfaceVersion`（当前 `1.92.0`） | 无 | 无 | builder 严格解析覆盖 | 无 |
| viewer/editor/itwinjs-core | 无 | 无 | 无 | 回归 | 无 |
| 私有 backend | 不改；现有 v2 handler 为未来产品 E2 依赖 | 无 | 无 | 本切片不运行 | 无 |
| imodel-native/Hub | 无 | 无 | 无 | — | 无 |

- 无配对 PR、无版本 train、无 X 项；S4b 的产品 E2 依赖仍是既有 paired backend
  1.92+ 与 S3 §8 的 11 个 gates。
- 若 E2 发现 binding/solver 映射不成立，处置是 **规划器 fail-closed + 保持禁用**，
  不是改 shared 或加后端兼容分支。

---

## 6. 数据/事务/安全

- 事实源：v2 `SketchDesignV2Read`（`getSketchDesign`/活动设计），不是 v1
  `Sketch.params`。
- 事务：一次确认 = 一次 `applySketchEdit` = 一个 `EditTxn` = 一次 undo；
  规划器是纯函数，无 RPC、无 store、无 undo 状态。
- 失败：本地规划失败零发送；服务端失败由 hook 保证零写，无部分 idMap/head。
- 权限：沿用写租约/ACL/session；不新增密钥、日志或跨文档引用。
- 旧数据：不迁移；v2-only 文档回滚仍按 ADR-FT-08（不是简单 revert）。

---

## 7. 测试与证据

### 7.1 E1 单元/契约（本切片交付）

实际文件（2026-12-13 已实现）：

- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-midline-plan.test.ts`（18 tests）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-transform-plan.test.ts`（51 tests）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-edit-tools.test.ts`
  （既有 47 tests，验证 C2-W08 缺省行为不变）

执行结果与命令见 `../evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md` §3
（3 files / 116 tests；web 全量 272 files / 4993 tests；`tsc --noEmit`、targeted
eslint 通过）。

Midline 用例：

- 成功：3 op 顺序、draftKey 固定、line 起止点 `B=2M−A`、point class normal、
  midpoint binding 形态；construction 输入时 line=construction、point=normal。
- 失败/零写：零长、非有限、缺失、非法 draftKey、重复 draftKey。
- 严格解析：`SketchEditBatchBuilder.build()` 通过；请求 JSON 固定（固定
  batchId/opId/draftKey）。
- 无产品路径：grep 证明禁用工具/命令未调用规划器。

Transform 用例：

- 成功：单选/多选 line/circle/arc/fitSpline 平移；circle/arc 半径不变；
  fitSpline 点全平移；op 顺序按 canonical id；idMap 空。
- 共享顶点：shared owner 未被选中时同批更新；external/relation owner →
  稳定失败零写；role 不可映射 → `unmapped-role`；不完整移动 →
  `incomplete-shared-move`；位置不一致 → `position-mismatch`。
- 不支持：point-only 选择、construction/annotation、conic/ellipse/bezier/
  polyline/rectangle/regularPolygon/text/image、external/relation 实体。
- 退化/上限：非有限 delta、零 delta、超过 1000 op。
- 严格解析：builder.build 通过；失败时零发送。

### 7.2 StandaloneDb / 真栈

- **StandaloneDb：本切片不适用**（无 shared/RPC/schema/iModel/工具事务变更）。
  若后续需要后端配对，StandaloneDb 属私有 backend X 项，证据留在私有仓，
  公开仓只登记结论与证据 ID。
- **E2 test-only 规划器集成：PASS（2026-12-13）**。独立
  Playwright spec/config/runner 在既有 release stack（291xx 代理）+ candidate MS
  （local, non-release）上、以真实 1.0.5 fixture 走
  `createSketchEditBatch` → shared 严格 `build()` → `commitSketchV2Edit` →
  `applySketchEdit`；2 passed/20.0s，覆盖 A–E、undo/redo、本地失败零写、push 与
  冷重开（见 §7.5）。**环境不是隔离 compose 栈/fresh DB：只有 Vite 与新建 Hub
  项目隔离；这是 test-only 页面适配器集成，不是产品 E2/UI、不是 live、不是工具启用，
  也不是 1:1；页面 sessionId 为合成值，不是真实租约。**
- **E2 产品/工具路径：PASS（2026-12-13）**。真实 Ribbon/工具/gizmo/选择权威，
  2 passed/49.8s；证据见 `../evidence/S4B-PRODUCT-E2-2026-12-13.md`。环境为
  配对 1.93 source-mode MS + release 栈代理、output off；非 artifact-mode、
  非 live/1:1、非独立 QA。
- **E3 产品 e2e：PASS（2026-12-13）**。output ON，2 passed/37.3s；证据见
  `../evidence/S4B-PRODUCT-E3-2026-12-13.md`。非 artifact-mode、非 live/1:1、
  非独立 QA；合并仍待独立评审。
- 未执行项一律写“未执行”，不得写 PASS。

### 7.3 SK-C02 live 采集清单（Midline）

| 维度 | 必须采集 |
|---|---|
| OS-UI | Ribbon/飞菜单位置与名称；点击顺序（中点→端点）；构造模式默认；移动端可否创建（Help 提示仅查看/编辑） |
| OS-DEF | 是否自动生成可见 `point`；point 是 normal 还是 construction；是否自动生成 `midpoint` 约束；是否还有其它自动约束/推断 |
| OS-BEH | DOF；重编辑中点/端点；在 transform/mirror/pattern 中的行为；undo/redo；删除线/点后的约束行为 |
| OS-GEO | 端点关于中点的对称/共线；零长/退化拒绝；长度/方向读数 |
| OS-ERR | 失败文案/提示；无效输入是否零写 |
| 验收 | OS-UI/OS-BEH/OS-ERR/OS-GEO 记录 + 第二人复核；accepted，或 Owner 显式 blocked-evidence/caveat；Help/FreeCAD 不算 live |

### 7.4 SK-E09 live 采集清单（Transform）

| 维度 | 必须采集 |
|---|---|
| OS-UI | move/rotate/scale 入口与模式切换；基点/轴选择；copy 选项；90/270 特殊角 |
| OS-DEF | 0/180、90/270 时 H/V 约束是否互换；有向尺寸是否删除/重定向；构造几何处理 |
| OS-BEH | 驱动尺寸缩放/保持规则；driven/expression 尺寸；约束转换；DOF；undo/redo；重编辑 |
| OS-GEO | 平移/旋转/均匀缩放后的坐标/半径/角度；非均匀/剪切是否拒绝 |
| OS-ERR | 失败文案；无效选择/退化是否零写 |
| 验收 | 同上；accepted 或 Owner 显式 caveat；未 accepted 不得标 `F`/1:1 |

### 7.5 E2 test-only 规划器集成（2026-12-13）

证据：`../evidence/S4B-TESTONLY-E2-PLANNERS-2026-12-13.md`（提交 `9455ebaed9`，
仅 spec/config/runner）。

- **资产**：独立 spec `sketch-v2-s4b-planners.spec.ts`、独立 config
  `playwright.sketch-v2-s4b.config.ts`、runner `scripts/e2e-sketch-v2-s4b.ps1`；
  test-only 页面适配器动态导入规划器/计划层/编辑器模块，使用真实
  `createSketchEditBatch` / shared 严格 `build()` / `commitSketchV2Edit` /
  `applySketchEdit`。
- **环境**：既有 `tiangong-kaiwu-release` Hub/WA/Azurite 经 291xx 代理；candidate MS
  （local, non-release）经 `:29101` 代理。只有 Vite `:15316` 与新建 Hub 项目隔离，
  不是隔离 compose 栈、不是 fresh DB。
- **门禁**：11 个精确 flags + 空 highWaterDir 的 stack state（Node 侧与 runner
  双校验；flags 为 operator 声明，不做进程内省）、独立 Web 端口 15316、output off、
  auth session 恢复、证据脱敏、Docker 容器不变检查。
- **结果**：2 passed（auth setup + spec）/ 0 skipped / 0 unexpected / 0 flaky，
  20.0s，无 NOT RUN；`%TEMP%\sketch-v2-s4b-e2e-20261213-112621`（脱敏）。
- **覆盖**：A rev2/seq2 创建 L1+L3；B rev3/seq3 SK-C13 共享顶点（L1/end +
  L2/start）；C rev4/seq4 Midline line `(8,-1)→(-4,7)`、point `(2,3)`、midpoint
  精确 bindings、solve `underConstrained`/dof 12；D rev5/seq5 仅 L3
  `updateEntity`、idMap 空；E rev6/seq6 L1+L2 canonical 顺序、共享顶点 nominal
  `(11,2)`；产品 Ribbon undo/redo rev5↔rev6、恰 5 次 `applySketchEdit` 发送（仅用于提交后
  事务验证，不是 Midline/Transform 产品工具/UI 路径）；
  零长 Midline 本地失败零发送/零写；push changeset；冷重开 attempt 1
  rev6/seq6、5 实体/1 约束、零 output 记录、零设计写 RPC。
- **边界**：test-only 适配器与合成页面 session（`s4b-e2e-page-session`）不是产品
  路径/真实租约；工具仍禁用/未接线；无 E3/UI/live/1:1/QA；output off 且
  `outputEligible` 未断言。

---

## 8. 回滚与发布

- 回滚 = revert 本切片提交并重建 web；无数据迁移、无用户可见行为变化
  （工具仍禁用、能力状态不变）。
- 若新增测试/文档导致 bundle 哈希刷新，随同 PR 回滚并重新生成 bundle。
- v2 已写文档的回滚仍按 ADR-FT-08：需要 paired backend 回滚或恢复，不是简单 revert。
- 本切片不发布、不 bump 版本、不产生 release artifact。

---

## 9. 决策表（Owner 2026-12-13：E1 授权）

| 编号 | 决策 | 选项 | 结论/建议 | 影响/门禁 |
|---|---|---|---|---|
| D-S4B-01 | 证据路径 | A 采集 SK-C02/SK-E09 live；B Owner 显式接受“v1-equivalent、非 1:1” caveat；C 继续 BLOCKED | **Owner 2026-12-13 选 B** | 仅 E1 v1-equivalent；无 live 不得写 1:1 |
| D-S4B-02 | 切片实现授权 | 批准/修改后批准/拒绝本 AIRR | **Owner 2026-12-13 批准 E1** | 仅规划器/测试；工具禁用 |
| D-S4B-03 | 范围 | A Midline v1-equivalent + Transform translation-only；B 加 rotate/scale；C 只 Midline | **A（本次授权范围）** | B 另需 S4b.2 addendum 与证据 |
| D-S4B-04 | Transform construction 实体 | 排除（S1）/ 纳入 | **排除（本次）**；待证据或独立决策 | 纳入会扩大 solver/尺寸语义面 |
| D-S4B-05 | rotation/scale 计划步骤 | A 暂缓；B 现在加 web-only `updateConstraintDimension` 步骤 | **A（本次）** | B 需要 SK-E09 或独立 AIRR |
| D-S4B-06 | 工具接线/启用 | A 只交付规划器，工具保持禁用；B 分阶段接线并在产品 E2/E3 通过后解除禁用 | **Owner 2026-12-13 第二轮选 B**（见 `OWNER-AUTHORIZATION-2026-12-13.md`） | 先接线后启用；启用必须等候选栈产品 E2/E3；live caveat 仍有效 |
| D-S4B-07 | shared/版本 | 零修改 / additive | **零修改** | 任何 shared 变更需另立 ADR/CCB |
| D-S4B-08 | 1:1 宣称 | 允许/禁止 | **禁止** | 无 live 证据不得写 1:1 或 `supported/full` |

---

## 10. 风险与不宣称

| 风险 | 处置 |
|---|---|
| 无 live 证据导致语义偏差 | 只实现 v1-equivalent 子集；SK-C02/SK-E09 清单逐项采集或显式 caveat |
| midpoint binding solver 映射（E2 test-only 已证本 fixture；其它形状/约束未证） | E2 gate；失败零写；不得拆批/无约束线/回落 v1 |
| 共享顶点/外部 owner | all-owner 展开 + 稳定 fail-closed；不得部分移动 |
| v1 与 v2 端点模型不同 | 明确登记差异；以 v2 完整性优先，不为对齐 v1 放宽 |
| 工具误启用/过度宣称 | Stage-2 变更以单测钉死（disabled set 无 Midline/Transform、capability full、其余命令仍 fail-closed），scope notes/账本记 `partial` + v1-equivalent/translation-only caveat；产品 E2/E3 未过前不得合并 |
| 过度宣称 | 账本不动；真栈未执行写“未执行”；不写 full/supported |

**不宣称**：本文件不宣称 S4b 完成、Midline/Transform 可用、Onshape 1:1、
live/artifact-mode/release/QA 通过、接口冻结、能力 `supported/full` 或 Gate
变化；不包含私有源码、native 证据或密钥。

---

## 11. 评审结论（E1 + E2 test-only 已记录，其余 pending）

| 项 | 状态 |
|---|---|
| 复用矩阵完成 | 是（§2） |
| 跨仓影响明确 | 是（§5） |
| P0 例外已登记 | 不适用（无 shared/backend/native 变更） |
| ADR | 不需要（slice AIRR；shared 零修改） |
| Owner 实现授权 | **2026-12-13 授权 E1（B caveat；仅规划器，工具禁用）；2026-12-13 第二轮授权产品接线/启用（D-S4B-06 B）** |
| E1 实现 | **2026-12-13 已实现**（Midline 18 + Transform 51 单测；edit-tools 47 回归；web 全量 272 files/4993 tests、`tsc --noEmit`、targeted eslint 通过；证据见 `../evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md`） |
| 独立技术复核 | **已完成；发现项（arc co-owner 顺序、malformed 输入守卫、early op cap/Map、tautological idMap 断言、co-owner kind 白名单）修复后复核通过；不替代人类 QA/owner 签字** |
| E2 test-only 规划器集成 | **PASS（2026-12-13）**：独立 spec/config/runner（`9455ebaed9`）；既有 release stack（291xx 代理）+ candidate MS（local, non-release）；2 passed/20.0s；A–E、undo/redo、零长失败零写、push、冷重开；证据见 `../evidence/S4B-TESTONLY-E2-PLANNERS-2026-12-13.md`。**非产品 E2/UI、非 live、非 1:1、非隔离栈/fresh DB；gates 为 operator 声明；合成页面 session 不是真实租约** |
| Stage-2 入口启用 | **已在本分支落地（未合并）**：`SKETCH_V2_DISABLED_COMMANDS` 移除 `Sketch.Midline`/`sketchTransform`；capability `full`；scope notes/账本保留 v1-equivalent（auto-weld 未复制）/translation-only（无 rotate/scale/copy）caveat，账本状态 `partial`；单测钉死其余命令仍 fail-closed |
| **E2 产品路径** | **PASS（2026-12-13）**：真实 Ribbon + canvas 工具/gizmo + 选择权威；2 passed/49.8s；M1–M3/T0–T3/P1/R1 全 PASS；证据见 `../evidence/S4B-PRODUCT-E2-2026-12-13.md`。**配对 1.93 source-mode MS + release 栈代理；output off；非 artifact-mode、非 live/1:1、非独立 QA** |
| **E3 产品路径** | **PASS（2026-12-13）**：output ON、真实 v2 UI/Transform/Midline Ribbon/FeatureDialog/applyFeatureOp；2 passed/37.3s；R0/N1/T1/M1/U1/E1/U2/C1 全 PASS；extrude 体积 1000（200 mm²×5 mm）；证据见 `../evidence/S4B-PRODUCT-E3-2026-12-13.md`。**Midline 为独立共存几何、不属于被拉伸 profile；非 artifact-mode/live/1:1/独立 QA** |
| live/QA | **live 未采集/QA 未签**（SK-C02/SK-E09 `not-collected`；人类 QA 未签） |
| 结论 | **E1 + E2 test-only + E2/E3 产品路径 PASS；Stage-1 接线与 Stage-2 入口已在本分支落地；live/1:1/release/独立 QA 仍未完成；source-mode 证据不等于 artifact-mode/发布** |

---

## 12. 产品接线/启用 addendum（Owner 2026-12-13 第二轮授权）

> 本节记录实现授权与边界。**实施状态（2026-12-13）：Stage-1 工具接线已实现并
> 提交；Stage-2 入口启用已在本分支落地；产品 E2（output off）与 E3（output ON）
> 已于 2026-12-13 通过（source-mode），尚未合并。** live/独立 QA 未签收。
> 依据 `OWNER-AUTHORIZATION-2026-12-13.md` 与 D-S4B-06 B。

### 12.1 分阶段范围

1. **Stage 1（接线，保持禁用）**：Midline 接入 `SketchMidlineTool` 的 v2 提交
   （新增 per-commit draftKey，避免 `mergeSketchEditIdMap` 冲突）；Transform 接入
   `SketchPatternGizmo` 的 v2 translation-only 分支与工具准入；所有写仍走
   `commitSketchV2EditPlan` → `applyV2Edit`，一次确认一个批次/一个 undo。
2. **Stage 2（启用）**：本分支工作区已从
   `SKETCH_V2_DISABLED_COMMANDS` 移除 `Sketch.Midline` / `sketchTransform`，
   更新 capability 与 scope note（Midline v1-equivalent；Transform 仅平移），
   **仅用于运行候选栈产品 E2/E3**。该变更尚未合并；只有产品 E2/E3
   证据通过并由独立 runner/QA 签收后才可合并，否则恢复禁用集。
3. **明确不做**：rotate/scale/copy、relation/external/projected/imported 选择、
   第二套写 API/选择/undo、shared/backend/native 变更。

### 12.2 证据门

- 产品 E2：真实 Ribbon/工具手势，Midline 两次提交、Transform 平移/共享顶点/
  失败零写、undo/redo、冷重开、零 V1 草图写。
- 产品 E3：output ON（在 S4f 输出路径可用后）闭合 profile → output/RegionRefV2
  → extrude，体积/冷重开；未执行写“未执行”。
- candidate artifact-layout 产品 E2/E3 可作门禁证据；live SK-C02/SK-E09 仍
  `not-collected`，按 v1-equivalent caveat 记录，不宣称 1:1/`full`。
- 独立 runner/QA；实现者不得自证。

### 12.3 回滚

- 启用前回滚 = 移除接线提交并重建 web；工具仍为禁用，无数据迁移。
- 启用后回滚 = 恢复禁用集/capability 并重建 web；已写 v2 文档按 ADR-FT-08
  处理，不做 legacy 回写。
- 不修改 shared、后端或 schema，因此无配对回滚。

---

## 13. 参考

- [S4b E1 静态证据](../evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md)
- [S4b E2 test-only 规划器集成证据](../evidence/S4B-TESTONLY-E2-PLANNERS-2026-12-13.md)
- [S4/S5 剩余门禁状态矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)
- [AIRR S4 v2 补齐计划](AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md)
- [AIRR FT-08 / S4a Web 规划器](AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md)
- [ADR-P1A 草图曲线广度草案](ADR-P1A-SKETCH-CURVE-BREADTH-DRAFT-2026-12-10.md)（SK-C02、OD-2）
- [ADR-P1A 草图关系草案](ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md)（SK-E09、ARB-4）
- [ADR-FT-08 单轨 v2-only](ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md)
- [状态定义](../parity/STATUS-DEFINITIONS.md)、[能力账本](../parity/CAPABILITY-LEDGER.md)
- 代码：`luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`、
  `internal/sketch-pattern.ts`、`internal/sketch-v2-edit-plan.ts`、
  `internal/sketch-v2-edit-tools.ts`、`internal/sketch-v2-editor.ts`；
  `luban-cad/packages/shared/src/rpc/v2-fields.ts`、
  `src/rpc/LubanFeatureRpcInterface.ts`、`src/modeling/sketch-ir.ts`

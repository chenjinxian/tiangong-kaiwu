# C2-W02 — v2 尺寸内联编辑证据（2026-12-09）

**状态：实现完成（web 单元/mock 切片、默认 off）；不是 C2/C13 完成、不是 v1 退役、
不是尺寸工具产品启用、不是 1:1 声明。Gate 不变（G0 NO-GO、G1 formal 0/15、Stage 1
未启动）。未 commit/push/publish。**

依据：v2 唯一前进路线；W-02。v2 尺寸显示（C2-W07）与创建写路径（C2-W07 tools）
已分别落地；本切片补上 **既有 v2 尺寸的标签内联编辑**：默认 off，仅在
`VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` + 活动 v2 设计下可达，
一次 `applyV2Edit` 单 `updateConstraintDimension`，可 undo；v1 标签编辑路径逐字不变。

---

## 1. 门控与范围

| 边界 | 事实 |
|---|---|
| 挂载门 | `v2Active && showConstraints && canEdit && !sketchPatternSession` **且** `resolveSketchV2DeleteDragGate` = v2（`VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` + 活动草图元素 id 与该 v2 设计视图 pin 一致） |
| 只读面 | shadow/editor off/legacy 不挂载 v2 编辑器；v1 `SketchDimensionEditor` 继续只在 `!v2Active` 挂载，逐字回归 |
| 数据源 | 只消费 `getSketchDesign` 严格解析后的 `SketchDesignV2Read`；不读 v1 DTO/数字 id，不按坐标反推身份 |
| 命中源 | 复用 `useSketchV2Dimensions` 的 annotations（与画布绘制同一 `layoutSketchDimensions`/`sketchDimensionLabels` 布局事实源），不复制第二套标注/避让逻辑 |
| 选择 | 唯一选择权威 `store.canvas.selection` 的 `sketchV2Constraint` 条目；与 C2-W05 Delete 同一身份/键（`sketchV2Constraint:<sketchId>:<constraintId>`） |
| 写 | 一次 `applyV2Edit` = 一个批次 = 单个 `updateConstraintDimension`；不写 params/BIS、不铸造 ID、不新增 undo 状态机 |
| 禁止 | 不调用 v1 `applyConstraintValue`/`updateSketch`/`updateSketchConstraint`；不回退 legacy；不做 driven toggle/表达式/拖放 |
| 契约/能力 | 未改 shared/RPC/schema/能力表/注册/ribbon；无新工具、无第二交互 |

---

## 2. 标签命中 / 选择（与 v1 同口径）

- v2 标注 id 为 `dimension-<constraintId>`（`buildSketchV2Dimensions` 同源），其中
  `constraintId` 是 shared canonical `StableId`（`lbid_` + 32 hex）。
- 新增 `canonicalConstraintIdFromDimensionLabel(id)`：
  - 只接受 `dimension-` + `isCanonicalStableId`；v1 数字 id、负预览哨兵、大小写/长度
    错误、额外后缀一律 `null`（fail-closed）。
  - 命中后用 constraintId 在当前设计 `definition.constraints` 精确查找；不存在/
    非 dimension → 不选中、不打开。**绝不使用数组下标**。
- 单击标签 → 宿主 `selectSketchV2Constraint(constraintId)` 写 store：
  - 条目 = `sketchV2ConstraintToCanvasSelection(design.sketchId, constraintId)`
    （`kind:'sketchV2Constraint'`、`id`/`sketchV2ConstraintId` = constraintId、
    `sketchId` = canonical 设计 id）。
  - 与实体/顶点选择互斥（选中尺寸时清 v2 entity/vertex 与 legacy 草图条目），
    不新增第二选择状态。
- 双击标签 → 打开值弹层（见 §3）。driven 尺寸与 v1 一致：可单击选中，双击
  **静默 no-op**（不打开、不写；首切片不做 driven toggle）。
- 点击画布空白 → `onSelectConstraint(null)` 清尺寸选择（交由既有 v2 拾取层/
  选择权威统一清空）。
- 覆盖层让位：`SketchV2EntityPicker` 新增可选 `isOverlayPoint`；标签命中点不启动
  实体拾取/拖拽、不清选择，由标签编辑器处理。缺省不传时行为逐字不变（单测覆盖）。
- 相机变化：`viewport.onViewChanged` → 标签屏幕位置重算（命中跟随绘制）。

---

## 3. 值弹层（复用 `SketchValuePopup`）

- 打开时发出既有 `dimensionCandidate` 事件，带可选 `v2` 段（C2-W07 桥，新增三个
  **可选**字段，v1/v2 创建候选行为不变）：
  - `unitSuffix`：长度 `mm`、角度 `deg`、conicRho `ratio`；
  - `steppable`：rho 为 false（无量纲，方向键不 ±1）；
  - `initialDisplayText`：与画布标签同格式的数值文本（长度 2 位、角度 3 位（deg）、
    rho 4 位，去尾零）；
  - `initialContractValue`：打开时的精确契约 nominal（长度 mm / 角度 rad / rho
    unitless）；
  - `cancelOnBlur: true`：失焦即取消（零写）。
- 预填值 = `dimension.nominal`（设计尺寸事实），不是 solved/测量值；角度由契约 rad
  换算为显示 deg。conicRho 显示 `geometry.rho` 的唯一设计事实（shared parser 同源）。
- 提交语义：
  - Enter/✓ → 一次 `v2.commit(value)`；输入文本**未改动**时提交
    `initialContractValue` 精确值（避免“标签显示舍入”改写设计值）；改动后提交
    `evaluateDimensionInput` 解析值（角度按度输入、换算为 rad）。
  - 表达式输入：v2 候选本地稳定拒绝（C2-W07 既有语义），不写。
  - ESC/取消/失焦 → 关闭，零写；切换活动草图 → `SketchValuePopup` 既有 effect
    关闭候选（零写），宿主提交前还会重校验 pin。
  - 服务端失败 → 保留弹层与输入、显示本地化错误（含稳定码），Enter 可重试；
    成功 → 关闭弹层，`applyV2Edit` 内部刷新设计读面，显示 hook 自动重建标注。

---

## 4. 提交载荷与校验（一次 `updateConstraintDimension`）

纯逻辑：`internal/sketch-v2-dimension-edit.ts`。

1. 可用性：`resolveSketchDimensionV2Availability`（editor=enforce、v2 mode≠off、
   活动草图对应的严格 v2 设计、合法平面帧）。
2. pin 三路重校验：活动草图元素 id、连接 key、设计 canonical id（任一变化 →
   `web-sketch-dimension-v2/write-target-changed`，零派发）。
3. 当前设计按 constraintId 重新查找（不存在 → `stale-dimension`）；仍是 dimension
   且量纲（length/angle/ratio）与打开时一致（否则 `stale-dimension`）。
4. 值域：
   - 长度：有限且 > 0（mm）；
   - 角度：有限且 0 < rad < π（弹层已按度校验 0<deg<180 并换算）；
   - rho：严格 0 < rho < 1（`isValidConicRho`；0/1/负数/非有限 →
     `ratio-out-of-range`）。
5. 载荷：
   ```ts
   builder.updateConstraintDimension(constraintId, {
     nominal,          // 长度 {value, unit:'mm', dimension:{length:1}}
                       // 角度 {value, unit:'rad', dimension:{angle:1}}
                       // rho  {value, unit:'unitless', dimension:{}}
     driving,          // 首切片 = 当前/打开时的既有值（从不切换）
   });
   ```
6. 服务端失败原样返回 outcome（不伪成功）；同一输入可重试。

**删除联动**：同一 `sketchV2Constraint` 选择条目直接进入 C2-W05
`planSketchV2Delete` 的 `constraintIds`（单测断言），因此编辑选择与 Delete 选择
身份一致。

---

## 5. 明确未做 / 后置

| 项 | 状态/原因 |
|---|---|
| driven ↔ driving 切换 | 后置；首切片双击 driven = no-op，提交载荷始终保留既有 driving |
| 表达式尺寸 | v2 契约没有 dimension expression 字段；弹层稳定拒绝 |
| 尺寸拖放/放置持久化/分支切换 | 未做（不属于标签内联编辑） |
| 尺寸创建/显示/约束创建/Delete-drag 逻辑 | 未改；只复用 annotations/选择/写通道（附加可选字段与覆盖层让位参数） |
| 真栈/求解器/undo/冷开/视觉基线/Playwright | **未运行**（任务禁止 dev server/Playwright/隔离真栈）；无 solver 正确性/几何满足尺寸声明 |
| CCB/能力账本/接口冻结/发布 | 未改、未发布；默认 off |
| C2/C13/1:1/v1 退役 | 未宣称 |

---

## 6. 实现文件

- 新增：
  - `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimension-edit.ts`
    （标注身份、nominal 显示格式、值域、pin/设计/量纲复验、单次提交纯逻辑）
  - `luban-cad/apps/web/src/modules/part-studio/components/SketchV2DimensionEditor.tsx`
    （v2 标签命中/选择/双击打开值弹层；driven no-op；覆盖层让位注册）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-dimension-edit.test.ts`（18 tests）
  - `luban-cad/apps/web/src/modules/part-studio/test/SketchV2DimensionEditor.test.tsx`（13 tests）
  - `docs/architecture/C2-W02-DIMENSION-INLINE-EDIT-V2-EVIDENCE-2026-12-09.md`（本文档）
- 修改（最小、附加）：
  - `internal/sketch-dimension-picker.ts`（`canonicalConstraintIdFromDimensionLabel`）
  - `internal/sketch-v2-selection.ts`（`sketchV2ConstraintToCanvasSelection`）
  - `internal/sketch-v2-dimension-edit.ts` 依赖：
    `tools/sketch/sketch-dimension-v2-logic.ts`（新增 stale-dimension/not-editable
    稳定码与 `makeSketchDimensionV2Failure`，不改既有分支）
  - `tools/sketch/sketch-tool-events.ts`（`SketchDimensionV2Candidate` 三个可选字段）
  - `components/SketchValuePopup.tsx`（仅 v2 候选新字段生效：预填文本、未改动精确值、
    失焦取消；v1/v2 创建候选路径不变）
  - `components/SketchV2EntityPicker.tsx`（可选 `isOverlayPoint`，缺省行为不变）
  - `hooks/useSketchV2Dimensions.ts`（返回 annotations；显示行为不变）
  - `components/PartStudioCanvas.tsx`（挂载门、选择映射、pin/提交接线、覆盖层让位）
  - `common/i18n/locales/{en,zh-CN}/part-studio.json`（两条 v2 文案键）
  - 相邻测试：`sketch-dimension-picker.test.ts`（+2）、`sketch-v2-selection.test.ts`
    （+1）、`SketchValuePopup.v2.test.tsx`（+4）、`SketchV2EntityPicker.test.tsx`
    （+1）、`PartStudioCanvas.test.tsx`（+2，含 v2 设计夹具补一条 dimension）
- 未改：v1 `SketchDimensionEditor`、shared/RPC/schema/能力表/注册/ribbon、
  `sketch-v2-dimensions.ts` 显示投影、C2 创建/约束/Delete-drag 逻辑、
  `docs/README.md`、V2 计划。

---

## 7. 测试与验证（实际计数）

| 验证 | 命令 | 结果 |
|---|---|---|
| 本切片新测试 | `vitest run`（`sketch-v2-dimension-edit` + `SketchV2DimensionEditor` + `SketchValuePopup.v2`） | **3 files / 42 tests passed** |
| 相邻批 | `vitest run`（v2 dimensions/pick/logic/tool/delete-drag/editor、v1 editor、conic rho、dimension value/expression） | **10 files / 250 tests passed** |
| Canvas 套件 | `vitest run src/modules/part-studio/test/PartStudioCanvas.test.tsx` | **1 file / 68 tests passed** |
| Entity picker | `vitest run src/modules/part-studio/test/SketchV2EntityPicker.test.tsx` | **1 file / 13 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **239 files / 4244 tests passed**（任务给定基线 237 files / 4203 tests；净 +2 files / +41 tests） |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | 通过（零输出） |
| ESLint | 受影响文件（新增/修改/相邻测试，共 17 个） | 通过（零输出） |

覆盖点：

- 身份：`dimension-<lbid_>` → canonical constraintId；v1 数字 id/负哨兵/大小写/
  长度/后缀错误 → null；DOM 标记不含数字 id。
- 命中/选择：annotation 中心单击 → 选中同一 constraintId；选中高亮；空白清空；
  覆盖层命中 true/false；相机变化后命中跟随；canEdit=false 全 no-op。
- 双击候选：horizontal（mm/10/预填 `10`）、angle（deg/45°/契约 π/4）、conicRho
  （ratio/0.5/不步进）；提交闭包传 pin/constraintId/量纲/契约值；失败文案返回。
- 拒绝：driven 双击 no-op；v1 数字 id/未知 canonical id 不打开不选中。
- 纯逻辑：nominal → 显示格式（长度 2 位/角度 3 位/rho 4 位）；长度 >0、角度
  (0,π)、rho 严格 (0,1)；一次 updateConstraintDimension 载荷（mm/rad/unitless +
  原 driving）；v1 写通道零调用；pin 三路/约束缺失/量纲变化/门禁/非法值全部零写；
  服务端失败不伪成功且可重试；编辑选择进入 Delete 计划。
- 弹层：`initialDisplayText` 预填且未改动提交精确 `initialContractValue`（1/3 不被
  0.3333 截断）；改动后提交解析值；失焦/ESC/取消零写；v2 创建候选失焦行为不变。

备注：web 全量运行期间 jsdom 打印既有
`HTMLCanvasElement.prototype.getContext` 未实现日志（`SketchEntityPicker` 测试噪声），
不影响结果（239 files / 4244 tests 全部通过）。

---

## 8. 风险与未决

1. **nominal ≠ solved**：标签显示由 design nominal 几何测量；值弹层编辑的是
   `dimension.nominal`（设计意图）。未求解/名义几何不一致时，编辑后标签可能仍显示
   当前画出的名义值；本切片不提供 solve 正确性证据。
2. **显示格式舍入边界**：预填与标签同格式（长度 2 位/角度 3 位/rho 4 位）。未改动
   提交用精确 `initialContractValue`，但用户若按显示文本改后再改回，可能提交舍入
   值；rho 0.99999 显示为 `ρ1`（既有显示边界），若用户显式输入 1 会被值域拒绝。
   极小长度（<0.005 mm）显示为 `0` 时，弹层按显示文本预填会被既有数值校验拒绝
   （不伪造成功；可改为手工输入有效值）。未在真栈/像素层验证。
3. **driven 只读**：与 v1 W31-A 一致；首切片不做驱动/从动切换。
4. **后端求解器映射未验证**：本切片只证明 web 生成 shared 合法
   `updateConstraintDimension`；各 subfamily 的 backend/solver 接受度与求解结果
   未在公开仓验证（未跑真栈）。显示层可编辑所有有标注的 subfamily（含 arcLength/
   splinePoint/centerline），后端若拒绝会原样显示错误、不伪成功。
5. **真栈后置**：无 v2 undo/冷重开/多用户/视觉基线证据；不宣称产品可用。
6. **无 CCB/发布**：默认 off；未改能力账本/接口冻结/文档索引；不宣称 C2/C13/1:1。

---

## 9. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据；不宣称 C2/C13
完成、v1 退役、产品启用或 1:1。

# C2-W06 — v2 约束 glyph 命中/选择/Delete/悬停切片证据（2026-12-09）

**状态：实现完成（web enforce-v2 默认 off、单元/jsdom 证据）；不是 C2 完成、
不是 C13 完成、不是产品启用、不是 v1 退役、不是 1:1 声明。Gate 不变
（G0 NO-GO、G1 formal 0/15、Stage 1 未启动）。未 commit/push/publish。**

依据：v2 唯一前进路线。v2 约束创建/显示/glyph/Delete 已实现（C2-W06 系列、
C2-W05），但 v2 约束 glyph 此前不可拾取/选择/删除（v1 有 glyph hover/选择
路径）。本切片补齐 v2 glyph 的屏幕命中、单击选择、C2-W05 Delete 消费与悬停
联动；v1 路径逐字不变，无能力/注册/契约变更。

---

## 1. 范围与门控

| 维度 | 事实 |
|---|---|
| 显示 | 不变：`useSketchV2ConstraintGlyphs` 仍以 viewer `SketchConstraintGlyphsDecoration` 绘制；hook 现**额外返回**同一份 annotations（显示与命中共用，不重算第二份） |
| 拾取挂载 | 仅 enforce v2：宿主 `v2EditGate.kind==='v2'`（editor=enforce + v2 mode≠off + 活动 v2 设计）+ `canEdit` + `showConstraintsForSketch` + 非阵列会话；复用既有 `SketchV2DimensionEditor` 覆盖层 |
| 身份 | canonical `lbid_` constraintId（`constraint-<lbid_>` 经 shared `isCanonicalStableId` 严格解析）；v1 数字 id/哨兵/数组下标/畸形 id 一律 fail-closed |
| 选择 | 唯一选择权威 `store.canvas.selection` 的 `sketchV2Constraint` 条目（`sketchV2ConstraintToCanvasSelection`；与 C2-W02 尺寸标签、C2-W05 Delete 同一形状/键） |
| Delete | **不新增第二路径**：沿用 C2-W05 `SketchV2EntityPicker` keydown（edit 门）→ `deleteSelectedSketchV2` → 一个 `applyV2Edit` 批次（constraint-only → 单 `deleteConstraint`）；输入框/树/侧栏焦点保护沿用 |
| 悬停 | 可选低风险：glyph → 设计内 entity/vertex binding 的稳定实体 id（升序去重）；经既有 `useSketchV2Decorations` 第 4 参 `highlightedEntityIds` 进入 viewer design-nominal 高亮（该参数此前已存在、未接线）。只显示，不写模型/不改选择 |
| v1 回归 | v1 `SketchDimensionEditor`、`sketch-constraint-glyphs.ts`、`sketch-dimension-picker.ts` 未改；`constraintIdFromGlyphId` 数字解析逐字不变（测试钉） |
| 契约/工具 | 未改 shared/RPC/schema/能力表；未改约束创建工具、glyph builder、Delete 计划/提交逻辑 |

---

## 2. 命中/选择决定

1. **布局与命中纯函数复用**：`viewer.layoutSketchConstraintGlyphs`（与装饰器
   绘制同源）+ web `hitTestSketchConstraintGlyph`（方块矩形 + tolerance 1px，
   框内取中心最近者）。v2 只在 id 解析层增加严格 canonical 判定。
2. **Glyph id → identity**：`canonicalConstraintIdFromGlyphId` 仅接受
   `constraint-lbid_<32 lowercase hex>`；`constraint-42`、`constraint--1000`、
   `dimension-*`、大写/长度不符 → null。命中结果还会在设计
   `definition.constraints` 中复验存在，陈旧/未知约束不选中。
3. **单击语义（与 v1 同一覆盖层顺序）**：尺寸标签命中优先 → 否则 glyph 命中
   → 否则空白清空。glyph 命中时 `preventDefault/stopPropagation`、把焦点从
   输入控件收回画布，并调用宿主 `onSelectConstraint(constraintId)`；宿主写
   `store.canvas.selection`（清掉既有 v2 实体/顶点选择，与尺寸标签同口径）。
4. **覆盖层让位（防双触发）**：同一 `overlayHitTestRef` 现同时注册标签与 glyph
   命中。`SketchV2EntityPicker` 在 pointerdown/move 看到覆盖层命中即返回，
   不再把 glyph 点击当作实体拾取或空白清空。glyph 选择与实体拾取使用同一个
   window capture 监听器（本组件），不新增第二 pointerdown 通道。
5. **点击空白/普通实体**：语义保持——空白点击在既有 `selectedConstraintId`
   非空时回调 null；实体点击由 v2 拾取层按既有行为替换选择。
6. **多 glyph/重叠**：布局避让（向右 22px 步进）后各框心稳定命中各自
   canonical id；同一设计重复布局 byte-identical（纯函数测试）。
7. **DOM 观测面**：enforce 挂载时渲染 `data-testid="sketch-v2-constraint-glyph"`
   的 aria-hidden 标记（id/kind/center/selected），选中时复用既有
   `part-studio-constraint-glyph-highlight`（#e2f0fa、multiply、pointer-events
   none）。chip/符号仍由 viewer canvas 绘制。

## 3. Delete 消费链（复用，不新增）

```
glyph 单击 → onSelectConstraint(id)
  → store.canvas.selection = [sketchV2Constraint{id, sketchId, sketchV2ConstraintId}]
Delete/Backspace → SketchV2EntityPicker keydown（edit 门 + 输入框/树/侧栏守卫）
  → deleteSelectedSketchV2()
  → planSketchV2Delete(design, selection) = { constraintIds:[id], entityIds:[] }
  → 一次 system.applyV2Edit(builder.deleteConstraint(id))
  → 成功清空 v2 选择；失败整批零写 + 本地化错误
```

## 4. 悬停映射

- `sketchV2ConstraintEntityIds(design, constraintId)`：
  `entity` binding → `entityId`；`vertex` binding → 其 `entityId`；
  `origin`/`external` binding、设计外实体、未知约束 → 跳过/空（不猜）。
- 编辑器仅在 `canEdit` 且宿主提供 `onGlyphHover` 时监听 canvas mousemove；
  同一实体集不重复回调；未命中/离开画布回调 []；相机变化清空（监听保留）；
  设计换代（`design` 引用变化）重订阅并先清空。
- 宿主把实体集传给 `useSketchV2Decorations`（已有 `highlightedEntityIds`
  参数）；工具激活时与 v1 同门：`onGlyphHover` 置 undefined 并清空高亮。
- 视觉高亮由 viewer `SketchCurvesDecoration` 既有的 E5 高亮路径绘制（活动
  sketch 的命中实体曲线黄绿粗线 / 控制点橙色），本切片未改 viewer。

---

## 5. 测试与验证（实际命令与计数）

工作目录：`luban-cad/apps/web`（Windows，本机 corepack pnpm@10）。

| 验证 | 命令 | 结果 |
|---|---|---|
| 目标纯逻辑 | `vitest run src/modules/part-studio/test/sketch-v2-glyph-pick.test.ts` | **1 file / 12 tests PASS** |
| 覆盖层组件 | `vitest run src/modules/part-studio/test/SketchV2DimensionEditor.test.tsx` | **1 file / 27 tests PASS**（切片前 13 → 净增 14） |
| 宿主接线 | `vitest run src/modules/part-studio/test/PartStudioCanvas.v2-glyph-pick.test.tsx` | **1 file / 5 tests PASS** |
| 相邻 14 套件（v2 glyph/editor/host/delete/selection/picker + v1 glyph/picker/editor） | 见下 | **14 files / 327 tests PASS** |
| web 全量 | `corepack pnpm@10 test` | **241 files / 4275 tests PASS** |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | PASS（零输出） |
| ESLint | `corepack pnpm@10 exec eslint <7 changed files>` | PASS（零输出） |

相邻 14 套件：`sketch-v2-glyph-pick`、`SketchV2DimensionEditor`、
`PartStudioCanvas.v2-glyph-pick`、`PartStudioCanvas.v2-delete-drag`、
`PartStudioCanvas`、`SketchV2EntityPicker`、`sketch-v2-constraint-glyphs`、
`sketch-constraint-glyphs`、`sketch-dimension-picker`、`SketchDimensionEditor`
（v1）、`sketch-v2-selection`、`sketch-v2-delete-drag`、
`useSketchSystem.sketch-v2-editor`、`sketch-v2-display`。

计数说明：本切片净增 **2 files / 31 tests**（纯逻辑 12 + 覆盖层新增 14 +
宿主 5）。任务给出的切片前 web 基线为 239 files / 4244 tests；全量实际为
241 files / 4275 tests，恰为基线 + 本切片增量（4275 − 4244 = 31），无改写/
无估算。全量日志中的 `Not implemented: HTMLCanvasElement.prototype.getContext`
是 jsdom 无 2D canvas 实现时既有 v1 拾取层绘制路径的 stderr 噪声，最终汇总
无 failed。

覆盖点：

- **命中/身份**：`constraint-<lbid_>` 精确解析；数字 id/哨兵/前缀/长度/大小写
  畸形 fail-closed；v1 `constraintIdFromGlyphId` 数字解析回归；框心命中、
  容差边界、空白未命中；多 glyph 同锚点避让后各自命中且重复布局一致；
  非 canonical glyph 命中返回 null。
- **选择**：glyph 单击 → `onSelectConstraint(canonical id)` 恰一次（既有选择
  在场时不先清空）；空白清空；未选中时不重复回调；`canEdit=false` 不选；
  相机变化后命中跟随重算；数字/陈旧 glyph 不选且覆盖层仍让位。
- **Delete**：宿主原始回调写入的选择载荷 = `sketchV2ConstraintToCanvasSelection`
  （kind/id/sketchId/sketchV2ConstraintId）；constraint-only 选择使
  `hasDeletableSelection=true`；`onDelete` → 一次 `applyV2Edit`、单
  `deleteConstraint` op、成功清空选择。
- **悬停**：命中 glyph → 引用实体 id；同一集合不重复；移出/离开/相机变化清空；
  陈旧 glyph 不回调；`canEdit=false` 不监听；宿主把实体集传入 v2 装饰、工具
  激活时关闭并清空。
- **不重复触发**：真实覆盖层 + 真实 `SketchV2EntityPicker` 同点点击 → 覆盖层
  选中一次，拾取层不调用 `onSelectionChange`（不被当空白清空）。
- **门控**：editor/v2 mode 非 enforce → 覆盖层不挂载、拾取层无 edit（v1/只读
  行为逐字不变）。

---

## 6. 本切片明确未做 / 后置

- 未运行 dev server、Playwright、隔离真栈 e2e；**无真栈 UI/undo/冷开验证**。
  Delete 的“一次批次=一次 undo”仍依赖后端 C13 批次语义（C2-W05 同口径）。
- 未做 Onshape live 截图/像素对拍；chip 尺寸/避让/白底符号沿用 2026-11-16
  既有 live 证据；选中浅蓝填充复用既有 CSS。
- 未做 glyph 多选（Ctrl）/框选/右键菜单/键盘导航；单击与 v1 尺寸标签同口径
  替换选择。`deletable:false` 未在本地预检，仍由后端 fail-closed 裁决。
- 未改 shared/RPC/契约/能力表、glyph builder、约束创建工具、C2-W05 Delete
  计划/提交逻辑、viewer 源码、`docs/README.md`、V2 计划。
- 未新增第二选择/高亮/undo 状态：glyph 选择写既有 `store.canvas.selection`；
  悬停只进现有显示装饰。
- 未宣称 C2/C13 完成、v1 退役、1:1、产品启用或 full；未做 CCB/live 评审。

## 7. 风险与未决

1. **nominal ≠ solved**：glyph 锚点/命中仍是 design nominal 显示投影；不证明
   约束已求解或几何成立。
2. **覆盖层优先级**：标签命中优先于 glyph；两者重叠时点击选中标签（与 v1
   同序）。若后续需要 glyph 优先或循环切换，需新 live 证据。
3. **悬停依赖宿主模型**：高亮实体集由设计读面映射；若宿主展示模型与设计
   代际不一致（刷新窗口期），高亮可能短暂为空/跳过——不猜映射。
4. **DOM 观测面仅 enforce 挂载**：shadow 模式仍只有 canvas chip，无标记/命中；
   与“仅 enforce 可写/可选”的门一致。
5. **真栈后置**：无 e2e 证明浏览器实际指针事件顺序、一次 undo/redo、冷开
   重读；本切片不宣称产品可用。

## 8. 文件

修改/新增（本切片实际编辑；部分文件是工作树中既有的未提交并行切片文件）：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-glyph-pick.ts`（新增）
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchV2ConstraintGlyphs.ts`
  （返回同一份 annotations；显示生命周期不变）
- `luban-cad/apps/web/src/modules/part-studio/components/SketchV2DimensionEditor.tsx`
  （glyph 命中/选择/悬停/DOM 观测；标签/双击/Delete 语义不变）
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
  （annotations 下传；v2 悬停状态 → 既有装饰参数；门控不变）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-glyph-pick.test.ts`（新增 12）
- `luban-cad/apps/web/src/modules/part-studio/test/SketchV2DimensionEditor.test.tsx`
  （新增 14：命中/选择/悬停/不重复触发）
- `luban-cad/apps/web/src/modules/part-studio/test/PartStudioCanvas.v2-glyph-pick.test.tsx`（新增 5）
- `docs/architecture/C2-W06-CONSTRAINT-GLYPH-PICK-EVIDENCE-2026-12-09.md`（本文档）

未改：v1 `SketchDimensionEditor.tsx`、`sketch-constraint-glyphs.ts`、
`sketch-dimension-picker.ts`、shared/RPC/schema/能力账本、glyph builder、约束
工具、`SketchV2EntityPicker`、C2-W05 `sketch-v2-delete-drag.ts`、viewer 源码、
`docs/README.md`、V2 执行计划。

---

## 9. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据；不宣称
C2/C13 完成或 1:1。

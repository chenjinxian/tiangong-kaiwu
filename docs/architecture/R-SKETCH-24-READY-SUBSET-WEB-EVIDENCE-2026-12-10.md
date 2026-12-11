# R-SKETCH-24 READY 子集 Web 实现证据（2026-12-10）

> **状态：IMPLEMENTED-DEFAULT-OFF（web-only；无真栈 e2e；未产品启用；未 CCB）。**
> 不是 AIRR/ADR/CCB 批准，不是能力 full，不是 Onshape 1:1，不是 v1 退役，
> 不是 Gate/Stage/release 证据。未 commit/push/publish。本文只登记本轮
> READY 子集的实现、门控、测试计数与诚实残留；不改变 Gate
> （**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release**）。
>
> 依据：`R-SKETCH-24-DISPLAY-PICK-DOF-PARITY-AUDIT-2026-12-10.md`（排序缺口
> G-06/G-07/G-08/G-12）、`V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`、
> `C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE-2026-12-09.md`、
> `C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md`。
> 范围：仅 `luban-cad/apps/web`；未改 shared/私有仓/契约/冻结文件/能力账本/
> 主会话索引；未改并发 Pattern relation 文件（`SketchPatternGizmo.tsx`、
> `PartStudioCanvas.tsx` 的 pattern 分支、`sketch-pattern-relation-v2-logic.ts`、
> `sketch-relations-v2-mode.ts`、`sketch-v2-editor.ts` 的 relation 路径）。

---

## 1. 范围与口径

本轮只做审计中**不依赖未决决策**的 READY 子项：

| 审计缺口 | 本文状态 | 说明 |
|---|---|---|
| G-12 状态读数矛盾 | **implemented（default-off，unit/jsdom）** | 读数按既有 `VITE_SKETCH_V2_MODE`/`VITE_SKETCH_V2_EDITOR` 解析结果展示 read-only / shadow / writes-enabled / blocked，删除固定 “writes are not enabled” 文案 |
| G-08 `showExpressions` 接线 + driven 样式 | **implemented（default-off，unit/jsdom）partial** | 既有「显示表达式」开关在表达式 flag enforce 时生效；driven 仍只有文本标记 ` (ref)`（viewer 无浅灰样式位，见 §6.3） |
| G-06 关系产品显示/拾取/编辑过滤 | **implemented（default-off，unit/jsdom）** | 纯函数账本可见性；显示模型/拾取/Delete/顶点拖拽/尺寸编辑守卫全部消费；active 在网格内产品保持完整可见可编辑；mirror 有效实例行为不变 |
| G-07 非活动 v2 草图显示 | **partial（default-off）+ blocked-design 记录** | 会话内保留“最后退出”的 v2 模型以灰色非活动样式显示（零 RPC）；完整按树行显示需跨草图设计读投影策略，明确列为 blocked-design（§6.2） |
| 既有测试假设 | **housekeeping** | 仅更新 `SketchV2DesignReadout` 因状态文案有意变化而失效的断言；未放水其它基线 |

**不包含**（blocked-decision / 明确 out of scope）：DOF/约束状态显示、Region
填充/闭环状态显示、solved 几何显示、Region 多选 UI/画布 Region 拾取、剩余
尺寸子族（arcLength/splinePoint/centerline/sketchToPlane 创建等）、外观/图层/
视觉基线、glyph 重定位/problem 状态、关系 glyph/尺寸显示过滤（见 §6.4）。

所有改动沿用既有开关：`VITE_SKETCH_V2_MODE`（显示读面）、
`VITE_SKETCH_V2_EDITOR`（写/编辑）、`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS`
（表达式）、`VITE_SKETCH_V2_DRIVEN_DIMENSIONS`（driven）、
`VITE_SKETCH_V2_RELATIONS`（关系 UI/过滤）。**未新增 env flag、未新增 RPC、
未新增 schema、未新增选择/预览/undo 通道。**

---

## 2. Gap → 变更矩阵

### 2.1 G-12：v2 设计读数状态矛盾

- **问题**：`SketchV2DesignReadout` 在 `VITE_SKETCH_V2_EDITOR=enforce` 且 v2
  写路径可达时仍固定显示 “Sketch v2 design (read-only) / v2 sketch writes are
  not enabled”。
- **变更**：
  - 新增纯解析 `internal/sketch-v2-readout-status.ts`：
    `resolveSketchV2DesignWriteStatus({ mode, editorMode, editorModeIssue?, designReady })`
    → `off | read-only | shadow | writes-enabled | blocked`，并给出稳定 i18n 键
    `sketchV2DesignWriteStatusMessageKey(status)`。
    - mode off → `off`（读数不显示状态行）；
    - 非法 editor 配置 → `blocked`；
    - editor off → `read-only`；
    - editor shadow → `shadow`（校验/预览、绝不派发，仍无写入）；
    - editor enforce + 设计就绪 → `writes-enabled`（明确“本构建默认关闭的 v2
      切片，非产品启用声明”）；
    - editor enforce + 设计不可用 → `blocked`。
  - `components/SketchV2DesignReadout.tsx`：标题改为中性的 “Sketch v2
    design”；新增 `editorMode` / `editorModeIssue` 必填 props；面板暴露
    `data-editor-mode` / `data-write-status`，状态行
    `data-testid="sketch-v2-write-status"`；非法 editor flag 有独立稳定诊断
    `data-testid="sketch-v2-editor-mode-error"`。面板仍无按钮/拖拽/写入口。
  - `PartStudioCanvas` 透传 `sketchSystem.sketchV2EditorMode` /
    `sketchV2EditorModeIssue`。
  - zh-CN/en 同步新增/调整稳定键（`title`、`off`、`readOnly`、`shadow`、
    `writesEnabled`、`writesBlocked`、`editorModeInvalid`）。

### 2.2 G-08：Show expressions 接线 + driven 样式

- **变更**：`PartStudioCanvas` 的 v2 尺寸注解选项由
  `showExpressions = (VITE_SKETCH_V2_DIMENSION_EXPRESSIONS === 'enforce')`
  改为 **同时要求** 既有 store 开关 `sketch.showExpressions`（默认 true）：
  flag enforce 时开关关掉即隐藏 `ƒ` 前缀与表达式气泡；flag off 时输出逐字
  不变。未新增第二开关/求值器。
- **driven**：沿用既有 `showDrivenReference`（`VITE_SKETCH_V2_DRIVEN_DIMENSIONS
  =enforce` + editor enforce + OUTPUT_UI enforce 的 solved 读取门不变）。
  driving 尺寸可带 `ƒ`；driven 永不带表达式，无匹配 solved 输出时显示
  nominal + ` (ref)`。
- **样式诚实**：viewer `SketchDimensionAnnotation` 目前没有 driven/浅灰样式
  字段（`packages/viewer/src/viewport/decorations/sketch-dimensions-decoration.ts`
  只有 linear/radial/angular + text/expressionText）。本切片**未改 viewer**，
  保留文本标记 ` (ref)` 并在此登记为样式缺口（DQ-32）。

### 2.3 G-06：关系产品显示/拾取/编辑过滤

- **纯函数** `internal/sketch-v2-relation-visibility.ts`：
  - `sketchV2RelationGridTotal(relation)`：mirror=1；linear pattern
    `count * (second?.count ?? 1)`；circular pattern `count`；保留 kind
    （slot）→ 0（fail-closed）。
  - `isSketchV2RelationInstanceVisible(relation, instance)`：
    `state === "active" && index < gridTotal`。
  - `buildSketchV2RelationHiddenProducts(definition, enabled)`：派生
    `hiddenEntityIds` / `hiddenVertexIds` / `hiddenConstraintIds`；
    skipped/tombstoned/out-of-grid 实例的全部产品隐藏；`origin:"relation"`
    但不在任何账本中的实体防御性隐藏；隐藏实体的顶点一并隐藏。
    `enabled=false` 返回稳定空集合（同一引用）。
  - `isSketchV2RelationProductSelectionHidden(products, selection)`：
    实体/顶点/约束选择条目的统一判定。
- **应用点**：
  - (a) `buildSketchV2DisplayModel(read, { relationVisibility })`：隐藏实体
    不画，并以稳定诊断 `web-sketch-v2-display/hidden-relation-product`
    显式记录（`data-issues` 可见，不假装不存在）；隐藏顶点/隐藏 owner 的
    顶点不画。拖动预览模型同一过滤。
  - (b) 拾取：`SketchV2EntityPicker` 使用同一显示模型（隐藏产品不在模型中
    → 不可命中）；`v2SelectedPicks` 与 `hasDeletableSelection` 过滤账本隐藏
    条目（陈旧选择不呈现为可操作）。
  - (c) `planSketchV2Delete(design, selection, relationVisibility?)` 与
    `planSketchV2VertexDrag(design, target, delta, relationVisibility?)`
    对隐藏实体/顶点/约束返回稳定码
    `web-sketch-v2-edit/relation-product-hidden`（零写、不清选择）；宿主
    Delete 与拖拽提交传入同一集合。尺寸内联编辑与 driving↔driven 切换
    也对该集合零写拒绝（防御纵深）。`sketch-v2-edit-tools.ts` 的稳定码
    消息表同步补齐（编译期穷尽）。
  - **门**：`VITE_SKETCH_V2_RELATIONS=enforce`（既有 resolver，未新增开关）；
    off → 空集合，显示/拾取/Delete 与既有行为逐字一致。
  - **mirror**：active 单实例（index 0 < 1）保持完整可见/可编辑；仅
    skipped/tombstoned 时隐藏（新语义，非 mirror 正常路径变化）。

### 2.4 G-07：非活动 v2 草图显示

- **已实现（会话保留，default-off）**：
  - 新增 `internal/sketch-v2-inactive-display.ts`：快照
    `{ model, connectionKey, partStudioId, tree, activeSketchElementId }` +
    纯判据 `shouldShowSketchV2InactiveDisplay(snapshot, context)`。
  - `PartStudioCanvas` 在活动 v2 草图渲染期间把最后显示模型写入 **ref**
    （不 setState，不额外渲染），退出草图后若 v2 mode≠off、无任何活动草图、
    连接/Part Studio/特征树引用一致，则以 `useSketchV2Decorations` 的
    `{ inactive: true }` 选项绘制：既有灰色虚线样式、无控制点、无 glyph
    高亮、不可拾取（picker 不挂载）、零 RPC。
  - 失效（fail-closed）：任意特征树刷新（撤销/重做/外部提交/写后刷新）、
    换连接、换 Part Studio、进入任意草图（含 v1/新建草稿）。过期几何绝不
    显示。空特征树收敛到模块级哨兵，避免缺省 `[]` 每帧产生新引用。
  - `hooks/useSketchV2Decorations.ts`：新增可选第 5 参数 `{ inactive?: boolean }`；
    缺省行为逐字不变（活动草图仍 designNominal 中性色 + 控制点 + 高亮）。

### 2.5 Housekeeping

- `SketchV2DesignReadout.test.tsx` 仅更新因“标题/状态文案有意变化”而失效的
  断言，并新增 read-only/shadow/writes-enabled/blocked/off 用例；未改动其它
  测试基线。

---

## 3. 门控与 off 行为（精确口径）

| 行为 | off（产品缺省） | 开启条件 |
|---|---|---|
| 读数状态文案 | 面板在 mode off 且无诊断/设计时自隐；状态 resolver 返回 off | `VITE_SKETCH_V2_MODE≠off` |
| 表达式开关接线 | 表达式 flag off → 选项恒 false，输出逐字不变 | `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce` |
| driven 参考标记 | 既有门不变（driven flag/editor/OUTPUT_UI） | 同上 |
| 关系产品过滤 | `buildSketchV2RelationHiddenProducts(..., false)` → 稳定空集合；不隐藏、不拦截、模型/选择/Delete 与既有逐字一致 | `VITE_SKETCH_V2_RELATIONS=enforce` |
| 非活动保留显示 | v2 mode off → 不显示 | `VITE_SKETCH_V2_MODE≠off` |
| v1 路径 | 未改 v1 picker/annotations/dimension editor/status readout/region fill 的挂载门；v2 mode off 时不发 `getSketchDesign` | — |

**非宣称**：`VITE_SKETCH_V2_MODE=off` 是构建缺省；以上均为 default-off 切片，
不是产品启用、不是 v1 退役。

---

## 4. 文件

新增（web）：
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-readout-status.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-relation-visibility.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-inactive-display.ts`
- 测试：`test/SketchV2DesignReadout.test.tsx`（更新）、
  `test/sketch-v2-relation-visibility.test.ts`、
  `test/sketch-v2-inactive-display.test.ts`、
  `test/PartStudioCanvas.v2-show-expressions.test.tsx`、
  `test/PartStudioCanvas.v2-inactive-display.test.tsx`、
  `test/PartStudioCanvas.v2-relation-visibility.test.tsx`

修改（web）：
- `components/SketchV2DesignReadout.tsx`（状态文案/诊断/props）
- `components/PartStudioCanvas.tsx`（透传、过滤、开关接线、会话保留）
- `hooks/useSketchV2Decorations.ts`（可选 inactive 选项）
- `internal/sketch-v2-display.ts`（可选关系可见性过滤 + 稳定诊断）
- `internal/sketch-v2-delete-drag.ts`（可选可见性参数 + 新稳定码）
- `internal/sketch-v2-edit-tools.ts`（稳定码消息表穷尽）
- `common/i18n/locales/{zh-CN,en}/part-studio.json`（v2 状态键）

**未改**：shared/私有仓/契约/冻结文件、viewer 源码、Pattern relation 文件
（`SketchPatternGizmo.tsx`、`sketch-pattern-relation-v2-logic.ts`、
`sketch-relations-v2-mode.ts`、`sketch-v2-editor.ts` relation 路径）、
`docs/README.md`/checkpoint/board/backlog。

---

## 5. 验证（实际执行与计数）

工作目录：`luban-cad/apps/web`；pnpm：`corepack pnpm@10`。

| 验证 | 命令 | 结果 |
|---|---|---|
| 目标切片（6 文件） | `corepack pnpm@10 exec vitest run`（上列 6 个新增/更新测试文件） | **6 files / 50 tests passed** |
| 相邻 v2 批次（17 文件） | 目标 + `PartStudioCanvas` + v2 delete-drag/driven-solved/glyph-pick + `SketchV2DimensionEditor` + `SketchV2EntityPicker` + `sketch-v2-{delete-drag,display,edit-tools,pick,selection}` | **17 files / 282 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **255 files / 4646 tests passed**（切片前基线 250 files / 4600 tests；净增 5 files / 46 tests） |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | 通过（零错误） |
| ESLint | 上列修改/新增源码与测试文件 | 通过（零输出） |

备注：全量运行期间 jsdom 打印一条既有
`HTMLCanvasElement.prototype.getContext` 未实现日志（`SketchEntityPicker`
测试噪声），不影响结果；本切片未新增该噪声。

覆盖点（摘要）：
- 读数：off 不渲染、read-only、shadow、writes-enabled（明确非产品启用）、
  editor 非法 blocked、设计不可用 blocked；
- 表达式：flag enforce 下开关开/关、flag off、driven 无表达式且 ` (ref)`；
- 关系账本：mirror active/skipped/tombstoned；linear pattern
  active/skipped/tombstoned/out-of-grid/count shrink；circular pattern
  越界；`enabled=false` 空集合；孤儿 relation 实体 fail-closed；
- 显示：隐藏生成线/顶点不进入模型 + 稳定诊断；active mirror 产品完整可见；
  缺省（无 options）逐字不变；
- 拾取：隐藏生成点不可命中，active 生成点/seed 返回稳定 ID；
- 编辑：隐藏实体/顶点/约束 Delete 与顶点拖拽稳定零写拒绝；隐藏生成尺寸
  onCommit 零写；relations off 时既有通道逐字不变；
- 非活动：退出后同一模型 inactive 绘制、picker 不挂载；树刷新/进入草图/
  换连接失效。

---

## 6. 非活动草图结论与保留缺口

### 6.1 为什么不能做“全部非活动 v2 草图”

`internal/sketch-curves.ts` 的 v1 树行转换器对 `paramsVersion===2` 一律跳过；
`useSketchSystem` 只对 `sketch.activeSketchId` 调 `getSketchDesign`；草图树行
不带可用于显示/失效的 v2 设计头（`FeatureTreeEntry` 的
`paramsVersion/paramsDigest` 文档明确草图行缺省为 legacy/无 envelope）。要为
每个非活动 v2 行显示，需要：

1. 对树中每个 v2 草图行按需调用 `getSketchDesign`（并发上限、缓存、失败
   记忆、会话/读租约隔离）；以及
2. 这些行没有 per-row 设计头 pin，无法廉价判定“设计已变化”，需要新的
   读投影策略或 RPC（设计头列表/摘要）；以及
3. 请求数/性能与 S7 读投影（DQ-19）决策。

这是**跨草图设计读投影策略**，本切片不做，登记为 blocked-design。

### 6.2 已实现的最小切片（会话保留）

只显示“最后一次退出的活动 v2 草图”，纯内存、零 RPC、零拾取，且任何树
刷新/撤销重做/换连接/换 Part Studio/进入草图即失效（宁可消失，不显示过期
几何）。它不等价于 Onshape 建模态“所有草图可见”，也不宣称非活动可拾取。

### 6.3 driven 浅灰样式

viewer 当前无 driven/浅灰样式字段；本切片不改 viewer，保留 ` (ref)` 文本
标记。新增样式属 viewer 源码 + 视觉基线变更（DQ-32），另立切片。

### 6.4 本切片内的已知残留（诚实登记）

- **hidden 关系生成约束的 glyph/尺寸标注仍由既有 builder 绘制**：本切片
  的可见性过滤作用于显示模型的 **实体/顶点**（按任务范围）；生成约束的
  `SketchV2ConstraintGlyphsDecoration` / `SketchDimensionsDecoration` 尚未
  接过滤。Delete/尺寸编辑/驱动切换已零写拒绝（防御纵深），但其标签可能仍
  可见。该显示策略属 DQ-06（relations ADR）范围，需与 Pattern UI 对账后
  另立切片。
- 未跑 app/dev server/Playwright/隔离真栈；无真栈 UI、无视觉基线、无
  零写/undo 真栈证据。按 P1-06，本切片**不得**据此宣称完成/可用。
- 未改 shared/RPC/schema/能力账本/契约冻结；未新增任何跨仓字段。

---

## 7. 回滚

- 删除新增 3 个 internal 模块与 5 个测试文件、还原
  `SketchV2DesignReadout.tsx` / `PartStudioCanvas.tsx` /
  `useSketchV2Decorations.ts` / `sketch-v2-display.ts` /
  `sketch-v2-delete-drag.ts` / `sketch-v2-edit-tools.ts` /
  locales 两个 JSON 的对应 hunk 即可；无数据/契约迁移，无持久化影响。
- 运行时等价回滚：保持 `VITE_SKETCH_V2_MODE=off`（产品缺省）即不进入任何
  新显示；`VITE_SKETCH_V2_RELATIONS` 缺省 off 即关闭关系过滤；v1 路径不受
  影响。
- 无新 RPC/schema/存储，无破坏性操作，无 HITL 例外需求。

---

## 8. 非宣称

- 不宣称 R-SKETCH-24 完成、B1-02 关闭、C2/C5/C13 完成、能力 full、Onshape
  1:1、产品可用或 v1 退役。
- 不宣称 DOF/Region/solved 显示、Region 多选 UI、剩余尺寸子族、外观/图层、
  视觉基线、glyph 重定位或关系 glyph/尺寸过滤已实现。
- 不宣称任何切片已 CCB 签收、在托管 CI/真栈跑过或已发布。
- 不把 jsdom 证据当作真栈证据；不宣称零写/undo/冷开已真栈验证。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release。**

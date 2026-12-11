# R-SKETCH-19 / R-SKETCH-20 Web UX 切片证据（2026-12-10）

> **状态：IMPLEMENTED-DEFAULT-OFF / jsdom-only 工作树证据。不是产品启用、不是
> CCB 签收、不是发布证据，不改变任何 Gate/Stage/能力账本状态。** 两项均默认
> off；未跑真栈 UI e2e（主会话另排）；未 commit/push；未编辑 README/总表。
>
> 来源：`docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md` §C
> R-SKETCH-19（画布拾取：孔位/upToVertex 目标）与 R-SKETCH-20
> （`extend-unsupported` 稳定码进入 toast）。两项状态仍为 READY，不因本文改为
> accepted/done。

## 0. 环境与总门

- Windows 11 + Git Bash；`corepack pnpm@10`；web 包
  `luban-cad/apps/web`。
- 两个新/改行为均默认 **off**：
  - R-SKETCH-20：仅改变 v2 Trim/Extend/Split 失败 toast 的**文本格式化**（默认
    路径本来就存在的错误分支）；v1 文案/键零改动。
  - R-SKETCH-19：`VITE_SKETCH_V2_CANVAS_PICK=off|enforce`，缺省/非法 → off；
    另需既有 `VITE_SKETCH_V2_OUTPUT_UI=enforce` 且草图行是 v2 output。
- 无真栈 UI、无 CCB、无 release、无 Gate/Stage 变化；能力账本 `full=0` 不变。

## 1. R-SKETCH-20：v2 编辑工具失败 toast 带稳定 `code @ path`

### 1.1 问题与审计

- `SketchExtendTool._notifyV2Issue` 等对 `SketchV2EditToolIssue` 调
  `i18next.t(issue.messageKey, { code, ... })`；但 `ISSUE_MESSAGE_KEYS` 中多个
  code 复用 v1 legacy 文案键，这些键**不插值 `{{code}}`**：
  - `web-sketch-v2-edit/trim-unsupported` → `partStudio.sketch.trim.unsupported`
  - `web-sketch-v2-edit/extend-unsupported` → `partStudio.sketch.extend.unsupported`
    （工具拾取路径另经 `TOOL_UNSUPPORTED_KEY.extend` 同一键）
  - `web-sketch-v2-edit/no-intersection` → `partStudio.sketch.extend.noBoundary`
  - `web-sketch-v2-edit/split-needs-second-point` → `partStudio.sketch.split.secondPoint`
  - `web-sketch-v2-edit/split-no-change` → `partStudio.sketch.split.samePoint`
  - `web-sketch-v2-edit/closure-unsupported` → `partStudio.sketch.extend.unsupported`
- 既有真栈 e2e（`e2e/sketch-v2-trim-split-extend.spec.ts` negative cell）此前只
  断言 legacy 文案，并在注解中记录 `stableCodeSurfacedInToast: false`。
- v2 专用键 `partStudio.sketch.editV2.*` 插值 `{{code}}` 但不含 `{{path}}`；
  `partStudio.sketch.dragV2.*` 两者都不含。
- 其它 v2 草图工具族（创建/尺寸/约束）使用 v2-only 键而非 legacy 键，属另一个
  文本类；本切片**未改**（见 §4 仍开放）。

### 1.2 实现

- `internal/sketch-v2-edit-tools.ts` 新增唯一格式化入口
  `sketchV2EditToolIssueToast(issue)`：
  - 本地化 `messageKey`（插值 code/reason/message/path）；
  - 若结果不含完整 `${code} @ ${path}` 标记，追加 ` (${code} @ ${path})`；
  - 已含标记的 v2 专用文案不重复。
- `SketchTrimTool` / `SketchExtendTool` / `SketchSplitTool` 的 `_notifyV2Issue`
  统一改用该入口；`_notifyV2Failure` 传递 `result.path`（缺省
  `applySketchEdit`）并把 `editV2.failed` 文案改为 `({{code}} @ {{path}})`。
- v1 路径不经过该入口；legacy 键（`extend.unsupported` 等）在 v1 工具中的取值
  / 文案逐字不变。
- e2e 规格同步更新（未运行）：negative cell 增加
  `expect(failureText).toContain('web-sketch-v2-edit/extend-unsupported @ ')`，
  注解改为 `stableCodeSurfacedInToast: true`。

### 1.3 jsdom/单测证据

`test/sketch-v2-edit-tools.test.ts` 新增 4 例：
- `extend-unsupported`（legacy 键）→ toast 含
  `web-sketch-v2-edit/extend-unsupported @ entity:<id>.kind`，无裸 `{{...}}`；
- trim / split unsupported 同形式；
- `editV2.*` 已插值 `{{code}} @ {{path}}` → 标记只出现一次（不重复追加）；
- `dragV2.*`（无 code 占位）→ 追加稳定标记。

## 2. R-SKETCH-19：孔位 / upToVertex 目标画布拾取

### 2.1 架构调查（先调查后实现）

- **既有 v2 pick 面**：
  - `internal/sketch-v2-pick.ts` + `components/SketchV2EntityPicker.tsx`：只读
    hover/click → canonical `lbid_` 曲线/顶点 pick；宿主把它写入唯一选择权威
    `store.canvas.selection`；只在草图编辑覆盖层使用，且 pick 身份是通用
    sketch/entity/vertex，不是 feature 对话框的候选键。
  - `internal/selection-authority.ts`：`store.canvas.selection` →
    `connection.selectionSet` 的单向投影。孔位/upToVertex 候选**不消费**它。
- **HoleDialog**：`role=dialog` + `aria-modal=false`、无 backdrop；画布保持可
  交互（`PartStudioCanvas` 内联非模态）。候选只来自
  `getSketchDesign` + `getSketchV2Output` 严格 output：
  `SketchV2HolePositionView.key = point:<entityId> | vertex:<vertexId>`，
  `position` 为 solved 草图局部坐标；提交走
  `sketchV2HolePositionRefsFromView(view, selectedKeys)` → `positionRefsV2`。
- **FeatureDialog upToVertex**：非模态对话框；候选来自每张目标草图的严格
  output（`v2EndVertexTargets` 探针），下拉选项键
  `v2|<sketchElementId>|<positionKey>`；提交走
  `sketchV2EndVertexRefV2FromView(view, positionKey)` → 恰一
  `endVertexRefV2`。
- **先例**：FeatureDialog fillet 通道「添加边」在对话框打开时启动
  `FilletEdgePickTool`（iTwin 工具）并把拾取回调到对话框 chips。这证明
  “对话框打开 + 受控画布拾取”可行。

**可行性结论：可行。** 本切片不新注册 iTwin 工具，而是采用与
`SketchV2EntityPicker` 同款 window-capture 指针会话：只在用户显式点按钮后
武装，只命中当前严格 output 的候选点，命中映射回**既有候选键**，只更新对话框
本地选择；不新增第二选择权威、不写模型、不发 RPC。

### 2.2 Flag 与稳定码

- `VITE_SKETCH_V2_CANVAS_PICK=off|enforce`；缺省/空串/非法 → off。非法值给
  `web-sketch-v2-canvas-pick/invalid-mode` @ `VITE_SKETCH_V2_CANVAS_PICK`。
- 新增稳定码（均 `code @ path`，零写）：
  - `web-sketch-v2-canvas-pick/unavailable`（无候选/平面）
  - `web-sketch-v2-canvas-pick/miss` @ `canvas.pick`
  - `web-sketch-v2-canvas-pick/not-candidate` @ `candidate:<key>`
  - `web-sketch-v2-canvas-pick/stale-output` @ `sketchV2Output:<sketchId>`

### 2.3 实现

新模块 `internal/sketch-v2-canvas-pick.ts`：
- `resolveSketchV2CanvasPickMode` / `currentSketchV2CanvasPickMode`（off 缺省）。
- `buildSketchV2CanvasPickCandidates(view, keyFor)`：`view.plane` 必须严格可用
  （缺失 → undefined，不回退 XY 缺省）；solved 局部坐标经
  `sketchPlaneFrameFrom` → 世界坐标；身份只用调用方给的既有候选键。
- `hitTestSketchV2CanvasPickCandidates`：控制点 ≤6px（与 picker 同口径），
  顶点/曲线屏幕投影非有限 → 跳过；返回最近候选或 null。
- `resolveSketchV2CanvasPickHit`：null → miss；key 不在 `allowedKeys` →
  not-candidate；否则返回既有键。
- `sketchV2CanvasPickPinsChanged`：按 sketchId 对位比较
  `sketchRevision/designHash/outputRevision`；视图集合变化也算 stale。
- `useSketchV2CanvasPick`：仅 `active` 且 viewport 可用时挂 window capture
  `pointerdown/up/cancel` + `Escape`；吞掉画布点击（不触发相机/选择工具）；
  光标 crosshair；对话框根节点内事件不进入（`ignoreRef`）；命中/失败/陈旧只
  回调宿主；不写 store/模型/RPC。

HoleDialog：
- 入口按钮 `data-testid=hole-canvas-pick`（仅 flag enforce + v2 output 已就绪
  时渲染）；武装后画布点击命中 → `setSelected(prev + 既有 key)`；失败/陈旧
  hint `hole-canvas-pick-error`（code/path 数据属性）；非法 flag hint
  `hole-canvas-pick-mode-error`。
- 提交路径零改动：仍由 `selected` + `sketchV2HolePositionRefsFromView` 生成
  `positionRefsV2`，与列表勾选完全同源。
- 换草图/连接复位；output pins 变化在拾取会话中给 stale 稳定错误并清选择
  （沿用既有 pins-changed 清空路径）。

FeatureDialog（extrude upToVertex）：
- 入口按钮
  `data-testid=part-studio-feature-dialog-end-vertex-canvas-pick`（仅 flag
  enforce + 至少一张 v2 目标草图平面可用时渲染）。
- 多草图候选：每个 v2 探针视图各出候选，命中键映射为
  `v2|<sketchElementId>|<positionKey>`；仅在既有 `vertexOptions` 键集内接受。
- 命中调用与下拉 `onChange` 同一个 `applyEndVertexKey`（同 setEndVertexKey +
  同互斥复位）；提交仍走既有 `v2EndVertexPlan`。
- 未命中/stale hint
  `part-studio-feature-dialog-end-vertex-canvas-pick-error`；非法 flag hint
  `part-studio-feature-dialog-canvas-pick-mode-error`。
- 切离 upToVertex 复位拾取会话；目标 output 换代 → stale（hook pins 比对）。

样式：`FeatureDialog.css` 增加两个按钮的默认/active/disabled 规则（非画布
覆盖层，不参与命中/数据）。

### 2.4 jsdom 测试

`test/sketch-v2-canvas-pick.test.ts`（9 例）：
- flag 缺省/off/enforce/非法（off + invalid-mode）；
- 候选：plane 严格映射、keyFor 复用、plane 缺失 → undefined；
- 命中：6px 最近、未命中、非有限投影 → null；
- `resolveSketchV2CanvasPickHit`：pick / miss / not-candidate；
- stale pins：同头不 stale；revision/hash/outputRevision/视图集合变化 → stale；
- 4 个 issue code 的本地化文案均含 `code @ path` 且无裸 `{{...}}`。

`test/HoleDialog.test.tsx`（新增 5 例）：
- 缺省 off：无入口、画布点击不改选择、零 applyOp；
- 非法 flag：invalid-mode、保持 off、无入口；
- enforce 命中：选中既有 `vertex:<id>` 候选，提交 `positionRefsV2` 与列表勾选
  路径**深等**；
- 未命中：miss 稳定码、零选择、零 applyOp；
- output pins 变化：stale-output 稳定码、选择清空、零 applyOp。

`test/FeatureDialog.test.tsx`（新增 5 例）：
- 缺省 off：无入口、下拉选择/`endVertexRefV2` 载荷不变；
- 非法 flag：invalid-mode、无入口；
- enforce 命中：下拉值变为既有 `v2|sk-2|point:<id>` 键，提交
  `endVertexRefV2` 与下拉路径深等；
- 未命中：miss、目标保持空、零 applyOp；
- 目标 output 换代：stale-output、目标清空、零 applyOp。

## 3. 命令与真实结果（2026-12-10，本机）

| 命令（cwd=`luban-cad/apps/web`） | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-canvas-pick.test.ts src/modules/part-studio/test/sketch-v2-edit-tools.test.ts src/modules/part-studio/test/HoleDialog.test.tsx src/modules/part-studio/test/FeatureDialog.test.tsx -t "R-SKETCH-19|R-SKETCH-20"` | **4 files / 23 passed，514 skipped** |
| 同上（无 `-t`，逐文件）：`HoleDialog.test.tsx` | **71 passed** |
| `sketch-v2-canvas-pick.test.ts`（含在 23 内） | **9 passed** |
| `sketch-v2-edit-tools.test.ts`（含在 23 内） | **47 passed**（含新增 4） |
| `FeatureDialog.test.tsx` `-t "R-SKETCH-19"` | **5 passed / 405 skipped** |
| `corepack pnpm@10 exec vitest run src/common/i18n/test/i18n.test.ts` | **12 passed**（en/zh 键集奇偶 + 取用键存在） |
| `corepack pnpm@10 exec vitest run --reporter=dot`（全量 web） | **247 files / 4548 tests passed**（此前快照 246/4525，Δ +1 file / +23 tests） |
| `corepack pnpm@10 exec tsc --noEmit` | **PASS**（无输出） |
| `corepack pnpm@10 lint`（全量 `src/**/*.ts*` + e2e + playwright.config） | **PASS**（exit 0，无输出） |
| `corepack pnpm@10 run typecheck:e2e` | **PASS**（e2e 规格改动类型检查通过） |

说明：jsdom 不能证明真实 viewport 投影、相机/选择工具是否被完全吞掉、真实
toast 渲染或真栈零写；这些属真栈 UI e2e（§4）。

## 4. 仍开放

1. **真栈 UI e2e（R-SKETCH-19）**：HoleDialog 画布拾取命中/未命中/stale 的
   零写与 `positionRefsV2` 载荷、FeatureDialog upToVertex 画布拾取与
   `endVertexRefV2` 载荷；需 top view/坐标换算、pins 重读与选择清空；主会话
   另排。
2. **真栈 e2e（R-SKETCH-20）**：已更新
   `e2e/sketch-v2-trim-split-extend.spec.ts` 断言/注解（`stableCodeSurfacedInToast`
   → true），但本切片未运行真栈；需主会话执行确认。
3. **拾取 UX 完整性**：无 hover 高亮/引导光标之外的可视反馈、无 iTwin 工具
   状态栏提示/AccuSnap；多草图重叠候选按最近点选取，无歧义消解 UI；legacy
   草图行不可画布拾取（按设计只拾 v2 output）。达到 Onshape 级交互需另行
   设计（可能走 iTwin 工具/工具协助）。
4. **R-SKETCH-20 其余文本类**：创建/尺寸/约束等 v2-only 键的失败 toast 已有
   稳定码但未统一 `code @ path`（与 legacy-key 类不同），未在本切片改动。
5. **治理**：未新增 AIRR/ADR；产品默认启用仍需 CCB/证据门。Gate 不变：
   G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release、能力账本 `full=0`。
6. 工作树改动未 commit/push；本文与代码共同构成工作树证据，不替代 CCB 签收。

## 5. 改动文件（本切片）

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-tools.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-canvas-pick.ts`（新）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/{SketchTrimTool,SketchExtendTool,SketchSplitTool}.ts`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/HoleDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.css`
- `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-canvas-pick.test.ts`（新）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-edit-tools.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/HoleDialog.test.tsx`
- `luban-cad/apps/web/src/modules/part-studio/test/FeatureDialog.test.tsx`
- `luban-cad/apps/web/e2e/sketch-v2-trim-split-extend.spec.ts`（断言/注解更新，未运行）

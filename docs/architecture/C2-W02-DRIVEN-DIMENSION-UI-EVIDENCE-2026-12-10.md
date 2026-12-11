# C2-W02 — v2 driven/reference 尺寸切换与显示 Web 证据（Phase B 最小切片，默认 off）

- 日期：2026-12-10
- 状态：**Web 工作树实现 + jsdom 单测证据；未 commit、未 push、未发布、未启用。**
- 依据：`docs/architecture/V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`
  §3.4（driven/reference）、§3.7.2（driven 标记/切换）、§3.5.4–§3.5.5
  （本切片不做 auto-driven）；表达式 UI 先例：
  `docs/architecture/V2-SKETCH-DIMENSION-EXPRESSIONS-WEB-EVIDENCE-2026-12-10.md`；
  尺寸创建/内联编辑/显示先例：`C2-W07-*`、`C2-W02-DIMENSION-INLINE-EDIT-V2-EVIDENCE-2026-12-09.md`。
- 范围：`luban-cad/apps/web` 内既有 v2 尺寸的 **driving ↔ driven 显式切换**
  （标签右键菜单）与 **driven 显示**（solved 输出可用时显示 solved；否则
  design nominal + 参考/未求解标记）。
- 不宣称：不是 AIRR 批准、不是 CCB 签收、不是能力启用、不是 release、不是
  Onshape 1:1、不是真栈 e2e、不是 auto-driven（过定义自动转 driven）。
  G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release 均不变。
  **默认 off；未改 shared/私有仓；未新增第二套写门/求值器/undo 状态机。**

---

## 1. 开关与门控（default off）

| 项 | 行为 |
|---|---|
| 变量 | `VITE_SKETCH_V2_DRIVEN_DIMENSIONS`（**新增**，与表达式开关正交） |
| 取值 | `off` / `enforce`（trim + 大小写不敏感） |
| 缺省/空 | off |
| 非法值 | off + 稳定诊断 `web-sketch-driven-dimension/invalid-mode @ VITE_SKETCH_V2_DRIVEN_DIMENSIONS`（`useSketchSystem.sketchV2DrivenDimensionModeIssue`；无新增 UI 门） |
| 叠加门 | 切换写与 driven 参考显示都要求既有 `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` + 活动草图对应的严格 v2 设计；**不是**第二套 v2 写门。shadow/只读 v2 显示逐字不变 |
| off 不变量 | 右键 listener 不注册、菜单不渲染、提交零调用；显示 builder 输出逐字不变；`updateConstraintDimension` 既有载荷不变 |
| 为什么新增 flag | driven 切换与表达式无关；复用 `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` 会让纯数值草图无法使用 driven，且会把两个独立风险面绑在同一开关上 |

`resolveSketchV2DrivenDimensionMode()` 为纯函数；`useSketchSystem` 暴露
`sketchV2DrivenDimensionMode` 与非法值 issue；显示/编辑器只消费该值。

## 2. 切换语义（一次切换 = 一次 op = 一次 undo）

入口：v2 尺寸标签 **右键菜单**（复用 v1 既有 i18n 文案
`partStudio.sketch.dimensionMenuDriven` / `dimensionMenuChangeToDriven` /
`dimensionMenuLabel`）：

- `driving=true` 标签 → 「更改为从动尺寸」→ 一次
  `applyV2Edit` 单 `updateConstraintDimension`；
- `driving=false` 标签 → 「更改为驱动尺寸」→ 一次
  `updateConstraintDimension { driving:true }`；
- 空白/非标签右键完全不拦截（让位给画布既有菜单）；Escape/菜单外 mousedown
  关闭且零写；右键拖拽抑制沿用 `consumeRightDragMenuSuppression`。

纯逻辑：`internal/sketch-v2-driven-dimension.ts`
`commitSketchV2DimensionDrivingChange()`：

1. 既有 v2 可用性门（editor=enforce / v2 mode≠off / 活动草图对应严格设计）；
2. pin 三路重校验（活动草图元素 id、连接 key、设计 canonical id）；
3. 当前设计按 `constraintId` 重新查找并复验仍是可解析 dimension；
4. 目标状态必须与当前不同（否则 `driving-unchanged`）；
5. driving→driven 且该尺寸**已有持久表达式**时，调用方必须显式传入
   `expression:null`；缺省 → `expression-clear-required`，**零派发**。
   UI 在菜单打开时冻结 `hasExpression`，命中时自动携带 `null`；
6. driven→driving 携带 `expression` 参数 → `expression-not-applicable`，零写
   （driven 永不携带表达式；driven 数值/表达式编辑的既有
   `expression-not-driving` 拒绝不变）；
7. **一次** `applyV2Edit` = 单个 `updateConstraintDimension`（单个 undo 组）；
   本地失败零写；服务端失败原样返回 outcome（无假成功、无本地乐观翻转）。

### 2.1 精确载荷

driving → driven（无表达式）：

```json
{
  "kind": "updateConstraintDimension",
  "opId": "skb…:op:1",
  "constraintId": "lbid_…",
  "driving": false
}
```

driving → driven（有表达式，显式清除）：

```json
{
  "kind": "updateConstraintDimension",
  "opId": "skb…:op:1",
  "constraintId": "lbid_…",
  "driving": false,
  "expression": null
}
```

driven → driving：

```json
{
  "kind": "updateConstraintDimension",
  "opId": "skb…:op:1",
  "constraintId": "lbid_…",
  "driving": true
}
```

- 不携带 `nominal`：shared `updateConstraintDimension.nominal` 是可选的；省略即
  保留设计中的既有 nominal 快照（设计 §3.4.1 的「nominal 保留」）。不写 v1
  `applyUpdate`/`applyConstraintValue`，不铸造 ID，不新增 undo 状态机。
- 有表达式但未显式清除不会产生「静默保留」载荷：本地稳定拒绝、零派发。

## 3. driven 显示（诚实来源）

`buildSketchV2Dimensions(design, { showDrivenReference })`（仅 flag=enforce
时宿主传入 `showDrivenReference:true`）：

| 情形 | 显示 |
|---|---|
| `driving=true` | 既有 design-nominal 语义逐字不变（含 Phase A 的 `ƒ`/表达式气泡） |
| `driving=false` + 宿主提供**严格 pin 匹配**的已验证 `getSketchV2Output` ready 输出 | 从 solved output 几何/顶点测量该尺寸（文本无参考标记） |
| `driving=false` + 无输出 / pin 不匹配 / solve 非 solved / output 缺该绑定 | design nominal 测量 + ` (ref)`（参考/未求解标记） |

- 严格 pins：envelope 与 `output` 自身 `sketchId`/`sketchRevision`/`designHash`
  必须等于当前 `SketchDesignV2Read` head；`validity` 必须 `solved` + `valid` +
  `outputEligible`，且 `validity.sketchRevision` 等于 head。任一不匹配即回退。
- solved 输出存在但某条尺寸无法从其几何稳定测量 → 回退 nominal + 标记
  （不丢尺寸、不猜值）。
- 参考标记为 locale-neutral 文本 ` (ref)`（`DRIVEN_DIMENSION_REFERENCE_MARKER`）；
  viewer 注解类型未改（无法在 apps/web 内做浅灰样式），标记是诚实来源说明，
  不是 Onshape 像素样式对拍。
- **零 RPC / 零 solve**：输出只能由宿主传入，builder 从不获取；测试用
  `fetch` stub 断言 build 不发起网络调用。当前宿主没有已获取的 C3 输出，
  因此运行时 driven 实际显示 nominal + ` (ref)`（诚实降级，见 §6）。

## 4. 测试与命令（Windows；`apps/web` 内 `corepack pnpm@10`）

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec tsc --noEmit` | **PASS**（无输出） |
| `corepack pnpm@10 exec vitest run`（Phase B 三套件：driven 纯逻辑 / 尺寸显示 / 尺寸编辑器） | **3 files / 103 tests PASS**（新 15 + 显示 51 + 编辑器 37） |
| 相邻批（`sketch-v2-dimension-edit`、`SketchValuePopup.v2`、`sketch-v2-dimension-logic`、`useSketchSystem.sketch-v2`、`i18n`） | **5 files / 96 tests PASS** |
| `PartStudioCanvas.test.tsx` | **1 file / 68 tests PASS** |
| `corepack pnpm@10 test`（全量 web vitest） | **246 files / 4525 tests PASS**（83.26s；Phase A 证据基线 245 files / 4495 tests；净 +1 file / +30 tests。全量日志含既有 jsdom `HTMLCanvasElement.getContext` 未实现噪声，测试全绿） |
| `corepack pnpm@10 lint`（`src/**/*.ts*` + e2e + playwright.config） | **PASS**（无输出） |

覆盖（新增）：

- `test/sketch-v2-driven-dimension.test.ts`（新，15 tests）：flag 缺省/非法=
  off + 稳定诊断；driving→driven 无表达式精确载荷（无 `expression`/`nominal`
  key）；有表达式未清除 → `expression-clear-required`（path
  `constraints.<id>.dimension.expression`）零写；显式 `expression:null` 同 op
  清除；driven→driving 精确载荷；目标未变化 → `driving-unchanged`；driven→
  driving 带 expression → `expression-not-applicable`；pin/门禁/陈旧约束零写；
  服务端失败不伪成功且可重试；driven 尺寸编辑路径仍 `expression-not-driving`；
  一次切换 = 一次 `applyV2Edit` / 单 op / 不调 v1 通道。
- `test/sketch-v2-dimensions.test.ts`（+8 tests）：off（含传入 solvedOutput）
  逐字不变；enforce 无输出 → `10 (ref)`；严格 pin 匹配 → solved `12` 无标记；
  revision/designHash/未 solved 不匹配 → 回退 `10 (ref)`；output 缺绑定 →
  回退；driving 不加标记/不用 solved；radius solved `R4` vs `R3 (ref)`；
  `fetch` 零调用。
- `test/SketchV2DimensionEditor.test.tsx`（+7 tests）：off 右键不弹菜单/不
  回调；enforce driving → 「更改为从动尺寸」回调 `(pin,id,false)`；表达式
  尺寸回调第 4 参 `null`；driven → 「更改为驱动尺寸」回调 `(pin,id,true)`；
  空白右键让位、canEdit=false 不弹；Escape/外部 mousedown 关闭零回调。

## 5. 本切片触及文件（相对路径）

新增：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-driven-dimension.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-driven-dimension.test.ts`
- `docs/architecture/C2-W02-DRIVEN-DIMENSION-UI-EVIDENCE-2026-12-10.md`（本文档）

修改：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimensions.ts`
  （driven solved/nominal 显示、严格 pin 校验、` (ref)` 标记、options）
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchV2Dimensions.ts`
  （转发 `showDrivenReference`/`solvedOutput`）
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts`
  （新 flag 解析/诊断字段）
- `luban-cad/apps/web/src/modules/part-studio/components/SketchV2DimensionEditor.tsx`
  （右键切换菜单；off 不注册 listener）
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
  （flag 消费、显示选项、切换提交与错误通知）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-dimension-v2-logic.ts`
  （web-only 稳定码/i18n 映射：`driving-unchanged`/`expression-clear-required`/
  `expression-not-applicable`）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`
  （三个 toast 键，zh/en 对齐）
- 测试：`test/sketch-v2-dimensions.test.ts`、`test/SketchV2DimensionEditor.test.tsx`

未修改：`luban-cad/packages/shared/**`、私有 `luban-backend/**`、
`docs/README.md` 与其它总表/账本、viewer 源码。

## 6. 仍开放（诚实登记）

1. **auto-driven（Phase C）未做**：`overConstrainedPolicy`/`acceptAsDriven`/
   `adjustments` 回执、过定义自动转 driven、toast/审计均不在本切片；求解器
   永不自动翻转 driving。
2. **solved 输出运行时来源未接线**：builder 支持严格 pin 匹配的
   `SketchV2OutputReadReady`，但 PartStudioCanvas 尚无已获取输出（C3
   `getSketchV2Output` 按需路径在 FeatureDialog；本切片禁止额外 RPC/solve）。
   因此运行时 driven 显示 design nominal + ` (ref)`，不是 solved；待宿主缓存/
   推送已验证输出后再显示 solved。
3. **样式**：viewer `SketchDimensionAnnotation` 无 driven 样式位，apps/web
   不能改 viewer；当前用文本标记而非 Onshape 的浅灰/颜色。需要 additive
   viewer 样式位时另立切片。
4. **真栈**：仅 jsdom 单测；未跑隔离真栈/求解器/undo 冷开/视觉基线。一次
   op 对应一次 undo 组是既有 `applyV2Edit` 契约语义，未在本切片用真栈证明。
5. **driven 值编辑**：driven 双击仍 no-op（既有）；不做第二编辑器。
6. **CCB/发布**：未改接口冻结/能力账本/文档索引；shared 1.90.0 列车未签收；
   `VITE_SKETCH_V2_DRIVEN_DIMENSIONS` 默认 off，未发布。
7. **未 commit/push/publish**；工作树含其它既有未提交切片，集成时须只挑选
   本切片文件与证据。

## 7. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据；不宣称
C2/C13 完成、v1 退役、产品启用或 1:1。

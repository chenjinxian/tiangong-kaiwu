# v2 草图尺寸表达式 Web 接线证据（Phase A，默认 off）

- 日期：2026-12-10
- 状态：**Web 工作树实现 + jsdom 单测证据；未 commit、未 push、未发布、未启用。**
- 依据：`docs/architecture/V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`
  §3.7（UI）；共享契约/私有权威求值证据：
  `docs/architecture/V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A-EVIDENCE-2026-12-10.md`。
- 范围：`luban-cad/apps/web` 内 v2 尺寸值弹层/内联编辑的表达式输入、清除与
  显示接线（`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=off|enforce`）。
- 不宣称：不是 AIRR 批准、不是 CCB 签收、不是能力启用、不是 release、不是
  Onshape 1:1、不是真栈 e2e。G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无
  release 均不变。**默认 off；未改 shared/私有仓；未新增第二套门控/求值器。**

---

## 1. 开关与门控（default off）

| 项 | 行为 |
|---|---|
| 变量 | `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` |
| 取值 | `off` / `enforce`（trim + 大小写不敏感） |
| 缺省/空 | off |
| 非法值 | off + 稳定诊断 `web-sketch-dimension-expression/invalid-mode @ VITE_SKETCH_V2_DIMENSION_EXPRESSIONS`（`UseSketchSystem.sketchV2DimensionExpressionModeIssue`；无新增 UI 门） |
| 叠加门 | 表达式写仍要求既有 `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` + 活动 v2 设计；**不是**第二套 v2 写门 |
| 后端门 | 私有 `SKETCH_V2_DIMENSION_EXPRESSION=off|shadow|enforce` 仍权威；Web `enforce` 不是启用证明，后端 off/shadow 会零写拒收 expression 批次 |
| off 不变量 | 既有 UI/候选字段/`updateConstraintDimension`/`createConstraint` 载荷逐字不变（测试断言 op 无 `expression` key；值弹层仍按既有 `expressionUnsupported` 稳定拒绝表达式输入） |

`resolveSketchV2DimensionExpressionMode()` 为纯函数；`UseSketchSystem` 暴露
`sketchV2DimensionExpressionMode` 与非法值 issue，显示/工具只消费该值。

## 2. 输入与提交接线

### 2.1 值弹层 / 内联编辑（唯一 `SketchDimensionDialog` 外壳）

enforce + v2 尺寸且 `dimension.driving=true` 时，候选携带
`v2.expression` 通道（`SketchDimensionV2ExpressionCandidate`）：

- **纯数字**：沿用既有 `evaluateDimensionInput`（角度按度输入→契约弧度、
  rho 走既有值域）；`commit(value, expression?)`。
  - 无既有表达式：`expression` 缺省（载荷形状与 off 相同）。
  - 既有表达式：显式 `expression: null`（数值编辑**必须**清除，不静默保留
    旧表达式）。
- **非纯数字**：`evaluateSketchV2DimensionExpressionInput({subfamily, text,
  variables, parserVersion?})` —— 直接复用 shared
  `evaluateSketchDimensionExpression`（同一 strict parser/域门/变量表展开），
  本层只构造 metadata：
  - 先按 shared `MAX_EXPRESSION_LENGTH` 做长度上限预检（超限不裁剪、不
    求值，稳定 `expression/lengthLimit @ expression.text`）；
  - `text` = trim 后原文；`sourceHash = sourceHashOf(text)`（shared 实现，
    不自造哈希）；
  - `parserVersion`：新写固定 `1`；编辑既有表达式沿用其持久
    `parserVersion`（1 或 2，**不静默重解释**）；
  - `expectedDimension` / `defaultUnit` 直接取 shared
    `SKETCH_DIMENSION_EXPRESSION_SPECS[subfamily]`；
  - 变量表原样含 `type`（`any` 永不被数值化）；
  - 成功 → 求值快照 `nominal`（canonical mm/rad/unitless）作为同批
    `nominal`；失败 → 稳定 `expression/*` code + path，零提交并保留弹层。
- **清除表达式**：既有表达式在场时值弹层渲染 `ƒ×` 控件（i18n zh/en
  `partStudio.sketch.dimension.v2.expression.clear`），一次
  `commit(当前精确 nominal, null)`；失败保留弹层与错误。
- **driven**：双击仍 no-op（不打开值弹层）；提交层再以
  `web-sketch-dimension-v2/expression-not-driving` 兜底（零派发）。

### 2.2 创建尺寸（`Sketch.CreateDimension` v2 路径）

enforce 时工具候选同样携带表达式通道；表达式成功 →
`createConstraint.dimension.expression`（尺寸恒 `driving: true`）。
off 时候选无 `expression` 字段（工具套件断言）。

### 2.3 精确载荷（enforce，编辑设置表达式示例）

```json
{
  "kind": "updateConstraintDimension",
  "opId": "skb…:op:1",
  "constraintId": "lbid_…",
  "nominal": { "value": 20, "unit": "mm", "dimension": { "length": 1 } },
  "driving": true,
  "expression": {
    "text": "#len * 2",
    "parserVersion": 1,
    "sourceHash": "sha256:…",
    "expectedDimension": { "length": 1 },
    "defaultUnit": "mm"
  }
}
```

- 数值编辑已有表达式：同形状但 `expression: null`，`nominal` 为本次数值。
- 清除操作：`expression: null`，`nominal` 保持打开时精确快照。
- 角度：`nominal.unit="rad"`、`defaultUnit="deg"`（作者按度书写）；rho：
  `unitless`、`expectedDimension={}`。
- `nominal` 只是本次 shared 求值快照；后端权威求值覆盖（P0-06）。前端失败
  绝不携带值/0 回退。

## 3. 错误呈现（稳定 code/path，不关闭编辑器/不假成功）

| 来源 | 呈现 |
|---|---|
| 客户端 shared 预校验 | `partStudio.sketch.dimension.v2.expression.invalid`，展示 `{{code}} @ {{path}}`（如 `expression/unknownVariable @ expression.variables.#missing`、`expression/valueOutOfRange @ expression.value`、`expression/lengthLimit @ expression.text`、`expression/empty @ expression.text`） |
| 后端 `applySketchEdit` 失败 | `partStudio.sketch.dimension.v2.expression.backendRejected`，detail = `diagnostic.code @ diagnostic.path (details.kind/expressionCode)`；优先表达式诊断，其次 `sketch/invalid-dimension`，无诊断回落顶层 `outcome.code @ outcome.path` |
| driven + expression | 本地 `web-sketch-dimension-v2/expression-not-driving`（i18n zh/en），零写 |

错误均保持值弹层打开、输入可重试；`dimensionPopupClosed` 只在成功/取消时
发出（失败不通知工具，不假成功）。

## 4. 显示（仅开关 enforce）

- driving + 持久 `dimension.expression`：尺寸标签 `ƒ ` 前缀 + 既有
  design-nominal 求值格式；viewer 表达式气泡 `(<text>) mm` / `(<text>) deg`
  （ratio 无单位）。`ƒ`/`(`/`)` 为 locale-neutral 符号；新增清除/错误文案
  zh/en 成对。
- driven 永不显示 `ƒ`（strict parser 也拒绝 driven+expression）。
- `buildSketchV2Dimensions(design)` 默认（off）逐字不变；
  `{ showExpressions: true }` 仅由宿主在 enforce 时传入。
- 未实现 Onshape `Show expressions` 开关（仍开放，见 §6）。

## 5. 测试与命令（Windows；apps/web 内 `corepack pnpm@10`）

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec tsc --noEmit` | **PASS**（无输出） |
| `corepack pnpm@10 vitest run`（8 个定向套件：表达式纯逻辑 / 值弹层 v2 / 内联编辑 / 显示 / 编辑器 / 尺寸工具 / i18n / 值弹层 v1 回归） | **8 files / 182 tests PASS** |
| `corepack pnpm@10 test`（全量 web vitest） | **245 files / 4495 tests PASS**（84.58s；全量日志含既有 jsdom `HTMLCanvasElement.getContext` 未实现噪声，测试全绿） |
| `corepack pnpm@10 lint`（`src/**/*.ts*` + e2e + playwright.config） | **PASS**（无输出） |

覆盖（新增/扩展）：

- `test/sketch-v2-dimension-expression.test.ts`（新，11 tests）：flag
  缺省/非法=off + 诊断；metadata 精确形状（shared 常量 + `sourceHashOf`）；
  length/angle/ratio 快照；既有 parserVersion 2 保留；空/超长/语法/未知
  变量/类型不符/值域/`any` 拒收；气泡单位；后端诊断稳定 code/path/reason。
- `test/SketchValuePopup.v2.test.tsx`（+10）：表达式精确提交（value 20 +
  metadata）、既有表达式预填/不改直提、数值编辑自动 `null`、无既有表达式
  保持缺省、清除成功/失败、非法/空/值域/超长客户端拒收、后端
  `expressionStale/unknownVariable` 呈现、off 无清除控件且仍
  `expressionUnsupported`。
- `test/sketch-v2-dimension-edit.test.ts`（+5）：descriptor 携带表达式；
  设置/清除三态精确载荷；driven+expression 零写；driven 清除 `null` 合法；
  off 载荷无 `expression` key。
- `test/sketch-v2-dimensions.test.ts`（+3）：off 逐字不变；enforce
  `ƒ 10` + `(#len * 2) mm`；angle `ƒ 45°` + `(#ang) deg`。
- `test/SketchV2DimensionEditor.test.tsx`（+3）：off 无表达式通道；
  enforce 候选携带既有表达式并三态透传宿主；enforce driven 仍 no-op。
- `test/sketch-v2-dimension-tool.test.ts`（+3）：off 候选无通道；enforce
  createConstraint 携 metadata；后端表达式失败稳定 code/path/reason。
- v1 值弹层套件（`SketchValuePopup.test.tsx`）原样全绿：v1 尺寸表达式/
  `applyUpdate`/`applyConstraintValue` 通道未改。

## 6. 仍开放（诚实登记）

1. **driven UI**：显式「转为从动/转为驱动」右键/toast、driven solved 显示/
   回执未做（当前双击 driven no-op；契约 `driving` 已存在）。
2. **Show expressions**：v2 的显示表达式开关（store `sketch.showExpressions`）
   未接线；本次 enforce 恒显示 `ƒ` + 气泡。
3. **auto-driven（Phase C）**：`overConstrainedPolicy`/`acceptAsDriven`/
   `adjustments` 回执未做。
4. **变量传播（Phase D）**：变量变更到 v2 设计的传播未做（后端当前整 op
   拒收）；Web 无预检变量漂移。
5. **真栈 e2e**：本证据仅 jsdom 单测；未跑 Hub/MS/Azurite 隔离真栈，未证明
   artifact/部署形态。后端权威求值/漂移零写见 Phase A 证据（StandaloneDb +
   真实 worker test-only）。
6. **显示细节**：表达式 70 字符截断、负值/翻向、单位显示策略未实现；清除
   `ƒ×` 控件是产品扩展（无 live 证据）。
7. **版本列车/CCB**：shared 1.90.0 未发布/未签收；旧 backend 对
   `expression` key 稳定拒收（零写），shared→backend→web 必须同批发布。
8. **未 commit/push/publish**；工作树含其它既有改动，集成时须只挑选本切片
   文件与证据。

## 7. 本切片触及文件（相对路径）

新增：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimension-expression.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-dimension-expression.test.ts`
- `docs/architecture/V2-SKETCH-DIMENSION-EXPRESSIONS-WEB-EVIDENCE-2026-12-10.md`

修改：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`
  （`updateConstraintDimension` builder 三态 `expression`）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimension-edit.ts`
  （descriptor 表达式、提交三态、driven 拒绝）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimensions.ts`
  （`showExpressions` 显示投影）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-dimension-v2-logic.ts`
  （创建尺寸表达式 + 写系统开关 + 失败码）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-tool-events.ts`
  （候选表达式通道类型）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchDimensionTool.ts`
  （创建候选表达式通道/后端失败呈现）
- `luban-cad/apps/web/src/modules/part-studio/components/SketchDimensionDialog.tsx`
  （清除表达式控件，可选）
- `luban-cad/apps/web/src/modules/part-studio/components/SketchValuePopup.tsx`
  （表达式预处理/提交/清除/错误）
- `luban-cad/apps/web/src/modules/part-studio/components/SketchValuePopup.css`
  （清除控件样式）
- `luban-cad/apps/web/src/modules/part-studio/components/SketchV2DimensionEditor.tsx`
  （内联编辑表达式候选）
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
  （开关消费、显示、提交兜底/错误呈现）
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts`
  （开关解析/诊断）
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchV2Dimensions.ts`
  （显示选项）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`
  （`sketch.dimension.v2.expression.*` 四个键，zh/en 对齐）
- 测试夹具/扩展：`test/sketch-v2-dimension-fixtures.ts`、
  `test/SketchValuePopup.v2.test.tsx`、`test/sketch-v2-dimension-edit.test.ts`、
  `test/sketch-v2-dimensions.test.ts`、`test/SketchV2DimensionEditor.test.tsx`、
  `test/sketch-v2-dimension-tool.test.ts`

未修改：`luban-cad/packages/shared/**`、私有 `luban-backend/**`、
`docs/README.md` 与其它总表/账本。

# C13 Conic 顶点附着（用户路径）证据 — 2026-12-09

> 状态：**默认 off 的 UI 选择/提交语义切片**。未做真栈 UI 闭环 e2e、undo/冷开/CCB；
> `sketchConic` capability 仍 `gated`，注册门与默认构建不变。**Gate 不变：G0 仍
> NO-GO、G1 formal 仍 0/15、Stage1 未启动。**
> 后端 attach/merge/transfer 与 closed Region 已由
> `C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md` 隔离真栈 240/240 覆盖，本文不重复。
> 未 commit / push / publish。

## 1. 范围

Owner 2026-12-09 决策（`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`）：C13 闭环
Region 走 **A（条件）默认 off 全链实现**（`createEntity.vertexAttachments` +
`mergeVertices`）。本切片只补 **C13 用户路径中 Conic 工具的选择/提交语义**：

- `Sketch.Conic` 取 start/end/control 时，若屏幕命中既有 v2 持久顶点，则锚点吸附到
  该顶点的 **design nominal（sketch-local）**，并在提交批次
  `createEntity.vertexAttachments` 中携带精确 attachment target；未命中保持纯平面取点。
- 同一 conic 的 start/end（或 control 与端点）命中同一稳定顶点时 **本地稳定失败零写**，
  不把半失败交给服务端。
- 提交（服务端/传输）失败保留锚点与 attachment，可 Enter 重试；取消/清理清空。
- 不改 v1/其他工具；不改 shared/RPC/后端；C2 create-tool 文件未改；无能力翻转/注册变更。

## 2. 实现

### 2.1 取点与 attach 解析

文件：`luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchConicTool.ts`
纯逻辑：`luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-conic-logic.ts`

每次 drawing 阶段的 data-button（第 1/2/3 点）：

1. `_activeAttachDesign()`：只取 `getSketchSystem().v2Design.design`，且该读面的
   `activeSketchId`（若有）必须与工具 post-install pin 的活动草图一致；无设计/身份不符
   → 不 attach。
2. `buildSketchV2DisplayModel(design)` 构建 design-nominal 显示模型；异常捕获。
3. 视口获取与统一取点一致：`ev.viewport ?? IModelApp.viewManager?.getFirstOpenView()`；
   `viewport.worldToView` 不存在 → 不 attach。
4. `hitTestSketchV2(model, { x: ev.viewPoint.x, y: ev.viewPoint.y }, project)`；`project`
   = 视口 `worldToView` 的 `{x, y}`。顶点优先、阈值 ≤6px（shared v2 pick 既有口径）。
5. 仅 `pick.kind === 'vertex'` 时解析：按 canonical `vertexId` 在
   `design.definition.vertices` 精确查找；用 shared
   `sketchVertexRoleForEntity(vertex, pick.entityId)` 解析该顶点在 `pick.entityId` 下的
   **精确 owner role**；顶点缺失/无该 owner role → 视为未命中。
6. 未命中或任一前置不可用 → `pickSketchPlaneLocal(ev, plane)`，无 attachment。
7. 投影非有限由 shared pick 自身跳过；投射函数抛错由工具捕获 → 回落纯平面，不崩溃。

`resolveConicVertexAttachment()`（logic，纯函数）负责第 5 步与 nominal 校验，并返回：

```ts
{
  role: 'start' | 'end' | { controlPoint: 0 }, // 新 conic 自身结构角色
  target: { kind: 'vertex', entityId, vertexId, role } // role = 目标顶点在该 entity 的精确 owner role
}
```

### 2.2 吸附与 identity

- 锚点位置 = 目标顶点的 design nominal（`vertex.nominal`，sketch-local），不是原始屏幕
  点/射线点；`nominal` 缺失或非有限 → 视为未命中（不伪造）。
- conic 自身结构角色由锚点序号决定：0=`start`、1=`end`、2=`{controlPoint:0}`
  （shared `isStructuralRoleForGeometry` 的 conic 分支；不是字符串 `"controlPoint"`）。
- 只有实际命中的锚点进入 `vertexAttachments`；无命中时 **不发送** 该字段
  （shared 解析器拒绝空列表）。
- 本模块不铸造任何持久 ID；`entityId`/`vertexId` 来自设计读面/显示模型，提交成功后
  持久身份仍只来自服务端 `idMap`。

### 2.3 本地失败语义（零写）

新增稳定码（`sketch-conic-logic.ts`）：

- `web-sketch-conic/duplicate-vertex-attachment`：同一 conic 的两个结构角色附着到同一
  `vertexId`（start=end 自闭合，或 control 与端点同点）。`validateConicDraft` 在
  `sampleConic` 之前本地拦截；不调用 `applyV2Edit`。
- `web-sketch-conic/invalid-attachment`：role 非 conic 结构角色/重复 role，或 target
  不是既有稳定顶点（本切片不产生 `draftVertex` 目标）。
- i18n 键：`partStudio.sketch.create.toasts.conicDuplicateVertexAttachment` /
  `conicInvalidAttachment`（en + zh-CN）。
- 非附着路径行为不变：start=end / control 重合 / 共线 / 非有限点仍走原
  `start-equals-end` / `degenerate` / `invalid-point`；非法 rho 仍保留三点确认态。

### 2.4 提交、失败与取消

- `commitSketchConic` 的唯一 `createEntity` conic op 携带
  `vertexAttachments: [...已命中项]`；空时省略字段。
- 服务端稳定码失败（`result.outcome.ok === false`）与传输异常：**保留**三个锚点与
  attachment，保持 `confirming` 阶段并重发提示；Enter 可重试（零本地假成功）。
- 本地可用性/几何/附着校验失败：沿用既有 safer 行为（除非法 rho 外清空本轮候选）。
- 取消（右键/Esc/双击）与 `onCleanup` 同时清空 `_anchors` 与
  `_anchorAttachments`；成功提交后同样清空。写目标 pin/切换保护未改。

### 2.5 显示反馈

附着锚点使用 design nominal，动态预览（`PrimitiveTool` 标准 Dynamics 通道）的
起点/终点/控制点即落在既有 v2 持久顶点标记上；不新增装饰层、不新增第二套选择/预览
事实源。显示模型本身的既有顶点标记是可见反馈。

### 2.6 门控不变

- `Sketch.Conic` 仍只在构建期 `VITE_SKETCH_V2_EDITOR=enforce` 且
  `VITE_SKETCH_V2_MODE≠off` 时注册；运行期仍需活动 v2 设计 + enforce。
- `sketchConic` capability 仍 `gated`；ribbon 入口/注册表未改。
- 未改 shared / RPC / 后端 / C2 create-tool（`sketch-v2-write-logic.ts` /
  `sketch-primitive-v2-logic.ts` / `SketchCreateTool.ts`）文件。

## 3. 测试与验证（实际计数）

命令均在本机 `luban-cad/apps/web` 下执行（`corepack pnpm@10`）。

| 套件 | 结果 |
|---|---|
| `vitest run src/modules/part-studio/test/SketchConicTool.test.ts` | **50 passed**（新增 13） |
| `vitest run src/modules/part-studio/test/sketch-conic-logic.test.ts` | **55 passed**（新增 8） |
| 相邻套件（上述 2 个 + `sketch-conic-rho-dimension` + `SketchFitSplineTool` + `SketchNormalConstraintTool` + `sketch-normal-constraint-logic`） | **6 files / 176 passed** |
| web 全量 `corepack pnpm@10 test` | **224 files / 3843 passed**（基线 224 files / 3822；+21；jsdom 无 canvas 的既有非致命日志不影响计数） |
| `corepack pnpm@10 exec tsc --noEmit` | **PASS** |
| 受影响 4 文件 ESLint | **PASS**（无输出） |

新增用例覆盖：

- 命中 line 端点 → 批次 conic op 含精确 start attachment（entityId/vertexId/role），
  锚点 = design nominal；
- 命中另一 line 的端点 → 精确 end attachment；
- 与同一条 line 两端点共享 start/end（闭环 conic）→ 两个精确 attachment；
- 点击偏离顶点几像素 → 吸附到 design nominal；
- 未命中 → 无 attachment、op 省略 `vertexAttachments`、锚点=平面取点；
- 视口缺 `worldToView` / 投影非有限 / 投射抛错 / 显示模型帧非法 → 不 attach、不崩溃；
- start=end 命中同一稳定顶点、control 与端点命中同一稳定顶点 → 本地稳定失败、零写、
  清锚点；
- 服务端稳定码失败与传输异常 → 保留锚点/attachment 于确认阶段，Enter 重试成功；
- logic 层：`resolveConicVertexAttachment` 的 nominal/精确 owner role、顶点缺失、
  entity 非 owner → 未命中；`validateConicDraft` 的重复顶点/非法附着本地失败；
  `commitSketchConic` 将附件原样带入单个 `createEntity` op；
  `{controlPoint:0}` 对象角色被 shared 批次解析器接受（防字符串误用）。

**未运行**（按任务约束）：dev server、Playwright、隔离真栈（另一代理可能占用 291xx）。
因此本切片没有真栈 UI 闭环 e2e / undo / 冷开 / CCB 证据。

## 4. 未决风险与未做

- 未做真栈 UI 闭环 e2e：附着后 closed Region 的实际剖切/Region 输出未在本切片验证；
  后端能力与 240/240 证据见 `C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`。
- 未做 undo / 冷开 / CCB；失败重试只验证到本地状态机与批次构造。
- 显示模型只暴露顶点 lineage owner 的 `entityId`（`ownerEntityId`）；co-owner 作为
  attachment target 的交互选择不在本切片。lineage owner 是 shared 契约的合法 owner。
- `plane.resolvedFrame` 的显示模型按原始轴向量世界化，而工具坐标架会归一化；
  shared parser 未强制单位长度。非单位 `resolvedFrame` 属既有显示/取点一致性问题，
  本切片未改（真实设计帧按单位正交使用）。
- 未验证服务端 `geometricClosureTolerance` 对 nominal 吸附的接受边界；位置使用精确
  design nominal。
- capability 未翻转、默认 off 未变；C13 完成/产品启用/1:1 均未宣称。

## 5. 文件

- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchConicTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-conic-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/SketchConicTool.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-conic-logic.test.ts`
- `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json`
- 本文

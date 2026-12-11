# C13-W1 `Sketch.Conic` 隔离真栈 UI e2e 证据（2026-12-09）

> 状态：**Evidence record（test-only registration）；不是产品注册、不是 capability
> 翻转、不是 C13 完成、不是 1:1、不是 Gate/Stage/release 证据。**
> 默认 off；`sketchConic` 仍 `gated`；未 commit/push。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 运行

- Spec：`luban-cad/apps/web/e2e/sketch-v2-conic-tool.spec.ts`
- Config：`luban-cad/apps/web/playwright.sketch-v2-conic-tool.config.ts`
  （独立 Vite `127.0.0.1:15314`，`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_E2E_HOOKS=true`；不重用 :5300）
- Runner：`scripts/e2e-sketch-v2-conic-tool.ps1`（拒绝 live 端口；保存/恢复
  auth session；证据脱敏到临时目录）
- 隔离 Hub/MS/Azurite/WA（私有 harness）；测试后隔离栈已停止，live compose
  容器名/镜像未变。公共仓不落私有路径/原始日志/截图。

## 2. Test-only 注册

页面先证明 `IModelApp.tools.find('Sketch.Conic')` 为 undefined、`sketchConic`
capability 为 `gated`（产品默认未注册）。随后**只在测试页面内**通过 Vite 动态
ESM import 工具模块并经 `window.__lubanE2E.coreFrontend.IModelApp.tools.register`
注册，镜像 ribbon 的 `store.tool.activeToolId` 标记后 `tools.run`。未新增产品
E2E hook、ribbon 入口或 capability 翻转。

## 3. 注册前阻塞修复（F1）

独立审查确认：`useSketchSystem.applyV2Edit` 曾把 canonical `design.sketchId`
（`lbid_…`）与 store `activeSketchId`（草图元素 id `0x…`）直接比较，真实提交
恒 `web-sketch-v2-editor/design-not-v2`。本次修复改为比较
`designView.activeSketchId`（元素身份），undefined 仍 fail-closed；RPC 请求的
`sketchId` 仍为 canonical design id，idMap 语义不变。新增回归测试
`useSketchSystem.sketch-v2-editor.test.ts`（25 tests PASS，含 element/canonical
分离案例）。

## 4. 结果

- Playwright：**2 passed / 0 failed / 0 skipped / 0 flaky**（auth setup 1 +
  conic 测试 1；测试本体约 32.9s，总计 38.1s；`unexpected=0`，`errors=0`）。
- 工具启动：plane ready、dynamics started、`rhoText=0.5`、anchors 0。
- 预览：默认 rho=0.5 与键入 rho=0.3 均产生真实 dynamics frames（含带锚点帧）
  与 sampled-conic + guide graphics。
- 提交：**恰好一个 WS `applySketchEdit` 帧 / 一个 `createEntity` conic op**
  （rho 0.3，无客户端 entity 身份）；服务端 revision 1→2；4 条 idMap（实体 +
  3 顶点，均 canonical `lbid_`）；提交后生产 `sketch-v2-display`/display model
  可见 1 条 conic、3 个顶点、0 issue。
- 失败零写：非法 rho 2.9 → 本地化错误、零 BIS/journal/Naming/output/RPC 变更；
  start=end、右键取消、Escape 退出同样零写；v1 overlay 数量 0。
- 验证命令（首轮）：`typecheck:e2e` PASS、web `tsc --noEmit` PASS、目标 vitest
  **71/71 PASS**。

### 4.1 硬化后复验（2026-12-09，同一隔离栈流程）

在 write-target pin、`sampleConic` 采样有限性、ToolAssistance 刷新、i18n
更新后重跑：**2 passed / 0 failed / 0 skipped / 0 flaky**（测试本体约 45.4s，
总 58.4s，`unexpected=0`）。既有创建/rho/预览/idMap/显示/失败零写全部保持。

新增真栈写目标检查：

- 新工具实例启动后 `_pinnedSketchId=0x16`、`writeTargetChangedNow=false`；
- 通过页面 E2E store 桥把 `store.sketch.activeSketchId` 切到合法但不存在的
  ECInstanceId 形状 `0xe2e0000000000001`（与树入口同一身份权威），工具观察到
  `writeTargetChangedNow=true`；
- 真实 canvas data point 后工具退出并提示
  「圆锥曲线工具启动后活动草图已切换，未写入数据」；
- 零 `applySketchEdit`、零其他设计写 RPC；Sketch/SketchDesign/journal/Naming/
  output 快照逐字节不变，revision/hash/entity count 不变。
- 诚实边界：fixture 为单草图，验证的是 pin 比较的 store active-sketch 切换，
  不是通过树打开第二个真实草图。

硬化后验证：`typecheck:e2e` PASS；目标 web vitest **115/115 PASS**；full web
**216 files / 3641 tests PASS**；shared **53 files / 1844 tests PASS**；
contract/modeling/RPC-validator freeze PASS。`contract-bundle --mode ci` 仍因
工作树既有 capabilityLedger 脏漂移失败（已知，待 CCB/clean tree）。

### 4.2 最终真栈验证：右键退出 + UI one-undo（2026-12-09）

- **flag-off baseline**：**2 passed / 0 failed / 0 skipped**（最终含两步 undo
  测试 53.6s，总 67.7s；`unexpected=0`）。新增：
  - v2 工具激活时右键打开真实「画布菜单」，首项为「退出 圆锥」；点击后
    菜单关闭、工具退出，零 `applySketchEdit`/其他设计写 RPC，BIS/journal/
    Naming/output/revision/hash 全部不变。
  - **两步 undo baseline**：undo 1 只撤 SketchOutputRecord（design rev 2/1
    conic 保留），undo 2 撤 design（rev 1/0 entities）；redo 1 恢复 design、
    redo 2 恢复 output；共 **2 undo + 2 redo**，零设计写 RPC。
- **flag-on one-undo**（隔离 MS `SKETCH_V2_OUTPUT_UNDO_GROUP=on` + output
  enforce）：**2 passed / 0 failed / 0 skipped**（测试 40.0s，总 46.1s）。
  - commit 后立即（20s autosave `pushChanges` 边界前）标准 Ctrl+Z **一次**
    撤销 design+SketchOutputRecord：revision 2→1、entities 1→0、
    designHash 回到 fixture 基线、output rows 回到 pre-commit 快照、
    display curve count 0；`undoPossible=false, redoPossible=true`。
  - 一次 Ctrl+Y 恢复两者：revision 1→2、1 条 conic、output rows 回到
    post-commit 快照、display curve count 1；undo/redo 零设计写 RPC。
  - flag-off 默认行为：UI **两步 undo baseline PASS**（undo1 output → undo2
    design；redo 逆序），零设计写；flag-on 才是 one-undo。测试必须早于
    autosave push，否则 native undo 栈被持久化边界清空。产品默认仍 off。

### 4.3 rho 确认阶段真栈验证（2026-12-09，Owner D-C13-2 B+D2-a）

工具改为第三点击**不提交**，进入 `confirming`（3 锚点保留、预览锁定候选 rho、
Enter 提交；非法 rho 保留锚点）。当前树真栈两模式均 PASS：

| 模式 | 结果 | 验证 |
|---|---|---|
| flag-off baseline | **2 passed / 0 failed / 0 skipped**（56.6s） | `phase=confirming`、anchors=3、rhoText=0.3；第三击零写、revision 仍 1；Enter 后恰一次 applySketchEdit（rev 2、1 conic、idMap 4）；2 undo + 2 redo；非法 rho 2.9 保留 3 锚点；start=end/cancel/退出菜单/写目标切换零写 |
| flag-on one-undo | **2 passed / 0 failed / 0 skipped**（55.4s） | 同一确认流程；1 undo 同撤 design+output、1 redo 同恢复；其余零写路径相同 |

`typecheck:e2e` PASS。诚实边界：双击取消由单测覆盖，未在真栈单独执行；flag-on
one-undo 只对隔离 flag-on 运行成立。证据为脱敏临时目录，不落公共仓。

### 4.4 公共工作区构建/测试复核（2026-12-09）

- viewer：20 files / **217 tests PASS**，`tsc` build PASS。
- editor：frontend 5 files / **33 tests PASS**；backend 5 files / **81 tests PASS**；
  common 无 test script，build PASS；全部 tsc/cjs/esm build PASS。
- web：`build` PASS（tsc + vite；仅既有 chunk-size warning），`typecheck:e2e` PASS。
- contract/modeling/RPC-validator freeze PASS；`contract-bundle --mode ci` 仍因
  工作树既有 capabilityLedger 脏漂移 FAIL（已知，待 CCB/clean tree）。
- 未发现真实代码失败；未生成/提交私有或二进制产物。

## 5. 边界（必须保留）

- **不是产品注册**：工具仍在 `registerSketchTools` 之外；capability 仍 `gated`。
- **one-undo 仅在隔离 flag-on 运行**：`SKETCH_V2_OUTPUT_UNDO_GROUP=on` +
  output enforce 下一次 Ctrl+Z 撤销 design+output、一次 Ctrl+Y 恢复；产品默认
  off，flag-off UI **两步 undo baseline PASS**（2 undo/2 redo）。RPC/StandaloneDb
  on/off 基线见 `V2-C13-ONE-UNDO-E2E-EVIDENCE-2026-12-09.md`。
- 未覆盖：solved/Region/DOF 显示、drag 编辑、rho 后置编辑/退化创建语义
  （Owner V2-C06）、off-mode 回归、产品注册/CCB。
- 2026-12-09 硬化：写目标 pin（真栈切换零写）、v2 右键「退出 <工具>」菜单项
  （真栈 PASS）、采样有限性、ToolAssistance、i18n 已实现。仍不宣称这些等于
  产品注册/CCB。
- 不宣称 C13 完成、UI 完成、1:1、full、Gate/Stage/release。

## 6. 结论

在隔离真栈与 test-only 注册范围内，C13-W1 已完成真实 3 点击创建、rho 输入、
一次 v2 提交、服务端 idMap、生产显示、右键退出，以及非法 rho/start=end/取消/
写目标切换的零写路径；flag-on 下一次 undo/redo 同时覆盖 design+output。该结论
不等于产品启用或 C13 完成。

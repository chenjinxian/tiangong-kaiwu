# C13-W1 `Sketch.Conic` 独立审查记录（2026-12-09）

> 状态：**Read-only independent review record；不是批准、不是完成、不是产品启用、
> 不是 Gate/Stage/release 证据。** 工具仍默认 off/未注册，`sketchConic` 仍 gated。
> 依据：`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`、
> `V2-DISPLAY-PICK-PLAN-2026-12-08.md`、`OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`。

---

## 1. 范围与方法

- 审查对象：`SketchConicTool.ts`、`sketch-conic-logic.ts`、两份单测、
  shared `sampleConic`、以及工具唯一写路径 `useSketchSystem.applyV2Edit`。
- 方法：静态代码路径 + 目标单测 + 既有 B01/真栈证据交叉核对；未改产品代码、
  未 commit/push。
- 通过项：默认 off/未注册；capability gated；一次 `applyV2Edit`/单个
  `createEntity`；无 v1 `updateSketch` 回退；服务端 idMap；非法 rho/非有限/
  start=end/退化 fail-closed 零写；PrimitiveTool 生命周期/Dynamics 预览；
  无第二套选择/undo 权威。
- 运行：目标 60 tests、shared conic 8 tests、相关 v2 editor/read 25 tests 均 PASS；
  web `tsc`、`typecheck:e2e`、变更文件 ESLint PASS。未独立跑真栈 UI。

## 2. 发现与状态

| ID | 严重度 | 发现 | 状态 |
|---|---|---|---|
| F1 | **High** | `useSketchSystem.applyV2Edit` 把 canonical `design.sketchId`（`lbid_`）与 store `activeSketchId`（元素 id `0x…`）比较，真实提交恒 `design-not-v2`。工具单测 fake 绕过该 seam。 | **已修复并真栈验证**：改比 `designView.activeSketchId`，undefined fail-closed；canonical/element 分离回归测试 25 PASS；W1 隔离真栈 UI **2/2 PASS**；RPC 寻址/idMap 不变。 |
| F2 | Medium | 工具启动后切换草图不会 pin 起始 sketch/plane；旧平面坐标可能写入新草图。 | **已修复并真栈验证**：post-install pin 元素 id，提交只用 pinned id；切换即零写并退出/报错。隔离真栈 store active-sketch 切换零写检查 PASS。 |
| F3 | Medium | v2 模式只挂载 `SketchV2EntityPicker`，无右键“退出工具”入口；工具注释的 menu hand-off 不成立。 | **已实现并真栈验证**：`CanvasContextMenu` 在 v2 active tool 时前置「退出 <工具>」；真栈首项即「退出 圆锥」，点击退出且零写；不复活 v1 picker。 |
| F4 | Low/Medium | 当前实现第三次点击即提交，rho 后置编辑/退化创建与 Onshape live trace 未完全一致。 | **Owner 待决 V2-C06**；当前按批准切片实现，不宣称 1:1。 |
| F5 | Low | 工具坐标架归一化，B01 显示使用原始轴；非单位轴设计下可能出现显示/坐标不一致。 | **开放（低）**：需契约裁决轴是否必须单位；未在真栈观察到。 |
| F6 | Low | `sampleConic` 未显式校验采样点有限性；极端输入理论上可溢出为 Infinity。 | **已修**：采样点非有限即 fail-closed；shared 1844 tests PASS。 |
| F7 | Low | 提交成功/失败后未刷新 ToolAssistance，面板可能短暂显示上一阶段。 | **已修**：commit 复位时刷新 ToolAssistance。 |
| F8 | Low | 非 ribbon 直接启动工具时未设置 activeTool 标记，B01 v2 picker 可能吞点击。 | **开放**：注册/直接调用路径前处理。 |
| F9 | Info | gated 指引文案仍称草图契约只有 line/circle/arc/spline，未提 conic。 | **已修**：文案改为 v2 契约含 conic、工具默认 off/未注册；Ribbon 测试同步。 |
| F10 | Info | 工具级测试未覆盖 `onDataButtonDown` 三击状态机、重启/清理、键输入边界；W1 真栈 e2e 已补真实点击路径。 | **已补**：真栈 3 点击/取消/Esc/切换零写；单测补 Backspace/修饰键/重启；full web 3641 PASS。 |
| F11 | Info | `_cursorLocal` 未使用；无锚点右键分支语义与注释不一致。 | **已修复**：dead `_cursorLocal` 已删；v2 右键菜单已有退出工具项。 |

## 3. 结论

当前默认 off/未注册状态下没有产品可达缺陷；工具对 v2-only 管道、失败零写与
服务端身份是纪律化的。**F1 曾使真实提交恒失败，已修复并由隔离真栈 UI e2e
2/2 PASS 验证**；F2 已由真栈切换零写验证，F3 已由真栈右键退出验证；F4 语义
仍需 Owner V2-C06；F5 轴归一化仍低风险开放。**不得宣称 C13-W1 已注册、已完成、
1:1 或产品启用。**

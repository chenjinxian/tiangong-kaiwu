# C2-W04 — 草图 `Sketch.Spline`（v2 fitSpline 创建）垂直切片证据（2026-12-09）

**状态：实现完成（默认 off、单元证据）；不是 C2 完成、不是产品启用、不是 v1 退役，
不是 1:1 声明。Gate 不变（G0 NO-GO、G1 0/15、Stage 1 未启动）。本切片未运行真栈
UI e2e、冷开、undo 产品证据（按指令避开 dev server / Playwright / 隔离真栈）。**

依据：`docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` W-04 与
`docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（v2 唯一前进路线）。本切片把
Line/Rectangle/Circle/Point/Arc/Polygon（`C2-W04-LINE-V2-EVIDENCE-2026-12-09.md`、
`C2-W04-PRIMITIVES-V2-EVIDENCE-2026-12-09.md`、
`C2-W04-ARC-POLYGON-V2-EVIDENCE-2026-12-09.md`）的同一模式扩展到既有
`Sketch.Spline`（同一 toolId）：v2 设计下创建多点 **fitSpline**（open、natural），
v1 设计下保持既有 4 点边界样条路径逐字不变。

Bezier（`Sketch.Bezier`）与 gated/未实现的 `sketchSplineControlPoints` 无 v2
schema kind，保持 v1-only 并由 legacy 写门零写阻断；`Sketch.Midline` 同现状。
`Sketch.FitSpline`（K10 工具）仍**不注册**、能力仍 gated，本切片不触碰其工具类/
求解/显示逻辑。

> 历史口径更正：`C2-W04-ARC-POLYGON-V2-EVIDENCE-2026-12-09.md` 记录当时
> `Sketch.Spline` 保持 v1-only；本切片（2026-12-09 同日后继）按 Owner 路线把
> `Sketch.Spline` 的 v2 创建路径接入，该行由本文取代。相邻测试
> `sketch-arc-polygon-v2.test.ts` 中「Spline v1-only」用例已移除，改由本切片
> 新套件覆盖（不是放宽断言；旧断言的前提已不成立）。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 工具身份 | 同一 toolId `Sketch.Spline` / 同一工具类 `SketchSplineTool`；未注册新工具，未改 capability/ribbon/注册表 |
| 分派 | 单一工具内按安装时 v2 计划分派：`v2`/`blocked` → 多点 fitSpline；`v1`（v1 design / editor off·shadow/非法 / v2 mode off / 无 v2 设计视图）→ 既有 4 点 v1 路径逐字不变 |
| v2 写 | 每次结束一次 `applyV2Edit` = 一个批次；单 `createEntity` fitSpline；不调用 legacy `updateSketch` |
| 稳定性 | 默认 off（`VITE_SKETCH_V2_EDITOR` 缺省 off；`VITE_SKETCH_V2_MODE` 缺省 off）；无 capability 翻转、无新注册 |
| 事务 | 沿用既有 `applySketchEdit` 租约/事务与 `onCommitted`/刷新；未新增 undo 状态机 |
| 契约 | 未改 shared/RPC/schema/能力表；仅消费既有 `createEntity` fitSpline 几何与 A1 求值 |
| K10 工具 | `Sketch.FitSpline` 仍不注册、ribbon 无入口、能力 gated；K10 工具类/逻辑文件未修改（仅被 import 复用） |
| 后置 | Bezier / `sketchSplineControlPoints` / Midline 保持 v1-only；真栈 UI/undo/冷开证据未采集 |

---

## 2. 分派与复用决定

### 2.1 分派点

- `SketchSplineTool` 覆写 `v2CommitKind = 'spline'`（web 内部种类，不注册新工具）。
  - `SketchCreateTool.onPostInstall` 解析 `resolveSketchV2WritePlan(..., 'spline')`：
    `v2` → 使用活动 v2 设计的严格 `resolvedFrame`；`blocked` → 保留拾取帧但提交
    fail-closed；`v1` → 既有 store 平面语义逐字不变。
  - `SketchV2CommitKind` 扩展 `'spline'`；`SketchV2CommitFamily` 扩展
    `'fitSpline'`（`sketch-v2-write-logic.ts`）。
- v2 交互（安装时判定，不在草稿中途切换语义）：
  - 单击逐点；**双击**或**右键**结束并提交（双击事件本身不追加点，第一击已落点）；
  - 最少点数 = shared A1 `FIT_SPLINE_MIN_POINTS = 2`；上限 = shared
    `SKETCH_EDIT_MAX_FIT_POINTS_V2`；
  - Esc / 右键（不足 2 点）取消当前候选（零写，工具保持存活）。
  - v1 交互完全由既有基类处理：4 点（起点→终点→起点控制柄→终点控制柄）自动提交，
    未改一行 `buildShape`/`buildPreview`/`promptKeys`/双击/右键语义。

### 2.2 复用 K10（不复制第二套）

- 提交：`sketch-spline-v2-logic.ts` 的 `commitSketchSplineV2` **直接调用** K10
  `sketch-fit-spline-logic.ts` 的 `commitSketchFitSpline`——一次 `applyV2Edit`、
  单 `createEntity` fitSpline（`points`、`closed:false`、无端点导数 = natural）。
  本地校验（不足/重复/非有限/过多/closed/奇异/采样失败）与稳定失败码
  `web-sketch-fit-spline/*`、i18n 文案键全部由 K10 原样产出。
- 预览：复用 K10 `sampleFitSplinePreview`（shared A1 `buildFitSplineA1` +
  `sampleFitSplineA1`，8 samples/span）；A1 拒绝时只画拟合点引导折线，绝不画
  近似/chord 假曲线。拟合点十字标记为纯显示。
- 失败码族：共享骨架的 pre-commit 门（system/design/write-target/frame）在
  `sketch-v2-write-logic.ts` 新增 `fitSpline` 族表，使用与 K10 相同的
  `web-sketch-fit-spline/*` 码与 `fitSpline*` 文案键，避免同一工具在不同失败面
  回落至 `web-sketch-primitive-v2/*`。这是**码/文案映射**的复用，不是第二套
  批次/校验器。
- 未注册 K10 工具、未改其能力/注册/求解/显示；`Sketch.FitSpline` toolId 仍无产品入口。

### 2.3 交互差异的取舍

v1 `Sketch.Spline` 是 4 点 Bezier 控制柄语义（v2 schema 无 controlPoints/bezier
kind）；v2 fitSpline 只能是多点拟合语义。因此 v2 设计下 `Sketch.Spline` 采用与
K10 相同的多点交互（点数、双击/右键结束、A1 预览、退化提示），v1 设计下保持
4 点交互逐字不变。**不存在**把 v2 多点草稿写进 v1、或把 Bezier 静默画成
fitSpline 的路径。

---

## 3. 几何/提交语义

| 维度 | v2 批次 | 决定 |
|---|---|---|
| 实体 | 1 `createEntity`（`geometry.kind='fitSpline'`） | 单 op；一次事务、全有或全无 |
| 拟合点 | 点击顺序的全部局部 `(u,v)` → `{x,y}` | 2..N 点；不自动在 4 点截断 |
| 闭合 | `closed:false` | closed 请求不可达；K10 完整几何校验对 `closed:true` 稳定拒收（单测覆盖） |
| 端点导数 | 不产出 `startDerivative`/`endDerivative` | natural（首切片无导数 UI） |
| entityClass | v1 构造模式同口径：construction / normal | 提交时读 store 构造模式 |
| 曲面语义 | shared A1 求值/采样（open、natural/clamped） | 提交前 K10 `validateFitSplineDraft` 校验；失败零写 |
| 成功 | 清空拟合点、工具保持存活、可继续下一形状 | 与 v1 工具「提交后不退出」一致 |
| 失败 | 零写、**保留全部拟合点**可重试 | 服务端拒收/传输异常/blocked/帧不一致均不推进、不清草稿 |
| 写目标 | 安装时 pin store 活动草图元素 id | 启动后切换草图 → 零写 + 稳定错误 + 退出工具 |
| 帧一致 | 拾取帧必须与 v2 设计 `resolvedFrame` 严格一致（1e-9） | 安装后设计帧变化 → 零写、保留点 |
| v1 回退 | 安装时 `v1` → 既有 `applyUpdate` 4 点 payload | 逐字回归（单测断言 entities/constraints 字面量） |
| 设计退回 v1 | v2 安装后分派变 `v1` → 本地 fail-closed | **绝不**把 v2 多点草稿写进 legacy |

---

## 4. Bezier / SplineControlPoints / Midline

- `Sketch.Bezier`（已注册的 v1 工具）无 `v2CommitKind`：v2 设计上仍走既有 v1 提交
  分支，由 hook 的 legacy 写门 `web-sketch-v2/legacy-write-blocked` 零写阻断；
  不构造 v2 批次、不产出 fitSpline（单测覆盖）。
- `sketchSplineControlPoints`：ribbon 变体但**未实现**，capability `gated`；无工具类、
  无 v2 路径，本切片未改。
- `Sketch.Midline`：v1-only，现状不变；v2 设计上同样由 legacy 写门零写。
- `Sketch.FitSpline`（K10）：仍不注册；其工具类/求解/显示逻辑未修改。

---

## 5. 测试实际结果（2026-12-09，本工作区）

未运行 dev server / Playwright / 隔离真栈。

| 命令 | 结果 |
|---|---|
| `npx vitest run src/modules/part-studio/test/sketch-spline-v2.test.ts` | **1 file / 24 tests PASS** |
| `npx vitest run src/modules/part-studio/test/sketch-fit-spline-logic.test.ts src/modules/part-studio/test/SketchFitSplineTool.test.ts` | **2 files / 28 tests PASS**（K10 复用回归） |
| 相邻套件（arc-polygon v2、primitives v2、line v2、sketch-v2-editor、useSketchSystem.sketch-v2-editor、SketchConicTool、conic logic、v2 display、v2 pick） | **9 files / 271 tests PASS** |
| `npx vitest run`（web 全量） | **242 files / 4298 tests PASS**（基线 241/4275；新套件 +24、移除旧 Spline v1-only 用例 −1 → 净 +23） |
| `npx tsc --noEmit`（apps/web） | PASS |
| ESLint（本切片改动文件） | PASS |

新套件覆盖：

- 2 点 + 双击 / 右键：恰好一次 `applyV2Edit`、单 `createEntity` fitSpline（open、
  natural、无导数、entityClass 透传）；零 `applyUpdate`；成功后清空。
- 5 点：4 点不自动提交，双击一次提交全部拟合点（多点语义）。
- 成功后保持激活：可继续第二形状（第二个批次）。
- 预览：shared A1 采样点数 `(N-1)*8+1` + 拟合点标记（非 Bezier 假曲线）。
- 不足 2 点（双击/右键）、相邻重复、非有限、超过上限、closed 请求：fail-closed 零写
  （closed 复用 K10 完整几何校验器）。
- 服务端拒收 / 传输异常：零写且保留全部拟合点；重试成功。
- 写目标切换 / 设计身份不匹配 / 安装后设计帧变化：零写；失败码/文案键 =
  `web-sketch-fit-spline/write-target-changed` + `fitSplineWriteTargetChanged`。
- v1 design / editor off / v2 mode off：仅 `applyUpdate`，4 点 payload
  entities/constraints 字面量逐字一致。
- Bezier（v2 设计）：零 `applyV2Edit`、零 `applyUpdate`、legacy 写门 toast。
- 纯逻辑：spline 分派三态、fitSpline 族码/文案键、`commitSketchSplineV2`
  直接复用 K10 批次/失败码、A1 min=2 与阶段提示键。

---

## 6. 未做 / 未决风险

**未做（诚实登记）**：

- 真栈 UI e2e、指针/Dynamics 视觉、冷开、undo 产品证据、一次 undo 编组；本轮按
  指令不运行 dev server/Playwright/隔离真栈。
- Bezier / `sketchSplineControlPoints` / Midline 的 v2 路径（明确后置/v1-only）。
- 端点导数 UI（clamped）与闭合拟合样条（A1 不支持 closed）。
- capability 翻转 / CCB / 发布；C2 完成、v1 退役、v1/v2 全量 1:1 均未宣称。
- 未修改 `docs/README.md` 与 `V2-ONLY-EXECUTION-PLAN`（主线集成）。

**未决风险**：

1. **交互语义差异**：v2 设计下 `Sketch.Spline` 是多点 fitSpline（K10 体验），与 v1
   的 4 点控制柄交互不同；v1 路径逐字保留。真栈 pointer/双击/右键/Dynamics 行为
   未在本切片采集，需后续隔离真栈确认。
2. **失败码映射重复**：共享骨架新增的 `fitSpline` 族表使用与 K10 相同的码/文案键
   字面量（K10 模块未导出表）；两处需保持同源，若 K10 码变更需同步。批次/校验
   仍只有 K10 一套。
3. **服务端 fitSpline 创建**：单测使用产品 builder + K10 A1 校验，未在真栈验证
   后端对 open/natural 多点 fitSpline 的 v2 写入与 idMap；若拒绝，批次以服务端
   稳定码整体零写（无假实体/无半成功）。
4. **安装后环境变化**：安装时 v2、随后设计消失/退回 v1 时本地 fail-closed 并保留
   点；安装时 v1、随后出现 v2 设计时仍按 4 点 v1 交互并在提交时因帧不一致零写
   （不会写错几何）。
5. **测试计数**：全量基线来自本工作区当前分支（含未提交的前序 C2-W04 工作），
   不是发布基线；移除的 1 个旧 Spline v1-only 用例已由新套件覆盖。

---

## 7. 文件

| 文件 | 变更 |
|---|---|
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-spline-v2-logic.ts` | 新增：`Sketch.Spline` v2 接入层（`commitSketchSplineV2` 直接复用 K10 提交；阶段提示键） |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-write-logic.ts` | 扩展：`spline` 种类、`fitSpline` 失败码族/文案键（与 K10 同码） |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts` | `SketchSplineTool` 多 point v2 交互/预览/提交/失败保留点；基类 v2 计划快照、受保护锚点/帧/pin 访问、spline 批次分派 |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-spline-v2.test.ts` | 新增 24 tests |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-arc-polygon-v2.test.ts` | 移除已不成立的「Spline v1-only」用例（行为由本切片变更；Spline v2 覆盖迁入新套件） |

未改：shared/RPC/schema/能力表/注册表/`SketchFitSplineTool.ts`/`sketch-fit-spline-logic.ts`/
i18n（复用既有 `fitSpline*` 键）。

---

## 8. Gate / 结论

- **Gate 不变**：G0 NO-GO、G1 formal 0/15、Stage 1 未启动。
- **不是 C2 完成**：仅既有 `Sketch.Spline` 的 v2 多点 fitSpline 创建垂直切片
  （默认 off、单元证据）；Bezier/ControlPoint/Midline 与真栈/undo/冷开证据未做。
- **不是产品启用 / v1 退役 / 1:1**：无 capability 翻转、无新工具注册、无 CCB、
  无 release；v1 路径完整保留（C5 前不删除）。

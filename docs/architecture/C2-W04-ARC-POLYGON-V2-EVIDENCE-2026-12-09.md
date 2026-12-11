# C2-W04 — 草图弧（三变体）/ 正多边形（两变体）v2 写路径垂直切片证据（2026-12-09）

**状态：实现完成（默认 off、单元证据）；不是 C2 完成、不是产品启用、不是 v1 退役，
不是 1:1 声明。Gate 不变（G0 NO-GO、G1 0/15、Stage 1 未启动）。本切片未运行真栈
UI e2e、冷开、undo 产品证据（按指令避开另一代理占用的隔离栈与 dev server）。**

依据：`docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` W-04 与
`docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（v2 唯一前进路线）。本切片
把已完成的 Line（`C2-W04-LINE-V2-EVIDENCE-2026-12-09.md`）与 Rectangle/Circle/Point
（`C2-W04-PRIMITIVES-V2-EVIDENCE-2026-12-09.md`）同一模式扩展到：

- `Sketch.Arc3Point` / `Sketch.CenterArc` / `Sketch.TangentArc`
- `sketchInscribedPolygon` / `sketchCircumscribedPolygon`

`Sketch.Midline`、`Sketch.Spline`、`Sketch.Bezier`（含拟合/控制点路径）保持 v1-only；
`Sketch.FitSpline`、`Sketch.Conic` 等其它族不在本切片（各自既有切片/证据）。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 工具身份 | 同一 toolId / 同一工具类；未注册新工具，未改能力表/ribbon |
| 分派 | 单一工具内按 active design 分派；v1 design / editor off·shadow/非法 / v2 mode off / 无 v2 设计 → 既有 v1 提交逐字不变 |
| v2 写 | 每形状一次 `applyV2Edit` = 一个批次；不调用 legacy `updateSketch` |
| 稳定性 | 默认 off（`VITE_SKETCH_V2_EDITOR` 缺省 off；`VITE_SKETCH_V2_MODE` 缺省 off）；无 capability 翻转 |
| 事务 | 沿用既有 `applySketchEdit` 租约/事务与 `onCommitted`/刷新；未新增 undo 状态机 |
| 契约 | 未改 shared RPC/schema/其它工具；仅复用 v1.90 `vertexAttachments` + `createConstraint` |
| 后置 | Spline/Bezier/ControlPoint/Midline 保持 v1-only；v2 设计上由 v1 写门零写阻断，不构造 v2 批次 |

---

## 2. 写路径与共享骨架

### 2.1 分派点

- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`
  - `SketchV2CommitKind` 扩展：`'arc3Point' | 'centerArc' | 'tangentArc' |
    'polygonInscribed' | 'polygonCircumscribed'`（web 内部种类，不注册新工具）。
  - `SketchArc3PointTool` / `SketchCenterArcTool` 覆写 `v2CommitKind`；
    `SketchPolygonTool` 子类覆写 `v2CommitKind`，基类以 `v2PolygonSideCount()`
    提供当前键盘输入边数。
  - `commitAnchors()` 顶部仍只经 `_tryCommitShapeV2(points)`（共享骨架
    `attemptSketchV2ShapeCommit`）；`v1` 分派则进入既有正文逐字不变。
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchTangentArcTool.ts`
  - 独立 `PrimitiveTool`（同一 toolId）：首击从活动 v2 设计的 **line 持久顶点**
    解析锚点；次击经同一共享骨架提交。
- 新共享逻辑：
  - `tools/sketch/sketch-arc-polygon-v2-logic.ts`：弧/多边形的批次构造与本地
    fail-closed（一个模块覆盖三弧变体 + 两多边形变体，不复制三份）。
  - `tools/sketch/sketch-v2-write-logic.ts`：新增 `primitive` 族、新工具种类、
    `constraint-unsupported` 稳定原因、`sketchV2PlanUnavailableFailure()` 公共
    守卫；line 既有码/文案键逐字不变。
- 判定顺序（全部形状一致）：分派门 → 写目标 pin（启动后切换草图 → 零写 + 退出）→
  blocked（活动身份/设计身份/平面非法）→ 拾取帧与设计帧严格一致 → 一次批次。

### 2.2 批次语义

- 每形状一次 `applyV2Edit`；稳定 entity/vertex ID 只来自服务端。
- 本地失败（非有限点、三点共线/重合、零半径、扫角≈0、边数越界、相切锚点失效）
  在派发前拒绝（零 `applyV2Edit`）。
- 服务端/网络失败：不推进锚点/本地状态；重试可再次提交。
- v1 legacy 数字 `_nextId` 不参与 v2 路径，也不因 v2 提交前进。
- `draftKey` 由模块级单调序列生成，跨提交不复用（避免 idMap 冲突）。

---

## 3. 形状对等表（v1 payload ↔ v2 批次）

### 3.1 三点弧（`Sketch.Arc3Point`）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 实体 | 1 arc（center/radius/startAngle/sweepAngle，弧度制） | 1 `createEntity(arc)`（center/radius/startAngle/endAngle） | 对等；契约 arc 几何以 `endAngle` 表达，批次取 `endAngle = startAngle + sweepAngle` **逐字保留有符号扫角** |
| 几何 | `Arc3d.createCircularStartMiddleEnd(start, onArc, end)`；局部 +z 法线手性决定扫向 | 同一算法（任两点重合/共线 → undefined） | 逐字对等（测试与 v1 `buildShape` 比对 center/radius/startAngle/endAngle） |
| 顶点 | arc 结构角色隐式；无显式圆心点 | 服务端分配 start/end/center | 对等（测试模拟器语义；见 §6 风险） |
| 约束 | `[]` | 不创建约束 | 逐项对等 |
| 批次 | 单次 `updateSketch` | 1 op（1 createEntity） | 一次事务、全有或全无 |

### 3.2 圆心弧（`Sketch.CenterArc`）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 实体 | 1 arc（center/radius/startAngle/sweepAngle） | 1 `createEntity(arc)` | 对等 |
| 几何 | radius=`|start−center|`；startAngle=atan2(start−center)；sweep 归一到 (−π,π]，`|sweep|<1e-9` 判退 | 同一公式；`endAngle=startAngle+sweep` | 逐字对等（测试与 v1 `buildShape` 比对） |
| 约束 | `[]` | 不创建约束 | 逐项对等 |
| 批次 | 单次 `updateSketch` | 1 createEntity | 一次事务 |

### 3.3 相切弧（`Sketch.TangentArc`）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 锚点 | 首击命中**草图直线端点**（v1 数字实体 id + part） | 首击命中活动 v2 设计的 **line 持久顶点**（owner/shared role 精确、nominal 有限）；拾取容差与 v1 `PICK_TOL` 一致（3.0） | 对等（身份化）；不按坐标猜顶点 |
| 实体 | 1 arc；几何 `_buildArc`（圆心在切点法线上、r 由 |E−C|=r 反解） | 同一 `_buildArc` 公式；单 `createEntity(arc)` | 逐字对等（测试比对已知切点/切向/终点几何） |
| 起点重合 | `coincident(arc.start, line.part)` | `vertexAttachments:[{role:'start', target:{kind:'vertex', entityId, vertexId, role}}]` | **结构化等价**：共享顶点身份替换冗余 coincident |
| 切向 | `tangent(arc, line)`（refs=[arc.id, lineId]） | `createConstraint(tangent, [draftEntity arc, entity line])` | 逐项对等 |
| 无前段 | 未命中 line 端点 → `startOnEndpoint` toast、零写 | 同 v1：未解析到 line 持久顶点 → 同一 toast、零写 | 对等 |
| 锚点失效 | （v1 提交时按数字 id 读当前草图；无链状态） | 提交时按持久身份重解析；line/vertex/role 失效 → 稳定 `web-sketch-primitive-v2/chain-mismatch` + `tangentArcV2AnchorChanged` 文案，零写 | 强于 v1（身份校验）；不静默画错 |
| 退化 | `_buildArc` 判退（终点落切线/零弦/零切向） | 同一判据 + v1 tangent degenerate 文案 | 逐字对等 |
| 批次 | 单次 `updateSketch` | 2 ops（1 createEntity + 1 createConstraint） | 一次事务 |

**Tangent 约束决定**：shared manual catalog 的 `tangent` 行为 2..2 / G1；
v1 相切弧已把同一 `tangent` kind 提交给现有求解器，因此 v2 映射为
`createConstraint(tangent)`。代码以 `isTangentArcV2ConstraintSupported()` 对
catalog 行做本地守卫（未来契约收窄 → `constraint-unsupported` 稳定 fail-closed）；
若后端 v2 写入切片拒绝该约束，批次以服务端稳定码整体零写（不产生半成功/不静默
丢切向）。本切片未在真栈验证该约束的 v2 solver 等价性（见 §6）。

### 3.4 正多边形（内切 `polygonInscribed` / 外切 `polygonCircumscribed`）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 实体 | 1 construction 构造圆 + N 条内联端点 line | 1 `createEntity(circle, construction)` + N `createEntity(line)` | 对等（构造圆恒 construction，与构造模式无关） |
| 顶点闭合 | N 条相邻 `coincident(line.end, next.start)` | N 个共享角顶点（line k start←line k−1 end；末边 end←首边 start） | **结构化等价**：去掉 N 条冗余 coincident，闭环由同一 `SketchVertexId` 保证 |
| 等边 | N−1 条 `equal(line0, lineK)` | N−1 `createConstraint(equal, [line0, lineK])` | 逐项对等 |
| 外角 | N 条 `angle(lineK, lineK+1, value=2π/N rad)` | N `createConstraint(dimension, subfamily=angle, branch=directed, nominal=2π/N rad)` | 语义映射（v1 `angle` 是角度约束；v2 契约对应 angle 维度）；solver 等价性未真栈验证（见 §6） |
| 几何 | `regularPolygonVertices`（内切顶点半径=r/cos(π/N)、偏 π/N；外切顶点半径=r；3..50） | 同一函数/同一参数 | 逐字对等（测试与 v1 `buildShape` 比对构造圆与全部 line 端点） |
| 构造模式 | 线随构造模式 construction；构造圆恒 construction | 同口径（线 entityClass 随模式；圆恒 construction） | 逐项对等 |
| 边数 | 3..50，默认 6 | 同（工具键盘输入；提交前本地再校验整数/范围） | 对等 |
| 批次 | 单次 `updateSketch` | 3N ops（N=50 → 150 ≤ 1000 上限） | 一次事务、全有或全无 |

---

## 4. 连续/失败/写目标语义

- 写目标 pin（onPostInstall 记录 store 活动草图元素 id）：启动后切换 → 零写 + 稳定
  错误 + 退出工具。
- 拾取帧必须与 v2 设计 `resolvedFrame` 严格一致（origin/x/y/normal，1e-9）：
  安装时设计未加载/随后加载了不同平面 → 零写，不把旧帧坐标写入 v2 设计。
- 本地失败：锚点回退到本形状起始点（弧=首锚点；多边形=圆心），重试可直接再落点。
- 服务端拒收/传输异常：零本地推进、无假实体；错误原文/稳定码原样透出。
- 相切弧：失败保留持久锚点，重试仍附着同一 line 顶点；成功清锚、回到起点拾取。
  首击锚点不跨工具会话复用（onCleanup 清空）。
- 成功：弧/多边形回到空锚点开始下一形状（工具保持存活）。

---

## 5. 测试实际结果（2026-12-09，本工作区）

未运行 dev server / Playwright / 隔离真栈。

| 命令 | 结果 |
|---|---|
| `npx vitest run src/modules/part-studio/test/sketch-arc-polygon-v2.test.ts` | **1 file / 44 tests PASS** |
| 相邻套件（line v2、primitives v2、SketchCreateTool、tangent-arc-readout、sketch-v2-editor、useSketchSystem.sketch-v2-editor、SketchConicTool、sketch-conic-logic） | **8 files / 264 tests PASS** |
| `npx vitest run`（web 全量） | **225 files / 3887 tests PASS**（基线 224/3843 + 新套件 1/44） |
| `npx tsc --noEmit`（apps/web） | PASS |
| ESLint（本切片改动文件） | PASS |

新套件覆盖：

- 三点弧/圆心弧：v2 操作数/类型/几何与 v1 `buildShape` 逐字比对（含
  `endAngle=startAngle+sweepAngle`）、构造模式、共线/重合/零半径/扫角≈0/
  非有限点零写；v1 design payload 逐字不变。
- 相切弧：首击 line 起点/终点的持久顶点附着（role 精确）、tangent 约束
  （draftEntity arc + entity line）、共享顶点两 owner、固定几何采样；
  空设计/远离端点不构造批次；外部删除 line 后锚点失效零写；终点落切线退化
  零写；服务端拒收零写并可重试；构造模式；v1 design payload（arc +
  coincident + tangent 数字 id）逐字不变；写目标切换退出工具；
  tangent 契约行缺失/形状不符（binding 上限错误、缺 G1）→
  `constraint-unsupported` 稳定 fail-closed（零写）。
- 多边形：内切默认 6 边（18 ops：1 圆 + 6 line + 5 equal + 6 angle）与
  外切 5 边（15 ops）的 op 数/几何/约束逐项断言；6 个共享角顶点闭环、
  每角两 owner；3/50 边边界（9 / 150 ops）；构造模式；零构造半径退化；
  v1 design payload（entities/constraints）与 v1 `buildShape` 逐字一致。
- 直接提交守卫：边数 2/51、相切弧非有限终点、无 v2 设计（design-not-active）
  均稳定失败且零派发。
- 失败封闭：服务端拒收/传输异常/写目标切换/设计身份不匹配/安装后帧不一致
  均零写；editor off/shadow 仅 `applyUpdate`。
- Spline/Bezier/Midline：v2 设计上不构造 v2 批次，v1 写门
  `web-sketch-v2/legacy-write-blocked` 零写。
- 纯分派矩阵：新种类 v1/blocked/v2 三态与 primitive 稳定码。

---

## 6. 未做 / 未决风险

**未做（诚实登记）**：

- 真栈 UI e2e、冷开、undo 产品证据、一次 undo 编组；本轮按指令不运行真栈。
- Spline/Bezier/ControlPoint/Midline（v1-only）；FitSpline/Conic 等其它族。
- 通用坐标自动焊接推断（点/线既有切片同一已知偏差，本切片未扩展）。
- capability 翻转 / CCB / 发布；C2 完成、v1 退役、v1/v2 全量 1:1 均未宣称。
- 未修改 `docs/README.md` 与 `V2-ONLY-EXECUTION-PLAN`（主线集成）。

**未决风险**：

1. **arc `endAngle` 的求解语义**：v2 契约只存 `startAngle`/`endAngle`（要求不相等）。
   本切片以 `startAngle + 有符号 sweepAngle` 保留 v1 方向与扫角；若后端对
   跨 ±2π 的 `endAngle` 归一/取弧方向有不同解释，需真栈确认。批次仍以契约
   严格解析通过，写错几何不会发生（本地几何与 v1 同算法）。
2. **多边形 angle 维度等价性**：v1 `angle(value=2π/N, refs=[lineK,lineK+1])`
   映射为 v2 `dimension(subfamily=angle, branch=directed, 2π/N rad)`。shared
   契约接受该形状，但求解器对 directed 分支的等价性未在本切片真栈验证；
   假如后端拒绝，批次整体稳定码零写（不产生半成功），不会静默丢约束。
3. **相切弧 tangent 的 v2 solver 支持**：shared catalog 有 tangent（2..2/G1）
   且 v1 已向现有求解器提交同一 kind；本切片以 catalog 守卫 + 服务端拒绝
   零写兜底。v2 写入切片的 tangent 映射未采集真栈证据。
4. **服务端顶点/共享语义**：三点弧/圆心弧的 start/end/center 顶点与相切弧
   start 共享顶点由服务端分配/复用；单测模拟器按“同批 draftVertex / 稳定
   vertex attachment”语义处理。若真实服务端对 arc 顶点角色或共享 owner 的
   处理不同，批次会以稳定码零写拒绝（无假实体）。另：相切弧首击后若 line 被
   外部编辑，预览仍用首击 nominal，提交按持久身份取**当前**设计 nominal/切向
   重算（预览/提交可能短暂不同；不写错几何、不按旧坐标猜身份）。
5. **每形状一事务**：弧/多边形整批全有或全无；撤销单位沿用现有事务
   （未做产品 undo 证据）。连续相切弧 N 条 = N 个事务（与 v1 逐条提交一致）。
6. **多边形 op 规模**：N=50 → 150 ops（含 50 条 angle 维度），在
   `SKETCH_EDIT_MAX_OPS_V2=1000` 内；后端是否有更低的限制未在真栈验证，
   若拒绝则稳定码零写。

---

## 7. 文件

| 文件 | 变更 |
|---|---|
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-arc-polygon-v2-logic.ts` | 新增：三点弧/圆心弧/相切弧/多边形 v2 批次构造、锚点解析/重校验、本地 fail-closed |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-write-logic.ts` | 扩展：新工具种类、`primitive` 族、`constraint-unsupported`、公共可用性守卫（line 既有码不变） |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts` | 三点弧/圆心弧/两多边形接 `v2CommitKind`；多边形边数钩子；批次分派 |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchTangentArcTool.ts` | 相切弧 v2：line 持久顶点锚点、共享顶点附着 + tangent 约束、失败重试/写目标 pin |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-arc-polygon-v2.test.ts` | 新增 44 tests |
| `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json` | `lineV2ConstraintUnsupported`、`tangentArcV2ConstraintUnsupported`、`tangentArcV2AnchorChanged` 稳定文案键 |

---

## 8. Gate / 结论

- **Gate 不变**：G0 NO-GO、G1 formal 0/15、Stage 1 未启动。
- **不是 C2 完成**：仅 Arc3Point/CenterArc/TangentArc 与内切/外切多边形的 v2
  写路径垂直切片（默认 off、单元证据）；Spline/Bezier/ControlPoint/Midline 与
  通用自动焊接推断明确后置；真栈/undo/冷开证据未采集。
- **不是产品启用 / v1 退役 / 1:1**：无 capability 翻转、无 CCB、无 release；
  v1 路径完整保留（C5 前不删除）。

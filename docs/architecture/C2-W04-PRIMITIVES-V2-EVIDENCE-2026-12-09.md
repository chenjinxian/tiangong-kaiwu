# C2-W04 — Sketch 图元 v2 写路径垂直切片证据（Rectangle / Circle / Point，2026-12-09）

**状态：实现完成（默认 off、单元证据）；不是 C2 完成、不是产品启用、不是 v1 退役，
不是 1:1 声明。Gate 不变（G0 NO-GO、G1 0/15、Stage 1 未启动）。本切片未运行真栈
UI e2e、冷开、undo 产品证据（按指令避开真栈/Playwright）。**

依据：`SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` W-04 与
`V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（v2 唯一前进路线）。本切片把已完成的
`Sketch.Line` v2 垂直切片（`C2-W04-LINE-V2-EVIDENCE-2026-12-09.md`）同一模式扩展到：

- `Sketch.Rectangle` / `Sketch.CenterRectangle` / `Sketch.AlignedRectangle`
- `Sketch.CenterCircle` / `Sketch.PerimeterCircle`
- `Sketch.Point`

`Sketch.Midline` 仍后置（依赖 mirror relation），保持 v1-only。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 工具身份 | 同一 toolId / 同一工具类；未注册新工具，未改能力表/ribbon |
| 分派 | 单一工具内按 active design 分派；v1 design / editor off·shadow/非法 / v2 mode off / 无 v2 设计 → 既有 v1 `applyUpdate` 逐字不变 |
| v2 写 | 每形状一次 `applyV2Edit` = 一个批次；不调用 legacy `updateSketch` |
| 稳定性 | 默认 off（`VITE_SKETCH_V2_EDITOR` 缺省 off；`VITE_SKETCH_V2_MODE` 缺省 off）；无 capability 翻转 |
| 事务 | 沿用既有 `applySketchEdit` 租约/事务与 `onCommitted`/刷新；未新增 undo 状态机 |
| 契约 | 未改 shared RPC/schema/其它工具；矩形共享顶点复用既有 v1.90 `vertexAttachments` + `createConstraint` |
| Midline | 保持 v1-only（v2 设计上由 v1 写门/无 legacy base 零写阻断） |

---

## 2. 写路径与共享骨架

### 2.1 分派点

- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`
  - `v2CommitKind` 由 line 专用泛化为精确工具种类：
    `'line' | 'rectangle' | 'centerRectangle' | 'alignedRectangle' | 'circle' | 'perimeterCircle' | 'point'`。
  - `commitAnchors()` 顶部：`v2CommitKind !== undefined → _tryCommitShapeV2(points)`；
    返回 `handled` 则不再进入 v1 正文。
  - `SketchPointTool.ts`（独立 `PrimitiveTool`，同一 toolId/类）接入同一共享骨架。
- 新共享逻辑：
  - `tools/sketch/sketch-v2-write-logic.ts`：分派门、写目标 pin、帧一致性、稳定失败、
    错误通知、`attemptSketchV2ShapeCommit()` 编排。
  - `tools/sketch/sketch-line-v2-logic.ts`：保留 line 链式共享端点语义；分派/失败委托
    共享骨架，导出 API、稳定码（`web-sketch-line-v2/*`）与文案键逐字不变。
  - `tools/sketch/sketch-primitive-v2-logic.ts`：矩形/圆/点批次构造与本地退化校验。
  - 图元失败码：`web-sketch-primitive-v2/{system-unavailable,design-not-active,
    write-target-changed,invalid-frame,invalid-point,degenerate}`。
- 判定顺序（全部形状一致）：分派门 → 写目标 pin（启动后切换草图 → 零写 + 退出）→
  blocked（活动身份/设计身份/平面非法）→ 拾取帧与设计帧严格一致 → 一次批次。

### 2.2 批次语义

- 每形状一次 `applyV2Edit`；稳定 entity/vertex ID 只来自服务端。
- 本地失败（非有限点、零宽/零高、零半径、三点共线/重合）在派发前拒绝（零 `applyV2Edit`）。
- 服务端/网络失败：不推进锚点/本地状态；重试可再次提交。
- 本地 legacy 数字 `_nextId` 不参与 v2 路径，也不因 v2 提交前进。
- `draftKey` 由模块级单调序列生成，跨提交不复用（避免 idMap 冲突）。

---

## 3. 形状对等表（v1 payload ↔ v2 批次）

记号：`AB/BC/CD/DA` 为矩形四条边（A→B→C→D→A）。v1 的角点 coincident 在 v2 中由
**共享顶点身份**表达（见 §4）；其余约束逐项保留。

### 3.1 矩形（轴对齐：Rectangle / CenterRectangle）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 实体 | 4 line（AB/BC/CD/DA，内联端点）+ 1 可见中心 point | 4 line + 1 center point；**中心 point 的顶点身份同 v1 不构成独立约束目标** | 对等（中心点保留） |
| 角点闭合 | 4 × `coincident(line.end, next.start)` | 4 个共享角顶点：BC.start←AB.end、CD.start←BC.end、DA.start←CD.end、DA.end←AB.start | **结构化等价**：去掉 4 条冗余 coincident，闭环由同一 `SketchVertexId` 保证 |
| 平行 | 2 × `parallel(AB,CD)`、`parallel(BC,DA)` | 2 × `createConstraint(parallel, draftEntity AB/CD、BC/DA)` | 逐项对等 |
| 垂直 | 1 × `perpendicular(AB,BC)` | 1 × `createConstraint(perpendicular, AB/BC)` | 逐项对等 |
| 水平 | 1 × `horizontal(AB)` | 1 × `createConstraint(horizontal, AB)` | 逐项对等 |
| 中点 | 2 × `midpoint(center, 对角线 a–c / b–d 端点)` | 2 × `createConstraint(midpoint, draftEntity center + draftVertex 对角线端点)` | 逐项对等 |
| 几何 | 对角两点 → 轴对齐四角；中心=(a+c)/2 | 同一公式；CenterRectangle 先按中心反射出对角点 | 逐字对等（测试比对 v1 buildShape） |
| 批次 | 单次 `updateSketch` | 11 ops：5 createEntity + 6 createConstraint | 一次事务、全有或全无 |

### 3.2 矩形（对齐：AlignedRectangle）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 实体 | 4 line（A/B 定边、C 的有向高度；无中心点） | 4 line + 4 共享角顶点 | 对等 |
| 角点闭合 | 4 × coincident | 4 个共享角顶点（同上附着序） | 结构化等价 |
| 约束 | 2 parallel + 1 perpendicular | 2 parallel + 1 perpendicular | 逐项对等；v1 无 horizontal → v2 不加 |
| 几何 | `n=(-dy,dx)/len`；`height=(C-A)·n`；D=A+n·height、E=B+n·height | 同一公式（含符号/旋转） | 逐字对等（测试比对 v1 buildShape） |
| 批次 | 单次 `updateSketch` | 7 ops：4 createEntity + 3 createConstraint | 一次事务、全有或全无 |

### 3.3 圆（CenterCircle / PerimeterCircle）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 实体 | CenterCircle：1 circle（内联 center，radius=拖距）；PerimeterCircle：三点定圆 1 circle（不生成圆心点） | 1 `createEntity(circle)`；center 顶点由服务端分配；radius 由 geometry 提供 | 对等 |
| 约束 | 两变体均为 `[]` | 不创建约束（不凭空加） | 逐项对等 |
| 几何 | PerimeterCircle 用 `Arc3d.createCircularStartMiddleEnd`；共线/重合 → 拒收 | 同一算法（含重合/共线判退）；零半径判退 | 逐字对等（测试 closeTo 比对） |
| 批次 | 单次 `updateSketch` | 1 createEntity | 一次事务 |

### 3.4 点（Sketch.Point）

| 维度 | v1 payload | v2 批次 | 决定 |
|---|---|---|---|
| 实体 | 1 point（x/y）；构造模式不作用于 point | 1 `createEntity(point, position)`；`entityClass` 固定 normal（与 v1 Point 工具一致） | 对等 |
| 约束 | v1 走通用坐标自动焊接推断（Snap 吸附近似） | **未复现通用自动焊接**（与 line 切片同一已知偏差，后续切片） | 本切片不宣称点 v2 与 v1 1:1；见 §7 风险 |
| 批次 | 单次 `updateSketch` | 1 createEntity | 一次事务 |

### 3.5 构造模式（v1.23/ADR-0004）

- 矩形：4 条 line 带 `entityClass:'construction'`；中心 point 保持 `normal`
  （与 v1 `withConstructionMode` 排除 point 同口径）。
- 圆：circle 带 `entityClass:'construction'`。
- 点：固定 `normal`（v1 Point 工具不读构造模式）。

---

## 4. 矩形共享顶点（等价性说明）

- 第一边 AB：两个顶点由服务端新建（A=start、B=end）。
- BC.start 附着 AB.end；CD.start 附着 BC.end；DA.start 附着 CD.end；
  DA.end 附着 AB.start（`vertexAttachments` → 同批更早 `draftVertex`，role 精确）。
- 结果：4 line、4 个角顶点；每个角顶点 2 个 owner（lineage + shared co-owner）；
  四边 `vertexIds` 首尾同一持久 ID，闭环由身份而非坐标保证。
- v1 的 4 条角 coincident 是**冗余闭合行**；v2 用共享顶点表达同一闭环。因此 v1 的
  `coincident×4 + 其余 6/3 条` 在 v2 中为 `共享顶点 + 其余 6/3 条`，不新增/遗漏
  其它约束。
- 中心 point 是 v1 的可见实体（2 条 midpoint 约束的第一绑定）；v2 保留该实体，
  顶点由服务端按 point 实体语义分配（本切片不依赖其顶点身份；midpoint 绑定
  `draftEntity`）。

---

## 5. 连续/失败/写目标语义

- 写目标 pin（onPostInstall 记录 store 活动草图元素 id）：启动后切换 → 零写 + 稳定
  错误 + 退出工具。
- 拾取帧必须与 v2 设计 `resolvedFrame` 严格一致（origin/x/y/normal，1e-9）：
  安装时设计未加载/随后加载了不同平面 → 零写，不把旧帧坐标写入 v2 设计。
- 本地失败：锚点回退到本形状起始点（矩形/圆），重试可直接再落点；点工具无锚点，
  失败零写后保持存活。
- 服务端拒收/传输异常：零本地推进、无假实体；错误原文/稳定码原样透出。
- 成功：矩形/圆/点回到空锚点开始下一形状（工具保持存活）。

---

## 6. 测试实际结果（2026-12-09，本工作区）

未运行 dev server / Playwright / 隔离真栈。

| 命令 | 结果 |
|---|---|
| `npx vitest run src/modules/part-studio/test/sketch-primitives-v2.test.ts` | **1 file / 36 tests PASS** |
| 相邻套件（line v2、SketchCreateTool、sketch-v2-editor、useSketchSystem.sketch-v2-editor、SketchConicTool、sketch-conic-logic）+ 新套件 | **7 files / 235 tests PASS** |
| `npx vitest run`（web 全量） | **224 files / 3822 tests PASS**（基线 223/3786 + 新套件 1/36） |
| `tsc --noEmit`（apps/web） | PASS |
| ESLint（本切片改动文件） | PASS |

新套件覆盖：

- 每形状 v2 操作数/类型/几何/顶点附着/约束逐项断言，并与 v1 `buildShape`
  的实体几何逐字比对（中心/对齐矩形、两种圆）；
- 矩形四角共享顶点：4 line、4 corner vertex、无重复 ID、闭环、每角两 owner；
- v1 payload 逐字固定：矩形 5 实体 + 10 约束、对齐矩形 4 实体 + 7 约束、
  中心圆/周边圆/点实体与空约束；
- v1 design / editor off·shadow：仅 `applyUpdate`，零 v2 批次；
- 失败封闭：零面积/零高/零半径/共线/非有限、服务端拒收、传输异常、
  写目标切换、设计身份不匹配、安装后帧不一致、非法 `resolvedFrame`；
- 构造模式 `entityClass`（矩形线=construction、中心 point=normal、圆=construction）；
- 分派矩阵（system 未注册/editor off·shadow/mode off/无设计 → v1；身份不匹配 → blocked）。

---

## 7. 文件

| 文件 | 变更 |
|---|---|
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-write-logic.ts` | 新增共享骨架：分派门/失败元数据/帧一致/`attemptSketchV2ShapeCommit` |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-line-v2-logic.ts` | 委托共享骨架；导出/稳定码/文案键/行为不变 |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-primitive-v2-logic.ts` | 新增矩形/圆/点批次构造与本地 fail-closed |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts` | `v2CommitKind` 泛化；line/rectangle/circle 统一提交编排；Midline 仍 v1-only |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchPointTool.ts` | 同一共享骨架接入 `Sketch.Point`（同一 toolId/类） |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-primitives-v2.test.ts` | 新增 36 tests |
| `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json` | primitive v2 稳定错误文案键 |

---

## 8. 未做 / 未决风险

**未做（诚实登记）**：

- 真栈 UI e2e、冷开、undo 产品证据、一次 undo 编组；本轮按指令不运行真栈。
- Midline（v1-only）；多边形/弧/样条/贝塞尔/相切圆弧等其余创建工具。
- 通用坐标自动焊接推断（点 v2 未复现，与 line 切片同一已知偏差）。
- capability 翻转 / CCB / 发布；C2 完成、v1 退役、v1/v2 全量 1:1 均未宣称。
- 未修改 `docs/README.md` 与 `V2-ONLY-EXECUTION-PLAN`（主线集成）。

**未决风险**：

1. **服务端 draftVertex 约束解析**：`midpoint` 的角点绑定使用同批 `draftVertex`
   （shared parser 接受，单测模拟服务端解析）；若真实服务端对 draft 约束绑定/共享
   顶点矩形的实现不同，批次会以稳定码零写拒绝（不产生半成功/假实体），但本切片
   未采集真栈证据。
2. **点实体顶点语义**：本切片不依赖 point 实体是否分配顶点（midpoint 绑定
   `draftEntity`）；证据模拟器按“point 无顶点”处理，真实后端可能分配 `point` 顶点，
   不影响提交 payload 对等，但影响设计读面计数假设。
3. **服务端 idMap 键约定**：与 line 相同，依赖 create op draftKey → entity stableId；
   缺失时矩形/圆批次不被工具消费（无链），不会写错几何。
4. **求解器语义**：矩形共享顶点 + parallel/perpendicular/horizontal/midpoint 的
   solver 等价性未在本切片真栈验证；v1 的 4 条 coincident 删除依赖“共享顶点即
   重合”的契约语义（shared 文档明示 `coincident coordinates never close a loop`，
   闭环必须同一持久 vertex ID）。
5. **每形状一事务**：矩形整批全有或全无；撤销单位沿用现有事务（未做产品 undo 证据）。

---

## 9. Gate / 结论

- **Gate 不变**：G0 NO-GO、G1 formal 0/15、Stage 1 未启动。
- **不是 C2 完成**：仅 Line + Rectangle（三变体）/ Circle（两变体）/ Point 的 v2 写
  路径垂直切片（默认 off、单元证据）；Midline 与通用自动焊接推断明确后置；
  真栈/undo/冷开证据未采集。
- **不是产品启用 / v1 退役 / 1:1**：无 capability 翻转、无 CCB、无 release；
  v1 路径完整保留（C5 前不删除）。

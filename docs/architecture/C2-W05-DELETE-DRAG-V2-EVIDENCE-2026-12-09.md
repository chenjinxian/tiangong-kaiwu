# C2-W05 证据：草图 v2 Delete 与顶点拖拽写路径（2026-12-09）

> 状态：**Default-off implementation + unit/mock evidence；不是产品启用、不是
> 真栈 UI/undo/冷开证据、不是 C2/C13/1:1 完成、无 CCB 签字、无发布。**
> v1 Delete/拖拽路径逐字不变；新路径只在 active v2 design +
> `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` 时可达。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。**

---

## 1. 实现范围

### 1.1 文件

Public（本仓）：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-delete-drag.ts`（新增纯逻辑）
- `luban-cad/apps/web/src/modules/part-studio/components/SketchV2EntityPicker.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
- `luban-cad/apps/web/src/common/i18n/locales/en/part-studio.json`
- `luban-cad/apps/web/src/common/i18n/locales/zh-CN/part-studio.json`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-delete-drag.test.ts`（新增）
- `luban-cad/apps/web/src/modules/part-studio/test/SketchV2EntityPicker.test.tsx`
- `luban-cad/apps/web/src/modules/part-studio/test/PartStudioCanvas.v2-delete-drag.test.tsx`（新增）
- 本证据文档

未修改：shared/RPC/契约、能力账本/registry、创建/约束/尺寸工具、C3/C4/W-03/
W-16 文件、`docs/README.md`、V2 执行计划、v1 草图画布/删除/拖拽实现。

> 工作树在开工前已含其它并行切片的未提交改动（例如 Canvas 的 v2 output UI
> 片段、locale 的其它 v2 键）。上表列的是本切片实际编辑的文件；本切片自身的
> locale 增量仅为 `partStudio.sketch.deleteV2.*` 与
> `partStudio.sketch.dragV2.*`。

### 1.2 分派门

`resolveSketchV2DeleteDragGate`：

| 条件 | 结果 |
|---|---|
| editor ≠ enforce / `VITE_SKETCH_V2_MODE=off` / 无 v2 设计视图 | `legacy`（不下传 edit；v1/只读行为不变） |
| 活动草图缺失或与设计视图 `activeSketchId` 不一致 | `blocked`（零写稳定拒绝） |
| editor=enforce + v2 mode=shadow/enforce + 设计 pin 一致 | `v2` |

编辑入口只在 `v2` + `canEdit` 时下传 `SketchV2EntityPicker.edit`；否则拾取层
保持 B01 的 hover/click 行为。

## 2. Delete 语义（一次 applyV2Edit 批次）

对 `store.canvas.selection` 中的稳定 v2 身份（`sketchV2Entity` /
`sketchV2Vertex` / `sketchV2Constraint`）：

1. **constraint/dimension**（`sketchV2Constraint`）→ `deleteConstraint`。
2. **entity**（`sketchV2Entity`）→ 先显式 `deleteConstraint` 所有绑定到该 entity
   的约束/尺寸（`ref.kind=entity` 或 `ref.kind=vertex` 且 `ref.entityId` 等于
   该 entity），再 `deleteEntity`。这是 UI 级联语义：不把悬空绑定留给后端
   `sketch/entity-in-use`，也不静默留下悬空引用。
   - shared vertex 的绑定若通过**未删除**的 co-owner 命名，则保留（顶点仍由
     存活 owner 拥有）；只级联删除直接命名被删 entity 的绑定。
3. **vertex**（`sketchV2Vertex`）→ 删除其选择条目携带的 owner entity（v2 无
   `deleteVertex` op；与 Onshape「Delete 端点即删除图元」口径一致）。
4. **lineage root 删除**：待删 entity 是任一 shared vertex 的
   `ownerEntityId`（且 `sharedOwners` 非空）→ 本地零写 fail-closed：
   `web-sketch-v2-edit/lineage-root-delete-requires-transfer`
   （reason `lineageRootDeleteRequiresTransfer`），本地化提示要求先转移归属；
   本切片不提供隐式 transfer、不改 `ownerEntityId`。
5. **多选/顺序**：一个批次 = 全部 `deleteConstraint`（设计定义序去重）+
   全部 `deleteEntity`（设计定义序去重）；失败整批零写（后端批次语义）；
   成功清空全部 v2 选择条目，`applyV2Edit` 负责刷新 design/display；
   一次批次 = 后端一个 EditTxn（一次 undo，本切片未做真栈 undo 验证）。
6. 绝不回退 v1 `applyUpdate`/`updateSketch`；写目标/身份由 gate + shared 严格
   解析器 + 后端 base pin 复核。

## 3. 顶点拖拽语义

### 3.1 role → geometry 映射（保留其余字段）

| entity kind | role | 拖拽后几何 |
|---|---|---|
| point | `point` | `position = target` |
| line | `start` / `end` | 对应端点 = target；另一端不动 |
| circle | `center` | `center = target`；radius 不动 |
| arc | `center` | `center = target`；radius/角度不动（start/end 随之平移） |
| arc | `start` / `end` | 只改对应角度（`atan2(target-center)`）；center/radius/另一端角度保持。端点沿圆周滑动（投影），不伪造 radius 变化；目标在圆心/零扫角 → fail-closed |
| conic | `start` / `end` / `{controlPoint:0}` | 对应字段 = target；rho/其余点不动 |
| fitSpline | `{fitPoint:n}` | `points[n] = target`；其余点/closed/端导不动 |

其他 kind/role、外部引用（`externalRefId`）、非有限目标 → 稳定 fail-closed。
`deleteEntity` 与拖拽都只接受 `lbid_` 稳定身份；不接受 v1 数字 id/下标/坐标反推。

### 3.2 共享顶点（all-owner 同批）

- 对 shared vertex 的**所有** co-owner entity 各生成一条 `updateEntity`，使
  各 role 派生 nominal 在 shared `geometricClosureTolerance`（1e-7）内一致；
  依赖后端 C13 批次级共享移动规则（单条 update 移动 shared vertex 默认拒绝，
  全 owner 同批且位置一致才允许；失败整批零写）。
- 前端额外预检受更新实体影响的所有顶点：
  - 任一顶点 owner 派生不一致 → `sharedVertexMovePositionMismatch` 本地零写；
  - 某共享顶点会被移动但并非所有 owner 都在本批更新 → 
    `sharedVertexMoveIncompleteBatch` 本地零写；
  - 这样避免把已知会被后端拒绝的批次发出去，同时保持后端裁决权威。
- 约束/尺寸绑定不手写：后端随 geometry 更新绑定/求解；本切片零绑定改写。

### 3.3 预览、提交与 pin

- 拖拽预览只存在于 React 本地态 + `SketchV2Decorations` 显示投影；不进入
  store/params/BIS，不发 RPC；不是第二选择/undo 状态机。
- 拖拽开始记录 pin：store 活动草图元素 id、connection key、canonical 设计
  `sketchId`、entity/vertex id。
- 释放时重新校验 pin（切草图/换连接/设计换代 → 零写 + 本地化
  `writeTargetChanged`），并按**当前**设计重新规划（稳定身份失效/共享移动
  不完整 → 零写稳定错误），然后一次 `applyV2Edit`（每条 owner 一条
  `updateEntity`）。
- 成功清空预览（显示回到已提交设计，refresh 由 applyV2Edit 完成）；失败清空
  预览恢复设计显示 + 本地化错误（稳定码/原因可见）。

## 4. 验证结果（实际命令与计数）

工作目录：`luban-cad/apps/web`（Windows，本机 corepack pnpm@10）。

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-delete-drag.test.ts` | **21/21 PASS** |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/SketchV2EntityPicker.test.tsx` | **12/12 PASS**（4 既有 + 8 本切片新增） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/PartStudioCanvas.v2-delete-drag.test.tsx` | **9/9 PASS** |
| 相邻 9 套件（delete-drag / picker / 两个 Canvas / sketch-v2-editor / useSketchSystem v2 editor / selection / pick / CanvasContextMenu） | **9 files / 214 tests PASS** |
| `corepack pnpm@10 test`（web 全量） | **237 files / 4203 tests PASS**（基线 235 files / 4165 tests；+2 files / +38 tests） |
| `corepack pnpm@10 exec tsc --noEmit` | **PASS** |
| `corepack pnpm@10 exec eslint <changed src files>` | **PASS** |

说明：web 全量日志中的 `Not implemented: HTMLCanvasElement.prototype.getContext`
是 jsdom 无 2D canvas 实现时既有 v1 拾取层绘制路径的 stderr 噪声；该次运行的
最终汇总为 237 files / 4203 tests 全通过，无 failed。

覆盖点：

- Delete：entity 级联约束/尺寸顺序（constraint 先、entity 后）、单批次、
  多选去重、尺寸/约束单独删除、vertex → owner entity、design mismatch/未知
  身份/空选择 fail-closed、服务端整批失败零清空、lineage root fail-closed、
  co-owner 删除允许且级联其绑定。
- Drag：line/circle/arc/point/conic/fitSpline role 映射；arc 端点沿圆滑动与
  零扫角拒绝；shared line+fitSpline all-owner 两条 update、line+arc 圆周一致
  成功/离圆 position-mismatch、incomplete-shared-move；外部引用/不支持 kind/
  未映射 role/非有限/跨设计 fail-closed；预览不入 store/零 RPC、提交一次
  `applyV2Edit`、成功/失败预览恢复、pin 切草图/换连接零写。
- 分派门：editor off/shadow、v2 mode off、无设计 → legacy；身份不一致 →
  blocked；合法 → v2。

## 5. 未做 / 未决风险

- **未做真栈 UI/e2e**：没有在隔离 true stack 验证产品 UI 拖拽/删除、一次
  undo/redo、冷开重读；本切片只有单元/组件 mock 证据。
- **未验证后端批次语义**：共享移动 all-owner 一致/不完整拒绝、级联删除的
  实际后端行为以私有 modeling-server C13 完成切片为准；本仓不重跑该证据。
- **root transfer UI 未做**：lineage root 删除保持本地 fail-closed；后续需要
  显式 transfer 入口（`transferVertexLineage` op 已存在，但本切片不接线）。
- **v2 右键菜单未新增**：Delete 入口为 v2 拾取层的 Delete/Backspace；
  `CanvasContextMenu` 对 v2 选择仍返回空菜单（本切片未改）；v1 实体菜单/
  Delete 行为逐字不变。constraint/dimension 选择当前没有 UI 生产者（plan/
  宿主路径已支持并测试）。
- **arc 端点拖拽是沿圆滑动（角度变更）**：与 v1 行为同口径；shared line+arc
  目标必须落在 arc 圆周容差内，否则稳定 fail-closed（不是自由 2D 跟随）。
- **vertex 删除 = 删除 owner entity**：v2 无 deleteVertex op；shared root 因此
  fail-closed。
- 未改能力/registry/契约；`interfaceVersion`/capability 不变；无 release。
- 不宣称 C2/C13/共享顶点/Region 完成、不宣称 1:1，Gate 不变。

## 6. 边界声明

- 未调用 v1 `applyUpdate`/`updateSketch`，未写 `connection.selectionSet`，
  未新增第二套选择/预览/undo 状态机。
- 未修改 shared/RPC/契约/能力；未修改创建/约束/尺寸/C3/C4/W-03/W-16 文件。
- 未经授权不 commit/push/publish；本证据不构成发布或 CCB 签字。

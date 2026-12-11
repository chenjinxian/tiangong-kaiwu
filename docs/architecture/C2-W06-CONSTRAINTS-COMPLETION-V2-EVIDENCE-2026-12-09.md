# C2-W06 — 约束工具 v2 写路径补齐切片证据（Tangent / Concentric / Midpoint / Symmetric / Fix 与 v1 槽形补齐，2026-12-09）

**状态：实现完成（默认 off、单元证据）；不是 C2 完成、不是 C13 完成、不是产品启用、
不是 v1 退役，不是 1:1 声明。Gate 不变（G0 NO-GO、G1 formal 0/15、Stage 1 未启动）。**

依据：`SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` W-06 与 v2 唯一前进路线。
在上一垂直切片（`C2-W06-ELEMENTARY-CONSTRAINTS-V2-EVIDENCE-2026-12-09.md`，六个
基础约束）基础上，本切片补齐 **Tangent / Concentric / Midpoint / Symmetric / Fix**
五个约束的 v2 写路径，并补齐上一轮主动缩小的 v1 槽形（H/V 两点式、Coincident
point+circle、Equal arc/arc）。Pierce（外部引用）与 glyph 显示仍后置。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 工具身份 | 同一 toolId / 同一工具类；未注册新工具、未改 ribbon/能力表/注册面（仍 12 工具） |
| 分派 | 本切片给 Midpoint/Tangent/Concentric/Symmetric/Fixed 五个子类声明 `v2ConstraintKind`；仅 Pierce 保持 `undefined` → 永不进入 v2 |
| v2 进入条件 | 活动草图有严格解析的 v2 设计 + `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`；任一不满足 → 既有 v1 `applyUpdate` 路径逐字不变 |
| v1 路径 | 原有槽位/拾取/payload/提示/右键语义未改；新增分支只在 `_v2Mode` 为真时生效 |
| v2 写 | 一次 `applyV2Edit` = 单 `createConstraint` op（无 dimension、无 continuity）；不调用 `updateSketch`/`applyUpdate` |
| 契约 | 未改 shared/RPC/schema/能力；绑定经 shared `parseSketchEditRequestV2` 严格复验（测试经 `createSketchEditBatch.build()` 断言实际提交载荷） |
| 稳定性 | 默认 off；无 capability 翻转；不新增选择/undo 权威 |
| glyph | 本切片不新增 v2 约束 glyph；其它 kind 仍跳过，不画假 glyph |
| v1/shared 命名 | v1/工具命名 `fixed` 在提交时映射为 shared `ManualConstraintKind` = `fix`（唯一命名差异） |

---

## 2. 分派与写目标（沿用上一片）

- `resolveSketchElementaryConstraintPlan()`：无系统 / editor 非 enforce / v2 mode off /
  无 v2 设计视图 → `v1`；已进入 v2 面但活动草图缺失/不匹配/帧非法 → `blocked`
  （稳定 `web-sketch-constraint-v2/*` 码，零写，不回退 v1）。
- `resolveSketchElementaryConstraintAvailability()`：工具启动后每次点击/提交复验；
  v2 前提消失 → 稳定失败，不静默切回 v1。
- `SketchAddConstraintTool.ts`：post-install 一次性分派；v2 写目标 pin =
  启动时 `store.sketch.activeSketchId`。点击/提交时 pin 不一致 → 零写 + 清拾取 + 退出。
  拾取帧必须与当前设计 `definition.plane.resolvedFrame` 严格一致（`sketchPlaneFramesMatch`）；
  帧变化 → 零写 + 退出。
- 服务端/网络失败：满槽 picks 保留可重试（本切片新增 Fixed 单槽重试用例）；
  右键清空取消；本地绝不伪成功。

---

## 3. v2 拾取（design nominal，未改）

复用 `internal/sketch-v2-constraint-pick.ts`（上一片新增；本切片仅更新头部 kind
清单注释，拾取逻辑未改）：只消费严格解析后的 `SketchDesignV2Read`，返回 canonical
`lbid_` entityId/vertexId 与结构角色；
顶点优先于曲线，同距按 canonical id 升序；point 实体无 vertex 行 / 顶点无 finite
nominal → 稳定 `web-sketch-constraint-v2/unstable-identity`（零写）。
本切片仅新增 arc 拾取测试（arc 中部 → arc entity；arc 端点/圆心 → 持久 vertex）。

---

## 4. Kind / 槽形 / 绑定 / 角色矩阵（本切片）

`slot` 均为 v2 拾取种类（point=vertex；line/circle/arc=entity）。

| 约束 | 槽形（本切片） | binding ref | binding role | shared catalog |
|---|---|---|---|---|
| Coincident | point+point；point+circle；circle+point（拾取序保留） | vertex（point）+ entity（circle） | `point` / `curve` | 2..*，pairs=true |
| Horizontal | line；point+point（v1 两点式） | entity（line）或 2 × vertex | `curve`；两点式均 `point` | 1..2 |
| Vertical | line；point+point（v1 两点式） | entity（line）或 2 × vertex | `curve`；两点式均 `point` | 1..2 |
| Parallel | 2 × line | entity | `a` / `b` | 2..* |
| Perpendicular | 2 × line | entity | `a` / `b` | 2..2 |
| Equal | 2 × 同型 line/circle/arc | entity | `a` / `b` | 2..2 |
| Midpoint | point+line（仅此形态） | vertex + entity（line） | `point` / `curve` | 2..3 |
| Tangent | line/circle/arc 任意有序对（9 种） | entity | 首槽 `target`、次槽 `curve` | 2..2，G1 |
| Concentric | circle/arc 任意有序对（4 种） | entity | `a` / `b` | 2..2 |
| Symmetric | point+point+line；line+line+line；arc+arc+line | 同型 pair + axis line | pair `a`/`b`，轴 `axis` | 3..3 |
| Fixed | 单个 vertex（point） | vertex | `point` | 1..1（shared kind=`fix`） |

- Coincident 的 vertex `ref.role` 精确 = owner-specific 结构角色（`start`/`end`/
  `center`/`point` 等，来自当前设计）；circle entity 用 `curve`。
- **角色口径诚实说明**：shared v2 parser 对 entity binding 的 role 只要求非空字符串，
  对 vertex binding 要求与持久 owner role 精确一致。本切片新增的 `curve`/`target`/
  `a`/`b`/`axis` 均为 parser 接受值，测试逐字断言实际提交载荷；**没有** solver/真栈
  oracle 证明私有求解器对这些 role 的语义映射（见风险）。

---

## 5. v1 槽形补齐与 v1 差异（诚实记录）

| 组合 | v1 UI 槽形表 | 本切片 v2 | 说明 |
|---|---|---|---|
| H/V 两点式 | 有（`['point','point']`） | 有 | vertex ×2，role=`point` |
| Coincident point+circle（含 circle+point） | 有 | 有 | vertex + circle entity；拾取序保留 |
| Equal arc/arc | **无**（v1 只有 line/line、circle/circle） | 有 | 按本切片任务要求补齐；shared catalog 接受 2 entity |
| Tangent line+line | **无** | 有 | 按本切片任务显式矩阵；shared catalog 接受 2 entity |
| Tangent circle+circle | **无** | 有 | 同上 |
| Tangent circle+arc | **无** | 有 | 同上 |
| Tangent line+circle/arc（双向） | 有 | 有 | 顺序不限 |
| Tangent arc+arc | 有 | 有 | 顺序不限 |
| Concentric circle+circle | 有 | 有 | — |
| Concentric circle+arc / arc+arc | **无**（v1 只收 circle+circle） | 有 | 按本切片任务「两个 circle/arc」 |
| Midpoint point+line | 有 | 有 | 仅此 v2 形态 |
| Symmetric point/point/line、line/line/line、arc/arc/line | 有 | 有 | 轴必须 line |
| Fixed point | 有 | 有 | vertex；shared kind=`fix` |

标注「无」的行是 **v1 工具自身槽形表未列**、但 shared catalog/parser 可表达且本切片
任务显式要求的 v2 扩展。v1 路径与 v1 payload 未被修改（见 §7 回归测试）。

---

## 6. 槽位/拒收/提交语义

- 槽位判定沿用 v1 `acceptPick` 同构逻辑与 v1 i18n 键（`coincidentNeedsPoint` /
  `linearNeedsLineOrPoint` / `linearPairNeedsPoint` / `equalNoMixing` /
  `midpointNeedsPointLine` / `tangentNeedsCurveLine` / `concentricNeedsCircle` /
  `symmetricNeedsPairLine` / `fixedNeedsPoint`）；重复拾取沿用 `alreadyPicked`。
- 提交前与 shared `SKETCH_CONSTRAINT_CATALOG_BY_KIND` min/max bindings 对齐；
  shared kind 经 `fixed → fix` 映射后查表。
- 绑定构造与槽形不符 → 本地稳定 `pick-wrong-kind`，不构造半合法载荷。
- 身份 stale（entity/vertex 不存在或 role 变化）→ `stale-pick`，零写、清拾取。
- 写目标/设计身份变化 → 零写 + 退出；服务端/网络失败 → 保留满槽 picks 重试。
- 单次 `applyV2Edit` 单 `createConstraint` op；测试断言 `ops.length===1`。

---

## 7. 本切片明确未做（组合与原因）

| 未做项 | 原因 |
|---|---|
| Pierce v2 写路径 | 外部引用/`PersistentRefV2` 绑定后置；工具保持 v1（v2 设计上由写门零写阻断） |
| Tangent 的 fitSpline 组合（line+fitSpline、fitSpline+fitSpline） | v2 design-nominal picker 当前不产生 fitSpline 目标；扩展 fitSpline 命中不在本切片（未改创建/fitSpline 工具） |
| Symmetric spline/spline/line | 同上（无 fitSpline 拾取） |
| Symmetric circle/circle/line | v1 槽形矩阵不含；不发送 solver 未验证的近似载荷 |
| Coincident 的 circle+circle、point+line 曲线、line+line | v1 槽形矩阵不含（v1 只有 point/point、point/circle、circle/point）；槽位拒收零写，不构造非 v1 载荷 |
| Midpoint 三点式（point+point+point） | 本切片任务明确只做 point+line；三点式是 parser 可表达但主动缩小范围（v1 拒收文案会显示「或三个点」，属文案口径风险） |
| Fix 曲线 entity（line/circle/arc） | v1 Fixed 矩阵只接受 point；不构造 entity fix 半合法载荷；v2 拾取对 point 目标返回精确 vertex 身份 |
| v2 origin/外部引用作为 Fix/约束目标 | v2 设计拾取面不暴露 origin 顶点；externalRefs 只读/后置 |
| v2 约束 glyph / 符号 / 尺寸 UI | glyph 后置；不画假 glyph、不复用 normal glyph |
| 真栈 e2e / undo / 冷开 / 视觉证据 | 未运行 dev server/Playwright/隔离真栈；本切片只有单元/相邻/全量 web 证据 |
| Onshape live 1:1 采集、CCB 签署、能力账本翻转 | 未做；不宣称 C2/C13 完成 |
| `docs/README.md`、V2 计划、shared/RPC/契约、创建工具/conic/fitSpline/Normal/C4 UI | 未修改（边界） |

---

## 8. 测试与验证（实际计数）

| 验证 | 命令 | 结果 |
|---|---|---|
| 本切片目标套件 | `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-elementary-constraints-v2.test.ts` | **1 file / 68 tests passed**（上一片 34；净增 34） |
| 相邻约束/v2 套件 | `SketchAddConstraintTool`、`SketchNormalConstraintTool`、`sketch-normal-constraint-logic`、`sketch-v2-editor`、`useSketchSystem.sketch-v2-editor`、`sketch-primitives-v2`、`sketch-arc-polygon-v2`、`sketch-v2-constraint-glyphs`、`sketch-constraint-glyphs` | **9 files / 213 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **228 files / 3983 tests passed**（切片前基线 228 files / 3949 tests；净增 34 tests，无新增测试文件） |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | 通过（零错误） |
| ESLint | `sketch-elementary-constraint-v2-logic.ts`、`SketchAddConstraintTool.ts`、`sketch-elementary-constraints-v2.test.ts` | 通过（零输出） |

覆盖点：十一个约束/组合的 pick→binding（kind/entityId/vertexId/role）逐字精确、
单次 `applyV2Edit` 单 op、无 v1 `applyUpdate`、成功清空退出；v1 design/mode off/
editor 非 enforce 的既有 payload 与新增五工具的 v1 payload 逐字回归；重复/非法槽位/
无稳定身份/空设计/未支持槽形 → 稳定拒绝零写；写目标切换 → 零写退出；服务端失败/
网络异常 → 保留满槽 picks 并可重试成功（含 Fixed 单槽）；Fixed 的 `fix` shared
kind 映射；toolId/12 工具注册面不变。

---

## 9. 文件

- 修改：
  - `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-elementary-constraint-v2-logic.ts`
    （kind 扩展、`fixed→fix` 映射、槽形矩阵、binding/role 构造、单 op 提交）
  - `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchAddConstraintTool.ts`
    （五个子类 `v2ConstraintKind`；v1 正文未改）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-elementary-constraints-v2.test.ts`
    （arc fixture、新 kind/组合用例、v1 回归、零写/重试用例）
  - `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-constraint-pick.ts`
    （仅头部 kind 清单注释；拾取逻辑未改）
- 未改：i18n（复用既有 v1 提示/拒收键与 v2 toast 键）、shared/RPC/契约/能力表/
  创建与 fitSpline/Normal/C4 UI。
- 新增：本证据文档。

---

## 10. 风险与未决

1. **真栈未验证**：新 kind/role（`curve`/`target`/`a`/`b`/`axis`）与 v2 扩大的槽形
   只有 shared 契约与单元证据；私有 solver 的实际解释需真栈 e2e/求解 oracle 后再
   宣称产品可用。
2. **v2 超出 v1 UI 槽形表**：Tangent line-line/circle-circle/circle-arc、Equal
   arc/arc、Concentric arc/mixed 是 v1 工具槽形表未列的 v2 扩展（shared catalog 接受
   2 entity）。按本切片任务显式要求实现；若 solver 不支持，服务端必须稳定拒绝，
   本地不得伪成功。
3. **Midpoint 三点式文案**：v2 拒绝第二槽 point 时复用 v1
   `midpointNeedsPointLine`（文本含「或三个点」），与 v2 实际支持范围不完全一致；
   属文案口径风险，未改 v1 i18n 以免影响 v1 回归。
4. **Fix 范围**：仅 point/vertex；曲线 entity Fix 未做（v1 矩阵），如后续需要须
   另行论证 solver 映射。
5. **glyph 缺失**：提交后新约束在 v2 显示面不可见（glyph 后置）；不宣称可见性对等。

---

## 11. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据，不宣称 C2/C13
完成或 1:1。

# C2-W06 — 基础约束工具 v2 写路径垂直切片证据（Coincident / Horizontal / Vertical / Parallel / Perpendicular / Equal，2026-12-09）

**状态：实现完成（默认 off、单元证据）；不是 C2 完成、不是 C13 完成、不是产品启用、
不是 v1 退役，不是 1:1 声明。Gate 不变（G0 NO-GO、G1 formal 0/15、Stage 1 未启动）。**

依据：`SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` W-06（v1 约束工具族 v2 对等）
与 v2 唯一前进路线。本切片只覆盖六个基础约束的**写路径**：Coincident / Horizontal /
Vertical / Parallel / Perpendicular / Equal；其余约束与 glyph/尺寸 UI 后置。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 工具身份 | 同一 toolId / 同一工具类；未注册新工具、未改 ribbon/能力表 |
| 分派 | 仅六个基础约束子类声明 `v2ConstraintKind`；Midpoint/Tangent/Fixed/Concentric/Symmetric/Pierce 保持 `undefined` → 永不进入 v2 |
| v2 进入条件 | 活动草图有严格解析的 v2 设计 + `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`；任一不满足 → 既有 v1 `applyUpdate` 路径逐字不变 |
| v1 路径 | 原有槽位/拾取/payload/提示/右键语义未改；新增分支只在 `_v2Mode` 为真时生效 |
| v2 写 | 一次 `applyV2Edit` = 单 `createConstraint` op（无 dimension、无 continuity）；不调用 `updateSketch`/`applyUpdate` |
| 契约 | 未改 shared/RPC/schema/能力；绑定经 shared `parseSketchEditRequestV2` 严格复验 |
| 稳定性 | 默认 off；无 capability 翻转；不新增选择/undo 权威 |
| glyph | 本切片不新增 v2 约束 glyph；既有 v2 normal glyph 映射未改（其它 kind 仍跳过，不画假 glyph） |

---

## 2. 分派与写目标

- 新纯逻辑：`luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-elementary-constraint-v2-logic.ts`
  - `resolveSketchElementaryConstraintPlan()`：无系统 / editor 非 enforce / v2 mode off /
    无 v2 设计视图 → `v1`；已进入 v2 面但活动草图缺失/不匹配/帧非法 → `blocked`
    （稳定 `web-sketch-constraint-v2/*` 码，零写，不回退 v1）。
  - `resolveSketchElementaryConstraintAvailability()`：工具启动后每次点击/提交复验；
    v2 前提消失 → 稳定失败，不静默切回 v1。
- `SketchAddConstraintTool.ts`：post-install 一次性分派；v2 写目标 pin =
  启动时 `store.sketch.activeSketchId`。点击/提交时 pin 不一致 → 零写 + 清拾取 + 退出。
  拾取帧必须与当前设计 `definition.plane.resolvedFrame` 严格一致（`sketchPlaneFramesMatch`）；
  帧变化 → 零写 + 退出。

---

## 3. v2 拾取（design nominal）

新纯函数：`luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-constraint-pick.ts`

- 只消费严格解析后的 `SketchDesignV2Read`；返回 canonical `lbid_`：
  - `{ kind:'vertex', entityId, vertexId, role, slotKind:'point' }`
  - `{ kind:'entity', entityId, entityKind:'line'|'circle'|'arc', slotKind:'line'|'circle'|'arc' }`
- 顶点命中位置只用 `vertex.nominal`；曲线命中距离只用 design geometry（line 线段距、
  circle 圆周距、arc 32 段采样折线距）。**不读 v1 数字 id、不用数组下标、不按坐标反推身份。**
- 顶点优先于曲线（v1「点优先」口径）；同距按 canonical id 升序确定性裁决。
- point 实体无 `vertex` 行 / 顶点无 finite `nominal` → 稳定
  `web-sketch-constraint-v2/unstable-identity`（不伪造 vertexId，零写）。
- `maxDistance` 可选（缺省最近命中，与既有 Normal/ v1 拾取同口径）；测试覆盖阈值外
  `no-target`。

---

## 4. 约束 / 绑定 / 角色映射（本切片）

| 约束 | 槽形（本切片） | binding ref | ref.role（vertex） | binding role | shared catalog |
|---|---|---|---|---|---|
| Coincident | 2 × vertex | `kind:"vertex"`（entityId + vertexId） | owner-specific 结构角色（`start`/`end`/`center`/`point`） | `point` | 2..*，pairs=true |
| Horizontal | 1 × line entity | `kind:"entity"`（entityId） | — | `curve` | 1..2（本切片用 1） |
| Vertical | 1 × line entity | `kind:"entity"`（entityId） | — | `curve` | 1..2（本切片用 1） |
| Parallel | 2 × line entity | `kind:"entity"`（entityId） | — | `a` / `b` | 2..* |
| Perpendicular | 2 × line entity | `kind:"entity"`（entityId） | — | `a` / `b` | 2..2 |
| Equal | 2 × 同型 entity（line/line 或 circle/circle） | `kind:"entity"`（entityId） | — | `a` / `b` | 2..2 |

- 槽位判定沿用 v1 拒绝语义与 i18n 键（`coincidentNeedsPoint` /
  `linearNeedsLineOrPoint` / `parallelNeedsLine` / `equalNeedsLineOrCircle` /
  `equalNoMixing` / `slotMismatch`）；重复拾取沿用 `alreadyPicked` 文案。
- 提交前与 shared `SKETCH_CONSTRAINT_CATALOG_BY_KIND` 的 min/max bindings 对齐
  （容量来自契约行，不本地另设）。
- 类型说明：设计行 `role` 是 sketch-ir 口径（含 `point`），RPC binding ref 的
  `SketchVertexRole` 是 identity 口径的另一支类型；运行期由 shared
  `isSketchVertexRole` 统一接受，提交处只做类型收敛（不改值）。

---

## 5. 提交与失败

- `commitSketchElementaryConstraint()`：可用性 → 满槽 → shared catalog 容量 → 拾取帧
  一致 → 当前设计中身份仍可解析（entity 存在/kind 一致；vertex 存在、owner 关系与
  owner-specific role 精确一致）→ 一次 `applyV2Edit` 单 `createConstraint`。
- 本地失败（非 v2/写目标变化/帧变化/槽位/身份 stale）→ 零 `applyV2Edit`。
  - 身份 stale（entity/vertex 不存在或 role 变化）→ `web-sketch-constraint-v2/stale-pick`，
    清拾取，工具存活可重选。
  - 写目标/设计身份变化 → 零写 + 退出。
- 服务端/网络失败：
  - **picks 保留**（满槽状态可重试）；下一次点击重试同一提交；右键清空取消。
  - 过定义/冲突/冗余稳定码（`sketch/over-constrained` /
    `sketch/conflicting-constraints` / `sketch/redundant-constraint`）映射到专用
    i18n 文案；其它失败使用通用「提交被拒」文案并展示稳定 `{{code}}`。绝不本地伪成功。
- 成功：清空 picks 并退出（与 v1 六工具满槽即提交/退出一致）。
- 传输层异常：零本地推进，保留满槽 picks。

---

## 6. 本切片明确未做

- 未实现 Tangent / Concentric / Midpoint / Symmetric / Fix / Pierce 的 v2 写路径；
  这些工具仍走 v1（v2 设计上由既有写门零写阻断）。
- 未实现 v2 六约束 glyph / 约束符号 / 尺寸 UI；glyph 后置，未复用 normal glyph。
- 未迁移 v1 的 horizontal/vertical 两点式槽形（本切片 v2 H/V 仅 line entity）与
  coincident 的 point+circle 槽形、equal 的 arc/arc 槽形；这些在 v2 下按 v1 拒收文案
  fail-closed，保持范围诚实。
- 未运行真实栈/Playwright/隔离 e2e；无 undo/冷开/重开/视觉证据。
- 未做 Onshape live 1:1 采集、CCB 签署、能力账本翻转；不宣称 C2/C13 完成。
- 未修改 `docs/README.md`、V2 计划、shared/RPC/契约、创建工具/conic/fitSpline/Normal/C4 UI。

---

## 7. 测试与验证（实际计数）

| 验证 | 命令 | 结果 |
|---|---|---|
| 本切片目标套件 | `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-elementary-constraints-v2.test.ts` | **1 file / 34 tests passed** |
| 相邻约束/v2 套件 | `SketchAddConstraintTool`、`SketchNormalConstraintTool`、`sketch-normal-constraint-logic`、`sketch-v2-editor`、`useSketchSystem.sketch-v2-editor`、`sketch-primitives-v2`、`sketch-arc-polygon-v2`、`sketch-v2-constraint-glyphs`、`sketch-constraint-glyphs` | **9 files / 213 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **228 files / 3949 tests passed**（切片前基线 227 files / 3915 tests；净增 1 file / 34 tests） |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | 通过（零错误） |
| ESLint | 四个受影响文件 | 通过（零输出） |

覆盖点：六约束 v2 pick→binding（kind/entityId/vertexId/role）精确、一次
`applyV2Edit`、无 v1 `applyUpdate`、成功清空；v1 design/mode off/editor 非 enforce
的既有 payload 逐字回归；重复/非法槽位/无稳定身份/空设计无目标 → 稳定拒绝零写；
写目标切换 → 零写退出；服务端失败/网络异常 → 保留满槽 picks 并可重试成功；
六 toolId 与 12 工具注册面不变。

---

## 8. 文件

- 新增：
  - `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-constraint-pick.ts`
  - `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-elementary-constraint-v2-logic.ts`
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-elementary-constraints-v2.test.ts`
  - 本证据文档
- 修改：
  - `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchAddConstraintTool.ts`
    （分派 + v2 点击/提交 + 六个子类 `v2ConstraintKind`；v1 正文未改）
  - `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json`
    （v2 约束工具 toast/prompt 文案键）

---

## 9. 风险与未决

1. **真栈未验证**：六约束在 v2 服务端/求解器的实际绑定解释（尤其 `curve`/`a`/`b`
   role 与 coincidence vertex 绑定）只有 shared 契约与单元证据；需真栈 e2e/求解 oracle
   后再宣称产品可用。
2. **类型双口径**：设计 role 与 RPC binding role 是两支 `SketchVertexRole` 类型；
   本切片在提交处做类型收敛。shared 若未来统一类型，应收敛该 cast。
3. **拾取阈值**：工具使用最近命中（Infinity，与 v1/Normal 同口径）；`maxDistance`
   已支持但未在产品工具上选择有限值。是否需要屏幕像素→草图局部阈值需 UI 证据。
4. **槽形范围**：v2 H/V 仅 line、coincident 仅 vertex、equal 不含 arc；这是本切片
   主动缩小范围，不是 v1 全量对等。v1 两点式 H/V 在 v2 下会被拒收（文案仍用 v1 键）。
5. **glyph 缺失**：提交后六约束在 v2 显示面不可见（glyph 后置）；不宣称可见性对等。

---

## 10. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据。

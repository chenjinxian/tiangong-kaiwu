# C2-W06 — v2 非尺寸约束 glyph 只读投影切片证据（2026-12-09）

**状态：实现完成（web 只读显示投影、单元证据）；不是 C2 完成、不是 C13 完成、
不是产品启用、不是 v1 退役，不是 1:1 声明。Gate 不变（G0 NO-GO、G1 formal 0/15、
Stage 1 未启动）。未 commit/push/publish。**

依据：v2 唯一前进路线；W-06 已实现 v2 约束写路径（Coincident / Horizontal /
Vertical / Parallel / Perpendicular / Equal / Tangent / Concentric / Midpoint /
Symmetric / Fix），但 web 层 v2 约束 glyph 此前仅 `normal` 已接线（K10）。本切片把
v2 设计中的**非尺寸约束**投影为只读 glyph（显示增强，不参与拾取/写/undo/选择权威）。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 数据源 | 只消费严格解析后的 `SketchDesignV2Read`（`getSketchDesign` → shared `parseSketchDesignReadResultV2`）；不读 v1 `SketchDto`/数字 id，不按坐标反推身份 |
| 锚点来源 | design nominal：vertex `nominal` + 实体名义几何（line/circle/arc/point/fitSpline 代表点）；**不是 solved 坐标** |
| 输出 | `SketchConstraintGlyphAnnotation[]`，id 仍为 `constraint-<constraintId>`；kind 为 viewer 既有 kind |
| 纯函数 | `buildSketchV2ConstraintGlyphs(design)` 确定性、只读；不修改输入设计，不写 params/BIS，不发 RPC |
| 事务/选择 | 不参与拾取/写事务/undo/选择；不宣称 solved/成功；不新增第二通道 |
| 显示 | 复用 viewer `SketchConstraintGlyphsDecoration` 与 web `useSketchV2ConstraintGlyphs`；未改渲染器/材质/符号 |
| 契约 | 未改 shared/RPC/schema/能力表；未改 v1 glyph builder；未改约束工具/创建工具 |
| viewer | **viewer 源码未改**（kind 集合已含本切片所需种类），未重跑 viewer 包测试 |
| 顺序 | 输出按 constraint canonical id 码元升序；同一设计重复调用结果一致 |

---

## 2. Kind / binding / anchor 映射（本切片）

`shared` 约束 kind → viewer glyph kind 与锚点规则（全部 design nominal）：

| shared kind | viewer kind | 接受的 binding 形态（v2 写路径） | 锚点 |
|---|---|---|---|
| `coincident` | `coincident` | ≥2；vertex（role `point`）+ vertex，或 vertex + circle entity（role `curve`） | 所有 vertex binding 的 `nominal` 平均（v1 point-like 平均口径）；circle 实体不参与锚点 |
| `horizontal` | `horizontal` | 单个 line entity；或两点式 2 × vertex | line 几何中点；两点式为两 vertex `nominal` 的中点 |
| `vertical` | `vertical` | 同上 | 同上 |
| `parallel` | `parallel` | ≥2 entity；第一 binding 必须是 line | 第一实体 line 几何中点 |
| `perpendicular` | `perpendicular` | 2 entity；第一 binding 必须是 line | 第一实体 line 几何中点 |
| `equal` | `equal` | 2 × 同型 entity（line/line、circle/circle、arc/arc） | 第一实体代表点：line 中点 / circle·arc 圆心 |
| `midpoint` | `midpoint` | 2 binding：1 × vertex + 1 × line entity（顺序不限） | line 几何中点 |
| `tangent` | `tangent` | 2 × entity；line/circle/arc 任意有序对 | 两名义曲线确定性最近点对的中点（交替投影、固定 32 次迭代）；**显示近似，不宣称 solved 接触** |
| `concentric` | `concentric` | 2 × circle/arc entity | 两个 nominal 圆心的中点（v1 代表点平均口径） |
| `fix` | `fixed` | 1 binding：vertex 或 entity | vertex `nominal`；entity 代表点（point 位置 / line 中点 / circle·arc 圆心 / fitSpline 首末点中点） |
| `normal` | `normal` | 既有 K10 严格形态（line + fitSpline） | **既有行为/锚点逐字不变**（共享端点/精确 `coincident` + A1 端点切向） |

锚点示例（测试逐值断言）：

| 约束 | nominal 值 | 断言锚点 |
|---|---|---|
| coincident（line start 0,0 + point 7,3） | (0,0)/(7,3) | (3.5, 1.5) |
| horizontal（line 0,0→10,0） | 中点 (5,0) | (5, 0) |
| vertical（两点式 10,0 + 7,3） | — | (8.5, 1.5) |
| parallel（line 0,0→10,0 第一） | 中点 (5,0) | (5, 0) |
| perpendicular（line 0,4→6,8 第一） | 中点 (3,6) | (3, 6) |
| equal（line 0,0→10,0 第一） | 中点 (5,0) | (5, 0) |
| midpoint（line 0,4→6,8） | 中点 (3,6) | (3, 6) |
| tangent（line y=0 + circle (5,3) r2） | 最近点 (5,0)/(5,1) | (5, 0.5) |
| tangent（line y=2 + arc (40,0) r4 [0,π/2]） | 最近点 (40,2)/(40,4) | (40, 3) |
| tangent（circle (20,0) r2 + circle (30,0) r3） | 最近点 (22,0)/(27,0) | (24.5, 0) |
| tangent（arc [0,π/2] + arc [π,3π/2]） | 最近点 (40,4)/(40,8) | (40, 6) |
| concentric（circle (20,0) + arc (40,0)） | 圆心 (20,0)/(40,0) | (30, 0) |
| fix（vertex 7,3） | (7,3) | (7, 3) |
| fix（line 0,0→10,0 entity） | 中点 (5,0) | (5, 0) |

平面变换：锚点经严格 `resolvedFrame` 到世界（测试用 Front 帧断言局部 (3,6) → 世界
(3,0,−6)）；非法帧整帧 fail-closed 返回空。

---

## 3. 跳过项（绝不猜锚点/不画假 glyph）

| 跳过项 | 原因 |
|---|---|
| `symmetric` | viewer 无对应 glyph kind，且无 Onshape live 证据（本切片任务显式跳过） |
| `dimension`（全部尺寸子族） | 尺寸标注另立切片；本 builder 不产尺寸 glyph |
| `curvature` / `flow` / `pierce` | viewer 无 kind / 非本切片范围 |
| `mirror` / `offset` viewer kind | v2 shared catalog 无同名约束 kind，永不产生 |
| `origin` / `external` binding | 非 entity/vertex 稳定几何；本显示切片不解 |
| binding 身份缺失 | entity/vertex 不在当前设计 → 整条约束跳过 |
| horizontal/vertical 其它 shape（如 2 entity） | 不是 v2 写路径形态 |
| parallel/perpendicular 第一实体非 line；含 vertex binding | 无稳定“第一实体中点” |
| equal 混搭/不同型；非 line/circle/arc | 不是 v2 写路径形态 |
| midpoint 无 line 或 2 × line / 2 × vertex | 不是 v2 写路径形态；3 点式后置 |
| tangent 非 line/circle/arc（如 point entity） | 无名义曲线 |
| concentric 非 circle/arc | 无稳定圆心 |
| 几何非法（NaN/非有限、line 退化、circle/arc 半径非正、arc 角非法） | 不画假锚点 |
| 非法平面帧 | 整帧 fail-closed |

---

## 4. 实现与相邻集成

- `buildSketchV2ConstraintGlyphs(design)` 扩展为：
  1. 严格平面帧（非法 → `[]`）；
  2. 一次性索引 entity/vertex（不复用 v1 DTO）；
  3. 约束按 canonical id 码元升序（副本排序，不改输入）；
  4. `normal` 走既有 K10 路径（`normalTargetsOf` + `resolveNormalPair` + 端点 anchor），
     其余 kind 走 `resolveBindings` → `anchorForConstraint` → `frame.toWorld`；
  5. 任一环节无法稳定解析 → 跳过该约束。
- `hooks/useSketchV2ConstraintGlyphs.ts` **无需修改**：已有唯一装饰器通道消费本 builder
  （`setGlyphs`），本切片自动生效；无第二通道。
- v1/v2 不重复：既有 `PartStudioCanvas` 门（v2 active 时 `useSketchAnnotations` 关闭，
  v1 `sketch-constraints-overlay` 不挂载）保持不变；`PartStudioCanvas` 既有测试
  “v2 active：… v1 picker/annotations/dimension editor 不挂载” 继续通过。
- 选中态/样式沿用 viewer decoration（白底 chip + 符号 + 既有避让/选中 overlay），
  本切片未改 viewer 源码。
- `normal` 回归：K10 的 normal 用例保留（锚点/kind/严格 gating 不变）。其中
  “coincident end + normal” 用例因 coincident 现在也产 glyph，期望从 1 个更新为
  2 个：normal 仍在 fitSpline 末端点 (8,0)，coincident 在 (9,0)（两个 nominal
  顶点的平均）。这是本切片的有意显示增强，不是 normal 行为变化。

---

## 5. 测试与验证（实际计数）

| 验证 | 命令 | 结果 |
|---|---|---|
| 目标套件 | `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-constraint-glyphs.test.ts` | **1 file / 45 tests passed** |
| 相邻批 1 | 目标 + `sketch-constraint-glyphs` + `sketch-v2-display` + `sketch-normal-constraint-logic` + `useSketchAnnotations` + `PartStudioCanvas` + `sketch-elementary-constraints-v2` | **7 files / 228 tests passed** |
| 相邻批 2 | `SketchAddConstraintTool` + `SketchNormalConstraintTool` + `sketch-v2-editor` + `useSketchSystem.sketch-v2-editor` + `useSketchSystem.sketch-v2` + `sketch-v2-selection` + `sketch-v2-readsurface` | **7 files / 137 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **228 files / 4017 tests passed**（切片前基线 228 files / 3983 tests；净增 34 tests，均在既有 glyph 测试文件内） |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | 通过（零错误） |
| ESLint | `sketch-v2-constraint-glyphs.ts`、`sketch-v2-constraint-glyphs.test.ts` | 通过（零输出） |

覆盖点：

- 每 kind 的 binding→glyph kind/anchor 精确断言（line/circle/arc/point/vertex 组合）；
- tangent 四种组合（line+circle、line+arc、circle+circle、arc+arc）的名义最近点锚点；
- 多约束确定性顺序（输入乱序 → 按 id 升序）；重复调用一致；
- 非法/缺失 binding、非有限几何/顶点 nominal、非法帧、非本切片 kind/shape → 跳过；
- 不产生 dimension glyph；symmetric/curvature/flow/pierce 跳过；
- 无输入 mutation（调用前后设计 JSON 完全一致，约束数组顺序不变）；
- normal 回归与平面变换。

备注：web 全量运行期间 jsdom 打印一条既有
`HTMLCanvasElement.prototype.getContext` 未实现日志（`SketchEntityPicker` 测试噪声），
不影响测试结果（228 files / 4017 tests 全部通过）。

---

## 6. 本切片明确未做 / 后置

- 未做尺寸 glyph / 尺寸标注（dimension 另立切片）。
- 未做 symmetric glyph（viewer 无 kind、无 live 证据）；若后续新增 viewer kind，需
  另立切片并补 live 证据。
- 未做 anchor 的屏幕像素/live 视觉对拍；未新增 Onshape live 截图基线。
- 未运行 dev server、Playwright、隔离真栈 e2e；**无真栈/求解器验证**。tangent 锚点
  是名义几何近似，不代表约束已满足或已求解。
- 未改 viewer 源码、shared/RPC/契约、约束/创建工具、能力表、`docs/README.md`、V2 计划。
- 未做 glyph 拾取/悬停高亮的新联动（沿用既有显示；不新增选择/写权威）。
- 未宣称 C2 完成、v1 退役、1:1、产品启用或 full。

---

## 7. 风险与未决

1. **nominal ≠ solved**：所有锚点来自 design nominal；设计层无 solve 状态。尤其
   `tangent` 用名义最近点对近似接触点，不能作为求解正确性/接触成立的证据。
2. **形状覆盖窄于 parser**：shared parser 对非 normal 约束不强制槽形；本切片只投影
   v2 写路径可产生的形态，其它 parser 可表达形态（origin/external binding、多点式
   midpoint、非 line 的 parallel 等）一律跳过。若未来写路径扩展，需同步扩展本映射。
3. **顺序口径**：输出按 constraint canonical id 码元升序。若 shared 后续定义另一
   canonical 约束顺序（如 `(kind, id)`），显示顺序需对齐（glyph 集合与锚点不受影响）。
4. **视图/像素证据缺失**：未做 live 截图/像素量取；viewer chip 尺寸/避让沿用既有
   2026-11-16 证据，本切片不新增视觉基线。
5. **v1/v2 不重复依赖既有宿主门**：未新增独立 hook 测试；由既有 `PartStudioCanvas`
   v2 active 用例覆盖 v1 overlay 不挂载。
6. **真栈后置**：无 v2 solver/undo/冷重开/重开证据；不宣称产品可用。

---

## 8. 文件

- 修改：
  - `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-constraint-glyphs.ts`
    （扩展非尺寸约束映射；normal 路径保持）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-constraint-glyphs.test.ts`
    （45 tests：normal 回归 + 各 kind 锚点/跳过/排序/非法输入/不变性）
- 新增：
  - `docs/architecture/C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE-2026-12-09.md`（本文档）
- 未改：`useSketchV2ConstraintGlyphs.ts`、viewer 源码、shared/RPC/schema/能力、
  约束工具/创建工具、`docs/README.md`、V2 计划。

---

## 9. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据；不宣称 C2/C13
完成或 1:1。

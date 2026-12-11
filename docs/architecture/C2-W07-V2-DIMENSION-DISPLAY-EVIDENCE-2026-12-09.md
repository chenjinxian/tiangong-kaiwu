# C2-W07 — v2 设计尺寸只读显示投影切片证据（2026-12-09）

**状态：实现完成（web 只读显示投影、design-nominal 测量、单元证据）；不是 C2 完成、
不是 C13 完成、不是尺寸工具启用、不是产品启用、不是 v1 退役，不是 1:1 声明。
Gate 不变（G0 NO-GO、G1 formal 0/15、Stage 1 未启动）。未 commit/push/publish。**

依据：v2 唯一前进路线。B01 已覆盖 v2 曲线/顶点/约束 glyph 显示；W-13 的尺寸标注此前缺失。
本切片把 v2 设计中的 **dimension 约束**投影为只读尺寸标注（显示增强，不写、不 solve、
不参与拾取/undo/选择权威），覆盖 shared `DIMENSION_SUBFAMILIES` 的 11 个 subfamily
（`sketchToPlane` 因 design read 无已解析外部平面而跳过并登记）。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 数据源 | 只消费严格解析后的 `SketchDesignV2Read`（`getSketchDesign` → shared `parseSketchDesignReadResultV2`）；不读 v1 `SketchDto`/数字 id，不按坐标反推身份 |
| 数值/锚点 | 全部由 **design nominal** 测量：vertex `nominal` + 实体名义几何（line/circle/arc/conic/fitSpline）；**不读存储的 `dimension.nominal` 数值**冒充标签，也不读 solved 坐标 |
| 输出 | `SketchDimensionAnnotation[]`（viewer 既有 linear/radial/angular 三种），id = `dimension-<constraintId>`；未改 viewer 注解类型/渲染事实源 |
| 纯函数 | `buildSketchV2Dimensions(design)` 确定性、只读；不修改输入设计，不写 params/BIS，不发 RPC，不触发 solve/rebuild |
| 事务/选择 | 不参与拾取/写事务/undo/选择；不宣称 solved；不新增第二通道 |
| 显示 | 复用 viewer `SketchDimensionsDecoration`；新增 web hook `useSketchV2Dimensions`；v1 `useSketchAnnotations` 在 v2 active 时保持关闭 |
| 契约 | 未改 shared/RPC/schema/能力表；未改 v1 标注 builder；未改约束/创建工具、C4 UI |
| 顺序 | 输出按 dimension constraint canonical id 码元升序；同一设计重复调用 byte-identical；输入数组顺序不变 |

---

## 2. Subfamily → 名义测量值 / 锚点 / 文本（全部 design nominal）

| subfamily | binding（严格 v2 形态） | 值（测量） | 锚点 | 文本 |
|---|---|---|---|---|
| `horizontal` | 2 × vertex | 名义 Δx（mm） | 第一 vertex → 第二 vertex 投影到第一点 y 的轴向点（尺寸线水平）；侧向按 v1 远离草图包围盒中心规则 | 2 位去尾零 |
| `vertical` | 2 × vertex | 名义 Δy（mm） | 第一 vertex → 第二 vertex 投影到第一点 x 的轴向点；同上侧向 | 2 位去尾零 |
| `minimumDistance` | 2 × entity | point/point 点距；point/line 到无限直线垂距；parallel line/line 平行线最近对距离（mm） | v1 距离锚点对（点/垂足/平行线最近对） | 2 位去尾零 |
| `angle` | 2 × line entity | 两线名义夹角（deg，0..180）；`acute`→min(θ,180−θ)、`obtuse`→max(θ,180−θ)、`directed`→画出射线夹角 | viewer angular：交点 vertex + 两射线（acute/obtuse 按需把第二射线关于交点翻转，使标注弧与文本一致） | 3 位去尾零 + `°` |
| `diameter` | 1 × circle/arc entity | 2r（mm） | radial：圆心 → 圆 45° 点 / 弧起止角中点；侧向=径向 | `⌀` + 2 位去尾零 |
| `radius` | 1 × circle/arc entity | r（mm） | 同上 radial | `R` + 2 位去尾零 |
| `arcLength` | 1 × arc entity | r × \|endAngle−startAngle\|（mm） | radial：圆心 → 弧起止角中点（弧中点方向） | `⌒` + 2 位去尾零 |
| `splinePoint` | 2 × vertex | 两名义点欧氏距离（mm）；owner kind 不限（与 shared shape 校验一致） | 两 vertex 名义点；v1 侧向规则 | 2 位去尾零 |
| `centerline` | 3 × entity（[entityA, entityB, construction line]） | entityA 代表点到构造中心线的距离（harness half-distance 语义）：line→平行线最近对；point/circle/arc→垂足 | v1 线性锚点对 | 2 位去尾零 |
| `conicRho` | 1 × conic entity | conic `geometry.rho`（无量纲，0<rho<1） | radial 引线：控制点 → conic 中点（t=0.5，shared `sampleConic` 的确定性采样中点） | `ρ` + **4 位**去尾零（显式选择，见 §5） |
| `sketchToPlane` | vertex + external PersistentRefV2 | **跳过** | — | — |

锚点/文本示例（测试逐值断言，XY 帧）：

| 尺寸 | 名义几何 | 断言 |
|---|---|---|
| horizontal (0,0)/(10,0) | Δx=10 | a=(0,0,0), b=(10,0,0), side=(0,1,0), text `10` |
| horizontal (0,0)/(7,3)（未对齐） | Δx=7 | a=(0,0,0), b=(7,0,0)（第二点投影到轴向） |
| vertical (7,3)/(10,8) | Δy=5 | a=(7,3,0), b=(7,8,0) |
| minimumDistance point (0,0)/(3,4) | 5 | a=(0,0,0), b=(3,4,0), text `5` |
| minimumDistance point (5,5) + line y=0 | 5 | a=(5,5,0), b=(5,0,0) |
| minimumDistance line y=0 (x0–10) + line y=4 (x0–6) | 4 | a=(3,0,0), b=(3,4,0)（重叠区中点） |
| angle line +x / line 45°（acute） | 45° | vertex=(0,0), a=(10,0), b=(10,10), text `45°` |
| angle line +x / line 45°（obtuse） | 135° | b=(−10,−10)（第二射线翻转）, text `135°` |
| angle line +x / line (−10,10)（acute） | 45° | b=(10,−10)（补角翻转） |
| angle line +x / line (1,10) | 84.2894068…° | text `84.289°` |
| diameter circle (20,0) r=3 | 6 | center=(20,0,0), point=(22.1213…,2.1213…,0), side=(0.7071…,0.7071…,0), text `⌀6` |
| radius circle (20,0) r=3 | 3 | 同上引线, text `R3` |
| radius arc (30,0) r=4 [0,π/2] | 4 | point=(32.8284…,2.8284…,0), text `R4` |
| arcLength arc (30,0) r=4 [0,π/2]（含反向 sweep） | 2π≈6.2832 | point=(32.8284…,2.8284…,0), text `⌒6.28` |
| splinePoint fit 点 (0,0)/(8,2) | √68≈8.2462 | text `8.25`（2 位 half-up） |
| centerline 圆心 (−2,0) / 构造线 x=0 | 2 | a=(−2,0,0), b=(0,0,0), text `2` |
| centerline line y=4 / 构造线 y=0 | 4 | a=(5,4,0), b=(5,0,0) |
| conicRho rho=0.5（start (0,0)/end (10,0)/control (5,5)） | 0.5 | center=(5,5,0), point=(5,2.5,0), text `ρ0.5` |
| conicRho rho=0.3 | 0.3 | point=(5,1.5,0), text `ρ0.3` |
| conicRho rho=1/3 | 0.33333… | text `ρ0.3333` |
| Front 帧局部 (0,0)→(0,6) vertical | 6 | a=(0,0,0), b=(0,0,−6) |

---

## 3. 跳过项（绝不猜值/锚点，不画假标注）

| 跳过项 | 原因 |
|---|---|
| `sketchToPlane` | design read 只带 pinned external `PersistentRefV2`；没有已解析外部平面原点/法向，本层零 RPC 不查询后端 |
| `minimumDistance` 非 point/line 形态（circle/arc/conic/fitSpline 等） | 不把圆心距/采样近似距冒充“最短距离”；v1 距离也只支持 point/line 形态 |
| `minimumDistance` 非平行 line/line | 无确定最近点对（相交/斜交的“最短距离”语义未在本切片定义） |
| `centerline` 第一实体非 point/line/circle/arc | 无 v1 稳定代表点 |
| `centerline` 第三 binding 非 construction line | 非 shared `twoEntitiesCenterline` 合法形态（parser 本来会拒绝；解析后损坏也跳过） |
| `angle` 平行/退化线（无交点）、非 line 实体 | 无角度顶点/射线 |
| `diameter`/`radius` 非 circle/arc；半径非正/非有限；arc 角度非法或零 sweep | 几何非法 |
| `arcLength` 非 arc；sweep 非法/零/非有限 | 几何非法 |
| `horizontal`/`vertical` 零轴向距离（锚点退化） | 尺寸线不可绘制 |
| 任意尺寸零距离/锚点重合（side 退化） | 不画退化标注 |
| binding 身份缺失 / vertex 不属于绑定 entity / 非有限 vertex nominal / 非有限几何 | 不画部分/假标注 |
| 非法平面帧（有限/非零/正交/右手系任一失败） | 整帧 fail-closed 返回空 |
| 未知 subfamily / 缺 `dimension` 对象 / 非 dimension 约束 | 非本切片 |

---

## 4. Driving / driven 与 nominal 语义

- `driving` 来自 v2 `dimension.driving`；本切片 **driving 与 driven 都投影 design nominal
  测量值**。v2 design read 没有 solved 状态，名义几何就是画出的设计事实；若名义几何与
  设计意图不一致（未求解），标签显示当前画出的名义值，而不是存储的 `dimension.nominal`
  数值——避免“标签数值与画出的几何不一致”的假显示。driven 不再需要 v1 的“存储值可能
  过期 → 回退存储值”逻辑；若无法由 nominal 测量则整条跳过（不 fallback）。
- v2 尺寸契约没有 expression 字段，故不产生 `ƒ` 前缀、不产生表达式气泡；`expressionText`
  恒 undefined。
- conicRho：shared parser 强制 `dimension.nominal.value === conic.geometry.rho`
  （single design fact）；显示读 `geometry.rho`（即画出的 conic 的 rho）。

---

## 5. 文本格式与 rho 小数位决定

- 复用 v1 `formatSketchDimensionValue`（十进制 half-up、去尾零）：
  - 长度/距离/半径/直径/弧长：2 位（`DIMENSION_LABEL_DECIMALS`）；
  - 角度：3 位（`ANGLE_DIMENSION_LABEL_DECIMALS`）+ `°`；
  - 半径 `R`、直径 `⌀`、弧长 `⌒` 前缀（viewer 无弧长专用注解 kind，本切片复用 radial；
    见 §6 限制）。
- `conicRho`：**4 位小数**（`CONIC_RHO_LABEL_DECIMALS = 4`）。rho 是严格 (0,1) 的无量纲比；
  4 位可在不冒充精确值的前提下区分 1/3（`ρ0.3333`）等常见值，且与长度 2 位/角度 3 位分开
  记录。已知边界：half-up 下 0.99999 会格式化为 `ρ1`（存储/设计事实仍 <1）；这是格式化
  边界，不改变 design 值，见 §9 风险 4。

---

## 6. 实现与接线

- 新增 `internal/sketch-v2-dimensions.ts`：
  1. 严格平面帧（非法 → `[]`）；
  2. 一次性索引 entity/vertex（不读 v1 DTO）；
  3. dimension constraints 按 canonical id 码元升序（副本排序，不改输入）；
  4. 每 subfamily 严格解析 binding → 名义测量值/锚点 → 世界系 annotation；
  5. 任一环节不可稳定解析 → 跳过该条（不影响其它尺寸）。
- 新增 `hooks/useSketchV2Dimensions.ts`：与 `useSketchV2ConstraintGlyphs` 同一模式
  （`useMemo` builder + 唯一 `SketchDimensionsDecoration` + `setAnnotations` 同步）。
- `PartStudioCanvas` 接线：`v2Active && showConstraintsForSketch`（与约束 glyph 同一
  “显示约束”门）。v1 `useSketchAnnotations` 的 `sketchActiveForDecorations && !v2Active`
  门保持不变；v2 active 时 v1 标注/尺寸编辑器不挂载 → 无双挂载/重复标注。
- 只读：无工具注册、无能力表变更、无 params/BIS 写入、无 solve/rebuild、无拾取/undo。
- 未新增独立 hook 单测：`useSketchV2Dimensions` 与既有 `useSketchV2ConstraintGlyphs`
  同构（同一 decoration 生命周期模式）；挂载门由既有 `PartStudioCanvas` v2 active
  用例覆盖（v1 annotations/editor/overlay 不挂载继续通过）。

### 弧长注解复用限制（显式）

viewer 目前只有 linear/radial/angular 三种 `SketchDimensionAnnotation`。本切片把
`arcLength` 投影为 radial：引线从圆心指向弧中点、标签在弧中点外侧。它不是 Onshape 的
曲线尺寸线（curved dimension line），但值/锚点方向正确；新增弧长专用 viewer kind 属于
渲染事实源变更，需另立切片与 live 证据，本切片不做。

### conicRho 引线限制（显式）

`conicRho` 用 radial 引线：原点在 conic 控制点、落点在 conic 中点（t=0.5）。viewer 会画
圆心十字，因此该十字在 rho 标注里表示“引线原点/控制点”，不是圆/弧圆心；这是复用既有
annotation kind 的显示选择，不改渲染事实源。

---

## 7. 测试与验证（实际计数）

| 验证 | 命令 | 结果 |
|---|---|---|
| 目标套件 | `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-dimensions.test.ts` | **1 file / 40 tests passed** |
| 相邻批 | `sketch-annotations` + `useSketchAnnotations` + `sketch-v2-constraint-glyphs` + `sketch-v2-display` + `sketch-v2-readsurface` + `sketch-conic-rho-dimension` + `sketch-v2-pick` + `sketch-elementary-constraints-v2` + `PartStudioCanvas` | **9 files / 271 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **229 files / 4057 tests passed**（切片前基线 228 files / 4017 tests；净增 1 file / 40 tests） |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | 通过（零错误零输出） |
| ESLint | 新增 3 文件 + `PartStudioCanvas.tsx` | 通过（零输出） |

覆盖点：

- 11 个 subfamily 的 binding→值/锚点/文本（`sketchToPlane` 为跳过断言）；
- horizontal/vertical 的轴向投影（未对齐名义点、零距离跳过）；
- minimumDistance 三种支持形态 + 非平行/circle 跳过 + `single-line-distance` form；
- angle acute/obtuse/directed 补角与射线翻转、3 位小数格式、平行/非 line 跳过；
- diameter/radius/arcLength 的圆心/弧中点锚点、`⌀`/`R`/`⌒` 文本、反向 sweep 等长；
- splinePoint 2 位 half-up、centerline 圆/平行线形态；
- conicRho 0.5/0.3/1/3 的 4 位格式、driven 同值、非 conic 目标跳过；
- driving/driven 同值且无 expressionText；
- 确定性排序（乱序输入同结果）、重复调用 byte-identical、输入设计无 mutation；
- 缺失 binding、非有限 vertex nominal、非有限半径、非法帧、未知 subfamily/缺 dimension、
  非 construction centerline（解析后损坏）→ 跳过；
- 严格 Front 帧局部 v → 世界 −z。

备注：web 全量运行期间 jsdom 打印一条既有
`HTMLCanvasElement.prototype.getContext` 未实现日志（`SketchEntityPicker` 测试噪声），
不影响测试结果（229 files / 4057 tests 全部通过）。

---

## 8. 本切片明确未做 / 后置

- 未做尺寸工具（创建/编辑/拖放/分支切换/驱动切换）与任何写路径；未改 C4 UI。
- 未接 viewer 尺寸拾取/双击编辑/命中测试——v2 尺寸标注只画，不选中；v1 尺寸编辑器在
  v2 active 时保持不挂载。
- 未新增 v2 尺寸标注的 live 视觉基线/像素对拍；未采样 Onshape 弧长/rho 标注的真实屏幕
  样式。弧长与 conicRho 的 radial 复用是既有 kind 下的显示选择（§6 限制）。
- 未运行 dev server、Playwright、隔离真栈 e2e；**无真栈/求解器验证**。所有值来自 design
  nominal，不宣称几何满足尺寸或已求解。
- 未改 viewer 源码、shared/RPC/契约、约束/创建工具、能力表、`docs/README.md`、V2 计划。
- 未宣称 C2/C13 完成、v1 退役、1:1、产品启用或 full。

---

## 9. 风险与未决

1. **nominal ≠ solved**：v2 design 无 solve 状态，标签是名义几何测量值；若名义几何不满足
   尺寸，标签显示画出的值而非设计意图值。本切片不提供 solve 正确性证据。
2. **horizontal/vertical 轴向投影**：未求解非对齐名义点被投影到轴向（第二点只保留轴向
   坐标），保证尺寸线方向与 Δx/Δy 文本一致；延长线只从投影点画出，不画真实第二点的
   连接段（既有 viewer linear 布局限制）。
3. **角度 branch 近似**：`acute`/`obtuse` 通过把第二射线关于交点翻转来表达补角；
   `directed` 只显示画出的 0..180° 射线夹角（未定义符号/大于 180° 的显示）。无 Onshape
   branch 的逐象限 live 对拍。
4. **rho 边界格式**：half-up 4 位下 0.99999 → `ρ1`；显示层边界情况，存储/设计值仍 <1。
   如需永不显示 1，应另立显示规则（不得改设计值）。
5. **弧长/rho 注解复用**：viewer 无弧长/rho 专用 kind，复用 radial 会在 conicRho 画圆心
   十字（表示引线原点）、弧长画直线引线而非曲线尺寸线；样式与 Onshape 不逐像素一致。
6. **形状覆盖窄于 parser**：parser 可表达但本切片跳过的形态（非 point/line 最短距离、
   非 line 角度、非 point/line/circle/arc centerline 等）需在写路径/live 证据扩展后再补。
7. **hook 单测缺口**：未新增 `useSketchV2Dimensions` 独立单测；由既有
   `PartStudioCanvas` v2 active 挂载门用例与全量回归覆盖，hook 与既有 glyph hook 同构。
8. **真栈后置**：无 v2 solver/undo/冷重开/重开/视觉证据；不宣称产品可用。

---

## 10. 文件

- 新增：
  - `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimensions.ts`
    （纯函数：11 subfamily 投影、nominal 测量、确定性排序、跳过规则）
  - `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchV2Dimensions.ts`
    （viewer `SketchDimensionsDecoration` 生命周期）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-dimensions.test.ts`
    （40 tests）
  - `docs/architecture/C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md`（本文档）
- 修改：
  - `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
    （新增 `useSketchV2Dimensions` 接线；v1/v2 门不变）
- 未改：viewer 源码、shared/RPC/schema/能力、约束工具/创建工具、C4 UI、
  `docs/README.md`、V2 计划。

---

## 11. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据；不宣称 C2/C13
完成或 1:1。

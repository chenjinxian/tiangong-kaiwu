# C2-W07 — v2 尺寸工具写路径（创建 driving 尺寸）证据（2026-12-09）

**状态：实现完成（web 单元切片、默认 off）；不是 C2 完成、不是 C13 完成、不是尺寸工具
产品启用、不是 v1 退役、不是 1:1 声明。Gate 不变（G0 NO-GO、G1 formal 0/15、Stage 1
未启动）。未 commit/push/publish。**

依据：v2 唯一前进路线；W-02/W-07。v2 尺寸的只读显示已由
`C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md` 覆盖；v2 约束写路径/平面拾取已由
C2-W06 覆盖。本切片把**单尺寸工具的写路径**接到 v2：创建驱动尺寸（`createConstraint`
+ `dimension`），默认 off，使 v2 草图可被尺寸约束/求解到 output eligible。编辑既有尺寸、
表达式、内联编辑/标注拾取、真栈/求解器证据均后置。

---

## 1. 范围与边界

| 边界 | 事实 |
|---|---|
| 分派 | 仅 **活动草图有严格解析的 v2 设计** + `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` 时进入 v2；否则 `v1`，v1 事件桥/`applyUpdate`/`applyConstraintValue` 逐字不变 |
| 工具面 | **单 toolId / 单工具类** `Sketch.Dimension`（`SketchDimensionTool`）；未新增注册、未改 ribbon、未改能力表；旧 `Sketch.Dimension.*` 槽工具保持 v1 |
| 拾取 | v2 plane-local 稳定 picker（复用 C2-W06 `pickSketchV2ConstraintTargetAt` + conic 采样命中包装）；只返回 canonical entityId/vertexId/role；不可解析身份 fail-closed 零写 |
| 提交 | 一次 `applyV2Edit` = 单个 `createConstraint`（`constraintKind:'dimension'` + `dimension:{subfamily,driving,nominal,branch?}`）；不写 v1/`updateSketchConstraint`、不写 params/BIS、不铸造持久 ID |
| 值输入 | 复用 v1 值弹窗（同一 `SketchValuePopup`/`SketchDimensionDialog` 外壳）；默认值 = design nominal 测量值；Enter 提交、ESC/取消零写；**首切片仅数值，表达式本地稳定拒绝**；服务端失败保留 picks/值可重试 |
| 事务 | `applyV2Edit` 既有三基点/严格解析/租约通道不变；本切片不新增 undo 状态机、不新增预览 |
| 显示 | 提交成功后由既有 `useSketchV2Dimensions`（design read 刷新）自动出现 nominal 标注；本切片不做标注拾取/双击编辑/拖放/放置持久化 |
| 契约 | 未改 shared/RPC/schema/能力表/显示投影/C3/C4/W-03/文档索引/V2 计划 |

---

## 2. 子族 → 工具推断 / binding / 值（本切片）

工具用 v1 单尺寸工具同一 8px 空白放置阈值区分「实体拾取」与「放置点击」。

| subfamily | 工具推断（拾取形态） | shared binding（本切片角色） | 名义测量（design fact） | value/UI |
|---|---|---|---|---|
| `horizontal` | 两个 vertex（≥1 个非 point 实体顶点）；按 \|Δx\| ≥ \|Δy\| 选主轴 | 2 × vertex，role `from`/`to`（顶点 ref 内 role 为结构 role） | 两 vertex nominal 的 \|Δx\| | mm；弹层 kind `distance` |
| `vertical` | 两个 vertex；\|Δx\| < \|Δy\| | 2 × vertex，role `from`/`to` | 两 vertex nominal 的 \|Δy\| | mm；`distance` |
| `minimumDistance` | ①两个 point 实体 vertex → point/point；②point 实体 vertex + line entity → point/line；③两条平行 line → line/line | 2 × entity，role `a`/`b`（point 实体 vertex 归一为其 owner point entity；line/arc 端点不“升级”为整曲线） | point 距 / 到无限直线垂距 / 平行线垂距 | mm；`distance`；显式 `minimumDistanceForm:'two-entities'` |
| `angle` | 两条**非平行** line；平行 line 归 minimumDistance | 2 × line entity，role `a`/`b` | 无限直线交点 + 远处端点的射线夹角（0..180°）；branch：≤90°→`acute`，否则 `obtuse` | 弹层显示度、提交契约弧度；kind `angle` |
| `diameter` | 单 circle + 放置点击 | 1 × circle entity，role `curve` | 2 × `geometry.radius` | mm；`diameter`（v1 单尺寸工具同口径：圆默认直径） |
| `radius` | 单 arc + 放置点击 | 1 × arc entity，role `curve` | `geometry.radius` | mm；`radius`（弧默认半径） |
| `conicRho` | 单 conic + 放置点击 | 1 × conic entity，role `rho` | 预填 `conic.geometry.rho`（设计事实；不发明 0.5） | 无量纲 ratio，严格 0<rho<1；弹层单位 `ratio`、禁用方向键 ±1 步进；kind `distance` + `v2.unitSuffix:'ratio'` |

决策说明：

1. **无单线长度子族**：shared `DIMENSION_SUBFAMILIES` 没有单线 length；工具在单 line +
   放置点击时提示「需要第二实体」并**保留该 line 拾取**（不是静默无操作）。两 vertex
   是 horizontal/vertical；`minimumDistance` 只按 shared `twoEntities` 绑定实体。
2. **主轴选择**：两 vertex 时按名义 |Δx| ≥ |Δy| 选 horizontal，否则 vertical（首切片
   无 UI 切换；登记为限制）。
3. **point 实体的归一**：point 实体拾取返回的是持久 vertex；`minimumDistance` 需要
   entity binding，因此仅当 owner kind=`point` 时归一为 owner entity（语义就是该点）。
   line/arc 端点/圆心不归一（避免把端点距离变成整曲线距离）。
4. **角色命名**：shared 只要求 role 是非空字符串，子族/形状由 parser 校验；本切片采用
   既有先例：horizontal/vertical `from`/`to`（shared RPC 测试）、minimumDistance/angle
   `a`/`b`（polygon angle 先例）、radius/diameter `curve`（约束工具曲线角色）、conicRho
   `rho`（SK-C13 先例）。
5. **angle branch 显式写入**：`dimension.branch` 恒存在（`acute`/`obtuse`），由画出的
   射线夹角决定；提交前用当前设计几何复验 branch（几何已被并发改动导致分类变化时
   fail-closed）。
6. **conicRho 单一事实**：预填取 `geometry.rho`；用户输入的新 rho 是驱动值，提交后由
   backend 在同一批次写 `conic.geometry.rho`（shared design parser 复验 nominal ==
   geometry.rho）。本切片不在前端保存第二份 rho 事实。
7. **值域**：长度 >0；角度 (0,π) 弧度（弹层按度输入并拒绝 ≥180°）；rho 严格 (0,1)
   （0/1/负数/非有限/≥1 均拒绝，稳定码 `web-sketch-dimension-v2/ratio-out-of-range`）。

---

## 3. 值弹窗 / 提交语义

- `SketchDimensionCandidate` 新增**可选** `v2` 段（`unitSuffix`/`steppable`/`commit`）；
  v1 候选不带该字段，v1 分支逐字不变。v2 候选的 `refs`/`entityIds` 为空（v2 身份在
  commit 闭包内以 canonical ID 复验）。
- 弹层确认时：若候选带 `v2` 且输入被判定为表达式（shared 求值成功或失败均不写）→
  本地稳定拒绝 `partStudio.sketch.dimension.v2.toasts.expressionUnsupported`，弹层保留。
  首切片不接受 `#var`/算术/科学计数法文本。
- 纯数值：`commit(value)` 收到**契约单位**（长度 mm / 角度 rad / rho unitless）；角度
  度→弧度换算仍由既有 `evaluateDimensionInput` 完成。
- 一次 `commit` = 一次 `applyV2Edit`；提交前重新解析可用性（editor/mode/design/写目标
  pin）、帧一致、拾取身份（entity 存在/非 external/kind 一致；vertex owner/role 一致）、
  槽形/几何与值域。任一失败零写。
- 服务端/传输失败：`commit` 返回本地化错误（含稳定码）；弹层保留输入值、工具保留满槽
  picks，Enter 重试同一值（✓ 按钮在错误态禁用是 v1 既有语义，Enter 仍可重试）。
- 成功：弹层关闭 → `dimensionPopupClosed` → 工具清空拾取并保持安装（v1 单尺寸工具
  W19 链式标注语义）；随后 design read 刷新，既有 v2 尺寸显示 hook 自动投影标注。
- 取消（ESC/×）与右键重选：零写。

---

## 4. 明确未做 / 后置

| 项 | 状态/原因 |
|---|---|
| `arcLength` | **未暴露**。私有 solver 对该子族的支持未在公开仓验证；工具把单 arc + 放置推断为 radius（v1 同口径）。不伪造 arcLength |
| `splinePoint` / `sketchToPlane` / `centerline` | 本切片后置（任务约定）；无工具推断/提交路径 |
| 表达式尺寸 | 契约没有 v2 dimension expression 字段；弹层本地稳定拒绝并登记 |
| 既有尺寸拾取/内联编辑/驱动↔从动/标注拖放/分支切换 | 后置；v2 标注仍只读显示，`SketchDimensionEditor` 在 v2 active 时不挂载 |
| 单线长度 | shared v2 无单线长度子族；工具提示需要第二实体 |
| line+端点形式的 horizontal/vertical | 本切片只做两 vertex 形式（shared `twoVertices`） |
| 非 point/line 的 minimumDistance、圆/弧“距离”、两圆/两弧 | 不伪造（显示切片同口径） |
| conicRho 的 Onshape live UX（创建/拖放/精度） | 未采 live；弹层为通用数值 UI，单位 ratio、无步进 |
| 真栈/求解器/undo/冷开/视觉基线/Playwright | **未运行**（任务禁止 dev server/Playwright/隔离真栈）；无 solver 正确性/几何满足尺寸声明 |
| CCB/能力账本/发布 | 未改、未发布；默认 off |
| 标注持久 placement | 不需要：显示 hook 由 design nominal 自动布局 |

---

## 5. 实现文件

- 新增：
  - `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimension-pick.ts`
    （v2 尺寸拾取：复用 C2-W06 约束 picker + conic 采样命中；顶点优先/稳定身份）
  - `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-dimension-v2-logic.ts`
    （可用性/分派、子族推断/测量/binding、值域、单次提交、失败/服务端文案）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-dimension-fixtures.ts`
    （可解析 v2 设计 fixture + fake system；非测试文件）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-dimension-pick.test.ts`（8 tests）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-dimension-logic.test.ts`（26 tests）
  - `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-dimension-tool.test.ts`（10 tests）
  - `luban-cad/apps/web/src/modules/part-studio/test/SketchValuePopup.v2.test.tsx`（7 tests）
  - `docs/architecture/C2-W07-DIMENSION-TOOLS-V2-EVIDENCE-2026-12-09.md`（本文档）
- 修改：
  - `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchDimensionTool.ts`
    （v2 分派/拾取/候选/提交闭包；v1 分支原样保留）
  - `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-tool-events.ts`
    （`SketchDimensionCandidate.v2?` 可选段 + 类型）
  - `luban-cad/apps/web/src/modules/part-studio/components/SketchValuePopup.tsx`
    （v2 commit 分支/表达式拒绝/单位覆盖/步进开关；v1 分支不变）
  - `luban-cad/apps/web/src/modules/part-studio/components/SketchDimensionDialog.tsx`
    （可选 `stepEnabled`，缺省 true；v1 行为不变）
  - `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json`
    （`partStudio.sketch.dimension.v2.*` 文案，zh/en 键奇偶）
- 未改：shared/RPC/schema/能力表、`sketch-v2-dimensions.ts`/`useSketchV2Dimensions`
  显示切片、C2 创建/约束/glyph、C3/C4/W-03、`docs/README.md`、V2 计划。

---

## 6. 测试与验证（实际计数）

| 验证 | 命令 | 结果 |
|---|---|---|
| 本切片 4 个测试文件 | `corepack pnpm@10 exec vitest run`（pick/logic/tool/popup-v2） | **4 files / 51 tests passed** |
| 相邻批（尺寸/约束/v2 显示/弹层） | pick+logic+tool+popup-v2 + `SketchValuePopup` + `SketchAddDimensionTool` + `sketch-dimension-tool` + `sketch-dimension-value` + `sketch-dimension-picker` + `sketch-dimension-expression` + `sketch-conic-rho-dimension` + `sketch-elementary-constraints-v2` + `sketch-v2-dimensions` | **13 files / 311 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **235 files / 4152 tests passed**（任务给定切片前基线 231 files / 4101 tests；净 +4 files / +51 tests） |
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | 通过（零输出） |
| ESLint | `corepack pnpm@10 lint`（全量 src/e2e） | 通过（零输出） |

覆盖点：

- v2 拾取：line/circle/arc/conic；顶点优先于 conic；point 实体持久 vertex；无 vertex 的
  point 实体 stable `unstable-identity`；阈值外 no-target；conic 控制点不伪造顶点。
- 子族推断/测量：horizontal（同轴/主轴选择）、vertical、minimumDistance（point/point、
  point/line、parallel line/line）、angle（acute 45°/obtuse 135° branch）、diameter
  （circle）、radius（arc）、conicRho（geo.rho 0.5）。
- 单拾取 + 放置：circle/arc/conic 完成；line 需第二实体（保留拾取）；vertex 清空；
  单拾取未放置 pending；重复拾取 invalid；非法组合 invariant。
- 提交：每个子族一次 `applyV2Edit` = 单个 `createConstraint`，binding/dimension 精确
  （subfamily/driving/nominal unit/branch/minimumDistanceForm/role）；v1
  `applyUpdate`/`applyConstraintValue` 零调用。
- 值域：长度 0/负/NaN/Infinity；角度 0/π/NaN/Infinity；rho 0/1/-0.1/1.5/NaN/Infinity
  → 稳定码 + 零写；rho 0.3 通过。
- 身份/帧/写目标：stale vertex/role/entity kind；帧偏移；活动草图切换；editor/mode/
  design 不可用 → 稳定失败零写；服务端失败原样返回（不伪成功）。
- 工具层：v1 design/editor off/editor shadow/mode off → v1（v1 line+放置 length 候选
  逐字回归：`refs/entityIds/measuredValue`、无 `v2`、无 `applyV2Edit`）；弹层等待期间
  画布点击被忽略；服务端失败保留 picks 可重试；成功/取消清空；写目标切换 → exitTool。
- 弹层层：纯数值确认 → v2 commit（角度度→rad、rho 无量纲）；表达式 `5*2` 本地拒绝；
  commit 失败保留值与弹层、Enter 重试；ESC/× 零提交；rho 单位 ratio + 方向键不步进。

备注：全量运行期间 jsdom 打印既有 `HTMLCanvasElement.prototype.getContext` 未实现日志
（`SketchEntityPicker` 测试噪声），不影响结果。

---

## 7. 风险与未决

1. **私有 solver 映射未验证**：本切片只证明 web 生成 shared 合法 `createConstraint`
   dimension 载荷；各子族在私有 backend/solver 的映射、support 与求解结果未在公开仓
   验证（未跑真栈）。`arcLength` 因此不暴露。
2. **角色名**：shared 只校验 role 非空；backend 若按 role 解释 binding，`curve`/`rho`
   等命名需 backend 对拍（本切片按既有先例选择）。
3. **angle branch/象限**：按无限直线交点 + 远处端点射线决定 acute/obtuse；无 Onshape
   live 象限/拖放/branch 切换对拍；`directed` 未由工具创建（polygon 先例仍有）。
4. **horizontal/vertical 主轴选择**：无 UI 切换（不能强制另一轴）；单线长度不可表达；
   line+端点形式未做。
5. **point 实体依赖持久 vertex**：无 vertex 行的 point 实体在拾取时稳定 fail-closed
   （不按坐标伪造身份），因此无法用这类 point 创建 minimumDistance。
6. **conic 命中**：64 段确定性采样折线距；无 live 命中容差/视觉基线。
7. **post-create 显示**：依赖 design read 刷新；本切片无真栈证据证明标注立即出现/
   数值与求解几何一致（显示仍按 nominal）。
8. **表达式/编辑后置**：v2 尺寸目前创建后不能在该工具内改值/切驱动；内联编辑器在 v2
   active 时不挂载。
9. **无 CCB/发布**：默认 off；未改能力账本/接口冻结/文档索引；不宣称 C2/C13/1:1。

---

## 8. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据；不宣称 C2/C13 完成、
v1 退役、产品启用或 1:1。

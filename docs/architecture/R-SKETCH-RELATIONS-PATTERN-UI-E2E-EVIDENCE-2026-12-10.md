# R-Sketch Relations v2 Linear/Circular Pattern Web UI 真栈 E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 relations ADR/
> CCB 批准、不是 Onshape 1:1、不是 release、不是 capability 翻转。** 未 commit /
> push / publish。真实用户数据未触碰；live 栈未停止/未改动；产品默认仍 off；只有
> 隔离测试栈与测试 Vite 构建开启 enforce 组合。Gate 不变：**G0 NO-GO、G1 formal
> 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
>
> **结论：** 同一代码/同一 flags 连续两跑 **run1 / run2 全绿**
> （expected 4 / unexpected 0 / flaky 0 / skipped 0，每跑 setup + 3 个 cell），
> 无 flake。真实生产 UI 路径 + 真实 worker 求解 + ACIS 原生 `getMassProperties`：
> - 生产 ribbon `sketchLinearPattern` + 生产 canvas gizmo：Ctrl+click 预选 4 条矩形
>   边（唯一选择权威 `store.canvas.selection`，拾取零写）；默认 direction 0°、
>   spacing 10 mm、count 3；一次 Enter = **恰一次 `applySketchEdit` 批次、恰一条
>   `createRelation` op**（`draftKey=sketchLinearPatternRelation`；载荷无
>   `createEntity`/`createConstraint`/`updateEntity`/`deleteEntity`/`mergeVertices`
>   独立副本 op）。设计账本恰 1 条 `linearPattern`、active 记录 index 1..2；
>   8 个生成实体全部 `origin:"relation"`、8 个生成共享顶点、14 条 constructor
>   生成约束（每个实例 dimension×2、fix、horizontal、parallel×2、perpendicular）。
>   `getSketchV2Output` 严格输出 **3 个 Region、面积各 4 mm²**；生产 FeatureDialog
>   自动全选 3 个 Region → 拉伸 5 mm 原生体积 **59.99999999999997 /
>   59.999999999999986 mm³**（解析 3×4×5=60；相对误差 **4.74e-16 / 2.37e-16**）。
> - 生产 ribbon `sketchCircularPattern`（同一 gizmo 的 v2 branch）：默认中心
>   (0,0)、整周 360°、count 3；一次 Enter = 一次 `applySketchEdit` / 一条
>   `createRelation`（`draftKey=sketchCircularPatternRelation`，
>   `equalSpacing:true` 持久化）；账本 active 记录 index 1..2；2 个生成圆实体
>   `origin:"relation"`、2 个生成共享顶点、4 条 constructor 生成约束
>   （每个实例 diameter dimension + fix）。`getSketchV2Output` **3 个 Region、面积
>   各 314.1592653589793 mm²（100π）**；拉伸 5 mm 原生体积
>   **4712.341948469012 mm³**（解析 1500π=4712.38898038469；相对误差
>   **9.980482484e-6** ≤ 1e-4）。
> - 两 cell 均验证：一次 Undo 撤销 extrude（体积 0）→ 再 Undo 撤销 pattern
>   （design+output 同步回退；输出回 **1 Region**：线性 4 mm² / 环形 100π mm²；
>   生产对话框恰 1 个 Region chip，即 20 mm³ / 500π mm³ 可重建，取消零
>   `applyFeatureOp`）→ Redo 恢复 pattern 再恢复 extrude（同一体积）。
> - 显式 flush + 整页导航冷开（新 per-session briefcase）：体积逐位一致、3 个
>   Region（同一组 Region ID）、同一 relation ID/生成实体/顶点/约束 StableId、
>   同一 design revision/hash、BIS 设计 JSON 账本与 output record（3 Region）保留。
> - 负例（seed 圆心恰在旋转中心）：生产 CenterCircle（r≈0.9485）后，用真实指针
>   把生产 gizmo 中心手柄从默认 (0,0) 拖到**与圆心落点逐位相同的画布像素**
>   （手柄位置残差 **0.0000 px**；两路径同一 `clientXY - canvasRect` +
>   ray-plane + `frame.toLocal` 数学）。Enter 在 **plan 阶段** fail-closed：产品
>   错误 toast 显式携带 `sketch/relation-invalid @ editRelations.instances` 与
>   “exactly overlaps a seed” 原因（priority=Error 10），**零 `applySketchEdit`、
>   零 legacy `updateSketch`**；设计 revision **2→2**、designHash 前后逐字相同、
>   无 `editRelations`、实体/约束不变；负例草图输出（本切片未约束 → unavailable /
>   0 Region）前后不变；feature/body/design aspect/output record 行不变。
>
> **诚实说明（开发迭代，不是最终 flake）：** 首轮开发运行在 linear cell 的第二条
> 边 hover 失败 —— 2×2 seed 在默认缩放下仅约 44 px，生产 h/v 尺寸标签覆盖了
> quarter-point 候选点（真实 picker 的 overlay 让位逻辑使 `data-hover-v2` 为空）。
> 修复仅在测试侧：预选前放大到 pad=3 mm，并把真实 picker hover 作为候选点
> oracle（每条曲线最多 17 个候选，逐个真实鼠标 move 验证后才点击）。修复后
> run1/run2 全绿；该开发失败证据保留且未从最终计数中抹去（见 §3/§7）。

---

## 1. 工件（仅新增测试与证据；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Spec | `luban-cad/apps/web/e2e/sketch-v2-pattern-relation.spec.ts` |
| Playwright config | `luban-cad/apps/web/playwright.sketch-v2-pattern-relation.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-pattern-relation.ps1` |
| e2e 类型检查 | `luban-cad/apps/web/tsconfig.e2e.json`（把本 config 纳入 include；唯一修改的既有文件） |
| 证据输出（仓外、脱敏） | `<temp>/r-sketch-relations-pattern-ui-20261210/evidence/{run1,run2}`（JSON、日志、截图、isolated-stack-flags、runner 环境）；开发失败证据 `<temp>/.../evidence/dev-fail-1-linear-hover` |
| 隔离栈 harness（私有仓 test-only，不提交；源码/证据留在私有仓） | 私有仓 canary harness `docs/canary/r-sketch-relations-pattern-ui-20261210/harness/`（`stack.mjs` + `docker-compose.yml`；与 Mirror harness 同形，独立 compose project/volumes/临时根） |

三个 cell（每个 cell 自建全新 B-model 文档；`setup` 只登录，跳过种子重置）：

1. `sketchLinearPattern relation: one createRelation batch; 3x4 mm^2 Regions -> 60
   mm^3; undo/redo/cold reopen`；
2. `sketchCircularPattern relation: one createRelation batch (equalSpacing);
   3x100pi mm^2 -> 1500pi mm^3; undo/redo/cold reopen`；
3. `seed-at-center circular attempt: stable sketch/relation-invalid toast, zero
   write, unchanged output`。

未修改产品 `src/**`、shared/RPC/契约、私有后端源码（私有 harness 仅 test-only 环境
配置）、能力注册表、`docs/README.md`、checkpoint/board/backlog/freeze/contracts。

---

## 2. 环境与命令

- **隔离栈**（与 live 完全隔离；两跑后已 `stop` + `cleanup`）：
  Hub **29910** / MS **29911** / WA **29912** / Azurite **29900-29902** /
  Postgres **29932** / Redis **29979** / Maildev **29925/29980**；
  Web Vite 测试服务器 **15326**（独立 server，`reuseExistingServer=false`；
  显式拒绝 Mirror e2e 的 15325）。与 live 5300/5301/5400-5403/10500-10502/1080
  不相交（运行前实测端口空闲）；未启动/停止/共享任何其它 canary 栈的镜像、网络或卷。
- **MS**：私有后端仓**当前工作树源码经 `tsx` 运行**（不是 `dist`、不是发布
  产物）；`@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其 `dist/`
  由同一工作树源码当次重建（`corepack pnpm@10 --filter @luban-cad/shared run build`）。
  宿主进程使用 canary 根下的独立 `USERPROFILE/APPDATA/LOCALAPPDATA`。
- **隔离 MS flags（仅测试；产品默认全 off）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_V2_RELATIONS` | **`on`**（P1-A Linear/Circular Pattern relation；产品默认 off） |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | **`on`**（一次 Undo 同时撤销 design+output；产品默认 off） |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |
  | `LUBAN_SOLVER_MODE` | `in-process`（隔离运行 pinned v1 求解运行时；v2 求解走 worker） |

- **Web 测试构建**（Vite `127.0.0.1:15326`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_SKETCH_V2_RELATIONS=enforce`、`VITE_E2E_HOOKS=true`、
  `VITE_B_MODEL_ENABLED=true`、`VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在
  push 边界前跑 Undo/Redo；冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持
  缺省 off：extrude 仍走 legacy `insertFeature` 行，仅携带 additive `regionRefs`，
  由私有 MS 在 `SKETCH_V2_FEATURE_CONSUME=on` 下消费。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-pattern-relation.ps1 `
      -OutDir <temp>/r-sketch-relations-pattern-ui-20261210/evidence/runN
  ```

  Runner 拒绝 live 端口与 15325；校验 `SKETCH_V2_CREATE=on`、
  `SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_OUTPUT_RPC=on`、
  `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、`SKETCH_V2_RELATIONS=on`、
  `SKETCH_V2_OUTPUT_UNDO_GROUP=on`；workers=1、retries=0（红即真红，无重试）。
- **正例 UI 路径（linear）**：`草图`→树 `Top` datum（自动 `createSketchV2`）→
  生产 `Sketch.Rectangle` 两点对角（≈2×2）→生产 `Sketch.Constraint.Fixed`
  矩形角点 →生产 `Sketch.Dimension` horizontal(A→B)=2 + vertical(B→C)=2
  （fully constrained，Region area=4）→ 放大后 **真实 Ctrl+click** 4 条矩形边
  （生产 `SketchV2EntityPicker` → `store.canvas.selection`）→ ribbon
  `sketchLinearPattern`（默认 0°/10 mm/3）→ **Enter** → 退出草图 → 生产 `拉伸`
  （v2 output enforce）自动全选 3 Region → 5 mm → `确认`。
- **正例 UI 路径（circular）**：同上建 v2 草图 → 生产 `Sketch.CenterCircle`
  center≈(30,0)、edge≈(40,0)（设计半径 10.02736）→ 生产 `Fixed` 圆心 → 生产
  `Sketch.Dimension` 驱动直径 20.05472→20（fully constrained，Region=100π）→
  **真实 Ctrl+click** 圆曲线 → ribbon `sketchCircularPattern`（默认中心 (0,0)、
  360°、3；`equalSpacing:true`）→ **Enter** → 退出草图 → 生产 `拉伸` 5 mm 全选
  3 Region。
- **负例 UI 路径**：v2 草图 → 生产 `CenterCircle` center≈(30,0)（r≈0.9485；不
  加约束）→ **真实 Ctrl+click** 圆曲线 → ribbon `sketchCircularPattern` → 真实
  指针拖动生产中心手柄到**圆心落点像素**（见 §5.3）→ Enter。

### 2.1 与原始 cell 2 的差异（诚实登记）

任务原文 cell 2 使用 2×2 矩形 seed。shared relation expansion 把 seed 内部约束
**原样复制**到旋转实例，包括方向敏感的 horizontal/vertical 约束与 h/v 尺寸
（SK-E08 未决语义）；120° 旋转后的矩形复制约束可能求解失败/错位。因此本 cell 按
协调指示改用**圆 seed**（生产 CenterCircle，Fix + driving diameter；复制约束
rotation-invariant），oracle 相应改为 3×100π mm² / 1500π mm³。矩形 seed 的环形
阵列未运行，登记为 SK-E08 开放缺口，而不是被掩盖。

负例的“旋转中心”是**生产 gizmo 的中心手柄**（被真实指针拖到 seed 圆心落点），
不是 sketch datum 原点坐标 (0,0)：真实工具像素落点无法与默认 nominal (0,0)
逐位相等，而 shared 的精确重合门是几何键逐字相等（半径值不参与），所以本负例以
“seed 圆心 = 生产 rotation center”为准。seed 半径 ≈0.9485 mm 是同一次真实像素
落点的结果；圆心重合经 gizmo 中心手柄位置验证（残差 0.0000 px）与只读生产计划
探针双重确认（见 §4.3/§5.3）。

---

## 3. 运行统计（run1 / run2）

同一代码与 flags；每跑均为 setup + 3 个 cell。另有一次**开发失败**运行
（`dev-fail-1-linear-hover`，linear cell 第二边 hover 被尺寸标签拦截）保留证据，
不计入最终 clean 计数。

| 指标 | run1 | run2 |
|---|---|---|
| setup（登录；跳过种子重置） | PASS（0.97 s） | PASS（1.17 s） |
| 正例 Linear Pattern cell | **PASS（37.7 s）** | **PASS（38.0 s）** |
| 正例 Circular Pattern cell | **PASS（32.1 s）** | **PASS（31.8 s）** |
| 负例 seed-at-center cell | **PASS（15.7 s）** | **PASS（16.0 s）** |
| expected / unexpected / flaky / skipped | 4 / 0 / 0 / 0 | 4 / 0 / 0 / 0 |
| JSON stats duration（含 setup） | 91.4 s | 91.7 s |

连续两跑全绿，**无 flake**。每跑每 cell 使用新的项目名/文档（含运行时间戳），
互不污染；冷开通过显式 flush + 整页导航建立新的 per-session briefcase。

---

## 4. 实际观测

### 4.1 正例 Linear Pattern → 3×4 mm² → 60 mm³ → undo/redo/冷开

真实 UI 路径见 §2。运行事实（run1 / run2）：

| 事实 | 实测 |
|---|---|
| Seed 草图 | 生产 `Sketch.Rectangle`；首绘尺寸读数 2.06306 → 驱动 2；角点 Fix；约束集合含 6 条结构约束 + fix + dimension×2；solved Region area=4 mm²；seed Region ID run1 `lbid_3bd23ce6…`、run2 `lbid_bda82513…` |
| Seed 设计角点（驱动后） | A(-1.06710,-0.99596)、B(0.99596,-0.99596)、C(0.99596,1.06710)、D(-1.06710,1.06710)（fixed A + 2×2 dims；设计几何不强制以原点对称，area 精确 4） |
| 预选 | 4 次真实 Ctrl+click（page 坐标 run1 `(758,459) (834,383) (758,307) (682,383)`；run2 相同 `(758,459) (834,383) (758,307) (682,383)`；view 坐标 run1 `(522,382.5) (597.5,307) (522,231.5) (446.5,307)`）；`store.canvas.selection` 恰 4 条 `sketchV2Entity`（`sketchPart:"curve"`，无 v1 数字 id）；预选期间 **零 `applySketchEdit` / 零 `updateSketch`** |
| Gizmo | 生产 ribbon `sketchLinearPattern`；`sketch-pattern-count` 显示 `3x`、`sketch-pattern-spacing` 显示 `10`；direction 0° |
| Pattern 提交 | 恰 **1 次 `applySketchEdit`**（预选零 RPC）；载荷恰含 `createRelation` + `draftKey=sketchLinearPatternRelation`，**无** `createEntity`/`createConstraint`/`updateEntity`/`deleteEntity`/`mergeVertices`；无 `missing-id-map` toast |
| 关系账本 | 1 条 `kind:"linearPattern"`；`id` canonical `lbid_`（run1 `lbid_c2b03c11…`、run2 `lbid_f347ef0e…`）；`direction={kind:"angle",angleRad:0}`、`distance:10`、`count:3`；`instances` 恰 2 条 `index 1..2`、`state:"active"`、`instanceKey=<relationId>:<index>`、seed=4 条矩形边（设计序） |
| 生成物 | 8 个生成实体全部 `origin:"relation"`、kind line、无 `externalRefId`；8 个生成共享顶点；14 条生成约束 `origin:"constructor"`、`groupId=instanceKey`：dimension×4、fix×2、horizontal×2、parallel×4、perpendicular×2；无孤儿 relation 实体 |
| 变换 oracle | 每个实例 4 条生成线的端点 = seed 线端点按 `i×10 mm` 沿 +X 平移（残差 ≤1e-6） |
| 严格输出 | **3 个 Region、area 各 4 mm²**；`solveStatus=solved`、`outputEligible=true`；signature 互异；**pattern 前 seed Region ID 保留**（两跑均在 3 个 Region 列表中）；`outputRev=6` |
| BIS | `SketchDesign.DefinitionJson` 含同一 relation 账本与 8 个 `origin:"relation"` 实体；`SketchOutputRecord` `outputEligible=true` 且 3 Region |
| Extrude 20 → 60 | 生产 FeatureDialog 自动全选 3 个 Region chip（`data-region-id` 集合 = 3 个严格输出 Region ID，`data-region-sketch-revision=6`）；深度 5；恰 1 次 `applyFeatureOp`；原生体积 run1 **59.99999999999997 mm³**（rel 4.74e-16）、run2 **59.999999999999986 mm³**（rel 2.37e-16）；mass entries=1、body=1 |
| 落库载荷 | `Feature.Params.regionRefs` 恰 3 条：`kind:"region"`、`refVersion:2`、`paramsVersion:2`、canonical `sketchId`、`regionId`、`sketchRevision=6`、`designHash` 全 pin；**无** legacy `regions` |
| Undo #1（extrude） | 体积 **0**（两跑）；extrude 特征行消失；BIS `BodySolid` 行回到初始 schema 行数（1，1.0.5 init body 零体积）；pattern 账本仍在 |
| Undo #2（pattern） | design+output 同步回退：`editRelations` 消失、生成实体归零、输出回 **1 Region**（seed Region ID）、area=4、`solved`、`outputEligible=true`、设计 rev **5**；BIS design JSON 账本消失、output record 回 1 Region |
| 20 mm³ 可重建 | Undo #2 后生产 `拉伸` 对话框恰 **1 个 Region chip**（= seed Region ID）；取消零 `applyFeatureOp`（2×2×5 = 20 mm³ 可重建） |
| Redo | Redo #1 恢复 pattern（同一 relation ID/生成实体/顶点/约束 ID、同一 3 Region ID 集合）；Redo #2 恢复 extrude → 体积与 extents 前一致 |
| 冷开 | 显式 flush + 整页导航 + 新 per-session briefcase：体积逐位一致；3 Region（同一组 Region ID）；同一 relation ID、seed 集、生成实体/顶点/约束 StableId；同一 `sketchRevision=6`/`designHash`；feature tree = 1 extrude + 1 sketch；BIS 设计 JSON 账本 + output record（3 Region）保留 |

传输计数（正例 linear，每跑）：`createSketchV2=1`、`applySketchEdit=5`
（矩形 1、角点 fix 1、尺寸 2、pattern 1）、`applyFeatureOp=1`。

### 4.2 正例 Circular Pattern → 3×100π mm² → 1500π mm³ → undo/redo/冷开

| 事实 | 实测 |
|---|---|
| Seed 草图 | 生产 `Sketch.CenterCircle`；设计圆心 run1/run2 `(29.98631921824104, 0)`、设计半径 `10.02736156351791`；生产 `Fixed` 圆心；驱动直径读数 20.05472 → 20；solved Region area=314.1592653589793（100π）；seed Region ID run1 `lbid_8ff520ef…`、run2 `lbid_67e742a4…` |
| 预选 | 1 次真实 Ctrl+click（page `(536,383)`；view `(300,307)`）；`store.canvas.selection` 恰 1 条 `sketchV2Entity`；零写 |
| Gizmo | 生产 ribbon `sketchCircularPattern`；`sketch-pattern-count` 显示 `3x`、`sketch-pattern-angle` 显示 `360°` |
| 关系参数 | `center={kind:"nominal",point:{x:0,y:0}}`、`angle=6.283185307179586`、`count=3`、`equalSpacing:true`（持久化设计 JSON 亦为 true） |
| Pattern 提交 | 恰 1 次 `applySketchEdit` / 一条 `createRelation`（`draftKey=sketchCircularPatternRelation`；无独立副本 op；无 `missing-id-map`），`relationId` run1 `lbid_387898d7…`、run2 `lbid_c459a69a…` |
| 账本/生成物 | 2 条 active 记录 index 1..2；2 个生成圆实体 `origin:"relation"`、2 个生成共享顶点、4 条生成约束（每个实例 diameter dimension + fix，`groupId=instanceKey`）；生成圆半径保持、圆心 = seed 圆心按 120°/240° 绕 (0,0) 旋转（半径残差 ≤1e-6，圆心残差 ≤1e-6） |
| 严格输出 | **3 个 Region、area 各 314.1592653589793 mm²**；`solved`、`outputEligible=true`；seed Region ID 保留；`outputRev=5` |
| Extrude | 自动全选 3 个 Region chip（`sketchRevision=5`）；深度 5；1 次 `applyFeatureOp`；原生体积 run1/run2 **4712.341948469012 mm³**（解析 1500π=4712.38898038469；相对误差 **9.980482484e-6**，在记录的 1e-4 内）；mass entries=1、body=1 |
| Undo #1 | 体积 **0**；extrude 行消失；body 行回到初始 schema 行数 |
| Undo #2 | `editRelations` 消失、生成实体归零、输出回 **1 Region**（seed Region ID）、area=314.1592653589793、rev **4** |
| 500π 可重建 | Undo #2 后对话框恰 1 个 Region chip；取消零 `applyFeatureOp`（100π×5 = 500π mm³ 可重建） |
| Redo | Redo #1 恢复同一 relation ID/生成 ID/3 Region ID；Redo #2 恢复 extrude → 同一体积 |
| 冷开 | 体积逐位一致；3 Region（同一组 ID）；同一 relation ID/生成实体/顶点/约束 StableId；同一 rev 5/hash；BIS 账本 + output record 保留 |

传输计数（正例 circular，每跑）：`createSketchV2=1`、`applySketchEdit=4`
（圆 1、fix 1、diameter 1、pattern 1）、`applyFeatureOp=1`。

### 4.3 负例：seed 圆心恰在旋转中心 → plan fail-closed、零写、输出不变

| 事实 | 实测（run1 / run2） |
|---|---|
| 构造 | 生产 `CenterCircle` 圆心设计 `(30.0257328990228, 0)`、半径 `0.948534201954395`（由 `(30,0)→(31,0)` 的真实像素落点）；预选 page `(737,383)`；未加 Fix/尺寸（本负例不需要 fully constrained） |
| 中心重合 | gizmo 中心手柄 page 初始 `(307.828,383)`（默认 (0,0)）→ 真实指针拖动到**圆心落点像素** `(751,383)`；拖后手柄位置 `(751,383)`，**残差 0.0000 px**（两跑） |
| 拖拽零写 | 启动 pattern + 拖拽期间 `applySketchEdit` delta=0；设计 revision/hash 不变 |
| 预 Enter 只读计划探针 | 生产 `planSketchV2PatternRelation`（页面内模块，零 RPC）以设计圆心为 nominal center 计划：`{ok:false, code:"sketch/relation-invalid", path:"editRelations.instances", message:"pattern-generated geometry exactly overlaps a seed or another generated entity"}`（两跑） |
| Enter toast | `草图编辑失败（sketch/relation-invalid @ editRelations.instances）：pattern-generated geometry exactly overlaps a seed or another generated entity`；priority=**10（Error）**（页面 notification spy 捕获，两跑） |
| 零写 | 尝试期间 **`applySketchEdit` delta=0**、**legacy `updateSketch` delta=0**；`editRelations` 不存在；设计 revision **2→2**、designHash 前后逐字相同（run1 `sha256:0474aef2…`、run2 `sha256:026cab29…`）；实体/约束数量不变 |
| 输出不变 | 负例草图本切片未约束：output `kind=unavailable`、0 Region（area 列表空），前后完全相同 |
| BIS 不变 | feature/body 行数不变；`SketchDesign` aspect 行逐字相同；`SketchOutputRecord` 行逐字相同；无 v1 独立副本 |

> 注：运行容器日志中文 toast 文本在控制台可能显示为乱码；spec 断言的稳定子串是
> ASCII 的 `sketch/relation-invalid`、`editRelations.instances` 与
> `exactly overlaps a seed`（两跑一致）。

---

## 5. 交互观察 / 风险

1. **Linear seed 的尺寸标签遮挡（开发迭代已处理）**：2×2 矩形在默认 pad=20
   视图下仅约 44 px；生产 h/v 尺寸标签与约束 glyph 覆盖了边的 quarter-point，
   picker 的 overlay 让位使第二次 hover 得到空 `data-hover-v2`（首轮开发运行
   在第二边失败并保留证据）。测试侧修复：预选前放大到 pad=3 mm（边约 250 px），
   并改为“每条曲线最多 17 个 production-hit 候选 → 逐个真实鼠标 move → 用真实
   picker hover 命中后才点击”。修复后两跑均在相同 page 坐标预选成功。该现象按
   测试交互观察登记，不据此宣称产品选择缺陷（用户可自行缩放/点选其它位置）。
2. **选择回显前缀**：line 的原始 pick 是 `curve:`，写入 `store.canvas.selection`
   后 `sketchPart:"curve"` 在 picker 上回显为 `entity:<sketch>:<lbid>`；身份以
   canonical `lbid_` 为准（与 v2-display 证据同口径），spec 同时断言 store 条目
   `sketchPart:"curve"` 且无 v1 数字 id。
3. **负例中心拖拽的确定性**：iTwin 工具事件与 gizmo 拖拽都把光标解析为
   `clientXY - canvas.getBoundingClientRect()`，随后调用同一
   `intersectViewRayWithPlane` + `frame.toLocal`；在同一相机/帧下同像素落点得到
   逐位相同的设计局部点。实测中心手柄拖后位置与圆心投影残差 **0.0000 px**
   （两跑）。Spec 仍在 Enter 前做两重保护：(a) 手柄位置残差 >0.05 px 即失败；
   (b) 用设计圆心跑只读生产计划探针，非 `sketch/relation-invalid` 即失败；两者
   都通过才按 Enter，避免在未确认重合时意外提交有效 pattern。
4. **负例草图输出为 unavailable**：本负例只验证 fail-closed 与零写，seed 未加
   约束，因此输出前后都是 `unavailable` / 0 Region；不把“区域不变”夸大为
   “已解区域不变”。
5. **原生体积与解析值的小差**：circle seed 的拉伸体积为
   `4712.341948469012`，比 1500π 低约 **9.98e-6** 相对误差（ACIS 对已解圆轮廓的
   实体体积与解析圆柱的差异）；在记录的 `1e-4` 容差内，未隐藏。
6. **冷开 Vite WS 噪声**：整页导航 abort WebSocket 时 Vite dev server 打印
   `ws proxy socket error: ECONNRESET/ECONNABORTED`；不影响任何断言（两跑全绿），
   仅记录为测试环境噪声。
7. **开发失败证据**：`dev-fail-1-linear-hover` 保留在仓外证据目录（线性 cell
   第二边 hover 拦截）；最终计数只含修复后的 run1/run2，但该失败不被抹去。

---

## 6. 已知缺口（诚实登记）

1. **仅创建**：`updateRelation`/`deleteRelation`/`skipRelationInstance`、pattern
   编辑 UI、count/seed 变更后的账本交互均未覆盖。
2. **Gizmo 未暴露的参数**：second direction（builder 支持，本 spec 未改 count）、
   `centered`（shared 仍拒绝 true）、partial angle / reverse 开关、
   `equalSpacing=false` 部分角路径均未做 UI e2e。
3. **Circular 的矩形 seed（SK-E08）**：shared 原样复制 seed 内部方向敏感
   h/v 约束/尺寸；旋转矩形复制约束可能求解失败。本证据改用圆 seed（见 §2.1），
   矩形 seed 的环形阵列登记为开放缺口，未运行、未宣称。
4. **求解器语义**：生成约束是几何副本，不是 solver-level relation；旋转/镜像
   实例上的方向敏感约束语义、拖动传播、驱动/从动尺寸、实例上再加约束未实现/
   未验证；本 spec 只依赖 fully constrained seed + 复制 constraint 的静态解。
5. **无 visual baseline**：截图仅作 run-local 证据，不是像素基线；无外观/图层/
   glyph 定位断言。
6. **无多用户/ACL/真栈 push-checkpoint 边界**：只跑单写者；不验证
   X-15 push/checkpoint 长期历史或跨会话并发。
7. **非 Onshape 1:1**：本证据不宣称 pattern 交互/参数与 Onshape 完全对齐。
8. **产品默认仍 off**：`VITE_SKETCH_V2_RELATIONS` / `SKETCH_V2_RELATIONS` /
   `SKETCH_V2_OUTPUT_UNDO_GROUP` 仅在隔离测试栈/测试构建开启；无能力账本/README/
   index 更新；无 CCB/release。

---

## 7. 清理与非干扰验证

- **Pattern 隔离栈**：`stack.mjs stop`（仅本 harness 记录的 Hub/WA/MS host pid）→
  `compose down -v`（仅 compose project
  `r-sketch-relations-pattern-ui-canary`）→ `cleanup`。容器/卷清单 diff 仅显示
  删除本 pattern 的 4 个容器（azurite/maildev/postgres/redis）与 3 个卷；
  **live 9 个 `tiangong-kaiwu-release-*` / `luban-bff` 容器名称与镜像逐行不变**。
- 端口：29900-29902/29910-29912/29925/29932/29979/29980 与 **15326/15325** 均无
  LISTENING；live 5301/5400/5402/10500 保持原状。
- 未启动/停止/共享任何其它 canary 栈；本 runner 只启动自身 Vite（15326），本
  harness 只管理自身 compose project 与自身 host pid。
- `playwright/.auth/session.json` 在每跑后恢复为运行前字节；证据目录
  （run1/run2 + dev-fail）保留；临时 env/state/logs/profile/ms-cache 已删除。
- 未 commit / push / publish；未改产品 `src/**`、shared/RPC/契约、私有后端源码、
  README/checkpoint/board/backlog/freeze/contracts。

---

## 8. 不宣称

- 不宣称 relations ADR/CCB 已批准、Pattern 能力 full/1:1、relation 产品可用；
  产品默认仍 off。
- 不宣称编辑/删除/skip、second direction、centered、partial angle/reverse、
  矩形 seed 环形阵列（SK-E08）、solver 传播、RegionRef 重 pin、多用户/ACL、
  push/checkpoint 边界或视觉基线已完成；本证据只覆盖创建 + 一次 Undo/Redo +
  一次冷开 + 一个 seed-at-center 负例（线性 + 环形）。
- 不宣称 Gate/Stage/能力账本/release 改变：G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。

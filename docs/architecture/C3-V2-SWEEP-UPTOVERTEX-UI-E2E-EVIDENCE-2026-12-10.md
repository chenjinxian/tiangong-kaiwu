# C3 v2 Sweep / Extrude upToVertex / Loft Web UI 真栈 E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 C3/v2 完成、
> 不是 CCB 批准、不是 Onshape 1:1、不是 release。** 未 commit / push / publish。
> 真实用户数据未触碰；live 栈未停止/未改动。产品默认仍 off；只有隔离测试栈与
> 测试 Vite 构建开启 enforce 组合。Gate 不变：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
>
> **结论：** 同一代码/同一 flags 连续三跑 **run21 / run22 / run23 全绿**
> （expected 4 / unexpected 0 / flaky 0 / skipped 0，每跑 setup + 3 个 cell）。
> 真实生产 UI 路径 + 真实 worker 求解 + ACIS 原生 `getMassProperties` 实测：
> - Sweep：10×10 轮廓 Region × 精确 5 mm v2 路径线 → **500 mm³**（三跑逐位 500，
>   相对误差 0）；一次 Undo → **0**，一次 Redo → **500**，冷开 → **500**；
>   载荷含 `profileRegionRefs`（恰 1 条全 pin）+ `pathRefV2`（canonical
>   sketchId/entityId），无 legacy 面域回退。
> - UpToVertex：cPlane（Top + 偏移 5 mm）上 v2 直线端点世界 z=5，生产 Extrude
>   对话框目标候选 **7/7 全部来自严格 output**（无 legacy 数字候选），提交恰一
>   `endVertexRefV2`（无 legacy `endVertexRef`）→ **500 mm³**（0 / 2.27e-16）；
>   Undo → 100（1 mm 基板）、Redo → 500，冷开 → **500**。
> - Loft：**偏移平面 UI 可用**（生产 CPlaneDialog：参考 Top + 偏移 10 mm）；
>   两个有序 v2 10×10 截面 → **1000 mm³**（1000.0000000000002 / 1000 / 1000；
>   相对误差 2.27e-16 / 0 / 0），`sectionRefs` 有序且无 legacy `sketchIds`；
>   Undo → 0，Redo 与冷开逐位一致。
> - 负例均就地 fail-closed、零 `applyFeatureOp`、体积不变：Sweep 缺显式
>   Region → `web-sketch-v2-output/sweep-profile-selection-invalid`（确认禁用，
>   500 不变）；UpToVertex under-constrained 目标 → `web-sketch-v2-output/
>   output-unavailable` + `under-constrained`（确认禁用，500 不变）。

---

## 1. 工件（仅新增；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Spec | `luban-cad/apps/web/e2e/sketch-v2-sweep-uptovertex.spec.ts` |
| Playwright config | `luban-cad/apps/web/playwright.sketch-v2-sweep-uptovertex.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-sweep-uptovertex.ps1` |
| 证据输出（仓外、脱敏） | `<temp>/c3-v2-sweep-uv-web-20261210/evidence/run21..23`（JSON、日志、截图、flags、runner 环境） |
| 隔离栈 harness（私有仓 test-only，不提交；源码/证据留在私有仓） | 私有仓 canary harness（`docs/canary/c3-v2-sweep-uv-web-20261210/harness/`，工具体为 `stack.mjs` + `docker-compose.yml`） |

三个 cell（每个 cell 自建一个全新 B-model 文档）：
1. `C3 v2 Sweep ... 500 mm^3; missing-Region fail-closed; undo/redo/cold reopen`；
2. `C3 v2 Extrude upToVertex ... 500 mm^3; candidates only from output;
   under-constrained fail-closed`；
3. `C3 v2 Loft ... 1000 mm^3; undo/redo/cold reopen`。

未修改 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
`docs/README.md` 或其他架构总表/冻结文件。

---

## 2. 环境与命令

- **隔离栈**（与 live 完全隔离；三跑后已 `stop` + `compose down -v`）：
  Hub **29910** / MS **29911** / WA **29912** / Azurite **29900-29902** /
  Postgres **29932** / Redis **29979** / Maildev **29925/29980**；
  Web Vite 测试服务器 **15320**（独立 server，`reuseExistingServer=false`）。
  与 live 5300/5301/5400/5401/5402/5403/10500-10502/1080 及既有
  291xx/295xx/297xx canary 均不相交。
- **MS**：私有后端仓 **当前工作树源码经 `tsx` 运行**（不是 `dist`、不是发布
  产物）；`@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其
  `dist/` 由同一 1.0.5 源码构建（无二次改动）。宿主进程使用 canary 根下的
  独立 `USERPROFILE/APPDATA/LOCALAPPDATA`，不共享 live 进程缓存。
- **隔离 MS flags（仅测试；产品默认全 off）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` / `SKETCH_V2_OUTPUT_UNDO_GROUP` | `enforce` / `off` |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |

- **Web 测试构建**（Vite `127.0.0.1:15320`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`、
  `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在 push 边界前跑
  Undo/Redo；冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持缺省 off：
  sweep/upToVertex/loft 创建仍走 legacy `insertFeature` 行，仅携带 additive v2
  params，由私有 MS 在 `SKETCH_V2_FEATURE_CONSUME=on` 下消费。
- **文档/草图来源**：每个 cell 通过产品解析器首次打开一个全新 B-model 文档
  （当前 1.0.5 schema + init BodySolid），**所有草图均由生产 SketchDialog /
  `createSketchV2` 创建**，所有约束/尺寸由生产草图工具在真实画布数据点创建，
  所有特征由生产 FeatureDialog / `applyFeatureOp` 提交。
  **为什么不用 hole 黄金参考的预置 1.0.5 fixture**：C3 `upToVertex` 候选探针对
  **每一张草图行**读取严格 `getSketchV2Output`，任一 v2 草图没有可消费 output
  即整次候选 fail-closed（产品既有语义）。黄金 fixture 预置的空 v2 草图没有
  `SketchOutputRecord`，因此会被产品正确 fail-closed；本 spec 改用产品自身
  创建的全新文档（全部草图都有严格 output），不是对产品行为的绕过或放宽。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-sweep-uptovertex.ps1 `
      -OutDir <temp>/c3-v2-sweep-uv-web-20261210/evidence/run21
  ```

  Runner 拒绝 live 端口；校验 fixture 不参与；如提供 `SKETCH_V2_STACK_STATE`
  则强制要求隔离 MS `SKETCH_V2_CREATE=on`、`SKETCH_V2_FEATURE_CONSUME=on`、
  `SKETCH_V2_OUTPUT_RPC=on`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`。
  workers=1、retries=0（红即真红，无重试）。
- **清理**：`stack.mjs stop`（宿主 Hub/WA/MS 进程 + `compose down -v`）。验证：
  29900-29932/29979/29980/29910-29912 与 15320 无 LISTENING；canary 容器/卷
  已删除；live 9 个容器（`luban-bff` + `tiangong-kaiwu-release-*`）名称与镜像
  与运行前一致；本机 live 栈未被停止/重启。

---

## 3. 运行统计（run21 / run22 / run23）

同一代码与 flags；每跑均为 setup + 3 个 cell。

| 指标 | run21 | run22 | run23 |
|---|---|---|---|
| setup（登录；跳种子重置） | PASS（0.8 s） | PASS（1.1 s） | PASS（1.0 s） |
| Sweep cell | **PASS（43.5 s）** | **PASS（44.5 s）** | **PASS（43.2 s）** |
| UpToVertex cell | **PASS（43.9 s）** | **PASS（43.8 s）** | **PASS（43.8 s）** |
| Loft cell | **PASS（42.3 s）** | **PASS（41.8 s）** | **PASS（41.8 s）** |
| expected / unexpected / flaky / skipped | 4 / 0 / 0 / 0 | 4 / 0 / 0 / 0 | 4 / 0 / 0 / 0 |
| 总时长 | 2.3 m | 2.3 m | 2.2 m |

连续三跑全绿，**无 flake**。每跑每 cell 使用新的项目名/文档（含运行时间戳），
互不污染；冷开通过显式 flush + 整页导航建立新的 per-session briefcase。

---

## 4. 实际观测

### 4.1 Sweep（run21/22/23 实测；体积逐位一致）

真实 UI 路径：`草图` → 树 `Top` datum（自动 `createSketchV2`）→ 生产
`Sketch.Rectangle` 两点对角 → `Sketch.Constraint.Fixed` 中心点 →
`Sketch.Dimension` horizontal(A→B)=10 + vertical(B→C)=10（fully constrained；
Region area=100）→ 退出草图；`草图` → 树 `Right` datum（YZ）→ 生产
`Sketch.Line` 两点画线 → `Sketch.Constraint.Fixed` 起点 → 生产
`Sketch.Constraint.Vertical`（线实体）→ `Sketch.Dimension` vertical(A→B)=5
（fully constrained）→ 退出草图；生产 `扫掠` 对话框：轮廓=矩形草图、路径=
直线草图、轮廓区域下拉恰 1 项（来自 output）、路径线下拉恰 1 项（canonical
`entityId`）→ `确认`。

| 事实 | 实测（三跑） |
|---|---|
| 轮廓草图 | 5 实体 / 9 约束；`solveStatus=solved`；Region **area=100 mm²**；RegionId canonical `lbid_`；authored 边长实测 `10.07818` → 尺寸驱动 10 |
| 路径草图 | authored 长度 `4.954397394136809` → **solved output 长度 5（精确）**、solved local dx=0；约束 `dimension,fix,vertical`；垂直驱动尺寸名义值 5 |
| Sweep 体积 | **500 / 500 / 500 mm³**（解析 10×10×5=500；相对误差 **0**） |
| Undo / Redo | Undo → **0**（特征与 body 移除）；Redo → **500** |
| 冷开 | **500**（与 Redo 逐位一致，rel 1e-9 断言）；sweep 行与两张草图行保留 |
| 载荷（BIS `Feature.Params`） | `profileRegionRefs` 恰 1 条：`kind:"region"`、`refVersion:2`、`paramsVersion:2`、canonical `sketchId`/`regionId`/`signature`/`sketchRevision`/`designHash` 全 pin；`pathRefV2:{sketchId:<canonical>,entityId:<canonical line>}`；legacy `profileSketchId`/`pathSketchId` 仍为草图元素 id；**无** legacy `regions` 键 |
| 冷开后载荷 | `profileRegionRefs[0].regionId` 与 `pathRefV2.entityId` 逐字保留 |
| 负例（body 存在时） | 只选轮廓草图+路径草图、**不选**轮廓 Region → 就地
`web-sketch-v2-output/sweep-profile-selection-invalid`、`确认` 禁用、零
`applyFeatureOp`、体积保持 **500** |

### 4.2 Extrude upToVertex（run21/22/23 实测）

真实 UI 路径：生产 `平面`（CPlaneDialog：参考 **Top** + 偏移 **5 mm**）→
生产解析器/草图对话框在该 cPlane 上 `createSketchV2` → `Sketch.Line` 两点 →
`Sketch.Constraint.Fixed` 两个端点（fully constrained；端点世界 z=5）→ 退出；
`草图` → `Top` → 矩形 10×10 + Fix + h/v 尺寸 → 退出；生产 `拉伸`（blind 1 mm）
→ `拉伸 1` = 100 mm³（生产端条件只在 **加入** 可用，需要真实上游 body）→
再开 `拉伸`：点击 `加入`、终止条件 `成形到顶点`、目标顶点下拉选择 v2 目标
端点 → `确认`。

| 事实 | 实测（三跑） |
|---|---|
| 目标草图 | cPlane top+5mm（feature status 0）；v2 直线全约束；**两个端点世界 z=5（精确）**；output solved/eligible |
| 目标候选 | **7 / 7**（目标线 2 顶点 + 矩形 4 角顶点 + 1 中心 point），全部为
canonical `v2|` 键；与从严格 output 计算的期望集合**完全相等**；无任何 legacy
数字候选；选中项 `v2|0x…|vertex:<vertexId>` |
| 基板 | 1 mm blind 拉伸 → **100 mm³**（对照解析 10×10×1） |
| upToVertex 体积 | **500 / 500.0000000000001 / 500 mm³**（解析 100×5；相对误差 **0 / 2.27e-16 / 0**） |
| 载荷（BIS `Feature.Params`） | `endBound:"upToVertex"`、恰一 `endVertexRefV2:{kind:"vertex", sketchId:<canonical target>, entityId:<canonical line>, vertexId:<canonical vertex>, role:"end"|"start"}`；**无** legacy `endVertexRef` |
| Undo / Redo | Undo → **100**（移除 upToVertex 特征，保留 1 mm 基板）；Redo → **500** |
| 冷开 | **500**（逐位一致）；2 个 extrude 行 + 1 个 cPlane 行 + 3 张草图行保留；`endVertexRefV2.vertexId` 逐字保留 |
| 负例（under-constrained） | 第 3 张 v2 草图（未约束圆，`outputEligible=false`）使全草图候选探针
fail-closed：`web-sketch-v2-output/output-unavailable` +
`under-constrained`；`确认` 禁用；零 `applyFeatureOp`；体积保持 **500** |

### 4.3 Loft（条件用例：偏移平面能力调查结论 = **可用**，已实际运行）

运行前先调查 Web 是否支持创建偏移/基准平面：**支持**。生产 `平面` 入口
（CPlaneDialog）提供 `参考基准面 = Top` + `偏移` + 偏移距离，且草图对话框
接受 cPlane 特征行作为草图平面。因此本 cell **未 blocked**，按真实 UI 路径
执行：

真实 UI 路径：`草图` → `Top` → 10×10 矩形 + Fix + h/v 尺寸 → 退出；`平面`
（Top + 偏移 **10 mm**）→ feature status 0；`草图` → 树 cPlane 行
（`平面 1`）→ 第二个 10×10 矩形 + Fix + h/v 尺寸（origin z=10）→ 退出；
生产 `放样` 对话框：`截面草图 1`=底面草图、`截面草图 2`=顶面草图 → 两行各自
出现来自严格 output 的 Region chip（各 data-region-count=1）→ 依次选中 →
`确认`。

| 事实 | 实测（run21 / run22 / run23） |
|---|---|
| 偏移平面 | 生产 CPlaneDialog（参考 top + 偏移 10 mm），feature status 0；草图平面 origin z=10、normal +Z |
| 截面 | 两截面各 1 Region、area=100 mm²；`solveStatus=solved` |
| Loft 体积 | **1000.0000000000002 / 1000 / 1000 mm³**（解析 100×10；相对误差 **2.27e-16 / 0 / 0**） |
| 载荷（BIS `Feature.Params`） | 有序 `sectionRefs` 恰 2 条（行序 = 底面 → 顶面）：canonical `sketchId`/`regionId`、`paramsVersion:2`；**无** legacy `sketchIds` |
| Undo / Redo | Undo → **0**；Redo → **1000.0000000000002 / 1000 / 1000** |
| 冷开 | 与 Redo 逐位一致；loft 行 + 两截面草图行保留；`sectionRefs` 顺序与 sketchId 保留 |
| 确认门 | 两行 Region 均未选时 `确认` 禁用；两行都选中后才启用；无 `loft-v2-error` |

---

## 5. 载荷与“无 legacy 回退”要点

- Sweep：v2 轮廓必须显式恰 1 个 output Region（不按最大面域猜测）；v2 路径
  必须显式恰 1 条 output line（canonical `entityId`）。载荷只发
  `profileRegionRefs` + `pathRefV2` 的 v2 侧字段，legacy
  `profileSketchId`/`pathSketchId` 仅作契约要求的过渡句柄；无 legacy
  `regions`/数字实体回退。
- UpToVertex：目标候选只来自严格 `getSketchV2Output` 的 point 实体与其它实体
  拥有的顶点（canonical `entityId`/`vertexId`/role）；提交恰一
  `endVertexRefV2`，与 legacy `endVertexRef` 键级互斥；断言确认落库行无
  legacy 键。
- Loft：`sectionRefs` 按对话框行序 → 行内 output 区域序展开为 full-pin
  `RegionRefV2[]`；载荷不携带 legacy `sketchIds`；断言落库行无该键。

---

## 6. Spec 迭代中修正的测试缺陷（非产品缺陷；如实记录）

首轮/调试跑暴露的问题全部在 **spec 侧**，修正后 run21–23 全绿：

1. **视图选择**：路径草图在 Right/YZ 平面，但初版尺寸辅助函数固定用 Top 视图
   → 草图平面边缘朝向、取点不可靠。修正：按草图平面选择标准视图
   （Top/Right/Front）。
2. **过约束**：初版路径线同时 Fix 两个端点，再加 Vertical + 垂直驱动尺寸
   → 4 自由度上 6 个方程；产品求解器正确拒绝
   `sketch/edit-batch-invalid`。修正：只 Fix 起点，由 Vertical + 驱动尺寸
   决定方向与长度（4 方程 / 4 DOF）。
3. **`<option>` 可见性断言**：Playwright 中 `<option>` 即使已解析也报告
   hidden；初版 `toBeVisible()` 误报。修正为候选计数/属性断言。
4. **design nominal vs solved output**：v2 design 读面返回 authored nominal
   （实测路径线 authored 4.9544），solved 几何在严格 output（solved 5.0）。
   修正：solved 长度/方向断言改用 output；design 只断言约束持久化
   （fix+vertical+dimension 名义值 5）。这是既有 v2 语义，不是本轮产品改动。

---

## 7. 仍开放 / 风险 / 观察

1. **无画布拾取**：sweep 轮廓 Region/路径 line、upToVertex 目标顶点、loft
   截面 Region 都只经生产对话框控件选择；视口点击未接线/未覆盖。
2. **Sweep 范围**：单闭合轮廓 + 单直线路径；开路径/多段/曲线路径、方向守卫、
   扭曲/缩放/轮廓控制未覆盖。
3. **Loft 范围**：两平行截面；>2 截面、非平行截面、引导线/连接、单草图多
   Region 放样未覆盖（单草图多 region 的 UI 仍受“≥2 个已填截面行”门禁）。
4. **UpToVertex 工作流约束**：生产对话框的端条件只在 **加入** 可用，因此需要
   真实上游 body（本 cell 先做 1 mm 基板）；Undo upToVertex 特征返回基板
   100 mm³ 而非 0。另：全草图候选探针在任一 v2 草图没有可消费 output 时整次
   fail-closed（产品既有严格语义）——预置空 v2 草图（无 `SketchOutputRecord`）
   的 fixture 因此与该对话框不兼容；本轮用产品创建的全新文档，未放宽产品。
   该“全草图严格探针”的运维影响值得后续单独决策（本切片不改产品）。
5. **v2 design nominal vs output**：design 读面是 authored nominal；求解结果只
   在 output。后续 UI 测试应以 output 作为 solved oracle（本轮已如此）。
6. **未覆盖**：特征编辑（loft/sweep 结构只读）、多 body、视觉基线、v2 全量/
   1:1 对齐、性能。
7. 无 CCB/产品启用/能力翻转；无 Gate/Stage/release 变化；未 commit/push/
   publish。
8. E2E 冷开导航收尾偶见良性 Vite 代理 WS `ECONNRESET/ECONNABORTED`（页面
   关闭连接），不影响断言（与既有 v2 UI e2e 观察一致）。

---

## 8. 边界与清理

- 未修改产品 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
  `docs/README.md`/总表/冻结文件。
- 隔离栈三跑后已停止并删卷；299xx/15320 无监听；live 栈 9 个容器（名称与
  镜像）与运行前一致；真实用户数据未触碰。
- 证据 JSON 含每 cell 的 EVIDENCE 注释（区域/线/顶点 canonical id、体积、
  相对误差、undo/redo/冷开、候选计数、载荷 ref、transport 计数）；日志已
  脱敏；生产 auth 会话文件已恢复。
- **不宣称 C3/v2 完成、sweep/upToVertex/loft 全变体完成或 Onshape 1:1。**
  Gate 不变：**G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 /
  Stage 1 未启动 / 无 release。**

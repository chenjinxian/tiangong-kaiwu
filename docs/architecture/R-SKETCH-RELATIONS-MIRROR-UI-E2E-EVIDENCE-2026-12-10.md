# R-Sketch Relations v2 Mirror Web UI 真栈 E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 relations ADR/
> CCB 批准、不是 Onshape 1:1、不是 release、不是 capability 翻转。** 未 commit /
> push / publish。真实用户数据未触碰；live 栈未停止/未改动；产品默认仍 off；只有
> 隔离测试栈与测试 Vite 构建开启 enforce 组合。Gate 不变：**G0 NO-GO、G1 formal
> 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
>
> **结论：** 同一代码/同一 flags 连续三跑 **run1 / run2 / run3 全绿**
> （expected 3 / unexpected 0 / flaky 0 / skipped 0，每跑 setup + 2 个 cell），
> 无 flake。真实生产 UI 路径 + 真实 worker 求解 + ACIS 原生 `getMassProperties`：
> - 生产 `Sketch.Mirror` v2 relation：一次 Enter = **恰一次 `applySketchEdit` 批次、
>   恰一条 `createRelation` op**（载荷无 `createEntity`/`createConstraint`/
>   `updateEntity`/`deleteEntity`/`mergeVertices` 独立副本 op）；设计读面
>   `editRelations` 恰 1 条 mirror 关系（`state:"active"`，
>   `instanceKey=<relationId>:0`），4 个生成实体 `origin:"relation"`、4 个生成共享
>   顶点、7 条 constructor 生成约束（dimension×2、fix、horizontal、parallel×2、
>   perpendicular，`groupId=instanceKey`）；生成顶点对设计镜像轴的反射残差 **0**。
> - `getSketchV2Output` 严格输出：**2 个 Region、面积各 100 mm²**；镜像前 seed
>   Region ID 在提交后保留；生产 FeatureDialog（v2 output enforce）自动全选 2 个
>   Region → 拉伸 5 mm 原生体积 **1000 / 999.9999999999999 / 999.9999999999999
>   mm³**（解析 200×5；相对误差 **0 / 1.14e-16 / 1.14e-16**），载荷含 2 条全 pin
>   `RegionRefV2`（无 legacy `regions`）。
> - 一次 Undo 撤销 extrude（体积 **0**，extrude 行消失）→ 再 Undo 撤销 Mirror
>   （design+output 同步回退：`editRelations` 消失、输出回 **1 Region / 100 mm²**、
>   设计回到 rev 8）→ 生产对话框此时恰 **1 个 Region chip**（即 10×10×5 = 500 mm³
>   可重建，零 `applyFeatureOp`）→ Redo Mirror/extrude 恢复 **1000 mm³**。
> - 显式 flush + 整页导航冷开（新 per-session briefcase）：体积逐位一致、2 个
>   Region（同一组 Region ID）、同一 relation ID/生成实体/顶点/约束 StableId、
>   同一 design revision/hash、BIS 设计 JSON 账本与 output record（2 Region）保留。
> - 负例（seed 在镜像轴上）：生产 Point/Line 工具在同一屏幕像素落点使设计点为
>   轴线上精确一点（设计轴起点 = 点位置，`onAxisDistance=0` ≤ 1e-9），生产
>   `Sketch.Mirror` 选轴 + 点 seed + Enter 在 **plan 阶段** fail-closed：产品错误
>   toast 显式携带 `sketch/relation-invalid @ editRelations.seedEntityIds`
>   （priority=Error），**零 `applySketchEdit`**，设计 revision/hash 不变、无
>   `editRelations`、实体/约束不变；500 mm³ 板体与 feature/body 行不变。

---

## 1. 工件（仅新增/更新测试与证据；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Spec | `luban-cad/apps/web/e2e/sketch-v2-mirror-relation.spec.ts` |
| Playwright config | `luban-cad/apps/web/playwright.sketch-v2-mirror-relation.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-mirror-relation.ps1` |
| e2e 类型检查 | `luban-cad/apps/web/tsconfig.e2e.json`（把本 config 纳入 include；conic config 行已在工作树） |
| 证据输出（仓外、脱敏） | `<temp>/r-sketch-relations-mirror-ui-20261210/evidence/run1..3`（JSON、日志、截图、isolated-stack-flags、runner 环境） |
| 隔离栈 harness（私有仓 test-only，不提交；源码/证据留在私有仓） | 私有仓 canary harness `docs/canary/r-sketch-relations-mirror-ui-20261210/harness/`（`stack.mjs` + `docker-compose.yml`） |

两个 cell（每个 cell 自建全新 B-model 文档；`setup` 只登录，跳过种子重置）：

1. `Sketch.Mirror relation: one createRelation batch; 2x100 mm^2 Regions -> 1000
   mm^3; undo/redo/cold reopen`；
2. `seed-on-axis mirror attempt: stable sketch/relation-invalid toast, zero write,
   500 mm^3 unchanged`。

未修改产品 `src/**`、shared/RPC/契约、私有后端源码（私有 harness 仅 test-only 环境
配置）、能力注册表、`docs/README.md`、总表或冻结文件。

---

## 2. 环境与命令

- **隔离栈**（与 live 完全隔离；三跑后已 `stop` + `cleanup`）：
  Hub **29910** / MS **29911** / WA **29912** / Azurite **29900-29902** /
  Postgres **29932** / Redis **29979** / Maildev **29925/29980**；
  Web Vite 测试服务器 **15325**（独立 server，`reuseExistingServer=false`）。
  与 live 5300/5301/5400-5403/10500-10502/1080 及既有 291xx/295xx/297xx/299xx
  canary 均不相交（运行前实测端口空闲）。
- **MS**：私有后端仓**当前工作树源码经 `tsx` 运行**（不是 `dist`、不是发布
  产物）；`@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其 `dist/`
  由同一工作树源码构建（`corepack pnpm@10 --filter @luban-cad/shared run build`
  当次重建）。宿主进程使用 canary 根下的独立 `USERPROFILE/APPDATA/LOCALAPPDATA`。
- **隔离 MS flags（仅测试；产品默认全 off）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_V2_RELATIONS` | **`on`**（P1-A Mirror relation；产品默认 off） |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | **`on`**（一次 Undo 同时撤销 design+output；产品默认 off） |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |
  | `LUBAN_SOLVER_MODE` | `in-process`（隔离运行 pinned v1 求解运行时；v2 求解走 worker） |

- **Web 测试构建**（Vite `127.0.0.1:15325`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_SKETCH_V2_RELATIONS=enforce`、`VITE_E2E_HOOKS=true`、
  `VITE_B_MODEL_ENABLED=true`、`VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在
  push 边界前跑 Undo/Redo；冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持
  缺省 off：extrude 仍走 legacy `insertFeature` 行，仅携带 additive `regionRefs`，
  由私有 MS 在 `SKETCH_V2_FEATURE_CONSUME=on` 下消费。
- **文档/草图来源**：每个 cell 通过产品解析器首次打开一个全新 B-model 文档
  （当前 1.0.5 schema + 1 个零体积 init `LubanCAD.BodySolid` 行）；所有草图由
  生产 SketchDialog / `createSketchV2` 创建，所有约束/尺寸由生产草图工具在真实
  画布数据点创建，镜像由生产 `Sketch.Mirror` 工具创建，extrude 由生产
  FeatureDialog / `applyFeatureOp` 提交。
- **正例 UI 路径**：`草图`→树 `Top` datum（自动 `createSketchV2`）→生产
  `Sketch.Rectangle` 两点对角（≈10×10）→生产 `Sketch.Constraint.Fixed` **一个
  矩形角点**→生产 `Sketch.Dimension` horizontal(A→B)=10 + vertical(B→C)=10
  （fully constrained，Region area=100）→同草图生产 `Sketch.Line` 在矩形外侧
  （x≈10）画镜像线→生产 `Fixed` **两个端点**（fully constrained；设计轴由同一
  视图下两次落点构造）→退出草图；生产 `拉伸`（v2 output enforce）自动全选
  2 Region → 5 mm → `确认`。
- **Mirror UI 路径**：生产 `Sketch.Mirror`（toolId 不变）= 两相交互：点镜像线
  （沿线段 1/4 处，见 §5 观察）→逐个点 4 条矩形边（line seed）→**Enter 一次
  确认**（一次 `applySketchEdit` 批次、恰一条 `createRelation`）→设计读面刷新。
- **负例 UI 路径**：先生产矩形 500 mm³ 板；再新 v2 草图，生产 `Sketch.Point`
  与生产 `Sketch.Line` **在同一屏幕像素**落点（Point 先建，Line 起点后建；两者
  同一 `pickSketchPlaneLocal` 数学 ⇒ 设计点与设计轴起点逐位相同）→生产 Mirror
  选轴（线段 1/4）→点 seed→Enter。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-mirror-relation.ps1 `
      -OutDir <temp>/r-sketch-relations-mirror-ui-20261210/evidence/runN
  ```

  Runner 拒绝 live 端口；校验 `SKETCH_V2_CREATE=on`、`SKETCH_V2_FEATURE_CONSUME=on`、
  `SKETCH_V2_OUTPUT_RPC=on`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、
  `SKETCH_V2_RELATIONS=on`、`SKETCH_V2_OUTPUT_UNDO_GROUP=on`；workers=1、
  retries=0（红即真红，无重试）。
- **清理**：`stack.mjs stop`（宿主 Hub/WA/MS 进程 + `compose down -v`）再
  `stack.mjs cleanup`。验证：29900-29932/29979/29980/29910-29912 与 15325 无
  LISTENING；canary 容器/卷已删除；live 9 个容器（`luban-bff` +
  `tiangong-kaiwu-release-*`）名称与镜像与运行前逐行一致；本机 live 栈未停止/
  重启；证据目录保留；`playwright/.auth/session.json` 恢复为运行前字节
  （MD5 一致）。

---

## 3. 运行统计（run1 / run2 / run3）

同一代码与 flags；每跑均为 setup + 2 个 cell。

| 指标 | run1 | run2 | run3 |
|---|---|---|---|
| setup（登录；跳过种子重置） | PASS（3.8 s） | PASS（3.8 s） | PASS（3.6 s） |
| 正例 Mirror relation cell | **PASS（76.9 s）** | **PASS（75.6 s）** | **PASS（75.0 s）** |
| 负例 seed-on-axis cell | **PASS（63.7 s）** | **PASS（55.5 s）** | **PASS（57.2 s）** |
| expected / unexpected / flaky / skipped | 3 / 0 / 0 / 0 | 3 / 0 / 0 / 0 | 3 / 0 / 0 / 0 |
| 总时长 | 154.4 s | 145.1 s | 145.8 s |

连续三跑全绿，**无 flake**。每跑每 cell 使用新的项目名/文档（含运行时间戳），
互不污染；冷开通过显式 flush + 整页导航建立新的 per-session briefcase。

---

## 4. 实际观测

### 4.1 正例：Mirror relation → 2×100 mm² → 1000 mm³ → undo/redo/冷开

真实 UI 路径见 §2。运行事实（run1 / run2 / run3）：

| 事实 | 实测 |
|---|---|
| 草图 | 生产矩形约束集合 `dimension×2, fix, horizontal, midpoint×2, parallel×2, perpendicular`（9 条；角点 Fix）；`Sketch.Rectangle` 授权尺寸读数 10.07818 → 驱动 10；镜像轴为同草图第 5 条 line（固定两端点） |
| Region（镜像前） | 1 个，area=100 mm²，`solveStatus=solved` |
| Mirror 提交 | 恰 **1 次 `applySketchEdit`**（seed/轴选择零 RPC）；载荷恰含 `createRelation`（`draftKey=sketchMirrorRelation`），**无** `createEntity`/`createConstraint`/`updateEntity`/`deleteEntity`/`mergeVertices`；无 `web-sketch-v2-relations/missing-id-map` toast |
| 关系账本 | 1 条 `kind:"mirror"`；`id` canonical `lbid_`；`instances` 恰 1 条 `index:0`、`state:"active"`、`instanceKey=<relationId>:0`、seed=4 条矩形边（设计序）；`mirrorLine={kind:"sketchLine",entityId:<轴 line>}`；`sharedEntityIds/sharedConstraintIds=[]` |
| 生成物 | 4 个生成实体全部 `origin:"relation"`、kind line、无 `externalRefId`；4 个生成共享顶点；7 条生成约束 `origin:"constructor"`、`groupId=instanceKey`：**dimension×2、fix、horizontal、parallel×2、perpendicular**（seed 内部约束复制；无孤儿 relation 实体） |
| 反射 | 生成顶点对**设计**镜像轴的反射残差 **0**（三跑） |
| 严格输出（镜像后） | **2 个 Region、area 各 100 mm²**；`solveStatus=solved`、`outputEligible=true`；Region signature 互异；**镜像前 seed Region ID 保留**（run1 `lbid_d3f1…`、run2 `lbid_da27…`、run3 `lbid_4b38…` 均在镜像后 Region 列表中） |
| BIS | `SketchDesign.DefinitionJson` 含同一 relation 账本与 4 个 `origin:"relation"` 实体；`SketchOutputRecord` `outputEligible=true` 且 2 Region |
| Extrude 500 → 1000 | 生产 FeatureDialog 自动全选 2 个 Region chip（`data-region-id` 集合 = 2 个严格输出的 Region ID，`data-region-sketch-revision` = 设计 rev 9）；深度 5；恰 1 次 `applyFeatureOp`；原生体积 **1000 / 999.9999999999999 / 999.9999999999999 mm³**（解析 200×5；相对误差 **0 / 1.14e-16 / 1.14e-16**；mass entries=1、body=1） |
| 落库载荷 | `Feature.Params.regionRefs` 恰 2 条：`kind:"region"`、`refVersion:2`、`paramsVersion:2`、canonical `sketchId`、`regionId`、`sketchRevision=9`、`designHash` 全 pin；**无** legacy `regions` |
| Undo #1（extrude） | 体积 **0**（三跑）；extrude 特征行消失；无 solid 体积；BIS `BodySolid` 行回到初始 schema 行数（1，1.0.5 init body 零体积）；Mirror 账本仍在（extrude undo 不影响 relation） |
| Undo #2（Mirror） | design+output 同步回退：`editRelations` 消失、生成实体归零、输出回 **1 Region**（seed Region ID）、area=100、`solveStatus=solved`、`outputEligible=true`、设计 rev **8**；BIS design JSON 账本消失、output record 回 1 Region |
| 500 mm³ 可重建 | Undo #2 后生产 `拉伸` 对话框恰 **1 个 Region chip**（= seed Region ID）；取消零 `applyFeatureOp`（10×10×5 = 500 mm³ 可重建） |
| Redo | Redo #1 恢复 Mirror（同一 relation ID/生成实体/顶点/约束 ID、同一 2 Region ID 集合）；Redo #2 恢复 extrude → 体积 **1000 / 999.9999999999999 / 999.9999999999999 mm³** |
| 冷开 | 显式 flush + 整页导航 + 新 per-session briefcase：体积逐位一致（相对误差 0）；2 Region（同一组 Region ID）；同一 relation ID、seed 集、生成实体/顶点/约束 StableId；同一 `sketchRevision=9`/`designHash`；feature tree = 1 extrude + 1 sketch；BIS 设计 JSON 账本 + output record（2 Region）保留 |

传输计数（正例，每跑）：`createSketchV2=1`、`applySketchEdit=8`（矩形 1、角点 fix
1、尺寸 2、轴 line 1、轴 fix 2、Mirror 1）、`applyFeatureOp=1`。

### 4.2 负例：seed 在设计镜像轴上 → plan fail-closed、零写、500 不变

运行事实（run1 / run2 / run3）：

| 事实 | 实测 |
|---|---|
| 构造 | 生产 `Sketch.Point` 与生产 `Sketch.Line` 在同一屏幕像素落点；设计点位置 = 设计轴起点 **逐位相同**：`(9.983713355048856, 0.035830618892507715)`；轴终点 x 同值（设计轴精确竖直），轴起点↔终点距离 ≈ 8.05 |
| on-axis 距离 | **0**（三跑；shared 门限 `SKETCH_RELATION_GEOMETRY_EPSILON=1e-9`） |
| Mirror 尝试 | 生产 Mirror 选轴（线段 1/4）→点 seed→Enter；plan 阶段 fail-closed |
| 错误 toast | `草图编辑失败（sketch/relation-invalid @ editRelations.seedEntityIds）：seed geometry lies on the mirror line`；priority=Error（10）；页面侧 notification spy 捕获 |
| 零写 | 尝试期间 **`applySketchEdit` delta=0**；`editRelations` 不存在；设计 revision **3→3**、designHash 前后完全相同；实体/约束数量不变；负例草图 output 状态前后相同 |
| 板体不变 | 板输出仍 1 Region；体积 **499.99999999999994 / 500 / 500 mm³**（前后相同）；feature 行 1→1、body 行 1→1 |

> 注：运行容器日志里中文 toast 文本因控制台编码捕获显示为乱码；ASCII 的
> `sketch/relation-invalid @ editRelations.seedEntityIds` 与英文 message 完整可
> 断言（spec 即断言这三段稳定子串）；调试运行原始日志保留了完整中文原文。

---

## 5. 观察 / 风险 / 仍开放

1. **视图中心处的轴点击**：在正例隔离视口里，当缩放到镜像线使**轴中点恰落在
   视口中心**时，一次真实鼠标 data click 没有送达 Mirror 工具（工具状态仍
   `phase=axis`、`axisEntityId=null`，无 toast；DOM `elementFromPoint` 为 canvas；
   页面内直接调用同一 `pickSketchV2Entity` 在该 viewPoint 返回的正是该轴 line）。
   Spec 因此把轴 pick 放在线段 **1/4** 处（确定性通过，三跑一致）。该现象按
   “交互观察”登记，不据此宣称 Mirror relation 契约缺陷；是否需要复现/根因归
   输入栈后续处理（可能影响真实用户在特定缩放下点击视图中心的行为）。
2. **Undo 语义依赖 `SKETCH_V2_OUTPUT_UNDO_GROUP=on`**：私有两段式（design 先
   提交、output 第二事务）在 grouping 缺省 off 时，一次标准 Undo 只撤销 output
   record（私有 `SketchOutputUndoGroup` 模块明文）。本 spec 要求的“一次 Undo
   撤销 Mirror（区域回 1）”使用隔离栈 grouping=on；产品默认仍 off，属 CCB 范围。
3. **design = authored，solved 在 output**：v2 设计读面保留授权几何/尺寸输入，
   已解位置只在 `SketchOutput`。Mirror 展开反射的是**设计**轴/seed 几何；本 cell
   的矩形为 `Sketch.Rectangle` 的轴对齐构造，且 seed 内部 fix 与 h/v 尺寸被复制
   到生成矩形，最终 solve 得到精确 100 mm² × 2（实测；反射残差 0）。斜轴/一般自交
   语义不在本切片。
4. **1.0.5 init BodySolid**：全新 B-model Part Studio 首开即含 1 个零体积
   `LubanCAD.BodySolid` schema 行；Undo #1 的“无 body”以体积 0 + body 行回到
   初始 schema 行数（1）断言，而不是 body 行数 0。
5. **冷开导航的 Vite WS 噪声**：整页导航 abort WebSocket 时 Vite dev server 打印
   `ws proxy socket error: ECONNRESET/ECONNABORTED`；不影响任何断言（三跑全绿），
   仅记录为测试环境噪声。
6. **未覆盖**：`updateRelation`/`deleteRelation`/`skipRelationInstance`；nested/
   external/unsupported-kind seed 矩阵；Pattern/Slot/Transform；求解器拖动传播；
   `symmetric` 生成约束；relation 编辑入口；多草图/多 Region 手选（本 cell 使用
   产品“默认全选所有 output Region”语义）；可视基线；产品启用/release/CCB；
   Gate/Stage 不变。

---

## 6. 不宣称

- 不宣称 relations ADR/CCB 已批准、Mirror 能力 full/1:1、relation 产品可用；
  产品默认仍 off（`VITE_SKETCH_V2_RELATIONS` / `SKETCH_V2_RELATIONS` /
  `SKETCH_V2_OUTPUT_UNDO_GROUP` 仅隔离测试栈开启）。
- 不宣称编辑/删除/skip、Pattern/Slot/Transform、solver 传播、RegionRef 重 pin、
  真栈 push/checkpoint 边界（X-15）或长期 undo 历史已完成；本证据只覆盖一次
  Undo/Redo 与一次冷开。
- 不宣称 Gate/Stage/能力账本/release 改变：G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。

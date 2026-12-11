# R-SKETCH-19 / R-SKETCH-20 真栈 UI E2E 证据（2026-12-10）

> **状态：test-only 隔离真栈 Playwright UI 证据。不是产品启用、不是 CCB 签收、不是
> release；未 commit/push；未编辑 README/总表/冻结文件。** 真实用户数据未触碰；
> live 栈未停止、未改动。产品默认仍 off；只有隔离测试栈与测试 Vite 构建开启
> enforce 组合。Gate 不变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动、
> 无 release；能力账本 `full=0`。**
>
> 来源：`docs/architecture/R-SKETCH-19-20-WEB-UX-EVIDENCE-2026-12-10.md` §4 的
> “真栈 UI e2e 仍开放”两项。本文只补真栈 UI 证据，不改两项状态（仍为 READY，
> 不因本文改为 accepted/done）。

## 0. 结论摘要

- **R-SKETCH-20（toast 稳定码）**：`sketch-v2-trim-split-extend.spec.ts` 全量
  3 跑。run2 / run3 **7/7 expected，0 unexpected，0 flaky**；run1 为
  **6/7（1 个 canvas 点击 flake，见 §5.1）**。负例 Extend 源（圆）的真实 toast
  同时含 v1 legacy 文案与稳定
  `web-sketch-v2-edit/extend-unsupported @ entity:<canonical circle id>.kind`；
  `applySketchEdit` 增量 0、revision/hash/BIS/体积不变（零写）；三跑事实一致。
- **R-SKETCH-19（upToVertex 画布拾取）**：`sketch-v2-sweep-uptovertex.spec.ts`
  在测试构建启用 `VITE_SKETCH_V2_CANVAS_PICK=enforce`。upToVertex cell 在 3 次
  有效全量跑中 **4/4 expected，0 unexpected，0 flaky**，upToVertex cell 每次
  通过。空白画布点击 → 稳定
  `data-v2-code=web-sketch-v2-canvas-pick/miss`、`data-v2-path=canvas.pick`，
  `applyFeatureOp`/`applySketchEdit` 增量 0、无特征/body/体积变化；
  再武装后点击投影端点 → 选择值与**列表同一**候选键
  `v2|<sketchElementId>|vertex:<vertexId>` 逐字相等，提交载荷
  `endVertexRefV2` 与列表选项身份（kind/entityId/vertexId）相等，体积
  **500 mm³**，undo→100、redo/cold reopen→500。第 1 次尝试（sweep-run1）只在
  测试自身证据注解处失败（对话框已关闭后再读 option 属性），全部产品断言已
  通过；修正注解后连续 3 跑全绿（见 §5.2）。
- **未完成（按任务为可选项）**：HoleDialog / FeatureDialog 的
  stale-output / not-candidate 画布拾取负例、hover/AccuSnap 仍只有 jsdom 证据
  （§6）。

## 1. 环境与总门

- **隔离真栈**（与 live 完全隔离；跑完已 cleanup）：Hub **29910** / MS
  **29911** / WA **29912** / Azurite **29900-29902** / Postgres **29932** /
  Redis **29979** / Maildev **29925/29980**。Web Vite 测试服务器：
  trim-split **15322**、sweep-uptovertex **15320**（各自独立 server，
  `reuseExistingServer=false`）。与 live 5300/5301/5400/5401/5402/5403/
  10500-10502/1080 无交集。
- **MS**：私有 backend 仓当前工作树源码经 `tsx` 运行（非 dist/发布产物），
  `@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其 `dist/` 由
  当前工作树构建。宿主进程使用 canary 根下独立 USERPROFILE/APPDATA/
  LOCALAPPDATA。
- **隔离 MS flags（仅测试；产品默认全 off）**：
  `RPC_SKETCH_V2_MODE=enforce`、`RPC_V2_FIELDS_MODE=enforce`、
  `SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_OUTPUT_MODE=enforce`、
  `SKETCH_V2_OUTPUT_RPC=on`、`SKETCH_V2_CREATE=on`、
  `SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、
  `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`NAMING_V2_ENABLED=true`。
  trim-split 3 跑要求 `SKETCH_V2_OUTPUT_UNDO_GROUP=on`（runner 硬校验，
  “一次产品 Undo = design + output”）；sweep/upToVertex 3 跑使用 harness 缺省
  `off`（cell 只用标准 feature undo）。
- **Web 测试构建**：
  - trim-split（既有）：`VITE_SKETCH_V2_MODE=enforce`、
    `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
    `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE=enforce`（仅测试构建）。
  - sweep-uptovertex（本次新增）：在上者基础上加
    **`VITE_SKETCH_V2_CANVAS_PICK=enforce`**（R-SKETCH-19；产品缺省 off）。
  - 两者均 `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`、
    `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅测试构建；冷开前显式 flush）。
- **数据**：每个 cell 使用全新 B-model 文档（产品 resolver 首次打开创建 1.0.5
  Part Studio）；所有草图/约束/尺寸/特征/拾取都走生产 UI；无 fixture 手改、
  无测试发起的写。workers=1、retries=0（红即真红，无重试）。

## 2. 工件（仅 test-only；未改产品 `src/**`）

| 工件 | 路径 | 变更 |
|---|---|---|
| Spec（扩展） | `luban-cad/apps/web/e2e/sketch-v2-sweep-uptovertex.spec.ts` | upToVertex cell 新增 R-SKETCH-19 画布拾取负例 + 命中 + 列表等价断言 + 证据注解；新增点击/可达性 helper；header 更新 |
| Playwright config（更新） | `luban-cad/apps/web/playwright.sketch-v2-sweep-uptovertex.config.ts` | 测试构建新增 `VITE_SKETCH_V2_CANVAS_PICK=enforce` |
| Spec（断言加强） | `luban-cad/apps/web/e2e/sketch-v2-trim-split-extend.spec.ts` | 负例 toast 断言从“code @ 前缀”加强为完整 `code @ entity:<circle id>.kind`，并断言无裸 `{{`；原有 v1 文案断言保留 |
| Runner（证据行） | `scripts/e2e-sketch-v2-sweep-uptovertex.ps1` | runner-environment 记录 canvas pick flag |
| 证据输出（仓外、脱敏） | `<temp>\r-sketch-19-20-20261210\{trim-run1,trim-run2,trim-run3,sweep-run1,sweep-run2,sweep-run3,sweep-run4}` | JSON、日志、截图、flags |

未修改产品 `src/**`、`@luban-cad/shared`、RPC/契约、私有后端源码、capability
注册表、`docs/README.md` 或其他架构总表/冻结文件。R-SKETCH-19/20 的产品实现
（`sketch-v2-canvas-pick.ts`、FeatureDialog/HoleDialog 入口、
`sketch-v2-edit-tools.ts` toast 格式化）是此前工作树的实现，本次只做 e2e 验证。

## 3. 运行统计（真实结果）

### 3.1 R-SKETCH-20：`scripts/e2e-sketch-v2-trim-split.ps1`

同一代码 / 同一 flags；每跑 setup + 6 个 cell（Trim / Split 矩形 / Split 单线 /
Extend A1 / Extend 内部交点 BLOCKED / Extend-unsupported 负例）。

| 指标 | run1（03:09Z） | run2（03:14Z） | run3（03:17Z） |
|---|---|---|---|
| setup | PASS | PASS（1.2 s） | PASS（1.0 s） |
| Trim cell | PASS | **PASS（32.4 s）** | **PASS（32.1 s）** |
| Split 矩形（D1） | **FAIL（48.9 s）**（§5.1 canvas 点击 flake） | **PASS（42.6 s）** | **PASS（42.6 s）** |
| Split 单线 | PASS | **PASS（19.3 s）** | **PASS（19.3 s）** |
| Extend A1 | PASS | **PASS（36.5 s）** | **PASS（36.3 s）** |
| Extend 内部交点（BLOCKED） | PASS | **PASS（26.1 s）** | **PASS（25.9 s）** |
| Extend-unsupported 负例 | PASS | **PASS（15.0 s）** | **PASS（15.0 s）** |
| expected / unexpected / flaky / skipped | 6 / 1 / 0 / 0 | **7 / 0 / 0 / 0** | **7 / 0 / 0 / 0** |
| JSON 总时长 | 206.2 s | 177.9 s | 176.8 s |

每 cell 在最终代码下至少通过 2 次（多数 3 次）。run1 的 flake 不计为产品通过，
但其负例 toast/零写事实仍为诚实记录。

### 3.2 R-SKETCH-19：`scripts/e2e-sketch-v2-sweep-uptovertex.ps1`

每跑 setup + 3 个 cell（Sweep / Extrude upToVertex（含画布拾取）/ Loft）。

| 指标 | attempt1（sweep-run1，03:21Z） | run2（03:24Z） | run3（03:27Z） | run4（03:30Z） |
|---|---|---|---|---|
| setup | PASS | PASS（0.9 s） | PASS（0.9 s） | PASS（1.1 s） |
| Sweep cell | **PASS（44.9 s）** | **PASS（43.0 s）** | **PASS（43.7 s）** | **PASS（43.2 s）** |
| upToVertex + 画布拾取 | 产品断言全 PASS，**测试在末尾证据注解处失败（1.3 m，含 30 s 注解超时）**（§5.2） | **PASS（46.2 s）** | **PASS（46.0 s）** | **PASS（45.6 s）** |
| Loft cell | **PASS（42.6 s）** | **PASS（41.4 s）** | **PASS（42.1 s）** | **PASS（42.4 s）** |
| expected / unexpected / flaky / skipped | 3 / 1 / 0 / 0 | **4 / 0 / 0 / 0** | **4 / 0 / 0 / 0** | **4 / 0 / 0 / 0** |
| JSON 总时长 | 170.1 s（2.8 m） | 136.4 s | 137.4 s | 137.0 s |

有效 3 跑全绿、无 flake；upToVertex cell 的产品行为在 4 次执行中均通过。

## 4. 实际观测

### 4.1 R-SKETCH-20：Extend-unsupported toast（三跑）

真实路径：生产 `Sketch.CenterCircle` 画一个圆（无约束 v2 草图）→ 生产
`Sketch.Extend` 在圆的半径点点击 → 工具拾取命中曲线 → v2 planner 以
`allowed={line,arc}` 拒绝 circle → `sketchV2EditToolIssueToast` 格式化 legacy
键并追加稳定标记。零写事实逐项断言。

| 事实 | run1 | run2 | run3 |
|---|---|---|---|
| toast（v1 文案 + 稳定标记） | `该曲线类型暂不支持延伸（当前支持直线/圆弧） (web-sketch-v2-edit/extend-unsupported @ entity:lbid_e8aaeff70667b5a72b26ebc9e0036a88.kind)` | `…（当前支持直线/圆弧） (web-sketch-v2-edit/extend-unsupported @ entity:lbid_817c7b82cb594f904f22b057c3b44cbb.kind)` | `…（当前支持直线/圆弧） (web-sketch-v2-edit/extend-unsupported @ entity:lbid_2e3f1c1ca415db3f5d7da320582b8650.kind)` |
| 稳定 code | `web-sketch-v2-edit/extend-unsupported` | 同左 | 同左 |
| path | `entity:<canonical circle id>.kind` | 同左 | 同左 |
| v1 文案不回归 | 前缀 `该曲线类型暂不支持延伸（当前支持直线/圆弧）` 逐字一致；无裸 `{{` | 同左 | 同左 |
| `applySketchEdit` 增量 | 0 | 0 | 0 |
| sketchRevision | 2 → 2 | 2 → 2 | 2 → 2 |
| designHash | `sha256:61fbac…6777ca97` 前后一致 | 前后一致 | 前后一致 |
| BIS fingerprint | 不变 | 不变 | 不变 |
| 体积 | 0（无 body） | 0 | 0 |
| 工具状态 | 拒绝后 `Sketch.Extend` 保持活动（可重试） | 同左 | 同左 |

### 4.2 R-SKETCH-19：upToVertex 画布拾取（有效三跑）

真实路径：cPlane（Top + 偏移 5 mm）→ 目标 v2 线（两端 Fixed，world z=5）→
10×10 全约束矩形 → 生产 Extrude 1 mm 基础体（100 mm³）→ 生产 Extrude
“加入 + upToVertex” → 候选只来自严格 v2 output（7 个候选 = 期望 7 个）→
生产按钮 `part-studio-feature-dialog-end-vertex-canvas-pick` 武装 → 真实
pointer 点击画布（视图固定为 Top，目标端点由 output solved 局部坐标 + 同一
平面帧投影）。

| 事实 | run2 | run3 | run4 |
|---|---|---|---|
| miss `data-v2-code` | `web-sketch-v2-canvas-pick/miss` | 同左 | 同左 |
| miss `data-v2-path` | `canvas.pick` | 同左 | 同左 |
| miss 后按钮 | `aria-pressed=false` | 同左 | 同左 |
| miss 后选择 | select 值 `''`；确认禁用；未勾选 | 同左 | 同左 |
| miss 零写 | `applyFeatureOp` 0 / `applySketchEdit` 0；特征行 2、body 行 1 不变；体积 100 → 100 | 同左 | 同左 |
| 命中后选择键 | `v2\|0x2000000000a\|vertex:lbid_699f915ff105feb9b6ed591f658273f4` | `v2\|0x2000000000a\|vertex:lbid_355d7f62943fb74ff26c4b1f254fa45d` | `v2\|0x2000000000a\|vertex:lbid_52cc12fbe7400edd918861a2f175a5b2` |
| 与列表键相等 | **逐字相等**（同一 option value）且 kind=`vertex`、entityId/vertexId 与列表 option 属性相等 | 同左 | 同左 |
| 提交 `endVertexRefV2` | `{kind:"vertex", sketchId:"lbid_24d2…", entityId:"lbid_a11f…", vertexId:"lbid_699f…", role:"start"}` | `{kind:"vertex", sketchId:"lbid_f543…", entityId:"lbid_2d37…", vertexId:"lbid_355d…", role:"end"}` | `{kind:"vertex", sketchId:"lbid_21aa…", entityId:"lbid_1d7d…", vertexId:"lbid_52cc…", role:"end"}` |
| 无 legacy `endVertexRef` | 是 | 是 | 是 |
| 体积（live native） | **500**（rel 0） | **500**（rel 0） | **500**（rel 0） |
| 一次 Undo | 100 | 100 | 100 |
| Redo | 500 | 500 | 500 |
| 冷开 | 500 | 500 | 500（实测 500.0000000000001，rel 2.2e-16，1e-9 断言内） |
| transport | createSketchV2=3、applySketchEdit=8、applyFeatureOp=3 | 同左 | 同左 |

说明：列表/画布选择键使用过渡定位句柄 `sketchElementId`（如
`0x2000000000a`），提交载荷使用 canonical `sketchId`（`lbid_…`）；两者都由既有
`applyEndVertexKey`/`v2EndVertexPlan` 映射，画布拾取不铸造新身份、不写
`store.canvas.selection`、不发 RPC。

## 5. Flake / unexpected 记录（诚实登记）

### 5.1 trim-split run1：Split 矩形 cell 的 dimension popup 未打开

- 现象：`createFullyConstrainedPlate` 在水平驱动尺寸处 30 s 内未出现
  `sketch-value-input`；同一次运行中 Trim / Split 单线 / Extend A1 使用同一
  helper 均通过。失败页面为 idle 状态，无产品稳定码/错误 toast。
- 关联事件：run1 期间（11:09-11:12）另一并行工作树任务重建了
  `packages/shared/dist/index.js`（11:10:26），Vite dev server 可能发生
  依赖重载；随后 run2/run3 在同一代码、同一栈上 7/7 全绿。
- 判定：canvas 点击交互 flake（非产品缺陷证据）；run1 记 **unexpected=1**，
  不作为通过证据；产品事实（toast/零写）仍取自 run1 并通过断言。

### 5.2 sweep attempt1：证据注解读取已关闭的对话框

- 现象：upToVertex cell 的全部产品断言（miss/hit/列表等价/提交/体积/
  undo/redo/cold reopen）均已通过并打印 `canvas pick miss ok`、
  `canvas pick hit ok`、`upToVertex ok volume=500`、`cold reopen ok`；随后在
  测试末尾构造 EVIDENCE 注解时对已关闭的 FeatureDialog 重新
  `targetOption.getAttribute('data-v2-kind')`，30 s 超时。
- 判定：**测试代码缺陷（本次新增注解）**，非产品失败。修正为在提交前捕获
  `targetOptionKind` 后，连续 3 次有效跑全绿（§3.2）。
- 该 attempt 不计入 expected；其产品的 canvas 拾取/提交事实已由三次有效跑
  独立复验。

## 6. 仍开放 / 风险

1. **画布拾取负例覆盖**：真栈只覆盖 FeatureDialog upToVertex 的
   “空白点击 miss + 端点命中”；`stale-output` / `not-candidate` 负例仍未在
   真栈覆盖（jsdom 已有例）。要触发 stale 需在 armed 会话中改变目标 output
   头（如另一会话写入），本切片没有非侵入的产品标准路径；HoleDialog 的
   stale/not-candidate 同理。
2. **交互完整性**：无 hover 高亮/引导光标之外的可视反馈、无 iTwin 工具状态栏
   提示/AccuSnap；多草图重叠候选按最近点选取，无歧义消解 UI。
3. **R-SKETCH-20 文本类**：真栈负例只覆盖 Extend（trim-unsupported /
   split-* 在受支持的曲线显示模型上难以从 UI 触发），其格式化由 jsdom 覆盖；
   创建/尺寸/约束等 v2-only 文案类未在本切片统一 `code @ path`。
4. **产品默认与治理**：两项 flags 仍默认 off；本轮未新增 AIRR/ADR，产品启用
   仍需 CCB/证据门。未 commit/push；本文与工作树代码共同构成证据，不替代
   CCB 签收。
5. **栈差异**：trim 3 跑 `SKETCH_V2_OUTPUT_UNDO_GROUP=on`（runner 要求），
   sweep 3 跑为 `off`（标准 feature undo）；两组结果不互相替代。
6. **共享构建并发**：run1 的 flake 与并行 shared `dist` 重建时间重合；后续
   有效跑均在 shared dist 稳定后进行。若并行任务再次重建 shared dist，需
   重跑并记录。

## 7. 边界与清理

- 未修改产品 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
  `docs/README.md`/总表/冻结文件；Spec/config/runner 均为 test-only 变更。
- 隔离栈已 `stop` + `compose down -v` + harness `cleanup`：29900-29932/
  29979/29980/29910-29912 与 15320/15322 无 LISTENING；canary 容器/卷已删除；
  live 9 个容器名称与镜像与运行前一致；live 栈未停止/未改动；真实用户数据
  未触碰。
- 证据 JSON 含每 cell 的 EVIDENCE 注解（toast 文本/code/path、零写计数、
  拾取键与列表键、`endVertexRefV2`、体积、undo/redo/冷开、transport 计数）；
  日志已脱敏（token/路径）。截图含 `uv-03b-canvas-pick-miss`、
  `uv-03c-canvas-pick-hit`、`negative-01-extend-unsupported` 等。
- **不宣称产品启用、CCB、release 或 Onshape 1:1。** Gate 不变：G0 NO-GO /
  G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1 未启动 / 无 release。

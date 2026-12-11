# C2-W08 证据：草图 v2 Trim / Split / Extend Web UI 真栈 e2e（2026-12-10）

> 状态：**Test-only 证据；不是产品启用、不是 release/CCB、不是 1:1、不改变
> Gate/Stage。** 真实浏览器 + 真实 Vite + 隔离真栈（Hub / modeling-server 当前
> 工作树源码 tsx / webhook-agent / Azurite，canary-only 299xx 端口；Vite 15322）。
> 本文件包含两段真栈运行：
>
> - **Phase A（run1–run3，D1/A1 落地前）**：Trim 通过；矩形 Split 被 MS 稳定
>   拒绝（D1，`sketch/entity-in-use`）；单 owner 直线 Split 通过；Extend
>   geometry-only；内部交点闭环 **BLOCKED**；负例通过。
> - **Phase B（run4–run6，D1 修复 + A1 端点合并后）**：**7/7 expected、
>   0 unexpected、0 flaky**；矩形 Split 落地（D1 关闭，随后按产品 UI 重新约束）；
>   **端点对齐 Extend A1 闭环 → solved Region=1 → 原生体积 oracle**；内部交点
>   A2 仍如实 BLOCKED；Trim/负例回归通过。
>
> | Cell | Phase B（run4–run6）结果 |
> |---|---|
> | Trim 整边删除（开环）→ Undo/Redo → 闭环拉伸 500 → 冷开 | **PASS ×3** |
> | Split 矩形边中点（D1 修复后） | **PASS ×3**：Split 落地、删 4 约束（W-08 语义）、BIS 闭环 Region=1；产品 UI 重新约束 → solved/area 100 → Extrude **500 mm³**；Undo/Redo/冷开 |
> | Split 单 owner 直线（基线） | **PASS ×3** |
> | Extend A1 端点身份合并（端点对齐，solved 夹具） | **PASS ×3**：两次 merge → 4 顶点全 Fixed → solved Region=1/area **101.5696 mm²**（实际 10.078×10.078）→ Extrude **507.848 mm³**；Undo/Redo/冷开 |
> | Extend 内部交点（A2 未自动） | **BLOCKED（如实断言）**：A1 flag 开启但交点距边界端点 ≥0.96 mm；仅 geometry-only、0 Regions、0 Extrude；A2 未实现/不自动 |
> | 失败负例：Extend 源为圆（不支持 kind） | **PASS ×3**（零写、设计/BIS 不变） |
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。** 产品默认仍 off；`VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE=enforce`
> 与 `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 只在隔离测试栈/测试构建启用。

---

## 1. 范围与文件

Public（本仓，本次只新增/更新 e2e/脚本/证据，未改产品 `src/**`）：

- `luban-cad/apps/web/e2e/sketch-v2-trim-split-extend.spec.ts`
  （6 个测试：Trim、矩形 Split、单 owner Split、Extend A1、Extend 内部 A2、
  负例）
- `luban-cad/apps/web/playwright.sketch-v2-trim-split.config.ts`
- `scripts/e2e-sketch-v2-trim-split.ps1`
- 本文档

覆盖：生产 `Sketch.Trim` / `Sketch.Split` / `Sketch.Extend` 的 canvas 点击、
v2 单批 `applySketchEdit`、严格 `getSketchV2Design` / `getSketchV2Output`、
生产 Extrude 对话框的 v2 Region 消费、标准产品 Undo/Redo、整页导航冷开、
BIS `Sketch` / `SketchDesign` / `SketchOutputRecord` 只读快照、原生
`getMassProperties` 体积、WebSocket 帧计数（无 mock、无测试直写）。

复用的黄金参考：`e2e/sketch-v2-hole.spec.ts`、`e2e/sketch-v2-sweep-uptovertex.spec.ts`、
`e2e/sketch-v2-delete.spec.ts` 及其 runner/config（隔离端口、MS 源码 tsx、
v2 enforce flags、workers=1、cleanup 纪律）。

依赖的已落地实现/证据（只读参考，不在本切片修改）：

- D1 修复：`C2-W08-SPLIT-ATTACHMENT-ORDER-FIX-EVIDENCE-2026-12-10.md`
  （私有 materializer 按同批 lineage 解析 deleteEntity 附件目标）。
- Extend A1：`C2-W08-EXTEND-ENDPOINT-MERGE-EVIDENCE-2026-12-10.md`
  （web 默认 off；本文件提供其真栈 E3 证据）。
- 设计输入：`C2-W08-EXTEND-CLOSURE-DESIGN-2026-12-10.md`
  （A1/A2 边界；内部交点不自动闭环）。

---

## 2. 环境与命令

### 2.1 隔离栈

- 私有 backend 的现有 canary harness（operator 提供的
  `c3-v2-sweep-uv-web-20261210`；299xx 端口；不触碰 live
  5300/5301/5400/5401/5402/10500-10502 等）。MS 以**当前工作树源码**（tsx）
  运行；D1 修复在该工作树；shared `dist/` 已按同源构建。
- MS 测试 flag（隔离栈 only；产品默认 off）：

  | Flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` | `enforce` |
  | `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` | `enforce` |
  | `SKETCH_V2_OUTPUT_RPC` | `on` |
  | `SKETCH_V2_CREATE` | `on` |
  | `SKETCH_V2_FEATURE_CONSUME` | `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` | `true` |
  | `NAMING_V2_ENABLED` | `true` |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | `on`（test-only，见下） |

- **Undo 分组**：该 canary harness 的 `start` 默认写
  `SKETCH_V2_OUTPUT_UNDO_GROUP=off`；本 e2e 的一次 Undo 需要同时回退
  design+output（C3/W-08 的一次批次=一次 undo 语义），因此按 harness 支持的
  路径在生成后的 `env/ms.env` 中改 `on` 并执行 `stack.mjs restart-ms`。
  Runner 以 `SKETCH_V2_MS_ENV`（生成后的 MS env 文件）为权威校验九个 flag；
  harness 的 `state/stack.json` 仅作记录（其
  `state.SKETCH_V2_OUTPUT_UNDO_GROUP` 仍是 start 时的 `off`）。运行证据里
  `msEnv.*` 与 `state.*` 并列，不隐藏差异。产品默认仍 off。

### 2.2 Web 构建与运行

`playwright.sketch-v2-trim-split.config.ts` 启动自有 Vite（默认 15322，
`reuseExistingServer: false`），构建期 flag：

- `VITE_SKETCH_V2_MODE=enforce`
- `VITE_SKETCH_V2_EDITOR=enforce`
- `VITE_SKETCH_V2_OUTPUT_UI=enforce`
- `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE=enforce`（**test build only**；产品默认 off）
- `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`
- `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅测试构建；冷开前显式 flush）

Playwright：`workers=1`、`retries=0`（base `playwright.config.ts` 纪律）。

### 2.3 运行命令（脱敏）

```powershell
# 1) 隔离栈（私有 backend canary harness；operator 提供；MS 工作树须含 D1 修复）
node docs/canary/c3-v2-sweep-uv-web-20261210/harness/stack.mjs start
# 2) 测试构建需要一次 undo 同时回退 design+output（test-only）：
#    生成后 <harness-root>/env/ms.env: SKETCH_V2_OUTPUT_UNDO_GROUP=on
node docs/canary/c3-v2-sweep-uv-web-20261210/harness/stack.mjs restart-ms

# 3) e2e runner（本仓；config 启用 A1 test flag）
$env:E2E_HUB_URL='http://127.0.0.1:29910'
$env:E2E_MS_URL='http://127.0.0.1:29911'
$env:E2E_WA_URL='http://127.0.0.1:29912'
$env:E2E_AZURITE_ENDPOINT='http://127.0.0.1:29900'
$env:E2E_TEST_USER_EMAIL/PASSWORD=<isolated Hub admin>
$env:SKETCH_V2_MS_ENV='<harness-root>/env/ms.env'
$env:SKETCH_V2_STACK_STATE='<harness-root>/state/stack.json'
powershell -File scripts/e2e-sketch-v2-trim-split.ps1 -OutDir <run-out>

# 4) 清理
node docs/canary/c3-v2-sweep-uv-web-20261210/harness/stack.mjs stop
node docs/canary/c3-v2-sweep-uv-web-20261210/harness/stack.mjs cleanup
```

Runner 拒绝 live 端点/live 端口；显式要求隔离 admin 凭据；只启动/停止自己的
Vite；结束后恢复 Playwright session 文件；对 JSON/日志做 token/路径脱敏；
记录 `docker ps` 前后不变与 MS `/health`。运行期间 live 栈容器未触碰（证据：
`docker-containers-unchanged=True`）。

### 2.4 Phase B 运行（run4–run6，每次独立 seed/文档）

| Run | 时长 | expected | unexpected | flaky | skipped | 结果 |
|---|---|---|---|---|---|---|
| run4 | 181.7 s | 7 | 0 | 0 | 0 | 7 passed |
| run5 | 182.5 s | 7 | 0 | 0 | 0 | 7 passed |
| run6 | 182.0 s | 7 | 0 | 0 | 0 | 7 passed |

（7 = auth.setup + 6 个 cell。）Vite 在整页冷开后偶发
`ws proxy socket error ECONNRESET` 日志，为页面导航断开代理 WebSocket 的非致命
噪声；不影响断言（三次运行同样出现且全部断言通过）。

---

## 3. Cell 1：Trim 整边删除（PASS ×3，Phase B 回归）

生产路径：`草图` → Top → `Sketch.Rectangle` 两点 → `Sketch.Constraint.Fixed`
中心 → 生产水平/垂直驱动尺寸 10/10 → fully constrained。

| 事实 | Phase B 值（run4/5/6 一致） |
|---|---|
| 严格 output（trim 前） | solve `solved`，region=1，**area=100**，outputEligible=true；9 约束 |
| Trim 点击 | `Sketch.Trim` 底边中点；**1** 个 `applySketchEdit` |
| 拓扑结果 | 底边退役；其余 3 条 line id 不变；4 个角点 vertex id 保留；剩余约束 `{fix:1, parallel:1}` |
| 严格 output（trim 后） | kind=`unavailable`，code=`sketch/output-unavailable`，reason=`under-constrained`；outputEligible=false；**0 regions**；BIS record 存在且 0 regions |
| 开环时 Extrude | 0 个 Region chip；确认禁用；**0** `applyFeatureOp`；体积不变 |
| 一次 Undo / Redo / Undo | 恢复 4 边/9 约束 solved/region 1 area 100；Redo 开环；Undo 闭环 |
| 闭环拉伸 | 生产 FeatureDialog 深度 5；**volume=500 mm³**，相对误差 **0**；1 个 `applyFeatureOp` |
| 冷开 | volume=500；4 边；region id 不变；area=100；solve `solved` |

详情与 phase A 相同（见 §10 历史）；Phase B 三次运行全部复验通过。

---

## 4. Cell 2：Split 矩形边中点（D1 关闭；D2 约束语义仍开放）

### 4.1 D1 修复后的真实行为（run4–run6 一致）

- 生产 `Sketch.Split` 在矩形**顶边**中点点击：**1** 个 `applySketchEdit` 批次，
  **成功应用**（私有 MS D1 修复：deleteEntity 按同批已 transfer 的 lineage 放行
  附件目标）。
- 结果：**5** 条 line；源顶边 entity 退役；两条新段共享新铸 split vertex（位于
  顶边中点 ±0.1 mm，canvas 点击按设备像素取整）；4 个角点 vertex id 保留。
- **约束语义（W-08 原策略，D2 仍开放）**：Split 同批删除绑定被退役顶边/其顶点的
  **4** 个约束（`parallel(top,bottom)`、2×`midpoint`、垂直驱动尺寸），**不重建**。
  剩余约束 kinds：`{parallel:1, perpendicular:1, horizontal:1, fix:1, dimension:1}`。
  因此 Split 后的设计**诚实地 under-constrained**（不是 slim "solved"）。
- 严格 output 面：`unavailable` / `under-constrained`、surface 0 Regions；
  但 **BIS `SketchOutputRecord` 仍存在**：**1 Region**，area=**100.7818 mm²**
  （= 幸存的水平宽度驱动 10 × 未被驱动的实际高度 10.078；canvas 点击导致
  设计名义并非精确 10×10）——闭环身份证明成立，outputEligible=false。
- 一次 Undo 恢复 pre-split 4 边/9 约束、solved/eligible/region 1 area 100；
  Redo 再次 split（5 边、5 约束、under）。

### 4.2 产品 UI 重新约束 → solved → Extrude 500

按协调要求，在 Split 后使用**生产 UI**（非测试直写、非放松）重建 fully
constrained：

1. `Sketch.Constraint.Fixed` on 底左角点（shared corner）→ fix 1→2；
2. `Sketch.Constraint.Horizontal` on 两条 split 顶段 → horizontal 1→3；
3. `Sketch.Constraint.Equal` on 两条 split 顶段（equal 长度 → split 点自动落到
   顶边中点）；
4. 生产 `Sketch.Dimension` 垂直尺寸 B-C=10。

结果：约束 `{parallel:1, perpendicular:1, horizontal:3, fix:2, dimension:2,
equal:1}`；严格 output **solved / eligible / region=1 / area=100**。
生产 FeatureDialog 深度 5 → **volume=500 mm³，相对误差 ≤1.2e-16**；1 个
`applyFeatureOp`。一次 Undo 去掉拉伸（volume 0），Redo 恢复 500；整页冷开
volume=500、5 边、region id 不变、area=100。

### 4.3 仍开放

- **D2（约束保留/重建语义）**：Split 删除、不重建受影响约束；是否需要产品级
  自动重建/重绑（或 UI 明确提示重新约束）需另行裁决。本证据仅证明：
  Split 批次本身可落地、闭环身份保留、用户可用生产 UI 重新 fully constrain；
  **不**宣称 Split 后仍 solved。
- Split 中间段/circle→arc/圆/弧/多选仍未覆盖。

---

## 5. Cell 2b：Split 单 owner 直线（PASS ×3）

与 Phase A 相同：1 批应用、2 新边、新铸共享 split vertex、源端点退役
（W-08 §2.5）；output `unavailable`/under、0 regions；Undo 恢复原 line id/几何；
Redo 再分；冷开保持 2 边。该基线证明 Split 写路径本身可用。

---

## 6. Cell 3a：Extend A1 端点身份合并（PASS ×3）

### 6.1 构造（端点精确对齐）

生产 `Sketch.Line` 在固定 Top 视图下用**共享 page x/y 的点击**绘制：

- U 链 `D→A→B→C`（三条 chained line，A/B 共享）；独立边界线 `E→F`。
- 由于同一 page x 在固定轴对齐视图下映射到同一 local x（同一 page y 同理），
  D/A/E 的 local x 完全一致，C/B/F 同理；边界/G 线精确水平。测试从设计事实
  断言：源竖线 |dx|≤1e-7、边界 |dy|≤1e-7、延伸交点距边界端点
  **leftEndpointDistance=0 / rightEndpointDistance=0**（A1 容差 1e-7 内）。
- 4 个 `Sketch.Constraint.Fixed`：底左/底右角点 + 边界两端点。顶部两个源端点
  保持自由（Extend 必须移动它们），因此开口夹具按设计 under-constrained；
  两次 merge 后四个剩余顶点全部 Fixed → 精确 solved。
- 该构造证明：纯 authored click 精度（~1e-3 mm）无法命中 1e-7 端点容差；
  e2e 通过固定视图 + 共享 page 坐标分量使端点精确对齐，并先由设计事实断言
  精确性，再执行 Extend。

### 6.2 A1 真实结果（run4–run6 一致）

- 每次 Extend = **1** 个 `applySketchEdit` 批次；批次含 `updateEntity` +
  `mergeVertices`（web 构建期 A1 flag enforce；无新 RPC/op）。
- 左 merge：survivor=源端点（单/单规则），边界 start vertex **等于**源顶点 ID
  （共享身份）；被 tombstone 的边界端点 ID 消失；Fix 约束保留（**数量不变 4**，
  merge 重绑而非删除）。
- 右 merge：同理；两次 merge 后设计仅剩 **4** 个顶点，约束
  `{fix:4}`，**solved**；严格 output **region=1，area=101.5696 mm²**
  （= 实际闭合矩形宽 × 高 10.078×10.078；canvas 点击设备像素取整；不是硬编码
  100），outputEligible=true。
- 生产 Extrude 深度 5 → **volume=507.848 mm³**（= area×5，**相对误差 0**）。
- 一次 Undo 回退右 merge（profile 重新开环、0 Regions、ineligible），Redo 恢复
  solved/region 1；Extrude undo/redo（0 ↔ 507.848）；整页冷开 volume=507.848、
  4 顶点、region id/area 不变。
- Extend **不新增约束**；A1 的 merge 重绑既有 Fixed 约束（不是删除/复制）。

### 6.3 口径说明

- 协调示例为 “10×10 → area 100 → 500”。真栈 UI 的 authored click 在每个轴
  约有 **0.078 mm** 的设备像素取整漂移（与 W-08 早期测得的 10.078 一致）；
  本证据按“真实内核质量属性/严格 output”原则断言**实际闭合矩形**的解析
  area/volume，而不是把 100/500 硬编码到几何不成立的夹具上。若需要精确
  100/500，应在闭环后显式加 10×10 驱动尺寸（当前 4 Fixed 角点会与 10×10
  尺寸冲突，需先删除/替换 Fixed；属夹具/交互设计，不影响 A1 合并事实）。
- 不宣称 Onshape 1:1；SK-E02 live 仍未采集。

---

## 7. Cell 3b：Extend 内部交点（A2 未自动）— BLOCKED（如实记录）

- A1 flag 在测试构建中为 `enforce`，但本 cell 的 fixture 为**内部交点**：
  期望交点距边界端点
  `[1.0299, 10.9622, 11.0300, 0.9622] mm`（全部 ≫1e-7；测试显式断言
  `min > 1e-3`），因此 A1 **正确地不触发**。
- 真实结果：仅 geometry-only `updateEntity`（每次 1 个 `applySketchEdit`），
  端点精确移到边界线（≤1e-6）且 vertex id 保留；**不创建共享身份**；
  output `unavailable`/under、**0 Regions**；BIS 0 Regions；Extrude 0 chip、
  确认禁用、0 `applyFeatureOp`。
- A2（内部交点自动分割/闭环）未实现、默认不自动；因此“内部交点 → 闭环 →
  拉伸体积”oracle 保持 **BLOCKED**，不以非法状态冒充闭环。若未来 A2 获批，
  需按设计文档的显式确认/T-junction/Trim 工作流另立真栈证据。

---

## 8. Cell 4：失败负例（PASS ×3）

- 生产 `Sketch.CenterCircle` 画圆（r≈5）；生产 `Sketch.Extend` 点击圆周。
- 稳定拒绝：toast `该曲线类型暂不支持延伸（当前支持直线/圆弧）`；内部矩阵稳定码
  `web-sketch-v2-edit/extend-unsupported`（legacy 文案键
  `partStudio.sketch.extend.unsupported` 不插值 `{{code}}`，属轻微诊断缺口）。
- **零写**：`applySketchEdit` 增量 **0**；sketchRevision=2、designHash、
  entity id 集合、圆几何均不变；BIS 快照不变；无 body，体积 0 不变；
  Extend 工具保持活动（可重试）。

---

## 9. 新观察 / 仍开放

1. **D1 已关闭**：共享端点矩形 Split 在 D1 修复后的当前 MS 上成功；
   本文件提供其真栈 UI 证据（此前 `C2-W08-SPLIT-ATTACHMENT-ORDER-FIX-...` 的
   §4.1 真栈复跑项由此关闭）。
2. **D2（约束保留语义）仍开放**：Split 删除受影响约束、不重建；本 e2e 用生产
   UI 重新约束得到 solved/area 100/500。产品是否应自动重建/重绑或明确提示，
   需另行裁决；不得把本证据解读为 “Split 后仍 solved”。
3. **A1 已真栈关闭（E3）**：端点精确对齐 → merge → 共享身份 → solved →
   Region=1 → 原生体积；此前 A1 jsdom 证据的“真栈未跑”项由此关闭。
4. **A2 未实现/不自动**：内部交点 0 Regions、0 Extrude 保持 BLOCKED；
   `SK-E02` live（Onshape Extend 是否自动约束/分割/闭环）仍 not-collected；
   不宣称 1:1。
5. **authored click / 设备像素取整**：本真栈的设计名义几何不是精确 10×10
   （矩形设计名义 10.078；A1 闭合矩形 10.078×10.078）。e2e 的几何 oracle 均
   由实际设计推导（A1 area 101.5696 / volume 507.848；Split post-under BIS
   area 100.7818；重新约束后严格 100/500）；不得把 100/500 硬编码到不成立的
   几何上。
6. **under-constrained output 面**：`getSketchV2Output` 返回 `unavailable`
   （reason=`under-constrained`）；BIS `SketchOutputRecord` 仍存在且
   outputEligible=false（Split post-under 为 1 Region/area 100.7818；open wire
   为 0 Regions）。下游 Extrude fail-closed。
7. **诊断文案缺口**：`extend-unsupported` 等复用 v1 文案键，toast 不含稳定码；
   负例以确定性文案 + 零写断言为准。
8. **Undo 分组依赖**：一次 Undo 同时回退 design+output 需要隔离栈
   `SKETCH_V2_OUTPUT_UNDO_GROUP=on`（test-only）；runner 以 MS env 文件校验。
9. **Vite 代理噪声**：冷开导航时 `ws proxy socket error ECONNRESET` 偶发；
   非致命。
10. **未覆盖**：Trim 中间段/circle→arc/拖扫、Split 圆/弧、Extend 弧/共享端点
    all-owner、external/projected 目标、Offset/Fillet/Chamfer、多选
    all-or-nothing、视觉基线、产品启用/发布/CCB。

---

## 10. Phase A 历史（run1–run3，D1/A1 落地前）

为保留缺陷发现与验收轨迹，记录此前三次运行（同一 spec 的 Phase A 版本）：

| Run | 时长 | expected | unexpected | flaky | 结果 |
|---|---|---|---|---|---|
| run1 | 127.4 s | 5 | 1 | 0 | Trim/单 owner Split/内部 Extend/负例 pass；矩形 Split FAIL |
| run2 | 128.1 s | 5 | 1 | 0 | 同上 |
| run3 | 128.3 s | 5 | 1 | 0 | 同上 |

- 矩形 Split 当时被 MS 稳定拒绝 `sketch/entity-in-use`
  （`entity … is an attachment target of new entity v2split:c1`），零写；
  4 边/9 约束/revision/designHash/pre-split Region/BIS 全不变。根因：私有
  materializer 的 deleteEntity 按附件载荷旧 entityId 判定，未读取同批 transfer
  后的 lineage。该缺陷由私有修复关闭（见
  `C2-W08-SPLIT-ATTACHMENT-ORDER-FIX-EVIDENCE-2026-12-10.md`），Phase B 复跑
  通过。
- 当时 Extend 只有 geometry-only（A1 未实现）；内部交点闭环 BLOCKED。A1 落地
  后 Phase B 增加端点对齐正例（Test 3a），内部交点保持 BLOCKED（Test 3b）。
- 当时负例/Trim/单 owner Split 的结论与 Phase B 一致。

---

## 11. 边界声明

- 未修改产品 `src/**`、shared、私有仓源码或 RPC 契约；只更新 e2e/spec/config/
  runner/本文档；测试未直接发写 RPC（所有写均来自生产 UI 工具/对话框）。
- 隔离栈为当前工作树源码（tsx）+ 同源 shared `dist/`；产品默认 flags 不变；
  A1 与 undo-group 为 test-only。
- 未经授权不 commit/push/publish；本证据不构成发布、产品启用、1:1 或 CCB 签字；
  A2/SK-E02/D2 等开放项保持开放，不用放松断言换取绿色。

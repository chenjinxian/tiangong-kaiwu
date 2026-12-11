# R-FEAT-15 特征 UI 真栈 e2e 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 R-FEAT/Phase 1
> 完成、不是 CCB 批准、不是 Onshape 1:1、不是 release。** 未 commit / push / publish。
> 真实用户数据未触碰；live 栈未停止/未改动。产品默认仍 off；只有隔离测试栈与
> 测试 Vite 构建开启 enforce 组合。Gate 不变：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
>
> **结论：** 同一代码 / 同一 flags 连续两跑 **run1 / run2 全绿**（每跑 setup +
> 3 个 cell，expected 4 / unexpected 0 / flaky 0 / skipped 0）。全部为真实生产
> UI 路径（SketchDialog / 草图工具 / FeatureDialog / 特征树） + 真实 worker 求解 +
> ACIS 原生 `getMassProperties` 实测，无 mock、无测试直写设计数据：
> - **Symmetric extrude（v2 output Region）**：10×10×5「对称」= **500 mm³**
>   （后端语义：`distance` 是总深，实体跨 ±d/2；质心 z=0），run1 rel 1.14e-16 /
>   run2 rel 0；持久 `symmetric:true` + 恰一 RegionRefV2；一次 Undo→0、
>   Redo→500、冷开 500；under-constrained 输出与 v2 编辑门均零写。
> - **Boolean add + subtract（v2 output Region）**：基体 500；20×20 含基体
>   union → **2000 mm³**（rel 1.14e-16）；完全内含 4×2 subtract → **1960 mm³**
>   （rel 1.16e-16）；持久 `operation:"add"` / `"remove"` + canonical
>   `regionRefs`；一次 Undo→2000、Redo→1960、冷开 1960 且操作链 `new,add,remove`。
>   无上游时 加入/移除 页签禁用且取消零写；under-constrained 输出零写。
> - **Revolve（v2 output Region + v2 line axis）**：求解后 4×4 矩形 r=9.9377198697、
>   R=13.9377198697、h=4、axis x=0 绕竖直线 360° → **1200.1037989594 / 1200.1037989593 mm³**
>   （解析 π(R²−r²)h=1200.1104973851，rel 5.58e-6，ACIS 多面体求积）；
>   持久 `regionRefs` + canonical `axisRefV2` + `fullRevolve:true` +
>   `operation:"new"`；未选轴确认禁用且零写；一次 Undo→0、Redo 同值、冷开同值；
>   v2 旋转编辑门零写。

---

## 1. 覆盖审计与选片

### 1.1 既有覆盖（未重复）

| 域 | 既有证据/规格 | 本切片处理 |
|---|---|---|
| v2 草图创建 → 盲拉伸 | `sketch-v2-create-extrude.spec.ts`（真栈，500/πr²h、undo/redo/冷开、under 负例） | 作为回归基线参考，未重跑；本切片用同族生产 UI 路径 |
| v2 Hole（throughAll / counterbore / countersink / 画布拾取） | `sketch-v2-hole.spec.ts` + C3 证据（3 跑 6/6） | 未重复 |
| v2 Sweep / extrude upToVertex / Loft | `sketch-v2-sweep-uptovertex.spec.ts` + C3 证据 | 未重复 |
| Trim / Split / Extend | `sketch-v2-trim-split-extend.spec.ts` | 未重复 |
| 表达式 / driven / 画布拾取 | `sketch-v2-expression-driven.spec.ts` + R-SKETCH-14-16/19-20 证据 | 未重复 |
| Extrude 变体（upToNext/upToSurface/upToVertex/draft/thin-wall/second-direction） | `extrude-*-ui.spec.ts` 家族（**legacy v1 路径**，非 v2 output 消费） | 本切片只选 **symmetric**（v2 output 路径未覆盖）；upTo* 仍未在 v2 UI 覆盖，见 §7 |
| 体布尔 unite/subtract/keepTools/连续布尔 | `boolean-bodies.spec.ts`（UI 语义、无体积 oracle、无冷开） | 未重复；本切片覆盖的是 **FeatureDialog 作用域页签（加入/移除）在 v2 output 上** 的体积/参数/零写 |
| 体布尔 intersect | `boolean-intersect-ui.spec.ts` / `boolean-intersect.spec.ts` | 未重复 |
| Revolve（v1 多面域） | `revolve-multi-region.spec.ts`（legacy v1） | v2 output + v2 line axis 的 revolve 未覆盖 → 本切片新 cell |
| 抑制/删除树语义 | `feature-pattern-tree-ops.spec.ts` / `newbody.spec.ts` | 未重复；v2-driven 行抑制/删除未覆盖，见 §7 |
| 特征编辑（legacy v1 对话框回显） | `feature-flow-parity.spec.ts` | v2 编辑为产品 fail-closed；本切片只作零写负例，见 §5/§7 |

### 1.2 本切片选择的 3 个高价值未覆盖 production-UI cell

1. **Symmetric extrude（v2 output Region）**：验证「对称」变体在 v2 消费路径上的
   参数/体积/质心/undo/redo/冷开，以及 v2 编辑门与 under-constrained 门零写。
2. **Boolean add + subtract（FeatureDialog 作用域页签，v2 output Region）**：
   验证加入/移除页签的真实 union/subtract 体积、持久 `operation`、无上游门禁、
   under-constrained 门零写、undo/redo/冷开。
3. **Revolve（v2 output Region + v2 line axis）**：验证 `axisRefV2` 稳定轴必选门、
   真实环形柱体积、持久 refs、undo/redo/冷开、v2 编辑门零写。

**未选择（有意）**：extrude upToNext/upToSurface/upToVertex 的 v2 UI 变体、Hole
tip/upToNext/multi-target、体布尔 keepTools/intersect、v2-driven 行抑制/删除、
partial-angle revolve。原因见 §7。

---

## 2. 环境与 flags（全部 test-only）

- **隔离栈**（与 live 完全隔离；两跑后已 `cleanup`）：Hub **29950** / MS **29951** /
  WA **29952** / Azurite **29940-29942** / Postgres **29962** / Redis **29969** /
  Maildev **29955/29985**；Web Vite 测试服务器 **15329**（独立 server，
  `reuseExistingServer=false`）。与 live 5300/5301/5400/5401/5402/5403/
  10500-10502/1080 及既有 291xx/297xx/29910-29932/15315/15320 canary 不相交。
- **MS**：私有后端仓 **当前工作树源码经 `tsx` 运行**（不是 dist/发布产物）；
  `@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其 `dist/` 已按当前
  工作树源码构建。宿主进程使用独立 `USERPROFILE/APPDATA/LOCALAPPDATA`，不共享
  live 进程缓存。
- **隔离 MS flags（仅测试；产品默认全 off）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | **`on`**（本切片任务环境；cell 只用标准 feature undo） |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |
  | `DIRECT_EDIT_GUARD_MODE` | `enforce` |

- **Web 测试构建**（Vite `127.0.0.1:15329`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`、
  `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在 push 边界前跑 Undo/Redo；
  冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持缺省 off：特征创建走 legacy
  `insertFeature` 行、仅携带 additive v2 refs；v2 编辑保持产品 fail-closed。
- **Fixture**：每个 cell 新建独立 B-model 项目/iModel，首开由产品 resolver 创建
  默认 Part Studio（无预置 v2 草图/output fixture）；每 cell 项目名含时间戳，
  互不污染。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-feature-gaps.ps1 `
      -OutDir <temp>/rfeat15-evidence-final/runN
  ```

  Runner 拒绝 live 端口；校验隔离 MS `SKETCH_V2_CREATE=on`、
  `SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_OUTPUT_UNDO_GROUP=on`；
  workers=1、retries=0（红即真红，无重试）。
- **隔离 harness**：私有仓 canary 目录下的 test-only clone（`stack.mjs` +
  `docker-compose.yml`，独立 compose project/volumes），未提交；源码/路径不进入
  公开仓。

---

## 3. 运行统计（run1 / run2，最终 spec）

| 指标 | run1 | run2 |
|---|---|---|
| setup（登录；跳种子重置） | PASS（1 s） | PASS（3 s） |
| cell 1 Symmetric extrude | **PASS（120 s）** | **PASS（75 s）** |
| cell 2 Boolean add + subtract | **PASS（105 s）** | **PASS（145 s）** |
| cell 3 Revolve | **PASS（69 s）** | **PASS（80 s）** |
| expected / unexpected / flaky / skipped | 4 / 0 / 0 / 0 | 4 / 0 / 0 / 0 |
| 总时长（JSON stats） | 300.8 s | 312.4 s |

同一代码与 flags；每跑均 setup + 3 cell。每 cell 自建新项目/文档；冷开通过
显式 flush + 整页导航建立新的 per-session briefcase。整页导航收尾偶见良性
Vite WS 代理 `ECONNRESET/ECONNABORTED`（页面关闭连接），不影响断言。

**Spec 迭代历史（非产品缺陷，如实记录）**：
1. 首轮 symmetric oracle 误按「每侧 5」假设 1000 mm³；实测 500。核对后端
   `FeatureTypeRegistry` 语义后确认 `symmetric.distance` 是**总深**（实体跨
   ±d/2），修正 oracle 为 500 + 质心 z=0。非产品缺陷。
2. Boolean 首版用 4×4 与基体 1 mm 重叠；自由点击位置有 ~0.06 mm 噪声，使
   重叠宽度与并集体积偏 2.1e-3。改为位置无关的精确 oracle：20×20 完全含基体
   （union 体积=加体自身 2000），4×2 完全内含（subtract 精确移除 40）。非产品缺陷。
3. Revolve 首版用硬编码 384π；点击位置噪声使求解后的径向对
   r≈9.9377/R≈13.9377（宽高仍精确 4）。改为从 strict output 求解几何计算
   π(R²−r²)h；实测与 oracle rel 5.58e-6（ACIS 多面体求积），nominal 384π
   差 0.52% 已如实登记。非产品缺陷。
4. 小草图（4×4/4×2）的 Fixed 约束点选在固定 20 mm 视野 padding 下只有几像素
   命中区，精确投影点击偶发 miss。Spec 侧处理：Fixed 点选前用生产相机
   `zoomToVolume` 收紧到草图附近（pad 2 mm），并在同一投影顶点附近做 ±5 px
   的有限点击搜索；每次命中都断言 fix 约束落在 **vertex**（不是 edge）。
   这不是产品绕过：仍是真实画布 pick + 标准 Fixed 工具；大矩形不受影响。
5. 更早的调试运行不计入最终证据。最终 run1/run2 之间无失败、无 flake、无重试。

---

## 4. 实际观测（run1 / run2）

### 4.1 Cell 1 — Symmetric extrude（v2 output Region）

真实 UI 路径：生产 `SketchDialog` → 树 `Top` → 生产 `Sketch.Rectangle`
两点对角 → 生产 `Sketch.Constraint.Fixed`（固定角点）→ 生产 `Sketch.Dimension`
horizontal=10 + vertical=10 → fully constrained → 退出 → 生产 `FeatureDialog`
拉伸、作用域 **新建**、深度 5、勾选 **对称** → 确认。

| 事实 | 实测（run1 / run2） |
|---|---|
| （参考）blind 基体（boolean cell） | **499.9999999999999 / 499.9999999999999** |
| Symmetric 体积 | **500.00000000000006 / 500 mm³**（解析 10×10×5=500；rel **1.1368683772161603e-16 / 0**） |
| 质心 z | **0 / 0**（非对称 blind 会偏离；证明跨草图平面 ±d/2） |
| 持久 params（BIS `Feature.Params`） | `symmetric:true`、恰 1 条 additive `regionRefs`（`kind:"region"`、`refVersion:2`、scope pins 完整、`regionId`/`signature`/`sketchRevision`/`designHash`/`paramsVersion:2`）；无 legacy `regions` |
| 一次 Undo | 移除实体/特征、体积 **0**；草图 design head 保留 |
| 一次 Redo | 恢复对称体，体积回 **500** |
| 冷开（flush + 整页导航 → 新 per-session briefcase） | **500.00000000000006 / 500**（与冷开前逐位一致）；`symmetric:true` + RegionRefV2 保留 |
| transport | `createSketchV2=2`、`applySketchEdit=5`、`applyFeatureOp=1`（每次用户动作恰一提交；第 2 张草图为负例） |

**零写负例/门禁**：
- **v2 编辑门**：双击 `拉伸 1` → 生产编辑对话框出现
  `part-studio-feature-dialog-v2-edit-sketch-hint`，确认按钮 **disabled**；取消后
  `applyFeatureOp` 增量 **0**，体积/特征行不变。即当前产品没有 v2 编辑写路径，
  R-FEAT-15 候选中的「编辑 extrude 参数」正向路径 **不可用（产品 fail-closed）**。
- **under-constrained**：新建仅圆心圆（无 fix/尺寸），outputEligible=false；
  同一拉伸对话框显示稳定
  `web-sketch-v2-output/output-unavailable` + reason `under-constrained`，确认
  禁用；`applyFeatureOp` 增量 **0**；featureRows=1、bodyRows=1、
  `LubanCAD.OpLogEntry`=**16**、sketchRevision/designHash/outputRevision/
  outputEligible 与体积均不变。

### 4.2 Cell 2 — Boolean add + subtract（FeatureDialog 作用域页签，v2 output Region）

真实 UI 路径：基体 10×10×5（新建）→ 第二张 v2 草图 20×20（完全含基体）→
拉伸页签 **加入** → union；第三张 v2 草图 4×2（完全内含）→ 拉伸页签 **移除** →
subtract。草图/约束/尺寸/特征均生产 UI；体显示用生产 tree eye 隐藏/恢复仅为
避免共面草图点被实体遮挡，不改变几何/参数。

| 事实 | 实测（run1 / run2） |
|---|---|
| 基体 | **499.9999999999999 / 499.9999999999999**（解析 500） |
| Union（20×20 含基体） | **1999.9999999999998 / 1999.9999999999998 mm³**（解析 20×20×5=2000；rel **1.1368683772161603e-16**） |
| Subtract（完全内含 4×2） | **1960.0000000000002 / 1960.0000000000002 mm³**（解析 2000−4×2×5=1960；rel **1.1600697726695514e-16**） |
| 持久 params | `operation:"add"` / `"remove"` 的 extrude 行各一；各自恰 1 条 canonical `regionRefs`（全 pins）；无 legacy `regions` |
| 活动体 | union/subtract 后恰 1 个 active body |
| 一次 Undo | 移除 subtract 特征，体积 **2000** |
| 一次 Redo | 恢复 **1960** |
| 冷开 | **1960.0000000000002**；特征操作链 **`new,add,remove`** 保留 |
| transport | `createSketchV2=4`、`applySketchEdit=13`、`applyFeatureOp=3`（每次确认恰一 op；含负例草图） |

**零写负例/门禁**：
- **无上游布尔门禁**：基体创建前打开拉伸对话框，**加入/移除页签均 disabled**
  （title 提示需已有实体）；取消后 `applyFeatureOp` 增量 0、特征行不变。
- **under-constrained 移除门**：第四张仅圆心圆（outputEligible=false）打开拉伸，
  确认禁用并显示 `web-sketch-v2-output/output-unavailable` +
  `under-constrained`；`applyFeatureOp` 增量 0；featureRows/bodyRows/OpLog
  （**40**）/subtract 草图 provenance/体积 1960 均不变。

### 4.3 Cell 3 — Revolve（v2 output Region + v2 line axis）

真实 UI 路径：一张 v2 草图内 4×4 矩形（径向约 10..14）+ 竖直线轴（x≈0）；
矩形 Fixed 角点 + 两方向尺寸；轴线 Fixed 两端；生产 `FeatureDialog` 旋转、
作用域 **新建**、轴下拉选中 canonical output line、全方位旋转 360° → 确认。

| 事实 | 实测（run1 / run2） |
|---|---|
| 求解轮廓 | r=**9.93771986970684**、R=**13.93771986970684**、h=**4**、axisX=**0**（宽/高精确 4；径向对因点击位置噪声约内移 0.0623） |
| 解析体积 | π(R²−r²)h = **1200.1104973850852 mm³**（nominal 10/14 的 384π=1206.3715789784806，差 0.52%） |
| 实测体积 | **1200.1037989593972 / 1200.1037989593237 mm³**；rel **5.581507455018237e-6 / 5.581507516214017e-6**（ACIS 多面体求积，1e-4 内） |
| 持久 params | `regionRefs` 恰 1 条（canonical region/scope pins）；`axisRefV2:{sketchId, entityId}`（canonical output line）；`fullRevolve:true`；`operation:"new"`；无 legacy `axis`/`regions`/`angle` |
| 一次 Undo | 体积 **0**，revolve 特征行移除 |
| 一次 Redo | 恢复同一体积 |
| 冷开 | **1200.1037989593972 / 1200.1037989593237**（同值）；`fullRevolve`/`axisRefV2`/`regionRefs` 保留 |
| transport | `createSketchV2=1`、`applySketchEdit=7`、`applyFeatureOp=1` |

**零写负例/门禁**：
- **v2 轴必选门**：未选轴时确认 **disabled**；强制点击后 `applyFeatureOp` 增量 0，
  特征行/OpLog/provenance/体积不变。
- **v2 编辑门**：双击 `旋转 1` → `part-studio-feature-dialog-v2-edit-sketch-hint`
  可见、确认 disabled；取消后 op 增量 0、体积/特征行不变。即「revolve 编辑」
  正向路径当前 **不可用（产品 fail-closed）**，本切片只证明了零写门。

---

## 5. 零写/一次提交汇总

| Cell | 失败动作 | 稳定码/门 | `applyFeatureOp` 增量 | 其他零写断言 |
|---|---|---|---|---|
| Symmetric | under-constrained 输出确认 | `web-sketch-v2-output/output-unavailable` @ `under-constrained` | 0 | featureRows=1、bodyRows=1、OpLog=16、provenance、体积 500 |
| Symmetric | v2 编辑（双击） | `v2-edit-sketch-hint` + 确认 disabled | 0 | 体积/特征行不变 |
| Boolean | 无实体时 加入/移除 | 页签 disabled + 取消 | 0 | 特征行不变 |
| Boolean | under-constrained 移除确认 | 同上稳定码/reason | 0 | featureRows/bodyRows/OpLog=40/provenance/体积 1960 |
| Revolve | 未选轴强制确认 | 确认 disabled | 0 | 特征行/OpLog/provenance/体积不变 |
| Revolve | v2 编辑（双击） | `v2-edit-sketch-hint` + 确认 disabled | 0 | 体积/特征行不变 |

每个正向用户动作恰一提交：3 个 cell 的 `applyFeatureOp` 分别为 **1 / 3 / 1**；
`createSketchV2` 与 `applySketchEdit` 与生产 UI 动作数一一对应（含各自负例草图）。

---

## 6. 工件与清理

| 工件 | 路径 | 说明 |
|---|---|---|
| Spec（新） | `luban-cad/apps/web/e2e/sketch-v2-feature-gaps.spec.ts` | 3 个 cell + 生产 UI helper + 只读探针/ECSql 快照 |
| Playwright config（新） | `luban-cad/apps/web/playwright.sketch-v2-feature-gaps.config.ts` | 独立 Vite :15329；`reuseExistingServer=false` |
| Runner（新） | `scripts/e2e-sketch-v2-feature-gaps.ps1` | live 端口拒绝、flags 校验、脱敏证据、session 恢复 |
| tsconfig（改） | `luban-cad/apps/web/tsconfig.e2e.json` | include 新 config |
| 证据输出（仓外、脱敏） | `<temp>/rfeat15-evidence-final/{run1,run2}` | JSON/list 日志/截图/flags；无 token/绝对私有路径 |
| 隔离 harness（私有仓 test-only，不提交） | 私有 canary 目录 `r-feat-15-feature-ui-20261210/harness` | 独立 compose project/volumes；源码/证据留在私有仓 |
| 本文 | `docs/architecture/R-FEAT-15-FEATURE-UI-E2E-EVIDENCE-2026-12-10.md` | 新证据文档 |

**未修改**：产品 `src/**`、`@luban-cad/shared`、RPC/契约/schema、私有后端源码、
capability 注册表、`docs/README.md`/checkpoint/board/backlog/freeze/contracts。
未 commit / push / publish。

**清理验证**：两跑后 harness `cleanup`（宿主 Hub/WA/MS 进程 + `compose down -v`
+ 删 env/state/logs/cache/profile）。验证：29940-29942/29950-29952/29955/
29962/29969/29985 与 15329 无 LISTENING；canary 容器/卷已删除；live 9 个容器
（`luban-bff` + `tiangong-kaiwu-release-*`）名称与镜像与运行前一致；live 未停止/
未改动；真实用户数据未触碰。

---

## 7. 仍开放 / 诚实缺口

1. **Extrude upToNext/upToSurface/upToVertex 的 v2 UI 变体未覆盖**：v2 消费模块
   支持这些 endBound，但本切片只选了 symmetric；既有 `extrude-*-ui.spec.ts`
   仅为 legacy v1 路径。可在后续 R-FEAT-15 增量补 cell。
2. **Hole tip/upToNext/multi-target** 仍属 R-FEAT-13 开放尾项，未在本切片覆盖。
3. **体布尔 keepTools/intersect** 已有 `boolean-bodies.spec.ts` /
   `boolean-intersect-ui.spec.ts` UI 语义覆盖（无体积 oracle/冷开）；未重复。
4. **v2-driven 行抑制/删除**未覆盖（通用树 op 已由 pattern/newbody 规格覆盖）；
   若后续认为 v2 output 消费下的抑制/重建语义高风险，应单开 cell。
5. **Revolve 仅 360° 全周**；partial angle、`removedMaterial` 操作、多 Region
   旋转、轴编辑均未覆盖。**v2 特征编辑为产品 fail-closed**，因此「编辑
   revolve/extrude 参数并验证重建」的正向 cell 当前无法实现，只能记录零写门；
   这不是测试遗漏，而是产品当前边界（需要独立决策/实现后才能补正向证据）。
6. **Symmetric 语义**：`distance` 是总深（实体跨 ±d/2），本切片已按此 oracle
   记录；若后续产品改为「每侧 depth」，证据需重钉。
7. **小草图点选鲁棒性**：Fixed 点选在固定 20 mm 视野下命中区仅几像素，spec 采用
   生产相机收紧 + 同一投影顶点 ±5 px 有限搜索；不是产品缺陷，但说明该交互的
   可测试性/可用性可在后续 UX 切片评估。
8. **无视觉基线、无多用户/真实 session 并发、无性能基线、无 release/CCB/
   产品启用、无 Onshape 1:1 宣称。** 隔离栈与测试 Vite 构建均为 test-only；
   产品默认保持 off；Gate/Stage 不变。

---

## 8. 不宣称

- 不宣称 R-FEAT-15 完成、C3/v2 完成、特征 UI 全变体对等、Onshape 1:1。
- 不宣称 v2 编辑/抑制/删除可用；相反，本证据明确记录 v2 编辑为 fail-closed。
- 不宣称 Gate/Stage/release 进展：**G0 NO-GO / G1 formal 0/15 / G2 未冻结 /
  G3 未开始 / Stage 1 未启动 / 无 release。**

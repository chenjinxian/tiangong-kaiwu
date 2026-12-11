# C3 v2 Hole 变体（Counterbore / Countersink）+ 画布拾取 真栈 UI E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 C3/v2 完成、
> 不是 CCB 批准、不是 Onshape 1:1、不是 release。** 未 commit / push / publish。
> 真实用户数据未触碰；live 栈未停止/未改动。产品默认仍 off；只有隔离测试栈与
> 测试 Vite 构建开启 enforce 组合。Gate 不变：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
>
> **结论：** 同一代码 / 同一 flags 连续三跑 **run1 / run2 / run3 全绿**
> （每跑 setup + 5 个 cell，expected 6 / unexpected 0 / flaky 0 / skipped 0）。
> 全部为真实生产 UI 路径 + 真实 worker 求解 + ACIS 原生
> `getMassProperties` 实测，无 mock：
> - 回归（既有 cell 1）：10×10×5 板 **500 mm³**；Ø2 throughAll 孔
>   **484.29281710245203 / 484.2928171024521 / 484.292817102452 mm³**
>   （解析 500−5π=484.29203673205103；相对误差
>   **1.6113632721876581e-6 / 1.6113632723050323e-6 / 1.611363272070284e-6**，
>   run1/run2/run3）；一次 Undo→500、Redo 与冷开逐位一致；
>   under-constrained 负例保留（稳定 fail-closed、零写）。
> - Counterbore：Ø2 throughAll + 沉头 Ø4 深 1 →
>   **474.86871634308375 / 474.86871634308375 / 474.86871634308363 mm³**
>   （解析 500−8π=474.8672587712816；相对误差
>   **3.0694299832168847e-6 / 3.0694299832168847e-6 / 3.069429982977477e-6**，
>   1e-4 容差内）；持久 params 含 `holeStyle:"counterbore"`、
>   `counterboreDiameterMm:4`、`counterboreDepthMm:1`、canonical
>   `positionRefsV2`（无 legacy 键）；一次 Undo→**500**、Redo→同一 counterbore
>   体积、冷开逐位一致且 params 保留。
> - Countersink：Ø2 throughAll + 倒角 Ø4、包含角 90° →
>   **480.1041560617308 / 480.10415606173086 / 480.1041560617308 mm³**
>   （解析 500−19π/3=480.1032465272646；相对误差
>   **1.8944559795577986e-6 / 1.8944559796761969e-6 / 1.8944559795577986e-6**）；
>   锥深 = 1（`h=(R−r)/tan(angle/2)`，角度=包含角）；持久 params 含
>   `holeStyle:"countersink"`、`countersinkDiameterMm:4`、
>   `countersinkAngleDeg:90`、canonical `positionRefsV2`。
> - 画布拾取（R-SKETCH-19，`VITE_SKETCH_V2_CANVAS_PICK=enforce`）：空白点击稳定
>   `web-sketch-v2-canvas-pick/miss @ canvas.pick`，零 `applyFeatureOp`、零特征/
>   body/体积变化（保持 **500**），确认禁用、列表行未勾选；随后按钮武装 + 画布
>   命中圆心 → 勾选**同一**候选键、提交载荷 `positionRefsV2` 为 canonical
>   `{kind:"vertex", sketchId, entityId, vertexId, role:"center"}`，体积
>   **484.29281710245203 / 484.292817102452 / 484.2928171024521 mm³**
>   （与列表选择路径的解析 oracle/载荷等价）。

---

## 1. 工件（仅新增/更新 test-only；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Spec（扩展） | `luban-cad/apps/web/e2e/sketch-v2-hole.spec.ts`（新增 counterbore / countersink / canvas pick 三个 cell + 共享 setup helpers；既有两个 cell 与断言保留） |
| Playwright config（更新） | `luban-cad/apps/web/playwright.sketch-v2-hole.config.ts`（新增测试构建 `VITE_SKETCH_V2_CANVAS_PICK=enforce`） |
| Runner（更新 evidence 行） | `scripts/e2e-sketch-v2-hole.ps1` |
| 证据输出（仓外、脱敏） | `%TEMP%\c3-v2-hole-variants-20261210\evidence\{run1,run2,run3}`（JSON、日志、17 张截图/跑、flags、runner 环境） |
| 隔离栈 harness（私有仓 test-only，不提交；源码/证据留在私有仓） | 既有 canary harness（`docs/canary/c3-v2-sweep-uv-web-20261210/harness/stack.mjs` + `docker-compose.yml`），以 `C13_ROOT` / `C13_COMPOSE_PROJECT` 覆盖到本切片 299xx 段；未改私有源码 |

五个 cell（每 cell 自建全新 B-model 文档，全部草图/特征经生产 UI 创建）：
1. `standard Sketch.Rectangle + h/v dimensions -> 500 -> hole -> 500-5pi ->
   undo/redo/cold reopen; under-constrained fail-closed`（回归，既有断言保留）；
2. `SUBSTITUTE (circle plate): ...`（既有回归 cell，保留）；
3. `counterbore: 10x10x5 plate + Ø2 throughAll + Ø4x1 cbore -> 500-8pi;
   undo/redo/cold reopen`（新）；
4. `countersink: 10x10x5 plate + Ø2 throughAll + Ø4x90deg csink ->
   500-19pi/3`（新）；
5. `canvas pick: pick circle center from the viewport -> same positionRefsV2/
   volume as the list; blank click miss is zero-write`（新）。

未修改 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
`docs/README.md` 或其他架构总表/冻结文件。

---

## 2. 环境与命令

- **隔离栈**（与 live 完全隔离；三跑后已 `stop` + `compose down -v` +
  harness cleanup）：Hub **29910** / MS **29911** / WA **29912** /
  Azurite **29900-29902** / Postgres **29932** / Redis **29979** /
  Maildev **29925/29980**；Web Vite 测试服务器 **15315**（独立 server，
  `reuseExistingServer=false`）。与 live 5300/5301/5400/5401/5402/5403/
  10500-10502/1080 及既有 291xx/297xx canary 不相交。
- **MS**：私有后端仓 **当前工作树源码经 `tsx` 运行**（不是 dist/发布产物）；
  `@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其 `dist/` 已按
  当前工作树源码构建（含 additive `positionRefsV2` 严格 parser；本切片未改
  shared/私有源码）。宿主进程使用 canary 根下独立 `USERPROFILE/APPDATA/
  LOCALAPPDATA`，不共享 live 进程缓存。
- **隔离 MS flags（仅测试；产品默认全 off）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | **`off`**（本切片只用标准 feature undo；runner 记录 warning，cell 通过） |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |

- **Web 测试构建**（Vite `127.0.0.1:15315`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  **`VITE_SKETCH_V2_CANVAS_PICK=enforce`**（R-SKETCH-19；产品默认 off）、
  `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`、
  `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在 push 边界前跑 Undo/Redo；
  冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持缺省 off：孔创建走 legacy
  `insertFeature` 行、仅携带 additive `positionRefsV2`。
- **Fixture**：真实 LubanCAD **1.0.5** iModel（一个完整 scoped Part Studio +
  init BodySolid + 一张空 v2 草图），SHA-256
  `5c1ed9c9af72b6857f1094ef8abab8cb5e3bd39f692f60257a3a4431860a1c0b`，scope
  `c3-v2-extrude-e2e-scope-20261209`；经隔离 Hub `fromBaseline` 上传并由 WA
  转 CloudSqlite baseline；每次 cell 使用新项目名/库名。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-hole.ps1 `
      -OutDir <temp>/c3-v2-hole-variants-20261210/evidence/runN
  ```

  Runner 拒绝 live 端口；校验 fixture 存在；如提供 `SKETCH_V2_STACK_STATE`
  则强制要求隔离 MS `SKETCH_V2_CREATE=on` 且 `SKETCH_V2_FEATURE_CONSUME=on`
  （本栈均满足；`SKETCH_V2_OUTPUT_UNDO_GROUP=off` 仅告警）。workers=1、
  retries=0（红即真红，无重试）。
- **清理**：harness `stop`/`cleanup`（宿主 Hub/WA/MS 进程 + `compose down -v`
  + 删 env/state/cache/logs，保留 `evidence/`）。验证：29900-29932/29979/
  29980/29910-29912 与 15315 无 LISTENING；canary 容器/卷已删除；live 9 个
  容器（`luban-bff` + `tiangong-kaiwu-release-*`）名称与镜像与运行前一致。

---

## 3. 运行统计（run1 / run2 / run3，最终 spec）

同一代码与 flags；每跑均为 setup + 5 个 cell（两个回归 cell + counterbore /
countersink / canvas pick 三个新 cell）；每个 cell 在三跑中各被执行一次，即
每个 cell 通过 3 次。

| 指标 | run1 | run2 | run3 |
|---|---|---|---|
| setup（登录；跳种子重置） | PASS（1.5 s） | PASS（1.1 s） | PASS（1.1 s） |
| cell 1 回归：标准矩形 + Ø2 throughAll + undo/redo/冷开 + under 负例 | **PASS（1.2 m）** | **PASS（43.7 s）** | **PASS（43.6 s）** |
| cell 2 回归：圆板替代用例 | **PASS（38.6 s）** | **PASS（38.6 s）** | **PASS（39.3 s）** |
| cell 3 Counterbore | **PASS（37.9 s）** | **PASS（38.4 s）** | **PASS（38.4 s）** |
| cell 4 Countersink | **PASS（33.2 s）** | **PASS（33.6 s）** | **PASS（32.8 s）** |
| cell 5 Canvas pick | **PASS（35.3 s）** | **PASS（35.5 s）** | **PASS（35.4 s）** |
| expected / unexpected / flaky / skipped | 6 / 0 / 0 / 0 | 6 / 0 / 0 / 0 | 6 / 0 / 0 / 0 |
| 总时长（JSON stats） | 221.5 s | 195.8 s | 195.5 s |

连续三跑全绿，**无 flake**。每跑每 cell 使用新的项目名/文档（含时间戳），互不
污染；冷开通过显式 flush + 整页导航建立新的 per-session briefcase。与既有
v2 UI e2e 一致，整页导航收尾偶见良性 Vite WS 代理 `ECONNRESET/ECONNABORTED`
（页面关闭连接），不影响断言。

**Spec 迭代历史（非产品缺陷，如实记录；所有轮次均全绿、无 flake）**：
1. 首轮 3 次运行（用于校验 EVIDENCE 注解）发现画布拾取注解的
   `blankClick.volumeAfterMiss` 在测试末尾才重读（已是提交后的孔体积）；
   测试断言本身在 miss 时已按 1e-9 校验体积不变。已改为在 miss 时捕获并写入
   注解（`volumeBeforeMiss=500`、`volumeAfterMiss=500`）。
2. 修正注解后重跑 3 次全绿；随后仅做**非行为性**清理（删除未使用的 helper
   字段/解构），为保持证据与 spec 对应再重跑 3 次。
3. 最后修正 cell 1 的静态 `NOT RUN` 注解措辞（其他孔样式/画布拾取已由新 cell
   覆盖；`SKETCH_V2_OUTPUT_UNDO_GROUP` 在 on/off 下均可，因为该 cell 只用
   标准 feature undo），再重跑 3 次；最终保留的 run1/run2/run3 即这一轮。
4. 更早的运行不计入最终证据。三跑之间无失败、无 flake、无重试
   （workers=1、retries=0）。

---

## 4. 实际观测

### 4.1 Counterbore（run1/run2/run3 实测）

真实 UI 路径：`草图` → 树 `Top` → 生产 `Sketch.Rectangle` 两点对角 →
生产 `Sketch.Constraint.Fixed` 中心点 → 生产 `Sketch.Dimension`
horizontal(A→B)=10 + vertical(B→C)=10 → fully constrained → 退出 → 生产
`FeatureDialog` 拉伸 blind 5（v2 output Region chip，area=100）→ 生产
`Sketch.CenterCircle` 孔位圆（Ø2 驱动尺寸 + Fix 圆心）→ 退出 → 生产
`HoleDialog`（`VITE_SKETCH_V2_OUTPUT_UI=enforce`；候选只来自
`getSketchV2Output`）：选圆心 vertex 候选 → 孔径 2 → 页签 **沉头孔** →
沉头孔直径 4、沉头孔深度 1 → 终止条件 **完全贯穿** → 摘要含 `⌴Ø 4` → 确认。

几何模型（v1.28 沉头语义）：草图平面侧追加同轴 Ø4×1 圆柱工具体，与 Ø2
through 圆柱并集后一次 Subtract。解析移除 = Ø4×1 圆盘 4π + 余下 Ø2 段
π·1²·(5−1)=4π → **8π**。

| 事实 | 实测（三跑） |
|---|---|
| 板拉伸体积 | **500 mm³**（解析 10×10×5；相对误差 0） |
| Counterbore 后体积 | **474.86871634308375 / 474.86871634308375 / 474.86871634308363 mm³**（解析 500−8π=474.8672587712816；相对误差 **3.0694299832168847e-6 / 3.0694299832168847e-6 / 3.069429982977477e-6**；三跑浮点末位差 ≤1.2e-13） |
| 持久 params（BIS `Feature.Params`） | `holeStyle:"counterbore"`、`counterboreDiameterMm:4`、`counterboreDepthMm:1`、`diameterMm:2`、`endBound:"throughAll"`、恰 1 条 `positionRefsV2`（`kind:"vertex"`、canonical `sketchId`/`entityId`/`vertexId`=圆心、`role:"center"`）；无 legacy `pointIds`/`vertexRefs` |
| 一次 Undo | 移除孔、体积 **500**（相对误差 0）；extrude 与草图保留、孔树行消失 |
| 一次 Redo | 恢复孔，体积 **474.86871634308375 / 474.86871634308375 / 474.86871634308363**（相对误差 3.0694e-6） |
| 冷开（flush + 整页导航 → 新 per-session briefcase） | 体积 **474.86871634308375 / 474.86871634308375 / 474.86871634308363**（与冷开前逐位一致，rel 1e-9 断言）；孔行 1、特征行 2、params 与 canonical `positionRefsV2` 保留 |
| transport | `createSketchV2=2`、`applySketchEdit=7`、`applyFeatureOp=2`（extrude + hole） |

### 4.2 Countersink（run1/run2/run3 实测）

真实 UI 路径同 4.1；HoleDialog 页签 **倒角孔** → 倒角孔直径 4、角度 90，
终止条件 **完全贯穿** → 确认。

几何模型（隔离 MS hole 求值语义，v1.32，category-level）：`countersinkAngleDeg`
按**包含角**解释，锥深 `h = (R − r) / tan(angle/2)`；Ø4 over Ø2、90° → h=1。
工具体为 R=2→r=1 的锥台（Loft），与 Ø2 through 圆柱并集后 Subtract。解析移除 =
through 5π +（锥台 7π/3 − 与圆柱重叠 π）= **19π/3**。

| 事实 | 实测（三跑） |
|---|---|
| 板拉伸体积 | **500 mm³**（相对误差 0） |
| Countersink 后体积 | **480.1041560617308 / 480.10415606173086 / 480.1041560617308 mm³**（解析 500−19π/3=480.1032465272646；相对误差 **1.8944559795577986e-6 / 1.8944559796761969e-6 / 1.8944559795577986e-6**） |
| 锥深/锥台体积 | `h=1.0000000000000002`；frustum=7.330382858376186；总移除 19.89675347273536 |
| 持久 params（BIS `Feature.Params`） | `holeStyle:"countersink"`、`countersinkDiameterMm:4`、`countersinkAngleDeg:90`、`diameterMm:2`、`endBound:"throughAll"`、恰 1 条 canonical `positionRefsV2`（同 4.1）；无 legacy 键 |

### 4.3 画布拾取（R-SKETCH-19；run1/run2/run3 实测）

真实 UI 路径：板 + Ø2 孔位草图同 4.1；打开生产 `HoleDialog` 并选中该草图 →
`hole-canvas-pick`（`从画布拾取`）入口在 `VITE_SKETCH_V2_CANVAS_PICK=enforce`
且 v2 output 就绪后渲染并可用。测试先把视图固定为 Top、以 design/output 同一
平面帧投影求解后的圆心局部坐标，再做真实 pointer 点击。

| 事实 | 实测（三跑） |
|---|---|
| 空白点击负例 | 稳定 `data-v2-code=web-sketch-v2-canvas-pick/miss`、`data-v2-path=canvas.pick`；按钮解除武装（`aria-pressed=false`）；确认禁用、列表行未勾选；`applyFeatureOp` 增量 **0**、特征/body 数不变、体积保持 **500**（rel 1e-9 断言） |
| 命中圆心 | 画布点击命中当前 output 候选，勾选**同一**既有候选键（列表行 `data-v2-kind=vertex`、`data-v2-entity-id`/`data-v2-vertex-id` 与草图 design 一致） |
| 提交载荷（BIS `Feature.Params`） | `positionRefsV2` 恰 1 条：`{kind:"vertex", sketchId:"lbid_…", entityId:"lbid_…", vertexId:"lbid_…", role:"center"}`（canonical ID 与列表选择路径一致），无 legacy `pointIds`/`vertexRefs` |
| 体积 | **484.29281710245203 / 484.292817102452 / 484.2928171024521 mm³**（解析 500−5π；相对误差 **1.6113632721876581e-6 / 1.611363272070284e-6 / 1.6113632723050323e-6**）——与回归 cell（列表选择）同 oracle、同载荷身份 |
| transport | `createSketchV2=2`、`applySketchEdit=7`、`applyFeatureOp=2`；miss 本身零 `applyFeatureOp` |

### 4.4 回归 cell（1/2；既有断言保留，三跑全绿）

| 事实 | 实测（三跑） |
|---|---|
| 标准矩形板 10×10×5 | **500 mm³**（相对误差 0）；Region area=100；9 约束；authored 边长 10.07818 → 尺寸驱动 10 |
| Ø2 throughAll 孔 | **484.29281710245203 / 484.2928171024521 / 484.292817102452 mm³**（解析 500−5π；相对误差 1.6113632721876581e-6 / 1.6113632723050323e-6 / 1.611363272070284e-6）；`positionRefsV2` canonical 圆心 |
| Undo/Redo/冷开 | 500 → 484.29281710245203/…21/…2 → 同 Redo（冷开 rel 1e-9） |
| under-constrained 负例 | `web-sketch-v2-output/output-unavailable` + `under-constrained`；确认禁用；零 `applyFeatureOp`；保持 **500** |
| 圆板替代 cell | 拉伸 1570.780649489676（解析 π·10²·5=1570.7963267948967，rel 9.98e-6）；孔 1555.0734665921275（rel 9.58e-6）；Undo/Redo/冷开逐位一致 |

体积读数均为 live MS `getMassProperties` 的原生 body 质量属性（polyface 近似
求积），未使用渲染公差或 mock；实测相对误差已逐项记录，断言使用 **1e-4**
相对容差（实测约 1.6e-6–3.1e-6），无放水。

---

## 5. 仍开放 / 风险

1. **画布拾取覆盖范围**：只覆盖“按钮武装 + 圆心 vertex 命中 + 空白点击 miss”。
   `stale-output`/`not-candidate` 负例、hover 高亮/引导、多候选歧义消解、
   AccuSnap 集成、FeatureDialog upToVertex 画布拾取均未在本切片真栈覆盖
   （jsdom 已有 5+5 例，见 `R-SKETCH-19-20-WEB-UX-EVIDENCE-2026-12-10.md`）。
2. **孔变体范围**：只覆盖 counterbore（Ø4×1）与 countersink（Ø4×90°）在
   throughAll 下的体积/载荷；blind/upToNext/钻尖、深/角边界、多孔位、孔编辑、
   多 body 未覆盖。
3. **Counterbore/countersink 与解析值的偏差**（+0.00146 / +0.00091 mm³，
   rel 3.07e-6 / 1.89e-6）来自原生质量属性的多面体近似，不是渲染公差；
   若后续提高容差要求，需要单独评估内核求积精度。
4. **本切片栈 `SKETCH_V2_OUTPUT_UNDO_GROUP=off`**（与 2026-12-10 首轮 hole
   UI e2e 的 `on` 不同）：runner 记录 warning；cell 只用标准 feature undo，
   三跑通过，说明该 spec 不依赖 output-undo 分组；未在 `on` 下重跑本切片。
5. **画布拾取依赖视图投影**：测试用 design resolvedFrame（与 output 平面同一
   帧）投影求解后的固定圆心；若未来固定约束/求解语义改变，投影点可能偏移，
   6px 命中阈值会 fail-closed，需要重看。
6. **无产品启用/CCB/release**；隔离栈与测试 Vite 构建均为 test-only；
   产品默认保持 off；Gate/Stage 不变。

---

## 6. 边界与清理

- 未修改产品 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
  `docs/README.md`/总表/冻结文件。Spec/config/runner 均为 test-only 变更。
- 隔离栈三跑后已 `cleanup`：299xx/15315 无监听；canary 容器/卷已删除；
  live 9 个容器名称与镜像与运行前一致；真实用户数据未触碰。
- 证据 JSON 含每 cell 的 EVIDENCE 注解（变体/style/几何模型、期望/实测体积、
  相对误差、canonical sketch/circle/vertex/feature id、`positionRefsV2`、
  miss 码/路径与零写计数、transport 计数）；日志已脱敏；生产 auth 会话文件
  已恢复。截图 17 张/跑（含 `20-counterbore-body`、`21-counterbore-redo`、
  `22-counterbore-cold-reopen`、`30-countersink-body`、`40-canvas-pick-miss`、
  `41-canvas-pick-hole`）。
- **不宣称 C3/v2 完成、Hole 全变体完成、画布拾取交互达到 Onshape 级或
  Onshape 1:1。** Gate 不变：**G0 NO-GO / G1 formal 0/15 / G2 未冻结 /
  G3 未开始 / Stage 1 未启动 / 无 release。**

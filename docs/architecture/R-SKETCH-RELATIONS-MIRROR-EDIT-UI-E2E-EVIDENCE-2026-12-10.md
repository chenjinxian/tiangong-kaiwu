# R-Sketch Relations v2 Mirror `Edit mirror` Web UI 真栈 E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 relations ADR/
> CCB 批准、不是 Onshape 1:1、不是 release、不是 capability 翻转。** 未 commit /
> push / publish。真实用户数据未触碰；live 栈未停止/未改动；产品默认仍 off；只有
> 隔离测试栈与测试 Vite 构建开启 enforce 组合。Gate 不变：**G0 NO-GO、G1 formal
> 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
>
> **结论：** 同一代码/同一 flags 连续两跑 **run2 / run3 全绿**
> （expected 5 / unexpected 0 / flaky 0 / skipped 0；每跑 setup + 4 个 cell；
> workers=1、retries=0），无 flake。真实生产 UI 路径 + 真实 worker 求解 + ACIS
> 原生 `getMassProperties`：
> - 生产右键菜单 `编辑镜像关系…` → 生产 `Sketch.Mirror` 编辑态（seeds 固定为持久
>   账本、持久轴载入并高亮、shared 预览）；点选新的合法镜像轴后 **Enter 一次 =
>   恰一次 `applySketchEdit` 批次、恰一条 `updateRelation`**（`parameters.kind`
>   `mirror`，`mirrorLine.entityId` = 新轴；载荷无 create/delete/skip/几何副本
>   op）。设计读面 relation id/instanceKey/seed 集**逐项不变**；生成实体/顶点/
>   约束 StableId **同数量同顺序逐项不变**；生成几何整体移动（`geometryDelta=48
>   mm`）且对**新轴**的反射残差 **0**（设计）/ **≤ 3.6e-15**（严格解出的输出角点）。
> - `getSketchV2Output` 严格输出仍是 **2 个 Region × 100 mm²**；编辑前两个 Region
>   ID 在编辑后**全部保留**（Region 签名按生成 StableId，不按几何）；seed bbox
>   `[-5.0814, 4.9186] × [-4.9967, 5.0033]`，镜像 bbox 从右侧
>   `[15.0814, 25.0814] × [-4.9967, 5.0033]` 移到左侧
>   `[-32.9186, -22.9186] × [-4.9967, 5.0033]`（与新轴 x≈-14 对称、与 seed 不相交）。
> - 一次 Undo 恢复旧轴/旧几何/旧输出（Region ID 同一组；设计 revision/designHash
>   回到编辑前；先前有效 extrude 体积恢复 **1000 mm³**）；Redo 回到新轴/新几何。
>   既有 extrude 的 `RegionRefV2` **仍 pin 旧 revision/designHash（无自动 re-pin）**，
>   编辑后该 extrude `status=1`（fail-closed，保留上次几何 1000 mm³，不静默重算）；
>   通过**生产特征树删除 + 生产 FeatureDialog 重建**消费编辑后的严格输出：
>   **2 × 100 mm² × 5 mm = 1000.0000000000002 mm³**，新 RegionRefV2 pin 新
>   revision/designHash 与两个 Region ID。
> - 显式 flush + 整页导航冷开（新 per-session briefcase）：体积逐位一致、2 个
>   Region（同一组 ID）、同一 relation/生成实体/顶点/约束 StableId、同一 revision/
>   designHash、BIS 设计 JSON 账本与 output record（2 Region）保留、feature tree =
>   1 sketch + 1 extrude。
> - Esc 取消与右键取消都 **零写**：两次取消的 `applySketchEdit` delta=0、legacy
>   `updateSketch` **全程 0**；设计 revision/designHash/journalSeq、relation 轴/seed/
>   生成 ID、output Region、体积逐项不变。右键取消在真实输入栈送达工具
>   `onResetButtonUp`（诊断计数 1），随后工具退出。
> - 非法轴：编辑态点一条 **relation seed 边**作为新轴，生产工具以稳定共享码
>   `sketch/relation-invalid @ editRelations.mirrorLine.entityId`
>   （`mirrorLineInSeeds`，priority=Error(10)）拒绝；**零 `applySketchEdit`**，
>   revision/designHash/journalSeq、relation 轴/ID、输出、1000 mm³ 体积全部不变；
>   工具保留上一个有效轴并保持编辑态供修正。relation-owned 生成线同样是 UI 可达
>   的分类拒绝（信息 toast、零写）。
> - 菜单/互斥：Mirror 选择的画布菜单恰为 `清除选定内容 / 编辑镜像关系… /
>   删除镜像关系…`（无 `编辑阵列关系…`/`跳过实例`/`删除阵列关系…`）；Pattern 选择
>   恰为 `清除选定内容 / 编辑阵列关系… / 跳过实例 / 删除阵列关系…`（无 `编辑镜像
>   关系…`）。Pattern gizmo 会话激活时关系动作全部隐藏（菜单项空集）；生产
>   `Sketch.Mirror` 启动会取消活动 pattern 会话（互斥，零写）；Mirror 工具激活时
>   右键菜单只剩 `退出 镜像`，无任何关系动作。

---

## 1. 工件（仅新增测试/证据；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Spec | `luban-cad/apps/web/e2e/sketch-v2-mirror-relation-edit.spec.ts` |
| Playwright config | `luban-cad/apps/web/playwright.sketch-v2-mirror-relation-edit.config.ts`（Vite **15333**） |
| Runner（公开仓） | `scripts/e2e-sketch-v2-mirror-relation-edit.ps1` |
| e2e 类型检查 | `luban-cad/apps/web/tsconfig.e2e.json`（把本 config 纳入 include） |
| 证据输出（仓外、脱敏） | `<temp>/r-sketch-relations-mirror-edit-ui-20261210/evidence/{run1,run2,run3}` |
| 隔离栈 harness（私有仓 test-only，不提交） | 私有仓 `docs/canary/r-sketch-relations-mirror-edit-ui-20261210/harness/`（`stack.mjs` + `docker-compose.yml`） |

四个 cell（每个 cell 自建全新 B-model 文档；`setup` 只登录，跳过种子重置）：

1. `Edit mirror axis: one updateRelation; seeds/IDs stable; reflection about new
   axis; undo/redo; downstream; cold reopen`；
2. `Edit mirror cancel: Esc and right-click exit are zero-write;
   revision/hash/OpLog/relation/output/volume unchanged`；
3. `Edit mirror invalid axis: seed edge refused with stable
   sketch/relation-invalid toast, zero write, 1000 mm^3 unchanged`；
4. `Mirror menu excludes Edit pattern/skip; Pattern menu excludes Edit mirror;
   pattern session and Mirror tool are mutually exclusive`。

未修改产品 `src/**`、shared/RPC/契约、私有后端源码（私有 harness 仅 test-only 环境
配置）、既有 specs/runners、能力注册表、`docs/README.md`、checkpoint/board/backlog/
冻结文件。`R-SKETCH-RELATIONS-MIRROR-EDIT-WEB-EVIDENCE-2026-12-10.md`（本轮之前的
web-only 实现证据）未改动；本文是其**真栈 UI follow-up**。

类型检查：`corepack pnpm@10 exec tsc --noEmit -p tsconfig.e2e.json` → **PASS
（exit 0）**；ESLint（spec）→ **PASS（exit 0）**。

---

## 2. 环境与命令

- **隔离栈**（与 live 完全隔离；三跑后已 `stop` + `cleanup`）：
  Hub **29937** / MS **29938** / WA **29939** / Azurite **29926-29928** /
  Postgres **29957** / Redis **29958** / Maildev **29959/29963** /
  metrics **19148**；Web Vite 测试服务器 **15333**（独立 server，
  `reuseExistingServer=false`）。与 live 5300/5301/5400-5403/10500-10502/1080 及
  既有 291xx/292xx/295xx/297xx/299xx canary 均不相交（运行前实测端口空闲）。
- **MS**：私有后端仓**当前工作树源码经 `tsx` 运行**（不是 `dist`、不是发布
  产物）；`@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其 `dist/`
  由同一工作树源码构建（2026-12-10 17:58 构建，晚于 shared 源码）。
- **隔离 MS flags（仅测试；产品默认全 off）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_V2_RELATIONS` | **`on`**（P1-A Mirror/Pattern relation；产品默认 off） |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | **`on`**（一次 Undo 同时撤销 design+output；产品默认 off） |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |
  | `LUBAN_SOLVER_MODE` | `in-process`（隔离运行 pinned v1 求解运行时；v2 求解走 worker） |

- **Web 测试构建**（Vite `127.0.0.1:15333`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_SKETCH_V2_RELATIONS=enforce`、`VITE_E2E_HOOKS=true`、
  `VITE_B_MODEL_ENABLED=true`、`VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在
  push 边界前跑 Undo/Redo；冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持
  缺省 off：extrude 仍走 legacy `insertFeature` 行，仅携带 additive `regionRefs`，
  由私有 MS 在 `SKETCH_V2_FEATURE_CONSUME=on` 下消费。
- **文档/草图来源**：每个 cell 通过产品解析器首次打开一个全新 B-model 文档
  （当前 1.0.5 schema + 1 个零体积 init `LubanCAD.BodySolid` 行）；所有草图由
  生产 SketchDialog / `createSketchV2` 创建，所有约束/尺寸/直线由生产草图工具在
  真实画布数据点创建，镜像/阵列由生产工具创建，extrude 由生产 FeatureDialog /
  `applyFeatureOp` 提交。
- **Cell 1/2 UI 路径**：生产矩形 10×10 + 生产 Fix 一个角 + 生产 h/v 驱动尺寸；
  生产 `Sketch.Line` 在矩形右侧画原镜像轴（x≈10，Fix 两端点）并在左侧画第二条
  合法轴（x≈-14，Fix 两端点，fully constrained）→ 生产 `Sketch.Mirror`
  （轴 x≈10 → 4 条矩形边 → Enter）→ 2 Region ×100 mm² → 退出草图 → 生产拉伸
  5 mm（1000 mm³）→ 特征树双击重开草图 → 生产拾取器 Ctrl+点生成镜像曲线 →
  右键 `编辑镜像关系…` → 生产 `Sketch.Mirror` 编辑态 → 点新轴 x≈-14 → 预览 →
  Enter。
- **Cell 3 UI 路径**：同上（仅一条轴 x≈10）→ 编辑态点 **seed 矩形上边**作为新轴。
- **Cell 4 UI 路径**：镜像草图（同 Cell 1）+ 第二个 2×2 草图 + 生产线性阵列
  relation（4 条 seed 边、默认 10 mm/count 3）；分别选中生成镜像/阵列曲线断言
  菜单；启动 pattern gizmo 会话断言关系动作隐藏；启动 Mirror 工具断言 pattern
  会话被取消且工具激活时关系动作隐藏。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-mirror-relation-edit.ps1 `
      -OutDir <temp>/r-sketch-relations-mirror-edit-ui-20261210/evidence/runN
  ```

  Runner 拒绝 live 端口与 15325-15332；校验 `SKETCH_V2_CREATE=on`、
  `SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_OUTPUT_RPC=on`、
  `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、`SKETCH_V2_RELATIONS=on`、
  `SKETCH_V2_OUTPUT_UNDO_GROUP=on`；workers=1、retries=0（红即真红，无重试）。
- **清理**：`stack.mjs stop`（宿主 Hub/WA/MS 进程 + `compose down -v`）再
  `stack.mjs cleanup`。验证：29900-29939/29957-29963/19148/15333 无 LISTENING；
  canary 容器/卷已删除；live 9 个容器（`luban-bff` + `tiangong-kaiwu-release-*`）
  名称与镜像与运行前逐行一致；本机 live 栈未停止/重启；证据目录保留。

---

## 3. 运行统计（run1 dev-failure → run2 / run3 clean）

| 运行 | setup | Cell 1 | Cell 2 | Cell 3 | Cell 4 | expected/unexpected/flaky/skipped | 总时长 |
|---|---|---|---|---|---|---|---|
| run1（首跑，保留开发失败证据） | PASS 1.0 s | **PASS 176.9 s** | **FAIL 68 s** | **PASS 47.3 s** | **FAIL 93.7 s** | 3 / 2 / 0 / 0 | 393.5 s |
| run2（clean #1） | PASS 1.0 s | **PASS 59.0 s** | **PASS 57.4 s** | **PASS 47.2 s** | **PASS 67 s** | **5 / 0 / 0 / 0** | 236.1 s |
| run3（clean #2） | PASS 1.2 s | **PASS 59.2 s** | **PASS 57 s** | **PASS 47.0 s** | **PASS 67 s** | **5 / 0 / 0 / 0** | 236.2 s |

run2/run3 连续两跑全绿，**无 flake**。每跑每个 cell 使用新的项目名/文档（含运行
时间戳），互不污染；冷开通过显式 flush + 整页导航建立新的 per-session briefcase。

### 3.1 run1 的两个失败（诚实保留；均为测试侧问题，非产品缺陷）

1. **Cell 2 右键取消点落在浏览器视口之外**：首版在编辑视图里把备用空白点取在
   local `(0,10)`；该视图下画布元素宽度大于浏览器可视宽度（horizontal overflow），
   投影后的页面点 `(1674,489)` 的 `document.elementFromPoint` 返回 `null`，右键
   事件没有进入输入栈（tool 仍为 `Sketch.Mirror`、`resetCalls=0`、无画布菜单）。
   **测试侧修复**：改为右键一条在视口内的生产曲线点（第二条轴 x≈-14 的已验证
   pick 点，页面 `(957,383)`，`elementFromPoint`=CANVAS）。修复后真实输入栈送达
   `onResetButtonUp`（诊断计数 **1**），工具退出、菜单打开、零写。
2. **Cell 4 Mirror-over-pattern 探针要求 gizmo 有 seed**：首版在 pattern 会话
   菜单交互后再次调用 `startLinearPattern`（该 helper 断言 prompt 含 Enter）；
   此时 v2 选择已为空（`selection before Mirror-over-pattern: []`），prompt 为
   “选择要阵列的草图图元”，等待 30 s 失败。**测试侧修复**：互斥探针改用
   `startLinearPatternSessionOnly`（只断言 `patternKind='linear'` 会话状态，不要求
   seed；互斥对象是会话本身）。修复后通过。

两处均未改动产品代码；**没有真实产品缺陷阻塞生产路径**。

---

## 4. 实际观测（run2 / run3）

### 4.1 Cell 1：编辑镜像轴 → updateRelation；ID 稳定；2×100；undo/redo/下游/冷开

| 事实 | run2 | run3 |
|---|---|---|
| 原轴 / 新轴 | `lbid_47fd…`（x≈10）/ `lbid_0bac…`（x≈-14） | `lbid_ccf5…` / `lbid_e189…` |
| relation id / instanceKey | `lbid_d1e7…` / `<id>:0` | `lbid_4adc…` / `<id>:0` |
| seed 集（4 条矩形边） | 编辑前后逐项相同 | 编辑前后逐项相同 |
| 生成实体 ID（4） | 编辑前后**同数量同顺序逐项相同** | 同左 |
| 生成顶点 ID（4） / 约束 ID（7） | 同左 | 同左 |
| 设计实体/顶点/约束 ID 序列 | 编辑前后完全相同（无增删/重排） | 同左 |
| updateRelation | 恰 1 次 `applySketchEdit`、恰 1 条 `updateRelation`；载荷含 relation id 与新轴 id；无 create/delete/skip/几何副本 op | 同左 |
| 设计反射残差（新轴） | **0** | **0** |
| 解出角点反射残差 | **3.55e-15** | **3.55e-15** |
| 生成几何位移 | `geometryDelta=48 mm` | 同左 |
| 编辑前 revision/designHash | 12 / `sha256:c9e9…` | 12 / `sha256:dee0…` |
| 编辑后 revision/designHash/journalSeq | 13 / `sha256:b4a5…` / 14 | 13 / `sha256:d7f0…` / 14 |
| 输出 Region（编辑后） | 2 个，area 100/100，Region ID **编辑前后同一组**（`lbid_bcd7…`,`lbid_af9e…`） | 2 个，area 100/100，同一组（`lbid_e455…`,`lbid_7566…`） |
| seed bbox | `[-5.0814,4.9186]×[-4.9967,5.0033]` | 同左 |
| 镜像 bbox（编辑前 → 后） | `[15.0814,25.0814]` → `[-32.9186,-22.9186]`（y 不变；与 seed 不相交） | 同左 |
| 一次 Undo | 轴恢复旧轴；revision/designHash 回到 12/旧 hash；ledger/ID 与编辑前逐项相同；先前 extrude 恢复 **1000 mm³**；输出同一 2 Region | 同左 |
| 一次 Redo | 回到新轴；revision 13/新 hash；ledger/ID 与编辑后逐项相同；输出同一 2 Region | 同左 |
| 陈旧 extrude | `RegionRefV2` 仍 pin 旧 revision 12/旧 designHash（**无自动 re-pin**）；`status=1`，mass 仍可读但保留上次几何 1000 mm³（fail-closed，不静默重算） | 同左 |
| 生产删除+重建 | 特征树删除旧 extrude → 生产 FeatureDialog 消费编辑后严格输出（2 chip，revision 13）→ **1000.0000000000002 mm³**；新 RegionRefV2 pin revision 13/新 designHash/两个 Region ID | 同左 |
| 冷开 | 体积 1000.0000000000002；2 Region（同 ID）；relation/生成 ID/revision/designHash 全部一致；feature tree `sketch, extrude`；BIS 账本 + output record 2 Region | 同左 |
| 传输（本 cell） | `createSketchV2=1`、`applySketchEdit=12`（矩形 1 + 角 Fix 1 + 尺寸 2 + 轴1 line 1 + 轴1 Fix 2 + 轴2 line 1 + 轴2 Fix 2 + Mirror 1 + updateRelation 1）、`applyFeatureOp=3`（初始拉伸 + 删除陈旧特征 + 重建拉伸） | 同左 |

> 注：Region ID 在轴变化后保留，是因为严格输出的 Region 签名按**生成 StableId**
> 而非几何构造；这比“seed Region 保留”更强，已在断言中记录。镜像 Region 的
> **位置**变化由 bbox/反射断言覆盖。

### 4.2 Cell 2：Esc / 右键取消零写

| 事实 | run2 | run3 |
|---|---|---|
| 两次进入编辑态、均点新轴并出现 shared 预览 | 是 | 是 |
| Esc 取消 `applySketchEdit` delta | **0** | **0** |
| 右键取消 `applySketchEdit` delta | **0** | **0** |
| legacy `updateSketch`（全程） | **0** | **0** |
| 设计 revision/designHash/journalSeq（取消前后） | 12/`sha256:6acf…`/13 前后相同 | 12/`sha256:13a1…`/13 前后相同 |
| relation 轴/seed/生成 ID/output Region/体积 | 逐项不变（体积 999.9999999999999） | 逐项不变（体积 1000） |
| 右键输入观测 | 点 `(957,383)`，`elementFromPoint`=CANVAS，`resetCalls=1`，工具退出，菜单打开（`全部显示/选择/创建选定内容…/缩放到合适大小/等轴测视图`） | 同左 |

### 4.3 Cell 3：非法轴（seed 边）稳定码、零写、1000 mm³ 不变

| 事实 | run2 | run3 |
|---|---|---|
| 编辑态点 seed 上边中点 | `(-0.0423, 5.0814)` | 同左 |
| 产品错误 toast | `草图编辑失败（sketch/relation-invalid @ editRelations.mirrorLine.entityId）：mirror line must not be one of the seeds: mirrorLineInSeeds`，priority=**Error(10)** | 同左 |
| `applySketchEdit`（尝试期间） | **0** | **0** |
| revision/designHash/journalSeq（前后） | 9 / 同 hash / 10，前后相同 | 同左 |
| relation 轴/seed/ID、输出 Region、体积 | 逐项不变；体积 1000.0000000000001 前后相同 | 逐项不变；体积 999.9999999999999 前后相同 |
| 工具状态 | 保留上一个有效轴（`lbid_a2d9…` / `lbid_895a…`），编辑会话保持打开供修正 | 同左 |
| relation-owned 生成线作为轴 | 分类拒绝（信息 toast），零写 | 同左 |

### 4.4 Cell 4：菜单与 Mirror/Pattern 互斥

| 事实 | run2 | run3 |
|---|---|---|
| Pattern 选择菜单 | `["清除选定内容","编辑阵列关系…","跳过实例","删除阵列关系…"]`（无 `编辑镜像关系…`） | 同左 |
| Pattern gizmo 会话中的菜单 | `[]`（关系动作全部隐藏；选择仍在，见下注） | 同左 |
| Mirror 选择菜单 | `["清除选定内容","编辑镜像关系…","删除镜像关系…"]`（无 Edit pattern/Skip/Delete pattern） | 同左 |
| Mirror 工具激活时菜单 | `["退出 镜像"]`（无任何关系动作） | 同左 |
| Pattern 会话期间启动 Mirror | 生产 `Sketch.Mirror` 启动 → `patternKind` 变 null；Mirror 工具 create 模式（无 handoff）；`applySketchEdit` delta **0** | 同左 |
| 本 cell 写总量 | `applySketchEdit=16`（镜像草图 11 + 阵列草图 5：创建关系本身），`applyFeatureOp=0` | 同左 |

> 注（交互观察，不宣称缺陷）：本 cell 在 pattern 会话菜单 + Esc 之后，v2 实体
> 选择被清空（日志 `selection before Mirror-over-pattern: []`；会话中的空菜单
> `[]` 证明右键时尚有 v2 选择）。因此互斥探针只依赖**会话状态**，不依赖选择
> 存活；触发选择清空的精确路径未在本 test-only 切片继续追根因。它不影响本
> cell 断言的菜单/互斥/零写事实。

---

## 5. 零写汇总

- Cell 2：两次取消（Esc + 右键）合计 `applySketchEdit=0`、`updateSketch=0`；
  revision/designHash/journalSeq/relation/output/volume 全部逐项不变。
- Cell 3：非法 seed 边轴 + 生成线轴两次尝试合计 `applySketchEdit=0`；revision/
  designHash/journalSeq/relation/output/volume 全部逐项不变。
- Cell 4：菜单打开/关闭、pattern 会话启动/取消、Mirror-over-pattern 启动/退出
  均零写（本 cell 的写仅为两个关系创建，共 16 个 `applySketchEdit`、0 个
  `applyFeatureOp`）。
- Cell 1 的轴点选/预览阶段（Enter 前）`applySketchEdit=0`、`updateSketch=0`。

---

## 6. 缺陷与修复

- **产品缺陷：无。** 生产 `Edit mirror` 路径（右键菜单 → 生产工具编辑态 →
  `updateRelation` → 输出/undo/冷开/下游重建）在隔离真栈全部按设计工作；未修改
  任何产品 `src/**`。
- **测试侧修复 2 处**（run1 失败 → run2/run3 绿）：
  1. Cell 2 右键取消点从视口外空白点改为视口内已验证曲线点（见 §3.1）；
  2. Cell 4 互斥探针从“需要 seed 的 gizmo 启动”改为“只启动会话”（见 §3.1）。
- run1 的失败日志与 Playwright `error-context.md` 保留在 `evidence/run1/artifacts/`，
  未删除/未改写。

---

## 7. 清理与非干扰

- `stack.mjs stop` + `stack.mjs cleanup` 后：canary 4 个容器（postgres/redis/
  azurite/maildev）与全部卷删除；29926-29928/29937-29939/29957-29959/29963/
  15333/19148 无 LISTENING；无残留容器/卷。
- live 栈未被停止/重启/登录：清理前后 `docker ps` 的 9 个 live 容器
  （`luban-bff` + 8 个 `tiangong-kaiwu-release-*`）名称与镜像逐行一致；
  每次 runner 记录 `docker-containers-unchanged=True`。
- `playwright/.auth/session.json` 为 gitignored 的测试态文件。两次 runner 运行
  按设计备份/恢复其运行前字节；**开发调试**期间直接调用的 Playwright 运行写入了
  隔离栈 admin 的存储态，随后两次 runner 恢复的是同一隔离态（未登录 live、未写
  live 凭据）。该文件不被提交，`auth.setup` 每次运行都会重新生成。
- 证据目录（JSON、脱敏日志、截图、isolated-stack-flags、runner 环境）保留在
  `<temp>/r-sketch-relations-mirror-edit-ui-20261210/evidence/{run1,run2,run3}`。

---

## 8. 观察 / 风险 / 仍开放

1. **下游 RegionRefV2 无自动 re-pin（OD-12 a）**：编辑后旧 extrude 仍 pin 旧
   revision/designHash，`status=1` fail-closed 并保留上次几何（1000 mm³，与编辑
   后体积相同，故体积本身不能区分新旧几何）。本 cell 以“pin 未变 + status +
   生产删除/重建到新 pin”如实记录；新输出的可消费性由重建后的新 pin 与体积
   证明，而不是宣称静默重算。
2. **Mirror 只有镜像线参数**：`SketchMirrorParametersV1` 仅 `mirrorLine`；seed 集
   在 `updateRelation` 中不可变（Phase 1）。count/方向/第二方向等参数编辑不在本
   切片。
3. **一次性编辑会话**：提交成功即退出工具；不支持连续多次换轴而不退出。
4. **右键取消的环境敏感性**：右键取消本身工作（真实输入栈送达
   `onResetButtonUp`，诊断计数 1），但测试须使用视口内点；本仓库测试视口下画布
   元素宽度大于浏览器可视宽度，视口外坐标不会进入输入栈。已作为交互/环境观察
   登记，不据此宣称产品缺陷。
5. **Pattern 会话菜单后 v2 选择清空**：见 §4.4 注；不影响断言，触发路径未追根因。
6. **未覆盖**：`deleteRelation` 的 Mirror 路径（已有 manage e2e）、Pattern/Slot/
   Transform relation 的深度行为、求解器拖动传播、Region 输出过滤、嵌套/外部
   seed 矩阵、多草图/多 Region 手选、可视基线、多用户/ACL、push/checkpoint
   （X-15）、产品启用/release/CCB。
7. **测试视口/时间**：两跑均为 workers=1、retries=0；run2/run3 总时长约 3.9 min
   （缓存变暖后 cell 1 从首跑 177 s 降到 59 s）。

---

## 9. 不宣称

- 不宣称 relations ADR/CCB 已批准、Mirror 能力 full/1:1、relation 产品可用；
  产品默认仍 off（`VITE_SKETCH_V2_RELATIONS` / `SKETCH_V2_RELATIONS` /
  `SKETCH_V2_OUTPUT_UNDO_GROUP` 仅隔离测试栈开启）。
- 不宣称编辑/删除/skip 的其它 kind、RegionRef 自动重 pin、真栈 push/checkpoint
  或长期 undo 历史已完成；本证据只覆盖一次 updateRelation、一次 Undo/Redo、一次
  生产删除/重建与一次冷开。
- 不宣称 Gate/Stage/能力账本/release 改变：**G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release。**

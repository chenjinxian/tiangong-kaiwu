# R-Sketch Relations v2 环形阵列关系管理 UI 真栈 E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 relations
> ADR/CCB 批准、不是 Onshape 1:1、不是 release、不是 capability 翻转。** 未
> commit / push / publish。真实用户数据未触碰；live 栈未停止/未改动；产品默认
> 仍 off；只有隔离测试栈与测试 Vite 构建开启 enforce 组合。Gate 不变：
> **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
> W0 accepted=0。**
>
> **结论：** 同一代码/同一 flags 连续两跑 **run1 / run2 全绿**
> （expected 5 / unexpected 0 / flaky 0 / skipped 0；每跑 setup + 4 个 cell），
> 无 flake。真实生产 UI 路径 + 真实 worker 求解 + ACIS 原生
> `getMassProperties`，覆盖上一轮 linear manage 未覆盖的 **circular pattern
> 关系管理**：
> - **Circular Edit pattern**：生产 CenterCircle r≈10 @ (30,0) + Fixed + 驱动
>   diameter；生产 ribbon `sketchCircularPattern` 默认中心 (0,0)/360°/count 3/
>   `equalSpacing:true`；一次 Enter = 1 `createRelation`；严格输出 3 Region ×
>   100π mm²；生产 FeatureDialog 拉伸 5 mm = 1500π（原生体积 run1
>   4712.341948469009 / run2 4712.341948469009，相对误差 ~9.98e-6）。树重入 +
>   真实 picker 选中生成圆 → 右键 `编辑阵列关系…` → 同一 gizmo 编辑态（持久
>   count 3、angle 360°、`data-preserved-modes=direction:angle,center:nominal,
>   equalSpacing:true`）→ 生产 count 手柄内联输入 3→2（输入期间零写）→ Enter
>   恰一次 `applySketchEdit`、恰一条 `updateRelation`（`"count":2`，无
>   create/delete/skip/几何独立 op）。surviving instance 1 的 entity/vertex/
>   constraint StableId 逐字不变；out-of-grid instance 2 的 ID 仍保留在账本与
>   设计 JSON，但从显示/拾取隐藏（display curve count 2）；严格输出
>   **2 Region × 100π mm²**，rev 6 / journalSeq 7。
> - **Skip circular instance**：真实 picker 选中生成圆 + Delete → 恰一次
>   `skipRelationInstance`（`instanceIndex:1`）→ 账本 `skipped`、ID 保留、产品
>   隐藏/不可拾取；严格输出 2 Region × 100π mm²；toast
>   `已跳过 1 个实例；可撤销`。
> - **Delete circular pattern**：右键生成产品 → `删除阵列关系…` → 独立确认框；
>   取消 **0 applySketchEdit / 0 RPC frame**、rev/hash/journalSeq/output/volume
>   不变；确认 → 恰一次 `deleteRelation`；生成产品与账本消失、seed Region 保留
>   （1 × 100π mm²）；toast `已删除阵列关系；可通过撤销恢复`。
> - **零写负例**：混合选择（生成圆 + seed 圆）Delete → 零写、稳定
>   `web-sketch-v2-relations/mixed-selection`；生成 dimension 标签 Delete →
>   零写、稳定 `web-sketch-v2-relations/owned-product-delete`；删除关系确认框
>   取消 → 0/0。三种路径的 rev 5 / journalSeq 6 / designHash / 3 Region /
>   1500π 体积全部不变，选择按产品语义保留。
> - **Undo/Redo/冷开**（四 cell）：Edit 的 undo 回到 count 3/3 Region/1500π，
>   redo 回到 count 2/2 Region；Skip 的 undo 回到 active/3 Region/1500π，redo
>   回 skipped/2 Region；Delete 的 undo 恢复同一 relation ID 与全部生成 ID/
>   3 Region/1500π，redo 回 seed-only/1 Region。冷开（显式 flush + 整页导航 +
>   新 per-session briefcase）保持 relation 账本/输出/ID/体积一致。
>
> **关键诚实发现（下游 RegionRefV2 陈 pin，与 linear manage 一致）：** v1.90
> `regionRefs` 严格 pin `sketchRevision`/`designHash`，且本切片**没有下游自动
> re-pin**（OD-12(a) fail-closed）。关系编辑/skip/删除后，既有 extrude 特征在
> 编辑后的设计头上 **Status=1**，`getMassProperties` 仍返回最后一次成功几何
> （4712.34 ≈ 1500π）。本证据没有把它伪装成“自动重建 1000π/500π”；先断言/记录
> fail-closed，再通过**生产 feature-tree 删除 + 生产 FeatureDialog 重新创建**
> 得到 1000π（2×100π×5；run1 3141.5612989793444 / run2 3141.5612989793444）与
> 500π（1×100π×5；两跑 1570.7806494896768），并断言新 extude 的 RegionRefV2
> 全 pin 到编辑后的 revision/designHash。这是 production re-create，不是 silent
> re-pin。

---

## 1. 工件（仅新增测试/证据；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Circular manage spec | `luban-cad/apps/web/e2e/sketch-v2-pattern-relation-manage-circular.spec.ts` |
| Playwright config（Vite 15332） | `luban-cad/apps/web/playwright.sketch-v2-pattern-relation-manage-circular.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-pattern-relation-manage-circular.ps1` |
| e2e 类型检查 | `luban-cad/apps/web/tsconfig.e2e.json`（新增本 config 到 include；既有文件单行小改） |
| 证据输出（仓外、脱敏） | `<temp>/r-sketch-relations-manage-circular-ui-20261210/evidence/{run1,run2}`（JSON、日志、截图 18 张/跑、isolated-stack-flags、runner 环境）；开发失败证据 `evidence/dev-run1` |
| 隔离栈 harness（私有仓 test-only，不提交；源码/证据留在私有仓） | 私有仓 canary harness `docs/canary/r-sketch-relations-manage-circular-ui-20261210/harness/`（`stack.mjs` + `docker-compose.yml`；与 pattern/manage harness 同形，独立 compose project/volumes/临时根） |

四个 cell（每个 cell 自建全新 B-model 文档；`setup` 只登录，跳过种子重置）：

1. `Edit circular pattern: one updateRelation batch; out-of-grid IDs retained;
   2 Regions; undo/redo; cold reopen`；
2. `Skip circular instance: one skipRelationInstance batch; skipped hidden;
   undo/redo; cold reopen`；
3. `Delete circular pattern: cancel zero write; confirm one deleteRelation;
   seed kept; undo/redo; cold reopen`；
4. `Mixed selection, constraint Delete and delete-cancel: stable codes, zero
   write, unchanged revision/hash/OpLog/output/volume`。

**未改**产品 `src/**`、shared/RPC/契约、schema、native、私有后端源码（私有
harness 仅 test-only 环境配置）、能力注册表、`docs/README.md`、checkpoint/
board/backlog/freeze/contracts、既有 linear manage / pattern / mirror e2e。

---

## 2. 环境与命令

- **隔离栈**（与 live 及既有 canary 完全隔离；两跑后已 `stop` + `cleanup`）：
  Hub **29960** / MS **29961** / WA **29962** / Azurite **29970-29972** /
  Postgres **29982** / Redis **29983** / Maildev **29985/29986**；
  Web Vite 测试服务器 **15332**（独立 server，`reuseExistingServer=false`；
  显式拒绝 Mirror 15325 / Pattern create 15326 / linear manage 15327）。
  299xx/15332 与 live 5300/5301/5400-5403/10500-10502/1080 不相交；运行前实测
  端口空闲；未启动/停止/共享任何其它 canary 栈的镜像、网络或卷。
- **MS**：私有后端仓**当前工作树源码经 `tsx` 运行**（不是 `dist`、不是发布
  产物）；`@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其
  `dist/` 在运行前已按同一工作树源码重建（dist 时间戳晚于共享源码）。
  宿主进程使用 canary 根下独立 `USERPROFILE/APPDATA/LOCALAPPDATA`。
- **隔离 MS flags（仅测试；产品默认全 off）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_V2_RELATIONS` | **`on`**（P1-A Pattern/Mirror relation；产品默认 off） |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | **`on`**（一次 Undo 同时撤销 design+output；产品默认 off） |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |
  | `LUBAN_SOLVER_MODE` | `in-process`（隔离运行 pinned v1 求解运行时；v2 求解走 worker） |

- **Web 测试构建**（Vite `127.0.0.1:15332`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_SKETCH_V2_RELATIONS=enforce`、`VITE_E2E_HOOKS=true`、
  `VITE_B_MODEL_ENABLED=true`、`VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在
  push 边界前跑 Undo/Redo；冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持
  缺省 off：extrude 仍走 legacy `insertFeature` 行，仅携带 additive
  `regionRefs`，由私有 MS 在 `SKETCH_V2_FEATURE_CONSUME=on` 下消费。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-pattern-relation-manage-circular.ps1 `
      -OutDir <temp>/r-sketch-relations-manage-circular-ui-20261210/evidence/runN
  ```

  Runner 拒绝 live 端口与 15325/15326/15327；校验 `SKETCH_V2_CREATE=on`、
  `SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_OUTPUT_RPC=on`、
  `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、`SKETCH_V2_RELATIONS=on`、
  `SKETCH_V2_OUTPUT_UNDO_GROUP=on`；workers=1、retries=0（红即真红，继承
  `playwright.config.ts`）。

---

## 3. 运行统计（run1 / run2）

同一代码与 flags；每跑 setup + 4 cell。两跑均全绿、无 flake。

| 指标 | run1 | run2 |
|---|---|---|
| setup（登录；跳过种子重置） | PASS（1.2 s） | PASS（1.1 s） |
| Edit circular pattern | **PASS（130.2 s）** | **PASS（32.1 s）** |
| Skip circular instance | **PASS（30.8 s）** | **PASS（31.2 s）** |
| Delete circular pattern | **PASS（31.8 s）** | **PASS（31.9 s）** |
| Zero-write negatives | **PASS（33.1 s）** | **PASS（33.0 s）** |
| expected / unexpected / flaky / skipped | 5 / 0 / 0 / 0 | 5 / 0 / 0 / 0 |
| JSON stats duration（含 setup） | 232.4 s（新栈冷启动） | 134.3 s |

> 说明：run1 是 fresh 栈第一次打开 briefcase / native 初始化，Edit cell 明显
> 慢于 run2；两跑均无 flake。每跑每 cell 使用新的项目/文档名
> （`E2E Sketch V2 Relation Manage Circular UI <stamp> {Edit,Skip,Delete,Negative}`），
> 互不污染。runner 每跑后恢复 production auth session 文件字节。

---

## 4. 实际观测

### 4.1 Edit circular pattern（关系更新）

| 事实 | run1 / run2 |
|---|---|
| 生产种子 | CenterCircle 设计圆心约 `(29.9863, 0)`、半径约 `10.0274`（直径尺寸驱动为 20）；Region = 100π mm²（314.1592653589793） |
| 生产 pattern | 真实 picker Ctrl+click seed 圆；ribbon `sketchCircularPattern` 默认中心 (0,0)/360°/count 3；一次 Enter = 1 `applySketchEdit` / 1 `createRelation`（`draftKey=sketchCircularPatternRelation`，载荷无独立几何 op） |
| 账本 | `circularPattern`，`count=3`、`equalSpacing=true`、`angle=2π`、`center={kind:"nominal",point:{0,0}}`；active instance 1..2；每实例 1 生成圆 + 1 vertex + 2 generated constraint（dimension + fix） |
| 生成几何 | 各实例圆心为 seed 圆心绕 (0,0) 旋转 120°/240°，半径不变（`assertCircularGeometry`） |
| Extrude 1500π | 生产 FeatureDialog 自动全选 3 Region；5 mm；原生体积 run1 `4712.341948469009` / run2 `4712.341948469009`（解析 1500π=4712.38898038469；相对误差 ~9.98e-6 ≤ 1e-4）；E1 `Status=0`，3 条 RegionRefV2 pin rev 5/designHash |
| 树重入 + 右键 | feature-tree 双击重入 v2 草图；fit Top view 后真实 picker 选中 instance 1 生成圆；右键 → `编辑阵列关系…`；prompt `data-edit-relation-id` = 持久 relation ID；count `3x`、angle `360°`、preserved modes `direction:angle,center:nominal,equalSpacing:true` |
| count 内联编辑 | 点击生产 count 手柄 → `sketch-pattern-input` 值 `3` → 填 `2` → Enter；handle 变 `2x`；输入期间 `applySketchEdit` delta=0 |
| update 提交 | prompt Enter = **1 `applySketchEdit` / 1 `updateRelation`**（载荷含 relationId + `"count":2`；无 `createRelation`/`deleteRelation`/`skipRelationInstance`/`createEntity`/`updateEntity`/`deleteEntity`/`mergeVertices`/`applyFeatureOp`）；toast `阵列关系已更新` |
| ID 稳定 | relation ID 不变（run1 `lbid_1c752d2b…`、run2 `lbid_8d7da979…`）；instance 1 的 1 entity/1 vertex/2 constraint StableId 逐字不变；instance 2 的同组 ID 保留在账本与设计 JSON |
| 可见性 | display curve count 2（seed + instance 1）；out-of-grid 产品进入 `hiddenEntityIds`；旧采样点 hit test 全部不再命中该实体；DOM `data-curve-count=2` |
| 严格输出 | **2 Region × 100π mm²**；seed Region 保留；`solved`、`outputEligible=true`；rev 6（journalSeq 7） |
| 下游现实 | 旧 extrude **Status=1**（stale RegionRefV2 pin rev5/hash）；`getMassProperties` 仍返回最后几何 `4712.341948469009`；无 `massError`。生产 feature-tree 删除 + 生产 FeatureDialog 在 2 Region 上重建 5 mm → **1000π mm³**（run1 `3141.5612989793444`、run2 `3141.5612989793444`）；新 RegionRefV2 全 pin rev 6/编辑后 designHash |
| undo/redo | Undo → count 3/3 Region/1500π（rev 与 designHash 回到编辑前）；Redo → count 2/2 Region（同一组 Region ID 与生成 IDs） |
| 冷开 | 显式 flush + 整页导航：1000π、2 Region（同一 IDs）、同一 relation/generated IDs、rev 6/hash 一致、1 extrude + 1 sketch 行、BIS 账本 count=2、output record 2 Region |

传输计数（edit，每跑）：`createSketchV2=1`、`applySketchEdit=5`（circle 1、fix 1、
diameter 1、pattern 1、update 1）、`applyFeatureOp=3`（E1 create、E1 tree delete、
E2 create）。

### 4.2 Skip circular instance

| 事实 | run1 / run2 |
|---|---|
| 构造 | 同 4.1 的 3 Region × 100π + extrude 1500π（E1 Status=0） |
| Delete = skip | 真实 picker 选中生成 instance 1 圆 + Delete 键 → **1 `applySketchEdit` / 1 `skipRelationInstance`**（`instanceIndex=1`；无 create/update/delete/几何独立 op）；toast `已跳过 1 个实例；可撤销` |
| 账本 | 2 条记录保留；instance 1 `state="skipped"`，其 entity/vertex/constraint ID 全部保留在设计 JSON；instance 2 active |
| 隐藏/不可拾取 | display curve count 2；skipped 产品进入 hiddenEntityIds；旧采样点不再命中；DOM `data-curve-count=2` |
| 输出 | 2 Region × 100π mm²；`solved`；seed Region 保留 |
| 下游现实 | 旧 E1 Status=1、体积保留 1500π；生产删除 + FeatureDialog 重建 2 Region → **1000π**（run1 `3141.561298979351`、run2 `3141.561298979341`） |
| undo/redo | Undo → instance 1 active/3 Region/1500π；Redo → skipped/2 Region（同一 2 Region IDs） |
| 冷开 | 1000π、2 Region、skipped 状态冻结、IDs 保留、产品仍隐藏且不可拾取；rev 6 |

### 4.3 Delete circular pattern

| 事实 | run1 / run2 |
|---|---|
| 右键 + 确认框 | 生产画布右键生成产品 → `删除阵列关系…` → 独立 `relation-delete-dialog`（标题 `删除阵列关系`，文案含生成实体数 2） |
| 取消 | 动作瞬间 **0 applySketchEdit / 0 RPC frame**；rev 5/designHash/journalSeq 6/3 Region/1500π（run1 `4712.3419484690185`、run2 `4712.341948469012`）全部不变 |
| 确认 | **1 `applySketchEdit` / 1 `deleteRelation`**（载荷含 relationId；无 create/update/skip/几何独立 op）；toast `已删除阵列关系；可通过撤销恢复` |
| 终态 | `editRelations` 消失；`origin:"relation"` 实体归零；生成 IDs 不残留；display curve count 1；仅 seed Region（100π mm²）；rev 6 / journalSeq 7 |
| 下游现实 | 旧 E1 Status=1、体积保留 1500π；生产删除 + FeatureDialog 重建 seed-only 5 mm → **500π**（两跑 `1570.7806494896768`） |
| undo/redo | Undo → relation 恢复（同一 relation ID 与全部 instance/生成 IDs）/3 Region/1500π；Redo → seed-only/1 Region |
| 冷开 | 500π、1 Region（seed ID）、无 relation 账本、1 extrude + 1 sketch |

### 4.4 零写负例

| 事实 | run1 / run2 |
|---|---|
| 混合选择 | 生成 relation 圆 + seed 圆（真实 Ctrl+click）→ 右键：无 Edit/Skip/Delete relation 项；Delete → 零写、稳定 `web-sketch-v2-relations/mixed-selection @ selection`；rev 5、journalSeq 6、designHash、3 Region（同一 IDs）、1500π（run1 `4712.341948469019`、run2 `4712.341948469012`）全部不变；选择保留 2 项 |
| 生成 dimension Delete | 真实 pointer 命中生成 dimension 标签（`data-center`；run1/run2 坐标约 `(716.4,169.0)`）→ Delete：零写、稳定 `web-sketch-v2-relations/owned-product-delete @ editRelations.instances[1].constraintIds`；rev/hash/journalSeq/输出不变；选择保留 |
| 删除关系取消 | `删除阵列关系…` → 确认框 → 取消：**0 applySketchEdit / 0 RPC frame**；rev 5/journalSeq 6/3 Region/1500π 不变 |
| 隐藏/陈旧选择 | 单写者生产 UI 下无法在不直接写 store 的前提下制造“陈旧选择”；hidden/skipped/out-of-grid 产品由可见性纯函数隐藏、不可拾取（4.1/4.2 已断言旧采样点不再命中）。该稳定码仍由 jsdom 测试覆盖，本真栈不伪造 stale store 选择 |

---

## 5. 开发迭代失败与测试侧修复（保留，不隐藏）

**dev-run1 第 4 cell（零写负例）首跑失败**：混合选择拒绝后，`selectGeneratedConstraint`
在 15 s 内未选中生成 dimension 标签。原因：环形设计的 dimension 标签位于圆周
外侧（半径之外），原 `fitTopViewToDesign` 只用 pad=5 的 vertex 包围盒 fit；环形
半径 10 mm，标签可能落在画布可视区之外，`data-center` 点击落空。

**测试侧修复（未改产品代码）**：
1. `fitTopViewToDesign(page, design, pad = 5)` 增加可选 pad；
   `selectGeneratedConstraint` 改用 **pad=30**，确保圆周边界与径向标签在画布内。
2. 增加只读诊断/硬断言：打印所有 `sketch-v2-dimension-label` 的
   `data-constraint-id`/`data-center` 与 canvas box；标签中心必须在画布内才点击。

修复后同一 cell 单跑 PASS（35.3 s，标签 inventory 中实例 1 标签中心
`480.4,93.0`、实例 2 `480.4,367.0`、seed `717.6,230.0`；canvas 1044×614）。
最终 run1/run2 均包含该 cell 并通过。dev-run1 的失败 JSON/日志保留在
`evidence/dev-run1`，不计入最终 clean 统计，但不删除。

---

## 6. 清理与非干扰验证

- **隔离栈**：harness `stop`（仅本 harness 记录的 Hub/WA/MS host pid）→
  `compose down -v`（仅 compose project `r-sketch-relations-manage-circular-ui-canary`）
  → `cleanup`。清理后：本栈 4 容器（postgres/redis/azurite/maildev）与 3 卷
  全部消失；`docker volume ls` 无残留。
- **live 栈**：9 个容器（8 `tiangong-kaiwu-release-*` + `luban-bff`）名称/镜像
  逐行不变；live 5301/5400/5402/10500-10502 监听状态不变；**live MS 5401
  保持 stopped**；5300 未启动。
- **端口**：29960-29986 与 15332 两跑后无 LISTENING；未启动/停止/共享任何其它
  canary 栈；本 runner 只启动自身 Vite（15332）；harness 只管理自身 compose
  project/volume 与自身 host pid。
- **证据**：`evidence/{run1,run2}`（JSON、脱敏日志、18 张截图/跑、
  isolated-stack-flags、runner 环境）与 `evidence/dev-run1`（失败记录）保留在
  仓外 temp；harness env/state/logs/ms-cache/profile 已删除。
- `playwright/.auth/session.json` 每跑后由 runner 恢复为运行前字节。
- 未 commit / push / publish；未改产品默认 flag、shared/RPC/契约、schema/
  native、能力账本、README/checkpoint/board/backlog/freeze/contracts。

---

## 7. 已知缺口（诚实登记）

1. **下游 RegionRefV2 自动 re-pin 未实现**（OD-12(a) fail-closed）：关系编辑/
   skip/删除使既有 extrude 进入 `Status=1` 并保留最后几何；本证据用生产
   feature-tree 删除 + FeatureDialog 重建成 1000π/500π，不宣称自动重建/自动
   re-pin。下游重 pin 仍属 CCB-7 开放项。
2. **Circular 交互覆盖面**：本 cell 只编辑 **count**（真实手柄内联输入）；圆心
   手柄拖动、角度手柄拖动、equalSpacing/reverse/center-mode 转换未在本真栈
   触发（只断言持久 center:nominal/angle 360°/equalSpacing 原样保留）。圆心/
   角度手柄的真实指针拖动仍属后续切片。
3. **陈旧选择负例**：单写者 UI 不能在不直接写 store 的前提下制造 stale
   selection；隐藏/skipped/out-of-grid 不可拾取已断言，stale 稳定码仍为 jsdom。
4. **与既有 manage spec 的边界**：linear pattern manage（edit/skip/delete）与
   Mirror delete 仍由 `sketch-v2-pattern-relation-manage.spec.ts` 覆盖；本 spec
   不重复也不替代其证据。Mirror edit（改镜像线）仍延期。
5. **求解器语义/传播**：生成几何仍是展开副本；seed 拖动实例跟随、驱动/从动
   传播、实例上再加约束未验证。
6. **无 visual baseline**：截图仅 run-local 证据，不是像素基线。
7. **无多用户/ACL/push-checkpoint 边界**：单写者；不验证 X-15 长期历史/并发。
8. **非 Onshape 1:1**：`SK-E07/SK-E08` 仍 `not-collected`；文案/入口不宣称 live
   对齐。
9. **>10 实例预览上限**：沿用既有 create 切片缺口，本切片未新增实现/证据。

---

## 8. 不宣称

- 不宣称 relations ADR/CCB 已批准、关系管理 UI 产品可用/Onshape 1:1；产品默认
  仍 off（`VITE_SKETCH_V2_RELATIONS` / `SKETCH_V2_RELATIONS` /
  `SKETCH_V2_OUTPUT_UNDO_GROUP` 仅隔离测试栈/测试构建开启）。
- 不宣称下游 RegionRefV2 自动 re-pin、Region 输出过滤、solver 传播、Mirror
  edit、圆心/角度手柄拖动、stale selection 真栈、多用户/ACL、push/checkpoint
  边界、视觉基线或 release。
- 不宣称 Gate/Stage/能力账本/release 改变：**G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release；W0-A accepted=0。**

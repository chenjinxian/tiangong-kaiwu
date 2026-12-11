# R-Sketch Relations v2 关系管理 UI 真栈 E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 relations
> ADR/CCB 批准、不是 Onshape 1:1、不是 release、不是 capability 翻转。** 未
> commit / push / publish。真实用户数据未触碰；live 栈未停止/未改动；产品默认
> 仍 off；只有隔离测试栈与测试 Vite 构建开启 enforce 组合。Gate 不变：
> **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
> W0 accepted=0。**
>
> **结论：** 同一代码/同一 flags 连续两跑 **run1 / run2 全绿**
> （expected 6 / unexpected 0 / flaky 0 / skipped 0；每跑 setup + 5 个 cell），
> 无 flake。真实生产 UI 路径 + 真实 worker 求解 + ACIS 原生
> `getMassProperties`：
> - **Edit pattern**：生产画布右键 → `编辑阵列关系…` → 同一 gizmo 编辑态（持久
>   参数 count 3 / spacing 10；`data-preserved-modes=direction:angle,
>   equalSpacing:true`）→ 生产 count 手柄内联输入 3→2（输入期间零写）→ Enter
>   恰一次 `applySketchEdit`、恰一条 `updateRelation`（无 create/delete/skip/几何
>   独立 op）。surviving instance 1 的 entity/vertex/constraint StableId 全部不变；
>   out-of-grid instance 2 的 4 个 entity/4 个 vertex/7 个 constraint ID 仍保留在
>   账本与设计 JSON 中，但从显示/拾取隐藏（display curve count 8；
>   hidden-relation-product 诊断；采样点不再命中）。严格输出 **2 Region ×
>   4 mm²**，修订 7。
> - **Skip instance**：生产 picker 选中生成曲线 + Delete 键 → 恰一次
>   `applySketchEdit`、恰一条 `skipRelationInstance`（instanceIndex=1）→ 账本
>   状态 `skipped`、ID 保留但产品隐藏/不可拾取；严格输出 2 Region × 4 mm²；
>   生产 toast `已跳过 1 个实例；可撤销`。随后选中生成尺寸并 Delete → 零写、
>   稳定 `web-sketch-v2-relations/owned-product-delete`，rev/designHash/
>   journalSeq/output/volume 全部不变。
> - **Delete pattern**：右键生成产品 → `删除阵列关系…` → 独立确认框；取消
>   **0 applySketchEdit / 0 RPC frame**、rev/hash/journalSeq/output/volume 不变；
>   确认 → 恰一次 `deleteRelation`；生成产品全部消失、seed Region 保留
>   （1 Region × 4 mm²）；toast `已删除阵列关系；可通过撤销恢复`。
> - **Delete mirror**：生产 `Sketch.Mirror` 流程创建镜像（2 Region × 100 mm²）→
>   对镜像生成产品按 Delete → 零写、稳定
>   `web-sketch-v2-relations/skip-unsupported`（Mirror 无 skip）且选择保留；
>   `删除镜像关系…` → 确认 → 恰一次 `deleteRelation`；生成产品消失、seed Region
>   保留（1 × 100 mm²）。菜单不出现 Edit/Skip。
> - 五 cell 的 **undo/redo**：Edit 的 undo 回到 count 3/3 Region/60 mm³，
>   redo 回到 count 2/2 Region；Skip 的 undo 回到 3 Region/60 mm³，redo 回
>   skipped/2 Region；Delete 的 undo 恢复 3 Region/60 mm³ 与同一 relation/IDs，
>   redo 回 seed-only/1 Region；Mirror 的 undo 恢复 2 Region 与同一生成 IDs，
>   redo 回 1 Region。冷开（显式 flush + 整页导航 + 新 per-session briefcase）
>   保持 relation 账本/输出/ID/体积一致。
> - **零写负例**：混合选择（生成产品 + seed 边）按 Delete → 零写、稳定
>   `web-sketch-v2-relations/mixed-selection`、rev 6/designHash/journalSeq 7/
>   3 Region/60 mm³ 不变、选择保留 2 项；删除关系确认框取消 → 0/0、设计头与
>   输出/体积不变。
>
> **关键诚实发现（下游 RegionRefV2 陈 pin）：** v1.90 `regionRefs` 严格 pin
> `sketchRevision`/`designHash`，且本切片**没有下游自动 re-pin**（OD-12(a)
> fail-closed 是当前决定）。因此关系编辑/skip/删除后，**已存在的 extrude 特征
> 在编辑后的设计头上 fail-closed：feature `Status=1`，`getMassProperties` 仍返回
> 最后一次成功几何（60 mm³）**。本证据没有把这一状态伪装成“自动重建 40/20”；它
> 先断言/记录该 fail-closed，然后通过**生产 feature-tree 删除 + 生产
> FeatureDialog 重新创建** 在编辑后的严格输出上得到 40 mm³（count 2 × 4 × 5）
> 与 20 mm³（seed-only × 5），并断言新 extrude 的 2/1 条 RegionRefV2 全 pin 到
> 编辑后的 revision/designHash。这是 production re-create，不是 silent re-pin。

---

## 1. 工件（新增测试/证据 + 最小产品修复）

| 工件 | 路径 |
|---|---|
| Manage spec | `luban-cad/apps/web/e2e/sketch-v2-pattern-relation-manage.spec.ts` |
| Playwright config（Vite 15327） | `luban-cad/apps/web/playwright.sketch-v2-pattern-relation-manage.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-pattern-relation-manage.ps1` |
| e2e 类型检查 | `luban-cad/apps/web/tsconfig.e2e.json`（把本 config 纳入 include；既有文件小改） |
| 证据输出（仓外、脱敏） | `<temp>/r-sketch-relations-manage-ui-20261210/evidence/{run1,run2}`（JSON、日志、截图、isolated-stack-flags、runner 环境）；开发迭代证据同根 `<temp>/.../dev/` |
| 隔离栈 harness（私有仓 test-only，不提交；源码留在私有仓） | 与 Pattern/Mirror harness 同形的独立 clone：独立 compose project / volumes / 临时根，Hub 29920 / MS 29921 / WA 29922 / Azurite 29950-29952 / Postgres 29942 / Redis 29989 / Maildev 29945+29995；MS 为私有仓当前工作树源码经 `tsx` 运行 |

**最小产品修复（均 default-off-safe；带 failing-first 测试）：**

1. `luban-cad/apps/web/src/modules/part-studio/components/SketchV2EntityPicker.tsx`
   —— edit-enabled v2 picker 的 canvas 指针选择在 `edit` 下传时把焦点从 feature
   tree/sidebar 收回（`active.blur()`），使树行进入草图后的 Delete/Backspace 能
   到达草图 overlay。read-only picker（无 `edit`）行为逐字不变。
   failing-first：`SketchV2EntityPicker.test.tsx` 新增“画布指针选择把焦点从树行
   收回，Delete 归草图覆盖层”测试（修复前 1 failed / 13 passed；修复后
   14 passed）。
2. `luban-cad/packages/viewer/src/tools/keyboard-shortcuts.ts` + `index.ts`
   —— 新增 default-inactive `setDeleteShortcutGuard(guard | undefined)`；app 仅在
   **v2 edit 设计 + 草图 active** 时安装 guard。guard 命中时 viewer 的全局
   Delete 快捷键不起标准 `DeleteElements` 工具、也不 preventDefault，把 Delete
   留给草图 overlay。未安装时全局 Delete 派发逐字不变。
   failing-first：`packages/viewer/src/tools/test/register-edit-tools.test.ts`
   新增 guard 测试（修复前 `setDeleteShortcutGuard is not a function` 1 failed /
   16 passed；修复后 17 passed）。viewer `dist` 已按源码重建。
3. `luban-cad/apps/web/src/modules/part-studio/hooks/useOnshapeSelection.ts`
   —— 草图/对话暂停期间的工具激活不再清掉 v2 sketch 选择（
   `sketchV2Entity/Vertex/Constraint`），与既有 v1 `sketchEntity` 预选保留同口径。
   failing-first：`useOnshapeSelection.test.tsx` 新增“暂停期间激活工具保留 v2
   sketch 选择”测试（修复前 1 failed / 14 passed；修复后 15 passed）。
4. `PartStudioCanvas.tsx` 接线上述 viewer guard（`v2SketchOwnsDelete` effect；
   partial jsdom viewer mocks 用 optional call 安全）；无第二选择/预览/undo 通道。

未改 shared/RPC/契约、schema、私有后端源码（私有 harness 仅 test-only 环境
配置）、能力注册表、`docs/README.md`、checkpoint/board/backlog/freeze/contracts。
未修改既有 create e2e 的 spec/config/runner 行为与断言。

---

## 2. 环境与命令

- **隔离栈**（与 live 完全隔离；两跑后已 `stop` + `cleanup`）：
  Hub **29920** / MS **29921** / WA **29922** / Azurite **29950-29952** /
  Postgres **29942** / Redis **29989** / Maildev **29945/29995**；
  Web Vite 测试服务器 **15327**（独立 server，`reuseExistingServer=false`；
  显式拒绝 Mirror 的 15325 与 Pattern-create 的 15326）。与 live
  5300/5301/5400-5403/10500-10502 及 291xx/其它 299xx canary 端口不相交。
- **MS**：私有后端仓当前工作树源码经 `tsx` 运行（不是 `dist`、不是发布产物）；
  `@luban-cad/shared` 以 `link:` 指向本仓 `packages/shared`，其 `dist/` 由同一
  工作树源码当次重建。宿主进程使用 canary 根下的独立
  `USERPROFILE/APPDATA/LOCALAPPDATA`。
- **隔离 MS flags（仅测试；产品默认全 off）**：`RPC_SKETCH_V2_MODE` /
  `RPC_V2_FIELDS_MODE` = `enforce`；`SKETCH_V2_SOLVER_MODE` = `worker`；
  `SKETCH_V2_OUTPUT_MODE`/`SKETCH_V2_OUTPUT_RPC` = `enforce`/`on`；
  `SKETCH_V2_CREATE`/`SKETCH_V2_FEATURE_CONSUME` = `on`/`on`；
  `SKETCH_V2_SHARED_VERTEX_REGIONS` = `enforce`；`SKETCH_V2_RELATIONS` = **`on`**；
  `SKETCH_V2_OUTPUT_UNDO_GROUP` = **`on`**；`SKETCH_OUTPUT_RECORD_V105_ENABLED`/
  `NAMING_V2_ENABLED` = `true`；`SESSION_ISOLATION_MODE`/`SESSION_BRIEFCASE_LAYOUT`
  = `enforce`/`per-session`；`LUBAN_SOLVER_MODE` = `in-process`。
- **Web 测试构建**（Vite `127.0.0.1:15327`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_SKETCH_V2_RELATIONS=enforce`、`VITE_E2E_HOOKS=true`、
  `VITE_B_MODEL_ENABLED=true`、`VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在
  push 边界前跑 Undo/Redo；冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持
  缺省 off：extrude 走 legacy `insertFeature` 行，仅携带 additive
  `regionRefs`，由私有 MS 在 `SKETCH_V2_FEATURE_CONSUME=on` 下消费。
- **运行命令**（隔离栈准备好后；`E2E_*` 指向 299xx，
  `SKETCH_V2_STACK_STATE` 指向 canary `state/stack.json`）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-pattern-relation-manage.ps1 `
      -OutDir <temp>/r-sketch-relations-manage-ui-20261210/evidence/runN
  ```

  Runner 拒绝 live 端口与 15325/15326；校验 `SKETCH_V2_CREATE=on`、
  `SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_OUTPUT_RPC=on`、
  `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、`SKETCH_V2_RELATIONS=on`、
  `SKETCH_V2_OUTPUT_UNDO_GROUP=on`；workers=1、retries=0（红即真红）。

---

## 3. 运行统计（run1 / run2）

同一代码与 flags；每跑 setup + 5 cell。两跑均全绿、无 flake。

| 指标 | run1 | run2 |
|---|---|---|
| setup（登录；跳过种子重置） | PASS（1.0 s） | PASS（3.9 s） |
| Edit pattern | **PASS（57.5 s）** | **PASS（66.4 s）** |
| Skip instance | **PASS（71.4 s）** | **PASS（68.1 s）** |
| Delete pattern | **PASS（65.3 s）** | **PASS（65.0 s）** |
| Delete mirror | **PASS（70.8 s）** | **PASS（70.2 s）** |
| Zero-write negatives | **PASS（50.7 s）** | **PASS（51.2 s）** |
| expected / unexpected / flaky / skipped | 6 / 0 / 0 / 0 | 6 / 0 / 0 / 0 |
| JSON stats duration（含 setup） | 321.6 s | 334.6 s |

每跑每 cell 使用新的项目名/文档（含运行时间戳），互不污染。runner 每跑后恢复
production auth session 文件字节。

> 证据记录修正（诚实登记）：run1/run2 的 EVIDENCE annotation 中
> `cancel/mixedSelection/skipAttempt/constraintDelete` 的 applySketchEdit 差值是
> 在 cell 末尾才求值的（cell 后续还有确认删除/审批等写入），因此 run1/run2 JSON
> 里 `delete-pattern.cancel.applySketchEdit` 显示 1（镜像 skip 同类）。**动作当时的
> 断言在取消/拒绝瞬间求值并通过（0/0）**；spec 已改为在动作瞬间捕获变量。
> 修正后用同一 runner/栈单跑 Delete pattern cell 复验：`cancel={applySketchEdit:
> 0, frames: 0, revision: 6, journalSeq: 7, 3 Region, 59.999999999999986 mm³}`。

---

## 4. 实际观测

### 4.1 Edit pattern（关系更新）

| 事实 | run1 / run2 |
|---|---|
| 生产创建 seed | `Sketch.Rectangle` 2×2（设计角点约 A(-1.07,-1.00)、B(1.00,-1.00)、C(1.00,1.07)、D(-1.07,1.07)）、角点 Fix、h=2/v=2 驱动尺寸；Region=4 mm² |
| 生产 pattern | Ctrl+click 4 条 seed 边（page 坐标两跑均为 `(758,459) (834,383) (758,307) (682,383)`）；ribbon `sketchLinearPattern` 默认 10 mm/count 3；一次 Enter = 1 `applySketchEdit` / 1 `createRelation`；3 Region × 4 mm² |
| Extrude 60 | 生产 FeatureDialog 自动全选 3 Region；5 mm；原生体积 run1 `59.99999999999998` / run2 `59.99999999999997` mm³；E1 `Status=0` |
| 树重入 + 右键 | 生产 feature-tree 双击重入 v2 草图；生成实例 1 的 curve 经真实 picker Ctrl+click；右键 → `编辑阵列关系…`；gizmo edit prompt `data-edit-relation-id` = 持久 relation ID；count `3x`、spacing `10`、`data-preserved-modes=direction:angle,equalSpacing:true` |
| count 内联编辑 | 点击生产 count 手柄 → `sketch-pattern-input` 值 `3` → 填 `2` → Enter；handle 变 `2x`；输入期间 `applySketchEdit` delta=0 |
| update 提交 | Enter = **1 `applySketchEdit` / 1 `updateRelation`**（载荷含 relationId + `"count":2`；无 `createRelation`/`deleteRelation`/`skipRelationInstance`/`createEntity`/`createConstraint`/`updateEntity`/`deleteEntity`/`deleteConstraint`/`mergeVertices`/`applyFeatureOp`）；toast `阵列关系已更新` |
| ID 稳定 | relation ID 不变（run1 `lbid_c9874f19…`、run2 `lbid_7d4cd756…`）；instance 1 的 4 entity/4 vertex/7 constraint StableId 逐字不变；instance 2 的 4 entity/4 vertex/7 constraint ID 保留在账本与设计 JSON（run1 out-of-grid entities `lbid_fbe7f1a9…, lbid_c7bae7d3…, lbid_4370375c…, lbid_0e0ab0bd…`） |
| 可见性 | display curve count 8（4 seed + 4 instance 1）；out-of-grid 产品进入 `hiddenEntityIds`；旧采样点 hit test 全部不再命中该实体；DOM `data-curve-count=8` |
| 严格输出 | **2 Region × 4 mm²**；seed Region 保留；`solved`、`outputEligible=true`；rev 7（journalSeq 8） |
| 下游现实 | 旧 extrude **Status=1**（stale RegionRefV2，`sketchRevision/designHash` 旧 pin）；`getMassProperties` 仍返回最后几何 60 mm³；无 `massError`。生产 feature-tree 删除旧 extrude + 生产 FeatureDialog 在 2 Region 上重建 5 mm → **40 mm³**（run1 `40`、run2 `39.99999999999999`）；新 RegionRefV2 2 条全 pin rev 7/designHash 编辑后值 |
| undo/redo | Undo → count 3/3 Region/60 mm³（rev 与 designHash 回到编辑前）；Redo → count 2/2 Region（同一组 Region ID 与生成 IDs） |
| 冷开 | 显式 flush + 整页导航：40 mm³、2 Region（同一 IDs）、同一 relation/generated IDs、rev 7/hash 一致、1 extrude + 1 sketch 行、BIS 账本 count=2、output record 2 Region |

传输计数（edit，每跑）：`createSketchV2=1`、`applySketchEdit=6`（矩形 1、fix 1、
尺寸 2、pattern 1、update 1）、`applyFeatureOp=3`（E1 create、E1 tree delete、
E2 create）。

### 4.2 Skip instance

| 事实 | run1 / run2 |
|---|---|
| 构造 | 同 4.1 的 3 Region × 4 mm² + extrude 60 mm³（E1 Status=0） |
| Delete = skip | 真实 picker 选中生成实例 1 的 curve + Delete 键 → **1 `applySketchEdit` / 1 `skipRelationInstance`**（`instanceIndex=1`；无 create/update/delete/几何独立 op）；toast `已跳过 1 个实例；可撤销` |
| 账本 | 2 条记录保留；instance 1 `state="skipped"`，4 entity/4 vertex/7 constraint ID 全部保留在设计 JSON；instance 2 active |
| 隐藏/不可拾取 | display curve count 8；skipped 产品进入 hiddenEntityIds；旧采样点不再命中；DOM `data-curve-count=8` |
| 输出 | 2 Region × 4 mm²；`solved`；seed Region 保留 |
| 生成尺寸 Delete 负例 | 选中 instance 2 的生成 dimension 标签（真实 pointer 命中 data-center；run1 坐标约 `(1071.1,458.3)`）→ Delete：零写、稳定 `web-sketch-v2-relations/owned-product-delete @ editRelations.instances[2].constraintIds`；rev/designHash/journalSeq/output/volume 不变；选择保留 |
| 下游现实 | 旧 E1 Status=1、体积保留 60 mm³；生产删除 + FeatureDialog 重建 2 Region → **40 mm³**（run1 `39.99999999999998`） |
| undo/redo | Undo → instance 1 active/3 Region/60 mm³；Redo → skipped/2 Region（同一 2 Region IDs） |
| 冷开 | 40 mm³、2 Region、skipped 状态冻结、IDs 保留、产品仍隐藏且不可拾取 |

### 4.3 Delete pattern

| 事实 | run1 / run2 |
|---|---|
| 右键 + 确认框 | 生产画布右键生成产品 → `删除阵列关系…` → 独立 `relation-delete-dialog`（标题 `删除阵列关系`，文案含生成实体数） |
| 取消 | 动作瞬间 **0 applySketchEdit / 0 RPC frame**；rev 6/designHash/journalSeq 7/3 Region/59.999999999999986 mm³ 全部不变 |
| 确认 | **1 `applySketchEdit` / 1 `deleteRelation`**（载荷含 relationId；无 create/update/skip/几何独立 op）；toast `已删除阵列关系；可通过撤销恢复` |
| 终态 | `editRelations` 消失；`origin:"relation"` 实体归零；生成 IDs 不残留；display curve count 4；仅 seed Region（4 mm²） |
| 下游现实 | 旧 E1 Status=1、体积保留 60 mm³；生产删除 + FeatureDialog 重建 seed-only 5 mm → **20 mm³**（run1 `19.999999999999996`、run2 `20`） |
| undo/redo | Undo → relation 恢复（同一 relation ID 与 instance/generated IDs）/3 Region/60 mm³；Redo → seed-only/1 Region |
| 冷开 | 20 mm³、1 Region（seed ID）、无 relation 账本、1 extrude + 1 sketch |

### 4.4 Delete mirror

| 事实 | run1 / run2 |
|---|---|
| 构造 | 生产 plate 10×10（Fix + h/v 尺寸，100 mm²）+ 生产 axis line（两端 Fix）+ 生产 `Sketch.Mirror`（axis pick + 4 seed edge pick + Enter）→ 2 Region × 100 mm²；一次 `createRelation`（`draftKey=sketchMirrorRelation`） |
| Delete 键负例 | 选中生成镜像产品 + Delete → 零写、稳定 `web-sketch-v2-relations/skip-unsupported @ editRelations[<relationId>].kind`（Mirror 无 per-instance skip）；rev/designHash/journalSeq/output 不变；选择保留 |
| 菜单 | 右键生成产品：无 `编辑阵列关系…`、无 `跳过实例`；只有 `删除镜像关系…` |
| 确认删除 | **1 `applySketchEdit` / 1 `deleteRelation`**；toast `已删除镜像关系；可通过撤销恢复`；生成实体/约束归零；display curve count 5（4 plate + 1 axis）；仅 seed Region（100 mm²） |
| undo/redo | Undo → 2 Region、同一 relation ID 与 4 generated entity/4 vertex/7 constraint IDs；Redo → 1 Region |
| 冷开 | 1 Region（seed ID）、无 relation 账本、display curve count 5 |

### 4.5 零写负例

| 事实 | run1 / run2 |
|---|---|
| 混合选择 | 生成 relation curve + seed 边（真实 Ctrl+click）→ 右键：无 Edit/Skip/Delete relation 项；Delete → 零写、稳定 `web-sketch-v2-relations/mixed-selection @ selection`；rev 6、designHash `sha256:3733e211…`、journalSeq 7、3 Region（同一 IDs）、60 mm³ 全部不变；选择保留 2 项 |
| 删除关系取消 | `删除阵列关系…` → 确认框 → 取消：**0 applySketchEdit / 0 RPC frame**；rev 6/designHash/journalSeq 7/3 Region/60 mm³ 不变 |
| 隐藏/陈旧选择 | 单写者生产 UI 下无法在不直接写 store 的情况下制造“陈旧选择”；hidden/skipped/out-of-grid 产品由可见性纯函数隐藏、不可拾取（4.1/4.2 已断言旧采样点不再命中）。该稳定码仍由 jsdom 测试覆盖，本真栈不伪造 stale store 选择 |

---

## 5. 发现的产品缺陷与最小修复（default-off-safe）

1. **Delete 键在“树行进入草图”后被焦点守卫吞掉**：树行保持焦点时，v2 picker
   的 `isTreeOrSidebarTarget` 让位，Delete 不进入草图 overlay。
   修复：edit-enabled picker 的 canvas 指针选择 blur 掉旧焦点（read-only 不变）。
   失败优先测试见 §1.1。
2. **标准 `DeleteElements` 全局快捷键与草图 overlay 竞争**：viewer 的 window
   capture Delete 快捷键在 picker 之前启动标准元素删除工具；其 tool-change
   effect 清掉 store-only 的 v2 选择（约 280-800 ms 后），并可能在草图期间指向
   iModel 元素。
   修复：viewer 增加 default-inactive `setDeleteShortcutGuard`；app 仅在 v2 edit
   设计 + 草图 active 时安装；guard 命中时 viewer 不启动 DeleteElements、不
   preventDefault，把 Delete 完全交给草图 overlay。失败优先测试见 §1.2；
   `dist` 已重建。
3. **暂停草图的工具激活只保留 v1 `sketchEntity` 选择**：v2
   entity/vertex/constraint 预选会被清掉（Escape 的 default tool、DeleteElements、
   其它工具激活皆可触发）。
   修复：同一 keepSketch 过滤加入 `isSketchV2Selection`。失败优先测试见 §1.3。

三条修复均不影响产品默认（v2 editor/relations 仍 off 时 guard 不安装、picker
无 `edit`、v1 选择路径不变），且不新增第二选择/预览/undo 通道。

验证计数（最终工作树）：`apps/web` 全量 **259 files / 4700 tests passed**；
`packages/viewer` 全量 **20 files / 219 tests passed**；`tsc --noEmit`
（apps/web tsconfig + tsconfig.e2e、viewer build）通过；变更文件 ESLint 通过。

---

## 6. 交互观察 / 开发迭代失败（保留，不隐藏）

1. **2×2 seed 的尺寸标签遮挡**：开发首跑 Edit cell 在 vertical dimension 第二次
   pick 处失败（`sketch-v2-dimension-label` 覆盖候选点，popup 未开）。测试侧修复：
   seed 尺寸期间用生产 SketchDialog 的 `显示约束` 开关隐藏 overlay，尺寸完成后再
   恢复；并保留 dimension pick 的零写重试（最多 3 次，partial pick 不写入）。
   最终两跑稳定。
2. **Delete 焦点**：见 §5.1；开发首跑 Skip cell 的 Delete 完全无 toast/零帧，
   selection spy 定位到树行焦点。修复后稳定。
3. **DeleteElements 竞态**：开发中 Mirror skip 拒绝后选择被清空；store setter
   stack 定位到 `DeleteElementsTool.run → activeToolChanged → clearCanvasSelection`。
   修复见 §5.2/§5.3。
4. **空菜单 Escape**：混合选择下右键菜单为空；用 Escape 关闭会启动 viewer 的
   default tool。最终 spec 保持空菜单打开跨越 Delete（菜单只消费 Escape），由
   blank-canvas click 同时关闭菜单并清选择。
5. **镜像产品在 create 视图外**：Mirror 生成矩形位于镜像轴另一侧，create 流程的
   视图不含它；所有生成产品选择前先 fit Top view 到整份设计（含生成顶点）。
6. **生成约束选择**：v2 尺寸标签/glyph 的 `data-center` 是 canvas-local 坐标；
   选择前 fit 整份设计，真实 pointer 命中 `data-center`；run1 dimension label
   命中约 `(1071.1,458.3)`。
7. **冷开 Vite WS 噪声**：整页导航 abort WebSocket 时 Vite 打印
   `ECONNRESET/ECONNABORTED`；不影响断言。
8. **开发失败证据**保存在仓外 `<temp>/.../dev/`（cell1-dev1 vertical dimension、
   cell2-dev1 Delete focus、cell3-dev1/2 dimension overlay、cell4-dev1..6 Mirror
   menu/DOM、cell5-dev1..3 mixed Delete），不进入最终 clean 计数，但不删除。

---

## 7. 已知缺口（诚实登记）

1. **下游 RegionRefV2 自动 re-pin 未实现**（OD-12(a) fail-closed）：关系编辑/
   skip/删除使既有 extrude 进入 `Status=1` 并保留最后几何；本证据用生产
   feature-tree 删除 + FeatureDialog 重建成 40/20 mm³，不宣称自动重建/自动
   re-pin。下游重 pin 仍属 CCB-7 开放项。
2. **陈旧选择负例**：单写者 UI 不能在不直接写 store 的前提下制造 stale
   selection；隐藏/skipped/out-of-grid 不可拾取已断言，stale 稳定码仍为 jsdom。
3. **Mirror 编辑（Edit mirror）延期**：本切片无 Mirror updateRelation UI 证据；
   只覆盖 Delete mirror + Delete 键拒绝 + undo/redo/冷开。
4. **Circular pattern manage**：本 manage spec 只做 linear pattern 编辑/skip/
   delete；circular 的 manage 组合未跑。
5. **求解器语义/传播**：生成约束仍是几何副本；seed 拖动实例跟随、驱动/从动
   传播、实例上再加约束未验证。
6. **无 visual baseline**：截图仅 run-local 证据，不是像素基线。
7. **无多用户/ACL/push-checkpoint 边界**：单写者；不验证 X-15 长期历史/并发。
8. **非 Onshape 1:1**：`SK-E07/SK-E08` 仍 `not-collected`；文案/入口不宣称 live
   对齐。

---

## 8. 清理与非干扰验证

- **隔离栈**：harness `stop`（仅本 harness 记录的 Hub/WA/MS host pid）→
  `compose down -v`（仅 compose project `r-sketch-relations-manage-ui-canary`）→
  `cleanup`。清理后：本栈 4 容器与 3 卷全部消失。
- **live 栈**：9 个容器（8 `tiangong-kaiwu-release-*` + `luban-bff`）名称/镜像/
  端口逐行不变；live 5301/5400/5402/10500-10502 监听状态不变；**live MS 5401
  保持 stopped**；5300 未启动。
- **端口**：29900-29999 与 15320-15330 无 LISTENING（15327 两跑后释放）。
- 未启动/停止/共享任何其它 canary 栈；本 runner 只启动自身 Vite（15327）；
  harness 只管理自身 compose project/volume 与自身 host pid。
- `playwright/.auth/session.json` 每跑后由 runner/dev 脚本恢复为运行前字节；
  证据目录（run1/run2 + dev）保留；临时 env/state/logs/profile/ms-cache 已删除。
- 未 commit / push / publish；未改产品默认 flag、shared/RPC/契约、能力账本、
  README/checkpoint/board/backlog/freeze/contracts。

---

## 9. 不宣称

- 不宣称 relations ADR/CCB 已批准、关系管理 UI 产品可用/Onshape 1:1；产品默认
  仍 off（`VITE_SKETCH_V2_RELATIONS` / `SKETCH_V2_RELATIONS` /
  `SKETCH_V2_OUTPUT_UNDO_GROUP` 仅隔离测试栈/测试构建开启）。
- 不宣称下游 RegionRefV2 自动 re-pin、Region 输出过滤、solver 传播、Mirror
  edit、circular manage、stale selection 真栈、多用户/ACL、push/checkpoint
  边界、视觉基线或 release。
- 不宣称 Gate/Stage/能力账本/release 改变：**G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release；W0-A accepted=0。**

# C3 v2 revolve Web 消费证据（FeatureDialog，2026-12-09）

> 状态：**Default-off additive Web consumer；不是产品启用、不是 C3/v2 完成、
> 不是 Onshape 1:1、不是 CCB 批准。** `VITE_SKETCH_V2_OUTPUT_UI` 缺省/非法
> = `off`，默认产品构建行为不变。未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 背景：C3 revolve 后端（默认 off `SKETCH_V2_FEATURE_CONSUME`）已实现 v2
> profile + v2 line 轴消费（`RevolveParams.axisRefV2`，真栈 45/45），
> RegionRef 选择已支持 `RevolveParams.regionRefs`（真栈 70/70）；Web
> FeatureDialog 对 v2 revolve 仍 fail-closed（`C3-V2-OUTPUT-WEB-CONSUMPTION-
> EVIDENCE-2026-12-09.md` §4）。本切片把 Web 对话框接到既有契约：v2 轴下拉、
> Region 多选/默认全选、提交 `axisRefV2` + `regionRefs`；v1 路径逐字不变。

---

## 1. 范围与门控

- 生效条件：`VITE_SKETCH_V2_OUTPUT_UI=enforce` ∧ 选中草图经 `getSketchDesign`
  严格判定为 v2 ∧ `getSketchV2Output` ready（与 C3-W15 extrude 同一分派）；
- `off`（产品缺省）/非法 env：**零** `getSketchDesign`/`getSketchV2Output`；
  v1 revolve 走既有 `getSketch` 数字轴路径，载荷逐字不变；
- 后端支持：仍由私有 `SKETCH_V2_FEATURE_CONSUME=on` 决定。Web 没有第二套能力
  探针；后端 default-off 时 v2 提交稳定失败 `sketch/output-unavailable`
  （`feature-consume-disabled`），对话框就地显示服务端错误、零写、无 legacy 回退；
- v2 edit（`updateParams` 会重写面域语义）**仍 fail-closed**（既有提示 + 禁提交）。

## 2. 轴选择（v2 line，稳定身份）

- 候选来源：同一严格 `SketchOutput.entities` 中的 `kind:"line"` 实体（含
  construction；backend 以同一 design/output 实体集裁决 line）；
- **身份 = canonical `lbid_` entityId**：下拉 option value 即 entityId；判型
  文案（竖直线/水平线/斜线 + 同类 1 基序号）只用于显示，不参与寻址；
- 过滤退化线：非有限端点 / 零长（局部平方长度 ≤1e-18）不产候选；无候选 →
  「草图无可用旋转轴」提示 + 禁提交（本地 fail-closed）；
- **默认无、必选**：不沿用 v1「缺省首条」；未选择时 ✓/成品禁用，程序化确认
  （Enter/右键命令）被 `sketchReady` 挡下，零 `applyOp`；
- `sketchV2AxisRefFromView` 只接受当前视图 `axisLines` 命中的 entityId，并经
  shared `parseRevolveAxisRefV2`（canonical ID 唯一权威）；未选/未知/legacy
  数字 id/几何下标 → 本地稳定拒绝 `web-sketch-v2-output/axis-selection-invalid`，
  不发 op；
- `axisRefV2.sketchId` 取**同一 output envelope 的 canonical sketchId**（不是
  legacy 草图元素 id `sketchId` 参数）；`RevolveParams.sketchId` 仍是既有草图
  寻址键，两者分层与后端消费语义一致。

## 3. Region 与提交载荷

- Region：复用 C3 extrude 的 output 区域多选/默认全选/画布 chips；提交
  `regionRefs` 由 `sketchV2RegionRefsFromView` 生成（`scope`/`sketchId`/
  `sketchRevision`/`designHash`/`signature`/`regionId`/`paramsVersion:2` 全 pin，
  数组序 = stored output 序）；
- 空选择 / 越界 / pin 变化清空后 → 本地 `web-sketch-v2-output/region-selection-invalid`，
  零 `applyOp`；
- v2 revolve 载荷（new）：
  `{sketchId, regionRefs, axisRefV2:{sketchId: canonical, entityId}, fullRevolve,
  angle?, angleExpression?, operation?, mergeScope?}`；
  **不带** legacy `axis`/`regions`/`regionIndex`（shared 恰一/互斥语义，绝不混发）；
- 角度：`fullRevolve=true` 不带 `angle`；否则 UI 度制 (0,360] → 契约弧度
  (0,2π]（`angle` 物化快照，表达式原文随 `angleExpression`），与 v1 同一
  校验/换算实现；
- operation/mergeScope 沿用既有 v1 表单语义；
- 提交仍经既有 `applyOp`；成功 toast/关闭/刷新与 v1 相同；服务端失败
  （如 `sketch/output-unavailable`）就地 Alert，对话框不关闭。

## 4. stale 与失败语义

- design/output pins（sketchId/sketchRevision/designHash/outputRevision）重读
  变化 → **清空面域选择与轴选择** + 既有 `part-studio-feature-dialog-v2-pins-changed`
  提示（文案补充「轴」），不提交 stale `RegionRef`/`axisRefV2`；
- 切换草图 / 离开 v2 / 重读后轴实体不在候选集 → 清空轴（无隐式默认）；
- design/output 读取失败/结构非法/unavailable、undere-constrained、缺轴、
  空面域 → v2 路径 fail-closed，不回退 `getSketch`、不伪造坐标/区域/轴；
- 预览：v2 revolve 复用既有 `buildRevolvePreview`；轴与区域边界来自同一
  output 采样，合成数字 id 只存在显示层（`axisPreviewEntities`），绝不进
  params/写载荷；未选轴不画预览。

## 5. 测试（实际命令与计数）

工作目录 `luban-cad/apps/web`：

| 命令/范围 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-output-ui.test.ts` | **23/23 PASS**（记录基线 19；新增：轴候选只来自 line/稳定 entityId/判型序号、construction 轴 + 显示层预览适配、非有限/零长过滤、axisRefV2 canonical 构造与未选/未知/数字 id 拒绝） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/FeatureDialog.test.tsx` | **373/373 PASS**（记录基线 365，净 +8；替换原「v2 revolve fail-closed」1 例为 9 例：v2 轴默认无/必选、候选 option=canonical entityId、精确 `axisRefV2`+`regionRefs` 载荷且无 legacy 键、有限角 π/2、两区域默认全选/取消一个/清空拒绝、无 line 轴、pin 变化清空轴与面域、服务端失败就地 Alert、v2 revolve edit 仍 fail-closed、off 与 enforce-v1 revolve 逐字回归） |
| 相邻套件（`sketch-v2-readsurface`、`sketch-v2-display`、`feature-preview`、`useSketchSystem.sketch-v2`、`useSketchSystem.sketch-v2-editor`、`SketchV2DesignReadout`） | **6 files / 77 tests PASS** |
| `corepack pnpm@10 exec vitest run`（web 全量） | **242 files / 4315 tests PASS，0 failed**（记录基线 242 files / 4303 tests；本切片 +12 tests）。运行期存在既有 jsdom `HTMLCanvasElement.getContext` 非失败 console 噪声（`SketchEntityPicker`，与本切片无关），退出码 0。 |
| `corepack pnpm@10 exec tsc --noEmit` | PASS |
| `eslint`（本切片 5 个 TS/TSX 文件） | PASS |

未运行：dev server、Playwright/e2e、隔离真栈（按切片边界）。

## 6. 未完成 / 风险

- **未做视口轴拾取**：轴仅经下拉选择；画布拾取 v2 line 为轴未接。
- **无真栈 UI/Playwright 证据**：本切片只做 unit/mock RPC；enforce 构建须与
  1.90 serving（`getSketchDesign`/`getSketchV2Output` 可用）且私有
  `SKETCH_V2_FEATURE_CONSUME=on` 配对；后端 off 时对话框稳定显示服务端失败，
  不崩、不回退。
- v2 revolve **edit 仍 fail-closed**（面域语义重写未接线）；loft/sweep/hole、
  `upToVertex` 指向 v2、C4/CCB 均不在本切片。
- v2 轴候选取 output line 实体（与严格 design head 的实体集同步消费）；不做
  design/output 之外的第二路读取。
- 真栈只证明过后端 blind full revolve ADD 与有限角（私有 45/45 + regionRefs
  70/70）；Web 侧只证明载荷形状与门控，不宣称所有 operation/孔/多面域组合。
- 未改 shared/RPC/契约、私有后端、能力注册表、C2 工具/尺寸/约束、C3 output、
  C4；未改 `docs/README.md` / V2 执行计划。
- **不宣称 C3/v2 完成、revolve 全变体完成或 Onshape 1:1。** Gate 不变：
  **G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1 未启动**。

## 7. 变更文件（public）

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`
  （`axisLines`/`axisPreviewEntities` 视图、零长/非有限过滤、`sketchV2AxisRefFromView`、
  `axis-selection-invalid`）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
  （v2 轴下拉（默认无/必选）、v2 revolve 解除 fail-closed、`axisRefV2`+`regionRefs`
  载荷、pin 变化清空轴、v2 预览显示层适配；v1 分支不变）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`
  （`v2AxisPlaceholder`/`axisRequired`；pin 变化文案补充轴）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-fixtures.ts`
  （construction 轴线 fixture）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-ui.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/FeatureDialog.test.tsx`
- `docs/architecture/C3-V2-REVOLVE-WEB-EVIDENCE-2026-12-09.md`（本文）

未修改：shared/RPC/DTO/parser、FeatureOp/extrude/hole 契约、私有仓、
C2/C13 工具/约束/glyph/dimension、C3 output、C4、能力注册表。

# C3 v2 Loft 有序截面 / Sweep 轮廓+路径 Web 接线证据（FeatureDialog，2026-12-10）

> 状态：**Default-off additive Web consumer；工作树实现 + jsdom 单测证据，不是
> 产品启用、不是 C3/v2 完成、不是 Onshape 1:1、不是 CCB 批准、不是 release。**
> `VITE_SKETCH_V2_OUTPUT_UI` 缺省/非法 = `off`；默认产品构建行为逐字不变。
> 本切片未运行 dev server / Playwright / 隔离真栈 UI（只做 unit/mock RPC）。
> 未 commit / push / publish。Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
>
> 前置：shared 1.90.0 未发布列车已含 `LoftParams.sectionRefs?`、
> `SweepParams.profileRegionRefs?`、`SweepParams.pathRefV2?` 与严格 parser；
> 私有真栈已证 63/63（`C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`）。
> Web 侧参考同型切片：`C3-V2-REVOLVE-WEB-EVIDENCE-2026-12-09.md`、
> `C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`、
> `C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`。

---

## 1. 范围与门控

- 唯一读门：`VITE_SKETCH_V2_OUTPUT_UI=off|enforce`（既有；未新增第二套门控/
  读面）。唯一写门：`VITE_RPC_V2_WRITE_MODE`（既有；未新增）。
- `off`（产品缺省）/非法 env：loft/sweep **零** `getSketchDesign`/
  `getSketchV2Output`；legacy `sketchIds` / `profileSketchId`+`pathSketchId`
  载荷逐字不变；无新增 UI 行。
- `enforce`：仅对 loft/sweep 当前选中的草图按 UI 顺序逐张严格读
  `getSketchDesign` → `getSketchV2Output`（复用 C3-W15 的
  `classifySketchV2DesignRead` / `parseSketchV2OutputRead` /
  `buildSketchV2OutputView`）；任一张草图经严格判定为 v2 时该特征走新路径。
  全 v1 草图时仍走原有 legacy 载荷。
- 探针失败/不可用/结构非法 → fail-closed：**不回退** `getSketch`、不伪造区域/
  路径；稳定 `code @ path` 就地呈现并禁提交。
- 后端消费仍由私有 `SKETCH_V2_FEATURE_CONSUME=off|on` 决定；Web 无第二套能力
  探针。后端 off 时 v2 提交由服务端稳定拒收，对话框就地显示错误、零写。

## 2. Loft：UI 顺序 → 有序 sectionRefs

- 每个截面行（既有 `截面草图 N` 下拉）选中草图后：
  - 该草图是 v2 → 读取严格 output，在该行下列出 **output 区域多选 chips**
    （`data-region-id` / `aria-pressed`）；候选只来自同一 output，空选即该截面
    未就绪；
  - 该草图是 v1 → 不渲染区域行（legacy 每草图最大面域语义不变）。
- 载荷 = **行序 → 行内 output 区域序**展开的 full-pin `RegionRefV2[]`：
  `{kind:"region", refVersion:2, scope, sketchId, regionId, signature,
  sketchRevision, designHash, paramsVersion:2}`；`LoftParams` 为
  `{sectionRefs, bodyType:"SOLID"}`，**不携带 legacy `sketchIds`**。
- 客户端防御（非权威）：每行非空选择、总数 ≥2、≤256、`(sketchId, regionId)`
  唯一、全部同一 fully-pinned scope；最终形状经 shared
  `parseLoftSectionRefsV2` 复验。允许同一草图多个 region 在同一行内按 output
  序成为连续截面（测试覆盖 2 region + 另一草图 = 3 个有序 sectionRefs）。
- 混合代际：任一截面为 v2 而另一截面为 v1 → fail-closed（v2 loft 不能回退
  legacy `sketchIds`），稳定码
  `web-sketch-v2-output/loft-section-selection-invalid`。

## 3. Sweep：v2 轮廓面域 + v2 路径 line（混合代际）

- v2 轮廓草图：显式选择**恰 1 个** output 区域（`轮廓面域` 下拉；无默认最大
  面域）→ `profileRegionRefs`（full pin）；未选/越界 → 本地
  `web-sketch-v2-output/sweep-profile-selection-invalid`，零提交。
- v2 路径草图：从同一 output 的 line 实体列表显式选择**恰 1 条**
  （`路径直线` 下拉；option value = canonical `entityId`；含 construction line）
  → `pathRefV2:{sketchId, entityId}`；未选/未知/数字 id → 本地
  `web-sketch-v2-output/sweep-path-selection-invalid`，零提交。
- 混合代际：v2 侧只给该侧 v2 refs；v1 侧保留既有解算语义。legacy
  `profileSketchId`/`pathSketchId` **始终**作为过渡句柄随载荷发送（shared
  `validateSweepProfileRegionRefsV2` / `validateSweepPathRefFieldsV2` 要求），
  但 v2 侧绝不回退 legacy 语义（无 refs = 禁提交，不按最大面域/单线猜测）。
- 载荷形状：`{profileSketchId, pathSketchId, bodyType:"SOLID",
  profileRegionRefs?, pathRefV2?}`；双 v2、单侧 v2、双 legacy 三种形态均只发
  各自合法键。
- 几何语义：前端不做方向/退化/单线裁决，只做结构选择；方向落于轮廓平面、
  非 line、零长等仍由后端 op 边界按既有文案拒收。

## 4. stale / pin 变化 / 编辑回显

- 同一草图元素重读后 design/output head（sketchId/sketchRevision/designHash/
  outputRevision）变化 → **清空该草图**在 loft 截面行/sweep 轮廓/路径上的
  选择，显示 `part-studio-feature-dialog-v2-aux-pins-changed`（含
  `data-changed-sketch-ids`），禁提交 stale refs；不自动重选。
- 编辑模式（loft/sweep 仍为结构只读类型，不提供非法编辑）：
  - 合法 stored `sectionRefs` / `profileRegionRefs` / `pathRefV2` 经 shared
    parser 严格解析后，在当前严格 output 上逐项重验
    （scope/sketchId/regionId/signature/sketchRevision/designHash；path 命中
    output line 候选），只读回显（`part-studio-feature-dialog-v2-stored-refs`）；
  - stale/身份矛盾/parser 拒绝 → `web-sketch-v2-output/stored-refs-invalid`
    fail-closed 可见错误；不静默改写结构引用、不提供编辑入口。
  - loft 的 v2 载荷没有 legacy section 草图 id，编辑回显通过草图列表探测
    canonical sketchId 后匹配（enforce 下的有界读取）。
- 提交写前导：沿用 `evaluateRpcV2CreateGate` + `planRpcV2CreateWrite`
  （`VITE_RPC_V2_WRITE_MODE=enforce` 时对**实际发送载荷**重算 canonical
  digest 并携带 `paramsVersion:2`；shadow 为显式 no-write；off 逐字 legacy）。
  中央 `guardRpcV2WriteOp` 仍在 RPC 前做第二层防御。
- 预览：loft/sweep 影子预览与提交使用同一计划载荷（loft v2 = sectionRefs；
  sweep v2 侧带 refs），不再出现预览 legacy/提交 v2 的分叉。

## 5. 测试（实际命令与计数）

工作目录 `luban-cad/apps/web`：

| 命令/范围 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-output-ui.test.ts` | **38/38 PASS**（本切片新增 15：loft 行序+行内 output 序精确载荷/同草图多 region、乱序点击仍按 output 序、空截面/总数<2/越界/重复/跨 scope 拒绝；sweep 轮廓恰 1/full pin/未选越界、path canonical entityId/未选未知数字 id/无 line 拒绝；stored refs loft/sweep 合法回显与 stale revision/region/signature/缺草图/换 sketch/双 ref 拒绝） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/FeatureDialog.test.tsx` | **390/390 PASS**（本切片新增 17：off loft/sweep 零新 RPC + legacy 载荷逐字；enforce + 双 v1 loft/sweep 探针判定 legacy、载荷逐字且零 output 读取；双 v2 loft 精确有序 sectionRefs 且无 `sketchIds`；v2 pin 变化清空选择+提示+禁提交；v2 output unavailable 稳定错误；loft 混合代际 fail-closed；双 v2 sweep 精确 `profileRegionRefs`+`pathRefV2`；v2 侧缺 refs 禁提交；sweep 双 v1/v2 混合两方向；v2 路径无 line 提示；sweep/loft 编辑 stored refs 只读回显 + sweep stale fail-closed；enforce 写声明 `paramsVersion:2`+digest 覆盖实际载荷；shadow 显式 no-op） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/rpc-v2-write-gate.test.ts src/modules/part-studio/test/rpc-v2-target-refs.test.ts` | **131/131 PASS**（创建 allowlist 更新为 extrude/revolve/hole/loft/sweep；loft/sweep 未支持类型断言移除；新增 5 例：合法 v2 loft/sweep 计划 + digest、loft `sectionRefs`×`sketchIds` 同给 legacy-overlap、loft 1 项 ≥2 拒绝、sweep profile 2 项恰 1 拒绝） |
| `corepack pnpm@10 exec vitest run`（web 全量） | **243 files / 4396 tests PASS，0 failed**（本切片期间六轮全量全绿：4389/4389/4391/4396/4396/4396；末轮在最终编辑回显 fail-closed 收紧后重跑；运行期仍存在既有 jsdom `HTMLCanvasElement.getContext` 非失败 console 噪声 `SketchEntityPicker`，与本切片无关，退出码 0） |
| `corepack pnpm@10 exec tsc --noEmit` | PASS |
| `eslint`（本切片 7 个 TS/TSX 文件） | PASS |

并发说明：另一子代理可能重建 shared `dist`；本切片两轮全量未出现与其重合的
瞬时失败，未需要重跑。

## 6. 仍开放 / 诚实缺口

- **无真栈 UI / Playwright / e2e**：本切片只证明 jsdom 门控与载荷形状；
  `enforce` 构建须与 1.90 serving（`getSketchDesign`/`getSketchV2Output`
  可用）及私有 `SKETCH_V2_FEATURE_CONSUME=on` 配对。后端 off 时对话框稳定
  显示服务端失败，不崩、不回退。
- **私有 RPC v2 写安全类型清单（只读参考检查，2026-12-10）尚不含 loft/
  sweep**：Web 已把二者列入无拓扑引用的安全创建类型（`RPC_V2_SAFE_CREATE_
  FEATURE_TYPES`），`VITE_RPC_V2_WRITE_MODE=enforce` 时 Web 会携带
  `paramsVersion:2`+digest；若私有清单未同步扩展，后端将稳定拒收
  （`RPC_V2_WRITE_UNSUPPORTED_FEATURE`），零写。该配对需私有仓独立单裁，
  本切片不改私有。默认输出 UI off / 写门 off 均不受影响。
- **loft 单草图多 region 的端到端 UI**：共享契约允许同一草图多个 region 作为
  唯一来源的 ≥2 截面；本 UI 保留既有"≥2 个已填截面行"门禁，因此单草图放样
  未暴露（同一草图多 region 可与第二截面行组合使用）。不宣称该形态 UI 已开放。
- **无画布拾取**：loft 区域/sweep 轮廓/路径都只经对话框控件选择；视口点击
  v2 区域/line 未接线。
- **编辑模式仅只读回显**：loft/sweep 仍不在 `EDITABLE_EDIT_FEATURE_TYPES`；
  改序/换草图/换区域需删除重建。回显验证依赖对草图列表的 enforce 读取（loft
  无 legacy section id），草图很多时读取次数随列表线性增长。
- 未运行 dev server、未修改 shared/私有仓/RPC 契约/能力注册表/`docs/README.md`
  或其它总表；未做能力状态提升。
- 真栈证据只证明两截面 loft 与单矩形 sweep（私有 63/63）；Web 侧只证明载荷
  形状与门控，不宣称所有 operation/多段/孔截面/方向组合。
- **不宣称 C3/v2 完成、loft/sweep 全变体完成或 Onshape 1:1。** Gate 不变：
  **G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1 未启动**。

## 7. 变更文件（public，工作树）

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`
  （`sketchV2LoftSectionRefsFromViews`、`sketchV2SweepProfileRegionRefsFromView`、
  `sketchV2SweepPathRefFromView`、`sketchV2LoftSectionsFromStoredRefs`、
  `sketchV2SweepProfileRegionFromStoredRefs`、
  `sketchV2SweepPathEntityFromStoredRefs`、稳定码
  `loft-section-selection-invalid`/`sweep-profile-selection-invalid`/
  `sweep-path-selection-invalid`/`stored-refs-invalid`）
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-write-gate.ts`
  （`RPC_V2_SAFE_CREATE_FEATURE_TYPES` 增 loft/sweep；创建目标 refs 复验经
  shared `validateLoftSectionFieldsV2`/`validateSweepProfileRegionRefsV2`/
  `validateSweepPathRefFieldsV2`）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
  （loft 逐截面严格 probe + 行内区域多选 + 有序 sectionRefs；sweep v2 轮廓
  面域/路径 line 选择 + 混合代际载荷；pin 变化清空；编辑 stored refs 只读回显；
  预览/提交同计划；off/v1 分支逐字不变）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.css`
  （v2 截面区域容器/aria-pressed 选中态）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`
  （v2 loft/sweep 选择、pending、pin 变化、stored refs 文案）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-fixtures.ts`
  （第二 canonical 草图/任意 sketchId ready 夹具）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-ui.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/FeatureDialog.test.tsx`
- `luban-cad/apps/web/src/modules/part-studio/test/rpc-v2-write-gate.test.ts`
- `docs/architecture/C3-V2-LOFT-SWEEP-WEB-EVIDENCE-2026-12-10.md`（本文）

未修改：shared/RPC/DTO/parser、FeatureOp/loft/sweep 契约、私有仓、能力注册表、
C2/C13 工具/约束、C3 output、C4；未改 `docs/README.md` 或其它总表。

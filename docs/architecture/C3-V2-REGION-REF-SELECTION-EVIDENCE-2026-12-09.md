# C3 v2 RegionRef 选择证据（shared additive + 私有严格选择 + Web 多选，2026-12-09）

> 状态：**Default-off additive 切片；不是产品启用、不是 C3/v2 完成、不是 CCB 批准、
> 不是 1:1、不是 release。** 未 commit / push / publish / release。Gate 不变：
> **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
> W0 accepted=0。**
>
> 背景：C3 extrude/revolve 已默认 off 消费 v2 `SketchOutput` 的**全部** regions
> （`C3-V2-EXTRUDE-PROFILE-EVIDENCE-2026-12-09.md` /
> `C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`），Web FeatureDialog v2 已列出
> Region（`C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`）但提交只带
> `sketchId`（无 RegionRef 契约）。本切片补上 **v2 RegionRef 持久选择**：
> shared additive `regionRefs`、私有严格 ID-first 选择、Web 多选并提交；默认 off，
> legacy 语义逐字不变。

---

## 1. Shared 契约（1.90.0 未发布列车；CCB 需签收）

| 项 | 内容 |
|---|---|
| 新字段 | `ExtrudeParams.regionRefs?: readonly RegionRefV2[]`、`RevolveParams.regionRefs?: readonly RegionRefV2[]`、`BooleanParams.regionRefs?: readonly RegionRefV2[]`（草图驱动布尔复用同一 profile materializer，故同一契约/同一严格 parser）。 |
| 唯一 DTO | 复用 `RegionRefV2`（不新增第二 Region 引用 DTO）。为满足每 ref 的 design-head pin，`RegionRefV2` 增 additive 可选 `designHash?: string`（canonical `sha256:<64 lowercase hex>`；`identity-v2` 严格 parser 新写校验；无该键的既有 ref 保持合法）。 |
| 每 ref 必填 pin | `kind:"region"`、`refVersion:2`、fully-pinned `scope`、canonical `sketchId`/`regionId`、`signature`、`sketchRevision`（非负整数）、`designHash`、`paramsVersion:2`。`regionId` 命中唯一；`signature` 只做一致性（ID-first，无 area/index/nearest 回退）。 |
| 选择约束 | 非空；上限 `FEATURE_REGION_REFS_MAX_V2=256`；无稀疏数组；`regionId` 唯一；全部 ref 同一 `sketchId`/`scope`/`sketchRevision`/`designHash`。 |
| 互斥 | 与 legacy `regions`/`regionIndex` **互斥**（同给稳定拒收，无静默优先级）；`regionRefs` 需要非空 `sketchId`。 |
| 代际 | wire-shape 不判代际；仅 `paramsVersion=2` 草图行合法（legacy 行携带由后端稳定拒收，见 §3）。缺省（无 `regionRefs`）= 既有语义：v2 全部 stored regions、legacy `[0]`/下标逐字不变。 |
| 严格入口 | `v2-fields.ts`：`parseFeatureRegionRefsV2`、`validateExtrudeRegionRefsV2`、`validateRevolveRegionRefsV2`、`validateBooleanRegionRefsV2`；unknown-key → `rpc-v2/unknown-key`/`invalid-id`/`invalid-ref`；缺 pin → `rpc-v2/region-refs-pin-incomplete`；重复 → `region-refs-duplicate`；混合 → `region-refs-mixed`/`region-refs-scope-mismatch`；与 legacy 下标同给 → `region-refs-legacy-overlap`。 |
| 版本/冻结 | `LubanFeatureRpcInterface.interfaceVersion` 保持 **1.90.0**（同一未发布列车内 additive；不二次 bump）；不新增 RPC 方法。`contract-freeze.json`/`modeling-contract-freeze.json`/`rpc-validator-freeze.json`/`contract-bundle.json` 已重生成，`--mode ci` PASS。CCB 尚未签收；这不是冻结批准。 |

## 2. 私有严格选择（默认 off）

- gate 不变：`SKETCH_V2_FEATURE_CONSUME=off|on`（缺省/空=off，非法 fail-closed）；
  off 时 v2 输入稳定 `sketch/output-unavailable`，零写/零 body，无 legacy 回退。
- v2 行 + `regionRefs`：在**同一**严格 design head + 同一持久 1.0.5 output 上选择
  （`selectConsumedV2Regions`）：
  - 调 shared `parseFeatureRegionRefsV2`（wire 严格唯一权威）；
  - 每个 ref 必须等于消费头的 `sketchId`/`scope`/`sketchRevision`/`designHash`，
    `regionId` 在 stored output 恰存在一次，且 `signature` 与 stored region 一致；
  - 选中 kernel regions 按 **stored output 序**输出（显式 legacy 下标同序），不按载荷序；
  - 缺失/重复/未知 regionId/签名/版本/designHash/scope 不匹配 → 稳定
    `sketch/output-unavailable`（reason `region-ref-invalid`），零 EditTxn/求解/
    output 生成/body；无 area/index/nearest 回退。
- v2 行同时给 `regionRefs` 与 legacy 下标 → 稳定拒收（防守；schema 已互斥）。
- legacy 行携带 `regionRefs` → 稳定拒收（extrude/revolve/boolean 同口径），
  `regions`/`regionIndex` 语义逐字不变。
- 消费入口：extrude/boolean 共用 `resolveExtrudeSketchProfile`（FeatureEngine
  `evaluateSweepFeatureInto` 与 op 边界预检同一实现）；revolve 走
  `resolveRevolveSketchV2Inputs`/`resolveRevolveInputsV2Aware`（profile 选择与 v2
  line axis 同一严格消费）。op 边界 insert/update 预检在 txn 前验证；求值/冷重建
  失败转 status=1/事务放弃，零写。
- Registry zod 在 `extrude`/`revolve`/`booleanAdd`/`booleanSubtract` shape 内保留
  `regionRefs`（shared validator 在 superRefine 唯一裁决；内联 profile 布尔携带
  `regionRefs` 显式拒收，不静默 strip）；`RpcV2Fields` 的通用 v2 标量扫描识别
  `regionRefs` 子树但不把它归类为 RPC v2 identity write（消费仍只受
  `SKETCH_V2_FEATURE_CONSUME` 门控）。
- `SKETCH_V2_OUTPUT_RPC` 关闭时保持 read-RPC 语义：`regionRefs` 选择依赖持久
  output；不可用即稳定 `sketch/output-unavailable`。

## 3. Web（`VITE_SKETCH_V2_OUTPUT_UI=enforce` 门不变；缺省 off）

- FeatureDialog v2 output 视图新增 `scope`（直接来自 shared 严格解析的
  `output.scope`）；`sketchV2RegionRefsFromView` 生成**精确** `regionRefs`：
  `scope`/`sketchId`/`sketchRevision`/`designHash`/`signature`/`regionId`/
  `paramsVersion:2` 全部来自同一 output 视图，数组序=output 区域序。
- v2 默认**全选** stored regions（Onshape 全区域语义）；多选/取消走既有 chips
  与画布拾取；提交 extrude 与草图驱动布尔均携带 `regionRefs`（revolve 仍因轴
  数字 entityId 契约 fail-closed，见 §7）。
- 选择为空/越界 → 本地稳定拒绝（`web-sketch-v2-output/region-selection-invalid`，
  零 applyOp）。v2 design/output pins 重读变化（revision/designHash/
  outputRevision/sketchId）→ **清空旧选择** + 可见提示
  `part-studio-feature-dialog-v2-pins-changed`（显示前后 revision），不提交 stale。
- v1 路径逐字不变：`getSketch` + `regions` 下标载荷；off 构建零
  `getSketchDesign`/`getSketchV2Output`。

## 4. 测试（实际命令与计数）

| 项 | 结果 |
|---|---|
| shared `v2-fields.test.ts` + `LubanFeatureRpcInterface.test.ts`（定向） | **166/166 PASS** |
| shared 全量 | **61 files / 2152 tests PASS**（记录基线 2141） |
| web `FeatureDialog.test.tsx` | **365/365 PASS**（含 v2 ready 精确 payload、两个不相交区域默认全选/取消一个、pin 变化清空+提示、v1/off 回归） |
| web `sketch-v2-output-ui.test.ts` | **19/19 PASS**（含 regionRefs 全 pin/空/越界/pins 变化） |
| web 全量 | **242 files / 4303 tests PASS**（记录基线 4298） |
| 私有 `SketchV2FeatureConsumption.test.ts` | **23/23 PASS**（含：两不相交区域默认全选 vs 单 ref；wrong regionId/signature/revision/designHash/scope/缺 pin/重复/混合/off/legacy 混合零写；FeatureService 默认 all=10π vs 单 ref=5π；stale service 零写） |
| 私有 `SketchV2RevolveConsumption.test.ts` | **15/15 PASS**（含 revolve regionRefs 正例与 stale/mixed 零写） |
| 私有定向（registry/RPC gate/FeatureRpcImpl/consumption/revolve） | **151/151 PASS** |
| 私有全量 | **4617 passed + 1 expected fail + 24 skipped**（376 files passed / 1 skipped；记录基线 4608） |
| shared/web/private `tsc --noEmit`（含 shared test config） | PASS |
| ESLint（本切片文件） | web clean；shared 仅 2 个**既有** `Math.hypot` 禁用错误（未触碰行）；私有本切片无新增 error（既有 `FeatureTypeRegistry.test.ts` `good` shadow 为 pre-existing；另既有 warning） |
| freeze/`contract-bundle --mode ci` | PASS（source dirty warning） |
| `contract-bundle --mode release` | **FAIL（预期）**：`source.dirty`——未提交的契约变更；无 release 尝试 |

## 5. 隔离真栈（291xx C13 canary；跑完已停止）

测试仅使用隔离 compose（Hub 29110 / MS 29111 / WA 29112 / Azurite 29100），
MS 以**当前工作区源码 + `SKETCH_V2_SOLVER_MODE=worker`** 运行；fixture 为完整
1.0.5 图（def/phys + init BodySolid + 空 v2 草图），`SKETCH_V2_OUTPUT_MODE=enforce`、
`SKETCH_V2_FEATURE_CONSUME=on`。结果：**70 checks / 0 failures**。

关键 checks（真实 worker 求解 + ACIS 内核质量属性）：

- v2 两不相交圆（r=1 @ (2,2)/(8,8)）output：solved+eligible，**2 Regions**。
- 默认（无 `regionRefs`）extrude 5mm NEW：体积增量
  **31.414365795096444 ≈ 10π（31.4159265359）**，两条圆全部选中（体积和）。
- 显式 `regionRefs` 仅第二个 Region：体积增量
  **15.707182897548137 ≈ 5π（15.7079632679）**——只拉伸一个 Region。
- 特征行 2 → 4（default-all + one-ref 各一行）。
- stale `signature`：`sketch/output-unavailable`（regionRef signature 不匹配），
  特征行/体积不变（零写）。
- 未知 `regionId`：`sketch/output-unavailable`（regionId 不存在，无 area/index
  回退），体积不变。
- cold briefcase reopen：4 行仍在；以同一 `regionRefs` `updateParams` 重建，
  体积精确复现 **531.4143657950971**；随后经**原始矩形特征**的冷依赖重建
  （不携带 refs 的 update）仍复现同一体积——证明 persisted feature params 里的
  `regionRefs` 在冷重建中被严格消费（若丢失会变成 2×5π）。
- 证据 JSON 为临时产物（不提交）；栈在运行后已 `stop`（compose down -v）。

## 6. 变更文件（public）

- `luban-cad/packages/shared/src/modeling/identity-v2.ts`（`RegionRefV2.designHash` additive pin）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`（`parseFeatureRegionRefsV2` + extrude/revolve/boolean validators）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（三 params `regionRefs` + 1.90 头注）
- `luban-cad/packages/shared/src/index.ts`（包根导出）
- shared 契约测试 3 个文件
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`（`scope` view + regionRefs builder + pins）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`（v2 全选/多选/pin 变化/提交）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`（pin 变化提示）
- web 测试 3 个文件（fixtures/output-ui/FeatureDialog）
- `docs/architecture/{contract-freeze,modeling-contract-freeze,rpc-validator-freeze}.json`、
  `docs/contracts/contract-bundle.json`、本证据文档

私有仓（category-level；源码/路径/证据留在私有仓）：

- feature 消费模块（regionRefs 严格选择、scope/revision/designHash/signature pin、
  extrude/revolve/boolean 共用 materializer）；
- 注册表（三 schema shape/superRefine/表单、内联布尔显式拒收）；
- FeatureService/FeatureEngine/op 边界（insert/update 预检、求值/冷重建）；
- RPC v2 字段扫描（识别 `regionRefs` 子树但不改 v2 identity write 门控）；
- 私有 unit/service 套件与 test-only 真栈 harness 扩展（C3 extrude real-stack）。

## 7. 未做 / 风险

- **无 UI 视觉/live/Playwright 证据**；v2 对话框的区域多选沿用既有 chips/画布拾取
  交互，未做新的视觉基线。
- **v2 revolve Web 仍 fail-closed**：轴仍是数字 `entityId` 契约（`axisRefV2` 无
  Web 输入）；本切片只让私有 revolve 消费 `regionRefs`（Shared/私有/test 覆盖），
  Web 不提交 v2 revolve。
- **v2 edit 仍 fail-closed**（updateParams 会重写面域语义）；本切片不开启。
- `RegionRefV2.designHash` 是同一未发布 1.90.0 列车内的 additive 字段；CCB 需在
  签收 1.90.0 扩大 scope 时一并确认；当前不是冻结批准。
- `SKETCH_V2_OUTPUT_RPC`/`SKETCH_V2_FEATURE_CONSUME`/`VITE_SKETCH_V2_OUTPUT_UI`
  默认仍 off；enforce 构建须与 1.90 serving 配对。
- 真栈仅证明 extrude blind NEW 的默认全选 vs 单 RegionRef；draft/THIN/
  secondDirection/upTo*/boolean/revolve 的 regionRefs 组合复用同一选择函数，未逐
  一变体真栈。
- 隔离 fixture 在本环境用完整图生成器重建（含 init BodySolid）；未改产品代码，也
  未改 C13 工具/约束/glyph/dimension/C4 文件。
- 无能力账本状态提升、无产品启用、无 CCB 签收、无 release；Gate 不变。
- **不宣称 C3/v2 完成、Region 选择全变体完成或 Onshape 1:1。**

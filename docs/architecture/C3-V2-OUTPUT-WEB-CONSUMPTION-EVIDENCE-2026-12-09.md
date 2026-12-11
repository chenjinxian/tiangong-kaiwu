# C3-W15 Web 侧 v2 SketchOutput 消费证据（FeatureDialog/HoleDialog，2026-12-09）

> 状态：**Default-off additive Web consumer；不是产品启用、不是 C3/C13 完成、
> 不是 1:1、不是 CCB 批准。** `VITE_SKETCH_V2_OUTPUT_UI` 缺省/非法 = `off`，
> 默认产品构建行为不变。未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 背景：C3 只读 RPC `getSketchV2Output`（evidence
> `C3-V2-OUTPUT-READ-RPC-EVIDENCE-2026-12-09.md`）已实现但 backend
> `SKETCH_V2_OUTPUT_RPC` 默认 off。本切片只做 **Web 侧消费接线**（SINGLE-
> ARCHITECTURE-CUTOVER-MAP W-15）：enforce 构建下 FeatureDialog 对 v2 草图使用
> persisted `SketchOutput` 的区域/边界；v1 路径逐字不变；不启用能力。

---

## 1. Build-time 环境门

新增 `VITE_SKETCH_V2_OUTPUT_UI=off|enforce`（`internal/sketch-v2-output-ui.ts`）：

| 输入 | 生效 | 诊断 |
|---|---|---|
| 缺省/空串 | `off` | 无 |
| `off` / `enforce`（trim、大小写不敏感） | 对应模式 | 无 |
| 其它非空值 | **fail-closed `off`** | `web-sketch-v2-output/invalid-mode @ VITE_SKETCH_V2_OUTPUT_UI` |

- 非法 env 的稳定诊断在 FeatureDialog（仅草图通道）以
  `part-studio-feature-dialog-v2-output-mode-error` 呈现；HoleDialog 以
  `hole-v2-output-mode-error` 呈现。
- **off（产品缺省）**：FeatureDialog/HoleDialog **零**
  `getSketchDesign`/`getSketchV2Output`；既有 `getSketch` 路径逐字不变。
- 本切片未改 web 构建脚本/默认 env；`enforce` 只用于显式构建/测试。

## 2. FeatureDialog 分派（v1/v2）

选中草图后（`sketchChannel`，读操作不涉写租约）：

### 2.1 off

- 只调 `getSketch(connectionKey, sketchId, ...partStudioId)`；区域/实体/平面
  读取、`readSketchIdentity` 校验、`regions` 选择与提交载荷全部保持既有行为。

### 2.2 enforce

1. 先调 `getSketchDesign`，用 shared `parseSketchDesignReadResultV2` 严格解析
   （`classifySketchV2DesignRead`）：
   - `v2` → 进入 v2 路径；
   - `sketch/not-v2` / `sketch/migration-required` → legacy v1 行，只走既有
     `getSketch` 路径（design probe 只提供 v2 判定，不提供区域/坐标）；
   - 其它 unavailable / invalid → **fail-closed**，不调 `getSketch`。
2. v2 路径调 `getSketchV2Output`，用 shared
   `parseSketchV2OutputReadResultV1` 严格解析（unknown key/canonical ID/
   Region/loop 形状/outputRevision/pins 全部 fail-closed）。
3. 接收端 pin 交叉校验：design head（`sketchId/sketchRevision/designHash`）必须
   与 output envelope 一致，否则 `web-sketch-v2-output/pin-mismatch`。
4. **不打 legacy `getSketch`**；v2 output 不可用时不以 v1 坐标兜底。
5. 读取代际（`regionsEpochRef`）覆盖 design/output 两段异步：切换草图后迟到
   响应（design 或 output）一律丢弃（单测覆盖）。

### 2.3 错误语义（稳定码；UI 本地化）

| 场景 | 稳定码 | 行为 |
|---|---|---|
| 非法 env | `web-sketch-v2-output/invalid-mode` | off + 可见诊断 |
| `getSketchDesign` 传输失败 | `web-sketch-v2-output/design-read-failed` | 无区域、禁提交、不回退 |
| design 结构非法 | `web-sketch-v2-output/design-invalid` | 同上 |
| design 其它 unavailable | `web-sketch-v2-output/design-unavailable` | 同上 |
| `getSketchV2Output` 传输失败 | `web-sketch-v2-output/output-read-failed` | 同上 |
| output 结构非法 | shared `rpc-v2/*`（如 `rpc-v2/unknown-key`） | 同上 |
| output unavailable | `web-sketch-v2-output/output-unavailable` + stable `reason`（`rpc-disabled`/`missing`/`under-constrained`/`stale-revision`/…） | 同上；**无部分输出** |
| design/output pins 不一致 | `web-sketch-v2-output/pin-mismatch` | 同上 |
| 边界无法从 output 采样 | `web-sketch-v2-output/boundary-unavailable` | 区域身份保留；该区域 `boundaryAvailable=false`，不伪造边界 |
| design 平面帧非法 | `web-sketch-v2-output/invalid-plane` | 预览关闭（不退回 XY）；区域身份仍保留 |

FeatureDialog 现有 `regionsError` alert 增加
`data-v2-code`/`data-v2-path`/`data-v2-reason`，便于稳定断言；错误文案已
zh-CN/en 本地化。

## 3. Output → 区域列表/边界（只来自 output）

`buildSketchV2OutputView`（纯函数）：

- **区域列表**：`output.regions` 的 `regionId/signature/loops(role/area/token count)/area`；
  数组序 = shared output 的 signature 顺序（不是面积排名）；现有 chips 的
  `data-region-id`/`data-region-sketch-revision` 来自这里的 v2 身份投影。
- **边界采样**：按 `Region.loops[].edgeTokens`（`edgeId` + `entityId` + `direction`）
  在 `output.curves` 中定位 curve，在 `output.vertices` 中取端点位置，对
  `output.entities[].geometry` 做确定性采样（line/circle/arc/ellipse/
  ellipticalArc/bezier/fitSpline/regularPolygon/rectangle/polyline/conic）；
  multi-curve 实体（rectangle/polyline/polygon）按 curve 端点裁剪子段。
  所有坐标来自 output solved 参数，**不读 legacy `SketchDto` 坐标/sketchV2
  region 下标反推**。
- **预览复用**：采样环适配为既有 `SketchRegionDto`（`outerBoundary/
  holeBoundaries` + `regionId/signature/sketchRevision/paramsVersion:2`），
  继续由既有 `FeatureProfilePicker`/`buildExtrudePreview`/
  `sketchRegionFillsToWorld` 消费。适配用合成数字 id 仅存在于显示层（区域
  拾取/侧壁对应），**绝不进入 params/写载荷**。
- **平面**：只来自同一 v2 design read 的 `definition.plane.resolvedFrame`
  （严格有限/非零/正交/右手系）；非法 → 预览关闭，不退回 XY。
- **不伪造**：缺 curve/不支持 kind/采样 <3 点 → 该区域不产边界（身份仍在），
  稳定 issue；不画假边界、不丢孔、不按面积下标改指。

## 4. 提交参数与契约缺口（未改 FeatureOp/RPC）

- v1：提交载荷逐字不变（extrude/boolean `regions: number[]`；revolve 轴等）。
- v2 ready（new）：
  - FeatureDialog 可提交 **`sketchId`**（区域列表/选择仅 UI/预览）；
  - **不写 legacy `regions` 下标**（v2 只有 canonical `RegionId`，legacy 下标
    语义未定义）；不新增/不伪造 `regionId` params 字段；
  - 对话框显示稳定提示
    `part-studio-feature-dialog-v2-region-contract-gap`：区域选择仅预览、提交
    暂只带 `sketchId`；
  - extrude 实际载荷示例：`{ profile: [], distance, sketchId, operation }`
    （无 `regions` 键）；boolean 同理。
- v2 revolve：`axis.sketchEntityId` 仍是数字 entityId 契约 → fail-closed
  （提示 `...-v2-revolve-hint` + 禁提交），不把 canonical entityId 铸成数字。
- v2 edit（updateParams 会重写面域语义）→ fail-closed（提示
  `...-v2-edit-sketch-hint` + 禁提交），避免静默丢面域。
- HoleDialog：`HoleParams.pointIds/vertexRefs` 仍是数字 id；v2 只有 canonical
  EntityId/VertexId → **明确 fail-closed**（不再调 `getSketch`、无孔位候选、
  禁提交），稳定提示 `hole-points-error` + `web-sketch-v2-output/hole-unsupported`。

**契约缺口（后续切片，需 ADR/CCB）**：

1. FeatureOp 的 v2 RegionRef（`ExtrudeParams`/`RevolveParams`/`BooleanParams`
   等需要 `RegionId`/signature + 草图 revision/designHash pin 的字段）；
2. Revolve axis / extrude upToVertex 等数字草图实体引用在 v2 下的持久身份形状；
3. Hole 孔位（point/vertex）在 v2 下的持久身份形状；
4. v2 面域选择写回既有特征 params 的迁移/回显语义。

本切片不自行定义上述字段，也不改变现有载荷形状。

## 5. 测试（实际命令与计数）

工作目录 `luban-cad/apps/web`：

| 命令/范围 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-output-ui.test.ts` | **16/16 PASS**（env 三态/非法、shared 严格解析、design 分派、矩形边界采样、缺 curve 不伪造、pin mismatch、plane 严格校验、`rpc-disabled` reason） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/FeatureDialog.test.tsx` | **363/363 PASS**（含新增 9 例：off 零新 RPC、enforce v1 仅 getSketch、v2 ready 仅 output+提交 sketchId、unavailable 稳定错误/无回退、结构非法、切换草图竞态、非法 env、v2 revolve/edit fail-closed） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/HoleDialog.test.tsx` | **55/55 PASS**（含新增 5 例：off、enforce v1、v2 fail-closed、design unavailable、非法 env） |
| 相邻套件：`sketch-v2-readsurface`、`sketch-v2-display`、`feature-preview`、`useSketchSystem.sketch-v2`、`useSketchSystem.sketch-v2-editor`、`SketchV2DesignReadout` | **6 files / 77 tests PASS** |
| `corepack pnpm@10 exec tsc --noEmit` | PASS |
| `eslint`（本切片 7 个 TS/TSX 文件） | PASS |
| `corepack pnpm@10 exec vitest run`（web 全量） | **230 files / 4087 tests PASS，0 failed**（基线 229 files / 4057 tests；本切片 +1 file / +30 tests）。运行期存在既有 jsdom `HTMLCanvasElement.getContext` 非失败 console 噪声（`SketchEntityPicker`，与本切片无关），退出码 0。 |

未运行：dev server、Playwright/e2e、隔离真栈（按切片边界）。

## 6. 未完成 / 风险

- **未做真栈/Playwright 证据**；backend `SKETCH_V2_OUTPUT_RPC=off` 时 enforce
  构建会得到 `rpc-disabled` → 对话框 fail-closed（不崩、不回退），产品缺省
  off 不受影响。enforce 构建须与 1.90 serving（`getSketchDesign` +
  `getSketchV2Output` 可用）配对。
- enforce 下 v1 草图多一次 `getSketchDesign` 探针（只取 v2/legacy 判定；数据源
  仍只有 `getSketch`）。这是“不以 legacy paramsVersion 猜 v2”的代价；默认
  off 构建无此探针。
- v2 预览实体适配目前只把 line/circle 映射为既有预览实体；其它 kind 的侧壁
  预览缺省，但区域填充/拾取边界来自 output 采样（不伪造）。
- v2 面域→FeatureOp 的 RegionRef 参数契约、revolve axis、hole 孔位仍缺；
  本切片只保证 `sketchId` 输入，不宣称特征面域语义已闭环。
- 未做性能/大 loop 测试；未做跨仓 artifact 冒烟。
- 未改 shared/RPC/契约/私有后端；未翻转 capability；未改
  `docs/README.md`/V2 执行计划；未 claim C3/C13 完成或 1:1；Gate 不变。

## 7. 变更文件（public）

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`（新增）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/HoleDialog.tsx`
- `luban-cad/apps/web/src/common/i18n/locales/zh-CN/part-studio.json`
- `luban-cad/apps/web/src/common/i18n/locales/en/part-studio.json`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-fixtures.ts`（新增）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-ui.test.ts`（新增）
- `luban-cad/apps/web/src/modules/part-studio/test/FeatureDialog.test.tsx`
- `luban-cad/apps/web/src/modules/part-studio/test/HoleDialog.test.tsx`
- `docs/architecture/C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`（本文）

未修改：shared/RPC/DTO/parser、FeatureOp/extrude/hole 契约、私有仓、
C2 工具/约束/glyph/dimension/C4 UI、capability 注册表。

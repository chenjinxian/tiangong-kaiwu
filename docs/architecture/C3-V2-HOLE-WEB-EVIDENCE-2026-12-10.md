# C3 v2 Hole Web 端默认 off 接线证据（HoleDialog × positionRefsV2，2026-12-10）

> 状态：**Default-off additive Web consumer；不是产品启用、不是 C3/v2 完成、
> 不是 1:1、不是 CCB 批准。** `VITE_SKETCH_V2_OUTPUT_UI` 缺省/非法 = `off`，
> 默认产品构建行为不变。未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 背景：shared 1.90.0 未发布列车已含 `HoleParams.positionRefsV2` /
> `HolePositionRefV2` 与严格 parser（证据
> `C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md`；私有 resolver/真栈
> **45/45** 已完成），但 Web `HoleDialog` 在 v2 草图下仍 fail-closed
> （`C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md` §4）。本切片把
> HoleDialog 接到既有契约：output UI enforce 且草图 v2 时，孔位候选只来自
> `getSketchV2Output`，提交 `positionRefsV2`；v1 路径逐字不变。仍默认 off、
> 未启用能力。

---

## 1. 范围与门控

- 复用既有 **唯一** 门控 `VITE_SKETCH_V2_OUTPUT_UI=off|enforce`
  （`internal/sketch-v2-output-ui.ts`；缺省/非法=off 不新增第二套开关）；
- `off`（产品缺省）：**零** `getSketchDesign`/`getSketchV2Output`；
  HoleDialog 只走既有 `getSketch` v1 候选/载荷（`pointIds`/`vertexRefs`）——
  默认 off 行为逐字不变；
- `enforce`：先 `getSketchDesign` 严格判定（与 C3-W15 extrude/revolve 同一
  读面）；legacy 行仍只走 `getSketch`；v2 行才进入本切片新路径；
- 后端支持仍由私有 `SKETCH_V2_FEATURE_CONSUME=on` 决定。Web 没有第二套能力
  探针；后端 default-off 时提交稳定失败（`sketch/output-unavailable`），
  对话框就地显示服务端错误、零写、无 legacy 回退；
- 未改 shared/私有代码；未跑 shared 构建；未跑 dev server/e2e/真栈 UI。

## 2. v2 路径（output 是唯一孔位来源）

选中草图后（enforce ∧ design=v2）：

1. `getSketchV2Output` → shared `parseSketchV2OutputRead`（严格 envelope/
   output/Region 形状/pins；unknown key/canonical ID 全部 fail-closed）；
2. 防御性（非权威）consumable 检查：即便响应自称 ready，也要求
   `validity.solveStatus === "solved"` ∧ `validity.outputEligible === true`；
   under-constrained / ineligible → fail-closed（不影响 Legacy 路径/后端权威）；
3. `buildSketchV2OutputView` 交叉校验 design head 与 output envelope
   （`sketchId`/`sketchRevision`/`designHash`）→ `pin-mismatch` fail-closed；
4. **孔位候选只来自同一 output 视图**（新增 `view.holePositions`）：
   - `kind:"point"`：output `entities` 中 `kind:"point"` 实体的 solved
     `geometry.position`（每个 point 一条）；
   - `kind:"vertex"`：其它实体拥有的 output `vertices`（圆心/线端点等），
     带 canonical `vertexId` + output 结构 `role`；point 实体自己的 vertex
     不重复列为 vertex 候选（它与 `kind:"point"` 是同一位置实体）；
   - 非有限 solved 坐标不产候选（不伪造）；身份只用 canonical
     `lbid_` `entityId`/`vertexId`，**绝不**用 legacy 数字 `pointIds`/
     `vertexRefs` 或几何下标合成；
5. **不调 legacy `getSketch`**；output 不可用/结构非法/身份矛盾时不以 v1
   坐标兜底。

候选标签显示可读类型/角色 + canonical 身份：point 为
`点 N（<entityId>）`；vertex 为 `<实体类型> <entityId> <角色>（<vertexId>）`
（zh-CN/en 本地化）；列表行同时带 `data-v2-kind`/`data-v2-entity-id`/
`data-v2-vertex-id` 便于稳定断言（只用于显示/测试定位，不参与身份寻址）。

## 3. 提交载荷（与 legacy 互斥）

v2 行载荷 = 既有 v1 孔参数逐字复用 + 稳定孔位引用：

```text
{
  sketchId,                         // 既有草图寻址键（非 canonical）
  positionRefsV2: [
    { kind:"point",  sketchId:<canonical>, entityId:<canonical> },
    { kind:"vertex", sketchId:<canonical>, entityId:<owner canonical>,
      vertexId:<canonical>, role:<output 结构角色> }
  ],
  holeStyle?, counterboreDiameterMm?/Depth?, countersinkDiameterMm?/AngleDeg?,
  diameterMm, diameterExpression?, endBound, depthMm?, depthExpression?,
  tipAngleDeg, direction?
}
```

- `positionRefsV2[].sketchId` 取同一 output envelope 的 canonical sketchId；
  `HoleParams.sketchId` 保持既有草图寻址语义（分层与 v2 revolve 的
  `axisRefV2.sketchId` 同口径）；
- **不写** legacy `pointIds`/`vertexRefs`（v2 行仅新 refs）；v1 行也绝不
  携带 `positionRefsV2`——两者键级互斥，绝不混发；
- 孔样式/深度/端条件/表达式/钻尖/反向/merge 等语义与 v1 完全同一实现，
  本切片不新增几何语义；
- 客户端防御（非权威）：`sketchV2HolePositionRefsFromView` 要求非空、
  ≤`FEATURE_HOLE_POSITION_REFS_MAX_V2`（256）、选择键命中当前 output 候选，
  并调用 shared `parseHolePositionRefsV2` 做唯一形状权威（unknown key/
  canonical ID/重复位置身份/混合 sketchId 全部拒收）；本地稳定拒绝码
  `web-sketch-v2-output/hole-position-selection-invalid`，零 `applyOp`。
  权威仍是 shared validator + 后端零写。

## 4. 失败语义（稳定码/零提交/无回退）

| 场景 | 稳定诊断 | 行为 |
|---|---|---|
| `getSketchDesign` 传输失败 | `web-sketch-v2-output/design-read-failed` | 无候选、禁提交、不回退 |
| design 结构非法/其它不可用 | `web-sketch-v2-output/design-invalid` / `design-unavailable` | 同上 |
| `getSketchV2Output` 传输失败 | `web-sketch-v2-output/output-read-failed` | 同上 |
| output 结构非法 | shared `rpc-v2/*`（如 `rpc-v2/unknown-key`） | 同上 |
| output unavailable（缺/歧义/stale/not-solved/under-constrained/…） | `web-sketch-v2-output/output-unavailable` + stable `reason`（含 `data-v2-reason`） | 同上；**无部分输出** |
| ready 但 non-solved/ineligible（防御） | `web-sketch-v2-output/output-unavailable`（`under-constrained`/`output-ineligible`） | 同上 |
| design/output pins 不一致 | `web-sketch-v2-output/pin-mismatch` | 同上 |
| 空选择/未知候选/超 256/非法身份 | `web-sketch-v2-output/hole-position-selection-invalid` | ✓ 禁用；confirm 防御兜底零 `applyOp` |
| 提交时后端 off/stale/身份非法 | 服务端稳定码（如 `sketch/output-unavailable`、`hole/position-invalid`） | 就地 Alert，对话框不关闭，零写 |

所有本地失败：候选清空、选择清空、✓ 禁用；无 legacy 坐标/数字 id 回退。

## 5. 编辑模式与 pins

- **合法 stored `positionRefsV2`**：shared `validateHolePositionRefsV2` 严格
  回显（unknown key/kind/数字 id/与 legacy refs 混用 → 结构化 issue）；
  在**当前** output 上按身份重解析（point=`entityId`；vertex=`vertexId` +
  owner `entityId` + 可选 `role`），合法则预选，并重发同一 `positionRefsV2`
  （角色取自当前 output）；结构引用没有 revision/designHash 逐 ref pin
  （与 legacy `pointIds` 同语义，见私有证据 §6）——草图改参后 output
  重新生成即跟随新 solved 位置；
- **非法/陈旧结构引用**：stored ref 不在当前 output / owner 或 role 矛盾 /
  sketchId 不一致 / 与 legacy refs 同给 → fail-closed（精确 code/path，
  零提交），**不提供非法编辑**，不静默丢弃，不改写为数字 id；
- **v2 草图行上的 legacy `pointIds`/`vertexRefs`**（无 `positionRefsV2`）→
  fail-closed（数字 id 对 v2 无稳定含义），不回退；
- `output pins`（`sketchId`/`sketchRevision`/`designHash`/`outputRevision`；
  复用 `sketchV2SelectionPins`/`sketchV2SelectionPinsChanged`）重读变化 →
  **清空已选孔位** + 可见提示 `hole-v2-pins-changed`（含前后 revision/
  designHash data 属性），要求重选，绝不提交 stale refs；
- feature 行级 v2 写声明仍由既有 `evaluateRpcV2EditGate`/
  `evaluateRpcV2CreateGate` 裁决：`VITE_RPC_V2_WRITE_MODE=enforce` +
  完整行身份时 `updateParams`/`insertFeature` 携带 `paramsVersion:2` +
  对新载荷重算的 canonical digest；默认写模式 off 时沿用既有行级门
  （v2 特征行编辑仍禁写；v1 特征行编辑可携带 `positionRefsV2` 走本切片）。
  本切片不新增第二个写门。

## 6. 测试（实际命令与计数）

工作目录 `luban-cad/apps/web`：

| 命令/范围 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-output-ui.test.ts` | **27/27 PASS**（记录基线 23；新增 4 例：孔位候选只来自 output/point 顶点不重复、point+vertex 精确 payload 与 output 序、空/未知/legacy 数字键/257 上限拒绝、stored refs 回显与 stale/owner/role/sketchId 矛盾 fail-closed） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/HoleDialog.test.tsx` | **66/66 PASS**（记录基线 55；替换原「v2 fail-closed」1 例并净 +11：off 逐字回归、enforce v1 不读 output、v2 候选只来自 output、point/vertex 混合精确 `positionRefsV2` 且无 legacy 键、output unavailable（stale-revision）精确 code/path/reason、ready-but-under-constrained 防御、pin-mismatch、pins 重读变化清空+提示+零提交、edit 合法 stored refs 回显重发、edit stale ref fail-closed、edit legacy pointIds fail-closed、edit 新旧 refs 同给 shared 互斥码、创建/编辑声明门携带 `paramsVersion:2`+digest） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/FeatureDialog.test.tsx`（相邻回归） | **373/373 PASS** |
| `corepack pnpm@10 exec vitest run`（web 全量） | **242 files / 4330 tests PASS，0 failed**（记录基线 242 files / 4315 tests；本切片 +15 tests）。运行期存在既有 jsdom `HTMLCanvasElement.getContext` 非失败 console 噪声（`SketchEntityPicker`，与本切片无关），退出码 0。 |
| `corepack pnpm@10 exec tsc --noEmit` | PASS |
| `eslint`（本切片 5 个 TS/TSX 文件） | PASS |

未运行：dev server、Playwright/e2e、隔离真栈（按切片边界）。**本证据为 jsdom
单测，不是真栈 UI 证据，也不是产品可用性证据。**

## 7. 未完成 / 风险

- **无真栈 UI/Playwright 证据**：本切片只证明 Web 读面/载荷形状/门控；
  enforce 构建须与 1.90 serving（`getSketchDesign`/`getSketchV2Output` 可用）
  且私有 `SKETCH_V2_FEATURE_CONSUME=on` 配对；backend off 时对话框稳定显示
  服务端失败，不崩、不回退。
- **v2 特征行编辑仍受既有 R2 写门**：默认 `VITE_RPC_V2_WRITE_MODE=off` 下，
  树行声明 `paramsVersion:2` 的孔编辑保持既有禁写；本切片不改变该门。可用
  编辑路径是 v1 特征行 + v2 草图（载荷携带 `positionRefsV2`）或写模式
  enforce + 完整行身份。若后续要默认开启 v2 行编辑，需另立切片/决策。
- 未做 v2 孔位的画布拾取（孔位仅经对话框列表多选）；无视觉基线。
- 真栈只证明过后端 blind plate + 3 孔 throughAll + φ2.5 update + cold reopen
  （私有 45/45）；counterbore/countersink/钻尖/upToNext/blind/多目标 REMOVE
  复用同一位置/平面路径，未逐一真栈；Web 侧不宣称所有孔变体组合。
- `positionRefsV2` 不含逐 ref revision/designHash pin（设计如此）；依赖当前
  design head/output 严格解析与 stale fail-closed，见私有证据 §6。
- 未改 shared/RPC/契约、私有后端、能力注册表、C2/C13 工具/约束/尺寸、
  C3 output、C4；未改 `docs/README.md`、V2 执行计划或冻结/总表文件。
- **不宣称 C3/v2 完成、Hole 全变体完成或 Onshape 1:1。** Gate 不变：
  **G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1 未启动**。

## 8. 变更文件（public）

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`
  （`SketchV2HolePositionView` + `view.holePositions` 候选；
  `sketchV2HolePositionRefsFromView`；`sketchV2HoleSelectedKeysFromStoredRefs`；
  `hole-position-selection-invalid`；移除已废弃的 `hole-unsupported` 码）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/HoleDialog.tsx`
  （enforce+v2 分派/严格 output 读取/候选标签/`positionRefsV2` 载荷/pins
  清空/编辑回显/切换草图防御；v1 分支不变）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`
  （v2 孔位身份/角色标签、pins 变化提示；更新已过时的 v2-unavailable 文案）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-fixtures.ts`
  （hole output fixture：2 point + 圆心/线端点 vertex，point 顶点不重复；
  pins/under-constrained 变体）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-ui.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/HoleDialog.test.tsx`
- `docs/architecture/C3-V2-HOLE-WEB-EVIDENCE-2026-12-10.md`（本文）

未修改：shared/RPC/DTO/parser、FeatureOp/hole 契约、私有仓、capability
注册表、docs/README 及其他架构总表/冻结文件。

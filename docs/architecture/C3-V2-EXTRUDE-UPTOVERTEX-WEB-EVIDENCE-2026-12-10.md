# C3 v2 Extrude upToVertex Web 端默认 off 接线证据（FeatureDialog × endVertexRefV2，2026-12-10）

> 状态：**Default-off additive Web consumer；不是产品启用、不是 C3/v2 完成、
> 不是 Onshape 1:1、不是 CCB 批准。** `VITE_SKETCH_V2_OUTPUT_UI` 缺省/非法
> = `off`，默认产品构建行为不变。未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 背景：shared 1.90.0 未发布列车已含 `ExtrudeParams.endVertexRefV2` /
> `ExtrudeVertexRefV2` 与严格 parser（证据
> `C3-V2-EXTRUDE-UPTOVERTEX-EVIDENCE-2026-12-10.md`；私有严格消费 + 隔离真栈
> **65/65** 已完成），但 Web `FeatureDialog` 的 extrude `upToVertex` 仍只发
> legacy 数字 `endVertexRef`（v2 目标草图行无法寻址）。本切片把 upToVertex
> 目标拾取接到既有契约：output UI enforce 且**目标草图行是 v2** 时，目标候选只
> 来自 `getSketchV2Output`，提交恰一 `endVertexRefV2`；v1 目标行逐字不变。
> 仍默认 off、未启用能力。

---

## 1. 范围与门控

- 复用既有 **唯一** 门控 `VITE_SKETCH_V2_OUTPUT_UI=off|enforce`
  （`internal/sketch-v2-output-ui.ts`；缺省/非法=off），**不新增第二套开关**。
- `off`（产品缺省）：upToVertex 候选 effect 与 legacy 路径逐字不变——零
  `getSketchDesign`/`getSketchV2Output`，候选仍来自 `getSketch` 数字实体
  （point/线端点/弧端点/圆心），载荷仍为 legacy `endVertexRef`。
- `enforce`：upToVertex 生效时按草图逐张 `getSketchDesign` 严格判代际：
  - v1 行仍只走既有 `getSketch`（**enforce v1 不读 output**；若 `getSketch`
    反向报告 v2 身份 → 整次候选 fail-closed，不按 legacy 坐标伪造目标）；
  - v2 行只读 `getSketchV2Output`（shared `parseSketchV2OutputReadResultV1`
    严格 envelope/output/Region/pins），**绝不调该草图 `getSketch`**。
- 后端支持仍由私有 `SKETCH_V2_FEATURE_CONSUME=on` 决定。Web 没有第二套能力
  探针；后端 default-off 时提交稳定失败（如 `sketch/output-unavailable`），
  对话框就地显示服务端错误、零写、无 legacy 回退。
- 未改 shared/私有代码；未跑 shared 构建；未跑 dev server/e2e/真栈 UI。

## 2. v2 路径（output 是唯一目标来源）

选中草图与 `endBound="upToVertex"` 后（enforce ∧ 目标草图行 v2）：

1. `getSketchV2Output` → shared 严格解析；ready 后防御性（非权威）要求
   `validity.solveStatus === "solved"` ∧ `validity.outputEligible === true`；
   under-constrained / ineligible → fail-closed；
2. `buildSketchV2OutputView` 交叉校验 design head 与 output envelope
   （`sketchId`/`sketchRevision`/`designHash`）→ `pin-mismatch` fail-closed；
3. **目标候选只来自同一 output 视图**（复用 `view.holePositions`——与 hole
   `positionRefsV2` 同一候选来源/身份规则）：
   - `kind:"point"`：output `entities` 中 point 实体的 solved
     `geometry.position`；
   - `kind:"vertex"`：其它实体拥有的 output `vertices`（线端点/圆心等），
     带 canonical `vertexId` + output 结构 `role`；point 实体自己的 vertex
     不重复列为 vertex 候选；
   - 非有限 solved 坐标不产候选；身份只用 canonical `lbid_`
     `entityId`/`vertexId`，**绝不**用 legacy 数字 `entityId`/几何下标合成；
   - 每次选择恰一目标（单选下拉；v2 ref 是单一对象，不是数组）。
4. 候选标签显示草图名 + 可读实体/角色 + canonical 身份
   （point 为 `点 N（<entityId>）`；vertex 为 `<实体> <entityId> <角色>（<vertexId>）`，
   zh-CN/en 本地化）；`<option>` 同时带 `data-v2-kind`/`data-v2-entity-id`/
   `data-v2-vertex-id` 便于稳定断言（只用于显示/测试定位，不参与身份寻址）。

## 3. 提交载荷（与 legacy 互斥）

v2 目标行载荷 = 既有 extrude 参数逐字复用 + 恰一稳定目标引用：

```text
{
  profile: [], distance, sketchId,            // 既有草图寻址/深度语义不变
  regions | regionRefs,                       // 按 profile 草图代际既有路径
  operation/symmetric/draft/…/endBound: "upToVertex",
  endVertexRefV2:                             // 恰一对象，绝不与 endVertexRef 混发
    { kind:"point",  sketchId:<canonical>, entityId:<canonical> } |
    { kind:"vertex", sketchId:<canonical>, entityId:<owner canonical>,
      vertexId:<canonical>, role:<output 结构角色> }
}
```

- `endVertexRefV2.sketchId` 取目标草图**同一 output envelope** 的 canonical
  `lbid_`；`ExtrudeParams.sketchId` 仍是 profile 草图既有定位句柄（分层与 hole
  `positionRefsV2[].sketchId` / revolve `axisRefV2.sketchId` 同口径）；
- **不写** legacy `endVertexRef`（v2 目标行只新 ref）；v1 目标行也绝不携带
  `endVertexRefV2`——两者键级互斥，绝不混发；v2 选项在场时不再回落落库
  legacy ref（选择器是唯一目标真源）；
- 深度/第二方向/拔模/薄壁/表达式/合并等语义与 v1 完全同一实现，本切片不新增
  几何语义；目标草图可以是另一张草图（私有 §2 同口径）；
- 客户端防御（非权威）：选择键必须命中当前 output 候选，且经 shared
  `parseExtrudeEndVertexRefV2` 做唯一形状权威（unknown key/数字 id/vertex 行缺
  `vertexId`/point 行携带 `vertexId`/`role` 全部拒收）；本地稳定拒绝码
  `web-sketch-v2-output/end-vertex-selection-invalid`，零 `applyOp`。权威仍是
  shared validator + 后端零写。

## 4. 失败语义（稳定码/零提交/无回退）

| 场景 | 稳定诊断 | 行为 |
|---|---|---|
| `getSketchDesign` 传输失败 | `web-sketch-v2-output/design-read-failed` @ `sketchDesign:<id>` | 无候选、清空目标、禁提交、不回退 |
| design 结构非法/不可用 | `web-sketch-v2-output/design-invalid` / `design-unavailable` | 同上 |
| enforce 下 design=legacy 但 `getSketch` 报 v2 | `web-sketch-v2-output/design-invalid` @ `sketch:<id>` | 同上（不按 legacy 坐标伪造） |
| `getSketchV2Output` 传输失败 | `web-sketch-v2-output/output-read-failed` @ `sketchV2Output:<id>` | 同上 |
| output 结构非法 | shared `rpc-v2/*`（如 `rpc-v2/unknown-key`） | 同上 |
| output unavailable（missing/stale-revision/…） | `web-sketch-v2-output/output-unavailable` @ `sketchV2Output:<id>.reason` + stable `reason` | 同上；**无部分输出** |
| ready 但 non-solved/ineligible（防御） | `web-sketch-v2-output/output-unavailable` @ `sketchV2Output:<id>.output.validity`（`under-constrained`/`output-ineligible`） | 同上 |
| design/output pins 不一致 | `web-sketch-v2-output/pin-mismatch` @ `sketchV2Output:<id>` | 同上 |
| 空选择/未知选择键/数字 id/下标 | `web-sketch-v2-output/end-vertex-selection-invalid` | ✓ 禁用；confirm 防御兜底零 `applyOp` |
| 编辑 stored ref 不在当前 output/owner/role/sketchId 矛盾 | `web-sketch-v2-output/end-vertex-selection-invalid` @ `params.endVertexRefV2...` | 同上（不提供非法编辑、不静默改写） |
| 编辑 stored v2 ref 形状非法/与 legacy 同给/endBound 配对不符 | shared `rpc-v2/*`（如 `rpc-v2/extrude-end-vertex-legacy-overlap`、`rpc-v2/extrude-end-vertex-pin-incomplete`） | 同上 |
| 编辑 v2 目标草图行携带 legacy `endVertexRef` | `web-sketch-v2-output/end-vertex-selection-invalid` @ `params.endVertexRef` | 同上（代际矛盾拒收） |
| 提交时后端 off/stale/身份非法 | 服务端稳定码（如 `sketch/output-unavailable`、`extrude/end-vertex-invalid`） | 就地 Alert，对话框不关闭，零写 |

所有本地失败：候选清空、目标清空、✓ 禁用；无 legacy 坐标/数字 id 回退。
enforce 下任一目标草图的 v2 design/output 失败会整次候选 fail-closed（与既有
“非法 v2 候选整张拒收”行为一致，且不会把其它草图的部分候选当完整候选集）。

## 5. 编辑模式与 pins

- **合法 stored `endVertexRefV2`**：shared `validateExtrudeEndVertexRefFieldsV2`
  严格回显（unknown key/未知 kind/数字 id/vertexId 缺失/与 legacy 同给/
  `endBound` 非 upToVertex → 结构化 issue）；在**当前** output 上按身份重解析
  （point=`entityId`；vertex=`vertexId` + owner `entityId` + 可选 `role`），
  合法则预选，并重发同一 `endVertexRefV2`（`role` 取自当前 output）；结构引用
  没有 revision/designHash 逐 ref pin（与 hole `positionRefsV2` 同语义，私有
  证据 §6）——草图改参后 output 重新生成即跟随新 solved 位置；
- **非法/陈旧结构引用**：stored ref 不在当前 output / owner 或 role 矛盾 /
  sketchId 不一致 / 目标草图没有 v2 output 读面 → fail-closed（精确 code/path，
  零提交），**不提供非法编辑**，不静默丢弃，不改写为数字 id；
- **v2 目标草图行上的 legacy `endVertexRef`** → fail-closed（数字 id 对 v2 无
  稳定含义），不回退；
- **`output pins`**（`sketchId`/`sketchRevision`/`designHash`/`outputRevision`；
  复用 `sketchV2SelectionPins`/`sketchV2SelectionPinsChanged`）重读变化且命中
  当前已选目标草图 → **清空目标** + 可见提示 `end-vertex-pins-changed`（含前后
  revision/designHash data 属性），要求重选，绝不提交 stale refs；选中项因
  output 身份变化消失（无 pin 事件）也清空；
- feature 行级 v2 写声明仍由既有 `evaluateRpcV2EditGate`/
  `evaluateRpcV2CreateGate` 裁决：`VITE_RPC_V2_WRITE_MODE=enforce` + 完整行
  身份时 `updateParams`/`insertFeature` 携带 `paramsVersion:2` +
  对新载荷重算的 canonical digest；默认写模式 off 时沿用既有行级门。本切片
  不新增第二个写门。

## 6. 测试（实际命令与计数）

工作目录 `luban-cad/apps/web`：

| 命令/范围 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-output-ui.test.ts` | **43/43 PASS**（本切片新增 5 例：目标候选只来自 output、point/vertex 精确 payload（无 legacy 键）、空/未知/数字键稳定拒绝、stored ref 回显与 stale/sketchId/owner/role 矛盾 fail-closed） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/FeatureDialog.test.tsx` | **405/405 PASS**（本切片新增 15 例：off 逐字回归、enforce v1 不读 output、v2 候选仅 output + point 精确载荷、vertex 精确载荷、output unavailable（stale-revision）精确 code/path/reason、ready-but-under-constrained 防御、pin-mismatch、pins 重读变化清空+提示+零提交、edit 合法 stored ref 回显重发、edit enforce 声明门携带 `paramsVersion:2`+digest、edit 切离 upToVertex 清理 stale v2 ref、edit stale ref fail-closed、edit v2 行 legacy ref 拒收、edit 新旧 refs 同给 shared 互斥码、创建声明门携带 `paramsVersion:2`+digest） |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/FeatureDialog.test.tsx -t "C3 v2 extrude upToVertex"` | **15/15 PASS** |
| `corepack pnpm@10 exec vitest run`（web 全量） | **243 files / 4416 tests PASS，0 failed**（本切片新增 20 tests）。运行期存在既有 jsdom `HTMLCanvasElement.getContext` 非失败 console 噪声（`SketchEntityPicker`，与本切片无关），退出码 0。 |
| `corepack pnpm@10 exec tsc --noEmit` | PASS |
| `eslint`（本切片 4 个 TS/TSX 文件） | PASS（exit 0） |

未运行：dev server、Playwright/e2e、隔离真栈（按切片边界）。**本证据为 jsdom
单测，不是真栈 UI 证据，也不是产品可用性证据。**

## 7. 未完成 / 风险

- **无真栈 UI/Playwright 证据**：本切片只证明 Web 读面/载荷形状/门控；
  enforce 构建须与 1.90 serving（`getSketchDesign`/`getSketchV2Output` 可用）
  且私有 `SKETCH_V2_FEATURE_CONSUME=on` 配对；backend off 时对话框稳定显示
  服务端失败，不崩、不回退。私有真栈 65/65 只覆盖后端消费与几何体积 oracle。
- **v2 特征行编辑仍受既有 R2 写门**：默认 `VITE_RPC_V2_WRITE_MODE=off` 下，
  树行声明 `paramsVersion:2` 的 extrude 编辑保持既有禁写；本切片不改变该门。
  可用编辑路径是 v1 特征行 + v2 目标草图（载荷携带 `endVertexRefV2`）或写模式
  enforce + 完整行身份。若后续要默认开启 v2 行编辑，需另立切片/决策。
- **目标顶点仅经对话框下拉拾取**，未做画布拾取；无视觉基线。
- **跨草图候选探测**：enforce + upToVertex 生效时会为 `sketchOptions` 中每张
  草图读取 design（v2 行再读 output）；任一目标草图 v2 读面失败整次候选
  fail-closed（严格且与既有非法 v2 候选行为一致，但比 legacy“跳过单草图失败”
  更保守）。
- **pins 清空只针对当前已选目标草图**：其它草图 output 变化不改变当前目标
  （该目标 ref 未引用它们）；目标 ref 不含逐 ref revision/designHash pin
  （设计如此），依赖当前 design head/output 严格解析与 stale fail-closed。
- **目标草图不建 sketch→feature 驱动边**（与 legacy upToVertex 图语义一致，
  私有证据 §6）：编辑目标草图不会自动重算 extrude，需后续 rebuild/updateParams。
- 未改 shared/RPC/契约、私有后端、能力注册表、C2/C13 工具/约束/尺寸、C3
  output、C4；未改 `docs/README.md`、V2 执行计划或冻结/总表文件。
- **不宣称 C3/v2 完成、extrude 全变体完成或 Onshape 1:1。** Gate 不变：
  **G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1 未启动**。

## 8. 变更文件（public，工作树未提交）

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`
  （`sketchV2EndVertexTargets`、`sketchV2EndVertexRefV2FromView`、
  `sketchV2EndVertexSelectedKeyFromStoredRef`、`end-vertex-selection-invalid`；
  候选复用同一 `view.holePositions`，无第二套候选/读面）
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
  （enforce 分代际目标探针/严格 output 读取/候选标签/`endVertexRefV2` 载荷/
  pins 清空/编辑回显/代际混用拒收/提交防御；off/v1 分支不变）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`
  （v2 目标身份/角色标签、unavailable/pins 变化提示）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-output-ui.test.ts`
  （+5 例）
- `luban-cad/apps/web/src/modules/part-studio/test/FeatureDialog.test.tsx`
  （+15 例）
- `docs/architecture/C3-V2-EXTRUDE-UPTOVERTEX-WEB-EVIDENCE-2026-12-10.md`（本文）

未修改：shared/RPC/DTO/parser、FeatureOp/extrude 契约、私有仓、capability
注册表、docs/README 及其他架构总表/冻结文件。注：`sketch-v2-output-ui.ts` 等
C3 文件在当前工作树中仍是未提交的新增文件（前序切片遗留），本切片在其上做
additive 修改。

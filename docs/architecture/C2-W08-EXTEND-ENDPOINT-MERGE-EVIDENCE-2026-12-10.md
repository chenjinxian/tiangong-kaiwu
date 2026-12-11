# C2-W08 Extend A1：端点身份合并工作树实现与 jsdom 证据（2026-12-10）

> 状态：**工作树实现 + jsdom/纯逻辑证据；不是真栈 e2e、不是 StandaloneDb、
> 不是 ADR/CCB 批准、不是产品启用、不是 Onshape 1:1、不是发布或
> Gate/Stage 证据。** 默认 off；未改 shared/私有仓；未 commit/push。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。** 许可项（ACIS/TrueForm/STEP/healing/GPL/libslvs）
> 保持 blocked。

---

## 0. 摘要

按 `C2-W08-EXTEND-CLOSURE-DESIGN-2026-12-10.md` §4.1 的 A1（端点身份合并）
实现第一切片：

- `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE=off|enforce`，**缺省 off**；非法值
  fail-closed 到 off 并给出稳定诊断
  `web-sketch-v2-edit/invalid-extend-closure-mode`。
- 仅当第二击边界为 **line/arc**、延伸交点落在边界 `start|end` 端点
  `geometricClosureTolerance`（与 W-08 同一容差 `1e-7`）内时，同一批次：
  1. `updateEntity` 源端点（shared 源端点按既有 drag/all-owner 规则同批展开）；
  2. `mergeVertices` 把源端点与边界端点合并为同一持久 `SketchVertexId`。
  目标 entity 不分割、不删除；0 新约束；一次确认 = 一批次 = 一次设计 undo。
- 交点不在端点、边界为 circle、构造实体或模式 off → 保持既有“仅几何移动”
  行为，轮廓仍开放，不自动分割目标（A2 未实现/未自动执行）。
- 双 shared、合并后 degree>2、同一约束同时绑定两个待合并端点、身份歧义、
  external/缺顶点等 → 稳定 fail-closed 零写。
- 约束不删除/不新增：`mergeVertices` 重绑被 tombstone 端点的 binding；
  报告列出 `reboundConstraintIds`；同一约束引用两端点 → 拒收，不静默丢约束。

本文件只记录 **jsdom 工作树证据**。真栈（生产 UI、真实 solver、output/Region、
Extrude、undo/redo、冷开）未运行；见 §7 仍开放。

---

## 1. 变更文件（仅公共仓 web + 本证据）

| 文件 | 变更 |
|---|---|
| `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-tools.ts` | A1 规划/预检/snap/merge step/report/预览投影；flag 解析；新稳定码 |
| `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts` | web-only additive：`SketchEditBatchBuilder.mergeVertices`（复用 shared 1.90.0 既有 op/DTO；不改 shared） |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchExtendTool.ts` | 同一 `Sketch.Extend` toolId：工具启动时解析 A1 门并把 `endpointMerge` 传入现有 planner；v1/off 路径逐字不变 |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-edit-tools.test.ts` | A1 命中/拒绝矩阵、批次形状、survivor、约束重绑/拒收、闭环/读面 mock、旧行为 |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-editor.test.ts` | builder 公开方法面断言追加 `mergeVertices` |

未改：`packages/shared`、私有仓、默认产品行为（flag 缺省 off）、
`docs/README.md` 或其他总表、能力账本、freeze/bundle。

---

## 2. 门控与写管道

- 分派门仍是既有 C2 v2 edit-tools：`VITE_SKETCH_V2_EDITOR=enforce` +
  `VITE_SKETCH_V2_MODE≠off` + 活动草图与 v2 设计 pin 一致。
- A1 是该门内的**第二层 default-off 行为门**
  `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE`；不新增工具、不新增第二写管道、
  不新增 preview/selection/undo 状态机。
- 唯一写入口仍是 `commitSketchV2ToolPlan` → 一次 `applyV2Edit`（既有
  `applySketchEdit`）。
- `mergeVertices` 在 web builder 的暴露是 **web-only additive**：op 形状、
  ID 形状、非空/唯一/不含 survivor、上限均由 shared
  `parseSketchEditRequestV2` 在 `build()` 时复验；前端不铸造 ID。
- off/v1：`resolveSketchV2EditToolGate` 仍返回 legacy，`SketchExtendTool`
  的 v1 分支未改；planner `endpointMerge` 缺省按 `'off'` 处理。

---

## 3. A1 命中/拒绝矩阵（jsdom 断言）

容差使用 `SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance = 1e-7`；
端点吸附到边界端点 nominal（line 精确；arc 保持 center/radius，仅改
start/end angle，位置偏差必须 ≤ 容差）。

| # | 场景 | 行为 | 一批次形状/结果 | 测试 |
|---|---|---|---|---|
| H1 | line 源 → line 边界端点；单/单 | merge | `updateEntity`(源) + `mergeVertices`(survivor=源端点, source=边界端点) | ✔ |
| H2 | line 源 → line 边界端点；边界端点 shared（另一 construction co-owner） | merge | survivor=边界端点（保留共享链）；源端点 tombstone | ✔ |
| H3 | line 源端点 shared（construction co-owner）→ line 边界端点 | merge | all-owner：source + construction 各一条 `updateEntity`，然后 merge | ✔ |
| H4 | line 源 → arc 边界 start 端点 | merge | arc entity/center/radius 不变；源端点并入 arc start 顶点 | ✔ |
| H5 | arc 源 end → line 边界 start 端点 | merge | arc `endAngle` 吸附端点角；merge | ✔ |
| H6 | 交点距边界端点 `1e-8`（≤容差） | merge | 源端点吸附到端点 nominal 后 merge | ✔ |
| T1 | 交点距边界端点 `1e-5`（>容差，内部交点） | **旧行为** | 仅 `updateEntity`，无 merge；轮廓保持开放 | ✔ |
| T2 | 边界为 circle（无 start/end 端点） | **旧行为** | 仅 `updateEntity`，无共享身份；不伪造 Region | ✔ |
| T3 | 模式缺省/off | **旧行为** | 仅 `updateEntity`；与 W-08 现状一致 | ✔ |
| R1 | 双 shared 端点 | fail-closed | `web-sketch-v2-edit/closure-identity-conflict` / `doubleSharedVertex`；零写 | ✔ |
| R2 | 合并后 profile 开放边 degree>2 | fail-closed | `web-sketch-v2-edit/closure-unsupported` / `endpointDegreeExceedsTwo`；零写 | ✔ |
| R3 | 同一约束同时绑定两个待合并端点 | fail-closed | `closure-identity-conflict` / `duplicateConstraintBinding`；零写 | ✔ |
| R4 | 端点距两个边界端点都在容差内（<容差线/退化） | fail-closed | `closure-identity-conflict` / `ambiguousBoundaryEndpoint`；零写 | 实现；未单独夹具 |
| R5 | 同一 entity 同时拥有两个待合并端点（合并会重复角色） | fail-closed | `closure-identity-conflict` / `sameEntityBothRoles`；零写 | 实现；通常被 R1 先行覆盖 |
| R6 | 边界端点 owner 为 external/projected | fail-closed | `web-sketch-v2-edit/external-reference`；零写 | 实现；未单独夹具 |
| R7 | 边界端点顶点缺失 | fail-closed | `web-sketch-v2-edit/missing-vertex`；零写 | 实现；v2 parser 正常输入下不可达 |
| R8 | 约束 binding 的 entity/role 与持久 owner 角色不符 | fail-closed | `closure-identity-conflict` / `unmappedConstraintBinding`；零写 | 实现；strict parser 正常输入下不可达 |
| R9 | snap 后仍超差/未延伸 | fail-closed | `closure-position-mismatch` / `degenerate-target`；零写 | 实现；边界数值极端时 |

构造实体（source/boundary class=construction）不进入 A1，保持旧几何行为。

---

## 4. Survivor 与约束处理

survivor（设计 §4.1.2）：

| 源端点 | 边界端点 | survivor | 被 tombstone |
|---|---|---|---|
| 单 owner | 单 owner | **源端点** | 边界端点 |
| shared | 单 owner | **源端点（shared）** | 边界端点 |
| 单 owner | shared | **边界端点（shared）** | 源端点 |
| shared | shared | fail-closed（`doubleSharedVertex`） | — |

- 报告字段：`mergedVertexId`（survivor）、`retiredVertexIds`（tombstone 端点）、
  `reboundConstraintIds`、`closureBoundaryEntityId`、`closureVertexRole`。
- 约束数量不变；A1 批次**不含** `createConstraint`/`deleteConstraint`/
  `updateConstraintDimension`。`mergeVertices` 按 shared 既有语义把 tombstone
  端点上的 binding 重绑到 survivor；前端在报告中列出这些约束 ID。
- 同一约束若同时引用两个待合并端点，合并后会退化为同一 vertex 的重复
  binding → 预检 fail-closed，不静默保留退化约束。
- 目标 entity ID 永久保留；目标端点 tombstone 不等于目标 entity 退役。

---

## 5. Batch 形状与 undo 语义

源 end + line 边界 start 的典型批次（单/单）：

```json
[
  { "kind": "updateEntity", "entityId": "<source>",
    "geometry": { "kind": "line", "start": { "x": 0, "y": 0 }, "end": { "x": 10, "y": 0 } } },
  { "kind": "mergeVertices",
    "survivingVertexId": "<source-end>",
    "sourceVertexIds": ["<boundary-start>"] }
]
```

- 源端点 shared：先按设计定义序发出所有 co-owner 的 `updateEntity`，最后
  merge（测试 H3 断言 2×`updateEntity` + `mergeVertices`）。
- survivor 为边界端点时：`survivingVertexId`/`sourceVertexIds` 对调。
- 顺序固定 update 在前、merge 在后（merge 校验当时的 nominal）。
- 无 `deleteEntity`/`createEntity`/约束 op；不铸造新 entity/vertex/constraint ID。
- 一次确认 = 一次 `applyV2Edit` = 一个批次 = 一次设计 undo（jsdom 断言
  `captured.calls.length === 1`；真实 undo/redo 未跑）。
- 预览：`plan.previewDesign` 本地投影重写 entity `vertexIds`、移除 tombstone
  顶点并把其 owner 角色合并到 survivor；预览不含 `preview:` 持久化写入，
  不发 RPC、不写 store/params/BIS。

---

## 6. 测试命令与真实结果（2026-12-10，Windows + corepack pnpm@10）

工作目录：`luban-cad/apps/web`。

1. Targeted（本切片）：

   ```powershell
   corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-edit-tools.test.ts
   ```

   结果：**1 file passed；43 tests passed**（含既有 C2-W08 Trim/Split/Extend
   用例与本切片 A1 用例）。

2. Editor surface（builder 方法面变更）：

   ```powershell
   corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-editor.test.ts
   ```

   结果：**1 file passed；38 tests passed**。该文件仅把 builder 公开方法面
   断言追加 `mergeVertices`（web-only additive），其余用例不变。

3. 全量 web vitest：

   ```powershell
   corepack pnpm@10 test
   ```

   结果：**244 test files passed；4460 tests passed**。
   输出含既有 jsdom 噪声
   `Error: Not implemented: HTMLCanvasElement.prototype.getContext`（来自
   `SketchEntityPicker.tsx` 的既有测试路径），测试进程 exit 0，不是本切片
   新增失败。

4. 类型检查：

   ```powershell
   corepack pnpm@10 exec tsc --noEmit
   ```

   结果：通过（无输出）。

5. ESLint（全量）：

   ```powershell
   corepack pnpm@10 lint
   ```

   结果：通过（无输出，exit 0）。

### 6.1 闭环语义测试（jsdom，非真栈）

- 夹具：4 条 line 的开口矩形；底边两端与相邻竖边、右上角与顶边已由既有
  shared vertex 身份共享；左上角为开口：左边上端点距顶边边界 `1`，顶边左端点
  为待合并边界端点。
- 一次 Extend（`endpointMerge='enforce'`）→ `previewDesign` 中左边端点与顶边
  端点共享同一 `SketchVertexId`；`assembleSketchProfileChains`（C13 共享身份
  装配器）返回 **1 loop，|area|≈100**。
- 再用同一投影构造 **mock `getSketchV2Output` ready**（`validity` 显式
  solved/mock，非 solver 结果），经 shared
  `parseSketchV2OutputReadResultV1` + web `buildSketchV2OutputView`：
  **regions=1，|area|≈100，outerBoundary=4 点**。
- 对照：同一夹具在 `endpointMerge` 缺省/off 下只有 `updateEntity`；
  `assembleSketchProfileChains` 返回 0 loops、`ok=false`，并含
  `sketch/profile-near-miss`（坐标重合但无共享身份，不闭环）。
- 该测试证明 **batch/语义/读面投影** 可通向闭合 Region；**不**证明真实
  solver 得到 solved、**不**证明后端生成/持久化 Region、**不**证明 Extrude。

---

## 7. 仍开放（不在本证据内）

1. **真栈 E3（主会话协调）**：隔离栈生产 UI ×3（line 边界端点 / arc 边界端点
   / shared 端点矩形回归）、真实 solver `solved` 夹具、`getSketchV2Output`
   `regions=1`、面积、Extrude 体积、undo/redo/冷开、失败负例。
2. **私有 StandaloneDb E2**：`updateEntity → mergeVertices` 同批语义、shared
   source all-owner、位置/ownership 冲突、失败零写、undo/redo/冷开、
   output/Region。
3. **A2（内部交点分割目标）**：未实现；默认不自动执行，需显式确认/HITL；
   仍受 D1 后真栈复验约束。
4. **W-08 Cell 3（内部交点 + 0 约束）**：保持 BLOCKED/负例；A1 不改变其
   0 regions/under-constrained 事实。
5. **SK-E02 live**：Onshape Extend 是否自动约束/分割/闭环未采集；本切片
   不宣称 1:1。
6. **D1（Split delete/attachment 校验）**：A1 不使用 `deleteEntity`，无直接
   依赖；若 D1 修复改变共享顶点/删除语义，需回归 A1 真栈。
7. **CCB/接口冻结/能力账本/产品 flag**：`mergeVertices` web builder 暴露为
   web-only additive，未登记 freeze/CCB；产品启用、能力声明、release 另行
   CCB/release owner。
8. **跨 feature preflight**：tombstone 端点 ID 的下游引用 fail-closed/report
   口径未实现跨 feature 预检（设计 R9/OQ-6）。
9. **外部/投影、缺顶点、双端点容差歧义、same-entity 双角色、unmapped
   constraint binding**：已实现 fail-closed，但 jsdom 无独立可达夹具（见
   §3 R4–R8）；真栈/StandaloneDb 需补负例。
10. **UI 闭环状态提示/报告呈现**：工具不宣称闭环；更细的提示/报告展示未做。

---

## 8. 不宣称

- 不宣称 A1 已真栈验证、已产品启用、已发布或 Onshape 1:1。
- 不宣称 Extend 已能自动闭环/自动生成 Region；jsdom 闭环使用投影 + mock
  output，不是后端真实 output。
- 不宣称 W-08 Cell 3 已修复；其内部交点/under-constrained 事实不变。
- 不宣称 A2、SK-E02 live、D1、CCB、freeze/bundle、能力账本已闭合。
- 不宣称 Gate/Stage 改变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动、
  无 release**。

# C2-W08 证据：草图 v2 Trim / Extend / Split 写路径（2026-12-10）

> 状态：**Default-off implementation + jsdom/mock evidence；不是产品启用、不是
> 真栈 UI/undo/冷开证据、不是 C2/C13/1:1 完成、无 CCB 签字、无发布。**
> v1 Trim/Extend/Split 路径在未进入 v2 面时逐字不变；新路径只在 active v2
> design + `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` 时可达。
> Draft ADR：`docs/architecture/ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`
> （本切片只实现 B1 的 Trim/Extend/Split；不实现 Offset/Fillet/Chamfer）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。**

---

## 1. 实现范围

### 1.1 文件

Public（本仓，工作树实现）：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-tools.ts`（新增：
  分派门、Trim/Extend/Split 纯计划、共享端点 all-owner 展开、约束删除报告、
  预览投影、唯一提交助手）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-edit-tool-support.ts`
  （新增：工具侧 v2 runtime/pin 复验、design-nominal 曲线拾取、Dynamics 预览）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchTrimTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchExtendTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchSplitTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`
  （builder additive：暴露 shared 既有 `transferVertexLineage` op；无新 RPC/op）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-delete-drag.ts`
  （导出 C2-W05 既有 role→geometry/派生 nominal helper 供本切片复用；行为不变）
- `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json`
  （新增 `partStudio.sketch.editV2.*` 5 个键，双语键集一致）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-edit-tools.test.ts`
  （新增 29 用例）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-editor.test.ts`
  （builder 公开方法面测试更新：新增 `transferVertexLineage`，无放宽断言）

未修改：shared/RPC/契约/能力账本/registry、创建/约束/尺寸工具（除上述三工具）、
C3/C4/W-03/W-16 文件、`docs/README.md`、总表、私有仓、v1 草图画布/删除/拖拽实现。

### 1.2 分派门（与 C2-W05 同一 helper/pin）

`resolveSketchV2EditToolGate` 直接复用 `resolveSketchV2DeleteDragGate`：

| 条件 | 结果 |
|---|---|
| editor ≠ enforce / `VITE_SKETCH_V2_MODE=off` / 无 v2 设计视图 | `legacy`（v1 路径逐字不变） |
| 活动草图缺失或与设计视图 `activeSketchId` 不一致 | `blocked`（零写稳定拒绝） |
| 设计 `resolvedFrame` 非有限/非正交/非右手系 | `blocked`（`web-sketch-v2-edit/invalid-frame`，不猜 XY） |
| editor=enforce + v2 mode≠off + 设计 pin/帧一致 | `v2` |

工具在 `onPostInstall` 一次性分派：`blocked` → 稳定错误 + 退出（不回退 v1）；
`v2` → 记录 pin（store 活动草图 id、canonical design id、严格帧）并启用
Dynamics。每次点击/鼠标移动重新校验 pin；切草图/换连接/设计换代/帧变化 →
零写 + `write-target-changed` + 退出，不产生 v1 写入。

### 1.3 单一写管道与批次

- 所有修改都由 `commitSketchV2ToolPlan` 经**一次** `UseSketchSystem.applyV2Edit`
  提交；批次由既有 op 组合：`deleteConstraint` / `createEntity` /
  `updateEntity` / `transferVertexLineage` / `deleteEntity`。
- 不新增 RPC、不新增 shared op；`transferVertexLineage` / `vertexAttachments`
  是 shared 既有 SK-C13 additive（默认 off）。
- 一次确认 = 一个批次 = 后端一个 EditTxn（一次 undo）；多步计划 no partial
  success（后端批次全有或全无）。工具不新增 undo 状态机。
- 本切片不做多选/拖扫；单目标点击每次一个批次。ADR B2 的多实体 all-or-nothing
  仍由同一“单次 `applyV2Edit`”结构承载。

---

## 2. 支持 / 拒收矩阵

### 2.1 Trim

| 形态 | 结果 | 身份/约束 |
|---|---|---|
| line 单段保留（点击区间的补集只有一段） | `updateEntity`（同 kind） | entity ID 保留；被移动端点 vertex ID 保留；未移动端点不变 |
| arc 单段保留 | `updateEntity` | 同上；仅一端角度变化 |
| line/arc 中间段（点击区间两侧都有保留段） | 原 entity 退役 + 两条新段 `createEntity` | 断口各自新顶点（不共享，ADR 口径）；原端点仅在有 surviving co-owner 时 attachment/transfer 保 ID |
| circle 被 ≥2 个不同交点分割 | circle 退役 + 单 arc `createEntity` | 圆心仅在 shared 时 attach 保留（root 先 transfer）；半径/圆心不变；arc 端点新顶点 |
| circle ≤1 个交点 / 无交点 / 剩余 sweep 退化 | 整条删除 | 先删受影响约束；shared 顶点 root 显式 transfer 给既有 co-owner；单 owner 顶点退役 |
| line/arc 无交点 | 整条删除 | 同上（v1/Onshape Help 语义） |
| 仅 coincident（非共享 vertex 身份）连接的 line/arc 端点被 topology 变化/整删涉及 | **fail-closed 零写** | `web-sketch-v2-edit/coincident-endpoint-unsupported` |
| 目标 kind = fitSpline/conic/bezier/ellipse/ellipticalArc/regularPolygon/rectangle/polyline/text/image | **fail-closed 零写** | `web-sketch-v2-edit/trim-unsupported` |
| 目标带 `externalRefId` | **fail-closed 零写** | `web-sketch-v2-edit/external-reference` |
| 非有限点击 / 退化目标 | **fail-closed 零写** | `non-finite-target` / `degenerate-target` |

### 2.2 Extend

| 形态 | 结果 | 身份/约束 |
|---|---|---|
| line 源 + 边界 line/circle/arc | `updateEntity` 到最近交点 | entity/端点 vertex ID 保留；约束不动 |
| line 源 + 无边界自由点 | `updateEntity` 投影到延伸射线 | 同上 |
| arc 源 + 边界/自由点 | `updateEntity`，仅延伸端角度变化 | 同上 |
| 被移动端点是 shared vertex | 对所有 co-owner 同批 `updateEntity` | 复用 C2-W05 drag 的 role→geometry；派生位置容差内一致，否则零写 |
| circle/其它 kind 源 | **fail-closed 零写** | `web-sketch-v2-edit/extend-unsupported` |
| 边界 kind 不支持 / 边界无交点 | **fail-closed 零写** | `extend-unsupported` / `no-intersection` |
| 非有限/零延伸/退化 | **fail-closed 零写** | `non-finite-target` / `degenerate-target` |

### 2.3 Split

| 形态 | 结果 | 身份/约束 |
|---|---|---|
| line 单击内部点 | 原 entity 退役 + 两条新 line | 原端点仅 shared 时 attach/transfer 保 ID；断点两段共享（同批 `draftVertex`） |
| arc 单击内部点 | 原 entity 退役 + 两条新 arc | 同上；圆心 shared 时 attach，否则由第一条 draft center 共享 |
| circle 两个点 | 原 entity 退役 + 两条新 arc | 两个断点用 `draftVertex` 共享；圆心 shared 时 attach，否则由第一条 draft center 共享 |
| circle 缺第二点 | **fail-closed 零写** | `web-sketch-v2-edit/split-needs-second-point`（工具保持等待第二点） |
| 同点/端点附近/零扫角 | **fail-closed 零写** | `web-sketch-v2-edit/split-no-change` |
| 目标 kind 不支持 | **fail-closed 零写** | `web-sketch-v2-edit/unsupported-entity`（split 无专属码，沿用 C2 稳定码） |
| 共享端点冲突/coincident-only 连接 | **fail-closed 零写** | `position-mismatch` / `incomplete-shared-move` / `coincident-endpoint-unsupported` |

### 2.4 约束策略（D-R4）

- **拓扑保持**（单段 trim/extend）：不删、不复制、不改 driving；约束/尺寸原样
  随批次提交，由后端求解器重解。solver over/failed → 后端零写；本切片把
  `code/error/path/opId/opIndex/diagnostics`（含 `constraintId`）回传，并在
  toast 里显示 `[constraint=…]`；不自动删除约束、不翻转 driving。
- **拓扑/kind 变化**：先 `deleteConstraint` 所有绑定原 entity（entity-ref）或
  其**任何** vertex（含经 co-owner 命名的同一共享 vertex）的约束/尺寸，再
  create/transfer/delete；删除 ID 在设计定义序写入 `report.deletedConstraintIds`。
  不 `rebindConstraint`、不静默复制到新段。
- **共享身份闭合**：shared vertex 由同一 `SketchVertexId` 保持；断点共享用
  `draftVertex` attachment。仅 coincident（非共享身份）连接的端点在拓扑变化/
  整删时 fail-closed。

### 2.5 身份与 lineage

- 拓扑保持：entity ID、被移动/未移动端点 vertex ID 全部保留；`updateEntity`
  只改 nominal 几何。
- 拓扑变化：原 entity ID 退役，新 entity ID 由服务端同批铸造（工具/批次不
  铸造 `lbid_`，不持久化 `draftKey`）。
- 原端点：**仅当该顶点仍有其它 surviving co-owner** 时用 `vertexAttachments`
  保留原 vertex ID；若原 entity 是 lineage root，先 `transferVertexLineage`
  给既有 co-owner（code-unit 序最小 `sharedOwners[0]`），再删旧 root。
- 单 owner 原端点：由于 `transferVertexLineage` 只能指向**已存在**的稳定
  entity ID，而新 entity ID 由服务端同批铸造，无法在同一批次内 transfer 给新
  entity；因此显式退役（新段获得服务端新顶点），并在
  `report.retiredVertexIds` 中列出。该行为符合 ADR“尽量保留、无法安全保留则
  退役”，但**不是**完整 1:1；见 §5 缺口。
- 工具不接收/不接受 v1 数字 ID、数组下标或坐标反推身份。

---

## 3. 预览、确认与失败

- 预览：`plan.previewDesign` 是**本地显示投影**；create 使用 `preview:` 占位
  id（绝不进入请求），update/delete 只改本地副本。工具 Dynamics 只画受计划
  影响的 update/created 曲线。预览不写 store/params/BIS、不发 RPC、不进 undo。
- 确认：一次点击（Extend/Split circle 为第二击）→ 一次 `applyV2Edit`；
  成功后清预览/第一击状态，工具保持活动可连续操作；失败清预览、保留/清空
  工具内部拾取状态（与 v1 连续语义一致），不改模型。
- 失败码（相对 `partStudio.sketch.editV2.*` 文案键）：
  - 复用 C2-W05：`design-not-active`、`write-target-changed`、`design-mismatch`、
    `missing-entity`、`missing-vertex`、`unsupported-entity`、`unmapped-role`、
    `external-reference`、`non-finite-target`、`degenerate-target`、
    `position-mismatch`、`incomplete-shared-move`；
  - 本 ADR 提案码：`invalid-frame`、`no-intersection`、`trim-unsupported`、
    `extend-unsupported`、`split-needs-second-point`、`split-no-change`、
    `coincident-endpoint-unsupported`；
  - 提交助手：`system-unavailable`、`transport-failed`；后端/shared 稳定码原样
    透出（`sketch/base-stale`、`sketch/solver-unavailable`、`sketch/entity-in-use`、
    `rpc-v2/*` 等）。
- 失败路径一律零写；进入 v2 面后不回退 v1、不假成功、不空 catch。

---

## 4. 验证结果（实际命令与计数）

工作目录：`luban-cad/apps/web`（Windows，本机 `corepack pnpm@10`）。

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-edit-tools.test.ts` | **1 file / 29 tests PASS** |
| `corepack pnpm@10 exec vitest run sketch-v2-edit-tools / sketch-v2-editor / sketch-trim / sketch-extend / i18n`（5 套件） | **5 files / 114 tests PASS** |
| `corepack pnpm@10 test`（web 全量） | **243 files / 4359 tests PASS**（无 failed；日志含既有 jsdom canvas `getContext` 噪声） |
| `corepack pnpm@10 exec tsc --noEmit` | **PASS**（无输出，exit 0） |
| `corepack pnpm@10 exec eslint <changed src/test files>` | **PASS**（无输出，exit 0） |

覆盖点（29 用例）：

- 分派门：editor off/shadow、v2 mode off、无 v2 设计 → legacy；active pin
  不一致 → blocked/write-target-changed；非正交帧 → blocked/invalid-frame。
- Trim 无交点整条删除：deleteConstraint → deleteEntity，顶点退役报告。
- Trim 拓扑保持：line 单击左侧移除点击段、保留右侧；单条 `updateEntity`；
  entity/ID 保留；单批/一次 `applyV2Edit`；共享端点 all-owner 两条
  `updateEntity`；co-owner 弧圆周不经过新端点 → `position-mismatch` 零写。
- Trim 拓扑变化：中间段 → deleteConstraint → create×2 → deleteEntity 顺序；
  约束删除/退役 entity/顶点报告；circle→arc（center 单 owner 退役、约束删除）；
  shared center → attachment + transfer；仅 coincident 连接端点 → fail-closed。
- Extend：边界/自由点/共享端点 all-owner/arc 扫角增长；circle 源、边界无交点、
  非有限 → 稳定失败。
- Split：line/arc/circle 两段新建、断点 `draftVertex` 共享、共享原端点
  attachment+transfer、circle 缺第二点/同点/端点附近失败。
- 批次可严格解析：circle→arc shared-center 计划（attachments + transfer）与
  split shared-endpoint 计划（draftVertex attachment）均通过 shared
  `parseSketchEditRequestV2`。
- 失败零写：solver 失败（含 `constraintId` 诊断）单批回传、计划不变、零重试；
  传输异常 → `transport-failed`、零重试。
- 预览零写：`preview:` 占位仅出现在 `previewDesign`；计划/批次不含预览 ID；
  批次只带 `draftKey`（非 `lbid_`）。
- builder 公开面：既有六类 op + SK-C13 `transferVertexLineage`；无数值/坐标
  身份铸造。

---

## 5. 未做 / 未决风险（诚实缺口）

1. **无真栈证据**：未在隔离 true stack 执行 `applySketchEdit`；撤销/重做、
   冷开重读、solver over/failed 的真实事务零写、UI 交互（拾取/预览/Dynamics/
   连续操作）均未验证。本切片只有 jsdom/纯逻辑/mock 证据，不得宣称完成。
2. **C13 默认 off 依赖**：`vertexAttachments` / `transferVertexLineage` 需要
   后端 SK-C13 additive 启用；未启用时整批稳定失败、零写。shared-vertex
   all-owner 移动也依赖后端批次级共享移动规则；本仓未重跑该证据。
3. **单 owner 原端点身份不能跨同批新 entity 保留**：`transferVertexLineage`
   只接受既有稳定 `lbid_`；新 entity ID 由服务端同批铸造，客户端无法在同批
   transfer 给它。因此拓扑变化时单 owner 端点显式退役；下游对原顶点/原
   entity 的引用会 fail-closed。未实现 `reshapeEntity` / `rebindConstraint`；
   属 ADR 开放问题，不可宣称与 Onshape 1:1。
4. **Split 断点身份选择未 live 裁决**：本切片用共享 `SketchVertexId`
   （`draftVertex` attachment），不创建 coincident 约束；`SK-E01..E06` 仍
   `not-collected`，不宣称与 Onshape 约束管理器呈现一致。
5. **Trim 边界 kind 限制**：边界交点只取 line/circle/arc；fitSpline/conic/
   bezier/ellipse 等其它曲线不作为边界（目标 kind 已 fail-closed）。若目标
   只与不支持的边界相交，可能走“无交点整删”；启用前需要补齐边界能力或
   对未知边界 fail-closed。该限制沿用首切片范围，不是产品可用声明。
6. **多选/拖扫未实现**：Trim 拖扫、多实体 Split、多选 all-or-nothing 属 ADR
   B2；本切片单目标。Offset/Fillet/Chamfer（B2/B3）未实现。
7. **预览形态简化**：只画计划结果曲线（蓝）；未实现 ADR §2.9 的待删区间
   红色高亮/橡皮筋细节；不影响零写与提交一致性（预览/提交用同一 plan）。
8. **driving 尺寸与移动端点**：拓扑保持路径保留 driving 约束并交给 solver；
   若与修剪后端点冲突，批次可能被拒（零写 + `constraintId` 诊断），不自动
   删除/翻转 driving。该 UX 差异按 ADR 有意保留。
9. **external/projected 目标**：代码路径对 `externalRefId` fail-closed，但本次
   夹具未构造完整 externalRefs 设计做单测；启用前需补真实 v2 external fixture。
10. **无能力/冻结/发布变化**：未改 shared/接口冻结/能力账本/registry；
    `interfaceVersion`、capability 不变；无 release/CCB；Gate 不变。

---

## 6. 边界声明

- 未修改 shared 包、私有仓、RPC 契约或求解器；未新增第二套选择/预览/undo
  状态机；工具只用既有 `Sketch.Trim` / `Sketch.Extend` / `Sketch.Split`
  toolId 与唯一写入口 `applyV2Edit`。
- 未调用 v1 `applyUpdate`/`updateSketch` 于 v2 面；v1/off 分支代码路径保持不变。
- 未经授权不 commit/push/publish；本证据不构成发布、产品启用或 CCB 签字。

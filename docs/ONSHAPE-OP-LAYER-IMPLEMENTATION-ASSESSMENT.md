# Onshape op 层在 luban-backend 的实现评估

| 项目 | 内容 |
|---|---|
| 日期 | 2026-12-11 |
| 评估对象 | `ONSHAPE-OP-LAYER-SPEC.md` v0.6 的 **55 个 `op*` 函数** |
| 代码基线 | 工作区当前检出（`luban-backend/modeling-server`、`tiangong-kaiwu/luban-cad`、`tiangong-kaiwu/itwinjs-core`） |
| 结论 | **不能按 1:1 API 实现，也不应新增 op RPC；可做内部语义适配层，当前能力下 2 个完整映射、16 个部分映射、35 个缺能力、2 个被策略阻断** |

---

## 0. 结论摘要

1. **架构上不应新增 op API。** 产品红线是“运行时唯一建模入口是 `FeatureOp`，不新建第二套建模 API”（`ONSHAPE-FEATURE-MIGRATION.md` §0、§2.3；P0-05/P0-07）。Onshape 的 op 层本身也不是对外 API，而是 FeatureScript 内部几何原语。把 55 个 `op*` 做成后端 RPC，会同时违反规则、绕开事务/撤销/特征链，并制造第二套需要长期维护的语义。
2. **几何能力上只能覆盖一部分。** 后端当前注册 21 种特征类型，原生 PSBRep 暴露 38 个 op，`createBRepGeometry` 暴露 11 个 op。逐项对照 55 个 op：**2 个已覆盖**（`opBoolean`、`opOffsetFace` 基础语义）、**16 个部分覆盖**、**35 个缺能力**、**2 个被许可/内核策略阻断**（`opThicken`、`opDeleteFace`）。
3. **推荐做法：把 op 层降为内部“op → FeatureOp”编译器/适配层，只做有内核支撑的子集。** 持久化仍只写 `FeatureOp`；op 调用只存在于导入转换、求值器内部组合和测试中，不新增 RPC、不落库。
4. **真正卡产品的是 7 个高价值缺口**：`opFullRoundFillet`、`opModifyFillet`、`opFaceBlend`、`opBodyDraft`、`opDeleteFace`、`opReplaceFace`、`opHelix`。它们需要先在 `imodel-native`/ACIS 层开口，属于独立原生计划，不应混在 backend 的 op 适配工作中承诺。
5. **不建议做 FeatureScript 解释器。** 那需要 `Context`/`Query`/`Id`/`ValueWithUnits` 运行时、94 个 q* 查询函数和完整拓扑查询语义，投入远大于收益，且没有对拍 oracle。

---

## 1. op 层是什么，不是什么

`ONSHAPE-OP-LAYER-SPEC.md` 的定位已经写得很清楚：

- **op 层**：直接操作几何上下文，生成/修改 BRep、曲面、曲线；不负责 UI、特征树、参数面板。
- **feature 层**：`extrude`、`fillet`、`mirror` 等 UI 特征，调用一个或多个 op。
- **本文件只写 op 层**，是 Onshape 几何原语的接口参考，不是 LubanCAD 后端 API。

op 的典型签名：

```ts
opExtrude(context: Context, id: Id, definition: { entities: Query; direction: Vector; ... }): void
opFillet(context: Context, id: Id, definition: { entities: Query; radius: ValueWithUnits; ... }): void
```

它依赖四个运行时概念：几何上下文 `Context`、操作标识 `Id`、拓扑查询 `Query`、带单位值 `ValueWithUnits`。这些都不是 `FeatureOp` 的字段形态。

“在 luban-backend 中实现 op 函数”因此有三种含义，代价完全不同：

| 含义 | 形态 | 评价 |
|---|---|---|
| A. 新增 op 级 RPC | 前端/AI 直接调用 `opExtrude` 等 | **不推荐**：违反 P0-05/P0-07，绕开 `EditTxn`/特征链/撤销 |
| B. 内部 op → FeatureOp 适配/编译层 | 导入转换、求值器组合、测试使用 | **推荐**：不新增公开 API，复用现有事务与内核 |
| C. 完整 FeatureScript 运行时 | 解释执行 op/feature 脚本 | **不推荐**：需要 Query 语言 + 几何上下文 + 解释器，投入巨大 |

本文的可行性判断以 **B** 为目标；A/C 的代价在第 5 节说明。

---

## 2. 当前实现盘点（代码证据）

### 2.1 写入口与主链路

当前写链路（2026-12-11 代码）：

```
LubanFeatureRpcInterface.applyFeatureOp
  → FeatureRpcImpl
  → FeatureService.applyOp              (FeatureService.ts:6360)
  → FeatureService.applyOpInternal      (FeatureService.ts:6431)
  → EditTxn + applyInsert/applyUpdate/...
  → FeatureEngine.evaluateFeatureInto   (FeatureEngine.ts:791)
     或 AsyncFeatureEval.evaluate*Async (AsyncFeatureEval.ts)
  → SolidModelingCommand / IModelDb.createBRepGeometry
  → imodel-native BRepCore/ACIS
```

关键点：

- **`FeatureOp` 是唯一运行时写入口**；每次写操作经 `EditTxn` + `saveChanges`，保证可撤销与 EDE 传播。
- `FeatureService` 在事务之前做 zod 校验（`parseFeatureParams`），失败零变更。
- 求值层同步/异步两条通道：
  - 同步轮廓扫掠类：`booleanOp` 有值，走 `FeatureEngine.runKernel`（`FeatureEngine.ts:138`）。
  - 异步预求值类：注册 `evaluateAsync`，走 scratch 载体 + `SolidModelingCommand`（fillet/chamfer/shell/revolve/loft/sweep/moveFace/draft/...）。

### 2.2 已注册的 21 种特征类型

`FeatureTypeRegistry.ts:1551-1578`：

```text
extrude, faceExtrude, booleanAdd, booleanSubtract, fillet, chamfer, shell,
revolve, loft, sweep, mirror, pattern, featurePattern, featureMirror,
transform, splitPart, moveFace, draft, booleanBodies, hole, cPlane
```

与 op 层相关的求值实现：

| 特征 | 求值实现 | 内核原语 |
|---|---|---|
| extrude / faceExtrude | `evaluateSweepFeatureInto` / `evaluateFaceExtrudeAsync` | Sweep + Unite/Subtract/Intersect |
| booleanAdd / booleanSubtract | `FeatureEngine` 同步布尔 | Unite / Subtract |
| booleanBodies | `evaluateBooleanBodiesAsync`（`AsyncFeatureEval.ts:1598`） | Unite / Subtract / Intersect |
| fillet | `evaluateFilletAsync`（`:143`） | `blendEdges` |
| chamfer | `evaluateChamferAsync`（`:265`） | `chamferEdges` |
| shell | `evaluateShellAsync`（`:326`） | `hollowFaces` |
| draft | `evaluateDraftAsync`（`:378`） | `taperFaces` |
| revolve | `evaluateRevolveAsync`（`:525`） | `spinFaces` |
| loft | `evaluateLoftAsync`（`:582`） | `Loft` |
| sweep | `evaluateSweepAsync`（`:630`） | `SweepPath` |
| moveFace | `evaluateMoveFaceAsync`（`:824`） | `offsetFaces` |
| pattern / featurePattern | `evaluatePatternAsync` / `evaluateFeaturePatternAsync` | entry transform + Unite |
| transform | `evaluateTransformAsync`（`:1403`） | `transformSubEntities` / placement |
| splitPart | `evaluateSplitPartAsync`（`:1450`） | Sweep（半空间）+ Intersect |
| hole | `evaluateHoleInto`（`FeatureEngine.ts:575`） | 圆柱 Sweep + Subtract / Loft |
| cPlane | `evaluateCPlaneAsync`（`:103`） | 不产体（引用几何） |

### 2.3 原生能力与策略

**PSBRep 38 个 op**（`luban-cad/packages/editor/backend/src/EditBuiltInCommand.ts:658` 的 `OperationType`）：

```text
GeometrySummary, SubEntityGeometry, SubEntityParameterRange, SubEntityEvaluate,
SubEntityQuery, BodyQuery, BodySubEntities, ConnectedSubEntity, LocateSubEntity,
LocateFace, ClosestSubEntity, ClosestFace, ClosestPoint, PointInside,
BooleanOp, SewSheets, ThickenSheets, OffsetFaces, OffsetEdges, HollowFaces,
SweepFaces, SpinFaces, DeleteSubEntity, TransformSubEntity, Blend, Chamfer,
Cut, Emboss, Imprint, SweepPath, Loft, TopologyIdFromSubEntity, FacesFromId,
EdgesFromId, AllTopologyIds, ValidateBody, EdgesFromOwnId, TaperFaces
```

**能力策略**（`:711` 的 `OPERATION_CAPABILITY_POLICY`）：

- `ThickenSheets` → `blocked-license`（ADR-MAP-10，超出 Modeler+Polyhedra 许可范围）。
- `DeleteSubEntity` → `edge-only`；面删除是 `blocked-kernel`（无可靠 cap/repair 种子）。
- 其余允许。

**`createBRepGeometry` 11 个 op**（`core/common/src/geometry/ElementGeometry.ts:200`）：

```text
Unite, Subtract, Intersect, Sew, Cut, Emboss, Hollow, Sweep, Loft, Round, Offset
```

注意：`Round` 是对整个 target 的所有非光滑边倒圆，不是“按选中边集倒圆”；后端 fillet 使用的是 `SolidModelingCommand.blendEdges`，不是 `Round`。

### 2.4 明确的能力边界

- **许可阻断**：薄壁/加厚（`ThickenSheets`）。
- **内核阻断**：通用删面（`DeleteSubEntity` 仅允许边）。
- **原生未暴露**：full-round fillet、modify fillet、face blend、body draft、replace face、helix、wrap、split face/edges、曲面/曲线创建、composite part、mate connector、foreign import。
- **后端未注册**：deleteBodies、importForeign、thicken、enclose、sphere、helix、wrap 等没有对应特征类型。
- **Query 语言缺失**：后端只有持久拓扑引用（`resolveEdgeRef`/`resolveFaceRef`、`nodeId/entityId`）与草图面域下标，没有 Onshape 的 94 个 `q*` 查询函数。

---

## 3. 55 个 op 的逐项可行性

### 3.1 判定口径

| 判定 | 含义 |
|---|---|
| **已覆盖** | op 的核心语义已有运行时实现，参数面基本一致 |
| **部分覆盖** | 有对应特征/内核原语，但参数、分支、实体类型或结果类型缺失 |
| **缺能力** | 没有对应特征，且当前内核没有可暴露的原语 |
| **阻断** | 许可或内核策略明确拒绝 |

### 3.2 A 组：实体/特征（19）

| op | 后端对应 | 内核原语 | 判定 | 主要缺口 |
|---|---|---|---|---|
| `opExtrude` | `extrude` + `faceExtrude` | Sweep + 布尔 | 部分 | 边→片体（SHEET）、`UP_TO_BODY`、start/end 组合、任意 face query |
| `opRevolve` | `revolve` | `spinFaces` | 部分 | 仅草图面域；无 `angleBack`；不支持 face/edge entities |
| `opSweep` | `sweep` | `SweepPath` | 部分 | 单闭合轮廓 + 单直线路径；仅 SOLID；无 guide/twist/tangency |
| `opLoft` | `loft` | `Loft` | 部分 | 仅草图截面；仅 SOLID；无 guide/closed |
| `opThicken` | — | `ThickenSheets`（blocked-license） | **阻断** | 许可 |
| `opEnclose` | — | — | 缺能力 | 无 enclose 原语 |
| `opFillet` | `fillet` | `blendEdges` | 部分 | 仅等半径边圆角；无 CONIC/CURVATURE、variable/partial、detached surface；faces 不支持 |
| `opFullRoundFillet` | — | — | 缺能力 | 原生无 full-round |
| `opModifyFillet` | — | — | 缺能力 | 无 |
| `opChamfer` | `chamfer` | `chamferEdges` | 部分 | 仅边；faces 不支持；mode 0–4 与逐边值已覆盖 |
| `opShell` | `shell` | `hollowFaces` | 部分 | 面 id + 距离语义与 op 的 `entities`/`thickness` 不完全同构；无 body query 表达 |
| `opHole` | `hole` | Sweep + Subtract / Loft | 部分 | 仅 simple/counterbore/countersink；无 thread/fit/多 profile/`keepTools`/`targets` |
| `opDraft` | `draft` | `taperFaces` | 部分 | 仅参考面式；pull 方向限 X/Y/Z；无 reference-entity/parting line/tangent propagation |
| `opBodyDraft` | — | — | 缺能力 | 无 |
| `opFaceBlend` | — | — | 缺能力 | 无 |
| `opBoolean` | `booleanAdd` / `booleanSubtract` / `booleanBodies` | Unite/Subtract/Intersect | **已覆盖** | body 级 target 恰 1；Query 需转换为 BodyRef |
| `opPattern` | `pattern` / `featurePattern` | entry transform + Unite | 部分 | 无 curvePattern；body pattern 轴限 X/Y/Z；无 arbitrary axis query |
| `opSplitPart` | `splitPart` | Sweep + Intersect | 部分 | 仅世界 XY/YZ/XZ + offset；单 BRep；±100 m 范围 |
| `opTransform` | `transform` | `transformSubEntities` / placement | 部分 | 基础平移/旋转/缩放；无通用 Transform 组合/坐标系语义 |

### 3.3 B 组：直接编辑/引用/组合（15）

| op | 后端对应 | 内核原语 | 判定 | 主要缺口 |
|---|---|---|---|---|
| `opOffsetFace` | `moveFace` | `offsetFaces` | **已覆盖（基础）** | 无 `reFillet`/`mergeFaces` |
| `opMoveFace` | `moveFace` | `offsetFaces` | 部分 | 只有法向偏移，无任意 Transform |
| `opDeleteFace` | — | `DeleteSubEntity`（edge-only）；删面 blocked-kernel | **阻断** | 内核策略 |
| `opReplaceFace` | — | — | 缺能力 | 无 |
| `opDeleteBodies` | — | — | 缺能力 | 无 deleteBodies 特征 |
| `opPlane` | `cPlane` | 引用几何 | 部分 | 仅 top/front/right + offset/line/angle/三点；无任意 plane + width/height |
| `opHelix` | — | — | 缺能力 | 无 helix 曲线原语 |
| `opWrap` | — | — | 缺能力 | 无 |
| `opPoint` | 草图 point | sketch | 部分 | 无 op 级独立 point；经草图承载 |
| `opPolyline` | 草图折线 | sketch | 部分 | 无 op 级独立 polyline；经草图承载 |
| `opSphere` | — | 可由 revolve/sweep 组合 | 缺能力 | 无 primitive 特征 |
| `opMateConnector` | — | — | 缺能力 | 装配概念 |
| `opCreateCompositePart` | — | — | 缺能力 | 无 composite part |
| `opModifyCompositePart` | — | — | 缺能力 | 无 composite part |
| `opImportForeign` | — | — | 缺能力 | 无导入特征 |

### 3.4 C 组：曲面/曲线（14）

| op | 判定 | 说明 |
|---|---|---|
| `opBoundarySurface` | 缺能力 | 无曲面边界原语 |
| `opFillSurface` | 缺能力 | 无填充曲面原语 |
| `opConstrainedSurface` | 缺能力 | 无约束曲面 |
| `opRuledSurface` | 缺能力 | 可用 Loft 近似，但无 direct API、无 oracle |
| `opFitSpline` | 缺能力 | 无样条拟合 |
| `opCreateIsocline` | 缺能力 | 无等倾线 |
| `opCreateCurvesOnFace` | 缺能力 | 无面上曲线 |
| `opCreateBSplineCurve` | 缺能力 | 无 B 样条曲线 |
| `opCreateBSplineSurface` | 缺能力 | 无 B 样条曲面 |
| `opTessellatedLoft` | 缺能力 | 无 |
| `opDropCurve` | 缺能力 | 无 |
| `opExtractWires` | 缺能力 | 无 |
| `opSplineThroughEdges` | 缺能力 | 无 |
| `opMoveCurveBoundary` | 缺能力 | 无 |

这一组整体是“新曲面内核能力”项目，不是 backend 适配能解决的；当前也没有对应的采集 oracle。

### 3.5 D 组：拓扑/分割（7）

| op | 判定 | 说明 |
|---|---|---|
| `opIntersectFaces` | 缺能力 | 原生 `Imprint` 可作研究起点，但后端无特征 |
| `opSplitByIsocline` | 缺能力 | 无 |
| `opSplitBySelfShadow` | 缺能力 | 无 |
| `opSplitEdges` | 缺能力 | 无 |
| `opSplitFace` | 缺能力 | `Imprint` 可能接近，但未接入 |
| `opFlipOrientation` | 缺能力 | 无 |
| `opMergeContexts` | 缺能力 | 无 |

### 3.6 汇总

| 判定 | A 组 | B 组 | C 组 | D 组 | 合计 |
|---|---:|---:|---:|---:|---:|
| 已覆盖 | 1 | 1 | 0 | 0 | **2** |
| 部分覆盖 | 12 | 4 | 0 | 0 | **16** |
| 缺能力 | 5 | 9 | 14 | 7 | **35** |
| 阻断 | 1 | 1 | 0 | 0 | **2** |
| 合计 | 19 | 15 | 14 | 7 | **55** |

**换句话说：按“能落到现有 FeatureOp/内核”的口径，当前可做的上限约为 18 个 op（2 完整 + 16 部分），其余 37 个需要新原生能力或产品决策。**

---

## 4. 关键不匹配与风险

### 4.1 调用模型不匹配

- op 是**命令式、上下文式**：`opExtrude(context, id, definition)` 直接改变当前几何上下文。
- `FeatureOp` 是**声明式、特征树式**：每次插入一个命名特征，布尔范围由特征链和 operation 决定。
- 一个 op 序列（如 `opExtrude` → `opBoolean`）需要被编译成带 `operation: add/remove/intersect` 的 FeatureOp；不能逐 op 机械翻译。

### 4.2 Query 语义缺失

op 的 `entities: Query` 是一个拓扑查询表达式；后端只有：

- 草图面域下标（`regions`/`regionIndex`）；
- 持久拓扑引用（`nodeId/entityId`，`resolveEdgeRef`/`resolveFaceRef`）；
- 特征/体引用（`sourceFeatureId`、`bodyKey`）。

没有 Onshape 的 94 个 `q*` 函数与拓扑查询求值器。若要做完整 op 运行时，必须先实现 Query 语言，这是独立的大项目。

### 4.3 单位与坐标系

- op 使用 `ValueWithUnits`（如 `1 * inch`）；后端参数是 mm/deg 数字。
- op 的 `Transform`/`Line`/`Vector` 是几何类型；后端用普通对象与世界轴枚举。
- 适配层必须显式换算单位、统一坐标系，不能静默假定。

### 4.4 事务、撤销与持久化

- op 调用不是事务；后端所有写操作必须经 `EditTxn` + `saveChanges`。
- 因此 op 不能作为持久化单位；只能编译成 `FeatureOp` 后由现有链路落库。
- 如果把 op 直接接到 `SolidModelingCommand`，会绕开特征链、撤销、EDE 传播和权限门禁。

### 4.5 内核/许可缺口

- `opThicken`：许可阻断，无法在 backend 绕过。
- `opDeleteFace`：内核策略阻断（删面没有可靠的 cap/repair 种子）。
- full-round fillet、modify fillet、face blend、body draft、replace face、helix、wrap、split face/edges、曲面/曲线：原生 API 未暴露，需要 `imodel-native`/ACIS 侧先做能力验证。
- 这些不是 TypeScript 层能“补”的；在 backend 写 wrapper 只会得到假成功或直接失败。

### 4.6 证据与验收缺口

- `ONSHAPE-OP-LAYER-SPEC.md` 提供的是签名与参数说明，不等于逐 op 的几何 oracle。
- 现有对拍数据主要是 feature 级（体积/质心/拓扑），op 级没有独立语料。
- 曲面/曲线 op 没有采集数据，无法判定“实现正确”。
- 按项目“不伪造”原则：没有后端/内核证据的能力只能标 `partial`/`blocked`，不能标 `strict`。

### 4.7 性能与内存

- 异步求值每次要建 scratch 载体、清缓存、写几何、调内核；op 序列越长，开销越大。
- 628 案例已经出现过内存保护中止（15.6 GB 机器）。把大量 op 串成一次求值会放大该风险。

### 4.8 规则红线

- `ONSHAPE-FEATURE-MIGRATION.md` §0：“运行时唯一建模入口是 `FeatureOp`，不新建第二套建模 API（P0-05/P0-07）。”
- `docs/architecture/` 是内部文档，不得原文搬运到公开仓（P0-07）。
- 因此 **op 层只能作为内部适配/编译层**，不能新增前端可调用的 op RPC。

---

## 5. 建议

### 5.1 定位建议

**R1（必须）：op 层只做内部语义适配，不新增 RPC。**
op 调用不进入公开契约、不落库、不暴露给前端或 AI 工具层；对外仍是 `FeatureOp`。

**R2（必须）：以 FeatureOp 为持久化单位。**
op 序列先编译成 FeatureOp 序列，再走 `FeatureService.applyOp`；事务、撤销、权限、EDE 全部复用现有链路。

**R3（推荐）：只做有内核支撑的子集，不做 55 个。**
首批范围建议 18 个：

```text
A 组：opExtrude, opRevolve, opSweep, opLoft, opFillet, opChamfer,
      opShell, opHole, opDraft, opBoolean, opPattern, opSplitPart, opTransform
B 组：opOffsetFace, opMoveFace, opPlane, opPoint, opPolyline
```

其中 `opBoolean`、`opOffsetFace` 可直接映射；其余按“部分覆盖”标注能力边界，不承诺未实现分支。

**R4（必须）：原生缺口单独立项。**
`opFullRoundFillet`、`opModifyFillet`、`opFaceBlend`、`opBodyDraft`、`opDeleteFace`、`opReplaceFace`、`opHelix` 等，先在 `imodel-native` 做 ACIS 可行性 spike，确认 API/许可后再排 backend 工作。不要在 backend 先写“看起来能跑”的近似实现。

**R5（不建议）：FeatureScript 解释器 / 完整 op 运行时。**
除非产品明确要执行第三方 FeatureScript，否则不投入。即使要做，也应作为独立项目评估 Query 语言、单位系统和沙箱。

### 5.2 三种方案对比

| 方案 | 内容 | 代价 | 结论 |
|---|---|---|---|
| A. 公开 op RPC | 55 个 op 做成后端 API | 极高；违反规则；事务/撤销/权限要重建 | **拒绝** |
| B. 内部 OpCompiler + 子集适配 | op 序列 → FeatureOp 序列；只做 18 个 | 中；可增量交付；复用现有链路 | **推荐** |
| C. 内核 OpWrapper | 在 `AsyncFeatureEval` 内统一 carrier/cache/command 调用 | 低；减少重复代码 | **可并行做**，但不解决语义缺口 |
| D. FeatureScript 解释器 | 完整运行时 | 极高；无 oracle | **不推荐** |

### 5.3 建议的模块划分（若启动）

```text
luban-backend/modeling-server/src/op/
  OpTypes.ts        // 内部 op 调用类型（只覆盖子集；不是公开契约）
  OpMapping.ts      // op → FeatureParams/FeatureOp 的纯映射表
  OpCompiler.ts     // op 序列 → FeatureOp 序列（处理布尔范围/临时体/顺序）
  OpCapability.ts   // 每个 op 的 supported/partial/blocked 判定与原因
  index.ts          // 仅 backend 内部导入；不注册 RPC
```

约束：

- 不新增 `LubanFeatureRpcInterface` 方法；
- 不新增 shared 包的公开类型（除非先 ADR + 版本 bump）；
- `OpCompiler` 输出仍是现有 `FeatureOp`；
- 所有 op 适配测试用现有 StandaloneDb/CorpusReplay 通道，不另建持久化格式。

---

## 6. 实施计划

### Phase 0：范围与契约（约 1 周）

**目标**：把“做哪些 op、做到什么程度”钉死，避免范围蔓延。

- 产出 `ONSHAPE-OP-LAYER-IMPLEMENTATION-ASSESSMENT.md`（本文）。
- 产出机器可读的 `op-coverage.json`：55 个 op 的判定、对应特征、缺口、证据。
- 写 ADR（暂定 `ADR-OP-01`）：op 层仅内部适配，不新增公开 API。
- 确认首批 18 个 op 的验收口径（哪些分支算 partial，哪些必须拒收）。
- 更新 `docs/architecture/README.md` 索引。

**验收**：coverage 文件覆盖 55/55；每项有判定与理由；现有 `check-all` 不回归。

### Phase 1：OpCompiler 骨架 + A 组映射（约 2 周）

**目标**：把 13 个 A 组 op 编译成 FeatureOp 序列。

- 新建 `src/op/` 模块（内部导入，不注册 RPC）。
- 实现 `OpCompiler`：处理 op 序列、临时体、布尔范围（new/add/remove/intersect）、顺序依赖。
- 先做 `opExtrude`/`opBoolean`/`opFillet`/`opChamfer`/`opShell`/`opHole` 六个高频 op。
- 再补 `opRevolve`/`opSweep`/`opLoft`/`opDraft`/`opPattern`/`opSplitPart`/`opTransform`。
- 测试：与直接构造 FeatureOp 的路径对比体积、bbox、body 数；覆盖失败分支（不支持的分支必须抛明确错误）。

**验收**：13 个 op 有映射与测试；不改变现有 `FeatureService` 行为；不支持分支 100% 显式拒收。

### Phase 2：B 组简单 op（约 2–3 周）

**目标**：补齐引用几何/删除/基础实体。

- `opPlane` → `cPlane`
- `opPoint` / `opPolyline` → 草图实体
- `opOffsetFace` / `opMoveFace` → `moveFace`
- `opDeleteBodies` → 评估新增 `deleteBodies` 特征（或复用现有删除链路）
- `opSphere` → 评估用 `revolve`/`sweep` 组合，标注 `partial`
- `opBoolean` 的 Query→BodyRef 转换补全

**验收**：对应 op 的语料/场景回放通过；不支持的分支保持显式拒收。

### Phase 3：高价值内核缺口（约 4–6 周，原生主导）

**目标**：解决真正限制 feature parity 的 7 个缺口。

候选：

```text
opFullRoundFillet, opModifyFillet, opFaceBlend, opBodyDraft,
opDeleteFace, opReplaceFace, opHelix
```

每个缺口的流程：

1. `imodel-native`/ACIS API 可行性 spike（能否调用、许可是否允许）。
2. 原生 op 接入 `SolidModelingCommand` + capability policy。
3. backend 特征求值 + schema + 失败语义。
4. 对拍/回归；不能达标的标 `blocked`，不做假成功。

**验收**：每个 op 有原生证据与 backend 测试；`blocked` 的要留下明确原因。

### Phase 4：C 组曲面/曲线（约 6–10 周，独立项目）

**目标**：仅在产品明确需要时启动。

- 需要新的曲面/曲线内核 API（boundary/fill/ruled/BSpline/curve-on-face 等）。
- 需要先补采集 oracle；没有 oracle 不进入实现。
- 建议作为独立“曲面内核能力”项目，不与 op 适配层捆绑。

### Phase 5：composite/mate/import（待产品决策）

- `opCreateCompositePart`、`opModifyCompositePart`、`opMateConnector`、`opImportForeign`。
- 这些更接近装配/导入产品能力，不是几何原语；先做产品决策。

### 6.1 总工作量粗估

| 阶段 | 估算 | 说明 |
|---|---:|---|
| Phase 0 | 1 周 | 文档/coverage/ADR |
| Phase 1 | 2 周 | 13 个 A 组 op 映射 |
| Phase 2 | 2–3 周 | 5 个 B 组 op + deleteBodies 评估 |
| Phase 3 | 4–6 周（原生） | 7 个高价值缺口；不含 ACIS 深度改造 |
| Phase 4 | 6–10 周 | 曲面/曲线，独立项目 |
| Phase 5 | TBD | 产品决策 |

> 估算假设：1 名熟悉该链路的工程师；不含 ACIS 授权采购、原生大改和曲面数学研究。实际以 spike 结果为准。

### 6.2 验收原则

- 每个 op 的判定必须有代码/内核证据；`partial` 必须列出缺失分支。
- 不支持的分支必须显式拒收，不得静默近似或假成功。
- 只有通过语料/场景对拍的能力才可升级；曲面 op 在没有 oracle 前不得声称完成。
- 所有持久化仍是 `FeatureOp`；冷重开重建结果必须一致。
- 不新增公开 API；不把内部文档搬入公开仓。

---

## 7. 最终结论

**可以实现，但不是“把 55 个 op 函数搬进 backend”。**

- 以当前内核能力，**2 个 op 可完整映射、16 个可部分映射**；这 18 个足以支撑导入转换和大部分特征组合需求。
- **35 个 op 缺原生能力**，其中 7 个是高价值缺口，需要 `imodel-native`/ACIS 先开口。
- **2 个 op 被许可/内核策略阻断**，backend 无法绕过。
- 正确形态是**内部 op → FeatureOp 编译器/适配层**，不是新的 op RPC，也不是 FeatureScript 解释器。
- 建议先批准 Phase 0–1（约 3 周），用实际映射结果验证收益，再决定是否投入 Phase 3 的原生缺口。

---

## 附录 A：代码索引（2026-12-11 基线）

| 主题 | 文件:行 |
|---|---|
| 特征类型注册（21 种） | `luban-backend/modeling-server/src/feature/FeatureTypeRegistry.ts:1551-1578` |
| 写入口 | `luban-backend/modeling-server/src/feature/FeatureService.ts:6360` / `:6431` |
| 同步内核入口 | `luban-backend/modeling-server/src/feature/FeatureEngine.ts:138` |
| 同步求值 | `FeatureEngine.ts:791` / `:842` |
| 孔求值 | `FeatureEngine.ts:575` |
| 异步求值 | `AsyncFeatureEval.ts:103/143/265/326/378/525/582/630/824/1060/1179/1272/1403/1450/1598/2180` |
| PSBRep 38 op 枚举 | `tiangong-kaiwu/luban-cad/packages/editor/backend/src/EditBuiltInCommand.ts:658` |
| PSBRep 能力策略 | 同上 `:711` |
| `createBRepGeometry` 11 op | `tiangong-kaiwu/itwinjs-core/core/common/src/geometry/ElementGeometry.ts:200` |
| BRep 能力策略 | 同上 `:240` |
| blocked 能力消息 | `tiangong-kaiwu/luban-cad/packages/editor/common/src/BlockedCapabilities.ts` |
| 迁移规则（唯一入口/不新增 API） | `docs/architecture/ONSHAPE-FEATURE-MIGRATION.md` §0、§2.3、§5 |
| op 层规范 | `docs/architecture/ONSHAPE-OP-LAYER-SPEC.md` |
| 状态定义 | `tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md` |

## 附录 B：判定明细（机器可读建议）

建议后续生成 `op-coverage.json`，结构示例：

```json
{
  "schema": "luban-op-coverage/v1",
  "source": "ONSHAPE-OP-LAYER-SPEC.md@v0.6",
  "generatedAt": "2026-12-11",
  "ops": [
    {
      "name": "opExtrude",
      "group": "A",
      "status": "partial",
      "backend": ["extrude", "faceExtrude"],
      "kernel": ["Sweep", "Unite", "Subtract", "Intersect"],
      "gaps": ["edges-to-sheet", "up-to-body", "start-end-bound-combinations", "face-query"],
      "evidence": ["FeatureTypeRegistry.ts:1551", "FeatureEngine.ts:842"]
    }
  ]
}
```

该文件只作为内部能力账本，不进入公开仓。

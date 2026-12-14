# Onshape 功能迁移到 LubanCAD 的实现流程

> **内部工作区文档**：包含私有仓实现细节与内部证据指针，不得原文搬运到公开仓
> `tiangong-kaiwu/`（P0-07）。公开摘要见 `tiangong-kaiwu/docs/ONSHAPE-LIVE-REPLICATION.md`。
> 路径均相对工作区根目录；行号基于 2026-11-26 代码，改动后以代码为准。

- 状态：内部实现说明（2026-11-26）
- 适用范围：`onshape-parity-data` → `tiangong-kaiwu/luban-cad/packages/shared` → `luban-backend/modeling-server` → `imodel-native` → 验收与分级
- 前置/数据来源：[Onshape 对拍数据仓的采集与派生流程](./ONSHAPE-PARITY-DATA-COLLECTION.md)
- 关联：`tiangong-kaiwu/docs/ONSHAPE-LIVE-REPLICATION.md`、`tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md`、`tiangong-kaiwu/docs/adr/0003`、`0005`、`0006`

## 0. 结论

LubanCAD 不移植 Onshape 源码（Onshape 闭源，也不存在可合法解码的私有协议）。
迁移的实际做法是：

> 用 Onshape 的真实特征参数、草图和几何结果作为 oracle，
> 把每个特征**语义映射**成产品的 `FeatureOp`，
> 再由后端把该特征**拆成内核原语组合**重新实现，
> 最后用逐 feature / 逐 body 的体积、质心、拓扑、特征树和持久化行为对拍。

三个关键判断：

1. **scenario / live-spec 是测试与证据契约，不是运行时 API**（ADR-0003）。
2. **运行时唯一建模入口是 `FeatureOp`**，不新建第二套建模 API（P0-05/P0-07）。
3. **没有证据的能力不得声称完成**；近似必须标注，`approx` 不得进入严格目录。

## 1. 总体链路

```
Onshape（黑盒）
  │ ① 采集：API corpus + UI 证据 + 可编辑副本 DXF
  ▼
onshape-parity-data（数据仓）
  │ ② 转换：features/sketches → scenario / live-spec（IR）
  ▼
@luban-cad/shared（契约）
  │ ③ FeatureOp / FeatureParams / zod schema / 版本号
  ▼
modeling-server（执行）
  │ ④ FeatureService：门禁 → zod 校验 → EditTxn → 特征链 → 求值
  │ ⑤ FeatureEngine / AsyncFeatureEval：拆成内核原语
  ▼
imodel-native（内核）
  │ ⑥ ACIS / 真形：Sweep / Unite / Subtract / Intersect / Loft / Spin / Blend / Chamfer / Hollow
  ▼
验收与分级
  │ ⑦ CorpusReplay + live e2e + 四维判定 → strict / approx / blocked
  ▼
能力账本 + 公共目录（仅 strict && publicEligible）
```

## 2. 各层实现

### 2.1 采集层（onshape-parity-data）

采集产物不是截图，而是可计算的数据：

- 文档 / Part Studio 元数据
- `features.json`：Onshape 特征类型、参数、查询串
- `sketches.json` / `sketchMatrix`：草图平面与已求解实体
- `massproperties.per-part.json`：逐 body 体积、质量、质心
- `parts.json`、特征树、rollback 体积
- UI 证据：对话框截图、DOM 轮廓、ARIA、选择器
- 可编辑副本导出的 DXF（精确草图）

工具：`tools/discover.mjs`、`tools/collect.mjs`、`tools/browse-collect.mjs`、`tools/capture-ui.mjs`。

### 2.2 转换层：Onshape → IR

入口：`onshape-parity-data/tools/scenario/from-onshape-v2.mjs`

按 Onshape `featureType` 分发（约 2920 行）：

```js
if (type === "newSketch") scenarioFeatures.push(convertSketch(...));
else if (type === "extrude") scenarioFeatures.push(convertExtrude(feature));
else if (type === "revolve") ...
else if (type === "hole") ...
else if (type === "cPlane") ...
```

转换不是"字段改名"，而是语义翻译。以 `convertExtrude`（1473 行）为例：

- `endBound`：`BLIND / THROUGH_ALL / UP_TO_NEXT / UP_TO_SURFACE / UP_TO_VERTEX`
- `operationType`：`NEW / ADD / REMOVE / INTERSECT`
- `symmetric`、`oppositeDirection`
- 选择集分类：
  - `qSketchRegion` → `sketchRegions`
  - `imprint` → `imprintFace`（草图面/材料面域，不是实体 BRep 面）
  - `CAP_FACE / SWEPT_FACE` → 面上拉伸 / 面驱动
- 多面域 `deterministicIds` → `regions`；有 `PROFILE_AREA_EVIDENCE` 时按面积唯一匹配，否则标 `regionRisk`
- 不支持的 `bodyType=THIN / SURFACE` **显式 dropped**，不得按 SOLID 近似

其他转换器：

| 转换器 | 行号 | 关键映射 |
|---|---:|---|
| `convertSketch` | 252 | `sketchMatrix` → 平面、实体、约束；未映射约束进 `droppedItems` |
| `convertCPlane` | 706 | `OFFSET` → 基准面 + 偏移；`PLANE_POINT` → origin/flip；其他 → 三点等价平面（`constructionApprox`） |
| `convertExtrude` | 1473 | 终止条件、布尔、方向、draft、第二方向、选择集 |
| `convertRevolve` | 1746 | 轴实体、角度、面域 |
| `convertHole` | 1817 | `SIMPLE / C_BORE / C_SINK`；`THROUGH / BLIND / UP_TO_NEXT / UP_TO_ENTITY`；孔径/孔深/沉头/锥口/钻尖角 |
| `convertChamfer` | 2069 | mode / 距离 / 角度 / 边引用 |
| `convertFillet` | 2807 | 半径 / 边引用 / propagateSmooth |

不映射的内容必须进 `droppedItems`（例如孔螺纹、间隙、多深度表；extrude 的 THIN/SURFACE）。

### 2.3 契约层（@luban-cad/shared）

文件：`tiangong-kaiwu/luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`

- `LubanFeatureType`（250 行）：21 种特征类型
- `FeatureParams`（1128 行）：参数联合
- `FeatureOp`（1148 行）：`insertFeature / updateParams / deleteFeature / setFeatureSuppressed / reorderFeature / updateSketchConstraint / undo / redo …`
- `applyFeatureOp` RPC（1490 行）

契约变更规则：

- 任何 `FeatureOp` / `FeatureParams` 形状变更必须先 ADR，再 bump shared 版本
- 旧载荷兼容或缺省语义必须明确，禁止静默改变字段含义
- 不新增平行建模 API；front-end 不做本地几何求值

### 2.4 执行层（modeling-server）

文件：`luban-backend/modeling-server/src/feature/FeatureService.ts`

`applyOpInternal`（2292 行）的顺序：

1. 只读 / 墓碑 / legacy 写保护门禁
2. `writeLeases.assertHeld`（写租约）
3. `ensureWarm(true)`：冷缓存 / 进程重启后的全链重建
4. **txn 之前** `parseFeatureParams(op.featureType, ...)`（2340 行）：zod 校验，拒收则零变更
5. `planInsert`：解析目标 body、链局部 prev
6. `new EditTxn(...)`（2525 行）
7. 分派：`applyInsertBoolean` / `applyInsertMulti` / `applyInsert` / `applyInsertSketch`（2533–2564 行）
8. `txn.saveChanges`：EDE 传播；必要时 `pushChanges`
9. 失败语义：status=1，保留旧几何，不静默 no-op

`applyInsert`（3211 行）做与 Onshape 特征树对应的工作：

- `insertFeatureElement(...)` 落特征元素（3240 行）
- 重连特征链：`prev → feature`、`feature → body`；`cPlane` 不挂 body
- 有 `sketchId` 时：
  - `ensureSketchSolved`（首次消费即解算）
  - 面域越界校验（`extrudeRegionIndices`）
  - revolve 轴校验（`resolveRevolveInputs`）
  - 建 `sketch → feature` 驱动边与投影驱动边
  - 同步类型立即 `evaluateFeature`；异步类型交给 `preEvaluateDirty`

### 2.5 求值层：拆成内核原语

文件：`luban-backend/modeling-server/src/feature/FeatureEngine.ts`、`.../AsyncFeatureEval.ts`、`.../FeatureTypeRegistry.ts`

`FeatureTypeRegistry`（1171 行注册函数；1551–1578 行注册表）把每种特征绑定到：

```ts
registerFeatureType("hole", {
  schema: holeSchema,
  booleanOp: "subtract",
  requiresUpstream: true,
  formFields: holeFormFields,
});
registerFeatureType("fillet", {
  schema: filletSchema,
  requiresUpstream: true,
  evaluateAsync: evaluateFilletAsync,
  formFields: filletFormFields,
});
```

- `booleanOp` 有值 = 同步轮廓扫掠类
- `evaluateAsync` 有值 = 异步预求值类（走载体 + 内核命令）
- `formFields` 驱动前端表单

关键实现：

| 特征 | 实现 | 内核原语 |
|---|---|---|
| extrude | `evaluateSweepFeatureInto`（754 行） | Sweep + Unite/Subtract/Intersect |
| hole | `evaluateHoleInto`（512 行） | 圆柱 Sweep + Subtract；沉头加圆柱；锥口 Loft |
| revolve | `evaluateRevolveAsync`（518 行） | `spinFaces`；全周拆两个半周再 Unite |
| fillet | `evaluateFilletAsync`（142 行） | `blendEdges` |
| chamfer | `evaluateChamferAsync`（262 行） | `chamferEdges` |
| shell | 注册表异步求值 | `hollowFaces` |
| 布尔 | `booleanAdd/booleanSubtract/booleanBodies` | Unite / Subtract / Intersect |

内核收口：`FeatureEngine.runKernel`（75 行）

```ts
const status = db.createBRepGeometry({
  operation,
  entryArray,
  onResult: (info) => { out = info.entryArray; },
});
```

`db.createBRepGeometry` 进入 `imodel-native` 的 BRepCore（ACIS / 真形）。
草图求解走 `SketchSolve.ts` + `sketch/SlvsSolver.ts`（libslvs）+ `native/slvs/addon.cc`。

`extrude` 的终止条件在求值层真实实现，不允许前端换算成固定深度伪装：

- `blind`：直接用 `distance`
- `throughAll`：按上游体求贯穿距离
- `upToSurface` / `upToNext`：解析目标面/最近平行面
- `upToVertex`：解析目标顶点
- `THIN`：外环 Sweep − 内偏置 Sweep
- `draft`：远端截面偏置
- `secondDirection`：第二次 Sweep 后并入同一工具体

### 2.6 验收层

1. **语料回放**：`luban-backend/modeling-server/src/feature/CorpusReplay.test.ts`
   - 语料 → IR → `StandaloneDb` → `applyOp insertSketch` → `applyOp insertFeature`
   - full 模式逐特征与 Onshape rollback 体积对拍，失败定位第一条发散特征
   - 面域歧义用 `regionAreas` 唯一匹配；匹配不上即失败，不回退猜测
2. **真栈 e2e**：`tiangong-kaiwu/luban-cad/apps/web/e2e/examples/live/run-live.ts`
   - live-spec 步骤 → `insertSketch`（133 行）/ `insertFeature`（280 行起）
   - 真实 web + MS + iModel + native，读 `getMassPropertiesRpc` 等断言
3. **状态判定**：`tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md`
   - 能力：`full / partial / gated / blocked-* / excluded / planned`
   - 示例：`strict / approx / blocked / excluded`
   - 四维：geometry / constraints / ui / persist
   - 几何容差：单 body 体积 ≤0.5%，质心 ≤0.05 mm 或 bbox 对角 0.01%

## 3. 迁移一个新特征的 checklist

1. **取证**：采集目标特征的 features/sketches/massproperties + UI 对话框证据；登记 oracle 来源。
2. **定边界**：哪些参数/分支支持，哪些必须 `dropped` 或 `blocked`；不支持的不得近似冒充。
3. **契约**：`LubanFeatureType` + `FeatureParams` + zod schema + 版本 bump；必要时先写 ADR。
4. **转换器**：`from-onshape-v2.mjs` 增加 `convertX`，补 `droppedItems` 规则与单测。
5. **注册表**：`registerFeatureType` 绑定 schema、`booleanOp` 或 `evaluateAsync`、`formFields`。
6. **后端求值**：优先用既有内核原语组合；同步 vs 异步路径明确；失败保留旧几何。
7. **事务/链**：`FeatureService` 的 insert/update/preview 三个分支同步修改，保持拒收文案一致。
8. **UI**：有 UI 证据才做控件；入口 gating 与能力账本一致。
9. **测试**：单元 → 契约 → StandaloneDb → corpus replay → 真栈 e2e → push + 冷重开。
10. **账本**：更新 capability ledger 与示例状态；只有四维全绿才可升 `strict`。

## 4. 典型案例

### 4.1 Extrude

```
Onshape features.json
  → convertExtrude：endBound / operation / symmetric / selection / booleanScope
  → FeatureOp insertFeature { featureType:"extrude", params:{ sketchId, regions, distance, endBound, ... } }
  → evaluateSweepFeatureInto
  → Sweep / Unite / Subtract / Intersect
```

要点：

- `sketchId` 与内联 `profile` 互斥（schema 拒收）
- `regions` 多选，缺省 `[0]` 最大面域；越界在 op 边界拒收
- `THIN`、`draft`、`secondDirection` 各自的互斥规则在 schema 与求值层双重守卫

### 4.2 Hole

```
Onshape hole 特征
  → convertHole：style / endBound / 孔径 / 孔深 / 沉头 / 锥口 / 钻尖角 / 孔位顶点
  → FeatureOp insertFeature { featureType:"hole" }
  → evaluateHoleInto
  → 圆柱 Sweep + Subtract（沉头加圆柱，锥口 Loft）
```

要点：

- 孔位来自草图 point 或曲线顶点（`pointIds` / `vertexRefs`）
- `UP_TO_ENTITY` 用采集的静态计算深度 + `endApprox`，不是真正的 up-to-entity
- 螺纹 / 间隙 / 多深度表未映射，显式 dropped

### 4.3 Revolve

```
Onshape revolve
  → convertRevolve：轴实体、角度、面域
  → evaluateRevolveAsync
  → spinFaces（全周拆两个半周 + Unite）
```

要点：

- 轴必须在草图内，op 边界先 `resolveRevolveInputs` 校验
- 含孔面域：外环成体 − 逐孔成体（CSG 合成）
- 全周旋转的内核行为差异由"两个半周 + Unite"补偿

### 4.4 Fillet / Chamfer

```
边选择器（几何签名）→ resolveEdgeRef → FilletEdgeRef { edge }
→ evaluateFilletAsync → blendEdges(edges[], radii[])
```

要点：

- `radii` 必须与边数等长的数组（原生契约偏差）
- 边引用失效 → status=1 级联，保留旧几何
- 分裂片集合（同一整圆被拆多段）可 `all:true` 收集

### 4.5 CPlane

```
Onshape cPlane
  → convertCPlane：OFFSET / PLANE_POINT / 其余三点等价
  → FeatureOp insertFeature { featureType:"cPlane" }
  → cPlane 求值器生成平面特征
  → 后续草图用 planeFeatureName 引用平面快照
```

要点：

- `cPlane` 不附着 body，只建依赖/排序边
- 被引用平面改参/删除受产品守卫
- 三点等价标 `constructionApprox`

## 5. 边界与"不伪造"原则

代码中可直接看到的边界：

- `convertExtrude`：`bodyType !== SOLID` 显式 dropped（THIN/SURFACE 不按实体近似）
- `convertHole`：螺纹 / 间隙 / 多深度表 dropped
- `convertCPlane`：无法世界轴对齐时用三点等价平面并标 `constructionApprox`
- 面域选择：有证据按面积唯一匹配，否则 `regionRisk`，不按面积猜
- `UP_TO_ENTITY` 孔：静态深度 + `endApprox`
- 自定义特征 / FeatureScript / 钣金 / 导入体：明确 `excluded` 或 `blocked`
- 不做 Onshape 私有二进制协议解码

验收纪律：

- 没有后端/内核证据的 UI 全绿降级为 `partial` 或 `gated`
- 近似几何不得支撑 `full`
- 写失败必须 status=1，保留旧几何；静默 no-op 视为缺陷
- 公共目录只由 `strict && publicEligible` 生成

## 6. 当前规模（2026-11-26 快照，基线以命令输出为准）

- 数据仓：526 文档 / 1,554 Part Studio / 1,685 三态行 / 38 live-spec / 24 corpus-v2
- 能力账本（2026-11-19）：126 行，`partial` 73 / `gated` 51 / `blocked` 2
- 示例三态（2026-11-21）：`strict` 0 / `approx` 50 / `blocked` 1,476 / `excluded` 159

> 上述数字为整理时快照，不写入公开仓、不作为发布基线；以
> `node tools/build-tristate-registry.mjs`、`node scripts/parity/build-capability-ledger.mjs`
> 等命令的实际输出为准。

结论：主链路与大量特征族已打通，但大多数示例尚未达到 strict；迁移仍在"从能建到可核验"的阶段。

## 7. 与 AI 自动建模的关系

迁移链路已经定义了 AI 建模该用的工具层：

| AI 工具 | 产品接口 |
|---|---|
| `createSketch` | `FeatureOp { kind:"insertSketch" }` |
| `extrude / revolve / hole / fillet / …` | `FeatureOp { kind:"insertFeature", featureType, params }` |
| 改参 | `FeatureOp { kind:"updateParams" }` |
| 删除/抑制/重排 | `deleteFeature / setFeatureSuppressed / reorderFeature` |
| 观测特征树 | `getFeatureTree` |
| 观测草图/面域 | `getSketch` / `listSketches` |
| 观测体 | `getBodies` + `getMassProperties` |
| 边/面寻址 | `resolveEdgeRef` / `resolveFaceRef` |

AI 不应驱动 Onshape UI 坐标，也不应生成 DXF 作为最终产物；UI 自动化（路线 B）只用于采集证据和演示。

AI 闭环的最小构成：

1. **Planner**：需求 → 计划 IR（特征序列 + 参数 + 假设 + 验收）
2. **Executor**：计划 IR → `FeatureOp` 序列
3. **Observer**：`getFeatureTree / getSketch / getBodies / getMassProperties`
4. **Verifier**：独立验收基准（体积、质心、bbox、孔位、拓扑、重建）
5. **Repair**：失败分类 → 计划补丁 → 重试（有预算、有审计）

关键约束：**验证基准必须独立于执行器**。用 spec 自己的参数回读几何只能证明"执行器照做了"，
不能证明"做对了"；孔位偏移时体积不变就是典型反例。

## 8. 代码索引

| 层 | 职责 | 文件:行（相对工作区根） |
|---|---|---|
| 转换 | 特征分发 | `onshape-parity-data/tools/scenario/from-onshape-v2.mjs:2920` |
| 转换 | 草图 | `onshape-parity-data/tools/scenario/from-onshape-v2.mjs:252` |
| 转换 | cPlane | `onshape-parity-data/tools/scenario/from-onshape-v2.mjs:706` |
| 转换 | extrude | `onshape-parity-data/tools/scenario/from-onshape-v2.mjs:1473` |
| 转换 | revolve | `onshape-parity-data/tools/scenario/from-onshape-v2.mjs:1746` |
| 转换 | hole | `onshape-parity-data/tools/scenario/from-onshape-v2.mjs:1817` |
| 契约 | 特征类型 | `tiangong-kaiwu/luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:250` |
| 契约 | 参数联合 | `tiangong-kaiwu/luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1128` |
| 契约 | FeatureOp | `tiangong-kaiwu/luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1148` |
| 契约 | RPC | `tiangong-kaiwu/luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1490` |
| 执行 | op 入口 | `luban-backend/modeling-server/src/feature/FeatureService.ts:2242` |
| 执行 | 校验/事务 | `luban-backend/modeling-server/src/feature/FeatureService.ts:2292` / `:2340` / `:2525` |
| 执行 | 插入与链 | `luban-backend/modeling-server/src/feature/FeatureService.ts:3211` |
| 求值 | 内核入口 | `luban-backend/modeling-server/src/feature/FeatureEngine.ts:75` |
| 求值 | 同步特征 | `luban-backend/modeling-server/src/feature/FeatureEngine.ts:715` / `:754` |
| 求值 | 孔 | `luban-backend/modeling-server/src/feature/FeatureEngine.ts:512` |
| 求值 | fillet/chamfer | `luban-backend/modeling-server/src/feature/AsyncFeatureEval.ts:142` / `:262` |
| 求值 | revolve | `luban-backend/modeling-server/src/feature/AsyncFeatureEval.ts:518` |
| 注册 | 类型注册 | `luban-backend/modeling-server/src/feature/FeatureTypeRegistry.ts:1171` / `:1551-1578` |
| 注册 | hole schema | `luban-backend/modeling-server/src/feature/FeatureTypeRegistry.ts:283` |
| 注册 | cPlane schema | `luban-backend/modeling-server/src/feature/FeatureTypeRegistry.ts:1017` |
| 验收 | 语料回放 | `luban-backend/modeling-server/src/feature/CorpusReplay.test.ts` |
| 验收 | 真栈 runner | `tiangong-kaiwu/luban-cad/apps/web/e2e/examples/live/run-live.ts:133/280` |
| 验收 | 状态定义 | `tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md` |

## 9. 术语

- **corpus**：从 Onshape 采集的原始 API/UI 数据
- **oracle**：判定对错的权威期望值（Onshape mass properties / DXF / 已求解实体）
- **IR**：scenario / live-spec，描述"怎么建"，是测试契约
- **FeatureOp**：产品运行时唯一写入口
- **strict**：四维全绿；**approx**：有证据的近似；**blocked**：无法达标且不能近似
- **冷重开**：关闭并重新打开 iModel 后重建结果一致

## 10. 相关文档

- [AI 自动化建模方案](./AI-AUTOMATED-MODELING-PLAN.md) — 以 `FeatureOp` 为工具层的 Agent 闭环
- [IR 还是直连 FeatureOp？设计取舍说明](./ONSHAPE-IR-DESIGN-RATIONALE.md) — 为什么保留 IR
- [Onshape → LubanCAD 能力迁移技术方案可行性报告](./ONSHAPE-PARITY-FEASIBILITY-REPORT.md) — 方案的可行性、风险与阶段建议
- [Onshape 对拍数据仓的采集与派生流程](./ONSHAPE-PARITY-DATA-COLLECTION.md) — 本文的数据从哪来
- `tiangong-kaiwu/docs/ONSHAPE-LIVE-REPLICATION.md` — 公开仓的操作规则与 live 复刻经验
- `tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md` — strict/approx/blocked 与四维判定
- `docs/ai-memory/topics/onshape-parity-pipeline.md` — 工作区记忆中的对拍链路索引

## 11. 变更记录

- 2026-11-26：基于转换器、shared 契约、FeatureService、FeatureEngine、AsyncFeatureEval、注册表、CorpusReplay 与 live runner 的当前实现整理；与
  [ONSHAPE-PARITY-DATA-COLLECTION.md](./ONSHAPE-PARITY-DATA-COLLECTION.md) 建立双向链接。

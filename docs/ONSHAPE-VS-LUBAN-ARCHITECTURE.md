# Onshape 与 LubanCAD 技术架构对比

| 项目 | 内容 |
|---|---|
| 日期 | 2026-12-11 |
| 范围 | Onshape 的可观测公开层（FsDoc / 特征树 / REST）与 LubanCAD 当前代码基线 |
| 目的 | 解释两套架构为什么不同、差异落在哪些层、对建模/迁移/扩展意味着什么 |
| 相邻文档 | `ONSHAPE-OP-LAYER-IMPLEMENTATION-ASSESSMENT.md`、`ONSHAPE-FEATURE-MIGRATION.md`、`ONSHAPE-IR-DESIGN-RATIONALE.md`、`FSDOC-OVERVIEW.md` |
| 保密 | 内部工作区文档，含私有实现细节，不得原文搬运到公开仓（P0-07） |

---

## 0. 结论摘要

两者目标相同（参数化特征建模），但**层边界切在不同位置**：

- **Onshape**：建模逻辑写在 **FeatureScript** 里。UI 调 feature 函数，feature 函数调 `op*` 几何原语；对外 REST 也是“特征类型 + 参数 JSON”。它是一个**脚本运行时内的分层**。
- **LubanCAD**：建模逻辑写在 **backend TypeScript + 原生内核**里。前端只发 `FeatureOp` 写命令；后端 `FeatureService` 做门禁/事务/特征链，`FeatureEngine` / `AsyncFeatureEval` 把特征拆成原生原语；持久化在 iModel/ECDb。它是一个**产品服务边界上的分层**。

```text
Onshape：UI → feature 函数（FeatureScript）→ op*（FeatureScript）→ 几何
LubanCAD：UI → FeatureOp（JSON 写命令）→ featureType 求值器（TS）→ 原生 op（C++/ACIS）→ 几何
```

因此：

- **不能按函数名 1:1 移植**：Onshape 的 feature/op 是闭源运行时内部实现，Luban 没有同构的运行时。
- **能按语义迁移**：用 Onshape 的参数和几何结果做 oracle，把特征重实现为 `FeatureOp` + 内核原语组合。
- **`FeatureOp` 更像 Onshape 的“外部特征命令/特征树操作”**，而不是它的内部 op 函数。

---

## 1. 对比口径与边界

### 1.1 本文能依据什么

- Onshape 的**公开 FsDoc**：838 个唯一函数，分为 feature 54 / op 55 / sk 15 / helper 409 / 其它 305（`docs/reference/onshape/FSDOC-OVERVIEW.md`）。
- Onshape 的**可观测行为**：REST `features.json` / `sketches.json` / `massproperties`、UI 对话框与截图、DXF 等采集证据（`onshape-parity-data`）。
- LubanCAD 的**当前代码**：`luban-backend/modeling-server`、`tiangong-kaiwu/luban-cad`、`tiangong-kaiwu/itwinjs-core`、`imodel-native`。
- 工作区内部文档：迁移流程、可行性报告、IR 取舍、op 层规范。

### 1.2 本文不声称什么

- 不声称知道 Onshape 的私有内部实现（事务、权限、再生引擎、私有协议）。
- 不声称 Onshape 的几何内核名称/版本；本仓库只通过几何结果对拍，不依赖内核内部。
- 不把“公开 FsDoc 函数”误当成“UI 功能数量”或“对外 API 数量”。

> 证据原则：**可观测的才写，不可观测的只说“不可观测”**。这与工作区“不伪造”原则一致。

---

## 2. Onshape 架构

### 2.1 产品与文档模型

从可观测行为看，Onshape 的核心对象是：

- **Document**：云端文档容器。
- **Part Studio**：参数化零件建模环境，包含草图、特征树、body。
- **Assembly / Drawing**：装配与工程图（不在本次 parity 范围）。
- **Feature tree**：按顺序排列的特征；改参后重新求值（regeneration）。
- **Version / workspace**：文档版本与工作区。

对 Luban 迁移而言，最关键的是 **Part Studio + 特征树 + 可编辑参数**，而不是 UI 像素。

### 2.2 分层结构

```text
Onshape UI（工具栏、对话框、特征树）
  │
feature 层：54 个 feature 函数
  │  extrude / revolve / loft / sweep / thicken / enclose
  │  fillet / chamfer / hole / shell / rib / externalThread / modifyFillet
  │  linearPattern / circularPattern / curvePattern / mirror / splitPart / booleanBodies
  │  sheetMetal* / frame* / curve* / helix / importDerived / decal / tag ...
  │  负责参数、选择集、错误提示、特征树语义
  ├── op 层：55 个 op* 几何原语
  │     opExtrude / opRevolve / opSweep / opLoft / opFillet / opBoolean ...
  │     直接操作几何上下文，生成/修改 BRep、曲面、曲线
  ├── sk 层：15 个 sk* 草图原语
  └── helper：409 个 q*/ev*/can*/is*/... 查询、求值、校验、参数工具
  │
几何结果：BRep 实体 / 曲面 / 曲线
```

数量上：

| 层 | 数量 | 说明 |
|---|---:|---|
| feature 函数 | 54 | UI 工具对应的特征定义 |
| `op*` 原语 | 55 | 低层几何操作 |
| `sk*` 原语 | 15 | 草图实体/约束 |
| helper | 409 | 查询/求值/校验/参数工具 |
| 其它内部/支撑 | 305 | 钣金/frame/几何/PCB 支撑 |
| **合计** | **838** | FsDoc 唯一函数 |

### 2.3 FeatureScript 运行时

从 FsDoc 的签名和描述可以确认：

- feature 函数和 op 函数都运行在 **FeatureScript 上下文**里。
- 核心类型是 `Context`、`Id`、`Query`、`ValueWithUnits`。
- feature 函数负责 UI 语义（参数、选择、错误），并调用一个或多个 op。
- op 函数只负责几何，不负责 UI、特征树、参数面板。

调用关系不是 1:1：

| feature | 内部调用 |
|---|---|
| `revolve` | “Feature performing an **opRevolve**, followed by an **opBoolean**” |
| `thicken` | “Feature performing an **opThicken**, followed by an **opBoolean**” |
| `fillet` | “Feature performing an **opFillet or opFullRoundFillet**” |
| `chamfer` | “The chamfer feature directly performs an **opChamfer** operation” |
| `mirror` | “Internally, performs an applyPattern, which in turn performs an **opPattern**” |
| `booleanBodies` | “Performs an **opBoolean** after a possible **opOffsetFace**” |

这也是为什么 op 层不能简单当成“feature 的别名”：一个 feature 可以调多个 op，一个 op 可以被多个 feature 使用。

### 2.4 对外接口

从对拍仓可观测到的 Onshape REST 行为看，外部调用是：

```json
{
  "featureType": "extrude",
  "parameters": [ ... ]
}
```

而不是直接调用 `opExtrude(context, id, definition)`。

也就是说：

- **feature/op 函数是内部实现层**；
- **对外是“特征类型 + 参数”**；
- Luban 的 `FeatureOp { kind: "insertFeature", featureType, params }` 在形态上更接近这个外部层，而不是 FsDoc 函数层。

### 2.5 不可观测部分

以下内容不在本仓库证据范围内，本文不做断言：

- Onshape 的事务/锁/并发控制实现；
- 权限、共享、审计的内部机制；
- 再生引擎的缓存与依赖图实现；
- 私有二进制协议与未公开内部函数；
- 几何内核的内部 API。

---

## 3. LubanCAD 架构

### 3.1 仓库与进程

| 目录 | 角色 |
|---|---|
| `tiangong-kaiwu/` | vendored iTwin.js fork（`itwinjs-core/`）+ 鲁班CAD 前端（`luban-cad/`） |
| `luban-backend/` | `modeling-server`（:5401）+ `webhook-agent`（:5402） |
| `imodelhub-services/` | 本地 iModelHub 替身（iModel 管理 API，:5400） |
| `imodel-native/` | 原生内核（iTwin.js native addon + ACIS/BRepCore） |
| `onshape-parity-data/` | Onshape 采集/对拍数据的唯一权威仓 |
| `_local-dev/` | 多仓编排、构建、启停、验收 |

数据流：

```text
浏览器（Vite :5300）
  ├─ /auth /itwins /imodels → imodelhub-services (:5400)
  ├─ /ipc /ws /rpc /api     → modeling-server (:5401)
  └─ 静态/展示              → nginx (:5301)
```

### 3.2 数据模型：iModel / ECDb / BIS

LubanCAD 以 iTwin.js / iModel / BIS 为底座：

- 一个 **iModel** 是 ECDb 数据库；
- 元素（Element）是持久化单位；
- 特征、body、草图都是带 schema 的元素/关系；
- 写操作通过 **EditTxn + saveChanges** 提交，产生 **changeset**；
- `imodelhub-services` 承担 iModel 管理/版本/变更集 API。

与 Onshape 的 Part Studio 文档模型相比，Luban 的特征树不是“一个 JSON 文档”，而是**数据库里的元素图 + 关系边**。这直接决定了写 API 的形态。

### 3.3 写路径：FeatureOp 信封

```text
前端 / AI / 脚本
  │  FeatureOp（12 种 kind）
  ▼
LubanFeatureRpcInterface.applyFeatureOp        shared 契约
  ▼
FeatureRpcImpl.applyFeatureOp                  RPC 薄壳（FeatureRpcImpl.ts:701）
  ▼
FeatureService.applyOp                        服务入口（FeatureService.ts:6360）
  ▼
FeatureService.applyOpInternal                内部入口（:6431）
  ├─ 只读/墓碑/legacy 门禁
  ├─ 写租约 writeLeases.assertHeld
  ├─ 版本门 / config 门 / 图预检
  ├─ zod 校验 parseFeatureParams
  ├─ EditTxn + CommandJournal
  └─ 按 op.kind 分派（:6921-6975）
       ├─ applyInsert / applyInsertBoolean / applyInsertMulti
       ├─ applyUpdate
       ├─ applyInsertSketch / applyUpdateSketch / applyDeleteSketch
       ├─ applyDelete / applyReorder / applySuppress
       └─ undo / redo / updateVariables
  ▼
FeatureEngine / AsyncFeatureEval               求值
  ▼
SolidModelingCommand / db.createBRepGeometry   原生通道
  ▼
imodel-native（BRepCore / ACIS）
```

`FeatureOp` 的 12 种 kind（`LubanFeatureRpcInterface.ts:1245-1305`）：

```text
insertFeature, updateParams, deleteFeature, setFeatureSuppressed,
reorderFeature, updateSketchConstraint, insertSketch, updateSketch,
deleteSketch, updateVariables, undo, redo
```

这 12 种里，只有 `insertFeature` 直接对应 Onshape 的 feature 函数；其余是特征树/草图/变量/撤销操作。

### 3.4 特征求值：注册表 + 两条通道

`FeatureTypeRegistry` 注册 21 种特征类型（`FeatureTypeRegistry.ts:1551-1578`）：

```text
extrude, faceExtrude, booleanAdd, booleanSubtract, fillet, chamfer,
shell, revolve, loft, sweep, mirror, pattern, featurePattern,
featureMirror, transform, splitPart, moveFace, draft,
booleanBodies, hole, cPlane
```

求值分两条通道：

| 通道 | 判定 | 实现 | 典型特征 |
|---|---|---|---|
| 同步轮廓扫掠类 | `booleanOp` 有值 | `FeatureEngine.runKernel`（`FeatureEngine.ts:138`） | extrude、booleanAdd/Subtract、hole |
| 异步预求值类 | `evaluateAsync` 有值 | scratch 载体 + `SolidModelingCommand` | fillet、chamfer、shell、draft、revolve、sweep、loft、moveFace、splitPart、booleanBodies |

特征不是直接一比一映射到内核 op，而是**拆成原语组合**：

| 特征 | 内核原语 |
|---|---|
| extrude | Sweep + Unite/Subtract/Intersect |
| hole | 圆柱 Sweep + Subtract（沉头加圆柱，锥口 Loft） |
| revolve | `spinFaces`（全周拆两个半周再 Unite） |
| fillet | `blendEdges` |
| chamfer | `chamferEdges` |
| shell | `hollowFaces` |
| draft | `taperFaces` |
| moveFace | `offsetFaces` |
| splitPart | Sweep（半空间）+ Intersect |
| booleanBodies | Unite / Subtract / Intersect |

### 3.5 原生内核边界

原生层有两套公开 op：

- **PSBRep 38 个**（`EditBuiltInCommand.ts:658`）：BooleanOp、SewSheets、OffsetFaces、HollowFaces、SweepFaces、SpinFaces、Blend、Chamfer、Cut、Emboss、Imprint、SweepPath、Loft、TaperFaces、各类拓扑查询等。
- **`createBRepGeometry` 11 个**（`ElementGeometry.ts:200`）：Unite、Subtract、Intersect、Sew、Cut、Emboss、Hollow、Sweep、Loft、Round、Offset。

能力策略：

- `ThickenSheets` → `blocked-license`；
- `DeleteSubEntity` → `edge-only`；删面是 `blocked-kernel`；
- 其余允许（`OPERATION_CAPABILITY_POLICY`，`EditBuiltInCommand.ts:711`）。

这些策略说明：Luban 的“能不能做”不仅取决于代码，还取决于**许可与内核验证**。

### 3.6 持久化、再生与撤销

- 持久化的是**特征参数 + 特征链**，不是每次求值的几何。
- 冷启动/重开靠 `rebuildAll` 全量重建；特征输出有 `FeatureOutputCache` / `EvalCarrier`。
- 所有写操作经 `EditTxn` + `saveChanges`，保证可撤销与 EDE 传播。
- `CommandJournal` 记录命令事件（seq/actor/idempotency/previous 链），支撑幂等重试与审计。
- `FeatureOp` 的 `updateParams` / `deleteFeature` / `reorderFeature` 直接改特征树，触发局部再生。

与 Onshape 的相同点：都保存“可编辑特征树”，改参后再生。
不同点：Onshape 的 feature 定义是 FeatureScript 代码；Luban 的 feature 定义是**注册表条目 + TS 求值器 + zod schema**。

### 3.7 多用户、版本与权限

`FeatureService` 在写之前会检查：

- 只读会话 / 墓碑 Part Studio / legacy 写保护；
- 写租约（`writeLeases.assertHeld`）；
- 文档版本门（`writableVersionDenial`）；
- config 作用域；
- 外部 apply 窗口；
- 特征图预检；
- 权限（`authz`、write access gate）。

Onshape 也在内部做类似的事，但这些对 Luban 是**显式的服务层门禁**，因为 Luban 要在 iModelHub 之上自己实现版本/权限/多用户语义。

### 3.8 契约与版本

- `@luban-cad/shared` 定义 `FeatureOp`、`FeatureParams`、zod schema、RPC 接口。
- 任何形状变更先 ADR，再 bump 版本。
- `paramsVersion` / `paramsDigest` 支持 v2 ParamsEnvelope 与幂等写。
- 失败语义：写失败 status=1，保留旧几何；不静默 no-op。

### 3.9 草图层（sk）对照

Onshape 的 `sk*` 层共 **15 个函数**（13 个实体 + 2 个约束/求解），是 FeatureScript 的草图构造 API。Luban 没有 `sk*` 函数，对应的是：

- `SketchEntityDto` / `SketchConstraintDto`（shared 契约）
- `FeatureOp` 的 `insertSketch` / `updateSketch`
- `SketchSolve.ts` 的 `solveSketchChecked`（写面）/ `solveSketchForRead`（读面认证解）
- `SlvsSolver.ts` + `native/slvs/addon.cc`（libslvs）
- `SketchRegions.ts`（闭合环 → 面域）
- `SketchProjection.ts` / `SketchPierce.ts` / `SketchEdgeProjection.ts`（投影/穿透）

**15 个 sk 函数的对应关系：**

| sk 函数 | Luban 对应 | 判定 | 缺口 |
|---|---|---|---|
| `skPoint` | `point` DTO | 已覆盖 | — |
| `skLineSegment` | `line` DTO | 已覆盖 | 支持 construction |
| `skCircle` | `circle` DTO | 已覆盖 | 支持 construction |
| `skArc` | `arc` DTO | 已覆盖 | 圆心/半径/起角/扫角 |
| `skEllipse` | 无 | 缺能力 | 无椭圆实体 |
| `skEllipticalArc` | 无 | 缺能力 | 无椭圆弧 |
| `skBezier` | `spline`（controlPoints 4 个） | 部分 | 仅三次贝塞尔 |
| `skFitSpline` | `spline`（fitPoints） | 部分 | N>2 拟合点/周期样条延后；求解以 controlPoints 为真源 |
| `skRegularPolygon` | 前端组合线 | 部分 | 无多边形实体/参数约束 |
| `skRectangle` | 前端组合 4 条线 | 部分 | 无矩形实体 |
| `skText` | 无 | 缺能力 | 无文字草图实体 |
| `skImage` | 无 | 缺能力 | 无插入图片 |
| `skPolyline` | 多条 `line` 组合 | 部分 | 无 polyline 实体 |
| `skConstraint` | `SketchConstraintDto`（19 种） | 部分 | 缺 normal/curvature/flow；dimension 拆成多种 |
| `skSolve` | `solveSketchChecked` / `solveSketchForRead` + libslvs | 已覆盖 | API 形态不同（异步 worker/认证解） |

**汇总：5 已覆盖 / 6 部分覆盖 / 4 缺能力。**

约束类型对照：Onshape `ConstraintType` 16 种，Luban 覆盖 13 种，缺 `normal`、`curvature`、`flow`；Luban 另有 `mirror`、`slotWidth`、`offset` 等扩展。

Luban 额外具备：投影/外部引用、pierce、slotWidth、变量/表达式、认证解缓存、求解器 worker 租户隔离。这些不在 `sk*` 15 个函数内。

结论：Luban 覆盖了 Onshape sk 层的基础实体和常用约束；差距集中在椭圆/椭圆弧、文字/图片、通用样条和 3 种高级约束。sk 层只负责草图构造，不参与 extrude/revolve 等建模。

---

## 4. 逐层对照

| 关注点 | Onshape | LubanCAD |
|---|---|---|
| 文档/数据模型 | 云端 Document / Part Studio | iModel / ECDb / BIS 元素图 |
| 特征定义 | FeatureScript feature 函数 | `featureType` + zod schema + TS 求值器 |
| 特征树 | 文档内特征列表 | 特征元素 + 关系边 + orderKey |
| 几何原语 | 55 个 `op*`（FeatureScript） | 38 个 PSBRep op + 11 个 `createBRepGeometry` op（C++） |
| 草图原语 | 15 个 `sk*` | 草图实体 + libslvs 求解器 |
| 查询语言 | 94 个 `q*` + 44 个 `ev*` | 持久拓扑引用 + 草图面域 + 有限几何查询 |
| 对外写接口 | REST：featureType + 参数 JSON | FeatureOp：kind + featureType/params（12 种 kind） |
| 写事务 | 平台内部（不可观测） | `EditTxn` + `saveChanges` + changeset |
| 撤销/重做 | 平台内部（不可观测） | `undo`/`redo` op + CommandJournal |
| 多用户/版本 | 平台内部（不可观测） | iModelHub + 写租约 + 版本门 + 权限 |
| 再生 | 平台内部（不可观测） | `rebuildAll` / 局部求值 + 输出缓存 |
| 扩展方式 | 写 FeatureScript 自定义特征 | 新增 featureType：schema + 求值器 + 测试（需 ADR） |
| 错误语义 | 特征错误/对话框 | status=1、保留旧几何、显式拒收 |
| 测试/对拍 | 自身 oracle | Onshape 采集数据 + CorpusReplay + 体积/质心/拓扑 |
| 开放性 | 闭源 SaaS | iTwin.js fork + 自研后端 + 原生内核 |

### 4.1 数量对照

| 概念 | Onshape | LubanCAD |
|---|---:|---:|
| 建模相关公开函数 | 124（54 feature + 55 op + 15 sk） | — |
| feature 函数 / featureType | 54 | 21 |
| 几何原语 | 55 op | 38 native + 11 `createBRepGeometry` |
| 写命令种类 | 外部 REST 特征操作 | 12 种 `FeatureOp.kind` |
| 草图原语 | 15 sk | 草图实体/约束 DTO |

---

## 5. 为什么两套架构不同

### 5.1 底座选择决定了写模型

```text
选择 iTwin.js / iModel / BIS
  → 数据是 ECDb 元素，写必须走 EditTxn + saveChanges
  → 需要 changeset、撤销、版本、多用户
  → 需要可序列化、可校验、可审计的写命令
  → FeatureOp 信封
  → featureType + params 注册表
  → 几何在 backend + 原生内核
```

Onshape 不需要在别人的数据库底座上重建这些，它可以把建模逻辑直接放进 FeatureScript 运行时。

### 5.2 闭源决定了迁移方式

- Onshape 闭源，不能合法移植 FeatureScript / op 实现。
- 只能把 Onshape 的参数与几何结果当 oracle，按语义重实现。
- 所以 Luban 的 `featureType` 是“语义映射目标”，不是“函数名镜像”。

### 5.3 内核决定了实现形态

- Luban 的内核是自研/ACIS 路线，暴露的是 `SolidModelingCommand` / `createBRepGeometry` 这样的 C++ op。
- 没有 FeatureScript 解释器，所以特征必须由 TypeScript 求值器 + 原生 op 组合实现。
- 内核能力/许可直接决定哪些特征能做、哪些必须 blocked。

### 5.4 产品阶段决定了工具链

- 当前处于“从能建到可核验”的阶段，需要 IR、CorpusReplay、strict/approx/blocked 分级。
- 这些工具链不属于 Onshape 的运行时模型，是 Luban 为迁移和验收额外建立的。

---

## 6. 两种架构的代价与收益

### 6.1 Onshape 架构

**优势**

- FeatureScript 统一运行时：feature 和 op 在同一语言/上下文里，组合自然。
- 自定义特征扩展性强：用户可以写 FeatureScript。
- feature/op 复用充分：一个 op 被多个 feature 使用。
- 平台内部统一处理再生、事务、权限。

**对 Luban 的限制**

- 闭源：不能复用代码，只能对拍。
- op/feature 层是内部实现，不是可直接调用的对外 API。
- 许可与内核不可控。

### 6.2 LubanCAD 架构

**优势**

- 底座可控：iTwin.js fork + 自研后端 + 原生内核。
- 单一写管道：事务、撤销、权限、审计、AI 工具复用同一入口。
- 持久化与再生明确：特征参数可序列化、可重建。
- 可测试：CorpusReplay、live-spec、体积/质心/拓扑对拍。
- 契约可演进：shared + zod + ADR + 版本门。

**代价**

- 每个新特征要改 shared + registry + engine + tests，比写 FeatureScript 重。
- 不支持用户自定义脚本特征。
- 内核/许可缺口直接变成产品缺口（thicken、delete face 等）。
- 需要维护 Onshape → IR → FeatureOp 的转换链。
- 复杂曲面/拓扑能力仍缺，parity 债较重。

---

## 7. 典型特征走查

### 7.1 Extrude

**Onshape**

```text
UI Extrude
  → feature extrude（参数、选择集、终止条件）
  → opExtrude（生成几何）
  → 可能接 opBoolean（add/remove/intersect）
```

**LubanCAD**

```text
FeatureOp { kind: "insertFeature", featureType: "extrude", params }
  → FeatureService.applyOp
  → FeatureEngine.evaluateSweepFeatureInto
  → runKernel(Sweep) + Unite/Subtract/Intersect
```

对应关系：`extrude` ↔ `featureType: "extrude"`；`opExtrude` ↔ Sweep + 布尔原语。

### 7.2 Fillet

**Onshape**

```text
feature fillet
  → opFillet（等半径/锥形/曲率/可变半径）
  → 或 opFullRoundFillet（全圆角）
```

**LubanCAD**

```text
FeatureOp { kind:"insertFeature", featureType:"fillet", params:{edges, radius, propagateSmooth} }
  → evaluateFilletAsync
  → SolidModelingCommand.blendEdges(edges, radii)
```

差距：Luban 目前只支持等半径边圆角；`opFullRoundFillet`、锥形/曲率/可变半径、partial fillet 未实现。

### 7.3 Hole

**Onshape**

```text
feature hole → opHole（holeDefinition 可含多 profile/螺纹/配合/目标体）
```

**LubanCAD**

```text
FeatureOp { kind:"insertFeature", featureType:"hole", params }
  → FeatureEngine.evaluateHoleInto
  → 圆柱 Sweep + Subtract（沉头加圆柱，锥口 Loft）
```

差距：Luban 支持 simple/counterbore/countersink，但不支持螺纹/配合/多 profile/keepTools 等 opHole 高级语义。

### 7.4 Boolean

**Onshape**

```text
feature booleanBodies / extrude 的 add/remove/intersect
  → opBoolean
```

**LubanCAD**

```text
FeatureOp { kind:"insertFeature", featureType:"booleanBodies" | "booleanAdd" | "booleanSubtract", params }
  → Unite / Subtract / Intersect
```

这一项核心语义已覆盖。

---

## 8. 对 op 层实现的含义

结合 `ONSHAPE-OP-LAYER-IMPLEMENTATION-ASSESSMENT.md`：

- 55 个 op 中：2 个已覆盖、16 个部分覆盖、35 个缺能力、2 个被策略阻断。
- 正确形态不是“新增 op RPC”，而是：
  - **内部 op → FeatureOp 编译器/适配层**；
  - 只做有内核支撑的 18 个 op；
  - 缺的原生能力单独立项。
- 原因正是本文的核心差异：**Onshape 的 op 层是 FeatureScript 运行时内部层，Luban 的对应层是 featureType 求值器 + 原生 op；两者层边界不同，不能直接照搬。**

---

## 9. 演进选项

| 选项 | 内容 | 评价 |
|---|---|---|
| A. 继续 FeatureOp + 注册表 | 当前路线，按特征逐个补齐 | **推荐**：与底座/规则一致 |
| B. 增加内部 OpCompiler | op 序列 → FeatureOp 序列，只做子集 | **推荐作为增量**：服务导入/组合/测试 |
| C. 引入脚本/自定义特征运行时 | 类似 FeatureScript | 仅在产品明确需要时评估；成本极高 |
| D. 更换底座/写模型 | 放弃 iModel/EditTxn | 不现实：会失去事务/撤销/多用户/版本 |
| E. 直接移植 Onshape 函数 | 复制 FeatureScript/op | 不可行：闭源 + 无运行时 + 违反规则 |

---

## 10. 结论

1. **两套架构的差异不是“谁更先进”，而是层边界不同。** Onshape 把建模逻辑放进 FeatureScript 运行时；Luban 把建模逻辑放进 backend + 原生内核，把写操作契约放进 FeatureOp。
2. **FeatureOp 不是 Onshape 的 op 层对应物。** 它更像 Onshape 的外部特征命令/特征树操作；真正对应 op 层的是 `featureType` 求值器 + 原生 op。
3. **不能 1:1 移植，只能语义迁移。** 闭源、内核差异、许可约束共同决定了这一点。
4. **Luban 的路线在工程上是成立的**：单一写管道、事务/撤销/权限/版本、可重建、可对拍；代价是每个特征都要显式实现与验收。
5. **op 层的正确落地方式是内部适配层**，不是第二套 API；当前可做的上限约为 18 个 op，其余需要原生/产品层面的新能力。

---

## 附录 A：关键数字

| 项 | 数值 |
|---|---:|
| Onshape FsDoc 唯一函数 | 838 |
| Onshape feature 函数 | 54 |
| Onshape `op*` | 55 |
| Onshape `sk*` | 15 |
| Onshape helper | 409 |
| Onshape 其它内部/支撑 | 305 |
| Luban `FeatureOp.kind` | 12 |
| Luban 注册 featureType | 21 |
| Luban PSBRep op | 38 |
| Luban `createBRepGeometry` op | 11 |
| op 层评估：已覆盖/部分/缺能力/阻断 | 2 / 16 / 35 / 2 |

## 附录 B：代码与文档索引

| 主题 | 位置 |
|---|---|
| `FeatureOp` 类型（12 kind） | `tiangong-kaiwu/luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1245-1305` |
| `applyFeatureOp` RPC 契约 | 同上 `:1872` |
| RPC 薄壳 | `luban-backend/modeling-server/src/feature/FeatureRpcImpl.ts:701` |
| 服务入口 | `luban-backend/modeling-server/src/feature/FeatureService.ts:6360` |
| 内部入口与分派 | 同上 `:6431` / `:6921-6975` |
| 特征注册表（21 种） | `FeatureTypeRegistry.ts:1551-1578` |
| 同步内核入口 | `FeatureEngine.ts:138` |
| 同步求值 | `FeatureEngine.ts:791` / `:842` |
| 孔求值 | `FeatureEngine.ts:575` |
| 异步求值 | `AsyncFeatureEval.ts` 各 `evaluate*Async` |
| PSBRep 38 op + 策略 | `tiangong-kaiwu/luban-cad/packages/editor/backend/src/EditBuiltInCommand.ts:658` / `:711` |
| `createBRepGeometry` 11 op + 策略 | `tiangong-kaiwu/itwinjs-core/core/common/src/geometry/ElementGeometry.ts:200` / `:240` |
| blocked 能力 | `tiangong-kaiwu/luban-cad/packages/editor/common/src/BlockedCapabilities.ts` |
| FsDoc 分层 | `docs/reference/onshape/FSDOC-OVERVIEW.md` |
| 迁移流程 | `docs/architecture/ONSHAPE-FEATURE-MIGRATION.md` |
| IR 取舍 | `docs/architecture/ONSHAPE-IR-DESIGN-RATIONALE.md` |
| op 层规范 | `docs/architecture/ONSHAPE-OP-LAYER-SPEC.md` |
| op 层实现评估 | `docs/architecture/ONSHAPE-OP-LAYER-IMPLEMENTATION-ASSESSMENT.md` |
| 状态定义 | `tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md` |

## 附录 C：术语

| 术语 | 含义 |
|---|---|
| FeatureScript | Onshape 的特征脚本语言/运行时 |
| feature 层 | Onshape 的 UI 特征函数（54 个） |
| op 层 | Onshape 的几何原语（55 个） |
| sk 层 | Onshape 的草图原语（15 个） |
| FeatureOp | Luban 的运行时写命令信封（12 种 kind） |
| featureType | Luban 的特征类型标识（当前 21 种） |
| PSBRep | 本地原生几何 op 接口（38 个） |
| `createBRepGeometry` | iTwin.js 后端几何创建接口（11 个 op） |
| strict / approx / blocked | 对拍状态分级 |

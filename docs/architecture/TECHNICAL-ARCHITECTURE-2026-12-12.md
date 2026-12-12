# 玄镜CAD 技术架构与建模闭环（2026-12-12）

> **状态：目标技术架构（Target Architecture）+ 实现路线。**
>
> 本文回答四个问题：系统如何分层；设计数据以什么为事实；从创建草图、约束、区域到特征建模和特征树编辑如何形成闭环；各功能模块按什么技术路线实现。
>
> 本文不是 AIRR/ADR/CCB/ARB 批准，不是接口冻结，不是实现完成、证据验收、产品启用或发布授权。当前实现状态、默认值与版本以代码、冻结矩阵和证据记录为准；本文不改变 Gate、Stage、Release 或能力账本。
>
> 配套文档：
> - 架构冻结包：[ADR-FREEZE-PACK-2026-12-12.md](./ADR-FREEZE-PACK-2026-12-12.md)（7 个 ADR/冻结包）
> - 特征树全部架构：[FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./FEATURE-TREE-ARCHITECTURE-2026-12-12.md)
> - 模块技术路线：[MODULE-TECHNICAL-ROUTES-2026-12-12.md](./MODULE-TECHNICAL-ROUTES-2026-12-12.md)
> - 团队派工：[PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)

---

## 1. 目标与范围

### 1.1 产品目标

玄镜CAD 是云原生参数化 CAD。第一阶段目标是把 **Part Studio 建模闭环**做通：

1. 在平面或面上创建草图；
2. 绘制几何、添加约束和尺寸、求解并生成可消费区域；
3. 以区域、曲线、面、拓扑为输入创建特征；
4. 由统一 ordered evaluator 调用几何内核生成 BRep 实体；
5. 特征树完整显示草图、特征、构造几何、变量、直接编辑等历史；
6. 编辑草图、特征参数、顺序、抑制、回滚、删除、复制粘贴后，模型可正确重算；
7. 每个用户动作可撤销、失败零写、保存/重开/冷重建稳定；
8. AI（外部 MCP + 内嵌 Harness）复用同一建模管道。

装配、工程图、钣金/框架、渲染、PDM 作为后续模块，不进入第一闭环的关键路径；但它们的数据与接口边界必须在本文中预留。

### 1.2 第一闭环的判定

“闭环”不是“有 RPC”或“有按钮”，而是以下链路全部可观察、可重算、可撤销、可重开：

```text
打开 Part Studio
  -> 创建草图（平面/面）
  -> 绘制几何 + 约束/尺寸
  -> 求解（状态/DOF/冲突）
  -> 区域生成（稳定 RegionId）
  -> 创建特征（引用区域/拓扑）
  -> ordered evaluator -> 几何内核 -> 输出端口/BRep
  -> 特征树读取（草图和特征同一棵树）
  -> 编辑草图/特征 -> 下游脏闭包重算
  -> 抑制/重命名/删除 -> 重算（第一闭环）
  -> 重排/回滚/复制粘贴/文件夹/依赖修复 -> 重算（完整树层 VS-4，非第一闭环）
  -> 撤销/重做（一次动作一个 undo）
  -> 保存 -> 推送 -> 重开/冷重建
  -> 状态、身份、几何与树一致
```

任何一步返回“成功”但树、参数、几何或身份不一致，均视为闭环未通过。

**闭环分层**：

- **Loop-L0 基线**：当前 v1 产品路径的草图→拉伸→树→undo→save/reopen；用于证明集成基线。
- **Loop-L1 第一闭环（M15）**：canonical 草图→约束/区域→特征→ordered evaluator→树 read/suppress/rename/delete→save/reopen；不含 reorder/rollback/copy-paste/AI 写。
- **Loop-L2 完整树层（VS-4）**：reorder/rollback/copy-paste/group/folder/dependency repair。
- **Loop-L3 AI**：MCP/Harness 在同一 L1/L2 管道上的读/写+HITL。

“第一闭环”在本文中特指 **Loop-L1**；G5 属于 Loop-L2。

---

## 2. 不可违背的架构原则

| # | 原则 | 落地要求 |
|---|---|---|
| A1 | **iTwin/BIS 唯一底座** | 文档、事务、视图、选择、undo 物理通道基于 iTwin.js/iModel/BIS；禁止第二套模型库、渲染平台、选择/撤销状态机。 |
| A2 | **唯一参数化写管道** | 参数化编辑只走 `LubanFeatureRpcInterface` 的统一命令；直接编辑只走标准 `EditTools` + IPC。禁止第二套建模 API。 |
| A3 | **唯一 ordered history** | `HistoryRow[]` 按 `historyPosition` 执行；DAG 只用于依赖、环检测、dirty 闭包和失效传播，不得用拓扑排序替代历史顺序。 |
| A4 | **params 是设计事实源** | 特征/草图的 `params` 是设计事实；行投影、端口、引用是持久身份/顺序；BRep、缓存、tessellation、last-healthy 是派生。 |
| A5 | **身份写时分配、读时零合成** | `featureInstanceId`、`sketchId`、`regionId`、`topologyRef`、`rowId`、`outputRevision` 在写入事务内分配并持久化；读路径不得生成或回填。 |
| A6 | **一个特征树事实** | 产品只能有一棵特征树；类型化历史树是唯一目标读面，v1 `getFeatureTree` 仅作兼容投影，不得形成第二棵树/store。 |
| A7 | **preview 与 commit 同一计划** | preview 和 commit 共用 validate→plan；commit 携带 `expectedPlanDigest`；stale/cold base 或 digest 不匹配在执行前拒绝，零写。 |
| A8 | **一次用户动作一个 undo** | 命令组/journal 是用户可见 undo 权威；native `BriefcaseTxns` 是物理通道；preview/Final/rebuild/迁移不进用户 undo。 |
| A9 | **失败零写、读路径零写** | 校验拒绝、取消、超时、越权、stale base 以及**第一闭环的同步求值失败**不得留下半行、半几何、半 journal；第一闭环在 commit 前完成求值（或 savepoint 求值），失败回滚零写。树/诊断/版本读取不得触发 rebuild、写缓存或分配身份。若未来启用 paused/async regeneration，行可持久化为 pending/faulted，但必须有显式 receipt/`evaluationState`，且不属于本表的“零写”范围。 |
| A10 | **单一几何边界** | ACIS 只经 BRepCore/SolidKernel 或 PSBRep 门面；求解器只经 solver-neutral 接口；未授权能力 fail-closed。 |
| A11 | **单一 manifest/definition** | 特征类型、参数 schema、输入、输出端口、表单、AI 工具描述来自同一版本化 Feature Manifest；禁止三套端口/参数方言。 |
| A12 | **AI 复用同一管道** | MCP/Harness 只能调用同一 FeatureOp/EditTools 事务、权限、审计和 HITL；禁止直接操作几何或第二套命令。 |

---

## 2.5 跨项目现状审计（2026-12-12）

| 项目 | 当前事实 | 与闭环的关键差距 |
|---|---|---|
| `packages/shared` | 已有 HistoryRow/ports/identity、Sketch IR、manifest、FeatureOpCommandV1 等纯契约；大量 v2 能力 default off | Command 信封/base/digest 未接 RPC；manifest/wire 两套方言；端口/定义三套形状；v2 草图契约未产品化 |
| `apps/web` + viewer/editor | v1 闭环已可跑：打开→草图→FeatureOp→树/bodies→undo→autosave | 无统一 Part Studio read model；tree/bodies/variables/sketch 多读面；无 reorder/rollback UI；solver DOF 无面板；typed tree 仅诊断 |
| `luban-backend` | 有 legacy + v2 两套管道；FeaturePlan/FeatureEngine 按 historyPosition + dirty 闭包；CommandJournal/投影存在 | legacy/v2 双草图权威；单输出/隐式 main；preview 与 apply 两套镜像；树 planner session-only；service/native 双 undo；lease/high-water 进程内/本地 JSON |
| `imodel-native` | 源码基线 116 SolidKernel exports / 39 PSBRep ops / interface v2（非正式冻结；部署 addon 可能 2/38 X-07）；ACIS Modeler+Polyhedra；face/edge 持久拓扑 | 无 body ID/body set/output port；vertex 不支持；多输出靠平台组合；Thicken/DeleteFaces 等 gate；无 SolverCore；已知几何缺陷 |
| `imodelhub-services` | changeset/chain/lock/Named Version/checkpoint control plane | Named Version 不要求 checkpoint；无设计绑定（rowsHash/sketch pins）；push 无 expected-head；单写租约不跨实例 |
| AI/MCP | 无产品 AI；一个 stdio Model IR demo；shared agent 契约纯参考 | manifest 工具 schema 未生成；无 ToolGateway/HITL 产品；direct edit 仅前端；审计/权限缺口 |
| 团队计划 | 46 包 / 330 行 / 19 槽有每个阶段的包名 | 任务链不跨端到端；region→feature、UI→backend、tree→save、AI 依赖缺失；M15 仅叠加层，需拆分切片任务 |

**结论**：当前不是“没有零件”，而是“零件尚未串成一条可验证的闭环”。本文和 M15 的目标是把现有 FeaturePlan/CommandJournal/投影/草图输出/UI 工具串成一条命令、一棵树、一个 evaluator、一个 undo 权威。

## 3. 系统分层

### 3.1 逻辑分层

| 层 | 组件 | 职责 | 禁止 |
|---|---|---|---|
| L1 客户端 | `apps/web`、`packages/viewer`、`packages/editor` | Part Studio UI、草图编辑、特征对话框、树、选择、预览、undo 入口 | 第二棵树/store；第二套选择/undo；客户端权威几何 |
| L2 契约 | `@luban-cad/shared` | RPC、命令信封、Feature Manifest、HistoryRow/ports/identity、草图 IR、严格 parser、错误码 | 执行、I/O、ID 分配、几何求值 |
| L3 命令/会话 | 私有 modeling-server | 认证/租约/文档版本门、命令校验、preview/commit、EditTxn、journal、权限/审计 | 第二 evaluator；读时 rebuild |
| L4 求值 | 私有 modeling-server（过渡）→ geometry-service（目标） | ordered evaluator、dirty 闭包、特征定义执行、输出端口、缓存、故障 | 以 DAG 拓扑序执行；EDE 执行 |
| L5 几何内核 | `imodel-native`：SolidKernel/PSBRep/BRepCore | ACIS Modeler+Polyhedra、拓扑身份、BRep/facet、几何 op | 应用层自造几何；未授权 ACIS 能力 |
| L6 求解器 | SolverCore（目标；当前 2D 在 backend libslvs/worker） | 2D/3D solver-neutral 接口、约束求解、诊断、后端替换 | 业务层依赖具体 solver；把当前 libslvs worker 当成 SolverCore |
| L7 数据/版本 | Hub + webhook/checkpoint worker | 文档、changeset、checkpoint、版本、ACL、存储、作业 | 特征/几何求值；第二设计事实源 |
| L8 AI | MCP + Harness | 工具编排、预览/HITL、权限/审计、评测 | 直接几何/第二套建模 API |

### 3.2 运行拓扑

```text
Browser
  │  same-origin /ipc /ws /rpc /api
  ▼
nginx / web static
  ├── modeling-server :5401 (command/session/transaction/evaluator, Phase 1)
  ├── imodelhub-services :5400 (document/version/ACL)
  └── Azurite (tiles/objects)

modeling-server
  ├── local Briefcase / BIS
  ├── imodeljs-native addon
  │      └── SolidKernel.h / PSBRep / BRepCore / ACIS
  └── SolverCore (target; current 2D = backend libslvs/worker)

target split (ADR required):
modeling-server = command/session/authorization/undo authority
geometry-service = ordered evaluator + native kernel pool
Hub = document/version/checkpoint/ACL
```

**目标**是把 evaluator 和 native kernel 从命令/会话进程分离，形成 geometry-service；Phase 1 允许在 modeling-server 内运行，但接口边界必须按可拆分方式设计。

---

## 4. 数据模型

### 4.1 五类数据

| 类别 | 内容 | 事实性 | 存储 |
|---|---|---|---|
| **文档/版本** | iModel、changeset、checkpoint、Named Version、ACL | 文档/版本事实 | Hub + BIS |
| **设计参数** | 特征 `params`、草图 `SketchDefinitionV2`、变量/表达式 | **设计事实源** | `LubanCAD.Feature` / `SketchDesign` / `VariableRow` |
| **历史/身份投影** | `HistoryRow`、端口、输入边、`featureInstanceId`、`sketchId`、`regionId`、`topologyRef`、definition pin | 持久顺序/身份/状态/引用 | 行投影 + 端口记录 |
| **派生** | BRep、body terminal、缓存、tessellation、last-healthy | 可重建 | native/缓存/派生表 |
| **命令/审计** | CommandJournal、receipt、undo group、包/操作者 | 审计/幂等/undo 协调 | 文档事务 + durable ledger |

### 4.2 Part Studio 历史

```text
PartStudioState {
  scope: RefScope,
  rows: HistoryRow[],          // 按 historyPosition 排序
  rollbackCursor: 0..N,        // 生效前缀边界
  revision, journalSeq, rowsHash,
  variables, queryVariables,
  activeConfig
}

HistoryRow {
  rowId, historyPosition, rowKind, state,
  owner: featureInstanceId | sketchId,
  definitionRef, paramsDigest,
  inputs[], outputs[],
  fault?/suppression?/pending?,
  display?: treeIndex/folderId
}
```

- **9 类行**：feature、sketch、plane、variable、queryVariable、compositePart、derived、mateConnector、directEdit。
- **5 态**：active、pending、faulted、suppressed、rollback-clipped；有效态优先级固定为 `rollback-clipped > suppressed > faulted > pending > active`。
- `historyPosition` 是唯一执行序；`treeIndex`/folder 只做显示；reorder 只改 position，并在同一事务内重编号。
- `rollbackCursor` 是 0..N 的边界，不是行身份；与 `historyPosition` 分开。

### 4.3 输出与端口

```text
OutputPort {
  portId, kind, cardinality,
  role: main | additional,
  outputRevision,
  bodySetId?
}

OutputRef {
  scope, featureId, portId,
  outputRevision, kind,
  bodySetId?, instancePath?
}
```

- `OutputRef.featureId` 的 canonical 语义是 `featureInstanceId`；legacy wire 字段名暂保留，读时映射为一，不新建第二字段。
- 单输出特征恰有一个 `main`；多输出显式端口，零或一个 `main`。
- 草图端口：region、curve、wire、point；无 `main`，owner 是 `sketchId`。
- `outputRevision` 是每个逻辑输出的正整数 revision；第一闭环采用 **increment-per-evaluation**（每次成功求值递增、非递减）；不是身份、内容 hash 或历史 revision。
- **禁止**由数组位置、`orderKey`、`FeatureTreeEntry.id`、`ECInstanceId`、`regionIndex` 派生端口或身份。

### 4.4 身份规则

| 身份 | 规则 |
|---|---|
| `rowId` | 文档作用域不透明；写入时分配；不由位置/索引派生。 |
| `featureInstanceId` | 特征/直接编辑/组合行 owner；写入事务内分配并持久化。 |
| `sketchId` | 草图的持久身份；草图行的唯一 owner；不映射 `stableId`。 |
| `RegionId` | `(scope, sketchId, regionId)` ID-first；signature 只在 ID 命中后校验。 |
| `TopologyRef` | body/face/edge/vertex 持久 ID + scope；0 或 >1 命中 fail-closed。 |
| `OutputRef` | 身份不含 `outputRevision`；revision 只是 pin。 |
| `rowId`/`featureId` 兼容 | legacy `FeatureTreeEntry.id` 只作兼容读投影，不是 canonical 身份。 |

---

## 5. 建模闭环

### 5.1 端到端流程

```text
[1] 打开 Part Studio
    -> 读文档版本/ACL/租约 -> 读历史基线/params -> 创建 viewport

[2] 创建草图
    -> 选择平面/面 -> createSketch 命令
    -> 分配 sketchId/rowId/historyPosition
    -> 写入 SketchDefinitionV2 + 空输出记录
    -> 一个 undo 组

[3] 草图编辑/约束
    -> SketchSession 内存编辑
    -> solver-neutral solve（preview）
    -> 显示 DOF/冲突/失败约束
    -> applySketchEdit 批提交
    -> 重新求解 -> 生成 SketchOutputRecord
    -> 输出 region/curve/wire/point 端口

[4] 特征创建
    -> 选择 RegionRef/TopologyRef/QuerySpec
    -> FeatureDefinition 校验参数/输入/基数
    -> previewPlan -> planDigest
    -> commit 命令：插入历史行 + 分配 featureInstanceId + 端口声明
    -> ordered evaluator -> native kernel -> BRep/body terminal
    -> 写输出 revision + journal + undo group

[5] 特征树
    -> getHistoryTree 读 canonical rows/ports/inputs/base
    -> 单棵产品树渲染（草图行、特征行、构造行、状态）
    -> 选中行/端口/拓扑 -> 视图高亮

[6] 编辑/重算
    -> 修改草图/特征参数/引用
    -> 计算 dirty 闭包 -> 按 historyPosition 重算
    -> 更新输出 revision/状态 -> 树/几何刷新

[7] 树编辑
    -> suppress/unsuppress、rename、reorder、rollback、delete、copy/paste
    -> 校验依赖/环/引用 -> 一条命令/一个 undo
    -> 必要时重算受影响闭包

[8] 保存/版本/重开
    -> EditTxn -> saveChanges -> auto-push changeset
    -> Named Version + checkpoint binding
    -> 重开/冷重建：持久 params/投影 -> evaluator -> 几何
```

### 5.2 草图状态机

```text
NO_SKETCH
  -> EDITING
  -> SOLVING
  -> SOLVED | UNDER_CONSTRAINED | OVER_CONSTRAINED | FAILED
  -> DIAGNOSING
  -> ACCEPTED (sketch row + output revision)
  -> CANCELLED (zero write)
```

- 草图设计只存 **nominal params**（实体、顶点、约束、尺寸、外部引用、平面）；不存 solved 坐标作为设计事实。
- solver 输出是派生：status、DOF、residuals、failed/redundant/conflict rank、solved hash、solved geometry。
- `failed`/`overConstrained` 不产生可消费输出。
- **目标决策（D-A13）**：`underConstrained` 允许生成/消费区域，但必须带 DOF/欠约束诊断和 UI 警告；可选 strict 模式要求完全约束。这取代当前“under-constrained 默认 outputEligible=false”的保守默认；需 ADR/CCB。G1/G2 使用该目标策略。
- 区域生成由同一求解结果驱动；区域 ID 必须持久化，signature 只作匹配，不得用面积/索引/质心/loop 顺序作为身份。

### 5.3 特征创建与求值

- **Feature layer 负责语义**：profile/region、end condition、boolean/merge scope、body scope、thin/surface/draft 等；op 层只负责几何原语。
- 每个 FeatureDefinition 声明：参数 schema、输入选择器、输出端口、evaluator key、definition version、UI 表单、AI tool spec。
- preview 和 commit 共用同一 `FeaturePlan` 构建器；preview 零写、零 ID 分配、零缓存持久化。
- commit 在一个 `EditTxn` 内写 params、行、端口、journal；失败/取消零写。
- evaluator 按 `historyPosition` 顺序执行 active 行；DAG 只做依赖/环/dirty。
- 第一闭环同步求值失败 → 回滚零写；只有显式 paused/async regeneration 模式才把行持久化为 `faulted`，保留 params/身份/诊断并带 `evaluationState`。last-healthy 只用于显示，不得作为 current output 或下游输入。

### 5.4 重算与失效

```text
seed = 变更行集合
dirty = seed ∪ downstreamClosure(seed) ∪ config/query 影响集合
plan = validateGraph(rows, inputs, ports, cursor, suppression)
execute(active rows in historyPosition order)
  -> cache hit? -> reuse output
  -> miss -> definition.build(inputs, params) -> kernel op -> outputs
publish output revisions / fault states / body terminals
```

- 全量重算和增量重算都必须按历史顺序；增量只是减少执行行数，不改变顺序。
- 缓存 key 至少包含：definition/version、paramsDigest、输入 port/outputRevision、config、kernel/solver 版本、容差/单位。
- 重排、抑制、回滚、配置切换、undo/redo、pull/rebase 必须使相关缓存失效。
- 任何读面不得隐式触发 rebuild；冷启动重建是显式写路径。

### 5.5 读路径

- 目标产品树读 `getHistoryTree`（canonical rows/ports/inputs/base）。
- v1 `getFeatureTree` 只作兼容投影，直到产品树 cutover；不得把 typed rows 塞进 legacy 通道。
- 读路径零写、零 rebuild、零 ID 分配、零 journal/undo/push/ACL 变更。
- 旧文档无 canonical base 时 fail-closed，不返回空树/假 base；回填/迁移是独立 HITL。

### 5.6 commit 与求值的边界（第一闭环）

第一闭环采用**同步原子语义**：

```text
validate -> plan -> evaluate in savepoint/isolated workspace
  -> success: write row/params/ports/outputs/journal in one EditTxn -> commit
  -> failure: rollback savepoint -> zero row/zero geometry/zero journal
```

- 求值在提交前完成；kernel/solver 失败、超时、引用失效都属于失败，零写。
- preview 在同一计划上做隔离求值，不写文档；commit 重新验证 planDigest/base。
- 若未来启用 paused/async regeneration，必须显式引入 `pending`/`faulted` 持久状态、`evaluationState` receipt 和用户可见“重建失败”语义；该模式不属于 A9 的零写承诺，需独立 ADR/切片。
- 不允许“commit 成功但静默异步失败、返回旧几何”的中间态。

---

## 6. 特征树架构摘要

完整方案见 [FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./FEATURE-TREE-ARCHITECTURE-2026-12-12.md)。核心结论：

1. 特征是**有序历史**，不是 DAG 执行图；DAG 只做依赖/失效。
2. 草图是历史行，不是特征参数里的一个 blob；草图输出通过 region/curve/wire/point 端口被下游消费。
3. 特征输出是显式端口，不是隐式 `main`；单输出保留 `main` 兼容。
4. 回滚是持久 cursor，后置行保留为 `rollback-clipped`，不是删除或 session-only 视图。
5. 抑制、重排、删除、复制粘贴、依赖修复都必须是命令，有依赖校验、零写失败和一个 undo 组。
6. UI 只有一棵树，一个 Part Studio read model，一个 command service；preview 不是树事实源。
7. 当前产品 v1 树是平面 `FeatureTreeEntry`，reorder/rollback 未实现；目标 cutover 必须按影子→enforce 分阶段完成。

---

## 7. 契约与接口

### 7.1 写命令

目标统一信封（V2 additive；现有 V1 是 metadata/内部信封，无 `op` 字段）：

```text
FeatureOpCommandV2 {
  schemaVersion, opId,
  baseHistory: { schemaVersion, revision, journalSeq, rowsHash },
  groupId?, clientActor?, idempotencyKey, payloadHash,
  expectedPlanDigest?,
  op: FeatureOp
}

FeatureOpGroupCommandV2 {
  schemaVersion, opId, groupId?, baseHistory, clientActor?,
  idempotencyKey, expectedGroupPlanDigest?,
  ops: FeatureOp[],
  members: [{ opId, payloadHash, expectedPlanDigest? }]
}
```

- 每个写请求必须带可验证 base；cold/stale base 在执行前拒绝。
- `preview` 返回 `{ planDigest, base, affectedRows, affectedOutputs, previewGeometry? }`。
- `commit` 必须回传 receipt：`opId/groupId/planDigest/newBase/changedRowIds/outputs/journalSeq/diagnostics`。
- 同一 `idempotencyKey + payloadHash` 返回原 receipt；同 key 不同 payload 是冲突。
- 组命令一个 group 一个 undo；组内成员逐项可归因；V2 `ops[]` 与 `members[]` 1:1，V1 `applyFeatureOps(_ops)` 在 V2 前仍是 transport。

### 7.2 读接口

| 接口 | 用途 | 目标 |
|---|---|---|
| `getHistoryTree` | 产品树/端口/输入/base | canonical `history-tree-read/2+` |
| `getFeatureTree` | 旧客户端兼容 | 保留形状；cutover 后只读 legacy 投影 |
| `getSketchDesign` / `getSketchV2Output` | 草图设计/输出 | 同一 sketch revision/designHash |
| `getBodies` / `getMassProperties` | 派生几何 | 带 output revision/port pin |
| `getVariables` | 变量 | 带 revision/digest，进入统一 undo |

### 7.3 错误分层

1. **gate/transport**：版本、认证、租约、只读、接口不兼容；
2. **plan/validation**：schema、base、身份、端口、依赖、环、基数、不支持组合；
3. **execution/persistence**：solver、kernel、故障、journal、writeback。

统一稳定 code + reason + path + row/feature/port；禁止 `ok:true` 假成功、成功+旧几何、半组提交。

---

## 8. 前端架构

目标不是继续增加 hook，而是建立 **一个 Part Studio read model + 一个 command service**：

```text
PartStudioReadModel
  - key: (iModelKey, partStudioId, revision)
  - tree/history rows, bodies, variables, sketch outputs
  - status: {revision, stale, error, pendingWrites, degraded}
  - selectors for tree/canvas/dialogs/diagnostics

PartStudioCommandService
  - FeatureOpCommand/Group 构建
  - lease/read-only/version gate
  - preview/commit/receipt
  - pending operation records per row
  - refresh/invalidate/undo boundary
```

- 产品树只消费 `getHistoryTree`（cutover 后）或 legacy 适配器（过渡期），不得并存两棵树。
- 草图 session 显式：`{sketchId, baseRevision, plane, solverState, pendingOps}`；工具不直接 RPC。
- 特征对话框由 manifest 生成；预览是 transient overlay，不写树/store。
- 选择继续使用单一 selection authority；树/画布/对话框/草图共享；持久化引用先解析 body/scope。
- reorder/rollback 只在后端命令存在时启用；不得前端模拟。
- 一次用户动作一个 undo；autosave 只消费事务状态，不成为设计事实。

---

## 9. 后端架构

建议把当前 `FeatureService` 的职责拆成六个边界（内部可先同进程）：

| 边界 | 职责 |
|---|---|
| `FeatureCommandService` | 认证/租约/版本/base/幂等/事务编排/receipt |
| `FeaturePlanner` | 纯图校验/计划编译/planDigest/dirty 闭包 |
| `FeatureEvaluator` | 按计划求值，不写 BIS；输入/输出显式 |
| `FeaturePersistence` | params/行/端口/body terminal/journal 写入 |
| `FeatureHistoryService` | 命令日志、投影、undo/redo、rollback cursor |
| `SketchCommandService` | v2 草图设计/求解/输出/编辑统一命令 |

关键要求：

- `FeaturePlan` 已有的 dirty 闭包和 historyPosition 排序保留；扩展显式 port graph 和 multi-output。
- 预览与提交共用 planner；不要维护镜像校验逻辑。
- EDE 只做存储/通知；evaluator 不依赖 EDE 回调。
- 命令 journal 与 high-water 必须文档持久化/事务化，不能只用进程内/本地 JSON。
- 输出 revision 按端口持久化；不能只存在 `DocumentIdentity` 的隐式 `main`。
- 读树从持久投影读取，不在读时重算/合成。

---

## 10. 内核与求解器边界

### 10.1 几何内核

```text
FeatureEvaluator
  -> SolidKernel.h / PSBRep facade
  -> BRepCore ACIS bridge
  -> ACIS Modeler + Polyhedra
```

- BRepCore 是唯一 ACIS 接触层；应用层不得直接调用 ACIS。
- 当前 native 源码基线：116 SolidKernel exports / 39 PSBRep ops / interface v2（**checked-in baseline，不是正式冻结；部署 addon 仍可能 2/38，见 X-07**）；face/edge 持久拓扑，vertex 仅派生且 sheet vertex 不支持；**没有 body ID/body set/output port**；多输出/布尔消费集合仍由平台组合。
- 输出必须包含 created/modified/consumed 实体集、body set/端口、拓扑候选/lineage、诊断；op 不能是 `void`。这是目标 native v3 契约，需 ADR/版本 bump。
- 拓扑身份用持久 `TopologyRef`；0/>1 命中 fail-closed，不做 nearest/index 回退；vertex 需内核持久化或平台命名服务显式 fallback。
- ACIS 未授权模块（InterOp/STEP/IGES/healing 等）在 capability gate 中 fail-closed；ThickenSheet/DeleteFaces 按能力台账拒绝；不得接假入口。
- 内核 crash 隔离与 geometry-service 进程边界按目标架构推进；Phase 1 必须至少限制并发/超时/重启；B-spline cache、periodic seam、fillet 边界等已知缺陷需在能力矩阵中显式登记。

### 10.2 约束求解器

```text
SketchService
  -> SolverCore 2D (solver-neutral)
  -> PlaneGCS / SolveSpace / libslvs adapter (short-term)
  -> self-developed solver (long-term)
```

- 业务层只依赖 `ConstraintSolver`/`SketchSolver`/`MateSolver` 中立接口。
- 当前事实：native 没有 SolverCore/原生求解器；2D 实际路径是 backend 的 libslvs/worker；PlaneGCS/OndselSolver 只有 ADR 候选，无代码；3D Mate 仅 test prototype。
- 求解输入是 sketch design + tolerances/seed；输出 status/DOF/冲突/失败约束/solvedHash。
- 求解器版本、后端、容差、seed 进入缓存 key 和证据。
- 3D 求解器用于装配 Mate，不进入 Part Studio 草图闭环；后续按 M08 路线。

---

## 11. 文档、版本与协作

- Hub 只拥有文档/版本/ACL/changeset/checkpoint 元数据，不解释特征树。
- **设计版本绑定**：Named Version 必须能绑定一个可验证的 checkpoint + 设计快照：
  `historyRevision/journalSeq/rowsHash/portsHash/sketch pins/schema versions`。
- Named Version 在 checkpoint 未就绪时显式 `pendingCheckpoint`，不得假装可重开。
- 写租约目标为持久化、带 fence 的文档租约；当前单进程内存租约只能支撑单写者。
- push 必须带 `expectedHead`，stale push 409，不得静默成为下一 changeset。
- undo 以命令组为权威；push/autosave 清 native undo 的事实必须对用户可见；跨 push 回退是前向 revert/新版本。
- 多用户实时协同、presence、comments 不进入第一闭环；需独立 ADR 与真栈证据。

---

## 12. v1 → v2 迁移与 cutover

当前事实：

- 产品默认仍是 v1：`getFeatureTree`、legacy sketch、legacy FeatureOp；v2 大量能力 default off。
- v2 草图/输出/历史投影/命令 journal 已在私有 backend 实现，但不是一条默认产品链。
- 前端 v1 闭环（草图工具、特征对话框、树、undo、autosave）已可运行；reorder/rollback 未实现。

目标路线：

| 阶段 | 动作 | 出口 |
|---|---|---|
| P0 基线 | 以 v1 跑通 golden loop 并采集 E2/E3；不新增 v2 能力到产品 | 草图→拉伸→树→undo→save/reopen 可重复 |
| P1 契约 | 统一命令信封、base/digest/receipt、单端口词汇、manifest 版本 | shared 合同测试 + 双端配对 |
| P2 草图 | v2 sketch 成为新文档唯一草图权威；输出与设计同命令或 outbox | 草图编辑→区域→undo 稳定 |
| P3 求值 | 显式 port graph/multi-output；v2 feature consume；单输出兼容 | 一草图多区域→多特征 |
| P4 树 | canonical `getHistoryTree` 产品 cutover；v1 只读兼容 | 单树/单 store；读零写 |
| P5 树编辑 | suppress/reorder/rollback/delete/copy-paste/dependency repair | 每操作一个 undo，依赖校验 |
| P6 版本 | checkpoint binding、Named Version ready、expected-head push | 重开/版本/冷重建证据 |
| P7 AI | MCP/Harness 工具复用同一命令 | 预览/HITL/审计闭环 |

**规则**：不做长期双写；旧文档 legacy 只读；新文档 canonical；迁移是显式 HITL，不在读时回填。

---

## 13. 模块地图

| 模块 | 目标 | 技术路线入口 |
|---|---|---|
| M01 契约与治理 | shared 唯一契约、manifest、命令信封、版本/冻结 | MODULE-TECHNICAL-ROUTES §M01 |
| M02 几何内核 | SolidKernel/PSBRep/BRepCore/ACIS | §M02 |
| M03 约束求解器 | SolverCore 2D/3D（目标；当前 2D libslvs/worker） | §M03 |
| M04 求值器/执行平台 | ordered evaluator、dirty、端口、缓存、故障 | §M04 |
| M05 草图 | SketchDefinition/求解/区域/输出 | §M05 |
| M06 特征建模 | FeatureDefinition、特征族、kernel 组合 | §M06 |
| M07 特征树/建模编辑 | HistoryRow、树编辑、rollback、undo | §M07 + 特征树专文 |
| M08 装配 | occurrence/Mate/3D solver/BOM | §M08 |
| M09 AI 建模 | MCP/Harness、工具、HITL、eval | §M09 |
| M10 数据/文档/版本 | Hub、typed tabs、changeset/checkpoint、schema | §M10 |
| M11 前端/交互/渲染 | web/viewer/editor、单读模型、树/草图/对话框 | §M11 |
| M12 质量与证据 | E0–E4、真栈、parity、性能 | §M12 |
| M13 安全与许可 | ACL/租约/审计、ACIS/OSS 合规 | §M13 |
| M14 项目治理 | ADR/AIRR/CCB、X 项、发布配对 | §M14 |
| **M15 闭环集成** | VS-C0/SK/EX/TR/PS/AI/QA 集成门 | §M15 + 团队派工 |

---

## 14. 闭环验收

每个切片必须有 E0/E1 + E2/E3，独立 runner/QA 签收：

1. **G1 草图闭环**：创建草图 → 画线/矩形/圆/弧 → 6 类约束/尺寸 → 求解状态 → 一个封闭区域 → undo → save/reopen。
2. **G2 特征闭环**：区域 → Solid/New/Blind 拉伸 → 一个 `main` body → 体积/质心/包围盒 oracle → 修改深度 → 重算。
3. **G3 草图编辑传播**：修改草图尺寸/删除实体 → 区域身份/失效 → 下游特征重算或显式 faulted。
4. **G4 树闭环**：读树 → rename/suppress/delete → 每操作一个 undo → 保存/重开稳定。
5. **G5 完整树层（非第一闭环，VS-4）**：独立特征 reorder 成功；跨依赖 reorder 拒绝；rollback cursor → 插入 → roll forward。
6. **G6 失败零写（第一闭环）**：open/ambiguous region、stale base、越权、同步 kernel/evaluate 失败、网络断 → 零行/零几何/零 journal；异步 paused 模式另立测试。
7. **G7 版本**：save → push → Named Version → checkpoint → 只读重开；缺 checkpoint 显式 pending。
8. **G8 AI（VS-7，非第一闭环）**：MCP/Harness 读取 → 预览 → HITL → commit → 与手工操作同一 toolId/事务/审计。

没有这些证据，不得宣称“建模闭环完成”“特征树完成”或能力 `full`。

---

## 15. 关键开放决策

| ID | 决策 | 建议方案/ADR | 状态 |
|---|---|---|---|
| D-A1 | v2 草图作为新文档唯一权威，旧文档 legacy 只读 | FT-04 D-FT04-07 | Proposed；ARB/CCB 待签 |
| D-A2 | 统一命令信封是否直接替换 v1 RPC，或 additive 方法并存 | FT-05 D-FT05-01（V2 additive） | Proposed；CCB 待签 |
| D-A3 | 端口持久化物理形态 | FT-03 D-FT03-05（行投影 ports；FeaturePort 后置） | Proposed；ARB/CCB 待签 |
| D-A4 | rollback cursor 持久化位置/状态优先级/插入规则 | FT-01 D-FT01-03 + D-R6/AIRR-FT Q11 | Proposed；ARB 待签 |
| D-A5 | suppress 级联语义 | FT-01 D-FT01-05 级联矩阵 | Proposed；ARB/真栈取证 |
| D-A6 | delete in-use：拒绝 vs 显式级联/修复 | FT-01 D-FT01-05（默认 fail-closed + HITL 级联） | Proposed；Owner/ARB 待签 |
| D-A7 | geometry-service 拆分时机与协议 | ADR-MAP-02 | 仍开放；M04 目标 |
| D-A8 | 设计版本绑定/checkpoint ready 规则 | FT-05 D-FT05-05 | Proposed；Hub/CCB 待签 |
| D-A9 | 持久写租约/expected-head push | FT-05 D-FT05-06 | Proposed；安全/数据待签 |
| D-A10 | 特征 manifest 与 wire DTO 统一/生成 | FT-04 D-FT04-03 | Proposed；CCB 待签 |
| D-A11 | Feature layer 规范 | FT-04 D-FT04-01/D-FT04-08（框架+Extrude；其余逐特征 AIRR） | Proposed；ARB 待签 |
| D-A12 | q* 查询/选择代数与 QuerySpec 持久化 | FT-04 D-FT04-02 | Proposed；ARB 待签 |
| D-A13 | 欠约束草图是否可消费 | FT-04 D-FT04-07（可消费+警告；strict 可选） | Proposed；ARB/CCB 待签 |
| D-A14 | 草图 design+output 同一逻辑命令/一个 undo 组 | FT-04 D-FT04-07 + FT-05 | Proposed；ARB/CCB 待签 |
| D-A15 | body/bodySet 身份分配、持久化、lineage | FT-02 D-FT02-04（BIS NamingLedger） | Proposed；ARB/CCB 待签 |
| D-A16 | paused/async regeneration 是否进入产品 | FT-01/FT-05（第一闭环不启用；另立 ADR） | 仍开放 |

---

## 16. 相关文档

- [FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./FEATURE-TREE-ARCHITECTURE-2026-12-12.md)
- [MODULE-TECHNICAL-ROUTES-2026-12-12.md](./MODULE-TECHNICAL-ROUTES-2026-12-12.md)
- [PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)
- [LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md](./LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md)（as-built/default-off 状态快照）
- [INTERFACE-FREEZE-MATRIX.md](./INTERFACE-FREEZE-MATRIX.md)
- [DEVELOPMENT-RULES.md](../DEVELOPMENT-RULES.md)

---

*本文是目标技术架构与实现路线（Proposed）；不改变当前 v1 默认、Gate/Stage/Release、接口冻结、能力账本或产品启用状态。当前实现以代码与证据为准。*

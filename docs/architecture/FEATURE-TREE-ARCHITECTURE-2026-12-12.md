# 特征树全架构与技术方案（2026-12-12）

> **状态：目标架构 + 实现方案（Proposed）。**
>
> 本文是玄镜CAD 特征树（Feature Tree / Part Studio History）的单一技术方案，覆盖从创建草图、约束求解、区域生成、特征创建、ordered evaluator、特征树读取/编辑，到 undo、保存、重开和版本化的完整闭环。
>
> 本文不是 AIRR/ADR/CCB/ARB 批准，不是接口冻结，不是实现完成、证据验收、产品启用或发布授权。当前实现状态以代码和证据为准；v1 仍是当前产品默认写路径。本文中的“目标/必须”是技术路线，实施前仍需按 P0-04 走 ADR/AIRR/CCB。
>
> 关联：
> - 架构冻结包：[ADR-FREEZE-PACK-2026-12-12.md](./ADR-FREEZE-PACK-2026-12-12.md)（7 个 ADR/冻结包）
> - 总体架构：[TECHNICAL-ARCHITECTURE-2026-12-12.md](./TECHNICAL-ARCHITECTURE-2026-12-12.md)
> - 模块路线：[MODULE-TECHNICAL-ROUTES-2026-12-12.md](./MODULE-TECHNICAL-ROUTES-2026-12-12.md)
> - 团队派工：[PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)
> - 现有切片：[AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md](./AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md)

---

## 0. 一句话结论

**特征树不是 UI 列表，而是 Part Studio 的唯一有序设计历史。**
草图、特征、构造几何、变量、查询变量、组合件、派生、Mate Connector、直接编辑都是历史行；每行有持久身份、显式输入/输出端口、状态和故障；执行严格按 `historyPosition` 顺序；DAG 只负责依赖、环、dirty 和失效；编辑、抑制、重排、回滚、删除、复制粘贴都是带依赖校验和一个 undo 组的命令；读取零写、失败零写、几何可重建。

---

## 1. 目标与不可违背不变量

### 1.1 目标

1. 用户从创建草图到创建特征、编辑特征、编辑草图、调整顺序、抑制、回滚、删除、撤销、保存/重开，整个过程模型正确、身份稳定、几何一致。
2. 树是唯一设计历史事实；不存在第二棵树、第二套 store、第二套 undo 或第二套几何求值。
3. 树可扩展到 Onshape 全量 Part Studio 特征族；新增特征只增加 FeatureDefinition/HistoryRow 类型，不改变执行模型。
4. AI/Agent 通过同一命令管道操作树，不直接写 BIS/几何。

### 1.2 不变量

| # | 不变量 |
|---|---|
| I1 | 一个 Part Studio 只有一个 `HistoryRow[]` 历史；UI 树、读 DTO、诊断都是它的投影。 |
| I2 | `historyPosition` 是唯一执行序；执行不得按 DAG 拓扑序重排。 |
| I3 | 依赖图只允许 backward edges；forward/self/cycle 引用在 plan 阶段拒绝。 |
| I4 | `historyPosition` 不是身份；reorder 可以改 position，但 `rowId`/`featureInstanceId`/`sketchId`/`regionId`/`OutputRef` 不变。 |
| I5 | 每行有效状态唯一，优先级 `rollback-clipped > suppressed > faulted > pending > active`；外层状态胜出时保留内层诊断。 |
| I6 | 非 active 行不得暴露 valid 输出；active 消费者不得消费非 active 行或无效输出。 |
| I7 | params 是设计事实；行/端口/引用是持久投影；几何/缓存/last-healthy 是派生。 |
| I8 | 身份在写入事务内分配并持久化；读路径零合成、零回填、零修复。 |
| I9 | preview 与 commit 共用同一计划；preview 零写；commit 校验 base 和 plan digest。 |
| I10 | 一次用户动作恰好一个用户可见 undo；preview/Final/rebuild/迁移不进 undo。 |
| I11 | 第一闭环中，失败/取消/越权/stale/cold base/同步求值失败零写；不得 `ok:true` + 旧几何。paused/async regeneration 是显式模式，行可持久化为 pending/faulted 并有 `evaluationState`，不属于本零写承诺。 |
| I12 | 读路径零写/零 rebuild；last-healthy 只显示，不当 current output。 |
| I13 | 所有几何通过统一内核门面；所有约束通过 solver-neutral 接口；未授权能力 fail-closed。 |
| I14 | AI 复用同一 commandId/toolId/FeatureOp/事务/审计；破坏性操作走 HITL。 |

### 1.3 当前落地基线（代码事实，不是目标）

- **产品树**仍是 v1 `getFeatureTree` 的 flat `FeatureTreeEntry`（`orderKey`/numeric status/params），没有 ports/inputs/base；1.92 `getHistoryTree` 是 default-off 影子读面。
- **草图**有两条路径：v1 `insertSketch/updateSketch/getSketch` 是产品默认；v2 `SketchDesign`/`applySketchEdit`/`getSketchV2Output` 已实现但 default off；legacy 与 v2 不自动桥接。
- **后端 evaluator** 是 `FeaturePlan` + `FeatureEngine`，按 `historyPosition` 排序、BFS dirty 闭包；产品仍是单输出/隐式 `main`，history 投影拒绝 >1 output；multi-target 输出不能下游消费。
- **树编辑**：v1 有 insert/update/delete/suppress/reorderFeature 声明；无 UI reorder、无 canonical rollback；`FeaturePlannerView` 是 session-only；delete 不擦除 body geometry。
- **undo** 有两套：service 语义 undo 只覆盖 updateParams/updateVariables；native BriefcaseTxns 覆盖 insert/delete/sketch；service-side insertFeature undo 不完整。
- **前端** v1 闭环已可跑：打开→草图工具→FeatureOp 对话框→树/bodies→undo/autosave；缺统一 read model、solver DOF/冲突面板、reorder/rollback UI、typed tree 产品接入。
- **native** 当前没有 body ID/body set/output port；face/edge 持久拓扑，vertex 不支持；多输出由平台组合；Thicken/DeleteFaces 等被 gate；需要 v3 契约（见 §2.7）。

目标方案必须从这些事实出发：先把 v1 golden loop 证据化，再按 VS-1..VS-7 把 v2 单权威/显式端口/完整树编辑逐段 cutover。

---

## 2. 术语与数据模型

### 2.1 Part Studio 状态

```text
PartStudioState {
  scope: RefScope,                 // document + workspace + version/config
  rows: HistoryRow[],              // 按 historyPosition 排序
  rollbackCursor: 0..N,            // 生效前缀边界，不是行身份
  revision: number,                // ordered-history revision
  journalSeq: number,              // CommandJournal 高水位
  rowsHash: sha256,                // 按 historyPosition 的 canonical rows
  variables: VariableRow[],
  queryVariables: QueryVariableRow[],
  activeConfig: ConfigContext
}
```

### 2.2 HistoryRow

```text
HistoryRow {
  rowId: RowId,                    // 文档作用域不透明身份
  historyPosition: 1..N,           // 唯一执行序
  rowKind: RowKind,
  state: RowState,

  owner?: {
    featureInstanceId?: FeatureInstanceId,
    sketchId?: SketchId
  },

  definitionRef?: {
    interfaceId: string,
    definitionVersion: number
  },

  paramsFormatVersion: number,     // canonical；legacy paramsVersion 为别名
  paramsDigest: string,            // 参数摘要；不是历史 revision

  inputs: InputEdge[],
  outputs: OutputPort[],

  suppression?: { cause: "user" | "cascade"; byRowId?: RowId },
  fault?: Fault,
  pending?: PendingState,
  display?: { treeIndex: number, folderId?: string, collapsed?: boolean }
}
```

### 2.3 行类型

| rowKind | owner | 输出 | 说明 |
|---|---|---|---|
| `sketch` | `sketchId` | region/curve/wire/point | 草图设计 + 求解输出；无 `main` |
| `feature` | `featureInstanceId` | body/sheet/curve/plane/... | 普通参数化特征 |
| `plane` | `featureInstanceId` | plane | 构造平面 |
| `variable` | owner-less | 无 | 命名值/表达式；当前仍是 JSON 表，目标 canonical row |
| `queryVariable` | `featureInstanceId` | 无/query | 命名 QuerySpec；下游按名称+位置绑定 |
| `compositePart` | `featureInstanceId` | part/bodySet | 独立 PartId/BodySet，不是显示分组 |
| `derived` | `featureInstanceId` | body/sheet | 跨文档/工作区引用；版本/config pin |
| `mateConnector` | `featureInstanceId` | coordinate frame | 坐标系统输出；可作为草图/装配引用 |
| `directEdit` | `featureInstanceId` | body | 直接编辑历史行，与 FeatureOp 同一执行模型 |

### 2.4 行状态

```text
active            // 已求值，输出有效
pending           // 已提交，等待求值
faulted           // 求值/写入/引用失败；保留 params/身份/诊断
suppressed        // 用户或级联抑制；保留内层故障
rollback-clipped  // 位于 rollback cursor 之后；保留参数/身份/输出记录
```

有效状态优先级：

```text
rollback-clipped > suppressed > faulted > pending > active
```

- 抑制行保留内层 fault 诊断；取消抑制恢复内层状态。
- 回滚裁剪行保留参数、身份、输出记录；移动 cursor 后可恢复。
- faulted 行不得把 last-healthy 输出当 current。

### 2.5 输入边与输出端口

```text
InputEdge {
  inputId: string,
  sourceRowId: RowId,
  sourcePortId: string,
  expectedOutputRevision?: OutputRevision,
  expectedKind?: string,
  optional?: boolean,               // 解析快照；权威在 FeatureDefinition.inputSpecs
  onMissingInput?: "fail" | "omit", // 解析快照；缺省/权威以定义为准；冲突 fail-closed
  instancePath?: string[]
}

OutputPort {
  portId: string,                  // 不得由数组位置/序号派生
  kind: "body" | "bodySet" | "sheet" | "surface" | "curve" | "wire"
      | "region" | "point" | "plane" | "coordinateFrame" | "value",
  cardinality: { min: 0|1, max: 1|null },
  role: "main" | "additional",
  outputRevision: OutputRevision,
  bodySetId?: BodySetId
}
```

规则：

- 单输出特征恰有一个 `main`；多输出显式端口，零或一个 `main`。
- 草图端口：`regions|curves|wires|points`，owner `sketchId`，无 `main`。
- 每个输出端口必须有 definition pin 和 output revision；端口身份不含 revision。
- 下游输入必须引用端口，不允许隐式“取最后一个 body/唯一 body/唯一 sketch”。

### 2.6 引用类型

| 引用 | 结构 | 规则 |
|---|---|---|
| `RegionRefV2` | `{scope, sketchId, regionId, signature, sketchRevision, designHash, paramsVersion:2}` | ID-first；signature 仅在 ID 命中后校验；无 area/index/centroid 回退 |
| `TopologyRef` | `{scope, bodyId, kind, persistentId}` | face/edge/vertex；0/>1 命中 fail-closed；不用 cacheId/数字 id |
| `PlaneRef` | `{scope, featureId, portId}` 或持久 plane id | 构造平面行或基准面 |
| `BodySetRef` | `{scope, featureId, portId, bodySetId?}` | boolean scope、pattern/mirror 输入 |
| `QuerySpec` | 字面量/createdBy/modifiedBy/ownerBody/adjacent/tangent/pattern/union/... | 持久设计意图；编译结果只是缓存 |
| `VariableRef` | `{name, scope}` | 只可引用历史位置之前的变量 |

### 2.7 内核能力约束（实施边界）

当前 native（`imodel-native`）事实：

- `SolidKernel.h` 116 exports / PSBRep 39 ops / interface v2；BRepCore 是唯一 ACIS 接触层。
- 持久拓扑：face/edge 支持；**vertex 仅由三面派生、sheet vertex 不支持**；`BuildIdMap`/`cacheId` 是派生/会话局部，不是平台身份。
- **没有 body ID/body set/output port/feature ID**；Boolean/Modify 原地修改一个 target 并消费 tools；create path 的多个 geometry entry 不是可寻址 body set。
- Extrude 当前走 `BodyFromSweep` 路线；hole/pattern/mirror 由 backend/harness 组合；split 只有 imprint/intersect/disjoin 原语；ThickenSheet 与 DeleteFaces 被 capability gate 拒绝；surface 构造不完整。
- 因此：特征树的目标模型（body/output 端口、多输出、vertex 引用）需要 native **v3 结构化输出/body set/topology lineage**；在 v3 前，平台层必须用 body terminal/输出记录显式建模，不能假装 native 已有这些身份。
- **body/bodySet 身份（D-A15）**：平台命名服务必须分配并持久化 `bodyId`/`bodySetId`，绑定 `OutputRef`/端口/lineage；native 只返回 body 候选/句柄，不拥有跨 revision 身份。`TopologyRef.bodyId` 指的是这个平台身份，不是 native `cacheId`/`nodeId`。迁移/分割/合并/删除必须有 lineage，读时零合成。
- 所有特征实现必须按 M02 能力矩阵接线；未授权/未证明的 op 不得以 UI 或应用层伪实现替代。

### 2.8 特征定义

```text
FeatureDefinition {
  interfaceId: string,             // 例如 PartStudio/extrude
  definitionVersion: number,
  paramsFormatVersion: number,     // canonical；wire/legacy paramsVersion 是别名
  paramsSchema: StrictSchema,      // 条件必填/互斥分支/单位
  inputSpecs: InputSpec[],         // 选择类型/过滤/基数/有序/optional/onMissingInput（唯一权威）
  outputSpecs: OutputPortSpec[],   // 端口/kind/cardinality/role
  evaluatorKey: string,            // 后端 evaluator 处理器
  formSchema: FormSchema,          // UI 表单
  aiSpec: ToolSpec,                // MCP/Harness 工具描述
  migrations: Migration[]
}
```

- `FeatureDefinition` 是参数校验、输入解析、端口声明、UI 表单、AI 工具的单一来源。
- canonical 字段为 `paramsFormatVersion`；legacy/wire `paramsVersion` 是别名，不得新建第二个字段。`definitionVersion`/`paramsFormatVersion`/`documentVersion`/`outputRevision` 分域。
- 禁止 manifest、wire DTO、legacy form 三套参数/端口方言长期并存；迁移期用生成/适配器，目标统一。

---

## 3. 树语义

### 3.1 执行顺序 vs 依赖图

```text
historyPosition: 1 -> 2 -> 3 -> 4 -> 5   // 执行顺序
DAG edges:  sketch(1) -> extrude(3) -> fillet(5)
            plane(2)   -> extrude(3)
```

- evaluator 只按 `historyPosition` 执行 active 行。
- DAG 用于：cycle/forward-reference 检测、dirty 闭包、失效传播、依赖显示。
- 不得用拓扑排序替代历史顺序；不得“为了依赖”自动重排。
- 消费者只能引用历史位置更早的 producer；reorder 产生 forward edge 时拒绝。

### 3.2 插入

- 默认插入到 **rollback cursor 位置**（不是永远 append）。
- 新行分配 `rowId`、`featureInstanceId`/`sketchId`、`historyPosition`；参数/端口/definition pin 在同一事务写入。
- 插入后 cursor 移到新行之后；被 clip 的后置行保留。
- 失败/取消零行、零端口、零 journal、零 ID 泄漏。

### 3.3 编辑

- 编辑行参数/引用：生成 plan，校验 schema/输入/引用/依赖；preview 零写；commit 更新 params + dirty 闭包。
- 编辑草图：更新 SketchDefinition，重新求解，更新 SketchOutputRecord，下游引用按 RegionId/signature 解析。
- 编辑特征：更新 params/definition pin；下游 dirty 重算。
- 结构键（例如 extrude 的 operation/profile 类型）默认只读；修改结构键视为删除+插入或显式的“重定义”命令，必须走不同校验。
- 一次编辑 = 一个命令 = 一个 undo 组。

### 3.4 抑制 / 取消抑制

目标语义：

1. 显式抑制某行：该行 `suppressed(cause=user)`；evaluator 跳过；输出不可用。
2. 每个 `InputSpec` 必须声明 `optional:boolean` 和 `onMissingInput:"fail"|"omit"`。
3. 下游消费者：
   - 必需输入被抑制 → `suppressed(cause=cascade, byRowId)`；
   - 可选输入被抑制且 `onMissingInput:"omit"` → 若其余必需输入满足，可保持 active；否则 `faulted(cause=upstream-blocked)`；
   - 可选输入被抑制且 `onMissingInput:"fail"` → `faulted(cause=upstream-blocked)`；
   - 无论哪种，都不得消费 last-healthy。
4. 取消抑制：只恢复由该行级联抑制的下游；用户显式抑制的其他行不自动恢复。
5. 抑制/取消抑制是一个命令、一个 undo、零写失败；不得使用第二套 cascade 状态机。

> 该级联矩阵需 Owner/ARB 确认；当前 v1 行为需在 E2 取证，不得假设已 fail-closed。

### 3.5 重排

- 只修改 `historyPosition`，在同一 `EditTxn` 内重编号 1..N。
- 校验：所有输入边仍指向更早 producer；不产生 cycle/forward ref；不允许跨 dependency 重排。
- 支持移动单行或连续组；组移动原子。
- 重排后重算受影响闭包；失败零写，返回结构化冲突（`history-edit/reorder-crosses-dependency` 等）。
- 当前 v1 有 `reorderFeature` 声明但无 UI、无 canonical cursor；目标重新实现为树命令。

### 3.6 回滚

- `rollbackCursor` 是 0..N 的前缀边界；行 `historyPosition > cursor` 为 `rollback-clipped`，不删除。
- 移动 cursor 是命令、可 undo、持久化；移动后重算生效前缀/闭包。
- 在 cursor 位置插入新特征；cursor 随插入前移；被 clip 的行保留，roll forward 后重新参与求值。
- “Final”/全链预览是只读视图，不移动 cursor、不提交草稿、不改 params/顺序。
- 回滚不是 suppression，不得用 suppressed 模拟；两者状态/语义分开。

### 3.7 删除

- 默认 **fail-closed**：若存在下游 consumer，拒绝删除并返回依赖列表；用户必须先删除/重定向依赖。
- 显式“删除子树/级联删除”是独立命令，需预览+确认+HITL，并记录原因；不得静默级联。
- 删除行移除其 owner/ports；保留 tombstone/审计，不重用身份。
- 一次删除一个 undo；失败零写。

### 3.8 复制/粘贴

- 复制子图：复制行 + 参数 + 内部引用；分配新 rowId/featureInstanceId/sketchId；内部引用重映射。
- 外部引用（跨 Part Studio/文档/版本）必须显式解析；不能解析则 fail-closed，不做 nearest/index 回退。
- 粘贴到 cursor 位置；一个 undo 组；依赖检查同普通插入。
- 不复制 output revision；新输出从新 revision 开始。

### 3.9 重命名 / 文件夹 / 分组

- 重命名只写显示名称（行元数据），不改 params/schema/身份/几何；一个 undo。
- 文件夹是显示容器：可分组、过滤、折叠；可选作为抑制范围，但不改变执行顺序、不创建第二历史。
- 组（例如 pattern/group）若是设计语义，必须是显式行/定义；显示分组不得伪装成设计事实。
- 文件夹/组的持久化只存显示元数据；不得用其顺序推导 `historyPosition`。

### 3.10 依赖修复

- 当引用失效（删除/修改导致 Region/Topology 丢失）时，行进入 `faulted(reference)`；last-healthy 仅显示。
- 修复是显式用户动作：选择替代引用，更新 params，一个 undo。
- 支持 1:1 替换；1:N/N:1 修复需要显式映射与预览，不能自动重定向。
- 不得按 nearest/area/index/centroid 自动 repair；不得静默把 last-healthy 当修复结果。

### 3.11 直接编辑

- 直接编辑是 `directEdit` 行，不是旁路：有 owner/definition/inputs/outputs/state，参与 ordered history。
- 工具仍走 `EditTools.startCommand` + 标准 IPC/事务；几何 op 仍是内核 op。
- 直接编辑行可 suppress/rollback/undo/delete；不得写入第二套历史或绕过租约/ACL/审计。
- 若直接编辑依赖的 body 来自上游端口，输入边记录 `OutputRef`；上游变化使 directEdit 进入 dirty/faulted。

### 3.12 变量 / 查询变量

- 变量：命名值/表达式，按历史位置可见；只在定义位置之后可用。
- 查询变量：持久 `QuerySpec`，按名称+历史位置绑定；下游消费解析结果，不复制展开集合。
- 二者都是历史行（目标）；变量/查询变量编辑是一个命令/undo。
- 当前变量仍是 JSON 表，属过渡；目标 canonical 行，但迁移/接口需 ADR。

### 3.13 查询 / 选择层（P0 缺失契约）

特征输入、树编辑、依赖修复都依赖查询/选择；当前只有部分 QuerySpec 契约和 UI selection，缺完整 q* 语义。

```text
UI selection / Create Selection / query variable
  -> SelectionSpec (filter/cardinality/ordered/propagation)
  -> persisted QuerySpec (literal/createdBy/modifiedBy/ownerBody/adjacent/tangent/pattern/union/...)
  -> resolve at pinned scope/version/config/history position
  -> resolved | stale | ambiguous | unsupported
  -> only resolved + cardinality OK enters plan
```

规则：

- `QuerySpec` 是持久设计意图；编译出的 `PersistentRef[]` 只是缓存，不是设计事实。
- 四种状态；0/1/>1 显式处理；不得“取第一个”、不得 area/index/nearest/bbox 回退。
- Query Variable 是历史行；下游按名称 + 历史位置绑定，不复制展开集合。
- 查询解析在 MS（文档/身份）与 evaluator（op-local）分层；结果带 revision/config pin。
- 缺完整 q* 规范是 P0 缺口；在补齐前，特征输入只允许已冻结的 RegionRef/TopologyRef/字面量 QuerySpec。

### 3.14 树操作矩阵

| 操作 | 前置校验 | 事务/undo | 失败语义 |
|---|---|---|---|
| 插入 | base/身份/端口/依赖/参数 schema | 一个 EditTxn + 一个 undo | 零行/零端口/零 ID |
| 编辑参数 | schema/引用/dirty 闭包 | 一个 EditTxn + 一个 undo | 保持旧行/旧几何；不半更新 |
| 重命名 | 行存在/名称合法 | 元数据写入 + 一个 undo | 零写 |
| 抑制/取消 | 依赖/状态优先级 | 级联状态 + 一个 undo | 零写；不用 last-healthy |
| 重排 | 依赖仍 backward/无环/无重复 position | 重编号 + 重算 + 一个 undo | 结构化冲突；零写 |
| 回滚 cursor | cursor 范围/依赖/状态 | cursor + 重算 + 一个 undo | 零写 |
| 删除 | 下游依赖/引用/权限 | 删除/tombstone + 一个 undo | 有依赖默认拒绝；显式级联需 HITL |
| 复制/粘贴 | 子图/外部引用/身份 | 新身份 + 引用重映射 + 一个 undo | 不能解析则拒绝；零写 |
| 文件夹/组 | 显示元数据/抑制范围 | 显示元数据 + 一个 undo | 不影响历史顺序；零写 |
| 依赖修复 | 1:1 替换/引用兼容 | 更新引用 + 一个 undo | 歧义/多对多拒绝；零写 |
| 直接编辑 | 工具生命周期/租约/ACL | 标准 IPC + directEdit 行 + 一个 undo | 失败零写；blocked 能力拒绝 |

---

## 4. 草图闭环

### 4.1 草图数据

```text
SketchDefinitionV2 {
  sketchId,
  paramsVersion: 2,
  plane: { ref: PlaneRef, resolvedFrame },
  units,
  entities: SketchEntityV2[],
  vertices: SketchVertex[],
  constraints: SketchConstraint[],
  externalRefs: SketchExternalReference[],
  origin: user|constructor|projected|imported,
  migration?
}
```

- 实体 13+ 类：point/line/circle/arc/ellipse/ellipticalArc/bezier/fitSpline/regularPolygon/rectangle/text/image/polyline/conic 等。
- 每个实体/顶点/约束有持久 ID；顶点共享决定区域拓扑。
- 约束 16 类：coincident/concentric/curvature/equal/fix/flow/horizontal/midpoint/normal/parallel/perpendicular/pierce/symmetric/tangent/vertical/dimension。
- 尺寸是约束子族：distance/length/radius/diameter/angle/arcLength/...，支持 driving/driven、表达式、单位、容差。

### 4.2 草图会话

```text
createSketch
  -> 选择平面/面
  -> 分配 sketchId/rowId/historyPosition
  -> 写空 SketchDefinitionV2 + 空 SketchOutputRecord
  -> 返回 sketchId/baseRevision

SketchSession
  -> 内存实体/约束编辑
  -> solve preview（不写文档）
  -> 展示 DOF/冲突/失败约束/区域预览
  -> applySketchEdit/commit（批量、一个 undo）
```

关键原则：

- 草图工具不直接写 RPC；统一走 SketchCommandService，批量提交。
- 预览求解与提交求解使用同一 solver-neutral 输入/版本；不要把预览 solver 和提交 solver 分成两套。
- 求解在写事务之外执行；提交事务只写 design + 输出记录，保证“求解慢不占写锁”。
- 失败/冲突不提交；用户取消零写。

### 4.3 求解

```text
SolverNeutralSketchIR {
  sketchRevision, designHash,
  planeFrame, units, seed,
  tolerances, iterationBudget, deadline,
  entities, constraints, draggedSet, initialParams
}

SketchSolveResult {
  status: solved | underConstrained | overConstrained | failed,
  dof, residuals, iterations,
  solverId, solverVersion, tolerances, seed,
  failedConstraintIds[], redundantConstraintIds[], conflictRank[],
  solvedHash, diagnostics[], solvedGeometry
}
```

- 业务层只依赖 solver-neutral 接口；后端/求解器版本进入结果和缓存 key。
- `failed`/`overConstrained` 不产生可消费输出。
- **目标决策（D-A13）**：`underConstrained` 允许生成/消费区域，但必须带 DOF/欠约束诊断与 UI 警告；可选 strict 模式要求完全约束。当前“under-constrained 默认 outputEligible=false”是保守默认，需 ADR/CCB 改为目标策略；G1/G2 按目标策略验收。
- 求解结果不写入 design；只写 `SketchOutputRecord`/派生缓存。
- 兼容映射：legacy `ok→solved`、`underconstrained→underConstrained`、`conflicting→overConstrained`（或 `failed`，按冲突可解性）、`failed→failed`；只做状态适配，不形成第二套求解状态机。
- 同一 sketchRevision + designHash + solver identity + tolerances/seed 必须可复现；不满足则不得发布输出。

### 4.4 区域生成

```text
SketchOutputRecord {
  sketchId, sketchRevision, designHash,
  outputRevision,
  entities, vertices, curves,
  regions: [{ regionId, signature, loops[], area, holes[] }],
  wires, points,
  diagnostics, validity, solvedHash, outputHash
}
```

- 区域由闭合 loop 构成；使用共享顶点/曲线身份，不用坐标近似判断连接。
- construction/annotation 默认不参与 profile；`profileEligible` 显式控制。
- 区域身份：`RegionId` 写入时分配并持久化；signature 由 loop token 集派生，作为匹配器，不作为候选搜索键。
- 区域排序只用于显示/稳定输出，不作为身份；禁止 area/index/centroid/nearest/bbox/loop 顺序作为身份或回退。
- 区域变化时：ID 仍存在但 signature 不匹配 → stale/fail-closed；区域消失 → 引用 faulted；不得自动重定向。
- 一个草图可输出多区域/多曲线/多 wire/多 point；下游按端口引用。

### 4.5 草图编辑传播

1. 修改草图/约束/尺寸 → 新 designHash/sketchRevision。
2. 重新求解 → 新 SketchOutputRecord/outputRevision。
3. 下游 RegionRef 按 `(scope, sketchId, regionId)` 查找：
   - 命中且 signature/design pins 匹配 → 可重算；
   - 未命中/签名不匹配 → `faulted(reference)`，保留 last-healthy 仅显示；
   - 多命中 → ambiguous fail-closed。
4. dirty 闭包按历史顺序重算下游特征。
5. 一次草图编辑 = 一个 undo；若求解输出作为独立事务，必须在同一命令回执中报告 `outputState`，且默认不得留下“设计成功但输出 pending 且下游不可用”的不一致；目标为同一逻辑命令原子提交（D-A14）。`SKETCH_V2_OUTPUT_UNDO_GROUP` 当前 off，产品 cutover 时必须与 design+output 同批开启，不得独立翻 on。

---

## 5. 特征闭环

### 5.1 特征创建流程

```text
1. 用户选择工具（manifest 驱动 UI）
2. 捕获输入：RegionRef/TopologyRef/BodySetRef/QuerySpec
3. 校验 schema/条件必填/互斥分支/基数/引用
4. 构建 FeaturePlan（纯函数，不写文档）
5. preview：零写，返回 planDigest/affectedRows/affectedOutputs/previewGeometry
6. commit：校验 base + expectedPlanDigest
7. 一个 EditTxn：
   - 插入 HistoryRow
   - 分配 featureInstanceId/rowId/historyPosition
   - 写 params/definition pin
   - 声明输出端口
   - 写 journal/receipt
8. ordered evaluator -> 内核 -> 输出 -> outputRevision
9. 一个 undo 组；刷新树/几何
```

特征层负责的语义（不能推给 op 层）：

- profile/region 选择与基数；
- end condition（Blind/Up to next/Up to face/Up to part/Up to vertex/Through all/Symmetric where valid）；
- boolean/merge scope（New/Add/Remove/Intersect、body set、keep tools）；
- solid/surface/thin 分支；
- draft/thin wall 等组合条件；
- 失败分类与可修复引用。

### 5.2 特征族路线

| 特征 | 特征层语义 | 内核/op 路线 | 关键点 |
|---|---|---|---|
| Extrude | profile regions/faces、方向、end bound、boolean scope、draft/thin | `opExtrude` + `opBoolean` | 区域端口消费；New/Add/Remove/Intersect；Solid/Surface/Thin 分支 |
| Revolve | profile+axis、角度/方向、boolean | `opRevolve` | 轴引用持久化；full/angle |
| Sweep | profile+path、twist/scale、boolean | `opSweep` | path 连通性/方向；多 profile |
| Loft | 有序 section、guides、continuity | `opLoft` | 顺序语义；G1/G2 连续性 |
| Boolean | targets/tools、操作类型、keep tools | `opBoolean` | body set 显式；消费/修改集合 |
| Fillet/Full round/Modify | edge/face 集、半径/变半径、continuity | `opFillet`/`opFullRoundFillet`/`opModifyFillet` | 拓扑引用；失败边诊断 |
| Chamfer | edge 集、距离/角度 | `opChamfer` | 同 fillet |
| Shell | face 集、厚度、方向 | `opShell` | 开放面/厚度 |
| Draft/Body draft | face 集、neutral plane、角度 | `opDraft`/`opBodyDraft` | 中性面引用 |
| Hole | position query、标准/螺纹/深度 | `opHole` | 位置 QuerySpec；失败孔列表 |
| Pattern | seed feature/body、方向/数量/间距 | `opPattern` | 实例身份；依赖重映射 |
| Mirror | plane、features/bodies | `opPattern` mirror | 实例身份 |
| Split | body/tool、保留侧 | `opSplitPart` | 前后 side 查询 |
| Transform | body、变换 | `opTransform` | 刚体/缩放语义 |
| Thicken/Enclose | surface/sheet、厚度/封闭 | `opThicken`/`opEnclose` | 许可/能力 gate |
| Surface/Curve | boundary/fill/ruled/offset/project 等 | `opBoundarySurface`/`opFillSurface`/... | 曲面/线输出端口 |
| Direct edit | move/delete/replace/offset face | 标准编辑工具 + `op*` | 作为 `directEdit` 行 |
| Derived | 外部文档/工作区/版本/config | `opMergeContexts` | pin；合并映射 |
| Composite | 独立 PartId/BodySet | `opCreateCompositePart` | 不是显示分组 |
| Plane/Helix/MateConnector | 构造/坐标输出 | `opPlane`/`opHelix`/`opMateConnector` | 作为历史行/端口 |
| Sheet metal/frame | 专用子系统 | 独立 ADR/kernel | 不塞进通用 feature 链 |

### 5.3 输出与下游

- 每个特征定义声明输出端口；evaluator 为每个端口写 `outputRevision`。
- 下游引用 `(featureId, portId)`，不引用 body 数组下标/隐式 main。
- 一个 body 只能有一个 active producer output；boolean/merge 需要显式消费/修改映射。
- 多输出/多 body 目标：显式端口；单输出兼容 `main`。
- 失败特征不发布 valid 输出；下游 faulted/级联抑制，last-healthy 仅显示。

---

## 6. Ordered evaluator

### 6.1 执行阶段

```text
1. Load
   - rows/params/output records/base/cursor/suppression/config
2. Validate
   - rowId/position/owner/ports/input edges/definition pins
   - cycle/forward ref/duplicate position/single producer/kind/revision
3. Dirty closure
   - seed rows + downstream + config/query affected
4. Execute
   - active rows in historyPosition order
   - skip suppressed/rollback-clipped
   - resolve inputs from producer outputs
   - cache lookup; miss -> definition build -> kernel
   - create outputs/outputRevision
5. Publish
   - body terminals, output records, fault states, diagnostics
6. Commit
   - same transaction or preview overlay; zero-write on failure
```

### 6.2 缓存

- key 至少包含：definition/version、paramsDigest、input (portId, outputRevision/artifactHash)、config、kernel/solver version、tolerance/units。
- 缓存只保存派生结果；不得让缓存成为设计事实或读路径隐式写入。
- pull/rebase/undo/redo/config switch/suppression/reorder 必须使相关缓存失效。
- last-healthy 是缓存/显示状态，不是 valid output；下游不得读取。

### 6.3 故障

```text
Fault {
  code, severity, message,
  rowId, featureId?, field/path?,
  cause: validation | reference | evaluation | writeback | upstream-blocked,
  failedRevision, lastHealthyOutputRevision?,
  diagnostics[]
}
```

- `faulted` 持久化 params/身份/诊断；last-healthy 仅显示。
- 下游消费 faulted 输出时进入 `upstream-blocked`/cascade suppressed；不得使用旧几何。
- **第一闭环采用同步原子求值**：validate→plan→savepoint/isolated evaluate→成功才写行/端口/几何/journal；失败回滚零写。
- 若未来启用 paused/async regeneration，必须显式把行持久化为 pending/faulted，receipt 带 `evaluationState`，下游不可消费，且不得返回成功+旧几何；该模式需独立 ADR/切片，不属于第一闭环零写承诺。
- 任何模式都不得提交部分行/部分几何；不得把 last-healthy 当 current。
- 读路径不触发求值；树只读持久状态。

### 6.4 多输出

- evaluator 显式支持 definition 声明多个输出端口；每个端口独立 revision。
- 下游输入按 port 解析；不存在“隐式取 first/main” except single-output compatibility.
- 草图是第一个真正的多输出 producer（regions/curves/wires/points）。
- 多输出产品化是 feature tree 闭环的关键，不得长期停留在单输出隐式 main。

---

## 7. 命令、事务与 undo

### 7.1 命令信封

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

- 现有 shared V1 是 metadata/内部信封（无 `op` 字段）；V2 才是带 payload/成员的 additive 目标。
- 所有写命令（草图、特征、树编辑、变量、直接编辑）统一 V2。
- 服务端派生 actor/groupId；客户端不得伪造。
- base 校验在写事务前；cold/stale 拒绝。
- 幂等：同 key + payloadHash 返回原 receipt；不同 payload 冲突。
- 组命令 V2 `ops[]` 与 `members[]` 1:1；V1 `applyFeatureOps(_ops)` 在 V2 前仍是 transport。

### 7.2 Preview/commit

- preview 与 commit 共用同一个 `FeaturePlan` 构建器，返回同一 `planDigest`。
- preview 不分配持久 ID、不写 params/行/端口/journal/缓存/undo。
- commit 重新解析命令、重验 base、重建计划并比对 digest；不一致零写。
- preview 失败只影响预览，不写树；commit 失败零写。

### 7.3 Receipt 与 undo 组

```text
Receipt {
  opId, groupId?,
  planDigest,
  baseBefore, baseAfter,
  changedRowIds[],
  outputs: OutputRef[],
  journalSeq,
  diagnostics[]
}
```

- 一次用户动作 = 一个 undo 组；组内可包含多个物理事务/内核 op。
- CommandJournal 是用户可见 undo 协调/审计权威；native `BriefcaseTxns` 是物理通道。
- undo/redo 单调追加历史 revision；不得复用 journalSeq；不得把 native undo 当跨 push undo。
- push/autosave 清除 native undo 的事实必须可见；跨 push 回退是前向 revert/新版本。
- insertFeature/delete/suppress/reorder/rollback 必须有明确 undo 覆盖；当前 service-side insertFeature undo 缺口需在闭环切片关闭。

---

## 8. 持久化与版本

### 8.1 BIS 布局（目标）

| 数据 | 存储 | 说明 |
|---|---|---|
| Feature 参数 | `LubanCAD.Feature` + `ParamsEnvelope` | 设计事实 |
| 草图设计 | `LubanCAD.SketchDesign` (`SketchDefinitionV2`) | 设计事实；不存 solved 坐标 |
| 草图输出 | `LubanCAD.SketchOutputRecord` | 派生/输出；含 regionId/outputRevision |
| 历史行投影 | `HistoryRowProjection` / `HistorySketchRowProjection` | 身份/顺序/状态/端口/引用；不复制 params |
| 输出端口 | 行投影 ports（第一闭环；FT-03 决定） | `FeaturePort` element 后置，需迁移 ADR；不双写 |
| 命令 journal | `CommandJournal`/OpLog + durable ledger | 幂等/undo/审计；不得只用本地 JSON |
| 变量 | `VariableRow` | 目标 canonical 行 |
| 文档版本 | `LubanDocumentVersion` | schema/params/migration gate |
| 版本绑定 | `DesignVersionBindingV1` | checkpoint + rows/ports/sketch pins |

### 8.2 事务

- 一个命令的 `EditTxn` 内写：params/design、行/端口投影、journal/receipt、identity 分配。
- 失败/取消/校验拒绝零写。
- 求解在事务外；但 design + output 的逻辑命令应在回执中原子呈现；目标同一逻辑命令（D-A14），必要时用 outbox + `outputState`，不得静默设计成功/输出失败。若保留独立事务，`SKETCH_V2_OUTPUT_UNDO_GROUP` 必须与产品 cutover 同批开启，保证一个用户动作一个 undo。
- 读路径不开写事务/不拿写租约/不 save/rebuild。

### 8.3 版本

- 版本 = immutable changeset + 真实 checkpoint + 设计绑定（rowsHash/portsHash/sketch pins/journal high-water/schema versions）。
- Named Version 在 checkpoint 未完成时 `pendingCheckpoint`；不得假装可重开。
- 版本读取验证物理 checkpoint 和 binding manifest；不匹配 fail-closed，不合成空树/base。
- 旧文档无 canonical base → legacy 只读/fail-closed；回填是独立 HITL，不在读时执行。

---

## 9. 前端架构

### 9.1 单一 Part Studio read model

```text
PartStudioReadModel {
  key: (iModelKey, partStudioId, revision),
  tree: canonical rows/ports/inputs/base,
  bodies, variables, sketch outputs,
  status: { stale, error, pendingWrites, degraded },
  selectors: tree/parts/dialogs/diagnostics
}
```

- 一个刷新入口；tree/bodies/variables/sketch 共享 revision/epoch，避免“新树旧 body”。
- typed history 与 v1 树共用同一 read model；cutover 前 v1 adapter，cutover 后 canonical。
- 不写第二棵树/store；zustand 只存 UI 状态（选中、展开、隐藏、对话框）。

### 9.2 单一 command service

- 构建 FeatureOpCommand/Group、lease、版本门、只读门、幂等、preview/commit、receipt。
- 维护 pending operation 记录，树行可显示 in-flight/busy。
- 成功后统一刷新；失败回滚 pending overlay，不污染树。
- undo/redo 由标准事务事件驱动；不接受组件自建 undo 栈。

### 9.3 树 UI

- 行类型：feature/sketch/plane/variable/queryVariable/compositePart/derived/mateConnector/directEdit/body 显示行。
- 行状态：active/pending/faulted/suppressed/rollback-clipped + warning/stale。
- 控件：rename、suppress、delete、reorder、rollback cursor、folder/group、copy/paste、dependency repair、show dependencies、filter/search。
- 预览行是 transient overlay，不可写、不可选中为设计事实。
- rollback bar 只在后端 cursor 命令存在时启用；不得前端模拟。
- drag reorder 必须 preview→confirm→command；不得直接重排 React 数组。
- 选择：树/画布/对话框/草图统一 selection authority；持久化引用先解析 body/scope。

### 9.4 草图 UI

- 草图 session 显式：plane、baseRevision、solverState、pendingOps。
- 工具不直接 RPC；统一 SketchCommandService 批量提交。
- 显示 DOF/冲突/失败约束/区域预览；失败显式，不伪造绿色状态。
- 退出草图：接受/取消；取消零写；接受一个 undo。

### 9.5 特征对话框

- 由 manifest `formSchema` 生成；条件字段/互斥分支由 schema 驱动。
- 输入选择使用 QuerySpec/RegionRef/TopologyRef；选择基数校验前置。
- preview 是 transient overlay；失败不阻塞编辑，但 commit 失败保留对话框并显示诊断。
- 结构键默认锁定；修改结构键走重定义命令。

---

## 10. 读接口与错误模型

### 10.1 读接口

| 接口 | 返回 | 说明 |
|---|---|---|
| `getHistoryTree` | `{base, rows, deferredRows, legacyRows, order, display, diagnostics, source}` | 目标产品树 |
| `getFeatureTree` | `FeatureTreeEntry[]` | 兼容；形状不变 |
| `getSketchDesign` | `SketchDefinitionV2` + pins | 草图设计 |
| `getSketchV2Output` | `SketchOutputRecord` + outputRevision | 草图输出 |
| `getBodies` | bodies + source output refs | 派生几何 |
| `getVariables` | variables + revision/digest | 变量 |
| `getMassProperties` | mass props + output revision | 测量 |

- V1/V2/V3 读 DTO 用 `schemaVersion` 判别；旧客户端不得收新 variant。
- deferred rows 显式返回 + 非致命诊断，不静默丢弃。
- 读路径零写/零 rebuild/零 ID/零 journal/undo/push/ACL。

### 10.2 错误

- gate：`DOC_VERSION_*`、认证/租约/只读、接口版本。
- plan：`history/*`、`history-edit/*`、schema/identity/port/cardinality/cycle/forward ref。
- execution：solver/kernel/writeback/fault。
- 每错误含 code/reason/path/row/feature/port；UI 映射到字段、对话框、树行、诊断面板。
- 禁止 `ok:true` + status=1；禁止成功+旧几何；禁止部分组提交。

---

## 11. 状态机汇总

### 11.1 命令（第一闭环，同步）

```text
DRAFT -> VALIDATED -> PREVIEW -> COMMITTING -> EVALUATING -> COMMITTED
   |         |            |          |             |
   +------> INVALID      cancel     +-----------> FAILED (zero write)
```

paused/async 模式（非第一闭环）另行：

```text
COMMITTING -> COMMITTED(evaluationState=pending) -> EVALUATED
                                             \-> FAULTED (显式持久状态)
```

### 11.2 evaluator

```text
IDLE -> VALIDATING -> PLANNING -> EVALUATING -> PUBLISHING -> COMMITTED
                          |             |
                          +-----------> FAILED (zero write; 第一闭环)
```

async 模式下 EVALUATING 失败才写 faulted 行；该模式不属于第一闭环。

### 11.3 树行

```text
(new) -> pending -> active
           |          |
           +-> faulted <- (evaluation/reference/writeback)
active/faulted/pending -> suppressed -> (unsuppress) -> prior
any -> rollback-clipped -> (cursor forward) -> prior
```

---

## 12. 纵向切片与验收

### 12.1 切片顺序

| 切片 | 范围 | 前置 | 出口 |
|---|---|---|---|
| **VS-0 基线** | 当前 v1：草图→拉伸→树→undo→save/reopen | 无 | E2/E3 golden loop；证明集成基线 |
| **VS-1 草图权威** | v2 SketchDefinition/SolverCore/RegionId/OutputRecord | VS-0; 契约 | 草图编辑→区域→undo；单草图权威 |
| **VS-2 特征/求值** | Region→Extrude Solid/New/Blind→ordered evaluator→main body | VS-1; 内核 op | 一区域一特征；体积/质心 oracle；失败零写 |
| **VS-3 树读/基础编辑** | canonical tree read + suppress/rename/delete | VS-2; 树契约 | 单树；每操作一个 undo；读零写 |
| **VS-4 完整树编辑** | reorder/rollback cursor/copy-paste/group/folder/dependency repair | VS-3; ADR | 依赖校验；回滚插入；每操作 undo |
| **VS-5 多输出/变量/派生** | 多区域/多特征、变量、派生、直接编辑行 | VS-2/3; schema | 多输出端口；变量历史；directEdit |
| **VS-6 版本/重开** | save→push→Named Version→checkpoint binding→cold reopen | VS-3/5; Hub | 版本可验证；冷重建稳定 |
| **VS-7 AI** | MCP/Harness read/write+HITL | VS-6; AI | 同 toolId/FeatureOp/事务/审计 |

### 12.2 Golden loop 验收（Loop-L0/L1）

**Loop-L0（VS-0）**：当前 v1 路径的打开→草图→拉伸→树→undo→save/reopen 可重复。

**Loop-L1（VS-C0/SK/EX/TR/PS）**：

1. 打开 Part Studio；创建平面草图。
2. 画矩形/圆/线/弧；添加水平/垂直/重合/相等/固定/相切 + 尺寸。
3. 求解状态显示；生成一个封闭区域；区域 RegionId 稳定。
4. 创建 Extrude（Solid/New/Blind/单区域）；生成一个 `main` body。
5. 树同时显示 sketch 行和 feature 行；端口/输入正确。
6. 修改草图尺寸/删除实体：下游重算或 faulted；无旧几何伪装。
7. 修改 Extrude 深度：body 更新；一个 undo。
8. suppress/unsuppress、rename、delete：读回/undo/保存稳定。
9. 保存 → push → Named Version → checkpoint → 只读重开；树/params/身份/几何一致（VS-PS）。
10. 关闭/重开/冷重建；无 ghost body/cache；读路径零写（VS-PS）。

**VS-4（Loop-L2）另验**：reorder 独立特征成功、跨依赖 reorder 拒绝；rollback cursor → 插入 → roll forward；copy-paste/group/folder/repair。

**VS-7（Loop-L3）另验**：AI 通过同一工具预览/确认/提交；与手工操作结果一致。

### 12.3 证据

- E0 合同/单元；E1 StandaloneDb/组件；E2 隔离真栈；E3 真实 UI；E4 发布/规模。
- E2/E3 由独立 runner/QA 签收；实现者不自证。
- 每个切片必须有 `evidenceId`、commit/hash、bundle/freeze、compose/ports/seed、命令/测试 ID、red tests、日志/截图/trace。
- 无 E2/E3 不得宣称 `supported`/`full`；`covered`/`partial` 不是完成。

---

## 13. 工作分解映射（M15）

本文件对应团队派工中的 **M15 闭环集成**：

| 门/切片 | 范围 | 主责 | 第一闭环 |
|---|---|---|---|
| `VS-0` | v1 baseline：草图→拉伸→树→undo→save/reopen | B3（B2 参与） | 是（基线） |
| `VS-C0` | 契约基线：HistoryRow/ports/identity/manifest/command envelope | C1（A0 评审） | 是 |
| `VS-SK` | 草图切片：创建/约束/求解/区域/undo | B3 | 是 |
| `VS-EX` | 特征切片：区域→Extrude→ordered evaluator→body | B2 | 是 |
| `VS-BIS` | BIS spike S-01..S-06 / Go-No-Go | H1（N1/B1/C1 参与） | 是（VS-PS 前） |
| `VS-TR` | 树切片：read + suppress/rename/delete | B1 | 是 |
| `VS-PS` | 持久化切片：save/reopen/cold rebuild/version | H1 | 是 |
| `VS-4` | 完整树层：reorder/rollback/copy-paste/group/folder/repair | B1（C2 参与） | 否（后续） |
| `VS-AI` | AI/MCP 切片：read/write+HITL | B5 | 否（后续） |
| `VS-QA` | 独立 E2/E3 证据/门 | Q1 | 是（签收） |

`VS-0..VS-7` 是实现切片；`VS-C0/SK/EX/TR/PS/AI/QA` 是交付门。详见 [PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) §7。

---

## 14. 风险与开放决策

| 风险/决策 | 影响 | 处置 |
|---|---|---|
| v1/v2 双草图权威 | 闭环分裂 | 目标 v2 单权威；旧文档 legacy 只读；显式迁移 |
| FeatureOp 无 base/digest/receipt | 无法证明 preview=commit/幂等 | 统一命令信封；additive 方法/版本列车 |
| 双 undo（service/native） | 用户行为不一致 | 一个 undo 组权威；native 物理通道；缺口任务化 |
| 树投影/端口物理形态 | 多输出/树编辑持久化 | FT-03 决定第一闭环用行投影 ports；FeaturePort 后置迁移 ADR；待 ARB/CCB 会签 |
| rollback 只有 session planner | 无法真正回滚 | 持久 cursor + 命令 + ADR |
| delete in-use 未定义 | 悬空引用 | 默认 fail-closed；显式级联需 HITL |
| 写租约仅进程内 | 多实例/多用户不安全 | 持久租约+fence；单写者声明 |
| checkpoint 无设计绑定 | 版本不可验证 | DesignVersionBinding + ready 门 |
| manifest 与 wire DTO 分裂 | 参数/端口不一致 | 单一 manifest，生成/适配 |
| Feature layer 规范缺失 | 特征语义/输入/端口无法统一 | 补 FeatureDefinition/条件必填/输入输出/失败契约 |
| q* 查询/选择规范缺失 | 特征输入与树编辑无法稳定引用 | 补 QuerySpec/q* 代数/四态解析/基数/持久化 |
| 欠约束消费策略未定 | G1/G2 与草图输出不一致 | D-A13：目标可消费+警告；strict 可选；ADR/CCB |
| design+output 原子性/undo 未定 | 草稿成功、输出失败或两个 undo | D-A14：同一逻辑命令/同批 undo group；`SKETCH_V2_OUTPUT_UNDO_GROUP` |
| body/bodySet 身份未定 | TopologyRef/端口/重开不稳定 | D-A15：平台分配/持久化/lineage；native 只给候选 |
| paused/async regeneration 未定 | fault/receipt/零写边界不清 | D-A16：独立 ADR；显式 pending/faulted；非第一闭环 |
| 内核 in-process | crash 影响全栈 | geometry-service/隔离/超时 |
| 多输出 evaluator 未产品化 | 特征树受限 | VS-2/VS-5 显式端口 |

---

## 15. 不宣称

- 本文不是批准、冻结、实现完成、证据或产品启用；v1 仍是当前产品默认。
- 不宣称当前已支持 reorder/rollback/多输出/完整树编辑/AI 写；当前产品树是 flat legacy，相关能力需按本文切片实现。
- 不宣称 1.92/1.0.6/1.0.7/R2 已冻结或发布；不宣称 Named Version/checkpoint 已具备设计绑定。
- 不宣称多用户/实时协同/工业发布；当前是单写者基线。
- 不宣称任何测试/真栈/性能结果；本文未运行测试/构建/真栈/发布命令。

---

*特征树全架构（2026-12-12，Proposed）。核心：一棵有序历史树、显式端口、身份写时分配、preview=commit、失败零写、一次动作一个 undo、保存/重开/版本可验证。*

# 当前实现状态（as-built/default-off）— 2026-12-11

> **状态：as-built/default-off 状态快照（2026-12-11；2026-12-12 标注）。**
>
> **2026-12-12 补充**：目标技术架构/建模闭环见
> [TECHNICAL-ARCHITECTURE-2026-12-12.md](./TECHNICAL-ARCHITECTURE-2026-12-12.md)；
> 特征树全架构见
> [FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./FEATURE-TREE-ARCHITECTURE-2026-12-12.md)；
> 模块技术路线见
> [MODULE-TECHNICAL-ROUTES-2026-12-12.md](./MODULE-TECHNICAL-ROUTES-2026-12-12.md)。
> 本文保留为 **as-built/default-off 状态快照**；目标方案与当前实现状态冲突时，
> 当前实现/default/版本仍以本文与证据为准，目标设计以新文档为准。
>
> 本文件把当前**已冻结的设计选择**与**已实现但 default-off 的能力**收敛为
> 单一权威的“最新技术架构”视图。它是当前架构状态、数据模型、读写管道、
> 身份/版本边界与旧代码处置原则的**唯一最新总入口**。
>
> - **不是 Gate/release/产品启用**：不改变任何 Gate、Stage、release、
>   W0、能力账本或产品默认；不发布、不部署、不启用。
> - **default off**：本文描述的所有 v2/typed-rows/1.92/R2 能力默认关闭；
>   **v1 仍是产品默认写路径**。
> - **冲突规则**：与旧设计/计划/状态文档冲突时，**以本文为准**；已签署的
>   CCB/ARB/Owner/AIRR 决定记录在其签署范围内仍是决定文本，本文不改写其
>   签字内容，只统一“当前是否实现/启用/默认值/版本”的状态陈述（见 §1）。
> - **不是新决定**：本文不新批任何 AIRR/ADR/CCB、不冻结任何接口、不签署
>   任何记录、不关闭任何例外；所有状态均来自已记录的决定/证据/冻结矩阵。
> - **不伪造证据**：本文不运行测试/构建/真栈/发布命令；私有 backend 事实
>   只引用类别级报告值，公共仓不可独立复现。
>
> Gate 固定快照：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
> v1 仍是产品默认写路径。**
>
> 日期：2026-12-11
>
> 公共仓边界：只使用仓库相对路径与公开/脱敏事实；不包含私有源码、私有
> 绝对路径、密钥、native 构建证据或客户数据。

---

## 1. 状态与权威关系

### 1.1 本文件是什么

1. **当前实现/default-off 状态的唯一总入口**：覆盖模块与依赖、数据模型、
   写管道、读管道、身份/顺序/版本、启用/发布边界、旧代码处置原则与文档
   权威关系。**目标技术架构/建模闭环以 `TECHNICAL-ARCHITECTURE-2026-12-12.md`
   为准；本文保留为 as-built 快照。**
2. **“已冻结 + 已实现 default-off”的收口**：设计选择以
   `AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`（DB-01..DB-08）为输入；
   实现状态以 AF-2 各决策/证据/CCB 记录与冻结矩阵为输入。
3. **状态仲裁器**：对“当前是否实现、是否启用、默认值是什么、当前版本是
   什么、哪些能力仍是 Proposed”给出单一答案；旧文档中过期的“进行中/
   未实现/1.91 工作树”等表述不再作为当前状态。

### 1.2 本文件不是什么

- 不是 AIRR/ADR/CCB/ARB 批准、不是接口冻结、不是 release manifest、
  不是证据验收、不是 Gate/Stage 结论。
- 不是产品启用说明；不改变 v1 默认，不把任何 default-off 能力写成可用。
- 不是私有仓状态声明；私有 backend/schema 事实以私有仓正式记录与产物为准，
  公共仓只引用类别级结论。
- 不是旧文档的删除授权；§10 只标注权威关系与处理建议，不实际删除文档。

### 1.3 权威顺序与冲突处理

| 顺序 | 文档类别 | 在本文中的角色 | 冲突时 |
|---|---|---|---|
| 1 | **本文** | as-built/当前实现与默认状态的快照 | 当前状态以本文为准；目标设计以 `TECHNICAL-ARCHITECTURE-2026-12-12.md` 为准 |
| 2 | `CCB-20261211-001..004` 决策记录、`CONTRACT-CHANGE-BOARD.md`、`INTERFACE-FREEZE-MATRIX.md`、`EXCEPTIONS.md` | 契约批准/冻结登记/例外事实 | 其签署范围内以记录为准；当前状态以本文汇总 |
| 3 | `AF-2-*-OWNER-DECISION`、`AF-2-COMPLETION-OWNER-DIRECTIVE`、`AF-2-W4-OWNER-DECISION` | Owner 决定/授权范围 | 决定文本以记录为准；实现状态以本文汇总 |
| 4 | AF-2 AIRR（typed rows、sketch owner 1.92、R2、variable/多输出） | 各自切片的 AIRR/设计依据 | 未批准/未实现部分不因本文变成已批准 |
| 5 | AF-2 证据文档（implementation/export/backend/B-lite/R2/C shadow） | 证据记录，按 E0–E4 分级 | 证据数字以其文档为准；本文不重算 |
| 6 | AF-1 WP 提案、AF-1 审计/评审包、AF-0 草案、旧 Phase/V2 计划与状态文档 | 历史提案/过程/状态 | 不再作为“当前状态”权威；见 §10 |

说明：**“以本文为准”只针对当前技术架构与状态陈述**。例如某证据文档写
“backend 映射进行中”，后续 backend 证据已完成，则以本文/后续证据为准；
某 AIRR 写“未授权”，但后续 Owner 决策已授权且 CCB 已签，则以决策/CCB
记录为准。任何正式签字文本不被本文改写。

### 1.4 固定状态快照（2026-12-11）

| 项 | 状态 |
|---|---|
| 产品默认 | **v1 仍是产品默认写路径**；v2/typed rows/1.92/R2 全部 default off |
| shared `LubanFeatureRpcInterface.interfaceVersion` | **1.92.0（工作树）**；1.91.0 为已签但未发布的前一列车；包 semver 仍 `1.0.0`（未对齐） |
| 公共读面 | `getHistoryTree` 返回 `HistoryTreeReadResultV1 \| HistorySketchTreeReadResultV192`；`getFeatureTree` 逐字不变；default off |
| 私有 backend schema | **1.0.6**（B-lite feature-only projection）与 **1.0.7**（sketch projection）均为 additive、default off；无回填/迁移 |
| 写投影 | B-lite/1.0.7 投影与 FeatureOp/`EditTxn` 同事务；失败/取消零写；默认 off |
| R2 精确版本门 | 已实现（私有 backend，default off/可观测）；enforce 隔离真栈有类别级证据；产品未启用、旧客户端未受生产保护 |
| CCB | CCB-20261211-001..004 均 Approved（单人项目例外 X-35..38）；不等于 release/产品启用/G2 冻结 |
| 冻结/bundle | freeze/bundle 已机械更新到 1.92.0；bundle `source.dirty=true`，release 模式拒绝；不是发布证据 |
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 5/0；full=0** |

> **2026-12-12 政策注（非快照重写）**：ADR-FT-08 / CCB-20261212-002 已将
> **SketchDesign v2-only 定为产品路线、RPC 1.92 定为支持下限**；v1 草图文档只读、
> 不迁移（X-41），v2-only 代码切换待 S3。本文“v1 仍是产品默认写路径”等 default-off
> 描述是 2026-12-11 的 as-built 快照；下文“1.92 backend 可服务旧 web”等表述只描述
> iTwin 握手机制，不构成对旧 web/旧产物的产品支持承诺。

---

## 2. 核心原则（不可并存第二套）

1. **iTwin/BIS 唯一底座**：模型数据、事务、工具生命周期、视图、选择、
   undo 全部基于 iTwin.js/iModel/BIS；禁止第二套模型库、渲染平台、建模 API、
   选择/撤销状态机。
2. **FeatureOp 唯一参数化写管道**：参数化操作只走 `LubanFeatureRpcInterface`
   的 FeatureOp；直接编辑只走 `EditTools.startCommand` +
   `basicManipulationIpc`/`solidModelingIpc`。禁止第二套写路径。
3. **单一 ordered-history evaluator**：执行权威是单一、按 `historyPosition`
   顺序求值的 evaluator（Phase 1 在私有 modeling-server，目标 geometry-service）；
   EDE 仅存储/通知，不执行、不决定 cursor/dirty/undo/cache/revision。
4. **DAG 只做依赖/cycle/dirty/失效**：DAG 是 producer→consumer 边、cycle、
   forward-reference、dirty/affected 集合与失效传播的唯一权威；不得用拓扑
   排序替代 `historyPosition` 执行，不得重排执行。
5. **params 是设计事实源**：feature/sketch `params` 是设计事实；
   `HistoryRow`/ports/refs 是**持久投影/身份**；几何/BRep/cache/tessellation/
   last-healthy 是**派生**。同一语义不得双持久化，投影不得复制 params。
6. **历史/端口/身份建模范式**：历史是 `HistoryRow` 的唯一树事实；
   `historyPosition` 是唯一执行序；端口是 definition 的显式输出；
   身份是持久 `featureInstanceId`/`sketchId`/`RegionId`/`TopologyRef`，
   写入时分配并持久化，读时零合成。
7. **EDE 仅存储/通知**：EDE 不得执行 feature/op/kernel，不得决定
   cursor/historyPosition、suppression/fault/pending、dirty closure、cache
   validity、output revision，不得形成第二套 undo/树/写路径。
8. **v1 是产品默认，新能力 default off**：本文描述的所有 v2/typed rows/
   1.92/R2 能力默认关闭；任何启用须独立 HITL/CCB/Gate/证据，不得用
   “已实现 default-off”推导“产品可用”。
9. **读路径零写/零 rebuild，失败零写**：树/诊断/ports/版本回读不得触发
   求值、几何写、cache 持久写、ID 分配、journal 追加、undo/push/ACL 变更；
   写入失败/取消/校验拒绝必须零写，不得 `ok:true + status=1` 假成功。
10. **单一 undo 权威**：一次用户动作/accept/cancel 恰好一个用户可见 undo 项；
    operation group/CommandJournal 是用户可见 undo 协调权威，
    native `BriefcaseTxns` 只是物理通道；preview/Final/内部迁移/rebuild
    不进用户 undo。
11. **fail-closed、不伪造**：缺身份/唯一顺序/持久 base/端口/版本时显式不可用；
    不得返回空树、假 canonical rows、伪造 `revision`/`rowsHash`/base，
    不得把 last-healthy 当 current output。
12. **Agent/AI 复用同一管道**：Agent/自动化必须复用同一 `commandId`/`toolId`/
    FeatureOp/EditTools 事务/审计边界；不得第二套建模 API；破坏性操作走 HITL。

---

## 3. 模块与依赖

### 3.1 职责与禁止项

| 模块 | 职责 | 禁止项 |
|---|---|---|
| **`luban-cad/packages/shared`** | 唯一跨仓契约：RPC/DTO/版本常量/错误码；Feature manifest/registry 类型与生成物；history/tree/ports/identity 的严格 parser/validator/纯函数；`history-tree-read` 读 DTO；`feature-op-command` 内部信封 | 不执行特征/几何、不做 dirty/undo/树权威、不 I/O/不读文档/不分配 ID；不 `export *` 内部模块；不新增第二套 canonical row/port/base；不把写侧信封默认导出/产品化 |
| **`luban-cad/packages/editor`** | 第一方建模基座：标准工具基类、`EditTools`、`basicManipulationIpc`/`solidModelingIpc`、能力策略、native 运行时握手、持久拓扑 id 解析 | 不新增第二套建模 API；不绕过工具生命周期自管状态；不替代 FeatureOp 参数化写管道；不把 native 构建证据写入公共仓 |
| **`luban-cad/packages/viewer`** | iTwin 渲染/视图/选择基座；装饰件显示增强 | 不持久化数据事实；不自建渲染管线（须 ADR）；不自管选择/撤销状态机；不改产品默认 |
| **`luban-cad/apps/web`** | 玄镜CAD 产品宿主：Part Studio UI、FeatureOp 消费、`getFeatureTree` 产品树、default-off 诊断 hook | 不写第二棵树/store 树、不把 `getHistoryTree` 接入 `useFeatureSystem.refresh`/`FeatureTree`；不伪造 typed rows/base；不新增产品入口；不改变 v1 默认 |
| **私有 modeling-server（仓外）** | FeatureOp 执行、ordered evaluator、CommandJournal、`EditTxn`、持久投影（1.0.6/1.0.7）、RPC handler、授权、R2 读侧投影 | 不新建第二执行器/树/undo/表单权威；不在读路径 rebuild/写；不伪造 legacyRows/canonical rows/base；不把私有源码/路径/证据写入公共仓 |
| **Hub / webhook-agent / checkpoint worker（仓外）** | iModel/BIS 文档、changeset、checkpoint、storage、webhook、作业面；Hub 是 PDP、各入口是 PEP | 不执行特征/几何求值；不成为第二设计事实源；不把 Hub 状态当 feature/history 权威；公共仓只按官方 REST/产物消费 |
| **`itwinjs-core/` + native** | iTwin/BIS/事务/几何底座；native `SolidKernel.h`/PSBRep 边界；ACIS 仅 Modeler+Polyhedra | 不改生成产物/不手改 `lib`/`dist`；不接未授权 ACIS 能力；不把 native 证据写公共仓；保持单一 canonical native |

### 3.2 依赖方向与构建顺序

```text
itwinjs-core (fork, link:)
   ├── packages/editor ──┐
   └── packages/viewer ──┤
                         ├── packages/shared (唯一契约)
                         │      ├── packages/editor
                         │      ├── packages/viewer
                         │      ├── apps/web
                         │      └── 私有 modeling-server（跨项目 link）
                         └── apps/web
Hub / webhook-agent / checkpoint-worker（仓外）
   └── 经官方 REST/产物与 modeling-server/web 交互（不是编译期依赖）
```

- **构建顺序**：`shared → editor → viewer → web`；改动上游后必须按此顺序
  重建 `dist/`/`lib/`，否则 Vite 可能加载旧代码。
- **私有 backend** 不属于 `luban-cad` pnpm workspace；跨项目 link
  `../luban-cad/packages/shared`，先构建 shared `dist/`。
- **禁止反向依赖**：web 不直接 import 私有 backend；shared 不依赖 editor/
  viewer/web；editor/viewer 不依赖 web；公共仓不依赖私有源码。
- **契约边界**：`@luban-cad/shared` 是唯一跨仓契约；Hub REST 以官方
  clients + `docs/api-specs/*.json` 为语义基准；禁止并行 REST DTO。
- **link 消费**：应用不以 npm registry 替代 `link:`；不得手改生成物；
  freeze/bundle 由官方脚本生成/校验，`--update` 不在 CI 运行。

---

## 4. 数据模型

### 4.1 分层

| 层 | 内容 | 事实性 |
|---|---|---|
| **BIS/iModel** | 文档、元素身份、changeset、版本、ACL、checkpoint | 文档/版本/权限事实 |
| **设计 params** | feature/sketch `params`（含 v2 字段、`paramsVersion`/`paramsDigest`） | **设计事实源** |
| **持久投影/身份** | `HistoryRow`/ports/refs、`featureInstanceId`/`sketchId`/`RegionId`/`TopologyRef`、definition pin | 持久身份/顺序/状态/引用；不复制 params |
| **派生** | 几何/BRep/cache/tessellation/last-healthy 指针 | 可重建派生；不当作设计/版本事实 |

### 4.2 Feature params 与 v1/v2 字段

- 参数化写载荷的唯一事实是 FeatureOp 携带的 `params`；`paramsVersion`/
  `paramsDigest` 标识参数代次/摘要，不是历史 revision、不是 `OutputRevision`。
- v2 字段（`RegionRefV2`、`positionRefsV2`、`axisRefV2`、`endVertexRefV2`、
  `sectionRefs`、`profileRegionRefs`、`pathRefV2` 等）为 additive、严格
  parser；与 legacy 字段互斥或恰一；仅 v2 草图行合法；未知/冲突 fail-closed。
- **X-33 interim**：`TopologyBinding.outputRevision` 仍寄存
  `DocumentIdentity.jsonProperties.luban.outputRevision`（文档级单调 sequence +
  每 Feature 最近成功 revision），尚无 `FeaturePort` element；迁移窗口未开。
- **X-34 interim**：`CommandJournal` 的 durable non-undoable high-water 暂存
  服务端 ledger，不复制事件、不存几何/身份；正式 ledger schema 未完成。
- 同一设计语义不得双持久化（例如同一草图既存 params 又存 native geometry
  stream）；投影只承载身份/顺序/状态/引用。

### 4.3 canonical 历史行、端口与 owner

- `HistoryRow` 是唯一树事实：**9 类 row kind**（feature/sketch/plane/
  variable/queryVariable/compositePart/derived/mateConnector/directEdit）与
  **5 态**（active/pending/faulted/suppressed/rollback-clipped）；状态优先级
  冻结为 `rollback-clipped > suppressed > faulted > pending > active`。
- `rowId` 是文档作用域不透明行身份，不得由位置/数组下标/
  `FeatureTreeEntry.id`/`ECInstanceId` 派生。
- `historyPosition` 是唯一正整数执行序；`treeIndex` 只做显示投影；
  reorder 只改 `historyPosition`，在同一 `EditTxn` 内完成。
- owner 规则：
  - feature/directEdit/mateConnector/compositePart 行强制
    `featureInstanceId`；有 outputs 的行必须有且仅有一个匹配 owner。
  - 1.92 canonical sketch 行以 `sketchId`（`SketchId`）为 owner，仅
    `rowKind='sketch'`；`featureInstanceId`/`sketchId` 恰一，不得同时出现。
  - variable 行 owner-less、`outputs: []`/`ports: []`（当前无 canonical
    variable row；变量仍是 JSON 表）。
  - `LegacyHistoryRowV1` 只用于 legacy 投影；legacy feature 行优先
    `featureInstanceId`，否则 v1.87+ `stableId`；legacy sketch 不带 canonical
    owner，永不升格 canonical。
- ports：`HistoryPortV1`/`HistoryPortV192` 与 `row.outputs[]` 1:1；单输出
  必须恰一个 `main`；多输出显式端口、零或一个 `main`；sketch 端口
  （1.92）owner kind `sketchId`、kind `region/curve/wire/point`、
  cardinality `{0,null}`、无 `main`；端口 id 不得由数组位置/序号派生。
- definition：S5-03 `FeatureDefinitionPortV1` 是 definition/role/
  cardinality 的单一权威；manifest 只贡献 logical kind/cardinality；
  `FeatureOutputPort` 是 legacy/definition 投影；不得第三套。
- `outputRevision`：每个逻辑输出 `(scope, featureId, portId, instancePath?)`
  的正整数 revision；按策略**非递减**（`increment-per-evaluation`/
  `stable-per-version`/`content-addressed`），不是身份/内容哈希/历史
  revision。feature `OutputRevision` 与 1.92 `SketchOutputRevision` 是
  独立品牌，不得混用。

### 4.4 读结果形状：V1 与 1.92 V2

- **V1** `HistoryTreeReadResultV1`（`history-tree-read/1`）：
  canonical `rows` + 显式 `deferredRows`（五类 deferred 行保留完整
  `HistoryRow`，不静默丢弃）+ `legacyRows` + 只读 `base` + display-only
  `order`/`display` + 非致命 `diagnostics` + 诚实 `source` 分类。
- **V2** `HistorySketchTreeReadResultV192`（`history-tree-read/2`）：
  在 V1 envelope 基础上增加 canonical sketch 行/sketch 端口/sketch input 边；
  由 `schemaVersion` 判别，V1 与 V2 互斥；1.91 类型/结果形状逐字不变。
- **失败表达**：1.91/1.92 方法保持 success-only + typed RPC error；稳定码
  已冻结 `history/read-disabled`、`history/read-unavailable`、
  `canonical-history-base-unavailable`；`history/sketch-*` 命名空间随 1.92
  导出，具体字面量/词表最终以 CCB 记录为准；不得返回空树/假 rows/base。
- **deferred 行**：queryVariable/compositePart/derived/mateConnector/
  directEdit 五类进入 `deferredRows`，产生
  `history-schema/deferred-row-kind` 非致命诊断，并出现在 order/display；
  不得整树失败或静默丢弃。

### 4.5 私有持久投影：1.0.6 与 1.0.7

| 能力 | 私有 schema | 承载 | 状态 |
|---|---|---|---|
| **B-lite feature-only** | **1.0.6 additive** | `HistoryRowProjection`（Feature 行 aspect）+ `HistoryProjectionState`（Part Studio 分区 aspect）+ owning relationships；持久 `historyPosition`、revision/journalSeq/`rowsHash`、definition pin | default off；无回填；仅新写；feature-only |
| **1.92 sketch owner** | **1.0.7 additive** | `HistorySketchRowProjection`（Sketch 持有）+ `HistorySketchProjectionState`（DefinitionPartition 持有）；combinedRowsHash/rowCount/sketchRowCount/featurePositions/featureInputs | default off；无回填；仅显式 1.0.7 projection 文档 |

- **同事务**：投影写入与设计 params、journal append 在同一 `EditTxn`/事务内；
  失败/取消零写；禁止异步/最终一致投影。
- **不复制 params**：投影只写身份/顺序/状态/引用/definition pin；params
  仍是唯一设计事实。
- **定义 pin**：写入时从 feature definition/manifest 持久 `interfaceId` +
  `definitionVersion`；未知则 fail-closed；不得读时猜测或从 params 临时派生。
- **身份分配**：新 feature/cPlane 行在投影写入同一 `EditTxn` 内经 Naming
  分配 `FeatureInstanceId`；既有行零分配、不回填；sketch 使用已持久 v2
  `sketchId`，不新分配/不映射 stableId。
- **顺序**：`historyPosition` 仅在投影写入时一次性分配并持久化；读路径只读
  持久值，不读 `orderKey`、不重排、不合成位置；仅做陈旧性校验。
- **revision/journalSeq/rowsHash**：
  - `revision`：ordered-history revision，来自持久 canonical 历史；含
    undo/redo 也**单调追加新值**（D-BLITE-3），不回退。
  - `journalSeq`：CommandJournal 高水位；与 revision 不同域。
  - `rowsHash`：覆盖 `historyPosition` 顺序 canonical rows 的 `sha256:` 摘要；
    1.0.7 的 `combinedRowsHash` 覆盖 feature+sketch canonical rows。
  - 三者禁止互相代理/伪造；`journalSeq` 不得当 revision，
    `OutputRevision`/changeset index/row count 不得当历史 revision。
- **base**：`map-history-preview-base/1` 的
  `{revision, journalSeq, rowsHash}`；读 base 只是只读快照 pin，不是写权限/
  租约/命令 token；服务端必须按当前 head 重做三重比对，冷/stale base
  fail-closed。

### 4.6 mixed legacy、无回填与旧文档 fail-closed

- **mixed 文档**：canonical feature 行 + 显式 legacy v1 sketch 行
  （`legacyStableId`、`ports=[]`）+ 诊断；legacy 行不静默丢弃、不升格
  canonical；同一草图不得同时 canonical 与 legacy；legacy-only 文档返回
  `history/read-unavailable` + `canonical-history-base-unavailable`。
- **无回填**（D-TR-8）：B-lite/1.0.7 仅对新写生效；旧 1.0.5/1.0.6 文档
  保持 legacy-only 并 fail-closed；读时回填是隐藏写，禁止；回填/迁移另立
  HITL（当前无工具、无数据、未执行）。
- **旧文档不可读 canonical rows**：没有持久 canonical 投影就没有
  `rowsHash`/revision；不得用 `revision:0`/空 `rowsHash` 伪造 legacy base。
- **1.91/1.92 兼容**：1.91 旧数据/旧 V1 结果逐字兼容；1.91 严格 parser 对
  1.92 sketch 新字段稳定拒收；V2 只对 1.92+ 客户端返回；1.91 声明客户端
  不得收 V2（既有 `IncompatibleVersion` 135168，无新 wire code）。

---

## 5. 写管道

### 5.1 FeatureOp 参数化写路径

1. 客户端提交 FeatureOp / 组命令（v1 既有载荷；v2 字段按严格 parser）。
2. 服务端按认证上下文派生 actor；`groupId`/`idempotencyKey`/base 等由服务端
   受理/校验；客户端不得决定授权/组/归因。
3. `validate → plan`：preview 与 commit 共享同一服务端构建器；同一被受理
   输入返回同一 canonical `planDigest`（设计基线 DB-06；`FeatureOpPlanV1`
   仍是 evaluator 私有，shared 只冻结 digest wire 形状）。
4. `EditTxn`：设计 params 写入、投影维护、journal append 在同一事务边界；
   native `BriefcaseTxns` 是物理通道；一组操作恰一个用户可见 undo 项。
5. save/push：按现有 v1 流程；push/autosave 不得静默破坏用户可见 undo
   （X-15 仍开放）；迁移/rebuild 不进用户 undo。
6. 失败/取消/校验拒绝/冷 base/stale base：执行前拒绝、零写、typed 错误；
   不得返回“成功 + 旧几何”或静默 no-op。

**实现状态**：v1 FeatureOp 写路径仍是产品默认；`FeatureOpCommandV1`/
`FeatureOpGroupCommandV1` 信封模块仍为 internal/test-only，未产品化；
preview=commit 是已冻结设计，不因 B-lite/1.0.7 的实现而变成产品能力。

### 5.2 投影写入（B-lite/1.0.7）

- 私有 1.0.6/1.0.7 在 FeatureOp/设计 `EditTxn` 内经 CommandJournal
  post-append hook 维护投影：owner/definition/status/historyPosition/
  inputs/outputs/params pin；不复制 params；无异步投影。
- 投影成功 save 后追加 revision；native undo/redo 由标准
  `TxnManager.onBeforeUndoRedo/onAfterUndoRedo` 比较 row-aspect 指纹，
  仅实际变化时追加 revision 与 durable journalSeq；投影行仍随 undo/redo
  回退/恢复。
- 读面 revision 取 ledger、`rowsHash` 取当前 canonical rows、`journalSeq`
  取 max(committed, high-water)；Service-side JSON ledger 为 interim
  （X-34），正式 ledger schema/崩溃恢复窗口未完成。
- **已知限制**：feature 插入 undo/redo 的 revision 单调已在 StandaloneDb
  验证（revision/journalSeq 2→3→4，`rowsHash` A→B→A），但**未单独在真栈
  wire 上证明**；service undo 仍不支持 `insertFeature`；不得把 StandaloneDb
  序列写成 E3/E4 证据。

### 5.3 直接编辑路径

- 标准工具基类（`ElementSetTool`/`PrimitiveTool`/`CopyElementsTool`/
  `LocateSubEntityTool` 等）→ `EditTools.startCommand` →
  `basicManipulationIpc`/`solidModelingIpc` → `BriefcaseTxns`/saveChanges。
- 必须经过写租约、ACL、事务与审计边界；不得绕过工具生命周期自管状态；
  不得用自定义事件替代 `onCommitted`/`onModelGeometryChanged`。
- 直改与 FeatureOp 共享同一租约/权限/审计边界；直改不是第二套建模 API。

### 5.4 preview 与失败零写

- preview 零副作用：不写设计/几何/cache/ID/OpLog/journal/undo/push/协同
  事件；不 `ensureWarm`；不读 last-healthy 冒充 current；冷 base fail-closed。
- commit 携带 expected digest；stale/plan 变化在执行前拒绝、零写。
- idempotency：同 `idempotencyKey + payloadHash` 命中返回原 receipt，不按
  stale 拒绝、不重放执行；同 key 不同 payload 为
  `feature-op/idempotency-conflict`。
- receipt 两层：command receipt 与 plan/child receipt；不另立同名不同义
  receipt；多 op 组成员逐项可校验/归因。

### 5.5 当前写状态的诚实边界

- v1 仍是产品默认写路径；v2 feature/sketch 编辑正路径与 `paramsV2.hasV2`
  禁写等既有 fail-closed 不变。
- B-lite/1.0.7 投影与 typed rows 均 default off；不接产品树/FeatureTree/
  store；无用户可见入口。
- `SKETCH_V2_OUTPUT_UNDO_GROUP` 保持 off；方向是在
  `SKETCH_V2_OUTPUT_MODE=enforce` 产品启用批次同批默认 on，不独立翻 on。
- 多输出求值器未实现；现有产品 evaluator 仍是单输出/隐式 `main`；
  多输出只在 shared schema/参考执行器层面有形状与校验，不是产品能力。

---

## 6. 读管道

### 6.1 `getFeatureTree`（legacy，产品唯一树源）

- `getFeatureTree`/`FeatureTreeEntry` 是当前产品唯一树读；返回形状、字段、
  顺序语义逐字兼容，旧客户端不受影响。
- web 产品刷新链 `useFeatureSystem.refresh` 并行调用 `getFeatureTree` 与
  `getBodies`；`useFeatureTree` 按 `orderKey` 排序并映射 `FeatureNode`，
  依赖 `id`/`featureType`/`orderKey`/`status`/`suppressed`/`params`/`name`。
- `FeatureTreeEntry.featureInstanceId`/`refVersion`/`paramsVersion`/
  `paramsDigest`（v1.88 additive）与 v1.87 `stableId`/`visible`/`properties`
  继续作为 legacy 读投影；`FeatureTreeEntry.id` 从不是 canonical 身份。
- 不得把 `getFeatureTree` 替换为包装对象、新增必填字段，或把 new typed
  rows 塞进该通道。

### 6.2 `getHistoryTree`（1.92，additive/default off）

- 方法：`getHistoryTree(iModelKey, partStudioId?)`；1.92 返回
  `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192`；方法名/参数
  不变；`getFeatureTree` 不变。
- 三态：
  - **启用**：返回 V1/V2 读结果（仅在后端能力开启且有可计算 canonical
    base 时）。
  - **default-off**：稳定不可用码 `history/read-disabled`；不返回空树/假
    canonical。
  - **不可用**：`history/read-unavailable` +
    `canonical-history-base-unavailable`（无持久 canonical base/旧文档）；
    方法未注册/握手失败时客户端显式提示并只读回退 `getFeatureTree`。
- V1/V2 条件：flag off → V1（旧语义）；flag on 且无 canonical v2 sketch →
  V1；flag on 且 1.0.7 投影完整 → `history-tree-read/2` +
  `map-history-sketch-owner/1`；1.91 声明客户端不得收 V2。
- web `useHistoryTreeRead`：构建期
  `VITE_HISTORY_TREE_READ_MODE=off|shadow|enforce`（缺省/非法 off）；
  off 零 RPC/零渲染；shadow/enforce 且显式 `enabled:true` 才按需调用；
  不挂 `useFeatureSystem.refresh`，不订阅 `onCommitted`/`onAfterUndoRedo`，
  不写 `store.tree`，不改 `FeatureTree`；隐藏诊断面板
  （`?historyTreeDiagnostics=1`）仅消费只读状态/摘要；不形成第二棵树。
- 读路径零写/零 rebuild/零 ID 分配/零 cache 持久写/零 journal/undo/push/
  ACL 变更；不 `ensureWarm`。

### 6.3 R2 精确版本门（应用层读侧投影）

- **问题**：iTwin 握手 `isVersionCompatible(backend, frontend)` 只保证
  同 major、backend minor ≥ frontend minor；1.91/1.92 backend 可服务
  1.90/1.91 web，但握手**不阻止**向旧客户端下发其声明版本之后新增的
  additive 字段/新 DTO variant。
- **方案 A（已实现，default off/可观测）**：私有 backend 在既有 RPC 响应
  边界按客户端声明版本 `request.operation.interfaceVersion` 投影：
  `RPC_VERSION_GATE_MODE=off|shadow|enforce`（缺省 off；非法值构造期
  fail-closed）。
  - `off`：不解析/不遍历/不新增日志，响应字节级不变。
  - `shadow`：计算投影计划并输出脱敏、限速观测（method/version/action/
    field paths），响应不变。
  - `enforce`：省略客户端版本之后引入的 optional additive 字段；旧字段
    名称/值/键序逐字保留；required 字段或 post-version variant 无法无损
    投影时 typed fail-closed；缺失/非法/跨 major/高于服务端版本拒绝。
- **边界**：不新增 RPC 方法/签名/header/稳定错误码；wire 仅用既有
  `IModelError`/`IncompatibleVersion`（135168）；不改 1.91/1.92 DTO；
  不做入站 strip（CC-1：不得 strip 后静默写 v1）；不替代配对发布，也不能
  被配对发布替代。
- **实现状态**：注册表按 `(method, fieldPath, minClientVersion)`；首切片
  覆盖 `getFeatureTree`（1.70/1.87/1.88 additive 字段）与
  `getHistoryTree`（1.91 required DTO 面）；隔离真栈 enforce 有类别级
  PASS（1.90 客户端旧方法与 1.91 结果一致；1.86 无后续字段；1.90 调
  1.91 `getHistoryTree` 被 135168 拒绝；零写/ACL 不变）；shadow 真栈
  待补；无真实 >1.92 DTO variant；产品未启用，旧客户端未受生产保护。

### 6.4 握手矩阵

| backend \ web/client | 1.90 | 1.91 | 1.92 |
|---|---|---|---|
| **1.90** | 正常；无新方法 | 握手不兼容；显式升级/回退，不得静默空树 | 握手不兼容；显式失败 |
| **1.91** | 握手兼容；旧方法逐字；R2 可保护但 default off | 正常；`getHistoryTree` V1 default off | 握手不兼容；新面显式失败 |
| **1.92** | 握手兼容；旧方法逐字；R2 可保护但 default off | 握手兼容；旧方法/旧数据；**不向 1.91 客户端下发 V2**（135168） | 正常；V1/V2 条件返回；default off |

- `interfaceVersion` 当前工作树 **1.92.0**；1.91.0 为已签未发布列车；
  包 semver `1.0.0` 与接口版本**不对齐**（Owner 决策，未建立对齐列车）。
- 1.92 web 必须配 1.92 backend；未重建/重启 live 栈前不得用新 web 对旧
  1.91 backend；1.92 backend 可服务 1.91 web 的旧方法。
- R2 精确门未启用前，握手兼容不等于“旧客户端不会收到新字段”；不得宣称
  精确保护。

---

## 7. 身份、顺序与版本

### 7.1 身份

| 身份 | 分配/持久 | 读取 | 禁止 |
|---|---|---|---|
| **`stableId`** | v1.87+ 显式 `玄镜CAD.Feature.stableId`；旧 1.0.2 只读回退 BIS FederationGuid | legacy 读投影/回退 | 不当作 `FeatureInstanceId`；不用于 canonical owner |
| **`featureInstanceId`** | v2 身份投影；B-lite 新 feature/cPlane 行经 Naming 分配并持久；既有行零分配/不回填 | canonical owner/ports | 不得由 `stableId`/`id`/`ECInstanceId` 合成；读时零分配 |
| **`sketchId`（`SketchId`）** | v2 草图已持久 `lbid_`；1.92 canonical sketch owner | sketch 行/端口/RegionRef | 不新分配/不映射 stableId；与 `FeatureInstanceId` 在 wire 上靠字段判别，不靠字符串 |
| **`RegionId` / `RegionRefV2`** | `(scope, sketchId, regionId)` ID-first；signature 是 ID 命中后的 matcher | 特征 `regionRefs`/`sectionRefs`/`profileRegionRefs` 等 | 禁止 area/index/centroid/nearest/ordinal/bbox/loop 顺序作候选或身份；禁止静默 retarget/吸收/丢弃；禁止自动 re-pin |
| **`TopologyRef`** | native 持久拓扑 id（body/face/edge/vertex）；写入时分配 | 直改/特征 v2 拓扑引用 | 缺省 `Unique`，多命中 fail-closed；`allowMultiple` 显式 Any；不得用 legacy 数字 id 静默回退 |
| **`rowId`** | 文档作用域不透明行身份；投影/读面 | 树/端口/legacy 投影 | 不得由 `historyPosition`/`treeIndex`/`FeatureTreeEntry.id`/`ECInstanceId` 派生 |
| **`OutputRef`** | canonical 运行时输出引用：`{scope, featureId, portId, outputRevision, kind, bodySetId?, instancePath?}` | 下游消费/读投影 | 身份不含 revision；`featureId` 不回退 `id`/`stableId`/`bodyKey`/ECInstanceId；`portId` 不由位置派生 |
| **`variableId`（Proposed）** | 未实现；建议稳定品牌、Naming 分配、仅新写 | 未来 variable canonical 行 | 现有 `VariableDto.id`（客户端 `vN`）/数组下标/名称不是 canonical 身份；不入本文权威 |

规则：**身份在写入时分配并持久化，读时零合成**。缺身份/歧义/lineage 不唯一
一律 fail-closed；不得把 last-healthy/最后成功 output 当 current output。

### 7.2 顺序

- **`historyPosition`**：唯一正整数执行序，文档/工作区作用域唯一；插入/
  删除/reorder 在同一 `EditTxn` 内重编号；canonical 校验拒绝重复
  （`history/duplicate-position`）。
- **`treeIndex`**：显示序，可重复，不决定执行；UI 分组/排序不得派生第二
  执行序。
- **legacy `orderKey`**：只用于 legacy 读投影；仅当有限且互不相同（唯一
  全序）时映射到 `historyPosition`；重复/缺失/非法/NaN/无穷 →
  `legacy-unresolved`；不做读时归一化、不写回、不猜 tie-break。
- **依赖序**：由 DAG 计算 dirty/失效，由 evaluator 按 `historyPosition`
  消费；不持久化为第二顺序。

### 7.3 revision/摘要分域

| 域 | 含义 | 禁止 |
|---|---|---|
| **history `revision`** | ordered-history revision，来自持久 canonical 历史；undo/redo 单调追加 | 不用 `journalSeq`/`OutputRevision`/changeset index/row count 代理；不伪造 `revision:0` |
| **`journalSeq`** | CommandJournal 高水位；X-34 interim ledger | 不当 history revision；不复制 journal 事件 |
| **`rowsHash`** | canonical rows（按 `historyPosition`）的 `sha256:` 摘要；1.0.7 `combinedRowsHash` 覆盖 feature+sketch | 不在 legacy-only 上伪造空 hash；不重算/手改 |
| **`rowStateRevision`** | 行级并发 revision（持久化元数据） | 不与 history revision/`SketchRevision`/`OutputRevision` 混用 |
| **`OutputRevision`** | 每逻辑输出正整数，按策略非递减 | 不当身份/stale-base pin/history revision；X-33 interim 仅覆盖隐式 `main`，迁移窗口未开 |
| **`SketchOutputRevision`** | 1.92 sketch 输出独立品牌 | 不复用 feature `OutputRevision` |
| **`paramsVersion`/`paramsDigest`** | 参数代次/摘要 | 不当历史 revision/输出 revision |
| **`designHash`/`sketchRevision`** | 设计头 pin；RegionRef 解析等值 pin | 不当身份；不静默放宽为可选/下界 |
| **changeset index/id** | Hub changeset 身份 | 不当 history revision/journalSeq |

### 7.4 版本、冻结与治理

| 对象 | 当前状态 | 说明 |
|---|---|---|
| `LubanFeatureRpcInterface` | **1.92.0（工作树）** | 1.91.0 已签未发布；1.92.0 为 additive sketch owner/ports/input 列车；未发布/未启用 |
| `@luban-cad/shared` package semver | **1.0.0** | 与 interfaceVersion 不对齐；对齐机制未建立（Owner 决策） |
| 私有 iModel schema | **1.0.6 / 1.0.7 additive** | B-lite / sketch projection；default off；无回填/迁移 |
| Feature manifest anchor | **1.92.0** | manifest/ledger 已机械更新；`paramVersion` 仍 0（shadow） |
| freeze/bundle | **1.92.0 机械更新** | `contract-freeze.json`、`modeling-contract-freeze.json`、`contract-bundle.json`；bundle `source.dirty=true`，release 拒绝；不是发布证据 |
| G2 | **未冻结** | CCB/ARB 签署 ≠ G2 契约冻结；本文不改变 |
| release | **无** | 无 release manifest/digest/provenance；未配对发布 |

**CCB 与例外（仅登记事实，不代签）**：

| CCB | 范围 | 状态 | 例外 |
|---|---|---|---|
| CCB-20261211-001 | 1.91.0 additive 只读 `getHistoryTree` + 最小读面导出 + default-off backend/web | Approved 2026-12-11；未发布/未启用/未 Shipped | X-35 |
| CCB-20261211-002 | 私有 iModel schema 1.0.6 additive feature projection + revision 语义 | Approved 2026-12-11；default off；无回填；未发布/未启用 | X-36 |
| CCB-20261211-003 | 1.92.0 additive sketch owner/ports/input + 私有 1.0.7 sketch projection | Approved 2026-12-11；default off；未发布/未启用/未迁移 | X-37 |
| CCB-20261211-004 | R2 精确版本门（私有 backend 读侧版本投影） | Approved 2026-12-11；default off/可观测；未发布/未启用；shadow 真栈待补 | X-38 |

- X-35..38 是**单人项目治理例外**，仅覆盖各自条目；一旦存在独立评审者
  立即失效；不得作为多人项目自批先例；不豁免安全/许可/数据迁移红线。
- 任何 CCB 批准只表示“可以按 default-off 范围实现/登记”，不等于已实现、
  已发布、已 Shipped、已产品启用、G2 冻结或能力 full。

---

## 8. 启用与发布边界

### 8.1 default off 清单（架构相关）

| 面 | 默认 | 说明 |
|---|---|---|
| 历史树读（backend） | `HISTORY_TREE_READ_MODE=off` | 关闭返回 `history/read-disabled`；不返回空树/假 rows/base |
| 历史树读（web） | `VITE_HISTORY_TREE_READ_MODE=off` | off 零 RPC/零渲染；shadow/enforce 仅隐藏诊断；不接产品树 |
| feature 投影写 | `HISTORY_PROJECTION_MODE=off` | 1.0.6 目标需显式 `HISTORY_PROJECTION_V106_ENABLED`；失败零写 |
| sketch 投影读 | `HISTORY_SKETCH_OWNER_READ_MODE=off` | on 还需 `HISTORY_PROJECTION_MODE=on` 与显式 1.0.7 目标 |
| R2 版本门 | `RPC_VERSION_GATE_MODE=off` | shadow 只观测；enforce 才投影；非法值 fail-closed |
| sketch v2 产品能力 | 各 `SKETCH_V2_*`/`VITE_SKETCH_V2_*` 默认 off | 例如 feature consume/output RPC/migration/delete/dimension expression/relations/one-undo 均未产品启用 |
| one-undo | `SKETCH_V2_OUTPUT_UNDO_GROUP=off` | 方向为 output enforce 产品批次同批默认 on，不独立翻 on |
| typed rows/1.92/R2 产品面 | off | 无产品树/FeatureTree/store 接入、无用户可见入口、无第二棵树 |

### 8.2 产品默认与启用边界

- **v1 仍是产品默认写路径**；v1 `getFeatureTree`/`getVariables`/
  `updateVariables`/FeatureOp/现有预览/undo 语义不变。
- 本文描述的所有 1.91/1.92/1.0.6/1.0.7/R2 能力都是 **default-off/
  test-only 或私有 canary**；未产品启用、未发布、未配对、未 Shipped。
- 产品启用（翻转读/写 flag、接产品树/UI）与发布（shared → backend → web
  同批 + manifest/digest/provenance）是两个独立决策；均须独立 HITL/CCB/
  Gate/Release Owner 条件，本文不授权。
- 不得用“CCB 已签”“证据已 PASS”“default-off 已实现”推导“产品可用/
  已发布/Gate 变化”。

### 8.3 Gate/Stage/Release 快照

| 项 | 状态 |
|---|---|
| G0 | **NO-GO** |
| G1 | **formal 0/15** |
| G2 | **未冻结** |
| G3 | **未开始** |
| Stage 1 | **未启动** |
| Release | **无 release** |
| W0 | **reviewed=5、accepted=0** |
| 能力账本 | **full=0** |
| 产品默认 | **v1 仍是产品默认写路径** |

### 8.4 回填/迁移 HITL 边界

- **未执行**任何回填/迁移；**无迁移工具**、**无回填数据**、无 dry-run/
  manifest/批次；旧 1.0.5/1.0.6 文档保持 fail-closed。
- 回填/迁移另立 ADR/CCB/HITL，前置包括：正式 schema ADR/CCB、备份/恢复
  演练、staging 同目录/原子替换（X-32 前例）、dry-run 报告、幂等、校验和/
  manifest、失败零写、回滚、旧 fixture、审计/操作者确认。
- 不可逆操作必须预览→确认→提交 + 审计；禁止读时回填、禁止改写历史行/
  changeset/params；回填是独立于产品启用的动作，回填完成不等于启用。
- X-30（pre-M3 1.0.4 recreate-only）不变；X-32（CLI/staged 前例）不被
  自动扩展到 1.0.6/1.0.7；任何身份分配策略变更须另行设计/审计。

### 8.5 发布 readiness 缺口（已知阻塞）

1. feature 插入 undo/redo 的 revision 单调：StandaloneDb 已验证
   （2→3→4，`rowsHash` A→B→A），**真栈 wire 未单独证明**；interim ledger/
   崩溃恢复窗口未完成；service undo 不支持 `insertFeature`。
2. R2 shadow 真栈未单独证明；无真实 >1.92 DTO variant；旧客户端生产保护
   未启用。
3. 1.92 V2 真栈仅合成单 sketch/region/feature；`endVertexRefV2` 未映射；
   多 sketch/多输出未验证；旧文档 fail-closed。
4. 1.90/1.91/1.92 配对未发布；1.91 web + 1.90 backend 握手失败未在真栈
   证明；完整 1.90 web 应用未验证。
5. bundle `source.dirty=true`，release 模式拒绝；无 release manifest/
   registry digest/SBOM/签名/attestation/provenance。
6. 会话隔离/ACL/不可变账本/checkpoint/DR 未证明；W0 5/0、full=0；
   不得承诺多用户/工业发布/灾备。
7. 回填/迁移未立项、无工具/数据；旧文档长期不可 canonical 是已接受的
   代价（D-TR-8）。

---

## 9. 旧代码处置原则

> 本节只给原则与分类，不授权任何删除；实际删除须独立审计、证据与 HITL。
> 详细清理清单见 `docs/architecture/OLD-CODE-CLEANUP-PLAN-2026-12-11.md`
>（Proposed，2026-12-11；基于只读盘点，非执行/非批准；本文不预判其结论）。

### 9.1 总原则

1. **证据优先**：删除前必须有调用图/引用检索/测试/旧 fixture/证据门；
   没有证据不得删除。
2. **不删产品路径**：v1 产品默认路径（`getFeatureTree`、v1 FeatureOp 写/
   读、legacy sketch 路径、旧客户端方法）在无产品 cutover 决策、迁移/
   回滚/旧 fixture 证据前，**一律不得删除**。
3. **不删兼容/身份回退**：`stableId` 回退、`FeatureTreeEntry` legacy 投影、
   `LegacyHistoryRowV1`、`SCHEMA_PRE_M3_104_UNSUPPORTED`、旧错误码等是
   旧数据/旧客户端兼容面，不是死代码。
4. **不删历史记录**：ADR/AIRR/CCB/证据/审计/旧 fixture 不因代码清理而删除；
   旧设计文档标记归档/历史，不删除（§10）。
5. **不夹带**：清理 PR 不夹带功能/契约/版本/默认变化；不手改 hash；删除
   必须与 freeze/bundle/矩阵一致。
6. **HITL**：批量/不可逆删除须预览→确认→提交 + 审计；public/private
   evidence 不得混写。

### 9.2 分类

| 类别 | 判定 | 典型对象 | 处置 |
|---|---|---|---|
| **A 安全删除** | 死代码/重复实现；零引用、零测试依赖、零数据/fixture/契约依赖；有检索/CI 证据 | 已退役的重复工具/未注册 helper；无入口的 dead module | 独立删除 PR；先证据后删除；不触碰产品路径 |
| **B cutover 后删除** | 仅在新路径产品 cutover 且旧数据/旧客户端迁移/回滚证据完成后才可删 | legacy `getFeatureFormModel`（C5 全类型迁移后）；v1 草图写/读（仅在产品决定且迁移/回滚后）；`FeatureTreeEntry`（仅在产品树 cutover 且旧客户端退场后） | 先完成 cutover/迁移/HITL/证据；删除须独立 ADR/CCB；当前均不满足 |
| **C 必须保留** | 旧数据兼容、旧客户端兼容、fixture、冻结工具、错误码、身份回退 | `getFeatureTree`、v1 FeatureOp、legacy sketch 读写、`stableId` 回退、`LegacyHistoryRowV1`、`SCHEMA_PRE_M3_104_UNSUPPORTED`、`history/read-*` 三码、freeze/checker 脚本、旧库 fixture | 保留；不得以“清理”为名删除；变更另立版本/迁移/CCB |
| **D 归档** | 旧设计/计划/状态/脚本，不再作为当前权威但仍需审计追溯 | AF-1 WP 提案、旧 Phase/V2 计划、旧状态快照、重复设计稿 | 标记历史/归档；保留原文与链接；不删除、不改写结论 |

### 9.3 明确不得无证据删除的 v1 产品路径

- `LubanFeatureRpcInterface.getFeatureTree` 及其 `FeatureTreeEntry` 形状。
- v1 FeatureOp 写路径、`getVariables`/`updateVariables`、既有 preview/undo。
- legacy 草图 `getSketch`/`updateSketch`/`insertSketch`/`deleteSketch` 等
  旧客户端路径。
- `stableId` 回退、`FeatureTreeEntry.id` legacy 读投影、`LegacyHistoryRowV1`。
- `SCHEMA_PRE_M3_104_UNSUPPORTED` recreate-only 行为（X-30 决定）。
- `history/read-disabled`、`history/read-unavailable`、
  `canonical-history-base-unavailable` 三码（CCB-001 冻结方向）。
- 冻结/校验脚本与旧库 fixture（CI 门与回滚依赖）。
- 任何仍被 `link:` 构建、发布产物或私有 backend 消费的 shared 导出。

---

## 10. 文档权威关系（Superseded / 补充）

> 不实际删除任何文档；下表只标注“以谁为准”和处理建议。未列出的旧文档
> 默认按“历史记录”处理，不因本文获得新批准。

### 10.1 Canonical（继续权威）

| 文档 | 关系 |
|---|---|
| 根 `CLAUDE.md`、`docs/DEVELOPMENT-RULES.md` | 规则/架构入口权威；本文不修改 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`modeling-contract-freeze.json`、`contract-freeze.json`、`rpc-validator-freeze.json`、`v1-freeze.json`、`docs/contracts/contract-bundle.json` | 契约冻结/版本登记权威；本文只引用当前值 |
| `docs/architecture/CONTRACT-CHANGE-BOARD.md`（CCB-001..004） | 契约变更受理/签署权威；本文不代签 |
| `docs/architecture/EXCEPTIONS.md`（X-15/X-30/X-32/X-33/X-34/X-35..38 等） | 例外/债务权威；本文不关闭例外 |
| `AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md` | 特征参数化设计基线（DB-01..08）；本文在其上汇总当前 as-built/default-off 状态；冲突以本文为准 |
| `AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`、`AF-2-W4-OWNER-DECISION-2026-12-11.md`、`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`、`AF-2-SKETCH-OWNER-1.92-EXPORT/GAP-OWNER-DECISION-2026-12-11.md` | Owner 决定/授权范围权威；本文只汇总状态 |
| `CCB-20261211-001-DECISION-RECORD-2026-12-11.md` | 1.91 决定记录；本文引用 |
| `AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`、`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`、`AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md` | 各切片 AIRR/设计依据；其已实现部分由证据/CCB 收口；未实现部分不因本文变为已批准 |
| `AIRR-AF-2-VARIABLE-MULTI-OUTPUT-2026-12-11.md` | 仅 Proposed；本文不登记 CCB、不实现、不启用；列为未来提案 |
| `AF-2-BACKFILL-AND-RELEASE-READINESS-2026-12-11.md` | readiness 输入；回填/迁移/启用/发布均未执行；其部分“未实现”表述被后续证据更新 |

### 10.2 Superseded / 部分过期（保留为历史）

| 文档 | 关系与处理建议 |
|---|---|
| `AF-1-WP01..WP08-*-PROPOSAL-2026-12-11.md`（8 份） | 作为 AF-1 R1 的提案来源保留；**设计权威已由 AF-1 R1 收口**；不再单独作为实现依据 |
| `AF-1-CONTRACT-FREEZE-PREP`、`AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET`、`AF-1-CONSISTENCY-AUDIT-*`、`AF-1-VERIFICATION-AUDIT-*` | 过程/审计历史；不作为当前状态权威；保留 |
| `AF-0-ARCHITECTURE-DECISION-DRAFTS`、`AF-0.1..0.4-OWNER-DECISION-RECORD`、`FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET` | Owner 方向/草案历史；保留；方向已被 AF-1 R1/后续决定消费 |
| `AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md` | W0/W1 开工授权；其波次状态已被实现证据/CCB 更新；保留为 AIRR 历史 |
| `AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md` | 接线计划；W0–W4 状态已被实现取代；**IT-1/IT-2/IT-3 方向仍有效**（v2 sketch 由 1.92 覆盖；v1 sketch/variable 仍 legacy；order/base 仍 fail-closed）；保留 |
| `AF-2-W1-OWNER-DECISION-2026-12-11.md` | 已被 CCB-001/W4 记录在流程上更新；保留为历史决定 |
| `AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md` | W1–W4 证据；后续 B-lite/1.92/R2 证据更新其“后续状态”；保留 |
| `AF-2-SKETCH-OWNER-1.92-EXPORT-EVIDENCE-2026-12-11.md` | 导出证据；其 §5 “backend 映射进行中”已被后续 backend evidence/CCB 更新；以本文/后续证据为准；保留 |
| `AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md` | C 测量证据；B-lite 已后续实现；保留为测量历史 |
| `P1-STATUS-2026-11-25.md`、`PHASE-1-REMAINING-BACKLOG-2026-12-10.md`、`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`、`V2-PROGRESS-CHECKPOINT-2026-12-09.md`、`V2-ONLY-EXECUTION-PLAN-2026-12-08.md`、`TEAM-EXECUTION-PLAN/TEAM-BOARD-2026-11-25.md` | 历史状态/计划；不作为当前架构权威；保留/归档 |
| `SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`、`OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`、`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md` | cutover/方向历史；仍为 v1/v2 迁移与“新功能只按 v2”的输入；保留 |
| `ADR-MAP-08/09/16-*-DRAFT`、`ADR-G2-05` 等 Draft ADR | 仍为 Draft/Pending；本文不批准、不冻结；只在其被 AF-1 R1/CCB 引用处作为设计输入 |
| `C4-MIGRATION-*`、`V2-SKETCH-*` 等 V2 证据/计划 | 证据/计划历史；不改变本文 default-off 结论；保留 |

**处理建议**：不删除、不改写签字/证据；对“当前状态”过期的文档在索引中
标注“历史/已被本文取代的当前状态表述”；需要重组时只做归档/链接，不动
结论文本。

---

## 11. 不宣称 / Gate 快照

- 不宣称本文是 AIRR/ADR/CCB/ARB 批准、接口冻结、release manifest、
  证据验收、实现完成或产品启用。
- 不宣称 1.91/1.92/1.0.6/1.0.7/R2 已发布、已配对、已 Shipped、已产品
  启用或已受生产保护。
- 不宣称 typed canonical rows/`deferredRows`/`legacyRows`/可计算 base
  已产品可用；不宣称产品树/第二棵树/用户入口。
- 不宣称 feature 插入 undo/redo 的 revision 单调已在真栈 wire 证明；
  不宣称 shadow R2 真栈已证明；不宣称 1.90 完整 web 应用已验证。
- 不宣称 variable canonical 行/多输出/`variableId`/per-port evaluator 已
  实现或已批准；不宣称 `FeaturePort`/`OutputRevision` 已冻结；X-33 未迁移。
- 不宣称回填/迁移已执行、已有工具/数据；旧文档仍 fail-closed。
- 不宣称 G0/G1/G2/Stage 1/发布门通过；不宣称 W0 accepted、能力 full、
  会话隔离/ACL/账本/DR/多用户/工业发布可用。
- 不宣称任何测试计数、真栈结果、性能数据或发布产物；本文未运行测试/
  构建/真栈/发布命令。
- **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
  产品默认写路径。**

---

## 12. 依据（仓库相对路径）

### 12.1 设计基线 / Owner 决定 / CCB

- `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`
- `docs/architecture/AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md`
- `docs/architecture/AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md`
- `docs/architecture/AF-2-W1-OWNER-DECISION-2026-12-11.md`
- `docs/architecture/AF-2-W4-OWNER-DECISION-2026-12-11.md`
- `docs/architecture/AF-2-BLITE-OWNER-DECISION-2026-12-11.md`
- `docs/architecture/AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md`
- `docs/architecture/AF-2-SKETCH-OWNER-1.92-GAP-OWNER-DECISION-2026-12-11.md`
- `docs/architecture/AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`
- `docs/architecture/AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`
- `docs/architecture/AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`
- `docs/architecture/AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`
- `docs/architecture/AIRR-AF-2-VARIABLE-MULTI-OUTPUT-2026-12-11.md`
- `docs/architecture/AF-2-BACKFILL-AND-RELEASE-READINESS-2026-12-11.md`
- `docs/architecture/CONTRACT-CHANGE-BOARD.md`（CCB-20261211-001..004）
- `docs/architecture/CCB-20261211-001-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`（X-15/X-30/X-32/X-33/X-34/X-35..38）
- `docs/DEVELOPMENT-RULES.md`、根 `CLAUDE.md`

### 12.2 证据（只引用类别级结论，不重算）

- `docs/architecture/AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`
- `docs/architecture/AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`
- `docs/architecture/AF-2-SKETCH-OWNER-1.92-EXPORT-EVIDENCE-2026-12-11.md`
- `docs/architecture/AF-2-SKETCH-OWNER-1.92-BACKEND-EVIDENCE-2026-12-11.md`
- `docs/architecture/AF-2-R2-VERSION-GATE-EVIDENCE-2026-12-11.md`
- `docs/architecture/AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md`

### 12.3 只读代码锚点（不是证据/冻结清单）

- `luban-cad/packages/shared/src/modeling/history-contract.ts`
- `luban-cad/packages/shared/src/modeling/history-schema.ts`
- `luban-cad/packages/shared/src/modeling/history-ports.ts`
- `luban-cad/packages/shared/src/modeling/history-preview.ts`
- `luban-cad/packages/shared/src/modeling/history-tree-read.ts`
- `luban-cad/packages/shared/src/modeling/history-sketch-owner-v192.ts`
- `luban-cad/packages/shared/src/modeling/output-revision.ts`
- `luban-cad/packages/shared/src/modeling/identity.ts`
- `luban-cad/packages/shared/src/modeling/identity-v2.ts`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
- `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`
- `luban-cad/packages/shared/src/modeling/history-storage-mapping.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useHistoryTreeRead.ts`

> 上述代码只作事实核对锚点，不是本文证据、冻结清单或实现声明；任何导出/
> 版本/行为变更必须按 CCB/ARB 正式记录与 freeze/bundle 流程执行。

---

*as-built/default-off 状态快照（2026-12-11；2026-12-12 标注）；Owner
2026-12-11 指令收口。本文为当前实现/默认状态的快照；目标技术架构/建模闭环
以 `TECHNICAL-ARCHITECTURE-2026-12-12.md` 为准。与旧文档冲突时，当前状态
以本文为准；目标设计以新文档为准；已签署的 CCB/ARB/Owner/AIRR 决定记录在
其签署范围内仍有效。本文不是 Gate/release/产品启用，不是接口冻结或证据；
所有新能力 default off，v1 仍是产品默认。
未修改任何其他文档/代码/测试/配置/冻结记录；未 commit/push/publish；
Gate 不变。*

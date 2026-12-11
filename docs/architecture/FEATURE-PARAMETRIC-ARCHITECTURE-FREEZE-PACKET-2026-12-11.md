# 特征参数化建模架构冻结包（Feature Parametric Modeling Architecture Freeze Packet）

> **状态：Proposed / Pending。本文件不是 Owner/ARB/CCB 批准、不是签字、不是
> AIRR/ADR 裁决、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件只做一件事：把“基于特征的参数化建模”在**架构层**必须冻结的契约、
> 必须裁决的问题、推荐选项及其跨契约影响，整理成一份可评审的清单。
> 本文件**不实现任何建模功能**，不修改 shared/RPC/schema/backend/web，不改变
> 任何默认 flag。
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> 日期：2026-12-11
> Owner：chenjinxian（待评审；本文件未记录任何同意）
> 决策主体：Owner / ARB / CCB（逐项见正文；部分项依赖 Legal/Security）
> 公共仓边界：只使用公开、脱敏事实；不包含私有源码、私有绝对路径、密钥、
> native 构建证据或客户数据。

---

## 0. 使用方式与结论摘要

### 0.1 本文件回答什么

本文件回答的问题是：

> **在开始逐个实现建模功能之前，基于特征的参数化建模的总体技术架构是否已经
> 定型、是否最优、还缺哪些必须裁决的契约？**

它**不**回答：

- 已经实现了多少个特征/草图工具；
- 某个具体特征族的字段/变体是否齐全；
- 某个 UI 是否 1:1；
- 任何能力是否已 product-ready、已 accepted 或可发布。

### 0.2 结论摘要（评审建议，不是决定）

1. **主干架构方向正确，不需要推翻**：iTwin/BIS 单一底座、`params` 单一事实源、
   `LubanFeatureRpcInterface` FeatureOp 单一写管道、history-ordered 单一执行
   权威、EDE 仅存储/通知、DAG 仅校验/失效、显式 ports/inputs/outputs、稳定
   身份、preview=commit、一次用户动作一次 undo，这些方向与 Onshape/成熟
   CAD 的长期实践一致。
2. **主干已定不等于架构已冻结**：当前只有主干方向和部分 internal schema；
   关键执行层契约仍是 Draft/未决，产品树仍是旧的扁平 `FeatureTreeEntry`，
   多输出/ports、preview/undo、身份修复、manifest-driven 表单都还没有形成
   可执行的统一契约。
3. **不能先铺特征广度**：如果先按特征族逐个实现，会在历史编辑、ports、
   拓扑身份、表单、undo 上反复返工。正确顺序是：
   **冻结架构契约 → 一个架构一致性垂直切片 → 再逐个特征族实现。**
4. **本包建议冻结 8 个架构域（FZ-01..FZ-08）**；其中 FZ-01..FZ-07 是“开始
   新特征实现”前的最小冻结集，FZ-08 是“产品启用/多用户/版本化”前必须
   冻结的边界。每项都给出了现状、必须裁决的问题、推荐选项、跨契约影响与
   退出条件。
5. **本包不替代既有决策队列**：所有状态以
   `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01..DQ-33）与
   437 行级 backlog 为准；本包只是把“特征参数化建模”相关的架构项集中成
   一个可评审视图。

### 0.3 评审规则

1. 本包的“推荐”在未签项中是**未批准建议**，不是默认裁决。
2. 只有对应主体在**独立决定记录**中写下同意/拒绝/条件批准/暂缓并签字，
   才形成有效裁决；不得在本包上补签冒充批准。
3. 即使某项获批，也不等于实现完成、接口冻结、证据 accepted、产品启用或
   Gate 通过。
4. 任何实现仍需 AIRR（及必要时 ADR）、版本 bump、双端同发布、旧 fixture、
   真栈证据与回滚方案。
5. 任何 P0 例外仍按 `docs/DEVELOPMENT-RULES.md` §5 登记期限与退出计划。

---

## 1. “架构做好”在本包中的定义

架构是否做好，不看功能数量，而看下面六个问题是否都有**唯一、可执行、
可证据化**的答案：

| # | 架构问题 | 做好的判据 |
|---|---|---|
| A1 | 谁是模型/历史/几何/undo 的执行权威？ | 每个关注点只有一个权威；不存在第二套执行器、树、ports、undo 或表单事实源 |
| A2 | 特征历史是什么形状，能否编辑？ | `HistoryRow` 是唯一树事实；`historyPosition` 是语义执行序；支持 insert/delete/reorder/rollback/suppress/fault；显示顺序不改变执行 |
| A3 | 特征之间如何连接？ | 输入/输出/port/revision 显式；单生产者；旧单输出有 legacy `main`；多输出不靠数组下标/隐式缓存 |
| A4 | 拓扑身份如何保持，坏了如何修复？ | ID-first、四态 fail-closed；`signature` 只做 matcher；显式修复优先；禁止静默 retarget/area/index/nearest 回退 |
| A5 | 特征如何定义、校验、生成表单和命令？ | registry→manifest→definition→UI descriptor 单一来源；参数 schema/默认/条件/单位/结构键可校验；UI 不手写第二套字段 |
| A6 | 一次用户动作如何预览、提交、撤销、重建、版本化？ | 同一 validate→plan；preview 零写；stale 拒绝；一组一 undo；fault 持久；checkpoint/version 与 BIS 边界明确；读路径不触发 rebuild/写 |

**结论**：截至本包日期，A1/A3/A6 的**方向**已定，A2/A4/A5 的**产品契约**
尚未冻结，A1/A3/A6 的**执行层**也尚未接通。因此本包判定：

> **架构方向：基本最优；架构完成度：未冻结、未完成。**
> 现在缺的不是更多特征，而是把下面 8 个架构域从“方向/internal schema”
> 提升为“批准的可执行契约”，并用一个垂直切片验证。

---

## 2. 已定方向（不在本包重开）

以下方向已由既有 Owner 记录/ADR 确定；本包不建议重新辩论，只把它们作为
冻结包的基线。**“方向已定”不等于“实现完成/接口冻结/产品启用”。**

| 基线 | 内容 | 记录/依据 | 本包如何使用 |
|---|---|---|---|
| **D-02 A** | EDE 只做可选存储/通知适配器，不做 feature/op 执行器，不决定 dirty/undo | `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` | FZ-01/FZ-06/FZ-08 的上位约束 |
| **D-03 A** | history-ordered 执行是唯一执行顺序；DAG 只做依赖合法性/cycle/dirty/失效 | 同上；ADR-MAP-08 | FZ-01/FZ-02 的上位约束 |
| **D-04 A** | 持久引用 ID-first、四态 fail-closed；仅显式 QuerySpec/用户重选；禁止自动几何回退 | 同上；ADR-MAP-03/06 | FZ-04/FZ-07 的上位约束 |
| **D-05 A** | `historyPosition` 是语义执行序；`orderKey` 只做显示/兼容 | 同上；ADR-MAP-08 | FZ-02 的上位约束 |
| **D-08 B** | 独立 canonical `OutputRef`/`FeatureInstancePath`/`RowId` 类型 + 显式包装；禁止同一语义双持久化 | 同上 | FZ-03/FZ-04 的身份基线 |
| **D-10 A** | BIS 是文档/版本/ACL 基座；设计历史在应用层 ordered history/op journal | 同上 | FZ-08 的数据边界 |
| **ADR-MAP-08** | 有序历史、`rowId`/`historyPosition`、ports/inputs/outputs、rollback/Final、direct edit 共享 evaluator | Owner 2026-12-05 批准；契约 Draft/not-run | FZ-01/FZ-02/FZ-03/FZ-07 |
| **ADR-MAP-09** | command/session undo/changeset 三分离；一组多物理事务；opId/baseRevision/idempotency/receipt；一次 accept/cancel=一次 undo | Owner 2026-12-05 批准；契约 Draft/not-run | FZ-06/FZ-07 |
| **ADR-MAP-16** | 只做 additive optional v2 字段，不新增第二套 DTO | Draft / Proposed；Owner/ARB 未签；作为 RPC additive 原则依据 | FZ-05/FZ-06 的 RPC 约束 |
| **FeatureOp 单管道** | 参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；直改只走 `EditTools.startCommand` + 标准 IPC | 根 `CLAUDE.md`、`luban-cad/CLAUDE.md` | 所有 FZ 的写路径基线 |
| **params 事实源** | `params` 是设计事实源，几何是派生；不把同一语义同时写 params 与 native geometry stream | 根 `CLAUDE.md` P0-06 | FZ-02/FZ-08 的数据基线 |

> **不在本包重开**：TrueForm/ACIS 生产基线（D-01/D-11）、产品边界（D-09）、
> 内核/求解器许可。它们属于内核/许可决策，不是本包的特征参数化架构裁决；
> 本包只在 FZ-08 保留“不得让内核/许可路线污染特征架构”的边界。

---

## 3. 冻结项总览

| ID | 架构域 | 当前状态（一句话） | 最小冻结集 | 主要映射 |
|---|---|---|---|---|
| **FZ-01** | 执行权威与执行顺序 | 方向已定；单一 evaluator/plan 未形成产品契约 | 是 | DQ-14/16、S2 AIRRs、ADR-MAP-08 |
| **FZ-02** | 历史树 DTO 与历史编辑 | 当前扁平 `FeatureTreeEntry`；S2-01/03/04 仅 internal schema | 是 | DQ-14/16、R-PLAT-04/05/13 |
| **FZ-03** | Ports/多输出/outputRevision | S2-02 仅 internal；D-R5 未决；产品单输出 | 是 | DQ-14、DQ-26、R-PLAT-04/05/13、R-FEAT-09 |
| **FZ-04** | 拓扑身份/RegionRef/修复 | ID-first 方向已定；stale 修复策略未决；解析顺序不一致 | 是 | DQ-33、DQ-06/13、R-SKETCH-26、R-FEAT-14 |
| **FZ-05** | Feature Manifest/参数表单/命令投影 | 21/21 manifest 存在但 `paramVersion:0`；S5-04/S7 未批 | 是 | DQ-18/19、R-PLAT-08/11/12 |
| **FZ-06** | Preview=commit/undo group/事务 | S2-05/06 仅 internal；双 undo 残留；planDigest 未产品化 | 是 | DQ-03/16、R-PLAT-02/03、R-FEAT-17 |
| **FZ-07** | 特征编辑/重建/fault/修复生命周期 | v2 feature edit 正路径缺失；C+ 修复仅 Draft | 是 | DQ-33、S2-04、R-FEAT-15 |
| **FZ-08** | 数据/版本/会话边界 | BIS/params 方向已定；真实 checkpoint/version/会话隔离未完成 | 产品化前 | DQ-20/21、R-DATA-02/03/04 |

**“最小冻结集”的含义**：FZ-01..FZ-07 的契约未批准前，不开始新的特征族/
特征变体实现；FZ-08 可在架构一致性切片期间并行决策，但在任何
checkpoint/version/多用户/产品启用声明前必须冻结。

---

## 4. 逐项冻结包

### FZ-01 执行权威与执行顺序

#### 现状（只读事实）

- D-02 A / D-03 A / D-05 A 已由 Owner 2026-12-06 记录为方向：
  EDE 仅存储/通知；history-ordered 执行；DAG 只做依赖/cycle/dirty/失效；
  `historyPosition` 是语义执行序。
- ADR-MAP-08 已由 Owner 2026-12-05 批准方向，但状态仍是“contract draft /
  not-run”；产品仍存在 legacy/EDE/单链路径的过渡，**单一 ordered evaluator
  尚未形成产品级可执行契约**。
- S2-01..S2-06 已提供 internal schema/参考模型，但明确不接 RPC/执行器/BIS/
  UI；这些 schema 不应被误读为“执行权威已产品化”。

#### 必须裁决的问题

1. Phase 1 过渡期执行权威是否明确落在私有 modeling-server 的单一
   ordered-history evaluator，目标架构为 geometry-service；两者是否共享同一
   plan/契约，不允许出现第二执行路径？
2. 执行计划（validate→plan）是否成为**唯一可执行中间物**：输入是
   `params`/explicit refs/ports，输出是 ordered rows + outputs + dirty closure
   + planDigest；EDE 不得执行、不得决定 dirty/cursor/undo/cache 有效性？
3. DAG 的角色是否严格限定为依赖合法性/cycle/前向边/dirty 传播，且不得替代
   `historyPosition` 排序？
4. 无工作区显式输入、隐藏 cache 读、legacy 特例是否可以继续存在；若存在，
   是否必须作为显式 compatibility adapter 登记，而不是 evaluator 的隐式行为？
5. 目标 geometry-service 与过渡期 modeling-server 的**迁移/回滚边界**是什么
   （同一语料/双跑/conformance gate），何时允许切换？

#### 推荐解（未批准）

**A（推荐）**：

- 唯一执行权威 = 单一 ordered-history evaluator；Phase 1 过渡期在私有
  modeling-server，目标为 geometry-service；二者共享同一 `ExecutionPlan`/
  `planDigest` 契约。
- EDE 仅做存储/通知适配器；DAG 只做依赖合法性/cycle/dirty/失效；任何
  隐式 cache 读、EDE 执行、DAG 拓扑重排都视为架构违规。
- 旧单链/legacy 行为只作为显式 compatibility adapter，默认 off 或只读；
  compatibility adapter 不得获得独立 dirty/undo/cache 权威。
- 执行计划必须可复现：输入、refs、ports、paramsVersion/paramsDigest、
  config/kernel/solver 版本进入 digest；不同输入不得复用 digest。

**不推荐**：B（EDE 作为部分执行器 + P0 例外）——会产生双 dirty/undo 权威，
与 D-02 A 冲突；C（DAG 拓扑执行）——会放弃 Onshape 的 insert/rollback/Final
语义，与 D-03 A 冲突。

#### 对其他契约的影响

- **FZ-02**：树行/插入/删除/重排/rollback 的执行语义依赖此处的 plan 与
  ordered evaluator。
- **FZ-03**：ports/输出/cache 写回是 plan 的一部分；不能出现 evaluator 之外
  的隐式输出源。
- **FZ-06**：preview/commit 共享 plan；undo 组基于同一执行计划/事务。
- **FZ-08**：checkpoint/version 绑定 plan 结果与 journal，不绑定第二套执行状态。
- RPC/契约：`LubanFeatureRpcInterface` 的 preview/commit/FeatureOp 结果需要
  能携带 planDigest/receipt（additive，见 FZ-06），但不新增第二套 DTO。

#### 退出条件（架构冻结，不是实现）

- 批准/记录 FZ-01 的单一 evaluator/EDE/DAG 边界（Owner/ARB）。
- 明确 `ExecutionPlan` 与 `planDigest` 的契约归属（shared 契约 vs 私有执行
  内部；不得让私有实现形状泄漏为跨仓事实源）。
- 在 `ADR-MAP-08`/相关 AIRR 中登记“产品实现尚未接通”的 known-red/边界。
- 本项退出**不需要**先实现 evaluator；但 FZ-01 未退出前，不开始新特征族实现。

#### 映射

DQ-14（D-R5 范围）、DQ-16（S2-05/06）、S2 AIRRs、ADR-MAP-08、R-PLAT-04/05/13。

---

### FZ-02 历史树 DTO 与历史编辑

#### 现状（只读事实）

- 当前产品树是 `FeatureTreeEntry {id, featureType, orderKey, suppressed,
  status, params, name?, stableId?, visible?, properties?, featureInstanceId?,
  refVersion?, paramsVersion?, paramsDigest?}` 的扁平列表。
- 插入永远 append；删除 tail-only；reorder RPC 存在但 UI 无入口、纯链非恒等
  排列被依赖守卫拒绝；rollback 只是 `aria-hidden` 装饰条；变量是独立表，
  不是 history row；folder/composite/derived/mate connector 无 typed row。
- shared 已有 `history-contract.ts`（`HistoryRow` 9 类行/5 态、inputs/outputs/
  rollback/fault/pending/validator）与 `history-schema.ts`（S2-01 首切片
  feature/sketch/plane/variable，其余 5 类 deferred），但后者**不导出、无 RPC、
  无 web 消费、无 BIS 持久化**。
- S2-03/04 已有 history 编辑/状态 internal schema；S2 系列工作树 internal
  schema 证据 233/233，明确不是产品实现。
- `FeatureTreeEntry` 的 `status` 是 legacy 数字（0=success，非 0=failure），
  不是完整的 typed 5 态；当前 UI 只投影红显/斜体等有限状态。

#### 必须裁决的问题

1. 是否确认 **`HistoryRow` 是唯一树事实源**，`FeatureTreeEntry` 只作为
   legacy read adapter/兼容投影，不再新增字段语义？
2. 树读取 DTO 是否采用 `HistoryTreeRowV1`（canonical `HistoryRow` + display-only
   `treeIndex` + ports），并作为 `getFeatureTree` 的 additive 读面；还是新增
   `getHistoryTree` read RPC？名字可由 CCB 定，但**只能有一个树事实**。
3. 9 类 row 的分期：首切片 feature/sketch/plane/variable；queryVariable/
   compositePart/derived/mateConnector/directEdit 的正式上线顺序与语义？
4. insert/delete/reorder/rollback/Final/paused regeneration 的产品语义：
   任意位置插入、中间删除、级联/拒收、依赖守卫、cursor 裁剪、Final 预览、
   暂停重建，是否按 S2-03 AIRR 的方向全部纳入；哪些可以后续？
5. suppression/fault/pending/rollback-clipped 的优先级和持久化：
   `rollback-clipped > suppressed > faulted > pending > active` 是否冻结？
6. 旧 `orderKey` 如何在唯一全序时映射到 `historyPosition`；歧义/ties 如何
   `legacy-unresolved` + 用户重排/重选，禁止静默猜测？

#### 推荐解（未批准）

**A（推荐）**：

- `HistoryRow` 单一事实；`FeatureTreeEntry` 仅兼容读取；树 UI 是投影，不是
  事实源。
- `historyPosition` 唯一语义；`treeIndex` 只做显示；禁止数组下标/
  `FeatureTreeEntry.id`/`orderKey` 充当身份或执行顺序。
- 首切片 4 类 row；其余 5 类显式 deferred，不静默丢弃；directEdit 作为
  普通 history row 接入同一 evaluator，不另开树。
- 历史编辑按 S2-03：任意合法 insert、delete 有消费者默认拒收/显式 cascade、
  reorder 依赖仍向后、rollback cursor 裁剪 active prefix、Final 只读预览、
  paused 只跳执行；一次操作=一个事务/一个 undo（与 FZ-06 协同）。
- 旧 `orderKey` 仅在唯一全序时映射；否则 `legacy-unresolved` + 显式重排/
  重选；不批量改写旧文档。
- 5 态优先级冻结；非 active 行不暴露 valid output；last-healthy 不作为 current。

**不推荐**：B（以 `FeatureTreeEntry`+`orderKey` 为事实，`historyPosition` 只
显示）——会使 insert/rollback/reorder 语义失效，与 D-05 A 冲突；
C（只做 schema 不接执行）——会让树 UI 继续消费旧模型，后续返工。

#### 对其他契约的影响

- **FZ-01**：树的执行顺序/rollback cursor 必须由同一 evaluator 消费。
- **FZ-03**：树行携带 ports/inputs/outputs；不能有第二套端口投影。
- **FZ-04**：树行身份/RegionRef 修复入口依赖 rowId/featureInstanceId 稳定。
- **FZ-05**：树行元数据（label/icon/type）只来自 manifest/descriptor，
  UI 不手写第二套。
- **FZ-06**：insert/delete/reorder/rollback 的单次操作=一组 undo。
- RPC/契约：`getFeatureTree` additive fields 或新 read RPC；`HistoryTreeRowV1`
  与 `FeatureTreeEntry` 的兼容矩阵必须写入冻结矩阵；旧客户端忽略新增字段。

#### 退出条件

- S2-01、S2-03、S2-04 AIRR 获得 Owner 批准（当前均为 Draft/Pending；本包
  不代签）。
- 树读取 DTO/RPC 的 additive 方案获 CCB 批准并登记版本（1.90 冻结后一律
  1.91，不得私扩 1.90）。
- `historyPosition`/`treeIndex`/`orderKey`/`status` 的语义写进 canonical 文档，
  并明确旧 `FeatureTreeEntry` 的兼容窗口。
- 不要求先实现任意 insert/delete；但未退出前不开始新特征族实现。

#### 映射

DQ-14/16、R-PLAT-04/05/13、S2-01/03/04 AIRRs、ADR-MAP-08、ADR-MAP-09。

---

### FZ-03 Ports / 多输出 / outputRevision

#### 现状（只读事实）

- shared 已有 `FeatureDefinition.outputSpecs`、`FeatureOutputPort`、
  `HistoryRow.outputRefs`/`OutputRef`、GSP-P0 21-feature SPI；但 GSP-P0 仍是
  `main` 单输出（20 body:one，cPlane plane:one），没有运行时。
- S2-02 已有 internal 多输出 port schema：显式 ports、单生产者、确定性顺序、
  单输出必须 `main`、多输出允许零个或一个 `main`；但无执行/求值/缓存/写回/
  RPC/UI。
- 当前产品 evaluator 单输出/单 body 源；Split 只支持单侧世界平面；Mirror
  无 new-body 端口；Pattern 把实例并成一个 body；Boolean keep-tools 不是可
  消费端口；多目标特征是特例，不是通用 ports。
- `TopologyBinding.outputRevision` 目前寄存在 `DocumentIdentity`
  `jsonProperties`（owner-approved scoped interim，X-33）；FeaturePort/
  OutputRevision 的正式 schema ADR 未批。

#### 必须裁决的问题

1. **D-R5 范围**：先做两个垂直切片（Split 双侧、Mirror new-body），还是
   F-14 全量（Pattern/Boolean keep-tools/Composite 多输出）先行？
2. 单输出与多输出的 `main` 语义：单输出必须 `main`；多输出允许零个
   `main` 是否冻结？旧客户端/旧 feature 如何合成 legacy `main`？
3. `OutputRef`/`BodyId`/`PartId` 的 canonical 身份：是否按 D-08 B 使用独立
   canonical 类型 + 显式包装；禁止 body 数组下标/ECInstanceId 当应用身份？
4. 每端口 `outputRevision` 的所有权、语义与持久化：是 evaluator 产生的
   派生 revision，还是 FeaturePort 的持久字段；X-33 interim 的迁移窗口与
   回滚？
5. per-port cache/写回：旧“单 target 缓存/1 incoming/1 BRep entry”的假设
   如何退出；多输出如何保证失败零写、单生产者、无陈旧端口？
6. 旧单输出/多目标特例的兼容：读时映射、不批量改写、未知版本 fail-closed。

#### 推荐解（未批准）

**A（推荐）**：

- D-R5 先做 **Split 双侧 + Mirror new-body** 两个垂直切片；F-14 全量后置；
  两个切片必须端到端可消费（创建→端口→下游→编辑/undo/冷开）。
- 单输出读时合成 legacy `main`；多输出显式端口，允许零个/一个 `main`；
  零 `main` 只在多输出行允许，且不得被解释为“默认输出”。
- `OutputRef`/`BodyId`/`PartId` 采用 D-08 B 的 canonical 类型 + 显式包装；
  `outputRevision` 是 revision pin，不参与身份比较；数组下标/ECInstanceId/
  body 序号永远不是身份。
- 每端口独立 cache key/writeback；禁止隐藏 cache 读；非 active 端口不得
  暴露 valid output。
- X-33：先批准 FeaturePort/OutputRevision schema ADR 与迁移窗口，再迁移
  interim `jsonProperties`；迁移前不宣称严格 FeaturePort/多 output port 完成。

**不推荐**：B（F-14 全量先行）——会同时引爆 Split/Boolean/Pattern/Composite
多个未定语义；C（只保留 schema 不接执行）——无法暴露 port 与 body 身份
问题，后续返工。

#### 对其他契约的影响

- **FZ-01**：ports 是 ExecutionPlan 的显式输入/输出；不引入第二执行路径。
- **FZ-02**：树行携带 ports；树不另造端口。
- **FZ-04**：output/body/part 身份与 RegionRef 修复共用 ID-first 语义。
- **FZ-05**：FeatureDefinition/Manifest 必须声明 ports/output 结构；S5-04
  RPC additive DTO 依赖此契约。
- **FZ-06**：多输出提交/undo 必须原子；失败不得半输出。
- RPC/CCB：1.90 冻结后，ports/history additive DTO 进入 1.91；X-33 迁移
  写 id-map/回读/回滚 fixture。

#### 退出条件

- DQ-14（D-R5 范围）、DQ-26（X-33 FeaturePort schema ADR）作出决定。
- S2-02 AIRR 获 Owner 批准（当前 Draft/Pending）。
- `OutputRef`/`BodyId`/`PartId`/`outputRevision` 的 canonical 形状、版本与
  迁移窗口写入冻结矩阵/契约文档。
- 未退出前不实现 F-14 全量；Split/Mirror 切片也不得默认启用。

#### 映射

DQ-14、DQ-26、R-PLAT-04/05/13、R-FEAT-09、S2-02 AIRR、ADR-MAP-09/D-08 B。

---

### FZ-04 拓扑身份 / RegionRef / 修复

#### 现状（只读事实）

- D-04 A 已定 ID-first、四态 fail-closed；`identity.ts` 拒绝 area/index/
  nearest 等位置字段；`signature` 只做 ID 命中后的 matcher。
- `RegionRefV2` 对 feature 写入要求 fully-pinned `scope`/`sketchId`/`regionId`/
  `signature`/`sketchRevision`/`designHash`/`paramsVersion:2`；extrude/revolve/
  boolean/sweep/loft 的 profile 消费者共享这一 pin 语义。
- 隔离真栈已观察：关系 edit/skip/delete 推进设计头后，旧特征 `Status=1`，
  保留最后成功几何；生产恢复路径是删除特征后重建（40/20 mm³）。当前无自动
  re-pin，也无显式修复 UI。
- 解析顺序存在跨文档不一致：
  - shared `matchSketchOutputRegionRef` 先查 `sketchRevision`，再查 `regionId`，
    **不检查 `designHash`**；
  - S1 `resolveRegionRef` 顺序为 ID → signature → revision → paramsVersion →
    state，**同样不检查 `designHash`**；
  - `designHash` 的语义在 ADR-MAP-09/ADR-MAP-21、feature 写入与 shared
    matcher 之间尚未形成单一执行点。
- DQ-33 仍未决；C+ 显式修复 AIRR 已备但仅 Draft/Pending；B0/B1 自动 re-pin
  未批准；last-healthy 的显示/测量/导出/BOM 策略未定。

#### 必须裁决的问题

1. **canonical 解析顺序**：`paramsVersion`/scope/sketchId/regionId/state/
   lineage/signature/`sketchRevision`/`designHash` 的优先级是什么？哪个
   字段是硬 pin，哪个只是诊断/等值检查？
2. **`designHash`/`sketchRevision` 的语义**：是“设计头等值 pin”（当前
   `RegionRefV2` 写入口径），还是“身份命中后允许按新头重算”的策略？如果
   改变，属于行为语义变更，必须 CCB/版本化。
3. **修复策略**：默认 fail-closed（A）；显式修复/重选（C+）；自动 re-pin
   B0/B1 子集——是否按 DQ-33 推荐 E（A 默认 + C+ 先行，B0/B1 仅 CCB/flag）？
4. **ref 集是否可在修复中改变**：局部替换/移除/新增 Region 是否允许一次
   `updateParams`；结构键（草图成员、loft 截面集合、sweep 路径、boolean
   target/scope）是否仍只读？
5. **last-healthy 几何**：失败特征的最后成功 body 是否仅显示，是否可测量/
   导出/BOM？不得作为 current output 或下游输入；具体策略需 Owner/ARB。
6. **split/merge/redo/relation-owned Region** 的身份/lineage：什么情况下
   允许后继，什么情况下必须 ambiguous/stale/fail-closed？
7. **base pin/乐观并发**：`updateParams` 当前无 base pin；修复是否需要在
   UI 侧复验 + 服务端最终防线，还是新增 additive base pin（CCB/ADR）？

#### 推荐解（未批准）

**A（推荐，接近 DQ-33 选项 E）**：

- ID-first 四态 fail-closed；`signature` 只在 ID 命中后做 matcher；禁止
  area/index/centroid/nearest/ordinal 候选搜索；禁止静默 retarget。
- 形成**单一 canonical resolver 顺序**并写进 shared/ADR：
  `paramsVersion → scope/sketchId → regionId → active/lineage → signature →
  sketchRevision → designHash`；其中 `designHash` 的位置与“硬等值/诊断”
  角色由 CCB 明确；在统一前不得让多个 matcher 继续各自解释。
- **C+ 显式修复先行**：稳定 stale 原因、身份预检、每特征一次
  `updateParams`、缺失/歧义必须用户显式处理；ref 集改变必须显式；一次修复
  一次 undo；失败/取消零写。
- **B0/B1 自动 re-pin 后置**：仅在 CCB 批准、独立版本/flag、全部身份条件
  满足时允许；先 B0（内容相等/几何不变），再 B1（身份存活但内容变化）；
  缺失/歧义/lineage 不唯一一律 fail-closed。
- **last-healthy 仅显示**：不作为 current output、不参与下游消费；测量/导出/
  BOM 策略由 Owner 另定。
- `updateParams` 的 base pin：先采用 UI 侧复验 + 服务端现有校验；是否新增
  additive base pin 由 CCB 以兼容矩阵决定。

**不推荐**：B（纯自动 re-pin）——会掩盖设计头不一致；D（relation-owned
binding 取代 designHash pin）——Phase 1 不做；A-only（永远删除重建）——
可作为回退，但不能作为长期产品体验。

#### 对其他契约的影响

- **FZ-02**：修复入口依赖树行状态/稳定 rowId/featureInstanceId。
- **FZ-03**：RegionRef 与 output/port/revision 绑定；多输出会放大 stale 面。
- **FZ-05**：特征表单的 ref 字段/结构键只读规则与修复 UI 必须同源。
- **FZ-06**：修复=一次 updateParams=一个 undo 组；preview/commit 共享 plan。
- **FZ-08**：迁移/版本化必须保留旧 pin；不得批量改写或静默重定向。
- RPC/CCB：任何改变 `designHash`/`sketchRevision` pin 语义的方案都必须
  CCB + 版本列车（1.90 冻结后一律 1.91）；更新 freeze/bundle/旧新栈矩阵。

#### 退出条件

- DQ-33 作出决定；C+ AIRR 获 Owner 批准（当前 Draft/Pending）。
- canonical resolver 顺序与 `designHash`/`sketchRevision` 语义写入
  shared/ADR/冻结矩阵，消除 matcher 分歧。
- last-healthy 显示/消费/导出策略由 Owner/ARB 记录。
- 未退出前不实现自动 re-pin；C+ 也不得默认启用。

#### 映射

DQ-33、DQ-06/13、R-SKETCH-26、R-FEAT-14、S1 身份生命周期、ADR-MAP-03/06/09/21。

---

### FZ-05 Feature Manifest / 参数 Schema / 表单 / 命令投影

#### 现状（只读事实）

- S5-01/02/03 已提供 internal manifest runtime、strict params schema、21/21
  `FeatureDefinitionV1`/`OpDefinitionV1`；manifest 有 21/21 条，但
  **`paramVersion` 全为 0（占位）**，`formSchema` 仅 number/boolean/string +
  labelKey/unit/default/min/max/group；不能表达条件可见/条件必填/互斥/完整
  单位/选择约束。
- `getFeatureFormModel` RPC 存在但前端零消费；`FeatureFormField` 仅有限
  kind，label 是自由文本而非 i18n key，无 default/条件/单位/顺序。
- 当前 UI：`FeatureDialog.tsx` 约 8.5k 行，按 `featureType` 分支；通用
  `updateParams` 仅覆盖 8 类；Hole/CPlane/Shell/MoveFace/Draft/Transform/
  SplitPart/FeaturePattern 各自手写专用对话框；ribbon/命令/能力三处手写。
- S5-04 ports/history additive RPC 未批；S7 v2-only UI 框架 ADR 仍 Draft；
  S7-CCB-01..09 未签；S5-08 manifest-driven 表单未实现。

#### 必须裁决的问题

1. 是否确认单一 UI 元数据链：`PartStudioInterfaceRegistry`（authoring）→
   versioned Feature Manifest → `FeatureDefinition`/`FieldSpec` → UI form
   model/command descriptor；UI 只读，不手写第二套字段/默认/禁用/校验？
2. form model 传输：build-time shared 生成物（可 hash/握手）还是 web-local
   artifact？推荐哪种，CCB 如何验收？
3. 每类型 `paramVersion > 0` 的门槛：默认/条件/单位/结构键/只读规则必须
   有 live 证据还是允许 Help/secondary？哪些字段必须等 Onshape live？
4. `getFeatureFormModel` 的定位：冻结 legacy 读面、不再新增消费方，还是
   扩展为 v2 form source？是否新增 additive read RPC（tree/diagnostics/form）？
5. 命令/能力描述符：ribbon/命令搜索/Agent 是否共用同一 commandId/toolId；
   gated 能力如何诚实投影，避免与能力账本漂移？
6. 结构键（源特征/轴/面/草图成员）在编辑时只读的边界；哪些允许修复入口
   修改（与 FZ-04 协同）？

#### 推荐解（未批准）

**A（推荐）**：

- 单一元数据链；registry 是 authoring，manifest 是版本化生成物，
  definition/FieldSpec 是校验/执行投影，UI descriptor/form model 是只读
  投影；**UI 不手写第二套字段/默认/禁用/校验**。
- form model 走 build-time 生成 + shared 导出/可校验 artifact（DQ-19 推荐 A）；
  `getFeatureFormModel` 冻结为 legacy，不再新增消费方；新读面用 additive
  read RPC（名字由 CCB 定）。
- 每类型 `paramVersion > 0` 必须绑定该类型 live 默认/条件证据 + 契约提升 +
  CCB；在此之前只允许 shadow/test-only form model，不得用占位 schema 生成
  产品默认值/禁用态。
- 命令/能力/Agent 共用 manifest `toolSpec`/commandId/toolId；gated 能力可见
  且诚实解释；不得出现三处手写能力表长期漂移。
- 结构键编辑只读；修复入口按 FZ-04 的 C+ 规则；创建/编辑同构、预览/提交
  共享 plan（与 FZ-06 协同）。

**不推荐**：B（web-local artifact，不走 CCB）——会产生两份构建产物与漂移；
C（只做只读树/诊断，表单后置）——可以作为 S7 组 A 的临时顺序，但不能作为
长期架构；表单仍须回到单一来源。

#### 对其他契约的影响

- **FZ-02**：树行 metadata/命令来自同一 descriptor；树不手写 label/type。
- **FZ-03**：definition 必须声明 ports/inputs/outputs；S5-04 additive DTO。
- **FZ-04**：ref 字段/结构键/修复入口使用同一 form model。
- **FZ-06**：表单提交/预览共享 plan/digest；错误 code/path 统一。
- **FZ-08**：paramsVersion/paramsDigest 与持久 envelope 的版本化。
- RPC/CCB：`paramVersion`/`paramsDigest`/ports/history additive 字段进入 1.91；
  不得在 1.90 冻结后私扩；freeze/bundle/旧新客户端矩阵同 PR。

#### 退出条件

- DQ-18（S5-04 ports/history RPC）、DQ-19（S5-08/S7 UI）作出决定。
- S7 ADR 获 Owner/ARB 批准；S7-CCB-01..09 的传输/读面/能力/错误/证据
  逐条答复；S5-04 additive DTO 契约冻结。
- 21 类型 `paramVersion > 0` 的分批计划与 live 证据门写入文档；未达门前
  不生成产品表单。
- 未退出前不实现新的手写特征对话框；现有手写对话框只维护，不扩展。

#### 映射

DQ-18、DQ-19、R-PLAT-08/11/12、R-FEAT-11/12、S5-04/S5-08/S7。

---

### FZ-06 Preview=commit / Undo Group / 事务

#### 现状（只读事实）

- S2-05/06 已有 internal preview plan/undo group schema；S2 系列内部 233/233；
  但没有产品执行器/RPC/UI。
- 当前 preview 复制校验逻辑，未与 commit 共享同一 validate→plan；冷缓存
  preview 曾可能 `ensureWarm` 写几何（D20 已部分修成 fail-closed）；commit
  在插入后求值失败时可能返回 `ok:true + status=1` 并保留旧 body；无
  planDigest/receipt/warnings。
- native `BriefcaseTxns` undo 与 OpLog 两套语义共存；C7 `applyOpGroup` 存在
  但普通产品命令/草图未接入；20s autosave push 清空 native undo（X-15）；
  FeatureOp 无 opId/baseChangeset/groupId/idempotency/receipt。
- one-undo 方向已由 Owner 记录：在 output enforce 的产品启用批次默认 on，
  当前保持 off（DQ-03）。

#### 必须裁决的问题

1. 是否冻结 preview/commit 共享同一 validate→plan、同一 `planDigest`；
   preview 零副作用；commit 携带 expected digest，stale/不同 plan 在执行前
   拒绝并零写？
2. 用户可见 undo 权威是否唯一为 operation group/CommandJournal；native
   `BriefcaseTxns` 降为物理事务通道；一组可含多个物理事务但一次用户动作
   恰好一个 undo 项？
3. FeatureOp/草图 v2/直改/树操作/变量是否全部接入同一组语义；legacy v1
   不可逆缺口（X-05）如何处理（HITL/审计/按期关闭）？
4. push/autosave 边界：forward-revert 还是 re-anchor；是否允许静默清空可撤销
   语义；X-15 如何登记与关闭？
5. opId/baseRevision/groupId/actor/idempotency/receipt 的 additive 字段与
   幂等语义；重试不得重复插入/输出。
6. preview/Final/内部迁移/rebuild 是否明确不进用户 undo；undo 是否恢复
   ID/输出/状态（含 refs/ports/revision）？
7. one-undo 默认 flag 的启用时点与回滚开关。

#### 推荐解（未批准）

**A（推荐）**：

- 同一 validate→plan；preview 与 commit 返回同一 planDigest；preview 零写；
  commit 带 expected digest，stale 在执行前拒绝、零写；失败返回结构化
  receipt，禁止 `ok:true + status=1` 掩盖失败。
- 用户可见 undo 权威 = operation group/CommandJournal；native tx 是物理
  通道；一组多物理事务、一次 accept/cancel=一次 undo；失败/取消零变更、
  无半成功、无孤儿输出。
- opId/baseRevision/groupId/actor/idempotency/receipt 进入 additive 命令
  信封；重试返回同一 receipt；stale base 拒绝。
- push/autosave 边界显式：forward-revert 或 re-anchor，禁止静默破坏 undo；
  X-15 作为 known-red/例外登记，随 FZ-08 关闭。
- preview/Final/内部迁移/rebuild 不进用户 undo；undo 恢复 ID/输出/状态。
- one-undo 当前保持 off；在 output enforce 的产品启用批次默认 on（DQ-03）。

**不推荐**：B（保留两套 undo）——与 D-02/D-03 和 P0-10 冲突；C（preview
继续复制校验）——无法保证 preview=commit 一致性。

#### 对其他契约的影响

- **FZ-01**：plan/evaluator 是 preview/commit 的同一基础。
- **FZ-02**：树编辑操作=一组 undo。
- **FZ-03**：多输出提交/撤销必须原子。
- **FZ-04/FZ-07**：修复=一次 updateParams=一组 undo；fault 状态一致。
- **FZ-08**：journal/receipt/changeset 持久化与 checkpoint/version 边界。
- RPC/CCB：FeatureOp envelope/planDigest/receipt 是 additive 字段，进入
  1.91；旧客户端忽略新增字段；双端同发布。

#### 退出条件

- DQ-03（one-undo 默认）、DQ-16（S2-05/06 AIRR）作出决定。
- S2-05/06 AIRR 获 Owner 批准（当前 Draft/Pending）；X-15 有正式口径。
- 命令信封/planDigest/receipt/undo 组的契约与版本写入冻结矩阵。
- 未退出前不做产品级 preview/commit/undo 启用；可在 test-only/默认 off
  下做架构验证。

#### 映射

DQ-03、DQ-16、R-PLAT-02/03、R-FEAT-17、S2-05/06 AIRRs、ADR-MAP-09。

---

### FZ-07 特征编辑 / 重建 / Fault / 修复生命周期

#### 现状（只读事实）

- 通用 `FeatureDialog` 只支持 8 类 `updateParams`；v2 特征编辑正路径仍
  fail-closed；loft/sweep 编辑整表只读；v2 草图提交在 edit 模式被挡住
  （`v2OutputBlocksSketchSubmit = v2OutputActive && mode === 'edit'`）。
- 特征失败时 legacy `FeatureTreeEntry.status` 非 0；隔离真栈观察到最后成功
  几何仍可被 `getMassProperties` 读到；树 UI 只有红显/斜体，无 stale 原因/
  fault/pending/Final/rollback 的完整展示。
- S2-04 已有 suppression/fault/pending internal schema，但未接 RPC/UI；
  C+ 显式修复 AIRR 仍 Draft；DQ-33 未决；`updateParams` 无 base pin；
  `readFeatureParamsV2` 不扫描 `regionRefs` 等键，只改 refs 的 update 可能
  不被识别为 v2 写（defense-in-depth 缺口，待评审）。
- 设计头变化后旧特征不会自愈；删除特征重建是当前生产恢复路径，会丢失
  特征 ID/名称/历史。

#### 必须裁决的问题

1. 创建/编辑是否使用同一 form model/字段渲染器；编辑模式只读结构键，哪些
   结构键允许通过修复入口改变？
2. 特征编辑的基线/并发：是否需要 additive `baseRevision`/`baseDesignHash`
   或等价 pin；UI 侧复验与服务端最终防线如何分工？
3. rebuild 失败的持久状态：`faulted` 是否持久；`faulted` 行是否保留
   `params`/最后成功几何；`pending`/`paused`/`rollback-clipped` 优先级？
4. 最后成功几何（last-healthy）的显示/测量/导出/BOM/下游消费策略；是否
   必须显式警告；是否允许用户“显示最后成功结果”但不作为 current output？
5. 修复入口（C+）的每特征一次 `updateParams`、一次 undo、ref 集改变规则、
   缺失/歧义处理；是否与 FZ-04 的 resolver 完全同源？
6. 上游草图/特征编辑后下游重算：哪些自动重算、哪些显式修复；何时必须
   fail-closed；如何避免静默部分成功？
7. “编辑回滚到创建状态（edit-to-creation）/Final/暂停重建”是否纳入首个
   架构切片；如何与 FZ-02 的 rollback cursor 统一？

#### 推荐解（未批准）

**A（推荐）**：

- 创建/编辑同构；结构键编辑只读，除非契约明确允许；修复入口只修改 ref
  槽位/显式选择，不改草图成员/loft 截面集合/sweep 路径/boolean target/
  scope 等结构键。
- 编辑=一次 FeatureOp（updateParams）/一组 undo；失败/取消零写；成功推进
  revision/paramsDigest；stale base 拒绝。
- 持久 `faulted` 状态 + 稳定原因码；`faulted` 行保留 params；last-healthy
  仅显示、可警告，不得作为 current output/下游输入；测量/导出/BOM 策略由
  Owner 另定。
- 修复 C+ 先行；自动 re-pin B0/B1 后置 CCB/flag；缺失/歧义 fail-closed；
  禁止静默删除/吸收 Region。
- edit-to-creation/Final/paused 作为 FZ-02 历史编辑的一部分统一设计，不另造
  第二套 cursor/状态。

**不推荐**：B（继续删除重建作为唯一恢复）——会丢特征 ID/历史，不能作为
产品架构；C（自动修复一切）——静默改指/改变设计意图。

#### 对其他契约的影响

- **FZ-02**：fault/pending/rollback 行状态与树投影。
- **FZ-03**：多输出/ports 的失败/部分输出与 fault 语义。
- **FZ-04**：RegionRef resolver/C+ 修复是编辑生命周期的核心。
- **FZ-05**：编辑表单/结构键/修复入口来自同一 manifest/descriptor。
- **FZ-06**：修复/编辑=一次 updateParams=一组 undo；preview=commit。
- **FZ-08**：fault/refs/revision 的持久化与迁移/版本。

#### 退出条件

- C+ AIRR 获 Owner 批准；DQ-33 作出决定；S2-04 状态 schema 接入方案批准。
- 特征编辑/修复的 FeatureOp 信封、base pin、fault 状态、last-healthy 策略、
  结构键只读边界写入契约文档。
- 未退出前不实现新的 v2 特征编辑/修复正路径；现有 fail-closed 保持。

#### 映射

DQ-33、DQ-03/16、R-SKETCH-26、R-FEAT-14/15、S2-04、C+ AIRR。

---

### FZ-08 数据 / 版本 / 会话边界

#### 现状（只读事实）

- BIS/iModel 是文档/版本/ACL 基座，`params` 是设计事实；历史/ports 是持久
  投影/身份；几何/cache 是派生。
- 真实 checkpoint/version/Named Version、不可变 changeset 父链/校验和、会话
  隔离（per-session IPC/briefcase/Editor/undo）仍未完成（R-DATA-02/03/04 等
  仍 BLOCKED-DECISION）；当前单写租约/单 briefcase 只能支撑单写者。
- C4 迁移只做了合成隔离真栈；真实数据盘点/迁移/备份/回滚未做；v1 仍是
  产品默认；C5 未启动。
- 读 API 不得隐式触发 rebuild/写事务（根 CLAUDE.md 约束）；当前实现需以
  FZ-01 的执行计划/只读投影保证。

#### 必须裁决的问题

1. `HistoryRow`/ports/refs 的持久化形状：BIS elements/aspects、params 派生
   投影，还是二者组合；哪一个是事实、哪一个是缓存；如何避免双持久化？
2. checkpoint/version/Named Version 与历史/undo/journal 的绑定：checkpoint
   是否包含 history rows/ports/journal high-water；回读如何验证？
3. 一次用户动作跨 save/push/version 的 undo 边界：forward-revert/re-anchor；
   多用户/多 session 的所有权与 ACL/PEP；何时允许协作声明？
4. 迁移/回滚：v1→v2 可映射/不可映射（recreate-only）分类；X-30 扩展；
   备份/HITL；失败零写；旧 fixture/双读窗口。
5. 读路径：树/诊断/ports 读取是否保证零 rebuild/零写；缓存失效与冷开
   一致性；last-healthy 与 current 的边界。
6. EDE/BIS/journal 的单一持久权威：EDE 仅存储/通知；journal 是命令/审计
   事实；不得形成第二版本/undo 权威。

#### 推荐解（未批准）

**A（推荐）**：

- BIS/params 为事实；HistoryRow/ports/refs 作为持久投影/身份，带稳定 ID/
   版本；几何/cache 派生；不双持久化同一语义。
- checkpoint/version 绑定 history rows/ports/journal high-water；Named
  Version 绑定真实 checkpoint；不可变 changeset 父链/校验和；回读验证。
- 单写者先实现；多用户/多 session 之前必须完成 per-session IPC/briefcase/
  Editor/undo 与 server-authoritative 所有权；不得先承诺协作。
- 迁移只做显式、可回滚、可分类的迁移；不可映射走 recreate-only/X-30；
  备份/HITL/失败零写；不批量改写旧文档。
- 读 API 零 rebuild/零写；冷开/缓存失效确定；last-healthy 只显示。
- EDE 仅存储/通知；journal 单一命令/审计权威；native tx 是物理通道。

**不推荐**：B（先做多用户再补会话隔离）——违反 P0/工业目标；C（双持久化
history+params）——会产生双事实源；D（无 checkpoint 的 Named Version）——
假版本。

#### 对其他契约的影响

- **FZ-01**：execution plan/journal 与持久化/版本绑定。
- **FZ-02**：history rows 持久投影/迁移。
- **FZ-03**：ports/output revision 持久化。
- **FZ-04**：refs/pins 的持久化与迁移。
- **FZ-05**：paramsVersion/paramsDigest/envelope 版本。
- **FZ-06**：journal/receipt/undo 与 checkpoint/push。
- 跨仓：Hub/BIS/ACL、backend、web、storage；release/provenance。

#### 退出条件

- Owner/ARB/CCB 批准 FZ-08 的持久化/版本/会话契约（可分批）。
- R-DATA-02/03/04 的决策与证据计划；C4/C5 的 HITL/备份/回滚政策。
- 在 FZ-08 退出前，不得宣称 checkpoint/version/多用户/HA/DR 就绪；不得
  以“默认 off”掩盖数据边界未定。

#### 映射

DQ-20/21、R-DATA-02/03/04、R-C5-03、C4/C5、ADR-MAP-03/09。

---

## 5. 跨文档矛盾与必须统一的语义

下表不是新决定，而是评审时必须一并解决的**架构矛盾清单**。每项都应指向
一个最终 canonical 文档，不能继续由不同模块各自解释。

| # | 矛盾/缺口 | 当前事实 | 推荐统一口径 | 关联 |
|---|---|---|---|---|
| C1 | `historyPosition` vs `orderKey` | D-05 A 已定 historyPosition 语义；产品树仍 `FeatureTreeEntry.orderKey` | `historyPosition` 唯一执行序；`orderKey` 只显示/兼容；仅在唯一全序时迁移 | FZ-02 |
| C2 | `designHash`/`sketchRevision` 解析顺序 | `matchSketchOutputRegionRef` 先 revision 后 regionId，不看 designHash；`resolveRegionRef` ID→signature→revision→paramsVersion→state，也不看 designHash | 单一 canonical resolver；明确 designHash 是硬 pin 还是诊断；写在 shared/ADR/冻结矩阵 | FZ-04 |
| C3 | 单输出 `main` vs 多输出零 `main` | S2-02 已允许多输出零/一 `main`；D-R5 未决 | 单输出必须 `main`；多输出零/一 `main` 冻结；零 main 不等于默认输出 | FZ-03 |
| C4 | `outputRevision` interim | 寄存在 `DocumentIdentity` `jsonProperties`（X-33） | 先批准 FeaturePort/OutputRevision schema ADR + 迁移窗口，再迁移；迁移前不宣称严格 FeaturePort | FZ-03 |
| C5 | Manifest `paramVersion:0` vs 产品表单 | 21/21 占位；formSchema 无条件/互斥/单位；`getFeatureFormModel` 零消费 | 不允许用占位 schema 生成产品默认/禁用；每类型 `paramVersion>0` + live 证据 + CCB | FZ-05 |
| C6 | fault status vs last-healthy | `status!=0` 失败；最后成功几何仍可被质量属性读取；无稳定原因/修复 UX | faulted 持久；last-healthy 仅显示、不作为 current/下游；稳定原因码/C+ 修复 | FZ-04/FZ-07 |
| C7 | 一组 undo vs autosave push | native undo 与 OpLog 两套；20s push 清空 native undo（X-15） | operation group 唯一用户 undo；native tx 物理通道；push forward-revert/re-anchor；X-15 登记 | FZ-06 |
| C8 | v1 默认 vs v2-only 目标 | v1 仍是产品默认；v2 默认 off；C5 未启动 | 架构冻结不要求删除 v1；v2 逐族翻转、默认 off；C5 单独 HITL/CCB | 全包 |
| C9 | UI 手写表单 vs manifest | FeatureDialog 8.5k 行 + 专用对话框；manifest 未驱动表单 | UI 只读 descriptor/form model；legacy 表单冻结；每类型迁移 | FZ-05 |
| C10 | 读路径 rebuild/write | 根规范要求读 API 不触发 rebuild/写；产品路径需验证 | 树/诊断/ports 读取零 rebuild/零写；冷开确定；作为 FZ-08 验收 | FZ-08 |

> 统一原则：**一个语义只能有一个 canonical 文档 + 一个执行点 + 一个读面**。
> 任何“不同模块各自解释同一字段”的现状都必须在对应 FZ 退出前消除。

---

## 6. 架构一致性垂直切片（只定义，不实现）

> 本节不是开工授权；它定义“架构冻结后用哪个最小切片证明架构”的验收对象。
> 在 FZ-01..FZ-07 未批准前，不得以本切片为名启动新特征族实现。

### 6.1 切片目标

用**最小特征集合**证明：

1. 草图 v2 → 特征消费 → 历史树 → ports → 编辑/修复 → preview/commit →
   undo → 冷开，全部走同一架构；
2. 不是证明某个特征族的功能完整性；
3. 不新增第二套树/ports/undo/表单/执行器。

### 6.2 建议切片 A：单输出主链

- v2 草图（两个闭合 Region）→ Extrude 消费其中一个 Region；
- 树返回 typed rows（feature/sketch/plane/variable 子集）+ rowId/
  historyPosition/treeIndex/status/inputs/outputs/ports；
- 修改草图（尺寸/关系）→ 下游特征按身份重算或显式 fault，不静默改指；
- 打开修复入口：显示 stale 原因、显式 re-pin/重选、一次 updateParams、
  一次 undo；
- preview 与 commit 同一 planDigest；preview 零写；stale commit 拒绝；
- 失败/取消零写；冷开 row/port/undo 状态一致；
- 全程默认 off/test-only，使用隔离真栈。

### 6.3 建议切片 B：多输出/端口

- Split 双侧或 Mirror new-body 产生两个显式 body ports；
- 两个下游特征分别消费两个端口；
- 树/body/parts 投影正确；编辑/undo/冷开后端口/目标不变；
- 失败不得半输出；非 active 端口不可消费；
- 不要求 F-14 全量（Pattern/Boolean keep-tools/Composite 后置）。

### 6.4 验收证据等级（不含产品启用）

- **E0/E1**：shared 契约/纯函数/schema 单测；
- **E2**：StandaloneDb/真实 handler/隔离真栈 RPC；
- **E3**：Onshape live 1:1（树/端口/修复/预览的 UI 行为；未采集则
  `blocked-evidence`，不得用 Help/FreeCAD 代替）；
- **E4/E5**：内核/求解器真栈、undo/冷开/失败零写；
- **E6**：性能基线（数值待 Owner 批准；本包不写数字）。

### 6.5 切片退出判据

- 树读取不含第二套身份/端口/状态事实；
- 一次用户动作=一次 undo，且 journal/receipt 可回读；
- preview/commit 同 planDigest，preview 零写，stale 拒绝；
- fault/修复/冷开/undo/redo 有真栈证据；
- 无第二执行器/第二树/第二 ports/第二表单；
- **仍未 product-ready、未 accepted、未 1:1、未 CCB、未改变 Gate**。

---

## 7. 推荐执行顺序（架构优先）

### 7.1 阶段 AF-0：评审与裁决（不写功能代码）

> 可直接签的逐项决议草案见
> `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
> （Proposed/Unsigned；仍不构成批准）。
>
> **2026-12-11 进展（不改变本包 Proposed 状态）**：Owner 已对 8/8 项
> （FZ-01..FZ-08）选择“按推荐解批准”，记录见
> `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`、
> `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`、
> `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md` 与
> `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`；AF-1 的
> 8 份 WP 提案、两轮审计与验证已汇总为
> `docs/architecture/AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
> 与 `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`（设计冻结
> 工作基线）。当前设计基线 R1 已固定 DB-01..DB-08 与 D1–D8 默认，但**正式
> contract freeze 尚未签收**；S7 类型附录、C+ AIRR 文档级对齐与 DQ-18
> anchor-only 默认仍需 S7 Owner/ARB、CCB、C+ AIRR Owner 的独立记录与
> freeze/bundle 登记。这些记录只批准架构方向，不批准 AIRR/ADR、不替代
> ARB/CCB、不是实现授权。

按下面顺序开评审；可并行准备材料，但不得跳过前置：

1. **FZ-01 + FZ-02 + FZ-03 + FZ-06**：执行/历史/ports/undo 是平台主干；
   先解 DQ-14、DQ-16、DQ-18（若与 S5-04 相关）、DQ-26、DQ-03 的依赖。
2. **FZ-04 + FZ-07**：身份/修复/编辑生命周期；先解 DQ-33 与 C+ AIRR；
   依赖 DQ-06/13 的 Region 身份/lineage。
3. **FZ-05**：manifest/表单/命令；依赖 DQ-18/19 与 S7 ADR；与 FZ-02 的树
   descriptor 同源。
4. **FZ-08**：数据/版本/会话；可在 AF-1/AF-2 期间并行决策，但在产品启用/
   多用户/版本声明前必须退出。
5. **契约列车**：DQ-01/DQ-02 的 1.90 签收/配对发布是任何跨仓 additive
   字段进入产品前的 CCB 门；1.90 冻结后一律 1.91，不得私扩。

### 7.2 阶段 AF-1：契约冻结（仍不实现特征族）

- 把 FZ-01..FZ-07 的已决项写入 canonical 文档/冻结矩阵/AIRR/ADR；
- 明确 shared 导出面、RPC additive 字段、版本号、旧客户端兼容矩阵；
- 明确每个语义的 canonical resolver/execute/read 点；
- 更新 `INTERFACE-FREEZE-MATRIX.md`、`EXCEPTIONS.md`、能力账本口径
  （只做机械一致性，不伪造 full）；
- 不新增 product default；所有 v2 flag 保持 off。

### 7.3 阶段 AF-2：架构一致性切片（test-only/默认 off）

- 按 §6 的切片 A/B 做真栈验证；
- 所有新行为默认 off；不注册产品入口；不改变 v1 默认；
- 每片有零写/失败/undo/冷开/负例证据；
- 不使用 jsdom-only 宣称完成；涉及 iModel/RPC/tool transaction 的必须有
  真栈 e2e；
- 不宣称 1:1/full/product-ready。

### 7.4 阶段 AF-3：特征族逐步实现

只有在 AF-1 退出 + AF-2 证据通过后才开始：

- 每个特征族按 manifest 定义（params/schema/ports/form）实现；
- 复用同一 evaluator/ports/undo/repair；
- 默认 off；逐族 W0 live + 真栈 UI + CCB；
- 不允许在特征族实现中反向修改 FZ 契约；发现缺口先回 AF-0/AF-1。

### 7.5 与现有 DQ 批次的对应

| 本包项 | 主要 DQ | 说明 |
|---|---|---|
| FZ-01 | DQ-14、DQ-16 | D-R5 范围、S2-05/06 AIRR；执行权威与 plan |
| FZ-02 | DQ-14、DQ-16 | 树/编辑 schema/rollback/status；S2-01/03/04 AIRR 另需 Owner 批 |
| FZ-03 | DQ-14、DQ-26 | ports/多输出、X-33 FeaturePort |
| FZ-04 | DQ-33（+DQ-06/13） | RegionRef re-pin/修复；relations/merge 身份 |
| FZ-05 | DQ-18、DQ-19 | S5-04 additive RPC、S7 UI/表单 |
| FZ-06 | DQ-03、DQ-16 | one-undo 时点、preview/undo AIRR |
| FZ-07 | DQ-33（+DQ-03/16） | C+ 修复、fault/编辑生命周期 |
| FZ-08 | DQ-20、DQ-21 | C4/C5、数据/版本/会话边界（产品化前） |

> DQ 编号是既有队列的权威索引；本包不新增 DQ，不改变其状态。若评审决定
> 需要新的 ADR/AIRR，应在对应 DQ 下另立文件，而不是修改本包冒充批准。

---

## 8. FreeCAD 与 Onshape 的边界（防止架构引用误用）

本包沿用现有 AIRR/ADR 的边界：

- **Onshape live 是唯一验收规范**；Help 语料只是补充，不是 live 证据。
- **FreeCAD 只作实现/交互参考**：Body Group、Tip、`claimChildren`、
  `treeRank`、`Suppressed`、`Body::insertObject/removeObject`、
  `MoveFeatureInTree`、booked transaction、PreviewShape 等只用于理解
  交互/工程模式。
- **不复制 FreeCAD 代码/文案/默认/GeoId/Group 语义**；FreeCAD 的
  “Tip 之后仍全量重算/显示”、单侧 split、无 new-body mirror、桌面单用户/
  无 changeset/push 清 undo 等缺口**不是规范**。
- 本包的任何“参考 FreeCAD”表述都不构成对 FreeCAD 语义的采纳；最终以
  Onshape live + 本仓契约/证据为准。

---

## 9. 评审检查表（每项逐条打勾）

对每个 FZ 项，评审人应回答：

- [ ] 是否明确了**唯一权威**（执行/树/ports/身份/undo/表单），没有第二套？
- [ ] 是否明确了**身份 vs 显示顺序/数组下标/行号**的分离？
- [ ] 是否明确了 **fail-closed/零写/失败 receipt**，没有假成功/no-op？
- [ ] 是否明确了 **legacy 兼容窗口**（旧客户端/旧文档/旧 `FeatureTreeEntry`/
      `orderKey`/单输出），不批量改写、不静默改指？
- [ ] 是否明确了 **版本/CCB/双端发布** 的路径（1.90 冻结后一律 1.91）？
- [ ] 是否明确了 **证据等级**（E0–E6），且不把 schema/参考模型/Help/FreeCAD
      当产品证据？
- [ ] 是否明确了 **默认 off/逐族启用/回滚开关**，未把默认 off 当完成？
- [ ] 是否仍保持 **Gate 不变**（G0 NO-GO、G1 formal 0/15、G2 未冻结、
      G3 未开始、Stage 1 未启动、无 release）？
- [ ] 是否没有把本包/推荐/评审意见写成 Owner/ARB/CCB 的同意？

---

## 10. 空白裁决记录模板（不得预填）

> 仅为未来会议记录提供格式。当前**无任何签字、无任何同意**。任何签字必须
> 落在独立文件（Owner 决定记录 / ARB 签字页 / CCB 记录 / Legal 意见），
> 不得在本包上补签冒充。

| 冻结项 | 决定（同意/拒绝/条件批准/拆分/暂缓） | 条件 | 签字主体 | 日期 | 记录文件 |
|---|---|---|---|---|---|
| FZ-01 |  |  | Owner/ARB |  |  |
| FZ-02 |  |  | Owner/ARB/CCB |  |  |
| FZ-03 |  |  | Owner/ARB/CCB |  |  |
| FZ-04 |  |  | Owner/ARB/CCB |  |  |
| FZ-05 |  |  | Owner/ARB/CCB |  |  |
| FZ-06 |  |  | Owner/CCB |  |  |
| FZ-07 |  |  | Owner/ARB |  |  |
| FZ-08 |  |  | Owner/ARB/CCB |  |  |

---

## 11. 不宣称

- 本文件不是批准、签字、CCB/ARB 记录、AIRR/ADR 裁决、实现授权或证据。
- 不宣称任何 FZ 项已冻结/已批准/已实现；不宣称任何推荐已成为决定。
- 不宣称任何 R-任务已解锁/完成；不宣称任何能力 full/1:1/产品启用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/
  脱敏事实。

---

## 12. 依据与锚点

- 开发规则：`docs/DEVELOPMENT-RULES.md`；根 `CLAUDE.md`；
  `luban-cad/CLAUDE.md`。
- 决策/执行视图：`docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`、
  `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`、
  `docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`。
- 冲突决策：`docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`。
- 历史/undo：`docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`、
  `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`、
  `luban-cad/packages/shared/src/modeling/history-contract.ts`。
- S2 AIRRs：
  `docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md`。
- S2 schema 证据：
  `docs/architecture/S2-01-HISTORY-SCHEMA-EVIDENCE-2026-12-09.md`、
  `S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md`、
  `S2-03-HISTORY-EDIT-SCHEMA-EVIDENCE-2026-12-10.md`、
  `S2-04-HISTORY-STATE-SCHEMA-EVIDENCE-2026-12-10.md`、
  `S2-05-HISTORY-PREVIEW-SCHEMA-EVIDENCE-2026-12-10.md`、
  `S2-06-HISTORY-UNDO-GROUP-SCHEMA-EVIDENCE-2026-12-10.md`。
- 身份/RegionRef：
  `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`、
  `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`、
  `luban-cad/packages/shared/src/modeling/identity.ts`、
  `identity-lifecycle.ts`、`sketch-ir.ts`。
- Manifest/表单/UI：
  `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`、
  `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`、
  `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`、
  `feature-params-schema.ts`、`feature-definition-v1.ts`。
- 输出端口 interim：`docs/architecture/EXCEPTIONS.md` X-33；
  `S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md`。
- 产品树/现状：
  `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`。
- 证据口径：`docs/architecture/PHASE-1A-TEST-AND-EVIDENCE-MATRIX-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md`。

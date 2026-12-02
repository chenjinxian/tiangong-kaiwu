# ADR-G2-05：历史有序特征图、端口与 EDE 存储边界

> 状态：**Proposed under P1 route validation 2026-11-30；不是 ARB 签字、不是冻结、不是实现授权。**
> 日期：2026-11-30
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §2.1–§2.5/§3.3、
> `STAGE-0-DECISION-REGISTER-2026-12.md` D11/D20、`ADR-G2-01-feature-manifest.md`、
> `ADR-G2-02-output-topology-selection.md`、`ADR-G2-04-session-command-undo-ownership.md`、
> `AIRR-2026-12-SKETCH-REGION-IDENTITY.md`。
> 影响面：shared Feature/Graph DTO、后端 L2 planner/cache/writeback、BIS schema、
> 前端 Feature list/Parts list、C3/C7 undo、pattern/mirror、config/fault。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **EDE 不是特征执行器。** `ElementDrivesElement` 是元素级、同步、save-time 的
   变更传播机制；没有 ports、cache、config、cursor、suppression、异步 kernel 求值。
   Stage 0 S1/S3 证明：回调会越过 rollback cursor 和 suppressed 节点，必须由应用层
   写门控；回调异常被吞、cycle 失败会 poison session，必须由 L2 把传播失败视为
   session-fatal。EDE 只能作为关系存储/粗粒度通知，不能承载 Onshape 级求值。
2. **当前树是扁平线性链。** `FeatureTreeEntry` 只有
   `id/featureType/orderKey/suppressed/status/params/name`；没有 ports、outputs、
   history position、instance、part/body、config/fault。`orderKey` 只适合尾部追加，
   不能表达 insert-at-cursor、rollback、reorder、pattern feature-set 顺序。
3. **当前执行是 tail-only/单输出。** 特征求值以线性链和单一几何结果为中心；
   split/boolean/pattern 的隐藏依赖、两侧 ports、下游多消费者没有持久契约。
4. **Stage 0 原型已验证方向，但不是产品 schema。** S2 证明 feature-level EDE +
   JSON metadata 不能支持任意并行/逐边通知；owned port elements 可精确重建、
   逐边删除/级联，但成本约为 metadata 方案的 2–9 倍。S7/S8/S9 的临时 BIS schema
   证明 history/port/instance/Part/Config/fault 语义可实现；该 schema 不得冻结。

## 2. 决策

### 2.1 L2 拥有历史有序 DAG

- 特征列表顺序是**语义**：pattern/mirror 按 feature-list order 应用；insert 相对
  rollback cursor；rollback 是前缀；Final 是全链。不能把特征图当作可任意重排的
  拓扑排序。
- 每条 feature 持久 `historyPosition`（或等价的单调历史序）。依赖边用于合法性、
  cycle 检测、脏闭包和 display，不用于任意拓扑重排执行。
- L2 planner 负责：active prefix 执行、cursor、insert/delete/reorder、suppression、
  Final preview、dirty closure、per-port cache、fault/repair、config 选择。
- forward edge（source 在 target 之后）和 self edge 必须由应用层 validator 拒绝；
  EDE 本身不提供 history 方向约束。

### 2.2 端口模型：feature-owned port elements + port EDE

- canonical 图由 `LubanPort`（owned by feature）和
  `LubanPortDrivesPort`（port→port EDE）组成；feature-level edge+metadata 不是
  canonical。
- 每个 feature 声明输出 ports（至少 `main` legacy port）和输入 ports；同一
  feature 的 ports 由 `ElementOwnsChildElements` 级联删除。
- 同一 source/target port pair 的重复 EDE 拒绝；任意 multiplicity 由不同 port
  元素表达。单 producer/单 consumer 规则由 L2 校验，不依赖 native unique/FK。
- 端口图从 port ownership + history positions 重建；不允许悬挂 port/edge。
- feature-level metadata 可用于显示/兼容，但不得成为下游身份或执行依据。

### 2.3 实例、Part、Body、Config、Fault 是 Phase 1 一等对象

- `LubanFeatureInstance`：pattern/mirror 实例持久身份、index、skipped、seed 顺序；
  skip 不是删除；feature-set 按 feature-list order 选择。
- `LubanPart`/`LubanBody`：Part 至少 name/material/appearance/body identity；
  body 有 created/consumed/kept 生命周期。Part Number/Revision/state 与 D1 的
  冲突必须由 owner 修订 D1 或从 Phase 1 移除。
- `LubanConfigOverlay/Value`：单棵树 + config overlay；不是 per-config 树；
  overlay 引用未被 feature-owned 的 target，删除 feature 必须执行显式 cleanup
  policy（否则会留下 orphan config value）。
- fault/repair：active/failed/missing-ref/rollback-only/suppressed 等状态、last
  healthy geometry、release blocker 必须持久化；释放阻断不能被前端静默忽略。

### 2.4 EDE 回调只做通知/存储，不做主执行

- L2 在执行前根据 cursor/suppression/config 决定允许写哪些节点；EDE 回调不得
  直接调用 kernel/写 cursor 外节点。
- EDE propagation 异常、cycle poison 视为 session-fatal；由应用层 fault/repair
  记录处理，不把 EDE 异常当成普通业务失败继续写。
- 任何 pull/apply 完成后必须由 L2 重新计算 derived state；不得假设 rebase 的
  EDE 回调已产生一致几何（S5 冲突 rebase 已证）。
- EDE 只保证存储/通知；不保证顺序执行的业务语义、config 语义或 cache 正确性。

## 3. 执行与缓存语义（与 D20 配合）

- 一次用户操作 = 一个应用层 operation group；包含所有 EDE indirect writes，
  失败/空组有明确语义；一组对应一次 undo/redo。
- cache key 必须含 feature/port、params hash、config、suppression、
  kernel/solver id/version、tolerance/seed、revision；缓存失效必须覆盖 pull/rebase。
- preview 零写；Final preview 与 committed 结果必须可区分。
- push 边界诚实：native `startCreateChangeset` 会清 undo，产品只能定义
  forward-revert/new-version 语义，不得冒充 native undo。

## 4. 方案比较与理由

| 方案 | 结论 | 原因 |
|---|---|---|
| 任意拓扑 DAG 执行 | 拒绝 | 丢失 history order，pattern/insert/rollback/Final 语义错误 |
| 只用 feature-level metadata | 拒绝为 canonical | 同 pair 并行边被 unique index 拒绝；逐边删除不触发 `onDeletedDependency`；无法表达任意 multiplicity |
| owned port elements + port EDE | 采用 | 精确重建、逐边删除/通知、owner 级联；成本可测，需规模预算 |
| EDE 作为主执行器 | 拒绝 | 同步、无 ports/cache/config/cursor；回调越过 cursor；失败 poison |
| 单树 + config overlay | 采用 | 避免 per-config 树和身份爆炸；cache key 可隔离 |
| per-config 树 | 拒绝 | 重复身份、迁移和 undo 复杂度不可接受 |

**成本事实（S2）**：200 feature/1,000 逻辑边，feature metadata ~125ms vs owned
ports ~1,149ms（985 EDE）；更大规模仅有早期 benchtop 观察，未入 manifest。
该成本必须在 L2 规模预算/p95 门槛中显式评估，不能只看语义通过。

## 5. 后果

### 正面

- pattern/mirror、split、boolean 多输出、多消费者、rollback/insert/reorder 有
  统一图语义；下游不再依赖隐藏边/尾追加。
- 端口所有权与级联删除可避免 orphan；EDE 只承担存储/通知，故障域可控。
- config/fault/instance/Part 的 Phase 1 数据模型一次定义，避免第二次迁移。

### 负面/风险

- port elements 行数/写入/查询成本显著高于 feature metadata；需要多输出/大图
  规模预算和可能的批处理/缓存优化。
- 产品 schema 尚未冻结；S7/S8/S9 是 temp prototype，基类/几何映射/cleanup
  policy/ARB 签字未完成。
- EDE 的 session-fatal/poison 行为要求 L2 有清晰恢复/重开策略。
- Part Number/Revision/state 与 D1 冲突未决；config overlay 删除 feature 的
  cleanup policy 未定。

## 6. 证据

- EDE S1/S2/S3/S5/S6/S7/S8/S9（temp StandaloneDb；manifest
  `STAGE0B-EVIDENCE-MANIFEST.txt` 存于仓外受控证据库 `stage0-20261201`，
  SHA-256 `b8dde77f...fc17013`）。
- W4/C3/C7 undo/cache 证据；S5 本地 rebase+幂等（+HubMock outer pull）；
  S6 read-only + temp 7 入口写/import；S3/S7/S8 temp L2 gate 5/5；产品/真实几何/
  cycle 预检仍 open。
- 本 ADR 的结论不依赖私有源码；临时 schema 不是产品 schema。

## 7. 未决 owner/ARB 事项

- U4 端口 schema/ARB 签字；U5 instance/Part/body/composite/boolean 边界；
  U6 config overlay/cleanup/release identity；U7 undo/push/跨 push；
  U10 EDE gating/pull；U3 Part metadata 与 D1；U11 文档/stage map owner。
- schema/port/ABI 冻结必须在 Stage 0b 出口且 owner/ARB 签字后进行。

## 8. 不宣称

- 不宣称 EDE 可作为特征执行器；不宣称拓扑排序可替代历史顺序；
- 不宣称当前实现已支持任意特征树编辑/按需重建；
- 不宣称 S7/S8/S9 原型是冻结 schema 或工业数据管理；
- 不勾 G0/G1/G2/G3；不替代 owner/ARB/法务签字。

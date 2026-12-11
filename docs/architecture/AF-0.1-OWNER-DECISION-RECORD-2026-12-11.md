# AF-0.1 Owner 决定记录（FZ-01 / FZ-02 / FZ-03 / FZ-06）

> **状态：Owner 方向决定已记录（2026-12-11，对话记录）。不是独立 ARB 意见、
> 不是 CCB 签收、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 本记录只记录 Owner 对 AF-0.1 四项架构方向的选择：按推荐解 A 批准。
> 具体实现、RPC/schema 冻结、AIRR/ADR 签收、CCB 版本列车、产品启用与
> 真栈证据仍按各自流程另行完成。任何“已实现/已冻结/可用/1:1/full”的宣称
> 都不能引用本记录。
>
> 日期：2026-12-11
> 记录来源：本会话 Owner 对 AF-0.1 裁决问题的明确选择
> “全部按推荐解批准（Recommended）”；记录人按既有治理格式落档。
> 依据：
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01..DQ-33）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 决定摘要

Owner 于 2026-12-11 明确选择：**AF-0.1 四项（FZ-01/FZ-02/FZ-03/FZ-06）
全部按推荐解 A 批准**。

| 决议 | 主题 | Owner 选择 | 记录状态 |
|---|---|---|---|
| D-FZ-01 | 执行权威与执行顺序 | **A（推荐解）** | 已记录 Owner 方向批准 |
| D-FZ-02 | 历史树 DTO 与历史编辑 | **A（推荐解）** | 已记录 Owner 方向批准 |
| D-FZ-03 | Ports / 多输出 / outputRevision | **A（推荐解）** | 已记录 Owner 方向批准 |
| D-FZ-06 | Preview=commit / Undo Group / 事务 | **A（推荐解）** | 已记录 Owner 方向批准 |

> 这四项是**架构方向批准**，不是四项 AIRR/ADR 的正式批准，也不是实现开工
> 授权。下面逐项写明边界。

---

## 1. 逐项决定

### 1.1 D-FZ-01 执行权威与执行顺序

**Owner 决定（2026-12-11）**：批准 FZ-01 推荐解 A。

内容边界：

1. 唯一参数化执行权威是单一 ordered-history evaluator；Phase 1 过渡期在私有
   modeling-server，目标为 geometry-service；二者共享同一
   `ExecutionPlan`/`planDigest` 契约方向。
2. EDE 仅作为可选存储/通知适配器，不执行 feature/op，不决定 dirty/cursor/
   undo/cache 有效性。
3. DAG 仅做依赖合法性、cycle、前向边、dirty 传播与失效，不替代
   `historyPosition` 执行顺序。
4. legacy/单链/隐式 cache 只能作为显式 compatibility adapter，默认 off 或
   只读，不得获得第二套执行/dirty/undo 权威。
5. 任何第二执行器、EDE 执行路径、DAG 拓扑重排不批准。

**仍未完成（不因本记录而完成）**：

- `ExecutionPlan`/`planDigest` 的具体契约归属与形状；
- 私有 modeling-server/geometry-service 的实现与迁移；
- ADR-MAP-08 的 contract draft/not-run 状态仍不变；
- 任何 RPC/schema/产品行为。

### 1.2 D-FZ-02 历史树 DTO 与历史编辑

**Owner 决定（2026-12-11）**：批准 FZ-02 推荐解 A。

内容边界：

1. `HistoryRow` 是唯一树事实；`FeatureTreeEntry` 仅作为 legacy read
   adapter/兼容投影，不再新增字段语义。
2. `historyPosition` 是语义执行序；`treeIndex` 只做显示投影；`rowId` 是
   不透明文档作用域身份，不得由位置/数组下标/`FeatureTreeEntry.id`/
   `ECInstanceId` 派生。
3. 首切片 rowKind 为 feature/sketch/plane/variable；其余 5 类显式 deferred，
   不静默丢弃。
4. 历史编辑按 S2-03 方向：任意合法 insert、delete 有消费者默认拒收/显式
   cascade、reorder 依赖仍向后、rollback cursor/Final/paused 语义。
5. suppression/fault/pending/rollback-clipped 状态优先级冻结为
   `rollback-clipped > suppressed > faulted > pending > active`。
6. 旧 `orderKey` 仅在唯一全序时映射到 `historyPosition`；否则
   `legacy-unresolved` + 显式重排/重选，禁止静默猜测。
7. 不新增第二棵树、第二套 ports 或第二套执行顺序。

**仍未完成（不因本记录而完成）**：

- S2-01 / S2-03 / S2-04 AIRR 仍为 Draft/Pending，**未因本记录而批准**；
  须由 Owner 另行批准；
- 树读取 DTO/RPC additive 方案仍须 CCB 批准；
- 旧 `FeatureTreeEntry`/`orderKey` 兼容窗口仍须写入冻结矩阵；
- insert/delete/reorder/rollback/Final/paused 的实现与真栈证据仍未做。

### 1.3 D-FZ-03 Ports / 多输出 / outputRevision

**Owner 决定（2026-12-11）**：批准 FZ-03 推荐解 A，包括 D-R5 范围方向：
**Split 双侧 + Mirror new-body 先行，F-14 全量后置**。

内容边界：

1. 先做两个垂直切片：Split 双侧、Mirror new-body；F-14 全量后置。
2. 单输出读时合成 legacy `main`；多输出必须显式声明每个 output port，
   允许零个或一个 `main`；零 `main` 不等于默认输出。
3. `OutputRef`/`BodyId`/`PartId` 采用 D-08 B 的 canonical 类型 + 显式包装；
   `outputRevision` 是 revision pin，不参与身份比较；数组下标/ECInstanceId/
   body 序号永远不是身份。
4. 每端口独立 cache/writeback；单生产者；非 active 端口不得暴露 valid
   output；禁止隐藏 cache 读。
5. X-33：先批准 FeaturePort/OutputRevision schema ADR 与迁移窗口，再迁移
   interim `DocumentIdentity.jsonProperties`；迁移前不宣称严格 FeaturePort/
   多 output port 完成。
6. 不新增第二套 ports/输出事实源。

**仍未完成/未授权（不因本记录而完成）**：

- DQ-14 的正式决策记录与 CCB/ARB 签收仍按队列另行出具；本记录只记录 Owner
  对 FZ-03 范围方向（D-R5 推荐 A）的选择，**不冒充 CCB/ARB 签收**；
- DQ-26 的 FeaturePort schema ADR 仍须起草/评审/批准；本记录不批准该 ADR；
- S2-02 AIRR 仍为 Draft/Pending，**未因本记录而批准**；
- Split/Mirror 执行、X-33 迁移、F-14 全量均未实现、未启用。

### 1.4 D-FZ-06 Preview=commit / Undo Group / 事务

**Owner 决定（2026-12-11）**：批准 FZ-06 推荐解 A。

内容边界：

1. preview 与 commit 共享同一 validate→plan，返回同一 canonical `planDigest`；
   preview 零副作用；commit 携带 expected digest，stale/不同 plan 在执行前
   拒绝并零写。
2. 用户可见 undo 权威唯一为 operation group/CommandJournal；native
   `BriefcaseTxns` 降为物理事务通道；一组可含多个物理事务，但一次用户动作
   恰好一个 undo 项。
3. FeatureOp/草图 v2/直改/树操作/变量共享同一组语义；失败/取消零变更、
   无半成功、无孤儿输出。
4. opId/baseRevision/groupId/actor/idempotency/receipt 进入 additive 命令
   信封；重试不得重复插入/输出。
5. push/autosave 边界显式（forward-revert 或 re-anchor），禁止静默破坏
   undo；X-15 登记并按期关闭。
6. preview/Final/内部迁移/rebuild 不进用户 undo；undo 恢复 ID/输出/状态。
7. one-undo 当前保持 off；在 output enforce 的产品启用批次默认 on。

**仍未完成/未授权（不因本记录而完成）**：

- S2-05 / S2-06 AIRR 仍为 Draft/Pending，**未因本记录而批准**；
- DQ-03 的正式默认值/时点记录、DQ-16 的正式 AIRR 批准仍按队列另行出具；
- FeatureOp envelope/planDigest/receipt/undo 组的 RPC/schema 未冻结；
- one-undo 未启用；CommandJournal/OpLog 产品接线未做；X-15 仍开放。

---

## 2. 本记录授权了什么

仅授权进入 **AF-1 文档/契约冻结准备**：

- 为 D-FZ-01/02/03/06 建立独立的 AF-1 契约冻结清单/提案；
- 把已批准的架构方向写入 canonical 文档的**提案**（不直接改冻结接口）；
- 准备 shared/RPC/schema 的 additive 提案、版本列车（1.90 冻结后一律 1.91）
  与旧客户端兼容矩阵；
- 更新文档索引、决策记录、冻结包状态说明；
- 准备 AF-2 垂直切片的评审材料（不实现、不启用）。

## 3. 本记录没有授权什么

- 没有授权写任何功能代码、测试、RPC、schema、迁移或产品 UI；
- 没有批准 S2-01/02/03/04/05/06 AIRR、S5-04/S7、C+ 修复 AIRR 或其他
  Draft/Pending 文档；
- 没有替代 ARB/CCB/Legal 的签字；没有冻结任何接口；没有改变任何版本号；
- 没有启用任何 v2 能力/默认值/flag；v1 仍是产品默认；
- 没有改变 Gate/Stage/release/能力账本/W0 accepted；
- 没有授权 checkpoint/version/多用户/HA/DR/迁移/发布。

## 4. 签字记录

| 角色 | 姓名 | 记录 | 日期 | 备注 |
|---|---|---|---|---|
| Owner | chenjinxian | 按推荐解 A 批准 AF-0.1 四项架构方向 | 2026-12-11 | 记录自本会话 Owner 明确选择；非独立 ARB/CCB 意见 |
| ARB | — | 未签 | — | 本记录不产生独立 ARB 签字 |
| CCB | — | 未签 | — | 版本/契约签收仍按 DQ/CCB 流程 |
| Legal | — | 不涉及 | — | 本记录不涉及内核/许可 |

## 5. 后续

1. **AF-0.2**：评审 D-FZ-04（RegionRef/修复）与 D-FZ-07（特征编辑/fault）；
   依赖 DQ-33、C+ AIRR、DQ-06/13。
2. **AF-0.3**：评审 D-FZ-05（manifest/表单/命令）；依赖 DQ-18/19、S7 ADR。
3. **AF-0.4**：评审 D-FZ-08（数据/版本/会话）；依赖 DQ-20/21、R-DATA。
4. AF-0.1 的 AF-1 文档/契约冻结准备可与 AF-0.2–AF-0.4 并行，但不得在
   未完成对应 AIRR/CCB/证据前写功能代码。

## 6. 不宣称

- 本记录不是批准任何 AIRR/ADR、不是 CCB/ARB 签收、不是实现授权或证据。
- 不宣称 FZ-01/02/03/06 已实现/已冻结/已产品化/已 1:1/full。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**

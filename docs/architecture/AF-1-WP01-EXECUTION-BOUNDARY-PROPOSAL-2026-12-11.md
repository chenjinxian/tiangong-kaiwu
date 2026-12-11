# AF-1 WP-01 — 执行契约边界提案（ExecutionPlan / EDE / DAG）

> **状态：Proposed / Pending。本文件不是接口冻结、不是 RPC/schema 变更、
> 不是 ADR/AIRR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-01 的具体提案；
> 所有名字/形状均为建议，最终由 ARB/CCB 决定。
>
> 日期：2026-12-11
> 依据：
> - `AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`（FZ-01 方向已批准）
> - `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`（D-02 A / D-03 A / D-05 A）
> - `ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
> - `AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`（S2-05，Draft/Pending）
> - `luban-cad/packages/shared/src/modeling/history-preview.ts`
> - `luban-cad/packages/shared/src/modeling/history-contract.ts`
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 目标与结论摘要

### 0.1 目标

把 FZ-01 的“单一执行权威”写成可评审的边界，明确：

1. 谁定义/拥有 `ExecutionPlan` 与 `planDigest`；
2. EDE 在什么位置、绝对不能做什么；
3. DAG 在什么位置、绝对不能做什么；
4. 过渡期 modeling-server 与目标 geometry-service 如何共享同一语义；
5. 哪些形状是 shared 契约、哪些必须留在私有执行内部。

### 0.2 建议结论（未批准）

1. **`ExecutionPlan` 是私有 evaluator 的内部执行事实**，不是跨仓 RPC DTO；
   shared 只暴露经过评审的 preview/commit 读面（S2-05）与结果 envelope。
2. **唯一执行顺序 = historyPosition**；DAG 只做依赖合法性/cycle/前向边/
   dirty/失效（唯一的 dirty 计算权威）；evaluator 只按 historyPosition
   消费 DAG 的 dirty 集合；EDE 仅存储/通知。
3. **`planDigest` 是执行计划的内容摘要，其 canonical 输入白名单尚未决定**。
   WP-01 建议考虑 base（revision/journalSeq/rowsHash）、有序 rows、S2-05
   实际 intent 词表、FeatureOp payload 与 kernel/solver/config pins，但这不是
   已批准清单：S2-05 现有 `HistoryPreviewPlanV1.planDigest` 的实际输入是
   `{schemaVersion, base, intent, rows, order, summary}`，**不含**
   kernel/solver/config pins，且 `summary` 是输入的一部分。是否扩展 S2-05、
   是否另立更宽的 `FeatureOpPlanV1`、`schemaVersion` 是否 bump，必须由
   CCB/ARB 出具单一决定；WP-01 与 WP-06 引用同一决定，不同输入不得复用
   digest。
4. **过渡期 modeling-server 与目标 geometry-service 共享同一
   `ExecutionPlan` 语义**，以同一 corpus/负例做 conformance；切换另立 ADR。
5. legacy/单链/隐式 cache 只能作为显式 compatibility adapter，默认 off/只读，
   不得获得第二套执行/dirty/undo 权威。

---

## 1. 现状（只读事实）

| 事实 | 位置 | 含义 |
|---|---|---|
| D-02 A：EDE 仅存储/通知 | `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` | EDE 不能执行/决定 dirty/undo |
| D-03 A：history-ordered 执行；DAG 只校验/失效 | 同上；ADR-MAP-08 | 禁止 DAG 拓扑重排 |
| D-05 A：`historyPosition` 是语义执行序 | 同上 | `orderKey`/treeIndex 不决定执行 |
| ADR-MAP-08 已 Owner 批准方向，但 contract draft/not-run | ADR-MAP-08 | 目标契约未产品化 |
| S2-05 已有 internal `HistoryPreviewPlanV1`（base revision/journalSeq/rowsHash、intent、rows、order、summary、planDigest）；`planDigest` 实际输入 = `schemaVersion+base+intent+rows+order+summary`，不含 kernel/solver/config pins | `history-preview.ts` | 可作为 plan/digest 语义参考；未接 RPC/执行；digest 白名单仍待 CCB/ARB |
| S2-06 已有 internal undo group（groupId/owner/base/members/opId/planDigest） | `history-undo-group.ts` | 组/undo 语义参考；未接产品 |
| FeatureOp/preview/commit 当前仍是 legacy 形状；无 opId/planDigest/receipt | `LubanFeatureRpcInterface.ts` | 需 additive 信封/结果（WP-06） |

---

## 2. 建议的执行边界

### 2.1 `ExecutionPlan` 归属

**建议**：`ExecutionPlanV1` 是**私有 evaluator 内部类型**（modeling-server
过渡期，未来 geometry-service），不属于 shared 导出面，也不作为 RPC DTO。

理由：

- 它包含执行内部细节（带 pin 的 rows、由 DAG 计算并由 evaluator 按
  `historyPosition` 消费的 dirty/affected 集合、cache key、kernel/solver
  版本、私有 body 写回策略），公开会成为第二套跨仓语义；
- shared 只需要稳定的**读面/结果**（preview plan/receipt、history tree read、
  FeatureOp result envelope），由 WP-02/WP-06 定义；
- 过渡期 MS 与目标 GS 应共享同一**语义**，而不是共享私有实现类型。

### 2.2 建议的计划输入（语义级）

```text
ExecutionPlanInputV1 (private)
  base: revision + journalSeq + rowsHash
  rows: ordered HistoryRow[] (historyPosition)
  intent: insert/delete/reorder/rollback-clip/suppress/unsuppress/
          set-fault/clear-fault/set-pending/clear-pending
          （S2-05 `HistoryPreviewIntentInputV1` 的实际词表）
  FeatureOp payload: params/refs/ports（与 S2-05 intent 的映射由 CCB/ARB 决定）
  paramsEnvelope: paramsVersion/paramsDigest (where applicable)
  pins: kernelId/version, solverId/version, configContext, schema versions
  expectedPlanDigest?: digest (commit only)
```

- 以上是 WP-01 的执行输入**提案**，不是已批准的 canonical 清单。S2-05 现有
  `HistoryPreviewPlanV1.planDigest` 的实际输入是
  `{schemaVersion, base, intent, rows, order, summary}`（`history-preview.ts`
  的 `planDigestOf`）：**不含** kernel/solver/config pins，也不含独立的
  `paramsEnvelope`；`summary` 是输入的一部分。
- pins/params 是否进入同一 digest、是否另立更宽的 `FeatureOpPlanV1`、
  `schemaVersion` 是否 bump，必须由 CCB/ARB 出具单一决定；本文件与 WP-06
  引用同一决定，不各自保留不同推荐。
- 任何进入最终 canonical 白名单的输入发生变化，都不得复用 digest；在白名单
  决定前，本文件不把 pins/paramsEnvelope 当作已包含在 S2-05 digest 中。
- `rowsHash`/`planDigest` 由 canonical JSON/hash 生成；preview 与 commit 必须
  用同一构建/校验入口，commit 不接受“重新算一个不同 plan”替代 expected
  digest。

### 2.3 建议的计划输出（语义级）

```text
ExecutionPlanV1 (private)
  planDigest
  ordered evaluated rows
  outputs/ports/status per row (validity/fault/suppressed/rollback)
  dirty/affected 集合（DAG 产出）与按 historyPosition 的重建计划
  warnings/errors/diagnostics
  receipt-ready summary
```

- 失败/部分失败不得以“成功 + status=1 + 旧 body”冒充；
- 非 active 行/端口不得暴露 valid output；last-healthy 只能显示，不能消费；
- 输出写回与 undo/journal 在同一逻辑 operation group/原子边界内（与 WP-06
  协同）；native `BriefcaseTxns` 是物理通道，一组可含多个 native txn
  （ADR-MAP-09 §2.4），不要求一组一个物理事务。

### 2.4 EDE 边界（禁止清单）

EDE **不得**：

- 执行 feature/op 或 kernel；
- 决定 execution cursor/historyPosition；
- 决定 suppression/fault/pending/dirty closure；
- 决定 cache validity 或 output revision；
- 形成第二套 undo 或第二套树；
- 在 save-time 写中绕过 FeatureOp/事务/审计边界。

EDE **可以**：

- 作为可选存储适配器保存/转发已决定的状态；
- 作为通知适配器发出已由 evaluator 决定的事件；
- 在不改变执行语义的前提下提供 read/observer 能力。

### 2.5 DAG 边界（禁止清单）

DAG **不得**：

- 用拓扑排序替代 historyPosition 执行；
- 决定用户可见顺序/rollback/Final；
- 隐藏源边/隐式 cache 读；
- 允许前向边/自边/跨 scope 源。

DAG **必须/可以（dirty 的唯一计算权威）**：

- 校验 producer→consumer 边、cycle、前向边、scope；
- 计算依赖 dirty/affected 集合与失效传播；
- 为 insert/reorder/delete 提供依赖守卫；
- 为 ports/refs 提供单生产者校验。

evaluator 的边界（单一 dirty 权威的消费侧）：

- **必须**只消费 DAG 产出的 dirty/affected 集合，按 `historyPosition` 顺序
  重建/求值；
- **不得**自行推导第二套 dirty，也不得改变 DAG 的依赖/失效语义；
- DAG **不得**重排执行；任何 evaluator 自算 dirty 或 DAG 拓扑执行的路径
  都按架构违规删除，或（如确需过渡）按 §2.6 登记为显式 compatibility
  adapter，且不得获得第二套 dirty/undo 权威。

### 2.6 Compatibility adapter 登记

- 旧单链/多目标特例/隐藏 body 源如果必须保留，登记为显式 adapter；
- **唯一登记处（本提案建议）**：`ADR-MAP-08` 附录的 compatibility-adapter
  registry；若 CCB 最终改判为 `docs/architecture/EXCEPTIONS.md`，也必须只有
  一个清单，另一处只保留指针，禁止两处各自维护。本提案不修改这些文件，
  登记格式由 CCB 最终确定；提案不把登记处留空。
- 每个 adapter 至少记录：id、覆盖范围、开关、默认态（off/只读）、证据、
  退出计划与 owner；
- adapter 只读/默认 off；不得新增写语义；
- adapter 的输出必须映射到 canonical row/port 或显式 `legacy-unresolved`；
- adapter 不得绕过 plan/digest/undo/事务边界（同一逻辑 operation group/
  原子边界，见 §2.3）；
- adapter 不改变版本列车：当前 1.90.0 仍是工作树（CCB 未签字、未发布、
  未启用），“1.90 只减不增”仅在 DQ-01 按推荐签收后才成立；本提案不依赖
  该签收，新增面按 1.91 提案处理。

### 2.7 过渡期 MS → 目标 GS

- 过渡期：私有 modeling-server 的单一 ordered evaluator；
- 目标：geometry-service 的同一语义；
- 二者共享同一 corpus/负例（plan digest、dirty closure、ports、fault、
  rollback、undo 组）；
- 切换条件：conformance 通过、双跑/回滚方案、CCB/ARB 批准；
- **不**在本次提案中实现/切换。

---

## 3. 与 shared 契约的边界

| 层 | 应包含 | 不应包含 |
|---|---|---|
| shared | 评审过的 preview/commit 读面、receipt、error/diagnostic、HistoryRow/OutputRef、ports 读面 | 私有 ExecutionPlan、cache key、kernel 写回细节、私有 body 存储句柄 |
| 私有 evaluator | ExecutionPlan、按 DAG dirty 集合的重建/求值、cache、kernel/solver 调用、写回 | 平台元数据权威、第二套 dirty/ACL/版本/审计 |
| RPC | additive 结果/信封字段（WP-06） | 第二套 plan DTO/第二套执行语义 |
| EDE | 存储/通知适配 | 执行/dirty/undo/cache 权威 |
| DAG | 依赖校验与 dirty/失效（唯一 dirty 权威） | 执行顺序/重排 |

---

## 4. 待 ARB/CCB 决定的问题

1. `ExecutionPlan` 是否确认为私有内部（推荐是），shared 只保留读面/结果？
2. `planDigest` 的 canonical 输入白名单与归属：复用 S2-05 `HistoryPreviewPlanV1`
   （现有输入 = `schemaVersion+base+intent+rows+order+summary`，不含 pins）
   并扩展，还是在 FeatureOp 层另立更宽的 `FeatureOpPlanV1`？CCB/ARB 必须
   出具单一决定（输入白名单、intent 词表、是否含 pins/summary、
   `schemaVersion` 是否 bump）；WP-01 与 WP-06 引用同一决定，不得双 digest
   并存，也不得各自保留不同推荐。
3. base 的 `revision`/`journalSeq`/`rowsHash` 由谁产生、如何验证；冷开/
   不可用 base 的 fail-closed 形状。
4. kernel/solver/config pins 的字段与版本来源；是否进入 planDigest（按 Q2
   的单一决定）以及是否进入 shared result。
5. 如何证明 evaluator 只按 `historyPosition` 消费 DAG 的 dirty/affected
   集合、不重排执行、不自行推导第二套 dirty（harness/负例/corpus 证据）。
6. compatibility adapter 的唯一登记处/开关/证据/退出要求（本提案建议
   `ADR-MAP-08` 附录；CCB 可改判 `EXCEPTIONS`，见 §2.6）。
7. MS→GS conformance corpus 与切换门（本次不实现）。
8. 与 WP-02（history tree read）、WP-06（FeatureOp envelope）的字段边界。

---

## 5. 验收（AF-1 文档级）

- ARB/CCB 记录 `ExecutionPlan` 私有边界、planDigest 单一白名单、EDE/DAG
  禁止清单与 dirty 单一权威（DAG 计算、evaluator 按 `historyPosition` 消费）；
- 与 S2-05/06 AIRR、WP-02、WP-06 的交叉引用一致；
- 不要求实现；AF-2 另立开工授权。

---

## 6. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 实现、不是 ADR/AIRR 批准、不是
  实现授权或证据。
- 不宣称 `ExecutionPlan`/`planDigest` 已存在/已批准/已实现。
- 不宣称 EDE/DAG/geometry-service 已迁移或产品可用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**

---

## 7. 审计响应（2026-12-11）

> 本节只记录对 `AF-1-CONSISTENCY-AUDIT-2026-12-11.md` 中与 WP-01 相关条目
> 的处理，不构成批准、冻结或实现授权。本文件状态仍为 Proposed / Pending。

| AUD | 本文件涉及位置 | 处理 | 状态 |
|---|---|---|---|
| **AUD-05** planDigest 输入范围分叉 | §0.2 #3、§1、§2.2、§4 Q2 | 不再断言 WP-01 的 digest 清单为已批准 canonical；明确 S2-05 `HistoryPreviewPlanV1.planDigest` 的实际输入为 `{schemaVersion, base, intent, rows, order, summary}`、**不含** kernel/solver/config pins、`summary` 属于输入；intent 示例改为 S2-05 实际词表（`rollback-clip`/`set-fault`/`clear-fault`/`set-pending`/`clear-pending` 等）；本文件不再保留与 WP-06/S2-05 不同的推荐，统一引用 CCB/ARB 单一决定。 | **已修正**；canonical 白名单仍待 CCB/ARB 决定 |
| **AUD-12** dirty 归属自相矛盾 | §2.1、§2.5、§3 表、§4 Q5、§5 | 改为单一权威：DAG 计算依赖 dirty/affected 与失效传播；evaluator 只按 `historyPosition` 消费该集合并重建/求值，不得自行推导第二套 dirty，DAG 不得重排执行；Q5 从“由谁计算”改为“如何证明 evaluator 不重排/不自行推导 dirty”。 | **已修正**；正式记录仍待 ARB/CCB |
| **AUD-13** “同一事务边界”措辞 | §2.3 | 改为“同一逻辑 operation group/原子边界”；native `BriefcaseTxns` 是物理通道，一组可含多个 native txn（ADR-MAP-09 §2.4）。 | **已修正**；与 ADR-MAP-09 方向一致，无需新决定 |
| **AUD-14** 与本文件相关项 | §2.6、§4 Q6 | compatibility adapter 指定唯一登记处建议（`ADR-MAP-08` 附录 registry；CCB 可改判 `EXCEPTIONS`，但只能有一个清单，另一处仅保留指针）；“1.90 只减不增”改为条件句“若 DQ-01 按推荐签收则……”，不再当作已生效事实。 | **已修正**；登记处最终位置/格式与 DQ-01 状态仍待 CCB |

**仍待 CCB/ARB 决定（本文件不代答）**：

1. `planDigest` 的 canonical 输入白名单、intent 词表、是否包含 pins/summary、
   是否 bump S2-05 schema 版本，以及是否另立 `FeatureOpPlanV1`（AUD-05）。
2. dirty 单一权威（DAG 计算、evaluator 消费、禁止重排/自算）的正式 ARB/CCB
   记录（AUD-12）。
3. compatibility adapter 唯一登记处的最终位置与条目格式（AUD-14）。
4. DQ-01 的签收状态；本文件只在条件句下引用“1.90 只减不增”，不宣称其已生效
   （AUD-08 相关措辞在本文件的体现）。
5. `ExecutionPlan` 私有边界与 EDE/DAG 禁止清单（§4 Q1–Q6）。

> 本审计响应不改变本文件 Proposed/Pending 状态，不宣称任何条目已批准或
> 已冻结；Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**

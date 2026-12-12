# ADR-FT-01：有序特征历史与特征树编辑语义（冻结包）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Package。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本 ADR 把“特征树 = Part Studio 唯一有序历史”及其编辑语义收口为可冻结的架构决策。**不是 ARB/CCB 签字、不是接口冻结、不是实现授权、不是证据或发布。** 冻结需 ARB/CCB 会签并登记 `INTERFACE-FREEZE-MATRIX.md`。
>
> 关联：`ADR-G2-05`、`ADR-MAP-08`、`AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §3/§12、`TECHNICAL-ARCHITECTURE-2026-12-12.md` §5。

---

## 1. 背景

当前产品树是 v1 flat `FeatureTreeEntry`（`orderKey`/numeric status），没有 `historyPosition`/ports/cursor；rollback 只是 visual/session planner；reorder/delete 语义不完整。目标必须同时满足 Onshape Part Studio 的有序历史语义和云端可验证的事务/版本要求。

---

## 2. 决策

### D-FT01-01 唯一有序历史

- 一个 Part Studio 只有一个 `HistoryRow[]` 历史；UI 树、读 DTO、诊断都是它的投影。
- `historyPosition` 是唯一正整数执行序；insert/delete/reorder 在同一 `EditTxn` 内重编号 `1..N`。
- `treeIndex`/folder 只做显示，不决定执行；`rowId`/feature/sketch 身份不从 position 派生。

### D-FT01-02 DAG 只做依赖与失效

- 依赖边只允许 producer → consumer（backward）；forward/self/cycle 在 plan 阶段拒绝。
- DAG 负责：依赖合法性、cycle、forward ref、dirty 闭包、失效传播、依赖显示。
- **执行严格按 `historyPosition`**；不得用拓扑排序替代历史顺序，不得“为了依赖”自动重排。

### D-FT01-03 Rollback cursor

- `rollbackCursor` 是 `0..N` 的前缀边界，**不是行身份**，与 `historyPosition` 分开。
- `historyPosition > cursor` 的行状态为 `rollback-clipped`；参数/身份/输出记录保留，不删除。
- 插入默认发生在 cursor 位置；插入后 cursor 移到新行之后；被 clip 的后置行保留，roll-forward 后重新参与求值。
- “Final/全链预览”只读，不移动 cursor、不提交草稿、不改 params/顺序。
- cursor 持久化、可 undo、有明确 owner 和版本迁移规则；不得用 suppression 模拟。

### D-FT01-04 行状态与故障

- 状态：`active`、`pending`、`faulted`、`suppressed`、`rollback-clipped`。
- 有效态优先级：`rollback-clipped > suppressed > faulted > pending > active`；外层状态胜出时保留内层诊断。
- 非 active 行不得暴露 valid 输出；active 消费者不得消费非 active/无效输出。
- faulted 行保留 params/身份/诊断；last-healthy 只用于显示，不作为 current output 或下游输入。

### D-FT01-05 编辑操作语义

| 操作 | 决策 |
|---|---|
| Insert | 在 cursor/合法位置插入；分配 row/owner/position/ports；失败零写 |
| Edit params | 校验 schema/引用/依赖；更新 params + dirty 闭包；一个 undo |
| Rename | 只改显示名称元数据；不 re-evaluate；一个 undo |
| Suppress | 显式抑制；下游依赖者级联 `suppressed(cause=cascade)` 或保持合法输入；取消抑制只恢复由该行级联的行；不使用 last-healthy |
| Reorder | 只改 `historyPosition`；校验所有依赖仍 backward；跨依赖拒绝；连续组原子移动 |
| Rollback | 持久 cursor + 前缀执行；插入/roll-forward 语义见 D-FT01-03 |
| Delete | 默认 fail-closed：有下游依赖则拒绝并返回列表；显式级联删除需预览+确认+HITL；保留 tombstone，不重用身份 |
| Copy/paste | 复制子图 + 参数 + 内部引用；新 row/feature/sketch 身份；外部引用不能解析则拒绝；一个 undo |
| Folder/group | 显示容器/抑制范围；不改变执行顺序、不创建第二历史；可持久化 UI 元数据 |
| Dependency repair | 显式 1:1 引用替换；歧义/1:N/N:1 拒绝；不自动 re-pin；一个 undo |
| Direct edit | `directEdit` 行；走标准 EditTools/IPC；参与 ordered history/undo，不是旁路 |

**Suppress 级联矩阵**：

- 每个 `InputSpec` 必须声明 `optional:boolean` 和 `onMissingInput:"fail"|"omit"`。
- 必需输入被抑制 → 消费者 `suppressed(cause=cascade, byRowId)`。
- 可选输入被抑制且 `onMissingInput:"omit"` → 若其余必需输入满足，消费者可保持 active；否则 `faulted(cause=upstream-blocked)`。
- 可选输入被抑制且 `onMissingInput:"fail"` → `faulted(upstream-blocked)`。
- 取消抑制只恢复由该行级联抑制的下游；显式用户抑制不自动恢复。
- **权威归属**：`FeatureDefinition.inputSpecs[]` 是 `optional`/`onMissingInput` 的唯一声明；行级 `InputEdge` 上的同名字段只是解析快照，若与定义冲突 fail-closed，不得成为 override。
- 任何情况不得消费 last-healthy；错误码/状态进入诊断。

### D-FT01-06 求值与事务边界（第一闭环）

- 第一闭环采用**同步原子求值**：validate → plan → savepoint/isolated evaluate → 成功才写行/params/ports/几何/journal；失败回滚零写。
- preview 与 commit 共用同一计划；preview 零写；commit 校验 base/planDigest。
- paused/async regeneration 如启用，必须显式 `pending/faulted` + `evaluationState` receipt + 下游不可用；另行 ADR，不属于第一闭环零写承诺。
- 一次用户动作恰好一个用户可见 undo；operation group/CommandJournal 是协调权威，native txn 只是物理通道。

### D-FT01-07 读路径

- 读树/诊断/版本读取零写、零 rebuild、零 ID 分配、零 journal/undo/push/ACL 变更。
- 旧文档无 canonical base 时 fail-closed；不返回空树/假 base；回填/迁移是独立 HITL。

### D-FT01-08 与既有 ADR 的关系（提议取代/合并）

- `ADR-G2-05`/`ADR-MAP-08` 是既有记录/历史；本 ADR 不自动改写其签字。ARB/CCB 会签时须登记：FT-01 收口目标执行/编辑语义；旧 ADR 在其历史范围内保留。
- **Delete 语义**：FT-01 采用“默认 fail-closed + 显式 HITL 级联”，替代 ADR-MAP-08 的“同组删除或进入 missing-ref fault”作为第一闭环目标；旧文本在未正式取代前仍是历史输入。
- **组原子性**：FT-01/FT-05 第一闭环采用 all-or-nothing；ADR-MAP-09 的 per-op savepoint/reverse compensation 作为后续模式，不进入第一闭环。
- 直接编辑/lineage/repair 的可复用思想保留，但执行权威以 FT-01 为准。

---

## 3. 冻结检查表

- [ ] ARB/CCB 会签本 ADR，并登记冻结矩阵。
- [ ] 与 `ADR-G2-05`/`ADR-MAP-08` 的取代/合并关系写明，不出现两个执行顺序权威。
- [ ] `rollbackCursor`、suppress 级联、delete in-use、reorder 依赖的接口/错误码冻结。
- [ ] 第一闭环与 VS-4 的范围分开；reorder/rollback 不进入 M15 第一闭环。
- [ ] 事务/undo 的 owner、CommandJournal 持久化位置、native txn 边界冻结。
- [ ] suppress 级联/optional/onMissingInput 的 definition-vs-row 冲突测试矩阵冻结（定义权威，行级冲突 fail-closed）。
- [ ] 读路径零写/失败零写测试矩阵冻结。
- [ ] 旧 v1 树/旧数据的兼容/迁移/回滚策略冻结。

## 4. 备选方案

- **纯 DAG 执行**：拒绝；无法表达 Part Studio feature-list 顺序、rollback 前缀、pattern/mirror 顺序。
- **纯线性列表无 DAG**：拒绝；无法做 cycle/forward/dirty 闭包。
- **session-only rollback/planner**：拒绝；不可持久/不可版本/不可 undo，属于假能力。
- **删除即删除 body 几何**：拒绝；必须与历史/undo/引用语义一致。

## 5. 影响与风险

- 影响 `shared` history DTO、backend planner/evaluator/undo、iModel projection、web tree/命令层。
- 最大风险：rollback/suppress/delete 语义不冻结会导致数据模型和 UI 返工；reorder 与依赖图的边界必须一次写清。

## 6. 不宣称

本 ADR 不是批准/冻结/实现/证据/发布；不宣称 reorder/rollback/完整树编辑已实现；不改变 v1 默认、Gate、能力账本或 release。

# ADR-MAP-09：命令、Undo、幂等与协同预留（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting（非独立意见）；不是商业 Gate、不是实现授权。**
> 契约形态：**Contract draft**；验收状态：**Not run**。批准的是架构决策与契约草案，不表示接口已冻结或能力已实现。
> 日期：2026-12-05
> 关联：MAP v2.1（MAP-D7/D18、MAP-I3/I9/I28、WP-10/WP-23、AT-07/AT-22/AT-24）、ADR-MAP-02、ADR-MAP-08（已获 Owner 批准的契约草案）、ADR-G0-10、ADR-G2-04、ADR-G2-08。
> 参考：`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §2.5.2/§2.5.8/§2.5.9；`ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md` §3.6。
> 影响面：FeatureOp/直接编辑/草图命令、application operation journal、BriefcaseTxns、OpLog、push/pull/rebase、Agent retry、会话与写租约、协同事件和注释锚点。
> 本 ADR 只使用公开、脱敏事实；不包含私有路径、密钥、native 构建证据或客户数据。

---

## 1. 背景与约束

1. 当前原生 `BriefcaseTxns` 与参数化 OpLog 是两套物理撤销机制；C7 operation group 仅是 service/RPC 切片，未接普通产品命令、草图和直接编辑，不能据此宣称统一 undo 已完成。
2. 一个逻辑操作可产生多个物理事务，包含特征求值、几何写回和 EDE indirect writes；把“一组=一个 EditTxn”写成硬约束会破坏既有正确语义。
3. `FeatureOp` 缺少统一的 `opId/baseRevision/idempotencyKey/receipt` 闭环，Agent 或客户端重试可能重复写入；慢 GeometryService 结果还可能面对已经推进的会话基线。
4. push/autosave 会清除 native undo；已推送历史不可通过恢复旧 native 事务来“撤销”。pull/rebase 也不能复用旧序号或让旧缓存继续有效。
5. 参数化写、直接编辑和草图编辑必须共享同一用户可见撤销语义。直接编辑还必须以 direct feature record 进入 ordered history，具体历史算法由已获 Owner 批准的 ADR-MAP-08 契约草案承载；本 ADR 不替代其决策。
6. v1 仍是单写者、多读者。协同现在只预留事件、锚点和租约交接契约；presence/comments 的实现被 D1-4 排除，必须另获 Owner 决策。
7. 本决策不得新增第二套模型库、建模 API、选择/撤销事实源，也不得让 EDE 成为执行、dirtiness 或 undo 权威。

## 2. 决策

### 2.1 三种持久/会话概念分离

| 概念 | 职责 | 不是什么 |
|---|---|---|
| **durable command/change record（application operation journal）** | 审计、幂等、命令状态、重放依据、revision/token、协同事件来源 | 不是用户 redo 栈，不复制几何事实，不替代 BIS `params` |
| **session undo stack** | 当前用户会话可见的 Undo/Redo 顺序和组游标 | 不是文档历史，不允许跨 session 撤销他人操作 |
| **durable changeset/version** | push 后不可变文档历史、checkpoint/Named Version 与父子链 | 不是 native undo 的延伸，不可被反向改写 |

- **application operation journal 是用户可见 undo 的协调权威；native `BriefcaseTxns` 只是物理实现。** 协调器保存 group 到 OpLog 行、native txn 范围及逆操作信息的映射，不另存一套模型状态。
- undo/redo 本身以新命令、新审计记录和更大序号追加；它们移动 session stack 游标，不再制造一个额外的用户可见组。redo 不得重放已过期的 base。
- journal 只保存命令元数据、引用、状态、receipt 和物理事务映射。设计事实仍是 iModel/BIS 中的版本化 design record；changeset 仍是文档历史事实源。
- init/warm/rebuild/migration 永不进入用户 undo 栈。会改变可读快照的内部写必须记为 `actor=system, userVisible=false` 的 journal 事件并推进序号；纯 warm、只读缓存和 preview 不推进序号。migration 的回滚走显式迁移/恢复方案，不伪装成用户 Undo。

### 2.2 统一 CommandEnvelope 与 receipt

```text
SourceToken {
  changesetId, journalSeq, sessionId, branchId
}

CommandEnvelope {
  opId,
  baseRevision: SourceToken,
  idempotencyKey,
  actor,                       // 服务端从认证 SessionContext 派生
  sessionId,
  groupId,
  config,                      // 完整 ConfigContext/版本上下文
  payload, payloadHash,
  receipt?                     // 仅服务端响应；客户端不得伪造
}

CommandReceipt {
  opId, groupId, journalSeq,
  baseRevision, resultRevision?,
  status: accepted | committed | rejected | failed | cancelled,
  physicalTxnRefs[], childOpReceipts[],
  affectedFeatureIds[], affectedOutputRefs[],
  diagnostics[], changesetId?
}
```

- `opId` 标识一个日志命令，不等于一个 kernel GeometryOp；一个 feature 可展开为 1..N 个 GeometryOp，并聚合到同一 `groupId` 和一张组 receipt。
- `actor` 至少可归因到 `userId`，授权上下文另保留 `sessionId/briefcaseId`；客户端提交的 actor 仅作关联信息，不能成为授权依据。`groupId` 由服务端在受理时绑定，重试必须回显同一组。
- 幂等键按租户/文档/工作区/actor/session 作用域隔离，并与 `payloadHash` 绑定。同键同载荷重试返回原 receipt 或加入同一在途命令；不得新增事务、组、序号或 domain event。同键不同载荷必须拒绝。
- 准入顺序为：认证/授权与 actor 派生 → 幂等记录查询 → `baseRevision`、写租约和 fencing 校验 → 受理并分配序号 → 求值/写回。已提交命令的合法重试即使较晚到达也返回原 receipt，不错误地按 stale-base 再执行。
- stale base 在求值前拒绝且零模型写；受理前的拒绝可写安全审计，但不推进文档 journal head、不产生 undo group 或协同 domain event。
- GeometryService 写回仍按 ADR-MAP-02：请求和响应回显 `sourceToken + command + config + queryResolutionDigest`，MS 在写回事务内重查当前 token、租约、fencing 和 digest；任一不一致即拒绝响应、零写入。
- receipt 必须区分 accepted、committed 与 failed；`ok:true` 不得掩盖 fault。Agent batch 逐项返回 receipt，禁止把部分成功包装成整批成功；破坏性操作继续走 HITL。

### 2.3 journalSeq 分两阶段交付

1. **AG2 契约期先交付最小、持久、单调递增的 journal sequence**，至少含 `opId/baseRevision/groupId/actor/sessionId/branchId/idempotencyKey/payloadHash/status/resultRevision`，以及幂等记录和崩溃后可恢复的 journal head。
2. 该最小序列必须早于 AG3 的 GeometryService/snapshot reads（WP-18/WP-11）可用；否则 ADR-MAP-02 的 snapshot-token 验收推迟到 AG4，不得用内存计数器临时代替。
3. **完整 journal 语义在 AG4/WP-10 交付**：组协调、统一产品命令接线、完整 receipt、undo/redo、协同事件与锚点。设计和 harness 可与 AG3 并行，实现不得越过 WP-09 依赖。
4. undo/redo/rebase 都以新事件追加，**不得回退、覆盖或重用 journalSeq**。push 若开启新 changeset epoch，跨 epoch 以 changeset 父链和 token 比较；禁止跨 branch 比较裸序号。
5. snapshot 读必须选择 MVCC/pinned read 或 recheck-and-retry 之一；捕获 token 不等于自动 pin 住快照。pull/rebase 继续遵守 ADR-G2-08 的 wrapper、幂等 guard 和派生状态重算，禁止 raw `applyChangeset` 产品化。

### 2.4 一个逻辑组可以包含多个物理事务

- 一次已提交用户动作对应**一个 operation group、一次用户 Undo/Redo、一张聚合 receipt**；组可包含多个 OpLog 行、多个 native txn、多个 GeometryOp 以及全部 EDE indirect writes，**不强制一组一个事务**。
- 组关闭前必须归集其全部间接写入和物理事务边界；无法归集时不得开启 enforce，也不得宣称该组原子可逆。
- 多 op 采用逐 op 事务/savepoint，并记录足够逆操作信息。第 N 个 op 失败时，按 N-1…1 逆序补偿本组已完成的物理事务和间接写入；这些补偿属于同一失败组，不生成新的用户 undo 项。
- 只有补偿全部成功后才能返回“失败且无变更”。若无法恢复，必须记 fatal/fault、阻断后续写与下游消费并进入恢复流程；禁止半组成功或 `ok:true` 假成功。
- preview、cancel、准入失败、无实际变化的 no-op 不进入用户栈。任一成员不可逆则整组不可逆；最新不可逆组阻断 Undo，不得跳过它撤销更早组，草图既有不可逆边界不得被隐藏。

### 2.5 对话框、preview 与三类写路径

- 规格中的“一次 accept/cancel 一个撤销单位”解释为**同一个 pending group 只能终结一次**：成功 accept 提交恰好一个 group；cancel 放弃该 pending group，零持久变更且不留下可 Undo 的幽灵组。字段编辑、拖拽和对话框内动作不分别进栈。
- `Enter` = accept 并关闭；`Shift+Enter` = accept、关闭并以空对话框重新调用同一功能。每次 accept 都是独立组，重新调用后必须取得新的 `opId/baseRevision`；不得把多次 accept 合并为一组。
- Preview/Final 与 commit 共享 validate→plan，但 preview 零文档事务、零 OpLog/journal 写、零 native undo 占用、零协同事件且不推进序号；cancel 丢弃本次输入。
- 参数化 FeatureOp、直接编辑、草图编辑共享同一 journal、组语义、receipt、审计和 Undo/Redo 入口。草图一次 accept/拖动松开提交是一组，求解中间帧不是 undo 项。
- Move/Delete/Replace Face、Modify Fillet、Offset Face、Flip 等直接编辑必须复用标准 `EditTools.startCommand` 与标准 IPC，经 op 层形成 direct feature record 并进入同一历史/journal；不得新增旁路建模 API。ordered-history 细节由已获 Owner 批准的 ADR-MAP-08 契约草案承载。

### 2.6 push/autosave 与 session 所有权

- push ack/`startCreateChangeset` 清除 native undo 是硬边界。journal 和 changeset 记录可继续存在，但**不得假装 native undo 在 push 后存活**，也不得把旧事务重新塞回已封账历史。
- push/autosave 后，UI 必须使失效的 native undo/redo 不可用并解释边界；跨 push 的“撤销”只能是用户显式发起的 **forward-revert/new version**，以新 `opId/baseRevision/groupId` 追加 changeset 和审计，不删除或改写旧版本。
- pull/rebase 不回生 native undo；undo/redo 后的派生状态和缓存必须按新 token 失效/重算。回滚部署同样不得恢复已经失效的跨 push native undo。
- Undo/Redo/Discard 的所有权键为 `{workspaceRef,userId,sessionId,briefcaseId}`，且只允许当前 session 自己提交的组。无本 session 可撤销组时诚实返回空，不得借用同用户另一会话或其他 actor 的组。
- 未来多写者的 per-user undo 映射需另行 ADR；actor 相同不等于可绕过当前 per-session 边界。只读、租约失效、fencing 失败时 undo/redo fail-closed，文档保持不变。

### 2.7 协同预留（MAP-D18，不启用多写者）

1. **per-op domain events**：每个已提交 journal 命令预留有序、actor 归因的事件，至少包含 `eventId/opId/groupId/journalSeq/actor/baseRevision/resultRevision/affectedFeatureIds/affectedOutputRefs`。undo/redo/forward-revert 也产生新事件；preview 和未受理拒绝不产生事件。
2. journal 同时作为事件 outbox 的事实依据，事件只能在对应提交可见后发布。消费者按 `eventId/journalSeq` 幂等；本 ADR 不宣称传输 exactly-once，也不允许“事件已发但模型未提交”。
3. **注释锚点**只能使用 `FeatureId/EntityRef/OutputRef` 及其有效 `RefScope/revision`，绝不使用 feature 树行号、数组下标或当前显示顺序。重建/reorder 后必须精确解析；无法解析或出现歧义时保留为 `orphaned` 并 fail-closed，禁止 nearest/row-index 重绑。
4. **写租约交接是 journaled command**：记录 actor A→B、双方 session、lease generation/fencing、base/result revision 和 receipt。它改变写准入而非几何，不进入任一用户 undo 组；交接后旧 session 不得再写或 Undo，新 session 不继承旧 session 栈。
5. **presence/comments 走独立服务和通道**，不得获取几何写租约，不得产生 BIS/EDE/OpLog/command-journal 写或隐式 rebuild；只允许按明确 token 读取。read-purity 测试必须证明其流量造成零几何事务写、零模型 journal 推进。
6. 多写者未来只允许 **server-authoritative ordered op stream**：服务端统一认证、base 校验、排序、求值和写回，客户端不各自求值后合并几何。**模型/几何写明确排除 OT/CRDT**；本条款不替协同文本编辑另作技术选择。
7. `branchId` 仅作 token 预留；branch/merge 属版本图/PDM 邻域，AG6 后另立 ADR。presence/comments 服务实现仍需另一次 Owner 决策（D1-4），本批准不放行 WP-23 实现。

### 2.8 可执行不变量

| ID | 不变量 | 对应负例 |
|---|---|---|
| CMD-1 | 每个模型 mutation 都有版本化 envelope、服务端 actor 和 receipt | 无 opId/baseRevision 的 enforce 写必须拒绝 |
| CMD-2 | 同幂等键同载荷最多产生一个逻辑结果 | 重试不得增加 txn、group、journal head 或事件 |
| CMD-3 | base/token/lease/fencing/digest 必须同时有效 | stale 或慢响应写回必须零写入 |
| UND-1 | 一个已提交用户动作只有一个组和一个栈项 | 多物理 txn/EDE 写不得拆成多次 Undo |
| UND-2 | preview/cancel/no-op/internal 写不产生用户栈项 | 内部 rebuild 后按 Undo 不得回退 rebuild |
| UND-3 | Undo/Redo 只命中当前 session 所有的可逆组 | 同用户另一 session 的组也必须跳过 |
| REV-1 | token 完整且 undo/redo/rebase 序号只追加 | 不得恢复旧 journalSeq 或复用旧 receipt |
| REV-2 | push 后不得使用跨 push native undo | 只能显式 forward-revert/new-version |
| COL-1 | 只有 committed 命令才有协同 domain event | preview/rejected/failed 不得通知为模型变更 |
| COL-2 | 注释锚点精确解析或 orphaned | 禁止行号、数组下标或 nearest-entity 重绑 |
| COL-3 | presence/comments 与几何写完全隔离 | 任何 BIS/EDE/OpLog/journal 写均使 read-purity 失败 |

这些不变量必须进入 WP-01 harness；任一 P0 项失败即 stop-the-line，不能用 UI 隐藏、空成功或人工改账绕过。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| native BriefcaseTxns 直接作为用户 undo 权威 | 拒绝 | 多 txn 拆分用户动作，push 清栈，无法统一参数化/草图/直接编辑 |
| 一个 OpLog 同时充当命令、session undo 与 changeset | 拒绝 | 审计、会话游标和不可变文档历史生命周期不同，必然互相污染 |
| 强制一个 group 只有一个物理 txn | 拒绝 | 无法覆盖 EDE indirect writes 与既有 C7 语义 |
| 立即完整事件溯源，所有读都由重放生成 | 拒绝为本阶段路线 | 成本与迁移面过大；journal 重放依据不等于另建几何事实源 |
| OT/CRDT 合并几何编辑 | 拒绝 | kernel 求值有状态且依赖精确 revision，不能靠客户端收敛合并 |
| **application journal + per-session 组协调 + changeset/version + 服务端有序 op 预留** | **采用** | 保持 BIS 单一事实源，支持多物理事务、幂等、诚实 push 边界和渐进迁移 |

## 4. 后果

**正面**

- 用户只看到统一粒度的 Undo/Redo，参数化、直接编辑和草图可按同一顺序回退；内部重建不会污染栈。
- 重试、慢求值和 Agent batch 有可验证的幂等/stale-base/receipt 语义，AG3 snapshot token 不再等待完整 AG4 journal。
- push、会话所有权和协同边界诚实，事件与注释锚点不会把行号或 native 事务泄漏成长期契约。

**代价与风险**

- AG2 必须先交付持久序号与幂等最小面，AG4 再补全语义；跨阶段兼容和 N-1 测试是硬成本。
- 多物理事务的逆序补偿、EDE 写归集和 fatal 恢复复杂；任何漏记都可能形成半组，必须 fail-closed。
- per-session undo 与未来多写者 per-user 语义不同，后续必须显式迁移决策，不能静默改变。
- outbox、独立协同服务和 orphaned 锚点增加运营与测试面；预留字段不等于这些能力已经可用。

## 5. 迁移与回滚

1. **当前仅契约草案**：先补 shared 版本化 envelope/receipt/journal schema、AIRR、旧 fixture 和真栈 harness；ADR-MAP-08 与 WP-09 前置不因此绕过。
2. **AG2 additive 最小面**：现有 OpLog/审计持久面以版本化可选字段扩展，提供持久 journal head、幂等记录和 token 双读；不得新建第二模型库。随后才允许 AG3 消费 snapshot token。
3. **AG4 shadow→enforce**：shadow 记录组映射、重试和违规但不改变旧 undo；enforce 才启用统一入口、作者过滤、完整 receipt 和协同预留。具体开关在实现 AIRR 登记，默认 off。
4. 旧客户端缺失 `opId/baseRevision/idempotencyKey` 时只能走 legacy adapter：服务端可分配关联 ID，但不得伪称具备客户端幂等/快照保证；enforce 下旧客户端只读或受限。
5. 旧 OpLog 无 actor/group 时不得回填伪造归因；enforce 下不可被新 session 撤销，UI 明示。旧已提交 changeset/version 永不重写。
6. shared 契约变更须 bump 版本并双端同发布，按 shared→editor→viewer→web/backend 的依赖顺序重建和验证；不得以旧产物冒充新契约。
7. 回滚可停止消费新组映射并返回上一稳定路径，但必须保留 journal/组元数据、幂等 receipt 和单调序号；不得删除历史、重用 seq、恢复跨 push native undo 或引入第三套写管道。
8. 任一组补偿、事件提交一致性或旧文档迁移不满足时停止 enforce，保持最后稳定状态和明确 fault；不得以重建空文档冒充回滚。

## 6. 验收与证据映射

> 以下全部 **Not run**。必须在真实 MS + iModel/Hub/Postgres/Azurite 与独立客户端上下文执行；jsdom-only、单测或 service-only 切片不能单独宣称通过。

| 验收 | 必须证据 |
|---|---|
| **AT-07 / 组与统一 undo** | FeatureOp→直接编辑→草图混合顺序 undo/redo；一组含多 native txn 与 EDE indirect writes，一次 Undo 整组；多 op 失败逆序补偿无半组；不可逆组阻断；内部 init/warm/rebuild/migration 不上用户栈 |
| **AT-07 / 对话框与 preview** | Enter、Shift+Enter 每次 accept 恰一组；cancel/no-op/失败无幽灵组；preview 零 txn/OpLog/journal/event；三类写共享同一用户栈 |
| **AT-07 / 幂等、push 与隔离** | 同键重试跨重启只产生一张 receipt/一组/一组事件，同键异载荷拒绝；Agent batch 逐项 receipt；push 清 native undo 后无假成功，跨 push 仅 forward-revert/new-version；两个 session 不能互撤 |
| **AT-22 / collaboration journal** | committed per-op events 按 journalSeq 有序且 actor 归因，base→result 与 affected FeatureId/OutputRef 正确；消费重试不重复生效；锚点跨 rebuild/reorder 精确或 orphaned，绝不按行号重绑 |
| **AT-22 / 交接与 read purity** | 租约 A→B 是幂等 journaled command，旧 session fencing 后写/Undo 均拒绝，新 session 不继承旧栈；presence/comments 流量证明零 BIS/EDE/OpLog/journal 写、零隐式 rebuild |
| **AT-24 / token、序号与 stale base** | token 完整含 `{changesetId,journalSeq,sessionId,branchId}`；最小持久 seq 在 AG3 前交付；undo/redo/rebase 序号不回退；读路径有 MVCC/pinned 或 recheck-and-retry 证据 |
| **AT-24 / GS 写回防护** | GS 求值期间发生新 op、undo/redo、push、config 或租约变化后，慢响应在写回事务内被拒绝且零写入；重复响应不重复物化或发事件 |

AT-07/22/24 未全部通过前，不得宣称统一 undo、协同预留或 snapshot-consistent command 写路径完成；presence/comments 本身另有 D1-4 决策和 WP-23 验收，不在本 ADR 内默认开启。

## 7. 不宣称

- 不宣称本 ADR 已冻结 shared/schema/RPC，或授权任何产品写路径、新 feature family、WP-23 实现。
- 不宣称 C7 已接普通产品命令，或统一 undo、草图完整可逆、跨 push native undo、多用户编辑已经实现。
- 不宣称 AG2 最小序号等于 AG4 完整 journal，亦不宣称一组只能有一个物理事务。
- 不宣称事件传输 exactly-once、branch/merge、OT/CRDT、多写者、presence/comments 已交付。
- 不宣称 MVCC/pinned read 已覆盖所有读面；未通过 AT-24 前只承认既定局部范围，不扩大承诺。
- 不改变 G0 NO-GO、G1 formal 0/15、Stage 1 未启动状态；不宣称生产、HA、发布或商业就绪。

## 8. 签字块

| 角色 | 姓名/状态 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（Contract draft；非实现授权）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Validation / QA | 未执行 | — | **Not run** |
| Legal（后续涉及许可、分发或隐私时） | 待独立结论 | — | 未签；本 ADR 不改变既有许可/分发姿态 |

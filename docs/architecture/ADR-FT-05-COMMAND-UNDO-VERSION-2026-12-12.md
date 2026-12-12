# ADR-FT-05：命令信封、Undo、版本绑定与写租约（冻结包）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Package。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本 ADR 冻结一条命令从 preview 到 commit/receipt/undo/版本绑定的完整契约，以及单写者租约/expected-head push 的边界。**不是 ARB/CCB 签字、不是接口冻结、不是实现授权。**
>
> 关联：`ADR-MAP-09`、`ADR-G2-08`、`ADR-G2-09`、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §7/§8、`TECHNICAL-ARCHITECTURE-2026-12-12.md` §7/§11。

---

## 1. 背景

当前 FeatureOp RPC 只收 `op + sessionId`，没有 base/revision/rowsHash、opId、idempotencyKey、expectedPlanDigest、receipt；preview 与 commit 是两套镜像校验；service undo 与 native undo 并存；Named Version 不强制 checkpoint，Hub 没有设计绑定；写租约只在 MS 进程内。云 CAD 必须先把“命令/撤销/版本/写入权”冻结成一条可验证链。

---

## 2. 决策

### D-FT05-01 命令信封

现有 shared `FeatureOpCommandV1` 是 **metadata/内部信封**（`opId/baseHistory/clientActor/idempotencyKey/expectedPlanDigest`，没有 `op` 字段）；`FeatureOpGroupCommandV1` 是独立 group 契约。目标不能复用同名不同类型，冻结为 **V2 additive**：

```text
FeatureOpCommandV2 {
  schemaVersion: "feature-op-command/2",
  opId,
  baseHistory: { schemaVersion, revision, journalSeq, rowsHash },
  groupId?,                 // 服务端绑定；客户端不可自定
  clientActor?,             // 仅审计提示，服务端派生 actor
  idempotencyKey,
  payloadHash,
  expectedPlanDigest?,
  op: FeatureOp
}

FeatureOpGroupCommandV2 {
  schemaVersion: "feature-op-group-command/2",
  opId, groupId?, baseHistory, clientActor?,
  idempotencyKey, expectedGroupPlanDigest?,
  ops: FeatureOp[],              // 实际载荷；与 members 1:1 对齐
  members: [{ opId, payloadHash, expectedPlanDigest? }]
}
```

- V1 原样保留为兼容/内部 metadata；V2 才能携带 op payload/成员列表。
- 所有参数化/树/草图/变量写命令统一 V2；actor/groupId 由服务端派生，客户端不得伪造。
- base 校验在写事务前；cold/stale/invalid 拒绝。
- 同 `idempotencyKey + payloadHash` 返回原 receipt；同 key 不同 payload → conflict。
- 组命令一个 groupId、一个 undo、成员逐项可归因；组失败/取消零写（第一闭环）。
- V1 的 `applyFeatureOps(_ops)` 在 V2 上线前仍是 transport；V2 `ops[]` 与 `members[]` 1:1 对齐，不新建第二组信封。
- 与 ADR-MAP-09 的 `baseRevision`/SourceToken 关系：V2 baseHistory 是其在第一闭环的具体化；不改变 SourceToken 语义。

### D-FT05-02 Preview = Commit

- preview 与 commit 共用同一 `FeaturePlan` 构建器，返回同一 `planDigest`。
- preview 零写：不分配持久 ID、不写 params/行/端口/journal/缓存/undo/push。
- commit 重验 base、重建计划、比对 digest；不一致零写。
- preview 可返回 preview geometry/tree impact/affected outputs；不得成为提交回退。

### D-FT05-03 Receipt

```text
Receipt {
  opId, groupId?,
  planDigest,
  baseBefore, baseAfter,
  changedRowIds[],
  outputs: OutputRef[],
  journalSeq,
  evaluationState,
  diagnostics[]
}
```

- 每个写命令必须返回可复核 receipt；失败返回稳定 code + path/row/port。
- 不允许 `ok:true` + status=1、成功+旧几何、部分组提交。

### D-FT05-04 Undo 权威

- **一次用户动作 = 一个用户可见 undo 项**；operation group/CommandJournal 是协调权威；native `BriefcaseTxns` 只是物理通道。
- preview/Final/rebuild/迁移/内部缓存不进用户 undo。
- insertFeature/delete/suppress/reorder/rollback 必须有明确 undo 覆盖；service/native 双 undo 统一。
- undo/redo 单调追加历史 revision；不得复用 journalSeq；push/autosave 清 native undo 的事实必须可见；跨 push 回退是前向 revert/新版本。
- 命令组的失败/取消零写；不得半组提交。

### D-FT05-05 版本绑定

- 版本 = immutable changeset + 真实 checkpoint + `DesignVersionBindingV1`。
- Binding 至少含：
  - checkpointId/changesetId/index/physical hashes；
  - historyRevision/journalSeqHighWater/rowsHash/portsHash/refsHash；
  - per-sketch pins（sketchRevision/designHash/solvedHash/outputHash）排序 + pinSetHash；
  - schema/projection/params/definition/interface versions；
  - bindingHash。
- Named Version 在 checkpoint 未完成时 `pendingCheckpoint`；不得假装可重开。
- 版本读取验证 checkpoint + binding；不匹配 fail-closed，不合成空树/base。
- 旧文档/无 canonical base 的 legacy 只读；回填是独立 HITL，不在读时执行。

### D-FT05-06 写租约与 expected-head

- 第一闭环单写者：持久化文档租约 `{documentId, holderSessionId, generation/fence, expiresAt}`；不是进程内 Map。
- 每个写命令/push 携带 lease/fence；stale/旧 holder 拒绝。
- push 带 `expectedHeadChangesetId/index/parentId`；并发/延迟 push 409，不静默成为下一 chain link。
- 多写者/实时协作另行 ADR；当前不承诺。
- 读路径不获取写租约、不 push。

### D-FT05-07 失败/异步边界

- 第一闭环同步原子：validate→plan→savepoint evaluate→成功才写行/端口/几何/journal；失败零写。
- paused/async regeneration 必须显式 `pending/faulted` + `evaluationState` + 下游不可用；另行 ADR，不属于第一闭环零写承诺。
- 任何模式都不得返回“成功 + 旧几何”。

### D-FT05-08 与 ADR-MAP-09 的关系

- 本 ADR 把 ADR-MAP-09 的 base/SourceToken/命令组思想具体化为 V2 信封；ARB/CCB 会签时登记关系。
- **第一闭环选择 all-or-nothing 组**：失败/取消零写，不允许 per-op savepoint/reverse compensation 的半组状态。
- ADR-MAP-09 的 per-op savepoint/reverse compensation 保留为后续多写者/长事务模式；启用需独立 ADR，不得与第一闭环混用。
- 旧 ADR 在其签字范围内保留；FT-05 只在目标架构范围内提出取代/合并，未签字前不改变历史决定。

---

## 3. 冻结检查表

- [ ] ARB/CCB 会签；命令/undo/version/lease 登记冻结矩阵。
- [ ] `FeatureOpCommandV2`/Group/Receipt 是否公开 RPC、版本 bump、双端发布策略冻结；V1 metadata/兼容边界冻结。
- [ ] base 三元组、planDigest、idempotency、groupId/receipt 字段冻结。
- [ ] UndoGroup/CommandJournal/ native txn 的 owner/持久化/崩溃恢复冻结。
- [ ] `DesignVersionBindingV1` 字段/算法/存储/Named Version ready 规则冻结。
- [ ] 持久租约/fence/expected-head push 与单写者部署门冻结。
- [ ] 同步/异步求值边界、零写/失败码测试矩阵冻结。

## 4. 备选方案

- **裸 FeatureOp + 无 base/digest**：拒绝；无法证明 preview=commit/幂等/并发安全。
- **两套 undo 并存**：拒绝；用户行为不一致、实现难验收。
- **Named Version 无 checkpoint**：拒绝；版本不可重开/不可验证。
- **进程内租约**：拒绝作为多实例方案；仅可作为单实例临时实现并登记例外。
- **OT/CRDT 几何协同**：拒绝；内核求值有状态，需 server-authoritative 顺序。

## 5. 影响与风险

- 影响 shared RPC、backend command/journal/evaluator、Hub checkpoint/version、web command service、AI ToolGateway。
- 最大风险：命令信封/undo/version 三者相互依赖；必须同批冻结，不能分叉实现。

## 6. 不宣称

本 ADR 不是批准/冻结/实现/证据/发布；不宣称命令信封/设计版本绑定/持久租约已实现；不改变 v1 默认/Gate/Release。


---

## 7. 2026-12-12 修订（FT-08 单轨收敛）

Owner 2026-12-12 指令要求不再区分 V1/V2（`ADR-FT-08` / `CCB-20261212-002` / X-40）：

1. shared **内部测试件** `FeatureOpCommandV1`/`FeatureOpGroupCommandV1` 由 S2 删除；
   原 V2 设计成为**唯一命令信封设计**（无 V1/V2 后缀）。
2. **wire 面** V1 方法/FeatureOp 仍保留到 S5；本 ADR D-FT05-01/02 的
   “V1 原样保留为兼容/内部 metadata、V2 才能携带 payload”仅继续适用于 wire
   兼容与 paired 删除门；不再适用于内部信封的长期保留。
3. `FeatureOpCommandV2` 的公开 RPC/版本 bump/双端发布仍是独立 CCB 条件；
   本修订不把 V2 信封公开为 wire，也不改变 1.92 下限。
4. 单 undo、base/digest、journal、租约/版本绑定等其余决策不变。

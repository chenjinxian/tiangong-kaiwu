# 决策提案：shared-vertex lineage root transfer 与批次级共享顶点移动（2026-12-09）

> 状态：**Proposed decision note；不是 Owner/ARB 批准，不是 ADR 修订生效，
> 不是实现授权之外的发布/启用授权。** 用于 C13 Region 完成切片的默认 off
> 实现与 CCB 提审；ADR O-14 未签字前不得宣称该语义已 accepted。
> 默认 off/证据/CCB/HITL 不变；Gate 不变：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**

---

## 1. 背景

`ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08` 已定义
`createEntity.vertexAttachments` + `mergeVertices`（默认 off 生产切片已实现）。
其 §4.4.1 对既有 op 的共享顶点交互留下两个未决点：

- **O-14**：删除 lineage root owner 时，root 如何转移。当前实现
  `lineageRootDeleteRequiresTransfer` fail-closed，无 root transfer op。
- `updateEntity` 移动 shared vertex 时 `sharedVertexMoveRequiresExplicitOp`
  fail-closed；ADR §4.4.1 允许“同一批次有明确、已批准的顶点移动语义并一致
  更新所有 co-owner entity geometry/nominal”的例外，但该语义尚未落地。

本提案给出最优语义选择，供默认 off 实现、测试与 CCB 提审。

## 2. 决策提案

### 2.1 Root transfer：显式 op，禁止隐式接任

- 新增 additive v2 编辑 op `transferVertexLineage`：

  ```ts
  interface SketchEditTransferVertexLineageOpV2 {
    readonly kind: "transferVertexLineage";
    readonly opId: string;
    readonly vertexId: SketchVertexId;
    /** 必须是该顶点的既有 co-owner；其 owner role 取该 entity 的精确 role。 */
    readonly newOwnerEntityId: SketchEntityId;
  }
  ```

- 语义：
  1. `newOwnerEntityId` 必须已通过 `sharedOwners` 拥有 `vertexId`；不得转移给
     非 owner，不得转移给已 tombstone/unknown entity。
  2. 新 root 的 `role` = 该 entity 在 `sharedOwners` 中的 `role`（精确查表，
     禁止 role 猜测）；旧 root 变为 co-owner（按其原 role 写入
     `sharedOwners`），并按 `entityId` code-unit 升序重排（排除新 root）。
     不移动几何，不改 `nominal`。
  3. 顶点已经是 `newOwnerEntityId` 的 root → 稳定拒绝
     （`sketch/invalid-value`，reason `lineageAlreadyOwnedByEntity`），
     不静默 no-op。
  4. 同批次有序：`transferVertexLineage` 必须先于删除旧 root 的
     `deleteEntity`；`deleteEntity` 仍执行既有的 root 检查，不因同批出现
     transfer 之外的情形而放行。批次全有或全无。
  5. 一次 `applySketchEdit` = 一个 EditTxn / 一个 undo group；undo 精确恢复
     `ownerEntityId`/`role`/`sharedOwners` 顺序。
  6. `idMap` 不产生新 ID；设计 `sketchRevision` +1、`designHash` 变化；
     一个 CommandJournal 事件。
- 选择理由：显式 op 可审计、可预览、可零写失败；隐式确定性接任会在删除时
  改变 lineage root 而不易被用户/下游引用感知，违背 S1 fail-closed 原则。
- 与 split 的关系：`splitVertex` 仍按 ADR §4.3 后置，Phase 1 不实现；
  C13 闭环 Region 与 root transfer 不依赖 split。

### 2.2 共享顶点移动：批次完整性规则

- 保留默认 fail-closed：单条 `updateEntity` 移动 shared vertex → 稳定拒绝
  （`sharedVertexMoveRequiresExplicitOp`）。
- 唯一例外（ADR §4.4.1 允许的明确语义）：同一 `applySketchEdit` 批次内，
  **所有** 拥有该顶点的 entity 都以 `updateEntity`（或同批 create 后 update）
  更新，且每个 owner 的新 design geometry 在该 role 上给出同一个新
  `nominal`（在 `geometricClosureTolerance` 内），才允许该移动。
  - 任一 owner 缺席、位置不一致、role 不一致、owner 被 delete、或 hint 非
    有限 → 整批零写（稳定 reason `sharedVertexMoveIncompleteBatch` /
    `sharedVertexMovePositionMismatch`）。
  - 不得借由“先 update 一个 owner、下一批再 update 另一个”达成半移动；
    中间状态必须在每批结束后仍通过 design parser/shared 双向 owner 校验。
- 该规则不新增 RPC op，避免第二套顶点 CRUD；UI/拖动工具后续按 live 证据
  接入，仍走同一 `applySketchEdit`。

## 3. 跨 feature `PersistentRef`

- merge/split/delete tombstone 的 source ID 对跨 feature `PersistentRef`
  继续 fail-closed（`sketch/tombstoned-id` / `sketch/stale-binding`），
  不静默改指。
- 下游 preflight（在写事务前枚举引用并返回可读冲突）归 S1/Query 集成；
  本提案不移除现有 fail-closed，也不宣称 preflight 已实现。

## 4. 测试矩阵（实现切片必须覆盖）

| # | 用例 | 期望 |
|---|---|---|
| T1 | 转移 root 给 co-owner | 成功；root/role/`sharedOwners` 精确；几何不变 |
| T2 | 转移后删除旧 root | 成功；顶点仍存在，归属不变 |
| T3 | 未转移就删 root | 零写 `lineageRootDeleteRequiresTransfer` |
| T4 | 转移给非 owner/未知 entity/已 tombstone | 零写稳定码 |
| T5 | 转移给当前 root | 零写 `lineageAlreadyOwnedByEntity` |
| T6 | 同批 transfer+delete，undo/redo | 一次 undo 完整逆；redo 追加事件 |
| T7 | 全 owner 同批一致 update | 成功；一个 nominal/一个 vertex row |
| T8 | 少一个 owner/位置不一致 | 零写稳定 reason；无半移动 |
| T9 | 失败批（含约束/尺寸错误） | 设计零写；output 不变 |
| T10 | 真栈：attach/merge/transfer/move/delete + cold reopen | 身份/Region/extractor v3 一致；一次 undo |

## 5. 开门项

- O-14 仍待 Owner/ARB 签字；本提案的默认 off 实现不构成批准。
- UI 拖动/选择与 live 1:1 证据另立切片。
- split、跨 feature preflight、Region capability 翻转不在本提案内。
- 不改变 1.90.0 契约列车范围结论；若 op 纳入契约，须并入 CCB 审计。

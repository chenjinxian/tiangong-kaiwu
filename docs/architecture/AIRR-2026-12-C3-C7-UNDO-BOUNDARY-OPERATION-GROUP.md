# AIRR — C3 push/undo 边界 + C7 操作组最小切片（2026-12）

> 状态：**Owner-approved 2026-11-30；C3 boundary + C7 服务层最小切片已实现并通过定向测试；不是完成/Gate/发布证据。**
> 关联：`ADR-G0-10-undo-granularity.md`、`ADR-G0-13-persistence-ack.md`、X-15、
> W4 CACHE-01 的 C3/C7 证据（`W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md`）。
> 本切片只做两件事：
> 1. **C3 boundary**：autosave push 导致原生 undo 栈重置时，UI 必须诚实提示；
>    **不**实现跨 push undo，X-15 保持 open，不宣称 Onshape 等价 undo。
> 2. **C7 operation group**：为同一用户命令产生的多个 FeatureOp 提供后端
>    `beginMultiTxnOperation`/`endMultiTxnOperation` 分组，使一次原生 undo 覆盖整组；
>    本切片先做服务层与测试，不新增公共 RPC/shared schema。

## 1. 证据与 ADR 口径

- ADR-G0-10 D-F：push ack 是 undo 的持久化边界；G1 不承诺跨 push ack 的 undo；
  UI 必须显示边界，不得假成功（X-15 仍 open）。
- ADR-G0-10 D-A/D-B：操作组是唯一用户可见撤销单位；允许底层原生 txn 与 OpLog
  分层，但一个用户命令必须作为一个组。
- W4 CACHE-01：C3（autosave push 清 undo）与 C7（两个 FeatureOp 需两次 undo）
  是已复现缺口；C7 尚未有统一组，C3 不得用“假 undo”修补。

## 2. C3 设计（boundary，不是跨 push undo）

1. `useAutoPush` 在成功 push 前后查询原生 undo 状态；若 push 前可 undo、push 后
   不可 undo，调用 `onUndoBoundary` 回调（只报告真实边界，不伪造 undo）。
2. `PartStudioPage` 收到回调后给用户一次可见的 info 提示（同一连接/会话只提示
   一次，避免 20s autosave 反复打扰）：本次同步前的事务撤销历史已结束；之后的
   编辑重新开始 undo 历史。
3. 不改变 `useUndoRedo` 的标准 `UndoTool` 通道；不把旧事务写回历史；不静默
   no-op。push 失败仍走既有错误提示/重试。
4. X-15 保持 open；本切片只补“边界可见”，不宣称跨 push undo 可用。

## 3. C7 设计（服务层 operation group）

1. 新增后端服务层 `applyOpGroup(sessionId, ops)`：使用
   `BriefcaseTxns.beginMultiTxnOperation`/`endMultiTxnOperation` 包住同一命令的
   多个 `applyOpInternal` 调用；组内所有 txn 只占一个 native operation，一次
   `reverseSingleTxn/reverseTxns(1)` 回退整组。
2. 组内禁止 `maybePush`（push 会开启新 changeset 会话并重置 undo，撕开组）；
   组结束后是否 push 由 autosave/显式保存决定，不在组内推送。
3. 失败/异常：不在组内留下“成功一半”的状态；关闭组后按组回滚；回滚失败必须
   返回明确错误，不得假成功。空组返回成功且不建 txn。
4. 组嵌套拒绝（`getMultiTxnOperationDepth() !== 0`）；组不改变 P0-01/P0-05
   管道，不新建第二套事务状态机。
5. **本切片不新增公共 RPC/shared schema**；只在私有 backend 服务层与测试中提供，
   待操作组契约/owner 批准后再暴露给 UI/MCP。因此本切片不是用户可见 C7 完成。
6. 组完成后按现有标准事件/重建路径维护投影快照；失败回滚后失效受影响快照，
   不以缓存伪装成功。

## 4. 验收（本切片）

| # | 用例 | 期望 |
|---|---|---|
| C3-1 | push 前 undo 可用、push 后不可用 | `onUndoBoundary` 恰好一次；错误/重试路径不误报 |
| C3-2 | push 前 undo 不可用 | 不触发 boundary 回调 |
| C3-3 | push 失败 | 保留错误提示；不触发“已同步”边界 |
| C3-4 | UI 提示 | 同一连接只出现一次可见 info，文案不宣称 undo 保留 |
| C7-1 | group 2 个成功 FeatureOp | 一次 native undo 同时回退两者；树/几何一致 |
| C7-2 | group 成功后再组外 op | undo 只回退组，不误伤组外 op |
| C7-3 | group 中第二个 op 失败 | 整组不留下半个成功状态；返回失败 |
| C7-4 | 空组/嵌套组 | 空组成功无 txn；嵌套拒绝 |
| C7-5 | 既有 FeatureOp/undo 测试 | 不回归 |

本切片**不**验收 UD-01..UD-10 全量、跨 push undo、直改/草图统一组、用户可见
MCP/UI batch 或 X-15 关闭。

**当前实现证据（2026-11-30，review 分支，未合并）**：

- C3：`useAutoPush` 在 push 前后读取真实 `isUndoPossible`，仅在“前 true → 后
  false”时回调；`PartStudioPage` 显示一次 `part-studio-undo-boundary` 提示。
  `useAutoPush` 13/13、PartStudioPage 102/102、web tsc 0；C3 分支全量 web 177 files/
  2839 passed、vite build green；测试证明 push 失败不误报、push 前 undo 不可用不误报。
- C7：私有 backend 服务层 `applyOpGroup` 用 `beginMultiTxnOperation` 分组；
  `FeatureOperationGroup` 4/4：两 FeatureOps 一次 undo、组外 op 不误伤、失败整组
  回滚、空组 no-op/嵌套拒绝；`src/feature`+`src/ipc` 118 files / 1088 passed +
  1 expected fail + 8 skipped、tsc 0；C7 分支已推送，未合并。
- **未完成**：C3 跨 push undo（X-15 仍 open，仅边界可见）；C7 公共 RPC/UI batch
  （本切片只在服务层）；真栈/浏览器 autosave 边界尚未 e2e；direct-edit/草图统一
  组、UD-01..UD-10 全量仍未做。

## 5. 回滚与不宣称

- C3：回退 `onUndoBoundary` 与提示；不改变 push/undo 语义。
- C7：回退服务层 group 方法与测试；无持久 schema/迁移。
- 不合并公共契约；无 Gate/G2/发布/多用户声明；X-15/X-05 保持 open。

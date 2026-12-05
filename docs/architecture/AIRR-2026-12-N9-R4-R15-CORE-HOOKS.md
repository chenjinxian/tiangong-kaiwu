# AIRR — N9 R4/R15 core commit/read hooks（2026-12）

> 状态：**Owner 2026-12-02 D28 合并签字后实施中；本文是开工门禁补充，不是
> Gate/冻结/发布授权。** 目标：关闭 N9 R4 任意 raw `EditTxn`/`IModelDb` 提交与
> save-on-close、R15 中心 ECSql/SQL/元素读取的 core 边界；产品入口已由
> `DocumentMutationCoordinator`/editor guard 覆盖。

## 1. 目标与非目标

- 目标：在 vendored `itwinjs-core` 添加**默认 inert**的进程内 commit guard 与
  read barrier 注册点；host 未注册时行为逐字不变。
- Commit：`EditTxn.saveChanges`（含 `onClose`/implicit txn）、`closeIModel` shim、
  `StandaloneDb.beforeClose`、`SnapshotDb.beforeClose`、`performCheckpoint`；
  `SchemaSync` 内部维护保存显式标记为 internal。
- Read：callback-scoped ECSql/SQL（`withPreparedStatement`/`withStatement`/
  `withQueryReader`/`createQueryReader` 批次）、元素/模型读取、`queryRows`/
  `queryBlob`。
- 非目标：native `DgnDb.saveChanges` monkey-patch、全 geometry/tile/native 读、
  多语句快照一致性、跨进程/多机锁。这些保留为 new-API/后续项。
- 不改变产品 schema/RPC/native ABI；不发布。

## 2. 复用矩阵

| 能力 | 复用 | 决策 |
|---|---|---|
| 提交边界 | 现有 `EditTxn.saveChanges` 唯一 native 提交漏斗 | 在此加同步 hook；不新增第二提交管道 |
| 关闭/checkpoint | 现有 `IModelDb.close`/`StandaloneDb`/`SnapshotDb`/`performCheckpoint` | 在直接 native save 前加 hook；不 patch native |
| 读边界 | 现有 callback-scoped ECSql/SQL API | 包装既有 body；不新增查询 API |
| Host 策略 | 现有 `DocumentMutationCoordinator`、`ConfigWriteGate`、`DocumentVersionGuard`、editor guard | 抽取共享 `DocumentCommitPolicy`；editor/core 双层防御 |
| 测试 | 现有 StandaloneDb/编辑器测试 | 新增 core unit + private real StandaloneDb |

## 3. 跨仓影响

- public `itwinjs-core`：新内部 hook 模块、`EditTxn`/`IModelDb`/`IModelReadRpcImpl`/
  `SchemaSync` hunks、core tests；必须重建 `@itwin/core-backend` 并在
  `docs/ITWINJS_CORE_MODIFICATIONS.md` 登记；遵循 P0-08。
- private `luban-backend`：`N9CoreModelHooks.ts`、`DocumentCommitPolicy.ts`、
  `DocumentMutationCoordinator.runWithDocumentReadLease`、`main.ts` 安装、真实
  StandaloneDb 测试。
- shared/web/native：无 schema/RPC/native 变更。

## 4. 失败判据与回滚

- Deny 必须发生在任何 native save/insert/statement prepare 前；事务保持 active、
  unsaved work 保留；read barrier deny 不得被 `tryGetElementProps` 等吞掉。
- 未注册 hook 时行为逐字不变（core tests）。
- 回滚：移除 host 注册即恢复 inert；或 revert core 列出文件；无持久化迁移。
- 若外部 apply 自检失败、编辑器/core 双重 probe 成本不可接受、或读 lease 泄漏
  阻塞 apply，必须停止并报告，不得以 ambient bypass 放宽。

## 5. 测试与证据

- core 单元：commit guard（explicit/implicit/onClose/close/checkpoint/internal）、
  read barrier（所有列出读 API、deny、async 释放、reader 批次）。
- private real StandaloneDb：raw txn/save/close 在 external/group/config/version
  下零写拒绝与窗口后重试；read barrier deny/drain/reentrant；未注册 hook 兼容。
- 冻结点重跑 tsc/全量；core API report 使用 `extract-api` 生成，不手改。
- 不宣称 R15 全读快照/跨进程完成；这些登记为后续 API 边界。

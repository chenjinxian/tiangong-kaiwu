# S2-04 历史状态 schema 共享切片证据（2026-12-10）

> 状态：**Internal shared schema-slice evidence；不是 RPC/产品接口、不是
> suppression/fault/pending 执行器、不是持久化/事务/undo 实现、不是 dirty
> closure 传播、不是 last-healthy 产品显示、不是 Onshape 1:1、不是
> Gate/release 证据。**
> 默认内部模块、**默认 off**（未接 RPC/执行器/持久化/UI/能力开关），不导出到
> frozen public modeling surface；未 commit/push。
> AIRR `AIRR-P1A-SUPPRESSION-FAULT-2026-12-08` 仍为 **Draft / Pending**；
> **D-R5（Ports/multi-output 范围）与 D-R6（legacy snapshot/迁移，含 cursor
> 持久化）仍未决**；执行、持久化、fault/faulted 下游传播、dirty closure、
> last-healthy 展示与 Final/paused/edit-to-creation 均未实现。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。

---

## 1. 实现范围（仅状态 schema / 计划 / 校验）

新增 internal shared 模块（不在 `src/modeling/index.ts` 导出）：

- `luban-cad/packages/shared/src/modeling/history-state.ts`
  - `HISTORY_STATE_SCHEMA_VERSION = 'map-history-state/1'`；
    `HISTORY_STATE_FAULT_CAUSES = ['reference','evaluation','writeback',
    'upstream-blocked']`。
  - 复用 canonical `HistoryRow` / `effectiveHistoryRowStatus` /
    `validateHistoryRows`（唯一跨行权威）与 S2-01 `assertS2HistoryRowKind`
    行种类门；无第二套历史/状态/输出权威，不修改 S2-01/S2-02/S2-03 既有
    公开行为。
  - **状态总是派生、不信任调用方输入**：每次转移后用 canonical 优先级
    `rollback-clipped > suppressed > faulted > pending > active` 重算
    `status`；外层状态获胜时保留内层 fault/pending（例如 suppressed 行保留
    fault diagnostics）。`rowId`/`historyPosition`/`featureInstanceId`/
    definition/inputs/output 身份与 revision 不变，只改 `status`、状态字段与
    per-output `validity`；不重排、不重编号。
  - **输出有效性是状态投影，不是执行 receipt**：非 active 行绝不暴露
    `valid`。suppression 把 `valid` 降为有效状态并保留既有非 `valid`
    内层有效性；unsuppress 只从该 suppression 降级（或已 `valid`）恢复
    `valid`，原本 `stale` 的仍保持 `stale`。fault/pending 清除后行回到
    `active` 时输出为 `stale`、绝不升级为 `valid`（未发生求值）。
    `lastHealthyOutputRevision` 原样保留，绝不当作 current/可消费 revision；
    本切片不推进任何 output revision。
  - **suppression（user/cascade）**：
    - suppress 目标写 `{cause:"user", reason?}`（已有 cascade 升级为 user；
      user 可刷新 reason；完全相同的 user 状态为幂等成功、`changedRowIds:[]`）。
    - 只沿**声明 input 边**级联：每个非 clipped 且当前无 suppression 的
      消费者，若某个声明输入的 source 有效状态为 `suppressed`，写
      `{cause:"cascade", causedByRowId}`；cause 取 `historyPosition` 最小
      的已抑制直接 source（与数组顺序无关，确定性）。未声明消费者不误伤。
    - rollback-clipped 行不可执行，本切片不给它们写新的内层状态。
  - **unsuppress（resume）**：只能移除 **user** suppression；纯 cascade
    suppression 不是用户意图，`history-state/no-user-suppression`。
    移除后重算整棵树的 cascade 闭包：失效 cascade 清除、仍被抑制输入阻塞
    的消费者保留/刷新确定性 cause、**其他 user suppression 绝不被覆盖**。
    目标自身若仍有被抑制输入则回到 cascade suppressed。
  - **fault**：set 仅允许 `active` 或已 `faulted`（重试可替换诊断形状）；
    `suppressed`/`rollback-clipped`/`pending` 目标 fail-closed。fault 字段
    严格校验 `code/cause/failedRevision/diagnostics/lastHealthyOutputRevision
    (<failedRevision)/releaseBlocked=true`。fault 行按 canonical 规则不得让
    active 消费者继续消费；**下游 `upstream-blocked` 传播属执行器工作，
    deferred**，因此留下 active 消费者的 fault 计划以 canonical
    `history/source-not-active` 整体拒收、零部分结果。clear 可清除外层或
    suppression/clip 内层 fault，输出只降为 `stale`（active 时）。
  - **pending/dirty**：set 仅允许 `active` 或已 `pending`；`faulted` →
    `history-state/fault-pending-conflict`，`suppressed`/`rollback-clipped`
    fail-closed。`dirtyRowIds` 必须非空数组（如给出）、每项为 opaque 行 id、
    去重、引用存在行，且该行在计划后有效状态为 `pending`；结果按
    `historyPosition` 升序归一化，输入顺序不影响结果。clear 时若另一 pending
    行仍把目标列为 dirty → `history-state/dirty-row-in-use`。**pending/dirty
    闭包向下游传播属 AIRR 开放问题 5，deferred**；留下 active 消费者的
    pending 计划以 canonical `history/source-not-active` 整体拒收。
  - **rollback/Final/paused/edit-to-creation：明确 deferred**。本切片只读取
    `rollback.clipped` 做优先级/允许状态判断；cursor 持久化、Final 预览、
    paused regeneration、edit-to-creation 仍属 S2-03/executor/D-R6。
  - 纯函数、无时钟/随机、无输入数组/对象 mutation；失败返回
    `{ok:false, code, diagnostics:[{code,message,path,details?}],
    rows: 原始输入副本, ...}` 且不暴露任何转移 payload。
- `luban-cad/packages/shared/src/modeling/history-state.test.ts`（**31 tests**）。
- `luban-cad/packages/shared/tsconfig.test.json`：新增该测试到测试类型检查
  范围（一行 include）。

### 1.1 稳定错误码

新增（`history-state/*` 转移族）：

| code | 含义 |
|---|---|
| `history-state/unknown-row` | 目标行或 dirty 行不存在 |
| `history-state/invalid-request` | rowId 非 opaque 行 id、options 非对象或含未知键 |
| `history-state/invalid-reason` | `reason` 存在但非非空字符串 |
| `history-state/invalid-fault` | fault 字段形状/域/诊断/releaseBlocked/lastHealthy 非法 |
| `history-state/invalid-pending` | pending spec 非对象/缺 sinceRevision/域非法/dirtyRowIds 非数组或稀疏 |
| `history-state/invalid-dirty-row` | dirty 项不是 opaque、prototype-safe 行 id |
| `history-state/duplicate-dirty-row` | 同一 dirty 行在列表内重复 |
| `history-state/dirty-row-not-pending` | dirty 行在计划后不是 `pending` |
| `history-state/dirty-row-in-use` | 清 pending/suppress 等会使被引用的 dirty 行不再 pending |
| `history-state/no-user-suppression` | unsuppress 目标没有 user suppression（cascade 不可单独 resume） |
| `history-state/not-faulted` | clear fault 时目标无 fault |
| `history-state/not-pending` | clear pending 时目标无 pending |
| `history-state/fault-pending-conflict` | fault 将生效却仍带 pending（或反向 set pending） |
| `history-state/suppressed-target` | 对 suppressed 行 set fault/pending |
| `history-state/rollback-clipped-target` | 对 rollback-clipped 行 set fault/pending |

复用（不新增第二族）：canonical `history/*`（`source-not-active`、
`invalid-suppression`、`invalid-pending`、`unknown-source-row`、
`status-mismatch` 等）与 S2-01 `history-schema/unsupported-row-kind`。

### 1.2 API（内部，未导出）

- `planSuppressHistoryRow(rows, rowId, options?)`（options: `{reason?}`）
- `planUnsuppressHistoryRow(rows, rowId)`
- `planSetHistoryRowFault(rows, rowId, faultSpec)` / `parseHistoryRowFaultSpec`
- `planClearHistoryRowFault(rows, rowId)`
- `planSetHistoryRowPending(rows, rowId, pendingSpec)`
- `planClearHistoryRowPending(rows, rowId)`
- 常量/类型：`HISTORY_STATE_SCHEMA_VERSION`、`HISTORY_STATE_FAULT_CAUSES`、
  `HISTORY_STATE_ISSUE_CODES`、`HistoryStateError`、
  `HistoryStatePlanResultV1`、`HistoryRowFaultSpecV1`、`HistoryRowPendingSpecV1`。
- 结果投影：`effectiveStatus`、`changedRowIds`、`cascadeAddedRowIds`、
  `cascadeClearedRowIds`、`dirtyRowIds`、`suppressedRowIds`、
  `userSuppressedRowIds`、`cascadeSuppressedRowIds`、`faultedRowIds`、
  `pendingRowIds`（后两者按有效状态投影）。

## 2. 测试与验证（真实结果）

- 新 suite：**31/31 PASS**（`history-state.test.ts`，2026-12-10 实际运行）。
- 回归（未改）：canonical `history-contract.test.ts` **50/50**、S2-01
  `history-schema.test.ts` **32/32**、S2-02 `history-ports.test.ts`
  **22/22**、S2-03 `history-edit.test.ts` **26/26**；五 suite 合计
  **161/161 PASS**。
- shared 全量：**66 files / 2298 tests PASS**
  （`pnpm --filter @luban-cad/shared run test`，含
  `tsc -p tsconfig.test.json`）。
- shared build：**PASS**（`tsc`）。
- test 类型检查：**PASS**（`tsc -p tsconfig.test.json`）。
- 新文件 scoped eslint：**PASS**（未跑/未宣称全仓 lint 无既存无关错误）。
- 覆盖：suppress 叶子/链式级联/只沿声明边/独立分支不误伤/user 升级与原因
  刷新/幂等；unsuppress 只清 user、user 不被 resume 覆盖、cascade cause 按
  historyPosition 确定性与闭包重算、rollback-clipped 外层优先；fault set
  叶子/重试替换/pending/suppressed/clipped/active-consumer 拒绝/字段形状
  （cause、releaseBlocked、lastHealthy、sparse diagnostics、未知键、字符串
  revision）/clear 后 stale 不冒充 valid/内层 fault 清除/unsuppress 暴露
  fault/fault+pending 冲突；pending set/clear、dirty 存在性/去重/原型键/
  数字 id/非 pending 引用/反向 dirty 引用/排序确定性/更新存量 pending/
  faulted/suppressed/clipped 拒绝/active-consumer 拒绝；全部失败路径
  zero partial result、input 不变、diagnostics 单条且 path 非空；成功路径
  deep-frozen 输入不变、返回新解析对象；乱序输入结果一致；无时钟/随机。

## 3. 冻结确认（未 `--update`）

| 检查 | 结果 |
|---|---|
| `node scripts/check-modeling-freeze.mjs` | PASS：modeling-contract/1 + **36 modules**（sha256:1107c3542b1a…）；`history-state.ts` 不在导出图/冻结表面 |
| `node scripts/check-contract-freeze.mjs` | PASS：Feature RPC 1.90.0（sha256:7ac34ebd…）、LubanRpc 1.1.0（sha256:f0992a0c…） |
| `node scripts/check-rpc-validator-freeze.mjs` | PASS（sha256:999a686d…） |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；仅 `WARN source.dirty=true`（工作树未提交，release mode 会拒绝；本切片不发布） |

未改 `src/modeling/index.ts`、`interfaceVersion`、RPC、backend/web/viewer、
BIS/schema 迁移或能力账本总表；未改 S2-01/S2-02/S2-03 源码与其测试。

## 4. 仍开放 / 阻塞（不假实现）

- **AIRR 未批准**：`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08` 仍 Draft/Pending；
  **D-R5/D-R6 未决**（含 ports/multi-output 范围、legacy snapshot/迁移、
  rollback cursor 持久化）。
- **执行/持久化未做**：suppression/fault/pending 的实际 BIS/iModel 写入、
  EditTxn、零写负例、undo 组（S2-06）、push/冷开/重开一致性、状态审计。
- **fault 下游传播 deferred**：`upstream-blocked` 的消费者传播、faulted 行
  release blocker 的产品化消费未实现；当前计划对留下 active 消费者的
  fault/pending 变更 fail-closed（canonical `history/source-not-active`）。
- **dirty closure / paused regeneration deferred**（AIRR 开放问题 5）：
  暂停/恢复、dirty 闭包计算、pending 与 autosave/push 边界未实现。
- **last-healthy 展示 deferred**：只保留字段；树/诊断/筛选/BOM/装配的
  “仅显示、不可消费”产品行为未实现。
- **Final/paused/edit-to-creation/rollback 状态重写 deferred**：本切片不重写
  `rollback`/`status`/cursor，不持久化 cursor。
- **RPC/UI/能力**：RPC 注册、`interfaceVersion` bump、web/viewer UI、
  能力翻转与 CCB 配对发布均未做。
- StandaloneDb/真栈 e2e、Onshape live 1:1（W0-B P1A / W0-C 仍
  not-collected）、旧 `Suppressed` boolean 兼容/迁移。
- 任何未来把该内部模块提升为导出/RPC 的决定都需要批准的 AIRR/ADR + CCB。

## 5. 不宣称

- 不宣称 S2-04 完成、AIRR 批准、D-R5/D-R6 已决、suppression 级联/fault/
  pending 已产品化、last-healthy/paused/undo 可用、P1-A/Phase 1/Onshape
  1:1、Gate/Stage/release。
- 不宣称任何执行、持久化、事务、BIS、dirty closure 或下游传播行为已验证；
  本证据只覆盖 shared 内部纯状态计划/校验。
- Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。

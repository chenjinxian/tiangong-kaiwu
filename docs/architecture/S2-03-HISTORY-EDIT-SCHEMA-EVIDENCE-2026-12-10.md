# S2-03 历史编辑 schema 共享切片证据（2026-12-10）

> 状态：**Internal shared schema slice evidence；不是 RPC/产品接口、不是
> 历史编辑执行器/持久化实现、不是 rollback cursor/Final/paused/edit-to-creation
> 产品行为、不是 Onshape 1:1、不是 Gate/release 证据。**
> 默认内部模块、**默认 off**（未接 RPC/执行器/持久化/能力开关），不导出到
> frozen public modeling surface；未 commit/push。
> AIRR `AIRR-P1A-HISTORY-EDIT-2026-12-08` 仍为 **Draft / Pending**；
> **D-R5（Ports/multi-output 范围）与 D-R6（legacy snapshot/迁移，含 cursor
> 持久化）仍未决**。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。

---

## 1. 实现范围（仅 schema/计划/校验）

新增 internal shared 模块（不在 `src/modeling/index.ts` 导出）：

- `luban-cad/packages/shared/src/modeling/history-edit.ts`
  - `HISTORY_EDIT_SCHEMA_VERSION = 'map-history-edit/1'`。
  - 复用 canonical `HistoryRow` / `validateHistoryRows`（唯一跨行权威）与
    S2-01 `assertS2HistoryRowKind` 行种类门；无第二套历史/输出/端口权威，
    不修改 S2-01/S2-02 既有公开行为。
  - **位置压缩策略（明确）**：所有成功计划返回唯一、连续的
    `historyPosition = 1..N`（insert N+1；delete N-1；reorder 保持 N）。
    `rowId` 不变、绝不由位置派生（canonical 解析拒绝数字/`__proto__` 类 id，
    `history/invalid-row-id`）；未移动行的位置可能被重编号（canonical
    只要求 `rowId`/身份/outputs 稳定）。插入行自带的 `historyPosition` 被
    目标位置替换，不作为权威。
  - **treeIndex 不在本切片**：canonical 行无 `treeIndex`；编辑只处理
    `historyPosition`，显示序不可能影响执行序。
  - **insert**：`position` 1..N+1；插入后压缩重编号并跑 canonical 跨行校验。
    新 consumer 落在 producer 之前、重复 `rowId`/`featureInstanceId`、未知源、
    自引用、端口/类型/修订不匹配等均整体拒收（canonical 稳定码），
    **零部分结果**；producer-before-consumer 由 canonical 同一实现保证。
  - **delete（首切片仅叶子行）**：要求该行没有任何引用——声明的 input 消费者、
    cascade suppression `causedByRowId` 引用、pending `dirtyRowIds` 引用。
    任一存在 → `history-edit/delete-row-in-use`（带 consumers/references
    details）；**不级联删除、不静默改指**。删除后剩余行压缩重编号，
    `rowId`/身份/outputs 不变。
  - **reorder**：移动单行或**连续组**；组必须非空、请求内无重复、在当前历史
    序中连续，组内顺序保持（请求顺序不作为执行顺序）。先对全部依赖边
    （input 边 + cascade cause 边）做目标序检查，任何跨越 →
    `history-edit/reorder-crosses-dependency`（带 offending edge details）；
    随后 canonical 校验作为最终权威。所有行压缩重编号。
  - **rollback（纯位置计划，不重写状态）**：`cursor` 0..N 将行分为可执行
    prefix 与 clipped suffix，返回 `activeRowIds`/`clippedRowIds`。
    **不**重写 `rollback`/`status`/output validity，**不**持久化 cursor；
    应用 `rollback-clipped` 状态、last-healthy、cursor 持久化、Final/paused
    仍属 S2-04/executor/D-R6。
  - **suppression/fault/pending 状态转移**：明确 **deferred（S2-04）**；
    本模块只读取既有引用字段用于 delete/reorder 守卫，不实现状态机
    （不假实现）。
  - 纯函数、无时钟/随机、无输入数组/对象 mutation；失败返回
    `{ok:false, code, diagnostics:[{code,message,path,details?}], rows: 原始输入副本, ...}`，
    不暴露半编辑树。
- `luban-cad/packages/shared/src/modeling/history-edit.test.ts`（26 tests）。
- `luban-cad/packages/shared/tsconfig.test.json`：新增该测试到测试类型检查
  范围（一行 include）。

### 1.1 稳定错误码

新增（`history-edit/*` schema 族）：

| code | 含义 |
|---|---|
| `history-edit/invalid-insert-position` | insert 位置非 1..N+1 整数 |
| `history-edit/delete-row-in-use` | 行仍被 input/cascade/pending-dirty 引用；叶子删除不级联 |
| `history-edit/invalid-reorder-target` | reorder 目标非 1..N-k+1 整数 |
| `history-edit/reorder-group-empty` | 组为空或非数组 |
| `history-edit/reorder-group-duplicate` | 组内重复 `rowId` |
| `history-edit/reorder-group-not-contiguous` | 组在当前历史序中不连续 |
| `history-edit/reorder-crosses-dependency` | reorder 将 consumer 移到 producer 之前，或将 cascade 行移到 cause 之前 |
| `history-edit/invalid-rollback-cursor` | cursor 非 0..N 整数 |

复用（不新增第二族）：canonical `history/*`（`duplicate-row-id`、
`duplicate-feature-instance-id`、`unknown-row`、`forward-reference`、
`self-reference`、`unknown-source-row`、`unknown-source-port`、
`port-type-mismatch`、`output-revision-mismatch`、`source-not-active`、
`source-output-invalid`、`duplicate-position`、`invalid-row-id`、`invalid-row`
等）与 S2-01 `history-schema/unsupported-row-kind`。

### 1.2 API（内部，未导出）

- `planInsertHistoryRow(rows, insertedRow, position)`
- `planDeleteHistoryRow(rows, rowId)`
- `planReorderHistoryRow(rows, rowId, toPosition)`
- `planReorderHistoryGroup(rows, rowIds, toPosition)`
- `planHistoryRollbackClip(rows, cursor)`（纯位置计划，返回 active/clipped ids）
- 常量：`HISTORY_EDIT_SCHEMA_VERSION`、`HISTORY_EDIT_ISSUE_CODES`、
  `HistoryEditError`、`HistoryEditPlanResultV1`、`HistoryRollbackClipResultV1`。

## 2. 测试与验证（真实结果）

- 新 suite：**26/26 PASS**（`history-edit.test.ts`，2026-12-10 实际运行）。
- S2-01 回归：`history-schema.test.ts` **32/32 PASS**（未改）；
  S2-02 回归：`history-ports.test.ts` **22/22 PASS**（未改）；
  canonical `history-contract.test.ts` **50/50 PASS**；四 suite 合计
  **130/130 PASS**。
- shared 全量：**65 files / 2267 tests PASS**（`pnpm --filter @luban-cad/shared
  run test`，含 `tsc -p tsconfig.test.json`；工作树同时含其他进行中模块，
  非本切片计数）。
- shared build：**PASS**（`tsc`）。
- test 类型检查：**PASS**（`tsc -p tsconfig.test.json`）。
- 新文件 scoped eslint：**PASS**（未跑/未宣称全仓 lint 无既存无关错误）。
- 覆盖：insert 首/中/尾/空树、位置替换、producer-after-consumer
  `history/forward-reference`、重复 rowId/feature owner、数字 rowId、
  越界/非整数位置、deferred row kind、输入数组乱序确定性、零部分结果、
  冻结输入不变；delete 叶子/中间叶子、input/cascade/pending-dirty 引用
  `delete-row-in-use`、unknown row、压缩重编号；reorder 单行/连续组、组内
  顺序保持、依赖跨越（input 与 cascade cause）、空/重复/非连续/未知组、
  目标越界、乱序确定性；rollback 0/N/中间 cursor、越界/非整数、非法基树；
  failure/diagnostics 形状与全成功路径不 mutation。

## 3. 冻结确认（未 `--update`）

| 检查 | 结果 |
|---|---|
| `node scripts/check-modeling-freeze.mjs` | PASS：modeling-contract/1 + **36 modules**（sha256:1107c3542b1a…）；`history-edit.ts` 不在导出图/冻结表面。工作树 `index.ts` 另有其他并行切片的既存改动（`sketch-dimension-expression`），本切片未修改 `index.ts` |
| `node scripts/check-contract-freeze.mjs` | PASS：Feature RPC 1.90.0（sha256:7ac34ebd…）、LubanRpc 1.1.0（sha256:f0992a0c…） |
| `node scripts/check-rpc-validator-freeze.mjs` | PASS（sha256:999a686d…） |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；仅 `WARN source.dirty=true`（工作树未提交，release mode 会拒绝；本切片不发布） |

未改 `src/modeling/index.ts`、`interfaceVersion`、RPC、backend/web/viewer、
BIS/schema 迁移或能力账本总表；未改 S2-01/S2-02 源码与其测试。

## 4. 仍开放 / 阻塞（不假实现）

- **AIRR 未批准**：`AIRR-P1A-HISTORY-EDIT-2026-12-08` 仍 Draft/Pending；
  **D-R5/D-R6 未决**（含 rollback cursor 持久化、legacy snapshot/迁移）。
- **执行/持久化未做**：insert/delete/reorder 的实际 BIS/iModel 写入、事务、
  零写负例、undo 组（S2-06）、冷开/重开一致性；rollback 状态重写、
  last-healthy、Final 预览、paused regeneration、edit-to-creation。
- **suppression/fault/pending 状态转移**：deferred 到 S2-04；本切片只做
  引用守卫。
- **RPC/UI/能力**：RPC 注册、`interfaceVersion` bump、web/viewer UI、
  能力翻转与 CCB 配对发布均未做。
- StandaloneDb/真栈 e2e、Onshape live 1:1（W0-B P1A / W0-C 仍
  not-collected）。
- 任何未来把该内部模块提升为导出/RPC 的决定都需要批准的 AIRR/ADR + CCB。

## 5. 不宣称

- 不宣称 S2-03 完成、AIRR 批准、D-R5/D-R6 已决、历史编辑可用、
  rollback/Final/paused 可用、P1-A/Phase 1/Onshape 1:1、Gate/Stage/release。
- 不宣称任何执行、持久化、事务、undo 或 BIS 行为已验证；本证据只覆盖
  shared 内部纯计划/校验。
- Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。

# Parity 能力与示例对齐程序（公共索引）

> 本目录只放**脱敏、可公开**的对齐状态与判定规则。原始 live 证据、逐示例 oracle、原始内核错误码与私有仓路径留在私有仓（`onshape-parity-data`、`imodel-native`、`luban-backend`）。
>
> 当前规划入口：`docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`；任务字典：`docs/superpowers/specs/phase1-task-registry.json`。旧的 Phase 1 145 行矩阵/437 backlog 是历史输入，不再作为当前派工依据。

## 1. 单一事实源

| 事实源 | 位置 | 作用 |
|---|---|---|
| C-C0 能力矩阵 | [`C0-CAPABILITY-TRACEABILITY-MATRIX.md`](./C0-CAPABILITY-TRACEABILITY-MATRIX.md) / JSON | 147 行（126 registry + 21 非 registry）；规划覆盖，不是证据 |
| C-002 装配矩阵 | [`C002-ASSEMBLY-CAPABILITY-MATRIX.md`](./C002-ASSEMBLY-CAPABILITY-MATRIX.md) / JSON | 48 行；covered 41 / excluded 3 / out-of-scope 4 |
| 能力账本 | [`CAPABILITY-LEDGER.md`](./CAPABILITY-LEDGER.md) / [`capability-ledger.json`](./capability-ledger.json) | 唯一能力状态来源；当前 `full=0` |
| 状态词/容差 | [`STATUS-DEFINITIONS.md`](./STATUS-DEFINITIONS.md) | `full/partial/gated/blocked-*` 与 `strict/approx/blocked` |
| 内核边界 | [`KERNEL-BOUNDARIES.md`](./KERNEL-BOUNDARIES.md) | ACIS 许可/能力/边界结论（脱敏） |
| 公共示例目录 | `public-catalog.input.json`、`feature-depth-matrix.md`、`public-catalog-downgrade-20261119.md` | 示例/参数分支状态；approx 必须显式标注 |
| 旧 Phase 1 矩阵/backlog | `phase1-parity-matrix.json`、`phase1-execution-backlog.json`、`PHASE-1-EXECUTION-BACKLOG-2026-12-08.md` | 历史输入；被 2026-12-12 的 330 行任务登记册取代 |
| A0 PAR-001 矩阵基线与行处置 | [`A0-PAR-001-MATRIX-BASELINE-2026-12-14.md`](./A0-PAR-001-MATRIX-BASELINE-2026-12-14.md) / [`a0-par-001-row-disposition-register-2026-12-14.json`](./a0-par-001-row-disposition-register-2026-12-14.json) | 195 行（C0 147 + C002 48）disposition/owner/证据目标登记；**新增，未改变生成物**；规划登记，非证据、不升级 `supported` |
| A0 PAR-005 账本变更控制 | [`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md`](./A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md) / [`a0-par-005-ledger-change-log.json`](./a0-par-005-ledger-change-log.json) | evidenceId/升级降级/override 规则与 append-only 空台账；**新增，未改变生成物**；规则未机器强制，账本仍 `full=0` |

## 2. 历史文档

- `ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`、两份 checklist 保留为历史采集计划/生成物。
- 旧 W0 会话队列/runbook/worksheet/results/gap-capture/session-plan 已于 2026-12-12 清理（见 `docs/HISTORY.md`）。
- 旧 `2026-11-19-onshape-full-parity.md` 仍是历史主线参考，不是当前派工入口。

## 3. 生成与校验

```bash
# 能力账本
node scripts/parity/build-capability-ledger.mjs
node scripts/parity/verify-capability-ledger.mjs

# 公共示例目录
node scripts/parity/build-public-catalog.mjs
node scripts/parity/verify-public-catalog.mjs

# C-C0 / C-002 矩阵（生成/校验）
node scripts/parity/build-c0-traceability.mjs
node scripts/parity/build-c002-assembly-traceability.mjs
```

> `covered` / `gap 0` / `catalog-only` / `strict` 都不是 `supported`/`full`；状态只按证据升级。

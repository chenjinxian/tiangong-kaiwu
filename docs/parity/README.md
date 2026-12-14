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
| Q1 PAR-002 C-C0 行证据登记 | [`Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md`](./Q1-PAR-002-C0-ROW-EVIDENCE-2026-12-14.md) / [`q1-par-002-c0-row-evidence-register-2026-12-14.json`](./q1-par-002-c0-row-evidence-register-2026-12-14.json) | 147 行逐行 `not-evidenced`（141 covered + 6 disposition-only）、0 evidenceId、0/141 覆盖、120 AIRR 缺口显式；**新增，未改变生成物**；E0 登记；非证据/非 `supported`/`full` |
| Q1 PAR-003 C-002 行处置与证据登记 | [`Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md`](./Q1-PAR-003-C002-ROW-EVIDENCE-2026-12-14.md) / [`q1-par-003-c002-row-evidence-register-2026-12-14.json`](./q1-par-003-c002-row-evidence-register-2026-12-14.json) | 48 行（covered 41 / excluded 3 / out-of-scope 4）；41/41 `not-evidenced`；7/7 Owner 记录 `pending-owner-record`；**新增，未改变生成物**；E0 登记；非证据/非 `supported`/`full` |
| Q1 PAR-004 F-2-01 blocked-evidence | [`Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md`](./Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md) / [`q1-par-004-f-2-01-blocked-evidence-2026-12-14.json`](./q1-par-004-f-2-01-blocked-evidence-2026-12-14.json) | blocked-evidence 草案；F-2-01 `not-collected`、Owner 书面签收 pending、`OS-LIVE-F-2-01-*` 记录 0 条；**新增，未改变生成物**；E0 草案；非 live 证据/非签收 |
| Q1 PAR-006 全量 parity 只读审计 | [`Q1-PAR-006-PARITY-AUDIT-2026-12-14.md`](./Q1-PAR-006-PARITY-AUDIT-2026-12-14.md) / [`q1-par-006-parity-audit-2026-12-14.json`](./q1-par-006-parity-audit-2026-12-14.json) | 147+48=195；证据覆盖 0/195；差异 D-01..D-15 全未关闭；整改 R-01..R-11 pending；**新增，未改变生成物**；E0 审计；非 release/`full` |
| Q1 Q-002/Q-003 solver 语料计划（draft） | [`Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md`](./Q1-Q-002-2D-SOLVER-CORPUS-PLAN-2026-12-14.md) / [`solver-corpus/2d/corpus-manifest.draft.json`](./solver-corpus/2d/corpus-manifest.draft.json)；[`Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md`](./Q1-Q-003-3D-SOLVER-CORPUS-PLAN-2026-12-14.md) / [`solver-corpus/3d/corpus-manifest.draft.json`](./solver-corpus/3d/corpus-manifest.draft.json) | 2D 语料域/3D 10 Mate + 4 Relations 计划与骨架清单（`skeleton`/`not-collected`/`executed:false`）；SolverCore 不存在、NS-003..008 未实现；**新增，未改变生成物**；E0 计划；非证据 |
| Q1 Q-004 内核一致性 harness（draft） | [`Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md`](./Q1-Q-004-KERNEL-CONFORMANCE-HARNESS-DESIGN-2026-12-14.md) / [`kernel-conformance-harness.contract.draft.json`](./kernel-conformance-harness.contract.draft.json) | harness 设计（I-K1..I-K8 全 `not-run`）与契约草案（`draft`/`executed:false`/`results:[]`）；N-C1/N-201..204 未交付；**新增，未改变生成物**；E0 设计；非证据 |

> **Q1 新增工件口径**：以上 Q1 行为 E0 登记/计划；均**新增，未改变生成物**（未改 C0/C002 矩阵、能力账本、overrides、overlay、schema、PAR-001 登记 JSON 或生成器）；**非证据/非 `supported`/`full`**；`covered`/`gap 0`/`catalog-only` 不构成完成度或证据；独立 runner/真栈资源未排期。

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

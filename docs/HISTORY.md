# 文档历史索引（2026-10-29 整理）

本文件只保留已删除内容的索引。旧正文从 Git 历史恢复：

```bash
git log --all -- <path>
git show <commit>:<path>
```

| 主题 | 旧路径 | 说明 |
|---|---|---|
| M0–M5 web 重写 | docs/superpowers/plans/2026-10-21-web-next-*、2026-10-22-* | 已完成，当前前端见 `luban-cad/apps/web` |
| M6 草图/教程 | docs/superpowers/plans/2026-10-23-*、2026-10-24-* | 已完成 |
| B1–B5 特征契约 | docs/superpowers/plans/2026-10-27-feature-contracts-* | 已完成，契约以 `luban-cad/packages/shared` 源码为准 |
| M-A3/M-A4/M-A5.1 | docs/superpowers/plans/2026-10-28-* | 已完成 |
| Isomantle | docs/superpowers/plans/2026-10-27-isomantle-* | C0/C4 已记录，C1–C3 暂停 |
| 旧架构/审计 | docs/DEEP_ANALYSIS.md、docs/E2E_TEST_REPORT.md | 已删除 |
| 旧发布说明 | docs/RELEASE-backend-20261027b.md | 已删除；现行发布说明见 `docs/RELEASE-backend-20261129b.md` |
| 旧 dev 编排 | luban-cad/docker-compose.yml、luban-cad/docker-compose.dev.yml | 已删除；后端源码（modeling-server、webhook-agent）迁至私有仓 `luban-backend`，dev 编排的旧 `modeling-server` 源码构建上下文不复存在；根 `docker-compose.yml` 为唯一部署权威 |
| 平台文档总仓 | 仓外 `platform-docs` 目录 | 2026-10-29 整仓删除（HEAD `830f2ad`，无远端配置）；内容不迁移，主仓 `docs/` 为唯一文档根 |

> 历史文档中的旧目录名（`apps/web-next`、`viewer-next`、`viewer-core`、`web-viewer` 等）
> 只描述当时状态，不代表当前结构。当前结构见根 `README.md` 与 `luban-cad/README.md`。

其余已删除计划/设计可按 `git log --all -- docs/superpowers/` 枚举；本索引只列主题级条目，
恢复单篇时使用 `git show <删除前提交>:<path>`。

---

## 2026-12-12 第二轮大幅清理（551 篇 Markdown + 3 个旧 JSON）

口径：Owner 明确“尽可能全部清理不要的文档”。本轮**保留当前决策与当前工作所需**，删除历史 ADR、旧 AIRR、旧状态/审计/证据、superpowers 计划稿、旧 release notes 与过时根文档。清理前备份：仓库外 `tiangong-cleanup-20261212/docs-before-prune2.tar.gz`。删除后 `docs/` 约 153 篇 Markdown。

**保留**（约 153 篇 Markdown）：
- 当前规则/入口：`README.md`、`HISTORY.md`、`DEVELOPMENT-RULES.md`、`CLAUDE.md`、`Deployment-Guide.md`、`PORTS.md`、`UPSTREAM_SYNC.md`、`ITWINJS_CORE_MODIFICATIONS.md`、`RELEASE-CHECKLIST.md`、`WEBHOOK_CONFIG.md`、最新预览 release note。
- 当前架构/派工：`LATEST-TECHNICAL-ARCHITECTURE`、`PRODUCT-GOALS`、`INTERFACE-FREEZE-MATRIX`、`CANONICAL-SOURCES`、`CANONICAL-CONFLICT-DECISIONS`、`EXCEPTIONS`、`CONTRACT-CHANGE-BOARD`、`AIRR-TEMPLATE`、`PROJECT-TEAM-ASSIGNMENT`、`OWNER-APPROVAL`。
- 当前决策：`ADR-MAP-*`、`ADR-P1A-*`、选定的 `ADR-G2-*`/`ADR-G0-*`/`ADR-TOPOLOGY-ID-*`、`ADR-SOLVERCORE`。
- 当前 AIRR：`AIRR-VOLUME-*`、`AIRR-CATALOG-*`、`AIRR-AF-2-*`、首切片/阻断处置、`AIRR-EVALUATOR`、`SOLVERCORE` 冻结提案、`FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET`、`CCB-20261211-001`。
- 当前能力/证据：C-C0/C-002 矩阵、能力账本、状态定义、内核边界、`docs/evidence` 三份。
- 参考/运维：`docs/research`、`docs/operations`、`docs/api-specs`、`docs/contracts`、任务/决策 JSON。

**删除**（约 551 篇 Markdown + 3 个旧 JSON）：
- `docs/adr/*.md`（27）：历史 ADR；当前决策保留在 `docs/architecture/ADR-*`。
- `docs/superpowers/**/*.md`（125）：历史计划/spec；仅保留 `phase1-task-registry.json`、`phase1-decisions.json`。
- `docs/architecture` 历史文档（约 377）：旧 ADR、旧 AIRR、AF/status/audit/evidence/route/plan 等，不属于当前规则/当前 AIRR/当前决策的部分。
- `docs/parity` 旧过程稿（6+3 JSON）：旧 W0/Phase 1/airr-coverage/旧矩阵，不属于当前矩阵/账本/状态的部分。
- 根 `docs/` 旧文档（约 15）：旧 Architecture/ROADMAP/ONBOARDING/MIGRATION/BREP 渲染/live replication/旧 release notes 等。

> 本轮不保留历史证据链原文；需要追溯时从 Git 历史或上述仓库外备份恢复。当前 `docs/README.md` 已重写为剩余文档索引。

---

## 2026-12-12 第一轮文档/记忆清理（48 个文档；记忆另行清理）

口径：删除**无现行入链或已被取代的过程稿/议程/状态快照/旧计划/已知错误对比稿**；ADR、AIRR、E0–E4 证据、发布 provenance 不删除。清理前 docs 与 memory 已备份到仓库外 `tiangong-cleanup-20261212`（`docs-before-cleanup.tar.gz`、`memory-before-cleanup.tar.gz`）。被删除的跟踪文件可从 Git 历史恢复；未跟踪文件使用上述备份。

| 旧路径 | 原因 |
|---|---|
| `docs/superpowers/plans/2026-10-30-b-model-p2.md` | 0 入链；B 模型 p2 已被 ADR-0001 与后续实现取代 |
| `docs/architecture/AG1-ASSEMBLY-PROTOTYPE-STATUS-2026-12-08.md` | 时点状态快照；后续证据/架构收口取代 |
| `docs/architecture/AG1-QUERY-RESOLVE-STATUS-2026-12-08.md` | 时点状态快照；后续证据/架构收口取代 |
| `docs/architecture/AG1-SKETCH-V2-RPC-STATUS-2026-12-08.md` | 时点状态快照；后续证据/架构收口取代 |
| `docs/architecture/AIRR-P1-BATCH2-REVIEW-AGENDA-2026-12-08.md` | 纯评审议程；决定已落入 DECISIONS/OWNER-APPROVAL |
| `docs/architecture/AIRR-P1-BATCH3-REVIEW-AGENDA-2026-12-08.md` | 纯评审议程；决定已落入 DECISIONS/OWNER-APPROVAL |
| `docs/architecture/AIRR-P1-BATCH4-REVIEW-AGENDA-2026-12-08.md` | 纯评审议程；决定已落入 DECISIONS/OWNER-APPROVAL |
| `docs/architecture/AIRR-P1-BATCH5-REVIEW-AGENDA-2026-12-08.md` | 纯评审议程；决定已落入 DECISIONS/OWNER-APPROVAL |
| `docs/CONSTRAINT-SOLVER-COMPARISON.md` | 文件自认历史存档且含已知事实错误；被 ADR-SOLVERCORE/当前代码取代 |

**追加强制删除 38 篇（Owner 2026-12-12 裁决；接受保留文档中的历史引用断链）**：

| 组 | 路径 |
|---|---|
| AG1 状态快照（5） | `architecture/AG1-SKETCH-OUTPUT-STATUS-2026-12-08.md`、`AG1-SKETCH-SOLVER-STATUS-2026-12-08.md`、`AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md`、`AG1-PHASE-B-STATUS-2026-12-06.md`、`AG1-RPC-V2-WRITE-STATUS-2026-12-07.md` |
| parity W0 过程稿（8） | `parity/ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、`W0-EXECUTION-RUNBOOK-*`、`W0A-SESSION-1-WORKSHEET/RESULTS/GAP-CAPTURE-*`、`W0A-SESSION-PLAN-*`、`W0B-P1A-SESSION-PLAN-*`、`W0C-TREE-UI-SESSION-PLAN-*` |
| Phase 1 / V2 旧计划（11） | `architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`、`PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`、`PHASE-1-REMAINING-BACKLOG-2026-12-10.md`、`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`、`PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md`、`PHASE-1A-TEST-AND-EVIDENCE-MATRIX-2026-12-08.md`、`PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md`、`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`、`V2-ONLY-EXECUTION-PLAN-2026-12-08.md`、`V2-PROGRESS-CHECKPOINT-2026-12-09.md`、`V2-DISPLAY-PICK-PLAN-2026-12-08.md` |
| 旧评审/完成报告（5） | `superpowers/plans/2026-11-06-capability-coverage-examples.md`、`superpowers/specs/2026-12-11-p01-p02-p04-p12-p15-review.md`、`2026-12-11-p05-p06-p10-p14-review.md`、`2026-12-11-plan-fix-verification.md`、`2026-12-12-five-task-completion-report.md` |
| Phase 0.5 / P1 旧任务清单（6） | `architecture/P1-MASTER-TASK-LIST-2026-11-29.md`、`P1-NEXT-GOALS-2026-12.md`、`PHASE-0.5-1C-B-MBD-PMI-MATERIALS-TABLES-2026-12.md`、`PHASE-0.5-1C-M-SHEET-METAL-FRAMES-FLEX-2026-12.md`、`PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md`、`PHASE-0.5-W3-W4-SPIKE-PLAN-2026-12.md` |
| 根目录旧设计稿（3） | `baseline-reliability-design.md`、`IMODEL_AUTO_RECOVERY_DESIGN.md`、`UI-ONSHAPE-PARITY-2026-11-02.md` |
| 旧工作总文档（1） | `architecture/PROJECT-WORK-MASTER-2026-12-12.md`（被 `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` 取代） |

**同轮处理**：
- `docs/README.md` 重写为当前入口/派工/契约/能力/研究/运维的简明索引；旧状态流水不再置于主索引。
- 第一轮保留旧 release notes 与 ADR/AIRR/证据；第二轮已清理除最新 preview 外的旧 release notes，并只保留当前 ADR/AIRR/证据模板（见上一节）。
- 过时记忆：删除 16 个旧状态/重复记忆，合并为 `project-map-ag-contract-decisions-20261205.md` 与 `project-gate-stage-history-20261130-1205.md`；保留规则/许可/架构/环境/证据类记忆。

---

## 2026-12-08 v2-only 清理（6 个文件）

口径：Owner 指令 `architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`；只删除
过期/已取代、无 ADR/AIRR/证据引用的文档。删除前已创建仓库外私有备份
（不透明引用 `BACKUP-20261208-224522`）。ADR/AIRR/证据/历史决策不在本次删除范围。

| 旧路径 | 原因 |
|---|---|
| `docs/tool-integrations/README.md` | 0 入链；工具集成方案过期，Markup 与当前 workspace/禁用约束冲突 |
| `docs/tool-integrations/ACCU_DRAW_INTEGRATION.md` | 0 入链；历史 how-to，无证据链 |
| `docs/tool-integrations/SOLID_PRIMITIVES_INTEGRATION.md` | 0 入链；历史 hook 方案，未证明采用 |
| `docs/tool-integrations/VIEW_CLIP_INTEGRATION.md` | 0 入链；历史 hook 方案 |
| `docs/tool-integrations/MARKUP_INTEGRATION.md` | 0 入链；依赖未在 workspace 的 `@itwin/core-markup`，与 Markup 禁用冲突 |
| `docs/SKETCH-CONSTRAINT-WORKFLOW.md` | 仅 README 单条链接；2026-04 MongoDB + SolveSpace WASM 设计稿，已被 solver-neutral/worker/v2 路线取代 |

---

## 2026-11-25 文档清理（15 篇）

口径：删除**无现行入链、已被取代的纯执行计划/草稿**；被 ADR/AIRR/现行方案引用的历史证据保留。
现行执行方案见 [`architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`](./architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)；
索引口径见 [`README.md`](./README.md)。

| 旧路径 | 原因 |
|---|---|
| `docs/superpowers/plans/2026-10-27-backlog-item4-portfolio.md` | 2026-10-27 立项总控；任务已完成/被后续计划取代，无现行入链 |
| `docs/superpowers/plans/2026-10-27-hub-p2-p3-backlog.md` | imodelhub P2/P3 长尾 backlog；已完成/被后续 Gate 文档取代 |
| `docs/superpowers/plans/2026-10-29-cleanup-backends.md` | 历史后端整理执行计划；已完成 |
| `docs/superpowers/plans/2026-10-29-cleanup-docs-kernel-engine.md` | 历史内核/引擎仓整理执行计划；已完成 |
| `docs/superpowers/plans/2026-10-29-cleanup-main-repo.md` | 历史主仓整理执行计划；已完成 |
| `docs/superpowers/plans/2026-10-29-multibody-perf-baseline.md` | 历史性能基线与 subentity/multibody 计划配套；已被后续基线/证据取代 |
| `docs/superpowers/plans/2026-10-29-multibody-perf-guard.md` | 历史性能护栏执行计划；已完成 |
| `docs/superpowers/plans/2026-10-29-subentity-selection.md` | 历史子实体选择实施计划；已完成 |
| `docs/superpowers/plans/2026-11-03-render-default-onshape-select.md` | 渲染默认值执行计划；已完成，被 `BREP-RENDERING-2026-11-03.md`/ADR-G0-06 覆盖 |
| `docs/superpowers/plans/2026-11-04-onshape-parity-batch1-gate.md` | Batch 1 门禁执行计划；已完成，后续 parity 以 2026-11-19 全量计划为准 |
| `docs/superpowers/plans/2026-11-10-blocked-examples-capability.md` | 阻塞示例能力切片台账；切片已完成，能力状态以能力账本/registry 为准 |
| `docs/superpowers/plans/2026-11-21-sketch-external-refs-s1.md` | S1 实施计划；已被批准的 ADR-0024/AIRR 2026-11-21 取代 |
| `docs/superpowers/specs/2026-10-29-m-a5.2-subentity-selection-perf-design.md` | 旧子实体选择/性能设计；被后续实现与证据取代 |
| `docs/superpowers/specs/2026-10-29-project-cleanup-design.md` | 旧整理设计；其配套执行计划已全部删除 |
| `docs/superpowers/specs/2026-11-03-render-default-onshape-select-design.md` | 旧渲染默认值设计；被 `BREP-RENDERING-2026-11-03.md`/ADR-G0-06 覆盖 |

**保留说明**：`2026-11-10-onshape-all-parts-master.md`、`2026-11-11-live-onshape-ui-replication.md`、
`2026-11-09-ps-blocker-*.md`、`2026-11-06-example-coverage-continuous.md`、
`2026-11-05-sketch-feature-capability-backlog.md`、`2026-11-05-imprint-face-extrude-airr.md`、
`2026-11-09-sketch-external-refs-async-airr.md`、`2026-11-12-loft-multisection-airr.md`、
`2026-10-30-b-model-*.md`、`2026-10-21-web-onshape-parity-design.md`、
`2026-11-04-onshape-batch1-gap-matrix.md` 等仍被 ADR/AIRR/现行方案引用，作为历史证据保留。

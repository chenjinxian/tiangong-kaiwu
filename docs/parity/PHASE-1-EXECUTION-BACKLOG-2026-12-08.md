# Phase 1 执行 Backlog（机器生成，2026-12-08）

> 状态：**Proposed planning only；不是 AIRR/ADR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 进展。**
> 本文件由 `node scripts/parity/build-phase1-execution-backlog.mjs` 生成；请勿手工修改。
> 机器可读：`docs/parity/phase1-execution-backlog.json`；主计划：`docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`。
> Gate：**G0 NO-GO; G1 formal 0/15; G2 not frozen; G3 not started; Stage 1 not started; no release**。

## 1. 计数

| 分组 | 数量 | 说明 |
| --- | --- | --- |
| 总任务 | 437 | 含 145 matrix-row + 145 evidence-row |
| AIRR | 35 | 全部 Draft / Pending Owner；未批准 |
| ADR | 5 | 全部 DRAFT；未批准 |
| 使能/工作包（enabler） | 59 | S1–S8 + F-2..F-17 |
| 矩阵行（matrix-row） | 145 | 145/145 行全覆盖 |
| 证据行（evidence-row） | 145 | 145/145 行全覆盖 |
| 内核/许可 | 17 | blocked/gated |
| 测试 | 10 | 含真栈/oracle/视觉/规模 |
| 发布 | 7 | 无 release；均被 Gate/AIRR 阻塞 |
| carry-over | 14 | 仅登记文档中有依据的遗留项 |

### 1.1 按状态

| 状态 | 数量 |
| --- | --- |
| not-started | 140 |
| in-progress | 6 |
| draft | 5 |
| pending-owner | 41 |
| blocked | 194 |
| blocked-evidence | 4 |
| blocked-license | 11 |
| blocked-kernel | 26 |
| decided | 2 |
| accepted-residual | 1 |
| closed | 2 |
| out-of-scope | 5 |

### 1.2 按波次

| 波次 | 数量 |
| --- | --- |
| W0 | 127 |
| W1 | 25 |
| W2 | 41 |
| W3 | 58 |
| W4 | 29 |
| W5 | 55 |
| W6 | 41 |
| W7 | 61 |

### 1.3 按阶段

| 阶段 | 数量 |
| --- | --- |
| P1A | 371 |
| P1B | 52 |
| P2 | 6 |
| P1A/P1B | 5 |
| P1A/P1B/P2 | 3 |

### 1.4 矩阵证据状态（来自 phase1-parity-matrix.json）

| onshapeEvidence.status | 行数 |
| --- | --- |
| not-collected | 140 |
| reviewed | 5 |

> `reviewed=5`（SK-C13/C20/K10/K14/K15）仅为 Owner 确认、无第二人复核；`accepted=0`。
> 未 accepted 不得标 `F`；Draft AIRR 覆盖不等于批准/实现。

## 2. AIRR 任务（35，全部 Draft / Pending Owner）

| ID | Wave | 状态 | 来源 | blockedBy | 备注 |
| --- | --- | --- | --- | --- | --- |
| P1-AIRR-IDENTITY-WIRING | W1 | pending-owner | docs/architecture/AIRR-P1A-IDENTITY-WIRING-2026-12-08.md | — | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 覆盖 S1-01..S1-06；Region/Topology/Naming/迁移为可选拆分名，由本 AIRR 覆盖。 |
| P1-AIRR-SOLVER-WORKER | W1 | pending-owner | docs/architecture/AIRR-P1A-SOLVER-WORKER-2026-12-08.md | P1-ADR-CONTINUITY-CAPABILITY-GATE | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 D-2026-12-08-02 只批准 core 端口；drag/inference/诊断/性能扩展仍待批；CONFORMANCE/DIAGNOSTICS/INTERACTION/LICENSE 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。 |
| P1-AIRR-HISTORY-SCHEMA | W2 | pending-owner | docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md | — | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 只覆盖 schema/DTO/read projection；insert/delete/reorder/rollback 等由 S2-03..06 各自 AIRR 实现。 |
| P1-AIRR-PORTS-MULTIOUTPUT | W2 | pending-owner | docs/architecture/AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md | P1-AIRR-HISTORY-SCHEMA | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 先做 Split 双侧 / Mirror new-body 两个垂直切片；Pattern/Boolean/Composite 多输出后置。 |
| P1-AIRR-HISTORY-EDIT | W3 | pending-owner | docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md | P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PORTS-MULTIOUTPUT | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 suppression/fault/preview/undo 组由 S2-04..06 实现。 |
| P1-AIRR-SUPPRESSION-FAULT | W3 | pending-owner | docs/architecture/AIRR-P1A-SUPPRESSION-FAULT-2026-12-08.md | P1-AIRR-HISTORY-SCHEMA | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 覆盖 user/cascade suppression、fault/pending、last-healthy 不可消费。 |
| P1-AIRR-PREVIEW-PLAN | W3 | pending-owner | docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md | P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PORTS-MULTIOUTPUT, P1-AIRR-HISTORY-EDIT | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 覆盖 planDigest、commit stale 拒绝、receipt、冷缓存 fail-closed。 |
| P1-AIRR-UNDO-GROUP | W3 | pending-owner | docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md | P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PREVIEW-PLAN | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 覆盖 push 边界、per-user 所有权、CommandJournal 权威。 |
| P1-AIRR-SKETCH-DOMAIN | W1 | pending-owner | docs/architecture/AIRR-P1A-SKETCH-DOMAIN-2026-12-08.md | P1-AIRR-IDENTITY-WIRING, P1-AIRR-SOLVER-WORKER | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 伞形验收，不重复实现；8 份子 AIRR 逐族实现；W0-A 70 行为门。 |
| P1-AIRR-FEATURE-PLATFORM | W3 | pending-owner | docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md | P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PORTS-MULTIOUTPUT | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 几何实现归特征族 AIRR；W0-B 特征 live 为门。 |
| P1-AIRR-DATA-MINIMUM | W4 | pending-owner | docs/architecture/AIRR-P1A-DATA-MINIMUM-2026-12-08.md | P1-AIRR-IDENTITY-WIRING | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 完整 Configurations/PDM/branch/merge 不在本 AIRR。 |
| P1-AIRR-UI-FRAMEWORK | W5 | pending-owner | docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md | — | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 每 UI 行 Onshape live 为门；覆盖 F-1 入口框架（D-R10）。 |
| P1-AIRR-EVIDENCE-SCALE | W5 | pending-owner | docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md | — | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 证据体系本身不构成功能完成。 |
| P1-AIRR-S4-ENTITIES | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-ENTITIES-2026-12-08.md | P1-AIRR-IDENTITY-WIRING, P1-AIRR-SOLVER-WORKER, P1-ADR-CONIC-SLOT-SCHEMA, P1-ADR-TEXT-GLYPH-PROVIDER | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Conic 新 kind、Slot relation、Text in-scope（Batch 1 D-R1/D-R2）；W0-A SK-C01..C21 live 为门。 |
| P1-AIRR-S4-CONSTRAINTS | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-CONSTRAINTS-2026-12-08.md | P1-AIRR-IDENTITY-WIRING, P1-AIRR-SOLVER-WORKER, P1-ADR-INTERSECTION-QUADRANT-CONSTRAINTS, P1-ADR-CONTINUITY-CAPABILITY-GATE | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Intersection/Quadrant 新 kind、G2/G3 能力门（Batch 1 D-R11/D-R12）；W0-A SK-K01..K18 live 为门。 |
| P1-AIRR-S4-DIMENSIONS | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-DIMENSIONS-2026-12-08.md | P1-AIRR-IDENTITY-WIRING, P1-AIRR-SOLVER-WORKER | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 auto-driven + 提示/回执（Batch 1 D-R4）；W0-A SK-D01..D10 live 为门。 |
| P1-AIRR-S4-EDIT | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-EDIT-2026-12-08.md | P1-AIRR-S4-ENTITIES, P1-ADR-SKETCH-EDIT-RELATIONS | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 relation-owned + 稳定实例 ID + skip（Batch 1 D-R3）；禁止独立副本。 |
| P1-AIRR-S4-DIAGNOSTICS | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-DIAGNOSTICS-2026-12-08.md | P1-AIRR-SOLVER-WORKER, P1-AIRR-S4-CONSTRAINTS, P1-AIRR-UI-FRAMEWORK | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 G10/G11 归外部/输出/迁移；W0-A SK-G01..G09 live 为门。 |
| P1-AIRR-S4-EXTERNAL | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-EXTERNAL-2026-12-08.md | P1-AIRR-IDENTITY-WIRING, P1-AIRR-S4-CONSTRAINTS | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 linked/version 显式后续；Intersection gated、Pierce line/arc only、spline/ellipse fail-closed。 |
| P1-AIRR-S4-OUTPUT | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-OUTPUT-2026-12-08.md | P1-AIRR-S4-ENTITIES, P1-AIRR-IDENTITY-WIRING | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 v2 默认 off；conic/slot/text-glyph/下游 UI 未闭合。 |
| P1-AIRR-S4-MIGRATION | W1 | pending-owner | docs/architecture/AIRR-P1A-S4-MIGRATION-2026-12-08.md | P1-AIRR-S4-OUTPUT, P1-ADR-CONIC-SLOT-SCHEMA, P1-CO-X30 | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 legacy snapshot 保留 + 上限 + 压缩/GC（Batch 1 D-R13）；X-30 recreate-only。 |
| P1-AIRR-F2 | W5 | pending-owner | docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PORTS-MULTIOUTPUT, P1-KL-THICKEN, P1-KL-ENCLOSE | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Thicken blocked-license、Enclose 待内核/许可 ADR；W0-B live 为门。 |
| P1-AIRR-F3 | W5 | pending-owner | docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PORTS-MULTIOUTPUT, P1-KL-FACE-BLEND, P1-KL-BODY-DRAFT | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Face Blend/Body Draft 待内核/许可 ADR；W0-B live 为门。 |
| P1-AIRR-F4 | W5 | pending-owner | docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-HISTORY-SCHEMA, P1-KL-RIB, P1-KL-HOLE-STANDARDS, P1-KL-EXTERNAL-THREAD | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Rib/External Thread 待内核/许可 ADR；Hole 钻表/标准孔径/螺纹数据待版本/许可；F-4-04 为 P1B。 |
| P1-AIRR-F5 | W5 | pending-owner | docs/architecture/AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PORTS-MULTIOUTPUT, P1-KL-CURVE-PATTERN | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Curve Pattern 待内核/许可 ADR；Split 双侧/Mirror new-body 端口消费 S2-02。 |
| P1-AIRR-F7 | W5 | pending-owner | docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-IDENTITY-WIRING, P1-KL-DELETE-FACE, P1-KL-REPLACE-MODIFY-FACE | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Delete Face 当前 blocked-kernel edge-only；Replace/Modify 待内核/许可 ADR；拓扑引用消费 S1。 |
| P1-AIRR-F8 | W5 | pending-owner | docs/architecture/AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-IDENTITY-WIRING, P1-KL-SURFACES-CURVES | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Plane 仅 offset、Helix/MC 未实现；Assembly mate 不在本 AIRR。 |
| P1-AIRR-F9 | W5 | pending-owner | docs/architecture/AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-DATA-MINIMUM | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Variable 为 P1A；Derived/Query/Composite/Tag 为 P1B；Add Custom Features 为 P2/out-of-scope。 |
| P1-AIRR-F13-F15 | W3 | pending-owner | docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-AIRR-HISTORY-SCHEMA, P1-AIRR-PORTS-MULTIOUTPUT, P1-AIRR-HISTORY-EDIT, P1-AIRR-SUPPRESSION-FAULT, P1-AIRR-UI-FRAMEWORK | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 横切语义；消费 S2-02/03/04/06，不重复实现。 |
| P1-AIRR-F6 | W7 | pending-owner | docs/architecture/AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-KL-SURFACES-CURVES, P1-KL-DECAL-DISPLAY | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 三行均为 P1B；Emboss Help 缺页须先采 live；Decal 非几何且需显示管线 ADR。 |
| P1-AIRR-F10 | W7 | pending-owner | docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-KL-SURFACES-CURVES | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 曲面/曲线内核/连续性/偏差待 ADR/spike。 |
| P1-AIRR-F11 | W7 | pending-owner | docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-KL-SHEETMETAL-FRAMES | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 钣金/框架/Flex PCB 内核/许可/标准库待 ADR/spike。 |
| P1-AIRR-F12 | W7 | pending-owner | docs/architecture/AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08.md | P1-AIRR-FEATURE-PLATFORM, P1-KL-MBD-STEP | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 STEP 导出 blocked-license fail-closed；Custom Tables 为 P2 依赖。 |
| P1-AIRR-F16 | W7 | pending-owner | docs/architecture/AIRR-P1B-F16-CONFIGURATIONS-2026-12-08.md | P1-AIRR-DATA-MINIMUM, P1-AIRR-FEATURE-PLATFORM | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Assembly 配置归装配域、FeatureScript 配置归 P2。 |
| P1-AIRR-F17 | W7 | pending-owner | docs/architecture/AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08.md | — | Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。 Batch 0 D-R9 确认 P2/out-of-scope；不实现、不占位；重启需独立 ADR/安全/Legal/沙箱评审。 |

## 3. ADR 任务（5，全部 DRAFT）

| ID | Wave | 状态 | 来源 | 备注 |
| --- | --- | --- | --- | --- |
| P1-ADR-TEXT-GLYPH-PROVIDER | W1 | draft | docs/architecture/ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md | DRAFT；未批准。不是实现依据；ADR 通过前不得写产品代码。 解析器/字体资产/用户导入/CJK/许可待定；未批准不引入依赖、不实现 Text。 |
| P1-ADR-SKETCH-EDIT-RELATIONS | W2 | draft | docs/architecture/ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md | DRAFT；未批准。不是实现依据；ADR 通过前不得写产品代码。 生成实体/稳定实例 ID/regeneration/Region/undo；旧副本只读不自动转换。 |
| P1-ADR-CONIC-SLOT-SCHEMA | W2 | draft | docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md | DRAFT；未批准。不是实现依据；ADR 通过前不得写产品代码。 rho 分类/Region；Slot width/cap/多链/branch；v1 slotWidth 只读；schema 草案非冻结。 |
| P1-ADR-INTERSECTION-QUADRANT-CONSTRAINTS | W2 | draft | docs/architecture/ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md | DRAFT；未批准。不是实现依据；ADR 通过前不得写产品代码。 绑定/provenance/catalog 16→18/开放闭合/失败；schema 草案非冻结。 |
| P1-ADR-CONTINUITY-CAPABILITY-GATE | W1 | draft | docs/architecture/ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md | DRAFT；未批准。不是实现依据；ADR 通过前不得写产品代码。 G2/G3 需 conformance 门；未通过保持 gated；sketch/continuity-unsupported fail-closed。 |

## 4. S1–S8 工作包

| ID | 标题 | Wave | 状态 | blockedBy | 备注 |
| --- | --- | --- | --- | --- | --- |
| P1-EN-S1-01 | S1-01 草图实体/顶点/约束/尺寸持久 ID 产品接线 | W1 | blocked | P1-AIRR-IDENTITY-WIRING | AIRR 未批准；不得写产品代码。REGION-LIFECYCLE/TOPOLOGYREF/NAMING-LIFECYCLE/IDENTITY-MIGRATION 子 AIRR 名称为可选拆分（父 AIRR 已覆盖），需先补 AIRR 或由父 AIRR 明确覆盖。 |
| P1-EN-S1-02 | S1-02 RegionRef/签名/RegionId + tombstone/split/merge lineage | W1 | blocked | P1-EN-S1-01, P1-AIRR-IDENTITY-WIRING, P1-AIRR-S4-OUTPUT | 依赖 S1-01；面积翻转/split/merge/删除/冷开 0 silent retarget；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。 |
| P1-EN-S1-03 | S1-03 TopologyRef body/face/edge/vertex/workspace/validity | W1 | blocked | P1-EN-S1-01, P1-AIRR-IDENTITY-WIRING | 0/>1 fail-closed、跨 body/workspace、stale pin；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）；X-33 为 interim。 |
| P1-EN-S1-04 | S1-04 Naming 生命周期/retire/split/merge/幂等/审计 | W1 | blocked | P1-EN-S1-01, P1-EN-S1-02, P1-EN-S1-03, P1-AIRR-IDENTITY-WIRING | 删除退役、重复分配 0、审计可查；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。 |
| P1-EN-S1-05 | S1-05 迁移/dual-read/旧 fixture/回滚 | W1 | blocked | P1-EN-S1-04, P1-AIRR-IDENTITY-WIRING, P1-CO-X30 | 旧 fixture、unknown version 拒绝、回滚；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）；X-30 recreate-only。 |
| P1-EN-S1-06 | S1-06 产品启用/配对发布/UI 只读门 | W1 | blocked | P1-EN-S1-05, P1-REL-PAIRED-RELEASE | 真栈 + 冷开 + push；无 legacy 回退；未批准前保持 v2 默认 off。 |
| P1-EN-S2-01 | S2-01 History row/tree schema（rowKind/historyPosition/treeIndex/status/inputs/outputs） | W2 | blocked | P1-AIRR-HISTORY-SCHEMA, P1-EN-S1-01 | 若改 BIS 需 schema ADR；旧数据合成 legacy main。 |
| P1-EN-S2-02 | S2-02 Ports/多输出/输入绑定/port pin | W2 | blocked | P1-AIRR-PORTS-MULTIOUTPUT, P1-EN-S2-01 | Split 双端口/Mirror new-body 下游消费；每端口单生产者。 |
| P1-EN-S2-03 | S2-03 任意 insert/delete/reorder/rollback/Final/paused | W3 | blocked | P1-AIRR-HISTORY-EDIT, P1-EN-S2-01, P1-EN-S2-02 | 依赖守卫、中间编辑/回滚/重排 e2e。 |
| P1-EN-S2-04 | S2-04 Suppression 级联/fault/last-healthy 不可消费 | W4 | blocked | P1-AIRR-SUPPRESSION-FAULT, P1-EN-S2-01 | 级联抑制/恢复、fault 持久、下游重算。 |
| P1-EN-S2-05 | S2-05 Preview/commit 同一 plan/digest；零副作用 | W4 | blocked | P1-AIRR-PREVIEW-PLAN, P1-EN-S2-01, P1-EN-S2-02 | preview 零写；commit 同 digest；失败 receipt；冷缓存 fail-closed。 |
| P1-EN-S2-06 | S2-06 操作组/undo/opId/idempotency/receipt | W4 | blocked | P1-AIRR-UNDO-GROUP, P1-EN-S2-01, P1-EN-S2-02, P1-EN-S2-03, P1-EN-S2-04, P1-EN-S2-05, P1-CO-X05 | 一组=一次 undo；重试不重复；push 边界；X-05 非可逆 op 仍未关闭。 |
| P1-EN-S2-07 | S2-07 Pattern/mirror 源边/结构键；隐藏 cache 读清除 | W3 | blocked | P1-AIRR-HISTORY-EDIT, P1-EN-S2-02, P1-EN-S2-03 | 源变更 dirty 正确；跨 scope fail-closed。 |
| P1-EN-S2-08 | S2-08 多 body/merge scope/consumed 语义 | W3 | blocked | P1-AIRR-PORTS-MULTIOUTPUT, P1-EN-S2-02 | 多目标/多输出真实消费；单生产者。 |
| P1-EN-S3-01 | S3-01 Solver worker 产品化：envelope/base pins/事务边界/pool/deadline/cancel | W1 | blocked | P1-AIRR-SOLVER-WORKER, P1-KL-SOLVER-LICENSE | failed/over 零写；under outputEligible=false；worker 真栈。 |
| P1-EN-S3-02 | S3-02 Solver conformance：13/21 实体、15 约束、9 尺寸、黄金向量、双跑 | W2 | blocked | P1-AIRR-SOLVER-WORKER, P1-ADR-CONTINUITY-CAPABILITY-GATE, P1-EN-S3-01 | 代表子集双跑；solved+DOF0；solvedHash；CONFORMANCE 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。 |
| P1-EN-S3-03 | S3-03 诊断：DOF/冲突/冗余/部分冗余/畸形 + messages/UI | W4 | blocked | P1-AIRR-SOLVER-WORKER, P1-AIRR-S4-DIAGNOSTICS, P1-EN-S3-01 | 诊断 e2e；UI 与求解一致；DIAGNOSTICS 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。 |
| P1-EN-S3-04 | S3-04 交互：drag frames/inference/auto constraints/accept-as-driven | W4 | blocked | P1-AIRR-SOLVER-WORKER, P1-AIRR-S4-DIAGNOSTICS, P1-EN-S3-01, P1-EN-S3-02 | Onshape 1:1 证据；拖拽/推断/accept e2e；SKETCH-INTERACTION 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。 |
| P1-EN-S3-05 | S3-05 许可/artifact：GPL plugin、纯 SaaS、SBOM、法务、on-prem 排除 | W1 | blocked-license | P1-KL-SOLVER-LICENSE, P1-AIRR-SOLVER-WORKER | Legal/SBOM/artifact provenance；无 GPL 进客户端；SOLVER-LICENSE 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。 |
| P1-EN-S3-06 | S3-06 性能/配额：大草图 p50/p95、超时/内存/迭代上限 | W2 | blocked | P1-AIRR-SOLVER-WORKER, P1-EN-S3-01, P1-EN-S3-02 | E6；超限 fail-closed；事件循环不阻塞。 |
| P1-EN-S4-00 | S4.0 草图域父契约/全家族验收 | W1 | blocked | P1-AIRR-SKETCH-DOMAIN, P1-AIRR-IDENTITY-WIRING, P1-AIRR-SOLVER-WORKER | 伞形验收；21 实体/10 编辑/15+3 约束/9 尺寸/诊断/外部/输出/迁移。 |
| P1-EN-S4-01 | S4.1 草图 21 创建实体全家族 | W2 | blocked | P1-AIRR-S4-ENTITIES, P1-EN-S4-00, P1-ADR-CONIC-SLOT-SCHEMA, P1-ADR-TEXT-GLYPH-PROVIDER | 含 Conic/Slot/Text；W0-A SK-C01..C21 accepted 为门；未批准不实现。 |
| P1-EN-S4-02 | S4.2 草图 10 编辑工具（relation-owned 阵列/镜像/变换） | W3 | blocked | P1-AIRR-S4-EDIT, P1-EN-S4-00, P1-ADR-SKETCH-EDIT-RELATIONS | 禁止独立副本；W0-A SK-E01..E10 accepted 为门。 |
| P1-EN-S4-03 | S4.3 草图 15 手动约束 + 自动推断 + Intersection/Quadrant | W3 | blocked | P1-AIRR-S4-CONSTRAINTS, P1-EN-S4-00, P1-ADR-INTERSECTION-QUADRANT-CONSTRAINTS, P1-ADR-CONTINUITY-CAPABILITY-GATE | G2/G3 能力门；W0-A SK-K01..K18 accepted 为门。 |
| P1-EN-S4-04 | S4.4 草图 9 尺寸类 + 驱动/从动 + 单位/公差/表达式 | W3 | blocked | P1-AIRR-S4-DIMENSIONS, P1-EN-S4-00 | auto-driven + 提示/回执；W0-A SK-D01..D10 accepted 为门。 |
| P1-EN-S4-05 | S4.5 草图诊断/约束管理器/Profile inspector/拖拽/accept-as-driven | W4 | blocked | P1-AIRR-S4-DIAGNOSTICS, P1-EN-S4-00, P1-EN-S3-03 | W0-A SK-G01..G09 accepted 为门；诊断 UI 与求解一致。 |
| P1-EN-S4-06 | S4.6 草图外部引用/投影/Use/Intersection/Pierce | W4 | blocked | P1-AIRR-S4-EXTERNAL, P1-EN-S1-01, P1-EN-S4-00 | linked/version 显式后续；Pierce line/arc only；spline/ellipse fail-closed。 |
| P1-EN-S4-07 | S4.7 草图输出/SketchOutputRecord 1.0.5/RegionId/下游消费 | W4 | blocked | P1-AIRR-S4-OUTPUT, P1-EN-S4-00, P1-ADR-CONIC-SLOT-SCHEMA | conic/slot/text eligibility；v2 默认 off；下游消费门。 |
| P1-EN-S4-08 | S4.8 草图迁移/v1 双读/legacy snapshot/回滚 | W4 | blocked | P1-AIRR-S4-MIGRATION, P1-EN-S4-00, P1-EN-S4-07, P1-CO-X30 | 分类器/旧 fixture/报告未完成；X-30 recreate-only；snapshot 保留上限+GC。 |
| P1-EN-S5-01 | S5-01 Feature Manifest/paramsVersion/FeatureDefinition/OpDefinition | W3 | blocked | P1-AIRR-FEATURE-PLATFORM, P1-EN-S2-01 | 单一清单生成类型/校验/表单/DSL/AI spec；manifest/schema/CCB。 |
| P1-EN-S5-02 | S5-02 21+ FeatureType/显式 output ports/1C 登记 | W3 | blocked | P1-AIRR-FEATURE-PLATFORM, P1-EN-S5-01 | 不新增 FeatureType 直到 manifest/paramsVersion 就绪。 |
| P1-EN-S5-03 | S5-03 特征 schema/迁移/旧 fixture/回滚 | W3 | blocked | P1-AIRR-FEATURE-PLATFORM, P1-EN-S5-01, P1-CO-X30 | schema 变更=版本化+迁移+旧库 fixture+回滚。 |
| P1-EN-S6-01 | S6-01 typed tabs/version refs/config 身份 | W4 | blocked | P1-AIRR-DATA-MINIMUM, P1-EN-S1-03 | Document/Version/NamedVersion/Reference 目标；不做 Configurations UI 前的数据门。 |
| P1-EN-S6-02 | S6-02 Reference/Where Used 预留 + 旧数据迁移 | W4 | blocked | P1-AIRR-DATA-MINIMUM, P1-EN-S6-01, P1-CO-X30 | 完整 Configurations/PDM/branch/merge 不在本 AIRR。 |
| P1-EN-S7-01 | S7-01 命令/表单/选择/预览框架 | W5 | blocked | P1-AIRR-UI-FRAMEWORK | 标准工具基类/EditTools/事务；每 UI 行 Onshape live 为门。 |
| P1-EN-S7-02 | S7-02 特征树/草图诊断三面板/树交互 | W5 | blocked | P1-AIRR-UI-FRAMEWORK, P1-EN-S2-01, P1-EN-S4-05 | insert/delete/reorder/rollback/suppress 的树状态与诊断。 |
| P1-EN-S7-03 | S7-03 特征对话框全选项/默认值 1:1 | W6 | blocked | P1-AIRR-UI-FRAMEWORK, P1-EN-S7-01 | 字段顺序/默认值/单位/禁用态/HITL 以 Onshape live 为准。 |
| P1-EN-S7-04 | S7-04 预览/HITL/失败恢复/错误/i18n | W6 | blocked | P1-AIRR-UI-FRAMEWORK, P1-EN-S7-01, P1-EN-S2-05 | preview 零写、失败恢复、HITL、文案；不得假成功。 |
| P1-EN-S7-05 | S7-05 Onshape 1:1 视觉基线/回归 | W6 | blocked | P1-AIRR-UI-FRAMEWORK, P1-CO-VISUAL | 旧视觉钉版存在但不等于 Phase 1 1:1；需按 Onshape live 重建基线。 |
| P1-EN-S8-01 | S8-01 W0-A/W0-B/W0-C live 证据管线与脱敏指针 | W0 | in-progress | P1-AIRR-EVIDENCE-SCALE | 当前 reviewed=5、not-collected=140、accepted=0；只更新脱敏状态/指针。 |
| P1-EN-S8-02 | S8-02 真栈/几何 oracle/失败/冷开证据体系 | W6 | blocked | P1-AIRR-EVIDENCE-SCALE, P1-EN-S8-01 | E0–E5；无 accepted 证据不得标 F。 |
| P1-EN-S8-03 | S8-03 规模证据：200/1000 特征基线 | W6 | blocked | P1-EN-S8-02 | 性能数值未采集；不得编造基线。 |
| P1-EN-S8-04 | S8-04 CI/证据治理/freeze/bundle | W6 | blocked | P1-EN-S8-01, P1-CO-X09, P1-REL-FREEZE-BUNDLE | 托管 native CI 仍缺（X-09）；evidence 不得替代功能证据。 |

## 5. 特征族工作包 F-2..F-17

| ID | 标题 | Phase | Wave | 状态 | blockedBy | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| P1-EN-F2 | F-2 基础造体：Extrude/Revolve/Sweep/Loft/Thicken/Enclose | P1A | W5 | blocked | P1-AIRR-F2, P1-EN-S5-01, P1-KL-THICKEN, P1-KL-ENCLOSE | W0-B F-2-01..F-2-06 accepted 为门；Thicken blocked-license、Enclose 待 ADR。 |
| P1-EN-F3 | F-3 Blend/Draft：Fillet/Face Blend/Chamfer/Draft/Body Draft | P1A | W5 | blocked | P1-AIRR-F3, P1-EN-S5-01, P1-KL-FACE-BLEND, P1-KL-BODY-DRAFT | W0-B F-3-01..F-3-05 accepted 为门；Face Blend/Body Draft 待内核/许可 ADR。 |
| P1-EN-F4 | F-4 壁/孔/螺纹：Rib/Shell/Hole/External Thread | P1A/P1B | W5 | blocked | P1-AIRR-F4, P1-EN-S5-01, P1-KL-RIB, P1-KL-HOLE-STANDARDS, P1-KL-EXTERNAL-THREAD | Rib/Thread 待 ADR；Hole 标准表待版本/许可；F-4-04 为 P1B。 |
| P1-EN-F5 | F-5 Pattern/Mirror/Boolean/Split/Transform | P1A | W5 | blocked | P1-AIRR-F5, P1-EN-S5-01, P1-EN-S2-02, P1-KL-CURVE-PATTERN | W0-B F-5-01..F-5-07 accepted 为门；Curve Pattern 待 ADR；Split 端口消费 S2-02。 |
| P1-EN-F6 | F-6 Wrap/Emboss/Decal（P1B） | P1B | W7 | blocked | P1-AIRR-F6, P1-EN-S5-01, P1-KL-SURFACES-CURVES, P1-KL-DECAL-DISPLAY | 三行均为 P1B；Emboss 必须 live 采集；Decal 非几何需显示管线 ADR。 |
| P1-EN-F7 | F-7 直接编辑：Delete Part/Face、Move/Replace/Modify Face | P1A | W5 | blocked | P1-AIRR-F7, P1-EN-S1-01, P1-KL-DELETE-FACE, P1-KL-REPLACE-MODIFY-FACE | W0-B F-7-01..F-7-05 accepted 为门；Delete Face blocked-kernel。 |
| P1-EN-F8 | F-8 构造/参考：Plane/Helix/Mate Connector | P1A | W5 | blocked | P1-AIRR-F8, P1-EN-S1-01, P1-KL-SURFACES-CURVES | W0-B F-8-01..F-8-03 accepted 为门；Helix/MC 未实现。 |
| P1-EN-F9 | F-9 参数化复用：Variable/Derived/Query/Composite/Tag | P1A/P1B/P2 | W5 | blocked | P1-AIRR-F9, P1-EN-S5-01, P1-EN-S6-01 | Variable P1A；Derived/Query/Composite/Tag P1B；Custom P2/out-of-scope。 |
| P1-EN-F10 | F-10 曲面 7 工具/曲线 11 工具（P1B） | P1B | W7 | blocked-kernel | P1-AIRR-F10, P1-EN-S5-01, P1-KL-SURFACES-CURVES | 曲面/曲线内核/连续性/偏差待 ADR/spike。 |
| P1-EN-F11 | F-11 钣金/框架/Flex PCB（P1B） | P1B | W7 | blocked-kernel | P1-AIRR-F11, P1-EN-S5-01, P1-KL-SHEETMETAL-FRAMES | 钣金/展开/标准库/许可待 ADR/spike。 |
| P1-EN-F12 | F-12 MBD/材料/外观/表格（P1B） | P1B | W7 | blocked-license | P1-AIRR-F12, P1-EN-S5-01, P1-KL-MBD-STEP | STEP blocked-license fail-closed；Custom Tables P2。 |
| P1-EN-F13 | F-13 特征创建/结果/端条件矩阵 | P1A | W6 | blocked | P1-AIRR-F13-F15, P1-EN-S5-01, P1-EN-S2-02 | W0-B F-13-01 accepted 为门；消费 S2 ports/history。 |
| P1-EN-F14 | F-14 Outputs/ports/多输出/多 body/merge scope | P1A | W6 | blocked | P1-AIRR-F13-F15, P1-AIRR-PORTS-MULTIOUTPUT, P1-EN-S2-02, P1-EN-S2-08 | W0-B F-14-01 accepted 为门；每端口单生产者。 |
| P1-EN-F15 | F-15 特征状态/重建/回滚/抑制 | P1A | W6 | blocked | P1-AIRR-F13-F15, P1-AIRR-HISTORY-EDIT, P1-AIRR-SUPPRESSION-FAULT, P1-EN-S2-03, P1-EN-S2-04 | W0-B F-15-01 accepted 为门；fault/pending/last-healthy 不可消费。 |
| P1-EN-F16 | F-16 Configurations（P1B） | P1B | W7 | blocked | P1-AIRR-F16, P1-EN-S6-01, P1-EN-S5-01 | Part Studio/Variable Studio 配置；Assembly 配置另域。 |
| P1-EN-F17 | F-17 Custom Features/FeatureScript 边界（P2/out-of-scope） | P2 | W7 | out-of-scope | — | Batch 0 D-R9 确认 P2/out-of-scope；不实现、不占位；未知自定义特征/表 fail-closed。 |

## 6. 内核 / 许可 / 标准库 / 字体 ADR

| ID | 标题 | Phase | 状态 | 来源 | 备注 |
| --- | --- | --- | --- | --- | --- |
| P1-KL-THICKEN | Thicken/ThickenSheet blocked-license ADR 与 Legal 裁决 | P1A | blocked-license | docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md; docs/architecture/EXCEPTIONS.md X-07 | P0-09：ACIS ThickenSheet 未授权；public 入口 fail-closed；未 Legal/ADR 前不得接线。 |
| P1-KL-ENCLOSE | Enclose 内核/许可 ADR | P1A | blocked-kernel | docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md | FreeCAD 无等价；需 TrueForm/ACIS 能力与许可裁决。 |
| P1-KL-FACE-BLEND | Face Blend 内核/许可 ADR | P1A | blocked-kernel | docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md | Rolling ball/Swept profile/hold lines 等；FreeCAD 无等价。 |
| P1-KL-BODY-DRAFT | Body Draft 内核/许可 ADR | P1A | blocked-kernel | docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md | 整体拔模/中性面/等倾线；FreeCAD 无等价。 |
| P1-KL-RIB | Rib 内核/许可 ADR | P1A | blocked-kernel | docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md | Normal/Parallel/厚度/Draft/Extend/Merge ribs；FreeCAD 无等价。 |
| P1-KL-EXTERNAL-THREAD | External Thread 内核/许可 ADR（P1B） | P1B | blocked-kernel | docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md | ANSI/ISO 尺寸/TPI/Pitch/装饰螺纹；标准数据/内核能力待裁决。 |
| P1-KL-DELETE-FACE | Delete Face（Heal/Cap/Leave open）内核 ADR | P1A | blocked-kernel | docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md | 当前 blocked-kernel edge-only；Heal/Cap 需内核能力。 |
| P1-KL-REPLACE-MODIFY-FACE | Replace Face / Modify Fillet 内核 ADR | P1A | blocked-kernel | docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md | Replace/Modify 待内核/许可 ADR。 |
| P1-KL-CURVE-PATTERN | Curve Pattern 内核 ADR | P1A | blocked-kernel | docs/architecture/AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md | 路径/方向/锁面/失败；FreeCAD 无等价。 |
| P1-KL-SURFACES-CURVES | 曲面/曲线内核、连续性与偏差 ADR/spike | P1A/P1B | blocked-kernel | docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md; docs/architecture/AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08.md | Surface 7/Curve 11/Helix/Wrap/Emboss；连续性/偏差/许可待 ADR。 |
| P1-KL-SHEETMETAL-FRAMES | 钣金/框架/Flex PCB 内核、标准库与许可 ADR | P1B | blocked-kernel | docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md | 展开图/折弯/标准型材/许可待 ADR/spike。 |
| P1-KL-MBD-STEP | STEP/IGES/healing blocked-license 与 MBD 导出 ADR | P1B | blocked-license | docs/architecture/AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08.md; docs/architecture/EXCEPTIONS.md X-07 | P0-09：3D InterOp/STEP/healing 未授权；入口必须 fail-closed。 |
| P1-KL-FONT-GLYPH | Text glyph/font provider 资产与字体许可 ADR | P1A | blocked-license | docs/architecture/ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md | 解析器/字体资产/用户导入/CJK/缓存/安全/许可待定；ADR 未批准不引入依赖。 |
| P1-KL-HOLE-STANDARDS | Hole 钻表/标准孔径/螺纹数据版本与许可 ADR | P1A | blocked-license | docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md | 标准表数据版本/许可/来源必须可审计；未批准前 Hole 标准孔径不得宣称。 |
| P1-KL-SOLVER-LICENSE | libslvs GPL 纯 SaaS 边界/SBOM/绳墨替换 conformance | P1A | blocked-license | docs/architecture/ADR-G2-06-native-constraint-solver.md; docs/architecture/EXCEPTIONS.md X-08 | 禁止进客户端/on-prem；SBOM/legal/provenance；绳墨替换需 conformance。 |
| P1-KL-TRUEFORM-BACKEND | TrueForm 第二后端/几何持久化边界 ADR 与许可复核 | P1A | pending-owner | docs/architecture/ADR-G0-05-geometry-persistence-trueform.md; docs/architecture/EXCEPTIONS.md X-07 | 真形只经 SolidKernel.h；SAB 兼容/双后端一致性/迁移/回滚未完成。 |
| P1-KL-DECAL-DISPLAY | Decal 非几何显示管线 ADR | P1B | pending-owner | docs/architecture/AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08.md | Decal 非几何；需独立显示管线 ADR，不得先做材质 UI 再定管线。 |

## 7. 测试 / 发布 / carry-over

### 7.1 测试

| ID | 标题 | Wave | 状态 | 来源 | 备注 |
| --- | --- | --- | --- | --- | --- |
| P1-TEST-SHARED-CONTRACTS | shared 契约/单测/freeze/bundle 门 | W2 | blocked | docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md | 每次 shared 导出/语义变更同 PR 更新 contract/modeling/rpc-validator freeze。 |
| P1-TEST-STANDALONEDB | StandaloneDb/旧 fixture/迁移/回滚测试 | W3 | blocked | docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md | 旧 fixture、unknown version 拒绝、recreate-only；不得只报 jsdom。 |
| P1-TEST-REAL-STACK-SKETCH | 草图真栈 e2e（创建/编辑/约束/尺寸/诊断/冷开） | W4 | blocked-evidence | docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md | 需 accepted Onshape 证据 + 真栈；jsdom-only 不构成完成。 |
| P1-TEST-REAL-STACK-FEATURES | 特征真栈 e2e（F-2..F-9/F13-F15/F-16） | W6 | blocked-evidence | docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md | 每个特征主路径+失败/边界；W0-B accepted 为门。 |
| P1-TEST-FAILURE-COLD-OPEN | 失败/undo/redo/冷开/持久化证据 | W6 | blocked | docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md | 失败零写、undo 一组、冷开可复现；X-05 非可逆 op 仍开放。 |
| P1-TEST-GEOMETRY-ORACLE | 几何 oracle：体积/质心/bbox/实体数/面边数 | W6 | blocked-evidence | docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md | OS-GEO + XJ-E4；不得用 FreeCAD 补 oracle。 |
| P1-TEST-SOLVER-CONFORMANCE | Solver conformance/黄金向量/双跑/solvedHash | W2 | blocked | docs/architecture/AIRR-P1A-SOLVER-WORKER-2026-12-08.md | 代表子集 solved+DOF0；failed/over 零写；under outputEligible=false。 |
| P1-TEST-UI-VISUAL | Onshape 1:1 UI/视觉基线/回归 | W6 | blocked-evidence | docs/adr/0001-itwin-imodel-data-model.md; docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md#S7-09 | 旧视觉钉版存在但不等于 Phase 1；需按 Onshape live 重建。 |
| P1-TEST-PERF-200-1000 | 规模/性能：200/1000 特征、超大草图 p50/p95 | W6 | blocked | docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S8 | 无现成基线；不得编造数值；超限 fail-closed。 |
| P1-TEST-EVIDENCE-CI | 证据 CI/托管 native CI/verify-stack 门 | W6 | blocked | docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md; docs/architecture/EXCEPTIONS.md X-09 | X-09：backend feature/native/editor 未进托管 CI；需 runner/ctest/feature jobs。 |

### 7.2 发布

| ID | 标题 | Wave | 状态 | 来源 | 备注 |
| --- | --- | --- | --- | --- | --- |
| P1-REL-FREEZE-BUNDLE | contract/modeling/rpc-validator freeze 与 bundle 同批更新 | W6 | blocked | docs/architecture/INTERFACE-FREEZE-MATRIX.md; docs/architecture/EXCEPTIONS.md X-31 | X-31 已关闭但每次 validator 语义变更仍须同 PR 更新 manifest；不得绕过。 |
| P1-REL-PAIRED-RELEASE | shared → backend → web 同批次发布与版本 bump | W7 | blocked | docs/architecture/INTERFACE-FREEZE-MATRIX.md | 双端同发布；workspace 产物顺序 shared→editor→viewer；不得只发一端。 |
| P1-REL-VERIFY-STACK | verify-stack 全绿与真栈证据 | W7 | blocked | docs/DEVELOPMENT-RULES.md | verify-stack 13/13 为既有基线；本轮改动必须重跑。 |
| P1-REL-X30-NOTES | X-30 recreate-only 发布说明与旧 1.0.4 重建指引 | W7 | not-started | docs/architecture/EXCEPTIONS.md X-30 | X-30 已选 recreate-only；发布说明必须写明 pre-M3 1.0.4 文档需重建；不得宣称兼容已修复。 |
| P1-REL-NATIVE-PROVENANCE | native addon 握手导出/版本/来源进入发布 manifest | W7 | blocked | docs/architecture/EXCEPTIONS.md X-07 | 发布产物携带/记录新 addon；托管 native CI；X-07 未关闭前不得宣称运行时冻结。 |
| P1-REL-PARITY-CLOSURE | 145 行 accepted 证据 + XJ E0–E5 的 Phase 1 结项审计 | W7 | blocked | docs/parity/phase1-parity-matrix.json; docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md | accepted=0 当前；P2 两行 out-of-scope；不得以 Draft AIRR 覆盖当完成。 |
| P1-REL-GATE-DECLARATION | Gate/Stage/release 状态声明与不宣称检查 | W7 | blocked | docs/DEVELOPMENT-RULES.md; docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S6 | G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；任何变化需独立评审。 |

### 7.3 carry-over

| ID | 标题 | Wave | 状态 | 来源 | 备注 |
| --- | --- | --- | --- | --- | --- |
| P1-CO-X05 | X-05：草图 insertSketch/updateSketch 整体覆写 op 非 invertible | W2 | blocked | docs/architecture/EXCEPTIONS.md#X-05 | Undo 不完整；2026-12-31 到期。Phase 1 的 undo 组/编辑器必须先关闭或正式 HITL+审计；不得宣称可撤销完成。 |
| P1-CO-X07 | X-07：Native PSBRep 运行时握手残余仍 open | W6 | blocked | docs/architecture/EXCEPTIONS.md#X-07 | 未做：N3C 未知数值 op、N3D 快照负例、三个非 op 入口真栈、发布产物记录、托管 native CI、进程内 _nativeDb 旁路。 |
| P1-CO-X09 | X-09：backend feature/native/editor 未进托管 CI | W6 | blocked | docs/architecture/EXCEPTIONS.md#X-09 | 发布门依赖本地人工；需 Windows runner/native ctest/feature 测试 job；X-29 残余跟踪于此。 |
| P1-CO-X11 | X-11：shared strict:false / interfaceVersion 无运行时协商 | W2 | blocked | docs/architecture/EXCEPTIONS.md#X-11 | 契约漂移无法在运行时发现；Phase 1 跨版本发布前需 strict/handshake/生成类型白名单或登记例外。 |
| P1-CO-X30 | X-30：pre-M3 1.0.4 recreate-only 决策 | W1 | decided | docs/architecture/EXCEPTIONS.md#X-30 | 2026-12-07 Owner 决定 recreate-only；不构建 in-place repair；不是“兼容已修复”；发布说明需写明。 |
| P1-CO-X31 | X-31：rpc-validator freeze gate（已关闭，保持） | W2 | closed | docs/architecture/EXCEPTIONS.md#X-31 | 2026-12-07 已关闭：check-rpc-validator-freeze 冻结 v2-fields.ts token 流；后续语义变更须同 PR 更新 manifest，不得绕过。 |
| P1-CO-X32 | X-32：applyLubanCad104Migration 非跨阶段 all-or-nothing | W2 | accepted-residual | docs/architecture/EXCEPTIONS.md#X-32 | 2026-12-07 接受残余；仅支持 CLI/staged 路径；直接服务调用不在支持范围；不得宣称跨阶段全有或全无。 |
| P1-CO-X33 | X-33：TopologyBinding outputRevision 暂存 DocumentIdentity（interim） | W2 | pending-owner | docs/architecture/EXCEPTIONS.md#X-33 | FeaturePort schema ADR 未批；迁移前不得宣称 FeaturePort 完成或多 output port。 |
| P1-CO-VISUAL | visual e2e / 视觉钉版：旧基线不等于 Phase 1 Onshape 1:1 | W5 | not-started | docs/adr/0001-itwin-imodel-data-model.md; docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md#S7-09 | 旧 visual.spec 钉版为 :5300/:5301 时代；Phase 1 需按 Onshape live 重建 UI/视觉基线并纳入 CI。 |
| P1-CO-DEMO | demo 数据/展示素材清理（2026-12-07 已执行） | W0 | closed | docs/UI-ONSHAPE-PARITY-2026-11-02.md#2026-12-07-清理; docs/architecture/EXCEPTIONS.md#X-30 | 按 owner「架构/技术路线定型前不保留 demo 数据」删除未引用截图/视频；X-30 recreate-only 与此一致。 |
| P1-CO-QUADRANT-EVIDENCE | Quadrant 约束：SK-K18 已按 Owner 2026-12-08 决定新增（证据待采） | W0 | decided | docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md; docs/architecture/ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md | 2026-12-08 Owner 决定新增 SK-K18（not-collected）并重算计数；证据采集/第二人复核/实现仍待后续。未 accepted 前 Quadrant 不得标 F/不得以 K16/K17 代替。 |
| P1-CO-SLOT-LEGACY | Slot 能力口径：capability 显示 full，但实现仍走 legacy v1 slotWidth 独立副本 | W2 | pending-owner | docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md; luban-cad/apps/web capabilities/SketchSlotTool（只读审计） | ADR/决策要求 Slot relation-owned + 稳定实例 ID；现状为 legacy updateSketch + v1 slotWidth 独立几何。需校正能力账本/注释或实现 v2 relation；未校正前不得宣称 Slot full。 |
| P1-CO-FREEZE-MATRIX-189 | INTERFACE-FREEZE-MATRIX 1.89 sketch v2 状态落后于代码/证据 | W2 | pending-owner | docs/architecture/INTERFACE-FREEZE-MATRIX.md:29; docs/architecture/PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md §9.5 | 矩阵仍写“shared-only/default-off/未接 backend/web/真栈”，但公开工作树已有 web v2 路径与 checked-in 隔离真栈 e2e；需 owner/CCB 校正，不得用旧状态否定已有切片，也不得据此宣称 full。 |
| P1-CO-RPC-STATUS-OPGROUP | AG1-RPC-V2-WRITE-STATUS 的 “operation groups 未做” 表述需区分成员组未接 vs 组不存在 | W2 | pending-owner | docs/architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md:39; docs/architecture/PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md §9.5 | C7/applyFeatureOps/组 RPC 已落地，但 v2 成员组（memory-model refs）未接；状态文档应写“v2 成员组未接”，避免 S2-06 复用判断误判为“组不存在”。 |

## 8. 矩阵 145 行（实现 + 证据）

> 每行至少一个 matrix-row 任务与一个 evidence-row 任务；证据状态来自矩阵 JSON。

| 行 | Onshape benchmark | Phase | Impl Wave | 实现状态 | 证据状态 | 证据任务 | onshapeEvidence | 指针 | 覆盖 AIRR |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SK-C01 | Line | P1A | W2 | blocked | not-started | P1-EV-SK-C01 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C02 | Midpoint line | P1A | W2 | blocked | not-started | P1-EV-SK-C02 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C03 | Rectangle (corner) | P1A | W2 | blocked | not-started | P1-EV-SK-C03 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C04 | Center rectangle | P1A | W2 | blocked | not-started | P1-EV-SK-C04 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C05 | Aligned rectangle | P1A | W2 | blocked | not-started | P1-EV-SK-C05 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C06 | Circle (center) | P1A | W2 | blocked | not-started | P1-EV-SK-C06 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C07 | Circle (3-point perimeter) | P1A | W2 | blocked | not-started | P1-EV-SK-C07 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C08 | Ellipse | P1A | W2 | blocked | not-started | P1-EV-SK-C08 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C09 | Elliptical arc | P1A | W2 | blocked | not-started | P1-EV-SK-C09 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C10 | Arc (3-point) | P1A | W2 | blocked | not-started | P1-EV-SK-C10 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C11 | Center arc | P1A | W2 | blocked | not-started | P1-EV-SK-C11 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C12 | Tangent arc | P1A | W2 | blocked | not-started | P1-EV-SK-C12 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C13 | Conic | P1A | W2 | blocked | in-progress | P1-EV-SK-C13 | reviewed | OS-LIVE-SK-C13-01 | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C14 | Polygon (inscribed) | P1A | W2 | blocked | not-started | P1-EV-SK-C14 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C15 | Polygon (circumscribed) | P1A | W2 | blocked | not-started | P1-EV-SK-C15 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C16 | Spline | P1A | W2 | blocked | not-started | P1-EV-SK-C16 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C17 | Bezier | P1A | W2 | blocked | not-started | P1-EV-SK-C17 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C18 | Spline control point | P1A | W2 | blocked | not-started | P1-EV-SK-C18 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C19 | Point | P1A | W2 | blocked | not-started | P1-EV-SK-C19 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C20 | Text | P1A | W2 | blocked-license | in-progress | P1-EV-SK-C20 | reviewed | OS-LIVE-SK-C20-01 | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-C21 | Slot | P1A | W2 | blocked | not-started | P1-EV-SK-C21 | not-collected | — | AIRR-P1A-S4-ENTITIES-2026-12-08 |
| SK-E01 | Trim | P1A | W3 | blocked | not-started | P1-EV-SK-E01 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E02 | Extend | P1A | W3 | blocked | not-started | P1-EV-SK-E02 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E03 | Split | P1A | W3 | blocked | not-started | P1-EV-SK-E03 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E04 | Offset | P1A | W3 | blocked | not-started | P1-EV-SK-E04 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E05 | Fillet | P1A | W3 | blocked | not-started | P1-EV-SK-E05 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E06 | Chamfer | P1A | W3 | blocked | not-started | P1-EV-SK-E06 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E07 | Mirror | P1A | W3 | blocked | not-started | P1-EV-SK-E07 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E08 | Linear/Circular Pattern | P1A | W3 | blocked | not-started | P1-EV-SK-E08 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E09 | Transform (move/rotate/scale) | P1A | W3 | blocked | not-started | P1-EV-SK-E09 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-E10 | Use/Project | P1A | W3 | blocked | not-started | P1-EV-SK-E10 | not-collected | — | AIRR-P1A-S4-EDIT-2026-12-08 |
| SK-K01 | Coincident | P1A | W3 | blocked | not-started | P1-EV-SK-K01 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K02 | Concentric | P1A | W3 | blocked | not-started | P1-EV-SK-K02 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K03 | Parallel | P1A | W3 | blocked | not-started | P1-EV-SK-K03 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K04 | Tangent | P1A | W3 | blocked | not-started | P1-EV-SK-K04 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K05 | Horizontal | P1A | W3 | blocked | not-started | P1-EV-SK-K05 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K06 | Vertical | P1A | W3 | blocked | not-started | P1-EV-SK-K06 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K07 | Perpendicular | P1A | W3 | blocked | not-started | P1-EV-SK-K07 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K08 | Equal | P1A | W3 | blocked | not-started | P1-EV-SK-K08 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K09 | Midpoint | P1A | W3 | blocked | not-started | P1-EV-SK-K09 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K10 | Normal | P1A | W3 | blocked | in-progress | P1-EV-SK-K10 | reviewed | OS-LIVE-SK-K10-01 | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K11 | Pierce | P1A | W3 | blocked | not-started | P1-EV-SK-K11 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K12 | Symmetric | P1A | W3 | blocked | not-started | P1-EV-SK-K12 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K13 | Fix | P1A | W3 | blocked | not-started | P1-EV-SK-K13 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K14 | Curvature | P1A | W3 | blocked | in-progress | P1-EV-SK-K14 | reviewed | OS-LIVE-SK-K14-01 | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K15 | Flow | P1A | W3 | blocked | in-progress | P1-EV-SK-K15 | reviewed | OS-LIVE-SK-K15-01 | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K16 | Auto inference/auto constraints | P1A | W3 | blocked | not-started | P1-EV-SK-K16 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K17 | Intersection | P1A | W3 | blocked | not-started | P1-EV-SK-K17 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-K18 | Quadrant（椭圆/圆弧象限点） | P1A | W3 | blocked | not-started | P1-EV-SK-K18 | not-collected | — | AIRR-P1A-S4-CONSTRAINTS-2026-12-08 |
| SK-D01 | Linear/distance | P1A | W3 | blocked | not-started | P1-EV-SK-D01 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D02 | Angle | P1A | W3 | blocked | not-started | P1-EV-SK-D02 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D03 | Radius | P1A | W3 | blocked | not-started | P1-EV-SK-D03 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D04 | Diameter | P1A | W3 | blocked | not-started | P1-EV-SK-D04 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D05 | Arc length | P1A | W3 | blocked | not-started | P1-EV-SK-D05 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D06 | Spline point spacing | P1A | W3 | blocked | not-started | P1-EV-SK-D06 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D07 | Sketch-to-plane | P1A | W3 | blocked | not-started | P1-EV-SK-D07 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D08 | Centerline | P1A | W3 | blocked | not-started | P1-EV-SK-D08 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D09 | Horizontal/vertical/min-distance variants | P1A | W3 | blocked | not-started | P1-EV-SK-D09 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-D10 | Driven/driving + tolerance/units/negative rules | P1A | W3 | blocked | not-started | P1-EV-SK-D10 | not-collected | — | AIRR-P1A-S4-DIMENSIONS-2026-12-08 |
| SK-G01 | DOF/Fully/Under/Over 展示 | P1A | W4 | blocked | not-started | P1-EV-SK-G01 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G02 | Constraint manager（Type/Mode/Status） | P1A | W4 | blocked | not-started | P1-EV-SK-G02 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G03 | Profile inspector / open loops | P1A | W4 | blocked | not-started | P1-EV-SK-G03 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G04 | Conflict/redundant/partial redundant 定位 | P1A | W4 | blocked | not-started | P1-EV-SK-G04 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G05 | Auto-inference/auto-constraint on draw/drag | P1A | W4 | blocked | not-started | P1-EV-SK-G05 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G06 | Drag solving（拖拽时连续求解） | P1A | W4 | blocked | not-started | P1-EV-SK-G06 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G07 | Accept-as-driven | P1A | W4 | blocked | not-started | P1-EV-SK-G07 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G08 | Session grouping/undo/cancel | P1A | W4 | blocked | not-started | P1-EV-SK-G08 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G09 | Variables/expressions/units | P1A | W4 | blocked | not-started | P1-EV-SK-G09 | not-collected | — | AIRR-P1A-S4-DIAGNOSTICS-2026-12-08 |
| SK-G10 | External refs/projection | P1A | W4 | blocked | not-started | P1-EV-SK-G10 | not-collected | — | AIRR-P1A-S4-EXTERNAL-2026-12-08 |
| SK-G11 | v2 design/persist/edit batch | P1A | W4 | blocked | not-started | P1-EV-SK-G11 | not-collected | — | AIRR-P1A-S4-OUTPUT-2026-12-08, AIRR-P1A-S4-MIGRATION-2026-12-08 |
| F-1 | Feature framework/dialog/tree | P1A | W5 | blocked | not-started | P1-EV-F-1 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08, AIRR-P1A-FEATURE-PLATFORM-2026-12-08 |
| F-2-01 | Extrude | P1A | W5 | blocked | not-started | P1-EV-F-2-01 | not-collected | — | AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08 |
| F-2-02 | Revolve | P1A | W5 | blocked | not-started | P1-EV-F-2-02 | not-collected | — | AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08 |
| F-2-03 | Sweep | P1A | W5 | blocked | not-started | P1-EV-F-2-03 | not-collected | — | AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08 |
| F-2-04 | Loft | P1A | W5 | blocked | not-started | P1-EV-F-2-04 | not-collected | — | AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08 |
| F-2-05 | Thicken | P1A | W5 | blocked-license | not-started | P1-EV-F-2-05 | not-collected | — | AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08 |
| F-2-06 | Enclose | P1A | W5 | blocked-kernel | not-started | P1-EV-F-2-06 | not-collected | — | AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08 |
| F-3-01 | Fillet（含 variable/partial/full round） | P1A | W5 | blocked | not-started | P1-EV-F-3-01 | not-collected | — | AIRR-P1A-F3-BLEND-DRAFT-2026-12-08 |
| F-3-02 | Face Blend | P1A | W5 | blocked-kernel | not-started | P1-EV-F-3-02 | not-collected | — | AIRR-P1A-F3-BLEND-DRAFT-2026-12-08 |
| F-3-03 | Chamfer（含 distance-angle 等） | P1A | W5 | blocked | not-started | P1-EV-F-3-03 | not-collected | — | AIRR-P1A-F3-BLEND-DRAFT-2026-12-08 |
| F-3-04 | Draft | P1A | W5 | blocked | not-started | P1-EV-F-3-04 | not-collected | — | AIRR-P1A-F3-BLEND-DRAFT-2026-12-08 |
| F-3-05 | Body Draft | P1A | W5 | blocked-kernel | not-started | P1-EV-F-3-05 | not-collected | — | AIRR-P1A-F3-BLEND-DRAFT-2026-12-08 |
| F-4-01 | Rib | P1A | W5 | blocked-kernel | not-started | P1-EV-F-4-01 | not-collected | — | AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08 |
| F-4-02 | Shell（含 hollow） | P1A | W5 | blocked | not-started | P1-EV-F-4-02 | not-collected | — | AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08 |
| F-4-03 | Hole（含标准孔径/钻表/螺纹） | P1A | W5 | blocked-license | not-started | P1-EV-F-4-03 | not-collected | — | AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08 |
| F-4-04 | External Thread | P1B | W7 | blocked-kernel | not-started | P1-EV-F-4-04 | not-collected | — | AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08 |
| F-5-01 | Linear Pattern | P1A | W5 | blocked | not-started | P1-EV-F-5-01 | not-collected | — | AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08 |
| F-5-02 | Circular Pattern | P1A | W5 | blocked | not-started | P1-EV-F-5-02 | not-collected | — | AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08 |
| F-5-03 | Curve Pattern | P1A | W5 | blocked-kernel | not-started | P1-EV-F-5-03 | not-collected | — | AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08 |
| F-5-04 | Mirror（part/feature/face/new body） | P1A | W5 | blocked | not-started | P1-EV-F-5-04 | not-collected | — | AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08 |
| F-5-05 | Boolean（Union/Subtract/Intersect/Bodies） | P1A | W5 | blocked | not-started | P1-EV-F-5-05 | not-collected | — | AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08 |
| F-5-06 | Split（both sides/surface/keep tools） | P1A | W5 | blocked | not-started | P1-EV-F-5-06 | not-collected | — | AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08 |
| F-5-07 | Transform（7 modes） | P1A | W5 | blocked | not-started | P1-EV-F-5-07 | not-collected | — | AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08 |
| F-6-01 | Wrap | P1B | W7 | blocked | not-started | P1-EV-F-6-01 | not-collected | — | AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08 |
| F-6-02 | Emboss | P1B | W7 | blocked | not-started | P1-EV-F-6-02 | not-collected | — | AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08 |
| F-6-03 | Decal | P1B | W7 | blocked | not-started | P1-EV-F-6-03 | not-collected | — | AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08 |
| F-7-01 | Delete Part | P1A | W5 | blocked | not-started | P1-EV-F-7-01 | not-collected | — | AIRR-P1A-F7-DIRECT-EDIT-2026-12-08 |
| F-7-02 | Delete Face（Heal/Cap/Leave open） | P1A | W5 | blocked-kernel | not-started | P1-EV-F-7-02 | not-collected | — | AIRR-P1A-F7-DIRECT-EDIT-2026-12-08 |
| F-7-03 | Move Face（offset/translate/rotate） | P1A | W5 | blocked | not-started | P1-EV-F-7-03 | not-collected | — | AIRR-P1A-F7-DIRECT-EDIT-2026-12-08 |
| F-7-04 | Replace Face | P1A | W5 | blocked-kernel | not-started | P1-EV-F-7-04 | not-collected | — | AIRR-P1A-F7-DIRECT-EDIT-2026-12-08 |
| F-7-05 | Modify Fillet | P1A | W5 | blocked-kernel | not-started | P1-EV-F-7-05 | not-collected | — | AIRR-P1A-F7-DIRECT-EDIT-2026-12-08 |
| F-8-01 | Plane（任意面/边参考） | P1A | W5 | blocked | not-started | P1-EV-F-8-01 | not-collected | — | AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08 |
| F-8-02 | Helix | P1A | W5 | blocked | not-started | P1-EV-F-8-02 | not-collected | — | AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08 |
| F-8-03 | Mate Connector | P1A | W5 | blocked | not-started | P1-EV-F-8-03 | not-collected | — | AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08 |
| F-9-01 | Derived | P1B | W7 | blocked | not-started | P1-EV-F-9-01 | not-collected | — | AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08 |
| F-9-02 | Variable（Variable Studio/文档级） | P1A | W5 | blocked | not-started | P1-EV-F-9-02 | not-collected | — | AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08 |
| F-9-03 | Query Variable | P1B | W7 | blocked | not-started | P1-EV-F-9-03 | not-collected | — | AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08 |
| F-9-04 | Composite Part | P1B | W7 | blocked | not-started | P1-EV-F-9-04 | not-collected | — | AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08 |
| F-9-05 | Tag | P1B | W7 | blocked | not-started | P1-EV-F-9-05 | not-collected | — | AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08 |
| F-9-06 | Add Custom Features（FeatureScript） | P2 | W7 | out-of-scope | out-of-scope | P1-EV-F-9-06 | not-collected | — | AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08, AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08 |
| F-10-01 | Surface 7 tools（Offset/Boundary/Fill/Move Boundary/Ruled/Mutual Trim/Constrained） | P1B | W7 | blocked-kernel | not-started | P1-EV-F-10-01 | not-collected | — | AIRR-P1B-F10-SURFACES-CURVES-2026-12-08 |
| F-10-02 | Curve 11 tools（Projected/3D Fit/Bridging/Composite/Intersection/Trim/Isocline/Offset/Isoparametric/Edit/Routing） | P1B | W7 | blocked-kernel | not-started | P1-EV-F-10-02 | not-collected | — | AIRR-P1B-F10-SURFACES-CURVES-2026-12-08 |
| F-11-01 | Sheet Metal（14+ 工具/表/展开图） | P1B | W7 | blocked-kernel | not-started | P1-EV-F-11-01 | not-collected | — | AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08 |
| F-11-02 | Frames（profile/path/corner/cut list） | P1B | W7 | blocked-kernel | not-started | P1-EV-F-11-02 | not-collected | — | AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08 |
| F-11-03 | Flex PCB | P1B | W7 | blocked-kernel | not-started | P1-EV-F-11-03 | not-collected | — | AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08 |
| F-12-01 | MBD/PMI/GD&T/Inspection | P1B | W7 | blocked-license | not-started | P1-EV-F-12-01 | not-collected | — | AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08 |
| F-12-02 | Materials/Appearance | P1B | W7 | blocked | not-started | P1-EV-F-12-02 | not-collected | — | AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08 |
| F-12-03 | Tables（Hole/Variable/Inspection/Custom） | P1B | W7 | blocked | not-started | P1-EV-F-12-03 | not-collected | — | AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08 |
| F-13-01 | Creation type / result operation / end conditions 矩阵 | P1A | W6 | blocked | not-started | P1-EV-F-13-01 | not-collected | — | AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08, AIRR-P1A-FEATURE-PLATFORM-2026-12-08 |
| F-14-01 | Outputs/ports/多输出/多 body/merge scope | P1A | W6 | blocked | not-started | P1-EV-F-14-01 | not-collected | — | AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08, AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08, AIRR-P1A-HISTORY-SCHEMA-2026-12-08 |
| F-15-01 | Feature state/rebuild/rollback/suppression | P1A | W6 | blocked | not-started | P1-EV-F-15-01 | not-collected | — | AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08, AIRR-P1A-HISTORY-SCHEMA-2026-12-08, AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08 |
| F-16-01 | Configurations | P1B | W7 | blocked | not-started | P1-EV-F-16-01 | not-collected | — | AIRR-P1B-F16-CONFIGURATIONS-2026-12-08 |
| F-17-01 | Custom Features/FeatureScript | P2 | W7 | out-of-scope | out-of-scope | P1-EV-F-17-01 | not-collected | — | AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08 |
| FT-01 | 持久有序树 + typed rows | P1A | W6 | blocked | not-started | P1-EV-FT-01 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-02 | 任意位置 insert | P1A | W6 | blocked | not-started | P1-EV-FT-02 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-03 | 任意中间 delete | P1A | W6 | blocked | not-started | P1-EV-FT-03 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-04 | 任意 reorder（依赖守卫） | P1A | W6 | blocked | not-started | P1-EV-FT-04 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-05 | Rollback cursor/Final 预览 | P1A | W6 | blocked | not-started | P1-EV-FT-05 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-06 | Suppression 透明跳过/级联 | P1A | W6 | blocked | not-started | P1-EV-FT-06 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-07 | 查看依赖/依赖边 | P1A | W6 | blocked | not-started | P1-EV-FT-07 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-08 | 诊断/warning/fault 状态 | P1A | W6 | blocked | not-started | P1-EV-FT-08 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-09 | Variables/Variable Studio 行 | P1A/P1B | W6 | blocked | not-started | P1-EV-FT-09 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-10 | Configurations | P1B | W7 | blocked | not-started | P1-EV-FT-10 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-11 | 一组=一次 undo；push 边界 | P1A | W6 | blocked | not-started | P1-EV-FT-11 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| FT-12 | ports/多输出消费 | P1A | W6 | blocked | not-started | P1-EV-FT-12 | not-collected | — | AIRR-P1A-HISTORY-EDIT-2026-12-08, AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-01 | Ribbon/命令/能力门禁 | P1A | W6 | blocked | not-started | P1-EV-UI-01 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-02 | 特征对话框全选项/默认值 | P1A | W6 | blocked | not-started | P1-EV-UI-02 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-03 | 草图工具条/约束/尺寸 | P1A | W6 | blocked | not-started | P1-EV-UI-03 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-04 | 草图诊断三面板 | P1A | W6 | blocked | not-started | P1-EV-UI-04 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-05 | 特征树交互（insert/delete/reorder/rollback/suppress） | P1A | W6 | blocked | not-started | P1-EV-UI-05 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-06 | 选择/预览/HITL/失败恢复 | P1A | W6 | blocked | not-started | P1-EV-UI-06 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-07 | 变量/表达式/单位 UI | P1A | W6 | blocked | not-started | P1-EV-UI-07 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-08 | 配置 UI | P1B | W7 | blocked | not-started | P1-EV-UI-08 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-09 | v2 sketch read/edit UI | P1A | W6 | blocked | not-started | P1-EV-UI-09 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |
| UI-10 | 全量入口覆盖（含 gated 诚实禁用） | P1A | W6 | blocked | not-started | P1-EV-UI-10 | not-collected | — | AIRR-P1A-UI-FRAMEWORK-2026-12-08, AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08 |

## 9. 校验

```bash
node scripts/parity/build-phase1-execution-backlog.mjs
node scripts/parity/verify-phase1-execution-backlog.mjs
```

## 10. 不宣称

- 不宣称任何 AIRR/ADR 已批准；35 AIRR 全部 Draft/Pending Owner，5 ADR 全部 DRAFT。
- 不宣称任何矩阵行已实现/已 full；accepted=0。
- 不宣称 G0/G1/G2/G3/Stage 1/release 有任何进展。
- 不把 FreeCAD 或内部惯例当作 Onshape 证据。


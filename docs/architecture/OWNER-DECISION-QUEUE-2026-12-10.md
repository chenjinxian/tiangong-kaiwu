# Owner / ARB / CCB / Legal 决策队列（2026-12-10）

> **状态：决策队列（Proposed decision queue）。本文件不是批准、不是签字、不是
> CCB/ARB 会议记录、不是 AIRR/ADR 裁决、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 本文件只做三件事：(1) 汇总当前所有需要 Owner/ARB/CCB/Legal/Security/Release
> 决定的事项；(2) 给出每项的问题、可选方案与本队列**建议**（建议不等于决定）；
> (3) 按“解锁任务数量”排出先后批次与依赖图。
>
> **本文件不记录任何人的同意，也不替代任何决定记录。** 任何接受/拒绝/条件批准/
> 签收必须由对应主体另行出具 Owner 决定记录、ARB 签字、CCB 记录或 Legal 意见；
> 不得引用本文件冒充同意，不得在空白签字表中预填结论。
>
> 依据（相对路径）：
> - `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（执行视图与 R-IDs）
> - `docs/architecture/PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md`（§10.1 扩大 scope）
> - `docs/architecture/C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md`
> - `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> - `docs/architecture/EXTERNAL-REFS-USE-PIERCE-DESIGN-PROPOSAL-2026-12-10.md`
> - `docs/architecture/ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`
> - `docs/architecture/ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md`
> - `docs/architecture/V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`
> - `docs/architecture/ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md`
> - `docs/architecture/S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md`
> - `docs/architecture/AIRR-P1-BATCH2-REVIEW-AGENDA-2026-12-08.md`（D-R5/D-R6）
> - `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`（§11 S7-CCB）
> - `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md`
> - `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`（C4-OD）
> - `docs/architecture/EXCEPTIONS.md`（X-05/X-07/X-09/X-11/X-30/X-33）
> - `docs/architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`
> - `docs/architecture/OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`
> - `docs/architecture/CONTRACT-CHANGE-BOARD.md`（CCB 流程与角色）
> - `docs/parity/` 下的 W0-A/W0-B/W0-C 计划与矩阵（证据门）
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0。** 全部新能力默认
> off/test-only，产品默认仍走 v1。

---

## 0. 使用方式与口径

### 0.1 决策主体

| 主体 | 在本队列中的职责 | 不能做什么 |
|---|---|---|
| **Owner** | 产品方向、风险接受、例外到期处置、C4/C5 数据动作、预算/资源 | 不替代 ARB/CCB 签字；不自批 P0 例外 |
| **ARB** | ADR/契约冻结、schema、内核/求解器架构、`INTERFACE-FREEZE-MATRIX` 变更 | 不替代 Owner 的产品启用与发布 |
| **CCB** | 跨仓契约版本列车、签收/拆分、配对发布前置、能力口径 | 不替代 ARB 的 ADR 签字与 release owner 的发布执行 |
| **Legal** | 字体/ACIS/STEP/healing/标准件数据/求解器 GPL/SBOM | 不做技术方案裁决；其意见是 blocked-license 的解除条件 |
| **Security** | HITL/审计、X-05/X-07 类安全门、字体解析攻击面 | 不替代 Owner 的风险接受 |
| **Release owner** | 版本列车、配对发布、manifest/SBOM/签名/attestation、verify-stack | 不在契约未配对时发布 |

### 0.2 本队列的状态词

| 词 | 含义 |
|---|---|
| `PENDING` | 尚无决定记录；本队列给出建议 |
| `PENDING-DEADLINE` | 有明确到期（如 X-05 2026-12-31），到期须升级为正式决定或停止相关功能 |
| `PENDING-EVIDENCE` | 决策已可做，但实施/宣称还需证据门 |
| `DECIDED-DIRECTION` | 方向已由既有 Owner 记录确定，剩余的是执行/签收（见 §6，不在本队列重开） |

本文件所有条目的状态均为 `PENDING` 或 `PENDING-DEADLINE`；**没有任何一条因
本文件而变为已决。**

### 0.3 权威顺序（与执行视图一致）

1. Onshape live 1:1（唯一验收规范；Help 语料仅补充）；
2. `docs/parity/capability-ledger.json`（能力状态）；
3. `docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md` + JSON（437 行级任务）；
4. `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` 与 V2 计划（执行视图）；
5. 单切片证据文档（实现事实，不等于 accepted）。

本文件不修改 437 backlog、矩阵、账本或任何总表。

---

## 1. 摘要

### 1.1 规模

- 共 **33 项决策**，分 8 组：CCB/契约/发布 5 项；草图域 8 项；S2/S3/S5/S7
  平台 6 项；数据/迁移/退役 2 项；安全/合规 5 项；内核/许可 4 项；证据/基线
  2 项；下游引用修复 1 项（DQ-33）。
- 其中 **1 项有硬到期**：DQ-22（X-05，2026-12-31）。
- 其中 **4 项有长周期 Legal 前置**，应在第一批就发出评审，而不是等到实现前：
  DQ-10（字体/解析器）、DQ-27（ACIS 阻塞许可）、DQ-29（TrueForm）、
  DQ-30（求解器 GPL）。

### 1.2 最高杠杆 5 项（按“直接解锁 + 下游门”排序）

| 排名 | 决策 | 直接解锁 | 为什么最高杠杆 |
|---|---|---|---|
| 1 | **DQ-31** W0-A/W0-B live 采集 + 第二人复核 | R-GOV-05、R-EVID-01/02/07、R-PLAT-10；11 份 AIRR 的 C1 条件；DQ-04 全族翻转门 | `accepted=0` 是当前所有能力声明与产品翻转的总闸门；采集/复核有长周期，必须最先启动 |
| 2 | **DQ-01（+DQ-02）** 1.90.0 签收/冻结 + 配对发布 | R-GOV-01/02/04/07、R-C5-01、B0-12 | 把“未签字工作树”变成可审计契约基线；所有 BLOCKED-CCB 项的第一块多米诺骨牌 |
| 3 | **DQ-06** relations ADR | R-SKETCH-01..05、B0-02、C4-OD-06、C5 的 Slot/Mirror/Pattern 工具行 | 单个 ADR 解锁最大的草图能力集群（5 个 R 任务 + v1 三项工具的对等前置） |
| 4 | **DQ-14 + DQ-16** D-R5 + S2-05/06 AIRR | R-PLAT-02/03/04/05/13、R-FEAT-09/17、S5-04 前置 | S2 是 ports/历史/undo/preview 的平台主干；不解锁则 F-14、S5-04、S7 表单全部悬空 |
| 5 | **DQ-08** Offset/Fillet/Chamfer ADR | R-SKETCH-07/08/09/17/18、B0-04 | 在 Trim/Extend/Split 已真栈落地的基座上补完 v2 编辑工具族，是 C2 对等与 C5 B0-04 的直接前置 |

**荣誉提名**：DQ-22（X-05）按到期与合规必须第一批处理；DQ-19（S7）解锁整波
UI 与 manifest 表单；DQ-20（C4）是 C5 的唯一数据通道；DQ-10/27/29/30 因 Legal
长周期应最早发出。

### 1.3 版本列车建议（本队列建议，不是 CCB 决定）

| 列车 | 建议内容 | 状态 |
|---|---|---|
| **1.90.0** | 当前已累积的 v2 契约扩大 scope（见 DQ-01）；建议签收后**内容冻结**，只减不增 | 未发布、CCB 未签 |
| **1.91.0** | 1.90 落签后新增的 additive：relations/external/expression B/C/D、S5-04 DTO、S7 read RPC 等 | 未创建 |
| **2.0.0** | C5 破坏性删除 v1 方法/DTO 的主版本（DQ-21） | 未规划 |

---

## 2. 覆盖映射（对任务清单逐项）

| 任务清单条目 | 对应决策 |
|---|---|
| CCB：1.90.0 扩大 scope 签收/拆分 | DQ-01 |
| CCB：配对发布/版本/旧客户端 | DQ-02、DQ-25 |
| CCB：one-undo 默认 | DQ-03 |
| CCB：逐族产品写翻转 | DQ-04 |
| CCB：能力账本口径（sketchSlot full/partial） | DQ-05 |
| Owner/ARB：relations ADR（D-R3、实例账本、Mirror 先行） | DQ-06 |
| Owner/ARB：external refs/Use/Pierce/Intersection-Quadrant | DQ-07 |
| Owner/ARB：Offset/Fillet/Chamfer ADR | DQ-08 |
| Owner：Bezier/Midline/DXF/clipboard 政策 | DQ-09 |
| Owner/ARB/Legal：Text/font provider 与许可 | DQ-10 |
| Owner/ARB：表达式 Phase B/C/D、driven 值来源、变量传播 | DQ-11 |
| Owner/ARB：auto-driven D-R4 执行层 | DQ-12 |
| ARB/CCB：shared-vertex/merge Region ADR（C13 闭环 Region 前置） | DQ-13 |
| Owner/ARB：S2 D-R5 ports/multi-output | DQ-14 |
| Owner/ARB：S2 D-R6 snapshot/GC | DQ-15 |
| Owner：S2-05/S2-06 AIRR | DQ-16 |
| Owner/ARB/Legal：S3 C1–C6 | DQ-17 |
| ARB/CCB：S5-04 ports RPC | DQ-18 |
| Owner/ARB/CCB：S5-08/S7 UI | DQ-19 |
| Owner/ARB/CCB：C4 真实盘点/X-30 扩展 | DQ-20 |
| Owner/ARB/CCB：C5 进入 | DQ-21 |
| Security：X-05 | DQ-22 |
| Native/Release：X-07 | DQ-23 |
| DevOps/Security：X-09 | DQ-24 |
| ARB/Owner：X-11 | DQ-25 |
| ARB/CCB：X-33 | DQ-26 |
| Legal/Owner：ACIS 许可（Thicken/STEP/healing/InterOp/ExternalThread） | DQ-27 |
| ARB/Kernel：FaceBlend/BodyDraft/Rib/DeleteFace/Replace/Modify/CurvePattern/Surfaces/SheetMetal/MBD/Decal | DQ-28 |
| Owner/ARB：TrueForm | DQ-29 |
| Legal/Owner：SolverLicense（libslvs/绳墨/planegcs） | DQ-30 |
| Owner/QA：W0-A/W0-B live 采集与第二人复核 | DQ-31 |
| Owner/QA/UX：视觉/性能基线 | DQ-32 |
| Owner/ARB/CCB：关系 edit/skip/delete 后下游 RegionRefV2 re-pin/重选 | DQ-33 |

> Font 同时出现在 DQ-10 与内核/许可清单；以 DQ-10 为准，DQ-27/28 不重复裁决。

---

## 3. 决策索引

| ID | 主题 | 决策主体 | 批次 | 主要阻塞 |
|---|---|---|---|---|
| DQ-01 | 1.90.0 扩大 scope 签收、逐项登记与内容冻结 | CCB | B0 | R-GOV-01/02/04/07、R-C5-01 |
| DQ-02 | 1.90.0 配对发布、重建 dist-backend、版本/旧客户端策略 | Release + CCB（Owner/ARB 参与 2.0 方向） | B1 | R-GOV-02/07、R-DATA-08、B0-12 |
| DQ-03 | one-undo 默认值与时点 | Owner + CCB | B1 | R-GOV-03、R-PLAT-03、B0-07 |
| DQ-04 | 逐族产品默认写路径翻转阶梯 | Owner + CCB + Release | B1 | R-GOV-04、R-SKETCH-25、B0-01 |
| DQ-05 | 能力账本口径修正（`sketchSlot` full→partial 等） | Owner + CCB | B0 | R-GOV-08、C0 exit、B0-11/B1-07 |
| DQ-06 | relations ADR（slot/mirror/pattern/transform、实例账本、Mirror 先行） | Owner/ARB | B2 | R-SKETCH-01..05、B0-02、C4-OD-06 |
| DQ-07 | external refs/Use/Pierce/Intersection/Quadrant 路线 | Owner/ARB（内核部分 ARB） | B2 | R-SKETCH-06、B0-03、C4-OD-07 |
| DQ-08 | Trim/Extend/Split 追认；Offset/Fillet/Chamfer 门与 Split/Extend 语义 | Owner/ARB | B2 | R-SKETCH-07/08/09/17/18、B0-04 |
| DQ-09 | Bezier/Midline/DXF/clipboard/auto-weld 的 v2 vs recreate-only | Owner | B2 | R-SKETCH-10/11/23、B0-05 |
| DQ-10 | Text/font provider 与字体/解析器许可 | Owner/ARB/Legal/Security | B2（Legal 从 B0 起） | R-SKETCH-13、C2、B2-01 |
| DQ-11 | 表达式 Phase B/D、driven 求值来源、v1 表达式迁移 | Owner/ARB（契约由 CCB） | B2 | R-SKETCH-14/15/16、B0-06、C4-OD-02/03 |
| DQ-12 | D-R4 auto-driven 执行层与回执 | Owner/ARB（契约由 CCB） | B2 | R-SKETCH-14、S3 |
| DQ-13 | shared-vertex/merge Region ADR | Owner/ARB/CCB | B2 | C13 Region、R-SKETCH-24、C4-OD-05 |
| DQ-14 | D-R5 ports/multi-output 范围 | Owner/ARB | B3 | R-PLAT-04/05/13、R-FEAT-09、S5-04 |
| DQ-15 | D-R6 legacy snapshot/GC（D-R13 覆盖关系与数值） | Owner/ARB（Legal 参与） | B3 | R-PLAT-05、R-C5-03、KEEP-05 |
| DQ-16 | S2-05 preview/commit 与 S2-06 undo group AIRR 批准 | Owner | B3 | R-PLAT-02/03、R-FEAT-17 |
| DQ-17 | S3 C1–C6 条件关闭与 solver 产品化 | Owner/ARB/Legal | B3 | R-PLAT-06/07、DQ-12 |
| DQ-18 | S5-04 ports/history RPC additive DTO | ARB/CCB | B3 | R-PLAT-08、R-PLAT-15 |
| DQ-19 | S5-08/S7 UI 框架与 form/tree/diagnostics 读面传输 | Owner/ARB/CCB | B3 | R-PLAT-11/12、R-FEAT-11/12 |
| DQ-20 | C4 真实盘点、X-30 扩展登记、迁移/HITL 政策 | Owner/ARB/CCB | B4 | R-C5-03、R-FEAT-14、B0-10 |
| DQ-21 | C5 进入门与阶段启动 | Owner/ARB/CCB | B4 | R-C5-01..05 |
| DQ-22 | X-05 可逆性 vs HITL/审计（到期 2026-12-31） | Owner + Security | B0 | R-GOV-09、B0-13 |
| DQ-23 | X-07 native 握手残余与 artifact provenance | Native/Release + Owner | B1 | R-GOV-10、B0-12 |
| DQ-24 | X-09 托管 CI（Windows runner/native ctest/feature jobs） | DevOps/Security | B1 | R-GOV-11、R-EVID-06 |
| DQ-25 | X-11 runtime 协商 + R2 应用层门 | Owner/ARB | B1 | R-GOV-06、B0-12、DQ-04 |
| DQ-26 | X-33 FeaturePort schema ADR（outputRevision interim） | ARB/CCB | B3 | X-33、R-FEAT-09、DQ-14 |
| DQ-27 | ACIS 阻塞许可组合（Thicken/STEP/healing/InterOp/ExternalThread） | Owner + Legal | B5（Legal 从 B0 起） | R-FEAT-01/03/05/16、R-PLAT-07 |
| DQ-28 | 内核高风险变体 Spike（FaceBlend/BodyDraft/Rib/DeleteFace/Replace/Modify/CurvePattern/Surfaces/SheetMetal/MBD/Decal） | ARB + Kernel owner | B5 | R-FEAT-01..06/16 |
| DQ-29 | TrueForm M0→M1 第二后端与迁移战略 | Owner/ARB | B5（Legal 从 B0 起） | ADR-G0-05、M1 声明 |
| DQ-30 | 求解器许可（libslvs GPL/绳墨/planegcs） | Owner/Legal | B5（Legal 从 B0 起） | R-PLAT-07、S3-05、X-08 |
| DQ-31 | W0-A/W0-B/W0-C live 采集、第二人复核、accepted>0 | Owner/QA | B0 启动 | R-GOV-05、R-EVID-01/02/07、R-PLAT-10 |
| DQ-32 | 视觉/性能基线数值与参考机器/fixture | Owner/QA/UX | B6 | R-EVID-04/05、S3-06、S7-CCB-09 |
| DQ-33 | 关系编辑后下游 RegionRefV2 陈 pin：fail-closed / 显式修复 / 自动 re-pin | Owner/ARB（契约/版本 CCB） | B3 | R-SKETCH-26、R-FEAT-14、manage e2e 下游 Status=1 |

---

## 4. 依赖图与批次

### 4.1 依赖图（文本）

```text
DQ-31 W0 live+第二人 ──────────────────────────────┐
DQ-01 1.90 签收/冻结 ──► DQ-02 配对发布 ──► 产品翻转资格
   │                         │
   ├─► DQ-03 one-undo ───────┤
   └─► DQ-05 能力口径 ─► C0 exit ─► DQ-21 C5
DQ-22 X-05 ───────────────────────► C5 B0-13
DQ-23/24/25 X-07/X-09/X-11 ───────► release / 翻转门
DQ-06 relations ─► R-SKETCH-01..05 ─► C4-OD-06
DQ-07 external ──► R-SKETCH-06 ────► C4-OD-07
DQ-08 edit tools ─► R-SKETCH-07..09/17/18
DQ-09 policy ────► R-SKETCH-10/11/23
DQ-10 text ──────► R-SKETCH-13 / C2
DQ-11/12 expr ───► R-SKETCH-14/15/16 ─► C4-OD-02/03
DQ-13 merge ─────► C13 Region / C4-OD-05
DQ-14 D-R5 ──────► DQ-16 S2-05/06 ─► R-PLAT-02/03/04/05/13
DQ-15 D-R6 ──────► R-PLAT-05 / C5
DQ-17 S3 ────────► R-PLAT-06/07 ─► DQ-12 诊断
DQ-18 S5-04 ─────► R-PLAT-08
DQ-19 S7 ────────► R-PLAT-11/12 / R-FEAT-11/12
DQ-20 C4 ────────► R-C5-03 / R-FEAT-14 ─► DQ-21
DQ-26 X-33 ──────► DQ-14 多输出
DQ-27/28/29/30 ──► R-FEAT-01..07/16
DQ-32 基线 ──────► S3-06 / UI 验收
DQ-33 RegionRef re-pin ─► R-SKETCH-26 / R-FEAT-14 ─► DQ-06/13 下游
```

### 4.2 批次（建议开会顺序）

| 批次 | 决策 | 目的 | 并行性 |
|---|---|---|---|
| **B0 立即（含到期/长周期）** | DQ-01、DQ-05、DQ-22、DQ-31 启动；DQ-10/27/29/30 的 Legal 评审同日发出 | 锁契约列车、关闭到期例外、启动证据与 Legal 长周期 | DQ-31 与所有架构决策并行 |
| **B1 契约与发布** | DQ-02、DQ-03、DQ-23、DQ-24、DQ-25 | 产出可配对产物、旧客户端门、产品翻转资格 | 与 B2 并行 |
| **B2 草图架构** | DQ-06、DQ-07、DQ-08、DQ-09、DQ-10、DQ-11、DQ-12、DQ-13 | 解锁 C2 草图能力集群 | 与 B1 并行；DQ-10 等 Legal |
| **B3 平台** | DQ-14、DQ-15、DQ-16、DQ-17、DQ-18、DQ-19、DQ-26、DQ-33 | 解锁 S2/S3/S5/S7 主干与下游 RegionRef 修复策略 | 依赖 B2 的契约决定；DQ-33 需 S1/Region 身份 |
| **B4 数据与退役** | DQ-20、DQ-21 | C4 真实盘点与 C5 进入 | 依赖 B1–B3 结果 |
| **B5 内核/许可** | DQ-27、DQ-28、DQ-29、DQ-30 | 特征族与内核/求解器战略 | Legal 从 B0 起；Spike 可与 B2/B3 并行 |
| **B6 基线** | DQ-32 | E6/视觉验收 | 依赖 DQ-31 的 W0-C 采集 |

> **为什么这样排**：DQ-31 与 DQ-01 是全局闸门（证据 + 契约），必须先动；
> DQ-06/07/08 是单体解锁最多的架构决定；S2 批次（DQ-14/16）是平台主干；
> Legal 项不是“最后再做”，而是“最先发出、最后签收”。

---

## 5. 详细决策

### A. CCB / 契约列车 / 发布（DQ-01..05）

#### DQ-01 1.90.0 扩大 scope：签收、逐项登记与内容冻结

- **决策者**：CCB（主持：契约 owner；列席：shared owner、Arch、Release、QA）。
- **问题**：1.90.0 未发布列车已从 C13 扩大到 C3 consume 字段（`regionRefs`
  （Extrude/Revolve/Boolean）、`axisRefV2`、`positionRefsV2`、`sectionRefs`、
  `profileRegionRefs`/`pathRefV2`、`endVertexRefV2`）、C4 迁移 RPC、W-03 创建、
  `deleteSketchV2`、design unavailable 信封、尺寸表达式 Phase A 等。应一次签收
  扩大 scope、拆分到两条列车、还是维持只签原包？
- **选项**：
  - **A（本队列建议）**：一次签收扩大 scope，但附**逐项证据等级登记表**；
    任何一项在 CCB 审阅时证据未达签收线，则该项在签字前移出 1.90、归入 1.91，
    其余照签。签字同时宣布 **1.90 内容冻结**（只减不增，后续 additive 一律 1.91）。
  - B：拆分为 1.90（C13+C4 migration+C3 output read）与 1.91（其余）。
  - C：只签原 CCB 包（conic/Normal/extractor），其余另立。
  - D：回滚到 1.89 面（拒绝扩大 scope）。
- **建议与理由**：A。理由：(1) 全部变更均为 additive，且工作树 `interfaceVersion`
  已统一在 1.90.0，`check-contract-freeze`/`check-modeling-freeze`/
  `check-rpc-validator-freeze`/`check-contract-bundle --mode ci` 已 PASS
  （`PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md` §10.1）；
  (2) 拆分会产生两条并行未发布列车，删除生命周期设计已把“两套未发布列车并行”
  列为风险（`V2-SKETCH-DELETE-LIFECYCLE-DESIGN-2026-12-10.md` §3.5）；
  (3) 签收是**契约形状**签收，不是产品启用——逐项证据登记表保证不把
  jsdom-only/仅 schema 的切片说成真栈完成。推荐 A 而不推荐“无条件全签”。
- **不决定的后果**：R-GOV-01/02/04/07、R-C5-01 保持 `BLOCKED-CCB`；
  `dist-backend` 继续打包 1.86.0 shared，源码/产物不一致；所有 v2 能力
  无法进入配对发布与产品翻转。
- **前置证据**：逐项 scope 清单与证据指针（CCB packet §10.1 已列）；
  clean commit 上的四个 freeze/bundle 门；CCB packet §7.1 与 C13 packet 的
  D1/D2/D3/D7/D8 决策状态。
- **最早后续切片**：CCB sitting 出具独立签收记录（新文件），随后进入 DQ-02
  的 release candidate 构建。

#### DQ-02 1.90.0 配对发布、重建 dist-backend、版本/旧客户端策略

- **决策者**：Release owner（主）+ CCB；Owner/ARB 参与 2.0/旧客户端方向
  （与 DQ-25 联动）。
- **问题**：是否按 1.90.0 从 clean commit 重建 `dist-backend` 并配对发布
  shared→backend→web？旧客户端与 2.0 主版本何时处理？
- **选项**：
  - **A（本队列建议）**：先做**契约发布**（所有 flag 保持 off），重建
    `dist-backend`，产出 release manifest/SBOM/签名/attestation/provenance；
    R2/X-11 作为**首次产品写翻转的硬门**（DQ-25），不阻塞契约发布。
  - B：先完成 R2/X-11 与 2.0 计划，再做首次发布。
  - C：推迟到 C5/2.0 与破坏性删除一起发布。
- **建议与理由**：A。理由：当前“源码 1.90.0 / packaged 1.86.0”是发布卫生红灯
  （`PHASE-1-REMAINING-BACKLOG-2026-12-10.md` §1.3）；所有能力默认 off，
  契约发布不改变产品行为；把“契约兼容”与“产品启用”混在 2.0 会扩大爆炸半径。
  1.90 握手只保证“1.89 backend 不能服务 1.90 web”，反向由 R2 应用层门处理
  （`INTERFACE-FREEZE-MATRIX.md`）——因此 R2 是产品翻转门，不是契约发布门。
- **不决定的后果**：R-GOV-02/07、R-DATA-08 阻塞；1.90 永远停留在未发布工作树；
  C5 B0-12 无法关闭。
- **前置证据**：DQ-01 签收；X-07 artifact/addon 记录（DQ-23）；verify-stack 13/13；
  `--mode release` 在 clean tree 通过；release owner 清单。
- **最早后续切片**：Release candidate 构建 + verify-stack；记录 commit/digest/
  contractVersion；不启用任何能力。

#### DQ-03 one-undo 默认值与时点

- **决策者**：Owner（方向已给）+ CCB（默认值/发布批次）。
- **问题**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 何时默认 on？
- **选项**：
  - **A（本队列建议）**：现在保持 off；在 `SKETCH_V2_OUTPUT_MODE=enforce` 的
    产品启用批次同批默认 on，并完成真栈 undo/redo/冷开；在发布说明中写清与
    autosave push 的 undo 边界（X-15）。
  - B：先解决 autosave push 的 undo 语义再 on。
  - C：现在独立翻 on，不等 output enforce。
- **建议与理由**：A。Owner 2026-12-09 已记录“在 output enforce 的产品启用批次
  默认 on，当前保持 off”（`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`；
  C13 `D-C13-4`）；C13 已有 on/off 真栈证据；独立翻 on 会制造半启用状态。
- **不决定的后果**：R-GOV-03、R-PLAT-03（S2-06）阻塞；C5 B0-07“one-undo 未
  产品化”保持开放。
- **前置证据**：C13 真栈 undo 组证据；S2-06 AIRR（DQ-16）；X-15 文档口径。
- **最早后续切片**：output 产品启用 PR 内联动默认值与 undo 组 e2e。

#### DQ-04 逐族产品默认写路径翻转阶梯

- **决策者**：Owner + CCB + Release。
- **问题**：v2 产品默认写路径按什么粒度、什么顺序翻转？首个翻转族是什么？
- **选项**：
  - **A（本队列建议）**：五级阶梯，每级独立 flag + 证据门：
    F1 创建（line/rect/circle/arc/polygon/point/spline）+ 基础约束 + 尺寸；
    F2 编辑（trim/extend/split/delete/drag）；F3 特征消费（extrude/revolve/
    boolean/hole）；F4 loft/sweep/upToVertex；F5 relations/external/offset/
    fillet/chamfer。每级需 W0 accepted + 逐族真栈 UI + R2 + one-undo + 回滚。
  - B：一次性全翻。
  - C：Phase 1 不翻，保持 v1 默认。
- **建议与理由**：A。C5 B0-01 与 P2 明确要求按族删除/翻转；`B0-09` 表明多数
  切片仍只有 jsdom；一次性翻转会把未证明的族绑在一起，无法回滚。Owner
  2026-12-09 的“最优方案”是**做到最好**，不是跳过证据门；阶梯式正是最优路径。
- **不决定的后果**：R-GOV-04、R-SKETCH-25、B0-01 阻塞；C5 P2 无入口；
  C13 产品注册（`D-C13-1`）也无从挂入。
- **前置证据**：DQ-31 W0 accepted；DQ-03；DQ-25；逐族真栈 UI/undo/冷开/
  失败零写；能力账本口径（DQ-05）。
- **最早后续切片**：F1（创建 + 基础约束 + 尺寸）的翻转评审包；先补 W0-A
  对应行与真栈 UI。

#### DQ-05 能力账本口径修正（`sketchSlot` full→partial 等）

- **决策者**：Owner + CCB（QA/Arch 提供审计）。
- **问题**：`internal/capabilities.ts` 中 `sketchSlot: 'full'` 与
  `capability-ledger.json` 的 `partial` 矛盾；是否修正，并建立机械一致性门？
- **选项**：
  - **A（本队列建议）**：立即把 `sketchSlot` 修为 `partial`（说明 v1 是独立
    几何副本、无 v2 relation）；新增 `capabilities.ts` ↔ ledger ↔ matrix 的
    机械一致性测试；定义 `full` 的判据（单一实现 + v2 证据 + CCB）。
  - B：保留 `full` 加 scope note。
  - C：降为 `gated` 直到 relation 完成。
- **建议与理由**：A。`C5-V1-RETIREMENT-READINESS-2026-12-10.md` §0.5/§1.7 与
  cutover `O-10` 已把该矛盾列为 C0 前置；`full` 会误导下游与用户；`gated`
  又会抹掉 v1 现有工具可用性。修正为 `partial` 最诚实。
- **不决定的后果**：R-GOV-08、R-C5-01 阻塞；C0 无法退出；
  B0-11/B1-07 保持开放；能力账本继续“假 full”。
- **前置证据**：能力/账本审计；一致性脚本设计。
- **最早后续切片**：能力修正 PR + 一致性测试；随后 C0 机械 freeze guard。
- **工作树进展（2026-12-10；不构成批准）**：v1 freeze guard 已实现并接入 CI
  （本地 9/9）；`CURVE-BREADTH` Draft ADR 另发现 `sketchMidline: full` 与
  ledger `partial` 同类矛盾（OD-10）；`OFFSET-FILLET-CHAMFER` Draft ADR 另发现
  `sketchChamfer: full` 与 ledger `partial` 同类矛盾。建议三处能力口径同批修正。

### B. 草图域架构（DQ-06..13）

#### DQ-06 relations ADR（slot/mirror/pattern/transform，D-R3、实例账本、Mirror 先行）

- **决策者**：Owner/ARB。
- **问题**：是否批准 2026-12-10 relations ADR 的 R-01..R-18 方向：relation-owned
  生成实体、实例账本唯一拥有、`active/skipped/tombstoned`、稳定 ID、transform
  降级为一次性 op、kind 集合 `linearPattern/circularPattern/mirror/slot`？
- **选项**：
  - **A（本队列建议）**：批准 R-01..R-18；实现顺序 **Mirror → Linear/Circular
    Pattern → Slot → transform 一次性 op**；每片默认 off；relation RPC op 与
    `idMap.kind:"relation"` 进入 1.91（若 DQ-01 冻结 1.90）。
  - B：只批 Mirror + Linear Pattern，其余后置。
  - C：只批 schema，不批实现。
  - D：维持 v1 独立副本（与 D-R3 冲突，不建议）。
- **建议与理由**：A。D-R3 已由 Owner 2026-12-08 决定（relation-owned + 稳定
  实例 ID + skip），ADR 的 M-01..M-07 已把旧草案的 double-provenance、skip 列表、
  transform kind 等问题收敛为单一事实与实例账本；Mirror 先行符合
  `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` R-SKETCH-02..04 的顺序。SK-E07/E08/
  E09/SK-C21 仍 `not-collected`，因此本批准只到架构与 default-off 实现，
  不构成能力/1:1。Slot 仍需 SK-C21 与 conic/Region 门。
- **不决定的后果**：R-SKETCH-01..05 全阻塞；B0-02；C4-OD-06；C5 的
  TOOL-18/19/20 无 v2 等价；`sketchSlot` 口径（DQ-05）无法闭环。
- **前置证据**：ADR 评审；说明不得选择性引用 2026-12-08 旧 Draft 的冲突条款；
  实现前需 SK-E07 live（Mirror 能力声明）与 shared expansion 测试。
- **最早后续切片**：Mirror relation 的 shared 纯函数 expansion + 1.91 additive
  op + 默认 off 真栈切片。
- **工作树进展（2026-12-10；不构成批准）**：Mirror 已全栈默认 off 实现
  （shared/私有/Web；真栈 UI e2e 3/3）；linear/circular pattern 已 shared
  schema/展开 + Web gizmo + 私有 materializer 默认 off 实现（shared 70/2428；
  Web 23/23、全量 259/4700；私有 relation 33/33；隔离真栈裸 RPC 2×106/106；
  create UI e2e 2 跑 4/4；edit/skip/delete 管理 UI 默认 off 且 manage e2e
  2 跑 6/6），发现下游 RegionRefV2 陈 pin 需裁决（R-SKETCH-26/OD-12a）；
  Edit/skip/delete 管理 UI 的 AIRR Draft 已备（`AIRR-P1A-SKETCH-RELATIONS-
  MANAGE-UI-DRAFT-2026-12-10`）；slot/transform 未实现；ADR 仍 Draft、CCB
  未签、能力未翻转。

#### DQ-07 external refs / Use / Pierce / Intersection / Quadrant

- **决策者**：Owner/ARB；Intersection 曲面内核部分需 ARB/内核 ADR。
- **问题**：是否批准 `EXTERNAL-REFS-USE-PIERCE-DESIGN-PROPOSAL-2026-12-10.md`
  的 A-01..A-14：externalRefs 单一事实、Use/Project 链接投影、Copy 无链接、
  Pierce line/arc、Intersection（derivation:"intersect"）、Quadrant 新 kind、
  A0→A6 分批？external binding 采用“约束引用 externalRef 行”还是“复制 pin”？
- **选项**：
  - **A（本队列建议）**：批准 A-01..A-14；external binding 选**路线 A**
    （约束只引用 externalRef 行，单一事实）；Use/Pierce line/arc 先行；
    Intersection 曲面交线保持 `blocked-kernel`，等独立内核 API/许可 ADR；
    SILHOUETTED 保持 blocked-design；Quadrant 持久 `quadrantIndex`。
  - B：只批 Use/Pierce line/arc，Intersection/Quadrant 后置。
  - C：全部后置到 Phase 2。
- **建议与理由**：A。D-R11 已定 Intersection/Quadrant 为新 kind；v2 编辑批次
  当前明确拒收 external binding（`sketch/external-refs-readonly`），C5 B0-03
  因此无法关闭；首批 Use/Pierce 可用既有 TS 几何（edge×plane line/arc），
  不需要新内核。C4-OD-07 与 C2.5 都等这个方向。
- **不决定的后果**：R-SKETCH-06、B0-03、C4-OD-07；C5 的 TOOL-15/21、UI-04；
  含 external 的旧草图永远 recreate-only。
- **前置证据**：Intersection/Quadrant ADR 仍 Draft；约束 catalog 16→18；
  solver 映射；SK-E10/SK-K11/SK-K17/SK-G10 live；曲面交线内核 ADR。
- **最早后续切片**：A0 readiness（`createExternalRef`/`deleteExternalRef`/
  `updateExternalRefSource` additive op + v2 display/pick 支持）；随后 A1 Copy、
  A2 Use/Project。

#### DQ-08 Trim/Extend/Split 追认 + Offset/Fillet/Chamfer 门

- **决策者**：Owner/ARB（solver 映射由 S3 提供证据）。
- **问题**：是否批准编辑工具 ADR 的 E-01..E-14；Trim/Extend/Split 的拓扑保持/
  delete+create 规则；Offset/Fillet/Chamfer 是否等 `minimumDistance`/`angle`
  映射；Split 后约束语义；Extend 内部交点 A2 如何处理？
- **选项**：
  - **A（本队列建议）**：批准 E-01..E-14。Trim/Extend/Split 按已落地方向
    予以批准（追认）；Offset（B2）/Fillet/Chamfer（B3）在 `minimumDistance`/`angle`
    求解映射评审通过后开启，未通过子形态 fail-closed；Split 约束语义 =
    **显式删除受影响约束并报告 ID**，不静默复制/改指；Extend 先 A1（端点
    合并），A2（内部交点分割目标）作为显式 **Close/Merge 工具**后续，
    不默认自动执行。
  - B：只批准 Trim/Extend/Split，Offset/Fillet/Chamfer 后置。
  - C：全部后置，保留 v1 工具。
- **建议与理由**：A。`C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md` 与
  真栈 run4–6 已给 B1 证据；`C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md`
  仍登记矩形 Split/Extend 闭环缺陷，A2 设计明确其破坏性
  （`C2-W08-EXTEND-CLOSURE-DESIGN-2026-12-10.md`）；`minimumDistance` 当前
  dispatcher 只支持 point-like（ADR §1.4），不得用假约束凑。
- **不决定的后果**：R-SKETCH-07/08/09/17/18；B0-04；C5 TOOL-11；
  C2 永远缺三项编辑工具。
- **前置证据**：ADR 评审；SK-E01..E06 live（能力声明）；solver
  `minimumDistance`/`angle` 映射；B1 缺陷修复/登记；真栈 undo/冷开。
- **最早后续切片**：B1 ratification + 矩形 Split/Extend 闭环修复；随后 Offset
  line/arc/circle 链（快照几何 + 可表达约束，失败零写）。
- **工作树进展（2026-12-10；不构成批准）**：`ADR-P1A-SKETCH-OFFSET-FILLET-
  CHAMFER-DRAFT-2026-12-10.md` 已备 OD-1..16。关键新发现：三者是一次性编辑
  （非 relation/无新 RPC）；offset 链/环与 fillet/chamfer 端点必须用共享
  `vertexAttachments`（coincident-only 不闭合）；共享角点无法用
  `updateEntity`×2 拆分，需 `splitVertex`（OD-1）否则 Phase 1 fail-closed；
  v1 `offset` 约束不可移植；updateEntity→attach 同批顺序需后端证明（OD-16）；
  另发现 `sketchChamfer` full/partial 口径矛盾（DQ-05）。

#### DQ-09 Bezier/Midline/DXF/clipboard/auto-weld 政策

- **决策者**：Owner（solver/导入架构由 ARB 会签）。
- **问题**：这些 v1 数据入口在 v2/C5 中的去留：实现 v2 等价，还是接受
  recreate-only？
- **选项**：
  - **A（本队列建议）**：分阶段 v2 等价：
    Midline = Mirror relation 的特化（DQ-06 后最便宜）；
    Bezier = v2 可写 kind + 精确求值（de Casteljau trim/split 复用 v1 数学）
    + solver 表达；
    DXF/clipboard = 解析后经 `applySketchEdit` 批次导入，不成为第二写路径；
    auto-weld = 显式推理/命令，不静默改拓扑。
  - B：Bezier/DXF/clipboard 接受 recreate-only，v1 工具冻结到 C5 删除，
    发布说明明确用户影响；Midline 映射 Mirror。
  - C：不决策，保持 v1-only（B0-05 永久开放）。
- **建议与理由**：A。C5 B0-05 与 TOOL-08/13 显示这些入口没有 v2 等价；
  recreate-only 对**旧文档**可接受（X-30），但对**输入工具**是产品回退；
  Bezier 还影响 v1 bezier 文档迁移（C4-OD-04）与 Trim/Split 的精确性；
  Midline 在 relations 落地后成本很低。
- **不决定的后果**：R-SKETCH-10/11/23；B0-05；C5 无法删除 v1 数据入口；
  C4 对 bezier 只能永久 unresolved。
- **前置证据**：relations ADR；Bezier 求值/求解能力；DXF 解析器与剪贴板格式；
  SK-C02 等 live 证据。
- **最早后续切片**：Mirror 落地后做 Midline；随后 Bezier kind 的
  求值/Trim/Split 切片。
- **相关草稿（2026-12-10；不构成批准）**：曲线广度 ADR（Bezier/Midline/
  ellipse）已备 OD-1..12；Midline 推荐“line+point+midpoint”而非关系特化，
  与 DQ-09 选项 A 的表述存在待裁分歧（OD-3）；ellipse 保持 BLOCKED-KERNEL。

#### DQ-10 Text/font provider 与字体/解析器许可

- **决策者**：Owner/ARB + Legal + Security。
- **问题**：Text 在 Phase 1 in-scope（D-R2）已定；provider 拓扑、候选解析/整形栈、
  字体资产与许可如何决定？
- **选项**：
  - **A（本队列建议）**：批准 ADR 的 provider 拓扑（服务端单一权威、隔离
    worker、内容寻址字体 registry、fail-closed）；候选栈优先
    **FreeType + HarfBuzz + OTS**（与 Onshape 整形对拍更容易），
    备选 **rustybuzz + ttf-parser**（内存安全/WASM，若 Legal/安全要求）；
    Skia 单栈与纯 JS 不推荐；字体资产用 OFL 且含 CJK 的受控子集（如 Noto
    家族），最终由 Legal 书面意见选型。
  - B：Skia 单栈。
  - C：Text 保持 gated/移出 Phase 1（与 D-R2 冲突）。
  - D：纯 JS（opentype.js/fontkit）。
- **建议与理由**：A。`ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md`
  明确“未选型、许可待 Legal”；C2 条件要求 provider + Legal 才能解除；
  FreeType+HarfBuzz 是整形/轮廓的行业基准，但与 Onshape 1:1 仍需对拍向量；
  Rust 栈是安全备选。任何方案都必须有字体内容哈希、确定性轮廓、worker 隔离。
- **不决定的后果**：R-SKETCH-13；C2 条件；C20；B2-01；“21 实体/full”声明；
  C5 不需要 Text 才能删 v1，但 v2 全量永远缺 Text。
- **前置证据**：Legal 书面意见 + SBOM；字体/解析器许可证登记
  （`PHASE-1-FONT-AND-GLYPH-LICENSE-REGISTER-2026-12-08.md`）；
  SK-C20 的 error/undo/精确字体缺口；整形对拍向量。
- **最早后续切片**：provider skeleton + 字体 registry manifest，
  未 provider 时稳定 `sketch/text-provider-unavailable`。

#### DQ-11 表达式 Phase B/D、driven 求值来源、v1 表达式迁移

- **决策者**：Owner/ARB（C4 迁移子项）；契约 additive 由 CCB。
- **问题**：Phase A 已落地（expression 字段/求值/域门/漂移守卫，default off）；
  driven↔driving UI 最小切片已有 jsdom 证据；还缺：
  (1) driven 显示值的权威来源；
  (2) Phase D 变量传播；
  (3) v1 表达式迁移（C4-OD-02）与 signed distance/length（C4-OD-03）。
- **选项**：
  - **A（本队列建议）**：driven 显示值必须来自**权威 solve 结果**
    （`SketchSolveResult`/solved output，经 additive read DTO，与 DQ-19 的
    S7-CCB-04 同批），不得用 design nominal 冒充 solved；Phase D 复用 v1
    语义（变量删除/改名/类型变更导致整 op 拒绝，失败零写）；v1 expression
    迁移为 `PersistedExpression` 文本 + nominal 快照，失败标 unresolved/
    needs-review；`distance` 用显式 signed 子族或分支表达，不假装 unsigned
    `minimumDistance` 等价。
  - B：只做 driven 显示，Phase D 后置。
  - C：v1 表达式一律 recreate-only。
- **建议与理由**：A。v1 已有表达式与变量传播（`V2-SKETCH-DIMENSIONS-
  EXPRESSIONS-DESIGN-2026-12-10.md` §2.2）；v2 Phase A 已用
  `PersistedExpression`/`evaluatePersistedExpressionV2`；C4-OD-02/03 要求
  不得“求值后静默丢弃”；driven 值来源不解决会持续出现“显示值≠求解值”。
- **不决定的后果**：R-SKETCH-14/15/16；B0-06；C4-OD-02/03；含表达式/驱动/
  signed distance 的旧草图无法迁移。
- **前置证据**：Phase A 证据 accepted；solver on 的真栈；read DTO；
  C4 迁移报告；变量表契约。
- **最早后续切片**：R-SKETCH-16（driven solved 值运行时接线，当前 READY）
  + Phase D 变量传播；C 留在 DQ-12。

#### DQ-12 D-R4 auto-driven 执行层与回执

- **决策者**：Owner/ARB（执行层）；CCB（成功/失败 DTO 的 additive 字段）。
- **问题**：新尺寸导致过定义时，自动转 driven 由谁执行、如何回执、既有尺寸
  是否可能被翻转？
- **选项**：
  - **A（本队列建议）**：solver 只报告诊断（status/conflictRank/
    failedConstraintIds）；authoring/design 层按**显式请求策略**
    `overConstrainedPolicy: "reject" | "acceptAsDriven"`（默认 reject）执行
    转换；仅**新尺寸**可被转为 driven；成功必须有 `adjustments` 回执与审计；
    既有尺寸永不静默翻转；solver 永不写设计。
  - B：solver 内部自动翻转（违反 solver-neutral，拒绝）。
  - C：不做 auto-driven（偏离 D-R4）。
- **建议与理由**：A。`SketchConstraint.acceptedAsDriven` 注释与 IR 明确
  “只由显式 accept-as-driven 命令设置，绝不由 solver 设置”；D-R4 已定
  Onshape 行为；`V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`
  §3.5 已给出该设计。
- **不决定的后果**：R-SKETCH-14 的 D-R4 子项；`sketch/edit-batch-invalid`
  继续无法区分“哪一维度过定义”；S3 诊断与 UI 无法安全 accept。
- **前置证据**：S3 诊断（S3-03）；冲突归因进入公开 failure DTO；
  `adjustments` additive 契约（1.91）；真栈 over-constrained 用例。
- **最早后续切片**：diagnostics 投影 + `overConstrainedPolicy` 字段
  （默认 reject），随后默认 off 的 acceptAsDriven 真栈。

#### DQ-13 shared-vertex/merge Region ADR（C13 闭环 Region 前置）

- **决策者**：Owner/ARB/CCB。
- **问题**：是否批准 shared-vertex/merge Region Draft（`ownerEntityId`/
  `sharedOwners`、merge/split 批次、Region lineage），并授权默认 off 的
  Region 闭环切片？迁移是否允许自动合成 shared vertex（C4-OD-05）？
- **选项**：
  - **A（本队列建议）**：批准 ADR 方向；Region 闭环在实现 + 证据 + CCB 前
    保持 fail-closed；迁移**不**自动合成 shared vertex（C4-OD-05 默认
    “merge 是编辑，不是迁移”）。
  - B：允许迁移自动 merge 以提升 Region 迁移率。
  - C：保持 Region gated，不做产品化。
- **建议与理由**：A。C13 `D-C13-3` 已由 Owner 2026-12-09 选定 A 且 default-off
  实现；`C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md` 已有真栈 240/240；
  C4-OD-05 明确“默认不合并 → 闭环 profile 输出 gated”。自动 merge 会在
  迁移中静默改变拓扑语义，违反 P0-06 与“迁移不改设计”的口径。
- **不决定的后果**：闭环 Region 继续 fail-closed；R-SKETCH-24 的 Region 部分；
  C4-OD-05；C13 产品注册与“21 实体 full”声明。
- **前置证据**：ADR 评审；C13 Region 证据；shared vertex all-owner 移动/
  delete 级联测试。
- **最早后续切片**：ARB 签字 + Region 闭环 default-off 真栈切片。

### C. S2 / S3 / S5 / S7 平台（DQ-14..19）

#### DQ-14 D-R5 ports/multi-output 范围

- **决策者**：Owner/ARB。
- **问题**：ports/multi-output 的 Phase 1 范围：先做 Split 双侧/Mirror new-body
  垂直切片，还是 F-14 全量，或只保留 schema？
- **选项**：
  - **A（本队列建议）**：先做两个垂直切片（Split 双侧、Mirror new-body），
    再做 F-14 全量；S2-02 已允许零个 `main`，不要在 D-R5 前强制 main。
  - B：F-14 全量先行。
  - C：只保留 S2-02 schema，不接执行器。
- **建议与理由**：A。`AIRR-P1-BATCH2-REVIEW-AGENDA-2026-12-08.md` §4.1 与
  `S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md` 已把该范围写成
  “Split 双侧/Mirror new-body 先行、F-14 后置”；body identity 与 split 语义
  是两个最不确定点，先做小切片最快暴露问题。
- **不决定的后果**：R-PLAT-04/05/13、R-FEAT-09、S5-04（DQ-18）、R-FEAT-04
  （Split/Pattern）保持阻塞。
- **前置证据**：S2-02 schema；Split/Mirror 体身份设计；W0-B F-5/F-14；
  ADR-G2-02。
- **最早后续切片**：ports 执行器 + Split 双侧真栈切片（含 output 消费）。

#### DQ-15 D-R6 legacy snapshot/GC（D-R13 覆盖关系与数值）

- **决策者**：Owner/ARB（Legal 参与上限/审计）。
- **问题**：D-R6（S2 历史 legacy snapshot 保留/上限/压缩/GC）是否由 D-R13
  （草图 legacy snapshot 保留+上限+压缩/GC）覆盖？数值、窗口、证据保留如何定？
- **选项**：
  - **A（本队列建议）**：记录 **D-R6 由 D-R13 覆盖/关闭**（草图 snapshot）；
    S2 历史迁移 snapshot 采用同一保留/上限/GC 政策；具体数值/窗口由
    C4-OD-11（Owner/Legal）另定；哈希/migrationId/report 永久保留。
  - B：D-R6 保持独立，另定 S2 专用上限。
  - C：不做 GC，永久保留全部快照。
- **建议与理由**：A。`AIRR-P1-BATCH1-APPROVAL-REQUEST-2026-12-08.md` 的
  D-R6/D-R13 重复登记说明已提出编号/范围重叠，要求 ARB 明确“覆盖/关闭”；
  `AIRR-P1-BATCH2-REVIEW-AGENDA-2026-12-08.md` §4.2 与 §5 也要求记录引用关系。
  合并可避免两个决定互相矛盾。
- **不决定的后果**：R-PLAT-05、R-C5-03、KEEP-05 的 GC 策略悬空；存储上限
  无法进入 S2 执行器。
- **前置证据**：D-R13 记录；C4-OD-11 数值；存储估算。
- **最早后续切片**：ADR-MAP-15/21 的政策附录（只文档，不改代码）。

#### DQ-16 S2-05 preview/commit 与 S2-06 undo group AIRR

- **决策者**：Owner。
- **问题**：是否批准 `AIRR-P1A-PREVIEW-PLAN`（planDigest、stale 拒绝、receipt）
  与 `AIRR-P1A-UNDO-GROUP`（push 边界、所有权、CommandJournal/opId/idempotency）？
- **选项**：
  - **A（本队列建议）**：两份均批准（条件：DQ-14/15 已决；S2-05 依赖 ports
    范围；S2-06 与 DQ-03 one-undo 联动）。
  - B：先批 S2-06（undo），S2-05 待 ports 执行后。
  - C：两份都后置。
- **建议与理由**：A。两份 AIRR 是 S2 平台的主干（预览=提交同 plan、一次操作
  一组 undo），S7 对话框与特征预览都依赖 plan；C7 operation group 已提供
  历史先例。条件化批准避免抢跑 D-R5。
- **不决定的后果**：R-PLAT-02/03；R-FEAT-17（FeatureOp envelope/组）；
  S7 表单与预览；C7 后续接线。
- **前置证据**：D-R5/D-R6 结论；CommandJournal（X-34）；one-undo 时点；
  preview=commit 真栈计划。
- **最早后续切片**：S2-05 纯 schema/planDigest 切片 + S2-06 undo 组
  default-off 真栈。

#### DQ-17 S3 C1–C6（solver 产品化）

- **决策者**：Owner/ARB/Legal（S3-05）。
- **问题**：S3 worker 的条件（C1 证据、C2 字体/许可对实体链的适用性、
  C3 G2/G3、C4 内核许可、C5 ADR、
  C6 发布）如何关闭？是否授权 drag/inference/accept-as-driven/诊断/性能
  扩展？
- **选项**：
  - **A（本队列建议）**：按顺序关闭：S3-02 conformance/黄金向量（13 实体/
    15 约束/10 尺寸行）→ S3-03 诊断 → S3-04 交互 → S3-05 许可/artifact →
    S3-06 性能；G2/G3 在 conformance 通过前保持 gated；C1 豁免仅限既有
    5 行，不扩到 solver conformance；全部 default off。
  - B：对 drag/inference 默认 off 切片豁免 C1/C3。
  - C：S3 后置到 v2 草图产品化之后。
- **建议与理由**：A。S3 AIRR 已条件批准（Owner 2026-12-08，C1–C6）；
  D-R12 已定 G2/G3 按能力门；`AIRR-P1A-SOLVER-WORKER` V9 已有
  cancel ≤100ms/零半写硬不变量。Conformance 是“solver 正确”的唯一证据。
- **不决定的后果**：R-PLAT-06/07；DQ-12 的 auto-driven 无诊断基础；
  S3-03/04 无 UI 读面（与 DQ-19 交叉）。
- **前置证据**：S3-02 plan/fixtures；S3-05 Legal/SBOM（DQ-30）；
  S3-06 性能数值（DQ-32）。
- **最早后续切片**：S3-02 conformance 代表子集双跑 + solvedHash。

#### DQ-18 S5-04 ports/history RPC additive DTO

- **决策者**：ARB/CCB。
- **问题**：S5-04 的 `paramsVersion`/`paramsDigest`/ports/history DTO 是新增
  additive 字段、新 RPC 接口，还是后置？
- **选项**：
  - **A（本队列建议）**：在 1.91 对既有 Feature RPC 做 additive 字段
    （paramsVersion/paramsDigest/ports/history），default off，附旧/新客户端
    兼容矩阵；S5-01..03 internal 模块只有被 RPC/UI 消费时才进入导出面。
  - B：新增独立 RPC 接口。
  - C：后置到 S7 之后再定。
- **建议与理由**：A。ADR-MAP-16 已确立“只做 additive optional v2 字段、
  不新增第二套 DTO”的原则；S7 树/表单需要 ports/history 读面；新增接口会
  扩大冻结面并形成第二套语义。
- **不决定的后果**：R-PLAT-08；R-PLAT-15（S2/S5 internal 导出/冻结）；
  R-FEAT-09 的 F-14 消费。
- **前置证据**：DQ-14；S7-CCB-01（DQ-19）；1.91 列车计划；freeze/bundle 更新。
- **最早后续切片**：shared-only additive DTO + 冻结清单；不接 backend/web。

#### DQ-19 S5-08/S7 UI 框架与 form/tree/diagnostics 读面

- **决策者**：Owner/ARB/CCB（S7-CCB-01..09）。
- **问题**：S7 v2-only UI 框架是否按 ADR 批准？form model 传输选 build-time
  shared 生成物（A）还是 web-local artifact（B）？树/诊断读面是新 read RPC
  还是既有 `getFeatureTree` additive？
- **选项**：
  - **A（本队列建议）**：批准 S7 ADR：单一 registry→manifest→descriptor；
    form model 走 build-time 生成 + shared 导出/可校验 artifact（选项 A）；
    tree/诊断用 additive read RPC（`getHistoryTree`/`getSketchV2SolveResult`
    类，名字由 CCB 定），default off；`getFeatureFormModel` 冻结、不再新增
    消费方；typed tabs 等 S6。
  - B：web-local generated artifact（选项 B），不走 CCB。
  - C：先只做只读树/诊断，表单后置。
- **建议与理由**：A。S7 ADR §3.4 明确 A 优于 B：单一生成物可 hash/握手，
  B 会产生两份构建产物并需要强 diff 门；`getFeatureFormModel` 当前前端零消费
  且字段过窄，不能作为新表单源；S7-CCB-01..09 已把传输、formSchema v2、
  树/诊断读面、能力投影、错误 envelope、live 验收、性能/视觉全部列为 CCB/ARB
  裁决点。
- **不决定的后果**：R-PLAT-11/12；R-FEAT-11/12；R-PLAT-15；S5-08 表单
  golden；诊断/DOF/Constraint manager 无读面。
- **前置证据**：S5-01..03 内容（defaults/条件）；DQ-18；DQ-31 的 W0-C；
  S7 开放问题（§13）逐条答复。
- **最早后续切片**：S7 组 A（只读树/诊断，shadow/test-only），不启用产品表单。

### D. 数据 / 迁移 / 退役（DQ-20..21）

#### DQ-20 C4 真实盘点、X-30 扩展登记、迁移/HITL 政策

- **决策者**：Owner/ARB/CCB（C4-OD-01..14）。
- **问题**：是否批准 C4 的 mappability 判据与“不可映射 → recreate-only”，
  正式登记 X-30 扩展到非映射 v1，并授权**只读**真实盘点？迁移/HITL 如何执行？
- **选项**：
  - **A（本队列建议）**：批准 C4-OD-01 并登记 X-30 扩展；先做只读
    inventory/dry-run/report（不迁移）；迁移执行需独立 HITL（C4-OD-10）
    与备份/回滚；其余建议：OD-02 表达式迁移为文本+快照（与 DQ-11 一致）、
    OD-03 signed distance 子族、OD-04 4 点 bezier 在 v2 可写后迁移否则
    recreate-only、OD-05 不自动 merge（DQ-13）、OD-07 external 在 DQ-07 前
    recreate-only、OD-08 默认用户重选、禁止 area/index、OD-09 C4 报告 DTO
    保持私有 CLI 除非 CCB 单独批准、OD-13 先迁移后写翻转、OD-14 冻结只读
    decoder（与 DQ-21 O-08 一致）。
  - B：跳过盘点，直接批量就地迁移。
  - C：C4 整体后置。
- **建议与理由**：A。Owner 2026-12-09 已记录“可映射迁移 + 不可映射 X-30
  recreate-only，先 inventory/dry-run/report，后 HITL 迁移”；C5 B0-10 与
  R-FEAT-14 都要求 100% 分类矩阵；只读盘点不触碰用户数据，是可立即执行的
  最高价值切片。
- **不决定的后果**：R-C5-03、R-FEAT-14、B0-10；C5 P4/P5 无数据基础；
  X-30 扩展无法正式生效。
- **前置证据**：只读语料/报告模板；分类器；备份方案；Owner 数据访问授权。
- **最早后续切片**：隔离副本上的只读 inventory 报告 + X-30 扩展登记草案。
- **工作树进展（2026-12-10；不构成批准）**：C4 Web HITL UI 已在合成 1.0.5
  隔离真栈 2 跑 4/4（report/apply/verify/recreate-only/零写/冷开；migrationId
  两次不同），并修复 JSON `null` partStudioId 误判（私有 default-off）。
  **待裁观察**：迁移后 Undo 可回 legacy、Redo 恢复同一 designHash，与
  ADR-MAP-09 “never enters a user undo stack” 措辞不一致；真实数据盘点/
  迁移/备份/回滚仍未做。

#### DQ-21 C5 进入门与阶段启动

- **决策者**：Owner/ARB/CCB。
- **问题**：C5 进入门（C0–C4 全绿、B0=0、Owner 签署删除清单、备份/HITL、
  主版本/配对发布）是否重申？是否启动 P1/P2？
- **选项**：
  - **A（本队列建议）**：重申 C5 进入门；在 C4 归档完成前只允许 P1 文档/
    标签动作，不允许 P2 以后的删除；启动 C5 需另出 Owner 签署与 HITL 计划。
  - B：现在启动 P1。
  - C：提前启动 P2/P3（带 v1 回退）。
- **建议与理由**：A。`C5-V1-RETIREMENT-READINESS-2026-12-10.md` 明确“C5 未
  就绪，今日不能开始任何删除”；v1 仍是产品默认写路径；B0-01..14 全部开放。
- **不决定的后果**：R-C5-01..05；C5 可能被误启动造成功能/数据断裂。
- **前置证据**：C0–C4 exit；DQ-06..20 结果；DQ-22（X-05）；2.0 计划；
  备份/恢复演练。
- **最早后续切片**：C5 门禁跟踪表（不执行删除）；P1 仅在 C4 归档后。

### E. 安全 / 合规（DQ-22..26）

#### DQ-22 X-05 可逆性 vs HITL/审计（到期 2026-12-31）

- **决策者**：Owner + Security/Arch。
- **问题**：v1 `insertSketch`/`updateSketch` 等整表覆写 op 非 invertible；
  在 v1 退役前如何满足 P0-10？
- **选项**：
  - **A（本队列建议）**：正式采用 **HITL + 审计**替代“完全可逆”：v1 整表
    写在产品启用前加预览→确认→提交 + 审计事件；X-05 作为“有期限的替代控制”
    登记，**随 C5 P3 删除 v1 写方法一并退役**；在 2026-12-31 前出具 Owner
    决定记录，不静默延期。
  - B：为 v1 实现可逆 op（与 C5 退役冲突，成本高）。
  - C：无动作，默认到期（违反规则，必须在到期前停止相关功能）。
- **建议与理由**：A。v1 写路径本身将被 v2 取代；为即将删除的整表覆写实现
  一次性逆操作是抛掷型工程；P0-10 允许“不可逆操作登记例外并强制
  预览→确认→提交+审计”。`EXCEPTIONS.md` 与 `C5-V1-RETIREMENT-READINESS`
  B0-13 均要求此选择。
- **不决定的后果**：R-GOV-09、B0-13；到期后按 `DEVELOPMENT-RULES` 必须
  升级为正式决定或停止相关功能——会直接打击 v1 产品可用性。
- **前置证据**：HITL UX/审计事件设计；Owner 决定记录；安全评审。
- **最早后续切片**：v1 整表写的审计事件 + 预览/确认 HITL（default off）。

#### DQ-23 X-07 native 握手残余与 artifact provenance

- **决策者**：Native owner + Release + Owner（风险接受）。
- **问题**：X-07 残余（N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口
  真栈、artifact 记录、托管 native CI）如何处置？
- **选项**：
  - **A（本队列建议）**：在发布 manifest 记录 addon handshake 导出/PROVENANCE
    的前提下发布 1.90；在**首次 native-BRep 产品启用前**补齐 N3C/N3D/非 op
    真栈负例；托管 native CI 由 DQ-24 解决；在此之前维持 fail-closed guard。
  - B：接受残余并以 guard 覆盖为发布依据，不做补证。
  - C：无限期后置。
- **建议与理由**：A。X-07 已实现运行时握手与多条 public 入口前置；剩余是
  负例与产物记录，不是缺 guard；release manifest 不记录 addon 才是发布红灯。
  与 DQ-02 契约发布解耦：契约发布可先走，native 产品启用必须以补齐为门。
- **不决定的后果**：R-GOV-10；B0-12；发布产物无 provenance；不得宣称
  “运行时冻结”。
- **前置证据**：addon SHA/handshake 导出；真栈负例；release manifest 模板。
- **最早后续切片**：artifact 记录 + N3C/N3D 真栈负例（private 证据，公共仓
  只留不透明引用）。

#### DQ-24 X-09 托管 CI

- **决策者**：DevOps + Security（Release 会签）。
- **问题**：backend feature/native/editor-backend 未进托管 CI；如何建立？
- **选项**：
  - **A（本队列建议）**：Windows runner + native ctest + feature/editor-backend
    jobs，至少 nightly；release 前必须绿。
  - B：维持本地人工门。
  - C：Linux-only CI（native 覆盖不足）。
- **建议与理由**：A。发布门当前依赖本地人工，X-07 的 native 负例也需要可
  重复执行；nightly 是成本最低的起点，随后收为 release-blocking。
- **不决定的后果**：R-GOV-11、R-EVID-06；X-07 负例无法持续执行；发布可复现
  性不足。
- **前置证据**：runner/基础设施预算；native 测试清单。
- **最早后续切片**：nightly pipeline（先 feature + native ctest）。

#### DQ-25 X-11 runtime 协商 + R2 应用层门

- **决策者**：Owner/ARB（契约/兼容策略）。
- **问题**：`shared` `strict:false` 且 `interfaceVersion` 无运行时协商；
  1.90 握手只防“旧 backend + 新 web”，不防“新 backend + 旧 web”。如何补？
- **选项**：
  - **A（本队列建议）**：开启 `strict:true`；实现 runtime handshake/能力
    协商 + 生成类型/白名单；实现 R2 等值 pin/能力门（default off），作为
    **首次产品写翻转**的硬门（DQ-04）。
  - B：只做 handshake，不做 R2。
  - C：后置到 2.0。
- **建议与理由**：A。`INTERFACE-FREEZE-MATRIX.md` 已把 R2 标为未实现的
  应用层门；旧 web 收到 v2 字段虽可忽略，但新 backend 下发 v2 语义/能力会
  造成兼容性误判。Owner 2026-12-09 的“最优”包含长期契约健康。
- **不决定的后果**：R-GOV-06、B0-12；DQ-04 产品翻转缺旧客户端保护；
  契约漂移无法运行时发现。
- **前置证据**：握手测试矩阵；旧/新客户端负例；版本 bump 策略。
- **最早后续切片**：`strict:true` + R2 gate（默认 off）shared-only 切片。

#### DQ-26 X-33 FeaturePort schema ADR（outputRevision interim）

- **决策者**：ARB/CCB。
- **问题**：`TopologyBinding.outputRevision` 目前寄存在 `DocumentIdentity`
  `jsonProperties`（owner-approved scoped interim）；是否批准 FeaturePort/
  OutputRevision schema ADR 与迁移窗口？
- **选项**：
  - **A（本队列建议）**：起草并批准 FeaturePort schema ADR，明确 interim 上限
    与迁移窗口（不晚于 FeaturePort 落地）；在迁移前不宣称多 output port/
    严格 FeaturePort；迁移写 id-map/回读/回滚 fixture。
  - B：现在就在 1.90 迁移 FeaturePort。
  - C：无限期延长 interim。
- **建议与理由**：A。X-33 已记录 interim 的原因（schema 形状未批、owner
  D-2026-12-07-04 要求“先权威后 binding”）；多输出（DQ-14）最终需要真实
  port 元素，但抢在 schema ADR 前迁移会制造第二套未批形状。
- **不决定的后果**：X-33 保持 interim；R-FEAT-09（F-14 多输出）与
  DQ-14 的长期形态受限；`FeaturePort` 完成无法宣称。
- **前置证据**：ADR-G2-05 / OPEN-BIS-5；migration fixture。
- **最早后续切片**：schema ADR 草案 + 迁移计划（不写代码）。

### F. 内核 / 许可（DQ-27..30）

> 本组是**组合决策**：单项能力的具体状态以
> `ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md` 与
> `docs/parity/feature-depth-matrix.md` 为准；本队列只决定方向与主体。
> 其中 Font 以 DQ-10 为准；External Thread 的许可/标准件数据在 DQ-27、
> 几何变体在 DQ-28；Decal 若属视觉资产/渲染则另立渲染 ADR。

#### DQ-27 ACIS 阻塞许可组合（Thicken/STEP/healing/InterOp/ExternalThread）

- **决策者**：Owner + Legal（ARB 会签许可边界的架构影响）。
- **问题**：Thicken/Thicken-sheet、STEP/IGES、healing、InterOp、External Thread
  标准件数据等 `blocked-license` 能力，是继续 blocked、采购新许可，还是用
  近似工程绕行？
- **选项**：
  - **A（本队列建议）**：维持 blocked-license；Delete/Replace/Offset/Thicken
    只走**licensed-scope local repair**（offset/extend/intersect/imprint/sew/
    cover 的显式有限组合），逐案 conformance；STEP/healing/InterOp 不接线；
    External Thread 在标准件数据来源/许可/ADR 完成前保持 gated；任何新许可
    走独立采购/ADR。
  - B：采购 ACIS STEP/healing/InterOp 与标准件数据许可（业务/预算决定，
    可在 G3 前重新评估）。
  - C：用 mesh/启发式近似（违反 P0-09，拒绝）。
- **建议与理由**：A。`ADR-MAP-10` §5 明确“任何 ACIS healing/STEP/InterOp
  接线都禁止”；`EXCEPTIONS.md` X-08 与 ADR-G0-07 把许可边界定为红线；
  近似几何会制造假成功，禁止。
- **不决定的后果**：R-FEAT-01（Thicken/Enclose）、R-FEAT-03（External Thread
  部分）、R-FEAT-05（Delete/Replace 的一部分）、R-FEAT-16；F-2/F-4/F-7 保持
  blocked-license。
- **前置证据**：Legal 书面意见；ADR-MAP-10 许可矩阵；SBOM。
- **最早后续切片**：Legal 分诊备忘录 + 能力账本 blocked 注记（不改代码）。

#### DQ-28 内核高风险变体 Spike（FaceBlend/BodyDraft/Rib/DeleteFace/Replace/Modify/CurvePattern/Surfaces/SheetMetal/MBD/Decal）

- **决策者**：ARB + Kernel owner（领域 AIRR 由 Owner 会签）。
- **问题**：F-3/F-4/F-5/F-7、Surfaces、SheetMetal、MBD/PMI、Curve Pattern、
  Decal 等高风险/领域能力，是先做 S-K1..S-K5 Spike 并逐变体 fail-closed，
  还是整体关闭或等待 TrueForm？
- **选项**：
  - **A（本队列建议）**：执行 S-K1..S-K5（按 S-K1/S-K3 优先）逐变体证据；
    未通过变体 fail-closed；基础能力保留；Surfaces/SheetMetal/MBD/Decal 另立
    领域 AIRR/ADR（Decal 若属视觉资产/渲染，走独立渲染 ADR）；Curve Pattern
    同时受 DQ-14 ports 约束。
  - B：关闭全部高级变体，仅保留基础等半径/中性面/简单 shell。
  - C：等待 TrueForm 再开。
- **建议与理由**：A。`ADR-MAP-10` §4 五族全部 `not-run`，其结论是“先证明或
  显式关闭”；整体关闭会永久失去 F-3/F-7 的产品能力；TrueForm 是长期路线，
  不能替代 Phase 1 的 ACIS 基线。逐变体 fail-closed 满足“最优方案”且不
  伪造能力。
- **不决定的后果**：R-FEAT-01/02/03/04/05/06/16；F-3/F-4/F-5/F-7 与
  Surfaces/SheetMetal/MBD 无法进入实现；ADR-MAP-10 无法收口。
- **前置证据**：Spike 计划/fixture/容差；licensed-scope 清单；领域 AIRR。
- **最早后续切片**：S-K3（delete/replace 局部修复）或 S-K1（blend overflow）
  的代表性语料 Spike。

#### DQ-29 TrueForm M0→M1

- **决策者**：Owner/ARB。
- **问题**：TrueForm 何时从“第二后端”进入 M1？是否在 Phase 1 改变 ACIS 基线？
- **选项**：
  - **A（本队列建议）**：保持 ACIS 为 Phase 1 基线；按 ADR-G0-05 的 M1 门槛
    （SAB 策略、双后端语料、迁移/回滚、provenance、许可、性能、ARB 签字）
    推进 TrueForm；未达门槛不宣称 M1。
  - B：Phase 1 直接把 TrueForm 作为主后端。
  - C：TrueForm 后置到 Phase 2。
- **建议与理由**：A。架构基线明确“真形是长期自研内核、M1 前必须完成 SAB/
  双后端一致性/迁移/回滚决策”；提前切换会同时引爆几何与产品风险。
- **不决定的后果**：ADR-G0-05 的 M1 无法启动；内核战略与许可（DQ-27）缺少
  长期替代路径。无直接行级 R 任务（战略/ADR-G0-05）；下游 R-FEAT-01..07 的
  长期内核路线保持悬空。
- **前置证据**：TrueForm 私有证据（不进入公共仓）；双后端语料；许可。
- **最早后续切片**：M1 readiness checklist（只文档）。

#### DQ-30 求解器许可（libslvs GPL / 绳墨 / planegcs）

- **决策者**：Owner/Legal。
- **问题**：libslvs（GPL-3.0-only）、planegcs（LGPL 参考）、绳墨（自研未就绪）
  的许可与交付姿态如何定？
- **选项**：
  - **A（本队列建议）**：libslvs 仅纯云 SaaS；on-prem/客户端 stop-ship；
    绳墨作为唯一 on-prem 替代路线；planegcs 仅参考、不复制；SBOM/许可门
    强制；禁止 GPL 进入客户端产物。
  - B：采购商业求解器。
  - C：把 libslvs 打包进客户端（违反 X-08，拒绝）。
- **建议与理由**：A。`EXCEPTIONS.md` X-08 与 ADR-G2-06 已定“GPL 仅纯 SaaS”；
  S3-05 需要 Legal/SBOM/artifact provenance；选 A 与 DQ-17 的 S3-05 一致。
- **不决定的后果**：R-PLAT-07、S3-05；求解器 artifact 无法发布；on-prem
  交付无合规路径。
- **前置证据**：Legal 意见；SBOM；绳墨里程碑。
- **最早后续切片**：SBOM/许可门 + on-prem fail-closed 检查。

### G. 证据 / 基线（DQ-31..32）

#### DQ-31 W0-A/W0-B/W0-C live 采集、第二人复核、accepted>0

- **决策者**：Owner + QA（复核人独立）。
- **问题**：谁来采、谁复核、什么节奏、如何接受？当前 W0-A `reviewed=5`、
  `accepted=0`，5 行无第二人复核。
- **选项**：
  - **A（本队列建议）**：建立**采集人 + 独立复核人**双人流程（复核人不同人；
    同一人须登记 `single-person-risk`）；私有证据通道保存 raw/DOM/截图；
    Owner/ARB 按行接受；先补 5 个 reviewed 行的已知缺口（K error/undo、
    C13 invalid/high rho、C20 expression/exact font），再采 SK-E01..E10、
    SK-C21、SK-D10、W0-B 特征行、W0-C 树/UI 行。
  - B：单人采集 + `single-person-risk`。
  - C：用 Help 语料/FreeCAD 代替 live（不允许作为证据）。
- **建议与理由**：A。`ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md` §7
  明确复核与接受流程；`AIRR-P1-BATCH1-APPROVAL-REQUEST-2026-12-08.md` C1
  要求 accepted 或显式 blocked-evidence；accepted=0 是当前所有能力声明的
  总闸门。W0-A 70 行、W0-B 53 行、W0-C 22 行，按批次日推进。
- **不决定的后果**：R-GOV-05、R-EVID-01/02/07、R-PLAT-10；11 份 AIRR 的 C1；
  DQ-04 的全部族翻转；所有 `F`/1:1 声明。
- **前置证据**：live 环境访问/限流/隐私通道；记录 schema；复核人指派。
- **最早后续切片**：Session 2 补齐 5 个 reviewed 行缺口；随后 SK-E07/E08/E09/
  SK-C21（DQ-06 能力声明）。

#### DQ-32 视觉/性能基线数值与参考机器/fixture

- **决策者**：Owner/QA/UX（性能预算由 Owner 批准）。
- **问题**：200/1000 特征、1k 实体/5k 约束的 p50/p95、内存、取消限额，以及
  Onshape 1:1 视觉基线如何定？
- **选项**：
  - **A（本队列建议）**：批准分阶段数值：先 relative B0（已批 cancel ≤100ms/
    零半写为硬不变量），再绝对 p50/p95/内存；固定参考机器、fixture、seed；
    视觉基线按 W0-C live 重建，旧 `visual.spec` 6 张钉版废弃。
  - B：只做 relative，不批绝对值。
  - C：后置。
- **建议与理由**：A。`AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md` 与
  `AIRR-P1A-SOLVER-WORKER-2026-12-08.md` 把数值列为 Pending Owner；S7 ADR
  §11 S7-CCB-09 要求性能/视觉/可访问性验收；旧视觉钉版不等于 Phase 1 1:1。
- **不决定的后果**：R-EVID-04/05；S3-06；S7 视觉/性能验收；E6 门。
- **前置证据**：W0-C live；参考机器；benchmark harness；D-I 预算提案。
- **最早后续切片**：相对基线 + cancel/零半写自动化；随后 W0-C 视觉重建。

### H. 下游引用修复（DQ-33）

#### DQ-33 关系编辑后下游 RegionRefV2 陈 pin（fail-closed / 显式修复 / 自动 re-pin）

- **决策者**：Owner/ARB（契约/版本由 CCB；S1/Region 身份由 ARB）。
- **问题**：v2 关系 edit/skip/delete 改变设计头后，已存在下游特征
  （extrude/revolve/boolean `regionRefs`、loft `sectionRefs`、sweep
  `profileRegionRefs`）的 `RegionRefV2.designHash`/`sketchRevision` 陈 pin，
  特征求值 `Status=1`（保留最后成功几何）。继续 fail-closed、做显式修复/重选，
  还是允许自动 re-pin？
- **选项**：
  - **A**：保持 fail-closed；用户删除特征并重建（当前 manage e2e 口径）。
  - **B**：自动 re-pin；仅当所有 ref 按 `(scope,sketchId,regionId)` 命中且
    `signature` 匹配、ref 集不变、账本 active、无 split/merge lineage；先 B0
    （designHash 内容相等/几何不变），再 B1（身份存活但内容变化）；缺失/歧义
    一律 fail-closed，禁止静默 retarget。
  - **C+**：显式修复/重选 UX（稳定 stale 原因、身份预检、每特征一次
    `updateParams`；缺失 ref 必须用户处理）；Web v2 特征编辑当前 fail-closed，
    需独立 AIRR。
  - **D**：relation-owned Region 绑定 instanceKey/seed lineage 替代 designHash
    pin（契约变更；Phase 1 拒绝）。
  - **E（本队列建议）**：A 为默认 + 先做 C+；B0/B1 仅在 CCB 批准、独立版本/
    flag、全部身份条件满足时启用；缺失/歧义继续 fail-closed。
- **建议与理由**：E。`R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`
  已证明 Region 身份是 regionId，signature 只能做 ID 命中后的 matcher；按面积/
  下标/最近几何找候选是几何巧合。静默 retarget 会改变体积/设计意图；全自动
  又会掩盖丢失引用。显式修复先落地，自动子集后置。
- **不决定的后果**：R-SKETCH-26、R-FEAT-14 保持；关系管理编辑后下游特征只能
  删除重建；冷开/undo/last-body 语义无正式口径。
- **前置证据**：manage e2e（已备）；S1 Region 身份/lineage；CCB-7 与 1.90/
  1.91 版本列车；`updateParams` 是否允许改 ref 集；Undo 恢复 revision/
  designHash 的 C06 风险；SK-E08 live 下游重算语义（not-collected）。
- **最早后续切片**：C+ 的 AIRR（v2 特征编辑/修复入口）——
  `AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` 已备（Draft/Pending，
  非批准）；随后 B0/B1 的 CCB/版本/flag 决定。C+ 评审重点：ID-first 诊断、
  missing/ambiguous 用户处理、ref 集是否可改、updateParams 无 base pin、
  loft/sweep 只读、last-body 仅显示。

---

## 6. 已决方向（不重开）与仍缺的签收

> 下列方向已由 Owner 记录确定；本队列**不建议重新辩论**，但其中多数仍缺
> 实现授权、ADR 签字或 CCB 签收——缺的部分已映射到本队列对应决策。

| 已决方向 | 记录 | 仍缺 |
|---|---|---|
| D-R1 Conic 新 kind；Slot 参数化 relation（非 primitive） | `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` | Slot 实现仍等 DQ-06 与 SK-C21 |
| D-R2 Text in-scope；provider 必做 | 同上 | provider/许可选型 → DQ-10 |
| D-R3 relation-owned + 稳定实例 ID + skip | 同上 | ADR 批准 → DQ-06 |
| D-R4 新尺寸过定义自动 driven + 提示/回执 | 同上 | 执行层/回执 → DQ-12 |
| D-R11 Intersection/Quadrant 新 kind | 同上 | ADR → DQ-07 |
| D-R12 G1 现在；G2/G3 按能力门 | 同上 | S3 conformance → DQ-17 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | 同上 | 数值/覆盖 → DQ-15 |
| Conic/Slot schema + 连续性门条件批准 | `ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md` | Conic 产品注册/Region → DQ-04/13 |
| C13 D-C13-2（rho B+D2-a）、D-C13-3（shared-vertex/merge A）、D-C13-5（rho/表达式目标） | `C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md` | 产品注册/CCB → DQ-04；merge ADR → DQ-13 |
| one-undo 在 output enforce 产品批次默认 on，当前 off | `OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md` | 时点/默认值 CCB → DQ-03 |
| 剩余任务选择最优方案、全速实现（默认 off/证据/CCB 不变） | 同上 | 逐项决策仍按本队列 |
| X-30 pre-M3 1.0.4 recreate-only | `EXCEPTIONS.md` X-30；Owner 2026-12-07 | 扩展到非映射 v1 → DQ-20 |
| X-32 直接服务调用残余（API 非支持路径） | `EXCEPTIONS.md` X-32 | 复核窗口，不阻塞 |
| X-34 CommandJournal durable high-water interim | `EXCEPTIONS.md` X-34 | 正式 schema ADR/迁移窗口 |
| K10 A（通用 N 点 fitSpline）目标；A1 首切片 | `OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md` | K10 conformance/CCB（DQ-17） |

---

## 7. 决策关闭与任务解锁矩阵（摘要）

| 决策 | 直接关闭的 R-IDs / 门的代表项 | 下游 |
|---|---|---|
| DQ-01 | R-GOV-01/02/04/07、R-C5-01 | 所有 CCB 翻转、发布 |
| DQ-02 | R-GOV-02/07、R-DATA-08 | 产物配对、verify-stack |
| DQ-03 | R-GOV-03、R-PLAT-03、B0-07 | C13 产品启用、C5 |
| DQ-04 | R-GOV-04、R-SKETCH-25、B0-01 | C5 P2 |
| DQ-05 | R-GOV-08、B0-11/B1-07 | C0 exit、C5 |
| DQ-06 | R-SKETCH-01..05、B0-02 | C4-OD-06、C5 |
| DQ-07 | R-SKETCH-06、B0-03 | C4-OD-07、C2.5 |
| DQ-08 | R-SKETCH-07/08/09/17/18、B0-04 | C5 TOOL-11 |
| DQ-09 | R-SKETCH-10/11/23、B0-05 | C5 TOOL-08/13 |
| DQ-10 | R-SKETCH-13、C2、B2-01 | 21 实体/full |
| DQ-11 | R-SKETCH-14/15/16、B0-06 | C4-OD-02/03 |
| DQ-12 | R-SKETCH-14、S3 | 诊断/回执 |
| DQ-13 | C13 Region、R-SKETCH-24 | C4-OD-05 |
| DQ-14 | R-PLAT-04/05/13、R-FEAT-09 | S5-04、F-14 |
| DQ-15 | R-PLAT-05、R-C5-03 | KEEP-05 |
| DQ-16 | R-PLAT-02/03、R-FEAT-17 | S7-03 |
| DQ-17 | R-PLAT-06/07 | DQ-12、诊断 UI |
| DQ-18 | R-PLAT-08、R-PLAT-15 | F-14 消费 |
| DQ-19 | R-PLAT-11/12、R-FEAT-11/12 | UI 波次 |
| DQ-20 | R-C5-03、R-FEAT-14、B0-10 | C5 P4/P5 |
| DQ-21 | R-C5-01..05 | v1 退役 |
| DQ-22 | R-GOV-09、B0-13 | C5 B0 |
| DQ-23 | R-GOV-10、B0-12 | 发布 provenance |
| DQ-24 | R-GOV-11、R-EVID-06 | CI |
| DQ-25 | R-GOV-06、B0-12 | DQ-04 |
| DQ-26 | X-33、R-FEAT-09 | DQ-14 |
| DQ-27 | R-FEAT-01/03/05/16 | F-2/F-4/F-7 |
| DQ-28 | R-FEAT-01..06/16 | F-3/F-5/F-7/领域 |
| DQ-29 | ADR-G0-05、M1 | 内核战略 |
| DQ-30 | R-PLAT-07、S3-05、X-08 | 求解器交付 |
| DQ-31 | R-GOV-05、R-EVID-01/02/07、R-PLAT-10 | DQ-04 |
| DQ-32 | R-EVID-04/05、S3-06、S7-CCB-09 | E6/视觉 |
| DQ-33 | R-SKETCH-26、R-FEAT-14 | 关系编辑后的下游 rebuild/repair |

---

## 8. 风险与诚实边界

1. **本文件不是“决定包”**：它不替任何主体签字；不得把“建议 A”读成“已选 A”。
2. **不得伪造同意**：任何“Owner 已同意 / ARB 已批准 / CCB 已签收”的说法必须
   指向独立决定记录；本文件不提供该记录。
3. **不得把决定当证据**：即使某项获批，未 accepted 的 W0 行、未真栈的切片、
   未配对发布的能力仍是 `BLOCKED-*`。
4. **不得把默认 off 当完成**：所有 v2 能力默认 off；产品默认仍是 v1；
   C5 删除只能在 C0–C4 全绿后执行。
5. **不得把本文件当 437 backlog 状态**：行级状态仍以
   `docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md` 与 JSON 为准。
6. **公共仓边界**：本文件只使用相对路径与公开/脱敏事实；不包含私有源码、
   私有绝对路径、密钥、native 构建证据或客户数据。
7. **到期项**：X-05 2026-12-31 到期；未在到期前出具正式决定时，按
   `DEVELOPMENT-RULES.md` 升级或停止相关功能，不得静默延期。

---

## 9. 空白签字模板（不得预填）

> 本块仅为未来会议记录提供格式；**当前无任何签字、无任何同意**。任何签字
> 必须落在独立文件（Owner 决定记录 / ARB 签字页 / CCB 记录 / Legal 意见），
> 不得在本文件上补签冒充。

| 决策 | 决定（同意/拒绝/条件批准/拆分/后置） | 条件 | 签字主体 | 日期 | 记录文件 |
|---|---|---|---|---|---|
| DQ-01 |  |  |  |  |  |
| DQ-02 |  |  |  |  |  |
| … |  |  |  |  |  |

---

## 10. 不宣称

- 本文件不是批准、签字、CCB/ARB 记录、AIRR/ADR 裁决、实现授权或证据。
- 不宣称任何决策已作出；不宣称任何 R-任务已解锁/完成；不宣称任何能力
  full/1:1/产品启用。
- 不宣称 Gate/Stage/release 变化：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；
  能力账本 full=0。**
- 不宣称 C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/脱敏
  事实。

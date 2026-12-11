# P1 AIRR 评审包（2026-12-08）

> 状态：**Batch 1 已 Owner 条件批准（2026-12-08）；其余批次仍 Draft/Pending。
> 本包不是实现授权、不是 W0 证据、不是 Gate/Stage/release 进展。**
> Batch 1 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> 本包把 2026-12-08 起草的 35 份 AIRR（全部 **Draft / Pending**）按评审批次、
> 依赖、决策点与证据阻塞整理给 Owner/ARB。覆盖矩阵：
> `docs/parity/AIRR-COVERAGE-2026-12-08.md`（145/145 行有 Draft AIRR；
> 覆盖 ≠ 批准）。W0 证据：`reviewed=5`、`not-collected=140`、`accepted=0`
> （5 行 reviewed = SK-C13/C20/K10/K14/K15，无第二人复核）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 评审包目的

1. 让 Owner/ARB 按批次审阅，而不是一次性吞 35 份文档。
2. 明确每份 AIRR 的矩阵覆盖、phase、关键依赖、内核/许可/证据阻塞。
3. 把需要 Owner 决策的架构分叉单列（§4），避免“批准 AIRR 时才发现要选型”。
4. 记录批准状态与条件；**批准 AIRR 不等于实现授权、不等于 W0 证据通过、不等于
   能力 full**。

---

## 2. AIRR 清单（35 份，全部 Draft/Pending）

### 2.1 横切使能（13）

| AIRR | 范围 | 关联行/作用 | 关键依赖/阻塞 |
|---|---|---|---|
| `AIRR-P1A-IDENTITY-WIRING-2026-12-08` | 持久身份/RegionRef/TopologyRef/命名退役/迁移 | S1；全草图/特征 | 命名/迁移评审；旧 fixture |
| `AIRR-P1A-SOLVER-WORKER-2026-12-08` | solver-neutral worker；drag/inference/accept/诊断/性能扩展 | S3；全草图 | D-2026-12-08-02 只批准 core；扩展待批 |
| `AIRR-P1A-HISTORY-SCHEMA-2026-12-08` | HistoryRow 9 kind/5 状态/ports/legacy main/orderKey | S2-01；F-14/F-15 | schema/迁移 |
| `AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08` | feature-owned ports、Split 双侧/Mirror new-body 切片 | S2-02；F-5/F-14 | RPC bump/CCB |
| `AIRR-P1A-HISTORY-EDIT-2026-12-08` | insert/delete/reorder/rollback/Final/paused/edit-to-creation | S2-03；FT | 依赖守卫/undo |
| `AIRR-P1A-SUPPRESSION-FAULT-2026-12-08` | user/cascade suppression、fault/pending、last-healthy | S2-04；FT | 状态优先级/诊断 |
| `AIRR-P1A-PREVIEW-PLAN-2026-12-08` | validate→plan、planDigest、preview 零写、receipt | S2-05；全特征 | 与 commit 同一 plan |
| `AIRR-P1A-UNDO-GROUP-2026-12-08` | 一操作一 undo、opId/baseRevision/idempotency、push 边界 | S2-06；全编辑 | CommandJournal/S2 |
| `AIRR-P1A-SKETCH-DOMAIN-2026-12-08` | 草图域父 AIRR（实体/约束/尺寸/编辑/诊断/外部/输出/迁移） | S4；70 草图行 | 8 子 AIRR；W0-A |
| `AIRR-P1A-FEATURE-PLATFORM-2026-12-08` | manifest/paramsVersion/21 类型/1C 登记/迁移 | S5；F-1/F-13 | manifest/schema/CCB |
| `AIRR-P1A-DATA-MINIMUM-2026-12-08` | typed tabs/version refs/config 身份/Where Used 预留 | S6；数据 | schema/ADR |
| `AIRR-P1A-UI-FRAMEWORK-2026-12-08` | 命令/表单/选择/预览/HITL/树/诊断/错误/i18n | S7；F-1/UI/FT | 每 UI 行 live |
| `AIRR-P1A-EVIDENCE-SCALE-2026-12-08` | W0-A/W0-B/真栈/oracle/失败/200-1000/CI/治理 | S8；全家族 | 证据访问/性能数值 |

### 2.2 S4 草图子域（8）

| AIRR | 范围 | 关联行 | 关键阻塞 |
|---|---|---|---|
| `AIRR-P1A-S4-ENTITIES-2026-12-08` | 21 创建工具；conic/slot/控制点/text glyph | SK-C01..C21 | **conic/slot kind、字体/字形许可** |
| `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | 15 手动 + 推断 + Quadrant/Use/Intersection | SK-K01..K18 | Intersection/Quadrant kind；G2/G3 |
| `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | 10 子族/驱动从动/单位公差负值/表达式/放置 | SK-D01..D10 | auto-driven 策略 |
| `AIRR-P1A-S4-EDIT-2026-12-08` | Trim/Extend/Split/Offset/Fillet/Chamfer/Mirror/Pattern/Transform/Use | SK-E01..E10 | **参数化 relation schema** |
| `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | DOF/Constraint manager/Profile inspector/冲突/拖拽/accept/会话 undo | SK-G01..G09 | 拖拽协议/诊断码 |
| `AIRR-P1A-S4-EXTERNAL-2026-12-08` | Use/Intersection/Pierce/externalRefs | SK-G10/K11/K17/E10 | silhouette/Intersection；linked/version 后续 |
| `AIRR-P1A-S4-OUTPUT-2026-12-08` | Output 1.0.5/RegionId/profile/下游消费 | SK-G11/D7 | conic/slot/text eligibility |
| `AIRR-P1A-S4-MIGRATION-2026-12-08` | v1 双读/legacy snapshot/映射/旧 fixture/回滚 | SK-G11/D8 | 分类器/私有证据/snapshot GC |

### 2.3 特征族（14）

| AIRR | Phase | 范围 | 关键阻塞 |
|---|---|---|---|
| `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | P1A | Extrude/Revolve/Sweep/Loft/Thicken/Enclose | Thicken blocked-license；Enclose 内核/许可 |
| `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08` | P1A | Fillet/Face Blend/Chamfer/Draft/Body Draft | Face Blend/Body Draft 内核/许可 |
| `AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08` | P1A/P1B | Rib/Shell/Hole/External Thread | Rib/Thread 内核/许可；钻表/标准表数据 |
| `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | P1A | Pattern/Mirror/Boolean/Split/Transform | Curve Pattern 内核；Split ports |
| `AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08` | P1B | Wrap/Emboss/Decal | Emboss Help 缺页；显示管线 ADR |
| `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08` | P1A | Delete Part/Face/Move/Replace/Modify Fillet | Delete Face blocked-kernel；Replace/Modify 内核 |
| `AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08` | P1A | Plane 8 类型/Helix 3 类型/MC | Helix 曲线；MC owner/attachment |
| `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08` | P1A/P1B/P2 | Variable/Derived/Query/Composite/Tag/Custom | Variable Studio；跨文档 refs；Custom P2 |
| `AIRR-P1B-F10-SURFACES-CURVES-2026-12-08` | P1B | Surface 7 + Curve 11 | 曲面/曲线内核/连续性/偏差 |
| `AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08` | P1B | Sheet Metal/Frames/Flex PCB | 钣金/展开/标准库/许可 |
| `AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08` | P1B | MBD/Materials/Appearance/Tables | STEP blocked-license；Custom Tables P2 |
| `AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | P1A | 创建/结果/端条件、ports、状态/重建横切 | 消费 S2-01/02/03/04/06，不重复实现 |
| `AIRR-P1B-F16-CONFIGURATIONS-2026-12-08` | P1B | Part Studio/Variable Studio 配置 | Assembly 配置另域；配置 schema |
| `AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08` | P2/X | FeatureScript/Custom Features 边界 | out-of-scope；重启需独立 ADR/安全/Legal |

---

## 3. 证据与覆盖状态

- **规划覆盖**：145/145 行有 Draft AIRR；无未覆盖行。来源
  `docs/parity/AIRR-COVERAGE-2026-12-08.md`。
- **W0 证据**：全局 `reviewed=5`、`not-collected=140`、`accepted=0`；5 行
  reviewed 为 SK-C13/C20/K10/K14/K15（Owner 确认，无第二人复核）。
  - **in-scope 未采集 138 行** = 145 − 5 reviewed − 2 P2/X out-of-scope；
  - 执行队列“未 accepted”为 **143 行**（含 5 reviewed，因仍未 accepted），
    不等于未采集；
  - W0-A 70 行中 5 reviewed / 65 not-collected；W0-B P1A 34 / W0-C 22 /
    P1B 17 仍未采集。
  来源 `ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`（队列口径为“未 accepted”）。
- **能力账本**：`full=0`；本评审包不改变任何能力状态。
- **Gate**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。

> 批准 AIRR 不替代 W0 accepted 证据；没有 accepted 证据的行不得标 `F`，也不得
> 进入实现“完成”声明。
> **2026-12-08 Owner C1 豁免**：仅 SK-C13/C20/K10/K14/K15（reviewed + 一般
> 行为/operator trace）；不升 accepted/F，C2–C6 继续适用；见
> `AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`。

**Batch 0 决策（2026-12-08，已记录）**：D-R8 具备 live 访问、可执行 W0；
D-R9 F-17/F-9-06 确认 P2/out-of-scope；D-R10 F-1 由 S7 + F-13/14/15 覆盖；
Batch 1 草图域优先。记录见
`docs/architecture/AIRR-P1-BATCH0-DECISIONS-2026-12-08.md`；这不是 AIRR 批准。

**Batch 1 部分决策（2026-12-08，已记录）**：D-R1 Conic 新 kind + Slot relation；
D-R2 Text in-scope，底座提供 glyph/font provider；D-R3 relation-owned + 稳定
实例 ID + skip；D-R4 Onshape 自动 driven + 提示/回执；D-R11
Intersection/Quadrant 均新 kind；D-R12 G1 现在、G2/G3 按能力门；D-R13
legacy snapshot 保留 + 上限 + 压缩/GC。记录见
`docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`；D-R5/D-R6/D-R7 仍按
后续批次；这不是 AIRR 批准。

---

## 4. Owner/ARB 决策点（评审前需裁决）

| ID | 决策点 | 选项/建议 | 影响 |
|---|---|---|---|
| D-R1 | Conic/Slot 实体：新 kind vs 组合几何 | 建议按 S4-ENTITIES 做 ADR，优先新 kind（可 profile/Region） | 草图实体/求解/输出 |
| D-R2 | Text 字形引擎/字体许可 | 建议独立 ADR + 字体许可；未批准前 Text gated | 实体/Region/UI |
| D-R3 | 草图阵列/镜像/变换 relation schema | 建议 relation-owned 实例 + 稳定 ID/skip；禁止独立副本 | S4-EDIT/输出/undo |
| D-R4 | 新尺寸过定义 auto-driven 策略 | 建议按 Onshape 自动 driven + 提示/回执；不静默翻转既有 | S4-DIMENSIONS/诊断 |
| D-R5 | Ports/multi-output 范围 | 建议先按 S2-02 Split 双侧/Mirror new-body 切片，F-14 全量后置 | F-5/F-14/undo |
| D-R6 | 迁移 legacy snapshot 保留/GC | 建议 Owner 定上限/压缩/GC；不无限增长 | S4-MIGRATION/存储 |
| D-R7 | P1B 排期与 gated 诚实 | 建议 P1B 不阻塞 P1A；未实现保持 gated/blocked，不占位 | F-6/F-10/F-11/F-12/F-16 |
| D-R8 | W0 live 证据访问/归属 | 需明确采集人/私有通道/复核人；当前无法在公共仓采集 | 全家族实现门 |
| D-R9 | F-17 out-of-scope 确认 | 建议确认 P2/out-of-scope；不实现 FeatureScript | UI/数据/安全 |
| D-R10 | F-1 覆盖方式 | 建议由 S7 + F-13/14/15 覆盖；如要单列 Feature Entry AIRR 需另起草 | F-1/UI |

---

## 5. 建议评审批次

| 批次 | AIRR | 目的 | 前置 |
|---|---|---|---|
| Batch 0 | 本包 §4 D-R8/D-R9/D-R10 | 确认证据访问、F-17 out-of-scope、F-1 覆盖 | 无 |
| Batch 1 | S1、S3、S4 父 + 8 子 | 草图域实现就绪 | Batch 0；W0-A 采集计划 |
| Batch 2 | S2-01..06、S5、F13-F15 | 历史/ports/状态/特征平台 | Batch 1 依赖澄清 |
| Batch 3 | F-2/F-3/F-4/F-5/F-7/F-8/F-9 | P1A 特征族 | Batch 1/2；W0-B P1A 证据 |
| Batch 4 | F-6/F-10/F-11/F-12/F-16 | P1B 规划就绪 | Batch 3；内核/许可/显示 ADR |
| Batch 5 | S6/S7/S8、F-17 边界 | 数据/UI/证据/out-of-scope | 全批次；W0 执行 |

> 每批可“批准 / 修改后批准 / 拒绝 / 仅确认边界”；未批准项保持 Draft，
> 不进入实现。

---

## 6. 批准语义（必须写入签字记录）

- **AIRR 批准 = 实现就绪性批准**，不是：
  - 实现授权（仍需 Owner 明确开工批次）；
  - W0 证据通过（`accepted` 仍需 live 采集+复核）；
  - 能力 `full`（仍需 XJ E0–E5 + 真栈 + oracle）；
  - Gate/Stage/release 变更。
- **条件**：内核/许可项（Thicken/Enclose/Face Blend/Body Draft/Rib/External
  Thread/Delete Face/Replace/Modify/曲面/钣金/STEP/字体/标准库）保持
  blocked-license/blocked-kernel，除非独立 Legal/ADR。
- **证据**：无 accepted 证据的行不得标 `F`；W0 未采集不得宣称“全部 UI/功能完成”。
- **安全**：FeatureScript/Custom Features 保持 P2/out-of-scope；不得以占位/假成功
  冒充。

---

## 7. 签字记录模板

| 批次 | AIRR/组 | 决定（批准/条件批准/拒绝） | 条件/修改项 | 签字人 | 日期 |
|---|---|---|---|---|---|
| Batch 0 | D-R8/D-R9/D-R10 + Batch 优先 | 已记录（范围决策，非 AIRR 批准） | live 可执行；F-17 out-of-scope；F-1 由 S7+F13/15 覆盖；Batch 1 优先 | Owner 会话 | 2026-12-08 |
| Batch 1 | 11 份（S1/S3/S4 父 + 8 子） | 条件批准 | C1–C6；W0 accepted=0、字体许可、G2/G3、内核、ADR、默认 off | Owner 会话 | 2026-12-08 |
| Batch 2 |  |  |  |  |  |
| Batch 3 |  |  |  |  |  |
| Batch 4 |  |  |  |  |  |
| Batch 5 |  |  |  |  |  |

> Batch 0 已记录范围决策；Batch 1 已 Owner 条件批准（条件 C1–C6）；
> Batch 2–5 仍空白/Draft。本包不预填任何未发生的批准。

---

## 8. 开放问题（评审时回答）

1. D-R1..D-R10 的选择/条件。
2. W0 live 采集的负责人、私有通道、复核人、批次节奏。
3. 内核/许可 ADR 的 Owner/Legal 责任人与时间线。
4. P1B 是否与 P1A 并行规划；gated 入口是否显示/隐藏。
5. F-1 是否单列 AIRR；Feature Entry 框架是否并入 S7。
6. AIRR 修改后的再评审/冻结机制；版本/变更记录。

---

## 9. 不宣称

- 不宣称任何 AIRR 已批准/已实现/已产品启用。
- 不宣称 145/145 覆盖等于完成；覆盖只是 Draft 规划。
- 不宣称 W0 证据已采集/已接受；当前 accepted=0。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。

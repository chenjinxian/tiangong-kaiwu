# AIRR — P1-A 草图求解器 Worker 产品化（Conformance / 交互 / 诊断）

- 标题：P1-A 草图求解器 Worker 产品化（solver-neutral IR、worker、conformance、
  drag/inference/accept-as-driven、诊断、GPL/许可、性能）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S3-01..S3-06；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-K*`、`SK-D*`、`SK-G01/G04/G05/G06/G07/G11`、`F-2/F-3` 相关求解前置
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`（通常不改）、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（实现级/artifact 级）**。ADR-MAP-05（Owner 2026-12-05 批准）、
  ADR-MAP-15（Owner 2026-12-06 批准）、ADR-G2-06、ADR-MAP-10 已冻结求解器语义/
  执行边界方向；本 AIRR 只评审 **P1-A 产品化就绪性**。若新增 solver artifact/ABI、
  诊断字段、RPC 字段或迁移协议，仍需实现级 ADR 与私有仓评审。
- 覆盖关系：本 AIRR 覆盖 S3-01..S3-06 全部工作包（worker、conformance、诊断、
  交互、许可/artifact、性能）。`PHASE-1A-ENABLERS-BACKLOG` 中的
  `SOLVER-CONFORMANCE`/`SOLVER-DIAGNOSTICS`/`SKETCH-INTERACTION`/`SOLVER-LICENSE`
  是**可选拆分名**，不是独立获批前提；若 ARB 在 Batch 1 评审要求拆分，再另行起草
  Draft 子 AIRR。条件 C1–C6 未满足前仍不得开工。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的验收必须包含 Onshape live 证据；FreeCAD/planegcs
> 行为不计入验收。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
> **Owner 2026-12-08（Batch 1）**：G1 现在交付；**G2/G3（Curvature/Flow）按
> S3 能力/spike 门**，未通过保持 gated，不假实现。见
> `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`；能力门 schema/流程见
> `ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`（Draft）。
> 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked；本文件不构成
> Legal/SBOM 结论。

---

## 0. 与既有批准的关系（关键）

Owner `D-2026-12-08-02` **仅批准求解器核心端口**：solver-neutral worker、确定性/容差、
failed/over 零写、under 保存 `outputEligible=false`，默认 off；**drag、
accept-as-driven、inference、数值预算/配额仍后置**。

P1-A 的 Onshape 1:1 目标要求：

- 拖拽草图时的连续/增量求解与预览；
- 自动推断/自动约束（Onshape inference）；
- 过定义/冲突时 accept-as-driven / 诊断/修复；
- DOF/约束管理器/诊断 UI；
- 大草图/大量约束的性能与取消语义。

因此本 AIRR **请求扩大 S3 范围**：在核心端口之外，明确纳入
drag/inference/accept-as-driven/诊断/性能；但：

1. 本 AIRR 的条件（C1–C6）未满足前，上述扩展仍保持后置/默认 off；
2. 任何 drag/accept-as-driven 实现必须先关闭或显式处理 X-05（草图 op 不可逆）/
   FeatureOp envelope/CommandJournal 依赖；
3. 本 AIRR 不重开 ADR-MAP-05 的语义；只评审 P1-A 实现与 Onshape 1:1 验收；
4. 若 Owner 不批准扩展，P1-A 只能保留核心端口，**不得宣称草图交互/诊断完成**。
5. G1 现在交付；G2/G3 不因本 AIRR 自动放行：需 S3 能力/spike 通过后才启用，
   未通过保持 gated（Owner 2026-12-08）。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。 D-R4/D-R12 只固化求解边界，不自动批准 §0 的
> drag/inference/accept-as-driven/诊断/性能范围扩展。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **适用** | Conic 进入 solver-neutral IR/求解映射与 conformance（rho/控制点、退化分类）；shared `SKETCH_B1_IMPLEMENTATION_GATES.conic` 在实现级 ADR/schema 前保持 `pending`。Slot 不作为 primitive 求解，只求解 relation 生成的实例。V1/V3 增加 conic 黄金向量与确定性。 |
| D-R2 Text in-scope + glyph/font provider | **不适用** | Text 轮廓是 profile/glyph 派生，不进入约束求解；provider 归 S4-ENTITIES/S4-OUTPUT。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **适用** | 生成实例以稳定实例 ID 进入 IR；skip 实例不参与求解；relation regeneration 在事务内、solver 外；改 count/参数后的实例集变化不得改变未变实例的 ID。V1/V3 增加 relation 实例确定性。 |
| D-R4 auto-driven + 提示/回执 | **适用** | V7：新建尺寸过定义时求解器只返回 over/conflict 诊断；auto-driven 是显式编辑 + 回执，求解器永不自动翻转 driving。失败码沿用 `sketch/over-constrained`/`sketch/conflicting-constraints`/`sketch/redundant-constraint`，由 UI 层决定是否提议 driven。 |
| D-R11 Intersection/Quadrant 新 kind | **适用** | 两种新约束 kind 进入求解映射/conformance；开放曲线 Pierce 与闭合曲线 Intersection 的语义、Quadrant 轴点绑定必须显式；不支持/退化选择 fail-closed。V1/V2/V4 覆盖。 |
| D-R12 G1 现在 / G2-G3 能力门 | **适用（核心）** | G1（tangent/normal）现在交付；G2（curvature）/G3（flow）仅在 solver capability/spike + conformance 通过后启用，未通过保持 gated 并返回能力拒绝诊断，不以假约束或假连续替代。V4/V7 增加能力门证据；descriptor/握手见 `ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`（Draft）。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | 求解结果是派生 artifact，无 legacy snapshot；output/cache 可丢弃。 |

**证据状态（2026-12-08）**：全局 145 行 `reviewed=5`（SK-C13/SK-C20/SK-K10/
SK-K14/SK-K15，Owner 确认、无第二人复核）、`not-collected=140`、`accepted=0`；
`acceptanceStatus` 仍 `not-started`。与求解直接相关的 K10/K14/K15 虽 `reviewed`，
Known gaps（K error/undo、C13 invalid/high rho、C20 expression/exact font）仍开放，
不得据此宣称 solved+DOF0、G2/G3 能力或 conformance 通过。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的草图/约束/尺寸/特征全都依赖求解结果与诊断：

- 当前产品主链仍是 legacy 同步 libslvs（5 实体/19 约束；整表覆写；无 solver 版本/
  seed/tolerance 信封）；
- v2 `SolverNeutralSketchIR`/`SketchSolveResult` 与核心 worker port 已实现，但默认
  off；验证只到 under-constrained 真栈 + 少量 worker smoke；
- **尚无以约束真栈 solved+DOF0 的产品路径**；
- drag/inference/accept-as-driven 未实现；诊断只有 status/颜色，无 Constraint
  manager/DOF 面板；fitSpline/conic 与部分尺寸映射 unsupported；
- per-request tolerance 仅 echo；soft deadline 未实现；pool ownership 未决；
- libslvs GPL-3.0-only 仅纯 SaaS；发布产物含 GPL native 仍 stop-ship。

**目标**：把 v2 solver worker 从“默认 off 的核心端口”推进为 P1-A 可验收的产品路径：
solver-neutral IR/result 原样使用；失败零写；solved/DOF/诊断可复现；Onshape 1:1 的
拖拽/推断/accept-as-driven/诊断可用；许可边界可审计；性能有基线。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| V1 | 代表子集（至少 point/line/circle/arc + 全部 15 约束/10 尺寸行（9 类 + SK-D10））在真栈 solved+DOF0；`solvedHash` 可复算 | E0/E1/E2 |
| V2 | failed/over 零设计写；under 保存但 `outputEligible=false`；crashed/timed-out/cancelled/tampered 零写；无 partial/stale 消费 | E0/E1/E2/E5 |
| V3 | 同请求+同 solver artifact+同 seed/tolerance 在进程重启后 bit-identical；跨平台只承诺容差内等价 | E0/E2 |
| V4 | 诊断（DOF/冲突/冗余/部分/畸形）与 Onshape 1:1 文案/颜色/定位/修复行为一致；UI 与求解结果一致 | E2/E3 |
| V5 | 拖拽帧零写、warm start、旧帧丢弃、松开一次提交；Onshape 1:1 拖拽行为（哪些移动/保持/失败） | E2/E3/E5 |
| V6 | 自动推断/自动约束在 Onshape 1:1 触发条件下工作；可关闭；不把推断结果伪装为显式约束 provenance | E2/E3 |
| V7 | accept-as-driven/驱动↔从动/过定义诊断/修复与 Onshape 1:1 一致；求解器永不自动翻转 driving | E2/E3 |
| V8 | 无 GPL 进入客户端/on-prem 包；solver artifact/provenance/SBOM 可查；Legal/Release 门 | E0/私有证据 |
| V9 | 性能：取消 ≤100 ms 且零半写（已批准硬不变量）；大草图/配额绝对数值待 Owner 批准后测量 | E6（数值 Pending） |
| V10 | 所有交互/诊断相关 UI 行有 Onshape live 1:1 证据（或 `blocked-evidence`） | E3 |

**产品启用边界**：本 AIRR 可先实现默认 off + 隔离真栈验收；产品默认启用需
CCB/release owner、配对发布与 Legal（GPL/artifact），不因 AIRR 批准自动开启。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| 拖拽求解 | 拖哪个点/线/圆/弧时哪些实体移动、哪些约束保持、何时失败/回弹、预览帧率/取消 |
| 自动推断 | 画线/弧/矩形时的水平/垂直/相切/重合/等长/中点等提示与自动约束；关闭推断后的差异 |
| DOF/诊断 | 欠/全/过定义的颜色、Constraint manager 的列/过滤/状态、冲突/冗余/部分冗余的文案与定位 |
| accept-as-driven | 过定义时接受为从动的 UI、驱动/从动切换、删除/修复、负值/单位/表达式 |
| 拖拽提交 | 松开后一次 undo、失败回滚、冷开/重开后的结果 |
| 大草图 | 可采集时的延迟/取消/失败；不可采集登记 blocked-evidence |

> planegcs/FreeCAD 的 tag/QR/删除-重解/临时约束仅作**算法参考**；不得用其默认
> 文案/UI/阈值替代 Onshape。solver-neutral IR 是玄镜契约，不是 FreeCAD 语义。

### 1.4 非目标

- 不做 3D/mate/装配求解（ADR-MAP-12，AG6）；只做 2D 草图。
- 不在本 AIRR 新增 21 实体/15 约束/10 尺寸行（9 类 + SK-D10）家族（S4）；本 AIRR 只做求解/诊断/交互
  基础设施与 conformance。
- 不把 solver 搬入 BRepCore/PSBRepGeometry；P1-A 继续用私有 worker；若迁入
  imodel-native 原生子系统，另立 ADR。
- 不实现绳墨 backend（未研发/未证）；不宣称 solver 可替换完成。
- 不写具体性能数字/配额；PB-SK-01..05 数值仍 Pending。
- 不宣称 G0/G1/G2/G3/Stage/release；不 commit/push/release。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 求解器语义契约 | `SolverNeutralSketchIR`（严格 parser）、`SketchSolveResult`（四态/DOF/failed/redundant/conflictRank/solvedHash/validity）、`SketchOutput`、validators | `packages/shared/src/modeling/sketch-ir.ts` | 复用；不改语义；如需诊断字段 additive 由 CCB |
| 私有 modeling-server | solver worker/port/启动/队列/重启 | `SolverWorkerHost/Main`、`sketch-solve-port-v1`、`SKETCH_V2_SOLVER_MODE=off|worker` | 仓外私有 | 扩展：产品化/conformance/诊断/交互 |
| 私有 modeling-server | v2 设计/persistence/CommandJournal | `SketchDesignPersistence`、`applySketchEdit`、journalSeq、output producer | 仓外私有 | 复用；求解仍在 EditTxn 外 |
| planegcs（FreeCAD） | 约束误差/gradient、tag、QR、删除-重解、临时约束/SQP | `GCS.cpp`、`Constraints.cpp`、`SubSystem.cpp`（研究基线） | `D:\Github\FreeCAD` | **仅算法参考**；LGPL-2.1-or-later；不复制代码，需 Legal |
| libslvs（SolveSpace） | 当前原生求解 backend | 专用 worker 内 `slvs.node` | 私有 artifact | 复用（保留）；GPL-3.0-only 仅纯 SaaS；on-prem/客户端红线 |
| 绳墨（ShengMo） | 未来自研 backend | 未研发/未证 | — | 不适用；N6 未来 backend |
| imodel-native | 未来原生 solver 子系统 | 无 | — | 不适用；迁入另立 ADR |
| luban-cad/apps/web | 草图 v2 只读/编辑门、诊断 UI | `VITE_SKETCH_V2_MODE/EDITOR`、`useSketchSystem`、`SketchV2DesignReadout` | `apps/web/src/modules/part-studio/` | 扩展：诊断面板/拖拽/推断/accept-as-driven UI |
| luban-cad/packages/viewer | 草图曲线/尺寸/拓扑装饰 | 装饰件/选择投影 | `packages/viewer/` | 复用显示；不持有求解事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools`、`Sketch.*` | `packages/editor/*` | 不适用（不改工具生命周期） |
| itwinjs-core | 事务/事件 | `BriefcaseTxns`、`onCommitted` | `itwinjs-core/` | 复用；不改源码 |
| Onshape live | 1:1 行为 oracle | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源；FreeCAD 不作规范 |
| FreeCAD | 求解诊断/拖动临时约束/自动约束工程参考 | GCS/Sketch/PartDesign 研究基线 | `D:\Github\FreeCAD` | 仅实现参考；不引入 GeoId/同步全量 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 求解输入/结果语义 | shared `SolverNeutralSketchIR`/`SketchSolveResult` | 高 | **复用，不改语义** | 已有严格 parser/四态/DOF/failed/redundant/solvedHash；不造第二套 DTO | MIT/自研 |
| 求解 worker 拓扑 | 私有 `SolverWorkerHost/Main`、pool/队列/重启 | 中-高 | **复用 + 产品化** | 已有 worker + native slvs；补 conformance/诊断/配额/池归属 | 私有/自研 |
| 事务外 solve、base pins | `sketch-solve-port-v1`、draftKey、journalSeq | 高 | **复用** | Owner S-03/D-2026-12-08-02；求解不写库 | 自研 |
| 诊断算法 | planegcs tag/QR/删除-重解/子系统 SQP | 高（参考） | **参考 + 私有实现** | 算法成熟；LGPL 不直接复制；输出须符合 shared result | LGPL（需 Legal） |
| 拖动临时约束 | planegcs/FreeCAD `initMove`/SQP | 高（参考） | **参考 + 新实现** | Onshape 1:1 拖拽行为需 live 证据；X-05 未关闭 | LGPL/需 Legal |
| 自动推断 | FreeCAD auto-constraint/auto-weld | 中（参考） | **新实现** | FreeCAD 推断不等价 Onshape；需 live 触发条件/provenance | 参考/自研 |
| accept-as-driven | 无（FreeCAD 无等价） | 低 | **新实现** | Onshape 特有；需求解器/诊断/UI 协同 | 自研 |
| DOF/约束管理器/诊断 UI | FreeCAD TaskSketcherMessages/Constraints/Elements | 中（交互参考） | **参考 + 新实现** | 交互模式可借；文案/字段/颜色以 Onshape live 为准 | 参考/自研 |
| solver artifact/许可 | libslvs worker；未来绳墨/原生子系统 | 中 | **保留 + artifact ADR** | GPL 仅纯 SaaS；发布/on-prem 红线；Legal 未签 | GPL-3.0-only |
| 性能/配额 | PB-SK-01..05（数值 Pending） | 低 | **待 Owner 批准** | 只有 cancel ≤100ms/零半写已批准为 B0 硬不变量 | 自研 |

**实现约束（沿用 solver port design R1–R8）**：

- 业务层只接触 shared IR/result；内部 envelope 只承载 base pins/mode/deadline/
  correlation/drag session，不引入第二套草图语义。
- 求解在 EditTxn 外；事务内只 reparse/分配真实 ID/写；不得在事务内调用 worker。
- worker 专用进程/owner thread/有界队列/单 in-flight/queued cancel + deadline/
  kill/restart/backoff；不得在 MS 事件循环同步求解。
- 确定性：规范顺序 + 服务端派生 seed + 显式 solver 容差/迭代预算；结果经
  `validateSketchSolveResult`/solvedHash 重算；跨平台只承诺容差内等价。
- failed/over 零写；under 保存 `outputEligible=false`；`ok:true` 只允许 `solved`；
  不得用 legacy/上一帧/部分解冒充 current。
- drag/accept/inference 在 X-05/FeatureOp envelope/配额批准前不产品启用；求解器
  永不自动翻转 driving；推断不在求解时发生。
- libslvs 仅纯 SaaS worker；无 GPL 进客户端/on-prem；artifact/provenance/SBOM
  可查；本 AIRR 不构成 Legal 结论。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 复用 `SolverNeutralSketchIR`/`SketchSolveResult`；如需诊断字段 additive，bump + freeze | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发（若变） |
| web | 诊断面板/拖拽/推断/accept-as-driven UI；v2 门保持 off 默认 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 拖拽/诊断显示；不持有求解事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | P1-A 不迁入；未来原生子系统另立 ADR | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | worker 产品化、conformance、诊断、drag/inference/accept、artifact | 无设计 schema 变更（solver 派生） | native slvs artifact | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared（若变）→ backend → web；solver artifact 与 backend 产物同批；
  未配对不得启用。
- **兼容**：v2 solver 默认 off；legacy 路径保留；旧文档/旧求解结果不迁移；
  solver 结果仍是派生 artifact。
- **发布**：本 AIRR 不发布；GPL artifact/on-prem/客户端需 Legal/Release 门。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 是设计事实；solved/solvedHash/cache/seed 是
  派生；求解不写设计；`SketchOutput` 是可丢弃 cache。
- **事务边界**：事务外 solve（draftKey/占位 ID）；事务内 reparse/分配真实 ID/写；
  base pins 在事务内复查；failed/over 零写；under 保存但 `outputEligible=false`；
  无 partial/stale 消费。
- **确定性/审计**：seed 服务端派生；solverId/version/tolerance/iterationBudget/
  solvedHash 记录；同 artifact+seed+tolerance 可复现；跨平台容差内等价；日志不含
  几何/用户数据。
- **Undo/CommandJournal**：求解不进入用户 undo；设计写仍由 `applySketchEdit` 的
  EditTxn/CommandJournal 负责；journalSeq 只作可选 pin；缺失时显式“无 journal
  fencing”，不得合成。
- **权限/租约**：沿用写租约/ACL/限流；worker 不绕过 MS 写路径；真实用户归因进入
  changeset/OpLog/audit。
- **许可/安全**：libslvs 仅纯 SaaS worker；无 GPL 进客户端/on-prem；artifact/
  provenance/SBOM；非法输入/超限/崩溃 fail-closed；不记录敏感数据。

---

## 6. 性能与渲染

- 已批准硬不变量：queued cancel ≤100 ms 且零半写（B0）；其余 PB-SK-01..05 绝对
  数值/配额/机器/fixture/seed 仍 Pending（AT-12 Not Runnable/No Pass）。
- 大草图：1k 实体/5k 约束、冷开、拖拽帧、完整求解；测量前不宣称性能。
- worker：pool=1 或小池（归属待决）、有界队列、单 in-flight、soft deadline（当前
  仅硬 kill）、重启/backoff；不得阻塞 MS 事件循环。
- 渲染：求解/诊断不进入渲染管线；viewer 只显示投影/预览；无视觉基线变更。

---

## 7. 测试证据

- **单元**：IR/result 严格 parse；四态/DOF/failed/redundant/conflictRank/solvedHash；
  seed/tolerance/iterationBudget；失败零写；under `outputEligible=false`。
- **StandaloneDb/契约**：v2 设计 + worker solve；真实 ID 事务内分配；base pins
  复查；failed/over 零写；under 保存；output gate。
- **真栈 e2e**：v2 read/edit + worker；**带约束的 solved+DOF0**（当前缺口）；stale/
  hash/cross-scope 零写；push+整开重读；冷开（MS 进程重启）；worker kill/restart。
- **Conformance**：21 实体/15 约束/10 尺寸行（9 类 + SK-D10）（或首切片 13/15/9）黄金向量；planegcs
  算法参考对拍；双跑（同 backend 不同入口/版本）；solvedHash 复算。
- **交互**：drag 帧零写/warm start/旧帧丢弃/松开一次提交；inference 触发/关闭/
  provenance；accept-as-driven/驱动切换/过定义修复；Onshape live E3 对照。
- **诊断**：DOF/冲突/冗余/部分/畸形 + messages + UI；与求解结果一致；FreeCAD
  文案/颜色不作验收。
- **失败注入**：worker crash/timeout/cancel/tamper；非法 IR；超限；stale pin；
  journalSeq 缺失；GPL artifact 缺失。
- **known-red/残余**：fitSpline/conic/部分尺寸映射 unsupported；soft deadline 未实现；
  pool ownership 未决；X-05/X-15；发布 GPL stop-ship（若未关闭）。

---

## 8. 回滚与发布

- **回滚方式**：`SKETCH_V2_SOLVER_MODE=off`；legacy 求解路径保留；不删设计数据。
- **数据回滚**：求解是派生；无 schema 迁移；output/cache 可丢弃；设计不受影响。
- **产物/provenance**：solver artifact/backend 产物 commit/digest/SBOM 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：worker 版本升级需 conformance；不匹配 fail-closed；旧结果不消费。
- **发布门**：本 AIRR 不发布；GPL/on-prem/客户端、Legal/SBOM、CCB/配对发布；
  未过不得启用。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A 首批 reviewed=5 / not-collected=140 / accepted=0**（K10/K14/K15 仅 reviewed，缺 error/undo；见 §0 与 §1.3；未 accepted 前不得标 `F`）
- P0 例外：**无新增**；X-05/X-11/X-15/X-08 按既有登记
- ADR：**需要**（实现级/artifact；ADR-MAP-05/15/G2-06 语义已批准）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. **范围扩展**：D-2026-12-08-02 只批核心端口；drag/inference/accept-as-driven/
   诊断/性能是否纳入 P1-A？（本 AIRR 请求纳入，待 Owner）
2. Tolerance policy：IR tolerance 仅 echo；legacy 固定容差；是否冻结默认值或实现
   per-request tolerance？
3. Soft deadline：当前只有硬 kill；是否接受？队列/迭代取消语义。
4. Pool ownership：v2 factory 独立 worker host vs legacy `SolverRuntime` 池共享/
   shutdown 生命周期。
5. G2/G3 能力门：Curvature/Flow 的 solver 支持/spike/失败诊断；未通过保持 gated。
6. Mapping coverage：fitSpline/conic/部分尺寸 unsupported；扩展 backend 还是排除
   首切片？
7. Inference/accept-as-driven 的 Onshape live 证据与 provenance 语义。
8. 许可/artifact：libslvs GPL 纯 SaaS；on-prem/客户端红线；Legal/SBOM/Release 门。
9. 性能数值/配额：PB-SK-01..05 仍 Pending；测量机器/fixture/seed。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用（Owner 2026-12-08 仅为条件批准，
  C1–C6）；drag/inference/accept-as-driven 仍后置于 D-2026-12-08-02。
- 不宣称 solved+DOF0 真栈已达成；当前证据主要是 under-constrained + worker smoke。
- 不宣称性能达标/大草图可扩展；PB-SK 数值未批。
- 不宣称 solver 可替换/绳墨可用/原生子系统已迁移。
- 不宣称 G0/G1/G2/G3/Stage/release；FreeCAD/planegcs 仅实现参考，不是规范。

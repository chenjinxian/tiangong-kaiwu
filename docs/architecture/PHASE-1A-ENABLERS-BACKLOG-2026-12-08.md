# Phase 1-A 前置工作流（S1–S3）与开工 backlog（2026-12-08）

> 状态：**Proposed planning；不是 Gate、不是冻结、不是实现授权、不是排期承诺。**
> 依据：Owner 2026-12-08 选定 `D-P1-01` 选项 A（两环 Phase 1）；所有功能与 UI
> 交互对照 Onshape 1:1；FreeCAD 只作实现参考。
> 矩阵：`docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`；
> 机器可读：`docs/parity/phase1-parity-matrix.json`（145 行）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
> 本文只登记 P1-A 的前置工作流与待办；任何实现仍须 AIRR/ADR、Owner/ARB 与证据门。
> 现有 ADR 只作依据，不构成实现授权。

---

## 0. 目的与硬规则

1. **S1（身份）、S2（执行器）、S3（求解器）是 P1-A 的门禁前置**；其 AIRR/ADR
   通过前，不新开 FeatureType、不铺全量 UI、不宣称 `F`。
2. **每项工作开工前**必须有 AIRR（复用矩阵 + 跨仓影响 + 测试/回滚 + 失败判据）；
   触碰 schema/RPC/native/迁移/undo 语义时必须 ADR。
3. **Onshape 1:1 是验收规范；FreeCAD 是实现参考**。任何“FreeCAD 也这样”的
   默认/UI/错误文本都不能作为实现依据。
4. **无证据不标 `F`**：每个矩阵行需 Onshape live 证据（E3/E4）+ 玄镜
   契约/单测/真栈/失败/冷开证据（E0–E5）；性能敏感行加 E6。
5. **Gate/Stage/release 不变**；本文不是完成/发布证据。

### 0.1 工作流总表

| 流 | 名称 | P1-A 门禁 | 现有决策依据 | 主要新 AIRR/ADR |
|---|---|---|---|---|
| S1 | 身份与引用 | 0 silent retarget；RegionRef/TopologyRef；Naming 生命周期 | ADR-MAP-03；ADR-G2-07；ADR-MAP-15/21/22；W4 findings | AIRR-P1A-IDENTITY-WIRING / REGION-LIFECYCLE / TOPOLOGYREF / NAMING-LIFECYCLE / IDENTITY-MIGRATION |
| S2 | Ports/history 执行器 | 中间编辑/回滚/抑制/多输出/一组一 undo | ADR-MAP-01/08/09；ADR-G2-02/04/05；history-contract/feature-executor | AIRR-P1A-HISTORY-SCHEMA / PORTS-MULTIOUTPUT / HISTORY-EDIT / SUPPRESSION-FAULT / PREVIEW-PLAN / UNDO-GROUP |
| S3 | Solver worker | 代表子集真栈 solved+DOF0；失败零写；1:1 交互；许可隔离 | ADR-MAP-05/10；ADR-G2-06；AG1 solver status；D-2026-12-08-02 | AIRR-P1A-SOLVER-WORKER / CONFORMANCE / SKETCH-INTERACTION / DIAGNOSTICS / SOLVER-LICENSE |
| S4 | 草图域全家族 | 21 实体/15 约束/10 尺寸行（9 类 + SK-D10）/诊断 | ADR-MAP-05/15/21/22；v2 真栈切片 | 后续逐族 AIRR（依赖 S1/S3） |
| S5 | 特征平台 | manifest/paramsVersion/ports/21+ 类型 | ADR-MAP-01/07/08/19/20 | 后续逐族 AIRR（依赖 S1/S2） |
| S6 | 数据最小集 | typed tabs/version refs/config 身份 | ADR-G0-11；AG1 设计 | 后续 AIRR（依赖 S1/S2） |
| S7 | UI 框架 | Onshape live 1:1；诊断/树/对话框 | Onshape live；UI parity 规则 | 后续逐族 AIRR |
| S8 | 证据/规模 | 真栈/live/oracle/200/1000 | STATUS-DEFINITIONS；live replication 规则 | 证据计划（见 `docs/parity/`） |

> **S1/S3 子 AIRR 名称是可选拆分**：`AIRR-P1A-IDENTITY-WIRING` 已覆盖 S1-01..S1-06、
> `AIRR-P1A-SOLVER-WORKER` 已覆盖 S3-01..S3-06；`REGION-LIFECYCLE`/`TOPOLOGYREF`/
> `NAMING-LIFECYCLE`/`IDENTITY-MIGRATION` 与 `SOLVER-CONFORMANCE`/`SOLVER-DIAGNOSTICS`/
> `SKETCH-INTERACTION`/`SOLVER-LICENSE` 不构成独立获批前提。若 Owner/ARB 要求拆分，
> 再补 Draft 子 AIRR。详见 `PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md` §5.1。

---

## 1. S1 身份与引用

### 1.1 目标与不变量

- 草图实体/顶点/约束/尺寸/Region、body/face/edge/vertex、feature/port/output 均有
  持久 ID；删除/重编号/area flip/split/merge/镜像/冷开/undo 后，下游引用解析到
  同一几何或 fail-closed；**0 silent retarget**。
- 服务端唯一分配 ID；客户端不得合成（`identity-allocation-required`）。
- 引用带 revision/scope pin；0/>1 命中 fail-closed；缺失显式 `?`/稳定错误码，
  不按面积/位置/最近点回退。
- Region 身份使用 extractor `regionId` + 签名；kernel FaceId 不得当 region ID；
  merge/join/tombstone/split/merge lineage 必须显式。
- Naming 生命周期：删除退役、split/merge、跨 scope、幂等、审计；已删除记录不得
  永久 `active`。

### 1.2 工作包

| WP | 内容 | 现有依据 | 新 AIRR/ADR | 依赖 | 退出证据 |
|---|---|---|---|---|---|
| S1-01 | Sketch entity/vertex/constraint/dimension 持久 ID 产品接线 | ADR-MAP-03/15/21；v2 `lbid_`；applySketchEdit | AIRR-P1A-IDENTITY-WIRING | S4 v2 契约 | E0–E5；v2 行 legacy 不双写 |
| S1-02 | RegionRef/signature/RegionId + tombstone/split/merge lineage | ADR-G2-07；`SketchOutputRecord 1.0.5`；Naming `sketchRegion` | AIRR-P1A-REGION-LIFECYCLE（可选拆分；父 AIRR 覆盖） | S1-01 | 面积翻转/split/merge/删除/冷开 0 silent retarget |
| S1-03 | TopologyRef body/face/edge/vertex/workspace/validity | ADR-MAP-03；RPC v2 topology e2e | AIRR-P1A-TOPOLOGYREF（可选拆分；父 AIRR 覆盖） | S1-01 | 0/>1 fail-closed；跨 body/workspace；stale pin |
| S1-04 | Naming 生命周期/retire/split/merge/幂等/审计 | NamingService；`lbid_`；删除后仍 active 的缺口 | AIRR-P1A-NAMING-LIFECYCLE（可选拆分；父 AIRR 覆盖） | S1-01..03 | 删除退役；重复分配 0；审计可查 |
| S1-05 | 迁移/dual-read/旧 fixture/回滚 | ADR-MAP-15/21；B0 schema；X-30 recreate-only | AIRR-P1A-IDENTITY-MIGRATION（可选拆分；父 AIRR 覆盖）；必要时 schema ADR | S1-01..04 | 旧 fixture；unknown version 拒绝；回滚 |
| S1-06 | 产品启用/配对发布/UI 只读门 | v2 默认 off；真栈 e2e | AIRR-P1A-IDENTITY-WIRING（同批） | S1-01..05 | 真栈 + 冷开 + push；无 legacy 回退 |

> **首批 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-IDENTITY-WIRING-2026-12-08.md`。S1 的实现授权仍待
> Owner 签字、schema/迁移 ADR 与 Onshape live 1:1 证据；未批准前不得写实现代码。

### 1.3 Onshape 1:1 证据要求

- 删除/重命名/重排/抑制/回滚后，Onshape 如何显示失效引用、如何报错、是否自动重绑；
- 草图实体删除/复制/镜像/pattern 后的引用行为；
- Region 选择/面域变化/孔洞/嵌套的 UI 表现；
- 外部引用失效/版本 pin/Where Used 的提示与行为。
- 所有行为以 Onshape live 为准；FreeCAD 的 ElementMap/救援仅作实现参考。

### 1.4 门禁

- W4 11 类静默改指 + 实体集签名碰撞全部“唯一解析或 fail-closed”；
- `0 silent retarget` 真栈矩阵；Naming 删除退役；旧 fixture；
- TopologyRef/RegionRef 在产品写路径启用（不再是默认 off 的切片）。

---

## 2. S2 Ports / history 执行器

### 2.1 目标与不变量

- 特征树是**持久、类型化、有序**的历史；`rowId`/`featureInstanceId` 是身份，
  `historyPosition` 是执行序，`treeIndex` 是显示序；三者不得混用。
- 每个特征声明 inputs/outputs/ports/structural keys；下游引用 `{featureId, portId,
  revision}`；每端口单生产者；未声明 cache 读 fail-closed。
- 任意 insert/delete/reorder（受依赖守卫）；rollback cursor；Final 预览；
  suppression 级联；fault/pending 状态。
- preview 与 commit 共享同一 validate→plan；preview 零写；commit 失败零变更；
  rebuild 失败持久 fault，不伪造零变更。
- 一个用户动作=一个 undo；操作组/opId/baseRevision/idempotency/receipt 进入 Agent
  路径；push/pull 边界显式。

### 2.2 工作包

| WP | 内容 | 现有依据 | 新 AIRR/ADR | 依赖 | 退出证据 |
|---|---|---|---|---|---|
| S2-01 | History row/tree schema：rowKind/historyPosition/treeIndex/status/inputs/outputs | ADR-MAP-08；history-contract；ADR-G2-05 | AIRR-P1A-HISTORY-SCHEMA；schema ADR（若改 BIS） | S1 | 树 DTO 带 ports/history/diagnostics；旧数据合成 legacy main |
| S2-02 | Ports/多输出/输入绑定/port pin | ADR-MAP-01/08；GSP-P0；ADR-G2-02 | AIRR-P1A-PORTS-MULTIOUTPUT | S2-01 | split 双端口/mirror new-body 下游消费 |
| S2-03 | 任意 insert/delete/reorder/rollback/Final/paused | ADR-MAP-08；feature-executor 参考模型 | AIRR-P1A-HISTORY-EDIT | S2-01/02 | 中间编辑/回滚/重排 e2e；依赖守卫 |
| S2-04 | Suppression 级联/fault/last-healthy 不可消费 | ADR-MAP-08；history-contract 5 态 | AIRR-P1A-SUPPRESSION-FAULT | S2-01 | 级联抑制/恢复；fault 持久；下游重算 |
| S2-05 | Preview/commit 同一 plan/digest；零副作用 | ADR-MAP-08；D20 冷 preview | AIRR-P1A-PREVIEW-PLAN | S2-01/02 | preview 零写；commit 同 digest；失败 receipt |
| S2-06 | 操作组/undo/opId/idempotency/receipt | ADR-MAP-09；C7 操作组；CommandJournal | AIRR-P1A-UNDO-GROUP；undo ADR（若改语义） | S2-01..05 | 一组=一次 undo；重试不重复；push 边界 |
| S2-07 | Pattern/mirror 源边/结构键；隐藏 cache 读清除 | ADR-MAP-08；FeatureDrives 缺口 | AIRR-P1A-HISTORY-EDIT（同批） | S2-02/03 | 源变更 dirty 正确；跨 scope fail-closed |
| S2-08 | 多 body/merge scope/consumed 语义 | ADR-G2-02；ADR-MAP-01 | AIRR-P1A-PORTS-MULTIOUTPUT（同批） | S2-02 | 多目标/多输出真实消费；单生产者 |

> **S2-01 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md`。只覆盖 schema/DTO/
> legacy `main`/read projection；insert/delete/reorder/rollback、multi-output、
> suppression/fault、preview、undo 组仍由 S2-02..S2-06 各自 AIRR 实现。未批准前
> 不得以 schema 就绪宣称历史编辑完成。
> **S2-02 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md`。覆盖 ports/legacy
> `main` + Split 双侧 / Mirror new-body 两个垂直切片；Pattern/Boolean/Composite
> 多输出与 S2-07/08 后续扩展；未批准前不得宣称多输出完成。
> **S2-03 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md`。覆盖任意 insert/
> delete/reorder、rollback cursor、Final、paused、edit-to-creation；suppression/
> fault/preview/undo 组仍由 S2-04..06 实现；未批准前不得宣称历史编辑完成。
> **S2-04 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-SUPPRESSION-FAULT-2026-12-08.md`。覆盖抑制级联/
> fault/pending/last-healthy 不可消费/失败零变更；preview=commit 与 undo 组仍由
> S2-05/06 实现；未批准前不得宣称状态/诊断完成。
> **S2-05 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`。覆盖同一 validate→plan/
> planDigest/preview 零写/commit stale 拒绝/receipt/冷缓存 fail-closed；undo 组仍
> 由 S2-06 实现；未批准前不得宣称预览/提交完成。
> **S2-06 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md`。覆盖一组一 undo/opId/
> idempotency/receipt/push 边界/per-user 所有权/CommandJournal 权威；未批准前不得
> 宣称 undo/操作组完成。

### 2.3 Onshape 1:1 证据要求

- 特征树插入/删除/重排/拖拽的可用性、禁用条件、依赖提示、失败提示；
- 回滚条/Final/编辑回滚到特征状态/暂停重建的行为；
- 抑制/抑制级联/恢复的树状态、显示、下游结果；
- 多输出/多 body/merge scope/keep tools 的 UI 状态与结果；
- 一组操作（如 pattern 多实例）的 undo/redo 粒度；
- 预览颜色/透明/失败恢复/HITL 的 Onshape 行为。

### 2.4 门禁

- 双端口 split + mirror new-body 下游真实消费；每端口单生产者；
- 任意中间 insert/delete/reorder、rollback、suppression 级联 e2e；
- preview 零副作用；commit 失败零变更/持久 fault；一组=一次 undo；
- 无隐藏 cache 读；push/pull 边界无陈旧几何；200/1000 特征基线。

---

## 3. S3 Solver worker（草图求解）

### 3.1 目标与不变量

- shared `SolverNeutralSketchIR` 是唯一语义契约；SLVS/绳墨常量/句柄/工作平面/
  solved 表不得进入 shared。
- 求解在事务外、worker 内；failed/over/crashed/timed-out/cancelled/tampered 零写；
  under 保存但 `outputEligible=false`；无 partial/stale 消费。
- 求解结果带 solverId/version/tolerance/seed/solvedHash；同请求+同版本+同容差
  可复现；冷开可校验/重解。
- 诊断输出 DOF/冲突/冗余/部分冗余/畸形；与 UI 消息一致；不把启发式当最小冲突集。
- 交互 1:1：拖拽帧求解、自动推断、accept-as-driven、DOF 颜色、约束管理器。
- 许可：libslvs 仅纯 SaaS worker；不得进客户端/on-prem；SBOM/legal/provenance；
  绳墨替换需 conformance。

### 3.2 工作包

| WP | 内容 | 现有依据 | 新 AIRR/ADR | 依赖 | 退出证据 |
|---|---|---|---|---|---|
| S3-01 | Worker 产品化：envelope/base pins/事务边界/pool/deadline/cancel | AG1 solver status；ADR-MAP-05；D-2026-12-08-02 | AIRR-P1A-SOLVER-WORKER | S4 v2 契约 | failed/over 零写；under eligible=false；worker 真栈 |
| S3-02 | Conformance：13/21 实体、15 约束、10 尺寸行（9 类 + SK-D10）、黄金向量、双跑 | planegcs 参考；N4；solver port design | AIRR-P1A-SOLVER-CONFORMANCE（可选拆分；父 AIRR 覆盖） | S3-01 | 代表子集双跑；solved+DOF0；solvedHash |
| S3-03 | 诊断：DOF/冲突/冗余/部分/畸形 + messages/UI | planegcs QR/删除-重解；SketchSolveResult | AIRR-P1A-SOLVER-DIAGNOSTICS（可选拆分；父 AIRR 覆盖） | S3-01/S7 | 诊断 e2e；UI 与求解一致 |
| S3-04 | 交互：drag frames/inference/auto constraints/accept-as-driven | Onshape live；planegcs 临时约束/SQP | AIRR-P1A-SKETCH-INTERACTION（可选拆分；父 AIRR 覆盖） | S3-01/02 | Onshape 1:1 证据；拖拽/推断/accept e2e |
| S3-05 | 许可/artifact：GPL plugin、纯 SaaS、SBOM、法务、on-prem 排除 | ADR-G2-06；EXCEPTIONS X-08 | AIRR-P1A-SOLVER-LICENSE（可选拆分；父 AIRR 覆盖）；artifact ADR | S3-01 | Legal/SBOM/artifact provenance；无 GPL 进客户端 |
| S3-06 | 性能/配额：大草图 p50/p95、超时/内存/迭代上限 | 无基线 | AIRR-P1A-SOLVER-WORKER（同批） | S3-01/02 | E6；超限 fail-closed；事件循环不阻塞 |

> **S3 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-SOLVER-WORKER-2026-12-08.md`。D-2026-12-08-02 只批准
> 核心端口；drag/inference/accept-as-driven/诊断/性能的 P1-A 扩展仍待 Owner 批准。
> 未批准前，上述能力保持后置/默认 off；不得宣称草图交互/诊断完成。
> **S4 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-SKETCH-DOMAIN-2026-12-08.md`。覆盖 21 实体/10 编辑/
> 15 约束+推断+交点/10 尺寸行（9 类 + SK-D10）/诊断/外部引用/输出；消费 S1/S3；子 AIRR 逐族实现；
> W0-A 70 行 live 为门；未批准前不得宣称草图全家族完成。
> **S5 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`。覆盖 Feature
> Manifest/paramsVersion/FeatureDefinition/OpDefinition/21 类型/1C 登记/迁移；
> 消费 S1/S2，几何实现归特征族 AIRR；W0-B 特征 live 为门；未批准前不得宣称
> 特征平台/21 类型完成。
> **S6 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-DATA-MINIMUM-2026-12-08.md`。覆盖 typed tabs/
> version refs/config 身份/Reference-WhereUsed 预留/旧数据迁移；完整 Configurations/
> PDM/branch/merge 不在本 AIRR；未批准前不得宣称数据最小集完成。
> **S7 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md`。覆盖命令/表单/选择/
> 预览/HITL/树/草图诊断/错误/i18n/性能框架；每 UI 行 Onshape live 为门；未批准前
> 不得宣称“全部 UI”完成。
> **S8 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md`。覆盖 W0-A/W0-B/
> 真栈/几何 oracles/失败/200-1000/CI/证据治理；不改产品行为；未批准前不得以
> 证据体系本身宣称功能完成。
> **F-2 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md`。Extrude/Revolve/
> Sweep/Loft/Thicken/Enclose 全矩阵；Thicken blocked-license、Enclose 待内核/许可
> ADR；W0-B live 为门；未批准前不得宣称 F-2/基础造体完成。
> **F-3 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md`。Fillet/Face Blend/
> Chamfer/Draft/Body Draft 全矩阵；Face Blend/Body Draft 待内核/许可 ADR；W0-B
> live 为门；未批准前不得宣称 Blend/Draft 完成。
> **F-4 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md`。Rib/Shell/
> Hole 为 P1-A；External Thread（F-4-04）为 **P1-B**，只做规划/ADR。Rib/External
> Thread 待内核/许可 ADR，Hole 钻表/标准孔径/螺纹数据待版本/许可；W0-B live 为门；
> 未批准前不得宣称壁/孔/螺纹完成。
> **F-5 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md`。
> Linear/Circular/Curve Pattern、Mirror、Boolean、Split、Transform 全矩阵；Curve
> Pattern 待内核/许可 ADR，Split 双侧/Mirror new-body 端口消费 S2-02；W0-B live
> 为门；未批准前不得宣称阵列/镜像/布尔/分割/变换完成。
> **F-6 AIRR 草案（Draft/Pending；未批准；P1-B）**：
> `docs/architecture/AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08.md`。Wrap/Emboss/
> Decal 全矩阵；矩阵三行均为 **P1B**；Emboss 仓内 Help 无页面，必须先采 live；
> Decal 非几何且需显示管线 ADR；未批准前不得宣称 F-6 完成。
> **F-7 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md`。Delete Part/Delete
> Face/Move Face/Replace Face/Modify Fillet 全矩阵；Delete Face 当前
> blocked-kernel edge-only，Delete Face/Replace/Modify 待内核/许可 ADR；拓扑引用
> 消费 S1；W0-B live 为门；未批准前不得宣称直接编辑完成。
> **F-8 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08.md`。Plane 8
> 类型/Helix 3 类型/Mate Connector 全矩阵；Plane 仅 offset、Helix/MC 未实现；
> Assembly mate 不在本 AIRR；W0-B live 为门；未批准前不得宣称构造/参考几何完成。
> **F-9 AIRR 草案（Draft/Pending；未批准；混合 phase）**：
> `docs/architecture/AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08.md`。Variable 为
> **P1A**；Derived/Query Variable/Composite/Tag 为 **P1B**；Add Custom Features
> 为 **P2/out-of-scope**（不实现 FeatureScript）；W0-B live 为门；未批准前不得
> 宣称参数化/数据复用完成。
> **F-10 AIRR 草案（Draft/Pending；未批准；P1-B）**：
> `docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md`。Surface 7 +
> Curve 11 全矩阵；矩阵两行均为 **P1B**；曲面/曲线内核/连续性/偏差待 ADR/spike；
> W0-B live 为门；未批准前不得宣称曲面/曲线完成。
> **F-11 AIRR 草案（Draft/Pending；未批准；P1-B）**：
> `docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md`。
> Sheet Metal/Frames/Flex PCB 全矩阵；矩阵三行均为 **P1B**；钣金/框架/Flex PCB
> 内核/许可/标准库待 ADR/spike；W0-B live 为门；未批准前不得宣称完成。
> **F-12 AIRR 草案（Draft/Pending；未批准；P1-B）**：
> `docs/architecture/AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08.md`。MBD/
> Materials/Appearance/Tables 全矩阵；矩阵三行均为 **P1B**；STEP 导出
> blocked-license fail-closed，Custom Tables 为 P2 依赖；W0-B live 为门；
> 未批准前不得宣称 MBD/材料/表格完成。
> **F-13/F-14/F-15 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md`。
> 特征语义横切（创建/结果/端条件、outputs/ports、状态/重建）；消费
> S2-02/03/04/06，不重复实现；W0-B 三行 live 为门；未批准前不得宣称
> 特征语义/ports/状态完成。
> **F-16 AIRR 草案（Draft/Pending；未批准；P1-B）**：
> `docs/architecture/AIRR-P1B-F16-CONFIGURATIONS-2026-12-08.md`。Part Studio/
> Variable Studio 配置全矩阵；Assembly 配置归装配域、FeatureScript 配置归 P2；
> W0-B F-16-01 live 为门；未批准前不得宣称 Configurations 完成。
> **F-17 边界草案（Draft/Pending；out-of-scope）**：
> `docs/architecture/AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08.md`。
> FeatureScript/Custom Features/Custom Tables 为 **P2/out-of-scope**，Phase 1
> 不实现、不占位；重启需独立 ADR/安全/Legal/沙箱评审。
> **S4-ENTITIES 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-ENTITIES-2026-12-08.md`。21 创建工具映射、
> conic/slot/控制点/text glyph 待 ADR；W0-A SK-C01..C21 live 为门；未批准前
> 不得宣称 21 实体/草图实体完成。
> **S4-CONSTRAINTS 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-CONSTRAINTS-2026-12-08.md`。15 手动约束、
> 自动推断、Quadrant/Use/Intersection；Intersection/Quadrant 待 ADR，G2/G3/
> Pierce 求解边界待定；W0-A SK-K01..K18 live 为门；未批准前不得宣称约束完成。
> **S4-DIMENSIONS 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-DIMENSIONS-2026-12-08.md`。10 子族/驱动从动/
> 单位公差负值/表达式/放置；Arc length/Spline point/Sketch-to-plane/Centerline
> 缺失；W0-A SK-D01..D10 live 为门；未批准前不得宣称尺寸完成。
> **S4-EDIT 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-EDIT-2026-12-08.md`。10 编辑工具；阵列/镜像/
> 变换必须改为参数化 relation，禁止独立副本；关系 schema 待 ADR；W0-A
> SK-E01..E10 live 为门；未批准前不得宣称草图编辑完成。
> **S4-DIAGNOSTICS 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-DIAGNOSTICS-2026-12-08.md`。DOF/Constraint
> manager/Profile inspector/冲突冗余/推断 UI/拖拽/accept-as-driven/会话 undo/
> 表达式；G10/G11 归外部/输出/迁移；W0-A SK-G01..G09 live 为门；未批准前不得
> 宣称草图诊断完成。
> **S4-EXTERNAL 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-EXTERNAL-2026-12-08.md`。Use/Intersection/
> Pierce/externalRefs；linked/version 显式后续；Intersection gated、Pierce
> line/arc only、spline/ellipse fail-closed；W0-A 四行 live 为门；未批准前不得
> 宣称外部引用/投影完成。
> **S4-OUTPUT 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-OUTPUT-2026-12-08.md`。SketchOutputRecord
> 1.0.5/RegionId/profile/下游消费门；v2 默认 off、conic/slot/text-glyph/
> 下游 UI 未闭合；live 区域/下游为门；未批准前不得宣称输出/Region 完成。
> **S4-MIGRATION 子 AIRR 草案（Draft/Pending；未批准）**：
> `docs/architecture/AIRR-P1A-S4-MIGRATION-2026-12-08.md`。v1 双读/只读、
> paramsVersion 写者门、legacySolvedSnapshot、映射/未解析、旧 fixture/报告/
> 回滚；分类器/旧 fixture/报告未完成；未批准前不得宣称迁移完成。
> **P1 AIRR 评审包 + 覆盖矩阵（Draft/Pending）**：
> `docs/architecture/AIRR-P1-REVIEW-PACKET-2026-12-08.md` 与
> `docs/parity/AIRR-COVERAGE-2026-12-08.md`。35 份 AIRR 按批次/决策点/
> 证据阻塞整理；145/145 行有 Draft AIRR（覆盖不等于批准/实现/证据）；
> W0 accepted=0；未签字前不进入实现。
> **Batch 0 决策 + W0-A Session 1（已记录；非 AIRR 批准/非证据）**：
> `docs/architecture/AIRR-P1-BATCH0-DECISIONS-2026-12-08.md`（live 可执行、
> F-17 out-of-scope、F-1 由 S7+F13/15 覆盖、Batch 1 优先）与
> `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-WORKSHEET-2026-12-08.md`
> （Conic/Text/Normal/Curvature/Flow 5 行空白采集脚本）；W0/accepted/Gate 不变。
> **Batch 1 草图域评审议程（Draft）**：
> `docs/architecture/AIRR-P1-BATCH1-SKETCH-REVIEW-AGENDA-2026-12-08.md`。
> 11 份 AIRR、D-R1..D-R4/D-R11..R13 裁决点、证据门/退出标准/空白签字；
> 未评审前不进入实现。
> **Batch 1 部分决策（已记录；非批准/非证据）**：
> `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`。D-R1 Conic 新
> kind + Slot relation；D-R2 Text in-scope/底座 glyph-font provider；D-R3
> relation-owned+稳定实例+skip；D-R4 auto-driven+提示/回执；D-R11
> Intersection/Quadrant 均新 kind；D-R12 G1 现在/G2-G3 能力门；D-R13
> legacy snapshot 保留+上限+压缩/GC；D-R5..R7 仍按后续批次。
> **Text 字形/字体 provider ADR（Draft）**：
> `docs/architecture/ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md`。提议
> 单一 server-side glyph provider/OpenType 解析/字体资产/缓存/失败/许可；
> 解析器/字体/用户导入/CJK 待定；未批准不引入依赖、不实现。
> **Sketch edit relation ADR（Draft）**：
> `docs/architecture/ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`。
> relation-owned + 稳定实例 ID + skip 的 schema/生成实体/ID/regeneration/
> Region/undo 草案；旧副本只读不自动转换；未批准不实现。
> **Conic/Slot schema ADR（Draft）**：
> `docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`。Conic 新
> kind/rho 分类/Region；Slot relation/width/cap/多链/branch；v1 slotWidth 只读；
> schema 草案非冻结；未批准不实现。
> **Intersection/Quadrant 约束 ADR（Draft）**：
> `docs/architecture/ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md`。
> 两新 kind/绑定/provenance/catalog 16→18/开放闭合/失败；schema 草案非冻结；
> 未批准不实现。
> **G1/G2/G3 连续性能力门 ADR（Draft）**：
> `docs/architecture/ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`。
> G1 现在；G2/G3 capability/conformance 门；未通过 gated；
> `sketch/continuity-unsupported` fail-closed；未批准不实现。

### 3.3 Onshape 1:1 证据要求

- 草图拖拽时哪些几何移动、哪些约束保持、何时重解/失败；
- 自动推断的触发条件、吸附/对齐提示、关闭推断后的行为；
- 过定义/冲突/redundant 的诊断文案、颜色、定位、修复/删除/转从动行为；
- DOF 颜色（欠/全/过）、约束图标、Constraint manager 的过滤/列/状态；
- accept-as-driven、驱动/从动切换、尺寸负值/单位/表达式行为；
- 大草图/大量约束的性能预期（若可采集）。

### 3.4 门禁

- 代表子集（至少 point/line/circle/arc + 全 15 约束/10 尺寸行（9 类 + SK-D10））真栈 solved+DOF0；
- failed/over 零写；under `outputEligible=false`；冷开可复现；
- drag/inference/accept-as-driven 有 Onshape 1:1 证据；
- 无 GPL 进客户端；perf E6；solver 版本/seed/tolerance 可审计。

---

## 4. P1-A 推荐顺序（不是排期承诺）

| Wave | 工作 | 可并行 | 门 |
|---|---|---|---|
| W0 | Onshape live 1:1 证据基线 + 矩阵 registry + P1A 采样 | 是（证据采集） | 每一 P1A 行有 `onshapeEvidence` 采集计划；无产品代码 |
| W1 | S1-01..03 身份契约/RegionRef/TopologyRef；S3-01 worker；S4.0 草图 v2 全家族契约 | S1/S3/S4 契约可并行 | AIRR/ADR 批准；0 silent retarget 起点 |
| W2 | S2-01/02 history schema/ports；S4.1 草图 21 实体/15 约束/10 尺寸行（9 类 + SK-D10） | S2 与 S4 可并行（S2 不依赖草图实现） | S1 契约稳定；S3 worker 可用 |
| W3 | S2-03/07/08 中间编辑/源边/多输出；S5 manifest/paramsVersion | 是 | S2 schema；S5 manifest |
| W4 | S2-04/05/06 抑制/预览/undo；S6 数据最小集 | 是 | S2-03；S6 ADR |
| W5 | S7 UI 框架/诊断/树/对话框；S8 证据/规模 | 是 | 每行 live 证据；E0–E6 |

> **关键路径**：W0 证据 → S1 身份 → S2-01 schema → S2-02 ports → S2-03 history
> → S4/S5 功能广度 → S7 全量 UI。S3 与 S1 可并行，但 S3-03/04 依赖 S7 的
> 诊断/交互框架。

### 4.1 开工顺序的硬门

1. 没有 Onshape 1:1 证据的行，不开工（证据未采集 → 设计冻结）。
2. 没有 S1 身份契约，不开新 FeatureType / 新区域选择 / 新引用类型。
3. 没有 S2 ports/history schema，不铺“全部特征树 UI”。
4. 没有 S3 worker/conformance，不宣称草图求解/诊断完成。
5. 没有 S5 manifest/paramsVersion，不新增 FeatureType/参数分支。
6. 没有 S6 typed tabs/version refs/config 身份，不做 Configurations/Derived UI。
7. 没有 S7 UI 框架 + Onshape live 证据，不做“全部 UI”宣称。

---

## 5. 与矩阵/证据计划的联动

- 矩阵 JSON：`docs/parity/phase1-parity-matrix.json`（145 行；每行
  `onshapeEvidence`/`acceptanceStatus`/`notes` 可在重建时保留）。
- 证据计划：`docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`。
- 每个 WP 的 AIRR 必须引用它覆盖的矩阵行 ID，并列出：
  - Onshape live 证据指针（或 `blocked-evidence`）；
  - 实现复用矩阵（itwinjs-core/editor/shared/private backend/web）；
  - 跨仓影响与发布顺序；
  - 失败判据/回滚；
  - 测试（E0–E5，必要时 E6）。
- 任何 WP 的“完成”不得只写“代码已合并”；必须更新矩阵行状态/证据。

---

## 6. 不宣称

- 不宣称 S1/S2/S3 已批准/已开工/已完成；本文是 Proposed backlog。
- 不宣称 Phase 1 已完成、Onshape 全量已覆盖、FreeCAD 架构可直接复用。
- 不宣称 G0/G1/G2/G3 通过；当前仍 G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
- 不把现有 ADR 的 Owner 批准当作本次实现的自动授权；每个 WP 仍需 AIRR/ADR 与
  对应证据门。

# Phase 1 全量执行总计划（2026-12-08）

> **状态：Proposed planning only。**
> 本文是**规划**，**不是 AIRR/ADR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 进展**。
> 机器可读 backlog：`docs/parity/phase1-execution-backlog.json`；
> 生成物清单：`docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`。
> 生成/校验：
> `node scripts/parity/build-phase1-execution-backlog.mjs`、
> `node scripts/parity/verify-phase1-execution-backlog.mjs`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
> 公共仓边界：不出现原始 Onshape 截图/DOM/账号/私有路径/密钥/native 证据。

---

## 1. 文档定位与权威

| 层 | 文件 | 作用 |
|---|---|---|
| 规范源 | Onshape live 1:1 | 唯一验收规范；Help 只作补充 |
| 实现参考 | FreeCAD | 只回答“怎么实现”，不回答“做什么”；冲突以 Onshape 为准 |
| 矩阵 | `docs/parity/phase1-parity-matrix.json`（145 行） | 行级能力/证据/验收状态 |
| 覆盖 | `docs/parity/airr-coverage.json` | 每行由哪些 Draft AIRR 覆盖（覆盖≠批准） |
| 静态任务 | `scripts/parity/lib/phase1-execution-tasks.mjs` | 35 AIRR、5 ADR、S1–S8、F-2..F-17、内核/许可、测试、发布、carry-over |
| 机器 backlog | `docs/parity/phase1-execution-backlog.json` | 437 个任务；每任务含 id/kind/title/source/phase/wave/status/blockedBy/gate/ownerType/notes |
| 本计划 | 本文件 | 叙述式范围、波次、关键路径、门禁、DoD、风险与批次 |

本文不替代 `docs/DEVELOPMENT-RULES.md`、AIRR 模板、ADR、接口冻结矩阵与例外登记。
任何实现仍须 AIRR/ADR、Owner/ARB 与证据门。

---

## 2. 范围与两环

Owner 2026-12-08 决定采用两环 Phase 1（`D-P1-01` 选项 A）：

- **P1-A（核心）**：草图 21 创建实体 / 10 编辑 / 15+3 约束 / 10 尺寸行（9 类 + SK-D10） / 11 诊断，P1-A 特征族、
  特征树/历史、UI 框架、数据最小集与证据/规模。
- **P1-B（1C/配置）**：曲面/曲线、钣金/框架/Flex PCB、MBD/材料/表格、Configurations、
  Wrap/Emboss/Decal、External Thread、Derived/Query Variable/Composite/Tag 等。
- **P2/out-of-scope**：FeatureScript/Custom Features/Custom Tables（Batch 0 `D-R9` 确认），
  Phase 1 不实现、不占位；未知自定义特征/表 fail-closed。

矩阵 145 行的结构分布：

| 家族 | 行数 |
|---|---:|
| 草图创建实体 | 21 |
| 草图编辑 | 10 |
| 草图约束（含推断/交点/象限） | 18 |
| 草图尺寸 | 10 |
| 草图诊断/生命周期 | 11 |
| 特征族 F-1..F-17 | 53 |
| 特征树/历史 FT | 12 |
| UI 框架 | 10 |
| **合计** | **145** |

> 计数口径说明：矩阵顶层 `counts.byPhase` 为 124/20/2（把 FT-09 计入 P1A）；
> 行级 `phase` 字段存在一个组合值 `P1A/P1B`（FT-09），因此按行字段直接计数为
> P1A 123 / P1B 19 / P2 2 / P1A/P1B 1。backlog 按行字段计数，两种口径都保留来源，
> 不互相覆盖。

---

## 3. 目标（目标，不是当前状态）

1. **规范 1:1**：所有草图/约束/尺寸/特征/UI 交互以 Onshape live 为验收规范；
   FreeCAD/内部惯例不得补洞。
2. **行级闭环**：145 行每行有 Draft AIRR 覆盖，并在实现前有 accepted Onshape 证据；
   每行最终有玄镜 E0–E5（必要时 E6）与真栈/冷开/失败证据。
3. **身份与引用**：草图实体/顶点/约束/尺寸/Region、body/face/edge/vertex、
   feature/port/output 均有持久 ID；删除/重排/抑制/回滚/split/merge/冷开/undo 后
   **0 silent retarget** 或显式 fail-closed。
4. **单一历史与端口**：持久、类型化、有序历史；`rowId`/`featureInstanceId` 是身份，
   `historyPosition` 是执行序，`treeIndex` 是显示序；每端口单生产者；preview 与
   commit 同一 validate→plan；一组操作=一次 undo。
5. **求解器中立**：shared `SolverNeutralSketchIR` 唯一语义；worker 事务外求解；
   failed/over/crashed/timed-out 零写；under `outputEligible=false`；G2/G3 按能力门。
6. **UI 1:1**：命令/对话框/默认值/禁用态/选择/预览/HITL/错误/树/诊断/快捷方式以
   Onshape live 逐行证据为准；gated 入口诚实禁用。
7. **证据与规模**：W0-A/W0-B/W0-C 全覆盖；真栈、几何 oracle、失败/undo/冷开；
   200/1000 特征基线；证据治理与 CI 可复现。
8. **不越权**：AIRR 批准≠实现授权；证据 accepted≠能力 full；Phase 1 完成≠
   Gate/Stage/release 通过。

---

## 4. 当前状态（2026-12-08，生成时点）

### 4.1 规划与证据

- **35 份 AIRR 全部 Draft / Pending Owner**；未签字。Batch 0/1 决策记录只是范围/方向，
  **不是 AIRR 批准**。
- **5 份 ADR 全部 DRAFT**：TEXT-GLYPH-PROVIDER、SKETCH-EDIT-RELATIONS、
  CONIC-SLOT-SCHEMA、INTERSECTION-QUADRANT-CONSTRAINTS、CONTINUITY-CAPABILITY-GATE。
- **矩阵 145 行**：`onshapeEvidence.status` 为 `reviewed=5`
  （SK-C13/SK-C20/SK-K10/SK-K14/SK-K15，Owner 确认、无第二人复核）、
  `not-collected=140`、`accepted=0`；`acceptanceStatus` 全部 `not-started`。
- **能力账本**：`full=0`；本文不改变任何能力状态。

**2026-12-08 首批 shared 代码（默认 off；不是端到端/full）**：
`C13-S1` 与 `K10-S1` 已在 `luban-cad/packages/shared` 落地——14 entity kinds
（含 `conic`）、conic rational quadratic sampler/rho 校验、v2 可写白名单、
v1 拒收；Normal line+fitSpline 目标策略（v2 only）。shared 53 files / 1843
tests PASS；freeze/bundle 已按脚本更新（含既有漂移）。私有 backend/web v2
显示/求解仍未实现；`SK-K10` 路线已定为 **v2 目标路线**。

### 4.2 Backlog 计数

| 分组 | 数量 |
|---|---:|
| 总任务 | 437 |
| AIRR | 35 |
| ADR | 5 |
| enabler（S1–S8 + F-2..F-17） | 59 |
| matrix-row | 145 |
| evidence-row | 145 |
| kernel-license | 17 |
| test | 10 |
| release | 7 |
| carry-over | 14 |

状态分布：`not-started 140`、`in-progress 6`、`draft 5`、`pending-owner 41`、
`blocked 194`、`blocked-evidence 4`、`blocked-license 11`、`blocked-kernel 26`、
`decided 2`、`accepted-residual 1`、`closed 2`、`out-of-scope 5`。

### 4.3 Gate 与不宣称

- G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
- 不宣称 S1/S2/S3 已批准/已开工/已完成。
- 不宣称任何矩阵行已实现/已 full；reviewed 不等于 accepted。
- 本文没有修改 `luban-cad/`、`itwinjs-core/` 或任何产品代码。

---

## 5. 工作流 S1–S8

| 流 | 名称 | 目标 | 门禁/退出证据 | 主要风险 |
|---|---|---|---|---|
| S1 | 身份与引用 | 持久 ID、RegionRef/TopologyRef、Naming 生命周期、迁移/dual-read | 0 silent retarget 真栈矩阵；删除退役；旧 fixture；TopologyRef/RegionRef 产品写路径 | naming 删除后仍 active；Area 排序回退；缺少子 AIRR |
| S2 | Ports/history 执行器 | 持久有序历史、ports/单生产者、insert/delete/reorder/rollback、抑制/fault、preview、undo 组 | split 双端口/mirror new-body 下游消费；preview 零写；commit 失败零变更；一组=一次 undo | schema/迁移；依赖守卫；undo 粒度；隐藏 cache 读 |
| S3 | Solver worker | solver-neutral IR、worker 事务边界、conformance、诊断、交互、许可、性能 | 代表子集 solved+DOF0；failed/over 零写；under eligible=false；G2/G3 能力门；无 GPL 进客户端 | G2/G3 能力；drag/inference；libslvs 许可；性能数值缺失 |
| S4 | 草图域全家族 | 21 实体、10 编辑、15+3 约束、10 尺寸行（9 类 + SK-D10）、诊断、外部引用、输出/Region、迁移 | 70 行 W0-A accepted；S1/S3 契约；每子域 AIRR 批准；真栈/冷开/失败 | Conic/Slot/Text schema；relation 实例；auto-driven；legacy snapshot |
| S5 | 特征平台 | Feature Manifest、paramsVersion、FeatureDefinition/OpDefinition、21+ 类型、1C 登记、迁移 | manifest/paramsVersion 单一清单；21 类型；1C 登记；旧 fixture/回滚 | manifest/schema/CCB；类型爆炸；迁移 |
| S6 | 数据最小集 | typed tabs、Version/NamedVersion/Reference、config 身份、Where Used 预留 | typed workspace；version refs；config 身份；旧数据迁移 | schema/ADR；跨文档 refs；PDM 边界 |
| S7 | UI 框架 | 命令/表单/选择/预览/HITL/错误/树/诊断/i18n/视觉基线 | 每 UI 行 Onshape live；真栈；HITL/失败恢复；视觉回归 | 全量 UI 范围大；默认值/禁用态；i18n；视觉基线 |
| S8 | 证据/规模 | W0-A/B/C、真栈、几何 oracle、失败/冷开、200/1000、CI/治理 | 145 行证据状态可追踪；accepted 才可 F；性能基线；verify-stack | 证据访问；第二人复核；性能数值；托管 CI |

### 5.1 S1/S3 子 AIRR 名称与父 AIRR 覆盖

`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md` 在 S1/S3 表中使用了以下“新 AIRR”名称，
`docs/architecture/` 没有对应独立 Draft 文件：

- S1：`AIRR-P1A-REGION-LIFECYCLE`、`AIRR-P1A-TOPOLOGYREF`、
  `AIRR-P1A-NAMING-LIFECYCLE`、`AIRR-P1A-IDENTITY-MIGRATION`。
- S3：`AIRR-P1A-SOLVER-CONFORMANCE`、`AIRR-P1A-SOLVER-DIAGNOSTICS`、
  `AIRR-P1A-SKETCH-INTERACTION`、`AIRR-P1A-SOLVER-LICENSE`。

这些名称是**可选拆分名**，不是独立获批前提。父级 AIRR 已明确覆盖全部工作包：

- `AIRR-P1A-IDENTITY-WIRING`：S1-01..S1-06（I1–I9；含 Region/Topology/Naming/
  迁移/产品启用）；
- `AIRR-P1A-SOLVER-WORKER`：S3-01..S3-06（V1–V10；含 conformance/诊断/交互/
  许可/性能）。

因此 S1-02..06 / S3-02..05 的阻塞是**父 AIRR 未批准 + W0 证据 accepted=0**，
不是“缺子 AIRR”。若 Owner/ARB 在 Batch 1 评审要求拆分，再补 Draft 子 AIRR；
未批准父 AIRR 前仍不得开工。这是规划澄清，不是批准，也不是实现授权。

---

## 6. 波次 W0–W7

| 波次 | 内容 | 入口条件 | 出口证据 | 可并行 |
|---|---|---|---|---|
| **W0** | Onshape live 1:1 证据基线：W0-A 草图 70、W0-B P1A 特征 34、W0-C 树/UI 22 | 无（D-R8 已确认 live 可执行） | 每行有采集计划/脱敏指针；不写产品代码 | 是（证据采集） |
| **W1** | S1 身份契约、S3 worker/core、S4 父 AIRR + 8 子 AIRR 评审；5 ADR 评审 | W0 采集计划；Batch 1 评审 | AIRR/ADR 签字；0 silent retarget 起点；worker 真栈起点 | S1/S3/S4 契约可并行 |
| **W2** | S2-01 history schema、S2-02 ports；S4.1 草图 21 实体；S4.3 约束/S4.4 尺寸契约 | W1 AIRR/ADR 批准；accepted 证据 | 树 DTO 带 ports；split/mirror 端口切片；实体/约束/尺寸契约 | S2 与 S4 可并行 |
| **W3** | S2-03 历史编辑、S2-07 源边、S2-08 多 body；S5 manifest/paramsVersion；S4.2 编辑/S4.4 尺寸实现 | S2-01/02；S5 manifest；S4 实体 | 中间编辑/回滚/重排 e2e；manifest 单一清单；relation-owned 编辑 | 是 |
| **W4** | S2-04 抑制/fault、S2-05 preview、S2-06 undo 组；S6 数据最小集；S4.5 诊断、S4.6 外部、S4.7 输出、S4.8 迁移 | S2-03；S6 ADR；S4 实体/约束/尺寸 | 抑制级联/fault；preview 零写；一组一 undo；typed tabs；Region/输出/迁移 | 是 |
| **W5** | S7 UI 框架；P1A 特征族 F-2/F-3/F-4/F-5/F-7/F-8/F-9-02；F-1 入口框架 | 每行 accepted 证据；S2/S5 稳定 | UI 框架 + 特征垂直切片；gated 诚实禁用 | 是（按特征族） |
| **W6** | F-13/F-14/F-15 特征语义、FT 树/历史、全量 UI；S8 真栈/oracle/失败/冷开/200-1000/CI | W5 特征切片；S7 框架；E0–E5 | 特征语义/ports/状态；全量 UI 行；规模证据；CI 门 | 是 |
| **W7** | P1B F-6/F-10/F-11/F-12/F-16/F-4-04/F-9-01/03/04/05；发布就绪、carry-over 收口、145 行结项审计 | W6；P1B AIRR/ADR 批准；内核/许可裁决 | P1B 规划/实现边界；freeze/bundle；verify-stack；无 release 声明 | 是（P1B 不阻塞 P1A 收口） |

### 6.1 关键路径

**W0 证据 → S1 身份 → S2-01 schema → S2-02 ports → S2-03 history → S4/S5 功能广度
→ S7 全量 UI → W7 结项审计。**

- S3 与 S1 可并行，但 **S3-03/04（诊断/交互）依赖 S7 的 UI 框架**。
- S4 子域依赖 S1/S3；S4-EDIT 额外依赖 relation ADR。
- F-2..F-9 P1A 特征依赖 S5 manifest 与 S2 ports/history；不能先铺特征 UI。
- P1B 不阻塞 P1A；未实现能力保持 gated/blocked，不占位、不假成功。

### 6.2 开工硬门（来自 ENABLERS-BACKLOG）

1. 没有 Onshape 1:1 证据的行，不开工（证据未采集 → 设计冻结）。
2. 没有 S1 身份契约，不开新 FeatureType / 新区域选择 / 新引用类型。
3. 没有 S2 ports/history schema，不铺“全部特征树 UI”。
4. 没有 S3 worker/conformance，不宣称草图求解/诊断完成。
5. 没有 S5 manifest/paramsVersion，不新增 FeatureType/参数分支。
6. 没有 S6 typed tabs/version refs/config 身份，不做 Configurations/Derived UI。
7. 没有 S7 UI 框架 + Onshape live 证据，不做“全部 UI”宣称。

---

## 7. 门禁与批准语义

| 概念 | 含义 | 不含义 |
|---|---|---|
| AIRR 批准 | 实现就绪性批准 | 不是实现授权；不是 W0 accepted；不是能力 full；不是 Gate/Stage/release |
| ADR 批准 | 架构/接口决策冻结 | 不是功能完成；不是证据 |
| W0 accepted | Onshape 证据可作验收 oracle（第二人复核） | 不是玄镜实现；不是 F |
| 玄镜 E0–E5 | 契约/单测/StandaloneDb/真栈/UI 行为/几何/失败/undo/冷开 | 不是 Onshape 规范本身 |
| F（full） | 证据 + 实现 + 真栈 + 冷开 + 失败全部通过 | 不是 Gate/Stage/release |
| Gate 变更 | 独立评审与 Owner 决策 | 不是任何 AIRR/ADR 的自动结果 |

**当前状态**：35 AIRR 未批准；5 ADR 未批准；accepted=0；G0 NO-GO、G1 0/15、
G2 未冻结、G3 未开始、Stage 1 未启动、无 release。任何“已完成/已批准/已发布”
表述都与当前状态冲突。

### 7.1 每项工作的最低批准条件

1. 该工作包的 AIRR **已签字批准**（不是 Batch 决策记录）。
2. 触碰 schema/RPC/native/迁移/undo 语义时，对应 ADR **已签字批准**。
3. 该矩阵行的 Onshape live 证据 **accepted**（第二人复核），或显式
   `blocked-evidence` 并停止实现。
4. 内核/许可项有独立 Legal/ADR 裁决；未裁决保持 `blocked-license`/`blocked-kernel`。
5. 有回滚计划、旧 fixture、真栈/失败/冷开测试；不满足不得宣称完成。
6. 配对发布：shared → backend → web 同批；freeze/bundle 同 PR。

---

## 8. 证据模型

### 8.1 类型

| 码 | 类型 | 用途 |
|---|---|---|
| `OS-UI` | Onshape UI 结构 | 入口/对话框/树/工具条/字段顺序 |
| `OS-DEF` | 默认/状态 | 默认值/单位/禁用/隐藏/只读/条件显示 |
| `OS-BEH` | 交互行为 | 选择顺序/拖拽/预览/吸附/推断/树操作 |
| `OS-ERR` | 失败/恢复 | 非法输入/冲突/失败提示/undo/HITL |
| `OS-GEO` | 几何 oracle | 体积/质心/bbox/实体数/面边数/DOF/导出 |
| `OS-PERF` | 性能 | 大草图/多特征时延（可采集时） |
| `XJ-E0..E5` | 玄镜证据 | 契约/单测/StandaloneDb/真栈/UI/几何/失败/undo/冷开 |
| `XJ-E6` | 性能/规模 | 200/1000、p50/p95 |

### 8.2 生命周期

`not-collected → captured → reviewed → accepted`；无法采集登记
`blocked-evidence`（原因/重试/替代）；版本/行为变化登记 `superseded` 并重采。
只有 **accepted** 可支撑 `F`；`reviewed` 只能用于设计与实现参考。

### 8.3 公私边界

- 原始 DOM/截图/trace/DXF/STEP/逐 body oracle 留私有仓。
- 公共仓只放脱敏指针 `OS-LIVE-<rowId>-<NN>`、状态、类型与摘要。
- 禁止账号、私有路径、密钥、native 构建证据、客户数据进入公共仓。
- FreeCAD/Help 不得替代 live；冲突以 live 为准并记录裁决。

### 8.4 当前证据状态

- 145 行：reviewed=5（SK-C13/C20/K10/K14/K15）、not-collected=140、accepted=0。
- 5 个 reviewed 行仍缺：K10/K14/K15 的合法/非法选择、冲突、undo；
  C13 高值/非法/退化；C20 精确字体列表/真实表达式求值/失败。
- 补齐后仍需第二人复核；未 accepted 不得标 `F`。

---

## 9. 子代理执行模式

本 backlog 设计为可由多个子代理并行执行，但必须遵守以下规则：

### 9.1 任务选择

1. 从 `phase1-execution-backlog.json` 选择**未阻塞且所属波次满足入口条件**的任务；
   `blockedBy` 非空时不得开工。
2. **W0 evidence-row** 可按 D-R8 执行采集；只允许更新矩阵 JSON 的
   `onshapeEvidence`/`acceptanceStatus` 脱敏字段，原始证据留私有通道。
3. **AIRR/ADR 任务**只能由 Owner/ARB 评审；子代理不得填写批准、不得改状态为
   approved/done。
4. **enabler/matrix-row/test/release** 任务必须有已批准 AIRR/ADR + accepted 证据；
   未满足时只能做设计/契约草稿，不得写产品代码。
5. **kernel-license** 任务由 Legal/内核/架构负责人裁决；子代理不得以占位/假成功绕过。

### 9.2 文件与并行

- 一个子代理只编辑自己负责的文件集；不得编辑其他代理负责的文件。
- 不修改 `luban-cad/`、`itwinjs-core/` 产品代码，除非任务已满足 §7.1 且 Owner
  明确授权。
- 并行采集时每行证据 ID 唯一；公共矩阵更新按行 ID 合并，避免互相覆盖。
- 任何破坏性操作（删除数据、重建旧库、清 demo）必须 HITL。

### 9.3 输出格式

每个子代理完成时报告：任务 ID、改动文件、计数（如 145/145、35、5）、
校验命令输出、未解决阻塞与**不宣称**。不得只写“代码已合并”。

---

## 10. Definition of Done

### 10.1 单任务 DoD

- AIRR/ADR 状态真实（Draft/Pending 或已签字记录），不伪造。
- 对应矩阵行证据 accepted（或显式 blocked-evidence 并停止）。
- 单元/契约/StandaloneDb/真栈/失败/undo/冷开测试齐备；触碰 iModel/RPC/native/
  schema/事务的改动不得用 jsdom-only 宣称完成。
- 文档：接口冻结矩阵、例外登记、能力状态、文档索引、修改台账同 PR 更新。
- 回滚计划与旧 fixture 可执行。
- 不改变 Gate/Stage/release，除非独立评审。

### 10.2 行级 DoD（矩阵行）

1. `onshapeEvidence.status=accepted` 且有脱敏指针/类型。
2. `acceptanceStatus=passed`。
3. 玄镜 E0–E5（E4 几何、E3 UI/行为、E5 失败/undo/冷开）；性能敏感行 E6。
4. 真栈 e2e + 失败 + 冷开 + undo/redo。
5. 能力账本状态与证据一致；不得以 Draft AIRR 覆盖或 reviewed 证据冒充。

### 10.3 Phase 1 DoD（目标，当前远未达到）

- 35 AIRR 全部完成评审并签字（批准/条件批准/拒绝均有记录）。
- 5 ADR（及后续新增 ADR）完成评审；schema/RPC/迁移/undo 语义冻结。
- 145 行 P1A/P1B 全部 accepted + 实现 + 真栈/冷开/失败；P2 两行 out-of-scope
  有明确记录。
- S1 0 silent retarget；S2 ports/history/undo 组；S3 solver conformance；
  S5 manifest；S6 typed tabs；S7 UI 1:1；S8 规模/CI 全部满足。
- 内核/许可项有 Legal/ADR 结论；无 GPL 进客户端；blocked 能力 fail-closed。
- verify-stack 全绿；配对发布；release manifest/SBOM/provenance 可查。
- **Gate/Stage/release 的变化仍需独立评审，不由 Phase 1 DoD 自动推导。**

---

## 11. 风险登记

| ID | 风险 | 影响 | 缓解 | Owner | 触发信号 |
|---|---|---|---|---|---|
| R1 | Onshape live 证据吞吐不足/访问受限 | 全家族实现门无法通过 | 私有通道 + W0 分批；blocked-evidence 显式登记；不补洞 | evidence/Owner | accepted 长期为 0 |
| R2 | 35 AIRR 评审瓶颈 | S1–S8 无法开工 | Batch 0–5 分批；每批只审依赖闭包；签字记录 | Owner/ARB | Batch 1 无结论 |
| R3 | 内核/许可阻塞（Thicken/Enclose/Face Blend/Body Draft/Rib/Thread/Delete Face/Replace/Modify/Curve Pattern/曲面/钣金/STEP/字体/标准表） | 对应 F 行无法 F | 独立 Legal/ADR；保持 blocked-license/kernel；fail-closed | Legal/kernel | 以 FreeCAD 或占位绕过 |
| R4 | S1 身份 silent retarget / naming 删除后仍 active | 下游引用错误，破坏信任 | 0 silent retarget 真栈矩阵；删除退役；旧 fixture；TopologyRef/RegionRef 产品写路径 | platform | Area/位置回退、silent 重绑 |
| R5 | S2 ports/history/undo 语义不清 | 中间编辑/多输出/undo 不可靠 | schema ADR；每端口单生产者；preview=commit；一组一 undo；X-05 收口 | platform | 隐藏 cache 读、半成功 |
| R6 | S3 G2/G3/drag/inference/性能 | 草图交互/诊断不达标 | G1 先交付；G2/G3 能力门；conformance/黄金向量；性能 E6 | solver | 假约束/假连续、超时 |
| R7 | S7 全量 UI 范围/1:1 细节 | “全部 UI”不可宣称 | 每行 live 证据；视觉基线；gated 诚实禁用；分批 UI | ui | 以内部惯例/FreeCAD UI 替代 |
| R8 | 跨仓 release/freeze/bundle 不一致 | 发布不可复现/契约漂移 | shared→backend→web 同批；freeze/bundle 同 PR；verify-stack | release | 单端发布、freeze drift |
| R9 | Gate/release 过度宣称 | 违反 P0/开发规则 | 本文/backlog 明确不宣称；负责人签字；审计 | Owner | “已批准/已 full/已发布” |
| R10 | P1B 排期挤压 P1A | 核心环延误 | P1B 不阻塞 P1A；未实现保持 gated；D-R7 裁决 | Owner | P1B UI 先于 P1A 证据 |
| R11 | S1/S3 子 AIRR 名称未单列 | 误以为 S1-02..06 / S3-02..05 无授权 | 父 AIRR 明确覆盖全部 WP；如 ARB 要求拆分再补 Draft；未批准不开工 | Owner/ARB | 直接以 enabler 表或父 AIRR 当实现授权 |
| R12 | 托管 CI/native 门缺失（X-09） | 发布依赖人工 | 建 Windows runner/native ctest/feature job；nightly；X-09 退出计划 | platform/CI | 仅本地证据 |
| R13 | X-07 native 握手残余 | native/BRep 写路径风险 | 真栈 e2e、发布 manifest、托管 CI、进程边界；未关闭不宣称运行时冻结 | native/架构 | 发布产物未记录 addon |

---

## 12. 前 10 个执行批次

> 以下批次是**建议顺序**，不是排期承诺；每批入口条件不满足则停止。
> 任何批次都不得把规划/证据采集写成实现完成或 AIRR 批准。

| 批次 | 内容 | 入口 | 出口 | 禁止 |
|---|---|---|---|---|
| **B1** | W0-A Session 2：补齐 5 个 reviewed 行的已知缺口（K10/K14/K15 的 error/undo；C13 高值/非法/退化；C20 字体列表/表达式/失败） | D-R8 live 通道；W0-A Session 1 结果 | 私有证据补齐；第二人复核；仍不自动 accepted | 以 reviewed 当 accepted；用 FreeCAD 补 |
| **B2** | W0-A 其余草图行（64 行 not-collected；另新增 SK-K18 1 行待并入 S5/S6 或新会话）：优先 FreeCAD 无等价的椭圆/椭圆弧/控制点/自动推断/弧长/样条间距/草图到平面/中心线/约束管理器/Profile/拖拽/accept-as-driven/v2 持久化 | B1 进行中可并行 | 每行 OS-UI/OS-DEF/OS-BEH/OS-GEO（按需 OS-ERR） | 跳过失败/边界；只采默认路径 |
| **B3** | W0-B P1A 特征行（34 行）：主路径 + 失败/边界 + 树/body/持久化 | B2 可并行 | 每行脱敏指针/状态 | 只采一个默认分支；用 Help 补 live |
| **B4** | W0-C 树/UI 行（22 行）：树 insert/delete/reorder/rollback/suppress/Final/undo、Ribbon/对话框/诊断三面板/选择/HITL | B2/B3 可并行 | 每行 OS-UI/OS-BEH/OS-ERR | 以内部设计替代 Onshape |
| **B5** | Batch 1 AIRR 评审（11 份：S1、S3、S4 父 + 8 子）+ D-R1..D-R4/D-R11..D-R13 裁决 | B1 首批证据；评审包/议程 | 逐份批准/条件/拒绝签字 | 以 Batch 0/1 决策记录当批准 |
| **B6** | W1 契约：S1-01..03 身份/Region/Topology；S3-01/02 worker/conformance；S4.0 父契约 | B5 批准；W0 accepted 起点 | 0 silent retarget 起点；worker 真栈；契约/ADR | 未批准写产品代码 |
| **B7** | S2-01 history schema + S2-02 ports；S4.1 实体契约；ADR conic/slot/text/relations | B6；S2 AIRR 批准 | 树 DTO + split/mirror 端口切片；实体契约 | 先铺全量树 UI |
| **B8** | S4.1 草图 21 实体 + S4.3 约束 + S4.4 尺寸；S3-03/04 诊断/交互 | B7；W0-A accepted；S3 能力 | 草图族垂直切片；真栈/失败/冷开 | 以“能画”当 full；跳过 G2/G3 门 |
| **B9** | S5 manifest/paramsVersion + F-2/F-3 特征垂直切片；S2-03 历史编辑 | B7；S5 AIRR；W0-B accepted | manifest 单一清单；Extrude/Revolve/Fillet/Chamfer 真栈；中间编辑 | 新 FeatureType 无 manifest |
| **B10** | S7 UI 框架 + F-13/14/15 语义 + S8 证据/规模 + P1B 规划就绪 | B8/B9；S7 AIRR；每行 live | UI 框架；特征语义/ports/状态；200/1000 基线；P1B 边界 | 宣称“全部 UI/Phase 1 完成” |

---

## 13. 与机器可读 backlog 的联动

1. **单一事实源**：任务状态以 `docs/parity/phase1-execution-backlog.json` 为准；
   `PHASE-1-EXECUTION-BACKLOG-2026-12-08.md` 是生成物，禁止手改。
2. **变更流程**：
   - 矩阵行证据/验收：改 `phase1-parity-matrix.json`（只改脱敏字段）。
   - AIRR 覆盖：改 `airr-coverage.json`（仅当 AIRR 实际覆盖变化）。
   - 静态任务：改 `scripts/parity/lib/phase1-execution-tasks.mjs`。
   - 重新运行生成器与校验器。
3. **AIRR/ADR 状态**：只有签字记录后才可从 `pending-owner`/`draft` 变更；
   变更需同时更新 backlog 状态枚举/校验器与评审记录。当前 35/5 全部未批准。
4. **计数门**：校验器必须保持 `airr=35`、`adr=5`、`matrix-row=145/145`、
   `evidence-row=145/145`；任何缺失即失败。
5. **不伪造**：校验器拒绝 `approved` 状态；AIRR/ADR 拒绝 `done`；
   AIRR 必须保持 `pending-owner` + “Draft / Pending”说明，ADR 必须保持
   `draft` + “DRAFT”。其他任务未来可进入 `done`，但当前没有任何 done。

```bash
node scripts/parity/build-phase1-execution-backlog.mjs
node scripts/parity/verify-phase1-execution-backlog.mjs
```

当前校验输出：`437 tasks; airr=35, adr=5, matrix-row=145/145, evidence-row=145/145`。

---

## 14. 当前状态与不宣称

- 本文与 backlog 是**规划**，不是 AIRR/ADR 批准、不是实现授权、不是 W0 证据、
  不是 Gate/Stage/release 进展。
- **Owner 2026-12-08 v2-only 指令**：Phase 1 新功能只按 v2 目标架构；不新增
  v1 DTO/legacy 捷径/独立副本；旧方案清理先审计/HITL，不删仍被产品依赖的 v1、
  ADR/AIRR/证据；默认 off/CCB 不变。见 `OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`。
- 35 份 AIRR 中 11 份 Batch 1 条件批准、24 份 Draft/Pending；5 份 ADR 中
  Conic/Slot 与 Continuity Gate 条件批准、3 份 Draft；accepted=0。
- 145 行仅 5 行 reviewed（Owner 确认、无第二人复核），140 行 not-collected。
- S1/S3 由父 AIRR 覆盖（子 AIRR 名称为可选拆分）；在父 AIRR 批准与 W0 证据就绪前，
  相关 S1/S3 工作包不得开工。
- 内核/许可阻塞（Thicken/Enclose/Face Blend/Body Draft/Rib/External Thread/
  Delete Face/Replace/Modify/Curve Pattern/曲面/钣金/STEP/字体/标准表）保持
  blocked；P2 FeatureScript 保持 out-of-scope。
- **Quadrant 行**：Owner 2026-12-08 已决定新增 `SK-K18`（Quadrant，not-collected）；
  证据采集/第二人复核/实现仍待后续，未 accepted 前不得标 `F`
  （`P1-CO-QUADRANT-EVIDENCE` 已 decided）。
- **Slot 能力口径差**：capability 显示 full，但实现仍为 legacy v1 独立副本；
  需校正或实现 v2 relation（`P1-CO-SLOT-LEGACY`）。
- **文档状态滞后（只读审计发现）**：`INTERFACE-FREEZE-MATRIX:29` 的 1.89
  sketch v2 状态落后于公开代码/真栈 e2e（`P1-CO-FREEZE-MATRIX-189`）；
  `AG1-RPC-V2-WRITE-STATUS:39` 的“operation groups 未做”需区分 v2 成员组未接
  与组不存在（`P1-CO-RPC-STATUS-OPGROUP`）。均为文档校正，不改 Gate。
- G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
- 不宣称 Phase 1 完成、Onshape 全量已覆盖、FreeCAD 架构可直接复用。
- 本文没有修改 `luban-cad/`、`itwinjs-core/` 产品代码；未 commit/push。

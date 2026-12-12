# AIRR 卷 — Cross-B：In-context / MBD / Assembly 11 项（Draft / Proposed）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **文档类型：完整 AIRR 形态的草案卷（volume），不是 AIRR 批准记录。**
> **状态：Draft / Proposed（2026-12-12）。**
>
> 本卷覆盖 C-C0 非 registry 的 **11 项**：CONTEXT 1（`INCONTEXT`）、
> MBD 3（`MBD-DIM`/`MBD-TOL`/`MBD-ANNOT`）、ASM 4
> （`ASM-INSTANCE`/`ASM-MATE`/`ASM-BOM`/`ASM-INTERFERENCE`）、OTHER 3
> （`DRAWING`/`FEATURESCRIPT`/`PDM-RELEASE`）。其中 **8 项为“有效范围候选”**
> （仍为 Draft/Proposed；开工前必须逐项完成独立 AIRR + 适用 ADR/CCB，
> 本文不是开工授权）；**3 项为 Disposition AIRR**
> （deferred / excluded / out-of-scope），无任务、无实现。
>
> **本卷获 Owner 文档/方向批准（2026-12-12 第二轮）；不是** CCB/ARB/逐项
> AIRR 批准，不是接口冻结、不是开工授权、不是实现/验收/发布证据；
> 不改变产品默认、版本、Gate、Stage 或 Release。
> 每项开工前仍必须按 P-13 完成独立 AIRR（含复用矩阵、跨仓影响、回滚计划），
> 新契约/schema/native/渲染/求解器/迁移另行 ADR。**本卷不替代逐项 AIRR。**
>
> **Gate 基线（精确，本文不改变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5、
> accepted=0；v1 仍是产品默认写路径；shared `interfaceVersion 1.92.0` 为
> Proposed（CCB-20261211-003 未签）；registry 126/122/153 仍 `unreconciled`。
> C-C0/C-002 的 `covered` 只是计划覆盖，不是能力 `supported`/`full`、不是
> 任务完成或验收证据。

---

## 0. 计数、索引与 Disposition

### 0.1 计数（11 = 8 + 3）

| 项 | 值 | 说明 |
|---|---:|---|
| 条目总数 | **11** | 本卷逐项覆盖 |
| 有效范围候选（active draft） | **8** | CONTEXT 1 + MBD 3 + ASM 4；仍不得开工 |
| — CONTEXT | 1 | `INCONTEXT` |
| — MBD | 3 | `MBD-DIM`、`MBD-TOL`、`MBD-ANNOT` |
| — ASM | 4 | `ASM-INSTANCE`、`ASM-MATE`、`ASM-BOM`、`ASM-INTERFERENCE` |
| **Disposition AIRR** | **3** | `DRAWING` deferred、`FEATURESCRIPT` excluded、`PDM-RELEASE` out-of-scope |
| **NO-FINE-TASK（条目级）** | **3** | 仅上述 3 个 Disposition；无 WBS/P-15 任务，不派 B/C/N/NS |
| ASM 覆盖 | **4/4** C-C0 ASM 行 | 与 C-002 48 行一致：41 covered + 3 excluded + 4 out-of-scope |
| ASM 承接关系 | **38 carried + 3 handoff** | 38 行由四行 ASM 承接；3 行交接 `B-020`/`C-036` |
| 未运行 | 测试/构建/StandaloneDb/真栈/发布 **0** | 本卷只做只读文档/JSON 核对；未运行测试/构建/真栈/发布命令 |
| 产品代码改动 | **0** | 只新增本文件 |
| commit/push | **0** | 未提交、未推送 |

### 0.2 索引（11 项）

| # | ID | family/domain | 本卷 AIRR 状态 | 处置/任务锚点 | 备注 |
|---:|---|---|---|---|---|
| 1 | `INCONTEXT` | CONTEXT/in-context | Draft/Proposed；有效范围候选 | `B-020`/`C-036`；细任务 `B-124`/`B-125` | 交接装配上下文；不复制事实源 |
| 2 | `MBD-DIM` | MBD/mbd-pmi | Draft/Proposed；有效范围候选 | `B-132`/`C-048` | 3D PMI 尺寸；Drawing 不在本期 |
| 3 | `MBD-TOL` | MBD/mbd-pmi | Draft/Proposed；有效范围候选 | `B-132`/`C-048` | 3D PMI 公差；非公差分析 |
| 4 | `MBD-ANNOT` | MBD/mbd-pmi | Draft/Proposed；有效范围候选 | `B-132`/`C-048` | 3D PMI 注释/符号 |
| 5 | `ASM-INSTANCE` | ASM/assembly | Draft/Proposed；有效范围候选 | `B-150`/`C-050`；子任务见 §5 | C-002 2.1/2.6/2.8/2.10 子集 |
| 6 | `ASM-MATE` | ASM/assembly | Draft/Proposed；有效范围候选 | `B-151..B-154`/`C-051`；solver `NS-001/002/005/006/008` | 10 类 Mate + 4 类 Relations |
| 7 | `ASM-BOM` | ASM/assembly | Draft/Proposed；有效范围候选 | `B-155`/`C-052` | 只读派生投影 |
| 8 | `ASM-INTERFERENCE` | ASM/assembly | Draft/Proposed；有效范围候选 | `N-124`/`B-156`/`C-050e` | 静态干涉/间隙，非动力学 |
| 9 | `DRAWING` | OTHER/drawing | **Disposition AIRR：deferred** | **NO-FINE-TASK** | D2/D11 #7；不派任务 |
| 10 | `FEATURESCRIPT` | OTHER/featurescript | **Disposition AIRR：excluded** | **NO-FINE-TASK** | D11 #6；不派任务 |
| 11 | `PDM-RELEASE` | OTHER/pdm | **Disposition AIRR：out-of-scope** | **NO-FINE-TASK** | D2；不在本期 |

**Disposition 数 = 3**；三项不计入 8 个有效范围候选，不进入 AIRR 实现队列。

### 0.3 来源与只读事实（不是证据）

> 以下来源仅用于范围、任务与口径；不把文档引用当作实现/验收证据。

- **AIRR 模板**：`docs/architecture/AIRR-TEMPLATE.md`。
- **目录/审计口径**：`docs/architecture/AIRR-CATALOG-CROSS-2026-12-12.md`
  （Draft/Proposed；25 项 = X 4 + C-C0 非 registry 21）。
- **C-C0**：`docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 与
  `docs/parity/c0-capability-traceability-matrix.json`。JSON 只读读取结果：
  `generatedAt=2026-12-11T16:19:23.126Z`，`rows=147`（126 registry + 21 非
  registry）；MD 头部时间可能相差 1 ms，以 JSON 为准。任务字段中的
  `contract/kernel/backend/ui/solver` 是包级映射，不是冻结接口。
- **C-002**：`docs/parity/C002-ASSEMBLY-CAPABILITY-MATRIX.md` 与
  `docs/parity/c002-assembly-capability-matrix.json`。JSON 只读读取结果：
  `generatedAt=2026-12-11T15:24:46.510Z`，`rows=48`；
  `total=48 / covered=41 / excluded=3 / outOfScope=4`。
- **规划输入**：P-04、P-06、P-07、P-10、P-12、P-15，以及 WBS
  `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` 附录 B
  （任务 ID 唯一权威）。
- **既有相关 AIRR（均为 Draft/Pending 或 prototype/test-only，不是本卷批准依据）**：
  - `docs/architecture/AIRR-ASSEMBLY-MATE-01-2026-12-07-DRAFT.md`
    （Owner scoped prototype/test-only；不是产品实现授权）；
  - `docs/architecture/AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08.md`
    （MBD/材料/表格；Draft/Pending）；
  - `docs/architecture/AIRR-P1B-F16-CONFIGURATIONS-2026-12-08.md`
    （配置；Draft/Pending）；
  - `docs/architecture/AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08.md`
    （FeatureScript 边界；Draft/Pending）；
  - `docs/architecture/AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08.md`
    （Derived/Composite/Query 等；Draft/Pending）。
- **契约草案**：ADR-MAP-12（Mate/Assembly，Owner approved 契约草案；
  验收 not-run）、ADR-MAP-14（Part metadata/Drawing/PMI，Owner approved
  契约草案；验收 not-run）、ADR-MAP-13（Config，按目录引用）、ADR-MAP-04
  （Tolerance，按目录引用）；均不是本卷实现授权。
- **不使用**：私有仓源码/路径、native 构建证据、密钥、客户数据；本卷只写
  公开、脱敏事实。

### 0.4 跨项共同不变量（本卷 11 项适用）

1. **单一写管道（P0-05）**：参数化建模只走 `LubanFeatureRpcInterface`
   FeatureOp；直改只走 `EditTools.startCommand` +
   `basicManipulationIpc`/`solidModelingIpc`；AI/Agent 复用同一
   `toolId`/事务/审计；禁止第二套建模 API。
2. **契约唯一（P0-07）**：跨仓契约只认 `@luban-cad/shared`；新 DTO/RPC/
   schema 必须 bump + shared→backend→web 同批，并走 ADR/CCB；不得出现并行
   REST DTO 或第二事实源。本卷不新增任何契约。
3. **数据事实源（P0-06）**：iModel/BIS + `params` 是设计事实源；BOM/显示/
   标注/干涉结果是投影或派生；不写第二份几何 stream、第二棵树或第二张
   “事实表”。
4. **可撤销/HITL（P0-10）**：每个用户/Agent 写操作走标准事务；一次用户
   动作恰好一个用户可见 undo 项；破坏性操作预览→确认→提交 + 审计；失败
   零写，禁止假成功 no-op。
5. **读面零写**：树/选择/测量/配置读取/干涉检查/BOM 读取不触发 rebuild/
   写事务，不分配身份，不改 `revision`/`journalSeq`/undo/changeset/ACL。
6. **身份规则**：身份在写入时分配并持久化；读时零合成；引用持久化；不得
   把 legacy `id`/`stableId`/数组下标/显示顺序当 canonical 身份。
7. **D12 渲染边界**：只走 iTwin WebGL；不做离线渲染、DanQing、自定义 PBR
   管线或第二渲染平台；不把视口截图/facet 轮廓冒充工程图或精确标注。
8. **许可 fail-closed**：blocked-license/未授权 ACIS 能力（含 STEP/3D
   InterOp/healing）只允许 fail-closed/负例；不得接线、不得计入
   `supported`/conformance 退出标准。
9. **证据纪律**：C-C0/C-002 的 `covered` 与 `planned` 不是证据；E0–E4 是
   目标等级，不是结果；E2/E3 必须由 Q1/独立 runner 执行并签收，实现方
   不得自证。
10. **版本门**：所有新能力 default off/gated；v1 仍是产品默认写路径；
    shared 1.92 仍为 Proposed/未签；不得把 1.92 读面或 CAB 记录当作产品
    启用依据。

### 0.5 ASM 4 项与 C-002 一致性（48 = 41 + 3 + 4）

> 四行 C-C0 ASM 项聚合 C-002 的 **38 行 covered**；C-002 另有 **3 行**
> 交接 `B-020`/`C-036`（装配配置/变量表/在上下文），**3 行 excluded**
> （Standard Content）与 **4 行 out-of-scope**（Simulation）。不重复计数、
> 不把交接行当作 ASM 四行的完成证据。

| C-002 section | 行数 | covered | 承接/处置 |
|---|---:|---:|---|
| 2.1 Assemblies/Insert/Link/UpdateRef/Instances | 5 | 5 | `ASM-INSTANCE`（`B-150`/`C-050`） |
| 2.2 Standard Content | 3 | 0 | **excluded（D14）**；不派任务 |
| 2.3 BOM | 4 | 4 | `ASM-BOM`（`B-155`/`C-052`） |
| 2.4 Mate Connector/Mates | 2 | 2 | `ASM-MATE`（`B-151`/`C-051`） |
| 2.5 10 类 Mate | 10 | 10 | `ASM-MATE`（`B-152`/`B-153`/`C-051`） |
| 2.6 装配工具 | 8 | 8 | `ASM-INSTANCE`（`B-150`/`C-050`） |
| 2.7 Relations | 5 | 5 | `ASM-MATE`（`B-154`/`C-051`） |
| 2.8 Named/Display/In-context | 3 | 3 | 2 行 `ASM-INSTANCE`；`ASM-CONTEXT-PS` 交接 `B-020`/`C-036` |
| 2.9 Simulation | 4 | 0 | **out-of-scope（D2）**；不派任务 |
| 2.10 Explode/Variable Table | 2 | 2 | `ASM-EXPLODE` → `ASM-INSTANCE`；`ASM-VARTABLE` 交接 `B-020`/`C-036` |
| D11 Config/Interference | 2 | 2 | `ASM-CONFIG` 交接 `B-020`/`C-036`；`ASM-INTERFERENCE` → `ASM-INTERFERENCE` |
| **合计** | **48** | **41** | **38 carried + 3 handoff + 3 excluded + 4 out-of-scope** |

**ASM 覆盖数 = 4/4**（C-C0 的四个 ASM 行）；四行均不作为 `supported` 或
`已实现` 的依据。

---

## 1. `INCONTEXT` — In-context / Derived / Composite

### 1.1 状态与范围

- **状态**：C-C0 `CONTEXT/in-context`，catalog-only → 本卷 Draft/Proposed
  逐项草案；**未批准、未实现、未验收、未发布**；有效范围候选，开工前需
  独立 AIRR。
- **范围**：上下文链接（in-context）、Derived、Composite；只存引用/参数，
  不复制事实源；失效可诊断、可重算；与装配上下文（`ASM-CONTEXT-PS`）
  交接。
- **非目标**：不做 Drawing/PDM/FeatureScript/Standard Content/Simulation；
  不做第二套跨文档 ACL/版本模型；不把 Derived/Composite 当作绕过硬引用
  校验的复制粘贴。
- **交接**：装配配置/变量表/在上下文统一走 `B-020`/`C-036`（P-07/P-10）；
  本项的细任务为 `B-124`（Composite part）/`B-125`（Derived）。

### 1.2 参考与验收

- **参考**：Onshape Help 的 in-context/derived/composite 语义；C-C0 验收
  “派生/复合/在上下文 e2e”；C-002 `ASM-CONTEXT-PS`（2.8）交接；ADR-MAP-12
  §2.7（in-context/Derived 边界，契约草案，not-run）；ADR-MAP-13
  （ConfigContext，按目录引用）。
- **目标验收（未执行）**：
  1. 创建 Derived/Composite/in-context 链接后，保存/重开/undo 可回读；
  2. 源/目标版本、ConfigContext、`OutputRef/outputRevision` 明确；
  3. 断链、循环、版本漂移、无权限 0/1/>1 解析均结构化诊断/fail-closed；
  4. 读 API 不写目标文档；更新/repin 是显式命令；
  5. 不复制几何事实源；不产生第二棵树/第二份 params；
  6. 失败零写、无假成功；一次动作一个 undo 项。
- **证据等级（目标）**：E0/E1 契约；E2 后端（`B-020`/`B-124`/`B-125`）；
  E3 真栈 UI（`C-036`）；未运行。

### 1.3 参数/DTO

- **已有/候选身份与引用**（不得当作已冻结 DTO）：`PartId`、`BodyId`、
  `OutputRef`、`OutputRevision`、`FeatureInstanceId`、`RefScope`、
  `DocumentRef`、`WorkspaceRef`、`VersionRef`、`ConfigContext`、
  `OccurrencePath`（装配上下文）。
- **候选语义**：Derived source→target 映射（`OutputRef`/`BodyId`/`PartId`/
  `MateConnectorRef`）；Composite 的独立 `PartId` 与成员 body-set；
  in-context 锚点 = assembly snapshot + `OccurrencePath` + output revision；
  `initialPlacement`/`ConfigContext` 随引用持久化。
- **参数/单位/默认/校验**：版本必须精确 pin；禁止 head fallback；缺版本/
  缺映射/歧义/循环 fail-closed；不把显示名、数组下标、ECInstanceId 当身份。
- **本卷不新增 DTO**；新类型/字段必须 ADR/CCB 并 bump shared。

### 1.4 契约

- **C-C1**（C0 映射）；**C-003f**（装配/Mate/BOM/配置契约）；
  ADR-MAP-12 §2.7；ADR-MAP-13；ADR-MAP-03（身份/`RefScope`，按目录引用）。
- C-002 `ASM-CONTEXT-PS` 的交接不产生第二份契约；`B-020`/`C-036` 统一
  承接配置/上下文，不得并行定义两套 DTO。
- **未冻结**：shared `assembly.ts` 等公开只读/纯函数模型只是公开基线事实，
  不是本项实现或冻结证据。

### 1.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无（C0 `—`） | 无专属 native op；不新增内核接口 |
| backend | `B-C10` → **`B-020`** | 配置/在上下文后端；依赖 `B-001`/`B-150`；细任务 `B-124`（Composite part，依赖 `B-105`）/`B-125`（Derived，依赖 `B-001`/`X-001`） |
| UI | `C-C8` → **`C-036`** | 配置/在上下文 UI；依赖 `C-024`/`C-040`；不得手写第二套参数/身份 |
| 合同/工具 | `C-C1`/`C-003f` | 共享契约；开工前冻结/R2 口径另定 |

- **关键依赖**：`B-020` 依赖 `B-150`（装配 occurrence）；`B-124` 依赖
  `B-105`；`B-125` 依赖 `B-001`/`X-001`。`C-036` 依赖 `C-024`/`C-040`。
- **任务归位判定**：本项条目级有任务；**无专属细任务的子项**（如
  “跨文档 Variable Studio 配置与发布”交互）标 `TBD / 待 WBS 归位`，不得
  用相邻任务冒充完成；此 TBD 是子项归位缺口，不是条目级 NO-FINE-TASK。
- 不派 Drawing/PDM/FeatureScript/Standard Content 任务。

### 1.6 solver

- **无 solver 任务**；本项不使用 3D NS-001/002/005/006/008，也不使用 2D
  草图求解器。上下文/派生/复合是引用与求值边界，不是 Mate/DOF 求解。

### 1.7 身份 / 历史 / ports

- **身份**：引用持久化；`PartId` 与 `BodyId` 分离；`OccurrencePath` 只在
  装配上下文有意义；读时零合成；不复制源 `PartId` 来伪造新派生身份。
- **历史**：in-context 编辑产生目标文档新版本；原装配保持旧 pin，只有
  显式 update/repin 才移动；读 API 不得隐式写目标文档。若 Derived/
  Composite 以 F1 特征实现，其 `FeatureInstanceId`/`historyPosition`/
  `OutputRef` 归对应 F1 行；`INCONTEXT` 行本身不是 registry 特征行，不
  重复计数。
- **ports**：消费源 `OutputRef`/`OutputRevision`，输出目标 `OutputRef`（若
  作为特征输出）；不得新增无定义的 port 或第二几何 stream。
- **失效**：0 个 = missing/stale；>1 个 = ambiguous；未知/版本漂移
  fail-closed；不得 nearest/名称回退。

### 1.8 事务 / undo

- 创建/更新/repin/删除走标准命令与 `BriefcaseTxns`/`EditTxn`；一次动作
  一个 undo 组；preview 零写；失败零写；无半成功。
- 读面（打开/刷新/诊断）不触发 rebuild/写事务、不分配 ID、不改 undo/
  changeset/ACL。
- 求解器不参与；无 solver 写回。

### 1.9 权限 / 审计

- 跨文档读取需源文档读权限；写目标/更新 pin 需目标或装配文档的写租约与
  ACL；ACTOR/租户/服务账号边界由 Hub PDP、MS/worker 每个入口 PEP 执行；
  禁止服务账号直通用户路径。
- update/repin、跨文档引用变更、失败/拒绝路径进入审计；日志不含私有路径/
  密钥/客户数据。
- AI/Agent 的 actor 归因必须真实进入 changeset/audit。

### 1.10 测试证据

- **E0/E1**：shared 引用/版本/失效 parser；循环/歧义/未知版本负例。
- **E2**：`B-020`/`B-124`/`B-125` 的 StandaloneDb + 隔离真栈；跨文档权限/
  版本 pin/断链/冷开/undo。
- **E3**：`C-036` 真栈 UI；计划 spec
  `e2e/c036-config-incontext.spec.ts`；证据路径
  `docs/evidence/ui/C-036/`（路径为计划，不是已执行）。
- **负例**：无权限、缺版本、循环、stale output、ambiguous ref、read 零写、
  失败零写、一次 undo。
- **未运行**：本卷未执行任何测试/构建/真栈；不得写“已通过/已验收”。

### 1.11 AI / HITL

- 后续 MCP/Harness 只能复用现有上下文/派生/配置命令与 `toolId`；不得
  新建第二套建模 API；schema 冻结走 X-007，未冻结前不暴露。
- 破坏性操作（删除派生、更新 pin、覆盖成员）必须预览→确认→提交 + 审计；
  AI 不得静默 repin/覆盖；拒绝/失败可见。
- 本卷不实现 AI 入口、不新增 MCP 工具。

### 1.12 许可

- 无新增内核许可；跨文档内容/资产受源文档 ACL 与内容许可约束；不得把
  Standard Content（D14）或未授权 ACIS 能力（STEP/3D InterOp/healing）
  引入；材料/外观如引用库，库内容许可另定（ADR-MAP-14）。
- D12：只走 iTwin WebGL；不引入第二渲染管线。

### 1.13 版本 / default off

- 本项无新 RPC/版本变更；若开工产生新 DTO/RPC/schema，必须 bump shared +
  ADR/CCB，且 **default off/gated**；不得翻转产品默认。
- shared 1.92 仍为 Proposed/未签；不得以 1.92 或 C-C0 `covered` 作为启用
  依据；v1 仍是产品默认写路径。

### 1.14 回滚

- 关闭本项 flag 后回到“无 in-context/derived/composite 能力”的既有行为；
  新记录 additive，旧文档只读；不静默 downgrade。
- 若引入迁移：旧 fixture + dry-run + verify + backup/checkpoint + 回滚
  判据；不得改写不可变 changeset/Named Version；无法唯一映射的旧记录
  保持 `legacy-unresolved`/只读，禁止按名称/顺序猜测。

### 1.15 开放决策

1. in-context 链接语义、失效/重算、是否跨文档（P-07 Q2）。
2. Derived/Composite 的事实源与求值边界（P-07 Q3）；`B-125` 版本 pin 与
   `opMergeContexts`/`trackThroughMerge` 的映射规则。
3. `B-020` 依赖 `B-150` 的装配上下文范围；`C-036` 与 `C-024`/`C-040` 的
   UI 边界。
4. F1 registry 行 `PartStudio/derived`/`composite_part` 与本 CONTEXT 行的
   边界：特征工具 vs 上下文引用，禁止重复计数。
5. 跨文档 VersionRef/ConfigContext/ACL 与 Hub X-003 的冻结口径。
6. in-context 编辑是 FeatureOp 行还是独立命令；undo 组与审计粒度。
7. 子项无专属细任务的部分（跨文档 Variable Studio、发布态引用）先补
   WBS/P-15，再开工（TBD，不虚构 ID）。

---

## 2. `MBD-DIM` — MBD 尺寸标注

### 2.1 状态与范围

- **状态**：C-C0 `MBD/mbd-pmi`，catalog-only → 本卷 Draft/Proposed；
  **未批准、未实现、未验收、未发布**；有效范围候选。
- **范围**：3D MBD/PMI 尺寸标注（模型内尺寸、`TopologyRef` 锚点、单位/
  精度、版本化 annotation 记录）；**不做工程图投影服务**。
- **非目标**：Drawing/工程图、HLR、section hatch、DWG/DXF/PDF 导出、
  PMI 全量 authoring、STEP/3D InterOp 导出；Simulation/公差分析不在本期。
- **边界**：MBD 数据是独立 metadata/annotation 记录，不是 feature params，
  不是 Part Studio `JsonProperties`（ADR-MAP-14 §2.5）。

### 2.2 参考与验收

- **参考**：Onshape Help Part Studio §3.13 metadata/MBD；C-C0 验收
  “尺寸标注 e2e”；ADR-MAP-14 §2.5（PMI 独立、版本化、`TopologyRef` 锚点，
  契约草案/not-run）；ADR-MAP-04（共享 `Tolerance` DTO）；F-12 AIRR
  Draft/Pending（V1/V2/V5 仅规划，不是本项证据）。
- **目标验收（未执行）**：
  1. 创建尺寸标注，绑定 `TopologyRef`、`OutputRef/outputRevision`、单位/
     精度、可选共享 `Tolerance`；
  2. 保存/重开/undo 可回读，冷开不漂移；
  3. `TopologyRef` 0/1/>1/unsupported 分别 missing/stale/ambiguous/
     unsupported，fail-closed；禁止 nearest/面积/下标/facet 邻接重绑；
  4. 读显示零写；写入失败零写；一次动作一个 undo；
  5. 不生成 Drawing/HLR/导出；不伪造精确工程图。
- **证据等级（目标）**：E0/E1 契约；E2 后端（`B-132`）；E3 真栈 UI
  （`C-048`）；未运行。

### 2.3 参数/DTO

- **候选字段（名称未冻结，需 ADR）**：`annotationId`、annotation kind
  （dimension）、`TopologyRef[]`、`Tolerance`（ADR-MAP-04：11 类型/
  precision/fit）、value/unit、`sourceOutputRef`/`outputRevision`、
  `validity`、`definitionVersion`。
- **参数语义**：尺寸值带单位/量纲；`TopologyRef` 必须解析为恰好 1 个；
  可选公差不得在没有共享 DTO 的情况下自定义第二套 tolerance 字段；不得
  塞入 feature `params` 或 `JsonProperties`。
- **显示**：投影层可按 annotation 记录渲染高亮/标签；显示 artifact 不是
  事实源；不得反向修改标注或几何。
- **本卷不新增 DTO**；新字段/类型 ADR/CCB。

### 2.4 契约

- **C-C1**（C0 映射）；**ADR-MAP-14 §2.5**（PMI 独立 metadata/annotation，
  锚点/validity）；**ADR-MAP-04**（唯一 `Tolerance` DTO）；ADR-MAP-03
  （`TopologyRef`/`OutputRef` 身份）。
- 无 MBD RPC/schema 冻结；F-12 AIRR 仍 Pending；任何新契约必须 ADR/CCB，
  不得以“MBD 独立”为由跳过 shared 版本纪律。

### 2.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无（C0 `—`） | 标注/锚点是应用层 metadata；不新增 native op |
| backend | `B-C4` → **`B-132`** | MBD/PMI annotations；依赖 `B-015`/`X-001`；承担 annotation CRUD/校验/回读 |
| UI | `C-C4` → **`C-048`** | MBD/PMI UI；依赖 `C-024`；标注选择/锚点/预览/错误 |
| 合同/工具 | `C-C1`/ADR-MAP-14 | 不派 Drawing/STEP 任务 |

- **细任务判定**：`B-132`/`C-048` 是条目级任务；**默认公差库/标准符号库
  内容与来源**没有专属 WBS 细任务，标 `TBD / 待 WBS 归位`（不得用
  `B-132` 冒充标准库已验收）。
- `B-132` 不得吞并 Drawing/PDF/DWG/STEP 导出；导出能力 blocked/deferred。
- `C-048` 不生成第二棵标注树或第二套选择状态机。

### 2.6 solver

- **无 solver 任务**；不使用 3D NS-001/002/005/006/008；公差/尺寸是标注
  数据，不是约束求解或 Mate DOF。不得把 GD&T/公差分析包装成 Simulation。

### 2.7 身份 / 历史 / ports

- **身份**：`annotationId` 持久；`TopologyRef` 必须带 lineage/revision；
  `TopologyRef` 不是特征参数；`annotationId` 不得由数组下标/显示顺序合成。
- **历史**：annotation 是独立、版本化记录，不是 Feature list 行；不占
  `historyPosition`；来源 `OutputRef/outputRevision` 与 validity 随记录
  持久化；模型更新后旧标注可 orphaned/stale，但不得冒充当前关联。
- **ports**：annotation 消费输出 `OutputRef`/`OutputRevision`；是否作为
  独立 annotation port 暴露未定（开放决策）；不得新增第二几何 stream。
- **失效**：0/1/>1/unsupported 全部结构化；不得 nearest/按名称重绑。

### 2.8 事务 / undo

- 标注创建/编辑/删除是写入命令，必须走标准事务/`BriefcaseTxns`；一次
  动作一个 undo 组；preview 零写；失败零写。
- 读显示/筛选/测量不触发 rebuild/写事务；不修改 `revision`/`journalSeq`/
  undo/changeset/ACL。
- 不允许“先把值塞进 `JsonProperties`、以后再补 annotation”的迁移路线。

### 2.9 权限 / 审计

- 读标注需模型读权限；写标注需文档写租约/ACL；ACTOR/租户归因进入审计；
  禁止服务账号直通用户路径；拒绝/失败可见。
- 标注内容可能包含客户信息，日志/导出按 ACL 与公共仓边界处理；不写私有
  路径/密钥。

### 2.10 测试证据

- **E0/E1**：`Tolerance` 11 类型/precision/fit；annotation/`TopologyRef`
  parser；unknown-high-version fail-closed。
- **E2**：`B-132` StandaloneDb + 隔离真栈；创建/回读/冷开/undo；0/1/>1
  锚点；stale/ambiguous/unsupported；失败零写。
- **E3**：`C-048` 真栈 UI；计划 spec `e2e/c048-mbd-pmi.spec.ts`；证据路径
  `docs/evidence/ui/C-048/`（计划，不是已执行）。
- **负例**：跨零件、派生只读、缺锚点、非法公差、读零写、Drawing/STEP
  入口不存在、无假成功。
- **未运行**：未执行任何测试/真栈；不得宣称 `supported`。

### 2.11 AI / HITL

- 后续 AI 只能复用 `B-132`/`C-048` 的同一命令/`toolId`/事务/审计；工具
  schema 走 X-007，未冻结不暴露。
- 写标注/AI 生成标注必须预览→确认→提交；AI 不得静默改公差或重绑锚点；
  只读查询（列出/解释标注）需权限，不写。本卷不实现 AI 入口。

### 2.12 许可

- 默认公差库/ISO 2768/GD&T 符号库/标准内容来源与分发需独立 Legal 结论；
  未清前只允许自研/空白占位，不得内置未授权标准文本。
- STEP/3D InterOp/healing 为 blocked-license，只允许 fail-closed/负例；
  不接线、不导出。ACIS 只允许 Modeler + Polyhedra。
- D12：显示只走 iTwin WebGL；不引入离线/PBR/DanQing 管线。

### 2.13 版本 / default off

- 本项 default off/gated；无产品启用；新 DTO/RPC/schema 必须 ADR/CCB +
  shared→backend→web 同批；不得以 C0 `covered` 或 F-12 Draft 作为版本
  依据。
- shared 1.92 仍 Proposed/未签；v1 仍是产品默认写路径。

### 2.14 回滚

- 关闭 flag 后不显示/不写标注，旧文档保持可读；annotation 记录 additive，
  不迁移几何/params；不静默 downgrade。
- 若需迁移旧标注/公差：旧 fixture + dry-run + verify + backup/checkpoint +
  回滚判据；无法唯一解析的锚点保持 orphaned/只读，禁止 nearest 重绑。

### 2.15 开放决策

1. annotation 存储/身份/版本；`annotationId` 是否为独立 canonical 记录。
2. 单位/精度/公差表示；共享 `Tolerance` DTO 是否冻结、如何与 ADR-MAP-04
   对齐。
3. Drawing typed tab/PMI 锚点边界；Drawing 暂缓（D2/D11 #7）下的产品呈现。
4. 标准公差库/符号库来源、内容许可与分发；无专属任务需补 WBS。
5. `TopologyRef` 稳定性、split/merge/copy/pattern 后的重绑规则。
6. 标注是 metadata 还是 Feature list 行；是否暴露 annotation port。
7. `B-132` 是否同时承担默认公差库/库内容；若不是，任务归位待补。
8. 导出（STEP/PDF/DWG/DXF）是否/何时另立 ADR；当前全部 deferred/blocked。

---

## 3. `MBD-TOL` — MBD 公差

### 3.1 状态与范围

- **状态**：C-C0 `MBD/mbd-pmi`，catalog-only → 本卷 Draft/Proposed；
  **未批准、未实现、未验收、未发布**；有效范围候选。
- **范围**：3D PMI 公差（尺寸公差/几何公差/GD&T 语义的公差记录、共享
  `Tolerance`、`TopologyRef` 锚点、单位/精度/fit）；**不与 Simulation/
  公差分析混同**。
- **非目标**：公差分析/堆叠分析/物理仿真；Drawing/HLR/导出；标准件库；
  STEP/3D InterOp。
- **边界**：公差是建模/标注 metadata，不是求解器/内核/渲染容差
  （ADR-MAP-04/14）。

### 3.2 参考与验收

- **参考**：Onshape Help MBD/Tolerance options；C-C0 验收“公差 e2e”；
  ADR-MAP-14 §2.5；ADR-MAP-04；F-12 AIRR Draft/Pending（V1/V2/V5）。
- **目标验收（未执行）**：
  1. 公差 11 类型/precision 0–6/fit/ANSI-ISO 可创建、回读、冷开；
  2. 公差值带单位/量纲；非法 min/max、未知 DOF/类型、unknown-high-version
     fail-closed；
  3. `TopologyRef` 0/1/>1 解析规则同 `MBD-DIM`；
  4. 保存/重开/undo；失败零写；读零写；
  5. 不提供公差分析/Simulation 入口；不生成 Drawing/导出。
- **证据等级（目标）**：E0/E1 契约；E2 `B-132`；E3 `C-048`；未运行。

### 3.3 参数/DTO

- **候选字段（未冻结）**：`annotationId`、tolerance kind（size/geometric/
  datum/…）、`Tolerance`（共享 ADR-MAP-04：类型/precision/fit/上下限）、
  `TopologyRef[]`、`OutputRef/outputRevision`、`validity`、
  `definitionVersion`。
- 公差上下限必须同量纲、min≤max；fit/ANSI-ISO 受控词表；不得把 tolerance
  写成自由字符串或 `JsonProperties`。
- **不新增 DTO**；标准公差库内容另议。

### 3.4 契约

- **C-C1**；**ADR-MAP-14 §2.5**；**ADR-MAP-04**；ADR-MAP-03（身份/
  `TopologyRef`）。
- 无 MBD RPC/schema 冻结；F-12 AIRR Pending；新契约 ADR/CCB。

### 3.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无（C0 `—`） | 无 native op；不做公差分析 |
| backend | `B-C4` → **`B-132`** | 与 `MBD-DIM` 共用 annotation 后端；公差记录/校验/回读 |
| UI | `C-C4` → **`C-048`** | 公差 options/编辑/错误；与尺寸/注释共用 UI 壳 |
| 合同/工具 | `C-C1`/ADR-MAP-14/ADR-MAP-04 | 不派 Drawing/Simulation 任务 |

- **细任务**：条目级 `B-132`/`C-048`；**默认公差库/ISO 2768 内容**无专属
  细任务 → `TBD / 待 WBS 归位`。
- 不得以 `B-132` 同时宣称“公差分析”或“标准库已完成”。

### 3.6 solver

- **无 solver 任务**；不使用 3D NS-001/002/005/006/008；公差不是约束
  求解器/内核容差；不把公差分析包装为 Simulation。

### 3.7 身份 / 历史 / ports

- `annotationId` 持久；`TopologyRef` lineage/revision；公差记录版本化，
  **不是 feature params**，不占 `historyPosition`。
- 消费 `OutputRef/outputRevision`；不新增第二几何 stream；失效规则同
  `MBD-DIM`（missing/stale/ambiguous/unsupported fail-closed）。
- 公差值与尺寸/注释的关联必须有稳定引用，不得按显示顺序/名称重绑。

### 3.8 事务 / undo

- 公差创建/编辑/删除走标准写入事务；一次动作一个 undo；preview 零写；
  失败零写；读显示零写。
- 不静默 clamp 越界公差为成功；不隐藏非法输入；无假成功。

### 3.9 权限 / 审计

- 读/写按模型 ACL/写租约；ACTOR/租户归因；拒绝/失败可见；日志不写私有
  路径/密钥；AI actor 归因真实进入审计。

### 3.10 测试证据

- **E0/E1**：11 类型/precision/fit、min/max、单位、unknown schema。
- **E2**：`B-132` 创建/回读/冷开/undo；`TopologyRef` 0/1/>1；失败零写。
- **E3**：`C-048`；计划 spec `e2e/c048-mbd-pmi.spec.ts`；证据路径
  `docs/evidence/ui/C-048/`（计划）。
- **负例**：非法上下限/量纲/fit、跨零件、派生只读、读零写、无 Simulation/
  Drawing 入口。
- **未运行**：未执行。

### 3.11 AI / HITL

- 同 `MBD-DIM`：AI 复用同命令/事务/审计；写公差预览→确认；只读查询需
  权限；不静默修正/重绑；本卷不实现 AI。

### 3.12 许可

- ISO 2768/ANSI-ASME GD&T 标准文本/符号库/默认公差库内容需 Legal；未清前
  不内置。
- STEP/3D InterOp/healing blocked；ACIS 仅 Modeler+Polyhedra；D12 iTwin
  WebGL only。

### 3.13 版本 / default off

- default off/gated；无产品启用；新 DTO/RPC/schema ADR/CCB + 同批发布；
  不以 C0 `covered`/F-12 Draft 作为版本依据；1.92 Proposed。

### 3.14 回滚

- flag off 后不显示/不写公差；记录 additive；旧文档只读；无 downgrade。
- 迁移需旧 fixture/dry-run/backup；无法解析的锚点 orphaned/只读。

### 3.15 开放决策

1. 公差模型/schema/单位/精度；共享 `Tolerance` DTO 的冻结时点。
2. GD&T/公差分析/Simulation 的边界；是否允许任何“分析”入口。
3. 标准公差库来源/内容许可/分发；无专属任务需补 WBS。
4. Drawing 暂缓下的呈现；PMI 锚点与 Drawing typed tab 的关系。
5. `MBD-DIM`/`MBD-TOL`/`MBD-ANNOT` 是否共用一条 annotation 记录/任务
   边界；B-132 的范围是否过宽。
6. 公差与材料/质量/BOM 的边界（不得把公差写入 BOM 事实源）。
7. `TopologyRef` 在 split/merge/copy/pattern 后的重绑规则。

---

## 4. `MBD-ANNOT` — MBD 注释/符号

### 4.1 状态与范围

- **状态**：C-C0 `MBD/mbd-pmi`，catalog-only → 本卷 Draft/Proposed；
  **未批准、未实现、未验收、未发布**；有效范围候选。
- **范围**：3D PMI 注释/符号（notes、leader、datum symbol、weld/表面
  符号等候选）；`annotationId`/`TopologyRef`/`OutputRef`/validity；显示
  投影。
- **非目标**：Drawing/工程图、HLR、标准件库、STEP/3D InterOp 导出；
  自定义符号运行时；FeatureScript；Simulation。
- **边界**：注释/符号是版本化 metadata，不是 feature params/
  `JsonProperties`；符号库内容/许可另定。

### 4.2 参考与验收

- **参考**：Onshape Help MBD annotations/symbols；C-C0 验收“注释/符号
  e2e”；ADR-MAP-14 §2.5；F-12 AIRR Draft/Pending（V2/V5）。
- **目标验收（未执行）**：
  1. 创建注释/符号，绑定 `TopologyRef`/`OutputRef`/validity；保存/重开/
     undo 可回读；
  2. 0/1/>1 锚点 fail-closed；非法字符/帧/跨零件/派生只读拒绝；
  3. 读显示零写；失败零写；一次 undo；
  4. 不生成 Drawing/HLR/导出；不提供标准件/自定义符号运行时入口。
- **证据等级（目标）**：E0/E1；E2 `B-132`；E3 `C-048`；未运行。

### 4.3 参数/DTO

- **候选字段（未冻结）**：`annotationId`、annotation kind（note/symbol/
  datum/weld/…）、text/frame/character 规则、`TopologyRef[]`、
  `OutputRef/outputRevision`、`symbolLibraryRef`（候选，未冻结）、
  `validity`、`definitionVersion`。
- 文本/字符/帧规则受控；符号库引用必须版本化；不得嵌入无许可标准内容；
  不得把注释塞入 `JsonProperties`。
- **不新增 DTO**；符号库 schema 另议。

### 4.4 契约

- **C-C1**；**ADR-MAP-14 §2.5**；ADR-MAP-03；F-12 AIRR Pending。
- 无 MBD RPC/schema 冻结；新契约 ADR/CCB。

### 4.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无（C0 `—`） | 无 native op；符号是应用层 metadata |
| backend | `B-C4` → **`B-132`** | 注释/符号 CRUD、锚点校验、回读 |
| UI | `C-C4` → **`C-048`** | 注释/符号 UI、选择/预览/错误 |
| 合同/工具 | `C-C1`/ADR-MAP-14 | 不派 Drawing/STEP/符号运行时任务 |

- **细任务**：`B-132`/`C-048` 条目级；**符号库内容/来源/许可**无专属
  细任务 → `TBD / 待 WBS 归位`；不得用相邻任务冒充。
- `C-048` 不建第二棵标注树、不自管选择/undo。

### 4.6 solver

- **无 solver 任务**；不使用 NS 3D；注释/符号不是 Mate/DOF 求解。

### 4.7 身份 / 历史 / ports

- `annotationId` 持久；`TopologyRef` lineage/revision；独立版本化记录，
  不占 `historyPosition`；`symbolLibraryRef` 若使用必须 pin 版本。
- 消费 `OutputRef/outputRevision`；不新增第二几何 stream；失效规则同
  `MBD-DIM`。
- 注释文本/符号不得按显示顺序重绑到其他拓扑。

### 4.8 事务 / undo

- 注释/符号作者操作走标准事务；一次动作一个 undo；preview 零写；失败
  零写；读显示零写。
- 不提供“先写自由 JSON、后补 annotation”的路径；不静默丢失未知符号。

### 4.9 权限 / 审计

- 模型 ACL/写租约；ACTOR/租户归因；拒绝/失败可见；日志不含私有路径；
  AI actor 归因进入审计。

### 4.10 测试证据

- **E0/E1**：字符/帧/文本/符号引用 parser；unknown schema；`TopologyRef`
  0/1/>1。
- **E2**：`B-132` 创建/回读/冷开/undo；跨零件/派生只读/缺锚点失败零写。
- **E3**：`C-048`；计划 spec `e2e/c048-mbd-pmi.spec.ts`；证据路径
  `docs/evidence/ui/C-048/`（计划）。
- **负例**：非法字符/帧、跨零件、派生只读、未知符号库、读零写、无
  Drawing/STEP 入口。
- **未运行**。

### 4.11 AI / HITL

- AI 复用同命令/事务/审计；写注释/符号预览→确认；不得生成未授权标准
  符号；只读查询需权限；本卷不实现 AI。

### 4.12 许可

- 标准符号库/字体/标准内容来源与分发需 Legal；未清前不内置；不得把
  Standard Content（D14）当作符号库授权。
- STEP/3D InterOp blocked；ACIS 仅 Modeler+Polyhedra；D12 iTwin WebGL。

### 4.13 版本 / default off

- default off/gated；无产品启用；新 DTO/RPC/schema ADR/CCB + 同批；
  不以 C0 `covered`/F-12 Draft 作为版本依据；1.92 Proposed。

### 4.14 回滚

- flag off 后不显示/不写注释；记录 additive；旧文档只读；无 downgrade；
  迁移需旧 fixture/dry-run/backup；未知符号保持只读诊断。

### 4.15 开放决策

1. 符号语义/种类/库来源/内容许可；是否有专属任务。
2. annotation 身份与 `MBD-DIM`/`MBD-TOL` 是否共用记录。
3. 与 Drawing/Standard Content 的排除边界；不得绕过 D14。
4. 文本/字体/字符/帧规则与 i18n；非法字符的 diagnosability。
5. `TopologyRef` 重绑规则；符号库版本 pin/升级/回滚。
6. 是否暴露 annotation port；与 Feature list 的关系。
7. `B-132` 是否承担符号库；若不是，WBS 归位待补。

---

## 5. `ASM-INSTANCE` — 装配实例 / occurrence / 变换

### 5.1 状态与范围

- **状态**：C-C0 `ASM/assembly`，catalog-only → 本卷 Draft/Proposed；
  **未批准、未实现、未验收、未发布**；有效范围候选。
- **范围**：装配 typed Tab/Model/scope；occurrence 树/父子/path/循环
  检测；实例变换/放置/Fix 状态；插入/复制/删除/替换；Group/线性/圆周
  阵列/镜像；显示状态/隐藏/suppress；Named Positions；爆炸视图；链接
  文档引用更新。
- **非目标**：Mate/Relations 求解（`ASM-MATE`）；BOM（`ASM-BOM`）；干涉/
  间隙（`ASM-INTERFERENCE`）；Standard Content（D14）；Simulation/
  动力学（D2）；装配配置/变量表/在上下文（交接 `B-020`/`C-036`）。
- **C-002 对应**：2.1（5）+ 2.6（8）+ 2.8 的 Named/Display（2）+ 2.10
  的 Explode（1）= **16 covered 行**。

### 5.2 参考与验收

- **参考**：Onshape Help assemblies 2.1/2.6/2.8/2.10；C-002 16 行；
  ADR-MAP-12 §2.2（Occurrence/变换/Subassembly 边界）、§2.6（Group/
  Replicate/pattern/Named Positions/Display States/爆炸，契约草案，not-run）。
- **目标验收（未执行）**：
  1. 创建装配 Tab/Model/scope，插入同 `PartId` 多次得到不同、不复用的
     `OccurrenceId`/`OccurrencePath`；
  2. 变换/放置/Fix 状态可回读；保存/重开/undo/冷开不漂移；
  3. 插入/复制/删除/替换、Group/pattern/mirror、显示状态/Named
     Positions/爆炸可撤销；失败零写；
  4. 链接文档精确 pin version/config；update/repin 显式；无 head fallback；
  5. 不提供 Standard Content/Simulation 入口；不写第二套装配/undo 权威。
- **证据等级（目标）**：E0/E1 契约；E2 `B-150` 系列；E3 `C-050` 系列；
  未运行。

### 5.3 参数/DTO

- **候选/契约级字段**（ADR-MAP-12 §2.2，未冻结）：
  `OccurrenceId`、`OccurrencePath`、`PartRef{PartId}`、`SubassemblyRef`、
  `DocumentRef`/`WorkspaceRef`/`VersionRef`/`ConfigContext`、
  `RigidTransform`（旋转+平移，不含缩放/剪切）、`initialPlacement`、
  `suppressed`、`provenance`。
- **工具/状态**：Group 成员路径与相对变换；pattern seed/instanceIndex
  （仅显示元数据）；Named Position（DOF 值/placement seed + assembly
  revision/config）；Display State（可见性等投影状态）；Explode 步骤。
- **校验**：同一 `PartId` 可多次插入；`BodyRef` 不得冒充 `PartRef`；
  循环/缺失版本/错误 config/head fallback 拒绝；变换不接受缩放/剪切。
- **不新增 DTO**；新字段/schema ADR/CCB。

### 5.4 契约

- **C-C1**；**C-003f**；**C-006**（assembly/BOM）；ADR-MAP-12 §2.2/§2.6；
  ADR-MAP-03（PartId/OccurrenceId/RefScope）；C-002 明细。
- BIS 底座：PhysicalElement/GeometryPart/placement/
  PhysicalElementAssemblesElements 等公开基线；不得另造 occurrence 模型库。
- 无 assembly RPC/schema 冻结；新契约 ADR/CCB。

### 5.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无（C0 `—`） | 变换是应用层刚性 transform；无专属 native op |
| backend | `B-C6` → **`B-150`**（`B-150a..j`） | 装配 Tab/scope、occurrence/path、变换/放置、插入/复制/删除/替换、Group/pattern/mirror、显示状态/suppress/fix、Snap/Show Mates/Replicate、Named Positions、爆炸、链接引用更新 |
| UI | `C-C5` → **`C-050`**（`C-050a..d`） | 装配 Tab/树/实例选择、插入/移动/放置/Fix、工具 UI、Named/Display；`C-050e` 归 `ASM-INTERFERENCE`，不重复计入 |
| 合同/工具 | `C-003f`/`C-006` | 共享契约；开工前冻结/R2 另定 |

- **依赖**：`B-150a` → `B-150b` → `{B-150c..j}`；`B-150j` 依赖 `X-003`；
  `B-020` 依赖 `B-150`；`C-050a` → `C-050b..e`。
- **交接**：`ASM-CONTEXT-PS`/`ASM-VARTABLE`/`ASM-CONFIG` 三行走
  `B-020`/`C-036`，不在 `B-150`/`C-050` 双计。
- **NO-FINE-TASK**：条目级有任务；子项若无专属任务（如柔性子装配、
  多用户装配会话）→ `TBD / 待 WBS 归位`；柔性子装配/多用户不在本期。

### 5.6 solver

- **无 solver 任务**；不使用 NS-001/002/005/006/008。实例变换是刚性
  transform；Mate 求解归 `ASM-MATE`。不得把 placement 求解器做成第二套
  Mate/DOF 求解器。

### 5.7 身份 / 历史 / ports

- **身份**：每次插入分配新的、永不复用的 `OccurrenceId`；`OccurrencePath`
  是持久有序路径；显示名/树顺序/pattern instanceIndex/数组下标不是身份；
  同一 `PartId` 多实例不得合并身份。
- **历史**：装配不是 Part Studio 特征链，不使用 `historyPosition` 作为
  执行序；插入/变换/删除等构成命令流并由 undo 记录；`initialPlacement`/
  用户命令是设计事实，solver 求得的 placement 是派生 artifact（本项无
  solver），不回写为第二事实源。
- **ports**：插入引用 `PartRef`/`SubassemblyRef`/`OutputRef`；不复制
  Body/BRep；不新增第二几何 stream；`OutputRevision` 用于 pin/校验。
- **循环/路径**：父子循环、路径失效、版本缺失 fail-closed；不得重排后
  改指另一实例。

### 5.8 事务 / undo

- 插入/删除/替换/变换/Group/pattern/mirror/显示状态/Named Position/
  爆炸/链接 update 走标准事务；一次用户动作一个 undo 组；preview 零写；
  失败零写；无半成功。
- 读面（树/实例列表/质量/质心/过滤）不触发 rebuild/写事务、不分配 ID、
  不改 undo/changeset/ACL。
- 链接 update/repin 是显式命令；读不得隐式更新源/目标文档。

### 5.9 权限 / 审计

- 装配文档 ACL/写租约；跨文档插入需源文档读权限；更新 pin 需装配文档
  写权限，且不得绕过目标文档 ACL；ACTOR/租户归因进入 changeset/audit。
- 禁止服务账号直通用户路径；拒绝/失败可见；日志不含私有路径/密钥。

### 5.10 测试证据

- **E0/E1**：OccurrenceId/path/transform/`PartRef` parser；循环/版本缺失/
  config 错误；Group/pattern/Named/Display/Explode 契约。
- **E2**：`B-150` 系列 StandaloneDb + 隔离真栈；插入→变换→保存/重开→
  undo→update pin；失败零写；读零写。
- **E3**：`C-050a..d` 真栈 UI；计划 spec
  `e2e/c050-assembly-insert.spec.ts`；证据路径
  `docs/evidence/ui/C-050/`（计划）。
- **负例**：同 PartId 多实例身份不串、路径重排不改指、循环、无权限跨文档、
  head fallback、Standard Content/Simulation 入口不存在、无假成功。
- **性能**：`B-157a`（大装配规模）另计，不由本项冒充完成。
- **未运行**。

### 5.11 AI / HITL

- 后续 AI 只能复用同一装配工具/事务/`toolId`；插入/删除/替换/Group/
  pattern/update pin 等写操作需预览→确认→提交 + 审计；AI 不得静默
  repin/覆盖实例。
- 只读查询（树/实例/属性）需权限；本卷不实现 AI 入口/MCP schema。

### 5.12 许可

- 无新增内核许可；跨文档内容 ACL；Standard Content（D14）不提供库/插入
  入口；Simulation/动力学（D2）不提供入口；不接线 STEP/3D InterOp。
- D12：显示只走 iTwin WebGL；不做离线/DanQing/第二渲染管线。

### 5.13 版本 / default off

- 装配仍是 gated stub（公开基线：`canOpen:false`/`canWrite:false`/
  `not-implemented`；不是实现证据）；本项 default off；无产品启用。
- 新 assembly RPC/schema/typed tab 必须 ADR/CCB + shared→backend→web 同批；
  1.92 仍 Proposed；不以 C-002 `covered` 作为版本依据。

### 5.14 回滚

- flag off 后回到无装配产品能力；新 occurrence/状态记录 additive；旧文档
  只读；无静默 downgrade；迁移需旧 fixture/dry-run/verify/backup/checkpoint。
- 链接 update 可回退到旧 pin（显式命令）；不自动 head fallback；
  显示状态/Named Position 回滚不得把旧变换当 current solver 结果。

### 5.15 开放决策

1. occurrence 身份/path 语义；`OccurrenceId` 分配者与 BIS 元素结构。
2. 局部/世界变换、Fix 状态、grounded occurrence 语义；柔性子装配是否/
   何时支持。
3. Group/pattern/mirror/Replicate 的身份与 instanceIndex 元数据边界。
4. Named Positions/Display States/Explode 的持久化模型与 undo 组。
5. 链接文档版本 pin/update/repin、跨文档 ACL 与 X-003 Hub API 口径。
6. Standard Content（D14）/Simulation（D2）排除的最终确认；不得出现入口。
7. `ASM-CONTEXT-PS`/`ASM-VARTABLE`/`ASM-CONFIG` 交接 `B-020`/`C-036`
   的任务边界与验收归属。
8. 大装配性能 `B-157a` 的门槛/测量方法（P-16 未校准）。
9. 装配 typed Tab/Model 在 BIS 中的 schema/迁移与旧文档兼容。

---

## 6. `ASM-MATE` — Mate / Relations（10 类 + 4 类）

### 6.1 状态与范围

- **状态**：C-C0 `ASM/assembly`，catalog-only → 本卷 Draft/Proposed；
  **未批准、未实现、未验收、未发布**；有效范围候选。
- **范围**：Mate Connector、10 类 Mate（Fastened、Revolute、Slider、
  Planar、Cylindrical、Pin Slot、Ball、Parallel、Tangent、Width）与
  4 类 Relations（Gear、Rack and Pinion、Screw、Linear）；3D
  SolverCore 求解、DOF/冗余/冲突/收敛诊断；偏移/限制/翻转；确定性。
- **非目标**：Simulation/运动学/动力学/碰撞物理；Standard Content（D14）；
  柔性子装配；第二套 2D 草图 IR；内核专有 handle 进入 shared。
- **C-002 对应**：2.4（2）+ 2.5（10）+ 2.7（5）= **17 covered 行**。

### 6.2 参考与验收

- **参考**：Onshape Help assemblies 2.4/2.5/2.7；C-002 17 行；ADR-MAP-12
  §2.4（MateDefinition/DOF/Relations，契约草案）、§2.5（solver-neutral
  3D IR/确定性/诊断）；ADR-MAP-12 §7（Simulation/碰撞/动力学不宣称）。
- **目标验收（未执行）**：
  1. 10 类 Mate 逐类 DOF/offset/limits/翻转；4 类 Relations 逐类
     ratio/pitch/方向/量纲；
  2. 同一 occurrence pair 至多一个 active mate；重复拒绝；
  3. Tangent 无 connector、奇异/多接触 fail-closed；Width 恰为 2 残余
     DOF、Tab/Width 角色/基数正确；Tangent/Width 不得参与 Relations
     （`relationEligible:false`）；
  4. under/over/failed/unsupported 不得伪装 `ok:true`；逐 mate/relation
     诊断；limit 越界不得静默 clamp；
  5. 相同确定性键重放相同 canonical result/hash（跨后端只要求
     conformance，不要求同 hash）；
  6. stale base 零写；solver 失败零写；undo 整组；冷开可回读。
- **证据等级（目标）**：E1+E2 SolverCore conformance（`NS-008`）；E2
  后端（`B-151..B-154`）；E3 真栈 UI（`C-051`）；未运行。

### 6.3 参数/DTO

- **契约级 DTO（ADR-MAP-12 草案，未冻结）**：`MateDefinition`、
  `MateEndpoint`、`MateLimit`、`RelationDefinition`、`DofSet`、
  `MateSolveRequest`/`MateSolveResult`、`OccurrencePath`、
  `MateConnectorRef`、`RigidTransform`、`CoordSystem`。
- **参数语义**：offset 带长度/角度量纲；limits 只作用于该类型存在的
  DOF；min>max/单位错误/未知 DOF 拒绝；`limitsState` 设计开关；求解结果
  报 `inactive|atMin|atMax|violated`；不静默 clamp。
- **Relations**：只耦合已存在 mate 的 DOF；gear/rack/screw/linear 的
  ratio/pitch/方向/量纲/环路/冗余校验；不创建新 occurrence。
- **边界**：IR 只含稳定 ID/刚性变换/CoordSystem/DOF/单位/求解器中立
  接触几何/种子；SLVS handle、ACIS entity pointer、ECInstanceId、后端
  workplane 不得越过 shared 契约。
- **不新增 DTO**；契约冻结 ADR/CCB。

### 6.4 契约

- **C-C1**；**C-003f**；**C-005**（Mate IR/SolverCore wire）；
  **ADR-MAP-12**（Owner approved 契约草案；验收 not-run）；
  **X-006**（SolverCore 接口/后端/自研替换）；C-002 明细。
- 2D 草图 IR 不得复用为 3D Mate IR；Assembly 是独立 typed tab，不是
  Part Studio 特征图。

### 6.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无（C0 `—`） | Mate 求解是 SolverCore N-C6，不是几何内核 op |
| solver | `N-C6` → **`NS-001`/`NS-002`/`NS-005`/`NS-006`/`NS-008`** | 接口架构/op 协议/3D 后端/3D 语料与 conformance；交付 `NS-009`；自研 `NS-010..NS-012` 不阻塞过渡后端 |
| backend | `B-C6` → **`B-151`..`B-154`** | `B-151`（IR/3D/DOF；`B-151a/b/c`）、`B-152`（Mate 1；`B-152a/b`）、`B-153`（Mate 2；`B-153a/b`）、`B-154`（Relations；`B-154a/b`）；`B-003` 3D smoke |
| UI | `C-C5` → **`C-051`**（`C-051a/b`） | Mate 对话框/连接器/偏移/限制；10 类 Mate + 4 类 Relations 表单/预览/诊断 |
| 合同/工具 | `C-005`/`C-003f` | Mate IR/SolverCore wire；开工前 ADR/冻结 |

- **10 类逐类落点**：`B-152a` = Fastened/Revolute/Slider/Cylindrical/
  Ball；`B-153a` = Planar/Pin Slot/Tangent/Width/Parallel。
- **4 类 Relations 落点**：`B-154a` = Gear/Rack and Pinion/Screw/Linear。
- **交叉闭环**：`B-157`/`B-157a` 只承担闭环/性能（含大装配规模），不
  替代 Mate/Relations 的功能验收。
- **NO-FINE-TASK**：条目级有任务；若出现未列入 WBS 的后端（如新增
  SolveSpace 3D 评估）必须先补 WBS，不得借用 `NS-005/006` 冒充。

### 6.6 solver（本卷重点）

- **接口/协议**：`NS-001`（`ConstraintSolver.h` + `SketchSolver.h`/
  `MateSolver.h`）、`NS-002`（op 协议/版本/gate/握手）。
- **3D 后端**：`NS-005`（OndselSolver）、`NS-006`（Ansatz 候选）；
  `NS-008`（3D 语料/benchmark/conformance）；`NS-009`（交付/握手/
  provenance）。
- **自研/差分**：`NS-010`（2D）、`NS-011`（3D）、`NS-012`（差分）；
  不阻塞过渡后端，但不得宣称自研已可用。
- **确定性**：canonical IR/assemblyRevision/config/queryResolutionDigest/
  seedPlacements/draggedSet/solverId+version/abiVersion/seed/tolerances/
  budget 组成确定性键；同一键重放同一规范化解/hash；跨后端只要求
  conformance。
- **进程边界**：独立 3D mate-solver 子系统/版本化 C ABI/单 owner thread/
  有界队列/backpressure/cancel/soft deadline/watchdog/crash receipt；
  不并入 2D Slvs worker 或通用 GS worker。
- **许可**：OndselSolver/Ansatz 许可证需 Legal/许可核查；GPL backend 仅
  纯云 SaaS 姿态；不得进 on-prem；玄机约束求解器是未来可替换后端，不是本卷宣称的
  可用实现。

### 6.7 身份 / 历史 / ports

- **身份**：`mateId`/`relationId` 持久；`definitionVersion`；端点 =
  occurrence-qualified `MateConnectorRef` 或（Tangent 专用）几何
  `QuerySpec`；`expectedOutputRevision` 校验；禁止 head fallback。
- **历史**：Mate/Relation 是装配关系记录，不是 Part Studio Feature list
  行；不占 `historyPosition`；求解 placement 是带 revision/validity 的
  派生 artifact，不回写为第二事实源。
- **ports**：消费 `OccurrencePath`/connector/`OutputRef`/
  `OutputRevision`；不新增第二几何 stream；IR 不携带 kernel handle。
- **失效**：0/1/>1 端点/connector/query fail-closed；stale/ambiguous/
  unsupported 明确；不得 nearest 重选或猜测接触侧。

### 6.8 事务 / undo

- 创建/编辑/删除 Mate/Relation、offset/limits/翻转、求解提交走标准事务；
  一次动作一个 undo 组；preview 零写；stale base/求解失败零写；无半成功。
- `B-014` 的 EditTxn/CommandJournal/receipt 语义复用；不得第二套 undo
  权威；求解结果写入前必须重查 sourceToken/config/digest。
- 读/求解预览不触发设计写事务；不得把 last-healthy 当 current 写回。

### 6.9 权限 / 审计

- 装配文档 ACL/写租约；solver worker 不持 briefcase、不回调文档会话、
  不读可变 head；ACTOR/租户归因进入 audit/receipt；拒绝/失败可见。
- 禁止服务账号直通用户路径；AI actor 归因真实；日志不含私有路径/密钥/
  kernel 专有证据。

### 6.10 测试证据

- **E1+E2**：`NS-001/002/005/006/008` conformance/真实后端；DOF/冗余/
  冲突/收敛/多解/确定性；10 类 Mate + 4 类 Relations 逐类 fixture。
- **E2**：`B-151..B-154` StandaloneDb + 隔离真栈；persist/readback/undo/
  冷开；stale 零写；solver 失败零写。
- **E3**：`C-051a/b` 真栈 UI；计划 spec
  `e2e/c051-assembly-mate.spec.ts`；证据路径
  `docs/evidence/ui/C-051/`（计划）。
- **负例**：重复 active mate、Tangent/Width relation、非法 DOF/limits/
  单位、over/under/failed/unsupported、非平行 Width、奇异/多接触、
  Standard Content/Simulation 入口不存在。
- **未运行**：未执行任何测试/真栈/benchmark。

### 6.11 AI / HITL

- 后续 AI 复用同一 Mate 工具/事务/`toolId`；创建/修改/删除/求解提交
  需预览→确认→提交 + 审计；冲突/失败必须展示，不得自动接受或隐藏。
- 只读查询（DOF/诊断）需权限；本卷不实现 AI 入口/MCP schema。

### 6.12 许可

- SolverCore 后端（OndselSolver/Ansatz）许可证必须经 Legal/许可矩阵
  核查；GPL 仅纯云 SaaS，不得 on-prem 打包；不得引入未授权代码。
- ACIS 仅 Modeler+Polyhedra；STEP/3D InterOp/healing blocked；D12 只走
  iTwin WebGL。

### 6.13 版本 / default off

- 本项 default off/gated；无装配/Mate 产品启用；新 Mate IR/ABI/RPC/
  schema 必须 ADR/CCB + 版本化 C ABI + shared→backend→web 同批；
  1.92 Proposed；不以 C-002 `covered`/AIRR-ASSEMBLY-MATE-01 Draft 作为
  实现依据。

### 6.14 回滚

- flag off 后回到无 Mate 求解；新 mate/relation 记录 additive；旧文档
  只读；不静默 downgrade。
- 可 pin 旧 solver/ABI 并读旧有效 artifact；新 IR 不支持旧 reader 时停止
  新写、保留只读；升级必须显式 re-solve/revalidate；保留旧 envelope。
- stale/config 变更时拒绝且零写；worker 崩溃只终止该请求并标 fault；
  last-healthy 不作为 current。

### 6.15 开放决策

1. Mate IR 持久化位置/版本；connector/endpoint 的持久 ID。
2. 3D 过渡后端选择（OndselSolver/Ansatz；Evaluate SolveSpace 需新增
   任务）与自研替换时点。
3. 装配 typed Tab/Model 的 BIS 结构；Mate/Relation 是否作为关系记录或
   feature 行。
4. 确定性/多解/欠定策略；跨后端 conformance 语料与 benchmark。
5. DOF/冗余/冲突/limitContactState 的公开诊断 schema；UI 展示。
6. Tangent/Width 的奇异/多接触/分支切换；`relationEligible:false` 的
   强制实现。
7. Flexible subassembly/碰撞动力学/物理仿真明确 out-of-scope；不得提供
   入口。
8. Standard Content（D14）排除；BOM/干涉不混入 Mate 求解。
9. `B-157a` 性能门槛与 P-16 校准；大装配规模证据。
10. 许可矩阵/Legal 对 Ondsel/Ansatz/其他后端的结论与 on-prem 边界。

---

## 7. `ASM-BOM` — BOM

### 7.1 状态与范围

- **状态**：C-C0 `ASM/assembly`，catalog-only → 本卷 Draft/Proposed；
  **未批准、未实现、未验收、未发布**；有效范围候选。
- **范围**：BOM 结构（Structured/Flattened）、子装配行为、数量/属性/
  导出/模板；非几何 items/缺失料号/局部抑制/全局排除；BOM 是只读派生
  投影。
- **非目标**：PDM/Release（`PDM-RELEASE` out-of-scope）；Standard
  Content（D14）；第二张 BOM 事实表；渲染 body 数替代 occurrence 数；
  STEP/3D InterOp 导出。
- **C-002 对应**：2.3（4 rows：BOM, BOM-TABLE, BOM-FORMAT, BOM-TEMPLATE）
  = **4 covered 行**。

### 7.2 参考与验收

- **参考**：Onshape Help assemblies 2.3；C-002 4 行；ADR-MAP-12 §2.6
  （BOM 只读投影/quantity/suppressed/excluded）；ADR-MAP-14 §2.4
  （BOM-ready 字段/MaterialRef/valid revision）。
- **目标验收（未执行）**：
  1. 按 `PartId`/配置/版本/occurrence 树汇总；quantity 来自有效
     occurrence count，不用渲染 body 数/pattern 下标；
  2. 最小字段：part number/name/description/material ref/quantity/
     revision；配置解析；valid `OutputRef/outputRevision`；
  3. stale/faulted/ambiguous/unsupported 阻断受影响行与聚合，不写 0/
     不静默漏行；last-healthy 只作诊断，不得冒充 current；
  4. 非几何 items/缺失料号/局部抑制/全局排除规则明确；表格式/模板可
     回读；导出受限；
  5. 读零写；不触发 rebuild；无 PDM/Release 工作流。
- **证据等级（目标）**：E0/E1 契约；E2 `B-155` 系列；E3 `C-052` 系列；
  未运行。

### 7.3 参数/DTO

- **候选字段（ADR-MAP-14 §2.4，未冻结）**：part number、name、
  description、`MaterialRef{libraryId,version,materialId}`、quantity、
  revision（PDM-owned 只读投影，未来域）、`ConfigContext`、
  `OutputRef/outputRevision`、suppression/exclusion 标记。
- **BOM 读模型**：structured/flattened 视图、列/排序/模板、非几何
  items、缺失料号；模板/格式 DTO 未冻结。
- **校验**：quantity 只从有效 occurrence count；composite 默认一件；
  子装配展开/抑制/排除规则显式；未知高版本 fail-closed；material 未解析
  阻断质量/BOM 行。
- **不新增 DTO**；BOM schema/模板 ADR/CCB。

### 7.4 契约

- **C-C1**；**C-003f**；**C-006**（assembly/BOM）；ADR-MAP-12 §2.6；
  ADR-MAP-14 §2.4。
- BOM 不是第二事实源；不新增 PDM/Release 契约；revision 只读且归
  未来 PDM 域（本卷不实现）。

### 7.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无（C0 `—`） | BOM 是派生读模型；无 native op |
| backend | `B-C6` → **`B-155`**（`B-155a/b`） | BOM 结构/数量/属性/导出；表/格式/模板；非几何 items/缺失料号/局部抑制/全局排除 |
| UI | `C-C5` → **`C-052`**（`C-052a/b`） | BOM 面板/导出；表/格式/模板；`C-052c`（求解状态/冲突）与 `C-052d`（爆炸）是相邻交叉项，不作为 BOM 验收 |
| 合同/工具 | `C-006`/`C-003f` | 契约；不派 PDM/Release 任务 |

- **依赖**：`B-155a` → `B-155b`；`B-155` 依赖 `B-150`；`C-052a` →
  `C-052b/d`；`C-052c` 依赖 `B-151c`。
- **NO-FINE-TASK**：条目级有任务；**BOM 导出格式/模板内容**若无专属
  细任务，标 `TBD / 待 WBS 归位`；不得用 `B-155` 冒充 PDM/导出已验收。

### 7.6 solver

- **无 solver 任务**；不使用 3D NS。quantity/结构来自 occurrence 和
  配置，不由 Mate 求解器决定；solver 状态只作为相邻 UI 诊断
  （`C-052c`），不是 BOM 数据源。

### 7.7 身份 / 历史 / ports

- **身份**：BOM 行无独立设计身份；按 `PartId`/occurrence path/配置/版本
  汇总；`instanceIndex` 仅元数据；composite 默认一个 `PartId`。
- **历史**：BOM 是只读投影，不占 `historyPosition`；revision 是未来
  PDM 只读投影，本卷不写；不建第二张 BOM 事实表。
- **ports**：消费 occurrence/`OutputRef`/`OutputRevision`/`ConfigContext`；
  不写几何；不把渲染 artifact 当 BOM 数量来源。

### 7.8 事务 / undo

- BOM 读取/展开/格式化不触发设计写事务；表格式/模板若持久化，属查看
  状态或配置写入，走标准事务并可 undo（边界开放）。
- 不写几何/BIS 设计事实；不因 BOM 读取分配 ID/改 revision/undo/ACL。
- 导出不得隐式 rebuild 或写 changeset。

### 7.9 权限 / 审计

- 读 BOM 需装配/零件读权限；导出需显式权限；ACTOR/租户归因；拒绝/
  失败可见；日志不含私有路径/密钥。
- 无 PDM 发布权限/审计流程；Hub ACL 不等于 PDM Release。

### 7.10 测试证据

- **E0/E1**：BOM 汇总/quantity/抑制/排除/配置/模板契约；未知高版本
  fail-closed。
- **E2**：`B-155a/b` StandaloneDb + 隔离真栈；结构/数量/属性/导出/
  模板；stale/faulted 阻断；读零写。
- **E3**：`C-052a/b` 真栈 UI；计划 spec
  `e2e/c052-assembly-bom.spec.ts`；证据路径
  `docs/evidence/ui/C-052/`（计划）。
- **负例**：missing part number、非几何 item、stale output、faulted
  config、material 未解析、Standard Content 不出现、无 PDM/Release
  入口、读零写。
- **未运行**。

### 7.11 AI / HITL

- AI 只读查询 BOM（按权限）可复用同一读契约；不得触发发布/PDM/导出
  工作流；若未来 AI 写 BOM 模板/配置，必须预览→确认→提交 + 审计。
- 本卷不实现 AI/BOM 工具；X-007 MCP schema 未冻结。

### 7.12 许可

- 材料库/材质引用许可按 ADR-MAP-14 另定；Standard Content（D14）排除；
  STEP/3D InterOp 导出 blocked；不得用 BOM 导出绕过许可。
- D12：显示只走 iTwin WebGL；BOM 不是渲染管线。

### 7.13 版本 / default off

- BOM default off/gated；无产品启用；新 BOM schema/模板/RPC 必须
  ADR/CCB + shared→backend→web 同批；1.92 Proposed；不以 C-002
  `covered` 作为版本依据。

### 7.14 回滚

- flag off 后不显示/不导出 BOM；无新增设计数据；若模板/配置持久化，
  additive + 版本化；旧文档只读；无 downgrade。
- 不涉及 PDM/Release 回滚；不宣称发布。

### 7.15 开放决策

1. BOM 列/格式/模板 schema；导出格式与许可。
2. 非几何 item/缺失料号/part number 分配规则（PDM 未来域）。
3. 局部抑制/全局排除/子装配展开/composite 计数规则。
4. ConfigContext/occurrence/pattern 与 BOM 行聚合的精确语义。
5. revision 只读投影的 PDM 归属；本卷不实现 PDM。
6. `C-052c/d` 与 BOM 的 UI 任务边界；不得把求解/爆炸算作 BOM 验收。
7. 大装配 BOM 性能（`B-157a`/P-16）与导出规模限制。
8. Standard Content 排除（D14）与 BOM 中标准件需求的最终边界。

---

## 8. `ASM-INTERFERENCE` — 干涉/间隙

### 8.1 状态与范围

- **状态**：C-C0 `ASM/assembly`，catalog-only → 本卷 Draft/Proposed；
  **未批准、未实现、未验收、未发布**；有效范围候选。
- **范围**：装配干涉/间隙检测与测量（静态几何）；已知案例可复现；
  报告 pair/体积/最小距离/穿透；读面零写。
- **非目标**：Simulation/运动学/动力学/碰撞物理（D2）；自动修复；PDM/
  Release；Standard Content。
- **C-002 对应**：D11 `Interference/Clearance` = **1 covered 行**。

### 8.2 参考与验收

- **参考**：C-002 `ASM-INTERFERENCE`（D11）；Onshape Help assemblies
  干涉/间隙语义；C-C0 验收“干涉/间隙 e2e”；ADR-MAP-12 §7（碰撞/干涉
  not-in-scope 的边界需裁决）。
- **目标验收（未执行）**：
  1. 对有效 occurrence/`OutputRef/outputRevision` 执行静态干涉/间隙；
  2. 已知案例可复现；报告 pair/体积/距离/容差；接触 vs 干涉可区分；
  3. 失效/不支持/超过阈值结构化诊断；不假成功；
  4. 读面零写；无 Simulation/动力学入口；
  5. 大装配性能按 `B-157a`/P-16 另测，不以单案例冒充。
- **证据等级（目标）**：E1+E2 `N-124`；E2 `B-156a`；E3 `C-050e`；
  未运行。

### 8.3 参数/DTO

- **候选字段（未冻结）**：`InterferenceRequest`（occurrence/query 集、
  容差、是否含间隙、最大报告数）、`InterferencePair`（A/B
  occurrencePath、体积/最小距离/接触状态）、`ClearanceResult`、
  `source`/`OutputRevision`、`validity`。
- 干涉/间隙阈值、单位、容差必须显式；不得用渲染网格/截图像素做精确
  测量；不得新增 kernel handle 到 shared。
- **不新增 DTO**；新 schema ADR/CCB。

### 8.4 契约

- C-C0 contract 为 `—`（无 contract 映射）；C-002 行存在；kernel
  `N-C4` → `N-124`（Query）。
- **无 contract 细任务**：在逐项 AIRR/ADR 前必须归位（`NO-FINE-TASK`
  针对 contract 子项，不得编造 C ID）；与 ADR-MAP-12 §7 的 not-in-scope
  表述需要 Owner/ARB 任务级裁决（静态干涉 ≠ 动力学）。
- 不新增第二套 query/selection 契约；Query 代数复用 ADR-MAP-06/17/18
  （按目录引用，契约草案）。

### 8.5 kernel / backend / UI 任务

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | `N-C4` → **`N-124`** | Query（faces/edges/vertices/point-in-body/ray）；干涉/间隙的几何查询基础 |
| backend | `B-C6` → **`B-156`**（`B-156a`） | 干涉/间隙/测量；依赖 `B-150`/`N-124` |
| UI | `C-C5` → **`C-050e`** | 干涉/间隙/测量 UI；依赖 `C-050a`/`B-156a` |
| 合同/工具 | **NO-FINE-TASK（contract 子项）** | C0 无 contract 映射；条目级仍有 `N-124`/`B-156a`/`C-050e`；开工前需 ADR/归位，不得虚构任务 |

- **交叉**：`B-157a` 只承担闭环/性能；`C-050e` 归本项，不重复计入
  `ASM-INSTANCE` 的 UI 完成。
- 不派 Simulation/动力学任务；不新增物理引擎依赖。

### 8.6 solver

- **无 solver 任务**；不使用 3D NS-001/002/005/006/008。干涉/间隙是
  几何 Query/测量，不是 Mate 求解、不是碰撞动力学。不得把结果写回
  placement 或当作 solver 的 current 解。

### 8.7 身份 / 历史 / ports

- 分析结果是临时/派生报告；默认无设计身份；若保存报告，需新的版本化
  记录（开放决策），绑定 occurrence path/`OutputRef`/`OutputRevision`/
  配置/validity。
- 不占 `historyPosition`；不写几何/params；读零写。
- 结果不作为 BOM/质量/placement 事实源；不跨 iteration 静默复用过期
  结果。

### 8.8 事务 / undo

- 默认只读分析，不产生设计写事务；若保存报告/视图状态，走标准事务并
  可 undo；preview 零写；失败零写。
- 不得因“检查”触发 rebuild/写 changeset/分配 ID；不得自动修复/自动
  移动 occurrence。
- 无假成功：不支持/超时/部分结果必须显式。

### 8.9 权限 / 审计

- 需要装配/零件读权限；测量/导出结果按 ACL；ACTOR/租户归因（若保存/
  导出）；拒绝/失败可见；日志不含私有路径/密钥。
- 无 Simulation 权限/入口；不提供物理求解服务。

### 8.10 测试证据

- **E1+E2**：`N-124` query conformance；valid/stale/unsupported。
- **E2**：`B-156a` 已知案例（穿透/接触/间隙/多体）；容差/阈值；失败
  零写；读零写；大装配性能 `B-157a` 另测。
- **E3**：`C-050e` 真栈 UI；计划 spec 归入
  `e2e/c050-assembly-insert.spec.ts` 的 C-050 系列与
  `docs/evidence/ui/C-050/`（计划；没有独立冻结 spec）。
- **负例**：接触≠干涉、容差边界、stale revision、缺失 occurrence、
  Standard Content/Simulation 不出现、无自动修复。
- **未运行**。

### 8.11 AI / HITL

- AI 只读调用干涉/间隙分析需权限；不得自动修复/移动/删除 occurrence；
  若未来 AI 写报告/视图，走预览→确认→提交 + 审计。
- 本卷不实现 AI 入口；不得把干涉结果当作 Simulation/动力学结论。

### 8.12 许可

- `N-124` 的 Query/几何能力按 N 许可矩阵核查；不得为干涉引入未授权
  ACIS/STEP/3D InterOp/healing；不引入物理引擎/求解器。
- D12：显示只走 iTwin WebGL；结果高亮是投影，不是第二渲染管线。

### 8.13 版本 / default off

- default off/gated；无产品启用；新 DTO/RPC/schema ADR/CCB + 同批；
  1.92 Proposed；不以 C-002 `covered` 作为版本依据。
- 不提供 Simulation/动力学版本/入口。

### 8.14 回滚

- flag off 后无干涉/间隙入口；无设计数据；若保存报告，记录 additive/
  版本化；旧文档只读；无 downgrade。
- 不回写 placement/几何；分析结果过期即失效，不静默复用。

### 8.15 开放决策

1. 干涉/间隙定义、阈值、容差、接触 vs 穿透语义。
2. `B-156a` 的报告 schema/是否保存/版本化；无 contract 任务的归位。
3. 与 ADR-MAP-12 §7“碰撞/干涉 not-in-scope”表述的边界：静态几何
   干涉 vs 动力学碰撞，需 Owner/ARB 明确。
4. 大装配性能/并行/取消/最大报告数；`B-157a`/P-16 门槛。
5. 测量口径（最小距离/体积/面片 vs 精确几何）；不得用渲染网格。
6. 与 `ASM-BOM`/`ASM-MATE` 的边界：干涉不改变 BOM/placement。
7. 是否允许 AI 只读调用；写报告/HITL 级别。
8. Standard Content/Simulation 排除的最终确认。

---

## 9. `DRAWING` — Disposition AIRR（deferred）

> **处置：deferred。无任务、无实现、无验收、无版本。本项不进入 AIRR
> 实现队列；以下只是处置记录（Disposition AIRR），不是 Drawing 能力
> AIRR。**

### 9.1 状态与范围

- **状态**：C-C0 `OTHER/drawing`，`scope=deferred`（JSON
  `evidenceStatus=deferred`）；依据 D2/D11 #7；**NO-FINE-TASK**。
- **范围**：本轮不提供 Drawing/工程图产品能力；不做 Drawing UI/服务/
  投影/导出。
- **边界**：ADR-MAP-14 仅定义有限的 Drawing typed tab/PMI 锚点/钉版/
  `Tolerance` 契约（Draft/not-run），**不等于 Drawing 产品实现**；不
  宣称 HLR/自动视图/工程图表格/GD&T/PDF/DWG/DXF。
- **非目标**：Drawing 视图生成、HLR、section hatch、详图/断裂、DWT/
  DWG/DXF/PDF 导出、DrawingService、PDM/Release。

### 9.2 参考与验收

- **参考**：D2、D11 #7；C-C0 `deferred`；ADR-MAP-14 §2.5/§7；
  ADR-G0-08（工程图/PDM 边界，按目录引用）。
- **验收**：**N/A（deferred）**；无 e2e、无功能验收、无证据等级。
- 不采集 Drawing live 证据作为实现门；若采集，仅记录边界。

### 9.3 参数/DTO

- **N/A**。若未来重开，需定义 Drawing typed tab/definition、精确
  `OutputRef/outputRevision`/workspace version/`ConfigContext` 钉版、
  `Tolerance`（共享 DTO）、PMI 锚点；不得用 head fallback/名称解析。
- 本卷不新增任何 Drawing DTO。

### 9.4 契约

- **N/A**；无 Drawing contract 任务。ADR-MAP-14 的有限 typed tab/PMI
  锚点契约不构成本项实现授权。

### 9.5 kernel / backend / UI 任务

- **NO-FINE-TASK**；不派 B/C/N/NS 任务；不新增 Drawing UI/服务/投影/
  导出；不得把 MBD（`B-132`/`C-048`）当作 Drawing 实现。

### 9.6 solver

- **N/A**；无 solver 任务。

### 9.7 身份 / 历史 / ports

- **N/A**。若未来重开：Drawing 是独立 typed tab/definition，版本化，
  精确 pin 源 `OutputRef/outputRevision`/version/config；不允许 live
  head/名称解析；不占 Part Studio feature history。

### 9.8 事务 / undo

- **N/A**；无 Drawing 写路径。未来不得为只读显示增加隐式模型写事务。

### 9.9 权限 / 审计

- **N/A**；无 Drawing 服务/权限模型。

### 9.10 测试证据

- **N/A**；无 e2e/视觉/性能测试；不伪造证据。

### 9.11 AI / HITL

- **不提供 AI 入口**；不得用视口截图/facet silhouette 冒充 Drawing；
  未来若重开，AI 生成图纸/标注需独立 AIRR/ADR + HITL。

### 9.12 许可

- 若未来重开：DWT/DWG/DXF/PDF、HLR、STEP/3D InterOp 等格式/能力需
  Legal 与 ADR；当前 blocked/deferred；不得接线。
- D12：只走 iTwin WebGL；不做离线渲染/截图冒充工程图。

### 9.13 版本 / default off

- **无版本/无 flag**；不暴露入口；不在本期产品默认中出现；不宣称
  Drawing 能力。

### 9.14 回滚

- **N/A**；无实现/无数据/无迁移。

### 9.15 开放决策（含重开条件）

**重开条件**

1. Owner 对 D2/D11 #7 的重新裁决（书面）。
2. 独立 Drawing ADR：typed tab/definition、钉版、`Tolerance`、PMI
   锚点、无 head fallback。
3. HLR/精确投影 spike 与内核能力结论；不得用 facet/截图替代。
4. 格式（DWT/DWG/DXF/PDF）与 HLR 的 Legal/许可结论。
5. 完整 AIRR（P-13 十项）+ 真栈 E2/E3 + 视觉基线；另立版本/门。
6. 不与 PDM/Release 混同；不改变本期 Gate。

**开放决策**

1. 何时/是否重开；产品域归属（DrawingService vs 其他）。
2. HLR/自动视图/表格/导出范围与格式许可。
3. Drawing 与 MBD/PMI 的锚点/公差/只读显示边界。
4. 钉版/版本/ConfigContext/ACL 与 Hub X-003。
5. 是否允许任何只读显示；若允许，必须证明无隐式写事务。
6. 防止“截图/facet silhouette 冒充工程图”的验收负例。

**本项结论：deferred；无任务；不得宣称 Drawing 已实现/已支持。**

---

## 10. `FEATURESCRIPT` — Disposition AIRR（excluded）

> **处置：excluded（D11 #6）。无任务、无实现、无验收、无版本。本项
> 不进入 AIRR 实现队列；以下只是处置记录（Disposition AIRR）。**

### 10.1 状态与范围

- **状态**：C-C0 `OTHER/featurescript`，`scope=excluded`（JSON
  `evidenceStatus=excluded`）；依据 D11 #6；**NO-FINE-TASK**。
- **范围**：FeatureScript/Custom Features/Custom Tables/Feature Studio/
  沙箱/发布/链接全部不实现。
- **边界**：内置特征/表不受影响；不提供自定义特征入口或第二套建模 API；
  不以 gated/占位冒充 1:1。
- **非目标**：FeatureScript 运行时/解析/执行/沙箱/IDE/自定义表/跨文档
  发布/企业工具栏/供应链。

### 10.2 参考与验收

- **参考**：D11 #6；C-C0 `excluded`；AIRR-P2-F17 FeatureScript 边界
  （Draft/Pending；建议 out-of-scope）。
- **验收**：**N/A（excluded）**；无功能验收、无 e2e、无证据等级。
- 只验证边界：入口不存在/不假成功；未知自定义特征/表 fail-closed/
  只读诊断；内置特征/表不受影响（未来若遇到，仍非本卷实现）。

### 10.3 参数/DTO

- **N/A**；不新增 FeatureScript 类型/表/链接 schema。

### 10.4 契约

- **N/A**；无 contract 任务；不新增 MCP/工具 schema。

### 10.5 kernel / backend / UI 任务

- **NO-FINE-TASK**；不派 B/C/N/NS 任务；不新增 Feature Studio/
  Custom Features/Custom Tables 入口；不引入第三方脚本运行时。

### 10.6 solver

- **N/A**；无 solver 任务。

### 10.7 身份 / 历史 / ports

- **N/A**；不新增图标/自定义特征身份/表身份；不得把自定义特征/表
  塞入 Feature list 或 ports。

### 10.8 事务 / undo

- **N/A**；不执行自定义代码，无自定义事务/undo。

### 10.9 权限 / 审计

- **N/A**；无 FeatureScript 权限/审计模型；不得以“开发模式”绕过。

### 10.10 测试证据

- **N/A**；无实现测试。若未来遇到未知自定义特征/表，只做只读诊断/
  fail-closed 边界测试。

### 10.11 AI / HITL

- **不提供 AI 入口**；不注册自定义工具/MCP 工具；不得用 AI 生成/执行
  FeatureScript；不得绕过沙箱/许可/HITL。

### 10.12 许可

- 不引入第三方脚本引擎/运行时；未来若重开，需独立 Legal/安全/供应链
  评审（任意代码执行、沙箱、发布）。

### 10.13 版本 / default off

- **无版本/无 flag**；不暴露入口；不宣称 FeatureScript/Custom Features/
  Custom Tables 能力；不以占位/gated 入口冒充。

### 10.14 回滚

- **N/A**；无实现/无数据/无迁移。

### 10.15 开放决策（含重开条件）

**重开条件**

1. Owner/ARB 批准的新 ADR（运行时/沙箱/安全/资源/权限）。
2. 独立 Legal/安全评审（任意代码执行/供应链/发布）。
3. 沙箱边界：无网络/无文档外访问/CPU/内存/时间限制/终止/逃逸测试。
4. 版本/发布/链接/撤销/审计模型。
5. 真栈 e2e/恶意特征/资源耗尽/逃逸测试。
6. 不改变本期 Gate/Stage/Release；不提供第二套建模 API。

**开放决策**

1. 未来是否重开；Phase 1 是否显示 disabled/out-of-scope 入口还是隐藏。
2. 遇到未知自定义特征/表的只读诊断/导出行为。
3. 自定义表与 MBD/表格/材料的关系（当前不实现）。
4. 供应链/许可/沙箱方案；无第三阶段承诺。

**本项结论：excluded；无任务；不得宣称 FeatureScript 已实现/已支持。**

---

## 11. `PDM-RELEASE` — Disposition AIRR（out-of-scope）

> **处置：out-of-scope（D2）。无任务、无实现、无验收、无版本。本项不
> 进入 AIRR 实现队列；以下只是处置记录（Disposition AIRR）。**

### 11.1 状态与范围

- **状态**：C-C0 `OTHER/pdm`，`scope=out-of-scope`（JSON
  `evidenceStatus=out-of-scope`）；依据 D2；**NO-FINE-TASK**。
- **范围**：本期不实现、不宣称 PDM/Release 工作流；PDM 属未来产品域。
- **边界**：Hub 文档/版本/checkpoint 能力不等于 PDM/Release 产品能力；
  BOM 的 revision 只读字段不构成 PDM 实现。
- **非目标**：PDM 数据模型、发布流程、审批、基线、变更单、BOM release、
  导出/归档、企业级权限。

### 11.2 参考与验收

- **参考**：D2；C-C0 `out-of-scope`；ADR-G0-08（装配/工程图/PDM 边界）；
  ADR-MAP-14 §2.4（revision 为 PDM-owned 只读投影）。
- **验收**：**N/A（out-of-scope）**；无功能验收、无 e2e、无证据等级。
- 不采集 PDM live 证据；不宣称发布。

### 11.3 参数/DTO

- **N/A**；不新增 PDM/Release DTO/schema；BOM 的 revision 仅未来只读
  投影，本卷不写。

### 11.4 契约

- **N/A**；无 PDM/Release contract 任务；不得为 BOM 提前写 PDM 契约。

### 11.5 kernel / backend / UI 任务

- **NO-FINE-TASK**；不派 B/C/N/NS 任务；不新增发布按钮/工作流/
  Release 服务；不把 Hub checkpoint 当 PDM。

### 11.6 solver

- **N/A**；无 solver 任务。

### 11.7 身份 / 历史 / ports

- **N/A**；Hub 版本/checkpoint/typed tabs 的既有能力不是 PDM/Release
  身份模型；不宣称 append-only 发布账本/签核链。

### 11.8 事务 / undo

- **N/A**；无 PDM/Release 写路径；不得为 BOM/装配添加隐式发布事务。

### 11.9 权限 / 审计

- **N/A**；Hub ACL 不等于 PDM 发布权限/审批审计；不宣称企业发布治理。

### 11.10 测试证据

- **N/A**；无 PDM/Release 测试；不伪造发布证据。

### 11.11 AI / HITL

- **不提供 AI 发布工具**；不得让 AI 触发 release/发布工作流；未来若
  重开，需独立 HITL/审计/权限模型。

### 11.12 许可

- **N/A**（无实现）；未来导出格式（STEP/PDF 等）仍受 blocked-license/
  Legal 约束；不得借 PDM 重开绕过许可。

### 11.13 版本 / default off

- **无版本/无 flag**；不暴露发布工作流；Gate 基线仍为 **无 release**；
  不宣称任何发布/Release 能力。

### 11.14 回滚

- **N/A**；无实现/无数据/无迁移。

### 11.15 开放决策（含重开条件）

**重开条件**

1. 作为未来产品域，Owner 书面决定重开；新 ADR/产品范围。
2. PDM 数据模型/ACL/审计/发布工作流/回滚/DR 设计。
3. Hub X-003 API/版本/checkpoint 口径与 PDM 的边界。
4. BOM revision 所有权、发布审批、变更单、基线、导出/归档。
5. 独立 Legal/合规/安全评审；不改变本期 Gate。
6. 完整 AIRR/证据计划；不得宣称 release 或 PDM 已实现。

**开放决策**

1. PDM/Release 的未来产品域归属与重开时点。
2. Hub checkpoint/version 与 PDM release 的边界。
3. BOM revision 的只读投影来源与 PDM 写入责任。
4. 发布审批/权限/审计/DR/导出格式。
5. 是否允许任何“发布预览”UI；当前不提供。
6. 不把本期任何文档/版本/checkpoint 能力当作 PDM 凭证。

**本项结论：out-of-scope；无任务；不得宣称 PDM/Release 已实现/已支持。**

---

## 12. 总体验收口径与不宣称

### 12.1 卷级结论

- 本卷共 **11 项**：8 项有效范围候选（`INCONTEXT` 1 + MBD 3 + ASM 4）
  各有完整的 AIRR 形态字段；3 项 Disposition AIRR（`DRAWING` deferred、
  `FEATURESCRIPT` excluded、`PDM-RELEASE` out-of-scope），均
  **NO-FINE-TASK**，无任务、无实现。
- **ASM 覆盖数 = 4/4**；与 C-002 的 48 行一致：41 covered（38 carried +
  3 handoff 到 `B-020`/`C-036`）、3 excluded（Standard Content/D14）、
  4 out-of-scope（Simulation/D2）。
- `INCONTEXT` 的装配上下文交接为 `B-020`/`C-036`；MBD 三行的任务锚点为
  `B-132`/`C-048`；ASM 四行以 `B-150..B-157`/`C-050..C-052` 与
  `NS-001/002/005/006/008` 为任务锚点；均未执行。
- 所有“目标验收/证据等级”都是计划条件；没有测试、真栈、构建、发布
  证据；不得据此升级能力账本。

### 12.2 不宣称

- 本卷获 Owner 文档/方向批准（2026-12-12 第二轮）；不是 CCB/ARB/逐项
  AIRR 批准；不是接口冻结、不是开工授权、不是实现完成、不是验收证据、
  不是发布记录；**不替代逐项 AIRR**。
- 不宣称任何能力 `supported`/`full`/`已实现`/`已验收`/`已发布`；
  C-C0/C-002 `covered`、registry `doc-explicit`、`planned` 均不等于
  能力完成。
- 不宣称 `INCONTEXT`、MBD、装配、BOM、Mate/Relations、干涉/间隙已实现；
  不宣称 `DRAWING`、`FEATURESCRIPT`、`PDM-RELEASE` 可用；三项为
  deferred/excluded/out-of-scope。
- 不宣称 3D SolverCore/`NS-001/002/005/006/008` 已可用、已冻结或已
  conformance；不宣称自研求解器/玄机约束求解器可替换；不宣称跨后端同解。
- 不宣称 Standard Content（D14）、Simulation/动力学（D2）、Drawing、
  PDM/Release、FeatureScript、Flex PCB 能力。
- 不宣称 shared 1.92 已签/已冻结/已启用；CCB-20261211-003 仍
  Proposed/未签；v1 仍是产品默认写路径。
- 未修改产品代码；未运行测试/构建/StandaloneDb/真栈/发布；未
  commit/push。
- **Gate 基线保持：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、能力账本 full=0、无 release；W0 reviewed=5、
  accepted=0。**

---

*AIRR 卷（Cross-B）；2026-12-12；Draft/Proposed；11 项 =
CONTEXT 1 + MBD 3 + ASM 4 + OTHER 3；Disposition 3
（DRAWING deferred / FEATURESCRIPT excluded / PDM-RELEASE out-of-scope）；
ASM 覆盖 4/4 且与 C-002 48 行一致；未批准、未冻结、未实现、未运行
测试/真栈、未 commit/push；Gate 不变。*

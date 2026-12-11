# AF-1 架构冻结评审包（Architecture Freeze Review Packet）

> **状态：Proposed / 冻结评审材料。本文件不是接口冻结、不是 AIRR/ADR/CCB
> 批准、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件把 AF-1 的 8 个 WP 提案、两轮一致性审计、首轮/首轮B/第二轮验证审计
> 与 Owner 方向记录汇总为一份 CCB/ARB 冻结评审材料。它只综合现有提案与
> 审计，不新增架构第二权威、不新增契约、不修改任何提案/代码/接口/schema/
> flag，也不把任何“文档级修订”写成正式签收。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
> 产品默认写路径。**
>
> 日期：2026-12-11
> 评审对象：AF-1 WP-01..WP-08 契约提案
> 决策主体：Owner / ARB / CCB（逐项见正文；部分项依赖 S7/C+ AIRR Owner）
> 公共仓边界：只使用仓库相对路径与公开/脱敏事实；不包含私有源码、私有绝对
> 路径、密钥、native 构建证据或客户数据。

---

## 1. 状态块

### 1.1 本文件是什么

- 一份 **AF-1 架构冻结评审材料**：汇总 8 个 WP 提案的冻结评审矩阵、分层、
  冻结前置决定、架构冻结判据与推荐顺序。
- 一份 **面向 CCB/ARB 的评审输入**：让评审主体能在同一页看到“哪些提案已
  具备评审条件、哪些仍被 blocking/important 卡住、哪些只是待记录的决定”。

### 1.2 本文件不是什么

- **不是接口冻结**：不冻结任何 shared 类型、RPC 方法、schema、错误码、
  导出面、freeze/bundle/矩阵。
- **不是 AIRR/ADR/CCB 批准**：不批准 S2-01..S2-06、S5-04、S7、C+ AIRR、
  ADR-MAP-08/09/16 或任何 Draft/Pending 文档。
- **不是实现授权**：不授权写功能代码、测试、RPC、schema、迁移、产品 UI；
  AF-2 必须另立开工授权。
- **不是证据**：不包含测试计数、真栈结果、性能数据、发布产物或私有实现
  验证结论。
- **不是 Gate/Stage/release 变化**：Gate 口径保持原样。

### 1.3 两个必须区分开的概念

1. **文档级 blocking 0 / 已修**：表示审计指出的文本矛盾、字段误述、错误码
   误引等已按审计意见修订；**不**表示 CCB/ARB 已签收、接口已冻结、AIRR/ADR
   已批准或实现已授权。
2. **正式冻结签收未完成**：所有 WP 仍为 Proposed/Pending；需要 CCB/ARB 在
   独立记录中作出决定并完成 freeze/bundle/矩阵登记，才可能进入“冻结签收”。

> 本包中任何“可提交冻结评审”的表述，都只指第 1 层含义；**不得**读成
> “已冻结”“已批准”“已实现”。

### 1.4 当前进展（截至 2026-12-11）

- Owner 已对 8/8 个 FZ 方向记录“按推荐解批准”（AF-0.1..AF-0.4）；这是
  **架构方向批准**，不是 AIRR/ADR/CCB 正式批准，不是实现授权。
- WP-01..WP-08 的首份契约提案均已起草，均为 **Proposed/Pending**。
- 两轮一致性审计、首轮验证审计、首轮B定向复核与第二轮验证审计已记录：
  - 首轮审计覆盖 WP-01/02/03/06（AUD-01..AUD-14）；
  - 第二轮审计覆盖 WP-04/05/07/08（AUD2-01..AUD2-16）；
  - 首轮验证与首轮B复核记录 R-01..R-06 的修复状态；
  - 第二轮验证记录 13 项文档级 fixed、3 项 partially-fixed。
- 当前**文档级**审计结论：**blocking 1 项（AUD2-01，WP-05）；important
  open 2 项（AUD2-02、AUD2-04）；其余第二轮 13 项为文档级 fixed。**
- 首轮 WP-01/02/03/06 在首轮B复核中已达到**文档级 blocking 0**；R-04 的
  陈旧文案已由主流程修订（WP-06 §2.1/§3.3），标注为“文档级修复已应用，
  最终签收待 CCB/ARB”；该修订未再跑审计，但旧文案已不再存在于正文。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
  v1 仍是产品默认写路径。**

### 1.5 结论（评审建议，不是决定）

**可以进入 CCB/ARB 冻结评审（作为评审材料），尚不可直接冻结签收。**

理由：8/8 提案已具备“现状事实、建议契约、错误码/版本/兼容矩阵、冻结导出
集或决定清单、审计响应”五项评审要素；但仍有 1 项 blocking（WP-05/S7 类型）
与 2 项 important open（DQ-18 范围、C+ AIRR 同步），且全部 WP 都还缺少
CCB/ARB 的正式记录与 freeze/bundle/矩阵登记。

> **2026-12-11 后续（不改变本包结论）**：设计冻结工作基线 R1 已建立：
> `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`。R1 固定
> DB-01..DB-08 与 D1–D8 设计默认，用于后续功能逐步实现；**正式 contract
> freeze 仍未签收**。C+ AIRR 已做文档级对齐、S7 类型附录已创建，但审计项
> 的正式关闭、CCB/ARB/S7/C+ AIRR Owner 记录与 freeze/bundle 登记仍按本包
> 第 6 节/基线 P-01..P-14 执行。
>
> **2026-12-11 Owner 指令（不改变本包结论）**：Owner 设计冻结指令已记录，
> 见 `docs/architecture/AF-1-DESIGN-FREEZE-OWNER-DIRECTIVE-2026-12-11.md`；
> 该指令把 R1 采纳为设计冻结工作基线，**不是** AIRR/ADR/CCB/ARB/S7/C+ AIRR
> 正式批准、不是接口冻结、不是实现授权；**正式 CCB/ARB/S7/C+ AIRR 签收仍待**。
>
> **2026-12-11 Owner 三项签收（设计层）**：Owner 已签收 S-01（S7 类型
> 附录）、S-02（DQ-18 anchor-only）、S-03（C+ AIRR 对齐），记录见
> `docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`。这三项
> 在设计层关闭；本包第 3.2 节的审计 blocking/important 计数作为审计快照保留，
> 正式 audit closure/CCB/ARB/S7/C+ AIRR 登记仍按各自流程，不冒充会签。

---

## 2. 目的与输入

### 2.1 目的

1. 把 AF-1 的 8 个 WP 提案、审计意见与 Owner 方向记录放在同一评审视图内。
2. 明确每个 WP 是否“可提交评审”、是否“可冻结签收”、还缺哪些前置决定。
3. 给 CCB/ARB 一份可逐项勾选的冻结前决定清单与架构冻结判据。
4. 防止把“Owner 方向批准”“文档级 fixed”“审计响应表已写”误读为正式
   冻结/批准/实现。

### 2.2 输入（仓库相对路径）

| 类别 | 文档 | 本包如何使用 |
|---|---|---|
| 总冻结包 | `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md` | FZ-01..FZ-08 的架构域、推荐方向、退出条件 |
| AF-1 准备 | `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` | WP-01..WP-08 的交付物、版本列车、依赖、硬规则 |
| Owner 方向记录 | `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`、`AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`、`AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`、`AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md` | 8/8 FZ 方向批准的事实；明确不是正式签收 |
| WP 提案 | `docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`、`AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`、`AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`、`AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`、`AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`、`AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`、`AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`、`AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md` | 8 个 WP 的具体契约提案与审计响应 |
| 一致性审计 | `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md`、`AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md` | AUD-01..AUD-14、AUD2-01..AUD2-16 的原始意见 |
| 验证审计 | `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`、`AF-1-VERIFICATION-AUDIT-ROUND1B-2026-12-11.md`、`AF-1-VERIFICATION-AUDIT-ROUND2-2026-12-11.md` | R-01..R-06、AUD2 修复状态与“可提交评审/不可签收”结论 |
| 决策队列 | `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` | DQ-01/03/14/16/18/19/20/21/26/33 的状态、选项、后果 |
| S7 ADR | `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md` | `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 的 Draft 状态与槽位定义 |
| C+ AIRR | `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` | C+ 显式修复的 Draft/Pending 状态与 §3.3 旧顺序 |
| 冻结/例外 | `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/EXCEPTIONS.md` | 1.90.0 工作树状态；X-15/X-30/X-32/X-33/X-34 |

### 2.3 方法边界

- 本包只做**文档级**综合：核对提案、审计、验证记录与决策队列的状态一致性。
- 不运行测试、构建、真栈、UI 或发布命令；不评价实现、性能、视觉或 Onshape
  1:1。
- 不验证私有 `modeling-server`、native/几何内核、真实数据迁移或多用户/HA/DR；
  公共仓只引用公开/脱敏事实。
- 所有“当前状态”均以本包读取到的文档文本为准；不确定项写“待核对/待决定”。

---

## 3. 执行摘要

### 3.1 已发生的事实

1. **8/8 方向批准**：Owner 已对 FZ-01..FZ-08 记录“按推荐解批准”。其中
   FZ-01/02/03/06（AF-0.1）、FZ-04/07（AF-0.2）、FZ-05（AF-0.3）、FZ-08
   （AF-0.4）均为**架构方向批准**，不是 AIRR/ADR/CCB 正式批准，不是实现授权。
2. **8/8 提案起草**：WP-01..WP-08 首份契约提案均存在，均自述
   Proposed/Pending；所有名字、字段、版本均为建议，最终由 ARB/CCB 决定。
3. **两轮一致性审计**：
   - 首轮（WP-01/02/03/06）：4 blocking + 8 important + 2 minor；
   - 第二轮（WP-04/05/07/08）：1 blocking + 8 important + 7 minor。
4. **两轮验证/定向复核**：
   - 首轮验证：8 项 fixed、6 项 partially-fixed；随后首轮B定向复核 R-01/
     R-02/R-05/R-06 已 fixed，R-04 partially-fixed；
   - 第二轮验证：13 项 fixed（文档级）、3 项 partially-fixed
     （AUD2-01/02/04）。

### 3.2 当前审计状态（文档级）

| 项目 | 数量 | 说明 |
|---|---:|---|
| 仍 open 的 blocking | **1** | AUD2-01（WP-05）：S7 `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 未在 shared 定义/批准，`FeatureFormInputV1`/`FeatureFormOutputV1` 槽位未定义 |
| 仍 open 的 important | **2** | AUD2-02（DQ-18/S5-04 范围未对齐）；AUD2-04（C+ AIRR 未同步 WP-04 单一顺序/词表） |
| 第二轮 fixed（文档级） | 13 | AUD2-03/05/06/07/08/09/10/11/12/13/14/15/16 |
| 首轮 blocking 现状 | 0 | WP-01/02/03/06 在首轮B复核后无文档级 blocking；首轮项均已修复或转为 CCB/ARB 决策项 |
| 首轮 R-04 标注 | 1 | 陈旧文案已由主流程修订（WP-06 §2.1/§3.3）；标注为“文档级修复已应用，最终签收待 CCB/ARB” |

> 说明：上表只统计**审计文档级**问题；CCB/ARB/Owner 尚未作出的
> planDigest、definition 权威、base 类型、outputRevision、DQ 等决定不计入
> blocking/important 数量，但在第 6 节单独列出。

### 3.3 结论

- **可进入 CCB/ARB 冻结评审**：8 份提案具备评审材料的基本要素，审计/验证
  记录足以让评审主体逐项判断。
- **尚不可直接冻结签收**：
  1. WP-05 仍有 1 项 blocking（S7 类型/槽位）；
  2. WP-04/05 仍有 2 项 important open（C+ AIRR 同步、DQ-18 范围）；
  3. 所有 WP 的 CCB/ARB 记录、freeze/bundle/矩阵登记尚未完成；
  4. S2-01..06、S7、C+ AIRR、DQ-01/03/16/26/33 等仍是 Draft/Pending 或
     未决。
- **AF-2 必须另立开工授权**：本包不授权任何实现、测试、RPC、schema、迁移
  或产品 UI。

---

## 4. 8 个 WP 的冻结评审矩阵

### 4.1 矩阵

| WP | 提案 | 文档级审计状态 | 仍 open 的 blocking / important | 冻结前置（摘要） | 主要 owner |
|---|---|---|---|---|---|
| **WP-01** 执行契约边界 | `AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`（Proposed/Pending） | 首轮 AUD-05/12/13/14 已按审计修订（AUD-05 收敛为 planDigest 待决项）；Round-1 验证 R-03 已确认“无两套互斥推荐”；Round-1B 文档级 blocking 0 | blocking 0；important 0（planDigest 白名单、compatibility adapter 登记处、DAG dirty 记录为 CCB/ARB 决策项，不是当前文本缺陷） | `ExecutionPlan` 私有边界、planDigest 单一白名单、DAG 计算 dirty/evaluator 消费的正式记录、adapter registry | ARB/CCB |
| **WP-02** 历史树读取 DTO | `AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`（Proposed/Pending） | AUD-01/06/07/08/11/14 已修订；R-04/R-06 在 WP-02 侧已处理；Round-1B 文档级 blocking 0 | blocking 0；important 0（base 类型名/导出、ports role/cardinality、错误词表为 CCB/WP-03 决策项） | 方法名/返回形状/导出集、S2-01/03/04 AIRR Owner 批准、WP-03 端口权威、1.91 列车 | CCB/Arch |
| **WP-03** FeaturePort/OutputRevision | `AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`（Proposed/Pending） | AUD-02/07/08/09/11/14 已修订；R-01/R-05 fixed（文档级）；Round-1B 文档级 blocking 0 | blocking 0；important 0（definition 权威、outputRevision 非递减 vs 严格递增、X-33 为 CCB/ARB 决策项） | definition 权威、outputRevision 语义、X-33/DQ-26、S2-02 AIRR、读面导出集 | CCB/ARB |
| **WP-04** RegionRef resolver/C+ | `AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`（Proposed/Pending） | AUD2-03/05/06/10/13 fixed（文档级）；AUD2-04 partially-fixed（WP-04 内部已收敛，C+ AIRR 未同步） | blocking 0；**important 1**（AUD2-04：C+ AIRR §3.3/§5.4/§7/§10 未按 WP-04 §2.12 同步） | C+ AIRR Owner 同步、ARB/CCB 记录单一 resolver 顺序、DQ-33 正式决定 | ARB/CCB（+C+ AIRR Owner） |
| **WP-05** Manifest/表单/命令 | `AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`（Proposed/Pending） | AUD2-03/07/10/11/16 fixed（文档级）；AUD2-01 partially-fixed（blocking 仍开放）；AUD2-02 partially-fixed | **blocking 1**（AUD2-01：S7 `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 未在 shared 定义/批准；`FeatureFormInputV1`/`FeatureFormOutputV1` 槽位未定义）；**important 1**（AUD2-02：DQ-18/S5-04 范围与 freeze prep 未对齐） | S7 ADR 定义/批准类型与输入/输出槽位、DQ-18 单一范围、WP-03 definition 权威、§3.2 冻结集登记 | CCB/ARB（+S7 Owner/ARB） |
| **WP-06** FeatureOp 信封/preview/undo | `AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`（Proposed/Pending） | AUD-03/04/08/10/14 已修订；R-02/R-06 fixed（文档级）；R-04 文档级修复已应用（按主流程，未再跑审计） | blocking 0；important 0（planDigest 白名单、base 类型名/导出、多 op 组 digest/C7 为 CCB/ARB 决策项；R-04 最终签收待 CCB/ARB） | planDigest 方案 A/B、base 类型统一/导出、组 digest/C7 transport、S2-05/06 AIRR、DQ-03/16 | CCB/ARB |
| **WP-07** 特征编辑/fault/last-healthy | `AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`（Proposed/Pending） | AUD2-03/06/10/12 fixed（文档级）；无 blocking/important | blocking 0；important 0（fault 持久化、last-healthy 策略、base pin、C+ AIRR/DQ-33 为 Owner/ARB/CCB 决策项） | C+ AIRR Owner 批准、DQ-33、fault/last-healthy 策略、base pin 经 WP-06 统一信封 | ARB（+Owner） |
| **WP-08** 持久化/版本/会话 | `AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`（Proposed/Pending） | AUD2-08/09/10/14 fixed（文档级）；无 blocking/important | blocking 0；important 0（DQ-20/21、checkpoint binding 冻结集、BIS ADR 为 Owner/ARB/CCB 决策项） | DQ-20/21、checkpoint binding ADR/freeze、R-DATA 证据计划、会话隔离里程碑 | ARB/CCB/Owner |

> 说明：矩阵中的“blocking/important”只统计**审计文档级**问题；planDigest、
> definition 权威、base 类型、outputRevision、DQ 等 CCB/ARB/Owner 决定项
> 不在此列，见第 6 节。当前未闭合审计项共 3 项：WP-05 的 blocking 1
> （AUD2-01）、WP-05 的 important 1（AUD2-02）、WP-04 的 important 1
> （AUD2-04）；其余“0”不等于已签收。

### 4.2 逐 WP 摘要

- **WP-01**：把“单一 ordered-history evaluator、EDE 仅存储/通知、DAG 仅做
  依赖/cycle/dirty/失效、`ExecutionPlan` 私有”写成边界；剩余核心是
  planDigest 白名单与 dirty 单一权威的 CCB/ARB 正式记录。
- **WP-02**：新增只读 `getHistoryTree`（名字 TBD）提案，`getFeatureTree`
  保持逐字兼容；`HistoryTreeReadResultV1` 含 canonical rows、deferredRows、
  legacyRows、display、diagnostics 与只读 base；legacy `orderKey` 只在唯一
  全序时映射，歧义 `legacy-unresolved`。
- **WP-03**：补齐 shared 端口/输出/引用形状盘点（§1.1/§1.1.1），明确
  canonical definition/runtime/read 三角色与适配器边界；`OutputRef` 是唯一
  canonical 运行时引用；`outputRevision` 是 revision pin、不是身份；单输出
  `main`、多输出零/一 `main`；X-33 迁移窗口待 ADR。
- **WP-04**：主张 `(scope, sketchId, regionId)` ID-first、signature 仅
  matcher；给出唯一 canonical resolver 顺序，首切片不含 lifecycle/lineage，
  需要时 fail-closed 到 `web-sketch-v2-repair/ref-lifecycle-unavailable`；
  C+ 每特征一次 `updateParams`、一次 undo、失败/取消零写。**C+ AIRR 尚未按
  §2.12 同步**。
- **WP-05**：主张 registry→manifest→definition→UI descriptor 单一元数据链；
  form model 走 build-time artifact + digest/握手；S5-04 收敛为 anchor-only；
  21/21 `paramVersion:0` 只能 shadow，不得生成产品默认/禁用态；legacy
  `getFeatureFormModel` 冻结。**S7 类型未定义/未批准，是唯一 blocking。**
- **WP-06**：新增 `FeatureOpCommandV1`/`FeatureOpGroupCommandV1` 信封、
  preview/commit 共享 planDigest、operation group 为唯一用户 undo 权威、
  native `BriefcaseTxns` 为物理通道；多 op 组逐成员 `expectedPlanDigest` +
  可选组级 digest；C7 带信封时为新组 transport、无信封为 legacy adapter。
- **WP-07**：创建/编辑同构、结构键只读；编辑=一次 `updateParams`=一组 undo；
  持久 `faulted` + 稳定原因码；last-healthy 仅显示、不作 current/下游/诊断
  输入；C+ 先行、B0/B1 后置；现有 v2 edit fail-closed 不变。
- **WP-08**：BIS/iModel + `params` 为事实，HistoryRow/ports/refs 为持久投影/
  身份，几何/cache 为派生；checkpoint/version 绑定 rows/ports/refs/journal
  high-water 并回读验证；不可变 changeset 父链/校验和；单写者先行，多用户前
  必须完成会话隔离；迁移 HITL/回滚/X-30；读路径零 rebuild/零写。

### 4.3 审计状态摘要

- **首轮（WP-01/02/03/06）**：14 项（4 blocking、8 important、2 minor）。
  首轮验证后 8 项 fixed、6 项 partially-fixed；首轮B复核将 R-01/R-02/R-05/
  R-06 判为 fixed，R-04 判为 partially-fixed；WP-01/02/03/06 文档级
  blocking = 0。R-04 的陈旧文案已由主流程修订（WP-06 §2.1/§3.3），标注为
  “文档级修复已应用，最终签收待 CCB/ARB”。
- **第二轮（WP-04/05/07/08）**：16 项（1 blocking、8 important、7 minor）。
  第二轮验证后 13 项 fixed（文档级）、3 项 partially-fixed
  （AUD2-01/02/04）；AUD2-01 仍为 blocking，AUD2-02/AUD2-04 仍为
  important open。
- **当前合计**：**blocking 1；important open 2；第二轮 13 项 fixed；首轮无
  文档级 blocking。** 所有“fixed”均为文档级，不等于 CCB/ARB 签收。

> **R-04 文案状态（2026-12-11 主流程修订）**：WP-06 §2.1 的“读面无
> `schemaVersion`”旧表述已由主流程删除；当前文本明确 WP-02
> `HistoryTreeReadBaseV1` 已含 `schemaVersion:
> 'map-history-preview-base/1'`，默认采用统一型/别名，转换型仅在 CCB
> 明确保留两个类型名时使用。该修订**未再跑审计**；最终签收仍待 CCB/ARB。
> 该文案不再计入 blocking/important。

---

## 5. 冻结分层

> 分层是“评审推进顺序”，不是接口冻结、不是批准、不是实现授权。任何一层
> 都不改变 Gate/Stage/release/W0/能力账本状态。

### A. 已可提交冻结评审的主干

**WP-01、WP-02、WP-03、WP-06、WP-07、WP-08**（按本次评审给定清单）。

- **含义**：这些 WP 在文档级审计中 blocking 0（或已按审计修订）；提案具备
  现状、建议契约、版本/兼容矩阵、冻结导出集/决定清单、审计响应等评审要素；
  可以作为 CCB/ARB 的冻结评审材料。
- **不含义**：不表示接口已冻结、AIRR/ADR 已批准、CCB/ARB 已签收、实现已
  授权、证据已 accepted、产品已启用。
- **仍需**：CCB/ARB 对每个 WP 的关键决定作独立记录；需要冻结的类型/RPC/
  schema 完成 freeze/bundle/`INTERFACE-FREEZE-MATRIX.md` 登记；S2 AIRR、
  DQ-01/03/16/26 等前置另行完成。

**关于 WP-04 的补充说明**：WP-04 不在本次给定的 A 清单中。按第二轮验证
审计，WP-04 无文档级 blocking，但有 1 项 important open（AUD2-04：C+ AIRR
未同步）。因此本包**不把 WP-04 并入 A 的“可提交”结论**；其开放项列入 C，
待 C+ AIRR Owner 按 WP-04 §2.12 完成同步后，可按 A 级同批提交评审。WP-04
的 C+ 首切片本身仍是 web 读侧提案，不在 shared 冻结集。

### B. 条件冻结

**WP-05（Manifest/表单/命令）**。

- **条件**：必须先解决唯一 blocking AUD2-01：
  - S7 ADR 定义/批准 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`；
  - 定义或等价绑定 `FeatureFormInputV1`/`FeatureFormOutputV1` 槽位；
  - CCB/ARB 确认 WP-05 artifact entry 包装与摘要输入；
  - WP-03 §5 Q1 definition 权威决定；
  - 将类型登记到 WP-05 §3.2 冻结集。
- **同时处理**：important open AUD2-02（DQ-18/S5-04 范围：anchor-only vs
  additive fields vs ports/history read DTO vs 新方法；需同步 freeze prep 与
  WP-02/WP-03）。
- **未满足前**：不得冻结 form artifact、不得登记 1.91 读面、不得生成产品
  表单/默认值/禁用态。

### C. 仍需 Owner/CCB/ARB 决定的事项

以下事项不是“文档再改一遍”能关闭的，必须由对应主体在独立记录中作出决定；
它们不全部计入审计 blocking/important，但都是冻结签收的前置：

1. **planDigest canonical 白名单 / 方案 A/B**（WP-01/WP-06）：扩展 S2-05
   还是另立 `FeatureOpPlanV1`；是否含 pins/summary；intent 词表；是否 bump
   S2-05 schema。
2. **definition 权威**（WP-03/WP-05）：`FeatureOutputPort` 版本化后继新增
   role，还是沿用 S5-03 `FeatureDefinitionPortV1`；读面 role/cardinality
   的唯一来源与导出/投影方式。
3. **base 类型统一/别名/导出**（WP-02/WP-06）：统一型（同一含
   `schemaVersion` 的形状/别名）还是转换型；是否直接导出 internal
   `HistoryPreviewBaseV1`；转换函数保留/删除；只能保留一种。
4. **outputRevision 非递减 vs 严格递增**（WP-03）：采用 WP-03 的非递减 +
   策略推进，还是每次求值严格递增并废弃 stable/content-addressed 复用；
   如何同步 `output-revision.ts` 的 “monotonically increasing” 注释/契约
   版本。
5. **DQ-18/S5-04 范围**（WP-05/WP-02/WP-03）：anchor-only、既有 Feature
   RPC additive fields、ports/history read DTO、新方法之间作单一决定；同步
   freeze prep 的 WP-05 交付物。
6. **C+ AIRR 同步**（WP-04）：C+ AIRR Owner 按 WP-04 §2.12 更新 §3.3 顺序、
   §5.4 词表、§1.2/§3.2.2/§3.2.3/§7.1/§7.2/§9.1/§10；消除两套顺序/词表。
7. **DQ-01**（1.90 签收/内容冻结、1.91 列车）：CCB 按推荐签收后，1.90
   才进入“只减不增”；当前 1.90.0 仍是工作树、CCB 未签字、未发布、未启用。
8. **DQ-03**（one-undo 默认时点）：当前保持 off；在 output enforce 的产品
   启用批次默认 on；独立翻 on 会制造半启用状态。
9. **DQ-16**（S2-05/S2-06 AIRR）：两份均仍 Draft/Pending，需要 Owner 批准；
   与 DQ-03/14 联动。
10. **DQ-26**（X-33 FeaturePort schema ADR）：interim 仍是
    `DocumentIdentity.jsonProperties.luban.outputRevision`；迁移窗口未开。
11. **DQ-33**（RegionRef re-pin）：AF-0.2 只记录方向；正式决定仍缺，C+
    AIRR 仍 Draft。
12. **DQ-20/DQ-21**（C4 真实盘点/迁移/X-30 扩展；C5 进入门）：WP-08 的
    数据/版本/会话边界依赖这些决定；C5 未启动。
13. **多 op 组 digest / C7 transport**（WP-06）：`expectedGroupPlanDigest`
    的 canonical 序列化、`members[i].expectedPlanDigest` 的 enforce 必填
    策略；C7 是新组 transport 还是 legacy adapter。
14. **fault 持久化 / last-healthy**（WP-07/WP-08）：fault 写到 BIS
    aspect/element/params 投影的哪一层；last-healthy 的显示/测量/导出/BOM
    策略；`getMassProperties` 仍读到最后成功几何是否改为显式 stale。
15. **S7 ADR / S7-CCB-01..09**：`FeatureFormModelV2`/`FeatureCommandDescriptorV2`
    的类型、槽位、formSchema-v2、命令/能力投影、错误 envelope、live 验收
    等；S7 ADR 仍 Draft/Pending。
16. **S2-01..S2-06 AIRR Owner 批准**：树读、历史编辑、ports、状态、
    preview、undo group 的 AIRR 仍 Draft/Pending；不得用 AF-0 方向记录代替。
17. **freeze/bundle/矩阵登记与 CCB 签收**：`INTERFACE-FREEZE-MATRIX.md`、
    `modeling-contract-freeze.json`、`contract-bundle.json`、
    `rpc-validator-freeze.json` 尚未按本批提案更新；任何新类型/RPC 进入
    1.91 前必须完成登记。
18. **compatibility adapter 唯一登记处**（WP-01）：`ADR-MAP-08` 附录
    registry 还是 `EXCEPTIONS.md`；只能有一个清单，另一处只保留指针。
19. **错误码词表**（WP-04/WP-06）：CCB-5 对 `feature-op/*`、
    `web-sketch-v2-repair/*`、既有 `sketch/*`/`history/*` 的分层与优先级
    作单一记录。
20. **X-15 push/autosave 边界**（WP-06/WP-08）：forward-revert 还是
    re-anchor；X-15 关闭条件；与 one-undo/journal high-water 的关系。

---

## 6. 冻结前必须完成的决定清单

> 下表只列决定与后果，不预设答案；所有“当前状态”以现有文档为准，未决项
> 写“待决定/待签收”。决定必须落在独立记录（Owner 决定记录 / ARB 签字页 /
> CCB 记录），不得在本包上补签。

| # | 决定 | 主体 | 影响 WP | 当前状态 | 不决定的后果 |
|---:|---|---|---|---|---|
| 1 | S7 ADR 定义/批准 `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 及 `FeatureFormInputV1`/`FeatureFormOutputV1` 槽位 | Owner/ARB + CCB | WP-05（blocking）；WP-02/03 依赖 | S7 ADR Draft/Pending；类型只在 S7 ADR 出现，shared 未定义；WP-05 自述 AUD2-01 仍 blocking | WP-05 form artifact 不可冻结；AUD2-01 无法关闭；manifest-driven 表单不能进入 1.91 |
| 2 | DQ-18/S5-04 单一范围：anchor-only / 既有 Feature RPC additive fields / ports+history read DTO / 新方法 | CCB/ARB | WP-05（important）；WP-02/03 | DQ-18 Pending；WP-05 推荐 anchor-only；freeze prep 仍写 ports/history；WP-03 无 ports 读 RPC | 冻结面无法确定；AUD2-02 保持 open；可能重复定义读面/第二套 DTO |
| 3 | C+ AIRR Owner 按 WP-04 §2.12 同步 §3.3/§5.4/§7/§10 | C+ AIRR Owner（Owner） | WP-04（important）；WP-07 | C+ AIRR Draft/Pending；§3.3 仍是“先读取有效性/output”的旧顺序；无 `ref-lifecycle-unavailable` | AUD2-04 保持 open；WP-04 与 C+ AIRR 两套顺序/词表；C+ 不可一致实现 |
| 4 | planDigest canonical 输入白名单与方案 A/B | CCB/ARB | WP-01/WP-06 | 未决；WP-06 推荐方案 B（`FeatureOpPlanV1`）；S2-05 实际输入已知（不含 pins，含 summary） | preview=commit 无 canonical digest；可能出现双 digest；stale/plan 语义不可冻结 |
| 5 | definition 权威：`FeatureOutputPort`+role 还是 S5-03 `FeatureDefinitionPortV1` | CCB/ARB | WP-03/WP-05；WP-02 读面 | 未决；WP-03 §5 Q1 二选一；WP-05 已给两分支映射 | role/cardinality 来源不确定；form outputs 与 `HistoryPortV1` 无法冻结；第二套 definition 风险 |
| 6 | base 类型统一/别名/导出：统一型 vs 转换型；是否导出 internal `HistoryPreviewBaseV1` | CCB/ARB | WP-02/WP-06；WP-04/07 引用 | 字段已对齐；类型名/导出路径未定；WP-06 §2.1 有旧文案残留（已按主流程标为修复已应用） | 读 base 与写 base 类型不闭合；冻结集无法登记；客户端可能拼/猜 base |
| 7 | outputRevision 非递减 vs 严格递增；同步 `output-revision.ts` 注释/契约版本 | CCB/ARB | WP-03（WP-02/06 消费） | WP-03 选择非递减 + 策略推进；canonical 注释仍写 “monotonically increasing”；CCB 未记录 | canonical revision 语义矛盾；stable/content-addressed 复用策略不清；迁移/读面无法一致 |
| 8 | 多 op 组 digest 公式、成员 enforce、C7 transport | CCB/ARB | WP-06 | 公式已提案；成员必填/组级序列化未决；C7 新组 vs legacy adapter 未决 | 多 op preview=commit 不完整；组 undo 可能形成第二组权威 |
| 9 | fault 持久化位置 + last-healthy 显示/测量/导出/BOM | Owner/ARB | WP-07/WP-08 | 提案已写；策略未记录；现状 `getMassProperties` 仍可读最后成功几何（公开证据） | fault UI/last-healthy 产品语义未定；假成功/陈旧几何暴露风险 |
| 10 | DQ-01 1.90.0 签收/内容冻结、1.91 列车 | CCB | 全 WP（版本/冻结） | Pending；1.90.0 工作树、CCB 未签字、未发布、未启用 | 无冻结版本基线；additive 字段无法进入发布；“1.90 只减不增”不生效 |
| 11 | DQ-03 one-undo 默认时点 | Owner + CCB | WP-06/WP-07 | Pending；当前 off；方向已记录 | one-undo 产品启用阻塞；编辑/修复的 undo 组不能宣称产品化 |
| 12 | DQ-16 S2-05/S2-06 AIRR 批准 | Owner | WP-06/WP-01/WP-02 | 两份均 Draft/Pending | preview/undo 契约缺 AIRR 依据；C7 后续接线无正式前提 |
| 13 | DQ-26 X-33 FeaturePort schema ADR + 迁移窗口 | ARB/CCB | WP-03/WP-08 | interim；schema ADR 未批 | 严格 FeaturePort/多输出不可宣称；迁移 id-map/回读/回滚无法启动 |
| 14 | DQ-33 RegionRef re-pin 正式决定 | Owner/ARB（CCB 契约/版本） | WP-04/WP-07 | Pending；AF-0.2 仅方向；C+ AIRR Draft | C+/B0/B1 无正式前提；resolver/pin 语义不能签收 |
| 15 | DQ-20 C4 真实盘点、X-30 扩展、迁移/HITL 政策 | Owner/ARB/CCB | WP-08 | Pending；C4 只有合成 fixture/隔离真栈切片 | 真实数据迁移/备份/回滚不能启动；数据边界未定 |
| 16 | DQ-21 C5 进入门 | Owner/ARB/CCB | WP-08 | Pending；C5 未启动 | v1 退役不能开始；不得删除任何 v1 面 |
| 17 | S2-01/02/03/04/05/06 AIRR Owner 批准 | Owner | WP-02/03/04/06/07 | 全部 Draft/Pending | 树/ports/状态/preview/undo 契约缺 AIRR 批准；不得引用为已批准 |
| 18 | freeze/bundle/矩阵登记与 CCB 签收 | CCB | 全 WP | 未执行；提案只列建议清单 | 无正式冻结；导出面/RPC 版本不具备权威性 |
| 19 | compatibility adapter 唯一登记处与条目格式 | CCB/ARB | WP-01 | 未决；建议 `ADR-MAP-08` 附录或 `EXCEPTIONS.md` 二选一 | 第二套 legacy 行为登记分散；无法证明“唯一 adapter 清单” |
| 20 | 错误码词表分层与优先级 | CCB（CCB-5） | WP-04/WP-06 | 提案已列；CCB 未裁决 | wire/web/private 三层可能混名；诊断/测试无法一致 |
| 21 | X-15 push/autosave undo 边界 | CCB/ARB + Owner | WP-06/WP-08 | X-15 仍开放；提案建议 forward-revert 或 re-anchor | 自动保存可能静默破坏 undo；one-undo/journal high-water 无法闭环 |

---

## 7. 架构冻结判据（checklist）

> 判定口径：**满足** = 现有提案/记录已明确且无 open blocking；**部分满足**
> = 方向与提案已明确，但仍有待决定/待签收项；**不满足** = 存在 blocking/
> important open 或缺少必要登记；**待签收** = 文档级条件已具备，但 CCB/ARB
> 尚未正式记录。以下均为文档级判断，不是实现/证据判断。

| # | 判据 | 当前状态 | 判定 |
|---:|---|---|---|
| 1 | **单一权威**：执行/树/ports/身份/undo/表单各只有一个权威，无第二套 | 8 份提案均明确单一 ordered evaluator、EDE 仅存储/通知、DAG 只做依赖/失效；审计未发现新的第二执行器/树/undo/身份权威；但 CCB/ARB 正式记录未完成 | **待签收** |
| 2 | **Typed history**：`HistoryRow`/5 态/typed rows 是唯一树事实，legacy 仅兼容投影 | WP-02 提案完整（canonical/deferred/legacy/display/base）；`HistoryRow` 已 public；但读 DTO 未导出/RPC，S2-01/03/04 AIRR 仍 Draft | **部分满足；待签收** |
| 3 | **Explicit ports**：输入/输出/port/revision 显式，单生产者，多输出不靠下标/缓存 | WP-03 已补完整形状清单与逐字段映射；但 definition 权威、outputRevision 语义、X-33 迁移仍待 CCB/ARB | **部分满足；待签收** |
| 4 | **ID-first**：`(scope, sketchId, regionId)` 唯一命中，signature 仅 matcher，禁止几何回退 | WP-04 方向与顺序已收敛；但 C+ AIRR 未同步、DQ-33 未正式决定；lifecycle 首切片 fail-closed | **部分满足；待同步/签收** |
| 5 | **Manifest/form single source**：registry→manifest→definition→UI descriptor 单一来源 | WP-05 设计成立；但 S7 `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 未在 shared 定义/批准，输入/输出槽位未定义（AUD2-01 blocking） | **不满足（blocking）** |
| 6 | **Preview=commit / one undo**：同一 validate→plan/digest，preview 零写，一组一 undo | WP-06 提案完整；planDigest 白名单、base 类型、组 digest/C7 未决；one-undo 仍 off | **部分满足；待签收** |
| 7 | **Data/version boundary**：BIS/params 事实、history/ports/refs 投影、checkpoint/version 绑定 journal | WP-08 提案完整（三层、checkpoint binding、changeset、会话、迁移）；DQ-20/21、checkpoint binding ADR/freeze 未决 | **部分满足；待签收** |
| 8 | **No second authority**：不存在第二套执行/树/ports/undo/表单/身份权威 | 审计未发现新的第二权威；WP-04 web 诊断是临时读侧投影、WP-05 占位 artifact 必须 shadow；均不得成为长期第二权威 | **文档级基本满足；待签收** |
| 9 | **Export set / version / CCB record**：冻结导出集、版本列车、freeze/bundle/矩阵登记完整 | 各 WP 已列建议导出集/排除项；但 `INTERFACE-FREEZE-MATRIX.md`、freeze/bundle 未按本批更新；CCB 未签 | **不满足（未登记）** |
| 10 | **Audit open items zero**：文档级 blocking/important 清零 | 当前 blocking 1（AUD2-01，WP-05）；important open 2（AUD2-02、AUD2-04） | **不满足** |

补充：

- 判据 1/6/7/8 的“待签收”不等于“不满足”；它们已有提案与审计支撑，只缺
  CCB/ARB 正式记录。判据 5/9/10 是当前**明确阻塞冻结签收**的三项。
- 判据全部满足也不等于实现完成、证据 accepted、产品启用或 Gate 变化。

---

## 8. 推荐顺序

> 以下是**依赖顺序**，不是排期承诺；不得跳过前置。

1. **先解 S7 类型/ADR 与 DQ-18**：
   - S7 ADR 定义/批准 `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 与
     `FeatureFormInputV1`/`FeatureFormOutputV1` 槽位；
   - CCB 记录 DQ-18/S5-04 单一范围（anchor-only 或 additive fields/ports/
     history read DTO/新方法），并同步 freeze prep 的 WP-05 交付物。
   - 这是清除唯一 blocking（AUD2-01）与一项 important open（AUD2-02）的
     最短路径；同时解除 WP-05 的 artifact/read RPC 不确定面。
2. **再解 C+ AIRR 同步**：
   - C+ AIRR Owner 按 WP-04 §2.12 更新 §3.3/§5.4/§7/§10；
   - 消除 WP-04 与 C+ AIRR 的两套顺序/词表，关闭 AUD2-04。
3. **再解核心语义决定**：
   - planDigest canonical 白名单/方案 A/B（WP-01/06）；
   - definition 权威（WP-03/05）；
   - base 类型统一/别名/导出（WP-02/06）；
   - outputRevision 非递减 vs 严格递增（WP-03）；
   - 多 op 组 digest/C7 transport（WP-06）。
   - 这些决定决定 1.91 的 DTO/字段/导出面，必须在 freeze/bundle 之前完成。
4. **最后做 freeze 矩阵/bundle 与正式签收**：
   - 更新 `INTERFACE-FREEZE-MATRIX.md`、`modeling-contract-freeze.json`、
     `contract-bundle.json`、`rpc-validator-freeze.json`；
   - CCB/ARB 在独立记录中签收；所有 WP 保持默认 off；
   - AF-2 另立开工授权，不得以本包代替。

---

## 9. 不宣称

- 不宣称架构已冻结、已批准、已实现；本文件只是 **Proposed / 冻结评审
  材料**。
- 不宣称任何接口冻结、RPC/schema 变更、AIRR/ADR 批准、CCB/ARB 签收、实现
  授权或证据。
- 不宣称 8/8 FZ 方向批准等于 8/8 WP 契约批准；方向批准不是正式签收。
- 不宣称 WP-05 的 AUD2-01 已关闭；不宣称 AUD2-02/AUD2-04 已关闭；不宣称
  任何审计项已被 CCB/ARB 接受。
- 不宣称任何能力 full、1:1、产品启用或 accepted；W0 reviewed=5、
  accepted=0；能力账本 full=0；v1 仍是产品默认写路径。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；不宣称 checkpoint/version/多用户/
  HA/DR/迁移/发布可用。
- 不宣称 DQ-01/03/14/16/18/19/20/21/26/33 已决；不宣称 S2-01..S2-06、
  S7 ADR、C+ AIRR 或任何 Draft/Pending 文档已批准。
- 不宣称任何测试计数、真栈结果、性能数据、证据 accepted 或发布产物；本
  包未运行测试/构建/真栈/发布命令。
- 不宣称 Gate/Stage/release/能力账本/W0 变化：**G0 NO-GO、G1 formal
  0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。**
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/
  脱敏事实。

---

## 10. 依据与锚点

### 10.1 冻结包与 Owner 记录

- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
- `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`

### 10.2 WP 提案

- `docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`

### 10.3 审计与验证

- `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md`
- `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
- `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`
- `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1B-2026-12-11.md`
- `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND2-2026-12-11.md`

### 10.4 决策队列、ADR/AIRR 与例外

- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`
- `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
- `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`（X-15、X-30、X-32、X-33、X-34）

### 10.5 代码/生成物锚点（只读）

- `luban-cad/packages/shared/src/modeling/history-contract.ts`
- `luban-cad/packages/shared/src/modeling/history-schema.ts`
- `luban-cad/packages/shared/src/modeling/history-ports.ts`
- `luban-cad/packages/shared/src/modeling/history-preview.ts`
- `luban-cad/packages/shared/src/modeling/history-undo-group.ts`
- `luban-cad/packages/shared/src/modeling/output-revision.ts`
- `luban-cad/packages/shared/src/modeling/identity-v2.ts`
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
- `luban-cad/packages/shared/src/generated/feature-manifest.json`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`

> 上述代码/生成物只作事实核对锚点，不是本包的证据或冻结清单；任何导出/
> 版本变更必须按 CCB/ARB 记录与 freeze/bundle 流程执行。

---

## 附录 A：两轮审计与验证状态摘要

| 轮次 | 覆盖 | 原始结果 | 复核后状态 | 当前影响 |
|---|---|---|---|---|
| 首轮一致性审计 | WP-01/02/03/06 | 4 blocking + 8 important + 2 minor | 8 项 fixed；6 项 partially-fixed；首轮B后 R-01/R-02/R-05/R-06 fixed、R-04 partially-fixed → WP-01/02/03/06 文档级 blocking 0 | 首轮项已修复或转为 CCB/ARB 决策；planDigest 白名单等仍待记录 |
| 首轮验证 | WP-01/02/03/06 | R-01..R-06 | R-01/R-02/R-05/R-06 fixed；R-04 partially-fixed（读/写 base 字段已对齐，WP-06 有旧文案/转换型残留） | 结论：可提交评审、不可签收 |
| 首轮B定向复核 | R-01..R-06 修复 | 定向复核 | 文档级 blocking 0；R-01/R-02/R-05/R-06 fixed；R-04 被判为 important 残余（旧文案/转换型）；主流程随后修订 R-04 旧文案，未再跑审计 | 标注“文档级修复已应用，最终签收待 CCB/ARB” |
| 第二轮一致性审计 | WP-04/05/07/08 | 1 blocking + 8 important + 7 minor | 13 项 fixed（文档级）；AUD2-01/02/04 partially-fixed | AUD2-01 blocking；AUD2-02/AUD2-04 important open |
| 第二轮验证 | WP-04/05/07/08 | AUD2-01..AUD2-16 | 13 项 fixed；3 项 partially-fixed；结论：可提交评审、不可签收 | 当前 blocking 1；important open 2 |

**当前剩余审计项（文档级）**：

- **blocking 1**：AUD2-01（WP-05/S7 类型与槽位）。
- **important open 2**：AUD2-02（DQ-18/S5-04 范围）、AUD2-04（C+ AIRR
  未同步）。
- **第二轮 fixed 13**：AUD2-03/05/06/07/08/09/10/11/12/13/14/15/16。
- **首轮**：无文档级 blocking；R-03/planDigest 等为 CCB/ARB 决策项；
  R-04 标注为文档级修复已应用、最终签收待 CCB/ARB。

> 再次说明：上述“fixed”均为**文档级**；不等于 CCB/ARB 批准、接口冻结、
> AIRR/ADR 签收、实现完成或证据 accepted。任何正式签收必须落在独立记录中。

# AF-1 Architecture Design Baseline R1（设计冻结工作基线）

> **状态：设计冻结工作基线（Design Baseline R1）。**
>
> 本文件**不是** AIRR/ADR/CCB 正式批准，**不是**接口冻结，**不是**实现授权，
> **不是**证据；不改变产品默认、不改变版本、不改变任何 flag。
>
> **Owner 设计冻结指令已记录（2026-12-11）**：见
> `docs/architecture/AF-1-DESIGN-FREEZE-OWNER-DIRECTIVE-2026-12-11.md`；
> 该指令把本文件采纳为设计冻结工作基线。
>
> **Owner 三项签收（2026-12-11）**：S-01 S7 类型附录、S-02 DQ-18
> anchor-only、S-03 C+ AIRR 对齐，已由 Owner 签收，见
> `docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`；设计层
> 三项前置已接受。**正式 CCB/ARB/S7/C+ AIRR 独立登记仍待**，不冒充会签。
>
> 本文件把 AF-1 的 8 个 WP 提案（WP-01..WP-08）、冻结设计默认（D1..D8）、
> S7 Form Model 类型附录与 C+ AIRR 对齐结果，收口为一份可供后续功能**逐步实现**
> 的设计基线。它冻结的是**设计选择与单一权威边界**；正式 contract freeze
> 仍待 CCB/ARB/S7 记录与 freeze/bundle/矩阵登记。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> 日期：2026-12-11
>
> 公共仓边界：只使用仓库相对路径与公开/脱敏事实；不包含私有源码、私有绝对路径、
> 密钥、native 构建证据或客户数据。
>
> 本文件只新增自身；未修改任何提案、代码、测试、配置、freeze/bundle/矩阵、
> flag 或默认值；未 commit/push/publish。

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-1 设计冻结工作基线 R1**：把已记录的 Owner 架构方向（AF-0.1..AF-0.4，
  8/8 FZ）、8 份 WP 首份契约提案、冻结设计默认 D1..D8、S7 类型附录与
  C+ AIRR 文档级对齐，收敛为**一组 canonical 设计选择与单一权威边界**。
- **后续功能实现的唯一设计参照**：特征族/工具实现只能在此基线上展开；
  不得自行改变 DB-01..DB-08 的权威划分、形状方向或禁止清单。
- **正式冻结评审的输入**：本文件把“设计已定”与“正式签收未完成”分开写清，
  供 CCB/ARB/S7/C+ AIRR Owner 逐项作出正式记录。

### 1.2 本文件不是什么

- **不是 AIRR/ADR/CCB 正式批准**：不批准 S2-01..S2-06、S5-04、S7、C+ AIRR、
  ADR-MAP-08/09/16 或任何 Draft/Pending 文档。
- **不是接口冻结**：不冻结任何 shared 类型、RPC 方法、schema、错误码、导出面、
  `interfaceVersion`、freeze/bundle 或 `INTERFACE-FREEZE-MATRIX.md`。
- **不是实现授权**：不授权写功能代码、测试、RPC、schema、迁移或产品 UI；
  AF-2 必须另立开工授权。
- **不是证据**：不含测试计数、真栈结果、性能数据、发布产物；本文件未运行
  测试/构建/真栈/发布命令。
- **不是产品默认变化**：不改任何 flag/默认值，不启用任何 v2 能力；
  v1 仍是产品默认写路径。

### 1.3 “设计冻结”的准确含义

本文件中的“设计冻结”仅指：

1. **冻结设计选择**：DB-01..DB-08 的 canonical 设计（谁执行、谁是唯一树事实、
   谁是端口权威、谁是身份、谁是表单来源、谁是 undo 权威、谁是数据事实、
   谁是会话边界）在 R1 中固定；后续功能不得自行改选或并存第二套。
2. **冻结单一权威边界**：每个语义只有一个 canonical 来源、一个执行点、
   一个读面；允许的 legacy/适配器必须显式登记且默认 off/只读。
3. **冻结“什么是允许的实现方向”**：后续实现只能消费基线，不得反向修改基线，
   也不得把“文档级 fixed”读成“已批准”。

“设计冻结”**不**等于：

- 正式 contract freeze（仍待 CCB/ARB/S7 记录与 freeze/bundle/矩阵登记）；
- AIRR/ADR 批准（S2/S5/S7/C+ AIRR/ADR-MAP-08/09/16 仍为 Draft/Pending）；
- 接口冻结（无任何 shared/RPC/schema 被冻结）；
- 实现授权（AF-2 另立开工授权）；
- 证据或产品可用声明。

### 1.4 状态词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **设计基线已定（R1）** | 本文件已固定设计选择与单一权威边界，后续实现不得自行改变 | 正式批准、接口冻结、实现授权 |
| **文档级审计已清** | 对应 WP 在当前审计文本中无 open blocking/important | CCB/ARB 签收、审计项被接受 |
| **正式 CCB/ARB/S7 待签** | 需要对应主体在独立记录中作出决定 | 本文件可代签、可补签 |
| **freeze/bundle 待登记** | 需更新 `INTERFACE-FREEZE-MATRIX.md`、`modeling-contract-freeze.json`、`contract-bundle.json`、`rpc-validator-freeze.json` | 已冻结、已发布 |
| **实现未授权** | AF-2 未开工；任何功能/测试/RPC/schema/迁移/UI 均未获授权 | 设计基线禁止实现（基线只约束实现，不授权实现） |

### 1.5 输入与当前事实快照（截至 2026-12-11）

1. **Owner 方向记录**：AF-0.1（FZ-01/02/03/06）、AF-0.2（FZ-04/07）、
   AF-0.3（FZ-05）、AF-0.4（FZ-08）均记录“按推荐解 A 批准”；这是**架构方向
   批准**，不是 AIRR/ADR/CCB 正式批准，不是实现授权。
2. **8 份 WP 提案**：WP-01..WP-08 均已起草，均自述 Proposed/Pending；
   所有名字/字段/版本为建议，最终由 ARB/CCB 决定。
3. **冻结设计默认 D1..D8**：均已提出，性质为 Proposed/设计默认，
   **不是决定、不是签收、不是冻结**。
4. **S7 类型附录**：`AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md`
   已创建（Proposed/Pending），逐字段给出 `FeatureFormModelV2`/
   `FeatureCommandDescriptorV2`/`FeatureFormInputV1`/
   `FeatureFormOutputV1`/`UiFieldSpecV1` 的规范形状；**S7 ADR 仍 Draft/Pending，
   shared 类型/导出/CCB 仍待**。`AF-1-FREEZE-DECISION-DEFAULTS-2026-12-11.md`
   §2 D7 已记录附录存在且仍为 Proposed/Pending；附录批准与 CCB 登记
   仍待正式记录。
5. **C+ AIRR 对齐**：`AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
   已记录 2026-12-11 AF-1 对齐（§3.3 单一 resolver 顺序、§5.4 三层稳定码、
   lifecycle 首切片 fail-closed，以及 §1.2/§1.4/§3.2.2/§3.2.3/§7/§9/§10/
   §11/§12 同步）；**仍为 Draft/Pending，AUD2-04 未正式关闭**。
6. **审计快照（以评审包为准）**：当前文档级 **blocking 1**（AUD2-01，
   WP-05/S7 类型）、**important open 2**（AUD2-02 DQ-18/S5-04 范围、
   AUD2-04 C+ AIRR 同步）；第二轮 13 项文档级 fixed；首轮 WP-01/02/03/06
   经复核后文档级 blocking 0（首轮项已修复或转为 CCB/ARB 决策项）；
   R-04 标注为“文档级修复已应用，最终签收待 CCB/ARB”。
   **时间顺序说明**：评审包与第二轮验证之后，S7 附录与 C+ AIRR 对齐才落档；
   它们消除的是“类型未定义/跨文档两套顺序”的文本缺口，**不改变审计矩阵的
   blocking/important 计数，也不构成正式关闭**；正式关闭仍待 CCB/ARB/
   S7 Owner/C+ AIRR Owner 记录。
7. **版本事实**：`LubanFeatureRpcInterface.interfaceVersion = "1.90.0"` 为
   工作树；CCB 未签字、未发布、未启用；本文件所有新增面按 **1.91** 提案，
   不扩 1.90。
8. **Gate/W0/能力账本**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
   Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
   v1 仍是产品默认写路径。

---

## 2. 目的与范围

### 2.1 目的

1. 把 AF-1 的方向批准、WP 提案、冻结默认、S7 附录与 C+ 对齐结果收敛为
   **后续功能逐步实现的设计基线 R1**。
2. 逐域给出 canonical 设计（DB-01..DB-08），使后续 AIRR/ADR/实现/评审
   引用同一组选择，避免各 WP/各实现各自解释。
3. 明确区分“设计基线已定”与“正式 contract freeze/CCB/ARB 签收”，
   防止把 R1 误读为正式冻结、批准、实现授权或证据。
4. 给出变更控制、功能逐步实现规则与冻结判据表，作为 AF-2 及后续特征族
   开工评审的输入。

### 2.2 范围

本基线**只覆盖基于特征的参数化建模架构**，包括：

- 执行权威与计划摘要（DB-01）；
- 历史树/读 DTO/legacy 兼容（DB-02）；
- 端口/输出/`OutputRef`/`outputRevision`（DB-03）；
- Region 身份/resolver/C+ 显式修复（DB-04）；
- Manifest/参数 schema/表单/命令单一来源（DB-05）；
- FeatureOp 信封/preview=commit/undo group（DB-06）；
- 特征编辑/fault/last-healthy 生命周期（DB-07）；
- 持久化/版本/会话边界（DB-08）。

### 2.3 不在范围

- 不实现功能、不写代码/测试/RPC/schema/迁移、不改 UI、不改 flag/默认值。
- 不替代任何 AIRR/ADR；不裁决任何 DQ；不关闭任何审计项；不代签任何记录。
- 不评价实现/性能/视觉/Onshape 1:1；不验证私有 backend/native 状态。
- 不改变 Gate/Stage/release/W0/能力账本；不宣称任何能力 full。
- 不决定 DQ-01/03/16/18/26/33 的正式结果，只记录当前方向与待签项。

### 2.4 版本与产品默认

- **1.90.0 未冻结**：仍是工作树；CCB 未签字、未发布、未启用。
  “1.90 只减不增”是 DQ-01 按推荐签收后的条件规则，不是当前事实。
- **新增面一律按 1.91 提案**：本基线不向 1.90 增加任何内容。
- **v1 仍是产品默认写路径**；v2 能力默认 off；本基线不改变任何默认值。

---

## 3. 基线决定（Design Baseline Decisions）

> 以下 DB-01..DB-08 为 **R1 设计选择**。每项均引用 WP 提案、D1..D8、
> S7 附录和/或 C+ AIRR 对齐；任何“建议/推荐”在正式记录前仍不是批准。
> “禁止”清单是单一权威边界的硬约束，后续实现不得违反。

### 3.0 基线与来源总表

| ID | 主题 | canonical 设计（R1） | 主要来源 | 仍待正式记录 |
|---|---|---|---|---|
| **DB-01** | 执行权威/计划 | 单一 ordered-history evaluator；EDE 仅存储/通知；DAG 计算 dirty/失效；`ExecutionPlan` 私有；planDigest 默认方案 B | WP-01 §0.2/§2；D1；AF-0.1 D-FZ-01；ADR-MAP-08；S2-05 | planDigest 白名单/方案 B；dirty 单一权威；adapter registry |
| **DB-02** | 历史树/读面 | `HistoryRow` 唯一树事实；`historyPosition` 语义；`treeIndex` 显示；`getHistoryTree` additive；legacy 适配；base 统一型 | WP-02 §0.2/§2/§3；D3；AF-0.1 D-FZ-02；S2-01/03/04 | 读 RPC 名/导出集；base 唯一导出名；S2 AIRR |
| **DB-03** | 端口/输出/revision | canonical 运行时 `OutputRef`；definition 权威默认分支 A；`outputRevision` 非递减；单/多输出 main 规则；X-33 interim | WP-03 §0.2/§1.2/§2/§3.4；D2/D4；AF-0.1 D-FZ-03；X-33 | definition 权威；outputRevision 语义；X-33 schema ADR |
| **DB-04** | 身份/修复 | `(scope,sketchId,regionId)` ID-first；signature 仅 matcher；C+ 首切片不含 lifecycle；无自动 re-pin；last-healthy 仅显示 | WP-04 §0.2/§2；D6；AF-0.2 D-FZ-04；C+ AIRR 对齐记录；DQ-33 | resolver 单一顺序；C+ AIRR 批准；错误词表；DQ-33 |
| **DB-05** | Manifest/表单/命令 | registry→manifest→definition→UI descriptor 单一来源；S7 类型采用附录规范形状；S5-04 默认 anchor-only；`paramVersion:0` 只 shadow；legacy 冻结 | WP-05 §0.2/§2/§3.2；D5/D7；S7 附录；AF-0.3 D-FZ-05；S7 ADR | S7 类型批准；DQ-18 范围；form artifact 冻结集 |
| **DB-06** | FeatureOp/preview/undo | additive 命令信封；`baseHistory` 唯一 base；preview=commit 同 plan/digest；operation group 唯一 undo 权威；native tx 物理通道；C7 带/无信封两态 | WP-06 §0.2/§2/§3；D1/D3/D8；AF-0.1 D-FZ-06；S2-05/06；ADR-MAP-09 | planDigest 白名单；base 导出名；组 digest/C7 transport；S2 AIRR |
| **DB-07** | 特征编辑/fault | 创建/编辑同构；结构键只读；一次 `updateParams`=一组 undo；faulted 持久+稳定原因；last-healthy 仅显示；C+ 先、B0/B1 后置；v2 edit fail-closed | WP-07 §0.2/§2；D6/D8；AF-0.2 D-FZ-07；C+ AIRR；DQ-33 | C+ AIRR 批准；fault 持久化位置；last-healthy 导出/BOM 策略；DQ-33 |
| **DB-08** | 数据/版本/会话 | BIS/params 事实；HistoryRow/ports/refs 持久投影不复制 params；checkpoint/version 绑定 rows/ports/refs/pins/journal high-water；不可变 changeset；单写者先行；迁移 HITL/X-30；读零 rebuild/写 | WP-08 §0.2/§2；D8；AF-0.4 D-FZ-08；DQ-20/21；X-30/X-33/X-34 | DQ-20/21；checkpoint binding ADR；BIS 持久化形状；会话隔离 |

---

### DB-01 执行：单一 ordered-history evaluator，EDE 仅存储/通知，DAG 只做 dirty/失效

**基线结论（R1）**

1. **唯一参数化执行权威**是单一 ordered-history evaluator。Phase 1 过渡期在
   私有 modeling-server，目标为 geometry-service；二者共享同一
   `ExecutionPlan`/`planDigest` 语义，切换另立 ADR（WP-01 §2.7）。
2. **EDE 仅存储/通知**：不得执行 feature/op/kernel，不得决定
   cursor/historyPosition、suppression/fault/pending、dirty closure、
   cache validity、output revision，不得形成第二套 undo/树/写路径
   （WP-01 §2.4；D-02 A）。
3. **DAG 是 dirty/失效的唯一计算权威**：只做 producer→consumer 边/cycle/
   前向边/scope 校验、依赖 dirty/affected 集合与失效传播、为
   insert/reorder/delete 提供依赖守卫、为 ports/refs 做单生产者校验；
   **不得**用拓扑排序替代 historyPosition 执行，不得重排执行
   （WP-01 §2.5；D-03 A）。
4. **evaluator 只消费 DAG 的 dirty/affected 集合，按 historyPosition 顺序
   重建/求值**；不得自行推导第二套 dirty，不得改变 DAG 的依赖/失效语义
   （WP-01 §2.5/§4 Q5）。
5. **`ExecutionPlan` 是私有 evaluator 内部事实**，不是跨仓 RPC DTO；
   shared 只暴露经评审的 preview/commit 读面/结果 envelope
   （WP-01 §2.1；D1）。
6. **planDigest 默认方案 B**：FeatureOp 使用独立的 `FeatureOpPlanV1`，
   与 S2-05 `HistoryPreviewPlanV1`（历史编辑 plan）分离；canonical 白名单
   含 base、ordered rows、op payload/params/ports、kernel/solver/config pins；
   是否含 `summary`/额外上下文、intent 如何表达，由 CCB/ARB 在同一记录中定；
   S2-05 不因 FeatureOp 需求 bump schema；同一操作只允许一个 canonical
   digest，若 FeatureOp 包装一次历史编辑，必须把内层 S2-05 `planDigest`
   作为 child reference（D1；WP-01 §2.2；WP-06 §2.4）。
7. **legacy/单链/隐式 cache 只能是显式 compatibility adapter**：默认 off 或
   只读；唯一登记处由 CCB 在 `ADR-MAP-08` 附录与 `EXCEPTIONS.md` 之间二选一，
   另一处只保留指针；adapter 不得获得第二套执行/dirty/undo 权威
   （WP-01 §2.6）。

**禁止**：第二执行器；EDE 执行/决定 dirty/undo/cache；DAG 拓扑重排；
隐藏 cache 读；双 planDigest 并存；把 `ExecutionPlan` 变成 shared DTO。

**来源对齐**：WP-01 §0.2/§2.1-§2.7/§4；D1；AF-0.1 D-FZ-01；
`CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` D-02 A/D-03 A/D-05 A；
ADR-MAP-08；S2-05（Draft/Pending）。

**仍待正式记录**：planDigest 方案 B/白名单（P-04）；dirty 单一权威的
ARB/CCB 记录；compatibility adapter 唯一登记处（P-15）；S2-05/S2-06 AIRR
（P-10/P-13）。

---

### DB-02 历史树：`HistoryRow` 唯一树事实，additive 读面，legacy 显式适配

**基线结论（R1）**

1. **`HistoryRow` 是唯一树事实**：9 类 row / 5 态；状态优先级冻结为
   `rollback-clipped > suppressed > faulted > pending > active`；
   `FeatureTreeEntry` 仅作为 legacy read adapter/兼容投影，不再新增字段语义
   （WP-02 §0.2；AF-0.1 D-FZ-02）。
2. **`historyPosition` 是语义执行序**；`treeIndex` 只做显示投影；`rowId` 是
   不透明文档作用域身份，不得由位置/数组下标/`FeatureTreeEntry.id`/
   `ECInstanceId` 派生（WP-02 §0.2/§3.1）。
3. **新增只读 `getHistoryTree`（工作名，最终由 CCB 定）**，返回
   `HistoryTreeReadResultV1`：canonical `rows` + 显式 `deferredRows` +
   `legacyRows` + 只读 `base` + display-only metadata + diagnostics +
   source 分类；`getFeatureTree`/`FeatureTreeEntry` 保持逐字兼容
   （WP-02 §2.1/§2.2）。
4. **deferred canonical 行显式表示，不静默丢弃**：`queryVariable`/
   `compositePart`/`derived`/`mateConnector`/`directEdit` 五类进入
   `deferredRows`，保留完整 canonical `HistoryRow`，产生
   `history-schema/deferred-row-kind` 非致命诊断，并出现在 `order`/`display`
   中；不得整树无说明失败或静默丢弃（WP-02 §2.3）。
5. **legacy 投影只经唯一全序映射**：`FeatureTreeEntry` → `LegacyHistoryRowV1`
   （不是 `HistoryTreeRowV1`）；仅当 `orderKey` 形成唯一全序时映射到
   `historyPosition`；缺失/重复/无效 `orderKey`、缺 feature identity、
   重复 owner、unsupported rowKind、invalid treeIndex → `legacy-unresolved`，
   不静默猜测；`FeatureTreeEntry.id` 从不是身份；legacy owner 优先
   `featureInstanceId`，否则 v1.87+ `stableId`；legacy 合成 `main` 的
   revision=1 只是读时占位，不是持久 revision（WP-02 §0.2/§3.1）。
6. **base 统一型**：`HistoryTreeReadBaseV1` 与 WP-06
   `FeatureOpBaseHistoryV1` 同形、同 `schemaVersion:
   'map-history-preview-base/1'`、同字段域 `{revision, journalSeq, rowsHash}`；
   默认作为**同一 wire 形状的别名/同一导出类型**；**不保留转换函数**，
   除非 CCB 明确要求保留两个类型名；若保留，只允许一个显式、纯函数、
   逐字段恒等的转换，并登记冻结集；不得重算 `rowsHash`、不得改写
   `revision`/`journalSeq`、不得去掉 `schemaVersion`
   （WP-02 §2.2；WP-06 §2.1；D3）。
7. **读 base 不是写授权**：不携带 ACL/租约/`groupId`/`idempotencyKey`/actor/
   任何授权语义；客户端可把它作为 `FeatureOpCommandV1.baseHistory` 的候选值，
   但服务端必须按当前 head 重做 `revision`/`journalSeq`/`rowsHash` 三重比对
   （冷 base fail-closed、stale 拒绝）（WP-02 §2.2；WP-06 §2.1/§2.2）。
8. **ports 读投影**：`HistoryPortV1` 由 S2-01/S2-02 读投影生成，`ports` 与
   `row.outputs[]` 1:1；单输出 `main`、多输出显式 spec、legacy 合成 main
   规则按 WP-02 §2.5；role/cardinality 唯一权威由 DB-03 决定，WP-02 不另立。
9. **读路径零 rebuild/零写**：不分配 ID、不写 params/BIS/cache/journal/
   undo/push、不触发 rebuild/几何求值；方法 default off/shadow；关闭时返回
   显式不可用（建议 `history/read-disabled`），不得返回空树或伪造 canonical
   rows（WP-02 §2.1/§4.2）。

**禁止**：第二棵树；把 `LegacyHistoryRowV1` 冒充 `HistoryRow`；把 legacy
行塞进 canonical `rows`；静默丢弃 deferred 行；用 `orderKey`/数组下标/
`FeatureTreeEntry.id` 当身份；读 base 当写权限。

**来源对齐**：WP-02 §0.2/§2/§3/§4.2/§6.1；D3；AF-0.1 D-FZ-02；
S2-01/03/04（Draft/Pending）；`history-schema.ts`/`history-contract.ts`
只读事实。

**仍待正式记录**：读 RPC 名/返回形状/导出集（P-14/P-15）；base 唯一导出名
（P-06）；S2-01/03/04 AIRR Owner 批准（P-13）；1.91 列车（P-08）。

---

### DB-03 端口/输出：canonical 运行时 `OutputRef`，definition 权威默认分支 A，`outputRevision` 非递减

**基线结论（R1）**

1. **canonical 运行时输出引用 = `history-contract.ts` 的 `OutputRef`**：
   `{scope, featureId, portId, outputRevision, kind, bodySetId?, instancePath?}`；
   身份由 `(scope, featureId, portId, instancePath?)` 决定；
   `outputRevision` 是 revision pin，不参与身份比较；`featureId` 不得回退
   `id`/`stableId`/`bodyKey`/ECInstanceId；`portId` 不得由数组位置/序号派生
   （WP-03 §2.1；AF-0.1 D-FZ-03）。
2. **definition 权威默认分支 A**：S5-03 `FeatureDefinitionPortV1` 是
   definition/role/cardinality 的唯一权威；role 推导按现状（单输出或
   `portId === "main"` → `main`，否则 `additional`；重复 main 以
   `feature-definition/multiple-main-ports` 拒绝；重复 portId 以
   `feature-definition/duplicate-port` 拒绝）；`FeatureOutputPort` 保留为
   **legacy/definition 投影**，不新增第二套 role 推导；form outputs 与读面
   均映射 S5-03 权威（WP-03 §1.2；D2）。
   - **1.91 public read projection/导出**：在“导出 `FeatureDefinitionPortV1`
     + `FeatureDefinitionPortRole` + `FeatureDefinitionOutputKind`（及必要
     角色常量）”与“定义只读投影，把 role/cardinality 展平进
     `HistoryPortV1`/`FeaturePortReadV1`”之间只选一种；不得第三套
     （WP-03 §3.4；D2）。
3. **`outputRevision` 非递减、按策略推进**：
   - `increment-per-evaluation`：每次成功求值递增；
   - `stable-per-version`：仅当 definition/params 版本 pin 变化时分配新值，
     同版本重复求值复用；
   - `content-addressed`：仅当内容 hash 变化时分配新值，内容相同复用；
   - 同一逻辑输出 `(scope+featureId+portId+instancePath?)` 的 canonical 整数
     跨求值**非递减**，不是每次严格递增；revision 不是身份/内容哈希/
     `historyPosition`/`rowId`/ECInstanceId（WP-03 §2.3；D4）。
   - `luban-cad/packages/shared/src/modeling/output-revision.ts` 的
     “monotonically increasing”注释/契约版本，必须在 FeaturePort/
     OutputRevision schema ADR 中按 non-decreasing 解释并同步；这是契约决定，
     不能只改注释（D4；R-05）。
4. **单输出/多输出 main 规则**：
   - 单输出 feature：必须恰有一个 `role:"main"` 端口；读面
     `history-schema/single-output-requires-main`；
   - 多输出 feature：每个 output 显式声明 port；允许零或一个 `main`；
     其余 `additional`；
   - 零 `main` 合法但**不等于默认输出**；下游必须显式绑定 portId；
   - 多输出多个 `main` 拒绝；`portId:"main"` 只允许 `role:"main"`；
     多输出缺显式 spec 拒绝（`history-schema/multi-output-requires-explicit-ports`）；
   - legacy 单输出读时合成 `main`，标记 `legacyMainSynthesized`，不批量改写
     （WP-03 §2.4）。
5. **X-33 interim 保持**：`TopologyBinding.outputRevision` 仍寄存
   `DocumentIdentity.jsonProperties.luban.outputRevision`；迁移窗口未开；
   迁移前**不宣称严格 FeaturePort/多输出**；迁移必须等 FeaturePort/
   OutputRevision schema ADR 批准，并带 id-map/回读/回滚 fixture
   （WP-03 §2.7；D8；DQ-26）。
6. **读投影 `HistoryPortV1`**：`{featureId, featureIdKind, portId, revision,
   kind, cardinality, role}`；与 `row.outputs[]` 1:1；revision 精确相等；
   不得读面自行发明 role/kind/cardinality；不得把 legacy 合成 main 当持久事实
   （WP-02 §2.5；WP-03 §1.2/§3.4）。

**禁止**：第二套 canonical 运行时输出引用；在 `FeatureOutputPort` 与 S5-03
之外新增第三套 definition；按数组位置/序号/`bodyKey` 当身份；把
`outputRevision` 当身份或 stale-base pin；在 X-33 迁移前宣称严格
FeaturePort/多输出；用 last-healthy 冒充 current output。

**来源对齐**：WP-03 §0.2/§1.2/§2.1-§2.7/§3.4/§4/§5；D2/D4；
AF-0.1 D-FZ-03；`EXCEPTIONS.md` X-33；ADR-MAP-22（1.0.5 output record）。

**仍待正式记录**：definition 权威最终记录/导出路线（P-05）；
`outputRevision` 非递减与注释同步（P-07）；X-33 schema ADR/迁移窗口（P-11）；
S2-02 AIRR（P-13）。

---

### DB-04 身份/修复：`(scope, sketchId, regionId)` ID-first，signature 仅 matcher，C+ 首切片 fail-closed

**基线结论（R1）**

1. **Region 身份 = `(scope, sketchId, regionId)` 的唯一 ID 命中**；
   `scope` 必须 fully pinned 且与消费上下文一致；`paramsVersion:2` 是版本门，
   不是身份；`signature` 是 ID 命中后的**必需 matcher**，不是候选搜索键；
   ID 缺失时不得凭 signature 选候选（WP-04 §2.1；AF-0.2 D-FZ-04）。
2. **禁止 area/index/centroid/nearest/ordinal/bbox/loop 顺序作为候选搜索或
   身份**；`SketchOutputRegion.area` 只允许诊断展示；禁止 ID 复用；
   禁止静默 retarget/静默丢弃/静默吸收 Region；禁止把 last-healthy 或最后
   一次成功 output 当当前 output（WP-04 §2.1/§2.7）。
3. **单一 canonical resolver 顺序（推荐，待 ARB/CCB）**：
   `parse/paramsVersion → scope → sketchId → feature-level output 门 →
   regionId 唯一命中 → signature → sketchRevision → designHash → current`；
   第一个失败即返回，后续步骤不再猜测；feature-level `output-unavailable`
   优先于任何 per-ref 原因；`regionId` 必须在 revision/designHash 之前，
   避免把“缺失”误报为“仅陈 pin”（WP-04 §2.2；C+ AIRR §3.3 已按此顺序
   做文档级同步）。
   - 现有 `matchSketchOutputRegionRef`（revision-first、无 lifecycle）与
     `resolveRegionRef`（ID-first、无 designHash）必须收敛为这一单一入口；
     两者降为内部步骤/legacy 只读适配器，不再作为身份权威被新代码直接调用；
     不得长期保留两个可独立决定“ref 指向哪个 Region”的公开入口
     （WP-04 §2.2 Q1/Q2）。
4. **`designHash`/`sketchRevision` 是设计头 pin，不是身份**：Phase 1 建议
   二者都对 feature 消费做等值 pin；`designHash` 当前在 RegionRef 解析路径
   中无 shared 执行点，必须形成单一执行点；R1 按 WP-04 §2.3 Q3 **推荐 A**
   记录（canonical resolver facade 用当前 output/头的 `designHash` 比较，
   不改 `IdentityLifecycleRecord` schema），正式 Q3 决定待 ARB/CCB；任何把
   硬 pin 改为可选/下界/provenance 的方案都是语义变更，必须 CCB + 版本化 +
   旧/新栈矩阵（WP-04 §2.3 Q3/Q4）。
5. **C+ 首切片不含 lifecycle/lineage**：不读取 `IdentityLifecycleRecord`，
   不读取 split/merge lineage，不推断 deleted/retired；按当前 output 的
   `regionId` 命中/缺失/多命中分类；需要 lifecycle 语义时只返回稳定 fallback
   `web-sketch-v2-repair/ref-lifecycle-unavailable`（web 读侧草案短名，
   不是 wire 码；最终拼写由 CCB-5 裁决；不得与旧工作名并存）；首切片不得
   发送 deleted/retired/lineage 码；不得把“无记录”当 deleted/retired
   （D6；WP-04 §2.2/§2.10；C+ AIRR §3.3/§5.4）。
6. **C+ 显式修复契约**：仅对 active、非 suppressed、非 rollback-clipped、
   stored params 含全 pin v2 refs 的 extrude/revolve/boolean `regionRefs`、
   loft `sectionRefs`、sweep `profileRegionRefs` 提供入口；缺失/歧义/签名不符
   必须由用户显式替换/移除，新增 Region 不被自动吸收；ref 集变化只来自用户
   显式动作；每特征恰一次 `updateParams`、一次 undo；失败/取消零写；结构键
   只读；提交前基线复验（web 诊断 `web-sketch-v2-repair/base-stale`；wire
   拒绝码走 `feature-op/stale-base` 或既有 `sketch/base-stale`，由 CCB 统一
   词表二选一）（WP-04 §2.4-§2.10；WP-07 §2.6）。
7. **base pin 单一信封**：C+ 第一切片只用“诊断时捕获 pins + 提交前复验 +
   服务端现有校验”，**不新增** feature 编辑/修复的 `baseRevision`/
   `expectedBase`/`baseSketchRevision`/`baseDesignHash`/`baseJournalSeq`
   第二形状；有序历史 base 唯一为 WP-06 `FeatureOpCommandV1.baseHistory`；
   读 token 引用 WP-02 `base: {revision, journalSeq, rowsHash}`；未来若加
   feature source pins，只能进入 WP-06 统一信封 + 独立 CCB（WP-04 §2.9；
   WP-06 §2.1；D3）。
8. **无自动 re-pin（当前）**：B0（`designHash` 内容相等、几何不变）与
   B1（身份存活、内容变化）后置；仅在 CCB 批准、独立版本/flag、全部身份
   条件满足时允许；缺失/歧义/lineage 不唯一一律 fail-closed；自动路径不得
   读路径隐式写 params，持久化重写必须走标准 `updateParams`/EditTxn
   （WP-04 §2.8；WP-07 §2.7；D8）。
9. **last-healthy 仅显示**：不作为 current output、不参与下游消费、不用于
   修复诊断/重选；可在视口/树/检查器以“最后成功（陈旧）”警告显示；测量/
   导出/BOM 策略由 Owner 另定（DB-07）；不得自动回退（WP-04 §2.7；
   WP-07 §2.5；AF-0.2 D-FZ-04）。
10. **C+ AIRR 对齐状态**：C+ AIRR 已于 2026-12-11 在自身文件内按 WP-04
    §2.12 完成 §3.3/§5.4/§1.2/§1.4/§3.2.2/§3.2.3/§7/§9/§10/§11/§12 的
    文档级同步；这**不是** C+ AIRR 批准、不是 AUD2-04 关闭、不是
    ARB/CCB 签收；正式状态仍为 Draft/Pending。

**禁止**：按面积/下标/质心/最近几何/包围盒/signature 选候选；lineage 自动
跟随；用 instanceKey/seed 单独定位；自动吸收/丢弃 Region；用 last-healthy
当 current；读/重建路径隐式写 params；第二套身份/写/undo 权威。

**来源对齐**：WP-04 §0.2/§0.3/§2.1-§2.10/§2.12/§2.13；D6；
AF-0.2 D-FZ-04；`AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
（AF-1 对齐记录、§3.3、§5.4）；DQ-33。

**仍待正式记录**：canonical resolver 单一入口/顺序（P-03）；
C+ AIRR Owner 批准与 AUD2-04 正式关闭（P-03）；DQ-33 正式决定（P-12）；
错误码分层/优先级（P-15）；lifecycle 后续 web 读面（后续提案）。

---

### DB-05 Manifest/表单/命令：registry→manifest→definition→UI descriptor 单一来源

**基线结论（R1）**

1. **单一元数据链**：`PartStudioInterfaceRegistry`（authoring，版本化）→
   versioned Feature Manifest → `FeatureDefinitionV1`/`OpDefinitionV1` +
   `FieldSpec`/params schema → 只读 `FeatureUiDescriptorV2`（form model/
   command descriptor/tree metadata）→ 通用表单壳/字段渲染器、ribbon/
   palette/快捷键/Agent、树行显示。UI 只读；**不手写第二套字段/默认/条件/
   校验/命令/能力表**（WP-05 §2.1；AF-0.3 D-FZ-05）。
2. **Form model = build-time 生成 + shared 可校验 artifact**（DQ-19 推荐 A）：
   由同一 registry/manifest 生成、check-in、CI diff=0；shared 只导出经
   CCB 批准的只读类型/校验器/reader；web 不在运行时自造或手改 artifact
   （WP-05 §2.2）。
3. **S7 类型采用附录规范形状**：
   `AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md` 逐字段给出
   `FeatureFormModelV2`、`FeatureCommandDescriptorV2`、
   `FeatureFormInputV1`、`FeatureFormOutputV1`、`UiFieldSpecV1` 的规范形状；
   - `FeatureFormInputV1` = S5-03 `FeatureDefinitionInputV1` 的槽名/别名，
     不是第二套输入 DTO；
   - `FeatureFormOutputV1` = definition 端口四字段投影
     `{portId, kind, cardinality, role}`，绑定 DB-03 的 definition 权威，
     不是第三套端口；
   - `structuralKeys` 复用 S5-03 `FeatureDefinitionStructuralKeyV1`；
   - `UiFieldSpecV1` 由 S7 ADR §5.1 唯一定义，`FieldSpec`/
     `validateFeatureParamsAgainstSchema` 是最终校验权威；
   - `definitionVersion` 为 `number?`（整数），不得写入
     `'feature-definition/1'` schema 字符串；
   - `capabilityState`/`gatedReasonKey` 是能力账本/证据门的只读投影，
     不进入 authoring 输入/摘要；
   - form entry 恰四字段 `{readiness, formModel, command, formModelDigest}`，
     命令字段只在 `command` 中出现一次 （S7 附录 §2-§9；WP-05 §2.2.1）。
   - **S7 ADR 仍 Draft/Pending；shared 类型/导出/CCB 仍待**；附录存在不等于
     S7 类型已定义/已批准/已冻结；AUD2-01 仍为 blocking，但其“类型未定义”
     的文本缺口已由附录消除（D7；S7 附录 §10/§14）。
4. **S5-04 默认 anchor-only**：只提供 manifest/form contract anchor 与
   form artifact digest 的只读握手（工作名 `getFeatureContractAnchor`，或既有
   Feature RPC 上的 additive anchor 字段；方法名/签名由 CCB 定）；
   `paramsVersion`/`paramsDigest`/ports/history 的 additive 字段或读 DTO
   **明确归 WP-02/WP-03**；WP-05 不重复定义；读路径零写（D5；WP-05 §2.3）。
5. **`paramVersion:0` 只 shadow**：当前 21/21 manifest 条目为占位 0，
   formSchema 无条件/互斥/选择约束，无 live 默认/条件证据；在每类型
   `paramVersion > 0` + formSchema-v2 + 明确默认/条件/单位/顺序/选择约束
   证据 + live 证据 + 契约提升 + CCB 之前，只允许 shadow/test-only form model；
   **不得用占位 schema 生成产品默认值/禁用态**；manifest `paramVersion` 与
   RPC `ParamsEnvelope.paramsVersion` 不是同一版本概念，不得混用
   （WP-05 §2.4；D5）。
6. **legacy `getFeatureFormModel` 冻结**：保留旧客户端读兼容，不再新增消费方，
   不扩展为 v2 表单源；删除只在 C5 且全类型迁移后；现有 `FeatureDialog` 与
   8 个专用对话框只修 bug，不新增字段/默认/条件/校验/载荷；**唯一例外**是
   若 CCB 选择 C+ AIRR §3.2.2 的“同一 `FeatureDialog` repair 变体”，它只
   允许修改契约允许的 ref 槽位、结构键只读、不新增字段/默认/条件/校验/
   载荷、一次 `updateParams`/一次 undo、失败/取消零写；否则 C+ 使用独立
   修复对话框（WP-05 §2.7；AUD2-16）。
7. **命令/能力/Agent 单一投影**：ribbon、命令搜索、快捷键表、Agent 工具
   白名单共用同一 `FeatureCommandDescriptorV2` 列表；`capability.key ==
   commandId`（S5-01 已校验）；`capabilityState` 只读投影自能力账本/证据门，
   `gated`/`blocked-*` 诚实显示，不提供假入口，UI 不得自造 full；快捷键只
   登记有 live 证据的项；迁移期手写 `ribbon-registry` 只作 shadow 对照
   （WP-05 §2.5）。
8. **结构键/创建编辑同构/preview=commit**：结构键编辑只读（S5-03 形状）；
   创建/编辑共用同一 `FeatureFormModelV2`/渲染器/校验路径；表单预览/提交
   共享 DB-06 的 `validate→plan` 与 `planDigest`；表单不持有第二套 plan/
   undo/预览/校验状态（WP-05 §2.6）。

**禁止**：第二套 form/command/field/default/validation/ability 表；运行时
手写 artifact；用占位 manifest 生成产品默认/禁用态；UI 自造 full/gated；
在 UI/WP-05 重铸 ports/structural 身份；把 S7 附录存在读成批准/冻结。

**来源对齐**：WP-05 §0.2/§2.1-§2.7/§3.2/§4；D5/D7；
`AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md`；
AF-0.3 D-FZ-05；S7 ADR（Draft/Pending）；DQ-18/19。

**仍待正式记录**：S7 ADR 类型与槽位批准、shared 导出、S7-CCB-01/02/06
（P-01）；DQ-18/S5-04 单一范围（P-02）；form artifact 冻结集/摘要规范
（P-01/P-15）；21 类型 `paramVersion` 分批与 live 证据（P-15）。

---

### DB-06 FeatureOp/undo：additive 信封，`baseHistory` 唯一 base，preview=commit，operation group 唯一 undo 权威

**基线结论（R1）**

1. **additive 命令信封**：在既有 `FeatureOp` 之外增加
   `FeatureOpCommandV1`（单 op）与 `FeatureOpGroupCommandV1`（多 op 组），
   不替换 `FeatureOp` 本身；`opId`/`baseHistory`/`idempotencyKey`/
   `expectedPlanDigest`（组为逐成员 + 可选组级）进入信封；
   `clientActor` 只作关联提示，服务端必须从认证上下文派生/覆盖 actor；
   `groupId` 由服务端受理时绑定；客户端不得决定授权/组/归因
   （WP-06 §0.2/§2.2；AF-0.1 D-FZ-06）。
2. **`baseHistory` 是唯一有序历史写 base**：
   `FeatureOpBaseHistoryV1 = {schemaVersion: 'map-history-preview-base/1',
   revision, journalSeq, rowsHash}`；与 WP-02 读 base 统一型（DB-02）；
   服务端必须按当前 head 重做 `revision`/`journalSeq`/`rowsHash` 三重比对；
   冷 base `feature-op/cold-base-unavailable`、stale `feature-op/stale-base`、
   非法 `feature-op/invalid-base`，均在执行前拒绝、零写；`baseHistory` 的
   `schemaVersion`/`revision`/`journalSeq`/`rowsHash` 全部必填；缺任一
   fail-closed（WP-06 §2.1/§2.2；D3）。
3. **preview=commit**：preview 与 commit 调用同一服务端 validate→plan
   构建器；同一被受理输入必须返回同一 canonical `planDigest`；preview
   零副作用（不写设计/几何/cache/ID/OpLog/journal/undo/push/协同事件；
   冷 base fail-closed；不 ensureWarm；不读 last-healthy 冒充 current）；
   commit 携带 expected digest，stale/plan 变化在执行前拒绝、零写
   （WP-06 §2.4；AF-0.1 D-FZ-06）。
4. **planDigest 默认方案 B（与 DB-01 同一决定）**：`FeatureOpPlanV1` 为
   evaluator 私有；shared 只冻结 `planDigest` wire 形状
   （`sha256:` + 64 位小写 hex）与 preview/commit 结果字段；S2-05
   `HistoryPreviewPlanV1` 保留为历史编辑 plan，不改 schema；同一操作只允许
   一个 canonical digest；多 op 组的 `expectedGroupPlanDigest` 只组合成员
   `planDigest`（`{schemaVersion:'feature-op-group-plan/1', members:[{opId,
   planDigest}]}` 的 sha256），逐成员仍必须可独立校验/归因；组级 pin 不替代
   成员 pin（D1；WP-06 §2.2 第 9 条/§2.4）。
5. **operation group/CommandJournal 是唯一用户可见 undo 权威**；native
   `BriefcaseTxns` 是物理通道；一组可含多个 FeatureOp、多个 native txn 与
   EDE indirect writes，但一次用户动作/accept/cancel **恰好一个 undo 项**；
   失败/取消零变更、无半成功、无孤儿输出/半写 journal；preview/Final/
   内部迁移/rebuild 不进用户 undo；undo/redo 以新事件追加，不重用
   journalSeq（WP-06 §2.5；ADR-MAP-09）。
6. **C7 `applyFeatureOps` 两态**：
   - 携带 `FeatureOpGroupCommandV1` 时，C7 是**新组的 transport**：一次调用
     受理一个用户命令组，服务端绑定一个 `groupId`、生成一张 command
     receipt 与多个 plan child receipts；组可跨多个 native txn；
   - 不带信封时，C7 保留 v1.86 **legacy adapter** 语义；enforce 下该模式
     默认 off/只读；旧注释“all members share one native undo operation”
     不得作为目标组契约；
   - 二者不得同时成为两套组权威（WP-06 §2.5）。
7. **receipt 两层**：`FeatureOpReceiptV1`（command receipt，对齐
   ADR-MAP-09 `CommandReceipt`）与 `FeatureOpPlanReceiptV1`（plan/child
   receipt）；不另立同名不同义 receipt；幂等优先：先按
   `idempotencyKey + payloadHash` 查已提交 receipt，命中返回原 receipt，
   即使 base 已前进也不按 stale 拒绝、不重放执行；同 key 不同 payload
   `feature-op/idempotency-conflict`（WP-06 §2.2/§2.3）。
8. **one-undo 当前 off**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 保持 off；在
   `SKETCH_V2_OUTPUT_MODE=enforce` 的产品启用批次同批默认 on；不独立翻 on，
   避免半启用状态；DQ-03 正式记录待 Owner+CCB（D8；WP-06 §2.7）。

**禁止**：第二套命令 DTO/base/幂等/undo 状态机；客户端决定 actor/groupId/
授权；无信封写被静默执行；`ok:true + status=1` 假成功；一个 digest 覆盖整组
却无法逐成员校验；preview 产生持久副作用；native tx 变成第二用户 undo 权威。

**来源对齐**：WP-06 §0.2/§2.1-§2.7/§3；D1/D3/D8；AF-0.1 D-FZ-06；
S2-05/S2-06（Draft/Pending）；ADR-MAP-09；WP-02 §2.2（base 统一型）。

**仍待正式记录**：planDigest 方案 B/白名单（P-04）；base 唯一导出名（P-06）；
多 op 组 digest/C7 transport（P-15）；S2-05/S2-06 AIRR（P-10/P-13）；
DQ-03 one-undo 时点（P-09）；X-15 push/autosave 边界（P-15）。

---

### DB-07 特征编辑/fault：创建/编辑同构，一次 `updateParams`=一组 undo，faulted 持久，last-healthy 仅显示

**基线结论（R1）**

1. **创建/编辑同构**：同一 form model/字段渲染器/校验路径；编辑模式只读
   结构键，只有契约明确允许的引用槽位可经 C+ 修复入口显式修改；结构键清单
   以 manifest/definition 为唯一来源，不在 UI 按 `featureType` 手写分支长期
   漂移（WP-07 §2.1；AF-0.2 D-FZ-07）。
2. **编辑=一次 `FeatureOp.updateParams`=一个 EditTxn=一个用户可见 undo 组**：
   不得一次操作拆成多次 updateParams，不得夹带其它特征的结构变更；失败/
   取消/校验拒绝零写；成功由服务端/evaluator 推进行级
   `paramsVersion`/`paramsDigest` 与 output revision；web 只声明已有载荷的
   digest，不自行生成/推进 revision；undo 权威按 DB-06，不另造
   （WP-07 §2.2）。
3. **stale base 拒绝**：第一切片用 UI 侧捕获 pins + 提交前复验 + 服务端现有
   校验；本批不新增 feature 编辑/修复的第二套 base 形状；有序历史 base 唯一为
   WP-06 `FeatureOpCommandV1.baseHistory`；读 token 用 WP-02
   `base: {revision, journalSeq, rowsHash}`；未来 feature source pins 只能进
   WP-06 统一信封 + 另立 CCB；等值语义，不得“大于等于”；undo/redo 后旧 base
   永远 stale（WP-07 §2.3；D3）。
4. **faulted 持久 + 稳定原因**：唯一状态语义沿用 canonical `HistoryRow` 五态
   与优先级；`faulted` 由 evaluator 产生、服务端持久化，带
   `code`/`cause`（`reference`/`evaluation`/`writeback`/`upstream-blocked`）、
   `failedRevision`/`diagnostics`/`lastHealthyOutputRevision`/
   `releaseBlocked:true`；`faulted` 行保留 `params` 与特征 ID/名称/历史，
   不得删除/改写 params，不得以“删除后重建”作为唯一恢复；web/树只读投影，
   不得由 `Status=1` 反推具体原因（WP-07 §2.4）。
5. **last-healthy 仅显示**：可显示“最后成功（陈旧）”警告；不得作为 current
   output、不得被下游特征/端口消费、不得参与修复诊断；**默认不导出、不进
   BOM、不参与测量**；测量/导出/BOM 的最终策略由 **Owner** 决定（ARB 可
   评审；AF-0.2 D-FZ-04 只记录方向；WP-07 §2.5）。现状
   `getMassProperties` 仍可读到最后成功几何，是已知产品缺口；R1 不宣称该
   缺口已修复，也不以 last-healthy 冒充成功。
6. **C+ 先、B0/B1 后置**：C+ 显式修复是第一切片；B0（designHash 内容相等、
   几何不变）/B1（身份存活、内容变化）仅在 CCB 批准、独立版本/flag、全部
   身份条件满足时允许；缺失/歧义/lineage 不唯一一律 fail-closed；自动路径
   不得读路径隐式写 params（WP-07 §2.6/§2.7；DB-04）。
7. **edit-to-creation/Final/paused 归 FZ-02**：作为历史编辑/状态语义统一
   设计，不另造 cursor/状态机；S2-04 已将这三项列为 deferred，不进入 C+
   首切片（WP-07 §2.8）。
8. **不改变现有 v2 edit fail-closed**：v2 feature edit 正路径、v2 草图 edit
   提交门、`paramsV2.hasV2` 禁写与所有既有默认行为保持不变；任何解禁必须
   先有独立 AIRR/ADR、AF-2 开工授权与真栈证据（WP-07 §2.9）。

**禁止**：第二套编辑/预览/undo/fault 状态/选择/端口权威；用 `status` 数字
反推原因或用 web 诊断冒充私有求值码；读路径隐式写 params（含 re-pin/repair）；
失败时返回“成功 + 旧几何”或静默 no-op；自动丢弃缺失 ref/自动吸收新增
Region/按几何巧合匹配；把 last-healthy 当 current output 或修复诊断输入。

**来源对齐**：WP-07 §0.2/§2.1-§2.10/§5；D6/D8；AF-0.2 D-FZ-07；
C+ AIRR（Draft/Pending；2026-12-11 文档级对齐）；DQ-33。

**仍待正式记录**：C+ AIRR Owner 批准（P-03）；DQ-33（P-12）；fault 持久化
位置（P-15）；last-healthy 导出/BOM/测量最终策略（P-16）；S2-04 状态接入
方案（P-13）。

---

### DB-08 数据/版本/会话：BIS/params 事实，HistoryRow/ports/refs 持久投影，checkpoint/version 绑定

**基线结论（R1）**

1. **三层分离**：BIS/iModel 提供文档/版本/ACL/元素身份事实；feature/sketch
   `params` 是设计事实；`HistoryRow`/ports/refs 是**持久投影/身份**；
   几何/BRep/cache/tessellation/last-healthy 指针是**派生**；同一语义不得
   双持久化（例如同一草图既存 `params` 又存 native geometry stream）
   （WP-08 §2.1；AF-0.4 D-FZ-08）。
2. **HistoryRow 持久投影只承载身份/顺序/状态/引用**：
   `HistoryRowProjectionV1 = {row: HistoryRow, persistence: {workspaceRef,
   rowStateRevision, designRecordRef: {paramsVersion, paramsDigest}}}`；
   canonical 行逐字段原样，不另立第二套行事实；持久化只增加明确的持久化
   元数据，**不复制 params 作为第二设计事实**；`rowStateRevision` 是行级
   并发 revision，与有序历史 revision/`SketchRevision`/`OutputRevision`
   不同域；`workspaceRef` 只是分区/作用域，不是身份；具体 BIS
   element/aspect 形状由独立 ADR 决定（WP-08 §2.2）。
3. **checkpoint/version 绑定**：Version = 不可变 changeset + **真实
   checkpoint**；Named Version 是 Version 的展示名/指针；应用层绑定记录
   （工作名 `CheckpointBindingV1`）必须覆盖 checkpointId、changesetId/
   index、`manifestHash`、design head（文档级或 workspace-set 显式作用域）、
   **`sketchDesignPins`**（`sketchRevision`/`designHash`/`solvedHash?`/
   `outputHash?`，按 `sketchId` 排序，`pinSetHash` 必填）、history/ports/
   refs 摘要（`rowsHash`/`portsHash`/`refsHash`）、journal high-water 与
   schema 版本；回读必须同时验证物理 checkpoint 与绑定记录，缺一即
   fail-closed；未 ready 的 checkpoint 显式等待/拒绝，不得返回假快照或
   “幽灵行”（WP-08 §2.3；D8）。
4. **不可变 changeset**：append-only；`parentId + prevHash + SHA-256 + size`
   组成可验证链；禁止修改 id/parentId/index；complete 只在 blob 存在/大小/
   哈希校验通过后成立；生产环境需 DB 侧只读角色/触发器兜底；push/autosave
   窗口显式，UI 显示未保存状态；push/autosave 不得静默破坏用户可见 undo；
   X-15 仍为登记例外，关闭条件随本 WP 评审（WP-08 §2.4；WP-06 §2.6；
   `EXCEPTIONS.md` X-15）。
5. **单写者先行**：当前单写租约/单 briefcase 只支撑单写者；多用户/多 session
   之前必须完成 per-session IPC 路由/requestId 域、per-session briefcase、
   per-session Editor/undo、server-authoritative 所有权（租约/fencing/TTL/
   回收）与各入口 ACL/PEP；在此之前不承诺协作/presence/comments
   （WP-08 §2.5；AF-0.4 D-FZ-08）。
6. **迁移显式/可分类/可回滚**：先只读盘点/dry-run/report；执行迁移另立
   HITL、备份与回滚；可映射/需复核/仅重建三分类；不可映射走
   recreate-only/X-30；不批量改写旧文档；迁移/回滚不伪装成用户 undo；
   X-30 扩展到非映射 v1 仍待 DQ-20；X-32 直接服务调用不是跨阶段
   all-or-nothing；C4 真实盘点/迁移/备份/回滚未做，C5 未启动
   （WP-08 §2.6；D8）。
7. **读路径零 rebuild/零写**：树/诊断/ports/版本回读/迁移 report 不得触发
   求值/几何写/cache 持久写/ID 分配/journal 追加/undo/push/ACL 变更；
   冷开确定：cache 冷时读取最后持久投影或 fail-closed，不做隐式
   `ensureWarm` 写几何；预热必须是显式 job/操作；不把 last-healthy 冒充
   current；非 active 行/端口不暴露 valid output；未知 schema/版本
   fail-closed（WP-08 §2.7）。
8. **EDE/journal/native tx 权威**：EDE 仅存储/通知；`CommandJournal` 是
   命令/审计与用户可见 undo 的协调权威；native `BriefcaseTxns` 是物理事务
   通道；checkpoint/version 绑定 journal high-water，不复制 journal 事件、
   不把 native undo 状态当版本事实；不得出现第二版本/undo/历史权威
   （WP-08 §2.8）。
9. **HA/DR/备份不在本基线宣称范围**：RPO/RTO、拓扑与演练数值须由 Gate 0/
   Owner 另行批准；本基线不写数字、不宣称可用；生产对象存储/Postgres
   HA/PITR 仍为 BLOCKED-EVIDENCE（WP-08 §2.9）。

**禁止**：同一设计语义双持久化；用 cache/EDE 行/几何流作为设计/版本事实；
HistoryRow 复制 params；用显示顺序/数组下标/ECInstanceId 作为持久身份；
无回读验证的 checkpoint/version；把迁移/回滚伪装成用户 undo；第二版本/
undo/历史权威；先承诺多用户协作。

**来源对齐**：WP-08 §0.2/§2.1-§2.10/§4；D8；AF-0.4 D-FZ-08；DQ-20/21；
`EXCEPTIONS.md` X-15/X-30/X-32/X-33/X-34；ADR-MAP-22（1.0.5 output
record）；私有 BIS/持久化实现不在公共仓冻结集。

**仍待正式记录**：DQ-20/DQ-21（P-15）；checkpoint binding ADR/freeze
（P-15）；BIS/params/history 持久化形状（P-15）；会话隔离里程碑（P-15）；
X-33 迁移窗口（P-11）；release/provenance（P-14）。

---

## 4. 正式待签收/未冻结项

> 本节列出 R1 **不能代替**的正式记录。每项均为“未完成不影响 R1 作为设计
> 基线，但影响正式 contract freeze/CCB/ARB 签收与 freeze/bundle 登记”。
> 任何签字必须落在独立记录（Owner 决定记录/ARB 签字页/CCB 记录/S7 Owner
> 记录/C+ AIRR Owner 记录）；不得在本文件上补签，不得把 R1/设计默认读成
> 已决。

### 4.1 必须正式签收的 top 项

| ID | 待签收项 | 正式 owner | 当前状态 | 未完成的影响 |
|---|---|---|---|---|
| **P-01** | S7 ADR 批准 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`/`UiFieldSpecV1` 与 `FeatureFormInputV1`/`FeatureFormOutputV1` 槽位；shared 类型/导出/CCB 登记 | S7 Owner/ARB（ADR）；CCB（freeze） | 附录已创建（Proposed/Pending）并给出规范形状；S7 ADR 仍 Draft/Pending；shared 未定义；AUD2-01 仍 blocking（“类型未定义”文本缺口已消除，但正式关闭未完成） | DB-05 不能正式冻结；AUD2-01 不能关闭；manifest-driven 表单不能进入 1.91；S7 相关冻结集不能登记 |
| **P-02** | DQ-18/S5-04 单一范围（anchor-only / additive fields / ports+history read DTO / 新方法） | CCB/ARB | Pending；R1 采用设计默认 anchor-only（D5）；`AF-1-CONTRACT-FREEZE-PREP` 的 WP-05 交付物仍写 ports/history（需文档 owner 同步）；AUD2-02 仍 important open | 冻结面无法确定；AUD2-02 不能关闭；可能重复定义读面/第二套 DTO |
| **P-03** | C+ AIRR Owner 批准；AUD2-04 正式关闭；canonical resolver 单一入口/顺序与错误词表 ARB/CCB 记录 | C+ AIRR Owner（AIRR）；ARB/CCB（resolver/词表） | C+ AIRR 仍 Draft/Pending；2026-12-11 已在自身文件完成 §3.3/§5.4 等文档级对齐（AUD2-04 跨文档分叉的文本处理），但 **AUD2-04 未关闭** | C+ 不能一致实现；DB-04 不能正式冻结；WP-04/AIRR 两套顺序/词表风险未正式消除 |
| **P-04** | planDigest canonical 输入白名单与方案 A/B；S2-05 是否 bump/intent 词表 | CCB/ARB；S2-05 域保持需 DQ-16 Owner 记录 | 未决；R1 采用设计默认方案 B（D1）；WP-01/WP-06 引用同一决定 | preview=commit 无正式 canonical digest；可能出现双 digest；DB-01/DB-06 不能正式冻结 |
| **P-05** | definition 权威最终记录（分支 A：S5-03 `FeatureDefinitionPortV1`）与 1.91 导出/只读投影路线 | CCB/ARB（authority）；CCB（export/freeze） | 未决；R1 采用设计默认分支 A（D2） | role/cardinality 来源不确定；DB-03/DB-05 与 `HistoryPortV1` 不能正式冻结；第二套 definition 风险 |
| **P-06** | base 类型统一/别名/导出（统一型 vs 转换型；唯一导出名） | CCB/ARB | 未决；R1 采用设计默认统一型（D3）；WP-02/WP-06 已同形同 `schemaVersion` | 读 base 与写 base 类型不闭合；DB-02/DB-06 不能正式冻结；客户端可能拼/猜 base |
| **P-07** | `outputRevision` 非递减 vs 严格递增；同步 `output-revision.ts` 注释/契约版本 | CCB/ARB（语义）；FeaturePort/OutputRevision ADR | 未决；R1 采用设计默认非递减（D4）；canonical 注释仍写 “monotonically increasing” | DB-03 不能正式冻结；stable/content-addressed 复用策略不清；读面/迁移无法一致 |
| **P-08** | DQ-01 1.90.0 签收/内容冻结、1.91 列车 | CCB | Pending；1.90.0 工作树、CCB 未签字、未发布、未启用；R1 新增面按 1.91 提案 | 无正式冻结版本基线；additive 字段不能进入发布；“1.90 只减不增”不生效 |
| **P-09** | DQ-03 one-undo 默认时点 | Owner + CCB | Pending；当前 off；R1 保持 off；方向为 output enforce 批次默认 on | one-undo 产品启用阻塞；DB-06/DB-07 的 undo 组不能宣称产品化 |
| **P-10** | DQ-16 S2-05/S2-06 AIRR 批准 | Owner | 两份均 Draft/Pending | preview/undo 契约缺 AIRR 依据；DB-01/DB-06 不能正式冻结；C7 后续接线无正式前提 |
| **P-11** | DQ-26 X-33 FeaturePort/OutputRevision schema ADR + 迁移窗口 | ARB/CCB | interim；schema ADR 未批；迁移窗口未开 | DB-03/DB-08 不能宣称严格 FeaturePort/多输出；迁移 id-map/回读/回滚不能启动 |
| **P-12** | DQ-33 RegionRef re-pin 正式决定（含契约/版本/错误码 CCB 部分） | Owner/ARB（正式决定）；CCB（契约/版本/错误码） | Pending；AF-0.2 仅记录方向 E；C+ AIRR Draft/Pending | DB-04/DB-07 不能正式冻结；C+/B0/B1 无正式前提；resolver/pin 语义不能签收 |
| **P-13** | S2-01..S2-06 AIRR Owner 批准 | Owner | 全部 Draft/Pending | 树/ports/状态/preview/undo 契约缺 AIRR 批准；不得引用为已批准；DB-01/02/03/06/07 不能正式冻结 |
| **P-14** | freeze/bundle/矩阵登记与 CCB 签收 | CCB | 未执行；`INTERFACE-FREEZE-MATRIX.md`、`modeling-contract-freeze.json`、`contract-bundle.json`、`rpc-validator-freeze.json` 尚未按本批提案更新 | 无正式冻结；导出面/RPC 版本不具备权威性；正式 contract freeze 不能完成 |
| **P-15** | 其余 CCB/ARB 冻结前置决定包：多 op 组 digest 公式/成员 enforce 与 C7 transport、错误码词表分层与优先级、compatibility adapter 唯一登记处、fault 持久化位置与唯一读面、checkpoint binding ADR/freeze、DQ-20/DQ-21、X-15 push/autosave 边界 | CCB/ARB/Owner（逐项见 4.2） | 各项状态见 4.2，均未决/未记录 | DB-01/04/06/07/08 相应域不能正式冻结；组 undo/诊断/fault/checkpoint/迁移边界不能签收 |
| **P-16** | last-healthy 测量/导出/BOM 最终策略 | Owner（ARB 评审） | 提案建议默认阻断（不导出/不进 BOM/不参与测量）；未记录 | DB-07 产品语义未定；假成功/陈旧几何暴露风险不能正式关闭 |

> P-01..P-16 均**不改变 R1 的设计选择**；未完成只影响正式 contract freeze/
> CCB/ARB 签收与 freeze/bundle 登记。R1 可以继续作为设计基线使用，但在
> 对应项正式记录前，相关域不得宣称“已冻结/已批准/已实现/产品可用”。

### 4.2 其他未冻结决定（来自评审包 §6）

| 项目 | 正式 owner | 当前状态 | 影响 |
|---|---|---|---|
| 多 op 组 digest 公式/成员 enforce 策略、C7 transport（新组 vs legacy adapter） | CCB/ARB | 提案已列；未决 | DB-06 多 op preview=commit/组 undo 不能正式冻结 |
| 错误码词表分层与优先级（`feature-op/*`、`web-sketch-v2-repair/*`、既有 `sketch/*`/`history/*`） | CCB（CCB-5） | 提案已列；未裁决 | DB-04/DB-06 诊断/测试无法一致；web 短名/wire 码边界不能正式冻结 |
| compatibility adapter 唯一登记处/条目格式 | CCB/ARB | 未决；建议 `ADR-MAP-08` 附录或 `EXCEPTIONS.md` 二选一 | DB-01 无法证明“唯一 adapter 清单” |
| fault 持久化位置（BIS aspect/element/params 投影）与唯一读面 | Owner/ARB/CCB | 提案已写；未记录 | DB-07/DB-08 不能正式冻结；fault UI/产品语义未定 |
| checkpoint binding ADR/freeze、BIS/params/history 持久化形状 | ARB/CCB/Owner | 未决 | DB-08 不能正式冻结；version/checkpoint 不能宣称可用 |
| DQ-20/DQ-21（C4 真实盘点/迁移/X-30 扩展；C5 进入门） | Owner/ARB/CCB | Pending；C4 只有合成 fixture/隔离真栈切片；C5 未启动 | DB-08 数据边界不能正式冻结；真实迁移/退役不能启动 |
| X-15 push/autosave undo 边界（forward-revert vs re-anchor） | CCB/ARB + Owner | 仍开放；提案建议显式 | DB-06/DB-08 不能正式闭环；自动保存可能静默破坏 undo |
| last-healthy 测量/导出/BOM 最终策略 | Owner（ARB 评审） | 提案建议默认阻断；未记录 | DB-07 产品语义未定；假成功/陈旧几何暴露风险 |
| S7-CCB-01/02/06 等登记；form artifact entry/digest 输入确认 | S7 Owner/ARB + CCB | Pending | DB-05 form artifact 不能冻结；AUD2-01 不能关闭 |
| 1.90 内容冻结条件、1.91 列车能力名称 | CCB | Pending | DB-01..DB-08 的新增面只能作为 1.91 提案，不能发布 |

> 说明：上表不取代评审包 §6；若正式记录与本文件/评审包冲突，正式记录优先，
> 本文件按第 5 节变更控制修订。

---

## 5. 变更控制

### 5.1 R1 是设计冻结，不是可随意改写的建议

1. **后续功能/实现只能消费基线**：特征族/工具/读面/表单/迁移必须按 DB-01..
   DB-08 实现；不得在功能实现中静默改选、并存第二套、或以“临时兼容”名义
   获得第二权威。
2. **基线不得被反向修改**：实现发现基线不可行时，先停止并按 5.2 走变更，
   不得先写代码再让基线追随实现。
3. **本文件本身不补签**：任何正式决定必须落在独立记录；R1 只能按 5.3 修订，
   不得在正文中追加“已批准”。

### 5.2 必须新 ADR/AIRR/CCB 的架构变更

以下变更**必须**新 ADR/AIRR/CCB 记录，且在该记录前不得实现：

- 新增第二执行器、第二棵树、第二套 ports/identity、第二套 undo/表单/数据
  权威；
- 改变 canonical resolver 顺序/身份键/signature 角色/`designHash` 执行点；
- 改变 `OutputRef` 身份、definition 权威、`outputRevision` 语义、main 规则；
- 改变 `HistoryRow` 唯一树事实、`historyPosition`/`treeIndex` 语义、legacy
  映射规则、base 统一型；
- 改变 preview=commit、planDigest 域、operation group undo 权威、C7 语义；
- 改变 form/command 单一元数据链、S7 类型形状、artifact 传输/摘要层级；
- 改变 BIS/params 事实层、HistoryRow/ports/refs 持久投影、checkpoint/version
  绑定、迁移/会话边界；
- 任何把“设计默认”改选为非默认（如 D1 方案 A、D2 分支 B、D3 转换型、D4
  严格递增、D5 additive/ports/history、D6 含 lifecycle、D7 非附录形状）的
  决定。

### 5.3 R1 修订规则

1. **R1 的变更只能产生下一修订（R2+）**：必须记录变更理由、影响域、版本/
   回滚、受影响 DB/WP/文档；不得在 R1 正文静默改写。
2. **正式记录优先**：若 CCB/ARB/S7/C+ AIRR Owner 的正式记录与 R1 冲突，
   正式记录优先；R1 对应行应在下一修订中删除/改写，不得并存两套默认。
3. **不得把“文档级 fixed/审计响应”当变更批准**：审计修复只改文本，不改变
   设计决定/正式签收状态；任何设计变更仍需 5.2 的记录。
4. **不得在实现 PR 中夹带基线变更**：实现 PR 只能引用 R1/正式记录；基线
   变更必须独立评审。

---

## 6. 功能逐步实现规则

1. **AF-2 必须另立开工授权**：本基线不授权任何实现；AF-2 的每个切片必须
   另行取得开工授权，并引用本基线 DB-xx 作为设计输入。
2. **后续特征族/工具必须在 R1 上实现**：不得绕开 DB-01..DB-08 自造执行/
   树/端口/身份/表单/undo/数据边界；不得以“架构方向已批准”代替 AIRR/ADR/
   证据。
3. **默认 off/test-only**：任何新特征族/工具默认 off；产品启用需逐族
   AIRR/ADR/CCB/证据；在 `paramVersion:0`/无 live 证据/无 S7 批准的域，
   只能 shadow/test-only，不得生成产品默认值/禁用态。
4. **逐族证据/CCB**：每个特征族必须单独过证据门（单元 + 契约 + 真栈 e2e
   按各自 AIRR）与 CCB；不得以本基线替代证据、Gate 或 CCB。
5. **依赖顺序**：实现顺序必须尊重 P-01..P-16；S2 AIRR/S7/C+ AIRR/DQ 未
   正式记录前，相关域只能做文档/测试设计，不得抢跑写路径。
6. **1.90 不扩**：新增面一律按 1.91 提案；1.90 只减不增仅在 DQ-01 签收后
   成立；本基线不依赖该签收。
7. **v1 默认不变**：v1 仍是产品默认写路径；任何“多用户/协作/presence/
   comments/多输出/严格 FeaturePort/checkpoint/version”承诺前必须先完成
   对应正式记录与证据，不得用 R1 代替。
8. **Agent/AI 复用同一管道**：Agent/自动化必须复用同一 `commandId`/`toolId`/
   FeatureOp/EditTools 事务/审计边界；不得第二套建模 API；破坏性操作走 HITL。
9. **C+ 首切片**：若获批准，只作为 web 读侧/窄修复提案，不新增 wire 形状；
   不在 shared 冻结集；错误码保持 `web-sketch-v2-repair/*` 读侧短名与
   wire 码分层；不得把 web 诊断当 canonical resolver。
10. **fault/last-healthy**：实现只能按 DB-07；last-healthy 仅显示/不消费；
    导出/BOM/测量策略待 P-16；不得把最后成功几何当成功结果。

---

## 7. 冻结判据表

> 判据口径：
> - **设计基线已定** = R1 已固定设计选择与单一权威边界；不等于批准/冻结。
> - **文档级审计已清** = 对应 WP 在当前审计文本中无 open blocking/important；
>   不等于 CCB/ARB 签收。
> - **正式 CCB/ARB** = 对应主体已在独立记录中作出决定；按现有文档记录，
>   0 项 AF-1 contract freeze 已签。
> - **freeze/bundle** = 矩阵/freeze/bundle 已按提案登记；按现有文档记录，
>   当前未执行。
> - **实现授权** = AF-2 开工授权；按现有文档记录，当前无。

| 对象 | 设计基线 R1 | 文档级审计 | 正式 CCB/ARB/S7/C+ | freeze/bundle/IFM | 实现授权 |
|---|---|---|---|---|---|
| **DB-01 执行** | 已定（WP-01/D1） | 已清（WP-01 blocking 0；planDigest 等为 CCB 决定项） | 待签（ARB/CCB + S2 Owner；P-04/P-10/P-13） | 待登记（如适用） | 未授权 |
| **DB-02 历史树** | 已定（WP-02/D3） | 已清（WP-02 blocking 0） | 待签（CCB/ARB + S2 Owner；P-06/P-13/P-14） | 待登记 | 未授权 |
| **DB-03 端口/输出** | 已定（WP-03/D2/D4） | 已清（WP-03 blocking 0） | 待签（CCB/ARB + S2 Owner；P-05/P-07/P-11/P-13） | 待登记 | 未授权 |
| **DB-04 身份/修复** | 已定（WP-04/D6） | **未清**：AUD2-04 important open（C+ AIRR 已文档级对齐，但未正式关闭） | 待签（C+ AIRR Owner/ARB/CCB；P-03/P-12） | 本批 web-only 不在 shared 冻结集；若入 shared 待登记（P-14） | 未授权 |
| **DB-05 Manifest/表单** | 已定（WP-05/D5/D7 + S7 附录） | **未清**：AUD2-01 blocking、AUD2-02 important open（类型文本缺口已消除，但未关闭） | 待签（S7 Owner/ARB + CCB；P-01/P-02） | 待登记（P-14） | 未授权 |
| **DB-06 FeatureOp/undo** | 已定（WP-06/D1/D3/D8） | 已清（WP-06 blocking 0；R-04 文档级修复已应用，最终签收待 CCB/ARB） | 待签（CCB/ARB + S2 Owner；P-04/P-06/P-09/P-10/P-13） | 待登记 | 未授权 |
| **DB-07 编辑/fault** | 已定（WP-07/D6/D8） | 已清（WP-07 blocking 0） | 待签（Owner/ARB + S2 Owner；P-03/P-12/P-13/P-16） | 待登记 | 未授权 |
| **DB-08 数据/版本/会话** | 已定（WP-08/D8） | 已清（WP-08 blocking 0） | 待签（Owner/ARB/CCB；P-14/P-15） | 待登记 | 未授权 |
| **AF-1 整体** | **R1 已定（8/8 DB）** | **blocking 1；important open 2；第二轮 13 项文档级 fixed；首轮项复核后无文档级 blocking** | **按现有文档记录，0 项 WP 完成 contract freeze 签收** | **未更新** | **无 AF-2 授权** |

补充：

1. “设计基线已定（8/8）”不等于“文档级审计已清（整体未清）”，也不等于
   “正式签收（0）”，更不等于“实现授权（无）”。
2. DB-04/DB-05 的“未清”只指审计文本状态；R1 仍按 WP-04/WP-05 的设计方向
   固化基线，但这两域在正式关闭前不得宣称冻结/产品化。
3. 判据全部满足也不等于实现完成、证据 accepted、产品启用或 Gate 变化。

---

## 8. 验收/下一步

### 8.1 R1 的验收

1. **Owner 接受 R1 作为设计基线**：由 Owner 在独立记录中确认“AF-1 Design
   Baseline R1 作为后续功能实现的设计基线”；该记录不等于正式 contract
   freeze/CCB 签收。
2. **R1 内容验收**：8 个 DB 均有 canonical 设计、单一权威边界、禁止清单、
   来源引用与待签项；第 7 节判据表与第 1.5 节事实快照一致；无“已正式冻结/
   已批准/已实现/证据”的宣称。
3. **R1 边界验收**：不修改任何其他文件/代码/接口/schema/flag；不 commit/
   push/publish；Gate/W0/能力账本不变。

### 8.2 正式记录顺序（建议，不改变 Gate）

1. **S7 + DQ-18**：P-01（S7 类型/槽位/ADR）与 P-02（DQ-18 anchor-only/单一
   范围）先行；同步 `AF-1-CONTRACT-FREEZE-PREP` 的 WP-05 交付物；清除
   AUD2-01/AUD2-02 的正式阻塞。
2. **C+ AIRR + DQ-33**：P-03（C+ AIRR Owner 批准/AUD2-04 关闭/canonical
   resolver 记录）与 P-12（DQ-33 正式决定）；确认 C+ 首切片 web-only 边界。
3. **核心语义决定**：P-04（planDigest）、P-05（definition）、P-06（base）、
   P-07（outputRevision）、P-15（组 digest/C7/错误词表/adapter/fault/
   checkpoint）逐项落 CCB/ARB 记录。
4. **版本/数据/会话**：P-08（DQ-01）、P-09（DQ-03）、P-10（DQ-16）、
   P-11（DQ-26）、P-15（DQ-20/21）、P-13（S2 AIRR）按依赖推进。
5. **freeze/bundle/IFM**：P-14；更新 `INTERFACE-FREEZE-MATRIX.md`、
   `modeling-contract-freeze.json`、`contract-bundle.json`、
   `rpc-validator-freeze.json`；CCB/ARB 在独立记录中签收；所有能力默认 off。
6. **AF-2**：在上述正式记录与证据计划完成后，另立 AF-2 开工授权；本基线
   不代替授权。

### 8.3 下一步的最小可验证动作

- 将 R1 作为 CCB/ARB 评审输入，逐项确认 DB-01..DB-08 与 P-01..P-16；
- 对 P-01/P-02/P-03 先出独立记录（最短路径清除 blocking/important open）；
- 在正式记录前，不开始任何功能实现、不写测试/代码/RPC/schema/迁移/UI；
- 任何文档级修订只更新提案/审计响应，不改变 R1 的设计决定；
- 若 Owner/CCB 改选任一设计默认，按第 5 节产生 R2，并重写受影响 WP。

---

## 9. 不宣称

- 不宣称架构已正式冻结、已批准、已签收或已实现；本文件只是 **Design
  Baseline R1（设计冻结工作基线）**。
- 不宣称任何接口冻结、RPC/schema 变更、AIRR/ADR 批准、CCB/ARB/S7 签收、
  实现授权或证据。
- 不宣称 8/8 FZ 方向批准等于 8/8 WP 契约批准；方向批准不是正式签收。
- 不宣称 AUD2-01/02/04 已关闭；不宣称任何审计项已被 CCB/ARB 接受；
  不宣称 S7 附录或 C+ AIRR 文档级对齐等于正式批准/关闭。
- 不宣称任何能力 full、1:1、产品启用或 accepted；W0 reviewed=5、
  accepted=0；能力账本 full=0；v1 仍是产品默认写路径。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；不宣称 checkpoint/version/多用户/
  HA/DR/迁移/发布可用。
- 不宣称 DQ-01/03/16/18/26/33 已决；不宣称 S2-01..S2-06、S7 ADR、
  C+ AIRR 或任何 Draft/Pending 文档已批准。
- 不宣称任何测试计数、真栈结果、性能数据、证据 accepted 或发布产物；
  本文件未运行测试/构建/真栈/发布命令。
- 不宣称 Gate/Stage/release/能力账本/W0 变化：**G0 NO-GO、G1 formal
  0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。**
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/
  脱敏事实。

---

## 10. 依据与锚点（仓库相对路径）

### 10.1 AF-1 评审与设计默认

- `docs/architecture/AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
- `docs/architecture/AF-1-FREEZE-DECISION-DEFAULTS-2026-12-11.md`
- `docs/architecture/AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md`
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
- `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`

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

### 10.4 决策、ADR、AIRR 与例外

- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01/03/16/18/26/33）
- `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
- `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
  （含 AF-1 对齐记录、§3.3、§5.4）
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`（X-15、X-30、X-32、X-33、X-34）
- `docs/architecture/modeling-contract-freeze.json`
- `docs/contracts/contract-bundle.json`
- `docs/architecture/rpc-validator-freeze.json`
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`

### 10.5 代码/生成物只读锚点（不是证据或冻结清单）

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
- `luban-cad/packages/shared/src/modeling/feature.ts`
- `luban-cad/packages/shared/src/modeling/params.ts`
- `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`
- `luban-cad/packages/shared/src/generated/feature-manifest.json`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`

> 上述代码/生成物只作事实核对锚点，不是本文件的证据、冻结清单或实现声明；
> 任何导出/版本/行为变更必须按 CCB/ARB 正式记录与 freeze/bundle 流程执行。

---

*AF-1 Design Baseline R1（设计冻结工作基线）；2026-12-11；不构成 AIRR/ADR/CCB
正式批准、接口冻结、实现授权或证据；未修改任何其他文件/代码/契约/默认值；
未 commit/push/publish；Gate 不变。*

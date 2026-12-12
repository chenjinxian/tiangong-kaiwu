# AIRR — AF-2 Typed Canonical History Rows 最小启用（Typed Canonical Rows）

> **Owner 决策修正（2026-12-11）**：Owner 2026-12-11 已批准本 AIRR 的
> D-TR-1..10 推荐，并授权在 feature-rich C 测量完成后撰写私有 BIS schema ADR
> 并 default-off 实现 B-lite（见
> [`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)）。
> 正文中“B-lite 未授权/未获授权”为决策前状态，已被本修正覆盖；C 两轮测量
> 已完成（5 + 8 夹具；feature-rich 8 夹具 / 16 checks，feature/plane
> `featureInstanceId` 0/7 等 identity 缺口见 C evidence）。
> Owner 2026-12-11 追加裁决 identity/混合文档/revision/definition pin
> （D-BLITE-1..4）见 `AF-2-BLITE-OWNER-DECISION-2026-12-11.md` §1.1。
> 本修正不是签署记录、不是发布/产品启用；B-lite default-off 实现与
> E0/E1/E2/E3 证据已完成；1.0.6 schema/revision 已由 `chenjinxian` 按
> X-36 签署（`CCB-20261211-002`），未产品启用/未 Shipped/未回填。
>
> **状态：Proposed / Owner-directed implementation（C 两轮测量完成；
> B-lite default-off 实现与证据完成；D-TR-1..10 + D-BLITE-1..4 已由
> Owner 2026-12-11 批准）**，2026-12-11。
>
> - 本文件**不是** AIRR/ADR 正式批准、**不是**接口冻结、**不是** CCB/ARB
>   签收、**不是**证据、**不是**实现完成宣告、**不是** Gate/Stage/release
>   变化。
> - Owner 指令只覆盖 **C 首切片：私有仓 test-only、默认 off、只读 shadow
>   测量（只产诊断/覆盖率，不返回 rows/base）**。**B-lite 持久 canonical
>   投影未获授权**；在 Owner/CCB 批准本文件 D-TR-1..10 前不得开工。
>   （修正：Owner 2026-12-11 已批准 D-TR-1..10 并授权 B-lite default-off；
>   见顶部修正注与 `AF-2-BLITE-OWNER-DECISION-2026-12-11.md`。）
> - 本文件不含测试计数、真栈结果、性能数据或发布产物；未运行测试/构建/
>   真栈/发布命令。
> - 公共仓边界：只使用仓库相对路径与类别级/公开事实；不包含私有源码、
>   私有绝对路径、密钥、native 构建证据或客户数据。私有 backend 现状以
>   **类别级**描述，不构成对私有仓状态的独立验证或证据。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
> 产品默认写路径。**
>
> 日期：2026-12-11
>
> 依据：
> - `docs/architecture/AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md`
>   （IT-1/IT-2/IT-3、W4 条件）
> - `docs/architecture/AF-2-W4-OWNER-DECISION-2026-12-11.md`
> - `docs/architecture/AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`
> - `docs/architecture/CCB-20261211-001-DECISION-RECORD-2026-12-11.md`（Signed/Approved 2026-12-11）
> - `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`
>   （DB-02/DB-08）
> - 只读事实锚点（不是证据/冻结清单）：
>   `luban-cad/packages/shared/src/modeling/history-contract.ts`、
>   `history-schema.ts`、`history-ports.ts`、`history-tree-read.ts`、
>   `history-preview.ts`、`output-revision.ts`、`identity-v2.ts`、
>   `history-storage-mapping.ts`、`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-2 typed canonical history rows 的最小启用 AIRR（Proposed）**：为
  “`getHistoryTree` 何时可以诚实返回 canonical `rows`/`base`”给出真实
  覆盖率取证路径与启用前置。
- **C 首切片的开工依据**：在 Owner 指令范围内，允许在私有 backend 仓以
  **test-only、默认 off、只读、零 schema/迁移/写** 的方式测量现有数据对
  typed rows 的覆盖度，输出 owner/order/port/journal/base 覆盖率诊断。
- **B-lite 的决策输入**：把持久 canonical 投影必须解决的问题收敛为
  D-TR-1..10，供 Owner/CCB/ARB 逐项决定；B-lite 未获授权。
- **诚实边界记录**：明确“读时派生不能冒充 canonical”“journalSeq 不是
  revision”“OutputRevision 不是历史 revision”“旧文档不回填”等红线。

### 1.2 本文件不是什么

- **不是批准/冻结**：不批准 WP-02 读 DTO、不批准 IT-1/IT-2/IT-3 的非
  fail-closed 选项、不冻结任何 shared 类型/RPC/schema/错误码/导出面/
  `interfaceVersion`、不更新 freeze/bundle/矩阵。
- **不是实现授权（B-lite）**：不授权持久 canonical `HistoryRow` 投影、
  BIS schema、迁移、回填、产品树接线或任何写路径。
- **不是证据**：C 的测量尚未执行；本文件不含覆盖率数值、测试计数、
  真栈结果或发布产物。
- **不是产品启用**：不改变 v1 默认、不启用 v2、不改变任何 flag/默认值；
  `getHistoryTree` 仍 default off，typed rows 仍不可用。
- **不是私有仓状态声明**：不宣称 backend 当前行为/镜像/版本/发布状态已由
  本文件核验；backend 事实仅作为类别级输入。

### 1.3 固定快照（2026-12-11）

| 项 | 状态 |
|---|---|
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release** |
| W0 | reviewed=5、accepted=0 |
| 能力账本 | full=0 |
| 产品默认 | v1 仍是产品默认写路径；v2 能力默认 off |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.91.0"`（工作树；CCB/ARB 2026-12-11 已签、未发布、未启用、未 Shipped） |
| `getHistoryTree` | 1.91 工作树声明；backend default-off 壳；W3/W4 仅证明 disabled/unavailable、零写、授权、注册、旧方法兼容 |
| typed rows | **未实现、未证明**；被 IT-1/IT-2/IT-3 与 canonical 持久化阻塞 |
| web | default-off `useHistoryTreeRead` + 隐藏诊断；未接产品树/FeatureTree/store |
| 发布 | 无 release；1.91 未冻结、未发布；bundle 为 dirty tree 生成物 |

### 1.4 状态词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **Proposed / Owner-directed implementation** | 设计提案 + Owner 仅对 C 首切片给出实现指令 | AIRR 正式批准、CCB/ARB 签收、B-lite 授权 |
| **C shadow 测量** | 私有仓 test-only、默认 off、只读、只产覆盖率/诊断 | 产品读面、typed rows 可用、证据验收 |
| **B-lite** | 未来“仅新写持久 canonical 投影、无回填、旧文档 fail-closed”的启用路径 | 已批准、已实现、已启用 |
| **类别级审计事实** | 来自已完成只读审计的类别化结论 | 公共仓可独立复核的私有源码/产物证据 |
| **fail-closed** | 缺身份/唯一顺序/持久 base 时显式不可用，不猜、不补、不降级 | 空树成功、部分行成功 |

---

## 2. 背景与目标

### 2.1 背景

AF-2 第一/二波已把 `getHistoryTree` 做到 1.91 工作树声明 + 私有 backend
default-off 壳 + web default-off hook/隐藏诊断；W3/W4 隔离真栈证明了
disabled/unavailable、零写、授权、注册与旧方法逐字兼容。**但 typed
canonical rows 从未被证明**：现有证据只覆盖“读面关闭/不可用”路径。

AF-2 接线计划（§4）已把三个树干缺口列为启用前置：

- **IT-1**：草图/plane/variable 行无持久 owner；
- **IT-2**：legacy `orderKey` 非唯一全序；
- **IT-3**：legacy-only 文档没有 ordered-history base。

Owner 2026-12-11 已按 fail-closed/disabled-only 记录方向
（`AF-2-W1-OWNER-DECISION-2026-12-11.md`），W4 Owner 决策明确
**不批准 typed rows**（`AF-2-W4-OWNER-DECISION-2026-12-11.md` §1.3），
并指出 typed rows 须另立 AIRR（§2 第 3 项）。本文件即该 AIRR 草案。

### 2.2 目标

1. **用真实覆盖率证据回答“现在能不能启用 typed rows”**：以只读方式测量
   现有文档在 owner/order/port/journal/base 五个维度的可映射比例与失败
   原因分布，而不是用测试夹具造“看起来 canonical”的行。
2. **把启用路径收敛为 B-lite**：只有“持久 canonical 投影 + 唯一
   `historyPosition` + 持久 revision/`rowsHash` + 与设计/journal 同一
   `EditTxn` + 无回填”才能诚实返回 canonical rows/base。
3. **为 B-lite 冻结决策点**：D-TR-1..10 给出推荐、理由、待批准点，供
   Owner/CCB/ARB 逐项记录；未批准前不实现。
4. **保持现有产品路径零变化**：`getFeatureTree` 仍是唯一产品树读；
   `getHistoryTree` 仍 default off；v1 仍是产品默认写路径。

### 2.3 验收标准（本 AIRR 及后续切片）

- **C 验收**：默认 off 的私有 test-only 测量存在；对给定文档集输出确定性
  覆盖率报告（owner/order/port/journal/base + source 分类）；全程零写、
  零 schema、零迁移、零共享契约变更；报告不含 rows/base、不含私有路径/
  客户数据。
- **B-lite 验收（未来）**：只有 D-TR 全部获 Owner/CCB 批准、私有 BIS
  schema ADR 成立、持久投影与设计/journal 同事务、无回填、旧文档
  fail-closed，且单元/契约/真栈/fixture/负例全部通过后，才可提案启用；
  启用仍需独立 CCB/ARB 与证据门。

---

## 3. 范围与非目标

### 3.1 范围

| 切片 | 内容 | 状态 |
|---|---|---|
| **C（本切片）** | 私有 backend 仓 test-only、默认 off 的只读 shadow 测量；复用现有读壳与 shared 纯函数；输出 owner/order/port/journal/base 覆盖率诊断；不返回 rows/base；无 shared 变更；无 schema/迁移/写 | **Owner 指令允许先行**（test-only/默认 off） |
| **B-lite（后续）** | 仅新写持久 canonical 投影；唯一 `historyPosition`；持久 revision/`rowsHash`；与设计/journal 同一 `EditTxn`；无回填；旧文档 fail-closed；可能需 shared 1.92 additive sketch owner/端口 owner 与私有 BIS schema ADR | **未授权**；须先获 Owner/CCB 对 D-TR-1..10 的批准 |

### 3.2 非目标（本 AIRR 明确不做）

- **legacy-only typed rows**：不把 legacy `FeatureTreeEntry` 升格为
  canonical rows，不把 `LegacyHistoryRowV1` 塞进 `rows`。
- **读时合成 owner/order**：不为草图/plane/variable 合成
  `featureInstanceId`/`stableId`，不做 `orderKey` 读时 tie-break 冒充
  `historyPosition`。
- **journalSeq 冒充 revision**：不把 `journalSeq`、`OutputRevision`、
  changeset index/row count 当 ordered-history revision；不伪造
  `revision:0`/空 `rowsHash`。
- **产品树接线/UI**：不接 `FeatureTree` 数据面、不写 `store.tree`、不订阅
  `onCommitted`/`onAfterUndoRedo`、不形成第二棵产品树、无用户可见入口。
- **回填/迁移**：不对旧文档做任何回填或 schema 迁移；C 零迁移，B-lite
  无回填（回填另立 HITL）。
- **第二棵树/执行器/undo**：不新增第二套历史树、执行权威或 undo 权威。
- **能力/发布**：不翻转能力账本、不发布、不配对发布、不改变 Gate/Stage。

---

## 4. 只读审计事实（类别级）

> 以下为已完成只读可行性审计的**类别级事实**，作为本 AIRR 的输入；
> 公共仓不能独立复核私有 backend 源码/产物。事实与
> `AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md` §3/§4 一致。

### 4.1 IT-1：owner 与草图/plane/variable 行

- `history-contract.ts` 定义 **9 类 row kind**
  （`feature/sketch/plane/variable/queryVariable/compositePart/derived/
  mateConnector/directEdit`）与 **5 态**
  （`active/pending/faulted/suppressed/rollback-clipped`）；
  `history-schema.ts` 的 S2-01 切片仅投影
  **`feature/sketch/plane/variable`**，其余 5 类显式 deferred。
- **任何 output port 必须有 `featureInstanceId`**：canonical 树行端口
  owner 只能是 `featureInstanceId`；`assertPortsMatchRow` 对
  `featureIdKind !== 'featureInstanceId'` 或
  `port.featureId !== row.featureInstanceId` 均以
  `history-schema/port-owner-mismatch` fail-closed。
- **sketch 行本身可以没有 owner，但其区域/曲线输出与 feature 对 sketch
  的 input 边无法用现有契约表达**：sketch 不是
  `FeatureInstanceId` 的持有者；其输出无法生成 canonical 端口 owner，
  消费草图的 feature input 边也缺少可引用的 canonical 源端口。
- **legacy 草图行不带 `featureInstanceId`/`stableId`**；v2 `sketchId` 是
  `SketchId`（`identity-v2.ts` 的独立品牌），**不是
  `FeatureInstanceId`**；**plane 当前是 feature 类型 `cPlane`**；
  **variable 是 JSON 表、无树内 orderKey/historyPosition**。
- **结论**：typed rows 启用需 **shared 1.92 additive owner/端口扩展**
  （显式 `SketchId` owner 与新 schema 版本），**或明确 feature-only
  范围**；首切片仍 fail-closed，不做隐式合成。

### 4.2 IT-2：顺序（`orderKey` vs `historyPosition`）

- **feature `orderKey` 是持久 double，但无唯一约束**；
  **草图 `orderKey` 是 OpLog 读时推导**（`featureCount + 0.5` / `0.5`），
  可重复，且受 undo/discard 影响。
- **无持久 `historyPosition`/`treeIndex`**：现有数据没有全局唯一执行序。
- shared 中 **`historyPosition` 是唯一正整数执行序**，`treeIndex` 仅显示；
  canonical 校验拒绝重复 position（`history/duplicate-position`）。
- **结论**：只有 `orderKey` 形成唯一全序的子集可只读映射；**不得用
  tie-break 冒充 canonical**；歧义 fail-closed。读时归一化/重编号会产生
  未持久化的第二顺序权威，禁止。

### 4.3 IT-3：revision/base 与持久化

- 现有权威：
  - **CommandJournal**（`OpLogEntry` `commandJournal`，单调 `journalSeq`、
    链校验；但当前**仅部分 op 入 journal**，undo/discard 可能 fail-closed）；
  - **legacy OpLog**；
  - **OutputRevisionAuthority**（output revision 域，**不是历史 revision**）。
- **没有** canonical `HistoryRow` 持久化、统一 `historyPosition`、
  ordered-history revision。
- `rowsHash` 只能在**持久 canonical rows** 上诚实计算；legacy-only 文档
  没有 canonical 行集合，不能计算有意义的 `rowsHash`。
- **禁止**：`journalSeq → revision`、`OutputRevision → revision`、
  changeset index/row count → revision、伪造 `revision:0`/空 `rowsHash`。

### 4.4 审计结论

当前数据形态**不足以诚实启用 typed canonical rows**：

- 多数 Part Studio 含草图，草图输出/input 边无法表达（IT-1）；
- 草图 `orderKey` 可重复且受 undo/discard 影响（IT-2）；
- legacy-only 文档没有 canonical base（IT-3）。

因此本 AIRR 不把“读时派生”作为启用路径，只把它用于 C 的覆盖率测量。

---

## 5. 选项与推荐

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A 纯读派生** | 读时从现有 feature/sketch 行与 OpLog 派生 rows/order/base | 不改 schema | 产生未持久化 owner/order；无法诚实计算 revision/`rowsHash`；等于第二顺序权威/伪造；旧文档覆盖极窄 | **不推荐作为启用路径**；只允许作为 C 的诊断计算 |
| **B 持久 canonical 投影 + 回填** | 持久 `HistoryRow` 投影并回填旧文档 | 唯一能诚实返回 canonical rows/base 的路径 | 回填/迁移风险高；旧库 fixture/回滚/HITL 成本大 | **B-lite：仅新写、无回填、旧文档 fail-closed**（推荐长期启用路径，未授权） |
| **C shadow 只读测量** | 默认 off；复用现有读壳与 shared 纯函数；只输出覆盖率/诊断；不返回 rows/base | 零 schema/迁移/写；风险最低；为 B-lite 提供真实证据 | 本身不启用任何能力 | **推荐首切片**（Owner 指令允许先行） |

**推荐路径**：

1. **先 C**：用真实数据测量 owner/order/port/journal/base 覆盖度，回答
   “哪些文档可能进入 B-lite、主要失败原因是什么”。
2. **再决策 D-TR-1..10**：Owner/CCB/ARB 逐项批准后，才允许 B-lite。
3. **B-lite 首切片优先 feature-only**（若 D-TR-2 选择）；草图 owner 扩展
   作为独立 shared 1.92 提案，不与首切片捆绑。

---

## 6. C 首切片方案（仅 shadow 测量）

### 6.1 形态

- **位置**：私有 backend 仓（仓外）；**test-only/内部诊断**，不注册为
  产品 RPC，不改变 1.91 方法面。
- **默认**：off；只有测试/显式内部入口可触发；不改变任何产品 flag。
- **只读**：不写 params/BIS/cache/journal/undo/push/ACL；不分配 ID；
  不触发 rebuild/几何求值；不获取写租约。
- **复用**：现有 `getFeatureTree`/特征树读壳的只读数据；shared
  `history-contract.ts`/`history-schema.ts`/`history-ports.ts`/
  `history-tree-read.ts` 的纯函数与严格校验；不新建第二套 row/port 类型。
- **输出**：覆盖率诊断报告（聚合计数与原因分布），**不含 rows/base**；
  不返回 `HistoryTreeReadResultV1`；不写 wire 契约。

### 6.2 测量维度

| 维度 | 测量内容 | 失败原因（既有码用精确名；内部标签不是 wire 词表） |
|---|---|---|
| **owner** | 行是否有可接受 owner（`featureInstanceId`/`stableId`）；草图/plane/variable 行是否缺 owner | `legacy-unresolved` reason `missing-feature-identity`；测量内部标签 `sketch-owner-unavailable`/`plane-not-feature-instance`/`variable-no-tree-identity` |
| **order** | `orderKey` 是否有限且互不相同；是否含草图推导键；重复/非法键计数 | `legacy-unresolved` reason `duplicate-order-key`/`invalid-order-key`；测量内部标签 `derived-sketch-key` |
| **port** | 行输出能否生成 canonical 端口 owner；草图输出/多输出显式 spec 覆盖；feature input 边是否可表达 | `history-schema/port-owner-mismatch`、`history-schema/multi-output-requires-explicit-ports`；测量内部标签 `sketch-output-unrepresentable`/`input-edge-unrepresentable` |
| **journal** | 操作是否进入 CommandJournal；`journalSeq` 链是否可校验；undo/discard 是否覆盖 | 测量内部标签 `journal-incomplete`/`journal-chain-invalid`/`undo-not-journaled`（无既有 wire 码） |
| **base** | 文档是否存在持久 canonical rows；`rowsHash` 是否可诚实计算；是否 legacy-only/mixed | `canonical-history-base-unavailable`；分类值 `legacy-only`/`mixed` |
| **source/kind** | `source` 分类（canonical/legacy/mixed）；deferred 五类行计数 | `history-schema/deferred-row-kind`（非致命诊断；CCB 未批前不写入 wire 词表） |

### 6.3 C 的明确禁止

- 不返回 `rows`/`deferredRows`/`legacyRows`/`base`；
- 不把覆盖率报告当产品读结果、不当证据、不写能力账本；
- 不把测量中的派生顺序/owner 持久化或写回；
- 不因测量而改变 `getFeatureTree`/`getHistoryTree` 行为或默认；
- 不在公共仓写私有路径/源码/客户数据；报告只含聚合/脱敏值。

### 6.4 C 的证据与回滚

- **证据**：覆盖率报告（确定性、可重跑）+ 零写断言 + 授权断言 +
  StandaloneDb/隔离真栈测量记录；报告为私有仓产物，公共仓只引用类别级
  结论。
- **回滚**：删除测量模块/内部入口即可；无 schema/迁移/flag/契约变化；
  对产品、RPC、数据零影响。

---

## 7. B-lite（后续启用）轮廓

> **未授权**。以下仅描述若 D-TR 获批准后的最小启用形态，作为评审输入。

1. **持久 canonical 投影**：每行持久 `HistoryRow`（身份/顺序/状态/引用）
   + 显式持久化元数据（workspace 作用域、行状态 revision、design record
   引用 `paramsVersion/paramsDigest`）；**不复制 params**；BIS
   element/aspect 形状由私有 schema ADR 决定（WP-08 §2.2）。
2. **唯一 `historyPosition`**：持久正整数、文档/工作区作用域唯一约束；
   reorder 在同一 `EditTxn` 内重写；`treeIndex` 只显示。
3. **revision/journalSeq/rowsHash**：revision 是 ordered-history revision
   （从持久 canonical 历史计算）；journalSeq 是 CommandJournal 高水位；
   `rowsHash` 覆盖 historyPosition 顺序的 canonical rows；三者不同域，
   不允许互相代理。
4. **同一事务**：投影写入与设计 params、journal append 在同一
   `EditTxn`/事务内；undo/redo 通过同一 journaled 路径保持一致；失败/取消
   零写，不允许异步最终一致投影。
5. **无回填**：只对新写文档生效；旧文档保持 legacy-only 并 fail-closed
   （`canonical-history-base-unavailable` 等）；任何回填/迁移另立 HITL。
6. **feature-only 首切片（若 D-TR-2 选择）**：仅覆盖所有行都有
   `featureInstanceId` 且输出可由 canonical 端口表达的新文档；含草图的
   新文档也 fail-closed，直到 sketch owner 扩展获批。
7. **shared 1.92（若需要）**：若产品要求草图行/草图输出，需 shared
   **1.92 additive** 提案：新增显式 `SketchId` owner/端口 owner 与新的读
   schema 版本；不得在 1.91 或 `history-tree-read/1` 内静默扩 owner kind。
8. **mixed 文档**：canonical 行与 legacy 行并存时，不静默丢弃 legacy 行；
   同一 `featureInstanceId` 的 legacy 行显式 supersede 并产生诊断；
   `legacyStableId` 不做推测性匹配。
9. **读面**：复用 1.91 `getHistoryTree` 方法面与 `history-tree-read/1`
   结果形状；只有持久 canonical 行存在且 base 可计算时才返回结果，否则
   稳定不可用；读路径零写/零 rebuild。

---

## 8. 决策点 D-TR-1..10

> 每条给出推荐、理由、待批准点。**推荐不是决定**；未获批准不得实现
> B-lite。C 首切片不需要 D-TR 批准（Owner 指令已覆盖），但 C 的输出
> 用于支撑 D-TR 决策。

### 8.1 汇总表

| ID | 决策点 | 推荐 | 待批准 |
|---|---|---|---|
| **D-TR-1** | 持久投影 vs 纯读派生 | C 只做测量；B-lite 持久 canonical 投影是唯一启用路径；不把读时派生作为启用 | Owner/CCB |
| **D-TR-2** | sketch owner 新增 additive（`SketchId`）或 feature-only | B-lite 首切片 feature-only；草图覆盖另立 shared 1.92 additive `SketchId` owner 提案 | Owner/CCB/ARB |
| **D-TR-3** | 持久 `historyPosition` | 持久唯一正整数；作用域唯一约束；reorder 同 `EditTxn`；`treeIndex` 只显示 | ARB/CCB + 私有 BIS schema ADR |
| **D-TR-4** | revision/journalSeq/`rowsHash` 域定义 | 三者分域；revision 来自持久 canonical 历史；`rowsHash` 覆盖 canonical rows；禁止互相代理/伪造 | CCB/ARB + 持久化 ADR |
| **D-TR-5** | 完整投影 / mixed 文档 | 新写完整投影；mixed 不静默丢弃 legacy；显式 supersede；legacy-only fail-closed | CCB |
| **D-TR-6** | 与 `EditTxn`/undo 同一事务 | 投影/顺序/revision/journal 同事务；undo/redo 同路径；失败零写；禁止异步投影 | ARB/CCB + backend |
| **D-TR-7** | BIS aspect/element + 私有 schema ADR | 私有 BIS schema ADR 决定承载；shared 只冻结逻辑 `HistoryRow` 读契约；additive schema + fixture + 回滚 | ARB + 私有 schema ADR |
| **D-TR-8** | 无回填 | B-lite 仅新写；旧文档 fail-closed；回填/迁移另立 HITL | Owner（HITL） |
| **D-TR-9** | 失败表达/精确 subreason | 复用已冻结三码；新增 subreason 走 CCB 词表；success-only + typed RPC error；不返回空树 | CCB |
| **D-TR-10** | 默认 off/回滚/证据分级 | C default-off/test-only；B-lite flag default off；回滚=flag off/删除模块；证据 E0–E4 分级 | Owner/CCB |

### 8.2 逐项说明

#### D-TR-1 持久投影（B-lite）vs 纯读派生（仅 C）

- **推荐**：C 用纯读派生**只做覆盖测量**；B-lite 采用持久 canonical
  投影作为唯一启用路径；不把读时派生作为产品启用。
- **理由**：canonical row 身份、唯一顺序、revision、`rowsHash` 都需要
  持久状态；读时派生会产生未持久化顺序/owner，等于第二权威；IT-1/2/3
  已证明现有数据不足以派生。
- **待批准点**：B-lite 的持久投影形态与范围（Owner/CCB）；C 由 Owner
  指令覆盖。

#### D-TR-2 sketch owner 新增 additive（`SketchId`）或 feature-only

- **推荐**：B-lite 首切片采用 **feature-only 范围**（显式声明；含草图
  输出/消费的文档 fail-closed）；若产品要求草图行，另立 **shared 1.92
  additive** 提案，新增显式 `SketchId` owner/端口 owner 与新读 schema
  版本；不得把 `SketchId` 伪装成 `FeatureInstanceId`。
- **理由**：`HistoryPortV1.featureIdKind` 目前只接受
  `featureInstanceId`/`legacyStableId`；草图不是 feature instance；在
  `history-tree-read/1` 内静默扩 owner kind 是不兼容变化；草图的
  region/curve 输出与 feature input 边需要显式端口语义。
- **待批准点**：feature-only 范围是否满足首切片产品目标；是否立 1.92
  sketch owner 提案；新 schema 版本、跨 copy/rename/重排稳定性论证、
  旧库 fixture 与回滚（Owner/CCB/ARB）。

#### D-TR-3 持久 `historyPosition`

- **推荐**：持久正整数 `historyPosition`，文档/工作区作用域唯一；插入/
  删除/reorder 在同一 `EditTxn` 内重编号；`treeIndex` 仅显示；legacy
  `orderKey` 不再作为 canonical 顺序。
- **理由**：feature `orderKey` 是 double 且无唯一约束；草图 `orderKey`
  是读时推导、可重复且受 undo/discard 影响；shared 校验拒绝重复
  position（`history/duplicate-position`）；只有持久唯一序才是 canonical。
- **待批准点**：作用域（document/workspace）、唯一约束的持久实现、
  reorder 算法与同事务要求（ARB/CCB + 私有 BIS schema ADR）。

#### D-TR-4 revision/journalSeq/`rowsHash` 域定义

- **推荐**：
  - `revision` = ordered-history revision，来自持久 canonical 历史，
    非负整数；
  - `journalSeq` = CommandJournal 高水位；
  - `rowsHash` = 覆盖 historyPosition 顺序 canonical rows 的
    `sha256:` 摘要；
  - 三者分域；禁止 `journalSeq → revision`、`OutputRevision →
    revision`、changeset index/row count → revision；禁止伪造
    `revision:0`/空 `rowsHash`。
- **理由**：IT-3 明确现有只有 output revision 与 journalSeq；把任一代理
  成历史 revision 都是域混淆；`rowsHash` 只有在持久 canonical rows 上
  才诚实。
- **待批准点**：revision 的推进/回退语义（尤其 undo/redo）、
  journalSeq 与 changeset epoch 的关系、`rowsHash` 的规范化序列化
  （CCB/ARB + 持久化 ADR）。

#### D-TR-5 完整投影 / mixed 文档

- **推荐**：B-lite 对新写做完整投影；mixed 文档（canonical + legacy）
  不静默丢弃 legacy 行；同一 `featureInstanceId` 的 legacy 行显式
  supersede 并产生诊断；`legacyStableId` 不做推测性匹配；legacy-only
  文档 fail-closed。
- **理由**：WP-02 §3.2 禁止在 legacy 投影失败时静默只返回 canonical 行；
  mixed 的排除/重编号规则必须显式，避免第二棵树或静默部分树。
- **待批准点**：supersede 诊断码、mixed 的 base 计算范围、legacy 行是否
  进入 `order`/`display`（CCB）。

#### D-TR-6 与 `EditTxn`/undo 同一事务

- **推荐**：投影行/顺序/revision/journal 高水位与设计 params 写入在
  同一 `EditTxn`/事务内；undo/redo 通过同一 journaled 路径维护投影；
  失败/取消零写；不允许异步/最终一致投影。
- **理由**：否则会出现“设计已提交、树未更新”或“树先于设计”的不一致；
  DB-06 要求一组操作恰一个 undo 项；持久投影必须是事务的一部分。
- **待批准点**：事务边界（native tx 与 journal 的关系）、undo 后
  revision 语义、redo 的幂等、失败零写验收（ARB/CCB + backend）。

#### D-TR-7 BIS aspect/element + 私有 schema ADR

- **推荐**：由私有 BIS schema ADR 决定 `HistoryRow` 投影的
  element/aspect 承载与 schema 版本；shared 只冻结逻辑 `HistoryRow`
  读契约与最小读面；不复制 params；additive schema 变更带旧库 fixture/
  回读/回滚。
- **理由**：WP-08 明确持久化形状由独立 ADR 决定，shared 不冻结 BIS；
  避免公共仓泄漏私有 schema 细节或把持久化元数据混入读语义。
- **待批准点**：BIS 承载（element vs aspect）、schema 版本/迁移窗口、
  与 checkpoint binding 的关系（ARB + 私有 schema ADR）。

#### D-TR-8 无回填

- **推荐**：B-lite 只对新写文档生效；旧文档保持 legacy-only 并
  fail-closed；任何回填/迁移另立 HITL（盘点/备份/回滚/旧库 fixture）。
- **理由**：回填会批量改写旧数据、需要迁移与回滚证据，超出最小启用
  切片；读时回填会产生隐藏写，违反读零写。
- **待批准点**：是否接受旧文档长期不可用；回填触发条件与 HITL 流程
  （Owner）。

#### D-TR-9 失败表达 / 精确 subreason（CCB 冻结）

- **推荐**：复用已冻结的 `history/read-disabled`、
  `history/read-unavailable`、`canonical-history-base-unavailable`；
  新增精确 subreason（如 sketch owner 不可用、顺序歧义、journal 不完整）
  必须走 CCB 单一词表；保持 1.91 success-only + typed RPC error；不返回
  空树/伪造 rows/base。
- **理由**：CCB-20261211-001 已把三码列为冻结方向；失败表达必须可区分
  “关闭/不可用/base 不可计算”，同时避免在 1.91 内暗改 DTO。
- **待批准点**：三码层级（主码/原因码）、fatal/非致命边界、新增
  subreason 词表与位置（CCB）。

#### D-TR-10 默认 off/回滚/证据分级

- **推荐**：C 默认 off/test-only；B-lite 独立 flag default off；C 回滚=
  删除模块/入口（无 schema/迁移）；B-lite 回滚=flag off + additive
  schema 的 forward-fix（无破坏性回退）；证据按 E0 静态核对、E1
  workspace 单测、E2 私有 backend 定向、E3 隔离真栈、E4 产品/发布分级。
- **理由**：保持产品默认不变；C 零风险；B-lite 需要可回滚的 additive
  schema 与明确证据等级，避免把工作树/报告值当产品证据。
- **待批准点**：flag 命名/缺省、回滚演练要求、E4 发布前置（Owner/CCB）。

---

## 9. 复用矩阵

| 需求 | 复用资产（仓库相对路径） | 覆盖度 | 决策 | 说明 |
|---|---|---|---|---|
| canonical row/状态/身份/错误码 | `luban-cad/packages/shared/src/modeling/history-contract.ts` | 高 | 复用 | 9 类 row/5 态、`rowId`/`historyPosition`/`OutputRef`；不复制第二套 |
| S2-01 行/端口/legacy 投影 | `luban-cad/packages/shared/src/modeling/history-schema.ts` | 高 | 复用 | `feature/sketch/plane/variable` 首切片；`legacy-unresolved`、重复 orderKey、canonical port owner 校验是基线 |
| 多输出显式 spec | `luban-cad/packages/shared/src/modeling/history-ports.ts` | 中 | 复用 | 多输出缺显式 spec fail-closed；B-lite 沿用 |
| 读 DTO/严格解析/builder/legacy 投影 | `luban-cad/packages/shared/src/modeling/history-tree-read.ts` | 高 | 复用 | C 用纯函数做分类/校验；B-lite 用同一结果形状；不新建第二套 |
| base 统一型 | `luban-cad/packages/shared/src/modeling/history-preview.ts` | 高 | 复用 | `{revision, journalSeq, rowsHash}`；C 不计算 base |
| output revision 域 | `luban-cad/packages/shared/src/modeling/output-revision.ts` | 高 | 复用 | `OutputRevision` 是输出 revision，不是历史 revision |
| 身份品牌 | `luban-cad/packages/shared/src/modeling/identity-v2.ts` | 高 | 复用 | `SketchId` 与 `FeatureInstanceId` 是不同品牌；不混用 |
| 逻辑 rowKind ↔ BIS 存储判别式 | `luban-cad/packages/shared/src/modeling/history-storage-mapping.ts` | 中 | 复用 | 纯映射；B-lite 私有 BIS schema ADR 消费 |
| backend 树读壳 | 私有 backend `getFeatureTree`/特征树读链 | 中 | 复用（只读） | C 复用只读数据；不伪造 canonical rows |
| journal | 私有 backend `OpLogEntry.commandJournal`/CommandJournal | 中 | 复用（只读） | 单调 journalSeq/链校验；覆盖不全，C 测量 |
| OpLog 顺序 | 私有 backend legacy OpLog/`orderKey` | 低 | 仅测量 | 不升格为 canonical `historyPosition` |
| output revision 权威 | 私有 backend `OutputRevisionAuthority` | 低 | 仅测量 | output revision 域，不是历史 revision |
| web 读侧 | `luban-cad/apps/web/src/modules/part-studio/hooks/useHistoryTreeRead.ts` | 中 | 不改 | C 不接 web；B-lite 未来才可能消费 |
| iTwin/BIS 基座 | `itwinjs-core` iModel/BIS | 高 | 复用 | 无 fork/native 改动；B-lite BIS schema 走私有 ADR |

**禁止**：新执行器/第二棵树/第二套 undo/表单权威；第二套 canonical
`OutputRef`；读时合成 owner/order；把 legacy 行升格 canonical。

---

## 10. 跨仓影响

| 仓/层 | C（本切片） | B-lite（后续，未授权） |
|---|---|---|
| **public `luban-cad/packages/shared`** | 无变更；不改导出/版本/freeze/bundle | 可能需 **1.92 additive**：`SketchId` owner/端口 owner 与新读 schema 版本；按 CCB/ARB 记录更新 freeze/bundle/矩阵；shared→backend→web 同批 |
| **public `luban-cad/apps/web`** | 无变更；`useHistoryTreeRead` 保持 default off | 无强制变更；若启用读面，仅消费现有结果形状；不接产品树除非另立 AIRR |
| **public `luban-cad/packages/editor/viewer`** | 无变更 | 无变更 |
| **public `docs/`** | 仅新增本 AIRR（+ README 索引行） | 需 CCB/ARB 记录、BIS schema ADR（私有）、能力账本/冻结记录同步 |
| **私有 backend 仓（仓外）** | test-only 测量模块/入口；默认 off；零写；不改 RPC 方法面 | 持久 canonical 投影、BIS schema ADR、同事务写入、测试/真栈；按私有仓发布流程 |
| **itwinjs-core / native** | 无变更 | 无变更；不涉及 ACIS/玄机几何内核/玄机约束求解器/native ABI |
| **hub/storage/ACL** | 无变更 | 无变更（读路径沿用既有授权） |

**版本**：1.91 已承载 `getHistoryTree` 声明与 default-off 壳；任何
owner/端口扩展必须作为 **1.92**（或 CCB 决定的新版本）提案，**不得在
1.91 或 `history-tree-read/1` 内静默扩展**。

---

## 11. 测试与证据

### 11.1 C（本切片）

| 测试类 | 关键断言 |
|---|---|
| StandaloneDb/隔离真栈测量 | 测量入口存在且 default off；不注册产品 RPC；不改变 1.91 方法面 |
| 只读/零写 | briefcase 字节、pending txn、undo/redo、journalSeq、Hub changeset head 不变；无 ID 分配/cache 写/ACL 变更；不获取写租约 |
| 授权 | 按既有读规则；未授权用户不可触发测量；不产生写路径 |
| 覆盖率报告 | owner/order/port/journal/base 计数与原因分布确定性；source 分类正确；报告不含 rows/base、不含私有路径/客户数据 |
| 负例 | legacy-only → base 不可计算；重复 orderKey → ambiguous；草图行 → owner 不支持；v2 `sketchId` → 不是 `FeatureInstanceId`；journal 缺失 → incomplete；mixed → 显式分类 |
| 边界 | 无 shared 导出/版本/freeze/bundle 变化；无 schema/迁移/flag 默认变化 |

> C 的测试是 **test-only 测量证据**，不是产品证据、不是 W0 accepted、
> 不是能力 full。

### 11.2 B-lite（未来）

| 测试类 | 关键断言 |
|---|---|
| 单元 | 投影行字段与 canonical `HistoryRow` 1:1；唯一 `historyPosition`；revision/`rowsHash` 确定性；mixed supersede；multi-output role/cardinality |
| 契约 | 共享读 DTO 严格解析/校验通过；legacy/deferred 规则不回归；错误码精确 |
| 真栈 | 新建/编辑/undo/redo/冷开；投影与设计/journal 同事务；base 可计算且稳定；读路径零写 |
| fixture | 旧 legacy-only、mixed、重复 orderKey、undo/redo 后、v2 sketch、feature-only、多输出 |
| 负例 | 缺 owner、顺序歧义、草图输出不可表达、多输出缺显式 spec、冷/stale base、journal 不完整、未授权、未知 schema |
| 回滚 | flag off 后旧路径不变；additive schema 旧库可读；无回填副作用 |

**证据分级**：E0 静态核对、E1 workspace 单测/契约、E2 私有 backend
定向、E3 隔离真栈、E4 产品/发布；B-lite 不得用 E1/E2 冒充 E3/E4。

---

## 12. 回滚 / 安全 / 许可

### 12.1 回滚

- **C**：删除测量模块/内部入口；无 schema/迁移/flag/契约变化；对产品/
  RPC/数据零影响。
- **B-lite**：独立 flag default off；回滚=flag off + additive schema 的
  forward-fix；不删除已写入数据；旧文档不受影响；任何回填/迁移不在
  B-lite 内（另立 HITL）。
- 回滚不得只手改 hash；必须与版本/导出/代码同批，保持 checker 一致。

### 12.2 安全

- 读路径零写：无 rebuild/几何求值/ID 分配/params/BIS/cache/journal/
  undo/push/ACL 写；不获取写租约。
- 授权：沿用 `feature.read` 既有规则；未授权拒绝；不新增权限面。
- 数据诚实：缺 owner/唯一顺序/持久 base 时 fail-closed，不伪造
  rows/base；mixed 不静默丢弃。
- 公私边界：公共仓不出现私有路径/源码/native 证据/客户数据；C 报告
  只含聚合/脱敏值。

### 12.3 许可

- 无 ACIS/玄机几何内核/玄机约束求解器/libslvs 变更；无 native/ABI 变更；无新第三方
  依赖；不涉及 blocked-license 能力接线。

---

## 13. 开放问题

| # | 开放问题 | 当前状态/建议（未批准） | 需要的动作 |
|---|---|---|---|
| 1 | **sketch owner 方案** | `SketchId` additive（shared 1.92）或 feature-only 范围；草图 region/curve 输出与 feature input 边需新端口语义 | D-TR-2；Owner/CCB/ARB |
| 2 | **journal 覆盖** | 当前仅部分 op 入 CommandJournal；undo/discard 可能 fail-closed | D-TR-4/6；backend 测量 + CCB |
| 3 | **revision undo 语义** | undo 是“新 revision 追加”还是“回退 revision”未定；影响 base/stale | D-TR-4/6；ARB/CCB |
| 4 | **definition pin** | `HistoryRowDefinitionRef {interfaceId, version}` 与 params `paramsVersion/paramsDigest` 的绑定/回读 | D-TR-4/7；ARB |
| 5 | **sketch input 边** | feature 消费草图 region 的 `sourceRowId`/`portId` 如何表达（草图行无 canonical owner） | D-TR-2/5；shared 1.92 提案 |
| 6 | **BIS 承载** | element vs aspect、workspace 作用域、schema 版本 | D-TR-7；私有 schema ADR |
| 7 | **mixed supersede** | 同一 `featureInstanceId` 的 legacy 行排除规则/诊断；`legacyStableId` 不做推测匹配 | D-TR-5；CCB |
| 8 | **checkpoint 绑定** | `rowsHash`/`portsHash`/`refsHash`/journal high-water 与 Version/checkpoint 的回读验证 | D-TR-4/7；WP-08/ARB |
| 9 | **多输出 role** | `FeatureDefinitionPortV1` vs `FeatureOutputPort` 权威；feature-only 首切片是否覆盖多输出 | D-TR-2/5；CCB/ARB |
| 10 | **featureInstanceId 暴露** | 读 DTO/display 是否暴露 `featureInstanceId`；legacy `stableId` 回退边界；不得合成 | D-TR-5/9；CCB |

---

## 14. 授权边界与下一步

### 14.1 授权边界

- **C 首切片可在 Owner 指令下先行**：私有仓 **test-only、默认 off、
  只读、零 schema/迁移/写**；只产诊断/覆盖率；不返回 rows/base；不改
  shared/RPC/产品默认。
- **B-lite 在 Owner/CCB 批准 D-TR-1..10 前不得开工**；即使 C 完成，
  也不得直接进入持久投影/回填/产品读面。
- 本文件本身不是 C 之外的实现授权；C 的具体开工仍须遵守私有仓的
  AIRR/测试/证据流程，并保持公共仓只引用类别级结论。

### 14.2 建议下一步

1. **执行 C**：在私有仓实现 test-only 测量，产出 owner/order/port/
   journal/base 覆盖率与原因分布（脱敏、聚合）。
2. **D-TR 评审**：C 结果作为 D-TR-1..10 的输入；Owner/CCB/ARB 逐项
   记录决定；D-TR-2（sketch owner vs feature-only）优先。
3. **若 D-TR 批准 B-lite**：先私有 BIS schema ADR，再 shared 1.92（如
   需要）提案，再 backend 持久投影与真栈证据；shared→backend→web 同批。
4. **回填/迁移另立 HITL**：不得夹带在 B-lite 首切片。
5. **任何一步都不得**改变 `getFeatureTree` 产品树、`getHistoryTree`
   default-off、v1 默认、Gate/Stage/能力账本。

---

## 15. 不宣称

- 不宣称本文件是 AIRR/ADR 正式批准、接口冻结、CCB/ARB 签收、证据或
  实现完成。
- 不宣称 typed canonical rows/`deferredRows`/`legacyRows`/可计算 base
  已实现/已证明/可用。
- 不宣称 IT-1/IT-2/IT-3 已有非 fail-closed 的正式裁决；不宣称 sketch
  owner 扩展、orderKey 归一化或 placeholder base 已批准。
- 不宣称 C 已执行或已有覆盖率数值；本文件未运行任何测量。
- 不宣称 shared 1.92 已存在/已提案/已冻结；不宣称任何接口/版本变化。
- 不宣称私有 backend 的现状可由公共仓独立验证；W2/W3 计数为私有仓
  报告值。
- 不宣称产品启用、release、能力 full 或 v1 默认变化。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本
  full=0；v1 仍是产品默认写路径。**

---

## 16. 依据与锚点

- AF-2 接线计划：`docs/architecture/AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md`
- AF-2 W1/W4 Owner 决策：`docs/architecture/AF-2-W1-OWNER-DECISION-2026-12-11.md`、
  `docs/architecture/AF-2-W4-OWNER-DECISION-2026-12-11.md`
- AF-2 实现证据：`docs/architecture/AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`
- CCB 决策记录：`docs/architecture/CCB-20261211-001-DECISION-RECORD-2026-12-11.md`（Signed/Approved 2026-12-11）
- AF-1 契约提案：`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`、
  `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`、
  `docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`
- AF-1 基线：`docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`
  （DB-02/DB-08）
- 只读源码锚点（不是证据/冻结清单）：
  `luban-cad/packages/shared/src/modeling/history-contract.ts`、
  `history-schema.ts`、`history-ports.ts`、`history-tree-read.ts`、
  `history-preview.ts`、`output-revision.ts`、`identity-v2.ts`、
  `history-storage-mapping.ts`、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`

---

*AIRR — AF-2 Typed Canonical History Rows 最小启用（Proposed，
2026-12-11）；C shadow 测量获 Owner 指令（私有仓 test-only/默认 off/
只读/零 schema/迁移/写）；Owner 2026-12-11 已批准 D-TR-1..10 并授权
B-lite default-off（见 AF-2-BLITE-OWNER-DECISION）；B-lite 未实现/未启用；
本文件不构成 AIRR/ADR 正式批准、接口冻结、实现授权或证据；未修改任何
代码/测试/配置/冻结记录；未 commit/push/publish；Gate 不变。*

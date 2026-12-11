# AF-2 历史树读面 backend/web 接线计划（History Tree Read Integration Plan）

> **状态：Proposed / 接线计划（Integration Plan），2026-12-11。**
> 本文件**不是** AIRR/ADR 批准、**不是**接口冻结、**不是**实现授权、
> **不是**证据、**不是** CCB/ARB 签收，**不是** Gate/Stage/release 变化。
> 本文件只描述在既定 AF-1/AF-2 设计输入下，把历史树读 DTO 与
> `getHistoryTree`（工作名）接到 backend/web 的**计划、裁决前置与回滚边界**；
> 不宣称 backend/web 已实现、未宣称任何能力可用。
>
> 依据（仓库相对路径）：
> - `docs/architecture/AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md`
> - `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`
> - 只读事实锚点（不是证据/冻结清单）：
>   `luban-cad/packages/shared/src/modeling/history-tree-read.ts`、
>   `history-schema.ts`、`history-ports.ts`、`history-preview.ts`、
>   `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
>   `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureSystem.ts`、
>   `hooks/useFeatureTree.ts`、`tree/FeatureTree.tsx`、
>   `internal/rpc-v2-write-gate.ts`
>
> 公共仓边界：本文件只使用仓库相对路径与类别级/公开事实；不包含私有绝对路径、
> 私有源码、密钥、native 构建证据或客户数据。backend 现状以**类别级**描述，
> 不构成对私有仓状态的独立验证或证据。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
> v1 仍是产品默认写路径。**

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-2 的接线计划（Proposed）**：把已经存在的 shared 内部读 DTO 模块
  （`history-tree-read.ts`，internal/test-only）接到 1.91 RPC、backend
  default-off 能力壳与 web default-off 读 hook 的分波计划。
- **三个树干缺口的裁决申请**：在 backend 只有 legacy `FeatureTreeEntry`、
  没有 canonical `HistoryRow` 持久化读取的现状下，本文件把“草图/plane/
  variable 无持久 owner”“legacy `orderKey` 非唯一全序”“legacy-only 无
  ordered-history base”列为必须先行裁决的问题（§4）。
- **评审输入**：供 CCB/ARB 决定导出面、1.91 版本列车、能力码与数据语义；
  供 backend/web 在获授权后按波次实施。
- **回滚边界的明确化**：每一波给出不迁移数据、不改产品默认、可撤回或
  forward-fix 的边界（§5）。

### 1.2 本文件不是什么

- **不是批准/冻结**：不批准 WP-02 读 DTO、不批准 S2-01/03/04 AIRR、
  不冻结任何 shared 类型/RPC 方法/schema/错误码/导出面/`interfaceVersion`、
  不更新 `INTERFACE-FREEZE-MATRIX.md`/`modeling-contract-freeze.json`/
  `contract-bundle.json`/`rpc-validator-freeze.json`。
- **不是实现/授权**：不授权写 backend/web 代码、测试、RPC、schema、迁移或 UI；
  AF-2 后续每一波必须另有开工授权。
- **不是证据**：不含测试计数、真栈结果、性能数据或发布产物；本文件未运行
  测试/构建/真栈/发布命令。
- **不是产品启用**：不改变 v1 默认、不启用 v2、不改变任何 flag/默认值。
- **不是私有仓状态声明**：不宣称 backend 当前行为、镜像、版本或发布状态已由
  本文件核验；backend 事实仅作为**类别级输入**，最终以对应仓的正式记录/产物
  为准。

### 1.3 固定快照（2026-12-11）

| 项 | 状态 |
|---|---|
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release** |
| W0 | reviewed=5、accepted=0 |
| 能力账本 | full=0 |
| 产品默认 | v1 仍是产品默认写路径；v2 能力默认 off |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.90.0"` 为工作树；CCB 未签字、未发布、未启用；所有新增按 **1.91** 提案 |
| shared 读模块 | `history-tree-read.ts` 已内部实现并有内部测试；**未**从 `modeling/index.ts` 导出、**未**接 RPC、**未**进入 freeze/bundle |
| backend | 只有 legacy `FeatureTreeEntry` 树读；没有 canonical `HistoryRow`/`HistoryTreeRowV1` 持久化读取；没有 `getHistoryTree` 产品实现 |
| web | 产品树唯一读通道是 `useFeatureSystem.refresh` → `getFeatureTree`；`FeatureTree` 依赖 legacy 字段；没有 `getHistoryTree` hook |

### 1.4 状态词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **Proposed / 接线计划** | 计划、前置裁决与分波建议，供评审 | 批准、冻结、实现授权 |
| **internal / test-only** | shared 模块只在 workspace 内部被测试引用，不在 public 导出图 | 已导出、已接 RPC、已产品化 |
| **default-off** | 能力默认关闭，关闭时返回显式不可用码，不返回空树/假行 | 已启用、已可用 |
| **未实现** | 本文件不宣称任何 backend handler / web hook 存在 | 禁止实现；实现须另立授权 |
| **裁决项** | 需要 CCB/ARB 独立记录的问题 | 本文件可代签、可默认生效 |

---

## 2. 目标与原则

### 2.1 目标

1. **保留 `getFeatureTree` 为产品唯一树源**：返回形状与字段语义逐字兼容；
   旧客户端不受影响；任何新读面都不得替换它。
2. **新增 default-off、additive 的 `getHistoryTree`（工作名）**：只在 1.91
   提案；方法名、签名、错误码、导出集由 CCB 定；默认关闭时显式不可用。
3. **shared 只提供读 DTO/严格解析/纯 builder/投影**：不执行特征、不做
   dirty/undo/端口权威、不发起 I/O、不读文档。
4. **backend 只做能力门控、已有身份的只读补充与编排**：不伪造 canonical
   rows、不把 legacy 行升格、不重建/求值/写事务；关闭时返回稳定不可用码。
5. **web 独立 hook、按需调用**：新 hook 不进入 `useFeatureSystem.refresh`
   的刷新链，不进入 `FeatureTree` 的数据面，不形成第二棵产品树。
6. **不伪造 canonical 事实**：缺身份、缺唯一全序、缺 canonical base 时，
   宁可返回显式不可用/diagnostic，也不猜、不补、不降级成“看似 canonical”。

### 2.2 单一权威边界

| 层 | 本计划中承担 | 明确不承担 |
|---|---|---|
| `getFeatureTree` / `FeatureTreeEntry` | 产品唯一树读；逐字兼容；旧客户端继续使用 | 新 typed rows、canonical 语义 |
| `getHistoryTree`（工作名） | additive、只读、default-off 的历史树读面；失败显式 | 替换旧方法、写入、第二棵树 |
| shared `history-tree-read.ts` | 读 DTO 形状、严格 parser/validator、纯 builder、legacy 投影边界 | RPC handler、数据读取、执行器、第二套 `HistoryRow`/端口权威 |
| backend | 注册与门控、授权、已有持久身份的只读投影编排、稳定错误信封 | 新造身份、legacyRows 伪造、rebuild/几何求值、读路径写 |
| web 新 hook | 按需调用、严格解析、disabled/失败呈现 | 产品树数据源、store 树状态、选择/undo/写路径 |
| `useFeatureSystem.refresh` | 继续只服务 `getFeatureTree` + `getBodies` | 接入 `getHistoryTree`、双读放大 |

### 2.3 硬性禁止

- 禁止把 `getFeatureTree` 的返回改成包装对象或新增必填字段；
- 禁止把 `LegacyHistoryRowV1` 放进 canonical `rows`，或把 legacy `rowId`
  与 canonical `rowId` 互相转换；
- 禁止在 shared/backend/web 任一层新造 `featureInstanceId`/`stableId`/
  sketch owner 来“凑齐”投影；
- 禁止为通过测试而返回空树、`source` 假分类、`revision` 假值或空
  `rowsHash` 伪造；
- 禁止新 hook 写 store 树状态或与 `FeatureTree` 共用同一数据通道；
- 禁止在 CCB 记录前导出 shared 模块、增加 RPC 方法或 bump
  `interfaceVersion`；
- 禁止读路径触发 rebuild、几何求值、ID 分配、params/BIS/cache/journal/
  undo/push 写或 ACL 变更。

---

## 3. 现状（类别级）

### 3.1 backend

| 现状 | 类别级事实 | 对计划的影响 |
|---|---|---|
| 读壳 | `getFeatureTree` 的 RPC 实现 → 特征服务 → 树条目构建，是现有唯一树读链 | `getHistoryTree` 必须是新方法，不能改旧返回 |
| 树生成 | 树条目由特征行/草图行读取结果 + OpLog `orderKey` 组装；输出 legacy `FeatureTreeEntry[]` | 旧树顺序是 legacy 显示顺序，不是 canonical `historyPosition` |
| 身份投影 | 特征行可带 `featureInstanceId`（v2 身份投影，受 flag 控制）、`stableId`
（v1.87+，旧文档可回退 BIS FederationGuid）、`refVersion`/`paramsVersion`/
`paramsDigest` | 身份是**投影**而非本计划可新造；草图/plane/variable 行不带这些字段 |
| canonical 持久化 | **没有** canonical `HistoryRow`/`HistoryTreeRowV1` 持久化读取；没有
ordered-history revision 权威；只有 OpLog `journalSeq` 与 legacy 条目 | `HistoryTreeReadResultV1.base` 无法从“已持久 canonical 状态”计算；typed canonical rows 不存在 |
| 草图行 | 草图行无 `featureInstanceId`/`stableId`；草图 `orderKey` 可能由位置推导且可能重复 | legacy 投影对含草图文档大概率 `legacy-unresolved`（§4.1/§4.2） |
| 身份 flag | 特征 `featureInstanceId`/v2 投影依赖后端开关；关闭时旧读面回退 `stableId`/`id` | “特征有身份”不是无条件事实；计划必须按能力检测，不得假设 |

> 以上为只读探索的**类别级总结**，不是对私有仓源码/产物的证据引用；具体
> 行为以 backend 正式记录和发布产物为准。

### 3.2 web

| 现状 | 事实 | 对计划的影响 |
|---|---|---|
| 唯一树读通道 | `useFeatureSystem.refresh` 是产品树唯一读入口：并行调用
`getFeatureTree` 与 `getBodies`，由 `onCommitted`/`onAfterUndoRedo`/
`applyOp` 成功/手动 refresh 触发 | 新读面**不得**挂进该 refresh；否则形成双读放大并改变产品刷新语义 |
| 视图映射 | `useFeatureTree` 把 `FeatureTreeEntry[]` 按 `orderKey` 排序并映射为
`FeatureNode`，依赖 `id`/`featureType`/`orderKey`/`status`/`suppressed`/
`params`/`name` | 不能直接把 `getHistoryTree` 的行塞进 `FeatureTree`；字段与身份语义不同 |
| 身份读面 | 树行身份由 `readFeatureTreeEntryIdentity` 只读投影（v2/legacy 计数与
稳定诊断）；`rpc-v2-write-gate` 依赖树行 `featureInstanceId`/`refVersion`/
`paramsVersion`/`paramsDigest` | 新读面不改变写门；不得把 `HistoryTreeRowV1`
当作写身份来源 |
| 无新 hook | 当前没有 `getHistoryTree` 调用、没有 disabled 态、没有 typed 诊断面 | web 接线必须是独立、default-off、按需的后续波次 |

### 3.3 shared

- `history-tree-read.ts` 已**内部实现**：
  - `HistoryTreeReadResultV1`（`schemaVersion: 'history-tree-read/1'`）、
    `HistoryTreeReadBaseV1`（`HistoryPreviewBaseV1` 的纯别名，
    `'map-history-preview-base/1'`）、`DeferredHistoryTreeRowV1`、
    `HistoryTreeDisplayV1`、`source` 分类；
  - 严格 parser/validator（unknown key、重复 rowId/position、单生产者、
    deferred 诊断、order/display/source 一致性）与纯 builder；
  - legacy `FeatureTreeEntry` → `LegacyHistoryRowV1` 的投影边界，复用
    `projectLegacyFeatureTree`，只在 `orderKey` 唯一全序时成功；
  - 内部新增诊断码（如 `history-tree-read/*`、`history-schema/deferred-row-kind`、
    `history-schema/unsupported-schema-version`）只在本模块/测试使用，
    **不是** wire 词表，CCB 未批前不得写入契约。
- 该模块**未**从 `luban-cad/packages/shared/src/modeling/index.ts` 导出，
  **未**进入 modeling freeze/bundle，**未**接 RPC；现有单元测试是
  workspace internal 测试，**不是**产品证据、不是 W0 accepted、不是能力 full。
- 读模块本身无 I/O、无时钟/随机、无执行/求值/写；这是后续接线可回滚的
  基础，但不等于已可产品化。

### 3.4 版本与握手

- `isVersionCompatible(backend, frontend)` 语义：同 major 且 backend minor
  ≥ frontend minor。
- **1.90 backend + 1.91 web = 握手不兼容**：1.91 web 不能连 1.90 backend；
  客户端必须显式提示升级/回退，不得把“方法不存在”当作可静默回退。
- 1.91 backend + 1.90 web = 握手兼容：旧 web 只调用旧方法，旧返回逐字兼容；
  由于 R2 应用层精确门未实现，1.91 backend 不得向 1.90 web 下发新字段/
  新 DTO。
- 1.91 backend + 1.91 web 的 `getHistoryTree` 三态：**启用**（返回
  `HistoryTreeReadResultV1`）/ **default-off**（稳定不可用码，建议
  `history/read-disabled`，不返回空树/假 canonical）/ **不可用**
  （方法未注册/未实现，客户端显式提示并只读回退 `getFeatureTree`）。
- 当前 1.90.0 是工作树、CCB 未签字、未发布、未启用；本计划所有新增按
  1.91 提案，不扩 1.90。

### 3.5 现状结论

在没有 canonical `HistoryRow` 持久化读取、草图/plane/variable 无持久 owner、
legacy `orderKey` 可能重复、legacy-only 无 ordered-history base 的现状下：

- `getHistoryTree` **不能诚实地“启用”**为产品级 typed 树；
- 能先落地的只有：shared 内部模块（已 internal）、1.91 方法声明与
  default-off 能力壳；
- typed rows 的真栈证据必须等 §4 三项裁决与（至少一部分）canonical 持久化
  读取落地后另立波次，不能在本计划内宣称。

---

## 4. 三个必须先裁决的树干缺口

> 以下三项是本计划能否从“default-off 壳”进入“可返回 typed rows”的
> **前置裁决**。每项给出事实、选项、推荐、影响与 owner。**推荐不是决定**；
> CCB/ARB 必须在独立记录中作出选择，backend 才可据此实现与取证。

### 4.1 IT-1：草图/plane/variable 的 legacy owner

**事实**

- `LegacyHistoryRowV1.owner` 只接受两类：
  `featureInstanceId`（`featureIdKind:"featureInstanceId"`）或 v1.87+
  `stableId`（`featureIdKind:"legacyStableId"`）。
- `projectLegacyFeatureTree` 对两者都缺失的条目 fail-closed：
  `legacy-unresolved` + reason `missing-feature-identity`；整次投影失败，
  不返回部分行。
- 现有 `FeatureTreeEntry` 中，草图行**不带** `featureInstanceId`/
  `stableId`（草图不是 feature/config 目标）；plane/variable 行同样没有
  canonical `FeatureInstanceId`；特征行是否带 `featureInstanceId` 还依赖
  v2 身份投影 flag，关闭时只能回退 `stableId`/`id`。
- 因此：**任何包含草图行的文档，legacy 投影都不能成功**；若把结果裁成
  “只返回特征行”，就是静默丢弃/部分树，违反 WP-02 与 S2-01。

**选项**

| 选项 | 行为 | 优点 | 缺点/风险 |
|---|---|---|---|
| **A（推荐）fail-closed** | 缺 owner → 整次 legacy 投影 `legacy-unresolved/missing-feature-identity`；`getHistoryTree` 对该文档返回 default-off/不可用；不返回部分行 | 诚实、零伪造、与现有 S2-01 规则一致；无需 schema 变化 | 含草图/plane/variable 的旧文档不能使用新读面；typed rows 覆盖极窄 |
| B 扩展 owner kind | 在 shared 增加第三种 owner（如 sketch/plane/variable 持久 id）并映射到 `LegacyHistoryRowV1` | 可覆盖旧草图行 | 契约/schema 变更；必须定义跨 copy/rename/重排的稳定性；`history-tree-read/1` 不能静默扩；需 CCB + 新版本 |
| C 后端读时补 owner | backend 用草图/变量/plane 的位置或名称合成 owner | 不改 shared | 合成 id 不是持久身份；重排/重名即碰撞；等于伪造，禁止 |
| D 只返回特征子集 | 跳过无 owner 行，返回其余 | 实现简单 | 静默丢弃/部分树；与 WP-02 §3.2 互斥，禁止 |

**推荐（Proposed）**

1. 1.91 首切片采用 **A**：不扩展 owner kind，不合成 owner；含
   sketch/plane/variable legacy 行的文档在 legacy 投影上 fail-closed。
2. 若产品确需覆盖旧草图行，**另立** owner-kind/身份 schema 提案
   （新 `schemaVersion`、跨 copy/rename 稳定性论证、旧库 fixture、回滚），
   不与本读面切片捆绑。

**影响**

- 1.91 的 `getHistoryTree` 只对“所有 legacy 行都有 accepted owner”的文档
  可能启用（通常是仅特征的 legacy 文档，或未来的 canonical 文档）；
- 多数现有 Part Studio 含草图，因此新读面在 1.91 主要是 disabled/
  diagnostic 能力，不改变产品树；
- 写入/旧客户端零影响；`getFeatureTree` 继续工作。

**Owner**

- **裁决 owner：CCB/ARB**（owner 语义、是否扩展）；
- **实现/取证 owner：backend**（按裁决门控与错误信封）；
- web 无权决定身份。

### 4.2 IT-2：legacy `orderKey` 非唯一全序

**事实**

- S2-01 只在 `orderKey` 为**有限且互不相同**的全序时把条目映射为
  `historyPosition`；重复、`NaN`、无穷、缺失 → 整次投影
  `legacy-unresolved`（reason：`invalid-order-key`/`duplicate-order-key`）。
- backend 树条目的 `orderKey` 包含由位置推导的草图行键，可能与特征行或
  其他草图行重复；旧数据没有全局唯一顺序保证。
- `orderKey` 不是身份；读时重排/重编号会产生一个未持久化的顺序，若伪装成
  `historyPosition` 就是第二套顺序权威。
- mixed 文档中 legacy 投影失败**不能**被“只返回 canonical 行”掩盖
  （WP-02 §3.2：那是静默丢弃）。

**选项**

| 选项 | 行为 | 优点 | 缺点/风险 |
|---|---|---|---|
| **A（推荐）fail-closed** | 保持 S2-01：重复/非法 `orderKey` → `legacy-unresolved`；`getHistoryTree` 不可用；读取零改写 | 与既有规则一致、无隐藏语义、零数据写 | 重复键文档无法使用新读面 |
| B backend 读时归一化 | backend 在读取时生成唯一 tie-break（如 `(orderKey, rowKind, owner)`），交给投影 | 可让更多旧文档“看起来可用” | 产生未持久化顺序；必须由 CCB 定义 tie-break；不得称为 canonical `historyPosition`；仍需 owner（IT-1） |
| C 持久修正旧数据 | 迁移/写回唯一 `orderKey` | 根治 | 迁移/HITL/回滚/旧库 fixture 全部需要；超出读切片 |
| D 新增“无位置 legacy 行”类别 | 扩展读 DTO 表示无 `historyPosition` 的 legacy 行 | 可保留行 | schema 变更；`history-tree-read/1` 不允许；且仍缺 owner |

**推荐（Proposed）**

1. 1.91 首切片采用 **A**：不归一化、不写回、不猜；重复键稳定
   `legacy-unresolved`。
2. 若产品确需 **B**，必须另立 CCB 记录：明确 tie-break 规则、只读、
   不持久化、不进入 canonical 语义，并有确定性测试与 mixed 文档负例；
   不得静默上线。

**影响**

- 任何重复 `orderKey` 都会让 legacy 投影整体失败；含重复草图键的文档在
  1.91 不可用；
- 不会影响 `getFeatureTree` 的产品顺序与显示；
- 若未来 canonical rows 存在，duplicate canonical `historyPosition` 仍按
  `history/duplicate-position` fail-closed，与 legacy 规则分开。

**Owner**

- **裁决 owner：CCB/ARB**（是否允许读时归一化及其语义）；
- **实现/取证 owner：backend**（检测、稳定诊断、零改写）。

### 4.3 IT-3：legacy-only 文档没有 ordered-history base

**事实**

- `HistoryTreeReadBaseV1` 与 WP-06 命令 base 同形：
  `{schemaVersion:'map-history-preview-base/1', revision, journalSeq,
  rowsHash}`；`revision` 是 ordered-history revision，`rowsHash` 覆盖
  canonical rows（空 canonical 集合也有确定 hash）。
- backend 没有 ordered-history revision 权威；legacy-only 文档只有 OpLog
  `journalSeq`。把 `journalSeq` 当 `revision` 是**域混淆**，WP-02 明确
  禁止。
- `revision: 0` 可以是合法非负整数，但在 legacy-only 文档中它不是
  “第 0 个 ordered-history revision”，而是“没有 canonical 历史”；空
  `rowsHash` 会被误读为“canonical rows 为空”，与“没有 canonical 读取面”
  不是一回事。
- 读 base 被明确为只读快照 pin，不是写权限/租约/命令 token；但客户端仍可
  把它作为 `FeatureOpCommandV1.baseHistory` 的候选值（服务端会重验）。
  给 legacy-only 文档一个“看起来像 base”的对象，会制造误用面。

**选项**

| 选项 | 行为 | 优点 | 缺点/风险 |
|---|---|---|---|
| **A（推荐）disabled-only** | 无法从已持久 canonical 状态计算 base → 返回稳定不可用码（建议 `history/read-disabled` 或 CCB 记录的更精确码）；不返回结果 | 不伪造 pin、零误用、与 default-off 一致 | legacy-only 文档完全不可读新面 |
| B revision=0 + 空 rowsHash | 允许 legacy-only 结果，base 用占位 revision=0、空 canonical 集合 hash | 可让 features-only 文档返回 legacy rows | 语义含混；revision 0 与真实 revision 0 无法区分；客户端可能误用；必须 CCB 明确记录 |
| C 新 base 形状/可空 base | `base?: ...` 或 `legacyBase` 变体 | 语义最诚实 | `history-tree-read/1` 不兼容变化；需新 schema/CCB；本切片不做 |
| D 只返回 canonical rows 且无 base | 省略 base | 简单 | 违反 WP-02“base 必需”；无法防 stale/误用 |

**推荐（Proposed）**

1. 1.91 首切片采用 **A**：只在 backend 能从**已持久 canonical 状态**
   计算 `revision`/`journalSeq`/`rowsHash` 时才启用；否则返回不可用，
   不构造 base。
2. 不允许把 `journalSeq` 映射为 `revision`；不允许用 `revision:0`/
   空 `rowsHash` 伪造 legacy base。
3. 若未来需要 legacy-only 读面，另立 base 语义提案（新 schema 版本 +
   客户端禁用命令 base 的显式规则 + CCB 记录）。

**影响**

- 1.91 的 `getHistoryTree` 在 canonical 持久化读取存在之前基本只能返回
  disabled；这是诚实结果；
- 不会产生任何可被当作命令 base 的 legacy pin；
- `getFeatureTree` 继续是 legacy 文档的唯一树读。

**Owner**

- **裁决 owner：CCB/ARB**（base 域语义、是否允许占位）；
- **实现/门控 owner：backend**（只在可计算时启用，否则 fail-closed）。

### 4.4 裁决汇总

| ID | 缺口 | 推荐首切片 | 主 owner | 若按推荐裁决的 1.91 结果 |
|---|---|---|---|---|
| **IT-1** | 草图/plane/variable 无持久 owner | fail-closed，不扩展 owner kind | CCB/ARB（实现：backend） | 含草图/plane/variable 的 legacy 文档不可用 |
| **IT-2** | legacy `orderKey` 非唯一全序 | fail-closed，不读时归一化/不写回 | CCB/ARB（实现：backend） | 重复键文档不可用；无未持久化顺序 |
| **IT-3** | legacy-only 无 ordered-history base | disabled-only，不伪造 base | CCB/ARB（实现：backend） | 无 canonical base 的文档不可用 |

> 三项裁决均不改变 Gate/W0/能力账本；裁决记录必须写入独立文档（CCB/ARB
> 记录），本文件不代签。若 CCB/ARB 选择非推荐项，必须同时定义新 schema/
> 版本、客户端规则、测试与回滚，再进入 W3。

---

## 5. 分波计划

> 所有波次默认 off、无产品启用、无 release；每波必须先取得对应开工授权。
> 依赖顺序：W0 → W1 → W2 → W3 → W4；W3 依赖 §4 裁决，W4 依赖 W3 的
> 可启用证据。任何一波都不得把 `getFeatureTree` 替换或把新读面接入产品树。

### W0 — shared 内部模块（done internal，非实现证据）

- **范围**：`history-tree-read.ts` + 内部测试；只在 workspace 内被测试引用；
  不导出、不接 RPC、不改 `interfaceVersion`、不改 freeze/bundle。
- **入口条件**：AF-2 test-only 开工授权（已有 AF-2 AIRR 记录）。
- **出口条件**：严格 parser/builder/legacy 投影正负例在 shared 内部通过；
  tsc/build 通过；无 public 导出变化。
- **回滚边界**：删除模块/测试即可；对产品、RPC、数据、flag 零影响。
- **诚实说明**：内部测试不是产品证据、不是 W0 accepted、不是能力 full。

### W1 — CCB 导出与 1.91 版本列车

- **前置**：CCB 在独立记录中批准：
  - 方法名/签名（工作名 `getHistoryTree`；scope 参数与 `getFeatureTree`
    同语义）；
  - 读 DTO 导出集（`HistoryTreeReadResultV1`/`HistoryTreeReadBaseV1`/
    `DeferredHistoryTreeRowV1`/`HistoryTreeDisplayV1` 及必要的传递类型；
    纯 builder/validator 是否 public 由 CCB 定）；
  - 错误码词表（建议 `history/read-disabled`，以及 fatal/非致命诊断的
    边界）；
  - `interfaceVersion = 1.91.0`、freeze/bundle/`INTERFACE-FREEZE-MATRIX.md`
    登记方式；
  - 1.91 握手矩阵与旧客户端策略。
- **范围**：shared 源码的 type-only/public 导出（禁止 `export *` 整个内部
  模块）、RPC 方法声明、版本 bump、按 CCB 记录更新 freeze/bundle/矩阵。
  **不改 backend/web 行为**。
- **出口条件**：导出面与冻结记录一致；`getHistoryTree` 在 shared 接口中
  可声明（即使 backend 尚未实现）；1.90/1.91 兼容矩阵写入契约提案；
  freeze/bundle 生成物无手改。
- **回滚边界**：
  - **发布前**：可撤回导出/版本变更；
  - **发布后**：不得删除已发布方法或回退版本号；回滚 = 保持方法注册并
    默认 disabled，或在下一 additive 版本 forward-fix；旧 1.90 web 不受
    影响。

### W2 — backend default-off 能力壳

- **范围**：在 backend 注册 `getHistoryTree` handler；默认返回稳定不可用
  （建议 `history/read-disabled`）；按既有读授权规则鉴权；**零写**；不
  rebuild/求值；不读取 legacy 条目来伪造 `legacyRows`；不返回空树。
- **明确不做**：不实现 typed rows、不计算 base、不做 legacy 投影、不改
  `getFeatureTree`。
- **测试**：StandaloneDb/隔离真栈的注册、default-off 信封、零写、授权、
  旧方法逐字兼容（§6.2）。
- **出口条件**：1.91 backend 上方法存在且 disabled 行为稳定；旧 web 兼容；
  无数据/flag 默认变化。
- **回滚边界**：保持 flag/default off；移除 handler 不发数据迁移；无需
  旧库影响。
- **依赖**：W1；不依赖 IT-1/2/3 的具体选择（因为本波只做 disabled 壳）。

### W3 — backend 1.91 隔离真栈

- **前置**：W1+W2 的测试产物可用；§4 三项裁决已记录并已按裁决实现门控；
  隔离真栈环境可用；backend 变更按其仓的构建/发布流程产出测试产物。
- **强制范围（无论裁决如何）**：
  - disabled/default-off 信封、稳定码、零写、授权、注册；
  - `getFeatureTree` 在 1.91 backend 上逐字兼容；
  - 1.91 backend + 1.90 web 的旧客户端路径；
  - 1.91 web + 1.90 backend 的握手失败显式提示（可在契约/模拟层验证）。
- **条件范围（仅在裁决允许且存在可计算 base/canonical fixture 时）**：
  - canonical rows/deferredRows 的 typed 返回；
  - legacy 投影在 features-only fixture 上的行为；
  - source/order/display/diagnostics 的严格一致性。
- **诚实说明**：在 canonical `HistoryRow` 持久化读取未落地前，**不得**
  为了 e2e 造 canonical 行或伪造 base；若三项裁决均为 fail-closed/
  disabled，本波只证明 disabled/零写/授权/注册，不产生 typed rows 证据。
  这是允许的结果，不是失败。
- **回滚边界**：能力 flag 关闭；无数据迁移；测试 fixture 可删除。
- **不做**：不发布、不产品启用、不改 web 默认。

### W4 — web default-off hook + 专用 e2e

- **前置**：W3 的有限证据被接受；CCB 批准 web 读侧暴露范围；独立构建期
  flag（如 `VITE_HISTORY_TREE_READ=off|shadow`，缺省 off，最终名由 CCB/
  web owner 定）。
- **范围**：
  - 新增独立 hook（工作名 `useHistoryTreeRead`）：接受 `connectionKey`/
    scope，按需调用 `getHistoryTree`；
  - **不**进入 `useFeatureSystem.refresh`，**不**写 `store.tree`，
    **不**改 `FeatureTree` 数据面；首切片只做诊断/只读呈现（例如隐藏
    diagnostic 面板），不形成第二棵产品树；
  - disabled/不可用时显式提示并继续使用 `getFeatureTree`；严格解析失败
    显示稳定 code/path，不猜 typed rows；
  - 专用 e2e：仅在隔离真栈 + 显式 flag 下运行，断言产品树仍走
    `getFeatureTree`、无第二棵树、无写、disabled 路径正确。
- **回滚边界**：flag off 即不调用；删除 hook/接线无持久化状态；不改产品
  默认。
- **条件**：若 W3 没有可启用的 typed rows 证据，W4 只做 disabled 路径的
  flag/提示接线，或暂缓；不得为 e2e 伪造数据。

### 分波摘要

| 波次 | 内容 | 是否改 public 导出 | 是否改 backend | 是否改 web | 回滚 |
|---|---|---|---|---|---|
| W0 | shared internal（已完成内部） | 否 | 否 | 否 | 删除模块/测试 |
| W1 | CCB 导出 + 1.91 声明 | 是（按 CCB 记录） | 否 | 否 | 发布前撤回；发布后 forward-fix + disabled |
| W2 | backend default-off 壳 | 否 | 是（私有仓） | 否 | flag off / 移除 handler |
| W3 | backend 隔离真栈 | 否 | 是（证据/门控） | 否 | flag off；无迁移 |
| W4 | web default-off hook + e2e | 否（消费 W1 导出） | 否 | 是（default off） | build flag off |

---

## 6. 测试矩阵

> 本矩阵是**计划**，不是执行结果；本文件不引用任何通过/失败计数。现有
> shared 内部测试文件存在，但仍是 internal/test-only，不是产品证据。

### 6.1 shared

| 测试类 | 关键断言 | 状态 |
|---|---|---|
| 严格解析 | unknown key、非 plain object、sparse 数组、错误版本 → 稳定失败码；不静默强转 | 已有内部测试（本计划未运行，不引用结果） |
| 行/顺序一致性 | 重复 rowId（canonical/deferred/legacy 同一命名空间）、重复 canonical `historyPosition`、重复 legacy 投影位置 → fail-closed | 已有内部测试（本计划未运行，不引用结果） |
| deferred | 五类 deferred canonical 行保留完整 `HistoryRow`；每行一条 `history-schema/deferred-row-kind`；不进入 `rows`、不被丢弃 | 已有内部测试（本计划未运行，不引用结果） |
| legacy 投影 | 缺 owner/重复 owner/重复或非法 `orderKey`/unsupported kind → `legacy-unresolved`；legacy rowId 只由 owner 派生；特征行恰一个合成 legacy `main` | 已有内部测试（本计划未运行，不引用结果） |
| base | 缺少 base/版本不符 → fatal；`rowsHash` 只做格式校验，不重算；读 base 与 WP-06 同形 | 已有内部测试（本计划未运行，不引用结果） |
| builder/validator | builder 成功必过 parser；source/order/display/diagnostics 由输入诚实推导；纯函数、无 I/O/时钟/随机 | 已有内部测试（本计划未运行，不引用结果） |
| 导出/冻结（W1） | `modeling/index.ts` 只增显式导出；不 `export *`；freeze/bundle 生成物与 CCB 记录一致；无运行时副作用 | 计划 |
| 边界 | 模块不引用 backend/web、不读文档、不分配 ID、不写 journal/undo/cache | 计划复核 |

### 6.2 backend

| 测试类 | 关键断言 | 状态 |
|---|---|---|
| 注册 | 1.91 接口中 `getHistoryTree` 存在；1.90 方法面不变 | 计划（W2） |
| default-off | 返回稳定不可用码（`history/read-disabled` 或 CCB 记录码）；**不是**空树、不是空 rows、不是假 canonical | 计划（W2/W3） |
| 零写 | `journalSeq` 不变；无 OpLog/params/BIS/cache/undo/ID 分配；不写 ACL/租约；不触发 rebuild/几何求值 | 计划（W2/W3） |
| 授权（authz） | 未认证/未授权按既有读规则拒绝；读 RPC 不获取写租约；不改变权限 | 计划（W2/W3，StandaloneDb/隔离真栈） |
| 旧方法兼容 | `getFeatureTree` 返回形状/字段/顺序语义逐字兼容；旧 web 可继续读 | 计划（W2/W3） |
| 数据诚实（条件） | 只有 canonical base 可计算时才启用；legacy-only → 不可用（按 IT-3）；无 owner/重复 orderKey → fail-closed（按 IT-1/2）；deferred 诊断；source 分类 | 计划（W3，依赖裁决） |
| 握手 | 1.91 backend + 1.90 web 兼容；1.91 backend + 1.91 web 三态正确；不向旧 web 下发新 DTO | 计划（W3） |
| 负例 | 旧数据不批量改写；legacy 行不进入 canonical rows；失败不返回部分 `HistoryTreeReadResultV1`（fatal 用错误/不可用信封） | 计划（W3） |

### 6.3 web

| 测试类 | 关键断言 | 状态 |
|---|---|---|
| jsdom：flag off | 不发起 `getHistoryTree` RPC；产品树仍由 `getFeatureTree` 驱动；无新 store 状态 | 计划（W4） |
| jsdom：按需 | 只有显式触发才调用；不挂 `useFeatureSystem.refresh`；不随 `onCommitted`/`onAfterUndoRedo` 自动刷新 | 计划（W4） |
| jsdom：disabled/不可用 | 显示稳定 code/path；不显示空树、不伪造 typed 行；回退 `getFeatureTree` 只读呈现 | 计划（W4） |
| jsdom：严格解析 | 非法 DTO → 稳定诊断；不猜、不部分渲染 canonical 行 | 计划（W4） |
| e2e：专用 spec | 仅隔离真栈 + 显式 flag；断言产品树仍走 `getFeatureTree`；无第二棵树；无写/无 rebuild；disabled 路径正确 | 计划（W4） |
| 旧客户端 | 1.90 web + 1.91 backend：`getFeatureTree` 逐字兼容；无新字段/新 DTO 到达旧 web | 计划（W3/W4） |

### 6.4 握手矩阵

| backend \ web | 1.90 web | 1.91 web |
|---|---|---|
| **1.90 backend** | 现状：旧方法/旧字段逐字兼容；无 `getHistoryTree` | **握手不兼容**：1.91 web 不能连 1.90 backend；必须显式提示升级/回退，不得假装 typed rows |
| **1.91 backend** | **握手兼容**：旧方法逐字兼容；旧 web 不调用新方法；不得下发新 DTO/新字段 | 三态：**启用**返回读结果；**default-off** 稳定不可用码；**不可用** 方法未注册/失败，显式提示并只读回退 `getFeatureTree` |

### 6.5 通用负例（各层共享）

- 不允许把 `history/read-disabled` 当空树成功处理；
- 不允许把 legacy `rowId` 当 canonical `rowId` 查询/比较/转换；
- 不允许把 `orderKey`/数组下标/`FeatureTreeEntry.id` 当身份；
- 不允许把 `journalSeq` 当 ordered-history `revision`；
- 不允许 legacy-only 文档得到“看起来可写”的 `base`；
- 不允许 mixed 文档在 legacy 投影失败时静默只返回 canonical 行。

---

## 7. 风险

| 风险 | 说明 | 缓解 |
|---|---|---|
| **导出面/CCB** | 过早导出 internal 模块会让提案变成事实冻结；`export *` 会把内部 parser/常量一起暴露 | W1 前必须有 CCB 记录；只导出明确列出的 type/纯函数；禁止 `export *`；不长期保留第二套 mirror |
| **1.91 握手** | 1.91 web 不能连 1.90 backend；发布顺序错误会造成客户端不可用 | shared → backend → web 同批推进；旧 web 留在 1.90 方法面；显式升级提示；不把“方法不存在”当可回退 |
| **私有仓构建/发布** | backend 源码在私有仓，公共仓不能构建/验证；产物与源码可能不一致 | 以产物 + 隔离真栈取证；版本/digest/provenance 记录在私有仓发布流程；公共仓不写私有细节；发布前做 artifact-mode 冒烟 |
| **读放大** | 新读面若挂进 refresh，每个用户动作都会多一次全树/端口/base 读 | 独立 hook、按需调用、不挂 refresh；有界读取、无 N+1；启用前测量；不引入隐式 rebuild |
| **旧客户端** | 1.90 web 继续读 `getFeatureTree`；R2 应用层精确门未实现，新字段可能误下发 | 1.91 backend 保持旧方法逐字兼容；新 DTO 只经新方法；不做“同方法加字段”；握手矩阵测试 |
| **第二棵树** | web 同时渲染 legacy 树与 history 树，造成选择/undo/状态分叉 | W4 不接 `FeatureTree`、不写 store；只做诊断/只读；产品树仍单源；任何产品化 UI 另立 AIRR/CCB |
| **伪造身份/顺序/base** | 为让测试通过而合成 owner、归一化 orderKey、`revision:0`/空 rowsHash | §4 裁决 + fail-closed + 负例测试；shared parser 已拒绝非持久 owner/非唯一顺序；backend 只按裁决实现 |
| **能力码未定** | `history/read-disabled` 等仍是提案词 | CCB 在 W1 冻结词表；未批前只用于内部/测试，不写入 wire 契约 |
| **canonical 持久化缺失** | 没有 canonical `HistoryRow` 读取，W3 可能无 typed rows 可证 | 明确 W3 的强制范围只有 disabled/零写/授权/注册；typed rows 另立波次；不造假 |

---

## 8. 不宣称

- 本文件**不是** AIRR/ADR/CCB/ARB 批准，**不是**接口冻结，**不是**实现
  授权，**不是**证据，**不是** Gate/Stage/release 变化。
- 不宣称 `getHistoryTree` 已存在/已批准/已实现；不宣称 backend 已注册
  handler、web 已有 hook。
- 不宣称 `history-tree-read.ts` 已导出、已进 freeze/bundle、已接 RPC；
  它是 **internal/test-only**，其测试不是产品证据、不是 W0 accepted、
  不是能力 full。
- 不宣称 canonical `HistoryRow` 持久化、草图/plane/variable 持久 owner、
  ordered-history revision 或 canonical base 已建立。
- 不宣称任何 legacy 文档可被 `getHistoryTree` 读取；按推荐裁决，多数
  legacy-only 文档在 1.91 仍不可用。
- 不宣称任何测试计数、真栈结果、性能数据或发布产物；本文件未运行测试、
  构建、真栈或发布命令。
- 不宣称 S2-01/03/04、S7、C+ AIRR、ADR-MAP-08/09/16 或任何 Draft/Pending
  文档已批准；不宣称 DQ-01/03/16/18/26/33 已决。
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/
  脱敏事实。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
  产品默认写路径。**

---

## 9. 建议下一步（仅计划）

1. **先把 §4 三项裁决提交 CCB/ARB**：以本文件的 IT-1/IT-2/IT-3 为最短
   路径；裁决记录必须独立成文，明确 owner、影响与回滚。
2. **在裁决方向明确后推进 W1**：CCB 记录导出集、方法名/签名、错误码、
   1.91 版本列车与握手矩阵；shared 只做显式导出与接口声明，不改
   backend/web。
3. **W2 可在裁决前有限推进**：default-off 能力壳只依赖“方法存在 +
   disabled 语义”，不依赖 IT-1/2/3 的具体选择；但 W2 不得伪造 legacyRows
   或 base。
4. **W3 必须等裁决与测试产物**：先证明 disabled/零写/授权/注册/旧客户端
   兼容；typed rows 只在有 canonical base/可计算状态时另立证据。
5. **W4 最后且默认 off**：独立 hook、按需调用、不接产品树；没有 W3 的
   可启用证据就不做产品呈现，只保留 disabled 路径或暂缓。
6. **任何一步都不得**把 `getFeatureTree` 替换、把新读面接入
   `useFeatureSystem.refresh`、导出未批准的 shared 表面、或写入任何
   Gate/Stage/release/能力账本声明。

---

*AF-2 历史树读面 backend/web 接线计划（Proposed，2026-12-11）；不构成
AIRR/ADR/CCB 正式批准、接口冻结、实现授权或证据；未修改任何其他文件/
代码/测试/配置/冻结记录；未 commit/push/publish；Gate 不变。*

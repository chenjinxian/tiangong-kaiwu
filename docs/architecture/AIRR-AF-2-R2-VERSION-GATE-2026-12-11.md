# AIRR — AF-2 R2 精确版本门（Exact Version Gate：禁止向旧 web 下发其声明版本不认识的新 DTO/字段）

> **状态：Proposed / Owner-directed implementation（2026-12-11；default off /
> observable；**未签、未启用**）。本文件不是 AIRR/ADR 正式批准、不是接口冻结、
> 不是 CCB/ARB 签字、不是证据、不是实现完成、不是产品启用、不是
> Gate/Stage/release 变化。**
>
> Owner 2026-12-11 “全部批准，继续完成全部任务”指令已由
> [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)
> 解释并记录为：批准**已完成架构冻结后的剩余 typed-rows/一致性完成项**，
> 以 **default-off / test-only** 继续；其中第 3 项即本切片——
> **R2 精确版本门**（“设计/实现防止 1.91+ 新 DTO/字段到达旧客户端的精确
> 保护；default off/可观测，不改旧方法语义”）。本文件是该切片的 AIRR 与
> CCB 受理输入；**R2 未实现、未启用、未验证**，正式签署按流程另行记录
> （单人项目例外见 `EXCEPTIONS.md` X-35/X-36；本文件不代签）。
>
> 本文件**不改变 v1 默认、不改变 `getFeatureTree`/`HISTORY_TREE_READ_MODE=off`
> 默认、不产品启用、不发布、不迁移/不回填、不改 1.91 DTO、不新增 RPC 方法**。
> CCB 条目 `CCB-20261211-004` 以 **Proposed / Owner-directed implementation**
> 受理，未签字前不是正式冻结。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
> 产品默认写路径。**
>
> 日期：2026-12-11
>
> 依据：
> - [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)（Owner 指令第 3 项；default-off/可观测）
> - [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)（D-1 success-only/typed RPC error；D-5 旧客户端握手显式失败、不新增 capability probe）
> - [`AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md)（§4.1/§4.2/§5.2：R2 未实现、W3/W4 未证明方向）
> - [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)（§3 第 8 条：握手语义与 R2 应用层门未实现）
> - [`ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`](./ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md)（§3 第 2 条：R2 门设计意图；§4：不得静默 strip/静默升级）
> - 只读源码锚点（不是证据/冻结清单，2026-12-11 工作树静态核对）：
>   `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
>   `luban-cad/apps/web/src/modules/part-studio/hooks/useHistoryTreeRead.ts`、
>   `itwinjs-core/core/common/src/rpc/core/RpcInvocation.ts`、
>   `itwinjs-core/core/common/src/rpc/core/RpcRegistry.ts`

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-2 R2 精确版本门的 AIRR（Proposed）**：定义“服务端如何在既有握手
  语义之上，阻止其声明版本落后于服务端的客户端收到更新版本才引入的
  DTO/字段”的问题、选项、推荐方案（A）、行为规范、契约面边界、测试计划、
  回滚与开放问题。
- **CCB 受理的设计依据**：`CCB-20261211-004`（Proposed /
  Owner-directed implementation）引用本文件作为 contract surface、
  compatibility、evidence plan、rollback 的登记输入；**受理不等于批准**。
- **诚实边界记录**：记录“握手兼容 ≠ 精确字段门”“现有 web hook 只保护
  新 web 对旧 backend 的方向”“新方法不被旧客户端调用、主要风险在旧方法
  响应中的 additive 新字段/DTO variant”“不得以客户端严格解析替代服务端
  门”“不得以静默 strip 冒充降级（CC-1）”等红线。
- **后续实现与证据的前置说明**：任何实现必须 default off/可观测、不改旧
  方法语义、不新增 RPC 方法、不改 1.91 DTO；实现与证据按后续流程另行
  登记。

### 1.2 本文件不是什么

- **不是批准/冻结**：不批准本文件的任何选项/行为/错误码，不冻结 RPC/
  shared 导出面/schema 常量/`interfaceVersion`，不更新 freeze/bundle/
  `INTERFACE-FREEZE-MATRIX.md`。
- **不是实现**：本文件不含任何 backend/web/shared 代码、flag、投影表、
  parser、validator 或测试；未运行任何测试/构建/真栈/发布命令。
- **不是证据**：不包含测试计数、真栈结果、帧记录、覆盖率或发布产物；
  引用的 W2/W3/W4 结论仅为既有记录的类别级边界，不构成本切片的证据。
- **不是迁移/回填**：不授权任何旧文档回填、schema 迁移或数据改写。
- **不是产品启用**：不改变 v1 默认、不改变 `getHistoryTree`/
  `HISTORY_TREE_READ_MODE=off` 默认、不接产品树/FeatureTree/store、
  无用户可见入口、不发布。
- **不是 CCB/ARB 签字**：`CCB-20261211-004` 为 Proposed；不虚构签字，
  不把 Owner 指令写成 CCB/ARB 签署记录。

### 1.3 固定快照（2026-12-11）

| 项 | 状态 |
|---|---|
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release** |
| W0 | reviewed=5、accepted=0 |
| 能力账本 | full=0 |
| 产品默认 | v1 仍是产品默认写路径；v2/typed rows 能力默认 off |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.91.0"`（工作树；CCB/ARB 2026-12-11 已签、未发布、未启用） |
| 握手语义 | iTwin `isVersionCompatible(backend, frontend)`：同 major、backend minor ≥ frontend minor；1.91 backend 可服务 1.90 web |
| R2 | **未实现、未验证、未宣称**；本条只是 Proposed AIRR + CCB 受理 |
| 发布 | 无 release；1.91 未发布、未配对；bundle 为 dirty tree 生成物 |

### 1.4 状态词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **Proposed / Owner-directed implementation** | 设计提案 + Owner 指令允许 default-off/可观测的设计与实现准备 | AIRR 正式批准、CCB/ARB 签收、接口冻结 |
| **R2（精确版本门）** | 服务端在既有握手之上，按客户端声明版本对读响应做字段/DTO 面的精确投影，使旧客户端不会收到其版本不认识的新增内容 | 握手兼容本身、配对发布、客户端严格解析 |
| **default off / observable** | 门由 flag 关闭；`shadow` 只观测不改响应；`enforce` 才实际投影 | 产品启用、默认行为改变 |
| **旧客户端** | 声明的 `LubanFeatureRpcInterface.interfaceVersion` minor 低于服务端的客户端（如 1.90 web 对 1.91 backend） | 旧 backend、旧文档 |
| **fail-closed** | 无法确定客户端版本或无法无损投影时显式 typed 失败，不猜、不降级、不返回新面 | 空结果成功、静默回退 |
| **投影（projection）** | 对有版本差的读响应省略其版本之后的 additive 字段/DTO variant；旧字段逐字保留 | 静默 strip（CC-1 禁止）、有损转换 |

---

## 2. 背景与问题

### 2.1 握手语义（只读事实）

iTwin RPC 的版本兼容由 `RpcInterface.isVersionCompatible(backend, frontend)`
判定（同 major 且 backend minor ≥ frontend minor），当前由
`LubanFeatureRpcInterface`（工作树 **1.91.0**）沿用：

| backend | web/客户端声明 | 握手结果 | 含义 |
|---|---|---|---|
| 1.91 | 1.91 | 通过 | 正常；`getHistoryTree` 面可用（default off 时按 D-1/D-2 返回 typed error） |
| 1.91 | 1.90 | **通过** | 旧客户端可被服务；旧方法逐字兼容；旧 web 不调用新方法 |
| 1.90 | 1.91 | 不通过 | 新 web 退化为显式 `handshake-incompatible`（web 侧分类） |
| 1.90 | 1.90 | 通过 | 现状，不受影响 |

只读源码锚点（2026-12-11 静态核对）：

- `itwinjs-core/core/common/src/rpc/core/RpcInvocation.ts`（约 117-120 行）：
  后端以 `this.request.operation.interfaceVersion` 作为 **frontend 声明版本**、
  以注册的 `this.operation.interfaceVersion` 作为 **backend 版本**做
  `isVersionCompatible` 校验；不兼容时抛
  `Backend version X does not match frontend version Y ...`。
- 同文件 `RpcInvocation.current(rpcImpl)`（约 99-105 行）可在 RPC impl
  成员函数内取得当前调用；`request.operation.interfaceVersion` 即客户端在
  该次请求中声明的版本。**注意**：`RpcInvocation` 类在 core-common 标记
  `@internal`，其可用性/稳定性须在私有 backend 实现层核实（见 §13 开放
  问题 1）。
- `itwinjs-core/core/common/src/rpc/core/RpcRegistry.ts`（约 77 行）：
  `endpoint.compatible = isVersionCompatible(endpoint.interfaceVersion, definition.interfaceVersion)`；
  1.90 web 看到的 1.91 endpoint 仍为兼容。
- `LubanFeatureRpcInterface.ts` 文件头（约 254-257 行）与
  `INTERFACE-FREEZE-MATRIX.md` §3 第 8 条明确：**握手不能拦截“新 backend
  向旧 web 下发 v2 载荷”**，必须在 backend 接线时增加应用层显式版本
  能力门/等值 pin（即 R2）；1.90/1.91 条目均写明“R2 应用层门仍未实现”。

### 2.2 缺口：握手/兼容性声明不含精确门

- “1.91 backend 可服务 1.90 web”是**方法级/版本级**兼容结论：旧方法仍
  存在、旧字段语义不变、新方法不被旧客户端调用；它**不保证**旧方法
  响应中不会出现旧客户端声明版本之后才引入的 additive 字段或新 DTO
  variant。
- 具体风险形态（**风险，不是已证实事故**）：
  - 既有 DTO 上的 additive optional 字段（如 1.88 起
    `FeatureTreeEntry`/`FeatureOp`/`BodyRef`/`SketchDto` 等的 v2 可选键，
    以及 1.90 起 params 的新键如 `regionRefs`）可能由 1.91 backend 在
    旧方法响应中填充并被 1.90 web 收到；宽松客户端会忽略，严格解析/
    unknown-key 拒收/判别联合切换的客户端可能误读或失败。
  - 未来新 DTO/variant（如 1.92 起的读结果新 schema variant）不得经旧
    方法或旧面下发给不认识它的客户端；若必须下发则只能 fail-closed，
    不能做有损“降级”。
  - 1.91 新方法 `getHistoryTree` 不会被 1.90 web 调用（新方法不进入旧
    客户端调用面），因此本门的主要可观察面是**旧方法响应中的新字段/
    新 variant**，而非新方法本身。
- 现状的保护只有三者：配对发布、客户端宽容、客户端严格校验。它们都
  **不是服务端精确门**：
  - 配对发布不能阻止“新 backend + 旧 web”窗口（握手恰好允许该方向）；
  - 客户端宽容不可依赖（旧客户端不可追溯修改，且可能严格）；
  - 客户端严格解析只在新客户端上存在，无法保护旧客户端。
- web hook `useHistoryTreeRead.ts` 的失败分类（
  `web-history-tree/handshake-incompatible`、
  `web-history-tree/method-unavailable`、`history/read-disabled`、
  `history/read-unavailable`）保护的是**新 web 对旧 backend** 的方向，
  与 R2 要解决的**旧 web 收新数据**方向相反；不能把该分类当作 R2。

### 2.3 目标

在不改变旧方法语义、不新增 RPC 方法、不改 1.91 DTO 的前提下，为服务端
读响应增加**可开关、可观测的精确版本投影**：

1. 对声明版本 V 早于服务端版本的客户端，旧方法响应只包含 **V 面**：
   V 之后引入的 additive 字段不出现（键不存在，而非 null/默认值），
   V 之后引入的 DTO variant 不被选择；
2. V 面内既有字段的形状与语义**逐字不变**；不得伪造旧值、不得有损降级、
   不得静默 strip 有语义的新字段；
3. 客户端版本声明未知/缺失/非法时 **fail-closed**（typed 失败），不猜
   版本、不默认最新或最旧；
4. 默认 **off**（零行为变化），`shadow` 仅观测，`enforce` 才投影；
5. 写入路径与入站载荷处理完全不变（CC-1：不得 strip 后静默写 v1）。

### 2.4 验收标准（计划；本文件未执行）

| # | 场景 | 期望 |
|---|---|---|
| 1 | 1.90 web/声明 1.90.0 客户端 + 1.91 backend（enforce） | 旧方法响应键集/形状符合 1.90 面；无 1.90 之后字段/DTO variant；旧流程（如 `getFeatureTree`）成功；新方法不被调用/不被要求 |
| 2 | 1.91 web + 1.91 backend | 正常；新字段在新客户端可见；响应与无门时一致 |
| 3 | 未知/缺失/非法客户端版本（enforce） | typed fail-closed；稳定码（CCB 冻结后）；零写入 |
| 4 | 默认 off | 响应字节/键集零变化；无新 RPC/无新元数据要求 |
| 5 | `shadow` | 只产生日志/指标；响应与 off 完全一致 |
| 6 | 写入路径 | 入站 v2 字段不被静默 strip；FeatureOp 语义不变；CC-1 保持 |
| 7 | 1.90 backend + 1.91 web | 现有显式握手失败不变（web 分类 `handshake-incompatible`） |
| 8 | 回滚 | 关闭 flag 即回到现状；无迁移/无数据回退 |

以上是验收设计，不是已通过项；本文件不宣称任何一条已满足。

---

## 3. 范围与非目标

### 3.1 范围（本条设计；实现 default off）

- **私有 backend 应用层读响应投影**：在既有 RPC 响应边界，按客户端声明
  版本对旧方法（如 `getFeatureTree`/`getSketch`/`listSketches`/
  `getBodies`/`listPartStudios` 等已有方法）的返回 DTO 做版本投影。
- **版本映射表**：为“字段/variant 从哪个接口版本开始存在”建立可审查、
  可穷举校验的映射（先私有；若必须进入 shared 导出面，另立 CCB）。
- **客户端声明版本读取**：复用 iTwin 已建立的每次调用
  `request.operation.interfaceVersion`（可行性待核实，见 §13）。
- **可观测性**：`shadow` 模式的结构化日志/指标；`enforce` 的稳定失败码。
- **测试计划**：public 单测/契约 + 私有定向 + 隔离真栈（后续执行）。

### 3.2 非目标（本切片明确不做）

- **不新增 capability probe / 协商方法**（选项 B）：属新契约面，需另立
  CCB 与 freeze（与 D-5 “本波不新增 capability probe”一致）。
- **不新增 RPC 方法、不改方法签名、不 bump `interfaceVersion`**（本门
  本身不需要；若实现需要 shared 常量/类型/错误码导出，另立 CCB 并决定
  是否随未来列车）。
- **不改 1.91 DTO/新方法语义**：不新增 failure envelope（D-1），不改变
  `getHistoryTree`/`HistoryTreeReadResultV1`。
- **不改 `getFeatureTree` 返回形状/字段/语义**；产品树仍由它驱动。
- **不改写入路径**：不做入站 strip、不做静默 v1 降级（CC-1），不改变
  FeatureOp 校验与错误词表。
- **不以客户端严格解析替代服务端门**（选项 C 不满足目标）。
- **不迁移/不回填、不改 schema/params/REST/IPC、无产品启用、无 UI、
  无发布。**
- **不宣称 R2 已实现或旧客户端已受保护。**

---

## 4. 只读审计事实与源码锚点

### 4.1 版本面（工作树，2026-12-11）

| 版本面 | 当前 | 本门影响 |
|---|---|---|
| `LubanFeatureRpcInterface.interfaceVersion` | **1.91.0**（工作树） | 不 bump；门按已有版本元数据工作 |
| `LubanRpcInterface` | 1.1.0 | 不变 |
| `LUBAN_IPC_INTERFACE_VERSION` | 1.1.0 | 不变 |
| `@luban-cad/shared` package semver | 1.0.0 | 不变（与 interfaceVersion 不对齐，D-4 已登记） |
| `paramVersion`/iModel schema/manifest | — | 不变；无迁移 |

### 4.2 握手与版本暴露（静态核对）

- 后端在每次 RPC 调用中都能看到客户端声明的
  `request.operation.interfaceVersion`（`RpcInvocation.ts`），且该值正是
  `isVersionCompatible` 校验的 frontend 版本。**这是方案 A 复用“已建立
  握手版本”的事实基础**。
- 但 `RpcInvocation` 是 core-common 的 `@internal` 类；
  `RpcInvocation.current(rpcImpl)` 是否能在私有 backend 的
  `LubanFeatureRpcImpl` 成员函数中稳定使用、是否需要 connection/HTTP 层
  旁路，必须在实现前核实。**不得为了读版本而给 Feature RPC 方法加参数**
  （那会改变方法签名与契约面）。
- 版本声明是客户端自报值；代理/伪造/混布场景下的可信度与部署级等值 pin
  是开放问题（§13）。

### 4.3 web 侧现有失败分类（`useHistoryTreeRead.ts`）

- 已在 hook 内定义并分类：`web-history-tree/handshake-incompatible`
  （1.90 backend + 1.91 web）、`web-history-tree/method-unavailable`、
  `history/read-disabled`、`history/read-unavailable`；握手/缺方法时
  `upgradeRequired=true`。
- 这些分类只覆盖**新 web 读 1.91 新方法**的方向；它们不阻止 1.90 web
  在旧方法上收到 1.91 新增字段。R2 必须由服务端实现，web 侧分类不是门。

### 4.4 私有 W2/W3/W4 证据边界（类别级；不写私有路径）

- W3 报告（类别级报告值）：声明 1.90.0 的 RPC 客户端可从 1.91 backend
  成功读取；`getFeatureTree` 数组形状/结果不变；未证明完整 1.90 web
  应用，未证明 1.91 web + 1.90 backend 真栈握手失败。
- W2/W3/W4 均**不覆盖**“旧客户端不得收到新字段/DTO variant”的字段级
  精确门；W3 的旧方法兼容结论不等于字段面投影已实现。
- 因此 R2 仍在 `AF-2-IMPLEMENTATION-EVIDENCE` §4/§5 与
  `INTERFACE-FREEZE-MATRIX` §3 中登记为**未实现、未验证、未宣称**。

---

## 5. 选项与推荐

### 5.1 选项

**A. 服务端按握手/客户端声明版本投影（推荐）**

- 复用每次调用已有的 `request.operation.interfaceVersion`；服务端按
  “客户端声明版本 V vs 服务端版本 N”决定读响应是否投影。
- 对旧客户端：省略 V 之后引入的 additive 字段/不选择 V 之后的新 DTO
  variant，只返回 V 面；旧字段语义逐字不变。
- 未知/缺失/非法版本：fail-closed（typed 错误）。
- 不改旧方法语义、不新增 RPC 方法；default off / shadow / enforce 三态；
  `shadow` 可观测。
- 契约面：不新增方法；投影映射若只放私有 backend 则不触 shared；若需要
  shared 常量/类型/validator，则另立 CCB（本 AIRR 不预设）。

**B. 显式能力协商（capability probe；后续选项）**

- 新方法或新字段让客户端显式声明可消费的 v2/new capability（如
  `paramsVersion`/capability 集）；服务端仅在显式声明后下发新面；
  未声明 → 旧面。
- 优点：显式、可扩展、对未知版本天然保守。
- 代价：新契约面（方法或字段）、web 改动、CCB/freeze/版本列车；与 D-5
  “本波不新增 capability probe”冲突，需另立提案。旧客户端不声明时仍需
  默认旧面，语义上与 A 的投影表可复用。**不作为本条推荐，保留为 A 的
  后续演进。**

**C. 客户端严格解析（现状）**

- 旧客户端对新字段/DTO 做严格校验或未知键拒收，从而“自我保护”。
- 不满足本门：旧客户端不可追溯修改；宽松客户端会静默误读；服务端仍
  下发了新面；无法给出“不得下发”的服务端保证。**拒绝作为唯一方案。**

### 5.2 对比

| 维度 | A 服务端按声明版本投影 | B 显式能力协商 | C 客户端严格解析（现状） |
|---|---|---|---|
| 保护旧客户端（服务端保证） | **有**（省略/投影） | 有（需显式声明） | 无 |
| 新契约面 | 无新方法；映射表可私有 | 新 probe 方法/字段 + CCB/freeze | 无 |
| 未知版本 | **fail-closed** | 未声明→旧面（默认有风险） | 依赖客户端 |
| 需改造旧客户端 | 不需要 | 不需要 | 需要（不可行） |
| 与既有握手关系 | 直接复用声明版本 | 叠加新协商 | 无关 |
| default off / 可观测 | 可（off/shadow/enforce） | 可 | 不适用 |
| 与 D-5（不新增 probe） | 兼容 | 冲突，需另立提案 | 兼容但无效 |
| 结论 | **推荐** | 后续演进 | 不满足 |

### 5.3 推荐 A 的理由

1. **最小改动面**：不新增 RPC 方法、不改方法签名、不改 1.91 DTO；只
   在服务端读响应边界增加版本投影，旧客户端无需改动。
2. **复用已建立语义**：直接使用 iTwin 已在校验的 frontend 声明版本，
   不引入第二套版本协商协议。
3. **旧方法语义不变**：V 面字段逐字保留；只省略 V 之后新增的键/variant，
   不伪造、不做有损转换，符合 DB-02/历史读面与“禁止静默 strip”的既有
   纪律。
4. **符合 fail-closed 传统**：未知版本明确失败，不猜。
5. **可回滚**：default off；off 时字节级零变化；移除门即回现状，无数据
   迁移。
6. **演进友好**：A 的版本映射表可直接服务于未来 B（显式协商）的默认
   旧面行为。

### 5.4 边界：与 CC-1、配对发布、握手的关系

- **不是 CC-1 的 strip**：CC-1 禁止的是**入站** v2 字段被静默 strip 后
  按 v1 写入（数据丢失/静默升级）。R2 是**出站读响应**对**声明更旧版本
  的客户端**的显式、可观测投影；`off` 时不存在任何 strip；`enforce` 的
  投影必须可观测且不得改变旧字段语义。
- **不能替代配对发布**：shared → backend → web 仍须同批；配对发布也
  不能替代本门（freeze matrix 已登记该点）。
- **不能依赖握手**：握手恰好允许“1.91 backend + 1.90 web”，所以本门
  必须独立实现。

---

## 6. 推荐方案 A 的行为规范（设计级；未实现）

### 6.1 Gate 输入与模式

- **输入**：服务端版本 N（当前工作树 1.91.0）；客户端在本次调用声明的
  版本 V（`request.operation.interfaceVersion`，可行性待核实）；方法名/
  返回 DTO 的版本映射。
- **模式**（flag 名称待 CCB 定；示意 `R2_VERSION_GATE=off|shadow|enforce`）：
  - `off`（默认）：零行为变化。不投影、不新增 RPC/元数据要求、不改变
    错误面；与现状字节级一致（测试须断言）。
  - `shadow`：计算投影计划并记录结构化日志/指标，但**不改变响应**；
    用于上线前观测“哪些旧客户端会收到哪些新字段”。
  - `enforce`：对声明 V < N 的客户端实际应用投影；未知/缺失/非法 V
    fail-closed。
- 不改变连接建立、端点注册或 `isVersionCompatible` 本身。

### 6.2 投影规则

1. **字段级省略**：对 V 面内方法，V 之后引入的 additive optional 键
   一律**不输出该键**（不是 `null`、不是默认值、不是空对象）。
2. **旧字段逐字保留**：V 面内字段的名称、类型、语义、必填性不变；
   不重排、不重命名、不“顺手修复”。
3. **variant 级拒绝**：V 之后引入的 DTO variant/判别值不得选择给 V
   客户端；若某结果只能用 post-V variant 无损表达，返回 typed 错误
   （fail-closed），**不做有损降级或伪造旧值**。
4. **不新增/不推断**：不得为了让 V 客户端“看起来能用”而合成旧版本
   不存在的数据（如伪造 revision/base/rows）——与 AF-2 既有红线一致。
5. **写路径不投影**：入站请求/写载荷处理保持现有严格校验与错误词表；
   不得 strip 后静默写 v1（CC-1）。

### 6.3 未知/缺失/非法版本

- `enforce` 下：
  - 缺失版本、无法解析、major 不同（理论上握手已拒）、或 V 不在已知
    映射内 → **typed fail-closed**，稳定码待 CCB 冻结；不返回新面、不
    返回旧面“猜测”。
- `off`/`shadow` 下不改变现状行为（status quo）；`shadow` 记录“无法
  判定版本”的观测事件。
- 不把“缺失”当作最新版本，也不当作最旧版本。

### 6.4 新方法/新 DTO

- 旧客户端不会调用新方法（如 `getHistoryTree`）；服务端**不得要求旧
  方法流程依赖新方法**，方法注册面不变。
- 新方法返回的新 DTO 不因本门改变；本门只约束“旧方法 + 旧客户端”的
  响应面。若未来出现旧方法返回新 DTO variant 的情况，按 §6.2 第 3 条
  fail-closed。

### 6.5 可观测性

- `shadow`/`enforce` 记录结构化事件（脱敏，不含业务数据/私有证据）：
  `method`、`serverVersion`、`clientVersion`、`mode`、`action`
  （`pass`/`omit`/`error`）、`projectionId/version`、时间戳；限速。
- `off` 下零新增日志（保持现状）。
- 失败码/日志码均须经 CCB 冻结后才可成为 wire 契约；本文件只给候选
  形态（见 §7.3）。

### 6.6 位置与性能约束

- 位置：私有 backend 的 RPC 响应边界（应用层），不进入 shared 运行时
  引擎、不进入 web、不改变 iModel/BIS。
- 性能：同版本客户端走无投影快路径；旧客户端投影为 O(响应大小)，
  不得增加额外 RPC 往返或 DB 读取；投影器可按版本缓存；大响应
  （如 `getFeatureTree`）须有预算与测量（§13 开放问题 4）。

---

## 7. 契约面与版本

### 7.1 不新增 RPC 方法

- 本门是**行为门**，不新增方法、不改签名、不改 `interfaceVersion`。
- `LubanFeatureRpcInterface.interfaceVersion` 保持实现时点的版本（当前
  工作树 1.91.0）；本 AIRR 不 bump。

### 7.2 shared 面

- 初版设计**不要求** shared 版本/字段变化：版本映射与投影可在私有
  backend 内实现，使用既有 `interfaceVersion` 元数据。
- 若实现需要 shared 导出常量/类型/错误码/validator（例如共享版本映射
  或错误类型），则属**新增公共契约面**，必须另立 CCB（并决定是否随
  1.92 或后续列车），不得由本 AIRR 预设或暗改。
- 不 `export *`、不新增第二套 DTO、不把私有实现细节带入公共仓。

### 7.3 错误/日志码（候选；CCB 冻结前无效）

候选稳定码（**未冻结、不得在 wire 上使用**；CCB 决定最终字面量/层级/
fatal 边界）：

- `rpc-version-gate/unsupported-client-version`（无法判定或不被支持的
  声明版本，fail-closed）
- `rpc-version-gate/projection-unavailable`（结果无法无损投影到 V 面）

约束：
- 不把失败包装成空成功（D-1 的 success-only 边界不被本门改写）；
- 不新增 1.91 failure envelope；
- web 侧分类（未来）须经 CCB 与 web 记录；
- 码表、fatal/可重试边界、是否允许 reason 均按 CCB 流程。

### 7.4 1.91 DTO 不改

- 不改变 `HistoryTreeReadResultV1`/`getHistoryTree`/`getFeatureTree` 的
  形状与语义；不在 1.91 内暗改 DTO。
- 不改变 `HISTORY_TREE_READ_MODE`/`VITE_HISTORY_TREE_READ_MODE` 默认。

---

## 8. 测试与证据计划（本条未运行；无计数）

> 本文件不包含任何测试结果。以下为后续实现必须覆盖的计划与证据分级；
> 不得以 plan 冒充 evidence，不得以 E1/E2 冒充 E3/E4。

### 8.1 单测/契约（计划）

1. `off`：断言旧方法响应键集与投影前**完全一致**（含 JSON 字节/键序
   按现有测试口径）；无新 RPC/无新元数据要求。
2. `shadow`：断言响应不变，仅产生观测事件。
3. `enforce` + 声明 V=1.90 + 服务端 N=1.91：断言旧方法响应**不含**
   1.90 之后字段/variant；V 面字段逐字一致；旧流程成功。
4. 同版本客户端：断言无投影、无额外开销路径（或开销可忽略）。
5. 未知/缺失/非法版本：断言 typed fail-closed、稳定码、零写入。
6. 写路径：断言入站 v2 字段不被 strip、FeatureOp 错误词表/语义不变
   （CC-1）。
7. 映射穷举：对每个受门方法/DTO 的字段生成本版本表，新增字段未登记
   时测试/检查失败（防漂移；实现方式见 §13 开放问题 2）。

### 8.2 真栈/隔离真栈（计划）

- **1.90 声明客户端 + 1.91 backend**（enforce）：记录旧方法帧，断言
  无 post-1.90 字段；零写（pending txn/undo/redo/Hub changeset head
  不变）；旧流程可用。
  - 若完整 1.90 web 构建不可得，最低证据为**声明 1.90.0 的 RPC 客户端**；
    不得宣称完整 1.90 web 应用已验证（沿用 W3 边界）。
- **1.91 web + 1.91 backend**：正常；新面可用；响应与 off 一致。
- **未知版本**（构造声明）：typed 失败，零写。
- **1.90 backend + 1.91 web**：现有握手失败不变（web 分类
  `handshake-incompatible`）。
- 证据分级：E1 workspace/契约、E2 私有 backend 定向、E3 隔离真栈；
  E4 产品/发布不启动。私有证据保持类别级，公共仓不写私有路径/源码/
  内部证据。

### 8.3 负例

- 版本缺失/空串/非法 semver/跨 major；
- 映射缺失的字段/variant；
- 有损投影不可行（只能以 typed error 收场）；
- 声明版本与部署 pin/连接元数据不一致；
- 并发/大响应（性能预算）；
- 写载荷携带新字段（确保不被本门影响）。

### 8.4 不冒充

- jsdom/单测不得替代真栈（P1-06）；W2/W3/W4 的既有报告值不得改写为
  本门证据；未执行前不得出现任何计数或 PASS 结论。

---

## 9. 复用矩阵

| 仓/层 | 现有能力 | 复用/扩展/新建 | 说明 |
|---|---|---|---|
| itwinjs-core | `RpcInterface.isVersionCompatible`；`RpcInvocation.request.operation.interfaceVersion`；`RpcRegistry` endpoint 兼容 | **复用** | 不新建版本协商协议；`@internal` 可用性待核实 |
| shared | `LubanFeatureRpcInterface.interfaceVersion`；严格 validator | 复用 | 本门初版不改 shared；若需导出面另立 CCB |
| editor | — | 不适用 | 无编辑面变更 |
| viewer | — | 不适用 | 无渲染/工具面变更 |
| web | 现有 `useHistoryTreeRead` 握手/失败分类 | 复用（不变） | 本门保护旧 web，不要求旧 web 改动；新 web 分类保持现状 |
| 私有 backend | RPC impl、响应 DTO、既有 flag 模式 | **扩展** | 应用层读响应投影；default off；不写私有路径/证据 |
| 官方 clients/BisSchemas | — | 不适用 | 无 REST/schema 变更 |
| DanQing | — | 不适用 | 无渲染接入 |

**规则**：不新建第二套版本协商；不绕过 iTwin RPC 握手；不把投影逻辑
放进 shared 运行时。

---

## 10. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| public（本仓） | 仅文档 + CCB 条目；无代码 | 无 | 无 | 本条无 | 无 |
| shared | 初版无变更 | 无 | 无 | 后续按需 | 无 |
| private-backend | 应用层行为门（default off） | 无 | 无 | 私有定向 + 真栈 | 未配对/未发布 |
| web | 无强制变更 | 无 | 无 | 1.90 声明客户端/1.91 正常路径 | 同批 |
| itwinjs-core | 不修改 | 无 | 无 | 复用现有握手 | 不适用 |
| native/求解器 | 无 | 无 | 无 | 无 | 无 |

- **版本兼容矩阵**：见 §11。
- **配对 PR/发布顺序**：shared → backend → web 同批；本门不替代配对
  发布，配对发布也不替代本门。
- **发布**：无 release；release manifest/digest/provenance 未建立。

---

## 11. 兼容 / 版本矩阵（方案 A，enforce 目标）

| backend | 客户端声明 | 现状 | R2 enforce 目标 | 备注 |
|---|---|---|---|---|
| 1.91 | 1.91 | 正常 | 正常（不投影） | 新面可用 |
| 1.91 | 1.90 | 握手通过；新字段可能到达 | 旧面投影：无 >1.90 字段/variant；旧字段语义不变 | 本条核心场景 |
| 1.90 | 1.91 | 握手失败 | 不变；web 显式 `handshake-incompatible` | 现有方向 |
| 1.90 | 1.90 | 正常 | 正常（不投影） | 不受影响 |
| N'（>1.91） | 1.91 | 同“新 backend + 旧 web”模式 | 投影到 1.91 面 | 机制须对 1.92+ 通用；不宣称 1.92 已存在 |
| 任意 | 未知/缺失/非法 | 未定义 | fail-closed（typed） | 不猜 |

- 本门只**减少**旧客户端可见的新增内容，不改变旧字段语义；旧客户端
  不会因门变得更差。
- `off` 时矩阵回到现状（即无精确门）；`shadow` 不改变任何结果。
- 与 D-1：不引入 failure envelope；失败以 typed RPC error 表达。
- 与 D-5：不新增 capability probe；旧客户端仍以 `handshake-incompatible`
  处理“旧 backend + 新 web”方向。

---

## 12. 回滚 / 安全 / 许可

### 12.1 回滚

- **flag default off**；`off` 为字节级现状。回滚 = 关闭/移除门与映射，
  回到无投影行为。
- 无数据迁移/回填；不删除/不改写历史数据；无 schema/产物回退需求。
- 若门曾以 `enforce` 运行，关闭后旧客户端恢复现状（可能重新看到新
  字段）——这是“回到基线”，不是数据损坏。
- 不得只手改 hash；不涉及 freeze/bundle（本门不改 shared/契约版本）。

### 12.2 安全

- 读路径沿用既有 `feature.read` 授权；本门不新增权限面、不获取写租约、
  零写（无 rebuild/几何求值/ID 分配/params/BIS/journal/cache/undo/push）。
- 观测日志脱敏：不放业务数据、不放私有证据/路径、限速。
- 客户端版本是自报值：指纹伪造/代理混布的风险与部署 pin 在 §13 跟踪。

### 12.3 许可/native

- 无 ACIS/玄机几何内核/玄机约束求解器/libslvs/native 变更；无许可边界变化；无不可逆
  操作，故不需要 HITL 确认流程（default off、无用户可见入口）。

---

## 13. 开放问题

| # | 开放问题 | 当前状态/建议 | 需要的动作 |
|---|---|---|---|
| 1 | **握手版本暴露方式** | 每次调用的 `request.operation.interfaceVersion` 存在（`RpcInvocation.ts`），但 `RpcInvocation` 为 `@internal`；私有 backend 的 RPC impl 是否能稳定读取需核实；不得为读版本改方法签名 | 实现前做可行性验证；备选：connection/HTTP 层元数据或部署级等值 pin；结论写入 CCB 记录 |
| 2 | **字段级 vs DTO 级** | 建议字段级（键省略）+ variant 级（不选择新 variant）混合；映射表必须可穷举检查以防漂移；放 shared 还是私有需决定 | 设计映射表与穷举测试方案；若入 shared 导出面则另立 CCB |
| 3 | **错误码** | 候选 `rpc-version-gate/unsupported-client-version`/`rpc-version-gate/projection-unavailable`；未冻结 | CCB 冻结字面量/层级/fatal 边界；web 分类另行登记 |
| 4 | **性能** | 投影 O(响应大小)，不得增加 RPC/DB；大树响应需测量 | 实现时给预算与基准；评估投影器缓存 |
| 5 | **范围** | 初版覆盖哪些旧方法与 DTO（`getFeatureTree`/`getSketch`/`getBodies` 等）；新方法/写路径排除 | CCB/实现计划明确清单；后续新增字段必须登记 |
| 6 | **观测与隐私** | `shadow` 事件字段/采样/保留期未定 | 与日志规范一并评审；默认 off 零新增日志 |
| 7 | **版本声明可信度** | 客户端自报；代理/伪造/混布；是否叠加部署级 pin | 威胁建模；决定 fail-closed 条件；不得把自报值当身份 |
| 8 | **与 1.92+ 的演进** | 机制须对后续版本通用（如 1.92 读结果新 variant 不得下发 1.91 web）；1.92 未实现 | 每次新增字段/variant 必须更新映射并加测试；不宣称 1.92 已存在 |
| 9 | **与 D-5 的关系** | 本方案不新增 probe；若版本暴露不可行，备选是部署 pin 或选项 B（需另立契约） | 决策记录；不暗改 1.91 |
| 10 | **启用权限** | default off；谁/何时切 shadow/enforce 未定 | 按 Gate/Release/HITL 流程另行决定；本 AIRR 不授权 |

---

## 14. 授权边界与下一步

- 本 AIRR 与 `CCB-20261211-004` **不构成实现授权、批准或冻结**；Owner
  2026-12-11 指令只覆盖 default-off/可观测的设计与实现准备，且不替代
  CCB/ARB、不跳过 Gate。
- 建议下一步：
  1. CCB triage `CCB-20261211-004`（Proposed / Owner-directed）；
  2. 核实 §13 问题 1（版本暴露）与问题 2（映射粒度）；
  3. 按流程批准后，仅在私有 backend 以 default off 实现 + 单测/真栈
     证据；任何 shared/公共契约面变化另立 CCB；
  4. 未获批准前不写实现代码、不改 flag 默认、不发布。
- 正式签署按流程记录；单人项目例外若适用须单独登记（不代签、不伪造）。

---

## 15. 不宣称

- **不宣称 R2 已实现、已启用或已保护旧客户端**；本文件只是设计提案
  与 CCB 受理输入。
- 不宣称 1.90 web 已会（或将不会）因新字段崩溃/误读——风险未证实，
  本门是预防性设计。
- 不宣称握手/配对发布/客户端严格解析可以替代本门。
- 不宣称 W2/W3/W4 证据覆盖 R2；不宣称公共仓可独立复现私有 backend
  证据。
- 不宣称新增 RPC 方法、shared 版本变更、schema/params/REST/IPC 变更、
  1.91 DTO 变更或 failure envelope。
- 不宣称任何测试已运行或通过；本文件不含计数/证据。
- 不宣称 CCB/ARB 已签字；`CCB-20261211-004` 为 Proposed。
- 不宣称产品启用、发布、release manifest/digest/provenance、能力 full、
  v2 默认或 v1 默认改变。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
  v1 仍是产品默认写路径。**

---

## 16. 依据与锚点

- Owner 指令：[`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)（第 3 项）
- CCB 决策记录：[`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)（D-1/D-5）
- 实现证据边界：[`AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md)（§4.1/§4.2/§5.2）
- 冻结矩阵：[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)（§3 第 8 条）
- 设计意图：[`ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`](./ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md)（§3 第 2 条、§4）
- CCB 条目：`CONTRACT-CHANGE-BOARD.md` `CCB-20261211-004`（Proposed /
  Owner-directed；未签）
- 规则：[`../DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md)
- 只读源码锚点（静态核对，不是证据）：
  - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
    （`interfaceVersion = "1.91.0"`；文件头握手/R2 说明）
  - `luban-cad/apps/web/src/modules/part-studio/hooks/useHistoryTreeRead.ts`
    （握手/缺方法/稳定码分类）
  - `itwinjs-core/core/common/src/rpc/core/RpcInvocation.ts`
    （`request.operation.interfaceVersion`；`RpcInvocation.current`）
  - `itwinjs-core/core/common/src/rpc/core/RpcRegistry.ts`
    （endpoint 兼容判定）

---

*AF-2 R2 精确版本门 AIRR（Proposed / Owner-directed implementation，
2026-12-11）；仅文档与 CCB 受理；R2 未实现、未验证、未启用；未 commit/
push/publish；Gate 不变。*

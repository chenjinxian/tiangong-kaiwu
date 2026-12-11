# AF-2 第一/二波公共实现证据（Working-Tree Implementation Evidence）

> **状态：Proposed / 实现证据（工作树快照，2026-12-11）。**
>
> 本文件记录 AF-2 三波工作树实现：**W1 shared 契约面**、**W2 私有 backend
> default-off 外壳（类别级报告值）**、**W3 隔离真栈（PASS，40 checks；
> 仅 disabled/零写/授权/旧方法兼容，typed rows 未证明）**、**W4
> default-off hook + 隐藏诊断 + 隔离真栈 e2e（off/shadow/on PASS；
> 仅 disabled/unavailable 路径）**。所有新增能力**默认 off**；v1 仍是
> 产品默认写路径。
>
> **本文件不是产品证据，不是 W0 accepted，不是 CCB/ARB 签署记录，不是接口
> 冻结，不是实现完成宣告，不是 Gate/Stage/release 变化。** 1.91 的 CCB/ARB
> 签署见
> [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)
> （2026-12-11，X-35）；freeze/bundle 更新是机械生成物，不替代签署；dirty
> tree 的 bundle 不得当 release。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
> v1 默认。**
>
> 初版只新增自身；其后主流程完成 comments-only 头注释清理、README 索引行、
> 定向测试与 freeze/bundle checker 复跑（见 §3.1/§3.4）；未修改行为/配置/
> 冻结记录；未 commit/push/publish。

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-2 工作树实现证据**：记录 W1 shared 读契约导出与 1.91 声明、W2 私有
  backend default-off 外壳（仅类别级报告值）、W3 隔离真栈（40 checks，
  类别级）、W4 web default-off hook 的工作树实现事实。
- **计数与结果的可追溯说明**：对可静态核对的事实（文件存在、导出来源、
  `interfaceVersion`、测试声明数、freeze/bundle 元数据）明确标注“静态核对”；
  对来自实现子代理的执行结果明确标注“报告值，未由本文件复跑”。
- **下一步取证输入**：为 typed rows/B-lite（另立 AIRR）、release 配对与
  R2 精确版本门提供明确的未完成边界；W3/W4 已完成资格范围内的取证，
  1.91 CCB/ARB 已按 X-35 签署（见决策记录）。
- **关联输入（不构成本文件的批准/签收）**：
  `docs/architecture/AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md`、
  `docs/architecture/AF-2-W1-OWNER-DECISION-2026-12-11.md`、
  `docs/architecture/AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md`。

### 1.2 本文件不是什么

- **不是产品证据**：不含产品级真栈 e2e、性能、发布产物或客户环境结果。
- **不是 W0 accepted**：W0 仍 reviewed=5、accepted=0。
- **不是 CCB/ARB 签收**：本文件不批准 1.91、不冻结错误词表/导出面/方法
  签名；1.91 的 CCB/ARB 签署见 CCB-20261211-001 决策记录，本文件不替代它。
- **不是接口冻结**：1.91 contract change 已由 CCB/ARB 按 X-35 签署（见
  决策记录），但本文件不是签署记录；G2 仍未冻结；实现仍在工作树
  default-off，freeze/bundle 已机械更新，但不是 G2 冻结、不是发布。
- **不是实现完成**：W3 仅在 disabled/default-off 范围 PASS，typed canonical
  rows/`legacyRows`/base 未证明；W4 有隔离真栈 e2e（disabled/unavailable
  路径），但未接产品树/FeatureTree/store，没有产品入口。
- **不是产品启用**：所有新增能力默认 off；v1 仍是产品默认；不启用 v2。
- **不是 Gate/Stage/release 变化**：Gate 固定快照见 §1.3。

### 1.3 固定快照（2026-12-11）

| 项 | 状态 |
|---|---|
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release** |
| W0 | reviewed=5、accepted=0 |
| 能力账本 | full=0；没有新增 AF-2 full 条目 |
| 产品默认 | v1 仍是产品默认写路径；v2 能力默认 off |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.91.0"`（工作树；由 1.90.0 机械 bump）；CCB/ARB 2026-12-11 签署为 Approved（solo-project exception X-35）；未发布、未启用、未 Shipped |
| W1 | shared 最小读契约已导出、`getHistoryTree` 已声明；工作树实现证据 |
| W2 | 私有 backend default-off 外壳；定向测试报告值；本文件未独立复核私有源码/产物 |
| W3 | **PASS（私有 backend 隔离真栈 40 checks / 0 failures；报告值；仅 disabled/零写/授权/旧方法兼容，typed rows 未证明）** |
| W4 | default-off hook + 隐藏诊断；jsdom 41+91 tests；**隔离真栈 e2e PASS（off/shadow/on，disabled/unavailable 路径）**；未接产品树 |
| 发布 | 无 release；1.91 未发布；bundle 为 dirty tree 生成物 |

### 1.4 证据词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **工作树静态核对** | 本文件直接读取当前工作树文件确认的事实（符号、版本、声明数、元数据） | 执行结果、真栈证据 |
| **报告值** | 来自实现子代理报告的执行结果，**未由本文件复跑** | 本文件独立验证、产品证据 |
| **实现证据（工作树）** | 工作树中存在代码/测试及可核对契约事实 | 已评审、已冻结、已发布、已启用 |
| **产品证据** | 真栈/隔离环境可复现且经正式评审的证据 | 单元测试、jsdom 测试、报告值 |
| **true-stack** | 真实栈 e2e（backend/服务/数据库/前端链路） | jsdom、mock client、纯函数单测 |

---

## 2. 范围

本文件覆盖 AF-2 第一/二波中**公共可见**的实现与报告结果：

| 波次 | 层 | 本文件记录的内容 | 状态 |
|---|---|---|---|
| **W1** | shared 公共仓 | 最小读契约导出、`interfaceVersion` 1.91.0、`getHistoryTree` 声明、freeze/bundle 机械更新、shared 测试（已复跑）/工具报告值 | 工作树实现；CCB/ARB 2026-12-11 已签（未 Shipped/未发布/未启用） |
| **W2** | 私有 backend 仓（仓外） | default-off 能力外壳、off/on 稳定码、授权/注册/零写定向报告值；**不写源码细节/路径** | 报告值；本文件未独立复核 |
| **W3** | backend 隔离真栈 | 类别级结果：default-off/`read-unavailable` 稳定失败、零写、授权、注册、旧方法兼容 | **PASS（40 checks / 0 failures；报告值）** |
| **W4** | web 公共仓 | 独立 default-off 读 hook + 隐藏诊断；定向 jsdom 测试；未接 `FeatureTree`/产品树 | 工作树实现；**隔离真栈 e2e PASS（off/shadow/on，disabled/unavailable 路径）** |

明确不覆盖：产品启用、release、canonical `HistoryRow` 持久化、正式
CCB/ARB 签署记录本身（见 CCB-20261211-001 决策记录）、R2 精确版本门、
Web 产品 UI。

---

## 3. 逐波结果

### 3.1 W1 — shared 契约面（工作树）

#### 3.1.1 版本、方法与最小导出

工作树静态核对：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`：
  - `LubanFeatureRpcInterface.interfaceVersion` 从 **1.90.0** 改为
    **1.91.0**（工作树）；
  - 新增唯一 additive 只读方法
    `getHistoryTree(iModelKey: string, partStudioId?: string): Promise<HistoryTreeReadResultV1>`；
  - 旧 `getFeatureTree` 返回形状/语义逐字不变，未被替换；
  - 1.91 注释（W1 声明时点）明确“Owner 已批准方向；CCB/ARB 正式登记
    待签；default off；未接 backend/web、未发布、未启用”。W2/W4 是后续
    default-off 工作树实现，不改变该声明时点事实，也不代表产品接线。
    （该注释为 W1 声明时点文本；2026-12-11 CCB/ARB 已签署，见
    CCB-20261211-001 决策记录；本文件未改源码注释。）
- `luban-cad/packages/shared/src/modeling/index.ts`：
  - 新增 `history-tree-read` 的**最小读契约导出**：
    - 类型：`HistoryTreeReadResultV1`、`HistoryTreeReadBaseV1`、
      `DeferredHistoryTreeRowV1`、`HistoryTreeReadDeferredRowV1`、
      `HistoryTreeDisplayV1`、`HistoryTreeReadSourceV1`、
      `HistoryTreeReadResultEnvelopeV1`、`HistoryTreeReadBuildInputV1`、
      `HistoryTreeReadErrorCode`、`HistoryTreeReadIssueCode`、
      `HistoryTreeReadVersionCode`；
    - 常量：`HISTORY_TREE_READ_SCHEMA_VERSION`、
      `HISTORY_TREE_READ_BASE_SCHEMA_VERSION`；
    - 纯函数：`buildHistoryTreeReadResultV1`、
      `validateHistoryTreeReadResultV1`；
    - 必要的传递类型闭包：`HistoryTreeRowV1`、`HistoryPortV1`、
      `LegacyHistoryRowV1` 等（来自既有 `history-schema.ts`/`history-ports.ts`）。
  - 没有 `export *` 整个内部模块；内部 parser/projection helper
    （如 `parseHistoryTreeReadResultV1`、legacy 投影 helper）**不在**
    `modeling/index.ts` 导出面。
- `luban-cad/packages/shared/src/modeling/history-tree-read.ts`：
  - 实现 `HistoryTreeReadResultV1` 严格解析/校验、纯 builder、legacy
    `FeatureTreeEntry` 投影边界；
  - 复用既有 `history-contract.ts`、`history-schema.ts`、
    `history-ports.ts`、`history-preview.ts`、`output-revision.ts` 权威，
    不建立第二套 canonical row/port/base；
  - 无 I/O、时钟、随机、执行、求值、ID 分配或写路径。
- `luban-cad/packages/shared/src/modeling/feature-port-read.ts` 与
  `feature-op-command.ts`：仍为 **internal/test-only**，**未**从
  `modeling/index.ts` 导出；符合 AF-2 W1 Owner 决策“写侧信封/其余内部模块
  保持 internal，除非后续单独批准”。
- **文本漂移已清理（2026-12-11，comments-only）**：`history-tree-read.ts`
  文件头已由“intentionally not re-exported”更新为 W1 读面/1.91/default-off
  事实；`history-schema.ts`/`history-ports.ts` 文件头补注“仅最小类型子集经
  `modeling/index.ts` 导出，模块实现仍内部”。`check-modeling-freeze.mjs`
  的哈希配方明确排除注释/JSDoc/格式化（脚本头注释），因此该清理不改变
  `sourceHash`，五个 freeze/bundle checker 复跑全绿（见 §3.1.3）。

#### 3.1.2 共享模块与测试

测试声明数（静态核对；`test(`/`it(` 声明计数）：

| 模块/测试 | 角色 | 公共导出 | 测试文件 | 声明数 |
|---|---|---|---|---|
| `history-tree-read.ts` | WP-02 读结果 DTO、严格 parser、builder、legacy 投影 | 最小读面经 `modeling/index.ts` | `history-tree-read.test.ts` | **28** |
| `feature-port-read.ts` | WP-03 端口读映射/严格校验 | 否（internal） | `feature-port-read.test.ts` | **50** |
| `feature-op-command.ts` | WP-06 FeatureOp 命令信封/组摘要校验 | 否（internal） | `feature-op-command.test.ts` | **46** |
| `af2-conformance.test.ts` | 三模块跨模块一致性/负例（test-only） | 不适用（测试） | 同文件 | **17** |
| **合计** |  |  |  | **141** |

- **定向复跑（2026-12-11 主流程执行）**：上述四个测试文件
  **4 files / 141 tests PASS**（`vitest run` 定向执行）；shared
  `build`（`tsc`）clean。
- **全量复跑（2026-12-11 主流程执行）**：shared **74 files / 2573 tests
  PASS**（`test` 脚本含 `tsc -p tsconfig.test.json`），与报告值一致并包含
  上述四个 AF-2 测试文件。
- 静态核对：shared `src/**/*.test.ts` 文件数为 **74**，与复跑文件数一致；
  **2573 tests 已由本文件复跑**。
- `LubanFeatureRpcInterface.test.ts` 已包含 1.91 版本、`getHistoryTree`
  声明、1.90/1.91 握手矩阵与 default-off 契约相关测试（静态核对存在）；
  其执行结果包含在 shared 全量复跑内。
- **相关工具套件**：freeze/bundle/v1/ledger 工具 `node --test` 套件报告
  **106/106 PASS**（子代理报告值，本文件未复跑该套件）；本文件复跑了五个
  checker 本体（§3.1.3，全 exit 0）。web `capability-ledger` **6/6 PASS**
  （子代理报告值；静态核对测试声明数为 6）。v1/ledger 属相邻守卫，不是
  AF-2 契约签收或产品证据。

#### 3.1.3 freeze/bundle 机械更新

工作树静态核对：

| 文件 | 与 AF-2 相关的状态 |
|---|---|
| `docs/architecture/modeling-contract-freeze.json` | 源文件清单新增 `luban-cad/packages/shared/src/modeling/history-tree-read.ts` 及其类型闭包依赖（`history-ports.ts`/`history-schema.ts`）；`sourceHash` 已更新 |
| `docs/architecture/contract-freeze.json` | `interfaceVersion` 为 **1.91.0** |
| `docs/contracts/contract-bundle.json` | RPC `version` 为 **1.91.0**；`generator` 为 `scripts/generate-contract-bundle.mjs`；`source.dirty = true`，`dirtyEntryCount = 602`（工作树快照） |
| `docs/parity/capability-ledger.json` | `sources.sharedInterfaceVersion` 为 **1.91.0**；`counts.byStatus` 无 `full`（能力账本 full=0） |

**checker 复跑（2026-12-11 主流程执行，非 `--update`）**：

| Checker | 结果 |
|---|---|
| `check-modeling-freeze.mjs` | OK：`modeling-contract/1` + 40 modules，`sha256:211b8151c39b...` |
| `check-contract-freeze.mjs` | OK：`LubanFeatureRpcInterface 1.91.0`（`sha256:15a8fd649b97...`）、`LubanRpcInterface 1.1.0` |
| `check-rpc-validator-freeze.mjs` | OK：`src/rpc/v2-fields`（`sha256:b0abdfaefcc4...`） |
| `check-v1-freeze.mjs` | OK：rpc=20(+10 v2/additive)，surface `sha256:7a8b2d01de08...` |
| `check-contract-bundle.mjs` | OK（带 `source.dirty=true` WARN）：1.91.0 / modeling-contract 一致 |

边界：

- 这些 JSON 是**按仓库官方脚本生成/更新**的机械产物（bundle 的 `generator`
  字段可直接核对；本文件未手改），不是 CCB/ARB 签收、不是接口冻结、
  不是发布、不是能力启用。
- 工作树为混合状态，除 AF-2 外还有相邻未提交改动；bundle 的 dirty 标记与
  整体 delta **不能**全部归因于 AF-2，也**不得**当作 release manifest 或
  release 证据。
- `rpc-validator-freeze.json` 等在同一工作树中也有更新；AF-2 W1 没有新增
  v2 validator，相关工具通过不构成 AF-2 契约签收。

#### 3.1.4 W1 结论

- shared 读契约、1.91 `getHistoryTree` 声明、freeze/bundle 机械登记已在
  工作树存在；旧 `getFeatureTree` 未变。
- W1 **没有** backend handler、没有 web 接线、没有产品入口、没有发布。
- CCB/ARB 已于 2026-12-11 对 1.91 的版本/导出/错误词表签署（单人项目例外
  X-35；见 CCB-20261211-001 决策记录）；签署不构成发布/产品启用。

### 3.2 W2 — 私有 backend default-off 外壳（类别级报告值）

> 私有 backend 源码/产物不在公共仓；本文件**未独立复核**其实现或测试。
> 以下为子代理报告值，只做类别级描述，不写源码细节、路径或内部证据。

- **实现类别**：在私有 backend 中为 1.91 注册 `getHistoryTree` 的
  default-off 能力外壳。
- **默认行为（类别级）**：能力默认关闭；关闭时返回稳定不可用码
  （报告以 `history/read-disabled` 类稳定码描述），不返回空树、空 rows 或
  伪造 canonical rows/base。
- **off/on 稳定码**：报告称 off 与 on 两态均有稳定、可测试的不可用/失败
  信封；本文件不复述私有码字面量，不宣称 typed rows 可用。
- **授权/注册**：按既有读规则鉴权；方法注册在 1.91 接口面；不获取写租约，
  不触发 rebuild/几何求值。
- **零写**：定向套件报告 **131 tests PASS**、**zero-write**（报告值，
  未由本文件复跑、公共仓不可独立复现）。
- **诊断复核（2026-12-11 子代理报告）**：`tsc --noEmit` exit 0；注册/零写/
  鉴权/HTTP 守卫 4 files / **41 tests PASS**；未发现残留未用导入。W2 早期
  语言服务诊断不成立于当前工作树。
- **未做**：不实现 typed rows、不计算 base、不做 legacy 投影、不改
  `getFeatureTree`；不伪造 `legacyRows`。
- **W3 状态**：**PASS（40 checks；类别级，见 §3.3）**。W2 定向单测本身仍
  不是 true-stack 证据；true-stack 结论来自 W3 隔离真栈，且仅覆盖
  disabled/零写/授权/旧方法兼容。

### 3.3 W3 — 隔离真栈（PASS，40 checks）

> 私有 backend 真栈结果由 backend 子代理报告；本文件未独立复跑，公共仓
> 不可独立复现。以下只写类别级结论，不写私有路径/端口/源码/内部证据。

- 状态：**PASS（40 checks / 0 failures）**；证据已按私有仓 canary 约定持久化
  （记录 + 原始 JSON + sha256 清单，类别级；公共仓不引用私有路径），临时
  副本已删除；隔离栈已停止并清理容器/卷，无遗留 enforce MS 或 OBO 配置。
- 环境：隔离 canary 真栈（Hub/MS/webhook/对象存储），MS 以当前工作树源码
  运行；存活开发端口被显式拒绝，避免污染产品栈。
- 夹具：私有合成的 LubanCAD 1.0.5 文档，经真实 Hub `fromBaseline` +
  webhook-agent 转换播种；baseline 初始化、checkpoint 0 成功。
- **off（默认）**：wire 返回稳定 `history/read-disabled`；无
  `rows`/`legacyRows`/`base`/`schemaVersion`，无伪造 reason。
- **on**：wire 返回稳定 `history/read-unavailable` +
  `canonical-history-base-unavailable`，重复调用一致；不伪造
  `revision`/`rowsHash`/`base`/rows。
- **零写**：pending txn 保持 false/不变，undo/redo 不变，local briefcase
  字节与 Hub changeset head 不变；`getFeatureTree`/`getVariables` 结果不变。
- **旧方法/旧客户端面**：`getFeatureTree` 数组形状与结果逐字不变；声明
  1.90.0 的 RPC 客户端可从 1.91 backend 成功读取。
- **授权（隔离 ACL 阶段）**：iTwin owner 被允许并到达读壳；真实非成员
  Hub 用户对 `getHistoryTree`/`getFeatureTree` 均被拒（403
  `insufficient_permission`），文件字节、pending txn、Hub head 不变。
- **未证明**：1.91 web + 1.90 backend 的握手失败显式提示（无 1.90 backend
  进程可用）；完整 1.90 web 应用（仅证明 1.90.0 RPC 方法面）。
- **范围结论**：W3 的合格 PASS 覆盖 disabled/unavailable 稳定失败、零写、
  授权、注册与旧方法兼容；**不**覆盖 canonical typed rows/`deferredRows`/
  `legacyRows`/可计算 base。后者仍受 §4 的 IT-1/IT-2/IT-3 裁决与持久化
  前置阻塞，不得伪造。

### 3.4 W4 — web default-off 只读 hook（工作树 + 报告值）

工作树静态核对：

- 新增 `luban-cad/apps/web/src/modules/part-studio/hooks/useHistoryTreeRead.ts`
  与 `luban-cad/apps/web/src/modules/part-studio/test/useHistoryTreeRead.test.ts`。
- 构建期 flag：`VITE_HISTORY_TREE_READ_MODE=off|shadow|enforce`；缺省/
  空值/非法值一律 **off**。
- **off**：零 RPC、显式 disabled 状态；即使 `enabled:true` 或 `reload()`
  也不发起读取。
- **shadow/enforce**：仅在显式 `enabled:true` 且存在连接时按需调用
  `getHistoryTree`；对返回结果做 shared 严格校验，只暴露 typed 只读结果/
  诊断/摘要。`enforce` 不额外接管产品树，不把 `LegacyHistoryRowV1` 反向
  映射为 `FeatureTreeEntry`。
- **不接产品树**：未挂 `useFeatureSystem.refresh`，不订阅
  `onCommitted`/`onAfterUndoRedo`，不写 `store.tree`，不进入
  `FeatureTree` 数据面。静态检索当前仅 hook 文件与其测试引用
  `useHistoryTreeRead`；没有产品组件导入。
- **失败封闭**：后端 default-off（`history/read-disabled`）、1.90 backend +
  1.91 web 握手失败、方法未注册、超时、严格解析失败均落定为显式状态；
  不伪造 rows/base，不静默回退成空树。
- **测试**：`useHistoryTreeRead.test.ts` 基础 **24** 用例；W4 扩展后
  **29**（+5 稳定码分类）；`HistoryTreeReadDiagnostics.test.tsx` **12**；
  `PartStudioPage.test.tsx` **91**；定向复跑全部 PASS。
- **Web 全量复跑（2026-12-11，W4 扩展后）**：**263 files / 4761 tests
  PASS**（exit 0；jsdom 输出已知 canvas `getContext` 噪声但用例全绿）；
  `tsc --noEmit` 与 `lint` 同批复跑均为 exit 0。
- **边界**：上述 jsdom 单测本身**不是** true-stack e2e；W4 真栈 e2e 见
  下条扩展（已 PASS）；产品 UI 未接。
- **W4 扩展（Owner 2026-12-11 批准；隔离真栈 e2e PASS）**：
  `AF-2-W4-OWNER-DECISION-2026-12-11.md` 批准 default-off hook + 隐藏、
  flag-gated、非导航诊断面板 + 隔离真栈 e2e；不批准产品树/FeatureTree/
  store 接入，不批准 typed rows。工作树实现与证据：
  - hook 增加 `history/read-unavailable` 稳定分类与
    `canonical-history-base-unavailable` reason 抽取；
  - `HistoryTreeReadDiagnostics`（`?historyTreeDiagnostics=1` 且
    shadow/enforce 才挂载；固定浮层、`pointer-events:none`、不 import
    store/FeatureTree）；稳定 testid 供 e2e 使用；
  - workspace：hook+面板 **41 tests**、`PartStudioPage` **91 tests**、
    tsc/lint exit 0；
  - **隔离真栈 e2e（2026-12-11；子代理报告值 + 本机复核 Playwright
    JSON stats）**：专用 config/spec/runner（Vite 127.0.0.1:15334，
    workers=1/retries=0，`reuseExistingServer:false`；不启停 Docker/MS、
    拒绝 live 端口）：
    - **off 构建**：2 expected / 2 skipped / 0 unexpected；诊断面板
      `panel=0`，无 `getHistoryTree` WS 帧，产品树由 `getFeatureTree`
      正常加载；
    - **shadow + backend off**：`data-state=unavailable`、
      `data-code=history/read-disabled`、无 reason；产品树单源
      （`part-studio-tree`=1）、feature/part 计数与 `tree-row-*` 集合
      前后不变、pending/undo/redo 与 Hub changeset head 不变、`writes=0`；
    - **shadow + backend on**：`data-code=history/read-unavailable`、
      `data-reason=canonical-history-base-unavailable`；summary 无
      rows/base；产品树仍单源、`getHistoryTree` 帧出现且仅读、无写/
      undo/changeset 变化。
  - 证据 JSON/日志为脱敏本机产物，不随公共仓发布；栈为隔离 canary；
    结论只覆盖 disabled/unavailable 路径，不含 typed rows。

---

## 4. 明确未做/未宣称

以下事项**没有**在 AF-2 第一/二波完成，也不由本文件宣称：

1. **canonical `HistoryRow` 持久化/真实 legacyRows**：没有实现 canonical
   ordered-history 持久化读取；W1 只有读 DTO/严格 parser/builder/legacy
   投影边界；W2 只有 default-off 外壳。没有生产 typed rows、真实
   `legacyRows` 或可计算 canonical base。
2. **IT-1/IT-2/IT-3 正式 CCB/ARB 裁决**：只有 Owner 方向记录
   （`docs/architecture/AF-2-W1-OWNER-DECISION-2026-12-11.md`：IT-1 fail-closed、IT-2
   fail-closed、IT-3 disabled-only）；没有正式 CCB/ARB 记录，没有扩展
   owner kind、没有 orderKey 读时归一化、没有 placeholder base。
3. **W3 隔离真栈范围**：已 PASS 40 checks，但仅覆盖 disabled/unavailable、
   零写、授权、注册与旧方法兼容；不含 typed rows/base，也不含 1.91 web +
   1.90 backend 握手失败。W4 jsdom 仍不得当作 true-stack 证据。
4. **R2 精确版本门**：未实现、未验证、未宣称。1.91 backend 可服务
   1.90 web 的兼容性不包含“不得向旧 web 下发新 DTO/字段”的精确门保证。
5. **产品启用**：没有。所有新增能力默认 off；v1 仍是产品默认；没有 v2
   默认、没有新 UI 入口、没有第二棵产品树。
6. **G2 契约冻结**：没有。1.91 的 CCB/ARB 已于 2026-12-11 签署
   （solo-project exception X-35；见 CCB-20261211-001 决策记录），但 G2
   未冻结；freeze/bundle 机械更新不构成 G2 冻结或 release 证据。
7. **Release**：没有。1.91 未发布；不存在可引用的发布产物/digest/
   provenance；dirty tree 的 bundle 不是 release。
8. **W0 accepted / 能力 full**：没有。W0 仍 reviewed=5、accepted=0；
   能力账本 full=0。
9. **私有 backend 独立验证**：公共仓无法独立复核私有 backend 源码/产物；
   W2 结果仅为类别级报告值，最终以私有仓正式记录/产物为准。
10. **本文件测试复跑范围**：本文件已复跑 shared/web 公共套件与 freeze/bundle
    checker（结果见 §3.1/§3.4）；**未**复跑私有 backend 测试，W2/W3 计数
    仍为私有仓报告值，公共仓不可独立复现；静态计数仅用于核对文件/声明/
    元数据。

---

## 5. 证据等级与下一步

### 5.1 证据等级

| 等级 | 内容 | 当前状态 |
|---|---|---|
| **E0 静态核对** | 工作树符号/版本/导出/测试声明数/freeze-bundle 元数据 | 本文件已核对（快照） |
| **E1 workspace 单测/契约** | shared 全量 74/2573（含 AF-2 141）、web 全量 263/4761（含 hook 29 + 面板 12 + PartStudioPage 91）、freeze/bundle 五个 checker | **已复跑（2026-12-11）** |
| **E1 jsdom** | W4 hook 的 off/按需/失败封闭/严格解析 | **已复跑（2026-12-11）**；不是 true-stack |
| **E2 私有 backend 定向** | W2 default-off/授权/注册/零写 131 tests | **报告值**；公共仓不可独立复现 |
| **E3 隔离真栈** | W3 disabled/unavailable、零写、授权、注册、旧方法兼容（40 checks） | **PASS（报告值）**；1.90 web+1.91 backend 握手失败、typed rows 未证明 |
| **E3 隔离真栈（W4）** | W4 off/shadow/on 三阶段：面板零渲染、稳定码、零写、产品树单源 | **PASS（报告值 + Playwright JSON 复核）**；不含 typed rows/产品树接线 |
| **E4 产品/发布** | 产品启用、release、manifest/digest/provenance | **未开始** |

### 5.2 下一步

1. **W3 隔离真栈（已完成，PASS 40 checks）**：已证明 disabled/default-off
   信封、稳定码、零写、授权、注册、`getFeatureTree` 逐字兼容与 1.90.0 RPC
   方法面。仍缺：1.91 web + 1.90 backend 显式握手失败（无 1.90 backend
   进程）、typed rows/`deferredRows`/`legacyRows`/base（被 IT-1/IT-2/IT-3
   与 canonical 持久化阻塞）。
2. **CCB/ARB 1.91 登记**：已在 `CONTRACT-CHANGE-BOARD.md` 登记条目
   **CCB-20261211-001（2026-12-11 CCB/ARB 签署为 Approved；
   solo-project exception X-35；未 Shipped/未发布/未启用）**，涵盖方法名/
   签名、最小导出集、稳定码词表（`history/read-disabled`/
   `history/read-unavailable`/`canonical-history-base-unavailable`）、版本
   列车与握手矩阵，并附六项问题/建议（失败表达信封、码表、导出面、包
   semver、旧客户端握手、web 读侧暴露）；签署记录见
   CCB-20261211-001 决策记录；机械 freeze/bundle 更新仍不替代签名/发布门。
3. **Backend 配对与版本顺序**：按 shared → backend → web 同批推进；
   1.90 backend 不能服务 1.91 web，1.91 backend 可服务 1.90 web（旧方法
   逐字兼容）；R2 精确门未实现前不得宣称精确保护。
4. **W4 专用真栈 e2e（已完成，PASS）**：Owner 2026-12-11 批准范围内已在
   隔离栈执行 off/shadow/on 三阶段并通过（见 §3.4）：disabled/unavailable、
   零写、产品树单源；不含 typed rows。产品树接线/第二棵树/用户入口仍需
   另立 AIRR/CCB，不得由本证据推导。
5. **Release 门**：只有在 CCB/ARB、干净 bundle、真栈证据、manifest/
   digest/provenance 均满足后才允许 release；当前 dirty bundle 不是
   release 输入。
6. **注释漂移已清理**：`history-tree-read.ts`/`history-schema.ts`/
   `history-ports.ts` 文件头已与 W1 导出事实对齐（comments-only，见
   §3.1.1）；冻结哈希不受影响，checker 复跑全绿。

---

## 6. 复跑命令（公共仓相对路径/命令）

> shared/web 关键入口已于 2026-12-11 执行，结果见 §3.1/§3.4；其余入口
> 仍为复跑指引。私有 backend 只列类别级入口，不写私有路径/源码。

### 6.1 shared

```bash
cd luban-cad/packages/shared
corepack pnpm@10 exec vitest run \
  src/modeling/history-tree-read.test.ts \
  src/modeling/feature-port-read.test.ts \
  src/modeling/feature-op-command.test.ts \
  src/modeling/af2-conformance.test.ts
corepack pnpm@10 exec vitest run src/rpc/LubanFeatureRpcInterface.test.ts
cd ../..
corepack pnpm@10 --filter @luban-cad/shared run test
corepack pnpm@10 --filter @luban-cad/shared run test:types
corepack pnpm@10 --filter @luban-cad/shared run build
```

### 6.2 freeze/bundle/v1/ledger 工具

```bash
node scripts/check-contract-freeze.mjs
node scripts/check-contract-bundle.mjs
node scripts/check-modeling-freeze.mjs
node scripts/check-rpc-validator-freeze.mjs
node scripts/check-v1-freeze.mjs
node --test \
  scripts/check-contract-freeze.test.mjs \
  scripts/check-contract-bundle.test.mjs \
  scripts/check-modeling-freeze.test.mjs \
  scripts/check-rpc-validator-freeze.test.mjs \
  scripts/check-v1-freeze.test.mjs
```

相邻 ledger 守卫（可选）：

```bash
node --test scripts/feature-platform-consistency/verify.test.mjs
cd luban-cad/apps/web
corepack pnpm@10 exec vitest run \
  src/modules/part-studio/test/capability-ledger.test.ts
```

### 6.3 web

```bash
cd luban-cad/apps/web
corepack pnpm@10 exec vitest run \
  src/modules/part-studio/test/useHistoryTreeRead.test.ts
corepack pnpm@10 test
corepack pnpm@10 exec tsc --noEmit
corepack pnpm@10 lint
```

### 6.4 私有 backend（类别级）

在私有 backend 仓按其正式测试入口运行 **W2 定向套件**（注册/default-off
稳定码/授权/零写）；本文件只记录类别级结果“报告 131 tests PASS、
zero-write”，不复述私有路径、源码或内部证据。W3 隔离真栈已执行并
**PASS 40 checks**（类别级，见 §3.3）；详细证据与夹具留在私有仓记录，
公共仓不复述。

---

## 7. 不宣称

- 不宣称本文件是产品证据、W0 accepted、CCB/ARB 签收、接口冻结、AIRR/ADR
  正式批准或实现完成。
- 不宣称 1.91 已冻结、已发布、已启用，或 `getHistoryTree` 已产品可用。
- 不宣称 freeze/bundle 的机械更新等于 CCB/ARB 签收；不宣称 dirty tree 的
  bundle 是 release 或可用于发布。
- 不宣称 canonical `HistoryRow` 持久化、真实 `legacyRows`、ordered-history
  revision 或 canonical base 已建立。
- 不宣称 IT-1/IT-2/IT-3 已有正式 CCB/ARB 裁决；不宣称 owner kind 扩展、
  orderKey 读时归一化或 placeholder base 已实现。
- 不宣称 W3 覆盖 typed canonical rows/`deferredRows`/`legacyRows`/可计算
  base；W3 PASS 仅覆盖 disabled/unavailable、零写、授权、注册与旧方法
  兼容；不宣称 1.91 web + 1.90 backend 握手失败已证明。
- 不宣称 W4 已接入产品树/FeatureTree/store、已形成第二棵树或用户入口；
  W4 e2e 只证明 default-off 诊断与 disabled/unavailable 路径，不含
  typed rows。
- 不宣称 R2 精确版本门已实现或已保护旧客户端。
- 不宣称任何能力 `full`、v2 默认启用或 v1 默认改变。
- 不宣称本文件复跑了私有 backend 测试；shared/web 复跑结果见
  §3.1/§3.4，W2/W3 计数仍为私有仓报告值。
- 不宣称公共仓可独立验证私有 backend 的实现/产物；W2 仅为类别级报告值。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
  v1 默认。**

---

*AF-2 第一/二波工作树实现证据（Proposed，2026-12-11）；初版仅新增本文件；
其后主流程完成 comments-only 头注释清理、定向测试与 freeze/bundle checker
复跑（见 §3.1.1/§3.1.3/§3.1.2/§3.4），未修改行为/配置/冻结记录；未
commit/push/publish；Gate 不变。*

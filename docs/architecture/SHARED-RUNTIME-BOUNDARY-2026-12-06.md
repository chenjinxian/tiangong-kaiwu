# Shared 运行时边界（2026-12-06，Proposed）

> 状态：**Proposed 设计建议；不是 ADR 批准、不是实现授权、不是 Gate/发布证据。**
> **Owner 决策（2026-12-06）：D-06 已按推荐解选择 A（`shared` 契约-only +
> `modeling-reference` oracle + 真实 RPC/backend conformance gate）。本文件主推荐的
> B（`@luban-cad/modeling-engine` 生产包）未被采纳，仅保留为备选/回退；任何向 B 的
> 切换必须重新决策并另立 ADR，不能由实现自行选择。**
> 日期：2026-12-06
> 关联：`ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md` §3.1/§5-16/§7.2/§8-S6、
> `CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md` §1/§4/§5.1、
> `PUBLIC-REPO-TARGET-LAYOUT-2026-12-06.md` §2/§3、`AG1-PHASE-B-STATUS-2026-12-06.md`、
> `AG1-SHARED-CONTRACT-MODULES-2026-12-06.md`、ADR-MAP-01/07/09。
> 影响面：`@luban-cad/shared` 包边界、`@luban-cad/modeling-engine`、
> `packages/modeling-reference`（备选）、`scripts/map-harness`、私有建模后端的消费方式、
> freeze/CI/release manifest。
> 本文件只使用公开/脱敏事实；不包含私有路径、私有源码、密钥或 native 构建证据。
> **2026-12-07 DOCS-CLEAN3 计数注**：文中“INT 时点（2026-12-06）”均为 2026-12-06 记录时点
> （31 模块/1018 tests、shared 43/1363）。当前最终为 modeling 33 模块+entry /
> 34 test files / 1236 tests、shared 47 test files/1620 tests；DOCS-FINAL 的
> 46/1578、FIX3 的 46/1574 为历史时点；2026-12-07 DOCS-FINAL2 复核当前 HEAD=
> origin=06cb818307（已 push）、未 release，RPC 1.88.0（1.87.0 为历史）。

---

## 0. 一句话

**`shared` 只保留契约/类型/校验/解析/hash/错误码；把当前约 94k 行（含测试）的参考运行时
移出 `shared`。**Owner 2026-12-06 已按 D-06 A 选择：运行引擎移到
`packages/modeling-reference` 仅作 oracle，生产 CI 用同一 corpus 经真实 RPC/backend
对拍；本文件原主推荐的独立生产包 `@luban-cad/modeling-engine`（方案 A）**未被采纳**，
只保留为备选/回退。无论哪种，运行时代码不得回到 `shared`，`map-harness` 也不得保留
第三套合成模型。**

---

## 1. 背景与当前事实

> 术语：MS = 私有 Modeling Server；GS = Geometry Service；harness = `scripts/map-harness`；
> engine = 本文件建议的 `@luban-cad/modeling-engine`。

### 1.1 `shared` 的角色与实际内容不一致

| 事实 | 证据（公开仓） |
|---|---|
| 包声明是跨仓契约包 | `luban-cad/packages/shared/package.json`：`@luban-cad/shared`，无 `exports` 子路径、无 `sideEffects` 声明 |
| 根 barrel 导出 `modeling` 全量 | `packages/shared/src/index.ts` 导出 `./modeling/index.js` |
| 建模 barrel 导出运行引擎 | `packages/shared/src/modeling/index.ts` 在 504–521 行直接 `export *` `naming-service`、`query-engine`、`feature-executor`、`command`、`collaboration`、`pdm` 等 |
| 体量已超出契约层 | `packages/shared/src/modeling` 的 25 个建模模块（不含 barrel）约 **65.8k 行**，含 barrel 的非测试代码共 **66,367 行**；含测试共 **93,788 行**（约 94k）（**T1-B 记录时点**；INT 时点（2026-12-06）为 **31 模块**，行数未重新统计） |
| 自检规模 | **INT 时点（2026-12-06）：shared 43 个 test 文件 / 1,363 tests PASS；modeling 31 模块 / 31 files / 1,018 tests**（T1-AB/T1-AD 记录时点为 41 files / 1,303 tests、modeling 29/958）；`scripts/map-harness` 23 suites / 311 cases，25/25 run-all PASS（记录时点，INT 未复跑） |
| 尚未接产品 | `AG1-PHASE-B-STATUS` 明确：未接 RPC/`LubanFeatureRpcInterface`，未改 backend/web/viewer 产品行为，未实现 BIS/真实栈 |
| 发布产物不含这些模块 | 同上：发布产物未包含这些模块；私有 backend 另有生产实现 |

`modeling/index.ts` 的注释把 `identity.ts`、`params.ts`、`query.ts` 等称为“contract”，
但同一 barrel 又把 `NamingService`、`QueryEngine`、`FeatureExecutor` 等参考运行时一起
导出。结果是**契约冻结清单冻结了运行时代码**，而运行时代码又没有被任何生产路径使用。

### 1.2 当前实际存在三套语义

| # | 语义实现 | 位置（公开/脱敏描述） | 性质 | 当前证据 |
|---|---|---|---|---|
| A | shared 参考运行时 | `packages/shared/src/modeling`：`naming-service`、`query-engine`、`feature-executor`、`param-eval`、`command`、`collaboration`、`pdm` 等 | 内存参考模型，无 BIS/briefcase/内核 | 1,363 单测（shared 全量；INT 时点（2026-12-06）；T1-AB/T1-AD 时点为 1,303）；不接产品 |
| B | 私有 backend 生产实现 | 私有建模后端自己的 Feature 服务/执行引擎、OpLog、直改门禁 | 生产路径 | 真实栈可运行，但历史/身份/端口仍是 legacy（见生存性审计） |
| C | map-harness 合成模型 | `scripts/map-harness/lib/*.mjs` 共 **24,074 行**，另有 23 suite / 311 case | 合成参考切片 | 25/25 PASS；无 iModel/briefcase/内核/MS/GS |

生存性审计 §3.1 已把“shared 约 94k 行参考运行时与生产 backend 双轨、harness 是第三套
合成模型”列为公开仓最严重问题之一；§5-16 与规范冲突 C-6 也指向同一事实。

### 1.3 为什么这是 P0 级问题，而不是“代码多一点”

1. **语义分叉是必然而非风险**：A 与 B 都自称实现同一批 ADR，但没有共享测试、没有强制
   对拍；任何一方先改，另一方不会失败。
2. **harness 的 PASS 会被误读**：25/25 只证明合成模型满足 corpus，不证明产品路径；
   第三套模型还会掩盖 A 与 B 的差异。
3. **契约冻结失真**：`check-modeling-freeze.mjs` 冻结的是“shared modeling 导出面”，
   其中混有运行时实现；真正的契约边界没有单独冻结，运行时代码也不能独立演进。
4. **包角色违背目标架构**：跨仓目标明确“公开 `@luban-cad/shared` = 跨仓契约，不承载
   生产运行时引擎”；当前实现与目标不一致，继续加功能只会扩大迁移面。
5. **审计 S-6 已给出失败判据**：单一实现验证不通过时，必须停功能、先统一实现；不能
   继续铺 122 接口。

### 1.4 应保留的正确资产

- 契约优先、ID-first、fail-closed、版本门、corpus、freeze 工具、真实栈 e2e 纪律；
- `shared` 中大量模块本身是“纯契约 + 纯校验 + 纯投影”，应保留；
- 参考运行时是无 IO、无内核、无 briefcase 的纯模型，具备成为生产共用引擎的基础；
- map-harness 的 corpus 与组织结构可保留，但应删除其中重复的合成服务实现。

---

## 2. 目标

1. **`shared` 只放契约**：类型/DTO、schema、validator、canonical serialization、hash、
   错误码、纯代数（表达式解析/单位表）、registry/manifest 数据与版本门；不得含状态化
   协调器、求值器、执行器、持久化或宿主依赖。
2. **单一生产语义实现**：命名/查询/有序历史/参数求值/命令 journal 的语义只有一个实现。
   生产写路径由私有 MS 承载持久化与事务，但不得再复制一套语义。
3. **消灭第三套模型**：`scripts/map-harness` 不再维护自己的 service 实现，只保留
   corpus、driver 与断言，调用与生产同源的引擎包。
4. **真实栈证据**：同一 corpus 必须能经真实 RPC/backend 执行并与引擎结果对拍；参考
   单测不能替代产品证据。
5. **可审计的包/版本/冻结边界**：shared、engine、corpus、RPC/IPC、backend 产物进入同一
   contract bundle/release manifest；边界漂移使 CI 失败。
6. **迁移与回滚可执行**：先 shadow、后 enforce；任何阶段失败都能回到上一稳定语义，
   但不把运行时代码重新放回 `shared`。

---

## 3. 非目标

- 不在本文件创建包、不移动代码、不改 RPC/IPC、不改 BIS schema、不改私有 backend；
- 不实现 NamingService/QueryEngine/FeatureExecutor 的生产持久化；
- 不实现 GeometryService、kernel、solver、native、STEP/InterOp；
- 不裁决 `modeling-engine` 的最终开源/分发许可（需 Owner/Legal 另案）；
- 不吞并私有 backend 的会话、租约、ACL、事务、审计、Hub 数据面；
- 不承诺性能、HA、多用户、发布或商业 Gate；
- 不修改已批准的 ADR；与 ADR 冲突处只登记建议，由 Owner 裁决。

---

## 4. 备选方案

### 4.1 方案 A：独立生产引擎包 `@luban-cad/modeling-engine`

**内容**：把 `shared` 中的状态化/求值型运行时移入新包；包是纯、确定、无 IO 的
TypeScript 库，依赖 `@luban-cad/shared` 契约。私有 MS 与公共 harness 都依赖同一版本。

```text
packages/shared              # 契约 only
packages/modeling-engine     # 单一纯语义实现（本方案新增）
  src/identity/naming-ledger # 分配/分裂/合并/复制的决策逻辑
  src/query/engine           # QuerySpec 文档锚点与 op-local 求值
  src/history/executor       # 有序历史、ports、dirty closure、preview/commit
  src/params/evaluator       # 变量历史、表达式求值编排
  src/command/journal        # envelope/receipt/组/幂等/undo 协调
  src/config, security, interop, recipe, pdm ...
  src/ports                  # 所有外部能力以 port 注入
  src/adapters/in-memory     # harness/test 用内存 adapter（无产品写）
scripts/map-harness          # corpus + driver，导入 modeling-engine
apps/web / packages/editor / packages/viewer   # 只依赖 shared
私有 MS                       # 依赖 shared + modeling-engine，提供 BIS/租约/adapter
```

**优点**

- 结构上只有一个语义实现；生产与 harness 共享同一包版本，无法各自漂移；
- 94k 行运行时移出 `shared`，包角色与目标架构一致；
- 单一 freeze/版本面；engine 可独立演进、独立 conformance；
- harness 不再是第三套模型，corpus 可直接驱动引擎；
- MS 的持久化/事务/ACL 仍私有，engine 不接触 BIS/内核。

**代价/风险**

- 私有 backend 必须愿意消费公共生产包；这是跨团队/跨仓强耦合，需版本列车和发布纪律；
- 如果 engine 与 harness 共享代码，harness 本身不再是独立 oracle；必须用“从 ADR 与
  真实内核证据编写的 corpus 期望值 + 真实栈对拍”补足；
- backend 现有 Feature 服务需要按 family 逐步替换，迁移成本真实；
- 公共仓承担生产语义的维护责任，Owner/Legal 需确认可公开范围。

### 4.2 方案 B：`packages/modeling-reference` 仅 oracle + 真实栈 corpus 对拍

**内容**：把 94k 行参考运行时移入 `packages/modeling-reference`，明确“非生产、不可发布、
不可被产品导入”；harness 改为使用该 oracle；产品 CI 用同一 corpus 经真实 RPC/backend
执行，比较结果；生产实现仍是私有 backend。

```text
packages/shared              # 契约 only
packages/modeling-reference  # 非生产 oracle；private/unpublished
scripts/map-harness          # corpus + driver，导入 modeling-reference
私有 MS                       # 唯一生产实现；不得导入 modeling-reference
CI parity runner             # 同一 corpus -> 真实 RPC/backend -> 对拍报告
```

**优点**

- 不把生产语义放进公共仓，私有/公有边界更简单；
- 参考实现与生产实现保持独立，具有差分/oracle 价值；
- 迁移成本低于把 backend 改写到公共引擎；
- 与 `PUBLIC-REPO-TARGET-LAYOUT` 现有 `modeling-reference` 命名一致。

**代价/风险**

- 仍有两份代码；corpus 覆盖不到的路径仍可能分叉；
- CI 必须运行真实 backend，反馈慢、环境重；失败定位成本高；
- “单一实现”只停留在生产侧；“无第二套语义”靠门禁而非结构保证；
- 若 corpus 期望值被参考实现反向生成，oracle 会失真。

### 4.3 比较

| 维度 | A：生产引擎包 | B：reference-only oracle |
|---|---|---|
| 语义分叉的结构性风险 | **低**：同一实现 | 中：依赖 corpus/门禁 |
| 单一生产实现 | **是** | 是（仅 backend），但存在参考实现 |
| oracle 独立性 | 弱；需 corpus + 真实核对补足 | **强** |
| 公私边界 | 公共仓承担生产语义 | **清晰**：生产留在私有仓 |
| 发布耦合 | 高：MS 必须 pin 公共 engine | **低** |
| 迁移成本 | 高：backend 需改接引擎 | **低**：移动 + 对拍 |
| 真实栈证据 | 仍需要 | **本身就是核心门** |
| harness 第三套模型 | 消灭 | 消灭（改用 reference） |
| 94k 行移出 shared | 是 | 是 |
| 长期维护 | 一套语义 | 两套语义 + 对拍 |
| 失败回退 | 回退到上一 engine 版本或改 B | 停功能、修 backend/reference |

### 4.4 原推荐（未采纳）：方案 A；D-06 A 已选方案 B（reference-only）

**推荐 A。** 理由：

1. 本设计的前提是必须解决双实现分叉。A 是唯一在结构上消除双实现（两套代码）的选项；
   B 只能证明“已抽样的两个实现没有分叉”，不能阻止未覆盖路径分叉。
2. 当前参考运行时本身是纯的、无 IO 的，已具备成为共用引擎的技术条件；94k 行不是
   必须私有化的 native/内核代码，而是语义层。
3. A 可以让 harness 与 MS 使用同一包版本；corpus 一次编写、两处执行，反馈闭环最短。
4. A 的风险（oracle 自证、发布耦合）可以用 B 的门补足：
   - corpus 期望值必须来自 ADR/Onshape 规格/真实内核证据，**不得由 engine 生成**；
   - 产品 CI 仍用同一 corpus 经真实 RPC/backend 执行；
   - 任何差异 stop-the-line，不得改 corpus 掩盖；
   - engine 必须保持纯、无宿主依赖，MS adapter 只做持久化/事务/租约。

**前置条件（不满足则改 B，不得把 runtime 留在 shared）**

- 2 周内完成 S-6A 可行性 spike：选 1 个代表性 feature（如 extrude + query + ordered
  history），让私有 MS 以 adapter 方式调用 engine，证明不需要复制语义；
- Owner 确认公共仓可承载生产语义包及其许可/分发姿态；
- 私有 backend 接受“语义变更必须走公共 engine 版本 + 配对发布”的约束；
- engine 的依赖审计证明无 `IModelDb`/`BriefcaseConnection`/`EditTxn`/kernel/native/
  fs/net/child_process/私有包。

**回退规则**：若 A 的前置条件失败，立即执行 B；B 不是“继续维护三套”，而是把唯一参考
实现降级为 oracle、把生产实现限定为私有 backend、用真实栈 corpus 强制对拍。**无论 A/B，
`shared` 都不得再承载运行时；`map-harness` 都不得再维护自己的 service 实现。**

---

## 5. 目标包结构与依赖规则

### 5.1 目录（建议）

```text
luban-cad/
  packages/
    shared/
      src/
        contracts/        # identity/params/query/feature/gs/command/... 纯契约
        index.ts          # 只导出契约
    modeling-engine/      # 方案 A
      src/
        identity/
        query/
        history/
        params/
        command/
        config/
        security/
        interop/
        recipe/
        pdm/
        ports/
        adapters/in-memory/
        index.ts
  scripts/
    map-harness/          # corpus + drivers；导入 modeling-engine
    check-shared-boundary.mjs
    check-modeling-engine-freeze.mjs
    run-realstack-conformance.mjs
```

`packages/modeling-reference` 仅在方案 B 下创建；A 下不创建，避免多一个“参考实现”被
误用。若采纳 A，`PUBLIC-REPO-TARGET-LAYOUT-2026-12-06.md` 中 `modeling-reference` 的
包名/角色需修订为 `modeling-engine`（该文件本身不改，由 Owner 决策）。

### 5.2 依赖 DAG

```text
shared  <--  modeling-engine  <--  私有 MS adapter
   ^                ^
   |                +-------------  map-harness driver
   |
   +-- apps/web / packages/editor / packages/viewer
```

允许/禁止边：

| 边 | 允许 | 说明 |
|---|---|---|
| shared → 任何运行时/宿主 | **禁止** | shared 只依赖自身与纯工具类型 |
| modeling-engine → shared | 允许 | engine 消费契约 |
| modeling-engine → iTwin backend/frontend/宿主类型（IModelDb/Briefcase/EditTxn） | **禁止** | engine 纯语义，不碰连接/事务/宿主；纯几何数学类型需单独审计 |
| modeling-engine → fs/net/child_process/native/私有包 | **禁止** | 全部门禁 |
| apps/web / editor / viewer → modeling-engine | **禁止**（生产） | 前端只消费 shared；避免把权威引擎塞进 UI |
| 私有 MS → shared + modeling-engine | 允许 | MS 提供 adapter 与持久化 |
| 私有 MS → modeling-reference（B 下） | **禁止** | reference 不可进生产 |
| map-harness → modeling-engine（A）或 modeling-reference（B） | 允许 | 只允许测试驱动 |
| GS（未来）→ modeling-engine 的纯子路径 | 可选 | 可共享 op-local 语义；不得导入 MS adapter |

### 5.3 `shared` 允许内容（白名单）

| 类别 | 例子 | 约束 |
|---|---|---|
| 类型/DTO/联合/常量 | RefScope、QuerySpec、FeatureDefinition、SourceToken | 无行为或仅纯构造 |
| schema/validator | strict unknown-key、cardinality、单位/尺寸校验 | 不读外部状态 |
| canonical 序列化/hash | stableStringify、queryHash、digest | 确定性、无时钟/随机 |
| 错误码/诊断枚举 | `ParamErrorCode`、`NamingErrorCode` | 稳定字符串 |
| 纯代数/解析 | 表达式 AST/parse/纯求值（无状态变量作用域）、单位表、容差换算 | 无 IO、无宿主；变量历史求值归 engine |
| registry/manifest 数据 | interface/op 定义、版本、证据状态 | 不内嵌 evaluator |
| 版本门/握手 | `version-gate`、contract version | 无持久化 |

禁止：`NamingService` 分配器/ledger、`QueryEngine` 解析器、`FeatureExecutor`、命令
journal 协调器、collaboration/lease 状态机、PDM 状态机、任何缓存/时钟/随机/持久化。

### 5.4 `modeling-engine` 允许内容（白名单）

- 确定性、纯函数式或显式注入状态的语义编排；
- 以 port 注入：`IdentityLedgerPort`、`DocumentSnapshotPort`、`ClockPort`、
  `CapabilityPort`、`CommandJournalPort`、`ConfigContextPort`；
- 返回 plain data（resolution/plan/receipt/diagnostics），**不写 BIS、不写文件、不发
  网络、不调用 kernel/solver**；
- harness 使用 in-memory adapters；MS 使用 BIS/事务 adapters；
- 所有错误 fail-closed，未知版本/未知能力返回稳定错误码。

---

## 6. 模块处置表（25 个模块 + barrel；T1-B 前记录时点，INT 时点（2026-12-06）31 模块，另含后增的 history-contract/history-storage-mapping/output-revision/params-envelope/reference-target/workspace 等，本表未逐项列出）

> 行数为非测试行数；这是初版处置规则，最终以迁移 inventory 与依赖扫描为准。拆分模块
> 按“契约/纯校验留 shared，运行时编排移 engine”执行，不允许两边各一份语义。

| 模块 | 行数 | 处置 | 说明 |
|---|---:|---|---|
| `identity.ts` | 1,216 | shared | 契约 + 校验/分类；不分配、不持久化 |
| `params.ts` | 2,342 | shared | 单位/尺寸/公差/ParamValue 契约 |
| `expression-v2.ts` | 2,035 | shared | 纯解析/求值代数，供 authoring 与两端使用 |
| `query.ts` | 2,074 | shared | QuerySpec 类型、canonical hash、校验 |
| `feature.ts` | 1,514 | shared | FeatureDefinition/Instance、OpRegistry 类型/校验 |
| `adapters.ts` | 1,131 | shared | 纯转换 |
| `version-gate.ts` | 1,422 | shared | 版本门/握手 |
| `gs-protocol.ts` | 2,780 | shared | MS/GS 协议 DTO、token、hash |
| `sketch-ir.ts` | 4,866 | shared（IR） | IR/profile/solve 结果契约；新增 profile 提取/求值逻辑不得写入 shared |
| `mate.ts` | 4,534 | shared | mate/occurrence 契约与纯校验；3D solver 另行 |
| `config.ts` | 4,117 | 拆分 | 定义/规则/纯校验留 shared；实例解析/cache 编排移 engine |
| `interop.ts` | 3,656 | 拆分 | job/import 契约留 shared；job planner/remap 参考模型移 engine |
| `metadata.ts` | 3,210 | shared | Part 元数据/BOM/drawing 契约与纯投影 |
| `security.ts` | 2,627 | 拆分 | 授权/审计/HITL 契约留 shared；admission kernel 移 engine |
| `recipe.ts` | 1,736 | 拆分 | recipe 契约留 shared；编译器移 engine |
| `agent.ts` | 2,693 | shared | agent 工具/recipe 注册契约与校验；无运行时代理 |
| `assembly.ts` | 2,666 | shared | assembly/BOM 读模型契约；运行时另立 |
| `direct-edit.ts` | 1,362 | shared | direct-edit history row 契约；执行在 engine |
| `command.ts` | 2,667 | 拆分 | envelope/receipt/journal 类型留 shared；journal/undo 协调器移 engine |
| `collaboration.ts` | 2,937 | 拆分 | session/lease/presence 契约留 shared；协调器移 engine |
| `pdm.ts` | 3,018 | 拆分 | changeset/version/checkpoint 契约留 shared；planner/状态机移 engine |
| `naming-service.ts` | 3,926 | **engine** | 分配/解析/分裂/合并/复制/fork 决策 |
| `query-engine.ts` | 2,496 | **engine** | QuerySpec 求值 |
| `feature-executor.ts` | 3,047 | **engine** | 有序历史/ports/dirty closure/preview/commit |
| `param-eval.ts` | 1,774 | **engine** | 变量历史与参数求值编排 |
| `index.ts` | 521 | 拆分 | shared 只导出契约；engine 独立 barrel |

迁移后的验收不是“行数达标”，而是：**shared 导出面不含任何引擎类/状态协调器；engine
导出面可被 harness 与 MS 以同一版本消费；不存在第二份语义实现。**

---

## 7. 引擎 API、数据流与错误

### 7.1 端口与门面（草案）

```ts
export interface ModelingEnginePorts {
  readonly identityLedger: IdentityLedgerPort;     // MS: BIS ledger; harness: in-memory
  readonly snapshot: DocumentSnapshotPort;         // pinned revision read; no head fallback
  readonly clock: ClockPort;                       // deterministic in harness
  readonly capabilities: CapabilityPort;           // kernel/solver capability facts only
  readonly journal: CommandJournalPort;            // durable journal in MS; memory in harness
  readonly config: ConfigContextPort;
}

export interface ModelingEngine {
  readonly contractVersion: string;
  resolveQuery(ctx: QueryResolutionContext, spec: QuerySpec): QueryResolution;
  planFeature(ctx: EvalContext, input: FeaturePlanInput): OpPlan;
  evaluateHistory(ctx: EvalContext, history: HistoryRow[]): HistoryEvaluation;
  applyCommand(env: CommandEnvelope): CommandReceipt;
  // 所有返回值为 plain data；不执行持久化/内核/网络
}

export function createModelingEngine(
  ports: ModelingEnginePorts,
  version: EngineContractVersion,
): ModelingEngine;
```

- engine 的 `applyCommand` 只计算服务端语义与 receipt；MS 负责在事务内持久化。
- `NamingService` 的算法（split successor、merge、copy/fork/import remap、undo restore）
  在 engine；实际 ledger 存储由 MS 的 port 提供，engine 不直接 mint 或写 BIS。
- `QueryEngine` 的文档锚点解析只读 `DocumentSnapshotPort`；op-local 查询在
  `GeometryContext` 内计算，不回调 MS。
- `FeatureExecutor` 只产生 plan/result/diagnostic；不写 BIS、不写 geometry stream。

### 7.2 三条数据流

**生产路径（A 目标）**

```text
web FeatureOp / EditTools
  -> 私有 MS（会话、租约、ACL、事务）
  -> modeling-engine：validate -> resolve query -> plan -> history/dirty closure
  -> GS/kernel（私有）：几何求值
  -> MS：写回 BIS/params，生成 receipt/journal，发标准事件
```

**harness 路径**

```text
corpus fixture
  -> map-harness driver
  -> modeling-engine + in-memory ports
  -> 期望值断言（resolution/plan/receipt/status/diagnostics）
```

**产品 CI 对拍路径（强制）**

```text
同一 corpus fixture
  -> 真实 RPC -> 私有 MS -> 真实 backend/GS/kernel（按 case）
  -> 语义结果（status/diagnostics/digest/receipt/affected IDs）
  -> 与 corpus 期望值比较；差异 = stop-the-line
```

### 7.3 版本与握手

```text
contract bundle C = {
  sharedSemver, engineSemver, engineContractVersion,
  rpcInterfaceVersion, ipcInterfaceVersion,
  corpusManifestHash, schemaHashes
}
```

- MS 产物、web 镜像、harness 报告都必须记录 C；
- engine 启动/首次调用校验 `engineContractVersion` 与 corpus 版本；
- 任一不一致 fail-closed，不做“尽力兼容”或静默降级；
- 旧客户端/旧 backend 只能通过显式 legacy adapter 进入，并标记 `legacy`，不获得新语义
  幂等/快照保证。

### 7.4 边界错误码（稳定字符串）

| 错误码 | 触发 | 行为 |
|---|---|---|
| `boundary/shared-runtime-export` | shared 导出运行时代码/状态协调器 | CI/构建失败 |
| `boundary/engine-host-import` | engine 导入 iTwin/briefcase/fs/net/native | 构建失败 |
| `boundary/engine-contract-version-mismatch` | engine 与 contract bundle 不符 | 启动/调用拒绝 |
| `boundary/corpus-version-mismatch` | corpus 与 engine/报告不符 | conformance 拒绝 |
| `boundary/duplicate-semantics` | 公共仓发现重复服务实现 | CI 失败 |
| `boundary/reference-in-production` | 生产依赖图出现 reference（B 下） | 构建/发布失败 |
| `boundary/missing-port` | engine 缺少必需 port | 调用拒绝、零写 |
| `boundary/unsupported-version` | 未知高版本 contract/engine | 调用拒绝、零写 |
| `boundary/conformance-divergence` | 真实栈与 corpus/engine 不一致 | stop-the-line |
| `boundary/conformance-missing` | 代表性 case 无真实栈证据 | 不得记 full/发布 |

所有错误进入结构化诊断；不得用 `ok:true`、空成功或 UI 隐藏。

---

## 8. 迁移与回滚

### 8.1 前置 spike（S-6A，2 周）

1. 选 1 个真实用例：sketch/extrude（带 query）→ ordered history → preview/commit →
   undo → push/冷开。
2. 私有 MS 以 adapter 方式调用 engine，只做持久化/事务，不复制语义。
3. 比较 engine 规划与 backend 现有规划；目标：语义差异 0；允许几何由原路径产生。
4. 通过则执行 A；不通过则执行 B（reference-only + 真实栈对拍），**不得继续在 shared
   里维护运行时**。

### 8.2 方案 A 迁移阶段

| 阶段 | 动作 | 开关/证据 |
|---|---|---|
| A0 | 备份/冻结当前工作树；生成模块/符号/依赖 inventory；冻结 shared 现有导出面 | inventory hash；无产品改动 |
| A1 | 新建 `packages/modeling-engine`；移动运行时模块与测试；shared 只留契约并加 `exports` 子路径/`sideEffects:false`；移除 shared 运行时导出 | shared boundary scan；engine 单测 |
| A2 | map-harness 改为导入 engine；删除 `scripts/map-harness/lib` 中的重复 service；corpus 不变 | run-all 25/25；lib 不再含引擎逻辑 |
| A3 | 私有 MS 接入 engine（shadow）：engine 只读运行，比较 backend 结果，不写 | shadow diff 报告；零写 |
| A4 | 按 feature family enforce：MS 用 engine 规划/解析/协调，backend 只做持久化与内核 | 真栈 e2e；receipt/digest 一致 |
| A5 | 删除 legacy 生产语义路径；冻结 shared/engine/corpus；更新 release manifest | 无 duplicate semantics；contract bundle 相等 |

### 8.3 方案 B 迁移阶段（回退/备选）

| 阶段 | 动作 | 开关/证据 |
|---|---|---|
| B0 | 同上 inventory/冻结 | 同 A0 |
| B1 | 新建 `packages/modeling-reference`（`private:true`，不发布）；移动运行时代码；shared 只留契约 | reference isolation scan |
| B2 | map-harness 改为导入 reference；删除 lib 重复实现 | run-all 25/25 |
| B3 | 编写真实栈 parity runner；先覆盖 10–15 个代表接口 | parity 报告 hash |
| B4 | 对拍作为夜间/发布门；差异 stop-the-line | 发布 manifest 记录 |
| B5 | 若 A 条件恢复，再按 A3–A5 迁移 | 同一 corpus |

### 8.4 回滚

- **A shadow 期间**：关闭 engine 调用，backend 保持原路径；不改数据。
- **A enforce 后**：回退到上一稳定 engine 版本（同一语义），或按 family 关闭开关；
  不得把 engine 代码复制回 shared，也不得恢复第二套生产语义。
- **B**：reference 本就不在生产；回退仅 pin 上一 reference/corpus 版本，backend 不受影响。
- **契约回滚**：shared/engine 使用 semver pin；不得用旧产物冒充新契约；迁移期禁止新
  feature family，直到边界/对拍稳定。
- **失败即停**：任何 `boundary/*` 失败、重复语义、真实栈差异、缺 engine 版本，均停止
  功能扩展，先修复边界。

### 8.5 失败判据

- shared 仍导出运行时代码/状态协调器；
- map-harness 仍有自己的 service 实现或未导入 engine/reference；
- 私有 MS 仍复制一份语义且无对拍；
- 真实栈 corpus 有差异但被记为 PASS；
- engine/reference 进入错误依赖图；
- release manifest 缺 contract bundle/engine 版本/corpus hash；
- 以单测、jsdom、synthetic runner 冒充产品证据。

---

## 9. Freeze/CI 门

| 门 | 机制（建议） | 通过 | 失败动作 |
|---|---|---|---|
| G-SHARED-BOUNDARY | `scripts/check-shared-boundary.mjs`：模块/符号 allowlist | shared 无引擎/IO/宿主导出 | 构建失败 |
| G-SHARED-FREEZE | 拆分后的 shared contract freeze manifest | 导出面 hash 匹配 | 未配对变更拒绝 |
| G-ENGINE-FREEZE | engine 独立 freeze manifest | 导出面 hash 匹配 | 未配对变更拒绝 |
| G-ENGINE-PURITY | 依赖审计（package.json/import graph） | 无 iTwin 宿主/briefcase/fs/net/native/私有包 | 构建失败 |
| G-HARNESS-SINGLE | `scripts/map-harness` 导入检查 | 只导入 engine（A）或 reference（B）；无本地 service | harness 失败 |
| G-CORPUS-FREEZE | corpus manifest/hash | fixture/期望值未被实现反向生成 | 拒绝 |
| G-REALSTACK | 真实 RPC/backend 对拍（夜间+发布） | 代表 case 语义一致 | stop-the-line |
| G-CONTRACT-BUNDLE | contract bundle 相等 | shared/engine/RPC/IPC/corpus/backend 一致 | 拒绝发布 |
| G-RELEASE-MANIFEST | 产物记录 engine/reference + corpus + commit-set | 可追溯 | 拒绝发布 |
| G-REFERENCE-ISOLATION（B） | 生产依赖图/发布清单扫描 | reference 不在生产 | 构建/发布失败 |
| G-NO-JSDOM-ONLY | 证据分级 | 触碰 RPC/BIS/工具事务的项有真栈证据 | 不得记完成 |

### 9.1 首个真实栈 conformance 集（10–15 个代表接口）

1. Sketch v2（设计 params 与 solve output 分离）
2. Extrude（blind + up-to-face）
3. Fillet（持久边引用 + 拓扑解析）
4. Hole（条件必填/判别 union）
5. Pattern（feature/body/face scope 与实例身份）
6. Transform
7. Plane
8. Query Variable（不展开静态集合）
9. Direct Edit（Move Face 入历史/可重放）
10. Ordered history（middle insert/delete/reorder/rollback）
11. Preview vs commit（零写/同 plan）
12. Command 幂等/stale base
13. Undo/redo group（一组多物理事务）
14. Config overlay
15. Selection/Query fail-closed（0/1/>1、ambiguous/stale/unsupported）

每个 case 至少记录：`status`、`diagnostic codes`、`resolution/plan digest`、`receipt status`、
`affected IDs`、`error class`。几何数值只在有明确 oracle 时比较；不得用渲染公差冒充
质量金标。

### 9.2 与现有脚本的关系

- `scripts/check-modeling-freeze.mjs`：拆成 shared 契约 freeze 与 engine freeze；
  不得继续把运行时混在 shared manifest；
- `scripts/check-contract-freeze.mjs`：RPC/IPC freeze 保持不变；
- `scripts/map-harness/run-all.mjs`：保留 corpus/run-all 形式，但 driver 依赖新包；
- 新增真实栈 runner 与 contract bundle 校验；未通过不得发布。

---

## 10. 验收 spike（S-6，全部 `not-run`）

| ID | Spike | 通过判据 | 失败动作 |
|---|---|---|---|
| S-6A | 单一实现可行性 | 私有 MS 用 engine adapter 跑通 1 个真实 feature；无复制语义；零写 shadow 差异可解释 | 改 B；不得在 shared 保留 runtime |
| S-6B | shared 契约化 | shared 无引擎导出/状态/IO/宿主；contract freeze 通过 | 停止迁移，先修边界 |
| S-6C | harness 单一化 | map-harness 只导入 engine（A）/reference（B）；无本地 service；25/25 | 删除重复实现后再跑 |
| S-6D | 真实栈对拍 | 10–15 代表接口通过真实 RPC/backend；语义差异 0 | stop-the-line；不得记 full |
| S-6E | 依赖隔离 | 生产依赖图无 reference（B）/无 shared runtime（A）；错误导入 CI 失败 | 修依赖；拒绝发布 |
| S-6F | 版本/发布 | contract bundle/engine/corpus/backend 产物一致；release manifest 可追溯 | 拒绝发布 |
| S-6G | 回滚演练 | 关闭/降级 engine 或 pin 旧版本后，产品路径回到上一稳定语义；无数据损坏 | 修回滚；不得上线 |

证据要求：单测 + 契约测试 + 真实栈 e2e；不得用 map-harness 的合成 PASS 替代产品证据。
所有结果在文档/能力账本中明确标 `not-run` 或具体证据等级。

---

## 11. 与私有 backend 的边界

| 关注点 | 私有 MS | `modeling-engine` | `shared` |
|---|---|---|---|
| 会话/写租约/ACL | **权威** | 不知道 | 只定义 envelope/错误类型 |
| BIS/iModel/briefcase/事务 | **权威** | 不接触 | 只定义 RefScope/SourceToken 契约 |
| 持久化/审计/OpLog | **权威** | 通过 port 读/返回 receipt | 只定义类型 |
| Naming 决策 | 持久化 ledger + 事务 | **算法/决策**（split/merge/remap） | 只定义 ID/ref 类型 |
| Query 解析 | 提供 pinned snapshot/文档锚点 | **语义求值** | QuerySpec 契约 |
| 有序历史/DAG/dirty | 持久化行与事务 | **规划/校验/求值编排** | history/port 契约 |
| 参数求值 | 持久化 params | **变量历史/求值编排** | ParamValue/单位契约 |
| 几何求值/内核/GS/求解器 | 私有 | 不接触 | 只定义协议 |
| RPC/IPC | 实现 | 不注册 | 契约冻结 |
| 发布 | backend 产物记录 engine 版本 | 不发布自身 | contract bundle |

规则：

1. **私有 backend 不得复制 engine 语义**；需要变更时在公共 engine 提变更 + 版本 bump +
   配对发布。临时性能优化只能改变存储/缓存，不得改变语义。
2. **engine 不得接触私有数据/路径/密钥/native**；MS 通过 port 注入能力，adapter 保持薄。
3. **reference（B 回退）不得被 MS 导入**；只能被 harness/CI 使用，包标记 `private:true`，
   不进入发布产物。
4. **真实栈对拍报告脱敏**：只发布 case 名称、状态、hash、稳定错误码；不发布私有路径/
   源码/native 证据/客户数据。
5. **RPC 不变**：本文件不新增 RPC；FeatureOp/EditTools 仍是唯一公共写管线（P0-05）。
6. **身份分配**：MS ledger 是唯一持久分配者；engine 只执行分配算法并返回结果，不自行
   mint。

---

## 12. 不宣称

- 不宣称 `modeling-engine`、`modeling-reference`、shared 拆分或任何迁移已执行；
- 不宣称 94k 行已移动、map-harness 已单一化、双实现已消除；
- 不宣称真实栈 conformance 已运行或通过；本文件全部验收为 `not-run`；
- 不宣称私有 backend 已接引擎、RPC/IPC/schema 已变更、G0/G1/Stage 1 有任何变化；
- 不宣称 A 已获 Owner/Legal 批准，或公共仓可承载生产语义；
- 不宣称性能、HA、多用户、发布或商业就绪。

---

## 13. Owner 决策与开放问题

1. **A/B 裁决**：是否批准 `@luban-cad/modeling-engine` 作为公共生产语义包；若否，是否
   接受 B（reference-only + 真实栈对拍）。
2. **发布模型**：workspace link 还是发布 tarball；谁负责 engine 版本与私有 backend 的
   配对发布。
3. **shared 版本策略**：运行时移出需要 shared major bump；旧消费者的弃用窗口与 codemod。
4. **许可/公开范围**：engine 中的语义代码是否可公开维护；是否需要独立 Legal 复核。
5. **GS 消费**：GS 是否共享 engine 的 op-local 子路径，还是仅消费 shared 协议；若共享，
   需定义子路径与依赖门。
6. **首个 conformance 集**：§9.1 的 10–15 个接口是否足够代表；是否加入 config/PDM/
   direct edit 的真实栈 case。
7. **冻结粒度**：shared 契约 freeze 与 engine freeze 是否分开 manifest；corpus 期望值
   的 authoring/复核责任归属。

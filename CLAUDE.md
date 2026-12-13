# CLAUDE.md

本文件是本仓的**整体架构、开发规范与参考标准入口**，不记录工作进度、发布日志、测试基线或功能状态流水账。进度与证据应写入 `docs/README.md` 索引下的专题文档、ADR、AIRR 与能力账本。

# 玄镜（Xuanjing）平台总仓

基于云服务的 AI+CAD 应用平台。**本仓是公开总仓**；后端服务源码在私有仓 `luban-backend`，本仓只消费其发布产物。

命名家族：平台 **玄镜** / 产品 **玄镜CAD（Xuanjing CAD）** / **玄机几何内核**（私有仓，自主研发） / 约束求解器 **玄机约束求解器（私有仓，自主研发）**。代码包名为 `@luban-cad/*`（内部包名不变）。

> **命名口径（2026-12-12 Owner 指令）**：平台 **玄镜**；产品 **玄镜CAD（Xuanjing CAD）**；自研几何内核 **玄机几何内核**；自研约束求解器 **玄机约束求解器**；公司 **云基智慧工程股份有限公司**。新文档一律使用上述名称；2026-12-12 之前的历史文档保留原品牌名，仅作历史记录，不得在新文档中沿用。代码标识符、包名与路径（`luban-cad`、`@luban-cad/*`、`Luban*`、`luban-backend` 等）暂不重命名，以代码为准。

> **开发规则总册：`docs/DEVELOPMENT-RULES.md`（唯一权威，P0/P1/P2）。**
> 任何功能开工前必须完成 AIRR（`docs/architecture/AIRR-TEMPLATE.md`）；接口冻结见
> `docs/architecture/INTERFACE-FREEZE-MATRIX.md`，规范来源见
> `docs/architecture/CANONICAL-SOURCES.md`，例外必须登记到
> `docs/architecture/EXCEPTIONS.md`。本文件与各仓 `CLAUDE.md` 只做领域补充，冲突以总册为准。
>
> **团队执行与派工：`docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`**
> （8 子项目 / 14 模块 / 46 工作包 / 19 实现槽位）。任务字典见
> `docs/superpowers/specs/phase1-task-registry.json`。派工不改变 Gate 结论，
> 也不替代 AIRR/ADR 与外部评审。

## 架构基线（先读）

| 文档 | 作用 |
|---|---|
| `docs/architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md` | 产品目标与工程原则：Onshape 全量能力→AI+CAD、示例验证玄机几何内核/玄机约束求解器、功能级架构闭环、BRepCore 持续审计 |
| `docs/architecture/TECHNICAL-ARCHITECTURE-2026-12-12.md` | 目标技术架构与建模闭环；[FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./docs/architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md) 为特征树全架构，[MODULE-TECHNICAL-ROUTES-2026-12-12.md](./docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md) 为 M01–M15 技术路线 |
| `docs/architecture/ADR-FREEZE-PACK-2026-12-12.md` | 开发前 7 个 ADR/冻结包入口（有序历史、身份、端口、Feature/q*、命令/undo/版本、BIS 底座、内核/求解器） |
| `docs/research/lubancad-architecture-assessment/08-ARCHITECTURE-EXTENSIBILITY.md` | 承重假设、扩展压力测试、单行道、可演进接缝与迁移跑道 |
| `docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md` | 工业级目标架构：I0–I9 门槛、控制面/会话面/作业面/数据面/PDM 面、身份/ACL/账本/灾备/发布/合规 |
| `docs/research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md` | 架构冻结与开发计划：G0–G5 Gate、决策/Spike、WBS、验收标准、返工登记 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 跨仓接口冻结与变更规则；版本以 shared 源码与本矩阵为准 |
| `docs/architecture/CANONICAL-SOURCES.md` | 规范来源与参考实现优先级 |
| `docs/architecture/EXCEPTIONS.md` | P0/P1 例外与债务登记；例外不得只存在于 CLAUDE.md 摘要中 |

**核心判断**：iTwin.js/iModel/BIS 是可工业化的底座；当前产品面仍以 Part Studio 为主，工业化差距主要在平台工程（会话隔离、身份/ACL、不可变账本、真实 checkpoint/版本、灾备、发布可复现、规模与许可），不在几何内核。功能扩展必须服从 `10` 中的 Gate 顺序，不能以局部功能绕过架构门禁。

## 必须遵守的 P0 红线（本仓执行口径）

> 下表是每个 PR/每次 Agent 操作的硬门禁；完整定义与例外见总册和 `docs/architecture/EXCEPTIONS.md`。

| 规则 | 本仓含义（必须做到） | 禁止（发现即打回） |
|---|---|---|
| **P0-01 iTwin 唯一底座** | 模型数据、事务、工具生命周期、视图、选择、撤销全部基于 iTwin.js/iModel/BIS | 第二套模型库、渲染平台、建模 API、选择/撤销状态机 |
| **P0-02 源码唯一事实源** | itwinjs-core/imodel-native/官方 clients 以源码/官方包为准；`link:` 消费；改源码后重建对应 `lib/`/`dist/` | npm registry 替换 `link:`、手改 `lib`/`dist`、未登记 fork、未记录版本二进制 |
| **P0-03 参考优先** | 先查 iTwin/editor/imodel-native/官方 clients/BisSchemas/DanQing/参考项目，写复用矩阵 | 已有标准 API 时自造同类实现；参考实现当“素材”而非规格 |
| **P0-04 先论证后编码** | AIRR 批准后才写代码；新包/新 RPC/schema/native/渲染管线/求解器接口/数据迁移/AI 工具必须 ADR | 未 AIRR/ADR 直接开工；“先做出来再说” |
| **P0-05 单一建模/编辑管道** | 参数化走 `LubanFeatureRpcInterface` FeatureOp；直接编辑走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；标准基类与标准事件 | 旧 `LubanRpcInterface.startEditCommand/callEditMethod/finishEditCommand`；自定义事件替代 `onCommitted`/`onModelGeometryChanged` |
| **P0-06 单一数据源/BIS** | iModel/BIS + `params` 是模型事实源；派生显示数据只做投影；schema/params 变更=版本化+迁移+旧库 fixture+回滚 | 同一草图既存 params 又存 native geometry stream；无迁移的 schema 变更 |
| **P0-07 契约唯一/公私边界** | `@luban-cad/shared` 唯一跨仓契约；变更 bump 版本 + 双端同发布；公共仓不出现私有源码/密钥/native 细节/内部证据 | 并行 REST DTO；把私有仓路径、密钥、native 构建证据写入公开仓 |
| **P0-08 Fork/native 最小可追溯** | fork 改动登记 `docs/ITWINJS_CORE_MODIFICATIONS.md`；native 改动源码+`NativeLibrary.ts`+ctest+下游回归+provenance；只保留一个 canonical native | 手改生成产物；多份 native checkout 并行；改 editor 导出后不重建 viewer `dist` |
| **P0-09 内核/求解器冻结与许可** | 玄机几何内核只经 `SolidKernel.h`；玄机约束求解器只经 solver-neutral；ACIS 只用 Modeler+Polyhedra；libslvs 仅纯云 SaaS 姿态 | STEP/healing 等未授权 ACIS 能力接线；on-prem 打包 libslvs；引入未经合法授权的代码或资料 |
| **P0-10 可撤销或 HITL** | 每个用户/Agent 操作走标准事务；不可逆操作登记例外并强制预览→确认→提交+审计 | 静默不可逆、假成功 no-op、跳过 HITL |
| **P0-11 单一架构/单一命名** | 每个能力一套 canonical 实现/契约/命名；有更优路线直接全仓重构；唯一兼容面是 X-41 旧文档只读解码器（目标命名 `Legacy*`/`ReadOnly*`）；semver 与 `paramsVersion`/`schemaVersion` 等数值字段保留；现存 V1/V2 标识符按 R0 allowlist 只减不增 | V1/V2/V3 并行实现或命名、兼容 shim、双读/双写、保留旧写路径、新增代际命名、先做功能后补架构 |

**开工/完工门禁**

1. 开工：[ADR-FREEZE-PACK-2026-12-12](./docs/architecture/ADR-FREEZE-PACK-2026-12-12.md) 按切片冻结，不是所有开发一律等 7 个全签：Loop-L0/v1 基线不需新冻结；Loop-L1 开工需 FT-01/02/03/04/05 冻结，**FT-06 BIS spike Go 是 VS-PS 入口门（可与 SK/EX/TR 并行）**；FT-07 boundary 在接 native v3/SolverCore 前冻结；VS-4/全量特征/多输出/多写者需 7 个全部冻结并获 ARB/CCB 会签。每个切片仍须 AIRR + 复用矩阵 + 跨仓影响 + 回滚计划；新契约/schema/native/渲染/求解器/迁移必须 ADR。
2. 编码：标准工具基类、标准 IPC、标准事务/事件；不得绕过工具生命周期自管状态。
3. 测试：单元 + StandaloneDb/契约 + **真栈 e2e**；触碰 iModel/RPC/native/schema/工具事务的改动不得用 jsdom-only 宣称完成。
4. 文档：接口冻结矩阵、例外登记、能力状态、文档索引、修改台账同 PR 更新；禁止硬编码过期测试基线。
5. 发布：shared → backend → web 同批次；镜像/产物 commit、digest、provenance 可查；`verify-stack` 全绿；发布由 release owner 执行。
6. Agent/自动化：未经明确要求不 commit/push/publish；不伪造证据/状态；破坏性操作必须 HITL。

## 团队与仓库协作规则

### 团队边界

| 团队 | 主责 | 主要仓/包 | 不负责 |
|---|---|---|---|
| **SP1 契约与治理** | shared 契约、版本/冻结、跨仓 X 接口、治理/人员模型 | `luban-cad/packages/shared`、`docs/architecture` | 产品业务实现、几何/UI/Hub 内部实现 |
| **SP2 内核与求解器** | BRepCore/ACIS、SolidKernel、SolverCore | `imodel-native`（仓外）、私有玄机几何内核仓 | 特征历史/UI/业务授权 |
| **SP3 建模后端** | evaluator、草图/特征/树/装配后端 | `luban-backend`（私有仓，仓外） | 第二套建模 API、前端产品状态 |
| **SP4 AI 建模** | MCP、Harness、AI 网关/安全/eval | `luban-backend` + `apps/web` | 第二套工具管道、绕过 FeatureOp/EditTools |
| **SP5 数据与文档** | Hub、文档/版本、schema、导入导出 | `imodelhub-services`（仓外）+ backend/native/web 协作 | CAD 特征/几何求值 |
| **SP6 前端与交互** | Web 壳、Viewer/Editor、特征/树/装配/AI UI、材质/配置 | `apps/web`、`packages/{viewer,editor}` | 后端几何/执行权威 |
| **SP7 质量与证据** | 测试、E2/E3、CI、性能、Parity | QA/evidence、`docs/parity` | 产品能力实现、自证证据 |
| **SP8 安全与合规** | 单写者安全、Legal/许可、fail-closed 门 | Hub/web/backend + 受控 Legal 区 | 产品功能实现、替代 CCB/ARB/Legal 签字 |

- **一个工作包一个主团队/主槽位**；每个包只归一个主模块；同一文件同一时刻只有一个 owner。包/任务归属以团队派工文档和任务字典为准。
- **一人一个主仓**：成员在自己的仓内提交；跨仓改动一律转成 `X-001..X-010` 接口项，由 A0/架构仲裁，禁止直接改对方仓、对方 shared/native/Hub/UI 文件。
- **共享文件单写**：`@luban-cad/shared`、native 头文件、Hub API、公共 UI DTO 等共享面只能由主责团队修改；消费方通过接口请求和评审参与，不并行改同一文件。
- **契约变更双端配对**：shared/Hub/native/solver 接口变更必须由 producer 与 consumer 双方 owner 评审；版本 bump、兼容策略、回滚和双端测试同一批完成；未冻结接口用 additive/skeleton，不切默认。
- **跨团队交付顺序**：契约 producer → consumer；native op → backend → web；不得让 consumer 先合并到未发布的契约之上。
- **决策留痕**：跨团队决定必须落到 ADR/AIRR/接口冻结矩阵/任务登记册/issue；口头或聊天约定不作为实现依据。
- **交接包**：每次跨团队交接提供 taskId、改动摘要、涉及接口/版本、测试与证据等级、回滚方式、未闭合风险；接收方确认后才算交接完成。
- **升级路径**：包 owner → 模块 owner → A0/架构 → Owner；许可/Legal 走 M13/LGL；安全问题走 M13；不得用代码绕过未决门禁。
- **Agent 同权**：AI/Automation 与人类遵守同一协作边界；未经明确要求不 commit/push/publish；破坏性操作必须 HITL；不得代替 Owner/CCB/ARB/Legal 签字。

### 完成定义（团队级）

- 代码、契约、测试、文档、证据、回滚同批完成；触碰 iModel/RPC/native/schema/工具事务的改动必须有真栈 e2e，不以 jsdom-only 宣称完成。
- 能力状态只按证据升级；`covered`/`gap 0`/`catalog-only`/`approx` 不写成 `supported`/`full`。
- 未授权 ACIS/格式/内核能力 fail-closed；不接假入口；不把私有仓源码、密钥、native 证据写入公开仓。

## Git 分支、提交与合并规则

### 分支创建

1. **`main` 为集成分支，禁止直接 commit/push**；**每个新任务/缺陷/文档改动必须先建独立分支**，从最新 `main` 创建，通过 PR 合并；不得在已有功能分支上叠加无关任务；合并后删除功能分支。
2. 分支命名：`<type>/<module-or-package>-<task-id>-<slug>`，小写 kebab-case；示例：
   - `feat/m06-b-101-extrude-end-bound`
   - `fix/shared-c-003c-port-identity`
   - `docs/m01-interface-freeze`
   - `test/m12-true-stack-evidence`
   - `spike/m03-solver-backend`
3. **一个分支只做一个包/任务或一个小的内聚改动**；不混入跨模块重构、格式化或无关修复。跨仓改动拆成 producer/consumer 配对分支。
4. 分支存活不超过 **5 个工作日**；超期必须拆分或说明原因。开工前 rebase 最新 `main`；评审后不要反复把 `main` merge 进功能分支，优先 rebase。
5. **Hotfix**：从 `main` 建 `hotfix/<issue>-<slug>`，合并后如有 release 分支，由 release owner 评估 cherry-pick；不得直接在 release 分支开发。
6. 不对 `main`、release 分支或他人分支 force-push；需要重写历史时先在 PR/issue 中说明并取得 owner 同意。

### 提交要求

1. 使用 Conventional Commits：`<type>(<scope>): <subject>`
   - type：`feat`、`fix`、`docs`、`refactor`、`test`、`build`、`ci`、`chore`、`perf`、`revert`
   - scope：模块/包/领域，如 `m01`、`m06`、`shared`、`web`、`viewer`、`editor`、`native`、`docs`、`ci`
2. subject 用祈使句、≤72 字符、结尾不加句号；正文说明 **为什么/影响/回滚**。
3. 关联任务与门禁：在正文或 footer 写 `Refs: <taskId>`、`AIRR:`、`ADR:`、`Interface:`；跨仓提交写配对分支/版本。
4. **一个提交一个逻辑改动**；不混入无关格式化、生成物或依赖更新；不手改 `lib/`/`dist/`/生成契约，除非该生成物是受控产物且同 PR 有来源与校验。
5. 禁止提交密钥、token、私有仓路径、native 构建证据、客户数据、未脱敏 live 证据；公开仓不出现私有源码。
6. 禁止 `--no-verify` 或绕过 hook；hook 失败先修根因，不能通过删断言/放宽校验过关。
7. 提交必须可归因到真实用户；Agent 辅助提交按同一规范，并在 footer 标注 `Co-Authored-By: ...`。未经明确授权不得 commit/push/publish。

### PR 与合并要求

1. **所有改动走 PR**；PR 标题沿用提交规范，描述必须包含：
   - taskId / 模块 / 包 / 主槽位
   - 改动内容与原因
   - 影响的接口/契约/版本（X 项、AIRR/ADR 链接）
   - 测试与证据等级（单元/契约/真栈 e2e/benchmark）
   - 回滚方式
   - 文档/索引/能力账本更新
   - 跨仓配对与合并顺序
2. **必须绿的检查**：build、lint、typecheck、unit、contract/freeze、相关 StandaloneDb/真栈 e2e；触碰栈/发布时 `verify-stack`；文档改动至少通过链接/索引检查。未执行的真栈证据必须显式写“未执行”，不能写 PASS。
3. **评审**：
   - 至少 1 名包 owner + 1 名模块 owner 评审；作者不得自我批准。
   - 跨仓/接口/shared/native/schema/求解器/许可变更必须有 A0 或对应 X owner 评审。
   - E2/E3 证据由 Q1/独立 runner 复核；许可/安全变更由 M13/LGL 复核。
   - consumer 团队对 producer 的接口使用签字；未签字不得合并。
4. **合并策略**：默认 **squash merge** 到 `main`，保持线性历史；合并后删除功能分支。禁止在 `main` 上产生无意义 merge commit；release 分支/标签只能由 release owner 创建。
5. **合并顺序**：shared 契约 → native → backend → web；producer 先于 consumer；配对 PR 引用同一 taskId/接口版本。不得先把 consumer 合入未发布契约。
6. **main 失败处理**：用 revert PR 回滚，不 force-push、不改写共享历史；修复后重新走门禁。
7. **发布**：只有 release owner 能从 `main`/release 分支生成发布；发布前完成 manifest/digest/provenance、`verify-stack`、artifact-mode 冒烟和许可门；功能分支不得直接发布。

### 子代理开发模式（强制）

每个新任务的开发过程**默认全面使用子代理模式**；主会话负责编排、集成、验证与最终提交，不得把整个任务无审查地交给单个子代理闭环。

1. **任务开场**：从最新 `main` 建独立分支；用研究/计划子代理做代码与文档调研、复用矩阵、风险/测试计划；主会话确认方案后再开工。
2. **实现拆分**：按包/文件边界拆给实现子代理；**同一文件同一时刻只能有一个写者**；并行子代理必须文件/目录不相交；需要隔离时使用独立 worktree；主会话负责跨文件集成。
3. **独立评审**：实现完成后必须由**未参与实现的评审子代理**做全面审核：代码/契约/测试/证据/文档/回滚/跨仓影响；评审发现必须逐项关闭。实现者不得自审自批。**子代理评审是独立技术复核，不替代人类包/模块 owner 的 PR 评审与签字**；合并门仍按本文件“PR 与合并要求”执行。
4. **QA/证据**：E2/E3 由 Q1 或独立 runner/子代理执行并签收；实现子代理不得自证；未执行必须写“未执行”，不得写 PASS；QA/签收不因使用子代理而免除。
5. **全面审核后合并**：主会话汇总 diff、测试、证据、文档、索引、回滚和跨仓配对，完成 PR 描述；通过 PR **squash merge 到 `main`**（合并即提交），删除功能分支；禁止直接 push `main`。
6. **权限与 HITL**：子代理与人类同权，不得绕过权限/租约/ACL/HITL；未经明确授权不得 commit/push/publish；子代理输出不替代 Owner/CCB/ARB/QA/Legal 签字。
7. **记录**：子代理研究/评审/证据结论必须落到 PR/ADR/AIRR/证据文档；不得只留在聊天或子代理上下文。

> “全面审核”至少覆盖：需求/验收、架构边界、接口/版本、错误/undo/零写、测试与证据等级、性能/安全/许可、文档/索引/回滚、跨仓配对。任何一项未关闭不得合并。
>
> 本节不改变 Gate：**产品代码/测试/发布仍需 Owner 明确开工授权**；文档/ADR 任务可按本流程在独立分支完成、审核并合并。当前阶段（任务理清/架构冻结）不得把文档合并当作产品开工。

---

## 核心架构模型

### 文档与工作区

- **iTwin = 项目；iModel = 文档；Model/scope = Part Studio/装配/图纸等工作区**。Part Studio 使用 `DefinitionModel` + `PhysicalModel` scope，不把每个 Part Studio 拆成独立 iModel。
- 文档内的 Tab/工作区必须可类型化（Part Studio/Assembly/Drawing/Variable Studio/Imported/Derived），不得继续用 `UserLabel` 前缀作为唯一发现机制。
- 目标模型：`Tenant → Project(iTwin) → Document(iModel) → typed Tab + Version/NamedVersion/Reference`。目标与迁移见 `09`、`10`。

### 特征与编辑管道

- 参数化建模的唯一写管道是 `LubanFeatureRpcInterface` FeatureOp；特征参数 `params` 是事实源，几何是求值产物。
- 直接编辑走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`，必须经过写租约、ACL、事务与审计边界。
- EDE 仅作可选存储/通知适配器，不执行特征/几何求值，也不决定 dirty/undo；执行权威是单一 ordered-history evaluator（过渡期在 modeling-server，目标 geometry-service）。标准事件 `onCommitted`/`onModelGeometryChanged` 仍是唯一提交/几何变更信号（D-02 A，2026-12-06，见 `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`）。
- 目标特征平台要求 Feature Manifest（单一清单生成类型/校验/表单/DSL/AI spec）、显式输出端口、单一 history-ordered evaluator（DAG 只做依赖校验/cycle/dirty/失效；D-03 A，2026-12-06，见 `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`）、持久拓扑引用、统一 undo/预览；当前单输出/线性链限制属于应用层实现约束，不是 iTwin 存储约束。

### 契约与源码消费

- 应用**不经 npm registry**，直接以 pnpm `link:` 引用 itwinjs-core 源码目录。改了源码必须先 `rush build --to <包>` 重建该包 `lib/`。
- workspace 包同样是“源码 + 构建产物”双层：`packages/shared` 有 `dist/`、`packages/editor/*` 有 `lib/`、`packages/viewer` 有 `dist/`。上游包改动后必须按 **shared → editor → viewer → web** 顺序重建；删除/改名 editor 导出后不重建 viewer `dist` 会让 Vite 加载旧代码并导致整表工具注册失败。
- `modeling-server`、`webhook-agent` 是独立 pnpm 项目（各自 lockfile，不属于 luban-cad workspace）；`modeling-server` 跨项目 link `../luban-cad/packages/shared`。
- `@luban-cad/shared` 是唯一跨仓契约；版本变更必须双端同发布，接口冻结以 `INTERFACE-FREEZE-MATRIX.md` 为准。

### 内核、求解器与渲染边界

- 玄机几何内核是平台长期自研几何内核，只经 `SolidKernel.h` 接入；M1 前必须完成 SAB 兼容/双后端一致性/迁移/回滚决策。
- 玄机约束求解器是自研约束求解器；上层只依赖 solver-neutral 契约，过渡后端不得泄漏到业务层。
- ACIS 只允许 Modeler + Polyhedra；3D InterOp/STEP/IGES/healing 未授权，不得接线；`blocked-license` 能力必须在 native/服务入口 fail-closed。
- iTwin WebGL 是唯一交互渲染底座；PBR/DanQing/离线渲染必须独立 ADR，不得先做材质 UI 再定管线。
- 装配实例、Mate、BOM、工程图投影、文件转换是服务层/独立产品域职责，不塞进几何内核或 Part Studio 特征链。

### 协作、版本与数据

- 当前单写租约 + 单 briefcase 只能支撑单写者；任何“多只读/多用户”承诺前必须先完成会话隔离（per-session IPC/briefcase/Editor/undo）。
- 账本目标：changeset/version 不可变、append-only、有父链与校验和；checkpoint 必须真实生成并可回读验证；Named Version 绑定真实 checkpoint；fork 明确 Duplicate 与 Fork with history。
- 数据目标：生产对象存储 + Postgres HA/PITR + 备份/恢复演练；Azurite 仅开发；RPO/RTO 与恢复演练见 `09/10`。
- 权限目标：Hub 是 PDP，MS/worker/storage 每个入口是 PEP；禁止服务账号直通用户路径；真实用户归因进入 changeset/briefcase/OpLog/audit。
- 直改与 FeatureOp 共享同一租约/权限/审计边界；读 API 不得隐式触发 rebuild/写事务。

## 仓库布局

| 目录 | 角色 | 工具链 |
|---|---|---|
| `itwinjs-core/` | vendored iTwin.js fork（git-subtree squash 谱系，上游 `iTwin/itwinjs-core`）；正式产品只在 `luban-cad/apps/web` | **Rush** + pnpm |
| `luban-cad/` | 玄镜CAD 应用（pnpm workspace：`apps/web`（前端宿主，`@luban-cad/web`）+ `packages/{shared,viewer,editor}`） | **pnpm** + Vite + Vitest + Playwright |
| `luban-backend`（**私有仓，仓外**） | modeling-server（:5401）与 webhook-agent（:5402）源码、镜像与产物发布脚本；产物经 GHCR + GitHub Releases 分发，`scripts/fetch-backend.ps1` 拉取到 `dist-backend/` | pnpm + tsx |
| `docs/` | 平台文档、ADR、AIRR、架构评估、能力账本与索引 | — |
| `scripts/` | 同步、构建、起栈、验收、发布辅助脚本 | PowerShell + bash |
| `deploy/` | nginx/发布 profile/Kubernetes 脚手架；根 `docker-compose.yml` 仍是本地栈部署权威 | — |

**仓外项目**（需自行检出，公开仓只按接口/产物消费）：`luban-backend`（后端私有仓）、`imodelhub-services`（本地 iModel 管理平台，栈内以 GHCR 镜像消费）、DanQing（独立客户端图形引擎，未接入）、玄机几何内核（私有几何内核）。具体本地路径由各仓 README/开发者环境决定，不写入公开架构文档。

## 运行流水线

- **前端**（React 18 + Vite）：`luban-cad/apps/web/`，dev :5300；模块位于 `src/modules/{authentication,documents,document-details,part-studio,settings}`，官方 iTwin REST 客户端封装在 `clients/`。查看器/建模基座为 `packages/viewer` 与 `packages/editor`。
- **同源代理**：vite 代理把 `/auth`、`/itwins`、`/imodels` 等前缀转 imodelhub-services（:5400），把 `/ipc`、`/ws`、`/rpc`、`/api` 转 modeling-server（:5401）；MS CORS 钉死 :5300，故开发态走同源代理。栈内部署形态 = compose `web`（本仓 build）经 nginx :5301 单入口。
- **建模后台**（:5401，宿主进程）：源码在私有仓；本仓以产物运行（`dist-backend/` + `scripts/start-ms-host.ps1`）。运行时为 `LocalhostIpcHost`（WebSocket IPC 支撑 BriefcaseConnection）+ `LubanRpcImpl` + IPC handlers + `EditCommandAdmin`。
- **编辑管道（硬约束）**：标准工具基类 → `basicManipulationIpc` → `BriefcaseTxns`/`saveChanges`（可撤销）。AI Agent 必须复用现有 `toolId`，禁止第二套建模 API；破坏性操作走 HITL。
- **Webhook 管道**：iTwin 平台 → webhook-agent（:5402，验签）→ modeling-server（:5401）→ 前端轮询；webhook-agent 负责生成 baseline（CloudSqlite）并上传对象存储。

## 常用命令

### itwinjs-core（Rush，勿用 npm/pnpm 直接装）

```bash
cd itwinjs-core
node common/scripts/install-run-rush.js update
node common/scripts/install-run-rush.js build --to @itwin/core-backend --to @itwin/core-frontend
```

### luban-cad（pnpm workspace）

```bash
# 本机未全局安装 pnpm；统一用 corepack pnpm@10（lockfile 9.0）
cd luban-cad && corepack pnpm@10 install
# 首次或改 shared/editor 后，按依赖顺序构建 workspace 产物：
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build
cd apps/web && corepack pnpm@10 dev
corepack pnpm@10 build / lint / test
corepack pnpm@10 test:e2e    # 需真实栈
```

### 起栈与验收（公开资产 + 宿主 MS）

```bash
# 一键起栈
powershell -NoProfile -File scripts/quickstart.ps1

# 等价手动流程
powershell -File scripts/generate-env.ps1
powershell -File scripts/fetch-backend.ps1
docker compose up -d
powershell -File scripts/start-ms-host.ps1 -Detach
powershell -File scripts/verify-stack.ps1
powershell -File scripts/stop-ms-host.ps1

# 后端源码开发（私有仓检出者）
powershell -File scripts/start-ms-host.ps1 -Source <luban-backend>/modeling-server
```

部署权威是根 `docker-compose.yml`：Postgres/Azurite/Redis/Maildev + imodelhub（:5400）+ webhook-agent（:5402）+ web（本仓 build）+ nginx（:5301）。web 镜像不随 `fetch-backend`/compose pull 更新；`apps/web` 或 `itwinjs-core` 有更新须 `scripts/rebuild-web.ps1` 重建。modeling-server 因 link: 依赖与本地 native 不能入 Linux 容器，以宿主进程运行。

### 单测试 / 单 e2e

```bash
npx vitest run src/rpc/LubanRpcImpl.test.ts
npx playwright test e2e/documents.spec.ts
```

## itwinjs-core 修改与上游同步（强制）

- **复用优先**：先在 itwinjs-core 找现成实现；禁止绕过工具生命周期自管状态、禁止自定义事件替代标准事件。工具开发检查清单见 `luban-cad/CLAUDE.md`。
- **最小修改**：对 `itwinjs-core/` 的自定义改动登记在 `docs/ITWINJS_CORE_MODIFICATIONS.md`。editor 模块已收编 `luban-cad/packages/editor/` 为第一方建模基座——建模修改/新增在该包做，fork 内不再维护 editor/；subtree pull 带回上游 editor/ 时须删除，见 `docs/UPSTREAM_SYNC.md`。
- **同步**：`bash scripts/sync-from-upstream.sh`（= `git subtree pull --prefix=itwinjs-core --squash upstream master`）。冲突时 `common/config/rush/pnpm-lock.yaml`、`rush.json`、`common/config/rush/*` 一律取上游版本，**绝不手工合并 lockfile**；完成后在 `docs/UPSTREAM_SYNC.md` 追加同步记录。保持 rush lockfile 与上游逐字节一致是“随时可同步”的关键。

## 工程环境约束（稳定事实）

- **本机 pnpm**：lockfile 为 9.0；不要用 pnpm 12 默认供应链策略；统一 `corepack pnpm@10`。
- **Rush 非交互**：`rush update` 清 node_modules 需 `CI=true`，否则 `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`。
- **仓库迁移**：`itwinjs-core/common/temp/last-install.flag` 记录旧绝对路径；移动仓库后改写或 `rush update --purge`。
- **Rush 策略**：本地 install/update 可加 `--bypass-policy`；它不是 build 的 flag。
- **link: 项目禁用 `pnpm add`**：会把 `link:` 静默重解析为 registry 包。加依赖须手改 package.json + `corepack pnpm@10 install --no-frozen-lockfile`，并核对 lockfile 的 `link:` 计数不变。
- **workspace 产物顺序**：shared → editor → viewer；删除/改名 editor 导出后必须重建 viewer `dist`。
- **modeling-server 首启**：link: 的 `@luban-cad/shared` 需先构建 `dist/`。
- **上游 IPC**：`IpcAppFunctions` 新增方法时，私有仓 `AppFunctionIpcHandler` 需照官方 `core/backend/src/IpcHost.ts` 补实现。
- **peer 版本**：`No matching version found for @itwin/xxx@dev.N` 时，在消费方显式声明 `workspace:*` 或 `link:` 让本地满足。
- **markup 占位**：`@itwin/core-markup` 不在 workspace 依赖中，相关工具禁用；启用前先补依赖解析。
- **hub 镜像**：hub 内容一律以 GHCR 镜像为准，禁止挂宿主 `dist`；`verify-stack` 对该挂载做硬检查。
- **briefcase**：不得放网络驱动器；本地 briefcase 是可丢弃缓存，不是事实源。
- **Git 推送**：HTTPS 被重置时可用一次性 SSH URL；按 URL 推送后补 `git fetch <url> <branch>:refs/remotes/origin/<branch>` 更新跟踪引用。

## 文档锚点

- 文档总索引：`docs/README.md`；历史删除索引：`docs/HISTORY.md`
- 子项目 README：根 `README.md`、`luban-cad/README.md`、`luban-cad/apps/web/README.md`、`luban-cad/packages/{shared,viewer,editor}/README.md`、`scripts/README.md`、`deploy/README.md`
- **团队派工：`docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`（8 子项目/14 模块/46 包/19 槽位；不改变 Gate）**
- 开发规则：`docs/DEVELOPMENT-RULES.md`；AIRR/冻结/规范/例外：`docs/architecture/{AIRR-TEMPLATE,INTERFACE-FREEZE-MATRIX,CANONICAL-SOURCES,EXCEPTIONS}.md`
- 产品目标：`docs/architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md`
- 架构评估与工业级计划：`docs/research/lubancad-architecture-assessment/{README,08-ARCHITECTURE-EXTENSIBILITY,09-INDUSTRIAL-TARGET-ARCHITECTURE,10-ARCHITECTURE-HARDENING-PLAN}.md`
- Onshape Help 全量分析：`docs/research/onshape-help-analysis/`
- 官方 iTwin Platform REST 规格：`docs/api-specs/*.json`（itwins / imodels-v2 / access-control-v2 / webhooks-v2 / storage / users）
- 详细开发准则（工具生命周期/检查清单/AI 注册规约）：`luban-cad/CLAUDE.md`
- 内核/原生修改台账：`docs/ITWINJS_CORE_MODIFICATIONS.md`；上游同步史：`docs/UPSTREAM_SYNC.md`
- 宿主端口登记：`docs/PORTS.md`
- 私有仓规则入口（subordinate 于本总册）：各仓 `CLAUDE.md`；玄机几何内核文档见其私有仓 docs（不在公开仓展开）。

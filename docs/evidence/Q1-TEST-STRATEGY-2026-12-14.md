# Q1 测试策略（单元/契约/真栈，E0 草案，2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据；SP7）
> 状态：**Q1 工程侧交付（E0）；测试策略草案；非采纳/非签收；未执行任何测试**
> 关联 taskId：**Q-001**（`docs/superpowers/specs/phase1-task-registry.json:6909-6930`；`phase1Status:"listed"`；`gate:"S0-limited"`；`evidenceLevel:"E0/E1"`；验收逐字：「策略；E0–E4 分层与反 jsdom/mock 规则」；notes：「S0 允许模板；正式采纳/签收未完成；不宣称测试已执行。」）
> 证据等级：E0（治理/规则文档；非执行证据）
> 配套：[`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md`](./EVIDENCE-RECORD-TEMPLATE-2026-12-12.md)、[`TRUE-STACK-RUNBOOK-2026-12-12.md`](./TRUE-STACK-RUNBOOK-2026-12-12.md)、[`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md`](./Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md)、[`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md`](./Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md)

本文件是 Q-001 的首份**测试策略草案**（E0），把分散在证据模板、真栈执行手册、开发规则与
parity 状态定义中的分级/禁令/门/登记规则汇总为一份可评审文本。它**不是**正式采纳的测试
策略、**不是**任何测试/真栈/E2/E3 的执行结果，也不改变任何既有模板、RUNBOOK、CI 或 Gate。

---

## 1. 依据与范围

### 1.1 依据（只读，2026-12-14 树内）

| 文件 | 作用 | 引用要点 |
|---|---|---|
| `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` | E0–E3 记录模板（Proposed） | L3、L7、L18–26、L29–30、L34–35、L41–75、L198–207、L211–221、L225–238 |
| `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md` | 隔离栈/E2–E3 执行手册（Proposed） | L3–8、L17–18、L20–27、L31–41、L63–70、L74–104、L170–190、L210–246 |
| `docs/DEVELOPMENT-RULES.md` | 开发规则总册 | P1-06 L159–163；P1-07 L165–169；P1-09 L176–180；P1-13 L200–206 |
| `docs/parity/STATUS-DEFINITIONS.md` | parity 状态/术语定义（单一权威） | L20–29、L106–113（真栈 e2e 定义 L111–112） |
| `docs/architecture/AIRR-CATALOG-CROSS-2026-12-12.md` | E0–E4 证据级定义 | L80–91（E4 定义 L88） |
| `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` | 团队/门/独立性 | L80、L163、L199、L226、L252、L292 |
| `docs/architecture/AIRR-VOLUME-INDEX-2026-12-12.md` | 证据执行现状 | L57–58（「已执行 E0–E4 证据 | **0** | 全部为计划/目标」） |
| `docs/parity/README.md` | parity 口径 | L43（`covered`/`gap 0`/`catalog-only`/`strict` 不是 `supported`/`full`） |
| `.github/workflows/ci.yml` | 公开仓 CI 现状 | L12–13（不覆盖范围）、L25–49 触发 paths、L83–449 各 job |
| `scripts/verify-stack.ps1` / `scripts/release-gate.ps1` / `scripts/release-manifest.mjs` | 按需发布/验收门（均不在 CI 运行） | 见 §4 |
| `docs/RELEASE-CHECKLIST.md` | 发布操作真源 | L356–360 |

### 1.2 范围

- **本文覆盖**：E0–E4 分层口径的统一表述；反 jsdom/mock/StandaloneDb 规则；层级与门（CI 现状与按需门）；
  红测试/known-red 登记规则；独立性与签收规则；未执行与不宣称边界。
- **本文不覆盖**：具体用例/测试代码、CI 接线（属 Q-005 计划/后续实现）、证据记录 schema/台账（属 Q-006）、
  红测试逐条清单（属 X-009 登记册）。**不写产品代码、不改 `scripts/` 与 `.github/`、不改既有模板/RUNBOOK。**

### 1.3 基线事实（只读）

| 事实 | 值 | 来源 |
|---|---|---|
| 证据模板状态 | Proposed 模板；不是证据/验收记录/PASS-FAIL 结论；E4 不在模板范围 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:3-7` |
| 模板分级范围 | E0 / E1 / E2 / E3 四级 | 同上 `:18-23`、`:46` |
| E4 定义 | 工业/发布（发布产物/DR/HA/规模）；「本期多数不要求，不得伪造」 | `AIRR-CATALOG-CROSS-2026-12-12.md:88`（表 `:84-88`） |
| 真栈定义 | 真实 frontend + modeling-server + iModel + native 的 Playwright 测试，不是 jsdom | `STATUS-DEFINITIONS.md:111-112` |
| 真栈手册状态 | Proposed 执行手册；不是执行结果/证据/PASS 声明 | `TRUE-STACK-RUNBOOK-2026-12-12.md:3-8` |
| 公开 CI 覆盖 | 契约冻结/命名/契约包/账本新鲜度/feature-platform/运维脚本测试/hygiene(ci)/build/单测/tsc-lint；**不覆盖**真栈 e2e、发布镜像 e2e、backend 全量、native ctest | `.github/workflows/ci.yml:1-13`、`:83-241` |
| CI 触发 paths | 含 `scripts/**`、`docs/contracts/**`、`docs/parity/*` 等；**不含** `docs/evidence/**` | `.github/workflows/ci.yml:25-49`、`:52-76` |
| 无 evidence 校验/evidenceId 门 | `grep evidenceId scripts/ .github/` 仅命中 `scripts/parity/build-onshape-w0-queue.mjs:120`（OS-LIVE 队列文案）；无 schema/台账校验脚本 | 只读检索（2026-12-14）；`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:50-52`；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:149` |
| 证据登记台账 | 未建立（空骨架见 Q-006 文件 `q1-evidence-ledger.json`，entries 为空） | registry Q-006 notes `:7045`（「证据台账未建立」）；`docs/evidence/q1-evidence-ledger.json` |
| Q-001 状态 | `listed` / `S0-limited` / E0/E1 /「S0 允许模板；正式采纳/签收未完成；不宣称测试已执行。」 | `phase1-task-registry.json:6909-6930` |
| 独立 runner / 真栈资源 | 未排期 | registry Q-005 `:7021`、Q-007 `:7069`、X-009 `:6877` |

---

## 2. E0–E4 分层表

### 2.1 逐字引用（来源原文）

证据模板 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:18-23`（逐字）：

> 2. **E0/E1/E2/E3 分级**：
>    - E0：纯函数/契约/解析器/单元；
>    - E1：组件边界/StandaloneDb/契约冻结/生成物校验；
>    - E2：真实服务/iModel/IPC/native 的隔离真栈；
>    - E3：真实 UI/Agent/MCP 端到端。
>    E1 不能替代 E2/E3；jsdom/mock/StandaloneDb 不能替代 E2/E3。

证据模板 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:7`（逐字）：

> 不得预填 PASS、不得伪造 commit/hash、不得把模板当证据。E4（工业/发布）不在本模板范围。

`AIRR-CATALOG-CROSS-2026-12-12.md:84-88`（逐字，表行）：

> | E0 | 单元/纯契约/解析器 | shared 契约、jsdom 组件测试 |
> | E1 | 契约/组件/StandaloneDb | 组件边界；不能替代真栈 |
> | E2 | 真栈隔离（真实服务/iModel/IPC/native） | backend/native/editor artifact |
> | E3 | 端到端 UI/Agent/MCP 流程 | 用户可见能力 |
> | E4 | 工业/发布（发布产物/DR/HA/规模） | 本期多数不要求，不得伪造 |

`AIRR-CATALOG-CROSS-2026-12-12.md:90-91`（逐字）：

> > E1 StandaloneDb、jsdom、mock 不能替代 E2/E3；`supported` 必须附不可伪造的
> > E2/E3 真栈证据，且由 Q1/独立 runner 签收（P-12）。本目录未运行任何测试。

`STATUS-DEFINITIONS.md:111-112`（逐字）：

> - **真栈 e2e**：真实 frontend + modeling-server + iModel + native 的 Playwright
>   测试，不是 jsdom。

### 2.2 统一分层表（本文对上述来源的汇总表述，非新定义）

| 等级 | 定义（来源） | 典型工件/测试 | 边界/不可证明什么 |
|---|---|---|---|
| **E0** | 纯函数/契约/解析器/单元（模板 L19）；「单元/纯契约/解析器；shared 契约、jsdom 组件测试」（AIRR-CATALOG-CROSS L84） | 纯函数单测、shared 契约/parser 单测、jsdom 组件测试、治理/规则文档 | 不能证明组件边界/集成，更不能替代 E1/E2/E3 |
| **E1** | 组件边界/StandaloneDb/契约冻结/生成物校验（模板 L20）；「契约/组件/StandaloneDb；不能替代真栈」（L85） | StandaloneDb 集成、freeze/`--check`、生成物新鲜度、静态/只读扫描、CI 单测与契约门 | **不能替代 E2/E3**（模板 L23；L85） |
| **E2** | 真实服务/iModel/IPC/native 的隔离真栈（模板 L21）；「真栈隔离（真实服务/iModel/IPC/native）」（L86） | 隔离 compose project + 真实 Hub/MS/WA/Azurite/native 的 API/IPC/事务级 e2e | 须在独立 compose project/端口/卷/seed 中执行（模板 L220–221）；非隔离/source-mode/共享主栈不算正式 E2 |
| **E3** | 真实 UI/Agent/MCP 端到端（模板 L22）；「端到端 UI/Agent/MCP 流程」（L87）；「真实 frontend + modeling-server + iModel + native 的 Playwright 测试，不是 jsdom」（STATUS-DEFINITIONS L111–112） | 隔离栈上的 Playwright 真实 UI/Agent/MCP 全链 | 同 E2 隔离要求；须独立 runner 执行、QA/Q1 签收（模板 L24–26） |
| **E4** | 工业/发布（发布产物/DR/HA/规模）（AIRR-CATALOG-CROSS L88） | 发布产物/DR/HA/规模门（如 `release-gate.ps1`、`release-manifest.mjs`、`verify-stack.ps1`） | 「本期多数不要求，不得伪造」（L88）；**不在证据模板范围**（模板 L7），本文不改模板；E4 相关事实另见 Q-005 计划与 X-009 登记册 |

> 口径说明：
> 1. 证据等级只使用 E0–E4（定义见 `AIRR-CATALOG-CROSS-2026-12-12.md:84-88`）；缺省标 `not-evidenced`（性能类标 `TBD-BM`）。
> 2. `covered`、`gap 0`、`catalog-only`、`approx`、`strict` 均不是 `supported`/`full`（`docs/parity/README.md:43`）；
>    `supported/full` 必须可追溯到已签收的 E2/E3 记录（模板 L206–207）。
> 3. 本表不新增等级、不改写模板/STATUS-DEFINITIONS 原文；模板与 STATUS-DEFINITIONS 仍是各自的单一权威。

---

## 3. 反 jsdom/mock/StandaloneDb 规则

### 3.1 规则源（逐字引用）

- 模板 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:23`（逐字）：
  > E1 不能替代 E2/E3；jsdom/mock/StandaloneDb 不能替代 E2/E3。
- 模板 `:24-26`（逐字）：
  > 3. **E2/E3 独立性**：执行者为 Q1 或 Owner 指定的独立 runner（不得是实现
  >    该能力的 Owner）；签收者为 QA/Q1。实现 Owner 只能提供本地开发证据，
  >    **不能自证 E2/E3**。
- RUNBOOK `TRUE-STACK-RUNBOOK-2026-12-12.md:17-18`（逐字）：
  > **适用**：E2（隔离真栈：真实 Hub/iModel/IPC/native/服务）与 E3（Playwright
  > 真实 UI 全链）。E1 StandaloneDb、E0 单测不适用本手册，也不能替代 E2/E3。
- RUNBOOK `:20-27`（逐字）：
  > **禁止**：
  >
  > - 用主栈 `tiangong-kaiwu` 或其数据卷、user、briefcase 做 E2/E3；
  > - 用 jsdom/单测/mock/StandaloneDb 冒充 E2/E3；
  > - 用 mock native/Hub 证明 native/Hub 能力；
  > - 静默跳过红测试、重跑直到绿、放宽断言；
  > - 在公共仓写私有源码路径/native 构建证据/密钥/客户数据；
  > - 翻转任何 default off、发布、宣称能力 `supported`/`full` 或 Gate 变化。
- `DEVELOPMENT-RULES.md:159-163`（P1-06，逐字）：
  > ### P1-06 测试证据等级
  >
  > - 四级：纯单元 / StandaloneDb 集成 / 真栈 e2e / 视觉性能。
  > - 任何触碰 iModel、RPC、native、schema、工具事务的改动必须有真栈证据；禁止 jsdom-only 宣称。
  > - Bug 修复先写失败测试；性能/视觉变更必须有基线。
- `STATUS-DEFINITIONS.md:111-112`（逐字）：
  > - **真栈 e2e**：真实 frontend + modeling-server + iModel + native 的 Playwright
  >   测试，不是 jsdom。
- 模板 `:206-207`（逐字）：
  > - 任何“supported/full”声明必须能追溯到一条已签收的 E2/E3 记录；E0/E1
  >   只能支撑契约/组件级结论。

### 3.2 执行规则（本文汇总；不改变来源）

| # | 规则 | 来源 |
|---:|---|---|
| R1 | jsdom / 单测 / mock / StandaloneDb **不能**替代 E2/E3；E1 不能替代 E2/E3 | 模板 L23；RUNBOOK L18；AIRR-CATALOG-CROSS L90–91 |
| R2 | 用 mock native/Hub 证明 native/Hub 能力无效 | RUNBOOK L24 |
| R3 | 任何触碰 iModel、RPC、native、schema、工具事务的改动必须有真栈证据；禁止 jsdom-only 宣称 | DEVELOPMENT-RULES P1-06 L162 |
| R4 | E2/E3 必须是真实 frontend + modeling-server + iModel + native 的 Playwright 测试，不是 jsdom；且必须在独立 compose project/端口/卷/seed 中执行（`workers=1`、`retries=0`、`fullyParallel=false`、显式 Azurite endpoint） | STATUS-DEFINITIONS L111–112；模板 L220–221；RUNBOOK L63–70、L74–104 |
| R5 | 不得用主栈 `tiangong-kaiwu` 或其数据卷/user/briefcase 做 E2/E3 | RUNBOOK L22、L80–92 |
| R6 | 局部 smoke 不得宣称全绿；未执行写“未执行”；不得伪造计数/签名/digest | `SLOT-Q1.md:47`；模板 L36–37 |
| R7 | 不得静默跳过红测试、重跑直到绿、放宽断言；不得写“基本通过” | RUNBOOK L25；模板 L29–30、L67 |
| R8 | 实现 Owner 的自测/本地日志只能作为开发证据，不能自证 E2/E3 | 模板 L24–26、L215–216；PROJECT-TEAM-ASSIGNMENT L199、L226 |
| R9 | 本策略本身是 E0 草案：不能证明任何测试已执行，也不把 E0/E1 文档当成证据 | 模板 L3、L7；本文头部 |

**适用判定**：当一个改动触碰 iModel/RPC/native/schema/工具事务（P1-06 L162）时，E1 级单测/
契约/StandaloneDb 只能作为前置门槛，**不能**用于关闭 E2/E3；必须有隔离真栈 E2/E3（或显式写
“未执行”并登记风险）。涉及 UI/Agent/MCP 的端到端断言同样不能用 jsdom 组件测试替代 E3。

---

## 4. 层级与门

### 4.1 当前公开 CI（`.github/workflows/ci.yml`）覆盖与不覆盖

`ci.yml` 头部 `:12-13` 逐字：

> **不覆盖**：真栈 e2e（需 docker 栈 + MS + 浏览器，归 verify-stack /
> 发布 checklist）、发布镜像 e2e、backend 全量、native ctest（需 self-hosted）。

| Job / 门（`ci.yml`） | 行号 | 覆盖层级 | 说明 |
|---|---|---|---|
| `unit`（Unit / Typecheck / Lint） | L83–241 | E0/E1 + 契约门 | 契约冻结 L123–127、modeling freeze L129–132、rpc-validator freeze L134–139、C0 v1 freeze L141–146、naming allowlist L147–148、contract-bundle(ci) L150–154、capability ledger 新鲜度 L156–161、feature-platform 一致性 L163–168、运维脚本 `node:test` L170–191、release hygiene(ci) L193–198、first-party + web build L200–213、CI test coverage guard L215–221、单测 L223–232、tsc/lint L234–241 |
| `map-parity` | L243–268 | E0/E1 结构门 | MAP harness L258–259、registry/page-map 结构 L264–265、map-parity tests L267–268 |
| `map-reconciliation`（非阻断） | L270–296 | 对账目标 | `continue-on-error: true`（L276）；预期 `UNRECONCILED`，上传 `map-reconciliation.json`（L289–296） |
| `bff` | L298–328 | E0/E1 | BFF typecheck + 单测 |
| `deploy-scaffolds` | L330–449 | E0/E1 静态 | compose profile / k8s 渲染与安全姿态断言；不启动/不拉取 |

**CI 不覆盖（事实）**：

- **不在 CI**：隔离真栈 e2e、发布镜像 e2e、backend 全量、native ctest（`ci.yml:12-13`；`RELEASE-CHECKLIST.md:356-360`）。
- **不在 CI**：`scripts/verify-stack.ps1`、`scripts/release-gate.ps1`、`scripts/release-manifest.mjs`
  为按需/发布门脚本，`ci.yml` 只有 `check-release-hygiene.mjs --mode ci`（L193–198），不运行上述三者。
- **不在 CI**：证据台账/schema/evidenceId 校验（无脚本；`grep evidenceId scripts/ .github/` 仅命中
  `scripts/parity/build-onshape-w0-queue.mjs:120` 的私有队列文案）。
- **触发 paths** 不含 `docs/evidence/**`（`ci.yml:25-49`、`:52-76`），因此仅改 `docs/evidence/` 不会触发公开 CI。

### 4.2 按需门（非 CI）

| 脚本 | 作用（事实） | 是否在 CI | 来源 |
|---|---|---|---|
| `scripts/verify-stack.ps1` | 全栈验收：health → 登录/数据链 → WS cookie 握手 → native dev-build 横幅 → web 镜像陈旧 → hub 挂载/陈旧 → web/MS Feature RPC 契约（默认 `-ContractGateMode Release` fail-closed）；Step A–G 与汇总/退出码 | 否（`ci.yml:12-13`） | `verify-stack.ps1:1-55`、`:206-829` |
| `scripts/release-gate.ps1` | 发布门：release hygiene（`--mode release`）→ 产物 SHA256/provenance → manifest verify/verify-files → release profile 镜像解析预检 → `verify-stack.ps1 -ContractGateMode Release`；exit 0/1 | 否（CI 不调用） | `release-gate.ps1:1-29`、`:296-311` |
| `scripts/release-manifest.mjs` | manifest builder/validator；**「is NOT the release gate」**（L5–6）；`verify-files` 重算 `nativeProvenance`/`artifacts[]`/`evidence[]` 实际字节（L35–40）；exit codes 0/1/2 | 否 | `release-manifest.mjs:5-51` |
| `scripts/e2e-*.ps1`（本地编排） | 本地 e2e runner（非隔离/非 CI）；隔离真栈规格见 RUNBOOK 与 Q-005 计划 | 否 | `scripts/e2e-*.ps1`（目录清单）；`TRUE-STACK-RUNBOOK-2026-12-12.md:170-190` |

### 4.3 层级门（本文汇总）

| 层级 | 入口门（最低） | 谁执行 | 当前状态 |
|---|---|---|---|
| E0 | 公开 CI `unit`/`bff`/`map-parity` 等可覆盖部分；纯函数/契约测试 | 实现者本地 + CI | CI 已定义（`ci.yml`）；本次**未运行** |
| E1 | 契约冻结/生成物 `--check`/StandaloneDb/静态只读扫描等，由 CI unit job 或专职脚本覆盖部分 | 实现者本地 + CI（只读部分） | 已定义；本次**未运行** |
| E2 | 隔离真栈（独立 compose project/端口/卷/seed/显式 Azurite endpoint，`workers=1/retries=0/fullyParallel=false`） | Q1 或 Owner 指定的独立 runner；QA/Q1 签收 | **未执行**；runner 规格/Q-005 计划未接线；独立 runner/资源未排期 |
| E3 | 隔离真栈上的真实 UI/Agent/MCP 端到端（Playwright） | 同上 | **未执行** |
| E4 | 发布门（release hygiene/manifest/verify-stack Release/产物 provenance 等） | Release owner + 发布环境 | 未执行/大量 debt（`RELEASE-CHECKLIST.md:149-181`）；非本策略范围正文 |

> 层级门不改变 Gate：本文件只登记规则；CI 门提案（真栈 e2e/证据校验）见
> `Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md`（未接线）；CI/证据强制工具**待实现**
> （见 `Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md` §8）。

---

## 5. 红测试 / known-red 登记规则

### 5.1 规则源（逐字）

- 模板 `:29-30`（逐字）：
  > 5. **红即红**：失败/跳过/阻塞必须登记 `redTestIds` 与原因；不得用 skip/
  >    重跑/放宽断言把门变绿；不得写“基本通过”。
- 模板 `:65`（逐字）：
  > | `redTestIds` | 是 | 失败/跳过/阻塞测试 ID；无则显式 `none`；不得留空 |
- 模板 `:67`（逐字）：
  > | `result` | 是 | `PASS` / `FAIL` / `BLOCKED`；不得写“基本通过” |
- 模板 `:204`（逐字）：
  > - `result=FAIL/BLOCKED` 必须附红测试 ID、错误码/日志与阻塞原因；不得隐藏。
- RUNBOOK `:25`（逐字）：
  > - 静默跳过红测试、重跑直到绿、放宽断言；
- RUNBOOK `:210-219`（失败处理，逐字节选）：
  > 1. **立即停止**本任务后续步骤，保留现场（容器/卷/日志/trace/截图）。
  > 2. 记录 `result=FAIL` 或 `BLOCKED`，附 `redTestIds`、错误码、复现步骤、
  >    时间窗、环境。
  > 3. 不得用 skip/改断言/重跑至绿；修复后以**新 evidenceId** 重跑。
  > 4. 不得删除失败日志；不得覆盖旧记录。
- `RELEASE-CHECKLIST.md:272-274`（逐字）：
  > `totals.expectedFailures`（已满足的 `test.fail()` 登记 known-red）单独计数，
  > 必须逐项复核并确认仍在 waiver/backlog 内；不得把其当作普通通过。基线作为
  > 发布资产归档，禁止手工改数字。

### 5.2 登记规则（汇总）

1. **红即红**：失败/跳过/阻塞必须登记 `redTestIds`（测试 ID）与原因；`redTestIds` 无则显式
   `["none"]`，**不得留空**（模板 L65）。
2. **不得洗绿**：禁止 skip/grepInvert/放宽断言/重跑至绿；禁止写“基本通过”（模板 L29–30、L67；
   RUNBOOK L25、L214）。
3. **FAIL/BLOCKED 记录**必须附红测试 ID、错误码/日志、阻塞原因（模板 L204）；失败现场
   保留、不得删除失败日志/覆盖旧记录（RUNBOOK L212–218）。
4. **修复后重跑用新 `evidenceId`**（RUNBOOK L215）；旧记录保留（append-only，模板 L34–35）。
5. **known-red 必须显式**：`test.fail()`/已知红单独计数，不得当普通通过（`RELEASE-CHECKLIST.md:272-274`）；
   在证据记录 `limitations` 中披露（模板 L73）。
6. **只登记、不新造、不宣称修复**：known-red 清单以既有登记为准并逐条带出处（X-009 登记册 §4）；
   本策略不新增/关闭任何红测试，不改变能力状态。

> 现有 known-red 散见：`KNOWN-ISSUES-2026-12-13.md:7-20`（KI-2026-12-13-01，OPEN）、
> 三份 R1 AIRR §7 known-red 表（R1-2 `:967-981`、R1-3 `:816-826`、R1-4 `:1039-1051`）、
> `docs/dispatch/2026-12-14/README.md:45`（feature-manifest 6/39 fail）。逐条转录见
> [`Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md`](./Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md) §4。

---

## 6. 独立性与签收

### 6.1 规则源（逐字）

- 模板 `:24-26`：
  > 3. **E2/E3 独立性**：执行者为 Q1 或 Owner 指定的独立 runner（不得是实现
  >    该能力的 Owner）；签收者为 QA/Q1。实现 Owner 只能提供本地开发证据，
  >    **不能自证 E2/E3**。
- 模板 `:213-221`（逐字节选）：
  > - **执行者**：Q1 或 Owner 指定的独立 runner；不得是实现该能力的 Owner。
  > - **签收者**：QA/Q1；签收状态 `PASS`/`FAIL`/`BLOCKED`。
  > - **不可自证**：实现 Owner 的本地日志/截图只能作为开发证据，不能替代
  >   E2/E3。
  > - **不可伪造**：commit/hash/digest/日志/trace 必须与执行时点一致；事后
  >   补写视为无效。
  > - **红测试**：失败/跳过/阻塞必须登记；不得用 skip 或改断言让门变绿。
  > - **隔离**：E2/E3 必须在独立 compose project/端口/卷/seed 中执行；
  >   `workers=1`、`retries=0`；不共享 user/briefcase；显式 Azurite endpoint。
- `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md:199`（逐字）：
  > | **Q1** | SP7 | Q-C1 | … | 18 | L0–L21 | 独立 QA/证据；实现者不得自证 |
- 同文件 `:226`（逐字）：
  > 5. **E2/E3 独立签收**：实现者不能自证；真栈 e2e 由 Q1/独立 runner 执行；`covered`、`gap 0`、`catalog-only` 不等于 `supported`/`full`。
- 同文件 `:252`（逐字）：
  > | **VS-QA** | 独立 E2/E3/evidenceId/red tests/签收 | Q1 | 每个 gate 交付 | 独立签收；实现者不自证 |
- 同文件 `:292`（逐字）：
  > - **VS-QA 不被实现包自证**：每个 gate 的 E2/E3 由 Q1/独立 runner 执行并签收。
- RUNBOOK `:39-41`（开工前置，逐字）：
  > - [ ] Q-001 测试策略与 Q-006 证据登记规则已批准/登记；Q-005/Q-007 的编排
  >       资源已排期。
  > - [ ] E2/E3 由 Q1 或独立 runner 执行、QA 签收；实现 Owner 不自证。

### 6.2 角色与状态

| 角色 | 职责 | 边界 |
|---|---|---|
| 实现 Owner / 实现子代理 | 实现 + 本地开发证据（可提供，不签收） | **不能自证 E2/E3**；只能提供本地开发证据（模板 L24–26） |
| 独立 runner（Q1 或 Owner 指定） | 在隔离栈执行 E2/E3、采集证据 | 不得是实现该能力的 Owner（模板 L24–25） |
| 签收者 QA/Q1 | 复核并签收 `PASS`/`FAIL`/`BLOCKED` | Q1 签收是**过程角色**，不等于 Owner/CCB/ARB/Legal 签字（`SLOT-Q1.md:42`「Gate 建议包不等于 Owner/CCB 签字」；根 `CLAUDE.md`「不得代替 Owner/CCB/ARB/Legal 签字」） |
| Owner/CCB/ARB/Legal/Release owner | 授权/签批/发布门 | 本文件不代替、不伪造任何签字 |

**当前状态（2026-12-14 事实）**：
- RUNBOOK 开工前置（L35–41）**未满足**：Q-001 策略未采纳（本文件草案）；Q-006 规则为 proposed；
  Q-005/Q-007 编排资源**未排期**（registry `:7021`、`:7069`、`:6877`）。
- 无任何 E2/E3 签收；无 evidenceId 登记；`docs/evidence/q1-evidence-ledger.json` entries 为空；
  `A0-SLOT-HANDOVER-INDEX-2026-12-14.md:140`（「QA 独立签收未做」）。

---

## 7. 未执行清单（如实）

1. **未执行任何测试/构建**：未运行单测、契约测试、StandaloneDb、e2e、`verify-stack.ps1`、
   `release-gate.ps1`、`release-manifest.mjs`、`ci.yml` 中任何 job。
2. **未执行 E2/E3**：未启动 Docker、未起真栈、未运行隔离 runner；无任何 PASS/FAIL 结果。
3. **未采纳/未签收**：本策略是 E0 草案；未获 Owner/模块 owner 采纳或签收；Q-001 仍 `listed`。
4. **未实现门/校验器**：未接 CI 真栈门；未实现证据 schema/台账校验器；未改 `scripts/`、`.github/`。
5. **未修改**：未改产品代码/测试/模板/RUNBOOK/既有文档；未运行 git；未 commit/push。
6. **未排期**：独立 runner、真栈资源未排期；本文件不写排期承诺/日期/人名。

---

## 8. 不宣称清单

- 不宣称本测试策略已批准、已采纳、已签收或成为正式生效规则；不宣称 Q-001 已完成。
- 不宣称任何测试、构建、StandaloneDb、真栈、E2/E3 或 E0–E4 证据已执行或通过；不写任何 PASS/计数。
- 不宣称 E1/StandaloneDb/jsdom/mock 可替代 E2/E3；不宣称 `covered`/`gap 0`/`catalog-only` 等于
  `supported`/`full`。
- 不宣称公开 CI 已覆盖真栈 e2e 或证据校验；不宣称已有独立 runner 排期或 QA 签收。
- 不宣称任何能力 `supported`/`full`、`full=0` 有变化；不宣称 Gate/Stage/Release 变化。
- 不包含私有源码、私有路径、密钥、native 构建证据、客户数据或人名。

---

## 9. 关联任务与验收对照（Q-001）

> registry `phase1-task-registry.json:6909-6930`：title「测试策略（单元/契约/真栈）」；
> `dependencies:"—"`；`acceptance:"策略；E0–E4 分层与反 jsdom/mock 规则"`；`evidenceLevel:"E0/E1"`；
> `phase1Status:"listed"`；`gate:"S0-limited"`；notes「S0 允许模板；正式采纳/签收未完成；不宣称测试已执行。」

| 验收点（registry 原文） | 本文对应章节 | 结论 |
|---|---|---|
| 「策略」 | §1–§6（依据/范围/分层/反 mock 规则/层级与门/红测试/独立性） | **已登记草案（E0）**；未采纳/未签收 |
| 「E0–E4 分层与反 jsdom/mock 规则」 | §2（逐字引模板 L18–23、AIRR-CATALOG-CROSS L84–88、STATUS-DEFINITIONS L111–112）；§3（逐字引模板 L23、RUNBOOK L18–27、P1-06 L159–163） | **已登记（规则）**；未执行任何测试 |
| notes「S0 允许模板；正式采纳/签收未完成；不宣称测试已执行。」 | 头部状态；§7 未执行清单；§8 不宣称清单 | 满足（未宣称采纳/签收/执行） |
| 关联：Q-006（证据规则）、Q-005（CI 门计划）、X-009（登记册） | [`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md`](./Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md)、[`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md`](./Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md)、[`Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md`](./Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md) | 已登记（均为 E0 草案/计划） |

# Q1 真栈 e2e / CI 门计划（Q-005，E0 草案，2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据；SP7）
> 状态：**Q1 工程侧交付（E0）；CI 门与隔离真栈 runner 规格草案；未接线；非执行证据/非签收/非发布**
> 关联 taskId：**Q-005**（`docs/superpowers/specs/phase1-task-registry.json:7005-7026`；`phase1Status:"listed-blocked"`；`gate:"S4/G3+"`；`evidenceLevel:"E2/E3"`；验收逐字：「CI 门；隔离真栈 e2e；独立 runner 签收」；notes：「阻塞：真栈资源/独立 runner 未排期；实现 Owner 不能自证；E2/E3 未执行。」）
> 证据等级：E0（计划/规则文档；无执行证据）
> 配套：[`TRUE-STACK-RUNBOOK-2026-12-12.md`](./TRUE-STACK-RUNBOOK-2026-12-12.md)、[`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md`](./EVIDENCE-RECORD-TEMPLATE-2026-12-12.md)、[`Q1-TEST-STRATEGY-2026-12-14.md`](./Q1-TEST-STRATEGY-2026-12-14.md)、[`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md`](./Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md)、[`Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md`](./Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md)

本文件登记 Q-005 的**计划与提案**：现有 CI/脚本门覆盖清单（带 file:line）、隔离真栈 e2e runner 规格、
未来 CI 门提案（**未接线**）、独立 runner/资源现状（**未排期**）与阻塞项。它**不是** CI 接线、
**不是**任何 e2e/真栈执行结果、**不是** PASS/签收。

---

## 1. 依据与范围

### 1.1 依据（只读，2026-12-14 树内）

| 文件 | 作用 | 引用要点 |
|---|---|---|
| `.github/workflows/ci.yml` | 唯一公开 CI workflow（5 个 job） | L1–13、L25–76、L83–449 |
| `scripts/verify-stack.ps1` | 全栈验收脚本（按需，不在 CI） | L1–55、L206–829 |
| `scripts/release-gate.ps1` | 发布门脚本（按需，不在 CI） | L1–29、L291–311 |
| `scripts/release-manifest.mjs` | manifest builder/validator（非 release gate） | L5–6、L35–51 |
| `docs/RELEASE-CHECKLIST.md` | 发布操作真源 | L19–36、L87–94、L149–181、L256–289、L291–313、L356–360 |
| `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md` | 隔离栈/E2–E3 手册（Proposed） | L3–8、L31–41、L74–104、L110–206、L210–246 |
| `docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md` | S4/S5 门禁矩阵 | L3、L11–17、L19–33 |
| `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md` | S5 前置账本 | L28–29、L40–45 |
| `docs/evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md`、`S4B-PRODUCT-E2/E3-2026-12-13.md`、`S5-SEED-PILOT-E2E-2026-12-13.md`、`S5-BATCH1-E2E-2026-12-13.md`、`RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md` | 既有 E2/E3 记录（非隔离/非独立 QA） | 见 §2 事实表 |
| `docs/evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md` | VS-0 真栈 preflight BLOCKED | 头部与 §1 |
| `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` | 角色/独立性 | L199、L226、L252、L292 |
| `docs/architecture/A0-SLOT-HANDOVER-INDEX-2026-12-14.md` | A0 交接/阻塞登记 | L140、L149 |
| `docs/dispatch/2026-12-14/SLOT-Q1.md` | Q1 边界/前置 | L40–48、L52 |

### 1.2 范围

- **覆盖**：CI 门清单（覆盖/不覆盖 + file:line）；隔离真栈 e2e runner 规格（计划）；CI 门提案（未接线）；
  独立 runner/资源/角色前置（未排期）；阻塞；未执行与不宣称；Q-005 验收对照。
- **不覆盖/不做**：不改 `.github/workflows/`、`scripts/`；不写产品代码；不执行/启动任何 Docker 栈、
  MS、浏览器或测试；不写排期承诺/日期/人名。

### 1.3 基线事实（只读）

| 事实 | 值 | 来源 |
|---|---|---|
| 公开 CI workflow 数量 | 1（`.github/workflows/ci.yml`） | `.github/workflows/` 目录清单 |
| CI jobs（5） | `unit` L83–241；`map-parity` L243–268；`map-reconciliation` L270–296（`continue-on-error: true` L276）；`bff` L298–328；`deploy-scaffolds` L330–449 | `.github/workflows/ci.yml` |
| CI 不覆盖 | **真栈 e2e（需 docker 栈 + MS + 浏览器，归 verify-stack / 发布 checklist）、发布镜像 e2e、backend 全量、native ctest（需 self-hosted）** | `.github/workflows/ci.yml:12-13`；`RELEASE-CHECKLIST.md:356-360` |
| CI 触发 paths | PR L25–49 / push L52–76；**不含 `docs/evidence/**`** | `.github/workflows/ci.yml:25-76` |
| CI 证据/evidenceId 校验 | 无（`grep evidenceId scripts/ .github/` 仅命中 `scripts/parity/build-onshape-w0-queue.mjs:120`） | 只读检索；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:149` |
| `verify-stack.ps1` | 全栈验收（health→登录→数据链→WS cookie 握手→native dev-build 横幅→web 镜像陈旧→hub 挂载/陈旧→web/MS Feature RPC 契约）；默认 `-ContractGateMode Release` fail-closed；exit 0/1 | `scripts/verify-stack.ps1:1-55`、`:806-829`；不在 CI |
| `release-gate.ps1` | release hygiene（`--mode release`）→产物 SHA256/provenance→manifest verify/verify-files→release profile 镜像解析预检→`verify-stack.ps1 -ContractGateMode Release`；exit 0/1 | `scripts/release-gate.ps1:1-29`、`:291-311`；不在 CI |
| `release-manifest.mjs` | **NOT the release gate**；`verify-files` 重算实际文件字节（`nativeProvenance`/`artifacts[]`/`evidence[]`）；exit 0/1/2 | `scripts/release-manifest.mjs:5-6`、`:35-51` |
| 发布前真栈 e2e | 手工步骤（§4，需干净限流窗口）；`e2e-baseline.mjs` 生成确定性基线；`expectedFailures`（known-red）单独计数 | `RELEASE-CHECKLIST.md:256-289` |
| 隔离真栈手册 | Proposed；开工前置（授权、AIRR、Q-001/Q-006 批准/登记、Q-005/Q-007 资源排期、独立 runner/QA）**未满足** | `TRUE-STACK-RUNBOOK-2026-12-12.md:3-8`、`:31-41` |
| S5 前置 | 11 项：MET=0；PARTIAL=3；NOT MET=6；DRAFT=1；DRAFT-IN-PROGRESS=1；S5=BLOCKED | `S5-PREREQ-LEDGER-2026-12-13.md:28-29` |
| 已有 E2/E3 记录 | 均为 source-mode / 本地 candidate artifact-layout / 既有 release 栈代理，**非隔离 compose/fresh DB、非独立 QA、非 release artifact-mode**（详见 §2.2） | 各证据文档头部/边界 |
| 独立 runner / 真栈资源 | **未排期** | registry Q-005 `:7021`、Q-007 `:7069`、X-009 `:6877` |

---

## 2. 现状基线（CI 门 / 真栈证据）

### 2.1 现有自动化门（覆盖/不覆盖）

| 门 | 覆盖 | 不覆盖 | 位置 |
|---|---|---|---|
| 契约冻结（Feature/RPC） | Feature RPC/`LubanRpcInterface` `interfaceVersion` 与导出表面 token 流哈希（漂移即失败） | 运行时契约兼容、真栈 | `ci.yml:123-127`（`scripts/check-contract-freeze.mjs`） |
| Modeling contract freeze | additive modeling surface | RPC/backend/release 变更授权 | `ci.yml:129-132` |
| RPC validator freeze | `shared/src/rpc/v2-fields.ts` 整模块 token 冻结 | 导出声明之外（由 contract-freeze 覆盖） | `ci.yml:134-139` |
| C0 v1 freeze | v1 草图实体/约束/FeatureOp kinds 等机械冻结；只读，CI 不跑 `--update` | 真栈 | `ci.yml:141-146` |
| P0-11 naming allowlist | AST/JSON/paths only-decrease | — | `ci.yml:147-148` |
| Contract bundle | semver/Feature+legacy RPC 版本+哈希/IPC/建模哈希等；`--mode ci` fail-closed | 真栈 | `ci.yml:150-154` |
| Capability ledger freshness | 重生成并比对已提交账本（只读；生成器是 updater，CI 不运行） | evidenceId、E2/E3 独立性、升级批准（`A0-PAR-005…:93`） | `ci.yml:156-161` |
| Feature-platform consistency | Feature Manifest 投影 vs 账本/registry 交叉校验；exit 1 drift / exit 2 缺失 | 逐行证据质量/批准 | `ci.yml:163-168` |
| 运维脚本 `node:test` | scripts 测试（release-manifest/release-evidence/e2e-baseline/hygiene/DR/bench 等） | 真栈 | `ci.yml:170-191` |
| Release hygiene（ci 模式） | local/ci waiver 下的镜像 pin/构建脚本/契约/manifest/默认密钥审计 | `release` 模式（忽略 waiver）不在 CI | `ci.yml:193-198` |
| Build first-party + web 生产 build | shared→editor-common/editor-backend/editor-frontend→viewer→web 顺序构建 | 真栈 e2e | `ci.yml:200-213` |
| CI test coverage guard | 防止 filter 静默 exit 0（缺 test script/文件 fail-closed） | 真栈 | `ci.yml:215-221` |
| 单测 | shared/editor-backend/editor-frontend/viewer/web | 真栈/e2e | `ci.yml:223-232` |
| Typecheck / Lint | shared/editor-frontend/viewer lint；web `tsc --noEmit` + lint | — | `ci.yml:234-241` |
| BFF typecheck/单测 | `services/bff` | 真栈 | `ci.yml:298-328` |
| MAP harness / registry 结构 | registry schema/needs-review/page-map/153/122 公式（fail-closed）；MAP parity tests | 对账目标（`map-reconciliation` `continue-on-error`） | `ci.yml:243-268`、`:270-296` |
| Deploy scaffolds | compose 默认/container profile 与 k8s 渲染的安全姿态断言（离线语法校验，不启动） | 运行时/真栈 | `ci.yml:330-449` |
| `verify-stack.ps1`（按需） | health→登录/数据链→WS 握手→native 横幅→镜像/挂载→Step G 契约（默认 Release fail-closed） | 不入 CI；不覆盖特性/几何语义（见 RUNBOOK `:160-161`） | `verify-stack.ps1:1-55`、`:206-829` |
| `release-gate.ps1`（按需） | release hygiene + 产物 digest/provenance + manifest verify/verify-files + release profile 预检 + verify-stack | 不入 CI；不联网核对 registry digest/SBOM 语义/验签（见脚本头 L25–27） | `release-gate.ps1:1-29`、`:291-311` |
| `release-manifest.mjs`（按需） | manifest 结构/策略/文件字节（`verify-files`）；`verify-runtime` 单次无认证 GET | 非 release gate；不验 registry digest/SBOM 语义/签名（L35–40） | `release-manifest.mjs:5-51` |
| **缺失（事实）** | 隔离真栈 e2e job、证据 schema/台账校验、evidenceId 检查、独立 runner 编排 | — | `ci.yml:12-13`；只读检索 |

### 2.2 已有 E2/E3 类记录的口径（事实转录；均非正式门证据）

| 记录 | 记录自述结果 | 环境口径（限定） | 独立 QA 签收 | 来源 |
|---|---|---|---|---|
| `S4F-TRUE-STACK-E2-RPC-2026-12-12.md` | source-mode E2 v2 RPC 2/2、E3 create/extrude 2/2、mirror 正例；candidate artifact-layout (local, non-release) E2/E3/mirror/零写负例/output 矩阵 | source-mode / 本地 candidate artifact-layout；既有 release 栈代理；**非 release artifact-mode** | 无（人类 QA 未完成） | 头部 L3–10；`S4-S5-GATE-MATRIX` L27–33 |
| `S4B-TESTONLY-E2-PLANNERS-2026-12-13.md` | E2 test-only 规划器集成 2 passed/20.0s | 既有 release 栈代理 + candidate MS；**非隔离栈/fresh DB**；gates operator 声明 | 无（非产品 E2/UI） | 头部；`S4-S5-GATE-MATRIX` L12 |
| `S4B-PRODUCT-E2-2026-12-13.md` / `S4B-PRODUCT-E3-2026-12-13.md` | 产品 E2 2 passed/49.8s；产品 E3（output ON）2 passed/37.3s；1.94 local candidate artifact-layout 复跑 | release Hub/WA/Azurite 代理 + 配对 1.93 source-mode MS；**非隔离 compose/fresh DB、非 artifact-mode** | 无（非独立 QA；live/QA 未签收） | 头部；`S4-S5-GATE-MATRIX` L12 |
| `S5-SEED-PILOT-E2E-2026-12-13.md` | pilot 2 passed/1.1m（1/111 spec）；0 V1 草图写 | 仅 Vite 隔离；Hub/WA/Azurite 为既有 release stack；candidate MS；**单次运行、工作树未提交、非独立 runner** | 无 | 头部 L3–5；§3 L62–70；§6 L141–145 |
| `S5-BATCH1-E2E-2026-12-13.md` | Batch1 7 passed/6.0m（5 spec/6 测试） | 1.94 candidate artifact；既有 release stack 代理；**非隔离 compose/fresh DB、非 release/tag/manifest/QA** | 无 | 头部 L3–5；§5 L58–74 |
| `RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md` | verify-stack 16/17 通过 1 WARN exit 0；发布镜像 UI smoke 2 passed/1.6m | artifact MS（1.95.0 发布 tgz）+ 发布 web 镜像；**不是全量 e2e** | **未执行独立 QA 签收** | 头部 L3–4；L45–58；L61–74；§7 L89–95 |
| `VS-0-BASELINE-BLOCKED-2026-12-12.md` | BLOCKED preflight；未执行 true-stack E2/E3 | — | 无 | 头部；§1 |

> 以上均为**他人记录的事实转录**，不构成隔离真栈 E2/E3 或本计划已执行；不写 PASS 计数为本文结果。

---

## 3. 隔离真栈 e2e runner 规格（计划；未实现/未执行）

> 规格以 `TRUE-STACK-RUNBOOK-2026-12-12.md` 为源；本文不新增第二套隔离规则。所有命令/步骤**未执行**。

### 3.1 隔离单元与前置输入

| 项 | 规格 | 来源 |
|---|---|---|
| compose project | 每任务独立，命名如 `s0-<task>-<YYYYMMDDHHmm>`；用 `-p <project>` 覆盖；**不得**使用顶层 `name: tiangong-kaiwu` 主栈 | RUNBOOK L80、L82、L90–92 |
| env | 独立 `--env-file <isolated.env>`；不复用主 `.env` | RUNBOOK L81 |
| 端口 | 独立宿主端口（`docs/PORTS.md` 53xx/54xx 段）；不与主栈 5300/5301/5400/5401/5402/5403/10500–10502 冲突 | RUNBOOK L83、L96–104 |
| 卷/网络/Azurite | project-scoped 独立卷；独立 stack 网络；显式 `E2E_AZURITE_ENDPOINT`（非默认 `127.0.0.1:10500` 时必须显式，否则 e2e fail-closed）；不得回落 live Azurite | RUNBOOK L65–66、L84–85 |
| 数据/seed | 固定 seed、独立 Hub DB/对象存储；不共享 user/briefcase；无生产/用户数据 | RUNBOOK L58、L86；模板 L60 |
| MS | 宿主进程（隔离端口，产物模式）；不与主栈 MS 共用 briefcase/cache | RUNBOOK L87 |
| 浏览器/并发 | `workers=1`、`retries=0`、`fullyParallel=false`（须在证据中记录） | RUNBOOK L68–70、L88；模板 L61 |
| 授权/治理前置 | Owner 授权；对应 AIRR/ADR 按 P0-04 批准；**Q-001 测试策略与 Q-006 证据登记规则已批准/登记；Q-005/Q-007 编排资源已排期**；E2/E3 由 Q1/独立 runner 执行、QA 签收 | RUNBOOK L35–41（**现状未满足**） |
| 输入冻结（先记录后执行） | 公共仓 commit SHA + `worktreeDirty`（E2/E3 源码 dirty=false）；`contract-bundle.json` SHA-256 + source commit/dirty + RPC `interfaceVersion`；contract/modeling/rpc-validator freeze SHA-256；backend/MS 产物 tag/commit/digest/provenance；native addon SHA-256 + `interfaceVersion/opCount` + 握手；前端构建 shared→editor→viewer→web；镜像 digest（不使用 latest）；空库/固定 seed | RUNBOOK L45–59 |
| artifact-mode | 使用发布产物 tgz/镜像 digest/provenance（非 source-mode）；`verify-stack` Step G 默认 `-ContractGateMode Release` fail-closed | RUNBOOK L50–58；`RELEASE-CHECKLIST.md:87-94`、`:291-313`；`verify-stack.ps1:12-15` |

### 3.2 执行流程（RUNBOOK 源；全部未执行）

1. **前置快照（只读）**：`git rev-parse HEAD`、`git status --porcelain`、`sha256sum` 冻结文件（RUNBOOK L115–124）。
2. **构建（授权后，按顺序）**：`corepack pnpm@10 install` → `@luban-cad/shared` → `@itwin/editor-common/-backend/-frontend` → `@luban-cad/viewer`（RUNBOOK L131–139）；顺序 `shared → editor → viewer → web`（RUNBOOK L138–139；CLAUDE.md「workspace 产物顺序」）。
3. **起隔离栈（模板）**：`generate-env.ps1`（隔离 env）、`fetch-backend.ps1`（固定 tag/版本）、`docker compose --env-file <isolated.env> -p <isolated-project> up -d`、`start-ms-host.ps1 -Detach`（隔离端口/env；产物模式）（RUNBOOK L143–148）。
4. **健康检查**：Hub/MS/WA/web 的 `/health` 或 `/`（按隔离端口；不访问主栈）（RUNBOOK L152–158）；健康检查只证明进程可达，不证明能力（L160–161）。
5. **Seed/登录**：固定 seed 用户；隔离 Maildev；只创建本任务所需文档/Part Studio；记录 `seed`/`user`/`briefcase`（RUNBOOK L165–168）。
6. **执行 E2/E3（命令模板，RUNBOOK L173–180）**：

```text
E2E_HUB_URL=http://127.0.0.1:<hub-port> \
E2E_MS_URL=http://127.0.0.1:<ms-port> \
E2E_WA_URL=http://127.0.0.1:<wa-port> \
PLAYWRIGHT_BASE_URL=http://127.0.0.1:<web-port> \
E2E_AZURITE_ENDPOINT=127.0.0.1:<azurite-port> \
corepack pnpm@10 exec playwright test <spec> --workers=1 --retries=0
```

   - 只跑本任务已批准 spec；不跑全量掩盖红测试；失败/跳过/阻塞立即登记；不得改断言/重跑至绿（RUNBOOK L185–186）。
   - 记录日志、截图、trace、网络请求、事务/读写计数；读面零写场景记录事务/rebuild/revision 计数；失败零写场景记录无半成品/无部分持久化（RUNBOOK L187–189）。
   - Windows PowerShell 下用 `$env:VAR = "..."`/隔离 `.env`/脚本设置（RUNBOOK L183–184）。
7. **证据采集映射**：按模板字段（`commitSha`/`bundleHash`/`freezeHashes`/`nativeAddonDigest`/`environment`/`composeProject`/`ports`/`volumes`/`seed`/`commands`/`testIds`/`redTestIds`/`logs`/`screenshots`/`trace`/`result`/`timestamp`/`runner`/`signer`）；公共仓只保存脱敏/类别级路径，原始日志/trace/截图放私有受控区并以 `privateRef` 引用（RUNBOOK L193–206）。
8. **失败处理**：立即停止、保留现场；`result=FAIL/BLOCKED` + `redTestIds`/错误码/复现；不得 skip/改断言/重跑至绿；修复后新 `evidenceId` 重跑；不删/不覆盖失败日志；数据/契约破坏时关闭入口、丢弃隔离卷、不迁移/不回填（RUNBOOK L212–219）。
9. **清理**：`stop-ms-host.ps1` + `docker compose --env-file <isolated.env> -p <isolated-project> down -v --remove-orphans`；**只清理 `<isolated-project>`，不得对主栈 `tiangong-kaiwu` 执行 `down -v`**；确认无残留端口/进程/卷/临时 env（RUNBOOK L225–236）。
10. **退出条件**：`evidenceId` 已登记可复核；独立 runner 执行、QA 签收；红测试/阻塞显式；隔离栈清理、主栈未受影响；无 default/Gate/Release/账本变化；不宣称 `supported`/`full`（RUNBOOK L242–246）。

### 3.3 证据记录与登记（衔接 Q-006）

- 记录字段/必填以 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:41-74` 为准；公共脱敏 schema 草案见
  [`q1-evidence-record.schema.json`](./q1-evidence-record.schema.json)，台账见 [`q1-evidence-ledger.json`](./q1-evidence-ledger.json)
  （均 `proposed`，entries 为空）。
- 执行者为 Q1 或 Owner 指定的独立 runner；签收者为 QA/Q1；实现 Owner 不能自证 E2/E3（模板 L24–26）。

---

## 4. CI 门提案（**未接线**）

> `.github/` 与 `scripts/` 不在 Q1 写边界（`SLOT-Q1.md:52`「边界：QA/evidence、docs/parity；不写产品代码」）；以下均为**提案**，
> 当前**不存在**对应 workflow/job/脚本。不修改 `ci.yml`。

| 提案 | 目标 | 触发/运行 | 门判据（建议） | 现状 |
|---|---|---|---|---|
| **G1 隔离真栈 e2e job** | 在 CI（self-hosted 或隔离 ephemeral runner）运行 §3 的隔离 compose 栈 + 产物模式 MS + Playwright E2E | 手动 `workflow_dispatch` 或受控标签；不默认对每个 PR 起 Docker 栈（与 `ci.yml:12-13` 现状一致） | 退出码 0 且 `redTestIds` 显式；`workers=1/retries=0/fullyParallel=false`；`E2E_AZURITE_ENDPOINT` 显式；独立 project/端口/卷/seed；非隔离/fresh DB 缺失即 fail-closed；结果写入证据记录（Q-006 schema） | **未接线/未实现**；`.github/workflows/` 仅 `ci.yml` |
| **G2 证据台账校验 job** | 校验 `docs/evidence/q1-evidence-ledger.json` 与 `q1-evidence-record.schema.json`：schema、ID 唯一、hash 链、公共边界模式、append-only 差异 | 当 `docs/evidence/**` 变更触发（当前 `ci.yml:25-49` 不含该路径） | 违反即 fail-closed；只读校验（不跑 `--update`）；不验证“证据是否真实采集”以外的真实性由 QA 签收负责 | **未实现/未接线**；无校验脚本 |
| **G3 evidenceId/签收门** | 能力 `full`/`supported` 声明必须引用已签收 E2/E3 记录（模板 L206–207） | 与账本/registry 校验同批（提案 V1–V5，见 Q-006 规则 §8） | 无 evidenceId/无 QA 签收不得升级；`full=0` 保持 | **未实现**（`A0-PAR-005…:50-52`、`:93`）；`verify-capability-ledger.mjs` 不检查 evidenceId |
| **G4 发布门衔接** | `release-gate.ps1` + `release-manifest.mjs`（`--require-native-provenance --require-release-evidence`）+ `verify-stack.ps1 -ContractGateMode Release` | Release owner 发布时按需（不进 CI） | exit 0；release 模式忽略 waiver；`evidence[]`（sbom/signature/attestation/provenance）逐文件字节重算 | 脚本已存在；**未对真实 release 运行全量门**（`RELEASE-BACKEND-…r1a…:92-94`；`RELEASE-CHECKLIST.md:149-181`） |
| **G5 独立 runner 执行/签收** | E2/E3 由 Q1 或 Owner 指定独立 runner 执行；QA/Q1 签收 | 手工/受控流程 | 签收状态 `PASS`/`FAIL`/`BLOCKED`；实现 Owner 不自证；已登记 `evidenceId` | **未排期/未实现**；无独立 runner 资源 |

> 说明：`release-manifest.mjs` 的 `evidence[]`（release 证据：SBOM/签名/attestation/provenance，见
> `release-manifest.mjs:41-45`）与 Q-006 的 evidence 记录/台账**不是同一概念**，不得混用；发布 manifest
> 的 `verify-files` 只证明本地文件存在/字节一致，不证明 SBOM 合法或签名有效（L37–40）。

---

## 5. 独立 runner / 资源 / 角色状态（**未排期**）

| 项 | 需要 | 当前状态 | 来源 |
|---|---|---|---|
| 独立 runner | Q1 或 Owner 指定的独立 runner（不得是实现 Owner）执行 E2/E3 | **未排期**（无指定记录） | registry Q-005 `:7021`；Q-007 `:7069`；X-009 `:6877`；模板 L24–25 |
| 真栈资源 | Docker daemon + 隔离 compose project/端口/卷/seed/Azurite endpoint、MS 宿主进程、浏览器 runner | **未排期**；当前 Docker/栈可用性非本文件结论 | RUNBOOK L35–41；S4-S5-GATE-MATRIX L19–32（既有运行环境事实，非排期） |
| Q-001/Q-006 前置 | 测试策略（Q-001）与证据登记规则（Q-006）已批准/登记 | 现状：Q-001 草案未采纳；Q-006 规则 proposed；**未满足** | RUNBOOK L39–40；`Q1-TEST-STRATEGY…` 头部；`Q1-EVIDENCE-REGISTRATION-RULES…` 头部 |
| Q-005/Q-007 编排资源 | 编排资源已排期 | **未排期** | RUNBOOK L39–40；registry `:7021`、`:7069` |
| 角色（不写人名/日期） | Owner/模块 owner：授权与指定独立 runner/资源；SP3 backend owner：配对 MS 产物；Release owner：发布门/产物；Q1/独立 runner：执行；QA/Q1：签收 | 角色存在；分派/排期**未发生** | `SLOT-Q1.md:52`；PROJECT-TEAM-ASSIGNMENT L252、L292 |

---

## 6. 阻塞项

1. **前置未满足**：Q-001/Q-006 未批准/登记；Q-005/Q-007 编排资源未排期（RUNBOOK L39–40）。
2. **独立 runner / 真栈资源未排期**（registry `:7021`、`:7069`、`:6877`）。
3. **S5 前置 0 MET**（`S5-PREREQ-LEDGER-2026-12-13.md:28-29`）；S4/S5 多个切片 BLOCKED（`S4-S5-GATE-MATRIX-2026-12-12.md:11-17`）。
4. **无配对 2.0/1.92 发布产物**；1.92 回滚对不存在（`S5-PREREQ-LEDGER…:44`；`dispatch/2026-12-14/README.md:44`）。
5. **native provenance pin 缺失/不可信**（VS-0 判定；`S5-PREREQ-LEDGER…:38`；`VS-0-BASELINE-BLOCKED-2026-12-12.md`）。
6. **无隔离 release artifact-mode 冒烟**（`S5-PREREQ-LEDGER…:40` #6 PARTIAL）。
7. **无证据校验器/CI 门**；evidenceId 未机器强制（Q-006 §8；`A0-PAR-005…:50-52`）。
8. **无独立 QA 签收**（`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:140`；`RELEASE-BACKEND-…r1a…:91`）。
9. **Owner 授权**：RUNBOOK L35–36 要求 Owner 明确授权 E2/E3 子集或归入 G1/G2 工作；当前未见本批授权记录。

### 6.1 关闭/重开判据（角色/动作；不写日期）

> 对齐 registry Q-005 `phase1Status:"listed-blocked"`（`:7018`）：以下只定义**关闭/重开条件**，不写日期、
> 不写排期承诺、不代表当前已关闭。关闭仅表示对应门/项按证据达成，不改变能力状态/Gate。

| 判据项 | 关闭条件（角色/动作） | 重开/保持阻塞条件 |
|---|---|---|
| CI 门（§4 G1/G2/G3） | Q1 交付门规格；CI 写者/Release owner 接线只读校验；QA/Q1 复核通过 | 未接线、校验失败、被移除或绕过（如只加 skip/放宽断言）→ 保持阻塞或重开 |
| 隔离真栈 e2e 执行（§3） | Owner/模块 owner 授权并指定独立 runner/资源；Q1/独立 runner 按 §3 在隔离栈执行；QA/Q1 签收 `PASS` | FAIL/BLOCKED、`redTestIds` 未登记、非隔离/fresh DB 缺失、artifact-mode 不符 → 保持阻塞或重开 |
| 独立 runner 签收 | QA/Q1 对独立执行结果签收；实现 Owner 不自证 | 无独立签收、签收撤回或证据失实 → 重开 |
| Q-001/Q-006 前置 | Owner/模块 owner 采纳测试策略、登记证据规则（当前均为草案/proposed） | 规则未采纳/变更、证据台账/校验失效 → 重开评估 |
| 发布产物 / evidence | Release owner（+SP3/SP2）提供 release artifact-mode 产物、provenance 与 `evidence[]`；Release 模式门通过 | 产物/回滚对/provenance 缺失、manifest 校验失败 → 保持阻塞 |
| 证据失效 | 修复/环境/契约变化后以**新 evidenceId** 重跑；旧记录保留（append-only） | 真栈红、契约不兼容、签收撤回 → 重开并重新登记 |
| 状态边界 | 关闭按证据记录、角色签收执行；不写日期/人名 | 任何“supported/full”或 Gate/Release 变化均不得由本项关闭推导 |

---

## 7. 未执行清单（如实）

1. **未执行**任何 e2e/真栈测试；未启动 Docker、未起隔离栈、未运行 `verify-stack.ps1`/`release-gate.ps1`/`release-manifest.mjs`/`ci.yml`。
2. **未接线**任何 CI 门（G1–G5 均为提案）；未创建 workflow/job；未实现证据校验器。
3. **未排期**独立 runner、真栈资源；未指定执行者/签收者。
4. **未登记**任何 evidenceId/E2/E3 记录；未签收。
5. 未修改 `.github/`、`scripts/`、产品代码/测试/模板/RUNBOOK/既有文档；未运行 git；未 commit/push。
6. 不写排期承诺/日期/人名。

---

## 8. 不宣称清单

- 不宣称 CI 已含真栈 e2e 门或证据/evidenceId 校验；不宣称任何 CI 门已接线/已生效。
- 不宣称隔离真栈已运行、E2/E3 已执行或已签收；不宣称任何本文提案的结果为 PASS/计数。
- 不宣称独立 runner/真栈资源已排期或已指定；不宣称 Q-005 完成。
- 不宣称既有 source-mode/candidate artifact-layout/非隔离运行是正式 E2/E3、隔离栈/fresh DB 或 release artifact-mode 证据。
- 不宣称任何能力 `supported`/`full`、Gate/Stage/Release 变化、接口冻结或发布；不包含私有源码、私有路径、密钥、native 构建证据或客户数据。

---

## 9. 关联任务与验收对照（Q-005）

> registry `phase1-task-registry.json:7005-7026`：title「真栈 e2e/CI」；`dependencies:"Q-001/Q-004"`；
> `acceptance:"CI 门；隔离真栈 e2e；独立 runner 签收"`；`evidenceLevel:"E2/E3"`；`phase1Status:"listed-blocked"`；
> `gate:"S4/G3+"`；notes「阻塞：真栈资源/独立 runner 未排期；实现 Owner 不能自证；E2/E3 未执行。」

| 验收点（registry 原文） | 本文对应章节 | 结论 |
|---|---|---|
| 「CI 门」 | §2.1（覆盖/不覆盖 + file:line）、§4（G1–G5 提案） | **现状清单已登记；CI 门提案未接线/未实现** |
| 「隔离真栈 e2e」 | §3（隔离规格/输入冻结/流程/失败/清理/退出条件，引 RUNBOOK；全部未执行） | **规格已计划；未执行** |
| 「独立 runner 签收」 | §5（角色/状态未排期）、§4 G5、§6 | **未排期；无签收** |
| notes「阻塞：真栈资源/独立 runner 未排期；实现 Owner 不能自证；E2/E3 未执行。」 | §5、§6、§7、§8 | 满足（如实登记阻塞/未执行，不自证） |

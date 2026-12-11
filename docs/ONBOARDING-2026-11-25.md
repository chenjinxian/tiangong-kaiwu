# 新成员 Onboarding（2026-11-25）

> 受众：P1（平台/架构）、P2（AI 建模）、P3（Onshape 建模/验证）。
> 本文是入门操作包，不是 Gate 记录、不是发布证据，也不改变任何能力状态。
> 现行事实：**G0 = NO-GO，G1 = 0/15**；预研/试点/默认 off 切片不勾 Gate。
> 现行执行以
> [`architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)
> 与 437 任务 backlog 为准；TEAM-EXECUTION-PLAN-2026-11-25 / TEAM-BOARD 为历史分工参考。

---

## 1. 第一天目标

1. 能起本地全栈并通过 `scripts/verify-stack.ps1`。
2. 能打开产品入口与 `/examples`，进一个 Part Studio。
3. 读完 §4 的必读清单，能讲清 P0 红线与单一编辑管道。
4. P2/P3 在 W1 末各交 10 个高质量问题（见团队执行方案检查点）。

私有仓、parity 数据、Onshape 账号等访问由 owner **另行开通**；本文不描述这些
资源的路径、凭据或内部结构。公共仓只放契约与脱敏结论。

---

## 2. 前置条件

| 项 | 要求 | 说明 |
|---|---|---|
| OS | Windows 10/11 x64 | modeling-server 是 Windows 原生宿主进程（native 几何库不能入 Linux 容器）；Linux/macOS 只能跑前端/静态部分 |
| WSL2 | Docker Desktop 的 WSL2 后端可用 | Windows 容器/镜像构建依赖 Docker Desktop；起栈本身不要求手工进 WSL |
| Docker | Docker Desktop + Docker Compose v2，引擎已启动 | `docker info`、`docker compose version` 均成功 |
| Node.js | Node ≥20.12（CI 20.x；20/22/24 均受支持；本机验证 24.20.0） | Node 自带 corepack；quickstart 自检要求 ≥20.12 |
| pnpm | 统一 `corepack pnpm@10` | lockfile 为 9.0；不要用全局 pnpm 或其他大版本，不要绕过 corepack |
| Git | 可克隆公共仓 | 公开 Release/GHCR 资源可匿名访问；不要在生产/共享目录里放 briefcase |
| 网络 | 可访问 GitHub Releases、ghcr.io、Docker Hub（postgres/redis/nginx/maildev）与 mcr.microsoft.com（azurite） | 首次 `fetch-backend` 会下载 MS 产物并拉取公开镜像；不需要 GitHub 账号或 `docker login`。企业网络若走 registry mirror，需保证上述 registry 可解析、可拉取；发布路径的镜像 digest 仍以 release manifest 为准 |

首次进入仓库先在仓根确认工具链：

```powershell
node -v                          # ≥ v20.12（本机示例：v24.x）
corepack pnpm@10 -v              # 10.x
docker compose version --short   # v2.x
git status --short               # 应为干净（或只有你自己的本地改动）
```

---

## 3. 起栈与验收（第一天）

以下命令都在**仓库根**用 PowerShell 执行。推荐先走手动流程，理解每一步；
熟悉后可用 `scripts/quickstart.ps1` 一键替代（步骤 1–6）。

### 3.1 生成开发环境变量

```powershell
powershell -File scripts/generate-env.ps1
```

生成根 `.env`（随机开发密钥、HUB/MS 端口、Maildev 等）。该文件是**开发栈**
配置，不是 release profile；不得用于工业发布。

### 3.2 拉取后端产物与公开镜像

```powershell
powershell -File scripts/fetch-backend.ps1
```

- 从公开 GitHub Releases 下载 `modeling-server-win-x64-*.tgz` 到
  `dist-backend/`，解压到 `dist-backend/modeling-server/`。
- 把 release tag 写入 `.env` 的 `LUBAN_RELEASE_TAG`，并 `docker compose pull`
  四个公开镜像（web/hub/WA/bff）。
- 产物与镜像必须同代；若源码契约与产物契约不一致，脚本会诚实提示（不是
  静默放行）。产物模式不需要 pnpm/构建。

### 3.3 启动容器栈

```powershell
docker compose up -d
docker compose restart nginx
```

重启 nginx 是为了在 hub/WA 容器重建后刷新上游地址，避免 `:5301` 502。

### 3.4 启动宿主 modeling-server

```powershell
powershell -File scripts/start-ms-host.ps1 -Detach
```

- 默认是**产物模式**：`node dist/main.js`，零 install/build，监听 `:5401`。
- 日志：`$env:TEMP\luban-cad-modeling-server.log`（`.err` 为 stderr）。
- 私有仓检出者才用 `-Source <私有 modeling-server 检出根>` 走源码模式；本文
  不描述私有仓路径。

### 3.5 全栈验收

```powershell
powershell -File scripts/verify-stack.ps1
```

期望退出码 0。它检查 health（HUB/MS/web/WA/Azurite）、服务账号登录、
iTwin→iModel→baseline 数据链、WS cookie 握手、native dev-build 横幅、web/hub
镜像陈旧与 hub 宿主 dist 挂载、web↔MS Feature RPC 契约兼容。WARN 不阻断，
但必须知道原因（例如未检出私有 hub 仓时无法比较 hub revision）。

### 3.6 打开产品

| 入口 | 地址 | 用途 |
|---|---|---|
| Vite dev server | <http://localhost:5300> | 前端源码开发（需先构建 workspace 包，见 §7） |
| nginx 单入口 | <http://localhost:5301> | 容器栈形态，quickstart 默认入口 |
| `/examples` | <http://localhost:5300/examples> 或 <http://localhost:5301/examples> | 公开示例目录；点开一个 strict 示例确认能进 Part Studio |
| Maildev | <http://localhost:1080> | 本地确认邮件；注册后若提示查收邮件，在这里点确认链接 |
| MS health | <http://localhost:5401/health> | 宿主 modeling-server |

一键路径：`powershell -NoProfile -File scripts/quickstart.ps1`（幂等；会起栈、
验收并打开 `:5301` 与 Maildev）。

**注意**：`:5300` 是 Vite dev，需要本仓 workspace 构建产物齐全；`:5301` 是
compose 的 nginx 单入口，使用公开 web 镜像/本地重建镜像，不依赖 dev server。
两者不要混着判断“页面坏了”。

---

## 4. 必读清单（按顺序）

### 4.1 全体必读

1. 根 [`CLAUDE.md`](../CLAUDE.md)：架构基线、P0 红线、仓库布局与运行流水线。
2. [`DEVELOPMENT-RULES.md`](./DEVELOPMENT-RULES.md)：**开发规则唯一权威**
   （P0 平台宪法 10 条 + P1 架构/工程规则 12 条 + AIRR/例外/执行机制）。
3. [`architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)：
   现行 v2 执行计划、W0–W7、门禁与证据；TEAM-EXECUTION-PLAN-2026-11-25 为历史分工参考。
4. [`architecture/G1-EXECUTION-PLAN.md`](./architecture/G1-EXECUTION-PLAN.md)：
   会话/身份/账本/灾备/CI 的 G1 工作包、DoD 与 15 项验收。
5. [`architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md`](./architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md)：
   Onshape 全量能力→AI+CAD、示例验证真形/绳墨、功能级架构闭环。
6. [`architecture/AIRR-TEMPLATE.md`](./architecture/AIRR-TEMPLATE.md)：
   任何功能开工前的 AIRR（复用矩阵、跨仓影响、测试/回滚）。
7. [`architecture/INTERFACE-FREEZE-MATRIX.md`](./architecture/INTERFACE-FREEZE-MATRIX.md)、
   [`architecture/CANONICAL-SOURCES.md`](./architecture/CANONICAL-SOURCES.md)、
   [`architecture/EXCEPTIONS.md`](./architecture/EXCEPTIONS.md)：
   接口冻结、规范来源优先级、例外/债务登记。

### 4.2 架构判断（08/09/10）

- [`research/lubancad-architecture-assessment/08-ARCHITECTURE-EXTENSIBILITY.md`](./research/lubancad-architecture-assessment/08-ARCHITECTURE-EXTENSIBILITY.md)：
  承重假设、单行道、可演进接缝。
- [`research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md`](./research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md)：
  I0–I9 门槛、控制面/会话面/作业面/数据面/PDM 面。
- [`research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md`](./research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md)：
  G0–G5 Gate、决策/Spike、工作流与验收标准。

### 4.3 P3（Onshape 建模/验证）追加

- [`ONSHAPE-LIVE-REPLICATION.md`](./ONSHAPE-LIVE-REPLICATION.md)：live 证据规则、
  数据边界、选择器/端点/限流经验。
- [`parity/README.md`](./parity/README.md)、
  [`parity/STATUS-DEFINITIONS.md`](./parity/STATUS-DEFINITIONS.md)：
  能力账本/三态 registry 的生成校验命令与状态判定单一权威。
- [`parity/feature-depth-matrix.md`](./parity/feature-depth-matrix.md)：
  2026-11-19 快照（20 FeatureType）；当前为 21 类型，见 Phase 1 矩阵/manifest。
- [`superpowers/plans/2026-11-19-onshape-full-parity.md`](./superpowers/plans/2026-11-19-onshape-full-parity.md)：
  历史全量对齐主线（superseded）；现行 Phase 1 v2 总计划见
  `architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`。

### 4.4 P2（AI 建模）追加

- MCP 规范（<https://modelcontextprotocol.io/>）：stdio transport、工具 schema、
  auth/scope 与错误语义。
- [`architecture/ADR-G2-01-feature-manifest.md`](./architecture/ADR-G2-01-feature-manifest.md)
  （Proposed）：Feature Manifest 是类型/校验/表单/DSL/AI spec 的单一清单方向。
- `luban-cad/packages/shared/src/opDsl.ts`：AI/提案可用的 FeatureOp DSL 结构层。
- [`luban-cad/CLAUDE.md`](../luban-cad/CLAUDE.md) 的「AI 工具注册规约」：
  复用现有 `toolId`、禁止第二套建模 API、破坏性操作 HITL。

---

## 5. P0 红线（摘要，全文见 DEVELOPMENT-RULES）

| 规则 | 一句话 |
|---|---|
| P0-01 iTwin 唯一底座 | 模型数据、事务、工具生命周期、视图、选择、撤销全部基于 iTwin.js/iModel/BIS |
| P0-02 源码唯一事实源 | `link:` 消费源码；改源码后重建对应 `lib/`/`dist/`；禁止 registry 替换或手改产物 |
| P0-03 参考优先 | 先查 iTwin/editor/imodel-native/官方 clients/BisSchemas，写复用矩阵；不自造同类实现 |
| P0-04 先论证后编码 | AIRR 批准后才写代码；新包/新 RPC/schema/native/渲染/求解器/迁移/AI 工具必须 ADR |
| P0-05 单一建模/编辑管道 | 参数化只走 FeatureOp；直改只走 `EditTools.startCommand` + 标准 IPC；标准事件 |
| P0-06 单一数据源/BIS | iModel/BIS + `params` 是事实源；派生显示只做投影；schema/params 变更需版本化 + 迁移 + 回滚 |
| P0-07 契约唯一/公私边界 | `@luban-cad/shared` 唯一跨仓契约；公共仓不出现私有源码/密钥/native 细节/内部证据 |
| P0-08 Fork/native 最小可追溯 | 修改登记台账；native 改动源码 + `NativeLibrary.ts` + ctest + 回归 + provenance；单一 canonical native |
| P0-09 内核/求解器冻结与许可 | 真形只经 `SolidKernel.h`；绳墨只经 solver-neutral；ACIS 只用 Modeler+Polyhedra；libslvs 仅纯云 SaaS |
| P0-10 可撤销或 HITL | 一切写操作走标准事务；不可逆操作登记例外并预览→确认→提交+审计 |

---

## 6. 公私边界（硬约束）

- **公共仓**只放：契约/DTO、公开文档、脱敏结论、公开测试与脚本。
- **禁止入库**：私有仓源码、密钥/令牌、证书/私钥、native 构建证据、宿主绝对
  路径、live Onshape 账号/证据、客户数据、内部日志。
- 后端源码与构建产物在私有仓；本仓只消费 GitHub Releases 与 GHCR 镜像。
  私有仓/parity/Onshape 访问由 owner 单独开通，不在本文描述。
- 未经明确授权**不 commit / 不 push / 不 publish / 不打 tag**；发现疑似泄密
  先停止并报告，不要自行“清理后提交”。
- 能力状态以能力账本/parity registry/代码实测为准；不得把研究、试点、默认 off
  切片写成产品能力或 Gate 通过。

---

## 7. 常见坑

1. **pnpm 版本**：统一 `corepack pnpm@10`（lockfile 9.0）。不要用全局 pnpm 或
   大版本升级；本机未全局安装 pnpm 是预期行为。
2. **`link:` 项目禁止 `pnpm add`**：会把 `link:` 静默重解析为 registry 包。
   加依赖要手改 `package.json`，再
   `corepack pnpm@10 install --no-frozen-lockfile`，并核对 lockfile 的 `link:`
   计数不变。
3. **workspace 构建顺序**：`shared → editor-common/backend/frontend → viewer →
   web`。删除/改名 editor 导出后必须重建 viewer `dist`，否则 Vite 会加载旧代码
   （典型症状：整表工具注册失败）。
4. **itwinjs-core 用 Rush**：不要在该树里直接 npm/pnpm 安装；按根 `CLAUDE.md`
   的 `rush build --to <包>` 构建。非交互 `rush update` 需要 `CI=true`。
5. **hub 镜像来自 GHCR**：禁止挂宿主 `dist` 覆盖镜像内容；`verify-stack` Step F
   对 `/usr/src/app/dist` 挂载做硬检查。web 镜像也不随 `fetch-backend` 更新，
   源码 web 改动后用 `scripts/rebuild-web.ps1` 重建。
6. **briefcase 缓存**：本地 briefcase 是可丢弃缓存，不是事实源；不要放网络
   驱动器（锁/性能/一致性都会坏）。
7. **真栈 e2e**：需要真实栈 + 登录注入 + `workers=1`；MS 默认 RPC 限流
   `100 req / 15 min per IP`，长套件用测试专用覆盖
   `LUBAN_RPC_RATE_LIMIT_MAX=2000`、`LUBAN_RPC_RATE_LIMIT_WINDOW_MS=900000`，
   跑完重启 MS 恢复生产默认。运行 e2e/演示期间不要改 `src/**`（Vite HMR 会
   整页 reload）。
8. **产物模式 vs 源码模式**：`start-ms-host.ps1` 默认跑产物；源码模式需私有仓
   检出。发布前的“产物模式编辑器冒烟”不能用源码模式代替（已知
   `backend-20261125` 产物 native Delivery 打开 briefcase 挂起、已废弃）。
9. **端口**：Web dev 5300；nginx 单入口 5301；HUB 5400（仅回环）；MS 5401；
   WA 5402（仅回环）；BFF 容器内 5403；Azurite 10500–10502（仅回环）；
   Maildev 1080。新增服务从 5300–5499 段分配并在 `docs/PORTS.md` 登记。
10. **契约 skew**：源码 shared 与 `dist-backend` 产物契约不一致时，前端/后端
    可能“能登录但打不开 Part Studio”。先看 `verify-stack` Step G 与
    `LUBAN_RELEASE_TAG`，不要靠清缓存猜。
11. **stale 产物**：组件/工具异常先查 shared/editor/viewer `dist` 是否旧构建，
    以及是否绕过了标准生命周期（第二套状态）。
12. **release 门不是本地全绿**：`--mode ci` 的 waiver/skip 不代表发布通过；
    release 模式要求真实 manifest/证据，当前必须保持失败（见 §9）。

---

## 8. FeatureOp 端到端地图（P2/P3 共用）

```
Web UI（Part Studio 对话框/ribbon，apps/web/src/modules/part-studio）
  │  1. 用户确认参数；opDsl 只做结构层校验，深层 schema 由后端注入校验器
  ▼
shared 契约（packages/shared/src/rpc/LubanFeatureRpcInterface.ts）
  │  2. FeatureOp 信封：opId/baseChangeset/params/...；params 是事实源
  ▼
RPC/IPC（BriefcaseConnection ↔ modeling-server，WebSocket IPC/RPC）
  │  3. 写租约 + ACL/归因边界（G1 目标）
  ▼
私有 modeling-server（LubanRpcImpl / FeatureService / iTwin EDE）
  │  4. validateFeatureOp → plan；preview 与 commit 共用同一 plan
  ▼
native 几何（SolidKernel.h；当前 ACIS Modeler+Polyhedra，真形为长期内核）
  │  5. 求值产生派生几何，不写第二份事实
  ▼
事务与提交（BriefcaseTxns / saveChanges）
  │  6. 标准事件 onCommitted / onModelGeometryChanged
  ▼
派生显示（BRep/topology/tile/草图 decoration）→ changeset push → 冷重开
```

要点：

- **唯一写管道**：参数化建模只走 FeatureOp；直接编辑只走
  `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`。
- **预览=影子求值**：不写事务、不进 OpLog；UI 预览不能变成第二套求值器。
- **撤销单位=操作组/事务**：FeatureOp、原生直改、草图编辑统一语义；禁止两套
  不互通 undo。
- **AI 不例外**：MCP/agent 必须复用现有 `toolId`/FeatureOp；破坏性操作走
  plan→preview→confirm→commit + 审计；不直连 DB/native。
- 代码入口：`packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
  `packages/shared/src/opDsl.ts`、`apps/web/src/modules/part-studio`、
  `packages/viewer/src/tools/register-edit-tools.ts`、`packages/editor`。

---

## 9. 协作节奏与求助

| 事项 | 规则 |
|---|---|
| 周一架构同步 | 30 分钟；P2/P3 带问题/契约需求，P1 裁决并记录 |
| 异步提问 | 公共仓 GitHub Issues / Discussions（以仓库实际启用的为准）：<https://github.com/chenjinxian/tiangong-kaiwu/issues>；公开、可检索，不放私有链接/私有源码/密钥/客户数据 |
| P1 办公时间 | 前 4 周周二/周四各 30 分钟；通过公共仓 Issues/Discussions 或周一同步提前预约议题；不随时打断 |
| 契约变更板 | 任何 `shared`/schema/FeatureOp/native 改动先过 P1 评审；P2/P3 不直接改 |
| 代码边界 | P2 原型放私有仓/独立包；P3 在现有特征代码上做；两人不碰 P1 平台分支 |
| WIP | P1 同时 1 个大切片；P2 1 个学习/试点；P3 1 个实现 + 1 个审计 |
| 看板 | 完成即更新 `TEAM-BOARD-2026-11-25.md`，证据列填命令/输出/文档路径 |
| 未授权 | 不 commit/push/publish；不伪造证据/状态；破坏性操作 HITL |

发布门当前状态（不要误读）：`node scripts/check-release-hygiene.mjs --mode release`
仍以“缺 release-manifest.json”失败，属于真实缺口，不是脚本崩溃；缺口、
owner 角色与退出条件见
[`architecture/P1-STATUS-2026-11-25.md`](./architecture/P1-STATUS-2026-11-25.md) §3。
`--mode ci` 的 PASS 只代表开发面卫生检查通过，不代表发布就绪。

---

## 10. 完成定义（DoD）与证据规则

1. **完成 = 代码/文档 + 可复现证据**；“默认 off”“代码存在”“单机 demo”都不
   等于完成。
2. **证据分级**：代码存在 → 单元/fake Hub → 隔离真栈 → 部署形态 → 生产证据；
   报告必须写明级别，不得混写。
3. **真栈要求**：触碰 iModel/RPC/native/schema/工具事务的改动必须有真栈 e2e；
   jsdom-only 不得宣称完成。
4. **不伪造状态**：不支持/近似/blocked 必须显式；能力账本/parity registry 只
   登记实测结果，不伪造 `full`/`strict`。
5. **文档同 PR**：接口冻结矩阵、例外登记、能力状态、文档索引、修改台账同步
   更新；禁止硬编码过期测试基线。
6. **Gate 不变**：G0 仍 NO-GO、G1 仍 0/15；研究、试点、默认 off 切片、单机
   canary 一律不勾 Gate；不得对外宣称多用户、生产、DR、SLA、Onshape 全量。
7. **未授权不提交**：未经明确要求不 commit/push/publish；发布由 release owner
   执行。

---

## 11. 第一天上手检查表

- [ ] `node -v` / `corepack pnpm@10 -v` / `docker compose version` 正常。
- [ ] `scripts/generate-env.ps1` 生成根 `.env`。
- [ ] `scripts/fetch-backend.ps1` 完成产物下载 + 镜像拉取，契约版本提示已读。
- [ ] `docker compose up -d` + `scripts/start-ms-host.ps1 -Detach` 后
      `verify-stack.ps1` 退出码 0（WARN 已记录原因）。
- [ ] 打开 `:5300` 或 `:5301`，注册/登录（必要时 Maildev `:1080` 确认）。
- [ ] 打开 `/examples`，至少进入一个示例的 Part Studio。
- [ ] 读完 §4 必读清单；写下至少 10 个问题（W1 末交给 P1）。
- [ ] 确认已知悉 P0 红线、公私边界、未授权不提交与 Gate 口径。

# SEC-004 密钥/配置卫生（公开仓与本地开发配置）

> 日期：2026-12-14
> 槽位：A0（治理 / 接口 / 许可 / 人员）
> 状态：**A0 工程侧交付（E0/E1）；非冻结、非发布、非法律意见；不构成生产就绪声明**
> 关联 taskId：SEC-004（`phase1-task-registry.json`，`phase1Status:"listed"`，验收“secret 扫描无高危；配置 schema；日志脱敏；轮换 runbook；生产路径无明文默认”）
> 证据等级：E1（本地只读扫描；见 [`docs/evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md`](../evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md)）
> 配套文件：[`A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md`](./A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md)

Legal 未确认；本文件是工程侧处置，不是法律意见，不构成授权。本文件不修改代码、
配置、CI、compose、release profile、waiver 或任何生成物。

## 1. 范围与边界

| 范围 | 内容 | 可检查性 |
|---|---|---|
| 纳入 | 公开仓工作树中的配置面：`.env.example`、`scripts/generate-env.ps1`、`docker-compose.yml`、`docker-compose.release.yml`、`deploy/release/release-profile.json`、`deploy/k8s/*.yaml`、`deploy/release/nginx*`、`scripts/start-ms-host.ps1`、`.github/workflows/ci.yml`、`scripts/release-hygiene-waivers.json`、`scripts/check-release-hygiene.mjs`、`scripts/bench/lib/report.mjs`、`docs/RELEASE-CHECKLIST.md`、`docs/operations/RELEASE-EDGE.md` | 可读/可扫描 |
| 排除 | 私有仓 `luban-backend`、`imodelhub-services`、`imodel-native`、私有几何内核；部署 secret store；GitHub/CI secrets；容器镜像层；运行时进程内存/环境；浏览器会话/令牌 | 不可检查（如实排除） |
| 排除 | 本地根 `.env`（被 `.gitignore` 排除，可能含真实本地密钥）；`node_modules`、`dist`、`lib`、`build`、`coverage`、二进制、`.git` 历史 | 未读取/未扫描 |
| 未执行 | `git log -p` 历史扫描；gitleaks/trufflehog/detect-secrets；release 模式 hygiene（需真实 dist-backend/manifest/evidence）；镜像/SBOM/签名/漏洞扫描 | 见证据文档“未执行项” |

> 本文件的“无高危”结论只适用于**本次扫描范围内**，不适用于全平台、私有仓、
> 生产环境或历史提交。

## 2. 配置变量 schema（登记，不是机器强制）

敏感级定义：`S0=公开`（非密钥、可公开）；`S1=内部`（地址/开关/路径，泄露有
侦察价值但非凭据）；`S2=机密`（密钥/口令/令牌/私钥）。默认策略中的“无默认”
指 release 路径必须由 secret store/env 显式提供，缺失时启动前 fail-closed。

### 2.1 Release 路径（`docker-compose.release.yml` + `deploy/release/release-profile.json`）

| 变量 | 敏感级 | 必填/可选 | 默认策略 | 来源（secret store/env） | 消费方 | 生产路径限制 |
|---|---|---|---|---|---|---|
| `RELEASE_POSTGRES_PASSWORD` | S2 | 必填 | **无默认**；`${VAR:?}` 启动前失败 | release secret store | postgres、imodelhub | 不得复用开发 `.env`；不得写入日志 |
| `RELEASE_POSTGRES_USER` / `RELEASE_POSTGRES_DB` | S0/S1 | 可选 | `luban`（非密钥） | env | postgres、imodelhub | 仅非密钥配置 |
| `RELEASE_AZURITE_ACCOUNT_KEY` | S2 | 必填 | **无默认**；`${VAR:?}` | release secret store | azurite、imodelhub、webhook-agent | 生产不得使用 Azurite well-known key；release 模式不接受 waiver |
| `RELEASE_AZURITE_ACCOUNT_NAME` | S1 | 必填 | **无默认**；提示 `devstoreaccount1` 仅内部模拟器 | env | azurite、imodelhub | 生产不得为 `devstoreaccount1` |
| `RELEASE_AZURE_BLOB_ENDPOINT` | S1 | 必填 | **无默认**；提示 `http://azurite:10000/devstoreaccount1` 仅内部模拟器 | env | imodelhub | 显式；不得静默沿用镜像烘焙 dev 值 |
| `RELEASE_BLOB_DRIVER` / `RELEASE_FILE_DRIVER` / `RELEASE_STORAGE_BASE_URL` | S1 | 必填 | **无默认**；禁回退 `azure`+`localhost:10000`+`local` | env | imodelhub | 显式存储决策 |
| `RELEASE_ALLOWED_ORIGINS` | S1 | 必填 | **无默认** | env | azurite、imodelhub、bff | 必须为 `https://<RELEASE_DOMAIN>`；不得保留 `http://localhost:*` |
| `RELEASE_SMTP_HOST` / `RELEASE_SMTP_PORT` | S1 | 必填 | **无默认** | env | imodelhub | 显式 SMTP relay |
| `RELEASE_HUB_API_KEY` | S2 | 必填 | **无默认** | release secret store | imodelhub（`AGENT_API_KEY`/`INTERNAL_API_KEY`）、webhook-agent（`IMODELHUB_API_KEY`） | 长寿命共享 key 仍为残余（见 RELEASE-EDGE §5）；轮换需双端协调 |
| `RELEASE_AUTH_JWT_SECRET` | S2 | 必填 | **无默认** | release secret store | imodelhub | JWT 签名；轮换后存量令牌失效 |
| `RELEASE_AUTH_REFRESH_SECRET` | S2 | 必填 | **无默认** | release secret store | imodelhub | refresh token 签名 |
| `RELEASE_AUTH_FORGOT_SECRET` | S2 | 必填 | **无默认** | release secret store | imodelhub | 忘记密码令牌签名 |
| `RELEASE_AUTH_CONFIRM_EMAIL_SECRET` | S2 | 必填 | **无默认** | release secret store | imodelhub | 邮箱确认令牌签名 |
| `RELEASE_WEBHOOK_SECRET` | S2 | 必填 | **无默认** | release secret store | imodelhub、webhook-agent | HMAC 验签；须与 Hub webhook 订阅一致 |
| `RELEASE_ADMIN_PASSWORD` | S2 | 必填 | **无默认** | release secret store | imodelhub seed admin | 管理员种子口令；上线后按 runbook 轮换/托管 |
| `RELEASE_MS_UPSTREAM` | S1 | 必填 | **无默认**（不再默认 `host.docker.internal:5401`） | env | webhook-agent、bff、nginx | 显式 host:port；MS 形态仍为发布决策 |
| `RELEASE_ENV_FILE` | S1/S2（文件路径） | 必填 | **无默认**；不得指向开发 `.env` | secret store 提供的受控运行时 env 文件 | webhook-agent `env_file` | 文件内容视同机密；不入仓 |
| `RELEASE_DOMAIN` | S0/S1 | 必填 | **无默认** | env | nginx | 规范主机名，无 scheme/port |
| `RELEASE_TLS_CERT_FILE` / `RELEASE_TLS_KEY_FILE` | S1 / **S2（私钥）** | 必填 | **无默认** | 证书管理系统/secret store 落宿主受限路径 | nginx 只读挂载 | 仓库/镜像内不得出现 PEM；私钥建议 `0400`/`0440` |
| `RELEASE_TILE_SIGNING_SECRET` | S2 | 必填 | **无默认**；`[A-Za-z0-9_-]{32,128}` | release secret store | nginx `secure_link`、签名方 | 不得写仓库/日志；轮换先双写/灰度再吊销旧值 |
| `RELEASE_*_IMAGE`（8 个） | S0 | 必填 | **无默认**；只能由 `release-manifest.json` digest 渲染为 `<name>@sha256:<64 hex>` | `scripts/render-release-images.mjs` | compose 各服务 | 不得在 compose/.env 写 tag/digest；不得 `:latest` |
| `RELEASE_EDGE_BIND` / `RELEASE_EDGE_HTTP_PORT` / `RELEASE_EDGE_HTTPS_PORT` | S1/S0 | 可选 | `127.0.0.1` / `80` / `443` | env | nginx | 对外发布必须显式改 bind 并完成防火墙/WAF 评审 |
| `RELEASE_AUTH_REFRESH_EXPIRES_IN`、`RELEASE_AZURE_CONTAINER_NAME`、`RELEASE_THROTTLER_*`、`RELEASE_RECOVERY_INTERVAL_MINUTES` | S0 | 可选 | compose 内非密钥默认 | env | imodelhub/webhook-agent | 非密钥；不是敏感 key |

### 2.2 开发/本地路径（`.env.example`、`generate-env.ps1`、`docker-compose.yml`）

| 变量 | 敏感级 | 必填/可选 | 默认策略 | 来源 | 消费方 | 生产路径限制 |
|---|---|---|---|---|---|---|
| `IMODELHUB_ADMIN_EMAIL` / `IMODELHUB_ADMIN_PASSWORD` | S1 / **S2** | 开发必填 | 邮箱 dev 默认 `admin@example.com`；口令由 `generate-env` 以 CSPRNG `New-Hex 16` 生成 | 根 `.env` | imodelhub seed | 仅开发/内网；生产用 `RELEASE_ADMIN_PASSWORD` |
| `BACKEND_API_KEY` | S2 | 开发必填 | `New-Hex 32`（`generate-env.ps1`） | 根 `.env` | modeling-server/webhook-agent | 仅开发；release 不使用 |
| `CSRF_SECRET` | S2 | 开发必填 | `New-Hex 32` | 根 `.env` | modeling-server | 仅开发 |
| `AZURITE_ACCOUNT_KEY` | S2（本地模拟器） | 开发必填 | **Azurite well-known key**；waiver `dev-compose-azurite-well-known-key` / `dev-generate-env-azurite-well-known-key`，**2026-12-31 到期** | 根 `.env` / compose 回退 | modeling-server、imodelhub、webhook-agent | **仅 local/ci waiver**；release 不接受 waiver；真实存储必须换真值 |
| `AZURE_BLOB_ENDPOINT` / `AZURE_BLOB_PUBLIC_HOST` / `AZURITE_HOST` | S1 | 可选 | dev 默认（容器内 `azurite:10000`、宿主 `127.0.0.1:10500`） | 根 `.env` | MS、Hub | 仅开发/内网 |
| `PORT` | S0 | 可选 | `5401` | 根 `.env` | modeling-server 宿主 | 非密钥 |
| `LUBAN_SOLVER_PROFILE` | S1 | 本地必填 | `generate-env` 写 `local-lan`；`start-ms-host.ps1` 对缺失/空串/未知值 **fail-closed**（只接受 `single-user|local-lan`） | 根 `.env` | modeling-server、start 脚本 | 只选择容量档，不授予租户身份 |
| `WS_AUTH_REVALIDATE_INTERVAL_MS` | S1 | 可选 | `5000`；`start-ms-host.ps1` 校验 1000..300000，非法 fail-closed | 根 `.env` | modeling-server | 非密钥 |
| `AUTH_JWT_SECRET` / `AUTH_REFRESH_SECRET` / `AUTH_FORGOT_SECRET` / `AUTH_CONFIRM_EMAIL_SECRET` | S2 | 开发必填 | `New-Hex 32` | 根 `.env` | imodelhub | 仅开发；生产用 `RELEASE_AUTH_*` |
| `WEBHOOK_SECRET` / `IMODELHUB_API_KEY` | S2 | 开发必填 | `New-Hex 32` | 根 `.env` | imodelhub、webhook-agent、MS | 仅开发；生产用 `RELEASE_*` |
| `HUB_DATABASE_PASSWORD` | S2 | 可选 | dev 弱默认；waiver `dev-postgres-password-default`，**2026-12-31 到期** | 根 `.env` / compose 回退 | postgres、imodelhub | **仅 local/ci waiver**；release 必须 `RELEASE_POSTGRES_PASSWORD` |
| `HUB_DATABASE_USERNAME` / `HUB_DATABASE_NAME` | S0/S1 | 可选 | `root` / `api` | 根 `.env` | postgres、imodelhub | 仅开发 |
| `HUB_AUTH_REGISTRATION_MODE` / `HUB_AUTH_REGISTRATION_ALLOWED_EMAIL_DOMAINS` | S1 | 可选 | `closed` | 根 `.env` | imodelhub | 安全默认；`open` 仅隔离测试/开发栈 |
| `MS_UPSTREAM` / `BFF_UPSTREAM` / `WA_MODELING_SERVER_URL` / `HUB_UPSTREAM` / `BFF_ALLOWED_ORIGINS` / `HUB_ALLOWED_ORIGINS` | S1 | 可选 | dev 默认（`host.docker.internal`/localhost） | 根 `.env` | nginx/bff/WA | 仅开发；release 用 `RELEASE_*` |
| `LUBAN_MS_IMAGE` / `MS_PORT` / `MS_ENV_FILE` / `MS_MEMORY_LIMIT` / `MS_CPUS` / `MS_PIDS_LIMIT` / `MS_IMODELHUB_URL` / `MS_AZURITE_HOST` / `MS_AZURE_BLOB_*` | S1 | 可选 | 实验性 Linux MS 容器 profile 的 dev 默认 | 根 `.env` | compose `--profile container` | **N8 实验形态；镜像链接 GPLv3 libslvs，N7 stop-ship；不得推送/分发**；K8s 未授权 |
| `IMODELHUB_SERVICE_CLIENT_SECRET` | S2 | 可选（service-token opt-in） | **无默认**；16–512 位，仅环境/密钥库 | env/secret store | modeling-server | 当前 **不在** `release-profile.json requiredInputs`；release 仍是 legacy 共享 key 残余 |
| `WEBHOOK_AGENT_SERVICE_CLIENT_SECRET` | S2 | 可选 | **无默认**；仅环境/密钥库 | env/secret store | webhook-agent | 同上；release 未启用 service-token |
| `CHECKPOINT_WORKER_HUB_SERVICE_CLIENT_SECRET` | S2 | 可选 | **无默认** | env/secret store（仓外项目） | checkpoint-worker（非本仓） | 不属于公开仓可检查范围 |
| `SESSION_RECONNECT_MODE` / `EXTERNAL_LEASE_MODE` / `AUTH_OBO_MODE` / `AUTH_B3_*` / `AUTH_B3_SURFACES_MODE` / `DIRECT_EDIT_GUARD_MODE` | S1 | 可选 | 安全默认 `off`/`shadow`；enforce 需条件组合 | 根 `.env`/env | modeling-server/Hub | default-off；启用需验证与回滚窗口（EXCEPTIONS） |
| `AZURITE_ACCOUNT_NAME`（dev `devstoreaccount1`）、`BLOB_DRIVER`/`FILE_DRIVER`/`STORAGE_BASE_URL`（compose 烘焙 dev 值）、`ALLOW_DEV_STORAGE_IN_PRODUCTION`（dev compose `"true"`） | S1 | 可选 | dev 默认 | compose | imodelhub | **仅开发**；release compose 不设置该标志并强制显式驱动/端点/key |

> `deploy/k8s/secret.example.yaml` 只作占位（`REPLACE_WITH_SECRET_STORE_VALUE`），
> 不在 `kustomization.yaml` 中；真实 Secret 由 secret store 注入，见
> `deploy/k8s/README.md` 与 `.gitignore`（`/deploy/k8s/secret.yaml`、
> `/deploy/k8s/*.secret.yaml`）。

## 3. 默认策略与生产路径

1. **release 路径无明文默认**：`docker-compose.release.yml` 对每个敏感输入使用
   `${RELEASE_*:?message}`；`deploy/release/release-profile.json` 的
   `requiredInputs` 只登记名字，文件头声明“This file contains names only, never
   secret values.”；镜像 digest 只能来自 `release-manifest.json`。
2. **逐字引用 hygiene 规则**（`scripts/check-release-hygiene.mjs` 头部）：
   > `secrets.defaults    Release configs must not ship default/well-known`
   > `secrets (weak password/JWT defaults, the Azurite`
   > `well-known account key, provider tokens).`
3. **waiver 只覆盖 local/CI**（同文件）：
   > `They only cover local/CI debt; release mode never applies them. Expired`
   > `waivers are reported and stop covering the violation.`
   当前 `scripts/release-hygiene-waivers.json` 6 条：3 条 **2026-12-31** 到期
   （dev postgres 弱口令、dev compose Azurite well-known、generate-env Azurite
   well-known），3 条 2027-03-31（dev compose `maildev:latest`、azurite 无 tag、
   quickstart Docker Desktop 宿主路径）。**Azurite well-known key 仅 local/ci
   waiver；release 不接受 waiver。**
4. **生产路径要求**（由配置契约支撑，不是已执行证明）：真实对象存储 key、
   数据库口令、JWT/refresh/forgot/confirm、webhook、Hub API key、管理员口令、
   TLS 私钥、tile signing secret 全部来自 secret store；开发 `.env` 无法满足；
   release compose 不继承 dev `.env`，且 `RELEASE_ENV_FILE` 必须指向受控文件。
5. **未执行**：`node scripts/check-release-hygiene.mjs --mode release` 需要真实
   `dist-backend`、`release-manifest.json`、native provenance/evidence；本任务
   **未执行 release 模式**，因此不得把本文件当作“生产路径已无明文默认”或
   “发布就绪”的证明。CI 模式结果见 §5 与证据文档（PASS，但 6 waived/2 skipped）。

## 4. 日志脱敏政策（草案 + 现状缺口）

### 4.1 敏感字段类别

| 类别 | 示例（不写真实值） | 处理要求 |
|---|---|---|
| Authorization / Bearer | `Authorization: Bearer <token>` | 整体替换为 `Bearer [redacted]` |
| 口令类 | `password` / `passwd` / `secret` 字段 | 字段值替换为 `[redacted]` |
| 令牌类 | JWT/refresh/forgot/confirm、`token`、`cookie` | 字段/查询值替换 |
| API key | `apiKey`/`api_key`、`X-API-Key` | 字段/头替换 |
| SAS / 预签名 | `sig`、`se`、`sp`、`sv`、`spr`、`srt`、`ss`、`st`、`sip`、`si`、`sr`、`sn`、`skoid`、`sktid`、`skt`、`ske`、`sks`、`skv` | 查询参数值替换；访问日志不记录查询串 |
| 私钥/PEM | `-----BEGIN ... PRIVATE KEY-----` | 不得进入日志；发现即视为事件 |
| tile 签名参数 | `edge_sig` / `edge_exp` | 视为短期凭证，不记录完整 URL 查询串 |

### 4.2 可复用现有模式（bench harness，非产品日志）

`scripts/bench/lib/report.mjs:207-232` 的 `redactSecrets` 已实现：

- 递归对象，键名匹配
  `password|passwd|secret|token|apikey|api_key|authorization|sas|sastoken|cookie`
  → `[redacted]`；`x-api-key*` 前缀 → `[redacted]`；
- 字符串替换 `Bearer ...`、`(password|passwd|secret|token|api_key)=...`、SAS
  查询参数（`sig|se|sp|sv|spr|srt|ss|st|sip|si|sr|sn|skoid|sktid|skt|ske|sks|skv`）；
- 深度上限 12。

该实现只用于冷开 benchmark 报告，**不是产品日志/审计日志的脱敏实现**。

### 4.3 现状与缺口

- 已存在：`docs/operations/RELEASE-EDGE.md` §3 规定 nginx 访问日志只记录
  method/URI/request-id，**不记录查询串**，避免 signed tile 与 Azurite SAS 入日志。
- **未实现/未验证**：modeling-server、imodelhub、webhook-agent、BFF、web 的
  结构化日志脱敏；日志 schema/保留/告警属于 SEC-007（deferred-by-P17）；无
  集中审计与敏感字段回归测试。→ 登记为 **SEC-004 gap**（不声称完成）。
- 未来实现的最低要求（建议，不是已批准设计）：默认拒绝敏感字段；结构化 +
  白名单字段；禁止 dump env/headers；对 `redactSecrets` 类别建立单元测试夹具；
  文档/错误响应同样脱敏；日志访问最小权限。

## 5. 扫描方法与证据摘要

- 证据文档：[`docs/evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md`](../evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md)
- 执行时间：2026-12-14 16:12–16:14（+0800）；仓库 HEAD
  `3689f915e0dcbca21d11714cb1626eccf321df4a`（分支
  `docs/m14-a0-slot-governance`；HEAD 由 `.git/HEAD` + `.git/refs` 只读解析，
  未运行 git 命令）。
- 命令与结果（详见证据文档）：
  1. `rg` 提供商令牌/私钥模式（AKIA、私钥头、`sk-`、`ghp_`、`github_pat_`、
     `xox[baprs]-`）→ **3 命中，全部为测试夹具**（`scripts/dr/*.test.mjs` 的
     `AKIA...` 示例/断言）。
  2. `rg` 敏感键字面赋值模式（password/secret/token/API key 等）→ **195 行命中 /
     83 文件**；逐值检查 64 个不同值，全部为源码标识符/类型名、测试夹具或文档
     示例；其中 15 行含数字的字面值逐条判定，仍为夹具/标识符。
  3. `node scripts/check-release-hygiene.mjs --mode ci --format markdown` →
     **exit 0，PASS（0 error / 0 warning / 6 waived / 2 skipped）**。
  4. Azurite well-known key 出现位置（仅记录文件:行，值不回显）：dev compose、
     generate-env、hygiene 检查器常量、DR 脚本/测试、上游 itwinjs-core 测试/示例；
     其中发布相关面由 local/ci waiver 覆盖，release 模式不接受 waiver。
- 结论（限定范围）：**本次扫描范围内未发现高危真实凭据命中**；发现 1 个需
  复核的文档示例项（见 §6）与既有 dev/CI waiver 债务。**不得写成“全平台无
  高危”**。
- 未执行：git 历史扫描、私有仓、部署 secret store、CI secrets、容器镜像、
  gitleaks/trufflehog/detect-secrets、release 模式 hygiene、真实栈/日志脱敏测试。

## 6. 风险与缺口登记（不修复代码）

| ID | 风险 | 证据/位置 | 判定 | owner 角色 | 关闭条件 |
|---|---|---|---|---|---|
| R-SEC-004-01 | 文档中出现字面 `X-API-Key` 示例值（未在运行时配置中发现同值） | `docs/Deployment-Guide.md:209,535-536,614,620-628` | 文档示例，**需复核是否曾为 live 凭据**；值不在本文件回显 | 文档 owner + 安全 owner | 改为 `<IMODELHUB_API_KEY>` 占位；如曾使用则按 runbook 轮换并记录 |
| R-SEC-004-02 | 产品日志脱敏未实现/未验证 | §4.3 | **gap** | SP3/SP5/SP8 日志 owner | 结构化脱敏实现 + 回归测试 + 审计证据 |
| R-SEC-004-03 | dev Azurite well-known key / dev postgres 弱默认仍在 local/ci waiver | `scripts/release-hygiene-waivers.json`（3 条 2026-12-31 到期） | 已知 local/CI 债务；release 拒绝 | 发布 owner + 安全 owner | 到期前迁移真实 secret 注入或带 owner/期限续期；release 不得依赖 |
| R-SEC-004-04 | 无 git 历史密钥扫描与专用 secret scanner | §1、§5 | 未执行/未配置 | 安全 owner | 引入 gitleaks/trufflehog 等并跑 baseline |
| R-SEC-004-05 | service-token client secret 未进入 `release-profile.json requiredInputs` | `deploy/release/release-profile.json`（无对应项）；RELEASE-EDGE §5 残余 | release 仍为 legacy 共享 key | SP5/发布 owner | 启用 service-token 时纳入 requiredInputs 与轮换 |

## 7. 不宣称清单

- 不宣称“全平台无高危密钥”：扫描仅覆盖公开仓工作树的指定范围。
- 不宣称配置 schema 已机器强制或配置总线已统一；本文只是登记表。
- 不宣称日志脱敏已实现/已测试；仅登记政策与现有 bench 工具模式。
- 不宣称轮换 runbook 已演练；见配套 runbook 的“未演练”声明。
- 不宣称生产路径已无明文默认或已通过 release 门；release 模式 hygiene 未执行。
- 不宣称任何 secret 已轮换、任何风险已关闭；未改代码/配置/CI/compose/waiver。
- 不宣称 Legal/许可结论；ACIS/libslvs/第三方许可仍按 ADR-G0-19 与 EXCEPTIONS。

## 8. 关联任务与验收对照（SEC-004）

| 验收点（registry） | 本文对应 | 结论 |
|---|---|---|
| secret 扫描无高危 | §5；证据文档命令/范围/命中/未执行 | 本次扫描范围内无高危真实凭据；有 1 项文档示例待复核；**非全平台结论** |
| 配置 schema | §2.1/§2.2 变量表（敏感级/必填/默认/来源/消费方/生产限制） | 已登记（文档级） |
| 日志脱敏 | §4 政策 + 现有 `redactSecrets` 模式 + 缺口 | 政策已登记；**实现未完成** |
| 轮换 runbook | 配套 `A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md` | 已交付；**未演练/未执行** |
| 生产路径无明文默认 | §3；release compose/profile/waiver 规则 | release 契约层面无默认；**release 门未执行**，不作就绪声明 |

# SEC-004 密钥轮换 Runbook（类别级，未演练）

> 日期：2026-12-14
> 槽位：A0（治理 / 接口 / 许可 / 人员）
> 状态：**A0 工程侧交付（E0）；草案 runbook；未演练、未执行；非批准政策、非发布、非法律意见**
> 关联 taskId：SEC-004
> 证据等级：E0（文档）；本文不产生轮换证据
> 配套：[`A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md`](./A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md)

**本 runbook 未演练/未执行。** 文中周期均为建议（相对表达），尚未获 Owner/
安全 owner 批准；不得把本文当作已生效的轮换政策或已完成的安全控制。

## 1. 密钥清单（类别级，不写值）

| # | 类别 | 变量/位置（仅名字） | 主要消费方 | 存储/注入 | 轮换影响 | 备注 |
|---:|---|---|---|---|---|---|
| 1 | JWT/会话签名 | `AUTH_JWT_SECRET`（dev）/ `RELEASE_AUTH_JWT_SECRET`（release） | imodelhub | secret store → 容器 env | 旧 JWT 全部失效；用户需重新登录 | 轮换窗口需协调前端 |
| 2 | refresh 令牌签名 | `AUTH_REFRESH_SECRET` / `RELEASE_AUTH_REFRESH_SECRET` | imodelhub | 同上 | 旧 refresh 令牌失效 | 与 JWT 同一批次更易运维 |
| 3 | forgot 令牌签名 | `AUTH_FORGOT_SECRET` / `RELEASE_AUTH_FORGOT_SECRET` | imodelhub | 同上 | 进行中的重置链接失效 | 可独立轮换 |
| 4 | 邮箱确认令牌签名 | `AUTH_CONFIRM_EMAIL_SECRET` / `RELEASE_AUTH_CONFIRM_EMAIL_SECRET` | imodelhub | 同上 | 进行中的确认链接失效 | 可独立轮换 |
| 5 | service token client secret | `IMODELHUB_SERVICE_CLIENT_SECRET` | modeling-server | env/secret store | service-token 调用 401；不回退共享 key | 当前 release 未启用；启用前需纳入 requiredInputs |
| 6 | WA service token client secret | `WEBHOOK_AGENT_SERVICE_CLIENT_SECRET` | webhook-agent | env/secret store | baseline data-plane 调用失败 | 当前 legacy 残余 |
| 7 | checkpoint worker client secret | `CHECKPOINT_WORKER_HUB_SERVICE_CLIENT_SECRET`（仓外项目） | checkpoint-worker | secret store（仓外） | checkpoint 路由失败 | 不在公开仓可检查范围 |
| 8 | Webhook HMAC | `WEBHOOK_SECRET` / `RELEASE_WEBHOOK_SECRET` | imodelhub、webhook-agent、平台订阅 | secret store → env | 验签失败；事件重放风险 | 需与 Hub webhook 订阅同源 |
| 9 | 存储账号密钥 / SAS 根 | `AZURITE_ACCOUNT_KEY` / `RELEASE_AZURITE_ACCOUNT_KEY` | MS、imodelhub、webhook-agent | secret store → env | 旧 SAS 在有效期内仍可用；需吊销/等待过期 | 生产用托管对象存储 key；dev well-known 仅 local/ci |
| 10 | Hub 共享 API key | `IMODELHUB_API_KEY`（并映射 `AGENT_API_KEY`/`INTERNAL_API_KEY`）/ `RELEASE_HUB_API_KEY` | imodelhub、webhook-agent、MS | secret store → env | 共享 bearer 失效；所有持有方需同步 | 长寿命共享 key 是已知残余（RELEASE-EDGE §5） |
| 11 | 管理员种子口令 | `IMODELHUB_ADMIN_PASSWORD` / `RELEASE_ADMIN_PASSWORD` | imodelhub seed admin | secret store → env | 新种子生效；已存在账号不自动改密 | 上线后单独管理管理员账号 |
| 12 | CSRF / 后端入站 key | `CSRF_SECRET`、`BACKEND_API_KEY` | modeling-server、webhook-agent | env（dev） | 相关请求被拒 | 仅开发/内网；release 不使用 |
| 13 | DB 口令 | `HUB_DATABASE_PASSWORD` / `RELEASE_POSTGRES_PASSWORD` | postgres、imodelhub | secret store → env | 旧连接断开；需连接池重连 | 建议维护窗口 |
| 14 | TLS 私钥 | `RELEASE_TLS_KEY_FILE`（宿主受限路径） | nginx 只读挂载 | 证书管理系统/secret store | reload 后新证书生效；旧私钥吊销 | 仓库/镜像内不得出现 PEM |
| 15 | signed tile secret | `RELEASE_TILE_SIGNING_SECRET` | nginx `secure_link`、tile URL 签名方 | secret store → env | 旧链接在 TTL 内仍可能有效；签名方必须同批切换 | 必须先双写/灰度再吊销旧值（RELEASE-EDGE §4.1） |
| 16 | Azurite 开发 key | `AZURITE_ACCOUNT_KEY`（well-known） | dev compose/MS/Hub/WA | dev `.env`/compose 默认 | 仅本地 | local/ci waiver 2026-12-31 到期；不进入 release |

> 上述列表是类别级清单，不含任何真实值；`RELEASE_ENV_FILE` 内容视同机密，
> 不得提交或打印。

## 2. 生命周期：生成 / 托管 / 注入 / 存储

| 阶段 | 要求 | 现状 |
|---|---|---|
| 生成 | 使用 CSPRNG；`generate-env.ps1` 的 `New-Hex 16/32` 使用 `RandomNumberGenerator`；release 密钥由 secret store 生成；禁止人工弱口令 | dev 生成器已如此；release store 选型未定（RELEASE-CHECKLIST §0.2 人类决策） |
| 托管 | 生产密钥托管在 secret store/KMS/HSM；签名密钥（cosign/attestation）在 KMS/HSM；最小权限、审计 | **未选定/未实现**；RELEASE-CHECKLIST 将托管/注入/轮换周期列为人类决策 |
| 注入 | compose `${RELEASE_*:?}` + `--env-file`（`release.env` 不提交）；K8s `secretRef`；TLS 只读 bind mount；禁止构建参数/镜像烘焙/日志 | 配置契约存在；真实注入未执行 |
| 存储 | 仓库不存真实值（`.gitignore` 排除 `.env`/`.env.*`、`/deploy/release/*.env`、`/deploy/k8s/secret.yaml`、playwright auth、`.drill/`）；宿主受限路径仅 TLS 私钥 | 已配置忽略规则；无 secret store 实现 |

## 3. 轮换触发与建议周期（相对表达，未批准）

**触发条件**：

1. 泄露或疑似泄露（立即；按事件处理，不等计划周期）。
2. 人员/角色变更（知晓密钥的主体变化）。
3. 计划到期（按下列建议周期）。
4. 供应商/CA/Hub 要求或平台强制。
5. 安全事件、异常访问、审计发现。

**建议周期**（待 Owner/安全 owner 批准；不写日历日期）：

| 密钥类别 | 建议周期（相对） | 说明 |
|---|---|---|
| JWT/refresh/forgot/confirm | 每 90 天 | 与令牌寿命和登录中断窗口权衡 |
| Hub 共享 API key / webhook secret | 每 90 天 | 共享 key 权限大，建议更短并推动 service-token |
| service token client secrets | 每 90 天 | 启用后执行；失败必须 fail-closed |
| DB 口令 | 每 180 天 | 维护窗口内执行 |
| TLS 证书/私钥 | 按 CA 有效期提前续期 | 到期前完成 `nginx -t` 与 reload |
| signed tile secret | 每 90 天 | 先双写/灰度再吊销旧值；与签名方同批 |
| 管理员种子口令 | 首次登录后立即更换，此后每 90 天 | 种子值不应长期使用 |
| Azurite 开发 key | 不轮换（仅本地） | waiver 到期时迁移到真实存储或续期登记 |

## 4. 轮换程序（双写 → 切换 → 吊销 → 验证 → 回滚）

### 4.1 通用步骤

1. **准备**：记录变更单（密钥类别、版本标识、消费方、计划窗口、回滚人角色）；
   **不记录值**。确认 secret store 可回滚到旧版本。
2. **生成**：secret store 生成新版本，标记为新 current（未切换）。
3. **双写/双接受（能力允许时）**：尽量让验证方同时接受新旧值；**当前实现
   未验证是否支持多 key/多 secret**（见 4.2），不支持时使用受控停机窗口并显式
   记录。
4. **切换**：注入新值到消费方；重启/reload 使配置生效；先灰度一个实例/一个
   消费方，再全量。
5. **吊销旧值**：确认无旧值流量后禁用/删除旧版本；观察鉴权失败指标与回滚窗口。
6. **验证**：执行 §5 命令与业务冒烟；确认日志/审计无敏感值。
7. **回滚**：若失败，恢复 secret store 旧版本并回注旧值；JWT/refresh/tile 类
   回滚会带来令牌/链接失效，需在变更单写明。

### 4.2 类别特定注意事项

| 类别 | 双写可行性 | 注意 |
|---|---|---|
| JWT/refresh/forgot/confirm | **未验证** | 若验证方不支持多密钥，只能协调窗口切换；`docker-compose.yml:212,218` 记载“轮换后存量令牌失效，重新登录即可” |
| Hub 共享 API key | **无多值机制（未验证）** | Hub/WA/MS 必须同一窗口切换；失败时所有共享 key 路由同时受影响 |
| Webhook secret | **未验证** | 需与 Hub webhook 订阅、WA 配置同批更新；否则验签失败 |
| service token client secret | 未启用/未验证 | Hub service client 重新 provision 时使用；失败不回退共享 key |
| DB 口令 | 无“双写”，靠连接生命周期 | 创建/更新角色口令后，旧连接在池中可能继续；需重启/排空 |
| 存储账号 key | 可保留旧 key 一段时间（取决于后端） | 旧 SAS 在签名有效期内仍可访问；必须等待过期/撤销 |
| TLS 私钥 | 可并存证书文件；reload 切换 | 先验证新证书链，再 reload；吊销/OCSP 状态由证书系统管理 |
| signed tile secret | RELEASE-EDGE §4.1 要求**先双写/灰度再吊销旧值** | nginx 与签名方必须同源切换；MD5 `secure_link` 仅过期门禁 |
| Azurite dev key | 不适用 | 本地 only；不得进入 release |

## 5. 验证命令与证据（按环境执行，未在本任务执行）

```bash
# 静态/配置面
node scripts/check-release-hygiene.mjs --mode ci --format markdown
node scripts/check-release-hygiene.mjs --mode release \
  --manifest release-manifest.json --expected-source-commit <sha> --expected-tag <tag>

# compose 渲染（需真实 secret store env 与镜像 digest）
docker compose -f docker-compose.release.yml \
  --env-file deploy/release/release.env \
  --env-file deploy/release/release-images.env config --quiet

# TLS（真实证书就位后）
docker compose -f docker-compose.release.yml \
  --env-file deploy/release/release.env \
  --env-file deploy/release/release-images.env run --rm --no-deps nginx nginx -t
```

运行时冒烟（由发布/运维环境执行）：登录、刷新令牌、忘记密码、邮箱确认、
webhook HMAC 回调、Hub API key 管理路由、对象存储读写/SAS、signed tile
未签名 403 / 过期 410 / 有效 200、DB 连接与健康检查。**本任务未执行上述任何
命令/探针。**

审计要求：变更单记录密钥类别、版本标识、消费方、执行角色、时间、工单与回滚
结果；**不记录任何密钥值**；失败/401/403/验签失败纳入告警。

## 6. 责任角色（不写人名）

| 角色 | 责任 |
|---|---|
| 发布 owner | 决定发布窗口、secret store 注入与回滚；执行发布门 |
| 安全 owner | 批准周期/例外、事件响应、审计 |
| Hub owner | JWT/refresh/forgot/confirm、webhook 订阅、admin 种子、Hub API key |
| 后端 owner | modeling-server/service-token/DB/BACKEND_API_KEY/CSRF |
| 运维/平台 owner | secret store、DB、对象存储、证书、nginx/tile signing |
| 独立验证（QA/runner） | 复核轮换证据，不参与实现自证 |

## 7. 演练频率与当前状态

- 建议：桌面演练每季度一次；非生产环境实际轮换演练每两个季度一次；TLS 续期
  按证书周期；事件后复盘。均为相对表达，未批准。
- **当前状态：本 runbook 未演练、未执行**；无演练记录、无计时、无回滚证据。
- 首次演练至少覆盖：JWT 家族一个密钥、webhook secret、DB 口令、TLS reload、
  signed tile secret（含签名方联动与 403/410 验证）。

## 8. 不宣称清单

- 不宣称本文是已批准的轮换政策；周期/角色分工待 Owner/安全 owner 批准。
- 不宣称任何密钥已轮换、已托管到 secret store、或已实现双写/多版本。
- 不宣称本 runbook 已演练或验证；所有验证命令均未执行。
- 不宣称 release 门通过或生产就绪；`--mode release` 本次未运行。
- 不宣称 Legal/许可结论；不写私有仓路径、密钥值或 native 证据。

## 9. 关联任务与验收对照（SEC-004 轮换 runbook）

| 验收点（brief） | 本文对应 | 结论 |
|---|---|---|
| 密钥清单（类别级，不写值） | §1（16 类） | 已登记 |
| 生命周期：生成/托管/注入/存储 | §2 | 已描述；托管选型未定 |
| 轮换触发与建议周期（相对表达） | §3 | 已给出；**未批准** |
| 双写→切换→吊销→验证→回滚 | §4（含类别特定限制） | 已描述；多 key 能力未验证 |
| 审计与日志要求 | §5 | 已描述；未执行 |
| 责任角色（不写人名） | §6 | 已登记 |
| 验证命令/证据 | §5 | 命令列出；**未执行** |
| 明确“未演练/未执行” | 头部、§7、§8 | 满足 |

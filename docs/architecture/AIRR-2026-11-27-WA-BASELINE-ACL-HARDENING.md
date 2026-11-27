# AIRR：WA baseline 容器 ACL 加固 + dev `/azurite` 收敛（B3 安全缺口）

- 日期：2026-11-27
- Owner：平台安全 / WA / 发布（角色；owner directive 见下）
- 关联：`B3.1g-NEGATIVE-MATRIX-2026-11-24.md` §11（T4 storage fail/security gap）、
  `P1-STATUS-2026-11-25.md` §14/§15、`deploy/default.conf.template`、
  `deploy/release/nginx-tls.conf.template`、`docs/operations/RELEASE-EDGE.md`
- 影响仓：私有 `luban-backend/webhook-agent`（ACL/回填工具 + 测试）、公共
  `deploy/default.conf.template`/`apps/web/vite.config.ts`（dev `/azurite` 收敛）与文档。
  `shared`/`itwinjs-core`/Hub schema/native/契约不改。
- 是否需要 ADR：**否**。不改公共 RPC/shared 契约/schema/数据迁移/native/渲染/求解器；
  ACL 与 dev 代理是安全修复，不是新接口。P0-04 用本 AIRR 作为开工门。
- **Owner directive（2026-11-27）**：owner 选择“立即修复”B3 storage 匿名读取安全缺口；
  本 AIRR 经该指令批准，实施保持本地提交、默认安全、无 push/publish。

> **状态：Owner-approved（2026-11-27）/ 首切片实施中。**
> 本修复只关闭 **development/default nginx（及 Vite dev）** 的匿名 baseline 读取面；
> 不宣称生产 Azure 账号配置、release/live edge 或 tile 逐用户鉴权已闭环。

## 1. 目标与验收

### 1.1 问题

B3.1g T4 探针发现：WA 创建 baseline 容器时使用 **public blob access**；在
development/default nginx profile 下，经 `/azurite/<account>/<container>/<blob>`
匿名请求可读取该容器（等价 ACL 容器实测 200）。这是 baseline 数据的匿名读取面。
T4 同时确认：release edge 模板对非 tile `/azurite/` 已静态配置 404、tile 需
`edge_exp`/`edge_sig`，但 release/live 未 probe。

### 1.2 验收（全部需真实证据）

1. 新建 baseline 容器的 ACL 为 **private**（无 public blob/container access）。
2. 既有 public baseline 容器可由受支持的 **backfill** 命令改为 private；命令默认
   dry-run，`--apply` 才写，可审计、可重复。
3. development/default nginx **非 tile** `/azurite/...` 不再代理到 Azurite（返回 404）；
   tile 路径保持既有代理与 404→204 哨兵，SAS 行为不变。Vite dev 代理同样只放行
   tile 路径（若实现成本过高，明确记录 Vite dev 仅 loopback 且不改变，并在验收中列出）。
4. WA baseline 生成/上传/read-back 仍成功；MS/编辑器读取 baseline/打开 briefcase 仍成功。
5. 匿名经 dev nginx 请求 baseline 路径不能得到 200；带 account key/SAS 的授权路径仍可用。
6. 单测/配置静态测试/真实隔离栈 canary；无默认不安全开关；无新例外；无 push。

### 1.3 非目标

- 不修 tile 的 bearer SAS/逐用户授权（仍为 B3 unproven/known gap）。
- 不验证/修改生产 Azure 账号级 public access 设置、release PKI 或 tracked deployment compose；
  这些保持 open，由 release/owner 验证。
- 不实现 C5 lease、不改变 C7 默认 `off`、不改 Hub schema/API。
- 不删除既有容器/数据；ACL 回填只改 access policy。

## 2. 关联能力与复用

| 能力 | 现有实现 | 复用方式 |
|---|---|---|
| baseline 容器创建/上传 | WA baseline generator（CloudSqlite + Azurite/Azure） | 只改容器 ACL；SAS 写/读流程、metadata、upload/read-back 不变 |
| 容器读写授权 | WA 现有 write/read SAS（CloudSqlite） | 不改 SAS 权限集；私有 ACL 后授权访问仍走 SAS/account key |
| 既有容器 | Azurite/Azure container access policy | 新 backfill 命令遍历并 `setAccessPolicy(private)`；默认 dry-run |
| dev `/azurite` | `deploy/default.conf.template` 通用代理 + tile 特例 | 移除非 tile 代理（404），保留 tile 正则/哨兵 |
| Vite dev `/azurite` | `apps/web/vite.config.ts` 通用代理 | 若可行，按路径仅放行 `/tiles/`；不改变生产构建 |
| release edge | `deploy/release/nginx-tls.conf.template` 已有非 tile 404 + tile 签名 | 不修改；作为 dev 收敛的参考 |

## 3. 跨仓影响

| 仓/层 | 变更 | 风险/回滚 |
|---|---|---|
| WA | 容器创建 private；既有容器 backfill 工具；单测 | 只影响 baseline 读取面；回滚见 §6 |
| 公共 deploy | dev nginx 非 tile `/azurite` 404 | 若误伤非 tile 使用，回滚模板；搜索确认浏览器仅用 tile 路径 |
| 公共 web dev | Vite dev 代理仅 tile（可选） | 仅本地开发；回滚 config |
| MS | 无源码改动（消费 SAS/account key） | 需真栈验证 baseline 打开 |
| Hub | 无改动 | — |
| shared/native | 无改动 | — |

## 4. 数据/安全/事务

- ACL 变更不是数据迁移；不改容器内容/manifest/checkpoint。既有容器 policy 可逆。
- 新容器创建：省略 public `access`（private 默认）；metadata 保持 CloudSqlite 必需字段。
- 既有容器：`setAccessPolicy()`（无 public access）幂等；backfill 先 list，再 dry-run 输出，
  `--apply` 逐容器执行并记录结果；失败不删除容器、不阻断读。
- 审计：记录容器名、旧/新 access、结果、时间；不记录 SAS/密钥。
- fail-closed：ACL 设置失败时 baseline 生成应失败/告警，而非回落 public（新容器创建失败
  即失败；既有容器 hardening 失败记录并继续，由 operator 处理）。
- 不做“公开 ACL + 网关鉴权”的混合回退；默认必须 private。

## 5. 撤销/Undo 与 HITL

- 本修复不改变 undo/redo 所有权；baseline 生成不是用户编辑事务。
- ACL 收紧是可逆的安全操作；不做自动删除。若需恢复 public（不推荐），必须显式
  operator 命令/变更记录，不在本切片提供自动恢复。
- dev nginx/Vite 路径收敛是配置变更，回滚为模板/config revert；不涉及数据。

## 6. 测试证据

| 层级 | 证据 | 状态 |
|---|---|---|
| WA 单测 | 新容器 create 不带 public access；既有容器 setAccessPolicy 调用；backfill dry-run/apply | 待实现 |
| dev nginx 静态测试 | 非 tile `/azurite` 不 proxy；tile 路径保留 | 待实现 |
| 隔离真栈 canary | fresh Azurite/nginx/WA（真实 baseline 生成 + read-back）；ACL=private；匿名 baseline 非 200；SAS/account key 读取成功；tile 路径不回归 | 待实现 |
| MS 端到端（可行时） | 用隔离 Hub/MS 打开同一 baseline/briefcase | 待实现/若成本高记录未证 |
| 回归 | WA 全量测试/tsc/lint；公共 config 测试；B3 matrix 复测 | 待实现 |

## 7. 回滚与发布

- WA 代码回滚：恢复容器创建行为并重新部署；既有容器若已 private，需显式 set public
  才能恢复旧匿名面（不自动）。
- dev nginx/Vite 回滚：git revert 模板/config。
- 无 schema/迁移/tag/发布；默认安全姿态在修复后保持 private/404；本地提交，不 push。
- 发布前提：真实 canary 通过 + 评审；本 AIRR 不构成发布证据。

## 8. 评审结论

- 复用矩阵：完成（复用现有 CloudSqlite/SAS/nginx tile 特例，不造第二套存储）。
- 跨仓影响：WA + 公共 dev config/docs；Hub/shared/native 不改。
- P0 例外：无新增；`EXCEPTIONS.md` 27 条不变。
- ADR：不需要（无新契约/schema/迁移）。
- Owner 签字：**2026-11-27 owner directive「立即修复」**（决策包选项）。
- ARB：不需要（非契约/架构变更）；安全评审由本 AIRR + canary + 代码评审覆盖。
- 结论：**Owner-approved；实施中；完成后更新 B3 matrix/P1-STATUS/board，仍不勾 Gate。**

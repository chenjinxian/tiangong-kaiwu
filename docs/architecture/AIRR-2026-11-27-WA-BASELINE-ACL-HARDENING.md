# AIRR：WA baseline 容器 ACL 加固 + dev `/azurite` 收敛（B3 安全缺口）

- 日期：2026-11-27
- Owner：平台安全 / WA / 发布（角色；owner directive 见下）
- 关联：`B3.1g-NEGATIVE-MATRIX-2026-11-24.md` §11.8（T4 storage fail/security gap 的
  加固复测）、`P1-STATUS-2026-11-25.md` §16、`deploy/default.conf.template`、
  `deploy/release/nginx-tls.conf.template`、`docs/operations/RELEASE-EDGE.md`
- 影响仓：私有 `luban-backend/webhook-agent`（ACL/回填工具 + 测试）、公共
  `deploy/default.conf.template`/`apps/web/vite.config.ts`（dev `/azurite` 收敛）与文档。
  `shared`/`itwinjs-core`/Hub schema/native/契约不改。
- 是否需要 ADR：**否**。不改公共 RPC/shared 契约/schema/数据迁移/native/渲染/求解器；
  ACL 与 dev 代理是安全修复，不是新接口。P0-04 用本 AIRR 作为开工门。
- **Owner directive（2026-11-27）**：owner 选择“立即修复”B3 storage 匿名读取安全缺口；
  本 AIRR 经该指令批准，实施保持本地提交、默认安全、无 push/publish。

> **状态：Owner-approved（2026-11-27）/ 已实施并完成隔离 canary（本地提交）。**
> 本修复只关闭 **development/default nginx（及 Vite dev）** 的匿名 baseline 读取面；
> 不宣称生产 Azure 账号配置、release/live edge、编辑器 UI/浏览器、逐用户 Hub ACL
> 或 tile 逐用户鉴权已闭环。
> 实施与证据见 §9。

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
4. WA baseline 生成/上传/read-back 仍成功；MS 读取 baseline/打开 briefcase 仍成功
   （真实 Hub+MS `downloadBriefcase`/`openBriefcase`；编辑器 UI/浏览器未跑）。
5. 匿名经 dev nginx 请求 baseline 路径不能得到 200；带 account key/SAS 的授权路径仍可用。
6. 单测/配置静态测试/真实隔离栈 canary；无默认不安全开关；无新例外；无 push。

**实施结果（2026-11-27/28）**：1/2/3/4/5/6 均已由单测 + 隔离 canary 证明（§9）：
WA 生成/上传/read-back 成功，且隔离 Hub+MS 用真实 `downloadBriefcase`/
`openBriefcase` 打开私有 baseline（briefcaseId 2、changeset 0、4 MiB）。
**未证**：编辑器 UI/浏览器、MS 在 B3 enforce/逐用户 Hub ACL 下的行为、生产
Azure 账号级 public access、release/live edge、tile 逐用户鉴权。故本 AIRR 改的是
**dev/default profile 的匿名读取面**，不是存储面全部关闭。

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
  即失败；**实施时既有容器 hardening 失败也直接失败并通知 Hub**，强于草案的“记录并
  继续”；backfill 则逐容器记录失败并继续，由 operator 处理）。
- **backfill 作用域**：只处理 metadata `containertype=cloud-sqlite` 的 baseline 容器；
  Hub/tile/其它容器记为 `skipped`，不读 policy、不写、不删。
- **保留 stored access policy**：hardening 用 `setAccessPolicy(undefined, 既有
  signedIdentifiers)`，不得用无参调用清空容器 ACL；读取失败即失败。
- 不做“公开 ACL + 网关鉴权”的混合回退；默认必须 private。

## 5. 撤销/Undo 与 HITL

- 本修复不改变 undo/redo 所有权；baseline 生成不是用户编辑事务。
- ACL 收紧是可逆的安全操作；不做自动删除。若需恢复 public（不推荐），必须显式
  operator 命令/变更记录，不在本切片提供自动恢复。
- dev nginx/Vite 路径收敛是配置变更，回滚为模板/config revert；不涉及数据。

## 6. 测试证据

| 层级 | 证据 | 状态 |
|---|---|---|
| WA 单测 | 新容器 create 不带 public access；既有容器 hardening（含 signed identifier 保留）；backfill dry-run/apply/幂等/非 baseline skip | **通过**：16 files / 126 tests；新增 ACL/backfill 用例全绿 |
| dev nginx 静态测试 | 非 tile `/azurite` 不 proxy（精确/正则 404）；tile 正则 + 404→204 保留 | **通过**：`node --test scripts/test/release-edge.test.mjs` 11/11；Vite guard `vitest` 26/26 |
| 隔离真栈 canary | fresh Azurite + tracked dev nginx + 真实 WA 生成/上传/read-back；ACL=private；匿名 baseline 非 200；SAS/account key 读取成功；tile 不回归；backfill dry-run/apply | **通过**（§9.2–§9.4）；release/live 与生产账号未证 |
| MS 端到端 | 隔离 Hub+MS `downloadBriefcase`/`openBriefcase` 打开私有 baseline | **通过（MS）**：真实 Hub JWT、101、briefcaseId 2/changeset 0、4 MiB、`listPartStudios` 0；隔离 Azurite 读 SAS `sp=rl` 200、匿名 403；编辑器 UI/浏览器未跑 |
| 回归 | WA 全量测试/tsc；公共 config 测试；B3 matrix 复测 | **通过**：WA tsc + 126 tests；public 11/11 + Vite 26/26 + web tsc；B3 §11.8 |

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
- 结论：**Owner-approved；已实施并完成隔离 canary；B3 matrix/P1-STATUS/board
  已更新，仍不勾 Gate。**

## 9. 实施结果（2026-11-27，本地提交）

### 9.1 变更

| 仓/层 | 变更 |
|---|---|
| 私有 WA | baseline 生成路径：新容器 create **不带 public access**；既有容器在写入前用 `setAccessPolicy(undefined, signedIdentifiers)` 强制 private（保留 stored access policy），已 private 不改写；任何失败向生成调用方抛出（含 hardening 后复读仍非 private；fail-closed，Hub failure 通知照旧）。新增 ACL 辅助模块与受支持的 backfill CLI：默认 dry-run，`--apply` 才写；只处理 metadata `containertype=cloud-sqlite`，其它容器 `skipped`；输出 container/before/after/result/summary；不删除数据、不打印 key/SAS。SAS 权限集、上传、read-back 逻辑未改。 |
| 公共 deploy | `deploy/default.conf.template`：移除通用 `/azurite/` 代理；`= /azurite`、`= /azurite/`、其它非 tile `^/azurite/` 返回 404；tile 正则、前缀剥除、404→204 哨兵不变。release edge 模板未改。 |
| 公共 web dev | `vite.config.ts` 的 `/azurite` 代理新增 `bypass`：仅 `/azurite/<account>/<container>/tiles/` 转发；其它路径本地 404（测试覆盖的 path guard）。生产构建不变。 |

### 9.2 隔离栈（真实 canary）

- 新 compose 项目 `p1-p2-s1`：fresh Azurite（独立 volume，回环 `127.0.0.1:12100`）
  + tracked `deploy/nginx.conf` / `deploy/default.conf.template`（回环
  `127.0.0.1:12331`）+ dummy `web:3000`；无 Hub/MS/BFF，未碰 live
  `tiangong-kaiwu-*`。
- WA 用真实生产源码 + fresh env：真实 `SnapshotDb` 空 baseline → 真实 CloudSqlite
  上传 → 真实 read-back（4,194,304 bytes）。WA host 也以 fresh env 启动并
  `GET /health`=200；因 iModelJs profile 进程全局，启动后停止再做生成进程。

### 9.3 真实 baseline ACL 与访问路径

| Probe | 实测 |
|---|---|
| WA 创建的容器 `getAccessPolicy` | **private**（无 `blobPublicAccess`） |
| 匿名直连 Azurite baseline blob | **403 `AuthorizationFailure`**（Azurite） |
| 匿名经 dev nginx `/azurite/<acct>/<container>/<blob>` | **404**（nginx；不再到 Azurite） |
| 授权 read SAS 直连 | **200** |
| 授权 account key 读取 | **200**，4,194,304 bytes（与 read-back 一致） |
| `= /azurite`、`/azurite/`、容器路径、非 tile blob | **404**（nginx） |
| tile blob 无 SAS / 带容器 SAS / 缺失 tile + SAS | **403 / 200 / 204**（哨兵） |
| tile 容器非 tile 路径 | **404**（nginx） |

对照：同一 `cloud-sqlite` metadata、以 `access:'blob'` 创建的容器在修复前
匿名直连 **200**、经 nginx **404**；说明 200 的来源是容器 ACL，而不是 nginx
绕过。

### 9.4 backfill 与既有容器硬化

- dry-run：public 容器 `would-change` 但 ACL/匿名 200 不变；`--apply`：ACL
  `blob`→`private`，匿名直连 **200→403**，经 nginx **404**；第二次 `--apply`
  `changed=0`（幂等）。
- 非 baseline 容器（metadata `containertype=tile-canary`）为 `skipped`，未读
  policy、未写；其 tile 行为不回归。
- 带 stored access policy 的 public 容器 hardening 后 `signedIdentifiers=1`
  仍保留（容器 ACL 未被清空）。
- 既有 public baseline 容器在**真实生成路径**再次上传前被硬化：生成前故意
  public 匿名 200 → 重新 `_createCloudContainerAndUpload` 日志
  `hardened from blob to private (signed identifiers preserved: 1)` → 上传、
  read-back 4 MiB 成功 → 匿名直连 403 / nginx 404。

### 9.5 隔离 Hub+MS 打开私有 baseline（2026-11-27/28）

第二个隔离 compose 项目 `p1-p2-s1-ms`（live 未碰）：fresh Postgres/Redis/
Azurite/Maildev；Hub（私有 `imodelhub-services`，`8cdeae1`）fresh DB
`migration:bootstrap` **applied=59 skipped=0 total=59** + relational seed；
WA（`85a9760`，dist）开启 recovery；MS（`132f3b0`，重建 dist）宿主进程；
legacy admin 数据面，B3 read/write/surfaces off。WA 与 MS 顺序运行（iModelJs
profile 进程全局）。

| 步骤 | 实测 |
|---|---|
| Hub REST | 真实 admin 登录；创建 iTwin + iModel |
| WA recovery | 真实 baseline 上传；read-back **4,194,304 bytes**；Hub confirm；`baselinefile state=initialized` |
| baseline 容器 | ACL **private**；metadata `containertype=cloud-sqlite`；匿名 blob GET **403**；account-key HEAD/GET **200/206**；read SAS **200** |
| Hub checkpoint 行 | `state=successful`、`changesetIndex=0`、`dbName=baseline.bim`、`baseUrl=http://127.0.0.1:12200/devstoreaccount1`、`baseDirectory=<iModelId>`、`storageType=azure`；`directoryAccessInfo` 不存 SAS |
| MS IPC | 真实 admin Hub JWT；upgrade **101** |
| `downloadBriefcase` | ok；briefcaseId **2**；changeset index **0**（约 57 s） |
| `openBriefcase` | ok；MS 日志 `Successfully opened briefcase: Empty iModel` |
| 本地文件 | **4,194,304 bytes**；`listPartStudios` **0** |
| 授权读取 | 隔离 Azurite 日志在 MS 下载时刻：容器 read SAS（`sp=rl`）→ manifest 200 + 4 MiB blob 200 |
| 匿名对照 | 同一私有容器/blob 无 SAS → **403** |

结论：私有 ACL 没有破坏 Hub/MS 的授权 SAS 读取路径；`downloadBriefcase` →
`BriefcaseDb.open` 真实成功。**未跑**编辑器 UI/浏览器；Hub 数据面仍为 legacy
admin 服务账号（B3 off），不证明逐用户 Hub ACL。

### 9.6 测试与提交

- WA：`tsc --noEmit` 通过；`vitest run` **16 files / 126 tests** 通过；新增/修改
  ACL 文件定向 eslint 无新增错误（仓库级 lint 仍有既有 `logger.ts`/deprecation
  基线红）。
- 公共：`node --test scripts/test/release-edge.test.mjs` **11/11**（含 dev
  tile-only 断言）；web `vitest run src/config/dev-azurite-tile-guard.test.ts`
  **26/26**；web `tsc --noEmit` 通过。
- 提交（均本地，未 push/tag/publish）：public `de0e6996`（dev `/azurite` 收敛）+
  本文件所在文档提交；private WA `85a9760`（代码/测试/CLI）+ `40e1576`
  （脱敏 private archive）+ `490ce82`（Hub/MS 打开证据）+ `e48e955`
  （hardening 后复读仍非 private 即失败的防护）+ `26fec2c`（archive 计数刷新）。
  MS/Hub 无源码改动
  （Hub `8cdeae1`、MS `132f3b0`；MS dist 按当前源码重建）。
- 两个 canary 使用 `e48e955` 与 `cb6d383` 之前的 WA dist：`e48e955` 增加
  “复读仍非 private 则失败”的拒绝分支，`cb6d383` 增加新容器 post-create
  policy 复读与错误 detail 变更。Azurite 实测 after=private，happy path 不变；
  post-create 复读与错误 detail 由单测覆盖（错误 detail 只影响日志面）。
- **评审修复（2026-11-28）**：backfill 每条记录 ISO-8601 `at`、summary
  `startedAt`/`finishedAt`，CLI 打印每条时间与运行起止（fresh-Azurite 重跑
  证据见私有 archive；历史文件未改并注明）；新容器 create 后复读 policy
  （defense in depth）+ `getAccessPolicy` 失败测试；Vite guard 拒绝 `..`/
  编码点/斜杠/反斜杠/连续斜杠（26 tests）；`describeStorageError` 仅返回
  name/code/status，不回显 message/URL/host/path（SAS/`AccountKey=`/`Bearer`
  输入测试不泄漏）；B3 harness storage 探针接受 dev/default 的 **404**，cell
  仍 unproven（release/live、生产账号、tile 逐用户未证），harness self-test
  **9/9**；README/RELEASE-EDGE 与旧文档历史标记同步。
- **评审提交**：public `7d95bd9b`（Vite traversal guard + B3 harness）+
  `0b879c6b`（最终 docs）；private `cb6d383`（timestamps/post-create/error
  detail）+ `2c1c47d`（timestamped backfill archive）+ `9ee64f8`
  （name/code/status-only errors）+ `26dee6e`（archive note）。
- `EXCEPTIONS.md` **未改**（27 条）；`PEP_ROUTE_EXCEPTIONS=43` 不变（**2026-11-28 P4 审计注**：当前 Hub 树反射目录为 **42**；此处 43 为当时公开口径）。

### 9.7 仍未证明（不宣称）

1. **编辑器 UI/浏览器与逐用户 Hub ACL**：MS `downloadBriefcase`/`openBriefcase`
   已证（§9.5），但未跑编辑器 UI/浏览器；Hub 数据面使用 legacy admin 服务账号
   （B3 off），不证明逐用户 Hub ACL 或 B3 enforce 下的行为。
2. **生产 Azure 账号**：账号级 public access 设置未 probe；live 未触碰。
3. **release/live edge**：release 模板未改也未运行/ probe；其非 tile 404 +
   signed tile 仍是静态配置。
4. **tile 逐用户鉴权/SAS replay**：tile 仍是容器 SAS bearer；本切片只验证
   存储层行为未回归，不证明逐用户授权。
5. **浏览器/TLS 形态**：Vite guard 只有单测（含 traversal/encoded 负例），
   没有真实 Vite server/浏览器 probe；真实 Vite 代理目标是 live Azurite
   `:10500`，为避免触碰 live 未做 tile 转发 smoke。dev compose 默认
   `0.0.0.0:5301` 的暴露面仍由部署/owner 控制。
6. **生产 profile 的匿名面**：本修复关闭的是仓库内 dev/default nginx 与
   Vite dev 路径；若生产另有反向代理/直连存储，不在本证据范围。

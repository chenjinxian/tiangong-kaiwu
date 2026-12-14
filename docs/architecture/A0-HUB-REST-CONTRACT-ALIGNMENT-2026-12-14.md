# A0 Hub REST 契约对齐矩阵（X-003 登记，2026-12-14）

> **状态：A0 工程侧交付（E0/E1）；非冻结 / 非发布 / 非法律意见。**
> 日期：2026-12-14；槽位：A0（共同 Owner：A0+H1）；关联 taskId：X-003（registry `phase1Status:"listed-blocked"`，
> `packageNormalized:"H-C1"`，`primarySlot:"A0"`）。
> 证据等级：E0/E1（治理登记 + 公开源只读核对）。本文**未执行** hub e2e、官方 client 契约测试、
> 端点逐项对照或任何 Swagger/OpenAPI 生成器。
> 结论先行：**API 未冻结**；官方规格与 web 官方 client 版本已登记（§2/§3）；
> 本地 Hub 版本未冻结（`listed-blocked`）；官方-vs-本地差异表尚未执行（§5/§6）。

---

## 1. 目的与边界

本文把 X-003（Hub REST API 规范/版本/客户端对齐）的公开事实集中登记：官方 OpenAPI 规格、
web 官方 client 版本与封装、本地 Hub 镜像基线、对齐矩阵（含 NR 占位）、冻结判据与归属说明。

**语义基准**：官方 iTwin REST 契约与官方 clients 是 Hub REST 的语义基准；本地实现不得私改语义
（`docs/architecture/INTERFACE-FREEZE-MATRIX.md:46`）。`shared` 内与官方 REST clients 平行的 DTO
不是语义基准，属登记风险（`INTERFACE-FREEZE-MATRIX.md:122` 风险 4）。

**边界**：

| 不做 | 说明 |
|---|---|
| API 冻结 | 本文只登记"未冻结"与冻结判据；不冻结任何端点/DTO/版本。 |
| H-001 实现/基线评估 | H-001 是依赖项；本文不代替其评估，不宣称基线已建立。 |
| 端点逐项对照 | 未执行官方 spec ↔ 本地 Hub 路由/DTO/权限/错误语义的逐项 e2e 或契约测试。 |
| Hub 源码/镜像审计 | 本地 Hub 源码在仓外；本文只引用公开的 compose 与发布记录事实。 |
| 测试/发布 | 未运行 hub e2e、官方 client 契约测试、`verify-stack`、发布或构建。 |

---

## 2. 官方规格清单（`docs/api-specs/`）

读取方法：2026-12-14 使用 Node `JSON.parse` **只读**读取各文件 `info.version`、`info.title`、
`openapi` 与顶层 `paths` 键数；未运行任何生成器、未修改 JSON。`info.version` 为规格版本标签
（`v1`/`v2`），不是 semver。

| 文件 | 标题 | `openapi` | `info.version` | `paths` 数 | 性质 |
|---|---|---|---:|---:|---|
| `docs/api-specs/itwins.json` | iTwins | 3.0.1 | `v1` | 22 | 官方 iTwin Platform 规格 |
| `docs/api-specs/imodels-v2.json` | iModels | 3.0.1 | `v2` | 32 | 官方 iTwin Platform 规格 |
| `docs/api-specs/access-control-v2.json` | Access Control | 3.0.1 | `v2` | 22 | 官方 iTwin Platform 规格 |
| `docs/api-specs/webhooks-v2.json` | Webhooks | 3.0.1 | `v2` | 2 | 官方 iTwin Platform 规格 |
| `docs/api-specs/storage.json` | Storage | 3.0.1 | `v1` | 20 | 官方 iTwin Platform 规格 |
| `docs/api-specs/users.json` | Users | 3.0.1 | `v1` | 5 | 官方 iTwin Platform 规格 |
| `docs/api-specs/luban-rpc.json` | LubanCAD RpcInterface Contracts | 3.0.3 | `1.0.0` | 45 | **自生成** RPC 契约（非 iTwin Hub REST） |

- 6 份官方规格合计 **103** 个 `paths`；`luban-rpc.json` 另有 45 个 `paths`，不与 Hub REST 语义混算。
- `luban-rpc.json` 的 `info.description` 明确：由 `packages/shared` RpcInterface 定义机器生成
  （`scripts/generate-openapi.ts`），排除 `LubanIpcInterface`（非 RpcInterface IPC 通道，不走 HTTP 寻址）
  与私有后端 zod registry 的 op 参数 schema（"later wave"）。
  生成器头注与产物说明见 `scripts/generate-openapi.ts:5-26`。
- 规范性来源登记：`docs/architecture/CANONICAL-SOURCES.md:13-19` 分别把 iTwins/iModels/
  权限/Webhooks 的 spec 与官方 client 列为规范来源；本地 Hub 实现以 GHCR 镜像消费。

> 注：R1 研究草稿未记录 `imodels-v2.json` 的 `paths` 数；本表以 2026-12-14 实际读取为准。

---

## 3. Web 官方 clients 与薄封装

`luban-cad/apps/web/package.json` 声明（版本为声明范围，非锁定版本）：

| 官方 client | package.json 声明 | 封装文件 | 公开可见的基址/形态 |
|---|---|---|---|
| `@itwin/itwins-client` | `^1.6.1`（`package.json:23`） | `luban-cad/apps/web/src/clients/itwins/ItwinsClient.ts`（+`types.ts`、`test/`） | 以 `${env.hubUrl}/itwins` 构造官方 `ITwinsAccessClient`；每方法经 `AuthSession.getValidAccessToken()` 取 token；官方响应解包为 `ApiClientError`（`ItwinsClient.ts:24-40`） |
| `@itwin/imodels-client-management` | `^6.0.2`（`package.json:22`） | `luban-cad/apps/web/src/clients/imodels/ImodelsClient.ts`（+`types.ts`、`test/`） | 以 `env.hubUrl` 覆盖官方 `api.baseUrl`；官方 v6 懒 `authorization` 回调；列表/Named Versions 收拢；`IModelsError` 映射 `ApiClientError`（`ImodelsClient.ts:5-45`） |
| `@itwin/access-control-client` | `^2.3.1`（`package.json:15`） | `luban-cad/apps/web/src/clients/access-control/AccessControlClient.ts`（+`index.ts`、`test/`） | iTwin 级权限以 `${env.hubUrl}/accesscontrol/itwins` 构造官方 client；iModel 级"我的权限"经官方 imodels client 的 `userPermissions`（即 imodels-v2 `GET /imodels/{id}/permissions`）（`AccessControlClient.ts:5-33`） |

补充事实：

- web 仅依赖上述 3 个官方 Hub client；`storage.json`/`users.json`/`webhooks-v2.json` 在 web 侧
  **没有**对应官方 client 封装（web 的 `clients/` 目录只有 auth/itwins/imodels/access-control/http；
  见 `luban-cad/apps/web/src/clients/` 目录）。
- 公共封装共享 `AuthSession` 与 `ApiClientError`（status/code/i18nKey 三元组契约），
  文件为 `luban-cad/apps/web/src/clients/auth/AuthSession.ts` 与 `clients/http/ApiClientError.ts`。
- 以上仅为**封装形态**登记；本轮未运行官方 client 契约测试，未证明封装与官方 spec 逐端点一致。

---

## 4. 本地 Hub 基线事实

| 事实 | 登记 | 来源 |
|---|---|---|
| compose 默认镜像 | `ghcr.io/chenjinxian/imodelhub-public:${LUBAN_RELEASE_TAG:-backend-20261129b}`；可被 `LUBAN_RELEASE_TAG` 覆盖 | `docker-compose.yml:148-149` |
| r1a 的 Hub digest | `sha256:e1a52ad2b2cea00480eac06c9b1e68ca7c8d826453b60cf97e859714d30b003c` | `docs/RELEASE-backend-20261214-r1a.md:31` |
| r1a 与 20261129b 的关系 | Hub 镜像"与 `backend-20261129b` 内容逐字节相同，仅按新 tag 重推"；hub/WA/BFF 的 digest 与 `backend-20261129b` 完全相同，本 train 只有 web 与后端产物更新 | `docs/RELEASE-backend-20261214-r1a.md:31-37` |
| 本地 Swagger/版本清单 | **仓库内不存在**本地 Hub Swagger 快照或版本清单。2026-12-14 只读 glob（`**/*swagger*`、`**/openapi*`，排除 `node_modules`/`.git`）命中：`itwinjs-core/core/common/src/rpc/web/BentleyCloudRpcRouting.swagger.json`、同目录 `OpenAPI.ts`（及其 `lib/` 构建产物）、`luban-cad/packages/shared/src/rpc/openapiGenerator.test.ts`、`scripts/generate-openapi.ts`——均为上游 iTwin RPC 运行时或自生成 RPC 契约的生成器/测试，不是本地 Hub Swagger 快照或版本清单；`docs/` 检索 `swagger|openapi` 命中 `docs/api-specs/*.json` 与文档引用行 | 本文检索结论 |
| 本地 Hub 实现位置 | 仓外私有项目，按 GHCR 镜像消费；镜像构建不属本仓事务 | `docker-compose.yml:30-32,146-149`；`CANONICAL-SOURCES.md:19` |
| 矩阵形态 | "官方 clients + `docs/api-specs/*.json` + hub Swagger"；P0；官方契约优先；证据要求官方 client 契约测试、hub e2e | `INTERFACE-FREEZE-MATRIX.md:46` |
| 平行 DTO 风险 | `shared` 内存在与官方 REST clients 平行的 DTO；**官方 clients 才是 Hub REST 语义基准** | `INTERFACE-FREEZE-MATRIX.md:122` |
| registry 阻塞原文 | "本地 Hub 版本未冻结；P-01 §5 记录 WBS X-C1 的 X-003 归属待同步；本册按 H1/H-C1" | `docs/superpowers/specs/phase1-task-registry.json:6716-6739` |

> 说明：r1a 是 GitHub Pre-release 公开预览候选（`docs/RELEASE-backend-20261214-r1a.md:1-8`），
> 不是工业发布；其 Hub 镜像"逐字节相同"事实说明本 train **未更新 Hub 内容**，不构成 Hub 版本冻结。

---

## 5. 对齐矩阵（官方 spec ↔ 官方 client ↔ 本地 Hub 路由/权限）

> **NR 编号为占位符**，用于后续 H-001 基线评估逐项填写；不是已确认缺陷，也不预判任何差异结论。
> 本轮**未执行**端点/DTO/权限/错误语义的逐项对照与 hub e2e。

| 官方规格 | 官方 client（web） | 本地 Hub 路由/权限（公开可见事实） | 登记状态 | NR 占位 |
|---|---|---|---|---|
| `itwins.json`（v1，22 paths） | `@itwin/itwins-client` → `ItwinsClient` | 封装以 `/itwins` 为基址（列表 `GET /itwins`、收藏 `/itwins/favorites`、最近 `/itwins/recents`；`ItwinsClient.ts:28-32` 注释记录 M2 实测） | 客户端版本已登记；端点/分页/权限逐项对齐**未执行** | NR-HUB-001 |
| `imodels-v2.json`（v2，32 paths） | `@itwin/imodels-client-management` → `ImodelsClient` | 封装以 `/imodels` 为代理路径（`ImodelsClient.ts:5-8`）；changesets/briefcases/locks/checkpoints/named versions 由官方 client 消费 | 客户端版本已登记；changeset/lock/checkpoint 语义与错误码逐项对齐**未执行** | NR-HUB-002 |
| `access-control-v2.json`（v2，22 paths） | `@itwin/access-control-client` → `AccessControlClient`（iModel 级经 imodels client） | iTwin 级路由 `/accesscontrol/itwins`；iModel 级 `GET /imodels/{id}/permissions`；封装注释记录：官方语义含"iModel 级未配置时回落 iTwin 级"，**hub 实现暂无回落**，非 creator 无显式授权者恒 `[imodels_webview]`（hub backlog 挂账）（`AccessControlClient.ts:15-22`） | 客户端版本已登记；**候选差异**（来自公开封装注释，未复核）；权限矩阵逐项对齐**未执行** | NR-HUB-003 |
| `webhooks-v2.json`（v2，2 paths） | 无 web 侧官方 client 封装；webhook-agent（仓外）消费 | 事件名/签名头/HMAC 按官方 samples 与 `docs/WEBHOOK_CONFIG.md`（`INTERFACE-FREEZE-MATRIX.md:50`）；本地 hub 的 webhook 端点未在公开封装中出现 | 规范来源已登记；事件/签名/重试逐项对齐**未执行** | NR-HUB-004 |
| `storage.json`（v1，20 paths） | 无 web 侧官方 client 封装 | 本地栈由 azurite/Azure driver 与 hub 配置消费（`docker-compose.yml:191-204`）；对象存储抽象为官方 provider 接口（`CANONICAL-SOURCES.md:17`） | 规范来源已登记；driver/预签名/容器布局逐项对齐**未执行** | NR-HUB-005 |
| `users.json`（v1，5 paths） | 无 web 侧官方 users client；认证走 `AuthSession` | web 认证会话由 `clients/auth/AuthSession.ts` 与 hub `/auth*` 代理路径承担（vite 同源代理；主仓 `CLAUDE.md` 运行流水线） | 规范来源已登记；users/auth 端点与 DTO 逐项对齐**未执行** | NR-HUB-006 |
| `luban-rpc.json`（1.0.0，45 paths，自生成） | 由 MS/web RPC 栈消费（非 Hub REST client） | 不属 Hub REST 语义；属 shared RpcInterface 契约列车（当前 Feature RPC `1.95.0`） | 生成来源已登记；不在本矩阵的 Hub 冻结范围 | 不适用 |

### 5.1 差异与缺口（登记，不虚构）

1. **无本地 Hub OpenAPI/Swagger 版本化基线**（tag/digest/path 清单）；只有 compose tag 与发布记录 digest。
2. **无 official-vs-local 端点/DTO/权限/错误语义差异表**；NR-HUB-001..006 仅为占位。
3. **无各官方 client 与 API spec 版本的锁定对齐表**：`package.json` 是 `^` 范围；本轮未核对
   `pnpm-lock.yaml` 实际解析版本，也未运行契约测试。
4. **H-001 基线评估未并入**（X-003 依赖 H-001）。
5. **已知候选差异 NR-HUB-003**：iModel 级权限回落 iTwin 级——来自 `AccessControlClient.ts:20-22`
   的公开封装注释（"hub 实现暂无回落……hub backlog 挂账"）；本文只登记该注释，未复核 hub 行为。
6. **平行 DTO 风险**：`shared` 内与官方 REST clients 平行的 DTO 不是语义基准
   （`INTERFACE-FREEZE-MATRIX.md:122`）；新增 REST DTO 必须回到官方 clients/spec。

---

## 6. 冻结判据与缺口

X-003 验收："API 冻结；官方规格对照；客户端对齐"
（`docs/superpowers/specs/phase1-task-registry.json:6728`）。冻结至少需要：

| 判据 | 要求 | 当前状态 |
|---|---|---|
| 版本化基线 | 本地 Hub 不可变 tag + registry digest + Swagger/path 清单快照（含版本/commit） | **缺失**：只有 compose 默认 tag 与 r1a digest；无本地 Swagger 快照/版本清单 |
| 差异表 | 官方 spec ↔ 本地 Hub 的路由/DTO/权限/错误语义逐项差异与处置 | **未执行**（NR-HUB-001..006 占位） |
| H-001 基线评估 | H-001 基线评估并入 X-003 | **未并入**（registry 依赖 H-001） |
| 双端证据 | 官方 client 契约测试 + hub 隔离栈 e2e；无未登记语义漂移 | **未执行** |
| 变更规则 | 官方契约优先；本地实现不得私改语义；shared 不新增平行 REST DTO | 规则已登记（`INTERFACE-FREEZE-MATRIX.md:46,122`），执行证据未登记 |

> 结论：**API 未冻结**。本文件不改变 X-003 `listed-blocked` 状态，也不宣称官方兼容或生产可用。

---

## 7. 归属说明（WBS X-C1 vs registry H-C1）

- registry 当前登记（`docs/superpowers/specs/phase1-task-registry.json:6716-6739`）：
  - `taskId: X-003`；`title: Hub REST API 规范/版本/客户端对齐`；
  - `package: "H-C1（P-01 crosswalk；WBS X-C1 文本待同步）"`；`packageNormalized: "H-C1"`；
  - `slot: "A0（+H1）"`；`primarySlot: "A0"`；`dependencies: H-001（基线）`；`phase1Status: "listed-blocked"`；
  - notes 原文："本地 Hub 版本未冻结；P-01 §5 记录 WBS X-C1 的 X-003 归属待同步；本册按 H1/H-C1"。
- 派工卡同样把 X-003 列在 "H-C1（P-01 crosswalk；WBS X-C1 文本待同步）"
  （`docs/dispatch/2026-12-14/SLOT-A0.md:25`）。
- 本文按 registry 的 `packageNormalized=H-C1` / `primarySlot=A0` 登记为 **A0+H1 共同**；
  WBS X-C1 文本与 crosswalk 的待同步是**文档归属债**，不改变任务状态或验收。
- 不引用已清理的 P-01/WBS 源文件；归属事实只以 registry 与派工卡为准。

---

## 8. 关联任务与验收对照（X-003）与不宣称清单

### 8.1 不宣称清单

本文**不**宣称：

- Hub REST API 已冻结、本地 Hub 版本已冻结或已发布；
- 本地 Hub 与官方 iTwin 契约逐端点兼容、权限语义一致或生产可用；
- 已运行官方 client 契约测试、hub e2e、`verify-stack` 或任何 Swagger/OpenAPI 生成器；
- `shared` 平行 DTO 已被消除；
- r1a 的 Hub 镜像"逐字节相同"等于 Hub 版本冻结或发布证据。

### 8.2 X-003 验收对照

| 验收点 | 本登记结论（2026-12-14） | 对应章节 |
|---|---|---|
| API 冻结 | **未达成**：registry `listed-blocked`；无版本化本地基线、差异表、H-001 评估与双端证据 | §4、§6 |
| 官方规格对照 | **已登记**：7 份规格文件、`info.version`、`paths` 数（6 份官方 103 paths + 1 份自生成 45 paths） | §2 |
| 客户端对齐 | **部分登记**：3 个官方 client 的声明版本、封装文件与基址已登记；逐端点/权限/错误语义对齐未执行 | §3、§5 |

### 8.3 未执行项

- 未运行官方 client 契约测试或 hub e2e；
- 未锁定 `pnpm-lock.yaml` 的实际解析版本；
- 未生成/核验本地 Hub Swagger 快照或版本清单；
- 未执行 NR-HUB-001..006 的逐项差异核对（占位，不虚构结论）；
- 未运行 git（实现子代理未运行 git；提交由控制者统一完成）；未 push/未发布。

### 8.4 事实来源索引

- `docs/api-specs/{itwins,imodels-v2,access-control-v2,webhooks-v2,storage,users,luban-rpc}.json`
- `scripts/generate-openapi.ts`
- `luban-cad/apps/web/package.json`
- `luban-cad/apps/web/src/clients/{itwins,imodels,access-control,auth,http}/`
- `docker-compose.yml`（line 148-149 等）
- `docs/RELEASE-backend-20261214-r1a.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`（line 46、line 122）
- `docs/architecture/CANONICAL-SOURCES.md`（line 13-19）
- `docs/dispatch/2026-12-14/SLOT-A0.md`
- `docs/superpowers/specs/phase1-task-registry.json`（X-003 行 6716-6739）

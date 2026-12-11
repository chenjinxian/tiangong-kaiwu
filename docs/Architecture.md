# 鲁班CAD 架构设计（luban-cad，天工开物平台）

> **文档定位**：本文描述当前运行时组件、通信协议与数据流，是系统架构参考，不是能力状态账本，也不记录工作进度。工业级目标架构见 `research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md`，架构冻结/开发 Gate 见同目录 `10-ARCHITECTURE-HARDENING-PLAN.md`；若本文与代码或目标架构冲突，以代码与 09/10 为准。
>
> **代码归属**：本文所述后端服务 `modeling-server`（:5401）与 `webhook-agent`（:5402）的源码在私有仓 **luban-backend**，文中以组件/符号名（如 `main.ts`）指代该私有仓模块，不写私有文件路径。本仓公开侧只**消费产物**：imodelhub / webhook-agent 以 **GHCR 镜像**进栈（`docker-compose.yml` 零后端 build），MS 以 **GitHub Releases 产物**（`scripts/fetch-backend.ps1` → `dist-backend\`）+ `scripts/start-ms-host.ps1` 宿主运行。
>
> **几何内核**：受控生产基线是 **ACIS Modeler + Polyhedra**（私有仓，经 `SolidKernel.h`/Modeler 边界接入）；**真形（TrueForm）是长期自研第二后端**，契约优先，TF0；M1/TF4 前不得写入或切换（Owner D-01 A，2026-12-06，见 `architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`）。不得把 TrueForm 表述为当前唯一内核。

## 系统架构

### 整体架构图

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           LubanCAD 系统架构                                │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌──────────────────────────────────────────────────────────────────────────┐  │
│  │                           前端层 (Frontend)                               │  │
│  │  ┌────────────────────────────────────────────────────────────────────┐  │  │
│  │  │                      React Web Application                          │  │  │
│  │  │                                                                      │  │  │
│  │  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐             │  │  │
│  │  │  │   Auth       │  │   iTwin      │  │   iModel     │             │  │  │
│  │  │  │   Feature    │  │   Feature    │  │   Feature    │             │  │  │
│  │  │  └──────────────┘  └──────────────┘  └──────────────┘             │  │  │
│  │  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐             │  │  │
│  │  │  │   Editor     │  │   Modeling   │  │  Version     │             │  │  │
│  │  │  │   Feature    │  │   Feature    │  │  Control     │             │  │  │
│  │  │  └──────────────┘  └──────────────┘  └──────────────┘             │  │  │
│  │  │                                                                      │  │  │
│  │  └────────────────────────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────────────────────┘  │
│                                                                                  │
│  AI 通路（规划中，虚线为规划中链路）:                                            │
│  ┌──────────────┐        ┌─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐        ┌──────────────┐        │
│  │ 前端 AI 面板 │─ ─ ─ ▶  │ ai-service（规划中） │  ─ ─ ─ ▶  │  工具注册表  │    │
│  │ （规划中）   │        └─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘        │ registerTools│        │
│  └──────────────┘                                        └──────────────┘        │
│                                                                                  │
│                                    │                                             │
│                     ┌──────────────┼──────────────┐                             │
│                     │              │              │                             │
│                     ▼              ▼              ▼                             │
│  ┌──────────────────────────────────────────────────────────────────────────┐  │
│  │                        服务层 (Services)                                  │  │
│  │  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────────────┐  │  │
│  │  │   imodelhub      │  │   modeling-server  │  │   Webhook-Agent        │  │  │
│  │  │   services       │  │   (5401)           │  │   (5402, 必需)         │  │  │
│  │  │   (5400)         │  │                  │  │                        │  │  │
│  │  │                  │  │  • RPC Server    │  │  • Webhook Receiver    │  │  │
│  │  │  • REST API      │  │  • WebSocket     │  │  • Event Forwarder     │  │  │
│  │  │  • Auth          │  │  • IPC Handler   │  │  • Baseline Generator  │  │  │
│  │  │  • iModel CRUD   │  │  • Edit Commands │  │                        │  │  │
│  │  │  • Briefcase Mgmt│  │                  │  │                        │  │  │
│  │  └────────┬─────────┘  └────────┬─────────┘  └──────────┬─────────────┘  │  │
│  └───────────┼─────────────────────┼───────────────────────┼────────────────┘  │
│              │                     │                       │                   │
│              │                     │                       │                   │
│              ▼                     ▼                       ▼                   │
│  ┌──────────────────────────────────────────────────────────────────────────┐  │
│  │                      数据层 (Data Layer)                                  │  │
│  │  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────────────┐  │  │
│  │  │   PostgreSQL     │  │   Azurite        │  │   Local Filesystem     │  │  │
│  │  │   (5432)         │  │   (10500)        │  │   (Briefcase Cache)    │  │  │
│  │  │                  │  │                  │  │                        │  │  │
│  │  │  • Users         │  │  • Blob Storage  │  │  • Briefcase Cache     │  │  │
│  │  │  • iTwins        │  │  • Baseline Files│  │  • External Files      │  │  │
│  │  │  • iModels       │  │  • Changesets    │  │  • Saved Views         │  │  │
│  │  │  • Changesets    │  │                  │  │                        │  │  │
│  │  └──────────────────┘  └──────────────────┘  └────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────────────────────┘  │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

## 架构原则

### 1. 本地部署优先
- 所有服务在本地或私有环境运行
- 不依赖 Bentley iTwin Platform 云服务
- 使用 Azurite 替代 Azure Blob Storage

### 2. 单端口架构
modeling-server 采用单端口架构，HTTP API 和 WebSocket 共享同一端口（私有 modeling-server 的 `main.ts:126-146`）：
- 简化配置和部署
- 避免跨域问题
- WebSocket Upgrade 统一 JWT 校验（`verifyClient`，私有 modeling-server 的 `main.ts:131-143`）；RPC 路由鉴权缺失为已知安全债（历史分析原文已删除，索引见 `docs/HISTORY.md`）

### 3. Feature-Based 组织
前端按功能模块组织代码：
- 每个 feature 包含组件、hooks、类型
- 便于代码维护和团队协作
- 清晰的模块边界

## 服务详解

### imodelhub-services (Port 5400)

**职责**: 核心数据管理服务

**提供 API**:
- `POST /auth/*` - 用户认证
- `GET|POST /itwins` - iTwin 项目管理
- `GET|POST /imodels` - iModel 模型管理
- `GET|POST /briefcases` - Briefcase 管理
- `GET|POST /changesets` - 变更集管理

**依赖**:
- PostgreSQL: 元数据存储
- Azurite: Blob 存储

### modeling-server (Port 5401)

**职责**: CAD 功能服务和 RPC 网关

**架构特点**（对照 私有 modeling-server 的 `main.ts:122-252` 实测核对）:
```
http.createServer(app) + enableWs(app, server, ...)   // main.ts:126-146
│   └── verifyClient: JWT 校验，覆盖 /ws 与 /ipc 的 Upgrade  // main.ts:131-143
├── WebSocket 端点（与 HTTP 共享 5401 端口）
│   ├── /ws  - 通知通道            // main.ts:166
│   └── /ipc - iTwin.js IPC 通道   // main.ts:188
├── HTTP 路由
│   ├── GET|POST /:title/:version/mode/* - Bentley Cloud RPC
│   │       （无鉴权，见安全债①）   // main.ts:214-231
│   ├── GET  /rpc/metadata - OpenAPI 描述   // main.ts:233
│   ├── GET  /health                       // main.ts:245
│   └── POST /api/webhook/events（webhook-agent 转发）// main.ts:260
```

**核心组件**:
- `LocalhostIpcHost`: iTwin.js IPC 主机
- `BentleyCloudRpcManager`: RPC 管理器
- `LubanRpcInterface`: 自定义 RPC 接口
- `EditCommandAdmin`: 编辑器命令管理

**初始化流程**:
```
1. 初始化 AzureClientStorage (Azurite)
2. 创建 IModelsClient
3. 启动 LocalhostIpcHost
4. 注册 IPC Handlers
5. 注册 Edit Commands
6. 初始化 BentleyCloudRpcManager
7. 启动 Express + WebSocket 服务
```

### Webhook-Agent (Port 5402, 必需)

**职责**: Webhook 事件接收、处理和 Baseline 生成

**为什么必需**:
创建空 iModel 时，imodelhub-services 发送 `iModelCreated` webhook，Webhook-Agent 必须生成 baseline 文件并上传到 Azurite，否则 iModel 无法初始化。

**核心功能**:
1. **接收 Webhook**: 从 imodelhub-services 接收事件
2. **验证签名**: HMAC-SHA256 验证确保事件真实性
3. **生成 Baseline**: 使用 `SnapshotDb.createEmpty()` 创建空 iModel 基线
4. **上传存储**: 将 baseline 上传到 Azurite
5. **通知完成**: 调用 imodelhub-services API 标记初始化完成
6. **转发事件**: 将事件转发到 modeling-server

**处理流程**:
```
imodelhub-services
       │
       │ POST /webhook/events
       ▼
[Webhook-Agent: 验证签名]
       │
       ▼
[检查 needBaseline 标志]
       │
       ├─ 是 ──▶ [生成 baseline.bim]
       │           │
       │           ▼
       │          [上传至 Azurite]
       │           │
       │           ▼
       │          [通知初始化完成]
       │
       ▼
[转发到 modeling-server]
       │
       ▼
Frontend (通过 polling/WebSocket)
```

**支持的事件**:
- `iModels.iModelCreated.v1` - 触发 baseline 生成（关键）
- `iModels.iModelDeleted.v1` - 清理资源
- `iModels.ChangesetPushed.v1` - 通知变更
- `iModels.NamedVersionCreated.v1` - 通知版本
- `iModels.BriefcaseAcquired.v1` / `BriefcaseReleased.v1` - Briefcase 状态
- `iTwin.MemberAdded.v1` / `MemberRemoved.v1` - 成员变更

## 通信协议

### 1. Frontend → imodelhub-services (REST)

直接调用 REST API，使用 JWT Token 认证：

```typescript
const response = await fetch('http://localhost:5400/itwins', {
  headers: {
    'Authorization': `Bearer ${accessToken}`
  }
});
```

### 2. Frontend → modeling-server (RPC)

使用 Bentley Cloud RPC 协议：

```typescript
const rpcClient = BentleyCloudRpcManager.getClient(LubanRpcInterface);
const briefcase = await rpcClient.acquireBriefcase(iModelId);
```

RPC 请求格式（路由 `/:title/:version/mode/*`，私有 modeling-server 的 `main.ts:214-231`）:
```
POST /Open%20Cloud%20CAD/v1.0/mode/2/invocation
Content-Type: application/json

{
  "operation": {
    "interfaceName": "LubanRpcInterface",
    "interfaceVersion": "1.1.0",
    "operationName": "acquireBriefcase",
    "requestId": "uuid"
  },
  "parameters": [{"iModelId": "..."}]
}
```

### 3. modeling-server ↔ imodelhub-services (REST)

modeling-server 使用 ServiceAccountAuthClient 进行服务间认证：

```typescript
const authClient = new ServiceAccountAuthClient({
  loginUrl: `${IMODELHUB_URL}/auth/email/login`,
  email: IMODELHUB_ADMIN_EMAIL,
  password: IMODELHUB_ADMIN_PASSWORD,
});
```

### 4. WebSocket 通信

**通知通道** (`/ws`):
```javascript
// 连接
const ws = new WebSocket('ws://localhost:5401/ws');

// 接收消息
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  // { type: 'event', eventType: 'ChangesetPushed', ... }
};
```

**IPC 通道** (`/ipc`):
- 用于 iTwin.js BriefcaseConnection
- 本地 IPC over WebSocket

**升级鉴权**: `/ws` 与 `/ipc` 的 WebSocket Upgrade 均经 `verifyClient` JWT 校验（私有 modeling-server 的 `main.ts:131-143`）；RPC 路由 `/:title/:version/mode/*` 无鉴权（私有 modeling-server 的 `main.ts:214-231`，历史分析原文已删除，索引见 `docs/HISTORY.md`）。

## 数据流

### 创建 iModel

```
User
 │
 ▼
[CreateIModelDialog]
 │
 ▼
POST /imodels (imodelhub-services)
 │
 ▼
[Webhook: iModelCreated]
 │
 ▼
[Webhook-Agent]
 │
 ▼
[Baseline Generator]
 │
 ▼
PUT baseline.bim (Azurite)
 │
 ▼
POST /baseline/complete (imodelhub-services)
 │
 ▼
[iModel state: initialized]
 │
 ▼
Frontend ← polling
```

### 编辑模式

```
User clicks "Edit"
 │
 ▼
acquireBriefcase() [RPC]
 │
 ▼
[modeling-server: download briefcase]
 │
 ▼
BriefcaseConnection.open()
 │
 ▼
enterEditingScope()
 │
 ▼
[Edit Tools Active]
 │
 ▼
saveChanges()
 │
 ▼
pushChanges() [RPC]
 │
 ▼
[modeling-server: push to iModelHub]
 │
 ▼
[Changeset created]
```

## Tile 云缓存（2026-10-11 接入）

**itwinjs-core 原生通道，fork 零改动**（docs/ITWINJS_CORE_MODIFICATIONS.md 无需登记）。

```
前端 TileAdmin(默认 CloudStorageCacheChannel)
  ├─ getTileCacheConfig → MS RPC → TransferConfig{baseUrl=/azurite/<account>, SAS}
  ├─ 命中 → 浏览器直取同源 /azurite/<account>/<iModelId>/tiles/<treeId>/<guid>/<contentId>
  │         (vite dev / nginx 两形态均透传到 Azurite;SAS 按 account+container 签名,不含 host)
  └─ 未命中 → generateTileContent RPC → MS native 生成 → uploadTile 直连 Azurite
              (http://{AZURITE_HOST}/{account},不经 nginx——绕 client_max_body_size)
              → 返回 ExternalCache → 前端再取云
```

- **开关**：MS `TILE_CACHE_STORAGE=azurite`(默认)/`local`(回退 native `.Tiles` sqlite)。
- **改写接缝**：MS `PublicUrlTileStorage`(私有 modeling-server 的 tile 模块)startup 后包装 `IModelHost.tileStorage`,只改 `getDownloadConfig` 的 baseUrl。
- **容器**：Azurite 容器名 = iModelId,开库时 `LubanIpcHandler._doDownloadBriefcase` 顶端 `initialize`(幂等,失败不阻断开库)。
- **本地 .Tiles 缓存**：配置云缓存后上游自动禁用(`setMaxTileCacheSize(0)`)。
- **密钥**:MS 新增必填 `AZURITE_ACCOUNT_KEY`(generate-env.ps1 已生成 well-known key;存量环境重跑脚本)。
- **已知边界**：孤儿 blob 无清理(changeset 推进/删 iModel 后旧 tiles 残留),清理 agent 另行立项。

## 安全设计

### 认证流程

```
Frontend                           modeling-server                    imodelhub-services
   │                                  │                              │
   │  POST /auth/email/login          │                              │
   │─────────────────────────────────▶│                              │
   │                                  │  POST /auth/email/login      │
   │                                  │─────────────────────────────▶│
   │                                  │                              │
   │                                  │◀─────────────────────────────│
   │  {token, refreshToken, user}     │  {token, refreshToken, user} │
   │◀─────────────────────────────────│                              │
   │                                  │                              │
   │  Store token                     │                              │
   │  (sessionStorage/localStorage)   │                              │
```

### CSRF 防护

modeling-server 启用 CSRF 保护：
- Cookie 中设置 CSRF token
- 请求头携带 X-CSRF-Token
- 中间件验证一致性

### 安全中间件

```typescript
// middleware/security.ts
- securityHeaders: 安全响应头
- rateLimiter: 速率限制
- sanitizeInput: 输入清理
- csrfMiddleware: CSRF 防护
```

## 模块依赖关系

```
┌─────────────────────────────────────────────────────────────┐
│                      模块依赖图                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────┐                                           │
│  │     web      │                                           │
│  │   (app)      │                                           │
│  └──────┬───────┘                                           │
│         │                                                    │
│    ┌────┴────┬────────┬────────┐                           │
│    ▼         ▼        ▼        ▼                           │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                       │
│ │shared│ │viewer│ │core  │ │ui    │                       │
│ │      │ │-core │ │      │ │      │                       │
│ └──┬───┘ └──┬───┘ └──┬───┘ └──────┘                       │
│    │        │        │                                      │
│    └────────┴────────┘                                      │
│              │                                               │
│              ▼                                               │
│  ┌──────────────────────────┐                               │
│  │      @itwin/* packages   │                               │
│  │  (core-frontend, editor) │                               │
│  └──────────────────────────┘                               │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## 扩展性设计

### 添加新的 CAD 工具

1. 创建工具类继承 `PrimitiveTool`
2. 注册到 `ToolRegistry`
3. 在工具栏添加按钮
4. 实现工具激活逻辑

### 添加新的 RPC 方法

1. 在 `LubanRpcInterface` 添加方法声明并 bump `interfaceVersion`
2. 在 `LubanRpcImpl` 实现方法
3. 前端通过 RPC client 调用

> **编辑/建模红线（P0-05）**：不得再向 `LubanRpcInterface` 添加编辑命令通道
>（旧 `startEditCommand/callEditMethod/finishEditCommand` 已于 1.1.0 删除）。
> 直接编辑走 `EditTools` + `basicManipulationIpc`/`solidModelingIpc`；参数化
> 建模走 `LubanFeatureRpcInterface` FeatureOp。

### 添加新的 Webhook 处理器

1. 在 `processor.ts` 添加事件处理函数
2. 在 `forwarder.ts` 配置转发规则
3. 更新 `validator.ts` 签名验证（如需要）

## 性能优化

### 缓存策略

| 数据 | 缓存位置 | 策略 |
|------|----------|------|
| iTwin 列表 | React Query | 5分钟 |
| iModel 列表 | React Query | 2分钟 |
| Briefcase | LocalStorage | 持久化 |
| Tile Data | Azurite 云缓存(默认;见「Tile 云缓存」节) | blob key 含 geometryGuid,编辑即失效换键 |
| Baseline Files | Azurite | CDN / Local |

### 懒加载

前端路由级别代码分割：
```typescript
const Editor = lazy(() => import('../pages/Editor/Editor.js'));
```

### 虚拟化

大型列表使用虚拟化渲染：
- iTwin 列表
- iModel 列表
- Changeset 列表

## 部署模式

**统一部署链路**（部署权威：根 `docker-compose.yml`）：
`scripts/generate-env.ps1` → `scripts/fetch-backend.ps1`（Releases 拉 MS 产物 + `docker compose pull` 拉 GHCR 镜像）→ `docker compose up -d` → `scripts/start-ms-host.ps1 -Detach`（宿主 MS :5401）→ `scripts/verify-stack.ps1`

### 开发模式
```
imodelhub-services (localhost:5400)         # 栈内为 GHCR 镜像 ghcr.io/chenjinxian/imodelhub-public
modeling-server (localhost:5401)            # 宿主进程：本仓产物 dist-backend\（fetch-backend.ps1），
                                            # 或私有仓 luban-backend 源码 dev（start-ms-host.ps1 -Source）
Webhook-Agent (localhost:5402)              # GHCR 镜像 ghcr.io/chenjinxian/luban-webhook-agent-public
Frontend (localhost:5300)
Azurite (localhost:10500)
PostgreSQL (localhost:5432)
```

### 生产模式
```
Docker Compose（根 docker-compose.yml）:
  - postgres / redis / maildev / azurite   基础设施
  - imodelhub      ← GHCR 镜像 ghcr.io/chenjinxian/imodelhub-public
  - webhook-agent  ← GHCR 镜像 ghcr.io/chenjinxian/luban-webhook-agent-public
  - web            ← GHCR 镜像 ghcr.io/chenjinxian/luban-web-public（静态前端；开发者可本仓 build 覆盖）
  - bff            ← GHCR 镜像 ghcr.io/chenjinxian/luban-bff-public
  - nginx          :80 统一入口

宿主进程（不在 compose 内）:
  - modeling-server :5401 ← GitHub Releases 产物（scripts/fetch-backend.ps1 → dist-backend\，
    scripts/start-ms-host.ps1 产物模式拉起）
```

---

*维护规则：本文只描述稳定的运行时组件/协议/数据流；目录、端口、镜像或契约变化时同步修订；能力状态、测试基线、发布证据不写入本文。*

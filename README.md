<h1 align="center">玄镜CAD（Xuanjing CAD）</h1>

<p align="center"><img src="luban-cad/apps/web/public/brand/company/yunji-logo.png" alt="云基智慧" height="44"/></p>

<p align="center"><strong>玄镜平台的 AI + CAD 产品。</strong><br/>
面向工业制造的云原生参数化设计：真实 BRep、草图/约束、v1 特征树与标准事务撤销（已知 undo 限制见状态快照）；完整特征树与 AI 建模为目标路线。</p>

<p align="center">
  <a href="luban-cad/apps/web/public/showcase">实机画面</a>&nbsp;·&nbsp;
  <a href="docs/README.md">文档</a>&nbsp;·&nbsp;
  <a href="CLAUDE.md">开发规则</a>&nbsp;·&nbsp;
  <a href="docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md">团队派工</a>
</p>

> 产品介绍页：本地栈入口 `http://localhost:5301/`；前端 dev 为 `http://localhost:5300/`。

---

## 项目是什么

玄镜CAD 是**基于 iTwin.js / iModel / BIS 的云原生参数化 CAD**：把设计意图变成由几何内核产出的真实 BRep 实体，而不是通用文生 3D 的 Mesh。

- **模型底座**：iModel/BIS 是唯一模型、事务、视图、选择与撤销事实源。
- **单一写管道**：参数化建模走 `LubanFeatureRpcInterface` FeatureOp；直接编辑走 `EditTools.startCommand` + 标准 IPC。
- **单一契约**：`@luban-cad/shared` 是唯一跨仓契约；shared → backend → web 同版本消费。
- **内核边界**：当前受控生产基线是 ACIS Modeler + Polyhedra；玄机几何内核是长期自研第二后端；玄机约束求解器保持 solver-neutral。
- **AI 建模（目标路线）**：外部 MCP 与内嵌 Harness 复用同一 FeatureOp/EditTools/事务/审计，不建第二套建模 API；当前仓库尚无生产 AI 路径，按 M09 分阶段实现。

## 子项目

| 子项目 | 路径 | 是什么 | 做什么 | 不做什么 |
|---|---|---|---|---|
| **玄镜CAD Web** | `luban-cad/apps/web` | 产品前端宿主（React 18 + Vite） | 登录/文档/Part Studio/设置等模块、路由、状态编排、RPC 客户端、E2E | 第二套模型/选择/撤销事实源 |
| **Viewer 基座** | `luban-cad/packages/viewer` | iTwin 视图与工具宿主 | iTwin 启动序列、视图/渲染基座、工具注册、RPC 连接、AccuSnap 生命周期 | 产品业务状态、私有后端实现 |
| **Editor 基座** | `luban-cad/packages/editor/{common,backend,frontend}` | 第一方建模编辑基座（`@itwin/editor-*`） | 标准编辑命令/工具、直改、undo/redo、native op 接口 | 应用业务规则、第二套建模 API |
| **Shared 契约** | `luban-cad/packages/shared` | 跨仓契约包 | FeatureOp/草图/选择/身份/历史 DTO、严格 parser、版本与生成类型 | 运行时实现、几何求值、私有平台代码 |
| **iTwin.js fork** | `itwinjs-core/` | vendored iTwin.js 源码 | iModel/BIS、事务、几何、渲染、工具生命周期底座；以 `link:` 源码消费 | 产品业务逻辑；第二套模型/渲染平台 |
| **文档与架构** | `docs/` | 平台文档根 | 架构基线、ADR/AIRR、接口冻结、能力矩阵、团队派工、研究资料 | 产品代码、私有仓源码/证据 |
| **脚本与部署** | `scripts/`、`deploy/`、根 `docker-compose.yml` | 本地栈与发布辅助 | 同步/构建/起栈/验收/发布辅助、部署脚手架 | 业务实现；实验部署不等于发布授权 |
| **私有建模后端** | `luban-backend`（仓外） | modeling-server + webhook-agent | 打开 briefcase、FeatureOp/ordered evaluator、几何求值、RPC/IPC、webhook/baseline | 平台元数据权威、第二套建模 API |
| **私有内核/求解器** | 仓外 | 玄机几何内核、玄机约束求解器 | 长期自研几何内核与约束求解器 | 不接产品写路径/不切默认，直到 ADR/M1/一致性就绪 |
| **iModel Hub** | `imodelhub-services`（仓外，栈内镜像） | 本地 iModel 管理平台 | 项目/文档/版本/changeset/权限/存储入口 | CAD 特征求值、第二套账本 |

## 架构概览

```text
浏览器（React 18 + Vite）
   │ 同源入口 :5301（容器 nginx；开发态 :5300）
   ▼
nginx ─┬─ /api /ws /ipc /rpc → modeling-server :5401（FeatureOp/evaluator/ACIS）
       ├─ /auth /itwins /imodels → iModel Hub :5400（项目/文档/版本/权限）
       ├─ /azurite/.../tiles/* → Azurite :10500（仅 tile）
       └─ / → web（静态）
```

- **数据主权**：iModel/BIS + `params` 是唯一模型事实源；显示数据只是投影。
- **事务**：写操作走 `BriefcaseTxns`/`saveChanges`，标准事件是 `onCommitted`/`onModelGeometryChanged`。
- **契约**：`@luban-cad/shared` 版本变更必须双端同发布；接口冻结见 `docs/architecture/INTERFACE-FREEZE-MATRIX.md`。
- **渲染**：iTwin WebGL 是唯一交互渲染底座；离线渲染/第二渲染管线未接入。

## 快速开始

前置：**Windows 10/11 x64**、Docker Desktop、Node.js 20.12+（推荐 22 LTS）。不需要 GitHub 账号或私有凭据；公开镜像与 Windows 后端产物由 Releases 分发。

**方式 A：部署包**

```powershell
$zip = "$env:TEMP\luban-cad-deploy.zip"
Invoke-WebRequest "https://github.com/chenjinxian/tiangong-kaiwu/releases/latest/download/luban-cad-deploy.zip" -OutFile $zip
Expand-Archive $zip -DestinationPath "$env:TEMP\luban-cad-deploy" -Force
cd "$env:TEMP\luban-cad-deploy"
powershell -NoProfile -File scripts/quickstart.ps1
```

**方式 B：克隆公开仓**

```powershell
git clone --depth 1 https://github.com/chenjinxian/tiangong-kaiwu.git
cd tiangong-kaiwu
powershell -NoProfile -File scripts/quickstart.ps1
```

一键完成：生成 `.env` → 拉取 modeling-server 产物与同代公开镜像 → 启动 compose 栈与宿主后端 → `verify-stack` → 打开 `http://localhost:5301`。

首次注册后如提示查收邮件，打开栈内 Maildev `http://localhost:1080` 完成确认，再回产品页登录。本地栈不向真实邮箱发信。

停止：`docker compose down` + `powershell -File scripts/stop-ms-host.ps1`。当前只支持 Windows x64 宿主；本地栈用于开发/体验，不是工业发布。

## 开发

```bash
cd itwinjs-core
node common/scripts/install-run-rush.js update
node common/scripts/install-run-rush.js build --to @itwin/core-backend --to @itwin/core-frontend

cd ../luban-cad && corepack pnpm@10 install
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build
cd apps/web && corepack pnpm@10 dev          # :5300
```

```bash
cd luban-cad/apps/web
corepack pnpm@10 test          # Vitest
corepack pnpm@10 exec tsc --noEmit
corepack pnpm@10 run lint
corepack pnpm@10 test:e2e      # 需真实栈
```

> 构建顺序：**shared → editor → viewer → web**。改了 `itwinjs-core/` 源码须按 Rush 重建对应包；删除/改名 editor 导出后必须重建 viewer `dist`。

## 文档与协作

- [文档总索引](docs/README.md) · [历史删除索引](docs/HISTORY.md)
- [开发规则总册](docs/DEVELOPMENT-RULES.md) · [根 CLAUDE.md](CLAUDE.md) · [应用开发准则](luban-cad/CLAUDE.md)
- [团队工作安排](docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) · [任务字典](docs/superpowers/specs/phase1-task-registry.json)
- [架构冻结包（7 ADR）](docs/architecture/ADR-FREEZE-PACK-2026-12-12.md)
- [目标技术架构与建模闭环](docs/architecture/TECHNICAL-ARCHITECTURE-2026-12-12.md)
- [特征树全架构](docs/architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md)
- [模块技术路线](docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md)
- [当前实现状态快照](docs/architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md)
- [架构评估](docs/research/lubancad-architecture-assessment/) · [Onshape Help 分析](docs/research/onshape-help-analysis/)

## 边界与许可

- 本仓是**公开总仓**；`luban-backend`、`imodelhub-services`、玄机几何内核、玄机约束求解器为私有/仓外组件，经接口或发布产物消费。
- 公开仓不包含私有源码、密钥、native 构建证据或客户数据。
- ACIS 只允许 Modeler + Polyhedra；未授权 InterOp/STEP/IGES/healing 等能力必须 fail-closed。
- libslvs 仅在纯云 SaaS 姿态使用；on-prem/客户端交付另行合规。
- 能力状态以代码、测试与能力账本为准；未实现/未验证能力不写成 `supported`/`full`。

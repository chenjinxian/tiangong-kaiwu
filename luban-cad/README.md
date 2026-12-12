# 玄镜CAD 应用仓（luban-cad）

玄镜平台的 CAD 产品应用侧：**前端宿主 + 第一方 Viewer/Editor 基座 + 跨仓 Shared 契约**。

本仓是 pnpm workspace；底座 `itwinjs-core` 以 `link:` 源码消费；建模后台与 webhook 代理在私有仓 `luban-backend`，本仓只消费其产物。

## 子项目

| 子项目 | 包名/路径 | 是什么 | 做什么 | 不做什么 |
|---|---|---|---|---|
| **产品 Web** | [`apps/web`](./apps/web/README.md)（`@luban-cad/web`） | React 18 + Vite 前端宿主 | 登录、文档、Document Details、Part Studio、设置；路由/状态编排；官方 iTwin REST 客户端；Playwright E2E | 第二套模型/选择/撤销事实源；后端几何求值 |
| **Viewer 基座** | [`packages/viewer`](./packages/viewer/README.md)（`@luban-cad/viewer`） | iTwin 视图与工具宿主 | iTwin 启动序列、视图/渲染基座、工具注册、RPC 连接、AccuSnap 生命周期 | 产品业务状态；私有后端实现 |
| **Editor 基座** | [`packages/editor/{common,backend,frontend}`](./packages/editor/README.md)（`@itwin/editor-*`） | 第一方建模编辑基座 | 标准编辑命令/工具、直改、undo/redo、native op 接口 | 应用业务规则；第二套建模 API |
| **Shared 契约** | [`packages/shared`](./packages/shared/README.md)（`@luban-cad/shared`） | 跨仓契约包 | FeatureOp/草图/选择/身份/历史 DTO、严格 parser、生成类型、版本 | 运行时实现、几何求值、私有平台代码 |

## 架构与数据流

- **数据/事务**：iModel/BIS 是模型事实源；参数化写走 `LubanFeatureRpcInterface` FeatureOp；直接编辑走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；事务走 `BriefcaseTxns`/`saveChanges`。
- **后端**：modeling-server（:5401，私有仓产物）负责 briefcase、ordered evaluator、FeatureService、几何求值、RPC/IPC；webhook-agent（:5402）负责验签/baseline。
- **Hub**：`imodelhub-services`（:5400，栈内镜像）负责项目/文档/版本/changeset/权限/存储入口。
- **契约**：`@luban-cad/shared` 唯一跨仓契约；变更 bump 版本并双端同发布。
- **渲染**：iTwin WebGL 是唯一交互渲染底座；Viewer/Editor 只做显示/交互投影，不建第二套渲染/选择/undo。

## 开发

```powershell
cd luban-cad
corepack pnpm@10 install

# workspace 产物顺序：shared → editor → viewer → web
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build

cd apps/web
corepack pnpm@10 dev          # http://localhost:5300
corepack pnpm@10 test         # Vitest
corepack pnpm@10 run lint
corepack pnpm@10 test:e2e     # 需真实栈
```

- 改了 `itwinjs-core/` 源码：先在根仓按 Rush 重建对应包，再重建 shared/editor/viewer/web。
- 改了 `packages/shared`：先 build 该包；私有 backend 以 `link:` 消费其 `dist/`。
- 删除/改名 editor 导出后必须重建 viewer `dist`，否则 Vite 会加载旧代码并导致工具注册失败。

## 文档与规则

| 文档 | 说明 |
|---|---|
| [CLAUDE.md](./CLAUDE.md) | 本仓开发准则：工具生命周期、编辑管道、AI 注册、团队协作与 Git 规则 |
| [../CLAUDE.md](../CLAUDE.md) | 平台总规则：P0 红线、团队边界、分支/提交/合并 |
| [../docs/DEVELOPMENT-RULES.md](../docs/DEVELOPMENT-RULES.md) | 开发规则唯一权威 |
| [../docs/architecture/INTERFACE-FREEZE-MATRIX.md](../docs/architecture/INTERFACE-FREEZE-MATRIX.md) | 接口冻结矩阵 |
| [../docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](../docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) | 团队派工 |
| [../docs/ITWINJS_CORE_MODIFICATIONS.md](../docs/ITWINJS_CORE_MODIFICATIONS.md) | fork/native 修改台账 |
| [../docs/README.md](../docs/README.md) | 文档总索引 |

## 边界

- 本仓是公开应用仓；不包含私有后端/内核/求解器源码、密钥、native 构建证据。
- 不新增第二套模型库、渲染平台、建模 API、选择/撤销状态机。
- 未实现的 UI/能力不接假入口、不伪造成功回执；能力状态以能力账本与证据为准。

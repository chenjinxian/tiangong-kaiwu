# @luban-cad/web

玄镜CAD 的**产品前端宿主**：React 18 + Vite + iTwin.js 前端基座。

它负责产品页面、路由、模块状态编排与 RPC 客户端，不拥有模型/选择/撤销的事实源。

## 做什么

- **模块**：`src/modules/{authentication,documents,document-details,part-studio,settings}`。
- **应用壳**：路由、Provider、错误边界、登录守卫；入口 `src/main.tsx` → `src/App.tsx`。
- **iTwin REST 客户端**：`src/clients/` 封装官方 itwins / imodels / access-control / storage / users API。
- **Part Studio UI**：ribbon、特征树、视口、参数区、状态区；工具/对话框按域组织。
- **集成测试**：`e2e/` Playwright；单元测试 Vitest；E2E 类型门禁 `tsconfig.e2e.json`。

## 不做什么

- 不建第二套模型/选择/撤销状态机；选择权威是 `store.canvas.selection`。
- 不在前端做几何求值/特征执行；写操作只经标准 FeatureOp/EditTools/事务。
- 不引入第二套渲染管线；交互渲染唯一底座是 iTwin WebGL。

## 依赖与构建顺序

本应用通过 workspace 引用 `@luban-cad/shared` 和 `@luban-cad/viewer`，viewer 入口是构建产物 `dist/`。

**全新检出或重装依赖后，必须先构建 workspace 包，再启动 dev：**

```bash
cd luban-cad
corepack pnpm@10 install
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build
cd apps/web
corepack pnpm@10 dev          # http://localhost:5300
```

## 测试

```bash
corepack pnpm@10 test          # Vitest 单测
corepack pnpm@10 exec tsc --noEmit
corepack pnpm@10 run lint
corepack pnpm@10 typecheck:e2e # Playwright specs + config 的 tsc 门禁
corepack pnpm@10 test:e2e      # Playwright 真栈；需真实 Hub/MS/WA
```

- 真栈 e2e 的前置、隔离栈端点、`E2E_*` 变量与 fail-closed 规则见根 `CLAUDE.md` 和 `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md`。
- 只跑 Playwright 本身：`corepack pnpm@10 exec playwright test`。
- 指向隔离栈时必须显式设置 `E2E_AZURITE_ENDPOINT`，不得回落到 live `127.0.0.1:10500`。

## 构建注意

`public/scripts/parse-imdl-worker.js` 是 `itwinjs-core/core/frontend` 的 imdl tile worker 快照；上游同步/重编译后必须重拷对齐。生产镜像在 `apps/web/Dockerfile` 构建尾对缺失该文件做硬断言。

## 结构

```text
src/
├── app/          # 引导/Provider/错误边界/路由守卫
├── modules/      # authentication/documents/document-details/part-studio/settings
├── clients/      # 官方 iTwin REST 客户端封装
├── common/       # 通用组件/工具
├── config/       # 前端配置
├── routes/       # 路由
└── styles/
e2e/              # Playwright 规格、helpers、种子/夹具
public/scripts/   # parse-imdl-worker.js 快照（勿手改；见“构建注意”）
```

## 文档

- [应用开发准则](../../CLAUDE.md)
- [平台开发规则](../../../CLAUDE.md)
- [开发规则总册](../../../docs/DEVELOPMENT-RULES.md)
- [真栈验证手册](../../../docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md)

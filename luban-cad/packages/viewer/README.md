# @luban-cad/viewer

玄镜CAD 的**iTwin 视图与工具宿主**：把 iTwin.js 前端启动、视口、工具注册、RPC 连接与 AccuSnap 生命周期封装为可复用的产品基座。

## 做什么

- iTwin 前端启动序列与 `Viewer` 初始化。
- 视口/视图/渲染基座与标准显示状态。
- 工具注册表（建模工具、直改工具、草图工具）与 `toolId` 唯一性。
- RPC/IPC 连接、briefcase 会话、工具与视口的生命周期桥接。
- AccuSnap/选择投影等交互基础设施。

## 不做什么

- 不拥有产品业务状态、文档/版本/权限逻辑。
- 不实现第二套选择/撤销/预览状态机；选择权威在应用 store，viewer 只做投影。
- 不直接改私有 modeling-server 或 native 内核；接口经 `@luban-cad/shared`。

## 构建

```bash
cd luban-cad
corepack pnpm@10 --filter @luban-cad/viewer run build
```

入口是 `dist/`；`apps/web` 以 workspace 依赖消费。改了 `packages/editor` 导出后必须重建 viewer `dist`，再重建/启动 web。  
改了 `itwinjs-core/` 源码后，先在根仓按 Rush 重建对应包。

## 文档

- [应用开发准则](../../CLAUDE.md)
- [平台开发规则](../../../CLAUDE.md)
- [接口冻结矩阵](../../../docs/architecture/INTERFACE-FREEZE-MATRIX.md)

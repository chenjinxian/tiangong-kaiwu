# Editor 基座（@itwin/editor-*）

玄镜CAD 的**第一方建模编辑基座**，由三个包组成：

| 包 | 路径 | 职责 |
|---|---|---|
| `@itwin/editor-common` | `common/` | 前后端共享的编辑协议/DTO |
| `@itwin/editor-backend` | `backend/` | 后端编辑类与 iModel 编辑支持 |
| `@itwin/editor-frontend` | `frontend/` | 前端编辑工具、undo/redo、项目范围/地理定位工具 |

## 做什么

- 提供标准编辑命令/工具与建模基座，供 `packages/viewer` 注册、`apps/web` 使用。
- 支持直接编辑、标准 undo/redo、native op 接口与工具生命周期。
- 作为 iTwin.js editor 模块的第一方收编位置：建模修改/新增在本目录做，fork 内不再维护 `editor/`。

## 不做什么

- 不承载应用业务规则、文档/权限/产品状态。
- 不建第二套建模 API、选择/撤销状态机或渲染管线。
- 不直接修改生成产物；不绕过 `EditTools`/标准 IPC/事务。

## 构建顺序

```bash
cd luban-cad
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build
```

`itwinjs-core` 以 `link:` 源码消费；改了底座后先在根仓按 Rush 重建对应包。上游 subtree 带回 `editor/` 时按 `docs/UPSTREAM_SYNC.md` 删除。

## 文档

- [应用开发准则](../../CLAUDE.md)
- [平台开发规则](../../../CLAUDE.md)
- [上游同步](../../../docs/UPSTREAM_SYNC.md)
- [fork 修改台账](../../../docs/ITWINJS_CORE_MODIFICATIONS.md)

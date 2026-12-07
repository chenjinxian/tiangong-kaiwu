// src/routes/WorkspaceRuntimePreviewRoute.tsx
//
// T1-AJ：受控沙箱路由薄包装。页面在 modules/workspace-runtime；本路由仅在
// `VITE_TYPED_TABS_MODE=dual` 时由 config/routes 注册，且不进入产品导航。
// 沙箱不读取真实文档/权限数据，因此不挂 RequireAuth（也不触发 Hub/MS 请求）。

import React from 'react';
import { WorkspaceRuntimePreviewPage } from '@modules/workspace-runtime';

export function WorkspaceRuntimePreviewRoute(): React.JSX.Element {
  return <WorkspaceRuntimePreviewPage />;
}

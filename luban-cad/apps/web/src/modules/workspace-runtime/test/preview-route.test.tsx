// T1-AJ：沙箱路由仅由开关注册；默认（off）不返回路由对象，不加载页面模块。

import { describe, expect, it } from 'vitest';
import { readWorkspaceRuntimeFlags } from '../flags.js';
import {
  createWorkspaceRuntimePreviewRoute,
  WORKSPACE_RUNTIME_PREVIEW_PATH,
} from '../preview-route.js';

describe('createWorkspaceRuntimePreviewRoute', () => {
  it('默认 off：不注册沙箱路由', () => {
    const route = createWorkspaceRuntimePreviewRoute(readWorkspaceRuntimeFlags({}));
    expect(route).toBeNull();
  });

  it('typed tabs dual：注册受控沙箱路由', () => {
    const route = createWorkspaceRuntimePreviewRoute(
      readWorkspaceRuntimeFlags({ VITE_TYPED_TABS_MODE: 'dual' }),
    );
    expect(route?.path).toBe(WORKSPACE_RUNTIME_PREVIEW_PATH);
    expect(route?.element).toBeTruthy();
  });

  it('enforce 保守回退为 off：仍不注册沙箱路由', () => {
    const route = createWorkspaceRuntimePreviewRoute(
      readWorkspaceRuntimeFlags({ VITE_TYPED_TABS_MODE: 'enforce' }),
    );
    expect(route).toBeNull();
  });
});

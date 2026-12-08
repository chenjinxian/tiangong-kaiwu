/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ controlled sandbox route builder.
 *
 * The route is only returned when `VITE_TYPED_TABS_MODE=dual`. With flags off
 * (`off`, invalid or conservative `enforce` fallback) it does not exist and the
 * page module is never imported. The route element lazily imports the route
 * component, so even the route wrapper is not evaluated until the enabled route
 * is rendered.
 *
 * This route is not linked from product navigation.
 */

import React, { lazy, Suspense } from 'react';
import {
  isWorkspaceRuntimeSandboxEnabled,
  readWorkspaceRuntimeFlags,
  type WorkspaceRuntimeFlags,
} from './flags.js';

export const WORKSPACE_RUNTIME_PREVIEW_PATH =
  '/documents/:iTwinId/:iModelId/workspace-runtime-preview';

/** Minimal structural route shape accepted by react-router's `RouteObject`. */
export interface WorkspaceRuntimePreviewRouteDefinition {
  readonly path: string;
  readonly element: React.ReactElement;
}

const LazyWorkspaceRuntimePreviewRoute = lazy(async () => {
  const module = await import('@routes/WorkspaceRuntimePreviewRoute.js');
  return { default: module.WorkspaceRuntimePreviewRoute };
});

export function createWorkspaceRuntimePreviewRoute(
  flags: WorkspaceRuntimeFlags = readWorkspaceRuntimeFlags(),
): WorkspaceRuntimePreviewRouteDefinition | null {
  if (!isWorkspaceRuntimeSandboxEnabled(flags)) return null;
  return {
    path: WORKSPACE_RUNTIME_PREVIEW_PATH,
    element: (
      <Suspense fallback={null}>
        <LazyWorkspaceRuntimePreviewRoute />
      </Suspense>
    ),
  };
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ workspace-runtime barrel.
 *
 * Web-internal sandbox runtime. It is not exported from `@luban-cad/shared`,
 * carries no RPC/schema and is never imported by Part Studio modules.
 */

export * from './diagnostics.js';
export * from './flags.js';
export * from './command-registry.js';
export * from './session-store.js';
export * from './selection.js';
export * from './viewport-host.js';
export * from './session-host.js';
export {
  ASSEMBLY_GATED_MODULE,
  PART_STUDIO_SANDBOX_MODULE,
  createDefaultWorkspaceRegistry,
  createWorkspaceRegistry,
} from './registry.js';
export type {
  WorkspaceModuleRuntime,
  WorkspaceRegistry,
} from './registry.js';
export * from './tab-directory.js';
export * from './legacy-tabs.js';
export * from './fixture.js';
export * from './WorkspaceRuntimePreviewPage.js';
export * from './preview-route.js';

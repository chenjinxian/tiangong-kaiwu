/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ static WorkspaceRegistry + WorkspaceModuleRuntime.
 *
 * The registry is a compile-time descriptor directory only: it does not load
 * documents, does not cache tab data and never creates a host for a gated
 * module. Part Studio is registered as a read-only sandbox module (the product
 * editor remains the legacy Part Studio path); Assembly is an honest gated stub
 * with no BriefcaseConnection, no commands and no undo.
 */

import {
  parseWorkspaceModule,
  type WorkspaceKind,
  type WorkspaceModule,
} from '@luban-cad/shared';
import {
  runtimeFailure,
  WorkspaceRuntimeOperationError,
  type WorkspaceRuntimeResult,
} from './diagnostics.js';
import {
  createDocumentSessionHost,
  type DocumentSessionHost,
  type WorkspaceSessionContext,
} from './session-host.js';

export type { WorkspaceSessionContext } from './session-host.js';

export interface WorkspaceModuleRuntime {
  readonly module: WorkspaceModule;
  createHost(
    context: WorkspaceSessionContext,
  ): WorkspaceRuntimeResult<DocumentSessionHost>;
}

export interface WorkspaceRegistry {
  get(kind: WorkspaceKind): WorkspaceModuleRuntime | undefined;
  list(): readonly WorkspaceModuleRuntime[];
  createHost(
    kind: WorkspaceKind,
    context: WorkspaceSessionContext,
  ): WorkspaceRuntimeResult<DocumentSessionHost>;
}

const SESSION_KEY_PARTS = [
  'documentToken',
  'workspaceId',
  'version',
  'sessionId',
  'viewportId',
] as const;

/**
 * Read-only typed module for the sandbox. It intentionally declares
 * `canWrite=false` and `mount.host="none"` so the descriptor cannot be mistaken
 * for the writable product Part Studio connection.
 */
const PART_STUDIO_SANDBOX_MODULE: WorkspaceModule = parseWorkspaceModule({
  schemaVersion: 1,
  moduleId: 'luban.workspace.partStudio.sandbox',
  kind: 'partStudio',
  capabilities: {
    canCreate: false,
    canOpen: true,
    canWrite: false,
  },
  mount: {
    host: 'none',
    requiresBriefcaseConnection: false,
    viewportScoped: false,
  },
  session: {
    lifecycle: 'create-open-close',
    keyParts: SESSION_KEY_PARTS,
    allowsMultipleWritableHosts: false,
  },
  store: {
    scope: 'session',
    domainKeyed: true,
    disposeOnDeactivate: true,
  },
  toolset: {
    commandIds: [],
    writePath: 'readOnly',
  },
  selectionSchema: {
    kinds: [
      'body',
      'face',
      'edge',
      'vertex',
      'part',
      'feature',
      'sketchEntity',
      'sketchVertex',
      'region',
      'mateConnector',
    ],
  },
  undoPolicy: 'none',
});

/**
 * Assembly is only a gated descriptor. `canOpen=false` with
 * `requiresBriefcaseConnection=false` makes an accidental empty writable
 * workspace impossible; `createHost` also fails closed.
 */
const ASSEMBLY_GATED_MODULE: WorkspaceModule = parseWorkspaceModule({
  schemaVersion: 1,
  moduleId: 'luban.workspace.assembly',
  kind: 'assembly',
  capabilities: {
    canCreate: false,
    canOpen: false,
    canWrite: false,
    reason: 'not-implemented',
  },
  mount: {
    host: 'none',
    requiresBriefcaseConnection: false,
    viewportScoped: false,
  },
  session: {
    lifecycle: 'create-open-close',
    keyParts: SESSION_KEY_PARTS,
    allowsMultipleWritableHosts: false,
  },
  store: {
    scope: 'session',
    domainKeyed: true,
    disposeOnDeactivate: true,
  },
  toolset: {
    commandIds: [],
    writePath: 'readOnly',
  },
  selectionSchema: {
    kinds: ['body', 'part', 'face', 'edge', 'vertex'],
  },
  undoPolicy: 'none',
});

const PART_STUDIO_RUNTIME: WorkspaceModuleRuntime = {
  module: PART_STUDIO_SANDBOX_MODULE,
  createHost: (context) => createDocumentSessionHost(context),
};

const ASSEMBLY_RUNTIME: WorkspaceModuleRuntime = {
  module: ASSEMBLY_GATED_MODULE,
  createHost: () =>
    runtimeFailure(
      'workspace/not-implemented',
      'Assembly is gated in this slice; no host is created',
      'workspaceModule.kind',
    ),
};

/**
 * Build a registry from static descriptors. Invalid descriptors and duplicate
 * kinds fail closed at construction time.
 */
export function createWorkspaceRegistry(
  modules: readonly WorkspaceModuleRuntime[],
): WorkspaceRegistry {
  const byKind = new Map<WorkspaceKind, WorkspaceModuleRuntime>();
  for (const runtime of modules) {
    const module = parseWorkspaceModule(runtime.module);
    if (byKind.has(module.kind)) {
      throw new WorkspaceRuntimeOperationError(
        'workspace/invalid-module',
        `Duplicate workspace module kind "${module.kind}"`,
      );
    }
    byKind.set(module.kind, { ...runtime, module });
  }

  return {
    get: (kind) => byKind.get(kind),
    list: () => Object.freeze([...byKind.values()]),
    createHost: (kind, context) => {
      const runtime = byKind.get(kind);
      if (runtime === undefined) {
        return runtimeFailure(
          'workspace/unsupported-kind',
          `No workspace module registered for kind "${kind}"`,
          'workspaceKind',
        );
      }
      if (context.workspaceRef.kind !== kind) {
        return runtimeFailure(
          'workspace/tab-workspace-kind-mismatch',
          `Workspace context kind "${context.workspaceRef.kind}" does not match module kind "${kind}"`,
          'workspaceRef.kind',
        );
      }
      if (!runtime.module.capabilities.canOpen) {
        return runtimeFailure(
          'workspace/not-implemented',
          `Workspace module "${kind}" is gated (${runtime.module.capabilities.reason ?? 'not-implemented'})`,
          'workspaceModule.capabilities.canOpen',
        );
      }
      return runtime.createHost(context);
    },
  };
}

/** Fresh registry instance; no global host/session state is shared. */
export function createDefaultWorkspaceRegistry(): WorkspaceRegistry {
  return createWorkspaceRegistry([PART_STUDIO_RUNTIME, ASSEMBLY_RUNTIME]);
}

export {
  ASSEMBLY_GATED_MODULE,
  PART_STUDIO_SANDBOX_MODULE,
};

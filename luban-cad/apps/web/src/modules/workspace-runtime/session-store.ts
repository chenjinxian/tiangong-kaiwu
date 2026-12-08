/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ per-session store factory.
 *
 * This store is created per sandbox `DocumentSessionHost` and keyed by the
 * shared `SelectionDomain.domainKey`. It intentionally holds only read-only
 * host/selection/diagnostic state:
 *
 * - It is not the product Part Studio store and must never become a second
 *   selection authority (P1-01 / X-03). `store.canvas.selection` remains the
 *   only product selection authority.
 * - There is no module-level singleton; every `createWorkspaceSessionStore`
 *   call returns an independent zustand vanilla store.
 * - After `dispose()`, every mutation is a fail-closed no-op.
 */

import type { SelectionRef } from '@luban-cad/shared';
import { createStore } from 'zustand/vanilla';
import type { WorkspaceRuntimeDiagnostic } from './diagnostics.js';

export type WorkspaceSessionHostState = 'inactive' | 'active' | 'disposed';

export interface WorkspaceSessionState {
  readonly domainKey: string;
  readonly hostState: WorkspaceSessionHostState;
  readonly selectionRefs: readonly SelectionRef[];
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export interface WorkspaceSessionStore {
  readonly domainKey: string;
  getState(): WorkspaceSessionState;
  subscribe(listener: (state: WorkspaceSessionState) => void): () => void;
  setHostState(state: Exclude<WorkspaceSessionHostState, 'disposed'>): void;
  replaceSelectionRefs(refs: readonly SelectionRef[]): void;
  addDiagnostics(diagnostics: readonly WorkspaceRuntimeDiagnostic[]): void;
  dispose(): void;
  isDisposed(): boolean;
}

/**
 * Create one isolated session store. `domainKey` is supplied by the shared
 * `SelectionDomain`; no domain is invented here.
 */
export function createWorkspaceSessionStore(
  domainKey: string,
): WorkspaceSessionStore {
  if (domainKey.length === 0) {
    throw new Error('WorkspaceSessionStore requires a non-empty domainKey');
  }

  const store = createStore<WorkspaceSessionState>(() => ({
    domainKey,
    hostState: 'inactive',
    selectionRefs: Object.freeze([]),
    diagnostics: Object.freeze([]),
  }));
  let disposed = false;

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    store.setState((state) => ({
      ...state,
      hostState: 'disposed',
      selectionRefs: Object.freeze([]),
    }));
  };

  return {
    domainKey,
    getState: store.getState,
    subscribe: store.subscribe,
    setHostState: (state) => {
      if (disposed) return;
      store.setState((current) => ({ ...current, hostState: state }));
    },
    replaceSelectionRefs: (refs) => {
      if (disposed) return;
      store.setState((state) => ({
        ...state,
        selectionRefs: Object.freeze([...refs]),
      }));
    },
    addDiagnostics: (diagnostics) => {
      if (disposed || diagnostics.length === 0) return;
      store.setState((state) => ({
        ...state,
        diagnostics: Object.freeze([...state.diagnostics, ...diagnostics]),
      }));
    },
    dispose,
    isDisposed: () => disposed,
  };
}

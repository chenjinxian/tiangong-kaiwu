/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ DocumentSessionHost (web-internal runtime, fixture/sandbox only).
 *
 * Key: `(documentToken, workspaceId, versionRef?, sessionId, viewportId?)`.
 * Each host owns exactly one shared `SelectionDomain`, one per-session store and
 * one detached viewport placeholder. It never reads or writes the product
 * Part Studio store, never creates a BriefcaseConnection, never acquires a write
 * lease and never persists selection refs.
 *
 * Deactivation clears the active selection projection; disposal releases the
 * store and the host fails closed afterwards. Assembly never reaches this
 * factory: it is gated at the registry boundary.
 */

import {
  checkSelectionRefDomain,
  makeSelectionDomain,
  parseDocumentRef,
  parseTypedWorkspaceRef,
  stableStringify,
  type DocumentRef,
  type LegacySelectionAdapterResult,
  type ResolvedLegacySelectionIdentity,
  type SelectionDomain,
  type SelectionRef,
  type TypedWorkspaceRef,
  type VersionRef,
} from '@luban-cad/shared';
import type { CanvasSelection } from '../part-studio/types.js';
import {
  createWorkspaceCommandRegistry,
  type WorkspaceCommandRegistry,
} from './command-registry.js';
import {
  runtimeDiagnosticFromUnknown,
  runtimeFailure,
  runtimeSuccess,
  WorkspaceRuntimeOperationError,
  type WorkspaceRuntimeDiagnostic,
  type WorkspaceRuntimeResult,
} from './diagnostics.js';
import {
  adaptWorkspaceRuntimeSelection,
  runtimeDiagnosticsFromShared,
} from './selection.js';
import {
  createWorkspaceSessionStore,
  type WorkspaceSessionStore,
} from './session-store.js';
import {
  createDetachedViewportHost,
  type WorkspaceViewportHost,
} from './viewport-host.js';

export interface WorkspaceSessionContext {
  readonly documentRef: DocumentRef;
  readonly workspaceRef: TypedWorkspaceRef;
  readonly sessionId: string;
  readonly viewportId?: string;
}

export interface DocumentSessionHostKey {
  readonly documentToken: string;
  readonly workspaceId: string;
  readonly versionRef?: VersionRef;
  readonly sessionId: string;
  readonly viewportId?: string;
}

/** Read-only capability report; this slice implements no undo stack at all. */
export interface SessionUndo {
  canUndo(): boolean;
  canRedo(): boolean;
  undo(): Promise<void>;
  redo(): Promise<void>;
}

export type SessionSelectionStatus = 'resolved' | 'display-only' | 'rejected';

export interface SessionSelectionResult {
  readonly status: SessionSelectionStatus;
  readonly ref?: SelectionRef;
  readonly persistable?: boolean;
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export interface DocumentSessionHost {
  readonly key: DocumentSessionHostKey;
  readonly sessionKey: string;
  readonly domain: SelectionDomain;
  readonly store: WorkspaceSessionStore;
  readonly commands: WorkspaceCommandRegistry;
  readonly undo: SessionUndo;
  readonly viewport: WorkspaceViewportHost;
  isActive(): boolean;
  activate(): WorkspaceRuntimeResult<void>;
  deactivate(): WorkspaceRuntimeResult<void>;
  dispose(): WorkspaceRuntimeResult<void>;
  /**
   * Legacy CanvasSelection -> shared adapter -> session store. No connection,
   * no selectionSet projection and no persistence are performed here.
   */
  applyLegacyCanvasSelection(
    selection: CanvasSelection,
    resolved?: ResolvedLegacySelectionIdentity | null,
  ): SessionSelectionResult;
}

function createCapabilityOnlyUndo(): SessionUndo {
  const unavailable = (operation: 'undo' | 'redo'): Promise<void> =>
    Promise.reject(
      new WorkspaceRuntimeOperationError(
        'command/undo-unavailable',
        `${operation} is not implemented for this sandbox host; the product undo channel is BriefcaseTxns`,
      ),
    );
  return {
    canUndo: () => false,
    canRedo: () => false,
    undo: () => unavailable('undo'),
    redo: () => unavailable('redo'),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resultDiagnostics(
  diagnostics: readonly WorkspaceRuntimeDiagnostic[],
): SessionSelectionResult {
  return { status: 'rejected', diagnostics };
}

/**
 * Create one fixture/sandbox host. This is not the product Part Studio session
 * path; it accepts only an explicit server/fixture document token and never
 * derives one from the iModel locator.
 */
export function createDocumentSessionHost(
  context: WorkspaceSessionContext,
): WorkspaceRuntimeResult<DocumentSessionHost> {
  const rawDocument = context.documentRef as unknown;
  if (
    !isRecord(rawDocument) ||
    typeof rawDocument.documentToken !== 'string' ||
    rawDocument.documentToken.trim().length === 0
  ) {
    return runtimeFailure(
      'workspace/document-token-missing',
      'A session domain requires a server-issued documentToken; the iModel locator is not an identity',
      'documentRef.documentToken',
    );
  }

  try {
    const documentRef = parseDocumentRef(context.documentRef);
    const workspaceRef = parseTypedWorkspaceRef(context.workspaceRef);
    if (workspaceRef.kind !== 'partStudio') {
      return runtimeFailure(
        'workspace/not-implemented',
        `Workspace kind "${workspaceRef.kind}" is not implemented in this slice; no host, connection, command or write is created`,
        'workspaceRef.kind',
      );
    }

    const domain = makeSelectionDomain({
      documentRef,
      workspaceRef,
      occurrencePath: [],
      mode: 'model',
      sessionId: context.sessionId,
    });
    const key: DocumentSessionHostKey = Object.freeze({
      documentToken: documentRef.documentToken,
      workspaceId: workspaceRef.workspaceId,
      ...(workspaceRef.versionRef === undefined
        ? {}
        : { versionRef: workspaceRef.versionRef }),
      sessionId: domain.sessionId,
      ...(context.viewportId === undefined
        ? {}
        : { viewportId: context.viewportId }),
    });
    const sessionKey = stableStringify({
      documentToken: key.documentToken,
      workspaceId: key.workspaceId,
      kind: workspaceRef.kind,
      ...(key.versionRef === undefined ? {} : { versionRef: key.versionRef }),
      sessionId: key.sessionId,
      ...(key.viewportId === undefined ? {} : { viewportId: key.viewportId }),
    });

    const store = createWorkspaceSessionStore(domain.domainKey);
    const commands = createWorkspaceCommandRegistry({ writable: false });
    const viewport = createDetachedViewportHost(domain.domainKey);
    const undo = createCapabilityOnlyUndo();

    return runtimeSuccess<DocumentSessionHost>({
      key,
      sessionKey,
      domain,
      store,
      commands,
      undo,
      viewport,
      isActive: () => store.getState().hostState === 'active',
      activate: () => {
        if (store.isDisposed()) {
          return runtimeFailure(
            'workspace/session-disposed',
            'Host is disposed; activation is rejected',
            'host',
          );
        }
        store.setHostState('active');
        return runtimeSuccess(undefined);
      },
      deactivate: () => {
        if (store.isDisposed()) {
          return runtimeFailure(
            'workspace/session-disposed',
            'Host is disposed; deactivation is rejected',
            'host',
          );
        }
        store.setHostState('inactive');
        store.replaceSelectionRefs([]);
        viewport.detach();
        return runtimeSuccess(undefined);
      },
      dispose: () => {
        if (store.isDisposed()) {
          return runtimeSuccess(undefined);
        }
        store.replaceSelectionRefs([]);
        viewport.dispose();
        store.dispose();
        return runtimeSuccess(undefined);
      },
      applyLegacyCanvasSelection: (selection, resolved) => {
        if (store.isDisposed()) {
          return resultDiagnostics([
            {
              code: 'workspace/session-disposed',
              message: 'Host is disposed; selection is rejected',
              path: 'selection',
            },
          ]);
        }
        if (store.getState().hostState !== 'active') {
          return resultDiagnostics([
            {
              code: 'workspace/session-inactive',
              message: 'Host must be active before applying selection',
              path: 'selection',
            },
          ]);
        }

        let adapted: LegacySelectionAdapterResult;
        try {
          adapted = adaptWorkspaceRuntimeSelection(selection, resolved);
        } catch (error) {
          return resultDiagnostics([runtimeDiagnosticFromUnknown(error, 'selection')]);
        }
        const diagnostics: WorkspaceRuntimeDiagnostic[] = [
          ...runtimeDiagnosticsFromShared(adapted.diagnostics),
        ];
        if (adapted.status !== 'resolved') {
          store.addDiagnostics(diagnostics);
          return { status: adapted.status, diagnostics };
        }

        const domainCheck = checkSelectionRefDomain(adapted.ref, domain);
        if (!domainCheck.ok) {
          const rejected = [
            ...diagnostics,
            ...runtimeDiagnosticsFromShared(domainCheck.diagnostics),
          ];
          store.addDiagnostics(rejected);
          return { status: 'rejected', diagnostics: rejected };
        }

        // Session-only by construction: this slice never pins a version and
        // never calls selectionRefToPersistentRef / any params/BIS writer.
        store.replaceSelectionRefs([adapted.ref]);
        store.addDiagnostics(diagnostics);
        return {
          status: 'resolved',
          ref: adapted.ref,
          persistable: adapted.persistable,
          diagnostics,
        };
      },
    });
  } catch (error) {
    return { ok: false, diagnostics: [runtimeDiagnosticFromUnknown(error)] };
  }
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ workspace-runtime stabilized diagnostics and result envelope.
 *
 * This is a web-internal runtime vocabulary, not a cross-repo contract. It
 * deliberately uses `string` codes because the shared workspace contract's
 * diagnostic-code union predates runtime-only codes such as
 * `workspace/document-token-missing` and `command/unavailable`; changing that
 * union would require a shared bump and a paired release, which this slice is
 * explicitly not allowed to do.
 */

import { WorkspaceContractError } from '@luban-cad/shared';

export interface WorkspaceRuntimeDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly path?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface WorkspaceRuntimeSuccess<T> {
  readonly ok: true;
  readonly value: T;
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export interface WorkspaceRuntimeFailure {
  readonly ok: false;
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export type WorkspaceRuntimeResult<T> =
  | WorkspaceRuntimeSuccess<T>
  | WorkspaceRuntimeFailure;

export function runtimeDiagnostic(
  code: string,
  message: string,
  path?: string,
  details?: Readonly<Record<string, unknown>>,
): WorkspaceRuntimeDiagnostic {
  return {
    code,
    message,
    ...(path === undefined ? {} : { path }),
    ...(details === undefined ? {} : { details }),
  };
}

export function runtimeFailure(
  code: string,
  message: string,
  path?: string,
  details?: Readonly<Record<string, unknown>>,
): WorkspaceRuntimeFailure {
  return { ok: false, diagnostics: [runtimeDiagnostic(code, message, path, details)] };
}

export function runtimeFailureFromDiagnostics(
  diagnostics: readonly WorkspaceRuntimeDiagnostic[],
): WorkspaceRuntimeFailure {
  return { ok: false, diagnostics };
}

export function runtimeSuccess<T>(
  value: T,
  diagnostics: readonly WorkspaceRuntimeDiagnostic[] = [],
): WorkspaceRuntimeSuccess<T> {
  return { ok: true, value, diagnostics };
}

/** Preserve shared contract code/path when a shared validator rejects input. */
export function runtimeDiagnosticFromUnknown(
  error: unknown,
  fallbackPath = 'value',
): WorkspaceRuntimeDiagnostic {
  if (error instanceof WorkspaceContractError) {
    return {
      code: error.code,
      message: error.message,
      path: error.path,
    };
  }
  const message = error instanceof Error ? error.message : 'Unknown runtime error';
  return runtimeDiagnostic('workspace/invalid-runtime-input', message, fallbackPath);
}

/**
 * Honest failure for operations that are intentionally not implemented in this
 * slice (undo/redo execution, viewport projection). Never a silent no-op.
 */
export class WorkspaceRuntimeOperationError extends Error {
  public constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkspaceRuntimeOperationError';
  }
}

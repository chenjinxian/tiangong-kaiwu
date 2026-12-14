/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-05 internal history-preview schema slice: one deterministic
 * validate -> plan entry shared by preview and commit, a canonical plan
 * digest, a pure commit-time base check and a failure-free receipt shape
 * (AIRR-P1A-PREVIEW-PLAN-2026-12-08, schema portion only).
 *
 * # Scope and non-claims
 *
 * Pure, additive, shared-only planning/validation on top of
 * `history-contract.ts` (canonical `HistoryRow` tree), the S2-01 row-kind gate
 * (`history-schema.ts`), the S2-03 pure edit plans (`history-edit.ts`) and the
 * S2-04 pure state plans (`history-state.ts`). It does **not** register RPC,
 * bump `interfaceVersion`, write BIS/iModel, migrate a document, execute a
 * feature, evaluate geometry, run an evaluator, read or write a real cache,
 * allocate IDs, persist a plan/receipt, open a transaction, group undo, or
 * wire the backend/web/viewer. There is no clock and no randomness: every
 * digest is a pure function of canonical JSON.
 *
 * The AIRR is still **Draft / Pending**; D-R5 (ports/multi-output scope) has
 * no direct dependency on this slice, but D-R6 (legacy snapshot/migration) and
 * execution/persistence/RPC/undo groups remain open. This module is a
 * workspace schema slice, not an S2-05 completion, not an approval and not
 * product activation. It is intentionally **not** re-exported from
 * `src/modeling/index.ts`, so it stays outside the frozen modeling-contract
 * export surface (`docs/architecture/modeling-contract-freeze.json`) and
 * changes no cross-repo contract.
 *
 * # Semantics (this slice)
 *
 * - **One entry.** `planHistoryPreview(request)` is the single validate ->
 *   plan entry. A preview calls it directly; commit calls
 *   `commitHistoryPreview(request)`, which re-runs the same builder against
 *   the current verified base and requires the recomputed plan digest to equal
 *   the submitted one. Success is therefore preview = commit (same inputs ->
 *   same canonical plan/digest).
 * - **Base identity.** A plan pins the caller-declared ordered-history
 *   envelope `{schemaVersion, revision, journalSeq}` plus `rowsHash`, a
 *   `sha256:` digest over the canonical base rows in `historyPosition` order.
 *   The hash is computed from the validated rows, never trusted from the
 *   caller. Array order of the input `rows` does not change the digest.
 * - **Deterministic plan digest.** `planDigest` is
 *   `sha256:` + SHA-256 hex of the canonical JSON of
 *   `{schemaVersion, base, intent, rows, order, summary}` using the
 *   dependency-free `stableStringifyJson`/`sha256Hex` pair. Every normalized
 *   intent is re-submittable: commit rebuilds from the *normalized* intent, so
 *   two semantically identical requests (for example a reorder group listed in
 *   a different request order, or dirty row ids in a different order) share
 *   one digest.
 * - **Intent surface.** The slice reuses the S2-03 plans for insert / delete /
 *   reorder / rollback clip and the S2-04 plans for suppress / unsuppress /
 *   set-fault / clear-fault / set-pending / clear-pending. Unknown intents and
 *   malformed intent envelopes fail with the new `history-preview/*` family;
 *   a valid intent whose plan violates the canonical/edit/state contract
 *   fails with that contract's stable code (never a second rule set).
 * - **Commit-time base check.** Commit first re-validates the plan (including
 *   digest recomputation, so a tampered plan is rejected), then requires a
 *   *verifiable* current base. A cold/unavailable base is rejected fail-closed
 *   (`history-preview/cold-cache-unavailable`) without reading a real cache.
 *   A mismatching revision, journal sequence or rows hash is
 *   `history-preview/stale-base`; a digest that no longer matches the rebuilt
 *   plan is `history-preview/digest-mismatch`.
 * - **Receipt shape only.** `buildHistoryPreviewReceipt` returns
 *   `{planDigest, base, summary, idempotencyKey}` with no persistence. The
 *   summary is the pure base -> planned comparison (row/output counts,
 *   order, added/removed/changed row ids, effective status counts) and is
 *   covered by the plan digest. Execution warnings/errors are out of scope and
 *   the pure plan emits empty `warnings`/`errors` arrays.
 * - **Zero partial result.** Every failure returns `plan: undefined` (or
 *   `receipt: undefined`), empty `rows`/`order`, one path-addressed
 *   diagnostic, and never mutates the input array or its rows. No failure
 *   returns a half-planned tree.
 *
 * No Onshape 1:1 completion, execution, persistence, RPC, undo group, P1-A,
 * Phase 1, Gate, Stage or release is claimed here.
 */

import {
  HISTORY_ROW_STATUSES,
  HistoryContractError,
  type HistoryContractErrorCode,
  type HistoryRow,
  type HistoryRowFaultState,
  type HistoryRowPendingState,
  isRowId,
  parseHistoryRow,
  type RowId,
  validateHistoryRows,
} from './history-contract.js';
import {
  HistoryEditError,
  type HistoryEditErrorCode,
  type HistoryEditIssueCode,
  planDeleteHistoryRow,
  planHistoryRollbackClip,
  planInsertHistoryRow,
  planReorderHistoryGroup,
} from './history-edit.js';
import {
  assertS2HistoryRowKind,
  HistorySchemaError,
  type HistorySchemaErrorCode,
  type HistorySchemaIssueCode,
} from './history-schema.js';
import {
  HistoryStateError,
  type HistoryStateErrorCode,
  type HistoryStateIssueCode,
  parseHistoryRowFaultSpec,
  planClearHistoryRowFault,
  planClearHistoryRowPending,
  planSetHistoryRowFault,
  planSetHistoryRowPending,
  planSuppressHistoryRow,
  planUnsuppressHistoryRow,
} from './history-state.js';
import {
  type OutputRevision,
  parseOutputRevision,
} from './output-revision.js';
import { stableStringifyJson } from './canonical-json.js';
import { sha256Hex } from './sha256.js';
import {
  diagnostic,
  type QueryDiagnostic,
} from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Additive internal schema-slice version for the plan/commit request
 * envelope. Bump on an incompatible shape change; it is not an RPC
 * `interfaceVersion` and does not authorize a cross-repo release.
 */
export const HISTORY_PREVIEW_SCHEMA_VERSION = 'map-history-preview/1';

/** Version of the pinned base identity shape. */
export const HISTORY_PREVIEW_BASE_SCHEMA_VERSION =
  'map-history-preview-base/1';

/** Version of the canonical plan shape (and of its digest payload). */
export const HISTORY_PREVIEW_PLAN_SCHEMA_VERSION =
  'map-history-preview-plan/1';

/** Version of the pure receipt shape. */
export const HISTORY_PREVIEW_RECEIPT_SCHEMA_VERSION =
  'map-history-preview-receipt/1';

/**
 * New S2-05 preview/commit failure codes, composed with the canonical
 * `history/*`, S2-01 `history-schema/*`, S2-03 `history-edit/*` and S2-04
 * `history-state/*` families. Every code is stable and path-addressed through
 * `QueryDiagnostic`.
 */
export const HISTORY_PREVIEW_ISSUE_CODES = Object.freeze([
  'history-preview/unknown-version',
  'history-preview/invalid-request',
  'history-preview/invalid-base',
  'history-preview/cold-cache-unavailable',
  'history-preview/stale-base',
  'history-preview/digest-mismatch',
  'history-preview/unknown-edit-intent',
  'history-preview/invalid-edit-intent',
  'history-preview/invalid-plan',
  'history-preview/invalid-idempotency-key',
] as const);

export type HistoryPreviewIssueCode =
  (typeof HISTORY_PREVIEW_ISSUE_CODES)[number];

export type HistoryPreviewErrorCode =
  | HistorySchemaErrorCode
  | HistoryEditIssueCode
  | HistoryStateIssueCode
  | HistoryPreviewIssueCode;

/** The edit-intent kinds the single validate -> plan entry accepts. */
export const HISTORY_PREVIEW_EDIT_KINDS = Object.freeze([
  'insert',
  'delete',
  'reorder',
  'rollback-clip',
  'suppress',
  'unsuppress',
  'set-fault',
  'clear-fault',
  'set-pending',
  'clear-pending',
] as const);

export type HistoryPreviewEditKind =
  (typeof HISTORY_PREVIEW_EDIT_KINDS)[number];

/** `sha256:` + 64 lowercase hex: the only accepted digest/hash wire shape. */
const PREVIEW_DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const EDIT_KIND_LOOKUP = new Set<string>(HISTORY_PREVIEW_EDIT_KINDS);

// =============================================================================
// Errors / result shapes
// =============================================================================

/** Structured, locale-neutral failure for the S2-05 preview/commit slice. */
export class HistoryPreviewError extends Error {
  public constructor(
    public readonly code: HistoryPreviewIssueCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistoryPreviewError';
  }
}

/** Carries a S2-03/S2-04 plan result failure to the top-level failure shape. */
class PreviewPlanFailure extends Error {
  public constructor(
    public readonly code: HistoryPreviewErrorCode,
    public readonly entry: QueryDiagnostic,
  ) {
    super(entry.message ?? entry.code);
    this.name = 'PreviewPlanFailure';
  }
}

export interface HistoryPreviewBaseV1 {
  readonly schemaVersion: typeof HISTORY_PREVIEW_BASE_SCHEMA_VERSION;
  /** Caller-declared ordered-history revision; non-negative safe integer. */
  readonly revision: number;
  /** Caller-declared journal sequence; non-negative safe integer. */
  readonly journalSeq: number;
  /** `sha256:` digest of the canonical base rows in history order. */
  readonly rowsHash: string;
}

/** Caller-declared base envelope; `rowsHash` is always computed, never input. */
export interface HistoryPreviewBaseInputV1 {
  readonly schemaVersion: typeof HISTORY_PREVIEW_BASE_SCHEMA_VERSION;
  readonly revision: number;
  readonly journalSeq: number;
}

export interface HistoryPreviewStatusCountsV1 {
  readonly active: number;
  readonly pending: number;
  readonly faulted: number;
  readonly suppressed: number;
  readonly 'rollback-clipped': number;
}

/** Pure base -> planned comparison; execution diagnostics are out of scope. */
export interface HistoryPreviewSummaryV1 {
  readonly rowCount: number;
  readonly outputCount: number;
  readonly order: readonly RowId[];
  /** Planned rows absent from the base, in planned order. */
  readonly addedRowIds: readonly RowId[];
  /** Base rows absent from the plan, in base order. */
  readonly removedRowIds: readonly RowId[];
  /** Rows in both trees whose canonical JSON changed, in planned order. */
  readonly changedRowIds: readonly RowId[];
  readonly statusCounts: HistoryPreviewStatusCountsV1;
  /** Always empty in the pure schema slice; execution is not performed. */
  readonly warnings: readonly QueryDiagnostic[];
  /** Always empty on success; failures return a diagnostic instead. */
  readonly errors: readonly QueryDiagnostic[];
}

export type HistoryPreviewIntentInputV1 =
  | {
      readonly kind: 'insert';
      readonly row: unknown;
      readonly position: number;
    }
  | { readonly kind: 'delete'; readonly rowId: RowId }
  | {
      readonly kind: 'reorder';
      readonly rowIds: readonly RowId[];
      readonly toPosition: number;
    }
  | { readonly kind: 'rollback-clip'; readonly cursor: number }
  | {
      readonly kind: 'suppress';
      readonly rowId: RowId;
      readonly options?: unknown;
    }
  | { readonly kind: 'unsuppress'; readonly rowId: RowId }
  | {
      readonly kind: 'set-fault';
      readonly rowId: RowId;
      readonly fault: unknown;
    }
  | { readonly kind: 'clear-fault'; readonly rowId: RowId }
  | {
      readonly kind: 'set-pending';
      readonly rowId: RowId;
      readonly pending: unknown;
    }
  | { readonly kind: 'clear-pending'; readonly rowId: RowId };

/**
 * Normalized, re-submittable intent. It is structurally assignable to
 * `HistoryPreviewIntentInputV1`, so commit rebuilds through the same entry.
 */
export type HistoryPreviewEditIntentV1 =
  | {
      readonly kind: 'insert';
      readonly row: HistoryRow;
      readonly position: number;
    }
  | { readonly kind: 'delete'; readonly rowId: RowId }
  | {
      readonly kind: 'reorder';
      readonly rowIds: readonly RowId[];
      readonly toPosition: number;
    }
  | { readonly kind: 'rollback-clip'; readonly cursor: number }
  | {
      readonly kind: 'suppress';
      readonly rowId: RowId;
      readonly options?: { readonly reason?: string };
    }
  | { readonly kind: 'unsuppress'; readonly rowId: RowId }
  | {
      readonly kind: 'set-fault';
      readonly rowId: RowId;
      readonly fault: HistoryRowFaultState;
    }
  | { readonly kind: 'clear-fault'; readonly rowId: RowId }
  | {
      readonly kind: 'set-pending';
      readonly rowId: RowId;
      readonly pending: HistoryRowPendingState;
    }
  | { readonly kind: 'clear-pending'; readonly rowId: RowId };

export interface HistoryPreviewPlanV1 {
  readonly schemaVersion: typeof HISTORY_PREVIEW_PLAN_SCHEMA_VERSION;
  readonly base: HistoryPreviewBaseV1;
  readonly intent: HistoryPreviewEditIntentV1;
  /** Planned rows in `historyPosition` order. */
  readonly rows: readonly HistoryRow[];
  readonly order: readonly RowId[];
  readonly summary: HistoryPreviewSummaryV1;
  /** `sha256:` canonical plan digest. */
  readonly planDigest: string;
}

export interface HistoryPreviewPlanRequestV1 {
  readonly schemaVersion: typeof HISTORY_PREVIEW_SCHEMA_VERSION;
  readonly base: HistoryPreviewBaseInputV1;
  readonly rows: readonly HistoryRow[];
  readonly intent: HistoryPreviewIntentInputV1;
}

/**
 * Commit-time current base envelope. `available: false` models a cold or
 * otherwise unverifiable base; the pure validator rejects it fail-closed
 * without reading any real cache.
 */
export interface HistoryPreviewCurrentBaseV1 {
  readonly schemaVersion: typeof HISTORY_PREVIEW_BASE_SCHEMA_VERSION;
  readonly available: boolean;
  readonly revision?: number;
  readonly journalSeq?: number;
  readonly rows?: readonly HistoryRow[];
}

export interface HistoryPreviewCommitRequestV1 {
  readonly schemaVersion: typeof HISTORY_PREVIEW_SCHEMA_VERSION;
  readonly plan: unknown;
  readonly current: HistoryPreviewCurrentBaseV1;
}

/** Pure receipt shape; it is never persisted by this slice. */
export interface HistoryPreviewReceiptV1 {
  readonly schemaVersion: typeof HISTORY_PREVIEW_RECEIPT_SCHEMA_VERSION;
  readonly planDigest: string;
  readonly base: HistoryPreviewBaseV1;
  readonly summary: HistoryPreviewSummaryV1;
  readonly idempotencyKey: string;
}

export interface HistoryPreviewPlanResultV1 {
  ok: boolean;
  code: HistoryPreviewErrorCode | null;
  diagnostics: QueryDiagnostic[];
  plan?: HistoryPreviewPlanV1;
  /** Planned rows on success; empty on failure (zero partial result). */
  rows: HistoryRow[];
  order: RowId[];
}

export interface HistoryPreviewCommitResultV1 {
  ok: boolean;
  code: HistoryPreviewErrorCode | null;
  diagnostics: QueryDiagnostic[];
  planDigest?: string;
  base?: HistoryPreviewBaseV1;
  /** The rebuilt plan; present only on success. */
  plan?: HistoryPreviewPlanV1;
  rows: HistoryRow[];
  order: RowId[];
}

export interface HistoryPreviewReceiptResultV1 {
  ok: boolean;
  code: HistoryPreviewErrorCode | null;
  diagnostics: QueryDiagnostic[];
  receipt?: HistoryPreviewReceiptV1;
}

// =============================================================================
// Strict parsing primitives (local; S2-01..04 internals stay untouched)
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  if (value === Object.prototype) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function expectRecord(
  value: unknown,
  path: string,
  code: HistoryPreviewIssueCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistoryPreviewError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistoryPreviewError(
        code,
        `${path}.${key}`,
        'Contract fields must be own enumerable data properties',
      );
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: HistoryPreviewIssueCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new HistoryPreviewError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: HistoryPreviewIssueCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistoryPreviewError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistoryPreviewError(
        code,
        `${path}[${index}]`,
        'Sparse or undefined array items are not canonical JSON',
      );
    }
  }
  return value;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function expectNonNegativeSafeInteger(
  value: unknown,
  path: string,
  code: HistoryPreviewIssueCode,
): number {
  if (!isNonNegativeSafeInteger(value)) {
    throw new HistoryPreviewError(
      code,
      path,
      'Expected a non-negative safe integer',
    );
  }
  return value;
}

function expectFiniteNumber(
  value: unknown,
  path: string,
  code: HistoryPreviewIssueCode,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HistoryPreviewError(code, path, 'Expected a finite number');
  }
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: HistoryPreviewIssueCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HistoryPreviewError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function expectDigest(
  value: unknown,
  path: string,
  code: HistoryPreviewIssueCode,
): string {
  if (typeof value !== 'string' || !PREVIEW_DIGEST_PATTERN.test(value)) {
    throw new HistoryPreviewError(
      code,
      path,
      'Expected a sha256: followed by 64 lowercase hex characters',
    );
  }
  return value;
}

/**
 * Version gates always fail with `unknown-version`, including a missing
 * field: an unversioned envelope is not a known version and cannot be
 * verified.
 */
function expectVersion(
  value: unknown,
  expected: string,
  path: string,
): void {
  if (typeof value !== 'string' || value !== expected) {
    throw new HistoryPreviewError(
      'history-preview/unknown-version',
      path,
      `Unknown version ${JSON.stringify(value) ?? 'undefined'}; expected ${expected}`,
    );
  }
}

function expectRowIdValue(
  value: unknown,
  path: string,
  code: HistoryPreviewIssueCode,
): RowId {
  if (!isRowId(value)) {
    throw new HistoryPreviewError(
      code,
      path,
      'Expected an opaque, prototype-safe row id; indexes and positional ids are not identity',
    );
  }
  return value;
}

// =============================================================================
// Failure / base helpers
// =============================================================================

function diagnosticOf(
  error:
    | HistoryPreviewError
    | HistoryEditError
    | HistoryStateError
    | HistorySchemaError
    | HistoryContractError,
): QueryDiagnostic {
  if (error instanceof HistoryPreviewError) {
    return diagnostic(error.code, error.message, error.path, error.details);
  }
  if (error instanceof HistoryEditError) {
    return diagnostic(error.code, error.message, error.path, error.details);
  }
  if (error instanceof HistoryStateError) {
    return diagnostic(error.code, error.message, error.path, error.details);
  }
  return diagnostic(error.code, error.message, error.path);
}

function previewFailure<T extends {
  ok: boolean;
  code: HistoryPreviewErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (error instanceof PreviewPlanFailure) {
    return { ...base, ok: false, code: error.code, diagnostics: [error.entry] };
  }
  if (
    error instanceof HistoryPreviewError ||
    error instanceof HistoryEditError ||
    error instanceof HistoryStateError ||
    error instanceof HistorySchemaError ||
    error instanceof HistoryContractError
  ) {
    return {
      ...base,
      ok: false,
      code: error.code,
      diagnostics: [diagnosticOf(error)],
    };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return {
    ...base,
    ok: false,
    code: 'history-preview/invalid-request',
    diagnostics: [diagnostic('history-preview/invalid-request', message)],
  };
}

/**
 * Propagate a S2-03/S2-04 result failure without inventing a second code:
 * the first diagnostic and the plan's own stable code are preserved.
 */
function requirePlanOk<T extends {
  ok: boolean;
  code: HistoryPreviewErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(result: T): T {
  if (!result.ok) {
    const code = result.code ?? 'history-preview/invalid-request';
    const entry = result.diagnostics[0] ?? diagnostic(code);
    throw new PreviewPlanFailure(code, entry);
  }
  return result;
}

/**
 * Validate the base tree with the canonical cross-row validator (the single
 * tree authority) and gate every row kind on the S2-01 slice. Returns fresh
 * parsed rows sorted by `historyPosition`; the caller's array/rows are never
 * mutated.
 */
function prepareBaseRows(value: unknown, path = 'rows'): HistoryRow[] {
  const checked = validateHistoryRows(value);
  if (!checked.ok) {
    const first = checked.diagnostics[0];
    throw new HistoryContractError(
      checked.code ?? 'history/invalid-row',
      first?.path ?? path,
      first?.message,
    );
  }
  for (const row of checked.rows) {
    assertS2HistoryRowKind(row.rowKind, `${path}.${row.rowId}.rowKind`);
  }
  return [...checked.rows].sort(
    (left, right) => left.historyPosition - right.historyPosition,
  );
}

/** `sha256:` digest of canonical rows in history order. */
function rowsHashOf(rows: readonly HistoryRow[]): string {
  return `sha256:${sha256Hex(stableStringifyJson(rows))}`;
}

// =============================================================================
// Base identity parsing
// =============================================================================

const BASE_KEYS = ['schemaVersion', 'revision', 'journalSeq', 'rowsHash'] as const;
const BASE_INPUT_KEYS = ['schemaVersion', 'revision', 'journalSeq'] as const;

/** Strictly parse a pinned base identity (including `rowsHash`). */
export function parseHistoryPreviewBaseV1(
  value: unknown,
  path = 'base',
): HistoryPreviewBaseV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-base');
  rejectUnknownKeys(obj, BASE_KEYS, path, 'history-preview/invalid-base');
  expectVersion(obj.schemaVersion, HISTORY_PREVIEW_BASE_SCHEMA_VERSION, `${path}.schemaVersion`);
  const revision = expectNonNegativeSafeInteger(
    obj.revision,
    `${path}.revision`,
    'history-preview/invalid-base',
  );
  const journalSeq = expectNonNegativeSafeInteger(
    obj.journalSeq,
    `${path}.journalSeq`,
    'history-preview/invalid-base',
  );
  const rowsHash = expectDigest(obj.rowsHash, `${path}.rowsHash`, 'history-preview/invalid-base');
  return {
    schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
    revision,
    journalSeq,
    rowsHash,
  };
}

function parseBaseInput(
  value: unknown,
  path = 'base',
): HistoryPreviewBaseInputV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-base');
  rejectUnknownKeys(obj, BASE_INPUT_KEYS, path, 'history-preview/invalid-base');
  expectVersion(obj.schemaVersion, HISTORY_PREVIEW_BASE_SCHEMA_VERSION, `${path}.schemaVersion`);
  return {
    schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
    revision: expectNonNegativeSafeInteger(
      obj.revision,
      `${path}.revision`,
      'history-preview/invalid-base',
    ),
    journalSeq: expectNonNegativeSafeInteger(
      obj.journalSeq,
      `${path}.journalSeq`,
      'history-preview/invalid-base',
    ),
  };
}

// =============================================================================
// Edit-intent parsing
// =============================================================================

const INTENT_KEYS: Readonly<Record<HistoryPreviewEditKind, readonly string[]>> =
  Object.freeze({
    insert: ['kind', 'row', 'position'],
    delete: ['kind', 'rowId'],
    reorder: ['kind', 'rowIds', 'toPosition'],
    'rollback-clip': ['kind', 'cursor'],
    suppress: ['kind', 'rowId', 'options'],
    unsuppress: ['kind', 'rowId'],
    'set-fault': ['kind', 'rowId', 'fault'],
    'clear-fault': ['kind', 'rowId'],
    'set-pending': ['kind', 'rowId', 'pending'],
    'clear-pending': ['kind', 'rowId'],
  });

function parseIntentKind(value: unknown, path: string): HistoryPreviewEditKind {
  if (typeof value !== 'string' || !EDIT_KIND_LOOKUP.has(value)) {
    throw new HistoryPreviewError(
      'history-preview/unknown-edit-intent',
      path,
      `Unknown edit intent ${JSON.stringify(value) ?? 'undefined'}`,
    );
  }
  return value as HistoryPreviewEditKind;
}

function parseIntentRowIds(value: unknown, path: string): RowId[] {
  const raw = expectArray(value, path, 'history-preview/invalid-edit-intent');
  return raw.map((entry, index) =>
    expectRowIdValue(entry, `${path}[${index}]`, 'history-preview/invalid-edit-intent'));
}

/**
 * Strictly parse the caller's edit-intent envelope. Payloads handed to the
 * S2-03/S2-04 plans stay `unknown` here; their strict parsers remain the
 * authority for row/fault/pending/option shape.
 */
export function parseHistoryPreviewIntentV1(
  value: unknown,
  path = 'intent',
): HistoryPreviewIntentInputV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-edit-intent');
  const kind = parseIntentKind(obj.kind, `${path}.kind`);
  rejectUnknownKeys(obj, INTENT_KEYS[kind], path, 'history-preview/invalid-edit-intent');
  switch (kind) {
    case 'insert':
      if (obj.row === undefined) {
        throw new HistoryPreviewError(
          'history-preview/invalid-edit-intent',
          `${path}.row`,
          'Insert requires the row to insert',
        );
      }
      return {
        kind,
        row: obj.row,
        position: expectFiniteNumber(
          obj.position,
          `${path}.position`,
          'history-preview/invalid-edit-intent',
        ),
      };
    case 'delete':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-edit-intent'),
      };
    case 'reorder':
      return {
        kind,
        rowIds: parseIntentRowIds(obj.rowIds, `${path}.rowIds`),
        toPosition: expectFiniteNumber(
          obj.toPosition,
          `${path}.toPosition`,
          'history-preview/invalid-edit-intent',
        ),
      };
    case 'rollback-clip':
      return {
        kind,
        cursor: expectFiniteNumber(
          obj.cursor,
          `${path}.cursor`,
          'history-preview/invalid-edit-intent',
        ),
      };
    case 'suppress':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-edit-intent'),
        ...(obj.options === undefined ? {} : { options: obj.options }),
      };
    case 'unsuppress':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-edit-intent'),
      };
    case 'set-fault':
      if (obj.fault === undefined) {
        throw new HistoryPreviewError(
          'history-preview/invalid-edit-intent',
          `${path}.fault`,
          'set-fault requires a fault spec',
        );
      }
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-edit-intent'),
        fault: obj.fault,
      };
    case 'clear-fault':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-edit-intent'),
      };
    case 'set-pending':
      if (obj.pending === undefined) {
        throw new HistoryPreviewError(
          'history-preview/invalid-edit-intent',
          `${path}.pending`,
          'set-pending requires a pending spec',
        );
      }
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-edit-intent'),
        pending: obj.pending,
      };
    case 'clear-pending':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-edit-intent'),
      };
    default:
      return parseIntentKind(kind, `${path}.kind`) as never;
  }
}

const SUPPRESS_OPTION_KEYS = ['reason'] as const;

function parseNormalizedSuppressOptions(
  value: unknown,
  path: string,
): { reason?: string } | undefined {
  if (value === undefined) return undefined;
  const obj = expectRecord(value, path, 'history-preview/invalid-plan');
  rejectUnknownKeys(obj, SUPPRESS_OPTION_KEYS, path, 'history-preview/invalid-plan');
  if (obj.reason === undefined) return {};
  return {
    reason: expectNonEmptyString(obj.reason, `${path}.reason`, 'history-preview/invalid-plan'),
  };
}

const PENDING_KEYS = ['sinceRevision', 'reason', 'dirtyRowIds'] as const;

function parsePreviewRevision(
  value: unknown,
  path: string,
): OutputRevision {
  try {
    return parseOutputRevision(value, path);
  } catch (error) {
    if (error instanceof HistoryContractError) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        path,
        error.message,
      );
    }
    throw error;
  }
}

function parseNormalizedPending(
  value: unknown,
  path: string,
): HistoryRowPendingState {
  const obj = expectRecord(value, path, 'history-preview/invalid-plan');
  rejectUnknownKeys(obj, PENDING_KEYS, path, 'history-preview/invalid-plan');
  const sinceRevision = parsePreviewRevision(obj.sinceRevision, `${path}.sinceRevision`);
  const reason = obj.reason === undefined
    ? undefined
    : expectNonEmptyString(obj.reason, `${path}.reason`, 'history-preview/invalid-plan');
  let dirtyRowIds: RowId[] | undefined;
  if (obj.dirtyRowIds !== undefined) {
    const raw = expectArray(obj.dirtyRowIds, `${path}.dirtyRowIds`, 'history-preview/invalid-plan');
    const seen = new Set<string>();
    dirtyRowIds = raw.map((entry, index) => {
      const rowId = expectRowIdValue(
        entry,
        `${path}.dirtyRowIds[${index}]`,
        'history-preview/invalid-plan',
      );
      if (seen.has(rowId)) {
        throw new HistoryPreviewError(
          'history-preview/invalid-plan',
          `${path}.dirtyRowIds[${index}]`,
          `Duplicate dirty row ${rowId}`,
        );
      }
      seen.add(rowId);
      return rowId;
    });
  }
  return {
    sinceRevision,
    ...(reason === undefined ? {} : { reason }),
    ...(dirtyRowIds === undefined ? {} : { dirtyRowIds }),
  };
}

/** Parse a normalized intent from an already-built plan. */
function parseNormalizedIntent(
  value: unknown,
  path = 'intent',
): HistoryPreviewEditIntentV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-plan');
  const kind = parseIntentKind(obj.kind, `${path}.kind`);
  rejectUnknownKeys(obj, INTENT_KEYS[kind], path, 'history-preview/invalid-plan');
  switch (kind) {
    case 'insert':
      return {
        kind,
        row: requireParsedRow(obj.row, `${path}.row`),
        position: expectFiniteNumber(obj.position, `${path}.position`, 'history-preview/invalid-plan'),
      };
    case 'delete':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-plan'),
      };
    case 'reorder': {
      const raw = expectArray(obj.rowIds, `${path}.rowIds`, 'history-preview/invalid-plan');
      const seen = new Set<string>();
      const rowIds = raw.map((entry, index) => {
        const rowId = expectRowIdValue(
          entry,
          `${path}.rowIds[${index}]`,
          'history-preview/invalid-plan',
        );
        if (seen.has(rowId)) {
          throw new HistoryPreviewError(
            'history-preview/invalid-plan',
            `${path}.rowIds[${index}]`,
            `Duplicate reorder row ${rowId}`,
          );
        }
        seen.add(rowId);
        return rowId;
      });
      return {
        kind,
        rowIds,
        toPosition: expectFiniteNumber(
          obj.toPosition,
          `${path}.toPosition`,
          'history-preview/invalid-plan',
        ),
      };
    }
    case 'rollback-clip':
      return {
        kind,
        cursor: expectFiniteNumber(obj.cursor, `${path}.cursor`, 'history-preview/invalid-plan'),
      };
    case 'suppress': {
      const options = parseNormalizedSuppressOptions(obj.options, `${path}.options`);
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-plan'),
        ...(options === undefined ? {} : { options }),
      };
    }
    case 'unsuppress':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-plan'),
      };
    case 'set-fault':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-plan'),
        fault: parseHistoryRowFaultSpec(obj.fault, `${path}.fault`),
      };
    case 'clear-fault':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-plan'),
      };
    case 'set-pending':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-plan'),
        pending: parseNormalizedPending(obj.pending, `${path}.pending`),
      };
    case 'clear-pending':
      return {
        kind,
        rowId: expectRowIdValue(obj.rowId, `${path}.rowId`, 'history-preview/invalid-plan'),
      };
    default:
      return parseIntentKind(kind, `${path}.kind`) as never;
  }
}

function requireParsedRow(value: unknown, path: string): HistoryRow {
  try {
    return parseHistoryRow(value, path);
  } catch (error) {
    if (error instanceof HistoryContractError) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        error.path,
        error.message,
      );
    }
    throw error;
  }
}

// =============================================================================
// Summary
// =============================================================================

function statusCountsOf(rows: readonly HistoryRow[]): HistoryPreviewStatusCountsV1 {
  const counts = {
    active: 0,
    pending: 0,
    faulted: 0,
    suppressed: 0,
    'rollback-clipped': 0,
  };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

function summarizeRows(
  baseRows: readonly HistoryRow[],
  plannedRows: readonly HistoryRow[],
): HistoryPreviewSummaryV1 {
  const baseById = new Map<string, HistoryRow>();
  for (const row of baseRows) baseById.set(row.rowId, row);
  const plannedById = new Map<string, HistoryRow>();
  for (const row of plannedRows) plannedById.set(row.rowId, row);

  const addedRowIds: RowId[] = [];
  const changedRowIds: RowId[] = [];
  for (const row of plannedRows) {
    const before = baseById.get(row.rowId);
    if (before === undefined) {
      addedRowIds.push(row.rowId);
    } else if (stableStringifyJson(before) !== stableStringifyJson(row)) {
      changedRowIds.push(row.rowId);
    }
  }
  const removedRowIds: RowId[] = [];
  for (const row of baseRows) {
    if (!plannedById.has(row.rowId)) removedRowIds.push(row.rowId);
  }

  return {
    rowCount: plannedRows.length,
    outputCount: plannedRows.reduce((total, row) => total + row.outputs.length, 0),
    order: plannedRows.map((row) => row.rowId),
    addedRowIds,
    removedRowIds,
    changedRowIds,
    statusCounts: statusCountsOf(plannedRows),
    warnings: [],
    errors: [],
  };
}

const SUMMARY_KEYS = [
  'rowCount',
  'outputCount',
  'order',
  'addedRowIds',
  'removedRowIds',
  'changedRowIds',
  'statusCounts',
  'warnings',
  'errors',
] as const;

function parsePreviewRowIdList(
  value: unknown,
  path: string,
): RowId[] {
  const raw = expectArray(value, path, 'history-preview/invalid-plan');
  const seen = new Set<string>();
  return raw.map((entry, index) => {
    const rowId = expectRowIdValue(entry, `${path}[${index}]`, 'history-preview/invalid-plan');
    if (seen.has(rowId)) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}[${index}]`,
        `Duplicate row id ${rowId}`,
      );
    }
    seen.add(rowId);
    return rowId;
  });
}

function parsePreviewDiagnostic(
  value: unknown,
  path: string,
): QueryDiagnostic {
  const obj = expectRecord(value, path, 'history-preview/invalid-plan');
  rejectUnknownKeys(
    obj,
    ['code', 'severity', 'message', 'path', 'details'],
    path,
    'history-preview/invalid-plan',
  );
  const result: QueryDiagnostic = {
    code: expectNonEmptyString(obj.code, `${path}.code`, 'history-preview/invalid-plan'),
  };
  if (obj.severity !== undefined) {
    if (obj.severity !== 'error' && obj.severity !== 'warning' && obj.severity !== 'info') {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.severity`,
        'Expected one of: error, warning, info',
      );
    }
    result.severity = obj.severity;
  }
  if (obj.message !== undefined) {
    result.message = expectNonEmptyString(
      obj.message,
      `${path}.message`,
      'history-preview/invalid-plan',
    );
  }
  if (obj.path !== undefined) {
    result.path = expectNonEmptyString(
      obj.path,
      `${path}.path`,
      'history-preview/invalid-plan',
    );
  }
  if (obj.details !== undefined) {
    result.details = expectRecord(obj.details, `${path}.details`, 'history-preview/invalid-plan');
  }
  return result;
}

function parsePreviewDiagnostics(
  value: unknown,
  path: string,
): QueryDiagnostic[] {
  return expectArray(value, path, 'history-preview/invalid-plan').map(
    (entry, index) => parsePreviewDiagnostic(entry, `${path}[${index}]`),
  );
}

function parseStatusCounts(
  value: unknown,
  path: string,
  rows: readonly HistoryRow[],
): HistoryPreviewStatusCountsV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-plan');
  rejectUnknownKeys(obj, HISTORY_ROW_STATUSES, path, 'history-preview/invalid-plan');
  const counts: {
    active: number;
    pending: number;
    faulted: number;
    suppressed: number;
    'rollback-clipped': number;
  } = {
    active: 0,
    pending: 0,
    faulted: 0,
    suppressed: 0,
    'rollback-clipped': 0,
  };
  for (const status of HISTORY_ROW_STATUSES) {
    counts[status] = expectNonNegativeSafeInteger(
      obj[status],
      `${path}.${status}`,
      'history-preview/invalid-plan',
    );
  }
  const expected = statusCountsOf(rows);
  for (const status of HISTORY_ROW_STATUSES) {
    if (counts[status] !== expected[status]) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.${status}`,
        `Status count ${counts[status]} does not match the planned rows (${expected[status]})`,
        { status, expected: expected[status], actual: counts[status] },
      );
    }
  }
  return counts;
}

function parseSummary(
  value: unknown,
  path: string,
  rows: readonly HistoryRow[],
): HistoryPreviewSummaryV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-plan');
  rejectUnknownKeys(obj, SUMMARY_KEYS, path, 'history-preview/invalid-plan');

  const rowCount = expectNonNegativeSafeInteger(
    obj.rowCount,
    `${path}.rowCount`,
    'history-preview/invalid-plan',
  );
  if (rowCount !== rows.length) {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      `${path}.rowCount`,
      `rowCount ${rowCount} does not match the planned rows (${rows.length})`,
    );
  }
  const outputCount = expectNonNegativeSafeInteger(
    obj.outputCount,
    `${path}.outputCount`,
    'history-preview/invalid-plan',
  );
  const expectedOutputs = rows.reduce((total, row) => total + row.outputs.length, 0);
  if (outputCount !== expectedOutputs) {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      `${path}.outputCount`,
      `outputCount ${outputCount} does not match the planned rows (${expectedOutputs})`,
    );
  }

  const order = parsePreviewRowIdList(obj.order, `${path}.order`);
  const expectedOrder = rows.map((row) => row.rowId);
  if (
    order.length !== expectedOrder.length ||
    order.some((rowId, index) => rowId !== expectedOrder[index])
  ) {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      `${path}.order`,
      'Summary order must equal the planned history order',
    );
  }

  const addedRowIds = parsePreviewRowIdList(obj.addedRowIds, `${path}.addedRowIds`);
  const removedRowIds = parsePreviewRowIdList(obj.removedRowIds, `${path}.removedRowIds`);
  const changedRowIds = parsePreviewRowIdList(obj.changedRowIds, `${path}.changedRowIds`);
  const orderSet = new Set<string>(order);
  const addedSet = new Set<string>(addedRowIds);
  const removedSet = new Set<string>(removedRowIds);
  for (const [index, rowId] of addedRowIds.entries()) {
    if (!orderSet.has(rowId)) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.addedRowIds[${index}]`,
        'Added row is not in the planned order',
      );
    }
    if (removedSet.has(rowId)) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.addedRowIds[${index}]`,
        'A row cannot be both added and removed',
      );
    }
  }
  for (const [index, rowId] of removedRowIds.entries()) {
    if (orderSet.has(rowId)) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.removedRowIds[${index}]`,
        'Removed row is still in the planned order',
      );
    }
  }
  for (const [index, rowId] of changedRowIds.entries()) {
    if (!orderSet.has(rowId)) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.changedRowIds[${index}]`,
        'Changed row is not in the planned order',
      );
    }
    if (addedSet.has(rowId)) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.changedRowIds[${index}]`,
        'An added row is not also a changed row',
      );
    }
  }

  const statusCounts = parseStatusCounts(obj.statusCounts, `${path}.statusCounts`, rows);
  const warnings = parsePreviewDiagnostics(obj.warnings, `${path}.warnings`);
  const errors = parsePreviewDiagnostics(obj.errors, `${path}.errors`);

  return {
    rowCount,
    outputCount,
    order,
    addedRowIds,
    removedRowIds,
    changedRowIds,
    statusCounts,
    warnings,
    errors,
  };
}

// =============================================================================
// Plan digest
// =============================================================================

function planDigestOf(parts: {
  readonly base: HistoryPreviewBaseV1;
  readonly intent: HistoryPreviewEditIntentV1;
  readonly rows: readonly HistoryRow[];
  readonly order: readonly RowId[];
  readonly summary: HistoryPreviewSummaryV1;
}): string {
  let canonical: string;
  try {
    canonical = stableStringifyJson({
      schemaVersion: HISTORY_PREVIEW_PLAN_SCHEMA_VERSION,
      base: parts.base,
      intent: parts.intent,
      rows: parts.rows,
      order: parts.order,
      summary: parts.summary,
    });
  } catch {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      'plan',
      'Plan fields are not canonical JSON',
    );
  }
  return `sha256:${sha256Hex(canonical)}`;
}

// =============================================================================
// Intent execution (S2-03/S2-04 reuse; one rule set)
// =============================================================================

interface IntentExecutionV1 {
  readonly intent: HistoryPreviewEditIntentV1;
  readonly rows: HistoryRow[];
  readonly order: RowId[];
}

function finishExecution(
  rows: readonly HistoryRow[],
  intent: HistoryPreviewEditIntentV1,
): IntentExecutionV1 {
  const planned = [...rows].sort(
    (left, right) => left.historyPosition - right.historyPosition,
  );
  return {
    intent,
    rows: planned,
    order: planned.map((row) => row.rowId),
  };
}

function captureInsertedRow(
  rows: readonly HistoryRow[],
  insertedRowIds: readonly RowId[] | undefined,
  path: string,
): HistoryRow {
  const insertedRowId = insertedRowIds?.[0];
  if (insertedRowId === undefined) {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      path,
      'Insert plan did not report its inserted row',
    );
  }
  const insertedRow = rows.find((row) => row.rowId === insertedRowId);
  if (insertedRow === undefined) {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      path,
      'Inserted row is missing from the planned tree',
    );
  }
  return insertedRow;
}

function plannedRow(
  rows: readonly HistoryRow[],
  rowId: RowId,
  path: string,
): HistoryRow {
  const row = rows.find((entry) => entry.rowId === rowId);
  if (row === undefined) {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      path,
      `Row ${rowId} is missing from the planned tree`,
    );
  }
  return row;
}

/**
 * Execute one parsed intent through the S2-03/S2-04 pure plans and return the
 * normalized intent plus the planned tree. No execution, persistence or
 * cache access happens here.
 */
function executeIntent(
  baseRows: readonly HistoryRow[],
  input: HistoryPreviewIntentInputV1,
): IntentExecutionV1 {
  switch (input.kind) {
    case 'insert': {
      const result = requirePlanOk(planInsertHistoryRow(baseRows, input.row, input.position));
      const inserted = captureInsertedRow(result.rows, result.insertedRowIds, 'intent.row');
      return finishExecution(result.rows, {
        kind: 'insert',
        row: inserted,
        position: input.position,
      });
    }
    case 'delete': {
      const result = requirePlanOk(planDeleteHistoryRow(baseRows, input.rowId));
      return finishExecution(result.rows, {
        kind: 'delete',
        rowId: input.rowId,
      });
    }
    case 'reorder': {
      const result = requirePlanOk(
        planReorderHistoryGroup(baseRows, input.rowIds, input.toPosition),
      );
      return finishExecution(result.rows, {
        kind: 'reorder',
        rowIds: result.movedRowIds === undefined ? [] : [...result.movedRowIds],
        toPosition: input.toPosition,
      });
    }
    case 'rollback-clip': {
      requirePlanOk(planHistoryRollbackClip(baseRows, input.cursor));
      // A clip is a position boundary; S2-03 does not rewrite row state, so
      // the planned tree equals the base tree in this slice.
      return finishExecution(baseRows, {
        kind: 'rollback-clip',
        cursor: input.cursor,
      });
    }
    case 'suppress': {
      const result = requirePlanOk(
        planSuppressHistoryRow(baseRows, input.rowId, input.options),
      );
      const target = plannedRow(result.rows, input.rowId, 'intent.rowId');
      if (target.suppression === null || target.suppression.cause !== 'user') {
        throw new HistoryPreviewError(
          'history-preview/invalid-plan',
          'intent.rowId',
          'Suppress plan did not record a user suppression on the target',
        );
      }
      const reason = target.suppression.reason;
      return finishExecution(result.rows, {
        kind: 'suppress',
        rowId: input.rowId,
        ...(reason === undefined ? {} : { options: { reason } }),
      });
    }
    case 'unsuppress': {
      const result = requirePlanOk(planUnsuppressHistoryRow(baseRows, input.rowId));
      return finishExecution(result.rows, {
        kind: 'unsuppress',
        rowId: input.rowId,
      });
    }
    case 'set-fault': {
      const result = requirePlanOk(
        planSetHistoryRowFault(baseRows, input.rowId, input.fault),
      );
      const target = plannedRow(result.rows, input.rowId, 'intent.rowId');
      if (target.fault === undefined) {
        throw new HistoryPreviewError(
          'history-preview/invalid-plan',
          'intent.rowId',
          'Fault plan did not record a fault on the target',
        );
      }
      return finishExecution(result.rows, {
        kind: 'set-fault',
        rowId: input.rowId,
        fault: target.fault,
      });
    }
    case 'clear-fault': {
      const result = requirePlanOk(planClearHistoryRowFault(baseRows, input.rowId));
      return finishExecution(result.rows, {
        kind: 'clear-fault',
        rowId: input.rowId,
      });
    }
    case 'set-pending': {
      const result = requirePlanOk(
        planSetHistoryRowPending(baseRows, input.rowId, input.pending),
      );
      const target = plannedRow(result.rows, input.rowId, 'intent.rowId');
      if (target.pending === undefined) {
        throw new HistoryPreviewError(
          'history-preview/invalid-plan',
          'intent.rowId',
          'Pending plan did not record a pending state on the target',
        );
      }
      return finishExecution(result.rows, {
        kind: 'set-pending',
        rowId: input.rowId,
        pending: target.pending,
      });
    }
    case 'clear-pending': {
      const result = requirePlanOk(planClearHistoryRowPending(baseRows, input.rowId));
      return finishExecution(result.rows, {
        kind: 'clear-pending',
        rowId: input.rowId,
      });
    }
    default: {
      const kind: never = input;
      void kind;
      throw new HistoryPreviewError(
        'history-preview/unknown-edit-intent',
        'intent.kind',
        'Unknown edit intent',
      );
    }
  }
}

// =============================================================================
// Single validate -> plan entry (preview and commit share this builder)
// =============================================================================

function buildPlan(
  baseRows: readonly HistoryRow[],
  base: HistoryPreviewBaseV1,
  input: HistoryPreviewIntentInputV1,
): HistoryPreviewPlanV1 {
  const executed = executeIntent(baseRows, input);
  const summary = summarizeRows(baseRows, executed.rows);
  const plannedRows = [...executed.rows];
  const order = plannedRows.map((row) => row.rowId);
  const planDigest = planDigestOf({
    base,
    intent: executed.intent,
    rows: plannedRows,
    order,
    summary,
  });
  return {
    schemaVersion: HISTORY_PREVIEW_PLAN_SCHEMA_VERSION,
    base,
    intent: executed.intent,
    rows: plannedRows,
    order,
    summary,
    planDigest,
  };
}

const PLAN_REQUEST_KEYS = ['schemaVersion', 'base', 'rows', 'intent'] as const;

function parsePlanRequest(value: unknown): {
  readonly base: HistoryPreviewBaseInputV1;
  readonly rows: HistoryRow[];
  readonly intent: HistoryPreviewIntentInputV1;
} {
  const obj = expectRecord(value, 'request', 'history-preview/invalid-request');
  rejectUnknownKeys(obj, PLAN_REQUEST_KEYS, 'request', 'history-preview/invalid-request');
  expectVersion(obj.schemaVersion, HISTORY_PREVIEW_SCHEMA_VERSION, 'request.schemaVersion');
  if (!Array.isArray(obj.rows)) {
    throw new HistoryPreviewError(
      'history-preview/invalid-request',
      'request.rows',
      'Expected an array of history rows',
    );
  }
  return {
    base: parseBaseInput(obj.base, 'request.base'),
    rows: prepareBaseRows(obj.rows, 'request.rows'),
    intent: parseHistoryPreviewIntentV1(obj.intent, 'request.intent'),
  };
}

/** Strictly parse a canonical plan and re-verify its digest. */
export function parseHistoryPreviewPlanV1(
  value: unknown,
  path = 'plan',
): HistoryPreviewPlanV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-plan');
  rejectUnknownKeys(
    obj,
    ['schemaVersion', 'base', 'intent', 'rows', 'order', 'summary', 'planDigest'],
    path,
    'history-preview/invalid-plan',
  );
  expectVersion(
    obj.schemaVersion,
    HISTORY_PREVIEW_PLAN_SCHEMA_VERSION,
    `${path}.schemaVersion`,
  );

  const base = parseHistoryPreviewBaseV1(obj.base, `${path}.base`);
  const intent = parseNormalizedIntent(obj.intent, `${path}.intent`);
  const rows = prepareBaseRows(obj.rows, `${path}.rows`);
  const rawOrder = expectArray(obj.order, `${path}.order`, 'history-preview/invalid-plan');
  if (rawOrder.length !== rows.length) {
    throw new HistoryPreviewError(
      'history-preview/invalid-plan',
      `${path}.order`,
      'Plan order must list every planned row exactly once',
    );
  }
  const order = rows.map((row) => row.rowId);
  for (const [index, entry] of rawOrder.entries()) {
    const rowId = expectRowIdValue(entry, `${path}.order[${index}]`, 'history-preview/invalid-plan');
    if (rowId !== order[index]) {
      throw new HistoryPreviewError(
        'history-preview/invalid-plan',
        `${path}.order[${index}]`,
        'Plan order must equal the planned history order',
      );
    }
  }

  const summary = parseSummary(obj.summary, `${path}.summary`, rows);
  const planDigest = expectDigest(obj.planDigest, `${path}.planDigest`, 'history-preview/invalid-plan');
  const expectedDigest = planDigestOf({ base, intent, rows, order, summary });
  if (planDigest !== expectedDigest) {
    throw new HistoryPreviewError(
      'history-preview/digest-mismatch',
      `${path}.planDigest`,
      'Plan digest does not match the canonical plan payload',
      { expected: expectedDigest, actual: planDigest },
    );
  }

  return {
    schemaVersion: HISTORY_PREVIEW_PLAN_SCHEMA_VERSION,
    base,
    intent,
    rows,
    order,
    summary,
    planDigest,
  };
}

/**
 * The single validate -> plan entry. A preview calls this directly; commit
 * provides the same inputs to the same builder. Pure: no execution, cache,
 * persistence, clock or randomness.
 */
export function planHistoryPreview(request: unknown): HistoryPreviewPlanResultV1 {
  const base: HistoryPreviewPlanResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
    rows: [],
    order: [],
  };
  try {
    const parsed = parsePlanRequest(request);
    const baseIdentity: HistoryPreviewBaseV1 = {
      schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
      revision: parsed.base.revision,
      journalSeq: parsed.base.journalSeq,
      rowsHash: rowsHashOf(parsed.rows),
    };
    const built = buildPlan(parsed.rows, baseIdentity, parsed.intent);
    // Round-trip through the strict plan parser: the builder's own output must
    // satisfy every invariant, including the recomputed digest.
    const plan = parseHistoryPreviewPlanV1(built);
    return {
      ok: true,
      code: null,
      diagnostics: [],
      plan,
      rows: [...plan.rows],
      order: [...plan.order],
    };
  } catch (error) {
    return previewFailure(base, error);
  }
}

// =============================================================================
// Commit-time base verification
// =============================================================================

const CURRENT_BASE_KEYS = ['schemaVersion', 'available', 'revision', 'journalSeq', 'rows'] as const;

interface VerifiedCurrentBaseV1 {
  readonly available: true;
  readonly base: HistoryPreviewBaseV1;
  readonly rows: HistoryRow[];
}

type ParsedCurrentBaseV1 = { readonly available: false } | VerifiedCurrentBaseV1;

function parseCurrentBase(value: unknown, path = 'current'): ParsedCurrentBaseV1 {
  const obj = expectRecord(value, path, 'history-preview/invalid-base');
  rejectUnknownKeys(obj, CURRENT_BASE_KEYS, path, 'history-preview/invalid-base');
  expectVersion(obj.schemaVersion, HISTORY_PREVIEW_BASE_SCHEMA_VERSION, `${path}.schemaVersion`);
  if (typeof obj.available !== 'boolean') {
    throw new HistoryPreviewError(
      'history-preview/invalid-base',
      `${path}.available`,
      'available must be a boolean',
    );
  }
  if (!obj.available) return { available: false };

  if (obj.rows === undefined) {
    throw new HistoryPreviewError(
      'history-preview/invalid-base',
      `${path}.rows`,
      'A verifiable current base requires its rows',
    );
  }
  const baseInput = parseBaseInput(
    {
      schemaVersion: obj.schemaVersion,
      revision: obj.revision,
      journalSeq: obj.journalSeq,
    },
    path,
  );
  const rows = prepareBaseRows(obj.rows, `${path}.rows`);
  return {
    available: true,
    base: {
      schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
      revision: baseInput.revision,
      journalSeq: baseInput.journalSeq,
      rowsHash: rowsHashOf(rows),
    },
    rows,
  };
}

const COMMIT_REQUEST_KEYS = ['schemaVersion', 'plan', 'current'] as const;

function parseCommitRequest(value: unknown): {
  readonly plan: unknown;
  readonly current: ParsedCurrentBaseV1;
} {
  const obj = expectRecord(value, 'request', 'history-preview/invalid-request');
  rejectUnknownKeys(obj, COMMIT_REQUEST_KEYS, 'request', 'history-preview/invalid-request');
  expectVersion(obj.schemaVersion, HISTORY_PREVIEW_SCHEMA_VERSION, 'request.schemaVersion');
  return {
    plan: obj.plan,
    current: parseCurrentBase(obj.current, 'request.current'),
  };
}

function staleBaseError(
  component: 'revision' | 'journalSeq' | 'rowsHash',
  expected: string | number,
  actual: string | number,
): HistoryPreviewError {
  return new HistoryPreviewError(
    'history-preview/stale-base',
    `current.${component}`,
    `Plan base ${component} does not match the current base`,
    { component, expected, actual },
  );
}

/**
 * Pure commit validation. Re-validates the plan (including digest), requires a
 * verifiable current base (cold/unavailable fails closed), rejects a stale
 * revision/journal sequence/rows hash, then re-runs the same validate -> plan
 * builder and requires the recomputed digest to equal the submitted one.
 * It never executes, writes, persists, or reads a real cache.
 */
export function commitHistoryPreview(
  request: unknown,
): HistoryPreviewCommitResultV1 {
  const base: HistoryPreviewCommitResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
    rows: [],
    order: [],
  };
  try {
    const parsed = parseCommitRequest(request);
    const plan = parseHistoryPreviewPlanV1(parsed.plan);
    if (!parsed.current.available) {
      throw new HistoryPreviewError(
        'history-preview/cold-cache-unavailable',
        'current',
        'The current base is not verifiable (cold/unavailable); preview and commit fail closed',
      );
    }
    const current = parsed.current;
    if (plan.base.revision !== current.base.revision) {
      throw staleBaseError('revision', plan.base.revision, current.base.revision);
    }
    if (plan.base.journalSeq !== current.base.journalSeq) {
      throw staleBaseError('journalSeq', plan.base.journalSeq, current.base.journalSeq);
    }
    if (plan.base.rowsHash !== current.base.rowsHash) {
      throw staleBaseError('rowsHash', plan.base.rowsHash, current.base.rowsHash);
    }

    const rebuilt = buildPlan(current.rows, current.base, plan.intent);
    if (rebuilt.planDigest !== plan.planDigest) {
      throw new HistoryPreviewError(
        'history-preview/digest-mismatch',
        'plan.planDigest',
        'Commit rebuild produced a different plan digest',
        { expected: plan.planDigest, actual: rebuilt.planDigest },
      );
    }
    return {
      ok: true,
      code: null,
      diagnostics: [],
      planDigest: plan.planDigest,
      base: { ...current.base },
      plan: rebuilt,
      rows: [...rebuilt.rows],
      order: [...rebuilt.order],
    };
  } catch (error) {
    return previewFailure(base, error);
  }
}

// =============================================================================
// Receipt shape (no persistence)
// =============================================================================

function copySummary(summary: HistoryPreviewSummaryV1): HistoryPreviewSummaryV1 {
  return {
    rowCount: summary.rowCount,
    outputCount: summary.outputCount,
    order: [...summary.order],
    addedRowIds: [...summary.addedRowIds],
    removedRowIds: [...summary.removedRowIds],
    changedRowIds: [...summary.changedRowIds],
    statusCounts: { ...summary.statusCounts },
    warnings: summary.warnings.map((entry) => ({
      ...entry,
      ...(entry.details === undefined ? {} : { details: { ...entry.details } }),
    })),
    errors: summary.errors.map((entry) => ({
      ...entry,
      ...(entry.details === undefined ? {} : { details: { ...entry.details } }),
    })),
  };
}

/**
 * Build the pure preview/commit receipt shape for an already-built plan.
 * The plan is fully re-validated (including its digest) and the idempotency
 * key is caller-supplied. Nothing is persisted; there is no clock/random.
 */
export function buildHistoryPreviewReceipt(
  plan: unknown,
  idempotencyKey: unknown,
): HistoryPreviewReceiptResultV1 {
  const base: HistoryPreviewReceiptResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const parsed = parseHistoryPreviewPlanV1(plan);
    if (typeof idempotencyKey !== 'string' || idempotencyKey.length === 0) {
      throw new HistoryPreviewError(
        'history-preview/invalid-idempotency-key',
        'idempotencyKey',
        'An idempotency key must be a non-empty string',
      );
    }
    const receipt: HistoryPreviewReceiptV1 = {
      schemaVersion: HISTORY_PREVIEW_RECEIPT_SCHEMA_VERSION,
      planDigest: parsed.planDigest,
      base: { ...parsed.base },
      summary: copySummary(parsed.summary),
      idempotencyKey,
    };
    return { ok: true, code: null, diagnostics: [], receipt };
  } catch (error) {
    return previewFailure(base, error);
  }
}

// Re-exported type aliases keep the compose-with-S2 surface explicit without
// a second error family. (Type-only; no runtime behavior.)
export type {
  HistoryContractErrorCode,
  HistoryEditErrorCode,
  HistorySchemaErrorCode,
  HistorySchemaIssueCode,
  HistoryStateErrorCode,
};

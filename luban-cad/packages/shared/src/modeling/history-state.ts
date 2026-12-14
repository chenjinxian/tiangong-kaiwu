/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-04 internal history-state schema slice: pure suppression / fault /
 * pending transition plans over canonical ordered-history rows
 * (AIRR-P1A-SUPPRESSION-FAULT-2026-12-08, schema portion only).
 *
 * # Scope and non-claims
 *
 * Pure, additive, shared-only planning/validation on top of
 * `history-contract.ts` (canonical `HistoryRow`, five effective states,
 * rollback/fault/pending inner state, cross-row validator) and the S2-01
 * row-kind gate (`history-schema.ts`). It does **not** register RPC, bump
 * `interfaceVersion`, write BIS/iModel, migrate a document, execute a row,
 * evaluate geometry, persist suppression/fault/pending state, run an ordered
 * evaluator, implement paused regeneration / dirty closure propagation /
 * last-healthy display or wire the backend/web/viewer.
 *
 * The AIRR is still **Draft / Pending**; D-R5 (ports/multi-output scope) and
 * D-R6 (legacy snapshot/migration, incl. rollback cursor persistence) remain
 * undecided. This module is a workspace schema slice, not an S2-04
 * completion, not an approval and not product activation. It is intentionally
 * **not** re-exported from `src/modeling/index.ts`, so it stays outside the
 * frozen modeling-contract export surface
 * (`docs/architecture/modeling-contract-freeze.json`) and changes no
 * cross-repo contract.
 *
 * # Transition semantics (this slice)
 *
 * - **Effective status is always derived, never asserted.** Every changed row
 *   is recomputed with the canonical precedence
 *   `rollback-clipped > suppressed > faulted > pending > active`
 *   (`effectiveHistoryRowStatus`); inner state is retained when an outer state
 *   wins (a suppressed row keeps its fault diagnostics / pending state).
 *   `rowId`, `historyPosition`, `featureInstanceId`, definition, inputs and
 *   output identity/revision never change; only `status`, the state fields and
 *   per-output `validity` may change. Plans never renumber or reorder rows.
 * - **Output validity is a state projection, never an execution receipt.** A
 *   non-active row never exposes a `valid` output. Suppression demotes `valid`
 *   to the effective status and preserves an already non-valid inner validity;
 *   unsuppress restores `valid` only from that suppression demotion (a stale
 *   output stays stale), because suppression is a skip/resume toggle over an
 *   unchanged output revision. Clearing a fault or pending state makes an
 *   `active` row `stale`, never `valid`: no evaluation happened, so a failed or
 *   pending edit never promotes its last output to current. This slice never
 *   evaluates geometry and never advances an output revision.
 *   `lastHealthyOutputRevision` is preserved but is never turned into a
 *   current/consumable revision.
 * - **Suppression cascades only along declared input edges.** A `user`
 *   suppression is set on the target (upgrading an existing cascade
 *   suppression). Every non-clipped, not-yet-suppressed row whose declared
 *   input source is effectively `suppressed` gets a `cascade` suppression
 *   naming the earliest suppressed direct source (deterministic by
 *   `historyPosition`). Rows without a declared edge are never touched.
 *   Rollback-clipped rows are non-executable and never receive new inner
 *   state from this slice.
 * - **Unsuppress is resume.** It clears only a `user` suppression (a pure
 *   cascade suppression is not user intent and fails closed), then recomputes
 *   the whole cascade closure: stale cascade suppressions are cleared, still
 *   blocked consumers keep/refresh a deterministic cascade cause, and user
 *   suppressions are never overwritten. A row whose own inputs remain
 *   suppressed therefore stays cascade-suppressed after the user flag is
 *   removed.
 * - **Fault set/clear.** `set` is allowed only on an `active` or already
 *   `faulted` row (a retry may replace the fault). `suppressed`,
 *   `rollback-clipped` and `pending` targets fail closed; a fault never makes
 *   a pending row masquerade as active. Fault shape (`code`, `cause`,
 *   `failedRevision`, `diagnostics`, optional `lastHealthyOutputRevision <
 *   failedRevision`, `releaseBlocked = true`) is validated strictly. Fault
 *   propagation to downstream consumers (`upstream-blocked`) is executor work
 *   and is deferred: a plan that leaves an active consumer of a faulted row
 *   fails with the canonical `history/source-not-active` code and zero partial
 *   result. `clear` removes the fault (including an inner fault under an outer
 *   suppression/clip) and never promotes output to valid.
 * - **Pending set/clear.** `set` is allowed on an `active` or already
 *   `pending` row. `faulted` fails with `history-state/fault-pending-conflict`
 *   (the canonical parser forbids a faulted row that stays pending);
 *   `suppressed` and `rollback-clipped` targets fail closed. `dirtyRowIds`
 *   must be unique, must name existing rows, and every named row must be
 *   effectively `pending` after the plan; the list is normalized to ascending
 *   `historyPosition` so input order cannot change the result. `clear` fails if
 *   another pending row still lists the target as dirty
 *   (`history-state/dirty-row-in-use`). Pending/dirty closure propagation to
 *   consumers is AIRR open question 5 and is deferred: a plan that would leave
 *   an active consumer of a pending row fails with the canonical
 *   `history/source-not-active` code.
 * - **Rollback / Final / paused / edit-to-creation are deferred.** This slice
 *   only reads `rollback.clipped` for precedence and allowed-state checks;
 *   cursor persistence, Final preview, paused regeneration and
 *   edit-to-creation remain S2-03 / executor / D-R6 work.
 *
 * # Failure shape
 *
 * Every public function returns
 * `{ok:false, code, diagnostics:[{code,message,path,details?}], rows:<original input copy>, ...}`.
 * No failure returns a half-applied state; the input array and its rows are
 * never mutated. Transition preconditions use the stable `history-state/*`
 * family; a proposed tree that violates the canonical contract fails with the
 * canonical `history/*` / S2-01 `history-schema/*` code (for example
 * `history/source-not-active` or `history-schema/unsupported-row-kind`).
 *
 * No Onshape 1:1 completion, execution, persistence, P1-A, Phase 1, Gate, Stage
 * or release is claimed here. No clock or randomness is used.
 */

import {
  effectiveHistoryRowStatus,
  HistoryContractError as HistoryContractErrorClass,
  type HistoryFaultCause,
  type HistoryRow,
  type HistoryRowFaultState,
  type HistoryRowPendingState,
  type HistoryRowStatus,
  type HistoryRowSuppressionState,
  isRowId,
  type OutputValidity,
  type RowId,
  validateHistoryRows,
} from './history-contract.js';
import {
  assertS2HistoryRowKind,
  HistorySchemaError,
  type HistorySchemaErrorCode,
} from './history-schema.js';
import {
  type OutputRevision,
  parseOutputRevision,
} from './output-revision.js';
import { stableStringifyJson } from './canonical-json.js';
import {
  diagnostic,
  type QueryDiagnostic,
} from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Additive internal schema-slice version. Bump on an incompatible shape change
 * to this module; it is not an RPC `interfaceVersion` and does not authorize a
 * cross-repo release.
 */
export const HISTORY_STATE_SCHEMA_VERSION = 'map-history-state/1';

/** Canonical fault causes (mirrors `HistoryFaultCause`). */
export const HISTORY_STATE_FAULT_CAUSES = Object.freeze([
  'reference',
  'evaluation',
  'writeback',
  'upstream-blocked',
] as const);

/**
 * New S2-04 state-transition failure codes, composed with the canonical
 * `history/*` and S2-01 `history-schema/*` codes. Every code is stable and
 * path-addressed through `QueryDiagnostic`.
 */
export const HISTORY_STATE_ISSUE_CODES = Object.freeze([
  'history-state/unknown-row',
  'history-state/invalid-request',
  'history-state/invalid-reason',
  'history-state/invalid-fault',
  'history-state/invalid-pending',
  'history-state/invalid-dirty-row',
  'history-state/duplicate-dirty-row',
  'history-state/dirty-row-not-pending',
  'history-state/dirty-row-in-use',
  'history-state/no-user-suppression',
  'history-state/not-faulted',
  'history-state/not-pending',
  'history-state/fault-pending-conflict',
  'history-state/suppressed-target',
  'history-state/rollback-clipped-target',
] as const);

export type HistoryStateIssueCode = (typeof HISTORY_STATE_ISSUE_CODES)[number];

export type HistoryStateErrorCode =
  | HistorySchemaErrorCode
  | HistoryStateIssueCode;

/** Structured, locale-neutral failure for the S2-04 state-transition slice. */
export class HistoryStateError extends Error {
  public constructor(
    public readonly code: HistoryStateErrorCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistoryStateError';
  }
}

// =============================================================================
// Result shapes
// =============================================================================

/**
 * Result of one pure suppression/fault/pending transition plan.
 *
 * On success `rows` is the final validated tree in history order and only the
 * listed state/validity fields may differ from the input. On failure `rows` is
 * a copy of the original input array (in caller order) and no transition
 * payload field is set.
 */
export interface HistoryStatePlanResultV1 {
  ok: boolean;
  code: HistoryStateErrorCode | null;
  diagnostics: QueryDiagnostic[];
  rows: HistoryRow[];
  order: RowId[];
  historyPositions: Record<string, number>;
  /** Transition target. */
  rowId?: RowId;
  /** Effective status of the target after the plan. */
  effectiveStatus?: HistoryRowStatus;
  /** Rows whose canonical row differs from the input, in history order. */
  changedRowIds?: RowId[];
  /** Newly added cascade suppressions (suppress plan). */
  cascadeAddedRowIds?: RowId[];
  /** Removed cascade suppressions (unsuppress plan). */
  cascadeClearedRowIds?: RowId[];
  /** Normalized dirty list of the target (pending plan). */
  dirtyRowIds?: RowId[];
  /** Effective suppression projections, in history order. */
  suppressedRowIds?: RowId[];
  userSuppressedRowIds?: RowId[];
  cascadeSuppressedRowIds?: RowId[];
  /** Rows whose effective status is `faulted` / `pending`. */
  faultedRowIds?: RowId[];
  pendingRowIds?: RowId[];
}

/** Strict fault input accepted by `planSetHistoryRowFault`. */
export interface HistoryRowFaultSpecV1 {
  readonly code: string;
  readonly cause: HistoryFaultCause;
  readonly failedRevision: OutputRevision;
  readonly diagnostics: readonly QueryDiagnostic[];
  readonly lastHealthyOutputRevision?: OutputRevision;
}

/** Strict pending input accepted by `planSetHistoryRowPending`. */
export interface HistoryRowPendingSpecV1 {
  readonly sinceRevision: OutputRevision;
  readonly reason?: string;
  readonly dirtyRowIds?: readonly RowId[];
}

// =============================================================================
// Strict parsing primitives (local; canonical/S2-01 internals untouched)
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
  code: HistoryStateErrorCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistoryStateError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistoryStateError(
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
  code: HistoryStateErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new HistoryStateError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: HistoryStateErrorCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistoryStateError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistoryStateError(
        code,
        `${path}[${index}]`,
        'Sparse or undefined array items are not canonical JSON',
      );
    }
  }
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: HistoryStateErrorCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HistoryStateError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: HistoryStateErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new HistoryStateError(code, path, `Expected one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

function parseStateRevision(
  value: unknown,
  path: string,
  code: HistoryStateErrorCode,
): OutputRevision {
  try {
    return parseOutputRevision(value, path);
  } catch (error) {
    if (error instanceof HistoryContractErrorClass) {
      throw new HistoryStateError(code, error.path, error.message);
    }
    throw error;
  }
}

function expectStateRowId(value: unknown, path: string): RowId {
  if (!isRowId(value)) {
    throw new HistoryStateError(
      'history-state/invalid-request',
      path,
      'Expected an opaque, prototype-safe row id; indexes and positional ids are not identity',
    );
  }
  return value;
}

// =============================================================================
// Failure / base helpers
// =============================================================================

function diagnosticOf(error: HistoryStateError | HistorySchemaError): QueryDiagnostic {
  if (error instanceof HistoryStateError) {
    return diagnostic(error.code, error.message, error.path, error.details);
  }
  return diagnostic(error.code, error.message, error.path);
}

function statePlanBase(rows: readonly HistoryRow[]): HistoryStatePlanResultV1 {
  return {
    ok: false,
    code: null,
    diagnostics: [],
    rows: Array.isArray(rows) ? [...rows] : [],
    order: [],
    historyPositions: {},
  };
}

function stateFailure<T extends {
  ok: boolean;
  code: HistoryStateErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (error instanceof HistoryStateError) {
    return {
      ...base,
      ok: false,
      code: error.code,
      diagnostics: [diagnostic(error.code, error.message, error.path, error.details)],
    };
  }
  if (error instanceof HistorySchemaError || error instanceof HistoryContractErrorClass) {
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
    code: 'history/invalid-row',
    diagnostics: [diagnostic('history/invalid-row', message)],
  };
}

/**
 * Validate the base tree with the canonical cross-row validator, gate every
 * row kind on the S2-01 slice, and return fresh parsed rows sorted by
 * `historyPosition`. The caller's array/rows are never mutated.
 */
function prepareStateBaseRows(value: readonly HistoryRow[]): HistoryRow[] {
  const checked = validateHistoryRows(value);
  if (!checked.ok) {
    const first = checked.diagnostics[0];
    throw new HistoryContractErrorClass(
      checked.code ?? 'history/invalid-row',
      first?.path ?? 'rows',
      first?.message,
    );
  }
  for (const row of checked.rows) {
    assertS2HistoryRowKind(row.rowKind, `rows.${row.rowId}.rowKind`);
  }
  return [...checked.rows].sort(
    (left, right) => left.historyPosition - right.historyPosition,
  );
}

function findStateRow(rows: readonly HistoryRow[], rowId: RowId): HistoryRow {
  const row = rows.find((entry) => entry.rowId === rowId);
  if (row === undefined) {
    throw new HistoryStateError(
      'history-state/unknown-row',
      'rowId',
      `Unknown row ${String(rowId)}`,
      { rowId },
    );
  }
  return row;
}

// =============================================================================
// State / validity helpers
// =============================================================================

/**
 * Output validity policy of a transition.
 *
 * - `status`: fault/pending transitions. A non-active status becomes the
 *   validity (`pending` -> `stale`); a row returning to `active` becomes
 *   `stale` because no evaluation happened.
 * - `suppress`: suppression demotes `valid` to the effective status and keeps
 *   an already non-valid inner validity, so resume can tell what it demoted.
 * - `resume`: unsuppress restores `valid` only from the `suppressed` demotion
 *   (or an already `valid` output); a preserved `stale` output stays stale.
 */
type ValidityPolicyV1 = 'status' | 'suppress' | 'resume';

function transitionValidity(
  status: HistoryRowStatus,
  policy: ValidityPolicyV1,
  current: OutputValidity,
): OutputValidity {
  if (policy === 'suppress') {
    if (status === 'active') return current;
    return current === 'valid'
      ? status === 'pending'
        ? 'stale'
        : status
      : current;
  }
  if (policy === 'resume') {
    if (status === 'active') {
      return current === 'suppressed' || current === 'valid'
        ? 'valid'
        : 'stale';
    }
    return status === 'pending' ? 'stale' : status;
  }
  return status === 'pending' ? 'stale' : status === 'active' ? 'stale' : status;
}

interface RowStatePatchV1 {
  readonly suppression: HistoryRowSuppressionState | null;
  readonly fault?: HistoryRowFaultState;
  readonly pending?: HistoryRowPendingState;
}

/**
 * Apply a state patch to a working row and derive its effective status plus
 * output validity. Identity, position, definition, inputs and output
 * references are copied unchanged; `fault`/`pending` may be explicitly
 * `undefined`, which the canonical parser treats as absent.
 */
function withState(
  row: HistoryRow,
  state: RowStatePatchV1,
  policy: ValidityPolicyV1,
): HistoryRow {
  const status = effectiveHistoryRowStatus({
    rollback: row.rollback,
    suppression: state.suppression,
    fault: state.fault,
    pending: state.pending,
  });
  const outputs = row.outputs.map((entry) => ({
    ...entry,
    validity: transitionValidity(status, policy, entry.validity),
  }));
  return {
    ...row,
    status,
    suppression: state.suppression,
    fault: state.fault,
    pending: state.pending,
    outputs,
  };
}

function rowsById(rows: readonly HistoryRow[]): Map<string, HistoryRow> {
  const map = new Map<string, HistoryRow>();
  for (const row of rows) map.set(row.rowId, row);
  return map;
}

/**
 * Deterministically choose the cascade cause for a consumer: the suppressed
 * direct input source with the lowest `historyPosition`. Input array order is
 * irrelevant.
 */
function cascadeCauseOf(
  row: HistoryRow,
  byId: ReadonlyMap<string, HistoryRow>,
): HistoryRow | undefined {
  let cause: HistoryRow | undefined;
  for (const input of row.inputs) {
    const source = byId.get(input.sourceRowId);
    if (source === undefined) continue;
    if (effectiveHistoryRowStatus(source) !== 'suppressed') continue;
    if (cause === undefined || source.historyPosition < cause.historyPosition) {
      cause = source;
    }
  }
  return cause;
}

interface FinalizeExtrasV1 {
  readonly rowId: RowId;
  readonly cascadeAddedRowIds?: readonly RowId[];
  readonly cascadeClearedRowIds?: readonly RowId[];
  readonly dirtyRowIds?: readonly RowId[];
}

/**
 * Finalize a state plan: enforce the pending-dirty reference invariant and the
 * fault/pending conflict with stable `history-state/*` codes, run the canonical
 * cross-row validator as the single tree authority, and project the result.
 */
function finalizeStatePlan(
  baseRows: readonly HistoryRow[],
  byId: ReadonlyMap<string, HistoryRow>,
  changedIds: ReadonlySet<string>,
  extras: FinalizeExtrasV1,
): HistoryStatePlanResultV1 {
  const workingRows = baseRows.map((row) => {
    const next = byId.get(row.rowId);
    if (next === undefined) {
      throw new HistoryStateError(
        'history-state/unknown-row',
        'rows',
        `Row ${row.rowId} disappeared from the working tree`,
        { rowId: row.rowId },
      );
    }
    return next;
  });

  // A pending row's dirtyRowIds must keep naming rows that are still
  // effectively pending. A transition that makes a referenced dirty row
  // non-pending fails closed instead of leaving a dangling dirty set.
  for (const changedId of changedIds) {
    const changedRow = byId.get(changedId);
    if (
      changedRow === undefined ||
      effectiveHistoryRowStatus(changedRow) === 'pending'
    ) {
      continue;
    }
    for (const other of workingRows) {
      const dirtyRowIds = other.pending?.dirtyRowIds;
      if (dirtyRowIds === undefined) continue;
      const index = dirtyRowIds.indexOf(changedId as RowId);
      if (index >= 0) {
        throw new HistoryStateError(
          'history-state/dirty-row-in-use',
          `rows.${other.rowId}.pending.dirtyRowIds[${index}]`,
          `Dirty row ${changedId} must remain pending`,
          { rowId: changedId, referencedByRowId: other.rowId },
        );
      }
    }
  }

  // Canonical forbids a faulted row that remains pending. Surface the slice's
  // stable conflict code before the generic canonical code.
  for (const row of workingRows) {
    if (
      effectiveHistoryRowStatus(row) === 'faulted' &&
      row.pending !== undefined
    ) {
      throw new HistoryStateError(
        'history-state/fault-pending-conflict',
        `rows.${row.rowId}.pending`,
        'A faulted row cannot remain pending; clear the pending state first',
        { rowId: row.rowId },
      );
    }
  }

  const checked = validateHistoryRows(workingRows);
  if (!checked.ok) {
    const first = checked.diagnostics[0];
    throw new HistoryContractErrorClass(
      checked.code ?? 'history/invalid-row',
      first?.path ?? 'rows',
      first?.message,
    );
  }

  const baseById = rowsById(baseRows);
  const changedRowIds = checked.rows
    .filter((row) => {
      const before = baseById.get(row.rowId);
      return before === undefined || stableStringifyJson(before) !== stableStringifyJson(row);
    })
    .map((row) => row.rowId);

  const target = checked.rows.find((row) => row.rowId === extras.rowId);
  if (target === undefined) {
    throw new HistoryStateError(
      'history-state/unknown-row',
      'rowId',
      `Unknown row ${String(extras.rowId)}`,
      { rowId: extras.rowId },
    );
  }

  const result: HistoryStatePlanResultV1 = {
    ok: true,
    code: null,
    diagnostics: [],
    rows: checked.rows,
    order: checked.order,
    historyPositions: checked.historyPositions,
    rowId: target.rowId,
    effectiveStatus: target.status,
    changedRowIds,
    suppressedRowIds: checked.rows
      .filter((row) => row.status === 'suppressed')
      .map((row) => row.rowId),
    userSuppressedRowIds: checked.rows
      .filter((row) => row.suppression?.cause === 'user')
      .map((row) => row.rowId),
    cascadeSuppressedRowIds: checked.rows
      .filter((row) => row.suppression?.cause === 'cascade')
      .map((row) => row.rowId),
    faultedRowIds: checked.rows
      .filter((row) => row.status === 'faulted')
      .map((row) => row.rowId),
    pendingRowIds: checked.rows
      .filter((row) => row.status === 'pending')
      .map((row) => row.rowId),
  };
  if (extras.cascadeAddedRowIds !== undefined) {
    result.cascadeAddedRowIds = [...extras.cascadeAddedRowIds];
  }
  if (extras.cascadeClearedRowIds !== undefined) {
    result.cascadeClearedRowIds = [...extras.cascadeClearedRowIds];
  }
  if (extras.dirtyRowIds !== undefined) {
    result.dirtyRowIds = [...extras.dirtyRowIds];
  }
  return result;
}

// =============================================================================
// Suppression options / plans
// =============================================================================

const SUPPRESSION_OPTION_KEYS = ['reason'] as const;

function parseSuppressionOptions(
  value: unknown,
  path = 'options',
): { reason?: string } {
  if (value === undefined) return {};
  const obj = expectRecord(value, path, 'history-state/invalid-request');
  rejectUnknownKeys(obj, SUPPRESSION_OPTION_KEYS, path, 'history-state/invalid-request');
  if (obj.reason === undefined) return {};
  const reason = expectNonEmptyString(
    obj.reason,
    `${path}.reason`,
    'history-state/invalid-reason',
  );
  return { reason };
}

/**
 * Plan a user suppression of one row and cascade it to declared consumers.
 *
 * - The target gets `suppression = {cause:"user", reason?}` (an existing
 *   cascade suppression is upgraded; a user suppression is refreshed).
 * - Every non-clipped consumer reachable through declared input edges whose
 *   source is effectively suppressed gets `cause:"cascade"` with a
 *   deterministic `causedByRowId`; undeclared rows are untouched.
 * - Inner fault/pending state is retained; effective status/validity are
 *   recomputed with canonical precedence. Identity and positions never change.
 */
export function planSuppressHistoryRow(
  rows: readonly HistoryRow[],
  rowId: RowId,
  options?: unknown,
): HistoryStatePlanResultV1 {
  const base = statePlanBase(rows);
  try {
    const baseRows = prepareStateBaseRows(rows);
    const targetRowId = expectStateRowId(rowId, 'rowId');
    const target = findStateRow(baseRows, targetRowId);
    const parsedOptions = parseSuppressionOptions(options);

    const byId = rowsById(baseRows);
    const changed = new Set<string>();
    const cascadeAdded: RowId[] = [];

    const existing = target.suppression;
    const sameUserSuppression =
      existing?.cause === 'user' &&
      existing.causedByRowId === undefined &&
      existing.reason === parsedOptions.reason;
    if (!sameUserSuppression) {
      const suppression: HistoryRowSuppressionState = {
        cause: 'user',
        ...(parsedOptions.reason === undefined
          ? {}
          : { reason: parsedOptions.reason }),
      };
      byId.set(
        target.rowId,
        withState(
          { ...target, suppression },
          { suppression, fault: target.fault, pending: target.pending },
          'suppress',
        ),
      );
      changed.add(target.rowId);
    }

    for (const baseRow of baseRows) {
      const current = byId.get(baseRow.rowId);
      if (current === undefined) continue;
      // Rollback-clipped rows are non-executable; this slice does not write
      // new inner state onto them.
      if (current.rollback.clipped) continue;
      // A user or already-recorded cascade suppression is authoritative.
      if (current.suppression !== null) continue;
      const cause = cascadeCauseOf(current, byId);
      if (cause === undefined) continue;
      const suppression: HistoryRowSuppressionState = {
        cause: 'cascade',
        causedByRowId: cause.rowId,
      };
      byId.set(
        current.rowId,
        withState(
          { ...current, suppression },
          { suppression, fault: current.fault, pending: current.pending },
          'suppress',
        ),
      );
      changed.add(current.rowId);
      cascadeAdded.push(current.rowId);
    }

    return finalizeStatePlan(baseRows, byId, changed, {
      rowId: target.rowId,
      cascadeAddedRowIds: cascadeAdded,
    });
  } catch (error) {
    return stateFailure(base, error);
  }
}

/**
 * Plan an unsuppress (resume) of one user-suppressed row.
 *
 * Only a user suppression can be removed; a pure cascade suppression is not
 * user intent and fails with `history-state/no-user-suppression`. The cascade
 * closure is recomputed across the whole tree: stale cascade suppressions are
 * cleared, still-blocked consumers keep or refresh a deterministic cascade
 * cause, and other user suppressions are never overwritten. Inner
 * fault/pending state is retained and can still keep the row non-active.
 */
export function planUnsuppressHistoryRow(
  rows: readonly HistoryRow[],
  rowId: RowId,
): HistoryStatePlanResultV1 {
  const base = statePlanBase(rows);
  try {
    const baseRows = prepareStateBaseRows(rows);
    const targetRowId = expectStateRowId(rowId, 'rowId');
    const target = findStateRow(baseRows, targetRowId);
    if (target.suppression === null || target.suppression.cause !== 'user') {
      throw new HistoryStateError(
        'history-state/no-user-suppression',
        'rowId',
        'Only a user suppression can be removed; cascade suppression is not user intent',
        {
          rowId: target.rowId,
          cause: target.suppression?.cause ?? null,
        },
      );
    }

    const byId = rowsById(baseRows);
    const changed = new Set<string>();
    const cascadeCleared: RowId[] = [];

    byId.set(
      target.rowId,
      withState(
        { ...target, suppression: null },
        { suppression: null, fault: target.fault, pending: target.pending },
        'resume',
      ),
    );
    changed.add(target.rowId);

    for (const baseRow of baseRows) {
      const current = byId.get(baseRow.rowId);
      if (current === undefined) continue;
      if (current.rollback.clipped) continue;
      if (current.suppression?.cause === 'user') continue;
      const cause = cascadeCauseOf(current, byId);
      if (cause !== undefined) {
        const suppression: HistoryRowSuppressionState = {
          cause: 'cascade',
          causedByRowId: cause.rowId,
        };
        if (
          current.suppression?.cause === 'cascade' &&
          current.suppression.causedByRowId === cause.rowId
        ) {
          continue;
        }
        byId.set(
          current.rowId,
          withState(
            { ...current, suppression },
            { suppression, fault: current.fault, pending: current.pending },
            'resume',
          ),
        );
        changed.add(current.rowId);
        continue;
      }
      if (current.suppression?.cause === 'cascade') {
        byId.set(
          current.rowId,
          withState(
            { ...current, suppression: null },
            { suppression: null, fault: current.fault, pending: current.pending },
            'resume',
          ),
        );
        changed.add(current.rowId);
        cascadeCleared.push(current.rowId);
      }
    }

    return finalizeStatePlan(baseRows, byId, changed, {
      rowId: target.rowId,
      cascadeClearedRowIds: cascadeCleared,
    });
  } catch (error) {
    return stateFailure(base, error);
  }
}

// =============================================================================
// Fault spec / plans
// =============================================================================

const FAULT_SPEC_KEYS = [
  'code',
  'cause',
  'failedRevision',
  'diagnostics',
  'lastHealthyOutputRevision',
  'releaseBlocked',
] as const;

const DIAGNOSTIC_KEYS = ['code', 'severity', 'message', 'path', 'details'] as const;

function parseStateDiagnostic(value: unknown, path: string): QueryDiagnostic {
  const code: HistoryStateErrorCode = 'history-state/invalid-fault';
  const obj = expectRecord(value, path, code);
  rejectUnknownKeys(obj, DIAGNOSTIC_KEYS, path, code);
  const result: QueryDiagnostic = {
    code: expectNonEmptyString(obj.code, `${path}.code`, code),
  };
  if (obj.severity !== undefined) {
    result.severity = expectEnum(
      obj.severity,
      ['error', 'warning', 'info'] as const,
      `${path}.severity`,
      code,
    );
  }
  if (obj.message !== undefined) {
    result.message = expectNonEmptyString(obj.message, `${path}.message`, code);
  }
  if (obj.path !== undefined) {
    result.path = expectNonEmptyString(obj.path, `${path}.path`, code);
  }
  if (obj.details !== undefined) {
    result.details = expectRecord(obj.details, `${path}.details`, code);
  }
  return result;
}

/**
 * Strictly parse a fault input. `releaseBlocked` may be omitted (the plan sets
 * it to `true`) but `false` fails closed: a fault always blocks downstream /
 * release consumption. `lastHealthyOutputRevision` must precede
 * `failedRevision`; the failed revision is never a healthy fallback.
 */
export function parseHistoryRowFaultSpec(
  value: unknown,
  path = 'fault',
): HistoryRowFaultState {
  const obj = expectRecord(value, path, 'history-state/invalid-fault');
  rejectUnknownKeys(obj, FAULT_SPEC_KEYS, path, 'history-state/invalid-fault');
  const code = expectNonEmptyString(
    obj.code,
    `${path}.code`,
    'history-state/invalid-fault',
  );
  const cause = expectEnum(
    obj.cause,
    HISTORY_STATE_FAULT_CAUSES,
    `${path}.cause`,
    'history-state/invalid-fault',
  );
  const failedRevision = parseStateRevision(
    obj.failedRevision,
    `${path}.failedRevision`,
    'history-state/invalid-fault',
  );
  const diagnostics = expectArray(
    obj.diagnostics,
    `${path}.diagnostics`,
    'history-state/invalid-fault',
  ).map((entry, index) =>
    parseStateDiagnostic(entry, `${path}.diagnostics[${index}]`));
  let lastHealthyOutputRevision: OutputRevision | undefined;
  if (obj.lastHealthyOutputRevision !== undefined) {
    lastHealthyOutputRevision = parseStateRevision(
      obj.lastHealthyOutputRevision,
      `${path}.lastHealthyOutputRevision`,
      'history-state/invalid-fault',
    );
    if (lastHealthyOutputRevision >= failedRevision) {
      throw new HistoryStateError(
        'history-state/invalid-fault',
        `${path}.lastHealthyOutputRevision`,
        'lastHealthyOutputRevision must precede failedRevision; a failed revision is never a healthy fallback',
      );
    }
  }
  if (obj.releaseBlocked !== undefined && obj.releaseBlocked !== true) {
    throw new HistoryStateError(
      'history-state/invalid-fault',
      `${path}.releaseBlocked`,
      'A fault must block downstream/release consumption',
    );
  }
  return {
    code,
    cause,
    failedRevision,
    diagnostics,
    releaseBlocked: true,
    ...(lastHealthyOutputRevision === undefined
      ? {}
      : { lastHealthyOutputRevision }),
  };
}

/**
 * Plan setting/replacing a persisted fault on one row.
 *
 * Allowed targets: `active` rows and already-`faulted` rows (a retry replaces
 * the diagnostic shape). `suppressed`, `rollback-clipped` and `pending`
 * targets fail closed. The row becomes `faulted` (or keeps an outer state) and
 * never exposes a `valid` output. Downstream `upstream-blocked` propagation is
 * executor work and is deferred; a plan that leaves an active consumer of the
 * faulted row fails with canonical `history/source-not-active` and zero
 * partial result.
 */
export function planSetHistoryRowFault(
  rows: readonly HistoryRow[],
  rowId: RowId,
  faultSpec: unknown,
): HistoryStatePlanResultV1 {
  const base = statePlanBase(rows);
  try {
    const baseRows = prepareStateBaseRows(rows);
    const targetRowId = expectStateRowId(rowId, 'rowId');
    const target = findStateRow(baseRows, targetRowId);
    if (target.rollback.clipped) {
      throw new HistoryStateError(
        'history-state/rollback-clipped-target',
        'rowId',
        'A rollback-clipped row is not executed and cannot receive a new fault',
        { rowId: target.rowId },
      );
    }
    if (target.suppression !== null) {
      throw new HistoryStateError(
        'history-state/suppressed-target',
        'rowId',
        'A suppressed row is skipped, not evaluated; it cannot receive a new fault',
        { rowId: target.rowId, suppressionCause: target.suppression.cause },
      );
    }
    if (target.pending !== undefined) {
      throw new HistoryStateError(
        'history-state/fault-pending-conflict',
        'pending',
        'A faulted row cannot remain pending; clear the pending state first',
        { rowId: target.rowId },
      );
    }

    const fault = parseHistoryRowFaultSpec(faultSpec);
    const byId = rowsById(baseRows);
    const changed = new Set<string>();
    if (
      target.fault === undefined ||
      stableStringifyJson(target.fault) !== stableStringifyJson(fault)
    ) {
      byId.set(
        target.rowId,
        withState(
          { ...target, fault },
          { suppression: null, fault },
          'status',
        ),
      );
      changed.add(target.rowId);
    }
    return finalizeStatePlan(baseRows, byId, changed, { rowId: target.rowId });
  } catch (error) {
    return stateFailure(base, error);
  }
}

/**
 * Plan clearing a fault (including an inner fault retained under an outer
 * suppression/clip). The row is recomputed from the remaining state; outputs
 * become `stale` rather than reclaiming `valid`.
 */
export function planClearHistoryRowFault(
  rows: readonly HistoryRow[],
  rowId: RowId,
): HistoryStatePlanResultV1 {
  const base = statePlanBase(rows);
  try {
    const baseRows = prepareStateBaseRows(rows);
    const targetRowId = expectStateRowId(rowId, 'rowId');
    const target = findStateRow(baseRows, targetRowId);
    if (target.fault === undefined) {
      throw new HistoryStateError(
        'history-state/not-faulted',
        'rowId',
        'Row has no fault to clear',
        { rowId: target.rowId },
      );
    }
    const byId = rowsById(baseRows);
    byId.set(
      target.rowId,
      withState(
        { ...target },
        { suppression: target.suppression, pending: target.pending },
        'status',
      ),
    );
    return finalizeStatePlan(baseRows, byId, new Set<string>([target.rowId]), {
      rowId: target.rowId,
    });
  } catch (error) {
    return stateFailure(base, error);
  }
}

// =============================================================================
// Pending spec / plans
// =============================================================================

const PENDING_SPEC_KEYS = ['sinceRevision', 'reason', 'dirtyRowIds'] as const;

function parseHistoryRowPendingSpec(value: unknown): {
  sinceRevision: OutputRevision;
  reason?: string;
  dirtyRowIds?: unknown;
} {
  const obj = expectRecord(value, 'pending', 'history-state/invalid-pending');
  rejectUnknownKeys(obj, PENDING_SPEC_KEYS, 'pending', 'history-state/invalid-pending');
  const sinceRevision = parseStateRevision(
    obj.sinceRevision,
    'pending.sinceRevision',
    'history-state/invalid-pending',
  );
  let reason: string | undefined;
  if (obj.reason !== undefined) {
    reason = expectNonEmptyString(
      obj.reason,
      'pending.reason',
      'history-state/invalid-reason',
    );
  }
  return {
    sinceRevision,
    ...(reason === undefined ? {} : { reason }),
    ...(obj.dirtyRowIds === undefined ? {} : { dirtyRowIds: obj.dirtyRowIds }),
  };
}

/**
 * Validate and normalize a dirty-row list. Every entry must be an opaque row
 * id, unique, name an existing row, and that row must be effectively
 * `pending` after the plan (the target is the row being marked pending). The
 * result is sorted by ascending `historyPosition`, so caller array order can
 * never change the plan.
 */
function resolveDirtyRowIds(
  baseRows: readonly HistoryRow[],
  targetRowId: RowId,
  value: unknown,
): RowId[] {
  const raw = expectArray(
    value,
    'pending.dirtyRowIds',
    'history-state/invalid-pending',
  );
  const seen = new Set<string>();
  const resolved: Array<{ rowId: RowId; historyPosition: number }> = [];
  for (const [index, entry] of raw.entries()) {
    const path = `pending.dirtyRowIds[${index}]`;
    if (!isRowId(entry)) {
      throw new HistoryStateError(
        'history-state/invalid-dirty-row',
        path,
        'Dirty row ids must be opaque, prototype-safe row ids',
      );
    }
    if (seen.has(entry)) {
      throw new HistoryStateError(
        'history-state/duplicate-dirty-row',
        path,
        `Duplicate dirty row ${entry}`,
        { rowId: entry },
      );
    }
    seen.add(entry);
    const row = baseRows.find((candidate) => candidate.rowId === entry);
    if (row === undefined) {
      throw new HistoryStateError(
        'history-state/unknown-row',
        path,
        `Dirty row ${entry} does not exist`,
        { rowId: entry },
      );
    }
    const effective = entry === targetRowId
      ? 'pending'
      : effectiveHistoryRowStatus(row);
    if (effective !== 'pending') {
      throw new HistoryStateError(
        'history-state/dirty-row-not-pending',
        path,
        `Dirty row ${entry} is ${effective}, not pending`,
        { rowId: entry, status: effective },
      );
    }
    resolved.push({ rowId: entry, historyPosition: row.historyPosition });
  }
  resolved.sort((left, right) => left.historyPosition - right.historyPosition);
  return resolved.map((entry) => entry.rowId);
}

/**
 * Plan marking one row pending (dirty / awaiting rebuild).
 *
 * Allowed targets: `active` and already-`pending` rows. `faulted` fails with
 * `history-state/fault-pending-conflict`; `suppressed` and
 * `rollback-clipped` targets fail closed. `dirtyRowIds` is validated and
 * normalized deterministically. Pending/dirty closure propagation to
 * consumers is AIRR open question 5 and is deferred; a plan that leaves an
 * active consumer of the pending row fails with canonical
 * `history/source-not-active` and zero partial result.
 */
export function planSetHistoryRowPending(
  rows: readonly HistoryRow[],
  rowId: RowId,
  pendingSpec: unknown,
): HistoryStatePlanResultV1 {
  const base = statePlanBase(rows);
  try {
    const baseRows = prepareStateBaseRows(rows);
    const targetRowId = expectStateRowId(rowId, 'rowId');
    const target = findStateRow(baseRows, targetRowId);
    if (target.rollback.clipped) {
      throw new HistoryStateError(
        'history-state/rollback-clipped-target',
        'rowId',
        'A rollback-clipped row is not awaiting rebuild',
        { rowId: target.rowId },
      );
    }
    if (target.suppression !== null) {
      throw new HistoryStateError(
        'history-state/suppressed-target',
        'rowId',
        'A suppressed row is skipped, not rebuilt; it cannot enter pending state',
        { rowId: target.rowId, suppressionCause: target.suppression.cause },
      );
    }
    if (target.fault !== undefined) {
      throw new HistoryStateError(
        'history-state/fault-pending-conflict',
        'pending',
        'A faulted row cannot remain pending; clear or resolve the fault first',
        { rowId: target.rowId },
      );
    }

    const parsed = parseHistoryRowPendingSpec(pendingSpec);
    const dirtyRowIds = parsed.dirtyRowIds === undefined
      ? undefined
      : resolveDirtyRowIds(baseRows, target.rowId, parsed.dirtyRowIds);
    const pending: HistoryRowPendingState = {
      sinceRevision: parsed.sinceRevision,
      ...(parsed.reason === undefined ? {} : { reason: parsed.reason }),
      ...(dirtyRowIds === undefined ? {} : { dirtyRowIds }),
    };

    const byId = rowsById(baseRows);
    const changed = new Set<string>();
    if (
      target.pending === undefined ||
      stableStringifyJson(target.pending) !== stableStringifyJson(pending)
    ) {
      byId.set(
        target.rowId,
        withState(
          { ...target, pending },
          { suppression: null, pending },
          'status',
        ),
      );
      changed.add(target.rowId);
    }
    return finalizeStatePlan(baseRows, byId, changed, {
      rowId: target.rowId,
      ...(dirtyRowIds === undefined ? {} : { dirtyRowIds }),
    });
  } catch (error) {
    return stateFailure(base, error);
  }
}

/**
 * Plan clearing a row's pending state. Fails with
 * `history-state/dirty-row-in-use` when another pending row still lists the
 * target in `dirtyRowIds` (a dirty reference must stay resolvable). Outputs
 * become `stale`, never `valid`.
 */
export function planClearHistoryRowPending(
  rows: readonly HistoryRow[],
  rowId: RowId,
): HistoryStatePlanResultV1 {
  const base = statePlanBase(rows);
  try {
    const baseRows = prepareStateBaseRows(rows);
    const targetRowId = expectStateRowId(rowId, 'rowId');
    const target = findStateRow(baseRows, targetRowId);
    if (target.pending === undefined) {
      throw new HistoryStateError(
        'history-state/not-pending',
        'rowId',
        'Row is not pending',
        { rowId: target.rowId },
      );
    }
    const byId = rowsById(baseRows);
    byId.set(
      target.rowId,
      withState(
        { ...target },
        { suppression: target.suppression, fault: target.fault },
        'status',
      ),
    );
    return finalizeStatePlan(baseRows, byId, new Set<string>([target.rowId]), {
      rowId: target.rowId,
    });
  } catch (error) {
    return stateFailure(base, error);
  }
}

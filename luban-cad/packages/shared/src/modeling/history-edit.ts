/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-03 internal history-edit schema slice: pure insert/delete/reorder plans
 * and a pure rollback clip plan over canonical ordered-history rows
 * (AIRR-P1A-HISTORY-EDIT-2026-12-08, schema portion only).
 *
 * # Scope and non-claims
 *
 * Pure, additive, shared-only planning/validation on top of
 * `history-contract.ts` (canonical `HistoryRow`) and the S2-01 row-kind gate
 * (`history-schema.ts`). It does **not** register RPC, bump `interfaceVersion`,
 * write BIS/iModel, migrate a document, execute a feature, evaluate geometry,
 * persist a rollback cursor or suppression state, mutate an input array, wire
 * the backend/web/viewer, or add any UI/capability flag.
 *
 * The AIRR is still **Draft / Pending**; D-R5 (ports/multi-output scope) and
 * D-R6 (legacy snapshot/migration, incl. cursor persistence) are undecided.
 * This module is a workspace schema slice, not an S2-03 completion, not an
 * approval and not product activation. It is intentionally **not** re-exported
 * from `src/modeling/index.ts`, so it stays outside the frozen
 * modeling-contract export surface
 * (`docs/architecture/modeling-contract-freeze.json`) and changes no
 * cross-repo contract.
 *
 * # Editing semantics (this slice)
 *
 * - **Positions are compacted.** Every successful plan returns one unique,
 *   contiguous total order `historyPosition = 1..N` (insert: N+1; delete: N-1).
 *   `rowId` never changes and is never derived from a position; the canonical
 *   row-id parser rejects numeric/local ids (`history/invalid-row-id`).
 *   The inserted row's own declared `historyPosition` is replaced by the
 *   requested target position. Positions of untouched rows may be renumbered;
 *   that is allowed by the canonical contract (only `rowId`/identity/outputs
 *   are stable).
 * - **treeIndex is not part of this slice.** Canonical rows carry no
 *   `treeIndex`; edits operate on `historyPosition` only, so a display-only
 *   tree order can never affect evaluation order.
 * - **insert** places the row at `position` (1..N+1), renumbers, then runs the
 *   canonical cross-row validator. A new consumer placed before its producer,
 *   a duplicate row id/feature instance, an unknown source, a self reference or
 *   any other canonical violation fails the whole plan with zero partial
 *   result. Producer-before-consumer is therefore enforced by the same code as
 *   the canonical tree validator.
 * - **delete** is leaf-only in this first slice: the row must have **no**
 *   references anywhere (declared input consumers, cascade-suppression
 *   `causedByRowId` references, or pending `dirtyRowIds` references). Any
 *   reference fails closed with `history-edit/delete-row-in-use`; there is no
 *   cascade deletion and no silent re-pointing. Remaining rows are renumbered
 *   contiguously; `rowId`/identity/outputs stay put.
 * - **reorder** moves one row or one contiguous group of rows. The group must
 *   be duplicate-free and contiguous in the current history order; its internal
 *   order is preserved. Every dependency edge (declared input and
 *   cascade-suppression cause) is checked against the proposed order first;
 *   any crossing fails with `history-edit/reorder-crosses-dependency`. The
 *   canonical validator runs afterwards as the final authority. All rows are
 *   renumbered contiguously.
 * - **rollback** is a pure clip **position** plan: `cursor` in `0..N` splits
 *   rows into the executable prefix and the clipped suffix. It deliberately
 *   does **not** rewrite row status/rollback/output validity and does not
 *   persist a cursor: applying `rollback-clipped` state, last-healthy
 *   handling, cursor persistence and the paused/Final behavior remain S2-04 /
 *   executor / D-R6 work.
 * - **suppression / fault / pending transitions** are out of scope (S2-04);
 *   this module only *reads* existing reference fields to guard delete/reorder.
 *
 * # Failure shape
 *
 * Every public function returns
 * `{ok:false, code, diagnostics:[{code, message, path, details?}], rows: <original input copy>, ...}`.
 * No failure returns a half-edited tree; the input array and its rows are
 * never mutated. Codes compose the canonical `history/*` codes, the S2-01
 * `history-schema/*` codes and the new `history-edit/*` family below.
 *
 * No Onshape 1:1 completion, execution, persistence, P1-A, Phase 1, Gate, Stage
 * or release is claimed here.
 */

import {
  HistoryContractError,
  type HistoryRow,
  parseHistoryRow,
  type RowId,
  validateHistoryRows,
} from './history-contract.js';
import {
  assertS2HistoryRowKind,
  HistorySchemaError,
  type HistorySchemaErrorCode,
} from './history-schema.js';
import { diagnostic, type QueryDiagnostic } from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Additive internal schema-slice version. Bump on an incompatible shape change
 * to this module; it is not an RPC `interfaceVersion` and does not authorize a
 * cross-repo release.
 */
export const HISTORY_EDIT_SCHEMA_VERSION = 'map-history-edit/1';

/**
 * New S2-03 edit-plan failure codes, composed with the canonical
 * `history/*` and S2-01 `history-schema/*` codes. Every code is stable and
 * path-addressed through `QueryDiagnostic`.
 */
export const HISTORY_EDIT_ISSUE_CODES = Object.freeze([
  'history-edit/invalid-insert-position',
  'history-edit/delete-row-in-use',
  'history-edit/invalid-reorder-target',
  'history-edit/reorder-group-empty',
  'history-edit/reorder-group-duplicate',
  'history-edit/reorder-group-not-contiguous',
  'history-edit/reorder-crosses-dependency',
  'history-edit/invalid-rollback-cursor',
] as const);

export type HistoryEditIssueCode = (typeof HISTORY_EDIT_ISSUE_CODES)[number];

export type HistoryEditErrorCode =
  | HistorySchemaErrorCode
  | HistoryEditIssueCode;

/** Structured, locale-neutral failure for the S2-03 edit-plan slice. */
export class HistoryEditError extends Error {
  public constructor(
    public readonly code: HistoryEditErrorCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistoryEditError';
  }
}

// =============================================================================
// Result shapes
// =============================================================================

/**
 * Result of a pure insert/delete/reorder plan.
 *
 * On success `rows` is the final validated tree in history order (positions
 * compacted to 1..N) and `order` matches it. On failure `rows` is a copy of the
 * original input array (in caller order) and no partial tree is exposed.
 */
export interface HistoryEditPlanResultV1 {
  ok: boolean;
  code: HistoryEditErrorCode | null;
  diagnostics: QueryDiagnostic[];
  rows: HistoryRow[];
  order: RowId[];
  historyPositions: Record<string, number>;
  /** Single-row edit target (insert/delete/reorder). */
  rowId?: RowId;
  requestedPosition?: number;
  oldHistoryPosition?: number;
  newHistoryPosition?: number;
  insertedRowIds?: RowId[];
  deletedRowIds?: RowId[];
  /** Moved block in its preserved internal order. */
  movedRowIds?: RowId[];
}

/**
 * Result of a pure rollback clip-position plan. It names the rows that would
 * be clipped; it does not rewrite row state or persist a cursor.
 */
export interface HistoryRollbackClipResultV1 {
  ok: boolean;
  code: HistoryEditErrorCode | null;
  diagnostics: QueryDiagnostic[];
  /** Requested prefix length; `null` only on failure. */
  cursor: number | null;
  /** Rows with `historyPosition > cursor`, in history order. */
  clippedRowIds: RowId[];
  /** Rows with `historyPosition <= cursor`, in history order. */
  activeRowIds: RowId[];
  order: RowId[];
  historyPositions: Record<string, number>;
}

// =============================================================================
// Internal helpers
// =============================================================================

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function positionsOf(rows: readonly HistoryRow[]): Record<string, number> {
  const positions: Record<string, number> = Object.create(null) as Record<string, number>;
  for (const row of rows) positions[row.rowId] = row.historyPosition;
  return positions;
}

function editFailure<T extends {
  ok: boolean;
  code: HistoryEditErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (error instanceof HistoryEditError) {
    return {
      ...base,
      ok: false,
      code: error.code,
      diagnostics: [diagnostic(error.code, error.message, error.path, error.details)],
    };
  }
  if (error instanceof HistorySchemaError || error instanceof HistoryContractError) {
    return {
      ...base,
      ok: false,
      code: error.code,
      diagnostics: [diagnostic(error.code, error.message, error.path)],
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

function planBase(rows: readonly HistoryRow[]): HistoryEditPlanResultV1 {
  return {
    ok: false,
    code: null,
    diagnostics: [],
    rows: Array.isArray(rows) ? [...rows] : [],
    order: [],
    historyPositions: {},
  };
}

/**
 * Validate the base tree with the canonical cross-row validator, then gate
 * every row kind on the S2-01 slice. The returned rows are fresh parsed
 * objects sorted by `historyPosition`; the caller's array/rows are untouched.
 */
function prepareBaseRows(value: readonly HistoryRow[]): HistoryRow[] {
  const checked = validateHistoryRows(value);
  if (!checked.ok) {
    const first = checked.diagnostics[0];
    throw new HistoryContractError(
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

/** Assign contiguous 1..N positions and return fresh top-level row objects. */
function renumberRows(rows: readonly HistoryRow[]): HistoryRow[] {
  return rows.map((row, index) => ({ ...row, historyPosition: index + 1 }));
}

/**
 * Re-run the canonical validator on a proposed tree and throw its first
 * failure. This is the single authority for producer-before-consumer, port
 * pins, status/validity rules and uniqueness; no second tree rule set exists.
 */
function validateCandidate(rows: readonly HistoryRow[]): HistoryRow[] {
  const checked = validateHistoryRows(rows);
  if (!checked.ok) {
    const first = checked.diagnostics[0];
    throw new HistoryContractError(
      checked.code ?? 'history/invalid-row',
      first?.path ?? 'rows',
      first?.message,
    );
  }
  return checked.rows;
}

function planSuccess(
  rows: readonly HistoryRow[],
  extra: Partial<HistoryEditPlanResultV1>,
): HistoryEditPlanResultV1 {
  return {
    ok: true,
    code: null,
    diagnostics: [],
    rows: [...rows],
    order: rows.map((row) => row.rowId),
    historyPositions: positionsOf(rows),
    ...extra,
  };
}

// =============================================================================
// Insert
// =============================================================================

/**
 * Plan an insert of one canonical row at `position` (1-based, 1..N+1).
 *
 * - `position` is authoritative; the inserted row's declared
 *   `historyPosition` is replaced and every row is renumbered 1..N+1.
 * - The row is parsed strictly and gated to the S2-01 kinds; a numeric or
 *   prototype-colliding `rowId` fails with the canonical
 *   `history/invalid-row-id` (a row id is never derived from a position).
 * - A duplicate `rowId` fails with `history/duplicate-row-id`; duplicate
 *   feature instance ownership, self/forward references, unknown source ports
 *   and all other cross-row violations fail with their canonical codes.
 * - On any failure the original input rows are returned; no half-inserted tree
 *   is produced and the input is never mutated.
 */
export function planInsertHistoryRow(
  rows: readonly HistoryRow[],
  insertedRow: unknown,
  position: number,
): HistoryEditPlanResultV1 {
  const base = planBase(rows);
  try {
    const baseRows = prepareBaseRows(rows);
    if (!isPositiveInteger(position) || position > baseRows.length + 1) {
      throw new HistoryEditError(
        'history-edit/invalid-insert-position',
        'position',
        'Insert position must be an integer in 1..rowCount+1',
        { position, rowCount: baseRows.length },
      );
    }
    const inserted = parseHistoryRow(insertedRow, 'insertedRow');
    assertS2HistoryRowKind(inserted.rowKind, 'insertedRow.rowKind');
    if (baseRows.some((row) => row.rowId === inserted.rowId)) {
      throw new HistoryEditError(
        'history/duplicate-row-id',
        'insertedRow.rowId',
        `Row id ${inserted.rowId} already exists`,
        { rowId: inserted.rowId },
      );
    }

    const ordered = [...baseRows];
    ordered.splice(position - 1, 0, inserted);
    const candidate = renumberRows(ordered);
    const validated = validateCandidate(candidate);

    return planSuccess(validated, {
      rowId: inserted.rowId,
      requestedPosition: position,
      newHistoryPosition: position,
      insertedRowIds: [inserted.rowId],
    });
  } catch (error) {
    return editFailure(base, error);
  }
}

// =============================================================================
// Delete
// =============================================================================

interface RowReferenceV1 {
  readonly rowId: RowId;
  readonly kind: 'input' | 'cascade-suppression' | 'pending-dirty';
}

/**
 * Collect every reference to `targetRowId` outside the row itself.
 *
 * Leaf-only delete means all three persisted reference shapes must be clear:
 * declared input edges, cascade-suppression causes and pending dirty-row sets.
 * A dangling one would either corrupt the tree or leave the canonical
 * validator to reject it with a generic unknown-row code later.
 */
function referencesToRow(
  rows: readonly HistoryRow[],
  targetRowId: RowId,
): RowReferenceV1[] {
  const references: RowReferenceV1[] = [];
  for (const row of rows) {
    if (row.rowId === targetRowId) continue;
    for (const input of row.inputs) {
      if (input.sourceRowId === targetRowId) {
        references.push({ rowId: row.rowId, kind: 'input' });
      }
    }
    if (
      row.suppression !== null &&
      row.suppression.cause === 'cascade' &&
      row.suppression.causedByRowId === targetRowId
    ) {
      references.push({ rowId: row.rowId, kind: 'cascade-suppression' });
    }
    if (row.pending?.dirtyRowIds?.includes(targetRowId) === true) {
      references.push({ rowId: row.rowId, kind: 'pending-dirty' });
    }
  }
  return references;
}

/**
 * Plan a leaf-only delete. A row with any downstream/back-reference is
 * rejected with `history-edit/delete-row-in-use`; this slice never cascades
 * and never re-points edges. Success removes the row and compacts the
 * remaining positions to 1..N-1 while keeping every `rowId`/identity/output.
 */
export function planDeleteHistoryRow(
  rows: readonly HistoryRow[],
  rowId: RowId,
): HistoryEditPlanResultV1 {
  const base = planBase(rows);
  try {
    const baseRows = prepareBaseRows(rows);
    const target = baseRows.find((row) => row.rowId === rowId);
    if (target === undefined) {
      throw new HistoryEditError(
        'history/unknown-row',
        'rowId',
        `Unknown row ${String(rowId)}`,
        { rowId },
      );
    }
    const references = referencesToRow(baseRows, target.rowId);
    if (references.length > 0) {
      throw new HistoryEditError(
        'history-edit/delete-row-in-use',
        'rowId',
        'Row is still referenced; leaf-only delete does not cascade',
        {
          rowId: target.rowId,
          consumers: [...new Set(references.map((entry) => entry.rowId))],
          references: references.map((entry) => ({
            rowId: entry.rowId,
            kind: entry.kind,
          })),
        },
      );
    }

    const remaining = baseRows.filter((row) => row.rowId !== target.rowId);
    const candidate = renumberRows(remaining);
    const validated = validateCandidate(candidate);

    return planSuccess(validated, {
      rowId: target.rowId,
      deletedRowIds: [target.rowId],
    });
  } catch (error) {
    return editFailure(base, error);
  }
}

// =============================================================================
// Reorder
// =============================================================================

interface ResolvedMoveBlockV1 {
  readonly block: HistoryRow[];
  readonly blockIds: ReadonlySet<string>;
  readonly startPosition: number;
}

/**
 * Resolve a requested set of rows into a contiguous block of the current
 * history order. The block keeps its current internal order; the request order
 * is never an evaluation order.
 */
function resolveMoveBlock(
  baseRows: readonly HistoryRow[],
  rowIds: readonly RowId[],
): ResolvedMoveBlockV1 {
  if (!Array.isArray(rowIds) || rowIds.length === 0) {
    throw new HistoryEditError(
      'history-edit/reorder-group-empty',
      'rowIds',
      'Reorder requires a non-empty array of row ids',
      { rowIds: [] },
    );
  }
  const seen = new Set<string>();
  const indices: number[] = [];
  for (const [index, rowId] of rowIds.entries()) {
    if (seen.has(rowId)) {
      throw new HistoryEditError(
        'history-edit/reorder-group-duplicate',
        `rowIds[${index}]`,
        `Duplicate row ${String(rowId)} in one reorder request`,
        { rowId },
      );
    }
    seen.add(rowId);
    const rowIndex = baseRows.findIndex((row) => row.rowId === rowId);
    if (rowIndex < 0) {
      throw new HistoryEditError(
        'history/unknown-row',
        `rowIds[${index}]`,
        `Unknown row ${String(rowId)}`,
        { rowId },
      );
    }
    indices.push(rowIndex);
  }

  const sortedIndices = [...indices].sort((left, right) => left - right);
  for (let index = 1; index < sortedIndices.length; index++) {
    if (sortedIndices[index] !== sortedIndices[0] + index) {
      throw new HistoryEditError(
        'history-edit/reorder-group-not-contiguous',
        'rowIds',
        'A reorder group must be contiguous in the current history order',
        {
          rowIds: [...rowIds],
          indices: sortedIndices,
        },
      );
    }
  }

  const block = baseRows.slice(
    sortedIndices[0],
    sortedIndices[sortedIndices.length - 1] + 1,
  );
  return {
    block,
    blockIds: new Set(block.map((row) => row.rowId)),
    startPosition: sortedIndices[0] + 1,
  };
}

/**
 * Check every dependency edge against the proposed order before the canonical
 * validator runs. This yields the stable `history-edit/reorder-crosses-dependency`
 * code (with the offending edge) instead of a generic forward-reference later.
 */
function assertNoCrossedDependency(rows: readonly HistoryRow[]): void {
  const positions = new Map<string, number>();
  for (const row of rows) positions.set(row.rowId, row.historyPosition);

  for (const row of rows) {
    for (const input of row.inputs) {
      const sourcePosition = positions.get(input.sourceRowId);
      if (sourcePosition === undefined) {
        throw new HistoryEditError(
          'history/unknown-source-row',
          `rows.${row.rowId}.inputs.${input.inputId}`,
          `Unknown source row ${input.sourceRowId}`,
          { sourceRowId: input.sourceRowId },
        );
      }
      if (sourcePosition >= row.historyPosition) {
        throw new HistoryEditError(
          'history-edit/reorder-crosses-dependency',
          `rows.${row.rowId}.inputs.${input.inputId}`,
          'Reorder would move a consumer before its producer',
          {
            rowId: row.rowId,
            inputId: input.inputId,
            sourceRowId: input.sourceRowId,
            sourceHistoryPosition: sourcePosition,
            targetHistoryPosition: row.historyPosition,
          },
        );
      }
    }

    const causedByRowId = row.suppression?.cause === 'cascade'
      ? row.suppression.causedByRowId
      : undefined;
    if (causedByRowId !== undefined) {
      const causePosition = positions.get(causedByRowId);
      if (causePosition === undefined) {
        throw new HistoryEditError(
          'history/unknown-row',
          `rows.${row.rowId}.suppression.causedByRowId`,
          `Unknown cascade cause row ${causedByRowId}`,
          { causedByRowId },
        );
      }
      if (causePosition >= row.historyPosition) {
        throw new HistoryEditError(
          'history-edit/reorder-crosses-dependency',
          `rows.${row.rowId}.suppression.causedByRowId`,
          'Reorder would move a cascade-suppressed row before its cause',
          {
            rowId: row.rowId,
            causedByRowId,
            causeHistoryPosition: causePosition,
            targetHistoryPosition: row.historyPosition,
          },
        );
      }
    }
  }
}

function planMoveHistoryBlock(
  rows: readonly HistoryRow[],
  rowIds: readonly RowId[],
  toPosition: number,
  singleRow: boolean,
): HistoryEditPlanResultV1 {
  const base = planBase(rows);
  try {
    const baseRows = prepareBaseRows(rows);
    const resolved = resolveMoveBlock(baseRows, rowIds);
    const maxTarget = baseRows.length - resolved.block.length + 1;
    if (!isPositiveInteger(toPosition) || toPosition > maxTarget) {
      throw new HistoryEditError(
        'history-edit/invalid-reorder-target',
        'toPosition',
        'Reorder target must be an integer in 1..rowCount-groupSize+1',
        {
          toPosition,
          rowCount: baseRows.length,
          groupSize: resolved.block.length,
          maxTarget,
        },
      );
    }

    const remaining = baseRows.filter((row) => !resolved.blockIds.has(row.rowId));
    remaining.splice(toPosition - 1, 0, ...resolved.block);
    const candidate = renumberRows(remaining);
    assertNoCrossedDependency(candidate);
    const validated = validateCandidate(candidate);

    return planSuccess(validated, {
      ...(singleRow ? { rowId: resolved.block[0].rowId } : {}),
      requestedPosition: toPosition,
      oldHistoryPosition: resolved.startPosition,
      newHistoryPosition: toPosition,
      movedRowIds: resolved.block.map((row) => row.rowId),
    });
  } catch (error) {
    return editFailure(base, error);
  }
}

/**
 * Plan a single-row reorder to `toPosition` (1..N). `rowId`/identity/outputs
 * never change; crosses-dependency requests fail closed with the original
 * rows returned.
 */
export function planReorderHistoryRow(
  rows: readonly HistoryRow[],
  rowId: RowId,
  toPosition: number,
): HistoryEditPlanResultV1 {
  return planMoveHistoryBlock(rows, [rowId], toPosition, true);
}

/**
 * Plan a contiguous-group reorder. The group must be duplicate-free and
 * contiguous in the current history order; its internal order is preserved.
 * `toPosition` is the target position of the block's first row
 * (1..N-k+1). Any dependency crossing fails closed.
 */
export function planReorderHistoryGroup(
  rows: readonly HistoryRow[],
  rowIds: readonly RowId[],
  toPosition: number,
): HistoryEditPlanResultV1 {
  return planMoveHistoryBlock(rows, rowIds, toPosition, false);
}

// =============================================================================
// Rollback clip position plan (no state rewrite)
// =============================================================================

/**
 * Plan the rollback clip boundary: rows with `historyPosition > cursor` are
 * the clipped suffix. This is a pure position plan; it does not rewrite
 * `rollback`/`status`/output validity, does not persist a cursor, and does not
 * implement Final/paused behavior (S2-03 AIRR; D-R6 cursor persistence and
 * S2-04 state transitions remain open).
 */
export function planHistoryRollbackClip(
  rows: readonly HistoryRow[],
  cursor: number,
): HistoryRollbackClipResultV1 {
  const base: HistoryRollbackClipResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
    cursor: null,
    clippedRowIds: [],
    activeRowIds: [],
    order: [],
    historyPositions: {},
  };
  try {
    const baseRows = prepareBaseRows(rows);
    if (!isNonNegativeInteger(cursor) || cursor > baseRows.length) {
      throw new HistoryEditError(
        'history-edit/invalid-rollback-cursor',
        'cursor',
        'Rollback cursor must be an integer in 0..rowCount',
        { cursor, rowCount: baseRows.length },
      );
    }
    const activeRowIds = baseRows.slice(0, cursor).map((row) => row.rowId);
    const clippedRowIds = baseRows.slice(cursor).map((row) => row.rowId);
    return {
      ok: true,
      code: null,
      diagnostics: [],
      cursor,
      clippedRowIds,
      activeRowIds,
      order: baseRows.map((row) => row.rowId),
      historyPositions: positionsOf(baseRows),
    };
  } catch (error) {
    if (error instanceof HistoryEditError) {
      return {
        ...base,
        ok: false,
        code: error.code,
        diagnostics: [diagnostic(error.code, error.message, error.path, error.details)],
      };
    }
    if (error instanceof HistorySchemaError || error instanceof HistoryContractError) {
      return {
        ...base,
        ok: false,
        code: error.code,
        diagnostics: [diagnostic(error.code, error.message, error.path)],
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
}

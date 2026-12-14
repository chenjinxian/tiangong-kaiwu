/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 WP-02 history tree read DTO: shared read surface + internal parsers.
 *
 * # Status and non-claims
 *
 * AF-2 W1 (Owner decision `AF-2-W1-OWNER-DECISION-2026-12-11.md`) explicitly
 * exports the public read types/builder/validator through
 * `src/modeling/index.ts`; internal parser/projection helpers remain
 * unexported. The additive 1.91 `getHistoryTree` RPC declaration consumes the
 * read result, and the private backend W2 shell is default-off and returns
 * `history/read-disabled`/`history/read-unavailable` without rows or a
 * fabricated base. No product enablement, no UI adoption, no true-stack
 * evidence. Tests here are workspace unit tests: they are **not** product
 * evidence, not W0 accepted and not a capability `full` claim. Gate unchanged:
 * G0 NO-GO, G1 formal 0/15, G2 not frozen, G3 not started, Stage 1 not
 * started, no release; W0 reviewed=5, accepted=0; capability ledger full=0;
 * v1 remains the product default write path.
 *
 * # Scope
 *
 * Pure, additive read DTO + strict parser/validator + pure projection helpers
 * on top of the existing S2 slices:
 *
 * - `history-contract.ts` is the single canonical row authority (`HistoryRow`,
 *   five statuses, cross-row validation). This module never defines a second
 *   row shape.
 * - `history-schema.ts` is the single S2-01 tree/port/legacy projection
 *   authority (`HistoryTreeRowV1`, `HistoryPortV1`, `LegacyHistoryRowV1`,
 *   `historyPortProducerKey`, `historyRowKindSupport`, `projectLegacyFeatureTree`,
 *   `synthesizeLegacyMainPort`). This module only wraps those shapes into the
 *   read result; deferred canonical rows keep the full `HistoryRow` and are
 *   never silently dropped.
 * - `history-preview.ts` supplies the pinned base shape/version
 *   (`HistoryPreviewBaseV1`, `'map-history-preview-base/1'`,
 *   `{revision, journalSeq, rowsHash}`). `HistoryTreeReadBaseV1` is a pure type
 *   alias of that shape: one wire shape, one `schemaVersion`, no conversion
 *   function and no recomputation of `rowsHash`.
 *
 * The module performs no I/O, allocation, rebuild, geometry evaluation, cache
 * or journal work, has no clock/randomness, and never mutates its inputs.
 * Every function is deterministic and returns fresh parsed objects.
 *
 * # Reuse vs new codes (module header contract)
 *
 * Reused existing codes (exact strings, never renamed):
 * - `history/*` canonical codes via `validateHistoryRows`,
 *   `parseHistoryRow` and `isRowId`: `history/duplicate-row-id`,
 *   `history/duplicate-position`, `history/invalid-row`,
 *   `history/invalid-row-kind`, `history/invalid-position`, ...;
 * - `history-schema/*` S2-01/S2-02 codes via `parseHistoryTreeRowV1`,
 *   `parseHistoryPortV1`, `historyRowKindSupport` and
 *   `historyPortProducerKey`: `history-schema/unsupported-row-kind`,
 *   `history-schema/invalid-tree-index`, `history-schema/invalid-port`,
 *   `history-schema/port-owner-mismatch`, `history-schema/port-output-mismatch`,
 *   `history-schema/port-kind-mismatch`, `history-schema/port-revision-mismatch`,
 *   `history-schema/duplicate-port`, `history-schema/duplicate-port-producer`,
 *   `history-schema/multiple-main-ports`,
 *   `history-schema/single-output-requires-main`;
 * - `legacy-unresolved` (+ the S2-01 `reason` details) from the reused legacy
 *   projection.
 *
 * New codes introduced by this internal module (WP-02 §4.1 proposal; not a
 * wire vocabulary until CCB records it):
 * - `history-schema/unsupported-schema-version` — the read-result version gate
 *   (also used when the pinned base `schemaVersion` is not
 *   `'map-history-preview-base/1'`);
 * - `history-schema/deferred-row-kind` — non-fatal diagnostic for each
 *   deferred canonical row (deferred, not dropped);
 * - `history-tree-read/invalid-base` — base missing or structurally invalid;
 * - `history-tree-read/invalid-result` — result envelope structurally invalid;
 * - `history-tree-read/invalid-deferred-row` — deferred row envelope invalid or
 *   not a deferred canonical kind;
 * - `history-tree-read/invalid-legacy-row` — legacy projection row violates the
 *   S2-01 owner/status/main rules;
 * - `history-tree-read/invalid-display` — display-only metadata invalid;
 * - `history-tree-read/invalid-order` — unified read order invalid.
 *
 * # Read-order rules (WP-02 §3.2, explicit)
 *
 * `order` is display-only and is built as: canonical S2-01 rows by
 * `historyPosition`, then deferred canonical rows by `historyPosition`, then
 * legacy-only rows by their legacy projection `historyPosition`. Canonical
 * `historyPosition` remains the only semantic execution order; legacy rows
 * have no canonical execution position. Deferred `treeIndex` is derived from
 * that merged read position (0-based). Canonical `treeIndex` and legacy
 * `treeIndex` keep their S2-01/projection display value; `treeIndex` is never
 * identity.
 */

import {
  HISTORY_ROW_STATUSES,
  HistoryContractError,
  type HistoryRow,
  isRowId,
  parseHistoryRow,
  type RowId,
  validateHistoryRows,
} from './history-contract.js';
import {
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
  type HistoryPreviewBaseV1,
  HistoryPreviewError,
  parseHistoryPreviewBaseV1,
} from './history-preview.js';
import type { HistoryPortSchemaErrorCode } from './history-ports.js';
import {
  HISTORY_PORT_FEATURE_ID_KINDS,
  historyPortProducerKey,
  historyRowKindSupport,
  HistorySchemaError,
  type HistoryTreeRowV1,
  type LegacyFeatureTreeEntryLike,
  type LegacyHistoryFeatureOwner,
  type LegacyHistoryRowV1,
  parseHistoryPortV1,
  parseHistoryTreeRowV1,
  projectLegacyFeatureTree,
  S2_01_HISTORY_ROW_KINDS,
  synthesizeLegacyMainPort,
} from './history-schema.js';
import { isOpaquePersistentId } from './identity.js';
import { stableStringifyJson } from './canonical-json.js';
import {
  diagnostic,
  type QueryDiagnostic,
} from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Read-result wire schema version. It is not `HISTORY_TREE_SCHEMA_VERSION`
 * (`'map-history-tree-schema/1'`, the internal S2-01 slice) and not the RPC
 * `interfaceVersion`; bump only on an incompatible read-result shape change.
 */
export const HISTORY_TREE_READ_SCHEMA_VERSION = 'history-tree-read/1';

/**
 * Pinned base version. Identical to the S2-05 base and the WP-06 command base;
 * the read base is a snapshot pin, never a write/lease/authorization token.
 */
export const HISTORY_TREE_READ_BASE_SCHEMA_VERSION =
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION;

/**
 * Read base: a pure alias of the internal S2-05 `HistoryPreviewBaseV1`
 * (`{schemaVersion: 'map-history-preview-base/1', revision, journalSeq,
 * rowsHash}`). One wire shape, one version, no conversion function.
 */
export type HistoryTreeReadBaseV1 = HistoryPreviewBaseV1;

/** Reason marker on a deferred canonical row. */
export const HISTORY_TREE_READ_DEFERRED_ROW_REASON = 'row-kind-deferred';

/** Non-fatal diagnostic code emitted for every deferred canonical row. */
export const HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE =
  'history-schema/deferred-row-kind';

/** Honest source classification of the read-result input representation. */
export const HISTORY_TREE_READ_SOURCES = Object.freeze([
  'canonical',
  'legacy',
  'mixed',
] as const);

export type HistoryTreeReadSourceV1 =
  (typeof HISTORY_TREE_READ_SOURCES)[number];

/** New internal structural codes (see the module header "reuse vs new"). */
export const HISTORY_TREE_READ_ISSUE_CODES = Object.freeze([
  'history-tree-read/invalid-base',
  'history-tree-read/invalid-result',
  'history-tree-read/invalid-deferred-row',
  'history-tree-read/invalid-legacy-row',
  'history-tree-read/invalid-display',
  'history-tree-read/invalid-order',
] as const);

export type HistoryTreeReadIssueCode =
  (typeof HISTORY_TREE_READ_ISSUE_CODES)[number];

/** WP-02 proposed version gate code for unsupported read/base schema versions. */
export type HistoryTreeReadVersionCode =
  'history-schema/unsupported-schema-version';

/** Every stable code this module can return. */
export type HistoryTreeReadErrorCode =
  | HistoryPortSchemaErrorCode
  | HistoryTreeReadVersionCode
  | HistoryTreeReadIssueCode;

/** Structured, locale-neutral failure for the history tree read slice. */
export class HistoryTreeReadError extends Error {
  public constructor(
    public readonly code: HistoryTreeReadErrorCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistoryTreeReadError';
  }
}

// =============================================================================
// Read shapes
// =============================================================================

/**
 * Display-only metadata keyed by `rowId`. It is never identity, never an
 * execution input and never used to resolve ports/params. `legacyId`/`stableId`
 * are read-only legacy references, not canonical identities.
 */
export interface HistoryTreeDisplayV1 {
  readonly rowId: RowId;
  readonly featureType?: string;
  readonly name?: string;
  readonly labelKey?: string;
  readonly iconKey?: string;
  readonly visible?: boolean;
  readonly legacyId?: string;
  readonly stableId?: string;
}

/**
 * A canonical row whose `rowKind` has no S2-01 read projection yet. The full
 * canonical `HistoryRow` is retained (inputs/outputs/rollback/fault/pending);
 * no ports projection is claimed. `treeIndex` is derived from the merged read
 * order (0-based).
 */
export interface DeferredHistoryTreeRowV1 {
  readonly row: HistoryRow;
  readonly treeIndex: number;
  readonly reason: typeof HISTORY_TREE_READ_DEFERRED_ROW_REASON;
}

/** Task-proposed name for the same shape; pure alias, no second shape. */
export type HistoryTreeReadDeferredRowV1 = DeferredHistoryTreeRowV1;

/**
 * Additive, read-only history tree result (WP-02 §2.2). `rows`,
 * `deferredRows` and `legacyRows` are kept separate so a legacy projection or
 * a deferred canonical row can never masquerade as an S2-01 canonical row.
 */
export interface HistoryTreeReadResultV1 {
  readonly schemaVersion: typeof HISTORY_TREE_READ_SCHEMA_VERSION;
  readonly base: HistoryTreeReadBaseV1;
  /** Canonical S2-01 rows (feature/sketch/plane/variable only). */
  readonly rows: readonly HistoryTreeRowV1[];
  /** Canonical rows of the five deferred kinds; never silently dropped. */
  readonly deferredRows: readonly DeferredHistoryTreeRowV1[];
  /** Legacy-only projection rows; never promoted to canonical rows. */
  readonly legacyRows: readonly LegacyHistoryRowV1[];
  /** Unified display order of every canonical/deferred/legacy rowId. */
  readonly order: readonly RowId[];
  /** Display-only metadata, exactly one entry per rowId in `order`. */
  readonly display: readonly HistoryTreeDisplayV1[];
  /** Non-fatal read diagnostics; empty on a clean read. */
  readonly diagnostics: readonly QueryDiagnostic[];
  /** Honest classification of the input representation. */
  readonly source: HistoryTreeReadSourceV1;
}

/** Build/validate envelope; failures carry one path-addressed diagnostic. */
export interface HistoryTreeReadResultEnvelopeV1 {
  ok: boolean;
  code: HistoryTreeReadErrorCode | null;
  diagnostics: QueryDiagnostic[];
  result?: HistoryTreeReadResultV1;
}

/** Pure input for `buildHistoryTreeReadResultV1`. */
export interface HistoryTreeReadBuildInputV1 {
  readonly base: unknown;
  readonly canonicalRows?: readonly HistoryTreeRowV1[];
  readonly deferredRows?: readonly DeferredHistoryTreeRowV1[];
  readonly legacyRows?: readonly LegacyHistoryRowV1[];
  readonly display?: readonly HistoryTreeDisplayV1[];
  readonly diagnostics?: readonly QueryDiagnostic[];
}

/**
 * Result of the legacy projection helper. `result` is `null` when no base was
 * supplied: the projection alone is not a complete read result (a server
 * snapshot pin is mandatory); callers compose it through
 * `buildHistoryTreeReadResultV1`.
 */
export interface LegacyHistoryTreeReadProjectionResultV1 {
  ok: boolean;
  code: HistoryTreeReadErrorCode | null;
  diagnostics: QueryDiagnostic[];
  legacyRows: LegacyHistoryRowV1[];
  order: RowId[];
  display: HistoryTreeDisplayV1[];
  result: HistoryTreeReadResultV1 | null;
}

// =============================================================================
// Strict parsing primitives (local; S2 internals stay untouched)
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
  code: HistoryTreeReadErrorCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistoryTreeReadError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistoryTreeReadError(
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
  code: HistoryTreeReadErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new HistoryTreeReadError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: HistoryTreeReadErrorCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistoryTreeReadError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistoryTreeReadError(
        code,
        `${path}[${index}]`,
        'Sparse or undefined array items are not canonical JSON',
      );
    }
  }
  return value;
}

function optionalArray(
  value: unknown,
  path: string,
  code: HistoryTreeReadErrorCode,
): readonly unknown[] {
  return value === undefined ? [] : expectArray(value, path, code);
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: HistoryTreeReadErrorCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HistoryTreeReadError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  code: HistoryTreeReadErrorCode,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new HistoryTreeReadError(code, path, 'Expected a non-negative integer');
  }
  return value;
}

function expectPositiveInteger(
  value: unknown,
  path: string,
  code: HistoryTreeReadErrorCode,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new HistoryTreeReadError(code, path, 'Expected a positive integer');
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: HistoryTreeReadErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new HistoryTreeReadError(code, path, `Expected one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

function expectRowIdValue(
  value: unknown,
  path: string,
  code: HistoryTreeReadErrorCode,
): RowId {
  if (!isRowId(value)) {
    throw new HistoryTreeReadError(
      code,
      path,
      'Expected an opaque, prototype-safe row id; indexes and positional ids are not identity',
    );
  }
  return value;
}

function diagnosticOf(
  error: HistoryTreeReadError | HistorySchemaError | HistoryContractError | HistoryPreviewError,
): QueryDiagnostic {
  if (error instanceof HistoryTreeReadError) {
    return diagnostic(error.code, error.message, error.path, error.details);
  }
  return diagnostic(error.code, error.message, error.path);
}

function failure<T extends {
  ok: boolean;
  code: HistoryTreeReadErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (
    error instanceof HistoryTreeReadError ||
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
  if (error instanceof HistoryPreviewError) {
    return {
      ...base,
      ok: false,
      code: 'history-tree-read/invalid-base',
      diagnostics: [diagnostic(error.code, error.message, error.path)],
    };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return {
    ...base,
    ok: false,
    code: 'history-tree-read/invalid-result',
    diagnostics: [diagnostic('history-tree-read/invalid-result', message)],
  };
}

// =============================================================================
// Base / display / diagnostic parsing
// =============================================================================

/**
 * Strictly parse the read base through the single S2-05 base parser. A
 * version mismatch maps onto `history-schema/unsupported-schema-version`; any
 * other structural failure is `history-tree-read/invalid-base`. `rowsHash` is
 * format-checked only: this read DTO never recomputes it (the write path must
 * recompute it from the current canonical head).
 */
function parseHistoryTreeReadBaseV1(
  value: unknown,
  path: string,
): HistoryTreeReadBaseV1 {
  try {
    return parseHistoryPreviewBaseV1(value, path);
  } catch (error) {
    if (error instanceof HistoryPreviewError) {
      const code: HistoryTreeReadErrorCode =
        error.code === 'history-preview/unknown-version'
          ? 'history-schema/unsupported-schema-version'
          : 'history-tree-read/invalid-base';
      throw new HistoryTreeReadError(code, error.path, error.message);
    }
    throw error;
  }
}

const DISPLAY_KEYS = [
  'rowId',
  'featureType',
  'name',
  'labelKey',
  'iconKey',
  'visible',
  'legacyId',
  'stableId',
] as const;

function optionalDisplayString(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  code: HistoryTreeReadErrorCode,
): string | undefined {
  return obj[key] === undefined
    ? undefined
    : expectNonEmptyString(obj[key], `${path}.${key}`, code);
}

/** Strictly parse one display-only metadata entry. */
function parseHistoryTreeDisplayV1(
  value: unknown,
  path: string,
): HistoryTreeDisplayV1 {
  const code = 'history-tree-read/invalid-display' as const;
  const obj = expectRecord(value, path, code);
  rejectUnknownKeys(obj, DISPLAY_KEYS, path, code);
  const rowId = expectRowIdValue(obj.rowId, `${path}.rowId`, code);
  const featureType = optionalDisplayString(obj, 'featureType', path, code);
  const name = optionalDisplayString(obj, 'name', path, code);
  const labelKey = optionalDisplayString(obj, 'labelKey', path, code);
  const iconKey = optionalDisplayString(obj, 'iconKey', path, code);
  const legacyId = optionalDisplayString(obj, 'legacyId', path, code);
  const stableId = optionalDisplayString(obj, 'stableId', path, code);
  if (obj.visible !== undefined && typeof obj.visible !== 'boolean') {
    throw new HistoryTreeReadError(code, `${path}.visible`, 'visible must be a boolean');
  }
  return {
    rowId,
    ...(featureType === undefined ? {} : { featureType }),
    ...(name === undefined ? {} : { name }),
    ...(labelKey === undefined ? {} : { labelKey }),
    ...(iconKey === undefined ? {} : { iconKey }),
    ...(obj.visible === undefined ? {} : { visible: obj.visible as boolean }),
    ...(legacyId === undefined ? {} : { legacyId }),
    ...(stableId === undefined ? {} : { stableId }),
  };
}

const DIAGNOSTIC_KEYS = ['code', 'severity', 'message', 'path', 'details'] as const;

function parseReadDiagnostic(
  value: unknown,
  path: string,
  code: HistoryTreeReadErrorCode,
): QueryDiagnostic {
  const obj = expectRecord(value, path, code);
  rejectUnknownKeys(obj, DIAGNOSTIC_KEYS, path, code);
  const result: {
    code: string;
    severity?: 'error' | 'warning' | 'info';
    message?: string;
    path?: string;
    details?: Record<string, unknown>;
  } = {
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

function parseReadDiagnostics(
  value: unknown,
  path: string,
): QueryDiagnostic[] {
  const code = 'history-tree-read/invalid-result' as const;
  return expectArray(value, path, code).map(
    (entry, index) => parseReadDiagnostic(entry, `${path}[${index}]`, code),
  );
}

// =============================================================================
// Deferred / legacy row parsing
// =============================================================================

const DEFERRED_ROW_KEYS = ['row', 'treeIndex', 'reason'] as const;

/** Strictly parse one deferred canonical row envelope. */
function parseDeferredHistoryTreeRowV1(
  value: unknown,
  path: string,
): DeferredHistoryTreeRowV1 {
  const code = 'history-tree-read/invalid-deferred-row' as const;
  const obj = expectRecord(value, path, code);
  rejectUnknownKeys(obj, DEFERRED_ROW_KEYS, path, code);
  const row = parseHistoryRow(obj.row, `${path}.row`);
  if (historyRowKindSupport(row.rowKind, `${path}.row.rowKind`) !== 'deferred') {
    throw new HistoryTreeReadError(
      code,
      `${path}.row.rowKind`,
      `Row kind ${row.rowKind} has an S2-01 read projection and cannot appear as a deferred read row`,
    );
  }
  const treeIndex = expectNonNegativeInteger(obj.treeIndex, `${path}.treeIndex`, code);
  if (obj.reason !== HISTORY_TREE_READ_DEFERRED_ROW_REASON) {
    throw new HistoryTreeReadError(
      code,
      `${path}.reason`,
      `Expected reason "${HISTORY_TREE_READ_DEFERRED_ROW_REASON}"`,
    );
  }
  return { row, treeIndex, reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON };
}

const LEGACY_ROW_KEYS = [
  'rowId',
  'historyPosition',
  'treeIndex',
  'rowKind',
  'status',
  'featureType',
  'owner',
  'ports',
  'legacyMainSynthesized',
] as const;

const LEGACY_OWNER_KEYS = ['featureId', 'featureIdKind'] as const;

/** Legacy statuses the S2-01 mapping can produce; pending/rollback are never invented. */
const LEGACY_READ_STATUSES = Object.freeze([
  'active',
  'suppressed',
  'faulted',
] as const);

/**
 * Strictly parse one legacy projection row against the S2-01 rules:
 * `rowId` derives only from the persistent owner
 * (`legacy-feature:`/`legacy-stable:` prefix), status never invents
 * pending/rollback-clipped, all `feature` rows carry exactly one synthesized
 * legacy `main` port, and non-feature rows carry no body port.
 */
function parseLegacyHistoryRowV1(
  value: unknown,
  path: string,
): LegacyHistoryRowV1 {
  const code = 'history-tree-read/invalid-legacy-row' as const;
  const obj = expectRecord(value, path, code);
  rejectUnknownKeys(obj, LEGACY_ROW_KEYS, path, code);

  const rowId = expectRowIdValue(obj.rowId, `${path}.rowId`, code);
  const historyPosition = expectPositiveInteger(
    obj.historyPosition,
    `${path}.historyPosition`,
    code,
  );
  const treeIndex = expectNonNegativeInteger(obj.treeIndex, `${path}.treeIndex`, code);
  const rowKind = expectEnum(
    obj.rowKind,
    S2_01_HISTORY_ROW_KINDS,
    `${path}.rowKind`,
    code,
  );
  const status = expectEnum(
    obj.status,
    HISTORY_ROW_STATUSES,
    `${path}.status`,
    code,
  );
  if (!(LEGACY_READ_STATUSES as readonly string[]).includes(status)) {
    throw new HistoryTreeReadError(
      code,
      `${path}.status`,
      'Legacy rows project only active/suppressed/faulted; pending and rollback-clipped are never invented',
    );
  }
  const featureType = expectNonEmptyString(obj.featureType, `${path}.featureType`, code);

  const ownerObj = expectRecord(obj.owner, `${path}.owner`, code);
  rejectUnknownKeys(ownerObj, LEGACY_OWNER_KEYS, `${path}.owner`, code);
  if (!isOpaquePersistentId(ownerObj.featureId)) {
    throw new HistoryTreeReadError(
      code,
      `${path}.owner.featureId`,
      'Expected a non-empty opaque persistent owner id; entry ids and indexes are not identity',
    );
  }
  const featureIdKind = expectEnum(
    ownerObj.featureIdKind,
    HISTORY_PORT_FEATURE_ID_KINDS,
    `${path}.owner.featureIdKind`,
    code,
  );
  const owner: LegacyHistoryFeatureOwner = {
    featureId: ownerObj.featureId,
    featureIdKind,
  };

  const prefix = featureIdKind === 'featureInstanceId'
    ? 'legacy-feature:'
    : 'legacy-stable:';
  const expectedRowId = `${prefix}${owner.featureId}`;
  if (rowId !== expectedRowId) {
    throw new HistoryTreeReadError(
      code,
      `${path}.rowId`,
      `Legacy rowId must be "${expectedRowId}"; canonical/legacy row ids never convert`,
    );
  }

  const rawPorts = expectArray(obj.ports, `${path}.ports`, code);
  const ports = rawPorts.map((port, index) =>
    parseHistoryPortV1(port, `${path}.ports[${index}]`));

  if (typeof obj.legacyMainSynthesized !== 'boolean') {
    throw new HistoryTreeReadError(
      code,
      `${path}.legacyMainSynthesized`,
      'legacyMainSynthesized must be a boolean',
    );
  }
  const isFeatureRow = rowKind === 'feature';
  if (obj.legacyMainSynthesized !== isFeatureRow) {
    throw new HistoryTreeReadError(
      code,
      `${path}.legacyMainSynthesized`,
      'legacyMainSynthesized must be true exactly for legacy feature rows',
    );
  }
  if (isFeatureRow) {
    const expected = synthesizeLegacyMainPort(owner);
    if (ports.length !== 1 || stableStringifyJson(ports[0]) !== stableStringifyJson(expected)) {
      throw new HistoryTreeReadError(
        code,
        `${path}.ports`,
        'A legacy feature row carries exactly one synthesized legacy main port (revision 1, kind solid, role main)',
      );
    }
  } else if (ports.length !== 0) {
    throw new HistoryTreeReadError(
      code,
      `${path}.ports`,
      'A legacy sketch/plane/variable row has no synthesized body port',
    );
  }

  return {
    rowId,
    historyPosition,
    treeIndex,
    rowKind,
    status,
    featureType,
    owner,
    ports,
    legacyMainSynthesized: obj.legacyMainSynthesized,
  };
}

// =============================================================================
// Result parsing
// =============================================================================

const RESULT_KEYS = [
  'schemaVersion',
  'base',
  'rows',
  'deferredRows',
  'legacyRows',
  'order',
  'display',
  'diagnostics',
  'source',
] as const;

const BUILD_INPUT_KEYS = [
  'base',
  'canonicalRows',
  'deferredRows',
  'legacyRows',
  'display',
  'diagnostics',
] as const;

function historyTreeReadSourceOf(
  canonicalCount: number,
  deferredCount: number,
  legacyCount: number,
): HistoryTreeReadSourceV1 {
  if (canonicalCount + deferredCount > 0) {
    return legacyCount > 0 ? 'mixed' : 'canonical';
  }
  return legacyCount > 0 ? 'legacy' : 'canonical';
}

function byHistoryPosition<T>(
  rows: readonly T[],
  positionOf: (row: T) => number,
): T[] {
  return [...rows].sort((left, right) => positionOf(left) - positionOf(right));
}

function parseDisplayProjection(
  value: unknown,
  path: string,
  order: readonly RowId[],
): HistoryTreeDisplayV1[] {
  const code = 'history-tree-read/invalid-display' as const;
  const raw = expectArray(value, path, code);
  const entries = raw.map((entry, index) =>
    parseHistoryTreeDisplayV1(entry, `${path}[${index}]`));

  const byId = new Map<string, HistoryTreeDisplayV1>();
  for (const entry of entries) {
    if (byId.has(entry.rowId)) {
      throw new HistoryTreeReadError(
        code,
        `${path}.${entry.rowId}`,
        `Duplicate display entry for rowId ${entry.rowId}`,
      );
    }
    byId.set(entry.rowId, entry);
  }
  const orderSet = new Set<string>(order);
  for (const rowId of byId.keys()) {
    if (!orderSet.has(rowId)) {
      throw new HistoryTreeReadError(
        code,
        `${path}.${rowId}`,
        'Display entry names a rowId that is not part of the read result',
      );
    }
  }
  return order.map((rowId) => {
    const entry = byId.get(rowId);
    if (entry === undefined) {
      throw new HistoryTreeReadError(
        code,
        `${path}.${rowId}`,
        'Every result row requires exactly one display-only entry',
      );
    }
    return entry;
  });
}

/**
 * Strictly parse and cross-validate a complete read result:
 *
 * - version gate, mandatory base, unknown-key rejection at every level;
 * - canonical rows through S2-01 (`parseHistoryTreeRowV1`) and the canonical
 *   cross-row validator over canonical + deferred rows (so a consumer may
 *   depend on a deferred canonical producer, but never on a legacy row);
 * - unique rowId across canonical/deferred/legacy, unique canonical
 *   `historyPosition`, unique legacy projection positions, one producer per
 *   port;
 * - one non-fatal `history-schema/deferred-row-kind` diagnostic per deferred
 *   row; deferred `treeIndex` derived from the merged read order;
 * - `order`, `display` and `source` must match the supplied rows exactly.
 *
 * It never recomputes `base.rowsHash` and never mutates its input.
 */
export function parseHistoryTreeReadResultV1(
  value: unknown,
  path = 'result',
): HistoryTreeReadResultV1 {
  const invalidResult = 'history-tree-read/invalid-result' as const;
  const obj = expectRecord(value, path, invalidResult);
  rejectUnknownKeys(obj, RESULT_KEYS, path, invalidResult);

  if (obj.schemaVersion !== HISTORY_TREE_READ_SCHEMA_VERSION) {
    throw new HistoryTreeReadError(
      'history-schema/unsupported-schema-version',
      `${path}.schemaVersion`,
      `Unknown read-result version ${JSON.stringify(obj.schemaVersion) ?? 'undefined'}; expected ${HISTORY_TREE_READ_SCHEMA_VERSION}`,
    );
  }
  const base = parseHistoryTreeReadBaseV1(obj.base, `${path}.base`);

  const rawRows = expectArray(obj.rows, `${path}.rows`, invalidResult);
  const treeRows = rawRows.map((entry, index) =>
    parseHistoryTreeRowV1(entry, `${path}.rows[${index}]`));

  const rawDeferred = expectArray(obj.deferredRows, `${path}.deferredRows`, invalidResult);
  const deferredRows = rawDeferred.map((entry, index) =>
    parseDeferredHistoryTreeRowV1(entry, `${path}.deferredRows[${index}]`));

  const rawLegacy = expectArray(obj.legacyRows, `${path}.legacyRows`, invalidResult);
  const legacyRows = rawLegacy.map((entry, index) =>
    parseLegacyHistoryRowV1(entry, `${path}.legacyRows[${index}]`));

  const source = expectEnum(
    obj.source,
    HISTORY_TREE_READ_SOURCES,
    `${path}.source`,
    invalidResult,
  );

  // Canonical, deferred and legacy rows share one rowId namespace; canonical
  // and legacy row ids must never collide or be converted into each other.
  const seenRowIds = new Map<string, string>();
  const registerRowId = (rowId: RowId, collection: string): void => {
    if (seenRowIds.has(rowId)) {
      throw new HistoryTreeReadError(
        'history/duplicate-row-id',
        `${path}.${collection}.${rowId}`,
        `Duplicate rowId ${rowId}; canonical, deferred and legacy rows share one rowId namespace`,
        { rowId, firstCollection: seenRowIds.get(rowId), duplicateCollection: collection },
      );
    }
    seenRowIds.set(rowId, collection);
  };
  for (const treeRow of treeRows) registerRowId(treeRow.row.rowId, 'rows');
  for (const deferred of deferredRows) registerRowId(deferred.row.rowId, 'deferredRows');
  for (const legacy of legacyRows) registerRowId(legacy.rowId, 'legacyRows');

  const legacyPositions = new Set<number>();
  for (const legacy of legacyRows) {
    if (legacyPositions.has(legacy.historyPosition)) {
      throw new HistoryTreeReadError(
        'history/duplicate-position',
        `${path}.legacyRows.${legacy.rowId}.historyPosition`,
        'Duplicate legacy projection historyPosition',
      );
    }
    legacyPositions.add(legacy.historyPosition);
  }

  // S2-01 whole-tree single producer rule runs before canonical cross-row
  // validation so a duplicate feature/port producer gets the specific code.
  const producers = new Map<string, RowId>();
  for (const treeRow of treeRows) {
    for (const port of treeRow.ports) {
      const key = historyPortProducerKey(port);
      const firstRowId = producers.get(key);
      if (firstRowId !== undefined) {
        throw new HistoryTreeReadError(
          'history-schema/duplicate-port-producer',
          `${path}.rows.${treeRow.row.rowId}.ports.${port.portId}`,
          'A feature-owned port may have only one producer',
          {
            featureId: port.featureId,
            portId: port.portId,
            firstRowId,
            duplicateRowId: treeRow.row.rowId,
          },
        );
      }
      producers.set(key, treeRow.row.rowId);
    }
  }

  // The canonical cross-row authority sees canonical + deferred rows, so a
  // consumer may consume a deferred canonical producer; legacy rows are never
  // canonical sources.
  const combinedCanonicalRows = [
    ...treeRows.map((treeRow) => treeRow.row),
    ...deferredRows.map((deferred) => deferred.row),
  ];
  const canonical = validateHistoryRows(combinedCanonicalRows);
  if (!canonical.ok) {
    const first = canonical.diagnostics[0];
    throw new HistoryTreeReadError(
      canonical.code ?? 'history/invalid-row',
      first?.path ?? `${path}.rows`,
      first?.message,
      first?.details,
    );
  }

  const canonicalSorted = byHistoryPosition(treeRows, (row) => row.row.historyPosition);
  const deferredSorted = byHistoryPosition(
    deferredRows,
    (row) => row.row.historyPosition,
  );
  const legacySorted = byHistoryPosition(legacyRows, (row) => row.historyPosition);
  const expectedOrder: RowId[] = [
    ...canonicalSorted.map((treeRow) => treeRow.row.rowId),
    ...deferredSorted.map((deferred) => deferred.row.rowId),
    ...legacySorted.map((legacy) => legacy.rowId),
  ];

  for (const [index, deferred] of deferredSorted.entries()) {
    const expectedTreeIndex = canonicalSorted.length + index;
    if (deferred.treeIndex !== expectedTreeIndex) {
      throw new HistoryTreeReadError(
        'history-tree-read/invalid-deferred-row',
        `${path}.deferredRows.${deferred.row.rowId}.treeIndex`,
        `Deferred treeIndex must equal the merged read position ${expectedTreeIndex}`,
      );
    }
  }

  const rawOrder = expectArray(obj.order, `${path}.order`, 'history-tree-read/invalid-order');
  if (rawOrder.length !== expectedOrder.length) {
    throw new HistoryTreeReadError(
      'history-tree-read/invalid-order',
      `${path}.order`,
      'order must list every canonical, deferred and legacy row exactly once',
    );
  }
  const order = rawOrder.map((entry, index) =>
    expectRowIdValue(entry, `${path}.order[${index}]`, 'history-tree-read/invalid-order'));
  for (const [index, rowId] of order.entries()) {
    if (rowId !== expectedOrder[index]) {
      throw new HistoryTreeReadError(
        'history-tree-read/invalid-order',
        `${path}.order[${index}]`,
        'order must be canonical rows by historyPosition, then deferred rows, then legacy rows',
      );
    }
  }

  const display = parseDisplayProjection(obj.display, `${path}.display`, expectedOrder);

  const diagnostics = parseReadDiagnostics(obj.diagnostics, `${path}.diagnostics`);
  for (const deferred of deferredSorted) {
    const rowId = deferred.row.rowId;
    const hasDeferredDiagnostic = diagnostics.some(
      (entry) =>
        entry.code === HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE &&
        entry.details !== undefined &&
        entry.details.rowId === rowId,
    );
    if (!hasDeferredDiagnostic) {
      throw new HistoryTreeReadError(
        'history-tree-read/invalid-deferred-row',
        `${path}.deferredRows.${rowId}`,
        'A deferred canonical row requires an explicit history-schema/deferred-row-kind diagnostic',
      );
    }
  }

  const expectedSource = historyTreeReadSourceOf(
    treeRows.length,
    deferredRows.length,
    legacyRows.length,
  );
  if (source !== expectedSource) {
    throw new HistoryTreeReadError(
      invalidResult,
      `${path}.source`,
      `source must be "${expectedSource}" for the supplied canonical/deferred/legacy rows`,
    );
  }

  return {
    schemaVersion: HISTORY_TREE_READ_SCHEMA_VERSION,
    base,
    rows: canonicalSorted,
    deferredRows: deferredSorted,
    legacyRows: legacySorted,
    order,
    display,
    diagnostics,
    source,
  };
}

/** Result-oriented wrapper for the strict read-result parser. */
export function validateHistoryTreeReadResultV1(
  value: unknown,
  path = 'result',
): HistoryTreeReadResultEnvelopeV1 {
  const base: HistoryTreeReadResultEnvelopeV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      result: parseHistoryTreeReadResultV1(value, path),
    };
  } catch (error) {
    return failure(base, error);
  }
}

// =============================================================================
// Builder
// =============================================================================

/**
 * Pure builder for `HistoryTreeReadResultV1` (WP-02 §2.2).
 *
 * - The base is mandatory and is parsed as the pinned S2-05 base shape.
 * - The unified `order` is derived from the rows, never from input order.
 * - Deferred `treeIndex` is derived from the merged read position; a missing
 *   `history-schema/deferred-row-kind` diagnostic is appended for each
 *   deferred row (deferred is never a silent drop).
 * - Display-only metadata may be partial; missing entries become `{rowId}` so
 *   the result always carries exactly one display entry per row.
 * - `source` is derived honestly from the input representation.
 *
 * The built result is round-tripped through the strict parser, so a builder
 * success is always a parser-valid result. No clock/randomness/I/O.
 */
export function buildHistoryTreeReadResultV1(
  input: HistoryTreeReadBuildInputV1,
): HistoryTreeReadResultEnvelopeV1 {
  const base: HistoryTreeReadResultEnvelopeV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const obj = expectRecord(input, 'input', 'history-tree-read/invalid-result');
    rejectUnknownKeys(obj, BUILD_INPUT_KEYS, 'input', 'history-tree-read/invalid-result');

    const readBase = parseHistoryTreeReadBaseV1(obj.base, 'input.base');

    const rawCanonical = optionalArray(
      obj.canonicalRows,
      'input.canonicalRows',
      'history-tree-read/invalid-result',
    );
    const treeRows = rawCanonical.map((entry, index) =>
      parseHistoryTreeRowV1(entry, `input.canonicalRows[${index}]`));

    const rawDeferred = optionalArray(
      obj.deferredRows,
      'input.deferredRows',
      'history-tree-read/invalid-result',
    );
    const deferredRows = rawDeferred.map((entry, index) =>
      parseDeferredHistoryTreeRowV1(entry, `input.deferredRows[${index}]`));

    const rawLegacy = optionalArray(
      obj.legacyRows,
      'input.legacyRows',
      'history-tree-read/invalid-result',
    );
    const legacyRows = rawLegacy.map((entry, index) =>
      parseLegacyHistoryRowV1(entry, `input.legacyRows[${index}]`));

    const rawDiagnostics = optionalArray(
      obj.diagnostics,
      'input.diagnostics',
      'history-tree-read/invalid-result',
    );
    const diagnostics = rawDiagnostics.map((entry, index) =>
      parseReadDiagnostic(entry, `input.diagnostics[${index}]`, 'history-tree-read/invalid-result'));

    const canonicalSorted = byHistoryPosition(treeRows, (row) => row.row.historyPosition);
    const deferredSorted = byHistoryPosition(
      deferredRows,
      (row) => row.row.historyPosition,
    );
    const legacySorted = byHistoryPosition(legacyRows, (row) => row.historyPosition);
    const order: RowId[] = [
      ...canonicalSorted.map((treeRow) => treeRow.row.rowId),
      ...deferredSorted.map((deferred) => deferred.row.rowId),
      ...legacySorted.map((legacy) => legacy.rowId),
    ];

    const deferredWithIndex: DeferredHistoryTreeRowV1[] = deferredSorted.map(
      (deferred, index) => ({
        row: deferred.row,
        treeIndex: canonicalSorted.length + index,
        reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON,
      }),
    );

    const allRowIds = new Set<string>(order);
    const rawDisplay = optionalArray(
      obj.display,
      'input.display',
      'history-tree-read/invalid-display',
    );
    const displayEntries = rawDisplay.map((entry, index) =>
      parseHistoryTreeDisplayV1(entry, `input.display[${index}]`));
    const displayById = new Map<string, HistoryTreeDisplayV1>();
    for (const entry of displayEntries) {
      if (displayById.has(entry.rowId)) {
        throw new HistoryTreeReadError(
          'history-tree-read/invalid-display',
          `input.display.${entry.rowId}`,
          `Duplicate display entry for rowId ${entry.rowId}`,
        );
      }
      if (!allRowIds.has(entry.rowId)) {
        throw new HistoryTreeReadError(
          'history-tree-read/invalid-display',
          `input.display.${entry.rowId}`,
          'Display entry names a rowId that is not part of the read result',
        );
      }
      displayById.set(entry.rowId, entry);
    }
    const display: HistoryTreeDisplayV1[] = order.map((rowId) =>
      displayById.get(rowId) ?? { rowId });

    const mergedDiagnostics: QueryDiagnostic[] = [...diagnostics];
    for (const deferred of deferredWithIndex) {
      const rowId = deferred.row.rowId;
      const hasDeferredDiagnostic = mergedDiagnostics.some(
        (entry) =>
          entry.code === HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE &&
          entry.details !== undefined &&
          entry.details.rowId === rowId,
      );
      if (!hasDeferredDiagnostic) {
        mergedDiagnostics.push(
          diagnostic(
            HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE,
            'Canonical row kind is deferred beyond the S2-01 read projection; the full canonical row is retained',
            `deferredRows.${rowId}`,
            { rowId, rowKind: deferred.row.rowKind },
          ),
        );
      }
    }

    const source = historyTreeReadSourceOf(
      treeRows.length,
      deferredRows.length,
      legacyRows.length,
    );

    const candidate: HistoryTreeReadResultV1 = {
      schemaVersion: HISTORY_TREE_READ_SCHEMA_VERSION,
      base: readBase,
      rows: canonicalSorted,
      deferredRows: deferredWithIndex,
      legacyRows: legacySorted,
      order,
      display,
      diagnostics: mergedDiagnostics,
      source,
    };
    return {
      ok: true,
      code: null,
      diagnostics: [],
      result: parseHistoryTreeReadResultV1(candidate),
    };
  } catch (error) {
    return failure(base, error);
  }
}

// =============================================================================
// Legacy FeatureTreeEntry projection boundary
// =============================================================================

/**
 * Project legacy `FeatureTreeEntry` data into a history-tree read result.
 *
 * It reuses the single S2-01 `projectLegacyFeatureTree` authority: mapping is
 * allowed only when `orderKey` forms a unique total order, otherwise the whole
 * projection fails closed with `legacy-unresolved` (+ reason) and never
 * guesses. Owner prefixes stay `legacy-feature:`/`legacy-stable:` and legacy
 * rows are never converted into canonical rows. Every legacy feature row gets
 * the S2-01 synthesized `main` port (revision 1 is a read-time placeholder).
 *
 * `base` is optional so the projection rows can be composed into a mixed read
 * result through `buildHistoryTreeReadResultV1`; a complete read result
 * (`result`) is only produced when a server-computed base is supplied. The
 * helper is read-only and never mutates the entries.
 */
export function projectLegacyFeatureTreeToHistoryTreeReadV1(
  entries: readonly LegacyFeatureTreeEntryLike[],
  base?: unknown,
): LegacyHistoryTreeReadProjectionResultV1 {
  const projection = projectLegacyFeatureTree(entries);
  if (!projection.ok) {
    return {
      ok: false,
      code: projection.code,
      diagnostics: projection.diagnostics,
      legacyRows: [],
      order: [],
      display: [],
      result: null,
    };
  }

  const legacyRows = projection.rows;
  const order = projection.order;
  const display: HistoryTreeDisplayV1[] = legacyRows.map((row) => ({
    rowId: row.rowId,
  }));

  if (base === undefined) {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      legacyRows,
      order,
      display,
      result: null,
    };
  }

  const built = buildHistoryTreeReadResultV1({
    base,
    canonicalRows: [],
    deferredRows: [],
    legacyRows,
    display,
    diagnostics: [],
  });
  if (!built.ok || built.result === undefined) {
    return {
      ok: false,
      code: built.code,
      diagnostics: built.diagnostics,
      legacyRows: [],
      order: [],
      display: [],
      result: null,
    };
  }

  return {
    ok: true,
    code: null,
    diagnostics: [],
    legacyRows: [...built.result.legacyRows],
    order: [...built.result.order],
    display: [...built.result.display],
    result: built.result,
  };
}

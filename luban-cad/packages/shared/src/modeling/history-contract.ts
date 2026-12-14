/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Canonical ordered-history / output / feature-instance-path contract
 * (Phase 0 T1-B; ADR-MAP-03, ADR-MAP-08, AG1-BIS-SCHEMA design §2.5/§2.8).
 *
 * # Scope and non-claims
 *
 * Pure additive contract types plus deterministic validators/helpers. This
 * module does **not** wire RPC, backend, BIS, iModel, BriefcaseTxns, a geometry
 * kernel, an evaluator, or a persistent store. It does not replace the
 * reference runtime in `feature-executor.ts` / `direct-edit.ts`; it is the
 * canonical row/output shape those implementations must converge on.
 *
 * # Relationship to `identity.ts` (no second PersistentRef union)
 *
 * - `OutputRef` is a **revision-pinned logical output** reference. It is
 *   deliberately not added to the frozen 14-kind `PersistentRef` union: that
 *   union names design entities (no revision) and is mirrored by
 *   `query.ts`/`adapters.ts`. `OutputRef.featureId`/`portId` are the same
 *   identity tuple as `identity.FeatureRef`, and
 *   `outputRefToFeatureRef()` is the explicit bridge. `outputRevision` and
 *   output body kind are production facts, not feature identity.
 * - `FeatureInstancePath` uses `identity.FeatureInstanceId` values only for
 *   identity. `instanceIndex`, `instanceName`, `skipped` and
 *   `creationOrdinal` live in `metadata` and may change under reorder, count
 *   changes or skip without transferring identity.
 * - `HistoryRow.rowId` is an opaque, document-scoped name (branded `RowId`),
 *   never a tree index, array position or `FeatureTreeEntry.id`.
 *
 * # Invariants
 *
 * - A history row has exactly one semantic `historyPosition`; positions may
 *   change under reorder while `rowId`, `featureInstanceId` and output refs
 *   stay put. Producers must precede consumers.
 * - The five effective statuses are `active`, `pending`, `faulted`,
 *   `suppressed` and `rollback-clipped`, with display precedence
 *   `rollback-clipped > suppressed > faulted > pending > active`. Inner state
 *   is retained when an outer state wins (for example a suppressed row keeps
 *   its fault diagnostics).
 * - Non-active rows may not expose `valid` output; last-healthy revisions are
 *   never current.
 * - Every input edge must resolve to an existing source row and an existing
 *   source output port. `expectedKind`/`expectedOutputRevision` are exact pins
 *   against that source output. A consumer that stays `active` may not consume
 *   a non-active source row or a non-valid source output; non-active consumers
 *   may retain the edge for repair/replay but can never expose valid output.
 *   Optional inputs are explicit (`optional: true`); there is no implicit
 *   default and no revalidation shortcut in this pure contract.
 * - Rows with identity semantics (`feature`/`directEdit`/`mateConnector`/
 *   `compositePart`) require a persistent `featureInstanceId`; `feature` rows
 *   also require a definition; every output is owned by the row's
 *   `featureInstanceId`, and instance paths must agree when both are present.
 * - `RowId` values that collide with `Object.prototype` (`__proto__`,
 *   `constructor`, `prototype`) are invalid identities; position maps are
 *   null-prototype own-key lookups.
 * - `OutputRef.scope` is strict and recursive: either same-document
 *   inheritance (`documentRef` only) or a fully pinned workspace/version/
 *   config scope. Unknown and legacy storage fields fail closed at every
 *   level; cross-document consumption requires the pinned form.
 * - Count growth can never mint a `FeatureInstanceId` in this contract: only
 *   the MS naming service may allocate IDs, so growing an instance list fails
 *   closed with `identity-allocation-required`.
 */

import {
  type BodyKind,
  type FeatureVersionPin,
  parseFeatureVersionPin,
} from './feature.js';
import {
  type FeatureInstanceId,
  isOpaquePersistentId,
} from './identity.js';
import {
  isUnpinnedPersistentRef,
  parseStrictUnpinnedRefScope,
  type UnpinnedFeatureRef,
  type UnpinnedRefScope,
  UnpinnedRefScopeContractError,
} from './unpinned-identity.js';
import { stableStringifyJson } from './canonical-json.js';
import {
  diagnostic,
  type QueryDiagnostic,
} from './query.js';
import {
  formatOutputRevisionWire,
  HistoryContractError,
  type HistoryContractErrorCode,
  isOutputRevision,
  OUTPUT_REVISION_MAX,
  type OutputRevision,
  parseOutputRevision,
  parseOutputRevisionWire,
} from './output-revision.js';

/**
 * F-01 revision primitives and the contract error now live in the
 * dependency-free `output-revision.ts` leaf so `query.ts` can consume them
 * without importing this module (which imports `query.ts`). They are
 * re-exported here unchanged to keep the package/modeling export surface
 * stable.
 *
 * The type-only re-export keeps `output-revision.ts` in the modeling freeze
 * graph. Runtime symbols are re-exported through local bindings: a non-type
 * `export ... from` would make this module a lint barrel and flag all 18
 * existing importers (`@itwin/no-internal-barrel-imports`).
 */
export type {
  HistoryContractErrorCode,
  OutputRevision,
} from './output-revision.js';

export {
  formatOutputRevisionWire,
  HistoryContractError,
  isOutputRevision,
  OUTPUT_REVISION_MAX,
  parseOutputRevision,
  parseOutputRevisionWire,
};

// =============================================================================
// Contract version / vocabulary
// =============================================================================

/**
 * Additive contract slice version; bump with any incompatible shape change.
 *
 * Decision record (T1-S): this repair pass did not change the HistoryRow v1
 * shape and therefore does not bump the version. In particular an empty
 * `instancePath` (`{segments:[]}`) remains a distinct explicit value from an
 * absent `instancePath`; the adapters that cannot carry it fail closed. Any
 * future "empty === absent" normalization or HistoryRow v2 is an owner/ARB
 * format decision, not something this validator silently applies.
 */
export const HISTORY_CONTRACT_VERSION = 'map-history-contract/1';

/** Logical output body kinds; the same vocabulary as `feature.BodyKind`. */
export const OUTPUT_REF_KINDS: readonly BodyKind[] = Object.freeze([
  'solid',
  'sheet',
  'wire',
  'curve',
  'point',
  'plane',
  'mateConnector',
  'composite',
]);

/** ADR-MAP-08 §2.4 row families. */
export const HISTORY_ROW_KINDS = Object.freeze([
  'feature',
  'sketch',
  'plane',
  'variable',
  'queryVariable',
  'compositePart',
  'derived',
  'mateConnector',
  'directEdit',
] as const);

export type HistoryRowType = (typeof HISTORY_ROW_KINDS)[number];

/** Five effective row states (ADR-MAP-08 §2.3). */
export const HISTORY_ROW_STATUSES = Object.freeze([
  'active',
  'pending',
  'faulted',
  'suppressed',
  'rollback-clipped',
] as const);

export type HistoryRowStatus = (typeof HISTORY_ROW_STATUSES)[number];

export const FEATURE_INSTANCE_ORIGINS = Object.freeze([
  'pattern',
  'mirror',
  'derived',
] as const);

export type FeatureInstanceOrigin = (typeof FEATURE_INSTANCE_ORIGINS)[number];

export const OUTPUT_VALIDITIES = Object.freeze([
  'valid',
  'stale',
  'faulted',
  'suppressed',
  'rollback-clipped',
] as const);

export type OutputValidity = (typeof OUTPUT_VALIDITIES)[number];

export type HistoryFaultCause =
  | 'reference'
  | 'evaluation'
  | 'writeback'
  | 'upstream-blocked';

// =============================================================================
// Opaque row id
// =============================================================================

declare const rowIdBrand: unique symbol;

/**
 * Opaque, document-scoped history row name. Never derived from
 * `historyPosition`, an array index, a tree entry id or `ECInstanceId`.
 */
export type RowId = string & { readonly [rowIdBrand]: 'RowId' };

// =============================================================================
// Output revision mapping (F-01 primitives live in `output-revision.ts`)
// =============================================================================

/**
 * Map a canonical revision failure onto a caller's field-level error code
 * while keeping the canonical value-domain check in one place.
 */
function expectOutputRevision(
  value: unknown,
  path: string,
  code: HistoryContractErrorCode,
): OutputRevision {
  try {
    return parseOutputRevision(value, path);
  } catch (error) {
    if (error instanceof HistoryContractError) {
      throw new HistoryContractError(code, error.path, error.message);
    }
    throw error;
  }
}

// =============================================================================
// FeatureInstancePath
// =============================================================================

/**
 * Non-identity instance metadata. Every field may change under reorder, count
 * change or skip; no validator may turn these into identity.
 */
export interface FeatureInstanceMetadata {
  readonly instanceIndex?: number;
  readonly instanceName?: string;
  readonly skipped?: boolean;
  readonly creationOrdinal?: number;
}

/** One persisted instance identity on a pattern/mirror/Derived path. */
export interface FeatureInstancePathSegment {
  readonly featureInstanceId: FeatureInstanceId;
  readonly origin: FeatureInstanceOrigin;
  /** Seed/source instance identity, when the instance derives from one. */
  readonly originFeatureInstanceId?: FeatureInstanceId;
  /** Internal GeometryOp lineage; not a public modeling API id. */
  readonly originGeometryOpId?: string;
  /** Explicitly non-identity metadata. */
  readonly metadata?: FeatureInstanceMetadata;
}

/** Ordered instance identities from the outermost instance to the leaf. */
export interface FeatureInstancePath {
  readonly segments: readonly FeatureInstancePathSegment[];
}

// =============================================================================
// OutputRef
// =============================================================================

/**
 * Revision-pinned logical output reference (ADR-MAP-03 §2.2/§2.3).
 *
 * `featureId` is the persistent `FeatureInstanceId`, not a legacy feature-tree
 * id. `outputRevision` is a positive, monotonically increasing revision of the
 * same logical output; it never changes the feature/port identity.
 *
 * `scope` is either same-document inheritance (`documentRef` only) or fully
 * pinned (`documentRef` + `workspaceRef` + `versionRef` + explicit
 * `configContext`). Partial scopes are rejected; use
 * `outputRefScopeMode()`/`assertOutputRefScopeForConsumption()` to make the
 * cross-document pinning requirement explicit.
 */
export interface OutputRef {
  readonly scope: UnpinnedRefScope;
  readonly featureId: FeatureInstanceId;
  readonly portId: string;
  /** Canonical branded revision; wire strings are converted at the boundary. */
  readonly outputRevision: OutputRevision;
  readonly kind: BodyKind;
  readonly bodySetId?: string;
  readonly instancePath?: FeatureInstancePath;
}

// =============================================================================
// History row
// =============================================================================

export interface HistoryRowDefinitionRef {
  readonly interfaceId: string;
  readonly version: FeatureVersionPin;
}

/** Declared consumer edge: producer row/port -> this row input. */
export interface HistoryRowInputRef {
  readonly inputId: string;
  readonly sourceRowId: RowId;
  readonly portId: string;
  /**
   * Explicitly declares that the consumer can evaluate without this input.
   * There is no implicit default: an absent input is required, and an active
   * consumer still fails closed when an optional input's source is not usable
   * because this contract cannot revalidate the consumer without it.
   */
  readonly optional?: boolean;
  /** Exact producer revision pin; omitted means same ordered evaluation. */
  readonly expectedOutputRevision?: OutputRevision;
  readonly expectedKind?: BodyKind;
  /** Persistent instance path when consuming a pattern/mirror/Derived output. */
  readonly sourceInstancePath?: FeatureInstancePath;
}

/** One feature-owned port output plus its current validity. */
export interface HistoryRowOutputRef {
  readonly portId: string;
  readonly output: OutputRef;
  readonly validity: OutputValidity;
  /** Display-only last healthy revision; never consumable as current. */
  readonly lastHealthyOutputRevision?: OutputRevision;
}

export interface HistoryRowSuppressionState {
  readonly cause: 'user' | 'cascade';
  readonly reason?: string;
  /** Required for cascade suppression; forbidden for a user suppression. */
  readonly causedByRowId?: RowId;
}

export interface HistoryRowRollbackState {
  readonly clipped: boolean;
  /** Required when clipped; forbidden otherwise. */
  readonly cursorRevision?: OutputRevision;
}

export interface HistoryRowFaultState {
  readonly code: string;
  readonly cause: HistoryFaultCause;
  readonly failedRevision: OutputRevision;
  readonly diagnostics: readonly QueryDiagnostic[];
  /** Display-only last healthy revision; never consumable as current. */
  readonly lastHealthyOutputRevision?: OutputRevision;
  readonly releaseBlocked: true;
}

export interface HistoryRowPendingState {
  readonly sinceRevision: OutputRevision;
  readonly reason?: string;
  readonly dirtyRowIds?: readonly RowId[];
}

/**
 * Canonical ordered-history row. `status` must equal the effective status
 * derived from `rollback` / `suppression` / `fault` / `pending`; inner state is
 * retained when an outer state wins.
 */
export interface HistoryRow {
  readonly rowId: RowId;
  readonly historyPosition: number;
  readonly rowKind: HistoryRowType;
  readonly status: HistoryRowStatus;
  readonly featureInstanceId?: FeatureInstanceId;
  readonly definition?: HistoryRowDefinitionRef;
  readonly instancePath?: FeatureInstancePath;
  readonly inputs: readonly HistoryRowInputRef[];
  readonly outputs: readonly HistoryRowOutputRef[];
  readonly suppression: HistoryRowSuppressionState | null;
  readonly rollback: HistoryRowRollbackState;
  readonly fault?: HistoryRowFaultState;
  readonly pending?: HistoryRowPendingState;
}

// =============================================================================
// Result shapes
// =============================================================================

export interface OutputRefValidationResult {
  ok: boolean;
  code: HistoryContractErrorCode | null;
  diagnostics: QueryDiagnostic[];
  ref?: OutputRef;
}

export interface HistoryRowValidationResult {
  ok: boolean;
  code: HistoryContractErrorCode | null;
  diagnostics: QueryDiagnostic[];
  row?: HistoryRow;
}

export interface HistoryRowsValidationResult {
  ok: boolean;
  code: HistoryContractErrorCode | null;
  diagnostics: QueryDiagnostic[];
  rows: HistoryRow[];
  order: RowId[];
  historyPositions: Record<string, number>;
}

export interface HistoryReorderResult {
  ok: boolean;
  code: HistoryContractErrorCode | null;
  diagnostics: QueryDiagnostic[];
  /** Original rows when rejected; reordered rows when accepted. */
  rows: HistoryRow[];
  order: RowId[];
  historyPositions: Record<string, number>;
  rowId?: RowId;
  oldHistoryPosition?: number;
  newHistoryPosition?: number;
}

export interface FeatureInstancePathValidationResult {
  ok: boolean;
  code: HistoryContractErrorCode | null;
  diagnostics: QueryDiagnostic[];
  path?: FeatureInstancePath;
}

export interface FeatureInstancePathListResult {
  ok: boolean;
  code: HistoryContractErrorCode | null;
  diagnostics: QueryDiagnostic[];
  /** Original paths when rejected. */
  paths: FeatureInstancePath[];
}

// =============================================================================
// Validation primitives
// =============================================================================

const LEGACY_IDENTITY_FIELDS = new Set([
  'ecinstanceid',
  'elementid',
  'bodykey',
  'nodeid',
  'localid',
  'legacyid',
  'treeid',
  'featuretreeid',
  'featuretreeentryid',
  'id',
  'index',
  'area',
  'areaindex',
  'arearank',
  'regionindex',
  'ordinal',
  'creationordinal',
  'instanceindex',
  'centroid',
  'nearest',
  'coordinates',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  if (value === Object.prototype) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isOpaqueId(value: unknown): value is string {
  return isOpaquePersistentId(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isBodyKind(value: unknown): value is BodyKind {
  return (OUTPUT_REF_KINDS as readonly string[]).includes(value as string);
}

function legacySuffix(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    LEGACY_IDENTITY_FIELDS.has(lower) ||
    lower.includes('ecinstance') ||
    lower.endsWith('bodykey') ||
    lower.endsWith('nodeid') ||
    lower.endsWith('index') ||
    lower.endsWith('ordinal')
  );
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: HistoryContractErrorCode,
  legacyCode: HistoryContractErrorCode = code,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    if (legacySuffix(key)) {
      throw new HistoryContractError(
        legacyCode,
        `${path}.${key}`,
        `Legacy storage/positional identity field "${key}" is not allowed`,
      );
    }
    throw new HistoryContractError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

/**
 * Copy only own enumerable **data** properties into a null-prototype record.
 * An inherited `Object.prototype` value must never satisfy a required field
 * (`featureId`, `portId`, `code`, ...) or be copied into a parsed OutputRef,
 * and an own accessor is rejected instead of being invoked during validation.
 */
function expectRecord(
  value: unknown,
  path: string,
  code: HistoryContractErrorCode = 'history/invalid-row',
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistoryContractError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistoryContractError(
        code,
        `${path}.${key}`,
        'Contract fields must be own enumerable data properties',
      );
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

/**
 * Deep own-data copy for a validated parser result. Every returned scope,
 * instance path and nested record becomes null-prototype, so reading an
 * absent optional field can never resolve to an `Object.prototype` value, and
 * callers never receive a parser input object by reference.
 */
function ownDataCopy(
  value: unknown,
  path: string,
  code: HistoryContractErrorCode,
): unknown {
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (let index = 0; index < value.length; index++) {
      if (!(index in value) || value[index] === undefined) {
        throw new HistoryContractError(
          code,
          `${path}[${index}]`,
          'Sparse or undefined array items are not canonical JSON',
        );
      }
      items.push(ownDataCopy(value[index], `${path}[${index}]`, code));
    }
    return items;
  }
  if (isRecord(value)) {
    if (!isPlainObject(value)) {
      throw new HistoryContractError(code, path, 'Expected a plain object');
    }
    const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
        throw new HistoryContractError(
          code,
          `${path}.${key}`,
          'Contract fields must be own enumerable data properties',
        );
      }
      normalized[key] = ownDataCopy(descriptor.value, `${path}.${key}`, code);
    }
    return normalized;
  }
  return value;
}

/**
 * Dense-array check. A sparse hole or explicit `undefined` item is not
 * canonical JSON; it would otherwise be skipped by `Array.prototype.map` and
 * surface later as a `TypeError` or a silently shortened list. Fail closed
 * with the caller's structured history error instead.
 */
function expectArray(
  value: unknown,
  path: string,
  code: HistoryContractErrorCode = 'history/invalid-row',
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistoryContractError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistoryContractError(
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
  code: HistoryContractErrorCode = 'history/invalid-row',
): string {
  if (!isNonEmptyString(value)) {
    throw new HistoryContractError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function expectOpaqueId(
  value: unknown,
  path: string,
  code: HistoryContractErrorCode = 'history/invalid-row',
): string {
  if (!isOpaqueId(value)) {
    throw new HistoryContractError(
      code,
      path,
      'Expected a non-empty opaque ID; numeric/positional local IDs are not identity',
    );
  }
  return value;
}

function expectPositiveInteger(
  value: unknown,
  path: string,
  code: HistoryContractErrorCode = 'history/invalid-position',
): number {
  if (!isPositiveInteger(value)) {
    throw new HistoryContractError(code, path, 'Expected a positive integer');
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: HistoryContractErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new HistoryContractError(code, path, `Expected one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

function diagnosticOf(error: HistoryContractError): QueryDiagnostic {
  return diagnostic(error.code, error.message, error.path);
}

function failure<T extends { ok: boolean; code: HistoryContractErrorCode | null; diagnostics: QueryDiagnostic[] }>(
  base: T,
  error: unknown,
): T {
  if (error instanceof HistoryContractError) {
    return { ...base, ok: false, code: error.code, diagnostics: [diagnosticOf(error)] };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return { ...base, ok: false, code: 'history/invalid-row', diagnostics: [diagnostic('history/invalid-row', message)] };
}

// =============================================================================
// Row id helpers
// =============================================================================

/**
 * Keys that would collide with `Object.prototype` if a row id were used as a
 * plain-object key. Row ids are opaque names, but these three values are never
 * valid identities: they make position maps and prototype chains ambiguous.
 */
const RESERVED_ROW_IDS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeRowId(value: unknown): value is RowId {
  return isOpaqueId(value) && !RESERVED_ROW_IDS.has(value);
}

/** True only for an opaque, non-numeric row id that is safe as an own key. */
export function isRowId(value: unknown): value is RowId {
  return isSafeRowId(value);
}

/** Assert an opaque, prototype-safe row id; throws `HistoryContractError` otherwise. */
export function assertRowId(value: unknown, path = 'rowId'): asserts value is RowId {
  if (isOpaqueId(value) && RESERVED_ROW_IDS.has(value)) {
    throw new HistoryContractError(
      'history/invalid-row-id',
      path,
      `RowId "${value}" collides with Object.prototype and is not a valid identity`,
    );
  }
  expectOpaqueId(value, path, 'history/invalid-row-id');
}

// =============================================================================
// FeatureInstancePath validation / helpers
// =============================================================================

function parseFeatureInstanceMetadata(value: unknown, path: string): FeatureInstanceMetadata {
  const obj = expectRecord(value, path, 'instance-path/invalid');
  rejectUnknownKeys(
    obj,
    ['instanceIndex', 'instanceName', 'skipped', 'creationOrdinal'],
    path,
    'instance-path/unknown-key',
    'instance-path/invalid',
  );
  const metadata: {
    instanceIndex?: number;
    instanceName?: string;
    skipped?: boolean;
    creationOrdinal?: number;
  } = {};
  if (obj.instanceIndex !== undefined) {
    if (!isNonNegativeInteger(obj.instanceIndex)) {
      throw new HistoryContractError('instance-path/invalid', `${path}.instanceIndex`, 'instanceIndex must be a non-negative integer');
    }
    metadata.instanceIndex = obj.instanceIndex;
  }
  if (obj.instanceName !== undefined) {
    metadata.instanceName = expectNonEmptyString(obj.instanceName, `${path}.instanceName`, 'instance-path/invalid');
  }
  if (obj.skipped !== undefined) {
    if (typeof obj.skipped !== 'boolean') {
      throw new HistoryContractError('instance-path/invalid', `${path}.skipped`, 'skipped must be a boolean');
    }
    metadata.skipped = obj.skipped;
  }
  if (obj.creationOrdinal !== undefined) {
    if (!isNonNegativeInteger(obj.creationOrdinal)) {
      throw new HistoryContractError('instance-path/invalid', `${path}.creationOrdinal`, 'creationOrdinal must be a non-negative integer');
    }
    metadata.creationOrdinal = obj.creationOrdinal;
  }
  return metadata;
}

function parseFeatureInstancePathSegment(value: unknown, path: string): FeatureInstancePathSegment {
  const obj = expectRecord(value, path, 'instance-path/invalid');
  rejectUnknownKeys(
    obj,
    ['featureInstanceId', 'origin', 'originFeatureInstanceId', 'originGeometryOpId', 'metadata'],
    path,
    'instance-path/unknown-key',
    'instance-path/invalid',
  );
  const segment: {
    featureInstanceId: FeatureInstanceId;
    origin: FeatureInstanceOrigin;
    originFeatureInstanceId?: FeatureInstanceId;
    originGeometryOpId?: string;
    metadata?: FeatureInstanceMetadata;
  } = {
    featureInstanceId: expectOpaqueId(
      obj.featureInstanceId,
      `${path}.featureInstanceId`,
      'instance-path/invalid',
    ) as FeatureInstanceId,
    origin: expectEnum(obj.origin, FEATURE_INSTANCE_ORIGINS, `${path}.origin`, 'instance-path/invalid'),
  };
  if (obj.originFeatureInstanceId !== undefined) {
    segment.originFeatureInstanceId = expectOpaqueId(
      obj.originFeatureInstanceId,
      `${path}.originFeatureInstanceId`,
      'instance-path/invalid',
    ) as FeatureInstanceId;
  }
  if (obj.originGeometryOpId !== undefined) {
    segment.originGeometryOpId = expectNonEmptyString(
      obj.originGeometryOpId,
      `${path}.originGeometryOpId`,
      'instance-path/invalid',
    );
  }
  if (obj.metadata !== undefined) {
    segment.metadata = parseFeatureInstanceMetadata(obj.metadata, `${path}.metadata`);
  }
  return segment;
}

/**
 * Strictly parse a persistent instance path. Metadata never becomes identity.
 *
 * An empty segment list is structurally valid and distinct from an absent path;
 * call sites that require a concrete instance projection (for example the
 * metadata adapter) fail closed explicitly. See the HISTORY_CONTRACT_VERSION
 * decision record: T1-S did not normalize this semantic or bump the version.
 */
export function parseFeatureInstancePath(value: unknown, path = 'instancePath'): FeatureInstancePath {
  const obj = expectRecord(value, path, 'instance-path/invalid');
  rejectUnknownKeys(obj, ['segments'], path, 'instance-path/unknown-key', 'instance-path/invalid');
  const raw = expectArray(obj.segments, `${path}.segments`, 'instance-path/invalid');
  const segments = raw.map((segment, index) =>
    parseFeatureInstancePathSegment(segment, `${path}.segments[${index}]`));
  const seen = new Set<string>();
  for (const [index, segment] of segments.entries()) {
    if (seen.has(segment.featureInstanceId)) {
      throw new HistoryContractError(
        'instance-path/duplicate-id',
        `${path}.segments[${index}].featureInstanceId`,
        `Duplicate FeatureInstanceId ${segment.featureInstanceId} in one path`,
      );
    }
    seen.add(segment.featureInstanceId);
  }
  return { segments };
}

export function isFeatureInstancePath(value: unknown): value is FeatureInstancePath {
  try {
    parseFeatureInstancePath(value);
    return true;
  } catch {
    return false;
  }
}

/** Identity components only: metadata is excluded by construction. */
export function featureInstancePathIdentityIds(path: FeatureInstancePath): readonly FeatureInstanceId[] {
  return path.segments.map((segment) => segment.featureInstanceId);
}

/**
 * Deterministic identity key for a flat ordered `FeatureInstanceId` list.
 *
 * This is the single F-05 canonical key and the same algorithm used by
 * `featureInstancePathIdentityKey`; metadata's flat `featurePath` projection
 * must use this function rather than a second digest. IDs must be opaque and
 * unique: positional/numeric ids and duplicate identities fail closed.
 */
export function featurePathIdentityKey(
  featurePath: readonly FeatureInstanceId[],
  path = 'featurePath',
): string {
  if (!Array.isArray(featurePath) || featurePath.length === 0) {
    throw new HistoryContractError(
      'instance-path/invalid',
      path,
      'A feature path requires a non-empty array of FeatureInstanceIds',
    );
  }
  const seen = new Set<string>();
  for (const [index, featureInstanceId] of featurePath.entries()) {
    if (!isOpaqueId(featureInstanceId)) {
      throw new HistoryContractError(
        'instance-path/invalid',
        `${path}[${index}]`,
        'FeatureInstanceId path entries must be opaque persistent IDs (no indexes)',
      );
    }
    if (seen.has(featureInstanceId)) {
      throw new HistoryContractError(
        'instance-path/duplicate-id',
        `${path}[${index}]`,
        `Duplicate FeatureInstanceId ${featureInstanceId} in one path`,
      );
    }
    seen.add(featureInstanceId);
  }
  return stableStringifyJson(featurePath);
}

/**
 * Deterministic identity key for comparison/tests. It is derived from the
 * persistent instance ids only; it is not itself an allocated ID. Delegates to
 * `featurePathIdentityKey` so rich and flat paths share one key algorithm.
 *
 * An empty rich path (`{segments:[]}`) remains structurally valid and distinct
 * from an absent path (see `HISTORY_CONTRACT_VERSION`), so its key stays the
 * canonical empty-list text rather than failing the non-empty flat-path rule.
 */
export function featureInstancePathIdentityKey(path: FeatureInstancePath): string {
  const ids = featureInstancePathIdentityIds(path);
  if (ids.length === 0) return stableStringifyJson(ids);
  return featurePathIdentityKey(ids, 'instancePath.segments');
}

/** Metadata-only mutation. The identity key is unchanged by construction. */
export function withFeatureInstanceMetadata(
  path: FeatureInstancePath,
  metadata: FeatureInstanceMetadata,
  segmentIndex = path.segments.length - 1,
): FeatureInstancePath {
  if (!isNonNegativeInteger(segmentIndex) || segmentIndex >= path.segments.length) {
    throw new HistoryContractError('instance-path/invalid-index', 'segmentIndex', 'Metadata target segment does not exist');
  }
  const validated = parseFeatureInstanceMetadata(metadata, 'metadata');
  return {
    segments: path.segments.map((segment, index) =>
      index === segmentIndex
        ? { ...segment, metadata: { ...segment.metadata, ...validated } }
        : segment),
  };
}

/** Set/toggle the non-identity `skipped` flag on a path segment. */
export function setFeatureInstanceSkipped(
  path: FeatureInstancePath,
  skipped: boolean,
  segmentIndex = path.segments.length - 1,
): FeatureInstancePath {
  return withFeatureInstanceMetadata(path, { skipped }, segmentIndex);
}

function reindexPatternInstanceMetadata(paths: readonly FeatureInstancePath[]): FeatureInstancePath[] {
  return paths.map((path, index) => {
    if (path.segments.length === 0) return path;
    return {
      segments: path.segments.map((segment, segmentIndex) =>
        segmentIndex === path.segments.length - 1
          ? { ...segment, metadata: { ...segment.metadata, instanceIndex: index + 1 } }
          : segment),
    };
  });
}

/**
 * Reorder pattern/mirror instance paths. Only array order and non-identity
 * metadata change; every `FeatureInstanceId` stays with its path.
 */
export function reorderFeatureInstancePaths(
  paths: readonly FeatureInstancePath[],
  fromIndex: number,
  toPosition: number,
): FeatureInstancePathListResult {
  if (!Array.isArray(paths)) {
    return {
      ok: false,
      code: 'instance-path/invalid',
      diagnostics: [diagnostic('instance-path/invalid', 'paths must be an array')],
      paths: [],
    };
  }
  const base: FeatureInstancePathListResult = {
    ok: false,
    code: null,
    diagnostics: [],
    paths: [...paths],
  };
  if (!isNonNegativeInteger(fromIndex) || fromIndex >= paths.length) {
    return { ...base, code: 'instance-path/invalid-index', diagnostics: [diagnostic('instance-path/invalid-index', 'fromIndex is out of range')] };
  }
  if (!isPositiveInteger(toPosition) || toPosition > paths.length) {
    return { ...base, code: 'instance-path/invalid-index', diagnostics: [diagnostic('instance-path/invalid-index', 'toPosition is out of range')] };
  }
  try {
    const seen = new Set<string>();
    for (const [index, path] of paths.entries()) {
      const parsed = parseFeatureInstancePath(path, `paths[${index}]`);
      if (parsed.segments.length === 0) {
        throw new HistoryContractError('instance-path/invalid', `paths[${index}]`, 'Pattern instance paths require at least one segment');
      }
      const key = featureInstancePathIdentityKey(parsed);
      if (seen.has(key)) {
        throw new HistoryContractError(
          'instance-path/duplicate-id',
          `paths[${index}]`,
          'Two pattern instances carry the same FeatureInstanceId path',
        );
      }
      seen.add(key);
    }
  } catch (error) {
    return failure(base, error);
  }
  const next = [...paths];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toPosition - 1, 0, moved);
  return { ok: true, code: null, diagnostics: [], paths: reindexPatternInstanceMetadata(next) };
}

/**
 * Change the instance count without minting identity. Shrinking drops trailing
 * instances; growing fails closed because only the MS naming service may
 * allocate a `FeatureInstanceId`.
 */
export function resizeFeatureInstancePaths(
  paths: readonly FeatureInstancePath[],
  count: number,
): FeatureInstancePathListResult {
  if (!Array.isArray(paths)) {
    return {
      ok: false,
      code: 'instance-path/invalid',
      diagnostics: [diagnostic('instance-path/invalid', 'paths must be an array')],
      paths: [],
    };
  }
  const base: FeatureInstancePathListResult = {
    ok: false,
    code: null,
    diagnostics: [],
    paths: [...paths],
  };
  if (!isNonNegativeInteger(count)) {
    return { ...base, code: 'instance-path/invalid-index', diagnostics: [diagnostic('instance-path/invalid-index', 'count must be a non-negative integer')] };
  }
  if (count > paths.length) {
    return {
      ...base,
      code: 'instance-path/identity-allocation-required',
      diagnostics: [
        diagnostic(
          'instance-path/identity-allocation-required',
          'Growing an instance list requires MS naming-service allocation; identity cannot be derived from an index',
        ),
      ],
    };
  }
  try {
    const seen = new Set<string>();
    for (const [index, path] of paths.entries()) {
      const parsed = parseFeatureInstancePath(path, `paths[${index}]`);
      if (parsed.segments.length === 0) {
        throw new HistoryContractError('instance-path/invalid', `paths[${index}]`, 'Pattern instance paths require at least one segment');
      }
      const key = featureInstancePathIdentityKey(parsed);
      if (seen.has(key)) {
        throw new HistoryContractError(
          'instance-path/duplicate-id',
          `paths[${index}]`,
          'Two pattern instances carry the same FeatureInstanceId path',
        );
      }
      seen.add(key);
    }
  } catch (error) {
    return failure(base, error);
  }
  // Shrinking drops trailing instances but still refreshes display metadata so
  // instanceIndex stays 1..count and never leaks the pre-shrink ordinal.
  return {
    ok: true,
    code: null,
    diagnostics: [],
    paths: reindexPatternInstanceMetadata(paths.slice(0, count)),
  };
}

// =============================================================================
// OutputRef validation / identity bridge
// =============================================================================

const OUTPUT_REF_KEYS = [
  'scope',
  'featureId',
  'portId',
  'outputRevision',
  'kind',
  'bodySetId',
  'instancePath',
] as const;

/**
 * `OutputRef.scope` uses the shared strict scope parser
 * (`identity.parseStrictRefScope`), mapped onto this contract's error codes.
 * The parser is the single implementation for both OutputRef and
 * ReferenceTarget boundaries; it rejects unknown/legacy keys at every level,
 * partial scopes, unpinned version refs and malformed config contexts.
 */
function parseOutputRefScope(value: unknown, path: string): UnpinnedRefScope {
  try {
    return parseStrictUnpinnedRefScope(value, path);
  } catch (error) {
    if (error instanceof UnpinnedRefScopeContractError) {
      const code: HistoryContractErrorCode =
        error.reason === 'legacy-field' ? 'output/legacy-identity-field' : 'output/invalid-scope';
      throw new HistoryContractError(code, error.path, error.message);
    }
    throw error;
  }
}

/** Same-document inheritance (`documentRef` only) vs fully pinned scope. */
export type OutputRefScopeMode = 'same-document' | 'pinned';

/**
 * Classify a validated `OutputRef.scope`. Partial scopes are rejected by
 * `parseOutputRefScope`, so this only distinguishes inheritance from pinning.
 */
export function outputRefScopeMode(scope: UnpinnedRefScope): OutputRefScopeMode {
  return scope.workspaceRef !== undefined &&
    scope.versionRef !== undefined &&
    scope.configContext !== undefined
    ? 'pinned'
    : 'same-document';
}

export interface OutputRefScopeConsumptionOptions {
  /** Cross-document consumption requires a fully pinned scope. */
  readonly crossDocument?: boolean;
}

/**
 * Assert a scope is legal for the intended consumption. Same-document
 * inheritance is allowed locally; cross-document references must pin
 * workspace + version + explicit config (ADR-MAP-03).
 */
export function assertOutputRefScopeForConsumption(
  value: unknown,
  options: OutputRefScopeConsumptionOptions = {},
  path = 'scope',
): UnpinnedRefScope {
  const scope = parseOutputRefScope(value, path);
  if (options.crossDocument === true && outputRefScopeMode(scope) !== 'pinned') {
    throw new HistoryContractError(
      'output/unpinned-scope',
      path,
      'Cross-document consumption requires workspaceRef, a pinned versionRef and an explicit configContext',
    );
  }
  return scope;
}

/** Strictly parse a revision-pinned logical output reference. */
export function parseOutputRef(value: unknown, path = 'outputRef'): OutputRef {
  const obj = expectRecord(value, path, 'output/invalid-ref');
  rejectUnknownKeys(obj, OUTPUT_REF_KEYS, path, 'output/unknown-key', 'output/legacy-identity-field');

  const scope = parseOutputRefScope(obj.scope, `${path}.scope`);
  const featureId = expectOpaqueId(obj.featureId, `${path}.featureId`, 'output/invalid-ref') as FeatureInstanceId;
  const portId = expectNonEmptyString(obj.portId, `${path}.portId`, 'output/invalid-ref');
  const outputRevision = parseOutputRevision(obj.outputRevision, `${path}.outputRevision`);
  if (!isBodyKind(obj.kind)) {
    throw new HistoryContractError('output/invalid-kind', `${path}.kind`, 'Unknown output body kind');
  }
  const bodySetId = obj.bodySetId === undefined
    ? undefined
    : expectNonEmptyString(obj.bodySetId, `${path}.bodySetId`, 'output/invalid-ref');
  const instancePath = obj.instancePath === undefined
    ? undefined
    : parseFeatureInstancePath(obj.instancePath, `${path}.instancePath`);

  return ownDataCopy({
    scope,
    featureId,
    portId,
    outputRevision,
    kind: obj.kind,
    ...(bodySetId === undefined ? {} : { bodySetId }),
    ...(instancePath === undefined ? {} : { instancePath }),
  }, path, 'output/invalid-ref') as OutputRef;
}

export function isOutputRef(value: unknown): value is OutputRef {
  try {
    parseOutputRef(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Project the feature/port identity of an output into the canonical
 * `identity.FeatureRef` (the frozen 14-kind `PersistentRef` union).
 */
export function outputRefToFeatureRef(ref: OutputRef): UnpinnedFeatureRef {
  return {
    kind: 'feature',
    scope: ref.scope,
    featureInstanceId: ref.featureId,
    portId: ref.portId,
  };
}

export interface OutputRefPin {
  readonly outputRevision: OutputRevision;
  readonly kind: BodyKind;
  readonly bodySetId?: string;
  readonly instancePath?: FeatureInstancePath;
}

/**
 * Pin a revision/output kind onto an existing feature/port identity. The
 * feature ref must already be a valid canonical identity reference.
 */
export function outputRefFromFeatureRef(ref: UnpinnedFeatureRef, pin: OutputRefPin): OutputRef {
  if (!isUnpinnedPersistentRef(ref) || ref.kind !== 'feature' || !isNonEmptyString(ref.portId)) {
    throw new HistoryContractError(
      'output/invalid-ref',
      'featureRef',
      'A FeatureRef with a portId is required to pin an output revision',
    );
  }
  return parseOutputRef({
    scope: ref.scope,
    featureId: ref.featureInstanceId,
    portId: ref.portId,
    outputRevision: pin.outputRevision,
    kind: pin.kind,
    ...(pin.bodySetId === undefined ? {} : { bodySetId: pin.bodySetId }),
    ...(pin.instancePath === undefined ? {} : { instancePath: pin.instancePath }),
  });
}

/** True when a feature ref names the same scope/feature/port as an output. */
export function featureRefMatchesOutputRef(ref: UnpinnedFeatureRef, output: OutputRef): boolean {
  return (
    ref.kind === 'feature' &&
    ref.featureInstanceId === output.featureId &&
    ref.portId === output.portId &&
    stableStringifyJson(ref.scope) === stableStringifyJson(output.scope)
  );
}

/** Result-oriented wrapper for `parseOutputRef`. */
export function validateCanonicalOutputRef(value: unknown, path = 'outputRef'): OutputRefValidationResult {
  const base: OutputRefValidationResult = { ok: false, code: null, diagnostics: [] };
  try {
    const ref = parseOutputRef(value, path);
    return { ok: true, code: null, diagnostics: [], ref };
  } catch (error) {
    return failure(base, error);
  }
}

// =============================================================================
// History row validation
// =============================================================================

const HISTORY_ROW_KEYS = [
  'rowId',
  'historyPosition',
  'rowKind',
  'status',
  'featureInstanceId',
  'definition',
  'instancePath',
  'inputs',
  'outputs',
  'suppression',
  'rollback',
  'fault',
  'pending',
] as const;

const INPUT_KEYS = [
  'inputId',
  'sourceRowId',
  'portId',
  'optional',
  'expectedOutputRevision',
  'expectedKind',
  'sourceInstancePath',
] as const;

const OUTPUT_KEYS = [
  'portId',
  'output',
  'validity',
  'lastHealthyOutputRevision',
] as const;

/** Row families whose semantics require a persistent FeatureInstanceId. */
const FEATURE_INSTANCE_ROW_KINDS: ReadonlySet<HistoryRowType> = new Set<HistoryRowType>([
  'feature',
  'directEdit',
  'mateConnector',
  'compositePart',
]);

const SUPPRESSION_KEYS = ['cause', 'reason', 'causedByRowId'] as const;
const ROLLBACK_KEYS = ['clipped', 'cursorRevision'] as const;
const FAULT_KEYS = [
  'code',
  'cause',
  'failedRevision',
  'diagnostics',
  'lastHealthyOutputRevision',
  'releaseBlocked',
] as const;
const PENDING_KEYS = ['sinceRevision', 'reason', 'dirtyRowIds'] as const;

function parseRowId(value: unknown, path: string): RowId {
  if (isOpaqueId(value) && RESERVED_ROW_IDS.has(value)) {
    throw new HistoryContractError(
      'history/invalid-row-id',
      path,
      `RowId "${value}" collides with Object.prototype and is not a valid identity`,
    );
  }
  return expectOpaqueId(value, path, 'history/invalid-row-id') as RowId;
}

function parseDiagnosticEntry(value: unknown, path: string): QueryDiagnostic {
  const obj = expectRecord(value, path, 'history/invalid-fault');
  rejectUnknownKeys(
    obj,
    ['code', 'severity', 'message', 'path', 'details'],
    path,
    'history/invalid-fault',
    'history/invalid-fault',
  );
  const result: {
    code: string;
    severity?: 'error' | 'warning' | 'info';
    message?: string;
    path?: string;
    details?: Record<string, unknown>;
  } = {
    code: expectNonEmptyString(obj.code, `${path}.code`, 'history/invalid-fault'),
  };
  if (obj.severity !== undefined) {
    result.severity = expectEnum(obj.severity, ['error', 'warning', 'info'], `${path}.severity`, 'history/invalid-fault');
  }
  if (obj.message !== undefined) {
    result.message = expectNonEmptyString(obj.message, `${path}.message`, 'history/invalid-fault');
  }
  if (obj.path !== undefined) {
    result.path = expectNonEmptyString(obj.path, `${path}.path`, 'history/invalid-fault');
  }
  if (obj.details !== undefined) {
    if (!isRecord(obj.details)) {
      throw new HistoryContractError('history/invalid-fault', `${path}.details`, 'details must be an object');
    }
    result.details = obj.details;
  }
  return result;
}

function parseHistoryInput(value: unknown, path: string): HistoryRowInputRef {
  const obj = expectRecord(value, path, 'history/invalid-input');
  rejectUnknownKeys(obj, INPUT_KEYS, path, 'history/invalid-input', 'history/invalid-input');
  const inputId = expectNonEmptyString(obj.inputId, `${path}.inputId`, 'history/invalid-input');
  const sourceRowId = parseRowId(obj.sourceRowId, `${path}.sourceRowId`);
  const portId = expectNonEmptyString(obj.portId, `${path}.portId`, 'history/invalid-input');
  let optional: boolean | undefined;
  if (obj.optional !== undefined) {
    if (typeof obj.optional !== 'boolean') {
      throw new HistoryContractError('history/invalid-input', `${path}.optional`, 'optional must be a boolean when present');
    }
    optional = obj.optional;
  }
  const expectedOutputRevision = obj.expectedOutputRevision === undefined
    ? undefined
    : expectOutputRevision(obj.expectedOutputRevision, `${path}.expectedOutputRevision`, 'history/invalid-input');
  const expectedKind = obj.expectedKind === undefined
    ? undefined
    : expectEnum(obj.expectedKind, OUTPUT_REF_KINDS, `${path}.expectedKind`, 'history/invalid-input');
  const sourceInstancePath = obj.sourceInstancePath === undefined
    ? undefined
    : parseFeatureInstancePath(obj.sourceInstancePath, `${path}.sourceInstancePath`);
  return {
    inputId,
    sourceRowId,
    portId,
    ...(optional === undefined ? {} : { optional }),
    ...(expectedOutputRevision === undefined ? {} : { expectedOutputRevision }),
    ...(expectedKind === undefined ? {} : { expectedKind }),
    ...(sourceInstancePath === undefined ? {} : { sourceInstancePath }),
  };
}

function parseHistoryOutput(value: unknown, path: string): HistoryRowOutputRef {
  const obj = expectRecord(value, path, 'history/invalid-output');
  rejectUnknownKeys(obj, OUTPUT_KEYS, path, 'history/invalid-output', 'history/invalid-output');
  const portId = expectNonEmptyString(obj.portId, `${path}.portId`, 'history/invalid-output');
  const output = parseOutputRef(obj.output, `${path}.output`);
  if (output.portId !== portId) {
    throw new HistoryContractError(
      'history/invalid-output',
      `${path}.portId`,
      'Declared portId must match output.portId',
    );
  }
  const validity = expectEnum(obj.validity, OUTPUT_VALIDITIES, `${path}.validity`, 'history/invalid-output');
  const lastHealthyOutputRevision = obj.lastHealthyOutputRevision === undefined
    ? undefined
    : expectOutputRevision(obj.lastHealthyOutputRevision, `${path}.lastHealthyOutputRevision`, 'history/invalid-output');
  if (lastHealthyOutputRevision !== undefined && lastHealthyOutputRevision >= output.outputRevision) {
    throw new HistoryContractError(
      'history/invalid-output',
      `${path}.lastHealthyOutputRevision`,
      'lastHealthyOutputRevision must precede the current outputRevision; the current revision is not a healthy fallback',
    );
  }
  return {
    portId,
    output,
    validity,
    ...(lastHealthyOutputRevision === undefined ? {} : { lastHealthyOutputRevision }),
  };
}

function parseSuppression(value: unknown, path: string): HistoryRowSuppressionState | null {
  if (value === null) return null;
  const obj = expectRecord(value, path, 'history/invalid-suppression');
  rejectUnknownKeys(obj, SUPPRESSION_KEYS, path, 'history/invalid-suppression', 'history/invalid-suppression');
  const cause = expectEnum(obj.cause, ['user', 'cascade'], `${path}.cause`, 'history/invalid-suppression');
  const reason = obj.reason === undefined
    ? undefined
    : expectNonEmptyString(obj.reason, `${path}.reason`, 'history/invalid-suppression');
  const causedByRowId = obj.causedByRowId === undefined
    ? undefined
    : parseRowId(obj.causedByRowId, `${path}.causedByRowId`);
  if (cause === 'cascade' && causedByRowId === undefined) {
    throw new HistoryContractError(
      'history/invalid-suppression',
      `${path}.causedByRowId`,
      'Cascade suppression requires the causing row',
    );
  }
  if (cause === 'user' && causedByRowId !== undefined) {
    throw new HistoryContractError(
      'history/invalid-suppression',
      `${path}.causedByRowId`,
      'A user suppression has no causing row',
    );
  }
  return {
    cause,
    ...(reason === undefined ? {} : { reason }),
    ...(causedByRowId === undefined ? {} : { causedByRowId }),
  };
}

function parseRollback(value: unknown, path: string): HistoryRowRollbackState {
  const obj = expectRecord(value, path, 'history/invalid-rollback');
  rejectUnknownKeys(obj, ROLLBACK_KEYS, path, 'history/invalid-rollback', 'history/invalid-rollback');
  if (typeof obj.clipped !== 'boolean') {
    throw new HistoryContractError('history/invalid-rollback', `${path}.clipped`, 'clipped must be a boolean');
  }
  if (obj.clipped) {
    return {
      clipped: true,
      cursorRevision: expectOutputRevision(obj.cursorRevision, `${path}.cursorRevision`, 'history/invalid-rollback'),
    };
  }
  if (obj.cursorRevision !== undefined) {
    throw new HistoryContractError(
      'history/invalid-rollback',
      `${path}.cursorRevision`,
      'cursorRevision is only valid when clipped=true',
    );
  }
  return { clipped: false };
}

function parseFault(value: unknown, path: string): HistoryRowFaultState {
  const obj = expectRecord(value, path, 'history/invalid-fault');
  rejectUnknownKeys(obj, FAULT_KEYS, path, 'history/invalid-fault', 'history/invalid-fault');
  const code = expectNonEmptyString(obj.code, `${path}.code`, 'history/invalid-fault');
  const cause = expectEnum(
    obj.cause,
    ['reference', 'evaluation', 'writeback', 'upstream-blocked'],
    `${path}.cause`,
    'history/invalid-fault',
  );
  const failedRevision = expectOutputRevision(obj.failedRevision, `${path}.failedRevision`, 'history/invalid-fault');
  const diagnostics = expectArray(obj.diagnostics, `${path}.diagnostics`, 'history/invalid-fault').map(
    (entry, index) => parseDiagnosticEntry(entry, `${path}.diagnostics[${index}]`),
  );
  const lastHealthyOutputRevision = obj.lastHealthyOutputRevision === undefined
    ? undefined
    : expectOutputRevision(obj.lastHealthyOutputRevision, `${path}.lastHealthyOutputRevision`, 'history/invalid-fault');
  if (lastHealthyOutputRevision !== undefined && lastHealthyOutputRevision >= failedRevision) {
    throw new HistoryContractError(
      'history/invalid-fault',
      `${path}.lastHealthyOutputRevision`,
      'lastHealthyOutputRevision must precede failedRevision; a failed revision is never a healthy fallback',
    );
  }
  if (obj.releaseBlocked !== true) {
    throw new HistoryContractError(
      'history/invalid-fault',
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
    ...(lastHealthyOutputRevision === undefined ? {} : { lastHealthyOutputRevision }),
  };
}

function parsePending(value: unknown, path: string): HistoryRowPendingState {
  const obj = expectRecord(value, path, 'history/invalid-pending');
  rejectUnknownKeys(obj, PENDING_KEYS, path, 'history/invalid-pending', 'history/invalid-pending');
  const sinceRevision = expectOutputRevision(
    obj.sinceRevision,
    `${path}.sinceRevision`,
    'history/invalid-pending',
  );
  const reason = obj.reason === undefined
    ? undefined
    : expectNonEmptyString(obj.reason, `${path}.reason`, 'history/invalid-pending');
  let dirtyRowIds: RowId[] | undefined;
  if (obj.dirtyRowIds !== undefined) {
    const seen = new Set<string>();
    dirtyRowIds = expectArray(obj.dirtyRowIds, `${path}.dirtyRowIds`, 'history/invalid-pending').map(
      (entry, index) => {
        const dirty = parseRowId(entry, `${path}.dirtyRowIds[${index}]`);
        if (seen.has(dirty)) {
          throw new HistoryContractError('history/invalid-pending', `${path}.dirtyRowIds[${index}]`, `Duplicate dirty row ${dirty}`);
        }
        seen.add(dirty);
        return dirty;
      },
    );
  }
  return {
    sinceRevision,
    ...(reason === undefined ? {} : { reason }),
    ...(dirtyRowIds === undefined ? {} : { dirtyRowIds }),
  };
}

function parseDefinition(value: unknown, path: string): HistoryRowDefinitionRef {
  const obj = expectRecord(value, path, 'history/invalid-definition');
  rejectUnknownKeys(obj, ['interfaceId', 'version'], path, 'history/invalid-definition', 'history/invalid-definition');
  const interfaceId = expectNonEmptyString(obj.interfaceId, `${path}.interfaceId`, 'history/invalid-definition');
  let version: FeatureVersionPin;
  try {
    version = parseFeatureVersionPin(obj.version, `${path}.version`, true);
  } catch (error) {
    throw new HistoryContractError(
      'history/invalid-definition',
      `${path}.version`,
      error instanceof Error ? error.message : 'Invalid version pin',
    );
  }
  return { interfaceId, version };
}

/**
 * Effective status precedence: rollback-clipped > suppressed > faulted >
 * pending > active. Inner state stays attached to the row.
 */
export function effectiveHistoryRowStatus(row: {
  readonly rollback: HistoryRowRollbackState;
  readonly suppression: HistoryRowSuppressionState | null;
  readonly fault?: HistoryRowFaultState;
  readonly pending?: HistoryRowPendingState;
}): HistoryRowStatus {
  if (row.rollback.clipped) return 'rollback-clipped';
  if (row.suppression !== null) return 'suppressed';
  if (row.fault !== undefined) return 'faulted';
  if (row.pending !== undefined) return 'pending';
  return 'active';
}

/** Strictly parse one canonical history row. */
export function parseHistoryRow(value: unknown, path = 'row'): HistoryRow {
  const obj = expectRecord(value, path, 'history/invalid-row');
  rejectUnknownKeys(obj, HISTORY_ROW_KEYS, path, 'history/unknown-key', 'history/invalid-row');

  const rowId = parseRowId(obj.rowId, `${path}.rowId`);
  const historyPosition = expectPositiveInteger(obj.historyPosition, `${path}.historyPosition`, 'history/invalid-position');
  const rowKind = expectEnum(obj.rowKind, HISTORY_ROW_KINDS, `${path}.rowKind`, 'history/invalid-row-kind');
  const status = expectEnum(obj.status, HISTORY_ROW_STATUSES, `${path}.status`, 'history/invalid-status');

  const featureInstanceId = obj.featureInstanceId === undefined
    ? undefined
    : expectOpaqueId(obj.featureInstanceId, `${path}.featureInstanceId`, 'history/invalid-row') as FeatureInstanceId;
  const definition = obj.definition === undefined
    ? undefined
    : parseDefinition(obj.definition, `${path}.definition`);
  const instancePath = obj.instancePath === undefined
    ? undefined
    : parseFeatureInstancePath(obj.instancePath, `${path}.instancePath`);

  const inputs = expectArray(obj.inputs, `${path}.inputs`, 'history/invalid-input').map(
    (entry, index) => parseHistoryInput(entry, `${path}.inputs[${index}]`),
  );
  const inputIds = new Set<string>();
  for (const [index, input] of inputs.entries()) {
    if (inputIds.has(input.inputId)) {
      throw new HistoryContractError(
        'history/duplicate-input-id',
        `${path}.inputs[${index}].inputId`,
        `Duplicate inputId ${input.inputId}`,
      );
    }
    inputIds.add(input.inputId);
  }

  const outputs = expectArray(obj.outputs, `${path}.outputs`, 'history/invalid-output').map(
    (entry, index) => parseHistoryOutput(entry, `${path}.outputs[${index}]`),
  );
  const outputPorts = new Set<string>();
  for (const [index, output] of outputs.entries()) {
    if (outputPorts.has(output.portId)) {
      throw new HistoryContractError(
        'history/duplicate-output-port',
        `${path}.outputs[${index}].portId`,
        `Duplicate output port ${output.portId}`,
      );
    }
    outputPorts.add(output.portId);
  }

  // Identity ownership: only a persistent FeatureInstanceId may own outputs.
  if (FEATURE_INSTANCE_ROW_KINDS.has(rowKind) && featureInstanceId === undefined) {
    throw new HistoryContractError(
      'history/missing-feature-instance-id',
      `${path}.featureInstanceId`,
      `A ${rowKind} row requires a persistent FeatureInstanceId`,
    );
  }
  if (rowKind === 'feature' && definition === undefined) {
    throw new HistoryContractError(
      'history/missing-definition',
      `${path}.definition`,
      'A feature row requires its pinned interface/version definition',
    );
  }
  if (outputs.length > 0 && featureInstanceId === undefined) {
    throw new HistoryContractError(
      'history/missing-feature-instance-id',
      `${path}.featureInstanceId`,
      'A row with outputs requires a persistent FeatureInstanceId owner',
    );
  }
  for (const [index, entry] of outputs.entries()) {
    if (entry.output.featureId !== featureInstanceId) {
      throw new HistoryContractError(
        'history/output-owner-mismatch',
        `${path}.outputs[${index}].output.featureId`,
        'output.featureId must equal the owning row featureInstanceId',
      );
    }
    if (
      instancePath !== undefined &&
      entry.output.instancePath !== undefined &&
      featureInstancePathIdentityKey(instancePath) !==
        featureInstancePathIdentityKey(entry.output.instancePath)
    ) {
      throw new HistoryContractError(
        'history/instance-path-mismatch',
        `${path}.outputs[${index}].output.instancePath`,
        'output instance path must match the row instance path',
      );
    }
  }

  const suppression = parseSuppression(obj.suppression, `${path}.suppression`);
  const rollback = parseRollback(obj.rollback, `${path}.rollback`);
  const fault = obj.fault === undefined ? undefined : parseFault(obj.fault, `${path}.fault`);
  const pending = obj.pending === undefined ? undefined : parsePending(obj.pending, `${path}.pending`);

  const expectedStatus = effectiveHistoryRowStatus({ rollback, suppression, fault, pending });
  if (status !== expectedStatus) {
    throw new HistoryContractError(
      'history/status-mismatch',
      `${path}.status`,
      `status must be the effective status "${expectedStatus}" for the row state`,
    );
  }
  if (pending !== undefined && status === 'faulted') {
    throw new HistoryContractError(
      'history/invalid-pending',
      `${path}.pending`,
      'A faulted row cannot remain pending; clear or resolve the pending edit',
    );
  }
  // Status-matrix decision (T1-S): a non-active row can never expose a
  // `valid` output. An active row may still carry a structurally flagged
  // non-valid output (for example `stale` while a repair is queued); the
  // consumer-graph validator keeps such an output from being consumed by an
  // active downstream row. Making "active implies every output valid" a parse
  // invariant would remove that explicit repair state, so it is intentionally
  // not enforced here.
  if (status !== 'active' && outputs.some((entry) => entry.validity === 'valid')) {
    throw new HistoryContractError(
      'history/status-mismatch',
      `${path}.outputs`,
      `${status} rows cannot expose a valid current output`,
    );
  }

  return {
    rowId,
    historyPosition,
    rowKind,
    status,
    ...(featureInstanceId === undefined ? {} : { featureInstanceId }),
    ...(definition === undefined ? {} : { definition }),
    ...(instancePath === undefined ? {} : { instancePath }),
    inputs,
    outputs,
    suppression,
    rollback,
    ...(fault === undefined ? {} : { fault }),
    ...(pending === undefined ? {} : { pending }),
  };
}

/**
 * Position lookup uses a null-prototype record so a row id like `toString`
 * cannot alias an `Object.prototype` member. All lookups still go through
 * `hasOwn` for defense in depth.
 */
function positionsOf(rows: readonly HistoryRow[]): Record<string, number> {
  const positions: Record<string, number> = Object.create(null);
  for (const row of rows) positions[row.rowId] = row.historyPosition;
  return positions;
}

function hasOwnPosition(positions: Record<string, number>, rowId: string): number | undefined {
  return Object.prototype.hasOwnProperty.call(positions, rowId) ? positions[rowId] : undefined;
}

function historyRowsFailure(
  code: HistoryContractErrorCode,
  message: string,
  path: string,
  details: Record<string, unknown> | undefined,
  rows: readonly HistoryRow[],
  order: readonly RowId[],
  positions: Record<string, number>,
): HistoryRowsValidationResult {
  return {
    ok: false,
    code,
    diagnostics: [diagnostic(code, message, path, details)],
    rows: [...rows],
    order: [...order],
    historyPositions: positions,
  };
}

function validateParsedHistoryRows(rows: readonly HistoryRow[]): HistoryRowsValidationResult {
  const positions = positionsOf(rows);
  const order = rows.map((row) => row.rowId);

  const rowIds = new Set<string>();
  for (const row of rows) {
    if (rowIds.has(row.rowId)) {
      return {
        ok: false,
        code: 'history/duplicate-row-id',
        diagnostics: [diagnostic('history/duplicate-row-id', `Duplicate rowId ${row.rowId}`, 'rows')],
        rows: [...rows],
        order,
        historyPositions: positions,
      };
    }
    rowIds.add(row.rowId);
  }

  const seenPositions = new Set<number>();
  for (const row of rows) {
    if (seenPositions.has(row.historyPosition)) {
      return {
        ok: false,
        code: 'history/duplicate-position',
        diagnostics: [
          diagnostic(
            'history/duplicate-position',
            `Duplicate historyPosition ${row.historyPosition}`,
            `rows.${row.rowId}.historyPosition`,
          ),
        ],
        rows: [...rows],
        order,
        historyPositions: positions,
      };
    }
    seenPositions.add(row.historyPosition);
  }

  // One persistent feature instance owns exactly one history row.
  const featureInstanceIds = new Set<string>();
  for (const row of rows) {
    if (row.featureInstanceId === undefined) continue;
    if (featureInstanceIds.has(row.featureInstanceId)) {
      return historyRowsFailure(
        'history/duplicate-feature-instance-id',
        `Duplicate FeatureInstanceId ${row.featureInstanceId}`,
        `rows.${row.rowId}.featureInstanceId`,
        { featureInstanceId: row.featureInstanceId },
        rows,
        order,
        positions,
      );
    }
    featureInstanceIds.add(row.featureInstanceId);
  }

  const sorted = [...rows].sort((left, right) => left.historyPosition - right.historyPosition);
  const sortedOrder = sorted.map((row) => row.rowId);
  const rowsById = new Map<string, HistoryRow>();
  for (const row of rows) rowsById.set(row.rowId, row);

  // Cascade suppression and pending dirty sets are explicit references to
  // other rows. They must resolve, point backwards in history order, and name
  // a non-active cause / pending dirty row; a dangling or forward edge would
  // make repair/replay order ambiguous.
  for (const row of sorted) {
    if (row.suppression !== null && row.suppression.cause === 'cascade') {
      const causedByRowId = row.suppression.causedByRowId;
      const causePath = `rows.${row.rowId}.suppression.causedByRowId`;
      if (causedByRowId === row.rowId) {
        return historyRowsFailure(
          'history/self-reference',
          'A cascade suppression cannot name the suppressed row itself',
          causePath,
          { causedByRowId },
          rows,
          sortedOrder,
          positions,
        );
      }
      const causeRow = causedByRowId === undefined ? undefined : rowsById.get(causedByRowId);
      const causePosition = causedByRowId === undefined
        ? undefined
        : hasOwnPosition(positions, causedByRowId);
      if (causeRow === undefined || causePosition === undefined) {
        return historyRowsFailure(
          'history/unknown-row',
          `Cascade suppression names an unknown row ${String(causedByRowId)}`,
          causePath,
          { causedByRowId: causedByRowId ?? null },
          rows,
          sortedOrder,
          positions,
        );
      }
      if (causePosition >= row.historyPosition) {
        return historyRowsFailure(
          'history/forward-reference',
          'A cascade cause must precede the suppressed row in history order',
          causePath,
          {
            causedByRowId,
            causeHistoryPosition: causePosition,
            targetHistoryPosition: row.historyPosition,
          },
          rows,
          sortedOrder,
          positions,
        );
      }
      if (causeRow.status === 'active') {
        return historyRowsFailure(
          'history/invalid-suppression',
          'A cascade suppression must be caused by a non-active row',
          causePath,
          { causedByRowId, causeStatus: causeRow.status },
          rows,
          sortedOrder,
          positions,
        );
      }
    }

    const dirtyRowIds = row.pending?.dirtyRowIds;
    if (dirtyRowIds !== undefined) {
      for (const dirtyRowId of dirtyRowIds) {
        const dirtyPath = `rows.${row.rowId}.pending.dirtyRowIds.${dirtyRowId}`;
        const dirtyRow = rowsById.get(dirtyRowId);
        if (dirtyRow === undefined) {
          return historyRowsFailure(
            'history/unknown-row',
            `Pending row names an unknown dirty row ${dirtyRowId}`,
            dirtyPath,
            { dirtyRowId },
            rows,
            sortedOrder,
            positions,
          );
        }
        if (dirtyRow.status !== 'pending') {
          return historyRowsFailure(
            'history/invalid-pending',
            `Dirty row ${dirtyRowId} must itself be pending`,
            dirtyPath,
            { dirtyRowId, dirtyStatus: dirtyRow.status },
            rows,
            sortedOrder,
            positions,
          );
        }
      }
    }
  }

  for (const row of sorted) {
    for (const input of row.inputs) {
      const inputPath = `rows.${row.rowId}.inputs.${input.inputId}`;
      if (input.sourceRowId === row.rowId) {
        return historyRowsFailure(
          'history/self-reference',
          'A row cannot consume its own output',
          inputPath,
          { sourceRowId: input.sourceRowId },
          rows,
          sortedOrder,
          positions,
        );
      }
      const sourceRow = rowsById.get(input.sourceRowId);
      const sourcePosition = hasOwnPosition(positions, input.sourceRowId);
      if (sourceRow === undefined || sourcePosition === undefined) {
        return historyRowsFailure(
          'history/unknown-source-row',
          `Unknown source row ${input.sourceRowId}`,
          inputPath,
          { sourceRowId: input.sourceRowId },
          rows,
          sortedOrder,
          positions,
        );
      }
      if (sourcePosition >= row.historyPosition) {
        return historyRowsFailure(
          'history/forward-reference',
          'A producer must precede its consumer in history order',
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            sourceHistoryPosition: sourcePosition,
            targetHistoryPosition: row.historyPosition,
          },
          rows,
          sortedOrder,
          positions,
        );
      }

      // The referenced port must exist on the source row and the typed pin
      // must be authoritative, not decorative (never weaker than the runtime
      // executor's unknown-source-port/port-type-mismatch checks).
      const sourceOutput = sourceRow.outputs.find((entry) => entry.portId === input.portId);
      if (sourceOutput === undefined) {
        return historyRowsFailure(
          'history/unknown-source-port',
          `Source ${input.sourceRowId} has no output port ${input.portId}`,
          inputPath,
          { sourceRowId: input.sourceRowId, portId: input.portId },
          rows,
          sortedOrder,
          positions,
        );
      }
      if (input.expectedKind !== undefined && input.expectedKind !== sourceOutput.output.kind) {
        return historyRowsFailure(
          'history/port-type-mismatch',
          'Consumer expects a different typed port',
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            portId: input.portId,
            expectedKind: input.expectedKind,
            actualKind: sourceOutput.output.kind,
          },
          rows,
          sortedOrder,
          positions,
        );
      }
      if (
        input.expectedOutputRevision !== undefined &&
        input.expectedOutputRevision !== sourceOutput.output.outputRevision
      ) {
        return historyRowsFailure(
          'history/output-revision-mismatch',
          'Consumer revision pin does not match the source output revision',
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            portId: input.portId,
            expectedOutputRevision: input.expectedOutputRevision,
            actualOutputRevision: sourceOutput.output.outputRevision,
          },
          rows,
          sortedOrder,
          positions,
        );
      }
      if (input.sourceInstancePath !== undefined) {
        if (
          sourceOutput.output.instancePath === undefined ||
          featureInstancePathIdentityKey(input.sourceInstancePath) !==
            featureInstancePathIdentityKey(sourceOutput.output.instancePath)
        ) {
          return historyRowsFailure(
            'history/instance-path-mismatch',
            'Consumer instance path does not match the source output instance path',
            inputPath,
            {
              sourceRowId: input.sourceRowId,
              portId: input.portId,
              sourceInstancePath: featureInstancePathIdentityKey(input.sourceInstancePath),
            },
            rows,
            sortedOrder,
            positions,
          );
        }
      } else if (sourceOutput.output.instancePath !== undefined) {
        return historyRowsFailure(
          'history/instance-path-mismatch',
          'An instance-specific output must be consumed through an explicit sourceInstancePath',
          inputPath,
          { sourceRowId: input.sourceRowId, portId: input.portId },
          rows,
          sortedOrder,
          positions,
        );
      }

      // A consumer that remains active must only consume current, healthy
      // outputs. Non-active consumers (e.g. cascade-suppressed) may retain the
      // dependency edge for repair/replay, but must not claim current output.
      if (sourceRow.status !== 'active' && row.status === 'active') {
        return historyRowsFailure(
          'history/source-not-active',
          `Active consumer depends on ${sourceRow.status} source row ${input.sourceRowId}`,
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            sourceStatus: sourceRow.status,
            outputValidity: sourceOutput.validity,
            optional: input.optional === true,
          },
          rows,
          sortedOrder,
          positions,
        );
      }
      if (sourceRow.status === 'active' && sourceOutput.validity !== 'valid' && row.status === 'active') {
        return historyRowsFailure(
          'history/source-output-invalid',
          `Active consumer depends on a ${sourceOutput.validity} source output`,
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            sourceStatus: sourceRow.status,
            outputValidity: sourceOutput.validity,
            optional: input.optional === true,
          },
          rows,
          sortedOrder,
          positions,
        );
      }
    }
  }

  return {
    ok: true,
    code: null,
    diagnostics: [],
    rows: [...rows],
    order: sortedOrder,
    historyPositions: positions,
  };
}

/** Result-oriented wrapper for one row. */
export function validateHistoryRow(value: unknown, path = 'row'): HistoryRowValidationResult {
  const base: HistoryRowValidationResult = { ok: false, code: null, diagnostics: [] };
  try {
    const row = parseHistoryRow(value, path);
    return { ok: true, code: null, diagnostics: [], row };
  } catch (error) {
    return failure(base, error);
  }
}

/** Validate uniqueness, position uniqueness and producer-before-consumer order. */
export function validateHistoryRows(value: unknown): HistoryRowsValidationResult {
  const base: HistoryRowsValidationResult = {
    ok: false,
    code: null,
    diagnostics: [],
    rows: [],
    order: [],
    historyPositions: {},
  };
  try {
    const rawRows = expectArray(value, 'rows', 'history/invalid-row');
    const rows = rawRows.map((row, index) => parseHistoryRow(row, `rows[${index}]`));
    return validateParsedHistoryRows(rows);
  } catch (error) {
    return failure(base, error);
  }
}

/** Parse and cross-validate a row list; throws on the first failure. */
export function parseHistoryRows(value: unknown): HistoryRow[] {
  const result = validateHistoryRows(value);
  if (!result.ok) {
    const first = result.diagnostics[0];
    throw new HistoryContractError(
      result.code ?? 'history/invalid-row',
      first?.path ?? 'rows',
      first?.message,
    );
  }
  return result.rows;
}

/**
 * Pure reorder helper. Only `historyPosition` changes; `rowId` and
 * `featureInstanceId` stay with the row. A reorder that creates a forward
 * reference fails closed and returns the original rows.
 */
export function reorderHistoryRows(
  rows: readonly HistoryRow[],
  rowId: RowId,
  toPosition: number,
): HistoryReorderResult {
  if (!Array.isArray(rows)) {
    return {
      ok: false,
      code: 'history/invalid-row',
      diagnostics: [diagnostic('history/invalid-row', 'Expected an array of history rows', 'rows')],
      rows: [],
      order: [],
      historyPositions: {},
    };
  }
  const checked = validateHistoryRows(rows);
  const base: HistoryReorderResult = {
    ok: false,
    code: checked.code,
    diagnostics: checked.diagnostics,
    rows: [...rows],
    order: checked.order,
    historyPositions: checked.historyPositions,
  };
  if (!checked.ok) return base;
  if (!isPositiveInteger(toPosition) || toPosition > rows.length) {
    return {
      ...base,
      code: 'history/invalid-position',
      diagnostics: [diagnostic('history/invalid-position', 'Target position is out of range', 'toPosition')],
    };
  }
  const sorted = [...checked.rows].sort((left, right) => left.historyPosition - right.historyPosition);
  const currentIndex = sorted.findIndex((row) => row.rowId === rowId);
  if (currentIndex < 0) {
    return {
      ...base,
      code: 'history/unknown-row',
      diagnostics: [diagnostic('history/unknown-row', `Unknown row ${rowId}`, 'rowId')],
    };
  }
  const oldHistoryPosition = sorted[currentIndex].historyPosition;
  const [moved] = sorted.splice(currentIndex, 1);
  sorted.splice(toPosition - 1, 0, moved);
  const next = sorted.map((row, index) => ({ ...row, historyPosition: index + 1 }));
  const validated = validateParsedHistoryRows(next);
  if (!validated.ok) {
    return {
      ...base,
      code: validated.code,
      diagnostics: validated.diagnostics,
    };
  }
  return {
    ok: true,
    code: null,
    diagnostics: [],
    rows: next,
    order: next.map((row) => row.rowId),
    historyPositions: positionsOf(next),
    rowId,
    oldHistoryPosition,
    newHistoryPosition: toPosition,
  };
}

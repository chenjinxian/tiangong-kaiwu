/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-01 ordered-history tree schema / feature-owned ports / legacy `main`
 * projection (AIRR-P1A-HISTORY-SCHEMA-2026-12-08 §1.2 H1–H7).
 *
 * # Scope and non-claims
 *
 * Pure, additive, shared-only schema slice. It reuses the canonical
 * `history-contract.ts` reference model (`HistoryRow`, five effective states,
 * input/output refs, rollback/fault/pending, cross-row validation) and adds
 * only the S2-01 read-side projections:
 *
 * - the S2-01 row-kind subset (`feature`, `sketch`, `plane`, `variable`);
 *   the remaining five ADR-MAP-08 kinds are explicitly deferred, not dropped;
 * - a display-only `treeIndex` that is independent from the semantic
 *   `historyPosition`;
 * - feature-owned ports `{featureId, portId, revision}` plus kind, cardinality
 *   and role, with one producer per port;
 * - read-time synthesis of the legacy `main` port for single-output features;
 * - a pure projection from legacy `FeatureTreeEntry` data that maps
 *   `orderKey` to `historyPosition` only when the keys form a unique total
 *   order and otherwise fails with explicit `legacy-unresolved`.
 *
 * It does **not** register RPC, write BIS/iModel, migrate a document, wire the
 * backend/web, execute multi-output features, implement insert/delete/reorder/
 * rollback, persist suppression/fault state, preview, or group undo. Those
 * remain S2-02..S2-06 and each needs its own approved AIRR/ADR. AF-2 W1
 * (Owner decision 2026-12-11) re-exports a **minimal type subset** of this
 * module through `src/modeling/index.ts` for the 1.91 `getHistoryTree` read
 * surface; the module implementation/parsers stay unexported outside that
 * explicit subset and the freeze/bundle manifests record the resulting
 * surface. The 1.91 RPC declaration is default-off; no product enablement is
 * implied.
 *
 * `rowId` is an opaque, document-scoped name. It is never derived from
 * `historyPosition`, `treeIndex`, an array index, a tree row index or
 * `FeatureTreeEntry.id`. `treeIndex` is display-only: reordering display must
 * never change evaluation order or identity.
 *
 * No Onshape 1:1 completion, full ordered evaluator, multi-output product
 * behavior, P1-A, Phase 1, Gate, Stage or release is claimed here.
 */

import type { BodyKind } from './feature.js';
import {
  HISTORY_ROW_KINDS,
  HistoryContractError,
  type HistoryContractErrorCode,
  type HistoryRow,
  type HistoryRowStatus,
  isRowId,
  OUTPUT_REF_KINDS,
  parseHistoryRow,
  type RowId,
  validateHistoryRows,
} from './history-contract.js';
import { type FeatureInstanceId, isOpaquePersistentId } from './identity.js';
import {
  type OutputRevision,
  parseOutputRevision,
} from './output-revision.js';
import { diagnostic, type QueryDiagnostic } from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Additive internal schema-slice version. Bump on an incompatible shape change
 * to this module; it is not an RPC `interfaceVersion` and does not authorize a
 * cross-repo release.
 */
export const HISTORY_TREE_SCHEMA_VERSION = 'map-history-tree-schema/1';

/**
 * S2-01 implemented row kinds. The first slice covers these four only; the
 * remaining ADR-MAP-08 kinds stay defined in `HISTORY_ROW_KINDS` and are
 * explicitly rejected by this schema until their own slice lands.
 */
export const S2_01_HISTORY_ROW_KINDS = Object.freeze([
  'feature',
  'sketch',
  'plane',
  'variable',
] as const);

export type S2HistoryRowKind = (typeof S2_01_HISTORY_ROW_KINDS)[number];

/** Kinds with a canonical schema definition but no S2-01 read projection yet. */
export const DEFERRED_HISTORY_ROW_KINDS = Object.freeze([
  'queryVariable',
  'compositePart',
  'derived',
  'mateConnector',
  'directEdit',
] as const);

export type DeferredHistoryRowKind = (typeof DEFERRED_HISTORY_ROW_KINDS)[number];

/** A canonical row narrowed to the S2-01 supported kinds. */
export type S2HistoryRow = HistoryRow & {
  readonly rowKind: S2HistoryRowKind;
};

/** `main` is the legacy/single-output compatibility port; other ports are explicit. */
export const HISTORY_PORT_ROLES = Object.freeze(['main', 'additional'] as const);

export type HistoryPortRole = (typeof HISTORY_PORT_ROLES)[number];

/**
 * `featureInstanceId` is the canonical MS-allocated owner. `legacyStableId` is
 * the read-only v1.87+ `FeatureTreeEntry.stableId` fallback used only by the
 * legacy projection; it never becomes a canonical `FeatureInstanceId`.
 */
export const HISTORY_PORT_FEATURE_ID_KINDS = Object.freeze([
  'featureInstanceId',
  'legacyStableId',
] as const);

export type HistoryPortFeatureIdKind =
  (typeof HISTORY_PORT_FEATURE_ID_KINDS)[number];

/** The legacy single-output port name. */
export const LEGACY_MAIN_PORT_ID = 'main';

/**
 * Read-time synthetic revision for the legacy `main` port. Legacy
 * `FeatureTreeEntry` data carries no output revision; the projection pins 1 so
 * the schema is deterministic. This is never a persisted revision and must not
 * be reused as the current revision of a newly evaluated output.
 */
export const LEGACY_MAIN_OUTPUT_REVISION: OutputRevision = parseOutputRevision(1);

/** Default legacy/main cardinality: exactly one body on the logical output. */
export const SINGLE_PORT_CARDINALITY = Object.freeze({
  min: 1,
  max: 1,
} as const);

/** Explicit multi-body port cardinality (`max: null` = unbounded). */
export const MULTI_PORT_CARDINALITY = Object.freeze({
  min: 1,
  max: null,
} as const);

// =============================================================================
// Errors / result shapes
// =============================================================================

/** New S2-01 schema failure codes, composed with the canonical history codes. */
export type HistorySchemaIssueCode =
  | 'history-schema/unsupported-row-kind'
  | 'history-schema/invalid-tree-index'
  | 'history-schema/invalid-port'
  | 'history-schema/invalid-cardinality'
  | 'history-schema/duplicate-port'
  | 'history-schema/duplicate-port-producer'
  | 'history-schema/port-output-mismatch'
  | 'history-schema/port-kind-mismatch'
  | 'history-schema/port-revision-mismatch'
  | 'history-schema/port-owner-mismatch'
  | 'history-schema/multiple-main-ports'
  | 'history-schema/single-output-requires-main'
  | 'legacy-unresolved';

export type HistorySchemaErrorCode = HistoryContractErrorCode | HistorySchemaIssueCode;

/** Structured, locale-neutral failure for the S2-01 schema slice. */
export class HistorySchemaError extends Error {
  public constructor(
    public readonly code: HistorySchemaErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistorySchemaError';
  }
}

export interface HistoryTreeRowValidationResultV1 {
  ok: boolean;
  code: HistorySchemaErrorCode | null;
  diagnostics: QueryDiagnostic[];
  row?: HistoryTreeRowV1;
}

export interface HistoryTreeValidationResultV1 {
  ok: boolean;
  code: HistorySchemaErrorCode | null;
  diagnostics: QueryDiagnostic[];
  rows: HistoryTreeRowV1[];
  order: RowId[];
  historyPositions: Record<string, number>;
}

export const LEGACY_HISTORY_UNRESOLVED_REASONS = Object.freeze([
  'invalid-entry',
  'invalid-order-key',
  'duplicate-order-key',
  'missing-feature-identity',
  'duplicate-owner-id',
  'unsupported-row-kind',
  'invalid-tree-index',
] as const);

export type LegacyHistoryUnresolvedReason =
  (typeof LEGACY_HISTORY_UNRESOLVED_REASONS)[number];

export interface LegacyHistoryProjectionSuccessV1 {
  ok: true;
  code: null;
  diagnostics: [];
  rows: LegacyHistoryRowV1[];
  order: RowId[];
  historyPositions: Record<string, number>;
}

export interface LegacyHistoryProjectionFailureV1 {
  ok: false;
  code: 'legacy-unresolved' | 'history/invalid-row';
  diagnostics: QueryDiagnostic[];
  rows: [];
  order: [];
  historyPositions: Record<string, number>;
}

export type LegacyHistoryProjectionResultV1 =
  | LegacyHistoryProjectionSuccessV1
  | LegacyHistoryProjectionFailureV1;

// =============================================================================
// Schema shapes
// =============================================================================

export interface HistoryPortCardinalityV1 {
  /** Non-negative integer. */
  readonly min: number;
  /** Non-negative integer `>= min`, or `null` for unbounded. */
  readonly max: number | null;
}

/**
 * Feature-owned output port projection.
 *
 * `{featureId, portId, revision}` is the downstream identity tuple; `kind`,
 * `cardinality` and `role` describe the port itself. The canonical
 * `HistoryRow` remains the semantic authority: this projection must match one
 * `row.outputs[]` entry exactly (1:1, same portId/kind/revision, owner equal to
 * the row `featureInstanceId`).
 */
export interface HistoryPortV1 {
  /** Opaque persistent owner id; canonical rows always use a FeatureInstanceId. */
  readonly featureId: string;
  readonly featureIdKind: HistoryPortFeatureIdKind;
  readonly portId: string;
  readonly revision: OutputRevision;
  readonly kind: BodyKind;
  readonly cardinality: HistoryPortCardinalityV1;
  readonly role: HistoryPortRole;
}

/**
 * S2-01 tree row: the canonical `HistoryRow` plus the two read projections
 * (`treeIndex`, `ports`). `inputs`/`outputs`/`suppression`/`rollback`/`fault`/
 * `pending` stay owned by the canonical row; there is no second semantic row.
 */
export interface HistoryTreeRowV1 {
  readonly row: S2HistoryRow;
  /** Display-only order (0-based); may repeat and may differ from historyPosition. */
  readonly treeIndex: number;
  /** One port per `row.outputs[]` entry; empty when the row has no outputs. */
  readonly ports: readonly HistoryPortV1[];
}

/** Structural subset of legacy `FeatureTreeEntry` consumed by the projection. */
export interface LegacyFeatureTreeEntryLike {
  readonly id: string;
  readonly featureType: string;
  readonly orderKey: number;
  readonly suppressed: boolean;
  readonly status: number;
  readonly params: unknown;
  readonly name?: string;
  readonly stableId?: string;
  readonly featureInstanceId?: FeatureInstanceId;
}

export interface LegacyHistoryFeatureOwner {
  readonly featureId: string;
  readonly featureIdKind: HistoryPortFeatureIdKind;
}

/**
 * Read-only projection of one legacy tree entry. It is not a canonical
 * `HistoryRow`: legacy entries carry no pinned definition or output revision,
 * so the projection stays a separate, explicitly synthetic read shape.
 */
export interface LegacyHistoryRowV1 {
  /** Opaque row identity derived from the persisted feature owner only. */
  readonly rowId: RowId;
  /** 1-based semantic order derived from a unique total `orderKey` order. */
  readonly historyPosition: number;
  /** Display-only order (0-based); defaults to the same rank. */
  readonly treeIndex: number;
  readonly rowKind: S2HistoryRowKind;
  readonly status: HistoryRowStatus;
  readonly featureType: string;
  readonly owner: LegacyHistoryFeatureOwner;
  /** Synthesized legacy `main` for feature rows; empty otherwise. */
  readonly ports: readonly HistoryPortV1[];
  readonly legacyMainSynthesized: boolean;
}

export interface LegacyHistoryProjectionOptions {
  /**
   * Optional display-only `treeIndex` override. It cannot change
   * `historyPosition`, `rowId` or the port identity; the result must be a
   * non-negative integer.
   */
  readonly resolveTreeIndex?: (
    entry: LegacyFeatureTreeEntryLike,
    orderKeyRank: number,
  ) => number;
}

// =============================================================================
// Strict parsing primitives (local; no change to history-contract internals)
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
  code: HistorySchemaErrorCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistorySchemaError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistorySchemaError(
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
  code: HistorySchemaErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new HistorySchemaError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: HistorySchemaErrorCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistorySchemaError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistorySchemaError(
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
  code: HistorySchemaErrorCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HistorySchemaError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  code: HistorySchemaErrorCode,
): number {
  if (!isNonNegativeInteger(value)) {
    throw new HistorySchemaError(code, path, 'Expected a non-negative integer');
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: HistorySchemaErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new HistorySchemaError(code, path, `Expected one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

function isBodyKind(value: unknown): value is BodyKind {
  return (OUTPUT_REF_KINDS as readonly string[]).includes(value as string);
}

function diagnosticOf(error: HistorySchemaError | HistoryContractError): QueryDiagnostic {
  return diagnostic(error.code, error.message, error.path);
}

function failure<T extends {
  ok: boolean;
  code: HistorySchemaErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (error instanceof HistorySchemaError || error instanceof HistoryContractError) {
    return { ...base, ok: false, code: error.code, diagnostics: [diagnosticOf(error)] };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return {
    ...base,
    ok: false,
    code: 'history/invalid-row',
    diagnostics: [diagnostic('history/invalid-row', message)],
  };
}

// =============================================================================
// Row-kind support gate
// =============================================================================

const HISTORY_ROW_KIND_LOOKUP = new Set<string>(HISTORY_ROW_KINDS);
const S2_01_ROW_KIND_LOOKUP = new Set<string>(S2_01_HISTORY_ROW_KINDS);
const DEFERRED_ROW_KIND_LOOKUP = new Set<string>(DEFERRED_HISTORY_ROW_KINDS);

/** Classify a canonical `HistoryRow` kind for S2-01 read projection. */
export function historyRowKindSupport(
  value: unknown,
  path = 'rowKind',
): 's2-01' | 'deferred' {
  if (typeof value !== 'string' || !HISTORY_ROW_KIND_LOOKUP.has(value)) {
    throw new HistorySchemaError(
      'history/invalid-row-kind',
      path,
      `Unknown history row kind ${JSON.stringify(value) ?? 'undefined'}`,
    );
  }
  if (S2_01_ROW_KIND_LOOKUP.has(value)) return 's2-01';
  if (DEFERRED_ROW_KIND_LOOKUP.has(value)) return 'deferred';
  // Unreachable while the two tables cover HISTORY_ROW_KINDS; fail closed.
  throw new HistorySchemaError(
    'history-schema/unsupported-row-kind',
    path,
    `History row kind ${value} has no S2-01 projection classification`,
  );
}

/**
 * Assert the row kind is part of the S2-01 slice. Deferred kinds are defined
 * in the catalog but explicitly unsupported here; they are never silently
 * coerced into `feature`.
 */
export function assertS2HistoryRowKind(
  value: unknown,
  path = 'rowKind',
): asserts value is S2HistoryRowKind {
  if (historyRowKindSupport(value, path) === 'deferred') {
    throw new HistorySchemaError(
      'history-schema/unsupported-row-kind',
      path,
      `History row kind ${JSON.stringify(value) ?? 'undefined'} is deferred beyond S2-01`,
    );
  }
}

// =============================================================================
// Port validation
// =============================================================================

function parsePortCardinality(
  value: unknown,
  path: string,
): HistoryPortCardinalityV1 {
  const obj = expectRecord(value, path, 'history-schema/invalid-cardinality');
  rejectUnknownKeys(obj, ['min', 'max'], path, 'history-schema/invalid-cardinality');
  const min = expectNonNegativeInteger(
    obj.min,
    `${path}.min`,
    'history-schema/invalid-cardinality',
  );
  let max: number | null;
  if (obj.max === null) {
    max = null;
  } else {
    max = expectNonNegativeInteger(
      obj.max,
      `${path}.max`,
      'history-schema/invalid-cardinality',
    );
    if (max < min) {
      throw new HistorySchemaError(
        'history-schema/invalid-cardinality',
        `${path}.max`,
        'Port cardinality max must be null or greater than or equal to min',
      );
    }
  }
  return { min, max };
}

/** Strictly parse one feature-owned port projection. */
export function parseHistoryPortV1(value: unknown, path = 'port'): HistoryPortV1 {
  const obj = expectRecord(value, path, 'history-schema/invalid-port');
  rejectUnknownKeys(
    obj,
    ['featureId', 'featureIdKind', 'portId', 'revision', 'kind', 'cardinality', 'role'],
    path,
    'history-schema/invalid-port',
  );

  const featureId = obj.featureId;
  if (!isOpaquePersistentId(featureId)) {
    throw new HistorySchemaError(
      'history-schema/invalid-port',
      `${path}.featureId`,
      'Expected a non-empty opaque persistent owner id; indexes and legacy tree ids are not identity',
    );
  }
  const featureIdKind = expectEnum(
    obj.featureIdKind,
    HISTORY_PORT_FEATURE_ID_KINDS,
    `${path}.featureIdKind`,
    'history-schema/invalid-port',
  );
  const portId = expectNonEmptyString(obj.portId, `${path}.portId`, 'history-schema/invalid-port');
  const revision = parseOutputRevision(obj.revision, `${path}.revision`);
  if (!isBodyKind(obj.kind)) {
    throw new HistorySchemaError(
      'history-schema/invalid-port',
      `${path}.kind`,
      'Unknown output body kind',
    );
  }
  const cardinality = parsePortCardinality(obj.cardinality, `${path}.cardinality`);
  const role = expectEnum(
    obj.role,
    HISTORY_PORT_ROLES,
    `${path}.role`,
    'history-schema/invalid-port',
  );

  return {
    featureId,
    featureIdKind,
    portId,
    revision,
    kind: obj.kind,
    cardinality,
    role,
  };
}

/** Deterministic producer key; one producer is allowed per key. */
export function historyPortProducerKey(
  port: Pick<HistoryPortV1, 'featureIdKind' | 'featureId' | 'portId'>,
): string {
  // JSON tuple encoding is unambiguous even if an id contains a separator.
  return JSON.stringify([port.featureIdKind, port.featureId, port.portId]);
}

function assertPortsMatchRow(
  row: S2HistoryRow,
  ports: readonly HistoryPortV1[],
  path: string,
): void {
  const seenPortIds = new Set<string>();
  const seenProducerKeys = new Set<string>();
  let mainPorts = 0;
  for (const [index, port] of ports.entries()) {
    const portPath = `${path}.ports[${index}]`;
    if (seenPortIds.has(port.portId)) {
      throw new HistorySchemaError(
        'history-schema/duplicate-port',
        `${portPath}.portId`,
        `Duplicate portId ${port.portId} on one row`,
      );
    }
    seenPortIds.add(port.portId);
    const producerKey = historyPortProducerKey(port);
    if (seenProducerKeys.has(producerKey)) {
      throw new HistorySchemaError(
        'history-schema/duplicate-port',
        portPath,
        `Duplicate port producer ${port.featureId}/${port.portId} on one row`,
      );
    }
    seenProducerKeys.add(producerKey);
    if (port.role === 'main') mainPorts += 1;

    // The canonical tree row never accepts a legacy owner id; that kind exists
    // only on the explicit legacy read projection.
    if (port.featureIdKind !== 'featureInstanceId') {
      throw new HistorySchemaError(
        'history-schema/port-owner-mismatch',
        `${portPath}.featureIdKind`,
        'A canonical history tree row requires a FeatureInstanceId port owner',
      );
    }
    if (row.featureInstanceId === undefined || port.featureId !== row.featureInstanceId) {
      throw new HistorySchemaError(
        'history-schema/port-owner-mismatch',
        `${portPath}.featureId`,
        'port.featureId must equal the owning row featureInstanceId',
      );
    }
  }

  if (mainPorts > 1) {
    throw new HistorySchemaError(
      'history-schema/multiple-main-ports',
      `${path}.ports`,
      'A row may declare at most one main port',
    );
  }

  const outputsByPort = new Map(row.outputs.map((entry) => [entry.portId, entry]));
  for (const [index, port] of ports.entries()) {
    const output = outputsByPort.get(port.portId);
    if (output === undefined) {
      throw new HistorySchemaError(
        'history-schema/port-output-mismatch',
        `${path}.ports[${index}].portId`,
        `Port ${port.portId} has no matching row output`,
      );
    }
    if (port.revision !== output.output.outputRevision) {
      throw new HistorySchemaError(
        'history-schema/port-revision-mismatch',
        `${path}.ports[${index}].revision`,
        'Port revision must equal the canonical output revision',
      );
    }
    if (port.kind !== output.output.kind) {
      throw new HistorySchemaError(
        'history-schema/port-kind-mismatch',
        `${path}.ports[${index}].kind`,
        'Port kind must equal the canonical output kind',
      );
    }
  }
  for (const [index, output] of row.outputs.entries()) {
    if (!seenPortIds.has(output.portId)) {
      throw new HistorySchemaError(
        'history-schema/port-output-mismatch',
        `${path}.row.outputs[${index}].portId`,
        `Row output ${output.portId} has no matching port projection`,
      );
    }
  }

  // Legacy `main` compatibility: a single-output row is represented by exactly
  // one main port. Multi-output role assignment remains S2-02.
  if (row.outputs.length === 1 && ports.length === 1 && ports[0].role !== 'main') {
    throw new HistorySchemaError(
      'history-schema/single-output-requires-main',
      `${path}.ports[0].role`,
      'A single-output row must project its only port as main',
    );
  }
}

// =============================================================================
// Tree row / tree validation
// =============================================================================

const TREE_ROW_KEYS = ['row', 'treeIndex', 'ports'] as const;

/** Strictly parse one S2-01 tree row (canonical row + display/port projection). */
export function parseHistoryTreeRowV1(
  value: unknown,
  path = 'treeRow',
): HistoryTreeRowV1 {
  const obj = expectRecord(value, path, 'history/invalid-row');
  rejectUnknownKeys(obj, TREE_ROW_KEYS, path, 'history/invalid-row');

  const row = parseHistoryRow(obj.row, `${path}.row`);
  assertS2HistoryRowKind(row.rowKind, `${path}.row.rowKind`);
  const treeIndex = expectNonNegativeInteger(
    obj.treeIndex,
    `${path}.treeIndex`,
    'history-schema/invalid-tree-index',
  );
  const ports = expectArray(obj.ports, `${path}.ports`, 'history-schema/invalid-port').map(
    (port, index) => parseHistoryPortV1(port, `${path}.ports[${index}]`),
  );

  const s2Row = row as S2HistoryRow;
  assertPortsMatchRow(s2Row, ports, path);
  return { row: s2Row, treeIndex, ports };
}

/** Result-oriented wrapper for one tree row. */
export function validateHistoryTreeRowV1(
  value: unknown,
  path = 'treeRow',
): HistoryTreeRowValidationResultV1 {
  const base: HistoryTreeRowValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const row = parseHistoryTreeRowV1(value, path);
    return { ok: true, code: null, diagnostics: [], row };
  } catch (error) {
    return failure(base, error);
  }
}

function treePositionsOf(rows: readonly HistoryTreeRowV1[]): Record<string, number> {
  const positions: Record<string, number> = Object.create(null) as Record<string, number>;
  for (const row of rows) positions[row.row.rowId] = row.row.historyPosition;
  return positions;
}

function treeValidationFailure(
  code: HistorySchemaErrorCode,
  diagnostics: QueryDiagnostic[],
  rows: readonly HistoryTreeRowV1[],
  order: readonly RowId[] = rows.map((row) => row.row.rowId),
): HistoryTreeValidationResultV1 {
  return {
    ok: false,
    code,
    diagnostics,
    rows: [...rows],
    order: [...order],
    historyPositions: treePositionsOf(rows),
  };
}

/**
 * Validate a complete S2-01 tree: each row/port projection, one producer per
 * port, then the canonical cross-row history validation (unique rowId and
 * historyPosition, producer-before-consumer, input port/kind/revision pins,
 * source status/validity, instance paths).
 */
export function validateHistoryTreeV1(value: unknown): HistoryTreeValidationResultV1 {
  let rows: HistoryTreeRowV1[] = [];
  try {
    const rawRows = expectArray(value, 'rows', 'history/invalid-row');
    rows = rawRows.map((row, index) => parseHistoryTreeRowV1(row, `rows[${index}]`));
  } catch (error) {
    const base: HistoryTreeValidationResultV1 = {
      ok: false,
      code: null,
      diagnostics: [],
      rows: [],
      order: [],
      historyPositions: {},
    };
    return failure(base, error);
  }

  // S2-01 single-producer check runs before canonical cross-row checks so a
  // duplicate feature/port producer gets the specific schema code.
  const producers = new Map<string, RowId>();
  for (const treeRow of rows) {
    for (const port of treeRow.ports) {
      const key = historyPortProducerKey(port);
      const firstRowId = producers.get(key);
      if (firstRowId !== undefined) {
        return treeValidationFailure(
          'history-schema/duplicate-port-producer',
          [
            diagnostic(
              'history-schema/duplicate-port-producer',
              'A feature-owned port may have only one producer',
              `rows.${treeRow.row.rowId}.ports.${port.portId}`,
              {
                featureId: port.featureId,
                portId: port.portId,
                firstRowId,
                duplicateRowId: treeRow.row.rowId,
              },
            ),
          ],
          rows,
        );
      }
      producers.set(key, treeRow.row.rowId);
    }
  }

  const canonical = validateHistoryRows(rows.map((treeRow) => treeRow.row));
  if (!canonical.ok) {
    return treeValidationFailure(
      canonical.code ?? 'history/invalid-row',
      canonical.diagnostics,
      rows,
      canonical.order,
    );
  }

  return {
    ok: true,
    code: null,
    diagnostics: [],
    rows,
    order: canonical.order,
    historyPositions: canonical.historyPositions,
  };
}

/** Parse and cross-validate a tree; throws on the first failure. */
export function parseHistoryTreeV1(value: unknown): HistoryTreeRowV1[] {
  const result = validateHistoryTreeV1(value);
  if (!result.ok) {
    const first = result.diagnostics[0];
    throw new HistorySchemaError(
      result.code ?? 'history/invalid-row',
      first?.path ?? 'rows',
      first?.message,
    );
  }
  return result.rows;
}

// =============================================================================
// Port synthesis helpers
// =============================================================================

/**
 * Project the sole output of a canonical single-output row to its `main` port.
 * The port keeps the canonical `portId`/kind/revision; no document is rewritten.
 */
export function mainPortFromSingleOutput(
  row: HistoryRow,
  path = 'row',
): HistoryPortV1 {
  if (row.featureInstanceId === undefined) {
    throw new HistorySchemaError(
      'history-schema/port-owner-mismatch',
      `${path}.featureInstanceId`,
      'A feature-owned port requires a persistent featureInstanceId',
    );
  }
  if (row.outputs.length !== 1) {
    throw new HistorySchemaError(
      'history-schema/port-output-mismatch',
      `${path}.outputs`,
      'Legacy main synthesis requires exactly one output',
    );
  }
  const output = row.outputs[0];
  return parseHistoryPortV1({
    featureId: row.featureInstanceId,
    featureIdKind: 'featureInstanceId',
    portId: output.portId,
    revision: output.output.outputRevision,
    kind: output.output.kind,
    cardinality: SINGLE_PORT_CARDINALITY,
    role: 'main',
  });
}

export interface LegacyMainPortOptions {
  readonly revision?: OutputRevision;
  readonly kind?: BodyKind;
  readonly cardinality?: HistoryPortCardinalityV1;
}

/**
 * Synthesize the read-time legacy `main` port. The default revision is the
 * documented synthetic `1`; the default body kind is `solid` because every
 * legacy single-output feature evaluated to a solid body set.
 */
export function synthesizeLegacyMainPort(
  owner: LegacyHistoryFeatureOwner,
  options: LegacyMainPortOptions = {},
): HistoryPortV1 {
  return parseHistoryPortV1({
    featureId: owner.featureId,
    featureIdKind: owner.featureIdKind,
    portId: LEGACY_MAIN_PORT_ID,
    revision: options.revision ?? LEGACY_MAIN_OUTPUT_REVISION,
    kind: options.kind ?? 'solid',
    cardinality: options.cardinality ?? SINGLE_PORT_CARDINALITY,
    role: 'main',
  });
}

// =============================================================================
// Legacy FeatureTreeEntry / orderKey projection
// =============================================================================

const LEGACY_PLANE_FEATURE_TYPES = new Set(['cPlane', 'plane', 'datumPlane']);

/**
 * Classify a legacy `featureType` into the S2-01 row kinds. A `featureType`
 * that names a deferred row kind is not coerced into `feature`; the caller
 * fails with explicit `legacy-unresolved`/`unsupported-row-kind`.
 */
function legacyRowKindOf(featureType: string): S2HistoryRowKind | null {
  if (featureType === 'sketch') return 'sketch';
  if (featureType === 'variable') return 'variable';
  if (LEGACY_PLANE_FEATURE_TYPES.has(featureType)) return 'plane';
  if (DEFERRED_ROW_KIND_LOOKUP.has(featureType)) return null;
  return 'feature';
}

/**
 * Legacy status projection: `suppressed` wins, then the legacy numeric status
 * (`0` = success, non-zero = evaluation failure). Pending and rollback-clipped
 * have no legacy representation and are never invented.
 */
function legacyStatusOf(entry: LegacyFeatureTreeEntryLike): HistoryRowStatus {
  if (entry.suppressed) return 'suppressed';
  if (entry.status !== 0) return 'faulted';
  return 'active';
}

function resolveLegacyOwner(
  entry: LegacyFeatureTreeEntryLike,
): LegacyHistoryFeatureOwner | undefined {
  if (isOpaquePersistentId(entry.featureInstanceId)) {
    return {
      featureId: entry.featureInstanceId,
      featureIdKind: 'featureInstanceId',
    };
  }
  if (isOpaquePersistentId(entry.stableId)) {
    return {
      featureId: entry.stableId,
      featureIdKind: 'legacyStableId',
    };
  }
  return undefined;
}

function legacyRowIdOf(owner: LegacyHistoryFeatureOwner): RowId {
  const prefix =
    owner.featureIdKind === 'featureInstanceId'
      ? 'legacy-feature:'
      : 'legacy-stable:';
  const rowId = `${prefix}${owner.featureId}`;
  if (!isRowId(rowId)) {
    throw new HistorySchemaError(
      'legacy-unresolved',
      'rowId',
      'Derived rowId is not an opaque row identity',
    );
  }
  return rowId;
}

function legacyProjectionFailure(
  reason: LegacyHistoryUnresolvedReason,
  message: string,
  path: string,
  details?: Record<string, unknown>,
): LegacyHistoryProjectionFailureV1 {
  return {
    ok: false,
    code: 'legacy-unresolved',
    diagnostics: [
      diagnostic('legacy-unresolved', message, path, {
        reason,
        ...(details ?? {}),
      }),
    ],
    rows: [],
    order: [],
    historyPositions: Object.create(null) as Record<string, number>,
  };
}

function isLegacyEntryShape(value: unknown): value is LegacyFeatureTreeEntryLike {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.featureType === 'string' &&
    value.featureType.length > 0 &&
    typeof value.suppressed === 'boolean' &&
    typeof value.status === 'number' &&
    Number.isFinite(value.status)
  );
}

/**
 * Pure projection from legacy `FeatureTreeEntry` data.
 *
 * - Maps `orderKey` to `historyPosition` only when every entry has a finite,
 *   distinct key (a unique total order). Duplicates, `NaN`, infinity or a
 *   missing key fail the whole projection with explicit `legacy-unresolved`.
 * - `rowId` and the port owner derive only from `featureInstanceId` or the
 *   v1.87+ `stableId`; the entry `id`, array index and `orderKey` are never
 *   identity. Rows without either persistent id fail closed.
 * - `treeIndex` is display-only (defaults to the `orderKey` rank, override via
 *   `resolveTreeIndex`); it cannot change `historyPosition`.
 * - Synthesizes one legacy `main` port for feature rows; sketch/plane/variable
 *   rows have no synthesized body port.
 * - Read-only: the input array and entries are never mutated and no document
 *   is rewritten.
 */
export function projectLegacyFeatureTree(
  entries: readonly LegacyFeatureTreeEntryLike[],
  options: LegacyHistoryProjectionOptions = {},
): LegacyHistoryProjectionResultV1 {
  if (!Array.isArray(entries)) {
    return {
      ok: false,
      code: 'history/invalid-row',
      diagnostics: [
        diagnostic('history/invalid-row', 'Expected an array of legacy tree entries', 'entries'),
      ],
      rows: [],
      order: [],
      historyPositions: Object.create(null) as Record<string, number>,
    };
  }

  const seenOrderKeys = new Map<number, number>();
  const seenOwners = new Map<string, number>();

  // Stable copy; the caller's array is never sorted in place.
  const source = entries.map((entry, sourceIndex) => ({ entry, sourceIndex }));

  for (const { entry, sourceIndex } of source) {
    if (!isLegacyEntryShape(entry)) {
      return legacyProjectionFailure(
        'invalid-entry',
        'Legacy tree entry is missing required fields',
        `entries[${sourceIndex}]`,
      );
    }
    const rawOrderKey = (entry as { orderKey?: unknown }).orderKey;
    if (typeof rawOrderKey !== 'number' || !Number.isFinite(rawOrderKey)) {
      return legacyProjectionFailure(
        'invalid-order-key',
        'orderKey must be a finite number to form a total order',
        `entries[${sourceIndex}].orderKey`,
      );
    }
    const firstIndex = seenOrderKeys.get(rawOrderKey);
    if (firstIndex !== undefined) {
      return legacyProjectionFailure(
        'duplicate-order-key',
        'Duplicate orderKey: legacy order is not a unique total order',
        `entries[${sourceIndex}].orderKey`,
        { orderKey: rawOrderKey, firstIndex },
      );
    }
    seenOrderKeys.set(rawOrderKey, sourceIndex);
  }

  const sorted = [...source].sort((left, right) => left.entry.orderKey - right.entry.orderKey);
  const rows: LegacyHistoryRowV1[] = [];

  for (const [rank, { entry, sourceIndex }] of sorted.entries()) {
    const owner = resolveLegacyOwner(entry);
    if (owner === undefined) {
      return legacyProjectionFailure(
        'missing-feature-identity',
        'Legacy entry has neither a persistent featureInstanceId nor a stableId; FeatureTreeEntry.id and array position are not identity',
        `entries[${sourceIndex}]`,
      );
    }
    const ownerKey = JSON.stringify([owner.featureIdKind, owner.featureId]);
    const firstOwnerIndex = seenOwners.get(ownerKey);
    if (firstOwnerIndex !== undefined) {
      return legacyProjectionFailure(
        'duplicate-owner-id',
        'Two legacy entries carry the same persistent feature owner',
        `entries[${sourceIndex}]`,
        { firstIndex: firstOwnerIndex, featureId: owner.featureId },
      );
    }
    seenOwners.set(ownerKey, sourceIndex);

    let treeIndex = rank;
    if (options.resolveTreeIndex !== undefined) {
      treeIndex = options.resolveTreeIndex(entry, rank);
      if (!isNonNegativeInteger(treeIndex)) {
        return legacyProjectionFailure(
          'invalid-tree-index',
          'Display treeIndex override must be a non-negative integer',
          `entries[${sourceIndex}].treeIndex`,
        );
      }
    }

    const rowKind = legacyRowKindOf(entry.featureType);
    if (rowKind === null) {
      return legacyProjectionFailure(
        'unsupported-row-kind',
        'Legacy featureType names a row kind deferred beyond S2-01',
        `entries[${sourceIndex}].featureType`,
        { featureType: entry.featureType },
      );
    }
    const legacyMainSynthesized = rowKind === 'feature';
    rows.push({
      rowId: legacyRowIdOf(owner),
      historyPosition: rank + 1,
      treeIndex,
      rowKind,
      status: legacyStatusOf(entry),
      featureType: entry.featureType,
      owner,
      ports: legacyMainSynthesized ? [synthesizeLegacyMainPort(owner)] : [],
      legacyMainSynthesized,
    });
  }

  const historyPositions: Record<string, number> = Object.create(null) as Record<string, number>;
  for (const row of rows) historyPositions[row.rowId] = row.historyPosition;

  return {
    ok: true,
    code: null,
    diagnostics: [],
    rows,
    order: rows.map((row) => row.rowId),
    historyPositions,
  };
}

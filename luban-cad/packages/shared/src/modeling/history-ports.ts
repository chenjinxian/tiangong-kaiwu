/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-02 multi-output port schema slice: explicit ports, strict port ids and
 * deterministic per-row port order (AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08
 * schema portion only).
 *
 * # Scope and non-claims
 *
 * Pure, additive, shared-only schema slice on top of the S2-01 internal
 * `history-schema.ts` projection. It reuses the canonical `HistoryRow` /
 * `HistoryRowOutputRef` / `OutputRef` model and the S2-01 port projection
 * (`{featureId, featureIdKind, portId, revision, kind, cardinality, role}`,
 * one port per `row.outputs[]` entry, one producer per `{featureId, portId}`
 * in the whole tree). It adds only the S2-02 generic multi-output rules:
 *
 * - **Explicit ports only.** A multi-output row must declare every output
 *   port explicitly; nothing is synthesized from array position. The builder
 *   `buildMultiOutputPortsV1(row, specs)` fails with
 *   `history-schema/multi-output-requires-explicit-ports` when specs are
 *   absent, not an array, or empty for a row that has outputs.
 * - **Single-output rows keep S2-01 behavior**: exactly one port and its role
 *   must be `main` (`history-schema/single-output-requires-main`).
 * - **Multi-output rows** must project every `row.outputs[]` entry to exactly
 *   one port (missing/extra/duplicate fail with the S2-01 codes
 *   `history-schema/port-output-mismatch` / `history-schema/duplicate-port`),
 *   may declare **zero or one** `main` port (more than one fails with
 *   `history-schema/multiple-main-ports`), and every other port must be
 *   `role: "additional"` (`HISTORY_PORT_ROLES`). Zero `main` on a multi-output
 *   row is deliberately allowed: D-R5 (Split dual-side / Mirror new-body port
 *   semantics) is still undecided, and forcing a `main` would smuggle in an
 *   unapproved output semantic. This slice decides only generic schema rules.
 * - **Reserved word.** `portId: "main"` is valid only with `role: "main"`
 *   (the legacy compatibility port name); any other role fails with
 *   `history-schema/port-role-conflict`. A `main`-role port may still use a
 *   canonical output port id such as `"body"` (matching
 *   `mainPortFromSingleOutput`); the restriction is one-way.
 * - **portId syntax** (`history-schema/invalid-port-id`): non-empty string of
 *   at most `HISTORY_PORT_ID_MAX_LENGTH` (64) characters, no whitespace and no
 *   C0/C1 control characters, not `__proto__` / `constructor` / `prototype`
 *   (own-key safety), and not a bare numeric index (`"0"`, `"42"`), because a
 *   port identity is stable and never derived from an array position.
 * - **Deterministic order.** The canonical per-row port order is
 *   `row.outputs` order. `buildMultiOutputPortsV1` always emits that order
 *   regardless of spec order; `validateMultiOutputHistoryTreeRowV1` /
 *   `validateMultiOutputHistoryTreeV1` require `ports[i].portId` to equal
 *   `row.outputs[i].portId` for multi-output rows
 *   (`history-schema/port-order-mismatch`). S2-01 alone remained
 *   order-insensitive; this stricter S2-02 module does not change S2-01.
 *
 * Owner / kind / revision / cardinality matching reuses the existing S2-01
 * exact rules (`port-owner-mismatch`, `port-kind-mismatch`,
 * `port-revision-mismatch`) and the canonical cross-row validator
 * (`validateHistoryTreeV1`), including whole-tree producer uniqueness
 * (`history-schema/duplicate-port-producer`). No second port identity,
 * output or history authority is introduced.
 *
 * # Explicitly out of scope (still open)
 *
 * - Split dual-side and Mirror new-body concrete output semantics (D-R5 is
 *   still pending; this module has no Split/Mirror-specific code).
 * - Multi-output evaluation / executor / per-port writing, BIS/iModel
 *   persistence, schema migration or legacy rewrite.
 * - History insert/delete/reorder/rollback/Final/paused (S2-03), suppression/
 *   fault/pending wiring (S2-04), preview/commit plan (S2-05), undo groups /
 *   op ids / receipts (S2-06).
 * - RPC registration, `interfaceVersion` changes, backend/web wiring, UI,
 *   capability flags, product enablement or Onshape 1:1 claims.
 *
 * AF-2 W1 (Owner decision 2026-12-11) re-exports only the minimal port/read
 * type subset through `src/modeling/index.ts` for the 1.91 `getHistoryTree`
 * read surface; the module implementation stays unexported outside that
 * explicit subset. It is a workspace schema slice, not an S2-02 completion,
 * not an approval and not product activation; the 1.91 declaration remains
 * default-off.
 *
 * No clock, randomness or input mutation: every function is deterministic and
 * returns fresh parsed objects.
 */

import {
  HistoryContractError,
  type HistoryRow,
  parseHistoryRow,
  type RowId,
} from './history-contract.js';
import {
  assertS2HistoryRowKind,
  HISTORY_PORT_ROLES,
  type HistoryPortCardinalityV1,
  type HistoryPortRole,
  type HistoryPortV1,
  HistorySchemaError,
  type HistorySchemaErrorCode,
  type HistoryTreeRowV1,
  type HistoryTreeValidationResultV1,
  LEGACY_MAIN_PORT_ID,
  parseHistoryTreeRowV1,
  SINGLE_PORT_CARDINALITY,
  validateHistoryTreeV1,
} from './history-schema.js';
import { diagnostic, type QueryDiagnostic } from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Additive internal schema-slice version. Bump on an incompatible shape change
 * to this module; it is not an RPC `interfaceVersion` and does not authorize a
 * cross-repo release. It complements `HISTORY_TREE_SCHEMA_VERSION` without
 * changing S2-01.
 */
export const HISTORY_MULTI_OUTPUT_PORTS_SCHEMA_VERSION =
  'map-history-multi-output-ports/1';

/**
 * Maximum `portId` length in UTF-16 code units. Port ids are short stable
 * names owned by the feature definition, never array positions or revisions.
 */
export const HISTORY_PORT_ID_MAX_LENGTH = 64;

/**
 * Names that would collide with `Object.prototype` if used as plain-object
 * keys. They are never valid port ids (own-key safety), mirroring the row-id
 * rule in `history-contract.ts`.
 */
export const HISTORY_RESERVED_PORT_IDS = Object.freeze([
  '__proto__',
  'constructor',
  'prototype',
] as const);

/** Default cardinality for a port whose explicit spec omits it. */
export const HISTORY_MULTI_OUTPUT_PORT_DEFAULT_CARDINALITY =
  SINGLE_PORT_CARDINALITY;

const RESERVED_PORT_ID_SET = new Set<string>(HISTORY_RESERVED_PORT_IDS);
const PORT_ID_FORBIDDEN_CHARS = /[\s\u0000-\u001f\u007f-\u009f]/u;
const PORT_ID_BARE_INDEX = /^[0-9]+$/;

// =============================================================================
// Errors / result shapes
// =============================================================================

/** New S2-02 schema failure codes, composed with the S2-01/canonical codes. */
export type HistoryPortSchemaIssueCode =
  | 'history-schema/multi-output-requires-explicit-ports'
  | 'history-schema/port-role-conflict'
  | 'history-schema/invalid-port-id'
  | 'history-schema/port-order-mismatch';

export type HistoryPortSchemaErrorCode =
  | HistorySchemaErrorCode
  | HistoryPortSchemaIssueCode;

/** Structured, locale-neutral failure for the S2-02 port schema slice. */
export class HistoryPortSchemaError extends Error {
  public constructor(
    public readonly code: HistoryPortSchemaErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistoryPortSchemaError';
  }
}

/** One explicit multi-output port spec. Revision/kind/owner never appear here. */
export interface HistoryMultiOutputPortSpecV1 {
  readonly portId: string;
  readonly role: HistoryPortRole;
  /** Defaults to `HISTORY_MULTI_OUTPUT_PORT_DEFAULT_CARDINALITY` when omitted. */
  readonly cardinality?: HistoryPortCardinalityV1;
}

/** Result of projecting explicit specs onto a canonical row's outputs. */
export interface HistoryMultiOutputPortsResultV1 {
  ok: boolean;
  code: HistoryPortSchemaErrorCode | null;
  diagnostics: QueryDiagnostic[];
  /** Canonical `row.outputs` order; empty on failure. */
  ports: HistoryPortV1[];
}

export interface HistoryMultiOutputTreeRowValidationResultV1 {
  ok: boolean;
  code: HistoryPortSchemaErrorCode | null;
  diagnostics: QueryDiagnostic[];
  row?: HistoryTreeRowV1;
}

export interface HistoryMultiOutputTreeValidationResultV1 {
  ok: boolean;
  code: HistoryPortSchemaErrorCode | null;
  diagnostics: QueryDiagnostic[];
  rows: HistoryTreeRowV1[];
  order: RowId[];
  historyPositions: Record<string, number>;
}

// =============================================================================
// Strict parsing primitives (local; S2-01 internals stay untouched)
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
  code: HistoryPortSchemaErrorCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistoryPortSchemaError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistoryPortSchemaError(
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
  code: HistoryPortSchemaErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new HistoryPortSchemaError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: HistoryPortSchemaErrorCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistoryPortSchemaError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistoryPortSchemaError(
        code,
        `${path}[${index}]`,
        'Sparse or undefined array items are not canonical JSON',
      );
    }
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: HistoryPortSchemaErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new HistoryPortSchemaError(code, path, `Expected one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function parsePortCardinality(
  value: unknown,
  path: string,
): HistoryPortCardinalityV1 {
  const obj = expectRecord(value, path, 'history-schema/invalid-cardinality');
  rejectUnknownKeys(obj, ['min', 'max'], path, 'history-schema/invalid-cardinality');
  if (!isNonNegativeInteger(obj.min)) {
    throw new HistoryPortSchemaError(
      'history-schema/invalid-cardinality',
      `${path}.min`,
      'Expected a non-negative integer',
    );
  }
  const min = obj.min;
  let max: number | null;
  if (obj.max === null) {
    max = null;
  } else {
    if (!isNonNegativeInteger(obj.max)) {
      throw new HistoryPortSchemaError(
        'history-schema/invalid-cardinality',
        `${path}.max`,
        'Expected a non-negative integer or null',
      );
    }
    max = obj.max;
    if (max < min) {
      throw new HistoryPortSchemaError(
        'history-schema/invalid-cardinality',
        `${path}.max`,
        'Port cardinality max must be null or greater than or equal to min',
      );
    }
  }
  return { min, max };
}

function diagnosticOf(
  error: HistoryPortSchemaError | HistorySchemaError | HistoryContractError,
): QueryDiagnostic {
  return diagnostic(error.code, error.message, error.path);
}

function failure<T extends {
  ok: boolean;
  code: HistoryPortSchemaErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (
    error instanceof HistoryPortSchemaError ||
    error instanceof HistorySchemaError ||
    error instanceof HistoryContractError
  ) {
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
// Strict port id / explicit port spec
// =============================================================================

/**
 * Strictly parse a stable port id.
 *
 * Rules (documented in the module header and covered by tests): non-empty,
 * at most 64 characters, no whitespace/control characters, not a reserved
 * `Object.prototype` key and not a bare numeric index. The reserved word
 * `"main"` is a *valid* port id here; its role restriction is enforced by the
 * spec/row validators (`history-schema/port-role-conflict`).
 */
export function parseHistoryPortIdV1(value: unknown, path = 'portId'): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HistoryPortSchemaError(
      'history-schema/invalid-port-id',
      path,
      'portId must be a non-empty string',
    );
  }
  if (value.length > HISTORY_PORT_ID_MAX_LENGTH) {
    throw new HistoryPortSchemaError(
      'history-schema/invalid-port-id',
      path,
      `portId must be at most ${HISTORY_PORT_ID_MAX_LENGTH} characters`,
    );
  }
  if (PORT_ID_FORBIDDEN_CHARS.test(value)) {
    throw new HistoryPortSchemaError(
      'history-schema/invalid-port-id',
      path,
      'portId must not contain whitespace or control characters',
    );
  }
  if (RESERVED_PORT_ID_SET.has(value)) {
    throw new HistoryPortSchemaError(
      'history-schema/invalid-port-id',
      path,
      `portId "${value}" collides with Object.prototype and is not a safe port name`,
    );
  }
  if (PORT_ID_BARE_INDEX.test(value)) {
    throw new HistoryPortSchemaError(
      'history-schema/invalid-port-id',
      path,
      'portId must not be a bare numeric index; port identity is stable and never positional',
    );
  }
  return value;
}

const PORT_SPEC_KEYS = ['portId', 'role', 'cardinality'] as const;

/**
 * Strictly parse one explicit port spec. Only `{portId, role, cardinality?}`
 * is accepted: a spec can never assert its own revision, body kind or owner
 * (those are derived from the canonical row output), so a caller cannot
 * smuggle a mismatching identity through the spec surface.
 */
export function parseHistoryMultiOutputPortSpecV1(
  value: unknown,
  path = 'portSpec',
): HistoryMultiOutputPortSpecV1 {
  const obj = expectRecord(value, path, 'history-schema/invalid-port');
  rejectUnknownKeys(obj, PORT_SPEC_KEYS, path, 'history-schema/invalid-port');
  const portId = parseHistoryPortIdV1(obj.portId, `${path}.portId`);
  const role = expectEnum(
    obj.role,
    HISTORY_PORT_ROLES,
    `${path}.role`,
    'history-schema/invalid-port',
  );
  const cardinality = obj.cardinality === undefined
    ? undefined
    : parsePortCardinality(obj.cardinality, `${path}.cardinality`);
  return {
    portId,
    role,
    ...(cardinality === undefined ? {} : { cardinality }),
  };
}

// =============================================================================
// Explicit multi-output port builder
// =============================================================================

/**
 * Project explicit specs onto a canonical row's outputs.
 *
 * The canonical `HistoryRow` (re-parsed, never mutated) is the authority:
 * `featureId`/`kind`/`revision` always come from `row.featureInstanceId` and
 * `row.outputs[]`; specs contribute only `role`/`cardinality`. The returned
 * ports follow `row.outputs` order exactly (deterministic independent of spec
 * order) and are the S2-01-parsed port objects, so owner/kind/revision
 * equality and the single-output `main` rule are enforced by the same code
 * as S2-01.
 */
export function buildMultiOutputPortsV1(
  row: HistoryRow,
  specs: unknown,
  path = 'row',
): HistoryMultiOutputPortsResultV1 {
  const base: HistoryMultiOutputPortsResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
    ports: [],
  };
  try {
    const parsedRow = parseHistoryRow(row, path);
    assertS2HistoryRowKind(parsedRow.rowKind, `${path}.rowKind`);

    if (!Array.isArray(specs)) {
      throw new HistoryPortSchemaError(
        'history-schema/multi-output-requires-explicit-ports',
        `${path}.portSpecs`,
        'Port specs must be an explicit array; ports are never synthesized from outputs',
      );
    }
    const rawSpecs = expectArray(specs, `${path}.portSpecs`, 'history-schema/invalid-port');
    if (rawSpecs.length === 0) {
      if (parsedRow.outputs.length > 0) {
        throw new HistoryPortSchemaError(
          'history-schema/multi-output-requires-explicit-ports',
          `${path}.portSpecs`,
          'A row with outputs must declare every port explicitly; no implicit ports are synthesized',
        );
      }
      return { ok: true, code: null, diagnostics: [], ports: [] };
    }

    const parsedSpecs = rawSpecs.map((spec, index) =>
      parseHistoryMultiOutputPortSpecV1(spec, `${path}.portSpecs[${index}]`));

    // Output port ids are part of the schema too, even before coverage matching.
    for (const [index, output] of parsedRow.outputs.entries()) {
      parseHistoryPortIdV1(output.portId, `${path}.outputs[${index}].portId`);
    }

    const specByPortId = new Map<string, HistoryMultiOutputPortSpecV1>();
    for (const [index, spec] of parsedSpecs.entries()) {
      if (specByPortId.has(spec.portId)) {
        throw new HistoryPortSchemaError(
          'history-schema/duplicate-port',
          `${path}.portSpecs[${index}].portId`,
          `Duplicate port spec ${spec.portId} on one row`,
        );
      }
      specByPortId.set(spec.portId, spec);
      if (spec.portId === LEGACY_MAIN_PORT_ID && spec.role !== 'main') {
        throw new HistoryPortSchemaError(
          'history-schema/port-role-conflict',
          `${path}.portSpecs[${index}].role`,
          'The reserved portId "main" is valid only with role "main"',
        );
      }
    }

    const outputByPortId = new Map(
      parsedRow.outputs.map((output) => [output.portId, output]),
    );
    for (const [index, output] of parsedRow.outputs.entries()) {
      if (!specByPortId.has(output.portId)) {
        throw new HistoryPortSchemaError(
          'history-schema/port-output-mismatch',
          `${path}.outputs[${index}].portId`,
          `Row output ${output.portId} has no explicit port spec`,
        );
      }
    }
    for (const [index, spec] of parsedSpecs.entries()) {
      if (!outputByPortId.has(spec.portId)) {
        throw new HistoryPortSchemaError(
          'history-schema/port-output-mismatch',
          `${path}.portSpecs[${index}].portId`,
          `Port spec ${spec.portId} has no matching row output`,
        );
      }
    }

    const mainPortCount = parsedSpecs.filter((spec) => spec.role === 'main').length;
    if (mainPortCount > 1) {
      throw new HistoryPortSchemaError(
        'history-schema/multiple-main-ports',
        `${path}.portSpecs`,
        'A row may declare at most one main port',
      );
    }
    if (parsedRow.outputs.length === 1 && parsedSpecs[0].role !== 'main') {
      throw new HistoryPortSchemaError(
        'history-schema/single-output-requires-main',
        `${path}.portSpecs[0].role`,
        'A single-output row must project its only port as main',
      );
    }

    // Canonical order: row.outputs order, never spec order.
    const ports = parsedRow.outputs.map((output) => {
      const spec = specByPortId.get(output.portId);
      const cardinality = spec?.cardinality ?? HISTORY_MULTI_OUTPUT_PORT_DEFAULT_CARDINALITY;
      return {
        featureId: parsedRow.featureInstanceId,
        featureIdKind: 'featureInstanceId' as const,
        portId: output.portId,
        revision: output.output.outputRevision,
        kind: output.output.kind,
        cardinality: { min: cardinality.min, max: cardinality.max },
        role: spec.role,
      };
    });

    // Reuse the S2-01 exact-match validator: owner/kind/revision equality,
    // one port per output, at most one main, single-output main.
    const treeRow = parseHistoryTreeRowV1({ row: parsedRow, treeIndex: 0, ports }, path);
    return { ok: true, code: null, diagnostics: [], ports: [...treeRow.ports] };
  } catch (error) {
    return failure(base, error);
  }
}

// =============================================================================
// Strict tree-row / tree validation
// =============================================================================

function assertMultiOutputPortSchema(
  row: HistoryTreeRowV1['row'],
  ports: readonly HistoryPortV1[],
  path: string,
): void {
  for (const [index, port] of ports.entries()) {
    parseHistoryPortIdV1(port.portId, `${path}.ports[${index}].portId`);
    if (port.portId === LEGACY_MAIN_PORT_ID && port.role !== 'main') {
      throw new HistoryPortSchemaError(
        'history-schema/port-role-conflict',
        `${path}.ports[${index}].role`,
        'The reserved portId "main" is valid only with role "main"',
      );
    }
  }

  if (ports.length !== row.outputs.length) {
    throw new HistoryPortSchemaError(
      'history-schema/port-output-mismatch',
      `${path}.ports`,
      'A row must project exactly one port per output',
    );
  }

  if (row.outputs.length === 1) {
    if (ports.length !== 1 || ports[0].role !== 'main') {
      throw new HistoryPortSchemaError(
        'history-schema/single-output-requires-main',
        `${path}.ports[0].role`,
        'A single-output row must project its only port as main',
      );
    }
    return;
  }

  if (row.outputs.length > 1) {
    for (const [index, port] of ports.entries()) {
      if (port.portId !== row.outputs[index].portId) {
        throw new HistoryPortSchemaError(
          'history-schema/port-order-mismatch',
          `${path}.ports[${index}].portId`,
          'Multi-output ports must follow canonical row.outputs order',
        );
      }
    }
  }
}

/**
 * Strictly parse one S2-02 tree row: S2-01 row/port exact match first, then
 * the stricter multi-output rules (port id syntax, reserved `main` role,
 * deterministic `row.outputs` order). S2-01 public behavior is unchanged;
 * callers opting into S2-02 get the stricter contract.
 */
export function parseMultiOutputHistoryTreeRowV1(
  value: unknown,
  path = 'treeRow',
): HistoryTreeRowV1 {
  const treeRow = parseHistoryTreeRowV1(value, path);
  assertMultiOutputPortSchema(treeRow.row, treeRow.ports, path);
  return treeRow;
}

/** Result-oriented wrapper for one S2-02 tree row. */
export function validateMultiOutputHistoryTreeRowV1(
  value: unknown,
  path = 'treeRow',
): HistoryMultiOutputTreeRowValidationResultV1 {
  const base: HistoryMultiOutputTreeRowValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      row: parseMultiOutputHistoryTreeRowV1(value, path),
    };
  } catch (error) {
    return failure(base, error);
  }
}

/**
 * Validate a complete S2-02 tree: per-row multi-output rules first, then the
 * canonical S2-01 tree validation (whole-tree single producer per port,
 * unique rowId/historyPosition, producer-before-consumer, input pins). No
 * second tree authority is introduced.
 */
export function validateMultiOutputHistoryTreeV1(
  value: unknown,
): HistoryMultiOutputTreeValidationResultV1 {
  const base: HistoryMultiOutputTreeValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
    rows: [],
    order: [],
    historyPositions: {},
  };
  try {
    const rawRows = expectArray(value, 'rows', 'history/invalid-row');
    rawRows.forEach((row, index) =>
      parseMultiOutputHistoryTreeRowV1(row, `rows[${index}]`));
  } catch (error) {
    return failure(base, error);
  }

  const canonical: HistoryTreeValidationResultV1 = validateHistoryTreeV1(value);
  return {
    ok: canonical.ok,
    code: canonical.code,
    diagnostics: canonical.diagnostics,
    rows: canonical.rows,
    order: canonical.order,
    historyPositions: canonical.historyPositions,
  };
}

/** Parse and cross-validate an S2-02 tree; throws on the first failure. */
export function parseMultiOutputHistoryTreeV1(value: unknown): HistoryTreeRowV1[] {
  const result = validateMultiOutputHistoryTreeV1(value);
  if (!result.ok) {
    const first = result.diagnostics[0];
    throw new HistoryPortSchemaError(
      result.code ?? 'history/invalid-row',
      first?.path ?? 'rows',
      first?.message,
    );
  }
  return result.rows;
}

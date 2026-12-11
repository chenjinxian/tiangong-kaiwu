/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 WP-03 internal feature-port read DTO / mapping / strict validation.
 *
 * # Status (internal, test-only)
 *
 * This module is internal to `@luban-cad/shared` and is intentionally **not**
 * re-exported from `src/modeling/index.ts` or the package root. It registers
 * no RPC method, changes no `interfaceVersion`, no freeze/bundle/matrix entry,
 * no flag/default and no product path. Its unit tests are not product
 * evidence, not W0 accepted, not a capability `full`, and do not change any
 * Gate/Stage/release. Gate: G0 NO-GO, G1 formal 0/15, Stage 1 not started, no
 * release; v1 remains the product default write path.
 *
 * # Authority boundary (AF-1 R1 DB-03)
 *
 * - `FeaturePortReadV1` is a **type alias** of the S2-01 `HistoryPortV1` read
 *   projection (`{featureId, featureIdKind, portId, revision, kind,
 *   cardinality, role}`). It introduces no second port identity, no extra
 *   field and no second parser; parsing delegates to `parseHistoryPortV1` and
 *   reuses the S2-02 `parseHistoryPortIdV1` syntax rules.
 * - `FeaturePortOutputReadV1` is a **type alias** of the canonical
 *   `HistoryRowOutputRef` validity wrapper; `output` remains the single
 *   canonical `history-contract.OutputRef`.
 * - Definition authority stays S5-03 `FeatureDefinitionPortV1` (AF-1 R1 DB-03
 *   default branch A). This module maps/validates; it never re-derives role
 *   from array position or "the only output". `FeatureOutputPort` /
 *   `FeatureManifestOutputV1` contribute kind/cardinality only — never role,
 *   owner or revision.
 * - `outputRevision` is a canonical positive integer
 *   (`1..OUTPUT_REVISION_MAX`). Reference-executor string revisions
 *   (`featureId:portId:revN`, `ca:<hash>`, `v<def>.p<params>`) are rejected,
 *   never parsed, truncated or hashed into a number. Only an explicit
 *   canonical decimal wire string (`^[1-9][0-9]*$`) may cross the boundary
 *   through `parseOutputRevisionWire` with an explicit opt-in.
 *   Non-decreasing semantics is an explicit policy helper
 *   (`assertNonDecreasingOutputRevisionV1`); the read parser never infers it.
 *
 * # Read-path invariants
 *
 * Pure and deterministic: no I/O, clock, randomness, React/web/backend import,
 * input mutation or retained input reference; no ID/params/geometry/journal/
 * undo write. A revision read here is a snapshot value; reading never
 * advances it. Role/cardinality/kind are never invented by the read side.
 */

import {
  type BodyKind,
  type OutputRevisionRule,
} from './feature.js';
import type {
  FeatureDefinitionErrorCode,
  FeatureDefinitionOutputKind,
} from './feature-definition-v1.js';
import { FEATURE_OUTPUT_KINDS } from './feature-manifest-runtime.js';
import {
  type HistoryRowOutputRef,
  OUTPUT_REF_KINDS,
  OUTPUT_VALIDITIES,
  type OutputValidity,
  parseOutputRef,
} from './history-contract.js';
import {
  HISTORY_PORT_FEATURE_ID_KINDS,
  HISTORY_PORT_ROLES,
  type HistoryPortCardinalityV1,
  type HistoryPortFeatureIdKind,
  type HistoryPortRole,
  type HistoryPortV1,
  HistorySchemaError,
  type HistorySchemaErrorCode,
  LEGACY_MAIN_PORT_ID,
  parseHistoryPortV1,
} from './history-schema.js';
import {
  HistoryPortSchemaError,
  type HistoryPortSchemaErrorCode,
  parseHistoryPortIdV1,
} from './history-ports.js';
import {
  HistoryContractError,
  type OutputRevision,
  parseOutputRevision,
  parseOutputRevisionWire,
} from './output-revision.js';
import { diagnostic, type QueryDiagnostic } from './query.js';

// =============================================================================
// Version / DTO aliases
// =============================================================================

/**
 * Additive internal schema-slice version. Bump on an incompatible shape change
 * to this module; it is not an RPC `interfaceVersion` and authorizes no
 * release.
 */
export const FEATURE_PORT_READ_SCHEMA_VERSION = 'feature-port-read/1';

/**
 * Read-side feature port projection. This is a pure alias of the canonical
 * S2-01 `HistoryPortV1`; there is exactly one port identity and one parser.
 */
export type FeaturePortReadV1 = HistoryPortV1;

/**
 * Read-side port output (canonical `OutputRef` + validity + display-only
 * last-healthy revision). This is a pure alias of the canonical
 * `HistoryRowOutputRef`; the output reference is never copied or re-minted.
 */
export type FeaturePortOutputReadV1 = HistoryRowOutputRef;

// =============================================================================
// Errors / result shapes
// =============================================================================

/** New read-slice failure codes. Everything else reuses existing namespaces. */
export type FeaturePortReadIssueCode =
  | 'feature-port-read/invalid-options'
  | 'feature-port-read/invalid-port'
  | 'feature-port-read/invalid-output'
  | 'feature-port-read/unknown-output-kind'
  | 'feature-port-read/unknown-cardinality'
  | 'feature-port-read/ambiguous-curve-kind'
  | 'feature-port-read/unmapped-body-set'
  | 'feature-port-read/string-revision-rejected'
  | 'feature-port-read/revision-regression';

/**
 * Composed failure vocabulary. Codes reuse the canonical
 * `history-schema/*` / `history/*` / `output/*` / `feature-definition/*`
 * namespaces; only intrinsically new read-slice failures use
 * `feature-port-read/*`.
 */
export type FeaturePortReadErrorCode =
  | HistorySchemaErrorCode
  | HistoryPortSchemaErrorCode
  | FeatureDefinitionErrorCode
  | FeaturePortReadIssueCode;

/** Structured, locale-neutral failure for this read slice. */
export class FeaturePortReadError extends Error {
  public constructor(
    public readonly code: FeaturePortReadErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'FeaturePortReadError';
  }
}

export interface FeaturePortReadValidationResultV1 {
  ok: boolean;
  code: FeaturePortReadErrorCode | null;
  diagnostics: QueryDiagnostic[];
  port?: FeaturePortReadV1;
}

export interface FeaturePortReadListValidationResultV1 {
  ok: boolean;
  code: FeaturePortReadErrorCode | null;
  diagnostics: QueryDiagnostic[];
  ports: FeaturePortReadV1[];
}

export interface FeaturePortOutputReadValidationResultV1 {
  ok: boolean;
  code: FeaturePortReadErrorCode | null;
  diagnostics: QueryDiagnostic[];
  output?: FeaturePortOutputReadV1;
}

// =============================================================================
// Strict primitives (local; canonical parsers stay authoritative)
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

/**
 * Copy only own enumerable **data** properties into a null-prototype record.
 * An inherited `Object.prototype` value must never satisfy a required field,
 * and an own accessor is rejected instead of being invoked during validation.
 */
function expectRecord(
  value: unknown,
  path: string,
  code: FeaturePortReadErrorCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new FeaturePortReadError(code, path, 'Expected a plain object');
  }
  const copy: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new FeaturePortReadError(
        code,
        `${path}.${key}`,
        'Contract fields must be own enumerable data properties',
      );
    }
    copy[key] = descriptor.value;
  }
  return copy;
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: FeaturePortReadErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new FeaturePortReadError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: FeaturePortReadErrorCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new FeaturePortReadError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new FeaturePortReadError(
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
  code: FeaturePortReadErrorCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new FeaturePortReadError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  code: FeaturePortReadErrorCode,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new FeaturePortReadError(code, path, 'Expected a non-negative integer');
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: FeaturePortReadErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new FeaturePortReadError(code, path, `Expected one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

/**
 * Normalize a failure from a canonical parser into this module's error class.
 * Codes and paths are preserved verbatim; the namespace never changes.
 */
function rethrow(error: unknown): never {
  if (error instanceof FeaturePortReadError) throw error;
  if (
    error instanceof HistorySchemaError ||
    error instanceof HistoryPortSchemaError ||
    error instanceof HistoryContractError
  ) {
    throw new FeaturePortReadError(error.code, error.path, error.message);
  }
  throw error;
}

function runNormalized<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    rethrow(error);
  }
}

function diagnosticOf(error: FeaturePortReadError): QueryDiagnostic {
  return diagnostic(error.code, error.message, error.path);
}

function failure<T extends {
  ok: boolean;
  code: FeaturePortReadErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown, fallback: FeaturePortReadErrorCode): T {
  if (error instanceof FeaturePortReadError) {
    return { ...base, ok: false, code: error.code, diagnostics: [diagnosticOf(error)] };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return { ...base, ok: false, code: fallback, diagnostics: [diagnostic(fallback, message)] };
}

// =============================================================================
// outputRevision domain / policy
// =============================================================================

export interface FeaturePortReadRevisionOptionsV1 {
  /**
   * Explicit opt-in boundary adapter for the canonical decimal wire form
   * (`^[1-9][0-9]*$`). Reference-executor revisions and every other string
   * still fail closed.
   */
  readonly allowCanonicalWireString?: boolean;
}

function parseRevisionOptions(value: unknown): FeaturePortReadRevisionOptionsV1 {
  if (value === undefined) return {};
  const obj = expectRecord(value, 'options', 'feature-port-read/invalid-options');
  rejectUnknownKeys(
    obj,
    ['allowCanonicalWireString'],
    'options',
    'feature-port-read/invalid-options',
  );
  if (obj.allowCanonicalWireString === undefined) return {};
  if (typeof obj.allowCanonicalWireString !== 'boolean') {
    throw new FeaturePortReadError(
      'feature-port-read/invalid-options',
      'options.allowCanonicalWireString',
      'allowCanonicalWireString must be a boolean when present',
    );
  }
  return { allowCanonicalWireString: obj.allowCanonicalWireString };
}

/**
 * Strict canonical revision for the read slice: a positive integer in
 * `1..OUTPUT_REVISION_MAX`. Strings are rejected unless the caller explicitly
 * opts into the canonical decimal wire adapter; reference-executor strings
 * (`featureId:portId:revN`, `ca:<hash>`, `v<def>.p<params>`) can never pass.
 */
export function parseFeaturePortReadRevisionV1(
  value: unknown,
  options: FeaturePortReadRevisionOptionsV1 = {},
  path = 'revision',
): OutputRevision {
  const parsedOptions = parseRevisionOptions(options);
  if (typeof value === 'string') {
    if (parsedOptions.allowCanonicalWireString !== true) {
      throw new FeaturePortReadError(
        'feature-port-read/string-revision-rejected',
        path,
        'String output revisions are not canonical. Reference-executor revisions (featureId:portId:revN, ca:<hash>, v<def>.p<params>) are reference-only and require an explicit adapter; use the canonical number or opt in to the canonical decimal wire form',
      );
    }
    return runNormalized(() => parseOutputRevisionWire(value, path));
  }
  return runNormalized(() => parseOutputRevision(value, path));
}

/**
 * Explicit policy helper: the same logical output's canonical integer
 * revision is **non-decreasing** across evaluations. Equal values are allowed
 * (`stable-per-version` / `content-addressed` reuse); regressions fail closed.
 * This is never applied implicitly by a read parser.
 */
export function assertNonDecreasingOutputRevisionV1(
  previous: unknown,
  next: unknown,
  path = 'revision',
): void {
  const before = parseFeaturePortReadRevisionV1(previous, {}, `${path}.previous`);
  const after = parseFeaturePortReadRevisionV1(next, {}, `${path}.next`);
  if (after < before) {
    throw new FeaturePortReadError(
      'feature-port-read/revision-regression',
      path,
      `outputRevision must be non-decreasing: ${before} -> ${after}`,
    );
  }
}

// =============================================================================
// Manifest / FeatureOutputPort vocabulary mapping
// =============================================================================

export interface FeaturePortKindMappingOptionsV1 {
  /**
   * Concrete canonical body kind for the ambiguous logical `curve` port
   * (`wire` = topological edge body, `curve` = non-body curve). Required when
   * a definition/manifest port declares `curve`; never guessed.
   */
  readonly curveBodyKind?: 'wire' | 'curve';
}

function parseKindOptions(
  value: unknown,
  path: string,
): FeaturePortKindMappingOptionsV1 {
  if (value === undefined) return {};
  const obj = expectRecord(value, path, 'feature-port-read/invalid-options');
  rejectUnknownKeys(obj, ['curveBodyKind'], path, 'feature-port-read/invalid-options');
  if (obj.curveBodyKind === undefined) return {};
  if (obj.curveBodyKind !== 'wire' && obj.curveBodyKind !== 'curve') {
    throw new FeaturePortReadError(
      'feature-port-read/invalid-options',
      `${path}.curveBodyKind`,
      'curveBodyKind must be "wire" or "curve" when present',
    );
  }
  return { curveBodyKind: obj.curveBodyKind };
}

/**
 * Map the manifest / S5-03 logical output vocabulary
 * (`body`/`sheet`/`curve`/`plane`) to a canonical `BodyKind`.
 *
 * `body -> solid`, `sheet -> sheet`, `plane -> plane`; `curve` is ambiguous
 * (`wire` or `curve`) and requires an explicit `curveBodyKind`. Unknown values
 * fail closed; `point`/`mateConnector`/`composite` are not expressible in this
 * vocabulary and are never guessed.
 */
export function bodyKindFromFeaturePortOutputKindV1(
  kind: unknown,
  options: FeaturePortKindMappingOptionsV1 = {},
  path = 'kind',
): BodyKind {
  const parsedOptions = parseKindOptions(options, 'options');
  switch (kind) {
    case 'body':
      return 'solid';
    case 'sheet':
      return 'sheet';
    case 'plane':
      return 'plane';
    case 'curve':
      if (parsedOptions.curveBodyKind !== undefined) {
        return parsedOptions.curveBodyKind;
      }
      throw new FeaturePortReadError(
        'feature-port-read/ambiguous-curve-kind',
        path,
        'Logical "curve" ports resolve to wire or curve; supply curveBodyKind explicitly',
      );
    default:
      throw new FeaturePortReadError(
        'feature-port-read/unknown-output-kind',
        path,
        `Unknown manifest/S5-03 output kind ${JSON.stringify(kind) ?? 'undefined'}; expected one of: ${FEATURE_OUTPUT_KINDS.join(', ')}`,
      );
  }
}

/** Validate a value that is already expected to be a canonical `BodyKind`. */
export function canonicalBodyKindV1(value: unknown, path = 'kind'): BodyKind {
  if (typeof value === 'string' && (OUTPUT_REF_KINDS as readonly string[]).includes(value)) {
    return value as BodyKind;
  }
  throw new FeaturePortReadError(
    'feature-port-read/unknown-output-kind',
    path,
    `Unknown canonical body kind ${JSON.stringify(value) ?? 'undefined'}; expected one of: ${OUTPUT_REF_KINDS.join(', ')}`,
  );
}

/**
 * Map manifest / S5-03 cardinality (`one`/`many`) onto the canonical read
 * cardinality: `one -> {1,1}`, `many -> {1,null}`. Unknown values fail closed.
 */
export function cardinalityFromFeaturePortCardinalityV1(
  cardinality: unknown,
  path = 'cardinality',
): HistoryPortCardinalityV1 {
  if (cardinality === 'one') return { min: 1, max: 1 };
  if (cardinality === 'many') return { min: 1, max: null };
  throw new FeaturePortReadError(
    'feature-port-read/unknown-cardinality',
    path,
    'Expected manifest cardinality "one" or "many"',
  );
}

/**
 * Map a `FeatureOutputPort.bodySet` onto read cardinality. Only the exact
 * `{1,1}` (one) and `{1,null}` (many) shapes are expressible; `{0,...}`,
 * `{2,...}` or any other range fail closed instead of being clamped.
 */
export function cardinalityFromBodySetSpecV1(
  bodySet: unknown,
  path = 'bodySet',
): HistoryPortCardinalityV1 {
  const obj = expectRecord(bodySet, path, 'history-schema/invalid-cardinality');
  rejectUnknownKeys(obj, ['min', 'max'], path, 'history-schema/invalid-cardinality');
  const min = expectNonNegativeInteger(obj.min, `${path}.min`, 'history-schema/invalid-cardinality');
  let max: number | null;
  if (obj.max === null) {
    max = null;
  } else {
    max = expectNonNegativeInteger(obj.max, `${path}.max`, 'history-schema/invalid-cardinality');
    if (max < min) {
      throw new FeaturePortReadError(
        'history-schema/invalid-cardinality',
        `${path}.max`,
        'Port cardinality max must be null or greater than or equal to min',
      );
    }
  }
  if (min === 1 && max === 1) return { min: 1, max: 1 };
  if (min === 1 && max === null) return { min: 1, max: null };
  throw new FeaturePortReadError(
    'feature-port-read/unmapped-body-set',
    path,
    `bodySet {min:${min},max:${max === null ? 'null' : max}} has no one/many equivalent; only {1,1} and {1,null} are expressible today`,
  );
}

/** Canonical kind + cardinality shape of a `FeatureOutputPort` definition. */
export interface FeaturePortShapeReadV1 {
  readonly portId: string;
  readonly kind: BodyKind;
  readonly cardinality: HistoryPortCardinalityV1;
}

const FEATURE_OUTPUT_PORT_KEYS = ['portId', 'kind', 'bodySet', 'revision'] as const;

function expectOutputRevisionRule(
  value: unknown,
  path: string,
): OutputRevisionRule {
  if (
    value === 'increment-per-evaluation' ||
    value === 'content-addressed' ||
    value === 'stable-per-version'
  ) {
    return value;
  }
  throw new FeaturePortReadError(
    'history-schema/invalid-port',
    path,
    'Expected one of: increment-per-evaluation, content-addressed, stable-per-version',
  );
}

/**
 * Project a `feature.ts` `FeatureOutputPort` definition onto canonical
 * kind/cardinality. `FeatureOutputPort.kind` is already a `BodyKind`; its
 * `bodySet` must map to `one`/`many`. Role is **not** in this shape: role
 * authority is S5-03 (`FeatureDefinitionPortV1`).
 */
export function featurePortShapeFromFeatureOutputPortV1(
  value: unknown,
  path = 'port',
): FeaturePortShapeReadV1 {
  const obj = expectRecord(value, path, 'history-schema/invalid-port');
  rejectUnknownKeys(obj, FEATURE_OUTPUT_PORT_KEYS, path, 'history-schema/invalid-port');
  const portId = expectNonEmptyString(obj.portId, `${path}.portId`, 'history-schema/invalid-port');
  runNormalized(() => parseHistoryPortIdV1(portId, `${path}.portId`));
  const kind = canonicalBodyKindV1(obj.kind, `${path}.kind`);
  const cardinality = cardinalityFromBodySetSpecV1(obj.bodySet, `${path}.bodySet`);
  expectOutputRevisionRule(obj.revision, `${path}.revision`);
  return { portId, kind, cardinality };
}

// =============================================================================
// Owner / definition-port parsing
// =============================================================================

/**
 * Owner of a feature port. Canonical definition ports always use a
 * `FeatureInstanceId`; `legacyStableId` is only valid on the explicit legacy
 * read projection.
 */
export interface FeaturePortReadOwnerV1 {
  readonly featureId: string;
  readonly featureIdKind: HistoryPortFeatureIdKind;
}

const OWNER_KEYS = ['featureId', 'featureIdKind'] as const;

function parseOwner(value: unknown, path: string): FeaturePortReadOwnerV1 {
  const obj = expectRecord(value, path, 'feature-port-read/invalid-options');
  rejectUnknownKeys(obj, OWNER_KEYS, path, 'feature-port-read/invalid-options');
  const featureId = expectNonEmptyString(obj.featureId, `${path}.featureId`, 'feature-port-read/invalid-options');
  const featureIdKind = expectEnum(
    obj.featureIdKind,
    HISTORY_PORT_FEATURE_ID_KINDS,
    `${path}.featureIdKind`,
    'feature-port-read/invalid-options',
  );
  if (featureIdKind !== 'featureInstanceId') {
    throw new FeaturePortReadError(
      'history-schema/port-owner-mismatch',
      `${path}.featureIdKind`,
      'Definition ports belong to a canonical FeatureInstanceId owner; legacyStableId exists only on the explicit legacy read projection',
    );
  }
  return { featureId, featureIdKind };
}

interface ParsedFeatureDefinitionPortV1 {
  readonly portId: string;
  readonly kind: FeatureDefinitionOutputKind;
  readonly cardinality: 'one' | 'many';
  readonly role: HistoryPortRole;
}

const DEFINITION_PORT_KEYS = ['portId', 'kind', 'cardinality', 'role'] as const;

function parseFeatureDefinitionPortV1(
  value: unknown,
  path: string,
): ParsedFeatureDefinitionPortV1 {
  const obj = expectRecord(value, path, 'feature-definition/invalid-field');
  rejectUnknownKeys(obj, DEFINITION_PORT_KEYS, path, 'feature-definition/invalid-field');
  const portId = expectNonEmptyString(
    obj.portId,
    `${path}.portId`,
    'feature-definition/invalid-field',
  );
  runNormalized(() => parseHistoryPortIdV1(portId, `${path}.portId`));
  const kind = expectEnum(
    obj.kind,
    FEATURE_OUTPUT_KINDS,
    `${path}.kind`,
    'feature-definition/invalid-field',
  );
  const cardinality = expectEnum(
    obj.cardinality,
    ['one', 'many'] as const,
    `${path}.cardinality`,
    'feature-definition/invalid-field',
  );
  const role = expectEnum(
    obj.role,
    HISTORY_PORT_ROLES,
    `${path}.role`,
    'feature-definition/invalid-field',
  );
  return { portId, kind, cardinality, role };
}

function assertPortRoleRulesV1(
  ports: readonly { readonly portId: string; readonly role: HistoryPortRole }[],
  path: string,
  multipleMainCode: FeaturePortReadErrorCode,
): void {
  for (const [index, port] of ports.entries()) {
    if (port.portId === LEGACY_MAIN_PORT_ID && port.role !== 'main') {
      throw new FeaturePortReadError(
        'history-schema/port-role-conflict',
        `${path}[${index}].role`,
        'The reserved portId "main" is valid only with role "main"',
      );
    }
  }
  if (ports.length === 1 && ports[0].role !== 'main') {
    throw new FeaturePortReadError(
      'history-schema/single-output-requires-main',
      `${path}[0].role`,
      'A single-output feature must project its only port as main',
    );
  }
  const mainPorts = ports.filter((port) => port.role === 'main').length;
  if (mainPorts > 1) {
    throw new FeaturePortReadError(
      multipleMainCode,
      path,
      'A row may declare at most one main port',
    );
  }
}

function canonicalPortFromParts(
  parts: {
    readonly featureId: string;
    readonly featureIdKind: HistoryPortFeatureIdKind;
    readonly portId: string;
    readonly revision: OutputRevision;
    readonly kind: BodyKind;
    readonly cardinality: HistoryPortCardinalityV1;
    readonly role: HistoryPortRole;
  },
  path: string,
): FeaturePortReadV1 {
  // Final gate: the canonical S2-01 parser validates owner opacity, kind,
  // cardinality and the revision domain; our parser adds portId syntax and the
  // one-way reserved `main` role rule.
  return parseFeaturePortReadV1(parts, path);
}

// =============================================================================
// S5-03 FeatureDefinitionPortV1 -> FeaturePortReadV1
// =============================================================================

export interface FeaturePortReadFromDefinitionOptionsV1
  extends FeaturePortKindMappingOptionsV1 {
  readonly owner: FeaturePortReadOwnerV1;
  /** Canonical per-port revision for this single-port mapping. */
  readonly revision: unknown;
}

interface ParsedFromDefinitionOptions {
  readonly owner: FeaturePortReadOwnerV1;
  readonly revision: unknown;
  readonly curveBodyKind?: 'wire' | 'curve';
}

function parseFromDefinitionOptions(
  value: unknown,
  path: string,
): ParsedFromDefinitionOptions {
  const obj = expectRecord(value, path, 'feature-port-read/invalid-options');
  rejectUnknownKeys(
    obj,
    ['owner', 'revision', 'curveBodyKind'],
    path,
    'feature-port-read/invalid-options',
  );
  if (!('revision' in obj)) {
    throw new FeaturePortReadError(
      'feature-port-read/invalid-options',
      `${path}.revision`,
      'revision is required',
    );
  }
  const owner = parseOwner(obj.owner, `${path}.owner`);
  const kindOptions = parseKindOptions(
    obj.curveBodyKind === undefined ? undefined : { curveBodyKind: obj.curveBodyKind },
    path,
  );
  return {
    owner,
    revision: obj.revision,
    ...(kindOptions.curveBodyKind === undefined
      ? {}
      : { curveBodyKind: kindOptions.curveBodyKind }),
  };
}

/**
 * Map one S5-03 `FeatureDefinitionPortV1` (definition authority, branch A) to
 * a canonical read port. The definition supplies portId/kind/cardinality/role;
 * the caller supplies the owner identity and the current canonical revision.
 * A `legacyStableId` owner fails closed.
 */
export function featurePortReadFromDefinitionPortV1(
  port: unknown,
  options: FeaturePortReadFromDefinitionOptionsV1,
  path = 'port',
): FeaturePortReadV1 {
  const parsedOptions = parseFromDefinitionOptions(options, 'options');
  const parsedPort = parseFeatureDefinitionPortV1(port, path);
  assertPortRoleRulesV1([parsedPort], path, 'feature-definition/multiple-main-ports');
  const revision = parseFeaturePortReadRevisionV1(
    parsedOptions.revision,
    {},
    `${path}.revision`,
  );
  const kind = bodyKindFromFeaturePortOutputKindV1(
    parsedPort.kind,
    parsedOptions.curveBodyKind === undefined
      ? {}
      : { curveBodyKind: parsedOptions.curveBodyKind },
    `${path}.kind`,
  );
  const cardinality = cardinalityFromFeaturePortCardinalityV1(
    parsedPort.cardinality,
    `${path}.cardinality`,
  );
  return canonicalPortFromParts(
    {
      featureId: parsedOptions.owner.featureId,
      featureIdKind: parsedOptions.owner.featureIdKind,
      portId: parsedPort.portId,
      revision,
      kind,
      cardinality,
      role: parsedPort.role,
    },
    path,
  );
}

export interface FeaturePortReadsFromDefinitionOptionsV1
  extends FeaturePortKindMappingOptionsV1 {
  readonly owner: FeaturePortReadOwnerV1;
  /** Canonical revision for one port id; must return a canonical number. */
  readonly revisionForPort: (portId: string) => unknown;
}

interface ParsedReadsFromDefinitionOptions {
  readonly owner: FeaturePortReadOwnerV1;
  readonly revisionForPort: (portId: string) => unknown;
  readonly curveBodyKind?: 'wire' | 'curve';
}

function parseReadsFromDefinitionOptions(
  value: unknown,
  path: string,
): ParsedReadsFromDefinitionOptions {
  const obj = expectRecord(value, path, 'feature-port-read/invalid-options');
  rejectUnknownKeys(
    obj,
    ['owner', 'revisionForPort', 'curveBodyKind'],
    path,
    'feature-port-read/invalid-options',
  );
  if (typeof obj.revisionForPort !== 'function') {
    throw new FeaturePortReadError(
      'feature-port-read/invalid-options',
      `${path}.revisionForPort`,
      'revisionForPort must be a function returning the canonical revision for a port id',
    );
  }
  const owner = parseOwner(obj.owner, `${path}.owner`);
  const kindOptions = parseKindOptions(
    obj.curveBodyKind === undefined ? undefined : { curveBodyKind: obj.curveBodyKind },
    path,
  );
  return {
    owner,
    revisionForPort: obj.revisionForPort as (portId: string) => unknown,
    ...(kindOptions.curveBodyKind === undefined
      ? {}
      : { curveBodyKind: kindOptions.curveBodyKind }),
  };
}

/**
 * Map a complete S5-03 definition port list to canonical read ports.
 *
 * The list must be the feature's complete definition port list: a partial
 * subset would make the single-output `main` rule meaningless. Duplicate port
 * ids, more than one `main` and a single non-main port fail closed with the
 * exact `feature-definition/*` / `history-schema/*` codes from WP-03 §4.
 */
export function featurePortReadsFromDefinitionPortsV1(
  ports: unknown,
  options: FeaturePortReadsFromDefinitionOptionsV1,
  path = 'ports',
): FeaturePortReadV1[] {
  const parsedOptions = parseReadsFromDefinitionOptions(options, 'options');
  const rawPorts = expectArray(ports, path, 'feature-definition/invalid-field');
  if (rawPorts.length === 0) {
    throw new FeaturePortReadError(
      'feature-definition/invalid-field',
      path,
      'A definition read projection requires at least one output port',
    );
  }
  const parsedPorts = rawPorts.map((port, index) =>
    parseFeatureDefinitionPortV1(port, `${path}[${index}]`));

  const seenPortIds = new Set<string>();
  for (const [index, port] of parsedPorts.entries()) {
    if (seenPortIds.has(port.portId)) {
      throw new FeaturePortReadError(
        'feature-definition/duplicate-port',
        `${path}[${index}].portId`,
        `Duplicate portId ${port.portId} on one definition`,
      );
    }
    seenPortIds.add(port.portId);
  }

  assertPortRoleRulesV1(parsedPorts, path, 'feature-definition/multiple-main-ports');

  return parsedPorts.map((port, index) => {
    const revision = parseFeaturePortReadRevisionV1(
      parsedOptions.revisionForPort(port.portId),
      {},
      `${path}[${index}].revision`,
    );
    const kind = bodyKindFromFeaturePortOutputKindV1(
      port.kind,
      parsedOptions.curveBodyKind === undefined
        ? {}
        : { curveBodyKind: parsedOptions.curveBodyKind },
      `${path}[${index}].kind`,
    );
    const cardinality = cardinalityFromFeaturePortCardinalityV1(
      port.cardinality,
      `${path}[${index}].cardinality`,
    );
    return canonicalPortFromParts(
      {
        featureId: parsedOptions.owner.featureId,
        featureIdKind: parsedOptions.owner.featureIdKind,
        portId: port.portId,
        revision,
        kind,
        cardinality,
        role: port.role,
      },
      `${path}[${index}]`,
    );
  });
}

// =============================================================================
// S2 HistoryPortV1 -> FeaturePortReadV1
// =============================================================================

/**
 * Strictly parse a canonical read port. Delegates to the S2-01
 * `parseHistoryPortV1` (owner/kind/cardinality/revision domain) and adds the
 * S2-02 port-id syntax plus the one-way `portId:"main"` role rule.
 */
export function parseFeaturePortReadV1(
  value: unknown,
  path = 'port',
): FeaturePortReadV1 {
  const parsed = runNormalized(() => parseHistoryPortV1(value, path));
  runNormalized(() => parseHistoryPortIdV1(parsed.portId, `${path}.portId`));
  if (parsed.portId === LEGACY_MAIN_PORT_ID && parsed.role !== 'main') {
    throw new FeaturePortReadError(
      'history-schema/port-role-conflict',
      `${path}.role`,
      'The reserved portId "main" is valid only with role "main"',
    );
  }
  return parsed;
}

/**
 * Explicit S2 `HistoryPortV1` -> read projection mapping. Because
 * `FeaturePortReadV1` is an alias of `HistoryPortV1`, this is a validating
 * identity projection: no field is re-derived or renamed.
 */
export function featurePortReadFromHistoryPortV1(
  value: unknown,
  path = 'port',
): FeaturePortReadV1 {
  return parseFeaturePortReadV1(value, path);
}

/**
 * Strictly parse a feature's complete port list.
 *
 * - one producer per `{featureId, portId}` within the list (duplicate portId →
 *   `history-schema/duplicate-port`);
 * - all ports share one owner (`history-schema/port-owner-mismatch`);
 * - single port must be `main`; multi-port allows zero or one `main`
 *   (`history-schema/multiple-main-ports`); `portId:"main"` requires role main.
 *
 * Whole-tree single-producer validation stays owned by
 * `validateHistoryTreeV1`; this list parser is per-feature only.
 */
export function parseFeaturePortReadListV1(
  value: unknown,
  path = 'ports',
): FeaturePortReadV1[] {
  const raw = expectArray(value, path, 'history-schema/invalid-port');
  const ports = raw.map((port, index) =>
    parseFeaturePortReadV1(port, `${path}[${index}]`));

  const seenPortIds = new Set<string>();
  let ownerKey: string | undefined;
  for (const [index, port] of ports.entries()) {
    if (seenPortIds.has(port.portId)) {
      throw new FeaturePortReadError(
        'history-schema/duplicate-port',
        `${path}[${index}].portId`,
        `Duplicate portId ${port.portId} on one feature; a port has exactly one producer`,
      );
    }
    seenPortIds.add(port.portId);
    const nextOwnerKey = JSON.stringify([port.featureIdKind, port.featureId]);
    if (ownerKey === undefined) {
      ownerKey = nextOwnerKey;
    } else if (ownerKey !== nextOwnerKey) {
      throw new FeaturePortReadError(
        'history-schema/port-owner-mismatch',
        `${path}[${index}].featureId`,
        'All ports in one feature read list must share the same owner identity',
      );
    }
  }

  assertPortRoleRulesV1(ports, path, 'history-schema/multiple-main-ports');
  return ports;
}

/** Result-oriented wrapper for one read port. */
export function validateFeaturePortReadV1(
  value: unknown,
  path = 'port',
): FeaturePortReadValidationResultV1 {
  const base: FeaturePortReadValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return { ok: true, code: null, diagnostics: [], port: parseFeaturePortReadV1(value, path) };
  } catch (error) {
    return failure(base, error, 'feature-port-read/invalid-port');
  }
}

/** Result-oriented wrapper for a per-feature read port list. */
export function validateFeaturePortReadListV1(
  value: unknown,
  path = 'ports',
): FeaturePortReadListValidationResultV1 {
  const base: FeaturePortReadListValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
    ports: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      ports: parseFeaturePortReadListV1(value, path),
    };
  } catch (error) {
    return failure(base, error, 'feature-port-read/invalid-port');
  }
}

// =============================================================================
// FeaturePortOutputReadV1 (canonical OutputRef + validity)
// =============================================================================

const FEATURE_PORT_OUTPUT_READ_KEYS = [
  'portId',
  'output',
  'validity',
  'lastHealthyOutputRevision',
] as const;

/**
 * Strictly parse the read-side output wrapper. The `output` field is parsed by
 * the canonical `parseOutputRef`; this wrapper only checks the declared
 * portId match, the validity vocabulary and the display-only last-healthy
 * rule (`lastHealthy < current`, never a current fallback).
 */
export function parseFeaturePortOutputReadV1(
  value: unknown,
  path = 'output',
): FeaturePortOutputReadV1 {
  const obj = expectRecord(value, path, 'feature-port-read/invalid-output');
  rejectUnknownKeys(
    obj,
    FEATURE_PORT_OUTPUT_READ_KEYS,
    path,
    'feature-port-read/invalid-output',
  );
  const portId = expectNonEmptyString(
    obj.portId,
    `${path}.portId`,
    'feature-port-read/invalid-output',
  );
  const output = runNormalized(() => parseOutputRef(obj.output, `${path}.output`));
  if (output.portId !== portId) {
    throw new FeaturePortReadError(
      'feature-port-read/invalid-output',
      `${path}.portId`,
      'Declared portId must match output.portId',
    );
  }
  const validity: OutputValidity = expectEnum(
    obj.validity,
    OUTPUT_VALIDITIES,
    `${path}.validity`,
    'feature-port-read/invalid-output',
  );
  let lastHealthyOutputRevision: OutputRevision | undefined;
  if (obj.lastHealthyOutputRevision !== undefined) {
    lastHealthyOutputRevision = runNormalized(() =>
      parseOutputRevision(obj.lastHealthyOutputRevision, `${path}.lastHealthyOutputRevision`));
    if (lastHealthyOutputRevision >= output.outputRevision) {
      throw new FeaturePortReadError(
        'feature-port-read/invalid-output',
        `${path}.lastHealthyOutputRevision`,
        'lastHealthyOutputRevision must precede the current outputRevision; a current revision is never a healthy fallback',
      );
    }
  }
  return {
    portId,
    output,
    validity,
    ...(lastHealthyOutputRevision === undefined
      ? {}
      : { lastHealthyOutputRevision }),
  };
}

/** Result-oriented wrapper for the output read shape. */
export function validateFeaturePortOutputReadV1(
  value: unknown,
  path = 'output',
): FeaturePortOutputReadValidationResultV1 {
  const base: FeaturePortOutputReadValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      output: parseFeaturePortOutputReadV1(value, path),
    };
  } catch (error) {
    return failure(base, error, 'feature-port-read/invalid-output');
  }
}

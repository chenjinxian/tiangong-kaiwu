/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Per-feature ParamsEnvelope v2 plus the FeatureOp -> FeatureInstance
 * projection contract (Phase 0 T1-B; ADR-MAP-03/04/08, AG1-BIS-SCHEMA design
 * §2.5/§3.1/§3.8).
 *
 * # Scope and non-claims
 *
 * Pure additive contract types and deterministic validators. This module does
 * **not** modify `LubanFeatureRpcInterface`, register RPC methods, write BIS,
 * call an evaluator or migrate a document. It defines the adapter envelope and
 * the fail-closed projection rules a future MS write path must satisfy.
 *
 * # ParamsEnvelope invariants
 *
 * - One feature has at most one ParamsEnvelope. `paramsVersion` must be `2`
 *   for the envelope; a v1 feature has legacy inline params and no envelope.
 *   Unknown future versions fail closed.
 * - `paramsDigest` is `sha256:<64 lowercase hex>` over the canonical JSON of
 *   `params`; a mismatch fails closed.
 * - Unknown top-level keys in `params` are `passthrough` for a v2 write; a
 *   `reject` policy is readable but cannot be written as the feature envelope.
 *   Semantic-strict subtrees (QuerySpec/SelectionSpec) keep their own strict
 *   validators and are not relaxed here.
 * - `params` must be canonical JSON: finite numbers, no `undefined`, no class
 *   instances, no functions/symbols/bigints.
 * - Authored `ParamValue` kinds `"any"`/`"any-readonly"` anywhere in `params`
 *   fail closed on build, parse and projection (`params-envelope/authored-any`).
 *   Legacy Any rows are a read-only projection (`projectLegacyAnyRowForRead`)
 *   and are never a writable v2 params fact.
 * - Prototype-named own keys (`__proto__`, `constructor`, `prototype`) are
 *   ordinary data keys for passthrough params. Canonicalization uses
 *   null-prototype objects so these keys are preserved in the digest instead
 *   of being silently dropped by the `Object.prototype.__proto__` setter.
 *
 * # FeatureOp projection invariants
 *
 * - The projection adapter is the boundary between the legacy RPC FeatureOp
 *   envelope and the canonical FeatureInstance/HistoryRow contract. The RPC
 *   type itself is unchanged.
 * - Only `insertFeature`, `updateParams`, `deleteFeature`,
 *   `setFeatureSuppressed` and `reorderFeature` project to a FeatureInstance /
 *   feature history target in this slice. Sketch/variable/undo ops need their
 *   own history-row adapters and fail closed here.
 * - A legacy RPC `featureId` is not identity. Feature-targeting ops require an
 *   explicit `legacyFeatureId -> featureInstanceId` resolution supplied by MS;
 *   missing or mismatched resolution fails closed with zero projection.
 * - Legacy storage handles (`targetBodyId` / `targetBodyIds`) are never
 *   converted into a persistent identity. They are rejected unless the caller
 *   explicitly opts into recording them as non-identity gate tokens.
 * - A v1 or v3+ params version fails closed: this adapter writes only v2
 *   envelopes. Legacy documents stay on the legacy read/write path.
 */

import {
  type FeatureDefinition,
  type FeatureInstance,
  type FeatureVersionPin,
  type ParamValue,
  parseFeatureInstance,
  type RecipeVersionPin,
} from './feature.js';
import {
  type FeatureInstancePath,
  type HistoryRow,
  type HistoryRowInputRef,
  type HistoryRowOutputRef,
  isRowId,
  parseHistoryRow,
  type RowId,
} from './history-contract.js';
import { type FeatureInstanceId, isOpaquePersistentId } from './identity.js';
import { stableStringifyJson } from './canonical-json.js';
import { sha256Hex } from './sha256.js';
import {
  diagnostic,
  type QueryDiagnostic,
  type SelectionInput,
} from './query.js';

// =============================================================================
// ParamsEnvelope
// =============================================================================

/** The only params envelope version projected by this contract. */
export const PARAMS_ENVELOPE_VERSION = 2;

export const PARAMS_UNKNOWN_KEY_POLICIES = Object.freeze([
  'passthrough',
  'reject',
] as const);

export type ParamsUnknownKeyPolicy = (typeof PARAMS_UNKNOWN_KEY_POLICIES)[number];

export interface ParamsEnvelope {
  readonly paramsVersion: 2;
  /** Canonical JSON params; unknown top-level keys are governed by the policy. */
  readonly params: Record<string, ParamValue>;
  /** `sha256:<64 lowercase hex>` canonical digest. */
  readonly paramsDigest: string;
  readonly unknownKeyPolicy: ParamsUnknownKeyPolicy;
}

export type ParamsEnvelopeErrorCode =
  | 'params-envelope/invalid'
  | 'params-envelope/unknown-key'
  | 'params-envelope/unsupported-version'
  | 'params-envelope/legacy-not-envelope'
  | 'params-envelope/digest-mismatch'
  | 'params-envelope/unknown-key-policy'
  | 'params-envelope/invalid-json'
  | 'params-envelope/authored-any';

/** Locale-neutral structured failure for ParamsEnvelope/projection. */
export class ParamsEnvelopeError extends Error {
  public constructor(
    public readonly code: ParamsEnvelopeErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'ParamsEnvelopeError';
  }
}

export interface ParamsEnvelopeValidationResult {
  ok: boolean;
  code: ParamsEnvelopeErrorCode | null;
  diagnostics: QueryDiagnostic[];
  envelope?: ParamsEnvelope;
}

export interface ParamsEnvelopeBuildOptions {
  unknownKeyPolicy?: ParamsUnknownKeyPolicy;
}

const PARAMS_ENVELOPE_KEYS = [
  'paramsVersion',
  'params',
  'paramsDigest',
  'unknownKeyPolicy',
] as const;

/**
 * F-02: the only canonical `paramsDigest` form. The prefix is the algorithm
 * tag; comparisons are exact (no trim, no case folding, no bare-hex equality).
 */
export const PARAMS_DIGEST_PREFIX = 'sha256:';

export const PARAMS_DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;

const BARE_SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

/** True only for the canonical self-describing digest form. */
export function isParamsDigest(value: unknown): value is string {
  return typeof value === 'string' && PARAMS_DIGEST_PATTERN.test(value);
}

/** Strict canonical parser; a bare hash or an uppercased hex is rejected. */
export function parseParamsDigest(value: unknown, path = 'paramsDigest'): string {
  if (!isParamsDigest(value)) {
    throw new ParamsEnvelopeError(
      'params-envelope/digest-mismatch',
      path,
      'paramsDigest must be sha256:<64 lowercase hex>',
    );
  }
  return value;
}

export interface ParamsDigestValidationResult {
  ok: boolean;
  code: ParamsEnvelopeErrorCode | null;
  diagnostics: QueryDiagnostic[];
  digest?: string;
}

/** Result-oriented wrapper for `parseParamsDigest`. */
export function validateParamsDigest(
  value: unknown,
  path = 'paramsDigest',
): ParamsDigestValidationResult {
  try {
    const digest = parseParamsDigest(value, path);
    return { ok: true, code: null, diagnostics: [], digest };
  } catch (error) {
    if (error instanceof ParamsEnvelopeError) {
      return {
        ok: false,
        code: error.code,
        diagnostics: [diagnostic(error.code, error.message, error.path)],
      };
    }
    return {
      ok: false,
      code: 'params-envelope/invalid',
      diagnostics: [diagnostic('params-envelope/invalid', error instanceof Error ? error.message : String(error), path)],
    };
  }
}

/**
 * Module-internal primitive for the verified legacy read adapter below.
 *
 * A bare 64hex value is never accepted at the canonical `paramsDigest`
 * boundary. This helper only adds the algorithm prefix; it cannot verify the
 * hash, so it is deliberately not exported. Callers must use
 * `adoptLegacyBareParamsDigest`, which recomputes and requires an exact match.
 */
function paramsDigestFromLegacyBareHex(
  value: unknown,
  path = 'paramsDigest',
): string {
  if (typeof value !== 'string' || !BARE_SHA256_HEX_PATTERN.test(value)) {
    throw new ParamsEnvelopeError(
      'params-envelope/digest-mismatch',
      path,
      'A legacy bare paramsDigest must be 64 lowercase hex characters',
    );
  }
  return `${PARAMS_DIGEST_PREFIX}${value}`;
}

/**
 * Legacy read adapter: accept a bare 64hex digest only when recomputing over
 * the supplied params produces exactly that value; normalize to the canonical
 * prefixed form in memory. New writes always use `computeParamsDigest`.
 */
export function adoptLegacyBareParamsDigest(
  value: unknown,
  params: unknown,
  path = 'paramsDigest',
): string {
  const normalized = paramsDigestFromLegacyBareHex(value, path);
  const expected = computeParamsDigest(params);
  if (normalized !== expected) {
    throw new ParamsEnvelopeError(
      'params-envelope/digest-mismatch',
      path,
      'Legacy bare paramsDigest does not match the canonical params digest',
    );
  }
  return expected;
}

// =============================================================================
// Canonical JSON params
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function parseParamValue(value: unknown, path: string, depth = 0): ParamValue {
  if (depth > 64) {
    throw new ParamsEnvelopeError('params-envelope/invalid-json', path, 'Parameter nesting is too deep');
  }
  if (value === null) return null;
  switch (typeof value) {
    case 'boolean':
    case 'string':
      return value;
    case 'number':
      if (!Number.isFinite(value)) {
        throw new ParamsEnvelopeError('params-envelope/invalid-json', path, 'Non-finite numbers are not canonical JSON');
      }
      return value;
    case 'object': {
      if (Array.isArray(value)) {
        // Iterate by index so a sparse hole is treated as `undefined` and
        // rejected instead of silently becoming `null` in the digest.
        const items: ParamValue[] = [];
        for (let index = 0; index < value.length; index++) {
          if (!(index in value) || value[index] === undefined) {
            throw new ParamsEnvelopeError('params-envelope/invalid-json', `${path}[${index}]`, 'undefined is not canonical JSON');
          }
          items.push(parseParamValue(value[index], `${path}[${index}]`, depth + 1));
        }
        return items;
      }
      if (!isPlainObject(value)) {
        throw new ParamsEnvelopeError('params-envelope/invalid-json', path, 'Expected a plain JSON object');
      }
      // Null prototype preserves own keys named `__proto__`/`constructor`/
      // `prototype` as data; `{}` would invoke the `__proto__` setter and
      // silently drop the key from passthrough params and the digest.
      const result: Record<string, ParamValue> = Object.create(null);
      for (const key of Object.keys(value)) {
        result[key] = parseParamValue(value[key], `${path}.${key}`, depth + 1);
      }
      return result;
    }
    default:
      throw new ParamsEnvelopeError(
        'params-envelope/invalid-json',
        path,
        `Unsupported parameter type ${typeof value}`,
      );
  }
}

function parseParamsRecord(value: unknown, path = 'params'): Record<string, ParamValue> {
  if (!isPlainObject(value)) {
    throw new ParamsEnvelopeError('params-envelope/invalid', path, 'params must be a plain object');
  }
  return parseParamValue(value, path) as Record<string, ParamValue>;
}

interface AuthoredAnyHit {
  readonly path: string;
  readonly kind: 'any' | 'any-readonly';
}

/**
 * Fail-closed scan for authored Any ParamValue shapes inside params. Any is a
 * legacy read-only passthrough type (`projectLegacyAnyRowForRead`); it is
 * never a writable v2 params fact. This is the envelope-local equivalent of
 * `validateParamValue`'s `kind:"any"|"any-readonly"` rejection: scanning for
 * the exact discriminator avoids rejecting unrelated passthrough params that
 * use a `kind` field for their own (non-ParamValue) vocabulary.
 */
function findAuthoredAnyParam(value: ParamValue, path: string): AuthoredAnyHit | undefined {
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      const hit = findAuthoredAnyParam(value[index], `${path}[${index}]`);
      if (hit !== undefined) return hit;
    }
    return undefined;
  }
  if (value === null || typeof value !== 'object')
    return undefined;
  const record = value as Readonly<Record<string, ParamValue>>;
  const kind = Object.getOwnPropertyDescriptor(record, 'kind');
  if (
    kind !== undefined &&
    'value' in kind &&
    (kind.value === 'any' || kind.value === 'any-readonly')
  ) {
    return { path: `${path}.kind`, kind: kind.value };
  }
  for (const key of Object.keys(record)) {
    const child = record[key];
    if (child === null || typeof child !== 'object')
      continue;
    const hit = findAuthoredAnyParam(child, `${path}.${key}`);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

function assertNoAuthoredAny(params: Record<string, ParamValue>, path: string): void {
  // The top-level `params` record is a field map, not a ParamValue. A field
  // literally named `kind` with the string value "any" is ordinary passthrough
  // data (B1-PARAMS-FIX2 P2-1); only the values are ParamValue candidates.
  for (const key of Object.keys(params)) {
    const hit = findAuthoredAnyParam(params[key], `${path}.${key}`);
    if (hit === undefined) continue;
    throw new ParamsEnvelopeError(
      'params-envelope/authored-any',
      hit.path,
      `Authored ParamValue kind "${hit.kind}" is not allowed in ParamsEnvelope params; legacy Any is a read-only projection`,
    );
  }
}

/**
 * Canonical `sha256:<64 lowercase hex>` digest over the parsed params.
 * This is the single compute entry for F-02; the bare `sha256Hex` primitive
 * never leaks out of this module as a stored digest.
 *
 * The digest is a pure canonical-JSON primitive: it does not enforce
 * ParamValue semantics (e.g. authored Any). `buildParamsEnvelope` and
 * `parseParamsEnvelope` apply the authored-Any rejection before accepting an
 * envelope, so a self-consistent digest over forged params is still rejected
 * on read.
 */
export function computeParamsDigest(params: unknown): string {
  const parsed = parseParamsRecord(params);
  return `${PARAMS_DIGEST_PREFIX}${sha256Hex(stableStringifyJson(parsed))}`;
}

/** Build a v2 envelope and compute its canonical digest. */
export function buildParamsEnvelope(
  params: unknown,
  options: ParamsEnvelopeBuildOptions = {},
): ParamsEnvelope {
  const parsed = parseParamsRecord(params);
  assertNoAuthoredAny(parsed, 'params');
  const unknownKeyPolicy = options.unknownKeyPolicy ?? 'passthrough';
  if (!(PARAMS_UNKNOWN_KEY_POLICIES as readonly string[]).includes(unknownKeyPolicy)) {
    throw new ParamsEnvelopeError(
      'params-envelope/unknown-key-policy',
      'unknownKeyPolicy',
      'Unknown params unknown-key policy',
    );
  }
  return {
    paramsVersion: PARAMS_ENVELOPE_VERSION,
    params: parsed,
    paramsDigest: computeParamsDigest(parsed),
    unknownKeyPolicy,
  };
}

/** Strictly parse a v2 ParamsEnvelope and re-verify its digest. */
export function parseParamsEnvelope(value: unknown, path = 'paramsEnvelope'): ParamsEnvelope {
  if (!isPlainObject(value)) {
    throw new ParamsEnvelopeError('params-envelope/invalid', path, 'Expected a plain object');
  }
  const allowed = new Set<string>(PARAMS_ENVELOPE_KEYS);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      throw new ParamsEnvelopeError('params-envelope/unknown-key', `${path}.${key}`, `Unknown field "${key}"`);
    }
  }

  const paramsVersion = value.paramsVersion;
  if (paramsVersion === 1) {
    throw new ParamsEnvelopeError(
      'params-envelope/legacy-not-envelope',
      `${path}.paramsVersion`,
      'v1 params are a legacy inline snapshot without a ParamsEnvelope; use the legacy reader',
    );
  }
  if (paramsVersion !== PARAMS_ENVELOPE_VERSION) {
    throw new ParamsEnvelopeError(
      'params-envelope/unsupported-version',
      `${path}.paramsVersion`,
      `Unsupported paramsVersion ${JSON.stringify(paramsVersion) ?? 'undefined'}; only v2 envelopes are projectable`,
    );
  }

  const params = parseParamsRecord(value.params, `${path}.params`);
  assertNoAuthoredAny(params, `${path}.params`);
  const digest = parseParamsDigest(value.paramsDigest, `${path}.paramsDigest`);
  const expected = computeParamsDigest(params);
  if (digest !== expected) {
    throw new ParamsEnvelopeError(
      'params-envelope/digest-mismatch',
      `${path}.paramsDigest`,
      'paramsDigest does not match canonical params',
    );
  }

  const unknownKeyPolicy = value.unknownKeyPolicy;
  if (
    typeof unknownKeyPolicy !== 'string' ||
    !(PARAMS_UNKNOWN_KEY_POLICIES as readonly string[]).includes(unknownKeyPolicy)
  ) {
    throw new ParamsEnvelopeError(
      'params-envelope/unknown-key-policy',
      `${path}.unknownKeyPolicy`,
      'unknownKeyPolicy must be passthrough or reject',
    );
  }

  return {
    paramsVersion: PARAMS_ENVELOPE_VERSION,
    params,
    paramsDigest: digest,
    unknownKeyPolicy: unknownKeyPolicy as ParamsUnknownKeyPolicy,
  };
}

export function validateParamsEnvelope(value: unknown, path = 'paramsEnvelope'): ParamsEnvelopeValidationResult {
  const base: ParamsEnvelopeValidationResult = { ok: false, code: null, diagnostics: [] };
  try {
    const envelope = parseParamsEnvelope(value, path);
    return { ok: true, code: null, diagnostics: [], envelope };
  } catch (error) {
    if (error instanceof ParamsEnvelopeError) {
      return {
        ...base,
        code: error.code,
        diagnostics: [diagnostic(error.code, error.message, error.path)],
      };
    }
    return {
      ...base,
      code: 'params-envelope/invalid',
      diagnostics: [diagnostic('params-envelope/invalid', error instanceof Error ? error.message : String(error))],
    };
  }
}

/**
 * A v2 envelope is writable only with `unknownKeyPolicy:"passthrough"`.
 * `reject` remains readable but must not be produced by the v2 writer.
 */
export function validateParamsEnvelopeForWrite(
  value: unknown,
  path = 'paramsEnvelope',
): ParamsEnvelopeValidationResult {
  const checked = validateParamsEnvelope(value, path);
  if (!checked.ok) return checked;
  const envelope = checked.envelope;
  if (envelope.unknownKeyPolicy !== 'passthrough') {
    return {
      ok: false,
      code: 'params-envelope/unknown-key-policy',
      diagnostics: [
        diagnostic(
          'params-envelope/unknown-key-policy',
          'A v2 write requires unknownKeyPolicy="passthrough"; semantic-strict subtrees keep their own validators',
          `${path}.unknownKeyPolicy`,
        ),
      ],
    };
  }
  return checked;
}

// =============================================================================
// FeatureOp projection
// =============================================================================

export const PROJECTABLE_FEATURE_OP_KINDS = Object.freeze([
  'insertFeature',
  'updateParams',
  'deleteFeature',
  'setFeatureSuppressed',
  'reorderFeature',
] as const);

export type ProjectableFeatureOpKind = (typeof PROJECTABLE_FEATURE_OP_KINDS)[number];

export type FeatureOpProjectionErrorCode =
  | 'feature-op/invalid-op'
  | 'feature-op/unsupported-kind'
  | 'feature-op/unknown-key'
  | 'feature-op/invalid-context'
  | 'feature-op/missing-queries'
  | 'feature-op/missing-history-position'
  | 'feature-op/legacy-params'
  | 'feature-op/legacy-target-handle'
  | 'feature-op/missing-target-resolution'
  | 'feature-op/target-mismatch'
  | 'feature-op/invalid-params';

/**
 * MS-supplied projection context. The adapter never allocates IDs: the
 * `featureInstanceId`, row identity and definition pin must already be resolved
 * by the authorized write path.
 */
export interface FeatureOpProjectionContext {
  /** Writer-declared params version. Only 2 is projectable in this slice. */
  readonly paramsVersion: number;
  readonly unknownKeyPolicy?: ParamsUnknownKeyPolicy;
  readonly featureInstanceId: FeatureInstanceId;
  readonly interfaceId: string;
  readonly definitionVersion: number;
  readonly featureType?: string;
  readonly name?: string;
  readonly rowId?: RowId;
  readonly historyPosition?: number;
  /** Explicit legacy RPC featureId -> persistent FeatureInstanceId mapping. */
  readonly legacyFeatureId?: string;
  /** Required for insertFeature: persisted query intent per input. */
  readonly queries?: Record<string, SelectionInput>;
  readonly recipePin?: RecipeVersionPin;
  readonly definition?: FeatureDefinition;
  readonly instancePath?: FeatureInstancePath;
  readonly inputs?: readonly HistoryRowInputRef[];
  readonly outputs?: readonly HistoryRowOutputRef[];
  /** Default false. Gate tokens are never converted to persistent identity. */
  readonly allowLegacyGateTokens?: boolean;
}

export interface InsertFeatureProjection {
  readonly opKind: 'insertFeature';
  readonly featureInstanceId: FeatureInstanceId;
  readonly interfaceId: string;
  readonly featureType: string;
  readonly version: FeatureVersionPin;
  readonly paramsVersion: 2;
  readonly paramsDigest: string;
  readonly paramsEnvelope: ParamsEnvelope;
  readonly instance: FeatureInstance;
  readonly historyRow: HistoryRow;
  /** Legacy storage handles retained only as non-identity gate tokens. */
  readonly legacyGateHandles: readonly string[];
}

export interface UpdateParamsProjection {
  readonly opKind: 'updateParams';
  readonly featureInstanceId: FeatureInstanceId;
  readonly paramsVersion: 2;
  readonly paramsDigest: string;
  readonly paramsEnvelope: ParamsEnvelope;
  readonly legacyGateHandles: readonly string[];
}

export interface DeleteFeatureProjection {
  readonly opKind: 'deleteFeature';
  readonly featureInstanceId: FeatureInstanceId;
  readonly legacyGateHandles: readonly string[];
}

export interface SetFeatureSuppressedProjection {
  readonly opKind: 'setFeatureSuppressed';
  readonly featureInstanceId: FeatureInstanceId;
  readonly suppressed: boolean;
  readonly legacyGateHandles: readonly string[];
}

export interface ReorderFeatureProjection {
  readonly opKind: 'reorderFeature';
  readonly featureInstanceId: FeatureInstanceId;
  readonly toHistoryPosition: number;
  readonly legacyGateHandles: readonly string[];
}

export type FeatureOpProjection =
  | InsertFeatureProjection
  | UpdateParamsProjection
  | DeleteFeatureProjection
  | SetFeatureSuppressedProjection
  | ReorderFeatureProjection;

export interface FeatureOpProjectionResult {
  ok: boolean;
  code: ParamsEnvelopeErrorCode | FeatureOpProjectionErrorCode | null;
  diagnostics: QueryDiagnostic[];
  projection?: FeatureOpProjection;
}

const FEATURE_OP_CONTEXT_KEYS: ReadonlySet<string> = new Set([
  'paramsVersion',
  'unknownKeyPolicy',
  'featureInstanceId',
  'interfaceId',
  'definitionVersion',
  'featureType',
  'name',
  'rowId',
  'historyPosition',
  'legacyFeatureId',
  'queries',
  'recipePin',
  'definition',
  'instancePath',
  'inputs',
  'outputs',
  'allowLegacyGateTokens',
]);

const RAW_OP_KEYS: Readonly<Record<ProjectableFeatureOpKind, readonly string[]>> = Object.freeze({
  insertFeature: [
    'kind', 'featureType', 'params', 'targetBodyId', 'targetBodyIds',
    'paramsVersion', 'paramsDigest',
  ],
  updateParams: ['kind', 'featureId', 'params', 'paramsVersion', 'paramsDigest'],
  deleteFeature: ['kind', 'featureId', 'targetBodyId'],
  setFeatureSuppressed: ['kind', 'featureId', 'suppressed'],
  reorderFeature: ['kind', 'featureId', 'to'],
});

function failure(
  code: ParamsEnvelopeErrorCode | FeatureOpProjectionErrorCode,
  path: string,
  message?: string,
  details?: Record<string, unknown>,
): FeatureOpProjectionResult {
  return {
    ok: false,
    code,
    diagnostics: [diagnostic(code, message, path, details)],
  };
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

function readSupportedKind(value: unknown): ProjectableFeatureOpKind | null {
  return (PROJECTABLE_FEATURE_OP_KINDS as readonly string[]).includes(value as string)
    ? (value as ProjectableFeatureOpKind)
    : null;
}

interface RawParamsDeclaration {
  /** Only an explicit v2 declaration survives validation; v1 stays on the legacy path. */
  readonly paramsVersion?: 2;
  readonly paramsDigest?: string;
}

/**
 * R1-FIX P1-3: validate the v1.88 RPC `paramsVersion`/`paramsDigest` writer
 * declaration on insertFeature/updateParams. The projection adapter writes only
 * v2 envelopes; a v1 declaration, an unsupported version, a digest without an
 * explicit v2 version, or a malformed digest fails closed before any envelope
 * is built.
 */
function readRawParamsDeclaration(
  raw: Record<string, unknown>,
): { ok: true; declaration: RawParamsDeclaration } | FeatureOpProjectionResult {
  const version = raw.paramsVersion;
  if (version !== undefined) {
    if (version === 1) {
      return failure(
        'feature-op/legacy-params',
        'op.paramsVersion',
        'v1 params stay on the legacy write path; this adapter projects only v2 ParamsEnvelope',
      );
    }
    if (version !== PARAMS_ENVELOPE_VERSION) {
      return failure(
        'params-envelope/unsupported-version',
        'op.paramsVersion',
        `Unsupported paramsVersion ${JSON.stringify(version) ?? 'undefined'}; only 2 is projectable`,
      );
    }
  }

  const digest = raw.paramsDigest;
  if (digest !== undefined) {
    if (!isParamsDigest(digest)) {
      return failure(
        'params-envelope/digest-mismatch',
        'op.paramsDigest',
        'paramsDigest must be sha256:<64 lowercase hex>',
      );
    }
    if (version !== PARAMS_ENVELOPE_VERSION) {
      return failure(
        'params-envelope/invalid',
        'op.paramsDigest',
        'paramsDigest requires an explicit paramsVersion=2',
      );
    }
  }

  return {
    ok: true,
    declaration: {
      ...(version === undefined ? {} : { paramsVersion: PARAMS_ENVELOPE_VERSION }),
      ...(digest === undefined ? {} : { paramsDigest: digest as string }),
    },
  };
}

/** A declared digest, when present, must equal the canonical envelope digest. */
function assertDeclaredDigest(
  declaration: RawParamsDeclaration,
  envelope: ParamsEnvelope,
): FeatureOpProjectionResult | undefined {
  if (declaration.paramsDigest !== undefined && declaration.paramsDigest !== envelope.paramsDigest) {
    return failure(
      'params-envelope/digest-mismatch',
      'op.paramsDigest',
      'paramsDigest does not match canonical params',
    );
  }
  return undefined;
}

function readLegacyGateHandles(
  raw: Record<string, unknown>,
  allow: boolean,
): string[] | FeatureOpProjectionResult {
  const handles: string[] = [];
  const candidates: unknown[] = [];
  if (raw.targetBodyId !== undefined) candidates.push(raw.targetBodyId);
  if (raw.targetBodyIds !== undefined) {
    if (!Array.isArray(raw.targetBodyIds)) {
      return failure('feature-op/legacy-target-handle', 'op.targetBodyIds', 'targetBodyIds must be an array');
    }
    candidates.push(...raw.targetBodyIds);
  }
  if (candidates.length === 0) return handles;
  for (const candidate of candidates) {
    if (!isNonEmptyString(candidate)) {
      return failure('feature-op/legacy-target-handle', 'op.targetBodyId', 'Legacy target handle must be a non-empty string');
    }
  }
  if (!allow) {
    return failure(
      'feature-op/legacy-target-handle',
      'op.targetBodyId',
      'Legacy targetBodyId/targetBodyIds storage handles are not persistent identity; resolve them before projection',
      { handles: candidates },
    );
  }
  for (const candidate of candidates) {
    const handle = candidate as string;
    if (!handles.includes(handle)) handles.push(handle);
  }
  return handles;
}

function resolveTarget(
  raw: Record<string, unknown>,
  context: FeatureOpProjectionContext,
): { ok: true; featureInstanceId: FeatureInstanceId } | FeatureOpProjectionResult {
  if (!isNonEmptyString(context.legacyFeatureId)) {
    return failure(
      'feature-op/missing-target-resolution',
      'context.legacyFeatureId',
      'Feature-targeting ops require an explicit legacyFeatureId -> FeatureInstanceId resolution',
    );
  }
  if (!isNonEmptyString(raw.featureId) || raw.featureId !== context.legacyFeatureId) {
    return failure(
      'feature-op/target-mismatch',
      'op.featureId',
      'RPC featureId does not match the resolved legacyFeatureId mapping',
      { opFeatureId: raw.featureId ?? null, legacyFeatureId: context.legacyFeatureId },
    );
  }
  return { ok: true, featureInstanceId: context.featureInstanceId };
}

function buildInsertProjection(
  raw: Record<string, unknown>,
  context: FeatureOpProjectionContext,
  legacyGateHandles: readonly string[],
  declaration: RawParamsDeclaration,
): FeatureOpProjectionResult {
  if (!isNonEmptyString(raw.featureType)) {
    return failure('feature-op/invalid-op', 'op.featureType', 'insertFeature requires a non-empty featureType');
  }
  if (!isPlainObject(raw.params)) {
    return failure('feature-op/invalid-params', 'op.params', 'insertFeature requires a params object');
  }
  if (!isPlainObject(context.queries)) {
    return failure(
      'feature-op/missing-queries',
      'context.queries',
      'insertFeature requires the persisted SelectionInput map for the new FeatureInstance',
    );
  }
  if (!isRowId(context.rowId) || !isPositiveInteger(context.historyPosition)) {
    return failure(
      'feature-op/missing-history-position',
      'context.rowId',
      'insertFeature requires a stable rowId and a positive historyPosition',
    );
  }
  if (!isNonEmptyString(context.name)) {
    return failure('feature-op/invalid-context', 'context.name', 'insertFeature requires a feature name');
  }

  let envelope: ParamsEnvelope;
  try {
    envelope = buildParamsEnvelope(raw.params, {
      unknownKeyPolicy: context.unknownKeyPolicy ?? 'passthrough',
    });
  } catch (error) {
    return error instanceof ParamsEnvelopeError
      ? failure(error.code, error.path, error.message)
      : failure('feature-op/invalid-params', 'op.params', String(error));
  }

  const digestError = assertDeclaredDigest(declaration, envelope);
  if (digestError !== undefined) return digestError;

  const version: FeatureVersionPin = {
    paramsVersion: context.paramsVersion,
    definitionVersion: context.definitionVersion,
  };
  const instanceValue = {
    featureId: context.featureInstanceId,
    interfaceId: context.interfaceId,
    version,
    params: envelope.params,
    queries: context.queries,
    suppressed: false,
    name: context.name,
    historyPosition: context.historyPosition,
    ...(context.recipePin === undefined ? {} : { recipePin: context.recipePin }),
  };

  let instance: FeatureInstance;
  try {
    instance = parseFeatureInstance(instanceValue, context.definition);
  } catch (error) {
    return failure(
      'feature-op/invalid-context',
      'context.instance',
      error instanceof Error ? error.message : 'FeatureInstance validation failed',
    );
  }

  let historyRow: HistoryRow;
  try {
    historyRow = parseHistoryRow({
      rowId: context.rowId,
      historyPosition: context.historyPosition,
      rowKind: 'feature',
      status: 'active',
      featureInstanceId: context.featureInstanceId,
      definition: { interfaceId: context.interfaceId, version },
      ...(context.instancePath === undefined ? {} : { instancePath: context.instancePath }),
      inputs: context.inputs ?? [],
      outputs: context.outputs ?? [],
      suppression: null,
      rollback: { clipped: false },
    });
  } catch (error) {
    return failure(
      'feature-op/invalid-context',
      'context.historyRow',
      error instanceof Error ? error.message : 'HistoryRow validation failed',
    );
  }

  return {
    ok: true,
    code: null,
    diagnostics: [],
    projection: {
      opKind: 'insertFeature',
      featureInstanceId: context.featureInstanceId,
      interfaceId: context.interfaceId,
      featureType: raw.featureType,
      version,
      paramsVersion: PARAMS_ENVELOPE_VERSION,
      paramsDigest: envelope.paramsDigest,
      paramsEnvelope: envelope,
      instance,
      historyRow,
      legacyGateHandles,
    },
  };
}

/**
 * Project a supported RPC FeatureOp into canonical FeatureInstance / history
 * target data. Any unsupported shape, legacy identity or version drift fails
 * closed with no partial projection.
 */
export function projectFeatureOp(
  rawValue: unknown,
  contextValue: FeatureOpProjectionContext,
): FeatureOpProjectionResult {
  if (!isPlainObject(rawValue)) {
    return failure('feature-op/invalid-op', 'op', 'FeatureOp must be a plain object');
  }
  const raw = rawValue;
  const kind = readSupportedKind(raw.kind);
  if (kind === null) {
    return failure(
      'feature-op/unsupported-kind',
      'op.kind',
      `Unsupported FeatureOp kind ${JSON.stringify(raw.kind) ?? 'undefined'}; use the dedicated adapter for this row family`,
      { supportedKinds: [...PROJECTABLE_FEATURE_OP_KINDS] },
    );
  }
  const allowedRawKeys = new Set(RAW_OP_KEYS[kind]);
  for (const key of Object.keys(raw)) {
    if (!allowedRawKeys.has(key)) {
      return failure('feature-op/unknown-key', `op.${key}`, `Unknown FeatureOp field "${key}"`);
    }
  }

  if (!isPlainObject(contextValue)) {
    return failure('feature-op/invalid-context', 'context', 'Projection context must be a plain object');
  }
  const context = contextValue;
  for (const key of Object.keys(context)) {
    if (!FEATURE_OP_CONTEXT_KEYS.has(key)) {
      return failure('feature-op/unknown-key', `context.${key}`, `Unknown FeatureOp projection context field "${key}"`);
    }
  }

  if (context.paramsVersion === 1) {
    return failure(
      'feature-op/legacy-params',
      'context.paramsVersion',
      'v1 params stay on the legacy write path; this adapter projects only v2 ParamsEnvelope',
    );
  }
  if (context.paramsVersion !== PARAMS_ENVELOPE_VERSION) {
    return failure(
      'params-envelope/unsupported-version',
      'context.paramsVersion',
      `Unsupported paramsVersion ${String(context.paramsVersion)}`,
    );
  }
  const unknownKeyPolicy = context.unknownKeyPolicy ?? 'passthrough';
  if (!(PARAMS_UNKNOWN_KEY_POLICIES as readonly string[]).includes(unknownKeyPolicy)) {
    return failure('feature-op/invalid-context', 'context.unknownKeyPolicy', 'Unknown params unknown-key policy');
  }
  if (unknownKeyPolicy !== 'passthrough') {
    return failure(
      'params-envelope/unknown-key-policy',
      'context.unknownKeyPolicy',
      'A v2 write requires unknownKeyPolicy="passthrough"',
    );
  }
  if (!isOpaqueId(context.featureInstanceId)) {
    return failure('feature-op/invalid-context', 'context.featureInstanceId', 'A persistent FeatureInstanceId is required');
  }
  if (!isNonEmptyString(context.interfaceId)) {
    return failure('feature-op/invalid-context', 'context.interfaceId', 'interfaceId is required');
  }
  if (!isPositiveInteger(context.definitionVersion)) {
    return failure('feature-op/invalid-context', 'context.definitionVersion', 'definitionVersion must be a positive integer');
  }

  const gate = readLegacyGateHandles(raw, context.allowLegacyGateTokens === true);
  if (!Array.isArray(gate)) return gate;

  // R1-FIX P1-3: `paramsVersion`/`paramsDigest` are declared writer metadata on
  // insertFeature/updateParams. They are validated before any v2 envelope is
  // built; v1 or unknown versions and digest/version mismatches fail closed.
  const declared = readRawParamsDeclaration(raw);
  if (!("declaration" in declared)) return declared;
  const declaration = declared.declaration;

  if (kind === 'insertFeature') {
    return buildInsertProjection(raw, context, gate, declaration);
  }

  const target = resolveTarget(raw, context);
  if ('ok' in target && target.ok !== true) return target;
  const featureInstanceId = context.featureInstanceId;

  if (kind === 'updateParams') {
    if (!isPlainObject(raw.params)) {
      return failure('feature-op/invalid-params', 'op.params', 'updateParams requires a params object');
    }
    let envelope: ParamsEnvelope;
    try {
      envelope = buildParamsEnvelope(raw.params, { unknownKeyPolicy });
    } catch (error) {
      return error instanceof ParamsEnvelopeError
        ? failure(error.code, error.path, error.message)
        : failure('feature-op/invalid-params', 'op.params', String(error));
    }
    const digestError = assertDeclaredDigest(declaration, envelope);
    if (digestError !== undefined) return digestError;
    return {
      ok: true,
      code: null,
      diagnostics: [],
      projection: {
        opKind: 'updateParams',
        featureInstanceId,
        paramsVersion: PARAMS_ENVELOPE_VERSION,
        paramsDigest: envelope.paramsDigest,
        paramsEnvelope: envelope,
        legacyGateHandles: gate,
      },
    };
  }

  if (kind === 'setFeatureSuppressed') {
    if (typeof raw.suppressed !== 'boolean') {
      return failure('feature-op/invalid-op', 'op.suppressed', 'setFeatureSuppressed requires a boolean');
    }
    return {
      ok: true,
      code: null,
      diagnostics: [],
      projection: {
        opKind: 'setFeatureSuppressed',
        featureInstanceId,
        suppressed: raw.suppressed,
        legacyGateHandles: gate,
      },
    };
  }

  if (kind === 'reorderFeature') {
    if (!isPositiveInteger(raw.to)) {
      return failure('feature-op/invalid-op', 'op.to', 'reorderFeature target position must be a positive integer');
    }
    return {
      ok: true,
      code: null,
      diagnostics: [],
      projection: {
        opKind: 'reorderFeature',
        featureInstanceId,
        toHistoryPosition: raw.to,
        legacyGateHandles: gate,
      },
    };
  }

  // deleteFeature
  return {
    ok: true,
    code: null,
    diagnostics: [],
    projection: {
      opKind: 'deleteFeature',
      featureInstanceId,
      legacyGateHandles: gate,
    },
  };
}

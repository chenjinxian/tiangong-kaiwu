/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Explicit `ReferenceTarget` boundary and read-only output-ref adapters
 * (D-08 B / F-04 implementation slice, T1-O).
 *
 * # Why a tagged wrapper, not a wider UnpinnedPersistentRef
 *
 * D-08 B keeps the v1 ID-only `UnpinnedPersistentRef`
 * (`./unpinned-identity.js`) as the frozen 14-kind entity/feature union at this
 * boundary. The canonical fully pinned `identity.PersistentRef` is a different
 * union and is never substituted here. A revision-pinned logical output
 * (`history-contract.OutputRef`) is a companion type, not a second entity
 * identity, and `OutputRef` is deliberately **not** inserted into that union.
 * APIs that must accept either an entity ref or an output ref use the explicit
 * tagged union below. No identity type is copied: the wrapped values are
 * exactly `UnpinnedPersistentRef` and `history-contract.OutputRef`.
 *
 * # Adapters (read-only, boundary-only)
 *
 * The platform currently has several local output-ref spellings:
 * - mate `{kind:"output", outputKind, featureInstanceId, portId, outputRevision}`;
 * - GS `{featureId, portId, outputRevision: string}`;
 * - Interop `{scope, featureId, portId, outputRevision: string, outputKind?}`;
 * - query `FeaturePersistentRef.outputRevision: string`;
 * - metadata `featurePath: readonly FeatureInstanceId[]` (an instance-path
 *   projection, not an OutputRef).
 *
 * Each adapter converges one spelling onto the canonical `OutputRef` /
 * `FeatureInstancePath`. They never mutate or persist the source shape and
 * never mint identity.
 *
 * Conversion is lossless or explicitly reported:
 * - forward adapters fail closed when required canonical facts (scope, body
 *   kind, port, revision) cannot be obtained;
 * - reverse adapters that cannot carry a canonical field either fail closed
 *   (`bodySetId`, `instancePath`) or return an explicit `omitted` report
 *   (mate `scope`, GS `scope`/`kind`, query `kind`, metadata non-identity
 *   path fields).
 *
 * # F-01 revision format
 *
 * `OutputRef.outputRevision` is the canonical branded `OutputRevision` number
 * (`1..OUTPUT_REVISION_MAX`). GS/Interop/query keep their string DTOs as
 * explicit wire/legacy encodings; adapters default to the canonical decimal
 * `DEFAULT_OUTPUT_REVISION_WIRE_CODEC` and re-validate every decoded value.
 * mate keeps its numeric shape but is normalized through the canonical parser
 * at this boundary. This implementation is still not a freeze/Gate claim and
 * does not change RPC fields.
 *
 * Scope parsing always uses `unpinnedIdentity.parseStrictUnpinnedRefScope`:
 * unknown/legacy nested fields, partial scopes and unpinned versions fail
 * closed at every boundary. The historical `isUnpinnedRefScope` /
 * `isUnpinnedPersistentRef` permissiveness is intentionally unchanged for
 * already-persisted documents.
 */

import {
  type FeatureInstanceId,
  FORBIDDEN_LEGACY_IDENTITY_FIELDS,
  isOpaquePersistentId,
} from './identity.js';
import {
  parseStrictUnpinnedRefScope,
  UNPINNED_PERSISTENT_REF_KINDS,
  type UnpinnedPersistentRef,
  type UnpinnedPersistentRefKind,
  type UnpinnedRefScope,
  UnpinnedRefScopeContractError,
} from './unpinned-identity.js';
import {
  type FeatureInstanceOrigin,
  type FeatureInstancePath,
  featureInstancePathIdentityIds,
  formatOutputRevisionWire,
  HistoryContractError,
  OUTPUT_REVISION_MAX,
  type OutputRef,
  outputRefScopeMode,
  type OutputRevision,
  parseFeatureInstancePath,
  parseOutputRef,
  parseOutputRevision,
  parseOutputRevisionWire,
} from './history-contract.js';
import type { BodyKind } from './feature.js';
import type { OutputRef as MateOutputRef, OutputKind } from './mate.js';
import { type GsOutputRef, GsProtocolError, parseGsOutputRef } from './gs-protocol.js';
import {
  type InteropOutputRef,
  type InteropRefScope,
  validateInteropOutputRef,
} from './interop.js';
import {
  diagnostic,
  type FeaturePersistentRef,
  parseQueryPersistentRef,
  QueryContractError,
  type QueryDiagnostic,
} from './query.js';
import {
  LossyRefError,
  queryScopeFromUnpinnedRefScope,
  unpinnedRefScopeFromQueryScope,
} from './adapters.js';

// =============================================================================
// Errors
// =============================================================================

export type ReferenceTargetErrorCode =
  | 'reference-target/invalid'
  | 'reference-target/unknown-key'
  | 'reference-target/unknown-target-kind'
  | 'reference-target/invalid-ref'
  | 'reference-target/invalid-scope'
  | 'reference-target/legacy-identity-field'
  | 'reference-target/missing-field'
  | 'reference-target/unpinned-scope'
  | 'reference-target/unrepresentable-field'
  | 'reference-target/invalid-kind'
  | 'reference-target/invalid-revision-wire';

/** Locale-neutral structured failure for the ReferenceTarget boundary. */
export class ReferenceTargetError extends Error {
  public constructor(
    public readonly code: ReferenceTargetErrorCode,
    public readonly path: string,
    message?: string,
    public readonly detail?: Readonly<Record<string, unknown>>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'ReferenceTargetError';
  }
}

// =============================================================================
// Primitive checks
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/** Opaque identity ID; reuses the canonical `identity` rule at this boundary. */
function isOpaqueIdentityId(value: unknown): value is string {
  return isOpaquePersistentId(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isSketchVertexRoleValue(value: unknown): boolean {
  if (value === 'start' || value === 'end' || value === 'center') return true;
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  const [key] = keys;
  if (!['vertex', 'controlPoint', 'fitPoint', 'handle'].includes(key)) return false;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
    return false;
  }
  return isNonNegativeInteger(descriptor.value);
}

const LEGACY_FIELD_LOOKUP = new Set(
  FORBIDDEN_LEGACY_IDENTITY_FIELDS.map((field) => field.toLowerCase()),
);

/**
 * Prototype-colliding names and storage/cache handles that must never be
 * accepted as reference fields. They are reported as legacy identity fields so
 * callers see one structured failure instead of a silent drop/overwrite.
 */
const RESERVED_REF_FIELD_LOOKUP = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'cacheid',
  'subentityid',
  'legacy',
]);

function isForbiddenLegacyFieldName(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    LEGACY_FIELD_LOOKUP.has(lower) ||
    RESERVED_REF_FIELD_LOOKUP.has(lower) ||
    lower.includes('ecinstance') ||
    lower.endsWith('bodykey') ||
    lower.endsWith('nodeid') ||
    lower.endsWith('index') ||
    lower.endsWith('ordinal')
  );
}

/**
 * Copy only own enumerable **data** properties into a null-prototype record.
 *
 * A ReferenceTarget parser must never read an inherited `targetKind`, `ref`,
 * `kind`, `bodyId` or `scope`: a polluted `Object.prototype` could otherwise
 * turn an empty `{}` into a valid reference whose values then enter prints or
 * digests. Own accessors are rejected instead of invoked. Required and
 * optional ref fields are therefore own-data only, and the normalized record
 * is safe to hand to the rest of the parser.
 */
function expectRecord(
  value: unknown,
  path: string,
  code: ReferenceTargetErrorCode = 'reference-target/invalid-ref',
): Record<string, unknown> {
  if (!isPlainObject(value) || value === Object.prototype) {
    throw new ReferenceTargetError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new ReferenceTargetError(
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
 * Deep own-data copy of a value already validated by this boundary or by a
 * delegated canonical parser. Every returned object/array is null-prototype
 * (arrays are new arrays), so a later `Object.prototype` pollution cannot
 * satisfy an absent optional field such as `signature`, `iModelId` or
 * `configContext`, and callers never receive a parser input object by
 * reference. Own accessors, sparse arrays and non-plain nested objects fail
 * closed rather than being invoked or passed through.
 */
function ownDataCopy(
  value: unknown,
  path: string,
  code: ReferenceTargetErrorCode = 'reference-target/invalid-ref',
): unknown {
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (let index = 0; index < value.length; index++) {
      if (!(index in value)) {
        throw new ReferenceTargetError(
          code,
          `${path}[${index}]`,
          'Sparse array items are not canonical JSON',
        );
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
        throw new ReferenceTargetError(
          code,
          `${path}[${index}]`,
          'Array items must be own enumerable data properties',
        );
      }
      if (descriptor.value === undefined) {
        throw new ReferenceTargetError(
          code,
          `${path}[${index}]`,
          'undefined array items are not canonical JSON',
        );
      }
      items.push(ownDataCopy(descriptor.value, `${path}[${index}]`, code));
    }
    return items;
  }
  if (isRecord(value)) {
    if (!isPlainObject(value)) {
      throw new ReferenceTargetError(code, path, 'Expected a plain object');
    }
    const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
        throw new ReferenceTargetError(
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

function nullProtoRecord<T extends object>(entries: T): T {
  return Object.assign(Object.create(null) as T, entries);
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (allowedSet.has(key)) continue;
    if (isForbiddenLegacyFieldName(key)) {
      throw new ReferenceTargetError(
        'reference-target/legacy-identity-field',
        `${path}.${key}`,
        `Legacy storage/positional identity field "${key}" is not allowed`,
      );
    }
    throw new ReferenceTargetError(
      'reference-target/unknown-key',
      `${path}.${key}`,
      `Unknown field "${key}"`,
    );
  }
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error) ?? 'unknown error';
  } catch {
    return 'unknown error';
  }
}

/** Map another contract's failure onto this boundary's error vocabulary. */
function referenceError(error: unknown, path: string): ReferenceTargetError {
  if (error instanceof ReferenceTargetError) return error;
  if (error instanceof HistoryContractError) {
    const code: ReferenceTargetErrorCode =
      error.code === 'output/legacy-identity-field'
        ? 'reference-target/legacy-identity-field'
        : error.code === 'output/invalid-scope'
          ? 'reference-target/invalid-scope'
          : error.code === 'output/unpinned-scope'
            ? 'reference-target/unpinned-scope'
            : error.code === 'output/invalid-kind'
              ? 'reference-target/invalid-kind'
              : 'reference-target/invalid-ref';
    return new ReferenceTargetError(code, error.path, error.message, { causeCode: error.code });
  }
  if (error instanceof UnpinnedRefScopeContractError) {
    return new ReferenceTargetError(
      error.reason === 'legacy-field'
        ? 'reference-target/legacy-identity-field'
        : 'reference-target/invalid-scope',
      error.path,
      error.message,
      { reason: error.reason },
    );
  }
  if (error instanceof LossyRefError) {
    const code: ReferenceTargetErrorCode =
      error.code === 'missing-scope'
        ? 'reference-target/unpinned-scope'
        : error.code === 'legacy-field'
          ? 'reference-target/legacy-identity-field'
          : error.code === 'unrepresentable-field' || error.code === 'unsupported-kind'
            ? 'reference-target/unrepresentable-field'
            : 'reference-target/invalid-scope';
    return new ReferenceTargetError(code, error.path, error.message, { causeCode: error.code });
  }
  if (error instanceof QueryContractError) {
    return new ReferenceTargetError('reference-target/invalid-ref', path, error.message, {
      causeCode: error.code,
    });
  }
  if (error instanceof GsProtocolError) {
    return new ReferenceTargetError('reference-target/invalid-ref', path, error.message);
  }
  return new ReferenceTargetError('reference-target/invalid-ref', path, messageOf(error));
}

function parseCanonicalOutputRef(value: unknown, path: string): OutputRef {
  try {
    return parseOutputRef(value, path);
  } catch (error) {
    throw referenceError(error, path);
  }
}

function scopeFromUnknown(value: unknown, path: string): UnpinnedRefScope {
  try {
    return parseStrictUnpinnedRefScope(value, path);
  } catch (error) {
    throw referenceError(error, path);
  }
}

function requirePinnedScope(scope: UnpinnedRefScope, path: string): UnpinnedRefScope {
  if (outputRefScopeMode(scope) !== 'pinned') {
    throw new ReferenceTargetError(
      'reference-target/unpinned-scope',
      path,
      'This boundary requires a fully pinned workspace/version/config scope',
    );
  }
  return scope;
}

// =============================================================================
// Strict UnpinnedPersistentRef parser (ReferenceTarget boundary only)
// =============================================================================

/**
 * Exact top-level key set for each of the frozen 14 `UnpinnedPersistentRef`
 * kinds. Unknown keys are never passed through: a spread copy would preserve
 * storage handles (`cacheId`, `subEntityId`, ...) that are not identity.
 */
const STRICT_PERSISTENT_REF_KEYS: Readonly<Record<UnpinnedPersistentRefKind, readonly string[]>> =
  Object.freeze({
    body: ['kind', 'scope', 'bodyId'],
    face: ['kind', 'scope', 'bodyId', 'faceId'],
    edge: ['kind', 'scope', 'bodyId', 'edgeId'],
    vertex: ['kind', 'scope', 'bodyId', 'vertexId'],
    plane: ['kind', 'scope', 'planeId'],
    curve: ['kind', 'scope', 'curveId'],
    surface: ['kind', 'scope', 'surfaceId'],
    region: ['kind', 'scope', 'sketchId', 'regionId', 'sketchRevision', 'paramsVersion', 'signature'],
    part: ['kind', 'scope', 'partId'],
    feature: ['kind', 'scope', 'featureInstanceId', 'portId'],
    sketch: ['kind', 'scope', 'sketchId'],
    sketchEntity: ['kind', 'scope', 'sketchId', 'entityId'],
    sketchVertex: ['kind', 'scope', 'sketchId', 'entityId', 'vertexId', 'role'],
    mateConnector: ['kind', 'scope', 'mateConnectorId', 'bodyId', 'ownerFeatureInstanceId'],
  });

const STRICT_PERSISTENT_REF_KIND_LOOKUP = new Set<string>(UNPINNED_PERSISTENT_REF_KINDS);

function requireOpaqueRefField(
  obj: Record<string, unknown>,
  field: string,
  path: string,
): string {
  const value = obj[field];
  if (!isOpaqueIdentityId(value)) {
    throw new ReferenceTargetError(
      'reference-target/invalid-ref',
      `${path}.${field}`,
      `"${field}" must be a non-empty opaque ID; numeric local IDs and storage handles are not identity`,
    );
  }
  return value;
}

/**
 * Strictly parse a v1 ID-only `UnpinnedPersistentRef` for the ReferenceTarget
 * boundary.
 *
 * Unlike the historical `isUnpinnedPersistentRef` guard (which stays permissive
 * for already-persisted documents), this parser:
 * - reads own enumerable data properties only (an inherited `kind`/`scope`/ID
 *   or an own accessor fails closed instead of being read);
 * - accepts only the exact key set of the declared kind;
 * - rejects `cacheId`/`subEntityId`/`legacy` and prototype-colliding names;
 * - parses `scope` with `parseStrictUnpinnedRefScope`;
 * - rebuilds the ref from validated fields instead of spreading the input, and
 *   returns null-prototype records (including a deep-copied scope).
 */
export function parseStrictPersistentRef(
  value: unknown,
  path = 'persistentRef',
): UnpinnedPersistentRef {
  // Own-data normalization happens first: inherited `kind`/`scope`/IDs and own
  // accessors must never satisfy a field or be copied into the result.
  const obj = expectRecord(value, path);
  const kindValue = obj.kind;
  if (typeof kindValue !== 'string' || !STRICT_PERSISTENT_REF_KIND_LOOKUP.has(kindValue)) {
    throw new ReferenceTargetError(
      'reference-target/invalid-ref',
      `${path}.kind`,
      'A persistentRef target requires one of the 14 canonical identity kinds, not an OutputRef/legacy shape',
    );
  }
  const kind = kindValue as UnpinnedPersistentRefKind;
  rejectUnknownKeys(obj, STRICT_PERSISTENT_REF_KEYS[kind], path);

  const scope = ownDataCopy(
    scopeFromUnknown(obj.scope, `${path}.scope`),
    `${path}.scope`,
    'reference-target/invalid-scope',
  ) as UnpinnedRefScope;
  const result = Object.create(null) as Record<string, unknown>;
  result.kind = kind;
  result.scope = scope;

  switch (kind) {
    case 'body':
      result.bodyId = requireOpaqueRefField(obj, 'bodyId', path);
      break;
    case 'face':
      result.bodyId = requireOpaqueRefField(obj, 'bodyId', path);
      result.faceId = requireOpaqueRefField(obj, 'faceId', path);
      break;
    case 'edge':
      result.bodyId = requireOpaqueRefField(obj, 'bodyId', path);
      result.edgeId = requireOpaqueRefField(obj, 'edgeId', path);
      break;
    case 'vertex':
      result.bodyId = requireOpaqueRefField(obj, 'bodyId', path);
      result.vertexId = requireOpaqueRefField(obj, 'vertexId', path);
      break;
    case 'plane':
      result.planeId = requireOpaqueRefField(obj, 'planeId', path);
      break;
    case 'curve':
      result.curveId = requireOpaqueRefField(obj, 'curveId', path);
      break;
    case 'surface':
      result.surfaceId = requireOpaqueRefField(obj, 'surfaceId', path);
      break;
    case 'region':
      result.sketchId = requireOpaqueRefField(obj, 'sketchId', path);
      result.regionId = requireOpaqueRefField(obj, 'regionId', path);
      if (obj.sketchRevision !== undefined) {
        if (!isNonNegativeInteger(obj.sketchRevision)) {
          throw new ReferenceTargetError(
            'reference-target/invalid-ref',
            `${path}.sketchRevision`,
            'sketchRevision must be a non-negative integer',
          );
        }
        result.sketchRevision = obj.sketchRevision;
      }
      if (obj.paramsVersion !== undefined) {
        if (!isNonNegativeInteger(obj.paramsVersion)) {
          throw new ReferenceTargetError(
            'reference-target/invalid-ref',
            `${path}.paramsVersion`,
            'paramsVersion must be a non-negative integer',
          );
        }
        result.paramsVersion = obj.paramsVersion;
      }
      if (obj.signature !== undefined) {
        if (!isNonEmptyString(obj.signature)) {
          throw new ReferenceTargetError(
            'reference-target/invalid-ref',
            `${path}.signature`,
            'signature must be a non-empty matcher string',
          );
        }
        result.signature = obj.signature;
      }
      break;
    case 'part':
      result.partId = requireOpaqueRefField(obj, 'partId', path);
      break;
    case 'feature':
      result.featureInstanceId = requireOpaqueRefField(obj, 'featureInstanceId', path);
      if (obj.portId !== undefined) {
        if (!isNonEmptyString(obj.portId)) {
          throw new ReferenceTargetError(
            'reference-target/invalid-ref',
            `${path}.portId`,
            'portId must be a non-empty string when present',
          );
        }
        result.portId = obj.portId;
      }
      break;
    case 'sketch':
      result.sketchId = requireOpaqueRefField(obj, 'sketchId', path);
      break;
    case 'sketchEntity':
      result.sketchId = requireOpaqueRefField(obj, 'sketchId', path);
      result.entityId = requireOpaqueRefField(obj, 'entityId', path);
      break;
    case 'sketchVertex':
      result.sketchId = requireOpaqueRefField(obj, 'sketchId', path);
      result.entityId = requireOpaqueRefField(obj, 'entityId', path);
      result.vertexId = requireOpaqueRefField(obj, 'vertexId', path);
      if (obj.role !== undefined) {
        if (!isSketchVertexRoleValue(obj.role)) {
          throw new ReferenceTargetError(
            'reference-target/invalid-ref',
            `${path}.role`,
            'role must be a supported sketch-vertex role',
          );
        }
        result.role = ownDataCopy(obj.role, `${path}.role`);
      }
      break;
    case 'mateConnector':
      result.mateConnectorId = requireOpaqueRefField(obj, 'mateConnectorId', path);
      if (obj.bodyId !== undefined) {
        result.bodyId = requireOpaqueRefField(obj, 'bodyId', path);
      }
      if (obj.ownerFeatureInstanceId !== undefined) {
        result.ownerFeatureInstanceId = requireOpaqueRefField(obj, 'ownerFeatureInstanceId', path);
      }
      break;
  }

  return result as unknown as UnpinnedPersistentRef;
}

// =============================================================================
// ReferenceTarget
// =============================================================================

/** Discriminators of the explicit reference-target union. */
export const REFERENCE_TARGET_KINDS = Object.freeze(['persistentRef', 'outputRef'] as const);

export type ReferenceTargetKind = (typeof REFERENCE_TARGET_KINDS)[number];

/**
 * An entity/feature identity reference (frozen 14-kind v1 ID-only
 * `UnpinnedPersistentRef`).
 */
export interface PersistentRefTarget {
  readonly targetKind: 'persistentRef';
  readonly ref: UnpinnedPersistentRef;
}

/** A revision-pinned logical output reference (canonical `OutputRef`). */
export interface OutputRefTarget {
  readonly targetKind: 'outputRef';
  readonly ref: OutputRef;
}

/**
 * Explicit either-or boundary. Never flatten this into a bare union of two
 * structural shapes: `UnpinnedPersistentRef` and `OutputRef` are
 * distinguishable only by this tag, and a bare ref of one kind must not be
 * accepted as the other.
 */
export type ReferenceTarget = PersistentRefTarget | OutputRefTarget;

export interface ReferenceTargetValidationResult {
  ok: boolean;
  code: ReferenceTargetErrorCode | null;
  diagnostics: QueryDiagnostic[];
  target?: ReferenceTarget;
}

const REFERENCE_TARGET_KEYS = ['targetKind', 'ref'] as const;

/**
 * Strictly parse the tagged union. The wrapped ref is validated with the same
 * canonical validators as its own contract, plus the strict scope parser.
 *
 * The wrapper itself is own-data parsed first: an inherited `targetKind`/`ref`
 * (or an own accessor) never selects a branch. The returned wrapper and both
 * wrapped ref shapes are null-prototype own-data copies.
 */
export function parseReferenceTarget(value: unknown, path = 'referenceTarget'): ReferenceTarget {
  const obj = expectRecord(value, path, 'reference-target/invalid');
  rejectUnknownKeys(obj, REFERENCE_TARGET_KEYS, path);

  const targetKind = obj.targetKind;
  if (targetKind !== 'persistentRef' && targetKind !== 'outputRef') {
    throw new ReferenceTargetError(
      'reference-target/unknown-target-kind',
      `${path}.targetKind`,
      'targetKind must be persistentRef or outputRef',
    );
  }
  const ref = expectRecord(obj.ref, `${path}.ref`, 'reference-target/invalid-ref');

  if (targetKind === 'persistentRef') {
    // Strict parser only: never spread an input ref through this boundary.
    return nullProtoRecord({
      targetKind,
      ref: parseStrictPersistentRef(ref, `${path}.ref`),
    });
  }

  return nullProtoRecord({
    targetKind,
    ref: ownDataCopy(
      parseCanonicalOutputRef(ref, `${path}.ref`),
      `${path}.ref`,
    ) as OutputRef,
  });
}

/** Guard for `parseReferenceTarget`; never throws. */
export function isReferenceTarget(value: unknown): value is ReferenceTarget {
  try {
    parseReferenceTarget(value);
    return true;
  } catch {
    return false;
  }
}

/** Result-oriented wrapper for `parseReferenceTarget`. */
export function validateReferenceTarget(
  value: unknown,
  path = 'referenceTarget',
): ReferenceTargetValidationResult {
  try {
    const target = parseReferenceTarget(value, path);
    return { ok: true, code: null, diagnostics: [], target };
  } catch (error) {
    if (error instanceof ReferenceTargetError) {
      return {
        ok: false,
        code: error.code,
        diagnostics: [diagnostic(error.code, error.message, error.path)],
      };
    }
    return {
      ok: false,
      code: 'reference-target/invalid',
      diagnostics: [diagnostic('reference-target/invalid', messageOf(error), path)],
    };
  }
}

/** Assert a valid ReferenceTarget; throws `ReferenceTargetError` otherwise. */
export function assertReferenceTarget(value: unknown): asserts value is ReferenceTarget {
  parseReferenceTarget(value);
}

/** Wrap a v1 unpinned identity ref into the tagged union after validation. */
export function referenceTargetFromPersistentRef(
  ref: UnpinnedPersistentRef,
): PersistentRefTarget {
  return parseReferenceTarget({ targetKind: 'persistentRef', ref }) as PersistentRefTarget;
}

/** Wrap a canonical output ref into the tagged union after validation. */
export function referenceTargetFromOutputRef(ref: OutputRef): OutputRefTarget {
  return parseReferenceTarget({ targetKind: 'outputRef', ref }) as OutputRefTarget;
}

// =============================================================================
// Revision wire codec (F-01)
// =============================================================================

/**
 * Bridge between the canonical branded numeric revision and an explicit
 * wire/legacy string. The canonical default is
 * `DEFAULT_OUTPUT_REVISION_WIRE_CODEC` (decimal `^[1-9][0-9]*$`).
 *
 * A caller-supplied codec is constrained to the canonical wire domain: its
 * `encode` result must match `^[1-9][0-9]*$` and the decoded value must equal
 * the canonical revision parsed from the raw wire string. A permissive codec
 * therefore cannot inject `"0"`, `"01"`, `"1.0"`, `"1e3"`, `"head"` or an
 * out-of-range value. The codec option exists for explicit canonical
 * representations only; it is not an escape hatch around F-01.
 */
export interface OutputRevisionWireCodec {
  readonly encode: (value: OutputRevision) => string;
  readonly decode: (value: string) => OutputRevision;
}

/** Canonical decimal codec for the GS/Interop/query string wire forms. */
export const DEFAULT_OUTPUT_REVISION_WIRE_CODEC: OutputRevisionWireCodec = Object.freeze({
  encode: formatOutputRevisionWire,
  decode: parseOutputRevisionWire,
});

function decodeRevision(
  codec: OutputRevisionWireCodec,
  value: string,
  path: string,
): OutputRevision {
  // The raw wire value must already be the canonical decimal form. Doing this
  // before the codec call stops a permissive codec from normalizing `"01"`,
  // `"1.0"`, `"1e3"`, `" 3 "` or `"head"` into a valid revision.
  let canonical: OutputRevision;
  try {
    canonical = parseOutputRevisionWire(value, path);
  } catch (error) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      `Output revision wire value must be canonical decimal (^[1-9][0-9]*$) within 1..${OUTPUT_REVISION_MAX}`,
      { value, causeCode: error instanceof HistoryContractError ? error.code : undefined },
    );
  }

  let decoded: unknown;
  try {
    decoded = codec.decode(value);
  } catch (error) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      `Output revision wire value could not be decoded: ${messageOf(error)}`,
      { value },
    );
  }
  let decodedRevision: OutputRevision;
  try {
    decodedRevision = parseOutputRevision(decoded, path);
  } catch (error) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      'Decoded output revision must be a canonical positive integer',
      { value, causeCode: error instanceof HistoryContractError ? error.code : undefined },
    );
  }
  if (decodedRevision !== canonical) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      'Decoded output revision must match the canonical wire value',
      { value, decoded: decodedRevision, canonical },
    );
  }
  return canonical;
}

function encodeRevision(
  codec: OutputRevisionWireCodec,
  value: OutputRevision,
  path: string,
): string {
  let canonical: OutputRevision;
  try {
    canonical = parseOutputRevision(value, path);
  } catch (error) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      `Output revision could not be encoded: ${messageOf(error)}`,
      { value },
    );
  }

  let wire: string;
  try {
    wire = codec.encode(canonical);
  } catch (error) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      `Output revision could not be encoded: ${messageOf(error)}`,
      { value: canonical },
    );
  }

  // The encoded form must itself be canonical decimal in range, and it must
  // represent the same revision. This blocks permissive codecs that would emit
  // "0", "01", "1.0", "1e3", "head" or a different valid value.
  let parsedWire: OutputRevision;
  try {
    parsedWire = parseOutputRevisionWire(wire, path);
  } catch (error) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      `Encoded output revision must be canonical decimal (^[1-9][0-9]*$) within 1..${OUTPUT_REVISION_MAX}`,
      {
        value: canonical,
        wire: typeof wire === 'string' ? wire : undefined,
        causeCode: error instanceof HistoryContractError ? error.code : undefined,
      },
    );
  }
  if (parsedWire !== canonical) {
    throw new ReferenceTargetError(
      'reference-target/invalid-revision-wire',
      path,
      'Encoded output revision must match the canonical revision',
      { value: canonical, wire, parsedWire },
    );
  }
  return wire;
}

// =============================================================================
// mate OutputRef adapter
// =============================================================================

const MATE_OUTPUT_REF_KEYS = [
  'kind',
  'outputKind',
  'featureInstanceId',
  'portId',
  'outputRevision',
  'bodySetId',
] as const;

const MATE_OUTPUT_KINDS: readonly OutputKind[] = Object.freeze([
  'body',
  'sheet',
  'wire',
  'curve',
  'point',
  'plane',
  'mateConnector',
  'composite',
]);

function canonicalKindFromMateKind(kind: OutputKind): BodyKind {
  // mate names the solid body kind "body"; canonical output vocabulary is "solid".
  return kind === 'body' ? 'solid' : kind;
}

function mateKindFromCanonicalKind(kind: BodyKind): OutputKind {
  return kind === 'solid' ? 'body' : kind;
}

export interface MateOutputRefConversionOptions {
  /** Scope of the owning mate connector record; the nested ref has none. */
  readonly scope: unknown;
  readonly path?: string;
}

/**
 * mate `OutputRef` -> canonical `OutputRef`.
 *
 * The mate shape has no scope (the parent `MateConnectorRef` owns it) and uses
 * `body` for the solid body kind. Both facts are supplied/mapped explicitly;
 * everything else is validated by the canonical `parseOutputRef`.
 */
export function canonicalOutputRefFromMateOutputRef(
  ref: MateOutputRef,
  options: MateOutputRefConversionOptions,
): OutputRef {
  const path = options.path ?? 'mateOutputRef';
  const obj = expectRecord(ref, path);
  rejectUnknownKeys(obj, MATE_OUTPUT_REF_KEYS, path);
  if (obj.kind !== 'output') {
    throw new ReferenceTargetError(
      'reference-target/invalid-ref',
      `${path}.kind`,
      'mate OutputRef.kind must be "output"',
    );
  }
  if (!MATE_OUTPUT_KINDS.includes(obj.outputKind as OutputKind)) {
    throw new ReferenceTargetError(
      'reference-target/invalid-kind',
      `${path}.outputKind`,
      'Unknown mate output kind',
    );
  }
  const scope = scopeFromUnknown(options.scope, `${path}.scope`);
  return parseCanonicalOutputRef({
    scope,
    featureId: obj.featureInstanceId,
    portId: obj.portId,
    outputRevision: obj.outputRevision,
    kind: canonicalKindFromMateKind(obj.outputKind as OutputKind),
    ...(obj.bodySetId === undefined ? {} : { bodySetId: obj.bodySetId }),
  }, path);
}

export interface MateOutputRefProjection {
  readonly ref: MateOutputRef;
  /** The nested mate OutputRef cannot carry the owning record's scope. */
  readonly omitted: readonly ['scope'];
}

/**
 * canonical `OutputRef` -> mate `OutputRef` projection.
 *
 * The mate nested ref deliberately has no scope; callers must re-supply the
 * owning connector scope when converting back. `bodySetId` is representable,
 * but `instancePath` has no mate slot: it fails closed instead of being
 * silently dropped. The only reported omission is `scope`.
 */
export function mateOutputRefFromCanonicalOutputRef(ref: OutputRef): MateOutputRefProjection {
  const parsed = parseCanonicalOutputRef(ref, 'outputRef');
  if (parsed.instancePath !== undefined) {
    throw new ReferenceTargetError(
      'reference-target/unrepresentable-field',
      'outputRef',
      'mate OutputRef cannot represent instancePath',
      { fields: ['instancePath'] },
    );
  }
  return {
    ref: {
      kind: 'output',
      outputKind: mateKindFromCanonicalKind(parsed.kind),
      featureInstanceId: parsed.featureId,
      portId: parsed.portId,
      outputRevision: parsed.outputRevision,
      ...(parsed.bodySetId === undefined ? {} : { bodySetId: parsed.bodySetId }),
    },
    omitted: ['scope'],
  };
}

// =============================================================================
// metadata featurePath adapter (identity projection)
// =============================================================================

export const METADATA_PATH_OMITTED_FIELDS = Object.freeze([
  'origin',
  'originFeatureInstanceId',
  'originGeometryOpId',
  'metadata',
] as const);

export type MetadataPathOmittedField = (typeof METADATA_PATH_OMITTED_FIELDS)[number];

/**
 * metadata flat `featurePath` -> canonical rich `FeatureInstancePath`.
 *
 * metadata stores only identity IDs. The segment origin is not stored and must
 * be supplied by the caller's context (for pattern-property overrides it is
 * `pattern`); there is no silent default.
 */
export function featureInstancePathFromMetadataFeaturePath(
  featurePath: readonly FeatureInstanceId[],
  origin: FeatureInstanceOrigin,
  path = 'featurePath',
): FeatureInstancePath {
  if (!Array.isArray(featurePath) || featurePath.length === 0) {
    throw new ReferenceTargetError(
      'reference-target/invalid-ref',
      path,
      'metadata featurePath must be a non-empty array of FeatureInstanceIds',
    );
  }
  try {
    return parseFeatureInstancePath({
      segments: featurePath.map((featureInstanceId) => ({ featureInstanceId, origin })),
    }, path);
  } catch (error) {
    throw referenceError(error, path);
  }
}

export interface MetadataFeaturePathProjection {
  readonly featurePath: readonly FeatureInstanceId[];
  /** Canonical path fields that metadata's flat array does not carry. */
  readonly omitted: readonly MetadataPathOmittedField[];
}

/**
 * canonical `FeatureInstancePath` -> metadata identity projection.
 *
 * This is the F-05 identity projection, not a rich round-trip: metadata keeps
 * only `FeatureInstanceId` order. Origin/lineage/metadata are reported as
 * omitted instead of being silently discarded as if they were preserved.
 */
export function projectFeatureInstancePathToMetadata(
  path: FeatureInstancePath,
  pathLabel = 'instancePath',
): MetadataFeaturePathProjection {
  let parsed: FeatureInstancePath;
  try {
    parsed = parseFeatureInstancePath(path, pathLabel);
  } catch (error) {
    throw referenceError(error, pathLabel);
  }
  if (parsed.segments.length === 0) {
    throw new ReferenceTargetError(
      'reference-target/unrepresentable-field',
      pathLabel,
      'metadata featurePath cannot represent an empty instance path',
    );
  }
  const omitted = METADATA_PATH_OMITTED_FIELDS.filter((field) => {
    switch (field) {
      case 'origin':
        return true;
      case 'originFeatureInstanceId':
        return parsed.segments.some((segment) => segment.originFeatureInstanceId !== undefined);
      case 'originGeometryOpId':
        return parsed.segments.some((segment) => segment.originGeometryOpId !== undefined);
      case 'metadata':
        return parsed.segments.some((segment) => segment.metadata !== undefined);
    }
  });
  return { featurePath: featureInstancePathIdentityIds(parsed), omitted };
}

// =============================================================================
// GS OutputRef adapter (wire projection)
// =============================================================================

export interface GsOutputRefConversionOptions {
  /** GS wire refs carry no scope. */
  readonly scope: unknown;
  /** GS wire refs carry no body kind. */
  readonly kind: BodyKind;
  /** Defaults to the canonical decimal wire codec (F-01). */
  readonly revision?: OutputRevisionWireCodec;
  readonly path?: string;
}

/** GS wire `GsOutputRef` -> canonical `OutputRef`, with explicit scope/kind/codec. */
export function canonicalOutputRefFromGsOutputRef(
  ref: GsOutputRef,
  options: GsOutputRefConversionOptions,
): OutputRef {
  const path = options.path ?? 'gsOutputRef';
  let parsed: GsOutputRef;
  try {
    // F-01: validate the explicit wire revision through the codec before the
    // generic GS shape parser so a non-canonical revision always surfaces as
    // `reference-target/invalid-revision-wire`.
    if (isRecord(ref) && ref.outputRevision !== undefined) {
      decodeRevision(
        options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
        ref.outputRevision,
        `${path}.outputRevision`,
      );
    }
    parsed = parseGsOutputRef(ref, path);
  } catch (error) {
    throw referenceError(error, path);
  }
  const scope = scopeFromUnknown(options.scope, `${path}.scope`);
  const outputRevision = decodeRevision(
    options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
    parsed.outputRevision,
    `${path}.outputRevision`,
  );
  return parseCanonicalOutputRef({
    scope,
    featureId: parsed.featureId,
    portId: parsed.portId,
    outputRevision,
    kind: options.kind,
  }, path);
}

export interface GsOutputRefProjection {
  readonly ref: GsOutputRef;
  /** GS wire refs carry neither scope nor body kind. */
  readonly omitted: readonly ['scope', 'kind'];
}

/**
 * canonical `OutputRef` -> GS wire projection.
 *
 * `bodySetId`/`instancePath` have no GS representation and fail closed instead
 * of being dropped. Scope and body kind are reported as omitted because the GS
 * wire ref is not a persistent reference shape.
 */
export function gsOutputRefFromCanonicalOutputRef(
  ref: OutputRef,
  options: { readonly revision?: OutputRevisionWireCodec; readonly path?: string } = {},
): GsOutputRefProjection {
  const path = options.path ?? 'outputRef';
  const parsed = parseCanonicalOutputRef(ref, path);
  if (parsed.bodySetId !== undefined || parsed.instancePath !== undefined) {
    throw new ReferenceTargetError(
      'reference-target/unrepresentable-field',
      path,
      'GS OutputRef cannot represent bodySetId or instancePath',
      {
        fields: [
          ...(parsed.bodySetId === undefined ? [] : ['bodySetId']),
          ...(parsed.instancePath === undefined ? [] : ['instancePath']),
        ],
      },
    );
  }
  const outputRevision = encodeRevision(
    options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
    parsed.outputRevision,
    `${path}.outputRevision`,
  );
  let projected: GsOutputRef;
  try {
    projected = parseGsOutputRef({
      featureId: parsed.featureId,
      portId: parsed.portId,
      outputRevision,
    }, path);
  } catch (error) {
    throw referenceError(error, path);
  }
  return { ref: projected, omitted: ['scope', 'kind'] };
}

// =============================================================================
// Interop OutputRef adapter (fully pinned; exact for representable fields)
// =============================================================================

const INTEROP_OUTPUT_REF_KEYS = [
  'scope',
  'featureId',
  'portId',
  'outputRevision',
  'outputKind',
] as const;

/**
 * Interop wire vocabulary names the solid body kind "body" (same convention as
 * mate). The canonical vocabulary names it "solid". `part`/`solid` are not
 * Interop output kinds and fail closed rather than being guessed. The other
 * sheet/wire/curve/point/plane/mateConnector/composite names are identical in
 * both vocabularies and are preserved.
 */
const INTEROP_KIND_TO_CANONICAL_KIND: Readonly<Record<string, BodyKind>> = Object.freeze({
  body: 'solid',
  sheet: 'sheet',
  wire: 'wire',
  curve: 'curve',
  point: 'point',
  plane: 'plane',
  mateConnector: 'mateConnector',
  composite: 'composite',
});

const CANONICAL_KIND_TO_INTEROP_KIND: Readonly<Record<BodyKind, string>> = Object.freeze({
  solid: 'body',
  sheet: 'sheet',
  wire: 'wire',
  curve: 'curve',
  point: 'point',
  plane: 'plane',
  mateConnector: 'mateConnector',
  composite: 'composite',
});

export interface InteropOutputRefConversionOptions {
  /** Defaults to the canonical decimal wire codec (F-01). */
  readonly revision?: OutputRevisionWireCodec;
  readonly path?: string;
}

/** Interop `InteropOutputRef` -> canonical `OutputRef`. */
export function canonicalOutputRefFromInteropOutputRef(
  ref: InteropOutputRef,
  options: InteropOutputRefConversionOptions,
): OutputRef {
  const path = options.path ?? 'interopOutputRef';
  const obj = expectRecord(ref, path);
  rejectUnknownKeys(obj, INTEROP_OUTPUT_REF_KEYS, path);
  const validation = validateInteropOutputRef(obj);
  if (!validation.ok) {
    throw new ReferenceTargetError(
      'reference-target/invalid-ref',
      path,
      validation.failures[0]?.message ?? 'Invalid Interop OutputRef',
      { failures: validation.failures },
    );
  }
  if (!isNonEmptyString(obj.outputKind)) {
    throw new ReferenceTargetError(
      'reference-target/missing-field',
      `${path}.outputKind`,
      'Interop OutputRef has no body kind; the canonical OutputRef requires an explicit outputKind',
    );
  }
  const kind = INTEROP_KIND_TO_CANONICAL_KIND[obj.outputKind];
  if (kind === undefined) {
    throw new ReferenceTargetError(
      'reference-target/invalid-kind',
      `${path}.outputKind`,
      'Unknown Interop output kind; use the explicit body/sheet/wire/curve/point/plane/mateConnector/composite vocabulary',
      { outputKind: obj.outputKind },
    );
  }
  const scope = requirePinnedScope(
    scopeFromUnknown(obj.scope, `${path}.scope`),
    `${path}.scope`,
  );
  const outputRevision = decodeRevision(
    options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
    obj.outputRevision as string,
    `${path}.outputRevision`,
  );
  return parseCanonicalOutputRef({
    scope,
    featureId: obj.featureId,
    portId: obj.portId,
    outputRevision,
    kind,
  }, path);
}

/**
 * canonical `OutputRef` -> Interop wire ref.
 *
 * Interop carries the fully pinned scope and body kind, so representable
 * canonical refs round-trip without omission. `bodySetId`/`instancePath` fail
 * closed because they would be lost.
 */
export function interopOutputRefFromCanonicalOutputRef(
  ref: OutputRef,
  options: InteropOutputRefConversionOptions,
): InteropOutputRef {
  const path = options.path ?? 'outputRef';
  const parsed = parseCanonicalOutputRef(ref, path);
  if (parsed.bodySetId !== undefined || parsed.instancePath !== undefined) {
    throw new ReferenceTargetError(
      'reference-target/unrepresentable-field',
      path,
      'Interop OutputRef cannot represent bodySetId or instancePath',
      {
        fields: [
          ...(parsed.bodySetId === undefined ? [] : ['bodySetId']),
          ...(parsed.instancePath === undefined ? [] : ['instancePath']),
        ],
      },
    );
  }
  const scope = requirePinnedScope(parsed.scope, `${path}.scope`);
  const outputRevision = encodeRevision(
    options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
    parsed.outputRevision,
    `${path}.outputRevision`,
  );
  const candidate: InteropOutputRef = {
    scope: scope as InteropRefScope,
    featureId: parsed.featureId,
    portId: parsed.portId,
    outputRevision,
    outputKind: CANONICAL_KIND_TO_INTEROP_KIND[parsed.kind],
  };
  const validation = validateInteropOutputRef(candidate);
  if (!validation.ok) {
    throw new ReferenceTargetError(
      'reference-target/invalid-ref',
      path,
      validation.failures[0]?.message ?? 'Interop OutputRef validation failed',
      { failures: validation.failures },
    );
  }
  return candidate;
}

// =============================================================================
// query FeaturePersistentRef adapter (explicit outputRevision projection)
// =============================================================================

export interface QueryFeatureRefConversionOptions {
  /** Query refs pin a feature/port but do not carry the body kind. */
  readonly kind: BodyKind;
  /** Defaults to the canonical decimal wire codec (F-01). */
  readonly revision?: OutputRevisionWireCodec;
  readonly path?: string;
}

/**
 * query `FeaturePersistentRef` -> canonical `OutputRef`.
 *
 * The query ref must be a feature ref with a port and an exact revision pin.
 * `kind` is supplied explicitly (query has no body-kind slot). The query scope
 * is already pinned and is mapped through the existing scope adapter.
 */
export function canonicalOutputRefFromQueryFeatureRef(
  ref: FeaturePersistentRef,
  options: QueryFeatureRefConversionOptions,
): OutputRef {
  const path = options.path ?? 'queryFeatureRef';
  let parsed: FeaturePersistentRef;
  try {
    // F-01: same codec-first ordering as the GS adapter. Missing revisions are
    // still reported as `reference-target/missing-field` below.
    if (isRecord(ref) && ref.outputRevision !== undefined) {
      decodeRevision(
        options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
        ref.outputRevision,
        `${path}.outputRevision`,
      );
    }
    const anyRef = parseQueryPersistentRef(ref, path);
    if (anyRef.kind !== 'feature') {
      throw new ReferenceTargetError(
        'reference-target/invalid-ref',
        `${path}.kind`,
        'A query output ref must be a FeaturePersistentRef',
      );
    }
    parsed = anyRef;
  } catch (error) {
    throw referenceError(error, path);
  }
  if (!isNonEmptyString(parsed.portId)) {
    throw new ReferenceTargetError(
      'reference-target/missing-field',
      `${path}.portId`,
      'A query output ref requires an explicit portId',
    );
  }
  if (!isNonEmptyString(parsed.outputRevision)) {
    throw new ReferenceTargetError(
      'reference-target/missing-field',
      `${path}.outputRevision`,
      'A query output ref requires an explicit outputRevision pin',
    );
  }
  let scope: UnpinnedRefScope;
  try {
    scope = requirePinnedScope(
      unpinnedRefScopeFromQueryScope(parsed.scope),
      `${path}.scope`,
    );
  } catch (error) {
    throw referenceError(error, `${path}.scope`);
  }
  const outputRevision = decodeRevision(
    options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
    parsed.outputRevision,
    `${path}.outputRevision`,
  );
  return parseCanonicalOutputRef({
    scope,
    featureId: parsed.featureId,
    portId: parsed.portId,
    outputRevision,
    kind: options.kind,
  }, path);
}

export interface QueryFeatureRefProjection {
  readonly ref: FeaturePersistentRef;
  /** Query refs have no body-kind slot. */
  readonly omitted: readonly ['kind'];
}

/**
 * canonical `OutputRef` -> query `FeaturePersistentRef` projection.
 *
 * Query carries scope/feature/port/revision but no body kind, so kind is
 * reported as omitted. `bodySetId`/`instancePath` fail closed; an unpinned
 * canonical scope cannot become a query scope.
 */
export function queryFeatureRefFromCanonicalOutputRef(
  ref: OutputRef,
  options: { readonly revision?: OutputRevisionWireCodec; readonly path?: string } = {},
): QueryFeatureRefProjection {
  const path = options.path ?? 'outputRef';
  const parsed = parseCanonicalOutputRef(ref, path);
  if (parsed.bodySetId !== undefined || parsed.instancePath !== undefined) {
    throw new ReferenceTargetError(
      'reference-target/unrepresentable-field',
      path,
      'query FeaturePersistentRef cannot represent bodySetId or instancePath',
      {
        fields: [
          ...(parsed.bodySetId === undefined ? [] : ['bodySetId']),
          ...(parsed.instancePath === undefined ? [] : ['instancePath']),
        ],
      },
    );
  }
  requirePinnedScope(parsed.scope, `${path}.scope`);
  let queryScope;
  try {
    queryScope = queryScopeFromUnpinnedRefScope(parsed.scope);
  } catch (error) {
    throw referenceError(error, `${path}.scope`);
  }
  const outputRevision = encodeRevision(
    options.revision ?? DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
    parsed.outputRevision,
    `${path}.outputRevision`,
  );
  let projected: FeaturePersistentRef;
  try {
    const anyRef = parseQueryPersistentRef({
      kind: 'feature',
      scope: queryScope,
      featureId: parsed.featureId,
      portId: parsed.portId,
      outputRevision,
    }, path);
    if (anyRef.kind !== 'feature') throw new Error('unreachable feature ref kind');
    projected = anyRef;
  } catch (error) {
    throw referenceError(error, path);
  }
  return { ref: projected, omitted: ['kind'] };
}

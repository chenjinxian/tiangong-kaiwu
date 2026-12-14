/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S5-01 Feature Manifest runtime consumer/validator (internal, default off).
 *
 * # Scope
 *
 * A strict, read-only consumer of the checked-in generated artifact
 * `src/generated/feature-manifest.json`, which is produced by
 * `scripts/generate-feature-manifest.mjs` from the 122-row interface registry
 * and the reviewed executable overlay. This module provides:
 *
 * 1. Strict structural parsing of `unknown` input with fail-closed, structured
 *    `{code, path}` diagnostics: top-level/set/entry field whitelists, the
 *    caller-supplied expected FeatureType set (21 today), unique types,
 *    canonical `paramsSchema.$id` URN shape, per-interface `source.contractHash`
 *    coverage, sketch section shape, and reference checks from form fields /
 *    inputs / structural keys into `paramsSchema.properties`.
 * 2. `feature-manifest-canonical-json/v2` canonical JSON and `manifestHash`
 *    recomputation, byte-for-byte equivalent to
 *    `scripts/feature-manifest/core.mjs` (`canonicalManifestJson` /
 *    `computeManifestHash`): entries sorted by `type`, `source.interfaceIds`
 *    sorted, `migrations` sorted by `(type, from, to)`, RFC 8785-oriented key
 *    order, NFC strings, no lone surrogates, finite numbers only, `-0` -> `0`,
 *    optional fields omitted (never `null`). `sketchManifest` is included in
 *    the canonical input whenever present and is never excluded from the hash.
 * 3. A pure `off | shadow | enforce` contract handshake over
 *    `{interfaceVersion, manifestHash, sharedPackageVersion}`. `off` performs
 *    no checks; `shadow` reports mismatches as warnings only; `enforce`
 *    rejects a mismatch; a missing hash on either endpoint is a mismatch.
 *
 * # Authority boundary (ADR-MAP-20)
 *
 * The registry remains the authoring source; the generator plus reviewed
 * overlay produce the artifact. This module never generates, rewrites,
 * materializes or registers anything and is never a second authoring source.
 * It is deliberately not re-exported from `src/modeling/index.ts` or the
 * package root, registers no RPC method, does not change
 * `LubanFeatureRpcInterface.interfaceVersion`, does not write product data,
 * does not migrate or rewrite params, and does not send RPC. The handshake
 * default is `off`; `enforce` is not authorized before G1 + S-G2-01 +
 * ARB/Owner (ADR-MAP-20 §6.1(4)). `sharedPackageVersion` mismatch is a
 * diagnostic only, not a runtime fail-closed key (ADR-MAP-20 §6.1(5)).
 *
 * The SHA-256 implementation is the existing browser-safe `sha256Hex` from
 * `sha256.ts`; this module never imports `node:crypto`.
 *
 * ADR: docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md
 * AIRR: docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md (S5-01)
 * Evidence: docs/architecture/S5-01-FEATURE-MANIFEST-RUNTIME-EVIDENCE-2026-12-09.md
 */

import { sha256Hex } from './sha256.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/** Manifest set schema version produced by the generator (ADR-MAP-20 §4). */
export const FEATURE_MANIFEST_SET_SCHEMA_VERSION = '0';

/** Hash normalization recipe this consumer recomputes (ADR-MAP-20 §5.2). */
export const FEATURE_MANIFEST_RUNTIME_HASH_NORMALIZATION =
  'feature-manifest-canonical-json/v2';

/**
 * Internal schema-slice version. Bump on an incompatible shape change to this
 * module; it is not an RPC `interfaceVersion` and authorizes no release.
 */
export const FEATURE_MANIFEST_RUNTIME_SCHEMA_VERSION = 'feature-manifest-runtime/1';

export const FEATURE_CONTRACT_HANDSHAKE_MODES = Object.freeze([
  'off',
  'shadow',
  'enforce',
] as const);

export type FeatureContractHandshakeMode =
  (typeof FEATURE_CONTRACT_HANDSHAKE_MODES)[number];

/** Fail-safe default: no handshake checks until explicitly enabled. */
export const DEFAULT_FEATURE_CONTRACT_HANDSHAKE_MODE: FeatureContractHandshakeMode =
  'off';

export const FEATURE_PREVIEW_VALUES = Object.freeze(['none', 'shadow'] as const);
export const FEATURE_RISK_VALUES = Object.freeze(['safe', 'destructive'] as const);
export const FEATURE_HITL_VALUES = Object.freeze(['none', 'preview+confirm'] as const);

export const FEATURE_INPUT_ROLES = Object.freeze([
  'target',
  'tool',
  'profile',
  'path',
  'source',
  'plane',
  'sketch',
  'body',
  'port',
  'ref',
] as const);

export const FEATURE_INPUT_TYPES = Object.freeze([
  'body',
  'sheet',
  'curve',
  'plane',
  'point',
  'edge',
  'face',
  'profile',
  'feature',
  'sketch',
] as const);

export const FEATURE_INPUT_SOURCES = Object.freeze([
  'feature',
  'sketch',
  'body',
  'port',
  'ref',
  'param',
  'none',
] as const);

export const FEATURE_OUTPUT_KINDS = Object.freeze([
  'body',
  'sheet',
  'curve',
  'plane',
] as const);

export const FEATURE_TEST_LEVELS = Object.freeze([
  'L1',
  'L2',
  'L3',
  'L4',
] as const);

export const FEATURE_TEST_KINDS = Object.freeze([
  'unit',
  'contract',
  'dsl',
  'standaloneDb',
  'e2e',
  'negative',
] as const);

export const FEATURE_STRUCTURAL_KINDS = Object.freeze([
  'body',
  'feature',
  'sketch',
  'topology',
  'plane',
  'booleanTarget',
  'booleanTool',
  'profile',
  'path',
] as const);

/**
 * Existing ribbon vocabulary used by the checked-in artifact. This is a
 * consumption-side closed vocabulary, not an authoring registry.
 */
export const FEATURE_RIBBON_GROUPS = Object.freeze([
  'selection',
  'sketch',
  'create',
  'shape',
  'pattern',
  'combine',
  'directEdit',
  'reference',
  'frames',
  'sheetMetal',
  'custom',
] as const);

const HASH_RE = /^sha256:[0-9a-f]{64}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const COMMAND_ID_RE = /^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z][A-Za-z0-9-]*)*$/;
const PORT_ID_RE = /^[a-z][A-Za-z0-9]{0,31}$/;
const I18N_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PARAMS_SCHEMA_ID_RE =
  /^urn:lubancad:feature:[A-Za-z][A-Za-z0-9]*:params:v(?:0|[1-9][0-9]*)$/;

const RIBBON_GROUP_LOOKUP = new Set<string>(FEATURE_RIBBON_GROUPS);

// =============================================================================
// Errors / diagnostics
// =============================================================================

export type FeatureManifestRuntimeErrorCode =
  | 'manifest-runtime/invalid-input'
  | 'manifest-runtime/invalid-json-value'
  | 'manifest-runtime/unknown-field'
  | 'manifest-runtime/missing-field'
  | 'manifest-runtime/invalid-field'
  | 'manifest-runtime/invalid-semver'
  | 'manifest-runtime/invalid-hash'
  | 'manifest-runtime/unsupported-schema-version'
  | 'manifest-runtime/generated-header'
  | 'manifest-runtime/hash-normalization-mismatch'
  | 'manifest-runtime/entry-count'
  | 'manifest-runtime/duplicate-type'
  | 'manifest-runtime/missing-type'
  | 'manifest-runtime/unknown-type'
  | 'manifest-runtime/duplicate-interface-id'
  | 'manifest-runtime/contract-hash-coverage'
  | 'manifest-runtime/registry-version-mismatch'
  | 'manifest-runtime/interface-version-mismatch'
  | 'manifest-runtime/schema-id-mismatch'
  | 'manifest-runtime/params-version-mismatch'
  | 'manifest-runtime/params-reference-missing'
  | 'manifest-runtime/envelope-key-in-structural'
  | 'manifest-runtime/duplicate-command-id'
  | 'manifest-runtime/duplicate-ai-tool'
  | 'manifest-runtime/duplicate-test-id'
  | 'manifest-runtime/duplicate-port-id'
  | 'manifest-runtime/duplicate-form-field'
  | 'manifest-runtime/duplicate-migration'
  | 'manifest-runtime/hash-mismatch'
  | 'manifest-runtime/invalid-handshake-mode'
  | 'manifest-runtime/lone-surrogate'
  | 'manifest-runtime/non-finite-number'
  | 'manifest-runtime/unsupported-value';

/** Structured, locale-neutral failure for manifest parsing and hashing. */
export class FeatureManifestRuntimeError extends Error {
  public readonly code: FeatureManifestRuntimeErrorCode;
  public readonly path: string;

  public constructor(
    code: FeatureManifestRuntimeErrorCode,
    path: string,
    message: string,
  ) {
    super(message);
    this.name = 'FeatureManifestRuntimeError';
    this.code = code;
    this.path = path;
  }
}

export interface FeatureManifestDiagnosticV1 {
  readonly code: FeatureManifestRuntimeErrorCode;
  readonly path: string;
  readonly message: string;
}

class ValidationContext {
  public readonly diagnostics: FeatureManifestDiagnosticV1[] = [];

  public add(
    code: FeatureManifestRuntimeErrorCode,
    path: string,
    message: string,
  ): undefined {
    this.diagnostics.push({ code, path, message });
    return undefined;
  }
}

// =============================================================================
// JSON value shapes for the manifest set
// =============================================================================

export type FeatureManifestJsonValue =
  | null
  | boolean
  | number
  | string
  | FeatureManifestJsonValue[]
  | { [key: string]: FeatureManifestJsonValue };

export interface FeatureManifestContractAnchorV1 {
  readonly interfaceVersion: string;
  readonly sharedPackageVersion: string;
  readonly registryVersion: string;
  readonly registryRootHash: string;
  readonly familyXRootHash?: string;
  readonly paramsRegistryVersion?: string;
}

export interface FeatureManifestEntrySourceV1 {
  readonly interfaceIds: readonly string[];
  readonly contractHash: Readonly<Record<string, string>>;
  readonly registryVersion: string;
}

export type FeatureManifestFormFieldKindV1 = 'number' | 'boolean' | 'string';

export interface FeatureManifestFormFieldV1 {
  readonly name: string;
  readonly kind: FeatureManifestFormFieldKindV1;
  readonly labelKey: string;
  readonly unit?: string;
  readonly default?: FeatureManifestJsonValue;
  readonly min?: number;
  readonly max?: number;
  readonly group?: string;
}

export interface FeatureManifestFormSchemaV1 {
  readonly fields: readonly FeatureManifestFormFieldV1[];
}

export interface FeatureManifestInputV1 {
  readonly role: (typeof FEATURE_INPUT_ROLES)[number];
  readonly type: (typeof FEATURE_INPUT_TYPES)[number];
  readonly source: (typeof FEATURE_INPUT_SOURCES)[number];
  readonly paramKey?: string;
  readonly required: boolean;
  readonly multiplicity: 'one' | 'many';
}

export interface FeatureManifestOutputV1 {
  readonly portId: string;
  readonly kind: (typeof FEATURE_OUTPUT_KINDS)[number];
  readonly cardinality: 'one' | 'many';
}

export interface FeatureManifestStructuralKeyV1 {
  readonly key: string;
  readonly kind: (typeof FEATURE_STRUCTURAL_KINDS)[number];
  readonly readOnlyOnEdit: boolean;
}

export interface FeatureManifestToolSpecV1 {
  readonly commandId: string;
  readonly toolId?: string;
  readonly ribbonGroup: (typeof FEATURE_RIBBON_GROUPS)[number];
  readonly iconKey?: string;
}

export interface FeatureManifestAiSpecV1 {
  readonly toolName: string;
  readonly descriptionKey: string;
  readonly dslEligible: boolean;
  readonly exampleOps?: readonly string[];
}

export interface FeatureManifestCapabilityV1 {
  readonly key: string;
  readonly featureFlag?: string;
}

export interface FeatureManifestI18nKeyV1 {
  readonly label: string;
  readonly description?: string;
}

export interface FeatureManifestTestV1 {
  readonly id: string;
  readonly level: (typeof FEATURE_TEST_LEVELS)[number];
  readonly kind: (typeof FEATURE_TEST_KINDS)[number];
  readonly required: boolean;
}

export type FeatureManifestParamsSchemaV1 = Readonly<
  Record<string, FeatureManifestJsonValue>
>;

export interface FeatureManifestEntryV1 {
  readonly type: string;
  readonly source: FeatureManifestEntrySourceV1;
  readonly paramVersion: number;
  readonly paramsSchema: FeatureManifestParamsSchemaV1;
  readonly formSchema: FeatureManifestFormSchemaV1;
  readonly inputs: readonly FeatureManifestInputV1[];
  readonly outputs: readonly FeatureManifestOutputV1[];
  readonly structuralKeys: readonly FeatureManifestStructuralKeyV1[];
  readonly evaluatorKey: string;
  readonly preview: (typeof FEATURE_PREVIEW_VALUES)[number];
  readonly risk: (typeof FEATURE_RISK_VALUES)[number];
  readonly hitl: (typeof FEATURE_HITL_VALUES)[number];
  readonly toolSpec: FeatureManifestToolSpecV1;
  readonly aiSpec: FeatureManifestAiSpecV1;
  readonly capability: FeatureManifestCapabilityV1;
  readonly i18nKey: FeatureManifestI18nKeyV1;
  readonly tests: readonly FeatureManifestTestV1[];
}

export interface FeatureManifestMigrationV1 {
  readonly type: string;
  readonly from: number;
  readonly to: number;
  readonly key: string;
  readonly reversible: boolean;
  readonly fixtureId: string;
}

export interface FeatureManifestSketchSectionV1 {
  readonly status: 'not-frozen' | 'frozen';
  readonly registryVersion: string;
  readonly interfaceIds: readonly string[];
  readonly contractHash: Readonly<Record<string, string>>;
}

export interface FeatureManifestSetV1 {
  readonly manifestSchemaVersion: string;
  readonly manifestVersion: string;
  readonly contractAnchor: FeatureManifestContractAnchorV1;
  readonly entries: readonly FeatureManifestEntryV1[];
  readonly migrations: readonly FeatureManifestMigrationV1[];
  readonly sketchManifest?: FeatureManifestSketchSectionV1;
}

/**
 * Non-semantic generated header. It never enters `manifestHash`; only
 * `manifestHash`/`hashNormalization` participate in verification.
 */
export interface FeatureManifestGeneratedHeaderV1 {
  readonly notice?: string;
  readonly generator?: string;
  readonly mode?: string;
  readonly hashNormalization?: string;
  readonly manifestHash?: string;
  readonly registryVersion?: string;
  readonly registryRootHash?: string;
  readonly entryCount?: number;
  readonly frozen?: Readonly<Record<string, FeatureManifestJsonValue>>;
  readonly [key: string]: unknown;
}

export interface FeatureManifestArtifactV1 {
  readonly generated?: FeatureManifestGeneratedHeaderV1;
  readonly set: FeatureManifestSetV1;
}

export interface FeatureManifestValidationOptionsV1 {
  /**
   * Explicit expected FeatureType set. This consumer never derives the set
   * from the artifact under validation; an orphan or missing type fails.
   */
  readonly expectedTypes: readonly string[];
  /** When present, `contractAnchor.interfaceVersion` must equal it. */
  readonly expectedInterfaceVersion?: string;
  /** When present, `verifyFeatureManifestArtifact` compares the hash to it. */
  readonly expectedManifestHash?: string;
}

export interface FeatureManifestArtifactValidationResultV1 {
  readonly ok: boolean;
  readonly diagnostics: readonly FeatureManifestDiagnosticV1[];
  readonly artifact?: FeatureManifestArtifactV1;
  readonly manifestHash?: string;
}

export interface FeatureManifestVerificationResultV1
  extends FeatureManifestArtifactValidationResultV1 {
  readonly recordedManifestHash?: string;
}

// =============================================================================
// Canonical JSON (RFC 8785-oriented, repository normalization v2)
// =============================================================================

function compareUtf16CodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function hasLoneSurrogate(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function formatJsonPath(path: readonly (string | number)[]): string {
  if (path.length === 0) return '$';
  let out = '$';
  for (const segment of path) {
    out += typeof segment === 'number' ? `[${segment}]` : `.${segment}`;
  }
  return out;
}

function canonicalJsonV2(
  value: unknown,
  path: readonly (string | number)[] = [],
): string {
  if (value === null) return 'null';
  const type = typeof value;
  if (type === 'boolean') return value === true ? 'true' : 'false';
  if (type === 'number') {
    if (!Number.isFinite(value)) {
      throw new FeatureManifestRuntimeError(
        'manifest-runtime/non-finite-number',
        formatJsonPath(path),
        'non-finite numbers are not canonical JSON',
      );
    }
    if (Object.is(value, -0)) return '0';
    return JSON.stringify(value);
  }
  if (type === 'string') {
    const text = (value as string).normalize('NFC');
    if (hasLoneSurrogate(text)) {
      throw new FeatureManifestRuntimeError(
        'manifest-runtime/lone-surrogate',
        formatJsonPath(path),
        'lone surrogates are not canonical JSON',
      );
    }
    return JSON.stringify(text);
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (let index = 0; index < value.length; index += 1) {
      const item = value[index];
      if (item === undefined) {
        throw new FeatureManifestRuntimeError(
          'manifest-runtime/invalid-json-value',
          formatJsonPath([...path, index]),
          'undefined array items are not canonical JSON',
        );
      }
      parts.push(canonicalJsonV2(item, [...path, index]));
    }
    return `[${parts.join(',')}]`;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort(compareUtf16CodeUnits);
    const parts: string[] = [];
    for (const key of keys) {
      const normalizedKey = key.normalize('NFC');
      if (hasLoneSurrogate(normalizedKey)) {
        throw new FeatureManifestRuntimeError(
          'manifest-runtime/lone-surrogate',
          formatJsonPath([...path, key]),
          'lone surrogate in object key',
        );
      }
      parts.push(
        `${JSON.stringify(normalizedKey)}:${canonicalJsonV2(value[key], [
          ...path,
          key,
        ])}`,
      );
    }
    return `{${parts.join(',')}}`;
  }
  throw new FeatureManifestRuntimeError(
    'manifest-runtime/unsupported-value',
    formatJsonPath(path),
    `unsupported ${type} value in canonical JSON`,
  );
}

/**
 * Canonical manifest input per ADR-MAP-20 §5.1 and `core.mjs`:
 * entries sorted by `type`, each `source.interfaceIds` sorted, migrations
 * sorted by `(type, from, to)`, optional sections omitted when absent.
 * `sketchManifest` is passed through unchanged (and is therefore included in
 * the hash whenever present); its array order is authoritative input.
 */
export function featureManifestCanonicalInputV1(
  set: FeatureManifestSetV1,
): FeatureManifestSetV1 {
  if (!isPlainObject(set)) {
    throw new FeatureManifestRuntimeError(
      'manifest-runtime/invalid-input',
      '$',
      'manifest set must be a plain object',
    );
  }
  if (Object.prototype.hasOwnProperty.call(set, '_generated')) {
    throw new FeatureManifestRuntimeError(
      'manifest-runtime/generated-header',
      'artifact._generated',
      'the generated artifact header is not part of the canonical manifest input',
    );
  }
  const entries = [...set.entries]
    .map((entry) => ({
      ...entry,
      source: {
        ...entry.source,
        interfaceIds: [...entry.source.interfaceIds].sort(compareUtf16CodeUnits),
      },
    }))
    .sort((left, right) => compareUtf16CodeUnits(left.type, right.type));
  const migrations = [...set.migrations].sort((left, right) => {
    const typeOrder = compareUtf16CodeUnits(left.type, right.type);
    if (typeOrder !== 0) return typeOrder;
    if (left.from !== right.from) return left.from - right.from;
    return left.to - right.to;
  });
  return {
    manifestSchemaVersion: set.manifestSchemaVersion,
    manifestVersion: set.manifestVersion,
    contractAnchor: set.contractAnchor,
    entries,
    migrations,
    ...(set.sketchManifest === undefined
      ? {}
      : { sketchManifest: set.sketchManifest }),
  };
}

/** Canonical manifest JSON string whose UTF-8 bytes are hashed. */
export function canonicalFeatureManifestJson(
  set: FeatureManifestSetV1,
): string {
  return canonicalJsonV2(featureManifestCanonicalInputV1(set));
}

/**
 * `manifestHash = "sha256:" + sha256(canonical manifest JSON)`, exactly the
 * generator's `computeManifestHash`. Never excludes `sketchManifest` when
 * present and never excludes `contractAnchor.registryRootHash`.
 */
export function computeFeatureManifestHash(set: FeatureManifestSetV1): string {
  return `sha256:${sha256Hex(canonicalFeatureManifestJson(set))}`;
}

// =============================================================================
// Parsing helpers
// =============================================================================

const ENTRY_KEYS = [
  'type',
  'source',
  'paramVersion',
  'paramsSchema',
  'formSchema',
  'inputs',
  'outputs',
  'structuralKeys',
  'evaluatorKey',
  'preview',
  'risk',
  'hitl',
  'toolSpec',
  'aiSpec',
  'capability',
  'i18nKey',
  'tests',
] as const;

const SET_KEYS = [
  'manifestSchemaVersion',
  'manifestVersion',
  'contractAnchor',
  'entries',
  'migrations',
  'sketchManifest',
] as const;

const ARTIFACT_KEYS = ['_generated', ...SET_KEYS] as const;

const ANCHOR_KEYS = [
  'interfaceVersion',
  'sharedPackageVersion',
  'registryVersion',
  'registryRootHash',
  'familyXRootHash',
  'paramsRegistryVersion',
] as const;

const SOURCE_KEYS = ['interfaceIds', 'contractHash', 'registryVersion'] as const;
const FORM_SCHEMA_KEYS = ['fields'] as const;
const FORM_FIELD_KEYS = [
  'name',
  'kind',
  'labelKey',
  'unit',
  'default',
  'min',
  'max',
  'group',
] as const;
const INPUT_KEYS = [
  'role',
  'type',
  'source',
  'paramKey',
  'required',
  'multiplicity',
] as const;
const OUTPUT_KEYS = ['portId', 'kind', 'cardinality'] as const;
const STRUCTURAL_KEY_KEYS = ['key', 'kind', 'readOnlyOnEdit'] as const;
const TOOL_SPEC_KEYS = ['commandId', 'toolId', 'ribbonGroup', 'iconKey'] as const;
const AI_SPEC_KEYS = [
  'toolName',
  'descriptionKey',
  'dslEligible',
  'exampleOps',
] as const;
const CAPABILITY_KEYS = ['key', 'featureFlag'] as const;
const I18N_KEY_KEYS = ['label', 'description'] as const;
const TEST_KEYS = ['id', 'level', 'kind', 'required'] as const;
const MIGRATION_KEYS = [
  'type',
  'from',
  'to',
  'key',
  'reversible',
  'fixtureId',
] as const;
const SKETCH_KEYS = [
  'status',
  'registryVersion',
  'interfaceIds',
  'contractHash',
] as const;

function defineDataProperty(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function omitUndefined<T extends Record<string, unknown>>(record: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== undefined) result[key] = value;
  }
  return result as T;
}

function rejectUnknownFields(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  ctx: ValidationContext,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      ctx.add(
        'manifest-runtime/unknown-field',
        `${path}.${key}`,
        `unknown field "${key}"`,
      );
    }
  }
}

function expectPlainObject(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): Record<string, unknown> | undefined {
  if (!isPlainObject(value)) {
    return ctx.add(
      'manifest-runtime/invalid-field',
      path,
      'expected a plain JSON object',
    );
  }
  return value;
}

function expectArray(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): unknown[] | undefined {
  if (!Array.isArray(value)) {
    return ctx.add(
      'manifest-runtime/invalid-field',
      path,
      'expected a JSON array',
    );
  }
  for (let index = 0; index < value.length; index += 1) {
    if (!(index in value) || value[index] === undefined) {
      return ctx.add(
        'manifest-runtime/invalid-json-value',
        `${path}[${index}]`,
        'dense array items are required',
      );
    }
  }
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): string | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return ctx.add(
      'manifest-runtime/invalid-field',
      path,
      'expected a non-empty string',
    );
  }
  if (hasLoneSurrogate(value)) {
    return ctx.add(
      'manifest-runtime/lone-surrogate',
      path,
      'string contains a lone surrogate',
    );
  }
  return value;
}

function expectSemver(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): string | undefined {
  const text = expectNonEmptyString(value, path, ctx);
  if (text === undefined) return undefined;
  if (!SEMVER_RE.test(text)) {
    return ctx.add(
      'manifest-runtime/invalid-semver',
      path,
      'expected a SemVer string',
    );
  }
  return text;
}

function expectHash(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): string | undefined {
  if (typeof value !== 'string' || !HASH_RE.test(value)) {
    return ctx.add(
      'manifest-runtime/invalid-hash',
      path,
      'expected "sha256:<64 lowercase hex>"',
    );
  }
  return value;
}

function expectBoolean(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): boolean | undefined {
  if (typeof value !== 'boolean') {
    return ctx.add(
      'manifest-runtime/invalid-field',
      path,
      'expected a boolean',
    );
  }
  return value;
}

function expectFiniteNumber(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return ctx.add(
      'manifest-runtime/invalid-field',
      path,
      'expected a finite number',
    );
  }
  return value;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): number | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return ctx.add(
      'manifest-runtime/invalid-field',
      path,
      'expected an integer >= 0',
    );
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  ctx: ValidationContext,
): T | undefined {
  if (
    typeof value !== 'string' ||
    !(allowed as readonly string[]).includes(value)
  ) {
    return ctx.add(
      'manifest-runtime/invalid-field',
      path,
      `expected one of: ${allowed.join(', ')}`,
    );
  }
  return value as T;
}

/**
 * Deep-copy a JSON value, rejecting non-canonical values (non-finite numbers,
 * lone surrogates, undefined/holes, accessors, non-plain objects). The copy is
 * what the parser returns, so the caller's input is never mutated.
 */
function cloneJsonValue(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): FeatureManifestJsonValue | undefined {
  if (value === null) return null;
  const type = typeof value;
  if (type === 'boolean') return value as boolean;
  if (type === 'number') {
    if (!Number.isFinite(value)) {
      return ctx.add(
        'manifest-runtime/non-finite-number',
        path,
        'non-finite numbers are not canonical JSON',
      );
    }
    return value as number;
  }
  if (type === 'string') {
    if (hasLoneSurrogate(value as string)) {
      return ctx.add(
        'manifest-runtime/lone-surrogate',
        path,
        'string contains a lone surrogate',
      );
    }
    return value as string;
  }
  if (Array.isArray(value)) {
    const items: FeatureManifestJsonValue[] = [];
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value) || value[index] === undefined) {
        return ctx.add(
          'manifest-runtime/invalid-json-value',
          `${path}[${index}]`,
          'undefined array items are not canonical JSON',
        );
      }
      const item = cloneJsonValue(value[index], `${path}[${index}]`, ctx);
      if (item === undefined) return undefined;
      items.push(item);
    }
    return items;
  }
  if (isPlainObject(value)) {
    const result: Record<string, FeatureManifestJsonValue> = {};
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (
        descriptor === undefined ||
        !('value' in descriptor) ||
        !descriptor.enumerable
      ) {
        return ctx.add(
          'manifest-runtime/invalid-json-value',
          `${path}.${key}`,
          'own enumerable data properties are required',
        );
      }
      const item = cloneJsonValue(descriptor.value, `${path}.${key}`, ctx);
      if (item === undefined) return undefined;
      defineDataProperty(result, key, item);
    }
    return result;
  }
  return ctx.add(
    'manifest-runtime/unsupported-value',
    path,
    `unsupported ${type} JSON value`,
  );
}

function canonicalParamsSchemaId(type: string, paramVersion: number): string {
  return `urn:lubancad:feature:${type}:params:v${paramVersion}`;
}

interface ParsedValidationOptions {
  readonly expectedTypes: readonly string[];
  readonly expectedTypeLookup: ReadonlySet<string>;
  readonly expectedInterfaceVersion?: string;
  readonly expectedManifestHash?: string;
}

function parseValidationOptions(
  value: unknown,
  ctx: ValidationContext,
): ParsedValidationOptions | undefined {
  const start = ctx.diagnostics.length;
  const options = expectPlainObject(value, 'options', ctx);
  if (options === undefined) return undefined;
  const rawTypes = expectArray(options.expectedTypes, 'options.expectedTypes', ctx);
  const expectedTypes: string[] = [];
  if (rawTypes !== undefined) {
    if (rawTypes.length === 0) {
      ctx.add(
        'manifest-runtime/invalid-input',
        'options.expectedTypes',
        'expected a non-empty FeatureType set',
      );
    }
    const seen = new Set<string>();
    rawTypes.forEach((raw, index) => {
      const type = expectNonEmptyString(
        raw,
        `options.expectedTypes[${index}]`,
        ctx,
      );
      if (type === undefined) return;
      if (seen.has(type)) {
        ctx.add(
          'manifest-runtime/invalid-input',
          `options.expectedTypes[${index}]`,
          `duplicate expected FeatureType "${type}"`,
        );
        return;
      }
      seen.add(type);
      expectedTypes.push(type);
    });
  }
  let expectedInterfaceVersion: string | undefined;
  if (options.expectedInterfaceVersion !== undefined) {
    expectedInterfaceVersion = expectSemver(
      options.expectedInterfaceVersion,
      'options.expectedInterfaceVersion',
      ctx,
    );
  }
  let expectedManifestHash: string | undefined;
  if (options.expectedManifestHash !== undefined) {
    expectedManifestHash = expectHash(
      options.expectedManifestHash,
      'options.expectedManifestHash',
      ctx,
    );
  }
  if (ctx.diagnostics.length > start) return undefined;
  return {
    expectedTypes,
    expectedTypeLookup: new Set(expectedTypes),
    ...(expectedInterfaceVersion === undefined
      ? {}
      : { expectedInterfaceVersion }),
    ...(expectedManifestHash === undefined ? {} : { expectedManifestHash }),
  };
}

// =============================================================================
// Structured parsers
// =============================================================================

function parseContractAnchor(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  options: ParsedValidationOptions,
): FeatureManifestContractAnchorV1 | undefined {
  const start = ctx.diagnostics.length;
  const anchor = expectPlainObject(value, path, ctx);
  if (anchor === undefined) return undefined;
  rejectUnknownFields(anchor, ANCHOR_KEYS, path, ctx);

  const interfaceVersion = expectSemver(
    anchor.interfaceVersion,
    `${path}.interfaceVersion`,
    ctx,
  );
  const sharedPackageVersion = expectSemver(
    anchor.sharedPackageVersion,
    `${path}.sharedPackageVersion`,
    ctx,
  );
  const registryVersion = expectSemver(
    anchor.registryVersion,
    `${path}.registryVersion`,
    ctx,
  );
  const registryRootHash = expectHash(
    anchor.registryRootHash,
    `${path}.registryRootHash`,
    ctx,
  );
  const familyXRootHash =
    anchor.familyXRootHash === undefined
      ? undefined
      : expectHash(anchor.familyXRootHash, `${path}.familyXRootHash`, ctx);
  const paramsRegistryVersion =
    anchor.paramsRegistryVersion === undefined
      ? undefined
      : expectSemver(
          anchor.paramsRegistryVersion,
          `${path}.paramsRegistryVersion`,
          ctx,
        );

  if (
    interfaceVersion !== undefined &&
    options.expectedInterfaceVersion !== undefined &&
    interfaceVersion !== options.expectedInterfaceVersion
  ) {
    ctx.add(
      'manifest-runtime/interface-version-mismatch',
      `${path}.interfaceVersion`,
      `manifest interfaceVersion "${interfaceVersion}" != expected "${options.expectedInterfaceVersion}"`,
    );
  }

  if (ctx.diagnostics.length > start) return undefined;
  return omitUndefined({
    interfaceVersion,
    sharedPackageVersion,
    registryVersion,
    registryRootHash,
    familyXRootHash,
    paramsRegistryVersion,
  });
}

function parseEntrySource(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  anchorRegistryVersion: string | undefined,
): FeatureManifestEntrySourceV1 | undefined {
  const start = ctx.diagnostics.length;
  const source = expectPlainObject(value, path, ctx);
  if (source === undefined) return undefined;
  rejectUnknownFields(source, SOURCE_KEYS, path, ctx);

  const rawIds = expectArray(source.interfaceIds, `${path}.interfaceIds`, ctx);
  const interfaceIds: string[] = [];
  if (rawIds !== undefined) {
    if (rawIds.length === 0) {
      ctx.add(
        'manifest-runtime/missing-field',
        `${path}.interfaceIds`,
        'expected at least one interfaceId',
      );
    }
    const seenIds = new Set<string>();
    rawIds.forEach((raw, index) => {
      const interfaceId = expectNonEmptyString(
        raw,
        `${path}.interfaceIds[${index}]`,
        ctx,
      );
      if (interfaceId === undefined) return;
      if (seenIds.has(interfaceId)) {
        ctx.add(
          'manifest-runtime/duplicate-interface-id',
          `${path}.interfaceIds[${index}]`,
          `duplicate interfaceId "${interfaceId}"`,
        );
        return;
      }
      seenIds.add(interfaceId);
      interfaceIds.push(interfaceId);
    });
  }

  const rawContractHash = expectPlainObject(
    source.contractHash,
    `${path}.contractHash`,
    ctx,
  );
  const contractHash: Record<string, string> = {};
  if (rawContractHash !== undefined && rawIds !== undefined) {
    const idLookup = new Set(interfaceIds);
    for (const interfaceId of interfaceIds) {
      if (!Object.prototype.hasOwnProperty.call(rawContractHash, interfaceId)) {
        ctx.add(
          'manifest-runtime/contract-hash-coverage',
          `${path}.contractHash.${interfaceId}`,
          `missing contractHash for interfaceId "${interfaceId}"`,
        );
      }
    }
    for (const key of Object.keys(rawContractHash)) {
      if (!idLookup.has(key)) {
        ctx.add(
          'manifest-runtime/contract-hash-coverage',
          `${path}.contractHash.${key}`,
          `contractHash for unknown interfaceId "${key}"`,
        );
      }
      const hash = expectHash(
        rawContractHash[key],
        `${path}.contractHash.${key}`,
        ctx,
      );
      if (hash !== undefined) defineDataProperty(contractHash, key, hash);
    }
  }

  const registryVersion = expectSemver(
    source.registryVersion,
    `${path}.registryVersion`,
    ctx,
  );
  if (
    registryVersion !== undefined &&
    anchorRegistryVersion !== undefined &&
    registryVersion !== anchorRegistryVersion
  ) {
    ctx.add(
      'manifest-runtime/registry-version-mismatch',
      `${path}.registryVersion`,
      `source.registryVersion "${registryVersion}" must equal contractAnchor.registryVersion "${anchorRegistryVersion}"`,
    );
  }

  if (ctx.diagnostics.length > start) return undefined;
  return {
    interfaceIds,
    contractHash,
    registryVersion,
  };
}

function parseParamsSchema(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  type: string | undefined,
  paramVersion: number | undefined,
): FeatureManifestParamsSchemaV1 | undefined {
  const start = ctx.diagnostics.length;
  const schema = expectPlainObject(value, path, ctx);
  if (schema === undefined) return undefined;

  const id = expectNonEmptyString(schema.$id, `${path}.$id`, ctx);
  if (id !== undefined && !PARAMS_SCHEMA_ID_RE.test(id)) {
    ctx.add(
      'manifest-runtime/schema-id-mismatch',
      `${path}.$id`,
      'expected "urn:lubancad:feature:<type>:params:v<N>"',
    );
  } else if (
    id !== undefined &&
    type !== undefined &&
    paramVersion !== undefined &&
    id !== canonicalParamsSchemaId(type, paramVersion)
  ) {
    ctx.add(
      'manifest-runtime/schema-id-mismatch',
      `${path}.$id`,
      `expected "${canonicalParamsSchemaId(type, paramVersion)}"`,
    );
  }

  if (schema.type !== 'object') {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.type`,
      'paramsSchema.type must be "object"',
    );
  }

  const properties = expectPlainObject(
    schema.properties,
    `${path}.properties`,
    ctx,
  );
  if (properties !== undefined) {
    if (Object.keys(properties).length === 0) {
      ctx.add(
        'manifest-runtime/missing-field',
        `${path}.properties`,
        'paramsSchema.properties must be non-empty',
      );
    }
    for (const [name, property] of Object.entries(properties)) {
      if (!isPlainObject(property)) {
        ctx.add(
          'manifest-runtime/invalid-field',
          `${path}.properties.${name}`,
          'property schema must be an object',
        );
        continue;
      }
      if (property.type !== undefined) {
        if (
          typeof property.type !== 'string' ||
          property.type.length === 0
        ) {
          ctx.add(
            'manifest-runtime/invalid-field',
            `${path}.properties.${name}.type`,
            'property schema type must be a non-empty string',
          );
        }
      }
    }
    const versionProperty = properties.paramsVersion;
    if (!isPlainObject(versionProperty)) {
      ctx.add(
        'manifest-runtime/missing-field',
        `${path}.properties.paramsVersion`,
        'paramsSchema must declare a paramsVersion property',
      );
    } else {
      if (versionProperty.type !== 'integer') {
        ctx.add(
          'manifest-runtime/invalid-field',
          `${path}.properties.paramsVersion.type`,
          'paramsVersion schema type must be "integer"',
        );
      }
      if (
        typeof versionProperty.const !== 'number' ||
        !Number.isInteger(versionProperty.const)
      ) {
        ctx.add(
          'manifest-runtime/invalid-field',
          `${path}.properties.paramsVersion.const`,
          'paramsVersion schema must pin an integer const',
        );
      } else if (
        paramVersion !== undefined &&
        versionProperty.const !== paramVersion
      ) {
        ctx.add(
          'manifest-runtime/params-version-mismatch',
          `${path}.properties.paramsVersion.const`,
          `paramsVersion const ${versionProperty.const} != entry paramVersion ${paramVersion}`,
        );
      }
    }
  }

  const required = expectArray(schema.required, `${path}.required`, ctx);
  if (required !== undefined) {
    const seen = new Set<string>();
    for (let index = 0; index < required.length; index += 1) {
      const name = expectNonEmptyString(
        required[index],
        `${path}.required[${index}]`,
        ctx,
      );
      if (name === undefined) continue;
      if (seen.has(name)) {
        ctx.add(
          'manifest-runtime/invalid-field',
          `${path}.required[${index}]`,
          `duplicate required key "${name}"`,
        );
      }
      seen.add(name);
    }
    if (!seen.has('paramsVersion')) {
      ctx.add(
        'manifest-runtime/missing-field',
        `${path}.required`,
        'paramsVersion must be required',
      );
    }
  }

  if (schema.additionalProperties !== false) {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.additionalProperties`,
      'paramsSchema.additionalProperties must be false',
    );
  }

  const cloned = cloneJsonValue(schema, path, ctx);
  if (ctx.diagnostics.length > start || cloned === undefined) return undefined;
  return cloned as unknown as FeatureManifestParamsSchemaV1;
}

function paramsSchemaProperties(
  paramsSchema: FeatureManifestParamsSchemaV1 | undefined,
): Record<string, unknown> | undefined {
  if (paramsSchema === undefined) return undefined;
  const properties = paramsSchema.properties;
  return isPlainObject(properties) ? properties : undefined;
}

function propertySchemaType(
  paramsSchema: FeatureManifestParamsSchemaV1 | undefined,
  name: string,
): unknown {
  const properties = paramsSchemaProperties(paramsSchema);
  if (properties === undefined) return undefined;
  const property = properties[name];
  return isPlainObject(property) ? property.type : undefined;
}

function parseFormField(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  paramsSchema: FeatureManifestParamsSchemaV1 | undefined,
): FeatureManifestFormFieldV1 | undefined {
  const start = ctx.diagnostics.length;
  const field = expectPlainObject(value, path, ctx);
  if (field === undefined) return undefined;
  rejectUnknownFields(field, FORM_FIELD_KEYS, path, ctx);

  const name = expectNonEmptyString(field.name, `${path}.name`, ctx);
  const kind = expectEnum(
    field.kind,
    ['number', 'boolean', 'string'] as const,
    `${path}.kind`,
    ctx,
  );
  const labelKey = expectNonEmptyString(
    field.labelKey,
    `${path}.labelKey`,
    ctx,
  );
  const unit =
    field.unit === undefined
      ? undefined
      : expectNonEmptyString(field.unit, `${path}.unit`, ctx);
  const group =
    field.group === undefined
      ? undefined
      : expectNonEmptyString(field.group, `${path}.group`, ctx);
  const min =
    field.min === undefined
      ? undefined
      : expectFiniteNumber(field.min, `${path}.min`, ctx);
  const max =
    field.max === undefined
      ? undefined
      : expectFiniteNumber(field.max, `${path}.max`, ctx);
  const defaultValue =
    field.default === undefined
      ? undefined
      : cloneJsonValue(field.default, `${path}.default`, ctx);

  if (name !== undefined) {
    const propertyType = propertySchemaType(paramsSchema, name);
    if (paramsSchema !== undefined && propertyType === undefined) {
      const properties = paramsSchemaProperties(paramsSchema);
      if (properties === undefined || !(name in properties)) {
        ctx.add(
          'manifest-runtime/params-reference-missing',
          `${path}.name`,
          `form field "${name}" is not a paramsSchema property`,
        );
      }
    } else if (
      kind !== undefined &&
      propertyType !== undefined &&
      propertyType !== kind
    ) {
      ctx.add(
        'manifest-runtime/invalid-field',
        `${path}.kind`,
        `form field kind "${kind}" is incompatible with schema type "${
          typeof propertyType === 'string' ? propertyType : 'unknown'
        }"`,
      );
    }
  }

  if (ctx.diagnostics.length > start) return undefined;
  return omitUndefined({
    name,
    kind,
    labelKey,
    unit,
    default: defaultValue,
    min,
    max,
    group,
  });
}

function parseFormSchema(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  paramsSchema: FeatureManifestParamsSchemaV1 | undefined,
): FeatureManifestFormSchemaV1 | undefined {
  const start = ctx.diagnostics.length;
  const schema = expectPlainObject(value, path, ctx);
  if (schema === undefined) return undefined;
  rejectUnknownFields(schema, FORM_SCHEMA_KEYS, path, ctx);
  const rawFields = expectArray(schema.fields, `${path}.fields`, ctx);
  if (rawFields === undefined) return undefined;
  if (rawFields.length === 0) {
    ctx.add(
      'manifest-runtime/missing-field',
      `${path}.fields`,
      'formSchema.fields must be non-empty',
    );
    return undefined;
  }
  const fields: FeatureManifestFormFieldV1[] = [];
  const seen = new Set<string>();
  rawFields.forEach((raw, index) => {
    const field = parseFormField(raw, `${path}.fields[${index}]`, ctx, paramsSchema);
    if (field === undefined) return;
    if (seen.has(field.name)) {
      ctx.add(
        'manifest-runtime/duplicate-form-field',
        `${path}.fields[${index}].name`,
        `duplicate form field "${field.name}"`,
      );
      return;
    }
    seen.add(field.name);
    fields.push(field);
  });
  if (ctx.diagnostics.length > start) return undefined;
  return { fields };
}

function parseInputs(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  paramsSchema: FeatureManifestParamsSchemaV1 | undefined,
): FeatureManifestInputV1[] | undefined {
  const start = ctx.diagnostics.length;
  const rawInputs = expectArray(value, path, ctx);
  if (rawInputs === undefined) return undefined;
  if (rawInputs.length === 0) {
    ctx.add(
      'manifest-runtime/missing-field',
      path,
      'inputs must be non-empty',
    );
    return undefined;
  }
  const inputs: FeatureManifestInputV1[] = [];
  rawInputs.forEach((raw, index) => {
    const inputPath = `${path}[${index}]`;
    const input = expectPlainObject(raw, inputPath, ctx);
    if (input === undefined) return;
    rejectUnknownFields(input, INPUT_KEYS, inputPath, ctx);
    const role = expectEnum(input.role, FEATURE_INPUT_ROLES, `${inputPath}.role`, ctx);
    const type = expectEnum(input.type, FEATURE_INPUT_TYPES, `${inputPath}.type`, ctx);
    const source = expectEnum(
      input.source,
      FEATURE_INPUT_SOURCES,
      `${inputPath}.source`,
      ctx,
    );
    const required = expectBoolean(input.required, `${inputPath}.required`, ctx);
    const multiplicity = expectEnum(
      input.multiplicity,
      ['one', 'many'] as const,
      `${inputPath}.multiplicity`,
      ctx,
    );
    let paramKey: string | undefined;
    if (input.paramKey !== undefined) {
      paramKey = expectNonEmptyString(input.paramKey, `${inputPath}.paramKey`, ctx);
    }
    if (source === 'param') {
      if (paramKey === undefined) {
        ctx.add(
          'manifest-runtime/missing-field',
          `${inputPath}.paramKey`,
          'paramKey is required when source is "param"',
        );
      } else if (paramsSchema !== undefined) {
        const properties = paramsSchemaProperties(paramsSchema);
        if (properties === undefined || !(paramKey in properties)) {
          ctx.add(
            'manifest-runtime/params-reference-missing',
            `${inputPath}.paramKey`,
            `input paramKey "${paramKey}" is not a paramsSchema property`,
          );
        }
      }
    }
    if (
      role === undefined ||
      type === undefined ||
      source === undefined ||
      required === undefined ||
      multiplicity === undefined
    ) {
      return;
    }
    inputs.push(
      omitUndefined({
        role,
        type,
        source,
        paramKey,
        required,
        multiplicity,
      }),
    );
  });
  if (ctx.diagnostics.length > start) return undefined;
  return inputs;
}

function parseOutputs(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): FeatureManifestOutputV1[] | undefined {
  const start = ctx.diagnostics.length;
  const rawOutputs = expectArray(value, path, ctx);
  if (rawOutputs === undefined) return undefined;
  if (rawOutputs.length === 0) {
    ctx.add(
      'manifest-runtime/missing-field',
      path,
      'outputs must be non-empty',
    );
    return undefined;
  }
  const outputs: FeatureManifestOutputV1[] = [];
  const seen = new Set<string>();
  rawOutputs.forEach((raw, index) => {
    const outputPath = `${path}[${index}]`;
    const output = expectPlainObject(raw, outputPath, ctx);
    if (output === undefined) return;
    rejectUnknownFields(output, OUTPUT_KEYS, outputPath, ctx);
    const portId = expectNonEmptyString(output.portId, `${outputPath}.portId`, ctx);
    if (portId !== undefined && !PORT_ID_RE.test(portId)) {
      ctx.add(
        'manifest-runtime/invalid-field',
        `${outputPath}.portId`,
        'portId is not a valid port id',
      );
    }
    if (portId !== undefined) {
      if (seen.has(portId)) {
        ctx.add(
          'manifest-runtime/duplicate-port-id',
          `${outputPath}.portId`,
          `duplicate portId "${portId}"`,
        );
        return;
      }
      seen.add(portId);
    }
    const kind = expectEnum(output.kind, FEATURE_OUTPUT_KINDS, `${outputPath}.kind`, ctx);
    const cardinality = expectEnum(
      output.cardinality,
      ['one', 'many'] as const,
      `${outputPath}.cardinality`,
      ctx,
    );
    if (portId === undefined || kind === undefined || cardinality === undefined) {
      return;
    }
    outputs.push({ portId, kind, cardinality });
  });
  if (ctx.diagnostics.length > start) return undefined;
  return outputs;
}

function parseStructuralKeys(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  paramsSchema: FeatureManifestParamsSchemaV1 | undefined,
): FeatureManifestStructuralKeyV1[] | undefined {
  const start = ctx.diagnostics.length;
  const rawKeys = expectArray(value, path, ctx);
  if (rawKeys === undefined) return undefined;
  if (rawKeys.length === 0) {
    ctx.add(
      'manifest-runtime/missing-field',
      path,
      'structuralKeys must be non-empty',
    );
    return undefined;
  }
  const keys: FeatureManifestStructuralKeyV1[] = [];
  rawKeys.forEach((raw, index) => {
    const keyPath = `${path}[${index}]`;
    const entry = expectPlainObject(raw, keyPath, ctx);
    if (entry === undefined) return;
    rejectUnknownFields(entry, STRUCTURAL_KEY_KEYS, keyPath, ctx);
    const key = expectNonEmptyString(entry.key, `${keyPath}.key`, ctx);
    if (key === 'targetBodyId' || key === 'targetBodyIds') {
      ctx.add(
        'manifest-runtime/envelope-key-in-structural',
        `${keyPath}.key`,
        `"${key}" is a FeatureOp envelope key, not a params key`,
      );
    } else if (key !== undefined && paramsSchema !== undefined) {
      const properties = paramsSchemaProperties(paramsSchema);
      if (properties === undefined || !(key in properties)) {
        ctx.add(
          'manifest-runtime/params-reference-missing',
          `${keyPath}.key`,
          `structural key "${key}" is not a paramsSchema property`,
        );
      }
    }
    const kind = expectEnum(
      entry.kind,
      FEATURE_STRUCTURAL_KINDS,
      `${keyPath}.kind`,
      ctx,
    );
    const readOnlyOnEdit = expectBoolean(
      entry.readOnlyOnEdit,
      `${keyPath}.readOnlyOnEdit`,
      ctx,
    );
    if (key === undefined || kind === undefined || readOnlyOnEdit === undefined) {
      return;
    }
    keys.push({ key, kind, readOnlyOnEdit });
  });
  if (ctx.diagnostics.length > start) return undefined;
  return keys;
}

function parseToolSpec(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): FeatureManifestToolSpecV1 | undefined {
  const start = ctx.diagnostics.length;
  const toolSpec = expectPlainObject(value, path, ctx);
  if (toolSpec === undefined) return undefined;
  rejectUnknownFields(toolSpec, TOOL_SPEC_KEYS, path, ctx);
  const commandId = expectNonEmptyString(
    toolSpec.commandId,
    `${path}.commandId`,
    ctx,
  );
  if (commandId !== undefined && !COMMAND_ID_RE.test(commandId)) {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.commandId`,
      'commandId must be a camelCase/dotted command id',
    );
  }
  const ribbonGroup = expectNonEmptyString(
    toolSpec.ribbonGroup,
    `${path}.ribbonGroup`,
    ctx,
  );
  if (ribbonGroup !== undefined && !RIBBON_GROUP_LOOKUP.has(ribbonGroup)) {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.ribbonGroup`,
      `ribbonGroup "${ribbonGroup}" is not in the existing ribbon vocabulary`,
    );
  }
  const toolId =
    toolSpec.toolId === undefined
      ? undefined
      : expectNonEmptyString(toolSpec.toolId, `${path}.toolId`, ctx);
  const iconKey =
    toolSpec.iconKey === undefined
      ? undefined
      : expectNonEmptyString(toolSpec.iconKey, `${path}.iconKey`, ctx);
  if (ctx.diagnostics.length > start) return undefined;
  return omitUndefined({
    commandId,
    toolId,
    ribbonGroup,
    iconKey,
  }) as unknown as FeatureManifestToolSpecV1;
}

function parseAiSpec(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): FeatureManifestAiSpecV1 | undefined {
  const start = ctx.diagnostics.length;
  const aiSpec = expectPlainObject(value, path, ctx);
  if (aiSpec === undefined) return undefined;
  rejectUnknownFields(aiSpec, AI_SPEC_KEYS, path, ctx);
  const toolName = expectNonEmptyString(
    aiSpec.toolName,
    `${path}.toolName`,
    ctx,
  );
  const descriptionKey = expectNonEmptyString(
    aiSpec.descriptionKey,
    `${path}.descriptionKey`,
    ctx,
  );
  const dslEligible = expectBoolean(
    aiSpec.dslEligible,
    `${path}.dslEligible`,
    ctx,
  );
  let exampleOps: string[] | undefined;
  if (aiSpec.exampleOps !== undefined) {
    const rawExamples = expectArray(
      aiSpec.exampleOps,
      `${path}.exampleOps`,
      ctx,
    );
    if (rawExamples !== undefined) {
      exampleOps = [];
      rawExamples.forEach((raw, index) => {
        const op = expectNonEmptyString(
          raw,
          `${path}.exampleOps[${index}]`,
          ctx,
        );
        if (op !== undefined) exampleOps?.push(op);
      });
    }
  }
  if (ctx.diagnostics.length > start) return undefined;
  return omitUndefined({
    toolName,
    descriptionKey,
    dslEligible,
    exampleOps,
  });
}

function parseCapability(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  commandId: string | undefined,
): FeatureManifestCapabilityV1 | undefined {
  const start = ctx.diagnostics.length;
  const capability = expectPlainObject(value, path, ctx);
  if (capability === undefined) return undefined;
  rejectUnknownFields(capability, CAPABILITY_KEYS, path, ctx);
  const key = expectNonEmptyString(capability.key, `${path}.key`, ctx);
  if (
    key !== undefined &&
    commandId !== undefined &&
    key !== commandId
  ) {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.key`,
      'capability.key must equal toolSpec.commandId',
    );
  }
  const featureFlag =
    capability.featureFlag === undefined
      ? undefined
      : expectNonEmptyString(
          capability.featureFlag,
          `${path}.featureFlag`,
          ctx,
        );
  if (ctx.diagnostics.length > start) return undefined;
  return omitUndefined({ key, featureFlag });
}

function parseI18nKey(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): FeatureManifestI18nKeyV1 | undefined {
  const start = ctx.diagnostics.length;
  const i18nKey = expectPlainObject(value, path, ctx);
  if (i18nKey === undefined) return undefined;
  rejectUnknownFields(i18nKey, I18N_KEY_KEYS, path, ctx);
  const label = expectNonEmptyString(i18nKey.label, `${path}.label`, ctx);
  if (label !== undefined && !I18N_KEY_RE.test(label)) {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.label`,
      'label is not an i18n key',
    );
  }
  const description =
    i18nKey.description === undefined
      ? undefined
      : expectNonEmptyString(i18nKey.description, `${path}.description`, ctx);
  if (description !== undefined && !I18N_KEY_RE.test(description)) {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.description`,
      'description is not an i18n key',
    );
  }
  if (ctx.diagnostics.length > start) return undefined;
  return omitUndefined({ label, description });
}

function parseTests(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): FeatureManifestTestV1[] | undefined {
  const start = ctx.diagnostics.length;
  const rawTests = expectArray(value, path, ctx);
  if (rawTests === undefined) return undefined;
  if (rawTests.length === 0) {
    ctx.add(
      'manifest-runtime/missing-field',
      path,
      'tests must be non-empty',
    );
    return undefined;
  }
  const tests: FeatureManifestTestV1[] = [];
  rawTests.forEach((raw, index) => {
    const testPath = `${path}[${index}]`;
    const test = expectPlainObject(raw, testPath, ctx);
    if (test === undefined) return;
    rejectUnknownFields(test, TEST_KEYS, testPath, ctx);
    const id = expectNonEmptyString(test.id, `${testPath}.id`, ctx);
    const level = expectEnum(test.level, FEATURE_TEST_LEVELS, `${testPath}.level`, ctx);
    const kind = expectEnum(test.kind, FEATURE_TEST_KINDS, `${testPath}.kind`, ctx);
    const required = expectBoolean(test.required, `${testPath}.required`, ctx);
    if (id === undefined || level === undefined || kind === undefined || required === undefined) {
      return;
    }
    tests.push({ id, level, kind, required });
  });
  if (ctx.diagnostics.length > start) return undefined;
  if (!tests.some((test) => test.kind === 'dsl')) {
    ctx.add(
      'manifest-runtime/missing-field',
      path,
      'tests must include a dsl round-trip test',
    );
  }
  if (!tests.some((test) => test.kind === 'negative')) {
    ctx.add(
      'manifest-runtime/missing-field',
      path,
      'tests must include a negative test',
    );
  }
  if (ctx.diagnostics.length > start) return undefined;
  return tests;
}

interface ManifestUniquenessState {
  readonly commandIds: Set<string>;
  readonly toolNames: Set<string>;
  readonly testIds: Set<string>;
}

function parseEntry(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  anchorRegistryVersion: string | undefined,
  uniqueness: ManifestUniquenessState,
): FeatureManifestEntryV1 | undefined {
  const start = ctx.diagnostics.length;
  const entry = expectPlainObject(value, path, ctx);
  if (entry === undefined) return undefined;
  rejectUnknownFields(entry, ENTRY_KEYS, path, ctx);

  const type = expectNonEmptyString(entry.type, `${path}.type`, ctx);
  const paramVersion = expectNonNegativeInteger(
    entry.paramVersion,
    `${path}.paramVersion`,
    ctx,
  );
  const source = parseEntrySource(
    entry.source,
    `${path}.source`,
    ctx,
    anchorRegistryVersion,
  );
  const paramsSchema = parseParamsSchema(
    entry.paramsSchema,
    `${path}.paramsSchema`,
    ctx,
    type,
    paramVersion,
  );
  const formSchema = parseFormSchema(
    entry.formSchema,
    `${path}.formSchema`,
    ctx,
    paramsSchema,
  );
  const inputs = parseInputs(entry.inputs, `${path}.inputs`, ctx, paramsSchema);
  const outputs = parseOutputs(entry.outputs, `${path}.outputs`, ctx);
  const structuralKeys = parseStructuralKeys(
    entry.structuralKeys,
    `${path}.structuralKeys`,
    ctx,
    paramsSchema,
  );
  const evaluatorKey = expectNonEmptyString(
    entry.evaluatorKey,
    `${path}.evaluatorKey`,
    ctx,
  );
  const preview = expectEnum(
    entry.preview,
    FEATURE_PREVIEW_VALUES,
    `${path}.preview`,
    ctx,
  );
  const risk = expectEnum(entry.risk, FEATURE_RISK_VALUES, `${path}.risk`, ctx);
  const hitl = expectEnum(entry.hitl, FEATURE_HITL_VALUES, `${path}.hitl`, ctx);
  if (risk === 'destructive' && hitl !== 'preview+confirm') {
    ctx.add(
      'manifest-runtime/invalid-field',
      `${path}.hitl`,
      'destructive risk requires hitl="preview+confirm"',
    );
  }
  const toolSpec = parseToolSpec(entry.toolSpec, `${path}.toolSpec`, ctx);
  if (toolSpec !== undefined) {
    if (uniqueness.commandIds.has(toolSpec.commandId)) {
      ctx.add(
        'manifest-runtime/duplicate-command-id',
        `${path}.toolSpec.commandId`,
        `duplicate commandId "${toolSpec.commandId}"`,
      );
    }
    uniqueness.commandIds.add(toolSpec.commandId);
  }
  const aiSpec = parseAiSpec(entry.aiSpec, `${path}.aiSpec`, ctx);
  if (aiSpec !== undefined) {
    if (uniqueness.toolNames.has(aiSpec.toolName)) {
      ctx.add(
        'manifest-runtime/duplicate-ai-tool',
        `${path}.aiSpec.toolName`,
        `duplicate aiSpec.toolName "${aiSpec.toolName}"`,
      );
    }
    uniqueness.toolNames.add(aiSpec.toolName);
  }
  const capability = parseCapability(
    entry.capability,
    `${path}.capability`,
    ctx,
    toolSpec?.commandId,
  );
  const i18nKey = parseI18nKey(entry.i18nKey, `${path}.i18nKey`, ctx);
  const tests = parseTests(entry.tests, `${path}.tests`, ctx);
  if (tests !== undefined) {
    for (const [index, test] of tests.entries()) {
      if (uniqueness.testIds.has(test.id)) {
        ctx.add(
          'manifest-runtime/duplicate-test-id',
          `${path}.tests[${index}].id`,
          `duplicate test id "${test.id}"`,
        );
      }
      uniqueness.testIds.add(test.id);
    }
  }

  if (ctx.diagnostics.length > start) return undefined;
  return {
    type,
    source,
    paramVersion,
    paramsSchema,
    formSchema,
    inputs,
    outputs,
    structuralKeys,
    evaluatorKey,
    preview,
    risk,
    hitl,
    toolSpec,
    aiSpec,
    capability,
    i18nKey,
    tests,
  };
}

function parseMigrations(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  options: ParsedValidationOptions,
): FeatureManifestMigrationV1[] | undefined {
  const start = ctx.diagnostics.length;
  const rawMigrations = expectArray(value, path, ctx);
  if (rawMigrations === undefined) return undefined;
  const migrations: FeatureManifestMigrationV1[] = [];
  const seen = new Set<string>();
  rawMigrations.forEach((raw, index) => {
    const migrationPath = `${path}[${index}]`;
    const migration = expectPlainObject(raw, migrationPath, ctx);
    if (migration === undefined) return;
    rejectUnknownFields(migration, MIGRATION_KEYS, migrationPath, ctx);
    const type = expectNonEmptyString(
      migration.type,
      `${migrationPath}.type`,
      ctx,
    );
    if (type !== undefined && !options.expectedTypeLookup.has(type)) {
      ctx.add(
        'manifest-runtime/unknown-type',
        `${migrationPath}.type`,
        `migration type "${type}" is not in the expected FeatureType set`,
      );
    }
    const from = expectNonNegativeInteger(
      migration.from,
      `${migrationPath}.from`,
      ctx,
    );
    if (from !== undefined && from < 1) {
      ctx.add(
        'manifest-runtime/invalid-field',
        `${migrationPath}.from`,
        'migration.from must be >= 1',
      );
    }
    const to = expectNonNegativeInteger(
      migration.to,
      `${migrationPath}.to`,
      ctx,
    );
    if (
      from !== undefined &&
      to !== undefined &&
      to !== from + 1
    ) {
      ctx.add(
        'manifest-runtime/invalid-field',
        `${migrationPath}.to`,
        'migration.to must equal migration.from + 1',
      );
    }
    const key = expectNonEmptyString(migration.key, `${migrationPath}.key`, ctx);
    const reversible = expectBoolean(
      migration.reversible,
      `${migrationPath}.reversible`,
      ctx,
    );
    const fixtureId = expectNonEmptyString(
      migration.fixtureId,
      `${migrationPath}.fixtureId`,
      ctx,
    );
    if (
      type === undefined ||
      from === undefined ||
      to === undefined ||
      key === undefined ||
      reversible === undefined ||
      fixtureId === undefined
    ) {
      return;
    }
    const id = `${type}:${from}->${to}`;
    if (seen.has(id)) {
      ctx.add(
        'manifest-runtime/duplicate-migration',
        migrationPath,
        `duplicate migration "${id}"`,
      );
      return;
    }
    seen.add(id);
    migrations.push({ type, from, to, key, reversible, fixtureId });
  });
  if (ctx.diagnostics.length > start) return undefined;
  return migrations;
}

function parseSketchManifest(
  value: unknown,
  path: string,
  ctx: ValidationContext,
): FeatureManifestSketchSectionV1 | undefined {
  const start = ctx.diagnostics.length;
  const sketch = expectPlainObject(value, path, ctx);
  if (sketch === undefined) return undefined;
  rejectUnknownFields(sketch, SKETCH_KEYS, path, ctx);
  const status = expectEnum(
    sketch.status,
    ['not-frozen', 'frozen'] as const,
    `${path}.status`,
    ctx,
  );
  const registryVersion = expectSemver(
    sketch.registryVersion,
    `${path}.registryVersion`,
    ctx,
  );
  const rawIds = expectArray(sketch.interfaceIds, `${path}.interfaceIds`, ctx);
  const interfaceIds: string[] = [];
  if (rawIds !== undefined) {
    if (rawIds.length === 0) {
      ctx.add(
        'manifest-runtime/missing-field',
        `${path}.interfaceIds`,
        'sketchManifest.interfaceIds must be non-empty',
      );
    }
    const seen = new Set<string>();
    rawIds.forEach((raw, index) => {
      const interfaceId = expectNonEmptyString(
        raw,
        `${path}.interfaceIds[${index}]`,
        ctx,
      );
      if (interfaceId === undefined) return;
      if (seen.has(interfaceId)) {
        ctx.add(
          'manifest-runtime/duplicate-interface-id',
          `${path}.interfaceIds[${index}]`,
          `duplicate interfaceId "${interfaceId}"`,
        );
        return;
      }
      seen.add(interfaceId);
      interfaceIds.push(interfaceId);
    });
  }
  const rawContractHash = expectPlainObject(
    sketch.contractHash,
    `${path}.contractHash`,
    ctx,
  );
  const contractHash: Record<string, string> = {};
  if (rawContractHash !== undefined && rawIds !== undefined) {
    const idLookup = new Set(interfaceIds);
    for (const interfaceId of interfaceIds) {
      if (!Object.prototype.hasOwnProperty.call(rawContractHash, interfaceId)) {
        ctx.add(
          'manifest-runtime/contract-hash-coverage',
          `${path}.contractHash.${interfaceId}`,
          `missing sketch contractHash for interfaceId "${interfaceId}"`,
        );
      }
    }
    for (const key of Object.keys(rawContractHash)) {
      if (!idLookup.has(key)) {
        ctx.add(
          'manifest-runtime/contract-hash-coverage',
          `${path}.contractHash.${key}`,
          `sketch contractHash for unknown interfaceId "${key}"`,
        );
      }
      const hash = expectHash(
        rawContractHash[key],
        `${path}.contractHash.${key}`,
        ctx,
      );
      if (hash !== undefined) defineDataProperty(contractHash, key, hash);
    }
  }
  if (ctx.diagnostics.length > start) return undefined;
  return {
    status,
    registryVersion,
    interfaceIds,
    contractHash,
  };
}

function parseSetFields(
  artifact: Record<string, unknown>,
  path: string,
  ctx: ValidationContext,
  options: ParsedValidationOptions,
): FeatureManifestSetV1 | undefined {
  const start = ctx.diagnostics.length;

  let manifestSchemaVersion: string | undefined;
  if (artifact.manifestSchemaVersion !== FEATURE_MANIFEST_SET_SCHEMA_VERSION) {
    ctx.add(
      'manifest-runtime/unsupported-schema-version',
      `${path}.manifestSchemaVersion`,
      `expected manifestSchemaVersion "${FEATURE_MANIFEST_SET_SCHEMA_VERSION}"`,
    );
  } else {
    manifestSchemaVersion = FEATURE_MANIFEST_SET_SCHEMA_VERSION;
  }
  const manifestVersion = expectSemver(
    artifact.manifestVersion,
    `${path}.manifestVersion`,
    ctx,
  );
  const contractAnchor = parseContractAnchor(
    artifact.contractAnchor,
    `${path}.contractAnchor`,
    ctx,
    options,
  );
  const anchorRegistryVersion = contractAnchor?.registryVersion;

  const rawEntries = expectArray(artifact.entries, `${path}.entries`, ctx);
  const entries: FeatureManifestEntryV1[] = [];
  const seenTypes = new Set<string>();
  const uniqueness: ManifestUniquenessState = {
    commandIds: new Set<string>(),
    toolNames: new Set<string>(),
    testIds: new Set<string>(),
  };
  if (rawEntries !== undefined) {
    if (rawEntries.length !== options.expectedTypes.length) {
      ctx.add(
        'manifest-runtime/entry-count',
        `${path}.entries`,
        `expected ${options.expectedTypes.length} entries (got ${rawEntries.length})`,
      );
    }
    rawEntries.forEach((raw, index) => {
      const entryPath = `${path}.entries[${index}]`;
      if (
        isPlainObject(raw) &&
        typeof raw.type === 'string' &&
        raw.type.length > 0
      ) {
        if (seenTypes.has(raw.type)) {
          ctx.add(
            'manifest-runtime/duplicate-type',
            `${entryPath}.type`,
            `duplicate FeatureType "${raw.type}"`,
          );
        }
        seenTypes.add(raw.type);
        if (!options.expectedTypeLookup.has(raw.type)) {
          ctx.add(
            'manifest-runtime/unknown-type',
            `${entryPath}.type`,
            `unexpected FeatureType "${raw.type}"`,
          );
        }
      }
      const entry = parseEntry(
        raw,
        entryPath,
        ctx,
        anchorRegistryVersion,
        uniqueness,
      );
      if (entry !== undefined) entries.push(entry);
    });
    for (const type of options.expectedTypes) {
      if (!seenTypes.has(type)) {
        ctx.add(
          'manifest-runtime/missing-type',
          `${path}.entries`,
          `missing FeatureType "${type}"`,
        );
      }
    }
  }

  const migrations = parseMigrations(
    artifact.migrations,
    `${path}.migrations`,
    ctx,
    options,
  );
  const sketchManifest =
    artifact.sketchManifest === undefined
      ? undefined
      : parseSketchManifest(
          artifact.sketchManifest,
          `${path}.sketchManifest`,
          ctx,
        );

  if (ctx.diagnostics.length > start) return undefined;
  return {
    manifestSchemaVersion,
    manifestVersion,
    contractAnchor,
    entries,
    migrations,
    ...(sketchManifest === undefined ? {} : { sketchManifest }),
  };
}

function parseArtifact(
  value: unknown,
  options: ParsedValidationOptions,
  ctx: ValidationContext,
): FeatureManifestArtifactV1 | undefined {
  const start = ctx.diagnostics.length;
  const artifact = expectPlainObject(value, 'artifact', ctx);
  if (artifact === undefined) return undefined;
  rejectUnknownFields(artifact, ARTIFACT_KEYS, 'artifact', ctx);

  let generated: FeatureManifestGeneratedHeaderV1 | undefined;
  if (artifact._generated !== undefined) {
    const header = expectPlainObject(
      artifact._generated,
      'artifact._generated',
      ctx,
    );
    if (header !== undefined) {
      const cloned = cloneJsonValue(
        header,
        'artifact._generated',
        ctx,
      );
      if (cloned !== undefined && isPlainObject(cloned)) {
        generated = cloned;
      }
      if (
        header.hashNormalization !== undefined &&
        header.hashNormalization !==
          FEATURE_MANIFEST_RUNTIME_HASH_NORMALIZATION
      ) {
        ctx.add(
          'manifest-runtime/hash-normalization-mismatch',
          'artifact._generated.hashNormalization',
          `expected "${FEATURE_MANIFEST_RUNTIME_HASH_NORMALIZATION}"`,
        );
      }
      if (header.manifestHash !== undefined) {
        expectHash(
          header.manifestHash,
          'artifact._generated.manifestHash',
          ctx,
        );
      }
    }
  }

  const set = parseSetFields(artifact, 'artifact', ctx, options);
  if (set === undefined) return undefined;
  if (ctx.diagnostics.length > start) return undefined;
  return { ...(generated === undefined ? {} : { generated }), set };
}

// =============================================================================
// Public validation / verification
// =============================================================================

/**
 * Validate a `FeatureManifestSet` artifact (with or without its non-semantic
 * `_generated` header). Returns structured diagnostics; never throws for
 * malformed input. `manifestHash` is recomputed only when the artifact is
 * structurally valid.
 */
export function validateFeatureManifestArtifact(
  value: unknown,
  options: FeatureManifestValidationOptionsV1,
): FeatureManifestArtifactValidationResultV1 {
  const ctx = new ValidationContext();
  const parsedOptions = parseValidationOptions(options, ctx);
  const artifact =
    parsedOptions === undefined
      ? undefined
      : parseArtifact(value, parsedOptions, ctx);
  let manifestHash: string | undefined;
  if (artifact !== undefined && ctx.diagnostics.length === 0) {
    try {
      manifestHash = computeFeatureManifestHash(artifact.set);
    } catch (error) {
      if (error instanceof FeatureManifestRuntimeError) {
        ctx.diagnostics.push({
          code: error.code,
          path: error.path,
          message: error.message,
        });
      } else {
        throw error;
      }
    }
  }
  return {
    ok: ctx.diagnostics.length === 0,
    diagnostics: ctx.diagnostics,
    ...(artifact === undefined ? {} : { artifact }),
    ...(manifestHash === undefined ? {} : { manifestHash }),
  };
}

/**
 * Validate an artifact and verify its hash:
 * - `_generated.manifestHash` (when present) must equal the recomputed hash;
 * - `options.expectedManifestHash` (when present) must equal it.
 * A tampered entry `contractHash`/`registryRootHash`/`sketchManifest` that
 * still satisfies the structural shape is reported as `hash-mismatch`.
 */
export function verifyFeatureManifestArtifact(
  value: unknown,
  options: FeatureManifestValidationOptionsV1,
): FeatureManifestVerificationResultV1 {
  const result = validateFeatureManifestArtifact(value, options);
  const diagnostics: FeatureManifestDiagnosticV1[] = [
    ...result.diagnostics,
  ];
  const generated = result.artifact?.generated;
  const recordedManifestHash =
    generated !== undefined && typeof generated.manifestHash === 'string'
      ? generated.manifestHash
      : undefined;
  if (result.artifact !== undefined && result.manifestHash !== undefined) {
    if (
      recordedManifestHash !== undefined &&
      recordedManifestHash !== result.manifestHash
    ) {
      diagnostics.push({
        code: 'manifest-runtime/hash-mismatch',
        path: 'artifact._generated.manifestHash',
        message: `recorded ${recordedManifestHash} != recomputed ${result.manifestHash}`,
      });
    }
    const expectedManifestHash = isPlainObject(options)
      ? options.expectedManifestHash
      : undefined;
    if (
      typeof expectedManifestHash === 'string' &&
      expectedManifestHash !== result.manifestHash
    ) {
      diagnostics.push({
        code: 'manifest-runtime/hash-mismatch',
        path: 'options.expectedManifestHash',
        message: `expected ${expectedManifestHash} != recomputed ${result.manifestHash}`,
      });
    }
  }
  return {
    ...result,
    ok: diagnostics.length === 0,
    diagnostics,
    ...(recordedManifestHash === undefined ? {} : { recordedManifestHash }),
  };
}

/** Parse and validate an artifact; throws the first structured diagnostic. */
export function parseFeatureManifestArtifact(
  value: unknown,
  options: FeatureManifestValidationOptionsV1,
): FeatureManifestArtifactV1 {
  const result = validateFeatureManifestArtifact(value, options);
  const first = result.diagnostics[0];
  if (!result.ok || result.artifact === undefined) {
    throw new FeatureManifestRuntimeError(
      first?.code ?? 'manifest-runtime/invalid-input',
      first?.path ?? 'artifact',
      first?.message ?? 'invalid FeatureManifest artifact',
    );
  }
  return result.artifact;
}

// =============================================================================
// Runtime contract handshake (pure; off by default)
// =============================================================================

export type FeatureContractHandshakeDiagnosticCode =
  | 'endpoint-invalid'
  | 'manifest-hash-missing'
  | 'manifest-hash-invalid'
  | 'manifest-hash-mismatch'
  | 'interface-version-missing'
  | 'interface-version-mismatch'
  | 'package-version-missing'
  | 'package-version-mismatch';

export interface FeatureContractHandshakeEndpointV1 {
  readonly interfaceVersion?: unknown;
  readonly manifestHash?: unknown;
  readonly sharedPackageVersion?: unknown;
}

export interface FeatureContractHandshakeInputV1 {
  readonly local: unknown;
  readonly remote: unknown;
  readonly mode?: unknown;
}

export interface FeatureContractHandshakeDiagnosticV1 {
  readonly code: FeatureContractHandshakeDiagnosticCode;
  /**
   * `error` = enforce key mismatch; `warning` = diagnostic only (shadow or
   * `sharedPackageVersion`, which ADR-MAP-20 §6.1(5) keeps non-fatal).
   */
  readonly severity: 'error' | 'warning';
  readonly path: string;
  readonly message: string;
}

export interface FeatureContractHandshakeResultV1 {
  readonly mode: FeatureContractHandshakeMode;
  readonly status: 'skipped' | 'match' | 'mismatch';
  readonly action: 'none' | 'warn' | 'reject';
  readonly hardMismatch: boolean;
  readonly diagnostics: readonly FeatureContractHandshakeDiagnosticV1[];
}

interface HandshakeEndpointFacts {
  readonly manifestHash?: string;
  readonly interfaceVersion?: string;
  readonly sharedPackageVersion?: string;
  readonly diagnostics: FeatureContractHandshakeDiagnosticV1[];
}

function describeHandshakeValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  return `<${typeof value}>`;
}

function parseHandshakeMode(value: unknown): FeatureContractHandshakeMode {
  if (value === undefined) return DEFAULT_FEATURE_CONTRACT_HANDSHAKE_MODE;
  if (
    typeof value !== 'string' ||
    !(FEATURE_CONTRACT_HANDSHAKE_MODES as readonly string[]).includes(value)
  ) {
    throw new FeatureManifestRuntimeError(
      'manifest-runtime/invalid-handshake-mode',
      'mode',
      `unsupported handshake mode ${describeHandshakeValue(value)}; expected off/shadow/enforce`,
    );
  }
  return value as FeatureContractHandshakeMode;
}

function readHandshakeEndpoint(
  value: unknown,
  label: string,
): HandshakeEndpointFacts {
  const diagnostics: FeatureContractHandshakeDiagnosticV1[] = [];
  if (!isPlainObject(value)) {
    diagnostics.push({
      code: 'endpoint-invalid',
      severity: 'error',
      path: label,
      message: 'handshake endpoint must be a plain object',
    });
    return { diagnostics };
  }
  let manifestHash: string | undefined;
  if (value.manifestHash === undefined || value.manifestHash === '') {
    diagnostics.push({
      code: 'manifest-hash-missing',
      severity: 'error',
      path: `${label}.manifestHash`,
      message: 'manifestHash is required; a missing hash is a mismatch',
    });
  } else if (
    typeof value.manifestHash !== 'string' ||
    !HASH_RE.test(value.manifestHash)
  ) {
    diagnostics.push({
      code: 'manifest-hash-invalid',
      severity: 'error',
      path: `${label}.manifestHash`,
      message: 'manifestHash must be "sha256:<64 lowercase hex>"',
    });
  } else {
    manifestHash = value.manifestHash;
  }

  let interfaceVersion: string | undefined;
  if (
    typeof value.interfaceVersion !== 'string' ||
    value.interfaceVersion.length === 0
  ) {
    diagnostics.push({
      code: 'interface-version-missing',
      severity: 'error',
      path: `${label}.interfaceVersion`,
      message: 'interfaceVersion is required for the contract handshake',
    });
  } else {
    interfaceVersion = value.interfaceVersion;
  }

  let sharedPackageVersion: string | undefined;
  if (
    typeof value.sharedPackageVersion !== 'string' ||
    value.sharedPackageVersion.length === 0
  ) {
    diagnostics.push({
      code: 'package-version-missing',
      severity: 'warning',
      path: `${label}.sharedPackageVersion`,
      message:
        'sharedPackageVersion is missing; package version is a diagnostic, not an enforce key',
    });
  } else {
    sharedPackageVersion = value.sharedPackageVersion;
  }

  return {
    ...(manifestHash === undefined ? {} : { manifestHash }),
    ...(interfaceVersion === undefined ? {} : { interfaceVersion }),
    ...(sharedPackageVersion === undefined
      ? {}
      : { sharedPackageVersion }),
    diagnostics,
  };
}

/**
 * Pure contract handshake evaluator (ADR-MAP-20 §6.1).
 *
 * - `off` (default): no checks; `status: "skipped"`, `action: "none"`.
 * - `shadow`: any mismatch is reported; `action: "warn"` only.
 * - `enforce`: `interfaceVersion`/`manifestHash` mismatch or a missing hash on
 *   either endpoint is `action: "reject"`. `sharedPackageVersion` mismatch is
 *   a warning diagnostic only and does not reject (ADR-MAP-20 §6.1(5)).
 *
 * The evaluator never migrates, rewrites params, writes data or sends RPC.
 */
export function evaluateFeatureContractHandshake(
  input: FeatureContractHandshakeInputV1,
): FeatureContractHandshakeResultV1 {
  if (!isPlainObject(input)) {
    throw new FeatureManifestRuntimeError(
      'manifest-runtime/invalid-input',
      'handshake',
      'handshake input must be a plain object',
    );
  }
  const mode = parseHandshakeMode(input.mode);
  if (mode === 'off') {
    return {
      mode,
      status: 'skipped',
      action: 'none',
      hardMismatch: false,
      diagnostics: [],
    };
  }

  const local = readHandshakeEndpoint(input.local, 'local');
  const remote = readHandshakeEndpoint(input.remote, 'remote');
  const diagnostics: FeatureContractHandshakeDiagnosticV1[] = [
    ...local.diagnostics,
    ...remote.diagnostics,
  ];
  if (
    local.manifestHash !== undefined &&
    remote.manifestHash !== undefined &&
    local.manifestHash !== remote.manifestHash
  ) {
    diagnostics.push({
      code: 'manifest-hash-mismatch',
      severity: 'error',
      path: 'remote.manifestHash',
      message: `local ${local.manifestHash} != remote ${remote.manifestHash}`,
    });
  }
  if (
    local.interfaceVersion !== undefined &&
    remote.interfaceVersion !== undefined &&
    local.interfaceVersion !== remote.interfaceVersion
  ) {
    diagnostics.push({
      code: 'interface-version-mismatch',
      severity: 'error',
      path: 'remote.interfaceVersion',
      message: `local "${local.interfaceVersion}" != remote "${remote.interfaceVersion}"`,
    });
  }
  if (
    local.sharedPackageVersion !== undefined &&
    remote.sharedPackageVersion !== undefined &&
    local.sharedPackageVersion !== remote.sharedPackageVersion
  ) {
    diagnostics.push({
      code: 'package-version-mismatch',
      severity: 'warning',
      path: 'remote.sharedPackageVersion',
      message: `local "${local.sharedPackageVersion}" != remote "${remote.sharedPackageVersion}" (diagnostic only)`,
    });
  }

  const hardMismatch = diagnostics.some(
    (diagnostic) => diagnostic.severity === 'error',
  );
  const status: FeatureContractHandshakeResultV1['status'] = hardMismatch
    ? 'mismatch'
    : 'match';
  const action: FeatureContractHandshakeResultV1['action'] =
    mode === 'shadow'
      ? diagnostics.length > 0
        ? 'warn'
        : 'none'
      : hardMismatch
        ? 'reject'
        : 'none';
  return { mode, status, action, hardMismatch, diagnostics };
}

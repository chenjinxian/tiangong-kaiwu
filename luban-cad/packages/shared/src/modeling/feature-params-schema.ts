/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S5-02 per-feature params strict schema validation (internal, not wired).
 *
 * # Scope
 *
 * A pure, read-only JSON-Schema-subset validator for the `params` of one
 * FeatureManifest entry. The schema authority is the checked-in generated
 * artifact `src/generated/feature-manifest.json` (`entry.paramsSchema`); this
 * module consumes it and never generates, rewrites or registers a schema.
 *
 * The supported keyword subset is exactly the set the generator can emit
 * today, plus `maximum` (the generator already maps `field.max` to `maximum`
 * for number properties even though the current registry has no such field):
 *
 *   $id, additionalProperties, const, default, items, maxItems, maximum,
 *   minItems, minimum, properties, required, type
 *
 * `additionalProperties` is supported only as literal `false`; the generated
 * root schema is strict and unknown top-level params keys are rejected.
 * `enum`, `oneOf`, `anyOf`, `pattern`, `$ref`, `format`, `allOf`, `$defs`,
 * etc. are **not** in the supported subset. A schema containing any
 * unsupported keyword fails closed with a structured diagnostic; it is never
 * silently ignored. Adding such a keyword to the generator output therefore
 * requires a reviewed change to this whitelist and its tests.
 *
 * # Validation semantics
 *
 * - `paramsVersion` must be present and equal the integer `const` pinned by
 *   `properties.paramsVersion`; an entry wrapper also checks that the const
 *   equals `entry.paramVersion`.
 * - `required` names must be present as own data keys.
 * - `additionalProperties: false` rejects every undeclared key.
 * - `type` (`object`/`string`/`number`/`integer`/`boolean`/`array`/`null`) is
 *   strict; `integer` requires `Number.isInteger`.
 * - `const` uses deep JSON equality; `minimum`/`maximum` apply to numbers;
 *   `minItems`/`maxItems`/`items` apply to arrays.
 * - A schema with `"type": "null"` accepts only `null`; a `null` value for a
 *   non-null schema fails with a type mismatch.
 *
 * # Canonical params input
 *
 * Params are normalized without mutating the input: `undefined`, sparse array
 * holes, non-finite numbers, functions, symbols, bigints, symbol-keyed or
 * non-enumerable/accessor properties and class instances are rejected.
 * Objects are cloned onto null prototypes so keys named `__proto__` are
 * preserved as ordinary data. Nesting is depth-limited. This module computes
 * no digest and defines no envelope semantics; `params-envelope.ts` remains
 * the only ParamsEnvelope digest contract.
 *
 * # Boundary
 *
 * Internal only: not re-exported from `src/modeling/index.ts` or the package
 * root, no RPC method, no BIS/params write, no migration, no `paramsVersion`
 * bump, no manifest freeze/enforce, no generator change. Legacy v1 inline
 * params are rejected, never silently upgraded. Default off: there is no
 * caller in this slice.
 *
 * ADR: docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md
 * AIRR: docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md (S5-02)
 * Evidence: docs/architecture/S5-02-FEATURE-PARAMS-SCHEMA-EVIDENCE-2026-12-09.md
 */

// =============================================================================
// Supported JSON Schema subset
// =============================================================================

/**
 * JSON Schema keywords accepted by this validator. Anything outside this set
 * is a fail-closed `unsupported-keyword`, never an ignored annotation.
 */
export const FEATURE_PARAMS_SCHEMA_SUPPORTED_KEYWORDS = Object.freeze([
  '$id',
  'additionalProperties',
  'const',
  'default',
  'items',
  'maxItems',
  'maximum',
  'minItems',
  'minimum',
  'properties',
  'required',
  'type',
] as const);

export type FeatureParamsSchemaKeyword =
  (typeof FEATURE_PARAMS_SCHEMA_SUPPORTED_KEYWORDS)[number];

/** JSON Schema primitive/compound types accepted in `type`. */
export const FEATURE_PARAMS_SCHEMA_TYPES = Object.freeze([
  'array',
  'boolean',
  'integer',
  'null',
  'number',
  'object',
  'string',
] as const);

export type FeatureParamsSchemaType =
  (typeof FEATURE_PARAMS_SCHEMA_TYPES)[number];

/** True only for a keyword in the supported subset. */
export function isSupportedFeatureParamsSchemaKeyword(
  keyword: unknown,
): keyword is FeatureParamsSchemaKeyword {
  return (
    typeof keyword === 'string' &&
    (FEATURE_PARAMS_SCHEMA_SUPPORTED_KEYWORDS as readonly string[]).includes(
      keyword,
    )
  );
}

// =============================================================================
// Errors / diagnostics
// =============================================================================

export type FeatureParamsSchemaErrorCode =
  | 'feature-params-schema/invalid-input'
  | 'feature-params-schema/invalid-schema'
  | 'feature-params-schema/unsupported-keyword'
  | 'feature-params-schema/non-finite-number'
  | 'feature-params-schema/unsupported-value'
  | 'feature-params-schema/missing-required'
  | 'feature-params-schema/unknown-key'
  | 'feature-params-schema/type-mismatch'
  | 'feature-params-schema/const-mismatch'
  | 'feature-params-schema/minimum'
  | 'feature-params-schema/maximum'
  | 'feature-params-schema/min-items'
  | 'feature-params-schema/max-items'
  | 'feature-params-schema/params-version-mismatch'
  | 'feature-params-schema/entry-not-found'
  | 'feature-params-schema/duplicate-entry';

/**
 * Structured, locale-neutral failure. `path` points at the offending schema or
 * params node, `keyword` names the JSON Schema keyword (or a `<...>` marker for
 * non-keyword shape failures), and `code` is the stable internal code.
 */
export interface FeatureParamsSchemaDiagnosticV1 {
  readonly code: FeatureParamsSchemaErrorCode;
  readonly path: string;
  readonly keyword: string;
  readonly message: string;
}

export class FeatureParamsSchemaError extends Error {
  public constructor(
    public readonly code: FeatureParamsSchemaErrorCode,
    public readonly path: string,
    public readonly keyword: string,
    message: string,
  ) {
    super(message);
    this.name = 'FeatureParamsSchemaError';
  }
}

export interface FeatureParamsSchemaValidationResultV1 {
  readonly ok: boolean;
  readonly code: FeatureParamsSchemaErrorCode | null;
  readonly diagnostics: readonly FeatureParamsSchemaDiagnosticV1[];
}

export interface FeatureParamsSchemaKeywordScanV1 {
  /** Sorted unique keywords found in the schema (including unsupported ones). */
  readonly keywords: readonly string[];
  readonly unsupported: readonly FeatureParamsSchemaDiagnosticV1[];
}

class ValidationContext {
  public readonly diagnostics: FeatureParamsSchemaDiagnosticV1[] = [];

  public add(
    code: FeatureParamsSchemaErrorCode,
    path: string,
    keyword: string,
    message: string,
  ): undefined {
    this.diagnostics.push({ code, path, keyword, message });
    return undefined;
  }
}

// =============================================================================
// JSON helpers
// =============================================================================

export type FeatureParamsJsonValue =
  | null
  | boolean
  | number
  | string
  | FeatureParamsJsonValue[]
  | { [key: string]: FeatureParamsJsonValue };

const MAX_JSON_DEPTH = 64;
const IDENTIFIER_PATH_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function joinPath(base: string, segment: string | number): string {
  if (typeof segment === 'number') return `${base}[${segment}]`;
  if (IDENTIFIER_PATH_RE.test(segment)) return `${base}.${segment}`;
  return `${base}[${JSON.stringify(segment)}]`;
}

function compareUtf16CodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function describeJsonType(value: FeatureParamsJsonValue): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function jsonEqual(
  left: FeatureParamsJsonValue,
  right: FeatureParamsJsonValue,
): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return false;
    for (let index = 0; index < left.length; index += 1) {
      if (!jsonEqual(left[index], right[index])) return false;
    }
    return true;
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    for (const key of leftKeys) {
      if (!hasOwn(right, key)) return false;
      if (!jsonEqual(left[key], right[key])) return false;
    }
    return true;
  }
  return false;
}

// =============================================================================
// Canonical params normalization (no mutation)
// =============================================================================

interface NormalizedJsonSuccess {
  readonly ok: true;
  readonly value: FeatureParamsJsonValue;
}

interface NormalizedJsonFailure {
  readonly ok: false;
}

type NormalizedJsonResult = NormalizedJsonSuccess | NormalizedJsonFailure;

function normalizeJsonValue(
  value: unknown,
  path: string,
  ctx: ValidationContext,
  depth: number,
): NormalizedJsonResult {
  if (depth > MAX_JSON_DEPTH) {
    ctx.add(
      'feature-params-schema/unsupported-value',
      path,
      '<json>',
      `JSON nesting exceeds the ${MAX_JSON_DEPTH}-level limit`,
    );
    return { ok: false };
  }
  if (value === null) return { ok: true, value: null };
  switch (typeof value) {
    case 'boolean':
    case 'string':
      return { ok: true, value };
    case 'number':
      if (!Number.isFinite(value)) {
        ctx.add(
          'feature-params-schema/non-finite-number',
          path,
          '<json>',
          'non-finite numbers are not canonical JSON',
        );
        return { ok: false };
      }
      return { ok: true, value };
    case 'undefined':
      ctx.add(
        'feature-params-schema/unsupported-value',
        path,
        '<json>',
        'undefined is not canonical JSON',
      );
      return { ok: false };
    case 'bigint':
    case 'function':
    case 'symbol':
      ctx.add(
        'feature-params-schema/unsupported-value',
        path,
        '<json>',
        `${typeof value} values are not canonical JSON`,
      );
      return { ok: false };
    case 'object':
      break;
    default:
      ctx.add(
        'feature-params-schema/unsupported-value',
        path,
        '<json>',
        `unsupported ${typeof value} value`,
      );
      return { ok: false };
  }

  if (Array.isArray(value)) {
    const items: FeatureParamsJsonValue[] = [];
    let arrayOk = true;
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) {
        ctx.add(
          'feature-params-schema/unsupported-value',
          joinPath(path, index),
          '<json>',
          'sparse array holes are not canonical JSON',
        );
        arrayOk = false;
        continue;
      }
      const item = normalizeJsonValue(
        value[index],
        joinPath(path, index),
        ctx,
        depth + 1,
      );
      if (!item.ok) {
        arrayOk = false;
        continue;
      }
      items.push(item.value);
    }
    return arrayOk ? { ok: true, value: items } : { ok: false };
  }

  if (!isPlainObject(value)) {
    ctx.add(
      'feature-params-schema/unsupported-value',
      path,
      '<json>',
      'class instances and non-plain objects are not canonical JSON',
    );
    return { ok: false };
  }

  if (Object.getOwnPropertySymbols(value).length > 0) {
    ctx.add(
      'feature-params-schema/unsupported-value',
      path,
      '<json>',
      'symbol-keyed properties are not canonical JSON',
    );
    return { ok: false };
  }

  const ownNames = Object.getOwnPropertyNames(value);
  const enumerableKeys = Object.keys(value);
  if (ownNames.length !== enumerableKeys.length) {
    ctx.add(
      'feature-params-schema/unsupported-value',
      path,
      '<json>',
      'non-enumerable properties are not canonical JSON',
    );
    return { ok: false };
  }

  // Null prototype preserves own keys named `__proto__` as ordinary data.
  const result: Record<string, FeatureParamsJsonValue> = Object.create(null);
  let objectOk = true;
  for (const key of enumerableKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (
      descriptor === undefined ||
      !('value' in descriptor) ||
      descriptor.enumerable !== true
    ) {
      ctx.add(
        'feature-params-schema/unsupported-value',
        joinPath(path, key),
        '<json>',
        'accessor or non-enumerable properties are not canonical JSON',
      );
      objectOk = false;
      continue;
    }
    const child = normalizeJsonValue(
      descriptor.value,
      joinPath(path, key),
      ctx,
      depth + 1,
    );
    if (!child.ok) {
      objectOk = false;
      continue;
    }
    result[key] = child.value;
  }
  return objectOk ? { ok: true, value: result } : { ok: false };
}

// =============================================================================
// Schema keyword scan
// =============================================================================

function scanSchemaKeywords(
  schema: unknown,
  path: string,
  keywords: Set<string>,
  diagnostics: FeatureParamsSchemaDiagnosticV1[],
): void {
  if (!isPlainObject(schema)) return;

  for (const keyword of Object.keys(schema)) {
    keywords.add(keyword);
    if (!isSupportedFeatureParamsSchemaKeyword(keyword)) {
      diagnostics.push({
        code: 'feature-params-schema/unsupported-keyword',
        path: joinPath(path, keyword),
        keyword,
        message: `unsupported JSON Schema keyword "${keyword}" in feature params schema`,
      });
    }
  }

  const properties = schema.properties;
  if (isPlainObject(properties)) {
    for (const name of Object.keys(properties)) {
      scanSchemaKeywords(
        properties[name],
        joinPath(joinPath(path, 'properties'), name),
        keywords,
        diagnostics,
      );
    }
  }

  const items = schema.items;
  if (isPlainObject(items)) {
    scanSchemaKeywords(items, joinPath(path, 'items'), keywords, diagnostics);
  }

  for (const keyword of ['oneOf', 'anyOf', 'allOf'] as const) {
    const subschemas = schema[keyword];
    if (!Array.isArray(subschemas)) continue;
    for (let index = 0; index < subschemas.length; index += 1) {
      scanSchemaKeywords(
        subschemas[index],
        joinPath(joinPath(path, keyword), index),
        keywords,
        diagnostics,
      );
    }
  }

  for (const keyword of ['$defs', 'definitions'] as const) {
    const definitions = schema[keyword];
    if (!isPlainObject(definitions)) continue;
    for (const name of Object.keys(definitions)) {
      scanSchemaKeywords(
        definitions[name],
        joinPath(joinPath(path, keyword), name),
        keywords,
        diagnostics,
      );
    }
  }
}

/**
 * Enumerate every JSON Schema keyword used by `schema`, including unsupported
 * ones. This is a test/audit helper: the 21/21 coverage test asserts that the
 * generated artifact never uses a keyword outside the supported subset.
 */
export function collectFeatureParamsSchemaKeywords(
  schema: unknown,
): FeatureParamsSchemaKeywordScanV1 {
  const keywords = new Set<string>();
  const unsupported: FeatureParamsSchemaDiagnosticV1[] = [];
  scanSchemaKeywords(schema, 'schema', keywords, unsupported);
  return {
    keywords: [...keywords].sort(compareUtf16CodeUnits),
    unsupported,
  };
}

// =============================================================================
// Schema shape validation
// =============================================================================

function isSupportedSchemaType(value: unknown): value is FeatureParamsSchemaType {
  return (
    typeof value === 'string' &&
    (FEATURE_PARAMS_SCHEMA_TYPES as readonly string[]).includes(value)
  );
}

function validateSchemaShape(
  schema: Record<string, unknown>,
  path: string,
  ctx: ValidationContext,
  isRoot: boolean,
  entryParamVersion: number | undefined,
): void {
  if (hasOwn(schema, '$id')) {
    const id = schema.$id;
    if (typeof id !== 'string' || id.length === 0) {
      ctx.add(
        'feature-params-schema/invalid-schema',
        joinPath(path, '$id'),
        '$id',
        'schema $id must be a non-empty string',
      );
    }
  }

  const rawType = schema.type;
  if (hasOwn(schema, 'type') && !isSupportedSchemaType(rawType)) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'type'),
      'type',
      `schema type must be one of: ${FEATURE_PARAMS_SCHEMA_TYPES.join(', ')}`,
    );
  }

  const properties = schema.properties;
  if (hasOwn(schema, 'properties') && !isPlainObject(properties)) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'properties'),
      'properties',
      'schema properties must be an object of property schemas',
    );
  } else if (isPlainObject(properties)) {
    for (const name of Object.keys(properties)) {
      const propertySchema = properties[name];
      if (!isPlainObject(propertySchema)) {
        ctx.add(
          'feature-params-schema/invalid-schema',
          joinPath(joinPath(path, 'properties'), name),
          '<schema>',
          'property schema must be an object',
        );
        continue;
      }
      validateSchemaShape(
        propertySchema,
        joinPath(joinPath(path, 'properties'), name),
        ctx,
        false,
        undefined,
      );
    }
  }

  const required = schema.required;
  if (hasOwn(schema, 'required')) {
    if (!Array.isArray(required)) {
      ctx.add(
        'feature-params-schema/invalid-schema',
        joinPath(path, 'required'),
        'required',
        'schema required must be an array of unique non-empty strings',
      );
    } else {
      const seen = new Set<string>();
      for (let index = 0; index < required.length; index += 1) {
        const name = required[index];
        if (typeof name !== 'string' || name.length === 0) {
          ctx.add(
            'feature-params-schema/invalid-schema',
            joinPath(joinPath(path, 'required'), index),
            'required',
            'required entries must be non-empty strings',
          );
          continue;
        }
        if (seen.has(name)) {
          ctx.add(
            'feature-params-schema/invalid-schema',
            joinPath(joinPath(path, 'required'), index),
            'required',
            `duplicate required key "${name}"`,
          );
          continue;
        }
        seen.add(name);
      }
    }
  }

  if (
    hasOwn(schema, 'additionalProperties') &&
    schema.additionalProperties !== false
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'additionalProperties'),
      'additionalProperties',
      'only additionalProperties:false is supported',
    );
  }

  if (hasOwn(schema, 'const')) {
    normalizeJsonValue(schema.const, joinPath(path, 'const'), ctx, 0);
  }

  if (hasOwn(schema, 'default')) {
    normalizeJsonValue(schema.default, joinPath(path, 'default'), ctx, 0);
  }

  const items = schema.items;
  if (hasOwn(schema, 'items')) {
    if (!isPlainObject(items)) {
      ctx.add(
        'feature-params-schema/invalid-schema',
        joinPath(path, 'items'),
        'items',
        'items must be a single schema object; tuple/boolean forms are unsupported',
      );
    } else {
      validateSchemaShape(items, joinPath(path, 'items'), ctx, false, undefined);
    }
  }

  const minItems = schema.minItems;
  if (
    hasOwn(schema, 'minItems') &&
    (typeof minItems !== 'number' ||
      !Number.isInteger(minItems) ||
      minItems < 0)
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'minItems'),
      'minItems',
      'minItems must be a non-negative integer',
    );
  }

  const maxItems = schema.maxItems;
  if (
    hasOwn(schema, 'maxItems') &&
    (typeof maxItems !== 'number' ||
      !Number.isInteger(maxItems) ||
      maxItems < 0)
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'maxItems'),
      'maxItems',
      'maxItems must be a non-negative integer',
    );
  }

  const minimum = schema.minimum;
  if (
    hasOwn(schema, 'minimum') &&
    (typeof minimum !== 'number' || !Number.isFinite(minimum))
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'minimum'),
      'minimum',
      'minimum must be a finite number',
    );
  }

  const maximum = schema.maximum;
  if (
    hasOwn(schema, 'maximum') &&
    (typeof maximum !== 'number' || !Number.isFinite(maximum))
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'maximum'),
      'maximum',
      'maximum must be a finite number',
    );
  }

  if (
    typeof minItems === 'number' &&
    Number.isInteger(minItems) &&
    typeof maxItems === 'number' &&
    Number.isInteger(maxItems) &&
    minItems > maxItems
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'minItems'),
      'minItems',
      'minItems must be less than or equal to maxItems',
    );
  }

  if (
    typeof minimum === 'number' &&
    Number.isFinite(minimum) &&
    typeof maximum === 'number' &&
    Number.isFinite(maximum) &&
    minimum > maximum
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'minimum'),
      'minimum',
      'minimum must be less than or equal to maximum',
    );
  }

  if (!isRoot) return;

  if (hasOwn(schema, 'type') && isSupportedSchemaType(rawType) && rawType !== 'object') {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'type'),
      'type',
      'feature params schema root type must be "object"',
    );
  }
  if (!hasOwn(schema, 'type')) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'type'),
      'type',
      'feature params schema must declare type "object"',
    );
  }

  if (!hasOwn(schema, 'properties')) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'properties'),
      'properties',
      'feature params schema must declare properties',
    );
  } else if (
    isPlainObject(properties) &&
    Object.keys(properties).length === 0
  ) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'properties'),
      'properties',
      'feature params schema properties must be non-empty',
    );
  }

  const versionProperty = isPlainObject(properties)
    ? properties.paramsVersion
    : undefined;
  if (!isPlainObject(versionProperty)) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(joinPath(path, 'properties'), 'paramsVersion'),
      'properties',
      'feature params schema must declare a paramsVersion property',
    );
  } else {
    if (versionProperty.type !== 'integer') {
      ctx.add(
        'feature-params-schema/invalid-schema',
        joinPath(joinPath(joinPath(path, 'properties'), 'paramsVersion'), 'type'),
        'type',
        'paramsVersion schema type must be "integer"',
      );
    }
    const versionConst = versionProperty.const;
    if (
      typeof versionConst !== 'number' ||
      !Number.isInteger(versionConst) ||
      versionConst < 0
    ) {
      ctx.add(
        'feature-params-schema/invalid-schema',
        joinPath(
          joinPath(joinPath(path, 'properties'), 'paramsVersion'),
          'const',
        ),
        'const',
        'paramsVersion schema must pin a non-negative integer const',
      );
    } else if (
      entryParamVersion !== undefined &&
      versionConst !== entryParamVersion
    ) {
      ctx.add(
        'feature-params-schema/params-version-mismatch',
        joinPath(
          joinPath(joinPath(path, 'properties'), 'paramsVersion'),
          'const',
        ),
        'const',
        `paramsVersion const ${versionConst} does not equal entry paramVersion ${entryParamVersion}`,
      );
    }
  }

  const requiredNames = Array.isArray(required) ? required : [];
  if (!requiredNames.some((name) => name === 'paramsVersion')) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'required'),
      'required',
      'paramsVersion must be listed in required',
    );
  }

  if (!hasOwn(schema, 'additionalProperties')) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      joinPath(path, 'additionalProperties'),
      'additionalProperties',
      'feature params schema root must set additionalProperties:false',
    );
  }
}

/**
 * Normalize `schema` as canonical JSON, then scan/validate it. Returns the
 * normalized schema only when the value is a JSON object; callers must also
 * inspect `ctx.diagnostics` before using it for params validation.
 */
function prepareSchema(
  schema: unknown,
  path: string,
  ctx: ValidationContext,
  entryParamVersion: number | undefined,
): Record<string, unknown> | undefined {
  const normalized = normalizeJsonValue(schema, path, ctx, 0);
  if (!normalized.ok) return undefined;
  if (!isPlainObject(normalized.value)) {
    ctx.add(
      'feature-params-schema/invalid-schema',
      path,
      '<schema>',
      'feature params schema must be a JSON object',
    );
    return undefined;
  }
  const keywords = new Set<string>();
  scanSchemaKeywords(normalized.value, path, keywords, ctx.diagnostics);
  validateSchemaShape(
    normalized.value,
    path,
    ctx,
    true,
    entryParamVersion,
  );
  return normalized.value;
}

// =============================================================================
// Params validation against a supported schema
// =============================================================================

function matchesSchemaType(
  type: FeatureParamsSchemaType,
  value: FeatureParamsJsonValue,
): boolean {
  switch (type) {
    case 'object':
      return isPlainObject(value);
    case 'array':
      return Array.isArray(value);
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number';
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    default:
      return false;
  }
}

function validateParamsNode(
  schema: Record<string, unknown>,
  value: FeatureParamsJsonValue,
  path: string,
  ctx: ValidationContext,
): void {
  const type = schema.type;
  if (
    isSupportedSchemaType(type) &&
    !matchesSchemaType(type, value)
  ) {
    ctx.add(
      'feature-params-schema/type-mismatch',
      path,
      'type',
      `expected JSON type "${type}" but found ${describeJsonType(value)}`,
    );
    return;
  }

  if (hasOwn(schema, 'const')) {
    const constant = schema.const as FeatureParamsJsonValue;
    if (!jsonEqual(constant, value)) {
      ctx.add(
        'feature-params-schema/const-mismatch',
        path,
        'const',
        `value must equal ${JSON.stringify(constant)}`,
      );
    }
  }

  if (typeof value === 'number') {
    const minimum = schema.minimum;
    if (typeof minimum === 'number' && value < minimum) {
      ctx.add(
        'feature-params-schema/minimum',
        path,
        'minimum',
        `value ${value} is less than minimum ${minimum}`,
      );
    }
    const maximum = schema.maximum;
    if (typeof maximum === 'number' && value > maximum) {
      ctx.add(
        'feature-params-schema/maximum',
        path,
        'maximum',
        `value ${value} is greater than maximum ${maximum}`,
      );
    }
    return;
  }

  if (Array.isArray(value)) {
    const minItems = schema.minItems;
    if (typeof minItems === 'number' && value.length < minItems) {
      ctx.add(
        'feature-params-schema/min-items',
        path,
        'minItems',
        `array length ${value.length} is less than minItems ${minItems}`,
      );
    }
    const maxItems = schema.maxItems;
    if (typeof maxItems === 'number' && value.length > maxItems) {
      ctx.add(
        'feature-params-schema/max-items',
        path,
        'maxItems',
        `array length ${value.length} is greater than maxItems ${maxItems}`,
      );
    }
    const items = schema.items;
    if (isPlainObject(items)) {
      for (let index = 0; index < value.length; index += 1) {
        validateParamsNode(
          items,
          value[index],
          joinPath(path, index),
          ctx,
        );
      }
    }
    return;
  }

  if (isPlainObject(value)) {
    const properties = isPlainObject(schema.properties)
      ? schema.properties
      : {};
    const required = Array.isArray(schema.required) ? schema.required : [];
    for (const name of required) {
      if (typeof name !== 'string') continue;
      if (!hasOwn(value, name)) {
        ctx.add(
          'feature-params-schema/missing-required',
          joinPath(path, name),
          'required',
          `required params key "${name}" is missing`,
        );
      }
    }
    for (const key of Object.keys(value)) {
      if (hasOwn(properties, key)) {
        const propertySchema = properties[key];
        if (isPlainObject(propertySchema)) {
          validateParamsNode(
            propertySchema,
            value[key],
            joinPath(path, key),
            ctx,
          );
        }
        continue;
      }
      if (schema.additionalProperties === false) {
        ctx.add(
          'feature-params-schema/unknown-key',
          joinPath(path, key),
          'additionalProperties',
          `unknown params key "${key}" (additionalProperties is false)`,
        );
      }
    }
  }
}

function toResult(
  ctx: ValidationContext,
): FeatureParamsSchemaValidationResultV1 {
  const diagnostics = ctx.diagnostics;
  return {
    ok: diagnostics.length === 0,
    code: diagnostics.length === 0 ? null : diagnostics[0].code,
    diagnostics,
  };
}

// =============================================================================
// Public (internal-only) validation entry points
// =============================================================================

/**
 * Validate only the schema shape/keyword subset. No params are involved.
 * Fails closed on any unsupported keyword or malformed supported keyword.
 */
export function validateFeatureParamsSchema(
  schema: unknown,
): FeatureParamsSchemaValidationResultV1 {
  const ctx = new ValidationContext();
  prepareSchema(schema, 'schema', ctx, undefined);
  return toResult(ctx);
}

/**
 * Validate `params` against one already-extracted `paramsSchema`. The schema
 * itself is validated first; if it contains any unsupported keyword, the
 * params are not checked and the result fails closed.
 */
export function validateFeatureParamsAgainstSchema(
  schema: unknown,
  params: unknown,
): FeatureParamsSchemaValidationResultV1 {
  const ctx = new ValidationContext();
  const prepared = prepareSchema(schema, 'schema', ctx, undefined);
  if (prepared === undefined || ctx.diagnostics.length > 0) {
    return toResult(ctx);
  }
  const normalized = normalizeJsonValue(params, 'params', ctx, 0);
  if (!normalized.ok) return toResult(ctx);
  validateParamsNode(prepared, normalized.value, 'params', ctx);
  return toResult(ctx);
}

function validateEntryInternal(
  entry: unknown,
  params: unknown,
  entryPath: string,
): FeatureParamsSchemaValidationResultV1 {
  const ctx = new ValidationContext();
  if (!isPlainObject(entry)) {
    ctx.add(
      'feature-params-schema/invalid-input',
      entryPath,
      '<entry>',
      'feature manifest entry must be a plain object',
    );
    return toResult(ctx);
  }

  let usable = true;
  if (typeof entry.type !== 'string' || entry.type.length === 0) {
    ctx.add(
      'feature-params-schema/invalid-input',
      joinPath(entryPath, 'type'),
      'type',
      'feature manifest entry type must be a non-empty string',
    );
    usable = false;
  }

  let entryParamVersion: number | undefined;
  if (
    typeof entry.paramVersion !== 'number' ||
    !Number.isInteger(entry.paramVersion) ||
    entry.paramVersion < 0
  ) {
    ctx.add(
      'feature-params-schema/invalid-input',
      joinPath(entryPath, 'paramVersion'),
      'paramVersion',
      'feature manifest entry paramVersion must be a non-negative integer',
    );
    usable = false;
  } else {
    entryParamVersion = entry.paramVersion;
  }

  if (!isPlainObject(entry.paramsSchema)) {
    ctx.add(
      'feature-params-schema/invalid-input',
      joinPath(entryPath, 'paramsSchema'),
      'paramsSchema',
      'feature manifest entry paramsSchema must be an object',
    );
    usable = false;
  }

  if (!usable) return toResult(ctx);

  const prepared = prepareSchema(
    entry.paramsSchema,
    joinPath(entryPath, 'paramsSchema'),
    ctx,
    entryParamVersion,
  );
  if (prepared === undefined || ctx.diagnostics.length > 0) {
    return toResult(ctx);
  }

  const normalized = normalizeJsonValue(params, 'params', ctx, 0);
  if (!normalized.ok) return toResult(ctx);
  validateParamsNode(prepared, normalized.value, 'params', ctx);
  return toResult(ctx);
}

/**
 * Validate `params` against one FeatureManifest entry (`entry.paramsSchema`).
 * The entry's `type`/`paramVersion` must be present, and the schema-pinned
 * `paramsVersion` const must equal `entry.paramVersion`.
 */
export function validateFeatureParamsAgainstEntry(
  entry: unknown,
  params: unknown,
): FeatureParamsSchemaValidationResultV1 {
  return validateEntryInternal(entry, params, 'entry');
}

/**
 * Validate `params` against the entry selected by `type` from a manifest set.
 * A missing or duplicated type fails closed; the whole manifest is not
 * structurally re-validated here (use `feature-manifest-runtime.ts` for that).
 */
export function validateFeatureParamsAgainstManifestType(
  manifest: unknown,
  type: unknown,
  params: unknown,
): FeatureParamsSchemaValidationResultV1 {
  const ctx = new ValidationContext();
  if (!isPlainObject(manifest)) {
    ctx.add(
      'feature-params-schema/invalid-input',
      'manifest',
      '<manifest>',
      'feature manifest set must be a plain object',
    );
    return toResult(ctx);
  }
  if (typeof type !== 'string' || type.length === 0) {
    ctx.add(
      'feature-params-schema/invalid-input',
      'type',
      'type',
      'feature type must be a non-empty string',
    );
    return toResult(ctx);
  }
  const entries = manifest.entries;
  if (!Array.isArray(entries)) {
    ctx.add(
      'feature-params-schema/invalid-input',
      'manifest.entries',
      'entries',
      'feature manifest entries must be an array',
    );
    return toResult(ctx);
  }

  const matches: number[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const candidate = entries[index];
    if (isPlainObject(candidate) && candidate.type === type) {
      matches.push(index);
    }
  }
  if (matches.length === 0) {
    ctx.add(
      'feature-params-schema/entry-not-found',
      'manifest.entries',
      'type',
      `no feature manifest entry for type "${type}"`,
    );
    return toResult(ctx);
  }
  if (matches.length > 1) {
    ctx.add(
      'feature-params-schema/duplicate-entry',
      'manifest.entries',
      'type',
      `duplicate feature manifest entries for type "${type}"`,
    );
    return toResult(ctx);
  }

  return validateEntryInternal(
    entries[matches[0]],
    params,
    `manifest.entries[${matches[0]}]`,
  );
}

/** Throwing wrapper; throws the first structured diagnostic. */
export function assertFeatureParamsAgainstEntry(
  entry: unknown,
  params: unknown,
): void {
  const result = validateFeatureParamsAgainstEntry(entry, params);
  if (result.ok) return;
  const first = result.diagnostics[0];
  if (first === undefined) return;
  throw new FeatureParamsSchemaError(
    first.code,
    first.path,
    first.keyword,
    first.message,
  );
}

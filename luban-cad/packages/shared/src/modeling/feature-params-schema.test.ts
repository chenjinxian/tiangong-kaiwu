/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S5-02 per-feature params strict schema tests (internal, not wired).
 *
 * Pure unit/contract tests: no RPC, backend, BIS, iModel, kernel, clock,
 * randomness or network. The checked-in generated artifact is read with
 * `node:fs` (same precedent as `feature-manifest-runtime.test.ts` and
 * `output-revision-leaf.test.ts`), so this file is intentionally not listed in
 * `tsconfig.test.json`; the module itself is typechecked by the shared build.
 *
 * Coverage:
 * - 21/21 checked-in entries: every schema keyword is in the supported subset;
 *   the observed keyword union is pinned to the generator output.
 * - One minimal (required-only) and one full (every declared property)
 *   deterministic params object per type must pass.
 * - Unknown key / missing required / wrong paramsVersion value / wrong
 *   paramsVersion type / declared-property type error / non-finite number /
 *   undefined value / class instance must fail for every type.
 * - Legacy v1 inline params are rejected, never silently upgraded or mutated.
 * - Schemas using unsupported keywords fail closed even when the params would
 *   otherwise validate.
 * - The module is not re-exported from the modeling barrel or package root.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  assertFeatureParamsAgainstEntry,
  collectFeatureParamsSchemaKeywords,
  FEATURE_PARAMS_SCHEMA_SUPPORTED_KEYWORDS,
  FEATURE_PARAMS_SCHEMA_TYPES,
  type FeatureParamsJsonValue,
  FeatureParamsSchemaError,
  type FeatureParamsSchemaValidationResultV1,
  isSupportedFeatureParamsSchemaKeyword,
  validateFeatureParamsAgainstEntry,
  validateFeatureParamsAgainstManifestType,
  validateFeatureParamsAgainstSchema,
  validateFeatureParamsSchema,
} from './feature-params-schema.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证 modeling 子入口不暴露该内部模块
import * as modelingEntry from './index.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包根不暴露该内部模块
import * as packageRoot from '../index.js';

interface ManifestEntryFixture {
  readonly type: string;
  readonly paramVersion: number;
  readonly paramsSchema: Record<string, unknown>;
}

interface ManifestSetFixture {
  readonly entries: readonly ManifestEntryFixture[];
}

type SchemaObject = Record<string, unknown>;

const MANIFEST = JSON.parse(
  readFileSync(
    new URL('../generated/feature-manifest.json', import.meta.url),
    'utf8',
  ),
) as ManifestSetFixture;
const ENTRIES = MANIFEST.entries;
const ENTRY_BY_TYPE = new Map(ENTRIES.map((entry) => [entry.type, entry]));

/** The 21 executable FeatureTypes in the checked-in artifact. */
const EXPECTED_TYPES = [
  'booleanAdd',
  'booleanBodies',
  'booleanSubtract',
  'cPlane',
  'chamfer',
  'draft',
  'extrude',
  'faceExtrude',
  'featureMirror',
  'featurePattern',
  'fillet',
  'hole',
  'loft',
  'mirror',
  'moveFace',
  'pattern',
  'revolve',
  'shell',
  'splitPart',
  'sweep',
  'transform',
] as const;

/**
 * Union of keywords actually present in the checked-in 21 `paramsSchema`
 * values (verified 2026-12-09). A generator change that adds/removes a
 * keyword fails this test with an explicit diff.
 */
const EXPECTED_ARTIFACT_KEYWORDS = [
  '$id',
  'additionalProperties',
  'const',
  'default',
  'items',
  'maxItems',
  'minItems',
  'minimum',
  'properties',
  'required',
  'type',
] as const;

const IDENTIFIER_PATH_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function paramsPath(name: string | number): string {
  return typeof name === 'number'
    ? `params[${name}]`
    : IDENTIFIER_PATH_RE.test(name)
      ? `params.${name}`
      : `params[${JSON.stringify(name)}]`;
}

function entryFor(type: string): ManifestEntryFixture {
  const entry = ENTRY_BY_TYPE.get(type);
  if (entry === undefined) throw new Error(`missing manifest entry for ${type}`);
  return entry;
}

function cloneJson(value: FeatureParamsJsonValue): FeatureParamsJsonValue {
  if (Array.isArray(value)) return value.map(cloneJson);
  if (value !== null && typeof value === 'object') {
    const copy: Record<string, FeatureParamsJsonValue> = {};
    for (const key of Object.keys(value)) copy[key] = cloneJson(value[key]);
    return copy;
  }
  return value;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

/**
 * Deterministically synthesize one value that satisfies the supported subset
 * of `schema`. This is a test fixture generator, not a product defaulting or
 * migration path: it never reads the registry, never uses clocks/randomness and
 * never claims semantic meaning beyond "valid for this schema".
 */
function synthesizeValue(schema: SchemaObject, depth = 0): FeatureParamsJsonValue {
  if (depth > 32) throw new Error('schema nesting exceeds test synthesis limit');
  if (Object.prototype.hasOwnProperty.call(schema, 'const')) {
    return cloneJson(schema.const as FeatureParamsJsonValue);
  }
  switch (schema.type) {
    case 'object': {
      const properties = (schema.properties ?? {}) as Record<string, SchemaObject>;
      const result: Record<string, FeatureParamsJsonValue> = {};
      for (const name of Object.keys(properties)) {
        result[name] = synthesizeValue(properties[name], depth + 1);
      }
      const required = Array.isArray(schema.required) ? schema.required : [];
      for (const name of required) {
        if (typeof name === 'string' && !(name in result)) {
          result[name] = synthesizeValue({}, depth + 1);
        }
      }
      return result;
    }
    case 'array': {
      const minItems = typeof schema.minItems === 'number' ? schema.minItems : 0;
      const maxItems =
        typeof schema.maxItems === 'number'
          ? schema.maxItems
          : Number.POSITIVE_INFINITY;
      const count = Math.max(0, Math.min(minItems, maxItems));
      const itemSchema = (schema.items ?? {}) as SchemaObject;
      return Array.from({ length: count }, () =>
        synthesizeValue(itemSchema, depth + 1),
      );
    }
    case 'integer': {
      let value =
        typeof schema.minimum === 'number' ? Math.ceil(schema.minimum) : 0;
      if (typeof schema.maximum === 'number' && value > schema.maximum) {
        value = Math.floor(schema.maximum);
      }
      return value;
    }
    case 'number': {
      if (typeof schema.minimum === 'number') return schema.minimum;
      if (typeof schema.maximum === 'number') return schema.maximum;
      return 0;
    }
    case 'string':
      return '';
    case 'boolean':
      return false;
    case 'null':
      return null;
    default:
      return null;
  }
}

function synthesizeFullParams(
  entry: ManifestEntryFixture,
): Record<string, FeatureParamsJsonValue> {
  const value = synthesizeValue(entry.paramsSchema);
  if (value === null || Array.isArray(value) || typeof value !== 'object') {
    throw new Error(`${entry.type}: synthesized root is not an object`);
  }
  return value;
}

function synthesizeMinimalParams(
  entry: ManifestEntryFixture,
): Record<string, FeatureParamsJsonValue> {
  const schema = entry.paramsSchema;
  const properties = (schema.properties ?? {}) as Record<string, SchemaObject>;
  const required = Array.isArray(schema.required) ? schema.required : [];
  const result: Record<string, FeatureParamsJsonValue> = {};
  for (const name of required) {
    if (typeof name !== 'string') continue;
    result[name] = synthesizeValue(properties[name] ?? {});
  }
  return result;
}

function withoutKey(
  value: Record<string, FeatureParamsJsonValue>,
  key: string,
): Record<string, FeatureParamsJsonValue> {
  const copy: Record<string, FeatureParamsJsonValue> = { ...value };
  delete copy[key];
  return copy;
}

function expectDiagnostic(
  result: FeatureParamsSchemaValidationResultV1,
  expected: {
    readonly code: string;
    readonly path: string;
    readonly keyword: string;
  },
): void {
  expect(result.ok).toBe(false);
  const hit = result.diagnostics.find(
    (diagnostic) =>
      diagnostic.code === expected.code &&
      diagnostic.path === expected.path &&
      diagnostic.keyword === expected.keyword,
  );
  expect(
    hit,
    `expected ${expected.code} at ${expected.path} (${expected.keyword}); got ${JSON.stringify(result.diagnostics)}`,
  ).toBeDefined();
}

function firstTypedProperty(
  entry: ManifestEntryFixture,
): { readonly name: string; readonly type: string } {
  const properties = entry.paramsSchema.properties as Record<
    string,
    SchemaObject
  >;
  for (const name of Object.keys(properties)) {
    if (name === 'paramsVersion') continue;
    const type = properties[name].type;
    if (typeof type === 'string') return { name, type };
  }
  throw new Error(`${entry.type}: no typed non-paramsVersion property`);
}

function wrongValueForType(type: string): unknown {
  switch (type) {
    case 'object':
      return [];
    case 'array':
      return {};
    case 'string':
      return 0;
    case 'number':
    case 'integer':
      return 'not-a-number';
    case 'boolean':
      return 'not-a-boolean';
    case 'null':
      return 0;
    default:
      return 'wrong';
  }
}

function baseSchema(overrides: SchemaObject = {}): SchemaObject {
  return {
    type: 'object',
    properties: {
      paramsVersion: { type: 'integer', const: 0 },
    },
    required: ['paramsVersion'],
    additionalProperties: false,
    ...overrides,
  };
}

function withProperty(
  name: string,
  propertySchema: SchemaObject,
  overrides: SchemaObject = {},
): SchemaObject {
  return baseSchema({
    properties: {
      paramsVersion: { type: 'integer', const: 0 },
      [name]: propertySchema,
    },
    ...overrides,
  });
}

function withoutSchemaKey(schema: SchemaObject, key: string): SchemaObject {
  const copy: SchemaObject = { ...schema };
  delete copy[key];
  return copy;
}

describe('S5-02 checked-in manifest coverage (21/21)', () => {
  it('reads exactly the 21 executable feature types', () => {
    expect(ENTRIES).toHaveLength(21);
    expect(ENTRIES.map((entry) => entry.type).sort()).toEqual(
      [...EXPECTED_TYPES].sort(),
    );
  });

  it('uses only supported schema keywords across all 21 paramsSchema values', () => {
    const observed = new Set<string>();
    const failures: string[] = [];
    for (const entry of ENTRIES) {
      const scan = collectFeatureParamsSchemaKeywords(entry.paramsSchema);
      for (const keyword of scan.keywords) {
        observed.add(keyword);
        if (!isSupportedFeatureParamsSchemaKeyword(keyword)) {
          failures.push(`${entry.type}: unsupported keyword "${keyword}"`);
        }
      }
      for (const diagnostic of scan.unsupported) {
        failures.push(`${entry.type}: ${diagnostic.keyword} at ${diagnostic.path}`);
      }
    }
    expect([...observed].sort()).toEqual([...EXPECTED_ARTIFACT_KEYWORDS].sort());
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('validates all 21 schema shapes', () => {
    for (const entry of ENTRIES) {
      const result = validateFeatureParamsSchema(entry.paramsSchema);
      expect(result.ok, `${entry.type}: ${JSON.stringify(result.diagnostics)}`).toBe(true);
      expect(result.code).toBeNull();
      expect(result.diagnostics).toEqual([]);
    }
  });

  it('accepts a minimal required-only params object for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = synthesizeMinimalParams(entry);
      expect(Object.keys(params)).toEqual(['paramsVersion']);
      const result = validateFeatureParamsAgainstEntry(entry, params);
      expect(result.ok, `${entry.type}: ${JSON.stringify(result.diagnostics)}`).toBe(true);
    }
  });

  it('accepts a full params object covering every declared property for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = synthesizeFullParams(entry);
      const propertyNames = Object.keys(
        entry.paramsSchema.properties as Record<string, unknown>,
      ).sort();
      expect(Object.keys(params).sort()).toEqual(propertyNames);
      const result = validateFeatureParamsAgainstEntry(entry, params);
      expect(result.ok, `${entry.type}: ${JSON.stringify(result.diagnostics)}`).toBe(true);
    }
  });

  it('rejects an unknown top-level key for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = {
        ...synthesizeMinimalParams(entry),
        unknownS502: null,
      };
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/unknown-key',
        path: paramsPath('unknownS502'),
        keyword: 'additionalProperties',
      });
    }
  });

  it('rejects a missing required paramsVersion for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = withoutKey(synthesizeMinimalParams(entry), 'paramsVersion');
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/missing-required',
        path: paramsPath('paramsVersion'),
        keyword: 'required',
      });
    }
  });

  it('rejects a wrong integer paramsVersion for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = {
        ...synthesizeMinimalParams(entry),
        paramsVersion: entry.paramVersion + 1,
      };
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/const-mismatch',
        path: paramsPath('paramsVersion'),
        keyword: 'const',
      });
    }
  });

  it('rejects a non-integer paramsVersion type for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = {
        ...synthesizeMinimalParams(entry),
        paramsVersion: String(entry.paramVersion),
      };
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/type-mismatch',
        path: paramsPath('paramsVersion'),
        keyword: 'type',
      });
    }
  });

  it('rejects a wrong type on one declared property for all 21 types', () => {
    for (const entry of ENTRIES) {
      const property = firstTypedProperty(entry);
      const params = {
        ...synthesizeFullParams(entry),
        [property.name]: wrongValueForType(property.type),
      };
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/type-mismatch',
        path: paramsPath(property.name),
        keyword: 'type',
      });
    }
  });

  it('rejects non-finite numbers for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = {
        ...synthesizeMinimalParams(entry),
        paramsVersion: Number.NaN,
      };
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/non-finite-number',
        path: paramsPath('paramsVersion'),
        keyword: '<json>',
      });
    }
  });

  it('rejects undefined values for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = {
        ...synthesizeMinimalParams(entry),
        legacy: undefined,
      };
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/unsupported-value',
        path: paramsPath('legacy'),
        keyword: '<json>',
      });
    }
  });

  it('rejects class instances for all 21 types', () => {
    for (const entry of ENTRIES) {
      const params = {
        ...synthesizeMinimalParams(entry),
        legacy: new Date(0),
      };
      expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
        code: 'feature-params-schema/unsupported-value',
        path: paramsPath('legacy'),
        keyword: '<json>',
      });
    }
  });

  it('selects the matching entry from a manifest set for all 21 types', () => {
    for (const entry of ENTRIES) {
      const result = validateFeatureParamsAgainstManifestType(
        MANIFEST,
        entry.type,
        synthesizeFullParams(entry),
      );
      expect(result.ok, `${entry.type}: ${JSON.stringify(result.diagnostics)}`).toBe(true);
    }
    expectDiagnostic(
      validateFeatureParamsAgainstManifestType(
        MANIFEST,
        'notAFeature',
        { paramsVersion: 0 },
      ),
      {
        code: 'feature-params-schema/entry-not-found',
        path: 'manifest.entries',
        keyword: 'type',
      },
    );
    const extrude = entryFor('extrude');
    expectDiagnostic(
      validateFeatureParamsAgainstManifestType(
        { entries: [extrude, extrude] },
        'extrude',
        { paramsVersion: 0 },
      ),
      {
        code: 'feature-params-schema/duplicate-entry',
        path: 'manifest.entries',
        keyword: 'type',
      },
    );
  });

  it('does not mutate frozen entries or params', () => {
    for (const entry of ENTRIES) {
      const entryClone = deepFreeze(
        JSON.parse(JSON.stringify(entry)) as ManifestEntryFixture,
      );
      const params = deepFreeze(synthesizeFullParams(entry));
      const before = JSON.stringify(params);
      const result = validateFeatureParamsAgainstEntry(entryClone, params);
      expect(result.ok, `${entry.type}: ${JSON.stringify(result.diagnostics)}`).toBe(true);
      expect(JSON.stringify(params)).toBe(before);
    }
  });
});

describe('S5-02 legacy v1 inline params boundary', () => {
  it('rejects a v1 paramsVersion instead of silently upgrading it', () => {
    const entry = entryFor('extrude');
    const params = {
      ...synthesizeFullParams(entry),
      paramsVersion: 1,
    };
    const before = JSON.stringify(params);
    const result = validateFeatureParamsAgainstEntry(entry, params);
    expectDiagnostic(result, {
      code: 'feature-params-schema/const-mismatch',
      path: 'params.paramsVersion',
      keyword: 'const',
    });
    // No migration: the input is unchanged and remains v1.
    expect(params.paramsVersion).toBe(1);
    expect(JSON.stringify(params)).toBe(before);
  });

  it('rejects legacy inline params with no paramsVersion', () => {
    const entry = entryFor('extrude');
    const result = validateFeatureParamsAgainstEntry(entry, {
      kind: 'extrude',
      legacyDepth: 10,
    });
    expectDiagnostic(result, {
      code: 'feature-params-schema/missing-required',
      path: 'params.paramsVersion',
      keyword: 'required',
    });
    expectDiagnostic(result, {
      code: 'feature-params-schema/unknown-key',
      path: 'params.kind',
      keyword: 'additionalProperties',
    });
    expectDiagnostic(result, {
      code: 'feature-params-schema/unknown-key',
      path: 'params.legacyDepth',
      keyword: 'additionalProperties',
    });
  });

  it('rejects legacy storage handles even when paramsVersion is valid', () => {
    const entry = entryFor('extrude');
    const params = {
      ...synthesizeMinimalParams(entry),
      targetBodyId: 'legacy-body',
    };
    expectDiagnostic(validateFeatureParamsAgainstEntry(entry, params), {
      code: 'feature-params-schema/unknown-key',
      path: 'params.targetBodyId',
      keyword: 'additionalProperties',
    });
  });
});

describe('S5-02 strict schema fail-closed behavior', () => {
  const unsupportedKeywordCases: ReadonlyArray<readonly [string, unknown]> = [
    ['oneOf', []],
    ['anyOf', []],
    ['allOf', []],
    ['not', {}],
    ['if', {}],
    ['then', {}],
    ['else', {}],
    ['$ref', '#/anything'],
    ['$defs', {}],
    ['definitions', {}],
    ['pattern', '^a$'],
    ['format', 'email'],
    ['patternProperties', {}],
    ['minLength', 1],
    ['maxLength', 1],
    ['uniqueItems', true],
    ['exclusiveMinimum', 0],
    ['multipleOf', 2],
    ['enum', ['a']],
    ['prefixItems', []],
    ['contains', {}],
    ['propertyNames', {}],
    ['dependentRequired', {}],
    ['dependentSchemas', {}],
    ['unevaluatedProperties', false],
  ];

  it('rejects every unsupported root keyword instead of ignoring it', () => {
    for (const [keyword, value] of unsupportedKeywordCases) {
      const schema = baseSchema({ [keyword]: value });
      const schemaResult = validateFeatureParamsSchema(schema);
      expectDiagnostic(schemaResult, {
        code: 'feature-params-schema/unsupported-keyword',
        path: `schema.${keyword}`,
        keyword,
      });
      // Even a params object that would otherwise validate must fail closed.
      const paramsResult = validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
      });
      expectDiagnostic(paramsResult, {
        code: 'feature-params-schema/unsupported-keyword',
        path: `schema.${keyword}`,
        keyword,
      });
    }
  });

  it('rejects an unsupported keyword nested in a property schema', () => {
    const schema = withProperty('name', {
      type: 'string',
      pattern: '^a$',
    });
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        name: 'a',
      }),
      {
        code: 'feature-params-schema/unsupported-keyword',
        path: 'schema.properties.name.pattern',
        keyword: 'pattern',
      },
    );
  });

  it('rejects an unsupported keyword nested in items', () => {
    const schema = withProperty('tags', {
      type: 'array',
      items: { type: 'string', enum: ['a'] },
    });
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        tags: ['a'],
      }),
      {
        code: 'feature-params-schema/unsupported-keyword',
        path: 'schema.properties.tags.items.enum',
        keyword: 'enum',
      },
    );
  });

  it('reports the sorted keyword set and unsupported diagnostics', () => {
    const scan = collectFeatureParamsSchemaKeywords(
      withProperty('name', { type: 'string', pattern: '^a$' }),
    );
    expect(scan.keywords).toEqual([
      'additionalProperties',
      'const',
      'pattern',
      'properties',
      'required',
      'type',
    ]);
    expect(scan.unsupported).toHaveLength(1);
    expect(scan.unsupported[0]).toMatchObject({
      code: 'feature-params-schema/unsupported-keyword',
      keyword: 'pattern',
      path: 'schema.properties.name.pattern',
    });
  });
});

describe('S5-02 schema shape strictness', () => {
  it('requires a JSON object schema', () => {
    for (const schema of [null, [], true, 'schema', 1]) {
      const result = validateFeatureParamsSchema(schema);
      expect(result.ok).toBe(false);
      expect(result.code).toBe('feature-params-schema/invalid-schema');
    }
  });

  it('requires root type object, properties, paramsVersion const and strict additionalProperties', () => {
    const cases: ReadonlyArray<readonly [string, SchemaObject, string]> = [
      ['missing type', withoutSchemaKey(baseSchema(), 'type'), 'schema.type'],
      ['non-object type', baseSchema({ type: 'array' }), 'schema.type'],
      ['missing properties', withoutSchemaKey(baseSchema(), 'properties'), 'schema.properties'],
      ['empty properties', baseSchema({ properties: {} }), 'schema.properties'],
      [
        'missing paramsVersion property',
        baseSchema({ properties: {} }),
        'schema.properties.paramsVersion',
      ],
      [
        'paramsVersion type not integer',
        withProperty('ignored', { type: 'string' }, {
          properties: {
            paramsVersion: { type: 'string', const: 0 },
          },
        }),
        'schema.properties.paramsVersion.type',
      ],
      [
        'paramsVersion const not integer',
        withProperty('ignored', { type: 'string' }, {
          properties: {
            paramsVersion: { type: 'integer', const: 0.5 },
          },
        }),
        'schema.properties.paramsVersion.const',
      ],
      [
        'paramsVersion const negative',
        withProperty('ignored', { type: 'string' }, {
          properties: {
            paramsVersion: { type: 'integer', const: -1 },
          },
        }),
        'schema.properties.paramsVersion.const',
      ],
      [
        'paramsVersion not required',
        baseSchema({ required: [] }),
        'schema.required',
      ],
      [
        'additionalProperties true',
        baseSchema({ additionalProperties: true }),
        'schema.additionalProperties',
      ],
      [
        'additionalProperties absent',
        withoutSchemaKey(baseSchema(), 'additionalProperties'),
        'schema.additionalProperties',
      ],
    ];
    for (const [label, schema, path] of cases) {
      const result = validateFeatureParamsSchema(schema);
      expect(result.ok, label).toBe(false);
      expect(
        result.diagnostics.some(
          (diagnostic) =>
            diagnostic.code === 'feature-params-schema/invalid-schema' &&
            diagnostic.path === path,
        ),
        `${label}: ${JSON.stringify(result.diagnostics)}`,
      ).toBe(true);
    }
  });

  it('validates keyword value shapes', () => {
    const cases: ReadonlyArray<readonly [SchemaObject, string]> = [
      [withProperty('x', { type: 'nope' }), 'schema.properties.x.type'],
      [withProperty('x', { type: 'array', items: [] }), 'schema.properties.x.items'],
      [withProperty('x', { type: 'array', minItems: -1 }), 'schema.properties.x.minItems'],
      [withProperty('x', { type: 'array', maxItems: 1.5 }), 'schema.properties.x.maxItems'],
      [withProperty('x', { type: 'number', minimum: '0' }), 'schema.properties.x.minimum'],
      [withProperty('x', { type: 'number', maximum: Number.POSITIVE_INFINITY }), 'schema.properties.x.maximum'],
      [withProperty('x', { type: 'array', minItems: 2, maxItems: 1 }), 'schema.properties.x.minItems'],
      [withProperty('x', { type: 'number', minimum: 2, maximum: 1 }), 'schema.properties.x.minimum'],
      [baseSchema({ required: ['paramsVersion', 'paramsVersion'] }), 'schema.required[1]'],
      [baseSchema({ $id: 0 }), 'schema.$id'],
      [baseSchema({ default: undefined }), 'schema.default'],
      [baseSchema({ const: () => 0 }), 'schema.const'],
    ];
    for (const [schema, path] of cases) {
      const result = validateFeatureParamsSchema(schema);
      expect(result.ok, `${path}: ${JSON.stringify(result.diagnostics)}`).toBe(false);
      expect(
        result.diagnostics.some((diagnostic) => diagnostic.path === path),
        `${path}: ${JSON.stringify(result.diagnostics)}`,
      ).toBe(true);
    }
  });

  it('rejects a paramsVersion const that disagrees with entry.paramVersion', () => {
    const entry = entryFor('extrude');
    const mismatched = {
      ...entry,
      paramVersion: entry.paramVersion + 1,
    };
    expectDiagnostic(
      validateFeatureParamsAgainstEntry(mismatched, { paramsVersion: 0 }),
      {
        code: 'feature-params-schema/params-version-mismatch',
        path: 'entry.paramsSchema.properties.paramsVersion.const',
        keyword: 'const',
      },
    );
  });

  it('rejects malformed entry shapes', () => {
    expectDiagnostic(
      validateFeatureParamsAgainstEntry(null, { paramsVersion: 0 }),
      {
        code: 'feature-params-schema/invalid-input',
        path: 'entry',
        keyword: '<entry>',
      },
    );
    const entry = entryFor('extrude');
    expectDiagnostic(
      validateFeatureParamsAgainstEntry(
        { ...entry, type: undefined },
        { paramsVersion: 0 },
      ),
      {
        code: 'feature-params-schema/invalid-input',
        path: 'entry.type',
        keyword: 'type',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstEntry(
        { ...entry, paramVersion: -1 },
        { paramsVersion: 0 },
      ),
      {
        code: 'feature-params-schema/invalid-input',
        path: 'entry.paramVersion',
        keyword: 'paramVersion',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstEntry(
        { ...entry, paramsSchema: null },
        { paramsVersion: 0 },
      ),
      {
        code: 'feature-params-schema/invalid-input',
        path: 'entry.paramsSchema',
        keyword: 'paramsSchema',
      },
    );
  });

  it('rejects malformed manifest wrapper input', () => {
    expectDiagnostic(
      validateFeatureParamsAgainstManifestType(null, 'extrude', {}),
      {
        code: 'feature-params-schema/invalid-input',
        path: 'manifest',
        keyword: '<manifest>',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstManifestType({ entries: [] }, 1, {}),
      {
        code: 'feature-params-schema/invalid-input',
        path: 'type',
        keyword: 'type',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstManifestType({ entries: {} }, 'extrude', {}),
      {
        code: 'feature-params-schema/invalid-input',
        path: 'manifest.entries',
        keyword: 'entries',
      },
    );
  });
});

describe('S5-02 supported keyword semantics', () => {
  it('enforces required and additionalProperties', () => {
    const schema = withProperty('x', { type: 'number' }, {
      required: ['paramsVersion', 'x'],
    });
    expect(validateFeatureParamsAgainstSchema(schema, { paramsVersion: 0 }).ok).toBe(false);
    expect(
      validateFeatureParamsAgainstSchema(schema, { paramsVersion: 0, x: 1 }).ok,
    ).toBe(true);
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        x: 1,
        y: 2,
        z: 3,
      }),
      {
        code: 'feature-params-schema/unknown-key',
        path: 'params.y',
        keyword: 'additionalProperties',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        x: 1,
        y: 2,
        z: 3,
      }),
      {
        code: 'feature-params-schema/unknown-key',
        path: 'params.z',
        keyword: 'additionalProperties',
      },
    );
  });

  it('applies additionalProperties only where the schema declares it', () => {
    const schema = withProperty('ref', { type: 'object' });
    expect(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        ref: { anything: 1 },
      }).ok,
    ).toBe(true);

    const strictNested = withProperty('ref', {
      type: 'object',
      additionalProperties: false,
    });
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(strictNested, {
        paramsVersion: 0,
        ref: { anything: 1 },
      }),
      {
        code: 'feature-params-schema/unknown-key',
        path: 'params.ref.anything',
        keyword: 'additionalProperties',
      },
    );
  });

  it('enforces every supported primitive type strictly', () => {
    const cases: ReadonlyArray<readonly [string, unknown, unknown]> = [
      ['string', 'a', 1],
      ['number', 1.5, 'a'],
      ['integer', 1, 1.5],
      ['boolean', true, 0],
      ['array', [], {}],
      ['object', {}, []],
      ['null', null, 0],
    ];
    for (const [type, valid, invalid] of cases) {
      const schema = withProperty('x', { type });
      expect(
        validateFeatureParamsAgainstSchema(schema, {
          paramsVersion: 0,
          x: valid,
        }).ok,
        `${type} valid`,
      ).toBe(true);
      expectDiagnostic(
        validateFeatureParamsAgainstSchema(schema, {
          paramsVersion: 0,
          x: invalid,
        }),
        {
          code: 'feature-params-schema/type-mismatch',
          path: 'params.x',
          keyword: 'type',
        },
      );
    }
  });

  it('treats params null according to the schema', () => {
    const stringSchema = withProperty('x', { type: 'string' });
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(stringSchema, {
        paramsVersion: 0,
        x: null,
      }),
      {
        code: 'feature-params-schema/type-mismatch',
        path: 'params.x',
        keyword: 'type',
      },
    );
    const nullableSchema = withProperty('x', { type: 'null' });
    expect(
      validateFeatureParamsAgainstSchema(nullableSchema, {
        paramsVersion: 0,
        x: null,
      }).ok,
    ).toBe(true);
    const untypedConstSchema = withProperty('x', { const: null });
    expect(
      validateFeatureParamsAgainstSchema(untypedConstSchema, {
        paramsVersion: 0,
        x: null,
      }).ok,
    ).toBe(true);
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(untypedConstSchema, {
        paramsVersion: 0,
        x: 0,
      }),
      {
        code: 'feature-params-schema/const-mismatch',
        path: 'params.x',
        keyword: 'const',
      },
    );
  });

  it('enforces minimum and maximum inclusively', () => {
    const schema = withProperty('x', {
      type: 'number',
      minimum: 1,
      maximum: 3,
    });
    for (const value of [1, 2, 3]) {
      expect(
        validateFeatureParamsAgainstSchema(schema, {
          paramsVersion: 0,
          x: value,
        }).ok,
        `value ${value}`,
      ).toBe(true);
    }
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, { paramsVersion: 0, x: 0 }),
      {
        code: 'feature-params-schema/minimum',
        path: 'params.x',
        keyword: 'minimum',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, { paramsVersion: 0, x: 4 }),
      {
        code: 'feature-params-schema/maximum',
        path: 'params.x',
        keyword: 'maximum',
      },
    );
  });

  it('enforces minItems, maxItems and items', () => {
    const schema = withProperty('tags', {
      type: 'array',
      items: { type: 'string' },
      minItems: 2,
      maxItems: 3,
    });
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        tags: ['a'],
      }),
      {
        code: 'feature-params-schema/min-items',
        path: 'params.tags',
        keyword: 'minItems',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        tags: ['a', 'b', 'c', 'd'],
      }),
      {
        code: 'feature-params-schema/max-items',
        path: 'params.tags',
        keyword: 'maxItems',
      },
    );
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        tags: ['a', 1],
      }),
      {
        code: 'feature-params-schema/type-mismatch',
        path: 'params.tags[1]',
        keyword: 'type',
      },
    );
    expect(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        tags: ['a', 'b'],
      }).ok,
    ).toBe(true);
  });

  it('compares const values with deep JSON equality', () => {
    const schema = withProperty('x', { const: { a: [1, 2], b: null } });
    expect(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        x: { b: null, a: [1, 2] },
      }).ok,
    ).toBe(true);
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        x: { a: [2, 1], b: null },
      }),
      {
        code: 'feature-params-schema/const-mismatch',
        path: 'params.x',
        keyword: 'const',
      },
    );
  });

  it('does not inject or require default values', () => {
    const schema = withProperty('angle', { type: 'number', default: 45 });
    expect(
      validateFeatureParamsAgainstSchema(schema, { paramsVersion: 0 }).ok,
    ).toBe(true);
    expect(
      validateFeatureParamsAgainstSchema(schema, {
        paramsVersion: 0,
        angle: 45,
      }).ok,
    ).toBe(true);
  });

  it('treats $id as a supported annotation', () => {
    const schema = baseSchema({
      $id: 'urn:lubancad:feature:test:params:v0',
    });
    expect(validateFeatureParamsSchema(schema).ok).toBe(true);
    expectDiagnostic(validateFeatureParamsSchema(baseSchema({ $id: 0 })), {
      code: 'feature-params-schema/invalid-schema',
      path: 'schema.$id',
      keyword: '$id',
    });
  });

  it('rejects accessor, symbol-keyed, sparse-array and non-enumerable params', () => {
    const schema = withProperty('x', { type: 'number' });

    const accessor: Record<string, unknown> = { paramsVersion: 0 };
    Object.defineProperty(accessor, 'x', {
      enumerable: true,
      get: () => 1,
    });
    expectDiagnostic(validateFeatureParamsAgainstSchema(schema, accessor), {
      code: 'feature-params-schema/unsupported-value',
      path: 'params.x',
      keyword: '<json>',
    });

    const symbolKeyed: Record<string | symbol, unknown> = { paramsVersion: 0 };
    symbolKeyed[Symbol('x')] = 1;
    expectDiagnostic(validateFeatureParamsAgainstSchema(schema, symbolKeyed), {
      code: 'feature-params-schema/unsupported-value',
      path: 'params',
      keyword: '<json>',
    });

    const arraySchema = withProperty('tags', {
      type: 'array',
      items: { type: 'number' },
      minItems: 1,
    });
    const sparse = new Array(1);
    expectDiagnostic(
      validateFeatureParamsAgainstSchema(arraySchema, {
        paramsVersion: 0,
        tags: sparse,
      }),
      {
        code: 'feature-params-schema/unsupported-value',
        path: 'params.tags[0]',
        keyword: '<json>',
      },
    );

    const nonEnumerable: Record<string, unknown> = { paramsVersion: 0 };
    Object.defineProperty(nonEnumerable, 'x', {
      configurable: true,
      enumerable: false,
      value: 1,
    });
    expectDiagnostic(validateFeatureParamsAgainstSchema(schema, nonEnumerable), {
      code: 'feature-params-schema/unsupported-value',
      path: 'params',
      keyword: '<json>',
    });
  });
});

describe('S5-02 throwing wrapper and export surface', () => {
  it('throws a structured FeatureParamsSchemaError on failure', () => {
    const entry = entryFor('extrude');
    expect(() =>
      assertFeatureParamsAgainstEntry(entry, { paramsVersion: 1 }),
    ).toThrow(FeatureParamsSchemaError);
    try {
      assertFeatureParamsAgainstEntry(entry, { paramsVersion: 1 });
      throw new Error('expected assertFeatureParamsAgainstEntry to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(FeatureParamsSchemaError);
      expect(error).toMatchObject({
        code: 'feature-params-schema/const-mismatch',
        path: 'params.paramsVersion',
        keyword: 'const',
      });
    }
    expect(() =>
      assertFeatureParamsAgainstEntry(entry, synthesizeMinimalParams(entry)),
    ).not.toThrow();
  });

  it('keeps the supported keyword/type vocabularies frozen and explicit', () => {
    expect(Object.isFrozen(FEATURE_PARAMS_SCHEMA_SUPPORTED_KEYWORDS)).toBe(true);
    expect([...FEATURE_PARAMS_SCHEMA_SUPPORTED_KEYWORDS].sort()).toEqual([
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
    ]);
    expect([...FEATURE_PARAMS_SCHEMA_TYPES]).toEqual([
      'array',
      'boolean',
      'integer',
      'null',
      'number',
      'object',
      'string',
    ]);
    for (const keyword of FEATURE_PARAMS_SCHEMA_SUPPORTED_KEYWORDS) {
      expect(isSupportedFeatureParamsSchemaKeyword(keyword)).toBe(true);
    }
    expect(isSupportedFeatureParamsSchemaKeyword('enum')).toBe(false);
    expect(isSupportedFeatureParamsSchemaKeyword('oneOf')).toBe(false);
    expect(isSupportedFeatureParamsSchemaKeyword('pattern')).toBe(false);
  });

  it('is not re-exported from the modeling barrel or package root', () => {
    const modeling = modelingEntry as Record<string, unknown>;
    const root = packageRoot as Record<string, unknown>;
    for (const name of [
      'assertFeatureParamsAgainstEntry',
      'collectFeatureParamsSchemaKeywords',
      'FeatureParamsSchemaError',
      'validateFeatureParamsAgainstEntry',
      'validateFeatureParamsAgainstManifestType',
      'validateFeatureParamsAgainstSchema',
      'validateFeatureParamsSchema',
    ]) {
      expect(modeling[name], `modeling barrel export ${name}`).toBeUndefined();
      expect(root[name], `package root export ${name}`).toBeUndefined();
    }
  });
});

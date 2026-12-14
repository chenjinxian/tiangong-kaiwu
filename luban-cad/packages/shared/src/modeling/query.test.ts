import { afterEach, describe, expect, it } from 'vitest';
import {
  type AnchorBindingValidation,
  assertUniqueQueryNodeIds,
  cardinalityFor,
  computeQueryResolutionDigest,
  describeQuerySpec,
  isConsumableQueryResolution,
  parseQueryDiagnostic,
  parseQueryPersistentRef,
  parseQueryRefScope,
  parseQuerySpec,
  parseSelectionInput,
  parseSelectionSpec,
  parseSnapshotToken,
  QueryContractError,
  type QueryEvaluation,
  queryHashFor,
  type QuerySpec,
  reorderOrderedSelection,
  type ResolvedAnchorBinding,
  type SelectionSpec,
  stableStringify,
  validateBoundarySelectionGroups,
  validateOrderedSelectionGroups,
  validatePatternSeedSelection,
  validateResolvedAnchorBindings,
} from './query.js';
import { OUTPUT_REVISION_MAX } from './history-contract.js';
import { sha256Hex } from './sha256.js';

// U/V are contractual Boundary roles (ADR-MAP-06), not camelCase properties.
/* eslint-disable @typescript-eslint/naming-convention */

type AnchorBindingFailure = Extract<AnchorBindingValidation, { ok: false }>;

const scope = {
  documentId: 'doc-1',
  workspaceId: 'workspace-1',
  versionId: 'version-7',
  configContextId: 'config-default',
};

const q = (value: Record<string, unknown>): QuerySpec => value as unknown as QuerySpec;

const faceRef = (id = 'face-1') => ({
  kind: 'face' as const,
  scope,
  bodyId: 'body-1',
  id,
});

const literal = (nodeId = 'n-literal', refs: unknown[] = [faceRef()]): QuerySpec =>
  q({ version: 1, nodeId, kind: 'literal', refs });

const anchorLiteral = (nodeId: string, refId: string): QuerySpec =>
  q({ version: 1, nodeId, kind: 'literal', anchor: 'MS', refs: [faceRef(refId)] });

const allRefKinds = () => [
  { kind: 'body', scope, id: 'body-1' },
  { kind: 'face', scope, bodyId: 'body-1', id: 'face-1' },
  { kind: 'edge', scope, bodyId: 'body-1', id: 'edge-1' },
  { kind: 'vertex', scope, bodyId: 'body-1', id: 'vertex-1' },
  { kind: 'plane', scope, id: 'plane-1' },
  { kind: 'curve', scope, id: 'curve-1' },
  { kind: 'surface', scope, id: 'surface-1' },
  { kind: 'mateConnector', scope, id: 'mate-1' },
  { kind: 'region', scope, sketchId: 'sketch-1', regionId: 'region-1', signature: 'sig-1', paramsVersion: 2 },
  { kind: 'part', scope, partId: 'part-1' },
  { kind: 'feature', scope, featureId: 'feature-1', portId: 'main', outputRevision: '3' },
  { kind: 'sketch', scope, sketchId: 'sketch-1' },
  { kind: 'sketchEntity', scope, sketchId: 'sketch-1', entityId: 'entity-1' },
  { kind: 'sketchVertex', scope, sketchId: 'sketch-1', vertexId: 'vertex-1', role: 'start' },
];

function expectCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(QueryContractError);
    expect((error as QueryContractError).code).toBe(code);
    return;
  }
  throw new Error(`Expected QueryContractError ${code}, but no error was thrown`);
}

describe('canonical hashing', () => {
  it('matches known SHA-256 vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('天工开物')).toBe(sha256Hex('天工开物'));
  });

  it('sorts object keys, preserves array order and omits undefined', () => {
    expect(stableStringify({ b: 1, a: { d: 4, c: 3 } })).toBe('{"a":{"c":3,"d":4},"b":1}');
    expect(stableStringify({ list: [2, 1], missing: undefined })).toBe('{"list":[2,1]}');
    expect(() => stableStringify({ bad: Number.NaN })).toThrow(QueryContractError);
    expect(() => stableStringify({ list: [undefined] })).toThrow(QueryContractError);
  });

  it('rejects non-plain objects and sparse arrays instead of flattening them', () => {
    class ValueBag {
      public depth = 1;
    }
    for (const value of [
      { when: new Date() },
      { map: new Map([['a', 1]]) },
      { bag: new ValueBag() },
      { nested: { when: new Date() } },
    ]) {
      expect(() => stableStringify(value)).toThrow(QueryContractError);
    }

    const sparse: unknown[] = [];
    sparse[1] = 'value';
    expect(() => stableStringify({ list: sparse })).toThrow(QueryContractError);

    // Null-prototype records are plain JSON containers and stay accepted.
    const nullPrototype = Object.create(null) as Record<string, unknown>;
    nullPrototype.depth = 1;
    expect(stableStringify(nullPrototype)).toBe('{"depth":1}');
  });

  it('preserves prototype-named own keys while canonicalizing', () => {
    const value = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":1,"prototype":2,"depth":3}',
    ) as Record<string, unknown>;
    expect(stableStringify(value)).toBe(
      '{"__proto__":{"polluted":true},"constructor":1,"depth":3,"prototype":2}',
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('is independent of property insertion order', () => {
    const left = q({ version: 1, nodeId: 'n-hash', kind: 'literal', refs: [faceRef()] });
    const right = q({ refs: [faceRef()], kind: 'literal', nodeId: 'n-hash', version: 1 });
    expect(queryHashFor(left)).toBe(queryHashFor(right));
  });

  it('includes nodeId and preserves ordered operand order', () => {
    const one = q({ version: 1, nodeId: 'node-a', kind: 'literal', refs: [faceRef('a')] });
    const renamed = q({ version: 1, nodeId: 'node-b', kind: 'literal', refs: [faceRef('a')] });
    expect(queryHashFor(one)).not.toBe(queryHashFor(renamed));

    const first = literal('operand-a', [faceRef('a')]);
    const second = literal('operand-b', [faceRef('b')]);
    const forward = q({ version: 1, nodeId: 'root', kind: 'union', operands: [first, second] });
    const reversed = q({ version: 1, nodeId: 'root', kind: 'union', operands: [second, first] });
    expect(queryHashFor(forward)).not.toBe(queryHashFor(reversed));
  });

  it('treats absent and undefined optionals identically', () => {
    const absent = q({ version: 1, nodeId: 'n-opt', kind: 'entity', entity: 'face' });
    const explicit = q({ version: 1, nodeId: 'n-opt', kind: 'entity', entity: 'face', within: undefined });
    expect(queryHashFor(absent)).toBe(queryHashFor(explicit));
  });
});

describe('own-data parser isolation (sourceToken/diagnostic)', () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).changesetId;
    delete (Object.prototype as Record<string, unknown>).journalSeq;
    delete (Object.prototype as Record<string, unknown>).sessionId;
    delete (Object.prototype as Record<string, unknown>).branchId;
    delete (Object.prototype as Record<string, unknown>).code;
    delete (Object.prototype as Record<string, unknown>).details;
  });

  it('rejects inherited and accessor sourceToken fields; own data passes', () => {
    Object.defineProperty(Object.prototype, 'changesetId', {
      value: 'polluted-changeset',
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, 'journalSeq', {
      value: 999,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, 'sessionId', {
      value: 'polluted-session',
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, 'branchId', {
      value: 'polluted-branch',
      configurable: true,
      writable: true,
    });

    expectCode(() => parseSnapshotToken({}), 'query/invalid-snapshot');
    const partialTokens: Array<[Record<string, unknown>, string]> = [
      [{ journalSeq: 1, sessionId: 's', branchId: 'b' }, 'query/invalid-snapshot'],
      [{ changesetId: 'cs', sessionId: 's', branchId: 'b' }, 'query/invalid-range'],
      [{ changesetId: 'cs', journalSeq: 1, branchId: 'b' }, 'query/invalid-snapshot'],
      [{ changesetId: 'cs', journalSeq: 1, sessionId: 's' }, 'query/invalid-snapshot'],
    ];
    for (const [partial, code] of partialTokens) {
      expectCode(() => parseSnapshotToken(partial), code);
    }

    const accessorToken = {
      journalSeq: 1,
      sessionId: 'session-1',
      branchId: 'branch-1',
    };
    Object.defineProperty(accessorToken, 'changesetId', {
      get: () => 'cs-1',
      enumerable: true,
      configurable: true,
    });
    expectCode(() => parseSnapshotToken(accessorToken), 'query/invalid-query');

    expect(
      parseSnapshotToken({
        changesetId: 'cs-1',
        journalSeq: 1,
        sessionId: 'session-1',
        branchId: 'branch-1',
      }),
    ).toEqual({
      changesetId: 'cs-1',
      journalSeq: 1,
      sessionId: 'session-1',
      branchId: 'branch-1',
    });
  });

  it('rejects inherited/accessor diagnostic fields; own data passes', () => {
    Object.defineProperty(Object.prototype, 'code', {
      value: 'polluted-code',
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, 'details', {
      value: { polluted: true },
      configurable: true,
      writable: true,
    });
    expectCode(() => parseQueryDiagnostic({}), 'query/invalid-diagnostic');

    const accessorDiagnostic: Record<string, unknown> = {};
    Object.defineProperty(accessorDiagnostic, 'code', {
      get: () => 'own-code',
      enumerable: true,
      configurable: true,
    });
    expectCode(() => parseQueryDiagnostic(accessorDiagnostic), 'query/invalid-query');

    expect(parseQueryDiagnostic({ code: 'own-code' })).toEqual({ code: 'own-code' });
    expect(
      parseQueryDiagnostic({ code: 'own-code', details: { own: 1 } }),
    ).toEqual({ code: 'own-code', details: { own: 1 } });
  });

  it('rejects accessor values nested in diagnostic details without invoking getters', () => {
    let getterCalls = 0;
    const accessorValue: Record<string, unknown> = {};
    Object.defineProperty(accessorValue, 'secret', {
      get: () => {
        getterCalls += 1;
        return 'leaked';
      },
      enumerable: true,
      configurable: true,
    });
    expectCode(
      () => parseQueryDiagnostic({ code: 'diag', details: { nested: { inner: accessorValue } } }),
      'query/invalid-diagnostic',
    );
    expect(getterCalls).toBe(0);

    const accessorArray: unknown[] = [];
    Object.defineProperty(accessorArray, 0, {
      get: () => {
        getterCalls += 1;
        return 'leaked';
      },
      enumerable: true,
      configurable: true,
    });
    expectCode(
      () => parseQueryDiagnostic({ code: 'diag', details: { list: accessorArray } }),
      'query/invalid-diagnostic',
    );
    expect(getterCalls).toBe(0);

    const sparseArray: unknown[] = [];
    sparseArray.length = 1;
    expectCode(
      () => parseQueryDiagnostic({ code: 'diag', details: { sparse: sparseArray } }),
      'query/invalid-diagnostic',
    );

    const details = { nested: { inner: [1, 'two', true] }, list: [null] };
    const parsed = parseQueryDiagnostic({ code: 'diag', details });
    expect(parsed).toEqual({ code: 'diag', details });
    // Nested details are null-prototype own-data copies, not caller objects.
    expect(Object.getPrototypeOf(parsed.details)).toBeNull();
    expect(Object.getPrototypeOf(parsed.details?.nested)).toBeNull();
    expect(parsed.details?.nested).not.toBe(details.nested);
  });
});

describe('QuerySpec strict parsing', () => {
  const specs: Array<[string, QuerySpec]> = [
    ['entity', q({
      version: 1, nodeId: 'n-entity', kind: 'entity', entity: 'face',
      where: { bodyKind: 'solid', geometry: 'planar', construction: false },
      within: literal('n-within', [faceRef()]),
    })],
    ['createdBy', q({ version: 1, nodeId: 'n-created', kind: 'createdBy', geometryOpId: 'op-1', entity: 'face' })],
    ['modifiedBy', q({ version: 1, nodeId: 'n-modified', kind: 'modifiedBy', geometryOpId: 'op-1', entity: 'edge' })],
    ['splitBy', q({
      version: 1, nodeId: 'n-split', kind: 'splitBy', geometryOpId: 'op-1',
      side: 'front', entity: 'face', toolId: 'op-tool',
    })],
    ['ownerBody', q({ version: 1, nodeId: 'n-owner', kind: 'ownerBody', of: literal('n-owner-child') })],
    ['adjacent', q({
      version: 1, nodeId: 'n-adjacent', kind: 'adjacent',
      of: literal('n-adjacent-child'), relation: 'edgesOfFaces', entity: 'edge', sameBody: true,
    })],
    ['tangent', q({
      version: 1, nodeId: 'n-tangent', kind: 'tangent',
      of: literal('n-tangent-child'), entity: 'face', continuity: 'G2', tolerance: 1e-6,
    })],
    ['convexity', q({
      version: 1, nodeId: 'n-convexity', kind: 'convexity',
      of: literal('n-convexity-child'), value: 'convex',
    })],
    ['pattern', q({
      version: 1, nodeId: 'n-pattern', kind: 'pattern',
      seed: literal('n-pattern-seed'), patternOpId: 'op-pattern',
      instanceNames: ['instance-1', 'instance-2'], includeSeed: true,
    })],
    ['propagate', q({
      version: 1, nodeId: 'n-propagate', kind: 'propagate',
      seed: literal('n-propagate-seed'),
      rule: { operator: 'tangent', domain: 'face', continuity: 'G1', tolerance: 1e-5 },
    })],
    ['upstreamFeature', q({
      version: 1, nodeId: 'n-upstream', kind: 'upstreamFeature',
      featureId: 'feature-1', portId: 'main', entity: 'face', provenance: 'all',
    })],
    ['variable', q({ version: 1, nodeId: 'n-variable', kind: 'variable', name: 'SelectedFaces' })],
    ['trackThroughMerge', q({
      version: 1, nodeId: 'n-track', kind: 'trackThroughMerge',
      mergeOpId: 'op-merge', source: literal('n-track-source'),
    })],
    ['union', q({
      version: 1, nodeId: 'n-union', kind: 'union',
      operands: [literal('n-union-a', [faceRef('a')]), literal('n-union-b', [faceRef('b')])],
    })],
    ['intersect', q({
      version: 1, nodeId: 'n-intersect', kind: 'intersect',
      operands: [literal('n-intersect-a', [faceRef('a')]), literal('n-intersect-b', [faceRef('a')])],
    })],
    ['subtract', q({
      version: 1, nodeId: 'n-subtract', kind: 'subtract',
      left: literal('n-subtract-left', [faceRef('a')]),
      right: literal('n-subtract-right', [faceRef('b')]),
    })],
    ['literal', literal('n-all-refs', allRefKinds())],
  ];

  it('accepts every query kind and produces stable hashes', () => {
    expect(specs.map(([name]) => name)).toHaveLength(17);
    for (const [, spec] of specs) {
      const parsed = parseQuerySpec(spec);
      expect(parsed.version).toBe(1);
      expect(typeof parsed.nodeId).toBe('string');
      expect(queryHashFor(spec)).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(parseQuerySpec(specs[specs.length - 1][1]).kind).toBe('literal');
  });

  it('round-trips every persistent ref kind', () => {
    const parsed = parseQuerySpec(literal('n-refs', allRefKinds()));
    expect(parsed.kind).toBe('literal');
    if (parsed.kind !== 'literal') throw new Error('unreachable');
    expect(parsed.refs.map((ref) => ref.kind)).toEqual([
      'body', 'face', 'edge', 'vertex', 'plane', 'curve', 'surface',
      'mateConnector', 'region', 'part', 'feature', 'sketch', 'sketchEntity', 'sketchVertex',
    ]);
  });

  it('rejects unknown keys at root and nested nodes', () => {
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-root', kind: 'literal', refs: [], extra: true,
    })), 'query/unknown-key');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-parent', kind: 'ownerBody',
      of: { version: 1, nodeId: 'n-child', kind: 'literal', refs: [], extra: true },
    })), 'query/unknown-key');
  });

  it('rejects unknown kind, high version and missing nodeId', () => {
    expectCode(() => parseQuerySpec(q({ version: 1, nodeId: 'n-x', kind: 'bogus' })), 'query/unknown-kind');
    expectCode(() => parseQuerySpec(q({ version: 2, nodeId: 'n-x', kind: 'literal', refs: [] })), 'query/high-version');
    expectCode(() => parseQuerySpec(q({ version: 1, kind: 'literal', refs: [] })), 'query/missing-node-id');
    expectCode(() => parseQuerySpec(q({ version: 1, nodeId: '', kind: 'literal', refs: [] })), 'query/invalid-query');
  });

  it('rejects duplicate nodeIds in a tree', () => {
    const duplicate = q({
      version: 1, nodeId: 'same', kind: 'union',
      operands: [literal('same'), literal('different')],
    });
    expectCode(() => describeQuerySpec(duplicate), 'query/duplicate-node-id');
    expectCode(() => queryHashFor(duplicate), 'query/duplicate-node-id');
    expectCode(() => assertUniqueQueryNodeIds(duplicate), 'query/duplicate-node-id');
  });

  it('rejects field-level violations', () => {
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-split', kind: 'splitBy', geometryOpId: 'op', side: 'left',
    })), 'query/invalid-split-side');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-pattern', kind: 'pattern', seed: literal('n-seed'),
      instanceNames: ['dup', 'dup'], includeSeed: true,
    })), 'query/invalid-pattern-names');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-pattern', kind: 'pattern', seed: literal('n-seed'), includeSeed: 'yes',
    })), 'query/invalid-query');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-variable', kind: 'variable', name: 'not a name',
    })), 'query/invalid-variable-name');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-union', kind: 'union', operands: [literal('n-only')],
    })), 'query/invalid-query');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-entity', kind: 'entity', entity: 'face', where: { material: 'steel' },
    })), 'query/unknown-key');
  });

  it('rejects sparse arrays and non-plain containers across the full query tree', () => {
    const sparseRefs: unknown[] = [];
    sparseRefs[1] = faceRef();
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-literal', kind: 'literal', refs: sparseRefs,
    })), 'query/invalid-query');

    const sparseOperands: unknown[] = [];
    sparseOperands[1] = literal('n-operand');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-union', kind: 'union', operands: sparseOperands,
    })), 'query/invalid-query');

    const sparseFilters: unknown[] = [];
    sparseFilters[1] = { kind: 'entity', allow: ['face'] };
    expectCode(() => parseSelectionSpec({
      filters: sparseFilters,
      min: 1,
      max: 1,
      mode: 'toggle',
      ordered: false,
    }), 'query/invalid-query');

    const sparsePropagation: unknown[] = [];
    sparsePropagation[1] = { operator: 'loop', domain: 'edge', chain: 'connected' };
    expectCode(() => parseSelectionSpec({
      filters: [],
      min: 0,
      max: null,
      mode: 'toggle',
      ordered: false,
      propagation: sparsePropagation,
    }), 'query/invalid-query');

    // Date/Map/class are not plain records: they must not parse as `{}` where
    // `{}` silently widens an entity predicate.
    class QueryBag {
      public depth = 1;
    }
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-entity', kind: 'entity', entity: 'face', where: new Date(),
    })), 'query/invalid-query');
    expectCode(() => parseQuerySpec(q({
      version: 1, nodeId: 'n-entity', kind: 'entity', entity: 'face', where: new QueryBag(),
    })), 'query/invalid-query');
    expectCode(() => parseSelectionSpec(new Map() as never), 'query/invalid-query');
    expectCode(() => parseSelectionInput({
      scope,
      spec: { filters: [], min: 0, max: null, mode: 'toggle', ordered: false },
      query: new Date() as never,
    }), 'query/invalid-query');
  });

  it('rejects legacy storage/index identity and numeric local ids', () => {
    const forbidden: Array<Record<string, unknown>> = [
      { kind: 'body', scope, id: 'body-1', bodyKey: 'ec-instance' },
      { kind: 'body', scope, id: 'body-1', ecInstanceId: 42 },
      { kind: 'face', scope, bodyId: 'body-1', id: 'face-1', regionIndex: 3 },
      { kind: 'face', scope, bodyId: 'body-1', id: 42 },
      { kind: 'face', scope, bodyId: 'body-1', id: 'face-1', cacheId: 'cache-9' },
    ];
    for (const ref of forbidden) {
      expectCode(() => parseQueryPersistentRef(ref), 'query/invalid-ref');
    }
    expectCode(() => parseQueryPersistentRef({ kind: 'body', scope }), 'query/invalid-ref');
    expectCode(() => parseQueryPersistentRef({
      kind: 'face', bodyId: 'body-1', id: 'face-1',
      scope: { documentId: 'doc', workspaceId: 'ws', configContextId: 'cfg' },
    }), 'query/unpinned-ref');
  });

  it('requires a canonical decimal wire outputRevision on feature refs (F-01)', () => {
    const base = { kind: 'feature', scope, featureId: 'feature-1', portId: 'main' };
    for (const outputRevision of ['1', String(OUTPUT_REVISION_MAX)]) {
      expect(parseQueryPersistentRef({ ...base, outputRevision })).toMatchObject({ outputRevision });
    }
    for (const outputRevision of [
      '0', '01', '1.0', '1e3', '+1', '-1', ' 1 ', 'head', 'latest', '',
      String(OUTPUT_REVISION_MAX + 1), String(2 ** 53),
      // A JSON number is the canonical boundary form, never the query wire
      // form; even an in-range number must be rejected here.
      1, 3, OUTPUT_REVISION_MAX,
    ]) {
      expectCode(
        () => parseQueryPersistentRef({ ...base, outputRevision }),
        'query/invalid-ref',
      );
    }
  });

  it('uses the unified opaque-ID rule for refs, scopes and upstream features', () => {
    const invalidIds = ['42', '-1', '0x1f', '1e3', ' ', ' x ', '__proto__', 'constructor', 'prototype'];

    for (const id of invalidIds) {
      expectCode(() => parseQueryPersistentRef({ kind: 'body', scope, id }), 'query/invalid-ref');
      expectCode(
        () => parseQueryPersistentRef({ kind: 'face', scope, bodyId: 'body-1', id }),
        'query/invalid-ref',
      );
      expectCode(
        () => parseQueryPersistentRef({ kind: 'feature', scope, featureId: id }),
        'query/invalid-ref',
      );
      expectCode(
        () => parseQueryPersistentRef({ kind: 'region', scope, sketchId: 'sketch-1', regionId: id }),
        'query/invalid-ref',
      );
      expectCode(
        () => parseQueryRefScope({ ...scope, documentId: id }, 'scope'),
        'query/invalid-ref',
      );
      expectCode(
        () => parseQueryRefScope({ ...scope, workspaceId: id }, 'scope'),
        'query/invalid-ref',
      );
      expectCode(
        () => parseQueryRefScope({ ...scope, configContextId: id }, 'scope'),
        'query/invalid-ref',
      );
      expectCode(() => parseQuerySpec(q({
        version: 1, nodeId: 'n-upstream', kind: 'upstreamFeature', featureId: id,
      })), 'query/invalid-ref');
    }

    // Existing registry-style opaque ids remain valid, including hex-looking
    // UUIDs and prefixed/compound names.
    for (const id of ['body-1', 'lbid_body_1', '9f0f6d8e-3c22-4a4a-9f8e-2b5a0d1c7e44', 'feature_1e3']) {
      expect(parseQueryPersistentRef({ kind: 'body', scope, id })).toMatchObject({ id });
    }
    expect(parseQueryPersistentRef({
      kind: 'feature', scope, featureId: 'lbid_feature_instance_1',
    })).toMatchObject({ featureId: 'lbid_feature_instance_1' });
  });
});

describe('nodeId stability and canonical paths', () => {
  it('derives deterministic paths without using them as identity', () => {
    const spec = q({
      version: 1, nodeId: 'root',
      kind: 'union',
      operands: [
        literal('operand-a', [faceRef('a')]),
        q({
          version: 1, nodeId: 'operand-b', kind: 'entity', entity: 'edge',
          within: literal('operand-b-within', [faceRef('b')]),
        }),
      ],
    });
    const nodes = describeQuerySpec(spec);
    expect(nodes.map((node) => [node.nodeId, node.path, node.kind])).toEqual([
      ['root', 'root', 'union'],
      ['operand-a', 'root/literal[0]', 'literal'],
      ['operand-b', 'root/entity[1]', 'entity'],
      ['operand-b-within', 'root/entity[1]/literal[0]', 'literal'],
    ]);
    expect(nodes[0].queryHash).toBe(queryHashFor(spec));
  });

  it('keeps nodeId stable across reorder while path/hash change', () => {
    const first = literal('node-a', [faceRef('a')]);
    const second = literal('node-b', [faceRef('b')]);
    const before = q({ version: 1, nodeId: 'root', kind: 'union', operands: [first, second] });
    const after = q({ version: 1, nodeId: 'root', kind: 'union', operands: [second, first] });

    const beforeNodes = describeQuerySpec(before);
    const afterNodes = describeQuerySpec(after);
    expect(beforeNodes.map((node) => node.nodeId).sort()).toEqual(afterNodes.map((node) => node.nodeId).sort());
    expect(queryHashFor(before)).not.toBe(queryHashFor(after));

    const beforeA = beforeNodes.find((node) => node.nodeId === 'node-a');
    const afterA = afterNodes.find((node) => node.nodeId === 'node-a');
    expect(beforeA?.path).toBe('root/literal[0]');
    expect(afterA?.path).toBe('root/literal[1]');
  });

  it('preserves nodeIds and hashes through JSON serialization', () => {
    const spec = q({
      version: 1, nodeId: 'root', kind: 'subtract',
      left: literal('left', [faceRef('a')]),
      right: literal('right', [faceRef('b')]),
    });
    const revived = JSON.parse(JSON.stringify(spec)) as QuerySpec;
    expect(queryHashFor(revived)).toBe(queryHashFor(spec));
    expect(describeQuerySpec(revived).map((node) => node.nodeId)).toEqual(describeQuerySpec(spec).map((node) => node.nodeId));
  });
});

describe('resolved anchor bindings', () => {
  const buildAnchored = () => {
    const root = q({
      version: 1, nodeId: 'root', kind: 'union',
      operands: [anchorLiteral('anchor-a', 'face-a'), anchorLiteral('anchor-b', 'face-b')],
    });
    const nodes = describeQuerySpec(root);
    const anchors = nodes.filter((node) => node.anchor === 'MS');
    return { root, anchors };
  };

  const bind = (nodeId: string, queryHash: string, refs: unknown[]): ResolvedAnchorBinding =>
    ({ nodeId, queryHash, refs: refs as ResolvedAnchorBinding['refs'], diagnostics: [] });

  it('requires exactly one correct binding per anchor node', () => {
    const { root, anchors } = buildAnchored();
    const bindings = anchors.map((node, index) =>
      bind(node.nodeId, node.queryHash, [faceRef(`face-${index}`)]));
    const result = validateResolvedAnchorBindings(root, bindings);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bindings).toHaveLength(2);
    expect(result.resolutionDigest).toMatch(/^[0-9a-f]{64}$/);

    const reversed = validateResolvedAnchorBindings(root, [...bindings].reverse());
    expect(reversed.ok).toBe(true);
    if (!reversed.ok) return;
    expect(reversed.resolutionDigest).toBe(result.resolutionDigest);
  });

  it('fails closed on missing, duplicate, mismatched and non-anchor bindings', () => {
    const { root, anchors } = buildAnchored();
    const missing = validateResolvedAnchorBindings(root, [
      bind(anchors[0].nodeId, anchors[0].queryHash, [faceRef('a')]),
    ]);
    expect(missing.ok).toBe(false);
    const missingFailure = missing as AnchorBindingFailure;
    expect(missingFailure.status).toBe('stale');
    expect(missingFailure.diagnostics[0].code).toBe('query/missing-anchor-binding');

    const duplicate = validateResolvedAnchorBindings(root, [
      bind(anchors[0].nodeId, anchors[0].queryHash, [faceRef('a')]),
      bind(anchors[0].nodeId, anchors[0].queryHash, [faceRef('b')]),
    ]);
    expect(duplicate.ok).toBe(false);
    const duplicateFailure = duplicate as AnchorBindingFailure;
    expect(duplicateFailure.status).toBe('ambiguous');
    expect(duplicateFailure.diagnostics[0].code).toBe('query/duplicate-anchor-binding');

    const mismatched = validateResolvedAnchorBindings(root, [
      bind(anchors[0].nodeId, '0'.repeat(64), [faceRef('a')]),
      bind(anchors[1].nodeId, anchors[1].queryHash, [faceRef('b')]),
    ]);
    expect(mismatched.ok).toBe(false);
    const mismatchedFailure = mismatched as AnchorBindingFailure;
    expect(mismatchedFailure.status).toBe('stale');
    expect(mismatchedFailure.diagnostics[0].code).toBe('query/anchor-query-hash-mismatch');

    const nonAnchor = validateResolvedAnchorBindings(root, [
      bind('root', describeQuerySpec(root)[0].queryHash, []),
    ]);
    expect(nonAnchor.ok).toBe(false);
    const nonAnchorFailure = nonAnchor as AnchorBindingFailure;
    expect(nonAnchorFailure.status).toBe('unsupported');
    expect(nonAnchorFailure.diagnostics[0].code).toBe('query/invalid-anchor');
  });

  it('canonicalizes binding/diagnostic order but preserves ref order', () => {
    const { root, anchors } = buildAnchored();
    const first = {
      ...bind(anchors[0].nodeId, anchors[0].queryHash, [faceRef('a'), faceRef('b')]),
      diagnostics: [{ code: 'zzz' }, { code: 'aaa' }],
    };
    const second = {
      ...bind(anchors[1].nodeId, anchors[1].queryHash, [faceRef('c')]),
      diagnostics: [{ code: 'mmm' }],
    };
    const hashes = describeQuerySpec(root).map((node) => node.queryHash);
    const left = computeQueryResolutionDigest(hashes, [first, second]);
    const right = computeQueryResolutionDigest([...hashes].reverse(), [
      { ...second, diagnostics: [...second.diagnostics].reverse() },
      { ...first, diagnostics: [...first.diagnostics].reverse() },
    ]);
    expect(left).toBe(right);

    const reversedRefs = computeQueryResolutionDigest(hashes, [
      { ...first, refs: [faceRef('b'), faceRef('a')] },
      second,
    ]);
    expect(reversedRefs).not.toBe(left);
  });
});

describe('SelectionSpec and SelectionInput', () => {
  const validSpec: SelectionSpec = {
    filters: [
      { kind: 'entity', allow: ['face', 'edge'] },
      { kind: 'bodyKind', allow: ['solid'] },
      { kind: 'region', sketchId: 'sketch-1' },
    ],
    min: 1,
    max: 5,
    mode: 'toggle',
    ordered: false,
    propagation: [{ operator: 'loop', domain: 'edge', chain: 'connected' }],
  };

  it('parses valid filters/min/max/mode/ordered/propagation', () => {
    const parsed = parseSelectionSpec(validSpec);
    expect(parsed.filters).toHaveLength(3);
    expect(parsed.min).toBe(1);
    expect(parsed.max).toBe(5);
    expect(parsed.mode).toBe('toggle');
    expect(parsed.propagation?.[0].operator).toBe('loop');
  });

  it('rejects unknown keys, invalid ranges and modes', () => {
    expectCode(() => parseSelectionSpec({
      ...validSpec,
      filters: [{ kind: 'entity', allow: ['face'], extra: true }],
    }), 'query/unknown-key');
    expectCode(() => parseSelectionSpec({ ...validSpec, min: -1 }), 'query/invalid-range');
    expectCode(() => parseSelectionSpec({ ...validSpec, min: 4, max: 2 }), 'query/invalid-range');
    expectCode(() => parseSelectionSpec({ ...validSpec, mode: 'lasso' }), 'query/invalid-selection');
    expectCode(() => parseSelectionSpec({
      ...validSpec,
      propagation: [{ operator: 'loop', domain: 'face', chain: 'connected' }],
    }), 'query/invalid-propagation');
  });

  it('accepts compiled refs only when the queryHash/config match the persisted intent', () => {
    const query = literal('n-selection-query');
    const sourceToken = { changesetId: 'cs-1', journalSeq: 12, sessionId: 'session-1', branchId: 'branch-1' };
    const compiled = {
      queryHash: queryHashFor(query),
      sourceToken,
      configContextId: scope.configContextId,
      refs: [faceRef()],
      resolutionDigest: 'digest-1',
      resolverVersion: 'resolver-v1',
    };
    const parsed = parseSelectionInput({ scope, spec: validSpec, query, compiled });
    expect(parsed.compiled?.resolverVersion).toBe('resolver-v1');

    expectCode(() => parseSelectionInput({
      scope,
      spec: validSpec,
      query,
      compiled: { ...compiled, queryHash: 'f'.repeat(64) },
    }), 'query/stale-compiled-query');

    expectCode(() => parseSelectionInput({
      scope,
      spec: validSpec,
      query,
      compiled: { ...compiled, configContextId: 'other-config' },
    }), 'query/invalid-compiled-query');

    expectCode(() => parseSelectionInput({
      scope,
      spec: validSpec,
      query,
      compiled: { ...compiled, refs: [{ kind: 'body', scope: { ...scope, versionId: '' }, id: 'body-1' }] },
    }), 'query/unpinned-ref');
  });
});

describe('ordered, boundary and pattern seed selection', () => {
  it('keeps named ordered groups and rejects flattening/consumer sorting', () => {
    const groups = {
      profiles: [literal('profile-1'), literal('profile-2')],
      guides: [literal('guide-1')],
    };
    expect(validateOrderedSelectionGroups(groups).ok).toBe(true);
    expect(validateOrderedSelectionGroups([literal('flat-1')]).ok).toBe(false);
    expect(validateOrderedSelectionGroups({ profiles: [literal('p')] }, { requiredRoles: ['profiles', 'guides'] }).ok).toBe(false);
    expect(validateOrderedSelectionGroups(groups, { consumerSort: 'canonical' }).ok).toBe(false);
    expect(validateOrderedSelectionGroups({ profiles: [{ bad: true }] }).ok).toBe(false);

    const sparseProfiles: unknown[] = [];
    sparseProfiles[1] = literal('profile-1');
    expect(validateOrderedSelectionGroups({ profiles: sparseProfiles }).ok).toBe(false);
  });

  it('requires separate U and V boundary groups', () => {
    const groups = {
      U: [literal('u-1'), literal('u-2')],
      V: [literal('v-1')],
    };
    expect(validateBoundarySelectionGroups(groups).ok).toBe(true);
    expect(validateBoundarySelectionGroups({ U: [literal('u-1')] }).ok).toBe(false);
    expect(validateBoundarySelectionGroups({ ...groups, W: [literal('w-1')] }).ok).toBe(false);
    expect(validateBoundarySelectionGroups([literal('flattened')]).ok).toBe(false);
  });

  it('keeps pattern seeds first and instanceNames distinct', () => {
    const selection = {
      seeds: [literal('seed-1'), literal('seed-2')],
      instanceNames: ['1', '2', '3'],
      includeSeed: true,
      patternOpId: 'pattern-op',
    };
    expect(validatePatternSeedSelection(selection).ok).toBe(true);
    expect(validatePatternSeedSelection({ ...selection, seeds: [] }).ok).toBe(false);
    expect(validatePatternSeedSelection({ ...selection, instanceNames: ['dup', 'dup'] }).ok).toBe(false);
    expect(validatePatternSeedSelection({ seeds: [literal('seed')], instanceNames: ['1'] }).ok).toBe(false);
  });

  it('reorder is a complete permutation and never changes nodeId/ref', () => {
    const queries = [literal('p1', [faceRef('a')]), literal('p2', [faceRef('b')]), literal('p3', [faceRef('c')])];
    const reordered = reorderOrderedSelection(queries, [2, 0, 1]);
    expect(reordered.map((item) => item.nodeId)).toEqual(['p3', 'p1', 'p2']);
    if (reordered[0].kind !== 'literal' || reordered[1].kind !== 'literal') throw new Error('unreachable');
    expect(reordered[0].refs).toEqual([faceRef('c')]);
    expect(reordered[1].refs).toEqual([faceRef('a')]);
    expectCode(() => reorderOrderedSelection(queries, [0, 0, 1]), 'query/invalid-reorder');
    expectCode(() => reorderOrderedSelection(queries, [0, 1]), 'query/invalid-reorder');
  });
});

describe('resolution states and fail-closed consumption', () => {
  const evaluation = (
    resolution: QueryEvaluation['resolution'],
    count: number,
    min: number,
    max: number | null,
  ): QueryEvaluation => ({
    resolution,
    cardinality: cardinalityFor(count, min, max),
    resolutionDigest: 'digest',
  });

  it('computes cardinality codes', () => {
    expect(cardinalityFor(2, 1, 3)).toEqual({ count: 2, min: 1, max: 3, ok: true });
    expect(cardinalityFor(0, 1, 3).code).toBe('tooFew');
    expect(cardinalityFor(4, 1, 3).code).toBe('tooMany');
    expectCode(() => cardinalityFor(1, 3, 2), 'query/invalid-range');
  });

  it('only resolved + cardinality.ok is consumable', () => {
    const resolved = evaluation({ status: 'resolved', refs: [faceRef()], diagnostics: [] }, 1, 1, 1);
    expect(isConsumableQueryResolution(resolved)).toBe(true);

    expect(isConsumableQueryResolution(evaluation(
      { status: 'resolved', refs: [], diagnostics: [] }, 0, 1, 1,
    ))).toBe(false);
    expect(isConsumableQueryResolution(evaluation(
      { status: 'stale', reason: 'missing', diagnostics: [] }, 0, 0, 1,
    ))).toBe(false);
    expect(isConsumableQueryResolution(evaluation(
      { status: 'ambiguous', reason: 'multipleMatches', diagnostics: [] }, 2, 1, 1,
    ))).toBe(false);
    expect(isConsumableQueryResolution(evaluation(
      { status: 'unsupported', reason: 'noCapability', diagnostics: [] }, 1, 1, 1,
    ))).toBe(false);
  });
});

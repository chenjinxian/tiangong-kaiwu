/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the per-feature ParamsEnvelope and the FeatureOp ->
 * FeatureInstance projection (Phase 0 T1-B). Pure unit tests only: no RPC,
 * backend, BIS, kernel, clock or randomness.
 */

import { describe, expect, it } from 'vitest';
import type { FeatureInstanceId } from './identity.js';
import type { RowId } from './history-contract.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包级导出面不再暴露无校验原语
import * as packageRoot from '../index.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证 modeling 子入口不再暴露无校验原语
import * as modelingEntry from './index.js';
import {
  adoptLegacyBareParamsDigest,
  buildParamsEnvelope,
  computeParamsDigest,
  type FeatureOpProjectionContext,
  isParamsDigest,
  PARAMS_DIGEST_PATTERN,
  PARAMS_ENVELOPE_VERSION,
  type ParamsEnvelope,
  ParamsEnvelopeError,
  parseParamsDigest,
  parseParamsEnvelope,
  projectFeatureOp,
  validateParamsDigest,
  validateParamsEnvelope,
  validateParamsEnvelopeForWrite,
} from './params-envelope.js';

const fid = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const rid = (value: string): RowId => value as RowId;

const selectionInput = {
  scope: {
    documentId: 'doc-1',
    workspaceId: 'workspace-1',
    versionId: 'changeset-1',
    configContextId: 'default',
  },
  spec: {
    filters: [{ kind: 'entity', allow: ['face'] }],
    min: 1,
    max: 1,
    mode: 'toggle',
    ordered: false,
  },
  query: { version: 1, nodeId: 'query-1', kind: 'literal', refs: [] },
} as const;

function context(overrides: Partial<FeatureOpProjectionContext> = {}): FeatureOpProjectionContext {
  return {
    paramsVersion: 2,
    unknownKeyPolicy: 'passthrough',
    featureInstanceId: fid('lbid_feature_instance_1'),
    interfaceId: 'luban.extrude',
    definitionVersion: 1,
    featureType: 'extrude',
    name: 'Extrude 1',
    rowId: rid('row-1'),
    historyPosition: 1,
    queries: {},
    ...overrides,
  };
}

describe('ParamsEnvelope (per-feature v2 params fact)', () => {
  it('builds a canonical digest independent of object key order', () => {
    const left = buildParamsEnvelope({ depth: 10, operation: 'add', nested: { b: 2, a: 1 } });
    const right = buildParamsEnvelope({ nested: { a: 1, b: 2 }, operation: 'add', depth: 10 });
    expect(PARAMS_ENVELOPE_VERSION).toBe(2);
    expect(left).toEqual(right);
    expect(left.paramsVersion).toBe(2);
    expect(left.unknownKeyPolicy).toBe('passthrough');
    expect(left.paramsDigest).toBe(computeParamsDigest(left.params));
    expect(parseParamsEnvelope(left)).toEqual(left);
    expect(validateParamsEnvelopeForWrite(left).ok).toBe(true);
  });

  it('rejects digest mismatch, legacy/unsupported versions and unknown envelope keys', () => {
    const envelope = buildParamsEnvelope({ depth: 10 });
    const tampered: ParamsEnvelope = {
      ...envelope,
      params: { depth: 11 },
    };
    const mismatch = validateParamsEnvelope(tampered);
    expect(mismatch.ok).toBe(false);
    expect(mismatch.code).toBe('params-envelope/digest-mismatch');

    const legacy = validateParamsEnvelope({ paramsVersion: 1, params: {}, paramsDigest: computeParamsDigest({}), unknownKeyPolicy: 'passthrough' });
    expect(legacy.code).toBe('params-envelope/legacy-not-envelope');

    const future = validateParamsEnvelope({ ...envelope, paramsVersion: 3 });
    expect(future.code).toBe('params-envelope/unsupported-version');

    const unknown = validateParamsEnvelope({ ...envelope, paramsVersion: 2, extra: true });
    expect(unknown.code).toBe('params-envelope/unknown-key');
  });

  it('read accepts unknownKeyPolicy=reject but a v2 write must passthrough', () => {
    const envelope = buildParamsEnvelope({ depth: 10 }, { unknownKeyPolicy: 'reject' });
    expect(validateParamsEnvelope(envelope).ok).toBe(true);
    const write = validateParamsEnvelopeForWrite(envelope);
    expect(write.ok).toBe(false);
    expect(write.code).toBe('params-envelope/unknown-key-policy');
  });

  it('rejects non-JSON params and does not silently drop values', () => {
    expect(() => buildParamsEnvelope({ depth: Number.POSITIVE_INFINITY })).toThrow(ParamsEnvelopeError);
    expect(() => buildParamsEnvelope({ nested: [1, undefined] as never })).toThrow(ParamsEnvelopeError);
    expect(() => buildParamsEnvelope({ when: new Date() })).toThrow(ParamsEnvelopeError);
    expect(() => buildParamsEnvelope({ map: new Map([['depth', 1]]) })).toThrow(ParamsEnvelopeError);
    expect(() => buildParamsEnvelope({ nested: { when: new Date() } })).toThrow(ParamsEnvelopeError);

    // Sparse holes are not canonical JSON and must not become `null` in the
    // digest through Array.prototype.map / JSON.stringify.
    const sparse: unknown[] = [];
    sparse[1] = 'value';
    expect(() => buildParamsEnvelope({ list: sparse })).toThrow(ParamsEnvelopeError);
  });

  it('rejects authored Any ParamValue kinds on write, read and projection', () => {
    for (const kind of ['any', 'any-readonly']) {
      for (const badParams of [
        { top: { kind } },
        { nested: [{ kind, value: 1 }] },
      ]) {
        let thrown: unknown;
        try {
          buildParamsEnvelope(badParams);
        } catch (error) {
          thrown = error;
        }
        expect(thrown).toBeInstanceOf(ParamsEnvelopeError);
        if (thrown instanceof ParamsEnvelopeError) {
          expect(thrown.code).toBe('params-envelope/authored-any');
          expect(thrown.path).toContain('.kind');
        }

        const result = projectFeatureOp(
          { kind: 'insertFeature', featureType: 'extrude', params: badParams },
          context(),
        );
        expect(result.ok).toBe(false);
        expect(result.code).toBe('params-envelope/authored-any');
        expect(result.projection).toBeUndefined();
      }
    }

    const update = projectFeatureOp(
      { kind: 'updateParams', featureId: 'legacy-feature-7', params: { nested: { kind: 'any-readonly' } } },
      context({ legacyFeatureId: 'legacy-feature-7' }),
    );
    expect(update.ok).toBe(false);
    expect(update.code).toBe('params-envelope/authored-any');
    expect(update.projection).toBeUndefined();

    // Forged envelopes are rejected on read even with a self-consistent digest.
    const forgedParams = { nested: [{ kind: 'any' }] };
    const forged = {
      paramsVersion: 2,
      params: forgedParams,
      paramsDigest: computeParamsDigest(forgedParams),
      unknownKeyPolicy: 'passthrough',
    };
    expect(validateParamsEnvelope(forged).code).toBe('params-envelope/authored-any');

    // The check is specific to authored Any kinds; ordinary ParamValue/passthrough
    // shapes remain passthrough.
    expect(buildParamsEnvelope({ p: { kind: 'string', value: 'x' } }).paramsVersion).toBe(2);
    expect(buildParamsEnvelope({ feature: { kind: 'extrude' } }).paramsVersion).toBe(2);
  });

  it('top-level params is a field map, not a ParamValue: a field named kind with "any" passes (B1-PARAMS-FIX2 P2-1)', () => {
    for (const literal of ['any', 'any-readonly']) {
      const params = { kind: literal, depth: 10 };
      const envelope = buildParamsEnvelope(params);
      expect(envelope.paramsVersion).toBe(2);
      expect(envelope.params).toEqual(params);
      expect(parseParamsEnvelope(envelope)).toEqual(envelope);

      // A forged envelope with the same top-level field stays readable.
      const forged = {
        paramsVersion: 2,
        params,
        paramsDigest: computeParamsDigest(params),
        unknownKeyPolicy: 'passthrough',
      };
      const checked = validateParamsEnvelope(forged);
      expect(checked.ok).toBe(true);
    }

    // Nested values are still scanned recursively: a real authored Any
    // ParamValue shape fails closed at any depth.
    for (const badParams of [
      { feature: { kind: 'any' } },
      { list: [{ kind: 'any-readonly' }] },
      { list: [{ nested: { kind: 'any' } }] },
    ]) {
      expect(() => buildParamsEnvelope(badParams)).toThrow(ParamsEnvelopeError);
      const forged = {
        paramsVersion: 2,
        params: badParams,
        paramsDigest: computeParamsDigest(badParams),
        unknownKeyPolicy: 'passthrough',
      };
      expect(validateParamsEnvelope(forged).code).toBe('params-envelope/authored-any');
    }
  });

  it('preserves prototype-named own keys and matches the golden digest', () => {
    const params = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":1,"prototype":2,"depth":3}',
    ) as Record<string, unknown>;
    const envelope = buildParamsEnvelope(params);

    expect(Object.keys(envelope.params).sort()).toEqual([
      '__proto__',
      'constructor',
      'depth',
      'prototype',
    ]);
    expect(Object.prototype.hasOwnProperty.call(envelope.params, '__proto__')).toBe(true);
    expect(Reflect.get(envelope.params, '__proto__')).toEqual({ polluted: true });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((envelope.params as Record<string, unknown>).polluted).toBeUndefined();

    // Golden vector: canonical JSON is
    // {"__proto__":{"polluted":true},"constructor":1,"depth":3,"prototype":2}
    expect(envelope.paramsDigest).toBe(
      'sha256:c144c29c15dbf72b3e3c6caaa8b37aa314d70e76eba8e54164b9f9cc4b9ec2c7',
    );
    expect(computeParamsDigest(params)).toBe(envelope.paramsDigest);

    const parsed = parseParamsEnvelope(JSON.parse(JSON.stringify(envelope)));
    expect(Object.keys(parsed.params).sort()).toEqual([
      '__proto__',
      'constructor',
      'depth',
      'prototype',
    ]);
    expect(parsed.paramsDigest).toBe(envelope.paramsDigest);

    const changed = JSON.parse(
      '{"__proto__":{"polluted":false},"constructor":1,"prototype":2,"depth":3}',
    ) as Record<string, unknown>;
    expect(computeParamsDigest(changed)).not.toBe(envelope.paramsDigest);
  });
});

// =============================================================================
// F-02: sha256:<64 lowercase hex> is the only canonical paramsDigest
// =============================================================================

describe('paramsDigest canonical format (F-02)', () => {
  it('locks golden vectors over canonical JSON', () => {
    // Canonical JSON: sorted keys, arrays preserved, `undefined` omitted.
    expect(computeParamsDigest({})).toBe(
      'sha256:44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a',
    );
    expect(computeParamsDigest({ depth: 10, operation: 'add', nested: { b: 2, a: 1 } }))
      .toBe('sha256:41dacdde04448f359fa8a5c664898cbb79f347ae5fbfd75c717ac4d5a0fbab6b');
    // Unicode is hashed as UTF-8; -0 canonicalizes to 0.
    expect(computeParamsDigest({ label: '零件 café 🧩', values: [1, -0, 3.5] }))
      .toBe('sha256:30677deca6eb0a8a2f159566982dc81ccbab268e64b57aa1835015972458ebe3');
    // Unknown passthrough keys are covered by the digest.
    expect(computeParamsDigest({ z: null, a: [true, false], nested: { unknownKey: 'x' } }))
      .toBe('sha256:b4f3f470cdf05f9b6c72a11f550892682258a45d9521c4756c522bd1b2f85ce5');
    expect(computeParamsDigest({ list: [3, 1, { b: 2, a: 1 }], empty: [], flag: true }))
      .toBe('sha256:da7f0f980fe5878f67156e875b5747ecb62b9415ea9c3ca3194e7569cad59937');
  });

  it('accepts only the self-describing lowercase sha256 form at the canonical boundary', () => {
    const canonical = computeParamsDigest({ depth: 10 });
    expect(PARAMS_DIGEST_PATTERN.test(canonical)).toBe(true);
    expect(isParamsDigest(canonical)).toBe(true);
    expect(parseParamsDigest(canonical)).toBe(canonical);
    expect(validateParamsDigest(canonical)).toMatchObject({
      ok: true,
      code: null,
      digest: canonical,
    });

    const bare = canonical.slice('sha256:'.length);
    const invalid = [
      bare,
      `sha512:${bare}`,
      `SHA256:${bare}`,
      `sha256:${bare.toUpperCase()}`,
      `sha256:${bare.slice(1)}`,
      `sha256:${bare}0`,
      ` sha256:${bare}`,
      `sha256:${bare} `,
      '',
    ];
    for (const value of invalid) {
      expect(isParamsDigest(value), value).toBe(false);
      expect(() => parseParamsDigest(value), value).toThrow(ParamsEnvelopeError);
      expect(validateParamsDigest(value).code, value).toBe('params-envelope/digest-mismatch');
    }
  });

  it('accepts bare hex only through the verified legacy adapter', () => {
    const canonical = computeParamsDigest({ depth: 10 });
    const bare = canonical.slice('sha256:'.length);

    expect(adoptLegacyBareParamsDigest(bare, { depth: 10 })).toBe(canonical);
    expect(() => adoptLegacyBareParamsDigest(bare, { depth: 11 })).toThrow(ParamsEnvelopeError);
    expect(() => adoptLegacyBareParamsDigest(bare.toUpperCase(), { depth: 10 }))
      .toThrow(ParamsEnvelopeError);
    expect(() => adoptLegacyBareParamsDigest(canonical, { depth: 10 }))
      .toThrow(ParamsEnvelopeError);
  });

  it('does not expose an unverified bare-hex digest primitive', () => {
    expect('paramsDigestFromLegacyBareHex' in packageRoot).toBe(false);
    expect('paramsDigestFromLegacyBareHex' in modelingEntry).toBe(false);
    // The verified adapter remains the only legacy entry point.
    expect(typeof (packageRoot as Record<string, unknown>).adoptLegacyBareParamsDigest)
      .toBe('function');
  });

  it('rejects a bare or non-canonical digest in a ParamsEnvelope without trim/case folding', () => {
    const envelope = buildParamsEnvelope({ depth: 10 });
    const bare = envelope.paramsDigest.slice('sha256:'.length);
    for (const paramsDigest of [
      bare,
      `sha256:${bare.toUpperCase()}`,
      ` sha256:${bare}`,
      `sha256:${bare} `,
    ]) {
      const result = validateParamsEnvelope({ ...envelope, paramsDigest });
      expect(result.code, paramsDigest).toBe('params-envelope/digest-mismatch');
    }
  });
});

describe('FeatureOp -> FeatureInstance projection', () => {
  it('projects insertFeature into a FeatureInstance plus ParamsEnvelope and HistoryRow', () => {
    const result = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: { depth: 10, operation: 'add' } },
      context(),
    );
    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    const projection = result.projection;
    expect(projection?.opKind).toBe('insertFeature');
    if (projection?.opKind !== 'insertFeature') throw new Error('expected insert projection');

    expect(projection.featureInstanceId).toBe(fid('lbid_feature_instance_1'));
    expect(projection.paramsVersion).toBe(2);
    expect(projection.paramsDigest).toBe(computeParamsDigest({ depth: 10, operation: 'add' }));
    expect(projection.paramsEnvelope).toEqual({
      paramsVersion: 2,
      params: { depth: 10, operation: 'add' },
      paramsDigest: projection.paramsDigest,
      unknownKeyPolicy: 'passthrough',
    });
    expect(projection.instance).toMatchObject({
      featureId: 'lbid_feature_instance_1',
      interfaceId: 'luban.extrude',
      version: { paramsVersion: 2, definitionVersion: 1 },
      params: { depth: 10, operation: 'add' },
      queries: {},
      suppressed: false,
      name: 'Extrude 1',
      historyPosition: 1,
    });
    expect(projection.historyRow).toMatchObject({
      rowId: 'row-1',
      historyPosition: 1,
      rowKind: 'feature',
      status: 'active',
      featureInstanceId: 'lbid_feature_instance_1',
    });
  });

  it('fails closed on missing queries/history position and legacy target handles', () => {
    expect(
      projectFeatureOp({ kind: 'insertFeature', featureType: 'extrude', params: {} }, context({ queries: undefined })).code,
    ).toBe('feature-op/missing-queries');

    expect(
      projectFeatureOp({ kind: 'insertFeature', featureType: 'extrude', params: {} }, context({ rowId: undefined })).code,
    ).toBe('feature-op/missing-history-position');

    const legacy = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: {}, targetBodyId: '0x1234' },
      context(),
    );
    expect(legacy.ok).toBe(false);
    expect(legacy.code).toBe('feature-op/legacy-target-handle');

    const allowed = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: {}, targetBodyId: '0x1234' },
      context({ allowLegacyGateTokens: true }),
    );
    expect(allowed.ok).toBe(true);
    if (allowed.projection?.opKind !== 'insertFeature') throw new Error('expected insert projection');
    expect(allowed.projection.legacyGateHandles).toEqual(['0x1234']);
  });

  it('fails closed on sparse/non-plain queries instead of projecting holes', () => {
    const sparseRefs: unknown[] = [];
    sparseRefs[1] = {
      kind: 'face',
      scope: selectionInput.scope,
      bodyId: 'body-1',
      id: 'face-1',
    };
    const sparseQuery = {
      version: 1,
      nodeId: 'query-sparse',
      kind: 'literal',
      refs: sparseRefs,
    };
    const sparse = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: {} },
      context({
        queries: {
          regions: { ...selectionInput, query: sparseQuery } as never,
        },
      }),
    );
    expect(sparse.ok).toBe(false);
    expect(sparse.code).toBe('feature-op/invalid-context');
    expect(sparse.projection).toBeUndefined();

    const mapQueries = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: {} },
      context({ queries: new Map([['regions', selectionInput]]) as never }),
    );
    expect(mapQueries.ok).toBe(false);
    expect(mapQueries.code).toBe('feature-op/missing-queries');
    expect(mapQueries.projection).toBeUndefined();

    const dateQueries = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: {} },
      context({ queries: new Date() as never }),
    );
    expect(dateQueries.ok).toBe(false);
    expect(dateQueries.code).toBe('feature-op/missing-queries');
    expect(dateQueries.projection).toBeUndefined();
  });

  it('maps update/delete/suppress/reorder ops through an explicit legacy id -> FeatureInstanceId resolution', () => {
    const update = projectFeatureOp(
      { kind: 'updateParams', featureId: 'legacy-feature-7', params: { depth: 20 } },
      context({ legacyFeatureId: 'legacy-feature-7' }),
    );
    expect(update.ok).toBe(true);
    expect(update.projection?.opKind).toBe('updateParams');
    if (update.projection?.opKind !== 'updateParams') throw new Error('expected update projection');
    expect(update.projection.featureInstanceId).toBe(fid('lbid_feature_instance_1'));
    expect(update.projection.paramsDigest).toBe(computeParamsDigest({ depth: 20 }));

    const mismatch = projectFeatureOp(
      { kind: 'updateParams', featureId: 'legacy-feature-7', params: {} },
      context({ legacyFeatureId: 'legacy-feature-8' }),
    );
    expect(mismatch.code).toBe('feature-op/target-mismatch');

    const missingResolution = projectFeatureOp(
      { kind: 'updateParams', featureId: 'legacy-feature-7', params: {} },
      context(),
    );
    expect(missingResolution.code).toBe('feature-op/missing-target-resolution');

    const suppress = projectFeatureOp(
      { kind: 'setFeatureSuppressed', featureId: 'legacy-feature-7', suppressed: true },
      context({ legacyFeatureId: 'legacy-feature-7' }),
    );
    expect(suppress.ok).toBe(true);
    if (suppress.projection?.opKind !== 'setFeatureSuppressed') throw new Error('expected suppress projection');
    expect(suppress.projection.suppressed).toBe(true);

    const reorder = projectFeatureOp(
      { kind: 'reorderFeature', featureId: 'legacy-feature-7', to: 2 },
      context({ legacyFeatureId: 'legacy-feature-7' }),
    );
    expect(reorder.ok).toBe(true);
    if (reorder.projection?.opKind !== 'reorderFeature') throw new Error('expected reorder projection');
    expect(reorder.projection.toHistoryPosition).toBe(2);

    const deleted = projectFeatureOp(
      { kind: 'deleteFeature', featureId: 'legacy-feature-7' },
      context({ legacyFeatureId: 'legacy-feature-7' }),
    );
    expect(deleted.ok).toBe(true);
    expect(deleted.projection?.opKind).toBe('deleteFeature');
  });

  it('fails closed on unsupported ops, unknown keys and unsupported params versions', () => {
    const unsupported = projectFeatureOp({ kind: 'updateSketch', sketchId: 's1' }, context());
    expect(unsupported.ok).toBe(false);
    expect(unsupported.code).toBe('feature-op/unsupported-kind');
    expect(unsupported.diagnostics[0].details?.supportedKinds).toEqual([
      'insertFeature',
      'updateParams',
      'deleteFeature',
      'setFeatureSuppressed',
      'reorderFeature',
    ]);

    expect(
      projectFeatureOp({ kind: 'insertFeature', featureType: 'extrude', params: {}, bodyKey: '0x1' }, context()).code,
    ).toBe('feature-op/unknown-key');

    expect(
      projectFeatureOp({ kind: 'insertFeature', featureType: 'extrude', params: {} }, context({ paramsVersion: 3 })).code,
    ).toBe('params-envelope/unsupported-version');

    expect(
      projectFeatureOp({ kind: 'insertFeature', featureType: 'extrude', params: {} }, context({ paramsVersion: 1 })).code,
    ).toBe('feature-op/legacy-params');

    expect(
      projectFeatureOp({ kind: 'insertFeature', featureType: 'extrude', params: {} }, context({ definitionVersion: 0 })).code,
    ).toBe('feature-op/invalid-context');

    expect(
      projectFeatureOp({ kind: 'insertFeature', featureType: 'extrude', params: {} }, context({ unknownKeyPolicy: 'reject' })).code,
    ).toBe('params-envelope/unknown-key-policy');
  });

  it('rejects unknown projection-context keys and reserved FeatureInstanceIds', () => {
    expect(projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: {} },
      { ...context(), mystery: true } as never,
    ).code).toBe('feature-op/unknown-key');

    for (const featureInstanceId of ['__proto__', 'constructor', 'prototype']) {
      expect(projectFeatureOp(
        { kind: 'insertFeature', featureType: 'extrude', params: {} },
        context({ featureInstanceId: fid(featureInstanceId) }),
      ).code).toBe('feature-op/invalid-context');
    }
  });

  it('preserves prototype-named query inputs through the projection path', () => {
    const rawQueries = JSON.parse(
      `{"__proto__":${JSON.stringify(selectionInput)},"regions":${JSON.stringify(selectionInput)}}`,
    ) as Record<string, never>;
    const result = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params: {} },
      context({ queries: rawQueries }),
    );
    expect(result.ok).toBe(true);
    if (result.projection?.opKind !== 'insertFeature') throw new Error('expected insert projection');
    const queries = result.projection.instance.queries as Record<string, unknown>;
    for (const key of ['__proto__', 'regions']) {
      expect(Object.prototype.hasOwnProperty.call(queries, key), key).toBe(true);
    }
    expect(Object.getPrototypeOf(queries)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(JSON.stringify(queries)).toBe(JSON.stringify(rawQueries));
  });

  it('rejects raw ops that are not plain records', () => {
    expect(projectFeatureOp(null, context()).code).toBe('feature-op/invalid-op');
    expect(projectFeatureOp([], context()).code).toBe('feature-op/invalid-op');
    expect(projectFeatureOp({ kind: 'insertFeature', featureType: '', params: {} }, context()).code).toBe(
      'feature-op/invalid-op',
    );
  });
});

// =============================================================================
// R1-FIX P1-3: FeatureOp-level paramsVersion/paramsDigest declarations
// =============================================================================

describe('FeatureOp params declaration projection (v1.88 RPC fields)', () => {
  it('accepts insertFeature/updateParams v2 declarations with a matching digest', () => {
    const params = { depth: 10, operation: 'add' };
    const paramsDigest = computeParamsDigest(params);

    const insert = projectFeatureOp(
      {
        kind: 'insertFeature',
        featureType: 'extrude',
        params,
        paramsVersion: 2,
        paramsDigest,
      },
      context(),
    );
    expect(insert.ok).toBe(true);
    if (insert.projection?.opKind !== 'insertFeature') throw new Error('expected insert projection');
    expect(insert.projection.paramsVersion).toBe(2);
    expect(insert.projection.paramsDigest).toBe(paramsDigest);
    expect(insert.projection.paramsEnvelope.paramsDigest).toBe(paramsDigest);

    const update = projectFeatureOp(
      {
        kind: 'updateParams',
        featureId: 'legacy-feature-7',
        params,
        paramsVersion: 2,
        paramsDigest,
      },
      context({ legacyFeatureId: 'legacy-feature-7' }),
    );
    expect(update.ok).toBe(true);
    if (update.projection?.opKind !== 'updateParams') throw new Error('expected update projection');
    expect(update.projection.paramsDigest).toBe(paramsDigest);

    const noDigest = projectFeatureOp(
      { kind: 'insertFeature', featureType: 'extrude', params, paramsVersion: 2 },
      context(),
    );
    expect(noDigest.ok).toBe(true);
    if (noDigest.projection?.opKind !== 'insertFeature') throw new Error('expected insert projection');
    expect(noDigest.projection.paramsDigest).toBe(paramsDigest);
  });

  it('fails closed on unsupported/legacy versions, unpaired digests and digest mismatches', () => {
    const params = { depth: 10 };
    const paramsDigest = computeParamsDigest(params);

    const cases: Array<[string, Record<string, unknown>, string]> = [
      ['paramsVersion 3', { paramsVersion: 3 }, 'params-envelope/unsupported-version'],
      ['paramsVersion 1', { paramsVersion: 1 }, 'feature-op/legacy-params'],
      ['v1 with v2 digest', { paramsVersion: 1, paramsDigest }, 'feature-op/legacy-params'],
      ['digest without version', { paramsDigest }, 'params-envelope/invalid'],
      ['malformed digest', { paramsVersion: 2, paramsDigest: 'deadbeef' }, 'params-envelope/digest-mismatch'],
      ['digest mismatch', {
        paramsVersion: 2,
        paramsDigest: computeParamsDigest({ depth: 11 }),
      }, 'params-envelope/digest-mismatch'],
    ];

    for (const [name, declaration, code] of cases) {
      const insert = projectFeatureOp(
        { kind: 'insertFeature', featureType: 'extrude', params, ...declaration },
        context(),
      );
      expect(insert.code, `insertFeature: ${name}`).toBe(code);
      expect(insert.projection, `insertFeature: ${name}`).toBeUndefined();

      const update = projectFeatureOp(
        { kind: 'updateParams', featureId: 'legacy-feature-7', params, ...declaration },
        context({ legacyFeatureId: 'legacy-feature-7' }),
      );
      expect(update.code, `updateParams: ${name}`).toBe(code);
      expect(update.projection, `updateParams: ${name}`).toBeUndefined();
    }
  });

  it('keeps unknown op keys fail-closed and only accepts the declaration on params ops', () => {
    expect(projectFeatureOp(
      {
        kind: 'insertFeature',
        featureType: 'extrude',
        params: {},
        paramsVersion: 2,
        mystery: true,
      },
      context(),
    ).code).toBe('feature-op/unknown-key');

    expect(projectFeatureOp(
      { kind: 'deleteFeature', featureId: 'legacy-feature-7', paramsVersion: 2 },
      context({ legacyFeatureId: 'legacy-feature-7' }),
    ).code).toBe('feature-op/unknown-key');
  });
});

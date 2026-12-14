/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-O tests: explicit ReferenceTarget (D-08 B) and read-only adapters that
 * converge mate/metadata/GS/Interop/query output shapes onto the canonical
 * `history-contract.OutputRef` / `unpinned-identity.UnpinnedPersistentRef` boundary.
 *
 * Pure unit tests only; no RPC, backend, BIS, kernel, clock or randomness.
 */

import { afterEach, describe, expect, it } from 'vitest';
import type { FeatureInstanceId, StableId } from './identity.js';
import {
  isUnpinnedPersistentRef,
  type UnpinnedPersistentRef,
  type UnpinnedRefScope,
} from './unpinned-identity.js';
import {
  type FeatureInstancePath,
  OUTPUT_REVISION_MAX,
  type OutputRef,
  type OutputRevision,
  parseFeatureInstancePath,
  parseOutputRevision,
  parseOutputRevisionWire,
} from './history-contract.js';
import type { GsOutputRef } from './gs-protocol.js';
import type { InteropOutputRef, InteropRefScope } from './interop.js';
import type { OutputRef as MateOutputRef } from './mate.js';
import type { FeaturePersistentRef, QueryRefScope } from './query.js';
import {
  canonicalOutputRefFromGsOutputRef,
  canonicalOutputRefFromInteropOutputRef,
  canonicalOutputRefFromMateOutputRef,
  canonicalOutputRefFromQueryFeatureRef,
  featureInstancePathFromMetadataFeaturePath,
  gsOutputRefFromCanonicalOutputRef,
  interopOutputRefFromCanonicalOutputRef,
  isReferenceTarget,
  mateOutputRefFromCanonicalOutputRef,
  type OutputRevisionWireCodec,
  parseReferenceTarget,
  parseStrictPersistentRef,
  projectFeatureInstancePathToMetadata,
  queryFeatureRefFromCanonicalOutputRef,
  validateReferenceTarget,
} from './reference-target.js';

const sid = (value: string): StableId => value as StableId;
const fid = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const rev = (value: number): OutputRevision => parseOutputRevision(value);

function scope(overrides: Partial<UnpinnedRefScope> = {}): UnpinnedRefScope {
  return {
    documentRef: { documentToken: 'doc-token-1' as never },
    workspaceRef: { workspaceId: sid('lbid_workspace_1'), workspaceKind: 'partStudio' },
    versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
    configContext: { mode: 'default' },
    ...overrides,
  };
}

function sameDocumentScope(): UnpinnedRefScope {
  return { documentRef: { documentToken: 'doc-token-1' as never } };
}

function featureRef(): UnpinnedPersistentRef {
  return {
    kind: 'feature',
    scope: scope(),
    featureInstanceId: fid('lbid_feature_instance_1'),
    portId: 'body',
  };
}

function outputRef(overrides: Partial<OutputRef> = {}): OutputRef {
  return {
    scope: scope(),
    featureId: fid('lbid_feature_instance_1'),
    portId: 'body',
    outputRevision: rev(3),
    kind: 'solid',
    ...overrides,
  };
}

/**
 * Test codec: identical to the canonical decimal wire codec exported by the
 * contract. The adapter still validates the decoded value, so a permissive
 * custom codec cannot inject an out-of-range revision.
 */
const decimalCodec: OutputRevisionWireCodec = {
  encode: (value) => String(value),
  decode: (value) => parseOutputRevisionWire(value),
};

function errorCode(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return (error as { code?: string }).code ?? 'no-code';
  }
  return 'no-error';
}

describe('ReferenceTarget (explicit tagged union over UnpinnedPersistentRef | OutputRef)', () => {
  it('wraps the ID-only UnpinnedPersistentRef and OutputRef without copying identity shapes', () => {
    const persistent = parseReferenceTarget({ targetKind: 'persistentRef', ref: featureRef() });
    expect(persistent).toEqual({ targetKind: 'persistentRef', ref: featureRef() });

    const output = parseReferenceTarget({ targetKind: 'outputRef', ref: outputRef() });
    expect(output).toEqual({ targetKind: 'outputRef', ref: outputRef() });

    expect(isReferenceTarget(persistent)).toBe(true);
    expect(isReferenceTarget(output)).toBe(true);
  });

  it('rejects a bare OutputRef or UnpinnedPersistentRef as the other side of the union', () => {
    // Bare refs are not ReferenceTargets at all.
    expect(validateReferenceTarget(outputRef()).ok).toBe(false);
    expect(validateReferenceTarget(featureRef()).ok).toBe(false);
    expect(isReferenceTarget(outputRef())).toBe(false);
    expect(isReferenceTarget(featureRef())).toBe(false);

    // A tagged wrapper whose ref belongs to the other union member fails closed.
    const outputAsPersistent = validateReferenceTarget({ targetKind: 'persistentRef', ref: outputRef() });
    expect(outputAsPersistent.ok).toBe(false);
    expect(outputAsPersistent.code).toBe('reference-target/invalid-ref');

    const persistentAsOutput = validateReferenceTarget({ targetKind: 'outputRef', ref: featureRef() });
    expect(persistentAsOutput.ok).toBe(false);
    expect(persistentAsOutput.code).toBe('reference-target/invalid-ref');
  });

  it('rejects unknown target kinds, wrapper fields and missing refs', () => {
    expect(errorCode(() => parseReferenceTarget({ targetKind: 'output', ref: outputRef() })))
      .toBe('reference-target/unknown-target-kind');
    expect(errorCode(() => parseReferenceTarget({ targetKind: 'outputRef', ref: outputRef(), extra: true })))
      .toBe('reference-target/unknown-key');
    expect(errorCode(() => parseReferenceTarget({ targetKind: 'outputRef' })))
      .toBe('reference-target/invalid-ref');
    expect(errorCode(() => parseReferenceTarget({ targetKind: 'outputRef', ref: 42 })))
      .toBe('reference-target/invalid-ref');
  });

  it('strictly parses UnpinnedPersistentRef top-level keys instead of passing unknown fields through', () => {
    const unknown = validateReferenceTarget({
      targetKind: 'persistentRef',
      ref: { ...featureRef(), mystery: true },
    });
    expect(unknown.ok).toBe(false);
    expect(unknown.code).toBe('reference-target/unknown-key');

    for (const key of ['cacheId', 'subEntityId', 'legacy']) {
      const result = validateReferenceTarget({
        targetKind: 'persistentRef',
        ref: { ...featureRef(), [key]: key === 'legacy' ? { bodyKey: '0x1' } : 'handle-1' },
      });
      expect(result.ok, key).toBe(false);
      expect(result.code, key).toBe('reference-target/legacy-identity-field');
    }

    // JSON.parse creates own `__proto__`/`constructor`/`prototype` data keys.
    const raw = JSON.parse(`{"kind":"feature","scope":${JSON.stringify(scope())},` +
      `"featureInstanceId":"lbid_feature_instance_1","portId":"body",` +
      `"__proto__":{"polluted":true},"constructor":1,"prototype":2}`) as Record<string, unknown>;
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const candidate = { ...raw };
      // Keep only one reserved key per iteration to prove each is rejected.
      for (const other of ['__proto__', 'constructor', 'prototype']) {
        if (other !== key) delete (candidate as Record<string, unknown>)[other];
      }
      const result = validateReferenceTarget({ targetKind: 'persistentRef', ref: candidate });
      expect(result.ok, key).toBe(false);
      expect(result.code, key).toBe('reference-target/legacy-identity-field');
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // A ref shape using the mate/GS "output" discriminator is not a
    // UnpinnedPersistentRef, even with a `persistentRef` target tag.
    const disguised = validateReferenceTarget({
      targetKind: 'persistentRef',
      ref: {
        kind: 'output',
        scope: scope(),
        outputKind: 'body',
        featureInstanceId: fid('lbid_feature_instance_1'),
        portId: 'body',
        outputRevision: 3,
      },
    });
    expect(disguised.ok).toBe(false);
    expect(disguised.code).toBe('reference-target/invalid-ref');

    // Every legal kind-specific field still parses (no over-rejection).
    const region = {
      kind: 'region',
      scope: scope(),
      sketchId: sid('lbid_sketch_1'),
      regionId: sid('lbid_region_1'),
      sketchRevision: 2,
      paramsVersion: 1,
      signature: 'region-signature-v1:test',
    };
    expect(parseReferenceTarget({ targetKind: 'persistentRef', ref: region })).toEqual({
      targetKind: 'persistentRef',
      ref: region,
    });
  });

  it('applies the strict scope parser at the UnpinnedPersistentRef boundary', () => {
    const laxScope = { ...scope(), extra: true };
    const laxRef = { ...featureRef(), scope: laxScope };

    // Compatibility proof: the historical validator still accepts this shape.
    expect(isUnpinnedPersistentRef(laxRef)).toBe(true);

    expect(validateReferenceTarget({ targetKind: 'persistentRef', ref: laxRef }).code)
      .toBe('reference-target/invalid-scope');

    const legacy = validateReferenceTarget({
      targetKind: 'persistentRef',
      ref: { ...featureRef(), scope: { ...scope(), bodyKey: '0x1' } },
    });
    expect(legacy.ok).toBe(false);
    expect(legacy.code).toBe('reference-target/legacy-identity-field');

    const partial = validateReferenceTarget({
      targetKind: 'persistentRef',
      ref: {
        ...featureRef(),
        scope: { documentRef: scope().documentRef, workspaceRef: scope().workspaceRef },
      },
    });
    expect(partial.code).toBe('reference-target/invalid-scope');
  });

  it('keeps same-document OutputRefs local but rejects them for cross-document adapters', () => {
    const local = { ...outputRef(), scope: sameDocumentScope() };
    expect(validateReferenceTarget({ targetKind: 'outputRef', ref: local }).ok).toBe(true);

    expect(errorCode(() => interopOutputRefFromCanonicalOutputRef(local, { revision: decimalCodec })))
      .toBe('reference-target/unpinned-scope');
    expect(errorCode(() => queryFeatureRefFromCanonicalOutputRef(local, { revision: decimalCodec })))
      .toBe('reference-target/unpinned-scope');
  });
});

// =============================================================================
// B1-QUERY-FIX3: ReferenceTarget own-data boundary
// =============================================================================

describe('ReferenceTarget own-data boundary (B1-QUERY-FIX3)', () => {
  const pollutedKeys = [
    'targetKind',
    'ref',
    'kind',
    'bodyId',
    'scope',
    'featureInstanceId',
    'portId',
    'signature',
    'iModelId',
    'workspaceRef',
    'versionRef',
    'configContext',
    'outputRevision',
    'featureId',
    'mateConnectorId',
    'ownerFeatureInstanceId',
  ] as const;

  afterEach(() => {
    for (const key of pollutedKeys) {
      delete (Object.prototype as Record<string, unknown>)[key];
    }
  });

  function pollute(key: string, value: unknown): void {
    Object.defineProperty(Object.prototype, key, {
      value,
      configurable: true,
      writable: true,
    });
  }

  it('rejects inherited targetKind/ref instead of accepting a polluted empty target', () => {
    pollute('targetKind', 'persistentRef');
    pollute('ref', featureRef());

    expect(errorCode(() => parseReferenceTarget({})))
      .toBe('reference-target/unknown-target-kind');
    expect(errorCode(() => parseReferenceTarget({ ref: featureRef() })))
      .toBe('reference-target/unknown-target-kind');
    expect(errorCode(() => parseReferenceTarget({ targetKind: 'persistentRef' })))
      .toBe('reference-target/invalid-ref');
    expect(isReferenceTarget({})).toBe(false);
  });

  it('rejects inherited required fields and never copies inherited optional fields', () => {
    pollute('kind', 'feature');
    pollute('scope', scope());
    pollute('featureInstanceId', fid('lbid_feature_instance_1'));
    pollute('portId', 'polluted-port');
    pollute('bodyId', 'lbid_polluted_body');
    pollute('signature', 'polluted-signature');
    pollute('iModelId', 'polluted-imodel');

    // Empty ref: inherited kind/scope/featureInstanceId must not make it valid.
    expect(errorCode(() => parseStrictPersistentRef({}))).toBe('reference-target/invalid-ref');
    // Missing kind is still missing even with an own scope.
    expect(errorCode(() => parseStrictPersistentRef({ scope: scope() })))
      .toBe('reference-target/invalid-ref');
    // Missing identity field is still missing even with own kind/scope.
    expect(errorCode(() => parseStrictPersistentRef({ kind: 'feature', scope: scope() })))
      .toBe('reference-target/invalid-ref');
    // Optional fields are own-data only: the inherited signature is not copied.
    const region = parseStrictPersistentRef({
      kind: 'region',
      scope: scope(),
      sketchId: sid('lbid_sketch_1'),
      regionId: sid('lbid_region_1'),
    });
    expect(region).toEqual({
      kind: 'region',
      scope: scope(),
      sketchId: sid('lbid_sketch_1'),
      regionId: sid('lbid_region_1'),
    });
    expect((region as unknown as Record<string, unknown>).signature).toBeUndefined();
  });

  it('rejects own accessors, inherited prototypes and non-plain targets/refs without invoking getters', () => {
    let getterCalls = 0;
    const accessorRef: Record<string, unknown> = { kind: 'feature', scope: scope() };
    Object.defineProperty(accessorRef, 'featureInstanceId', {
      get: () => {
        getterCalls += 1;
        return fid('lbid_feature_instance_1');
      },
      enumerable: true,
      configurable: true,
    });
    expect(errorCode(() => parseStrictPersistentRef(accessorRef)))
      .toBe('reference-target/invalid-ref');
    expect(errorCode(() => parseReferenceTarget({
      targetKind: 'persistentRef',
      ref: accessorRef,
    }))).toBe('reference-target/invalid-ref');
    expect(getterCalls).toBe(0);

    const accessorTarget: Record<string, unknown> = { targetKind: 'persistentRef' };
    Object.defineProperty(accessorTarget, 'ref', {
      get: () => {
        getterCalls += 1;
        return featureRef();
      },
      enumerable: true,
      configurable: true,
    });
    expect(errorCode(() => parseReferenceTarget(accessorTarget)))
      .toBe('reference-target/invalid');
    expect(getterCalls).toBe(0);

    const accessorRole: Record<string, unknown> = {};
    Object.defineProperty(accessorRole, 'vertex', {
      get: () => {
        getterCalls += 1;
        return 0;
      },
      enumerable: true,
      configurable: true,
    });
    expect(errorCode(() => parseStrictPersistentRef({
      kind: 'sketchVertex',
      scope: scope(),
      sketchId: sid('lbid_sketch_1'),
      entityId: sid('lbid_entity_1'),
      vertexId: sid('lbid_vertex_1'),
      role: accessorRole,
    }))).toBe('reference-target/invalid-ref');
    expect(getterCalls).toBe(0);

    // Inherited (non-own) prototype objects are not plain data records.
    expect(errorCode(() => parseReferenceTarget(Object.create({
      targetKind: 'persistentRef',
      ref: featureRef(),
    })))).toBe('reference-target/invalid');
    expect(errorCode(() => parseStrictPersistentRef(
      Object.create(featureRef()) as Record<string, unknown>,
    ))).toBe('reference-target/invalid-ref');

    class ClassRef {
      public readonly kind = 'feature';
      public readonly scope = scope();
      public readonly featureInstanceId = fid('lbid_feature_instance_1');
      public readonly portId = 'body';
    }
    expect(errorCode(() => parseStrictPersistentRef(new ClassRef())))
      .toBe('reference-target/invalid-ref');
  });

  it('keeps legitimate own data and never lets pollution into the parsed output', () => {
    pollute('kind', 'body');
    pollute('bodyId', 'lbid_polluted_body');
    pollute('signature', 'polluted-signature');
    pollute('iModelId', 'polluted-imodel');
    pollute('portId', 'polluted-port');
    pollute('outputRevision', 99);

    const target = parseReferenceTarget({ targetKind: 'persistentRef', ref: featureRef() });
    expect(target).toEqual({ targetKind: 'persistentRef', ref: featureRef() });
    expect(Object.getPrototypeOf(target)).toBeNull();
    expect(Object.getPrototypeOf(target.ref)).toBeNull();
    expect(Object.getPrototypeOf(target.ref.scope)).toBeNull();
    expect(Object.getPrototypeOf(target.ref.scope.documentRef)).toBeNull();
    // Absent optional fields cannot resolve through a polluted Object.prototype.
    expect((target.ref as unknown as Record<string, unknown>).signature).toBeUndefined();
    expect((target.ref.scope.documentRef as unknown as Record<string, unknown>).iModelId)
      .toBeUndefined();
    expect(JSON.stringify(target)).not.toContain('polluted');
    expect(JSON.stringify(target)).toBe(JSON.stringify({
      targetKind: 'persistentRef',
      ref: featureRef(),
    }));

    const outputTarget = parseReferenceTarget({ targetKind: 'outputRef', ref: outputRef() });
    expect(outputTarget).toEqual({ targetKind: 'outputRef', ref: outputRef() });
    expect(Object.getPrototypeOf(outputTarget.ref)).toBeNull();
    expect(Object.getPrototypeOf(outputTarget.ref.scope)).toBeNull();
    expect((outputTarget.ref as unknown as Record<string, unknown>).signature).toBeUndefined();
    expect(JSON.stringify(outputTarget)).not.toContain('polluted');
    expect(JSON.stringify(outputTarget)).toBe(JSON.stringify({
      targetKind: 'outputRef',
      ref: outputRef(),
    }));

    // The strict parser is still permissive for legitimate own data.
    expect(parseStrictPersistentRef(featureRef())).toEqual(featureRef());
  });
});

describe('mate OutputRef adapter', () => {
  const mateRef: MateOutputRef = {
    kind: 'output',
    outputKind: 'body',
    featureInstanceId: fid('lbid_feature_instance_1'),
    portId: 'body',
    outputRevision: 3,
    bodySetId: 'lbid_bodyset_1',
  };

  it('converges mate body->solid and round-trips with the scope supplied by the parent', () => {
    const canonical = canonicalOutputRefFromMateOutputRef(mateRef, { scope: scope() });
    expect(canonical).toEqual(outputRef({ bodySetId: 'lbid_bodyset_1' }));
    expect(canonical.kind).toBe('solid');

    const projection = mateOutputRefFromCanonicalOutputRef(canonical);
    expect(projection.ref).toEqual(mateRef);
    // The nested mate OutputRef has no scope; the mate connector record owns it.
    expect(projection.omitted).toEqual(['scope']);

    expect(canonicalOutputRefFromMateOutputRef(projection.ref, { scope: scope() })).toEqual(canonical);
  });

  it('fails closed when a canonical OutputRef carries an instancePath mate cannot represent', () => {
    const instancePath = parseFeatureInstancePath({
      segments: [{ featureInstanceId: fid('lbid_instance_1'), origin: 'pattern' }],
    });
    expect(errorCode(() => mateOutputRefFromCanonicalOutputRef(
      outputRef({ instancePath }),
    ))).toBe('reference-target/unrepresentable-field');

    // bodySetId is representable; only scope and instancePath are special.
    const withBodySet = mateOutputRefFromCanonicalOutputRef(outputRef({ bodySetId: 'lbid_bodyset_1' }));
    expect(withBodySet.ref.bodySetId).toBe('lbid_bodyset_1');
    expect(withBodySet.omitted).toEqual(['scope']);
  });

  it('fails closed on unknown/legacy mate ref fields, kinds and missing scope', () => {
    expect(errorCode(() => canonicalOutputRefFromMateOutputRef(
      { ...mateRef, bodyKey: '0x1' } as unknown as MateOutputRef,
      { scope: scope() },
    ))).toBe('reference-target/legacy-identity-field');

    expect(errorCode(() => canonicalOutputRefFromMateOutputRef(
      { ...mateRef, outputKind: 'solid' } as unknown as MateOutputRef,
      { scope: scope() },
    ))).toBe('reference-target/invalid-kind');

    expect(errorCode(() => canonicalOutputRefFromMateOutputRef(
      { ...mateRef, portId: '' },
      { scope: scope() },
    ))).toBe('reference-target/invalid-ref');

    expect(errorCode(() => canonicalOutputRefFromMateOutputRef(
      mateRef,
      { scope: undefined },
    ))).toBe('reference-target/invalid-scope');

    expect(errorCode(() => canonicalOutputRefFromMateOutputRef(
      mateRef,
      { scope: { ...scope(), bodyKey: '0x1' } },
    ))).toBe('reference-target/legacy-identity-field');
  });
});

describe('metadata featurePath adapter (identity projection, origin explicit)', () => {
  const ids = [fid('lbid_instance_a'), fid('lbid_instance_b')];

  it('builds a canonical FeatureInstancePath and projects the identity ids back', () => {
    const path = featureInstancePathFromMetadataFeaturePath(ids, 'pattern');
    expect(path.segments.map((segment) => segment.featureInstanceId)).toEqual(ids);
    expect(path.segments.map((segment) => segment.origin)).toEqual(['pattern', 'pattern']);

    const projection = projectFeatureInstancePathToMetadata(path);
    expect(projection.featurePath).toEqual(ids);
    expect(projection.omitted).toEqual(['origin']);
  });

  it('reports non-identity fields instead of silently claiming a lossless round-trip', () => {
    const rich: FeatureInstancePath = parseFeatureInstancePath({
      segments: [{
        featureInstanceId: fid('lbid_instance_a'),
        origin: 'mirror',
        originFeatureInstanceId: fid('lbid_feature_seed'),
        originGeometryOpId: 'op-mirror-1',
        metadata: { instanceIndex: 1 },
      }],
    });
    const projection = projectFeatureInstancePathToMetadata(rich);
    expect(projection.featurePath).toEqual([fid('lbid_instance_a')]);
    expect(projection.omitted).toEqual([
      'origin',
      'originFeatureInstanceId',
      'originGeometryOpId',
      'metadata',
    ]);
  });

  it('fails closed on empty, duplicate, numeric or invalid-origin paths', () => {
    expect(errorCode(() => featureInstancePathFromMetadataFeaturePath([], 'pattern')))
      .toBe('reference-target/invalid-ref');
    expect(errorCode(() => featureInstancePathFromMetadataFeaturePath([ids[0], ids[0]], 'pattern')))
      .toBe('reference-target/invalid-ref');
    expect(errorCode(() => featureInstancePathFromMetadataFeaturePath(
      ['12' as unknown as FeatureInstanceId],
      'pattern',
    ))).toBe('reference-target/invalid-ref');
    expect(errorCode(() => featureInstancePathFromMetadataFeaturePath(
      ids,
      'bogus' as never,
    ))).toBe('reference-target/invalid-ref');

    const emptyPath = parseFeatureInstancePath({ segments: [] });
    expect(errorCode(() => projectFeatureInstancePathToMetadata(emptyPath)))
      .toBe('reference-target/unrepresentable-field');
  });
});

describe('GS OutputRef adapter (wire projection, caller-supplied revision codec)', () => {
  const gsRef: GsOutputRef = {
    featureId: 'lbid_feature_instance_1',
    portId: 'body',
    outputRevision: '3',
  };

  it('defaults to the canonical decimal wire codec when none is supplied', () => {
    const canonical = canonicalOutputRefFromGsOutputRef(gsRef, { scope: scope(), kind: 'solid' });
    expect(canonical).toEqual(outputRef());
    expect(gsOutputRefFromCanonicalOutputRef(canonical).ref).toEqual(gsRef);
    for (const bad of ['0', '01', '1.0', '1e3', 'head']) {
      expect(errorCode(() => canonicalOutputRefFromGsOutputRef(
        { ...gsRef, outputRevision: bad },
        { scope: scope(), kind: 'solid' },
      )), bad).toBe('reference-target/invalid-revision-wire');
    }
  });

  it('converges GS string revisions through the caller codec and round-trips', () => {
    const canonical = canonicalOutputRefFromGsOutputRef(gsRef, {
      scope: scope(),
      kind: 'solid',
      revision: decimalCodec,
    });
    expect(canonical).toEqual(outputRef());

    const projection = gsOutputRefFromCanonicalOutputRef(canonical, { revision: decimalCodec });
    expect(projection.ref).toEqual(gsRef);
    expect(projection.omitted).toEqual(['scope', 'kind']);

    expect(canonicalOutputRefFromGsOutputRef(projection.ref, {
      scope: scope(),
      kind: 'solid',
      revision: decimalCodec,
    })).toEqual(canonical);
  });

  it('fails closed on unrepresentable fields and malformed revisions', () => {
    expect(errorCode(() => gsOutputRefFromCanonicalOutputRef(
      outputRef({ bodySetId: 'lbid_bodyset_1' }),
      { revision: decimalCodec },
    ))).toBe('reference-target/unrepresentable-field');

    expect(errorCode(() => gsOutputRefFromCanonicalOutputRef(
      outputRef({ instancePath: parseFeatureInstancePath({ segments: [] }) }),
      { revision: decimalCodec },
    ))).toBe('reference-target/unrepresentable-field');

    expect(errorCode(() => canonicalOutputRefFromGsOutputRef(
      { ...gsRef, outputRevision: '1.0' },
      { scope: scope(), kind: 'solid', revision: decimalCodec },
    ))).toBe('reference-target/invalid-revision-wire');

    expect(errorCode(() => canonicalOutputRefFromGsOutputRef(
      { ...gsRef, bodyKey: '0x1' } as unknown as GsOutputRef,
      { scope: scope(), kind: 'solid', revision: decimalCodec },
    ))).toBe('reference-target/invalid-ref');

    expect(errorCode(() => canonicalOutputRefFromGsOutputRef(
      gsRef,
      { scope: { ...scope(), nodeId: 1 }, kind: 'solid', revision: decimalCodec },
    ))).toBe('reference-target/legacy-identity-field');
  });
});

describe('Interop OutputRef adapter (fully pinned scope, no bodySet/instancePath)', () => {
  const interopScope = scope() as InteropRefScope;
  const interopRef: InteropOutputRef = {
    scope: interopScope,
    featureId: fid('lbid_feature_instance_1'),
    portId: 'surface',
    outputRevision: '2',
    outputKind: 'sheet',
  };

  it('round-trips pinned scope/kind without dropping fields', () => {
    const canonical = canonicalOutputRefFromInteropOutputRef(interopRef, { revision: decimalCodec });
    expect(canonical).toEqual(outputRef({ portId: 'surface', outputRevision: rev(2), kind: 'sheet' }));

    const back = interopOutputRefFromCanonicalOutputRef(canonical, { revision: decimalCodec });
    expect(back).toEqual(interopRef);
    expect(canonicalOutputRefFromInteropOutputRef(back, { revision: decimalCodec })).toEqual(canonical);
  });

  it('maps the Interop body kind to canonical solid in both directions', () => {
    const bodyRef: InteropOutputRef = { ...interopRef, outputKind: 'body' };
    const canonical = canonicalOutputRefFromInteropOutputRef(bodyRef, { revision: decimalCodec });
    expect(canonical.kind).toBe('solid');

    const back = interopOutputRefFromCanonicalOutputRef(
      outputRef({ kind: 'solid', outputRevision: rev(2) }),
      { revision: decimalCodec },
    );
    expect(back.outputKind).toBe('body');
    expect(canonicalOutputRefFromInteropOutputRef(back, { revision: decimalCodec }).kind).toBe('solid');

    // The Interop wire vocabulary names the solid kind "body", not "solid".
    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(
      { ...interopRef, outputKind: 'solid' },
      { revision: decimalCodec },
    ))).toBe('reference-target/invalid-kind');
  });

  it('fails closed on missing/invalid kinds, unknown keys and unrepresentable fields', () => {
    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(
      { ...interopRef, outputKind: undefined },
      { revision: decimalCodec },
    ))).toBe('reference-target/missing-field');

    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(
      { ...interopRef, outputKind: 'part' },
      { revision: decimalCodec },
    ))).toBe('reference-target/invalid-kind');

    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(
      { ...interopRef, extra: true } as unknown as InteropOutputRef,
      { revision: decimalCodec },
    ))).toBe('reference-target/unknown-key');

    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(
      { ...interopRef, outputRevision: 'head' },
      { revision: decimalCodec },
    ))).toBe('reference-target/invalid-ref');

    const legacyScope = {
      ...scope(),
      workspaceRef: {
        workspaceId: sid('lbid_workspace_1'),
        workspaceKind: 'partStudio',
        bodyKey: '0x1',
      },
    } as unknown as InteropRefScope;
    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(
      { ...interopRef, scope: legacyScope },
      { revision: decimalCodec },
    ))).toBe('reference-target/legacy-identity-field');

    expect(errorCode(() => interopOutputRefFromCanonicalOutputRef(
      outputRef({ bodySetId: 'lbid_bodyset_1' }),
      { revision: decimalCodec },
    ))).toBe('reference-target/unrepresentable-field');

    expect(errorCode(() => interopOutputRefFromCanonicalOutputRef(
      outputRef({ instancePath: parseFeatureInstancePath({ segments: [] }) }),
      { revision: decimalCodec },
    ))).toBe('reference-target/unrepresentable-field');
  });
});

describe('query FeaturePersistentRef adapter (explicit outputRevision projection)', () => {
  const queryScope: QueryRefScope = {
    documentId: 'doc-token-1',
    workspaceId: 'lbid_workspace_1',
    versionId: 'changeset-1',
    configContextId: 'default',
  };
  const queryRef: FeaturePersistentRef = {
    kind: 'feature',
    scope: queryScope,
    featureId: fid('lbid_feature_instance_1'),
    portId: 'body',
    outputRevision: '5',
  };

  it('projects the query revision pin to canonical and reports the kind it cannot carry', () => {
    const canonical = canonicalOutputRefFromQueryFeatureRef(queryRef, {
      kind: 'solid',
      revision: decimalCodec,
    });
    // Query scope carries no workspaceKind (storage/classification metadata).
    expect(canonical).toEqual(outputRef({
      outputRevision: rev(5),
      scope: {
        ...scope(),
        workspaceRef: { workspaceId: sid('lbid_workspace_1') },
      },
    }));

    const projection = queryFeatureRefFromCanonicalOutputRef(canonical, { revision: decimalCodec });
    expect(projection.ref).toEqual(queryRef);
    expect(projection.omitted).toEqual(['kind']);

    expect(canonicalOutputRefFromQueryFeatureRef(projection.ref, {
      kind: 'solid',
      revision: decimalCodec,
    })).toEqual(canonical);
  });

  it('fails closed on missing ports/revisions, unpinned scopes and unrepresentable fields', () => {
    expect(errorCode(() => canonicalOutputRefFromQueryFeatureRef(
      { ...queryRef, outputRevision: undefined },
      { kind: 'solid', revision: decimalCodec },
    ))).toBe('reference-target/missing-field');

    expect(errorCode(() => canonicalOutputRefFromQueryFeatureRef(
      { ...queryRef, portId: undefined },
      { kind: 'solid', revision: decimalCodec },
    ))).toBe('reference-target/missing-field');

    expect(errorCode(() => canonicalOutputRefFromQueryFeatureRef(
      { ...queryRef, outputRevision: '1.0' },
      { kind: 'solid', revision: decimalCodec },
    ))).toBe('reference-target/invalid-revision-wire');

    expect(errorCode(() => canonicalQueryRefWithLegacyHandle(queryRef)))
      .toBe('reference-target/invalid-ref');

    expect(errorCode(() => queryFeatureRefFromCanonicalOutputRef(
      outputRef({ bodySetId: 'lbid_bodyset_1' }),
      { revision: decimalCodec },
    ))).toBe('reference-target/unrepresentable-field');

    expect(errorCode(() => queryFeatureRefFromCanonicalOutputRef(
      outputRef({ instancePath: parseFeatureInstancePath({ segments: [] }) }),
      { revision: decimalCodec },
    ))).toBe('reference-target/unrepresentable-field');
  });
});

function canonicalQueryRefWithLegacyHandle(ref: FeaturePersistentRef): OutputRef {
  // Query refs with legacy storage handles are rejected by the query parser
  // before any canonical conversion.
  return canonicalOutputRefFromQueryFeatureRef(
    { ...ref, bodyKey: '0x1' } as unknown as FeaturePersistentRef,
    { kind: 'solid', revision: decimalCodec },
  );
}

// =============================================================================
// P1-2: a caller-supplied codec cannot bypass the canonical wire domain
// =============================================================================

describe('revision wire codec cannot bypass the canonical wire domain (F-01)', () => {
  const gsRef: GsOutputRef = {
    featureId: 'lbid_feature_instance_1',
    portId: 'body',
    outputRevision: '3',
  };
  const nonCanonicalWireValues = [
    '0',
    '01',
    '1.0',
    '1e3',
    ' 3 ',
    '+1',
    '-1',
    'head',
    'latest',
    String(OUTPUT_REVISION_MAX + 1),
    String(2 ** 53),
  ];

  // A permissive codec that would accept/normalize almost anything.
  const permissiveDecode: OutputRevisionWireCodec = {
    encode: (value) => String(value),
    decode: (value) => Number(value) as OutputRevision,
  };

  it('rejects every non-canonical wire value before a permissive decode runs', () => {
    for (const outputRevision of nonCanonicalWireValues) {
      expect(errorCode(() => canonicalOutputRefFromGsOutputRef(
        { ...gsRef, outputRevision },
        { scope: scope(), kind: 'solid', revision: permissiveDecode },
      )), outputRevision).toBe('reference-target/invalid-revision-wire');
    }
  });

  it('rejects every non-canonical wire value a permissive encode would produce', () => {
    for (const outputRevision of nonCanonicalWireValues) {
      const codec: OutputRevisionWireCodec = {
        encode: () => outputRevision,
        decode: (value) => parseOutputRevisionWire(value),
      };
      expect(errorCode(() => gsOutputRefFromCanonicalOutputRef(
        outputRef(),
        { revision: codec },
      )), outputRevision).toBe('reference-target/invalid-revision-wire');
    }
  });

  it('rejects a codec that decodes or encodes a different valid revision', () => {
    const shiftingDecode: OutputRevisionWireCodec = {
      encode: (value) => String(value),
      decode: () => rev(4),
    };
    expect(errorCode(() => canonicalOutputRefFromGsOutputRef(
      { ...gsRef, outputRevision: '3' },
      { scope: scope(), kind: 'solid', revision: shiftingDecode },
    ))).toBe('reference-target/invalid-revision-wire');

    const shiftingEncode: OutputRevisionWireCodec = {
      encode: () => '4',
      decode: (value) => parseOutputRevisionWire(value),
    };
    expect(errorCode(() => gsOutputRefFromCanonicalOutputRef(
      outputRef({ outputRevision: rev(3) }),
      { revision: shiftingEncode },
    ))).toBe('reference-target/invalid-revision-wire');
  });

  it('keeps the canonical decimal path working for default and explicit codecs', () => {
    expect(canonicalOutputRefFromGsOutputRef(gsRef, { scope: scope(), kind: 'solid' }))
      .toEqual(outputRef());
    expect(canonicalOutputRefFromGsOutputRef(gsRef, {
      scope: scope(),
      kind: 'solid',
      revision: decimalCodec,
    })).toEqual(outputRef());
    expect(gsOutputRefFromCanonicalOutputRef(outputRef()).ref).toEqual(gsRef);
  });

  it('never falls back to head for a permissive Interop decode', () => {
    const interopRef: InteropOutputRef = {
      scope: scope() as InteropRefScope,
      featureId: fid('lbid_feature_instance_1'),
      portId: 'body',
      outputRevision: 'head',
      outputKind: 'body',
    };
    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(interopRef, {
      revision: permissiveDecode,
    }))).toBe('reference-target/invalid-ref');
    expect(errorCode(() => canonicalOutputRefFromInteropOutputRef(
      { ...interopRef, outputRevision: '01' },
      { revision: permissiveDecode },
    ))).toBe('reference-target/invalid-ref');
  });
});

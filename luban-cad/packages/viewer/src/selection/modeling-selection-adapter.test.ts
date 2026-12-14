/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * modeling-selection-adapter（Task B-07c）验收：
 * - face/edge/vertex/body(/part/feature/sketch/region) 既有选择 → identity/query ref；
 * - legacy ownerBodyKey / LubanTopologyId / cacheId 永不参与身份；
 * - 缺失/非法持久 id、kind 不匹配、无效 scope 全部 fail-closed；
 * - 有序组 / Boundary U-V / pattern seed 保序与角色校验；
 * - SelectionSpec 推导与 cardinality；
 * - 反向投影仅 display-only，不修改输入、不产生选择权威；
 * - 纯函数确定性（同一输入两次调用深度相等）。
 */
import { describe, expect, it } from 'vitest';
import type {
  DocumentToken,
  QueryPersistentRef,
  QueryRefScope,
  QuerySpec,
  StableId,
  UnpinnedRefScope,
} from '@luban-cad/shared';
import {
  checkSelectionCardinality,
  type ExistingCanvasSelectionLike,
  literalSelectionQuery,
  mapBoundarySelectionGroups,
  mapOrderedSelectionGroups,
  mapPatternSeedSelection,
  mapResolvedSelectionToPersistentRef,
  mapSelectionOperand,
  mapSelectionRef,
  mapSubEntitySelectionToPersistentRef,
  MODELING_SELECTION_DIAGNOSTIC_CODES,
  projectLiteralSelectionForDisplay,
  projectSelectionRefForDisplay,
  type ResolvedSelectionIdentity,
  selectionKindFromSubEntityType,
  type SelectionOperandInput,
  selectionSpecFromExistingSelection,
  toExistingSelectionFromSubEntity,
} from './modeling-selection-adapter.js';

// =============================================================================
// Fixtures
// =============================================================================

const scope: UnpinnedRefScope = {
  documentRef: { documentToken: 'doc_1' as DocumentToken },
  workspaceRef: { workspaceId: 'ws_1' as StableId },
  versionRef: { kind: 'pinned', changesetId: 'cs_1' },
  configContext: { mode: 'default' },
};

const queryScope: QueryRefScope = {
  documentId: 'doc_1',
  workspaceId: 'ws_1',
  versionId: 'cs_1',
  configContextId: 'default',
};

function selectionOf(
  kind: string,
  overrides: Partial<ExistingCanvasSelectionLike> = {},
): ExistingCanvasSelectionLike {
  return { kind, id: `legacy:${kind}`, ...overrides };
}

function faceSelection(
  overrides: Partial<ExistingCanvasSelectionLike> = {},
): ExistingCanvasSelectionLike {
  return selectionOf('face', {
    ownerBodyKey: '0x1234',
    topologyId: { nodeId: 7, entityId: 11 },
    cacheId: 42,
    ...overrides,
  });
}

function faceResolved(
  overrides: Partial<Extract<ResolvedSelectionIdentity, { kind: 'face' }>> = {},
): ResolvedSelectionIdentity {
  return { kind: 'face', bodyId: 'lbid_body_1', topologyId: 'lbid_face_9', ...overrides };
}

function resolvedEntry(
  selection: ExistingCanvasSelectionLike,
  resolved: ResolvedSelectionIdentity,
): { selection: ExistingCanvasSelectionLike; resolved: ResolvedSelectionIdentity } {
  return { selection, resolved };
}

function operand(
  nodeId: string,
  selection: ExistingCanvasSelectionLike,
  resolved: ResolvedSelectionIdentity,
): SelectionOperandInput {
  return { nodeId, selection, resolved };
}

function expectFailureCode(
  result: { ok: boolean; diagnostics?: readonly { code: string }[] },
  code: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.diagnostics?.[0]?.code).toBe(code);
}

// =============================================================================
// Face / edge / vertex / body mapping
// =============================================================================

describe('mapSelectionRef — topology and body identities', () => {
  it('maps a face selection to identity and query refs, ignoring legacy handles', () => {
    const result = mapSelectionRef(scope, resolvedEntry(faceSelection(), faceResolved()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.identityRef).toEqual({
      kind: 'face',
      scope,
      bodyId: 'lbid_body_1',
      faceId: 'lbid_face_9',
    });
    expect(result.queryRef).toEqual({
      kind: 'face',
      scope: queryScope,
      bodyId: 'lbid_body_1',
      id: 'lbid_face_9',
    });

    // Legacy ownerBodyKey / nodeId / entityId / cacheId never become identity.
    const text = JSON.stringify([result.identityRef, result.queryRef]);
    expect(text).not.toContain('0x1234');
    expect(text).not.toContain('nodeId');
    expect(text).not.toContain('entityId');
    expect(text).not.toContain('lbid_body_1:7');
  });

  it('maps edge and vertex selections with migrated persistent topology ids', () => {
    const edge = mapSelectionRef(
      scope,
      resolvedEntry(
        selectionOf('edge', { ownerBodyKey: '0xbeef', topologyId: { nodeId: 1, entityId: 2 } }),
        { kind: 'edge', bodyId: 'lbid_body_1', topologyId: 'lbid_edge_5' },
      ),
    );
    expect(edge.ok).toBe(true);
    if (edge.ok) {
      expect(edge.identityRef).toEqual({
        kind: 'edge',
        scope,
        bodyId: 'lbid_body_1',
        edgeId: 'lbid_edge_5',
      });
      expect(edge.queryRef).toEqual({
        kind: 'edge',
        scope: queryScope,
        bodyId: 'lbid_body_1',
        id: 'lbid_edge_5',
      });
    }

    const vertex = mapSelectionRef(
      scope,
      resolvedEntry(
        selectionOf('vertex', { ownerBodyKey: '0xbeef', cacheId: 99 }),
        { kind: 'vertex', bodyId: 'lbid_body_1', topologyId: 'lbid_vertex_3' },
      ),
    );
    expect(vertex.ok).toBe(true);
    if (vertex.ok) {
      expect(vertex.queryRef).toEqual({
        kind: 'vertex',
        scope: queryScope,
        bodyId: 'lbid_body_1',
        id: 'lbid_vertex_3',
      });
    }
  });

  it('maps the existing canvas "part" entry to body or part only when the resolver says so', () => {
    const asBody = mapSelectionRef(
      scope,
      resolvedEntry(selectionOf('part', { id: '123', ownerBodyKey: '123' }), {
        kind: 'body',
        bodyId: 'lbid_body_1',
      }),
    );
    expect(asBody.ok).toBe(true);
    if (asBody.ok) {
      expect(asBody.identityRef).toEqual({ kind: 'body', scope, bodyId: 'lbid_body_1' });
      expect(asBody.queryRef).toEqual({
        kind: 'body',
        scope: queryScope,
        id: 'lbid_body_1',
      });
    }

    const asPart = mapSelectionRef(
      scope,
      resolvedEntry(selectionOf('part'), { kind: 'part', partId: 'lbid_part_7' }),
    );
    expect(asPart.ok).toBe(true);
    if (asPart.ok) {
      expect(asPart.queryRef).toEqual({
        kind: 'part',
        scope: queryScope,
        partId: 'lbid_part_7',
      });
    }
  });

  it('maps feature / sketchEntity / sketchVertex / region identities through adapters', () => {
    const feature = mapSelectionRef(
      scope,
      resolvedEntry(selectionOf('feature', { featureType: 'extrude' }), {
        kind: 'feature',
        featureInstanceId: 'lbid_feature_2',
        portId: 'solid',
      }),
    );
    expect(feature.ok).toBe(true);
    if (feature.ok) {
      expect(feature.queryRef).toEqual({
        kind: 'feature',
        scope: queryScope,
        featureId: 'lbid_feature_2',
        portId: 'solid',
      });
    }

    const sketchEntity = mapSelectionRef(
      scope,
      resolvedEntry(selectionOf('sketchEntity', { sketchId: 'sku_1', entityId: 4 }), {
        kind: 'sketchEntity',
        sketchId: 'lbid_sketch_1',
        entityId: 'lbid_sketch_entity_2',
      }),
    );
    expect(sketchEntity.ok).toBe(true);
    if (sketchEntity.ok) {
      expect(sketchEntity.queryRef).toEqual({
        kind: 'sketchEntity',
        scope: queryScope,
        sketchId: 'lbid_sketch_1',
        entityId: 'lbid_sketch_entity_2',
      });
    }

    const sketchVertex = mapSelectionRef(
      scope,
      resolvedEntry(
        selectionOf('sketchEntity', { sketchId: 'sku_1', entityId: 4, sketchPart: 'handle', handleIndex: 0 }),
        {
          kind: 'sketchVertex',
          sketchId: 'lbid_sketch_1',
          entityId: 'lbid_sketch_entity_2',
          vertexId: 'lbid_sketch_vertex_3',
          role: 'start',
        },
      ),
    );
    expect(sketchVertex.ok).toBe(true);
    if (sketchVertex.ok) {
      expect(sketchVertex.queryRef).toEqual({
        kind: 'sketchVertex',
        scope: queryScope,
        sketchId: 'lbid_sketch_1',
        entityId: 'lbid_sketch_entity_2',
        vertexId: 'lbid_sketch_vertex_3',
        role: 'start',
      });
    }

    const region = mapSelectionRef(
      scope,
      resolvedEntry(selectionOf('part'), {
        kind: 'region',
        sketchId: 'lbid_sketch_1',
        regionId: 'lbid_region_5',
        paramsVersion: 2,
      }),
    );
    // Existing kind "part" cannot assert a region identity.
    expectFailureCode(region, MODELING_SELECTION_DIAGNOSTIC_CODES.identityKindMismatch);

    const regionDirect = mapResolvedSelectionToPersistentRef(scope, {
      kind: 'region',
      sketchId: 'lbid_sketch_1',
      regionId: 'lbid_region_5',
      paramsVersion: 2,
    });
    expect(regionDirect.ok).toBe(true);
    if (regionDirect.ok) {
      expect(regionDirect.queryRef).toEqual({
        kind: 'region',
        scope: queryScope,
        sketchId: 'lbid_sketch_1',
        regionId: 'lbid_region_5',
        paramsVersion: 2,
      });
    }
  });
});

// =============================================================================
// SubEntityProps mapping
// =============================================================================

describe('SubEntityProps mapping', () => {
  it('maps editor SubEntityType values to selection kinds', () => {
    expect(selectionKindFromSubEntityType(0)).toBe('face');
    expect(selectionKindFromSubEntityType(1)).toBe('edge');
    expect(selectionKindFromSubEntityType(2)).toBe('vertex');
    expect(selectionKindFromSubEntityType(9)).toBeUndefined();
  });

  it('normalises SubEntityProps without inventing persistent topology', () => {
    const normalised = toExistingSelectionFromSubEntity({
      ownerBodyKey: '0xabc',
      subEntity: { type: 1, id: 5, index: 0 },
    });
    expect(normalised).toEqual({
      kind: 'edge',
      id: 'legacy-subentity:edge:5',
      ownerBodyKey: '0xabc',
      cacheId: 5,
    });
    expect(normalised?.topologyId).toBeUndefined();
    expect(normalised?.cacheId).toBe(5);
  });

  it('maps a face pick through the resolved identity and rejects unknown types', () => {
    const mapped = mapSubEntitySelectionToPersistentRef(scope, {
      ownerBodyKey: '0xabc',
      subEntity: { type: 0, id: 8, index: 1 },
      resolved: faceResolved(),
    });
    expect(mapped.ok).toBe(true);
    if (mapped.ok) {
      expect(mapped.identityRef).toEqual({
        kind: 'face',
        scope,
        bodyId: 'lbid_body_1',
        faceId: 'lbid_face_9',
      });
    }

    const unknown = mapSubEntitySelectionToPersistentRef(scope, {
      subEntity: { type: 7, id: 8 },
      resolved: faceResolved(),
    });
    expectFailureCode(unknown, MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind);
  });
});

// =============================================================================
// Missing / invalid persistent ids and kind mismatch
// =============================================================================

describe('fail-closed identity diagnostics', () => {
  it('fails when no naming-service identity was supplied (legacy-only selection)', () => {
    const result = mapSelectionRef(scope, { selection: faceSelection() });
    expectFailureCode(result, MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId);
  });

  it('fails on missing required fields instead of falling back to legacy handles', () => {
    const missingTopology = mapSelectionRef(
      scope,
      resolvedEntry(faceSelection(), {
        kind: 'face',
        bodyId: 'lbid_body_1',
        topologyId: '   ',
      }),
    );
    expectFailureCode(missingTopology, MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId);
    if (!missingTopology.ok) {
      expect(missingTopology.diagnostics[0]?.path).toContain('topologyId');
    }

    const missingBody = mapResolvedSelectionToPersistentRef(scope, {
      kind: 'body',
      bodyId: undefined as unknown as string,
    });
    expectFailureCode(missingBody, MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId);
  });

  it('rejects numeric local ids and padded ids as persistent identity', () => {
    const numeric = mapSelectionRef(
      scope,
      resolvedEntry(faceSelection(), {
        kind: 'face',
        bodyId: '42',
        topologyId: 'lbid_face_9',
      }),
    );
    expectFailureCode(numeric, MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId);

    const padded = mapSelectionRef(
      scope,
      resolvedEntry(faceSelection(), {
        kind: 'face',
        bodyId: 'lbid_body_1',
        topologyId: ' lbid_face_9',
      }),
    );
    expectFailureCode(padded, MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId);
  });

  it('rejects unsupported selection kinds and identity kind mismatches', () => {
    const constraint = mapSelectionRef(
      scope,
      resolvedEntry(selectionOf('sketchConstraint', { constraintId: 3 }), {
        kind: 'feature',
        featureInstanceId: 'lbid_feature_1',
      }),
    );
    expectFailureCode(constraint, MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind);

    const unknownKind = mapSelectionRef(
      scope,
      resolvedEntry(selectionOf('gizmo'), faceResolved()),
    );
    expectFailureCode(unknownKind, MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind);

    const mismatch = mapSelectionRef(
      scope,
      resolvedEntry(faceSelection(), {
        kind: 'edge',
        bodyId: 'lbid_body_1',
        topologyId: 'lbid_edge_9',
      }),
    );
    expectFailureCode(mismatch, MODELING_SELECTION_DIAGNOSTIC_CODES.identityKindMismatch);

    const unknownResolved = mapResolvedSelectionToPersistentRef(
      scope,
      { kind: 'gizmo' } as unknown as ResolvedSelectionIdentity,
    );
    expectFailureCode(unknownResolved, MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind);
  });

  it('rejects incomplete scopes (no head/default fallback)', () => {
    const incomplete = {
      documentRef: { documentToken: 'doc_1' },
      workspaceRef: { workspaceId: 'ws_1' },
    } as unknown as UnpinnedRefScope;

    const result = mapSelectionRef(incomplete, resolvedEntry(faceSelection(), faceResolved()));
    expectFailureCode(result, MODELING_SELECTION_DIAGNOSTIC_CODES.invalidScope);
  });
});

// =============================================================================
// Literal QuerySpec
// =============================================================================

describe('literalSelectionQuery', () => {
  it('preserves authored order and produces a validated literal QuerySpec', () => {
    const result = literalSelectionQuery({
      scope,
      nodeId: 'qnd_root',
      selections: [
        resolvedEntry(faceSelection(), faceResolved({ topologyId: 'lbid_face_2' })),
        resolvedEntry(faceSelection(), faceResolved({ topologyId: 'lbid_face_1' })),
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.kind).toBe('literal');
    expect(result.spec.nodeId).toBe('qnd_root');
    expect(result.spec.refs.map((ref) => (ref.kind === 'face' ? ref.id : undefined))).toEqual([
      'lbid_face_2',
      'lbid_face_1',
    ]);
    expect(result.identityRefs.map((ref) => ref.kind)).toEqual(['face', 'face']);
  });

  it('fails closed for a missing node id and rejects invalid refs', () => {
    const missingNode = literalSelectionQuery({
      scope,
      nodeId: '',
      selections: [resolvedEntry(faceSelection(), faceResolved())],
    });
    expectFailureCode(missingNode, 'query/missing-node-id');

    const invalidRef = literalSelectionQuery({
      scope,
      nodeId: 'qnd_root',
      selections: [
        resolvedEntry(faceSelection(), {
          kind: 'face',
          bodyId: '5',
          topologyId: 'lbid_face_1',
        }),
      ],
    });
    expectFailureCode(invalidRef, MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId);
  });

  it('allows an empty literal selection (cardinality decides admissibility)', () => {
    const result = literalSelectionQuery({ scope, nodeId: 'qnd_empty', selections: [] });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.spec.refs).toEqual([]);
      expect(result.identityRefs).toEqual([]);
    }
  });

  it('fails closed for a malformed selections shape instead of treating it as empty', () => {
    const result = literalSelectionQuery({
      scope,
      nodeId: 'qnd_root',
      selections: null as unknown as [],
    });
    expectFailureCode(result, 'query/invalid-selection');
  });
});

// =============================================================================
// Ordered / boundary / pattern seed mapping
// =============================================================================

describe('ordered selection groups', () => {
  it('keeps named groups and authored order (no sorting or flattening)', () => {
    const result = mapOrderedSelectionGroups(
      scope,
      {
        profiles: [
          operand('qnd_p2', faceSelection(), faceResolved({ topologyId: 'lbid_face_2' })),
          operand('qnd_p1', faceSelection(), faceResolved({ topologyId: 'lbid_face_1' })),
        ],
        guides: [
          operand('qnd_g1', selectionOf('edge'), {
            kind: 'edge',
            bodyId: 'lbid_body_1',
            topologyId: 'lbid_edge_1',
          }),
        ],
      },
      { requiredRoles: ['profiles', 'guides'] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const profiles = result.groups.profiles;
    expect(profiles).toHaveLength(2);
    expect(profiles[0]?.kind).toBe('literal');
    if (profiles[0]?.kind === 'literal' && profiles[1]?.kind === 'literal') {
      expect(profiles[0].refs[0]).toMatchObject({ kind: 'face', id: 'lbid_face_2' });
      expect(profiles[1].refs[0]).toMatchObject({ kind: 'face', id: 'lbid_face_1' });
    }
    expect(result.groups.guides).toHaveLength(1);
    expect(result.identityRefs.map((ref) => ref.kind)).toEqual(['face', 'face', 'edge']);
  });

  it('rejects missing required roles, flattened arrays and missing operand node ids', () => {
    const missingRole = mapOrderedSelectionGroups(
      scope,
      { profiles: [operand('qnd_p1', faceSelection(), faceResolved())] },
      { requiredRoles: ['profiles', 'guides'] },
    );
    expectFailureCode(missingRole, 'query/role-loss');

    const flattened = mapOrderedSelectionGroups(
      scope,
      [operand('qnd_p1', faceSelection(), faceResolved())] as unknown as Record<
        string,
        readonly SelectionOperandInput[]
      >,
    );
    expectFailureCode(flattened, 'query/role-loss');

    const missingNode = mapOrderedSelectionGroups(scope, {
      profiles: [operand('', faceSelection(), faceResolved())],
    });
    expectFailureCode(missingNode, 'query/missing-node-id');
  });
});

describe('boundary U/V mapping', () => {
  it('keeps U and V as separate ordered groups', () => {
    const result = mapBoundarySelectionGroups(scope, {
      U: [
        operand('qnd_u1', faceSelection(), faceResolved({ topologyId: 'lbid_face_u1' })),
        operand('qnd_u2', faceSelection(), faceResolved({ topologyId: 'lbid_face_u2' })),
      ],
      V: [operand('qnd_v1', faceSelection(), faceResolved({ topologyId: 'lbid_face_v1' }))],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.groups.U).toHaveLength(2);
    expect(result.groups.V).toHaveLength(1);
    expect(result.identityRefs.map((ref) => (ref.kind === 'face' ? ref.faceId : undefined))).toEqual([
      'lbid_face_u1',
      'lbid_face_u2',
      'lbid_face_v1',
    ]);
  });

  it('rejects extra or missing boundary roles', () => {
    const extra = mapBoundarySelectionGroups(scope, {
      U: [operand('qnd_u1', faceSelection(), faceResolved())],
      V: [operand('qnd_v1', faceSelection(), faceResolved())],
      W: [operand('qnd_w1', faceSelection(), faceResolved())],
    } as unknown as Record<'U' | 'V', readonly SelectionOperandInput[]>);
    expectFailureCode(extra, 'query/role-loss');

    const missing = mapBoundarySelectionGroups(scope, {
      U: [operand('qnd_u1', faceSelection(), faceResolved())],
    } as unknown as Record<'U' | 'V', readonly SelectionOperandInput[]>);
    expectFailureCode(missing, 'query/role-loss');
  });
});

describe('pattern seed mapping', () => {
  it('keeps seed order and validates instance names', () => {
    const result = mapPatternSeedSelection({
      scope,
      seeds: [
        operand('qnd_s1', faceSelection(), faceResolved({ topologyId: 'lbid_face_1' })),
        operand('qnd_s2', faceSelection(), faceResolved({ topologyId: 'lbid_face_2' })),
      ],
      patternOpId: 'gop_pattern_1',
      instanceNames: ['i0', 'i1'],
      includeSeed: true,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.selection.seeds).toHaveLength(2);
    expect(result.selection.includeSeed).toBe(true);
    expect(result.selection.instanceNames).toEqual(['i0', 'i1']);
    expect(result.identityRefs.map((ref) => (ref.kind === 'face' ? ref.faceId : undefined))).toEqual([
      'lbid_face_1',
      'lbid_face_2',
    ]);
  });

  it('fails closed for empty seeds and duplicate instance names', () => {
    const empty = mapPatternSeedSelection({
      scope,
      seeds: [],
      includeSeed: true,
    });
    expectFailureCode(empty, 'query/invalid-order');

    const duplicateNames = mapPatternSeedSelection({
      scope,
      seeds: [operand('qnd_s1', faceSelection(), faceResolved())],
      instanceNames: ['i0', 'i0'],
      includeSeed: true,
    });
    expectFailureCode(duplicateNames, 'query/invalid-pattern-names');

    const malformed = mapPatternSeedSelection({
      scope,
      seeds: null as unknown as [],
      includeSeed: true,
    });
    expectFailureCode(malformed, 'query/invalid-order');
  });
});

// =============================================================================
// SelectionSpec and cardinality
// =============================================================================

describe('SelectionSpec mapping and cardinality', () => {
  it('derives a distinct entity allow-list from existing selection kinds', () => {
    const result = selectionSpecFromExistingSelection([
      { kind: 'part' },
      { kind: 'face' },
      { kind: 'face' },
      { kind: 'sketchEntity' },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.filters).toEqual([
      { kind: 'entity', allow: ['body', 'face', 'sketchEntity'] },
    ]);
    expect(result.spec.min).toBe(0);
    expect(result.spec.max).toBeNull();
    expect(result.spec.mode).toBe('toggle');
    expect(result.spec.ordered).toBe(true);
  });

  it('accepts explicit filters/mode/range and fails on unsupported kinds or invalid ranges', () => {
    const explicit = selectionSpecFromExistingSelection([], {
      entityKinds: ['edge'],
      min: 1,
      max: 3,
      mode: 'range',
      ordered: false,
    });
    expect(explicit.ok).toBe(true);
    if (explicit.ok) {
      expect(explicit.spec.min).toBe(1);
      expect(explicit.spec.max).toBe(3);
      expect(explicit.spec.mode).toBe('range');
      expect(explicit.spec.ordered).toBe(false);
    }

    const constraint = selectionSpecFromExistingSelection([{ kind: 'sketchConstraint' }]);
    expectFailureCode(constraint, MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind);

    const invalidRange = selectionSpecFromExistingSelection([], { min: 5, max: 2 });
    expectFailureCode(invalidRange, 'query/invalid-range');
  });

  it('checks cardinality fail-closed (tooFew/tooMany/invalid range)', () => {
    const spec = {
      min: 1,
      max: 2,
    };
    const tooFew = checkSelectionCardinality(spec, 0);
    expect(tooFew.ok).toBe(false);
    if (!tooFew.ok) {
      expect(tooFew.cardinality?.code).toBe('tooFew');
      expect(tooFew.diagnostics[0]?.details?.code).toBe('tooFew');
    }

    const ok = checkSelectionCardinality(spec, 2);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.cardinality.ok).toBe(true);

    const tooMany = checkSelectionCardinality(spec, 3);
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.cardinality?.code).toBe('tooMany');

    const invalid = checkSelectionCardinality({ min: 3, max: 1 }, 2);
    expectFailureCode(invalid, 'query/invalid-range');
  });
});

// =============================================================================
// Reverse projection — display only
// =============================================================================

describe('display-only reverse projection', () => {
  const faceRef: QueryPersistentRef = {
    kind: 'face',
    scope: queryScope,
    bodyId: 'lbid_body_1',
    id: 'lbid_face_9',
  };

  it('projects a persistent ref to a deterministic display descriptor', () => {
    const before = JSON.stringify(faceRef);
    const first = projectSelectionRefForDisplay(faceRef);
    const second = projectSelectionRefForDisplay(faceRef);
    expect(first).toEqual(second);
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    expect(first.item.displayOnly).toBe(true);
    expect(first.item.kind).toBe('face');
    expect(first.item.ref).toEqual(faceRef);
    expect(first.item.key).toBe(second.ok ? second.item.key : undefined);

    // Never a CanvasSelection-shaped write value / legacy handle carrier.
    expect('ownerBodyKey' in first.item).toBe(false);
    expect('topologyId' in first.item).toBe(false);
    expect('cacheId' in first.item).toBe(false);

    // Input is never mutated.
    expect(JSON.stringify(faceRef)).toBe(before);
  });

  it('reverse-projects a literal QuerySpec in authored order', () => {
    const spec: QuerySpec = {
      version: 1,
      nodeId: 'qnd_root',
      kind: 'literal',
      refs: [
        faceRef,
        {
          kind: 'edge',
          scope: queryScope,
          bodyId: 'lbid_body_1',
          id: 'lbid_edge_4',
        },
      ],
    };
    const before = JSON.stringify(spec);

    const result = projectLiteralSelectionForDisplay(spec);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.items.map((item) => item.kind)).toEqual(['face', 'edge']);
    expect(result.items.every((item) => item.displayOnly)).toBe(true);
    expect(JSON.stringify(spec)).toBe(before);
  });

  it('rejects non-literal queries instead of resolving/guessing a selection', () => {
    const result = projectLiteralSelectionForDisplay({
      version: 1,
      nodeId: 'qnd_entity',
      kind: 'entity',
      entity: 'face',
    });
    expectFailureCode(result, MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind);
  });

  it('rejects legacy ref keys at the display boundary', () => {
    const result = projectSelectionRefForDisplay({
      kind: 'face',
      scope: queryScope,
      bodyId: 'lbid_body_1',
      id: 'lbid_face_9',
      bodyKey: '0x1234',
    } as unknown as QueryPersistentRef);
    expectFailureCode(result, 'query/invalid-ref');
  });
});

// =============================================================================
// Purity / authority
// =============================================================================

describe('purity and selection authority', () => {
  it('does not mutate frozen inputs and is deterministic', () => {
    const frozenScope: UnpinnedRefScope = Object.freeze({
      documentRef: Object.freeze({ documentToken: 'doc_1' as DocumentToken }),
      workspaceRef: Object.freeze({ workspaceId: 'ws_1' as StableId }),
      versionRef: Object.freeze({ kind: 'pinned' as const, changesetId: 'cs_1' }),
      configContext: Object.freeze({ mode: 'default' as const }),
    });
    const frozenSelection: ExistingCanvasSelectionLike = Object.freeze({
      kind: 'face',
      id: 'legacy:face',
      ownerBodyKey: '0x1234',
      topologyId: Object.freeze({ nodeId: 7, entityId: 11 }),
      cacheId: 42,
    });
    const frozenResolved: ResolvedSelectionIdentity = Object.freeze({
      kind: 'face' as const,
      bodyId: 'lbid_body_1',
      topologyId: 'lbid_face_9',
    });

    const first = mapSelectionRef(frozenScope, {
      selection: frozenSelection,
      resolved: frozenResolved,
    });
    const second = mapSelectionRef(frozenScope, {
      selection: frozenSelection,
      resolved: frozenResolved,
    });
    expect(first).toEqual(second);
    expect(first.ok).toBe(true);

    // The legacy handles remain untouched and non-identity.
    expect(frozenSelection.ownerBodyKey).toBe('0x1234');
    expect(frozenSelection.topologyId).toEqual({ nodeId: 7, entityId: 11 });
    if (first.ok) {
      expect(first.identityRef).toEqual({
        kind: 'face',
        scope: frozenScope,
        bodyId: 'lbid_body_1',
        faceId: 'lbid_face_9',
      });
    }
  });

  it('maps one operand without touching any selection authority state', () => {
    const input = {
      scope,
      operand: operand('qnd_one', faceSelection(), faceResolved()),
    };
    const before = JSON.stringify(input);
    const result = mapSelectionOperand(input.scope, input.operand);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.spec.nodeId).toBe('qnd_one');
      expect(result.spec.refs).toHaveLength(1);
    }
    expect(JSON.stringify(input)).toBe(before);
  });
});

// =============================================================================
// V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：v2 stable-ID selection kinds
// =============================================================================

describe('mapSelectionRef — v2 design-nominal selection kinds', () => {
  const sketchId = `lbid_${'1'.repeat(32)}`;
  const entityId = `lbid_${'2'.repeat(32)}`;
  const vertexId = `lbid_${'3'.repeat(32)}`;

  it('sketchV2Entity → shared sketchEntity UnpinnedPersistentRef', () => {
    const result = mapSelectionRef(scope, {
      selection: selectionOf('sketchV2Entity', {
        sketchId,
        sketchV2EntityId: entityId,
      }),
      resolved: { kind: 'sketchEntity', sketchId, entityId },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.identityRef).toEqual({
      kind: 'sketchEntity',
      scope,
      sketchId,
      entityId,
    });
  });

  it('sketchV2Vertex → shared sketchVertex UnpinnedPersistentRef', () => {
    const result = mapSelectionRef(scope, {
      selection: selectionOf('sketchV2Vertex', {
        sketchId,
        sketchV2EntityId: entityId,
        sketchV2VertexId: vertexId,
      }),
      resolved: { kind: 'sketchVertex', sketchId, entityId, vertexId, role: 'start' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.identityRef).toEqual({
      kind: 'sketchVertex',
      scope,
      sketchId,
      entityId,
      vertexId,
      role: 'start',
    });
  });

  it('kind mismatch still fails closed (sketchV2Entity + vertex identity)', () => {
    expectFailureCode(
      mapSelectionRef(scope, {
        selection: selectionOf('sketchV2Entity', { sketchId, sketchV2EntityId: entityId }),
        resolved: { kind: 'sketchVertex', sketchId, entityId, vertexId },
      }),
      MODELING_SELECTION_DIAGNOSTIC_CODES.identityKindMismatch,
    );
  });

  it('sketchV2Constraint has no UnpinnedPersistentRef (unsupported, even with a resolved identity)', () => {
    expectFailureCode(
      mapSelectionRef(scope, {
        selection: selectionOf('sketchV2Constraint', { sketchId }),
        resolved: { kind: 'sketchEntity', sketchId, entityId },
      }),
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
    );
  });

  it('SelectionSpec derivation: entity → sketchEntity, vertex → sketchVertex, constraint fails closed', () => {
    const spec = selectionSpecFromExistingSelection([
      { kind: 'sketchV2Entity' },
      { kind: 'sketchV2Vertex' },
    ]);
    expect(spec.ok).toBe(true);
    if (spec.ok) {
      expect(spec.spec.filters).toEqual([{
        kind: 'entity',
        allow: ['sketchEntity', 'sketchVertex'],
      }]);
    }
    expectFailureCode(
      selectionSpecFromExistingSelection([{ kind: 'sketchV2Constraint' }]),
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
    );
  });
});

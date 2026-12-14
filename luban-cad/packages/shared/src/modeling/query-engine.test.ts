import { describe, expect, it } from 'vitest';
import {
  type GeometryContext,
  type GeometryContextSnapshot,
  type GeometryEntityRecord,
  type GeometryFeatureRecord,
  type GeometryOperationRecord,
  type OrderedQueryEvaluation,
  QueryEngine,
  type QueryEngineEvaluation,
} from './query-engine.js';
import {
  type CompiledQuery,
  type QueryEntityKind,
  queryHashFor,
  type QueryPersistentRef,
  type QueryResolution,
  type QuerySpec,
  type ResolvedAnchorBinding,
} from './query.js';

// U/V are contractual Boundary roles (ADR-MAP-06), not camelCase properties.
/* eslint-disable @typescript-eslint/naming-convention */

// Fixtures mirror scripts/map-harness/corpus/query/algebra.json semantics.
// All contexts are synthetic; no iModel/BIS/kernel/GS is involved.

const R1 = 'r1';
const R2 = 'r2';
const HEAD = 'r-head';

const baseScope = {
  documentId: 'doc-1',
  workspaceId: 'ws-1',
  versionId: R2,
  configContextId: 'cfg-default',
} as const;

function scoped(revision: string) {
  return { ...baseScope, versionId: revision };
}

// ---------------------------------------------------------------------------
// Persistent ref builders
// ---------------------------------------------------------------------------

const bodyRef = (id: string, revision = R2): QueryPersistentRef =>
  ({ kind: 'body', scope: scoped(revision), id });

const faceRef = (id: string, bodyId = 'body-base', revision = R2): QueryPersistentRef =>
  ({ kind: 'face', scope: scoped(revision), bodyId, id });

const edgeRef = (id: string, bodyId = 'body-base', revision = R2): QueryPersistentRef =>
  ({ kind: 'edge', scope: scoped(revision), bodyId, id });

const vertexRef = (id: string, bodyId = 'body-base', revision = R2): QueryPersistentRef =>
  ({ kind: 'vertex', scope: scoped(revision), bodyId, id });

const planeRef = (id: string, revision = R2): QueryPersistentRef =>
  ({ kind: 'plane', scope: scoped(revision), id });

const curveRef = (id: string, revision = R2): QueryPersistentRef =>
  ({ kind: 'curve', scope: scoped(revision), id });

const featureRef = (featureId: string, revision = R2): QueryPersistentRef =>
  ({ kind: 'feature', scope: scoped(revision), featureId });

// ---------------------------------------------------------------------------
// Synthetic context builders
// ---------------------------------------------------------------------------

const entity = (
  kind: QueryEntityKind,
  id: string,
  extra: Partial<GeometryEntityRecord> = {},
): GeometryEntityRecord => ({ kind, id, ...extra });

const operation = (
  id: string,
  extra: Partial<GeometryOperationRecord> = {},
): GeometryOperationRecord => ({
  id,
  kind: 'feature',
  status: 'valid',
  outputRevision: R2,
  historyPosition: 1,
  ...extra,
});

const feature = (
  featureId: string,
  ports: GeometryFeatureRecord['ports'],
  extra: Partial<GeometryFeatureRecord> = {},
): GeometryFeatureRecord => ({
  featureId,
  valid: true,
  outputRevision: R2,
  historyPosition: 2,
  ports,
  ...extra,
});

const q = (value: Record<string, unknown>): QuerySpec => value as unknown as QuerySpec;

const literal = (
  nodeId: string,
  refs: readonly QueryPersistentRef[],
  extra: Record<string, unknown> = {},
): QuerySpec => q({ version: 1, nodeId, kind: 'literal', refs: [...refs], ...extra });

function richSnapshot(): GeometryContextSnapshot {
  return {
    historyPosition: 1000,
    entities: [
      entity('body', 'body-base', { bodyKind: 'solid' }),
      entity('body', 'body-aux', { bodyKind: 'solid' }),
      entity('face', 'face-a', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-extrude-1',
        geometry: 'planar',
        construction: false,
        edgeIds: ['edge-ab'],
        neighbors: [
          { faceId: 'face-b', continuity: 'G1', angle: 1e-4 },
          { faceId: 'face-sharp', continuity: 'G1', angle: 0.2 },
          { faceId: 'face-g2', continuity: 'G2', angle: 1e-5 },
        ],
      }),
      entity('face', 'face-b', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-extrude-2',
        modifierOpIds: ['op-extrude-1'],
        geometry: 'planar',
        neighbors: [],
      }),
      entity('face', 'face-c', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-extrude-2',
        geometry: 'cylindrical',
        construction: true,
      }),
      entity('face', 'face-aux', { ownerBodyId: 'body-aux', geometry: 'planar' }),
      entity('face', 'face-sharp', { ownerBodyId: 'body-base', geometry: 'planar' }),
      entity('face', 'face-g2', { ownerBodyId: 'body-base', geometry: 'planar' }),
      entity('edge', 'edge-ab', {
        ownerBodyId: 'body-base',
        faceIds: ['face-a', 'face-b'],
        vertexIds: ['vertex-v1', 'vertex-v2'],
        connectedEdgeIds: ['edge-bc'],
        length: 10,
        radius: 2,
        direction: [0, 0, 1],
        convexity: 'convex',
      }),
      entity('edge', 'edge-bc', {
        ownerBodyId: 'body-base',
        faceIds: ['face-b', 'face-c'],
        vertexIds: ['vertex-v2', 'vertex-v3'],
        connectedEdgeIds: ['edge-ab'],
        length: 10,
        radius: 3,
        direction: [0, 0, 1],
        convexity: 'concave',
      }),
      entity('edge', 'edge-long', {
        ownerBodyId: 'body-base',
        length: 20,
        direction: [1, 0, 0],
      }),
      entity('edge', 'edge-cross', {
        ownerBodyId: 'body-base',
        faceIds: ['face-a', 'face-aux'],
      }),
      entity('edge', 'edge-nonmanifold', {
        ownerBodyId: 'body-base',
        faceIds: ['face-a', 'face-b', 'face-c'],
      }),
      entity('edge', 'loop-e1', {
        ownerBodyId: 'body-base',
        connectedEdgeIds: ['loop-e2', 'loop-e3'],
        length: 5,
        direction: [0, 1, 0],
      }),
      entity('edge', 'loop-e2', {
        ownerBodyId: 'body-base',
        connectedEdgeIds: ['loop-e1', 'loop-e3'],
        length: 5,
        direction: [0, 1, 0],
      }),
      entity('edge', 'loop-e3', {
        ownerBodyId: 'body-base',
        connectedEdgeIds: ['loop-e2', 'loop-e1'],
        length: 5,
        direction: [0, 1, 0],
      }),
      entity('edge', 'branch-center', {
        ownerBodyId: 'body-base',
        connectedEdgeIds: ['branch-1', 'branch-2', 'branch-3'],
      }),
      entity('edge', 'branch-1', { ownerBodyId: 'body-base' }),
      entity('edge', 'branch-2', { ownerBodyId: 'body-base' }),
      entity('edge', 'branch-3', { ownerBodyId: 'body-base' }),
      entity('vertex', 'vertex-v1', { ownerBodyId: 'body-base' }),
      entity('vertex', 'vertex-v2', { ownerBodyId: 'body-base' }),
      entity('vertex', 'vertex-v3', { ownerBodyId: 'body-base' }),
      entity('plane', 'plane-datum', { bodyKind: 'plane' }),
      entity('curve', 'curve-u1'),
      entity('curve', 'curve-u2'),
      entity('curve', 'curve-v1'),
      entity('curve', 'curve-v2'),
      entity('surface', 'surface-1'),
      entity('face', 'face-split-front', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-split-1',
        splitOpId: 'op-split-1',
        splitSide: 'front',
        splitToolId: 'tool-plane-a',
      }),
      entity('face', 'face-split-back', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-split-1',
        splitOpId: 'op-split-1',
        splitSide: 'back',
        splitToolId: 'tool-plane-a',
      }),
      entity('face', 'face-pattern-seed', { ownerBodyId: 'body-base', geometry: 'planar' }),
      entity('face', 'face-pattern-i-z', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-pattern-1',
        patternOpId: 'op-pattern-1',
        patternSeedId: 'face-pattern-seed',
        instanceName: 'z-inst',
      }),
      entity('face', 'face-pattern-i-a', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-pattern-1',
        patternOpId: 'op-pattern-1',
        patternSeedId: 'face-pattern-seed',
        instanceName: 'a-inst',
      }),
    ],
    operations: [
      operation('op-extrude-1', { kind: 'extrude', historyPosition: 1 }),
      operation('op-extrude-2', { kind: 'extrude', historyPosition: 2 }),
      operation('op-split-1', {
        kind: 'split',
        historyPosition: 3,
        tools: ['tool-plane-a'],
      }),
      operation('op-pattern-1', {
        kind: 'pattern',
        historyPosition: 4,
        seedIds: ['face-pattern-seed'],
        instanceNames: ['z-inst', 'a-inst'],
        transformCount: 2,
      }),
      operation('op-merge-1', {
        kind: 'merge',
        historyPosition: 5,
        sourceRevision: R1,
        mergeIdMap: {
          'face:face-old': [{ kind: 'face', id: 'face-a' }],
        },
      }),
    ],
    features: [
      feature('feature-up', {
        main: {
          created: [{ kind: 'face', id: 'face-a' }],
          modified: [{ kind: 'face', id: 'face-b' }],
        },
      }),
    ],
    queryVariables: [
      {
        id: 'qv-selected',
        name: 'QSelected',
        historyPosition: 3,
        paramsVersion: 1,
        query: literal('var-qv-selected', [faceRef('face-a'), faceRef('face-b')]),
      },
    ],
    anchors: [],
  };
}

function revision1Snapshot(): GeometryContextSnapshot {
  return {
    historyPosition: 1000,
    entities: [
      entity('body', 'body-base'),
      entity('face', 'face-old', { ownerBodyId: 'body-base' }),
      entity('face', 'face-a', { ownerBodyId: 'body-base', geometry: 'planar' }),
    ],
    operations: [],
    features: [],
    queryVariables: [],
    anchors: [],
  };
}

function makeContext(overrides: Partial<GeometryContext> = {}): GeometryContext {
  const revision = overrides.revision ?? R2;
  const snapshot = richSnapshot();
  return {
    revision,
    historyPosition: 1000,
    scope: { ...baseScope, versionId: revision },
    snapshots: { [R1]: revision1Snapshot() },
    ...snapshot,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Result helpers
// ---------------------------------------------------------------------------

function idOf(ref: QueryPersistentRef): string {
  switch (ref.kind) {
    case 'part':
      return ref.partId;
    case 'feature':
      return ref.featureId;
    case 'sketch':
      return ref.sketchId;
    case 'sketchEntity':
      return ref.entityId;
    case 'sketchVertex':
      return ref.vertexId;
    case 'region':
      return ref.regionId;
    default:
      return ref.id;
  }
}

function idsOf(rows: readonly QueryPersistentRef[]): string[] {
  return rows.map(idOf);
}

function resolvedRefs(evaluation: QueryEngineEvaluation): QueryPersistentRef[] {
  if (evaluation.resolution.status !== 'resolved') {
    throw new Error(
      `Expected resolved, got ${evaluation.resolution.status}: ${JSON.stringify(evaluation.resolution.diagnostics)}`,
    );
  }
  return evaluation.resolution.refs;
}

function candidateRefs(evaluation: QueryEngineEvaluation): QueryPersistentRef[] {
  return evaluation.resolution.status === 'ambiguous'
    ? evaluation.resolution.candidates ?? []
    : [];
}

function diagnosticCodes(evaluation: QueryEngineEvaluation): string[] {
  return evaluation.resolution.diagnostics.map((entry) => entry.code);
}

function expectResolved(evaluation: QueryEngineEvaluation, expectedIds?: string[]): void {
  expect(evaluation.resolution.status).toBe('resolved');
  expect(evaluation.cardinality.ok).toBe(true);
  if (expectedIds !== undefined) {
    expect(idsOf(resolvedRefs(evaluation))).toEqual(expectedIds);
  }
}

function expectFailure(
  evaluation: QueryEngineEvaluation,
  status: QueryResolution['status'],
  code: string,
): void {
  expect(evaluation.resolution.status).toBe(status);
  expect(evaluation.cardinality.ok).toBe(false);
  expect(diagnosticCodes(evaluation)).toContain(code);
}

function resolvedOrderedRefs(evaluation: OrderedQueryEvaluation): QueryPersistentRef[] {
  if (evaluation.resolution.status !== 'resolved') {
    throw new Error(
      `Expected resolved, got ${evaluation.resolution.status}: ${JSON.stringify(evaluation.resolution.diagnostics)}`,
    );
  }
  return evaluation.resolution.refs;
}

function expectOrderedResolved(
  evaluation: OrderedQueryEvaluation,
  expectedIds?: string[],
): void {
  expect(evaluation.resolution.status).toBe('resolved');
  expect(evaluation.cardinality.ok).toBe(true);
  expect(evaluation.ordered).toBe(true);
  if (expectedIds !== undefined) {
    expect(idsOf(resolvedOrderedRefs(evaluation))).toEqual(expectedIds);
  }
}

// ---------------------------------------------------------------------------
// 17 QuerySpec kinds
// ---------------------------------------------------------------------------

describe('QuerySpec kinds (all 17)', () => {
  const engine = new QueryEngine(makeContext());

  const cases: Array<[string, QuerySpec, string[] | undefined]> = [
    ['entity', q({
      version: 1, nodeId: 'n-entity', kind: 'entity', entity: 'face',
      where: { geometry: 'planar' },
    }), undefined],
    ['createdBy', q({
      version: 1, nodeId: 'n-created', kind: 'createdBy',
      geometryOpId: 'op-extrude-1', entity: 'face',
    }), ['face-a']],
    ['modifiedBy', q({
      version: 1, nodeId: 'n-modified', kind: 'modifiedBy',
      geometryOpId: 'op-extrude-1', entity: 'face',
    }), ['face-b']],
    ['splitBy', q({
      version: 1, nodeId: 'n-split', kind: 'splitBy',
      geometryOpId: 'op-split-1', side: 'front', entity: 'face', toolId: 'tool-plane-a',
    }), ['face-split-front']],
    ['ownerBody', q({
      version: 1, nodeId: 'n-owner', kind: 'ownerBody',
      of: literal('n-owner-child', [faceRef('face-a')]),
    }), ['body-base']],
    ['adjacent', q({
      version: 1, nodeId: 'n-adjacent', kind: 'adjacent',
      of: literal('n-adjacent-child', [edgeRef('edge-ab')]),
      relation: 'facesOfEdges', entity: 'face',
    }), ['face-a', 'face-b']],
    ['tangent', q({
      version: 1, nodeId: 'n-tangent', kind: 'tangent',
      of: literal('n-tangent-child', [faceRef('face-a')]),
      entity: 'face', continuity: 'G1', tolerance: 1e-3,
    }), ['face-a', 'face-b', 'face-g2']],
    ['convexity', q({
      version: 1, nodeId: 'n-convexity', kind: 'convexity',
      of: literal('n-convexity-child', [edgeRef('edge-ab')]),
      value: 'convex',
    }), ['edge-ab']],
    ['pattern', q({
      version: 1, nodeId: 'n-pattern', kind: 'pattern',
      seed: literal('n-pattern-seed', [faceRef('face-pattern-seed')]),
      patternOpId: 'op-pattern-1', includeSeed: true,
    }), ['face-pattern-seed', 'face-pattern-i-z', 'face-pattern-i-a']],
    ['propagate', q({
      version: 1, nodeId: 'n-propagate', kind: 'propagate',
      seed: literal('n-propagate-seed', [faceRef('face-a')]),
      rule: { operator: 'tangent', domain: 'face', continuity: 'G1', tolerance: 1e-3 },
    }), ['face-a', 'face-b', 'face-g2']],
    ['upstreamFeature', q({
      version: 1, nodeId: 'n-upstream', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'main', entity: 'face', provenance: 'all',
    }), ['face-a', 'face-b']],
    ['variable', q({
      version: 1, nodeId: 'n-variable', kind: 'variable', name: 'QSelected',
    }), ['face-a', 'face-b']],
    ['trackThroughMerge', q({
      version: 1, nodeId: 'n-track', kind: 'trackThroughMerge',
      mergeOpId: 'op-merge-1',
      source: literal('n-track-source', [faceRef('face-old', 'body-base', R1)]),
    }), ['face-a']],
    ['union', q({
      version: 1, nodeId: 'n-union', kind: 'union',
      operands: [
        literal('n-union-a', [faceRef('face-a')]),
        literal('n-union-b', [faceRef('face-b')]),
      ],
    }), ['face-a', 'face-b']],
    ['intersect', q({
      version: 1, nodeId: 'n-intersect', kind: 'intersect',
      operands: [
        literal('n-intersect-a', [faceRef('face-a'), faceRef('face-b')]),
        literal('n-intersect-b', [faceRef('face-b'), faceRef('face-c')]),
      ],
    }), ['face-b']],
    ['subtract', q({
      version: 1, nodeId: 'n-subtract', kind: 'subtract',
      left: literal('n-subtract-left', [faceRef('face-a'), faceRef('face-b')]),
      right: literal('n-subtract-right', [faceRef('face-b')]),
    }), ['face-a']],
    ['literal', literal('n-literal', [planeRef('plane-datum')]), ['plane-datum']],
  ];

  it('evaluates every kind with a stable 64-hex digest', () => {
    expect(cases).toHaveLength(17);
    for (const [name, spec, expected] of cases) {
      const evaluation = engine.evaluate(spec);
      expectResolved(evaluation, expected);
      expect(evaluation.resolutionDigest).toMatch(/^[0-9a-f]{64}$/);
      expect(name.length).toBeGreaterThan(0);
    }
  });

  it('reports operation/pattern/anchor provenance extras deterministically', () => {
    const created = engine.evaluate(q({
      version: 1, nodeId: 'n-created-extra', kind: 'createdBy',
      geometryOpId: 'op-extrude-1', entity: 'face',
    }));
    expect(created.operationId).toBe('op-extrude-1');

    const pattern = engine.evaluate(q({
      version: 1, nodeId: 'n-pattern-extra', kind: 'pattern',
      seed: literal('n-pattern-extra-seed', [faceRef('face-pattern-seed')]),
      patternOpId: 'op-pattern-1', includeSeed: true,
    }));
    expect(pattern.patternOpId).toBe('op-pattern-1');
    expect(pattern.seedOrder).toEqual(['face:face-pattern-seed']);
    expect(pattern.instanceBindings?.map((binding) => binding.instanceName))
      .toEqual(['z-inst', 'a-inst']);
  });

  it('is deterministic for identical inputs', () => {
    const spec = q({
      version: 1, nodeId: 'n-determinism', kind: 'union',
      operands: [
        literal('n-determinism-a', [faceRef('face-a')]),
        literal('n-determinism-b', [faceRef('face-b')]),
      ],
    });
    const left = engine.evaluate(spec);
    const right = engine.evaluate(spec);
    expect(JSON.stringify(resolvedRefs(left))).toBe(JSON.stringify(resolvedRefs(right)));
    expect(left.resolutionDigest).toBe(right.resolutionDigest);
  });
});

// ---------------------------------------------------------------------------
// createdBy / modifiedBy / splitBy
// ---------------------------------------------------------------------------

describe('operation provenance', () => {
  it('createdBy returns only created entities and excludes modified ones', () => {
    const engine = new QueryEngine(makeContext());
    const created = engine.evaluate(q({
      version: 1, nodeId: 'n-created-only', kind: 'createdBy',
      geometryOpId: 'op-extrude-1', entity: 'face',
    }));
    expectResolved(created, ['face-a']);
    expect(idsOf(resolvedRefs(created))).not.toContain('face-b');
  });

  it('modifiedBy returns only entities modified by the operation', () => {
    const engine = new QueryEngine(makeContext());
    const modified = engine.evaluate(q({
      version: 1, nodeId: 'n-modified-only', kind: 'modifiedBy',
      geometryOpId: 'op-extrude-1', entity: 'face',
    }));
    expectResolved(modified, ['face-b']);
  });

  it('fails closed on absent and future operations (no head/latest fallback)', () => {
    const context = makeContext({
      operations: [
        ...richSnapshot().operations,
        operation('op-future', { historyPosition: 2000 }),
        operation('op-other-revision', { historyPosition: 6, outputRevision: 'r3' }),
      ],
    });
    const engine = new QueryEngine(context);
    const absent = engine.evaluate(q({
      version: 1, nodeId: 'n-created-absent', kind: 'createdBy',
      geometryOpId: 'op-head-only', entity: 'face',
    }));
    expectFailure(absent, 'stale', 'missingOperation');

    const future = engine.evaluate(q({
      version: 1, nodeId: 'n-created-future', kind: 'createdBy',
      geometryOpId: 'op-future', entity: 'face',
    }));
    expectFailure(future, 'stale', 'invalidOperationRevision');

    const otherRevision = engine.evaluate(q({
      version: 1, nodeId: 'n-created-other-rev', kind: 'createdBy',
      geometryOpId: 'op-other-revision', entity: 'face',
    }));
    expectFailure(otherRevision, 'stale', 'invalidOperationRevision');
  });

  it('splitBy honours side/tool and rejects ambiguous or missing tools', () => {
    const context = makeContext({
      operations: [
        ...richSnapshot().operations,
        operation('op-split-two', {
          kind: 'split',
          historyPosition: 7,
          tools: ['tool-a', 'tool-b'],
        }),
      ],
    });
    const engine = new QueryEngine(context);

    const front = engine.evaluate(q({
      version: 1, nodeId: 'n-split-front', kind: 'splitBy',
      geometryOpId: 'op-split-1', side: 'front', entity: 'face', toolId: 'tool-plane-a',
    }));
    expectResolved(front, ['face-split-front']);

    const back = engine.evaluate(q({
      version: 1, nodeId: 'n-split-back', kind: 'splitBy',
      geometryOpId: 'op-split-1', side: 'back', entity: 'face', toolId: 'tool-plane-a',
    }));
    expectResolved(back, ['face-split-back']);

    const ambiguous = engine.evaluate(q({
      version: 1, nodeId: 'n-split-ambiguous', kind: 'splitBy',
      geometryOpId: 'op-split-two', side: 'front', entity: 'face',
    }));
    expectFailure(ambiguous, 'ambiguous', 'ambiguousSplitTool');
    expect(candidateRefs(ambiguous)).toHaveLength(2);

    const missingTool = engine.evaluate(q({
      version: 1, nodeId: 'n-split-missing', kind: 'splitBy',
      geometryOpId: 'op-split-1', side: 'front', entity: 'face', toolId: 'tool-plane-z',
    }));
    expectFailure(missingTool, 'stale', 'missingSplitTool');
  });
});

// ---------------------------------------------------------------------------
// ownerBody / adjacent / tangent / convexity
// ---------------------------------------------------------------------------

describe('topology relations', () => {
  const engine = new QueryEngine(makeContext());

  it('ownerBody deduplicates bodies and fails closed on mixed revisions', () => {
    const deduped = engine.evaluate(q({
      version: 1, nodeId: 'n-owner-dedup', kind: 'ownerBody',
      of: literal('n-owner-dedup-child', [faceRef('face-a'), edgeRef('edge-ab')]),
    }));
    expectResolved(deduped, ['body-base']);

    const mixed = engine.evaluate(
      q({
        version: 1, nodeId: 'n-owner-mixed', kind: 'ownerBody',
        of: q({ version: 1, nodeId: 'n-owner-mixed-child', kind: 'literal', refs: [faceRef('face-a', 'body-base', R1)] }),
      }),
      { revision: R2, nodeRevisions: { 'n-owner-mixed-child': R1 } },
    );
    expectFailure(mixed, 'stale', 'mixedRevision');
    expect(candidateRefs(mixed)).toHaveLength(0);
  });

  it('adjacent deduplicates shared faces, respects sameBody and cardinality', () => {
    const both = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-both', kind: 'adjacent',
      of: literal('n-adjacent-both-child', [edgeRef('edge-ab'), edgeRef('edge-bc')]),
      relation: 'facesOfEdges', entity: 'face',
    }));
    expectResolved(both, ['face-a', 'face-b', 'face-c']);

    const sameBody = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-same', kind: 'adjacent',
      of: literal('n-adjacent-same-child', [edgeRef('edge-cross')]),
      relation: 'facesOfEdges', entity: 'face', sameBody: true,
    }));
    expectResolved(sameBody, ['face-a']);

    const crossBody = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-cross', kind: 'adjacent',
      of: literal('n-adjacent-cross-child', [edgeRef('edge-cross')]),
      relation: 'facesOfEdges', entity: 'face',
    }));
    expectResolved(crossBody, ['face-a', 'face-aux']);

    const nonmanifold = engine.evaluate(
      q({
        version: 1, nodeId: 'n-adjacent-nonmanifold', kind: 'adjacent',
        of: literal('n-adjacent-nonmanifold-child', [edgeRef('edge-nonmanifold')]),
        relation: 'facesOfEdges', entity: 'face',
      }),
      { exactly: 2 },
    );
    expect(nonmanifold.resolution.status).toBe('resolved');
    expect(nonmanifold.cardinality.ok).toBe(false);
    expect(nonmanifold.cardinality.code).toBe('tooMany');
    expect(nonmanifold.cardinality.count).toBe(3);
    expect(idsOf(resolvedRefs(nonmanifold))).toEqual(['face-a', 'face-b', 'face-c']);
  });

  it('adjacent other relations work and reject wrong domains', () => {
    const edgesOfFaces = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-edges', kind: 'adjacent',
      of: literal('n-adjacent-edges-child', [faceRef('face-a')]),
      relation: 'edgesOfFaces', entity: 'edge',
    }));
    expectResolved(edgesOfFaces, ['edge-ab']);

    const verticesOfEdges = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-vertices', kind: 'adjacent',
      of: literal('n-adjacent-vertices-child', [edgeRef('edge-ab')]),
      relation: 'verticesOfEdges', entity: 'vertex',
    }));
    expectResolved(verticesOfEdges, ['vertex-v1', 'vertex-v2']);

    const edgesOfVertices = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-edges-of-vertices', kind: 'adjacent',
      of: literal('n-adjacent-edges-of-vertices-child', [vertexRef('vertex-v2')]),
      relation: 'edgesOfVertices', entity: 'edge',
    }));
    expectResolved(edgesOfVertices, ['edge-ab', 'edge-bc']);

    const bodies = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-bodies', kind: 'adjacent',
      of: literal('n-adjacent-bodies-child', [faceRef('face-aux', 'body-aux')]),
      relation: 'bodiesOfEntities', entity: 'body',
    }));
    expectResolved(bodies, ['body-aux']);

    const wrongTarget = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-wrong-target', kind: 'adjacent',
      of: literal('n-adjacent-wrong-target-child', [edgeRef('edge-ab')]),
      relation: 'facesOfEdges', entity: 'edge',
    }));
    expectFailure(wrongTarget, 'unsupported', 'invalidAdjacency');

    const wrongSource = engine.evaluate(q({
      version: 1, nodeId: 'n-adjacent-wrong-source', kind: 'adjacent',
      of: literal('n-adjacent-wrong-source-child', [faceRef('face-a')]),
      relation: 'facesOfEdges', entity: 'face',
    }));
    expectFailure(wrongSource, 'unsupported', 'invalidAdjacency');
  });

  it('tangent honours declared continuity/tolerance and never widens it', () => {
    const g1 = engine.evaluate(q({
      version: 1, nodeId: 'n-tangent-g1', kind: 'tangent',
      of: literal('n-tangent-g1-child', [faceRef('face-a')]),
      entity: 'face', continuity: 'G1', tolerance: 1e-3,
    }));
    expectResolved(g1, ['face-a', 'face-b', 'face-g2']);
    expect(idsOf(resolvedRefs(g1))).not.toContain('face-sharp');

    const g2 = engine.evaluate(q({
      version: 1, nodeId: 'n-tangent-g2', kind: 'tangent',
      of: literal('n-tangent-g2-child', [faceRef('face-a')]),
      entity: 'face', continuity: 'G2', tolerance: 1e-3,
    }));
    expectResolved(g2, ['face-a', 'face-g2']);

    const wide = engine.evaluate(q({
      version: 1, nodeId: 'n-tangent-wide', kind: 'tangent',
      of: literal('n-tangent-wide-child', [faceRef('face-a')]),
      entity: 'face', continuity: 'G1', tolerance: 0.3,
    }));
    expect(idsOf(resolvedRefs(wide))).toContain('face-sharp');

    const wrongDomain = engine.evaluate(q({
      version: 1, nodeId: 'n-tangent-wrong', kind: 'tangent',
      of: literal('n-tangent-wrong-child', [edgeRef('edge-ab')]),
      entity: 'face', continuity: 'G1', tolerance: 1e-3,
    }));
    expectFailure(wrongDomain, 'unsupported', 'wrongDomain');
  });

  it('convexity is edge-only and filters by declared value', () => {
    const convex = engine.evaluate(q({
      version: 1, nodeId: 'n-convexity-convex', kind: 'convexity',
      of: literal('n-convexity-convex-child', [edgeRef('edge-ab'), edgeRef('edge-bc')]),
      value: 'convex',
    }));
    expectResolved(convex, ['edge-ab']);

    const concave = engine.evaluate(q({
      version: 1, nodeId: 'n-convexity-concave', kind: 'convexity',
      of: literal('n-convexity-concave-child', [edgeRef('edge-ab'), edgeRef('edge-bc')]),
      value: 'concave',
    }));
    expectResolved(concave, ['edge-bc']);

    const wrongDomain = engine.evaluate(q({
      version: 1, nodeId: 'n-convexity-face', kind: 'convexity',
      of: literal('n-convexity-face-child', [faceRef('face-a')]),
      value: 'convex',
    }));
    expectFailure(wrongDomain, 'unsupported', 'wrongDomain');
  });
});

// ---------------------------------------------------------------------------
// Pattern
// ---------------------------------------------------------------------------

describe('patterns', () => {
  it('keeps seed first and associates instanceNames with their seed', () => {
    const engine = new QueryEngine(makeContext());
    const evaluation = engine.evaluate(q({
      version: 1, nodeId: 'n-pattern-order', kind: 'pattern',
      seed: literal('n-pattern-order-seed', [faceRef('face-pattern-seed')]),
      patternOpId: 'op-pattern-1', includeSeed: true,
    }));
    expectResolved(evaluation, ['face-pattern-seed', 'face-pattern-i-z', 'face-pattern-i-a']);
    expect(evaluation.seedOrder).toEqual(['face:face-pattern-seed']);
    expect(evaluation.instanceBindings?.map((binding) => ({
      seed: binding.seed,
      instanceName: binding.instanceName,
      refs: idsOf(binding.refs),
    }))).toEqual([
      { seed: 'face:face-pattern-seed', instanceName: 'z-inst', refs: ['face-pattern-i-z'] },
      { seed: 'face:face-pattern-seed', instanceName: 'a-inst', refs: ['face-pattern-i-a'] },
    ]);

    const withoutSeed = engine.evaluate(q({
      version: 1, nodeId: 'n-pattern-no-seed', kind: 'pattern',
      seed: literal('n-pattern-no-seed-child', [faceRef('face-pattern-seed')]),
      patternOpId: 'op-pattern-1', includeSeed: false,
    }));
    expectResolved(withoutSeed, ['face-pattern-i-z', 'face-pattern-i-a']);

    const filtered = engine.evaluate(q({
      version: 1, nodeId: 'n-pattern-filtered', kind: 'pattern',
      seed: literal('n-pattern-filtered-child', [faceRef('face-pattern-seed')]),
      patternOpId: 'op-pattern-1', instanceNames: ['a-inst'], includeSeed: false,
    }));
    expectResolved(filtered, ['face-pattern-i-a']);
  });

  it('rejects missing instances, duplicate owners and invalid names', () => {
    const duplicateOwner = makeContext({
      operations: [
        ...richSnapshot().operations,
        operation('op-pattern-dup', {
          kind: 'pattern',
          historyPosition: 8,
          seedIds: ['face-pattern-seed'],
          instanceNames: ['dup-inst'],
          transformCount: 1,
        }),
      ],
    });
    const engine = new QueryEngine(duplicateOwner);

    const ambiguous = engine.evaluate(q({
      version: 1, nodeId: 'n-pattern-ambiguous', kind: 'pattern',
      seed: literal('n-pattern-ambiguous-child', [faceRef('face-pattern-seed')]),
      includeSeed: true,
    }));
    expectFailure(ambiguous, 'ambiguous', 'ambiguousPattern');

    const missing = engine.evaluate(q({
      version: 1, nodeId: 'n-pattern-missing', kind: 'pattern',
      seed: literal('n-pattern-missing-child', [faceRef('face-pattern-seed')]),
      patternOpId: 'op-pattern-1', instanceNames: ['missing-inst'], includeSeed: true,
    }));
    expectFailure(missing, 'stale', 'missingPatternInstance');

    const invalidNames = makeContext({
      operations: [
        ...richSnapshot().operations,
        operation('op-pattern-bad-names', {
          kind: 'pattern',
          historyPosition: 9,
          seedIds: ['face-pattern-seed'],
          instanceNames: ['same', 'same'],
          transformCount: 2,
        }),
      ],
    });
    const badNames = new QueryEngine(invalidNames).evaluate(q({
      version: 1, nodeId: 'n-pattern-bad-names', kind: 'pattern',
      seed: literal('n-pattern-bad-names-child', [faceRef('face-pattern-seed')]),
      patternOpId: 'op-pattern-bad-names', includeSeed: true,
    }));
    expectFailure(badNames, 'unsupported', 'invalidPatternNames');
  });
});

// ---------------------------------------------------------------------------
// Propagation rules
// ---------------------------------------------------------------------------

describe('propagation rules', () => {
  const engine = new QueryEngine(makeContext());

  it('supports tangent, loop, equal and parallel propagation', () => {
    const tangent = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-tangent', kind: 'propagate',
      seed: literal('n-prop-tangent-child', [faceRef('face-a')]),
      rule: { operator: 'tangent', domain: 'face', continuity: 'G1', tolerance: 1e-3 },
    }));
    expectResolved(tangent, ['face-a', 'face-b', 'face-g2']);

    const loop = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-loop', kind: 'propagate',
      seed: literal('n-prop-loop-child', [edgeRef('loop-e1')]),
      rule: { operator: 'loop', domain: 'edge', chain: 'closedLoop' },
    }));
    expectResolved(loop, ['loop-e1', 'loop-e2', 'loop-e3']);

    const equal = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-equal', kind: 'propagate',
      seed: literal('n-prop-equal-child', [edgeRef('edge-ab')]),
      rule: { operator: 'equal', domain: 'edge', measure: 'length' },
    }));
    expectResolved(equal, ['edge-ab', 'edge-bc']);

    const parallel = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-parallel', kind: 'propagate',
      seed: literal('n-prop-parallel-child', [edgeRef('edge-ab')]),
      rule: { operator: 'parallel', domain: 'edge' },
    }));
    expectResolved(parallel, ['edge-ab', 'edge-bc']);
  });

  it('rejects open/branching loops, missing measures and nonlinear seeds', () => {
    const open = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-open', kind: 'propagate',
      seed: literal('n-prop-open-child', [edgeRef('edge-ab')]),
      rule: { operator: 'loop', domain: 'edge', chain: 'closedLoop' },
    }));
    expectFailure(open, 'stale', 'openLoop');

    const branch = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-branch', kind: 'propagate',
      seed: literal('n-prop-branch-child', [edgeRef('branch-center')]),
      rule: { operator: 'loop', domain: 'edge', chain: 'connected' },
    }));
    expectFailure(branch, 'ambiguous', 'branchingLoop');
    expect(candidateRefs(branch).length).toBeGreaterThan(1);

    const missingMeasure = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-measure', kind: 'propagate',
      seed: literal('n-prop-measure-child', [edgeRef('loop-e1')]),
      rule: { operator: 'equal', domain: 'edge', measure: 'radius' },
    }));
    expectFailure(missingMeasure, 'unsupported', 'missingMeasure');

    const nonlinear = engine.evaluate(q({
      version: 1, nodeId: 'n-prop-nonlinear', kind: 'propagate',
      seed: literal('n-prop-nonlinear-child', [edgeRef('branch-1')]),
      rule: { operator: 'parallel', domain: 'edge' },
    }));
    expectFailure(nonlinear, 'unsupported', 'nonlinearParallel');
  });

  it('rejects feature-provenance operators and frontend authority', () => {
    for (const operator of ['protrusion', 'pocket', 'hole', 'fillet', 'bounded'] as const) {
      const unsupported = engine.evaluate(q({
        version: 1, nodeId: `n-prop-${operator}`, kind: 'propagate',
        seed: literal(`n-prop-${operator}-child`, [faceRef('face-a')]),
        rule: { operator, domain: 'face' },
      }));
      expectFailure(unsupported, 'unsupported', 'unsupportedPropagation');
    }

    const frontend = engine.evaluate(
      q({
        version: 1, nodeId: 'n-prop-frontend', kind: 'propagate',
        seed: literal('n-prop-frontend-child', [faceRef('face-a')]),
        rule: { operator: 'tangent', domain: 'face', continuity: 'G1', tolerance: 1e-3 },
      }),
      { authority: 'frontend-visible-geometry' },
    );
    expectFailure(frontend, 'unsupported', 'frontendPropagation');
  });
});

// ---------------------------------------------------------------------------
// upstreamFeature
// ---------------------------------------------------------------------------

describe('upstreamFeature', () => {
  it('honours port, provenance and entity filters', () => {
    const engine = new QueryEngine(makeContext());
    const all = engine.evaluate(q({
      version: 1, nodeId: 'n-upstream-all', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'main', entity: 'face', provenance: 'all',
    }));
    expectResolved(all, ['face-a', 'face-b']);
    expect(all.featureId).toBe('feature-up');
    expect(all.portId).toBe('main');

    const created = engine.evaluate(q({
      version: 1, nodeId: 'n-upstream-created', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'main', provenance: 'created',
    }));
    expectResolved(created, ['face-a']);

    const modified = engine.evaluate(q({
      version: 1, nodeId: 'n-upstream-modified', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'main', provenance: 'modified',
    }));
    expectResolved(modified, ['face-b']);

    const edgeFiltered = engine.evaluate(q({
      version: 1, nodeId: 'n-upstream-edge', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'main', entity: 'edge', provenance: 'all',
    }));
    expectResolved(edgeFiltered, []);
  });

  it('fails closed on missing/duplicate features, ports and invisible outputs', () => {
    const engine = new QueryEngine(makeContext());

    const missingFeature = engine.evaluate(q({
      version: 1, nodeId: 'n-upstream-missing', kind: 'upstreamFeature',
      featureId: 'feature-absent', portId: 'main',
    }));
    expectFailure(missingFeature, 'stale', 'missingFeature');

    const duplicate = makeContext({
      features: [
        ...richSnapshot().features,
        feature('feature-up', { other: { created: [], modified: [] } }),
      ],
    });
    const duplicateFeature = new QueryEngine(duplicate).evaluate(q({
      version: 1, nodeId: 'n-upstream-duplicate', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'main',
    }));
    expectFailure(duplicateFeature, 'ambiguous', 'duplicateFeature');

    const missingPort = engine.evaluate(q({
      version: 1, nodeId: 'n-upstream-port', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'absent',
    }));
    expectFailure(missingPort, 'stale', 'missingFeaturePort');

    const invisible = makeContext({
      features: [
        feature('feature-up', {
          main: { created: [{ kind: 'face', id: 'face-a' }], modified: [] },
        }, { historyPosition: 5000 }),
      ],
    });
    const invisibleResult = new QueryEngine(invisible).evaluate(q({
      version: 1, nodeId: 'n-upstream-invisible', kind: 'upstreamFeature',
      featureId: 'feature-up', portId: 'main',
    }));
    expectFailure(invisibleResult, 'stale', 'invalidFeatureOutput');
  });
});

// ---------------------------------------------------------------------------
// Query Variables
// ---------------------------------------------------------------------------

describe('query variables', () => {
  it('evaluates by name at the pinned revision and respects history visibility', () => {
    const engine = new QueryEngine(makeContext());
    const visible = engine.evaluate(q({
      version: 1, nodeId: 'n-var-visible', kind: 'variable', name: 'QSelected',
    }));
    expectResolved(visible, ['face-a', 'face-b']);

    const hidden = engine.evaluate(
      q({ version: 1, nodeId: 'n-var-hidden', kind: 'variable', name: 'QSelected' }),
      { historyPosition: 2 },
    );
    expectFailure(hidden, 'stale', 'futureQueryVariable');

    const missing = engine.evaluate(q({
      version: 1, nodeId: 'n-var-missing', kind: 'variable', name: 'QAbsent',
    }));
    expectFailure(missing, 'stale', 'missingQueryVariable');

    const duplicate = makeContext({
      queryVariables: [
        ...richSnapshot().queryVariables,
        {
          id: 'qv-selected-2',
          name: 'QSelected',
          historyPosition: 4,
          paramsVersion: 1,
          query: literal('var-qv-selected-2', [faceRef('face-c')]),
        },
      ],
    });
    const duplicateResult = new QueryEngine(duplicate).evaluate(q({
      version: 1, nodeId: 'n-var-duplicate', kind: 'variable', name: 'QSelected',
    }));
    expectFailure(duplicateResult, 'ambiguous', 'duplicateQueryVariable');
  });

  it('fails closed on variable cycles', () => {
    const cycle = makeContext({
      queryVariables: [
        {
          id: 'qv-cycle-a',
          name: 'QCycleA',
          historyPosition: 3,
          paramsVersion: 1,
          query: q({
            version: 1, nodeId: 'n-cycle-a-query', kind: 'variable', name: 'QCycleB',
          }),
        },
        {
          id: 'qv-cycle-b',
          name: 'QCycleB',
          historyPosition: 4,
          paramsVersion: 1,
          query: q({
            version: 1, nodeId: 'n-cycle-b-query', kind: 'variable', name: 'QCycleA',
          }),
        },
      ],
    });
    const result = new QueryEngine(cycle).evaluate(q({
      version: 1, nodeId: 'n-cycle-root', kind: 'variable', name: 'QCycleA',
    }));
    expectFailure(result, 'unsupported', 'queryVariableCycle');
  });
});

// ---------------------------------------------------------------------------
// trackThroughMerge
// ---------------------------------------------------------------------------

describe('trackThroughMerge', () => {
  it('maps source refs through the merge id-map at the current revision', () => {
    const engine = new QueryEngine(makeContext());
    const evaluation = engine.evaluate(q({
      version: 1, nodeId: 'n-merge', kind: 'trackThroughMerge',
      mergeOpId: 'op-merge-1',
      source: literal('n-merge-source', [faceRef('face-old', 'body-base', R1)]),
    }));
    expectResolved(evaluation, ['face-a']);
    expect(resolvedRefs(evaluation)[0].scope.versionId).toBe(R2);
  });

  it('fails closed on missing maps, unmapped refs and ambiguous targets', () => {
    const noMap = makeContext({
      operations: [
        ...richSnapshot().operations,
        operation('op-merge-no-map', { kind: 'merge', historyPosition: 6, sourceRevision: R1 }),
      ],
    });
    const noMapResult = new QueryEngine(noMap).evaluate(q({
      version: 1, nodeId: 'n-merge-no-map', kind: 'trackThroughMerge',
      mergeOpId: 'op-merge-no-map',
      source: literal('n-merge-no-map-source', [faceRef('face-old', 'body-base', R1)]),
    }));
    expectFailure(noMapResult, 'unsupported', 'missingMergeMap');

    const unmapped = new QueryEngine(makeContext()).evaluate(q({
      version: 1, nodeId: 'n-merge-unmapped', kind: 'trackThroughMerge',
      mergeOpId: 'op-merge-1',
      source: literal('n-merge-unmapped-source', [faceRef('face-a', 'body-base', R1)]),
    }));
    expectFailure(unmapped, 'unsupported', 'missingMergeCapability');

    const ambiguousContext = makeContext({
      operations: [
        ...richSnapshot().operations,
        operation('op-merge-ambiguous', {
          kind: 'merge',
          historyPosition: 7,
          sourceRevision: R1,
          mergeIdMap: {
            'face:face-old': [
              { kind: 'face', id: 'face-a' },
              { kind: 'face', id: 'face-b' },
            ],
          },
        }),
      ],
    });
    const ambiguous = new QueryEngine(ambiguousContext).evaluate(q({
      version: 1, nodeId: 'n-merge-ambiguous', kind: 'trackThroughMerge',
      mergeOpId: 'op-merge-ambiguous',
      source: literal('n-merge-ambiguous-source', [faceRef('face-old', 'body-base', R1)]),
    }));
    expectFailure(ambiguous, 'ambiguous', 'ambiguousMergeTarget');
    expect(candidateRefs(ambiguous)).toHaveLength(2);

    const missingSourceRevision = makeContext({
      operations: [
        ...richSnapshot().operations,
        operation('op-merge-missing-source', {
          kind: 'merge',
          historyPosition: 8,
          sourceRevision: 'r-unknown',
          mergeIdMap: {},
        }),
      ],
    });
    const missingSource = new QueryEngine(missingSourceRevision).evaluate(q({
      version: 1, nodeId: 'n-merge-missing-source', kind: 'trackThroughMerge',
      mergeOpId: 'op-merge-missing-source',
      source: literal('n-merge-missing-source-child', [faceRef('face-old', 'body-base', R1)]),
    }));
    expectFailure(missingSource, 'stale', 'unknownMergeSourceRevision');
  });
});

// ---------------------------------------------------------------------------
// Set algebra
// ---------------------------------------------------------------------------

describe('set algebra', () => {
  it('preserves left-operand order and deduplicates union refs', () => {
    const engine = new QueryEngine(makeContext());
    const union = engine.evaluate(q({
      version: 1, nodeId: 'n-set-union', kind: 'union',
      operands: [
        literal('n-set-union-a', [faceRef('face-b'), faceRef('face-a')]),
        literal('n-set-union-b', [faceRef('face-b'), faceRef('face-c')]),
      ],
    }));
    expectResolved(union, ['face-b', 'face-a', 'face-c']);

    const intersect = engine.evaluate(q({
      version: 1, nodeId: 'n-set-intersect', kind: 'intersect',
      operands: [
        literal('n-set-intersect-a', [faceRef('face-a'), faceRef('face-b'), faceRef('face-c')]),
        literal('n-set-intersect-b', [faceRef('face-c'), faceRef('face-b')]),
      ],
    }));
    expectResolved(intersect, ['face-b', 'face-c']);

    const subtract = engine.evaluate(q({
      version: 1, nodeId: 'n-set-subtract', kind: 'subtract',
      left: literal('n-set-subtract-left', [faceRef('face-a'), faceRef('face-b')]),
      right: literal('n-set-subtract-right', [faceRef('face-b')]),
    }));
    expectResolved(subtract, ['face-a']);

    const coincident = engine.evaluate(q({
      version: 1, nodeId: 'n-set-coincident', kind: 'subtract',
      left: literal('n-set-coincident-left', [faceRef('face-a'), faceRef('face-c')]),
      right: literal('n-set-coincident-right', [faceRef('face-b')]),
    }));
    expectResolved(coincident, ['face-a', 'face-c']);
  });

  it('fails closed on mixed revisions and mixed domains', () => {
    const engine = new QueryEngine(makeContext());
    const mixedRevision = engine.evaluate(
      q({
        version: 1, nodeId: 'n-set-mixed-revision', kind: 'intersect',
        operands: [
          q({ version: 1, nodeId: 'n-set-mixed-old', kind: 'literal', refs: [faceRef('face-a', 'body-base', R1)] }),
          literal('n-set-mixed-new', [faceRef('face-a')]),
        ],
      }),
      { revision: R2, nodeRevisions: { 'n-set-mixed-old': R1 } },
    );
    expectFailure(mixedRevision, 'stale', 'mixedRevision');

    const mixedDomain = engine.evaluate(q({
      version: 1, nodeId: 'n-set-mixed-domain', kind: 'union',
      operands: [
        literal('n-set-mixed-domain-a', [faceRef('face-a')]),
        literal('n-set-mixed-domain-b', [featureRef('feature-up')]),
      ],
    }));
    expectFailure(mixedDomain, 'unsupported', 'mixedDomain');

    const featureOnly = engine.evaluate(q({
      version: 1, nodeId: 'n-set-feature-only', kind: 'union',
      operands: [
        literal('n-set-feature-only-a', [featureRef('feature-up')]),
        literal('n-set-feature-only-b', [featureRef('feature-up')]),
      ],
    }));
    expectFailure(featureOnly, 'unsupported', 'mixedDomain');
  });
});

// ---------------------------------------------------------------------------
// Literal refs and scope pinning
// ---------------------------------------------------------------------------

describe('literal refs', () => {
  it('resolves feature and anchor refs and rejects stale scopes', () => {
    const engine = new QueryEngine(makeContext());
    const featureLiteral = engine.evaluate(literal('n-literal-feature', [featureRef('feature-up')]));
    expectResolved(featureLiteral, ['feature-up']);
    expect(featureLiteral.domain).toBe('feature');

    const missing = engine.evaluate(literal('n-literal-missing', [faceRef('face-absent')]));
    expectFailure(missing, 'stale', 'missingRef');

    const oldRevision = engine.evaluate(literal('n-literal-old', [faceRef('face-a', 'body-base', R1)]));
    expectFailure(oldRevision, 'stale', 'refRevisionMismatch');

    const scopeMismatch = engine.evaluate(literal('n-literal-scope', [{
      kind: 'face',
      scope: { ...baseScope, documentId: 'other-doc', versionId: R2 },
      bodyId: 'body-base',
      id: 'face-a',
    }]));
    expectFailure(scopeMismatch, 'stale', 'scopeMismatch');

    const configMismatch = engine.evaluate(literal('n-literal-config', [{
      kind: 'face',
      scope: { ...baseScope, configContextId: 'cfg-other', versionId: R2 },
      bodyId: 'body-base',
      id: 'face-a',
    }]));
    expectFailure(configMismatch, 'stale', 'configContextMismatch');
  });

  it('fails closed on duplicate persistent identities and wrong owner body', () => {
    const duplicateId = makeContext({
      entities: [
        ...richSnapshot().entities,
        entity('face', 'face-a', { ownerBodyId: 'body-base', geometry: 'planar' }),
      ],
    });
    const ambiguous = new QueryEngine(duplicateId).evaluate(
      literal('n-literal-duplicate', [faceRef('face-a')]),
    );
    expectFailure(ambiguous, 'ambiguous', 'duplicatePersistentId');
    expect(candidateRefs(ambiguous)).toHaveLength(2);

    const duplicateExact = new QueryEngine(duplicateId).evaluate(q({
      version: 1, nodeId: 'n-literal-duplicate-entity', kind: 'entity', entity: 'face',
      where: { geometry: 'planar' },
    }));
    expect(duplicateExact.resolution.status).toBe('resolved');

    const wrongOwner = new QueryEngine(makeContext()).evaluate(
      literal('n-literal-wrong-owner', [faceRef('face-a', 'body-aux')]),
    );
    expectFailure(wrongOwner, 'stale', 'missingRef');
  });
});

// ---------------------------------------------------------------------------
// Entity queries
// ---------------------------------------------------------------------------

describe('entity queries', () => {
  it('filters within a body and by predicates', () => {
    const engine = new QueryEngine(makeContext());
    const within = engine.evaluate(q({
      version: 1, nodeId: 'n-entity-within', kind: 'entity', entity: 'face',
      within: literal('n-entity-within-child', [bodyRef('body-aux')]),
      where: { geometry: 'planar' },
    }));
    expectResolved(within, ['face-aux']);

    const cylindrical = engine.evaluate(q({
      version: 1, nodeId: 'n-entity-cylindrical', kind: 'entity', entity: 'face',
      where: { geometry: 'cylindrical' },
    }));
    expectResolved(cylindrical, ['face-c']);

    const construction = engine.evaluate(q({
      version: 1, nodeId: 'n-entity-construction', kind: 'entity', entity: 'face',
      where: { construction: true },
    }));
    expectResolved(construction, ['face-c']);

    const mixedWithin = engine.evaluate(
      q({
        version: 1, nodeId: 'n-entity-mixed', kind: 'entity', entity: 'face',
        within: q({ version: 1, nodeId: 'n-entity-mixed-child', kind: 'literal', refs: [bodyRef('body-base', R1)] }),
      }),
      { nodeRevisions: { 'n-entity-mixed-child': R1 } },
    );
    expectFailure(mixedWithin, 'stale', 'mixedRevision');
  });
});

// ---------------------------------------------------------------------------
// Anchor bindings (exact-once)
// ---------------------------------------------------------------------------

describe('document anchor bindings', () => {
  const anchorEdge = q({
    version: 1, nodeId: 'n-anchor-edge', kind: 'literal', anchor: 'MS',
    refs: [edgeRef('edge-cross')],
  });
  const anchorFace = q({
    version: 1, nodeId: 'n-anchor-face', kind: 'literal', anchor: 'MS',
    refs: [faceRef('face-a')],
  });
  const root = q({
    version: 1, nodeId: 'n-anchor-root', kind: 'intersect',
    operands: [
      q({
        version: 1, nodeId: 'n-anchor-adjacent', kind: 'adjacent',
        of: anchorEdge, relation: 'facesOfEdges', entity: 'face',
      }),
      anchorFace,
    ],
  });

  const edgeBinding: ResolvedAnchorBinding = {
    queryHash: queryHashFor(anchorEdge),
    nodeId: 'n-anchor-edge',
    refs: [edgeRef('edge-cross')],
    diagnostics: [],
  };
  const faceBinding: ResolvedAnchorBinding = {
    queryHash: queryHashFor(anchorFace),
    nodeId: 'n-anchor-face',
    refs: [faceRef('face-a')],
    diagnostics: [],
  };

  it('resolves a mixed tree from exact-once bindings regardless of array order', () => {
    const engine = new QueryEngine(makeContext());
    const forward = engine.evaluate(root, { resolvedAnchorBindings: [faceBinding, edgeBinding] });
    expectResolved(forward, ['face-a']);
    expect(forward.anchorNodeId).toBeUndefined();

    const reversed = engine.evaluate(root, { resolvedAnchorBindings: [edgeBinding, faceBinding] });
    expectResolved(reversed, ['face-a']);
    expect(reversed.resolutionDigest).toBe(forward.resolutionDigest);
  });

  it('fails closed on missing, duplicate, mismatched and non-anchor bindings', () => {
    const engine = new QueryEngine(makeContext());
    const missing = engine.evaluate(root, { resolvedAnchorBindings: [faceBinding] });
    expectFailure(missing, 'stale', 'query/missing-anchor-binding');

    const duplicate = engine.evaluate(root, {
      resolvedAnchorBindings: [edgeBinding, faceBinding, edgeBinding],
    });
    expectFailure(duplicate, 'ambiguous', 'query/duplicate-anchor-binding');

    const mismatched = engine.evaluate(root, {
      resolvedAnchorBindings: [
        { ...edgeBinding, queryHash: queryHashFor(anchorFace) },
        faceBinding,
      ],
    });
    expectFailure(mismatched, 'stale', 'query/anchor-query-hash-mismatch');

    const nonAnchor = engine.evaluate(root, {
      resolvedAnchorBindings: [
        edgeBinding,
        faceBinding,
        {
          queryHash: queryHashFor(root),
          nodeId: 'n-anchor-root',
          refs: [],
          diagnostics: [],
        },
      ],
    });
    expectFailure(nonAnchor, 'unsupported', 'query/invalid-anchor');
  });

  it('rejects binding refs from another revision and wrong hashes per node', () => {
    const engine = new QueryEngine(makeContext());
    const staleRefs = engine.evaluate(root, {
      resolvedAnchorBindings: [
        { ...edgeBinding, refs: [edgeRef('edge-cross', 'body-base', R1)] },
        faceBinding,
      ],
    });
    expectFailure(staleRefs, 'stale', 'refRevisionMismatch');

    const wrongNodeHash = engine.evaluate(anchorEdge, {
      resolvedAnchorBindings: [{ ...edgeBinding, queryHash: queryHashFor(anchorFace) }],
    });
    expectFailure(wrongNodeHash, 'stale', 'query/anchor-query-hash-mismatch');

    const wrongNodeId = engine.evaluate(anchorEdge, {
      resolvedAnchorBindings: [{ ...edgeBinding, nodeId: 'n-anchor-other' }],
    });
    // A binding for a node that is not an anchor in this spec is rejected by
    // the exact-once validator rather than being silently ignored.
    expectFailure(wrongNodeId, 'unsupported', 'query/invalid-anchor');
  });
});

// ---------------------------------------------------------------------------
// Cardinality
// ---------------------------------------------------------------------------

describe('cardinality and fail-closed consumption', () => {
  it('reports single-target ambiguity with every candidate', () => {
    const engine = new QueryEngine(makeContext());
    const evaluation = engine.evaluate(
      q({ version: 1, nodeId: 'n-card-single', kind: 'entity', entity: 'face', where: { geometry: 'planar' } }),
      { single: true },
    );
    expect(evaluation.resolution.status).toBe('ambiguous');
    expect(evaluation.cardinality.ok).toBe(false);
    expect(evaluation.cardinality.code).toBe('tooMany');
    const candidates = candidateRefs(evaluation);
    expect(candidates.length).toBeGreaterThan(1);
    expect(idsOf(candidates)).toContain('face-a');
    expect(idsOf(candidates)).not.toContain('face-c');
  });

  it('reports tooFew/tooMany/invalidRange without truncation', () => {
    const engine = new QueryEngine(makeContext());
    const spec = literal('n-card-range', [faceRef('face-a'), faceRef('face-b')]);

    const tooFew = engine.evaluate(spec, { min: 3 });
    expect(tooFew.resolution.status).toBe('resolved');
    expect(tooFew.cardinality).toEqual({ count: 2, min: 3, max: null, ok: false, code: 'tooFew' });

    const tooMany = engine.evaluate(spec, { max: 1 });
    expect(tooMany.resolution.status).toBe('resolved');
    expect(tooMany.cardinality.ok).toBe(false);
    expect(tooMany.cardinality.code).toBe('tooMany');

    const exactly = engine.evaluate(spec, { exactly: 2 });
    expect(exactly.cardinality.ok).toBe(true);

    const invalid = engine.evaluate(spec, { min: 3, max: 1 });
    expectFailure(invalid, 'unsupported', 'invalidRange');
  });
});

// ---------------------------------------------------------------------------
// Ordered / boundary / pattern-seed helpers
// ---------------------------------------------------------------------------

describe('ordered selection helpers', () => {
  const engine = new QueryEngine(makeContext());

  it('preserves authored order and resolves each item to exactly one ref', () => {
    const authored = engine.resolveOrderedSelection({
      profiles: [
        literal('n-ordered-b', [faceRef('face-b')]),
        literal('n-ordered-a', [faceRef('face-a')]),
        literal('n-ordered-c', [faceRef('face-c')]),
      ],
      guides: [literal('n-ordered-guide', [edgeRef('edge-ab')])],
    });
    expectOrderedResolved(authored, ['face-b', 'face-a', 'face-c', 'edge-ab']);
    expect(idsOf(authored.groups.profiles)).toEqual(['face-b', 'face-a', 'face-c']);
    expect(idsOf(authored.groups.guides)).toEqual(['edge-ab']);
  });

  it('rejects flattening, consumer sorting, missing roles and multi-match items', () => {
    const flatten = engine.resolveOrderedSelection([
      literal('n-ordered-flat-a', [faceRef('face-a')]),
    ]);
    expectFailure(flatten, 'unsupported', 'query/role-loss');

    const sorted = engine.resolveOrderedSelection(
      { profiles: [literal('n-ordered-sorted', [faceRef('face-a')])] },
      { consumerSort: 'canonical' },
    );
    expectFailure(sorted, 'unsupported', 'orderedSort');

    const missingRole = engine.resolveOrderedSelection(
      { profiles: [literal('n-ordered-missing-role', [faceRef('face-a')])] },
      { requiredRoles: ['U', 'V'] },
    );
    expectFailure(missingRole, 'unsupported', 'query/role-loss');

    const multiMatch = engine.resolveOrderedSelection({
      profiles: [
        q({
          version: 1, nodeId: 'n-ordered-multi', kind: 'entity', entity: 'face',
          where: { geometry: 'planar' },
        }),
      ],
    });
    expect(multiMatch.resolution.status).toBe('ambiguous');
    expect(diagnosticCodes(multiMatch)).toContain('orderedItemFailed');
  });

  it('reorders by complete permutation only', () => {
    const queries = [
      literal('n-reorder-a', [faceRef('face-a')]),
      literal('n-reorder-b', [faceRef('face-b')]),
      literal('n-reorder-c', [faceRef('face-c')]),
    ];
    const reordered = engine.reorderOrderedSelection(queries, [2, 0, 1]);
    expectOrderedResolved(reordered, ['face-c', 'face-a', 'face-b']);

    const invalid = engine.reorderOrderedSelection(queries, [0, 0, 1]);
    expectFailure(invalid, 'unsupported', 'query/invalid-reorder');
  });

  it('keeps Boundary U/V groups separate and ordered', () => {
    const groups = {
      U: [
        literal('n-boundary-u2', [curveRef('curve-u2')]),
        literal('n-boundary-u1', [curveRef('curve-u1')]),
      ],
      V: [
        literal('n-boundary-v2', [curveRef('curve-v2')]),
        literal('n-boundary-v1', [curveRef('curve-v1')]),
      ],
    };
    const boundary = engine.resolveBoundarySelection(groups);
    expectOrderedResolved(boundary, ['curve-u2', 'curve-u1', 'curve-v2', 'curve-v1']);
    expect(idsOf(boundary.groups.U)).toEqual(['curve-u2', 'curve-u1']);
    expect(idsOf(boundary.groups.V)).toEqual(['curve-v2', 'curve-v1']);

    const flattened = engine.resolveBoundarySelection(groups.U);
    expectFailure(flattened, 'unsupported', 'query/role-loss');

    const missingV = engine.resolveBoundarySelection({ U: groups.U });
    expectFailure(missingV, 'unsupported', 'query/role-loss');

    const sorted = engine.resolveBoundarySelection(groups, { consumerSort: 'name' });
    expectFailure(sorted, 'unsupported', 'orderedSort');
  });

  it('keeps pattern seeds first and rejects consumer sorting', () => {
    const seeds = [literal('n-pattern-seed-ordered', [faceRef('face-pattern-seed')])];
    const result = engine.resolveOrderedPatternSelection(seeds, {
      patternOpId: 'op-pattern-1',
      includeSeed: true,
    });
    expectOrderedResolved(result, ['face-pattern-seed', 'face-pattern-i-z', 'face-pattern-i-a']);
    expect(idsOf(result.seedRefs ?? [])).toEqual(['face-pattern-seed']);
    expect(result.seedOrder).toEqual(['face:face-pattern-seed']);
    expect(idsOf(result.groups.seeds)).toEqual(['face-pattern-seed']);

    const sorted = engine.resolveOrderedPatternSelection(
      seeds,
      { patternOpId: 'op-pattern-1', includeSeed: true },
      { consumerSort: 'name' },
    );
    expectFailure(sorted, 'unsupported', 'orderedSort');

    const empty = engine.resolveOrderedPatternSelection([], {
      patternOpId: 'op-pattern-1',
      includeSeed: true,
    });
    expectFailure(empty, 'unsupported', 'query/invalid-order');
  });
});

// ---------------------------------------------------------------------------
// Compiled query hash/digest validation
// ---------------------------------------------------------------------------

describe('compiled query validation', () => {
  const spec = literal('n-compiled-spec', [faceRef('face-a')]);

  function engineAndDigest(): { engine: QueryEngine; digest: string } {
    const engine = new QueryEngine(makeContext());
    const evaluation = engine.evaluate(spec);
    expectResolved(evaluation);
    return { engine, digest: evaluation.resolutionDigest };
  }

  function compiledFor(digest: string): CompiledQuery {
    return {
      queryHash: queryHashFor(spec),
      sourceToken: {
        changesetId: 'cs-1',
        journalSeq: 3,
        sessionId: 'session-1',
        branchId: 'branch-1',
      },
      configContextId: baseScope.configContextId,
      refs: [faceRef('face-a')],
      resolutionDigest: digest,
      resolverVersion: QueryEngine.resolverVersion,
    };
  }

  it('accepts a matching compiled entry and never uses it as a fallback', () => {
    const { engine, digest } = engineAndDigest();
    const evaluation = engine.evaluate(spec, { compiled: compiledFor(digest) });
    expectResolved(evaluation, ['face-a']);
    expect(evaluation.resolutionDigest).toBe(digest);
  });

  it('rejects stale hash/digest/refs, unknown resolver and config mismatch', () => {
    const { engine, digest } = engineAndDigest();

    const staleHash = engine.evaluate(spec, {
      compiled: { ...compiledFor(digest), queryHash: '0'.repeat(64) },
    });
    expectFailure(staleHash, 'stale', 'staleCompiledQuery');

    const staleDigest = engine.evaluate(spec, {
      compiled: { ...compiledFor(digest), resolutionDigest: '0'.repeat(64) },
    });
    expectFailure(staleDigest, 'stale', 'staleCompiledQuery');

    const staleRefs = engine.evaluate(spec, {
      compiled: { ...compiledFor(digest), refs: [faceRef('face-a', 'body-base', R1)] },
    });
    expectFailure(staleRefs, 'stale', 'staleCompiledQuery');

    const resolverMismatch = engine.evaluate(spec, {
      compiled: { ...compiledFor(digest), resolverVersion: 'other-resolver/1' },
    });
    expectFailure(resolverMismatch, 'unsupported', 'resolverVersion');

    const configMismatch = engine.evaluate(spec, {
      compiled: { ...compiledFor(digest), configContextId: 'cfg-other' },
    });
    expectFailure(configMismatch, 'unsupported', 'invalidCompiledQuery');
  });
});

// ---------------------------------------------------------------------------
// Op-local two-op context, revision pinning, no head fallback
// ---------------------------------------------------------------------------

describe('op-local two-op context and revision pinning', () => {
  const twoOpContext = makeContext({
    entities: [
      entity('body', 'body-base'),
      entity('face', 'face-op1-a', { ownerBodyId: 'body-base', creatorOpId: 'op-local-1' }),
      entity('face', 'face-op1-b', { ownerBodyId: 'body-base', creatorOpId: 'op-local-1' }),
      entity('face', 'face-op2-split', {
        ownerBodyId: 'body-base',
        creatorOpId: 'op-local-2',
        splitOpId: 'op-local-2',
        splitSide: 'front',
        splitToolId: 'tool-local',
      }),
    ],
    operations: [
      operation('op-local-1', { historyPosition: 1 }),
      operation('op-local-2', { kind: 'split', historyPosition: 2, tools: ['tool-local'] }),
      operation('op-future', { historyPosition: 9, outputRevision: 'r3' }),
    ],
  });

  it('lets op2 read op1 provenance in one GeometryContext without callbacks', () => {
    const engine = new QueryEngine(twoOpContext);
    const created = engine.evaluate(q({
      version: 1, nodeId: 'n-op1-created', kind: 'createdBy',
      geometryOpId: 'op-local-1', entity: 'face',
    }));
    expectResolved(created, ['face-op1-a', 'face-op1-b']);

    const split = engine.evaluate(q({
      version: 1, nodeId: 'n-op2-split', kind: 'splitBy',
      geometryOpId: 'op-local-2', side: 'front', entity: 'face',
    }));
    expectResolved(split, ['face-op2-split']);

    const combined = engine.evaluate(q({
      version: 1, nodeId: 'n-op-combined', kind: 'union',
      operands: [
        q({
          version: 1, nodeId: 'n-op-combined-created', kind: 'createdBy',
          geometryOpId: 'op-local-1', entity: 'face',
        }),
        q({
          version: 1, nodeId: 'n-op-combined-split', kind: 'splitBy',
          geometryOpId: 'op-local-2', side: 'front', entity: 'face',
        }),
      ],
    }));
    expectResolved(combined, ['face-op1-a', 'face-op1-b', 'face-op2-split']);
  });

  it('never reads an unrequested revision or document head', () => {
    const engine = new QueryEngine(twoOpContext);
    const noSnapshot = engine.evaluate(literal('n-head-lit', [faceRef('face-a')]), { revision: HEAD });
    expectFailure(noSnapshot, 'stale', 'unknownRevision');

    const headRef = engine.evaluate(
      literal('n-head-ref', [faceRef('face-a', 'body-base', HEAD)]),
    );
    expectFailure(headRef, 'stale', 'refRevisionMismatch');

    const missingAtPin = engine.evaluate(q({
      version: 1, nodeId: 'n-head-op', kind: 'createdBy',
      geometryOpId: 'op-head-only', entity: 'face',
    }));
    expectFailure(missingAtPin, 'stale', 'missingOperation');

    const future = engine.evaluate(q({
      version: 1, nodeId: 'n-future-op', kind: 'createdBy',
      geometryOpId: 'op-future', entity: 'face',
    }));
    expectFailure(future, 'stale', 'invalidOperationRevision');
    expect(twoOpContext.snapshots?.[HEAD]).toBeUndefined();
  });

  it('fails closed on malformed or unsupported QuerySpecs', () => {
    const engine = new QueryEngine(makeContext());
    const unknownKind = engine.evaluate(q({ version: 1, nodeId: 'n-bad-kind', kind: 'nearestPoint' }));
    expectFailure(unknownKind, 'unsupported', 'query/unknown-kind');

    const highVersion = engine.evaluate(q({
      version: 2, nodeId: 'n-bad-version', kind: 'literal', refs: [],
    }));
    expectFailure(highVersion, 'unsupported', 'query/high-version');

    const missingNodeId = engine.evaluate(q({ version: 1, kind: 'literal', refs: [] }));
    expectFailure(missingNodeId, 'unsupported', 'query/missing-node-id');

    const unknownKey = engine.evaluate(q({
      version: 1, nodeId: 'n-bad-key', kind: 'literal', refs: [], area: 12,
    }));
    expectFailure(unknownKey, 'unsupported', 'query/unknown-key');

    const duplicateNode = engine.evaluate(q({
      version: 1, nodeId: 'n-duplicate', kind: 'union',
      operands: [
        literal('n-duplicate', [faceRef('face-a')]),
        literal('n-duplicate-2', [faceRef('face-b')]),
      ],
    }));
    expectFailure(duplicateNode, 'unsupported', 'query/duplicate-node-id');
  });
});

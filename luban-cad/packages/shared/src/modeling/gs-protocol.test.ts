import { describe, expect, it } from 'vitest';
import {
  applyWriteback,
  type ArtifactManifest,
  collectQueryHashes,
  type CommandEnvelope,
  compareSourceTokens,
  computeGsQueryResolutionDigest,
  type EvalEnvelope,
  type EvalRequest,
  evaluateGsOutputValidity,
  type GsConfigContext,
  gsContentHash,
  type GsDirtyPort,
  type GsEntityRef,
  type GsOpOutcome,
  type GsOpPlan,
  type GsOutputArtifact,
  GsProtocolError,
  type GsQueryNode,
  type GsReadSession,
  gsUtf8ByteLength,
  isSourceToken,
  materializeDirtyPorts,
  parseArtifactManifest,
  parseCommandEnvelope,
  parseEvalEnvelope,
  parseEvalRequest,
  parseGsEntityProvenance,
  parseGsOpOutcome,
  parseGsOutputRef,
  parseGsWorkerFaultReceipt,
  parseOpPlanV1Legacy as parseOpPlan,
  parseSourceToken,
  readConsistent,
  type SessionWriteState,
  type SourceToken,
  sourceTokenKey,
  verifyEvalRequest,
} from './gs-protocol.js';
import { stableStringifyJson } from './canonical-json.js';
import { sha256Hex } from './sha256.js';
import { type ResolvedAnchorBinding } from './query.js';
import { OUTPUT_REVISION_MAX } from './history-contract.js';

// =============================================================================
// Deterministic helpers
// =============================================================================

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

// v1 is the legacy read-only conformance family. Product wiring must not set
// `allowLegacyV1`; these tests exercise the retained v1 path explicitly.
const LEGACY_OPTIONS = { allowLegacyV1: true } as const;

const parseV1EvalRequest = (value: unknown) =>
  parseEvalRequest(value, 'evalRequest', LEGACY_OPTIONS) as EvalRequest;

const verifyV1EvalRequest = (value: unknown) =>
  verifyEvalRequest(value, LEGACY_OPTIONS);

const parseV1ArtifactManifest = (value: unknown) =>
  parseArtifactManifest(value, 'artifactManifest', LEGACY_OPTIONS) as ArtifactManifest;

const writebackV1 = (session: unknown, manifest: unknown) =>
  applyWriteback(session, manifest, LEGACY_OPTIONS);

const rawHash = (value: unknown): string => sha256Hex(stableStringifyJson(value));

const scope = {
  documentId: 'doc-1',
  workspaceId: 'workspace-1',
  versionId: 'version-7',
  configContextId: 'config-default',
};

const BASE_TOKEN: SourceToken = {
  changesetId: 'cs-base-41',
  journalSeq: 41,
  sessionId: 'session-a',
  branchId: 'branch-main',
};

const BASE_CONFIG: GsConfigContext = {
  configId: 'cfg-default',
  revision: 3,
  variables: { width: 20 },
};

function baseCommand(overrides: Partial<CommandEnvelope> = {}): CommandEnvelope {
  return {
    opId: 'op-feature-41',
    baseRevision: clone(BASE_TOKEN),
    actor: 'actor-a',
    config: clone(BASE_CONFIG),
    groupId: 'group-op-41',
    ...overrides,
  };
}

function baseEvalEnvelope(overrides: Partial<EvalEnvelope> = {}): EvalEnvelope {
  return {
    kernelId: 'trueform',
    kernelVersion: '1.0.0',
    solverId: 'shengmo',
    solverVersion: '0.9.0',
    kernelTolerance: 0.001,
    kernelSeed: 17,
    solverLengthTolerance: 0.0001,
    solverAngleTolerance: 0.00001,
    solverSeed: 23,
    modelingToleranceDigest: 'sha256:modeling-tolerance',
    paramsVersion: 2,
    definitionVersion: 1,
    ...overrides,
  };
}

function baseSession(overrides: Partial<SessionWriteState> = {}): SessionWriteState {
  return {
    gsProtocolVersion: 1,
    resolverVersion: 'gs-resolver-legacy/1',
    sourceToken: clone(BASE_TOKEN),
    command: baseCommand(),
    config: clone(BASE_CONFIG),
    queryResolutionDigest: digestFor(simplePlan()),
    lease: {
      actor: 'actor-a',
      sessionId: BASE_TOKEN.sessionId,
      branchId: BASE_TOKEN.branchId,
      fence: 4,
    },
    ports: {
      'seed:result': {
        contentHash: `sha256:${'a'.repeat(64)}`,
        groupId: 'group-seed',
      },
    },
    writes: 1,
    committedGroups: [
      { groupId: 'group-seed', physicalTxns: 2, ports: ['seed:result'] },
    ],
    ...overrides,
  };
}

function expectGsError(
  fn: () => unknown,
  code: GsProtocolError['code'],
): GsProtocolError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(GsProtocolError);
    const gs = error as GsProtocolError;
    expect(gs.code).toBe(code);
    return gs;
  }
  throw new Error(`Expected GsProtocolError ${code}, but no error was thrown`);
}

// =============================================================================
// Output revision wire canonicalization (F-01)
// =============================================================================

describe('output revision wire canonicalization (F-01)', () => {
  const gsRef = (outputRevision: unknown): Record<string, unknown> => ({
    featureId: 'op-1',
    portId: 'result',
    outputRevision,
  });

  it('accepts canonical decimal wire revisions in range', () => {
    expect(parseGsOutputRef(gsRef('1'))).toEqual(gsRef('1'));
    expect(parseGsOutputRef(gsRef(String(OUTPUT_REVISION_MAX)))).toEqual(
      gsRef(String(OUTPUT_REVISION_MAX)),
    );
  });

  it('rejects non-canonical wire revisions instead of treating them as labels', () => {
    for (const outputRevision of [
      '0',
      '01',
      '1.0',
      '1e3',
      '+1',
      '-1',
      ' 1 ',
      'head',
      'latest',
      '',
      String(OUTPUT_REVISION_MAX + 1),
      String(2 ** 53),
      1,
    ]) {
      expect(() => parseGsOutputRef(gsRef(outputRevision))).toThrow(GsProtocolError);
    }
  });

  it('applies the canonical wire domain to entity provenance', () => {
    const provenance = (outputRevision: unknown): Record<string, unknown> => ({
      ref: { kind: 'face', id: 'face-1' },
      change: 'created',
      outputRevision,
    });
    expect(parseGsEntityProvenance(provenance('1'))).toEqual(provenance('1'));
    expect(
      parseGsEntityProvenance(provenance(String(OUTPUT_REVISION_MAX))),
    ).toEqual(provenance(String(OUTPUT_REVISION_MAX)));

    for (const outputRevision of [
      1,
      0,
      '0',
      '01',
      '1.0',
      'head',
      '',
      String(OUTPUT_REVISION_MAX + 1),
    ]) {
      expectGsError(
        () => parseGsEntityProvenance(provenance(outputRevision)),
        'ERR_ARTIFACT_MANIFEST',
      );
    }
  });

  it('applies the canonical wire domain to op plans', () => {
    for (const outputRevision of ['0', '01', '1.0', 'head', String(OUTPUT_REVISION_MAX + 1)]) {
      expect(() => parseOpPlan([{
        id: 'op-1',
        type: 'create-merge',
        outputRevision,
        creates: [{ kind: 'body', id: 'BODY-1' }],
      }])).toThrow(GsProtocolError);
    }

    expect(() => parseOpPlan([
      {
        id: 'op-1',
        type: 'create-merge',
        outputRevision: '1',
        creates: [{ kind: 'body', id: 'BODY-1' }],
      },
      {
        id: 'op-2',
        type: 'create-merge',
        outputRevision: '1',
        creates: [{ kind: 'body', id: 'BODY-2' }],
      },
    ])).toThrow(GsProtocolError);
  });
});

// =============================================================================
// Query / plan builders
// =============================================================================

let nodeCounter = 0;

function queryNode(
  kind: string,
  fields: Record<string, unknown> = {},
): GsQueryNode {
  nodeCounter += 1;
  const nodeId =
    typeof fields.nodeId === 'string' ? fields.nodeId : `node-${nodeCounter}`;
  const { nodeId: ignored, ...rest } = fields;
  void ignored;
  const canonical = { nodeId, kind, ...rest };
  return { nodeId, kind, queryHash: rawHash(canonical), ...rest };
}

function simplePlan(): GsOpPlan {
  return [
    {
      id: 'op-1',
      type: 'create-merge',
      outputRevision: '1',
      creates: [{ kind: 'body', id: 'BODY-1' }],
    },
  ];
}

/**
 * op1 creates split + merged outputs with an explicit pre-merge -> target map;
 * op2 resolves qCreatedBy/qSplitBy/trackThroughMerge strictly inside the
 * plan's own context.
 */
function op2Plan(): GsOpPlan {
  const source = queryNode('literal', {
    nodeId: 'q-source',
    refs: [
      { kind: 'body', id: 'BODY-PRE' },
      { kind: 'face', id: 'FACE-PRE' },
    ],
  });
  const created = queryNode('createdBy', {
    nodeId: 'q-created',
    geometryOpId: 'op-1',
    entity: 'body',
  });
  const split = queryNode('splitBy', {
    nodeId: 'q-split',
    geometryOpId: 'op-1',
    side: 'front',
    entity: 'face',
  });
  const track = queryNode('trackThroughMerge', {
    nodeId: 'q-track',
    mergeOpId: 'op-1',
    source,
  });
  return [
    {
      id: 'op-1',
      type: 'create-merge',
      outputRevision: '1',
      creates: [
        { kind: 'body', id: 'BODY-1' },
        { kind: 'face', id: 'FACE-FRONT', splitSide: 'front' },
        { kind: 'face', id: 'FACE-BACK', splitSide: 'back' },
        { kind: 'edge', id: 'EDGE-FRONT', splitSide: 'front' },
      ],
      mergeMappings: [
        {
          source: { kind: 'body', id: 'BODY-PRE' },
          targets: [{ kind: 'body', id: 'BODY-1' }],
        },
        {
          source: { kind: 'face', id: 'FACE-PRE' },
          targets: [{ kind: 'face', id: 'FACE-FRONT' }],
        },
      ],
    },
    {
      id: 'op-2',
      type: 'query',
      outputRevision: '2',
      queries: [created, split, track],
    },
  ];
}

function anchorPlan(): {
  plan: GsOpPlan;
  bindings: ResolvedAnchorBinding[];
  anchor: GsQueryNode;
} {
  const created = queryNode('createdBy', {
    nodeId: 'q-created',
    geometryOpId: 'op-1',
    entity: 'body',
  });
  const anchor = queryNode('literal', {
    nodeId: 'anchor-top-plane',
    domain: 'documentAnchor',
    refs: [],
  });
  const plan: GsOpPlan = [
    {
      id: 'op-1',
      type: 'create-merge',
      outputRevision: '1',
      creates: [{ kind: 'body', id: 'BODY-1' }],
    },
    {
      id: 'op-2',
      type: 'query',
      outputRevision: '2',
      queries: [created, anchor],
    },
  ];
  const bindings: ResolvedAnchorBinding[] = [
    {
      queryHash: anchor.queryHash,
      nodeId: anchor.nodeId,
      refs: [{ kind: 'plane', scope: clone(scope), id: 'PLANE-TOP' }],
      diagnostics: [],
    },
  ];
  return { plan, bindings, anchor };
}

function digestFor(
  plan: GsOpPlan,
  bindings: readonly ResolvedAnchorBinding[] = [],
): string {
  return computeGsQueryResolutionDigest(collectQueryHashes(plan), bindings);
}

function requestFor(
  session: SessionWriteState,
  plan: GsOpPlan,
  options: {
    bindings?: ResolvedAnchorBinding[];
    queryResolutionDigest?: string;
    unchangedOutputs?: GsOutputArtifact[];
  } = {},
): Record<string, unknown> {
  const bindings = options.bindings ?? [];
  const digest = digestFor(plan, bindings);
  return {
    gsProtocolVersion: session.gsProtocolVersion,
    resolverVersion: session.resolverVersion,
    sourceToken: clone(session.sourceToken),
    command: clone(session.command),
    config: clone(session.config),
    queryResolutionDigest: options.queryResolutionDigest ?? digest,
    evalEnvelope: baseEvalEnvelope(),
    opPlan: clone(plan),
    resolvedAnchorBindings: clone(bindings),
    ...(options.unchangedOutputs === undefined
      ? {}
      : { unchangedOutputs: clone(options.unchangedOutputs) }),
  };
}

function outputArtifact(
  portId: string,
  content = '{"ok":true}',
  featureId = 'op-1',
): GsOutputArtifact {
  const portName = portId.includes(':') ? portId.slice(portId.indexOf(':') + 1) : 'result';
  return {
    locator: gsContentHash(content),
    portId,
    outputRef: { featureId, portId: portName, outputRevision: '1' },
  };
}

function manifestFor(
  request: EvalRequest,
  dirtyPorts: GsDirtyPort[],
  outputArtifacts: GsOutputArtifact[],
): Record<string, unknown> {
  return {
    gsProtocolVersion: request.gsProtocolVersion,
    resolverVersion: request.resolverVersion,
    sourceToken: clone(request.sourceToken),
    command: clone(request.command),
    config: clone(request.config),
    queryResolutionDigest: request.queryResolutionDigest,
    outputArtifacts: clone(outputArtifacts),
    dirtyPorts: clone(dirtyPorts),
  };
}

// =============================================================================
// Source tokens
// =============================================================================

describe('SourceToken', () => {
  it('round-trips all four fields and preserves the complete key', () => {
    const token = parseSourceToken(BASE_TOKEN);
    expect(token).toEqual(BASE_TOKEN);
    expect(Object.keys(token).sort()).toEqual(
      ['branchId', 'changesetId', 'journalSeq', 'sessionId'].sort(),
    );
    expect(parseSourceToken(JSON.parse(JSON.stringify(token)))).toEqual(token);
    expect(sourceTokenKey(token)).toBe(
      ['cs-base-41', 41, 'session-a', 'branch-main'].join('|'),
    );
    expect(isSourceToken(token)).toBe(true);
  });

  it('rejects missing, null, empty, invalid and unsafe fields', () => {
    for (const field of ['changesetId', 'journalSeq', 'sessionId', 'branchId']) {
      const missing: Record<string, unknown> = { ...BASE_TOKEN };
      delete missing[field];
      expectGsError(() => parseSourceToken(missing), 'ERR_SNAPSHOT_TOKEN');

      const nulled: Record<string, unknown> = { ...BASE_TOKEN, [field]: null };
      expectGsError(() => parseSourceToken(nulled), 'ERR_SNAPSHOT_TOKEN');
    }

    for (const patch of [
      { changesetId: '' },
      { sessionId: '' },
      { branchId: '' },
      { journalSeq: -1 },
      { journalSeq: 1.5 },
      { journalSeq: '7' },
      { journalSeq: Number.NaN },
      { journalSeq: Number.POSITIVE_INFINITY },
      { journalSeq: Number.MAX_SAFE_INTEGER + 2 },
      { extra: 'field' },
    ]) {
      expectGsError(
        () => parseSourceToken({ ...BASE_TOKEN, ...patch }),
        'ERR_SNAPSHOT_TOKEN',
      );
    }

    expect(isSourceToken({ ...BASE_TOKEN, sessionId: '' })).toBe(false);
  });

  it('allows the maximum safe journalSeq', () => {
    const token = { ...BASE_TOKEN, journalSeq: Number.MAX_SAFE_INTEGER };
    expect(parseSourceToken(token).journalSeq).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe('snapshot ordering', () => {
  const early = { ...BASE_TOKEN };
  const late = { ...BASE_TOKEN, journalSeq: 42 };
  const sameEpochTopology = {
    epochs: {
      [sourceTokenKey(early)]: 'epoch-1',
      [sourceTokenKey(late)]: 'epoch-1',
    },
    branchFences: { 'branch-main': 4 },
    expectedBranchFences: { 'branch-main': 4 },
    changesetParents: {},
  };

  it('compares exact equality before any topology lookup', () => {
    expect(compareSourceTokens(early, early)).toEqual({
      relation: 'equal',
      method: 'exact-token',
    });
  });

  it('uses journalSeq only inside a known epoch', () => {
    expect(compareSourceTokens(early, late, sameEpochTopology)).toEqual({
      relation: 'before',
      method: 'journalSeq-within-epoch',
      epoch: 'epoch-1',
    });
    expect(compareSourceTokens(late, early, sameEpochTopology)).toEqual({
      relation: 'after',
      method: 'journalSeq-within-epoch',
      epoch: 'epoch-1',
    });
  });

  it('uses ancestry + fencing across epochs, never raw journalSeq', () => {
    const ancestor = {
      changesetId: 'cs-ancestor',
      journalSeq: 90,
      sessionId: 'session-a',
      branchId: 'branch-main',
    };
    const descendant = {
      changesetId: 'cs-descendant',
      journalSeq: 2,
      sessionId: 'session-a',
      branchId: 'branch-main',
    };
    const topology = {
      epochs: {
        [sourceTokenKey(ancestor)]: 'epoch-old',
        [sourceTokenKey(descendant)]: 'epoch-new',
      },
      branchFences: { 'branch-main': 7 },
      expectedBranchFences: { 'branch-main': 7 },
      changesetParents: { 'cs-descendant': ['cs-ancestor'] },
    };

    const forward = compareSourceTokens(ancestor, descendant, topology);
    expect(forward).toEqual({ relation: 'before', method: 'ancestry+fencing' });
    expect(ancestor.journalSeq > descendant.journalSeq).toBe(true);

    expect(compareSourceTokens(descendant, ancestor, topology)).toEqual({
      relation: 'after',
      method: 'ancestry+fencing',
    });

    expect(
      compareSourceTokens(ancestor, descendant, {
        ...topology,
        branchFences: { 'branch-main': 8 },
        expectedBranchFences: { 'branch-main': 7 },
      }),
    ).toEqual({
      relation: 'fenced',
      method: 'ancestry+fencing',
      branchId: 'branch-main',
    });

    expect(
      compareSourceTokens(ancestor, descendant, {
        ...topology,
        changesetParents: {},
      }),
    ).toEqual({ relation: 'unordered', method: 'ancestry+fencing' });
  });

  it('never falls back to raw journalSeq when epochs are unknown', () => {
    const ancestor = {
      changesetId: 'cs-ancestor',
      journalSeq: 90,
      sessionId: 'session-a',
      branchId: 'branch-main',
    };
    const descendant = {
      changesetId: 'cs-descendant',
      journalSeq: 2,
      sessionId: 'session-a',
      branchId: 'branch-main',
    };
    const topology = {
      branchFences: { 'branch-main': 7 },
      expectedBranchFences: { 'branch-main': 7 },
      changesetParents: { 'cs-descendant': ['cs-ancestor'] },
    };
    const comparison = compareSourceTokens(ancestor, descendant, topology);
    expect(comparison).toEqual({ relation: 'before', method: 'ancestry+fencing' });
    expect(comparison.method).not.toBe('journalSeq-within-epoch');

    expect(compareSourceTokens(ancestor, descendant)).toEqual({
      relation: 'fenced',
      method: 'ancestry+fencing',
      branchId: 'branch-main',
    });
  });
});

// =============================================================================
// Command / eval envelope
// =============================================================================

describe('command and eval envelope', () => {
  it('keeps kernel/solver tolerances and seeds in separated fields', () => {
    const parsed = parseEvalEnvelope(baseEvalEnvelope());
    expect(parsed.kernelTolerance).toBe(0.001);
    expect(parsed.solverLengthTolerance).toBe(0.0001);
    expect(parsed.solverAngleTolerance).toBe(0.00001);
    expect(parsed.kernelSeed).toBe(17);
    expect(parsed.solverSeed).toBe(23);
    expect(parsed.kernelSeed).not.toBe(parsed.solverSeed);
    expect(parsed.modelingToleranceDigest).toBe('sha256:modeling-tolerance');
  });

  it('rejects invalid tolerances, seeds and unknown keys', () => {
    for (const patch of [
      { kernelTolerance: -1 },
      { solverLengthTolerance: Number.NaN },
      { solverAngleTolerance: Number.POSITIVE_INFINITY },
      { kernelSeed: 1.5 },
      { solverSeed: -1 },
      { modelingToleranceDigest: '' },
      { paramsVersion: 1.5 },
      { definitionVersion: 0 },
      { extra: true },
    ]) {
      expectGsError(
        () => parseEvalEnvelope({ ...baseEvalEnvelope(), ...patch }),
        'ERR_GS_REQUEST',
      );
    }

    const missing: Record<string, unknown> = { ...baseEvalEnvelope() };
    delete missing.solverSeed;
    expectGsError(() => parseEvalEnvelope(missing), 'ERR_GS_REQUEST');
  });

  it('parses the command envelope and rejects malformed base revisions', () => {
    expect(parseCommandEnvelope(baseCommand())).toEqual(baseCommand());
    expectGsError(
      () =>
        parseCommandEnvelope({
          ...baseCommand(),
          baseRevision: { ...BASE_TOKEN, journalSeq: -1 },
        }),
      'ERR_SNAPSHOT_TOKEN',
    );
    expectGsError(
      () => parseCommandEnvelope({ ...baseCommand(), config: undefined }),
      'ERR_GS_REQUEST',
    );
    expectGsError(
      () => parseCommandEnvelope({ ...baseCommand(), idempotencyKey: 'x' }),
      'ERR_GS_REQUEST',
    );
  });
});

// =============================================================================
// Op plan / op-local resolution
// =============================================================================

describe('op-local plans', () => {
  it('accepts op2 resolving op1 outputs without any callback shape', () => {
    const plan = op2Plan();
    const parsed = parseOpPlan(plan);
    expect(parsed).toHaveLength(2);
    expect(parsed[1].type).toBe('query');
    if (parsed[1].type !== 'query') throw new Error('expected query op');

    const kinds = parsed[1].queries.map((query) => query.kind);
    expect(kinds).toEqual(['createdBy', 'splitBy', 'trackThroughMerge']);
    expect(kinds).not.toContain('msCallback');
    expect(parsed[1].queries[0].geometryOpId).toBe('op-1');
    expect(parsed[1].queries[1].geometryOpId).toBe('op-1');
    expect(parsed[1].queries[2].mergeOpId).toBe('op-1');
    expect(collectQueryHashes(parsed)).toHaveLength(4);
  });

  it('fails closed on an MS callback query', () => {
    const callback = queryNode('msCallback', {
      nodeId: 'q-ms',
      purpose: 'live briefcase lookup',
    });
    const plan = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [callback],
      },
    ];
    const error = expectGsError(() => parseOpPlan(plan), 'ERR_GS_OP_PLAN');
    expect(error.message).toContain('cannot callback');
  });

  it('rejects forward op references and non-create-merge merge sources', () => {
    const forward = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [
          queryNode('createdBy', {
            nodeId: 'q-forward',
            geometryOpId: 'op-2',
            entity: 'body',
          }),
        ],
      },
      {
        id: 'op-2',
        type: 'create-merge',
        outputRevision: '2',
        creates: [{ kind: 'body', id: 'BODY-2' }],
      },
    ];
    expectGsError(() => parseOpPlan(forward), 'ERR_GS_OP_PLAN');

    const queryMerge = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [
          queryNode('literal', { nodeId: 'q-literal', refs: [] }),
        ],
      },
      {
        id: 'op-2',
        type: 'query',
        outputRevision: '2',
        queries: [
          queryNode('trackThroughMerge', {
            nodeId: 'q-track',
            mergeOpId: 'op-1',
            source: queryNode('literal', { nodeId: 'q-src', refs: [] }),
          }),
        ],
      },
    ];
    expectGsError(() => parseOpPlan(queryMerge), 'ERR_GS_OP_PLAN');
  });

  it('rejects duplicate ids, revisions, nodes and unknown targets', () => {
    expectGsError(
      () =>
        parseOpPlan([
          {
            id: 'op-1',
            type: 'create-merge',
            outputRevision: '1',
            creates: [{ kind: 'body', id: 'BODY-1' }],
          },
          {
            id: 'op-1',
            type: 'create-merge',
            outputRevision: '2',
            creates: [{ kind: 'body', id: 'BODY-2' }],
          },
        ]),
      'ERR_GS_OP_PLAN',
    );

    expectGsError(
      () =>
        parseOpPlan([
          {
            id: 'op-1',
            type: 'create-merge',
            outputRevision: '1',
            creates: [{ kind: 'body', id: 'BODY-1' }],
          },
          {
            id: 'op-2',
            type: 'create-merge',
            outputRevision: '1',
            creates: [{ kind: 'body', id: 'BODY-2' }],
          },
        ]),
      'ERR_GS_OP_PLAN',
    );

    expectGsError(
      () =>
        parseOpPlan([
          {
            id: 'op-1',
            type: 'query',
            outputRevision: '1',
            queries: [
              queryNode('literal', { nodeId: 'dup', refs: [] }),
              queryNode('literal', { nodeId: 'dup', refs: [] }),
            ],
          },
        ]),
      'ERR_GS_OP_PLAN',
    );

    expectGsError(
      () =>
        parseOpPlan([
          {
            id: 'op-1',
            type: 'create-merge',
            outputRevision: '1',
            creates: [{ kind: 'body', id: 'BODY-1' }],
            mergeMappings: [
              {
                source: { kind: 'body', id: 'BODY-PRE' },
                targets: [{ kind: 'body', id: 'BODY-MISSING' }],
              },
            ],
          },
        ]),
      'ERR_GS_OP_PLAN',
    );
  });
});

// =============================================================================
// EvalRequest
// =============================================================================

describe('EvalRequest', () => {
  it('parses a two-op op-local request and verifies its digest', () => {
    const session = baseSession();
    const plan = op2Plan();
    const request = requestFor(session, plan);
    const parsed = parseV1EvalRequest(request);

    expect(parsed.opPlan).toHaveLength(2);
    expect(parsed.sourceToken).toEqual(BASE_TOKEN);
    expect(parsed.command.baseRevision).toEqual(BASE_TOKEN);
    expect(parsed.resolvedAnchorBindings).toEqual([]);
    expect(Object.keys(parsed).some((key) => /callback|briefcase/i.test(key))).toBe(false);

    const verification = verifyV1EvalRequest(parsed);
    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.queryHashes).toHaveLength(4);
      expect(verification.queryResolutionDigest).toBe(parsed.queryResolutionDigest);
    }
  });

  it('rejects callback/briefcase channels and malformed command alignment', () => {
    const session = baseSession();
    const request = requestFor(session, simplePlan());

    expectGsError(
      () => parseV1EvalRequest({ ...request, callbackUrl: 'ws://ms' }),
      'ERR_GS_REQUEST',
    );
    expectGsError(
      () => parseV1EvalRequest({ ...request, briefcaseHandle: 'bc-1' }),
      'ERR_GS_REQUEST',
    );
    expectGsError(
      () =>
        parseV1EvalRequest({
          ...request,
          command: {
            ...(request.command as CommandEnvelope),
            baseRevision: { ...BASE_TOKEN, journalSeq: 40 },
          },
        }),
      'ERR_GS_REQUEST',
    );
    expectGsError(
      () => parseV1EvalRequest({ ...request, config: { ...BASE_CONFIG, revision: 4 } }),
      'ERR_GS_REQUEST',
    );
    expectGsError(
      () => parseV1EvalRequest({ ...request, queryResolutionDigest: 'not-a-digest' }),
      'ERR_GS_REQUEST',
    );
  });

  it('detects a digest that no longer covers the queries/bindings', () => {
    const { plan, bindings } = anchorPlan();
    const session = baseSession();
    const request = requestFor(session, plan, { bindings });
    const parsed = parseV1EvalRequest(request);
    const valid = verifyV1EvalRequest(parsed);
    expect(valid.ok).toBe(true);

    const tampered = clone(parsed);
    tampered.resolvedAnchorBindings[0].refs.push({
      kind: 'plane',
      scope: clone(scope),
      id: 'PLANE-TAMPERED',
    });
    const verification = verifyV1EvalRequest(tampered);
    expect(verification.ok).toBe(false);
    expect(verification).toMatchObject({ reason: 'digest-mismatch' });
    expect(JSON.stringify(verification)).toContain('queryResolutionDigest');
  });

  it('requires exact anchor bindings for document-anchor queries', () => {
    const { plan, bindings, anchor } = anchorPlan();
    const session = baseSession();

    expect(parseV1EvalRequest(requestFor(session, plan, { bindings }))).toBeTruthy();

    expectGsError(
      () => parseV1EvalRequest(requestFor(session, plan, { bindings: [] })),
      'ERR_GS_REQUEST',
    );

    expectGsError(
      () =>
        parseV1EvalRequest(
          requestFor(session, plan, {
            bindings: [{ ...bindings[0], nodeId: 'not-an-anchor' }],
          }),
        ),
      'ERR_GS_REQUEST',
    );

    expectGsError(
      () =>
        parseV1EvalRequest(
          requestFor(session, plan, {
            bindings: [
              {
                ...bindings[0],
                queryHash: rawHash({ different: anchor.nodeId }),
              },
            ],
          }),
        ),
      'ERR_GS_REQUEST',
    );

    const duplicate = requestFor(session, plan, { bindings });
    (duplicate.resolvedAnchorBindings as unknown[]).push(clone(bindings[0]));
    expectGsError(() => parseV1EvalRequest(duplicate), 'ERR_GS_REQUEST');
  });

  it('rejects all malformed snapshot tokens instead of reading head', () => {
    const session = baseSession();
    const request = requestFor(session, simplePlan());
    for (const patch of [
      { journalSeq: -1 },
      { journalSeq: '41' },
      { journalSeq: Number.MAX_SAFE_INTEGER + 2 },
      { changesetId: '' },
    ]) {
      expectGsError(
        () =>
          parseV1EvalRequest({
            ...request,
            sourceToken: { ...BASE_TOKEN, ...patch },
          }),
        'ERR_SNAPSHOT_TOKEN',
      );
    }
  });
});

// =============================================================================
// Writeback
// =============================================================================

describe('writeback rechecks', () => {
  function acceptedSetup(): {
    session: SessionWriteState;
    request: EvalRequest;
    manifest: Record<string, unknown>;
    dirtyPorts: GsDirtyPort[];
  } {
    const session = baseSession();
    const plan = simplePlan();
    const request = parseV1EvalRequest(
      requestFor(session, plan, {
        queryResolutionDigest: digestFor(plan),
      }),
    );
    const dirtyPorts: GsDirtyPort[] = [
      { portId: 'op-1:result', content: '{"ok":true}' },
    ];
    const manifest = manifestFor(
      request,
      dirtyPorts,
      [outputArtifact('op-1:result')],
    );
    return { session, request, manifest, dirtyPorts };
  }

  it('accepts the current base and writes only declared dirty ports', () => {
    const { session, manifest, dirtyPorts } = acceptedSetup();
    const before = clone(session);
    const outcome = writebackV1(session, manifest);

    expect(outcome.accepted).toBe(true);
    if (!outcome.accepted) throw new Error('expected accepted writeback');
    expect(outcome.writes).toBe(dirtyPorts.length);
    expect(outcome.reason).toBeNull();
    expect(outcome.writtenPorts).toEqual(['op-1:result']);
    expect(outcome.physicalTxns).toBe(2);
    expect(outcome.logicalGroups).toBe(1);

    expect(session).toEqual(before);
    expect(outcome.nextSession).not.toBe(session);
    expect(outcome.nextSession.ports?.['seed:result']).toEqual(
      before.ports?.['seed:result'],
    );
    expect(outcome.nextSession.ports?.['op-1:result']?.groupId).toBe(
      'group-op-41',
    );
    expect(outcome.nextSession.writes).toBe((before.writes ?? 0) + dirtyPorts.length);
    const lastGroup = outcome.nextSession.committedGroups?.at(-1);
    expect(lastGroup).toEqual({
      groupId: 'group-op-41',
      physicalTxns: 2,
      ports: ['op-1:result'],
    });
  });

  it('rejects every stale-base event with zero writes', () => {
    const expectedDetails: Record<string, string[]> = {
      'new-op': ['journalSeq', 'command'],
      undo: ['journalSeq'],
      push: ['changesetId', 'journalSeq'],
      'config-change': ['journalSeq', 'config'],
      'lease-handoff': ['journalSeq', 'lease'],
    };

    for (const [event, details] of Object.entries(expectedDetails)) {
      const { session, manifest } = acceptedSetup();
      session.sourceToken.journalSeq += 1;
      if (event === 'new-op') {
        session.command = { ...session.command, opId: 'op-concurrent' };
      } else if (event === 'push') {
        session.sourceToken.changesetId = 'cs-push-42';
      } else if (event === 'config-change') {
        session.config = { ...session.config, revision: session.config.revision + 1 };
      } else if (event === 'lease-handoff') {
        session.lease = {
          ...session.lease,
          actor: 'actor-b',
          fence: session.lease.fence + 1,
        };
      }

      const before = clone(session);
      const outcome = writebackV1(session, manifest);
      expect(outcome.accepted, event).toBe(false);
      expect(outcome.writes, event).toBe(0);
      expect(outcome.reason, event).toBe('stale');
      for (const detail of details) {
        expect(outcome.details, `${event}:${detail}`).toContain(detail);
      }
      expect(outcome.nextSession, event).toBeNull();
      expect(session, event).toEqual(before);
      expect((session as unknown as Record<string, unknown>).ports, event).toEqual(
        before.ports,
      );
    }
  });

  it('rejects a changed query digest and undeclared outputs', () => {
    const digestSetup = acceptedSetup();
    digestSetup.session.queryResolutionDigest = `sha256:${'0'.repeat(64)}`;
    const digestOutcome = writebackV1(
      digestSetup.session,
      digestSetup.manifest,
    );
    expect(digestOutcome.accepted).toBe(false);
    expect(digestOutcome.writes).toBe(0);
    expect(digestOutcome.reason).toBe('stale');
    expect(digestOutcome.details).toContain('queryResolutionDigest');

    const undeclaredSetup = acceptedSetup();
    const undeclaredManifest = clone(undeclaredSetup.manifest);
    (undeclaredManifest.dirtyPorts as GsDirtyPort[]).push({
      portId: 'ghost:result',
      content: '{}',
    });
    const before = clone(undeclaredSetup.session);
    const undeclaredOutcome = writebackV1(
      undeclaredSetup.session,
      undeclaredManifest,
    );
    expect(undeclaredOutcome.accepted).toBe(false);
    expect(undeclaredOutcome.writes).toBe(0);
    expect(undeclaredOutcome.reason).toBe('undeclared-output');
    expect(undeclaredOutcome.details).toContain('ghost:result');
    expect(undeclaredSetup.session).toEqual(before);
    expect(undeclaredOutcome.nextSession).toBeNull();
  });

  it('rejected writeback does not create mutable containers', () => {
    const setup = acceptedSetup();
    const session = clone(setup.session);
    delete session.ports;
    delete session.committedGroups;
    delete session.writes;
    session.sourceToken.journalSeq += 1;

    const outcome = writebackV1(session, setup.manifest);
    expect(outcome.accepted).toBe(false);
    expect(outcome.writes).toBe(0);
    expect('ports' in session).toBe(false);
    expect('committedGroups' in session).toBe(false);
    expect('writes' in session).toBe(false);
  });

  it('rejects malformed manifests with content-hash mismatches and duplicates', () => {
    const { session, manifest } = acceptedSetup();

    const tampered = clone(manifest);
    (tampered.dirtyPorts as GsDirtyPort[])[0].contentHash = gsContentHash('other');
    expectGsError(() => parseV1ArtifactManifest(tampered), 'ERR_ARTIFACT_MANIFEST');
    const tamperedOutcome = writebackV1(session, tampered);
    expect(tamperedOutcome.accepted).toBe(false);
    expect(tamperedOutcome.writes).toBe(0);
    expect(tamperedOutcome.reason).toBe('invalid-manifest');

    const duplicate = clone(manifest);
    (duplicate.outputArtifacts as GsOutputArtifact[]).push(
      outputArtifact('op-1:result'),
    );
    expectGsError(() => parseV1ArtifactManifest(duplicate), 'ERR_ARTIFACT_MANIFEST');
    expect(writebackV1(session, duplicate).reason).toBe('invalid-manifest');

    const badLocator = clone(manifest);
    (badLocator.outputArtifacts as GsOutputArtifact[])[0].locator = 'sha256:xyz';
    expectGsError(() => parseV1ArtifactManifest(badLocator), 'ERR_ARTIFACT_MANIFEST');
  });

  it('keeps unchanged outputs declared without rematerializing them', () => {
    const session = baseSession();
    const plan = simplePlan();
    const request = parseV1EvalRequest(
      requestFor(session, plan, { queryResolutionDigest: digestFor(plan) }),
    );
    const unchanged: GsOutputArtifact = {
      ...outputArtifact('op-0:result', '{"unchanged":true}', 'op-0'),
      unchanged: true,
      content: '{"unchanged":true}',
    };
    const manifest = manifestFor(
      request,
      [{ portId: 'op-1:result', content: '{"ok":true}' }],
      [outputArtifact('op-1:result'), unchanged],
    );
    const parsed = parseV1ArtifactManifest(manifest);
    expect(parsed.outputArtifacts.map((artifact) => artifact.portId).sort()).toEqual([
      'op-0:result',
      'op-1:result',
    ]);
    expect(parsed.dirtyPorts.map((port) => port.portId)).toEqual(['op-1:result']);

    const outcome = writebackV1(session, parsed);
    expect(outcome.accepted).toBe(true);
    if (!outcome.accepted) throw new Error('expected accepted writeback');
    expect(outcome.writes).toBe(1);
    expect(outcome.nextSession.ports?.['op-0:result']).toBeUndefined();
    expect(outcome.nextSession.ports?.['op-1:result']).toBeDefined();
  });

  it('accepts an empty dirty set as a zero-write logical group', () => {
    const { session, manifest } = acceptedSetup();
    const empty = clone(manifest);
    empty.dirtyPorts = [];
    const outcome = writebackV1(session, empty);
    expect(outcome.accepted).toBe(true);
    if (!outcome.accepted) throw new Error('expected accepted writeback');
    expect(outcome.writes).toBe(0);
    expect(outcome.physicalTxns).toBe(0);
    expect(outcome.logicalGroups).toBe(0);
  });
});

// =============================================================================
// Materialization / budget
// =============================================================================

describe('materialization and bytes budget', () => {
  const first = '{"a":1}';
  const second = '{"b":2}';

  it('deduplicates byte-identical content and fits the declared budget', () => {
    const ports: GsDirtyPort[] = [
      { portId: 'op-1:result', content: first },
      { portId: 'op-2:result', content: second, contentHash: gsContentHash(second) },
      { portId: 'op-2:alias', content: first },
    ];
    const rawBytes = [first, second, first].reduce(
      (sum, content) => sum + gsUtf8ByteLength(content),
      0,
    );
    const uniqueBytes = gsUtf8ByteLength(first) + gsUtf8ByteLength(second);
    expect(rawBytes).toBeGreaterThan(uniqueBytes);

    const result = materializeDirtyPorts(ports, uniqueBytes);
    expect(result.accepted).toBe(true);
    if (!result.accepted) throw new Error('expected accepted materialization');
    expect(result.writes).toBe(2);
    expect(result.dirtyPortCount).toBe(3);
    expect(result.measuredBytes).toBe(uniqueBytes);
    expect(result.budget).toBe(uniqueBytes);
    expect(result.materialized).toHaveLength(2);
    expect(result.materialized.flatMap((artifact) => artifact.portIds).sort()).toEqual(
      ['op-1:result', 'op-2:alias', 'op-2:result'].sort(),
    );
    expect(
      result.materialized.some((artifact) => artifact.portIds.includes('op-2:alias')),
    ).toBe(true);
  });

  it('fails closed when unique bytes exceed the budget', () => {
    const ports: GsDirtyPort[] = [
      { portId: 'op-1:result', content: first },
      { portId: 'op-2:result', content: second },
    ];
    const uniqueBytes = gsUtf8ByteLength(first) + gsUtf8ByteLength(second);
    const result = materializeDirtyPorts(ports, uniqueBytes - 1);
    expect(result.accepted).toBe(false);
    expect(result.writes).toBe(0);
    expect(result.reason).toBe('budget-exceeded');
    expect(result.measuredBytes).toBe(uniqueBytes);
    expect(result.measuredBytes).toBeGreaterThan(result.budget);
    expect(result.materialized).toEqual([]);
  });

  it('accounts for rematerialized/reformatted content instead of hiding it', () => {
    const reformatted = JSON.stringify(JSON.parse(first), null, 2);
    const unchanged: GsOutputArtifact = {
      ...outputArtifact('op-0:result', '{"unchanged":true}', 'op-0'),
      unchanged: true,
      content: '{"unchanged":true}',
    };
    const budget =
      gsUtf8ByteLength(first) + gsUtf8ByteLength(second);
    const bloated: GsDirtyPort[] = [
      { portId: 'op-1:result', content: first },
      { portId: 'op-2:result', content: second },
      { portId: 'op-2:reformatted', content: reformatted },
    ];
    expect(
      bloated.reduce(
        (sum, port) => sum + gsUtf8ByteLength(port.content),
        0,
      ),
    ).toBeGreaterThan(budget);

    const result = materializeDirtyPorts(bloated, budget);
    expect(result.accepted).toBe(false);
    expect(result.reason).toBe('budget-exceeded');
    expect(result.measuredBytes).toBeGreaterThan(result.budget);
    expect(result.materialized).toEqual([]);
    expect(
      result.materialized.some((artifact) =>
        artifact.portIds.includes(unchanged.portId),
      ),
    ).toBe(false);
  });

  it('rejects invalid budgets and invalid artifacts with zero writes', () => {
    for (const budget of [-1, 1.5, Number.NaN, '14', null]) {
      const result = materializeDirtyPorts(
        [{ portId: 'op-1:result', content: first }],
        budget,
      );
      expect(result.accepted).toBe(false);
      expect(result.writes).toBe(0);
      expect(result.reason).toBe('invalid-budget');
    }

    const mismatch = materializeDirtyPorts(
      [
        {
          portId: 'op-1:result',
          content: first,
          contentHash: gsContentHash(second),
        },
      ],
      100,
    );
    expect(mismatch.accepted).toBe(false);
    expect(mismatch.reason).toBe('invalid-artifact');
    expect(mismatch.writes).toBe(0);

    const duplicate = materializeDirtyPorts(
      [
        { portId: 'op-1:result', content: first },
        { portId: 'op-1:result', content: second },
      ],
      100,
    );
    expect(duplicate.accepted).toBe(false);
    expect(duplicate.reason).toBe('invalid-artifact');
  });

  it('measures UTF-8 bytes deterministically', () => {
    expect(gsUtf8ByteLength('')).toBe(0);
    expect(gsUtf8ByteLength('abc')).toBe(3);
    expect(gsUtf8ByteLength('天工开物')).toBe(12);
    expect(gsContentHash('abc')).toBe(
      `sha256:${'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'}`,
    );
    expect(gsContentHash('天工开物')).toBe(gsContentHash('天工开物'));
  });
});

// =============================================================================
// Fault / partial semantics
// =============================================================================

describe('fault and partial outcomes', () => {
  const lastHealthy = {
    locator: `sha256:${'b'.repeat(64)}`,
    portId: 'op-crash:result',
    outputRef: {
      featureId: 'op-crash',
      portId: 'result',
      outputRevision: '8',
    },
    retained: true,
    consumableAsCurrent: false,
  };

  function faultedOutcome(): GsOpOutcome {
    return {
      opId: 'op-crash',
      status: 'faulted',
      savepoint: 'rolled-back',
      partialDisposition: 'none',
      partialOutputValid: false,
      currentOutput: null,
      writes: 0,
      lastHealthy,
    };
  }

  it('keeps last-healthy output retained but non-consumable on fault', () => {
    const parsed = parseGsOpOutcome(faultedOutcome());
    expect(parsed.status).toBe('faulted');
    expect(parsed.currentOutput).toBeNull();
    expect(parsed.lastHealthy).toEqual(lastHealthy);
    expect(evaluateGsOutputValidity(parsed)).toEqual({
      disposition: 'none',
      valid: false,
      consumable: false,
      reason: 'faulted',
    });
  });

  it('rejects faulted outcomes that claim writes, outputs or partial validity', () => {
    const base = faultedOutcome();
    for (const patch of [
      { writes: 1 },
      { currentOutput: outputArtifact('op-crash:result') },
      { partialOutputValid: true },
      { savepoint: 'committed' },
      { partialDisposition: 'savepoint-committed' },
      {
        lastHealthy: { ...lastHealthy, retained: false },
      },
      {
        lastHealthy: { ...lastHealthy, consumableAsCurrent: true },
      },
    ]) {
      expectGsError(
        () => parseGsOpOutcome({ ...base, ...patch }),
        'ERR_GS_OUTCOME',
      );
    }
  });

  it('makes diagnostic-only partials non-persistent and non-consumable', () => {
    const diagnosticOnly = parseGsOpOutcome({
      opId: 'op-partial',
      status: 'succeeded',
      savepoint: 'committed',
      partialDisposition: 'diagnostic-only',
      partialOutputValid: false,
      currentOutput: null,
      writes: 0,
    });
    expect(evaluateGsOutputValidity(diagnosticOnly)).toEqual({
      disposition: 'diagnostic-only',
      valid: false,
      consumable: false,
      reason: 'diagnostic-only',
    });

    expectGsError(
      () =>
        parseGsOpOutcome({
          opId: 'op-partial',
          status: 'succeeded',
          savepoint: 'committed',
          partialDisposition: 'diagnostic-only',
          partialOutputValid: true,
          currentOutput: outputArtifact('op-partial:result'),
          writes: 0,
        }),
      'ERR_GS_OUTCOME',
    );
  });

  it('allows only savepoint-committed partials to become current', () => {
    const committed = parseGsOpOutcome({
      opId: 'op-partial',
      status: 'succeeded',
      savepoint: 'committed',
      partialDisposition: 'savepoint-committed',
      partialOutputValid: true,
      currentOutput: outputArtifact('op-partial:result'),
      writes: 1,
    });
    expect(evaluateGsOutputValidity(committed)).toEqual({
      disposition: 'savepoint-committed',
      valid: true,
      consumable: true,
    });

    expectGsError(
      () =>
        parseGsOpOutcome({
          opId: 'op-partial',
          status: 'succeeded',
          savepoint: 'committed',
          partialDisposition: 'savepoint-committed',
          partialOutputValid: false,
          currentOutput: outputArtifact('op-partial:result'),
          writes: 1,
        }),
      'ERR_GS_OUTCOME',
    );
  });

  it('validates crash-only worker receipts without spawning a process', () => {
    const receipt = parseGsWorkerFaultReceipt({
      outcome: 'exact-target',
      workerAlive: false,
      hostAlive: true,
      otherSessionsAlive: true,
      writes: 0,
      op: faultedOutcome(),
    });
    expect(receipt.workerAlive).toBe(false);
    expect(receipt.hostAlive).toBe(true);
    expect(receipt.op.status).toBe('faulted');
    expect(receipt.op.lastHealthy?.retained).toBe(true);

    for (const patch of [
      { workerAlive: true },
      { hostAlive: false },
      { otherSessionsAlive: false },
      { writes: 1 },
      { outcome: 'some-other-target' },
      { op: { ...faultedOutcome(), status: 'succeeded', savepoint: 'committed' } },
    ]) {
      expectGsError(
        () =>
          parseGsWorkerFaultReceipt({
            outcome: 'exact-target',
            workerAlive: false,
            hostAlive: true,
            otherSessionsAlive: true,
            writes: 0,
            op: faultedOutcome(),
            ...patch,
          }),
        'ERR_GS_OUTCOME',
      );
    }
  });
});

// =============================================================================
// Snapshot-consistent reads
// =============================================================================

describe('snapshot-consistent reads', () => {
  const token1 = clone(BASE_TOKEN);
  const entities1: GsEntityRef[] = [
    { kind: 'body', id: 'BODY-SNAPSHOT-1' },
    { kind: 'face', id: 'FACE-SNAPSHOT-1' },
  ];
  const entities2: GsEntityRef[] = [{ kind: 'body', id: 'BODY-SNAPSHOT-2' }];

  function readSession(): GsReadSession {
    return {
      sourceToken: clone(token1),
      snapshots: [{ token: clone(token1), entities: clone(entities1) }],
    };
  }

  function advance(session: GsReadSession, withSnapshot: boolean): SourceToken {
    session.sourceToken.journalSeq += 1;
    const next = clone(session.sourceToken);
    if (withSnapshot) {
      session.snapshots?.push({ token: clone(next), entities: clone(entities2) });
    }
    return next;
  }

  it('pins an MVCC read at its captured token during a concurrent write', () => {
    const session = readSession();
    const read = readConsistent(session, {
      mode: 'mvccPinned',
      advance: () => {
        advance(session, true);
      },
    });
    expect(read.status).toBe('resolved');
    if (read.status !== 'resolved') throw new Error('expected resolved read');
    expect(read.mode).toBe('mvccPinned');
    expect(read.token).toEqual(token1);
    expect(read.entities).toEqual(entities1);
    expect(read.advancedDuringRead).toBe(true);
    expect(read.retries).toBe(0);
    expect(read.writes).toBe(0);
    expect(parseSourceToken(read.token)).toEqual(token1);
    expect(sourceTokenKey(session.sourceToken)).not.toBe(sourceTokenKey(token1));
  });

  it('retries a recheck read once at the advanced token', () => {
    const session = readSession();
    let advancedToken: SourceToken | undefined;
    const read = readConsistent(session, {
      mode: 'recheckAndRetry',
      advance: () => {
        advancedToken = advance(session, true);
      },
    });
    expect(read.status).toBe('resolved');
    if (read.status !== 'resolved') throw new Error('expected resolved read');
    expect(advancedToken).toBeDefined();
    expect(read.token).toEqual(advancedToken);
    expect(read.entities).toEqual(entities2);
    expect(read.retries).toBe(1);
    expect(read.advancedDuringRead).toBe(true);
    expect(read.writes).toBe(0);
    expect(parseSourceToken(read.token)).toEqual(advancedToken);
  });

  it('resolves a recheck read without concurrency and no retry', () => {
    const session = readSession();
    const read = readConsistent(session, {
      mode: 'recheckAndRetry',
      advance: () => {},
    });
    expect(read.status).toBe('resolved');
    if (read.status !== 'resolved') throw new Error('expected resolved read');
    expect(read.token).toEqual(token1);
    expect(read.entities).toEqual(entities1);
    expect(read.retries).toBe(0);
    expect(read.advancedDuringRead).toBe(false);
  });

  it('fails closed when snapshots are missing or a retry is unavailable', () => {
    const missing = readConsistent(
      { sourceToken: clone(token1), snapshots: [] },
      { mode: 'mvccPinned' },
    );
    expect(missing).toEqual({
      status: 'rejected',
      reason: 'snapshot-missing',
      writes: 0,
      entities: [],
    });

    const session = readSession();
    const retry = readConsistent(session, {
      mode: 'recheckAndRetry',
      advance: () => {
        advance(session, false);
      },
    });
    expect(retry).toEqual({
      status: 'rejected',
      reason: 'snapshot-missing-on-retry',
      writes: 0,
      entities: [],
    });
  });

  it('rejects unpinned mixed-revision reads but allows the control read', () => {
    const control = readSession();
    const ok = readConsistent(control, { mode: 'unpinned', advance: () => {} });
    expect(ok.status).toBe('resolved');
    if (ok.status !== 'resolved') throw new Error('expected resolved read');
    expect(ok.entities).toEqual(entities1);

    const session = readSession();
    const mixed = readConsistent(session, {
      mode: 'unpinned',
      advance: () => {
        advance(session, true);
      },
    });
    expect(mixed).toEqual({
      status: 'rejected',
      reason: 'mixed-revision',
      writes: 0,
      entities: [],
    });
  });

  it('rejects unsupported read modes', () => {
    expectGsError(
      () =>
        readConsistent(readSession(), {
          mode: 'eventual' as 'unpinned',
        }),
      'ERR_GS_READ',
    );
  });
});

describe('clone safety for prototype-named keys', () => {
  it('keeps own __proto__ variable keys in a parsed command config', () => {
    const config = JSON.parse(
      '{"configId":"cfg-default","revision":3,"variables":{"__proto__":{"polluted":true},"width":20}}',
    ) as GsConfigContext;

    const parsed = parseCommandEnvelope({ ...baseCommand(), config });
    expect(Object.prototype.hasOwnProperty.call(parsed.config.variables, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(parsed.config.variables)).toBe(Object.prototype);
    expect(parsed.config.variables?.width).toBe(20);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});

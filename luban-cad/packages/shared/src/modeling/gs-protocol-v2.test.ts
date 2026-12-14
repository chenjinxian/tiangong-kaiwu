/**
 * GS protocol v2 hardening tests (ADR-MAP-19 / RT-08/10/11).
 *
 * These are pure contract tests. They do not start a GS process, call a
 * backend/RPC, touch BIS or enable any product path. GSP-P0Q/P1 and the
 * op-owned materializedParams placement are exercised here.
 */
import { describe, expect, it } from 'vitest';
import {
  applyWriteback,
  collectQueryHashesV2,
  type CommandEnvelope,
  computeGsQueryResolutionDigest,
  computeGsQueryResolutionDigestV2,
  type EvalEnvelope,
  type GsConfigContext,
  gsContentHash,
  GsProtocolError,
  type GsQueryNode,
  type GsQueryNodeV2,
  parseArtifactManifest,
  parseEvalRequest,
  parseOpPlan,
  type SessionWriteState,
  type SourceToken,
  verifyEvalRequest,
} from './gs-protocol.js';
import { buildParamsEnvelope } from './params-envelope.js';
import {
  querySubtreeHashV2,
  type ResolvedAnchorBindingV2,
  type ResolvedOutputAnchorBindingV2,
  validateResolvedAnchorBindingsV2,
} from './query-v2.js';
import { stableStringifyJson } from './canonical-json.js';
import { sha256Hex } from './sha256.js';

// =============================================================================
// Deterministic fixtures
// =============================================================================

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const rawHash = (value: unknown): string => sha256Hex(stableStringifyJson(value));

const lbid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const qnd = (seed: number): string => `qnd_${seed.toString(16).padStart(32, '0')}`;

const RESOLVER_VERSION = 'q7-resolver/1';

const refScope = {
  documentRef: { documentToken: 'doc-token-1' },
  workspaceRef: { workspaceId: 'workspace-uuid-1', kind: 'partStudio' },
  versionRef: { kind: 'pinned', changesetId: 'cs-base-41' },
  configContext: { mode: 'default' },
};

const identityScope = {
  documentRef: { documentToken: 'doc-token-1' },
  workspaceRef: { workspaceId: 'workspace-uuid-1', workspaceKind: 'partStudio' },
  versionRef: { kind: 'pinned', changesetId: 'cs-base-41' },
  configContext: { mode: 'default' },
};

/** v1 identity RefScope (identity.ts spelling); legacy conformance only. */
const legacyScope = {
  documentId: 'doc-1',
  workspaceId: 'workspace-1',
  versionId: 'version-7',
  configContextId: 'config-default',
};

const faceRefV2 = {
  kind: 'face',
  refVersion: 2,
  scope: refScope,
  bodyId: lbid(100),
  faceId: lbid(1),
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

/** Document-anchor literal node, v2 identity scope, strict QuerySpecV2. */
function literalAnchorNode(seed = 1): Record<string, unknown> {
  return {
    version: 1,
    nodeId: qnd(seed),
    kind: 'literal',
    anchor: 'MS',
    refs: [clone(faceRefV2)],
  };
}

function specOf(node: Record<string, unknown>): Record<string, unknown> {
  return { queryVersion: 2, query: node };
}

function gsQueryNode(spec: Record<string, unknown>): GsQueryNodeV2 {
  return {
    nodeVersion: 2,
    kind: spec.query.kind as GsQueryNodeV2['kind'],
    spec: spec as never,
  };
}

function anchorBindingsFor(
  node: Record<string, unknown>,
  refs: readonly unknown[] = [clone(faceRefV2)],
): ResolvedAnchorBindingV2[] {
  return [
    {
      queryHash: querySubtreeHashV2(node),
      nodeId: node.nodeId as never,
      refs: refs as never,
      diagnostics: [],
    },
  ];
}

function planV2(): readonly Record<string, unknown>[] {
  return [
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
      queries: [gsQueryNode(specOf(literalAnchorNode()))],
    },
  ];
}

function digestV2(
  plan: unknown,
  bindings: readonly ResolvedAnchorBindingV2[] = [],
  outputBindings: readonly ResolvedOutputAnchorBindingV2[] = [],
): string {
  return computeGsQueryResolutionDigestV2(
    plan as never,
    bindings,
    outputBindings,
  );
}

function requestV2(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const plan = planV2();
  const bindings = anchorBindingsFor(literalAnchorNode());
  return {
    gsProtocolVersion: 2,
    resolverVersion: RESOLVER_VERSION,
    sourceToken: clone(BASE_TOKEN),
    command: baseCommand(),
    config: clone(BASE_CONFIG),
    queryResolutionDigest: digestV2(plan, bindings),
    evalEnvelope: baseEvalEnvelope(),
    opPlan: clone(plan),
    resolvedAnchorBindings: clone(bindings),
    ...overrides,
  };
}

function outputArtifact(portId: string, content = '{"ok":true}') {
  const portName = portId.includes(':')
    ? portId.slice(portId.indexOf(':') + 1)
    : 'result';
  return {
    locator: gsContentHash(content),
    portId,
    outputRef: { featureId: 'op-1', portId: portName, outputRevision: '1' },
  };
}

function manifestV2(
  request: Record<string, unknown>,
  options: {
    dirtyPorts?: { portId: string; content: string }[];
    outputArtifacts?: ReturnType<typeof outputArtifact>[];
  } = {},
): Record<string, unknown> {
  return {
    gsProtocolVersion: 2,
    resolverVersion: request.resolverVersion,
    sourceToken: clone(request.sourceToken),
    command: clone(request.command),
    config: clone(request.config),
    queryResolutionDigest: request.queryResolutionDigest,
    outputArtifacts: clone(
      options.outputArtifacts ?? [outputArtifact('op-2:result')],
    ),
    dirtyPorts: clone(
      options.dirtyPorts ?? [{ portId: 'op-2:result', content: '{"ok":true}' }],
    ),
  };
}

function baseSessionV2(
  overrides: Partial<SessionWriteState> = {},
): SessionWriteState {
  const plan = planV2();
  const bindings = anchorBindingsFor(literalAnchorNode());
  return {
    gsProtocolVersion: 2,
    resolverVersion: RESOLVER_VERSION,
    sourceToken: clone(BASE_TOKEN),
    command: baseCommand(),
    config: clone(BASE_CONFIG),
    queryResolutionDigest: digestV2(plan, bindings),
    lease: {
      actor: 'actor-a',
      sessionId: BASE_TOKEN.sessionId,
      branchId: BASE_TOKEN.branchId,
      fence: 4,
    },
    ports: {},
    writes: 0,
    committedGroups: [],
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

function verificationOf(value: unknown) {
  return verifyEvalRequest(value);
}

// =============================================================================
// 1. gsProtocolVersion discriminator
// =============================================================================

describe('gsProtocolVersion discriminator', () => {
  it('accepts the v2 product family and preserves resolverVersion', () => {
    const parsed = parseEvalRequest(requestV2());
    expect(parsed.gsProtocolVersion).toBe(2);
    expect(parsed.resolverVersion).toBe(RESOLVER_VERSION);
    expect(verificationOf(requestV2())).toMatchObject({
      ok: true,
      gsProtocolVersion: 2,
      resolverVersion: RESOLVER_VERSION,
    });
  });

  it('fails closed when gsProtocolVersion is absent, null, unknown or mis-typed', () => {
    for (const patch of [
      { gsProtocolVersion: undefined },
      { gsProtocolVersion: null },
      { gsProtocolVersion: 0 },
      { gsProtocolVersion: 3 },
      { gsProtocolVersion: '2' },
      { gsProtocolVersion: true },
    ]) {
      expectGsError(
        () => parseEvalRequest({ ...requestV2(), ...patch }),
        'ERR_GS_PROTOCOL_VERSION',
      );
    }
  });

  it('rejects v1 by default; legacy v1 requires an explicit read-only opt-in', () => {
    const legacy = legacyRequest();
    expectGsError(
      () => parseEvalRequest(legacy),
      'ERR_GS_PROTOCOL_VERSION',
    );
    const parsed = parseEvalRequest(legacy, 'evalRequest', {
      allowLegacyV1: true,
    });
    expect(parsed.gsProtocolVersion).toBe(1);
    expect(parsed.resolverVersion).toBe('gs-resolver-legacy/1');

    expect(verificationOf(legacy)).toMatchObject({
      ok: false,
      reason: 'invalid-request',
    });
    expect(
      verifyEvalRequest(legacy, { allowLegacyV1: true }),
    ).toMatchObject({ ok: true, gsProtocolVersion: 1 });
  });

  it('does not accept a v1-only field in the v2 family', () => {
    expectGsError(
      () =>
        parseEvalRequest(
          requestV2({ resolvedRefs: [clone(faceRefV2)] }),
        ),
      'ERR_GS_REQUEST',
    );
  });
});

// =============================================================================
// 2. resolverVersion echo
// =============================================================================

describe('resolverVersion echo', () => {
  it('fails closed when resolverVersion is missing or malformed', () => {
    for (const patch of [
      { resolverVersion: undefined },
      { resolverVersion: '' },
      { resolverVersion: 1 },
      { resolverVersion: null },
    ]) {
      expectGsError(
        () => parseEvalRequest({ ...requestV2(), ...patch }),
        'ERR_GS_REQUEST',
      );
    }
  });

  it('requires resolverVersion in the ArtifactManifest echo', () => {
    const request = parseEvalRequest(requestV2());
    const manifest = manifestV2(request);
    expect(parseArtifactManifest(manifest)).toMatchObject({
      gsProtocolVersion: 2,
      resolverVersion: RESOLVER_VERSION,
    });

    const missing = clone(manifest);
    delete missing.resolverVersion;
    expectGsError(
      () => parseArtifactManifest(missing),
      'ERR_ARTIFACT_MANIFEST',
    );

    expectGsError(
      () =>
        parseArtifactManifest({ ...manifest, resolverVersion: '' }),
      'ERR_ARTIFACT_MANIFEST',
    );
  });

  it('rejects writeback when the current resolver version differs', () => {
    const session = baseSessionV2();
    const manifest = manifestV2(parseEvalRequest(requestV2()));
    const outcome = applyWriteback(session, manifest);
    expect(outcome.accepted).toBe(true);

    const advanced = baseSessionV2({
      resolverVersion: 'q7-resolver/2',
    });
    const stale = applyWriteback(advanced, manifest);
    expect(stale.accepted).toBe(false);
    expect(stale.writes).toBe(0);
    expect(stale.reason).toBe('stale');
    expect(stale.details).toContain('resolverVersion');
    expect(stale.nextSession).toBeNull();
  });

  it('rejects a session without a protocol/resolver family as invalid', () => {
    const manifest = manifestV2(parseEvalRequest(requestV2()));
    const session = clone(baseSessionV2()) as unknown as Record<string, unknown>;
    delete session.gsProtocolVersion;
    delete session.resolverVersion;
    const outcome = applyWriteback(session, manifest);
    expect(outcome.accepted).toBe(false);
    expect(outcome.writes).toBe(0);
    expect(outcome.reason).toBe('invalid-session');
    expect(outcome.details).toEqual(
      expect.arrayContaining(['gsProtocolVersion', 'resolverVersion']),
    );
  });
});

// =============================================================================
// 3. strict GsQueryNodeV2
// =============================================================================

describe('strict GsQueryNodeV2', () => {
  it('carries a strict QuerySpecV2 subtree with a recomputed hash', () => {
    const plan = parseOpPlan(planV2());
    const queryOp = plan[1];
    expect(queryOp.type).toBe('query');
    if (queryOp.type !== 'query') throw new Error('expected query op');
    const node = queryOp.queries[0];
    expect(node.nodeVersion).toBe(2);
    expect(node.kind).toBe('literal');
    expect(node.spec.queryVersion).toBe(2);
    expect(node.spec.query.nodeId).toBe(qnd(1));
    expect(Object.prototype.hasOwnProperty.call(node, 'queryHash')).toBe(false);
    expect(collectQueryHashesV2(plan)).toEqual([
      querySubtreeHashV2(literalAnchorNode()),
    ]);
  });

  it('rejects self-declared queryHash/nodeId and other unknown wrapper keys', () => {
    for (const extra of [
      { queryHash: rawHash({ forged: true }) },
      { nodeId: qnd(1) },
      { payload: { anything: true } },
      { materializedParams: buildParamsEnvelope({ width: 10 }) },
    ]) {
      expectGsError(
        () => parseOpPlan([
          {
            id: 'op-1',
            type: 'query',
            outputRevision: '1',
            queries: [{ ...gsQueryNode(specOf(literalAnchorNode())), ...extra }],
          },
        ]),
        'ERR_GS_OP_PLAN',
      );
    }
  });

  it('rejects unknown/future nodeVersion and unknown/mismatched kinds', () => {
    const node = gsQueryNode(specOf(literalAnchorNode()));
    for (const bad of [
      { ...node, nodeVersion: 1 },
      { ...node, nodeVersion: 3 },
      { ...node, kind: 'msCallback' },
      { ...node, kind: 'entity' },
    ]) {
      expectGsError(
        () => parseOpPlan([
          { id: 'op-1', type: 'query', outputRevision: '1', queries: [bad] },
        ]),
        'ERR_GS_OP_PLAN',
      );
    }
  });

  it('rejects unknown keys, unknown kinds and msCallback inside the spec', () => {
    const unknownKeyNode = {
      ...literalAnchorNode(5),
      payload: { untyped: true },
    };
    expectGsError(
      () => parseOpPlan([
        {
          id: 'op-1',
          type: 'query',
          outputRevision: '1',
          queries: [gsQueryNode(specOf(unknownKeyNode))],
        },
      ]),
      'ERR_GS_OP_PLAN',
    );

    const callback = {
      version: 1,
      nodeId: qnd(6),
      kind: 'msCallback',
      purpose: 'briefcase',
    };
    expectGsError(
      () => parseOpPlan([
        {
          id: 'op-1',
          type: 'query',
          outputRevision: '1',
          queries: [gsQueryNode(specOf(callback))],
        },
      ]),
      'ERR_GS_OP_PLAN',
    );
  });

  it('rejects duplicate nodeIds inside a spec and across the plan', () => {
    const duplicateInside = {
      version: 1,
      nodeId: qnd(7),
      kind: 'ownerBody',
      of: { ...literalAnchorNode(7), anchor: undefined },
    };
    expectGsError(
      () => parseOpPlan([
        {
          id: 'op-1',
          type: 'query',
          outputRevision: '1',
          queries: [gsQueryNode(specOf(duplicateInside))],
        },
      ]),
      'ERR_GS_OP_PLAN',
    );

    const first = gsQueryNode(specOf(literalAnchorNode(8)));
    const second = gsQueryNode(specOf(literalAnchorNode(8)));
    expectGsError(
      () => parseOpPlan([
        {
          id: 'op-1',
          type: 'query',
          outputRevision: '1',
          queries: [first, second],
        },
      ]),
      'ERR_GS_OP_PLAN',
    );
  });

  it('rejects a v1 open query node in a v2 plan', () => {
    const v1Node: GsQueryNode = {
      nodeId: 'node-1',
      queryHash: rawHash({ nodeId: 'node-1', kind: 'literal' }),
      kind: 'literal',
      refs: [],
    };
    expectGsError(
      () => parseOpPlan([
        {
          id: 'op-1',
          type: 'query',
          outputRevision: '1',
          queries: [v1Node],
        },
      ]),
      'ERR_GS_OP_PLAN',
    );
  });

  it('enforces op-local references to earlier ops in the same v2 plan', () => {
    const createdBy = {
      version: 1,
      nodeId: qnd(11),
      kind: 'createdBy',
      geometryOpId: 'op-2',
    };
    expectGsError(
      () => parseOpPlan([
        {
          id: 'op-1',
          type: 'query',
          outputRevision: '1',
          queries: [gsQueryNode(specOf(createdBy))],
        },
      ]),
      'ERR_GS_OP_PLAN',
    );

    const track = {
      version: 1,
      nodeId: qnd(12),
      kind: 'trackThroughMerge',
      mergeOpId: 'op-1',
      source: { ...literalAnchorNode(13), anchor: undefined },
    };
    // op-1 is a query op, not a create-merge op.
    expectGsError(
      () => parseOpPlan([
        {
          id: 'op-1',
          type: 'query',
          outputRevision: '1',
          queries: [gsQueryNode(specOf({ ...literalAnchorNode(14), anchor: undefined }))],
        },
        {
          id: 'op-2',
          type: 'query',
          outputRevision: '2',
          queries: [gsQueryNode(specOf(track))],
        },
      ]),
      'ERR_GS_OP_PLAN',
    );
  });
});

// =============================================================================
// 4. Digest over the actual payload
// =============================================================================

describe('queryResolutionDigest covers the actual payload', () => {
  it('verifies a v2 request and changes when the spec changes', () => {
    const request = requestV2();
    expect(verificationOf(request)).toMatchObject({ ok: true });

    const tamperedSpec = clone(request);
    const queryOp = (tamperedSpec.opPlan as Record<string, unknown>[])[1];
    const gsNode = (queryOp.queries as Record<string, unknown>[])[0];
    const changedRefs = [{ ...faceRefV2, faceId: lbid(99) }];
    const changedNode = { ...literalAnchorNode(1), refs: changedRefs };
    (gsNode.spec as Record<string, unknown>).query = changedNode;
    // Keep the structural binding checks satisfied so the digest itself is
    // what rejects the request (the binding hash/refs are recomputed too).
    const binding = (
      tamperedSpec.resolvedAnchorBindings as Record<string, unknown>[]
    )[0];
    binding.queryHash = querySubtreeHashV2(changedNode);
    binding.refs = changedRefs;
    const result = verificationOf(tamperedSpec);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('digest-mismatch');
  });

  it('changes when a binding ref changes, not only when the spec changes', () => {
    const node = {
      version: 1,
      nodeId: qnd(60),
      kind: 'variable',
      anchor: 'MS',
      name: 'width',
    };
    const plan = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [gsQueryNode(specOf(node))],
      },
    ];
    const binding = {
      queryHash: querySubtreeHashV2(node),
      nodeId: qnd(60),
      refs: [clone(faceRefV2)],
      diagnostics: [],
    };
    const request = requestV2({
      opPlan: clone(plan),
      resolvedAnchorBindings: [clone(binding)],
      queryResolutionDigest: digestV2(plan, [binding] as never),
    });
    expect(verificationOf(request)).toMatchObject({ ok: true });

    const tampered = clone(request);
    (
      (tampered.resolvedAnchorBindings as Record<string, unknown>[])[0]
        .refs as Record<string, unknown>[]
    )[0].faceId = lbid(98);
    const result = verificationOf(tampered);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('digest-mismatch');
  });

  it('matches the Q-7 anchor-binding digest over the same spec/bindings', () => {
    const node = literalAnchorNode(70);
    const spec = specOf(node);
    const bindings = anchorBindingsFor(node);
    const plan = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [gsQueryNode(spec)],
      },
    ];
    const validation = validateResolvedAnchorBindingsV2(spec, refScope, {
      anchorBindings: bindings,
    });
    expect(validation.ok).toBe(true);
    if (!validation.ok) throw new Error('expected resolved anchor bindings');
    expect(digestV2(plan, bindings)).toBe(
      `sha256:${validation.resolutionDigest}`,
    );
  });

  it('rejects a digest computed only from self-declared hashes', () => {
    const request = requestV2();
    const queryOp = (clone(request).opPlan as Record<string, unknown>[])[1];
    const gsNode = (queryOp.queries as Record<string, unknown>[])[0];
    const declared = rawHash((gsNode.spec as Record<string, unknown>).query);
    expect(() =>
      parseEvalRequest({
        ...request,
        queryResolutionDigest: `sha256:${declared}`,
      }),
    ).not.toThrow();
    const result = verificationOf({
      ...request,
      queryResolutionDigest: `sha256:${declared}`,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('digest-mismatch');
  });

  it('writeback rejects a manifest whose digest is not the accepted session digest', () => {
    const session = baseSessionV2();
    const request = requestV2();
    const changedSpec = clone(request);
    const queryOp = (changedSpec.opPlan as Record<string, unknown>[])[1];
    const gsNode = (queryOp.queries as Record<string, unknown>[])[0];
    const changedRefs = [{ ...faceRefV2, faceId: lbid(97) }];
    const changedNode = { ...literalAnchorNode(1), refs: changedRefs };
    (gsNode.spec as Record<string, unknown>).query = changedNode;
    const binding = (
      changedSpec.resolvedAnchorBindings as Record<string, unknown>[]
    )[0];
    binding.queryHash = querySubtreeHashV2(changedNode);
    binding.refs = changedRefs;
    // Recompute the digest over the tampered payload so parse/verify accept it.
    const recomputed = digestV2(
      changedSpec.opPlan,
      changedSpec.resolvedAnchorBindings as never,
    );
    changedSpec.queryResolutionDigest = recomputed;
    expect(verificationOf(changedSpec)).toMatchObject({ ok: true });

    const manifest = manifestV2(changedSpec);
    const outcome = applyWriteback(session, manifest);
    expect(outcome.accepted).toBe(false);
    expect(outcome.writes).toBe(0);
    expect(outcome.reason).toBe('stale');
    expect(outcome.details).toContain('queryResolutionDigest');
  });
});

// =============================================================================
// 5. Anchor bindings
// =============================================================================

describe('v2 anchor bindings', () => {
  it('requires exactly one binding per MS anchor with the recomputed hash', () => {
    const node = literalAnchorNode(20);
    const plan = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [gsQueryNode(specOf(node))],
      },
    ];
    const request = requestV2({
      opPlan: clone(plan),
      resolvedAnchorBindings: [],
      queryResolutionDigest: digestV2(plan, []),
    });
    expectGsError(() => parseEvalRequest(request), 'ERR_GS_REQUEST');

    const good = anchorBindingsFor(node);
    const duplicate = [...good, ...good];
    expectGsError(
      () =>
        parseEvalRequest(
          requestV2({
            opPlan: clone(plan),
            resolvedAnchorBindings: clone(duplicate),
            queryResolutionDigest: digestV2(plan, duplicate),
          }),
        ),
      'ERR_GS_REQUEST',
    );

    const wrongHash = [
      { ...good[0], queryHash: rawHash({ stale: true }) },
    ];
    expectGsError(
      () =>
        parseEvalRequest(
          requestV2({
            opPlan: clone(plan),
            resolvedAnchorBindings: clone(wrongHash),
            queryResolutionDigest: digestV2(plan, wrongHash),
          }),
        ),
      'ERR_GS_REQUEST',
    );
  });

  it('rejects bindings for non-anchor or unknown nodes', () => {
    const node = literalAnchorNode(21);
    const plan = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [gsQueryNode(specOf(node))],
      },
    ];
    const good = anchorBindingsFor(node);
    const goodDigest = digestV2(plan, good);
    for (const bad of [
      [{ ...good[0], nodeId: qnd(999) }],
      [{ ...good[0], nodeId: 'node-1' }],
    ]) {
      expectGsError(
        () =>
          parseEvalRequest(
            requestV2({
              opPlan: clone(plan),
              resolvedAnchorBindings: clone(bad),
              queryResolutionDigest: goodDigest,
            }),
          ),
        'ERR_GS_REQUEST',
      );
    }
  });

  it('requires a literal anchor binding to echo the literal refs', () => {
    const node = literalAnchorNode(22);
    const plan = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [gsQueryNode(specOf(node))],
      },
    ];
    const otherRefs = [
      { ...faceRefV2, faceId: lbid(77) },
    ];
    const binding = anchorBindingsFor(node, otherRefs);
    expectGsError(
      () =>
        parseEvalRequest(
          requestV2({
            opPlan: clone(plan),
            resolvedAnchorBindings: clone(binding),
            queryResolutionDigest: digestV2(plan, binding),
          }),
        ),
      'ERR_GS_REQUEST',
    );
  });

  it('requires one output companion for an output anchor and allows an optional identity projection', () => {
    const node = {
      version: 1,
      nodeId: qnd(30),
      kind: 'upstreamFeature',
      anchor: 'output',
      featureId: lbid(500),
      portId: 'main',
    };
    const plan = [
      {
        id: 'op-1',
        type: 'query',
        outputRevision: '1',
        queries: [gsQueryNode(specOf(node))],
      },
    ];
    const outputRef = {
      scope: identityScope,
      featureId: lbid(500),
      portId: 'main',
      outputRevision: 1,
      kind: 'solid',
    };
    const companion = {
      queryHash: querySubtreeHashV2(node),
      nodeId: qnd(30),
      outputRef,
      diagnostics: [],
    };
    const identity = {
      queryHash: querySubtreeHashV2(node),
      nodeId: qnd(30),
      refs: [
        {
          kind: 'feature',
          refVersion: 2,
          scope: refScope,
          featureInstanceId: lbid(500),
          portId: 'main',
        },
      ],
      diagnostics: [],
    };

    expectGsError(
      () =>
        parseEvalRequest(
          requestV2({
            opPlan: clone(plan),
            resolvedAnchorBindings: [],
            resolvedOutputAnchorBindings: [],
            queryResolutionDigest: digestV2(plan, []),
          }),
        ),
      'ERR_GS_REQUEST',
    );

    const companionOnly = requestV2({
      opPlan: clone(plan),
      resolvedAnchorBindings: [],
      resolvedOutputAnchorBindings: [clone(companion)],
      queryResolutionDigest: digestV2(plan, [], [companion] as never),
    });
    expect(parseEvalRequest(companionOnly)).toBeTruthy();

    const withIdentity = requestV2({
      opPlan: clone(plan),
      resolvedAnchorBindings: [clone(identity)],
      resolvedOutputAnchorBindings: [clone(companion)],
      queryResolutionDigest: digestV2(plan, [identity] as never, [companion] as never),
    });
    expect(parseEvalRequest(withIdentity)).toBeTruthy();

    const duplicateCompanion = requestV2({
      opPlan: clone(plan),
      resolvedAnchorBindings: [],
      resolvedOutputAnchorBindings: [clone(companion), clone(companion)],
      queryResolutionDigest: digestV2(
        plan,
        [],
        [companion, companion] as never,
      ),
    });
    expectGsError(
      () => parseEvalRequest(duplicateCompanion),
      'ERR_GS_REQUEST',
    );
  });
});

// =============================================================================
// 6. materializedParams placement (op-owned)
// =============================================================================

describe('op-owned materializedParams', () => {
  it('accepts a ParamsEnvelope on the owning op record', () => {
    const materialized = buildParamsEnvelope({
      featureType: 'extrude',
      distance: 12,
    });
    const plan = clone(planV2()) as Record<string, unknown>[];
    plan[0].materializedParams = materialized;
    const parsed = parseOpPlan(plan);
    expect(parsed[0].materializedParams).toEqual(materialized);
    expect(parsed[0].materializedParams?.paramsDigest).toBe(
      materialized.paramsDigest,
    );
  });

  it('rejects a top-level materializedParams bag in both families', () => {
    expectGsError(
      () =>
        parseEvalRequest({
          ...requestV2(),
          materializedParams: { width: 10 },
        }),
      'ERR_GS_REQUEST',
    );

    const legacy = legacyRequest();
    expectGsError(
      () =>
        parseEvalRequest(
          { ...legacy, materializedParams: { width: 10 } },
          'evalRequest',
          { allowLegacyV1: true },
        ),
      'ERR_GS_REQUEST',
    );
  });

  it('does not let a query node carry materialized param material', () => {
    const node = gsQueryNode(specOf(literalAnchorNode(40)));
    expectGsError(
      () =>
        parseOpPlan([
          {
            id: 'op-1',
            type: 'query',
            outputRevision: '1',
            queries: [
              { ...node, materializedParams: buildParamsEnvelope({ width: 1 }) },
            ],
          },
        ]),
      'ERR_GS_OP_PLAN',
    );
  });

  it('rejects a tampered ParamsEnvelope digest and unknown envelope keys', () => {
    const materialized = buildParamsEnvelope({ distance: 12 });
    const plan = clone(planV2()) as Record<string, unknown>[];
    plan[0].materializedParams = {
      ...materialized,
      paramsDigest: `sha256:${'0'.repeat(64)}`,
    };
    expectGsError(() => parseOpPlan(plan), 'ERR_GS_OP_PLAN');

    const unknownKeyPlan = clone(planV2()) as Record<string, unknown>[];
    unknownKeyPlan[0].materializedParams = {
      ...materialized,
      params: { distance: 12 },
      extra: 'untyped',
    };
    expectGsError(() => parseOpPlan(unknownKeyPlan), 'ERR_GS_OP_PLAN');
  });
});

// =============================================================================
// 7. v1/v2 family mixing and legacy read compatibility
// =============================================================================

function legacyQueryNode(
  kind: string,
  nodeId: string,
  fields: Record<string, unknown> = {},
): GsQueryNode {
  return {
    nodeId,
    kind,
    queryHash: rawHash({ nodeId, kind, ...fields }),
    ...fields,
  };
}

function legacyPlan(): Record<string, unknown>[] {
  return [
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
      queries: [
        legacyQueryNode('literal', 'q-anchor', {
          domain: 'documentAnchor',
          refs: [],
        }),
      ],
    },
  ];
}

function legacyBindings(): Record<string, unknown>[] {
  const node = (legacyPlan()[1].queries as GsQueryNode[])[0];
  return [
    {
      queryHash: node.queryHash,
      nodeId: node.nodeId,
      refs: [{ kind: 'plane', scope: { ...legacyScope }, id: 'PLANE-TOP' }],
      diagnostics: [],
    },
  ];
}

function legacyDigest(
  plan: Record<string, unknown>[] = legacyPlan(),
  bindings: Record<string, unknown>[] = legacyBindings(),
): string {
  const hashes = (plan[1].queries as GsQueryNode[]).map((node) => node.queryHash);
  return computeGsQueryResolutionDigest(
    hashes.sort(),
    bindings as never,
  );
}

function legacyRequest(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    gsProtocolVersion: 1,
    resolverVersion: 'gs-resolver-legacy/1',
    sourceToken: clone(BASE_TOKEN),
    command: baseCommand(),
    config: clone(BASE_CONFIG),
    queryResolutionDigest: legacyDigest(),
    evalEnvelope: baseEvalEnvelope(),
    opPlan: legacyPlan(),
    resolvedAnchorBindings: legacyBindings(),
    ...overrides,
  };
}

describe('v1/v2 family separation', () => {
  it('rejects a v2 query node inside a v1 legacy request', () => {
    const request = legacyRequest();
    (request.opPlan as Record<string, unknown>[])[1].queries = [
      gsQueryNode(specOf(literalAnchorNode(50))),
    ];
    expectGsError(
      () =>
        parseEvalRequest(request, 'evalRequest', { allowLegacyV1: true }),
      'ERR_GS_OP_PLAN',
    );
  });

  it('rejects a v1 binding shape inside a v2 request and vice versa', () => {
    const v2WithV1Binding = requestV2({
      resolvedAnchorBindings: legacyBindings(),
    });
    expectGsError(() => parseEvalRequest(v2WithV1Binding), 'ERR_GS_REQUEST');

    const legacy = legacyRequest({
      resolvedAnchorBindings: [
        ...legacyBindings(),
        {
          queryHash: querySubtreeHashV2(literalAnchorNode(51)),
          nodeId: qnd(51),
          refs: [clone(faceRefV2)],
          diagnostics: [],
        },
      ],
    });
    expectGsError(
      () =>
        parseEvalRequest(legacy, 'evalRequest', { allowLegacyV1: true }),
      'ERR_GS_REQUEST',
    );
  });

  it('rejects family mismatch between a manifest and the current session', () => {
    const session = baseSessionV2();
    const legacyManifest = {
      gsProtocolVersion: 1,
      resolverVersion: session.resolverVersion,
      sourceToken: clone(session.sourceToken),
      command: clone(session.command),
      config: clone(session.config),
      queryResolutionDigest: session.queryResolutionDigest,
      outputArtifacts: [outputArtifact('op-2:result')],
      dirtyPorts: [{ portId: 'op-2:result', content: '{"ok":true}' }],
    };
    // Product mode refuses the v1 manifest before writeback.
    const rejected = applyWriteback(session, legacyManifest);
    expect(rejected.accepted).toBe(false);
    expect(rejected.writes).toBe(0);
    expect(rejected.reason).toBe('invalid-manifest');

    // Even in legacy mode, a v1 manifest cannot pair with a v2 session.
    const mismatch = applyWriteback(session, legacyManifest, {
      allowLegacyV1: true,
    });
    expect(mismatch.accepted).toBe(false);
    expect(mismatch.writes).toBe(0);
    expect(mismatch.reason).toBe('stale');
    expect(mismatch.details).toContain('gsProtocolVersion');
  });

  it('keeps v1 legacy read/write conformance behind the explicit opt-in', () => {
    const request = legacyRequest();
    const parsed = parseEvalRequest(request, 'evalRequest', {
      allowLegacyV1: true,
    });
    expect(parsed.gsProtocolVersion).toBe(1);
    expect(
      verifyEvalRequest(parsed, { allowLegacyV1: true }),
    ).toMatchObject({ ok: true, gsProtocolVersion: 1 });

    const session = legacySessionFor(parsed);
    const manifest = {
      gsProtocolVersion: 1,
      resolverVersion: parsed.resolverVersion,
      sourceToken: clone(parsed.sourceToken),
      command: clone(parsed.command),
      config: clone(parsed.config),
      queryResolutionDigest: parsed.queryResolutionDigest,
      outputArtifacts: [outputArtifact('op-2:result')],
      dirtyPorts: [{ portId: 'op-2:result', content: '{"ok":true}' }],
    };
    const outcome = applyWriteback(session, manifest, {
      allowLegacyV1: true,
    });
    expect(outcome.accepted).toBe(true);
    if (!outcome.accepted) throw new Error('expected legacy writeback');
    expect(outcome.writes).toBe(1);
    expect(outcome.nextSession.gsProtocolVersion).toBe(1);
    expect(outcome.nextSession.resolverVersion).toBe(parsed.resolverVersion);
  });

  it('keeps the v1 digest algorithm distinct from the v2 digest', () => {
    const request = legacyRequest();
    const verification = verifyEvalRequest(request, { allowLegacyV1: true });
    expect(verification.ok).toBe(true);
    if (!verification.ok) throw new Error('expected legacy verification');
    const v2Style = `sha256:${rawHash({
      queryHashes: verification.queryHashes,
      resolvedAnchorBindings: legacyBindings(),
      resolvedOutputAnchorBindings: [],
    })}`;
    expect(v2Style).not.toBe(verification.queryResolutionDigest);
    expect(
      verifyEvalRequest(
        { ...request, queryResolutionDigest: v2Style },
        { allowLegacyV1: true },
      ),
    ).toMatchObject({ ok: false, reason: 'digest-mismatch' });
  });
});

function legacySessionFor(request: {
  sourceToken: SourceToken;
  command: CommandEnvelope;
  config: GsConfigContext;
  queryResolutionDigest: string;
  resolverVersion: string;
}): SessionWriteState {
  return {
    gsProtocolVersion: 1,
    resolverVersion: request.resolverVersion,
    sourceToken: clone(request.sourceToken),
    command: clone(request.command),
    config: clone(request.config),
    queryResolutionDigest: request.queryResolutionDigest,
    lease: {
      actor: 'actor-a',
      sessionId: request.sourceToken.sessionId,
      branchId: request.sourceToken.branchId,
      fence: 4,
    },
  };
}

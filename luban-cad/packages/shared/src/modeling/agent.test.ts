import { describe, expect, it } from 'vitest';
import type { OpDefinition } from './feature.js';
import { computeOpContractHash, computeRecipeHash } from './recipe.js';
import {
  type AuthenticatedSession,
  computePlanDigest,
} from './security.js';
import {
  AGENT_RECIPE_SANDBOX,
  AgentContractError,
  type AgentToolCallPlan,
  type AgentToolCallReceipt,
  authorAgentRecipe,
  authorizeAgentToolCall,
  bindAgentActor,
  createAgentToolRegistry,
  isAgentRecipeHash,
  makeAgentToolCallReceipt,
  parseAgentToolDescriptor,
  registerAgentTool,
  summarizeAgentBatch,
  validateAgentBatchReceipt,
  validateAgentToolCallReceipt,
} from './agent.js';

// =============================================================================
// Shared fixtures
// =============================================================================

const WRITER = 'user-writer';
const AGENT = 'agent-runner';
const ADMIN = 'admin-user';
const AGENT_SESSION_ID = 'session-agent-1';

const PAYLOAD = 'a'.repeat(64);
const OTHER_PAYLOAD = 'b'.repeat(64);
const BATCH_PLAN = 'c'.repeat(64);

function expectAgentCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AgentContractError);
    expect((error as AgentContractError).code).toBe(code);
    return;
  }
  throw new Error(`Expected AgentContractError ${code}, but no error was thrown`);
}

function agentSession(overrides: Partial<AuthenticatedSession> = {}): AuthenticatedSession {
  return {
    userId: AGENT,
    sessionId: AGENT_SESSION_ID,
    actorKind: 'agent',
    actorService: 'agent-harness',
    onBehalfOf: WRITER,
    agentGrant: {
      allowedActions: ['doc.read', 'feature.write', 'direct.edit', 'sketch.edit', 'delete'],
      approvedBy: ADMIN,
      expiresAt: 50_000,
    },
    ...overrides,
  };
}

function sketchTool(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    toolId: 'Sketch.Line',
    action: 'sketch.edit',
    capability: 'write',
    inputSchema: { schemaId: 'agent.tool.sketchLine', schemaVersion: 1, unknownKeys: 'reject' },
    writePath: 'sketch-command',
    destructive: false,
    irreversible: false,
    requiresHitl: false,
    recipeAuthoring: true,
    ...overrides,
  };
}

function moveTool(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    toolId: 'MoveElements',
    action: 'direct.edit',
    capability: 'write',
    inputSchema: { schemaId: 'agent.tool.moveElements', schemaVersion: 1, unknownKeys: 'reject' },
    writePath: 'direct-edit',
    destructive: false,
    irreversible: false,
    requiresHitl: false,
    recipeAuthoring: false,
    ...overrides,
  };
}

function deleteTool(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    toolId: 'DeleteElements',
    action: 'delete',
    capability: 'manage',
    inputSchema: { schemaId: 'agent.tool.deleteElements', schemaVersion: 1, unknownKeys: 'reject' },
    writePath: 'direct-edit',
    destructive: true,
    irreversible: false,
    requiresHitl: true,
    recipeAuthoring: false,
    ...overrides,
  };
}

function measureTool(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    toolId: 'MeasureDistance',
    action: 'doc.read',
    capability: 'read',
    inputSchema: { schemaId: 'agent.tool.measureDistance', schemaVersion: 1, unknownKeys: 'reject' },
    writePath: 'read-only',
    destructive: false,
    irreversible: false,
    requiresHitl: false,
    recipeAuthoring: false,
    ...overrides,
  };
}

function toolRegistry() {
  return createAgentToolRegistry([sketchTool(), moveTool(), deleteTool()]);
}

function callRequest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    opId: 'op-1',
    toolId: 'Sketch.Line',
    mode: 'commit',
    session: agentSession(),
    payloadHash: PAYLOAD,
    now: 1_000,
    ...overrides,
  };
}

function deletePlanDigest(opId = 'op-del'): string {
  return computePlanDigest({
    opId,
    action: 'delete',
    payloadHash: PAYLOAD,
    destructive: true,
    irreversible: false,
  });
}

function hitlConfirmation(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    confirmationId: 'conf-1',
    planDigest: deletePlanDigest(),
    opId: 'op-del',
    actorUserId: AGENT,
    sessionId: AGENT_SESSION_ID,
    destructive: true,
    irreversible: false,
    approved: true,
    used: false,
    expiresAt: 5_000,
    ...overrides,
  };
}

function allowedPlan(toolId: string, opId: string): AgentToolCallPlan {
  const decision = authorizeAgentToolCall(callRequest({ toolId, opId }), toolRegistry());
  if (decision.ok === false || decision.decision !== 'allowed') {
    throw new Error(`Expected an allowed plan for ${toolId}: ${JSON.stringify(decision)}`);
  }
  return decision.plan;
}

function committedReceipt(toolId: string, opId: string, journalSeq: number): AgentToolCallReceipt {
  const plan = allowedPlan(toolId, opId);
  return makeAgentToolCallReceipt(plan, {
    status: 'committed',
    writes: 1,
    journalSeq,
    auditSeq: journalSeq + 100,
  });
}

function rejectedReceipt(toolId: string, opId: string): AgentToolCallReceipt {
  const plan = allowedPlan(toolId, opId);
  return makeAgentToolCallReceipt(plan, {
    status: 'rejected',
    code: 'agent/agent-grant-denied',
  });
}

// =============================================================================
// Tool descriptor / registry
// =============================================================================

describe('Agent tool registry', () => {
  it('accepts existing registered toolIds and derives their families', () => {
    const registry = toolRegistry();
    expect(registry.contractVersion).toBe('map-agent-registry/1');
    expect(registry.toolIds).toEqual(['DeleteElements', 'MoveElements', 'Sketch.Line']);
    expect(registry.tools['Sketch.Line'].family).toBe('sketch');
    expect(registry.tools['Sketch.Line'].action).toBe('sketch.edit');
    expect(registry.tools.MoveElements.writePath).toBe('direct-edit');
    expect(registry.tools.DeleteElements.requiresHitl).toBe(true);
  });

  it('matches a declared family against the registered tool family', () => {
    const descriptor = parseAgentToolDescriptor(sketchTool({ family: 'sketch' }));
    expect(descriptor.family).toBe('sketch');
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ family: 'editor' })),
      'agent/invalid-descriptor',
    );
  });

  it('rejects unknown toolIds', () => {
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ toolId: 'Sketch.NewTool' })),
      'agent/unknown-tool',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ toolId: 'NewFamily.Tool' })),
      'agent/unknown-tool',
    );
  });

  it('rejects a second modeling API, legacy edit channel or new tool family', () => {
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ toolId: 'Agent.Extrude' })),
      'agent/second-modeling-api',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ toolId: 'LubanRpcInterface.startEditCommand' })),
      'agent/second-modeling-api',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ toolId: 'Modeling.CustomFeature' })),
      'agent/second-modeling-api',
    );
  });

  it('rejects a descriptor that names a non-standard write pipeline', () => {
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ writePath: 'direct-edit' })),
      'agent/second-modeling-api',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(moveTool({ writePath: 'sketch-command' })),
      'agent/second-modeling-api',
    );
  });

  it('rejects duplicate tool registration and keeps snapshots immutable', () => {
    expectAgentCode(
      () => createAgentToolRegistry([sketchTool(), sketchTool()]),
      'agent/duplicate-tool',
    );
    const original = toolRegistry();
    const extended = registerAgentTool(original, measureTool());
    expect(original.toolIds).toHaveLength(3);
    expect(extended.toolIds).toEqual([
      'DeleteElements',
      'MeasureDistance',
      'MoveElements',
      'Sketch.Line',
    ]);
    expectAgentCode(
      () => registerAgentTool(extended, measureTool()),
      'agent/duplicate-tool',
    );
  });

  it('rejects capability, HITL and forced-destructive inconsistencies', () => {
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ capability: 'manage' })),
      'agent/capability-mismatch',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(deleteTool({ requiresHitl: false })),
      'agent/invalid-descriptor',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(deleteTool({ destructive: false, requiresHitl: false })),
      'agent/invalid-descriptor',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(measureTool({ destructive: true, capability: 'manage', requiresHitl: true })),
      'agent/invalid-descriptor',
    );
  });

  it('rejects unknown descriptor keys and non-strict input schemas', () => {
    expectAgentCode(
      () => parseAgentToolDescriptor(sketchTool({ extra: true })),
      'agent/unknown-key',
    );
    expectAgentCode(
      () => parseAgentToolDescriptor(
        sketchTool({ inputSchema: { schemaId: 's', schemaVersion: 1, unknownKeys: 'passthrough' } }),
      ),
      'agent/invalid-descriptor',
    );
  });
});

// =============================================================================
// Actor binding
// =============================================================================

describe('Agent actor binding', () => {
  it('binds an agent session to the real user it acts for', () => {
    const result = bindAgentActor(agentSession(), 'sketch.edit', 1_000);
    expect(result.ok).toBe(true);
    if (result.ok === false) return;
    expect(result.binding.actor).toEqual({
      userId: AGENT,
      sessionId: AGENT_SESSION_ID,
      actorKind: 'agent',
      actorService: 'agent-harness',
      onBehalfOf: WRITER,
    });
    expect(result.binding.onBehalfOf).toBe(WRITER);
    expect(result.binding.grant.approvedBy).toBe(ADMIN);
  });

  it('requires an explicit on-behalf-of user', () => {
    const result = bindAgentActor(agentSession({ onBehalfOf: undefined }), 'sketch.edit', 1_000);
    expect(result.ok).toBe(false);
    if (result.ok === true) return;
    expect(result.code).toBe('agent/on-behalf-of-required');
  });

  it('rejects service principals, human actors and malformed sessions', () => {
    const service = bindAgentActor(agentSession({ principalKind: 'service' }), 'sketch.edit', 1_000);
    expect(service.ok).toBe(false);
    if (service.ok === false) expect(service.code).toBe('agent/service-principal-forbidden');

    const human = bindAgentActor(
      agentSession({ actorKind: 'user', userId: WRITER, onBehalfOf: WRITER }),
      'sketch.edit',
      1_000,
    );
    expect(human.ok).toBe(false);
    if (human.ok === false) expect(human.code).toBe('agent/agent-principal-required');

    const malformed = bindAgentActor({}, 'sketch.edit', 1_000);
    expect(malformed.ok).toBe(false);
    if (malformed.ok === false) expect(malformed.code).toBe('agent/invalid-session');
  });

  it('requires a grant containing the action and an unexpired grant', () => {
    const missing = bindAgentActor(agentSession({ agentGrant: undefined }), 'sketch.edit', 1_000);
    expect(missing.ok).toBe(false);
    if (missing.ok === false) expect(missing.code).toBe('agent/agent-grant-missing');

    const denied = bindAgentActor(
      agentSession({
        agentGrant: { allowedActions: ['feature.write'], approvedBy: ADMIN, expiresAt: 50_000 },
      }),
      'sketch.edit',
      1_000,
    );
    expect(denied.ok).toBe(false);
    if (denied.ok === false) expect(denied.code).toBe('agent/agent-grant-denied');

    const expired = bindAgentActor(agentSession(), 'sketch.edit', 60_000);
    expect(expired.ok).toBe(false);
    if (expired.ok === false) expect(expired.code).toBe('agent/agent-grant-expired');
  });
});

// =============================================================================
// Tool calls / HITL / idempotency / receipts
// =============================================================================

describe('Agent tool calls', () => {
  it('returns a zero-write preview with actor attribution and opId', () => {
    const decision = authorizeAgentToolCall(
      callRequest({ mode: 'preview' }),
      toolRegistry(),
    );
    expect(decision.ok).toBe(true);
    expect(decision.decision).toBe('previewed');
    expect(decision.writes).toBe(0);
    expect(decision.zeroWrites).toBe(true);
    if (decision.receipt === null) throw new Error('preview receipt missing');
    expect(decision.receipt.status).toBe('previewed');
    expect(decision.receipt.opId).toBe('op-1');
    expect(decision.receipt.toolId).toBe('Sketch.Line');
    expect(decision.receipt.actor).toEqual({
      userId: AGENT,
      actorKind: 'agent',
      actorService: 'agent-harness',
      onBehalfOf: WRITER,
      sessionId: AGENT_SESSION_ID,
    });
    expect(decision.receipt.mutation).toBe(false);
    expect(validateAgentToolCallReceipt(decision.receipt).ok).toBe(true);
  });

  it('rejects a destructive commit without HITL with zero writes', () => {
    const decision = authorizeAgentToolCall(
      callRequest({ opId: 'op-del', toolId: 'DeleteElements' }),
      toolRegistry(),
    );
    expect(decision).toMatchObject({
      ok: false,
      decision: 'rejected',
      code: 'agent/hitl-required',
      writes: 0,
      zeroWrites: true,
      mutation: false,
      receipt: null,
    });
  });

  it('rejects unapproved, reused, expired and mismatched HITL confirmations', () => {
    const unapproved = authorizeAgentToolCall(
      callRequest({
        opId: 'op-del',
        toolId: 'DeleteElements',
        hitlConfirmation: hitlConfirmation({ approved: false }),
      }),
      toolRegistry(),
    );
    expect(unapproved.ok).toBe(false);
    if (unapproved.ok === false) expect(unapproved.code).toBe('agent/hitl-unapproved');

    const reused = authorizeAgentToolCall(
      callRequest({
        opId: 'op-del',
        toolId: 'DeleteElements',
        hitlConfirmation: hitlConfirmation({ used: true }),
      }),
      toolRegistry(),
    );
    expect(reused.ok).toBe(false);
    if (reused.ok === false) expect(reused.code).toBe('agent/hitl-used');

    const expired = authorizeAgentToolCall(
      callRequest({
        opId: 'op-del',
        toolId: 'DeleteElements',
        now: 6_000,
        hitlConfirmation: hitlConfirmation(),
      }),
      toolRegistry(),
    );
    expect(expired.ok).toBe(false);
    if (expired.ok === false) expect(expired.code).toBe('agent/hitl-expired');

    const mismatched = authorizeAgentToolCall(
      callRequest({
        opId: 'op-del',
        toolId: 'DeleteElements',
        hitlConfirmation: hitlConfirmation({ planDigest: 'd'.repeat(64) }),
      }),
      toolRegistry(),
    );
    expect(mismatched.ok).toBe(false);
    if (mismatched.ok === false) expect(mismatched.code).toBe('agent/hitl-mismatch');
  });

  it('allows a destructive commit after preview -> confirm with a bound confirmation', () => {
    const decision = authorizeAgentToolCall(
      callRequest({
        opId: 'op-del',
        toolId: 'DeleteElements',
        hitlConfirmation: hitlConfirmation(),
      }),
      toolRegistry(),
    );
    expect(decision.ok).toBe(true);
    expect(decision.decision).toBe('allowed');
    expect(decision.writes).toBe(0);
    expect(decision.zeroWrites).toBe(true);
    if (decision.decision !== 'allowed') return;
    const plan = decision.plan;
    expect(plan.confirmationId).toBe('conf-1');
    expect(plan.destructive).toBe(true);
    expect(plan.requiresHitl).toBe(true);
    expect(plan.planDigest).toBe(deletePlanDigest());

    const receipt = makeAgentToolCallReceipt(plan, {
      status: 'committed',
      writes: 1,
      journalSeq: 7,
      auditSeq: 3,
    });
    expect(receipt.status).toBe('committed');
    expect(receipt.writes).toBe(1);
    expect(receipt.mutation).toBe(true);
    expect(receipt.confirmationId).toBe('conf-1');
    expect(receipt.actor.onBehalfOf).toBe(WRITER);
    expect(validateAgentToolCallReceipt(receipt).ok).toBe(true);
  });

  it('returns the original receipt for an idempotent opId retry with zero new writes', () => {
    const plan = allowedPlan('Sketch.Line', 'op-idem');
    const original = makeAgentToolCallReceipt(plan, {
      status: 'committed',
      writes: 1,
      journalSeq: 11,
      auditSeq: 4,
    });
    const retry = authorizeAgentToolCall(
      callRequest({ opId: 'op-idem' }),
      toolRegistry(),
      { priorResults: [original] },
    );
    expect(retry.ok).toBe(true);
    expect(retry.decision).toBe('duplicate');
    expect(retry.writes).toBe(0);
    expect(retry.zeroWrites).toBe(true);
    if (retry.receipt === null) throw new Error('duplicate receipt missing');
    expect(retry.receipt.status).toBe('committed');
    expect(retry.receipt.writes).toBe(1);
    expect(retry.receipt.journalSeq).toBe(11);
  });

  it('rejects opId reuse with a different payload or actor', () => {
    const plan = allowedPlan('Sketch.Line', 'op-idem');
    const original = makeAgentToolCallReceipt(plan, {
      status: 'committed',
      writes: 1,
      journalSeq: 11,
      auditSeq: 4,
    });
    const conflict = authorizeAgentToolCall(
      callRequest({ opId: 'op-idem', payloadHash: OTHER_PAYLOAD }),
      toolRegistry(),
      { priorResults: [original] },
    );
    expect(conflict.ok).toBe(false);
    if (conflict.ok === false) expect(conflict.code).toBe('agent/idempotency-conflict');
  });

  it('reports an explicit no-op instead of a fake commit', () => {
    const decision = authorizeAgentToolCall(
      callRequest({ mutationExpected: false }),
      toolRegistry(),
    );
    expect(decision.ok).toBe(true);
    expect(decision.decision).toBe('no-op');
    expect(decision.writes).toBe(0);
    if (decision.receipt === null) throw new Error('no-op receipt missing');
    expect(decision.receipt.status).toBe('no-op');
    expect(decision.receipt.code).toBe('agent/no-op');
    expect(decision.receipt.ok).toBe(true);
    expect(validateAgentToolCallReceipt(decision.receipt).ok).toBe(true);
  });

  it('rejects unknown tools and missing grants at call time', () => {
    const unknown = authorizeAgentToolCall(
      callRequest({ toolId: 'Agent.Extrude' }),
      toolRegistry(),
    );
    expect(unknown.ok).toBe(false);
    if (unknown.ok === false) expect(unknown.code).toBe('agent/second-modeling-api');

    const denied = authorizeAgentToolCall(
      callRequest({
        session: agentSession({
          agentGrant: { allowedActions: ['feature.write'], approvedBy: ADMIN, expiresAt: 50_000 },
        }),
      }),
      toolRegistry(),
    );
    expect(denied.ok).toBe(false);
    if (denied.ok === false) expect(denied.code).toBe('agent/agent-grant-denied');
  });

  it('rejects fake-success receipts', () => {
    const plan = allowedPlan('Sketch.Line', 'op-fake');
    const committed = makeAgentToolCallReceipt(plan, {
      status: 'committed',
      writes: 1,
      journalSeq: 3,
      auditSeq: 1,
    });

    expect(validateAgentToolCallReceipt({ ...committed, writes: 0 })).toMatchObject({
      ok: false,
      code: 'agent/fake-success',
    });
    expect(
      validateAgentToolCallReceipt({
        ...committed,
        ok: true,
        status: 'rejected',
        writes: 0,
        journalSeq: null,
        auditSeq: null,
        code: 'agent/hitl-required',
      }),
    ).toMatchObject({ ok: false, code: 'agent/fake-success' });
    expect(
      validateAgentToolCallReceipt({ ...committed, auditSeq: null }),
    ).toMatchObject({ ok: false, code: 'agent/invalid-receipt' });
    expect(
      validateAgentToolCallReceipt({ ...committed, actor: null }),
    ).toMatchObject({ ok: false, code: 'agent/invalid-receipt' });
  });

  it('rejects commit evidence without real journal/audit attribution', () => {
    const plan = allowedPlan('Sketch.Line', 'op-evidence');
    expectAgentCode(
      () =>
        makeAgentToolCallReceipt(plan, {
          status: 'committed',
          writes: 0,
          journalSeq: 1,
          auditSeq: 1,
        }),
      'agent/fake-success',
    );
    expectAgentCode(
      () =>
        makeAgentToolCallReceipt(plan, {
          status: 'committed',
          writes: 1,
          journalSeq: 0,
          auditSeq: 1,
        }),
      'agent/invalid-receipt',
    );
  });
});

// =============================================================================
// Batch results
// =============================================================================

describe('Agent batch receipts', () => {
  it('reports every item and marks partial success as partial, not success', () => {
    const items = [
      committedReceipt('Sketch.Line', 'op-b1', 1),
      committedReceipt('MoveElements', 'op-b2', 2),
      rejectedReceipt('Sketch.Line', 'op-b3'),
    ];
    const summary = summarizeAgentBatch({
      batchOpId: 'batch-1',
      payloadHash: PAYLOAD,
      planDigest: BATCH_PLAN,
      items,
    });
    expect(summary.ok).toBe(true);
    if (summary.ok === false) return;
    const receipt = summary.receipt;
    expect(receipt.status).toBe('partial');
    expect(receipt.ok).toBe(false);
    expect(receipt.code).toBe('agent/batch-partial');
    expect(receipt.committedCount).toBe(2);
    expect(receipt.failedCount).toBe(1);
    expect(receipt.writes).toBe(2);
    expect(receipt.mutation).toBe(true);
    expect(receipt.items).toHaveLength(3);
    expect(receipt.items.map((item) => item.status)).toEqual([
      'committed',
      'committed',
      'rejected',
    ]);
    expect(receipt.actor.onBehalfOf).toBe(WRITER);
  });

  it('commits only when every item succeeds', () => {
    const summary = summarizeAgentBatch({
      batchOpId: 'batch-2',
      payloadHash: PAYLOAD,
      planDigest: BATCH_PLAN,
      items: [
        committedReceipt('Sketch.Line', 'op-c1', 1),
        committedReceipt('MoveElements', 'op-c2', 2),
      ],
    });
    expect(summary.ok).toBe(true);
    if (summary.ok === false) return;
    expect(summary.receipt.status).toBe('committed');
    expect(summary.receipt.ok).toBe(true);
    expect(summary.receipt.committedCount).toBe(2);
    expect(summary.receipt.failedCount).toBe(0);
    expect(validateAgentBatchReceipt(summary.receipt).ok).toBe(true);
  });

  it('reports a fully failed batch as failed and zero-write', () => {
    const summary = summarizeAgentBatch({
      batchOpId: 'batch-3',
      payloadHash: PAYLOAD,
      planDigest: BATCH_PLAN,
      items: [
        rejectedReceipt('Sketch.Line', 'op-d1'),
        rejectedReceipt('MoveElements', 'op-d2'),
      ],
    });
    expect(summary.ok).toBe(true);
    if (summary.ok === false) return;
    expect(summary.receipt.status).toBe('failed');
    expect(summary.receipt.ok).toBe(false);
    expect(summary.receipt.code).toBe('agent/batch-failed');
    expect(summary.receipt.writes).toBe(0);
    expect(summary.receipt.mutation).toBe(false);
  });

  it('rejects an aggregate that claims whole-batch success with failed items', () => {
    const partial = summarizeAgentBatch({
      batchOpId: 'batch-4',
      payloadHash: PAYLOAD,
      planDigest: BATCH_PLAN,
      items: [
        committedReceipt('Sketch.Line', 'op-e1', 1),
        rejectedReceipt('MoveElements', 'op-e2'),
      ],
    });
    expect(partial.ok).toBe(true);
    if (partial.ok === false) return;
    const fake = { ...partial.receipt, status: 'committed', ok: true, code: null };
    expect(validateAgentBatchReceipt(fake)).toMatchObject({
      ok: false,
      code: 'agent/fake-success',
    });
  });

  it('rejects fake child receipts inside a batch', () => {
    const committed = committedReceipt('Sketch.Line', 'op-f1', 1);
    const fakeChild = {
      ...committed,
      ok: true,
      status: 'rejected',
      writes: 0,
      journalSeq: null,
      auditSeq: null,
      code: 'agent/hitl-required',
    };
    const summary = summarizeAgentBatch({
      batchOpId: 'batch-5',
      payloadHash: PAYLOAD,
      planDigest: BATCH_PLAN,
      items: [committed, fakeChild],
    });
    expect(summary.ok).toBe(false);
    if (summary.ok === true) return;
    expect(summary.code).toBe('agent/fake-success');
  });

  it('rejects mixed actors and mixed preview/commit batches', () => {
    const first = committedReceipt('Sketch.Line', 'op-g1', 1);
    const second = committedReceipt('MoveElements', 'op-g2', 2);
    const mixedActor = {
      ...second,
      actor: { ...second.actor, sessionId: 'other-session' },
    };
    const actorMismatch = summarizeAgentBatch({
      batchOpId: 'batch-6',
      payloadHash: PAYLOAD,
      planDigest: BATCH_PLAN,
      items: [first, mixedActor],
    });
    expect(actorMismatch.ok).toBe(false);
    if (actorMismatch.ok === false) expect(actorMismatch.code).toBe('agent/invalid-batch');

    const preview = authorizeAgentToolCall(
      callRequest({ opId: 'op-g3', mode: 'preview' }),
      toolRegistry(),
    );
    if (preview.ok === false || preview.receipt === null) throw new Error('preview missing');
    const mixedMode = summarizeAgentBatch({
      batchOpId: 'batch-7',
      payloadHash: PAYLOAD,
      planDigest: BATCH_PLAN,
      items: [first, preview.receipt],
    });
    expect(mixedMode.ok).toBe(false);
    if (mixedMode.ok === false) expect(mixedMode.code).toBe('agent/invalid-batch');
  });
});

// =============================================================================
// Agent recipe authoring
// =============================================================================

function literalQuery(nodeId: string) {
  return { version: 1, nodeId, kind: 'literal', refs: [] };
}

function recipeInputSpec(): Record<string, unknown> {
  return {
    inputId: 'regions',
    acceptedQuery: {
      entityKinds: ['face'],
      allowLiteral: true,
      allowVariables: false,
      allowUpstreamFeature: true,
      provenance: ['created', 'modified'],
      propagationOperators: [],
      allowOpLocal: false,
    },
    selection: {
      filterKinds: ['entity'],
      modes: ['toggle'],
      min: 1,
      max: 2,
      ordered: false,
      propagationOperators: [],
    },
    multiplicity: { min: 1, max: 2 },
    ordered: false,
  };
}

function extrudeOp(): OpDefinition {
  return {
    opType: 'extrude',
    opVersion: 1,
    inputs: [
      { name: 'profile', valueKind: 'query', required: true },
      { name: 'depth', valueKind: 'valueWithUnits', required: true },
      { name: 'placement', valueKind: 'transform', required: false },
      { name: 'plane', valueKind: 'plane', required: false },
      { name: 'axis', valueKind: 'line', required: false },
    ],
    outputKinds: ['solid'],
    failure: { onFailure: 'rollback', partial: 'forbid' },
    kernelCapability: { capabilityId: 'extrude', capabilityVersion: 1, required: true },
    conformance: { status: 'not-run' },
  };
}

function cutOp(): OpDefinition {
  return {
    opType: 'cut',
    opVersion: 2,
    inputs: [
      { name: 'target', valueKind: 'stepOutput', required: true },
      { name: 'profile', valueKind: 'query', required: true },
      { name: 'depth', valueKind: 'valueWithUnits', required: true },
    ],
    outputKinds: ['solid'],
    failure: { onFailure: 'rollback', partial: 'forbid' },
    kernelCapability: { capabilityId: 'cut', capabilityVersion: 1, required: true },
    conformance: { status: 'not-run' },
  };
}

function baseOps(): OpDefinition[] {
  return [extrudeOp(), cutOp()];
}

function pinsFor(ops: readonly OpDefinition[]): Record<string, string> {
  const pins: Record<string, string> = {};
  for (const op of ops) {
    pins[`${op.opType}@${op.opVersion}`] = computeOpContractHash(op);
  }
  return pins;
}

function baseRecipeDraft(): Record<string, any> {
  return {
    contractVersion: 1,
    recipeId: 'recipe.agentExtrudeCut',
    recipeVersion: 1,
    interfaceId: 'CustomFeature/agentExtrudeCut',
    paramsSchema: { schemaId: 'agentExtrudeCut', schemaVersion: 1, unknownKeys: 'reject' },
    inputs: [recipeInputSpec()],
    declaredPorts: [
      { portId: 'cutSolid', kind: 'solid', bodySet: { min: 1, max: 1 }, revision: 'content-addressed' },
    ],
    steps: [
      {
        stepId: 'base',
        opType: 'extrude',
        opVersion: 1,
        needs: [],
        outputs: [{ portId: 'baseSolid', kind: 'solid' }],
        args: {
          profile: { kind: 'query', value: literalQuery('qnd_base') },
          depth: { kind: 'quantity', value: { value: 10, unit: 'mm', dimension: { length: 1 } } },
          placement: {
            kind: 'coordSystem',
            value: {
              origin: [0, 0, 0],
              xAxis: [1, 0, 0],
              yAxis: [0, 1, 0],
              zAxis: [0, 0, 1],
            },
          },
          plane: { kind: 'plane', value: { origin: [0, 0, 0], normal: [0, 0, 1] } },
          axis: { kind: 'line', value: { origin: [0, 0, 0], direction: [0, 0, 1] } },
        },
      },
      {
        stepId: 'cut',
        opType: 'cut',
        opVersion: 2,
        needs: ['base'],
        outputs: [{ portId: 'cutSolid', kind: 'solid' }],
        args: {
          target: { kind: 'stepOutput', stepId: 'base', portId: 'baseSolid' },
          profile: { kind: 'query', value: literalQuery('qnd_cut') },
          depth: { kind: 'number', value: 5 },
        },
      },
    ],
    registryPins: pinsFor(baseOps()),
    provenance: {
      origin: 'agent',
      authorRef: { actorId: AGENT, actorKind: 'agent' },
      trustLevel: 'verified',
      signature: { algorithm: 'ed25519', keyId: 'key-1', value: 'sig-1' },
      recipeHash: 'pending',
    },
    authoredBy: 'agent',
  };
}

function sealRecipe(draft: Record<string, any>): Record<string, any> {
  const recipeHash = computeRecipeHash(draft);
  return {
    ...draft,
    provenance: { ...draft.provenance, recipeHash },
  };
}

function agentRecipeRequest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    recipe: sealRecipe(baseRecipeDraft()),
    opRegistry: baseOps(),
    sandbox: AGENT_RECIPE_SANDBOX,
    pinnedRecipeVersion: 1,
    ...overrides,
  };
}

describe('Agent recipe authoring', () => {
  it('admits a verified agent recipe composed from registered ops', () => {
    const result = authorAgentRecipe(agentRecipeRequest());
    expect(result.ok).toBe(true);
    if (result.ok === false) return;
    expect(result.decision).toBe('admitted');
    expect(result.recipeId).toBe('recipe.agentExtrudeCut');
    expect(result.recipeVersion).toBe(1);
    expect(result.authoredBy).toBe('agent');
    expect(result.origin).toBe('agent');
    expect(result.trustLevel).toBe('verified');
    expect(result.opKeys).toEqual(['cut@2', 'extrude@1']);
    expect(result.sandbox).toEqual(AGENT_RECIPE_SANDBOX);
    expect(result.plan).not.toBeNull();
    expect(result.planDigest).toMatch(/^recipe-plan-v1:[0-9a-f]{64}$/);
    expect(isAgentRecipeHash(result.recipeHash)).toBe(true);
  });

  it('rejects an untrusted recipe for compilation but allows a draft', () => {
    const draft = baseRecipeDraft();
    draft.provenance.trustLevel = 'untrusted';
    delete draft.provenance.signature;
    const sealed = sealRecipe(draft);

    const compiled = authorAgentRecipe(agentRecipeRequest({ recipe: sealed }));
    expect(compiled.ok).toBe(false);
    if (compiled.ok === false) expect(compiled.code).toBe('agent/recipe-untrusted');

    const draftOnly = authorAgentRecipe(agentRecipeRequest({ recipe: sealed, mode: 'draft' }));
    expect(draftOnly.ok).toBe(true);
    if (draftOnly.ok === false) return;
    expect(draftOnly.decision).toBe('draft-only');
    expect(draftOnly.plan).toBeNull();
    expect(draftOnly.planDigest).toBeNull();
  });

  it('rejects revoked and user-authored recipes', () => {
    const revokedDraft = baseRecipeDraft();
    revokedDraft.provenance.trustLevel = 'revoked';
    revokedDraft.revocation = { revokedAt: '2026-12-06T00:00:00Z', reason: 'test revocation' };
    delete revokedDraft.provenance.signature;
    const revoked = authorAgentRecipe(agentRecipeRequest({ recipe: sealRecipe(revokedDraft) }));
    expect(revoked.ok).toBe(false);
    if (revoked.ok === false) expect(revoked.code).toBe('agent/recipe-revoked');

    const userDraft = baseRecipeDraft();
    userDraft.authoredBy = 'user';
    userDraft.provenance.origin = 'recipe';
    userDraft.provenance.authorRef = { actorId: 'user-1', actorKind: 'user' };
    const userAuthored = authorAgentRecipe(agentRecipeRequest({ recipe: sealRecipe(userDraft) }));
    expect(userAuthored.ok).toBe(false);
    if (userAuthored.ok === false) expect(userAuthored.code).toBe('agent/recipe-origin-mismatch');
  });

  it('rejects steps that compose an unregistered op', () => {
    const draft = baseRecipeDraft();
    draft.steps[1].opType = 'fillet';
    draft.steps[1].opVersion = 1;
    delete draft.steps[1].args.target;
    draft.steps[1].needs = [];
    draft.registryPins['fillet@1'] = `sha256:${'0'.repeat(64)}`;
    const result = authorAgentRecipe(agentRecipeRequest({ recipe: sealRecipe(draft) }));
    expect(result.ok).toBe(false);
    if (result.ok === false) expect(result.code).toBe('agent/recipe-unknown-op');
  });

  it('rejects sandbox-escape data and non-structural sandbox profiles', () => {
    const escaped = sealRecipe(baseRecipeDraft());
    (escaped as Record<string, unknown>).eval = 'code()';
    const escapedResult = authorAgentRecipe(agentRecipeRequest({ recipe: escaped }));
    expect(escapedResult.ok).toBe(false);
    if (escapedResult.ok === false) expect(escapedResult.code).toBe('agent/recipe-sandbox');

    const badProfile = authorAgentRecipe(
      agentRecipeRequest({ sandbox: { ...AGENT_RECIPE_SANDBOX, network: true } }),
    );
    expect(badProfile.ok).toBe(false);
    if (badProfile.ok === false) expect(badProfile.code).toBe('agent/recipe-sandbox');

    const incompleteProfile = authorAgentRecipe({
      ...agentRecipeRequest(),
      sandbox: { structural: true },
    });
    expect(incompleteProfile.ok).toBe(false);
    if (incompleteProfile.ok === false) {
      expect(incompleteProfile.code).toBe('agent/recipe-sandbox');
    }
  });

  it('enforces the explicit recipe version pin', () => {
    const result = authorAgentRecipe(agentRecipeRequest({ pinnedRecipeVersion: 2 }));
    expect(result.ok).toBe(false);
    if (result.ok === false) expect(result.code).toBe('agent/recipe-version-pin-mismatch');
  });

  it('enforces the registered recipe identity/version chain', () => {
    const unrelatedCatalog = [
      {
        recipeId: 'recipe.other',
        recipeVersion: 1,
        recipeHash: `sha256:${'a'.repeat(64)}`,
        trustLevel: 'verified',
      },
    ];
    const draft = baseRecipeDraft();
    draft.recipeVersion = 2;
    const unregisteredPrior = authorAgentRecipe(
      agentRecipeRequest({
        recipe: sealRecipe(draft),
        pinnedRecipeVersion: 2,
        registeredRecipes: unrelatedCatalog,
      }),
    );
    expect(unregisteredPrior.ok).toBe(false);
    if (unregisteredPrior.ok === false) expect(unregisteredPrior.code).toBe('agent/recipe-unknown');

    const priorVersion = authorAgentRecipe(
      agentRecipeRequest({
        recipe: sealRecipe(draft),
        pinnedRecipeVersion: 2,
        registeredRecipes: [
          {
            recipeId: 'recipe.agentExtrudeCut',
            recipeVersion: 1,
            recipeHash: `sha256:${'a'.repeat(64)}`,
            trustLevel: 'verified',
          },
        ],
      }),
    );
    expect(priorVersion.ok).toBe(true);
    if (priorVersion.ok === false) return;
    expect(priorVersion.recipeVersion).toBe(2);
    expect(priorVersion.decision).toBe('admitted');

    const conflictingV1 = authorAgentRecipe(
      agentRecipeRequest({
        recipe: sealRecipe(baseRecipeDraft()),
        registeredRecipes: [
          {
            recipeId: 'recipe.agentExtrudeCut',
            recipeVersion: 1,
            recipeHash: `sha256:${'f'.repeat(64)}`,
            trustLevel: 'verified',
          },
        ],
      }),
    );
    expect(conflictingV1.ok).toBe(false);
    if (conflictingV1.ok === false) {
      expect(conflictingV1.code).toBe('agent/recipe-version-pin-mismatch');
    }
  });
});

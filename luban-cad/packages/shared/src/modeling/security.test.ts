/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B-06g security / audit / HITL contract tests.
 *
 * These tests mirror the MAP-I15 security harness cases in
 * `scripts/map-harness/corpus/security/security.json`:
 * - authorized write + idempotent retry;
 * - authorization negative with a spoofed client actor;
 * - append-only audit attribution, tamper detection and audit fail-closed;
 * - quota admission and over-quota rejection;
 * - destructive/irreversible HITL preview -> confirm -> single-use commit;
 * - agent destructive write without HITL;
 * - fake-success receipt rejection.
 *
 * Additional contract coverage: PDP/PEP boundary, service-principal
 * masquerade, capability/scope mismatch, write lease/fencing/expiry, stale
 * base, rate limiting and consolidated zero-write denial invariants.
 *
 * Pure unit tests only: no RPC, no backend, no ACL store, no live stack and no
 * product-evidence claim.
 */

import { describe, expect, it } from 'vitest';

import {
  type AuditRecord,
  type AuthenticatedSession,
  type AuthorizationBoundary,
  checkAuditStoreOperation,
  checkWriteLease,
  type CommandReceipt,
  type CommandRequest,
  computePlanDigest,
  createSecurityKernel,
  DEFAULT_MODELING_BOUNDARY,
  deriveActor,
  evaluateQuota,
  evaluateRateLimit,
  hashSecurityPayload,
  hasPermission,
  type HitlConfirmationSummary,
  type QuotaState,
  type RateLimitRegistration,
  requiredCapabilityForAction,
  requiredPermissionForAction,
  type SecurityCommandCommitted,
  type SecurityCommandResult,
  type SecurityCounts,
  type SecurityDocumentSnapshot,
  type SecurityDocumentState,
  type SecurityErrorCode,
  SecurityKernel,
  type SecurityPreviewResult,
  type SecurityWriteLease,
  validateAuthorizationBoundary,
  validateReceipt,
  verifyAuditChain,
} from './security.js';
import type { SnapshotToken } from './query.js';

// =============================================================================
// Deterministic fixtures (mirroring the synthetic security harness)
// =============================================================================

const TENANT = 'tenant-1';
const DOC = 'doc-sec-1';
const WORKSPACE = 'ws-sec-1';
const BRANCH = 'main';
const CHANGESET = 'cs-sec-3';
const ACL_VERSION = 'acl-sec-1';

const WRITER = 'user-writer';
const VIEWER = 'user-viewer';
const ADMIN = 'user-admin';
const AGENT = 'agent-user';
const WRITER_SESSION_ID = 'sess-writer';
const AGENT_SESSION_ID = 'sess-writer';

const DEFAULT_PAYLOAD = { featureId: 'feat-1', value: 10 };

function makeDocument(
  overrides: Partial<SecurityDocumentState> = {},
): SecurityDocumentState {
  return {
    scope: {
      tenantId: TENANT,
      documentRef: DOC,
      workspaceRef: WORKSPACE,
      branchId: BRANCH,
    },
    acl: {
      tenantId: TENANT,
      documentRef: DOC,
      aclVersion: ACL_VERSION,
      grants: {
        [WRITER]: ['doc.read', 'doc.write', 'doc.manage'],
        [VIEWER]: ['doc.read'],
        [ADMIN]: ['doc.read', 'doc.write', 'doc.manage'],
        [AGENT]: ['doc.write', 'doc.manage'],
      },
    },
    revision: 3,
    journalSeq: 40,
    changesetId: CHANGESET,
    bodies: ['body-a'],
    ...overrides,
  };
}

function makeLease(
  overrides: Partial<SecurityWriteLease> = {},
): SecurityWriteLease {
  return {
    tenantId: TENANT,
    documentRef: DOC,
    holderUserId: WRITER,
    holderSessionId: WRITER_SESSION_ID,
    epoch: 2,
    fence: 5,
    expiresAt: 100_000,
    ...overrides,
  };
}

function makeQuota(overrides: Partial<QuotaState> = {}): QuotaState {
  return {
    tenantId: TENANT,
    documentRef: DOC,
    limitBytes: 1000,
    usedBytes: 100,
    ...overrides,
  };
}

function writerSession(
  overrides: Partial<AuthenticatedSession> = {},
): AuthenticatedSession {
  return {
    userId: WRITER,
    sessionId: WRITER_SESSION_ID,
    actorKind: 'user',
    actorService: 'modeling-server',
    ...overrides,
  };
}

function viewerSession(
  overrides: Partial<AuthenticatedSession> = {},
): AuthenticatedSession {
  return {
    userId: VIEWER,
    sessionId: 'sess-viewer',
    actorKind: 'user',
    actorService: 'modeling-server',
    ...overrides,
  };
}

function agentSession(
  overrides: Partial<AuthenticatedSession> = {},
): AuthenticatedSession {
  return {
    userId: AGENT,
    sessionId: AGENT_SESSION_ID,
    actorKind: 'agent',
    actorService: 'agent-harness',
    onBehalfOf: WRITER,
    agentGrant: {
      allowedActions: ['feature.write', 'delete'],
      approvedBy: ADMIN,
      expiresAt: 50_000,
    },
    ...overrides,
  };
}

function baseScope() {
  return {
    tenantId: TENANT,
    documentRef: DOC,
    workspaceRef: WORKSPACE,
    branchId: BRANCH,
  };
}

function baseRequest(
  overrides: Partial<CommandRequest> = {},
): CommandRequest {
  return {
    opId: 'op-sec-1',
    groupId: 'group-sec-1',
    idempotencyKey: 'idem-sec-1',
    action: 'feature.write',
    capability: 'write',
    resource: {
      kind: 'feature',
      tenantId: TENANT,
      documentRef: DOC,
      workspaceRef: WORKSPACE,
      targetId: 'feat-1',
    },
    scope: baseScope(),
    payloadHash: hashSecurityPayload(DEFAULT_PAYLOAD),
    baseRevision: {
      changesetId: CHANGESET,
      journalSeq: 40,
      sessionId: WRITER_SESSION_ID,
      branchId: BRANCH,
    },
    lease: { epoch: 2, fence: 5 },
    destructive: false,
    irreversible: false,
    costBytes: 10,
    session: writerSession(),
    now: 1000,
    ...overrides,
  };
}

function agentDestructiveRequest(
  overrides: Partial<CommandRequest> = {},
): CommandRequest {
  return baseRequest({
    opId: 'op-hitl-delete',
    groupId: 'group-hitl-delete',
    idempotencyKey: 'idem-hitl',
    action: 'delete',
    capability: 'manage',
    destructive: true,
    irreversible: true,
    payloadHash: hashSecurityPayload({ featureId: 'feat-x' }),
    session: agentSession(),
    ...overrides,
  });
}

interface KernelOptions {
  readonly auditSink?: (record: AuditRecord) => void;
  readonly rateLimits?: readonly RateLimitRegistration[];
  readonly hitlTtlMs?: number;
  readonly leases?: readonly SecurityWriteLease[];
  readonly quotas?: readonly QuotaState[];
}

function makeKernel(options: KernelOptions = {}): SecurityKernel {
  return createSecurityKernel({
    boundary: DEFAULT_MODELING_BOUNDARY,
    documents: [makeDocument()],
    leases: options.leases ?? [makeLease()],
    quotas: options.quotas ?? [makeQuota()],
    ...(options.auditSink === undefined ? {} : { auditSink: options.auditSink }),
    ...(options.rateLimits === undefined
      ? {}
      : { rateLimits: options.rateLimits }),
    ...(options.hitlTtlMs === undefined ? {} : { hitlTtlMs: options.hitlTtlMs }),
  });
}

function currentBase(
  kernel: SecurityKernel,
  sessionId = WRITER_SESSION_ID,
): SnapshotToken {
  const snapshot = kernel.getDocumentSnapshot(TENANT, DOC);
  if (snapshot === null) throw new Error('missing document snapshot');
  return {
    changesetId: snapshot.changesetId,
    journalSeq: snapshot.journalSeq,
    sessionId,
    branchId: snapshot.branchId,
  };
}

interface CapturedState {
  readonly snapshot: SecurityDocumentSnapshot;
  readonly counts: SecurityCounts;
}

function capture(kernel: SecurityKernel): CapturedState {
  const snapshot = kernel.getDocumentSnapshot(TENANT, DOC);
  if (snapshot === null) throw new Error('missing document snapshot');
  return { snapshot, counts: kernel.getCounts(TENANT, DOC) };
}

function expectCommitted(
  result: SecurityCommandResult,
): SecurityCommandCommitted {
  expect(result.ok).toBe(true);
  if (result.ok === false) {
    throw new Error(`expected commit, got ${result.error.code}`);
  }
  expect(result.status).toBe('committed');
  return result;
}

function expectDenied(
  result: SecurityCommandResult,
  code: SecurityErrorCode,
): SecurityCommandResult {
  expect(result.ok).toBe(false);
  if (result.ok === true) return result;
  expect(result.error.code).toBe(code);
  expect(result.writes).toBe(0);
  expect(result.zeroWrites).toBe(true);
  expect(result.mutation).toBe(false);
  expect('receipt' in result).toBe(false);
  return result;
}

function expectNoModelMutation(
  kernel: SecurityKernel,
  before: CapturedState,
): void {
  const after = capture(kernel);
  expect(after.snapshot.revision).toBe(before.snapshot.revision);
  expect(after.snapshot.journalSeq).toBe(before.snapshot.journalSeq);
  expect(after.snapshot.changesetId).toBe(before.snapshot.changesetId);
  expect(after.snapshot.digest).toBe(before.snapshot.digest);
  expect(after.snapshot.bodies).toEqual(before.snapshot.bodies);
  expect(after.counts.commands).toBe(before.counts.commands);
  expect(after.counts.opLog).toBe(before.counts.opLog);
  expect(after.counts.undo).toBe(before.counts.undo);
  expect(after.counts.quotaUsed).toBe(before.counts.quotaUsed);
}

function expectPreviewConfirmation(
  result: SecurityPreviewResult,
): HitlConfirmationSummary {
  expect(result.ok).toBe(true);
  if (result.ok === false) throw new Error(`expected preview, got ${result.error.code}`);
  expect(result.writes).toBe(0);
  expect(result.zeroWrites).toBe(true);
  expect(result.documentUnchanged).toBe(true);
  expect(result.confirmation).not.toBeNull();
  if (result.confirmation === null) throw new Error('missing confirmation');
  return result.confirmation;
}

function confirmPlan(
  kernel: SecurityKernel,
  confirmation: HitlConfirmationSummary,
  overrides: {
    readonly planDigest?: string;
    readonly actorUserId?: string;
    readonly sessionId?: string;
    readonly token?: string;
    readonly now?: number;
  } = {},
) {
  return kernel.confirm({
    confirmationId: confirmation.confirmationId,
    token: overrides.token ?? confirmation.token,
    planDigest: overrides.planDigest ?? confirmation.planDigest,
    actorUserId: overrides.actorUserId ?? AGENT,
    sessionId: overrides.sessionId ?? AGENT_SESSION_ID,
    now: overrides.now ?? 1000,
  });
}

// =============================================================================
// Authorization boundary and actor derivation
// =============================================================================

describe('authorization boundary and actor derivation', () => {
  it('uses the Hub as PDP and the modeling server as PEP', () => {
    expect(DEFAULT_MODELING_BOUNDARY).toEqual({
      pdp: 'hub',
      pep: 'modeling-server',
    });
    expect(validateAuthorizationBoundary(DEFAULT_MODELING_BOUNDARY)).toMatchObject({
      ok: true,
      boundary: { pdp: 'hub', pep: 'modeling-server' },
    });
  });

  it('rejects a client-side or non-Hub boundary', () => {
    const invalid = validateAuthorizationBoundary({
      pdp: 'client',
      pep: 'web',
    });
    expect(invalid.ok).toBe(false);
    if (invalid.ok === false) {
      expect(invalid.error.code).toBe('InvalidBoundary');
      expect(invalid.error.details.reason).toBe('pdp-must-be-hub');
    }

    expect(
      () =>
        new SecurityKernel({
          boundary: {
            pdp: 'client',
            pep: 'modeling-server',
          } as unknown as AuthorizationBoundary,
          documents: [makeDocument()],
        }),
    ).toThrow(TypeError);
  });

  it('derives user and agent identity from server session context', () => {
    const user = deriveActor(writerSession());
    expect(user.ok).toBe(true);
    if (user.ok === false) return;
    expect(user.actor).toEqual({
      userId: WRITER,
      sessionId: WRITER_SESSION_ID,
      actorKind: 'user',
      actorService: 'modeling-server',
      onBehalfOf: WRITER,
    });

    const agent = deriveActor(agentSession());
    expect(agent.ok).toBe(true);
    if (agent.ok === false) return;
    expect(agent.actor).toEqual({
      userId: AGENT,
      sessionId: AGENT_SESSION_ID,
      actorKind: 'agent',
      actorService: 'agent-harness',
      onBehalfOf: WRITER,
    });
  });

  it('forbids service principals and service actor kinds', () => {
    const servicePrincipal = deriveActor({
      ...writerSession(),
      principalKind: 'service',
    });
    expect(servicePrincipal.ok).toBe(false);
    if (servicePrincipal.ok === false) {
      expect(servicePrincipal.error.code).toBe('ServicePrincipalForbidden');
    }

    const serviceActor = deriveActor({
      ...writerSession(),
      actorKind: 'service',
    });
    expect(serviceActor.ok).toBe(false);
    if (serviceActor.ok === false) {
      expect(serviceActor.error.code).toBe('ServicePrincipalForbidden');
    }
  });

  it('rejects a human session that claims another user', () => {
    const result = deriveActor({
      ...writerSession(),
      onBehalfOf: ADMIN,
    });
    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.error.code).toBe('InvalidSession');
      expect(result.error.details.reason).toBe('on-behalf-of-mismatch');
    }
  });

  it('maps actions to capabilities and ACL permissions', () => {
    expect(requiredCapabilityForAction('doc.read', false)).toBe('read');
    expect(requiredCapabilityForAction('feature.write', false)).toBe('write');
    expect(requiredCapabilityForAction('feature.write', true)).toBe('manage');
    expect(requiredCapabilityForAction('delete', false)).toBe('manage');

    expect(requiredPermissionForAction('doc.read', false)).toBe('doc.read');
    expect(requiredPermissionForAction('export.read', false)).toBe('doc.read');
    expect(requiredPermissionForAction('feature.write', false)).toBe('doc.write');
    expect(requiredPermissionForAction('delete', false)).toBe('doc.manage');
    expect(requiredPermissionForAction('feature.write', true)).toBe('doc.manage');
    expect(requiredPermissionForAction('changeset.push', false)).toBe(
      'changeset.push',
    );

    const acl = makeDocument().acl;
    expect(hasPermission(acl, WRITER, 'doc.write')).toBe(true);
    expect(hasPermission(acl, VIEWER, 'doc.write')).toBe(false);
    expect(hasPermission(acl, 'unknown-user', 'doc.read')).toBe(false);
  });

  it('computes deterministic plan and payload digests', () => {
    const payloadHash = hashSecurityPayload({ a: 1, b: 2 });
    expect(payloadHash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSecurityPayload({ b: 2, a: 1 })).toBe(payloadHash);

    const plan = {
      opId: 'op-1',
      action: 'delete' as const,
      payloadHash,
      destructive: true,
      irreversible: true,
    };
    const digest = computePlanDigest(plan);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(computePlanDigest({ ...plan })).toBe(digest);
    expect(computePlanDigest({ ...plan, destructive: false })).not.toBe(digest);
    expect(computePlanDigest({ ...plan, irreversible: false })).not.toBe(digest);
  });
});

// =============================================================================
// Authorized write and idempotency
// =============================================================================

describe('authorized write and idempotency', () => {
  it('commits once with one group, audit row and quota charge, then replays idempotently', () => {
    const kernel = makeKernel();
    const request = baseRequest({ clientActorClaim: 'spoofed-superuser' });
    const submitted = expectCommitted(kernel.submit(request));

    expect(submitted.idempotent).toBe(false);
    expect(submitted.writes).toBe(1);
    expect(submitted.zeroWrites).toBe(false);
    expect(submitted.mutation).toBe(true);
    expect(submitted.receipt.actorUserId).toBe(WRITER);
    expect(submitted.receipt.actorService).toBe('modeling-server');
    expect(submitted.receipt.onBehalfOf).toBe(WRITER);
    expect(submitted.receipt.journalSeq).toBe(41);
    expect(submitted.receipt.auditSeq).toBe(1);
    expect(submitted.receipt.status).toBe('committed');
    expect(submitted.receipt.affected).toEqual(['body-a']);
    expect(validateReceipt(submitted.receipt)).toMatchObject({
      ok: true,
      valid: true,
      receiptStatus: 'committed',
    });

    const counts = kernel.getCounts(TENANT, DOC);
    expect(counts).toEqual({
      commands: 1,
      opLog: 1,
      undo: 1,
      audit: 1,
      confirmations: 0,
      quotaUsed: 110,
    });

    const audit = kernel.getAuditEntries();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      seq: 1,
      prevHash: null,
      eventType: 'command.committed',
      decision: 'allow',
      action: 'feature.write',
      opId: 'op-sec-1',
      groupId: 'group-sec-1',
      documentRef: DOC,
      journalSeq: 41,
      actorUserId: WRITER,
      actorService: 'modeling-server',
      onBehalfOf: WRITER,
      clientClaimedActor: 'spoofed-superuser',
      mutationApplied: true,
    });
    expect(audit[0].entryHash).toMatch(/^[0-9a-f]{64}$/);
    expect(audit[0].target).toMatchObject({
      kind: 'feature',
      tenantId: TENANT,
      documentRef: DOC,
      targetId: 'feat-1',
    });
    expect(audit[0].receipt).toMatchObject({
      opId: 'op-sec-1',
      status: 'committed',
      journalSeq: 41,
      auditSeq: 1,
    });
    expect(kernel.verifyAudit()).toMatchObject({
      valid: true,
      checked: 1,
      headSeq: 1,
      headHash: audit[0].entryHash,
    });

    const afterFirst = capture(kernel);
    const retry = expectCommitted(kernel.submit(request));
    expect(retry.idempotent).toBe(true);
    expect(retry.writes).toBe(0);
    expect(retry.zeroWrites).toBe(true);
    expect(retry.mutation).toBe(false);
    expect(retry.receipt.journalSeq).toBe(41);
    expect(retry.receipt.auditSeq).toBe(1);
    expect(retry.journalSeq).toBe(41);

    expectNoModelMutation(kernel, afterFirst);
    expect(kernel.getCounts(TENANT, DOC).audit).toBe(1);
    expect(kernel.getAuditEntries()).toHaveLength(1);
  });

  it('rejects the same idempotency key with a different payload', () => {
    const kernel = makeKernel();
    expectCommitted(kernel.submit(baseRequest()));
    const afterFirst = capture(kernel);

    const conflictPayload = { featureId: 'feat-2', value: 20 };
    const conflict = kernel.submit(
      baseRequest({
        payloadHash: hashSecurityPayload(conflictPayload),
        baseRevision: currentBase(kernel),
      }),
    );

    expectDenied(conflict, 'IdempotencyKeyReuse');
    if (conflict.ok === false) {
      expect(conflict.error.details).toMatchObject({
        idempotencyKey: 'idem-sec-1',
        previousPayloadHash: hashSecurityPayload(DEFAULT_PAYLOAD),
        requestedPayloadHash: hashSecurityPayload(conflictPayload),
      });
    }
    expectNoModelMutation(kernel, afterFirst);

    const audit = kernel.getAuditEntries();
    expect(audit).toHaveLength(2);
    expect(audit[1]).toMatchObject({
      decision: 'deny',
      reason: 'IdempotencyKeyReuse',
      mutationApplied: false,
    });
  });
});

// =============================================================================
// Authorization negatives
// =============================================================================

describe('authorization negatives', () => {
  it('denies a viewer write with zero model writes and a denial audit', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({
        session: viewerSession(),
        clientActorClaim: ADMIN,
        idempotencyKey: 'idem-unauthorized',
      }),
    );

    expectDenied(result, 'AuthorizationDenied');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({
        requiredPermission: 'doc.write',
        actorUserId: VIEWER,
        clientClaimedActor: ADMIN,
        aclVersion: ACL_VERSION,
      });
    }
    expectNoModelMutation(kernel, before);

    const audit = kernel.getAuditEntries();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      eventType: 'command.denied',
      decision: 'deny',
      reason: 'AuthorizationDenied',
      actorUserId: VIEWER,
      clientClaimedActor: ADMIN,
      mutationApplied: false,
    });
  });

  it('denies a declared capability that does not match the action', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({
        action: 'delete',
        capability: 'write',
        destructive: true,
      }),
    );

    expectDenied(result, 'CapabilityMismatch');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({
        declaredCapability: 'write',
        requiredCapability: 'manage',
      });
    }
    expectNoModelMutation(kernel, before);
  });

  it('denies a scope mismatch against the document scope', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({
        scope: { ...baseScope(), workspaceRef: 'ws-other' },
      }),
    );

    expectDenied(result, 'ScopeMismatch');
    expectNoModelMutation(kernel, before);
  });

  it('denies an unknown document', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({
        resource: {
          kind: 'feature',
          tenantId: TENANT,
          documentRef: 'doc-missing',
          targetId: 'feat-1',
        },
        scope: {
          tenantId: TENANT,
          documentRef: 'doc-missing',
          branchId: BRANCH,
        },
      }),
    );

    expectDenied(result, 'DocumentNotFound');
    expectNoModelMutation(kernel, before);
  });

  it('prevents service-account masquerade on a command path', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({
        session: { ...writerSession(), principalKind: 'service' },
        clientActorClaim: ADMIN,
      }),
    );

    expectDenied(result, 'ServicePrincipalForbidden');
    expectNoModelMutation(kernel, before);

    const audit = kernel.getAuditEntries();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      decision: 'deny',
      reason: 'ServicePrincipalForbidden',
      actorUserId: null,
      clientClaimedActor: ADMIN,
      mutationApplied: false,
    });
  });

  it('denies missing, ungranted and expired agent grants', () => {
    const missingKernel = makeKernel();
    const missingBefore = capture(missingKernel);
    const missing = missingKernel.submit(
      baseRequest({ session: agentSession({ agentGrant: undefined }) }),
    );
    expectDenied(missing, 'AgentAuthorizationDenied');
    if (missing.ok === false) {
      expect(missing.error.details.reason).toBe('missing-agent-grant');
    }
    expectNoModelMutation(missingKernel, missingBefore);

    const ungrantedKernel = makeKernel();
    const ungranted = ungrantedKernel.submit(
      agentDestructiveRequest({
        session: agentSession({
          agentGrant: {
            allowedActions: ['feature.write'],
            approvedBy: ADMIN,
          },
        }),
      }),
    );
    expectDenied(ungranted, 'AgentAuthorizationDenied');
    if (ungranted.ok === false) {
      expect(ungranted.error.details.reason).toBe('action-not-granted');
    }

    const expiredKernel = makeKernel();
    const expired = expiredKernel.submit(
      baseRequest({
        session: agentSession({
          agentGrant: {
            allowedActions: ['feature.write'],
            approvedBy: ADMIN,
            expiresAt: 500,
          },
        }),
        now: 1000,
      }),
    );
    expectDenied(expired, 'AgentAuthorizationDenied');
    if (expired.ok === false) {
      expect(expired.error.details.reason).toBe('grant-expired');
    }
  });
});

// =============================================================================
// Write lease and snapshot base
// =============================================================================

describe('write lease and snapshot base', () => {
  it('requires an active write lease', () => {
    const kernel = makeKernel({ leases: [] });
    const before = capture(kernel);

    const result = kernel.submit(baseRequest());
    expectDenied(result, 'LeaseRequired');
    expectNoModelMutation(kernel, before);
  });

  it('rejects a stale fencing generation', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({ lease: { epoch: 2, fence: 4 } }),
    );
    expectDenied(result, 'LeaseFenced');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({
        reason: 'epoch-or-fence-mismatch',
        expectedFence: 5,
        receivedFence: 4,
      });
    }
    expectNoModelMutation(kernel, before);
  });

  it('rejects a lease held by another user', () => {
    const kernel = makeKernel({
      leases: [makeLease({ holderUserId: ADMIN })],
    });
    const before = capture(kernel);

    const result = kernel.submit(baseRequest());
    expectDenied(result, 'LeaseFenced');
    if (result.ok === false) {
      expect(result.error.details.reason).toBe('holder-mismatch');
    }
    expectNoModelMutation(kernel, before);
  });

  it('rejects an expired write lease', () => {
    const kernel = makeKernel({
      leases: [makeLease({ expiresAt: 500 })],
    });
    const before = capture(kernel);

    const result = kernel.submit(baseRequest({ now: 1000 }));
    expectDenied(result, 'LeaseExpired');
    expectNoModelMutation(kernel, before);
  });

  it('rejects a stale base revision', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({
        baseRevision: { ...baseRequest().baseRevision, journalSeq: 39 },
      }),
    );
    expectDenied(result, 'StaleBase');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({
        expected: { journalSeq: 40, sessionId: WRITER_SESSION_ID },
        received: { journalSeq: 39 },
      });
    }
    expectNoModelMutation(kernel, before);
  });

  it('accepts an agent using the user session lease on behalf of that user', () => {
    const kernel = makeKernel();
    const result = expectCommitted(
      kernel.submit(baseRequest({ session: agentSession() })),
    );
    expect(result.receipt.actorUserId).toBe(AGENT);
    expect(result.receipt.onBehalfOf).toBe(WRITER);
  });

  it('checks lease holder, fence and expiry in the pure helper', () => {
    const derived = deriveActor(writerSession());
    if (derived.ok === false) throw new Error('writer derivation failed');
    const actor = derived.actor;

    expect(
      checkWriteLease(makeLease(), actor, { epoch: 2, fence: 5 }, 1000),
    ).toMatchObject({ ok: true });
    expect(
      checkWriteLease(makeLease({ expiresAt: 500 }), actor, { epoch: 2, fence: 5 }, 1000),
    ).toMatchObject({ ok: false, error: { code: 'LeaseExpired' } });
    expect(
      checkWriteLease(makeLease(), actor, { epoch: 3, fence: 5 }, 1000),
    ).toMatchObject({ ok: false, error: { code: 'LeaseFenced' } });
  });
});

// =============================================================================
// Append-only audit
// =============================================================================

describe('append-only audit', () => {
  it('records server-derived attribution and a verifiable hash chain', () => {
    const kernel = makeKernel();
    expectCommitted(
      kernel.submit(baseRequest({ clientActorClaim: 'service-account' })),
    );

    const entry = kernel.getAuditEntries()[0];
    expect(entry).toMatchObject({
      seq: 1,
      prevHash: null,
      actorUserId: WRITER,
      actorService: 'modeling-server',
      onBehalfOf: WRITER,
      clientClaimedActor: 'service-account',
      decision: 'allow',
      mutationApplied: true,
    });
    expect(entry.actorUserId).not.toBe('service-account');
    expect(entry.entryHash).toMatch(/^[0-9a-f]{64}$/);
    expect(kernel.verifyAudit()).toMatchObject({
      valid: true,
      checked: 1,
      issues: [],
    });
  });

  it('attributes an agent commit to the agent and the real user', () => {
    const kernel = makeKernel();
    const result = expectCommitted(
      kernel.submit(baseRequest({ session: agentSession() })),
    );

    expect(result.receipt.actorUserId).toBe(AGENT);
    expect(result.receipt.actorService).toBe('agent-harness');
    expect(result.receipt.onBehalfOf).toBe(WRITER);

    const entry = kernel.getAuditEntries()[0];
    expect(entry).toMatchObject({
      actorUserId: AGENT,
      actorService: 'agent-harness',
      onBehalfOf: WRITER,
      decision: 'allow',
    });
  });

  it('detects tampered audit rows', () => {
    const kernel = makeKernel();
    expectCommitted(kernel.submit(baseRequest()));

    const entries = kernel.getAuditEntries();
    entries[0] = { ...entries[0], actorUserId: 'attacker' };
    const verification = verifyAuditChain(entries);

    expect(verification.valid).toBe(false);
    expect(
      verification.issues.some((issue) => issue.reason === 'entry-hash-mismatch'),
    ).toBe(true);
  });

  it('detects deleted audit rows', () => {
    const kernel = makeKernel();
    expectCommitted(kernel.submit(baseRequest()));
    expectCommitted(
      kernel.submit(
        baseRequest({
          opId: 'op-sec-2',
          idempotencyKey: 'idem-sec-2',
          payloadHash: hashSecurityPayload({ featureId: 'feat-2' }),
          baseRevision: currentBase(kernel),
        }),
      ),
    );

    const entries = kernel.getAuditEntries();
    entries.splice(0, 1);
    const verification = verifyAuditChain(entries);

    expect(verification.valid).toBe(false);
    expect(
      verification.issues.some(
        (issue) =>
          issue.reason === 'non-monotonic-seq' ||
          issue.reason === 'broken-prev-hash',
      ),
    ).toBe(true);
  });

  it('refuses update/delete operations as append-only', () => {
    expect(checkAuditStoreOperation('append')).toMatchObject({
      ok: true,
      operation: 'append',
    });
    expect(checkAuditStoreOperation('verify')).toMatchObject({
      ok: true,
      operation: 'verify',
    });
    for (const operation of ['update', 'delete', 'truncate']) {
      const decision = checkAuditStoreOperation(operation);
      expect(decision.ok).toBe(false);
      if (decision.ok === false) {
        expect(decision.error.code).toBe('AuditAppendOnly');
      }
    }
  });

  it('fails a command closed when the audit append fails', () => {
    const kernel = makeKernel({
      auditSink: () => {
        throw new Error('audit-sink-down');
      },
    });
    const before = capture(kernel);

    const result = kernel.submit(baseRequest());
    expectDenied(result, 'AuditUnavailable');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({ failClosed: true });
    }

    expectNoModelMutation(kernel, before);
    expect(kernel.getCounts(TENANT, DOC).audit).toBe(0);
    expect(kernel.getAuditEntries()).toHaveLength(0);
    expect(kernel.verifyAudit()).toMatchObject({ valid: true, checked: 0 });
  });

  it('does not consume a HITL confirmation when audit fails', () => {
    const kernel = makeKernel({
      auditSink: () => {
        throw new Error('audit-sink-down');
      },
      hitlTtlMs: 5000,
    });
    const request = agentDestructiveRequest();
    const preview = kernel.preview(request);
    const confirmation = expectPreviewConfirmation(preview);
    expect(confirmPlan(kernel, confirmation).ok).toBe(true);

    const submitted = kernel.submit({
      ...request,
      hitlConfirmation: {
        confirmationId: confirmation.confirmationId,
        token: confirmation.token,
      },
    });

    expectDenied(submitted, 'AuditUnavailable');
    expect(kernel.getConfirmations()[0].used).toBe(false);
    expect(kernel.getDocumentSnapshot(TENANT, DOC)?.journalSeq).toBe(40);
  });

  it('produces identical chains for identical command sequences', () => {
    const first = makeKernel();
    const second = makeKernel();
    expectCommitted(first.submit(baseRequest()));
    expectCommitted(second.submit(baseRequest()));

    expect(second.getAuditEntries()[0].entryHash).toBe(
      first.getAuditEntries()[0].entryHash,
    );
    expect(first.getDocumentSnapshot(TENANT, DOC)?.digest).toBe(
      second.getDocumentSnapshot(TENANT, DOC)?.digest,
    );
  });
});

// =============================================================================
// Quota
// =============================================================================

describe('quota admission', () => {
  it('commits in-quota writes and charges each declared cost once', () => {
    const kernel = makeKernel();

    expectCommitted(kernel.submit(baseRequest({ costBytes: 10 })));
    expect(kernel.getQuota(TENANT, DOC)).toMatchObject({
      limitBytes: 1000,
      usedBytes: 110,
    });

    expectCommitted(
      kernel.submit(
        baseRequest({
          opId: 'op-sec-2',
          idempotencyKey: 'idem-sec-2',
          payloadHash: hashSecurityPayload({ featureId: 'feat-2', value: 20 }),
          baseRevision: currentBase(kernel),
          costBytes: 15,
        }),
      ),
    );
    expect(kernel.getQuota(TENANT, DOC)).toMatchObject({ usedBytes: 125 });
  });

  it('rejects an over-quota write before mutation with unchanged usage', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({ idempotencyKey: 'idem-quota', costBytes: 950 }),
    );

    expectDenied(result, 'QuotaExceeded');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({
        limitBytes: 1000,
        usedBytes: 100,
        requestedBytes: 950,
      });
    }
    expectNoModelMutation(kernel, before);
    expect(kernel.getCounts(TENANT, DOC).quotaUsed).toBe(100);

    const audit = kernel.getAuditEntries();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      eventType: 'quota.denied',
      decision: 'deny',
      reason: 'QuotaExceeded',
      mutationApplied: false,
    });
  });

  it('evaluates quota purely and rejects malformed cost before actor derivation', () => {
    const quota = makeQuota();
    expect(evaluateQuota(quota, 900)).toMatchObject({
      allowed: true,
      remainingBytes: 0,
    });
    expect(evaluateQuota(quota, 901)).toMatchObject({
      allowed: false,
      code: 'QuotaExceeded',
    });

    const kernel = makeKernel();
    const result = kernel.submit(baseRequest({ costBytes: -1 }));
    expectDenied(result, 'InvalidRequest');
    expect(kernel.getAuditEntries()).toHaveLength(0);
    expect(kernel.getDocumentSnapshot(TENANT, DOC)?.journalSeq).toBe(40);
  });
});

// =============================================================================
// Rate limit
// =============================================================================

describe('rate limiting', () => {
  it('evaluates a deterministic fixed window', () => {
    const policy = { limit: 2, windowMs: 100 };
    const first = evaluateRateLimit(policy, undefined, 1000);
    expect(first.allowed).toBe(true);
    if (first.allowed === false) return;
    expect(first.state).toEqual({ windowStart: 1000, used: 1 });
    expect(first.remaining).toBe(1);

    const second = evaluateRateLimit(policy, first.state, 1050);
    expect(second.allowed).toBe(true);
    if (second.allowed === false) return;
    expect(second.state).toEqual({ windowStart: 1000, used: 2 });

    const third = evaluateRateLimit(policy, second.state, 1099);
    expect(third.allowed).toBe(false);
    if (third.allowed === true) return;
    expect(third.code).toBe('RateLimitExceeded');
    expect(third.retryAfterMs).toBe(1);

    const reset = evaluateRateLimit(policy, third.state, 1100);
    expect(reset.allowed).toBe(true);
    if (reset.allowed === false) return;
    expect(reset.state).toEqual({ windowStart: 1100, used: 1 });
  });

  it('rejects over-rate writes with zero model writes and no charge on retry', () => {
    const kernel = makeKernel({
      rateLimits: [
        {
          tenantId: TENANT,
          documentRef: DOC,
          policy: { limit: 1, windowMs: 1000 },
        },
      ],
    });

    expectCommitted(kernel.submit(baseRequest()));
    const afterFirst = capture(kernel);

    const retry = expectCommitted(kernel.submit(baseRequest()));
    expect(retry.idempotent).toBe(true);

    const secondPayload = { featureId: 'feat-2', value: 20 };
    const denied = kernel.submit(
      baseRequest({
        opId: 'op-sec-2',
        idempotencyKey: 'idem-sec-2',
        payloadHash: hashSecurityPayload(secondPayload),
        baseRevision: currentBase(kernel),
      }),
    );
    expectDenied(denied, 'RateLimitExceeded');
    if (denied.ok === false) {
      expect(denied.error.details).toMatchObject({
        limit: 1,
        windowMs: 1000,
      });
    }
    expectNoModelMutation(kernel, afterFirst);

    const audit = kernel.getAuditEntries();
    expect(audit[audit.length - 1]).toMatchObject({
      eventType: 'ratelimit.denied',
      decision: 'deny',
      reason: 'RateLimitExceeded',
      mutationApplied: false,
    });

    const reset = expectCommitted(
      kernel.submit(
        baseRequest({
          opId: 'op-sec-2',
          idempotencyKey: 'idem-sec-2',
          payloadHash: hashSecurityPayload(secondPayload),
          baseRevision: currentBase(kernel),
          now: 2500,
        }),
      ),
    );
    expect(reset.receipt.journalSeq).toBe(42);
  });
});

// =============================================================================
// HITL
// =============================================================================

describe('HITL preview / confirm / commit', () => {
  it('commits one destructive agent group with a single-use confirmation', () => {
    const kernel = makeKernel();
    const request = agentDestructiveRequest();
    const beforePreview = capture(kernel);

    const preview = kernel.preview(request);
    const confirmation = expectPreviewConfirmation(preview);
    expect(confirmation.planDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(confirmation.expiresAt).toBe(1000 + 300_000);

    expectNoModelMutation(kernel, beforePreview);
    expect(kernel.getCounts(TENANT, DOC).confirmations).toBe(1);
    expect(kernel.getAuditEntries()).toHaveLength(0);
    expect(kernel.getConfirmations()[0]).toMatchObject({
      approved: false,
      used: false,
      destructive: true,
      irreversible: true,
    });

    const confirmed = confirmPlan(kernel, confirmation);
    expect(confirmed.ok).toBe(true);
    if (confirmed.ok === true) {
      expect(confirmed.approved).toBe(true);
    }
    expect(kernel.getConfirmations()[0].approved).toBe(true);

    const submitted = expectCommitted(
      kernel.submit({
        ...request,
        hitlConfirmation: {
          confirmationId: confirmation.confirmationId,
          token: confirmation.token,
        },
      }),
    );
    expect(submitted.receipt.confirmationId).toBe(
      confirmation.confirmationId,
    );
    expect(submitted.receipt.journalSeq).toBe(41);
    expect(kernel.getConfirmations()[0].used).toBe(true);
    expect(kernel.getCounts(TENANT, DOC)).toMatchObject({
      commands: 1,
      opLog: 1,
      undo: 1,
      audit: 1,
      confirmations: 1,
    });

    const audit = kernel.getAuditEntries()[0];
    expect(audit).toMatchObject({
      eventType: 'command.destructive.committed',
      decision: 'allow',
      actorUserId: AGENT,
      actorService: 'agent-harness',
      onBehalfOf: WRITER,
      confirmationId: confirmation.confirmationId,
      mutationApplied: true,
    });
    expect(audit.planDigest).toBe(confirmation.planDigest);

    const afterCommit = capture(kernel);
    const reuse = kernel.submit({
      ...request,
      opId: 'op-hitl-delete-2',
      idempotencyKey: 'idem-hitl-2',
      payloadHash: hashSecurityPayload({ featureId: 'feat-y' }),
      baseRevision: currentBase(kernel),
      hitlConfirmation: {
        confirmationId: confirmation.confirmationId,
        token: confirmation.token,
      },
    });
    expectDenied(reuse, 'HitlConfirmationReused');
    expectNoModelMutation(kernel, afterCommit);
  });

  it('requires HITL for a human irreversible operation', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(
      baseRequest({
        action: 'delete',
        capability: 'manage',
        destructive: false,
        irreversible: true,
      }),
    );

    expectDenied(result, 'HitlRequired');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({
        previewRequired: true,
        reason: 'confirmationMissing',
      });
    }
    expectNoModelMutation(kernel, before);
  });

  it('requires HITL for an agent destructive write without confirmation', () => {
    const kernel = makeKernel();
    const before = capture(kernel);

    const result = kernel.submit(agentDestructiveRequest());
    expectDenied(result, 'HitlRequired');
    if (result.ok === false) {
      expect(result.error.details).toMatchObject({ previewRequired: true });
    }
    expectNoModelMutation(kernel, before);

    const audit = kernel.getAuditEntries();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      decision: 'deny',
      reason: 'HitlRequired',
      actorUserId: AGENT,
      actorService: 'agent-harness',
      onBehalfOf: WRITER,
      mutationApplied: false,
    });
  });

  it('rejects an expired confirmation', () => {
    const kernel = makeKernel({ hitlTtlMs: 500 });
    const request = agentDestructiveRequest({ now: 1000 });
    const confirmation = expectPreviewConfirmation(kernel.preview(request));
    expect(confirmation.expiresAt).toBe(1500);

    const lateConfirm = confirmPlan(kernel, confirmation, { now: 1501 });
    expect(lateConfirm.ok).toBe(false);
    if (lateConfirm.ok === false) {
      expect(lateConfirm.error.code).toBe('HitlConfirmationExpired');
    }

    expect(confirmPlan(kernel, confirmation, { now: 1000 }).ok).toBe(true);
    const lateSubmit = kernel.submit({
      ...request,
      now: 1501,
      hitlConfirmation: {
        confirmationId: confirmation.confirmationId,
        token: confirmation.token,
      },
    });
    expectDenied(lateSubmit, 'HitlConfirmationExpired');
  });

  it('rejects confirmation token, plan, actor and session mismatches', () => {
    const kernel = makeKernel();
    const request = agentDestructiveRequest();
    const confirmation = expectPreviewConfirmation(kernel.preview(request));

    const wrongToken = confirmPlan(kernel, confirmation, {
      token: 'wrong-token',
    });
    expect(wrongToken.ok).toBe(false);
    if (wrongToken.ok === false) {
      expect(wrongToken.error.code).toBe('HitlConfirmationUnknown');
    }

    const wrongPlan = confirmPlan(kernel, confirmation, {
      planDigest: 'a'.repeat(64),
    });
    expect(wrongPlan.ok).toBe(false);
    if (wrongPlan.ok === false) {
      expect(wrongPlan.error.code).toBe('HitlConfirmationMismatch');
      expect(wrongPlan.error.details.field).toBe('planDigest');
    }

    const wrongActor = confirmPlan(kernel, confirmation, {
      actorUserId: VIEWER,
    });
    expect(wrongActor.ok).toBe(false);
    if (wrongActor.ok === false) {
      expect(wrongActor.error.code).toBe('HitlConfirmationMismatch');
      expect(wrongActor.error.details.field).toBe('actorOrSession');
    }

    const wrongSession = confirmPlan(kernel, confirmation, {
      sessionId: 'sess-other',
    });
    expect(wrongSession.ok).toBe(false);
    if (wrongSession.ok === false) {
      expect(wrongSession.error.code).toBe('HitlConfirmationMismatch');
    }

    expect(kernel.getConfirmations()[0].approved).toBe(false);
  });

  it('binds the confirmation to the exact payload and plan', () => {
    const kernel = makeKernel();
    const request = agentDestructiveRequest();
    const confirmation = expectPreviewConfirmation(kernel.preview(request));
    expect(confirmPlan(kernel, confirmation).ok).toBe(true);

    const changedPersisted = hashSecurityPayload({ featureId: 'feat-z' });
    const before = capture(kernel);
    const changed = kernel.submit({
      ...request,
      payloadHash: changedPersisted,
      hitlConfirmation: {
        confirmationId: confirmation.confirmationId,
        token: confirmation.token,
      },
    });

    expectDenied(changed, 'HitlConfirmationMismatch');
    if (changed.ok === false) {
      expect(changed.error.details.reason).toBe('planOrPayloadChanged');
    }
    expectNoModelMutation(kernel, before);
  });
});

// =============================================================================
// Fake-success receipt rejection
// =============================================================================

describe('receipt validation', () => {
  it('accepts a real committed receipt and rejects masked faults', () => {
    const kernel = makeKernel();
    const receipt = expectCommitted(kernel.submit(baseRequest())).receipt;

    expect(validateReceipt(receipt)).toMatchObject({
      ok: true,
      valid: true,
      receiptStatus: 'committed',
    });

    const failedChild: CommandReceipt = {
      ...receipt,
      childOpReceipts: [{ opId: 'op-a', status: 'failed' }],
    };
    const maskedChild = validateReceipt(failedChild);
    expect(maskedChild.ok).toBe(false);
    if (maskedChild.ok === false) {
      expect(maskedChild.error.code).toBe('OkMasksFault');
    }

    const okButFailed = validateReceipt({ ok: true, status: 'failed' });
    expect(okButFailed.ok).toBe(false);
    if (okButFailed.ok === false) {
      expect(okButFailed.error.code).toBe('OkMasksFault');
    }
  });

  it('rejects a committed receipt without audit, journal or actor', () => {
    const kernel = makeKernel();
    const receipt = expectCommitted(kernel.submit(baseRequest())).receipt;

    const missingAudit = validateReceipt({ ...receipt, auditSeq: 0 });
    expect(missingAudit.ok).toBe(false);
    if (missingAudit.ok === false) {
      expect(missingAudit.error.code).toBe('MissingAudit');
    }

    const missingJournal = validateReceipt({ ...receipt, journalSeq: 0 });
    expect(missingJournal.ok).toBe(false);
    if (missingJournal.ok === false) {
      expect(missingJournal.error.code).toBe('InvalidReceipt');
      expect(missingJournal.error.details.reason).toBe(
        'committed-without-journal-sequence',
      );
    }

    const missingActor = validateReceipt({ ...receipt, actorUserId: '' });
    expect(missingActor.ok).toBe(false);
    if (missingActor.ok === false) {
      expect(missingActor.error.code).toBe('InvalidReceipt');
      expect(missingActor.error.details.reason).toBe(
        'committed-without-actor-attribution',
      );
    }

    const missing = validateReceipt(undefined);
    expect(missing.ok).toBe(false);
    if (missing.ok === false) {
      expect(missing.error.code).toBe('InvalidReceipt');
    }
  });

  it('never exposes a receipt from a denied command', () => {
    const kernel = makeKernel();
    const denied = kernel.submit(
      baseRequest({ session: viewerSession() }),
    );
    expect(denied.ok).toBe(false);
    if (denied.ok === false) {
      expect(denied.error.code).toBe('AuthorizationDenied');
    }
    expect('receipt' in denied).toBe(false);
  });
});

// =============================================================================
// Consolidated zero-write denial invariant
// =============================================================================

describe('zero-write denial invariant', () => {
  it('never mutates model, journal, undo or quota for any denial class', () => {
    const scenarios: Array<{
      readonly kernel: SecurityKernel;
      readonly request: CommandRequest;
    }> = [
      {
        kernel: makeKernel(),
        request: baseRequest({ session: viewerSession() }),
      },
      {
        kernel: makeKernel(),
        request: baseRequest({
          baseRevision: { ...baseRequest().baseRevision, journalSeq: 39 },
        }),
      },
      {
        kernel: makeKernel({ leases: [] }),
        request: baseRequest(),
      },
      {
        kernel: makeKernel(),
        request: baseRequest({ costBytes: 950 }),
      },
      {
        kernel: makeKernel(),
        request: agentDestructiveRequest(),
      },
    ];

    for (const scenario of scenarios) {
      const before = capture(scenario.kernel);
      const result = scenario.kernel.submit(scenario.request);

      expect(result.ok).toBe(false);
      if (result.ok === true) continue;
      expect(result.writes).toBe(0);
      expect(result.zeroWrites).toBe(true);
      expect(result.mutation).toBe(false);
      expectNoModelMutation(scenario.kernel, before);

      const audit = scenario.kernel.getAuditEntries();
      expect(audit.length).toBeGreaterThan(0);
      expect(audit[audit.length - 1]).toMatchObject({
        decision: 'deny',
        mutationApplied: false,
      });
    }
  });
});

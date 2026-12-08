/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B-06j collaboration / presence / comments / multi-writer reservation
 * contract tests.
 *
 * Pure unit tests only: no RPC, no backend, no BIS/EDE/OpLog, no WebSocket,
 * no live stack and no product-evidence claim. All identifiers and logical
 * times are deterministic fixtures.
 */

import { describe, expect, it } from 'vitest';

import {
  COLLABORATION_CONTRACT_VERSION,
  type CollaborationAuditRecord,
  type CollaborationKernel,
  type CollaborationPermission,
  type CollaborationSession,
  type CollaborationSessionSpec,
  type CommittedOperationSpec,
  createCollaborationKernel,
  isPositionalAnchorKey,
  sessionIpcChannelId,
  sessionUndoOwnerKey,
  validateCommentAnchor,
} from './collaboration.js';
import type { PersistentRef } from './identity.js';

// =============================================================================
// Deterministic fixtures
// =============================================================================

const TENANT = 'tenant-collab';
const DOC = 'doc-collab-1';
const WORKSPACE = 'ws-collab-1';
const BRANCH = 'branch-main';
const CHANGESET = 'cs-collab-0';

const ALL_PERMISSIONS: readonly CollaborationPermission[] = [
  'presence.read',
  'presence.write',
  'comment.read',
  'comment.write',
  'comment.resolve',
];

const DEFAULT_ACL: Readonly<
  Record<string, readonly CollaborationPermission[]>
> = {
  'user-a': ALL_PERMISSIONS,
  'user-b': ALL_PERMISSIONS,
  'user-viewer': ['presence.read', 'comment.read'],
};

const ENTITY_REF = {
  kind: 'face',
  scope: {
    documentRef: { documentToken: 'doc-token-1' },
    workspaceRef: { workspaceId: 'workspace-token-1' },
    versionRef: { kind: 'pinned', changesetId: 'cs-token-1' },
    configContext: { mode: 'default' },
  },
  bodyId: 'body-stable-1',
  faceId: 'face-stable-1',
} as unknown as PersistentRef;

const BODY_REF = {
  kind: 'body',
  scope: {
    documentRef: { documentToken: 'doc-token-1' },
    workspaceRef: { workspaceId: 'workspace-token-1' },
    versionRef: { kind: 'pinned', changesetId: 'cs-token-1' },
    configContext: { mode: 'default' },
  },
  bodyId: 'body-stable-1',
} as unknown as PersistentRef;

interface MakeKernelOptions {
  multiWriterReserve?: boolean;
  acl?: Readonly<Record<string, readonly CollaborationPermission[]>>;
  auditSink?: (record: CollaborationAuditRecord) => void;
}

function makeKernel(options: MakeKernelOptions = {}): CollaborationKernel {
  return createCollaborationKernel({
    tenantId: TENANT,
    documentId: DOC,
    workspaceId: WORKSPACE,
    branchId: BRANCH,
    initialChangesetId: CHANGESET,
    acl: options.acl ?? DEFAULT_ACL,
    ...(options.multiWriterReserve === undefined
      ? {}
      : { multiWriterReserve: options.multiWriterReserve }),
    ...(options.auditSink === undefined ? {} : { auditSink: options.auditSink }),
  });
}

function register(
  kernel: CollaborationKernel,
  sessionId: string,
  userId: string,
  overrides: Partial<CollaborationSessionSpec> = {},
): CollaborationSession {
  const result = kernel.registerSession({
    sessionId,
    userId,
    documentId: DOC,
    workspaceId: WORKSPACE,
    branchId: BRANCH,
    ...overrides,
  });
  if (!result.ok) {
    throw new Error(
      `registerSession failed: ${(result as { code: string }).code}`,
    );
  }
  return result.session;
}

function claim(
  kernel: CollaborationKernel,
  session: CollaborationSession,
  fence = 1,
  epoch?: number,
): void {
  const result = kernel.claimLease(
    session,
    epoch === undefined ? { fence } : { fence, epoch },
  );
  if (!result.ok) {
    throw new Error(`claimLease failed: ${(result as { code: string }).code}`);
  }
}

function operationSpec(
  kernel: CollaborationKernel,
  opId: string,
  overrides: Record<string, unknown> = {},
): CommittedOperationSpec {
  return {
    opId,
    baseRevision: kernel.currentToken(),
    status: 'committed',
    executor: 'modeling-server',
    ...overrides,
  };
}

function publish(
  kernel: CollaborationKernel,
  session: CollaborationSession,
  opId: string,
  overrides: Record<string, unknown> = {},
): void {
  const result = kernel.publishCommittedOperation(
    session,
    operationSpec(kernel, opId, overrides),
  );
  if (!result.ok) {
    throw new Error(
      `publishCommittedOperation failed: ${(result as { code: string }).code}`,
    );
  }
}

function expectRejected(
  result: unknown,
  code: string,
  status?: 'rejected' | 'conflict',
): void {
  const value = result as {
    ok: boolean;
    code?: string;
    status?: string;
    geometryWrites?: number;
    journalWrites?: number;
  };
  expect(value.ok).toBe(false);
  expect(value.code).toBe(code);
  expect(value.status).toBe(status ?? 'rejected');
  expect(value.geometryWrites).toBe(0);
  expect(value.journalWrites).toBe(0);
}

function handoff(
  kernel: CollaborationKernel,
  from: CollaborationSession,
  toSessionId: string,
  fence: number,
): void {
  const result = kernel.handoffLease(from, { toSessionId, fence });
  if (!result.ok) {
    throw new Error(
      `handoffLease failed: ${(result as { code: string }).code}`,
    );
  }
}

// =============================================================================
// Session isolation
// =============================================================================

describe('collaboration session isolation', () => {
  it('exposes the additive contract version and unique session ownership keys', () => {
    expect(COLLABORATION_CONTRACT_VERSION).toBe(
      'map-collaboration-presence/1',
    );

    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    const b = register(kernel, 'sess-b', 'user-b');

    expect(a.briefcaseId).toBe('briefcase-sess-a');
    expect(b.briefcaseId).toBe('briefcase-sess-b');
    expect(a.briefcaseId).not.toBe(b.briefcaseId);
    expect(a.ipcChannelId).toBe(sessionIpcChannelId('sess-a'));
    expect(b.ipcChannelId).toBe(sessionIpcChannelId('sess-b'));
    expect(a.ipcChannelId).not.toBe(b.ipcChannelId);
    expect(a.undoOwnerKey).toBe(sessionUndoOwnerKey(a));
    expect(b.undoOwnerKey).toBe(sessionUndoOwnerKey(b));
    expect(a.undoOwnerKey).not.toBe(b.undoOwnerKey);
    expect(a.writeEligible).toBe(false);
    expect(b.writeEligible).toBe(false);
  });

  it('rejects duplicate session, briefcase and IPC ownership', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');

    expectRejected(
      kernel.registerSession({
        sessionId: 'sess-a',
        userId: 'user-a',
        documentId: DOC,
        workspaceId: WORKSPACE,
        branchId: BRANCH,
      }),
      'duplicate-session',
    );
    expectRejected(
      kernel.registerSession({
        sessionId: 'sess-c',
        userId: 'user-a',
        documentId: DOC,
        workspaceId: WORKSPACE,
        branchId: BRANCH,
        briefcaseId: a.briefcaseId,
      }),
      'duplicate-briefcase',
    );
    expectRejected(
      kernel.registerSession({
        sessionId: 'sess-d',
        userId: 'user-a',
        documentId: DOC,
        workspaceId: WORKSPACE,
        branchId: BRANCH,
        ipcChannelId: a.ipcChannelId,
      }),
      'ipc-isolation',
    );
  });

  it('fails closed on a forged cross-session IPC channel', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);

    const forged = {
      ...a,
      ipcChannelId: sessionIpcChannelId('sess-b'),
    };
    const result = kernel.publishCommittedOperation(
      forged,
      operationSpec(kernel, 'op-forged'),
    );

    expectRejected(result, 'ipc-isolation');
    expect(kernel.events()).toHaveLength(0);
    expect(kernel.modelJournalSeq()).toBe(0);
  });

  it('never lets one session undo another session operation', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);
    publish(kernel, a, 'op-a');

    const b = register(kernel, 'sess-b', 'user-b');
    handoff(kernel, a, 'sess-b', 2);
    publish(kernel, b, 'op-b');

    const storedB = kernel.getSession('sess-b');
    expect(storedB?.writeEligible).toBe(true);
    expect(kernel.getSession('sess-a')?.writeEligible).toBe(false);

    const sequenceBefore = kernel.modelJournalSeq();
    const crossUndo = kernel.undoPublishedOperation(b, 'op-a');
    expectRejected(crossUndo, 'cross-session-undo');
    expect(kernel.modelJournalSeq()).toBe(sequenceBefore);

    const ownUndo = kernel.undoPublishedOperation(b, 'op-b');
    expect(ownUndo.ok).toBe(true);
    if (!ownUndo.ok) return;
    expect(ownUndo.status).toBe('undone');
    expect(ownUndo.stackSize).toBe(0);
    expect(ownUndo.event.kind).toBe('undo');
    expect(ownUndo.event.sessionId).toBe('sess-b');
  });
});

// =============================================================================
// Lease handoff and stale fencing
// =============================================================================

describe('journaled lease handoff and fencing', () => {
  it('records an actor-attributed handoff event and closes the old session', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);
    publish(kernel, a, 'op-a');
    register(kernel, 'sess-b', 'user-b');

    const base = kernel.currentToken();
    const result = kernel.handoffLease(a, {
      toSessionId: 'sess-b',
      fence: 2,
      opId: 'handoff-1',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.status).toBe('committed');
    expect(result.geometryWrites).toBe(0);
    expect(result.journalWrites).toBe(1);
    expect(result.event.kind).toBe('lease-handoff');
    expect(result.event.actorUserId).toBe('user-a');
    expect(result.event.sessionId).toBe('sess-b');
    expect(result.event.opId).toBe('handoff-1');
    expect(result.event.baseRevision).toEqual(base);
    expect(result.event.resultRevision.sessionId).toBe('sess-b');
    expect(result.event.resultRevision.journalSeq).toBe(
      base.journalSeq + 1,
    );
    expect(result.event.lease?.from.holderSessionId).toBe('sess-a');
    expect(result.event.lease?.from.fence).toBe(1);
    expect(result.event.lease?.to.holderSessionId).toBe('sess-b');
    expect(result.event.lease?.to.fence).toBe(2);
    expect(result.event.lease?.to.epoch).toBe(2);

    const lease = kernel.lease();
    expect(lease?.holderSessionId).toBe('sess-b');
    expect(lease?.fence).toBe(2);
    expect(lease?.epoch).toBe(2);

    expectRejected(
      kernel.publishCommittedOperation(a, operationSpec(kernel, 'op-old')),
      'not-lease-owner',
    );

    const b = kernel.getSession('sess-b');
    if (b === null) throw new Error('missing session b');
    const publishB = kernel.publishCommittedOperation(
      b,
      operationSpec(kernel, 'op-b'),
    );
    expect(publishB.ok).toBe(true);
    if (!publishB.ok) return;
    expect(publishB.stackSize).toBe(1);
    expect(publishB.event.sessionId).toBe('sess-b');
    expect(publishB.event.actorUserId).toBe('user-b');
  });

  it('fails closed on stale fences, epochs and non-increasing handoffs', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 2);
    register(kernel, 'sess-b', 'user-b');

    expectRejected(kernel.claimLease(a, { fence: 1 }), 'lease-fenced');
    expectRejected(
      kernel.claimLease(a, { fence: 2, epoch: 3 }),
      'lease-fenced',
    );
    expectRejected(
      kernel.handoffLease(a, { toSessionId: 'sess-b', fence: 2 }),
      'invalid-handoff',
    );

    handoff(kernel, a, 'sess-b', 3);
    const b = kernel.getSession('sess-b');
    if (b === null) throw new Error('missing session b');
    expectRejected(
      kernel.handoffLease(a, { toSessionId: 'sess-b', fence: 4 }),
      'not-lease-owner',
    );
    expectRejected(kernel.claimLease(a, { fence: 4 }), 'not-lease-owner');
    expect(kernel.lease()?.fence).toBe(3);
    expect(kernel.lease()?.epoch).toBe(2);
  });
});

// =============================================================================
// Presence: zero model authority and disconnect cleanup
// =============================================================================

describe('presence zero-write boundary and cleanup', () => {
  it('joins and refreshes presence without journal or lease mutation', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);
    publish(kernel, a, 'op-a');

    const b = register(kernel, 'sess-b', 'user-b');
    const leaseBefore = kernel.lease();
    const eventsBefore = kernel.events().length;
    const sequenceBefore = kernel.modelJournalSeq();

    const joined = kernel.joinPresence(b, {
      cursor: { x: 12, y: 34 },
      selection: [ENTITY_REF],
      now: 10,
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.status).toBe('joined');
    expect(joined.geometryWrites).toBe(0);
    expect(joined.journalWrites).toBe(0);
    expect(joined.modelJournalSeq).toBe(sequenceBefore);
    expect(joined.duplicate).toBe(false);
    expect(joined.presence.status).toBe('online');
    expect(joined.presence.userId).toBe('user-b');
    expect(joined.presence.cursor).toEqual({ x: 12, y: 34 });
    expect(joined.presence.selection).toHaveLength(1);

    expect(kernel.modelJournalSeq()).toBe(sequenceBefore);
    expect(kernel.events()).toHaveLength(eventsBefore);
    expect(kernel.lease()).toEqual(leaseBefore);

    const refreshed = kernel.joinPresence(b, { now: 20 });
    expect(refreshed.ok).toBe(true);
    if (!refreshed.ok) return;
    expect(refreshed.duplicate).toBe(true);
    expect(refreshed.presence.presenceId).toBe(joined.presence.presenceId);
    expect(kernel.presence()).toHaveLength(1);
    expect(kernel.modelJournalSeq()).toBe(sequenceBefore);
    expect(kernel.events()).toHaveLength(eventsBefore);
  });

  it('denies presence writes without ACL permission and audits attribution', () => {
    const kernel = makeKernel();
    const viewer = register(kernel, 'sess-viewer', 'user-viewer');

    const result = kernel.joinPresence(viewer, { now: 5 });
    expectRejected(result, 'authorization-denied');
    expect(kernel.presence()).toHaveLength(0);
    expect(kernel.modelJournalSeq()).toBe(0);

    const audit = kernel.auditTrail();
    const denial = audit[audit.length - 1];
    expect(denial.decision).toBe('deny');
    expect(denial.code).toBe('authorization-denied');
    expect(denial.actorUserId).toBe('user-viewer');
    expect(denial.sessionId).toBe('sess-viewer');
    expect(denial.geometryWrites).toBe(0);
    expect(denial.journalWrites).toBe(0);
  });

  it('disconnect cleanup removes only that session presence and keeps the lease', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    const b = register(kernel, 'sess-b', 'user-b');
    claim(kernel, a, 1);

    expect(kernel.joinPresence(a, { now: 1 }).ok).toBe(true);
    expect(kernel.joinPresence(b, { now: 2 }).ok).toBe(true);
    const leaseBefore = kernel.lease();
    const sequenceBefore = kernel.modelJournalSeq();

    const result = kernel.disconnectPresence('sess-a', 9);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status).toBe('left');
    expect(result.geometryWrites).toBe(0);
    expect(result.journalWrites).toBe(0);
    expect(result.modelJournalSeq).toBe(sequenceBefore);
    expect(result.disconnected).toHaveLength(1);
    expect(result.disconnected[0].status).toBe('offline');
    expect(result.disconnected[0].sessionId).toBe('sess-a');

    expect(kernel.presence().map((entry) => entry.sessionId)).toEqual([
      'sess-b',
    ]);
    expect(kernel.modelJournalSeq()).toBe(sequenceBefore);
    expect(kernel.lease()).toEqual(leaseBefore);

    const audit = kernel.auditTrail();
    const disconnectAudit = audit[audit.length - 1];
    expect(disconnectAudit.eventType).toBe('presence.disconnected');
    expect(disconnectAudit.actorUserId).toBe('user-a');
    expect(disconnectAudit.sessionId).toBe('sess-a');

    const again = kernel.disconnectPresence('sess-a', 10);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(again.disconnected).toHaveLength(0);
  });
});

// =============================================================================
// Comments: persistent anchors only
// =============================================================================

describe('comment anchors are persistent names, never positions', () => {
  it('accepts feature-id and persistent entity anchors with zero model writes', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    const b = register(kernel, 'sess-b', 'user-b');

    const featureComment = kernel.createComment(a, {
      body: 'check this fillet',
      anchor: { kind: 'feature', featureId: 'feature-stable-1' },
      now: 1,
    });
    expect(featureComment.ok).toBe(true);
    if (!featureComment.ok) return;
    expect(featureComment.comment.anchorStatus).toBe('active');
    expect(featureComment.comment.status).toBe('open');
    expect(featureComment.comment.userId).toBe('user-a');
    expect(featureComment.geometryWrites).toBe(0);
    expect(featureComment.journalWrites).toBe(0);

    const entityComment = kernel.createComment(b, {
      body: 'face note',
      anchor: { kind: 'entity', ref: ENTITY_REF },
      now: 2,
    });
    expect(entityComment.ok).toBe(true);
    if (!entityComment.ok) return;
    expect(entityComment.comment.anchor?.kind).toBe('entity');

    const unanchored = kernel.createComment(b, {
      body: 'general note',
      now: 3,
    });
    expect(unanchored.ok).toBe(true);
    if (!unanchored.ok) return;
    expect(unanchored.comment.anchor).toBeNull();
    expect(unanchored.comment.anchorStatus).toBe('none');

    expect(kernel.modelJournalSeq()).toBe(0);
    expect(kernel.events()).toHaveLength(0);
    expect(kernel.comments()).toHaveLength(3);
  });

  it('rejects row, line, index and legacy positional anchors', () => {
    expect(isPositionalAnchorKey('rowIndex')).toBe(true);
    expect(isPositionalAnchorKey('treeRow')).toBe(true);
    expect(isPositionalAnchorKey('lineNumber')).toBe(true);
    expect(isPositionalAnchorKey('areaRank')).toBe(true);
    expect(isPositionalAnchorKey('ordinal')).toBe(true);
    expect(isPositionalAnchorKey('featureId')).toBe(false);
    expect(isPositionalAnchorKey('bodyId')).toBe(false);
    expect(isPositionalAnchorKey('faceId')).toBe(false);

    const rowIndex = validateCommentAnchor({
      kind: 'feature',
      featureId: 'feature-stable-1',
      rowIndex: 3,
    });
    expect(rowIndex.ok).toBe(false);
    if (rowIndex.ok) return;
    expect((rowIndex as { code: string }).code).toBe(
      'positional-anchor-forbidden',
    );

    const numericFeatureId = validateCommentAnchor({
      kind: 'feature',
      featureId: '12',
    });
    expect(numericFeatureId.ok).toBe(false);
    if (numericFeatureId.ok) return;
    expect((numericFeatureId as { code: string }).code).toBe(
      'invalid-anchor',
    );

    const indexedEntity = validateCommentAnchor({
      kind: 'entity',
      ref: { ...(ENTITY_REF as unknown as Record<string, unknown>), index: 0 },
    });
    expect(indexedEntity.ok).toBe(false);
    if (indexedEntity.ok) return;
    expect((indexedEntity as { code: string }).code).toBe(
      'positional-anchor-forbidden',
    );

    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    const result = kernel.createComment(a, {
      body: 'positional anchor',
      anchor: { kind: 'feature', featureId: 'feature-stable-1', row: 1 },
      now: 4,
    });
    expectRejected(result, 'positional-anchor-forbidden');
    expect(kernel.comments()).toHaveLength(0);
    expect(kernel.modelJournalSeq()).toBe(0);

    const audit = kernel.auditTrail();
    const denial = audit[audit.length - 1];
    expect(denial.decision).toBe('deny');
    expect(denial.actorUserId).toBe('user-a');
    expect(denial.sessionId).toBe('sess-a');
  });

  it('orphans unresolved anchors and never rebinds them', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');

    const created = kernel.createComment(a, {
      body: 'face note',
      anchor: { kind: 'entity', ref: ENTITY_REF },
      now: 1,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const orphaned = kernel.orphanComment(
      a,
      created.comment.commentId,
      'rebuild removed the referenced topology',
      2,
    );
    expect(orphaned.ok).toBe(true);
    if (!orphaned.ok) return;
    expect(orphaned.status).toBe('orphaned');
    expect(orphaned.comment.anchorStatus).toBe('orphaned');
    expect(orphaned.comment.orphanReason).toContain('rebuild');

    const rebound = kernel.rebindCommentAnchor(
      a,
      created.comment.commentId,
      { kind: 'entity', ref: ENTITY_REF },
    );
    expectRejected(rebound, 'anchor-orphaned');
    expect(kernel.comments()[0].anchorStatus).toBe('orphaned');
    expect(kernel.modelJournalSeq()).toBe(0);
  });
});

// =============================================================================
// Per-operation events
// =============================================================================

describe('ordered per-operation collaboration events', () => {
  it('publishes actor-attributed committed events with base/result revisions', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);

    const base = kernel.currentToken();
    const first = kernel.publishCommittedOperation(
      a,
      operationSpec(kernel, 'op-1', {
        affectedFeatureIds: ['feature-a'],
        affectedEntityRefs: [BODY_REF],
      }),
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    expect(first.status).toBe('committed');
    expect(first.geometryWrites).toBe(0);
    expect(first.journalWrites).toBe(1);
    expect(first.event.kind).toBe('operation-committed');
    expect(first.event.actorUserId).toBe('user-a');
    expect(first.event.sessionId).toBe('sess-a');
    expect(first.event.baseRevision).toEqual(base);
    expect(first.event.resultRevision.journalSeq).toBe(
      base.journalSeq + 1,
    );
    expect(first.event.resultRevision.sessionId).toBe('sess-a');
    expect(first.event.affectedFeatureIds).toEqual(['feature-a']);
    expect(first.event.affectedEntityRefs).toHaveLength(1);
    expect(kernel.currentToken()).toEqual(first.event.resultRevision);
    expect(first.stackSize).toBe(1);

    const secondBase = kernel.currentToken();
    const second = kernel.publishCommittedOperation(
      a,
      operationSpec(kernel, 'op-2'),
    );
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.event.baseRevision).toEqual(secondBase);
    expect(second.event.journalSeq).toBe(secondBase.journalSeq + 1);
    expect(second.stackSize).toBe(2);

    const events = kernel.events();
    expect(events).toHaveLength(2);
    expect(events[0].journalSeq).toBeLessThan(events[1].journalSeq);
    expect(events[0].eventId).not.toBe(events[1].eventId);

    const audit = kernel.auditTrail();
    const commitment = audit[audit.length - 1];
    expect(commitment.eventType).toBe('operation.committed');
    expect(commitment.decision).toBe('allow');
    expect(commitment.actorUserId).toBe('user-a');
    expect(commitment.sessionId).toBe('sess-a');
    expect(commitment.geometryWrites).toBe(0);
    expect(commitment.journalWrites).toBe(1);
  });

  it('does not publish events for preview, rejected or foreign-executor operations', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);

    expectRejected(
      kernel.publishCommittedOperation(
        a,
        operationSpec(kernel, 'op-preview', { status: 'preview' }),
      ),
      'invalid-request',
    );
    expectRejected(
      kernel.publishCommittedOperation(
        a,
        operationSpec(kernel, 'op-client', { executor: 'browser' }),
      ),
      'second-executor',
    );

    expect(kernel.events()).toHaveLength(0);
    expect(kernel.modelJournalSeq()).toBe(0);
    expect(kernel.auditTrail().some((entry) => entry.decision === 'deny')).toBe(
      true,
    );
  });

  it('rejects stale base revisions with zero journal advancement', () => {
    const kernel = makeKernel();
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);

    const staleBase = kernel.currentToken();
    publish(kernel, a, 'op-1');
    const sequenceAfter = kernel.modelJournalSeq();

    const stale = kernel.publishCommittedOperation(
      a,
      operationSpec(kernel, 'op-2', { baseRevision: staleBase }),
    );
    expectRejected(stale, 'stale-base');
    expect(kernel.modelJournalSeq()).toBe(sequenceAfter);
    expect(kernel.events()).toHaveLength(1);
  });
});

// =============================================================================
// Multi-writer reservation
// =============================================================================

describe('server-authoritative multi-writer reservation', () => {
  it('is disabled by default and admits no reservation', () => {
    const kernel = makeKernel({ multiWriterReserve: false });
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);

    const result = kernel.reserveMultiWriterOperation(a, {
      opId: 'mw-1',
      baseRevision: kernel.currentToken(),
      payloadHash: 'payload-hash-1',
    });

    expectRejected(result, 'multi-writer-disabled');
    expect(kernel.reservations()).toHaveLength(0);
    expect(kernel.modelJournalSeq()).toBe(0);
  });

  it('accepts ordered server-authoritative reservations and idempotent replay', () => {
    const kernel = makeKernel({ multiWriterReserve: true });
    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);
    const base = kernel.currentToken();

    const first = kernel.reserveMultiWriterOperation(a, {
      opId: 'mw-1',
      baseRevision: base,
      payloadHash: 'payload-hash-1',
      executor: 'modeling-server',
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.status).toBe('accepted');
    expect(first.duplicate).toBe(false);
    expect(first.geometryWrites).toBe(0);
    expect(first.journalWrites).toBe(0);
    expect(first.reservation.serverOrder).toBe(1);
    expect(first.reservation.executor).toBe('modeling-server');
    expect(first.reservation.mergeStrategy).toBe(
      'server-authoritative-order',
    );

    const replay = kernel.reserveMultiWriterOperation(a, {
      opId: 'mw-1',
      baseRevision: base,
      payloadHash: 'payload-hash-1',
      executor: 'modeling-server',
    });
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.duplicate).toBe(true);
    expect(replay.reservation.serverOrder).toBe(1);
    expect(replay.reservation.reservationId).toBe(
      first.reservation.reservationId,
    );

    const second = kernel.reserveMultiWriterOperation(a, {
      opId: 'mw-2',
      baseRevision: base,
      payloadHash: 'payload-hash-2',
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.reservation.serverOrder).toBe(2);

    const conflicting = kernel.reserveMultiWriterOperation(a, {
      opId: 'mw-1',
      baseRevision: base,
      payloadHash: 'payload-hash-other',
    });
    expectRejected(conflicting, 'reservation-conflict', 'conflict');

    expect(kernel.reservations().map((entry) => entry.serverOrder)).toEqual([
      1, 2,
    ]);
    expect(kernel.modelJournalSeq()).toBe(0);
  });

  it('rejects OT/CRDT, client executors, non-holders and stale bases', () => {
    const kernel = makeKernel({ multiWriterReserve: true });
    const a = register(kernel, 'sess-a', 'user-a');
    const b = register(kernel, 'sess-b', 'user-b');
    claim(kernel, a, 1);
    const base = kernel.currentToken();

    expectRejected(
      kernel.reserveMultiWriterOperation(a, {
        opId: 'mw-ot',
        baseRevision: base,
        payloadHash: 'hash-ot',
        mergeStrategy: 'ot',
      }),
      'unsupported-merge-strategy',
    );
    expectRejected(
      kernel.reserveMultiWriterOperation(a, {
        opId: 'mw-crdt',
        baseRevision: base,
        payloadHash: 'hash-crdt',
        mergeStrategy: 'crdt',
      }),
      'unsupported-merge-strategy',
    );
    expectRejected(
      kernel.reserveMultiWriterOperation(a, {
        opId: 'mw-client',
        baseRevision: base,
        payloadHash: 'hash-client',
        executor: 'client',
      }),
      'second-executor',
    );
    expectRejected(
      kernel.reserveMultiWriterOperation(b, {
        opId: 'mw-b',
        baseRevision: base,
        payloadHash: 'hash-b',
      }),
      'not-lease-owner',
    );

    publish(kernel, a, 'op-1');
    expectRejected(
      kernel.reserveMultiWriterOperation(a, {
        opId: 'mw-stale',
        baseRevision: base,
        payloadHash: 'hash-stale',
      }),
      'stale-base',
      'conflict',
    );

    handoff(kernel, a, 'sess-b', 2);
    expectRejected(
      kernel.reserveMultiWriterOperation(a, {
        opId: 'mw-old-writer',
        baseRevision: kernel.currentToken(),
        payloadHash: 'hash-old',
      }),
      'not-lease-owner',
    );

    const bSession = kernel.getSession('sess-b');
    if (bSession === null) throw new Error('missing session b');
    const acceptedForNewHolder = kernel.reserveMultiWriterOperation(
      bSession,
      {
        opId: 'mw-new-writer',
        baseRevision: kernel.currentToken(),
        payloadHash: 'hash-new',
      },
    );
    expect(acceptedForNewHolder.ok).toBe(true);
    if (!acceptedForNewHolder.ok) return;
    expect(acceptedForNewHolder.reservation.executor).toBe('modeling-server');
    expect(acceptedForNewHolder.reservation.serverOrder).toBe(1);
    expect(kernel.reservations()).toHaveLength(1);
  });
});

// =============================================================================
// Audit hook attribution
// =============================================================================

describe('collaboration audit hook', () => {
  it('attributes registration, lease, operation, handoff, presence and denial', () => {
    const records: CollaborationAuditRecord[] = [];
    const kernel = makeKernel({
      auditSink: (record) => records.push(record),
    });

    const a = register(kernel, 'sess-a', 'user-a');
    claim(kernel, a, 1);
    publish(kernel, a, 'op-1');
    register(kernel, 'sess-b', 'user-b');
    handoff(kernel, a, 'sess-b', 2);

    const b = kernel.getSession('sess-b');
    if (b === null) throw new Error('missing session b');
    expect(kernel.joinPresence(b, { now: 7 }).ok).toBe(true);

    const viewer = register(kernel, 'sess-viewer', 'user-viewer');
    expectRejected(
      kernel.joinPresence(viewer, { now: 8 }),
      'authorization-denied',
    );

    const byType = (eventType: string): CollaborationAuditRecord[] =>
      records.filter((record) => record.eventType === eventType);

    const registration = byType('session.registered');
    expect(registration).toHaveLength(3);
    expect(registration[0].actorUserId).toBe('user-a');
    expect(registration[0].sessionId).toBe('sess-a');

    const claimed = byType('lease.claimed');
    expect(claimed).toHaveLength(1);
    expect(claimed[0].actorUserId).toBe('user-a');

    const committed = byType('operation.committed');
    expect(committed).toHaveLength(1);
    expect(committed[0].actorUserId).toBe('user-a');
    expect(committed[0].journalSeq).toBe(1);

    const handoffs = byType('lease.handoff');
    expect(handoffs).toHaveLength(1);
    expect(handoffs[0].actorUserId).toBe('user-a');
    expect(handoffs[0].sessionId).toBe('sess-a');
    expect(handoffs[0].targetId).toBe('sess-a->sess-b');
    expect(handoffs[0].journalWrites).toBe(1);

    const joined = byType('presence.joined');
    expect(joined).toHaveLength(1);
    expect(joined[0].actorUserId).toBe('user-b');
    expect(joined[0].sessionId).toBe('sess-b');

    const denied = byType('denied');
    expect(denied.length).toBeGreaterThan(0);
    expect(denied[denied.length - 1].actorUserId).toBe('user-viewer');
    expect(denied[denied.length - 1].sessionId).toBe('sess-viewer');
    expect(denied[denied.length - 1].code).toBe('authorization-denied');

    for (const record of records) {
      expect(record.geometryWrites).toBe(0);
    }
    expect(kernel.modelJournalSeq()).toBe(2);
    expect(kernel.events().map((event) => event.kind)).toEqual([
      'operation-committed',
      'lease-handoff',
    ]);
  });

  it('fails closed before mutation when the audit sink throws', () => {
    const kernel = makeKernel({
      auditSink: () => {
        throw new Error('audit unavailable');
      },
    });

    const result = kernel.registerSession({
      sessionId: 'sess-a',
      userId: 'user-a',
      documentId: DOC,
      workspaceId: WORKSPACE,
      branchId: BRANCH,
    });
    expectRejected(result, 'audit-unavailable');
    expect(kernel.counts().sessions).toBe(0);
    expect(kernel.auditTrail()).toHaveLength(0);
  });
});

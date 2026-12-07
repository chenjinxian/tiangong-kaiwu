import { describe, expect, it } from 'vitest';
import {
  type AgentBatchItem,
  appendInternalJournal,
  cancelCommand,
  changesetSnapshot,
  type CommandEnvelope,
  type CommandJournal,
  type CommandSession,
  compareJournalTokens,
  createCommandJournal,
  createCommandSession,
  forwardRevert,
  handoffWriteLease,
  journalSnapshot,
  type JournalToken,
  journalTopology,
  listUndoStack,
  modelSnapshot,
  mutateChangeset,
  type PhysicalTransaction,
  previewCommand,
  promoteInternalToUserStack,
  pushSession,
  redoCommand,
  sessionToken,
  submitAgentBatch,
  submitCommand,
  undoCommand,
  undoGroupCommand,
} from './command.js';
import { type SnapshotTopology, sourceTokenKey } from './gs-protocol.js';

// =============================================================================
// Deterministic fixtures
// =============================================================================

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

interface TestModel {
  params: { depth: number; width: number; suppressed: boolean };
  derived: { cacheVersion: number };
  [key: string]: unknown;
}

const BASE_MODEL: TestModel = {
  params: { depth: 5, width: 10, suppressed: false },
  derived: { cacheVersion: 1 },
};

function makeDocument(model: Record<string, unknown> = BASE_MODEL): CommandJournal {
  return createCommandJournal({ model: clone(model) });
}

function makeSession(
  sessionId = 'session-a',
  journal: CommandJournal = makeDocument(),
): CommandSession {
  return createCommandSession({
    journal,
    workspaceRef: 'ws-ps-1',
    userId: 'user-1',
    sessionId,
    briefcaseId: `briefcase-${sessionId}`,
  });
}

function modelOf(session: CommandSession): TestModel {
  return modelSnapshot(session.journal) as unknown as TestModel;
}

function baseConfig(): Record<string, unknown> {
  return { revision: 1, units: 'mm' };
}

function multiTransactions(): PhysicalTransaction[] {
  return [
    { txnId: 'txn-1', target: 'params.depth', from: 5, to: 7 },
    { txnId: 'txn-2', target: 'params.width', from: 10, to: 12 },
    { txnId: 'txn-3', target: 'params.suppressed', from: false, to: true },
  ];
}

function updatePayload(
  transactions: PhysicalTransaction[] = multiTransactions(),
): Record<string, unknown> {
  return {
    kind: 'update-feature',
    featureId: 'feature-1',
    physicalTxns: clone(transactions),
  };
}

function insertPayload(
  featureId: string,
  transactions: PhysicalTransaction[] = [
    { txnId: `${featureId}-txn`, target: 'params.depth', from: 5, to: 6 },
  ],
): Record<string, unknown> {
  return {
    kind: 'insert-feature',
    featureId,
    interfaceId: 'extrude',
    params: { depth: '10mm' },
    physicalTxns: clone(transactions),
  };
}

function baseEnvelope(
  session: CommandSession,
  overrides: Record<string, unknown> = {},
): CommandEnvelope {
  return {
    opId: 'op-1',
    baseRevision: sessionToken(session),
    actor: 'user-1',
    config: baseConfig(),
    payload: updatePayload() as CommandEnvelope['payload'],
    idempotencyKey: 'key-1',
    ...overrides,
  };
}

function expectRejected(
  result: ReturnType<typeof submitCommand>,
  code: string,
): void {
  expect(result.ok).toBe(false);
  expect(result.status).toBe('rejected');
  expect(result.code).toBe(code);
  expect(result.writes).toBe(0);
  expect(result.journalSeq).toBeNull();
  expect(result.receipt).toBeNull();
}

function expectCommitted(result: ReturnType<typeof submitCommand>): void {
  expect(result.ok).toBe(true);
  expect(result.status).toBe('committed');
  expect(result.code).toBeNull();
  expect(result.receipt?.status).toBe('committed');
  expect(result.receipt?.journalSeq).toBe(result.journalSeq);
  expect(result.receipt?.journalSeq).toBeGreaterThan(0);
  expect(typeof result.receipt?.groupId).toBe('string');
}

function journalSeqIncreasing(session: CommandSession): boolean {
  const events = journalSnapshot(session.journal).journal;
  return events.every(
    (event, index) => index === 0 || event.journalSeq > events[index - 1].journalSeq,
  );
}

// =============================================================================
// Command envelope, admission and idempotency
// =============================================================================

describe('command envelope and idempotency', () => {
  it('replays a committed command with the same key/payload and allocates nothing new', () => {
    const session = makeSession();
    const firstEnvelope = baseEnvelope(session, {
      opId: 'op-insert-1',
      idempotencyKey: 'key-1',
      payload: {
        kind: 'update-feature',
        featureId: 'feature-1',
        physicalTxns: [{ txnId: 'txn-1', target: 'params.depth', from: 5, to: 7 }],
      },
    });

    const first = submitCommand(session, firstEnvelope);
    expectCommitted(first);
    expect(first.receipt?.journalSeq).toBe(1);
    expect(first.receipt?.groupId).toBe('group-session-a-1');
    expect(first.writes).toBe(1);

    const second = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-2',
        idempotencyKey: 'key-2',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'txn-2', target: 'params.width', from: 10, to: 12 }],
        },
      }),
    );
    expectCommitted(second);
    expect(second.receipt?.journalSeq).toBe(2);

    const afterSecond = journalSnapshot(session.journal);

    // The retry still carries baseRevision seq 0, which is stale now. Idempotency
    // must win over stale-base for an already committed command.
    const retry1 = submitCommand(session, firstEnvelope);
    expect(retry1.ok).toBe(true);
    expect(retry1.status).toBe('duplicate');
    expect(retry1.replay).toBe(true);
    expect(retry1.writes).toBe(0);
    expect(retry1.journalSeq).toBeNull();
    expect(retry1.groupCreated).toBe(false);
    expect(retry1.receipt).toEqual(first.receipt);

    const retry2 = submitCommand(session, firstEnvelope);
    expect(retry2.status).toBe('duplicate');
    expect(retry2.receipt).toEqual(first.receipt);

    const afterRetries = journalSnapshot(session.journal);
    expect(afterRetries).toEqual(afterSecond);
    expect(afterRetries.journal).toHaveLength(2);
    expect(afterRetries.journalSeq).toBe(2);
    expect(afterRetries.journal.map((event) => event.kind)).toEqual(['command', 'command']);
    expect(afterRetries.journal[0].idempotencyKey).toBe('key-1');
    expect(afterRetries.journal[1].idempotencyKey).toBe('key-2');
    expect(journalSeqIncreasing(session)).toBe(true);
  });

  it('rejects stale and future bases before evaluation with zero writes', () => {
    const session = makeSession();
    const initial = sessionToken(session);
    const first = submitCommand(session, baseEnvelope(session, { opId: 'op-1', idempotencyKey: 'key-1' }));
    expectCommitted(first);
    const baseline = journalSnapshot(session.journal);

    const stale = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-2',
        idempotencyKey: 'key-2',
        baseRevision: initial,
      }),
    );
    expectRejected(stale, 'stale-base');
    expect((stale.detail as { relation?: string }).relation).toBe('before');
    expect(journalSnapshot(session.journal)).toEqual(baseline);

    const futureToken: JournalToken = {
      ...sessionToken(session),
      journalSeq: session.token.journalSeq + 1,
    };
    const future = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-3',
        idempotencyKey: 'key-3',
        baseRevision: futureToken,
      }),
    );
    expectRejected(future, 'stale-base');
    expect((future.detail as { relation?: string }).relation).not.toBe('equal');
    expect(journalSnapshot(session.journal)).toEqual(baseline);
    expect(journalSnapshot(session.journal).idempotencyKeys).toEqual([
      expect.stringContaining('key-1'),
    ]);

    const accepted = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-4',
        idempotencyKey: 'key-4',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'txn-accepted', target: 'params.depth', from: 7, to: 8 }],
        },
      }),
    );
    expectCommitted(accepted);
    expect(accepted.receipt?.resultRevision?.journalSeq).toBe(2);
    expect(session.journal.features.size).toBe(0);
  });

  it('derives the receipt actor from the session and server-binds the group', () => {
    const session = makeSession();
    const firstEnvelope = baseEnvelope(session, {
      opId: 'op-1',
      idempotencyKey: 'key-1',
      actor: 'user-mallory',
    });
    const first = submitCommand(session, firstEnvelope);
    expectCommitted(first);
    expect(first.receipt?.actor).toBe('user-1');
    expect(first.receipt?.actor).not.toBe(firstEnvelope.actor);
    expect(first.receipt?.groupId).toBe('group-session-a-1');

    const retry = submitCommand(session, {
      ...firstEnvelope,
      groupId: first.receipt?.groupId,
    });
    expect(retry.status).toBe('duplicate');
    expect(retry.receipt?.groupId).toBe('group-session-a-1');

    const foreignRetry = submitCommand(session, {
      ...firstEnvelope,
      groupId: 'group-foreign',
    });
    expectRejected(foreignRetry, 'group-id-conflict');

    const freshWithGroup = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-2',
        idempotencyKey: 'key-2',
        groupId: 'group-session-a-1',
      }),
    );
    expectRejected(freshWithGroup, 'invalid-group');

    const fresh = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-3',
        idempotencyKey: 'key-3',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'txn-fresh', target: 'params.width', from: 12, to: 13 }],
        },
      }),
    );
    expectCommitted(fresh);
    expect(fresh.receipt?.groupId).toBe('group-session-a-2');
    expect(fresh.receipt?.groupId).not.toBe(first.receipt?.groupId);
  });

  it('rejects a duplicate model insert even with a fresh idempotency key', () => {
    const session = makeSession();
    const firstEnvelope = baseEnvelope(session, {
      opId: 'op-insert-1',
      idempotencyKey: 'key-insert-1',
      payload: insertPayload('feature-1'),
    });
    const first = submitCommand(session, firstEnvelope);
    expectCommitted(first);
    expect(first.receipt?.affectedFeatureIds).toEqual(['feature-1']);
    const baseline = journalSnapshot(session.journal);

    // Same-key retry is an idempotent replay, not a duplicate-insert fault.
    const retry = submitCommand(session, firstEnvelope);
    expect(retry.status).toBe('duplicate');
    expect(retry.receipt).toEqual(first.receipt);
    expect(journalSnapshot(session.journal)).toEqual(baseline);

    const duplicate = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-insert-duplicate',
        idempotencyKey: 'key-insert-duplicate',
        payload: insertPayload('feature-1', [
          { txnId: 'feature-1-other', target: 'params.depth', from: 6, to: 9 },
        ]),
      }),
    );
    expectRejected(duplicate, 'duplicate-insert');
    expect(duplicate.detail).toEqual({
      featureId: 'feature-1',
      existingOpId: 'op-insert-1',
    });
    expect(journalSnapshot(session.journal)).toEqual(baseline);
    expect(session.journal.features.size).toBe(1);
    expect(session.journal.journalSeq).toBe(1);
  });

  it('rejects incomplete envelopes and mismatched payload hashes with zero writes', () => {
    const session = makeSession();
    const baseline = journalSnapshot(session.journal);
    const fields = [
      'opId',
      'baseRevision',
      'actor',
      'config',
      'payload',
      'idempotencyKey',
    ] as const;

    for (const field of fields) {
      const envelope = baseEnvelope(session) as unknown as Record<string, unknown>;
      delete envelope[field];
      const result = submitCommand(session, envelope as unknown as CommandEnvelope);
      expectRejected(result, 'invalid-envelope');
      expect(result.detail).toBe(field);
    }

    const tamperedHash = submitCommand(
      session,
      baseEnvelope(session, { payloadHash: `sha256:${'0'.repeat(64)}` }),
    );
    expectRejected(tamperedHash, 'payload-hash-mismatch');

    const malformedHash = submitCommand(
      session,
      baseEnvelope(session, { payloadHash: 'sha256:deadbeef' }),
    );
    expectRejected(malformedHash, 'invalid-envelope');
    expect(malformedHash.detail).toBe('payloadHash');

    expect(journalSnapshot(session.journal)).toEqual(baseline);
    expect(session.journal.journalSeq).toBe(0);
  });

  it('rejects the same idempotency key with a different payload, opId or config', () => {
    const session = makeSession();
    const originalEnvelope = baseEnvelope(session, { opId: 'op-1', idempotencyKey: 'key-1' });
    const original = submitCommand(session, originalEnvelope);
    expectCommitted(original);
    const baseline = journalSnapshot(session.journal);

    const conflicts: Array<[string, CommandEnvelope]> = [
      [
        'different payload',
        baseEnvelope(session, {
          opId: 'op-1',
          idempotencyKey: 'key-1',
          payload: updatePayload([
            { txnId: 'txn-1', target: 'params.depth', from: 5, to: 8 },
          ]),
        }),
      ],
      [
        'different opId',
        baseEnvelope(session, { opId: 'op-other', idempotencyKey: 'key-1' }),
      ],
      [
        'different config',
        baseEnvelope(session, {
          opId: 'op-1',
          idempotencyKey: 'key-1',
          config: { revision: 2, units: 'in' },
        }),
      ],
    ];

    for (const [label, envelope] of conflicts) {
      const result = submitCommand(session, envelope);
      expectRejected(result, 'idempotency-conflict');
      expect((result.detail as { idempotencyKey?: string }).idempotencyKey).toBe('key-1');
      expect(journalSnapshot(session.journal)).toEqual(baseline);
      expect(label.length).toBeGreaterThan(0);
    }

    const replay = submitCommand(session, originalEnvelope);
    expect(replay.status).toBe('duplicate');
    expect(replay.receipt).toEqual(original.receipt);
    expect(journalSnapshot(session.journal)).toEqual(baseline);
  });
});

// =============================================================================
// Undo stack / journal / changeset separation
// =============================================================================

describe('undo stack and journal separation', () => {
  it('aggregates multiple physical transactions into one group and one undo item', () => {
    const session = makeSession();
    const commit = submitCommand(session, baseEnvelope(session));
    expectCommitted(commit);
    expect(commit.receipt?.physicalTxnRefs).toEqual(['txn-1', 'txn-2', 'txn-3']);
    expect(commit.writes).toBe(3);

    const stack = listUndoStack(session);
    expect(stack.entries).toHaveLength(1);
    expect(stack.entries[0].groupId).toBe(commit.receipt?.groupId);
    expect(stack.entries[0].physicalTxnRefs).toEqual(['txn-1', 'txn-2', 'txn-3']);
    expect(stack.entries[0].userVisible).toBe(true);
    expect(journalSnapshot(session.journal).journal.map((event) => event.kind)).toEqual([
      'command',
    ]);
    expect(changesetSnapshot(session.journal)).toHaveLength(1);
    expect(modelOf(session).params).toEqual({
      depth: 7,
      width: 12,
      suppressed: true,
    });

    const duplicate = submitCommand(session, baseEnvelope(session));
    expect(duplicate.status).toBe('duplicate');
    expect(listUndoStack(session).entries).toHaveLength(1);
    expect(journalSnapshot(session.journal).journal).toHaveLength(1);

    const commitSeq = commit.receipt?.journalSeq;
    const undone = undoCommand(session);
    expect(undone.ok).toBe(true);
    expect(undone.status).toBe('undone');
    expect(undone.revertedTxnIds).toEqual(['txn-1', 'txn-2', 'txn-3']);
    expect(modelOf(session).params).toEqual(BASE_MODEL.params);
    expect(listUndoStack(session).entries).toHaveLength(0);
    expect(listUndoStack(session).redoSize).toBe(1);
    expect(undone.userVisibleGroupCreated).toBe(false);
    expect(undone.stackAppended).toBe(false);

    const afterUndo = journalSnapshot(session.journal);
    expect(afterUndo.journal.map((event) => event.kind)).toEqual(['command', 'undo']);
    expect(afterUndo.journal[1].journalSeq).toBeGreaterThan(commitSeq);
    expect(afterUndo.journal[1].userVisible).toBe(false);
    expect(afterUndo.journal[1].targetGroupId).toBe(commit.receipt?.groupId);
    expect(afterUndo.changesets).toEqual(changesetSnapshot(makeDocument()));
    expect(journalSeqIncreasing(session)).toBe(true);

    const redone = redoCommand(session);
    expect(redone.ok).toBe(true);
    expect(redone.status).toBe('redone');
    expect(modelOf(session).params).toEqual({
      depth: 7,
      width: 12,
      suppressed: true,
    });
    expect(listUndoStack(session).entries).toHaveLength(1);
    expect(listUndoStack(session).redoSize).toBe(0);
    expect(journalSnapshot(session.journal).journal.map((event) => event.kind)).toEqual([
      'command',
      'undo',
      'redo',
    ]);
    expect(journalSeqIncreasing(session)).toBe(true);

    // One accept is one undo: a second accept creates a second stack item.
    const secondCommit = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-2',
        idempotencyKey: 'key-2',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'txn-4', target: 'params.width', from: 12, to: 15 }],
        },
      }),
    );
    expectCommitted(secondCommit);
    expect(listUndoStack(session).entries).toHaveLength(2);
    expect(secondCommit.receipt?.groupId).not.toBe(commit.receipt?.groupId);
    const oneUndo = undoCommand(session);
    expect(oneUndo.ok).toBe(true);
    expect(listUndoStack(session).entries).toHaveLength(1);
    expect(modelOf(session).params.width).toBe(12);
    expect(modelOf(session).params.depth).toBe(7);
  });

  it('keeps preview, cancel and no-op out of all three stores', () => {
    const session = makeSession();
    const baseline = journalSnapshot(session.journal);

    const preview = previewCommand(session, baseEnvelope(session));
    expect(preview.ok).toBe(true);
    expect(preview.status).toBe('previewed');
    expect(preview.writes).toBe(0);
    expect(preview.journalSeq).toBeNull();
    expect(preview.stackAppended).toBe(false);
    expect(preview.receipt).toBeNull();
    expect(preview.plan?.physicalTxnRefs).toEqual(['txn-1', 'txn-2', 'txn-3']);

    const cancelled = cancelCommand(session);
    expect(cancelled.ok).toBe(true);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.writes).toBe(0);
    expect(cancelled.journalSeq).toBeNull();

    const noop = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-noop',
        idempotencyKey: 'key-noop',
        payload: { kind: 'no-op', physicalTxns: [] },
      }),
    );
    expect(noop.ok).toBe(true);
    expect(noop.status).toBe('no-op');
    expect(noop.journalSeq).toBeNull();
    expect(noop.receipt).toBeNull();

    expect(journalSnapshot(session.journal)).toEqual(baseline);
    expect(listUndoStack(session).entries).toHaveLength(0);
    expect(changesetSnapshot(session.journal)).toHaveLength(1);
    expect(modelOf(session)).toEqual(BASE_MODEL);
  });

  it('journals internal writes without ever entering the user stack', () => {
    const session = makeSession();
    const internal = appendInternalJournal(session, {
      opId: 'internal-rebuild-1',
      physicalTxns: [
        { txnId: 'internal-txn-1', target: 'derived.cacheVersion', from: 1, to: 2 },
      ],
    });
    expect(internal.ok).toBe(true);
    expect(internal.status).toBe('committed');
    expect(internal.stackAppended).toBe(false);
    expect(internal.userVisibleGroupCreated).toBe(false);
    expect(modelOf(session).derived.cacheVersion).toBe(2);
    expect(listUndoStack(session).entries).toHaveLength(0);

    const internalEvent = journalSnapshot(session.journal).journal[0];
    expect(internalEvent.kind).toBe('internal');
    expect(internalEvent.actor).toBe('system');
    expect(internalEvent.userVisible).toBe(false);
    expect(internalEvent.groupId).toBeNull();

    const forced = promoteInternalToUserStack(session, internalEvent);
    expectRejected(forced, 'internal-not-user-visible');
    expect(forced.stackAppended).toBe(false);
    expect(journalSnapshot(session.journal).journal).toHaveLength(1);
    expect(listUndoStack(session).entries).toHaveLength(0);

    const emptyUndo = undoCommand(session);
    expect(emptyUndo.ok).toBe(true);
    expect(emptyUndo.status).toBe('empty');
    expect(modelOf(session).derived.cacheVersion).toBe(2);

    const hiddenInternal = appendInternalJournal(session, {
      opId: 'internal-visible',
      physicalTxns: [{ txnId: 'internal-txn-2', target: 'derived.cacheVersion', to: 3 }],
      userVisible: true,
    });
    expectRejected(hiddenInternal, 'internal-user-visible');

    const userCommit = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-user',
        idempotencyKey: 'key-user',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'user-txn', target: 'params.depth', from: 5, to: 6 }],
        },
      }),
    );
    expectCommitted(userCommit);
    const internal2 = appendInternalJournal(session, {
      opId: 'internal-rebuild-2',
      physicalTxns: [
        { txnId: 'internal-txn-3', target: 'derived.cacheVersion', from: 2, to: 3 },
      ],
    });
    expect(internal2.ok).toBe(true);

    const undone = undoCommand(session);
    expect(undone.ok).toBe(true);
    expect(undone.status).toBe('undone');
    expect(modelOf(session).params.depth).toBe(5);
    expect(modelOf(session).derived.cacheVersion).toBe(3);
    expect(listUndoStack(session).entries).toHaveLength(0);
    expect(
      journalSnapshot(session.journal).journal
        .filter((event) => event.kind === 'internal')
        .every((event) => event.userVisible === false),
    ).toBe(true);
  });

  it('blocks undo at the newest irreversible group without skipping past it', () => {
    const session = makeSession();
    const reversible = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-reversible',
        idempotencyKey: 'key-reversible',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'rev-txn', target: 'params.depth', from: 5, to: 6 }],
        },
      }),
    );
    expectCommitted(reversible);

    const irreversible = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-irreversible',
        idempotencyKey: 'key-irreversible',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'irrev-txn', target: 'params.width', to: 20 }],
        },
      }),
    );
    expectCommitted(irreversible);
    expect(irreversible.receipt?.reversible).toBe(false);
    expect(listUndoStack(session).entries).toHaveLength(2);

    const blocked = undoCommand(session);
    expectRejected(blocked, 'irreversible-group');
    expect(modelOf(session).params).toEqual({
      depth: 6,
      width: 20,
      suppressed: false,
    });
    expect(listUndoStack(session).entries).toHaveLength(2);
    expect(
      journalSnapshot(session.journal).journal.filter((event) => event.kind === 'undo'),
    ).toHaveLength(0);
  });
});

// =============================================================================
// Push boundary and forward revert
// =============================================================================

describe('push boundary and forward revert', () => {
  it('creates an immutable changeset, clears native undo and rejects cross-push undo', () => {
    const session = makeSession();
    const commit = submitCommand(session, baseEnvelope(session));
    expectCommitted(commit);
    const groupId = commit.receipt?.groupId;
    const prePushToken = sessionToken(session);
    const initialChangeset = changesetSnapshot(session.journal)[0];

    const pushed = pushSession(session, { changesetId: 'cs-1' });
    expect(pushed.ok).toBe(true);
    expect(pushed.status).toBe('pushed');
    expect(pushed.closedGroupIds).toEqual([groupId]);
    expect(pushed.writes).toBe(0);
    expect(session.nativeUndoAvailable).toBe(false);

    const changesets = changesetSnapshot(session.journal);
    expect(changesets).toHaveLength(2);
    expect(changesets[0]).toEqual(initialChangeset);
    expect(changesets[1]).toMatchObject({
      changesetId: 'cs-1',
      parents: ['cs-0'],
      immutable: true,
      kind: 'pushed',
      opIds: ['op-1'],
    });
    expect(listUndoStack(session).entries).toHaveLength(0);
    expect(listUndoStack(session).epochClosed).toEqual([groupId]);
    expect(journalSnapshot(session.journal).journal.map((event) => event.kind)).toEqual([
      'command',
      'push',
    ]);

    const beforeUndo = journalSnapshot(session.journal);
    const staleAcrossEpoch = submitCommand(
      session,
      baseEnvelope(session, {
        opId: 'op-stale-epoch',
        idempotencyKey: 'key-stale-epoch',
        baseRevision: prePushToken,
      }),
    );
    expectRejected(staleAcrossEpoch, 'stale-base');
    expect((staleAcrossEpoch.detail as { method?: string }).method).toBe('ancestry+fencing');
    expect(journalSnapshot(session.journal)).toEqual(beforeUndo);

    const undoAfterPush = undoCommand(session);
    expectRejected(undoAfterPush, 'pushed-boundary');
    expect(journalSnapshot(session.journal)).toEqual(beforeUndo);
    expect(modelOf(session).params.depth).toBe(7);

    const crossPush = undoCommand(session, { crossPush: true });
    expectRejected(crossPush, 'pushed-boundary');

    const byGroup = undoGroupCommand(session, groupId);
    expectRejected(byGroup, 'not-own-group');
    expect(journalSnapshot(session.journal)).toEqual(beforeUndo);

    const mutation = mutateChangeset();
    expectRejected(mutation, 'immutable-changeset');
  });

  it('appends a forward-revert group and changeset without rewriting old history', () => {
    const session = makeSession();
    const commit = submitCommand(session, baseEnvelope(session));
    expectCommitted(commit);
    const groupId = commit.receipt?.groupId;
    const pushed = pushSession(session, { changesetId: 'cs-1' });
    expect(pushed.ok).toBe(true);
    const beforeForward = changesetSnapshot(session.journal);
    const cs1Snapshot = clone(beforeForward[1]);
    const journalBeforeForward = journalSnapshot(session.journal);

    const forward = forwardRevert(session, {
      groupId,
      opId: 'op-forward-revert',
      changesetId: 'cs-2',
    });
    expect(forward.ok).toBe(true);
    expect(forward.status).toBe('committed');
    expect(forward.originalChangesetsUnchanged).toBe(true);
    expect(forward.oldChangesetsImmutable).toBe(true);
    expect(forward.changeset).toMatchObject({
      changesetId: 'cs-2',
      parents: ['cs-1'],
      immutable: true,
      kind: 'forward-revert',
      forwardRevertOf: groupId,
    });
    expect(changesetSnapshot(session.journal)).toHaveLength(3);
    expect(changesetSnapshot(session.journal)[0]).toEqual(beforeForward[0]);
    expect(changesetSnapshot(session.journal)[1]).toEqual(cs1Snapshot);
    expect(modelOf(session).params).toEqual(BASE_MODEL.params);

    const stack = listUndoStack(session);
    expect(stack.entries).toHaveLength(1);
    expect(stack.entries[0].groupId).toBe(forward.newGroupId);
    expect(stack.entries[0].forwardRevertOf).toBe(groupId);
    expect(journalSnapshot(session.journal).journal).toHaveLength(
      journalBeforeForward.journal.length + 1,
    );
    expect(journalSnapshot(session.journal).journal.at(-1)?.kind).toBe('command');
    expect(journalSnapshot(session.journal).journal.at(-1)?.forwardRevertOf).toBe(groupId);
    expect(journalSeqIncreasing(session)).toBe(true);

    // Undoing the forward-revert command re-applies the original action.
    const undone = undoCommand(session);
    expect(undone.ok).toBe(true);
    expect(modelOf(session).params).toEqual({
      depth: 7,
      width: 12,
      suppressed: true,
    });
    expect(changesetSnapshot(session.journal)).toHaveLength(3);
  });
});

// =============================================================================
// Session ownership
// =============================================================================

describe('session isolation', () => {
  it('only lets a session see and undo groups on its own stack', () => {
    const sessionA = makeSession('session-a');
    const sessionB = makeSession('session-b');

    const commitA = submitCommand(
      sessionA,
      baseEnvelope(sessionA, {
        opId: 'op-session-a',
        idempotencyKey: 'key-session-a',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'a-txn', target: 'params.depth', from: 5, to: 6 }],
        },
      }),
    );
    const commitB = submitCommand(
      sessionB,
      baseEnvelope(sessionB, {
        opId: 'op-session-b',
        idempotencyKey: 'key-session-b',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'b-txn', target: 'params.width', from: 10, to: 11 }],
        },
      }),
    );
    expectCommitted(commitA);
    expectCommitted(commitB);

    const listA = listUndoStack(sessionA);
    const listB = listUndoStack(sessionB);
    expect(listA.entries).toHaveLength(1);
    expect(listB.entries).toHaveLength(1);
    expect(listA.entries[0].groupId).toBe(commitA.receipt?.groupId);
    expect(listB.entries[0].groupId).toBe(commitB.receipt?.groupId);
    expect(listA.ownership).toMatchObject({
      workspaceRef: 'ws-ps-1',
      userId: 'user-1',
      sessionId: 'session-a',
      briefcaseId: 'briefcase-session-a',
    });
    expect(listB.ownership.sessionId).toBe('session-b');

    const crossB = undoGroupCommand(sessionB, commitA.receipt?.groupId);
    expectRejected(crossB, 'not-own-group');
    const crossA = undoGroupCommand(sessionA, commitB.receipt?.groupId);
    expectRejected(crossA, 'not-own-group');

    expect(modelOf(sessionA).params.depth).toBe(6);
    expect(modelOf(sessionB).params.width).toBe(11);
    expect(listUndoStack(sessionA).entries).toHaveLength(1);
    expect(listUndoStack(sessionB).entries).toHaveLength(1);

    const undoA = undoCommand(sessionA);
    expect(undoA.ok).toBe(true);
    expect(modelOf(sessionA).params.depth).toBe(5);
    expect(modelOf(sessionB).params.width).toBe(11);
    expect(listUndoStack(sessionA).entries).toHaveLength(0);
    expect(listUndoStack(sessionB).entries).toHaveLength(1);
  });
});

// =============================================================================
// Agent batch
// =============================================================================

describe('agent batch', () => {
  function batchItems(): AgentBatchItem[] {
    return [
      {
        opId: 'agent-item-1',
        physicalTxns: [{ txnId: 'batch-txn-1', target: 'params.depth', from: 5, to: 6 }],
      },
      {
        opId: 'agent-item-2',
        physicalTxns: [{ txnId: 'batch-txn-2', target: 'params.width', from: 10, to: 11 }],
      },
      {
        opId: 'agent-item-3',
        physicalTxns: [
          { txnId: 'batch-txn-3', target: 'params.suppressed', from: false, to: true },
        ],
      },
    ];
  }

  it('returns per-item receipts and one undo item for an all-committed batch', () => {
    const session = makeSession();
    const batch = submitAgentBatch(session, {
      batchOpId: 'batch-all',
      idempotencyKey: 'batch-key-all',
      actor: 'agent-1',
      items: batchItems(),
    });
    expect(batch.ok).toBe(true);
    expect(batch.status).toBe('committed');
    expect(batch.wholeBatchSuccess).toBe(true);
    expect(batch.receipt?.childOpReceipts).toHaveLength(3);
    expect(
      batch.receipt?.childOpReceipts.every((entry) => entry.status === 'committed'),
    ).toBe(true);
    expect(
      new Set(batch.receipt?.childOpReceipts.map((entry) => entry.groupId)).size,
    ).toBe(1);
    expect(batch.receipt?.groupId).toBe(batch.receipt?.childOpReceipts[0].groupId);
    expect(session.journal.journal.filter((event) => event.kind === 'command')).toHaveLength(3);
    expect(listUndoStack(session).entries).toHaveLength(1);
    expect(listUndoStack(session).entries[0].childOpIds).toEqual([
      'agent-item-1',
      'agent-item-2',
      'agent-item-3',
    ]);

    const beforeRetry = journalSnapshot(session.journal);
    const retry = submitAgentBatch(session, {
      batchOpId: 'batch-all',
      idempotencyKey: 'batch-key-all',
      actor: 'agent-1',
      items: batchItems(),
    });
    expect(retry.status).toBe('duplicate');
    expect(retry.replay).toBe(true);
    expect(retry.writes).toBe(0);
    expect(retry.receipt).toEqual(batch.receipt);
    expect(journalSnapshot(session.journal)).toEqual(beforeRetry);

    const undone = undoCommand(session);
    expect(undone.ok).toBe(true);
    expect(undone.revertedTxnIds).toEqual(['batch-txn-1', 'batch-txn-2', 'batch-txn-3']);
    expect(modelOf(session).params).toEqual(BASE_MODEL.params);
    expect(listUndoStack(session).entries).toHaveLength(0);
  });

  it('never reports partial success as whole-batch success and undoes only committed items', () => {
    const session = makeSession();
    const partial = submitAgentBatch(session, {
      batchOpId: 'batch-partial',
      idempotencyKey: 'batch-key-partial',
      items: [
        {
          opId: 'agent-ok',
          physicalTxns: [{ txnId: 'partial-ok', target: 'params.depth', from: 5, to: 6 }],
        },
        {
          opId: 'agent-stale',
          staleBase: true,
          physicalTxns: [{ txnId: 'partial-stale', target: 'params.width', from: 10, to: 11 }],
        },
      ],
    });
    expect(partial.ok).toBe(false);
    expect(partial.status).toBe('partial');
    expect(partial.code).toBe('partial-batch');
    expect(partial.wholeBatchSuccess).toBe(false);
    expect(partial.receipt?.ok).toBe(false);
    expect(partial.receipt?.childOpReceipts).toHaveLength(2);
    const failed = partial.receipt?.childOpReceipts.find(
      (entry) => entry.opId === 'agent-stale',
    );
    expect(failed?.status).toBe('failed');
    expect(failed?.writes).toBe(0);
    expect(failed?.error?.code).toBe('stale-base');
    expect(session.journal.journal.filter((event) => event.kind === 'command')).toHaveLength(1);
    expect(listUndoStack(session).entries).toHaveLength(1);
    expect(listUndoStack(session).entries[0].childOpIds).toEqual(['agent-ok']);
    expect(modelOf(session).params.depth).toBe(6);
    expect(modelOf(session).params.width).toBe(10);

    const undone = undoCommand(session);
    expect(undone.ok).toBe(true);
    expect(modelOf(session).params).toEqual(BASE_MODEL.params);

    const allFailed = submitAgentBatch(session, {
      batchOpId: 'batch-failed',
      idempotencyKey: 'batch-key-failed',
      items: [
        { opId: 'agent-f1', staleBase: true, physicalTxns: [] },
        { opId: 'agent-f2', staleBase: true, physicalTxns: [] },
      ],
    });
    expect(allFailed.ok).toBe(false);
    expect(allFailed.status).toBe('failed');
    expect(allFailed.code).toBe('batch-failed');
    expect(allFailed.receipt?.journalSeq).toBeNull();
    expect(allFailed.stackAppended).toBe(false);
    expect(listUndoStack(session).entries).toHaveLength(0);
    expect(session.journal.journal.filter((event) => event.kind === 'command')).toHaveLength(1);
  });
});

// =============================================================================
// Epoch, ancestry, fencing and lease handoff
// =============================================================================

describe('journal epochs, ancestry, fencing and lease handoff', () => {
  function token(
    changesetId: string,
    journalSeq: number,
    sessionId: string,
  ): JournalToken {
    return { changesetId, journalSeq, sessionId, branchId: 'branch-main' };
  }

  it('orders same-epoch tokens by journalSeq but never compares raw seq across epochs', () => {
    const sameEpochLeft = token('cs-0', 5, 'session-a');
    const sameEpochRight = token('cs-0', 7, 'session-a');
    const sameEpoch: SnapshotTopology = {
      epochs: {
        [sourceTokenKey(sameEpochLeft)]: 'epoch-1',
        [sourceTokenKey(sameEpochRight)]: 'epoch-1',
      },
      branchFences: { 'branch-main': 2 },
      expectedBranchFences: { 'branch-main': 2 },
      changesetParents: { 'cs-0': [] },
    };
    const within = compareJournalTokens(sameEpochLeft, sameEpochRight, sameEpoch);
    expect(within).toMatchObject({
      relation: 'before',
      method: 'journalSeq-within-epoch',
      epoch: 'epoch-1',
    });

    // Raw journalSeq (900 vs 3) would order these backwards; ancestry must win.
    const older = token('cs-0', 900, 'session-other');
    const newer = token('cs-2', 3, 'session-local');
    const crossEpoch: SnapshotTopology = {
      epochs: {
        [sourceTokenKey(older)]: 'epoch-old',
        [sourceTokenKey(newer)]: 'epoch-new',
      },
      branchFences: { 'branch-main': 2 },
      expectedBranchFences: { 'branch-main': 2 },
      changesetParents: { 'cs-0': [], 'cs-1': ['cs-0'], 'cs-2': ['cs-1'] },
    };
    expect(compareJournalTokens(older, newer, crossEpoch)).toMatchObject({
      relation: 'before',
      method: 'ancestry+fencing',
    });
    expect(compareJournalTokens(newer, older, crossEpoch)).toMatchObject({
      relation: 'after',
      method: 'ancestry+fencing',
    });

    const fenced: SnapshotTopology = {
      ...crossEpoch,
      expectedBranchFences: { 'branch-main': 1 },
    };
    expect(compareJournalTokens(older, newer, fenced).relation).toBe('fenced');

    const unrelatedLeft = token('cs-x', 1, 'session-local');
    const unrelatedRight = token('cs-y', 2, 'session-local');
    const unrelated: SnapshotTopology = {
      epochs: {
        [sourceTokenKey(unrelatedLeft)]: 'epoch-x',
        [sourceTokenKey(unrelatedRight)]: 'epoch-y',
      },
      branchFences: { 'branch-main': 2 },
      expectedBranchFences: { 'branch-main': 2 },
      changesetParents: { 'cs-x': [], 'cs-y': [] },
    };
    expect(compareJournalTokens(unrelatedLeft, unrelatedRight, unrelated).relation).toBe(
      'unordered',
    );
  });

  it('uses ancestry across a real push epoch instead of the larger journalSeq', () => {
    const session = makeSession();
    const prePushToken = sessionToken(session);
    expectCommitted(submitCommand(session, baseEnvelope(session)));
    const pushed = pushSession(session, { changesetId: 'cs-1' });
    expect(pushed.ok).toBe(true);
    const postPushToken = sessionToken(session);

    const comparison = compareJournalTokens(
      prePushToken,
      postPushToken,
      journalTopology(session.journal),
    );
    expect(comparison.relation).toBe('before');
    expect(comparison.method).toBe('ancestry+fencing');
    expect(postPushToken.journalSeq).toBeGreaterThan(prePushToken.journalSeq);
  });

  it('journals a lease handoff, fences the old session and gives the new session an empty stack', () => {
    const sessionA = makeSession('session-a');
    expectCommitted(submitCommand(sessionA, baseEnvelope(sessionA)));
    expect(listUndoStack(sessionA).entries).toHaveLength(1);
    const oldToken = sessionToken(sessionA);
    const modelBeforeHandoff = modelOf(sessionA);

    const handoff = handoffWriteLease(sessionA, {
      opId: 'lease-handoff-1',
      toSessionId: 'session-b',
      toActor: 'user-bob',
      toBriefcaseId: 'briefcase-b',
      fence: 1,
      idempotencyKey: 'lease-key-1',
    });
    expect(handoff.ok).toBe(true);
    expect(handoff.status).toBe('committed');
    expect(handoff.writes).toBe(0);
    expect(handoff.receipt?.physicalTxnRefs).toEqual([]);
    expect(handoff.stackAppended).toBe(false);
    expect(handoff.stackSize).toBe(1);
    expect(handoff.userVisibleGroupCreated).toBe(false);
    expect(sessionA.writeEligible).toBe(false);
    expect(modelOf(sessionA)).toEqual(modelBeforeHandoff);

    const journal = journalSnapshot(sessionA.journal);
    const handoffEvent = journal.journal.at(-1);
    expect(handoffEvent?.kind).toBe('lease-handoff');
    expect(handoffEvent?.userVisible).toBe(false);
    expect(handoffEvent?.groupId).toBeNull();
    expect(handoffEvent?.physicalTxnRefs).toEqual([]);
    expect(handoffEvent?.lease).toMatchObject({
      from: {
        actor: 'user-1',
        sessionId: 'session-a',
        briefcaseId: 'briefcase-session-a',
        fence: 0,
      },
      to: {
        actor: 'user-bob',
        sessionId: 'session-b',
        briefcaseId: 'briefcase-b',
        fence: 1,
      },
    });
    expect(journal.lease).toMatchObject({
      actor: 'user-bob',
      sessionId: 'session-b',
      fence: 1,
    });
    expect(listUndoStack(sessionA).entries).toHaveLength(1);

    const oldSubmit = submitCommand(
      sessionA,
      baseEnvelope(sessionA, { opId: 'op-old', idempotencyKey: 'key-old' }),
    );
    expectRejected(oldSubmit, 'lease-fenced');
    const oldUndo = undoCommand(sessionA);
    expectRejected(oldUndo, 'lease-fenced');
    expect(modelOf(sessionA)).toEqual(modelBeforeHandoff);
    expect(listUndoStack(sessionA).entries).toHaveLength(1);
    expect(sessionA.stack).toHaveLength(1);

    const sessionB = createCommandSession({
      journal: sessionA.journal,
      workspaceRef: 'ws-ps-1',
      userId: 'user-bob',
      actor: 'user-bob',
      sessionId: 'session-b',
      briefcaseId: 'briefcase-b',
    });
    expect(sessionB.stack).toHaveLength(0);
    expect(sessionB.epochClosed).toHaveLength(0);
    expect(sessionB.expectedFence).toBe(1);

    // Old token vs new writer token is fenced when the old fence is expected,
    // and unordered (same changeset) when the new fence is expected; it is
    // never ordered by raw journalSeq.
    const fencedComparison = compareJournalTokens(
      oldToken,
      sessionToken(sessionB),
      journalTopology(sessionA.journal, 0),
    );
    expect(fencedComparison.relation).toBe('fenced');
    const unorderedComparison = compareJournalTokens(
      oldToken,
      sessionToken(sessionB),
      journalTopology(sessionA.journal, 1),
    );
    expect(unorderedComparison.relation).toBe('unordered');
    expect(unorderedComparison.method).toBe('ancestry+fencing');

    const newCommit = submitCommand(
      sessionB,
      baseEnvelope(sessionB, {
        opId: 'op-new-writer',
        idempotencyKey: 'key-new-writer',
        actor: 'user-bob',
        payload: {
          kind: 'update-feature',
          physicalTxns: [{ txnId: 'new-writer-txn', target: 'params.width', from: 12, to: 14 }],
        },
      }),
    );
    expectCommitted(newCommit);
    expect(newCommit.receipt?.actor).toBe('user-bob');
    expect(listUndoStack(sessionB).entries).toHaveLength(1);
    const newUndo = undoCommand(sessionB);
    expect(newUndo.ok).toBe(true);
    expect(modelOf(sessionA).params.width).toBe(12);
  });
});

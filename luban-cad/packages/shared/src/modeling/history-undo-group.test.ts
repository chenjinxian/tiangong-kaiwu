/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-06 history-undo-group schema tests. Pure unit/contract tests only: no
 * RPC, backend, BIS, iModel, executor, CommandJournal persistence, cache,
 * clock or randomness. They prove the internal group schema, per-user/base
 * member rules, deterministic order, open/close lifecycle, push-boundary
 * closure, cross-group overlap rejection, idempotent replay, deterministic
 * digest and zero-partial/no-mutation failure shape. They never claim
 * execution, persistence, RPC, undo product behavior, Onshape 1:1 or a release.
 * AIRR-P1A-UNDO-GROUP is still Draft/Pending.
 */

import { describe, expect, it } from 'vitest';
import {
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
  type HistoryPreviewBaseV1,
} from './history-preview.js';
import {
  basePinEquals,
  computeUndoGroupDigestV1,
  HISTORY_UNDO_GROUP_ISSUE_CODES,
  HISTORY_UNDO_GROUP_SCHEMA_VERSION,
  HistoryUndoGroupError,
  isUndoGroupV1,
  parseUndoGroupMemberRefV1,
  parseUndoGroupOwnerV1,
  parseUndoGroupV1,
  planAppendUndoGroupMember,
  planCloseUndoGroup,
  planOpenUndoGroup,
  planUndoGroupUndo,
  type UndoGroupMemberRefV1,
  type UndoGroupOwnerV1,
  type UndoGroupV1,
  validateUndoGroupV1,
} from './history-undo-group.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function digest(hexChar: string): string {
  return `sha256:${hexChar.repeat(64)}`;
}

function basePin(
  overrides: Partial<HistoryPreviewBaseV1> = {},
): HistoryPreviewBaseV1 {
  return {
    schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
    revision: 7,
    journalSeq: 3,
    rowsHash: digest('a'),
    ...overrides,
  };
}

const OWNER: UndoGroupOwnerV1 = {
  userId: 'user-a',
  sessionId: 'session-a',
  workspaceRef: 'workspace-a',
  briefcaseId: 'briefcase-a',
};

function memberRef(
  overrides: Partial<UndoGroupMemberRefV1> = {},
): UndoGroupMemberRefV1 {
  return {
    opId: 'op-1',
    planDigest: digest('1'),
    kind: 'feature-op',
    ownerUserId: 'user-a',
    base: basePin(),
    reversible: true,
    ...overrides,
  };
}

function secondMemberRef(
  overrides: Partial<UndoGroupMemberRefV1> = {},
): UndoGroupMemberRefV1 {
  return memberRef({
    opId: 'op-2',
    planDigest: digest('2'),
    kind: 'sketch-edit',
    ...overrides,
  });
}

function openRequest(overrides: Record<string, unknown> = {}): unknown {
  const member = (overrides.member as UndoGroupMemberRefV1 | undefined) ?? memberRef();
  return {
    groupId: 'group-1',
    owner: OWNER,
    base: basePin(),
    idempotencyKey: 'open-key-1',
    member,
    appendKey: 'append-key-1',
    knownMembers: [member],
    ...overrides,
  };
}

function openGroup(overrides: Record<string, unknown> = {}): UndoGroupV1 {
  const result = planOpenUndoGroup(openRequest(overrides));
  expect(result.ok).toBe(true);
  expect(result.group).toBeDefined();
  return result.group;
}

function appendRequest(
  group: UndoGroupV1,
  member: UndoGroupMemberRefV1 = secondMemberRef(),
  overrides: Record<string, unknown> = {},
): unknown {
  return {
    group,
    member,
    appendKey: 'append-key-2',
    knownMembers: [member],
    ...overrides,
  };
}

function twoMemberGroup(): UndoGroupV1 {
  const group = openGroup();
  const member = secondMemberRef();
  const result = planAppendUndoGroupMember(appendRequest(group, member));
  expect(result.ok).toBe(true);
  expect(result.group).toBeDefined();
  return result.group;
}

function closedGroup(reason: 'commit' | 'push-boundary' = 'commit'): UndoGroupV1 {
  const result = planCloseUndoGroup(twoMemberGroup(), reason);
  expect(result.ok).toBe(true);
  expect(result.group).toBeDefined();
  return result.group;
}

function expectCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(HistoryUndoGroupError);
    expect((error as HistoryUndoGroupError).code).toBe(code);
    return;
  }
  throw new Error(`Expected failure with code ${code}`);
}

function expectPlanCode(
  result: { ok: boolean; code: string | null; diagnostics: unknown[] },
  code: string,
): void {
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
  expect(result.diagnostics).toHaveLength(1);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Schema parsing / validation
// ---------------------------------------------------------------------------

describe('undo group schema', () => {
  it('accepts a canonical open group and round-trips deterministically', () => {
    const group = openGroup();

    expect(group.schemaVersion).toBe(HISTORY_UNDO_GROUP_SCHEMA_VERSION);
    expect(group.state).toBe('open');
    expect(group.groupId).toBe('group-1');
    expect(group.idempotencyKey).toBe('open-key-1');
    expect(group.closeReason).toBeUndefined();
    expect(group.base).toEqual(basePin());
    expect(group.owner).toEqual(OWNER);
    expect(group.members).toHaveLength(1);
    expect(group.members[0]).toMatchObject({
      opId: 'op-1',
      planDigest: digest('1'),
      kind: 'feature-op',
      ownerUserId: 'user-a',
      sequence: 1,
      appendKey: 'append-key-1',
      reversible: true,
    });

    expect(parseUndoGroupV1(group)).toEqual(group);
    expect(isUndoGroupV1(group)).toBe(true);
    const validated = validateUndoGroupV1(group);
    expect(validated).toMatchObject({ ok: true, code: null });
    expect(validated.group).toEqual(group);
  });

  it('rejects an empty group', () => {
    const group = openGroup();
    expectCode(
      () => parseUndoGroupV1({ ...group, members: [] }),
      'history-undo/empty-group',
    );
  });

  it('rejects a non-contiguous or mismatched member sequence', () => {
    const group = twoMemberGroup();
    const gap = group.members.map((member, index) => ({
      ...member,
      sequence: index === 0 ? 1 : 3,
    }));
    expectCode(
      () => parseUndoGroupV1({ ...group, members: gap }),
      'history-undo/invalid-sequence',
    );
    const swapped = group.members.map((member, index) => ({
      ...member,
      sequence: index === 0 ? 2 : 1,
    }));
    expectCode(
      () => parseUndoGroupV1({ ...group, members: swapped }),
      'history-undo/invalid-sequence',
    );
  });

  it('rejects duplicate member op ids', () => {
    const group = twoMemberGroup();
    const members = [
      group.members[0],
      { ...group.members[1], opId: group.members[0].opId },
    ];
    expectCode(
      () => parseUndoGroupV1({ ...group, members }),
      'history-undo/duplicate-member',
    );
  });

  it('rejects duplicate plan digests under distinct op ids', () => {
    const group = twoMemberGroup();
    const members = [
      group.members[0],
      {
        ...group.members[1],
        opId: 'op-3',
        planDigest: group.members[0].planDigest,
      },
    ];
    expectCode(
      () => parseUndoGroupV1({ ...group, members }),
      'history-undo/duplicate-plan-digest',
    );
  });

  it('rejects a member owned by another user', () => {
    const group = openGroup();
    const members = [{ ...group.members[0], ownerUserId: 'user-b' }];
    expectCode(
      () => parseUndoGroupV1({ ...group, members }),
      'history-undo/cross-user-member',
    );
  });

  it('rejects a member pinned to a different base', () => {
    const group = openGroup();
    const members = [
      {
        ...group.members[0],
        base: basePin({ revision: 8, rowsHash: digest('b') }),
      },
    ];
    expectCode(
      () => parseUndoGroupV1({ ...group, members }),
      'history-undo/mixed-base',
    );
  });

  it('rejects an irreversible member descriptor', () => {
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), reversible: false }),
      'history-undo/irreversible-member',
    );
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), reversible: undefined }),
      'history-undo/invalid-member',
    );
  });

  it('rejects an unknown member kind (internal/preview/push commands cannot group)', () => {
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), kind: 'internal' }),
      'history-undo/invalid-member',
    );
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), kind: 'preview' }),
      'history-undo/invalid-member',
    );
  });

  it('requires a close reason exactly when closed', () => {
    const group = openGroup();
    expectCode(
      () => parseUndoGroupV1({ ...group, state: 'closed' }),
      'history-undo/invalid-close-reason',
    );
    expectCode(
      () => parseUndoGroupV1({ ...group, closeReason: 'commit' }),
      'history-undo/invalid-group',
    );
    expectCode(
      () => parseUndoGroupV1({ ...group, state: 'closed', closeReason: 'other' }),
      'history-undo/invalid-close-reason',
    );
    const closed = parseUndoGroupV1({
      ...group,
      state: 'closed',
      closeReason: 'push-boundary',
    });
    expect(closed.closeReason).toBe('push-boundary');
  });

  it('rejects non-opaque group ids and unknown fields', () => {
    const group = openGroup();
    expectCode(
      () => parseUndoGroupV1({ ...group, groupId: '0' }),
      'history-undo/invalid-group',
    );
    expectCode(
      () => parseUndoGroupV1({ ...group, groupId: 42 }),
      'history-undo/invalid-group',
    );
    expectCode(
      () => parseUndoGroupV1({ ...group, ['__proto__']: '__proto__' }),
      'history-undo/invalid-group',
    );
    expectCode(
      () => parseUndoGroupV1({ ...group, rows: [] }),
      'history-undo/invalid-group',
    );
  });

  it('rejects unknown/fact fields on a member reference (no fact copy)', () => {
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), rows: [] }),
      'history-undo/invalid-member',
    );
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), intent: { kind: 'insert' } }),
      'history-undo/invalid-member',
    );
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), summary: {} }),
      'history-undo/invalid-member',
    );
  });

  it('rejects malformed owners, bases, digests and versions', () => {
    const group = openGroup();
    expectCode(
      () => parseUndoGroupOwnerV1({ ...OWNER, userId: '' }),
      'history-undo/invalid-owner',
    );
    expectCode(
      () => parseUndoGroupOwnerV1({ ...OWNER, extra: 'x' }),
      'history-undo/invalid-owner',
    );
    expectCode(
      () => parseUndoGroupV1({ ...group, base: { ...basePin(), rowsHash: 'sha256:abc' } }),
      'history-undo/invalid-base',
    );
    expectCode(
      () => parseUndoGroupV1({ ...group, schemaVersion: 'map-history-undo-group/2' }),
      'history-undo/unknown-version',
    );
    expectCode(
      () => parseUndoGroupMemberRefV1({ ...memberRef(), planDigest: `SHA256:${'A'.repeat(64)}` }),
      'history-undo/invalid-member',
    );
  });

  it('exposes the stable history-undo issue-code family', () => {
    expect(HISTORY_UNDO_GROUP_ISSUE_CODES).toContain('history-undo/empty-group');
    expect(HISTORY_UNDO_GROUP_ISSUE_CODES).toContain('history-undo/member-overlap');
    expect(HISTORY_UNDO_GROUP_ISSUE_CODES).toContain('history-undo/pushed-boundary');
    expect(new Set(HISTORY_UNDO_GROUP_ISSUE_CODES).size).toBe(
      HISTORY_UNDO_GROUP_ISSUE_CODES.length,
    );
    for (const code of HISTORY_UNDO_GROUP_ISSUE_CODES) {
      expect(code.startsWith('history-undo/')).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Open plan
// ---------------------------------------------------------------------------

describe('open undo group plan', () => {
  it('opens a group with the first member', () => {
    const result = planOpenUndoGroup(openRequest());
    expect(result).toMatchObject({
      ok: true,
      code: null,
      replay: false,
      changed: true,
    });
    expect(result.group?.members).toHaveLength(1);
    expect(result.group?.members[0].sequence).toBe(1);
  });

  it('replays an identical open request without changing the group', () => {
    const group = openGroup();
    const result = planOpenUndoGroup(openRequest({ existingGroups: [group] }));
    expect(result).toMatchObject({
      ok: true,
      code: null,
      replay: true,
      changed: false,
    });
    expect(result.group).toEqual(group);
  });

  it('rejects the same open key with different content', () => {
    const group = openGroup();
    const other = memberRef({ opId: 'op-x', planDigest: digest('f') });
    const result = planOpenUndoGroup(
      openRequest({
        member: other,
        knownMembers: [other],
        existingGroups: [group],
      }),
    );
    expectPlanCode(result, 'history-undo/idempotency-conflict');
    expect(result.group).toBeUndefined();
  });

  it('rejects reusing a group id for different content', () => {
    const group = openGroup();
    const result = planOpenUndoGroup(
      openRequest({
        idempotencyKey: 'open-key-2',
        appendKey: 'append-key-x',
        existingGroups: [group],
      }),
    );
    expectPlanCode(result, 'history-undo/group-id-conflict');
  });

  it('rejects an unknown member', () => {
    const result = planOpenUndoGroup(openRequest({ knownMembers: [] }));
    expectPlanCode(result, 'history-undo/unknown-member');
    expect(result.group).toBeUndefined();
    expect(result.diagnostics[0]).toMatchObject({
      path: 'request.member',
    });
  });

  it('rejects a cross-user member', () => {
    const member = memberRef({ ownerUserId: 'user-b' });
    const result = planOpenUndoGroup(
      openRequest({ member, knownMembers: [member] }),
    );
    expectPlanCode(result, 'history-undo/cross-user-member');
  });

  it('rejects a member with a mixed base', () => {
    const member = memberRef({ base: basePin({ journalSeq: 4 }) });
    const result = planOpenUndoGroup(
      openRequest({ member, knownMembers: [member] }),
    );
    expectPlanCode(result, 'history-undo/mixed-base');
  });

  it('rejects a member already owned by another group', () => {
    const group = openGroup();
    const result = planOpenUndoGroup(
      openRequest({
        groupId: 'group-2',
        idempotencyKey: 'open-key-2',
        appendKey: 'append-key-x',
        existingGroups: [group],
      }),
    );
    expectPlanCode(result, 'history-undo/member-overlap');
  });

  it('fails malformed requests closed with zero partial result', () => {
    expectPlanCode(
      planOpenUndoGroup({ ...(openRequest() as Record<string, unknown>), knownMembers: undefined }),
      'history-undo/invalid-request',
    );
    const missingKnown = planOpenUndoGroup({
      ...(openRequest() as Record<string, unknown>),
      knownMembers: undefined,
    });
    expect(missingKnown.group).toBeUndefined();
    expect(missingKnown.diagnostics[0].path).toBeTruthy();

    expectPlanCode(
      planOpenUndoGroup({ ...(openRequest() as Record<string, unknown>), base: { revision: 1 } }),
      'history-undo/invalid-base',
    );
    expectPlanCode(
      planOpenUndoGroup({ ...(openRequest() as Record<string, unknown>), idempotencyKey: '' }),
      'history-undo/invalid-idempotency-key',
    );
  });
});

// ---------------------------------------------------------------------------
// Append plan
// ---------------------------------------------------------------------------

describe('append undo group member plan', () => {
  it('appends the next deterministic sequence without mutating the input', () => {
    const frozen = deepFreeze(openGroup());
    const member = secondMemberRef();
    const result = planAppendUndoGroupMember(appendRequest(frozen, member));

    expect(result).toMatchObject({
      ok: true,
      code: null,
      replay: false,
      changed: true,
      appendedOpId: 'op-2',
    });
    expect(result.group?.members).toHaveLength(2);
    expect(result.group?.members[1].sequence).toBe(2);
    expect(result.group?.members[1].appendKey).toBe('append-key-2');
    expect(frozen.members).toHaveLength(1);
    expect(frozen.state).toBe('open');
  });

  it('rejects appending to a closed group', () => {
    const group = closedGroup('commit');
    const member = memberRef({ opId: 'op-3', planDigest: digest('3') });
    const result = planAppendUndoGroupMember(
      appendRequest(group, member, { appendKey: 'append-key-3' }),
    );
    expectPlanCode(result, 'history-undo/group-closed');
    expect(result.group).toBeUndefined();
  });

  it('rejects a duplicate op id under a different append key', () => {
    const group = openGroup();
    const duplicate = memberRef({ planDigest: digest('3') });
    const result = planAppendUndoGroupMember(
      appendRequest(group, duplicate, { appendKey: 'append-key-9' }),
    );
    expectPlanCode(result, 'history-undo/duplicate-member');
  });

  it('rejects a duplicate plan digest under a different op id', () => {
    const group = openGroup();
    const duplicate = memberRef({ opId: 'op-3', planDigest: digest('1') });
    const result = planAppendUndoGroupMember(
      appendRequest(group, duplicate, { appendKey: 'append-key-9' }),
    );
    expectPlanCode(result, 'history-undo/duplicate-plan-digest');
  });

  it('rejects an unknown member', () => {
    const group = openGroup();
    const result = planAppendUndoGroupMember(
      appendRequest(group, secondMemberRef(), { knownMembers: [] }),
    );
    expectPlanCode(result, 'history-undo/unknown-member');
  });

  it('rejects a cross-user member', () => {
    const group = openGroup();
    const member = secondMemberRef({ ownerUserId: 'user-b' });
    const result = planAppendUndoGroupMember(
      appendRequest(group, member, { knownMembers: [member] }),
    );
    expectPlanCode(result, 'history-undo/cross-user-member');
  });

  it('rejects a member with a mixed base', () => {
    const group = openGroup();
    const member = secondMemberRef({
      base: basePin({ revision: 9, rowsHash: digest('c') }),
    });
    const result = planAppendUndoGroupMember(
      appendRequest(group, member, { knownMembers: [member] }),
    );
    expectPlanCode(result, 'history-undo/mixed-base');
  });

  it('rejects a member already owned by another group', () => {
    const otherMember = secondMemberRef();
    const other = openGroup({
      groupId: 'group-2',
      idempotencyKey: 'open-key-2',
      member: otherMember,
      knownMembers: [otherMember],
      appendKey: 'append-key-other',
    });
    const group = openGroup();
    const result = planAppendUndoGroupMember(
      appendRequest(group, otherMember, { existingGroups: [other] }),
    );
    expectPlanCode(result, 'history-undo/member-overlap');
  });

  it('replays an identical append record even after the group closed', () => {
    const group = closedGroup('commit');
    const member = secondMemberRef();
    const result = planAppendUndoGroupMember(
      appendRequest(group, member, { appendKey: 'append-key-2' }),
    );
    expect(result).toMatchObject({
      ok: true,
      code: null,
      replay: true,
      changed: false,
    });
    expect(result.group).toEqual(group);
  });

  it('rejects one append key with a different member', () => {
    const group = twoMemberGroup();
    const different = memberRef({ opId: 'op-2', planDigest: digest('e'), kind: 'sketch-edit' });
    const result = planAppendUndoGroupMember(
      appendRequest(group, different, {
        appendKey: 'append-key-2',
        knownMembers: [different],
      }),
    );
    expectPlanCode(result, 'history-undo/idempotency-conflict');
  });

  it('fails malformed append requests closed', () => {
    const group = openGroup();
    const member = secondMemberRef();
    expectPlanCode(
      planAppendUndoGroupMember(
        appendRequest(group, member, { knownMembers: undefined }),
      ),
      'history-undo/invalid-request',
    );
    expectPlanCode(
      planAppendUndoGroupMember({ ...(appendRequest(group, member) as Record<string, unknown>), appendKey: '' }),
      'history-undo/invalid-idempotency-key',
    );
    const failed = planAppendUndoGroupMember(
      appendRequest(group, member, { knownMembers: [] }),
    );
    expect(failed.group).toBeUndefined();
    expect(failed.diagnostics).toHaveLength(1);
    expect(failed.diagnostics[0].path).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Close plan / lifecycle
// ---------------------------------------------------------------------------

describe('close undo group plan', () => {
  it('closes an open group as a commit undo unit', () => {
    const group = deepFreeze(twoMemberGroup());
    const result = planCloseUndoGroup(group, 'commit');
    expect(result).toMatchObject({
      ok: true,
      code: null,
      closed: true,
      closeReason: 'commit',
      changed: true,
    });
    expect(result.group?.state).toBe('closed');
    expect(result.group?.closeReason).toBe('commit');
    expect(result.group?.members).toEqual(group.members);
    expect(group.state).toBe('open');
  });

  it('records a push boundary closure and refuses later appends', () => {
    const result = planCloseUndoGroup(twoMemberGroup(), 'push-boundary');
    expect(result).toMatchObject({
      ok: true,
      closed: true,
      closeReason: 'push-boundary',
    });
    const closed = result.group;
    const append = planAppendUndoGroupMember(
      appendRequest(
        closed,
        memberRef({ opId: 'op-3', planDigest: digest('3') }),
        { appendKey: 'append-key-3' },
      ),
    );
    expectPlanCode(append, 'history-undo/group-closed');
  });

  it('rejects closing a closed group', () => {
    const group = closedGroup('commit');
    expectPlanCode(
      planCloseUndoGroup(group, 'commit'),
      'history-undo/group-closed',
    );
    expectPlanCode(
      planCloseUndoGroup(group, 'push-boundary'),
      'history-undo/group-closed',
    );
  });

  it('rejects an invalid close reason', () => {
    expectPlanCode(
      planCloseUndoGroup(openGroup(), 'cancel'),
      'history-undo/invalid-close-reason',
    );
    expectPlanCode(
      planCloseUndoGroup(openGroup(), undefined),
      'history-undo/invalid-close-reason',
    );
  });
});

// ---------------------------------------------------------------------------
// One group = one undo plan
// ---------------------------------------------------------------------------

describe('one group one undo plan', () => {
  it('plans the newest-first undo order and a deterministic digest', () => {
    const group = closedGroup('commit');
    const first = planUndoGroupUndo(group);
    const second = planUndoGroupUndo(group);

    expect(first).toMatchObject({
      ok: true,
      code: null,
      groupId: 'group-1',
      undoOrder: ['op-2', 'op-1'],
      planDigests: [digest('2'), digest('1')],
    });
    expect(first.undoDigest).toBe(computeUndoGroupDigestV1(group));
    expect(second).toEqual(first);
  });

  it('rejects an open group and a push-boundary-closed group', () => {
    expectPlanCode(
      planUndoGroupUndo(openGroup()),
      'history-undo/group-open',
    );
    const pushed = planCloseUndoGroup(twoMemberGroup(), 'push-boundary');
    expectPlanCode(
      planUndoGroupUndo(pushed.group),
      'history-undo/pushed-boundary',
    );
    expect(planUndoGroupUndo(openGroup()).undoOrder).toBeUndefined();
  });

  it('does not copy rows, intent, summary or transaction facts', () => {
    const group = closedGroup('commit');
    const serialized = JSON.stringify(group);
    for (const forbidden of ['"rows"', '"intent"', '"summary"', '"transactions"', '"params"']) {
      expect(serialized.includes(forbidden)).toBe(false);
    }
    const member = group.members[0] as unknown as Record<string, unknown>;
    expect(Object.keys(member).sort()).toEqual(
      [
        'appendKey',
        'base',
        'kind',
        'opId',
        'ownerUserId',
        'planDigest',
        'reversible',
        'sequence',
      ].sort(),
    );
  });

  it('keeps the digest sensitive to member, state and base changes', () => {
    const group = closedGroup('commit');
    const original = computeUndoGroupDigestV1(group);

    const changedMember = parseUndoGroupV1({
      ...group,
      members: [
        { ...group.members[0], planDigest: digest('9') },
        group.members[1],
      ],
    });
    const reopened = parseUndoGroupV1({
      ...group,
      state: 'open',
      closeReason: undefined,
    });
    const changedBase = parseUndoGroupV1({
      ...reopened,
      base: basePin({ revision: 8 }),
      members: reopened.members.map((member) => ({
        ...member,
        base: basePin({ revision: 8 }),
      })),
    });

    expect(computeUndoGroupDigestV1(changedMember)).not.toBe(original);
    expect(computeUndoGroupDigestV1(reopened)).not.toBe(original);
    expect(computeUndoGroupDigestV1(changedBase)).not.toBe(original);
    expect(computeUndoGroupDigestV1(group)).toBe(original);
  });

  it('proves base pin equality is field-exact', () => {
    const left = basePin();
    expect(basePinEquals(left, basePin())).toBe(true);
    expect(basePinEquals(left, basePin({ revision: 8 }))).toBe(false);
    expect(basePinEquals(left, basePin({ journalSeq: 4 }))).toBe(false);
    expect(basePinEquals(left, basePin({ rowsHash: digest('b') }))).toBe(false);
  });
});

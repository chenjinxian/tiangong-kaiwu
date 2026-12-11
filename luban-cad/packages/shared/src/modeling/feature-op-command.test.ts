/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 wave-1 internal FeatureOp command-envelope tests. Pure unit/schema
 * tests only: no RPC, backend, BIS, iModel, executor, CommandJournal, cache,
 * clock or randomness. They prove the internal single-op/group envelope
 * parsing, the unified `baseHistory` domain, opaque-id and digest rules,
 * unknown-key/authority-field rejection, the advisory-only `clientActor`
 * hint, duplicate member rejection, canonical group-digest composition and
 * rejection of legacy `baseRevision` shapes. They never claim execution,
 * persistence, RPC, undo product behavior, Onshape 1:1, a contract freeze,
 * product evidence or a release. AF-1 WP-06 remains Proposed/Pending; the
 * Gate is unchanged.
 */

import { describe, expect, it } from 'vitest';
import {
  computeFeatureOpGroupPlanDigestV1,
  FEATURE_OP_BASE_HISTORY_SCHEMA_VERSION,
  FEATURE_OP_COMMAND_ISSUE_CODES,
  FEATURE_OP_COMMAND_SCHEMA_VERSION,
  FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
  FEATURE_OP_GROUP_PLAN_SCHEMA_VERSION,
  featureOpBaseHistoryFromReadBase,
  type FeatureOpBaseHistoryV1,
  FeatureOpCommandError,
  type FeatureOpCommandV1,
  type FeatureOpGroupCommandV1,
  type FeatureOpGroupPlanDigestMemberV1,
  isFeatureOpCommandV1,
  isFeatureOpGroupCommandV1,
  parseFeatureOpBaseHistoryV1,
  parseFeatureOpClientActorHintV1,
  parseFeatureOpCommandV1,
  parseFeatureOpGroupCommandV1,
  parseFeatureOpMemberCommandV1,
  validateFeatureOpCommandV1,
  validateFeatureOpGroupCommandV1,
} from './feature-op-command.js';
import {
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
  type HistoryPreviewBaseV1,
} from './history-preview.js';
import { sha256Hex, stableStringify } from './query.js';

// ---------------------------------------------------------------------------
// Fixtures / helpers
// ---------------------------------------------------------------------------

function digest(hexChar: string): string {
  return `sha256:${hexChar.repeat(64)}`;
}

function baseHistory(
  overrides: Partial<FeatureOpBaseHistoryV1> = {},
): FeatureOpBaseHistoryV1 {
  return {
    schemaVersion: FEATURE_OP_BASE_HISTORY_SCHEMA_VERSION,
    revision: 7,
    journalSeq: 3,
    rowsHash: digest('a'),
    ...overrides,
  };
}

function singleCommand(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    schemaVersion: FEATURE_OP_COMMAND_SCHEMA_VERSION,
    opId: 'op-1',
    baseHistory: baseHistory(),
    idempotencyKey: 'idem-1',
    ...overrides,
  };
}

function member(
  opId: string,
  planDigest?: string,
): Record<string, unknown> {
  return planDigest === undefined
    ? { opId }
    : { opId, expectedPlanDigest: planDigest };
}

function groupCommand(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    schemaVersion: FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
    opId: 'group-command-1',
    baseHistory: baseHistory(),
    idempotencyKey: 'group-idem-1',
    members: [
      member('op-a', digest('1')),
      member('op-b', digest('2')),
    ],
    ...overrides,
  };
}

/** Manual copy of the documented group-plan digest formula (wire pin). */
function manualGroupDigest(
  members: readonly FeatureOpGroupPlanDigestMemberV1[],
): string {
  return `sha256:${sha256Hex(
    stableStringify({
      schemaVersion: 'feature-op-group-plan/1',
      members: members.map(({ opId, planDigest }) => ({ opId, planDigest })),
    }),
  )}`;
}

function expectCode(
  fn: () => unknown,
  code: string,
  path?: string,
): FeatureOpCommandError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(FeatureOpCommandError);
    const commandError = error as FeatureOpCommandError;
    expect(commandError.code).toBe(code);
    if (path !== undefined) {
      expect(commandError.path).toBe(path);
    }
    return commandError;
  }
  throw new Error(`Expected failure with code ${code}`);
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
// Base identity
// ---------------------------------------------------------------------------

describe('FeatureOpBaseHistoryV1', () => {
  it('accepts the canonical base and copies every field', () => {
    const input = baseHistory();
    const parsed = parseFeatureOpBaseHistoryV1(input);

    expect(parsed).toEqual(input);
    expect(parsed).not.toBe(input);
    expect(parsed.schemaVersion).toBe('map-history-preview-base/1');
    expect(parsed.schemaVersion).toBe(HISTORY_PREVIEW_BASE_SCHEMA_VERSION);
  });

  it('is the unified HistoryPreviewBaseV1 type, not a second base identity', () => {
    const previewBase: HistoryPreviewBaseV1 = baseHistory();
    const writeBase: FeatureOpBaseHistoryV1 = previewBase;
    const backToPreview: HistoryPreviewBaseV1 = writeBase;
    expect(backToPreview).toEqual(previewBase);

    const converted = featureOpBaseHistoryFromReadBase(previewBase);
    expect(converted).toEqual(previewBase);
    expect(converted).not.toBe(previewBase);
  });

  it('rejects a legacy baseRevision-shaped base', () => {
    expectCode(
      () =>
        parseFeatureOpBaseHistoryV1({
          revision: 7,
          journalSeq: 3,
          rowsHash: digest('a'),
        }),
      'feature-op/unknown-version',
      'baseHistory.schemaVersion',
    );
    expectCode(
      () => parseFeatureOpBaseHistoryV1({ ...baseHistory(), baseRevision: 7 }),
      'feature-op/invalid-base',
      'baseHistory.baseRevision',
    );
    expectCode(
      () =>
        parseFeatureOpBaseHistoryV1({
          ...baseHistory(),
          schemaVersion: 'history-tree-read/1',
        }),
      'feature-op/unknown-version',
      'baseHistory.schemaVersion',
    );
  });

  it('rejects out-of-domain revision and journalSeq values', () => {
    for (const bad of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, '7']) {
      expectCode(
        () => parseFeatureOpBaseHistoryV1(baseHistory({ revision: bad as number })),
        'feature-op/invalid-base',
        'baseHistory.revision',
      );
      expectCode(
        () => parseFeatureOpBaseHistoryV1(baseHistory({ journalSeq: bad as number })),
        'feature-op/invalid-base',
        'baseHistory.journalSeq',
      );
    }
  });

  it('rejects non-canonical rowsHash spellings', () => {
    const badHashes = [
      `sha256:${'A'.repeat(64)}`,
      `${'a'.repeat(64)}`,
      `sha256:${'a'.repeat(63)}`,
      `sha256:${'g'.repeat(64)}`,
      'sha256:abc',
    ];
    for (const bad of badHashes) {
      expectCode(
        () => parseFeatureOpBaseHistoryV1(baseHistory({ rowsHash: bad })),
        'feature-op/invalid-base',
        'baseHistory.rowsHash',
      );
    }
  });

  it('rejects unknown keys', () => {
    expectCode(
      () => parseFeatureOpBaseHistoryV1({ ...baseHistory(), head: 'x' }),
      'feature-op/invalid-base',
      'baseHistory.head',
    );
  });

  it('does not mutate a frozen input', () => {
    const input = deepFreeze(baseHistory());
    expect(parseFeatureOpBaseHistoryV1(input)).toEqual(input);
  });

  it('conversion bridge rejects old shapes instead of guessing', () => {
    expectCode(
      () =>
        featureOpBaseHistoryFromReadBase({
          revision: 7,
          journalSeq: 3,
          rowsHash: digest('a'),
        }),
      'feature-op/unknown-version',
      'readBase.schemaVersion',
    );
    expectCode(
      () =>
        featureOpBaseHistoryFromReadBase({
          ...baseHistory(),
          baseRevision: 7,
        }),
      'feature-op/invalid-base',
      'readBase.baseRevision',
    );
  });
});

// ---------------------------------------------------------------------------
// Advisory actor hint
// ---------------------------------------------------------------------------

describe('FeatureOpClientActorHintV1', () => {
  it('accepts the four informational fields and partial hints', () => {
    const full = {
      userId: 'user-a',
      sessionId: 'session-a',
      workspaceRef: 'workspace-a',
      briefcaseId: 'briefcase-a',
    };
    expect(parseFeatureOpClientActorHintV1(full)).toEqual(full);
    expect(parseFeatureOpClientActorHintV1({ userId: 'user-a' })).toEqual({
      userId: 'user-a',
    });
    expect(parseFeatureOpClientActorHintV1({})).toEqual({});
  });

  it('omits absent fields instead of inventing them', () => {
    const hint = parseFeatureOpClientActorHintV1({ userId: 'user-a' });
    expect('sessionId' in hint).toBe(false);
    expect('workspaceRef' in hint).toBe(false);
    expect('briefcaseId' in hint).toBe(false);
  });

  it('cannot carry authorization fields (advisory shape only)', () => {
    expectCode(
      () =>
        parseFeatureOpClientActorHintV1({
          userId: 'user-a',
          role: 'admin',
        }),
      'feature-op/invalid-command',
      'clientActor.role',
    );
    expectCode(
      () =>
        parseFeatureOpClientActorHintV1({
          userId: 'user-a',
          permissions: ['write'],
        }),
      'feature-op/invalid-command',
      'clientActor.permissions',
    );
  });

  it('rejects empty string values and non-objects', () => {
    expectCode(
      () => parseFeatureOpClientActorHintV1({ sessionId: '' }),
      'feature-op/invalid-command',
      'clientActor.sessionId',
    );
    expectCode(
      () => parseFeatureOpClientActorHintV1('user-a'),
      'feature-op/invalid-command',
      'clientActor',
    );
  });
});

// ---------------------------------------------------------------------------
// Single-op command envelope
// ---------------------------------------------------------------------------

describe('FeatureOpCommandV1', () => {
  it('accepts a minimal command and round-trips deterministically', () => {
    const command = parseFeatureOpCommandV1(singleCommand());

    expect(command.schemaVersion).toBe(FEATURE_OP_COMMAND_SCHEMA_VERSION);
    expect(command.opId).toBe('op-1');
    expect(command.baseHistory).toEqual(baseHistory());
    expect(command.idempotencyKey).toBe('idem-1');
    expect(command.groupId).toBeUndefined();
    expect(command.clientActor).toBeUndefined();
    expect(command.expectedPlanDigest).toBeUndefined();
    expect(parseFeatureOpCommandV1(command)).toEqual(command);
    expect(isFeatureOpCommandV1(command)).toBe(true);
  });

  it('accepts the full envelope (retry echo, advisory hint, digest pin)', () => {
    const command = parseFeatureOpCommandV1(
      singleCommand({
        groupId: 'group-echo-1',
        clientActor: { userId: 'user-a', sessionId: 'session-a' },
        expectedPlanDigest: digest('9'),
      }),
    );

    expect(command.groupId).toBe('group-echo-1');
    expect(command.clientActor).toEqual({
      userId: 'user-a',
      sessionId: 'session-a',
    });
    expect(command.expectedPlanDigest).toBe(digest('9'));
  });

  it('rejects a missing or unknown schemaVersion', () => {
    const { schemaVersion: _omitted, ...withoutVersion } = singleCommand();
    void _omitted;
    expectCode(
      () => parseFeatureOpCommandV1(withoutVersion),
      'feature-op/unknown-version',
      'command.schemaVersion',
    );
    expectCode(
      () =>
        parseFeatureOpCommandV1(
          singleCommand({ schemaVersion: 'feature-op-command/2' }),
        ),
      'feature-op/unknown-version',
      'command.schemaVersion',
    );
    expectCode(
      () =>
        parseFeatureOpCommandV1(
          singleCommand({ schemaVersion: FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION }),
        ),
      'feature-op/unknown-version',
      'command.schemaVersion',
    );
  });

  it('rejects missing, empty or positional opId values', () => {
    for (const bad of [undefined, '', ' ', '42', '0x1f', '1e3', '__proto__', 7]) {
      expectCode(
        () => parseFeatureOpCommandV1(singleCommand({ opId: bad })),
        'feature-op/invalid-op-id',
        'command.opId',
      );
    }
  });

  it('rejects missing, empty or positional idempotencyKey values', () => {
    for (const bad of [undefined, '', ' ', '12', 'constructor', 7]) {
      expectCode(
        () => parseFeatureOpCommandV1(singleCommand({ idempotencyKey: bad })),
        'feature-op/invalid-idempotency-key',
        'command.idempotencyKey',
      );
    }
  });

  it('requires a canonical baseHistory', () => {
    const { baseHistory: _omitted, ...withoutBase } = singleCommand();
    void _omitted;
    expectCode(
      () => parseFeatureOpCommandV1(withoutBase),
      'feature-op/invalid-base',
      'command.baseHistory',
    );
    expectCode(
      () =>
        parseFeatureOpCommandV1(
          singleCommand({
            baseHistory: { revision: 7, journalSeq: 3, rowsHash: digest('a') },
          }),
        ),
      'feature-op/unknown-version',
      'command.baseHistory.schemaVersion',
    );
    expectCode(
      () => parseFeatureOpCommandV1(singleCommand({ baseHistory: 'base' })),
      'feature-op/invalid-base',
      'command.baseHistory',
    );
  });

  it('rejects malformed expectedPlanDigest values', () => {
    for (const bad of ['', 'sha256:ABC', digest('A'), `${'a'.repeat(64)}`, 7]) {
      expectCode(
        () =>
          parseFeatureOpCommandV1(
            singleCommand({ expectedPlanDigest: bad }),
          ),
        'feature-op/invalid-digest',
        'command.expectedPlanDigest',
      );
    }
  });

  it('treats groupId as an opaque server-bound retry echo', () => {
    expectCode(
      () => parseFeatureOpCommandV1(singleCommand({ groupId: '' })),
      'feature-op/invalid-command',
      'command.groupId',
    );
    expectCode(
      () => parseFeatureOpCommandV1(singleCommand({ groupId: '42' })),
      'feature-op/invalid-command',
      'command.groupId',
    );
    expectCode(
      () => parseFeatureOpCommandV1(singleCommand({ groupId: '__proto__' })),
      'feature-op/invalid-command',
      'command.groupId',
    );
  });

  it('rejects unknown keys, including group-only keys', () => {
    expectCode(
      () => parseFeatureOpCommandV1(singleCommand({ future: true })),
      'feature-op/invalid-command',
      'command.future',
    );
    expectCode(
      () => parseFeatureOpCommandV1(singleCommand({ members: [] })),
      'feature-op/invalid-command',
      'command.members',
    );
    expectCode(
      () =>
        parseFeatureOpCommandV1(
          singleCommand({ expectedGroupPlanDigest: digest('9') }),
        ),
      'feature-op/invalid-command',
      'command.expectedGroupPlanDigest',
    );
  });

  it('rejects client authority and legacy base fields', () => {
    for (const key of ['actor', 'baseRevision', 'sourceToken', 'SourceToken']) {
      const error = expectCode(
        () =>
          parseFeatureOpCommandV1(
            singleCommand({ [key]: key === 'actor' ? 'user-a' : 1 }),
          ),
        'feature-op/invalid-command',
        `command.${key}`,
      );
      expect(error.message).toContain('server-derived');
    }
    expectCode(
      () => parseFeatureOpCommandV1(singleCommand({ userId: 'user-a' })),
      'feature-op/invalid-command',
      'command.userId',
    );
  });

  it('keeps clientActor advisory: no actor field is ever produced', () => {
    const parsed = parseFeatureOpCommandV1(
      singleCommand({ clientActor: { userId: 'user-a' } }),
    );
    expect('actor' in parsed).toBe(false);
    expect(parsed.clientActor).toEqual({ userId: 'user-a' });
    expect(Object.keys(parsed).sort()).toEqual([
      'baseHistory',
      'clientActor',
      'idempotencyKey',
      'opId',
      'schemaVersion',
    ]);
  });

  it('returns zero partial results from the result-oriented wrapper', () => {
    const good = validateFeatureOpCommandV1(singleCommand());
    expect(good).toMatchObject({ ok: true, code: null });
    expect(good.command).toBeDefined();
    expect(isFeatureOpCommandV1(good.command)).toBe(true);

    const bad = validateFeatureOpCommandV1(
      singleCommand({ opId: '' }),
    );
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('feature-op/invalid-op-id');
    expect(bad.command).toBeUndefined();
    expect(bad.diagnostics).toHaveLength(1);
    expect(bad.diagnostics[0]).toMatchObject({
      code: 'feature-op/invalid-op-id',
      path: 'command.opId',
    });

    const notAnObject = validateFeatureOpCommandV1('command');
    expect(notAnObject.ok).toBe(false);
    expect(notAnObject.code).toBe('feature-op/invalid-command');
    expect(notAnObject.command).toBeUndefined();
  });

  it('never mutates a frozen input and copies nested objects', () => {
    const input = deepFreeze(singleCommand());
    const parsed = parseFeatureOpCommandV1(input);
    expect(parsed).toEqual(input);
    expect(parsed).not.toBe(input);
    expect(parsed.baseHistory).not.toBe(input.baseHistory);
  });
});

// ---------------------------------------------------------------------------
// Group member command
// ---------------------------------------------------------------------------

describe('FeatureOpMemberCommandV1', () => {
  it('accepts an opId with an optional expected digest', () => {
    expect(parseFeatureOpMemberCommandV1({ opId: 'op-a' })).toEqual({
      opId: 'op-a',
    });
    expect(
      parseFeatureOpMemberCommandV1({
        opId: 'op-a',
        expectedPlanDigest: digest('1'),
      }),
    ).toEqual({ opId: 'op-a', expectedPlanDigest: digest('1') });
  });

  it('rejects invalid opIds, unknown keys and bad digests', () => {
    expectCode(
      () => parseFeatureOpMemberCommandV1({ opId: '' }),
      'feature-op/invalid-op-id',
      'member.opId',
    );
    expectCode(
      () => parseFeatureOpMemberCommandV1({ opId: 'op-a', base: baseHistory() }),
      'feature-op/invalid-member',
      'member.base',
    );
    expectCode(
      () =>
        parseFeatureOpMemberCommandV1({
          opId: 'op-a',
          idempotencyKey: 'idem-a',
        }),
      'feature-op/invalid-member',
      'member.idempotencyKey',
    );
    expectCode(
      () =>
        parseFeatureOpMemberCommandV1({
          opId: 'op-a',
          expectedPlanDigest: 'sha256:short',
        }),
      'feature-op/invalid-digest',
      'member.expectedPlanDigest',
    );
  });
});

// ---------------------------------------------------------------------------
// Group command envelope
// ---------------------------------------------------------------------------

describe('FeatureOpGroupCommandV1', () => {
  it('accepts a canonical group and preserves member order', () => {
    const command = parseFeatureOpGroupCommandV1(groupCommand());

    expect(command.schemaVersion).toBe(FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION);
    expect(command.opId).toBe('group-command-1');
    expect(command.baseHistory).toEqual(baseHistory());
    expect(command.idempotencyKey).toBe('group-idem-1');
    expect(command.members.map((entry) => entry.opId)).toEqual(['op-a', 'op-b']);
    expect(command.members.map((entry) => entry.expectedPlanDigest)).toEqual([
      digest('1'),
      digest('2'),
    ]);
    expect(command.expectedGroupPlanDigest).toBeUndefined();
    expect(parseFeatureOpGroupCommandV1(command)).toEqual(command);
    expect(isFeatureOpGroupCommandV1(command)).toBe(true);
  });

  it('accepts a consistent group-level digest composition', () => {
    const composed = computeFeatureOpGroupPlanDigestV1([
      { opId: 'op-a', planDigest: digest('1') },
      { opId: 'op-b', planDigest: digest('2') },
    ]);
    const command = parseFeatureOpGroupCommandV1(
      groupCommand({ expectedGroupPlanDigest: composed }),
    );
    expect(command.expectedGroupPlanDigest).toBe(composed);
    expect(command.expectedGroupPlanDigest).toBe(
      manualGroupDigest([
        { opId: 'op-a', planDigest: digest('1') },
        { opId: 'op-b', planDigest: digest('2') },
      ]),
    );
  });

  it('rejects a wrong schemaVersion', () => {
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({ schemaVersion: 'feature-op-group-command/2' }),
        ),
      'feature-op/unknown-version',
      'command.schemaVersion',
    );
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({ schemaVersion: FEATURE_OP_COMMAND_SCHEMA_VERSION }),
        ),
      'feature-op/unknown-version',
      'command.schemaVersion',
    );
  });

  it('rejects duplicate member opIds', () => {
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({
            members: [
              member('op-a', digest('1')),
              member('op-a', digest('2')),
            ],
          }),
        ),
      'feature-op/duplicate-member-op-id',
      'command.members[1].opId',
    );
  });

  it('rejects a member opId that collides with the group command opId', () => {
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({
            opId: 'group-command-1',
            members: [member('group-command-1', digest('1'))],
          }),
        ),
      'feature-op/invalid-member',
      'command.members[0].opId',
    );
  });

  it('rejects empty or missing member lists', () => {
    expectCode(
      () => parseFeatureOpGroupCommandV1(groupCommand({ members: [] })),
      'feature-op/invalid-member',
      'command.members',
    );
    const { members: _omitted, ...withoutMembers } = groupCommand();
    void _omitted;
    expectCode(
      () => parseFeatureOpGroupCommandV1(withoutMembers),
      'feature-op/invalid-member',
      'command.members',
    );
  });

  it('rejects a group digest when any member expected digest is undefined', () => {
    const composed = manualGroupDigest([
      { opId: 'op-a', planDigest: digest('1') },
      { opId: 'op-b', planDigest: digest('2') },
    ]);
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({
            members: [member('op-a', digest('1')), member('op-b')],
            expectedGroupPlanDigest: composed,
          }),
        ),
      'feature-op/invalid-command',
      'command.members[1].expectedPlanDigest',
    );
  });

  it('rejects a mismatched or mis-ordered group digest', () => {
    const composed = manualGroupDigest([
      { opId: 'op-a', planDigest: digest('1') },
      { opId: 'op-b', planDigest: digest('2') },
    ]);
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({ expectedGroupPlanDigest: digest('9') }),
        ),
      'feature-op/digest-mismatch',
      'command.expectedGroupPlanDigest',
    );
    // Reversing member order changes the canonical composition.
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({
            members: [
              member('op-b', digest('2')),
              member('op-a', digest('1')),
            ],
            expectedGroupPlanDigest: composed,
          }),
        ),
      'feature-op/digest-mismatch',
      'command.expectedGroupPlanDigest',
    );
  });

  it('rejects unknown keys at group and member level', () => {
    expectCode(
      () => parseFeatureOpGroupCommandV1(groupCommand({ groupId: 'group-1' })),
      'feature-op/invalid-command',
      'command.groupId',
    );
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({ expectedPlanDigest: digest('9') }),
        ),
      'feature-op/invalid-command',
      'command.expectedPlanDigest',
    );
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({
            members: [
              { opId: 'op-a', expectedPlanDigest: digest('1'), base: baseHistory() },
            ],
          }),
        ),
      'feature-op/invalid-member',
      'command.members[0].base',
    );
  });

  it('rejects client authority fields at the group level too', () => {
    for (const key of ['actor', 'baseRevision', 'SourceToken']) {
      expectCode(
        () => parseFeatureOpGroupCommandV1(groupCommand({ [key]: 1 })),
        'feature-op/invalid-command',
        `command.${key}`,
      );
    }
  });

  it('keeps the group clientActor advisory only', () => {
    const parsed = parseFeatureOpGroupCommandV1(
      groupCommand({ clientActor: { userId: 'user-a' } }),
    );
    expect(parsed.clientActor).toEqual({ userId: 'user-a' });
    expectCode(
      () =>
        parseFeatureOpGroupCommandV1(
          groupCommand({ clientActor: { userId: 'user-a', role: 'admin' } }),
        ),
      'feature-op/invalid-command',
      'command.clientActor.role',
    );
  });

  it('returns zero partial results from the result-oriented wrapper', () => {
    const good = validateFeatureOpGroupCommandV1(groupCommand());
    expect(good).toMatchObject({ ok: true, code: null });
    expect(good.command).toBeDefined();
    expect(isFeatureOpGroupCommandV1(good.command)).toBe(true);

    const bad = validateFeatureOpGroupCommandV1(
      groupCommand({ members: [] }),
    );
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('feature-op/invalid-member');
    expect(bad.command).toBeUndefined();
    expect(bad.diagnostics).toHaveLength(1);
    expect(bad.diagnostics[0]).toMatchObject({
      code: 'feature-op/invalid-member',
      path: 'command.members',
    });
  });

  it('never mutates a frozen group input and copies nested objects', () => {
    const input = deepFreeze(groupCommand());
    const parsed = parseFeatureOpGroupCommandV1(input);
    expect(parsed).toEqual(input);
    expect(parsed).not.toBe(input);
    expect(parsed.members).not.toBe(input.members);
    expect(parsed.members[0]).not.toBe(
      (input.members as readonly unknown[])[0],
    );
  });
});

// ---------------------------------------------------------------------------
// Canonical group-plan digest
// ---------------------------------------------------------------------------

describe('computeFeatureOpGroupPlanDigestV1', () => {
  it('matches the documented canonical formula', () => {
    const members: FeatureOpGroupPlanDigestMemberV1[] = [
      { opId: 'op-a', planDigest: digest('1') },
      { opId: 'op-b', planDigest: digest('2') },
    ];
    expect(computeFeatureOpGroupPlanDigestV1(members)).toBe(
      `sha256:${sha256Hex(
        stableStringify({
          schemaVersion: 'feature-op-group-plan/1',
          members: [
            { opId: 'op-a', planDigest: digest('1') },
            { opId: 'op-b', planDigest: digest('2') },
          ],
        }),
      )}`,
    );
    expect(FEATURE_OP_GROUP_PLAN_SCHEMA_VERSION).toBe(
      'feature-op-group-plan/1',
    );
  });

  it('is deterministic and order-sensitive', () => {
    const ab: FeatureOpGroupPlanDigestMemberV1[] = [
      { opId: 'op-a', planDigest: digest('1') },
      { opId: 'op-b', planDigest: digest('2') },
    ];
    const ba = [ab[1], ab[0]];
    expect(computeFeatureOpGroupPlanDigestV1(ab)).toBe(
      computeFeatureOpGroupPlanDigestV1([...ab]),
    );
    expect(computeFeatureOpGroupPlanDigestV1(ab)).not.toBe(
      computeFeatureOpGroupPlanDigestV1(ba),
    );
  });

  it('rejects empty, duplicate, malformed or unknown-key member lists', () => {
    expectCode(
      () => computeFeatureOpGroupPlanDigestV1([]),
      'feature-op/invalid-member',
      'members',
    );
    expectCode(
      () =>
        computeFeatureOpGroupPlanDigestV1([
          { opId: 'op-a', planDigest: digest('1') },
          { opId: 'op-a', planDigest: digest('2') },
        ]),
      'feature-op/duplicate-member-op-id',
      'members[1].opId',
    );
    expectCode(
      () =>
        computeFeatureOpGroupPlanDigestV1([
          { opId: 'op-a', planDigest: 'not-a-digest' },
        ]),
      'feature-op/invalid-digest',
      'members[0].planDigest',
    );
    expectCode(
      () =>
        computeFeatureOpGroupPlanDigestV1([
          { opId: 'op-a', planDigest: digest('1'), extra: true },
        ]),
      'feature-op/invalid-member',
      'members[0].extra',
    );
    expectCode(
      () => computeFeatureOpGroupPlanDigestV1('members'),
      'feature-op/invalid-member',
      'members',
    );
  });

  it('does not mutate a frozen member list', () => {
    const members = deepFreeze([
      { opId: 'op-a', planDigest: digest('1') },
    ] as FeatureOpGroupPlanDigestMemberV1[]);
    expect(computeFeatureOpGroupPlanDigestV1(members)).toBe(
      manualGroupDigest(members),
    );
  });
});

// ---------------------------------------------------------------------------
// Vocabulary / purity
// ---------------------------------------------------------------------------

describe('feature-op command slice boundaries', () => {
  it('publishes a frozen internal code list', () => {
    expect(Object.isFrozen(FEATURE_OP_COMMAND_ISSUE_CODES)).toBe(true);
    for (const code of [
      'feature-op/unknown-version',
      'feature-op/invalid-command',
      'feature-op/invalid-base',
      'feature-op/invalid-member',
      'feature-op/duplicate-member-op-id',
      'feature-op/invalid-digest',
      'feature-op/digest-mismatch',
    ]) {
      expect(FEATURE_OP_COMMAND_ISSUE_CODES).toContain(code);
    }
  });

  it('accepts canonical parsed commands as fresh, re-parseable values', () => {
    const single: FeatureOpCommandV1 = parseFeatureOpCommandV1(singleCommand());
    const group: FeatureOpGroupCommandV1 = parseFeatureOpGroupCommandV1(
      groupCommand(),
    );
    expect(parseFeatureOpCommandV1(single)).toEqual(single);
    expect(parseFeatureOpGroupCommandV1(group)).toEqual(group);
    expect(isFeatureOpCommandV1(group)).toBe(false);
    expect(isFeatureOpGroupCommandV1(single)).toBe(false);
  });
});

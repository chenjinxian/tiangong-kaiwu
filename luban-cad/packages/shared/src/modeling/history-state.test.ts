/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-04 history-state schema tests. Pure unit/contract tests only: no RPC,
 * backend, BIS, iModel, executor, kernel, persistence, clock or randomness.
 * They prove the internal suppression/fault/pending transition slice and never
 * claim execution, persistence, dirty-closure propagation, last-healthy
 * display, Final/paused behavior, Onshape 1:1 or a release.
 * AIRR-P1A-SUPPRESSION-FAULT is still Draft/Pending; D-R5/D-R6 remain open.
 */

import { describe, expect, it } from 'vitest';
import {
  type HistoryRow,
  type HistoryRowFaultState,
  type HistoryRowInputRef,
  type HistoryRowStatus,
  type OutputRef,
  type RowId,
} from './history-contract.js';
import {
  HISTORY_STATE_FAULT_CAUSES,
  HISTORY_STATE_ISSUE_CODES,
  HISTORY_STATE_SCHEMA_VERSION,
  HistoryStateError,
  planClearHistoryRowFault,
  planClearHistoryRowPending,
  planSetHistoryRowFault,
  planSetHistoryRowPending,
  planSuppressHistoryRow,
  planUnsuppressHistoryRow,
} from './history-state.js';
import type { FeatureInstanceId } from './identity.js';
import { type OutputRevision, parseOutputRevision } from './output-revision.js';
import type { UnpinnedRefScope } from './unpinned-identity.js';

const fid = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const rid = (value: string): RowId => value as RowId;
const rev = (value: number): OutputRevision => parseOutputRevision(value);

function scope(): UnpinnedRefScope {
  return { documentRef: { documentToken: 'doc-token-1' as never } };
}

function outputRef(
  featureId: string,
  overrides: Partial<OutputRef> = {},
): OutputRef {
  return {
    scope: scope(),
    featureId: fid(featureId),
    portId: 'body',
    outputRevision: rev(3),
    kind: 'solid',
    ...overrides,
  };
}

function faultState(
  overrides: Partial<HistoryRowFaultState> = {},
): HistoryRowFaultState {
  return {
    code: 'executor/fault',
    cause: 'evaluation',
    failedRevision: rev(3),
    diagnostics: [{ code: 'executor/fault', message: 'failed' }],
    releaseBlocked: true,
    ...overrides,
  };
}

function validityFor(status: HistoryRowStatus): 'valid' | 'stale' | 'suppressed' | 'faulted' | 'rollback-clipped' {
  if (status === 'active') return 'valid';
  if (status === 'pending') return 'stale';
  return status;
}

function row(
  rowId: string,
  historyPosition: number,
  overrides: Partial<HistoryRow> = {},
): HistoryRow {
  return {
    rowId: rid(rowId),
    historyPosition,
    rowKind: 'variable',
    status: 'active',
    inputs: [],
    outputs: [],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

function featureRow(
  rowId: string,
  historyPosition: number,
  featureId: string,
  overrides: Partial<HistoryRow> = {},
): HistoryRow {
  const status = overrides.status ?? 'active';
  return row(rowId, historyPosition, {
    rowKind: 'feature',
    status,
    featureInstanceId: fid(featureId),
    definition: {
      interfaceId: 'luban.extrude',
      version: { paramsVersion: 1, definitionVersion: 1 },
    },
    outputs: [
      {
        portId: 'body',
        output: outputRef(featureId),
        validity: validityFor(status),
      },
    ],
    ...overrides,
  });
}

function inputOf(
  sourceRowId: string,
  overrides: Partial<HistoryRowInputRef> = {},
): HistoryRowInputRef {
  return {
    inputId: 'body',
    sourceRowId: rid(sourceRowId),
    portId: 'body',
    expectedOutputRevision: rev(3),
    expectedKind: 'solid',
    ...overrides,
  };
}

/** Producer row-1 -> row-2 -> row-3, plus independent row-4. */
function chain(): HistoryRow[] {
  return [
    featureRow('row-1', 1, 'fi_1'),
    featureRow('row-2', 2, 'fi_2', { inputs: [inputOf('row-1')] }),
    featureRow('row-3', 3, 'fi_3', { inputs: [inputOf('row-2')] }),
    featureRow('row-4', 4, 'fi_4'),
  ];
}

/** Two suppressed sources, a cascade consumer, and an independent user row. */
function dualSourceTree(): HistoryRow[] {
  return [
    featureRow('row-a', 1, 'fi_a', {
      status: 'suppressed',
      suppression: { cause: 'user' },
    }),
    featureRow('row-b', 2, 'fi_b', {
      status: 'suppressed',
      suppression: { cause: 'user' },
    }),
    featureRow('row-c', 3, 'fi_c', {
      status: 'suppressed',
      suppression: { cause: 'cascade', causedByRowId: rid('row-b') },
      inputs: [
        inputOf('row-a'),
        inputOf('row-b', { inputId: 'body-2' }),
      ],
    }),
    featureRow('row-d', 4, 'fi_d', {
      status: 'suppressed',
      suppression: { cause: 'user' },
    }),
  ];
}

/** Independent active row-1, pending row-2, active row-3. */
function pendingTree(): HistoryRow[] {
  return [
    featureRow('row-1', 1, 'fi_1'),
    featureRow('row-2', 2, 'fi_2', {
      status: 'pending',
      pending: { sinceRevision: rev(2) },
    }),
    featureRow('row-3', 3, 'fi_3'),
  ];
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) deepFreeze(record[key]);
    Object.freeze(value);
  }
  return value;
}

function rowIn(
  result: { rows: HistoryRow[] },
  rowId: string,
): HistoryRow {
  const found = result.rows.find((entry) => entry.rowId === rid(rowId));
  if (found === undefined) throw new Error(`row ${rowId} missing`);
  return found;
}

function expectStateCode(
  fn: () => { ok: boolean; code: string | null },
  code: string,
): { ok: boolean; code: string | null; rows?: HistoryRow[] } {
  const result = fn();
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
  return result;
}

function expectNoTransitionPayload(result: {
  ok: boolean;
  diagnostics: unknown[];
  changedRowIds?: unknown;
  cascadeAddedRowIds?: unknown;
  cascadeClearedRowIds?: unknown;
  dirtyRowIds?: unknown;
  effectiveStatus?: unknown;
}): void {
  expect(result.ok).toBe(false);
  expect(result.diagnostics).toHaveLength(1);
  expect(result.changedRowIds).toBeUndefined();
  expect(result.cascadeAddedRowIds).toBeUndefined();
  expect(result.cascadeClearedRowIds).toBeUndefined();
  expect(result.dirtyRowIds).toBeUndefined();
  expect(result.effectiveStatus).toBeUndefined();
}

describe('S2-04 history-state vocabulary', () => {
  it('publishes one versioned, additive internal slice with a stable code family', () => {
    expect(HISTORY_STATE_SCHEMA_VERSION).toBe('map-history-state/1');
    expect(HISTORY_STATE_FAULT_CAUSES).toEqual([
      'reference',
      'evaluation',
      'writeback',
      'upstream-blocked',
    ]);
    expect(HISTORY_STATE_ISSUE_CODES).toEqual([
      'history-state/unknown-row',
      'history-state/invalid-request',
      'history-state/invalid-reason',
      'history-state/invalid-fault',
      'history-state/invalid-pending',
      'history-state/invalid-dirty-row',
      'history-state/duplicate-dirty-row',
      'history-state/dirty-row-not-pending',
      'history-state/dirty-row-in-use',
      'history-state/no-user-suppression',
      'history-state/not-faulted',
      'history-state/not-pending',
      'history-state/fault-pending-conflict',
      'history-state/suppressed-target',
      'history-state/rollback-clipped-target',
    ]);
    expect(
      new HistoryStateError('history-state/unknown-row', 'rowId'),
    ).toBeInstanceOf(Error);
  });
});

describe('suppression plans', () => {
  it('suppresses a leaf as user state without changing identity, order or output revision', () => {
    const base = chain();
    const result = planSuppressHistoryRow(base, rid('row-4'), { reason: 'user-hide' });
    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.diagnostics).toEqual([]);
    expect(result.effectiveStatus).toBe('suppressed');
    expect(result.changedRowIds).toEqual([rid('row-4')]);
    expect(result.userSuppressedRowIds).toEqual([rid('row-4')]);
    expect(result.suppressedRowIds).toEqual([rid('row-4')]);
    expect(result.cascadeAddedRowIds).toEqual([]);

    const target = rowIn(result, 'row-4');
    expect(target.status).toBe('suppressed');
    expect(target.suppression).toEqual({ cause: 'user', reason: 'user-hide' });
    expect(target.outputs[0].validity).toBe('suppressed');
    // Identity, position, output identity and revision stay put.
    expect(target.rowId).toBe(rid('row-4'));
    expect(target.historyPosition).toBe(4);
    expect(target.featureInstanceId).toBe('fi_4');
    expect(target.outputs[0].portId).toBe('body');
    expect(target.outputs[0].output.outputRevision).toBe(3);
    expect(result.order).toEqual([
      rid('row-1'),
      rid('row-2'),
      rid('row-3'),
      rid('row-4'),
    ]);
    // Independent rows keep their current valid output.
    expect(rowIn(result, 'row-1').status).toBe('active');
    expect(rowIn(result, 'row-1').outputs[0].validity).toBe('valid');
  });

  it('cascades only through declared consumer edges with deterministic causes', () => {
    const result = planSuppressHistoryRow(chain(), rid('row-1'));
    expect(result.ok).toBe(true);
    expect(result.suppressedRowIds).toEqual([
      rid('row-1'),
      rid('row-2'),
      rid('row-3'),
    ]);
    expect(result.cascadeAddedRowIds).toEqual([rid('row-2'), rid('row-3')]);
    expect(result.changedRowIds).toEqual([
      rid('row-1'),
      rid('row-2'),
      rid('row-3'),
    ]);
    expect(rowIn(result, 'row-1').suppression).toEqual({ cause: 'user' });
    expect(rowIn(result, 'row-2').suppression).toEqual({
      cause: 'cascade',
      causedByRowId: rid('row-1'),
    });
    expect(rowIn(result, 'row-3').suppression).toEqual({
      cause: 'cascade',
      causedByRowId: rid('row-2'),
    });
    expect(rowIn(result, 'row-2').outputs[0].validity).toBe('suppressed');
    expect(rowIn(result, 'row-3').outputs[0].validity).toBe('suppressed');
    // The independent branch is not touched.
    expect(rowIn(result, 'row-4').status).toBe('active');
    expect(rowIn(result, 'row-4').suppression).toBeNull();
  });

  it('is idempotent for an identical user suppression and refreshes a changed reason', () => {
    const base = chain();
    const first = planSuppressHistoryRow(base, rid('row-4'), { reason: 'r1' });
    expect(first.ok).toBe(true);
    const same = planSuppressHistoryRow(first.rows, rid('row-4'), { reason: 'r1' });
    expect(same.ok).toBe(true);
    expect(same.changedRowIds).toEqual([]);
    expect(same.effectiveStatus).toBe('suppressed');

    const changed = planSuppressHistoryRow(first.rows, rid('row-4'), {
      reason: 'r2',
    });
    expect(changed.ok).toBe(true);
    expect(changed.changedRowIds).toEqual([rid('row-4')]);
    expect(rowIn(changed, 'row-4').suppression).toEqual({
      cause: 'user',
      reason: 'r2',
    });
  });

  it('upgrades a cascade suppression to user and never overwrites user intent on resume', () => {
    const suppressed = planSuppressHistoryRow(chain(), rid('row-1'));
    expect(suppressed.ok).toBe(true);
    expect(rowIn(suppressed, 'row-2').suppression).toEqual({
      cause: 'cascade',
      causedByRowId: rid('row-1'),
    });

    const upgraded = planSuppressHistoryRow(suppressed.rows, rid('row-2'), {
      reason: 'manual',
    });
    expect(upgraded.ok).toBe(true);
    expect(rowIn(upgraded, 'row-2').suppression).toEqual({
      cause: 'user',
      reason: 'manual',
    });

    const resumed = planUnsuppressHistoryRow(upgraded.rows, rid('row-1'));
    expect(resumed.ok).toBe(true);
    expect(resumed.effectiveStatus).toBe('active');
    expect(rowIn(resumed, 'row-1').status).toBe('active');
    // User suppression on row-2 survives the resume.
    expect(rowIn(resumed, 'row-2').suppression).toEqual({
      cause: 'user',
      reason: 'manual',
    });
    // row-3 remains cascade-suppressed through row-2, now with row-2 as cause.
    expect(rowIn(resumed, 'row-3').suppression).toEqual({
      cause: 'cascade',
      causedByRowId: rid('row-2'),
    });

    const resumedConsumer = planUnsuppressHistoryRow(resumed.rows, rid('row-2'));
    expect(resumedConsumer.ok).toBe(true);
    expect(resumedConsumer.cascadeClearedRowIds).toEqual([rid('row-3')]);
    expect(rowIn(resumedConsumer, 'row-3').status).toBe('active');
    expect(rowIn(resumedConsumer, 'row-3').suppression).toBeNull();
    expect(rowIn(resumedConsumer, 'row-3').outputs[0].validity).toBe('valid');
  });

  it('recomputes cascade causes deterministically by history position', () => {
    const base = dualSourceTree();
    // Unsuppressing an unrelated row still resumes the whole cascade closure:
    // row-c's cause moves from row-b to the earlier suppressed row-a.
    const recomputed = planUnsuppressHistoryRow(base, rid('row-d'));
    expect(recomputed.ok).toBe(true);
    expect(rowIn(recomputed, 'row-c').suppression).toEqual({
      cause: 'cascade',
      causedByRowId: rid('row-a'),
    });

    const afterA = planUnsuppressHistoryRow(recomputed.rows, rid('row-a'));
    expect(afterA.ok).toBe(true);
    expect(rowIn(afterA, 'row-c').suppression).toEqual({
      cause: 'cascade',
      causedByRowId: rid('row-b'),
    });

    const afterB = planUnsuppressHistoryRow(afterA.rows, rid('row-b'));
    expect(afterB.ok).toBe(true);
    expect(afterB.cascadeClearedRowIds).toEqual([rid('row-c')]);
    expect(rowIn(afterB, 'row-c').status).toBe('active');
    expect(rowIn(afterB, 'row-c').outputs[0].validity).toBe('valid');
  });

  it('fails closed for cascade-only unsuppress, unknown rows and positional ids', () => {
    const suppressed = planSuppressHistoryRow(chain(), rid('row-1'));
    expect(suppressed.ok).toBe(true);

    const cascade = expectStateCode(
      () => planUnsuppressHistoryRow(suppressed.rows, rid('row-2')),
      'history-state/no-user-suppression',
    );
    expectNoTransitionPayload(cascade as never);

    expectStateCode(
      () => planUnsuppressHistoryRow(chain(), rid('row-missing')),
      'history-state/unknown-row',
    );
    expectStateCode(
      () => planSuppressHistoryRow(chain(), rid('42')),
      'history-state/invalid-request',
    );
  });

  it('treats a rollback-clipped row as non-executable and keeps clipping outermost', () => {
    const base = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'rollback-clipped',
        rollback: { clipped: true, cursorRevision: rev(3) },
      }),
    ];
    const suppressed = planSuppressHistoryRow(base, rid('row-1'));
    expect(suppressed.ok).toBe(true);
    expect(suppressed.effectiveStatus).toBe('rollback-clipped');
    expect(rowIn(suppressed, 'row-1').suppression).toEqual({ cause: 'user' });
    expect(rowIn(suppressed, 'row-1').outputs[0].validity).toBe(
      'rollback-clipped',
    );

    const resumed = planUnsuppressHistoryRow(suppressed.rows, rid('row-1'));
    expect(resumed.ok).toBe(true);
    expect(resumed.effectiveStatus).toBe('rollback-clipped');
    expect(rowIn(resumed, 'row-1').suppression).toBeNull();
    expect(rowIn(resumed, 'row-1').outputs[0].validity).toBe(
      'rollback-clipped',
    );
  });

  it('fails closed for deferred row kinds and invalid options', () => {
    const deferred = [
      row('row-mc', 1, {
        rowKind: 'mateConnector',
        featureInstanceId: fid('fi_mc'),
      }),
    ];
    expectStateCode(
      () => planSuppressHistoryRow(deferred, rid('row-mc')),
      'history-schema/unsupported-row-kind',
    );
    expectStateCode(
      () => planSuppressHistoryRow(chain(), rid('row-4'), { reason: '' }),
      'history-state/invalid-reason',
    );
    expectStateCode(
      () => planSuppressHistoryRow(chain(), rid('row-4'), { cause: 'user' }),
      'history-state/invalid-request',
    );
    expectStateCode(
      () => planSuppressHistoryRow(chain(), rid('row-4'), null),
      'history-state/invalid-request',
    );
  });

  it('rejects suppression that would break a pending dirty reference', () => {
    const base = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'pending',
        pending: { sinceRevision: rev(2), dirtyRowIds: [rid('row-2')] },
      }),
      featureRow('row-2', 2, 'fi_2', {
        status: 'pending',
        pending: { sinceRevision: rev(2) },
      }),
    ];
    const result = expectStateCode(
      () => planSuppressHistoryRow(base, rid('row-2')),
      'history-state/dirty-row-in-use',
    );
    expectNoTransitionPayload(result as never);
    expect((result as { rows: HistoryRow[] }).rows).toEqual(base);
  });

  it('is order-independent and never mutates frozen input', () => {
    const base = deepFreeze(chain());
    const before = JSON.stringify(base);
    const reversed = [...base].reverse();

    const first = planSuppressHistoryRow(base, rid('row-1'));
    const second = planSuppressHistoryRow(reversed, rid('row-1'));
    expect(first.ok && second.ok).toBe(true);
    expect(second.order).toEqual(first.order);
    expect(second.rows).toEqual(first.rows);
    expect(JSON.stringify(base)).toBe(before);

    const resumed = planUnsuppressHistoryRow(first.rows, rid('row-1'));
    expect(resumed.ok).toBe(true);
    expect(JSON.stringify(base)).toBe(before);
  });
});

describe('fault plans', () => {
  it('sets a fault on a leaf and stops exposing a valid output', () => {
    const base = chain();
    const spec = {
      code: 'executor/evaluation-failed',
      cause: 'evaluation',
      failedRevision: 4,
      diagnostics: [
        { code: 'executor/evaluation-failed', severity: 'error', message: 'boom' },
      ],
      lastHealthyOutputRevision: 2,
    };
    const result = planSetHistoryRowFault(base, rid('row-4'), spec);
    expect(result.ok).toBe(true);
    expect(result.effectiveStatus).toBe('faulted');
    expect(result.changedRowIds).toEqual([rid('row-4')]);
    expect(result.faultedRowIds).toEqual([rid('row-4')]);
    expect(result.pendingRowIds).toEqual([]);

    const target = rowIn(result, 'row-4');
    expect(target.status).toBe('faulted');
    expect(target.fault).toEqual({
      code: 'executor/evaluation-failed',
      cause: 'evaluation',
      failedRevision: 4,
      diagnostics: [
        { code: 'executor/evaluation-failed', severity: 'error', message: 'boom' },
      ],
      releaseBlocked: true,
      lastHealthyOutputRevision: 2,
    });
    expect(target.outputs[0].validity).toBe('faulted');
    // Identity/position/revision unchanged.
    expect(target.historyPosition).toBe(4);
    expect(target.featureInstanceId).toBe('fi_4');
    expect(target.outputs[0].output.outputRevision).toBe(3);
  });

  it('allows a retry to replace an existing fault deterministically', () => {
    const faulted = planSetHistoryRowFault(chain(), rid('row-4'), {
      code: 'executor/fault',
      cause: 'evaluation',
      failedRevision: 3,
      diagnostics: [{ code: 'executor/fault' }],
    });
    expect(faulted.ok).toBe(true);

    const retry = planSetHistoryRowFault(faulted.rows, rid('row-4'), {
      code: 'executor/fault',
      cause: 'evaluation',
      failedRevision: 4,
      diagnostics: [{ code: 'executor/fault', message: 'again' }],
    });
    expect(retry.ok).toBe(true);
    expect(retry.changedRowIds).toEqual([rid('row-4')]);
    expect(rowIn(retry, 'row-4').fault?.failedRevision).toBe(4);
  });

  it('rejects fault on pending, suppressed and rollback-clipped rows', () => {
    const pending = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'pending',
        pending: { sinceRevision: rev(2) },
      }),
    ];
    expectStateCode(
      () => planSetHistoryRowFault(pending, rid('row-1'), {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: 3,
        diagnostics: [],
      }),
      'history-state/fault-pending-conflict',
    );

    const suppressed = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'suppressed',
        suppression: { cause: 'user' },
      }),
    ];
    expectStateCode(
      () => planSetHistoryRowFault(suppressed, rid('row-1'), {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: 3,
        diagnostics: [],
      }),
      'history-state/suppressed-target',
    );

    const clipped = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'rollback-clipped',
        rollback: { clipped: true, cursorRevision: rev(3) },
      }),
    ];
    expectStateCode(
      () => planSetHistoryRowFault(clipped, rid('row-1'), {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: 3,
        diagnostics: [],
      }),
      'history-state/rollback-clipped-target',
    );
  });

  it('fails closed instead of leaving an active consumer of a faulted row', () => {
    const base = deepFreeze(chain());
    const result = expectStateCode(
      () => planSetHistoryRowFault(base, rid('row-1'), {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: 3,
        diagnostics: [],
      }),
      'history/source-not-active',
    );
    expectNoTransitionPayload(result as never);
    // Zero partial result: the original tree comes back.
    expect((result as { rows: HistoryRow[] }).rows).toEqual(base);

    expectStateCode(
      () => planSetHistoryRowFault(chain(), rid('row-missing'), {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: 3,
        diagnostics: [],
      }),
      'history-state/unknown-row',
    );
  });

  it('rejects malformed fault specs with zero partial result', () => {
    const base = deepFreeze(chain());
    const sparseDiagnostics: unknown[] = [];
    sparseDiagnostics.length = 1;
    const cases: Array<[unknown, string]> = [
      [{}, 'history-state/invalid-fault'],
      [
        { code: 'x', cause: 'bogus', failedRevision: 3, diagnostics: [] },
        'history-state/invalid-fault',
      ],
      [
        { code: 'x', cause: 'evaluation', failedRevision: 0, diagnostics: [] },
        'history-state/invalid-fault',
      ],
      [
        { code: 'x', cause: 'evaluation', failedRevision: '3', diagnostics: [] },
        'history-state/invalid-fault',
      ],
      [
        {
          code: 'x',
          cause: 'evaluation',
          failedRevision: 3,
          diagnostics: [],
          releaseBlocked: false,
        },
        'history-state/invalid-fault',
      ],
      [
        {
          code: 'x',
          cause: 'evaluation',
          failedRevision: 3,
          diagnostics: [],
          lastHealthyOutputRevision: 3,
        },
        'history-state/invalid-fault',
      ],
      [
        { code: 'x', cause: 'evaluation', failedRevision: 3, diagnostics: 'x' },
        'history-state/invalid-fault',
      ],
      [
        {
          code: 'x',
          cause: 'evaluation',
          failedRevision: 3,
          diagnostics: sparseDiagnostics,
        },
        'history-state/invalid-fault',
      ],
      [
        {
          code: 'x',
          cause: 'evaluation',
          failedRevision: 3,
          diagnostics: [],
          extra: true,
        },
        'history-state/invalid-fault',
      ],
    ];
    for (const [spec, code] of cases) {
      const result = expectStateCode(
        () => planSetHistoryRowFault(base, rid('row-4'), spec),
        code,
      );
      expectNoTransitionPayload(result as never);
      expect((result as { rows: HistoryRow[] }).rows).toEqual(base);
    }
    expect(JSON.stringify(base)).toBe(JSON.stringify(chain()));
  });

  it('clears a fault without promoting the last output to current', () => {
    const faulted = planSetHistoryRowFault(chain(), rid('row-4'), {
      code: 'executor/fault',
      cause: 'evaluation',
      failedRevision: 4,
      diagnostics: [{ code: 'executor/fault' }],
      lastHealthyOutputRevision: 2,
    });
    expect(faulted.ok).toBe(true);

    const cleared = planClearHistoryRowFault(faulted.rows, rid('row-4'));
    expect(cleared.ok).toBe(true);
    expect(cleared.effectiveStatus).toBe('active');
    expect(cleared.faultedRowIds).toEqual([]);
    const target = rowIn(cleared, 'row-4');
    expect(target.status).toBe('active');
    expect(target.fault).toBeUndefined();
    expect(target.outputs[0].validity).toBe('stale');
    expect(target.outputs[0].output.outputRevision).toBe(3);

    expectStateCode(
      () => planClearHistoryRowFault(cleared.rows, rid('row-4')),
      'history-state/not-faulted',
    );
  });

  it('clears an inner fault under suppression while keeping suppression outermost', () => {
    const base = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'suppressed',
        suppression: { cause: 'user' },
        fault: faultState(),
      }),
    ];
    const cleared = planClearHistoryRowFault(base, rid('row-1'));
    expect(cleared.ok).toBe(true);
    expect(cleared.effectiveStatus).toBe('suppressed');
    expect(rowIn(cleared, 'row-1').fault).toBeUndefined();
    expect(rowIn(cleared, 'row-1').suppression).toEqual({ cause: 'user' });
    expect(rowIn(cleared, 'row-1').outputs[0].validity).toBe('suppressed');
  });

  it('resumes a suppressed faulted row as faulted, then clears to stale', () => {
    const suppressedFault = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'suppressed',
        suppression: { cause: 'user' },
        fault: faultState(),
      }),
    ];
    const resumed = planUnsuppressHistoryRow(suppressedFault, rid('row-1'));
    expect(resumed.ok).toBe(true);
    expect(resumed.effectiveStatus).toBe('faulted');
    expect(rowIn(resumed, 'row-1').outputs[0].validity).toBe('faulted');

    const cleared = planClearHistoryRowFault(resumed.rows, rid('row-1'));
    expect(cleared.ok).toBe(true);
    expect(cleared.effectiveStatus).toBe('active');
    expect(rowIn(cleared, 'row-1').outputs[0].validity).toBe('stale');
  });

  it('rejects resume that would expose a faulted+pending combination', () => {
    const base = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'suppressed',
        suppression: { cause: 'user' },
        fault: faultState(),
        pending: { sinceRevision: rev(2) },
      }),
    ];
    const result = expectStateCode(
      () => planUnsuppressHistoryRow(base, rid('row-1')),
      'history-state/fault-pending-conflict',
    );
    expectNoTransitionPayload(result as never);
    expect((result as { rows: HistoryRow[] }).rows).toEqual(base);
  });
});

describe('pending/dirty plans', () => {
  it('marks a row pending with a normalized, deterministic dirty list', () => {
    const base = pendingTree();
    const result = planSetHistoryRowPending(base, rid('row-1'), {
      sinceRevision: 3,
      reason: 'rebuild',
      dirtyRowIds: ['row-2', 'row-1'],
    });
    expect(result.ok).toBe(true);
    expect(result.effectiveStatus).toBe('pending');
    expect(result.pendingRowIds).toEqual([rid('row-1'), rid('row-2')]);
    expect(result.dirtyRowIds).toEqual([rid('row-1'), rid('row-2')]);
    const target = rowIn(result, 'row-1');
    expect(target.status).toBe('pending');
    expect(target.pending).toEqual({
      sinceRevision: 3,
      reason: 'rebuild',
      dirtyRowIds: [rid('row-1'), rid('row-2')],
    });
    expect(target.outputs[0].validity).toBe('stale');
    // Untouched active and pending rows keep their state.
    expect(rowIn(result, 'row-3').status).toBe('active');
    expect(rowIn(result, 'row-2').pending?.dirtyRowIds).toBeUndefined();
  });

  it('is insensitive to dirty-list input order', () => {
    const base = pendingTree();
    const forward = planSetHistoryRowPending(base, rid('row-1'), {
      sinceRevision: 3,
      dirtyRowIds: ['row-1', 'row-2'],
    });
    const reversed = planSetHistoryRowPending(base, rid('row-1'), {
      sinceRevision: 3,
      dirtyRowIds: ['row-2', 'row-1'],
    });
    expect(forward.ok && reversed.ok).toBe(true);
    expect(reversed.rows).toEqual(forward.rows);
    expect(reversed.dirtyRowIds).toEqual(forward.dirtyRowIds);
  });

  it('rejects unknown, duplicate, invalid and non-pending dirty rows', () => {
    const base = deepFreeze(pendingTree());
    const cases: Array<[string[], string]> = [
      [['row-missing'], 'history-state/unknown-row'],
      [['row-2', 'row-2'], 'history-state/duplicate-dirty-row'],
      [['42'], 'history-state/invalid-dirty-row'],
      [['__proto__'], 'history-state/invalid-dirty-row'],
      [['row-3'], 'history-state/dirty-row-not-pending'],
    ];
    for (const [dirtyRowIds, code] of cases) {
      const result = expectStateCode(
        () => planSetHistoryRowPending(base, rid('row-1'), {
          sinceRevision: 3,
          dirtyRowIds,
        }),
        code,
      );
      expectNoTransitionPayload(result as never);
      expect((result as { rows: HistoryRow[] }).rows).toEqual(base);
    }
    expect(JSON.stringify(base)).toBe(JSON.stringify(pendingTree()));
  });

  it('rejects pending on faulted, suppressed and rollback-clipped rows', () => {
    const faulted = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'faulted',
        fault: faultState(),
      }),
    ];
    expectStateCode(
      () => planSetHistoryRowPending(faulted, rid('row-1'), {
        sinceRevision: 3,
      }),
      'history-state/fault-pending-conflict',
    );

    const suppressed = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'suppressed',
        suppression: { cause: 'user' },
      }),
    ];
    expectStateCode(
      () => planSetHistoryRowPending(suppressed, rid('row-1'), {
        sinceRevision: 3,
      }),
      'history-state/suppressed-target',
    );

    const clipped = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'rollback-clipped',
        rollback: { clipped: true, cursorRevision: rev(3) },
      }),
    ];
    expectStateCode(
      () => planSetHistoryRowPending(clipped, rid('row-1'), {
        sinceRevision: 3,
      }),
      'history-state/rollback-clipped-target',
    );
  });

  it('fails closed instead of leaving an active consumer of a pending row', () => {
    const base = deepFreeze(chain());
    const result = expectStateCode(
      () => planSetHistoryRowPending(base, rid('row-1'), {
        sinceRevision: 3,
      }),
      'history/source-not-active',
    );
    expectNoTransitionPayload(result as never);
    expect((result as { rows: HistoryRow[] }).rows).toEqual(base);
  });

  it('updates an existing pending spec and clears to a stale active state', () => {
    const base = pendingTree();
    const updated = planSetHistoryRowPending(base, rid('row-2'), {
      sinceRevision: 4,
      reason: 'second-build',
    });
    expect(updated.ok).toBe(true);
    expect(updated.changedRowIds).toEqual([rid('row-2')]);
    expect(rowIn(updated, 'row-2').pending).toEqual({
      sinceRevision: 4,
      reason: 'second-build',
    });

    const cleared = planClearHistoryRowPending(updated.rows, rid('row-2'));
    expect(cleared.ok).toBe(true);
    expect(cleared.effectiveStatus).toBe('active');
    expect(cleared.pendingRowIds).toEqual([]);
    expect(rowIn(cleared, 'row-2').pending).toBeUndefined();
    expect(rowIn(cleared, 'row-2').outputs[0].validity).toBe('stale');

    expectStateCode(
      () => planClearHistoryRowPending(cleared.rows, rid('row-2')),
      'history-state/not-pending',
    );
  });

  it('rejects clearing a dirty row that another pending row still references', () => {
    const base = [
      featureRow('row-1', 1, 'fi_1', {
        status: 'pending',
        pending: { sinceRevision: rev(2), dirtyRowIds: [rid('row-2')] },
      }),
      featureRow('row-2', 2, 'fi_2', {
        status: 'pending',
        pending: { sinceRevision: rev(2) },
      }),
    ];
    const result = expectStateCode(
      () => planClearHistoryRowPending(base, rid('row-2')),
      'history-state/dirty-row-in-use',
    );
    expectNoTransitionPayload(result as never);
    expect((result as { rows: HistoryRow[] }).rows).toEqual(base);
  });

  it('rejects malformed pending specs with zero partial result', () => {
    const base = deepFreeze(pendingTree());
    const sparseDirty: unknown[] = [];
    sparseDirty.length = 1;
    const cases: Array<[unknown, string]> = [
      [null, 'history-state/invalid-pending'],
      [{}, 'history-state/invalid-pending'],
      [{ sinceRevision: 0 }, 'history-state/invalid-pending'],
      [{ sinceRevision: '3' }, 'history-state/invalid-pending'],
      [{ sinceRevision: 3, reason: '' }, 'history-state/invalid-reason'],
      [
        { sinceRevision: 3, dirtyRowIds: 'row-2' },
        'history-state/invalid-pending',
      ],
      [
        { sinceRevision: 3, dirtyRowIds: sparseDirty },
        'history-state/invalid-pending',
      ],
    ];
    for (const [spec, code] of cases) {
      const result = expectStateCode(
        () => planSetHistoryRowPending(base, rid('row-1'), spec),
        code,
      );
      expectNoTransitionPayload(result as never);
      expect((result as { rows: HistoryRow[] }).rows).toEqual(base);
    }
    expect(JSON.stringify(base)).toBe(JSON.stringify(pendingTree()));
  });
});

describe('failure/immutability contract', () => {
  it('every rejection returns one path-addressed diagnostic and no transition payload', () => {
    const cases = [
      planSuppressHistoryRow(chain(), rid('row-missing')),
      planUnsuppressHistoryRow(chain(), rid('row-1')),
      planSetHistoryRowFault(chain(), rid('row-1'), {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: 3,
        diagnostics: [],
      }),
      planClearHistoryRowFault(chain(), rid('row-1')),
      planSetHistoryRowPending(chain(), rid('row-1'), { sinceRevision: 3 }),
      planClearHistoryRowPending(chain(), rid('row-1')),
    ];
    for (const result of cases) {
      expect(result.ok).toBe(false);
      expect(result.diagnostics).toHaveLength(1);
      expect(result.diagnostics[0].code).toBe(result.code);
      expect(typeof result.diagnostics[0].path).toBe('string');
      expect(result.diagnostics[0].path?.length).toBeGreaterThan(0);
      expect(result.changedRowIds).toBeUndefined();
      expect(result.cascadeAddedRowIds).toBeUndefined();
      expect(result.cascadeClearedRowIds).toBeUndefined();
      expect(result.dirtyRowIds).toBeUndefined();
      expect(result.effectiveStatus).toBeUndefined();
    }
  });

  it('does not mutate a deeply frozen tree on any success path', () => {
    const base = deepFreeze(chain());
    const before = JSON.stringify(base);

    const suppressed = planSuppressHistoryRow(base, rid('row-1'));
    expect(suppressed.ok).toBe(true);
    const resumed = planUnsuppressHistoryRow(suppressed.rows, rid('row-1'));
    expect(resumed.ok).toBe(true);
    const faulted = planSetHistoryRowFault(base, rid('row-4'), {
      code: 'executor/fault',
      cause: 'evaluation',
      failedRevision: 4,
      diagnostics: [],
      lastHealthyOutputRevision: 2,
    });
    expect(faulted.ok).toBe(true);
    expect(planClearHistoryRowFault(faulted.rows, rid('row-4')).ok).toBe(true);
    const pending = planSetHistoryRowPending(base, rid('row-4'), {
      sinceRevision: 3,
    });
    expect(pending.ok).toBe(true);
    expect(planClearHistoryRowPending(pending.rows, rid('row-4')).ok).toBe(true);

    expect(JSON.stringify(base)).toBe(before);
  });

  it('returns fresh parsed rows, not caller-owned objects', () => {
    const base = deepFreeze(chain());
    const result = planSetHistoryRowPending(base, rid('row-4'), {
      sinceRevision: 3,
    });
    expect(result.ok).toBe(true);
    for (const [index, entry] of result.rows.entries()) {
      expect(entry).not.toBe(base[index]);
      expect(entry.outputs).not.toBe(base[index].outputs);
    }
  });
});

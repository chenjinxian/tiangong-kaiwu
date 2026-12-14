/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-03 history-edit schema tests. Pure unit/contract tests only: no RPC,
 * backend, BIS, iModel, executor, kernel, persistence, clock or randomness.
 * They prove the internal edit-plan slice (insert at position, leaf-only
 * delete, single/contiguous-group reorder, rollback clip position) and never
 * claim history execution, cursor persistence, suppression transitions,
 * Final/paused behavior, Onshape 1:1 or a release. AIRR-P1A-HISTORY-EDIT is
 * still Draft/Pending; D-R5/D-R6 remain open.
 */

import { describe, expect, it } from 'vitest';
import {
  type HistoryRow,
  type HistoryRowInputRef,
  type HistoryRowSuppressionState,
  type OutputRef,
  type RowId,
} from './history-contract.js';
import {
  HISTORY_EDIT_ISSUE_CODES,
  HISTORY_EDIT_SCHEMA_VERSION,
  HistoryEditError,
  planDeleteHistoryRow,
  planHistoryRollbackClip,
  planInsertHistoryRow,
  planReorderHistoryGroup,
  planReorderHistoryRow,
} from './history-edit.js';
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

function row(overrides: Partial<HistoryRow> = {}): HistoryRow {
  return {
    rowId: rid('row-1'),
    historyPosition: 1,
    rowKind: 'feature',
    status: 'active',
    featureInstanceId: fid('lbid_feature_instance_1'),
    definition: {
      interfaceId: 'luban.extrude',
      version: { paramsVersion: 1, definitionVersion: 1 },
    },
    inputs: [],
    outputs: [],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

function rowWithOutput(
  rowId: string,
  historyPosition: number,
  featureId: string,
  overrides: Partial<HistoryRow> = {},
): HistoryRow {
  return row({
    rowId: rid(rowId),
    historyPosition,
    featureInstanceId: fid(featureId),
    outputs: [
      {
        portId: 'body',
        output: outputRef(featureId),
        validity: 'valid',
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

/** Producer row-1 -> consumer row-2, plus independent rows 3 and 4. */
function producerConsumerTree(): HistoryRow[] {
  return [
    rowWithOutput('row-1', 1, 'lbid_fi_1'),
    rowWithOutput('row-2', 2, 'lbid_fi_2', {
      inputs: [inputOf('row-1')],
    }),
    rowWithOutput('row-3', 3, 'lbid_fi_3'),
    rowWithOutput('row-4', 4, 'lbid_fi_4'),
  ];
}

function variableRow(
  rowId: string,
  historyPosition: number,
  overrides: Partial<HistoryRow> = {},
): HistoryRow {
  return row({
    rowId: rid(rowId),
    historyPosition,
    rowKind: 'variable',
    featureInstanceId: undefined,
    definition: undefined,
    ...overrides,
  });
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) deepFreeze(record[key]);
    Object.freeze(value);
  }
  return value;
}

function expectEditCode(fn: () => { ok: boolean; code: string | null }, code: string): void {
  const result = fn();
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
}

describe('S2-03 edit-plan vocabulary', () => {
  it('publishes one versioned, additive internal slice with a stable code family', () => {
    expect(HISTORY_EDIT_SCHEMA_VERSION).toBe('map-history-edit/1');
    expect(HISTORY_EDIT_ISSUE_CODES).toEqual([
      'history-edit/invalid-insert-position',
      'history-edit/delete-row-in-use',
      'history-edit/invalid-reorder-target',
      'history-edit/reorder-group-empty',
      'history-edit/reorder-group-duplicate',
      'history-edit/reorder-group-not-contiguous',
      'history-edit/reorder-crosses-dependency',
      'history-edit/invalid-rollback-cursor',
    ]);
    expect(new HistoryEditError('history-edit/invalid-insert-position', 'position')).toBeInstanceOf(Error);
  });
});

describe('insert plan', () => {
  it('inserts at the requested position, renumbers contiguously and keeps row ids', () => {
    const base = deepFreeze([
      rowWithOutput('row-1', 1, 'lbid_fi_1'),
      rowWithOutput('row-2', 2, 'lbid_fi_2', { inputs: [inputOf('row-1')] }),
    ]);
    const inserted = rowWithOutput('row-new', 99, 'lbid_fi_new');
    const before = JSON.stringify(base);

    const result = planInsertHistoryRow(base, inserted, 2);
    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.diagnostics).toEqual([]);
    expect(result.order).toEqual([rid('row-1'), rid('row-new'), rid('row-2')]);
    expect(result.rows.map((entry) => entry.rowId)).toEqual(result.order);
    expect(result.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3]);
    expect(result.historyPositions['row-new']).toBe(2);
    expect(result.insertedRowIds).toEqual([rid('row-new')]);
    expect(result.rowId).toBe(rid('row-new'));
    expect(result.requestedPosition).toBe(2);
    expect(result.newHistoryPosition).toBe(2);
    // The inserted row's declared position is replaced, not trusted.
    expect(result.rows[1].historyPosition).toBe(2);
    // The caller's tree is never mutated.
    expect(JSON.stringify(base)).toBe(before);
  });

  it('inserts at the start, at the end and into an empty history', () => {
    const base = producerConsumerTree().slice(0, 2);
    const start = planInsertHistoryRow(base, rowWithOutput('row-x', 5, 'lbid_fi_x'), 1);
    expect(start.ok).toBe(true);
    expect(start.order[0]).toBe(rid('row-x'));
    expect(start.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3]);

    const end = planInsertHistoryRow(base, rowWithOutput('row-y', 1, 'lbid_fi_y'), 3);
    expect(end.ok).toBe(true);
    expect(end.order).toEqual([rid('row-1'), rid('row-2'), rid('row-y')]);

    const empty = planInsertHistoryRow([], rowWithOutput('row-only', 7, 'lbid_fi_only'), 1);
    expect(empty.ok).toBe(true);
    expect(empty.order).toEqual([rid('row-only')]);
    expect(empty.rows[0].historyPosition).toBe(1);
  });

  it('rejects a consumer inserted before its producer with zero partial result', () => {
    const base = deepFreeze(producerConsumerTree().slice(0, 2));
    const lateConsumer = rowWithOutput('row-late', 1, 'lbid_fi_late', {
      inputs: [inputOf('row-1')],
    });

    const result = planInsertHistoryRow(base, lateConsumer, 1);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/forward-reference');
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].code).toBe('history/forward-reference');
    expect(typeof result.diagnostics[0].path).toBe('string');
    expect(result.rows).toEqual(base);
    expect(result.insertedRowIds).toBeUndefined();
    expect(result.order).toEqual([]);
  });

  it('rejects duplicate row ids, duplicate feature owners and position-derived ids', () => {
    const base = producerConsumerTree();

    const duplicate = planInsertHistoryRow(
      base,
      rowWithOutput('row-2', 9, 'lbid_fi_other'),
      1,
    );
    expect(duplicate.code).toBe('history/duplicate-row-id');
    expect(duplicate.rows).toEqual(base);

    const duplicateOwner = planInsertHistoryRow(
      base,
      rowWithOutput('row-other', 9, 'lbid_fi_2'),
      1,
    );
    expect(duplicateOwner.code).toBe('history/duplicate-feature-instance-id');
    expect(duplicateOwner.rows).toEqual(base);

    const positional = planInsertHistoryRow(
      base,
      rowWithOutput('42', 9, 'lbid_fi_42'),
      1,
    );
    expect(positional.code).toBe('history/invalid-row-id');
    expect(positional.rows).toEqual(base);
  });

  it('rejects unknown, non-integer and out-of-range insertion positions', () => {
    const base = producerConsumerTree().slice(0, 2);
    for (const position of [0, -1, 1.5, 4, Number.NaN]) {
      expectEditCode(
        () => planInsertHistoryRow(base, rowWithOutput('row-x', 9, 'lbid_fi_x'), position),
        'history-edit/invalid-insert-position',
      );
    }
  });

  it('rejects deferred row kinds through the S2-01 gate', () => {
    const deferred = row({
      rowId: rid('row-mc'),
      historyPosition: 9,
      rowKind: 'mateConnector',
      featureInstanceId: fid('lbid_fi_mc'),
    });
    const result = planInsertHistoryRow(producerConsumerTree(), deferred, 1);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history-schema/unsupported-row-kind');
    expect(result.rows).toHaveLength(4);
  });

  it('is independent of input array order and deterministic', () => {
    const forward = [
      rowWithOutput('row-1', 1, 'lbid_fi_1'),
      rowWithOutput('row-2', 2, 'lbid_fi_2', { inputs: [inputOf('row-1')] }),
    ];
    const reversed = [forward[1], forward[0]];
    const inserted = rowWithOutput('row-new', 4, 'lbid_fi_new');

    const first = planInsertHistoryRow(forward, inserted, 2);
    const second = planInsertHistoryRow(reversed, inserted, 2);
    const again = planInsertHistoryRow(deepFreeze(forward), inserted, 2);
    expect(first.ok && second.ok && again.ok).toBe(true);
    expect(second.order).toEqual(first.order);
    expect(second.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3]);
    expect(again.rows).toEqual(first.rows);
    expect(again.rows[1]).not.toBe(inserted);
  });
});

describe('delete plan', () => {
  it('deletes an unreferenced leaf and compacts positions without changing ids', () => {
    const base = producerConsumerTree();
    const result = planDeleteHistoryRow(base, rid('row-3'));
    expect(result.ok).toBe(true);
    expect(result.deletedRowIds).toEqual([rid('row-3')]);
    expect(result.rowId).toBe(rid('row-3'));
    expect(result.order).toEqual([rid('row-1'), rid('row-2'), rid('row-4')]);
    expect(result.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3]);
    // Producer/consumer identity and order survive compaction.
    expect(result.historyPositions['row-2']).toBe(2);
    expect(result.rows[1].inputs).toEqual([inputOf('row-1')]);
  });

  it('deletes a middle independent leaf and renumbers the rest', () => {
    const base = [
      rowWithOutput('row-1', 1, 'lbid_fi_1'),
      rowWithOutput('row-3', 2, 'lbid_fi_3'),
      rowWithOutput('row-2', 3, 'lbid_fi_2', { inputs: [inputOf('row-1')] }),
    ];
    const result = planDeleteHistoryRow(base, rid('row-3'));
    expect(result.ok).toBe(true);
    expect(result.order).toEqual([rid('row-1'), rid('row-2')]);
    expect(result.rows.map((entry) => entry.historyPosition)).toEqual([1, 2]);
  });

  it('rejects a row with declared input consumers and never cascades', () => {
    const base = deepFreeze(producerConsumerTree());
    const result = planDeleteHistoryRow(base, rid('row-1'));
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history-edit/delete-row-in-use');
    expect(result.diagnostics[0].details).toMatchObject({
      rowId: 'row-1',
      consumers: ['row-2'],
      references: [{ rowId: 'row-2', kind: 'input' }],
    });
    // Zero partial result: the full original tree comes back.
    expect(result.rows).toEqual(base);
    expect(result.deletedRowIds).toBeUndefined();
  });

  it('rejects a cascade-suppression cause row and a pending dirty-row reference', () => {
    const cascadeTree = [
      variableRow('row-cause', 1, {
        status: 'suppressed',
        suppression: { cause: 'user' } satisfies HistoryRowSuppressionState,
      }),
      variableRow('row-cascade', 2, {
        status: 'suppressed',
        suppression: { cause: 'cascade', causedByRowId: rid('row-cause') },
      }),
    ];
    const cascade = planDeleteHistoryRow(cascadeTree, rid('row-cause'));
    expect(cascade.ok).toBe(false);
    expect(cascade.code).toBe('history-edit/delete-row-in-use');
    expect(cascade.diagnostics[0].details).toMatchObject({
      references: [{ rowId: 'row-cascade', kind: 'cascade-suppression' }],
    });
    // The cascade target itself has no reference and is deletable.
    expect(planDeleteHistoryRow(cascadeTree, rid('row-cascade')).ok).toBe(true);

    const pendingTree = [
      variableRow('row-pa', 1, {
        status: 'pending',
        pending: { sinceRevision: rev(1), dirtyRowIds: [rid('row-pb')] },
      }),
      variableRow('row-pb', 2, {
        status: 'pending',
        pending: { sinceRevision: rev(1) },
      }),
    ];
    const pending = planDeleteHistoryRow(pendingTree, rid('row-pb'));
    expect(pending.ok).toBe(false);
    expect(pending.code).toBe('history-edit/delete-row-in-use');
    expect(pending.diagnostics[0].details).toMatchObject({
      references: [{ rowId: 'row-pa', kind: 'pending-dirty' }],
    });
  });

  it('fails closed for an unknown row and never mutates the input', () => {
    const base = deepFreeze(producerConsumerTree());
    const before = JSON.stringify(base);
    const unknown = planDeleteHistoryRow(base, rid('row-missing'));
    expect(unknown.ok).toBe(false);
    expect(unknown.code).toBe('history/unknown-row');
    expect(unknown.rows).toEqual(base);

    const ok = planDeleteHistoryRow(base, rid('row-4'));
    expect(ok.ok).toBe(true);
    expect(JSON.stringify(base)).toBe(before);
    expect(ok.rows[0]).not.toBe(base[0]);
  });
});

describe('reorder plan', () => {
  it('moves a single independent row and renumbers contiguously', () => {
    const base = producerConsumerTree();
    const result = planReorderHistoryRow(base, rid('row-4'), 1);
    expect(result.ok).toBe(true);
    expect(result.order).toEqual([
      rid('row-4'),
      rid('row-1'),
      rid('row-2'),
      rid('row-3'),
    ]);
    expect(result.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3, 4]);
    expect(result.rowId).toBe(rid('row-4'));
    expect(result.oldHistoryPosition).toBe(4);
    expect(result.newHistoryPosition).toBe(1);
    expect(result.movedRowIds).toEqual([rid('row-4')]);
    // Identity/outputs stay with the row.
    expect(result.rows[0].featureInstanceId).toBe('lbid_fi_4');
    expect(result.rows[0].outputs).toHaveLength(1);
  });

  it('rejects reorders that cross a declared dependency with zero partial result', () => {
    const base = deepFreeze(producerConsumerTree().slice(0, 2));

    const producerBack = planReorderHistoryRow(base, rid('row-1'), 2);
    expect(producerBack.ok).toBe(false);
    expect(producerBack.code).toBe('history-edit/reorder-crosses-dependency');
    expect(producerBack.diagnostics[0].details).toMatchObject({
      rowId: 'row-2',
      inputId: 'body',
      sourceRowId: 'row-1',
    });
    expect(producerBack.rows).toEqual(base);

    const consumerFront = planReorderHistoryRow(base, rid('row-2'), 1);
    expect(consumerFront.code).toBe('history-edit/reorder-crosses-dependency');
    expect(consumerFront.rows).toEqual(base);
  });

  it('rejects moving a cascade-suppressed row before its cause', () => {
    const base = [
      variableRow('row-cause', 1, {
        status: 'suppressed',
        suppression: { cause: 'user' },
      }),
      variableRow('row-cascade', 2, {
        status: 'suppressed',
        suppression: { cause: 'cascade', causedByRowId: rid('row-cause') },
      }),
    ];
    const result = planReorderHistoryRow(base, rid('row-cascade'), 1);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history-edit/reorder-crosses-dependency');
    expect(result.diagnostics[0].details).toMatchObject({
      rowId: 'row-cascade',
      causedByRowId: 'row-cause',
    });
  });

  it('moves a contiguous group preserving its internal order', () => {
    const base = producerConsumerTree();
    const group = planReorderHistoryGroup(base, [rid('row-4'), rid('row-3')], 1);
    expect(group.ok).toBe(true);
    // The requested order is reversed, but the current history order wins.
    expect(group.order).toEqual([
      rid('row-3'),
      rid('row-4'),
      rid('row-1'),
      rid('row-2'),
    ]);
    expect(group.movedRowIds).toEqual([rid('row-3'), rid('row-4')]);
    expect(group.oldHistoryPosition).toBe(3);
    expect(group.newHistoryPosition).toBe(1);

    const back = planReorderHistoryGroup(base, [rid('row-1'), rid('row-2')], 3);
    expect(back.ok).toBe(true);
    expect(back.order).toEqual([rid('row-3'), rid('row-4'), rid('row-1'), rid('row-2')]);
  });

  it('rejects empty, duplicate, non-contiguous and unknown groups', () => {
    const base = producerConsumerTree();

    expectEditCode(
      () => planReorderHistoryGroup(base, [], 1),
      'history-edit/reorder-group-empty',
    );
    expectEditCode(
      () => planReorderHistoryGroup(base, [rid('row-3'), rid('row-3')], 1),
      'history-edit/reorder-group-duplicate',
    );
    expectEditCode(
      () => planReorderHistoryGroup(base, [rid('row-1'), rid('row-3')], 1),
      'history-edit/reorder-group-not-contiguous',
    );
    expectEditCode(
      () => planReorderHistoryGroup(base, [rid('row-missing')], 1),
      'history/unknown-row',
    );
  });

  it('rejects out-of-range targets for single rows and groups', () => {
    const base = producerConsumerTree();
    for (const target of [0, -1, 1.5, 5]) {
      expectEditCode(
        () => planReorderHistoryRow(base, rid('row-3'), target),
        'history-edit/invalid-reorder-target',
      );
    }
    // Group of two can start at 1..3 in a four-row tree.
    expect(planReorderHistoryGroup(base, [rid('row-3'), rid('row-4')], 3).ok).toBe(true);
    expectEditCode(
      () => planReorderHistoryGroup(base, [rid('row-3'), rid('row-4')], 4),
      'history-edit/invalid-reorder-target',
    );
  });

  it('is order-independent, deterministic and never mutates frozen input', () => {
    const forward = deepFreeze(producerConsumerTree());
    const reversed = [...forward].reverse();
    const before = JSON.stringify(forward);

    const first = planReorderHistoryRow(forward, rid('row-4'), 1);
    const second = planReorderHistoryRow(reversed, rid('row-4'), 1);
    const again = planReorderHistoryRow(forward, rid('row-4'), 1);
    expect(first.ok && second.ok && again.ok).toBe(true);
    expect(second.order).toEqual(first.order);
    expect(again.rows).toEqual(first.rows);
    expect(JSON.stringify(forward)).toBe(before);
  });
});

describe('rollback clip position plan', () => {
  it('splits rows into the active prefix and clipped suffix', () => {
    const base = deepFreeze(producerConsumerTree());
    const before = JSON.stringify(base);

    const result = planHistoryRollbackClip(base, 2);
    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.cursor).toBe(2);
    expect(result.activeRowIds).toEqual([rid('row-1'), rid('row-2')]);
    expect(result.clippedRowIds).toEqual([rid('row-3'), rid('row-4')]);
    expect(result.order).toEqual([
      rid('row-1'),
      rid('row-2'),
      rid('row-3'),
      rid('row-4'),
    ]);
    expect(result.historyPositions['row-4']).toBe(4);
    // Pure position plan: the input state is untouched.
    expect(JSON.stringify(base)).toBe(before);
  });

  it('supports clipping everything and clipping nothing', () => {
    const base = producerConsumerTree();

    const all = planHistoryRollbackClip(base, 0);
    expect(all.ok).toBe(true);
    expect(all.activeRowIds).toEqual([]);
    expect(all.clippedRowIds).toHaveLength(4);

    const none = planHistoryRollbackClip(base, 4);
    expect(none.ok).toBe(true);
    expect(none.activeRowIds).toHaveLength(4);
    expect(none.clippedRowIds).toEqual([]);

    const empty = planHistoryRollbackClip([], 0);
    expect(empty.ok).toBe(true);
    expect(empty.activeRowIds).toEqual([]);
    expect(empty.clippedRowIds).toEqual([]);
  });

  it('rejects fractional, negative and out-of-range cursors', () => {
    const base = producerConsumerTree();
    for (const cursor of [-1, 1.5, 5, Number.NaN]) {
      expectEditCode(
        () => planHistoryRollbackClip(base, cursor),
        'history-edit/invalid-rollback-cursor',
      );
    }
  });

  it('fails closed on an invalid base tree and on a non-array input', () => {
    const duplicatePositions = [
      rowWithOutput('row-1', 1, 'lbid_fi_1'),
      rowWithOutput('row-2', 1, 'lbid_fi_2'),
    ];
    const invalid = planHistoryRollbackClip(duplicatePositions, 1);
    expect(invalid.ok).toBe(false);
    expect(invalid.code).toBe('history/duplicate-position');
    expect(invalid.cursor).toBeNull();

    const notArray = planHistoryRollbackClip(undefined as never, 0);
    expect(notArray.ok).toBe(false);
    expect(notArray.code).toBe('history/invalid-row');
  });
});

describe('failure/immutability contract', () => {
  it('every rejection returns exactly one diagnostic path and no edit payload', () => {
    const cases = [
      planInsertHistoryRow(producerConsumerTree(), rowWithOutput('row-x', 1, 'lbid_fi_x'), 0),
      planDeleteHistoryRow(producerConsumerTree(), rid('row-1')),
      planReorderHistoryRow(producerConsumerTree().slice(0, 2), rid('row-1'), 2),
      planReorderHistoryGroup(producerConsumerTree(), [], 1),
    ];
    for (const result of cases) {
      expect(result.ok).toBe(false);
      expect(result.diagnostics).toHaveLength(1);
      expect(result.diagnostics[0].code).toBe(result.code);
      expect(typeof result.diagnostics[0].path).toBe('string');
      expect(result.diagnostics[0].path?.length).toBeGreaterThan(0);
      expect(result.insertedRowIds).toBeUndefined();
      expect(result.deletedRowIds).toBeUndefined();
      expect(result.movedRowIds).toBeUndefined();
    }
  });

  it('does not mutate a deeply frozen tree on any success path', () => {
    const base = deepFreeze(producerConsumerTree());
    const before = JSON.stringify(base);

    expect(planInsertHistoryRow(base, rowWithOutput('row-x', 1, 'lbid_fi_x'), 2).ok).toBe(true);
    expect(planDeleteHistoryRow(base, rid('row-4')).ok).toBe(true);
    expect(planReorderHistoryRow(base, rid('row-4'), 1).ok).toBe(true);
    expect(planReorderHistoryGroup(base, [rid('row-3'), rid('row-4')], 1).ok).toBe(true);
    expect(planHistoryRollbackClip(base, 2).ok).toBe(true);
    expect(JSON.stringify(base)).toBe(before);
  });
});

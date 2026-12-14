/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-05 history-preview schema tests. Pure unit/contract tests only: no RPC,
 * backend, BIS, iModel, executor, kernel, cache, persistence, clock or
 * randomness. They prove the internal single validate -> plan entry, the
 * deterministic plan digest, preview=commit reconstruction, the stale/cold
 * base fail-closed rules and the pure receipt shape. They never claim
 * execution, persistence, RPC, undo groups, Onshape 1:1 or a release.
 * AIRR-P1A-PREVIEW-PLAN is still Draft/Pending; D-R5 has no direct dependency
 * on this slice, while execution/persistence/RPC/undo remain open.
 */

import { describe, expect, it } from 'vitest';
import {
  type HistoryRow,
  type HistoryRowInputRef,
  type OutputRef,
  type RowId,
} from './history-contract.js';
import {
  buildHistoryPreviewReceipt,
  commitHistoryPreview,
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
  HISTORY_PREVIEW_EDIT_KINDS,
  HISTORY_PREVIEW_ISSUE_CODES,
  HISTORY_PREVIEW_PLAN_SCHEMA_VERSION,
  HISTORY_PREVIEW_RECEIPT_SCHEMA_VERSION,
  HISTORY_PREVIEW_SCHEMA_VERSION,
  HistoryPreviewError,
  parseHistoryPreviewPlanV1,
  planHistoryPreview,
} from './history-preview.js';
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

/** Producer row-1 -> consumer row-2, a variable row-3 and independent row-4. */
function baseRows(): HistoryRow[] {
  return [
    rowWithOutput('row-1', 1, 'lbid_fi_1'),
    rowWithOutput('row-2', 2, 'lbid_fi_2', { inputs: [inputOf('row-1')] }),
    variableRow('row-3', 3),
    rowWithOutput('row-4', 4, 'lbid_fi_4'),
  ];
}

/** row-2 is user-suppressed (its downstream edge is empty). */
function suppressedRows(): HistoryRow[] {
  const rows = baseRows();
  rows[1] = rowWithOutput('row-2', 2, 'lbid_fi_2', {
    inputs: [inputOf('row-1')],
    status: 'suppressed',
    suppression: { cause: 'user', reason: 'user skip' },
    outputs: [
      {
        portId: 'body',
        output: outputRef('lbid_fi_2'),
        validity: 'suppressed',
      },
    ],
  });
  return rows;
}

/** row-3 (variable, output-free) is faulted. */
function faultedRows(): HistoryRow[] {
  const rows = baseRows();
  rows[2] = variableRow('row-3', 3, {
    status: 'faulted',
    fault: {
      code: 'executor/fault',
      cause: 'evaluation',
      failedRevision: rev(3),
      diagnostics: [{ code: 'executor/fault', message: 'failed' }],
      releaseBlocked: true,
    },
  });
  return rows;
}

/** row-4 is pending with a stale output. */
function pendingRows(): HistoryRow[] {
  const rows = baseRows();
  rows[3] = rowWithOutput('row-4', 4, 'lbid_fi_4', {
    status: 'pending',
    pending: { sinceRevision: rev(3) },
    outputs: [
      {
        portId: 'body',
        output: outputRef('lbid_fi_4'),
        validity: 'stale',
      },
    ],
  });
  return rows;
}

function faultSpec(): unknown {
  return {
    code: 'executor/fault',
    cause: 'evaluation',
    failedRevision: rev(3),
    diagnostics: [{ code: 'executor/fault', message: 'failed' }],
  };
}

function baseInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
    revision: 7,
    journalSeq: 3,
    ...overrides,
  };
}

function planRequest(
  rows: readonly HistoryRow[],
  intent: unknown,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    schemaVersion: HISTORY_PREVIEW_SCHEMA_VERSION,
    base: baseInput(),
    rows,
    intent,
    ...overrides,
  };
}

function currentBase(
  rows: readonly HistoryRow[],
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
    available: true,
    revision: 7,
    journalSeq: 3,
    rows,
    ...overrides,
  };
}

function commitRequest(
  plan: unknown,
  current: unknown,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    schemaVersion: HISTORY_PREVIEW_SCHEMA_VERSION,
    plan,
    current,
    ...overrides,
  };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) deepFreeze(record[key]);
    Object.freeze(value);
  }
  return value;
}

interface PreviewDiagnosticLike {
  code?: string;
  path?: string;
  message?: string;
  details?: Record<string, unknown>;
}

interface PreviewOutcome {
  ok: boolean;
  code: string | null;
  diagnostics: PreviewDiagnosticLike[];
  plan?: unknown;
  rows: unknown[];
  order: unknown[];
  planDigest?: unknown;
  receipt?: unknown;
}

function expectPreviewCode(
  fn: () => unknown,
  code: string,
): PreviewOutcome {
  let result: PreviewOutcome;
  try {
    // Strict parsers throw; result-oriented entry points return. Normalize
    // both shapes so a test can assert the one stable code.
    const raw = fn() as Partial<PreviewOutcome>;
    result = {
      ok: raw.ok === true,
      code: raw.code ?? null,
      diagnostics: raw.diagnostics ?? [],
      ...(raw.plan === undefined ? {} : { plan: raw.plan }),
      rows: raw.rows ?? [],
      order: raw.order ?? [],
      ...(raw.planDigest === undefined ? {} : { planDigest: raw.planDigest }),
      ...(raw.receipt === undefined ? {} : { receipt: raw.receipt }),
    };
  } catch (error) {
    const thrown = error as { code?: string; path?: string; message?: string };
    result = {
      ok: false,
      code: thrown.code ?? null,
      diagnostics: [{ code: thrown.code, path: thrown.path, message: thrown.message }],
      rows: [],
      order: [],
    };
  }
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
  expect(result.diagnostics).toHaveLength(1);
  return result;
}

function expectZeroPlanResult(result: {
  ok: boolean;
  plan?: unknown;
  rows: unknown[];
  order: unknown[];
}): void {
  expect(result.ok).toBe(false);
  expect(result.plan).toBeUndefined();
  expect(result.rows).toEqual([]);
  expect(result.order).toEqual([]);
}

function plannedRow(result: {
  ok: boolean;
  rows: HistoryRow[];
}, rowId: string): HistoryRow {
  const found = result.rows.find((entry) => entry.rowId === rid(rowId));
  if (found === undefined) throw new Error(`row ${rowId} missing`);
  return found;
}

describe('S2-05 preview vocabulary', () => {
  it('publishes one versioned internal slice with a stable issue-code family', () => {
    expect(HISTORY_PREVIEW_SCHEMA_VERSION).toBe('map-history-preview/1');
    expect(HISTORY_PREVIEW_BASE_SCHEMA_VERSION).toBe('map-history-preview-base/1');
    expect(HISTORY_PREVIEW_PLAN_SCHEMA_VERSION).toBe('map-history-preview-plan/1');
    expect(HISTORY_PREVIEW_RECEIPT_SCHEMA_VERSION).toBe('map-history-preview-receipt/1');
    expect(HISTORY_PREVIEW_ISSUE_CODES).toEqual([
      'history-preview/unknown-version',
      'history-preview/invalid-request',
      'history-preview/invalid-base',
      'history-preview/cold-cache-unavailable',
      'history-preview/stale-base',
      'history-preview/digest-mismatch',
      'history-preview/unknown-edit-intent',
      'history-preview/invalid-edit-intent',
      'history-preview/invalid-plan',
      'history-preview/invalid-idempotency-key',
    ]);
    expect(HISTORY_PREVIEW_EDIT_KINDS).toEqual([
      'insert',
      'delete',
      'reorder',
      'rollback-clip',
      'suppress',
      'unsuppress',
      'set-fault',
      'clear-fault',
      'set-pending',
      'clear-pending',
    ]);
    expect(
      new HistoryPreviewError('history-preview/invalid-request', 'request'),
    ).toBeInstanceOf(Error);
  });
});

describe('deterministic plan / digest', () => {
  it('builds the same plan and digest for the same request', () => {
    const request = planRequest(baseRows(), {
      kind: 'delete',
      rowId: rid('row-4'),
    });
    const first = planHistoryPreview(request);
    const second = planHistoryPreview(request);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(first.plan?.planDigest).toBe(second.plan?.planDigest);
    expect(first.plan).toEqual(second.plan);
    expect(first.plan?.planDigest).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it('does not depend on the input row array order', () => {
    const rows = baseRows();
    const shuffled = [rows[2], rows[0], rows[3], rows[1]];
    const forward = planHistoryPreview(
      planRequest(rows, { kind: 'rollback-clip', cursor: 2 }),
    );
    const reordered = planHistoryPreview(
      planRequest(shuffled, { kind: 'rollback-clip', cursor: 2 }),
    );
    expect(forward.ok).toBe(true);
    expect(reordered.ok).toBe(true);
    expect(forward.plan?.base.rowsHash).toBe(reordered.plan?.base.rowsHash);
    expect(forward.plan?.planDigest).toBe(reordered.plan?.planDigest);
  });

  it('normalizes request-equivalent intents to one digest', () => {
    const rows = baseRows();
    const groupForward = planHistoryPreview(
      planRequest(rows, {
        kind: 'reorder',
        rowIds: [rid('row-3'), rid('row-4')],
        toPosition: 1,
      }),
    );
    const groupReversed = planHistoryPreview(
      planRequest(rows, {
        kind: 'reorder',
        rowIds: [rid('row-4'), rid('row-3')],
        toPosition: 1,
      }),
    );
    expect(groupForward.ok).toBe(true);
    expect(groupReversed.ok).toBe(true);
    expect(groupForward.plan?.intent).toEqual(groupReversed.plan?.intent);
    expect(groupForward.plan?.planDigest).toBe(groupReversed.plan?.planDigest);
  });

  it('changes the digest when the intent changes', () => {
    const rows = baseRows();
    const deleteThree = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-3') }),
    );
    const deleteFour = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-4') }),
    );
    expect(deleteThree.ok).toBe(true);
    expect(deleteFour.ok).toBe(true);
    expect(deleteThree.plan?.planDigest).not.toBe(deleteFour.plan?.planDigest);
  });

  it('changes the digest/base when revision or journal sequence changes', () => {
    const rows = baseRows();
    const intent = { kind: 'rollback-clip', cursor: 2 };
    const base = planHistoryPreview(planRequest(rows, intent));
    const revision = planHistoryPreview(
      planRequest(rows, intent, { base: baseInput({ revision: 8 }) }),
    );
    const journal = planHistoryPreview(
      planRequest(rows, intent, { base: baseInput({ journalSeq: 4 }) }),
    );
    expect(base.ok).toBe(true);
    expect(revision.ok).toBe(true);
    expect(journal.ok).toBe(true);
    expect(base.plan?.base.rowsHash).toBe(revision.plan?.base.rowsHash);
    expect(base.plan?.planDigest).not.toBe(revision.plan?.planDigest);
    expect(revision.plan?.planDigest).not.toBe(journal.plan?.planDigest);
  });

  it('changes the rows hash and digest when the base rows change', () => {
    const rows = baseRows();
    const changed = baseRows();
    changed[3] = rowWithOutput('row-4', 4, 'lbid_fi_4', {
      definition: {
        interfaceId: 'luban.revolve',
        version: { paramsVersion: 1, definitionVersion: 1 },
      },
    });
    const original = planHistoryPreview(
      planRequest(rows, { kind: 'rollback-clip', cursor: 2 }),
    );
    const modified = planHistoryPreview(
      planRequest(changed, { kind: 'rollback-clip', cursor: 2 }),
    );
    expect(original.ok).toBe(true);
    expect(modified.ok).toBe(true);
    expect(original.plan?.base.rowsHash).not.toBe(modified.plan?.base.rowsHash);
    expect(original.plan?.planDigest).not.toBe(modified.plan?.planDigest);
  });

  it('never mutates a deep-frozen input tree', () => {
    const rows = deepFreeze(baseRows());
    const before = JSON.stringify(rows);
    const request = deepFreeze(
      planRequest(rows, {
        kind: 'insert',
        row: rowWithOutput('row-new', 99, 'lbid_fi_new'),
        position: 2,
      }),
    );
    const result = planHistoryPreview(request);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(rows)).toBe(before);
    expect(result.rows).toHaveLength(5);
    expect(result.rows).not.toBe(rows);
  });
});

describe('preview = commit (same validate -> plan)', () => {
  function expectRoundTrip(
    rows: HistoryRow[],
    intent: unknown,
  ): void {
    const preview = planHistoryPreview(planRequest(rows, intent));
    expect(preview.ok).toBe(true);
    const plan = preview.plan;
    expect(plan).toBeDefined();
    const commit = commitHistoryPreview(
      commitRequest(plan, currentBase(rows)),
    );
    expect(commit.ok).toBe(true);
    expect(commit.planDigest).toBe(plan?.planDigest);
    expect(commit.plan).toEqual(plan);
    expect(commit.rows).toEqual(preview.rows);
    expect(commit.order).toEqual(preview.order);
  }

  it('covers every supported edit intent through the same entry', () => {
    const insert = {
      kind: 'insert',
      row: rowWithOutput('row-new', 99, 'lbid_fi_new'),
      position: 3,
    };
    const cases: Array<{ name: string; rows: HistoryRow[]; intent: unknown }> = [
      { name: 'insert', rows: baseRows(), intent: insert },
      {
        name: 'delete',
        rows: baseRows(),
        intent: { kind: 'delete', rowId: rid('row-4') },
      },
      {
        name: 'reorder',
        rows: baseRows(),
        intent: { kind: 'reorder', rowIds: [rid('row-4')], toPosition: 1 },
      },
      {
        name: 'rollback-clip',
        rows: baseRows(),
        intent: { kind: 'rollback-clip', cursor: 2 },
      },
      {
        name: 'suppress',
        rows: baseRows(),
        intent: {
          kind: 'suppress',
          rowId: rid('row-2'),
          options: { reason: 'user skip' },
        },
      },
      {
        name: 'unsuppress',
        rows: suppressedRows(),
        intent: { kind: 'unsuppress', rowId: rid('row-2') },
      },
      {
        name: 'set-fault',
        rows: baseRows(),
        intent: { kind: 'set-fault', rowId: rid('row-3'), fault: faultSpec() },
      },
      {
        name: 'clear-fault',
        rows: faultedRows(),
        intent: { kind: 'clear-fault', rowId: rid('row-3') },
      },
      {
        name: 'set-pending',
        rows: baseRows(),
        intent: {
          kind: 'set-pending',
          rowId: rid('row-4'),
          pending: { sinceRevision: rev(3) },
        },
      },
      {
        name: 'clear-pending',
        rows: pendingRows(),
        intent: { kind: 'clear-pending', rowId: rid('row-4') },
      },
    ];
    for (const entry of cases) {
      expectRoundTrip(entry.rows, entry.intent);
    }
  });

  it('rejects a plan submitted against a stale revision before rebuilding', () => {
    const rows = baseRows();
    const preview = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-4') }),
    );
    expect(preview.plan).toBeDefined();
    const result = expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(preview.plan, currentBase(rows, { revision: 8 })),
      ),
      'history-preview/stale-base',
    );
    expect(result.diagnostics[0].details?.component).toBe('revision');
    expect(result.plan).toBeUndefined();
    expect(result.rows).toEqual([]);
  });

  it('rejects a stale journal sequence and a stale rows hash', () => {
    const rows = baseRows();
    const preview = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-4') }),
    );
    const journal = expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(preview.plan, currentBase(rows, { journalSeq: 4 })),
      ),
      'history-preview/stale-base',
    );
    expect(journal.diagnostics[0].details?.component).toBe('journalSeq');

    const changedRows = baseRows();
    changedRows[3] = rowWithOutput('row-4', 4, 'lbid_fi_4', {
      definition: {
        interfaceId: 'luban.revolve',
        version: { paramsVersion: 1, definitionVersion: 1 },
      },
    });
    const hash = expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(preview.plan, currentBase(changedRows)),
      ),
      'history-preview/stale-base',
    );
    expect(hash.diagnostics[0].details?.component).toBe('rowsHash');
  });

  it('accepts a current base whose rows are listed in another order', () => {
    const rows = baseRows();
    const preview = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-4') }),
    );
    const shuffled = [rows[3], rows[1], rows[0], rows[2]];
    const commit = commitHistoryPreview(
      commitRequest(preview.plan, currentBase(shuffled)),
    );
    expect(commit.ok).toBe(true);
    expect(commit.planDigest).toBe(preview.plan?.planDigest);
  });
});

describe('digest integrity', () => {
  it('rejects a tampered plan digest', () => {
    const preview = planHistoryPreview(
      planRequest(baseRows(), { kind: 'delete', rowId: rid('row-4') }),
    );
    const tampered = {
      ...preview.plan,
      planDigest: `sha256:${'0'.repeat(64)}`,
    };
    expectPreviewCode(
      () => parseHistoryPreviewPlanV1(tampered),
      'history-preview/digest-mismatch',
    );
    expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(tampered, currentBase(baseRows())),
      ),
      'history-preview/digest-mismatch',
    );
  });

  it('rejects a semantically valid tamper of a planned row', () => {
    const preview = planHistoryPreview(
      planRequest(baseRows(), { kind: 'delete', rowId: rid('row-4') }),
    );
    expect(preview.plan).toBeDefined();
    const tamperedRows = preview.plan.rows.map((entry, index) =>
      index === 0
        ? {
            ...entry,
            definition: {
              interfaceId: 'luban.tampered',
              version: { paramsVersion: 1, definitionVersion: 1 },
            },
          }
        : entry);
    expectPreviewCode(
      () => parseHistoryPreviewPlanV1({ ...preview.plan, rows: tamperedRows }),
      'history-preview/digest-mismatch',
    );
  });

  it('rejects a receipt built from a tampered plan', () => {
    const preview = planHistoryPreview(
      planRequest(baseRows(), { kind: 'delete', rowId: rid('row-4') }),
    );
    const tampered = {
      ...preview.plan,
      summary: { ...preview.plan.summary, rowCount: 0 },
    };
    const result = expectPreviewCode(
      () => buildHistoryPreviewReceipt(tampered, 'idem-1'),
      'history-preview/invalid-plan',
    );
    expect(result.receipt).toBeUndefined();
    expectPreviewCode(
      () => buildHistoryPreviewReceipt(
        { ...preview.plan, planDigest: `sha256:${'f'.repeat(64)}` },
        'idem-1',
      ),
      'history-preview/digest-mismatch',
    );
  });
});

describe('cold cache and version fail-closed', () => {
  it('rejects an unavailable current base without reading a cache', () => {
    const rows = baseRows();
    const preview = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-4') }),
    );
    const result = expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(preview.plan, {
          schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
          available: false,
        }),
      ),
      'history-preview/cold-cache-unavailable',
    );
    expect(result.planDigest).toBeUndefined();
    expect(result.plan).toBeUndefined();
    expect(result.rows).toEqual([]);
  });

  it('treats a malformed availability flag or missing rows as invalid, not valid', () => {
    const rows = baseRows();
    const preview = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-4') }),
    );
    expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(preview.plan, {
          schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
          available: 'yes',
        }),
      ),
      'history-preview/invalid-base',
    );
    expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(preview.plan, {
          schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
          available: true,
          revision: 7,
          journalSeq: 3,
        }),
      ),
      'history-preview/invalid-base',
    );
  });

  it('rejects unknown request, base and plan versions', () => {
    const rows = baseRows();
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(rows, { kind: 'delete', rowId: rid('row-4') }, {
          schemaVersion: 'map-history-preview/2',
        }),
      ),
      'history-preview/unknown-version',
    );
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(rows, { kind: 'delete', rowId: rid('row-4') }, {
          base: baseInput({ schemaVersion: 'map-history-preview-base/2' }),
        }),
      ),
      'history-preview/unknown-version',
    );

    const preview = planHistoryPreview(
      planRequest(rows, { kind: 'delete', rowId: rid('row-4') }),
    );
    expectPreviewCode(
      () => parseHistoryPreviewPlanV1({
        ...preview.plan,
        schemaVersion: 'map-history-preview-plan/2',
      }),
      'history-preview/unknown-version',
    );
    expectPreviewCode(
      () => commitHistoryPreview(
        commitRequest(preview.plan, {
          ...currentBase(rows),
          schemaVersion: 'map-history-preview-base/2',
        }),
      ),
      'history-preview/unknown-version',
    );
  });
});

describe('invalid input and unknown intents', () => {
  it('rejects malformed request envelopes', () => {
    expectPreviewCode(
      () => planHistoryPreview(null),
      'history-preview/invalid-request',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest([], { kind: 'delete', rowId: rid('row-4') }, {
        rows: 'not-an-array',
      })),
      'history-preview/invalid-request',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest([], { kind: 'delete', rowId: rid('row-4') }, {
        extra: true,
      })),
      'history-preview/invalid-request',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest([], { kind: 'delete', rowId: rid('row-4') }, {
        base: baseInput({ revision: -1 }),
      })),
      'history-preview/invalid-base',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest([], { kind: 'delete', rowId: rid('row-4') }, {
        base: baseInput({ revision: 1.5 }),
      })),
      'history-preview/invalid-base',
    );
  });

  it('rejects unknown edit intents with the preview family', () => {
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(baseRows(), { kind: 'explode', rowId: rid('row-4') }),
      ),
      'history-preview/unknown-edit-intent',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), { kind: 42 })),
      'history-preview/unknown-edit-intent',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), undefined)),
      'history-preview/invalid-edit-intent',
    );
  });

  it('rejects malformed edit-intent envelopes', () => {
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), { kind: 'delete' })),
      'history-preview/invalid-edit-intent',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), { kind: 'insert', position: 1 })),
      'history-preview/invalid-edit-intent',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), {
        kind: 'insert',
        row: rowWithOutput('row-new', 1, 'lbid_fi_new'),
      })),
      'history-preview/invalid-edit-intent',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), {
        kind: 'reorder',
        rowIds: 'row-4',
        toPosition: 1,
      })),
      'history-preview/invalid-edit-intent',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), {
        kind: 'delete',
        rowId: '42',
      })),
      'history-preview/invalid-edit-intent',
    );
    expectPreviewCode(
      () => planHistoryPreview(planRequest(baseRows(), {
        kind: 'suppress',
        rowId: rid('row-2'),
        options: { reason: 'x', extra: true },
      })),
      'history-state/invalid-request',
    );
  });

  it('preserves the underlying S2-03/S2-04 plan codes', () => {
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(baseRows(), { kind: 'delete', rowId: rid('row-1') }),
      ),
      'history-edit/delete-row-in-use',
    );
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(baseRows(), {
          kind: 'reorder',
          rowIds: [rid('row-1'), rid('row-4')],
          toPosition: 1,
        }),
      ),
      'history-edit/reorder-group-not-contiguous',
    );
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(baseRows(), { kind: 'rollback-clip', cursor: 99 }),
      ),
      'history-edit/invalid-rollback-cursor',
    );
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(baseRows(), { kind: 'set-fault', rowId: rid('row-3'), fault: { code: '' } }),
      ),
      'history-state/invalid-fault',
    );
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(baseRows(), {
          kind: 'suppress',
          rowId: rid('row-2'),
          options: { reason: '' },
        }),
      ),
      'history-state/invalid-reason',
    );
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(
          [
            rowWithOutput('row-1', 1, 'lbid_fi_same'),
            rowWithOutput('row-2', 2, 'lbid_fi_same'),
          ],
          { kind: 'rollback-clip', cursor: 1 },
        ),
      ),
      'history/duplicate-feature-instance-id',
    );
  });

  it('rejects malformed plans and receipts', () => {
    const preview = planHistoryPreview(
      planRequest(baseRows(), { kind: 'delete', rowId: rid('row-4') }),
    );
    expectPreviewCode(
      () => parseHistoryPreviewPlanV1({ ...preview.plan, summary: undefined }),
      'history-preview/invalid-plan',
    );
    expectPreviewCode(
      () => parseHistoryPreviewPlanV1({
        ...preview.plan,
        summary: { ...preview.plan.summary, statusCounts: { active: 0 } },
      }),
      'history-preview/invalid-plan',
    );
    expectPreviewCode(
      () => parseHistoryPreviewPlanV1({
        ...preview.plan,
        order: [...preview.plan.order, preview.plan.order[0]],
      }),
      'history-preview/invalid-plan',
    );
    expectPreviewCode(
      () => buildHistoryPreviewReceipt(preview.plan, ''),
      'history-preview/invalid-idempotency-key',
    );
    expectPreviewCode(
      () => buildHistoryPreviewReceipt(preview.plan, 42),
      'history-preview/invalid-idempotency-key',
    );
  });

  it('returns zero partial results and a single diagnostic on every failure', () => {
    const cases: Array<() => {
      ok: boolean;
      code: string | null;
      plan?: unknown;
      rows: unknown[];
      order: unknown[];
      diagnostics: Array<{ path?: string }>;
    }> = [
      () => planHistoryPreview(null),
      () => planHistoryPreview(planRequest(baseRows(), { kind: 'explode' })),
      () => planHistoryPreview(planRequest(baseRows(), { kind: 'delete', rowId: rid('row-1') })),
      () => planHistoryPreview(planRequest(baseRows(), { kind: 'rollback-clip', cursor: 99 })),
    ];
    for (const run of cases) {
      const result = run();
      expectZeroPlanResult(result);
      expect(result.diagnostics).toHaveLength(1);
      expect(result.diagnostics[0].path).toBeTruthy();
    }

    const receipt = buildHistoryPreviewReceipt({}, 'idem');
    expect(receipt.ok).toBe(false);
    expect(receipt.receipt).toBeUndefined();
    expect(receipt.diagnostics).toHaveLength(1);
  });
});

describe('summary and receipt shapes', () => {
  it('summarizes insert/delete/reorder/clip effects deterministically', () => {
    const insert = planHistoryPreview(
      planRequest(baseRows(), {
        kind: 'insert',
        row: rowWithOutput('row-new', 99, 'lbid_fi_new'),
        position: 3,
      }),
    );
    expect(insert.plan?.summary.rowCount).toBe(5);
    expect(insert.plan?.summary.outputCount).toBe(4);
    expect(insert.plan?.summary.addedRowIds).toEqual([rid('row-new')]);
    expect(insert.plan?.summary.removedRowIds).toEqual([]);
    expect(insert.plan?.summary.changedRowIds).toEqual([
      rid('row-3'),
      rid('row-4'),
    ]);

    const remove = planHistoryPreview(
      planRequest(baseRows(), { kind: 'delete', rowId: rid('row-4') }),
    );
    expect(remove.plan?.summary.rowCount).toBe(3);
    expect(remove.plan?.summary.outputCount).toBe(2);
    expect(remove.plan?.summary.addedRowIds).toEqual([]);
    expect(remove.plan?.summary.removedRowIds).toEqual([rid('row-4')]);
    expect(remove.plan?.summary.changedRowIds).toEqual([]);

    const reorder = planHistoryPreview(
      planRequest(baseRows(), {
        kind: 'reorder',
        rowIds: [rid('row-4')],
        toPosition: 1,
      }),
    );
    expect(reorder.plan?.summary.changedRowIds).toEqual([
      rid('row-4'),
      rid('row-1'),
      rid('row-2'),
      rid('row-3'),
    ]);

    const clip = planHistoryPreview(
      planRequest(baseRows(), { kind: 'rollback-clip', cursor: 2 }),
    );
    expect(clip.plan?.summary.changedRowIds).toEqual([]);
    expect(clip.plan?.summary.addedRowIds).toEqual([]);
    expect(clip.plan?.summary.removedRowIds).toEqual([]);
    expect(clip.plan?.summary.statusCounts.active).toBe(4);
  });

  it('projects effective status counts and empty execution diagnostics', () => {
    const suppressed = planHistoryPreview(
      planRequest(baseRows(), {
        kind: 'suppress',
        rowId: rid('row-2'),
      }),
    );
    expect(suppressed.ok).toBe(true);
    expect(suppressed.plan?.summary.statusCounts).toEqual({
      active: 3,
      pending: 0,
      faulted: 0,
      suppressed: 1,
      'rollback-clipped': 0,
    });
    expect(suppressed.plan?.summary.warnings).toEqual([]);
    expect(suppressed.plan?.summary.errors).toEqual([]);
    expect(plannedRow(suppressed, 'row-2').status).toBe('suppressed');
  });

  it('builds a pure, deterministic receipt with plan digest/base/summary/key', () => {
    const preview = planHistoryPreview(
      planRequest(baseRows(), { kind: 'delete', rowId: rid('row-4') }),
    );
    const first = buildHistoryPreviewReceipt(preview.plan, 'idem-1');
    const second = buildHistoryPreviewReceipt(preview.plan, 'idem-1');
    expect(first.ok).toBe(true);
    expect(first.receipt).toEqual(second.receipt);
    expect(first.receipt?.schemaVersion).toBe(HISTORY_PREVIEW_RECEIPT_SCHEMA_VERSION);
    expect(first.receipt?.planDigest).toBe(preview.plan?.planDigest);
    expect(first.receipt?.base).toEqual(preview.plan?.base);
    expect(first.receipt?.summary).toEqual(preview.plan?.summary);
    expect(first.receipt?.idempotencyKey).toBe('idem-1');
    expect(Object.keys(first.receipt ?? {}).sort()).toEqual([
      'base',
      'idempotencyKey',
      'planDigest',
      'schemaVersion',
      'summary',
    ].sort());

    const otherKey = buildHistoryPreviewReceipt(preview.plan, 'idem-2');
    expect(otherKey.receipt?.planDigest).toBe(first.receipt?.planDigest);
    expect(otherKey.receipt?.idempotencyKey).toBe('idem-2');
  });
});

describe('no execution / determinism guards', () => {
  it('plans without executing, persisting, or exposing a second tree authority', () => {
    const preview = planHistoryPreview(
      planRequest(baseRows(), {
        kind: 'set-pending',
        rowId: rid('row-4'),
        pending: { sinceRevision: rev(3) },
      }),
    );
    expect(preview.ok).toBe(true);
    // The planned output is demoted by S2-04 state semantics; no evaluation
    // advanced the revision or produced a new output.
    const rowFour = plannedRow(preview, 'row-4');
    expect(rowFour.status).toBe('pending');
    expect(rowFour.outputs[0].validity).toBe('stale');
    expect(rowFour.outputs[0].output.outputRevision).toBe(rev(3));
    expect(rowFour.pending?.sinceRevision).toBe(rev(3));
    // Positions are canonical 1..N and identities are untouched.
    expect(preview.order).toEqual([
      rid('row-1'),
      rid('row-2'),
      rid('row-3'),
      rid('row-4'),
    ]);
    expect(plannedRow(preview, 'row-1').featureInstanceId).toBe(fid('lbid_fi_1'));
  });

  it('fails closed on an invalid base tree before considering the intent', () => {
    const rows = baseRows();
    rows[1] = rowWithOutput('row-2', 2, 'lbid_fi_2', {
      inputs: [inputOf('row-1', { expectedOutputRevision: rev(99) })],
    });
    expectPreviewCode(
      () => planHistoryPreview(
        planRequest(rows, { kind: 'explode' }),
      ),
      'history/output-revision-mismatch',
    );
  });
});

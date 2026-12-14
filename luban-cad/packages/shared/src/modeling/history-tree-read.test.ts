/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 WP-02 history tree read DTO tests. Pure workspace unit tests only: no
 * RPC, backend, BIS, iModel, executor, kernel, cache, persistence, clock or
 * randomness. They prove the internal read DTO strict parsing, deferred-row
 * representation, legacy projection boundary, base/order/display rules and
 * zero-side-effect behavior. They are **not** product evidence, not W0
 * accepted, not a capability `full` claim and do not change any Gate/Stage.
 */

import { describe, expect, it } from 'vitest';
import {
  type HistoryRow,
  type OutputRef,
  type RowId,
} from './history-contract.js';
import {
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
} from './history-preview.js';
import {
  type HistoryTreeRowV1,
  type LegacyFeatureTreeEntryLike,
  mainPortFromSingleOutput,
} from './history-schema.js';
import {
  buildHistoryTreeReadResultV1,
  type DeferredHistoryTreeRowV1,
  HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE,
  HISTORY_TREE_READ_DEFERRED_ROW_REASON,
  HISTORY_TREE_READ_SCHEMA_VERSION,
  type HistoryTreeDisplayV1,
  type HistoryTreeReadBaseV1,
  type HistoryTreeReadBuildInputV1,
  type HistoryTreeReadResultEnvelopeV1,
  type HistoryTreeReadResultV1,
  parseHistoryTreeReadResultV1,
  projectLegacyFeatureTreeToHistoryTreeReadV1,
  validateHistoryTreeReadResultV1,
} from './history-tree-read.js';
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

function treeRowOf(
  candidate: HistoryRow,
  ports: readonly HistoryTreeRowV1['ports'][number][],
  treeIndex = 0,
): HistoryTreeRowV1 {
  return {
    row: candidate as HistoryTreeRowV1['row'],
    treeIndex,
    ports: [...ports],
  };
}

function treeFixture(
  rowId: string,
  historyPosition: number,
  featureId: string,
  treeIndex = 0,
  overrides: Partial<HistoryRow> = {},
): HistoryTreeRowV1 {
  const candidate = rowWithOutput(rowId, historyPosition, featureId, overrides);
  return treeRowOf(candidate, [mainPortFromSingleOutput(candidate)], treeIndex);
}

/** A deferred canonical row: full HistoryRow, directEdit kind, one output. */
function deferredFixture(
  rowId: string,
  historyPosition: number,
  featureId: string,
  overrides: Partial<HistoryRow> = {},
): DeferredHistoryTreeRowV1 {
  const candidate = row({
    rowId: rid(rowId),
    historyPosition,
    rowKind: 'directEdit',
    featureInstanceId: fid(featureId),
    definition: undefined,
    outputs: [
      {
        portId: 'body',
        output: outputRef(featureId),
        validity: 'valid',
      },
    ],
    ...overrides,
  });
  return {
    row: candidate,
    treeIndex: 0,
    reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON,
  };
}

function readBase(
  overrides: Partial<HistoryTreeReadBaseV1> = {},
): HistoryTreeReadBaseV1 {
  return {
    schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
    revision: 7,
    journalSeq: 11,
    rowsHash: `sha256:${'a'.repeat(64)}`,
    ...overrides,
  };
}

function legacyEntry(
  id: string,
  orderKey: number,
  overrides: Partial<LegacyFeatureTreeEntryLike> = {},
): LegacyFeatureTreeEntryLike {
  return {
    id,
    featureType: 'extrude',
    orderKey,
    suppressed: false,
    status: 0,
    params: {},
    stableId: `stable-${id}`,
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

function build(
  input: HistoryTreeReadBuildInputV1,
): HistoryTreeReadResultEnvelopeV1 {
  return buildHistoryTreeReadResultV1(input);
}

function expectBuildCode(input: unknown, code: string): void {
  const result = buildHistoryTreeReadResultV1(
    input as HistoryTreeReadBuildInputV1,
  );
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
  expect(result.result).toBeUndefined();
  expect(result.diagnostics).toHaveLength(1);
}

function expectParseCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect((error as { code?: string }).code).toBe(code);
    return;
  }
  throw new Error(`Expected structured error ${code}, but no error was thrown`);
}

function tampered(
  result: HistoryTreeReadResultV1,
  overrides: Record<string, unknown>,
): unknown {
  return { ...result, ...overrides };
}

function requireResult(result: HistoryTreeReadResultEnvelopeV1): HistoryTreeReadResultV1 {
  expect(result.ok).toBe(true);
  expect(result.code).toBeNull();
  expect(result.diagnostics).toEqual([]);
  if (result.result === undefined) {
    throw new Error('Expected a built read result');
  }
  return result.result;
}

// =============================================================================
// Canonical read result
// =============================================================================

describe('canonical read result', () => {
  it('builds a canonical producer/consumer result with base, order and display', () => {
    const first = treeFixture('row-1', 1, 'lbid_fi_1', 9);
    const consumerCandidate = rowWithOutput('row-2', 2, 'lbid_fi_2', {
      inputs: [
        {
          inputId: 'body',
          sourceRowId: rid('row-1'),
          portId: 'body',
          expectedOutputRevision: rev(3),
          expectedKind: 'solid',
        },
      ],
    });
    const second = treeRowOf(
      consumerCandidate,
      [mainPortFromSingleOutput(consumerCandidate)],
      4,
    );

    // Pass rows in reverse order: order must derive from historyPosition.
    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [second, first],
    }));

    expect(result.schemaVersion).toBe(HISTORY_TREE_READ_SCHEMA_VERSION);
    expect(result.schemaVersion).toBe('history-tree-read/1');
    expect(result.source).toBe('canonical');
    expect(result.base).toEqual(readBase());
    expect(result.rows.map((entry) => entry.row.rowId)).toEqual([
      rid('row-1'),
      rid('row-2'),
    ]);
    expect(result.order).toEqual([rid('row-1'), rid('row-2')]);
    expect(result.deferredRows).toEqual([]);
    expect(result.legacyRows).toEqual([]);
    expect(result.diagnostics).toEqual([]);
    expect(result.display.map((entry) => entry.rowId)).toEqual(result.order);
    // Canonical treeIndex stays the S2-01 display projection value.
    expect(result.rows.map((entry) => entry.treeIndex)).toEqual([9, 4]);

    expect(validateHistoryTreeReadResultV1(result).ok).toBe(true);
    expect(parseHistoryTreeReadResultV1(result)).toEqual(result);
  });

  it('is independent of input array order', () => {
    const first = treeFixture('row-1', 1, 'lbid_fi_1');
    const second = treeFixture('row-2', 2, 'lbid_fi_2');
    const forward = requireResult(build({
      base: readBase(),
      canonicalRows: [first, second],
    }));
    const reverse = requireResult(build({
      base: readBase(),
      canonicalRows: [second, first],
    }));
    expect(reverse).toEqual(forward);
  });

  it('rejects duplicate rowId and duplicate historyPosition', () => {
    expectBuildCode(
      {
        base: readBase(),
        canonicalRows: [
          treeFixture('row-1', 1, 'lbid_fi_1'),
          treeFixture('row-1', 2, 'lbid_fi_2'),
        ],
      },
      'history/duplicate-row-id',
    );
    expectBuildCode(
      {
        base: readBase(),
        canonicalRows: [
          treeFixture('row-1', 1, 'lbid_fi_1'),
          treeFixture('row-2', 1, 'lbid_fi_2'),
        ],
      },
      'history/duplicate-position',
    );
  });

  it('rejects a duplicate port producer with the S2-01 code', () => {
    expectBuildCode(
      {
        base: readBase(),
        canonicalRows: [
          treeFixture('row-1', 1, 'lbid_same_feature'),
          treeFixture('row-2', 2, 'lbid_same_feature'),
        ],
      },
      'history-schema/duplicate-port-producer',
    );
  });

  it('rejects a deferred canonical kind in the canonical rows', () => {
    const deferred = deferredFixture('deferred-1', 1, 'lbid_fi_de');
    expectBuildCode(
      {
        base: readBase(),
        canonicalRows: [treeRowOf(deferred.row, [])],
      },
      'history-schema/unsupported-row-kind',
    );
  });

  it('rejects unknown keys in a canonical tree row through the S2-01 parser', () => {
    const canonical = treeFixture('row-1', 1, 'lbid_fi_1');
    expectBuildCode(
      {
        base: readBase(),
        canonicalRows: [{ ...canonical, extra: true }],
      },
      'history/invalid-row',
    );
  });

  it('requires a base and rejects a wrong base version or shape', () => {
    expectBuildCode({ canonicalRows: [] }, 'history-tree-read/invalid-base');
    expectBuildCode(
      {
        base: { ...readBase(), schemaVersion: 'map-history-preview-base/2' },
      },
      'history-schema/unsupported-schema-version',
    );
    expectBuildCode(
      { base: { ...readBase(), rowsHash: 'abc' } },
      'history-tree-read/invalid-base',
    );
    expectBuildCode(
      { base: { ...readBase(), extra: true } },
      'history-tree-read/invalid-base',
    );
    expectBuildCode(
      { base: { ...readBase(), journalSeq: -1 } },
      'history-tree-read/invalid-base',
    );
  });

  it('gates the result schemaVersion before anything else', () => {
    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [treeFixture('row-1', 1, 'lbid_fi_1')],
    }));
    expectParseCode(
      () => parseHistoryTreeReadResultV1(
        tampered(result, { schemaVersion: 'history-tree-read/2' }),
      ),
      'history-schema/unsupported-schema-version',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, { schemaVersion: undefined })),
      'history-schema/unsupported-schema-version',
    );
  });

  it('rejects a missing base, unknown result keys and missing collections', () => {
    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [treeFixture('row-1', 1, 'lbid_fi_1')],
    }));
    const { base: _base, ...withoutBase } = result;
    expectParseCode(
      () => parseHistoryTreeReadResultV1(withoutBase),
      'history-tree-read/invalid-base',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, { extra: true })),
      'history-tree-read/invalid-result',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, { rows: undefined })),
      'history-tree-read/invalid-result',
    );
  });
});

// =============================================================================
// Deferred canonical rows
// =============================================================================

describe('deferred canonical rows', () => {
  it('keeps the full canonical row and adds an explicit deferred diagnostic', () => {
    const deferred = deferredFixture('deferred-1', 1, 'lbid_fi_de');
    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [],
      deferredRows: [deferred],
    }));

    expect(result.source).toBe('canonical');
    expect(result.rows).toEqual([]);
    expect(result.deferredRows).toHaveLength(1);
    const entry = result.deferredRows[0];
    expect(entry.reason).toBe(HISTORY_TREE_READ_DEFERRED_ROW_REASON);
    expect(entry.treeIndex).toBe(0);
    expect(entry.row.rowKind).toBe('directEdit');
    expect(entry.row.outputs).toHaveLength(1);
    expect(entry.row.outputs[0].output.featureId).toBe(fid('lbid_fi_de'));
    expect(result.order).toEqual([rid('deferred-1')]);
    expect(result.display.map((display) => display.rowId)).toEqual(result.order);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].code).toBe(
      HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE,
    );
    expect(result.diagnostics[0].details?.rowId).toBe('deferred-1');
    expect(result.diagnostics[0].details?.rowKind).toBe('directEdit');
    expect(parseHistoryTreeReadResultV1(result)).toEqual(result);
  });

  it('lets an active canonical consumer depend on a deferred canonical producer', () => {
    const source = deferredFixture('deferred-1', 1, 'lbid_fi_de');
    const consumerCandidate = rowWithOutput('row-2', 2, 'lbid_fi_2', {
      inputs: [
        {
          inputId: 'body',
          sourceRowId: rid('deferred-1'),
          portId: 'body',
          expectedOutputRevision: rev(3),
          expectedKind: 'solid',
        },
      ],
    });
    const consumer = treeRowOf(
      consumerCandidate,
      [mainPortFromSingleOutput(consumerCandidate)],
    );

    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [consumer],
      deferredRows: [source],
    }));

    expect(result.rows.map((entry) => entry.row.rowId)).toEqual([rid('row-2')]);
    expect(result.deferredRows.map((entry) => entry.row.rowId)).toEqual([
      rid('deferred-1'),
    ]);
    // Canonical rows are grouped first, then deferred rows (WP-02 §3.2).
    expect(result.order).toEqual([rid('row-2'), rid('deferred-1')]);
    // Deferred treeIndex is derived from the merged read position.
    expect(result.deferredRows[0].treeIndex).toBe(1);
    expect(validateHistoryTreeReadResultV1(result).ok).toBe(true);
  });

  it('rejects an S2-01 kind or a wrong reason in deferredRows', () => {
    expectBuildCode(
      {
        base: readBase(),
        deferredRows: [
          {
            row: rowWithOutput('row-1', 1, 'lbid_fi_1'),
            treeIndex: 0,
            reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON,
          },
        ],
      },
      'history-tree-read/invalid-deferred-row',
    );
    const deferred = deferredFixture('deferred-1', 1, 'lbid_fi_de');
    expectBuildCode(
      {
        base: readBase(),
        deferredRows: [{ ...deferred, reason: 'other' }],
      },
      'history-tree-read/invalid-deferred-row',
    );
  });

  it('rejects a missing deferred diagnostic or a tampered deferred treeIndex', () => {
    const deferred = deferredFixture('deferred-1', 1, 'lbid_fi_de');
    const result = requireResult(build({
      base: readBase(),
      deferredRows: [deferred],
    }));

    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        diagnostics: result.diagnostics.filter(
          (entry) => entry.code !== HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE,
        ),
      })),
      'history-tree-read/invalid-deferred-row',
    );

    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        deferredRows: result.deferredRows.map((entry) => ({
          ...entry,
          treeIndex: 99,
        })),
      })),
      'history-tree-read/invalid-deferred-row',
    );
  });

  it('shares one canonical historyPosition domain with canonical rows', () => {
    expectBuildCode(
      {
        base: readBase(),
        canonicalRows: [treeFixture('row-1', 1, 'lbid_fi_1')],
        deferredRows: [deferredFixture('deferred-1', 1, 'lbid_fi_de')],
      },
      'history/duplicate-position',
    );
  });
});

// =============================================================================
// Legacy projection boundary
// =============================================================================

describe('legacy FeatureTreeEntry projection', () => {
  it('projects a unique total orderKey order without inventing a base result', () => {
    const projection = projectLegacyFeatureTreeToHistoryTreeReadV1([
      legacyEntry('a', 10, {
        featureInstanceId: fid('lbid_fi_a'),
        stableId: undefined,
      }),
      legacyEntry('b', 20),
      legacyEntry('sk', 30, { featureType: 'sketch' }),
    ]);

    expect(projection.ok).toBe(true);
    expect(projection.code).toBeNull();
    expect(projection.result).toBeNull();
    expect(projection.legacyRows.map((entry) => entry.rowId)).toEqual([
      rid('legacy-feature:lbid_fi_a'),
      rid('legacy-stable:stable-b'),
      rid('legacy-stable:stable-sk'),
    ]);
    expect(projection.order).toEqual(projection.legacyRows.map((entry) => entry.rowId));
    expect(projection.display.map((entry) => entry.rowId)).toEqual(projection.order);

    const featureRow = projection.legacyRows[0];
    expect(featureRow.rowKind).toBe('feature');
    expect(featureRow.legacyMainSynthesized).toBe(true);
    expect(featureRow.ports).toEqual([
      {
        featureId: 'lbid_fi_a',
        featureIdKind: 'featureInstanceId',
        portId: 'main',
        revision: 1,
        kind: 'solid',
        cardinality: { min: 1, max: 1 },
        role: 'main',
      },
    ]);
    const sketchRow = projection.legacyRows[2];
    expect(sketchRow.rowKind).toBe('sketch');
    expect(sketchRow.ports).toEqual([]);
    expect(sketchRow.legacyMainSynthesized).toBe(false);
  });

  it('builds a complete legacy-only read result when a base is supplied', () => {
    const projection = projectLegacyFeatureTreeToHistoryTreeReadV1(
      [legacyEntry('b', 20), legacyEntry('a', 10)],
      readBase(),
    );
    expect(projection.ok).toBe(true);
    const result = projection.result;
    expect(result).not.toBeNull();
    if (result === null) return;

    expect(result.schemaVersion).toBe(HISTORY_TREE_READ_SCHEMA_VERSION);
    expect(result.source).toBe('legacy');
    expect(result.base).toEqual(readBase());
    expect(result.rows).toEqual([]);
    expect(result.deferredRows).toEqual([]);
    expect(result.legacyRows.map((entry) => entry.rowId)).toEqual([
      rid('legacy-stable:stable-a'),
      rid('legacy-stable:stable-b'),
    ]);
    expect(result.order).toEqual(projection.order);
    expect(result.display).toHaveLength(2);
    expect(parseHistoryTreeReadResultV1(result)).toEqual(result);
  });

  it('fails closed on ambiguous orderKey, missing identity and duplicate owners', () => {
    const duplicate = projectLegacyFeatureTreeToHistoryTreeReadV1([
      legacyEntry('a', 10),
      legacyEntry('b', 10),
    ]);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('legacy-unresolved');
    expect(duplicate.diagnostics[0].details?.reason).toBe('duplicate-order-key');
    expect(duplicate.legacyRows).toEqual([]);
    expect(duplicate.result).toBeNull();

    const invalidKey = projectLegacyFeatureTreeToHistoryTreeReadV1([
      legacyEntry('a', Number.NaN),
    ]);
    expect(invalidKey.ok).toBe(false);
    expect(invalidKey.diagnostics[0].details?.reason).toBe('invalid-order-key');

    const missingIdentity = projectLegacyFeatureTreeToHistoryTreeReadV1([
      legacyEntry('a', 1, { stableId: undefined }),
    ]);
    expect(missingIdentity.ok).toBe(false);
    expect(missingIdentity.diagnostics[0].details?.reason).toBe(
      'missing-feature-identity',
    );

    const duplicateOwner = projectLegacyFeatureTreeToHistoryTreeReadV1([
      legacyEntry('a', 1, { stableId: 'stable-same' }),
      legacyEntry('b', 2, { stableId: 'stable-same' }),
    ]);
    expect(duplicateOwner.ok).toBe(false);
    expect(duplicateOwner.diagnostics[0].details?.reason).toBe('duplicate-owner-id');
  });

  it('rejects an invalid base without returning legacy rows', () => {
    const projection = projectLegacyFeatureTreeToHistoryTreeReadV1(
      [legacyEntry('a', 1)],
      { ...readBase(), schemaVersion: 'map-history-preview-base/9' },
    );
    expect(projection.ok).toBe(false);
    expect(projection.code).toBe('history-schema/unsupported-schema-version');
    expect(projection.legacyRows).toEqual([]);
    expect(projection.result).toBeNull();
  });

  it('rejects legacy status/main/rowId tampering in the read result', () => {
    const result = projectLegacyFeatureTreeToHistoryTreeReadV1(
      [legacyEntry('a', 1)],
      readBase(),
    ).result;
    expect(result).not.toBeNull();
    if (result === null) return;

    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        legacyRows: result.legacyRows.map((entry) => ({
          ...entry,
          status: 'pending',
        })),
      })),
      'history-tree-read/invalid-legacy-row',
    );

    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        legacyRows: result.legacyRows.map((entry) => ({
          ...entry,
          rowId: rid('legacy-feature:other'),
        })),
      })),
      'history-tree-read/invalid-legacy-row',
    );

    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        legacyRows: result.legacyRows.map((entry) => ({
          ...entry,
          ports: [],
        })),
      })),
      'history-tree-read/invalid-legacy-row',
    );

    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        legacyRows: result.legacyRows.map((entry) => ({
          ...entry,
          legacyMainSynthesized: false,
        })),
      })),
      'history-tree-read/invalid-legacy-row',
    );

    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        legacyRows: result.legacyRows.map((entry) => ({
          ...entry,
          extra: true,
        })),
      })),
      'history-tree-read/invalid-legacy-row',
    );
  });

  it('classifies canonical + legacy input as mixed and keeps rowId domains apart', () => {
    const canonical = treeFixture('row-1', 1, 'lbid_fi_1');
    const legacy = projectLegacyFeatureTreeToHistoryTreeReadV1([
      legacyEntry('l', 1),
    ]).legacyRows;

    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [canonical],
      legacyRows: legacy,
    }));
    expect(result.source).toBe('mixed');
    expect(result.order).toEqual([rid('row-1'), rid('legacy-stable:stable-l')]);
    expect(result.display.map((entry) => entry.rowId)).toEqual(result.order);
    expect(validateHistoryTreeReadResultV1(result).ok).toBe(true);
  });

  it('rejects a canonical/legacy rowId collision', () => {
    const canonical = treeFixture('legacy-feature:lbid_fi_x', 1, 'lbid_fi_x');
    const legacy = projectLegacyFeatureTreeToHistoryTreeReadV1([
      legacyEntry('x', 1, { featureInstanceId: fid('lbid_fi_x') }),
    ]).legacyRows;

    expectBuildCode(
      {
        base: readBase(),
        canonicalRows: [canonical],
        legacyRows: legacy,
      },
      'history/duplicate-row-id',
    );
  });

  it('rejects duplicate legacy projection positions', () => {
    const result = projectLegacyFeatureTreeToHistoryTreeReadV1(
      [legacyEntry('a', 1), legacyEntry('b', 2)],
      readBase(),
    ).result;
    expect(result).not.toBeNull();
    if (result === null) return;
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        legacyRows: result.legacyRows.map((entry) => ({
          ...entry,
          historyPosition: 1,
        })),
      })),
      'history/duplicate-position',
    );
  });
});

// =============================================================================
// Display-only metadata and order
// =============================================================================

describe('display-only metadata and unified order', () => {
  it('never lets display metadata participate in identity or order', () => {
    const canonical = treeFixture('row-1', 1, 'lbid_fi_1');
    const plain = requireResult(build({
      base: readBase(),
      canonicalRows: [canonical],
    }));
    const labelled = requireResult(build({
      base: readBase(),
      canonicalRows: [canonical],
      display: [
        {
          rowId: rid('row-1'),
          featureType: 'extrude',
          name: 'Renamed Extrude',
          labelKey: 'feature.extrude',
          iconKey: 'icon-extrude',
          visible: true,
          legacyId: '42',
          stableId: 'stable-old',
        },
      ],
    }));

    expect(labelled.order).toEqual(plain.order);
    expect(labelled.rows).toEqual(plain.rows);
    expect(labelled.legacyRows).toEqual(plain.legacyRows);
    expect(labelled.deferredRows).toEqual(plain.deferredRows);
    expect(labelled.display[0].name).toBe('Renamed Extrude');
    expect(labelled.display[0].legacyId).toBe('42');
    expect(parseHistoryTreeReadResultV1(labelled)).toEqual(labelled);
  });

  it('rejects unknown, duplicate or missing display entries', () => {
    const input: HistoryTreeReadBuildInputV1 = {
      base: readBase(),
      canonicalRows: [treeFixture('row-1', 1, 'lbid_fi_1')],
    };
    const result = requireResult(build(input));

    expectBuildCode(
      {
        ...input,
        display: [{ rowId: rid('unknown-row') }],
      },
      'history-tree-read/invalid-display',
    );
    expectBuildCode(
      {
        ...input,
        display: [
          { rowId: rid('row-1'), name: 'A' },
          { rowId: rid('row-1'), name: 'B' },
        ],
      },
      'history-tree-read/invalid-display',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, { display: [] })),
      'history-tree-read/invalid-display',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        display: [{ rowId: rid('row-1'), unknownKey: true }],
      })),
      'history-tree-read/invalid-display',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        display: [
          { rowId: rid('row-1') },
          { rowId: rid('extra-row') },
        ],
      })),
      'history-tree-read/invalid-display',
    );
  });

  it('sorts display by the unified order regardless of input display order', () => {
    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [
        treeFixture('row-2', 2, 'lbid_fi_2'),
        treeFixture('row-1', 1, 'lbid_fi_1'),
      ],
      display: [
        { rowId: rid('row-2'), name: 'Two' },
        { rowId: rid('row-1'), name: 'One' },
      ],
    }));
    expect(result.display.map((entry) => entry.rowId)).toEqual([
      rid('row-1'),
      rid('row-2'),
    ]);
    expect(result.display.map((entry) => entry.name)).toEqual(['One', 'Two']);
  });

  it('rejects a tampered order or source classification', () => {
    const result = requireResult(build({
      base: readBase(),
      canonicalRows: [
        treeFixture('row-1', 1, 'lbid_fi_1'),
        treeFixture('row-2', 2, 'lbid_fi_2'),
      ],
    }));
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        order: [...result.order].reverse(),
      })),
      'history-tree-read/invalid-order',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, {
        order: [rid('row-1')],
      })),
      'history-tree-read/invalid-order',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, { source: 'legacy' })),
      'history-tree-read/invalid-result',
    );
    expectParseCode(
      () => parseHistoryTreeReadResultV1(tampered(result, { source: 'part' })),
      'history-tree-read/invalid-result',
    );
  });
});

// =============================================================================
// Determinism / zero side effects
// =============================================================================

describe('determinism and zero side effects', () => {
  it('does not mutate frozen input and returns fresh objects', () => {
    const canonicalRows = deepFreeze([treeFixture('row-1', 1, 'lbid_fi_1')]);
    const base = deepFreeze(readBase());
    const display = deepFreeze([
      { rowId: rid('row-1'), name: 'Frozen' },
    ]) as readonly HistoryTreeDisplayV1[];
    const input = deepFreeze<HistoryTreeReadBuildInputV1>({
      base,
      canonicalRows,
      display,
      diagnostics: [],
    });
    const before = JSON.stringify(input);

    const first = requireResult(buildHistoryTreeReadResultV1(input));
    const second = requireResult(buildHistoryTreeReadResultV1(input));

    expect(JSON.stringify(input)).toBe(before);
    expect(second).toEqual(first);
    expect(first.rows[0]).not.toBe(canonicalRows[0]);
    expect(first.rows[0].row).not.toBe(canonicalRows[0].row);
    expect(first.base).not.toBe(base);
    expect(first.display[0]).not.toBe(display[0]);
  });

  it('does not mutate frozen legacy entries', () => {
    const entries = deepFreeze([
      legacyEntry('a', 10),
      legacyEntry('b', 20),
    ]);
    const before = JSON.stringify(entries);
    const first = projectLegacyFeatureTreeToHistoryTreeReadV1(entries);
    const second = projectLegacyFeatureTreeToHistoryTreeReadV1(entries);

    expect(JSON.stringify(entries)).toBe(before);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.legacyRows).toEqual(first.legacyRows);
    expect(first.legacyRows[0]).not.toBe(entries[0]);
  });
});

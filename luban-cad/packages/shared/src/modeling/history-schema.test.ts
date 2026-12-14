/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-01 shared history-tree schema tests. Pure unit/contract tests only: no
 * RPC, backend, BIS, iModel, kernel, clock or randomness. They prove the
 * schema slice (row-kind gate, treeIndex/historyPosition independence,
 * feature-owned ports, legacy main, legacy orderKey projection) and never
 * claim product wiring, multi-output execution, history editing, Onshape 1:1
 * or a release.
 */

import { describe, expect, it } from 'vitest';
import type { FeatureTreeEntry } from '../rpc/LubanFeatureRpcInterface.js';
import {
  HISTORY_ROW_KINDS,
  HISTORY_ROW_STATUSES,
  type HistoryRow,
  type OutputRef,
  type RowId,
} from './history-contract.js';
import {
  assertS2HistoryRowKind,
  DEFERRED_HISTORY_ROW_KINDS,
  type DeferredHistoryRowKind,
  HISTORY_PORT_ROLES,
  HISTORY_TREE_SCHEMA_VERSION,
  type HistoryPortV1,
  historyRowKindSupport,
  type HistoryTreeRowV1,
  LEGACY_MAIN_OUTPUT_REVISION,
  LEGACY_MAIN_PORT_ID,
  type LegacyFeatureTreeEntryLike,
  mainPortFromSingleOutput,
  MULTI_PORT_CARDINALITY,
  parseHistoryPortV1,
  parseHistoryTreeRowV1,
  parseHistoryTreeV1,
  projectLegacyFeatureTree,
  S2_01_HISTORY_ROW_KINDS,
  SINGLE_PORT_CARDINALITY,
  validateHistoryTreeRowV1,
  validateHistoryTreeV1,
} from './history-schema.js';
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
  ports: readonly HistoryPortV1[],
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
  treeIndex: number,
  overrides: Partial<HistoryRow> = {},
): HistoryTreeRowV1 {
  const candidate = rowWithOutput(rowId, historyPosition, featureId, overrides);
  return treeRowOf(candidate, [mainPortFromSingleOutput(candidate)], treeIndex);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) deepFreeze(record[key]);
    Object.freeze(value);
  }
  return value;
}

function expectSchemaCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    // Canonical revision/primitives keep their HistoryContractError codes;
    // the S2-01 schema adds its own codes. Both are structured and stable.
    expect(error).toBeInstanceOf(Error);
    expect((error as { code?: string }).code).toBe(code);
    return;
  }
  throw new Error(`Expected structured error ${code}, but no error was thrown`);
}

describe('S2-01 row-kind catalog (nine canonical kinds, four implemented)', () => {
  it('splits the nine ADR-MAP-08 kinds into four supported and five deferred', () => {
    expect(HISTORY_TREE_SCHEMA_VERSION).toBe('map-history-tree-schema/1');
    expect(HISTORY_ROW_KINDS).toHaveLength(9);
    expect(S2_01_HISTORY_ROW_KINDS).toEqual(['feature', 'sketch', 'plane', 'variable']);
    expect(DEFERRED_HISTORY_ROW_KINDS).toEqual([
      'queryVariable',
      'compositePart',
      'derived',
      'mateConnector',
      'directEdit',
    ]);
    expect([...S2_01_HISTORY_ROW_KINDS, ...DEFERRED_HISTORY_ROW_KINDS]).toEqual([
      ...HISTORY_ROW_KINDS,
    ]);

    for (const kind of S2_01_HISTORY_ROW_KINDS) {
      expect(historyRowKindSupport(kind)).toBe('s2-01');
      expect(() => assertS2HistoryRowKind(kind)).not.toThrow();
    }
    for (const kind of DEFERRED_HISTORY_ROW_KINDS) {
      expect(historyRowKindSupport(kind)).toBe('deferred');
      expectSchemaCode(
        () => assertS2HistoryRowKind(kind),
        'history-schema/unsupported-row-kind',
      );
    }
  });

  it('fails closed for unknown row kinds instead of guessing feature', () => {
    expectSchemaCode(() => historyRowKindSupport('part'), 'history/invalid-row-kind');
    expectSchemaCode(() => historyRowKindSupport(undefined), 'history/invalid-row-kind');
  });

  it('accepts every S2-01 row kind and rejects the five deferred kinds explicitly', () => {
    for (const kind of S2_01_HISTORY_ROW_KINDS) {
      const candidate =
        kind === 'feature'
          ? rowWithOutput('row-1', 1, 'lbid_fi_1')
          : row({
            rowId: rid('row-1'),
            historyPosition: 1,
            rowKind: kind,
            featureInstanceId: undefined,
            definition: undefined,
          });
      const ports = kind === 'feature' ? [mainPortFromSingleOutput(candidate)] : [];
      const parsed = parseHistoryTreeRowV1({ row: candidate, treeIndex: 0, ports });
      expect(parsed.row.rowKind).toBe(kind);
      expect(parsed.ports).toHaveLength(kind === 'feature' ? 1 : 0);
    }

    const deferredRows: Record<DeferredHistoryRowKind, HistoryRow> = {
      queryVariable: row({
        rowKind: 'queryVariable',
        featureInstanceId: undefined,
        definition: undefined,
      }),
      compositePart: row({ rowKind: 'compositePart', definition: undefined }),
      derived: row({
        rowKind: 'derived',
        featureInstanceId: undefined,
        definition: undefined,
      }),
      mateConnector: row({ rowKind: 'mateConnector', definition: undefined }),
      directEdit: row({ rowKind: 'directEdit', definition: undefined }),
    };
    for (const kind of DEFERRED_HISTORY_ROW_KINDS) {
      const result = validateHistoryTreeRowV1({
        row: deferredRows[kind],
        treeIndex: 0,
        ports: [],
      });
      expect(result.ok, kind).toBe(false);
      expect(result.code, kind).toBe('history-schema/unsupported-row-kind');
    }
  });
});

describe('tree row round-trip and display projection', () => {
  it('round-trips a canonical feature row plus its main port', () => {
    const feature = rowWithOutput('row-1', 3, 'lbid_fi_1');
    const main = mainPortFromSingleOutput(feature);
    const treeRow = { row: feature, treeIndex: 7, ports: [main] };

    expect(parseHistoryTreeRowV1(treeRow)).toEqual(treeRow);
    expect(validateHistoryTreeRowV1(treeRow).ok).toBe(true);
    expect(main).toEqual({
      featureId: 'lbid_fi_1',
      featureIdKind: 'featureInstanceId',
      portId: 'body',
      revision: rev(3),
      kind: 'solid',
      cardinality: { min: 1, max: 1 },
      role: 'main',
    });
  });

  it('round-trips a two-row producer/consumer tree and orders by historyPosition', () => {
    const source = treeFixture('row-1', 1, 'lbid_fi_1', 9);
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
    const consumer = treeRowOf(
      consumerCandidate,
      [mainPortFromSingleOutput(consumerCandidate)],
      0,
    );

    const result = validateHistoryTreeV1([consumer, source]);
    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.order).toEqual([rid('row-1'), rid('row-2')]);
    expect(result.rows.map((entry) => entry.row.rowId)).toEqual([rid('row-2'), rid('row-1')]);
    expect(parseHistoryTreeV1([source, consumer])).toEqual([source, consumer]);
  });

  it('keeps treeIndex independent from historyPosition and allows duplicates', () => {
    const first = treeFixture('row-1', 1, 'lbid_fi_1', 50);
    const second = treeFixture('row-2', 2, 'lbid_fi_2', 50);
    const third = treeFixture('row-3', 3, 'lbid_fi_3', 1);

    const result = validateHistoryTreeV1([third, first, second]);
    expect(result.ok).toBe(true);
    expect(result.rows.map((entry) => entry.treeIndex)).toEqual([1, 50, 50]);
    expect(result.rows.map((entry) => entry.row.historyPosition)).toEqual([3, 1, 2]);
    // Evaluation order is historyPosition; display order is treeIndex.
    expect(result.order).toEqual([rid('row-1'), rid('row-2'), rid('row-3')]);
  });

  it('rejects negative/fractional treeIndex and sparse port arrays', () => {
    const feature = rowWithOutput('row-1', 1, 'lbid_fi_1');
    const main = mainPortFromSingleOutput(feature);
    expect(validateHistoryTreeRowV1({ row: feature, treeIndex: -1, ports: [main] }).code)
      .toBe('history-schema/invalid-tree-index');
    expect(validateHistoryTreeRowV1({ row: feature, treeIndex: 1.5, ports: [main] }).code)
      .toBe('history-schema/invalid-tree-index');

    const sparsePorts: unknown[] = [];
    sparsePorts[1] = main;
    const sparse = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: sparsePorts,
    });
    expect(sparse.ok).toBe(false);
    expect(sparse.code).toBe('history-schema/invalid-port');
  });
});

describe('feature-owned ports ({featureId, portId, revision})', () => {
  const emptyOutputFeature = (): HistoryRow => rowWithOutput('row-1', 1, 'lbid_fi_1');

  it('accepts single and multi cardinality, main and additional roles', () => {
    const base = mainPortFromSingleOutput(emptyOutputFeature());
    expect(base.cardinality).toEqual(SINGLE_PORT_CARDINALITY);

    const multi = parseHistoryPortV1({
      ...base,
      cardinality: MULTI_PORT_CARDINALITY,
    });
    expect(multi.cardinality).toEqual({ min: 1, max: null });
    expect(parseHistoryPortV1({ ...base, role: 'additional' }).role).toBe('additional');
    expect(HISTORY_PORT_ROLES).toEqual(['main', 'additional']);
    expect(LEGACY_MAIN_PORT_ID).toBe('main');
    expect(LEGACY_MAIN_OUTPUT_REVISION).toBe(1);
  });

  it('rejects invalid cardinality, roles, kinds, revisions and positional ids', () => {
    const base = mainPortFromSingleOutput(emptyOutputFeature());
    for (const cardinality of [
      { min: -1, max: 1 },
      { min: 1, max: 0 },
      { min: 1, max: 1.5 },
      { min: 1 },
      { min: 1, max: 1, extra: true },
    ]) {
      const result = validateHistoryTreeRowV1({
        row: emptyOutputFeature(),
        treeIndex: 0,
        ports: [{ ...base, cardinality }],
      });
      expect(result.ok, JSON.stringify(cardinality)).toBe(false);
      expect(result.code, JSON.stringify(cardinality)).toBe(
        'history-schema/invalid-cardinality',
      );
    }

    for (const [field, value, code] of [
      ['role', 'secondary', 'history-schema/invalid-port'],
      ['kind', 'part', 'history-schema/invalid-port'],
      ['revision', 0, 'output/invalid-revision'],
      ['revision', '3', 'output/invalid-revision'],
      ['revision', undefined, 'output/invalid-revision'],
      ['featureId', '42', 'history-schema/invalid-port'],
      ['featureId', '__proto__', 'history-schema/invalid-port'],
      ['featureId', undefined, 'history-schema/invalid-port'],
      ['portId', undefined, 'history-schema/invalid-port'],
      ['featureIdKind', 'treeId', 'history-schema/invalid-port'],
      ['featureIdKind', undefined, 'history-schema/invalid-port'],
      ['role', undefined, 'history-schema/invalid-port'],
      ['kind', undefined, 'history-schema/invalid-port'],
      ['cardinality', undefined, 'history-schema/invalid-cardinality'],
    ] as const) {
      expectSchemaCode(
        () => parseHistoryPortV1({ ...base, [field]: value }),
        code,
      );
    }
  });

  it('rejects duplicate portIds and duplicate producers on one row', () => {
    const feature = emptyOutputFeature();
    const main = mainPortFromSingleOutput(feature);
    const duplicate = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: [main, { ...main, role: 'additional' }],
    });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('history-schema/duplicate-port');
  });

  it('rejects duplicate producers across rows before canonical duplicate-owner checks', () => {
    const first = treeFixture('row-1', 1, 'lbid_same_feature', 0);
    const second = treeFixture('row-2', 2, 'lbid_same_feature', 0);
    const result = validateHistoryTreeV1([first, second]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history-schema/duplicate-port-producer');
    expect(result.diagnostics[0].details?.firstRowId).toBe('row-1');
    expect(result.diagnostics[0].details?.duplicateRowId).toBe('row-2');
  });

  it('requires one port per output, with matching owner/kind/revision', () => {
    const feature = emptyOutputFeature();
    const main = mainPortFromSingleOutput(feature);

    const missing = validateHistoryTreeRowV1({ row: feature, treeIndex: 0, ports: [] });
    expect(missing.code).toBe('history-schema/port-output-mismatch');

    const extra = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: [main, { ...main, portId: 'extra', role: 'additional' }],
    });
    expect(extra.code).toBe('history-schema/port-output-mismatch');

    const wrongOwner = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: [{ ...main, featureId: 'lbid_other' }],
    });
    expect(wrongOwner.code).toBe('history-schema/port-owner-mismatch');

    const legacyOwner = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: [{ ...main, featureIdKind: 'legacyStableId' }],
    });
    expect(legacyOwner.code).toBe('history-schema/port-owner-mismatch');

    const wrongKind = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: [{ ...main, kind: 'sheet' }],
    });
    expect(wrongKind.code).toBe('history-schema/port-kind-mismatch');

    const wrongRevision = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: [{ ...main, revision: rev(4) }],
    });
    expect(wrongRevision.code).toBe('history-schema/port-revision-mismatch');

    const notMain = validateHistoryTreeRowV1({
      row: feature,
      treeIndex: 0,
      ports: [{ ...main, role: 'additional' }],
    });
    expect(notMain.code).toBe('history-schema/single-output-requires-main');
  });

  it('allows at most one main port on a multi-output row', () => {
    const featureId = 'lbid_fi_multi';
    const multi = row({
      rowId: rid('row-1'),
      historyPosition: 1,
      featureInstanceId: fid(featureId),
      outputs: [
        { portId: 'bodyA', output: outputRef(featureId, { portId: 'bodyA' }), validity: 'valid' },
        { portId: 'bodyB', output: outputRef(featureId, { portId: 'bodyB' }), validity: 'valid' },
      ],
    });
    const portA = mainPortFromSingleOutput(
      row({
        rowId: rid('row-x'),
        featureInstanceId: fid(featureId),
        outputs: [{ portId: 'bodyA', output: outputRef(featureId, { portId: 'bodyA' }), validity: 'valid' }],
      }),
    );
    const portB = { ...portA, portId: 'bodyB' };

    const twoMains = validateHistoryTreeRowV1({
      row: multi,
      treeIndex: 0,
      ports: [portA, portB],
    });
    expect(twoMains.ok).toBe(false);
    expect(twoMains.code).toBe('history-schema/multiple-main-ports');

    const oneMain = validateHistoryTreeRowV1({
      row: multi,
      treeIndex: 0,
      ports: [portA, { ...portB, role: 'additional' }],
    });
    expect(oneMain.ok).toBe(true);
  });

  it('mainPortFromSingleOutput fails closed without an owner or exactly one output', () => {
    expectSchemaCode(
      () => mainPortFromSingleOutput(row({ featureInstanceId: undefined })),
      'history-schema/port-owner-mismatch',
    );
    expectSchemaCode(
      () => mainPortFromSingleOutput(row({ outputs: [] })),
      'history-schema/port-output-mismatch',
    );
  });
});

describe('canonical cross-row history validation', () => {
  it('rejects duplicate rowId and duplicate historyPosition', () => {
    const duplicateRowId = validateHistoryTreeV1([
      treeFixture('row-1', 1, 'lbid_fi_1', 0),
      treeFixture('row-1', 2, 'lbid_fi_2', 1),
    ]);
    expect(duplicateRowId.ok).toBe(false);
    expect(duplicateRowId.code).toBe('history/duplicate-row-id');

    const duplicatePosition = validateHistoryTreeV1([
      treeFixture('row-1', 1, 'lbid_fi_1', 0),
      treeFixture('row-2', 1, 'lbid_fi_2', 1),
    ]);
    expect(duplicatePosition.ok).toBe(false);
    expect(duplicatePosition.code).toBe('history/duplicate-position');
  });

  it('fails closed on missing port, wrong kind/revision and forward references', () => {
    const source = treeFixture('row-1', 1, 'lbid_fi_1', 0);

    const missingPort = validateHistoryTreeV1([
      source,
      treeFixture('row-2', 2, 'lbid_fi_2', 0, {
        inputs: [{ inputId: 'body', sourceRowId: rid('row-1'), portId: 'missing' }],
      }),
    ]);
    expect(missingPort.code).toBe('history/unknown-source-port');

    const wrongKind = validateHistoryTreeV1([
      source,
      treeFixture('row-2', 2, 'lbid_fi_2', 0, {
        inputs: [{
          inputId: 'body',
          sourceRowId: rid('row-1'),
          portId: 'body',
          expectedKind: 'sheet',
        }],
      }),
    ]);
    expect(wrongKind.code).toBe('history/port-type-mismatch');

    const wrongRevision = validateHistoryTreeV1([
      source,
      treeFixture('row-2', 2, 'lbid_fi_2', 0, {
        inputs: [{
          inputId: 'body',
          sourceRowId: rid('row-1'),
          portId: 'body',
          expectedOutputRevision: rev(2),
        }],
      }),
    ]);
    expect(wrongRevision.code).toBe('history/output-revision-mismatch');

    const forward = validateHistoryTreeV1([
      treeFixture('row-1', 1, 'lbid_fi_1', 0, {
        inputs: [{
          inputId: 'body',
          sourceRowId: rid('row-2'),
          portId: 'body',
          expectedOutputRevision: rev(3),
          expectedKind: 'solid',
        }],
      }),
      treeFixture('row-2', 2, 'lbid_fi_2', 0),
    ]);
    expect(forward.code).toBe('history/forward-reference');
  });

  it('does not mutate frozen input and returns new parsed objects', () => {
    const input = deepFreeze([
      treeFixture('row-1', 1, 'lbid_fi_1', 0),
      treeFixture('row-2', 2, 'lbid_fi_2', 0, {
        inputs: [{
          inputId: 'body',
          sourceRowId: rid('row-1'),
          portId: 'body',
          expectedOutputRevision: rev(3),
          expectedKind: 'solid',
        }],
      }),
    ]);
    const before = JSON.stringify(input);

    const result = validateHistoryTreeV1(input);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(input)).toBe(before);
    expect(result.rows[0]).not.toBe(input[0]);
    expect(result.rows[0].row).not.toBe(input[0].row);
  });
});

describe('legacy FeatureTreeEntry / orderKey projection', () => {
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

  it('maps a unique total orderKey order to historyPosition 1..N', () => {
    const result = projectLegacyFeatureTree([
      legacyEntry('entry-30', 30),
      legacyEntry('entry-10', 10),
      legacyEntry('entry-20', 20),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3]);
    expect(result.rows.map((entry) => entry.treeIndex)).toEqual([0, 1, 2]);
    expect(result.rows.map((entry) => entry.featureType)).toEqual([
      'extrude',
      'extrude',
      'extrude',
    ]);
    expect(result.rows.map((entry) => entry.owner.featureId)).toEqual([
      'stable-entry-10',
      'stable-entry-20',
      'stable-entry-30',
    ]);
    expect(result.order).toEqual(result.rows.map((entry) => entry.rowId));
    expect(result.historyPositions['legacy-stable:stable-entry-20']).toBe(2);
  });

  it('derives rowId only from the persistent owner, never entry.id or array index', () => {
    const result = projectLegacyFeatureTree([
      legacyEntry('42', 1, { stableId: 'stable-x' }),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows[0].rowId).toBe(rid('legacy-stable:stable-x'));
    expect(result.rows[0].rowId).not.toBe('42');
    expect(result.rows[0].rowId).not.toBe('legacy-stable:42');
  });

  it('is independent of array order for the same orderKey set', () => {
    const forward = projectLegacyFeatureTree([legacyEntry('a', 10), legacyEntry('b', 20)]);
    const reverse = projectLegacyFeatureTree([legacyEntry('b', 20), legacyEntry('a', 10)]);
    expect(forward.ok && reverse.ok).toBe(true);
    if (!forward.ok || !reverse.ok) return;
    expect(forward.rows).toEqual(reverse.rows);
    expect(forward.order).toEqual(reverse.order);
  });

  it('synthesizes one legacy main port for feature rows', () => {
    const result = projectLegacyFeatureTree([legacyEntry('f1', 1)]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows[0].legacyMainSynthesized).toBe(true);
    expect(result.rows[0].ports).toEqual([{
      featureId: 'stable-f1',
      featureIdKind: 'legacyStableId',
      portId: 'main',
      revision: LEGACY_MAIN_OUTPUT_REVISION,
      kind: 'solid',
      cardinality: { min: 1, max: 1 },
      role: 'main',
    }]);
  });

  it('prefers featureInstanceId over stableId for the port owner and rowId', () => {
    const result = projectLegacyFeatureTree([
      legacyEntry('f1', 1, {
        featureInstanceId: fid('lbid_fi_1'),
        stableId: 'stable-old',
      }),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows[0].rowId).toBe(rid('legacy-feature:lbid_fi_1'));
    expect(result.rows[0].owner).toEqual({
      featureId: 'lbid_fi_1',
      featureIdKind: 'featureInstanceId',
    });
    expect(result.rows[0].ports[0]).toMatchObject({
      featureId: 'lbid_fi_1',
      featureIdKind: 'featureInstanceId',
      portId: 'main',
      role: 'main',
    });
  });

  it('projects sketch/plane/variable rows without synthesizing a body port', () => {
    const result = projectLegacyFeatureTree([
      legacyEntry('sk', 1, { featureType: 'sketch' }),
      legacyEntry('pl', 2, { featureType: 'cPlane' }),
      legacyEntry('v', 3, { featureType: 'variable' }),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map((entry) => entry.rowKind)).toEqual([
      'sketch',
      'plane',
      'variable',
    ]);
    for (const entry of result.rows) {
      expect(entry.ports).toEqual([]);
      expect(entry.legacyMainSynthesized).toBe(false);
    }
  });

  it('fails closed when featureType names a deferred row kind', () => {
    for (const featureType of DEFERRED_HISTORY_ROW_KINDS) {
      const result = projectLegacyFeatureTree([
        legacyEntry('deferred', 1, { featureType }),
      ]);
      expect(result.ok, featureType).toBe(false);
      if (result.ok) continue;
      expect(result.code, featureType).toBe('legacy-unresolved');
      expect(result.diagnostics[0].details?.reason, featureType).toBe(
        'unsupported-row-kind',
      );
    }
  });

  it('projects legacy status without inventing pending or rollback states', () => {
    const result = projectLegacyFeatureTree([
      legacyEntry('ok', 1),
      legacyEntry('suppressed', 2, { suppressed: true, status: 1 }),
      legacyEntry('faulted', 3, { status: 1 }),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map((entry) => entry.status)).toEqual([
      'active',
      'suppressed',
      'faulted',
    ]);
    for (const entry of result.rows) {
      expect(HISTORY_ROW_STATUSES as readonly string[]).toContain(entry.status);
    }
  });

  it('fails the whole projection with legacy-unresolved on ambiguous orderKey', () => {
    const duplicate = projectLegacyFeatureTree([
      legacyEntry('a', 10),
      legacyEntry('b', 10),
    ]);
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) return;
    expect(duplicate.code).toBe('legacy-unresolved');
    expect(duplicate.rows).toEqual([]);
    expect(duplicate.diagnostics[0].details?.reason).toBe('duplicate-order-key');

    for (const orderKey of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const invalid = projectLegacyFeatureTree([legacyEntry('a', orderKey)]);
      expect(invalid.ok, String(orderKey)).toBe(false);
      if (invalid.ok) continue;
      expect(invalid.code, String(orderKey)).toBe('legacy-unresolved');
      expect(invalid.diagnostics[0].details?.reason, String(orderKey)).toBe(
        'invalid-order-key',
      );
    }
  });

  it('fails closed when no persistent identity or duplicate owners exist', () => {
    const missing = projectLegacyFeatureTree([
      legacyEntry('a', 1, { stableId: undefined }),
    ]);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.diagnostics[0].details?.reason).toBe('missing-feature-identity');
    }

    const duplicate = projectLegacyFeatureTree([
      legacyEntry('a', 1, { stableId: 'stable-same' }),
      legacyEntry('b', 2, { stableId: 'stable-same' }),
    ]);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.diagnostics[0].details?.reason).toBe('duplicate-owner-id');
    }
  });

  it('applies a display-only treeIndex override without changing historyPosition', () => {
    const result = projectLegacyFeatureTree(
      [legacyEntry('a', 10), legacyEntry('b', 20), legacyEntry('c', 30)],
      { resolveTreeIndex: (_entry, rank) => 2 - rank },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3]);
    expect(result.rows.map((entry) => entry.treeIndex)).toEqual([2, 1, 0]);
    expect(result.order).toEqual(result.rows.map((entry) => entry.rowId));
  });

  it('rejects an invalid display treeIndex override', () => {
    const result = projectLegacyFeatureTree(
      [legacyEntry('a', 10)],
      { resolveTreeIndex: () => -1 },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.diagnostics[0].details?.reason).toBe('invalid-tree-index');
  });

  it('does not mutate frozen legacy entries', () => {
    const entries = deepFreeze([
      legacyEntry('a', 10),
      legacyEntry('b', 20),
    ]);
    const before = JSON.stringify(entries);
    const result = projectLegacyFeatureTree(entries);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(entries)).toBe(before);
    if (result.ok) expect(result.rows[0]).not.toBe(entries[0]);
  });

  it('accepts the real FeatureTreeEntry type structurally (no RPC import cycle)', () => {
    const rpcEntries: readonly FeatureTreeEntry[] = [
      {
        id: 'f1',
        featureType: 'extrude',
        orderKey: 1,
        suppressed: false,
        status: 0,
        params: {},
        stableId: 'stable-f1',
      },
    ];
    const result = projectLegacyFeatureTree(rpcEntries);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.rows[0].rowId).toBe(rid('legacy-stable:stable-f1'));
  });

  it('handles empty input and non-array input deterministically', () => {
    const empty = projectLegacyFeatureTree([]);
    expect(empty.ok).toBe(true);
    if (empty.ok) {
      expect(empty.rows).toEqual([]);
      expect(empty.order).toEqual([]);
    }

    const bad = projectLegacyFeatureTree(undefined as never);
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('history/invalid-row');
  });
});

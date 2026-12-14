/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 shared 1.92 additive sketch owner / ports / input edges tests
 * (public additive 1.92 slice, default off).
 *
 * These are workspace unit/contract tests only: no RPC, backend, BIS, iModel,
 * kernel, clock, randomness or product flag. They do not claim CCB/ARB
 * approval, interface freeze, product enablement, a capability `full` or any
 * Gate/Stage/release change. The module is re-exported from
 * `src/modeling/index.ts` (and therefore the package root); the public export
 * surface is asserted below.
 */

import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  HISTORY_CONTRACT_VERSION,
  type HistoryRow,
  type OutputRef,
  parseHistoryRow,
  type RowId,
} from './history-contract.js';
import {
  type LegacyHistoryRowV1,
  mainPortFromSingleOutput,
  projectLegacyFeatureTree,
} from './history-schema.js';
import {
  buildHistoryTreeReadResultV1,
  type DeferredHistoryTreeRowV1,
  HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE,
  HISTORY_TREE_READ_DEFERRED_ROW_REASON,
  HISTORY_TREE_READ_SCHEMA_VERSION,
  type HistoryTreeDisplayV1,
  type HistoryTreeReadBaseV1,
  parseHistoryTreeReadResultV1,
} from './history-tree-read.js';
import { HISTORY_PREVIEW_BASE_SCHEMA_VERSION } from './history-preview.js';
import {
  type FeatureInstanceId,
  parseCurveId,
  parseRegionId,
  parseSketchId,
  parseSketchVertexId,
} from './identity.js';
import type { UnpinnedRefScope } from './unpinned-identity.js';
import {
  OUTPUT_REVISION_MAX,
  type OutputRevision,
  parseOutputRevision,
} from './output-revision.js';
import {
  buildHistorySketchTreeReadResultV192,
  HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
  HISTORY_SKETCH_OWNER_SCHEMA_VERSION,
  type HistoryPortV192,
  HistorySketchOwnerContractError,
  type HistorySketchTreeReadBuildInputV192,
  isHistoryPortV192,
  isSketchOutputRefV1,
  isSketchOutputRevision,
  outputRefOwnerKindV192,
  parseHistoryPortV192,
  parseHistoryRowsV192,
  parseHistoryRowV192,
  parseHistorySketchTreeReadResultV192,
  parseHistorySketchTreeRowV192,
  parseSketchOutputRefV1,
  parseSketchOutputRevision,
  SKETCH_OUTPUT_PORT_IDS,
  SKETCH_OUTPUT_PORT_KINDS,
  SKETCH_PORT_CARDINALITY,
  SKETCH_PORT_ROLE,
  type SketchOutputRefV1,
  type SketchOutputRevision,
  validateHistoryRowsV192,
  validateHistorySketchTreeReadResultV192,
  validateHistorySketchTreeRowV192,
} from './history-sketch-owner-v192.js';

// =============================================================================
// Fixtures (real canonical shapes, no semantic mocks)
// =============================================================================

const fid = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const rid = (value: string): RowId => value as RowId;
const rev = (value: number): OutputRevision => parseOutputRevision(value);
const srev = (value: number): SketchOutputRevision => parseSketchOutputRevision(value);

const FEATURE_A = fid(`lbid_${'1'.repeat(32)}`);
const FEATURE_B = fid(`lbid_${'2'.repeat(32)}`);
const FEATURE_C = fid(`lbid_${'3'.repeat(32)}`);
const SKETCH_A = parseSketchId(`lbid_${'a'.repeat(32)}`);
const SKETCH_B = parseSketchId(`lbid_${'b'.repeat(32)}`);

function scope(): UnpinnedRefScope {
  return { documentRef: { documentToken: 'doc-token-1' as never } };
}

function outputRef(
  featureId: FeatureInstanceId,
  overrides: Partial<OutputRef> = {},
): OutputRef {
  return {
    scope: scope(),
    featureId,
    portId: 'body',
    outputRevision: rev(3),
    kind: 'solid',
    ...overrides,
  };
}

const definition = {
  interfaceId: 'luban.extrude',
  version: { paramsVersion: 1, definitionVersion: 1 },
} as const;

function featureRow(overrides: Partial<HistoryRow> & Record<string, unknown> = {}): HistoryRow {
  const featureInstanceId = overrides.featureInstanceId ?? FEATURE_A;
  return {
    rowId: rid('row-feature-a'),
    historyPosition: 1,
    rowKind: 'feature',
    status: 'active',
    featureInstanceId,
    definition,
    inputs: [],
    outputs: [{ portId: 'body', output: outputRef(featureInstanceId), validity: 'valid' }],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

function sketchOutputRefRaw(
  sketchId = SKETCH_A,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    scope: scope(),
    sketchId,
    portId: 'regions',
    outputRevision: srev(1),
    kind: 'region',
    ...overrides,
  };
}

function sketchOutputEntryRaw(
  sketchId = SKETCH_A,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    portId: 'regions',
    output: sketchOutputRefRaw(sketchId),
    validity: 'valid',
    ...overrides,
  };
}

function sketchPortRaw(
  sketchId = SKETCH_A,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    ownerKind: 'sketchId',
    sketchId,
    portId: 'regions',
    revision: srev(1),
    kind: 'region',
    cardinality: { min: 0, max: null },
    role: 'additional',
    ...overrides,
  };
}

function sketchRowRaw(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const sketchId = (overrides.sketchId as SketchIdValue | undefined) ?? SKETCH_A;
  return {
    rowId: rid('row-sketch-a'),
    historyPosition: 1,
    rowKind: 'sketch',
    status: 'active',
    sketchId,
    inputs: [],
    outputs: [sketchOutputEntryRaw(sketchId)],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

type SketchIdValue = typeof SKETCH_A;

/** A canonical feature row that consumes the canonical sketch row above. */
function sketchConsumerRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    rowId: rid('row-extrude-a'),
    historyPosition: 2,
    rowKind: 'feature',
    status: 'active',
    featureInstanceId: FEATURE_B,
    definition,
    inputs: [
      {
        inputId: 'profile',
        sourceRowId: rid('row-sketch-a'),
        portId: 'regions',
        expectedKind: 'region',
        expectedOutputRevision: srev(1),
        sourceRegionRef: {
          regionId: parseRegionId(`lbid_${'c'.repeat(32)}`),
          signature: 'region-signature-1',
          sketchRevision: 1,
        },
      },
    ],
    outputs: [{ portId: 'body', output: outputRef(FEATURE_B), validity: 'valid' }],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

function mixedRows(): Record<string, unknown>[] {
  return [sketchRowRaw(), sketchConsumerRow()];
}

function sketchTreeRowRaw(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { row: sketchRowRaw(), ports: [sketchPortRaw()], ...overrides };
}

function consumerTreeRowRaw(): Record<string, unknown> {
  const row = sketchConsumerRow() as unknown as HistoryRow;
  return { row, ports: [mainPortFromSingleOutput(row)] };
}

/** V1-shaped pinned read base. */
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

/** A deferred canonical row (directEdit) exactly as the V1 envelope carries it. */
function deferredEntryRaw(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    row: {
      rowId: rid('row-deferred-a'),
      historyPosition: 3,
      rowKind: 'directEdit',
      status: 'active',
      featureInstanceId: FEATURE_C,
      inputs: [],
      outputs: [{ portId: 'body', output: outputRef(FEATURE_C), validity: 'valid' }],
      suppression: null,
      rollback: { clipped: false },
    },
    treeIndex: 0,
    reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON,
    ...overrides,
  };
}

/** A legacy v1 sketch projection row (`legacy-stable:` owner, no ports). */
function legacySketchRow(stableId = 'stable-sketch-1'): LegacyHistoryRowV1 {
  const projection = projectLegacyFeatureTree([
    {
      id: 'legacy-sketch-entry',
      featureType: 'sketch',
      orderKey: 10,
      suppressed: false,
      status: 0,
      params: {},
      stableId,
    },
  ]);
  if (!projection.ok || projection.rows.length !== 1) {
    throw new Error('legacy sketch fixture must project');
  }
  return projection.rows[0];
}

/** A legacy v1 feature projection row with a chosen canonical owner id. */
function legacyFeatureRow(featureInstanceId: FeatureInstanceId): LegacyHistoryRowV1 {
  const projection = projectLegacyFeatureTree([
    {
      id: 'legacy-feature-entry',
      featureType: 'extrude',
      orderKey: 10,
      suppressed: false,
      status: 0,
      params: {},
      featureInstanceId,
    },
  ]);
  if (!projection.ok || projection.rows.length !== 1) {
    throw new Error('legacy feature fixture must project');
  }
  return projection.rows[0];
}

function expectBuildCodeV192(input: unknown, code: string): void {
  const result = buildHistorySketchTreeReadResultV192(
    input as HistorySketchTreeReadBuildInputV192,
  );
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
  expect(result.result).toBeUndefined();
  expect(result.diagnostics).toHaveLength(1);
}

function requireBuildV192(input: HistorySketchTreeReadBuildInputV192) {
  const built = buildHistorySketchTreeReadResultV192(input);
  expect(built.ok).toBe(true);
  const result = built.result;
  if (result === undefined) throw new Error('fixture must build');
  return result;
}

function expectCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect((error as { code?: string }).code).toBe(code);
    return;
  }
  throw new Error(`Expected structured error ${code}, but no error was thrown`);
}

function expectRowsFailureCode(rows: unknown, code: string): void {
  const result = validateHistoryRowsV192(rows);
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
}

// =============================================================================
// Vocabulary / constants
// =============================================================================

describe('1.92 sketch vocabulary', () => {
  it('uses the honest sketch kind vocabulary and fixed port classes', () => {
    expect(SKETCH_OUTPUT_PORT_KINDS).toEqual(['region', 'curve', 'wire', 'point']);
    expect(SKETCH_OUTPUT_PORT_IDS).toEqual(['regions', 'curves', 'wires', 'points']);
    expect(SKETCH_PORT_CARDINALITY).toEqual({ min: 0, max: null });
    expect(SKETCH_PORT_ROLE).toBe('additional');
  });

  it('parses a sketch output ref and a sketch port with zero main', () => {
    const ref = parseSketchOutputRefV1(sketchOutputRefRaw());
    expect(ref).toMatchObject({
      sketchId: SKETCH_A,
      portId: 'regions',
      outputRevision: srev(1),
      kind: 'region',
    });

    const port = parseHistoryPortV192(sketchPortRaw());
    expect(port).toMatchObject({
      ownerKind: 'sketchId',
      sketchId: SKETCH_A,
      portId: 'regions',
      kind: 'region',
      role: 'additional',
      cardinality: { min: 0, max: null },
    });

    for (const [portId, kind] of [
      ['curves', 'curve'],
      ['wires', 'wire'],
      ['points', 'point'],
    ] as const) {
      expect(
        parseSketchOutputRefV1(
          sketchOutputRefRaw(SKETCH_A, { portId, kind }),
        ),
      ).toMatchObject({ portId, kind });
      expect(
        parseHistoryPortV192(sketchPortRaw(SKETCH_A, { portId, kind })),
      ).toMatchObject({ portId, kind });
    }
  });
});

// =============================================================================
// SketchOutputRevision (D-EX-2 independent brand)
// =============================================================================

describe('SketchOutputRevision (independent brand)', () => {
  it('accepts canonical positive integers within the shared revision bound', () => {
    expect(parseSketchOutputRevision(1)).toBe(1);
    expect(parseSketchOutputRevision(OUTPUT_REVISION_MAX)).toBe(OUTPUT_REVISION_MAX);
    expect(isSketchOutputRevision(1)).toBe(true);
    expect(isSketchOutputRevision(OUTPUT_REVISION_MAX)).toBe(true);
  });

  it('rejects non-canonical/out-of-range revisions with the stable sketch code', () => {
    for (const bad of [
      0,
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      OUTPUT_REVISION_MAX + 1,
      '1',
      null,
      undefined,
    ]) {
      expectCode(
        () => parseSketchOutputRevision(bad),
        'history/sketch-invalid-output-revision',
      );
      expect(isSketchOutputRevision(bad)).toBe(false);
    }
    expectCode(
      () => parseSketchOutputRevision(Number.MAX_SAFE_INTEGER + 1),
      'history/sketch-invalid-output-revision',
    );
  });

  it('is a distinct compile-time domain from the feature OutputRevision', () => {
    // Both brands are positive numbers at runtime, so this is a type-level
    // assertion: the domains must never be interchangeable.
    expectTypeOf<SketchOutputRevision>().not.toEqualTypeOf<OutputRevision>();
    expectTypeOf<SketchOutputRefV1['outputRevision']>().toEqualTypeOf<SketchOutputRevision>();
    expectTypeOf<HistoryPortV192['revision']>().toEqualTypeOf<SketchOutputRevision>();
    // Stable failure is a structured contract error, not a bare code string.
    expect(() => parseSketchOutputRevision(0)).toThrow(HistorySketchOwnerContractError);
    expectCode(
      () => parseSketchOutputRevision(0),
      'history/sketch-invalid-output-revision',
    );
  });
});

// =============================================================================
// Output/port union validation
// =============================================================================

describe('1.92 output union validation', () => {
  it('discriminates feature vs sketch owners explicitly', () => {
    const featureRef = outputRef(FEATURE_A);
    const sketchRef = parseSketchOutputRefV1(sketchOutputRefRaw());
    expect(outputRefOwnerKindV192(featureRef)).toBe('featureInstanceId');
    expect(outputRefOwnerKindV192(sketchRef)).toBe('sketchId');
    expect(isSketchOutputRefV1(sketchRef)).toBe(true);
    expect(isSketchOutputRefV1(featureRef)).toBe(false);
  });

  it('validates sketch ports and rejects feature-owned ports', () => {
    const port = {
      featureIdKind: 'featureInstanceId',
      featureId: FEATURE_A,
      portId: 'body',
      revision: rev(1),
      kind: 'solid',
      cardinality: { min: 1, max: 1 },
      role: 'main',
    };
    expect(isHistoryPortV192(port)).toBe(false);
    expect(isHistoryPortV192(sketchPortRaw())).toBe(true);
  });
});

// =============================================================================
// Old 1.91 data
// =============================================================================

describe('1.91 data keeps its semantics under 1.92', () => {
  it('parses a legacy feature row exactly like the canonical 1.91 parser', () => {
    const raw = featureRow();
    const parsedV192 = parseHistoryRowV192(raw);
    const parsedV191 = parseHistoryRow(raw);
    expect(parsedV192).toEqual(parsedV191);
    expect('sketchId' in parsedV192).toBe(false);
    expect(HISTORY_CONTRACT_VERSION).toBe('map-history-contract/1');
  });

  it('round-trips old 1.91 data through JSON without upgrading it', () => {
    const rows = [featureRow()];
    const roundTripped = JSON.parse(JSON.stringify(rows)) as unknown;
    const first = validateHistoryRowsV192(rows);
    const second = validateHistoryRowsV192(roundTripped);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(second.rows).toEqual(first.rows);
    expect(second.order).toEqual(first.order);
    expect(second.historyPositions).toEqual(first.historyPositions);
    for (const row of second.rows) expect('sketchId' in row).toBe(false);
  });

  it('keeps the canonical cross-row codes for old invalid data', () => {
    expectCode(
      () => parseHistoryRowV192(featureRow({ featureInstanceId: undefined })),
      'history/missing-feature-instance-id',
    );
    const duplicateOwner = [
      featureRow(),
      featureRow({
        rowId: rid('row-feature-b'),
        historyPosition: 2,
        outputs: [],
      }),
    ];
    expectRowsFailureCode(duplicateOwner, 'history/duplicate-feature-instance-id');
    expectCode(
      () => parseHistoryRowV192(featureRow({ status: 'active', rollback: { clipped: true, cursorRevision: rev(1) } })),
      'history/status-mismatch',
    );
  });

  it('accepts a feature-only tree with the unchanged 1.91 port rules', () => {
    const rawRow = featureRow();
    const treeRow = {
      row: rawRow,
      ports: [mainPortFromSingleOutput(rawRow)],
    };
    const parsed = parseHistorySketchTreeRowV192(treeRow);
    expect(parsed.row.rowKind).toBe('feature');
    expect(parsed.ports).toHaveLength(1);
    expect(parsed.ports[0]).toMatchObject({
      featureIdKind: 'featureInstanceId',
      featureId: FEATURE_A,
      portId: 'body',
      role: 'main',
    });

    const built = buildHistorySketchTreeReadResultV192({
      base: readBase(),
      canonicalRows: [{ row: rawRow, ports: [mainPortFromSingleOutput(rawRow)] }],
    });
    expect(built.ok).toBe(true);
    expect(built.result?.schemaVersion).toBe('history-tree-read/2');
    expect(built.result?.contractVersion).toBe('map-history-sketch-owner/1');
    expect(built.result?.rows).toHaveLength(1);
    expect(built.result?.source).toBe('canonical');
  });

  it('keeps the single-output main rule for feature rows', () => {
    const rawRow = featureRow();
    const port = mainPortFromSingleOutput(rawRow);
    expectCode(
      () =>
        parseHistorySketchTreeRowV192({
          row: rawRow,
          ports: [{ ...port, role: 'additional' }],
        }),
      'history-schema/single-output-requires-main',
    );
  });

  it('keeps deferred row kinds outside the 1.92 tree slice', () => {
    const deferred = featureRow({
      rowKind: 'directEdit',
      outputs: [],
      definition: undefined,
    });
    const parsedRow = parseHistoryRowV192(deferred);
    expect(parsedRow.rowKind).toBe('directEdit');
    expectCode(
      () => parseHistorySketchTreeRowV192({ row: deferred, ports: [] }),
      'history-schema/unsupported-row-kind',
    );
  });
});

// =============================================================================
// Sketch owner / outputs
// =============================================================================

describe('canonical sketch owner (exactly one)', () => {
  it('parses a sketch row with sketchId and sketch outputs', () => {
    const parsed = parseHistoryRowV192(sketchRowRaw());
    expect(parsed.rowKind).toBe('sketch');
    expect(parsed.sketchId).toBe(SKETCH_A);
    expect(parsed.featureInstanceId).toBeUndefined();
    expect(parsed.outputs).toHaveLength(1);
    expect(parsed.outputs[0].output).toMatchObject({
      sketchId: SKETCH_A,
      portId: 'regions',
      outputRevision: srev(1),
      kind: 'region',
    });
  });

  it('allows a sketch row with no outputs but a sketchId (pending/faulted shape)', () => {
    const parsed = parseHistoryRowV192(sketchRowRaw({ outputs: [] }));
    expect(parsed.sketchId).toBe(SKETCH_A);
    expect(parsed.outputs).toEqual([]);
  });

  it('rejects a canonical sketch row without sketchId (legacy sketch)', () => {
    expectCode(
      () => parseHistoryRowV192(sketchRowRaw({ sketchId: undefined })),
      'history/sketch-missing-id',
    );
  });

  it('rejects a legacy projection row as a canonical row', () => {
    const projection = projectLegacyFeatureTree([
      {
        id: 'legacy-sketch-1',
        featureType: 'sketch',
        orderKey: 1,
        suppressed: false,
        status: 0,
        params: {},
        stableId: 'legacy-stable-1',
      },
    ]);
    expect(projection.ok).toBe(true);
    if (!projection.ok) return;
    expect(projection.rows[0].rowKind).toBe('sketch');
    // The legacy read shape is not a canonical row: its extra fields (for
    // example treeIndex) are rejected by the canonical row parser.
    expectCode(
      () => parseHistoryRowV192(projection.rows[0]),
      'history/invalid-row',
    );
  });

  it('rejects a sketch row that also carries featureInstanceId', () => {
    expectCode(
      () =>
        parseHistoryRowV192(
          sketchRowRaw({ featureInstanceId: FEATURE_A, outputs: [] }),
        ),
      'history/sketch-row-feature-owner',
    );
  });

  it('rejects sketchId on a non-sketch row', () => {
    expectCode(
      () => parseHistoryRowV192({ ...featureRow(), sketchId: SKETCH_A }),
      'history/sketch-non-sketch-row-owner',
    );
  });

  it('rejects a feature output on a sketch row', () => {
    expectCode(
      () =>
        parseHistoryRowV192(
          sketchRowRaw({
            outputs: [
              {
                portId: 'main',
                output: outputRef(FEATURE_A),
                validity: 'valid',
              },
            ],
          }),
        ),
      'history/sketch-feature-output-on-sketch-row',
    );
  });

  it('rejects a sketch output on a non-sketch row', () => {
    expectCode(
      () =>
        parseHistoryRowV192(
          featureRow({
            outputs: [
              {
                portId: 'regions',
                output: sketchOutputRefRaw() as never,
                validity: 'valid',
              },
            ],
          }),
        ),
      'history/sketch-output-on-non-sketch-row',
    );
  });

  it('rejects a sketch output owned by a different sketchId', () => {
    expectCode(
      () =>
        parseHistoryRowV192(
          sketchRowRaw({ outputs: [sketchOutputEntryRaw(SKETCH_B)] }),
        ),
      'history/sketch-output-owner-mismatch',
    );
  });

  it('rejects duplicate sketch output ports and non-active valid outputs', () => {
    expectCode(
      () =>
        parseHistoryRowV192(
          sketchRowRaw({
            outputs: [sketchOutputEntryRaw(), sketchOutputEntryRaw()],
          }),
        ),
      'history/duplicate-output-port',
    );
    expectCode(
      () =>
        parseHistoryRowV192(
          sketchRowRaw({
            status: 'suppressed',
            suppression: { cause: 'user' },
          }),
        ),
      'history/status-mismatch',
    );
  });

  it('rejects a duplicate sketchId across the tree', () => {
    expectRowsFailureCode(
      [
        sketchRowRaw(),
        sketchRowRaw({
          rowId: rid('row-sketch-b'),
          historyPosition: 2,
        }),
      ],
      'history/sketch-duplicate-id',
    );
  });

  it('rejects unknown output kinds and unknown output keys', () => {
    expectCode(
      () =>
        parseSketchOutputRefV1(
          sketchOutputRefRaw(SKETCH_A, { kind: 'solid' }),
        ),
      'history/sketch-invalid-output',
    );
    expectCode(
      () =>
        parseSketchOutputRefV1({
          ...sketchOutputRefRaw(),
          ownerKind: 'sketchId',
        }),
      'history/sketch-invalid-output',
    );
  });

  it('rejects unknown sketch port owners, kinds, roles and cardinality', () => {
    expectCode(
      () =>
        parseHistoryPortV192(
          sketchPortRaw(SKETCH_A, { ownerKind: 'featureInstanceId' }),
        ),
      'history/sketch-port-owner-mismatch',
    );
    expectCode(
      () => parseHistoryPortV192(sketchPortRaw(SKETCH_A, { kind: 'solid' })),
      'history/sketch-invalid-port',
    );
    expectCode(
      () => parseHistoryPortV192(sketchPortRaw(SKETCH_A, { portId: 'bodies' })),
      'history/sketch-invalid-port',
    );
    expectCode(
      () => parseHistoryPortV192(sketchPortRaw(SKETCH_A, { role: 'main' })),
      'history/sketch-invalid-port',
    );
    expectCode(
      () =>
        parseHistoryPortV192(
          sketchPortRaw(SKETCH_A, { cardinality: { min: 1, max: null } }),
        ),
      'history/sketch-invalid-port',
    );
  });
});

// =============================================================================
// Feature -> sketch input edges
// =============================================================================

describe('feature -> sketch input edges', () => {
  it('accepts a mixed feature+sketch canonical row list', () => {
    const result = validateHistoryRowsV192(mixedRows());
    expect(result.ok).toBe(true);
    expect(result.rows.map((row) => row.rowKind)).toEqual(['sketch', 'feature']);
    expect(result.order).toEqual([rid('row-sketch-a'), rid('row-extrude-a')]);
    expect(result.rows[1].inputs[0]).toMatchObject({
      expectedKind: 'region',
      expectedOutputRevision: srev(1),
      sourceRegionRef: { signature: 'region-signature-1', sketchRevision: 1 },
    });
  });

  it('parses rows with sketch input edges through the public row parser', () => {
    const rows = parseHistoryRowsV192(mixedRows());
    expect(rows).toHaveLength(2);
    expect(rows[1].inputs[0].sourceRegionRef?.regionId).toBe(
      parseRegionId(`lbid_${'c'.repeat(32)}`),
    );
  });

  it('rejects a persistent sketch edge without an explicit revision pin', () => {
    const consumer = sketchConsumerRow();
    const inputs = consumer.inputs as Array<Record<string, unknown>>;
    delete inputs[0].expectedOutputRevision;
    expectRowsFailureCode(
      [sketchRowRaw(), consumer],
      'history/sketch-missing-output-revision-pin',
    );
  });

  it('rejects a revision pin that does not match the sketch output', () => {
    const consumer = sketchConsumerRow();
    (consumer.inputs as Array<Record<string, unknown>>)[0].expectedOutputRevision = srev(2);
    expectRowsFailureCode(
      [sketchRowRaw(), consumer],
      'history/output-revision-mismatch',
    );
  });

  it('rejects an unknown sketch source port', () => {
    const consumer = sketchConsumerRow();
    (consumer.inputs as Array<Record<string, unknown>>)[0].portId = 'curves';
    expectRowsFailureCode(
      [sketchRowRaw(), consumer],
      'history/unknown-source-port',
    );
  });

  it('rejects a mismatched expectedKind on a sketch edge', () => {
    const consumer = sketchConsumerRow();
    (consumer.inputs as Array<Record<string, unknown>>)[0].expectedKind = 'curve';
    expectRowsFailureCode(
      [sketchRowRaw(), consumer],
      'history/port-type-mismatch',
    );
  });

  it('rejects mismatched item/port kinds', () => {
    const curvesRow = sketchRowRaw({
      outputs: [
        sketchOutputEntryRaw(SKETCH_A, {
          portId: 'curves',
          output: sketchOutputRefRaw(SKETCH_A, {
            portId: 'curves',
            kind: 'curve',
          }),
        }),
      ],
    });
    const consumer = sketchConsumerRow();
    const input = (consumer.inputs as Array<Record<string, unknown>>)[0];
    input.portId = 'curves';
    input.expectedKind = 'curve';
    expectRowsFailureCode(
      [curvesRow, consumer],
      'history/sketch-source-item-kind-mismatch',
    );
  });

  it('rejects a sourceInstancePath on a sketch edge', () => {
    const consumer = sketchConsumerRow();
    (consumer.inputs as Array<Record<string, unknown>>)[0].sourceInstancePath = {
      segments: [{ featureInstanceId: FEATURE_A, origin: 'pattern' }],
    };
    expectRowsFailureCode(
      [sketchRowRaw(), consumer],
      'history/sketch-source-instance-path',
    );
  });

  it('rejects sketch item fields on a feature source', () => {
    const sourceFeature = featureRow();
    const consumer = sketchConsumerRow({
      rowId: rid('row-extrude-b'),
      featureInstanceId: FEATURE_C,
      outputs: [{ portId: 'body', output: outputRef(FEATURE_C), validity: 'valid' }],
    });
    const input = (consumer.inputs as Array<Record<string, unknown>>)[0];
    input.sourceRowId = rid('row-feature-a');
    input.portId = 'body';
    input.expectedKind = 'solid';
    input.expectedOutputRevision = rev(3);
    expectRowsFailureCode(
      [sourceFeature, consumer],
      'history/sketch-item-on-feature-source',
    );
  });

  it('rejects a sketch expectedKind on a feature source', () => {
    const sourceFeature = featureRow();
    const consumer = sketchConsumerRow({
      rowId: rid('row-extrude-b'),
      featureInstanceId: FEATURE_C,
      outputs: [{ portId: 'body', output: outputRef(FEATURE_C), validity: 'valid' }],
    });
    const input = (consumer.inputs as Array<Record<string, unknown>>)[0];
    input.sourceRowId = rid('row-feature-a');
    input.portId = 'body';
    input.expectedKind = 'region';
    input.expectedOutputRevision = rev(3);
    delete input.sourceRegionRef;
    expectRowsFailureCode(
      [sourceFeature, consumer],
      'history/sketch-expected-kind-owner-mismatch',
    );
  });

  it('rejects self and forward sketch edges', () => {
    const selfEdge = sketchRowRaw({
      inputs: [
        {
          inputId: 'self',
          sourceRowId: rid('row-sketch-a'),
          portId: 'regions',
          expectedKind: 'region',
          expectedOutputRevision: srev(1),
        },
      ],
    });
    expectRowsFailureCode([selfEdge], 'history/self-reference');

    const consumer = sketchConsumerRow({ historyPosition: 1 });
    const sketch = sketchRowRaw({ historyPosition: 2 });
    expectRowsFailureCode([sketch, consumer], 'history/forward-reference');
  });

  it('keeps the canonical active-source rules for sketch sources', () => {
    const suppressedSketch = sketchRowRaw({
      status: 'suppressed',
      suppression: { cause: 'user' },
      outputs: [sketchOutputEntryRaw(SKETCH_A, { validity: 'suppressed' })],
    });
    expectRowsFailureCode(
      [suppressedSketch, sketchConsumerRow()],
      'history/source-not-active',
    );

    const staleSketch = sketchRowRaw({
      outputs: [sketchOutputEntryRaw(SKETCH_A, { validity: 'stale' })],
    });
    expectRowsFailureCode(
      [staleSketch, sketchConsumerRow()],
      'history/source-output-invalid',
    );
  });

  it('rejects two item selectors on one edge', () => {
    const consumer = sketchConsumerRow();
    const input = (consumer.inputs as Array<Record<string, unknown>>)[0];
    input.sourceCurveId = parseCurveId(`lbid_${'d'.repeat(32)}`);
    expectCode(
      () => parseHistoryRowV192(consumer),
      'history/sketch-invalid-source-item-ref',
    );
  });

  it('validates curve and vertex selectors on matching ports', () => {
    const curvesRow = sketchRowRaw({
      outputs: [
        sketchOutputEntryRaw(SKETCH_A, {
          portId: 'curves',
          output: sketchOutputRefRaw(SKETCH_A, { portId: 'curves', kind: 'curve' }),
        }),
      ],
    });
    const curveConsumer = sketchConsumerRow({
      inputs: [
        {
          inputId: 'path',
          sourceRowId: rid('row-sketch-a'),
          portId: 'curves',
          expectedKind: 'curve',
          expectedOutputRevision: srev(1),
          sourceCurveId: parseCurveId(`lbid_${'d'.repeat(32)}`),
        },
      ],
    });
    const curveResult = validateHistoryRowsV192([curvesRow, curveConsumer]);
    expect(curveResult.ok).toBe(true);
    expect(curveResult.rows[1].inputs[0].sourceCurveId).toBe(
      parseCurveId(`lbid_${'d'.repeat(32)}`),
    );

    const pointsRow = sketchRowRaw({
      outputs: [
        sketchOutputEntryRaw(SKETCH_A, {
          portId: 'points',
          output: sketchOutputRefRaw(SKETCH_A, { portId: 'points', kind: 'point' }),
        }),
      ],
    });
    const pointConsumer = sketchConsumerRow({
      inputs: [
        {
          inputId: 'position',
          sourceRowId: rid('row-sketch-a'),
          portId: 'points',
          expectedKind: 'point',
          expectedOutputRevision: srev(1),
          sourceVertexId: parseSketchVertexId(`lbid_${'e'.repeat(32)}`),
        },
      ],
    });
    const pointResult = validateHistoryRowsV192([pointsRow, pointConsumer]);
    expect(pointResult.ok).toBe(true);
    expect(pointResult.rows[1].inputs[0].sourceVertexId).toBe(
      parseSketchVertexId(`lbid_${'e'.repeat(32)}`),
    );
  });
});

// =============================================================================
// Tree rows / ports / read result
// =============================================================================

describe('1.92 tree rows and ports', () => {
  it('projects one sketch port per sketch output', () => {
    const treeRow = parseHistorySketchTreeRowV192(sketchTreeRowRaw());
    expect(treeRow.row.sketchId).toBe(SKETCH_A);
    expect(treeRow.ports).toHaveLength(1);
    expect(treeRow.ports[0]).toMatchObject({
      ownerKind: 'sketchId',
      sketchId: SKETCH_A,
      portId: 'regions',
      revision: srev(1),
      kind: 'region',
      cardinality: { min: 0, max: null },
      role: 'additional',
    });
  });

  it('rejects missing, extra and mismatched sketch ports', () => {
    expectCode(
      () => parseHistorySketchTreeRowV192({ row: sketchRowRaw(), ports: [] }),
      'history/sketch-port-output-mismatch',
    );
    expectCode(
      () =>
        parseHistorySketchTreeRowV192({
          row: sketchRowRaw(),
          ports: [sketchPortRaw(SKETCH_A, { portId: 'curves', kind: 'curve' })],
        }),
      'history/sketch-port-output-mismatch',
    );
    expectCode(
      () =>
        parseHistorySketchTreeRowV192({
          row: sketchRowRaw(),
          ports: [sketchPortRaw(SKETCH_B)],
        }),
      'history/sketch-port-owner-mismatch',
    );
    expectCode(
      () =>
        parseHistorySketchTreeRowV192({
          row: sketchRowRaw(),
          ports: [sketchPortRaw(SKETCH_A, { revision: srev(2) })],
        }),
      'history-schema/port-revision-mismatch',
    );
  });

  it('rejects feature ports on sketch rows and sketch ports on feature rows', () => {
    const rawFeature = featureRow();
    expectCode(
      () =>
        parseHistorySketchTreeRowV192({
          row: sketchRowRaw(),
          ports: [mainPortFromSingleOutput(rawFeature)],
        }),
      'history/sketch-port-owner-mismatch',
    );
    expectCode(
      () =>
        parseHistorySketchTreeRowV192({
          row: rawFeature,
          ports: [sketchPortRaw()],
        }),
      'history/sketch-port-owner-mismatch',
    );
  });

  it('builds and strictly re-parses a mixed feature+sketch read result', () => {
    const rows = [consumerTreeRowRaw(), sketchTreeRowRaw()];
    const built = buildHistorySketchTreeReadResultV192({
      base: readBase(),
      canonicalRows: rows,
    });
    expect(built.ok).toBe(true);
    const result = built.result;
    expect(result).toBeDefined();
    if (result === undefined) return;
    expect(result.schemaVersion).toBe('history-tree-read/2');
    expect(result.contractVersion).toBe('map-history-sketch-owner/1');
    expect(result.order).toEqual([rid('row-sketch-a'), rid('row-extrude-a')]);
    expect(result.rows.map((treeRow) => treeRow.row.rowKind)).toEqual([
      'sketch',
      'feature',
    ]);

    const reparsed = parseHistorySketchTreeReadResultV192(result);
    expect(reparsed).toEqual(result);

    const envelope = validateHistorySketchTreeReadResultV192(result);
    expect(envelope.ok).toBe(true);
    expect(envelope.result).toEqual(result);
  });

  it('rejects read results with a foreign schema/contract version', () => {
    const built = buildHistorySketchTreeReadResultV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw()],
    });
    expect(built.ok).toBe(true);
    const result = built.result;
    if (result === undefined) throw new Error('fixture must build');
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          schemaVersion: 'history-tree-read/1',
        }),
      'history/sketch-unsupported-schema-version',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          contractVersion: 'map-history-sketch-owner/2',
        }),
      'history/sketch-unsupported-schema-version',
    );
  });

  it('rejects a read-result order that is not canonical historyPosition order', () => {
    const built = buildHistorySketchTreeReadResultV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw(), consumerTreeRowRaw()],
    });
    const result = built.result;
    if (result === undefined) throw new Error('fixture must build');
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          order: [...result.order].reverse(),
        }),
      'history/sketch-invalid-order',
    );
  });

  it('rejects a cross-row-invalid sketch read result', () => {
    const consumer = sketchConsumerRow();
    const inputs = consumer.inputs as Array<Record<string, unknown>>;
    delete inputs[0].expectedOutputRevision;
    const built = buildHistorySketchTreeReadResultV192({
      base: readBase(),
      canonicalRows: [
        sketchTreeRowRaw(),
        { row: consumer, ports: [mainPortFromSingleOutput(consumer as unknown as HistoryRow)] },
      ],
    });
    expect(built.ok).toBe(false);
    expect(built.code).toBe('history/sketch-missing-output-revision-pin');
  });

  it('validates tree rows as result-style envelopes', () => {
    const ok = validateHistorySketchTreeRowV192(sketchTreeRowRaw());
    expect(ok.ok).toBe(true);
    const bad = validateHistorySketchTreeRowV192({ row: sketchRowRaw(), ports: [] });
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('history/sketch-port-output-mismatch');
  });
});

// =============================================================================
// 1.92 read envelope (V1-aligned)
// =============================================================================

describe('1.92 read envelope (base/deferred/legacy/display/diagnostics/source)', () => {
  it('builds a canonical-only V2 result with every V1 envelope member', () => {
    const result = requireBuildV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw(), consumerTreeRowRaw()],
    });
    expect(result.schemaVersion).toBe('history-tree-read/2');
    expect(result.contractVersion).toBe('map-history-sketch-owner/1');
    expect(result.base).toEqual(readBase());
    expect(result.rows.map((treeRow) => treeRow.row.rowKind)).toEqual([
      'sketch',
      'feature',
    ]);
    expect(result.deferredRows).toEqual([]);
    expect(result.legacyRows).toEqual([]);
    expect(result.order).toEqual([rid('row-sketch-a'), rid('row-extrude-a')]);
    expect(result.display).toEqual([
      { rowId: rid('row-sketch-a') },
      { rowId: rid('row-extrude-a') },
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(result.source).toBe('canonical');
    expect(parseHistorySketchTreeReadResultV192(result)).toEqual(result);
    expect(validateHistorySketchTreeReadResultV192(result).ok).toBe(true);
  });

  it('builds a mixed canonical + deferred + legacy result with V1 ordering', () => {
    const legacy = legacySketchRow();
    const result = requireBuildV192({
      base: readBase(),
      canonicalRows: [consumerTreeRowRaw(), sketchTreeRowRaw()],
      deferredRows: [deferredEntryRaw()],
      legacyRows: [legacy],
      display: [{ rowId: rid('row-sketch-a'), name: 'Sketch 1' }],
      diagnostics: [
        { code: 'history/read-note', severity: 'info', message: 'note' },
      ],
    });

    expect(result.source).toBe('mixed');
    expect(result.order).toEqual([
      rid('row-sketch-a'),
      rid('row-extrude-a'),
      rid('row-deferred-a'),
      legacy.rowId,
    ]);
    expect(result.rows.map((treeRow) => treeRow.row.rowId)).toEqual([
      rid('row-sketch-a'),
      rid('row-extrude-a'),
    ]);
    expect(result.deferredRows).toHaveLength(1);
    expect(result.deferredRows[0].row.rowKind).toBe('directEdit');
    expect(result.deferredRows[0].treeIndex).toBe(2);
    expect(result.legacyRows).toEqual([legacy]);
    expect(result.display).toHaveLength(4);
    expect(result.display[0]).toEqual({
      rowId: rid('row-sketch-a'),
      name: 'Sketch 1',
    });
    expect(result.display[3]).toEqual({ rowId: legacy.rowId });
    expect(
      result.diagnostics.some((entry) => entry.code === 'history/read-note'),
    ).toBe(true);
    expect(
      result.diagnostics.some(
        (entry) =>
          entry.code === HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE &&
          entry.details?.rowId === 'row-deferred-a',
      ),
    ).toBe(true);
    expect(parseHistorySketchTreeReadResultV192(result)).toEqual(result);
  });

  it('builds a legacy-only V2 result (source legacy; no canonical rows)', () => {
    const legacy = legacySketchRow();
    const result = requireBuildV192({
      base: readBase(),
      legacyRows: [legacy],
    });
    expect(result.source).toBe('legacy');
    expect(result.rows).toEqual([]);
    expect(result.deferredRows).toEqual([]);
    expect(result.legacyRows).toEqual([legacy]);
    expect(result.order).toEqual([legacy.rowId]);
    expect(result.display).toEqual([{ rowId: legacy.rowId }]);
    expect(result.diagnostics).toEqual([]);
  });

  it('requires a pinned map-history-preview-base/1 base', () => {
    const input = { base: readBase(), canonicalRows: [sketchTreeRowRaw()] };
    const { base: _base, ...withoutBase } = input;
    expectBuildCodeV192(withoutBase, 'history-tree-read/invalid-base');
    expectBuildCodeV192(
      { ...input, base: { ...readBase(), rowsHash: 'sha256:short' } },
      'history-tree-read/invalid-base',
    );
    expectBuildCodeV192(
      { ...input, base: { ...readBase(), revision: -1 } },
      'history-tree-read/invalid-base',
    );
    expectBuildCodeV192(
      {
        ...input,
        base: { ...readBase(), schemaVersion: 'map-history-preview-base/2' },
      },
      'history-schema/unsupported-schema-version',
    );
    expectBuildCodeV192(
      { ...input, base: { ...readBase(), extra: true } },
      'history-tree-read/invalid-base',
    );
  });

  it('rejects one owner represented both canonically and as a legacy row', () => {
    expectBuildCodeV192(
      {
        base: readBase(),
        canonicalRows: [sketchTreeRowRaw()],
        legacyRows: [legacySketchRow(SKETCH_A)],
      },
      'history/sketch-duplicate-id',
    );

    const canonicalFeature = featureRow();
    expectBuildCodeV192(
      {
        base: readBase(),
        canonicalRows: [
          {
            row: canonicalFeature,
            ports: [mainPortFromSingleOutput(canonicalFeature)],
          },
        ],
        legacyRows: [legacyFeatureRow(FEATURE_A)],
      },
      'history/duplicate-feature-instance-id',
    );

    const legacy = legacySketchRow();
    expectBuildCodeV192(
      {
        base: readBase(),
        canonicalRows: [
          sketchTreeRowRaw({ row: sketchRowRaw({ rowId: legacy.rowId }) }),
        ],
        legacyRows: [legacy],
      },
      'history/duplicate-row-id',
    );
  });

  it('rejects a source that does not match the supplied rows', () => {
    const result = requireBuildV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw()],
    });
    expectCode(
      () => parseHistorySketchTreeReadResultV192({ ...result, source: 'legacy' }),
      'history-tree-read/invalid-result',
    );
    expectCode(
      () => parseHistorySketchTreeReadResultV192({ ...result, source: 'bogus' }),
      'history-tree-read/invalid-result',
    );
  });

  it('fails closed on unknown keys at every envelope level', () => {
    const result = requireBuildV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw()],
    });
    expectCode(
      () => parseHistorySketchTreeReadResultV192({ ...result, extra: true }),
      'history/sketch-invalid-read-result',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          base: { ...result.base, extra: true },
        }),
      'history-tree-read/invalid-base',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          display: [{ ...result.display[0], extra: true }],
        }),
      'history-tree-read/invalid-display',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          diagnostics: [{ code: 'history/read-note', extra: true }],
        }),
      'history-tree-read/invalid-result',
    );

    const legacy = legacySketchRow();
    const legacyResult = requireBuildV192({
      base: readBase(),
      legacyRows: [legacy],
    });
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...legacyResult,
          legacyRows: [{ ...legacy, extra: true }],
        }),
      'history-tree-read/invalid-legacy-row',
    );

    const deferredResult = requireBuildV192({
      base: readBase(),
      deferredRows: [deferredEntryRaw()],
    });
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...deferredResult,
          deferredRows: [{ ...deferredResult.deferredRows[0], extra: true }],
        }),
      'history-tree-read/invalid-deferred-row',
    );
  });

  it('rejects inconsistent order and display projections', () => {
    const result = requireBuildV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw(), consumerTreeRowRaw()],
    });
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          order: [...result.order].reverse(),
        }),
      'history/sketch-invalid-order',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          order: result.order.slice(1),
        }),
      'history/sketch-invalid-order',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          display: result.display.slice(1),
        }),
      'history-tree-read/invalid-display',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          display: [...result.display, { rowId: rid('row-extra') }],
        }),
      'history-tree-read/invalid-display',
    );
  });

  it('requires the deferred diagnostic and the merged treeIndex', () => {
    const deferredResult = requireBuildV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw()],
      deferredRows: [deferredEntryRaw()],
    });
    expect(deferredResult.source).toBe('canonical');
    expect(deferredResult.deferredRows[0].treeIndex).toBe(1);
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...deferredResult,
          diagnostics: [],
        }),
      'history-tree-read/invalid-deferred-row',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...deferredResult,
          deferredRows: [{ ...deferredResult.deferredRows[0], treeIndex: 0 }],
        }),
      'history-tree-read/invalid-deferred-row',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...deferredResult,
          deferredRows: [{ ...deferredResult.deferredRows[0], reason: 'other' }],
        }),
      'history-tree-read/invalid-deferred-row',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...deferredResult,
          deferredRows: [
            {
              row: featureRow(),
              treeIndex: 1,
              reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON,
            },
          ],
        }),
      'history-tree-read/invalid-deferred-row',
    );
  });

  it('rejects invalid legacy projection rows', () => {
    const legacy = legacySketchRow();
    const result = requireBuildV192({
      base: readBase(),
      legacyRows: [legacy],
    });
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          legacyRows: [{ ...legacy, rowId: rid('row-wrong') }],
        }),
      'history-tree-read/invalid-legacy-row',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          legacyRows: [{ ...legacy, status: 'pending' }],
        }),
      'history-tree-read/invalid-legacy-row',
    );
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          ...result,
          legacyRows: [
            { ...legacy, ports: legacyFeatureRow(FEATURE_A).ports },
          ],
        }),
      'history-tree-read/invalid-legacy-row',
    );
  });

  it('treats diagnostics as non-fatal read metadata', () => {
    const result = requireBuildV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw()],
      diagnostics: [
        { code: 'history/read-warning', severity: 'warning', message: 'warn' },
        {
          code: 'history/read-error',
          severity: 'error',
          message: 'reported, not fatal',
        },
      ],
    });
    expect(result.diagnostics).toHaveLength(2);
    expect(validateHistorySketchTreeReadResultV192(result).ok).toBe(true);
  });

  it('keeps V1 and V2 results mutually rejected across parsers', () => {
    const v2 = requireBuildV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw()],
    });
    // V2 carries the additive `contractVersion` key the V1 strict parser does
    // not know; it is rejected before the V1 version gate.
    expectCode(
      () => parseHistoryTreeReadResultV1(v2),
      'history-tree-read/invalid-result',
    );

    const v1 = buildHistoryTreeReadResultV1({ base: readBase() });
    expect(v1.ok).toBe(true);
    const v1Result = v1.result;
    if (v1Result === undefined) throw new Error('V1 fixture must build');
    expectCode(
      () => parseHistorySketchTreeReadResultV192(v1Result),
      'history/sketch-unsupported-schema-version',
    );
    expect(v1Result.schemaVersion).toBe('history-tree-read/1');
    expect(v1Result.rows).toEqual([]);
    expect(v1Result.deferredRows).toEqual([]);
    expect(v1Result.legacyRows).toEqual([]);
    expect(v1Result.order).toEqual([]);
    expect(v1Result.display).toEqual([]);
    expect(v1Result.diagnostics).toEqual([]);
    expect(v1Result.source).toBe('canonical');
  });
});

// =============================================================================
// Public export surface (1.92 additive)
// =============================================================================

const RUNTIME_EXPORTS = [
  'HISTORY_SKETCH_OWNER_SCHEMA_VERSION',
  'HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION',
  'SKETCH_OUTPUT_PORT_KINDS',
  'SKETCH_OUTPUT_PORT_IDS',
  'SKETCH_PORT_CARDINALITY',
  'SKETCH_PORT_ROLE',
  'HistorySketchOwnerContractError',
  'isSketchOutputRevision',
  'parseSketchOutputRevision',
  'parseSketchOutputRefV1',
  'isSketchOutputRefV1',
  'outputRefOwnerKindV192',
  'parseHistoryPortV192',
  'isHistoryPortV192',
  'parseHistoryRowV192',
  'validateHistoryRowV192',
  'validateHistoryRowsV192',
  'parseHistoryRowsV192',
  'parseHistorySketchTreeRowV192',
  'validateHistorySketchTreeRowV192',
  'parseHistorySketchTreeReadResultV192',
  'validateHistorySketchTreeReadResultV192',
  'buildHistorySketchTreeReadResultV192',
] as const;

describe('public export boundary', () => {
  it('re-exports the 1.92 runtime surface from the modeling barrel and package root', async () => {
    // Dynamic import: the lint rule forbids same-package barrel imports, and
    // this assertion must inspect (not consume) the barrel surface.
    const modelingIndex = (await import('./index.js')) as Record<string, unknown>;
    const packageRoot = (await import('../index.js')) as Record<string, unknown>;
    for (const symbol of RUNTIME_EXPORTS) {
      expect(symbol in modelingIndex, symbol).toBe(true);
      expect(symbol in packageRoot, symbol).toBe(true);
    }
  });

  it('exposes the 1.92 types from the modeling barrel (compile-time)', () => {
    expectTypeOf<import('./index.js').HistoryRowV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistoryRowInputRefV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistoryRowOutputRefV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistoryOutputRefV192>().not.toBeAny();
    expectTypeOf<import('./index.js').SketchOutputRefV1>().not.toBeAny();
    expectTypeOf<import('./index.js').SketchSourceRegionRefV1>().not.toBeAny();
    expectTypeOf<import('./index.js').SketchOutputRevision>().not.toBeAny();
    expectTypeOf<import('./index.js').SketchOutputPortKind>().not.toBeAny();
    expectTypeOf<import('./index.js').SketchOutputPortId>().not.toBeAny();
    expectTypeOf<import('./index.js').HistoryPortV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistoryTreePortV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchTreeRowV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchTreeReadResultV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchTreeReadBuildInputV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchTreeReadResultV192['base']>()
      .toEqualTypeOf<HistoryTreeReadBaseV1>();
    expectTypeOf<import('./index.js').HistorySketchTreeReadResultV192['deferredRows']>()
      .toEqualTypeOf<readonly DeferredHistoryTreeRowV1[]>();
    expectTypeOf<import('./index.js').HistorySketchTreeReadResultV192['legacyRows']>()
      .toEqualTypeOf<readonly LegacyHistoryRowV1[]>();
    expectTypeOf<import('./index.js').HistorySketchTreeReadResultV192['display']>()
      .toEqualTypeOf<readonly HistoryTreeDisplayV1[]>();
    expectTypeOf<import('./index.js').HistorySketchTreeReadResultV192['source']>()
      .toEqualTypeOf<import('./index.js').HistoryTreeReadSourceV1>();
    expectTypeOf<import('./index.js').HistorySketchRowValidationResultV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchRowsValidationResultV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchTreeRowValidationResultV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchTreeReadResultEnvelopeV192>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchOwnerIssueCode>().not.toBeAny();
    expectTypeOf<import('./index.js').HistorySketchOwnerErrorCode>().not.toBeAny();
  });

  it('exports the 1.92 schema version constants and enforces them', async () => {
    const modelingIndex = (await import('./index.js')) as Record<string, unknown>;
    expect(modelingIndex.HISTORY_SKETCH_OWNER_SCHEMA_VERSION).toBe(
      'map-history-sketch-owner/1',
    );
    expect(modelingIndex.HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION).toBe(
      'history-tree-read/2',
    );
    expect(HISTORY_SKETCH_OWNER_SCHEMA_VERSION).toBe('map-history-sketch-owner/1');
    expect(HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION).toBe('history-tree-read/2');

    const built = buildHistorySketchTreeReadResultV192({
      base: readBase(),
      canonicalRows: [sketchTreeRowRaw()],
    });
    expect(built.result?.schemaVersion).toBe(HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION);
    expect(built.result?.contractVersion).toBe(HISTORY_SKETCH_OWNER_SCHEMA_VERSION);
  });

  it('keeps the 1.91 read surface byte-for-byte (history-tree-read/1)', async () => {
    expect(HISTORY_TREE_READ_SCHEMA_VERSION).toBe('history-tree-read/1');
    const base = {
      schemaVersion: 'map-history-preview-base/1',
      revision: 0,
      journalSeq: 0,
      rowsHash: `sha256:${'0'.repeat(64)}`,
    };
    const built = buildHistoryTreeReadResultV1({ base });
    expect(built.ok).toBe(true);
    expect(built.result?.schemaVersion).toBe('history-tree-read/1');
    expect(built.result?.rows).toEqual([]);
    expect(built.result?.deferredRows).toEqual([]);
    expect(built.result?.legacyRows).toEqual([]);
    // A 1.91 result is never reinterpreted as a 1.92 result.
    expectCode(
      () =>
        parseHistorySketchTreeReadResultV192({
          schemaVersion: 'history-tree-read/1',
          contractVersion: 'map-history-sketch-owner/1',
          rows: [],
          order: [],
        }),
      'history/sketch-unsupported-schema-version',
    );

    const modelingIndex = (await import('./index.js')) as Record<string, unknown>;
    expect(modelingIndex.HISTORY_TREE_READ_SCHEMA_VERSION).toBe('history-tree-read/1');
  });
});

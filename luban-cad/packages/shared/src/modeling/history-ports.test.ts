/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-02 multi-output port schema tests. Pure unit/contract tests only: no RPC,
 * backend, BIS, iModel, kernel, clock or randomness. They prove the additive
 * schema slice (explicit ports, port-id syntax, main/additional roles,
 * deterministic row.outputs order, whole-tree producer uniqueness) and never
 * claim Split/Mirror output semantics, multi-output execution, history edit,
 * product wiring, Onshape 1:1 or a release. D-R5 remains pending.
 */

import { describe, expect, it } from 'vitest';
import type {
  HistoryRow,
  HistoryRowOutputRef,
  OutputRef,
  RowId,
} from './history-contract.js';
import {
  HISTORY_PORT_ROLES,
  type HistoryPortV1,
  type HistoryTreeRowV1,
  mainPortFromSingleOutput,
  parseHistoryTreeRowV1,
  validateHistoryTreeRowV1,
  validateHistoryTreeV1,
} from './history-schema.js';
import {
  buildMultiOutputPortsV1,
  HISTORY_MULTI_OUTPUT_PORT_DEFAULT_CARDINALITY,
  HISTORY_MULTI_OUTPUT_PORTS_SCHEMA_VERSION,
  HISTORY_PORT_ID_MAX_LENGTH,
  HISTORY_RESERVED_PORT_IDS,
  type HistoryMultiOutputPortSpecV1,
  HistoryPortSchemaError,
  parseHistoryMultiOutputPortSpecV1,
  parseHistoryPortIdV1,
  parseMultiOutputHistoryTreeRowV1,
  parseMultiOutputHistoryTreeV1,
  validateMultiOutputHistoryTreeRowV1,
  validateMultiOutputHistoryTreeV1,
} from './history-ports.js';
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
  portId: string,
  overrides: Partial<OutputRef> = {},
): OutputRef {
  return {
    scope: scope(),
    featureId: fid(featureId),
    portId,
    outputRevision: rev(3),
    kind: 'solid',
    ...overrides,
  };
}

function outputRowRef(
  featureId: string,
  portId: string,
  overrides: Partial<OutputRef> = {},
): HistoryRowOutputRef {
  return {
    portId,
    output: outputRef(featureId, portId, overrides),
    validity: 'valid',
  };
}

/** Multi-output feature row: outputs exactly in the given port order. */
function featureRow(
  featureId: string,
  portIds: readonly string[],
  overrides: Partial<HistoryRow> = {},
): HistoryRow {
  return {
    rowId: rid('row-multi'),
    historyPosition: 1,
    rowKind: 'feature',
    status: 'active',
    featureInstanceId: fid(featureId),
    definition: {
      interfaceId: 'luban.split',
      version: { paramsVersion: 1, definitionVersion: 1 },
    },
    inputs: [],
    outputs: portIds.map((portId) => outputRowRef(featureId, portId)),
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

function spec(
  portId: string,
  role: HistoryPortV1['role'],
  cardinality?: { readonly min: number; readonly max: number | null },
): HistoryMultiOutputPortSpecV1 {
  return {
    portId,
    role,
    ...(cardinality === undefined ? {} : { cardinality }),
  };
}

function treeRowOf(
  row: HistoryRow,
  ports: readonly HistoryPortV1[],
  treeIndex = 0,
): HistoryTreeRowV1 {
  return {
    row: row as HistoryTreeRowV1['row'],
    treeIndex,
    ports: [...ports],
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

function expectSchemaCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect((error as { code?: string }).code).toBe(code);
    return;
  }
  throw new Error(`Expected structured error ${code}, but no error was thrown`);
}

describe('S2-02 multi-output schema constants', () => {
  it('publishes a versioned, additive slice vocabulary', () => {
    expect(HISTORY_MULTI_OUTPUT_PORTS_SCHEMA_VERSION).toBe(
      'map-history-multi-output-ports/1',
    );
    expect(HISTORY_PORT_ID_MAX_LENGTH).toBe(64);
    expect(HISTORY_RESERVED_PORT_IDS).toEqual([
      '__proto__',
      'constructor',
      'prototype',
    ]);
    expect(HISTORY_MULTI_OUTPUT_PORT_DEFAULT_CARDINALITY).toEqual({ min: 1, max: 1 });
    expect(HISTORY_PORT_ROLES).toEqual(['main', 'additional']);
  });
});

describe('explicit multi-output port builder', () => {
  it('builds 2 explicit ports in row.outputs order with canonical owner/kind/revision', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB']);
    const result = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'additional'),
    ]);
    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.diagnostics).toEqual([]);
    expect(result.ports.map((port) => port.portId)).toEqual(['bodyA', 'bodyB']);
    expect(result.ports.map((port) => port.role)).toEqual(['main', 'additional']);
    for (const port of result.ports) {
      expect(port).toMatchObject({
        featureId: 'lbid_fi_split',
        featureIdKind: 'featureInstanceId',
        revision: rev(3),
        kind: 'solid',
        cardinality: { min: 1, max: 1 },
      });
    }

    const validated = validateMultiOutputHistoryTreeRowV1(
      treeRowOf(row, result.ports),
    );
    expect(validated.ok).toBe(true);
    expect(validated.code).toBeNull();
    expect(validated.row?.ports).toEqual(result.ports);
  });

  it('builds 3 ports from shuffled specs without changing canonical order', () => {
    const row = featureRow('lbid_fi_three', ['solidOut', 'toolOut', 'surfaceOut']);
    const specs: HistoryMultiOutputPortSpecV1[] = [
      spec('toolOut', 'additional'),
      spec('solidOut', 'main', { min: 1, max: null }),
      spec('surfaceOut', 'additional'),
    ];
    const result = buildMultiOutputPortsV1(row, specs);
    expect(result.ok).toBe(true);
    expect(result.ports.map((port) => port.portId)).toEqual([
      'solidOut',
      'toolOut',
      'surfaceOut',
    ]);
    expect(result.ports.map((port) => port.role)).toEqual([
      'main',
      'additional',
      'additional',
    ]);
    expect(result.ports[0].cardinality).toEqual({ min: 1, max: null });
    expect(result.ports[1].cardinality).toEqual({ min: 1, max: 1 });

    const reversed = buildMultiOutputPortsV1(row, [...specs].reverse());
    expect(reversed.ok).toBe(true);
    expect(reversed.ports).toEqual(result.ports);

    const tree = validateMultiOutputHistoryTreeV1([treeRowOf(row, result.ports)]);
    expect(tree.ok).toBe(true);
    expect(tree.order).toEqual(['row-multi']);
  });

  it('allows zero main ports on a multi-output row (D-R5 pending) but keeps S2-01 untouched', () => {
    const row = featureRow('lbid_fi_split', ['left', 'right']);
    const result = buildMultiOutputPortsV1(row, [
      spec('left', 'additional'),
      spec('right', 'additional'),
    ]);
    expect(result.ok).toBe(true);
    expect(result.ports.map((port) => port.role)).toEqual([
      'additional',
      'additional',
    ]);

    const tree = treeRowOf(row, result.ports);
    expect(validateMultiOutputHistoryTreeRowV1(tree).ok).toBe(true);
    expect(validateMultiOutputHistoryTreeV1([tree]).ok).toBe(true);
    // S2-01 behavior is unchanged: it never required a main on multi-output.
    expect(parseHistoryTreeRowV1(tree).ports).toEqual(result.ports);
    expect(validateHistoryTreeV1([tree]).ok).toBe(true);
  });

  it('requires exactly one main on a single-output row', () => {
    const row = featureRow('lbid_fi_single', ['body']);
    const additionalOnly = buildMultiOutputPortsV1(row, [spec('body', 'additional')]);
    expect(additionalOnly.ok).toBe(false);
    expect(additionalOnly.code).toBe('history-schema/single-output-requires-main');
    expect(additionalOnly.ports).toEqual([]);
    expect(additionalOnly.diagnostics[0].code).toBe(
      'history-schema/single-output-requires-main',
    );
    expect(additionalOnly.diagnostics[0].path).toBe('row.portSpecs[0].role');

    const main = buildMultiOutputPortsV1(row, [spec('body', 'main')]);
    expect(main.ok).toBe(true);
    expect(main.ports.map((port) => port.role)).toEqual(['main']);

    expect(
      validateHistoryTreeRowV1(treeRowOf(row, [{ ...main.ports[0], role: 'additional' }]))
        .code,
    ).toBe('history-schema/single-output-requires-main');
  });

  it('rejects missing, extra and duplicate specs', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB']);

    const missing = buildMultiOutputPortsV1(row, [spec('bodyA', 'main')]);
    expect(missing.ok).toBe(false);
    expect(missing.code).toBe('history-schema/port-output-mismatch');
    expect(missing.diagnostics[0].path).toBe('row.outputs[1].portId');

    const extra = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'additional'),
      spec('ghost', 'additional'),
    ]);
    expect(extra.ok).toBe(false);
    expect(extra.code).toBe('history-schema/port-output-mismatch');
    expect(extra.diagnostics[0].path).toBe('row.portSpecs[2].portId');

    const duplicate = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyA', 'additional'),
      spec('bodyB', 'additional'),
    ]);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('history-schema/duplicate-port');
    expect(duplicate.diagnostics[0].path).toBe('row.portSpecs[1].portId');
  });

  it('rejects two main ports on one row', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB']);
    const result = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'main'),
    ]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history-schema/multiple-main-ports');

    const built = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'additional'),
    ]);
    expect(built.ok).toBe(true);
    const twoMains = treeRowOf(row, [
      { ...built.ports[0], role: 'main' },
      { ...built.ports[1], role: 'main' },
    ]);
    expect(validateMultiOutputHistoryTreeRowV1(twoMains).code).toBe(
      'history-schema/multiple-main-ports',
    );
  });

  it('reserves portId "main" for role "main" only', () => {
    const row = featureRow('lbid_fi_split', ['main', 'body']);
    const conflict = buildMultiOutputPortsV1(row, [
      spec('main', 'additional'),
      spec('body', 'main'),
    ]);
    expect(conflict.ok).toBe(false);
    expect(conflict.code).toBe('history-schema/port-role-conflict');
    expect(conflict.diagnostics[0].path).toBe('row.portSpecs[0].role');

    // The reserved word itself is a valid portId; role assignment is separate.
    expect(parseHistoryPortIdV1('main')).toBe('main');

    const tree = treeRowOf(row, [
      {
        featureId: 'lbid_fi_split',
        featureIdKind: 'featureInstanceId',
        portId: 'main',
        revision: rev(3),
        kind: 'solid',
        cardinality: { min: 1, max: 1 },
        role: 'additional',
      },
      {
        featureId: 'lbid_fi_split',
        featureIdKind: 'featureInstanceId',
        portId: 'body',
        revision: rev(3),
        kind: 'solid',
        cardinality: { min: 1, max: 1 },
        role: 'main',
      },
    ]);
    // S2-01 accepts this shape; only the S2-02 gate rejects the reserved role.
    expect(parseHistoryTreeRowV1(tree).ports).toHaveLength(2);
    const validated = validateMultiOutputHistoryTreeRowV1(tree);
    expect(validated.ok).toBe(false);
    expect(validated.code).toBe('history-schema/port-role-conflict');
  });

  it('requires explicit specs and never synthesizes ports', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB']);

    const nonArraySpecs = [undefined, null, {}, 'bodyA'];
    for (const [index, specs] of nonArraySpecs.entries()) {
      const result = buildMultiOutputPortsV1(row, specs);
      expect(result.ok, `case ${index}`).toBe(false);
      expect(result.code, `case ${index}`).toBe(
        'history-schema/multi-output-requires-explicit-ports',
      );
      expect(result.ports).toEqual([]);
    }

    const empty = buildMultiOutputPortsV1(row, []);
    expect(empty.ok).toBe(false);
    expect(empty.code).toBe('history-schema/multi-output-requires-explicit-ports');
    expect(empty.diagnostics[0].path).toBe('row.portSpecs');

    const sparse: HistoryMultiOutputPortSpecV1[] = [];
    sparse.length = 2;
    sparse[0] = spec('bodyA', 'main');
    const sparseResult = buildMultiOutputPortsV1(row, sparse);
    expect(sparseResult.ok).toBe(false);
    expect(sparseResult.code).toBe('history-schema/invalid-port');
  });

  it('builds zero ports for a row with no outputs and rejects unmatched specs', () => {
    const row = featureRow('lbid_fi_empty', []);
    const empty = buildMultiOutputPortsV1(row, []);
    expect(empty.ok).toBe(true);
    expect(empty.ports).toEqual([]);

    const unmatched = buildMultiOutputPortsV1(row, [spec('body', 'main')]);
    expect(unmatched.ok).toBe(false);
    expect(unmatched.code).toBe('history-schema/port-output-mismatch');
  });

  it('is deterministic and never mutates row or specs', () => {
    const row = deepFreeze(featureRow('lbid_fi_split', ['bodyA', 'bodyB']));
    const specs = deepFreeze([
      spec('bodyB', 'additional', { min: 1, max: null }),
      spec('bodyA', 'main'),
    ]);
    const rowBefore = JSON.stringify(row);
    const specsBefore = JSON.stringify(specs);

    const first = buildMultiOutputPortsV1(row, specs);
    const second = buildMultiOutputPortsV1(row, specs);
    expect(first.ok && second.ok).toBe(true);
    expect(JSON.stringify(row)).toBe(rowBefore);
    expect(JSON.stringify(specs)).toBe(specsBefore);
    expect(first.ports).toEqual(second.ports);
    expect(first.ports[0]).not.toBe(row.outputs[0]);
    expect(first.ports[0].cardinality).not.toBe(specs[0].cardinality);
    expect(first.ports[1].cardinality).not.toBe(specs[0].cardinality);
  });
});

describe('strict port id and explicit spec parsing', () => {
  it('accepts stable names and rejects empty, long, whitespace, control and index ids', () => {
    for (const value of ['main', 'body', 'bodyA', 'tool-out', 'surface.1', 'a_b:c']) {
      expect(parseHistoryPortIdV1(value)).toBe(value);
    }

    const invalid: unknown[] = [
      '',
      42,
      undefined,
      null,
      'a'.repeat(HISTORY_PORT_ID_MAX_LENGTH + 1),
      'bad id',
      `bad${String.fromCharCode(9)}id`,
      `bad${String.fromCharCode(10)}id`,
      `bad${String.fromCharCode(0)}id`,
      `bad${String.fromCharCode(0x7f)}id`,
      `bad${String.fromCharCode(0x85)}id`,
      '__proto__',
      'constructor',
      'prototype',
      '0',
      '42',
    ];
    for (const value of invalid) {
      expectSchemaCode(
        () => parseHistoryPortIdV1(value),
        'history-schema/invalid-port-id',
      );
    }

    expect(parseHistoryPortIdV1('a'.repeat(HISTORY_PORT_ID_MAX_LENGTH))).toBe(
      'a'.repeat(HISTORY_PORT_ID_MAX_LENGTH),
    );
  });

  it('rejects port ids in row outputs through the builder and tree validation', () => {
    const row = featureRow('lbid_fi_badid', ['bad id']);
    const built = buildMultiOutputPortsV1(row, [spec('bad id', 'main')]);
    expect(built.ok).toBe(false);
    expect(built.code).toBe('history-schema/invalid-port-id');

    const tree = treeRowOf(row, [mainPortFromSingleOutput(row)]);
    // S2-01 accepts any non-empty port id; S2-02 is the stricter gate.
    expect(parseHistoryTreeRowV1(tree).ports).toHaveLength(1);
    const validated = validateMultiOutputHistoryTreeRowV1(tree);
    expect(validated.ok).toBe(false);
    expect(validated.code).toBe('history-schema/invalid-port-id');
    expect(validated.diagnostics[0].path).toBe('treeRow.ports[0].portId');
  });

  it('parses specs strictly without allowing caller-asserted identity fields', () => {
    expect(
      parseHistoryMultiOutputPortSpecV1({ portId: 'bodyB', role: 'additional' }),
    ).toEqual({ portId: 'bodyB', role: 'additional' });

    const parsed = parseHistoryMultiOutputPortSpecV1({
      portId: 'bodyA',
      role: 'main',
      cardinality: { min: 1, max: null },
    });
    expect(parsed.cardinality).toEqual({ min: 1, max: null });

    for (const value of [
      { portId: 'bodyA', role: 'main', revision: 3 },
      { portId: 'bodyA', role: 'main', kind: 'solid' },
      { portId: 'bodyA', role: 'main', featureId: 'lbid_other' },
      { portId: 'bodyA', role: 'main', featureIdKind: 'legacyStableId' },
    ]) {
      expectSchemaCode(
        () => parseHistoryMultiOutputPortSpecV1(value),
        'history-schema/invalid-port',
      );
    }

    expectSchemaCode(
      () => parseHistoryMultiOutputPortSpecV1({ portId: 'bodyA', role: 'secondary' }),
      'history-schema/invalid-port',
    );

    for (const cardinality of [
      { min: -1, max: 1 },
      { min: 1, max: 0 },
      { min: 1, max: 1.5 },
      { min: 1 },
      { min: 1, max: 1, extra: true },
    ]) {
      expectSchemaCode(
        () => parseHistoryMultiOutputPortSpecV1({
          portId: 'bodyA',
          role: 'main',
          cardinality,
        }),
        'history-schema/invalid-cardinality',
      );
    }
  });

  it('clones cardinality so parsed specs never alias caller objects', () => {
    const cardinality = { min: 1, max: null as number | null };
    const parsed = parseHistoryMultiOutputPortSpecV1({
      portId: 'bodyA',
      role: 'main',
      cardinality,
    });
    expect(parsed.cardinality).toEqual(cardinality);
    expect(parsed.cardinality).not.toBe(cardinality);
  });
});

describe('strict multi-output tree rows and trees', () => {
  it('requires canonical row.outputs order for multi-output ports', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB']);
    const built = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'additional'),
    ]);
    expect(built.ok).toBe(true);

    const reversed = treeRowOf(row, [built.ports[1], built.ports[0]]);
    // S2-01 matches ports as a set and accepts the reversed projection.
    expect(parseHistoryTreeRowV1(reversed).ports).toHaveLength(2);
    const validated = validateMultiOutputHistoryTreeRowV1(reversed);
    expect(validated.ok).toBe(false);
    expect(validated.code).toBe('history-schema/port-order-mismatch');
    expect(validated.diagnostics[0].path).toBe('treeRow.ports[0].portId');
  });

  it('keeps S2-01 owner/kind/revision exact-match checks', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB'], {
      rowId: rid('row-exact'),
    });
    const built = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'additional'),
    ]);
    expect(built.ok).toBe(true);
    const [portA, portB] = built.ports;

    const wrongKind = validateMultiOutputHistoryTreeRowV1(
      treeRowOf(row, [portA, { ...portB, kind: 'sheet' }]),
    );
    expect(wrongKind.code).toBe('history-schema/port-kind-mismatch');

    const wrongRevision = validateMultiOutputHistoryTreeRowV1(
      treeRowOf(row, [portA, { ...portB, revision: rev(4) }]),
    );
    expect(wrongRevision.code).toBe('history-schema/port-revision-mismatch');

    const wrongOwner = validateMultiOutputHistoryTreeRowV1(
      treeRowOf(row, [portA, { ...portB, featureId: 'lbid_other' }]),
    );
    expect(wrongOwner.code).toBe('history-schema/port-owner-mismatch');

    const legacyOwner = validateMultiOutputHistoryTreeRowV1(
      treeRowOf(row, [portA, { ...portB, featureIdKind: 'legacyStableId' }]),
    );
    expect(legacyOwner.code).toBe('history-schema/port-owner-mismatch');
  });

  it('keeps one producer per port in the whole tree', () => {
    const first = featureRow('lbid_fi_shared', ['bodyA', 'bodyB'], {
      rowId: rid('row-1'),
      historyPosition: 1,
    });
    const second = featureRow('lbid_fi_shared', ['bodyA', 'bodyB'], {
      rowId: rid('row-2'),
      historyPosition: 2,
    });
    const specs = [spec('bodyA', 'main'), spec('bodyB', 'additional')];
    const firstPorts = buildMultiOutputPortsV1(first, specs);
    const secondPorts = buildMultiOutputPortsV1(second, specs);
    expect(firstPorts.ok && secondPorts.ok).toBe(true);

    const result = validateMultiOutputHistoryTreeV1([
      treeRowOf(first, firstPorts.ports, 0),
      treeRowOf(second, secondPorts.ports, 1),
    ]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history-schema/duplicate-port-producer');
    expect(result.diagnostics[0].details?.firstRowId).toBe('row-1');
    expect(result.diagnostics[0].details?.duplicateRowId).toBe('row-2');
  });

  it('returns the S2-01 failure shape (code/diagnostics/path)', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB']);
    const built = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'additional'),
    ]);
    const badTree = treeRowOf(row, [built.ports[1], built.ports[0]]);

    const rowResult = validateMultiOutputHistoryTreeRowV1(badTree);
    expect(rowResult.ok).toBe(false);
    expect(rowResult.code).toBe('history-schema/port-order-mismatch');
    expect(rowResult.diagnostics).toHaveLength(1);
    expect(rowResult.diagnostics[0].code).toBe(rowResult.code);
    expect(typeof rowResult.diagnostics[0].path).toBe('string');
    expect(rowResult.diagnostics[0].path?.length).toBeGreaterThan(0);

    const treeResult = validateMultiOutputHistoryTreeV1([badTree]);
    expect(treeResult.ok).toBe(false);
    expect(treeResult.code).toBe('history-schema/port-order-mismatch');
    expect(treeResult.rows).toEqual([]);
    expect(treeResult.order).toEqual([]);
    expect(treeResult.historyPositions).toEqual({});

    expectSchemaCode(
      () => parseMultiOutputHistoryTreeRowV1(badTree),
      'history-schema/port-order-mismatch',
    );
    expectSchemaCode(
      () => parseMultiOutputHistoryTreeV1([badTree]),
      'history-schema/port-order-mismatch',
    );
    expect(() => parseMultiOutputHistoryTreeV1([badTree])).toThrow(
      HistoryPortSchemaError,
    );
  });

  it('does not mutate frozen tree input and returns fresh rows', () => {
    const row = featureRow('lbid_fi_split', ['bodyA', 'bodyB']);
    const built = buildMultiOutputPortsV1(row, [
      spec('bodyA', 'main'),
      spec('bodyB', 'additional'),
    ]);
    const input = deepFreeze([treeRowOf(row, built.ports)]);
    const before = JSON.stringify(input);

    const result = validateMultiOutputHistoryTreeV1(input);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(input)).toBe(before);
    expect(result.rows[0]).not.toBe(input[0]);
    expect(result.rows[0].row).not.toBe(input[0].row);
    expect(result.rows[0].ports[0]).not.toBe(input[0].ports[0]);
  });

  it('parses a producer/consumer tree with a multi-output producer', () => {
    const producer = featureRow('lbid_fi_split', ['left', 'right'], {
      rowId: rid('row-1'),
      historyPosition: 1,
    });
    const producerPorts = buildMultiOutputPortsV1(producer, [
      spec('left', 'main'),
      spec('right', 'additional'),
    ]);
    expect(producerPorts.ok).toBe(true);

    const consumer = featureRow('lbid_fi_consumer', ['body'], {
      rowId: rid('row-2'),
      historyPosition: 2,
      inputs: [
        {
          inputId: 'left',
          sourceRowId: rid('row-1'),
          portId: 'left',
          expectedOutputRevision: rev(3),
          expectedKind: 'solid',
        },
        {
          inputId: 'right',
          sourceRowId: rid('row-1'),
          portId: 'right',
          expectedOutputRevision: rev(3),
          expectedKind: 'solid',
        },
      ],
    });
    const consumerPorts = buildMultiOutputPortsV1(consumer, [spec('body', 'main')]);
    expect(consumerPorts.ok).toBe(true);

    const result = validateMultiOutputHistoryTreeV1([
      treeRowOf(consumer, consumerPorts.ports, 0),
      treeRowOf(producer, producerPorts.ports, 1),
    ]);
    expect(result.ok).toBe(true);
    expect(result.order).toEqual([rid('row-1'), rid('row-2')]);
    expect(parseMultiOutputHistoryTreeV1([
      treeRowOf(producer, producerPorts.ports, 0),
      treeRowOf(consumer, consumerPorts.ports, 1),
    ])).toHaveLength(2);
  });

  it('still fails closed for deferred row kinds and unknown input ports', () => {
    const deferred = featureRow('lbid_fi_deferred', ['body'], {
      rowKind: 'mateConnector',
      definition: undefined,
    });
    const deferredPorts = buildMultiOutputPortsV1(deferred, [spec('body', 'main')]);
    expect(deferredPorts.ok).toBe(false);
    expect(deferredPorts.code).toBe('history-schema/unsupported-row-kind');

    const producer = featureRow('lbid_fi_split', ['left', 'right'], {
      rowId: rid('row-1'),
      historyPosition: 1,
    });
    const producerPorts = buildMultiOutputPortsV1(producer, [
      spec('left', 'main'),
      spec('right', 'additional'),
    ]);
    const consumer = featureRow('lbid_fi_consumer', ['body'], {
      rowId: rid('row-2'),
      historyPosition: 2,
      inputs: [
        {
          inputId: 'body',
          sourceRowId: rid('row-1'),
          portId: 'missing',
        },
      ],
    });
    const consumerPorts = buildMultiOutputPortsV1(consumer, [spec('body', 'main')]);
    const result = validateMultiOutputHistoryTreeV1([
      treeRowOf(producer, producerPorts.ports, 0),
      treeRowOf(consumer, consumerPorts.ports, 1),
    ]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/unknown-source-port');
  });
});

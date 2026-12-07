/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * F-03 contract tests: the nine logical `HistoryRow.rowKind` values map onto
 * the BIS storage discriminators (`feature` / `directEdit` / `import`) plus the
 * independent `VariableRow` anchor. These are pure shared mapping tests; they
 * do not write BIS, register RPC or change the backend schema.
 */

import { describe, expect, it } from 'vitest';
import {
  HISTORY_ROW_KINDS,
  HISTORY_ROW_STATUSES,
  HistoryContractError,
  type HistoryRowType,
} from './history-contract.js';
import {
  assertDirectEditConsistency,
  assertVariableRowConsistency,
  BIS_FEATURE_ROW_KINDS,
  BIS_HISTORY_ROW_STATUS_ALIASES,
  bisFeatureRowKindOf,
  bisStorageOf,
  HISTORY_ROW_STORAGE_MAPPINGS,
  historyRowKindFromBisFeatureRowKind,
  historyRowStatusFromBis,
  variableKindOf,
} from './history-storage-mapping.js';

describe('HistoryRow logical rowKind -> BIS storage mapping (F-03)', () => {
  it('covers exactly the nine logical row kinds and is exhaustive', () => {
    expect(Object.keys(HISTORY_ROW_STORAGE_MAPPINGS).sort()).toEqual(
      [...HISTORY_ROW_KINDS].sort(),
    );
    for (const kind of HISTORY_ROW_KINDS) {
      expect(bisStorageOf(kind).logical).toBe(kind);
    }
    expect(BIS_FEATURE_ROW_KINDS).toEqual(['feature', 'directEdit', 'import']);
  });

  it('is deeply frozen so consumers cannot mutate the shared mapping (P2)', () => {
    expect(Object.isFrozen(HISTORY_ROW_STORAGE_MAPPINGS)).toBe(true);
    for (const kind of HISTORY_ROW_KINDS) {
      expect(Object.isFrozen(HISTORY_ROW_STORAGE_MAPPINGS[kind]), kind).toBe(true);
    }
    expect(() => {
      (HISTORY_ROW_STORAGE_MAPPINGS.feature as { anchor: string }).anchor = 'sketch';
    }).toThrow(TypeError);
  });

  it('maps feature-backed rows to BIS Feature.rowKind=feature', () => {
    for (const kind of ['feature', 'plane', 'compositePart', 'derived', 'mateConnector'] as const) {
      expect(bisFeatureRowKindOf(kind), kind).toBe('feature');
      expect(bisStorageOf(kind).anchor, kind).toBe('feature');
    }
  });

  it('maps directEdit to the DirectEdit storage discriminator', () => {
    expect(bisFeatureRowKindOf('directEdit')).toBe('directEdit');
    expect(bisStorageOf('directEdit').anchor).toBe('directEdit');
  });

  it('maps sketch to its own element anchor and variables to VariableRow', () => {
    expect(bisFeatureRowKindOf('sketch')).toBeNull();
    expect(bisStorageOf('sketch').anchor).toBe('sketch');

    expect(bisFeatureRowKindOf('variable')).toBeNull();
    expect(bisFeatureRowKindOf('queryVariable')).toBeNull();
    expect(variableKindOf('variable')).toBe('variable');
    expect(variableKindOf('queryVariable')).toBe('queryVariable');
    expect(bisStorageOf('variable').anchor).toBe('variableRow');
    expect(bisStorageOf('queryVariable').anchor).toBe('variableRow');
  });

  it('maps the BIS import discriminator to logical feature (no tenth kind)', () => {
    expect(HISTORY_ROW_KINDS).not.toContain('import');
    expect(historyRowKindFromBisFeatureRowKind('import')).toBe('feature');
    expect(historyRowKindFromBisFeatureRowKind('import', 'feature')).toBe('feature');
    expect(historyRowKindFromBisFeatureRowKind('feature')).toBe('feature');
    expect(historyRowKindFromBisFeatureRowKind('directEdit')).toBe('directEdit');
    // A persisted logical kind may refine a generic Feature row (plane/derived/...).
    expect(historyRowKindFromBisFeatureRowKind('feature', 'plane')).toBe('plane');
    // `import` is storage-only and never becomes a logical rowKind.
    expect(historyRowKindFromBisFeatureRowKind('import', 'feature')).toBe('feature');
    expect(() => historyRowKindFromBisFeatureRowKind('import', 'plane'))
      .toThrow(HistoryContractError);
  });

  it('fails closed on unknown BIS or persisted kinds', () => {
    expect(() => historyRowKindFromBisFeatureRowKind('solid' as never))
      .toThrow(HistoryContractError);
    expect(() => historyRowKindFromBisFeatureRowKind('feature', 'solid'))
      .toThrow(HistoryContractError);
    expect(() => historyRowKindFromBisFeatureRowKind('directEdit', 'feature'))
      .toThrow(HistoryContractError);
    expect(() => bisStorageOf('solid' as HistoryRowType)).toThrow(HistoryContractError);
    expect(() => bisStorageOf('toString' as HistoryRowType)).toThrow(HistoryContractError);
  });
});

describe('DirectEdit and VariableRow consistency (F-03)', () => {
  it('requires the DirectEdit element and rowKind=directEdit to agree', () => {
    expect(() => assertDirectEditConsistency('directEdit', {
      bisRowKind: 'directEdit',
      isDirectEditElement: true,
    })).not.toThrow();

    expect(() => assertDirectEditConsistency('directEdit', {
      bisRowKind: 'directEdit',
      isDirectEditElement: false,
    })).toThrow(HistoryContractError);
    expect(() => assertDirectEditConsistency('directEdit', {
      bisRowKind: 'feature',
      isDirectEditElement: true,
    })).toThrow(HistoryContractError);
    expect(() => assertDirectEditConsistency('feature', {
      bisRowKind: 'directEdit',
      isDirectEditElement: true,
    })).toThrow(HistoryContractError);
    expect(() => assertDirectEditConsistency('sketch', {
      bisRowKind: 'feature',
      isDirectEditElement: false,
    })).toThrow(HistoryContractError);
  });

  it('requires VariableRow.variableKind to match the logical variable row', () => {
    expect(() => assertVariableRowConsistency('variable', 'variable')).not.toThrow();
    expect(() => assertVariableRowConsistency('queryVariable', 'queryVariable')).not.toThrow();
    expect(() => assertVariableRowConsistency('variable', 'queryVariable')).toThrow(HistoryContractError);
    expect(() => assertVariableRowConsistency('queryVariable', 'variable')).toThrow(HistoryContractError);
    expect(() => assertVariableRowConsistency('feature', 'variable')).toThrow(HistoryContractError);
    expect(() => assertVariableRowConsistency('variable', 'bogus')).toThrow(HistoryContractError);
  });
});

describe('rollback-clipped canonical spelling (F-05 RB-02)', () => {
  it('reads the legacy BIS camelCase value into the canonical kebab-case status', () => {
    expect(Object.isFrozen(BIS_HISTORY_ROW_STATUS_ALIASES)).toBe(true);
    expect(BIS_HISTORY_ROW_STATUS_ALIASES.rollbackClipped).toBe('rollback-clipped');
    expect(historyRowStatusFromBis('rollbackClipped')).toBe('rollback-clipped');
    for (const status of HISTORY_ROW_STATUSES) {
      expect(historyRowStatusFromBis(status)).toBe(status);
    }
    expect(() => historyRowStatusFromBis('rollback_clipped')).toThrow(HistoryContractError);
    expect(() => historyRowStatusFromBis('ROLLBACK-CLIPPED')).toThrow(HistoryContractError);
  });
});

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * F-03: explicit mapping between the nine logical `HistoryRow.rowKind` values
 * and the BIS storage discriminators (`feature` / `directEdit` / `import`) plus
 * the independent `VariableRow` anchor.
 *
 * # Scope and non-claims
 *
 * Pure shared mapping functions and tables. This module does **not** change the
 * BIS schema, write BIS, register RPC or migrate a document. The private BIS
 * schema offers only `Feature.rowKind = feature | directEdit | import` and a
 * separate `VariableRow.variableKind = variable | queryVariable`; the nine
 * logical row families stay the single API/JSON vocabulary because that is
 * what ADR-MAP-08 and `history-contract.ts` freeze.
 *
 * # Invariants
 *
 * - `import` is a BIS storage discriminator only. It projects to the logical
 *   `feature` row kind; it is never a tenth logical kind.
 * - `directEdit` must be consistent: the logical row kind, the BIS
 *   `rowKind=directEdit` discriminator and the `DirectEdit` element class must
 *   all agree. Any one-sided value fails closed.
 * - `sketch` and `variable`/`queryVariable` are not Feature rows; their
 *   anchors are the sketch element and `VariableRow` respectively.
 * - Unknown values fail closed with `history/invalid-row-kind` /
 *   `history/invalid-status`; nothing is guessed from an output kind.
 */

import {
  HISTORY_ROW_KINDS,
  HISTORY_ROW_STATUSES,
  HistoryContractError,
  type HistoryRowStatus,
  type HistoryRowType,
} from './history-contract.js';

// =============================================================================
// BIS storage vocabulary
// =============================================================================

/** BIS `Feature.rowKind` storage discriminator (design-only, not a write API). */
export const BIS_FEATURE_ROW_KINDS = Object.freeze([
  'feature',
  'directEdit',
  'import',
] as const);

export type BisFeatureRowKind = (typeof BIS_FEATURE_ROW_KINDS)[number];

/** Storage element that carries the persisted row anchor. */
export const BIS_ROW_ANCHORS = Object.freeze([
  'feature',
  'directEdit',
  'sketch',
  'variableRow',
] as const);

export type BisRowAnchor = (typeof BIS_ROW_ANCHORS)[number];

/** Explicit one-row-per-logical-kind mapping. */
export interface HistoryRowStorageMapping {
  readonly logical: HistoryRowType;
  readonly anchor: BisRowAnchor;
  /** Present for Feature/DirectEdit-backed logical rows. */
  readonly bisRowKind?: BisFeatureRowKind;
  /** Present for VariableRow-backed logical rows. */
  readonly variableKind?: 'variable' | 'queryVariable';
}

/**
 * The complete F-03 mapping. `plane`/`compositePart`/`derived`/`mateConnector`
 * are persisted as Feature rows and distinguished by the persisted logical
 * `historyRowKind`, not by `Feature.rowKind`.
 */
const HISTORY_ROW_STORAGE_MAPPING_TABLE: Record<
  HistoryRowType,
  HistoryRowStorageMapping
> = {
  feature: { logical: 'feature', anchor: 'feature', bisRowKind: 'feature' },
  sketch: { logical: 'sketch', anchor: 'sketch' },
  plane: { logical: 'plane', anchor: 'feature', bisRowKind: 'feature' },
  variable: { logical: 'variable', anchor: 'variableRow', variableKind: 'variable' },
  queryVariable: {
    logical: 'queryVariable',
    anchor: 'variableRow',
    variableKind: 'queryVariable',
  },
  compositePart: {
    logical: 'compositePart',
    anchor: 'feature',
    bisRowKind: 'feature',
  },
  derived: { logical: 'derived', anchor: 'feature', bisRowKind: 'feature' },
  mateConnector: {
    logical: 'mateConnector',
    anchor: 'feature',
    bisRowKind: 'feature',
  },
  directEdit: { logical: 'directEdit', anchor: 'directEdit', bisRowKind: 'directEdit' },
};

// Freeze each row as well as the outer table: the lookup result is shared
// contract data, so a consumer must not be able to mutate an entry in place.
for (const mapping of Object.values(HISTORY_ROW_STORAGE_MAPPING_TABLE)) {
  Object.freeze(mapping);
}

export const HISTORY_ROW_STORAGE_MAPPINGS: Readonly<
  Record<HistoryRowType, HistoryRowStorageMapping>
> = Object.freeze(HISTORY_ROW_STORAGE_MAPPING_TABLE);

const HISTORY_ROW_KIND_LOOKUP = new Set<string>(HISTORY_ROW_KINDS);
const BIS_FEATURE_ROW_KIND_LOOKUP = new Set<string>(BIS_FEATURE_ROW_KINDS);

function isHistoryRowKind(value: unknown): value is HistoryRowType {
  return typeof value === 'string' && HISTORY_ROW_KIND_LOOKUP.has(value);
}

function isBisFeatureRowKind(value: unknown): value is BisFeatureRowKind {
  return typeof value === 'string' && BIS_FEATURE_ROW_KIND_LOOKUP.has(value);
}

/** Strict mapping lookup; unknown/prototype keys fail closed. */
export function bisStorageOf(
  historyRowKind: HistoryRowType,
  path = 'rowKind',
): HistoryRowStorageMapping {
  if (!isHistoryRowKind(historyRowKind)) {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      path,
      `Unknown logical history row kind ${JSON.stringify(historyRowKind) ?? 'undefined'}`,
    );
  }
  return HISTORY_ROW_STORAGE_MAPPINGS[historyRowKind];
}

/** BIS `Feature.rowKind` for a logical row, or null for non-Feature anchors. */
export function bisFeatureRowKindOf(
  historyRowKind: HistoryRowType,
  path = 'rowKind',
): BisFeatureRowKind | null {
  return bisStorageOf(historyRowKind, path).bisRowKind ?? null;
}

/** `VariableRow.variableKind` for a logical row, or null for non-variable rows. */
export function variableKindOf(
  historyRowKind: HistoryRowType,
  path = 'rowKind',
): 'variable' | 'queryVariable' | null {
  return bisStorageOf(historyRowKind, path).variableKind ?? null;
}

/**
 * Project a BIS Feature storage discriminator onto the logical vocabulary.
 *
 * `import` -> `feature` by definition. A persisted logical `historyRowKind`
 * may refine a generic `feature` storage row (`plane`, `compositePart`,
 * `derived`, `mateConnector`); inconsistent combinations fail closed. For
 * `import`, the decision fixes the logical kind at `feature`.
 */
export function historyRowKindFromBisFeatureRowKind(
  bisRowKind: BisFeatureRowKind,
  persistedHistoryRowKind?: unknown,
  path = 'rowKind',
): HistoryRowType {
  if (!isBisFeatureRowKind(bisRowKind)) {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      path,
      `Unknown BIS Feature rowKind ${JSON.stringify(bisRowKind) ?? 'undefined'}`,
    );
  }
  if (persistedHistoryRowKind !== undefined) {
    if (!isHistoryRowKind(persistedHistoryRowKind)) {
      throw new HistoryContractError(
        'history/invalid-row-kind',
        `${path}.historyRowKind`,
        `Unknown persisted historyRowKind ${JSON.stringify(persistedHistoryRowKind) ?? 'undefined'}`,
      );
    }
    if (bisRowKind === 'import' && persistedHistoryRowKind !== 'feature') {
      throw new HistoryContractError(
        'history/invalid-row-kind',
        `${path}.historyRowKind`,
        'A BIS import row projects to logical feature; it is not a separate logical kind',
      );
    }
    if (
      bisRowKind === 'feature' &&
      bisFeatureRowKindOf(persistedHistoryRowKind) !== 'feature'
    ) {
      throw new HistoryContractError(
        'history/invalid-row-kind',
        `${path}.historyRowKind`,
        `Logical ${persistedHistoryRowKind} cannot be stored as a plain Feature row`,
      );
    }
    if (bisRowKind === 'directEdit' && persistedHistoryRowKind !== 'directEdit') {
      throw new HistoryContractError(
        'history/invalid-row-kind',
        `${path}.historyRowKind`,
        'A BIS directEdit row requires logical directEdit',
      );
    }
    return persistedHistoryRowKind;
  }
  return bisRowKind === 'directEdit' ? 'directEdit' : 'feature';
}

/**
 * Assert that the logical `directEdit` kind and the BIS storage facts agree.
 * `isDirectEditElement` must describe the persisted element class
 * (`DirectEdit` subclass), not a derived guess.
 */
export function assertDirectEditConsistency(
  historyRowKind: HistoryRowType,
  storage: {
    readonly bisRowKind: BisFeatureRowKind;
    readonly isDirectEditElement: boolean;
  },
  path = 'rowKind',
): void {
  const mapping = bisStorageOf(historyRowKind, path);
  if (mapping.anchor !== 'feature' && mapping.anchor !== 'directEdit') {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      path,
      `Logical ${historyRowKind} is not a Feature/DirectEdit row and cannot carry a Feature.rowKind`,
    );
  }
  if (!isBisFeatureRowKind(storage.bisRowKind)) {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      `${path}.bisRowKind`,
      `Unknown BIS Feature rowKind ${JSON.stringify(storage.bisRowKind) ?? 'undefined'}`,
    );
  }
  if (typeof storage.isDirectEditElement !== 'boolean') {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      `${path}.isDirectEditElement`,
      'isDirectEditElement must be an explicit boolean storage fact',
    );
  }
  if (historyRowKind === 'directEdit') {
    if (storage.bisRowKind !== 'directEdit' || storage.isDirectEditElement !== true) {
      throw new HistoryContractError(
        'history/invalid-row-kind',
        path,
        'Logical directEdit requires BIS rowKind=directEdit and a DirectEdit element',
      );
    }
    return;
  }
  if (storage.bisRowKind === 'directEdit' || storage.isDirectEditElement) {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      path,
      `Logical ${historyRowKind} cannot be stored as a DirectEdit row`,
    );
  }
}

/** Assert `VariableRow.variableKind` matches the logical variable row kind. */
export function assertVariableRowConsistency(
  historyRowKind: HistoryRowType,
  variableKind: unknown,
  path = 'variableKind',
): void {
  const expected = variableKindOf(historyRowKind, 'rowKind');
  if (expected === null) {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      path,
      `Logical ${historyRowKind} is not a VariableRow-backed row`,
    );
  }
  if (variableKind !== expected) {
    throw new HistoryContractError(
      'history/invalid-row-kind',
      path,
      `VariableRow.variableKind must be "${expected}" for logical ${historyRowKind}`,
    );
  }
}

// =============================================================================
// Status spelling (F-05 RB-02)
// =============================================================================

/**
 * BIS design aliases that are accepted only by the read adapter. The canonical
 * wire/logical value is always `rollback-clipped` (kebab-case).
 */
export const BIS_HISTORY_ROW_STATUS_ALIASES = Object.freeze({
  rollbackClipped: 'rollback-clipped',
} as const);

const HISTORY_ROW_STATUS_LOOKUP = new Set<string>(HISTORY_ROW_STATUSES);

/**
 * Read-adapter for a BIS row status string. Canonical values pass through; the
 * legacy `rollbackClipped` spelling normalizes to `rollback-clipped`. New
 * writes must use the canonical kebab-case value.
 */
export function historyRowStatusFromBis(
  value: unknown,
  path = 'rowStatus',
): HistoryRowStatus {
  if (typeof value === 'string' && HISTORY_ROW_STATUS_LOOKUP.has(value)) {
    return value as HistoryRowStatus;
  }
  if (value === 'rollbackClipped') return 'rollback-clipped';
  throw new HistoryContractError(
    'history/invalid-status',
    path,
    `Unknown BIS history row status ${JSON.stringify(value) ?? 'undefined'}`,
  );
}

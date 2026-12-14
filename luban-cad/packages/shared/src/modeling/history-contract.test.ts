/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the additive ordered-history / output / instance-path
 * contract (Phase 0 T1-B). Pure unit tests only: no RPC, backend, BIS, kernel,
 * clock or randomness.
 */

import { afterEach, describe, expect, it } from 'vitest';
import {
  type FeatureInstanceId,
  type StableId,
} from './identity.js';
import {
  isUnpinnedPersistentRef,
  type UnpinnedRefScope,
} from './unpinned-identity.js';
import {
  assertOutputRefScopeForConsumption,
  effectiveHistoryRowStatus,
  type FeatureInstancePath,
  featureInstancePathIdentityIds,
  featureInstancePathIdentityKey,
  featurePathIdentityKey,
  featureRefMatchesOutputRef,
  formatOutputRevisionWire,
  HISTORY_ROW_KINDS,
  HISTORY_ROW_STATUSES,
  HistoryContractError,
  type HistoryRow,
  type HistoryRowInputRef,
  type HistoryRowOutputRef,
  type HistoryRowStatus,
  isOutputRef,
  isOutputRevision,
  OUTPUT_REVISION_MAX,
  OUTPUT_VALIDITIES,
  type OutputRef,
  outputRefFromFeatureRef,
  outputRefScopeMode,
  outputRefToFeatureRef,
  type OutputRevision,
  parseFeatureInstancePath,
  parseHistoryRow,
  parseHistoryRows,
  parseOutputRef,
  parseOutputRevision,
  parseOutputRevisionWire,
  reorderFeatureInstancePaths,
  reorderHistoryRows,
  resizeFeatureInstancePaths,
  type RowId,
  setFeatureInstanceSkipped,
  validateCanonicalOutputRef,
  validateHistoryRow,
  validateHistoryRows,
} from './history-contract.js';

const sid = (value: string): StableId => value as StableId;
const fid = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const rid = (value: string): RowId => value as RowId;
const rev = (value: number): OutputRevision => parseOutputRevision(value);

function scope(overrides: Partial<UnpinnedRefScope> = {}): UnpinnedRefScope {
  return {
    documentRef: { documentToken: 'doc-token-1' as never },
    workspaceRef: { workspaceId: sid('lbid_workspace_1'), workspaceKind: 'partStudio' },
    versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
    configContext: { mode: 'default' },
    ...overrides,
  };
}

function outputRef(overrides: Partial<OutputRef> = {}): OutputRef {
  return {
    scope: scope(),
    featureId: fid('lbid_feature_instance_1'),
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
      version: { paramsVersion: 2, definitionVersion: 1 },
    },
    inputs: [],
    outputs: [],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

function instancePath(
  id: string,
  index: number,
  origin: FeatureInstancePath['segments'][number]['origin'] = 'pattern',
): FeatureInstancePath {
  return {
    segments: [
      {
        featureInstanceId: fid(id),
        origin,
        originFeatureInstanceId: fid('lbid_feature_instance_seed'),
        metadata: { instanceIndex: index, instanceName: `instance-${index}` },
      },
    ],
  };
}

describe('OutputRef (revision-pinned logical output)', () => {
  it('parses and projects to the canonical identity FeatureRef', () => {
    const ref = outputRef();
    expect(parseOutputRef(ref)).toEqual(ref);
    expect(isOutputRef(ref)).toBe(true);

    const featureRef = outputRefToFeatureRef(ref);
    expect(featureRef).toEqual({
      kind: 'feature',
      scope: ref.scope,
      featureInstanceId: ref.featureId,
      portId: ref.portId,
    });
    // OutputRef is not a second PersistentRef union: the revision-pinned
    // output is not itself a PersistentRef, while its FeatureRef projection is
    // a valid unpinned (v1 ID-only) identity ref.
    expect(isUnpinnedPersistentRef(ref)).toBe(false);
    expect(isUnpinnedPersistentRef(featureRef)).toBe(true);
    expect(featureRefMatchesOutputRef(featureRef, ref)).toBe(true);

    // The output revision/kind are not feature identity: a different revision
    // and output kind still match the same feature/port.
    expect(featureRefMatchesOutputRef(featureRef, outputRef({ outputRevision: rev(9), kind: 'sheet' }))).toBe(true);
    expect(featureRefMatchesOutputRef(featureRef, outputRef({ portId: 'surface' }))).toBe(false);
    expect(featureRefMatchesOutputRef(featureRef, outputRef({ featureId: fid('lbid_feature_instance_2') }))).toBe(false);

    expect(
      outputRefFromFeatureRef(featureRef, { outputRevision: rev(4), kind: 'solid', bodySetId: 'lbid_bodyset_1' }),
    ).toEqual({
      scope: ref.scope,
      featureId: ref.featureId,
      portId: ref.portId,
      outputRevision: 4,
      kind: 'solid',
      bodySetId: 'lbid_bodyset_1',
    });
  });

  it('uses the strict scope parser: exactly one version pin and no default configId', () => {
    const multiPinScopes: Array<UnpinnedRefScope['versionRef']> = [
      { kind: 'pinned', changesetId: 'changeset-1', namedVersionId: 'named-1' },
      { kind: 'pinned', changesetId: 'changeset-1', changesetIndex: 3 },
      { kind: 'pinned', namedVersionId: 'named-1', changesetIndex: 3 },
    ];
    for (const versionRef of multiPinScopes) {
      let error: unknown;
      try {
        parseOutputRef({ ...outputRef(), scope: scope({ versionRef }) });
      } catch (caught) {
        error = caught;
      }
      expect(error).toBeInstanceOf(HistoryContractError);
      expect((error as HistoryContractError).code).toBe('output/invalid-scope');
    }

    let configError: unknown;
    try {
      parseOutputRef({
        ...outputRef(),
        scope: scope({ configContext: { mode: 'default', configId: 'cfg-1' } }),
      });
    } catch (caught) {
      configError = caught;
    }
    expect(configError).toBeInstanceOf(HistoryContractError);
    expect((configError as HistoryContractError).code).toBe('output/invalid-scope');

    // Legal single-pin scopes (existing fixtures) are not mis-killed.
    for (const versionRef of [
      { kind: 'pinned' as const, changesetId: 'changeset-1' },
      { kind: 'pinned' as const, namedVersionId: 'named-1' },
      { kind: 'pinned' as const, changesetIndex: 3 },
    ]) {
      expect(parseOutputRef({ ...outputRef(), scope: scope({ versionRef }) })).toEqual({
        ...outputRef(),
        scope: scope({ versionRef }),
      });
    }
  });

  it('rejects non-positive revisions, unknown kinds and legacy identity fields', () => {
    expect(isOutputRef(outputRef({ outputRevision: 0 as never }))).toBe(false);
    expect(isOutputRef(outputRef({ outputRevision: -1 as never }))).toBe(false);
    expect(isOutputRef(outputRef({ outputRevision: 1.5 as never }))).toBe(false);
    expect(isOutputRef(outputRef({ outputRevision: '3' as never }))).toBe(false);
    expect(isOutputRef(outputRef({ outputRevision: (OUTPUT_REVISION_MAX + 1) as never }))).toBe(false);
    expect(isOutputRef(outputRef({ kind: 'part' as never }))).toBe(false);
    expect(isOutputRef(outputRef({ featureId: '12' as never }))).toBe(false);
    for (const featureId of ['__proto__', 'constructor', 'prototype']) {
      expect(isOutputRef(outputRef({ featureId: featureId as never }))).toBe(false);
    }

    for (const legacy of ['bodyKey', 'ECInstanceId', 'nodeId', 'regionIndex', 'instanceIndex']) {
      let error: unknown;
      try {
        parseOutputRef({ ...outputRef(), [legacy]: 1 });
      } catch (caught) {
        error = caught;
      }
      expect(error, legacy).toBeInstanceOf(HistoryContractError);
      expect((error as HistoryContractError).code).toBe('output/legacy-identity-field');
    }
  });
});

describe('FeatureInstancePath (persistent instance identity, non-identity metadata)', () => {
  it('parses pattern/mirror/derived segments and ignores metadata in identity', () => {
    const path: FeatureInstancePath = {
      segments: [
        {
          featureInstanceId: fid('lbid_instance_1'),
          origin: 'pattern',
          originFeatureInstanceId: fid('lbid_feature_seed'),
          metadata: { instanceIndex: 1, instanceName: 'inst-1', skipped: false },
        },
        {
          featureInstanceId: fid('lbid_instance_2'),
          origin: 'mirror',
          originGeometryOpId: 'op-mirror-1',
          metadata: { instanceIndex: 2, creationOrdinal: 7 },
        },
      ],
    };
    expect(parseFeatureInstancePath(path)).toEqual(path);
    expect(featureInstancePathIdentityIds(path)).toEqual([fid('lbid_instance_1'), fid('lbid_instance_2')]);

    const withOtherMetadata = parseFeatureInstancePath({
      segments: path.segments.map((segment, index) => ({
        ...segment,
        metadata: { instanceIndex: 100 + index, instanceName: `renamed-${index}`, skipped: true },
      })),
    });
    expect(featureInstancePathIdentityKey(withOtherMetadata)).toBe(featureInstancePathIdentityKey(path));

    expect(() =>
      parseFeatureInstancePath({
        segments: [path.segments[0], path.segments[0]],
      }),
    ).toThrow(HistoryContractError);
  });

  it('reorder only changes display metadata, never FeatureInstanceId', () => {
    const paths = [instancePath('lbid_instance_a', 1), instancePath('lbid_instance_b', 2), instancePath('lbid_instance_c', 3)];
    const before = paths.map(featureInstancePathIdentityKey).sort();

    const reordered = reorderFeatureInstancePaths(paths, 0, 3);
    expect(reordered.ok).toBe(true);
    expect(reordered.code).toBeNull();
    expect(reordered.paths.map(featureInstancePathIdentityKey).sort()).toEqual(before);
    expect(reordered.paths.map((entry) => entry.segments[0].featureInstanceId)).toEqual([
      fid('lbid_instance_b'),
      fid('lbid_instance_c'),
      fid('lbid_instance_a'),
    ]);
    expect(reordered.paths.map((entry) => entry.segments[0].metadata?.instanceIndex)).toEqual([1, 2, 3]);
    // Original input is untouched.
    expect(paths[0].segments[0].featureInstanceId).toBe(fid('lbid_instance_a'));
    expect(paths[0].segments[0].metadata?.instanceIndex).toBe(1);

    const duplicate = reorderFeatureInstancePaths([paths[0], paths[0]], 0, 2);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('instance-path/duplicate-id');
  });

  it('shrinking count preserves identity; growing cannot mint an identity', () => {
    const paths = [instancePath('lbid_instance_a', 1), instancePath('lbid_instance_b', 2)];
    const shrink = resizeFeatureInstancePaths(paths, 1);
    expect(shrink.ok).toBe(true);
    expect(shrink.paths.map(featureInstancePathIdentityKey)).toEqual([featureInstancePathIdentityKey(paths[0])]);

    const grow = resizeFeatureInstancePaths(paths, 3);
    expect(grow.ok).toBe(false);
    expect(grow.code).toBe('instance-path/identity-allocation-required');
    expect(grow.paths).toEqual(paths);
  });

  it('resize rejects duplicate identities and reindexes metadata after shrinking', () => {
    const paths = [
      instancePath('lbid_instance_a', 7),
      instancePath('lbid_instance_b', 8),
      instancePath('lbid_instance_c', 9),
    ];
    const shrink = resizeFeatureInstancePaths(paths, 2);
    expect(shrink.ok).toBe(true);
    expect(shrink.paths.map((entry) => entry.segments[0].featureInstanceId)).toEqual([
      fid('lbid_instance_a'),
      fid('lbid_instance_b'),
    ]);
    expect(shrink.paths.map((entry) => entry.segments[0].metadata?.instanceIndex)).toEqual([1, 2]);
    // The caller's input paths are not mutated.
    expect(paths.map((entry) => entry.segments[0].metadata?.instanceIndex)).toEqual([7, 8, 9]);

    const duplicate = resizeFeatureInstancePaths([paths[0], paths[0]], 1);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('instance-path/duplicate-id');
  });

  it('path-list helpers return structured errors for non-array input', () => {
    const badInputs: Array<[string, unknown]> = [
      ['undefined', undefined],
      ['null', null],
      ['object', {}],
      ['string', 'paths'],
    ];
    for (const [label, bad] of badInputs) {
      const resized = resizeFeatureInstancePaths(bad as never, 1);
      expect(resized.ok, label).toBe(false);
      expect(resized.code, label).toBe('instance-path/invalid');
      expect(resized.paths, label).toEqual([]);

      const reordered = reorderFeatureInstancePaths(bad as never, 0, 1);
      expect(reordered.ok, label).toBe(false);
      expect(reordered.code, label).toBe('instance-path/invalid');
      expect(reordered.paths, label).toEqual([]);
    }
  });

  it('skip is metadata and does not change identity', () => {
    const path = instancePath('lbid_instance_a', 1);
    const skipped = setFeatureInstanceSkipped(path, true);
    expect(skipped.segments[0].metadata?.skipped).toBe(true);
    expect(featureInstancePathIdentityKey(skipped)).toBe(featureInstancePathIdentityKey(path));
    expect(path.segments[0].metadata?.skipped).toBeUndefined();
  });
});

describe('HistoryRow (stable rowId, semantic position, five-state status)', () => {
  it('parses an active row and every effective status state', () => {
    expect(parseHistoryRow(row())).toEqual(row());

    const pending = row({ status: 'pending', pending: { sinceRevision: rev(2), reason: 'paused-regeneration' } });
    const faulted = row({
      status: 'faulted',
      fault: {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: rev(2),
        diagnostics: [{ code: 'executor/fault', message: 'failed' }],
        releaseBlocked: true,
      },
    });
    const suppressed = row({ status: 'suppressed', suppression: { cause: 'user' } });
    const clipped = row({ status: 'rollback-clipped', rollback: { clipped: true, cursorRevision: rev(2) } });

    expect(HISTORY_ROW_STATUSES).toEqual([
      'active',
      'pending',
      'faulted',
      'suppressed',
      'rollback-clipped',
    ]);
    for (const candidate of [pending, faulted, suppressed, clipped]) {
      expect(parseHistoryRow(candidate)).toEqual(candidate);
    }
  });

  it('enforces precedence: rollback > suppression > fault > pending > active', () => {
    // A suppressed row keeps its inner fault/pending state without losing it.
    const suppressedWithFault = row({
      status: 'suppressed',
      suppression: { cause: 'user' },
      fault: {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: rev(3),
        diagnostics: [],
        releaseBlocked: true,
      },
      pending: { sinceRevision: rev(2) },
    });
    expect(parseHistoryRow(suppressedWithFault)).toEqual(suppressedWithFault);

    const clippedWithAll = row({
      status: 'rollback-clipped',
      rollback: { clipped: true, cursorRevision: rev(4) },
      suppression: { cause: 'cascade', causedByRowId: rid('row-0') },
      fault: {
        code: 'executor/fault',
        cause: 'reference',
        failedRevision: rev(3),
        diagnostics: [],
        releaseBlocked: true,
      },
      pending: { sinceRevision: rev(3) },
    });
    expect(parseHistoryRow(clippedWithAll)).toEqual(clippedWithAll);

    const faultState: NonNullable<HistoryRow['fault']> = {
      code: 'executor/fault',
      cause: 'evaluation',
      failedRevision: rev(2),
      diagnostics: [],
      releaseBlocked: true,
    };
    const pendingState: NonNullable<HistoryRow['pending']> = { sinceRevision: rev(2) };
    const mismatchCases: Array<[HistoryRowStatus, Partial<HistoryRow>]> = [
      ['active', { fault: faultState }],
      ['active', { pending: pendingState }],
      ['pending', {}],
      ['faulted', {}],
      ['suppressed', {}],
      ['rollback-clipped', { rollback: { clipped: false } }],
    ];
    for (const [status, overrides] of mismatchCases) {
      expect(() => parseHistoryRow(row({ status, ...overrides }))).toThrow(HistoryContractError);
    }
  });

  it('rejects pending.sinceRevision outside the canonical outputRevision domain (P2)', () => {
    for (const sinceRevision of [0, -1, 1.5, Number.NaN, 2 ** 53, OUTPUT_REVISION_MAX + 1]) {
      expect(() => parseHistoryRow(row({
        status: 'pending',
        pending: { sinceRevision: sinceRevision as never },
      })), String(sinceRevision)).toThrow(HistoryContractError);
    }
    const valid = parseHistoryRow(row({
      status: 'pending',
      pending: { sinceRevision: rev(1) },
    }));
    expect(valid.pending?.sinceRevision).toBe(1);
  });

  it('rejects numeric rowId/legacy positional identity and duplicate ids/positions', () => {
    expect(() => parseHistoryRow(row({ rowId: rid('42') }))).toThrow(HistoryContractError);
    expect(() => parseHistoryRow(row({ historyPosition: 0 }))).toThrow(HistoryContractError);
    expect(() => parseHistoryRow({ ...row(), index: 0 })).toThrow(HistoryContractError);

    const duplicateRow = row({ rowId: rid('row-1') });
    const duplicatePosition = row({ rowId: rid('row-2') });
    const duplicates = validateHistoryRows([duplicateRow, duplicatePosition]);
    expect(duplicates.ok).toBe(false);
    expect(duplicates.code).toBe('history/duplicate-position');
  });

  it('rejects forward/self/unknown input references and accepts producer-first order', () => {
    const first = rowWithOutput('row-1', 1, { featureInstanceId: fid('lbid_fi_1') });
    const second = rowWithOutput('row-2', 2, {
      featureInstanceId: fid('lbid_fi_2'),
      inputs: [{ inputId: 'body', sourceRowId: rid('row-1'), portId: 'body', expectedOutputRevision: rev(3) }],
    });
    const valid = validateHistoryRows([first, second]);
    expect(valid.ok).toBe(true);
    expect(valid.order).toEqual([rid('row-1'), rid('row-2')]);

    const forward = validateHistoryRows([
      rowWithOutput('row-1', 1, {
        inputs: [{ inputId: 'body', sourceRowId: rid('row-2'), portId: 'body' }],
      }),
      rowWithOutput('row-2', 2, { featureInstanceId: fid('lbid_fi_2') }),
    ]);
    expect(forward.code).toBe('history/forward-reference');

    const self = validateHistoryRows([
      rowWithOutput('row-1', 1, {
        inputs: [{ inputId: 'body', sourceRowId: rid('row-1'), portId: 'body' }],
      }),
    ]);
    expect(self.code).toBe('history/self-reference');

    const unknown = validateHistoryRows([
      rowWithOutput('row-1', 1, {
        inputs: [{ inputId: 'body', sourceRowId: rid('row-404'), portId: 'body' }],
      }),
    ]);
    expect(unknown.code).toBe('history/unknown-source-row');
  });

  it('reorder keeps rowId/featureInstanceId and refreshes only historyPosition', () => {
    const rows = [
      row({ rowId: rid('row-1'), historyPosition: 1, featureInstanceId: fid('lbid_fi_1') }),
      row({ rowId: rid('row-2'), historyPosition: 2, featureInstanceId: fid('lbid_fi_2') }),
      row({ rowId: rid('row-3'), historyPosition: 3, featureInstanceId: fid('lbid_fi_3') }),
    ];
    const result = reorderHistoryRows(rows, rid('row-1'), 3);
    expect(result.ok).toBe(true);
    expect(result.rows.map((entry) => entry.rowId)).toEqual([rid('row-2'), rid('row-3'), rid('row-1')]);
    expect(result.rows.map((entry) => entry.featureInstanceId)).toEqual([
      fid('lbid_fi_2'),
      fid('lbid_fi_3'),
      fid('lbid_fi_1'),
    ]);
    expect(result.rows.map((entry) => entry.historyPosition)).toEqual([1, 2, 3]);

    const dependent = [
      rowWithOutput('row-1', 1, { featureInstanceId: fid('lbid_fi_1') }),
      rowWithOutput('row-2', 2, {
        featureInstanceId: fid('lbid_fi_2'),
        inputs: [{ inputId: 'body', sourceRowId: rid('row-1'), portId: 'body' }],
      }),
    ];
    const rejected = reorderHistoryRows(dependent, rid('row-1'), 2);
    expect(rejected.ok).toBe(false);
    expect(rejected.code).toBe('history/forward-reference');
    expect(rejected.rows).toEqual(dependent);
  });

  it('output refs: duplicate ports are rejected and non-active rows cannot expose valid output', () => {
    const withOutputs = row({
      outputs: [
        { portId: 'body', output: outputRef(), validity: 'valid' },
        { portId: 'body', output: outputRef({ portId: 'surface' }), validity: 'valid' },
      ],
    });
    expect(() => parseHistoryRow(withOutputs)).toThrow(HistoryContractError);

    const suppressedValid = row({
      status: 'suppressed',
      suppression: { cause: 'cascade', causedByRowId: rid('row-0') },
      outputs: [{ portId: 'body', output: outputRef(), validity: 'valid' }],
    });
    const result = validateHistoryRows([suppressedValid]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/status-mismatch');

    const suppressedOutput = row({
      status: 'suppressed',
      suppression: { cause: 'user' },
      outputs: [{ portId: 'body', output: outputRef(), validity: 'suppressed' }],
    });
    expect(parseHistoryRow(suppressedOutput)).toEqual(suppressedOutput);
  });

  it('row kinds include every ADR-MAP-08 history row family', () => {
    expect(HISTORY_ROW_KINDS).toEqual([
      'feature',
      'sketch',
      'plane',
      'variable',
      'queryVariable',
      'compositePart',
      'derived',
      'mateConnector',
      'directEdit',
    ]);
    for (const kind of HISTORY_ROW_KINDS) {
      expect(parseHistoryRow(row({ rowKind: kind })).rowKind).toBe(kind);
    }
  });

  it('parseHistoryRows validates the whole list', () => {
    expect(() => parseHistoryRows([row()])).not.toThrow();
    expect(() => parseHistoryRows([row(), row({ historyPosition: 2 })])).toThrow(HistoryContractError);
  });
});

// =============================================================================
// T1-N hardening: source validity, ownership, pins, prototype-safe ids/scope
// =============================================================================

function statusState(status: HistoryRowStatus): Partial<HistoryRow> {
  switch (status) {
    case 'active':
      return {};
    case 'pending':
      return { pending: { sinceRevision: rev(2) } };
    case 'faulted':
      return {
        fault: {
          code: 'executor/fault',
          cause: 'evaluation',
          failedRevision: rev(2),
          diagnostics: [],
          releaseBlocked: true,
        },
      };
    case 'suppressed':
      return { suppression: { cause: 'user' } };
    case 'rollback-clipped':
      return { rollback: { clipped: true, cursorRevision: rev(2) } };
  }
}

interface RowOutputOptions {
  outputValidity?: HistoryRowOutputRef['validity'];
  outputPortId?: string;
  outputKind?: OutputRef['kind'];
  outputRevision?: OutputRevision;
  outputInstancePath?: FeatureInstancePath;
  outputFeatureId?: FeatureInstanceId;
  outputs?: HistoryRowOutputRef[];
}

function rowWithOutput(
  id: string,
  position: number,
  overrides: Partial<HistoryRow> & RowOutputOptions = {},
): HistoryRow {
  const status = overrides.status ?? 'active';
  const featureId = overrides.featureInstanceId ?? fid(`lbid_fi_${id}`);
  const {
    outputValidity,
    outputPortId,
    outputKind,
    outputRevision,
    outputInstancePath,
    outputFeatureId,
    outputs: explicitOutputs,
    ...rowOverrides
  } = overrides;
  const output = outputRef({
    featureId: outputFeatureId ?? featureId,
    portId: outputPortId ?? 'body',
    ...(outputKind === undefined ? {} : { kind: outputKind }),
    ...(outputRevision === undefined ? {} : { outputRevision }),
    ...(outputInstancePath === undefined ? {} : { instancePath: outputInstancePath }),
  });
  const defaultValidity: HistoryRowOutputRef['validity'] =
    status === 'active' ? 'valid' : status === 'pending' ? 'stale' : status;
  const outputs = explicitOutputs ?? [
    {
      portId: output.portId,
      output,
      validity: outputValidity ?? defaultValidity,
    },
  ];
  return row({
    rowId: rid(id),
    historyPosition: position,
    featureInstanceId: featureId,
    ...statusState(status),
    outputs,
    ...rowOverrides,
    status,
  });
}

describe('source row status and output validity (P0-1)', () => {
  it('accepts an active source with a valid output and rejects all four non-active source states', () => {
    const input: HistoryRowInputRef = {
      inputId: 'body',
      sourceRowId: rid('source'),
      portId: 'body',
      expectedOutputRevision: rev(3),
      expectedKind: 'solid',
    };
    const valid = validateHistoryRows([
      rowWithOutput('source', 1),
      rowWithOutput('consumer', 2, { inputs: [input] }),
    ]);
    expect(valid.ok).toBe(true);
    expect(valid.code).toBeNull();

    for (const status of ['pending', 'faulted', 'suppressed', 'rollback-clipped'] as const) {
      const result = validateHistoryRows([
        rowWithOutput('source', 1, { status }),
        rowWithOutput('consumer', 2, { inputs: [input] }),
      ]);
      expect(result.ok, status).toBe(false);
      expect(result.code, status).toBe('history/source-not-active');
      expect(result.diagnostics[0].details?.sourceStatus, status).toBe(status);
    }
  });

  it('rejects an active source whose current output is not valid', () => {
    const result = validateHistoryRows([
      rowWithOutput('source', 1, { outputValidity: 'stale' }),
      rowWithOutput('consumer', 2, {
        inputs: [{ inputId: 'body', sourceRowId: rid('source'), portId: 'body' }],
      }),
    ]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/source-output-invalid');
  });

  it('never treats an input as implicitly optional for an active consumer', () => {
    const explicitOptional = validateHistoryRows([
      rowWithOutput('source', 1, { status: 'suppressed' }),
      rowWithOutput('consumer', 2, {
        inputs: [{ inputId: 'body', sourceRowId: rid('source'), portId: 'body', optional: true }],
      }),
    ]);
    expect(explicitOptional.ok).toBe(false);
    expect(explicitOptional.code).toBe('history/source-not-active');
    expect(explicitOptional.diagnostics[0].details?.optional).toBe(true);

    const badOptional = validateHistoryRow(
      row({
        inputs: [
          {
            inputId: 'body',
            sourceRowId: rid('row-0'),
            portId: 'body',
            optional: 'yes' as never,
          },
        ],
      }),
    );
    expect(badOptional.ok).toBe(false);
    expect(badOptional.code).toBe('history/invalid-input');
  });

  it('allows a cascade-suppressed consumer to retain the dependency edge', () => {
    const result = validateHistoryRows([
      rowWithOutput('source', 1, { status: 'suppressed' }),
      rowWithOutput('consumer', 2, {
        status: 'suppressed',
        suppression: { cause: 'cascade', causedByRowId: rid('source') },
        inputs: [{ inputId: 'body', sourceRowId: rid('source'), portId: 'body' }],
      }),
    ]);
    expect(result.ok).toBe(true);
  });
});

describe('last-healthy bounds and cascade/dirty references (T1-S)', () => {
  it('requires lastHealthyOutputRevision to precede the current/failed revision', () => {
    const healthyOutput = row({
      outputs: [{
        portId: 'body',
        output: outputRef({ outputRevision: rev(3) }),
        validity: 'valid',
        lastHealthyOutputRevision: rev(2),
      }],
    });
    expect(parseHistoryRow(healthyOutput).outputs[0].lastHealthyOutputRevision).toBe(2);

    expect(validateHistoryRow(row({
      outputs: [{
        portId: 'body',
        output: outputRef({ outputRevision: rev(3) }),
        validity: 'valid',
        lastHealthyOutputRevision: rev(3),
      }],
    })).code).toBe('history/invalid-output');
    expect(validateHistoryRow(row({
      outputs: [{
        portId: 'body',
        output: outputRef({ outputRevision: rev(3) }),
        validity: 'valid',
        lastHealthyOutputRevision: rev(4),
      }],
    })).code).toBe('history/invalid-output');

    const fault = (lastHealthyOutputRevision?: OutputRevision): Partial<HistoryRow> => ({
      status: 'faulted',
      fault: {
        code: 'executor/fault',
        cause: 'evaluation',
        failedRevision: rev(3),
        diagnostics: [],
        releaseBlocked: true,
        ...(lastHealthyOutputRevision === undefined ? {} : { lastHealthyOutputRevision }),
      },
    });
    expect(validateHistoryRow(row(fault(rev(2)))).ok).toBe(true);
    expect(validateHistoryRow(row(fault(rev(3)))).code).toBe('history/invalid-fault');
    expect(validateHistoryRow(row(fault(rev(4)))).code).toBe('history/invalid-fault');
  });

  it('validates the cascade cause row exists, precedes the row and is not active', () => {
    const cascade = (sourceRowId: string): HistoryRow => rowWithOutput('cascade-row', 2, {
      status: 'suppressed',
      suppression: { cause: 'cascade', causedByRowId: rid(sourceRowId) },
    });

    expect(validateHistoryRows([
      rowWithOutput('cause', 1, { status: 'suppressed' }),
      cascade('cause'),
    ]).ok).toBe(true);

    expect(validateHistoryRows([cascade('missing')]).code).toBe('history/unknown-row');
    expect(validateHistoryRows([
      rowWithOutput('other', 1),
      cascade('cascade-row'),
    ]).code).toBe('history/self-reference');
    expect(validateHistoryRows([
      cascade('later'),
      rowWithOutput('later', 3, { status: 'suppressed' }),
    ]).code).toBe('history/forward-reference');
    expect(validateHistoryRows([
      rowWithOutput('active-cause', 1),
      cascade('active-cause'),
    ]).code).toBe('history/invalid-suppression');
  });

  it('requires every dirtyRowId to exist and refer to a pending row', () => {
    const pending = (id: string, position: number, dirtyRowIds: string[]): HistoryRow =>
      rowWithOutput(id, position, {
        status: 'pending',
        pending: { sinceRevision: rev(2), dirtyRowIds: dirtyRowIds.map((value) => rid(value)) },
      });

    expect(validateHistoryRows([
      pending('row-1', 1, ['row-1', 'row-2']),
      pending('row-2', 2, []),
    ]).ok).toBe(true);

    expect(validateHistoryRows([pending('row-1', 1, ['missing'])]).code)
      .toBe('history/unknown-row');

    expect(validateHistoryRows([
      pending('row-1', 1, ['active-row']),
      rowWithOutput('active-row', 2),
    ]).code).toBe('history/invalid-pending');

    expect(validateHistoryRows([
      pending('row-1', 1, ['suppressed-row']),
      rowWithOutput('suppressed-row', 2, { status: 'suppressed' }),
    ]).code).toBe('history/invalid-pending');
  });

  it('reorderHistoryRows returns a structured error for non-array input', () => {
    const result = reorderHistoryRows(undefined as never, rid('row-1'), 1);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/invalid-row');
    expect(result.rows).toEqual([]);
  });
});

describe('input port/kind/revision pins (P0-3)', () => {
  const withInput = (input: Partial<HistoryRowInputRef>): HistoryRow[] => [
    rowWithOutput('source', 1, { outputPortId: 'body', outputKind: 'solid', outputRevision: rev(3) }),
    rowWithOutput('consumer', 2, {
      inputs: [{ inputId: 'body', sourceRowId: rid('source'), portId: 'body', ...input }],
    }),
  ];

  it('requires the source row to own the referenced port', () => {
    const result = validateHistoryRows([
      rowWithOutput('source', 1, { outputPortId: 'body' }),
      rowWithOutput('consumer', 2, {
        inputs: [{ inputId: 'body', sourceRowId: rid('source'), portId: 'missing' }],
      }),
    ]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/unknown-source-port');
    expect(result.diagnostics[0].details?.portId).toBe('missing');
  });

  it('enforces expectedKind against the source output kind', () => {
    const mismatch = validateHistoryRows(withInput({ expectedKind: 'sheet' }));
    expect(mismatch.ok).toBe(false);
    expect(mismatch.code).toBe('history/port-type-mismatch');
    expect(mismatch.diagnostics[0].details?.actualKind).toBe('solid');

    const match = validateHistoryRows(withInput({ expectedKind: 'solid' }));
    expect(match.ok).toBe(true);
  });

  it('enforces expectedOutputRevision against the source output revision', () => {
    const mismatch = validateHistoryRows(withInput({ expectedOutputRevision: rev(2) }));
    expect(mismatch.ok).toBe(false);
    expect(mismatch.code).toBe('history/output-revision-mismatch');
    expect(mismatch.diagnostics[0].details?.actualOutputRevision).toBe(3);

    const match = validateHistoryRows(withInput({ expectedOutputRevision: rev(3) }));
    expect(match.ok).toBe(true);
  });

  it('pins instance-specific outputs with sourceInstancePath', () => {
    const pathA = instancePath('lbid_instance_a', 1);
    const pathB = instancePath('lbid_instance_b', 1);
    const source = rowWithOutput('source', 1, { outputInstancePath: pathA });

    const match = validateHistoryRows([
      source,
      rowWithOutput('consumer', 2, {
        inputs: [
          {
            inputId: 'body',
            sourceRowId: rid('source'),
            portId: 'body',
            sourceInstancePath: pathA,
          },
        ],
      }),
    ]);
    expect(match.ok).toBe(true);

    const mismatched = validateHistoryRows([
      source,
      rowWithOutput('consumer', 2, {
        inputs: [
          {
            inputId: 'body',
            sourceRowId: rid('source'),
            portId: 'body',
            sourceInstancePath: pathB,
          },
        ],
      }),
    ]);
    expect(mismatched.ok).toBe(false);
    expect(mismatched.code).toBe('history/instance-path-mismatch');

    const unpinned = validateHistoryRows([
      source,
      rowWithOutput('consumer', 2, {
        inputs: [{ inputId: 'body', sourceRowId: rid('source'), portId: 'body' }],
      }),
    ]);
    expect(unpinned.ok).toBe(false);
    expect(unpinned.code).toBe('history/instance-path-mismatch');
  });
});

describe('row and output ownership (P0-2)', () => {
  it('requires featureInstanceId for identity rows and definition for feature rows', () => {
    expect(validateHistoryRow(row({ definition: undefined })).code).toBe('history/missing-definition');

    for (const kind of ['feature', 'directEdit', 'mateConnector', 'compositePart'] as const) {
      const result = validateHistoryRow(
        row({ rowKind: kind, featureInstanceId: undefined, outputs: [] }),
      );
      expect(result.ok, kind).toBe(false);
      expect(result.code, kind).toBe('history/missing-feature-instance-id');
    }
  });

  it('requires every output to be owned by the row feature instance', () => {
    const mismatch = validateHistoryRow(
      row({
        outputs: [
          {
            portId: 'body',
            output: outputRef({ featureId: fid('lbid_feature_instance_other') }),
            validity: 'valid',
          },
        ],
      }),
    );
    expect(mismatch.ok).toBe(false);
    expect(mismatch.code).toBe('history/output-owner-mismatch');
  });

  it('rejects duplicate featureInstanceId across rows', () => {
    const result = validateHistoryRows([
      row({ rowId: rid('row-1'), historyPosition: 1 }),
      row({ rowId: rid('row-2'), historyPosition: 2 }),
    ]);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/duplicate-feature-instance-id');
    expect(result.diagnostics[0].details?.featureInstanceId).toBe('lbid_feature_instance_1');
  });

  it('keeps output instance paths consistent with the row path', () => {
    const pathA = instancePath('lbid_instance_a', 1);
    const pathB = instancePath('lbid_instance_b', 1);
    const matching = row({
      instancePath: pathA,
      outputs: [{ portId: 'body', output: outputRef({ instancePath: pathA }), validity: 'valid' }],
    });
    expect(validateHistoryRow(matching).ok).toBe(true);

    const mismatched = row({
      instancePath: pathA,
      outputs: [{ portId: 'body', output: outputRef({ instancePath: pathB }), validity: 'valid' }],
    });
    const result = validateHistoryRow(mismatched);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/instance-path-mismatch');
  });
});

describe('row id prototype safety (P1-1)', () => {
  it('rejects __proto__/constructor/prototype as RowId', () => {
    for (const reserved of ['__proto__', 'constructor', 'prototype']) {
      const parsed = validateHistoryRow(row({ rowId: reserved as RowId }));
      expect(parsed.ok, reserved).toBe(false);
      expect(parsed.code, reserved).toBe('history/invalid-row-id');
    }
  });

  it('keeps position lookup own-key safe and preserves forward-edge detection', () => {
    const source: HistoryRow = { ...rowWithOutput('source', 1), rowId: rid('toString') };
    const consumer = rowWithOutput('consumer', 2, {
      inputs: [{ inputId: 'body', sourceRowId: rid('toString'), portId: 'body' }],
    });
    const ok = validateHistoryRows([source, consumer]);
    expect(ok.ok).toBe(true);
    // Reflect avoids binding `Object.prototype.toString` as a method value.
    expect(Reflect.get(ok.historyPositions, 'toString')).toBe(1);

    const unknown = validateHistoryRows([
      rowWithOutput('consumer', 2, {
        inputs: [{ inputId: 'body', sourceRowId: rid('hasOwnProperty'), portId: 'body' }],
      }),
    ]);
    expect(unknown.ok).toBe(false);
    expect(unknown.code).toBe('history/unknown-source-row');

    const forward = validateHistoryRows([
      rowWithOutput('consumer', 1, {
        inputs: [{ inputId: 'body', sourceRowId: rid('source'), portId: 'body' }],
      }),
      rowWithOutput('source', 2),
    ]);
    expect(forward.ok).toBe(false);
    expect(forward.code).toBe('history/forward-reference');
  });
});

describe('strict OutputRef scope (P1-2)', () => {
  const sameDocumentScope: UnpinnedRefScope = { documentRef: scope().documentRef };
  const partialScope = {
    documentRef: scope().documentRef,
    workspaceRef: scope().workspaceRef,
  } as UnpinnedRefScope;

  it('classifies fully inherited vs fully pinned scopes and rejects partial scopes', () => {
    expect(outputRefScopeMode(scope())).toBe('pinned');
    expect(outputRefScopeMode(sameDocumentScope)).toBe('same-document');
    expect(isOutputRef({ ...outputRef(), scope: sameDocumentScope })).toBe(true);
    expect(isOutputRef({ ...outputRef(), scope: partialScope })).toBe(false);
    expect(validateCanonicalOutputRef({ ...outputRef(), scope: partialScope }).code).toBe('output/invalid-scope');
  });

  it('rejects unknown and legacy fields recursively inside scope', () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...scope(), bodyKey: 1 }, 'output/legacy-identity-field'],
      [{ ...scope(), extra: true }, 'output/invalid-scope'],
      [
        { ...scope(), documentRef: { ...scope().documentRef, ecInstanceId: 1 } },
        'output/legacy-identity-field',
      ],
      [
        { ...scope(), workspaceRef: { ...scope().workspaceRef, bodyKey: '0x1' } },
        'output/legacy-identity-field',
      ],
      [
        { ...scope(), workspaceRef: { ...scope().workspaceRef, ledgerId: 42 } },
        'output/invalid-scope',
      ],
      [
        { ...scope(), versionRef: { ...scope().versionRef, regionIndex: 0 } },
        'output/legacy-identity-field',
      ],
      [
        { ...scope(), configContext: { ...scope().configContext, extra: 1 } },
        'output/invalid-scope',
      ],
      [
        JSON.parse(
          `{"documentRef":${JSON.stringify(scope().documentRef)},"__proto__":{"polluted":true}}`,
        ),
        'output/invalid-scope',
      ],
    ];
    for (const [scopeValue, code] of cases) {
      const result = validateCanonicalOutputRef({ ...outputRef(), scope: scopeValue });
      expect(result.ok, JSON.stringify(scopeValue)).toBe(false);
      expect(result.code, JSON.stringify(scopeValue)).toBe(code);
    }
  });

  it('requires a pinned scope only for cross-document consumption', () => {
    expect(() => assertOutputRefScopeForConsumption(sameDocumentScope)).not.toThrow();
    expect(assertOutputRefScopeForConsumption(scope(), { crossDocument: true })).toEqual(scope());

    let caught: unknown;
    try {
      assertOutputRefScopeForConsumption(sameDocumentScope, { crossDocument: true });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(HistoryContractError);
    expect((caught as HistoryContractError).code).toBe('output/unpinned-scope');
  });
});

describe('OutputRef own-data isolation (prototype pollution)', () => {
  const pollutedKeys = [
    'featureId',
    'portId',
    'bodySetId',
    'instancePath',
    'outputRevision',
    'kind',
    'scope',
    'documentRef',
    'workspaceRef',
    'versionRef',
    'configContext',
  ] as const;

  const pollute = (key: string, value: unknown): void => {
    Object.defineProperty(Object.prototype, key, {
      value,
      configurable: true,
      writable: true,
    });
  };

  afterEach(() => {
    for (const key of pollutedKeys) {
      delete (Object.prototype as Record<string, unknown>)[key];
    }
  });

  it('rejects inherited identity fields and never copies inherited locators', () => {
    pollute('featureId', fid('lbid_feature_instance_999'));
    pollute('portId', 'polluted-port');
    pollute('outputRevision', 9);
    pollute('kind', 'solid');
    pollute('bodySetId', 'polluted-body-set');
    pollute('instancePath', { segments: [] });
    pollute('workspaceRef', {
      workspaceId: sid('lbid_workspace_999'),
      workspaceKind: 'partStudio',
    });
    pollute('versionRef', { kind: 'pinned', changesetId: 'polluted-changeset' });
    pollute('configContext', { mode: 'default' });

    // The required featureId is own-only; an inherited one must not satisfy it.
    expect(() =>
      parseOutputRef({
        scope: scope(),
        portId: 'body',
        outputRevision: rev(3),
        kind: 'solid',
      }),
    ).toThrow(HistoryContractError);

    // Inherited optional fields must not be copied into the parsed result.
    const parsed = parseOutputRef(outputRef());
    expect(parsed).toEqual(outputRef());
    expect(Object.prototype.hasOwnProperty.call(parsed, 'bodySetId')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed, 'instancePath')).toBe(false);
    expect(parsed.bodySetId).toBeUndefined();
    expect(parsed.instancePath).toBeUndefined();

    // A same-document scope stays same-document; inherited pins are not read.
    const sameDocument = parseOutputRef({
      ...outputRef(),
      scope: { documentRef: scope().documentRef },
    });
    expect(sameDocument.scope).toEqual({ documentRef: scope().documentRef });
    expect(sameDocument.scope.workspaceRef).toBeUndefined();
    expect(sameDocument.scope.versionRef).toBeUndefined();
    expect(sameDocument.scope.configContext).toBeUndefined();
  });

  it('rejects accessor fields instead of invoking them', () => {
    const accessorRef = {
      scope: scope(),
      portId: 'body',
      outputRevision: rev(3),
      kind: 'solid',
    };
    Object.defineProperty(accessorRef, 'featureId', {
      get: () => fid('lbid_feature_instance_1'),
      enumerable: true,
      configurable: true,
    });
    let error: unknown;
    try {
      parseOutputRef(accessorRef);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(HistoryContractError);
    expect((error as HistoryContractError).code).toBe('output/invalid-ref');

    const accessorScope = {
      documentRef: { documentToken: 'doc-token-1' },
    };
    Object.defineProperty(accessorScope, 'workspaceRef', {
      get: () => scope().workspaceRef,
      enumerable: true,
      configurable: true,
    });
    expect(validateCanonicalOutputRef({ ...outputRef(), scope: accessorScope }).ok).toBe(false);
  });
});

describe('dense array containers (structured errors, never TypeError)', () => {
  const expectHistoryCode = (fn: () => unknown, code: string): void => {
    try {
      fn();
    } catch (error) {
      expect(error).toBeInstanceOf(HistoryContractError);
      expect((error as HistoryContractError).code).toBe(code);
      return;
    }
    throw new Error(`Expected HistoryContractError ${code}, but no error was thrown`);
  };

  it('rejects sparse segment/input/output arrays with HistoryContractError', () => {
    const validSegment = instancePath('lbid_instance_sparse', 1).segments[0];
    const sparseSegments: unknown[] = [];
    sparseSegments[1] = validSegment;
    expectHistoryCode(
      () => parseFeatureInstancePath({ segments: sparseSegments }),
      'instance-path/invalid',
    );

    const sparseInputs: unknown[] = [];
    sparseInputs[1] = { inputId: 'body', sourceRowId: rid('row-1'), portId: 'body' };
    expectHistoryCode(
      () => parseHistoryRow(row({ inputs: sparseInputs as never })),
      'history/invalid-input',
    );

    const sparseOutputs: unknown[] = [];
    sparseOutputs[1] = { portId: 'body', output: outputRef(), validity: 'valid' };
    expectHistoryCode(
      () => parseHistoryRow(row({ outputs: sparseOutputs as never })),
      'history/invalid-output',
    );
  });

  it('rejects a sparse row list structurally', () => {
    const sparseRows: unknown[] = [];
    sparseRows[1] = row();
    const validation = validateHistoryRows(sparseRows);
    expect(validation.ok).toBe(false);
    expect(validation.code).toBe('history/invalid-row');
    expect(validation.rows).toEqual([]);

    expectHistoryCode(() => parseHistoryRows(sparseRows), 'history/invalid-row');
  });
});

// =============================================================================
// F-01: branded OutputRevision (canonical number + explicit wire codec)
// =============================================================================

describe('OutputRevision canonical number and legacy wire codec (F-01)', () => {
  it('accepts only 1..OUTPUT_REVISION_MAX safe integers at the canonical boundary', () => {
    expect(OUTPUT_REVISION_MAX).toBe(2_147_483_647);
    expect(parseOutputRevision(1)).toBe(1);
    expect(parseOutputRevision(OUTPUT_REVISION_MAX)).toBe(OUTPUT_REVISION_MAX);
    expect(isOutputRevision(1)).toBe(true);
    expect(isOutputRevision(OUTPUT_REVISION_MAX)).toBe(true);
    expect(() => parseOutputRevision(0)).toThrow(HistoryContractError);
    expect(() => parseOutputRevision(-1)).toThrow(HistoryContractError);
    expect(() => parseOutputRevision(1.5)).toThrow(HistoryContractError);
    expect(() => parseOutputRevision(Number.NaN)).toThrow(HistoryContractError);
    expect(() => parseOutputRevision(Number.POSITIVE_INFINITY)).toThrow(HistoryContractError);
    expect(() => parseOutputRevision(2 ** 53)).toThrow(HistoryContractError);
    expect(() => parseOutputRevision(OUTPUT_REVISION_MAX + 1)).toThrow(HistoryContractError);
    expect(() => parseOutputRevision('3')).toThrow(HistoryContractError);
    expect(() => parseOutputRevision(null)).toThrow(HistoryContractError);
    expect(isOutputRevision('3')).toBe(false);
  });

  it('wire codec accepts canonical decimal strings only and round-trips', () => {
    expect(parseOutputRevisionWire('1')).toBe(1);
    expect(parseOutputRevisionWire(String(OUTPUT_REVISION_MAX))).toBe(OUTPUT_REVISION_MAX);
    expect(formatOutputRevisionWire(parseOutputRevision(7))).toBe('7');
    for (const bad of [
      '0',
      '-1',
      '+1',
      '01',
      '1.0',
      '1e3',
      ' 1 ',
      '1 ',
      '1\n',
      'head',
      'latest',
      '',
      String(OUTPUT_REVISION_MAX + 1),
      '9007199254740993',
    ]) {
      expect(isOutputRevision(bad)).toBe(false);
      expect(() => parseOutputRevisionWire(bad), bad).toThrow(HistoryContractError);
    }
  });

  it('keeps wire strings out of the canonical OutputRef shape', () => {
    expect(isOutputRef({ ...outputRef(), outputRevision: '3' })).toBe(false);
    expect(isOutputRef({ ...outputRef(), outputRevision: 0 })).toBe(false);
    expect(isOutputRef({ ...outputRef(), outputRevision: OUTPUT_REVISION_MAX + 1 })).toBe(false);
    expect(isOutputRef(outputRef({ outputRevision: rev(OUTPUT_REVISION_MAX) }))).toBe(true);
  });
});

// =============================================================================
// F-05: FeatureInstancePath identity key convergence and status spelling
// =============================================================================

describe('FeatureInstancePath identity key convergence (F-05)', () => {
  it('uses one canonical identity key for rich paths and flat feature paths', () => {
    const path = instancePath('lbid_instance_a', 1);
    const ids = featureInstancePathIdentityIds(path);
    expect(featurePathIdentityKey(ids)).toBe(featureInstancePathIdentityKey(path));
    expect(featurePathIdentityKey(ids)).toBe(JSON.stringify(ids));
  });

  it('rejects empty, duplicate and non-opaque flat identity paths', () => {
    expect(() => featurePathIdentityKey([])).toThrow(HistoryContractError);
    expect(() => featurePathIdentityKey([fid('lbid_instance_a'), fid('lbid_instance_a')]))
      .toThrow(HistoryContractError);
    expect(() => featurePathIdentityKey(['12' as never])).toThrow(HistoryContractError);
  });

  it('keeps the empty rich path valid and distinct while flat metadata paths require ids', () => {
    const empty = parseFeatureInstancePath({ segments: [] });
    expect(empty.segments).toEqual([]);
    expect(featureInstancePathIdentityKey(empty)).toBe('[]');
    expect(() => featurePathIdentityKey(featureInstancePathIdentityIds(empty)))
      .toThrow(HistoryContractError);
  });

  it('keeps rollback-clipped as the only canonical status spelling', () => {
    expect(HISTORY_ROW_STATUSES).toContain('rollback-clipped');
    expect(HISTORY_ROW_STATUSES).not.toContain('rollbackClipped');
    expect(OUTPUT_VALIDITIES).toContain('rollback-clipped');
    expect(OUTPUT_VALIDITIES).not.toContain('rollbackClipped');
    expect(effectiveHistoryRowStatus({
      rollback: { clipped: true, cursorRevision: rev(2) },
      suppression: { cause: 'user' },
    })).toBe('rollback-clipped');
  });
});

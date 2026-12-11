/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 wave-1 cross-module architecture conformance tests (test-only,
 * workspace unit tests).
 *
 * Scope: the three internal AF-2 modules
 * (`history-tree-read.ts`, `feature-port-read.ts`, `feature-op-command.ts`)
 * are exercised **together** on real canonical shapes from
 * `history-contract.ts` / `history-schema.ts` / `history-preview.ts` /
 * `feature-definition-v1.ts` / `feature.ts`:
 *
 * - canonical `HistoryRow` -> read DTO: row/port/base/display/order agreement,
 *   and the read `base` is the S2-05 preview base shape (same wire shape and
 *   `schemaVersion`);
 * - S5-03 definition port / S2 `HistoryPortV1` -> `FeaturePortReadV1` with the
 *   exact same port identity/role/kind/cardinality/revision as the tree read;
 * - read base -> `FeatureOpCommandV1.baseHistory` identity projection (no
 *   `rowsHash` recomputation, no second base shape), advisory-only
 *   `clientActor`, canonical digest domain, and group digests composed from
 *   real S2-05 plan digests;
 * - legacy `FeatureTreeEntry` projection stays a separate projection (never a
 *   canonical row) and fails closed with `legacy-unresolved`;
 * - negative cases: duplicate port producer, multiple `main`, non-canonical
 *   revisions, wrong base version, unknown keys;
 * - no second identity/output-ref/base vocabulary across modules (type
 *   aliases and exact field sets).
 *
 * These are workspace unit tests. They are **not** product evidence, not W0
 * accepted, not a capability `full`, not an interface freeze and do not change
 * any Gate/Stage/release or product default. AF-1 WP-02/03/06 and the AF-2 AIRR
 * themselves remain proposals pending CCB/ARB.
 */

import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  type HistoryRow,
  type HistoryRowOutputRef,
  type OutputRef,
  parseHistoryRow,
  type RowId,
} from './history-contract.js';
import {
  type FeatureDefinitionPortV1,
} from './feature-definition-v1.js';
import {
  type FeatureOutputPort,
} from './feature.js';
import {
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
  HISTORY_PREVIEW_SCHEMA_VERSION,
  type HistoryPreviewBaseV1,
  type HistoryPreviewPlanV1,
  parseHistoryPreviewBaseV1,
  planHistoryPreview,
} from './history-preview.js';
import {
  type HistoryPortV1,
  type HistoryTreeRowV1,
  type LegacyFeatureTreeEntryLike,
  mainPortFromSingleOutput,
  projectLegacyFeatureTree,
  synthesizeLegacyMainPort,
} from './history-schema.js';
import {
  buildHistoryTreeReadResultV1,
  HISTORY_TREE_READ_SCHEMA_VERSION,
  type HistoryTreeReadBaseV1,
  type HistoryTreeReadBuildInputV1,
  parseHistoryTreeReadResultV1,
  projectLegacyFeatureTreeToHistoryTreeReadV1,
  validateHistoryTreeReadResultV1,
} from './history-tree-read.js';
import type { FeatureInstanceId, RefScope } from './identity.js';
import { type OutputRevision, parseOutputRevision } from './output-revision.js';
import {
  assertNonDecreasingOutputRevisionV1,
  bodyKindFromFeaturePortOutputKindV1,
  cardinalityFromBodySetSpecV1,
  cardinalityFromFeaturePortCardinalityV1,
  FEATURE_PORT_READ_SCHEMA_VERSION,
  type FeaturePortOutputReadV1,
  featurePortReadFromDefinitionPortV1,
  featurePortReadFromHistoryPortV1,
  type FeaturePortReadOwnerV1,
  featurePortReadsFromDefinitionPortsV1,
  type FeaturePortReadV1,
  featurePortShapeFromFeatureOutputPortV1,
  parseFeaturePortReadListV1,
  parseFeaturePortReadV1,
} from './feature-port-read.js';
import {
  computeFeatureOpGroupPlanDigestV1,
  FEATURE_OP_BASE_HISTORY_SCHEMA_VERSION,
  FEATURE_OP_COMMAND_SCHEMA_VERSION,
  FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
  FEATURE_OP_GROUP_PLAN_SCHEMA_VERSION,
  featureOpBaseHistoryFromReadBase,
  type FeatureOpBaseHistoryV1,
  type FeatureOpCommandV1,
  type FeatureOpGroupCommandV1,
  parseFeatureOpBaseHistoryV1,
  parseFeatureOpCommandV1,
  parseFeatureOpGroupCommandV1,
  validateFeatureOpCommandV1,
} from './feature-op-command.js';
import { sha256Hex, stableStringify } from './query.js';

// =============================================================================
// Canonical fixtures (real contract shapes, no semantic mocks)
// =============================================================================

const fid = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const rid = (value: string): RowId => value as RowId;
const rev = (value: number): OutputRevision => parseOutputRevision(value);

function scope(): RefScope {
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

function extrudeRow(overrides: Partial<HistoryRow> = {}): HistoryRow {
  return {
    rowId: rid('row-extrude'),
    historyPosition: 1,
    rowKind: 'feature',
    status: 'active',
    featureInstanceId: fid('lbid_feature_instance_1'),
    definition: {
      interfaceId: 'luban.extrude',
      version: { paramsVersion: 1, definitionVersion: 1 },
    },
    inputs: [],
    outputs: [
      {
        portId: 'body',
        output: outputRef('lbid_feature_instance_1'),
        validity: 'valid',
      },
    ],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
}

function filletRow(overrides: Partial<HistoryRow> = {}): HistoryRow {
  return {
    rowId: rid('row-fillet'),
    historyPosition: 2,
    rowKind: 'feature',
    status: 'active',
    featureInstanceId: fid('lbid_feature_instance_2'),
    definition: {
      interfaceId: 'luban.fillet',
      version: { paramsVersion: 2, definitionVersion: 1 },
    },
    inputs: [
      {
        inputId: 'body',
        sourceRowId: rid('row-extrude'),
        portId: 'body',
        expectedOutputRevision: rev(3),
        expectedKind: 'solid',
      },
    ],
    outputs: [],
    suppression: null,
    rollback: { clipped: false },
    ...overrides,
  };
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

/** Real S2-05 plan: its `base.rowsHash`/`planDigest` are computed, not input. */
function previewPlan(
  rows: readonly HistoryRow[],
  revision = 7,
): HistoryPreviewPlanV1 {
  const planned = planHistoryPreview({
    schemaVersion: HISTORY_PREVIEW_SCHEMA_VERSION,
    base: {
      schemaVersion: HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
      revision,
      journalSeq: 11,
    },
    rows,
    intent: { kind: 'delete', rowId: rid('row-fillet') },
  });
  expect(planned.ok).toBe(true);
  if (planned.plan === undefined) {
    throw new Error('Expected a canonical preview plan');
  }
  return planned.plan;
}

interface CanonicalFixture {
  readonly rows: readonly HistoryRow[];
  readonly plan: HistoryPreviewPlanV1;
  readonly result: ReturnType<typeof parseHistoryTreeReadResultV1>;
}

function canonicalFixture(revision = 7): CanonicalFixture {
  const rows = [extrudeRow(), filletRow()];
  const plan = previewPlan(rows, revision);
  const built = buildHistoryTreeReadResultV1({
    base: plan.base,
    // Deliberately reversed input order: read order derives from
    // historyPosition, never from array order.
    canonicalRows: [
      treeRowOf(rows[1], [], 2),
      treeRowOf(rows[0], [mainPortFromSingleOutput(rows[0])], 5),
    ],
    display: [
      {
        rowId: rid('row-extrude'),
        featureType: 'extrude',
        name: 'Extrude 1',
      },
    ],
  });
  if (!built.ok || built.result === undefined) {
    throw new Error(`Canonical read fixture failed: ${built.code ?? 'unknown'}`);
  }
  return { rows, plan, result: built.result };
}

function literalBase(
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

const OWNER: FeaturePortReadOwnerV1 = {
  featureId: 'lbid_feature_instance_1',
  featureIdKind: 'featureInstanceId',
};

const DEF_BODY_PORT: FeatureDefinitionPortV1 = {
  portId: 'body',
  kind: 'body',
  cardinality: 'one',
  role: 'main',
};

function expectThrownCode(
  run: () => unknown,
  code: string,
  path?: string,
): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect((error as { code?: string }).code).toBe(code);
    if (path !== undefined) {
      expect((error as { path?: string }).path).toBe(path);
    }
    return;
  }
  throw new Error(`Expected structured failure ${code}, but nothing was thrown`);
}

function expectBuildCode(input: unknown, code: string): void {
  const built = buildHistoryTreeReadResultV1(
    input as HistoryTreeReadBuildInputV1,
  );
  expect(built.ok).toBe(false);
  expect(built.code).toBe(code);
  expect(built.result).toBeUndefined();
  expect(built.diagnostics).toHaveLength(1);
}

// =============================================================================
// 1. Canonical rows -> history-tree-read
// =============================================================================

describe('canonical HistoryRow -> history-tree-read', () => {
  it('keeps row/port/base/display/order aligned and uses the S2-05 base shape', () => {
    const { rows, plan, result } = canonicalFixture();

    expect(result.schemaVersion).toBe(HISTORY_TREE_READ_SCHEMA_VERSION);
    expect(result.schemaVersion).toBe('history-tree-read/1');
    expect(result.source).toBe('canonical');

    // Base: same wire shape/version as the S2-05 preview base; the read DTO
    // copies it and never recomputes rowsHash.
    expect(result.base).toEqual(plan.base);
    expect(Object.keys(result.base).sort()).toEqual([
      'journalSeq',
      'revision',
      'rowsHash',
      'schemaVersion',
    ]);
    expect(result.base.schemaVersion).toBe(HISTORY_PREVIEW_BASE_SCHEMA_VERSION);
    expect(parseHistoryPreviewBaseV1(result.base)).toEqual(plan.base);

    // Order derives from historyPosition, not from the reversed input order.
    expect(result.rows.map((entry) => entry.row.rowId)).toEqual([
      rid('row-extrude'),
      rid('row-fillet'),
    ]);
    expect(result.order).toEqual([
      rid('row-extrude'),
      rid('row-fillet'),
    ]);
    expect(result.display.map((entry) => entry.rowId)).toEqual(result.order);
    expect(result.display[0].name).toBe('Extrude 1');
    expect(result.display[1]).toEqual({ rowId: rid('row-fillet') });
    expect(result.deferredRows).toEqual([]);
    expect(result.legacyRows).toEqual([]);

    // The canonical row is preserved as the single row authority.
    expect(result.rows[0].row).toEqual(parseHistoryRow(rows[0]));
    expect(result.rows[0].row.outputs).toHaveLength(1);
    expect(result.rows[0].ports).toHaveLength(
      result.rows[0].row.outputs.length,
    );

    // Port projection agrees 1:1 with the canonical output ref.
    const port = result.rows[0].ports[0];
    const output = result.rows[0].row.outputs[0].output;
    expect(port.portId).toBe(output.portId);
    expect(port.featureId).toBe(output.featureId);
    expect(port.featureIdKind).toBe('featureInstanceId');
    expect(port.revision).toBe(output.outputRevision);
    expect(port.kind).toBe(output.kind);
    expect(port.role).toBe('main');
    expect(port.cardinality).toEqual({ min: 1, max: 1 });

    expect(validateHistoryTreeReadResultV1(result).ok).toBe(true);
    expect(parseHistoryTreeReadResultV1(result)).toEqual(result);
  });

  it('never recomputes the read base rowsHash (server pin is copied)', () => {
    const { result } = canonicalFixture();
    const passedThroughHash = `sha256:${'f'.repeat(64)}`;
    expect(passedThroughHash).not.toBe(result.base.rowsHash);

    const built = buildHistoryTreeReadResultV1({
      base: literalBase({ rowsHash: passedThroughHash }),
      canonicalRows: [
        treeRowOf(extrudeRow(), [mainPortFromSingleOutput(extrudeRow())]),
      ],
    });
    expect(built.ok).toBe(true);
    expect(built.result?.base.rowsHash).toBe(passedThroughHash);
  });

  it('accepts zero-main multi-output rows consistently with S2-02 rules', () => {
    const multi = extrudeRow({
      rowId: rid('row-multi'),
      featureInstanceId: fid('lbid_feature_instance_multi'),
      outputs: [
        {
          portId: 'body',
          output: outputRef('lbid_feature_instance_multi', {
            portId: 'body',
          }),
          validity: 'valid',
        },
        {
          portId: 'edges',
          output: outputRef('lbid_feature_instance_multi', {
            portId: 'edges',
            kind: 'wire',
          }),
          validity: 'valid',
        },
      ],
    });
    const definitionPorts: FeatureDefinitionPortV1[] = [
      { portId: 'body', kind: 'body', cardinality: 'one', role: 'additional' },
      { portId: 'edges', kind: 'curve', cardinality: 'many', role: 'additional' },
    ];
    const readPorts = featurePortReadsFromDefinitionPortsV1(
      definitionPorts,
      {
        owner: {
          featureId: 'lbid_feature_instance_multi',
          featureIdKind: 'featureInstanceId',
        },
        revisionForPort: () => 3,
        curveBodyKind: 'wire',
      },
    );

    const built = buildHistoryTreeReadResultV1({
      base: literalBase(),
      canonicalRows: [treeRowOf(multi, readPorts)],
    });
    expect(built.ok).toBe(true);
    const result = built.result;
    if (result === undefined) throw new Error('Expected read result');

    expect(result.rows[0].ports.map((entry) => entry.portId)).toEqual([
      'body',
      'edges',
    ]);
    expect(result.rows[0].ports.map((entry) => entry.role)).toEqual([
      'additional',
      'additional',
    ]);
    expect(result.rows[0].ports).toEqual(readPorts);
    expect(validateHistoryTreeReadResultV1(result).ok).toBe(true);
  });
});

// =============================================================================
// 2. Definition / S2 port -> feature-port-read -> history-tree-read
// =============================================================================

describe('feature-port-read agrees with the tree read port projection', () => {
  it('maps the S5-03 definition port to the exact tree-read port shape', () => {
    const { result } = canonicalFixture();
    const treePort = result.rows[0].ports[0];
    const output = result.rows[0].row.outputs[0].output;

    const fromDefinition = featurePortReadFromDefinitionPortV1(DEF_BODY_PORT, {
      owner: OWNER,
      revision: 3,
    });
    expect(fromDefinition).toEqual(treePort);
    expect(fromDefinition.revision).toBe(output.outputRevision);
    expect(fromDefinition.kind).toBe(output.kind);
    expect(fromDefinition.cardinality).toEqual({ min: 1, max: 1 });
    expect(fromDefinition.role).toBe('main');

    // The explicit S2 HistoryPortV1 -> read bridge is a validating identity.
    expect(featurePortReadFromHistoryPortV1(treePort)).toEqual(treePort);
    expect(parseFeaturePortReadListV1([treePort])).toEqual([treePort]);
    expect(parseFeaturePortReadV1(treePort)).toEqual(treePort);

    // Manifest/S5-03 vocabulary mapping agrees with the canonical port.
    expect(bodyKindFromFeaturePortOutputKindV1(DEF_BODY_PORT.kind)).toBe(
      treePort.kind,
    );
    expect(
      cardinalityFromFeaturePortCardinalityV1(DEF_BODY_PORT.cardinality),
    ).toEqual(treePort.cardinality);

    const featureOutputPort: FeatureOutputPort = {
      portId: 'body',
      kind: 'solid',
      bodySet: { min: 1, max: 1 },
      revision: 'increment-per-evaluation',
    };
    expect(featurePortShapeFromFeatureOutputPortV1(featureOutputPort)).toEqual({
      portId: treePort.portId,
      kind: treePort.kind,
      cardinality: treePort.cardinality,
    });
    expect(
      cardinalityFromBodySetSpecV1(featureOutputPort.bodySet),
    ).toEqual(treePort.cardinality);
    expect(FEATURE_PORT_READ_SCHEMA_VERSION).toBe('feature-port-read/1');
  });

  it('keeps the canonical output wrapper fields (last-healthy is display only)', () => {
    const { result } = canonicalFixture();
    const rowOutput = result.rows[0].row.outputs[0];
    const wrapper: FeaturePortOutputReadV1 = {
      portId: rowOutput.portId,
      output: rowOutput.output,
      validity: rowOutput.validity,
      lastHealthyOutputRevision: rev(2),
    };
    const canonicalWrapper: HistoryRowOutputRef = wrapper;

    expect(canonicalWrapper.output).toEqual(rowOutput.output);
    expect(Object.keys(canonicalWrapper).sort()).toEqual([
      'lastHealthyOutputRevision',
      'output',
      'portId',
      'validity',
    ]);
    // last-healthy is strictly below the current revision and never current.
    expect(canonicalWrapper.lastHealthyOutputRevision).toBeLessThan(
      canonicalWrapper.output.outputRevision,
    );
  });
});

// =============================================================================
// 3. Read base -> FeatureOp command envelope
// =============================================================================

describe('read base -> FeatureOpCommandV1', () => {
  it('projects the read base identically and keeps clientActor advisory', () => {
    const { result, plan } = canonicalFixture();
    const readBase: HistoryTreeReadBaseV1 = result.base;
    const previewBase: HistoryPreviewBaseV1 = readBase;
    const writeBase: FeatureOpBaseHistoryV1 = readBase;

    expectTypeOf<HistoryTreeReadBaseV1>().toEqualTypeOf<HistoryPreviewBaseV1>();
    expectTypeOf<FeatureOpBaseHistoryV1>().toEqualTypeOf<HistoryPreviewBaseV1>();

    expect(writeBase).toEqual(plan.base);
    expect(previewBase).toEqual(plan.base);
    expect(FEATURE_OP_BASE_HISTORY_SCHEMA_VERSION).toBe(
      HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
    );
    expect(parseFeatureOpBaseHistoryV1(readBase)).toEqual(readBase);

    // The explicit bridge is an identity parse: copied verbatim, no
    // recomputation of rowsHash and no rewritten revision/journalSeq.
    const bridged = featureOpBaseHistoryFromReadBase(readBase);
    expect(bridged).toEqual(readBase);
    expect(bridged).not.toBe(readBase);
    expect(bridged.rowsHash).toBe(result.base.rowsHash);
    expect(bridged.revision).toBe(result.base.revision);
    expect(bridged.journalSeq).toBe(result.base.journalSeq);

    const command: FeatureOpCommandV1 = parseFeatureOpCommandV1({
      schemaVersion: FEATURE_OP_COMMAND_SCHEMA_VERSION,
      opId: 'af2-conformance-op-1',
      baseHistory: readBase,
      idempotencyKey: 'af2-conformance-idem-1',
      expectedPlanDigest: plan.planDigest,
      clientActor: { userId: 'user-a', sessionId: 'session-a' },
    });

    expect(command.baseHistory).toEqual(readBase);
    expect(command.baseHistory).not.toBe(readBase);
    expect(command.baseHistory.rowsHash).toBe(plan.base.rowsHash);
    expect(command.expectedPlanDigest).toBe(plan.planDigest);
    expect('actor' in command).toBe(false);
    expect(Object.keys(command).sort()).toEqual([
      'baseHistory',
      'clientActor',
      'expectedPlanDigest',
      'idempotencyKey',
      'opId',
      'schemaVersion',
    ]);
    expect(parseFeatureOpCommandV1(command)).toEqual(command);

    // The client hint survives as a hint only; a top-level actor claim is
    // rejected and never produces a parsed command.
    const withAuthority = validateFeatureOpCommandV1({
      schemaVersion: FEATURE_OP_COMMAND_SCHEMA_VERSION,
      opId: 'af2-conformance-op-2',
      baseHistory: readBase,
      idempotencyKey: 'af2-conformance-idem-2',
      actor: { userId: 'user-a' },
    });
    expect(withAuthority.ok).toBe(false);
    expect(withAuthority.code).toBe('feature-op/invalid-command');
    expect(withAuthority.command).toBeUndefined();
  });

  it('composes group digests from real S2-05 plan digests', () => {
    const { rows, result } = canonicalFixture();
    const planA = previewPlan(rows, 7);
    const planB = previewPlan(rows, 8);
    expect(planA.planDigest).not.toBe(planB.planDigest);

    const members = [
      { opId: 'af2-member-a', planDigest: planA.planDigest },
      { opId: 'af2-member-b', planDigest: planB.planDigest },
    ];
    const groupDigest = computeFeatureOpGroupPlanDigestV1(members);
    const manualDigest = `sha256:${sha256Hex(
      stableStringify({
        schemaVersion: FEATURE_OP_GROUP_PLAN_SCHEMA_VERSION,
        members,
      }),
    )}`;
    expect(groupDigest).toBe(manualDigest);

    const group: FeatureOpGroupCommandV1 = parseFeatureOpGroupCommandV1({
      schemaVersion: FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
      opId: 'af2-conformance-group-1',
      baseHistory: result.base,
      idempotencyKey: 'af2-conformance-group-idem-1',
      members: members.map((member) => ({
        opId: member.opId,
        expectedPlanDigest: member.planDigest,
      })),
      expectedGroupPlanDigest: groupDigest,
    });
    expect(group.expectedGroupPlanDigest).toBe(groupDigest);
    expect(group.members.map((member) => member.expectedPlanDigest)).toEqual([
      planA.planDigest,
      planB.planDigest,
    ]);

    // A group pin never replaces member pins: tampering with the group digest
    // is rejected, and missing member pins make a group digest illegal.
    expectThrownCode(
      () =>
        parseFeatureOpGroupCommandV1({
          schemaVersion: FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
          opId: 'af2-conformance-group-2',
          baseHistory: result.base,
          idempotencyKey: 'af2-conformance-group-idem-2',
          members: members.map((member) => ({
            opId: member.opId,
            expectedPlanDigest: member.planDigest,
          })),
          expectedGroupPlanDigest: `sha256:${'9'.repeat(64)}`,
        }),
      'feature-op/digest-mismatch',
      'command.expectedGroupPlanDigest',
    );
    expectThrownCode(
      () =>
        parseFeatureOpGroupCommandV1({
          schemaVersion: FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
          opId: 'af2-conformance-group-3',
          baseHistory: result.base,
          idempotencyKey: 'af2-conformance-group-idem-3',
          members: [{ opId: 'af2-member-a' }],
          expectedGroupPlanDigest: groupDigest,
        }),
      'feature-op/invalid-command',
      'command.members[0].expectedPlanDigest',
    );
  });
});

// =============================================================================
// 4. Legacy FeatureTreeEntry projection boundary
// =============================================================================

// CCB/later-wave note (review finding, not asserted here): WP-02 §3.2 rule 3
// wants a legacy row whose `featureInstanceId` owner equals a canonical row's
// owner excluded from `legacyRows` with a non-fatal
// `history-schema/legacy-row-superseded` diagnostic. The current internal
// `history-tree-read` module does not implement that mixed-document rule (the
// prefixed `legacy-feature:` rowId still keeps the two identity domains
// separate), so this file asserts only the implemented domain separation and
// leaves supersede/exclusion to the CCB mixed-document decision.
describe('legacy projection stays legacy (never a canonical row)', () => {
  it('projects a feature-only legacy tree and produces no canonical rows', () => {
    const entry = legacyEntry('legacy-1', 10, {
      featureInstanceId: fid('lbid_legacy_feature_1'),
      stableId: undefined,
    });
    const projection = projectLegacyFeatureTree([entry]);
    expect(projection.ok).toBe(true);
    if (!projection.ok) throw new Error('Expected legacy projection');

    const legacyRow = projection.rows[0];
    expect(legacyRow.rowId).toBe(rid('legacy-feature:lbid_legacy_feature_1'));
    expect(legacyRow.rowKind).toBe('feature');
    expect(legacyRow.legacyMainSynthesized).toBe(true);
    expect(legacyRow.ports).toEqual([
      synthesizeLegacyMainPort(legacyRow.owner),
    ]);
    expect(legacyRow.ports[0].revision).toBe(1);

    const read = projectLegacyFeatureTreeToHistoryTreeReadV1(
      [entry],
      literalBase(),
    );
    expect(read.ok).toBe(true);
    const result = read.result;
    if (result === null) throw new Error('Expected a legacy read result');

    expect(result.source).toBe('legacy');
    expect(result.rows).toEqual([]);
    expect(result.deferredRows).toEqual([]);
    expect(result.legacyRows.map((row) => row.rowId)).toEqual([
      legacyRow.rowId,
    ]);
    expect(result.order).toEqual([legacyRow.rowId]);
    expect(result.display.map((display) => display.rowId)).toEqual(result.order);
    // No canonical row identity was invented for the legacy owner.
    expect(result.legacyRows[0].owner).toEqual(legacyRow.owner);
    expect(validateHistoryTreeReadResultV1(result).ok).toBe(true);
  });

  it('fails closed on a sketch row without a persistent owner', () => {
    const sketch = legacyEntry('legacy-sketch', 1, {
      featureType: 'sketch',
      stableId: undefined,
      featureInstanceId: undefined,
    });
    const projection = projectLegacyFeatureTree([sketch]);
    expect(projection.ok).toBe(false);
    expect(projection.code).toBe('legacy-unresolved');
    expect(projection.rows).toEqual([]);
    expect(projection.diagnostics[0].details?.reason).toBe(
      'missing-feature-identity',
    );

    const read = projectLegacyFeatureTreeToHistoryTreeReadV1([
      sketch,
    ]);
    expect(read.ok).toBe(false);
    expect(read.code).toBe('legacy-unresolved');
    expect(read.legacyRows).toEqual([]);
    expect(read.result).toBeNull();
  });

  it('fails closed on duplicate orderKey instead of guessing an order', () => {
    const duplicate = projectLegacyFeatureTree([
      legacyEntry('legacy-a', 5),
      legacyEntry('legacy-b', 5),
    ]);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('legacy-unresolved');
    expect(duplicate.diagnostics[0].details?.reason).toBe(
      'duplicate-order-key',
    );
    expect(duplicate.rows).toEqual([]);
    expect(duplicate.order).toEqual([]);
    expect(duplicate.historyPositions).toEqual({});
  });

  it('projects a sketch-only legacy tree without inventing body ports', () => {
    const sketch = legacyEntry('legacy-sketch-ok', 1, {
      featureType: 'sketch',
    });
    const projection = projectLegacyFeatureTree([sketch]);
    expect(projection.ok).toBe(true);
    if (!projection.ok) throw new Error('Expected sketch projection');
    expect(projection.rows[0].rowKind).toBe('sketch');
    expect(projection.rows[0].ports).toEqual([]);
    expect(projection.rows[0].legacyMainSynthesized).toBe(false);
  });
});

// =============================================================================
// 5. Negative cases across the three modules
// =============================================================================

describe('strict negative cases', () => {
  it('rejects a duplicate port producer before cross-row canonical validation', () => {
    const duplicateOwnerOutputs: HistoryRow['outputs'] = [
      {
        portId: 'body',
        output: outputRef('lbid_duplicate_owner'),
        validity: 'valid',
      },
    ];
    const first = extrudeRow({
      rowId: rid('row-dup-a'),
      historyPosition: 1,
      featureInstanceId: fid('lbid_duplicate_owner'),
      outputs: duplicateOwnerOutputs,
    });
    const second = extrudeRow({
      rowId: rid('row-dup-b'),
      historyPosition: 2,
      featureInstanceId: fid('lbid_duplicate_owner'),
      outputs: duplicateOwnerOutputs,
    });
    expectBuildCode(
      {
        base: literalBase(),
        canonicalRows: [
          treeRowOf(first, [mainPortFromSingleOutput(first)]),
          treeRowOf(second, [mainPortFromSingleOutput(second)]),
        ],
      },
      'history-schema/duplicate-port-producer',
    );
    // The per-feature read list gets the S2-01 duplicate-port code instead.
    expectThrownCode(
      () =>
        parseFeaturePortReadListV1([
          parseFeaturePortReadV1(mainPortFromSingleOutput(first)),
          parseFeaturePortReadV1(mainPortFromSingleOutput(first)),
        ]),
      'history-schema/duplicate-port',
    );
  });

  it('rejects multiple main ports in both the read tree and the definition', () => {
    const multi = extrudeRow({
      rowId: rid('row-mains'),
      featureInstanceId: fid('lbid_multiple_mains'),
      outputs: [
        {
          portId: 'body',
          output: outputRef('lbid_multiple_mains', { portId: 'body' }),
          validity: 'valid',
        },
        {
          portId: 'edges',
          output: outputRef('lbid_multiple_mains', {
            portId: 'edges',
            kind: 'wire',
          }),
          validity: 'valid',
        },
      ],
    });
    const mainPorts: HistoryPortV1[] = [
      {
        featureId: 'lbid_multiple_mains',
        featureIdKind: 'featureInstanceId',
        portId: 'body',
        revision: rev(3),
        kind: 'solid',
        cardinality: { min: 1, max: 1 },
        role: 'main',
      },
      {
        featureId: 'lbid_multiple_mains',
        featureIdKind: 'featureInstanceId',
        portId: 'edges',
        revision: rev(3),
        kind: 'wire',
        cardinality: { min: 1, max: 1 },
        role: 'main',
      },
    ];
    expectBuildCode(
      {
        base: literalBase(),
        canonicalRows: [treeRowOf(multi, mainPorts)],
      },
      'history-schema/multiple-main-ports',
    );

    expectThrownCode(
      () =>
        featurePortReadsFromDefinitionPortsV1(
          [
            { portId: 'body', kind: 'body', cardinality: 'one', role: 'main' },
            { portId: 'edges', kind: 'curve', cardinality: 'many', role: 'main' },
          ],
          {
            owner: OWNER,
            revisionForPort: () => 1,
            curveBodyKind: 'wire',
          },
        ),
      'feature-definition/multiple-main-ports',
    );
  });

  it('rejects non-canonical and non-positive revisions', () => {
    for (const bad of [0, -1, 1.5, Number.NaN, 2_147_483_648]) {
      expectThrownCode(
        () =>
          featurePortReadFromDefinitionPortV1(DEF_BODY_PORT, {
            owner: OWNER,
            revision: bad,
          }),
        'output/invalid-revision',
      );
    }
    for (const bad of [
      '3',
      'lbid_feature_instance_1:body:rev3',
      'lbid_feature_instance_1:body:ca:abcdef',
      'lbid_feature_instance_1:body:v1.p2',
    ]) {
      expectThrownCode(
        () =>
          featurePortReadFromDefinitionPortV1(DEF_BODY_PORT, {
            owner: OWNER,
            revision: bad,
          }),
        'feature-port-read/string-revision-rejected',
      );
    }
    const { result } = canonicalFixture();
    const treePort = result.rows[0].ports[0];
    expectThrownCode(
      () => parseFeaturePortReadV1({ ...treePort, revision: 0 }),
      'output/invalid-revision',
    );
    expectThrownCode(
      () => parseFeaturePortReadV1({ ...treePort, revision: '3' }),
      'output/invalid-revision',
    );
    // Non-decreasing is an explicit policy helper, never inferred by reads.
    expect(() => assertNonDecreasingOutputRevisionV1(3, 3)).not.toThrow();
    expectThrownCode(
      () => assertNonDecreasingOutputRevisionV1(4, 3),
      'feature-port-read/revision-regression',
    );
  });

  it('rejects wrong base versions and malformed base fields across modules', () => {
    expectBuildCode(
      {
        base: literalBase({
          schemaVersion: 'map-history-preview-base/2' as never,
        }),
      },
      'history-schema/unsupported-schema-version',
    );
    expectBuildCode(
      { base: literalBase({ revision: -1 }) },
      'history-tree-read/invalid-base',
    );
    expectThrownCode(
      () =>
        parseFeatureOpBaseHistoryV1(
          literalBase({
            schemaVersion: 'map-history-preview-base/2' as never,
          }),
        ),
      'feature-op/unknown-version',
      'baseHistory.schemaVersion',
    );
    expectThrownCode(
      () => parseFeatureOpBaseHistoryV1(literalBase({ journalSeq: -1 })),
      'feature-op/invalid-base',
      'baseHistory.journalSeq',
    );

    const { result } = canonicalFixture();
    expectThrownCode(
      () =>
        parseFeatureOpCommandV1({
          schemaVersion: FEATURE_OP_COMMAND_SCHEMA_VERSION,
          opId: 'af2-negative-op',
          baseHistory: {
            ...result.base,
            schemaVersion: 'history-tree-read/1',
          },
          idempotencyKey: 'af2-negative-idem',
        }),
      'feature-op/unknown-version',
      'command.baseHistory.schemaVersion',
    );
  });

  it('rejects unknown keys and legacy/authority fields consistently', () => {
    expectBuildCode(
      { base: literalBase(), surplus: true },
      'history-tree-read/invalid-result',
    );
    const { result } = canonicalFixture();
    const treePort = result.rows[0].ports[0];
    expectThrownCode(
      () => parseFeaturePortReadV1({ ...treePort, historyPosition: 1 }),
      'history-schema/invalid-port',
    );
    expectThrownCode(
      () =>
        parseFeaturePortReadV1({
          ...treePort,
          stableId: 'legacy-stable-id',
        }),
      'history-schema/invalid-port',
    );

    const rawCommand = {
      schemaVersion: FEATURE_OP_COMMAND_SCHEMA_VERSION,
      opId: 'af2-negative-op',
      baseHistory: result.base,
      idempotencyKey: 'af2-negative-idem',
    };
    for (const key of ['actor', 'baseRevision', 'sourceToken', 'SourceToken']) {
      expectThrownCode(
        () => parseFeatureOpCommandV1({ ...rawCommand, [key]: 'claimed' }),
        'feature-op/invalid-command',
        `command.${key}`,
      );
    }
    expectThrownCode(
      () => parseFeatureOpCommandV1({ ...rawCommand, future: true }),
      'feature-op/invalid-command',
      'command.future',
    );
    expectThrownCode(
      () =>
        parseFeatureOpCommandV1({
          ...rawCommand,
          expectedPlanDigest: `sha256:${'A'.repeat(64)}`,
        }),
      'feature-op/invalid-digest',
      'command.expectedPlanDigest',
    );
  });
});

// =============================================================================
// 6. Single identity / output-ref / base vocabulary
// =============================================================================

describe('one identity, one output ref, one base', () => {
  it('shares the exact types and field sets across all three modules', () => {
    const { result } = canonicalFixture();
    const treePort = result.rows[0].ports[0];
    const readPort: FeaturePortReadV1 = treePort;
    const historyPort: HistoryPortV1 = readPort;
    const outputRead: FeaturePortOutputReadV1 = {
      portId: treePort.portId,
      output: result.rows[0].row.outputs[0].output,
      validity: 'valid',
    };
    const canonicalOutputRead: HistoryRowOutputRef = outputRead;
    const canonicalOutput: OutputRef = canonicalOutputRead.output;
    const previewBase: HistoryPreviewBaseV1 = result.base;
    const readBase: HistoryTreeReadBaseV1 = previewBase;
    const writeBase: FeatureOpBaseHistoryV1 = readBase;

    expectTypeOf<FeaturePortReadV1>().toEqualTypeOf<HistoryPortV1>();
    expectTypeOf<FeaturePortOutputReadV1>().toEqualTypeOf<HistoryRowOutputRef>();
    expectTypeOf<HistoryTreeReadBaseV1>().toEqualTypeOf<HistoryPreviewBaseV1>();
    expectTypeOf<FeatureOpBaseHistoryV1>().toEqualTypeOf<HistoryPreviewBaseV1>();

    expect(Object.keys(historyPort).sort()).toEqual([
      'cardinality',
      'featureId',
      'featureIdKind',
      'kind',
      'portId',
      'revision',
      'role',
    ]);
    expect(Object.keys(canonicalOutput).sort()).toEqual([
      'featureId',
      'kind',
      'outputRevision',
      'portId',
      'scope',
    ]);
    expect(Object.keys(canonicalOutputRead).sort()).toEqual([
      'output',
      'portId',
      'validity',
    ]);
    expect(Object.keys(writeBase).sort()).toEqual([
      'journalSeq',
      'revision',
      'rowsHash',
      'schemaVersion',
    ]);

    // One owner identity, one port identity and one revision across the row,
    // the canonical output ref and the read port.
    expect(readPort.featureId).toBe(result.rows[0].row.featureInstanceId);
    expect(readPort.featureId).toBe(canonicalOutput.featureId);
    expect(outputRead.portId).toBe(readPort.portId);
    expect(outputRead.portId).toBe(canonicalOutput.portId);
    expect(readPort.revision).toBe(canonicalOutput.outputRevision);
    expect(
      new Set([
        readPort.featureId,
        canonicalOutput.featureId,
        result.rows[0].row.featureInstanceId,
      ]).size,
    ).toBe(1);
    // No positional/legacy identity leaked into the read port projection.
    for (const forbidden of ['stableId', 'id', 'historyPosition', 'treeIndex']) {
      expect(forbidden in readPort).toBe(false);
    }
  });
});

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Tests for the additive pure Feature/History executor (Task B-08a).
 *
 * Everything here is synthetic: no kernel, no iModel/BIS, no RPC, no clock or
 * randomness. Assertions cover ordered-history validation (insert/delete/
 * reorder/rollback/suppress/cycle), dirty closure, typed ports, multi-output
 * consumption, feature -> 1..N ops provenance, preview/commit plan parity,
 * fault/partial fail-closed behavior, no hidden cache reads, and direct edit as
 * a direct history row.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  consumeEvaluatedOutput,
  DIRECT_EDIT_CHANNEL,
  FEATURE_EXECUTOR_EVALUATOR_ID,
  type FeatureEvaluationResult,
  FeatureExecutorError,
  type FeatureOpPlanner,
  type HistoryInputBinding,
  type HistoryRowInit,
  OrderedHistoryEvaluator,
  OrderedHistoryModel,
  type SyntheticOpEntry,
  type SyntheticOpHandler,
  type SyntheticOpRawResult,
} from './feature-executor.js';
import type {
  BodyKind,
  FeatureDefinition,
  FeatureInstance,
  OpDefinition,
  ParamValue,
} from './feature.js';
import type {
  QueryPersistentRef,
  QuerySpec,
  SelectionInput,
  SelectionSpec,
} from './query.js';

// =============================================================================
// Synthetic fixtures
// =============================================================================

const V1 = { paramsVersion: 1, definitionVersion: 1 };

const scope = {
  documentId: 'doc-1',
  workspaceId: 'workspace-1',
  versionId: 'version-1',
  configContextId: 'config-default',
};

const bodyRef = (id: string): QueryPersistentRef => ({ kind: 'body', scope, id });
const faceRef = (bodyId: string, id: string): QueryPersistentRef => ({
  kind: 'face',
  scope,
  bodyId,
  id,
});

const selectionSpec = (): SelectionSpec => ({
  filters: [{ kind: 'entity', allow: ['face'] }],
  min: 0,
  max: null,
  mode: 'toggle',
  ordered: false,
});

const selectionQuery = (featureId: string): QuerySpec => ({
  version: 1,
  nodeId: `query-${featureId}`,
  kind: 'literal',
  refs: [faceRef(`${featureId}-seed`, 'face-seed')],
});

const selectionInput = (featureId: string): SelectionInput => ({
  scope,
  spec: selectionSpec(),
  query: selectionQuery(featureId),
});

interface PortFixture {
  portId: string;
  kind: BodyKind;
  revision?: FeatureDefinition['outputSpecs'][number]['revision'];
  min?: number;
  max?: number | null;
}

const portSpec = (
  portId: string,
  kind: BodyKind = 'solid',
  revision: FeatureDefinition['outputSpecs'][number]['revision'] = 'increment-per-evaluation',
  min = 0,
  max: number | null = null,
): FeatureDefinition['outputSpecs'][number] => ({
  portId,
  kind,
  bodySet: { min, max },
  revision,
});

function makeDefinition(
  interfaceId: string,
  ports: PortFixture[],
  version = V1,
): FeatureDefinition {
  return {
    interfaceId,
    version,
    paramsSchema: { schemaId: `${interfaceId}-params`, schemaVersion: 1, unknownKeys: 'reject' },
    inputSpecs: [
      {
        inputId: 'profile',
        acceptedQuery: {
          entityKinds: ['face'],
          allowLiteral: true,
          allowVariables: false,
          allowUpstreamFeature: true,
          provenance: ['created', 'modified'],
          propagationOperators: [],
          allowOpLocal: false,
        },
        selection: {
          filterKinds: ['entity'],
          modes: ['toggle'],
          min: 0,
          max: null,
          ordered: false,
          propagationOperators: [],
        },
        multiplicity: { min: 0, max: null },
        ordered: false,
      },
    ],
    outputSpecs: ports.map((port) =>
      portSpec(port.portId, port.kind, port.revision, port.min ?? 0, port.max ?? null)),
    evaluator: { evaluatorId: `synthetic.${interfaceId}`, evaluatorVersion: '1' },
    migrations: [],
    conformance: { status: 'not-run' },
    provenance: {
      origin: 'builtin',
      authorRef: { actorId: 'system', actorKind: 'system' },
      trustLevel: 'builtin',
    },
  };
}

const standardInterface = 'Test/feature';
const multiInterface = 'Test/multi';
const directInterface = 'Test/direct';

const standardDefinition = makeDefinition(standardInterface, [{ portId: 'body', kind: 'solid' }]);
const multiDefinition = makeDefinition(multiInterface, [
  { portId: 'body', kind: 'solid' },
  { portId: 'skin', kind: 'sheet' },
  { portId: 'path', kind: 'curve' },
  { portId: 'anchor', kind: 'mateConnector' },
]);
const directDefinition = makeDefinition(directInterface, [{ portId: 'body', kind: 'solid' }]);

function makeInstance(
  interfaceId: string,
  featureId: string,
  params: Record<string, unknown> = {},
  version = V1,
): FeatureInstance {
  return {
    featureId,
    interfaceId,
    version,
    params: params as FeatureInstance['params'],
    queries: { profile: selectionInput(featureId) },
    suppressed: false,
    name: featureId,
    historyPosition: 1,
  };
}

function input(
  inputId: string,
  sourceRowId: string,
  portId = 'body',
  expectedKind?: BodyKind,
): HistoryInputBinding {
  return {
    inputId,
    sourceRowId,
    portId,
    ...(expectedKind === undefined ? {} : { expectedKind }),
  };
}

function featureRow(
  rowId: string,
  featureId: string,
  inputs: HistoryInputBinding[] = [],
  options: {
    interfaceId?: string;
    params?: Record<string, unknown>;
    version?: typeof V1;
    kind?: 'feature' | 'direct-edit';
    directEdit?: HistoryRowInit['directEdit'];
  } = {},
): HistoryRowInit {
  const interfaceId = options.interfaceId ?? standardInterface;
  return {
    rowId,
    kind: options.kind ?? 'feature',
    instance: makeInstance(interfaceId, featureId, options.params, options.version ?? V1),
    inputs,
    ...(options.directEdit === undefined ? {} : { directEdit: options.directEdit }),
  };
}

function makeModel(
  definitions: FeatureDefinition[],
  rows?: HistoryRowInit[],
  options: { untrusted?: boolean } = {},
): OrderedHistoryModel {
  return new OrderedHistoryModel({
    definitions,
    ...(rows === undefined ? {} : { rows }),
    ...(options.untrusted === true ? { untrusted: true } : {}),
  });
}

function chainRows(): HistoryRowInit[] {
  return [
    featureRow('a', 'feat-a'),
    featureRow('b', 'feat-b', [input('from-a', 'a', 'body', 'solid')]),
    featureRow('c', 'feat-c', [input('from-b', 'b', 'body', 'solid')]),
    featureRow('d', 'feat-d'),
  ];
}

// -----------------------------------------------------------------------------
// Synthetic op library
// -----------------------------------------------------------------------------

function opDefinition(opType: string, outputKinds: BodyKind[]): OpDefinition {
  return {
    opType,
    opVersion: 1,
    inputs: [{ name: 'context', valueKind: 'context', required: false }],
    outputKinds,
    failure: { onFailure: 'rollback', partial: 'savepoint-only' },
    kernelCapability: { capabilityId: 'synthetic-op', capabilityVersion: 1, required: false },
    conformance: { status: 'not-run' },
  };
}

const ALL_KINDS: BodyKind[] = [
  'solid',
  'sheet',
  'wire',
  'curve',
  'point',
  'plane',
  'mateConnector',
  'composite',
];

function argRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function argArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

const createBodyHandler: SyntheticOpHandler = (context): SyntheticOpRawResult => {
  const bodyId =
    typeof context.args.bodyId === 'string' ? context.args.bodyId : `${context.featureId}-body`;
  const rawPorts = argArray(context.args.ports);
  const contents = argRecord(context.args.contents);
  return {
    status: 'done',
    created: [bodyRef(bodyId), faceRef(bodyId, 'face-1')],
    producedPorts: rawPorts.map((raw, index) => {
      const port = argRecord(raw);
      const portId = typeof port.portId === 'string' ? port.portId : `port-${index + 1}`;
      return {
        portId,
        ...(typeof port.kind === 'string' ? { kind: port.kind } : {}),
        bodySetId:
          typeof port.bodySetId === 'string' ? port.bodySetId : `${context.featureId}:${portId}`,
        ...(typeof port.bodySetCount === 'number' ? { bodySetCount: port.bodySetCount } : {}),
      };
    }),
    receipts: [{ receiptId: `kernel:${bodyId}:create`, kind: 'geometry' }],
    ...(Object.keys(contents).length === 0
      ? {}
      : { portContents: contents as Record<string, ParamValue> }),
  };
};

const modifyBodyHandler: SyntheticOpHandler = (context) => {
  const bodyId = typeof context.args.bodyId === 'string' ? context.args.bodyId : `${context.featureId}-body`;
  const faceId = typeof context.args.faceId === 'string' ? context.args.faceId : 'face-1';
  return {
    status: 'done',
    modified: [bodyRef(bodyId), faceRef(bodyId, faceId)],
    receipts: [{ receiptId: `kernel:${bodyId}:modify`, kind: 'geometry' }],
  };
};

const consumeBodyHandler: SyntheticOpHandler = (context) => {
  const bodyId = typeof context.args.bodyId === 'string' ? context.args.bodyId : `${context.featureId}-body`;
  return {
    status: 'done',
    consumed: [bodyRef(bodyId)],
    receipts: [{ receiptId: `kernel:${bodyId}:consume`, kind: 'geometry' }],
  };
};

const failHandler: SyntheticOpHandler = () => ({
  status: 'failed',
  diagnostics: [{ code: 'synthetic/failure', message: 'synthetic op returned failed' }],
});

const partialHandler: SyntheticOpHandler = (context) => {
  const bodyId = typeof context.args.bodyId === 'string' ? context.args.bodyId : `${context.featureId}-body`;
  return {
    status: 'partial',
    created: [bodyRef(bodyId)],
    producedPorts: argArray(context.args.ports).map((raw, index) => {
      const port = argRecord(raw);
      const portId = typeof port.portId === 'string' ? port.portId : `port-${index + 1}`;
      return {
        portId,
        bodySetId: `${context.featureId}:${portId}`,
      };
    }),
    diagnostics: [{ code: 'synthetic/partial', message: 'synthetic op returned partial' }],
  };
};

function opLibrary(): SyntheticOpEntry[] {
  return [
    { definition: opDefinition('create-body', ALL_KINDS), handler: createBodyHandler },
    { definition: opDefinition('modify-body', ALL_KINDS), handler: modifyBodyHandler },
    { definition: opDefinition('consume-body', ALL_KINDS), handler: consumeBodyHandler },
    { definition: opDefinition('fail-op', ALL_KINDS), handler: failHandler },
    { definition: opDefinition('partial-op', ALL_KINDS), handler: partialHandler },
  ];
}

/**
 * Default planner: explicit `params.ops` are used when present; otherwise one
 * create-body op produces every declared port. Deterministic and pure.
 */
const defaultPlanner: FeatureOpPlanner = (context) => {
  const rawOps = context.instance.params.ops;
  if (Array.isArray(rawOps)) {
    return rawOps.map((raw, index) => {
      const op = argRecord(raw);
      const planned: {
        opId: string;
        opType: string;
        opVersion: number;
        args: Record<string, ParamValue>;
        commitPartial?: boolean;
      } = {
        opId: typeof op.opId === 'string' ? op.opId : `${context.featureId}:op${index + 1}`,
        opType: typeof op.opType === 'string' ? op.opType : 'create-body',
        opVersion: typeof op.opVersion === 'number' ? op.opVersion : 1,
        args: argRecord(op.args) as Record<string, ParamValue>,
      };
      if (op.commitPartial === true) planned.commitPartial = true;
      return planned;
    });
  }
  const contents = context.instance.params.contents;
  return [
    {
      opId: `${context.featureId}:op1`,
      opType: 'create-body',
      opVersion: 1,
      args: {
        bodyId: `${context.featureId}-body`,
        ports: context.definition.outputSpecs.map((spec) => ({
          portId: spec.portId,
          kind: spec.kind,
          bodySetId: `${context.featureId}:${spec.portId}`,
          bodySetCount: 1,
        })),
        ...(contents === undefined ? {} : { contents }),
      },
    },
  ];
};

function makeEvaluator(
  options: {
    planner?: FeatureOpPlanner;
    ede?: ConstructorParameters<typeof OrderedHistoryEvaluator>[0]['ede'];
  } = {},
): OrderedHistoryEvaluator {
  return new OrderedHistoryEvaluator({
    ops: opLibrary(),
    planner: options.planner ?? defaultPlanner,
    ...(options.ede === undefined ? {} : { ede: options.ede }),
  });
}

function bodiesOf(result: FeatureEvaluationResult): string[] {
  return result.rows.map((row) => `${row.rowId}:${row.status}`);
}

// =============================================================================
// Ordered history validation
// =============================================================================

describe('ordered history model', () => {
  it('assigns unique semantic historyPosition without using position as identity', () => {
    const model = makeModel([standardDefinition], chainRows());
    expect(model.order()).toEqual(['a', 'b', 'c', 'd']);
    expect(model.rowsSnapshot().map((row) => row.historyPosition)).toEqual([1, 2, 3, 4]);
    expect(model.rowsSnapshot().map((row) => row.rowId)).toEqual(['a', 'b', 'c', 'd']);
    expect(model.rowsSnapshot().map((row) => row.instance.featureId)).toEqual([
      'feat-a',
      'feat-b',
      'feat-c',
      'feat-d',
    ]);
  });

  it('commits a legal reorder while keeping rowIds and dependency order intact', () => {
    const model = makeModel([standardDefinition], chainRows());
    const moved = model.reorderRow('d', 1);
    expect(moved.ok).toBe(true);
    expect(moved.writes).toBe(1);
    expect(model.order()).toEqual(['d', 'a', 'b', 'c']);
    expect(model.rowsSnapshot().map((row) => row.historyPosition)).toEqual([1, 2, 3, 4]);
    expect(model.rowsSnapshot().map((row) => row.rowId).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(new Set(model.rowsSnapshot().map((row) => row.instance.featureId))).toEqual(
      new Set(['feat-a', 'feat-b', 'feat-c', 'feat-d']),
    );
    expect(model.validate().ok).toBe(true);
  });

  it('rejects an illegal reorder with zero writes and no automatic topological re-sort', () => {
    const model = makeModel([standardDefinition], chainRows());
    const before = model.snapshot();
    const moved = model.reorderRow('a', 3);
    expect(moved.ok).toBe(false);
    expect(moved.code).toBe('history/forward-reference');
    expect(moved.writes).toBe(0);
    expect(model.snapshot().revision).toBe(before.revision);
    expect(model.order()).toEqual(before.rows.map((row) => row.rowId));
    expect(model.historyPositionOf('a')).toBe(1);
  });

  it('rejects self references and forward references on insertion', () => {
    const model = makeModel([standardDefinition], [
      featureRow('a', 'feat-a'),
      featureRow('b', 'feat-b', [input('from-a', 'a')]),
    ]);
    const self = model.insert(
      featureRow('x', 'feat-x', [input('from-x', 'x')]),
      3,
    );
    expect(self.ok).toBe(false);
    expect(self.code).toBe('history/self-reference');
    expect(self.writes).toBe(0);

    const forward = model.insert(
      featureRow('x', 'feat-x', [input('from-b', 'b')]),
      1,
    );
    expect(forward.ok).toBe(false);
    expect(forward.code).toBe('history/forward-reference');
    expect(forward.writes).toBe(0);
    expect(model.order()).toEqual(['a', 'b']);
  });

  it('detects cycles before evaluation and refuses to build a trusted cyclic model', () => {
    const rows: HistoryRowInit[] = [
      featureRow('a', 'feat-a', [input('from-b', 'b')]),
      featureRow('b', 'feat-b', [input('from-a', 'a')]),
    ];
    expect(
      () => new OrderedHistoryModel({ definitions: [standardDefinition], rows }),
    ).toThrow(FeatureExecutorError);

    const untrusted = makeModel([standardDefinition], rows, { untrusted: true });
    const validation = untrusted.validate();
    expect(validation.ok).toBe(false);
    expect(validation.code).toBe('history/cycle');
    expect(validation.diagnostics[0].details?.chain).toEqual(['a', 'b', 'a']);

    const evaluator = makeEvaluator();
    const result = evaluator.preview(untrusted);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/cycle');
    expect(result.writes).toBe(0);
    expect(result.cacheReads).toEqual([]);
  });

  it('deletes rows with consumers only under an explicit consumer cascade', () => {
    const model = makeModel([standardDefinition], chainRows());
    const rejected = model.deleteRow('a');
    expect(rejected.ok).toBe(false);
    expect(rejected.code).toBe('history/row-in-use');
    expect(rejected.writes).toBe(0);
    expect(model.order()).toEqual(['a', 'b', 'c', 'd']);

    const cascaded = model.deleteRow('a', { cascade: 'delete-consumers' });
    expect(cascaded.ok).toBe(true);
    expect(cascaded.writes).toBe(1);
    expect(cascaded.deletedRowIds).toEqual(['a', 'b', 'c']);
    expect(model.order()).toEqual(['d']);
    expect(model.rowsSnapshot()[0].historyPosition).toBe(1);
  });

  it('rolls back a prefix boundary without deleting rows or params', () => {
    const model = makeModel([standardDefinition], chainRows());
    const before = model.rowsSnapshot().map((row) => row.instance.params);
    const rolled = model.setRollbackCursor(2);
    expect(rolled.ok).toBe(true);
    expect(rolled.writes).toBe(1);
    expect(model.order()).toEqual(['a', 'b', 'c', 'd']);
    expect(model.rowsSnapshot().at(-2)?.historyPosition).toBe(3);
    expect(model.rowsSnapshot().map((row) => row.instance.params)).toEqual(before);
    const statuses = model.rowStatuses();
    expect(statuses.a.status).toBe('active');
    expect(statuses.b.status).toBe('active');
    expect(statuses.c.status).toBe('rollback-clipped');
    expect(statuses.d.status).toBe('rollback-clipped');

    const evaluator = makeEvaluator();
    const result = evaluator.preview(model);
    expect(result.ok).toBe(true);
    expect(result.rows.map((row) => `${row.rowId}:${row.status}`)).toEqual([
      'a:done',
      'b:done',
      'c:rollback-clipped',
      'd:rollback-clipped',
    ]);
    expect(result.rows.find((row) => row.rowId === 'c')?.outputs).toEqual([]);
  });

  it('cascades suppression to declared consumers and restores on resume', () => {
    const model = makeModel([standardDefinition], chainRows());
    const suppressed = model.setSuppressed('a', true);
    expect(suppressed.ok).toBe(true);
    expect(suppressed.writes).toBe(1);
    let statuses = model.rowStatuses();
    expect(statuses.a).toEqual({ status: 'suppressed', cause: 'user' });
    expect(statuses.b).toEqual({ status: 'suppressed', cause: 'cascade' });
    expect(statuses.c).toEqual({ status: 'suppressed', cause: 'cascade' });
    expect(statuses.d.status).toBe('active');

    // A user suppression of the consumer survives the producer resume.
    model.setSuppressed('b', true);
    const resumed = model.setSuppressed('a', false);
    expect(resumed.ok).toBe(true);
    statuses = model.rowStatuses();
    expect(statuses.a.status).toBe('active');
    expect(statuses.b).toEqual({ status: 'suppressed', cause: 'user' });
    expect(statuses.c).toEqual({ status: 'suppressed', cause: 'cascade' });

    const same = model.setSuppressed('a', false);
    expect(same.ok).toBe(true);
    expect(same.writes).toBe(0);
  });

  it('rejects a consumer expecting a different typed port', () => {
    const definition = makeDefinition(standardInterface, [{ portId: 'body', kind: 'solid' }]);
    const rows = [
      featureRow('a', 'feat-a'),
      featureRow('b', 'feat-b', [input('from-a', 'a', 'body', 'sheet')]),
    ];
    const untrusted = makeModel([definition], rows, { untrusted: true });
    const validation = untrusted.validate();
    expect(validation.ok).toBe(false);
    expect(validation.code).toBe('history/port-type-mismatch');
    expect(validation.diagnostics[0].details).toMatchObject({
      expectedKind: 'sheet',
      actualKind: 'solid',
    });

    const evaluator = makeEvaluator();
    const result = evaluator.preview(untrusted);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('history/port-type-mismatch');
    expect(result.writes).toBe(0);
  });
});

// =============================================================================
// Dirty closure
// =============================================================================

describe('dirty closure', () => {
  it('follows declared consumers only and never reads an ambient cache', () => {
    const model = makeModel([standardDefinition], chainRows());
    const closure = model.computeDirtyClosure({ rowIds: ['a'] });
    expect(closure.ok).toBe(true);
    expect(closure.changed).toEqual(['a']);
    expect(closure.dirty).toEqual(['b', 'c']);
    expect(closure.affected).toEqual(['a', 'b', 'c']);
    expect(closure.unaffected).toEqual(['d']);
    expect(closure.fullHistoryRecompute).toBe(false);
    expect(closure.cacheReads).toEqual([]);

    const fromFeature = model.computeDirtyClosure({ featureIds: ['feat-b'] });
    expect(fromFeature.changed).toEqual(['b']);
    expect(fromFeature.dirty).toEqual(['c']);

    const fromInterface = model.computeDirtyClosure({ interfaceIds: [standardInterface] });
    expect(fromInterface.changed).toEqual(['a', 'b', 'c', 'd']);
    expect(fromInterface.fullHistoryRecompute).toBe(true);

    const config = model.computeDirtyClosure({ configChanged: true });
    expect(config.ok).toBe(true);
    expect(config.affected).toEqual(['a', 'b', 'c', 'd']);
    expect(config.fullHistoryRecompute).toBe(true);
    expect(config.cacheReads).toEqual([]);
  });

  it('fails closed for unknown selectors and empty change sets', () => {
    const model = makeModel([standardDefinition], chainRows());
    expect(model.computeDirtyClosure({ rowIds: ['missing'] }).code).toBe('history/unknown-row');
    expect(model.computeDirtyClosure({ featureIds: ['missing'] }).code).toBe(
      'history/unknown-feature',
    );
    expect(model.computeDirtyClosure({ interfaceIds: ['missing'] }).code).toBe(
      'history/unknown-interface',
    );
    expect(model.computeDirtyClosure({}).code).toBe('history/invalid-changed-set');
  });

  it('carries unaffected committed rows forward instead of recomputing or caching them', () => {
    const evaluator = makeEvaluator();
    const firstModel = makeModel([standardDefinition], chainRows());
    const first = evaluator.commit(firstModel);
    expect(first.ok).toBe(true);
    expect(first.writes).toBe(1);

    const changed = chainRows();
    changed[1] = featureRow('b', 'feat-b', [input('from-a', 'a', 'body', 'solid')], {
      params: { changedThickness: 7 },
    });
    const secondModel = makeModel([standardDefinition], changed);
    const preview = evaluator.preview(secondModel, { changed: { rowIds: ['b'] } });

    expect(preview.ok).toBe(true);
    expect(preview.rows.map((row) => `${row.rowId}:${row.status}:${row.reused}`)).toEqual([
      'a:carried-forward:true',
      'b:done:false',
      'c:done:false',
      'd:carried-forward:true',
    ]);
    expect(preview.plan?.rows.map((row) => `${row.rowId}:${row.execution}`)).toEqual([
      'a:carry-forward',
      'b:evaluate',
      'c:evaluate',
      'd:carry-forward',
    ]);
    expect(preview.plan?.rows.filter((row) => row.ops.length > 0).map((row) => row.rowId)).toEqual([
      'b',
      'c',
    ]);
    expect(preview.declaredReads).toHaveLength(2);
    expect(preview.declaredReads.every((read) => read.startsWith('row:'))).toBe(true);
    expect(preview.cacheReads).toEqual([]);
  });
});

// =============================================================================
// Execution, provenance, typed outputs
// =============================================================================

describe('feature execution', () => {
  it('executes a feature as 1..N ops with executor-owned provenance', () => {
    const model = makeModel([standardDefinition], [
      featureRow('f', 'feat-f', [], {
        params: {
          ops: [
            {
              opId: 'feat-f:create',
              opType: 'create-body',
              args: {
                bodyId: 'body-1',
                ports: [{ portId: 'body', kind: 'solid', bodySetId: 'body-1:body' }],
              },
            },
            {
              opId: 'feat-f:modify',
              opType: 'modify-body',
              args: { bodyId: 'body-1', faceId: 'face-1' },
            },
            { opId: 'feat-f:consume', opType: 'consume-body', args: { bodyId: 'body-1' } },
          ],
        },
      }),
    ]);
    const evaluator = makeEvaluator();
    const result = evaluator.preview(model);
    expect(result.ok).toBe(true);
    const row = result.rows[0];
    expect(row.status).toBe('done');
    expect(row.ops).toHaveLength(3);
    expect(row.ops.map((op) => op.status)).toEqual(['done', 'done', 'done']);
    expect(row.ops.map((op) => op.provenance.geometryOpId)).toEqual([
      'feat-f:create',
      'feat-f:modify',
      'feat-f:consume',
    ]);
    expect(row.ops.map((op) => op.provenance.opType)).toEqual([
      'create-body',
      'modify-body',
      'consume-body',
    ]);
    for (const op of row.ops) {
      expect(op.provenance.opVersion).toBe(1);
      expect(op.provenance.inputDigest).toMatch(/^[0-9a-f]{64}$/);
      expect(op.provenance.outputDigest).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(row.ops[0].receipts[0]).toEqual({
      receiptId: 'kernel:body-1:create',
      kind: 'geometry',
    });

    const body = row.entityProvenance.find(
      (entry) => entry.ref.kind === 'body' && (entry.ref as { id?: string }).id === 'body-1',
    );
    expect(body?.createdByOpId).toBe('feat-f:create');
    expect(body?.modifiedByOpIds).toEqual(['feat-f:modify']);
    expect(body?.consumedByOpId).toBe('feat-f:consume');
    const face = row.entityProvenance.find(
      (entry) => entry.ref.kind === 'face' && (entry.ref as { id?: string }).id === 'face-1',
    );
    expect(face?.createdByOpId).toBe('feat-f:create');
    expect(face?.modifiedByOpIds).toEqual(['feat-f:modify']);

    expect(row.outputs).toHaveLength(1);
    expect(row.outputs[0].outputRevision).toBe('feat-f:body:rev1');
    expect(result.declaredReads).toEqual([]);
    expect(result.cacheReads).toEqual([]);
  });

  it('publishes multiple independent typed outputs and consumes exact ports', () => {
    const model = makeModel([multiDefinition], [
      featureRow('m', 'feat-m', [], {
        interfaceId: multiInterface,
        params: {
          contents: {
            body: { marker: 'body-content' },
            skin: { marker: 'skin-content' },
            path: { marker: 'path-content' },
            anchor: { marker: 'anchor-content' },
          },
        },
      }),
    ]);
    const evaluator = makeEvaluator();
    const result = evaluator.preview(model);
    expect(result.ok).toBe(true);
    const row = result.rows[0];
    expect(row.outputs.map((output) => `${output.portId}:${output.kind}`)).toEqual([
      'body:solid',
      'skin:sheet',
      'path:curve',
      'anchor:mateConnector',
    ]);
    expect(new Set(row.outputs.map((output) => output.outputRevision)).size).toBe(4);

    const body = consumeEvaluatedOutput(result.rows, {
      rowId: 'm',
      portId: 'body',
      outputRevision: row.outputs[0].outputRevision,
      expectedKind: 'solid',
    });
    expect(body.ok).toBe(true);
    expect(body.content).toEqual({ marker: 'body-content' });
    expect(body.latestFallback).toBe(false);

    const skin = consumeEvaluatedOutput(result.rows, {
      rowId: 'm',
      portId: 'skin',
      outputRevision: row.outputs[1].outputRevision,
      expectedKind: 'sheet',
    });
    expect(skin.ok).toBe(true);
    expect(skin.content).toEqual({ marker: 'skin-content' });

    const wrongRevision = consumeEvaluatedOutput(result.rows, {
      rowId: 'm',
      portId: 'body',
      outputRevision: 'feat-m:body:rev99',
    });
    expect(wrongRevision.ok).toBe(false);
    expect(wrongRevision.code).toBe('executor/wrong-revision');
    expect(wrongRevision.latestFallback).toBe(false);

    const wrongKind = consumeEvaluatedOutput(result.rows, {
      rowId: 'm',
      portId: 'body',
      outputRevision: row.outputs[0].outputRevision,
      expectedKind: 'sheet',
    });
    expect(wrongKind.code).toBe('executor/port-kind-mismatch');

    const unknownPort = consumeEvaluatedOutput(result.rows, {
      rowId: 'm',
      portId: 'missing',
      outputRevision: row.outputs[0].outputRevision,
    });
    expect(unknownPort.code).toBe('executor/unknown-output');
  });

  it('keys revision counters by the feature/port separator, not plain concatenation', () => {
    // ("a", "bc") and ("ab", "c") would share the key "abc" without the
    // explicit U+0000 separator, so the second port would increment to rev2.
    const separatorInterface = 'Test/separator';
    const separatorDefinition = makeDefinition(separatorInterface, [
      { portId: 'bc', kind: 'solid' },
      { portId: 'c', kind: 'solid' },
    ]);
    const model = makeModel([separatorDefinition], [
      featureRow('a', 'a', [], { interfaceId: separatorInterface }),
      featureRow('ab', 'ab', [], { interfaceId: separatorInterface }),
    ]);
    const result = makeEvaluator().preview(model);
    expect(result.ok).toBe(true);
    expect(
      result.rows.map((row) => row.outputs.map((output) => output.outputRevision)),
    ).toEqual([
      ['a:bc:rev1', 'a:c:rev1'],
      ['ab:bc:rev1', 'ab:c:rev1'],
    ]);
  });

  it('binds downstream consumers to the exact produced revision', () => {
    const model = makeModel([standardDefinition], [
      featureRow('a', 'feat-a'),
      featureRow('b', 'feat-b', [input('from-a', 'a', 'body', 'solid')]),
    ]);
    const evaluator = makeEvaluator();
    const result = evaluator.preview(model);
    expect(result.ok).toBe(true);
    const consumer = result.rows[1];
    expect(consumer.boundInputs).toEqual([
      {
        inputId: 'from-a',
        sourceRowId: 'a',
        portId: 'body',
        outputRevision: 'feat-a:body:rev1',
        kind: 'solid',
      },
    ]);
    expect(result.declaredReads).toEqual(['row:a:body@feat-a:body:rev1']);
  });

  it('fails closed when a handler produces a port kind different from the feature port', () => {
    const model = makeModel([standardDefinition], [
      featureRow('f', 'feat-f', [], {
        params: {
          ops: [
            {
              opId: 'feat-f:create',
              opType: 'create-body',
              args: {
                bodyId: 'body-1',
                ports: [{ portId: 'body', kind: 'sheet', bodySetId: 'bs-1' }],
              },
            },
          ],
        },
      }),
    ]);
    const evaluator = makeEvaluator();
    const preview = evaluator.preview(model);
    expect(preview.ok).toBe(false);
    expect(preview.code).toBe('executor/port-kind-mismatch');
    expect(preview.writes).toBe(0);

    const commit = evaluator.commit(model);
    expect(commit.ok).toBe(false);
    expect(commit.writes).toBe(0);
    expect(commit.documentRevision).toBe(0);
    expect(evaluator.committedOutputsOf('f')).toEqual([]);
  });

  it('fails closed when a declared output port is not produced', () => {
    const model = makeModel([multiDefinition], [
      featureRow('m', 'feat-m', [], {
        interfaceId: multiInterface,
        params: {
          ops: [
            {
              opId: 'feat-m:create',
              opType: 'create-body',
              args: {
                ports: [{ portId: 'body', kind: 'solid' }],
              },
            },
          ],
        },
      }),
    ]);
    const result = makeEvaluator().preview(model);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('executor/missing-output-port');
  });
});

// =============================================================================
// Preview / commit parity, revisions, faults
// =============================================================================

describe('preview and commit', () => {
  it('share one plan digest while preview writes nothing and commit writes once', () => {
    const model = makeModel([standardDefinition], [featureRow('f', 'feat-f')]);
    const evaluator = makeEvaluator();

    const preview = evaluator.preview(model);
    expect(preview.ok).toBe(true);
    expect(preview.mode).toBe('preview');
    expect(preview.writes).toBe(0);
    expect(preview.documentRevision).toBe(0);
    expect(preview.planDigest).toMatch(/^plan-v1:[0-9a-f]{64}$/);
    expect(preview.resultDigest).toMatch(/^result-v1:[0-9a-f]{64}$/);
    expect(preview.rows[0].outputs[0].outputRevision).toBe('feat-f:body:rev1');
    expect(evaluator.committedOutputsOf('f')).toEqual([]);

    const previewAgain = evaluator.preview(model);
    expect(previewAgain.planDigest).toBe(preview.planDigest);
    expect(previewAgain.resultDigest).toBe(preview.resultDigest);
    expect(previewAgain.rows[0].outputs[0].outputRevision).toBe('feat-f:body:rev1');

    const commit = evaluator.commit(model, { expectedPlanDigest: preview.planDigest });
    expect(commit.ok).toBe(true);
    expect(commit.mode).toBe('commit');
    expect(commit.writes).toBe(1);
    expect(commit.documentRevision).toBe(1);
    expect(commit.planDigest).toBe(preview.planDigest);
    expect(commit.resultDigest).toBe(preview.resultDigest);
    expect(evaluator.committedOutputsOf('f')[0].outputRevision).toBe('feat-f:body:rev1');

    const afterCommit = evaluator.preview(model);
    expect(afterCommit.planDigest).toBe(preview.planDigest);
    expect(afterCommit.rows[0].outputs[0].outputRevision).toBe('feat-f:body:rev2');
  });

  it('rejects commit with a stale preview digest before execution with zero writes', () => {
    const model = makeModel([standardDefinition], [featureRow('f', 'feat-f')]);
    const evaluator = makeEvaluator();
    const preview = evaluator.preview(model);
    const commit = evaluator.commit(model, {
      expectedPlanDigest: 'plan-v1:stale-preview-digest',
    });
    expect(commit.ok).toBe(false);
    expect(commit.code).toBe('executor/plan-mismatch');
    expect(commit.writes).toBe(0);
    expect(commit.documentRevision).toBe(0);
    expect(commit.planDigest).toBe(preview.planDigest);
    expect(commit.rows).toEqual([]);
    expect(evaluator.committedOutputsOf('f')).toEqual([]);
  });

  it('converges legacy/plan-gated/EDE-storage surfaces on the same digests', () => {
    const model = makeModel([standardDefinition], [featureRow('f', 'feat-f')]);
    const evaluator = makeEvaluator();
    const legacy = evaluator.preview(model, { surface: 'legacy' });
    const planGated = evaluator.preview(model, { surface: 'plan-gated' });
    const edeStorage = evaluator.preview(model, { surface: 'ede-storage' });
    expect(legacy.planDigest).toBe(planGated.planDigest);
    expect(planGated.planDigest).toBe(edeStorage.planDigest);
    expect(legacy.resultDigest).toBe(planGated.resultDigest);
    expect(planGated.resultDigest).toBe(edeStorage.resultDigest);
    expect(legacy.rows[0].ops.map((op) => op.status)).toEqual(['done']);

    const rejected = evaluator.preview(model, { executeWith: 'ede' });
    expect(rejected.ok).toBe(false);
    expect(rejected.code).toBe('executor/ede-executor-role');
    expect(rejected.writes).toBe(0);
  });

  it('keeps content-addressed output revisions stable across unchanged evaluations', () => {
    const contentDefinition = makeDefinition(standardInterface, [
      { portId: 'body', kind: 'solid', revision: 'content-addressed' },
    ]);
    const model = makeModel([contentDefinition], [
      featureRow('f', 'feat-f', [], { params: { contents: { body: { thickness: 1 } } } }),
    ]);
    const evaluator = makeEvaluator();
    const first = evaluator.commit(model);
    expect(first.ok).toBe(true);
    const firstRevision = first.rows[0].outputs[0].outputRevision;

    const second = evaluator.commit(model);
    expect(second.ok).toBe(true);
    expect(second.rows[0].outputs[0].outputRevision).toBe(firstRevision);

    const changed = makeModel([contentDefinition], [
      featureRow('f', 'feat-f', [], { params: { contents: { body: { thickness: 2 } } } }),
    ]);
    const third = evaluator.commit(changed);
    expect(third.ok).toBe(true);
    expect(third.rows[0].outputs[0].outputRevision).not.toBe(firstRevision);
  });

  it('records faults with zero model writes and never masks last-healthy as current', () => {
    const evaluator = makeEvaluator();
    const goodModel = makeModel([standardDefinition], [featureRow('f', 'feat-f')]);
    const good = evaluator.commit(goodModel);
    expect(good.ok).toBe(true);
    expect(good.documentRevision).toBe(1);
    const healthyRevision = evaluator.committedOutputsOf('f')[0].outputRevision;

    const faultModel = makeModel([standardDefinition], [
      featureRow('f', 'feat-f', [], {
        params: { ops: [{ opId: 'feat-f:fail', opType: 'fail-op' }] },
      }),
    ]);
    const preview = evaluator.preview(faultModel);
    expect(preview.ok).toBe(false);
    expect(preview.code).toBe('executor/fault');
    expect(preview.writes).toBe(0);
    const faultedRow = preview.rows[0];
    expect(faultedRow.status).toBe('faulted');
    expect(faultedRow.outputs).toEqual([]);
    expect(faultedRow.lastHealthy?.consumableAsCurrent).toBe(false);
    expect(faultedRow.lastHealthy?.outputs[0].outputRevision).toBe(healthyRevision);

    const commit = evaluator.commit(faultModel);
    expect(commit.ok).toBe(false);
    expect(commit.writes).toBe(0);
    expect(commit.documentRevision).toBe(1);
    expect(commit.resultDigest).toBe(preview.resultDigest);
    expect(evaluator.committedFaults).toHaveLength(1);
    expect(evaluator.committedFaults[0].releaseBlocked).toBe(true);
    expect(evaluator.committedOutputsOf('f')[0].outputRevision).toBe(healthyRevision);

    const consumed = consumeEvaluatedOutput(commit.rows, {
      rowId: 'f',
      portId: 'body',
      outputRevision: healthyRevision,
    });
    expect(consumed.ok).toBe(false);
    expect(consumed.code).toBe('executor/output-not-consumable');
    expect(consumed.lastHealthy?.consumableAsCurrent).toBe(false);
    expect(consumed.lastHealthyConsumableAsCurrent).toBe(false);
    expect(consumed.latestFallback).toBe(false);
  });

  it('treats an explicitly committed partial as non-valid and blocks downstream', () => {
    const model = makeModel([standardDefinition], [
      featureRow('p', 'feat-p', [], {
        params: {
          ops: [
            {
              opId: 'feat-p:partial',
              opType: 'partial-op',
              commitPartial: true,
              args: {
                bodyId: 'partial-body',
                ports: [{ portId: 'body', bodySetId: 'partial-set' }],
              },
            },
          ],
        },
      }),
      featureRow('c', 'feat-c', [input('from-p', 'p', 'body', 'solid')]),
    ]);
    const evaluator = makeEvaluator();
    const preview = evaluator.preview(model);
    expect(preview.ok).toBe(false);
    expect(preview.code).toBe('executor/partial-not-valid');
    expect(preview.rows[0].status).toBe('partial');
    expect(preview.rows[0].outputs).toEqual([]);
    expect(preview.rows[1].status).toBe('blocked');
    expect(preview.rows[1].diagnostics[0].code).toBe('executor/downstream-blocked');
    expect(preview.writes).toBe(0);

    const commit = evaluator.commit(model);
    expect(commit.writes).toBe(0);
    expect(commit.documentRevision).toBe(0);
    expect(evaluator.committedOutputsOf('p')).toEqual([]);
    expect(evaluator.committedFaults.map((fault) => fault.status).sort()).toEqual([
      'blocked',
      'partial',
    ]);
  });

  it('fails closed on an empty history and unknown surfaces', () => {
    const empty = makeModel([standardDefinition], []);
    const evaluator = makeEvaluator();
    const result = evaluator.preview(empty);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('executor/empty-history');

    const model = makeModel([standardDefinition], [featureRow('f', 'feat-f')]);
    const unknown = evaluator.preview(model, { surface: 'raw-surface' as never });
    expect(unknown.code).toBe('executor/unknown-surface');
    expect(unknown.writes).toBe(0);
  });
});

// =============================================================================
// Direct edit, EDE role, single evaluator
// =============================================================================

describe('direct edit and evaluator authority', () => {
  it('records direct edit as a direct history row in the same ordered execution', () => {
    const model = makeModel([standardDefinition, directDefinition], [
      featureRow('f', 'feat-f'),
      featureRow('d', 'feat-d', [], {
        interfaceId: directInterface,
        kind: 'direct-edit',
        directEdit: {
          editKind: 'moveFace',
          channel: DIRECT_EDIT_CHANNEL,
          ipc: 'basicManipulationIpc',
        },
      }),
    ]);
    expect(model.validate().ok).toBe(true);
    const row = model.row('d');
    expect(row?.kind).toBe('direct-edit');
    expect(row?.directEdit?.editKind).toBe('moveFace');

    const evaluator = makeEvaluator();
    const result = evaluator.preview(model);
    expect(result.ok).toBe(true);
    expect(result.rows.map((entry) => `${entry.rowId}:${entry.kind}:${entry.status}`)).toEqual([
      'f:feature:done',
      'd:direct-edit:done',
    ]);
    expect(result.order).toEqual(['f', 'd']);

    const closure = model.computeDirtyClosure({ rowIds: ['f'] });
    expect(closure.changed).toEqual(['f']);
    expect(closure.unaffected).toEqual(['d']);
  });

  it('rejects direct edits that bypass the standard command and IPC channel', () => {
    const model = makeModel([directDefinition], []);
    const wrongChannel = model.append(
      featureRow('d', 'feat-d', [], {
        interfaceId: directInterface,
        kind: 'direct-edit',
        directEdit: {
          editKind: 'moveFace',
          channel: 'LubanRpcInterface.FeatureOp',
          ipc: 'basicManipulationIpc',
        },
      }),
    );
    expect(wrongChannel.ok).toBe(false);
    expect(wrongChannel.code).toBe('history/direct-edit-channel-bypass');
    expect(wrongChannel.writes).toBe(0);

    const wrongIpc = model.append(
      featureRow('d', 'feat-d', [], {
        interfaceId: directInterface,
        kind: 'direct-edit',
        directEdit: {
          editKind: 'moveFace',
          channel: DIRECT_EDIT_CHANNEL,
          ipc: 'customIpc',
        },
      }),
    );
    expect(wrongIpc.ok).toBe(false);
    expect(wrongIpc.code).toBe('history/direct-edit-channel-bypass');

    const parametricWithDirect = model.append(
      featureRow('x', 'feat-x', [], {
        interfaceId: directInterface,
        kind: 'feature',
        directEdit: {
          editKind: 'moveFace',
          channel: DIRECT_EDIT_CHANNEL,
          ipc: 'basicManipulationIpc',
        },
      }),
    );
    expect(parametricWithDirect.ok).toBe(false);
    expect(parametricWithDirect.code).toBe('history/invalid-direct-edit');
  });

  it('invokes the optional EDE adapter for storage/notification only', () => {
    const ede = {
      store: vi.fn(),
      notify: vi.fn(),
      execute: vi.fn(),
    };
    const evaluator = makeEvaluator({ ede });
    const model = makeModel([standardDefinition], [featureRow('f', 'feat-f')]);

    const preview = evaluator.preview(model);
    expect(preview.ok).toBe(true);
    expect(ede.store).not.toHaveBeenCalled();
    expect(ede.notify).not.toHaveBeenCalled();
    expect(ede.execute).not.toHaveBeenCalled();

    const commit = evaluator.commit(model);
    expect(commit.ok).toBe(true);
    expect(commit.ede).toEqual({ stored: true, notified: true });
    expect(ede.store).toHaveBeenCalledTimes(1);
    expect(ede.notify).toHaveBeenCalledTimes(1);
    expect(ede.execute).not.toHaveBeenCalled();
    const manifest = ede.store.mock.calls[0][0] as Record<string, unknown>;
    expect(manifest.kind).toBe('artifact-manifest');
    expect(manifest.planDigest).toBe(commit.planDigest);
  });

  it('rejects a second executor identity and accepts only the canonical evaluator', () => {
    const evaluator = makeEvaluator();
    expect(evaluator.evaluatorId).toBe(FEATURE_EXECUTOR_EVALUATOR_ID);

    const second = evaluator.ingestExternalResult({
      evaluatorId: 'legacy-direct-executor@0',
    });
    expect(second.accepted).toBe(false);
    expect(second.code).toBe('executor/second-executor');

    const canonical = evaluator.ingestExternalResult({
      evaluatorId: FEATURE_EXECUTOR_EVALUATOR_ID,
    });
    expect(canonical.accepted).toBe(true);
    expect(canonical.code).toBeNull();
  });
});

// =============================================================================
// Determinism helpers
// =============================================================================

describe('determinism and state isolation', () => {
  it('produces identical plans for repeated builds and does not mutate frozen plan data', () => {
    const model = makeModel([standardDefinition], chainRows());
    const evaluator = makeEvaluator();
    const first = evaluator.preview(model);
    const second = evaluator.preview(model);
    expect(bodiesOf(first)).toEqual(bodiesOf(second));
    expect(first.planDigest).toBe(second.planDigest);
    expect(Object.isFrozen(first.plan)).toBe(true);
    expect(Object.isFrozen(first.plan?.rows)).toBe(true);
    expect(first.cacheReads).toEqual([]);
    expect(second.cacheReads).toEqual([]);
  });
});

// =============================================================================
// Clone safety for prototype-named keys
// =============================================================================

describe('clone safety for prototype-named keys', () => {
  it('keeps an own __proto__ params key when normalizing and snapshotting rows', () => {
    const rawInstance = JSON.parse(
      '{"featureId":"feature-1","interfaceId":"luban.extrude","version":{"paramsVersion":2,"definitionVersion":1},' +
        '"params":{"__proto__":{"polluted":true},"depth":1},"queries":{},"suppressed":false,' +
        '"name":"Extrude 1","historyPosition":1}',
    ) as never;
    const model = new OrderedHistoryModel({
      definitions: [],
      untrusted: true,
      rows: [{ rowId: 'row-1', instance: rawInstance, inputs: [] }],
    });

    const snapshot = model.rowsSnapshot()[0];
    expect(Object.prototype.hasOwnProperty.call(snapshot.instance.params, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(snapshot.instance.params)).toBe(Object.prototype);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});

// src/modules/part-studio/test/sketch-pattern-relation-v2-manage.test.ts
//
// P1-A v2 Pattern relation 编辑模式（default off）：持久参数 → gizmo 初始状态、
// OD-07 参数模式保留、count/second 增长的仅预览槽位、预览截断、单批次
// updateRelation 提交。无 store/无 RPC/无 DOM。

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditOpV2,
  type SketchEditRelationV1,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT,
  buildSketchV2PatternUpdateParameters,
  commitSketchV2PatternRelationUpdate,
  planSketchV2PatternRelationUpdate,
  sketchV2PatternEditInitialState,
  type SketchV2PatternGizmoState,
} from '../tools/sketch/sketch-pattern-relation-v2-logic.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const featureInstanceId = cid(2);
const planeId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;
const nextDesignHash = `sha256:${'b'.repeat(64)}`;

const axisId = cid(0x10);
const axisStartId = cid(0x11);
const axisEndId = cid(0x12);
const seedPointId = cid(0x20);
const seedPointVertexId = cid(0x21);
const centerPointId = cid(0x30);
const centerPointVertexId = cid(0x31);
const genLinear1Id = cid(0x40);
const genLinear1VertexId = cid(0x41);
const genLinear2Id = cid(0x42);
const genLinear2VertexId = cid(0x43);
const genCirc1Id = cid(0x50);
const genCirc1VertexId = cid(0x51);
const genCirc2Id = cid(0x52);
const genCirc2VertexId = cid(0x53);
const linearRelationId = cid(0x60);
const circularRelationId = cid(0x61);

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function planeRef(): unknown {
  return {
    refVersion: 2,
    kind: 'plane',
    scope: {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    },
    planeId,
  };
}

function vertex(
  id: string,
  ownerEntityId: string,
  x: number,
  y: number,
): Record<string, unknown> {
  return { id, ownerEntityId, role: 'point', nominal: { x, y }, nominalSource: 'user' };
}

function pointEntity(
  id: string,
  vertexId: string,
  x: number,
  y: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'point',
    class: 'normal',
    origin: 'user',
    vertexIds: [vertexId],
    geometry: { kind: 'point', position: { x, y } },
    ...overrides,
  };
}

function instanceRecord(
  relationId: string,
  index: number,
  state: 'active' | 'skipped' | 'tombstoned',
  seedEntityIds: readonly string[],
  entityIds: readonly string[],
  vertexIds: readonly string[],
): Record<string, unknown> {
  return {
    index,
    instanceKey: `${relationId}:${index}`,
    state,
    seedEntityIds,
    entityIds,
    vertexIds,
    constraintIds: [],
  };
}

function definitionPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      {
        id: axisId,
        kind: 'line',
        class: 'construction',
        origin: 'user',
        vertexIds: [axisStartId, axisEndId],
        geometry: { kind: 'line', start: { x: 0, y: -10 }, end: { x: 0, y: 10 } },
      },
      pointEntity(seedPointId, seedPointVertexId, 3, 4),
      pointEntity(centerPointId, centerPointVertexId, 0, 0),
      pointEntity(genLinear1Id, genLinear1VertexId, 3, 9, { origin: 'relation' }),
      pointEntity(genLinear2Id, genLinear2VertexId, 3, 14, { origin: 'relation' }),
      pointEntity(genCirc1Id, genCirc1VertexId, -4, 0, { origin: 'relation' }),
      pointEntity(genCirc2Id, genCirc2VertexId, 0, -4, { origin: 'relation' }),
    ],
    vertices: [
      { id: axisStartId, ownerEntityId: axisId, role: 'start', nominal: { x: 0, y: -10 }, nominalSource: 'user' },
      { id: axisEndId, ownerEntityId: axisId, role: 'end', nominal: { x: 0, y: 10 }, nominalSource: 'user' },
      vertex(seedPointVertexId, seedPointId, 3, 4),
      vertex(centerPointVertexId, centerPointId, 0, 0),
      vertex(genLinear1VertexId, genLinear1Id, 3, 9),
      vertex(genLinear2VertexId, genLinear2Id, 3, 14),
      vertex(genCirc1VertexId, genCirc1Id, -4, 0),
      vertex(genCirc2VertexId, genCirc2Id, 0, -4),
    ],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
    editRelations: [
      {
        id: linearRelationId,
        kind: 'linearPattern',
        seedEntityIds: [seedPointId],
        instances: [
          instanceRecord(linearRelationId, 1, 'active', [seedPointId], [genLinear1Id], [genLinear1VertexId]),
          instanceRecord(linearRelationId, 2, 'active', [seedPointId], [genLinear2Id], [genLinear2VertexId]),
        ],
        direction: { kind: 'line', entityId: axisId },
        distance: 5,
        count: 3,
        centered: false,
      },
      {
        id: circularRelationId,
        kind: 'circularPattern',
        seedEntityIds: [seedPointId],
        instances: [
          instanceRecord(circularRelationId, 1, 'active', [seedPointId], [genCirc1Id], [genCirc1VertexId]),
          instanceRecord(circularRelationId, 2, 'active', [seedPointId], [genCirc2Id], [genCirc2VertexId]),
        ],
        center: { kind: 'entity', entityId: centerPointId },
        angle: Math.PI,
        count: 3,
        equalSpacing: true,
        reverse: false,
      },
    ],
    ...overrides,
  };
}

function fixtureDesign(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: definitionPayload(),
  });
  if (parsed.kind !== 'v2') {
    throw new Error(`fixture must parse as a v2 design: ${JSON.stringify(parsed)}`);
  }
  return parsed;
}

function relationById(design: SketchDesignV2Read, relationId: string): SketchEditRelationV1 {
  const relation = design.definition.editRelations?.find(
    (candidate) => String(candidate.id) === relationId,
  );
  if (relation === undefined) throw new Error(`missing fixture relation ${relationId}`);
  return relation;
}

function initialState(design: SketchDesignV2Read, relationId: string) {
  const result = sketchV2PatternEditInitialState(design, relationById(design, relationId));
  if (!result.ok) throw new Error(`unexpected initial-state failure: ${result.issue.code}`);
  return result.state;
}

function gizmoState(
  design: SketchDesignV2Read,
  relationId: string,
  overrides: Partial<SketchV2PatternGizmoState> = {},
): SketchV2PatternGizmoState {
  const initial = initialState(design, relationId);
  return {
    kind: initial.kind === 'linearPattern' ? 'linear' : 'circular',
    seedEntityIds: initial.seedEntityIds,
    directionRad: initial.directionRad,
    distance: initial.distance,
    count: initial.count,
    secondDirectionRad: initial.secondDirectionRad,
    secondDistance: initial.secondDistance,
    secondCount: initial.secondCount,
    center: initial.center,
    angleRad: initial.angleRad,
    directionMode: initial.directionMode,
    ...(initial.secondDirectionMode === undefined
      ? {}
      : { secondDirectionMode: initial.secondDirectionMode }),
    ...(initial.centerMode === undefined ? {} : { centerMode: initial.centerMode }),
    equalSpacing: initial.equalSpacing,
    ...(initial.reverse === undefined ? {} : { reverse: initial.reverse }),
    ...(initial.centered === undefined ? {} : { centered: initial.centered }),
    ...overrides,
  };
}

describe('v2 pattern edit initial state (persisted → gizmo)', () => {
  it('linear: line direction mode, distance/count/second defaults preserved', () => {
    const design = fixtureDesign();
    const initial = initialState(design, linearRelationId);
    expect(initial).toMatchObject({
      kind: 'linearPattern',
      relationId: linearRelationId,
      seedEntityIds: [seedPointId],
      distance: 5,
      count: 3,
      secondCount: 1,
      centered: false,
      directionMode: { kind: 'line', entityId: axisId },
    });
    expect(initial.directionRad).toBeCloseTo(Math.PI / 2, 12);
  });

  it('circular: entity center mode + position, angle/equalSpacing/reverse preserved', () => {
    const design = fixtureDesign();
    const initial = initialState(design, circularRelationId);
    expect(initial).toMatchObject({
      kind: 'circularPattern',
      relationId: circularRelationId,
      seedEntityIds: [seedPointId],
      centerMode: { kind: 'entity', entityId: centerPointId },
      center: { x: 0, y: 0 },
      angleRad: Math.PI,
      count: 3,
      equalSpacing: true,
      reverse: false,
    });
  });

  it('unsupported/missing persisted references fail closed', () => {
    const design = fixtureDesign();
    const linear = relationById(design, linearRelationId);
    const broken = {
      ...linear,
      direction: { kind: 'line', entityId: cid(0xdead) },
    } as SketchEditRelationV1;
    const result = sketchV2PatternEditInitialState(design, broken);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issue.code).toBe('sketch/relation-seed-missing');
  });
});

describe('OD-07 parameter-mode preservation (no-op edit does not rewrite semantics)', () => {
  it('linear no-op keeps the persisted line direction and centered:false', () => {
    const design = fixtureDesign();
    const state = gizmoState(design, linearRelationId);
    const built = buildSketchV2PatternUpdateParameters(
      design,
      relationById(design, linearRelationId),
      state,
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.parameters).toEqual({
      kind: 'linearPattern',
      direction: { kind: 'line', entityId: axisId },
      distance: 5,
      count: 3,
      centered: false,
    });
  });

  it('linear direction handle edit downgrades line → angle', () => {
    const design = fixtureDesign();
    const state = gizmoState(design, linearRelationId, { directionRad: Math.PI / 3 });
    const built = buildSketchV2PatternUpdateParameters(
      design,
      relationById(design, linearRelationId),
      state,
      { directionEdited: true },
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.parameters).toMatchObject({
      kind: 'linearPattern',
      direction: { kind: 'angle', angleRad: Math.PI / 3 },
    });
  });

  it('circular no-op keeps entity center / equalSpacing:true / reverse:false', () => {
    const design = fixtureDesign();
    const state = gizmoState(design, circularRelationId);
    const built = buildSketchV2PatternUpdateParameters(
      design,
      relationById(design, circularRelationId),
      state,
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.parameters).toEqual({
      kind: 'circularPattern',
      center: { kind: 'entity', entityId: centerPointId },
      angle: Math.PI,
      count: 3,
      equalSpacing: true,
      reverse: false,
    });
  });

  it('circular center drag downgrades entity → nominal', () => {
    const design = fixtureDesign();
    const state = gizmoState(design, circularRelationId, { center: { x: 1, y: 2 } });
    const built = buildSketchV2PatternUpdateParameters(
      design,
      relationById(design, circularRelationId),
      state,
      { centerEdited: true },
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.parameters).toMatchObject({
      kind: 'circularPattern',
      center: { kind: 'nominal', point: { x: 1, y: 2 } },
    });
  });

  it('angle edit recomputes equalSpacing (partial angle → false) and keeps reverse', () => {
    const design = fixtureDesign();
    const state = gizmoState(design, circularRelationId, { angleRad: Math.PI / 2 });
    const built = buildSketchV2PatternUpdateParameters(
      design,
      relationById(design, circularRelationId),
      state,
      { angleEdited: true },
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.parameters).toMatchObject({
      kind: 'circularPattern',
      angle: Math.PI / 2,
      equalSpacing: false,
      reverse: false,
    });

    const full = buildSketchV2PatternUpdateParameters(
      design,
      relationById(design, circularRelationId),
      gizmoState(design, circularRelationId, { angleRad: Math.PI * 2 }),
      { angleEdited: true },
    );
    expect(full.ok).toBe(true);
    if (full.ok) expect(full.parameters).toMatchObject({ equalSpacing: true });
  });

  it('gizmo kind mismatch fails closed before any plan', () => {
    const design = fixtureDesign();
    const state = gizmoState(design, linearRelationId, { kind: 'circular' });
    const built = buildSketchV2PatternUpdateParameters(
      design,
      relationById(design, linearRelationId),
      state,
    );
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.issue.reason).toBe('kindMismatch');
  });
});

describe('v2 pattern update plan (shared expansion; preview-only missing slots)', () => {
  it('count growth synthesizes preview-only ledger slots (never in the op)', () => {
    const design = fixtureDesign();
    const planned = planSketchV2PatternRelationUpdate(
      design,
      linearRelationId,
      gizmoState(design, linearRelationId, { count: 5 }),
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) throw new Error(planned.issue.code);
    expect(planned.plan.updateRelation).toEqual({
      kind: 'updateRelation',
      relationId: linearRelationId,
      parameters: {
        kind: 'linearPattern',
        direction: { kind: 'line', entityId: axisId },
        distance: 5,
        count: 5,
        centered: false,
      },
    });
    expect(Object.prototype.hasOwnProperty.call(planned.plan.updateRelation, 'instances')).toBe(false);
    expect(planned.plan.expansion.instances.map((instance) => instance.index)).toEqual([1, 2, 3, 4]);
    const last = planned.plan.expansion.instances[3]!;
    expect(last.entities[0]?.geometry).toEqual({
      kind: 'point',
      position: { x: 3, y: 24 },
    });
    expect(planned.plan.previewInstanceCount).toBe(4);
    expect(planned.plan.previewTruncated).toBe(false);
    expect(planned.plan.suppressedRelationProducts.entityIds).toEqual([
      genLinear1Id,
      genLinear2Id,
    ]);
  });

  it('count shrink keeps out-of-grid records out of the preview', () => {
    const design = fixtureDesign();
    const planned = planSketchV2PatternRelationUpdate(
      design,
      linearRelationId,
      gizmoState(design, linearRelationId, { count: 2 }),
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.updateRelation.parameters).toMatchObject({ count: 2 });
    const inGrid = planned.plan.expansion.instances.filter(
      (instance) => instance.countInRange !== false,
    );
    expect(inGrid.map((instance) => instance.index)).toEqual([1]);
    expect(planned.plan.previewInstanceCount).toBe(1);
    expect(planned.plan.previewEntityIds).toHaveLength(1);
    // 越界 active 记录仍保留在账本/抑制集合中（count 恢复时同 ID 复活）。
    expect(planned.plan.suppressedRelationProducts.entityIds).toEqual([
      genLinear1Id,
      genLinear2Id,
    ]);
  });

  it('preview truncates at the first 10 in-grid instances with an explicit flag', () => {
    const design = fixtureDesign();
    const linear = relationById(design, linearRelationId);
    const previewLedger = Array.from({ length: 11 }, (_, offset) => {
      const index = offset + 1;
      return instanceRecord(linearRelationId, index, 'active', [seedPointId], [], []);
    });
    const truncatedRelation = {
      ...linear,
      count: 12,
      instances: previewLedger,
    } as unknown as SketchEditRelationV1;
    const relations = (design.definition.editRelations ?? []).map(
      (candidate) => (String(candidate.id) === linearRelationId ? truncatedRelation : candidate),
    );
    const truncatedDesign = {
      ...design,
      definition: { ...design.definition, editRelations: relations },
    } as SketchDesignV2Read;
    const planned = planSketchV2PatternRelationUpdate(
      truncatedDesign,
      linearRelationId,
      gizmoState(design, linearRelationId, { count: 12 }),
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.previewInstanceCount).toBe(11);
    expect(planned.plan.previewTruncated).toBe(true);
    expect(planned.plan.previewInstanceLimit).toBe(SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT);
    expect(planned.plan.previewEntityIds.length).toBe(SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT);
  });

  it('missing relation / kind mismatch fail closed with zero plan', () => {
    const design = fixtureDesign();
    const missing = planSketchV2PatternRelationUpdate(
      design,
      cid(0xdead),
      gizmoState(design, linearRelationId),
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok)
      expect(missing.issue.code).toBe('web-sketch-v2-relations/relation-not-found');

    const mismatch = planSketchV2PatternRelationUpdate(
      design,
      linearRelationId,
      gizmoState(design, linearRelationId, { kind: 'circular' }),
    );
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok)
      expect(mismatch.issue.code).toBe('web-sketch-v2-relations/relation-not-found');
  });
});

describe('v2 pattern update commit (one applyV2Edit / one updateRelation)', () => {
  it('commits exactly one updateRelation op and does not depend on idMap', async () => {
    const design = fixtureDesign();
    const planned = planSketchV2PatternRelationUpdate(
      design,
      linearRelationId,
      gizmoState(design, linearRelationId, { count: 5 }),
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;

    const calls: SketchEditOpV2[][] = [];
    const system = {
      applyV2Edit: async (
        input: (builder: SketchEditBatchBuilder) => void,
      ): Promise<SketchV2EditOutcome> => {
        const builder = createSketchEditBatch(design);
        input(builder);
        const request = builder.build();
        calls.push([...request.ops]);
        return {
          ok: true,
          sketchId: design.sketchId,
          sketchRevision: 4,
          designHash: nextDesignHash,
          journalSeq: 42,
          idMap: [],
          mergedIdMap: new Map(),
        };
      },
    };
    const outcome = await commitSketchV2PatternRelationUpdate(system, planned.plan);
    expect(outcome.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(1);
    expect(calls[0]![0]).toMatchObject({
      kind: 'updateRelation',
      relationId: linearRelationId,
      parameters: { kind: 'linearPattern', count: 5 },
    });
    expect(calls[0]!.some((op) =>
      op.kind === 'createEntity' || op.kind === 'updateEntity' || op.kind === 'deleteEntity',
    )).toBe(false);
  });

  it('backend failure / missing system are passed through (no v1 fallback)', async () => {
    const design = fixtureDesign();
    const planned = planSketchV2PatternRelationUpdate(
      design,
      circularRelationId,
      gizmoState(design, circularRelationId, { count: 4 }),
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;

    const failed = await commitSketchV2PatternRelationUpdate({
      applyV2Edit: async () => ({
        ok: false,
        code: 'sketch/relation-disabled',
        error: 'sketch relations are disabled on this backend',
        path: 'ops[0]',
      }),
    }, planned.plan);
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.code).toBe('sketch/relation-disabled');

    const missing = await commitSketchV2PatternRelationUpdate(undefined, planned.plan);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('web-sketch-v2-relations/system-unavailable');
  });
});

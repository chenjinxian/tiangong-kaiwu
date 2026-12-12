// src/modules/part-studio/test/sketch-mirror-relation-v2.test.ts
//
// P1-A v2 Mirror relation web slice (Draft ADR 2026-12-10; default off,
// VITE_SKETCH_V2_RELATIONS):
// - off / legacy dispatch is byte-for-byte the existing v1 path (the v1
//   independent-copy logic and its tests are untouched);
// - enforce + active v2 design builds exactly ONE `createRelation` op with
//   canonical seed IDs + same-sketch mirror line, commits through ONE
//   `applyV2Edit` batch (one undo group), and consumes `idMap.kind:"relation"`;
// - preview is the shared pure `expandSketchRelationPlan` projection
//   (`preview:` display-only IDs), zero write / zero RPC / no input mutation;
// - failure matrix (missing/nested/external/degenerate/on-axis/unsupported/
//   limit) surfaces stable shared `sketch/*` codes + paths with no plan;
// - backend relation gate off (`sketch/relation-disabled`) is surfaced
//   unchanged; no v1 fallback and no legacy applyUpdate call.
//
// jsdom-only evidence: no real stack, no RPC handler, no backend, no CCB.

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditOpV2,
} from '@luban-cad/shared';
import {
  commitSketchV2Edit,
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  commitSketchV2MirrorRelation,
  isSketchMirrorAxisEntity,
  isSketchMirrorSeedEntity,
  planSketchV2MirrorRelation,
  resolveSketchMirrorRelationDispatch,
  resolveSketchV2RelationsMode,
  sketchMirrorRelationIdFromOutcome,
  SKETCH_MIRROR_RELATION_DRAFT_KEY,
} from '../tools/sketch/sketch-mirror-relation-v2-logic.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const featureInstanceId = cid(2);
const planeId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;
const nextDesignHash = `sha256:${'b'.repeat(64)}`;

const axisId = cid(0x10);
const axisStartId = cid(0x11);
const axisEndId = cid(0x12);

const seedLineId = cid(0x20);
const seedLineStartId = cid(0x21);
const seedLineEndId = cid(0x22);

const seedPointId = cid(0x30);
const seedPointVertexId = cid(0x31);

const seedCircleId = cid(0x40);
const seedCircleCenterId = cid(0x41);

const seedArcId = cid(0x50);
const seedArcCenterId = cid(0x51);
const seedArcStartId = cid(0x52);
const seedArcEndId = cid(0x53);

const relationId = cid(0x60);
const seedConstraintId = cid(0x81);

const generatedLineId = cid(0x70);
const generatedLineStartId = cid(0x71);
const generatedLineEndId = cid(0x72);

const ellipseId = cid(0x90);
const degenerateAxisId = cid(0xa0);
const degenerateAxisStartId = cid(0xa1);
const degenerateAxisEndId = cid(0xa2);
const axisPointId = cid(0xb0);
const axisPointVertexId = cid(0xb1);
const externalRefId = cid(0x0b);
const externalPlaneId = cid(0x0a);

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
  role: string,
  x: number,
  y: number,
): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal: { x, y }, nominalSource: 'user' };
}

function lineEntity(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: { x: number; y: number },
  end: { x: number; y: number },
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
    ...overrides,
  };
}

function seedEntities(): Record<string, unknown>[] {
  return [
    lineEntity(
      axisId,
      axisStartId,
      axisEndId,
      { x: 0, y: -10 },
      { x: 0, y: 10 },
      { class: 'construction' },
    ),
    lineEntity(
      seedLineId,
      seedLineStartId,
      seedLineEndId,
      { x: 5, y: 0 },
      { x: 5, y: 10 },
    ),
    {
      id: seedPointId,
      kind: 'point',
      class: 'normal',
      origin: 'user',
      vertexIds: [seedPointVertexId],
      geometry: { kind: 'point', position: { x: 3, y: 4 } },
    },
    {
      id: seedCircleId,
      kind: 'circle',
      class: 'normal',
      origin: 'user',
      vertexIds: [seedCircleCenterId],
      geometry: { kind: 'circle', center: { x: 10, y: 0 }, radius: 5 },
    },
    {
      id: seedArcId,
      kind: 'arc',
      class: 'normal',
      origin: 'user',
      vertexIds: [seedArcCenterId, seedArcStartId, seedArcEndId],
      geometry: {
        kind: 'arc',
        center: { x: 10, y: 0 },
        radius: 5,
        startAngle: 0,
        endAngle: Math.PI / 2,
      },
    },
  ];
}

function seedVertices(): Record<string, unknown>[] {
  return [
    vertex(axisStartId, axisId, 'start', 0, -10),
    vertex(axisEndId, axisId, 'end', 0, 10),
    vertex(seedLineStartId, seedLineId, 'start', 5, 0),
    vertex(seedLineEndId, seedLineId, 'end', 5, 10),
    vertex(seedPointVertexId, seedPointId, 'point', 3, 4),
    vertex(seedCircleCenterId, seedCircleId, 'center', 10, 0),
    vertex(seedArcCenterId, seedArcId, 'center', 10, 0),
    vertex(seedArcStartId, seedArcId, 'start', 15, 0),
    vertex(seedArcEndId, seedArcId, 'end', 10, 5),
  ];
}

function dimensionConstraint(): Record<string, unknown> {
  return {
    id: seedConstraintId,
    kind: 'dimension',
    bindings: [
      {
        ref: { kind: 'vertex', entityId: seedLineId, vertexId: seedLineStartId, role: 'start' },
        role: 'from',
      },
      {
        ref: { kind: 'vertex', entityId: seedLineId, vertexId: seedLineEndId, role: 'end' },
        role: 'to',
      },
    ],
    dimension: {
      subfamily: 'horizontal',
      driving: true,
      nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
    },
    origin: 'user',
  };
}

function definitionPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: seedEntities(),
    vertices: seedVertices(),
    constraints: [dimensionConstraint()],
    externalRefs: [],
    origin: { featureInstanceId },
    ...overrides,
  };
}

function parseDesign(definition: Record<string, unknown>): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition,
  });
  if (parsed.kind !== 'v2') {
    throw new Error(`fixture must parse as a v2 design: ${JSON.stringify(parsed)}`);
  }
  return parsed;
}

function fixtureDesign(): SketchDesignV2Read {
  return parseDesign(definitionPayload());
}

function findEntity(
  design: SketchDesignV2Read,
  entityId: string,
): SketchDesignV2Read['definition']['entities'][number] {
  const entity = design.definition.entities.find((candidate) => String(candidate.id) === entityId);
  if (entity === undefined) throw new Error(`missing fixture entity ${entityId}`);
  return entity;
}

function expectPlanFailure(
  result: ReturnType<typeof planSketchV2MirrorRelation>,
  code: string,
  path: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.issue.code).toBe(code);
  expect(result.issue.path).toBe(path);
}

describe('VITE_SKETCH_V2_RELATIONS flag / dispatch', () => {
  it('不带参数 → enforce（固定产品路线）；空串/非法值 fail-closed 到 off（显式测试参数）', () => {
    expect(resolveSketchV2RelationsMode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2RelationsMode(undefined)).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2RelationsMode('')).toEqual({ mode: 'off' });
    expect(resolveSketchV2RelationsMode('  ')).toEqual({ mode: 'off' });
    const invalid = resolveSketchV2RelationsMode('banana');
    expect(invalid.mode).toBe('off');
    expect(invalid.issue).toEqual({
      code: 'web-sketch-v2-relations/invalid-mode',
      path: 'VITE_SKETCH_V2_RELATIONS',
      message: expect.stringContaining('banana'),
    });
  });

  it('off|enforce（trim/大小写不敏感）', () => {
    expect(resolveSketchV2RelationsMode('off').mode).toBe('off');
    expect(resolveSketchV2RelationsMode(' ENFORCE ').mode).toBe('enforce');
  });

  it('off 时即使运行时是 v2 也回到既有 v1 路径；enforce 沿用既有 v2 运行时判定', () => {
    expect(resolveSketchMirrorRelationDispatch('off', 'v2')).toBe('legacy');
    expect(resolveSketchMirrorRelationDispatch('off', 'legacy')).toBe('legacy');
    expect(resolveSketchMirrorRelationDispatch('enforce', 'legacy')).toBe('legacy');
    expect(resolveSketchMirrorRelationDispatch('enforce', 'blocked')).toBe('blocked');
    expect(resolveSketchMirrorRelationDispatch('enforce', 'v2')).toBe('v2');
  });
});

describe('v2 Mirror relation plan：createRelation 载荷', () => {
  it('canonical seed 顺序（设计定义序）+ mirror sketchLine 参数 + 固定 draftKey', () => {
    const design = fixtureDesign();
    const planned = planSketchV2MirrorRelation(design, {
      // 拾取顺序与设计顺序相反
      seedEntityIds: [seedPointId, seedLineId],
      mirrorLineEntityId: axisId,
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.createRelation).toEqual({
      kind: 'createRelation',
      draftKey: SKETCH_MIRROR_RELATION_DRAFT_KEY,
      relationKind: 'mirror',
      seedEntityIds: [seedLineId, seedPointId],
      parameters: {
        kind: 'mirror',
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
      },
    });
  });

  it('shared expansion：line/point/circle/arc 反射几何与内部约束复制', () => {
    const design = fixtureDesign();
    const planned = planSketchV2MirrorRelation(design, {
      seedEntityIds: [seedArcId, seedCircleId, seedPointId, seedLineId],
      mirrorLineEntityId: axisId,
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.expansion.instances).toHaveLength(1);
    const instance = planned.plan.expansion.instances[0]!;
    expect(instance.state).toBe('active');
    expect(instance.seedEntityIds).toEqual([
      seedLineId,
      seedPointId,
      seedCircleId,
      seedArcId,
    ]);

    const bySeed = new Map(instance.entities.map((entity) => [String(entity.seedEntityId), entity]));
    expect(bySeed.get(seedLineId)?.geometry).toEqual({
      kind: 'line',
      start: { x: -5, y: 0 },
      end: { x: -5, y: 10 },
    });
    expect(bySeed.get(seedPointId)?.geometry).toEqual({
      kind: 'point',
      position: { x: -3, y: 4 },
    });
    expect(bySeed.get(seedCircleId)?.geometry).toEqual({
      kind: 'circle',
      center: { x: -10, y: 0 },
      radius: 5,
    });
    expect(bySeed.get(seedArcId)?.geometry).toEqual({
      kind: 'arc',
      center: { x: -10, y: 0 },
      radius: 5,
      startAngle: Math.PI,
      endAngle: Math.PI / 2,
    });

    // 仅 seed 集内部尺寸复制为 origin:constructor + 重映射 bindings。
    expect(instance.constraints).toHaveLength(1);
    const copied = instance.constraints[0]!;
    expect(copied.seedConstraintId).toBe(seedConstraintId);
    expect(copied.origin).toBe('constructor');
    expect(copied.groupId).toBe(instance.instanceKey);
    expect(copied.bindings.every((binding) => binding.ref.kind === 'vertex')).toBe(true);
  });

  it('预览设计投影只含 preview: 占位 ID；原设计零突变（零写/零 RPC）', () => {
    const design = fixtureDesign();
    const before = JSON.stringify(design.definition);
    const planned = planSketchV2MirrorRelation(design, {
      seedEntityIds: [seedLineId, seedCircleId],
      mirrorLineEntityId: axisId,
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(JSON.stringify(design.definition)).toBe(before);
    expect(planned.plan.previewEntityIds).toHaveLength(2);
    for (const previewId of planned.plan.previewEntityIds) {
      expect(previewId.startsWith('preview:')).toBe(true);
    }
    const previewIds = new Set(planned.plan.previewEntityIds);
    const previewEntities = planned.plan.previewDesign.definition.entities.filter((entity) =>
      previewIds.has(String(entity.id)));
    expect(previewEntities).toHaveLength(2);
    expect(previewEntities.map((entity) => entity.kind).sort()).toEqual(['circle', 'line']);
    // 原实体仍在投影里，且没有写入 editRelations。
    expect(planned.plan.previewDesign.definition.entities).toHaveLength(
      design.definition.entities.length + 2,
    );
    expect(planned.plan.previewDesign.definition.editRelations).toBeUndefined();
  });
});

describe('v2 Mirror relation commit：单批次 / 一次 undo / idMap relation', () => {
  it('一次 applyV2Edit 只含一条 createRelation op；无独立副本 op；消费 idMap.kind:"relation"', async () => {
    const design = fixtureDesign();
    const planned = planSketchV2MirrorRelation(design, {
      seedEntityIds: [seedLineId, seedPointId],
      mirrorLineEntityId: axisId,
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;

    const requests: SketchEditOpV2[][] = [];
    let applyV2EditCalls = 0;
    let v1ApplyUpdateCalls = 0;
    const system = {
      applyV2Edit: async (
        input: (builder: SketchEditBatchBuilder) => void,
      ): Promise<SketchV2EditOutcome> => {
        applyV2EditCalls++;
        const builder = createSketchEditBatch(design);
        input(builder);
        const request = builder.build();
        requests.push([...request.ops]);
        return commitSketchV2Edit({
          mode: 'enforce',
          design,
          request,
          send: async () => ({
            ok: true,
            sketchId: design.sketchId,
            sketchRevision: 4,
            designHash: nextDesignHash,
            journalSeq: 42,
            idMap: [{
              draftKey: SKETCH_MIRROR_RELATION_DRAFT_KEY,
              stableId: relationId,
              kind: 'relation',
            }],
          }),
        });
      },
      // 结构外的 v1 通道：本切片绝不调用。
      applyUpdate: async (): Promise<{ ok: true }> => {
        v1ApplyUpdateCalls++;
        return { ok: true };
      },
    };

    const outcome = await commitSketchV2MirrorRelation(system, planned.plan);
    expect(outcome.ok).toBe(true);
    expect(applyV2EditCalls).toBe(1);
    expect(v1ApplyUpdateCalls).toBe(0);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toHaveLength(1);

    const op = requests[0]![0]!;
    expect(op.kind).toBe('createRelation');
    expect(op).toMatchObject({
      kind: 'createRelation',
      draftKey: SKETCH_MIRROR_RELATION_DRAFT_KEY,
      relationKind: 'mirror',
      seedEntityIds: [seedLineId, seedPointId],
      parameters: {
        kind: 'mirror',
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
      },
    });
    // 不产生独立几何副本/约束 op。
    expect(requests[0]!.some((candidate) =>
      candidate.kind === 'createEntity'
      || candidate.kind === 'updateEntity'
      || candidate.kind === 'createConstraint')).toBe(false);

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.mergedIdMap.get(SKETCH_MIRROR_RELATION_DRAFT_KEY)).toEqual({
      draftKey: SKETCH_MIRROR_RELATION_DRAFT_KEY,
      stableId: relationId,
      kind: 'relation',
    });
    expect(sketchMirrorRelationIdFromOutcome(outcome)).toBe(relationId);
  });

  it('后端 relation gate off（sketch/relation-disabled）稳定透出、零写、无 v1 回退', async () => {
    const design = fixtureDesign();
    const planned = planSketchV2MirrorRelation(design, {
      seedEntityIds: [seedLineId],
      mirrorLineEntityId: axisId,
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;

    let applyV2EditCalls = 0;
    let v1ApplyUpdateCalls = 0;
    const system = {
      applyV2Edit: async (
        input: (builder: SketchEditBatchBuilder) => void,
      ): Promise<SketchV2EditOutcome> => {
        applyV2EditCalls++;
        const builder = createSketchEditBatch(design);
        input(builder);
        const request = builder.build();
        return commitSketchV2Edit({
          mode: 'enforce',
          design,
          request,
          send: async () => ({
            ok: false,
            code: 'sketch/relation-disabled',
            error: 'sketch relations are disabled on this backend',
            opId: request.ops[0]!.opId,
            path: 'ops[0]',
          }),
        });
      },
      applyUpdate: async (): Promise<{ ok: true }> => {
        v1ApplyUpdateCalls++;
        return { ok: true };
      },
    };

    const outcome = await commitSketchV2MirrorRelation(system, planned.plan);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('sketch/relation-disabled');
    expect(outcome.path).toBe('ops[0]');
    expect(outcome.diagnostics).toBeUndefined();
    expect(applyV2EditCalls).toBe(1);
    expect(v1ApplyUpdateCalls).toBe(0);
    expect(sketchMirrorRelationIdFromOutcome(outcome)).toBeUndefined();
  });

  it('sketch system 未就绪：稳定 web 码，零发送/零 v1 调用', async () => {
    const design = fixtureDesign();
    const planned = planSketchV2MirrorRelation(design, {
      seedEntityIds: [seedLineId],
      mirrorLineEntityId: axisId,
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const outcome = await commitSketchV2MirrorRelation(undefined, planned.plan);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('web-sketch-v2-relations/system-unavailable');
    expect(sketchMirrorRelationIdFromOutcome(outcome)).toBeUndefined();
  });
});

describe('v2 Mirror relation failure matrix（稳定 code/path、零写）', () => {
  it('空 seed / 缺 seed / 重复 seed', () => {
    const design = fixtureDesign();
    expectPlanFailure(
      planSketchV2MirrorRelation(design, { seedEntityIds: [], mirrorLineEntityId: axisId }),
      'sketch/relation-invalid',
      'createRelation.seedEntityIds',
    );
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [cid(0x999)],
        mirrorLineEntityId: axisId,
      }),
      'sketch/relation-seed-missing',
      'editRelations.seedEntityIds',
    );
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [seedLineId, seedLineId],
        mirrorLineEntityId: axisId,
      }),
      'sketch/relation-invalid',
      'editRelations.seedEntityIds',
    );
  });

  it('unsupported seed kind（ellipse）', () => {
    const design = parseDesign(definitionPayload({
      entities: [
        ...seedEntities(),
        {
          id: ellipseId,
          kind: 'ellipse',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: {
            kind: 'ellipse',
            center: { x: 4, y: 4 },
            majorRadius: 3,
            minorRadius: 2,
            rotation: 0,
          },
        },
      ],
    }));
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [ellipseId],
        mirrorLineEntityId: axisId,
      }),
      'sketch/relation-seed-unsupported',
      'editRelations.seedEntityIds',
    );
  });

  it('nested relation-owned seed（relation-cycle）', () => {
    const design = parseDesign(definitionPayload({
      entities: [
        lineEntity(axisId, axisStartId, axisEndId, { x: 0, y: -10 }, { x: 0, y: 10 }, { class: 'construction' }),
        lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
        lineEntity(generatedLineId, generatedLineStartId, generatedLineEndId, { x: -5, y: 0 }, { x: -5, y: 10 }, { origin: 'relation' }),
      ],
      vertices: [
        vertex(axisStartId, axisId, 'start', 0, -10),
        vertex(axisEndId, axisId, 'end', 0, 10),
        vertex(seedLineStartId, seedLineId, 'start', 5, 0),
        vertex(seedLineEndId, seedLineId, 'end', 5, 10),
        vertex(generatedLineStartId, generatedLineId, 'start', -5, 0),
        vertex(generatedLineEndId, generatedLineId, 'end', -5, 10),
      ],
      constraints: [],
      editRelations: [{
        id: relationId,
        kind: 'mirror',
        seedEntityIds: [seedLineId],
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
        instances: [{
          index: 0,
          instanceKey: `${relationId}:0`,
          state: 'active',
          seedEntityIds: [seedLineId],
          entityIds: [generatedLineId],
          vertexIds: [generatedLineStartId, generatedLineEndId],
          constraintIds: [],
        }],
      }],
    }));
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [generatedLineId],
        mirrorLineEntityId: axisId,
      }),
      'sketch/relation-cycle',
      'editRelations.seedEntityIds',
    );
  });

  it('external mirror line（projected）稳定拒收', () => {
    const design = parseDesign(definitionPayload({
      entities: [
        lineEntity(axisId, axisStartId, axisEndId, { x: 0, y: -10 }, { x: 0, y: 10 }, {
          origin: 'projected',
          externalRefId,
        }),
        ...seedEntities().slice(1),
      ],
      externalRefs: [{
        id: externalRefId,
        derivation: 'project',
        source: {
          refVersion: 2,
          kind: 'plane',
          scope: {
            documentRef: { documentToken: 'doc-token-1' },
            workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
            versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
            configContext: { mode: 'default' },
          },
          planeId: externalPlaneId,
        },
        sourceRevision: 3,
        sourceConfig: { mode: 'default' },
        resolutionState: 'resolved',
        entityToSource: [],
      }],
    }));
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [seedLineId],
        mirrorLineEntityId: axisId,
      }),
      'sketch/relation-seed-unsupported',
      'editRelations.mirrorLine.entityId',
    );
  });

  it('退化轴 / 轴在 seed / 轴非 line', () => {
    const design = parseDesign(definitionPayload({
      entities: [
        ...seedEntities(),
        lineEntity(
          degenerateAxisId,
          degenerateAxisStartId,
          degenerateAxisEndId,
          { x: 0, y: 0 },
          { x: 0, y: 0 },
          { class: 'construction' },
        ),
        {
          id: axisPointId,
          kind: 'point',
          class: 'normal',
          origin: 'user',
          vertexIds: [axisPointVertexId],
          geometry: { kind: 'point', position: { x: 0, y: 0 } },
        },
      ],
      vertices: [
        ...seedVertices(),
        vertex(degenerateAxisStartId, degenerateAxisId, 'start', 0, 0),
        vertex(degenerateAxisEndId, degenerateAxisId, 'end', 0, 0),
        vertex(axisPointVertexId, axisPointId, 'point', 0, 0),
      ],
    }));
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [seedLineId],
        mirrorLineEntityId: degenerateAxisId,
      }),
      'sketch/relation-invalid',
      'editRelations.mirrorLine.entityId',
    );
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [axisPointId],
        mirrorLineEntityId: axisId,
      }),
      'sketch/relation-invalid',
      'editRelations.seedEntityIds',
    );
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [seedLineId],
        mirrorLineEntityId: seedCircleId,
      }),
      'sketch/relation-invalid',
      'editRelations.mirrorLine.entityId',
    );
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [seedLineId],
        mirrorLineEntityId: seedLineId,
      }),
      'sketch/relation-invalid',
      'editRelations.mirrorLine.entityId',
    );
  });

  it('seed 超限（> shared SKETCH_RELATION_MAX_REFERENCED_SEEDS）', () => {
    const design = fixtureDesign();
    const seeds = [
      seedLineId,
      ...Array.from({ length: 256 }, (_, index) => cid(0x1000 + index)),
    ];
    expectPlanFailure(
      planSketchV2MirrorRelation(design, { seedEntityIds: seeds, mirrorLineEntityId: axisId }),
      'sketch/relation-limit',
      'createRelation.seedEntityIds',
    );
  });

  it('非 canonical seed/axis ID 稳定拒收（不铸造/不修补）', () => {
    const design = fixtureDesign();
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: ['not-an-lbid'],
        mirrorLineEntityId: axisId,
      }),
      'sketch/invalid-value',
      'createRelation.seedEntityIds[0]',
    );
    expectPlanFailure(
      planSketchV2MirrorRelation(design, {
        seedEntityIds: [seedLineId],
        mirrorLineEntityId: 'not-an-lbid',
      }),
      'sketch/invalid-value',
      'createRelation.parameters.mirrorLine.entityId',
    );
  });
});

describe('v2 Mirror seed/axis classification 与 shared 白名单一致', () => {
  it('seed 白名单：line/point/circle/arc；annotation/external/relation-owned 拒绝', () => {
    const design = fixtureDesign();
    for (const id of [seedLineId, seedPointId, seedCircleId, seedArcId]) {
      expect(isSketchMirrorSeedEntity(findEntity(design, id))).toBe(true);
    }
    expect(isSketchMirrorSeedEntity({
      ...findEntity(design, seedLineId),
      class: 'annotation',
    })).toBe(false);
    expect(isSketchMirrorSeedEntity({
      ...findEntity(design, seedLineId),
      origin: 'projected',
    })).toBe(false);
    expect(isSketchMirrorSeedEntity({
      ...findEntity(design, seedLineId),
      origin: 'relation',
    })).toBe(false);
    expect(isSketchMirrorAxisEntity(findEntity(design, axisId))).toBe(true);
    expect(isSketchMirrorAxisEntity(findEntity(design, seedCircleId))).toBe(false);
    expect(isSketchMirrorAxisEntity({
      ...findEntity(design, axisId),
      origin: 'relation',
    })).toBe(false);
  });
});

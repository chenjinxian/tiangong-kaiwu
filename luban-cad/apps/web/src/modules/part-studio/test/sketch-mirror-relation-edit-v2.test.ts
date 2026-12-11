// src/modules/part-studio/test/sketch-mirror-relation-edit-v2.test.ts
//
// P1-A `Edit mirror`（OD-06，default off）：持久 mirror relation 的仅换轴编辑。
// - 持久 relation 解析（存在 / kind / 同草图 line / 非 seed / 非 external /
//   非 relation-owned / 非退化）与稳定失败码；
// - shared `expandSketchRelationPlan` 预览（新轴、seed 固定、`preview:` 仅显示）；
// - 一次 `applyV2Edit` 恰一条 `updateRelation`（无独立几何 op、无 v1 回退）；
// - 零写/输入不变、服务端失败原样透出。
//
// jsdom/pure-logic only：无真实栈、无后端、无 CCB。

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
  commitSketchV2MirrorRelationUpdate,
  planSketchV2MirrorRelationUpdate,
  resolveSketchV2MirrorEditRelation,
  type SketchMirrorRelationUpdatePlan,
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
const newAxisId = cid(0x13);
const newAxisStartId = cid(0x14);
const newAxisEndId = cid(0x15);
const degenerateAxisId = cid(0x16);
const degenerateAxisStartId = cid(0x17);
const degenerateAxisEndId = cid(0x18);
const axisPointId = cid(0x19);
const axisPointVertexId = cid(0x1a);

const seedLineId = cid(0x20);
const seedLineStartId = cid(0x21);
const seedLineEndId = cid(0x22);

const generatedLineId = cid(0x30);
const generatedLineStartId = cid(0x31);
const generatedLineEndId = cid(0x32);

const relationId = cid(0x40);
const patternRelationId = cid(0x50);
const patternGeneratedLineId = cid(0x51);
const patternGeneratedLineStartId = cid(0x52);
const patternGeneratedLineEndId = cid(0x53);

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

function mirrorInstance(): Record<string, unknown> {
  return {
    index: 0,
    instanceKey: `${relationId}:0`,
    state: 'active',
    seedEntityIds: [seedLineId],
    entityIds: [generatedLineId],
    vertexIds: [generatedLineStartId, generatedLineEndId],
    constraintIds: [],
  };
}

/** 持久 mirror relation 夹具：轴 x=0；seed 线 x=5；生成线 x=-5（origin relation）。 */
function definitionPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      lineEntity(
        axisId,
        axisStartId,
        axisEndId,
        { x: 0, y: -10 },
        { x: 0, y: 10 },
        { class: 'construction' },
      ),
      lineEntity(
        newAxisId,
        newAxisStartId,
        newAxisEndId,
        { x: 8, y: -10 },
        { x: 8, y: 10 },
        { class: 'construction' },
      ),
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
        geometry: { kind: 'point', position: { x: 2, y: 2 } },
      },
      lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
      lineEntity(
        generatedLineId,
        generatedLineStartId,
        generatedLineEndId,
        { x: -5, y: 0 },
        { x: -5, y: 10 },
        { origin: 'relation' },
      ),
    ],
    vertices: [
      vertex(axisStartId, axisId, 'start', 0, -10),
      vertex(axisEndId, axisId, 'end', 0, 10),
      vertex(newAxisStartId, newAxisId, 'start', 8, -10),
      vertex(newAxisEndId, newAxisId, 'end', 8, 10),
      vertex(degenerateAxisStartId, degenerateAxisId, 'start', 0, 0),
      vertex(degenerateAxisEndId, degenerateAxisId, 'end', 0, 0),
      vertex(axisPointVertexId, axisPointId, 'point', 2, 2),
      vertex(seedLineStartId, seedLineId, 'start', 5, 0),
      vertex(seedLineEndId, seedLineId, 'end', 5, 10),
      vertex(generatedLineStartId, generatedLineId, 'start', -5, 0),
      vertex(generatedLineEndId, generatedLineId, 'end', -5, 10),
    ],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
    editRelations: [
      {
        id: relationId,
        kind: 'mirror',
        seedEntityIds: [seedLineId],
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
        instances: [mirrorInstance()],
      },
    ],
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

/** 同夹具的 linear pattern relation（用于编辑入口 kind 判别）。 */
function patternOnlyDesign(): SketchDesignV2Read {
  return parseDesign({
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
      lineEntity(
        patternGeneratedLineId,
        patternGeneratedLineStartId,
        patternGeneratedLineEndId,
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { origin: 'relation' },
      ),
    ],
    vertices: [
      vertex(seedLineStartId, seedLineId, 'start', 5, 0),
      vertex(seedLineEndId, seedLineId, 'end', 5, 10),
      vertex(patternGeneratedLineStartId, patternGeneratedLineId, 'start', 10, 0),
      vertex(patternGeneratedLineEndId, patternGeneratedLineId, 'end', 10, 10),
    ],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
    editRelations: [
      {
        id: patternRelationId,
        kind: 'linearPattern',
        seedEntityIds: [seedLineId],
        direction: { kind: 'angle', angleRad: 0 },
        distance: 5,
        count: 2,
        instances: [{
          index: 1,
          instanceKey: `${patternRelationId}:1`,
          state: 'active',
          seedEntityIds: [seedLineId],
          entityIds: [patternGeneratedLineId],
          vertexIds: [patternGeneratedLineStartId, patternGeneratedLineEndId],
          constraintIds: [],
        }],
      },
    ],
  });
}

function expectPlanFailure(
  result: ReturnType<typeof planSketchV2MirrorRelationUpdate>,
  code: string,
  path: string,
  reason?: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.issue.code).toBe(code);
  expect(result.issue.path).toBe(path);
  if (reason !== undefined) expect(result.issue.reason).toBe(reason);
}

interface FakeWriteSystem {
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  /** 结构外的 v1 通道：本切片绝不调用。 */
  applyUpdate(): Promise<{ ok: true }>;
}

function fakeWriteSystem(design: SketchDesignV2Read): {
  readonly system: FakeWriteSystem;
  readonly requests: SketchEditOpV2[][];
  readonly applyV2EditCalls: () => number;
  readonly v1Calls: () => number;
} {
  const requests: SketchEditOpV2[][] = [];
  let applyV2EditCalls = 0;
  let v1Calls = 0;
  const system: FakeWriteSystem = {
    applyV2Edit: async (input) => {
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
          sketchRevision: design.sketchRevision + 1,
          designHash: nextDesignHash,
          journalSeq: design.journalSeq + 1,
          idMap: [],
        }),
      });
    },
    applyUpdate: async (): Promise<{ ok: true }> => {
      v1Calls++;
      return { ok: true };
    },
  };
  return {
    system,
    requests,
    applyV2EditCalls: () => applyV2EditCalls,
    v1Calls: () => v1Calls,
  };
}

describe('resolveSketchV2MirrorEditRelation（持久关系复验）', () => {
  it('mirror：返回持久轴 + seed 集（canonical）', () => {
    const design = fixtureDesign();
    const resolved = resolveSketchV2MirrorEditRelation(design, relationId);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.mirrorLineEntityId).toBe(axisId);
    expect(resolved.seedEntityIds).toEqual([seedLineId]);
    expect(String(resolved.relation.id)).toBe(relationId);
    expect(resolved.relation.mirrorLine).toEqual({ kind: 'sketchLine', entityId: axisId });
  });

  it('relation 缺失 / 非 canonical / kind 不是 mirror → 稳定码零计划', () => {
    const design = fixtureDesign();
    const missing = resolveSketchV2MirrorEditRelation(design, cid(0x999));
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.issue.code).toBe('web-sketch-v2-relations/relation-not-found');
      expect(missing.issue.path).toBe('editRelations');
    }
    const nonCanonical = resolveSketchV2MirrorEditRelation(design, 'not-an-lbid');
    expect(nonCanonical.ok).toBe(false);
    if (!nonCanonical.ok) {
      expect(nonCanonical.issue.code).toBe('sketch/invalid-value');
      expect(nonCanonical.issue.path).toBe('editRelations.id');
    }
    const pattern = resolveSketchV2MirrorEditRelation(patternOnlyDesign(), patternRelationId);
    expect(pattern.ok).toBe(false);
    if (!pattern.ok) {
      expect(pattern.issue.code).toBe('web-sketch-v2-relations/relation-not-found');
      expect(pattern.issue.path).toBe('editRelations.kind');
      expect(pattern.issue.reason).toBe('kindMismatch');
    }
  });

  it('镜像实例非 active / 账本形状不合法 → 稳定拒绝（编辑目标必须是 active index 0）', () => {
    const design = parseDesign(definitionPayload({
      editRelations: [{
        id: relationId,
        kind: 'mirror',
        seedEntityIds: [seedLineId],
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
        instances: [{ ...mirrorInstance(), state: 'skipped' }],
      }],
    }));
    const resolved = resolveSketchV2MirrorEditRelation(design, relationId);
    expect(resolved.ok).toBe(false);
    if (!resolved.ok) {
      expect(resolved.issue.code).toBe('sketch/relation-invalid');
      expect(resolved.issue.path).toBe('editRelations.instances');
      expect(resolved.issue.reason).toBe('mirrorInstanceState');
    }
  });
});

describe('planSketchV2MirrorRelationUpdate（仅换轴）', () => {
  it('updateRelation 载荷 + 新轴 shared 反射预览 + seed 固定；输入不变', () => {
    const design = fixtureDesign();
    const before = JSON.stringify(design.definition);
    const planned = planSketchV2MirrorRelationUpdate(design, relationId, newAxisId);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const plan = planned.plan;
    expect(plan.updateRelation).toEqual({
      kind: 'updateRelation',
      relationId,
      parameters: {
        kind: 'mirror',
        mirrorLine: { kind: 'sketchLine', entityId: newAxisId },
      },
    });
    expect(plan.seedEntityIds).toEqual([seedLineId]);
    expect(plan.mirrorLineEntityId).toBe(newAxisId);
    expect(JSON.stringify(design.definition)).toBe(before);

    // shared expansion：seed 线 (5,0)-(5,10) 关于 x=8 反射 → (11,0)-(11,10)。
    expect(plan.expansion.instances).toHaveLength(1);
    const instance = plan.expansion.instances[0]!;
    expect(instance.index).toBe(0);
    expect(instance.seedEntityIds).toEqual([seedLineId]);
    const generated = instance.entities.find(
      (entity) => String(entity.seedEntityId) === seedLineId,
    );
    expect(generated?.geometry).toEqual({
      kind: 'line',
      start: { x: 11, y: 0 },
      end: { x: 11, y: 10 },
    });

    // 预览只追加 preview: 占位实体（绝不进入请求）。
    expect(plan.previewEntityIds.length).toBeGreaterThan(0);
    for (const previewId of plan.previewEntityIds)
      expect(previewId.startsWith('preview:')).toBe(true);
    expect(plan.previewDesign.definition.entities.length).toBe(
      design.definition.entities.length + plan.previewEntityIds.length,
    );
    // 抑制候选 = 持久 relation 的生成产品（宿主 UI-only 可用；零写）。
    expect(plan.suppressedRelationProducts.entityIds).toEqual([generatedLineId]);
    expect(plan.suppressedRelationProducts.vertexIds).toEqual([
      generatedLineStartId,
      generatedLineEndId,
    ]);
    expect(plan.suppressedRelationProducts.constraintIds).toEqual([]);
  });

  it('新轴失败矩阵：seed/退化/非 line/relation-owned；kind 不符', () => {
    const design = fixtureDesign();
    expectPlanFailure(
      planSketchV2MirrorRelationUpdate(design, relationId, seedLineId),
      'sketch/relation-invalid',
      'editRelations.mirrorLine.entityId',
      'mirrorLineInSeeds',
    );
    expectPlanFailure(
      planSketchV2MirrorRelationUpdate(design, relationId, degenerateAxisId),
      'sketch/relation-invalid',
      'editRelations.mirrorLine.entityId',
      'degenerateMirrorAxis',
    );
    expectPlanFailure(
      planSketchV2MirrorRelationUpdate(design, relationId, axisPointId),
      'sketch/relation-invalid',
      'editRelations.mirrorLine.entityId',
      'mirrorLineNotLine',
    );
    expectPlanFailure(
      planSketchV2MirrorRelationUpdate(design, relationId, generatedLineId),
      'sketch/relation-cycle',
      'editRelations.mirrorLine.entityId',
      'nestedRelationAxis',
    );
    expectPlanFailure(
      planSketchV2MirrorRelationUpdate(design, relationId, 'not-an-lbid'),
      'sketch/invalid-value',
      'updateRelation.parameters.mirrorLine.entityId',
    );
    expectPlanFailure(
      planSketchV2MirrorRelationUpdate(patternOnlyDesign(), patternRelationId, seedLineId),
      'web-sketch-v2-relations/relation-not-found',
      'editRelations.kind',
      'kindMismatch',
    );
  });
});

describe('commitSketchV2MirrorRelationUpdate（一次批次 / 一次 undo）', () => {
  function plannedUpdate(design: SketchDesignV2Read): SketchMirrorRelationUpdatePlan {
    const planned = planSketchV2MirrorRelationUpdate(design, relationId, newAxisId);
    if (!planned.ok) throw new Error(`unexpected plan failure: ${planned.issue.code}`);
    return planned.plan;
  }

  it('一次 applyV2Edit 只含一条 updateRelation；无几何独立 op；无 v1 回退', async () => {
    const design = fixtureDesign();
    const fake = fakeWriteSystem(design);
    const outcome = await commitSketchV2MirrorRelationUpdate(fake.system, plannedUpdate(design));
    expect(outcome.ok).toBe(true);
    expect(fake.applyV2EditCalls()).toBe(1);
    expect(fake.v1Calls()).toBe(0);
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]).toHaveLength(1);
    expect(fake.requests[0]![0]).toMatchObject({
      kind: 'updateRelation',
      relationId,
      parameters: {
        kind: 'mirror',
        mirrorLine: { kind: 'sketchLine', entityId: newAxisId },
      },
    });
    expect(fake.requests[0]!.some((op) =>
      op.kind === 'createEntity'
      || op.kind === 'updateEntity'
      || op.kind === 'deleteEntity'
      || op.kind === 'createConstraint'
      || op.kind === 'deleteConstraint'
      || op.kind === 'createRelation'
      || op.kind === 'deleteRelation'
      || op.kind === 'skipRelationInstance')).toBe(false);
  });

  it('服务端 relation gate off：稳定码原样透出、零写、无 v1', async () => {
    const design = fixtureDesign();
    let applyV2EditCalls = 0;
    let v1Calls = 0;
    const system = {
      applyV2Edit: async (input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome> => {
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
        v1Calls++;
        return { ok: true };
      },
    };
    const outcome = await commitSketchV2MirrorRelationUpdate(system, plannedUpdate(design));
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('sketch/relation-disabled');
    expect(outcome.path).toBe('ops[0]');
    expect(applyV2EditCalls).toBe(1);
    expect(v1Calls).toBe(0);
  });

  it('system 未就绪 / 伪造非法 plan → 零发送', async () => {
    const design = fixtureDesign();
    const plan = plannedUpdate(design);
    const unavailable = await commitSketchV2MirrorRelationUpdate(undefined, plan);
    expect(unavailable.ok).toBe(false);
    if (!unavailable.ok)
      expect(unavailable.code).toBe('web-sketch-v2-relations/system-unavailable');

    let calls = 0;
    const system = {
      applyV2Edit: async (): Promise<SketchV2EditOutcome> => {
        calls++;
        return { ok: false, code: 'sketch/relation-disabled', error: 'unexpected', path: 'ops[0]' };
      },
    };
    const forged = {
      ...plan,
      updateRelation: { ...plan.updateRelation, relationId: 'not-an-lbid' },
    } as unknown as SketchMirrorRelationUpdatePlan;
    const badRelation = await commitSketchV2MirrorRelationUpdate(system, forged);
    expect(badRelation.ok).toBe(false);
    if (!badRelation.ok) {
      expect(badRelation.code).toBe('sketch/relation-invalid');
      expect(badRelation.path).toBe('updateRelation.relationId');
    }
    const forgedAxis = {
      ...plan,
      updateRelation: {
        ...plan.updateRelation,
        parameters: {
          kind: 'mirror',
          mirrorLine: { kind: 'sketchLine', entityId: 'not-an-lbid' },
        },
      },
    } as unknown as SketchMirrorRelationUpdatePlan;
    const badAxis = await commitSketchV2MirrorRelationUpdate(system, forgedAxis);
    expect(badAxis.ok).toBe(false);
    if (!badAxis.ok) {
      expect(badAxis.code).toBe('sketch/relation-invalid');
      expect(badAxis.path).toBe('updateRelation.parameters.mirrorLine.entityId');
    }
    expect(calls).toBe(0);
  });
});

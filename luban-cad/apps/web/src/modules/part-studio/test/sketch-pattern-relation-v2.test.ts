// src/modules/part-studio/test/sketch-pattern-relation-v2.test.ts
//
// P1-A v2 Linear/Circular Pattern relation web slice（Draft ADR 2026-12-10;
// default off, VITE_SKETCH_V2_RELATIONS，与 Mirror 共用同一开关）：
// - off / legacy → gizmo action 回到既有 v1 独立副本路径（v1 逻辑/测试不动）；
// - enforce + blocked → 退出动作（零写，无 v1 回退）；enforce + v2 → relation
//   builder/plan 分支；transform（S4b Stage-1）→ 同一 gizmo 的 v2 动作，
//   由 SketchPatternGizmo 走 translation-only 分支（不在本文件覆盖）；
// - builder 严格校验 seed/direction/center/distance/count/angle/equalSpacing/
//   second/centered；失败稳定 shared `sketch/*` 码 + path；
// - 预览 = shared `expandSketchRelationPlan`（合成**仅预览**账本，active 记录
//   覆盖 1..gridTotal-1；无 StableId、绝不进入请求），与同参数提交意图一致；
// - 提交 = 一个 `applyV2Edit` 批次 = 一条 `createRelation` op；idMap.kind
//   "relation" 消费；后端 relation gate off 原样透出、零写、无 v1 回退。
//
// jsdom-only evidence: no real stack, no RPC handler, no backend, no CCB.

import { describe, expect, it } from 'vitest';
import {
  expandSketchRelationPlan,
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
import { resolveSketchV2RelationsMode } from '../tools/sketch/sketch-relations-v2-mode.js';
import {
  buildCircularPatternCreateOp,
  buildLinearPatternCreateOp,
  buildSketchV2PatternCreateOp,
  commitSketchV2PatternRelation,
  planSketchV2CircularPatternRelation,
  planSketchV2LinearPatternRelation,
  planSketchV2PatternRelation,
  resolveSketchV2PatternDispatch,
  resolveSketchV2PatternGizmoAction,
  sketchPatternRelationIdFromOutcome,
  sketchV2PatternInputFromGizmo,
  SKETCH_CIRCULAR_PATTERN_RELATION_DRAFT_KEY,
  SKETCH_LINEAR_PATTERN_RELATION_DRAFT_KEY,
  type SketchCircularPatternCreateInput,
  type SketchLinearPatternCreateInput,
  type SketchPatternRelationPlanResult,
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

const seedLineId = cid(0x20);
const seedLineStartId = cid(0x21);
const seedLineEndId = cid(0x22);

const seedPointId = cid(0x30);
const seedPointVertexId = cid(0x31);

const centerPointId = cid(0x38);
const centerPointVertexId = cid(0x39);

const seedCircleId = cid(0x40);
const seedCircleCenterId = cid(0x41);

const seedArcId = cid(0x50);
const seedArcCenterId = cid(0x51);
const seedArcStartId = cid(0x52);
const seedArcEndId = cid(0x53);

const degenerateLineId = cid(0xa0);
const degenerateLineStartId = cid(0xa1);
const degenerateLineEndId = cid(0xa2);

const relationId = cid(0x60);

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

function pointEntity(
  id: string,
  vertexId: string,
  x: number,
  y: number,
): Record<string, unknown> {
  return {
    id,
    kind: 'point',
    class: 'normal',
    origin: 'user',
    vertexIds: [vertexId],
    geometry: { kind: 'point', position: { x, y } },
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
    pointEntity(seedPointId, seedPointVertexId, 3, 4),
    pointEntity(centerPointId, centerPointVertexId, 0, 0),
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
    lineEntity(
      degenerateLineId,
      degenerateLineStartId,
      degenerateLineEndId,
      { x: 1, y: 1 },
      { x: 1, y: 1 },
    ),
  ];
}

function seedVertices(): Record<string, unknown>[] {
  return [
    vertex(axisStartId, axisId, 'start', 0, -10),
    vertex(axisEndId, axisId, 'end', 0, 10),
    vertex(seedLineStartId, seedLineId, 'start', 5, 0),
    vertex(seedLineEndId, seedLineId, 'end', 5, 10),
    vertex(seedPointVertexId, seedPointId, 'point', 3, 4),
    vertex(centerPointVertexId, centerPointId, 'point', 0, 0),
    vertex(seedCircleCenterId, seedCircleId, 'center', 10, 0),
    vertex(seedArcCenterId, seedArcId, 'center', 10, 0),
    vertex(seedArcStartId, seedArcId, 'start', 15, 0),
    vertex(seedArcEndId, seedArcId, 'end', 10, 5),
    vertex(degenerateLineStartId, degenerateLineId, 'start', 1, 1),
    vertex(degenerateLineEndId, degenerateLineId, 'end', 1, 1),
  ];
}

function definitionPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: seedEntities(),
    vertices: seedVertices(),
    constraints: [],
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

function linearInput(
  overrides: Partial<SketchLinearPatternCreateInput> = {},
): SketchLinearPatternCreateInput {
  return {
    seedEntityIds: [seedLineId],
    direction: { kind: 'angle', angleRad: 0 },
    distance: 5,
    count: 3,
    ...overrides,
  };
}

function circularInput(
  overrides: Partial<SketchCircularPatternCreateInput> = {},
): SketchCircularPatternCreateInput {
  return {
    seedEntityIds: [seedPointId],
    center: { kind: 'entity', entityId: centerPointId },
    angleRad: Math.PI * 2,
    count: 4,
    equalSpacing: true,
    ...overrides,
  };
}

function expectFailure(
  result: ReturnType<typeof planSketchV2LinearPatternRelation>,
  code: string,
  path?: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.issue.code).toBe(code);
  if (path !== undefined) expect(result.issue.path).toBe(path);
}

function expectPlan(
  result: SketchPatternRelationPlanResult,
): Extract<SketchPatternRelationPlanResult, { ok: true }>['plan'] {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`unexpected failure: ${result.issue.code} @ ${result.issue.path}`);
  return result.plan;
}

describe('VITE_SKETCH_V2_RELATIONS pattern dispatch / gizmo action', () => {
  it('fixed product route defaults to enforce; explicit off/invalid still fail-closed', () => {
    expect(resolveSketchV2RelationsMode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2RelationsMode(undefined)).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2RelationsMode(' ENFORCE ').mode).toBe('enforce');
    expect(resolveSketchV2RelationsMode('off').mode).toBe('off');
    expect(resolveSketchV2RelationsMode('banana').mode).toBe('off');
  });

  it('off 时即使运行时是 v2 也走 v1；enforce 沿用既有 v2 运行时判定', () => {
    expect(resolveSketchV2PatternDispatch('off', 'v2')).toBe('legacy');
    expect(resolveSketchV2PatternDispatch('off', 'blocked')).toBe('legacy');
    expect(resolveSketchV2PatternDispatch('enforce', 'legacy')).toBe('legacy');
    expect(resolveSketchV2PatternDispatch('enforce', 'blocked')).toBe('blocked');
    expect(resolveSketchV2PatternDispatch('enforce', 'v2')).toBe('v2');
  });

  it('gizmo action matrix：linear/circular/transform + v2 全部走 v2；blocked/无 v1 面零写退出', () => {
    expect(resolveSketchV2PatternGizmoAction({
      relationsMode: 'off', runtimeMode: 'v2', kind: 'linear', hasV1Sketch: false,
    })).toBe('v1');
    expect(resolveSketchV2PatternGizmoAction({
      relationsMode: 'enforce', runtimeMode: 'blocked', kind: 'linear', hasV1Sketch: true,
    })).toBe('exit-blocked');
    expect(resolveSketchV2PatternGizmoAction({
      relationsMode: 'enforce', runtimeMode: 'v2', kind: 'linear', hasV1Sketch: false,
    })).toBe('v2');
    expect(resolveSketchV2PatternGizmoAction({
      relationsMode: 'enforce', runtimeMode: 'v2', kind: 'circular', hasV1Sketch: false,
    })).toBe('v2');
    // S4b Stage-1：transform 不再 exit-unsupported-kind，走 translation-only
    // v2 gizmo 分支（关系创建路径仍只接受 linear/circular）。
    expect(resolveSketchV2PatternGizmoAction({
      relationsMode: 'enforce', runtimeMode: 'v2', kind: 'transform', hasV1Sketch: false,
    })).toBe('v2');
    expect(resolveSketchV2PatternGizmoAction({
      relationsMode: 'enforce', runtimeMode: 'legacy', kind: 'linear', hasV1Sketch: true,
    })).toBe('v1');
    expect(resolveSketchV2PatternGizmoAction({
      relationsMode: 'enforce', runtimeMode: 'legacy', kind: 'linear', hasV1Sketch: false,
    })).toBe('exit-no-write-target');
  });
});

describe('v2 Linear Pattern relation builder / preview', () => {
  it('angle 方向 + canonical seed 顺序 + 固定 draftKey；展开 = 1..count-1 active 实例', () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2LinearPatternRelation(design, linearInput({
      // 拾取顺序与设计顺序相反
      seedEntityIds: [seedPointId, seedLineId],
    })));
    expect(planned.createRelation).toEqual({
      kind: 'createRelation',
      draftKey: SKETCH_LINEAR_PATTERN_RELATION_DRAFT_KEY,
      relationKind: 'linearPattern',
      seedEntityIds: [seedLineId, seedPointId],
      parameters: {
        kind: 'linearPattern',
        direction: { kind: 'angle', angleRad: 0 },
        distance: 5,
        count: 3,
      },
    });
    expect(planned.expansion.relationKind).toBe('linearPattern');
    expect(planned.expansion.instances.map((instance) => instance.index)).toEqual([1, 2]);
    for (const instance of planned.expansion.instances) {
      expect(instance.state).toBe('active');
      expect(instance.instanceKey).toBe(`sketch-pattern-preview:${instance.index}`);
      expect(instance.seedEntityIds).toEqual([seedLineId, seedPointId]);
    }
    const first = planned.expansion.instances[0]!;
    const bySeed = new Map(first.entities.map((entity) => [String(entity.seedEntityId), entity]));
    expect(bySeed.get(seedLineId)?.geometry).toEqual({
      kind: 'line',
      start: { x: 10, y: 0 },
      end: { x: 10, y: 10 },
    });
    expect(bySeed.get(seedPointId)?.geometry).toEqual({
      kind: 'point',
      position: { x: 8, y: 4 },
    });
    // 预览投影只含 `preview:` 占位 ID；原设计零突变。
    expect(planned.previewEntityIds.length).toBe(4);
    expect(planned.previewEntityIds.every((id) => id.startsWith('preview:'))).toBe(true);
    expect(planned.previewDesign.definition.entities.length)
      .toBe(design.definition.entities.length + 4);
    expect(planned.previewDesign.definition.editRelations).toBeUndefined();
  });

  it('direction line 分支（同草图构造线）+ 第二方向网格 row-major', () => {
    const design = fixtureDesign();
    const lineDirection = expectPlan(planSketchV2LinearPatternRelation(design, linearInput({
      seedEntityIds: [seedPointId],
      direction: { kind: 'line', entityId: axisId },
      distance: 2,
      count: 2,
      second: {
        direction: { kind: 'angle', angleRad: 0 },
        distance: 3,
        count: 3,
      },
    })));
    expect(lineDirection.createRelation.parameters).toEqual({
      kind: 'linearPattern',
      direction: { kind: 'line', entityId: axisId },
      distance: 2,
      count: 2,
      second: {
        direction: { kind: 'angle', angleRad: 0 },
        distance: 3,
        count: 3,
      },
    });
    // gridTotal = 6 → 5 个实例记录（index 1..5）。
    expect(lineDirection.expansion.instances.map((instance) => instance.index))
      .toEqual([1, 2, 3, 4, 5]);
    const last = lineDirection.expansion.instances[4]!;
    // index 5 → column=1, row=2 → offset (2*1 in +y) + (3*2 in +x) = (6, 2)
    expect(last.entities[0]?.geometry).toEqual({
      kind: 'point',
      position: { x: 9, y: 6 },
    });
  });

  it('seed 矩阵：空/重复/非 canonical/缺失/unsupported kind/嵌套关系全部 fail-closed', () => {
    const design = fixtureDesign();
    expectFailure(planSketchV2LinearPatternRelation(design, linearInput({ seedEntityIds: [] })), 'sketch/relation-invalid');
    expectFailure(
      planSketchV2LinearPatternRelation(design, linearInput({ seedEntityIds: [seedLineId, seedLineId] })),
      'sketch/relation-invalid',
    );
    expectFailure(
      planSketchV2LinearPatternRelation(design, linearInput({ seedEntityIds: ['not-an-lbid'] })),
      'sketch/invalid-value',
      'createRelation.seedEntityIds[0]',
    );
    expectFailure(
      planSketchV2LinearPatternRelation(design, linearInput({ seedEntityIds: [cid(0xdead)] })),
      'sketch/relation-seed-missing',
    );
    expectFailure(
      planSketchV2LinearPatternRelation(design, linearInput({ seedEntityIds: [degenerateLineId] })),
      'sketch/relation-regeneration-failed',
    );
    const withEllipse = parseDesign(definitionPayload({
      entities: [
        ...seedEntities(),
        {
          id: cid(0x90),
          kind: 'conic',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: {
            kind: 'conic',
            start: { x: 0, y: 0 },
            control: { x: 1, y: 1 },
            end: { x: 2, y: 0 },
            rho: 0.5,
          },
        },
      ],
    }));
    expectFailure(
      planSketchV2LinearPatternRelation(withEllipse, linearInput({ seedEntityIds: [cid(0x90)] })),
      'sketch/relation-seed-unsupported',
    );
  });

  it('参数矩阵：direction/distance/count/centered/second 全部 fail-closed（含 stable path）', () => {
    const design = fixtureDesign();
    const cases: readonly {
      readonly input: SketchLinearPatternCreateInput;
      readonly code: string;
      readonly path?: string;
    }[] = [
      {
        input: linearInput({ direction: { kind: 'line', entityId: seedLineId } }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.direction.entityId',
      },
      {
        input: linearInput({ direction: { kind: 'angle', angleRad: Number.NaN } }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.direction.angleRad',
      },
      {
        input: linearInput({ direction: { kind: 'line', entityId: cid(0xdead) } }),
        code: 'sketch/relation-seed-missing',
      },
      {
        input: linearInput({ direction: { kind: 'line', entityId: degenerateLineId } }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.direction.entityId',
      },
      {
        input: linearInput({ direction: { kind: 'bogus' } as never }),
        code: 'sketch/relation-invalid',
      },
      { input: linearInput({ distance: 0 }), code: 'sketch/relation-invalid' },
      { input: linearInput({ distance: -1 }), code: 'sketch/relation-invalid' },
      { input: linearInput({ distance: Number.POSITIVE_INFINITY }), code: 'sketch/relation-invalid' },
      { input: linearInput({ count: 1 }), code: 'sketch/relation-invalid' },
      { input: linearInput({ count: 2.5 }), code: 'sketch/relation-invalid' },
      { input: linearInput({ count: 101 }), code: 'sketch/relation-limit' },
      {
        input: linearInput({ centered: true }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.centered',
      },
      {
        input: linearInput({
          second: { direction: { kind: 'angle', angleRad: 90 }, distance: 5, count: 1 },
        }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.second.count',
      },
      {
        input: linearInput({
          second: { direction: { kind: 'angle', angleRad: 90 }, distance: 0, count: 2 },
        }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.second.distance',
      },
      {
        input: linearInput({
          count: 100,
          second: { direction: { kind: 'angle', angleRad: 90 }, distance: 5, count: 11 },
        }),
        code: 'sketch/relation-limit',
      },
      {
        // 平行方向由 shared 展开守门（网格槽位会重合）。
        input: linearInput({
          second: { direction: { kind: 'angle', angleRad: 0 }, distance: 5, count: 2 },
        }),
        code: 'sketch/relation-invalid',
      },
    ];
    for (const testCase of cases) {
      const result = planSketchV2LinearPatternRelation(design, testCase.input);
      expectFailure(result, testCase.code, testCase.path);
    }
  });

  it('centered:false 原样保留（不静默丢字段）', () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2LinearPatternRelation(
      design,
      linearInput({ centered: false }),
    ));
    expect(planned.createRelation.parameters).toEqual({
      kind: 'linearPattern',
      direction: { kind: 'angle', angleRad: 0 },
      distance: 5,
      count: 3,
      centered: false,
    });
  });

  it('unsupported kind（slot/transform/mirror）→ sketch/unsupported-relation-kind，零计划', () => {
    const design = fixtureDesign();
    const base = linearInput();
    for (const kind of ['slot', 'transform', 'mirror', 'unknown'] as const) {
      const result = buildSketchV2PatternCreateOp(
        design,
        { ...base, kind } as unknown as Parameters<typeof buildSketchV2PatternCreateOp>[1],
      );
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.issue.code).toBe('sketch/unsupported-relation-kind');
      expect(result.issue.path).toBe('createRelation.relationKind');
    }
  });

  it('preview == 同参数 shared 展开（合成账本完整覆盖 1..gridTotal-1）', () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2LinearPatternRelation(design, linearInput({
      seedEntityIds: [seedLineId, seedPointId],
      count: 4,
      second: { direction: { kind: 'angle', angleRad: Math.PI / 2 }, distance: 2, count: 2 },
    })));
    const op = planned.createRelation;
    const parameters = op.parameters;
    if (parameters.kind !== 'linearPattern') throw new Error('expected a linear pattern op');
    const relation = {
      id: planned.expansion.relationId,
      kind: 'linearPattern' as const,
      seedEntityIds: op.seedEntityIds,
      instances: planned.expansion.instances.map((instance) => ({
        index: instance.index,
        instanceKey: instance.instanceKey,
        state: 'active' as const,
        seedEntityIds: op.seedEntityIds,
        entityIds: [],
        vertexIds: [],
        constraintIds: [],
      })),
      direction: parameters.direction,
      distance: parameters.distance,
      count: parameters.count,
      ...(parameters.second === undefined ? {} : { second: parameters.second }),
    };
    const rerun = expandSketchRelationPlan(
      { ...design.definition, editRelations: [relation] },
      relation.id,
    );
    expect(
      rerun.ok,
      rerun.ok ? '' : JSON.stringify(rerun.diagnostics),
    ).toBe(true);
    if (rerun.ok) expect(rerun.value).toEqual(planned.expansion);
    // 合成账本严格预览用：提交 op 没有 instances 字段。
    expect(Object.prototype.hasOwnProperty.call(op, 'instances')).toBe(false);
  });
});

describe('v2 Circular Pattern relation builder / preview', () => {
  it('center entity + 整周 equalSpacing + reverse：展开旋转几何', () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2CircularPatternRelation(design, circularInput({
      reverse: true,
    })));
    expect(planned.createRelation).toEqual({
      kind: 'createRelation',
      draftKey: SKETCH_CIRCULAR_PATTERN_RELATION_DRAFT_KEY,
      relationKind: 'circularPattern',
      seedEntityIds: [seedPointId],
      parameters: {
        kind: 'circularPattern',
        center: { kind: 'entity', entityId: centerPointId },
        angle: Math.PI * 2,
        count: 4,
        equalSpacing: true,
        reverse: true,
      },
    });
    expect(planned.expansion.instances.map((instance) => instance.index)).toEqual([1, 2, 3]);
    // reverse -90°：seed point (3,4) → (4,-3)
    const firstGeometry = planned.expansion.instances[0]?.entities[0]?.geometry;
    const secondGeometry = planned.expansion.instances[1]?.entities[0]?.geometry;
    expect(firstGeometry?.kind).toBe('point');
    expect(secondGeometry?.kind).toBe('point');
    if (firstGeometry?.kind === 'point' && secondGeometry?.kind === 'point') {
      expect(firstGeometry.position.x).toBeCloseTo(4, 12);
      expect(firstGeometry.position.y).toBeCloseTo(-3, 12);
      expect(secondGeometry.position.x).toBeCloseTo(-3, 12);
      expect(secondGeometry.position.y).toBeCloseTo(-4, 12);
    }
  });

  it('nominal center 分支（gizmo 首选）+ 部分角 equalSpacing:false（step=angle/(count-1)）', () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2CircularPatternRelation(design, circularInput({
      center: { kind: 'nominal', point: { x: 0, y: 0 } },
      angleRad: Math.PI,
      count: 3,
      equalSpacing: false,
    })));
    expect(planned.createRelation.parameters).toEqual({
      kind: 'circularPattern',
      center: { kind: 'nominal', point: { x: 0, y: 0 } },
      angle: Math.PI,
      count: 3,
      equalSpacing: false,
    });
    expect(planned.expansion.instances.map((instance) => instance.index)).toEqual([1, 2]);
    // step = π/(3-1) = π/2 → (3,4) → (-4,3) → (-3,-4)
    const firstGeometry = planned.expansion.instances[0]?.entities[0]?.geometry;
    const secondGeometry = planned.expansion.instances[1]?.entities[0]?.geometry;
    expect(firstGeometry?.kind).toBe('point');
    expect(secondGeometry?.kind).toBe('point');
    if (firstGeometry?.kind === 'point' && secondGeometry?.kind === 'point') {
      expect(firstGeometry.position.x).toBeCloseTo(-4, 12);
      expect(firstGeometry.position.y).toBeCloseTo(3, 12);
      expect(secondGeometry.position.x).toBeCloseTo(-3, 12);
      expect(secondGeometry.position.y).toBeCloseTo(-4, 12);
    }
  });

  it('center/angle/count/equalSpacing/reverse 非法矩阵全部 fail-closed', () => {
    const design = fixtureDesign();
    const cases: readonly {
      readonly input: SketchCircularPatternCreateInput;
      readonly code: string;
      readonly path?: string;
    }[] = [
      {
        input: circularInput({ center: { kind: 'entity', entityId: seedPointId } }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.center.entityId',
      },
      {
        input: circularInput({ center: { kind: 'entity', entityId: cid(0xdead) } }),
        code: 'sketch/relation-seed-missing',
      },
      {
        input: circularInput({ center: { kind: 'entity', entityId: seedLineId } }),
        code: 'sketch/relation-invalid',
      },
      {
        input: circularInput({ center: { kind: 'nominal', point: { x: Number.NaN, y: 0 } } }),
        code: 'sketch/relation-invalid',
      },
      { input: circularInput({ angleRad: 0 }), code: 'sketch/relation-invalid' },
      { input: circularInput({ angleRad: -1 }), code: 'sketch/relation-invalid' },
      { input: circularInput({ angleRad: Math.PI * 2 + 0.1 }), code: 'sketch/relation-invalid' },
      { input: circularInput({ count: 1 }), code: 'sketch/relation-invalid' },
      { input: circularInput({ count: 101 }), code: 'sketch/relation-limit' },
      {
        input: circularInput({ equalSpacing: false }),
        code: 'sketch/relation-invalid',
        path: 'createRelation.parameters.equalSpacing',
      },
      {
        input: circularInput({ equalSpacing: 'yes' as unknown as boolean }),
        code: 'sketch/relation-invalid',
      },
      {
        input: circularInput({ reverse: 'yes' as unknown as boolean }),
        code: 'sketch/relation-invalid',
      },
    ];
    for (const testCase of cases) {
      expectFailure(
        planSketchV2CircularPatternRelation(design, testCase.input),
        testCase.code,
        testCase.path,
      );
    }
  });

  it('point seed 落在旋转中心（index 1 精确重合）→ shared selfIntersection fail-closed', () => {
    const design = fixtureDesign();
    expectFailure(
      planSketchV2CircularPatternRelation(design, circularInput({
        seedEntityIds: [centerPointId],
        center: { kind: 'nominal', point: { x: 0, y: 0 } },
      })),
      'sketch/relation-invalid',
    );
  });
});

describe('gizmo field mapping（v1 字段 → shared 参数）', () => {
  it('linear：angle 方向；secondCount<2 整体省略；>=2 才暴露', () => {
    const base = {
      kind: 'linear' as const,
      seedEntityIds: [seedLineId],
      directionRad: Math.PI / 3,
      distance: 12,
      count: 4,
      secondDirectionRad: Math.PI / 2,
      secondDistance: 7,
      center: { x: 0, y: 0 },
      angleRad: Math.PI * 2,
    };
    expect(sketchV2PatternInputFromGizmo({ ...base, secondCount: 1 })).toEqual({
      kind: 'linearPattern',
      seedEntityIds: [seedLineId],
      direction: { kind: 'angle', angleRad: Math.PI / 3 },
      distance: 12,
      count: 4,
    });
    expect(sketchV2PatternInputFromGizmo({ ...base, secondCount: 2 })).toEqual({
      kind: 'linearPattern',
      seedEntityIds: [seedLineId],
      direction: { kind: 'angle', angleRad: Math.PI / 3 },
      distance: 12,
      count: 4,
      second: {
        direction: { kind: 'angle', angleRad: Math.PI / 2 },
        distance: 7,
        count: 2,
      },
    });
  });

  it('circular：整周 → equalSpacing true；部分角 → false；center nominal；reverse 只在 true 时带上', () => {
    const base = {
      kind: 'circular' as const,
      seedEntityIds: [seedPointId],
      directionRad: 0,
      distance: 10,
      count: 3,
      secondDirectionRad: 0,
      secondDistance: 10,
      secondCount: 1,
      center: { x: 1, y: 2 },
    };
    expect(sketchV2PatternInputFromGizmo({ ...base, angleRad: Math.PI * 2 })).toEqual({
      kind: 'circularPattern',
      seedEntityIds: [seedPointId],
      center: { kind: 'nominal', point: { x: 1, y: 2 } },
      angleRad: Math.PI * 2,
      count: 3,
      equalSpacing: true,
    });
    expect(sketchV2PatternInputFromGizmo({ ...base, angleRad: Math.PI / 2, reverse: true }))
      .toEqual({
        kind: 'circularPattern',
        seedEntityIds: [seedPointId],
        center: { kind: 'nominal', point: { x: 1, y: 2 } },
        angleRad: Math.PI / 2,
        count: 3,
        equalSpacing: false,
        reverse: true,
      });
  });
});

describe('v2 Pattern relation commit：单批次 / 一次 undo / idMap relation', () => {
  it('一次 applyV2Edit 只含一条 createRelation op；无独立副本 op；消费 idMap.kind:"relation"', async () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2LinearPatternRelation(design, linearInput({
      seedEntityIds: [seedLineId, seedPointId],
    })));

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
              draftKey: SKETCH_LINEAR_PATTERN_RELATION_DRAFT_KEY,
              stableId: relationId,
              kind: 'relation',
            }],
          }),
        });
      },
      applyUpdate: async (): Promise<{ ok: true }> => {
        v1ApplyUpdateCalls++;
        return { ok: true };
      },
    };

    const outcome = await commitSketchV2PatternRelation(system, planned);
    expect(outcome.ok).toBe(true);
    expect(applyV2EditCalls).toBe(1);
    expect(v1ApplyUpdateCalls).toBe(0);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toHaveLength(1);
    const op = requests[0]![0]!;
    expect(op.kind).toBe('createRelation');
    expect(op).toMatchObject({
      kind: 'createRelation',
      draftKey: SKETCH_LINEAR_PATTERN_RELATION_DRAFT_KEY,
      relationKind: 'linearPattern',
      seedEntityIds: [seedLineId, seedPointId],
      parameters: {
        kind: 'linearPattern',
        direction: { kind: 'angle', angleRad: 0 },
        distance: 5,
        count: 3,
      },
    });
    expect(requests[0]!.some((candidate) =>
      candidate.kind === 'createEntity'
      || candidate.kind === 'updateEntity'
      || candidate.kind === 'createConstraint')).toBe(false);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(sketchPatternRelationIdFromOutcome(
      outcome,
      SKETCH_LINEAR_PATTERN_RELATION_DRAFT_KEY,
    )).toBe(relationId);
  });

  it('circular 参数原样进入 createRelation op', async () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2CircularPatternRelation(design, circularInput()));
    let built: SketchEditOpV2 | undefined;
    const system = {
      applyV2Edit: async (
        input: (builder: SketchEditBatchBuilder) => void,
      ): Promise<SketchV2EditOutcome> => {
        const builder = createSketchEditBatch(design);
        input(builder);
        const request = builder.build();
        built = request.ops[0];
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
              draftKey: SKETCH_CIRCULAR_PATTERN_RELATION_DRAFT_KEY,
              stableId: relationId,
              kind: 'relation',
            }],
          }),
        });
      },
    };
    const outcome = await commitSketchV2PatternRelation(system, planned);
    expect(outcome.ok).toBe(true);
    expect(built?.kind).toBe('createRelation');
    if (built?.kind === 'createRelation') {
      expect(built.relationKind).toBe('circularPattern');
      expect(built.parameters).toEqual({
        kind: 'circularPattern',
        center: { kind: 'entity', entityId: centerPointId },
        angle: Math.PI * 2,
        count: 4,
        equalSpacing: true,
      });
    }
  });

  it('后端 relation gate off（sketch/relation-disabled）稳定透出、零写、无 v1 回退', async () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2LinearPatternRelation(design, linearInput()));
    let v1ApplyUpdateCalls = 0;
    const system = {
      applyV2Edit: async (
        input: (builder: SketchEditBatchBuilder) => void,
      ): Promise<SketchV2EditOutcome> => {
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
    const outcome = await commitSketchV2PatternRelation(system, planned);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('sketch/relation-disabled');
      expect(outcome.path).toBe('ops[0]');
    }
    expect(v1ApplyUpdateCalls).toBe(0);
  });

  it('system 不可用 / 伪造 unsupported kind：零 RPC、稳定码', async () => {
    const design = fixtureDesign();
    const planned = expectPlan(planSketchV2LinearPatternRelation(design, linearInput()));

    let calls = 0;
    const system = {
      applyV2Edit: async (): Promise<SketchV2EditOutcome> => {
        calls++;
        throw new Error('must not be called');
      },
    };
    const unavailable = await commitSketchV2PatternRelation(undefined, planned);
    expect(unavailable.ok).toBe(false);
    if (!unavailable.ok) expect(unavailable.code).toBe('web-sketch-v2-relations/system-unavailable');

    const forged = {
      ...planned,
      createRelation: { ...planned.createRelation, relationKind: 'slot' as never },
    };
    const unsupported = await commitSketchV2PatternRelation(system, forged as never);
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) expect(unsupported.code).toBe('sketch/unsupported-relation-kind');
    expect(calls).toBe(0);
  });

  it('非法输入构建失败 → 不进入提交（零 applyV2Edit 调用）', async () => {
    const design = fixtureDesign();
    const built = buildLinearPatternCreateOp(design, linearInput({ count: 1 }));
    expect(built.ok).toBe(false);
    let calls = 0;
    const system = {
      applyV2Edit: async (): Promise<SketchV2EditOutcome> => {
        calls++;
        throw new Error('must not be called');
      },
    };
    if (built.ok) {
      await commitSketchV2PatternRelation(system, {
        createRelation: built.op,
        expansion: { planVersion: 'sketch-relation-expansion/1', relationId: relationId as never, relationKind: 'linearPattern', direction: { x: 1, y: 0 }, distance: 1, count: 2, instances: [], diagnostics: [] },
        previewDesign: design,
        previewEntityIds: [],
      });
    }
    expect(calls).toBe(0);
  });

  it('builder 直接入口：seed/direction 自包含与缺失实体稳定拒收', () => {
    const design = fixtureDesign();
    const selfDirection = buildLinearPatternCreateOp(design, linearInput({
      seedEntityIds: [axisId, seedLineId],
      direction: { kind: 'line', entityId: axisId },
    }));
    expect(selfDirection.ok).toBe(false);
    if (!selfDirection.ok) {
      expect(selfDirection.issue.code).toBe('sketch/relation-invalid');
      expect(selfDirection.issue.reason).toBe('directionInSeeds');
    }
    const circular = buildCircularPatternCreateOp(design, circularInput({
      seedEntityIds: [centerPointId, seedPointId],
    }));
    expect(circular.ok).toBe(false);
    if (!circular.ok) expect(circular.issue.reason).toBe('centerInSeeds');
  });

  it('planSketchV2PatternRelation 统一入口：linear/circular 与 unsupported 分派', () => {
    const design = fixtureDesign();
    expect(planSketchV2PatternRelation(design, { kind: 'linearPattern', ...linearInput() }).ok)
      .toBe(true);
    expect(planSketchV2PatternRelation(design, { kind: 'circularPattern', ...circularInput() }).ok)
      .toBe(true);
    const unsupported = planSketchV2PatternRelation(
      design,
      { kind: 'slot' } as unknown as Parameters<typeof planSketchV2PatternRelation>[1],
    );
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) expect(unsupported.issue.code).toBe('sketch/unsupported-relation-kind');
  });
});

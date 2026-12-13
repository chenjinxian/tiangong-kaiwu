/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4c-1 E1（shared 1.94 `updateEntity.entityClass` additive）：
 * 草图 v2 **normal↔construction 实体类别纯规划器** E1 证据。
 *
 * 覆盖：
 * - 成功：normal→construction / construction→normal；line/circle/arc/fitSpline
 *   每实体恰好一个 updateEntity；几何序列化逐字节 unchanged；canonical id
 *   顺序；一次确认 = 一个批次；无 create/constraint/identity/idMap 变化。
 * - 失败矩阵（全部 zeroWrite、无 plan）：空/重复/非法 id、缺失实体、point/
 *   conic/ellipse/rectangle 等超出曲线白名单、externalRefId/projected/
 *   imported、relation、annotation class 与 text/image、未知 origin
 *   （constructor 按决策包 D-S4C-03 允许）、已处于目标 class（单实体与混合
 *   选择整批拒绝）、malformed input/design、超过 SKETCH_EDIT_MAX_OPS_V2；
 *   以及恰好达到上限的成功边界。
 * - 不启用 `sketchConstruction`、不注册工具、不改能力账本。
 *
 * 本文件是 jsdom/纯逻辑 E1 证据，不是真栈求解/undo/冷开证据。
 */

import { describe, expect, it } from 'vitest';
import {
  SKETCH_EDIT_MAX_OPS_V2,
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
  type SketchEntityV2,
} from '@luban-cad/shared';
import { createSketchEditBatch } from '../internal/sketch-v2-editor.js';
import { applySketchV2EditPlan } from '../internal/sketch-v2-edit-plan.js';
import {
  planSketchV2EntityClass,
  type SketchV2EntityClassPlan,
  type SketchV2EntityClassPlanIssueCode,
  type SketchV2EntityClassPlanResult,
} from '../internal/sketch-v2-entity-class-plan.js';

// =============================================================================
// Fixtures (strictly parsed v2 design reads)
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const EXTERNAL_PLANE_ID = cid(4);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const EXTERNAL_REF_ID = cid(70);

interface Point {
  readonly x: number;
  readonly y: number;
}

function planePayload(): Record<string, unknown> {
  return {
    ref: {
      refVersion: 2,
      kind: 'plane',
      scope: {
        documentRef: { documentToken: 'doc-token-1' },
        workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
        versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
        configContext: { mode: 'default' },
      },
      planeId: PLANE_ID,
    },
    resolvedFrame: {
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    },
  };
}

function externalRefPayload(): Record<string, unknown> {
  return {
    id: EXTERNAL_REF_ID,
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
      planeId: EXTERNAL_PLANE_ID,
    },
    sourceRevision: 3,
    sourceConfig: { mode: 'default' },
    resolutionState: 'resolved',
    entityToSource: [],
  };
}

function vertexPayload(
  id: string,
  ownerEntityId: string,
  role: unknown,
  nominal: Point,
): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal, nominalSource: 'user' };
}

interface EntityOptions {
  readonly entityClass?: string;
  readonly origin?: string;
  readonly externalRefId?: string;
  readonly vertexIds?: readonly string[];
}

function entityBase(id: string, kind: string, options?: EntityOptions): Record<string, unknown> {
  return {
    id,
    kind,
    class: options?.entityClass ?? 'normal',
    origin: options?.origin ?? 'user',
    ...(options?.externalRefId === undefined ? {} : { externalRefId: options.externalRefId }),
    vertexIds: options?.vertexIds ?? [],
  };
}

function linePayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'line', { ...(options ?? {}), vertexIds: [startVertexId, endVertexId] }),
    geometry: { kind: 'line', start, end },
  };
}

function circlePayload(
  id: string,
  centerVertexId: string,
  center: Point,
  radius: number,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'circle', { ...(options ?? {}), vertexIds: [centerVertexId] }),
    geometry: { kind: 'circle', center, radius },
  };
}

function arcPayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  centerVertexId: string,
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'arc', {
      ...(options ?? {}),
      vertexIds: [startVertexId, endVertexId, centerVertexId],
    }),
    geometry: { kind: 'arc', center, radius, startAngle, endAngle },
  };
}

function fitSplinePayload(
  id: string,
  pointVertexIds: readonly string[],
  points: readonly Point[],
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'fitSpline', { ...(options ?? {}), vertexIds: pointVertexIds }),
    geometry: {
      kind: 'fitSpline',
      points,
      closed: false,
      startDerivative: { x: 1, y: 0 },
      endDerivative: { x: 0, y: 1 },
    },
  };
}

function pointPayload(
  id: string,
  vertexId: string,
  position: Point,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'point', { ...(options ?? {}), vertexIds: [vertexId] }),
    geometry: { kind: 'point', position },
  };
}

function textPayload(id: string, options?: EntityOptions): Record<string, unknown> {
  return {
    ...entityBase(id, 'text', { ...(options ?? {}), vertexIds: [] }),
    geometry: {
      kind: 'text',
      text: 'X',
      fontName: 'Arial',
      fontSize: 10,
      placement: {
        origin: { x: 0, y: 0 },
        width: 10,
        height: 5,
        rotation: 0,
      },
    },
  };
}

function imagePayload(id: string, options?: EntityOptions): Record<string, unknown> {
  return {
    ...entityBase(id, 'image', { ...(options ?? {}), vertexIds: [] }),
    geometry: {
      kind: 'image',
      imageRef: { id: 'img-1', status: 'resolved' },
      placement: {
        firstCorner: { x: 0, y: 0 },
        secondCorner: { x: 10, y: 5 },
      },
    },
  };
}

/** 白名单外曲线的简单几何（parser 合法、无 vertex）用于 kind 准入测试。 */
function unsupportedEntityPayload(kind: 'conic' | 'ellipse' | 'rectangle', id: string): Record<string, unknown> {
  const base = entityBase(id, kind);
  switch (kind) {
    case 'conic':
      return {
        ...base,
        geometry: {
          kind: 'conic',
          start: { x: 0, y: 0 },
          end: { x: 10, y: 5 },
          control: { x: 5, y: 10 },
          rho: 0.5,
        },
      };
    case 'ellipse':
      return {
        ...base,
        geometry: {
          kind: 'ellipse',
          center: { x: 0, y: 0 },
          majorRadius: 5,
          minorRadius: 3,
          rotation: 0,
        },
      };
    case 'rectangle':
      return {
        ...base,
        geometry: {
          kind: 'rectangle',
          firstCorner: { x: 0, y: 0 },
          secondCorner: { x: 10, y: 5 },
        },
      };
  }
}

function horizontalDimension(
  id: string,
  entityId: string,
  startVertexId: string,
  endVertexId: string,
  nominal: number,
): Record<string, unknown> {
  return {
    id,
    kind: 'dimension',
    origin: 'user',
    bindings: [
      { ref: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' }, role: 'point' },
    ],
    dimension: {
      subfamily: 'horizontal',
      driving: true,
      nominal: { value: nominal, unit: 'mm', dimension: { length: 1 } },
    },
  };
}

function design(
  entities: readonly unknown[],
  vertices: readonly unknown[],
  constraints: readonly unknown[] = [],
  externalRefs: readonly unknown[] = [],
): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId: SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash: DESIGN_HASH,
    journalSeq: 7,
    definition: {
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      plane: planePayload(),
      unitSystem: { length: 'mm', angle: 'rad' },
      entities,
      vertices,
      constraints,
      externalRefs,
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2EntityClassPlan');
  if (parsed.kind !== 'v2') throw new Error(`fixture must parse as v2 (${parsed.code})`);
  return parsed;
}

// --- supported fixtures -----------------------------------------------------

const LINE_ID = cid(10);
const LINE_START_ID = cid(11);
const LINE_END_ID = cid(12);
const LINE_DIMENSION_ID = cid(13);
const LINE_START: Point = { x: 0, y: 0 };
const LINE_END: Point = { x: 10, y: 0 };

function lineDesign(options?: {
  readonly entityClass?: string;
  readonly origin?: string;
  readonly externalRefId?: string;
  readonly withDimension?: boolean;
}): SketchDesignV2Read {
  return design(
    [linePayload(LINE_ID, LINE_START_ID, LINE_END_ID, LINE_START, LINE_END, {
      ...(options?.entityClass === undefined ? {} : { entityClass: options.entityClass }),
      ...(options?.origin === undefined ? {} : { origin: options.origin }),
      ...(options?.externalRefId === undefined ? {} : { externalRefId: options.externalRefId }),
    })],
    [
      vertexPayload(LINE_START_ID, LINE_ID, 'start', LINE_START),
      vertexPayload(LINE_END_ID, LINE_ID, 'end', LINE_END),
    ],
    options?.withDimension === true
      ? [horizontalDimension(LINE_DIMENSION_ID, LINE_ID, LINE_START_ID, LINE_END_ID, 10)]
      : [],
    options?.externalRefId === undefined ? [] : [externalRefPayload()],
  );
}

const CIRCLE_ID = cid(20);
const CIRCLE_CENTER_ID = cid(21);
const CIRCLE_CENTER: Point = { x: 5, y: 5 };
const CIRCLE_RADIUS = 4;

const ARC_ID = cid(30);
const ARC_START_ID = cid(31);
const ARC_END_ID = cid(32);
const ARC_CENTER_ID = cid(33);
const ARC_CENTER: Point = { x: 2, y: 3 };
const ARC_RADIUS = 5;
const ARC_START_ANGLE = 0.25;
const ARC_END_ANGLE = 2.5;

const SPLINE_ID = cid(40);
const SPLINE_V0 = cid(41);
const SPLINE_V1 = cid(42);
const SPLINE_V2 = cid(43);
const SPLINE_POINTS: readonly Point[] = [
  { x: -1, y: 1 },
  { x: 4, y: 2 },
  { x: 9, y: -3 },
];

/** canonical id 顺序：line(10) < circle(20) < arc(30) < fitSpline(40)。 */
const CANONICAL_CURVE_IDS = [LINE_ID, CIRCLE_ID, ARC_ID, SPLINE_ID];

function arcPoint(center: Point, radius: number, angle: number): Point {
  return {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * Math.sin(angle),
  };
}

/** line/circle/arc/fitSpline 四类白名单曲线，class 由参数统一给出。 */
function allCurvesDesign(entityClass: 'normal' | 'construction'): SketchDesignV2Read {
  return design(
    [
      linePayload(LINE_ID, LINE_START_ID, LINE_END_ID, LINE_START, LINE_END, { entityClass }),
      circlePayload(CIRCLE_ID, CIRCLE_CENTER_ID, CIRCLE_CENTER, CIRCLE_RADIUS, { entityClass }),
      arcPayload(
        ARC_ID,
        ARC_START_ID,
        ARC_END_ID,
        ARC_CENTER_ID,
        ARC_CENTER,
        ARC_RADIUS,
        ARC_START_ANGLE,
        ARC_END_ANGLE,
        { entityClass },
      ),
      fitSplinePayload(SPLINE_ID, [SPLINE_V0, SPLINE_V1, SPLINE_V2], SPLINE_POINTS, { entityClass }),
    ],
    [
      vertexPayload(LINE_START_ID, LINE_ID, 'start', LINE_START),
      vertexPayload(LINE_END_ID, LINE_ID, 'end', LINE_END),
      vertexPayload(CIRCLE_CENTER_ID, CIRCLE_ID, 'center', CIRCLE_CENTER),
      vertexPayload(
        ARC_START_ID,
        ARC_ID,
        'start',
        arcPoint(ARC_CENTER, ARC_RADIUS, ARC_START_ANGLE),
      ),
      vertexPayload(
        ARC_END_ID,
        ARC_ID,
        'end',
        arcPoint(ARC_CENTER, ARC_RADIUS, ARC_END_ANGLE),
      ),
      vertexPayload(ARC_CENTER_ID, ARC_ID, 'center', ARC_CENTER),
      vertexPayload(SPLINE_V0, SPLINE_ID, { fitPoint: 0 }, SPLINE_POINTS[0]!),
      vertexPayload(SPLINE_V1, SPLINE_ID, { fitPoint: 1 }, SPLINE_POINTS[1]!),
      vertexPayload(SPLINE_V2, SPLINE_ID, { fitPoint: 2 }, SPLINE_POINTS[2]!),
    ],
  );
}

/** line=normal、circle=construction：用于 mixed 选择的整批拒绝。 */
function mixedClassDesign(): SketchDesignV2Read {
  const base = allCurvesDesign('normal');
  return design(
    [
      base.definition.entities[0]!,
      circlePayload(CIRCLE_ID, CIRCLE_CENTER_ID, CIRCLE_CENTER, CIRCLE_RADIUS, {
        entityClass: 'construction',
      }),
      base.definition.entities[2]!,
      base.definition.entities[3]!,
    ],
    [...base.definition.vertices],
  );
}

// =============================================================================
// Helpers
// =============================================================================

const BATCH_ID = 's4c-entity-class-batch';

function expectOk(result: SketchV2EntityClassPlanResult): SketchV2EntityClassPlan {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`expected an ok entity-class plan, got ${result.issue.code}`);
  return result.plan;
}

function expectFailure(
  result: SketchV2EntityClassPlanResult,
  code: SketchV2EntityClassPlanIssueCode,
  reason?: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected a failed entity-class plan');
  expect(result.zeroWrite).toBe(true);
  expect(result.issue.code).toBe(code);
  if (reason !== undefined) expect(result.issue.reason).toBe(reason);
  expect('plan' in result).toBe(false);
}

type UpdateStep = Extract<SketchV2EntityClassPlan['steps'][number], { kind: 'updateEntity' }>;

function updateSteps(plan: SketchV2EntityClassPlan): readonly UpdateStep[] {
  return plan.steps.filter((step): step is UpdateStep => step.kind === 'updateEntity');
}

function entityById(designRead: SketchDesignV2Read, entityId: string): SketchEntityV2 {
  const entity = designRead.definition.entities.find(
    (candidate) => String(candidate.id) === entityId,
  );
  if (entity === undefined) throw new Error(`fixture entity ${entityId} is missing`);
  return entity;
}

function buildRequest(
  designRead: SketchDesignV2Read,
  plan: SketchV2EntityClassPlan,
): SketchEditRequestV2 {
  const builder = createSketchEditBatch(designRead, { batchId: BATCH_ID });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

// =============================================================================
// Success paths
// =============================================================================

describe('S4c-1 entity-class：成功的 normal↔construction 切换', () => {
  it('normal→construction：四类白名单曲线每实体一个 updateEntity，几何逐字节 unchanged', () => {
    const designRead = allCurvesDesign('normal');
    // 输入顺序故意打乱；输出必须是 canonical id 升序。
    const plan = expectOk(planSketchV2EntityClass(designRead, {
      entityIds: [SPLINE_ID, ARC_ID, LINE_ID, CIRCLE_ID],
      targetClass: 'construction',
    }));

    expect(plan.selectedEntityIds).toEqual(CANONICAL_CURVE_IDS);
    expect(plan.updatedEntityIds).toEqual(CANONICAL_CURVE_IDS);
    expect(plan.targetClass).toBe('construction');
    expect(plan.steps).toHaveLength(4);
    expect(updateSteps(plan)).toHaveLength(4);
    expect(plan.steps.every((step) => step.kind === 'updateEntity')).toBe(true);
    expect('idMap' in plan).toBe(false);

    updateSteps(plan).forEach((step, index) => {
      expect(step.entityId).toBe(CANONICAL_CURVE_IDS[index]);
      expect(step.entityClass).toBe('construction');
      const entity = entityById(designRead, step.entityId);
      // 几何只回传，不归一化/不重算：序列化逐字节一致。
      expect(JSON.stringify(step.geometry)).toBe(JSON.stringify(entity.geometry));
    });

    const request = buildRequest(designRead, plan);
    expect(request.ops).toHaveLength(4);
    expect(request.ops.every((op) => op.kind === 'updateEntity')).toBe(true);
    request.ops.forEach((op, index) => {
      if (op.kind !== 'updateEntity') throw new Error('expected updateEntity');
      expect(op.entityId).toBe(CANONICAL_CURVE_IDS[index]);
      expect(op.entityClass).toBe('construction');
      const entity = entityById(designRead, op.entityId);
      expect(JSON.stringify(op.geometry)).toBe(JSON.stringify(entity.geometry));
    });

    // 显式 round-trip：JSON 形态经 shared 严格 parser 复验，不依赖 builder 内部。
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2EntityClassPlan.roundTrip',
    );
    expect(roundTrip).toEqual(request);
  });

  it('construction→normal：显式目标 normal，几何/约束不变', () => {
    const designRead = allCurvesDesign('construction');
    const plan = expectOk(planSketchV2EntityClass(designRead, {
      entityIds: [LINE_ID, ARC_ID],
      targetClass: 'normal',
    }));

    expect(plan.selectedEntityIds).toEqual([LINE_ID, ARC_ID]);
    expect(plan.updatedEntityIds).toEqual([LINE_ID, ARC_ID]);
    expect(plan.targetClass).toBe('normal');
    for (const step of updateSteps(plan)) {
      expect(step.entityClass).toBe('normal');
      expect(JSON.stringify(step.geometry))
        .toBe(JSON.stringify(entityById(designRead, step.entityId).geometry));
    }

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual(['updateEntity', 'updateEntity']);
    expect(request.ops.map((op) => (op.kind === 'updateEntity' ? op.entityClass : undefined)))
      .toEqual(['normal', 'normal']);
  });

  it('选择顺序/批次不产生差异：固定 batchId 下 plan 与 request JSON 确定', () => {
    const designRead = allCurvesDesign('normal');
    const planA = expectOk(planSketchV2EntityClass(designRead, {
      entityIds: [SPLINE_ID, LINE_ID, ARC_ID, CIRCLE_ID],
      targetClass: 'construction',
    }));
    const planB = expectOk(planSketchV2EntityClass(designRead, {
      entityIds: [...CANONICAL_CURVE_IDS],
      targetClass: 'construction',
    }));

    expect(JSON.stringify(planA)).toBe(JSON.stringify(planB));
    expect(JSON.stringify(buildRequest(designRead, planA)))
      .toBe(JSON.stringify(buildRequest(designRead, planB)));
  });

  it('只发 updateEntity：无 create/constraint/delete/idMap；设计约束不被触碰', () => {
    const designRead = lineDesign({ withDimension: true });
    const plan = expectOk(planSketchV2EntityClass(designRead, {
      entityIds: [LINE_ID],
      targetClass: 'construction',
    }));
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps.every((step) => step.kind === 'updateEntity')).toBe(true);

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual(['updateEntity']);
    expect(request.ops.some((op) => op.kind === 'createEntity')).toBe(false);
    expect(request.ops.some((op) => op.kind === 'createConstraint')).toBe(false);
    expect(request.ops.some((op) => op.kind === 'updateConstraintDimension')).toBe(false);
    expect(request.ops.some((op) => op.kind === 'deleteEntity')).toBe(false);
    // 约束仍是设计事实（计划不携带任何约束写 op）。
    expect(designRead.definition.constraints.map((constraint) => String(constraint.id)))
      .toEqual([LINE_DIMENSION_ID]);
    expect(JSON.stringify(designRead.definition.constraints))
      .toBe(JSON.stringify(lineDesign({ withDimension: true }).definition.constraints));
  });
});

// =============================================================================
// Selection / admission failures
// =============================================================================

describe('S4c-1 entity-class：选择与准入 fail-closed（zero write）', () => {
  it('空选择 → invalid-selection（empty-selection）', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign(), { entityIds: [], targetClass: 'construction' }),
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'empty-selection',
    );
  });

  it('重复选中同一实体 → invalid-selection（duplicate-selection；不静默去重）', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign(), {
        entityIds: [LINE_ID, LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'duplicate-selection',
    );
  });

  it('非字符串/空字符串 id → invalid-selection（invalid-selection-id）', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign(), {
        entityIds: [LINE_ID, 123 as unknown as string],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'invalid-selection-id',
    );
    expectFailure(
      planSketchV2EntityClass(lineDesign(), {
        entityIds: ['', LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'invalid-selection-id',
    );
  });

  it('缺失实体 → missing-entity', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign(), {
        entityIds: [cid(500)],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-missing-entity',
      'missing-entity',
    );
  });

  it('point 明确不在本切片 → unsupported-kind（reason 区分 point）', () => {
    const pointId = cid(50);
    const vertexId = cid(51);
    const designRead = design(
      [pointPayload(pointId, vertexId, { x: 1, y: 2 })],
      [vertexPayload(vertexId, pointId, 'point', { x: 1, y: 2 })],
    );
    expectFailure(
      planSketchV2EntityClass(designRead, {
        entityIds: [pointId],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-unsupported-kind',
      'unsupported-kind',
    );
  });

  it.each(['conic', 'ellipse', 'rectangle'] as const)(
    '白名单外曲线 kind %s → unsupported-kind',
    (kind) => {
      const entityId = cid(200);
      const designRead = design([unsupportedEntityPayload(kind, entityId)], []);
      expectFailure(
        planSketchV2EntityClass(designRead, {
          entityIds: [entityId],
          targetClass: 'construction',
        }),
        'web-sketch-v2-edit/entity-class-unsupported-kind',
        'unsupported-kind',
      );
    },
  );

  it('externalRefId-bearing（user origin）→ external-reference', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign({ externalRefId: EXTERNAL_REF_ID }), {
        entityIds: [LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-external-reference',
      'external-reference',
    );
  });

  it('projected / imported（带 externalRefId）→ external-reference', () => {
    expectFailure(
      planSketchV2EntityClass(
        lineDesign({ origin: 'projected', externalRefId: EXTERNAL_REF_ID }),
        { entityIds: [LINE_ID], targetClass: 'construction' },
      ),
      'web-sketch-v2-edit/entity-class-external-reference',
      'projected-origin',
    );
    expectFailure(
      planSketchV2EntityClass(
        lineDesign({ origin: 'imported', externalRefId: EXTERNAL_REF_ID }),
        { entityIds: [LINE_ID], targetClass: 'construction' },
      ),
      'web-sketch-v2-edit/entity-class-external-reference',
      'imported-origin',
    );
  });

  it('relation 来源 → relation-product', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign({ origin: 'relation' }), {
        entityIds: [LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-relation-product',
      'relation-product',
    );
  });

  it('annotation class（line）→ annotation', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign({ entityClass: 'annotation' }), {
        entityIds: [LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-annotation',
      'annotation-class',
    );
  });

  it.each(['text', 'image'] as const)('annotation kind %s → annotation', (kind) => {
    const entityId = cid(300);
    const designRead = design(
      [kind === 'text' ? textPayload(entityId) : imagePayload(entityId)],
      [],
    );
    expectFailure(
      planSketchV2EntityClass(designRead, {
        entityIds: [entityId],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-annotation',
      'annotation-kind',
    );
  });

  it('constructor origin（决策包 D-S4C-03 允许）→ 成功切换，几何 unchanged', () => {
    const designRead = lineDesign({ origin: 'constructor' });
    const plan = expectOk(planSketchV2EntityClass(designRead, {
      entityIds: [LINE_ID],
      targetClass: 'construction',
    }));
    expect(plan.updatedEntityIds).toEqual([LINE_ID]);
    const step = updateSteps(plan)[0]!;
    expect(step.entityClass).toBe('construction');
    expect(JSON.stringify(step.geometry))
      .toBe(JSON.stringify(entityById(designRead, LINE_ID).geometry));
  });

  it('未知 origin → unsupported-origin（fail-closed；不猜来源）', () => {
    const base = lineDesign();
    const unknownOriginDesign = {
      ...base,
      definition: {
        ...base.definition,
        entities: base.definition.entities.map((entity) => ({
          ...entity,
          origin: 'system',
        })),
      },
    } as unknown as SketchDesignV2Read;
    expectFailure(
      planSketchV2EntityClass(unknownOriginDesign, {
        entityIds: [LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-unsupported-origin',
      'unsupported-origin',
    );
  });

  it('已处于目标 class → already-target（稳定失败，禁止静默 no-op）', () => {
    expectFailure(
      planSketchV2EntityClass(lineDesign({ entityClass: 'normal' }), {
        entityIds: [LINE_ID],
        targetClass: 'normal',
      }),
      'web-sketch-v2-edit/entity-class-already-target',
      'already-target',
    );
    expectFailure(
      planSketchV2EntityClass(allCurvesDesign('construction'), {
        entityIds: [LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-already-target',
      'already-target',
    );
  });

  it('混合选择含已处于目标 class 的实体 → 整批 already-target（不部分切换）', () => {
    expectFailure(
      planSketchV2EntityClass(mixedClassDesign(), {
        entityIds: [LINE_ID, CIRCLE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-already-target',
      'already-target',
    );
  });

  it('白名单曲线中的任一项失败 → 整批 zero write（不部分切换）', () => {
    const line = lineDesign();
    const relationEntityId = cid(600);
    const relationStartId = cid(601);
    const relationEndId = cid(602);
    const designRead = design(
      [
        ...line.definition.entities,
        linePayload(
          relationEntityId,
          relationStartId,
          relationEndId,
          { x: 20, y: 0 },
          { x: 30, y: 0 },
          { origin: 'relation' },
        ),
      ],
      [
        ...line.definition.vertices,
        vertexPayload(relationStartId, relationEntityId, 'start', { x: 20, y: 0 }),
        vertexPayload(relationEndId, relationEntityId, 'end', { x: 30, y: 0 }),
      ],
    );
    const result = planSketchV2EntityClass(designRead, {
      entityIds: [LINE_ID, relationEntityId],
      targetClass: 'construction',
    });
    expectFailure(
      result,
      'web-sketch-v2-edit/entity-class-relation-product',
      'relation-product',
    );
  });
});

// =============================================================================
// Malformed input / design
// =============================================================================

describe('S4c-1 entity-class：malformed input/design 稳定失败（不抛异常）', () => {
  const designRead = lineDesign();
  const call = (input: unknown): SketchV2EntityClassPlanResult =>
    planSketchV2EntityClass(designRead, input as never);

  it('undefined/null/非对象 input → invalid-input', () => {
    for (const input of [undefined, null, 42, 'entity-class', true, []]) {
      expectFailure(
        call(input),
        'web-sketch-v2-edit/entity-class-invalid-input',
        'invalid-input',
      );
    }
  });

  it('缺失/非数组 entityIds → invalid-selection', () => {
    expectFailure(
      call({ targetClass: 'construction' }),
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'invalid-selection',
    );
    expectFailure(
      call({ entityIds: LINE_ID, targetClass: 'construction' }),
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'invalid-selection',
    );
    expectFailure(
      call({ entityIds: null, targetClass: 'construction' }),
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'invalid-selection',
    );
  });

  it('缺失/非法 targetClass → invalid-input（invalid-target-class；不猜目标）', () => {
    for (const targetClass of [undefined, null, 'annotation', 'reference', 'Normal', '', 1, {}]) {
      expectFailure(
        call({ entityIds: [LINE_ID], targetClass }),
        'web-sketch-v2-edit/entity-class-invalid-input',
        'invalid-target-class',
      );
    }
  });

  it('损坏 design（无 entities 数组 / entity 形态非法）→ invalid-input', () => {
    expectFailure(
      planSketchV2EntityClass(undefined as never, {
        entityIds: [LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-invalid-input',
      'invalid-design',
    );
    const malformedDesign = {
      sketchId: SKETCH_ID,
      definition: { entities: [{ id: cid(999) }] },
    } as unknown as SketchDesignV2Read;
    expectFailure(
      planSketchV2EntityClass(malformedDesign, {
        entityIds: [cid(999)],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-invalid-input',
      'invalid-entity',
    );

    // entity.kind 与 geometry.kind 不一致：原样回传几何会制造矛盾更新 → fail-closed。
    const base = lineDesign();
    const mismatchedKindDesign = {
      ...base,
      definition: {
        ...base.definition,
        entities: base.definition.entities.map((entity) => ({
          ...entity,
          geometry: { kind: 'circle', center: { x: 0, y: 0 }, radius: 1 },
        })),
      },
    } as unknown as SketchDesignV2Read;
    expectFailure(
      planSketchV2EntityClass(mismatchedKindDesign, {
        entityIds: [LINE_ID],
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-invalid-input',
      'invalid-entity',
    );
  });
});

// =============================================================================
// Batch cap
// =============================================================================

describe('S4c-1 entity-class：批次上限', () => {
  /** 无顶点的最小 line（strict parser 允许 vertexIds: []）。 */
  function minimalLine(entityId: string, index: number): Record<string, unknown> {
    return {
      id: entityId,
      kind: 'line',
      class: 'normal',
      origin: 'user',
      vertexIds: [],
      geometry: {
        kind: 'line',
        start: { x: index, y: 0 },
        end: { x: index + 0.5, y: 0 },
      },
    };
  }

  it('选择去重后立即超过 SKETCH_EDIT_MAX_OPS_V2 → too-many-ops（先于实体解析）', () => {
    const entityIds = Array.from(
      { length: SKETCH_EDIT_MAX_OPS_V2 + 1 },
      (_, index) => cid(20_000 + index),
    );
    // 设计为空：若没有 early cap，会先报 missing-entity。
    expectFailure(
      planSketchV2EntityClass(design([], []), {
        entityIds,
        targetClass: 'construction',
      }),
      'web-sketch-v2-edit/entity-class-too-many-ops',
      'too-many-ops',
    );
  });

  it('恰好达到上限 → 成功，且每条实体恰好一个 updateEntity', () => {
    const entityIds = Array.from(
      { length: SKETCH_EDIT_MAX_OPS_V2 },
      (_, index) => cid(30_000 + index),
    );
    const designRead = design(
      entityIds.map((entityId, index) => minimalLine(entityId, index)),
      [],
    );
    const plan = expectOk(planSketchV2EntityClass(designRead, {
      entityIds: [...entityIds].reverse(),
      targetClass: 'construction',
    }));
    expect(plan.selectedEntityIds).toEqual(entityIds);
    expect(plan.steps).toHaveLength(SKETCH_EDIT_MAX_OPS_V2);
    expect(new Set(plan.updatedEntityIds).size).toBe(SKETCH_EDIT_MAX_OPS_V2);

    const request = buildRequest(designRead, plan);
    expect(request.ops).toHaveLength(SKETCH_EDIT_MAX_OPS_V2);
    expect(request.ops[0]).toMatchObject({ kind: 'updateEntity', entityId: entityIds[0] });
    expect(request.ops[request.ops.length - 1]).toMatchObject({
      kind: 'updateEntity',
      entityId: entityIds[entityIds.length - 1],
    });
  });
});

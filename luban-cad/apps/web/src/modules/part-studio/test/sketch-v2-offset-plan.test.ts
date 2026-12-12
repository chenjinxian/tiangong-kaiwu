/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer B（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.1/§7/§10）：
 * **单成员 Offset 纯规划器** E1 证据。
 *
 * 覆盖：
 * - line 3-op 成功（class 复制、平行 + line-line `minimumDistance`
 *   `two-entities` + 显式 driving），arc/circle 成功（同心 + radius `R±d`，
 *   arc 起止角保留）；
 * - 固定 batchId 下完整 op 顺序/opId/draftKey/key 集，并经
 *   `createSketchEditBatch` + `parseSketchEditRequestV2` 严格构建/round-trip；
 * - 失败矩阵（d<=tol、零长/非有限、半径坍缩、零扫角、external、relation、
 *   非 line/arc/circle、链/多成员、非法 side/draftKey）零 plan/零提交；
 * - 预览纯函数（`preview:` 占位 id、不改输入、不进步骤）。
 *
 * 本文件是 jsdom/纯逻辑 E1 证据，不是真栈求解/undo/冷开证据。
 */

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  type Quantity,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
  type SketchV2EditSuccessOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  applySketchV2EditPlan,
  commitSketchV2EditPlan,
} from '../internal/sketch-v2-edit-plan.js';
import {
  planSketchV2Offset,
  type SketchV2OffsetInput,
  type SketchV2OffsetPlan,
  type SketchV2OffsetPlanIssue,
} from '../internal/sketch-v2-offset-plan.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const lengthQuantity = (value: number): Quantity => ({
  value,
  unit: 'mm',
  dimension: { length: 1 },
});

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const EXTERNAL_PLANE_ID = cid(4);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

const LINE_ID = cid(10);
const LINE_START = cid(11);
const LINE_END = cid(12);
const ARC_ID = cid(20);
const ARC_START = cid(21);
const ARC_END = cid(22);
const ARC_CENTER = cid(23);
const CIRCLE_ID = cid(30);
const CIRCLE_CENTER = cid(31);
const POINT_ID = cid(40);
const POINT_VERTEX = cid(41);
const EXTERNAL_REF_ID = cid(70);

interface Point {
  readonly x: number;
  readonly y: number;
}

interface EntityOptions {
  readonly entityClass?: string;
  readonly origin?: string;
  readonly externalRefId?: string;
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
  return {
    id,
    ownerEntityId,
    role,
    nominal,
    nominalSource: 'user',
  };
}

function entityBase(id: string, kind: string, options?: EntityOptions): Record<string, unknown> {
  return {
    id,
    kind,
    class: options?.entityClass ?? 'normal',
    origin: options?.origin ?? 'user',
    ...(options?.externalRefId === undefined ? {} : { externalRefId: options.externalRefId }),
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
    ...entityBase(id, 'line', options),
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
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
    ...entityBase(id, 'arc', options),
    vertexIds: [startVertexId, endVertexId, centerVertexId],
    geometry: { kind: 'arc', center, radius, startAngle, endAngle },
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
    ...entityBase(id, 'circle', options),
    vertexIds: [centerVertexId],
    geometry: { kind: 'circle', center, radius },
  };
}

function pointPayload(
  id: string,
  vertexId: string,
  position: Point,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'point', options),
    vertexIds: [vertexId],
    geometry: { kind: 'point', position },
  };
}

function design(
  entities: readonly unknown[],
  vertices: readonly unknown[],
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
      constraints: [],
      externalRefs,
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2OffsetPlan');
  if (parsed.kind !== 'v2') {
    throw new Error(`fixture failed to parse: ${parsed.code}`);
  }
  return parsed;
}

function lineDesign(options?: EntityOptions): SketchDesignV2Read {
  return design(
    [linePayload(LINE_ID, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 }, options)],
    [
      vertexPayload(LINE_START, LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(LINE_END, LINE_ID, 'end', { x: 10, y: 0 }),
    ],
  );
}

function arcDesign(radius = 5): SketchDesignV2Read {
  return design(
    [arcPayload(
      ARC_ID,
      ARC_START,
      ARC_END,
      ARC_CENTER,
      { x: 0, y: 0 },
      radius,
      0,
      Math.PI / 2,
    )],
    [
      vertexPayload(ARC_START, ARC_ID, 'start', { x: radius, y: 0 }),
      vertexPayload(ARC_END, ARC_ID, 'end', { x: 0, y: radius }),
      vertexPayload(ARC_CENTER, ARC_ID, 'center', { x: 0, y: 0 }),
    ],
  );
}

function circleDesign(radius = 3): SketchDesignV2Read {
  return design(
    [circlePayload(CIRCLE_ID, CIRCLE_CENTER, { x: 1, y: 2 }, radius)],
    [vertexPayload(CIRCLE_CENTER, CIRCLE_ID, 'center', { x: 1, y: 2 })],
  );
}

function pointDesign(): SketchDesignV2Read {
  return design(
    [pointPayload(POINT_ID, POINT_VERTEX, { x: 0, y: 0 })],
    [vertexPayload(POINT_VERTEX, POINT_ID, 'point', { x: 0, y: 0 })],
  );
}

function projectedLineDesign(): SketchDesignV2Read {
  return design(
    [linePayload(
      LINE_ID,
      LINE_START,
      LINE_END,
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { origin: 'projected', externalRefId: EXTERNAL_REF_ID },
    )],
    [
      vertexPayload(LINE_START, LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(LINE_END, LINE_ID, 'end', { x: 10, y: 0 }),
    ],
    [externalRefPayload()],
  );
}

/** 结构性替换：失败分支 fixture（非严格解析；只验证规划器 fail-closed）。 */
function withEntity(
  designRead: SketchDesignV2Read,
  entity: Record<string, unknown>,
): SketchDesignV2Read {
  return {
    ...designRead,
    definition: {
      ...designRead.definition,
      entities: designRead.definition.entities.map((candidate) =>
        String(candidate.id) === String(entity.id)
          ? (entity as unknown as typeof candidate)
          : candidate,
      ),
    },
  };
}

function expectOk(result: ReturnType<typeof planSketchV2Offset>): SketchV2OffsetPlan {
  if (!result.ok) throw new Error(`expected ok plan, got ${result.issue.code}/${result.issue.reason}`);
  return result.plan;
}

function expectFailure(
  result: ReturnType<typeof planSketchV2Offset>,
  code: SketchV2OffsetPlanIssue['code'],
  reason?: string,
): SketchV2OffsetPlanIssue {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected failure');
  expect(result.issue.code).toBe(code);
  if (reason !== undefined) expect(result.issue.reason).toBe(reason);
  // 失败绝不携带 plan/preview（调用方因此零提交）。
  expect('plan' in result).toBe(false);
  return result.issue;
}

// =============================================================================
// Strict batch builder / commit capture
// =============================================================================

const BATCH_ID = 's4a-offset-batch';

function buildRequest(designRead: SketchDesignV2Read, plan: SketchV2OffsetPlan): SketchEditRequestV2 {
  const builder = createSketchEditBatch(designRead, { batchId: BATCH_ID });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

function successOutcome(designRead: SketchDesignV2Read): SketchV2EditSuccessOutcome {
  return {
    ok: true,
    sketchId: designRead.sketchId,
    sketchRevision: designRead.sketchRevision + 1,
    designHash: `sha256:${'b'.repeat(64)}`,
    journalSeq: designRead.journalSeq + 1,
    idMap: [] as readonly SketchEditIdMapEntryV2[],
    mergedIdMap: new Map(),
  };
}

interface CapturedSystem {
  readonly attempts: () => number;
  readonly sends: SketchEditRequestV2[];
  readonly system: {
    applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  };
}

function captureSystem(designRead: SketchDesignV2Read): CapturedSystem {
  let attempts = 0;
  const sends: SketchEditRequestV2[] = [];
  return {
    attempts: () => attempts,
    sends,
    system: {
      async applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome> {
        attempts += 1;
        const builder = createSketchEditBatch(designRead, { batchId: 's4a-offset-commit' });
        input(builder);
        sends.push(builder.build());
        return successOutcome(designRead);
      },
    },
  };
}

// =============================================================================
// Line success
// =============================================================================

describe('S4a Offset：line 单成员 3-op 成功', () => {
  it('geometry/constraints/class/dimension 确定性，严格 parser 通过', () => {
    const designRead = lineDesign();
    const plan = expectOk(planSketchV2Offset(designRead, {
      entityId: LINE_ID,
      distance: 2,
      side: 1,
    }));

    expect(plan.targetEntityId).toBe(LINE_ID);
    expect(plan.steps.map((step) => step.kind)).toEqual([
      'createEntity',
      'createConstraint',
      'createConstraint',
    ]);
    expect(plan.steps.map((step) => ('draftKey' in step ? step.draftKey : undefined))).toEqual([
      'v2offset:e1',
      'v2offset:c1',
      'v2offset:c2',
    ]);

    const create = plan.steps[0]!;
    if (create.kind !== 'createEntity') throw new Error('expected createEntity');
    expect(create.entityClass).toBe('normal');
    expect(create.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: 2 },
      end: { x: 10, y: 2 },
    });

    const parallel = plan.steps[1]!;
    if (parallel.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(parallel.constraintKind).toBe('parallel');
    expect(parallel.bindings).toEqual([
      { ref: { kind: 'entity', entityId: LINE_ID }, role: 'a' },
      { ref: { kind: 'draftEntity', draftKey: 'v2offset:e1' }, role: 'b' },
    ]);
    expect(parallel.dimension).toBeUndefined();

    const dimension = plan.steps[2]!;
    if (dimension.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(dimension.constraintKind).toBe('dimension');
    expect(dimension.bindings).toEqual([
      { ref: { kind: 'entity', entityId: LINE_ID }, role: 'a' },
      { ref: { kind: 'draftEntity', draftKey: 'v2offset:e1' }, role: 'b' },
    ]);
    expect(dimension.dimension).toEqual({
      subfamily: 'minimumDistance',
      driving: true,
      minimumDistanceForm: 'two-entities',
      nominal: lengthQuantity(2),
    });
    expect(dimension.dimension?.driving).toBe(true);
    expect(dimension.dimension?.minimumDistanceForm).toBe('two-entities');

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createConstraint',
      'createConstraint',
    ]);
    expect(request.ops.map((op) => op.opId)).toEqual([
      `${BATCH_ID}:op:1`,
      `${BATCH_ID}:op:2`,
      `${BATCH_ID}:op:3`,
    ]);
    expect(request.ops.map((op) => ('draftKey' in op ? op.draftKey : undefined))).toEqual([
      'v2offset:e1',
      'v2offset:c1',
      'v2offset:c2',
    ]);
    for (const op of request.ops) {
      expect(op.opId.startsWith(`${BATCH_ID}:op:`)).toBe(true);
    }
    expect(Object.keys(request.ops[0]!).sort()).toEqual([
      'draftKey',
      'entityClass',
      'geometry',
      'kind',
      'opId',
    ]);
    expect(Object.keys(request.ops[1]!).sort()).toEqual([
      'bindings',
      'constraintKind',
      'draftKey',
      'kind',
      'opId',
    ]);
    expect(Object.keys(request.ops[2]!).sort()).toEqual([
      'bindings',
      'constraintKind',
      'dimension',
      'draftKey',
      'kind',
      'opId',
    ]);
    expect(request.ops[0]).toMatchObject({
      kind: 'createEntity',
      draftKey: 'v2offset:e1',
      entityClass: 'normal',
      geometry: { kind: 'line', start: { x: 0, y: 2 }, end: { x: 10, y: 2 } },
    });
    expect(request.ops[2]).toMatchObject({
      kind: 'createConstraint',
      draftKey: 'v2offset:c2',
      constraintKind: 'dimension',
      dimension: {
        subfamily: 'minimumDistance',
        driving: true,
        minimumDistanceForm: 'two-entities',
        nominal: lengthQuantity(2),
      },
    });

    // 显式 round-trip：完整 JSON 经 shared 严格 parser 复验。
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2OffsetPlan.roundTrip',
    );
    expect(roundTrip).toEqual(request);
  });

  it('side=-1 走右法向；construction 源 class 复制到新实体', () => {
    const designRead = lineDesign({ entityClass: 'construction' });
    const plan = expectOk(planSketchV2Offset(designRead, {
      entityId: LINE_ID,
      distance: 2,
      side: -1,
    }));
    const create = plan.steps[0]!;
    if (create.kind !== 'createEntity') throw new Error('expected createEntity');
    expect(create.entityClass).toBe('construction');
    expect(create.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: -2 },
      end: { x: 10, y: -2 },
    });
    // 批次严格可构建。
    expect(buildRequest(designRead, plan).ops).toHaveLength(3);
  });

  it('可选 draftKeys 原样使用（仍保留 v2offset: 命名空间）', () => {
    const designRead = lineDesign();
    const plan = expectOk(planSketchV2Offset(designRead, {
      entityId: LINE_ID,
      distance: 1.5,
      side: 1,
      draftKeys: {
        entity: 'v2offset:custom-e',
        constraint: 'v2offset:custom-p',
        dimension: 'v2offset:custom-d',
      },
    }));
    expect(plan.steps.map((step) => ('draftKey' in step ? step.draftKey : undefined))).toEqual([
      'v2offset:custom-e',
      'v2offset:custom-p',
      'v2offset:custom-d',
    ]);
    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => ('draftKey' in op ? op.draftKey : undefined))).toEqual([
      'v2offset:custom-e',
      'v2offset:custom-p',
      'v2offset:custom-d',
    ]);
    const dimension = request.ops[2]!;
    if (dimension.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(dimension.dimension?.nominal).toEqual(lengthQuantity(1.5));
  });

  it('draftKey 200 字符可通过并严格构建；201 字符在规划阶段拒绝（Low 1）', () => {
    const designRead = lineDesign();
    // 9 字符命名空间 + 191 = 200（shared parseOpaqueKey 上限）。
    const key200 = `v2offset:${'k'.repeat(191)}`;
    expect(key200).toHaveLength(200);
    const okPlan = expectOk(planSketchV2Offset(designRead, {
      entityId: LINE_ID,
      distance: 1,
      side: 1,
      draftKeys: { entity: key200 },
    }));
    const request = buildRequest(designRead, okPlan);
    expect(request.ops[0]).toMatchObject({ draftKey: key200 });

    const key201 = `${key200}k`;
    expect(key201).toHaveLength(201);
    expectFailure(
      planSketchV2Offset(designRead, {
        entityId: LINE_ID,
        distance: 1,
        side: 1,
        draftKeys: { entity: key201 },
      }),
      'web-sketch-v2-edit/offset-invalid-draft-key',
      'oversized-draft-key',
    );
  });
});

// =============================================================================
// Arc / circle success
// =============================================================================

describe('S4a Offset：arc/circle 同心 + radius 成功', () => {
  it('arc：半径 R+d、起止角/扫掠方向保留，concentric + driving radius', () => {
    const designRead = arcDesign(5);
    const plan = expectOk(planSketchV2Offset(designRead, {
      entityId: ARC_ID,
      distance: 1,
      side: 1,
    }));

    const create = plan.steps[0]!;
    if (create.kind !== 'createEntity') throw new Error('expected createEntity');
    expect(create.entityClass).toBe('normal');
    expect(create.geometry).toEqual({
      kind: 'arc',
      center: { x: 0, y: 0 },
      radius: 6,
      startAngle: 0,
      endAngle: Math.PI / 2,
    });
    const geometry = create.geometry;
    if (geometry.kind !== 'arc') throw new Error('expected arc geometry');
    expect(geometry.startAngle).toBe(0);
    expect(geometry.endAngle).toBe(Math.PI / 2);

    const concentric = plan.steps[1]!;
    if (concentric.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(concentric.constraintKind).toBe('concentric');
    expect(concentric.bindings).toEqual([
      { ref: { kind: 'entity', entityId: ARC_ID }, role: 'a' },
      { ref: { kind: 'draftEntity', draftKey: 'v2offset:e1' }, role: 'b' },
    ]);

    const dimension = plan.steps[2]!;
    if (dimension.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(dimension.constraintKind).toBe('dimension');
    expect(dimension.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: 'v2offset:e1' }, role: 'curve' },
    ]);
    expect(dimension.dimension).toEqual({
      subfamily: 'radius',
      driving: true,
      nominal: lengthQuantity(6),
    });
    expect(dimension.dimension?.minimumDistanceForm).toBeUndefined();

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createConstraint',
      'createConstraint',
    ]);
    expect(request.ops[0]).toMatchObject({
      entityClass: 'normal',
      geometry: { kind: 'arc', radius: 6, startAngle: 0, endAngle: Math.PI / 2 },
    });
    expect(request.ops[2]).toMatchObject({
      constraintKind: 'dimension',
      dimension: {
        subfamily: 'radius',
        driving: true,
        nominal: lengthQuantity(6),
      },
    });
    parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2OffsetPlan.arcRoundTrip',
    );
  });

  it('circle：side=-1 得 R-d，concentric + driving radius', () => {
    const designRead = circleDesign(3);
    const plan = expectOk(planSketchV2Offset(designRead, {
      entityId: CIRCLE_ID,
      distance: 0.5,
      side: -1,
    }));
    const create = plan.steps[0]!;
    if (create.kind !== 'createEntity') throw new Error('expected createEntity');
    expect(create.entityClass).toBe('normal');
    expect(create.geometry).toEqual({
      kind: 'circle',
      center: { x: 1, y: 2 },
      radius: 2.5,
    });
    const dimension = plan.steps[2]!;
    if (dimension.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(dimension.dimension).toEqual({
      subfamily: 'radius',
      driving: true,
      nominal: lengthQuantity(2.5),
    });

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createConstraint',
      'createConstraint',
    ]);
    expect(request.ops[0]).toMatchObject({
      entityClass: 'normal',
      geometry: { kind: 'circle', center: { x: 1, y: 2 }, radius: 2.5 },
    });
    parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2OffsetPlan.circleRoundTrip',
    );
  });
});

// =============================================================================
// Failure matrix (zero plan / zero commit)
// =============================================================================

interface FailureCase {
  readonly name: string;
  readonly design: SketchDesignV2Read;
  readonly input: SketchV2OffsetInput;
  readonly code: SketchV2OffsetPlanIssue['code'];
  readonly reason: string;
}

function failureCases(): readonly FailureCase[] {
  const line = lineDesign();
  const arc = arcDesign(1);
  const circle = circleDesign(1);
  return [
    {
      name: 'd = 0',
      design: line,
      input: { entityId: LINE_ID, distance: 0, side: 1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'invalid-distance',
    },
    {
      name: 'd < 0（方向已由 side 编码）',
      design: line,
      input: { entityId: LINE_ID, distance: -1, side: 1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'invalid-distance',
    },
    {
      name: '非有限 d',
      design: line,
      input: { entityId: LINE_ID, distance: Number.NaN, side: 1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'non-finite-distance',
    },
    {
      name: '零长 line',
      design: withEntity(
        line,
        linePayload(LINE_ID, LINE_START, LINE_END, { x: 2, y: 2 }, { x: 2, y: 2 }),
      ),
      input: { entityId: LINE_ID, distance: 1, side: 1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'zero-length',
    },
    {
      name: '非有限 line 端点',
      design: withEntity(
        line,
        linePayload(LINE_ID, LINE_START, LINE_END, { x: Number.NaN, y: 0 }, { x: 10, y: 0 }),
      ),
      input: { entityId: LINE_ID, distance: 1, side: 1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'non-finite-geometry',
    },
    {
      name: 'arc 零扫角',
      design: withEntity(
        arc,
        arcPayload(ARC_ID, ARC_START, ARC_END, ARC_CENTER, { x: 0, y: 0 }, 1, 0.5, 0.5),
      ),
      input: { entityId: ARC_ID, distance: 0.25, side: 1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'zero-sweep',
    },
    {
      name: 'arc 半径坍缩 R-d<=tol',
      design: arc,
      input: { entityId: ARC_ID, distance: 1, side: -1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'radius-collapse',
    },
    {
      name: 'circle 半径坍缩 R-d<=tol',
      design: circle,
      input: { entityId: CIRCLE_ID, distance: 1, side: -1 },
      code: 'web-sketch-v2-edit/offset-degenerate',
      reason: 'radius-collapse',
    },
    {
      name: 'external/projected 源',
      design: projectedLineDesign(),
      input: { entityId: LINE_ID, distance: 1, side: 1 },
      code: 'web-sketch-v2-edit/external-reference',
      reason: 'external-reference',
    },
    {
      name: 'relation 源',
      design: withEntity(
        line,
        linePayload(LINE_ID, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 }, {
          origin: 'relation',
        }),
      ),
      input: { entityId: LINE_ID, distance: 1, side: 1 },
      code: 'web-sketch-v2-edit/relation-product-hidden',
      reason: 'relation-origin',
    },
    {
      name: 'constructor 源（仅 user 可偏移）',
      design: withEntity(
        line,
        linePayload(LINE_ID, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 }, {
          origin: 'constructor',
        }),
      ),
      input: { entityId: LINE_ID, distance: 1, side: 1 },
      code: 'web-sketch-v2-edit/offset-unsupported',
      reason: 'unsupported-origin',
    },
    {
      name: 'point 等不支持 kind',
      design: pointDesign(),
      input: { entityId: POINT_ID, distance: 1, side: 1 },
      code: 'web-sketch-v2-edit/offset-unsupported',
      reason: 'unsupported-kind',
    },
    {
      name: '链/多成员',
      design: line,
      input: {
        entityId: LINE_ID,
        distance: 1,
        side: 1,
        memberEntityIds: [LINE_ID, ARC_ID],
      },
      code: 'web-sketch-v2-edit/offset-unsupported',
      reason: 'chain-multi',
    },
    {
      name: '链成员与 entityId 不一致（单元素）',
      design: line,
      input: {
        entityId: LINE_ID,
        distance: 1,
        side: 0 as 1,
        memberEntityIds: [ARC_ID],
      },
      code: 'web-sketch-v2-edit/offset-unsupported',
      reason: 'chain-multi',
    },
    {
      name: '缺失实体',
      design: line,
      input: { entityId: cid(999), distance: 1, side: 1 },
      code: 'web-sketch-v2-edit/missing-entity',
      reason: 'missing-entity',
    },
    {
      name: '非法 side',
      design: line,
      input: { entityId: LINE_ID, distance: 1, side: 0 as 1 },
      code: 'web-sketch-v2-edit/offset-unsupported',
      reason: 'invalid-side',
    },
    {
      name: 'draftKey 命名空间非法',
      design: line,
      input: {
        entityId: LINE_ID,
        distance: 1,
        side: 1,
        draftKeys: { entity: 'e1' },
      },
      code: 'web-sketch-v2-edit/offset-invalid-draft-key',
      reason: 'invalid-draft-key',
    },
    {
      name: 'draftKey 重复',
      design: line,
      input: {
        entityId: LINE_ID,
        distance: 1,
        side: 1,
        draftKeys: { entity: 'v2offset:x', constraint: 'v2offset:x' },
      },
      code: 'web-sketch-v2-edit/offset-invalid-draft-key',
      reason: 'duplicate-draft-key',
    },
    {
      name: 'draftKey 超过 200 字符（parseOpaqueKey cap）',
      design: line,
      input: {
        entityId: LINE_ID,
        distance: 1,
        side: 1,
        draftKeys: { entity: `v2offset:${'x'.repeat(192)}` },
      },
      code: 'web-sketch-v2-edit/offset-invalid-draft-key',
      reason: 'oversized-draft-key',
    },
  ];
}

describe('S4a Offset：失败矩阵零 plan / 零提交', () => {
  it('每个失败用例返回稳定 code/reason，且不触发任何 applyV2Edit', async () => {
    for (const testCase of failureCases()) {
      const result = planSketchV2Offset(testCase.design, testCase.input);
      expectFailure(result, testCase.code, testCase.reason);

      // 失败时调用方不可能提交：只有 ok 才进入唯一提交助手。
      const captured = captureSystem(testCase.design);
      if (result.ok) {
        await commitSketchV2EditPlan(captured.system, result.plan);
      }
      expect(captured.attempts()).toBe(0);
      expect(captured.sends).toHaveLength(0);
    }
  });
});

// =============================================================================
// Preview purity
// =============================================================================

describe('S4a Offset：预览纯函数（preview: ids，不改输入）', () => {
  it('line 预览追加 preview entity/vertices/constraints，输入设计不变', () => {
    const designRead = lineDesign();
    const before = JSON.stringify(designRead);
    const plan = expectOk(planSketchV2Offset(designRead, {
      entityId: LINE_ID,
      distance: 2,
      side: 1,
    }));

    expect(JSON.stringify(designRead)).toBe(before);
    expect(plan.previewDesign).not.toBe(designRead);
    expect(plan.previewDesign.definition).not.toBe(designRead.definition);
    expect(plan.previewDesign.definition.entities).not.toBe(designRead.definition.entities);
    expect(plan.previewDesign.definition.vertices).not.toBe(designRead.definition.vertices);
    expect(plan.previewDesign.definition.constraints).not.toBe(designRead.definition.constraints);

    const entities = plan.previewDesign.definition.entities;
    expect(entities).toHaveLength(designRead.definition.entities.length + 1);
    const previewEntity = entities[entities.length - 1]!;
    expect(String(previewEntity.id)).toBe('preview:v2offset:e1');
    expect(String(previewEntity.id).startsWith('lbid_')).toBe(false);
    expect(previewEntity.class).toBe('normal');
    expect(previewEntity.origin).toBe('user');
    expect(previewEntity.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: 2 },
      end: { x: 10, y: 2 },
    });
    expect(previewEntity.vertexIds.map(String)).toEqual([
      'preview:v2offset:e1:start',
      'preview:v2offset:e1:end',
    ]);

    const previewVertices = plan.previewDesign.definition.vertices;
    expect(previewVertices).toHaveLength(designRead.definition.vertices.length + 2);
    expect(previewVertices.slice(designRead.definition.vertices.length).map((vertex) => ({
      id: String(vertex.id),
      ownerEntityId: String(vertex.ownerEntityId),
      role: vertex.role,
      nominal: vertex.nominal,
    }))).toEqual([
      {
        id: 'preview:v2offset:e1:start',
        ownerEntityId: 'preview:v2offset:e1',
        role: 'start',
        nominal: { x: 0, y: 2 },
      },
      {
        id: 'preview:v2offset:e1:end',
        ownerEntityId: 'preview:v2offset:e1',
        role: 'end',
        nominal: { x: 10, y: 2 },
      },
    ]);

    const constraints = plan.previewDesign.definition.constraints;
    expect(constraints).toHaveLength(designRead.definition.constraints.length + 2);
    const [parallelPreview, dimensionPreview] = constraints.slice(
      designRead.definition.constraints.length,
    );
    expect(String(parallelPreview!.id)).toBe('preview:v2offset:c1');
    expect(parallelPreview!.kind).toBe('parallel');
    expect(parallelPreview!.bindings).toEqual([
      { ref: { kind: 'entity', entityId: LINE_ID }, role: 'a' },
      { ref: { kind: 'entity', entityId: 'preview:v2offset:e1' }, role: 'b' },
    ]);
    expect(String(dimensionPreview!.id)).toBe('preview:v2offset:c2');
    expect(dimensionPreview!.kind).toBe('dimension');
    expect(dimensionPreview!.dimension).toEqual({
      subfamily: 'minimumDistance',
      driving: true,
      minimumDistanceForm: 'two-entities',
      nominal: lengthQuantity(2),
    });

    // 预览占位 id 永不进入计划步骤/请求。
    expect(JSON.stringify(plan.steps)).not.toContain('preview:');
    const request = buildRequest(designRead, plan);
    expect(JSON.stringify(request)).not.toContain('preview:');
  });

  it('arc 预览保留起止角并生成 center/start/end 顶点（R+d）', () => {
    const designRead = arcDesign(5);
    const plan = expectOk(planSketchV2Offset(designRead, {
      entityId: ARC_ID,
      distance: 1,
      side: 1,
    }));
    const entities = plan.previewDesign.definition.entities;
    const previewEntity = entities[entities.length - 1]!;
    expect(String(previewEntity.id)).toBe('preview:v2offset:e1');
    expect(previewEntity.geometry).toEqual({
      kind: 'arc',
      center: { x: 0, y: 0 },
      radius: 6,
      startAngle: 0,
      endAngle: Math.PI / 2,
    });
    const vertices = plan.previewDesign.definition.vertices.slice(
      designRead.definition.vertices.length,
    );
    expect(vertices.map((vertex) => String(vertex.id))).toEqual([
      'preview:v2offset:e1:center',
      'preview:v2offset:e1:start',
      'preview:v2offset:e1:end',
    ]);
    expect(vertices[1]!.nominal?.x).toBeCloseTo(6, 12);
    expect(vertices[1]!.nominal?.y).toBeCloseTo(0, 12);
    expect(vertices[2]!.nominal?.x).toBeCloseTo(0, 12);
    expect(vertices[2]!.nominal?.y).toBeCloseTo(6, 12);
    // 预览同样不进入批次。
    expect(JSON.stringify(plan.steps)).not.toContain('preview:');
  });
});

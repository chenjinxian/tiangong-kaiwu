/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer D（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.3/§7）：
 * 草图 v2 **line-line Fillet** 纯规划器 E1。
 *
 * 覆盖：
 * - N=0（坐标重合、无 coincident）与 N≥1（多条角点 coincident，按设计序
 *   全部删除、无关约束保留）两例的精确 op 顺序、`deletedConstraintIds`、
 *   `updateEntity` 裁剪几何、arc `entityClass:'normal'` + 顶点附件、tangent×2
 *   （entity 角色 target/curve）、radius 尺寸 `driving:true`；经
 *   `createSketchEditBatch().build()` 与 `parseSketchEditRequestV2` 严格复验。
 * - 失败矩阵：共享角点（shared-corner-unsupported）、度数≠2、显式 point
 *   角点、构造/relation 源（fillet-unsupported）、平行/共线、非法半径、切点
 *   越界（fillet-degenerate）。失败零批次/零发送（调用方门）。
 * - 预览纯函数：不修改输入设计；`preview:` 占位 id 绝不进入请求。
 *
 * 本文件是 jsdom/纯逻辑 E1 证据，不是真栈 UI/undo/冷开证据。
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
  planSketchV2Fillet,
  type SketchV2FilletPlanResult,
} from '../internal/sketch-v2-fillet-plan.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const lengthQuantity = (value: number): Quantity => ({
  value,
  unit: 'mm',
  dimension: { length: 1 },
});

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

const LINE_A = cid(100);
const A_START = cid(101);
const A_END = cid(102);
const LINE_B = cid(110);
const B_START = cid(111);
const B_END = cid(112);
const LINE_C = cid(120);
const C_START = cid(121);
const C_END = cid(122);
const POINT_ENTITY = cid(130);
const POINT_VERTEX = cid(131);
const SHARED_VERTEX = cid(140);
const CORNER_1 = cid(300);
const CORNER_2 = cid(301);
const UNRELATED_DIMENSION = cid(302);
const STRAY_COINCIDENT = cid(303);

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

function vertexPayload(
  id: string,
  ownerEntityId: string,
  role: unknown,
  nominal: Point,
  sharedOwners?: readonly { readonly entityId: string; readonly role: unknown }[],
): Record<string, unknown> {
  return {
    id,
    ownerEntityId,
    role,
    nominal,
    nominalSource: 'user',
    ...(sharedOwners === undefined ? {} : { sharedOwners }),
  };
}

function linePayload(
  id: string,
  startVertexId: string | readonly string[],
  endVertexId: string,
  start: Point,
  end: Point,
  options: { readonly class?: string; readonly origin?: string } = {},
): Record<string, unknown> {
  const vertexIds = typeof startVertexId === 'string'
    ? [startVertexId, endVertexId]
    : [...startVertexId, endVertexId];
  return {
    id,
    kind: 'line',
    class: options.class ?? 'normal',
    origin: options.origin ?? 'user',
    vertexIds,
    geometry: { kind: 'line', start, end },
  };
}

function vertexRef(entityId: string, vertexId: string, role: 'start' | 'end'): unknown {
  return { ref: { kind: 'vertex', entityId, vertexId, role }, role: 'point' };
}

function constraintPayload(
  id: string,
  kind: string,
  bindings: readonly unknown[],
  dimension?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id,
    kind,
    origin: 'user',
    bindings,
    ...(dimension === undefined ? {} : { dimension }),
  };
}

function design(
  entities: readonly unknown[],
  vertices: readonly unknown[],
  constraints: readonly unknown[] = [],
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
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2FilletPlan');
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as v2');
  return parsed;
}

function cornerVertices(): unknown[] {
  return [
    vertexPayload(A_START, LINE_A, 'start', { x: 0, y: 0 }),
    vertexPayload(A_END, LINE_A, 'end', { x: 10, y: 0 }),
    vertexPayload(B_START, LINE_B, 'start', { x: 0, y: 0 }),
    vertexPayload(B_END, LINE_B, 'end', { x: 0, y: 10 }),
  ];
}

function cornerEntities(): unknown[] {
  return [
    linePayload(LINE_A, A_START, A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
    linePayload(LINE_B, B_START, B_END, { x: 0, y: 0 }, { x: 0, y: 10 }),
  ];
}

/** N=0：坐标重合但无 coincident 约束。 */
function n0Design(): SketchDesignV2Read {
  return design(cornerEntities(), cornerVertices());
}

/** N≥1：两条恰绑 {vA,vB} 的 coincident（设计序 C1/C2）+ 一个无关尺寸。 */
function n1Design(): SketchDesignV2Read {
  return design(
    cornerEntities(),
    cornerVertices(),
    [
      constraintPayload(CORNER_1, 'coincident', [
        vertexRef(LINE_A, A_START, 'start'),
        vertexRef(LINE_B, B_START, 'start'),
      ]),
      constraintPayload(UNRELATED_DIMENSION, 'dimension', [
        vertexRef(LINE_A, A_END, 'end'),
        vertexRef(LINE_B, B_END, 'end'),
      ], { subfamily: 'horizontal', driving: true, nominal: lengthQuantity(10) }),
      constraintPayload(CORNER_2, 'coincident', [
        vertexRef(LINE_B, B_START, 'start'),
        vertexRef(LINE_A, A_START, 'start'),
      ]),
    ],
  );
}

function sharedCornerDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(LINE_A, SHARED_VERTEX, A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(LINE_B, SHARED_VERTEX, B_END, { x: 0, y: 0 }, { x: 0, y: 10 }),
    ],
    [
      vertexPayload(SHARED_VERTEX, LINE_A, 'start', { x: 0, y: 0 }, [
        { entityId: LINE_B, role: 'start' },
      ]),
      vertexPayload(A_END, LINE_A, 'end', { x: 10, y: 0 }),
      vertexPayload(B_END, LINE_B, 'end', { x: 0, y: 10 }),
    ],
  );
}

function thirdEndpointDesign(): SketchDesignV2Read {
  return design(
    [
      ...cornerEntities(),
      linePayload(LINE_C, C_START, C_END, { x: 0, y: 0 }, { x: -5, y: 5 }),
    ],
    [
      ...cornerVertices(),
      vertexPayload(C_START, LINE_C, 'start', { x: 0, y: 0 }),
      vertexPayload(C_END, LINE_C, 'end', { x: -5, y: 5 }),
    ],
  );
}

function explicitPointDesign(): SketchDesignV2Read {
  return design(
    [
      ...cornerEntities(),
      {
        id: POINT_ENTITY,
        kind: 'point',
        class: 'construction',
        origin: 'user',
        vertexIds: [POINT_VERTEX],
        geometry: { kind: 'point', position: { x: 0, y: 0 } },
      },
    ],
    [
      ...cornerVertices(),
      vertexPayload(POINT_VERTEX, POINT_ENTITY, 'point', { x: 0, y: 0 }),
    ],
  );
}

function constructionSourceDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(LINE_A, A_START, A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(LINE_B, B_START, B_END, { x: 0, y: 0 }, { x: 0, y: 10 }, { class: 'construction' }),
    ],
    cornerVertices(),
  );
}

function relationSourceDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(LINE_A, A_START, A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(LINE_B, B_START, B_END, { x: 0, y: 0 }, { x: 0, y: 10 }, { origin: 'relation' }),
    ],
    cornerVertices(),
  );
}

function collinearDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(LINE_A, A_START, A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(LINE_B, B_START, B_END, { x: 0, y: 0 }, { x: 5, y: 1e-9 }),
    ],
    cornerVertices(),
  );
}

/** 合成设计：`count` 条恰绑 {vA,vB} 的角点 coincident（仅用于批次上限测试）。 */
function manyCornerCoincidentDesign(count: number): SketchDesignV2Read {
  const constraints = Array.from({ length: count }, (_, index) =>
    constraintPayload(cid(1000 + index), 'coincident', [
      vertexRef(LINE_A, A_START, 'start'),
      vertexRef(LINE_B, B_START, 'start'),
    ]));
  return design(cornerEntities(), cornerVertices(), constraints);
}

function strayCornerConstraintDesign(): SketchDesignV2Read {
  return design(
    cornerEntities(),
    cornerVertices(),
    [constraintPayload(STRAY_COINCIDENT, 'coincident', [
      vertexRef(LINE_A, A_START, 'start'),
      vertexRef(LINE_A, A_END, 'end'),
    ])],
  );
}

function expectOk(result: SketchV2FilletPlanResult) {
  if (!result.ok) throw new Error(`expected ok plan, got ${result.issue.code}: ${result.issue.message}`);
  return result.plan;
}

function expectFailure(
  result: SketchV2FilletPlanResult,
  code: string,
): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.issue.code).toBe(code);
}

const BATCH_ID = 's4a-fillet-batch';

function buildRequest(designRead: SketchDesignV2Read, plan: ReturnType<typeof expectOk>): SketchEditRequestV2 {
  const builder: SketchEditBatchBuilder = createSketchEditBatch(designRead, { batchId: BATCH_ID });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

interface CapturedSystem {
  readonly attempts: () => number;
  readonly sends: SketchEditRequestV2[];
  readonly system: {
    applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  };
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

function captureSystem(designRead: SketchDesignV2Read): CapturedSystem {
  let attempts = 0;
  const sends: SketchEditRequestV2[] = [];
  return {
    attempts: () => attempts,
    sends,
    system: {
      async applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome> {
        attempts += 1;
        const builder = createSketchEditBatch(designRead, { batchId: 's4a-fillet-commit' });
        input(builder);
        sends.push(builder.build());
        return successOutcome(designRead);
      },
    },
  };
}

async function commitOnlyIfPlanned(
  result: SketchV2FilletPlanResult,
  system: CapturedSystem['system'],
) {
  return result.ok ? commitSketchV2EditPlan(system, result.plan) : undefined;
}

describe('S4a Fillet：成功计划（N=0 / N≥1）', () => {
  it('N=0：update A/B → arc(normal+attachments) → tangent×2 → radius，严格 parser 通过', () => {
    const designRead = n0Design();
    const plan = expectOk(planSketchV2Fillet(designRead, { lineAId: LINE_A, lineBId: LINE_B, radius: 2 }));

    expect(plan.report).toMatchObject({
      tool: 'fillet',
      lineAId: LINE_A,
      lineBId: LINE_B,
      radius: 2,
      deletedConstraintIds: [],
      createdDraftKeys: ['v2fillet:a1'],
    });

    expect(plan.steps.map((step) => step.kind)).toEqual([
      'updateEntity',
      'updateEntity',
      'createEntity',
      'createConstraint',
      'createConstraint',
      'createConstraint',
    ]);
    const updateA = plan.steps[0]!;
    if (updateA.kind !== 'updateEntity' || updateA.geometry.kind !== 'line') {
      throw new Error('expected updateEntity line A');
    }
    expect(updateA.entityId).toBe(LINE_A);
    expect(updateA.geometry.start.x).toBeCloseTo(2, 12);
    expect(updateA.geometry.start.y).toBeCloseTo(0, 12);
    expect(updateA.geometry.end).toEqual({ x: 10, y: 0 });
    const updateB = plan.steps[1]!;
    if (updateB.kind !== 'updateEntity' || updateB.geometry.kind !== 'line') {
      throw new Error('expected updateEntity line B');
    }
    expect(updateB.entityId).toBe(LINE_B);
    expect(updateB.geometry.start.x).toBeCloseTo(0, 12);
    expect(updateB.geometry.start.y).toBeCloseTo(2, 12);
    expect(updateB.geometry.end).toEqual({ x: 0, y: 10 });

    const arcStep = plan.steps[2]!;
    if (arcStep.kind !== 'createEntity') throw new Error('expected createEntity');
    expect(arcStep).toMatchObject({ draftKey: 'v2fillet:a1', entityClass: 'normal' });
    expect(arcStep.geometry.kind).toBe('arc');
    if (arcStep.geometry.kind === 'arc') {
      expect(arcStep.geometry.center.x).toBeCloseTo(2, 12);
      expect(arcStep.geometry.center.y).toBeCloseTo(2, 12);
      expect(arcStep.geometry.radius).toBe(2);
      expect(arcStep.geometry.startAngle).toBeCloseTo(-Math.PI / 2, 12);
      expect(arcStep.geometry.endAngle).toBeCloseTo(-Math.PI, 12);
      // 弧端点 = 两切点（闭合由共享顶点附件保证）。
      const start = {
        x: arcStep.geometry.center.x + 2 * Math.cos(arcStep.geometry.startAngle),
        y: arcStep.geometry.center.y + 2 * Math.sin(arcStep.geometry.startAngle),
      };
      const end = {
        x: arcStep.geometry.center.x + 2 * Math.cos(arcStep.geometry.endAngle),
        y: arcStep.geometry.center.y + 2 * Math.sin(arcStep.geometry.endAngle),
      };
      expect(start.x).toBeCloseTo(2, 9);
      expect(start.y).toBeCloseTo(0, 9);
      expect(end.x).toBeCloseTo(0, 9);
      expect(end.y).toBeCloseTo(2, 9);
    }
    expect(arcStep.vertexAttachments).toEqual([
      {
        role: 'start',
        target: { kind: 'vertex', entityId: LINE_A, vertexId: A_START, role: 'start' },
      },
      {
        role: 'end',
        target: { kind: 'vertex', entityId: LINE_B, vertexId: B_START, role: 'start' },
      },
    ]);

    const tangentA = plan.steps[3]!;
    if (tangentA.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(tangentA).toMatchObject({
      draftKey: 'v2fillet:t1',
      constraintKind: 'tangent',
      bindings: [
        { ref: { kind: 'draftEntity', draftKey: 'v2fillet:a1' }, role: 'target' },
        { ref: { kind: 'entity', entityId: LINE_A }, role: 'curve' },
      ],
    });
    expect(tangentA.dimension).toBeUndefined();

    const tangentB = plan.steps[4]!;
    if (tangentB.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(tangentB).toMatchObject({
      draftKey: 'v2fillet:t2',
      constraintKind: 'tangent',
      bindings: [
        { ref: { kind: 'draftEntity', draftKey: 'v2fillet:a1' }, role: 'target' },
        { ref: { kind: 'entity', entityId: LINE_B }, role: 'curve' },
      ],
    });

    const radius = plan.steps[5]!;
    if (radius.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(radius).toMatchObject({
      draftKey: 'v2fillet:r1',
      constraintKind: 'dimension',
      bindings: [{ ref: { kind: 'draftEntity', draftKey: 'v2fillet:a1' }, role: 'curve' }],
      dimension: {
        subfamily: 'radius',
        driving: true,
        nominal: { value: 2, unit: 'mm', dimension: { length: 1 } },
      },
    });
    expect(radius.dimension?.driving).toBe(true);

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual([
      'updateEntity',
      'updateEntity',
      'createEntity',
      'createConstraint',
      'createConstraint',
      'createConstraint',
    ]);
    expect(request.ops.map((op) => op.opId)).toEqual([
      `${BATCH_ID}:op:1`,
      `${BATCH_ID}:op:2`,
      `${BATCH_ID}:op:3`,
      `${BATCH_ID}:op:4`,
      `${BATCH_ID}:op:5`,
      `${BATCH_ID}:op:6`,
    ]);
    // 严格 parser 显式 round-trip（不依赖 builder.build 内部调用）。
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2FilletPlan.roundTrip',
    );
    expect(roundTrip).toEqual(request);
    // 预览占位 id 绝不进入请求。
    expect(JSON.stringify(request)).not.toContain('preview:');
  });

  it('N≥1：先按设计序删除全部角点 coincident，再裁剪/建弧；无关约束保留', () => {
    const designRead = n1Design();
    const plan = expectOk(planSketchV2Fillet(designRead, { lineAId: LINE_A, lineBId: LINE_B, radius: 2 }));

    expect(plan.report.deletedConstraintIds).toEqual([CORNER_1, CORNER_2]);
    expect(plan.steps.map((step) => step.kind)).toEqual([
      'deleteConstraint',
      'deleteConstraint',
      'updateEntity',
      'updateEntity',
      'createEntity',
      'createConstraint',
      'createConstraint',
      'createConstraint',
    ]);
    expect(plan.steps[0]).toEqual({ kind: 'deleteConstraint', constraintId: CORNER_1 });
    expect(plan.steps[1]).toEqual({ kind: 'deleteConstraint', constraintId: CORNER_2 });
    // 无关约束不在删除列表、预览中保留。
    expect(plan.report.deletedConstraintIds).not.toContain(UNRELATED_DIMENSION);
    const previewConstraintIds = plan.previewDesign.definition.constraints.map((constraint) => String(constraint.id));
    expect(previewConstraintIds).toEqual([UNRELATED_DIMENSION]);

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual([
      'deleteConstraint',
      'deleteConstraint',
      'updateEntity',
      'updateEntity',
      'createEntity',
      'createConstraint',
      'createConstraint',
      'createConstraint',
    ]);
    const deleteOps = request.ops.slice(0, 2);
    expect(deleteOps).toEqual([
      { kind: 'deleteConstraint', opId: `${BATCH_ID}:op:1`, constraintId: CORNER_1 },
      { kind: 'deleteConstraint', opId: `${BATCH_ID}:op:2`, constraintId: CORNER_2 },
    ]);
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2FilletPlan.n1.roundTrip',
    );
    expect(roundTrip).toEqual(request);
  });

  it('预览：不修改输入设计；update 反映裁剪、追加 preview 占位实体', () => {
    const designRead = n0Design();
    const before = JSON.stringify(designRead);
    const plan = expectOk(planSketchV2Fillet(designRead, { lineAId: LINE_A, lineBId: LINE_B, radius: 2 }));
    expect(JSON.stringify(designRead)).toBe(before);

    expect(plan.previewDesign).not.toBe(designRead);
    const previewEntities = plan.previewDesign.definition.entities;
    expect(previewEntities).toHaveLength(3);
    const previewA = previewEntities[0]!;
    if (previewA.kind !== 'line' || previewA.geometry.kind !== 'line') {
      throw new Error('expected preview line A');
    }
    expect(String(previewA.id)).toBe(LINE_A);
    expect(previewA.geometry.start.x).toBeCloseTo(2, 12);
    expect(previewA.geometry.start.y).toBeCloseTo(0, 12);
    expect(previewA.geometry.end).toEqual({ x: 10, y: 0 });
    const previewB = previewEntities[1]!;
    if (previewB.kind !== 'line' || previewB.geometry.kind !== 'line') {
      throw new Error('expected preview line B');
    }
    expect(String(previewB.id)).toBe(LINE_B);
    expect(previewB.geometry.start.x).toBeCloseTo(0, 12);
    expect(previewB.geometry.start.y).toBeCloseTo(2, 12);
    expect(previewB.geometry.end).toEqual({ x: 0, y: 10 });
    expect(String(previewEntities[2]!.id)).toBe('preview:v2fillet:a1');
    expect(previewEntities[2]!.class).toBe('normal');
    const vertexNominals = plan.previewDesign.definition.vertices.map((vertex) => vertex.nominal);
    expect(vertexNominals[0]!.x).toBeCloseTo(2, 12);
    expect(vertexNominals[0]!.y).toBeCloseTo(0, 12);
    expect(vertexNominals[2]!.x).toBeCloseTo(0, 12);
    expect(vertexNominals[2]!.y).toBeCloseTo(2, 12);
  });

  it('一次确认 = 一次 applyV2Edit（一批 = 一次 undo）', async () => {
    const designRead = n1Design();
    const plan = expectOk(planSketchV2Fillet(designRead, { lineAId: LINE_A, lineBId: LINE_B, radius: 2 }));
    const captured = captureSystem(designRead);
    const result = await commitOnlyIfPlanned({ ok: true, plan }, captured.system);
    if (result === undefined) throw new Error('expected a commit result');
    expect(result.ok).toBe(true);
    expect(captured.attempts()).toBe(1);
    expect(captured.sends).toHaveLength(1);
    expect(captured.sends[0]!.ops).toHaveLength(8);
  });
});

describe('S4a Fillet：批次上限预检（含 deleteConstraint 步，Low 2）', () => {
  it('995 条角点 coincident → 1001 op 超过上限：稳定 too-many-ops、零批次', async () => {
    const designRead = manyCornerCoincidentDesign(995);
    const before = JSON.stringify(designRead);
    const result = planSketchV2Fillet(designRead, { lineAId: LINE_A, lineBId: LINE_B, radius: 2 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue.code).toBe('web-sketch-v2-edit/too-many-ops');
      expect(result.issue.reason).toBe('tooManyOps');
    }
    expect(JSON.stringify(designRead)).toBe(before);
    const captured = captureSystem(designRead);
    expect(await commitOnlyIfPlanned(result, captured.system)).toBeUndefined();
    expect(captured.attempts()).toBe(0);
    expect(captured.sends).toHaveLength(0);
  });

  it('994 条角点 coincident → 恰 1000 op 允许，build/严格 parser 通过', () => {
    const designRead = manyCornerCoincidentDesign(994);
    const plan = expectOk(planSketchV2Fillet(designRead, { lineAId: LINE_A, lineBId: LINE_B, radius: 2 }));
    expect(plan.steps).toHaveLength(1000);
    expect(plan.report.deletedConstraintIds).toHaveLength(994);
    const request = buildRequest(designRead, plan);
    expect(request.ops).toHaveLength(1000);
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2FilletPlan.maxOps.roundTrip',
    );
    expect(roundTrip).toEqual(request);
  });
});

describe('S4a Fillet：失败矩阵（稳定码、零批次/零发送）', () => {
  const cases: readonly {
    readonly name: string;
    readonly design: () => SketchDesignV2Read;
    readonly lineAId?: string;
    readonly lineBId?: string;
    readonly radius?: number;
    readonly code: string;
  }[] = [
    {
      name: '共享顶点角点（owner 数 2）',
      design: sharedCornerDesign,
      code: 'web-sketch-v2-edit/shared-corner-unsupported',
    },
    {
      name: '度数≠2（第三曲线端点）',
      design: thirdEndpointDesign,
      code: 'web-sketch-v2-edit/fillet-unsupported',
    },
    {
      name: '显式 point 角点',
      design: explicitPointDesign,
      code: 'web-sketch-v2-edit/fillet-unsupported',
    },
    {
      name: 'construction 源线',
      design: constructionSourceDesign,
      code: 'web-sketch-v2-edit/fillet-unsupported',
    },
    {
      name: 'relation 源线',
      design: relationSourceDesign,
      code: 'web-sketch-v2-edit/fillet-unsupported',
    },
    {
      name: '平行/共线退化',
      design: collinearDesign,
      code: 'web-sketch-v2-edit/fillet-degenerate',
    },
    {
      name: '角点 coincident 不是恰绑 {vA,vB}',
      design: strayCornerConstraintDesign,
      code: 'web-sketch-v2-edit/fillet-unsupported',
    },
    {
      name: '非法半径 0',
      design: n0Design,
      radius: 0,
      code: 'web-sketch-v2-edit/fillet-degenerate',
    },
    {
      name: '非法半径 NaN',
      design: n0Design,
      radius: Number.NaN,
      code: 'web-sketch-v2-edit/fillet-degenerate',
    },
    {
      name: '切点越界（半径过大）',
      design: n0Design,
      radius: 20,
      code: 'web-sketch-v2-edit/fillet-degenerate',
    },
    {
      name: '缺失实体',
      design: n0Design,
      lineBId: LINE_C,
      code: 'web-sketch-v2-edit/fillet-unsupported',
    },
    {
      name: '同一实体',
      design: n0Design,
      lineBId: LINE_A,
      code: 'web-sketch-v2-edit/fillet-unsupported',
    },
  ];

  for (const testCase of cases) {
    it(testCase.name, async () => {
      const designRead = testCase.design();
      const before = JSON.stringify(designRead);
      const result = planSketchV2Fillet(designRead, {
        lineAId: testCase.lineAId ?? LINE_A,
        lineBId: testCase.lineBId ?? LINE_B,
        radius: testCase.radius ?? 2,
      });
      expectFailure(result, testCase.code);
      // 纯规划器：失败不修改设计、不产生批次。
      expect(JSON.stringify(designRead)).toBe(before);
      if (!result.ok) expect(result.issue.messageKey).toBeTruthy();
      const captured = captureSystem(designRead);
      const commitResult = await commitOnlyIfPlanned(result, captured.system);
      expect(commitResult).toBeUndefined();
      expect(captured.attempts()).toBe(0);
      expect(captured.sends).toHaveLength(0);
    });
  }
});

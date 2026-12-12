/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W08（默认 off）：草图 v2 Trim / Extend / Split 的纯计划、批次结构与
 * 唯一提交助手测试。零 RPC/零 store：只断言计划、严格可解析的批次与稳定失败。
 *
 * 覆盖：
 * - 分派门（off/shadow/v2 mode off/无设计 → legacy；active pin 不一致/非法帧 →
 *   blocked 零写）；
 * - 拓扑保持 line trim/extend：仅 updateEntity、entity/vertex ID 保留、共享
 *   端点 all-owner 同批；
 * - 拓扑变化：中间段 trim（退役+两段新建）、circle→arc（退役/new arc/
 *   lineage/约束删除报告）、split line/arc/circle（共享断点 draftVertex）；
 * - 受影响约束显式删除并报告；仅 coincident 连接的端点 fail-closed；
 * - 非法 kind/非有限/退化/split 点数失败零写；
 * - 预览零写（plan 纯函数产出占位预览，不入批次）；
 * - 一次确认 = 一次 applyV2Edit = 一个批次（undo 单批次）；
 * - 服务端失败/传输异常：稳定失败，零重试/零部分写。
 *
 * 本文件是 jsdom/纯逻辑证据，不是真栈 UI/undo/冷开证据。
 */

import { describe, expect, it } from 'vitest';
import {
  assembleSketchProfileChains,
  computeSketchRegionSignatureFromLoopRefs,
  parseSketchDesignReadResultV2,
  parseSketchV2OutputReadResultV1,
  type SketchConstraintId,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
  type SketchProfileEdgeInput,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
  type SketchV2EditSuccessOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  applySketchV2ToolPlan,
  commitSketchV2ToolPlan,
  planSketchV2Extend,
  planSketchV2Split,
  planSketchV2Trim,
  resolveSketchV2EditToolGate,
  resolveSketchV2ExtendEndpointMergeMode,
  sketchV2EditToolIssueToast,
  sketchV2ToolUnsupportedTargetIssue,
  type SketchV2ToolPlan,
  type SketchV2ToolPlanResult,
  type SketchV2ToolPlanStep,
} from '../internal/sketch-v2-edit-tools.js';
import { buildSketchV2OutputView } from '../internal/sketch-v2-output-ui.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const quantity = (value: number): Record<string, unknown> => ({
  value,
  unit: 'mm',
  dimension: { length: 1 },
});

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const ACTIVE_SKETCH_ID = 'sketch-element-edit-tools';
const OTHER_ACTIVE_SKETCH_ID = 'sketch-element-other';

interface Point {
  readonly x: number;
  readonly y: number;
}

function planePayload(frame?: Record<string, unknown>): Record<string, unknown> {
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
    resolvedFrame: frame ?? {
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
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
  };
}

function circlePayload(
  id: string,
  centerVertexId: string,
  center: Point,
  radius: number,
): Record<string, unknown> {
  return {
    id,
    kind: 'circle',
    class: 'normal',
    origin: 'user',
    vertexIds: [centerVertexId],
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
): Record<string, unknown> {
  return {
    id,
    kind: 'arc',
    class: 'normal',
    origin: 'user',
    vertexIds: [startVertexId, endVertexId, centerVertexId],
    geometry: { kind: 'arc', center, radius, startAngle, endAngle },
  };
}

function fitSplinePayload(
  id: string,
  pointVertexIds: readonly string[],
  points: readonly Point[],
): Record<string, unknown> {
  return {
    id,
    kind: 'fitSpline',
    class: 'normal',
    origin: 'user',
    vertexIds: pointVertexIds,
    geometry: { kind: 'fitSpline', points, closed: false },
  };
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
  frame?: Record<string, unknown>,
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
      plane: planePayload(frame),
      unitSystem: { length: 'mm', angle: 'rad' },
      entities,
      vertices,
      constraints,
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2EditTools');
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as v2');
  return parsed;
}

function expectOk(result: SketchV2ToolPlanResult): SketchV2ToolPlan {
  if (!result.ok) throw new Error(`expected ok plan, got ${result.issue.code}`);
  return result.plan;
}

function updateSteps(plan: SketchV2ToolPlan): Extract<SketchV2ToolPlanStep, { kind: 'updateEntity' }>[] {
  return plan.steps.filter(
    (step): step is Extract<SketchV2ToolPlanStep, { kind: 'updateEntity' }> => step.kind === 'updateEntity',
  );
}

function mergeSteps(plan: SketchV2ToolPlan): Extract<SketchV2ToolPlanStep, { kind: 'mergeVertices' }>[] {
  return plan.steps.filter(
    (step): step is Extract<SketchV2ToolPlanStep, { kind: 'mergeVertices' }> => step.kind === 'mergeVertices',
  );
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
  readonly calls: SketchEditRequestV2[];
  readonly system: {
    applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  };
}

function captureSystem(
  designRead: SketchDesignV2Read,
  outcome?: (request: SketchEditRequestV2) => SketchV2EditOutcome,
): CapturedSystem {
  const calls: SketchEditRequestV2[] = [];
  return {
    calls,
    system: {
      async applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome> {
        const builder = createSketchEditBatch(designRead);
        input(builder);
        const request = builder.build();
        calls.push(request);
        return outcome === undefined ? successOutcome(designRead) : outcome(request);
      },
    },
  };
}

// =============================================================================
// Gate
// =============================================================================

describe('C2-W08 分派门：only active v2 design + editor enforce uses v2', () => {
  const empty = design([], []);

  it('editor off/shadow、v2 mode off、无 v2 设计视图 → legacy（v1 逐字不变）', () => {
    const base = {
      v2Mode: 'enforce' as const,
      designView: { design: empty, activeSketchId: ACTIVE_SKETCH_ID },
      activeSketchId: ACTIVE_SKETCH_ID,
    };
    expect(resolveSketchV2EditToolGate({ ...base, editorMode: 'off' }).kind).toBe('legacy');
    expect(resolveSketchV2EditToolGate({ ...base, editorMode: 'shadow' }).kind).toBe('legacy');
    expect(resolveSketchV2EditToolGate({
      editorMode: 'enforce',
      v2Mode: 'off',
      designView: { design: empty, activeSketchId: ACTIVE_SKETCH_ID },
      activeSketchId: ACTIVE_SKETCH_ID,
    }).kind).toBe('legacy');
    expect(resolveSketchV2EditToolGate({
      editorMode: 'enforce',
      v2Mode: 'enforce',
      activeSketchId: ACTIVE_SKETCH_ID,
    }).kind).toBe('legacy');
  });

  it('active pin 一致 → v2 + 严格帧；不一致 → blocked/write-target-changed（零写）', () => {
    const gate = resolveSketchV2EditToolGate({
      editorMode: 'enforce',
      v2Mode: 'enforce',
      designView: { design: empty, activeSketchId: ACTIVE_SKETCH_ID },
      activeSketchId: ACTIVE_SKETCH_ID,
    });
    expect(gate.kind).toBe('v2');
    if (gate.kind !== 'v2') return;
    expect(gate.activeSketchId).toBe(ACTIVE_SKETCH_ID);
    expect(gate.frame.origin).toEqual({ x: 0, y: 0, z: 0 });

    const blocked = resolveSketchV2EditToolGate({
      editorMode: 'enforce',
      v2Mode: 'enforce',
      designView: { design: empty, activeSketchId: ACTIVE_SKETCH_ID },
      activeSketchId: OTHER_ACTIVE_SKETCH_ID,
    });
    expect(blocked.kind).toBe('blocked');
    if (blocked.kind === 'blocked') {
      expect(blocked.issue.code).toBe('web-sketch-v2-edit/write-target-changed');
      expect(blocked.issue.messageKey).toBe('partStudio.sketch.dragV2.writeTargetChanged');
    }
  });

  it('设计帧非正交 → blocked/invalid-frame（不猜 XY 缺省）', () => {
    const skewed = design([], [], [], {
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 1, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    });
    const blocked = resolveSketchV2EditToolGate({
      editorMode: 'enforce',
      v2Mode: 'enforce',
      designView: { design: skewed, activeSketchId: ACTIVE_SKETCH_ID },
      activeSketchId: ACTIVE_SKETCH_ID,
    });
    expect(blocked.kind).toBe('blocked');
    if (blocked.kind === 'blocked')
      expect(blocked.issue.code).toBe('web-sketch-v2-edit/invalid-frame');
  });
});

// =============================================================================
// Trim — topology preserving
// =============================================================================

function trimLinePreservedDesign(): {
  readonly design: SketchDesignV2Read;
  readonly lineId: string;
  readonly startId: string;
  readonly endId: string;
} {
  const lineId = cid(100);
  const startId = cid(101);
  const endId = cid(102);
  const boundaryId = cid(110);
  const bStart = cid(111);
  const bEnd = cid(112);
  return {
    design: design(
      [
        linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 }),
        linePayload(boundaryId, bStart, bEnd, { x: 5, y: -5 }, { x: 5, y: 5 }),
      ],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }),
        vertexPayload(bStart, boundaryId, 'start', { x: 5, y: -5 }),
        vertexPayload(bEnd, boundaryId, 'end', { x: 5, y: 5 }),
      ],
    ),
    lineId,
    startId,
    endId,
  };
}

describe('C2-W08 Trim：拓扑保持（line/arc 单段）', () => {
  it('line 单击交点左侧 → 移除点击所在段（[0,5]），保留 [5,10]：单条 updateEntity，ID 保留', () => {
    const fixture = trimLinePreservedDesign();
    const plan = expectOk(planSketchV2Trim(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 2, y: 0 },
    }));
    expect(plan.report.topology).toBe('preserved');
    expect(plan.report.retiredEntityIds).toEqual([]);
    expect(plan.report.deletedConstraintIds).toEqual([]);
    expect(plan.steps).toHaveLength(1);
    const step = plan.steps[0]!;
    expect(step.kind).toBe('updateEntity');
    if (step.kind !== 'updateEntity') return;
    expect(step.entityId).toBe(fixture.lineId);
    expect(step.geometry).toEqual({
      kind: 'line',
      start: { x: 5, y: 0 },
      end: { x: 10, y: 0 },
    });
    // 预览是本地投影（无持久新 ID）。
    const previewLine = plan.previewDesign.definition.entities.find(
      (entity) => String(entity.id) === fixture.lineId,
    );
    expect(previewLine?.geometry).toEqual({ kind: 'line', start: { x: 5, y: 0 }, end: { x: 10, y: 0 } });
  });

  it('一次确认 = 一次 applyV2Edit（单批次/一次 undo），批次仅含一个 updateEntity', async () => {
    const fixture = trimLinePreservedDesign();
    const plan = expectOk(planSketchV2Trim(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 2, y: 0 },
    }));
    const captured = captureSystem(fixture.design);
    const result = await commitSketchV2ToolPlan(captured.system, plan);
    expect(result.ok).toBe(true);
    expect(captured.calls).toHaveLength(1);
    const request = captured.calls[0]!;
    expect(request.ops).toHaveLength(1);
    expect(request.ops[0]).toMatchObject({
      kind: 'updateEntity',
      entityId: fixture.lineId,
      geometry: { kind: 'line', start: { x: 5, y: 0 }, end: { x: 10, y: 0 } },
    });
  });

  it('无交点 line trim → 整条删除（deleteConstraint → deleteEntity），顶点退役报告', async () => {
    const lineId = cid(170);
    const startId = cid(171);
    const endId = cid(172);
    const constraintId = cid(173);
    const loneDesign = design(
      [linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 })],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }),
      ],
      [constraintPayload(constraintId, 'dimension', [
        { ref: { kind: 'vertex', entityId: lineId, vertexId: startId, role: 'start' }, role: 'point' },
        { ref: { kind: 'vertex', entityId: lineId, vertexId: endId, role: 'end' }, role: 'point' },
      ], { subfamily: 'horizontal', driving: true, nominal: quantity(10) })],
    );
    const plan = expectOk(planSketchV2Trim(loneDesign, {
      entityId: lineId,
      click: { x: 5, y: 0 },
    }));
    expect(plan.report.topology).toBe('deleted');
    expect(plan.report.deletedConstraintIds).toEqual([constraintId]);
    expect(plan.report.retiredEntityIds).toEqual([lineId]);
    expect([...plan.report.retiredVertexIds].sort()).toEqual([startId, endId].sort());
    expect(plan.steps.map((step) => step.kind)).toEqual(['deleteConstraint', 'deleteEntity']);
    const captured = captureSystem(loneDesign);
    const result = await commitSketchV2ToolPlan(captured.system, plan);
    expect(result.ok).toBe(true);
    expect(captured.calls[0]!.ops.map((op) => op.kind)).toEqual(['deleteConstraint', 'deleteEntity']);
  });

  it('共享端点被移动 → 所有 co-owner 同批 updateEntity，派生位置一致', () => {
    const line1 = cid(120);
    const line2 = cid(121);
    const s1 = cid(122);
    const shared = cid(123);
    const e2 = cid(124);
    const boundary = cid(130);
    const bs = cid(131);
    const be = cid(132);
    const sharedDesign = design(
      [
        linePayload(line1, s1, shared, { x: 0, y: 0 }, { x: 10, y: 0 }),
        linePayload(line2, shared, e2, { x: 10, y: 0 }, { x: 10, y: 10 }),
        linePayload(boundary, bs, be, { x: 4, y: -5 }, { x: 4, y: 5 }),
      ],
      [
        vertexPayload(s1, line1, 'start', { x: 0, y: 0 }),
        vertexPayload(shared, line1, 'end', { x: 10, y: 0 }, [
          { entityId: line2, role: 'start' },
        ]),
        vertexPayload(e2, line2, 'end', { x: 10, y: 10 }),
        vertexPayload(bs, boundary, 'start', { x: 4, y: -5 }),
        vertexPayload(be, boundary, 'end', { x: 4, y: 5 }),
      ],
    );
    const plan = expectOk(planSketchV2Trim(sharedDesign, {
      entityId: line1,
      click: { x: 8, y: 0 },
    }));
    expect(plan.report.topology).toBe('preserved');
    const updates = plan.steps.filter(
      (step): step is Extract<typeof plan.steps[number], { kind: 'updateEntity' }> => step.kind === 'updateEntity',
    );
    expect(updates).toHaveLength(2);
    expect(updates[0]).toMatchObject({ entityId: line1, geometry: { kind: 'line', end: { x: 4, y: 0 } } });
    expect(updates[1]).toMatchObject({ entityId: line2, geometry: { kind: 'line', start: { x: 4, y: 0 } } });
    expect(plan.report.retiredVertexIds).toEqual([]);
    expect(plan.report.retiredEntityIds).toEqual([]);
  });

  it('共享端点无法一致表达（co-owner 弧圆周不经过新端点）→ position-mismatch 零写', () => {
    const lineId = cid(140);
    const arcId = cid(141);
    const s1 = cid(142);
    const shared = cid(143);
    const arcEnd = cid(144);
    const arcCenter = cid(145);
    const boundary = cid(150);
    const bs = cid(151);
    const be = cid(152);
    const sharedDesign = design(
      [
        linePayload(lineId, s1, shared, { x: 0, y: 0 }, { x: 10, y: 0 }),
        // 弧 start 与 line end 同点 (10,0)：center(10,5)/r5，圆弧起点在 (10,0)。
        arcPayload(arcId, shared, arcEnd, arcCenter, { x: 10, y: 5 }, 5, -Math.PI / 2, 0),
        linePayload(boundary, bs, be, { x: 4, y: -5 }, { x: 4, y: 5 }),
      ],
      [
        vertexPayload(s1, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(shared, lineId, 'end', { x: 10, y: 0 }, [
          { entityId: arcId, role: 'start' },
        ]),
        vertexPayload(arcEnd, arcId, 'end', { x: 15, y: 5 }),
        vertexPayload(arcCenter, arcId, 'center', { x: 10, y: 5 }),
        vertexPayload(bs, boundary, 'start', { x: 4, y: -5 }),
        vertexPayload(be, boundary, 'end', { x: 4, y: 5 }),
      ],
    );
    const result = planSketchV2Trim(sharedDesign, {
      entityId: lineId,
      click: { x: 8, y: 0 },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue.code).toBe('web-sketch-v2-edit/position-mismatch');
      expect(result.issue.reason).toBe('sharedVertexMovePositionMismatch');
    }
  });
});

// =============================================================================
// Trim — topology change
// =============================================================================

function trimMiddleLineDesign(): {
  readonly design: SketchDesignV2Read;
  readonly lineId: string;
  readonly startId: string;
  readonly endId: string;
  readonly constraintId: string;
} {
  const lineId = cid(200);
  const startId = cid(201);
  const endId = cid(202);
  const leftId = cid(210);
  const leftStart = cid(211);
  const leftEnd = cid(212);
  const rightId = cid(220);
  const rightStart = cid(221);
  const rightEnd = cid(222);
  const constraintId = cid(230);
  return {
    design: design(
      [
        linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 }),
        linePayload(leftId, leftStart, leftEnd, { x: 3, y: -5 }, { x: 3, y: 5 }),
        linePayload(rightId, rightStart, rightEnd, { x: 7, y: -5 }, { x: 7, y: 5 }),
      ],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }),
        vertexPayload(leftStart, leftId, 'start', { x: 3, y: -5 }),
        vertexPayload(leftEnd, leftId, 'end', { x: 3, y: 5 }),
        vertexPayload(rightStart, rightId, 'start', { x: 7, y: -5 }),
        vertexPayload(rightEnd, rightId, 'end', { x: 7, y: 5 }),
      ],
      [constraintPayload(constraintId, 'dimension', [
        { ref: { kind: 'vertex', entityId: lineId, vertexId: startId, role: 'start' }, role: 'point' },
        { ref: { kind: 'vertex', entityId: lineId, vertexId: endId, role: 'end' }, role: 'point' },
      ], { subfamily: 'horizontal', driving: true, nominal: quantity(10) })],
    ),
    lineId,
    startId,
    endId,
    constraintId,
  };
}

describe('C2-W08 Trim：拓扑变化（中间段 / circle→arc）', () => {
  it('line 中间段 → 约束删除 + 两段新建 + 原 entity 退役，报告 ID', async () => {
    const fixture = trimMiddleLineDesign();
    const plan = expectOk(planSketchV2Trim(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 5, y: 0 },
    }));
    expect(plan.report.topology).toBe('retired');
    expect(plan.report.deletedConstraintIds).toEqual([fixture.constraintId]);
    expect(plan.report.retiredEntityIds).toEqual([fixture.lineId]);
    expect([...plan.report.retiredVertexIds].sort()).toEqual([fixture.startId, fixture.endId].sort());
    expect(plan.report.createdDraftKeys).toHaveLength(2);

    const creates = plan.steps.filter(
      (step): step is Extract<typeof plan.steps[number], { kind: 'createEntity' }> => step.kind === 'createEntity',
    );
    expect(creates).toHaveLength(2);
    expect(creates[0]!.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: 0 },
      end: { x: 3, y: 0 },
    });
    expect(creates[1]!.geometry).toEqual({
      kind: 'line',
      start: { x: 7, y: 0 },
      end: { x: 10, y: 0 },
    });
    // 单 owner 原端点无法在新 entity ID 铸造前同批 transfer → 显式退役，不伪造 attachment。
    expect(creates.every((step) => step.vertexAttachments === undefined)).toBe(true);

    const captured = captureSystem(fixture.design);
    const result = await commitSketchV2ToolPlan(captured.system, plan);
    expect(result.ok).toBe(true);
    expect(captured.calls).toHaveLength(1);
    const ops = captured.calls[0]!.ops;
    expect(ops.map((op) => op.kind)).toEqual([
      'deleteConstraint',
      'createEntity',
      'createEntity',
      'deleteEntity',
    ]);
    expect(ops[3]).toMatchObject({ kind: 'deleteEntity', entityId: fixture.lineId });
  });

  it('circle→arc：deleteConstraint → createEntity(arc) → deleteEntity(circle)；center 单 owner 退役', () => {
    const circleId = cid(300);
    const centerId = cid(301);
    const lineId = cid(310);
    const lineStart = cid(311);
    const lineEnd = cid(312);
    const constraintId = cid(320);
    const circleDesign = design(
      [
        circlePayload(circleId, centerId, { x: 0, y: 0 }, 5),
        linePayload(lineId, lineStart, lineEnd, { x: 0, y: -6 }, { x: 0, y: 6 }),
      ],
      [
        vertexPayload(centerId, circleId, 'center', { x: 0, y: 0 }),
        vertexPayload(lineStart, lineId, 'start', { x: 0, y: -6 }),
        vertexPayload(lineEnd, lineId, 'end', { x: 0, y: 6 }),
      ],
      [constraintPayload(constraintId, 'dimension', [
        { ref: { kind: 'entity', entityId: circleId }, role: 'entity' },
      ], { subfamily: 'radius', driving: true, nominal: quantity(5) })],
    );
    const plan = expectOk(planSketchV2Trim(circleDesign, {
      entityId: circleId,
      click: { x: 5, y: 0 },
    }));
    expect(plan.report.topology).toBe('retired');
    expect(plan.report.deletedConstraintIds).toEqual([constraintId]);
    expect(plan.report.retiredEntityIds).toEqual([circleId]);
    expect(plan.report.retiredVertexIds).toEqual([centerId]);
    const ops = plan.steps.map((step) => step.kind);
    expect(ops).toEqual(['deleteConstraint', 'createEntity', 'deleteEntity']);
    const create = plan.steps[1]!;
    expect(create.kind).toBe('createEntity');
    if (create.kind !== 'createEntity') return;
    expect(create.geometry).toMatchObject({
      kind: 'arc',
      center: { x: 0, y: 0 },
      radius: 5,
      startAngle: Math.PI / 2,
      endAngle: (3 * Math.PI) / 2,
    });
    expect(create.vertexAttachments).toBeUndefined();
  });

  it('circle→arc + shared center：attach 既有 center，transfer lineage 给既有 co-owner', () => {
    const circleId = cid(330);
    const centerId = cid(331);
    const lineId = cid(340);
    const lineEnd = cid(341);
    const boundaryId = cid(350);
    const boundaryStart = cid(351);
    const boundaryEnd = cid(352);
    const circleDesign = design(
      [
        circlePayload(circleId, centerId, { x: 0, y: 0 }, 5),
        linePayload(lineId, centerId, lineEnd, { x: 0, y: 0 }, { x: 4, y: 4 }),
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 0, y: -6 }, { x: 0, y: 6 }),
      ],
      [
        vertexPayload(centerId, circleId, 'center', { x: 0, y: 0 }, [
          { entityId: lineId, role: 'start' },
        ]),
        vertexPayload(lineEnd, lineId, 'end', { x: 4, y: 4 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 0, y: -6 }),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 0, y: 6 }),
      ],
    );
    const plan = expectOk(planSketchV2Trim(circleDesign, {
      entityId: circleId,
      click: { x: 5, y: 0 },
    }));
    expect(plan.report.preservedVertexIds).toEqual([centerId]);
    expect(plan.report.retiredVertexIds).toEqual([]);
    expect(plan.report.transferredVertexIds).toEqual([centerId]);
    expect(plan.steps.map((step) => step.kind)).toEqual([
      'createEntity',
      'transferVertexLineage',
      'deleteEntity',
    ]);
    const create = plan.steps[0]!;
    expect(create.kind).toBe('createEntity');
    if (create.kind !== 'createEntity') return;
    expect(create.vertexAttachments).toEqual([{
      role: 'center',
      target: { kind: 'vertex', entityId: circleId, vertexId: centerId, role: 'center' },
    }]);
    expect(plan.steps[1]).toMatchObject({
      kind: 'transferVertexLineage',
      vertexId: centerId,
      newOwnerEntityId: lineId,
    });
  });

  it('仅 coincident 连接的端点被拓扑变化涉及 → fail-closed 零写', () => {
    const fixture = trimMiddleLineDesign();
    const otherLine = cid(400);
    const otherStart = cid(401);
    const otherEnd = cid(402);
    const coincidentId = cid(410);
    const withCoincident = design(
      [
        ...fixture.design.definition.entities,
        linePayload(otherLine, otherStart, otherEnd, { x: 10, y: 0 }, { x: 10, y: 10 }),
      ],
      [
        ...fixture.design.definition.vertices,
        vertexPayload(otherStart, otherLine, 'start', { x: 10, y: 0 }),
        vertexPayload(otherEnd, otherLine, 'end', { x: 10, y: 10 }),
      ],
      [
        ...fixture.design.definition.constraints,
        constraintPayload(coincidentId, 'coincident', [
          { ref: { kind: 'vertex', entityId: fixture.lineId, vertexId: fixture.endId, role: 'end' }, role: 'point' },
          { ref: { kind: 'vertex', entityId: otherLine, vertexId: otherStart, role: 'start' }, role: 'point' },
        ]),
      ],
    );
    const result = planSketchV2Trim(withCoincident, {
      entityId: fixture.lineId,
      click: { x: 5, y: 0 },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue.code).toBe('web-sketch-v2-edit/coincident-endpoint-unsupported');
      expect(result.issue.path).toBe(`entity:${fixture.lineId}`);
    }
  });
});

// =============================================================================
// Extend
// =============================================================================

describe('C2-W08 Extend：line/arc，拓扑保持', () => {
  function extendFixture(): {
    readonly design: SketchDesignV2Read;
    readonly lineId: string;
    readonly startId: string;
    readonly endId: string;
    readonly boundaryId: string;
  } {
    const lineId = cid(500);
    const startId = cid(501);
    const endId = cid(502);
    const boundaryId = cid(510);
    const boundaryStart = cid(511);
    const boundaryEnd = cid(512);
    return {
      design: design(
        [
          linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 5, y: 0 }),
          linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: -5 }, { x: 10, y: 5 }),
        ],
        [
          vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
          vertexPayload(endId, lineId, 'end', { x: 5, y: 0 }),
          vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: -5 }),
          vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 5 }),
        ],
      ),
      lineId,
      startId,
      endId,
      boundaryId,
    };
  }

  it('延伸到边界 → updateEntity end，entity/vertex ID 保留', async () => {
    const fixture = extendFixture();
    const plan = expectOk(planSketchV2Extend(fixture.design, {
      entityId: fixture.lineId,
      firstClick: { x: 4, y: 0 },
      targetPoint: { x: 9, y: 0 },
      boundaryId: fixture.boundaryId,
    }));
    expect(plan.report.topology).toBe('preserved');
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]).toMatchObject({
      kind: 'updateEntity',
      entityId: fixture.lineId,
      geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    });
    const captured = captureSystem(fixture.design);
    const result = await commitSketchV2ToolPlan(captured.system, plan);
    expect(result.ok).toBe(true);
    expect(captured.calls).toHaveLength(1);
    expect(captured.calls[0]!.ops.map((op) => op.kind)).toEqual(['updateEntity']);
  });

  it('无边界自由点 → 投影到延伸射线（单批 updateEntity）', () => {
    const fixture = extendFixture();
    const plan = expectOk(planSketchV2Extend(fixture.design, {
      entityId: fixture.lineId,
      firstClick: { x: 4, y: 0 },
      targetPoint: { x: 8, y: 0 },
    }));
    expect(plan.steps[0]).toMatchObject({
      kind: 'updateEntity',
      geometry: { kind: 'line', end: { x: 8, y: 0 } },
    });
  });

  it('共享端点延伸 → all-owner 同批更新（两条 updateEntity）', () => {
    const line1 = cid(520);
    const line2 = cid(521);
    const s1 = cid(522);
    const shared = cid(523);
    const e2 = cid(524);
    const sharedDesign = design(
      [
        linePayload(line1, s1, shared, { x: 0, y: 0 }, { x: 5, y: 0 }),
        linePayload(line2, shared, e2, { x: 5, y: 0 }, { x: 5, y: 8 }),
      ],
      [
        vertexPayload(s1, line1, 'start', { x: 0, y: 0 }),
        vertexPayload(shared, line1, 'end', { x: 5, y: 0 }, [
          { entityId: line2, role: 'start' },
        ]),
        vertexPayload(e2, line2, 'end', { x: 5, y: 8 }),
      ],
    );
    const plan = expectOk(planSketchV2Extend(sharedDesign, {
      entityId: line1,
      firstClick: { x: 4, y: 0 },
      targetPoint: { x: 8, y: 0 },
    }));
    const updates = plan.steps.filter((step) => step.kind === 'updateEntity');
    expect(updates).toHaveLength(2);
    expect(updates[0]).toMatchObject({ entityId: line1, geometry: { kind: 'line', end: { x: 8, y: 0 } } });
    expect(updates[1]).toMatchObject({ entityId: line2, geometry: { kind: 'line', start: { x: 8, y: 0 } } });
  });

  it('arc 自由点延伸 → endAngle 增长（保持另一端）', () => {
    const arcId = cid(530);
    const arcStart = cid(531);
    const arcEnd = cid(532);
    const arcCenter = cid(533);
    const arcDesign = design(
      [arcPayload(arcId, arcStart, arcEnd, arcCenter, { x: 0, y: 0 }, 5, 0, Math.PI / 2)],
      [
        vertexPayload(arcStart, arcId, 'start', { x: 5, y: 0 }),
        vertexPayload(arcEnd, arcId, 'end', { x: 0, y: 5 }),
        vertexPayload(arcCenter, arcId, 'center', { x: 0, y: 0 }),
      ],
    );
    const plan = expectOk(planSketchV2Extend(arcDesign, {
      entityId: arcId,
      firstClick: { x: 0, y: 5 },
      targetPoint: { x: -5, y: 0 },
    }));
    const step = plan.steps[0]!;
    expect(step.kind).toBe('updateEntity');
    if (step.kind !== 'updateEntity') return;
    expect(step.geometry).toMatchObject({
      kind: 'arc',
      startAngle: 0,
      endAngle: Math.PI,
    });
  });

  it('circle 源 / 边界无交点 / 非有限 → 稳定 fail-closed 零写', () => {
    const circleId = cid(540);
    const centerId = cid(541);
    const circleDesign = design(
      [circlePayload(circleId, centerId, { x: 0, y: 0 }, 5)],
      [vertexPayload(centerId, circleId, 'center', { x: 0, y: 0 })],
    );
    const circle = planSketchV2Extend(circleDesign, {
      entityId: circleId,
      firstClick: { x: 5, y: 0 },
      targetPoint: { x: 8, y: 0 },
    });
    expect(circle.ok).toBe(false);
    if (!circle.ok) expect(circle.issue.code).toBe('web-sketch-v2-edit/extend-unsupported');

    const fixture = extendFixture();
    const parallelBoundary = cid(550);
    const pbStart = cid(551);
    const pbEnd = cid(552);
    const parallelDesign = design(
      [
        ...fixture.design.definition.entities,
        linePayload(parallelBoundary, pbStart, pbEnd, { x: 10, y: 2 }, { x: 20, y: 2 }),
      ],
      [
        ...fixture.design.definition.vertices,
        vertexPayload(pbStart, parallelBoundary, 'start', { x: 10, y: 2 }),
        vertexPayload(pbEnd, parallelBoundary, 'end', { x: 20, y: 2 }),
      ],
    );
    const noHit = planSketchV2Extend(parallelDesign, {
      entityId: fixture.lineId,
      firstClick: { x: 4, y: 0 },
      targetPoint: { x: 20, y: 0 },
      boundaryId: parallelBoundary,
    });
    expect(noHit.ok).toBe(false);
    if (!noHit.ok) expect(noHit.issue.code).toBe('web-sketch-v2-edit/no-intersection');

    const nonFinite = planSketchV2Extend(fixture.design, {
      entityId: fixture.lineId,
      firstClick: { x: 4, y: 0 },
      targetPoint: { x: Number.NaN, y: 0 },
    });
    expect(nonFinite.ok).toBe(false);
    if (!nonFinite.ok) expect(nonFinite.issue.code).toBe('web-sketch-v2-edit/non-finite-target');
  });
});

// =============================================================================
// Split
// =============================================================================

describe('C2-W08 Split：line/arc/circle 拓扑变化与共享断点', () => {
  function splitLineDesign(sharedEndpoints = false): {
    readonly design: SketchDesignV2Read;
    readonly lineId: string;
    readonly startId: string;
    readonly endId: string;
    readonly coStartId: string;
    readonly coEndId: string;
  } {
    const lineId = cid(600);
    const startId = cid(601);
    const endId = cid(602);
    const coStartId = cid(610);
    const coStartVertex = cid(611);
    const coStartOther = cid(612);
    const coEndId = cid(620);
    const coEndVertex = cid(621);
    const coEndOther = cid(622);
    if (!sharedEndpoints) {
      return {
        design: design(
          [linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 })],
          [
            vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
            vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }),
          ],
        ),
        lineId,
        startId,
        endId,
        coStartId,
        coEndId,
      };
    }
    return {
      design: design(
        [
          linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 }),
          linePayload(coStartId, startId, coStartOther, { x: 0, y: 0 }, { x: -5, y: 5 }),
          linePayload(coEndId, coEndVertex, endId, { x: 15, y: 5 }, { x: 10, y: 0 }),
        ],
        [
          vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }, [
            { entityId: coStartId, role: 'start' },
          ]),
          vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }, [
            { entityId: coEndId, role: 'end' },
          ]),
          vertexPayload(coStartOther, coStartId, 'end', { x: -5, y: 5 }),
          vertexPayload(coEndVertex, coEndId, 'start', { x: 15, y: 5 }),
        ],
      ),
      lineId,
      startId,
      endId,
      coStartId,
      coEndId,
    };
  }

  it('line split → 两段新建 + 原 entity 退役；断点用 draftVertex 共享', () => {
    const fixture = splitLineDesign();
    const plan = expectOk(planSketchV2Split(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 4, y: 0 },
    }));
    expect(plan.report.topology).toBe('retired');
    expect(plan.report.retiredEntityIds).toEqual([fixture.lineId]);
    expect([...plan.report.retiredVertexIds].sort()).toEqual([fixture.startId, fixture.endId].sort());
    const creates = plan.steps.filter(
      (step): step is Extract<typeof plan.steps[number], { kind: 'createEntity' }> => step.kind === 'createEntity',
    );
    expect(creates).toHaveLength(2);
    expect(creates[0]!.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: 0 },
      end: { x: 4, y: 0 },
    });
    expect(creates[1]!.geometry).toEqual({
      kind: 'line',
      start: { x: 4, y: 0 },
      end: { x: 10, y: 0 },
    });
    expect(creates[1]!.vertexAttachments).toEqual([{
      role: 'start',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'end' },
    }]);
    expect(plan.steps.map((step) => step.kind)).toEqual([
      'createEntity',
      'createEntity',
      'deleteEntity',
    ]);
  });

  it('line split + 共享原端点 → attach 既有顶点并 transfer lineage（同批）', () => {
    const fixture = splitLineDesign(true);
    const plan = expectOk(planSketchV2Split(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 4, y: 0 },
    }));
    expect([...plan.report.preservedVertexIds].sort()).toEqual([fixture.startId, fixture.endId].sort());
    expect(plan.report.retiredVertexIds).toEqual([]);
    const creates = plan.steps.filter(
      (step): step is Extract<typeof plan.steps[number], { kind: 'createEntity' }> => step.kind === 'createEntity',
    );
    expect(creates[0]!.vertexAttachments).toEqual([{
      role: 'start',
      target: { kind: 'vertex', entityId: fixture.lineId, vertexId: fixture.startId, role: 'start' },
    }]);
    const secondAttachments = creates[1]!.vertexAttachments ?? [];
    expect(secondAttachments).toContainEqual({
      role: 'start',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'end' },
    });
    expect(secondAttachments).toContainEqual({
      role: 'end',
      target: { kind: 'vertex', entityId: fixture.lineId, vertexId: fixture.endId, role: 'end' },
    });
    const transfers = plan.steps.filter((step) => step.kind === 'transferVertexLineage');
    expect(transfers).toHaveLength(2);
    expect(plan.steps.indexOf(transfers[0]!)).toBeLessThan(plan.steps.findIndex((step) => step.kind === 'deleteEntity'));
  });

  it('arc split → 两段新 arc；中心单 owner 由 draft 共享、断点 shared draft', () => {
    const arcId = cid(630);
    const arcStart = cid(631);
    const arcEnd = cid(632);
    const arcCenter = cid(633);
    const arcDesign = design(
      [arcPayload(arcId, arcStart, arcEnd, arcCenter, { x: 0, y: 0 }, 5, 0, Math.PI / 2)],
      [
        vertexPayload(arcStart, arcId, 'start', { x: 5, y: 0 }),
        vertexPayload(arcEnd, arcId, 'end', { x: 0, y: 5 }),
        vertexPayload(arcCenter, arcId, 'center', { x: 0, y: 0 }),
      ],
    );
    const plan = expectOk(planSketchV2Split(arcDesign, {
      entityId: arcId,
      click: { x: 5 * Math.SQRT1_2, y: 5 * Math.SQRT1_2 },
    }));
    const creates = plan.steps.filter(
      (step): step is Extract<typeof plan.steps[number], { kind: 'createEntity' }> => step.kind === 'createEntity',
    );
    expect(creates).toHaveLength(2);
    expect(creates[0]!.geometry).toMatchObject({ kind: 'arc', startAngle: 0, endAngle: Math.PI / 4 });
    expect(creates[1]!.geometry).toMatchObject({ kind: 'arc', startAngle: Math.PI / 4, endAngle: Math.PI / 2 });
    expect(creates[1]!.vertexAttachments).toContainEqual({
      role: 'start',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'end' },
    });
    expect(creates[1]!.vertexAttachments).toContainEqual({
      role: 'center',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'center' },
    });
    expect([...plan.report.retiredVertexIds].sort()).toEqual([arcStart, arcEnd, arcCenter].sort());
  });

  it('circle 两点 split → 两 arc；两个断点与 center 由 draft 共享（单 owner center）', () => {
    const circleId = cid(640);
    const centerId = cid(641);
    const circleDesign = design(
      [circlePayload(circleId, centerId, { x: 0, y: 0 }, 5)],
      [vertexPayload(centerId, circleId, 'center', { x: 0, y: 0 })],
    );
    const plan = expectOk(planSketchV2Split(circleDesign, {
      entityId: circleId,
      click: { x: 5, y: 0 },
      secondClick: { x: 0, y: 5 },
    }));
    const creates = plan.steps.filter(
      (step): step is Extract<typeof plan.steps[number], { kind: 'createEntity' }> => step.kind === 'createEntity',
    );
    expect(creates).toHaveLength(2);
    expect(creates[0]!.geometry).toMatchObject({
      kind: 'arc',
      startAngle: 0,
      endAngle: Math.PI / 2,
    });
    expect(creates[1]!.geometry).toMatchObject({
      kind: 'arc',
      startAngle: Math.PI / 2,
      endAngle: 2 * Math.PI,
    });
    expect(creates[1]!.vertexAttachments).toContainEqual({
      role: 'start',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'end' },
    });
    expect(creates[1]!.vertexAttachments).toContainEqual({
      role: 'end',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'start' },
    });
    expect(creates[1]!.vertexAttachments).toContainEqual({
      role: 'center',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'center' },
    });
    expect(plan.report.retiredVertexIds).toEqual([centerId]);
  });

  it('circle 缺第二点 / 两点相同 / 端点附近 → 稳定失败零写', () => {
    const circleId = cid(650);
    const centerId = cid(651);
    const circleDesign = design(
      [circlePayload(circleId, centerId, { x: 0, y: 0 }, 5)],
      [vertexPayload(centerId, circleId, 'center', { x: 0, y: 0 })],
    );
    const needSecond = planSketchV2Split(circleDesign, {
      entityId: circleId,
      click: { x: 5, y: 0 },
    });
    expect(needSecond.ok).toBe(false);
    if (!needSecond.ok) expect(needSecond.issue.code).toBe('web-sketch-v2-edit/split-needs-second-point');

    const samePoint = planSketchV2Split(circleDesign, {
      entityId: circleId,
      click: { x: 5, y: 0 },
      secondClick: { x: 5, y: 0 },
    });
    expect(samePoint.ok).toBe(false);
    if (!samePoint.ok) expect(samePoint.issue.code).toBe('web-sketch-v2-edit/split-no-change');

    const lineId = cid(660);
    const startId = cid(661);
    const endId = cid(662);
    const lineDesign = design(
      [linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 })],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }),
      ],
    );
    const atEndpoint = planSketchV2Split(lineDesign, {
      entityId: lineId,
      click: { x: 10, y: 0 },
    });
    expect(atEndpoint.ok).toBe(false);
    if (!atEndpoint.ok) expect(atEndpoint.issue.code).toBe('web-sketch-v2-edit/split-no-change');
  });

  it('split shared-endpoint 计划可严格解析为批次（draftVertex attachment）', () => {
    const fixture = splitLineDesign(true);
    const plan = expectOk(planSketchV2Split(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 4, y: 0 },
    }));
    const builder = createSketchEditBatch(fixture.design);
    applySketchV2ToolPlan(builder, plan);
    const request = builder.build();
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createEntity',
      'transferVertexLineage',
      'transferVertexLineage',
      'deleteEntity',
    ]);
    const second = request.ops[1]!;
    expect(second.kind).toBe('createEntity');
    if (second.kind !== 'createEntity') return;
    expect(second.vertexAttachments).toContainEqual({
      role: 'start',
      target: { kind: 'draftVertex', draftKey: (request.ops[0] as { draftKey: string }).draftKey, role: 'end' },
    });
  });
});

// =============================================================================
// Unsupported / failure / zero-write
// =============================================================================

describe('C2-W08 失败零写与不支持 kind', () => {
  it('fitSpline/conic 目标 → trim-unsupported / split unsupported；非有限点击 → 零写', () => {
    const splineId = cid(700);
    const sp1 = cid(701);
    const sp2 = cid(702);
    const splineDesign = design(
      [fitSplinePayload(splineId, [sp1, sp2], [{ x: 0, y: 0 }, { x: 10, y: 5 }])],
      [
        vertexPayload(sp1, splineId, { fitPoint: 0 }, { x: 0, y: 0 }),
        vertexPayload(sp2, splineId, { fitPoint: 1 }, { x: 10, y: 5 }),
      ],
    );
    const trim = planSketchV2Trim(splineDesign, {
      entityId: splineId,
      click: { x: 5, y: 2.5 },
    });
    expect(trim.ok).toBe(false);
    if (!trim.ok) expect(trim.issue.code).toBe('web-sketch-v2-edit/trim-unsupported');

    const split = planSketchV2Split(splineDesign, {
      entityId: splineId,
      click: { x: 5, y: 2.5 },
    });
    expect(split.ok).toBe(false);
    if (!split.ok) expect(split.issue.code).toBe('web-sketch-v2-edit/unsupported-entity');

    const lineId = cid(710);
    const startId = cid(711);
    const endId = cid(712);
    const lineDesign = design(
      [linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 })],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }),
      ],
    );
    const nonFinite = planSketchV2Trim(lineDesign, {
      entityId: lineId,
      click: { x: Number.POSITIVE_INFINITY, y: 0 },
    });
    expect(nonFinite.ok).toBe(false);
    if (!nonFinite.ok) expect(nonFinite.issue.code).toBe('web-sketch-v2-edit/non-finite-target');
  });

  it('服务端 over/failed → 单批失败透出，零重试/零部分写；计划不变', async () => {
    const fixture = trimLinePreservedDesign();
    const plan = expectOk(planSketchV2Trim(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 2, y: 0 },
    }));
    const snapshot = JSON.stringify(plan.steps);
    const failingConstraint = cid(900);
    const captured = captureSystem(fixture.design, () => ({
      ok: false,
      code: 'sketch/solver-unavailable',
      error: 'solver rejected the batch',
      path: 'sketchEditRequest.ops',
      diagnostics: [{
        code: 'sketch/conflicting-constraints',
        message: 'the retained driving dimension conflicts with the trimmed endpoint',
        constraintId: failingConstraint as unknown as SketchConstraintId,
      }],
    }));
    const result = await commitSketchV2ToolPlan(captured.system, plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('sketch/solver-unavailable');
      expect(result.path).toBe('sketchEditRequest.ops');
      // D-R4：不自动删除/翻转 driving；over/failed 时把 constraintId 诊断回传。
      expect(result.diagnostics?.[0]?.constraintId).toBe(failingConstraint);
    }
    expect(captured.calls).toHaveLength(1);
    expect(JSON.stringify(plan.steps)).toBe(snapshot);
  });

  it('传输异常 → transport-failed，零重试', async () => {
    const fixture = trimLinePreservedDesign();
    const plan = expectOk(planSketchV2Trim(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 2, y: 0 },
    }));
    let calls = 0;
    const result = await commitSketchV2ToolPlan({
      async applyV2Edit(): Promise<SketchV2EditOutcome> {
        calls += 1;
        throw new Error('socket closed');
      },
    }, plan);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('web-sketch-v2-edit/transport-failed');
    expect(calls).toBe(1);
  });

  it('预览零写：plan 纯函数产出占位预览，批次只含 draftKey（非持久 ID）', async () => {
    const fixture = trimMiddleLineDesign();
    const plan = expectOk(planSketchV2Trim(fixture.design, {
      entityId: fixture.lineId,
      click: { x: 5, y: 0 },
    }));
    const previewIds = plan.previewDesign.definition.entities
      .map((entity) => String(entity.id))
      .filter((id) => id.startsWith('preview:'));
    expect(previewIds).toHaveLength(2);
    expect(previewIds.every((id) => !id.startsWith('lbid_'))).toBe(true);
    expect(plan.previewDesign.definition.entities.some(
      (entity) => String(entity.id) === fixture.lineId,
    )).toBe(false);
    // 计划/批次中不存在预览占位 id。
    expect(JSON.stringify(plan.steps)).not.toContain('preview:');

    const captured = captureSystem(fixture.design);
    await commitSketchV2ToolPlan(captured.system, plan);
    const request = captured.calls[0]!;
    const createOps = request.ops.filter((op) => op.kind === 'createEntity');
    expect(createOps).toHaveLength(2);
    for (const op of createOps) {
      if (op.kind === 'createEntity') {
        expect(op.draftKey).toMatch(/^v2trim:c\d+$/);
        expect(op.draftKey).not.toMatch(/^lbid_/);
      }
    }
  });

  it('circle→arc shared-center 计划可严格解析为批次（vertexAttachments + transferVertexLineage）', () => {
    const circleId = cid(840);
    const centerId = cid(841);
    const lineId = cid(850);
    const lineEnd = cid(851);
    const boundaryId = cid(860);
    const boundaryStart = cid(861);
    const boundaryEnd = cid(862);
    const circleDesign = design(
      [
        circlePayload(circleId, centerId, { x: 0, y: 0 }, 5),
        linePayload(lineId, centerId, lineEnd, { x: 0, y: 0 }, { x: 4, y: 4 }),
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 0, y: -6 }, { x: 0, y: 6 }),
      ],
      [
        vertexPayload(centerId, circleId, 'center', { x: 0, y: 0 }, [
          { entityId: lineId, role: 'start' },
        ]),
        vertexPayload(lineEnd, lineId, 'end', { x: 4, y: 4 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 0, y: -6 }),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 0, y: 6 }),
      ],
    );
    const plan = expectOk(planSketchV2Trim(circleDesign, {
      entityId: circleId,
      click: { x: 5, y: 0 },
    }));
    const builder = createSketchEditBatch(circleDesign);
    applySketchV2ToolPlan(builder, plan);
    const request = builder.build();
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'transferVertexLineage',
      'deleteEntity',
    ]);
    const create = request.ops[0]!;
    expect(create.kind).toBe('createEntity');
    if (create.kind !== 'createEntity') return;
    expect(create.vertexAttachments).toEqual([{
      role: 'center',
      target: { kind: 'vertex', entityId: circleId, vertexId: centerId, role: 'center' },
    }]);
    expect(request.ops[1]).toMatchObject({
      kind: 'transferVertexLineage',
      vertexId: centerId,
      newOwnerEntityId: lineId,
    });
  });

  it('直接映射计划到批次：deleteConstraint → create → transfer → delete 顺序可严格解析', () => {
    const line1 = cid(800);
    const line2 = cid(801);
    const s1 = cid(802);
    const shared = cid(803);
    const e2 = cid(804);
    const boundary = cid(810);
    const bs = cid(811);
    const be = cid(812);
    const sharedDesign = design(
      [
        linePayload(line1, s1, shared, { x: 0, y: 0 }, { x: 10, y: 0 }),
        linePayload(line2, shared, e2, { x: 10, y: 0 }, { x: 10, y: 10 }),
        linePayload(boundary, bs, be, { x: 3, y: -5 }, { x: 3, y: 5 }),
      ],
      [
        vertexPayload(s1, line1, 'start', { x: 0, y: 0 }),
        vertexPayload(shared, line1, 'end', { x: 10, y: 0 }, [
          { entityId: line2, role: 'start' },
        ]),
        vertexPayload(e2, line2, 'end', { x: 10, y: 10 }),
        vertexPayload(bs, boundary, 'start', { x: 3, y: -5 }),
        vertexPayload(be, boundary, 'end', { x: 3, y: 5 }),
      ],
    );
    const plan = expectOk(planSketchV2Trim(sharedDesign, {
      entityId: line1,
      click: { x: 8, y: 0 },
    }));
    const builder = createSketchEditBatch(sharedDesign);
    applySketchV2ToolPlan(builder, plan);
    const request = builder.build();
    expect(request.ops.every((op) => op.opId.length > 0)).toBe(true);
    expect(request.ops[0]!.kind).toBe('updateEntity');
    // shared end 被移动到 (3,0)：updateEntity(line1)+updateEntity(line2)。
    expect(request.ops).toHaveLength(2);
  });
});

// =============================================================================
// C2-W08 A1：Extend 端点身份合并（默认 off）
// =============================================================================

describe('C2-W08 A1 Extend 端点身份合并（默认 off）', () => {
  interface A1HitFixture {
    readonly design: SketchDesignV2Read;
    readonly sourceId: string;
    readonly sourceStart: string;
    readonly sourceEnd: string;
    readonly boundaryId: string;
    readonly boundaryStart: string;
    readonly boundaryEnd: string;
  }

  function a1HitFixture(): A1HitFixture {
    const sourceId = cid(1000);
    const sourceStart = cid(1001);
    const sourceEnd = cid(1002);
    const boundaryId = cid(1010);
    const boundaryStart = cid(1011);
    const boundaryEnd = cid(1012);
    return {
      design: design(
        [
          linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
          linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: 0 }, { x: 10, y: 10 }),
        ],
        [
          vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
          vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }),
          vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: 0 }),
          vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 10 }),
        ],
      ),
      sourceId,
      sourceStart,
      sourceEnd,
      boundaryId,
      boundaryStart,
      boundaryEnd,
    };
  }

  function planA1(
    designRead: SketchDesignV2Read,
    entityId: string,
    boundaryId: string,
    endpointMerge: 'off' | 'enforce' | undefined,
  ): SketchV2ToolPlanResult {
    return planSketchV2Extend(designRead, {
      entityId,
      firstClick: { x: 4, y: 0 },
      targetPoint: { x: 9, y: 0 },
      boundaryId,
      ...(endpointMerge === undefined ? {} : { endpointMerge }),
    });
  }

  function profileEdgesFromDesign(designRead: SketchDesignV2Read): SketchProfileEdgeInput[] {
    const edges: SketchProfileEdgeInput[] = [];
    let seed = 6000;
    for (const entity of designRead.definition.entities) {
      if (entity.class !== 'normal' || entity.externalRefId !== undefined) continue;
      if (entity.geometry.kind !== 'line') continue;
      const startVertexId = entity.vertexIds[0];
      const endVertexId = entity.vertexIds[1];
      if (startVertexId === undefined || endVertexId === undefined) continue;
      edges.push({
        edgeId: cid(seed++) as unknown as SketchProfileEdgeInput['edgeId'],
        entityId: entity.id,
        startVertexId,
        endVertexId,
        boundaryPoints: [entity.geometry.start, entity.geometry.end],
      });
    }
    return edges;
  }

  it('模式解析：不带参数 → off（固定产品路线）；空/off → off；enforce → enforce；非法值 → off + 稳定诊断', () => {
    expect(resolveSketchV2ExtendEndpointMergeMode().mode).toBe('off');
    expect(resolveSketchV2ExtendEndpointMergeMode(undefined).mode).toBe('off');
    expect(resolveSketchV2ExtendEndpointMergeMode('').mode).toBe('off');
    expect(resolveSketchV2ExtendEndpointMergeMode('off').mode).toBe('off');
    expect(resolveSketchV2ExtendEndpointMergeMode(' enforce ').mode).toBe('enforce');
    const invalid = resolveSketchV2ExtendEndpointMergeMode('on');
    expect(invalid.mode).toBe('off');
    expect(invalid.issue?.code).toBe('web-sketch-v2-edit/invalid-extend-closure-mode');
    expect(invalid.issue?.path).toBe('VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE');
  });

  it('line 边界端点命中：单批 updateEntity + mergeVertices，survivor=源端点，目标 entity 不退役', async () => {
    const fixture = a1HitFixture();
    const plan = expectOk(planA1(fixture.design, fixture.sourceId, fixture.boundaryId, 'enforce'));
    expect(plan.report.topology).toBe('preserved');
    expect(plan.report.retiredEntityIds).toEqual([]);
    expect(plan.report.mergedVertexId).toBe(fixture.sourceEnd);
    expect(plan.report.retiredVertexIds).toEqual([fixture.boundaryStart]);
    expect(plan.report.reboundConstraintIds).toEqual([]);
    expect(plan.report.closureBoundaryEntityId).toBe(fixture.boundaryId);
    expect(plan.report.closureVertexRole).toBe('start');
    expect(plan.steps.map((step) => step.kind)).toEqual(['updateEntity', 'mergeVertices']);
    expect(updateSteps(plan)).toEqual([{
      kind: 'updateEntity',
      entityId: fixture.sourceId,
      geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    }]);
    expect(mergeSteps(plan)).toEqual([{
      kind: 'mergeVertices',
      survivingVertexId: fixture.sourceEnd,
      sourceVertexIds: [fixture.boundaryStart],
    }]);

    // 预览零写但按 merge 语义投影：目标 entity 保留、端点 ID 重写、tombstone 行移除。
    const previewSource = plan.previewDesign.definition.entities.find(
      (entity) => String(entity.id) === fixture.sourceId,
    );
    expect(previewSource?.vertexIds.map(String)).toEqual([fixture.sourceStart, fixture.sourceEnd]);
    const previewBoundary = plan.previewDesign.definition.entities.find(
      (entity) => String(entity.id) === fixture.boundaryId,
    );
    expect(previewBoundary?.vertexIds.map(String)).toEqual([fixture.sourceEnd, fixture.boundaryEnd]);
    expect(plan.previewDesign.definition.vertices.some(
      (vertex) => String(vertex.id) === fixture.boundaryStart,
    )).toBe(false);
    const survivor = plan.previewDesign.definition.vertices.find(
      (vertex) => String(vertex.id) === fixture.sourceEnd,
    );
    expect(survivor?.sharedOwners).toEqual([{ entityId: fixture.boundaryId, role: 'start' }]);
    expect(JSON.stringify(plan.steps)).not.toContain('preview:');

    // 严格可解析批次 + 一次确认 = 一次 applyV2Edit = 一次 undo。
    const builder = createSketchEditBatch(fixture.design);
    applySketchV2ToolPlan(builder, plan);
    const request = builder.build();
    expect(request.ops.map((op) => op.kind)).toEqual(['updateEntity', 'mergeVertices']);
    expect(request.ops[1]).toMatchObject({
      kind: 'mergeVertices',
      survivingVertexId: fixture.sourceEnd,
      sourceVertexIds: [fixture.boundaryStart],
    });
    const captured = captureSystem(fixture.design);
    const result = await commitSketchV2ToolPlan(captured.system, plan);
    expect(result.ok).toBe(true);
    expect(captured.calls).toHaveLength(1);
  });

  it('边界端点为 shared：survivor=边界端点（保留共享链），源端点 tombstone', () => {
    const sourceId = cid(1100);
    const sourceStart = cid(1101);
    const sourceEnd = cid(1102);
    const boundaryId = cid(1110);
    const boundaryStart = cid(1111);
    const boundaryEnd = cid(1112);
    const constructionId = cid(1120);
    const constructionEnd = cid(1122);
    const sharedDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: 0 }, { x: 10, y: 10 }),
        {
          id: constructionId,
          kind: 'line',
          class: 'construction',
          origin: 'user',
          vertexIds: [boundaryStart, constructionEnd],
          geometry: { kind: 'line', start: { x: 10, y: 0 }, end: { x: 15, y: -3 } },
        },
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: 0 }, [
          { entityId: constructionId, role: 'start' },
        ]),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 10 }),
        vertexPayload(constructionEnd, constructionId, 'end', { x: 15, y: -3 }),
      ],
    );
    const plan = expectOk(planA1(sharedDesign, sourceId, boundaryId, 'enforce'));
    expect(plan.report.mergedVertexId).toBe(boundaryStart);
    expect(plan.report.retiredVertexIds).toEqual([sourceEnd]);
    expect(plan.steps.map((step) => step.kind)).toEqual(['updateEntity', 'mergeVertices']);
    expect(mergeSteps(plan)).toEqual([{
      kind: 'mergeVertices',
      survivingVertexId: boundaryStart,
      sourceVertexIds: [sourceEnd],
    }]);
    const previewSource = plan.previewDesign.definition.entities.find(
      (entity) => String(entity.id) === sourceId,
    );
    expect(previewSource?.vertexIds.map(String)).toEqual([sourceStart, boundaryStart]);
    const survivor = plan.previewDesign.definition.vertices.find(
      (vertex) => String(vertex.id) === boundaryStart,
    );
    expect(survivor?.sharedOwners?.map((owner) => String(owner.entityId)).sort()).toEqual(
      [constructionId, sourceId].sort(),
    );
  });

  it('容差：交点距端点 1e-8 ≤ 容差 → 吸附端点并 merge；1e-5 内部交点 → 旧行为仅几何', () => {
    const sourceId = cid(1200);
    const sourceStart = cid(1201);
    const sourceEnd = cid(1202);
    const boundaryId = cid(1210);
    const boundaryStart = cid(1211);
    const boundaryEnd = cid(1212);
    const withinDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: -5 }, { x: 10, y: 1e-8 }),
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: -5 }),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 1e-8 }),
      ],
    );
    const within = expectOk(planA1(withinDesign, sourceId, boundaryId, 'enforce'));
    expect(within.report.closureVertexRole).toBe('end');
    expect(updateSteps(within)[0]?.geometry).toMatchObject({ end: { x: 10, y: 1e-8 } });
    expect(mergeSteps(within)).toHaveLength(1);

    const outsideDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: -5 }, { x: 10, y: 1e-5 }),
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: -5 }),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 1e-5 }),
      ],
    );
    const outside = expectOk(planA1(outsideDesign, sourceId, boundaryId, 'enforce'));
    expect(outside.report.mergedVertexId).toBeUndefined();
    expect(mergeSteps(outside)).toHaveLength(0);
    expect(updateSteps(outside)[0]?.geometry).toMatchObject({ end: { x: 10, y: 0 } });
  });

  it('边界为 circle / 模式缺省 off → 保持旧行为（仅 updateEntity，不共享身份）', () => {
    const sourceId = cid(1300);
    const sourceStart = cid(1301);
    const sourceEnd = cid(1302);
    const circleId = cid(1310);
    const centerId = cid(1311);
    const circleDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        circlePayload(circleId, centerId, { x: 10, y: 0 }, 4),
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }),
        vertexPayload(centerId, circleId, 'center', { x: 10, y: 0 }),
      ],
    );
    const circlePlan = expectOk(planA1(circleDesign, sourceId, circleId, 'enforce'));
    expect(circlePlan.report.mergedVertexId).toBeUndefined();
    expect(circlePlan.steps.map((step) => step.kind)).toEqual(['updateEntity']);
    expect(updateSteps(circlePlan)[0]?.geometry).toMatchObject({ end: { x: 6, y: 0 } });

    const fixture = a1HitFixture();
    const off = expectOk(planA1(fixture.design, fixture.sourceId, fixture.boundaryId, undefined));
    expect(off.report.mergedVertexId).toBeUndefined();
    expect(off.steps.map((step) => step.kind)).toEqual(['updateEntity']);
  });

  it('共享源端点：all-owner 同批 updateEntity（含 construction co-owner）+ mergeVertices', () => {
    const sourceId = cid(1150);
    const sourceStart = cid(1151);
    const sourceEnd = cid(1152);
    const constructionId = cid(1160);
    const constructionEnd = cid(1162);
    const boundaryId = cid(1170);
    const boundaryStart = cid(1171);
    const boundaryEnd = cid(1172);
    const sharedSourceDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        {
          id: constructionId,
          kind: 'line',
          class: 'construction',
          origin: 'user',
          vertexIds: [sourceEnd, constructionEnd],
          geometry: { kind: 'line', start: { x: 5, y: 0 }, end: { x: 5, y: 5 } },
        },
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: 0 }, { x: 10, y: 10 }),
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }, [
          { entityId: constructionId, role: 'start' },
        ]),
        vertexPayload(constructionEnd, constructionId, 'end', { x: 5, y: 5 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: 0 }),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 10 }),
      ],
    );
    const plan = expectOk(planA1(sharedSourceDesign, sourceId, boundaryId, 'enforce'));
    expect(plan.report.mergedVertexId).toBe(sourceEnd);
    expect(plan.report.retiredVertexIds).toEqual([boundaryStart]);
    const updates = updateSteps(plan);
    expect(updates).toHaveLength(2);
    expect(updates[0]).toMatchObject({
      entityId: sourceId,
      geometry: { kind: 'line', end: { x: 10, y: 0 } },
    });
    expect(updates[1]).toMatchObject({
      entityId: constructionId,
      geometry: { kind: 'line', start: { x: 10, y: 0 } },
    });
    expect(plan.steps.at(-1)).toEqual({
      kind: 'mergeVertices',
      survivingVertexId: sourceEnd,
      sourceVertexIds: [boundaryStart],
    });
    const builder = createSketchEditBatch(sharedSourceDesign);
    applySketchV2ToolPlan(builder, plan);
    expect(builder.build().ops.map((op) => op.kind)).toEqual([
      'updateEntity',
      'updateEntity',
      'mergeVertices',
    ]);
  });

  it('arc 边界端点命中：updateEntity 源 line + mergeVertices，arc center/radius 不变', () => {
    const sourceId = cid(1250);
    const sourceStart = cid(1251);
    const sourceEnd = cid(1252);
    const arcId = cid(1260);
    const arcStart = cid(1261);
    const arcEnd = cid(1262);
    const arcCenter = cid(1263);
    const arcDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        arcPayload(arcId, arcStart, arcEnd, arcCenter, { x: 10, y: 0 }, 5, 0, Math.PI / 2),
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }),
        vertexPayload(arcStart, arcId, 'start', { x: 15, y: 0 }),
        vertexPayload(arcEnd, arcId, 'end', { x: 10, y: 5 }),
        vertexPayload(arcCenter, arcId, 'center', { x: 10, y: 0 }),
      ],
    );
    const plan = expectOk(planA1(arcDesign, sourceId, arcId, 'enforce'));
    expect(plan.report.mergedVertexId).toBe(sourceEnd);
    expect(plan.report.retiredVertexIds).toEqual([arcStart]);
    expect(plan.report.closureVertexRole).toBe('start');
    expect(updateSteps(plan)[0]?.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: 0 },
      end: { x: 15, y: 0 },
    });
    expect(mergeSteps(plan)).toEqual([{
      kind: 'mergeVertices',
      survivingVertexId: sourceEnd,
      sourceVertexIds: [arcStart],
    }]);
  });

  it('arc 源端点延伸到 line 边界端点：endAngle 吸附端点并 merge', () => {
    const arcId = cid(1270);
    const arcStart = cid(1271);
    const arcEnd = cid(1272);
    const arcCenter = cid(1273);
    const boundaryId = cid(1280);
    const boundaryStart = cid(1281);
    const boundaryEnd = cid(1282);
    const arcDesign = design(
      [
        arcPayload(arcId, arcStart, arcEnd, arcCenter, { x: 0, y: 0 }, 5, 0, Math.PI / 2),
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: -5, y: 0 }, { x: -5, y: 5 }),
      ],
      [
        vertexPayload(arcStart, arcId, 'start', { x: 5, y: 0 }),
        vertexPayload(arcEnd, arcId, 'end', { x: 0, y: 5 }),
        vertexPayload(arcCenter, arcId, 'center', { x: 0, y: 0 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: -5, y: 0 }),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: -5, y: 5 }),
      ],
    );
    const plan = expectOk(planSketchV2Extend(arcDesign, {
      entityId: arcId,
      firstClick: { x: 0, y: 5 },
      targetPoint: { x: -5, y: 0 },
      boundaryId,
      endpointMerge: 'enforce',
    }));
    expect(plan.report.mergedVertexId).toBe(arcEnd);
    expect(plan.report.retiredVertexIds).toEqual([boundaryStart]);
    const update = updateSteps(plan)[0];
    expect(update?.entityId).toBe(arcId);
    expect(update?.geometry).toMatchObject({ kind: 'arc', startAngle: 0, endAngle: Math.PI });
    expect(mergeSteps(plan)).toEqual([{
      kind: 'mergeVertices',
      survivingVertexId: arcEnd,
      sourceVertexIds: [boundaryStart],
    }]);
  });

  it('双 shared 端点 → closure-identity-conflict 零写', () => {
    const sourceId = cid(1400);
    const sourceStart = cid(1401);
    const sourceEnd = cid(1402);
    const sourceAux = cid(1403);
    const sourceAuxEnd = cid(1404);
    const boundaryId = cid(1410);
    const boundaryStart = cid(1411);
    const boundaryEnd = cid(1412);
    const boundaryAux = cid(1413);
    const boundaryAuxEnd = cid(1414);
    const sharedDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        {
          id: sourceAux,
          kind: 'line',
          class: 'construction',
          origin: 'user',
          vertexIds: [sourceEnd, sourceAuxEnd],
          geometry: { kind: 'line', start: { x: 5, y: 0 }, end: { x: 0, y: 10 } },
        },
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: 0 }, { x: 10, y: 10 }),
        {
          id: boundaryAux,
          kind: 'line',
          class: 'construction',
          origin: 'user',
          vertexIds: [boundaryStart, boundaryAuxEnd],
          geometry: { kind: 'line', start: { x: 10, y: 0 }, end: { x: 15, y: 10 } },
        },
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }, [
          { entityId: sourceAux, role: 'start' },
        ]),
        vertexPayload(sourceAuxEnd, sourceAux, 'end', { x: 0, y: 10 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: 0 }, [
          { entityId: boundaryAux, role: 'start' },
        ]),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 10 }),
        vertexPayload(boundaryAuxEnd, boundaryAux, 'end', { x: 15, y: 10 }),
      ],
    );
    const result = planA1(sharedDesign, sourceId, boundaryId, 'enforce');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue.code).toBe('web-sketch-v2-edit/closure-identity-conflict');
      expect(result.issue.reason).toBe('doubleSharedVertex');
    }
  });

  it('合并后 degree>2 → closure-unsupported 零写', () => {
    const sourceId = cid(1500);
    const sourceStart = cid(1501);
    const sourceEnd = cid(1502);
    const boundaryId = cid(1510);
    const boundaryStart = cid(1511);
    const boundaryEnd = cid(1512);
    const extraId = cid(1520);
    const extraEnd = cid(1522);
    const degreeDesign = design(
      [
        linePayload(sourceId, sourceStart, sourceEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        linePayload(boundaryId, boundaryStart, boundaryEnd, { x: 10, y: 0 }, { x: 10, y: 10 }),
        linePayload(extraId, boundaryStart, extraEnd, { x: 10, y: 0 }, { x: 15, y: 0 }),
      ],
      [
        vertexPayload(sourceStart, sourceId, 'start', { x: 0, y: 0 }),
        vertexPayload(sourceEnd, sourceId, 'end', { x: 5, y: 0 }),
        vertexPayload(boundaryStart, boundaryId, 'start', { x: 10, y: 0 }, [
          { entityId: extraId, role: 'start' },
        ]),
        vertexPayload(boundaryEnd, boundaryId, 'end', { x: 10, y: 10 }),
        vertexPayload(extraEnd, extraId, 'end', { x: 15, y: 0 }),
      ],
    );
    const result = planA1(degreeDesign, sourceId, boundaryId, 'enforce');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue.code).toBe('web-sketch-v2-edit/closure-unsupported');
      expect(result.issue.reason).toBe('endpointDegreeExceedsTwo');
    }
  });

  it('约束重绑：tombstone 端点的 binding 不删除，报告 reboundConstraintIds；批次无约束 op', () => {
    const fixture = a1HitFixture();
    const constraintId = cid(1600);
    const withConstraint = design(
      fixture.design.definition.entities as unknown as readonly unknown[],
      fixture.design.definition.vertices as unknown as readonly unknown[],
      [constraintPayload(constraintId, 'dimension', [
        { ref: { kind: 'vertex', entityId: fixture.boundaryId, vertexId: fixture.boundaryStart, role: 'start' }, role: 'point' },
        { ref: { kind: 'vertex', entityId: fixture.boundaryId, vertexId: fixture.boundaryEnd, role: 'end' }, role: 'point' },
      ], { subfamily: 'horizontal', driving: true, nominal: quantity(10) })],
    );
    const plan = expectOk(planA1(withConstraint, fixture.sourceId, fixture.boundaryId, 'enforce'));
    expect(plan.report.reboundConstraintIds).toEqual([constraintId]);
    const builder = createSketchEditBatch(withConstraint);
    applySketchV2ToolPlan(builder, plan);
    const request = builder.build();
    expect(request.ops.map((op) => op.kind)).toEqual(['updateEntity', 'mergeVertices']);
  });

  it('同一约束同时引用两个待合并端点 → closure-identity-conflict 零写', () => {
    const fixture = a1HitFixture();
    const constraintId = cid(1700);
    const duplicateBindingDesign = design(
      fixture.design.definition.entities as unknown as readonly unknown[],
      fixture.design.definition.vertices as unknown as readonly unknown[],
      [constraintPayload(constraintId, 'coincident', [
        { ref: { kind: 'vertex', entityId: fixture.sourceId, vertexId: fixture.sourceEnd, role: 'end' }, role: 'point' },
        { ref: { kind: 'vertex', entityId: fixture.boundaryId, vertexId: fixture.boundaryStart, role: 'start' }, role: 'point' },
      ])],
    );
    const result = planA1(duplicateBindingDesign, fixture.sourceId, fixture.boundaryId, 'enforce');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue.code).toBe('web-sketch-v2-edit/closure-identity-conflict');
      expect(result.issue.reason).toBe('duplicateConstraintBinding');
    }
  });

  it('一次 merge 使轮廓闭环 → shared 装配器 1 loop；mock output 经 web 读面得到 1 region', () => {
    const bottomId = cid(3000);
    const leftId = cid(3001);
    const rightId = cid(3002);
    const topId = cid(3003);
    const bottomLeft = cid(3010);
    const bottomRight = cid(3011);
    const leftTop = cid(3012);
    const rightTop = cid(3013);
    const topLeft = cid(3014);
    const closureDesign = design(
      [
        linePayload(bottomId, bottomLeft, bottomRight, { x: -5, y: -5 }, { x: 5, y: -5 }),
        linePayload(leftId, bottomLeft, leftTop, { x: -5, y: -5 }, { x: -5, y: 4 }),
        linePayload(rightId, bottomRight, rightTop, { x: 5, y: -5 }, { x: 5, y: 5 }),
        linePayload(topId, topLeft, rightTop, { x: -5, y: 5 }, { x: 5, y: 5 }),
      ],
      [
        vertexPayload(bottomLeft, bottomId, 'start', { x: -5, y: -5 }, [
          { entityId: leftId, role: 'start' },
        ]),
        vertexPayload(bottomRight, bottomId, 'end', { x: 5, y: -5 }, [
          { entityId: rightId, role: 'start' },
        ]),
        vertexPayload(leftTop, leftId, 'end', { x: -5, y: 4 }),
        vertexPayload(rightTop, rightId, 'end', { x: 5, y: 5 }, [
          { entityId: topId, role: 'end' },
        ]),
        vertexPayload(topLeft, topId, 'start', { x: -5, y: 5 }),
      ],
    );
    const plan = expectOk(planSketchV2Extend(closureDesign, {
      entityId: leftId,
      firstClick: { x: -5, y: 3 },
      targetPoint: { x: -4, y: 5 },
      boundaryId: topId,
      endpointMerge: 'enforce',
    }));
    expect(plan.report.mergedVertexId).toBe(leftTop);
    expect(plan.report.retiredVertexIds).toEqual([topLeft]);

    const merged = plan.previewDesign;
    const assembly = assembleSketchProfileChains(profileEdgesFromDesign(merged));
    expect(assembly.ok).toBe(true);
    expect(assembly.loops).toHaveLength(1);
    expect(Math.abs(assembly.loops[0]!.area)).toBeCloseTo(100, 6);

    const scope = {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    };
    const curves = merged.definition.entities.map((entity, index) => ({
      curveId: cid(5000 + index),
      entityId: String(entity.id),
      role: 'line',
      vertexIds: entity.vertexIds.map(String),
      closedSingle: false,
    }));
    const curveIdByEntity = new Map(curves.map((curve) => [curve.entityId, curve.curveId] as const));
    const chainTokens = assembly.chains[0]?.edgeTokens ?? [];
    const loops = [{
      role: 'outer',
      direction: 1,
      edgeTokens: chainTokens.map((token) => ({
        edgeId: curveIdByEntity.get(String(token.entityId))!,
        entityId: String(token.entityId),
        direction: token.direction,
      })),
      area: 100,
    }];
    const signature = computeSketchRegionSignatureFromLoopRefs(loops as never);
    if (signature === undefined) throw new Error('closure fixture region has no signature');
    const readyRaw = {
      kind: 'ready',
      sketchId: SKETCH_ID,
      sketchRevision: 3,
      designHash: DESIGN_HASH,
      outputRevision: 1,
      output: {
        scope,
        sketchId: SKETCH_ID,
        sketchRevision: 3,
        designHash: DESIGN_HASH,
        entities: merged.definition.entities.map((entity) => ({
          entityId: String(entity.id),
          kind: 'line',
          class: 'normal',
          profileEligible: true,
          geometry: entity.geometry,
        })),
        vertices: merged.definition.vertices.map((vertex) => ({
          vertexId: String(vertex.id),
          entityId: String(vertex.ownerEntityId),
          role: vertex.role,
          position: vertex.nominal,
        })),
        curves,
        regions: [{
          regionId: cid(5100),
          signature,
          loops,
          area: 100,
        }],
        wires: [],
        diagnostics: [],
        validity: {
          valid: true,
          outputEligible: true,
          solveStatus: 'solved',
          solvedHash: `sketch-solved-v1:${'e'.repeat(16)}`,
          sketchRevision: 3,
        },
      },
    };
    const parsedOutput = parseSketchV2OutputReadResultV1(readyRaw);
    expect(parsedOutput.kind).toBe('ready');
    if (parsedOutput.kind !== 'ready') return;
    const view = buildSketchV2OutputView(merged, parsedOutput);
    expect(view.kind).toBe('ready');
    if (view.kind !== 'ready') return;
    expect(view.view.regions).toHaveLength(1);
    expect(Math.abs(view.view.regions[0]!.area)).toBeCloseTo(100, 6);
    expect(view.view.previewRegions[0]?.outerBoundary).toHaveLength(4);
  });

  it('未命中（off/默认）保持旧行为：轮廓仍开放、无 merge 步骤', () => {
    const bottomId = cid(3100);
    const leftId = cid(3101);
    const rightId = cid(3102);
    const topId = cid(3103);
    const bottomLeft = cid(3110);
    const bottomRight = cid(3111);
    const leftTop = cid(3112);
    const rightTop = cid(3113);
    const topLeft = cid(3114);
    const openDesign = design(
      [
        linePayload(bottomId, bottomLeft, bottomRight, { x: -5, y: -5 }, { x: 5, y: -5 }),
        linePayload(leftId, bottomLeft, leftTop, { x: -5, y: -5 }, { x: -5, y: 4 }),
        linePayload(rightId, bottomRight, rightTop, { x: 5, y: -5 }, { x: 5, y: 5 }),
        linePayload(topId, topLeft, rightTop, { x: -5, y: 5 }, { x: 5, y: 5 }),
      ],
      [
        vertexPayload(bottomLeft, bottomId, 'start', { x: -5, y: -5 }, [
          { entityId: leftId, role: 'start' },
        ]),
        vertexPayload(bottomRight, bottomId, 'end', { x: 5, y: -5 }, [
          { entityId: rightId, role: 'start' },
        ]),
        vertexPayload(leftTop, leftId, 'end', { x: -5, y: 4 }),
        vertexPayload(rightTop, rightId, 'end', { x: 5, y: 5 }, [
          { entityId: topId, role: 'end' },
        ]),
        vertexPayload(topLeft, topId, 'start', { x: -5, y: 5 }),
      ],
    );
    const off = expectOk(planSketchV2Extend(openDesign, {
      entityId: leftId,
      firstClick: { x: -5, y: 3 },
      targetPoint: { x: -4, y: 5 },
      boundaryId: topId,
    }));
    expect(off.report.mergedVertexId).toBeUndefined();
    expect(mergeSteps(off)).toHaveLength(0);
    const assembly = assembleSketchProfileChains(profileEdgesFromDesign(off.previewDesign));
    expect(assembly.loops).toHaveLength(0);
    expect(assembly.ok).toBe(false);
    expect(assembly.diagnostics.some((entry) => entry.code === 'sketch/profile-near-miss')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// R-SKETCH-20：v2 Trim/Extend/Split 失败 toast 必须带稳定 `code @ path`。
// legacy 文案键（trim/extend/split.*）不插值 {{code}}；本层在本地化文本后追加
// 稳定标记，v1 工具不经过本函数（v1 文案逐字不变）。
// ---------------------------------------------------------------------------
describe('R-SKETCH-20 v2 编辑工具失败 toast 稳定码', () => {
  it('extend-unsupported（legacy 文案键）→ toast 含 `code @ path`，不出现裸 {{...}} 占位', () => {
    const entityId = cid(9001);
    const issue = sketchV2ToolUnsupportedTargetIssue('extend', entityId, 'circle');
    expect(issue.code).toBe('web-sketch-v2-edit/extend-unsupported');
    const toast = sketchV2EditToolIssueToast(issue);
    expect(toast).toContain(`web-sketch-v2-edit/extend-unsupported @ entity:${entityId}.kind`);
    // legacy 文案本身仍在（用户可读），但不含未插值占位符。
    expect(toast).not.toContain('{{');
  });

  it('trim-unsupported / split unsupported → 同一 `code @ path` 形式', () => {
    const entityId = cid(9002);
    const trim = sketchV2ToolUnsupportedTargetIssue('trim', entityId, 'fitSpline');
    expect(sketchV2EditToolIssueToast(trim))
      .toContain(`web-sketch-v2-edit/trim-unsupported @ entity:${entityId}.kind`);
    const split = sketchV2ToolUnsupportedTargetIssue('split', entityId, 'fitSpline');
    expect(sketchV2EditToolIssueToast(split))
      .toContain(`web-sketch-v2-edit/unsupported-entity @ entity:${entityId}.kind`);
    expect(sketchV2EditToolIssueToast(split)).not.toContain('{{');
  });

  it('v2 专用文案键（已插值 {{code}} @ {{path}}）不重复追加标记', () => {
    const toast = sketchV2EditToolIssueToast({
      code: 'web-sketch-v2-edit/invalid-frame',
      path: 'definition.plane.resolvedFrame',
      message: 'resolvedFrame must be finite',
      messageKey: 'partStudio.sketch.editV2.unavailable',
    });
    const marker = 'web-sketch-v2-edit/invalid-frame @ definition.plane.resolvedFrame';
    expect(toast).toContain(marker);
    expect(toast.split(marker)).toHaveLength(2); // marker 只出现一次
    expect(toast).not.toContain('{{');
  });

  it('dragV2 文案键（无 code 占位）→ 追加稳定 `code @ path`', () => {
    const toast = sketchV2EditToolIssueToast({
      code: 'web-sketch-v2-edit/write-target-changed',
      path: 'sketch.activeSketchId',
      message: 'the active sketch changed during the tool session',
      messageKey: 'partStudio.sketch.dragV2.writeTargetChanged',
      reason: 'writeTargetChanged',
    });
    expect(toast).toContain('web-sketch-v2-edit/write-target-changed @ sketch.activeSketchId');
    expect(toast).not.toContain('{{');
  });
});

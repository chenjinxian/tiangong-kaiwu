// C2-W05（default-off）：v2 草图 Delete 级联/共享语义与顶点拖拽 role 映射/
// 共享 all-owner 批次的纯逻辑测试。零 RPC/零 store：只断言计划与稳定失败。

import { describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import { Point3d } from '@itwin/core-geometry';
import type { CanvasSelection } from '../types.js';
import {
  planSketchV2Delete,
  planSketchV2VertexDrag,
  resolveSketchV2DeleteDragGate,
  sketchV2ScreenDeltaToLocal,
  sketchV2WriteTargetChangedIssue,
} from '../internal/sketch-v2-delete-drag.js';
import {
  ARC,
  ARC_CENTER,
  ARC_END,
  ARC_START,
  CIRCLE,
  CIRCLE_CENTER,
  CONIC,
  CONIC_CONTROL,
  CONIC_END,
  CONIC_START,
  H2_LINE,
  H2_START,
  H_END,
  H_LINE,
  H_START,
  POINT1,
  POINT1_VERTEX,
  designFixture,
  designPayload,
} from './sketch-v2-dimension-fixtures.js';
import {
  K10_FIT_SPLINE_ID,
  K10_LINE_END_VERTEX_ID,
  K10_LINE_ID,
  K10_SKETCH_ID,
  k10DesignFixture,
} from './sketch-k10-fixtures.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const quantity = (value: number): Record<string, unknown> => ({
  value,
  unit: 'mm',
  dimension: { length: 1 },
});

const DELETE_CONSTRAINT_A = cid(300);
const DELETE_CONSTRAINT_B = cid(301);
const DELETE_CONSTRAINT_C = cid(302);

/**
 * 删除夹具：在既有 line/circle/arc/conic/point 设计上追加
 * - coincident(H_START, H2_START)（两个 vertex 绑定）
 * - radius(CIRCLE)（entity 绑定尺寸）
 * - horizontal(H_START, H_END)（两个 vertex 绑定尺寸）
 */
function deleteDesign(): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as { constraints: unknown[] };
  definition.constraints = [
    {
      id: DELETE_CONSTRAINT_A,
      kind: 'coincident',
      origin: 'user',
      bindings: [
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'point' },
        { ref: { kind: 'vertex', entityId: H2_LINE, vertexId: H2_START, role: 'start' }, role: 'point' },
      ],
    },
    {
      id: DELETE_CONSTRAINT_B,
      kind: 'dimension',
      origin: 'user',
      bindings: [{ ref: { kind: 'entity', entityId: CIRCLE }, role: 'entity' }],
      dimension: { subfamily: 'radius', driving: true, nominal: quantity(3) },
    },
    {
      id: DELETE_CONSTRAINT_C,
      kind: 'dimension',
      origin: 'user',
      bindings: [
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'point' },
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'point' },
      ],
      dimension: { subfamily: 'horizontal', driving: true, nominal: quantity(10) },
    },
  ];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.deleteDesign');
  if (parsed.kind !== 'v2')
    throw new Error('delete fixture must parse as v2');
  return parsed;
}

function entitySelection(design: SketchDesignV2Read, entityId: string): CanvasSelection {
  return {
    kind: 'sketchV2Entity',
    id: entityId,
    sketchId: design.sketchId,
    sketchV2EntityId: entityId,
  };
}

function vertexSelection(
  design: SketchDesignV2Read,
  entityId: string,
  vertexId: string,
): CanvasSelection {
  return {
    kind: 'sketchV2Vertex',
    id: vertexId,
    sketchId: design.sketchId,
    sketchV2EntityId: entityId,
    sketchV2VertexId: vertexId,
  };
}

function constraintSelection(design: SketchDesignV2Read, constraintId: string): CanvasSelection {
  return {
    kind: 'sketchV2Constraint',
    id: constraintId,
    sketchId: design.sketchId,
    sketchV2ConstraintId: constraintId,
  };
}

/** 共享顶点夹具：line end 与 arc start 共用同一 vertex（都在 (5,0)）。 */
function sharedLineArcDesign(): SketchDesignV2Read {
  const sketchId = cid(700);
  const lineId = cid(701);
  const arcId = cid(702);
  const lineStartId = cid(703);
  const sharedId = cid(704);
  const arcCenterId = cid(705);
  const arcEndId = cid(706);
  const payload = {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 1,
    designHash: `sha256:${'b'.repeat(64)}`,
    journalSeq: 1,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: {
        ref: {
          refVersion: 2,
          kind: 'plane',
          scope: {
            documentRef: { documentToken: 'doc-token-1' },
            workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
            versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
            configContext: { mode: 'default' },
          },
          planeId: cid(707),
        },
        resolvedFrame: {
          origin: { x: 0, y: 0, z: 0 },
          xAxis: { x: 1, y: 0, z: 0 },
          yAxis: { x: 0, y: 1, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        {
          id: lineId,
          kind: 'line',
          class: 'normal',
          origin: 'user',
          vertexIds: [lineStartId, sharedId],
          geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 5, y: 0 } },
        },
        {
          id: arcId,
          kind: 'arc',
          class: 'normal',
          origin: 'user',
          vertexIds: [sharedId, arcEndId, arcCenterId],
          geometry: {
            kind: 'arc',
            center: { x: 0, y: 0 },
            radius: 5,
            startAngle: 0,
            endAngle: Math.PI / 2,
          },
        },
      ],
      vertices: [
        { id: lineStartId, ownerEntityId: lineId, role: 'start', nominal: { x: 0, y: 0 }, nominalSource: 'user' },
        {
          id: sharedId,
          ownerEntityId: lineId,
          role: 'end',
          sharedOwners: [{ entityId: arcId, role: 'start' }],
          nominal: { x: 5, y: 0 },
          nominalSource: 'user',
        },
        { id: arcCenterId, ownerEntityId: arcId, role: 'center', nominal: { x: 0, y: 0 }, nominalSource: 'user' },
        { id: arcEndId, ownerEntityId: arcId, role: 'end', nominal: { x: 0, y: 5 }, nominalSource: 'user' },
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId: cid(708) },
    },
  };
  const parsed = parseSketchDesignReadResultV2(payload, 'test.sharedLineArc');
  if (parsed.kind !== 'v2')
    throw new Error('shared line/arc fixture must parse as v2');
  return parsed;
}

/**
 * 不完整共享移动夹具：arc center 拖拽会移动 arc start；line start 与该 vertex
 * 共享且其几何已停在目标位置（nominal 陈旧），派生一致但不属本批更新。
 */
function staleSharedDesign(): SketchDesignV2Read {
  const sketchId = cid(800);
  const arcId = cid(801);
  const lineId = cid(802);
  const sharedId = cid(803);
  const arcCenterId = cid(804);
  const arcEndId = cid(805);
  const lineEndId = cid(806);
  const payload = {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 1,
    designHash: `sha256:${'c'.repeat(64)}`,
    journalSeq: 1,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: {
        ref: {
          refVersion: 2,
          kind: 'plane',
          scope: {
            documentRef: { documentToken: 'doc-token-1' },
            workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
            versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
            configContext: { mode: 'default' },
          },
          planeId: cid(807),
        },
        resolvedFrame: {
          origin: { x: 0, y: 0, z: 0 },
          xAxis: { x: 1, y: 0, z: 0 },
          yAxis: { x: 0, y: 1, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        {
          id: arcId,
          kind: 'arc',
          class: 'normal',
          origin: 'user',
          vertexIds: [sharedId, arcEndId, arcCenterId],
          geometry: {
            kind: 'arc',
            center: { x: 0, y: 0 },
            radius: 5,
            startAngle: 0,
            endAngle: Math.PI / 2,
          },
        },
        {
          id: lineId,
          kind: 'line',
          class: 'normal',
          origin: 'user',
          vertexIds: [sharedId, lineEndId],
          // 几何 start 已是 (6,0)（与陈旧 nominal (5,0) 不一致）。
          geometry: { kind: 'line', start: { x: 6, y: 0 }, end: { x: 12, y: 0 } },
        },
      ],
      vertices: [
        {
          id: sharedId,
          ownerEntityId: arcId,
          role: 'start',
          sharedOwners: [{ entityId: lineId, role: 'start' }],
          nominal: { x: 5, y: 0 },
          nominalSource: 'user',
        },
        { id: arcCenterId, ownerEntityId: arcId, role: 'center', nominal: { x: 0, y: 0 }, nominalSource: 'user' },
        { id: arcEndId, ownerEntityId: arcId, role: 'end', nominal: { x: 0, y: 5 }, nominalSource: 'user' },
        { id: lineEndId, ownerEntityId: lineId, role: 'end', nominal: { x: 12, y: 0 }, nominalSource: 'user' },
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId: cid(808) },
    },
  };
  const parsed = parseSketchDesignReadResultV2(payload, 'test.staleShared');
  if (parsed.kind !== 'v2')
    throw new Error('stale shared fixture must parse as v2');
  return parsed;
}

function fakeViewport(project: (point: Point3d) => { x: number; y: number }): {
  worldToView: (point: Point3d) => { x: number; y: number };
} {
  return { worldToView: vi.fn(project) };
}

describe('C2-W05 分派门（editor=enforce + v2 mode≠off + 设计 pin）', () => {
  const design = designFixture();

  it('editor off/shadow、v2 mode off、无设计视图 → legacy（v1/只读逐字不变）', () => {
    expect(resolveSketchV2DeleteDragGate({
      editorMode: 'off', v2Mode: 'enforce', designView: { design, activeSketchId: 'sk-1' }, activeSketchId: 'sk-1',
    }).kind).toBe('legacy');
    expect(resolveSketchV2DeleteDragGate({
      editorMode: 'shadow', v2Mode: 'enforce', designView: { design, activeSketchId: 'sk-1' }, activeSketchId: 'sk-1',
    }).kind).toBe('legacy');
    expect(resolveSketchV2DeleteDragGate({
      editorMode: 'enforce', v2Mode: 'off', designView: { design, activeSketchId: 'sk-1' }, activeSketchId: 'sk-1',
    }).kind).toBe('legacy');
    expect(resolveSketchV2DeleteDragGate({
      editorMode: 'enforce', v2Mode: 'shadow', activeSketchId: 'sk-1',
    }).kind).toBe('legacy');
  });

  it('活动草图缺失/与设计视图 pin 不一致 → blocked 零写', () => {
    const missing = resolveSketchV2DeleteDragGate({
      editorMode: 'enforce', v2Mode: 'shadow', designView: { design, activeSketchId: 'sk-1' }, activeSketchId: null,
    });
    expect(missing.kind).toBe('blocked');
    if (missing.kind === 'blocked') expect(missing.issue.code).toBe('web-sketch-v2-edit/design-not-active');

    const changed = resolveSketchV2DeleteDragGate({
      editorMode: 'enforce', v2Mode: 'shadow', designView: { design, activeSketchId: 'sk-1' }, activeSketchId: 'sk-2',
    });
    expect(changed.kind).toBe('blocked');
    if (changed.kind === 'blocked') expect(changed.issue.code).toBe('web-sketch-v2-edit/write-target-changed');
  });

  it('合法 v2 设计 → v2 分派并携带设计', () => {
    const gate = resolveSketchV2DeleteDragGate({
      editorMode: 'enforce', v2Mode: 'shadow', designView: { design, activeSketchId: 'sk-1' }, activeSketchId: 'sk-1',
    });
    expect(gate.kind).toBe('v2');
    if (gate.kind === 'v2') expect(gate.design.sketchId).toBe(design.sketchId);
  });
});

describe('C2-W05 Delete 计划（级联/root/共享/单批次顺序）', () => {
  it('选中 entity → 先级联绑定到该 entity（含 vertex 绑定）的约束，再 deleteEntity', () => {
    const design = deleteDesign();
    const planned = planSketchV2Delete(design, [entitySelection(design, H_LINE)]);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    // A=coincident(H_LINE start)、C=horizontal(H_LINE 两端)；B 属于 CIRCLE 不级联。
    expect(planned.plan.constraintIds).toEqual([DELETE_CONSTRAINT_A, DELETE_CONSTRAINT_C]);
    expect(planned.plan.entityIds).toEqual([H_LINE]);
  });

  it('选中尺寸 → 只 deleteConstraint；选中 circle → 只级联 radius 尺寸', () => {
    const design = deleteDesign();
    const dimensionOnly = planSketchV2Delete(design, [constraintSelection(design, DELETE_CONSTRAINT_B)]);
    expect(dimensionOnly.ok).toBe(true);
    if (dimensionOnly.ok) {
      expect(dimensionOnly.plan.constraintIds).toEqual([DELETE_CONSTRAINT_B]);
      expect(dimensionOnly.plan.entityIds).toEqual([]);
    }

    const circle = planSketchV2Delete(design, [entitySelection(design, CIRCLE)]);
    expect(circle.ok).toBe(true);
    if (circle.ok) {
      expect(circle.plan.constraintIds).toEqual([DELETE_CONSTRAINT_B]);
      expect(circle.plan.entityIds).toEqual([CIRCLE]);
    }
  });

  it('多选 entity + 尺寸 → 一个计划：约束按设计序去重、entity 按设计序', () => {
    const design = deleteDesign();
    const planned = planSketchV2Delete(design, [
      entitySelection(design, CIRCLE),
      entitySelection(design, H_LINE),
      constraintSelection(design, DELETE_CONSTRAINT_C),
    ]);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.constraintIds).toEqual([
      DELETE_CONSTRAINT_A,
      DELETE_CONSTRAINT_B,
      DELETE_CONSTRAINT_C,
    ]);
    expect(planned.plan.entityIds).toEqual([H_LINE, CIRCLE]);
  });

  it('选中 vertex → 删除其 owner entity（无 deleteVertex op）', () => {
    const design = deleteDesign();
    const planned = planSketchV2Delete(design, [vertexSelection(design, H_LINE, H_START)]);
    expect(planned.ok).toBe(true);
    if (planned.ok) {
      expect(planned.plan.entityIds).toEqual([H_LINE]);
      expect(planned.plan.constraintIds).toEqual([DELETE_CONSTRAINT_A, DELETE_CONSTRAINT_C]);
    }
  });

  it('shared vertex lineage root 删除 → fail-closed（lineageRootDeleteRequiresTransfer），零计划', () => {
    const fixture = k10DesignFixture({ sharedEnd: true });
    const planned = planSketchV2Delete(fixture.read, [
      entitySelection(fixture.read, K10_LINE_ID),
    ]);
    expect(planned.ok).toBe(false);
    if (planned.ok) return;
    expect(planned.issue.reason).toBe('lineageRootDeleteRequiresTransfer');
    expect(planned.issue.code).toBe('web-sketch-v2-edit/lineage-root-delete-requires-transfer');
  });

  it('shared vertex co-owner 删除 → 允许；同批级联绑定到该 co-owner 的约束', () => {
    const fixture = k10DesignFixture({ sharedEnd: true, coincidence: 'end' });
    const planned = planSketchV2Delete(fixture.read, [
      entitySelection(fixture.read, K10_FIT_SPLINE_ID),
    ]);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.constraintIds).toHaveLength(1);
    expect(planned.plan.entityIds).toEqual([K10_FIT_SPLINE_ID]);
  });

  it('跨设计/未知稳定身份/空选择 → 稳定 fail-closed（不猜、不静默 no-op）', () => {
    const design = deleteDesign();
    const other = vertexSelection(design, H_LINE, H_START);
    const crossDesign = planSketchV2Delete(design, [{ ...other, sketchId: cid(999) }]);
    expect(crossDesign.ok).toBe(false);
    if (!crossDesign.ok) expect(crossDesign.issue.code).toBe('web-sketch-v2-edit/design-mismatch');

    const missing = planSketchV2Delete(design, [entitySelection(design, cid(998))]);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.issue.code).toBe('web-sketch-v2-edit/missing-entity');

    const notOwned = planSketchV2Delete(design, [vertexSelection(design, H2_LINE, H_START)]);
    expect(notOwned.ok).toBe(false);
    if (!notOwned.ok) expect(notOwned.issue.code).toBe('web-sketch-v2-edit/vertex-not-owned');

    const empty = planSketchV2Delete(design, []);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.issue.code).toBe('web-sketch-v2-edit/unsupported-selection');

    const v1Only = planSketchV2Delete(design, [{
      kind: 'sketchEntity', id: 'v1-1', sketchId: 'legacy', entityId: 1,
    }]);
    expect(v1Only.ok).toBe(false);
  });
});

describe('C2-W05 顶点拖拽（role → geometry 映射）', () => {
  it('line start/end：只改对应端点，保留另一端', () => {
    const design = designFixture();
    const planned = planSketchV2VertexDrag(
      design,
      { sketchId: design.sketchId, entityId: H_LINE, vertexId: H_START },
      { du: 1, dv: 2 },
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.updates).toHaveLength(1);
    expect(planned.plan.updates[0]).toEqual({
      entityId: H_LINE,
      geometry: { kind: 'line', start: { x: 1, y: 2 }, end: { x: 10, y: 0 } },
    });
    expect(planned.plan.nominal).toEqual({ x: 1, y: 2 });
    // 入参设计不变（预览是副本）。
    const original = design.definition.entities.find((entity) => entity.id === H_LINE);
    expect(original?.geometry).toEqual({ kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } });
  });

  it('point / circle center / arc center：位置平移，其余字段保留', () => {
    const design = designFixture();
    const point = planSketchV2VertexDrag(
      design,
      { entityId: POINT1, vertexId: POINT1_VERTEX },
      { du: 2, dv: 3 },
    );
    expect(point.ok).toBe(true);
    if (point.ok) {
      expect(point.plan.updates[0]?.geometry).toEqual({ kind: 'point', position: { x: 2, y: 23 } });
    }

    const circle = planSketchV2VertexDrag(
      design,
      { entityId: CIRCLE, vertexId: CIRCLE_CENTER },
      { du: -1, dv: 4 },
    );
    expect(circle.ok).toBe(true);
    if (circle.ok) {
      expect(circle.plan.updates[0]?.geometry).toEqual({
        kind: 'circle', center: { x: 59, y: 4 }, radius: 3,
      });
    }

    const arcCenter = planSketchV2VertexDrag(
      design,
      { entityId: ARC, vertexId: ARC_CENTER },
      { du: 2, dv: 3 },
    );
    expect(arcCenter.ok).toBe(true);
    if (arcCenter.ok) {
      expect(arcCenter.plan.updates[0]?.geometry).toEqual({
        kind: 'arc',
        center: { x: 72, y: 3 },
        radius: 5,
        startAngle: 0,
        endAngle: Math.PI / 2,
      });
      // 预览同步移动弧的 start/end 顶点 nominal（几何是事实源派生）。
      const previewStart = arcCenter.plan.previewDesign.definition.vertices
        .find((vertex) => vertex.id === ARC_START);
      expect(previewStart?.nominal.x).toBeCloseTo(77, 6);
      expect(previewStart?.nominal.y).toBeCloseTo(3, 6);
    }
  });

  it('arc start/end：保持 center/radius/另一端角度（沿圆滑动，投影到圆周）', () => {
    const design = designFixture();
    // 目标沿圆周到 π/4（从 (75,0) 移到 (70+5cos45°, 5sin45°)）。
    const onCircleTarget = {
      x: 70 + 5 * Math.SQRT1_2,
      y: 5 * Math.SQRT1_2,
    };
    const onCircle = planSketchV2VertexDrag(
      design,
      { entityId: ARC, vertexId: ARC_START },
      { du: onCircleTarget.x - 75, dv: onCircleTarget.y - 0 },
    );
    expect(onCircle.ok).toBe(true);
    if (onCircle.ok) {
      const geometry = onCircle.plan.updates[0]?.geometry;
      expect(geometry?.kind).toBe('arc');
      if (geometry?.kind === 'arc') {
        expect(geometry.center).toEqual({ x: 70, y: 0 });
        expect(geometry.radius).toBe(5);
        expect(geometry.endAngle).toBe(Math.PI / 2);
        expect(geometry.startAngle).toBeCloseTo(Math.PI / 4, 12);
      }
      expect(onCircle.plan.nominal.x).toBeCloseTo(onCircleTarget.x, 6);
      expect(onCircle.plan.nominal.y).toBeCloseTo(onCircleTarget.y, 6);
    }

    // 目标不在圆周上：端点沿圆滑动（angle 取目标方向），radius/center 不变。
    const offCircle = planSketchV2VertexDrag(
      design,
      { entityId: ARC, vertexId: ARC_START },
      { du: 0, dv: 1 },
    );
    expect(offCircle.ok).toBe(true);
    if (offCircle.ok) {
      const expected = { x: 70 + 5 * (5 / Math.hypot(5, 1)), y: 5 * (1 / Math.hypot(5, 1)) };
      expect(offCircle.plan.nominal.x).toBeCloseTo(expected.x, 9);
      expect(offCircle.plan.nominal.y).toBeCloseTo(expected.y, 9);
    }

    const zeroSweep = planSketchV2VertexDrag(
      design,
      { entityId: ARC, vertexId: ARC_START },
      { du: (70 - 75), dv: (5 - 0) },
    );
    expect(zeroSweep.ok).toBe(false);
    if (!zeroSweep.ok) expect(zeroSweep.issue.code).toBe('web-sketch-v2-edit/degenerate-target');
  });

  it('conic start/end/controlPoint role 映射；fitSpline fitPoint 映射', () => {
    const design = designFixture();
    const conicStart = planSketchV2VertexDrag(
      design,
      { entityId: CONIC, vertexId: CONIC_START },
      { du: 1, dv: 1 },
    );
    expect(conicStart.ok).toBe(true);
    if (conicStart.ok) {
      expect(conicStart.plan.updates[0]?.geometry).toEqual({
        kind: 'conic', start: { x: 81, y: 1 }, control: { x: 85, y: 5 }, end: { x: 90, y: 0 }, rho: 0.5,
      });
    }

    const conicControl = planSketchV2VertexDrag(
      design,
      { entityId: CONIC, vertexId: CONIC_CONTROL },
      { du: -1, dv: 2 },
    );
    expect(conicControl.ok).toBe(true);
    if (conicControl.ok) {
      const geometry = conicControl.plan.updates[0]?.geometry;
      if (geometry?.kind === 'conic') expect(geometry.control).toEqual({ x: 84, y: 7 });
    }

    const conicEnd = planSketchV2VertexDrag(
      design,
      { entityId: CONIC, vertexId: CONIC_END },
      { du: 2, dv: -1 },
    );
    expect(conicEnd.ok).toBe(true);
    if (conicEnd.ok) {
      const geometry = conicEnd.plan.updates[0]?.geometry;
      if (geometry?.kind === 'conic') expect(geometry.end).toEqual({ x: 92, y: -1 });
    }

    const spline = k10DesignFixture();
    const fitVertex = spline.fitVertexIds[1]!;
    const fitPoint = planSketchV2VertexDrag(
      spline.read,
      { entityId: K10_FIT_SPLINE_ID, vertexId: fitVertex },
      { du: 1, dv: 1 },
    );
    expect(fitPoint.ok).toBe(true);
    if (fitPoint.ok) {
      const geometry = fitPoint.plan.updates[0]?.geometry;
      if (geometry?.kind === 'fitSpline') {
        expect(geometry.points[1]).toEqual({ x: 5, y: 2 });
        expect(geometry.points[0]).toEqual({ x: 0, y: 0 });
      }
    }
  });
});

describe('C2-W05 共享顶点拖拽（all-owner 同批 + 一致性）', () => {
  it('line end + fitSpline fitPoint 共享 → 两条 updateEntity（设计序）且 nominal 一致', () => {
    const fixture = k10DesignFixture({ sharedEnd: true });
    const planned = planSketchV2VertexDrag(
      fixture.read,
      { sketchId: K10_SKETCH_ID, entityId: K10_LINE_ID, vertexId: K10_LINE_END_VERTEX_ID },
      { du: 1, dv: 2 },
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.updates.map((update) => update.entityId))
      .toEqual([K10_LINE_ID, K10_FIT_SPLINE_ID]);
    for (const update of planned.plan.updates) {
      if (update.geometry.kind === 'line') expect(update.geometry.end).toEqual({ x: 11, y: 2 });
      if (update.geometry.kind === 'fitSpline') {
        expect(update.geometry.points.at(-1)).toEqual({ x: 11, y: 2 });
      }
    }
    expect(planned.plan.nominal).toEqual({ x: 11, y: 2 });
    const preview = planned.plan.previewDesign.definition.vertices
      .find((vertex) => vertex.id === K10_LINE_END_VERTEX_ID);
    expect(preview?.nominal).toEqual({ x: 11, y: 2 });
  });

  it('line end + arc start 共享：目标在圆周上 → 两 owner 一致；离圆 → position-mismatch', () => {
    const design = sharedLineArcDesign();
    const sharedVertexId = design.definition.vertices
      .find((vertex) => (vertex.sharedOwners?.length ?? 0) > 0)!.id;

    const onCircle = planSketchV2VertexDrag(
      design,
      { entityId: sharedLineEntityId(design), vertexId: sharedVertexId },
      {
        du: 5 * Math.SQRT1_2 - 5,
        dv: 5 * Math.SQRT1_2,
      },
    );
    expect(onCircle.ok).toBe(true);
    if (onCircle.ok) {
      expect(onCircle.plan.updates.map((update) => update.entityId).sort())
        .toEqual(design.definition.entities.map((entity) => entity.id).sort());
      expect(onCircle.plan.nominal.x).toBeCloseTo(5 * Math.SQRT1_2, 6);
      expect(onCircle.plan.nominal.y).toBeCloseTo(5 * Math.SQRT1_2, 6);
    }

    const offCircle = planSketchV2VertexDrag(
      design,
      { entityId: sharedLineEntityId(design), vertexId: sharedVertexId },
      { du: 0, dv: 1 },
    );
    expect(offCircle.ok).toBe(false);
    if (!offCircle.ok) {
      expect(offCircle.issue.reason).toBe('sharedVertexMovePositionMismatch');
    }
  });

  it('共享移动不完整（受影响共享顶点非全部 owner 在本批）→ incomplete-shared-move', () => {
    const design = staleSharedDesign();
    const arcCenter = design.definition.vertices.find((vertex) => vertex.role === 'center')!.id;
    const arcId = design.definition.entities.find((entity) => entity.kind === 'arc')!.id;
    const planned = planSketchV2VertexDrag(
      design,
      { entityId: arcId, vertexId: arcCenter },
      { du: 1, dv: 0 },
    );
    expect(planned.ok).toBe(false);
    if (!planned.ok) {
      expect(planned.issue.reason).toBe('sharedVertexMoveIncompleteBatch');
    }
  });

  it('外部引用 / 不支持 kind / 未映射 role / 非有限目标 / 未知身份 → fail-closed', () => {
    const design = designFixture();

    const external = patchEntity(design, H_LINE, { externalRefId: cid(990) });
    const externalPlan = planSketchV2VertexDrag(
      external,
      { entityId: H_LINE, vertexId: H_START },
      { du: 1, dv: 0 },
    );
    expect(externalPlan.ok).toBe(false);
    if (!externalPlan.ok) expect(externalPlan.issue.code).toBe('web-sketch-v2-edit/external-reference');

    const rectangle = patchEntity(design, H_LINE, {
      kind: 'rectangle',
      geometry: { kind: 'rectangle', firstCorner: { x: 0, y: 0 }, secondCorner: { x: 10, y: 0 } },
    });
    const rectanglePlan = planSketchV2VertexDrag(
      rectangle,
      { entityId: H_LINE, vertexId: H_START },
      { du: 1, dv: 0 },
    );
    expect(rectanglePlan.ok).toBe(false);
    if (!rectanglePlan.ok) expect(rectanglePlan.issue.code).toBe('web-sketch-v2-edit/unsupported-entity');

    const anchorRole = patchVertex(design, H_START, { role: 'anchor' });
    const anchorPlan = planSketchV2VertexDrag(
      anchorRole,
      { entityId: H_LINE, vertexId: H_START },
      { du: 1, dv: 0 },
    );
    expect(anchorPlan.ok).toBe(false);
    if (!anchorPlan.ok) expect(anchorPlan.issue.code).toBe('web-sketch-v2-edit/unmapped-role');

    const nonFinite = planSketchV2VertexDrag(
      design,
      { entityId: H_LINE, vertexId: H_START },
      { du: Number.NaN, dv: 0 },
    );
    expect(nonFinite.ok).toBe(false);
    if (!nonFinite.ok) expect(nonFinite.issue.code).toBe('web-sketch-v2-edit/non-finite-target');

    const missingVertex = planSketchV2VertexDrag(
      design,
      { entityId: H_LINE, vertexId: cid(997) },
      { du: 1, dv: 0 },
    );
    expect(missingVertex.ok).toBe(false);
    if (!missingVertex.ok) expect(missingVertex.issue.code).toBe('web-sketch-v2-edit/missing-vertex');

    const wrongOwner = planSketchV2VertexDrag(
      design,
      { entityId: H2_LINE, vertexId: H_START },
      { du: 1, dv: 0 },
    );
    expect(wrongOwner.ok).toBe(false);
    if (!wrongOwner.ok) expect(wrongOwner.issue.code).toBe('web-sketch-v2-edit/vertex-not-owned');

    const crossDesign = planSketchV2VertexDrag(
      design,
      { sketchId: cid(996), entityId: H_LINE, vertexId: H_START },
      { du: 1, dv: 0 },
    );
    expect(crossDesign.ok).toBe(false);
    if (!crossDesign.ok) expect(crossDesign.issue.code).toBe('web-sketch-v2-edit/design-mismatch');
  });
});

describe('C2-W05 屏幕位移 → 草图局部', () => {
  it('按设计帧坐标轴解 2×2 线性映射（y 反转屏幕）', () => {
    const viewport = fakeViewport((point) => ({ x: point.x * 10, y: -point.y * 10 }));
    const delta = sketchV2ScreenDeltaToLocal(viewport, {
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    }, 10, -20);
    expect(delta).not.toBeNull();
    expect(delta?.du).toBeCloseTo(1, 12);
    expect(delta?.dv).toBeCloseTo(2, 12);
  });

  it('非法帧/近平行/非有限输入 → null（放弃拖拽零写）', () => {
    const viewport = fakeViewport((point) => ({ x: point.x, y: point.y }));
    expect(sketchV2ScreenDeltaToLocal(viewport, {
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 1, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    }, 10, 10)).toBeNull();
    expect(sketchV2ScreenDeltaToLocal(viewport, {
      origin: { x: Number.NaN, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    }, 10, 10)).toBeNull();
    expect(sketchV2ScreenDeltaToLocal(viewport, {
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    }, Number.NaN, 1)).toBeNull();
  });

  it('write-target-changed 稳定工厂复用 drag 文案键', () => {
    const issue = sketchV2WriteTargetChangedIssue('sketch.activeSketchId', 'changed');
    expect(issue.code).toBe('web-sketch-v2-edit/write-target-changed');
    expect(issue.messageKey).toBe('partStudio.sketch.dragV2.writeTargetChanged');
  });
});

// ---------------------------------------------------------------------------
// Read-only design patching helpers for fail-closed branches
// ---------------------------------------------------------------------------

function patchEntity(
  design: SketchDesignV2Read,
  entityId: string,
  patch: Readonly<Record<string, unknown>>,
): SketchDesignV2Read {
  return {
    ...design,
    definition: {
      ...design.definition,
      entities: design.definition.entities.map((entity) => (
        entity.id === entityId ? { ...entity, ...patch } as never : entity
      )),
    },
  };
}

function patchVertex(
  design: SketchDesignV2Read,
  vertexId: string,
  patch: Readonly<Record<string, unknown>>,
): SketchDesignV2Read {
  return {
    ...design,
    definition: {
      ...design.definition,
      vertices: design.definition.vertices.map((vertex) => (
        vertex.id === vertexId ? { ...vertex, ...patch } as never : vertex
      )),
    },
  };
}

function sharedLineEntityId(design: SketchDesignV2Read): string {
  const line = design.definition.entities.find((entity) => entity.kind === 'line');
  if (line === undefined) throw new Error('shared fixture requires a line');
  return line.id;
}


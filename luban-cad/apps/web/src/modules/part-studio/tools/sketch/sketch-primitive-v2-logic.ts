/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04：草图图元创建（Rectangle 三变体 / Circle 两变体 / Point）的 v2 写路径
 * 纯逻辑（default off；不注册新工具，沿用既有 toolId）。
 *
 * 与 v1 payload 的语义对等（逐项，见证据文档）：
 * - 轴对齐矩形（`Sketch.Rectangle` / `Sketch.CenterRectangle`）：4 line + 1 中心
 *   point；v1 的 4 条角点 coincident 由**共享顶点**（vertexAttachments ← 同批
 *   draftVertex）结构化表达；保留 parallel×2 + perpendicular×1 + horizontal×1 +
 *   midpoint×2（中心点到两条对角线端点）。
 * - 对齐矩形（`Sketch.AlignedRectangle`）：4 line；4 角共享顶点；保留
 *   parallel×2 + perpendicular×1（v1 无中心点/horizontal）。A/B 定第一边、
 *   C 的有向高度与 v1 同一公式。
 * - 中心点圆（`Sketch.CenterCircle`）：1 circle（center 顶点由服务端分配；
 *   radius=拖距）；无约束（与 v1 一致）。
 * - 周边圆（`Sketch.PerimeterCircle`）：三点定圆 1 circle；无约束、无圆心点
 *   （与 v1 一致）。
 * - 点（`Sketch.Point`）：1 point entity；无约束（v1 的通用坐标自动焊接推断
 *   与本切片 line 同口径后置，见证据文档）。
 *
 * 边界：
 * - 一次提交 = 一个批次（矩形 = 4 createEntity [+1 中心 point] + 约束；全有或
 *   全无由 shared/服务端批次语义保证）；稳定 ID 只来自服务端。
 * - 本地退化（零宽/零高/零半径/共线/非有限）在派发前拒绝（零 `applyV2Edit`）。
 * - 不写 store、不调用 legacy `updateSketch`、不新增 undo 状态机。
 */

import type { SketchEntityClass } from '@luban-cad/shared';
import { Arc3d, Point3d } from '@itwin/core-geometry';
import type {
  SketchEditBindingInputV2,
  SketchEditVertexAttachmentInputV2,
  SketchV2EditOutcome,
} from '../../internal/sketch-v2-editor.js';
import type { SketchPoint2 } from './sketch-plane.js';
import {
  isFiniteLocalPoint,
  resolveSketchV2WritePlan,
  sketchShapeV2Failure,
  type SketchV2FailureReason,
  type SketchV2ShapeCommitResult,
  type SketchV2WriteFailure,
  type SketchV2WriteSystem,
} from './sketch-v2-write-logic.js';

/** 零长/零宽/零高判退阈值（与 v1 rectangle/circle 工具逐字一致：<1e-12）。 */
const ZERO_SIZE_EPSILON = 1e-12;

export type SketchRectangleV2Variant = 'rectangle' | 'centerRectangle' | 'alignedRectangle';
export type SketchCircleV2Variant = 'circle' | 'perimeterCircle';

export type SketchPrimitiveV2FailureCode =
  | 'web-sketch-primitive-v2/system-unavailable'
  | 'web-sketch-primitive-v2/design-not-active'
  | 'web-sketch-primitive-v2/write-target-changed'
  | 'web-sketch-primitive-v2/invalid-frame'
  | 'web-sketch-primitive-v2/invalid-point'
  | 'web-sketch-primitive-v2/degenerate';

export type SketchPrimitiveV2Failure = SketchV2WriteFailure & {
  readonly code: SketchPrimitiveV2FailureCode;
};

export type SketchPrimitiveV2CommitResult =
  | { readonly ok: false; readonly failure: SketchPrimitiveV2Failure }
  | { readonly ok: true; readonly outcome: SketchV2EditOutcome };

function failure(
  kind: SketchRectangleV2Variant | SketchCircleV2Variant | 'point',
  reason: SketchV2FailureReason,
  path: string,
  message: string,
  messageKeyOverride?: string,
): SketchPrimitiveV2Failure {
  return sketchShapeV2Failure(kind, reason, path, message, messageKeyOverride) as SketchPrimitiveV2Failure;
}

function toSharedPoint(point: SketchPoint2): { x: number; y: number } {
  return { x: point.u, y: point.v };
}

// =============================================================================
// Rectangle geometry (formulas mirror the v1 buildShape implementations)
// =============================================================================

interface RectangleCorners {
  readonly a: SketchPoint2;
  readonly b: SketchPoint2;
  readonly c: SketchPoint2;
  readonly d: SketchPoint2;
}

/** 对角两局部点 → 4 角点（与 v1 `rectangleCorners` 逐字一致）。 */
function rectangleCorners(c1: SketchPoint2, c2: SketchPoint2): RectangleCorners {
  return {
    a: { u: c1.u, v: c1.v },
    b: { u: c2.u, v: c1.v },
    c: { u: c2.u, v: c2.v },
    d: { u: c1.u, v: c2.v },
  };
}

interface RectangleShape {
  readonly corners: RectangleCorners;
  /** 轴对齐变体（Rectangle/CenterRectangle）：含可见中心 point + horizontal。 */
  readonly axisAligned: boolean;
  /** 轴对齐变体的中心（v1 中心 point 坐标）。 */
  readonly center?: SketchPoint2;
}

/**
 * 按 v1 语义计算矩形四角：
 * - rectangle：对角两点 → 轴对齐四角；
 * - centerRectangle：第一点=中心、第二点=角点 → 对角点由中心反射；
 * - alignedRectangle：A/B 定第一边，C 定有向高度（同一公式，不强制轴对齐）。
 * 退化（零宽/零高/零边）→ undefined。
 */
function rectangleShape(
  variant: SketchRectangleV2Variant,
  points: readonly SketchPoint2[],
): RectangleShape | undefined {
  if (variant === 'alignedRectangle') {
    const a = points[0];
    const b = points[1];
    const c = points[2];
    if (a === undefined || b === undefined || c === undefined) return undefined;
    const dx = b.u - a.u;
    const dy = b.v - a.v;
    const length = Math.hypot(dx, dy);
    if (length < ZERO_SIZE_EPSILON) return undefined;
    const nx = -dy / length;
    const ny = dx / length;
    const height = (c.u - a.u) * nx + (c.v - a.v) * ny;
    if (Math.abs(height) < ZERO_SIZE_EPSILON) return undefined;
    const d: SketchPoint2 = { u: a.u + nx * height, v: a.v + ny * height };
    const e: SketchPoint2 = { u: b.u + nx * height, v: b.v + ny * height };
    return { corners: { a, b, c: e, d }, axisAligned: false };
  }

  const first = points[0];
  const second = points[1];
  if (first === undefined || second === undefined) return undefined;
  const c1 = variant === 'centerRectangle'
    ? { u: 2 * first.u - second.u, v: 2 * first.v - second.v }
    : first;
  const c2 = second;
  const corners = rectangleCorners(c1, c2);
  if (
    Math.abs(corners.a.u - corners.b.u) < ZERO_SIZE_EPSILON
    || Math.abs(corners.b.v - corners.c.v) < ZERO_SIZE_EPSILON
  ) return undefined;
  return {
    corners,
    axisAligned: true,
    center: { u: (corners.a.u + corners.c.u) / 2, v: (corners.a.v + corners.c.v) / 2 },
  };
}

// =============================================================================
// Circle geometry
// =============================================================================

interface CircleShape {
  readonly center: SketchPoint2;
  readonly radius: number;
}

/** 中心点圆（与 v1 `SketchCenterCircleTool.buildShape` 同一半径公式）。 */
function centerCircleShape(center: SketchPoint2, edge: SketchPoint2): CircleShape | undefined {
  const radius = Math.hypot(center.u - edge.u, center.v - edge.v);
  if (radius < ZERO_SIZE_EPSILON) return undefined;
  return { center, radius };
}

/** 三点定圆（与 v1 `_circleFrom3Points` 逐字一致：共线/重合 → undefined）。 */
function perimeterCircleShape(
  a: SketchPoint2,
  b: SketchPoint2,
  c: SketchPoint2,
): CircleShape | undefined {
  const pa = Point3d.create(a.u, a.v, 0);
  const pb = Point3d.create(b.u, b.v, 0);
  const pc = Point3d.create(c.u, c.v, 0);
  if (pa.isAlmostEqual(pb) || pb.isAlmostEqual(pc) || pa.isAlmostEqual(pc)) return undefined;
  const curve = Arc3d.createCircularStartMiddleEnd(pa, pb, pc);
  if (!(curve instanceof Arc3d)) return undefined; // 共线 → LineString3d 退化
  const radius = curve.vector0.magnitude();
  if (radius < ZERO_SIZE_EPSILON) return undefined;
  return { center: { u: curve.center.x, v: curve.center.y }, radius };
}

// =============================================================================
// Batch keys / attachment helpers
// =============================================================================

/** 模块级单调序列：draftKey 只在批次内关联，跨提交不得复用（idMap 冲突）。 */
let primitiveDraftSequence = 0;

function nextBatchKeyFactory(prefix: string): (name: string) => string {
  const batch = ++primitiveDraftSequence;
  return (name) => `${prefix}:${batch}:${name}`;
}

/** 新实体结构角色附着到同批更早 createEntity 的顶点（共享顶点身份）。 */
function attachToDraft(
  role: 'start' | 'end' | 'center' | 'point',
  draftKey: string,
  targetRole: 'start' | 'end' | 'center' | 'point',
): SketchEditVertexAttachmentInputV2 {
  return { role, target: { kind: 'draftVertex', draftKey, role: targetRole } };
}

function draftEntityBinding(
  draftKey: string,
  role: string,
): SketchEditBindingInputV2 {
  return { ref: { kind: 'draftEntity', draftKey }, role };
}

function draftVertexBinding(
  draftKey: string,
  vertexRole: 'start' | 'end' | 'center' | 'point',
  role: string,
): SketchEditBindingInputV2 {
  return { ref: { kind: 'draftVertex', draftKey, role: vertexRole }, role };
}

// =============================================================================
// Plan / input plumbing
// =============================================================================

function planFailure(
  kind: SketchRectangleV2Variant | SketchCircleV2Variant | 'point',
  system: SketchV2WriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchPrimitiveV2Failure | undefined {
  if (system === undefined) {
    return failure(kind, 'system-unavailable', 'sketchSystem', 'sketch system is not ready');
  }
  const plan = resolveSketchV2WritePlan(system, activeSketchId, kind);
  if (plan.kind === 'v1') {
    return failure(
      kind,
      'design-not-active',
      'sketchDesign',
      'no active v2 design is loaded for the active sketch',
    );
  }
  if (plan.kind === 'blocked') return plan.failure as SketchPrimitiveV2Failure;
  return undefined;
}

function requireFinitePoints(
  kind: SketchRectangleV2Variant | SketchCircleV2Variant | 'point',
  points: readonly SketchPoint2[],
  required: number,
  label: string,
): SketchPrimitiveV2Failure | undefined {
  if (points.length < required) {
    return failure(kind, 'invalid-point', 'anchors', `${label} requires ${required} finite anchor points`);
  }
  for (let index = 0; index < required; index++) {
    if (!isFiniteLocalPoint(points[index])) {
      return failure(kind, 'invalid-point', `anchors[${index}]`, `${label} anchor ${index} must be a finite point`);
    }
  }
  return undefined;
}

// =============================================================================
// Rectangle commit (one batch: 4 lines [+ center point] + constraints)
// =============================================================================

export interface CommitSketchRectangleV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly variant: SketchRectangleV2Variant;
  /** 锚点序：rectangle/centerRectangle=2；alignedRectangle=3。 */
  readonly points: readonly SketchPoint2[];
  /** 新建曲线类别（构造模式=construction）；中心 point 与 v1 一样保持 normal。 */
  readonly entityClass?: SketchEntityClass;
}

/**
 * 矩形 v2 批次：
 * - 4 条 line：AB / BC / CD / DA；
 * - 四角共享顶点：BC.start←AB.end、CD.start←BC.end、DA.start←CD.end、
 *   DA.end←AB.start（v1 的 4 条 coincident 由结构化共享顶点等价表达）；
 * - 轴对齐变体：追加中心 point（v1 可见中心点）+ parallel×2、perpendicular、
 *   horizontal、midpoint×2（中心 ↔ 两条对角线端点）；
 * - 对齐变体：parallel×2、perpendicular（v1 无中心点/horizontal）。
 */
export async function commitSketchRectangleV2(
  input: CommitSketchRectangleV2Input,
): Promise<SketchPrimitiveV2CommitResult> {
  const planned = planFailure(input.variant, input.system, input.activeSketchId);
  if (planned !== undefined) return { ok: false, failure: planned };
  const system = input.system;
  if (system === undefined) {
    return {
      ok: false,
      failure: failure(input.variant, 'system-unavailable', 'sketchSystem', 'sketch system is not ready'),
    };
  }

  const required = input.variant === 'alignedRectangle' ? 3 : 2;
  const invalid = requireFinitePoints(input.variant, input.points, required, 'rectangle');
  if (invalid !== undefined) return { ok: false, failure: invalid };

  const shape = rectangleShape(input.variant, input.points);
  if (shape === undefined) {
    return {
      ok: false,
      failure: failure(
        input.variant,
        'degenerate',
        'anchors',
        'rectangle requires a non-zero width and height (or non-zero edge and height)',
      ),
    };
  }

  const key = nextBatchKeyFactory('rect');
  const lineClass: SketchEntityClass = input.entityClass ?? 'normal';
  const { a, b, c, d } = shape.corners;
  const outcome = await system.applyV2Edit((builder) => {
    const lAB = builder.createEntity(
      { entityClass: lineClass, geometry: { kind: 'line', start: toSharedPoint(a), end: toSharedPoint(b) } },
      { draftKey: key('l1') },
    );
    const lBC = builder.createEntity(
      {
        entityClass: lineClass,
        geometry: { kind: 'line', start: toSharedPoint(b), end: toSharedPoint(c) },
        vertexAttachments: [attachToDraft('start', lAB.draftKey, 'end')],
      },
      { draftKey: key('l2') },
    );
    const lCD = builder.createEntity(
      {
        entityClass: lineClass,
        geometry: { kind: 'line', start: toSharedPoint(c), end: toSharedPoint(d) },
        vertexAttachments: [attachToDraft('start', lBC.draftKey, 'end')],
      },
      { draftKey: key('l3') },
    );
    const lDA = builder.createEntity(
      {
        entityClass: lineClass,
        geometry: { kind: 'line', start: toSharedPoint(d), end: toSharedPoint(a) },
        vertexAttachments: [
          attachToDraft('start', lCD.draftKey, 'end'),
          attachToDraft('end', lAB.draftKey, 'start'),
        ],
      },
      { draftKey: key('l4') },
    );

    let center: ReturnType<typeof builder.createEntity> | undefined;
    if (shape.axisAligned && shape.center !== undefined) {
      // v1.23（ADR-0004）：point 不参与面域；构造模式不作用于 point（保持 normal）。
      center = builder.createEntity(
        { entityClass: 'normal', geometry: { kind: 'point', position: toSharedPoint(shape.center) } },
        { draftKey: key('center') },
      );
    }

    builder.createConstraint({
      constraintKind: 'parallel',
      bindings: [draftEntityBinding(lAB.draftKey, 'a'), draftEntityBinding(lCD.draftKey, 'b')],
    });
    builder.createConstraint({
      constraintKind: 'parallel',
      bindings: [draftEntityBinding(lBC.draftKey, 'a'), draftEntityBinding(lDA.draftKey, 'b')],
    });
    builder.createConstraint({
      constraintKind: 'perpendicular',
      bindings: [draftEntityBinding(lAB.draftKey, 'a'), draftEntityBinding(lBC.draftKey, 'b')],
    });
    if (shape.axisAligned) {
      builder.createConstraint({
        constraintKind: 'horizontal',
        bindings: [draftEntityBinding(lAB.draftKey, 'line')],
      });
    }
    if (center !== undefined) {
      // v1 midpoint 语义：中心点位于对角线 a–c 与 b–d 的中点。
      builder.createConstraint({
        constraintKind: 'midpoint',
        bindings: [
          draftEntityBinding(center.draftKey, 'point'),
          draftVertexBinding(lAB.draftKey, 'start', 'from'),
          draftVertexBinding(lBC.draftKey, 'end', 'to'),
        ],
      });
      builder.createConstraint({
        constraintKind: 'midpoint',
        bindings: [
          draftEntityBinding(center.draftKey, 'point'),
          draftVertexBinding(lBC.draftKey, 'start', 'from'),
          draftVertexBinding(lCD.draftKey, 'end', 'to'),
        ],
      });
    }
  });

  return { ok: true, outcome };
}

// =============================================================================
// Circle commit (one batch: one circle entity)
// =============================================================================

export interface CommitSketchCircleV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly variant: SketchCircleV2Variant;
  /** centerCircle=2（圆心+半径点）；perimeterCircle=3（圆上三点）。 */
  readonly points: readonly SketchPoint2[];
  readonly entityClass?: SketchEntityClass;
}

/**
 * 圆 v2 批次：单个 `createEntity` circle（center 顶点由服务端分配；radius 由
 * geometry 提供）；无约束/无附着（与 v1 两变体一致）。
 */
export async function commitSketchCircleV2(
  input: CommitSketchCircleV2Input,
): Promise<SketchPrimitiveV2CommitResult> {
  const planned = planFailure(input.variant, input.system, input.activeSketchId);
  if (planned !== undefined) return { ok: false, failure: planned };
  const system = input.system;
  if (system === undefined) {
    return {
      ok: false,
      failure: failure(input.variant, 'system-unavailable', 'sketchSystem', 'sketch system is not ready'),
    };
  }

  const required = input.variant === 'perimeterCircle' ? 3 : 2;
  const invalid = requireFinitePoints(input.variant, input.points, required, 'circle');
  if (invalid !== undefined) return { ok: false, failure: invalid };

  let shape: CircleShape | undefined;
  if (input.variant === 'perimeterCircle') {
    const [a, b, c] = input.points as [SketchPoint2, SketchPoint2, SketchPoint2];
    shape = perimeterCircleShape(a, b, c);
  } else {
    const [center, edge] = input.points as [SketchPoint2, SketchPoint2];
    shape = centerCircleShape(center, edge);
  }
  if (shape === undefined) {
    const key = input.variant === 'perimeterCircle'
      ? 'partStudio.sketch.create.toasts.colinearCircle'
      : undefined;
    return {
      ok: false,
      failure: failure(
        input.variant,
        'degenerate',
        'anchors',
        'circle requires a non-zero radius (and three non-collinear points for perimeter circle)',
        key,
      ),
    };
  }

  const circle = shape;
  const key = nextBatchKeyFactory(input.variant === 'perimeterCircle' ? 'perimeter-circle' : 'circle');
  const outcome = await system.applyV2Edit((builder) => {
    builder.createEntity(
      {
        entityClass: input.entityClass ?? 'normal',
        geometry: { kind: 'circle', center: toSharedPoint(circle.center), radius: circle.radius },
      },
      { draftKey: key('c1') },
    );
  });
  return { ok: true, outcome };
}

// =============================================================================
// Point commit (one batch: one point entity)
// =============================================================================

export interface CommitSketchPointV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly point: SketchPoint2;
  /** 与 v1 `Sketch.Point` 一致：点实体不参与构造模式，缺省 normal。 */
  readonly entityClass?: SketchEntityClass;
}

/** 点 v2 批次：单个 `createEntity` point。 */
export async function commitSketchPointV2(
  input: CommitSketchPointV2Input,
): Promise<SketchPrimitiveV2CommitResult> {
  const planned = planFailure('point', input.system, input.activeSketchId);
  if (planned !== undefined) return { ok: false, failure: planned };
  const system = input.system;
  if (system === undefined) {
    return {
      ok: false,
      failure: failure('point', 'system-unavailable', 'sketchSystem', 'sketch system is not ready'),
    };
  }
  if (!isFiniteLocalPoint(input.point)) {
    return {
      ok: false,
      failure: failure('point', 'invalid-point', 'point', 'sketch point must be a finite point'),
    };
  }

  const key = nextBatchKeyFactory('point');
  const outcome = await system.applyV2Edit((builder) => {
    builder.createEntity(
      { entityClass: input.entityClass ?? 'normal', geometry: { kind: 'point', position: toSharedPoint(input.point) } },
      { draftKey: key('p1') },
    );
  });
  return { ok: true, outcome };
}

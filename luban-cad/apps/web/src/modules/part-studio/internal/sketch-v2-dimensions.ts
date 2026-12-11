/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07 v2 dimension display slice（2026-12-09，只读显示投影，默认 off）：
 * 严格 `SketchDesignV2Read` 中的 `dimension` 约束 → viewer
 * `SketchDimensionAnnotation`（世界系锚点 + 标签文本）。
 *
 * 边界（硬约束）：
 * - 只消费 `getSketchDesign` 严格解析后的 v2 设计；**不读 v1 `SketchDto`/
 *   数字 id/坐标反推**，不写 params/BIS，不发 RPC，不触发 solve/rebuild。
 * - 数值与锚点全部由 **design nominal**（顶点 `nominal` / 实体名义几何）测量，
 *   不读存储的 `dimension.nominal` 数值伪造标签：v2 design 没有 solved 状态，
 *   名义几何就是显示事实。若名义几何与设计意图不一致（未求解），标签显示
 *   当前画出的名义值；无法由名义几何测量时整条跳过（不猜、不 fallback）。
 * - `driving/driven` 来自 `dimension.driving`；两者都投影名义测量值。Phase A
 *   （`showExpressions`，仅 `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce`）：
 *   driving + `dimension.expression` → `ƒ ` 前缀 + 表达式气泡
 *   `(<text>) mm|deg`（ratio 无单位）；缺省 false 逐字不变。driven 不显示
 *   `ƒ`（strict parser 也拒绝 driven+expression）。
 * - Phase B（`showDrivenReference`，仅 `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce`）：
 *   driven 尺寸若宿主提供**与当前 design head 严格 pin 匹配**的已验证
 *   `getSketchV2Output` ready 输出，则从 solved 几何测量显示；否则显示 design
 *   nominal 并追加 locale-neutral 参考标记 ` (ref)`（参考/未求解，绝不把
 *   nominal 冒充 solved）。本模块零 RPC：输出只能由宿主传入，从不在此获取。
 *   driving 标签语义不变；缺省 false 逐字不变。
 * - 尺寸标注只做显示增强：不参与拾取/写事务/undo/选择权威；不宣称 solved。
 * - 输出确定性：按 dimension constraint canonical id 码元升序；同一设计 →
 *   byte-identical 顺序；不修改输入设计。
 *
 * 本切片 subfamily 覆盖（11 个）：
 * - horizontal / vertical：两 vertex binding，名义 Δx/Δy；锚点对按 v1 线性
 *   规则（第二点投影到第一点的轴向，保证尺寸线方向与轴测值一致）。
 * - minimumDistance：两 entity binding；point/point、point/line（无限直线
 *   垂足，v1 语义）、parallel line/line（v1 平行线最近对）。其它实体形态跳过
 *   （不把圆/弧的心距冒充最短距离）。
 * - angle：两 line binding；名义夹角（度，0..180），按 branch `acute`/`obtuse`
 *   取补角（射线按需关于交点翻转），`directed` 取画出的两射线夹角。
 * - diameter / radius：circle/arc 半径/直径；锚点弧中点（圆取 45°），viewer
 *   radial 引线；文本 `⌀`/`R` 前缀。
 * - arcLength：arc 半径 × |sweep|；锚点弧中点，radial 引线；文本 `⌒` 前缀
 *   （viewer 无弧长专用注解 kind，本切片复用 radial，见证据文档）。
 * - splinePoint：两 vertex binding 的名义点距（owner kind 不限，与 shared
 *   binding shape 校验一致）。
 * - centerline：三 entity binding（[entityA, entityB, construction line]）；
 *   测量 entityA 代表点到构造中心线的距离（harness 的 half-distance 语义；
 *   line→平行线最近对、point/circle/arc→垂足）。
 * - conicRho：conic `geometry.rho`（0<rho<1，无量纲），文本 `ρ` + 4 位小数；
 *   引线从控制点指向 conic 中点（t=0.5，shared `sampleConic` 采样中点）。
 * - sketchToPlane：跳过——design read 只带 pinned external `PersistentRefV2`，
 *   没有已解析外部平面原点/法向；本层不查询后端（零 RPC）。
 *
 * 跳过项（绝不画假标注）：binding 身份缺失、非本 subfamily 形态、几何非法/
 * 非有限、退化线/零距离、不可绘制锚点、非法平面帧（整帧 fail-closed）、
 * 未知 subfamily。
 */

import type { Point3d, Vector3d } from '@itwin/core-geometry';
import {
  CONIC_SAMPLE_SEGMENTS,
  sampleConic,
  type SketchConstraint,
  type SketchConstraintBinding,
  type SketchDesignV2Read,
  type SketchDimensionAngleBranch,
  type SketchEntityV2,
  type SketchOutput,
  type SketchV2OutputReadReady,
  type SketchVertexV2,
} from '@luban-cad/shared';
import type { SketchDimensionAnnotation } from '@luban-cad/viewer';
import type { SketchPlaneFrame } from '../tools/sketch/sketch-plane.js';
import { sketchV2PlaneFrameFromDesign } from '../tools/sketch/sketch-v2-plane-frame.js';
import {
  ANGLE_DIMENSION_LABEL_DECIMALS,
  EXPRESSION_DIMENSION_PREFIX,
  formatSketchDimensionValue,
} from './sketch-annotations.js';
import { formatSketchV2DimensionExpressionBubble } from './sketch-v2-dimension-expression.js';

/**
 * conicRho 标签小数位：rho 是严格 (0,1) 的无量纲比；4 位可在不冒充精确值的
 * 前提下区分 1/3（0.3333）等常见值（与 v1 长度 2 位/角度 3 位分开记录）。
 */
export const CONIC_RHO_LABEL_DECIMALS = 4;

const EPS = 1e-9;
const DEGREES_PER_RADIAN = 180 / Math.PI;
/** 圆（非弧）的径向标注引线落点角（45°，v1 同口径）。 */
const CIRCLE_MID_ANGLE = Math.PI / 4;

interface LocalPoint {
  readonly x: number;
  readonly y: number;
}

interface LineGeometry {
  readonly start: LocalPoint;
  readonly end: LocalPoint;
}

interface CircularGeometry {
  readonly center: LocalPoint;
  readonly radius: number;
  /** arc only; circle keeps undefined. */
  readonly startAngle?: number;
  readonly endAngle?: number;
}

interface DesignIndex {
  readonly entities: ReadonlyMap<string, SketchEntityV2>;
  readonly vertices: ReadonlyMap<string, SketchVertexV2>;
}

interface ResolvedVertexBinding {
  readonly vertex: SketchVertexV2;
  readonly entity: SketchEntityV2;
}

// =============================================================================
// Small finite/geometry helpers (design nominal only)
// =============================================================================

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFinitePoint(point: { readonly x: number; readonly y: number } | undefined): point is LocalPoint {
  return point !== undefined && isFiniteNumber(point.x) && isFiniteNumber(point.y);
}

function finitePoint(
  point: { readonly x: number; readonly y: number } | undefined,
): LocalPoint | undefined {
  return isFinitePoint(point) ? { x: point.x, y: point.y } : undefined;
}

function isFinitePoint3(point: Point3d | undefined): point is Point3d {
  return point !== undefined
    && isFiniteNumber(point.x)
    && isFiniteNumber(point.y)
    && isFiniteNumber(point.z);
}

function midpoint(a: LocalPoint, b: LocalPoint): LocalPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distanceSquared(a: LocalPoint, b: LocalPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function distance(a: LocalPoint, b: LocalPoint): number {
  return Math.sqrt(distanceSquared(a, b));
}

function pointOnCircle(center: LocalPoint, radius: number, angle: number): LocalPoint {
  return {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * Math.sin(angle),
  };
}

function lineGeometry(entity: SketchEntityV2): LineGeometry | undefined {
  if (entity.kind !== 'line')
    return undefined;
  const start = finitePoint(entity.geometry.start);
  const end = finitePoint(entity.geometry.end);
  if (start === undefined || end === undefined)
    return undefined;
  if (distanceSquared(start, end) <= EPS * EPS)
    return undefined;
  return { start, end };
}

/**
 * circle/arc 名义圆心与半径。arc 还要求 start/end 角有限且 sweep 非零
 * （非法弧不画假标注）；circle 无 start/end。
 */
function circularGeometry(entity: SketchEntityV2): CircularGeometry | undefined {
  if (entity.kind !== 'circle' && entity.kind !== 'arc')
    return undefined;
  const center = finitePoint(entity.geometry.center);
  const { radius } = entity.geometry;
  if (center === undefined || !isFiniteNumber(radius) || radius <= 0)
    return undefined;
  if (entity.kind === 'circle')
    return { center, radius };
  const { startAngle, endAngle } = entity.geometry;
  if (
    !isFiniteNumber(startAngle)
    || !isFiniteNumber(endAngle)
    || startAngle === endAngle
  ) {
    return undefined;
  }
  return { center, radius, startAngle, endAngle };
}

/** circle → 45°；arc → 起止角中点（v1 半径/直径锚点口径）。 */
function circularMidAngle(circular: CircularGeometry): number {
  if (circular.startAngle === undefined || circular.endAngle === undefined)
    return CIRCLE_MID_ANGLE;
  return circular.startAngle + (circular.endAngle - circular.startAngle) / 2;
}

/**
 * 实体代表点（centerline 的 v1 距离形态）：point=位置；line=中点；
 * circle/arc=圆心。其它 kind 无本切片稳定代表点 → undefined。
 */
function entityRepresentativePoint(entity: SketchEntityV2): LocalPoint | undefined {
  switch (entity.kind) {
    case 'point':
      return finitePoint(entity.geometry.position);
    case 'line': {
      const line = lineGeometry(entity);
      return line === undefined ? undefined : midpoint(line.start, line.end);
    }
    case 'circle':
    case 'arc':
      return finitePoint(entity.geometry.center);
    default:
      return undefined;
  }
}

function projectToInfiniteLine(
  point: LocalPoint,
  line: LineGeometry,
): LocalPoint | undefined {
  const dx = line.end.x - line.start.x;
  const dy = line.end.y - line.start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < EPS)
    return undefined;
  const t = ((point.x - line.start.x) * dx + (point.y - line.start.y) * dy) / lengthSquared;
  const foot = { x: line.start.x + t * dx, y: line.start.y + t * dy };
  return isFinitePoint(foot) ? foot : undefined;
}

/**
 * 两无限直线交点；平行/退化返回 undefined（角度标注顶点，v1 同口径）。
 */
function lineIntersection(left: LineGeometry, right: LineGeometry): LocalPoint | undefined {
  const ax = left.end.x - left.start.x;
  const ay = left.end.y - left.start.y;
  const bx = right.end.x - right.start.x;
  const by = right.end.y - right.start.y;
  const cross = ax * by - ay * bx;
  const leftLength = Math.hypot(ax, ay);
  const rightLength = Math.hypot(bx, by);
  if (
    leftLength < EPS
    || rightLength < EPS
    || Math.abs(cross) <= EPS * leftLength * rightLength
  ) {
    return undefined;
  }
  const dx = right.start.x - left.start.x;
  const dy = right.start.y - left.start.y;
  const t = (dx * by - dy * bx) / cross;
  const vertex = { x: left.start.x + ax * t, y: left.start.y + ay * t };
  return isFinitePoint(vertex) ? vertex : undefined;
}

/** 线段上离交点较远的端点（标注射线朝线段主体一侧，v1 同口径）。 */
function fartherEndpoint(line: LineGeometry, vertex: LocalPoint): LocalPoint {
  const toStart = distanceSquared(line.start, vertex);
  const toEnd = distanceSquared(line.end, vertex);
  return toStart >= toEnd ? line.start : line.end;
}

/** 射线关于交点翻转（走无限直线的另一侧，用于 acute/obtuse 补角）。 */
function reflectedAcross(point: LocalPoint, vertex: LocalPoint): LocalPoint {
  return { x: 2 * vertex.x - point.x, y: 2 * vertex.y - point.y };
}

/** 两条射线的夹角（度，0..180）；退化射线 → undefined。 */
function angleDegrees(vertex: LocalPoint, a: LocalPoint, b: LocalPoint): number | undefined {
  const ax = a.x - vertex.x;
  const ay = a.y - vertex.y;
  const bx = b.x - vertex.x;
  const by = b.y - vertex.y;
  const lengthA = Math.hypot(ax, ay);
  const lengthB = Math.hypot(bx, by);
  if (lengthA < EPS || lengthB < EPS)
    return undefined;
  const cosine = Math.min(1, Math.max(-1, (ax * bx + ay * by) / (lengthA * lengthB)));
  return Math.acos(cosine) * DEGREES_PER_RADIAN;
}

/**
 * 平行线最近距离锚点对（v1 口径）：投影重叠 → 重叠区中点；有缺口 → 缺口
 * 正中垂线锚点。非平行/退化 → undefined。
 */
function parallelClosestPair(
  lineA: LineGeometry,
  lineB: LineGeometry,
): [LocalPoint, LocalPoint] | undefined {
  const ax = lineA.end.x - lineA.start.x;
  const ay = lineA.end.y - lineA.start.y;
  const bx = lineB.end.x - lineB.start.x;
  const by = lineB.end.y - lineB.start.y;
  const lengthA = Math.hypot(ax, ay);
  const lengthB = Math.hypot(bx, by);
  if (lengthA < EPS || lengthB < EPS)
    return undefined;
  const cross = ax * by - ay * bx;
  if (Math.abs(cross) > EPS * lengthA * lengthB)
    return undefined;

  const lengthASquared = ax * ax + ay * ay;
  const t1 = ((lineB.start.x - lineA.start.x) * ax + (lineB.start.y - lineA.start.y) * ay) / lengthASquared;
  const t2 = ((lineB.end.x - lineA.start.x) * ax + (lineB.end.y - lineA.start.y) * ay) / lengthASquared;
  const low = Math.max(0, Math.min(t1, t2));
  const high = Math.min(1, Math.max(t1, t2));
  let anchor: LocalPoint;
  if (low <= high) {
    const t = (low + high) / 2;
    anchor = { x: lineA.start.x + ax * t, y: lineA.start.y + ay * t };
  } else {
    const endT = Math.min(t1, t2) > 1 ? 1 : 0;
    const endA = { x: lineA.start.x + ax * endT, y: lineA.start.y + ay * endT };
    const endB = distanceSquared(endA, lineB.start) <= distanceSquared(endA, lineB.end)
      ? lineB.start
      : lineB.end;
    const gapMid = midpoint(endA, endB);
    const foot = projectToInfiniteLine(gapMid, lineA);
    if (foot === undefined)
      return undefined;
    anchor = foot;
  }
  const footOnB = projectToInfiniteLine(anchor, lineB);
  if (footOnB === undefined)
    return undefined;
  return [anchor, footOnB];
}

/**
 * minimumDistance 的实体距离锚点（只接受 point/line 的 v1 距离形态）：
 * point-point、point-line（无限直线垂足）、parallel line-line。
 * circle/arc/conic 等不把圆心距/近似距冒充最短距离 → undefined。
 */
function entityDistanceAnchors(
  first: SketchEntityV2,
  second: SketchEntityV2,
): [LocalPoint, LocalPoint] | undefined {
  const pointA = first.kind === 'point' ? finitePoint(first.geometry.position) : undefined;
  const pointB = second.kind === 'point' ? finitePoint(second.geometry.position) : undefined;
  const lineA = lineGeometry(first);
  const lineB = lineGeometry(second);
  if (pointA !== undefined && pointB !== undefined)
    return [pointA, pointB];
  if (pointA !== undefined && lineB !== undefined) {
    const foot = projectToInfiniteLine(pointA, lineB);
    return foot === undefined ? undefined : [pointA, foot];
  }
  if (lineA !== undefined && pointB !== undefined) {
    const foot = projectToInfiniteLine(pointB, lineA);
    return foot === undefined ? undefined : [foot, pointB];
  }
  if (lineA !== undefined && lineB !== undefined)
    return parallelClosestPair(lineA, lineB);
  return undefined;
}

/**
 * centerline 尺寸：测量第一个实体到构造中心线的距离（harness half-distance
 * 语义）。仅接受 v1 代表点形态（point/circle/arc）与 line 平行形态。
 */
function centerlineDistanceAnchors(
  entity: SketchEntityV2,
  centerline: LineGeometry,
): [LocalPoint, LocalPoint] | undefined {
  if (entity.kind === 'line') {
    const line = lineGeometry(entity);
    return line === undefined ? undefined : parallelClosestPair(line, centerline);
  }
  const representative = entityRepresentativePoint(entity);
  if (representative === undefined)
    return undefined;
  const foot = projectToInfiniteLine(representative, centerline);
  return foot === undefined ? undefined : [representative, foot];
}

// =============================================================================
// Design index / binding resolution (strict)
// =============================================================================

function indexDesign(design: SketchDesignV2Read): DesignIndex {
  const definition = design?.definition;
  return {
    entities: new Map(
      (definition?.entities ?? []).map((entity) => [entity.id, entity] as const),
    ),
    vertices: new Map(
      (definition?.vertices ?? []).map((vertex) => [vertex.id, vertex] as const),
    ),
  };
}

/**
 * 已验证 solved 输出的严格 head pin 校验（Phase B）：
 * - envelope 与 `output` 自身的 sketchId/sketchRevision/designHash 都必须与
 *   当前设计读面相等（任一不匹配 → 不使用，绝不显示过期 solved）；
 * - validity 必须是 `solved` + `valid` + `outputEligible`，且 validity 的
 *   sketchRevision 同样等于当前设计 revision。
 *
 * 返回 output 供 solved 几何测量；不返回部分/降级对象。
 */
function verifiedSolvedOutput(
  design: SketchDesignV2Read,
  ready: SketchV2OutputReadReady | undefined,
): SketchOutput | undefined {
  if (ready === undefined || ready.kind !== 'ready')
    return undefined;
  if (
    ready.sketchId !== design.sketchId
    || ready.sketchRevision !== design.sketchRevision
    || ready.designHash !== design.designHash
  ) {
    return undefined;
  }
  const output = ready.output;
  if (output === undefined)
    return undefined;
  if (
    output.sketchId !== design.sketchId
    || output.sketchRevision !== design.sketchRevision
    || output.designHash !== design.designHash
  ) {
    return undefined;
  }
  const validity = output.validity;
  if (
    validity === undefined
    || validity.valid !== true
    || validity.outputEligible !== true
    || validity.solveStatus !== 'solved'
    || validity.sketchRevision !== design.sketchRevision
  ) {
    return undefined;
  }
  return output;
}

/**
 * solved 输出 → 与设计索引同形的只读索引（几何/顶点位置来自 output）。
 * 只用于同一 subfamily 测量函数；binding 身份仍是设计约束里的稳定 ID，
 * 不读 v1 数字 id、不按坐标反推。
 */
function indexSolvedOutput(output: SketchOutput): DesignIndex {
  const entities = new Map<string, SketchEntityV2>();
  for (const entity of output.entities ?? []) {
    entities.set(entity.entityId, {
      id: entity.entityId,
      kind: entity.kind,
      class: entity.class,
      origin: 'user',
      vertexIds: [],
      geometry: entity.geometry,
    } as SketchEntityV2);
  }
  const vertices = new Map<string, SketchVertexV2>();
  for (const vertex of output.vertices ?? []) {
    vertices.set(vertex.vertexId, {
      id: vertex.vertexId,
      ownerEntityId: vertex.entityId,
      role: vertex.role,
      nominal: vertex.position,
      nominalSource: 'user',
    } as SketchVertexV2);
  }
  return { entities, vertices };
}

function vertexBelongsToEntity(vertex: SketchVertexV2, entityId: string): boolean {
  if (vertex.ownerEntityId === entityId)
    return true;
  return vertex.sharedOwners?.some((owner) => owner.entityId === entityId) ?? false;
}

function resolveEntityBinding(
  binding: SketchConstraintBinding,
  index: DesignIndex,
): SketchEntityV2 | undefined {
  if (binding.ref.kind !== 'entity')
    return undefined;
  return index.entities.get(binding.ref.entityId);
}

function resolveVertexBinding(
  binding: SketchConstraintBinding,
  index: DesignIndex,
): ResolvedVertexBinding | undefined {
  if (binding.ref.kind !== 'vertex')
    return undefined;
  const entity = index.entities.get(binding.ref.entityId);
  const vertex = index.vertices.get(binding.ref.vertexId);
  if (entity === undefined || vertex === undefined)
    return undefined;
  if (!vertexBelongsToEntity(vertex, binding.ref.entityId))
    return undefined;
  return { vertex, entity };
}

function resolveEntityBindings(
  constraint: SketchConstraint,
  index: DesignIndex,
  count: number,
): readonly SketchEntityV2[] | undefined {
  if (constraint.bindings.length !== count)
    return undefined;
  const resolved: SketchEntityV2[] = [];
  for (const binding of constraint.bindings) {
    const entity = resolveEntityBinding(binding, index);
    if (entity === undefined)
      return undefined;
    resolved.push(entity);
  }
  return resolved;
}

function resolveVertexBindings(
  constraint: SketchConstraint,
  index: DesignIndex,
  count: number,
): readonly ResolvedVertexBinding[] | undefined {
  if (constraint.bindings.length !== count)
    return undefined;
  const resolved: ResolvedVertexBinding[] = [];
  for (const binding of constraint.bindings) {
    const bindingValue = resolveVertexBinding(binding, index);
    if (bindingValue === undefined)
      return undefined;
    resolved.push(bindingValue);
  }
  return resolved;
}

// =============================================================================
// Sketch-local center + v1 side rule
// =============================================================================

function collectEntityPoints(entity: SketchEntityV2, points: LocalPoint[]): void {
  switch (entity.kind) {
    case 'point': {
      const point = finitePoint(entity.geometry.position);
      if (point !== undefined)
        points.push(point);
      return;
    }
    case 'line': {
      const start = finitePoint(entity.geometry.start);
      const end = finitePoint(entity.geometry.end);
      if (start !== undefined)
        points.push(start);
      if (end !== undefined)
        points.push(end);
      return;
    }
    case 'circle':
    case 'arc': {
      const { center, radius } = entity.geometry;
      const centerPoint = finitePoint(center);
      if (centerPoint === undefined || !isFiniteNumber(radius) || radius <= 0)
        return;
      points.push(
        { x: centerPoint.x - radius, y: centerPoint.y },
        { x: centerPoint.x + radius, y: centerPoint.y },
        { x: centerPoint.x, y: centerPoint.y - radius },
        { x: centerPoint.x, y: centerPoint.y + radius },
      );
      return;
    }
    case 'conic': {
      for (const point of [entity.geometry.start, entity.geometry.control, entity.geometry.end]) {
        const finite = finitePoint(point);
        if (finite !== undefined)
          points.push(finite);
      }
      return;
    }
    case 'fitSpline': {
      for (const point of entity.geometry.points) {
        const finite = finitePoint(point);
        if (finite !== undefined)
          points.push(finite);
      }
      return;
    }
    case 'bezier': {
      for (const point of entity.geometry.controlPoints) {
        const finite = finitePoint(point);
        if (finite !== undefined)
          points.push(finite);
      }
      return;
    }
    case 'polyline': {
      for (const point of entity.geometry.points) {
        const finite = finitePoint(point);
        if (finite !== undefined)
          points.push(finite);
      }
      return;
    }
    default:
      return;
  }
}

/** 索引内几何包围盒中心（标注「远离中心」规则基准；v1 `sketchLocalCenter` 同义）。 */
function indexCenter(index: DesignIndex): LocalPoint {
  const points: LocalPoint[] = [];
  for (const vertex of index.vertices.values()) {
    const nominal = finitePoint(vertex.nominal);
    if (nominal !== undefined)
      points.push(nominal);
  }
  for (const entity of index.entities.values())
    collectEntityPoints(entity, points);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    if (!isFinitePoint(point))
      continue;
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  if (!Number.isFinite(minX))
    return { x: 0, y: 0 };
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/** 远离草图中心的标注侧向（局部单位向量，v1 同口径）。 */
function sideDirection(
  a: LocalPoint,
  b: LocalPoint,
  center: LocalPoint,
): LocalPoint | undefined {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < EPS)
    return undefined;
  let nx = -dy / length;
  let ny = dx / length;
  const mid = midpoint(a, b);
  const awayX = mid.x - center.x;
  const awayY = mid.y - center.y;
  const dot = awayX * nx + awayY * ny;
  if (dot < -EPS || (Math.abs(dot) <= EPS && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  return { x: nx, y: ny };
}

function toWorld(frame: SketchPlaneFrame, point: LocalPoint): Point3d | undefined {
  const world = frame.toWorld({ u: point.x, v: point.y });
  return isFinitePoint3(world) ? world : undefined;
}

function sideWorld(frame: SketchPlaneFrame, side: LocalPoint): Vector3d {
  return frame.xDir.scale(side.x).plus(frame.yDir.scale(side.y));
}

// =============================================================================
// Annotation builders
// =============================================================================

function linearAnnotation(
  frame: SketchPlaneFrame,
  id: string,
  a: LocalPoint,
  b: LocalPoint,
  text: string,
  center: LocalPoint,
): SketchDimensionAnnotation | undefined {
  const side = sideDirection(a, b, center);
  if (side === undefined)
    return undefined;
  const worldA = toWorld(frame, a);
  const worldB = toWorld(frame, b);
  if (worldA === undefined || worldB === undefined)
    return undefined;
  return {
    kind: 'linear',
    id,
    a: worldA,
    b: worldB,
    side: sideWorld(frame, side),
    text,
  };
}

function radialAnnotation(
  frame: SketchPlaneFrame,
  id: string,
  centerLocal: LocalPoint,
  pointLocal: LocalPoint,
  text: string,
): SketchDimensionAnnotation | undefined {
  const dx = pointLocal.x - centerLocal.x;
  const dy = pointLocal.y - centerLocal.y;
  const length = Math.hypot(dx, dy);
  if (length < EPS)
    return undefined;
  const worldCenter = toWorld(frame, centerLocal);
  const worldPoint = toWorld(frame, pointLocal);
  if (worldCenter === undefined || worldPoint === undefined)
    return undefined;
  return {
    kind: 'radial',
    id,
    center: worldCenter,
    point: worldPoint,
    side: sideWorld(frame, { x: dx / length, y: dy / length }),
    text,
  };
}

function angularAnnotation(
  frame: SketchPlaneFrame,
  id: string,
  vertexLocal: LocalPoint,
  rayA: LocalPoint,
  rayB: LocalPoint,
  text: string,
): SketchDimensionAnnotation | undefined {
  if (
    distanceSquared(vertexLocal, rayA) <= EPS * EPS
    || distanceSquared(vertexLocal, rayB) <= EPS * EPS
  ) {
    return undefined;
  }
  const worldVertex = toWorld(frame, vertexLocal);
  const worldA = toWorld(frame, rayA);
  const worldB = toWorld(frame, rayB);
  if (worldVertex === undefined || worldA === undefined || worldB === undefined)
    return undefined;
  return {
    kind: 'angular',
    id,
    vertex: worldVertex,
    a: worldA,
    b: worldB,
    text,
  };
}

// =============================================================================
// Per-subfamily projection (design nominal measurement)
// =============================================================================

function horizontalAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
  center: LocalPoint,
): SketchDimensionAnnotation | undefined {
  const vertices = resolveVertexBindings(constraint, index, 2);
  if (vertices === undefined)
    return undefined;
  const first = finitePoint(vertices[0]!.vertex.nominal);
  const second = finitePoint(vertices[1]!.vertex.nominal);
  if (first === undefined || second === undefined)
    return undefined;
  // 水平尺寸线必须水平：第二点投影到第一点所在 y，尺寸线长度 = 名义 Δx，
  // 与 v1 linear 的侧向/中点规则一致（未求解非对齐名义点也不会画出斜线）。
  const anchorB = { x: second.x, y: first.y };
  return linearAnnotation(
    frame,
    `dimension-${constraint.id}`,
    first,
    anchorB,
    formatSketchDimensionValue(Math.abs(second.x - first.x)),
    center,
  );
}

function verticalAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
  center: LocalPoint,
): SketchDimensionAnnotation | undefined {
  const vertices = resolveVertexBindings(constraint, index, 2);
  if (vertices === undefined)
    return undefined;
  const first = finitePoint(vertices[0]!.vertex.nominal);
  const second = finitePoint(vertices[1]!.vertex.nominal);
  if (first === undefined || second === undefined)
    return undefined;
  const anchorB = { x: first.x, y: second.y };
  return linearAnnotation(
    frame,
    `dimension-${constraint.id}`,
    first,
    anchorB,
    formatSketchDimensionValue(Math.abs(second.y - first.y)),
    center,
  );
}

function minimumDistanceAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
  center: LocalPoint,
): SketchDimensionAnnotation | undefined {
  const entities = resolveEntityBindings(constraint, index, 2);
  if (entities === undefined)
    return undefined;
  const anchors = entityDistanceAnchors(entities[0]!, entities[1]!);
  if (anchors === undefined)
    return undefined;
  return linearAnnotation(
    frame,
    `dimension-${constraint.id}`,
    anchors[0],
    anchors[1],
    formatSketchDimensionValue(distance(anchors[0], anchors[1])),
    center,
  );
}

function angleAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
  branch: SketchDimensionAngleBranch | undefined,
): SketchDimensionAnnotation | undefined {
  const entities = resolveEntityBindings(constraint, index, 2);
  if (entities === undefined)
    return undefined;
  const lineA = lineGeometry(entities[0]!);
  const lineB = lineGeometry(entities[1]!);
  if (lineA === undefined || lineB === undefined)
    return undefined;
  const vertex = lineIntersection(lineA, lineB);
  if (vertex === undefined)
    return undefined;
  const rayA = fartherEndpoint(lineA, vertex);
  let rayB = fartherEndpoint(lineB, vertex);
  let measured = angleDegrees(vertex, rayA, rayB);
  if (measured === undefined)
    return undefined;
  // branch 只影响显示的补角选择；directed/缺省取画出的两射线夹角。
  if (branch === 'acute' && measured > 90) {
    rayB = reflectedAcross(rayB, vertex);
    measured = 180 - measured;
  } else if (branch === 'obtuse' && measured < 90) {
    rayB = reflectedAcross(rayB, vertex);
    measured = 180 - measured;
  }
  const text = `${formatSketchDimensionValue(measured, ANGLE_DIMENSION_LABEL_DECIMALS)}°`;
  return angularAnnotation(frame, `dimension-${constraint.id}`, vertex, rayA, rayB, text);
}

function diameterAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
): SketchDimensionAnnotation | undefined {
  const entities = resolveEntityBindings(constraint, index, 1);
  if (entities === undefined)
    return undefined;
  const circular = circularGeometry(entities[0]!);
  if (circular === undefined)
    return undefined;
  const point = pointOnCircle(circular.center, circular.radius, circularMidAngle(circular));
  return radialAnnotation(
    frame,
    `dimension-${constraint.id}`,
    circular.center,
    point,
    `⌀${formatSketchDimensionValue(circular.radius * 2)}`,
  );
}

function radiusAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
): SketchDimensionAnnotation | undefined {
  const entities = resolveEntityBindings(constraint, index, 1);
  if (entities === undefined)
    return undefined;
  const circular = circularGeometry(entities[0]!);
  if (circular === undefined)
    return undefined;
  const point = pointOnCircle(circular.center, circular.radius, circularMidAngle(circular));
  return radialAnnotation(
    frame,
    `dimension-${constraint.id}`,
    circular.center,
    point,
    `R${formatSketchDimensionValue(circular.radius)}`,
  );
}

function arcLengthAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
): SketchDimensionAnnotation | undefined {
  const entities = resolveEntityBindings(constraint, index, 1);
  if (entities === undefined)
    return undefined;
  const entity = entities[0]!;
  if (entity.kind !== 'arc')
    return undefined;
  const circular = circularGeometry(entity);
  if (
    circular === undefined
    || circular.startAngle === undefined
    || circular.endAngle === undefined
  ) {
    return undefined;
  }
  const sweep = Math.abs(circular.endAngle - circular.startAngle);
  const value = circular.radius * sweep;
  if (!(value > 0) || !Number.isFinite(value))
    return undefined;
  const point = pointOnCircle(circular.center, circular.radius, circularMidAngle(circular));
  return radialAnnotation(
    frame,
    `dimension-${constraint.id}`,
    circular.center,
    point,
    `⌒${formatSketchDimensionValue(value)}`,
  );
}

function splinePointAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
  center: LocalPoint,
): SketchDimensionAnnotation | undefined {
  // shared binding shape 只要求两个 vertex ref；owner kind 不限（Onshape live
  // 允许样条点与任意草图点），本切片按名义点距如实投影。
  const vertices = resolveVertexBindings(constraint, index, 2);
  if (vertices === undefined)
    return undefined;
  const first = finitePoint(vertices[0]!.vertex.nominal);
  const second = finitePoint(vertices[1]!.vertex.nominal);
  if (first === undefined || second === undefined)
    return undefined;
  return linearAnnotation(
    frame,
    `dimension-${constraint.id}`,
    first,
    second,
    formatSketchDimensionValue(distance(first, second)),
    center,
  );
}

function centerlineAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
  center: LocalPoint,
): SketchDimensionAnnotation | undefined {
  const entities = resolveEntityBindings(constraint, index, 3);
  if (entities === undefined)
    return undefined;
  const centerlineEntity = entities[2]!;
  if (centerlineEntity.kind !== 'line' || centerlineEntity.class !== 'construction')
    return undefined;
  const centerline = lineGeometry(centerlineEntity);
  if (centerline === undefined)
    return undefined;
  const anchors = centerlineDistanceAnchors(entities[0]!, centerline);
  if (anchors === undefined)
    return undefined;
  return linearAnnotation(
    frame,
    `dimension-${constraint.id}`,
    anchors[0],
    anchors[1],
    formatSketchDimensionValue(distance(anchors[0], anchors[1])),
    center,
  );
}

function conicRhoAnnotation(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
): SketchDimensionAnnotation | undefined {
  const entities = resolveEntityBindings(constraint, index, 1);
  if (entities === undefined)
    return undefined;
  const entity = entities[0]!;
  if (entity.kind !== 'conic')
    return undefined;
  const { start, control, end, rho } = entity.geometry;
  const controlPoint = finitePoint(control);
  if (
    controlPoint === undefined
    || !isFinitePoint(start)
    || !isFinitePoint(end)
    || !isFiniteNumber(rho)
    || rho <= 0
    || rho >= 1
  ) {
    return undefined;
  }
  const sampled = sampleConic({ start, control, end, rho });
  if (!sampled.ok)
    return undefined;
  const points = sampled.value.points;
  const mid = points[Math.floor(CONIC_SAMPLE_SEGMENTS / 2)];
  if (!isFinitePoint(mid))
    return undefined;
  return radialAnnotation(
    frame,
    `dimension-${constraint.id}`,
    controlPoint,
    mid,
    `ρ${formatSketchDimensionValue(rho, CONIC_RHO_LABEL_DECIMALS)}`,
  );
}

function annotationForConstraint(
  constraint: SketchConstraint,
  index: DesignIndex,
  frame: SketchPlaneFrame,
  center: LocalPoint,
): SketchDimensionAnnotation | undefined {
  const dimension = constraint.dimension;
  if (dimension === undefined)
    return undefined;
  switch (dimension.subfamily) {
    case 'horizontal':
      return horizontalAnnotation(constraint, index, frame, center);
    case 'vertical':
      return verticalAnnotation(constraint, index, frame, center);
    case 'minimumDistance':
      return minimumDistanceAnnotation(constraint, index, frame, center);
    case 'angle':
      return angleAnnotation(constraint, index, frame, dimension.branch);
    case 'diameter':
      return diameterAnnotation(constraint, index, frame);
    case 'radius':
      return radiusAnnotation(constraint, index, frame);
    case 'arcLength':
      return arcLengthAnnotation(constraint, index, frame);
    case 'splinePoint':
      return splinePointAnnotation(constraint, index, frame, center);
    case 'centerline':
      return centerlineAnnotation(constraint, index, frame, center);
    case 'conicRho':
      return conicRhoAnnotation(constraint, index, frame);
    case 'sketchToPlane':
      // design read 只带 pinned external PersistentRefV2，没有已解析外部平面
      // 原点/法向；零 RPC 的显示层不查询后端 → 跳过（证据文档登记）。
      return undefined;
    default:
      return undefined;
  }
}

function compareConstraintIds(left: SketchConstraint, right: SketchConstraint): number {
  if (left.id < right.id)
    return -1;
  if (left.id > right.id)
    return 1;
  return 0;
}

/**
 * Phase B：driven 尺寸在**没有**匹配当前 design head 的已验证 solved 输出时
 * 追加的参考标记（参考/未求解；locale-neutral，不冒充 solved）。
 */
export const DRIVEN_DIMENSION_REFERENCE_MARKER = ' (ref)';

/**
 * R-SKETCH-16：设计是否包含 driven 尺寸。口径与 `buildSketchV2Dimensions`
 * 完全一致（`constraint.kind === 'dimension'` 且 `dimension.driving !== true`；
 * 缺 dimension 对象的非法约束不算）。宿主只在为 true 时才去读取 solved 输出
 * （没有 driven 尺寸就没有需要 solved 的标签——避免无谓 RPC）。
 */
export function designHasDrivenDimensions(design: SketchDesignV2Read | undefined): boolean {
  if (design === undefined) return false;
  const constraints = design.definition?.constraints;
  if (!Array.isArray(constraints)) return false;
  return constraints.some((constraint) =>
    constraint.kind === 'dimension'
    && constraint.dimension !== undefined
    && constraint.dimension.driving !== true);
}

/** v2 尺寸显示选项（Phase A/B，default off）。 */
export interface SketchV2DimensionAnnotationOptions {
  /**
   * true（仅 `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce` 时宿主传入）：
   * driving + 持久 `dimension.expression` 的尺寸标签追加 `ƒ ` 前缀，并在
   * viewer 表达式气泡显示 `(<text>) mm|deg`（ratio 无单位，设计 §3.7.1）。
   * 缺省 false = 既有 design-nominal 标签逐字不变。
   */
  showExpressions?: boolean;
  /**
   * true（仅 `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce` 时宿主传入）：
   * driven 尺寸在无匹配 solved 输出时显示 design nominal + ` (ref)` 标记；
   * 有匹配输出时显示 solved 测量值（无标记）。driving 标签不变。缺省 false
   * = 既有 design-nominal 标签逐字不变。
   */
  showDrivenReference?: boolean;
  /**
   * 可选的**已获取** C3 `getSketchV2Output` ready 输出。本模块只做严格 pin
   * 校验与测量，绝不在此发起 RPC/solve；pin 不匹配 → 回退 nominal + 标记。
   */
  solvedOutput?: SketchV2OutputReadReady;
}

/**
 * Phase A：表达式尺寸标签修饰（纯显示投影）。driven 永不显示 `ƒ`（strict
 * parser 也拒绝 driven+expression）；空文本按无表达式处理。
 */
function applyDimensionExpressionDisplay(
  annotation: SketchDimensionAnnotation,
  constraint: SketchConstraint,
): void {
  const dimension = constraint.dimension;
  if (dimension === undefined || dimension.driving !== true) return;
  const expression = dimension.expression;
  if (expression === undefined) return;
  const bubble = formatSketchV2DimensionExpressionBubble(dimension.subfamily, expression);
  if (bubble === undefined) return;
  annotation.text = `${EXPRESSION_DIMENSION_PREFIX}${annotation.text}`;
  annotation.expressionText = bubble;
}

/**
 * v2 设计 → 视口尺寸标注（世界系，design-nominal 测量；Phase B 可选用匹配的
 * solved 输出测量 driven 尺寸）。
 *
 * 纯函数、确定性、只读：不修改输入设计，不写 params/BIS，不发 RPC，不触发
 * solve。非法平面帧整帧 fail-closed；每条尺寸独立解析，不可解析/几何非法/
 * 非有限 → 跳过该条。输出按 dimension constraint canonical id 码元升序。
 */
export function buildSketchV2Dimensions(
  design: SketchDesignV2Read,
  options?: SketchV2DimensionAnnotationOptions,
): readonly SketchDimensionAnnotation[] {
  const frame = sketchV2PlaneFrameFromDesign(design);
  if (frame === undefined)
    return [];
  const definition = design.definition;
  const constraints = [...(definition?.constraints ?? [])].sort(compareConstraintIds);
  if (constraints.length === 0)
    return [];
  const index = indexDesign(design);
  const center = indexCenter(index);
  const showDrivenReference = options?.showDrivenReference === true;
  const solvedOutput = showDrivenReference
    ? verifiedSolvedOutput(design, options?.solvedOutput)
    : undefined;
  const solvedIndex = solvedOutput === undefined ? undefined : indexSolvedOutput(solvedOutput);
  const solvedCenter = solvedIndex === undefined ? undefined : indexCenter(solvedIndex);
  const annotations: SketchDimensionAnnotation[] = [];
  for (const constraint of constraints) {
    if (constraint.kind !== 'dimension')
      continue;
    const driven = constraint.dimension?.driving !== true;
    let usedSolved = showDrivenReference
      && driven
      && solvedIndex !== undefined
      && solvedCenter !== undefined;
    let annotation = usedSolved
      ? annotationForConstraint(constraint, solvedIndex!, frame, solvedCenter!)
      : annotationForConstraint(constraint, index, frame, center);
    // solved 输出存在但该条无法由 output 稳定测量 → 回退 design nominal
    // 并保留参考标记（不静默丢掉尺寸，也不把 nominal 冒充 solved）。
    if (annotation === undefined && usedSolved) {
      usedSolved = false;
      annotation = annotationForConstraint(constraint, index, frame, center);
    }
    if (annotation === undefined)
      continue;
    if (showDrivenReference && driven && !usedSolved)
      annotation.text = `${annotation.text}${DRIVEN_DIMENSION_REFERENCE_MARKER}`;
    if (options?.showExpressions === true)
      applyDimensionExpressionDisplay(annotation, constraint);
    annotations.push(annotation);
  }
  return annotations;
}

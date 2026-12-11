/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 web glyph mapping（只读显示投影，默认 off）：严格
 * `SketchDefinitionV2` 中的非尺寸约束 → viewer 约束 glyph 锚点。
 *
 * 边界：
 * - 只消费 `getSketchDesign` 严格解析后的 v2 设计；不读 v1 `SketchDto`/
 *   数字 id/坐标反推，不写 params/BIS。
 * - 锚点全部来自 design nominal（顶点 `nominal` / 实体名义几何）；设计层没有
 *   solve 状态，本映射不宣称 solved/成功，也不宣称约束在几何上成立。`tangent`
 *   用名义几何的确定性最近点对近似接触锚点，仅显示，不宣称 solved 接触。
 * - 只有**稳定 binding 形状**能解析才产出 glyph；缺失/歧义/形状不符/几何非法
 *   一律跳过（不猜锚点、不画假 glyph）；`normal` 保持 K10 既有严格语义与锚点。
 * - 本切片覆盖：coincident / horizontal / vertical / parallel / perpendicular /
 *   equal / midpoint / tangent / concentric / fix（viewer `fixed`）。
 *   `symmetric`（viewer 无 glyph kind、无 live 证据）与 `dimension`（尺寸标注
 *   另立切片）不产 glyph；curvature/flow/pierce 同样跳过。
 * - 锚点规则（design nominal，显示口径）：
 *   - coincident：绑定 vertex 的 nominal 平均；
 *   - horizontal/vertical：line 中点，或两点式两个 vertex 的中点；
 *   - parallel/perpendicular：第一实体（line）中点；
 *   - equal：第一实体代表点（line 中点 / circle·arc 圆心）；
 *   - midpoint：line 中点；
 *   - tangent：两实体名义曲线最近点对的中点（line/circle/arc 组合）；
 *   - concentric：两个 circle/arc nominal 圆心的中点；
 *   - fix：vertex nominal，或实体代表点。
 * - glyph 仅表示设计中的约束身份，不参与拾取/写事务/undo。
 * - 输出确定性：按 constraint canonical id 码元升序；同一设计 → byte-identical
 *   顺序（不修改输入设计）。
 */

import { Point3d } from '@itwin/core-geometry';
import type {
  ManualConstraintKind,
  SketchConstraint,
  SketchDesignV2Read,
  SketchEntityV2,
  SketchVertexV2,
} from '@luban-cad/shared';
import type {
  SketchConstraintGlyphAnnotation,
  SketchConstraintGlyphKind,
} from '@luban-cad/viewer';
import type { SketchPlaneFrame } from '../tools/sketch/sketch-plane.js';
import { sketchV2PlaneFrameFromDesign } from '../tools/sketch/sketch-v2-plane-frame.js';
import { resolveNormalPair } from './sketch-v2-normal.js';

// =============================================================================
// Normal (K10) — 既有行为/锚点保持不变
// =============================================================================

interface NormalTargets {
  readonly lineEntityId: string;
  readonly fitSplineEntityId: string;
}

/** 两个 entity binding（line + fitSpline，顺序不限）；其它形态 undefined。 */
function normalTargetsOf(
  design: SketchDesignV2Read,
  constraint: SketchConstraint,
): NormalTargets | undefined {
  if (constraint.kind !== 'normal' || constraint.bindings.length !== 2)
    return undefined;
  const entityIds: string[] = [];
  for (const binding of constraint.bindings) {
    if (binding.ref.kind !== 'entity')
      return undefined;
    entityIds.push(binding.ref.entityId);
  }
  const findKind = (kind: 'line' | 'fitSpline'): string | undefined =>
    entityIds.find((entityId) => design.definition.entities.some(
      (entity) => entity.id === entityId && entity.kind === kind,
    ));
  const lineEntityId = findKind('line');
  const fitSplineEntityId = findKind('fitSpline');
  if (
    lineEntityId === undefined
    || fitSplineEntityId === undefined
    || lineEntityId === fitSplineEntityId
  ) {
    return undefined;
  }
  return { lineEntityId, fitSplineEntityId };
}

/**
 * K10 gated 语义：关系或端点切向不支持时不画 glyph（不显示“成功”假状态）；
 * natural 任意 N（含 N>2）在 A1 解析导数/权重合法时支持。
 */
function normalGlyphPosition(
  design: SketchDesignV2Read,
  constraint: SketchConstraint,
  frame: SketchPlaneFrame,
): Point3d | undefined {
  const targets = normalTargetsOf(design, constraint);
  if (targets === undefined)
    return undefined;
  const pair = resolveNormalPair(
    design,
    targets.lineEntityId,
    targets.fitSplineEntityId,
  );
  if (!pair.ok)
    return undefined;
  const anchor = pair.pair.relation.anchor;
  return glyphPosition(frame, anchor);
}

// =============================================================================
// v2 非尺寸约束 → viewer glyph kind
// =============================================================================

/**
 * 本切片投影到 glyph 的约束 kind。`normal` 走独立既有路径；`symmetric`
 * 无 viewer kind，`dimension` 另立切片，其余语种不产 glyph。
 */
const GLYPH_KIND_BY_CONSTRAINT_KIND: Readonly<
  Partial<Record<ManualConstraintKind, SketchConstraintGlyphKind>>
> = Object.freeze({
  coincident: 'coincident',
  horizontal: 'horizontal',
  vertical: 'vertical',
  parallel: 'parallel',
  perpendicular: 'perpendicular',
  equal: 'equal',
  midpoint: 'midpoint',
  tangent: 'tangent',
  concentric: 'concentric',
  fix: 'fixed',
});

interface LocalPoint {
  readonly x: number;
  readonly y: number;
}

interface DesignIndex {
  readonly entities: ReadonlyMap<string, SketchEntityV2>;
  readonly vertices: ReadonlyMap<string, SketchVertexV2>;
}

type ResolvedBinding =
  | { readonly kind: 'entity'; readonly entity: SketchEntityV2 }
  | { readonly kind: 'vertex'; readonly vertex: SketchVertexV2 };

// =============================================================================
// Binding resolution (strict; unsupported/cross-domain shapes skip)
// =============================================================================

function indexDesign(design: SketchDesignV2Read): DesignIndex {
  return {
    entities: new Map(
      design.definition.entities.map((entity) => [entity.id, entity] as const),
    ),
    vertices: new Map(
      design.definition.vertices.map((vertex) => [vertex.id, vertex] as const),
    ),
  };
}

/**
 * 解析 entity/vertex binding 到当前设计身份。`origin`/`external` 不在本显示
 * 切片（无法从 sketch 内实体几何稳定得到锚点）→ undefined；缺失身份 →
 * undefined（整条约束跳过，不画部分 glyph）。
 */
function resolveBindings(
  constraint: SketchConstraint,
  index: DesignIndex,
): readonly ResolvedBinding[] | undefined {
  const resolved: ResolvedBinding[] = [];
  for (const binding of constraint.bindings) {
    const ref = binding.ref;
    if (ref.kind === 'entity') {
      const entity = index.entities.get(ref.entityId);
      if (entity === undefined)
        return undefined;
      resolved.push({ kind: 'entity', entity });
      continue;
    }
    if (ref.kind === 'vertex') {
      const vertex = index.vertices.get(ref.vertexId);
      if (vertex === undefined || !index.entities.has(ref.entityId))
        return undefined;
      resolved.push({ kind: 'vertex', vertex });
      continue;
    }
    return undefined;
  }
  return resolved;
}

// =============================================================================
// Nominal point helpers
// =============================================================================

function isFinitePoint(point: LocalPoint | undefined): point is LocalPoint {
  return point !== undefined
    && Number.isFinite(point.x)
    && Number.isFinite(point.y);
}

function finitePoint(
  point: { readonly x: number; readonly y: number } | undefined,
): LocalPoint | undefined {
  if (point === undefined)
    return undefined;
  return isFinitePoint(point) ? point : undefined;
}

function midpoint(a: LocalPoint, b: LocalPoint): LocalPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function average(points: readonly LocalPoint[]): LocalPoint | undefined {
  if (points.length === 0)
    return undefined;
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  const result = { x: x / points.length, y: y / points.length };
  return isFinitePoint(result) ? result : undefined;
}

function distanceSquared(a: LocalPoint, b: LocalPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

type LineEntity = Extract<SketchEntityV2, { readonly kind: 'line' }>;

function lineMidpoint(entity: LineEntity): LocalPoint | undefined {
  const start = finitePoint(entity.geometry.start);
  const end = finitePoint(entity.geometry.end);
  if (start === undefined || end === undefined)
    return undefined;
  return midpoint(start, end);
}

/**
 * 实体代表点（显示口径，与 v1 `resolveEntity` 同源）：point=位置；line=中点；
 * circle/arc=圆心；fitSpline=首末拟合点中点。其它 kind 无代表点 → undefined。
 */
function entityRepresentative(entity: SketchEntityV2): LocalPoint | undefined {
  switch (entity.kind) {
    case 'point':
      return finitePoint(entity.geometry.position);
    case 'line':
      return lineMidpoint(entity);
    case 'circle':
    case 'arc':
      return finitePoint(entity.geometry.center);
    case 'fitSpline': {
      const points = entity.geometry.points;
      if (points.length === 0)
        return undefined;
      const first = finitePoint(points[0]);
      const last = finitePoint(points[points.length - 1]);
      if (first === undefined || last === undefined)
        return undefined;
      return midpoint(first, last);
    }
    default:
      return undefined;
  }
}

function circularCenter(entity: SketchEntityV2): LocalPoint | undefined {
  if (entity.kind !== 'circle' && entity.kind !== 'arc')
    return undefined;
  return finitePoint(entity.geometry.center);
}

// =============================================================================
// Per-kind anchors (design nominal only)
// =============================================================================

/** coincident：vertex binding 的 nominal 平均（v1 pointLike 平均口径）。 */
function coincidentAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length < 2)
    return undefined;
  const points: LocalPoint[] = [];
  for (const binding of bindings) {
    if (binding.kind === 'vertex') {
      const point = finitePoint(binding.vertex.nominal);
      if (point === undefined)
        return undefined;
      points.push(point);
      continue;
    }
    // v2 写路径的唯一实体形态是 circle（point-on-circle）；其它实体形态跳过。
    if (binding.entity.kind !== 'circle')
      return undefined;
  }
  if (points.length === 0)
    return undefined;
  return average(points);
}

/** horizontal/vertical：单 line 中点，或两点式两个 vertex 的中点。 */
function linearAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length === 1) {
    const only = bindings[0]!;
    if (only.kind !== 'entity' || only.entity.kind !== 'line')
      return undefined;
    return lineMidpoint(only.entity);
  }
  if (bindings.length === 2) {
    const first = bindings[0]!;
    const second = bindings[1]!;
    if (first.kind !== 'vertex' || second.kind !== 'vertex')
      return undefined;
    const a = finitePoint(first.vertex.nominal);
    const b = finitePoint(second.vertex.nominal);
    if (a === undefined || b === undefined)
      return undefined;
    return midpoint(a, b);
  }
  return undefined;
}

/** parallel/perpendicular：第一实体（line）中点。 */
function firstLineMidpointAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length < 2)
    return undefined;
  for (const binding of bindings) {
    if (binding.kind !== 'entity')
      return undefined;
  }
  const first = bindings[0]!;
  if (first.kind !== 'entity' || first.entity.kind !== 'line')
    return undefined;
  return lineMidpoint(first.entity);
}

/** equal：同类 line/circle/arc 的第一实体代表点（line 中点 / 圆心）。 */
function equalAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length !== 2)
    return undefined;
  const first = bindings[0]!;
  const second = bindings[1]!;
  if (first.kind !== 'entity' || second.kind !== 'entity')
    return undefined;
  if (first.entity.kind !== second.entity.kind)
    return undefined;
  if (
    first.entity.kind !== 'line'
    && first.entity.kind !== 'circle'
    && first.entity.kind !== 'arc'
  ) {
    return undefined;
  }
  return entityRepresentative(first.entity);
}

/** midpoint：point + line（本切片 v2 写路径的唯一形态）→ line 中点。 */
function midpointAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length !== 2)
    return undefined;
  let line: LineEntity | undefined;
  let vertices = 0;
  for (const binding of bindings) {
    if (binding.kind === 'vertex') {
      vertices += 1;
      continue;
    }
    if (binding.entity.kind !== 'line' || line !== undefined)
      return undefined;
    line = binding.entity;
  }
  if (line === undefined || vertices !== 1)
    return undefined;
  return lineMidpoint(line);
}

/** concentric：两个 circle/arc nominal 圆心的中点（v1 代表点平均口径）。 */
function concentricAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length !== 2)
    return undefined;
  const first = bindings[0]!;
  const second = bindings[1]!;
  if (first.kind !== 'entity' || second.kind !== 'entity')
    return undefined;
  const firstCenter = circularCenter(first.entity);
  const secondCenter = circularCenter(second.entity);
  if (firstCenter === undefined || secondCenter === undefined)
    return undefined;
  return midpoint(firstCenter, secondCenter);
}

/** fix：vertex nominal，或实体代表点。 */
function fixAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length !== 1)
    return undefined;
  const only = bindings[0]!;
  if (only.kind === 'vertex')
    return finitePoint(only.vertex.nominal);
  return entityRepresentative(only.entity);
}

// =============================================================================
// tangent — deterministic nominal closest-point approximation
// =============================================================================

type NominalCurve =
  | {
    readonly kind: 'line';
    readonly start: LocalPoint;
    readonly end: LocalPoint;
  }
  | {
    readonly kind: 'circle';
    readonly center: LocalPoint;
    readonly radius: number;
  }
  | {
    readonly kind: 'arc';
    readonly center: LocalPoint;
    readonly radius: number;
    readonly startAngle: number;
    readonly endAngle: number;
  };

const TWO_PI = Math.PI * 2;
const ANGLE_EPSILON = 1e-12;
/** 交替投影迭代次数：纯显示近似，固定次数保证确定性。 */
const TANGENT_PROJECTION_ITERATIONS = 32;

function isFinitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** line/circle/arc 的名义曲线；其它 kind 或非法几何 → undefined。 */
function nominalCurve(entity: SketchEntityV2): NominalCurve | undefined {
  switch (entity.kind) {
    case 'line': {
      const start = finitePoint(entity.geometry.start);
      const end = finitePoint(entity.geometry.end);
      if (start === undefined || end === undefined)
        return undefined;
      if (distanceSquared(start, end) <= 0)
        return undefined;
      return { kind: 'line', start, end };
    }
    case 'circle': {
      const center = finitePoint(entity.geometry.center);
      const { radius } = entity.geometry;
      if (center === undefined || !isFinitePositive(radius))
        return undefined;
      return { kind: 'circle', center, radius };
    }
    case 'arc': {
      const center = finitePoint(entity.geometry.center);
      const { radius, startAngle, endAngle } = entity.geometry;
      if (
        center === undefined
        || !isFinitePositive(radius)
        || !Number.isFinite(startAngle)
        || !Number.isFinite(endAngle)
        || startAngle === endAngle
      ) {
        return undefined;
      }
      return { kind: 'arc', center, radius, startAngle, endAngle };
    }
    default:
      return undefined;
  }
}

function pointOnCircle(
  center: LocalPoint,
  radius: number,
  angle: number,
): LocalPoint {
  return {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * Math.sin(angle),
  };
}

/** 角度是否落在 arc 的带符号扫掠 [startAngle, endAngle] 内。 */
function angleOnArc(
  angle: number,
  startAngle: number,
  endAngle: number,
): boolean {
  const sweep = endAngle - startAngle;
  if (!Number.isFinite(sweep) || sweep === 0)
    return false;
  if (Math.abs(sweep) >= TWO_PI)
    return true;
  let delta = angle - startAngle;
  if (sweep > 0) {
    delta %= TWO_PI;
    if (delta < 0)
      delta += TWO_PI;
    return delta <= sweep + ANGLE_EPSILON;
  }
  delta %= TWO_PI;
  if (delta > 0)
    delta -= TWO_PI;
  return delta >= sweep - ANGLE_EPSILON;
}

function closestPointOnSegment(
  point: LocalPoint,
  start: LocalPoint,
  end: LocalPoint,
): LocalPoint {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const raw = lengthSquared === 0
    ? 0
    : ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared;
  const t = Math.min(1, Math.max(0, raw));
  return { x: start.x + t * dx, y: start.y + t * dy };
}

function closestPointOnCurve(
  curve: NominalCurve,
  point: LocalPoint,
): LocalPoint {
  switch (curve.kind) {
    case 'line':
      return closestPointOnSegment(point, curve.start, curve.end);
    case 'circle': {
      const dx = point.x - curve.center.x;
      const dy = point.y - curve.center.y;
      if (Math.hypot(dx, dy) <= ANGLE_EPSILON)
        return pointOnCircle(curve.center, curve.radius, 0);
      return pointOnCircle(
        curve.center,
        curve.radius,
        Math.atan2(dy, dx),
      );
    }
    case 'arc': {
      const dx = point.x - curve.center.x;
      const dy = point.y - curve.center.y;
      if (Math.hypot(dx, dy) <= ANGLE_EPSILON)
        return pointOnCircle(curve.center, curve.radius, curve.startAngle);
      const angle = Math.atan2(dy, dx);
      if (angleOnArc(angle, curve.startAngle, curve.endAngle))
        return pointOnCircle(curve.center, curve.radius, angle);
      const start = pointOnCircle(
        curve.center,
        curve.radius,
        curve.startAngle,
      );
      const end = pointOnCircle(curve.center, curve.radius, curve.endAngle);
      return distanceSquared(point, start) <= distanceSquared(point, end)
        ? start
        : end;
    }
  }
}

function curveSeed(curve: NominalCurve): LocalPoint {
  switch (curve.kind) {
    case 'line':
      return midpoint(curve.start, curve.end);
    case 'circle':
      return curve.center;
    case 'arc':
      return pointOnCircle(
        curve.center,
        curve.radius,
        curve.startAngle + (curve.endAngle - curve.startAngle) / 2,
      );
  }
}

/**
 * 两名义曲线的确定性最近点对近似（交替投影，固定迭代次数）。仅用于显示
 * 锚点；不宣称曲线真实相切，也不宣称 solved 接触。
 */
function nearestPointAnchor(
  left: NominalCurve,
  right: NominalCurve,
): LocalPoint | undefined {
  let leftPoint = curveSeed(left);
  let rightPoint = closestPointOnCurve(right, leftPoint);
  if (!isFinitePoint(leftPoint) || !isFinitePoint(rightPoint))
    return undefined;
  for (let iteration = 0; iteration < TANGENT_PROJECTION_ITERATIONS; iteration++) {
    leftPoint = closestPointOnCurve(left, rightPoint);
    rightPoint = closestPointOnCurve(right, leftPoint);
  }
  if (!isFinitePoint(leftPoint) || !isFinitePoint(rightPoint))
    return undefined;
  return midpoint(leftPoint, rightPoint);
}

/** tangent：两个 line/circle/arc entity 的名义最近点对中点。 */
function tangentAnchor(
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  if (bindings.length !== 2)
    return undefined;
  const first = bindings[0]!;
  const second = bindings[1]!;
  if (first.kind !== 'entity' || second.kind !== 'entity')
    return undefined;
  const left = nominalCurve(first.entity);
  const right = nominalCurve(second.entity);
  if (left === undefined || right === undefined)
    return undefined;
  return nearestPointAnchor(left, right);
}

function anchorForConstraint(
  constraint: SketchConstraint,
  bindings: readonly ResolvedBinding[],
): LocalPoint | undefined {
  switch (constraint.kind) {
    case 'coincident':
      return coincidentAnchor(bindings);
    case 'horizontal':
    case 'vertical':
      return linearAnchor(bindings);
    case 'parallel':
    case 'perpendicular':
      return firstLineMidpointAnchor(bindings);
    case 'equal':
      return equalAnchor(bindings);
    case 'midpoint':
      return midpointAnchor(bindings);
    case 'tangent':
      return tangentAnchor(bindings);
    case 'concentric':
      return concentricAnchor(bindings);
    case 'fix':
      return fixAnchor(bindings);
    default:
      return undefined;
  }
}

// =============================================================================
// Builder
// =============================================================================

function glyphPosition(
  frame: SketchPlaneFrame,
  anchor: LocalPoint,
): Point3d | undefined {
  if (!isFinitePoint(anchor))
    return undefined;
  const position = frame.toWorld({ u: anchor.x, v: anchor.y });
  if (
    !Number.isFinite(position.x)
    || !Number.isFinite(position.y)
    || !Number.isFinite(position.z)
  ) {
    return undefined;
  }
  return Point3d.create(position.x, position.y, position.z);
}

function compareConstraintIds(
  left: SketchConstraint,
  right: SketchConstraint,
): number {
  if (left.id < right.id)
    return -1;
  if (left.id > right.id)
    return 1;
  return 0;
}

/**
 * v2 设计 → 非尺寸约束 glyph 锚点（世界系）。帧非法/形状不符/关系缺失/歧义/
 * 非有限均跳过；尺寸约束与 symmetric 不在本切片（不冒充 solved glyph）。
 */
export function buildSketchV2ConstraintGlyphs(
  design: SketchDesignV2Read,
): SketchConstraintGlyphAnnotation[] {
  const frame = sketchV2PlaneFrameFromDesign(design);
  if (frame === undefined)
    return [];

  const index = indexDesign(design);
  const glyphs: SketchConstraintGlyphAnnotation[] = [];
  const constraints = [...design.definition.constraints].sort(
    compareConstraintIds,
  );
  for (const constraint of constraints) {
    if (constraint.kind === 'normal') {
      const position = normalGlyphPosition(design, constraint, frame);
      if (position === undefined)
        continue;
      glyphs.push({
        id: `constraint-${constraint.id}`,
        kind: 'normal',
        position,
      });
      continue;
    }
    const kind = GLYPH_KIND_BY_CONSTRAINT_KIND[constraint.kind];
    if (kind === undefined)
      continue;
    const bindings = resolveBindings(constraint, index);
    if (bindings === undefined)
      continue;
    const anchor = anchorForConstraint(constraint, bindings);
    if (anchor === undefined)
      continue;
    const position = glyphPosition(frame, anchor);
    if (position === undefined)
      continue;
    glyphs.push({
      id: `constraint-${constraint.id}`,
      kind,
      position,
    });
  }
  return glyphs;
}

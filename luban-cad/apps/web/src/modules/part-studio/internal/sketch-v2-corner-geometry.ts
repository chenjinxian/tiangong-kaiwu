/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer D（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.3/§3.4/§7/§10）：
 * line-line 角点**纯几何/角点发现**，供 Fillet 与 Chamfer 两个纯规划器共用。
 *
 * 边界（硬约束）：
 * - 只消费 `getSketchDesign` 严格解析后的 `SketchDesignV2Read`；只用 canonical
 *   `lbid_` entity/vertex/constraint id。零 RPC、零 store、零 undo、零持久 ID。
 * - 角点规则（§3.3，AIRR 复核 M1）：两条 **normal/user** 直线的端点按**精确
 *   共享顶点**或**坐标容差**（`SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance`）
 *   配对；恰有一个候选配对才是角点。拒绝：
 *   - 共享顶点角点（任一角点顶点 owner 数 ≥2；含两条线共享同一 vertex id）
 *     → 调用方稳定码 `web-sketch-v2-edit/shared-corner-unsupported`；
 *   - 度数≠2（第三个曲线端点位于角点）→ `...-unsupported`；
 *   - 显式 point 实体角点 → `...-unsupported`；
 *   - construction / external / relation（或任何非 user origin）源线；
 *   - 无角点 / 两个候选角点（两线重叠等歧义）。
 * - 角点 coincident：删除**恰好**绑定 `{vA,vB}` 的两条 vertex binding；N=0
 *   合法（坐标重合但无约束）。任何其它触及 vA/vB 的 coincident（第三点、
 *   非 vertex binding、重复/非恰两 binding）→ fail-closed，不猜测重绑。
 * - 几何公式移植自 v1 `sketch-fillet.ts:296-368`（圆心/切点/短弧朝向），
 *   但不复用数值 id/整表覆写；line-arc 不在本切片（S4a.2）。
 * - 预览仅本地 `preview:` 占位投影（显示用，非身份），绝不进入请求。
 */

import {
  SKETCH_EDIT_MAX_OPS_V2,
  SKETCH_PROFILE_TOLERANCES,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  type SketchDesignV2Read,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchPoint2,
  type SketchVertex,
} from '@luban-cad/shared';
import type { SketchV2EditPlanStep } from './sketch-v2-edit-plan.js';

const TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;
const EPS = 1e-9;
/** 与 v1 圆角一致的退化角阈值（θ→0 或 π 无有限切点/圆心）。 */
const DEGENERATE_ANGLE = 1e-4;

type LineGeometry = Extract<SketchEntityGeometry, { readonly kind: 'line' }>;
type ArcGeometry = Extract<SketchEntityGeometry, { readonly kind: 'arc' }>;
/** 草图 IR 的顶点角色（含构造点 `point`；与 identity 契约的 role 名不同）。 */
type CornerVertexRole = SketchVertex['role'];
type PositionedVertex = SketchVertex & { readonly nominal: SketchPoint2 };

// =============================================================================
// Stable issues (AIRR §3.3/§3.4 failure codes)
// =============================================================================

export type SketchV2CornerToolIssueCode =
  | 'web-sketch-v2-edit/fillet-unsupported'
  | 'web-sketch-v2-edit/fillet-degenerate'
  | 'web-sketch-v2-edit/chamfer-unsupported'
  | 'web-sketch-v2-edit/chamfer-degenerate'
  | 'web-sketch-v2-edit/shared-corner-unsupported'
  /** AIRR §6：计划总 op 数（含 deleteConstraint）超出批次上限时的预检稳定码。 */
  | 'web-sketch-v2-edit/too-many-ops'
  /** AIRR §3.4：若 E2 证明 fix/point-point 映射不可用，Chamfer 才以本码 fail-closed。 */
  | 'web-sketch-v2-edit/unsupported-dimension';

export interface SketchV2CornerToolIssue {
  readonly code: SketchV2CornerToolIssueCode;
  readonly path: string;
  readonly message: string;
  readonly reason?: string;
  /** i18n 文案键（host 以 `{{code}}`/`{{path}}`/`{{message}}` 插值）。 */
  readonly messageKey: string;
}

export function sketchV2CornerToolIssue(
  code: SketchV2CornerToolIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2CornerToolIssue {
  return {
    code,
    path,
    message,
    ...(reason === undefined ? {} : { reason }),
    messageKey:
      code.endsWith('/degenerate')
        ? 'partStudio.sketch.editV2.invalidGeometry'
        : 'partStudio.sketch.editV2.unsupported',
  };
}

/**
 * AIRR §6 批次上限预检：计划总 op 数（**含**全部 `deleteConstraint` 步）超过
 * `SKETCH_EDIT_MAX_OPS_V2` 时 fail-closed，避免规划器返回 ok 但 `build()` 才
 * 失败（Low 2）。不做任何截断/分批。
 */
export function cornerPlanOpBudgetIssue(
  plannedOps: number,
): SketchV2CornerToolIssue | undefined {
  if (plannedOps <= SKETCH_EDIT_MAX_OPS_V2) return undefined;
  return sketchV2CornerToolIssue(
    'web-sketch-v2-edit/too-many-ops',
    'batch.ops',
    `the plan requires ${plannedOps} ops; the batch limit is ${SKETCH_EDIT_MAX_OPS_V2}`,
    'tooManyOps',
  );
}

// =============================================================================
// Corner discovery
// =============================================================================

export interface LineLineCornerLine {
  readonly entityId: string;
  /** 该线在角点处的结构端角色（start/end）。 */
  readonly part: 'start' | 'end';
  /** 角点顶点（稳定身份；单 owner）。 */
  readonly vertexId: string;
  /** 源线（名义几何；updateEntity 的基底）。 */
  readonly geometry: LineGeometry;
  /** 角点处的名义坐标（源几何端点）。 */
  readonly cornerPoint: SketchPoint2;
  /** 另一端名义坐标。 */
  readonly farPoint: SketchPoint2;
  /** 角点指向另一端的单位方向。 */
  readonly direction: SketchPoint2;
  /** 角点到另一端的距离。 */
  readonly length: number;
}

export interface LineLineCorner {
  /** 角点（两端点名义坐标平均）。 */
  readonly point: SketchPoint2;
  readonly lineA: LineLineCornerLine;
  readonly lineB: LineLineCornerLine;
}

export interface DiscoveredLineLineCorner {
  readonly corner: LineLineCorner;
  /** 恰绑定 `{vA,vB}` 的角点 coincident（设计定义序；N=0 合法）。 */
  readonly deletedConstraintIds: readonly string[];
}

export type CornerDiscoveryFailureReason =
  | 'same-entity'
  | 'missing-entity'
  | 'not-line'
  | 'unsupported-source'
  | 'invalid-geometry'
  | 'missing-vertex'
  | 'no-corner'
  | 'ambiguous-corner'
  | 'shared-corner'
  | 'explicit-point-corner'
  | 'degree'
  | 'corner-constraint';

export type CornerDiscoveryFailure = {
  readonly ok: false;
  readonly reason: CornerDiscoveryFailureReason;
  readonly path: string;
  readonly message: string;
};

export type CornerDiscoveryResult =
  | { readonly ok: true; readonly value: DiscoveredLineLineCorner }
  | CornerDiscoveryFailure;

/** 规范线序（code-unit 升序；与拾取顺序无关，计划确定）。 */
export function canonicalLineOrder(firstId: string, secondId: string): readonly [string, string] {
  return firstId <= secondId ? [firstId, secondId] : [secondId, firstId];
}

function isFinitePoint(point: SketchPoint2 | undefined): point is SketchPoint2 {
  return point !== undefined && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function samePoint(a: SketchPoint2, b: SketchPoint2): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= TOLERANCE;
}

function unitDirection(from: SketchPoint2, to: SketchPoint2): SketchPoint2 | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!(length > EPS) || !Number.isFinite(length)) return undefined;
  return { x: dx / length, y: dy / length };
}

function entityById(design: SketchDesignV2Read, entityId: string): SketchEntityV2 | undefined {
  return design.definition.entities.find((entity) => String(entity.id) === entityId);
}

function lineGeometryOf(entity: SketchEntityV2): LineGeometry | undefined {
  if (entity.kind !== 'line' || entity.geometry.kind !== 'line') return undefined;
  const geometry = entity.geometry;
  if (
    !isFinitePoint(geometry.start)
    || !isFinitePoint(geometry.end)
    || Math.hypot(geometry.end.x - geometry.start.x, geometry.end.y - geometry.start.y) <= EPS
  ) {
    return undefined;
  }
  return geometry;
}

/**
 * 该线在指定结构端角色上的**唯一**顶点。重复/缺失都 fail-closed（不按数组
 * 下标猜）。
 */
function endpointVertex(
  design: SketchDesignV2Read,
  entityId: string,
  part: 'start' | 'end',
): PositionedVertex | undefined {
  const matches = design.definition.vertices.filter((vertex) =>
    sketchVertexOwnsEntity(vertex, entityId as SketchEntityId)
    && sketchVertexRoleForEntity(vertex, entityId as SketchEntityId) === part);
  if (matches.length !== 1) return undefined;
  const vertex = matches[0]!;
  return vertex.nominal === undefined ? undefined : vertex as PositionedVertex;
}

function ownerEntityIds(vertex: SketchVertex): readonly string[] {
  return [
    String(vertex.ownerEntityId),
    ...(vertex.sharedOwners ?? []).map((owner) => String(owner.entityId)),
  ];
}

interface CornerCandidate {
  readonly partA: 'start' | 'end';
  readonly partB: 'start' | 'end';
  readonly vertexA: PositionedVertex;
  readonly vertexB: PositionedVertex;
}

function cornerCandidates(
  design: SketchDesignV2Read,
  lineAId: string,
  lineBId: string,
): CornerCandidate[] {
  const out: CornerCandidate[] = [];
  for (const partA of ['start', 'end'] as const) {
    const vertexA = endpointVertex(design, lineAId, partA);
    if (vertexA === undefined) continue;
    for (const partB of ['start', 'end'] as const) {
      const vertexB = endpointVertex(design, lineBId, partB);
      if (vertexB === undefined) continue;
      const sharedIdentity = String(vertexA.id) === String(vertexB.id);
      if (sharedIdentity || samePoint(vertexA.nominal, vertexB.nominal)) {
        out.push({ partA, partB, vertexA, vertexB });
      }
    }
  }
  return out;
}

/** 第三个曲线端点（start/end 角色）位于角点 → 度数≠2。point 实体另行判定。 */
function hasThirdCurveEndpoint(
  design: SketchDesignV2Read,
  lineAId: string,
  lineBId: string,
  point: SketchPoint2,
): boolean {
  for (const entity of design.definition.entities) {
    const entityId = String(entity.id);
    if (entityId === lineAId || entityId === lineBId) continue;
    if (entity.kind === 'point') continue;
    for (const vertex of design.definition.vertices) {
      if (!sketchVertexOwnsEntity(vertex, entity.id)) continue;
      const role = sketchVertexRoleForEntity(vertex, entity.id);
      if (role !== 'start' && role !== 'end') continue;
      if (vertex.nominal !== undefined && samePoint(vertex.nominal, point)) return true;
    }
  }
  return false;
}

function hasExplicitPointAtCorner(
  design: SketchDesignV2Read,
  point: SketchPoint2,
): boolean {
  return design.definition.entities.some((entity) =>
    entity.kind === 'point'
    && entity.geometry.kind === 'point'
    && samePoint(entity.geometry.position, point));
}

interface CornerCoincidentScan {
  readonly deletedConstraintIds: readonly string[];
  readonly failure?: CornerDiscoveryFailure;
}

/**
 * 扫描角点 coincident：
 * - 恰为两条 vertex binding 且恰绑 `{vA,vB}` → 删除（设计序）；
 * - 任何其它触及 vA/vB 的 coincident → fail-closed（不静默保留/重绑）。
 */
function scanCornerCoincidents(
  design: SketchDesignV2Read,
  vertexAId: string,
  vertexBId: string,
): CornerCoincidentScan {
  const deletedConstraintIds: string[] = [];
  for (const constraint of design.definition.constraints) {
    if (constraint.kind !== 'coincident') continue;
    const touched = constraint.bindings.some((binding) =>
      binding.ref.kind === 'vertex'
      && (String(binding.ref.vertexId) === vertexAId || String(binding.ref.vertexId) === vertexBId));
    if (!touched) continue;
    const vertexRefs: string[] = [];
    for (const binding of constraint.bindings) {
      if (binding.ref.kind === 'vertex') vertexRefs.push(String(binding.ref.vertexId));
    }
    const exactlyCorner =
      constraint.bindings.length === 2
      && vertexRefs.length === 2
      && new Set(vertexRefs).size === 2
      && vertexRefs.includes(vertexAId)
      && vertexRefs.includes(vertexBId);
    if (!exactlyCorner) {
      return {
        deletedConstraintIds,
        failure: {
          ok: false,
          reason: 'corner-constraint',
          path: `constraints.${String(constraint.id)}`,
          message:
            'the corner is also bound by a coincident constraint that does not exactly join the two corner vertices',
        },
      };
    }
    deletedConstraintIds.push(String(constraint.id));
  }
  return { deletedConstraintIds };
}

/**
 * 发现 line-line 角点（两条线 id 已按 `canonicalLineOrder` 规范）。纯读：
 * 不修改设计、不发 RPC、不铸造 ID。
 */
export function discoverLineLineCorner(
  design: SketchDesignV2Read,
  lineAId: string,
  lineBId: string,
): CornerDiscoveryResult {
  if (lineAId === lineBId) {
    return {
      ok: false,
      reason: 'same-entity',
      path: `entity:${lineAId}`,
      message: 'fillet/chamfer requires two distinct line entities',
    };
  }
  const entityA = entityById(design, lineAId);
  const entityB = entityById(design, lineBId);
  if (entityA === undefined || entityB === undefined) {
    const missing = entityA === undefined ? lineAId : lineBId;
    return {
      ok: false,
      reason: 'missing-entity',
      path: `entity:${missing}`,
      message: `line entity ${missing} is not present in the design`,
    };
  }
  for (const [entity, id] of [[entityA, lineAId], [entityB, lineBId]] as const) {
    if (entity.kind !== 'line' || entity.geometry.kind !== 'line') {
      return {
        ok: false,
        reason: 'not-line',
        path: `entity:${id}.kind`,
        message: `entity ${id} is ${entity.kind}; only line-line corners are supported`,
      };
    }
    if (entity.class !== 'normal') {
      return {
        ok: false,
        reason: 'unsupported-source',
        path: `entity:${id}.class`,
        message: `entity ${id} is ${entity.class}; construction lines are not supported`,
      };
    }
    if (entity.externalRefId !== undefined || entity.origin !== 'user') {
      return {
        ok: false,
        reason: 'unsupported-source',
        path: `entity:${id}.origin`,
        message: `entity ${id} has origin ${entity.origin}; external/relation/derived lines are not supported`,
      };
    }
    if (lineGeometryOf(entity) === undefined) {
      return {
        ok: false,
        reason: 'invalid-geometry',
        path: `entity:${id}.geometry`,
        message: `entity ${id} has non-finite or zero-length line geometry`,
      };
    }
  }
  const geometryA = lineGeometryOf(entityA)!;
  const geometryB = lineGeometryOf(entityB)!;

  const candidates = cornerCandidates(design, lineAId, lineBId);
  if (candidates.length === 0) {
    return {
      ok: false,
      reason: 'no-corner',
      path: `entity:${lineAId}`,
      message: 'the two lines do not share a corner endpoint (identity or tolerance)',
    };
  }
  if (candidates.length > 1) {
    return {
      ok: false,
      reason: 'ambiguous-corner',
      path: `entity:${lineAId}`,
      message: 'the two lines share more than one endpoint pair; the corner is ambiguous',
    };
  }
  const candidate = candidates[0]!;
  const vertexAId = String(candidate.vertexA.id);
  const vertexBId = String(candidate.vertexB.id);

  // 共享顶点（owner 数 ≥2）无 splitVertex，Fillet/Chamfer fail-closed（S4c）。
  if (
    vertexAId === vertexBId
    || ownerEntityIds(candidate.vertexA).length >= 2
    || ownerEntityIds(candidate.vertexB).length >= 2
  ) {
    return {
      ok: false,
      reason: 'shared-corner',
      path: `vertices.${vertexAId}`,
      message:
        'the corner endpoint is a shared vertex (multiple owners); shared corners need splitVertex and are not supported',
    };
  }
  if (
    String(candidate.vertexA.ownerEntityId) !== lineAId
    || String(candidate.vertexB.ownerEntityId) !== lineBId
  ) {
    return {
      ok: false,
      reason: 'shared-corner',
      path: `vertices.${vertexAId}`,
      message: 'the corner endpoint lineage owner is not the picked line',
    };
  }

  const cornerPointA = candidate.partA === 'start' ? geometryA.start : geometryA.end;
  const cornerPointB = candidate.partB === 'start' ? geometryB.start : geometryB.end;
  const point: SketchPoint2 = {
    x: (cornerPointA.x + cornerPointB.x) / 2,
    y: (cornerPointA.y + cornerPointB.y) / 2,
  };

  if (hasExplicitPointAtCorner(design, point)) {
    return {
      ok: false,
      reason: 'explicit-point-corner',
      path: `entity:${lineAId}`,
      message: 'the corner is anchored by an explicit point entity; explicit-point corners are not supported',
    };
  }
  if (hasThirdCurveEndpoint(design, lineAId, lineBId, point)) {
    return {
      ok: false,
      reason: 'degree',
      path: `entity:${lineAId}`,
      message: 'a third curve endpoint connects at the corner (degree != 2); the corner is not supported',
    };
  }

  const scan = scanCornerCoincidents(design, vertexAId, vertexBId);
  if (scan.failure !== undefined) return scan.failure;

  const buildCornerLine = (
    entityId: string,
    part: 'start' | 'end',
    geometry: LineGeometry,
    vertex: SketchVertex,
  ): LineLineCornerLine | CornerDiscoveryFailure => {
    const cornerPoint = part === 'start' ? geometry.start : geometry.end;
    const farPoint = part === 'start' ? geometry.end : geometry.start;
    const direction = unitDirection(point, farPoint);
    const length = Math.hypot(farPoint.x - point.x, farPoint.y - point.y);
    if (direction === undefined || !(length > EPS) || !Number.isFinite(length)) {
      return {
        ok: false,
        reason: 'invalid-geometry',
        path: `entity:${entityId}.geometry`,
        message: `entity ${entityId} has a degenerate corner segment`,
      };
    }
    return {
      entityId,
      part,
      vertexId: String(vertex.id),
      geometry,
      cornerPoint,
      farPoint,
      direction,
      length,
    };
  };
  const lineA = buildCornerLine(lineAId, candidate.partA, geometryA, candidate.vertexA);
  if ('ok' in lineA) return lineA;
  const lineB = buildCornerLine(lineBId, candidate.partB, geometryB, candidate.vertexB);
  if ('ok' in lineB) return lineB;

  return {
    ok: true,
    value: {
      corner: { point, lineA, lineB },
      deletedConstraintIds: scan.deletedConstraintIds,
    },
  };
}

// =============================================================================
// Fillet geometry (ported from v1 sketch-fillet.ts computeFilletGeometry)
// =============================================================================

export interface LineLineFilletGeometry {
  readonly tangentA: SketchPoint2;
  readonly tangentB: SketchPoint2;
  readonly center: SketchPoint2;
  readonly radius: number;
  readonly startAngle: number;
  readonly endAngle: number;
  /** 有符号扫角（短弧）。 */
  readonly sweepAngle: number;
  /** 两线在角点处的夹角 θ（rad）。 */
  readonly theta: number;
}

export type FilletGeometryFailureReason =
  | 'invalid-radius'
  | 'degenerate'
  | 'radius-too-large';

export type LineLineFilletGeometryResult =
  | { readonly ok: true; readonly geometry: LineLineFilletGeometry }
  | { readonly ok: false; readonly reason: FilletGeometryFailureReason };

export function computeLineLineFilletGeometry(
  corner: LineLineCorner,
  radius: number,
): LineLineFilletGeometryResult {
  if (!Number.isFinite(radius) || radius <= 1e-6)
    return { ok: false, reason: 'invalid-radius' };

  const { lineA: a, lineB: b, point } = corner;
  const dot = Math.max(
    -1,
    Math.min(1, a.direction.x * b.direction.x + a.direction.y * b.direction.y),
  );
  const theta = Math.acos(dot);
  // 平行/共线（θ→0 或 π）无有限切点或圆心；诚实拒绝。
  if (theta <= DEGENERATE_ANGLE || theta >= Math.PI - DEGENERATE_ANGLE)
    return { ok: false, reason: 'degenerate' };

  const half = theta / 2;
  const tangentDistance = radius / Math.tan(half);
  if (!(tangentDistance > 1e-6) || !Number.isFinite(tangentDistance))
    return { ok: false, reason: 'degenerate' };
  if (tangentDistance >= a.length - 1e-7 || tangentDistance >= b.length - 1e-7)
    return { ok: false, reason: 'radius-too-large' };

  const tangentA = {
    x: point.x + a.direction.x * tangentDistance,
    y: point.y + a.direction.y * tangentDistance,
  };
  const tangentB = {
    x: point.x + b.direction.x * tangentDistance,
    y: point.y + b.direction.y * tangentDistance,
  };
  const bisectorRaw = { x: a.direction.x + b.direction.x, y: a.direction.y + b.direction.y };
  const bisectorLength = Math.hypot(bisectorRaw.x, bisectorRaw.y);
  if (!(bisectorLength > EPS) || !Number.isFinite(bisectorLength))
    return { ok: false, reason: 'degenerate' };
  const bisector = { x: bisectorRaw.x / bisectorLength, y: bisectorRaw.y / bisectorLength };
  const centerDistance = radius / Math.sin(half);
  if (!Number.isFinite(centerDistance))
    return { ok: false, reason: 'degenerate' };
  const center = {
    x: point.x + bisector.x * centerDistance,
    y: point.y + bisector.y * centerDistance,
  };
  const startAngle = Math.atan2(tangentA.y - center.y, tangentA.x - center.x);

  const shortSweep = Math.PI - theta;
  const towardCorner = unitDirection(center, point);
  if (towardCorner === undefined) return { ok: false, reason: 'degenerate' };
  let sweepAngle = 0;
  let bestScore = -Infinity;
  for (const sign of [1, -1]) {
    const midAngle = startAngle + (sign * shortSweep) / 2;
    const score =
      Math.cos(midAngle) * towardCorner.x + Math.sin(midAngle) * towardCorner.y;
    if (score > bestScore) {
      bestScore = score;
      sweepAngle = sign * shortSweep;
    }
  }
  const endAngle = startAngle + sweepAngle;
  if (
    !Number.isFinite(startAngle)
    || !Number.isFinite(endAngle)
    || startAngle === endAngle
    || !isFinitePoint(tangentA)
    || !isFinitePoint(tangentB)
    || !isFinitePoint(center)
  ) {
    return { ok: false, reason: 'degenerate' };
  }

  return {
    ok: true,
    geometry: { tangentA, tangentB, center, radius, startAngle, endAngle, sweepAngle, theta },
  };
}

// =============================================================================
// Chamfer geometry (ported from v1 sketch-fillet.ts chamferSketchCorner math)
// =============================================================================

export interface LineLineChamferGeometry {
  readonly corner: SketchPoint2;
  readonly legA: SketchPoint2;
  readonly legB: SketchPoint2;
  readonly distance: number;
}

export type ChamferGeometryFailureReason =
  | 'invalid-distance'
  | 'degenerate'
  | 'distance-too-large';

export type LineLineChamferGeometryResult =
  | { readonly ok: true; readonly geometry: LineLineChamferGeometry }
  | { readonly ok: false; readonly reason: ChamferGeometryFailureReason };

export function computeLineLineChamferGeometry(
  corner: LineLineCorner,
  distance: number,
): LineLineChamferGeometryResult {
  if (!Number.isFinite(distance) || distance <= 1e-6)
    return { ok: false, reason: 'invalid-distance' };

  const { lineA: a, lineB: b, point } = corner;
  const dot = Math.max(
    -1,
    Math.min(1, a.direction.x * b.direction.x + a.direction.y * b.direction.y),
  );
  const theta = Math.acos(dot);
  // 角点规则同 §3.3：平行/共线（无真实转角）fail-closed。
  if (theta <= DEGENERATE_ANGLE || theta >= Math.PI - DEGENERATE_ANGLE)
    return { ok: false, reason: 'degenerate' };
  if (distance >= a.length - 1e-7 || distance >= b.length - 1e-7)
    return { ok: false, reason: 'distance-too-large' };

  const legA = {
    x: point.x + a.direction.x * distance,
    y: point.y + a.direction.y * distance,
  };
  const legB = {
    x: point.x + b.direction.x * distance,
    y: point.y + b.direction.y * distance,
  };
  if (!isFinitePoint(legA) || !isFinitePoint(legB) || samePointTight(legA, legB))
    return { ok: false, reason: 'degenerate' };

  return { ok: true, geometry: { corner: point, legA, legB, distance } };
}

function samePointTight(a: SketchPoint2, b: SketchPoint2): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= EPS;
}

// =============================================================================
// Preview (display projection only; never committed)
// =============================================================================

function roleNominal(
  geometry: SketchEntityGeometry,
  role: CornerVertexRole,
): SketchPoint2 | undefined {
  switch (geometry.kind) {
    case 'line':
      if (role === 'start') return geometry.start;
      if (role === 'end') return geometry.end;
      return undefined;
    case 'arc':
      if (role === 'center') return geometry.center;
      if (role === 'start') {
        return {
          x: geometry.center.x + geometry.radius * Math.cos(geometry.startAngle),
          y: geometry.center.y + geometry.radius * Math.sin(geometry.startAngle),
        };
      }
      if (role === 'end') {
        return {
          x: geometry.center.x + geometry.radius * Math.cos(geometry.endAngle),
          y: geometry.center.y + geometry.radius * Math.sin(geometry.endAngle),
        };
      }
      return undefined;
    case 'circle':
      return role === 'center' ? geometry.center : undefined;
    case 'point':
      return role === 'point' ? geometry.position : undefined;
    default:
      return undefined;
  }
}

function previewEntityEntity(
  step: Extract<SketchV2EditPlanStep, { readonly kind: 'createEntity' }>,
): SketchEntityV2 {
  return {
    id: `preview:${step.draftKey}` as unknown as SketchEntityId,
    kind: step.geometry.kind,
    class: step.entityClass,
    origin: 'user',
    vertexIds: [],
    geometry: step.geometry,
  } as unknown as SketchEntityV2;
}

/**
 * 显示层设计投影：删除已删约束、应用 updateEntity 几何与顶点 nominal、追加
 * `preview:` 占位实体。占位 id 仅显示，绝不进入请求；不写 store/params/BIS。
 */
export function previewDesignForCornerPlan(
  design: SketchDesignV2Read,
  steps: readonly SketchV2EditPlanStep[],
): SketchDesignV2Read {
  const deletedConstraints = new Set<string>();
  const updates = new Map<string, SketchEntityGeometry>();
  const creates: Extract<SketchV2EditPlanStep, { readonly kind: 'createEntity' }>[] = [];
  for (const step of steps) {
    if (step.kind === 'deleteConstraint') deletedConstraints.add(step.constraintId);
    else if (step.kind === 'updateEntity') updates.set(step.entityId, step.geometry);
    else if (step.kind === 'createEntity') creates.push(step);
  }

  const entities: SketchEntityV2[] = design.definition.entities.map((entity) => {
    const geometry = updates.get(String(entity.id));
    return geometry === undefined ? entity : ({ ...entity, geometry } as SketchEntityV2);
  });
  for (const step of creates) entities.push(previewEntityEntity(step));

  const vertices = design.definition.vertices.map((vertex) => {
    const ownerIds = [
      String(vertex.ownerEntityId),
      ...(vertex.sharedOwners ?? []).map((owner) => String(owner.entityId)),
    ];
    for (const ownerId of ownerIds) {
      const geometry = updates.get(ownerId);
      if (geometry === undefined) continue;
      const role = sketchVertexRoleForEntity(vertex, ownerId as SketchEntityId);
      if (role === undefined) continue;
      const nominal = roleNominal(geometry, role);
      if (nominal === undefined) continue;
      return { ...vertex, nominal, nominalSource: 'user' as const };
    }
    return vertex;
  });

  const constraints = design.definition.constraints.filter(
    (constraint) => !deletedConstraints.has(String(constraint.id)),
  );

  return {
    ...design,
    definition: { ...design.definition, entities, vertices, constraints },
  };
}

/** 源线在角端裁剪/回缩到 `newCornerPoint` 的名义几何（另一端逐字保留）。 */
export function trimmedLineGeometry(
  line: LineLineCornerLine,
  newCornerPoint: SketchPoint2,
): LineGeometry {
  return line.part === 'start'
    ? { kind: 'line', start: newCornerPoint, end: line.geometry.end }
    : { kind: 'line', start: line.geometry.start, end: newCornerPoint };
}

export function filletArcGeometry(geometry: LineLineFilletGeometry): ArcGeometry {
  return {
    kind: 'arc',
    center: geometry.center,
    radius: geometry.radius,
    startAngle: geometry.startAngle,
    endAngle: geometry.endAngle,
  };
}

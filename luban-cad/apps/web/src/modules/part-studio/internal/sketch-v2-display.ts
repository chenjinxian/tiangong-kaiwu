/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * V2-B01 S1（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08，默认 off）：严格
 * `SketchDefinitionV2` → **design nominal** 显示数据（纯函数）。
 *
 * 边界（硬约束）：
 * - 只消费 `getSketchDesign` 严格解析后的 `SketchDesignV2Read`；**禁止** v1
 *   `SketchDto`/数字 id/坐标反推进入本模块，也禁止把本模块输出写回 params/BIS。
 * - 只显示设计事实：line/circle/arc/conic/fitSpline 曲线 + 持久顶点；conic 复用
 *   shared `sampleConic`（确定性 65 点），fitSpline 复用 shared A1 求值/采样器
 *   `buildFitSplineA1` + `sampleFitSplineA1`（`fit-spline-a1-v1`：open、
 *   natural/clamped、uniform knots），不得自造近似。
 * - fitSpline 仅当 shared A1 求值器接受时画 nominal 采样折线（open）；closed/
 *   单侧端导/其它 A1 不支持或非法几何只保留 fit point 顶点 + 稳定诊断，
 *   **绝不画假曲线**；text/image/external/其它未决 kind 不显示并记录诊断。
 * - 平面帧严格校验（有限/非零/正交/右手系）；失败 → 整帧 fail-closed（零几何，
 *   不退回 XY 缺省，也不画错平面）。
 * - 输出确定性：同一设计 → byte-identical；不读时间/随机/环境。
 */

import { Point3d } from '@itwin/core-geometry';
import {
  buildFitSplineA1,
  sampleConic,
  sampleFitSplineA1,
  type SketchDesignV2Read,
  type SketchEntityKind,
  type SketchDefinitionV2,
  type SketchPlaneFrame,
  type SketchPoint2,
} from '@luban-cad/shared';
import type { SketchV2RelationHiddenProducts } from './sketch-v2-relation-visibility.js';

/** sketch-ir 的顶点角色（含 `point` 等 v2 角色；与 identity 契约的 role 不同）。 */
export type SketchV2VertexRole = SketchDefinitionV2['vertices'][number]['role'];

// =============================================================================
// Types
// =============================================================================

export type SketchV2DisplayIssueCode =
  | 'web-sketch-v2-display/invalid-frame'
  | 'web-sketch-v2-display/invalid-geometry'
  | 'web-sketch-v2-display/unsupported-entity'
  /** R-SKETCH-24 gap 6：关系产品在实例账本中非 active/out-of-grid，不显示。 */
  | 'web-sketch-v2-display/hidden-relation-product';

export interface SketchV2DisplayIssue {
  readonly code: SketchV2DisplayIssueCode;
  readonly path: string;
  readonly entityId?: string;
  readonly message: string;
}

/** 一条 design-nominal 世界曲线（entityId = canonical `lbid_`，绝无数字 id）。 */
export interface SketchV2CurveGeometry {
  readonly entityId: string;
  readonly kind: SketchEntityKind;
  readonly points: readonly Point3d[];
  readonly closed: boolean;
  readonly construction: boolean;
}

/** design-nominal 持久顶点标记（position = 世界系；identity = vertexId）。 */
export interface SketchV2VertexMarker {
  readonly vertexId: string;
  readonly entityId: string;
  readonly role: SketchV2VertexRole;
  readonly position: Point3d;
}

/**
 * 无 vertex 行的实体代表点（当前仅 point）：拾取返回实体身份，**不伪造
 * vertexId**。
 */
export interface SketchV2PointMarker {
  readonly entityId: string;
  readonly position: Point3d;
}

export interface SketchV2DisplayModel {
  readonly sketchId: string;
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly curves: readonly SketchV2CurveGeometry[];
  readonly vertices: readonly SketchV2VertexMarker[];
  readonly points: readonly SketchV2PointMarker[];
  readonly issues: readonly SketchV2DisplayIssue[];
}

/**
 * R-SKETCH-24 READY 子集（gap 6，默认 off）：可选显示过滤。缺省/空对象 =
 * 既有 design-nominal 显示逐字不变；`relationVisibility` 只在
 * `VITE_SKETCH_V2_RELATIONS=enforce` 时由宿主传入。
 */
export interface SketchV2DisplayOptions {
  readonly relationVisibility?: SketchV2RelationHiddenProducts;
}

// =============================================================================
// Sampling constants (deterministic)
// =============================================================================

const CIRCLE_SEGMENTS = 64;
const ARC_MAX_SEGMENTS = 64;
const ARC_MIN_SEGMENTS = 8;

/** 显示曲线的 exact kinds（fitSpline 仅 A1 可求值的 open 形态）。其余不伪显示。 */
const CURVE_KINDS: ReadonlySet<SketchEntityKind> = new Set([
  'line',
  'circle',
  'arc',
  'conic',
  'fitSpline',
]);

/** 顶点标记允许来自的实体 kind（S1：显示 kinds + fitSpline 顶点 + point）。 */
const VERTEX_KINDS: ReadonlySet<SketchEntityKind> = new Set([
  'line',
  'circle',
  'arc',
  'conic',
  'fitSpline',
  'point',
]);

// =============================================================================
// Frame (strict)
// =============================================================================

interface FrameMapping {
  readonly frame: SketchPlaneFrame;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFiniteVector(value: { x: unknown; y: unknown; z: unknown }): boolean {
  return isFiniteNumber(value.x) && isFiniteNumber(value.y) && isFiniteNumber(value.z);
}

function dot(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function length(value: { x: number; y: number; z: number }): number {
  return Math.sqrt(dot(value, value));
}

/**
 * 严格帧校验：有限、非零、正交（含容差）、右手系（normal ≈ xAxis × yAxis）。
 * 失败返回 undefined（调用方整帧 fail-closed）。
 */
function readFrame(frame: SketchPlaneFrame | undefined): FrameMapping | undefined {
  if (frame === undefined || frame === null || typeof frame !== 'object')
    return undefined;
  const { origin, xAxis, yAxis, normal } = frame;
  if (
    origin === undefined || xAxis === undefined || yAxis === undefined || normal === undefined
    || typeof origin !== 'object' || typeof xAxis !== 'object'
    || typeof yAxis !== 'object' || typeof normal !== 'object'
  ) {
    return undefined;
  }
  if (
    !isFiniteNumber(origin.x) || !isFiniteNumber(origin.y) || !isFiniteNumber(origin.z)
    || !isFiniteVector(xAxis) || !isFiniteVector(yAxis) || !isFiniteVector(normal)
  ) {
    return undefined;
  }
  const xLength = length(xAxis);
  const yLength = length(yAxis);
  const nLength = length(normal);
  if (xLength <= 1e-9 || yLength <= 1e-9 || nLength <= 1e-9)
    return undefined;
  const orthoTolerance = 1e-8 * xLength * yLength;
  if (Math.abs(dot(xAxis, yAxis)) > orthoTolerance)
    return undefined;
  if (Math.abs(dot(xAxis, normal)) > 1e-8 * xLength * nLength)
    return undefined;
  if (Math.abs(dot(yAxis, normal)) > 1e-8 * yLength * nLength)
    return undefined;
  const handed = cross(xAxis, yAxis);
  const normalTolerance = 1e-8 * xLength * yLength;
  if (
    Math.abs(handed.x - normal.x) > normalTolerance
    || Math.abs(handed.y - normal.y) > normalTolerance
    || Math.abs(handed.z - normal.z) > normalTolerance
  ) {
    return undefined;
  }
  return { frame };
}

function toWorld(frame: SketchPlaneFrame, point: SketchPoint2): Point3d {
  return Point3d.create(
    frame.origin.x + point.x * frame.xAxis.x + point.y * frame.yAxis.x,
    frame.origin.y + point.x * frame.xAxis.y + point.y * frame.yAxis.y,
    frame.origin.z + point.x * frame.xAxis.z + point.y * frame.yAxis.z,
  );
}

function isFinitePoint2(value: unknown): value is SketchPoint2 {
  if (typeof value !== 'object' || value === null)
    return false;
  const point = value as { x?: unknown; y?: unknown };
  return isFiniteNumber(point.x) && isFiniteNumber(point.y);
}

function isFinitePoint3(value: Point3d): boolean {
  return Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z);
}

function allFiniteWorld(points: readonly Point3d[]): boolean {
  return points.every(isFinitePoint3);
}

// =============================================================================
// Curve sampling
// =============================================================================

function sampleCircle(center: SketchPoint2, radius: number): SketchPoint2[] {
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= CIRCLE_SEGMENTS; index++) {
    const angle = (Math.PI * 2 * index) / CIRCLE_SEGMENTS;
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return points;
}

function sampleArc(
  center: SketchPoint2,
  radius: number,
  startAngle: number,
  endAngle: number,
): SketchPoint2[] {
  const sweep = endAngle - startAngle;
  if (sweep === 0 || !Number.isFinite(sweep))
    return [];
  const count = Math.max(
    ARC_MIN_SEGMENTS,
    Math.min(ARC_MAX_SEGMENTS, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * CIRCLE_SEGMENTS)),
  );
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= count; index++) {
    const angle = startAngle + sweep * (index / count);
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return points;
}

interface SampledCurve {
  readonly points: readonly SketchPoint2[];
  readonly closed: boolean;
}

/** A1 拒绝原因 → 诊断分类：形态不受支持 vs 几何非法（两者都不画假曲线）。 */
function fitSplineIssueCode(reason: string): SketchV2DisplayIssueCode {
  return reason === 'closedUnsupported' || reason === 'mixedEndpointConditions'
    ? 'web-sketch-v2-display/unsupported-entity'
    : 'web-sketch-v2-display/invalid-geometry';
}

function sampleEntityCurve(
  entity: SketchDefinitionV2['entities'][number],
  issues: SketchV2DisplayIssue[],
  path: string,
): SampledCurve | undefined {
  const geometry = entity.geometry;
  switch (geometry.kind) {
    case 'line': {
      if (!isFinitePoint2(geometry.start) || !isFinitePoint2(geometry.end)) {
        issues.push({
          code: 'web-sketch-v2-display/invalid-geometry',
          path: `${path}.geometry`,
          entityId: entity.id,
          message: 'line start/end must be finite points',
        });
        return undefined;
      }
      return { points: [geometry.start, geometry.end], closed: false };
    }
    case 'circle': {
      if (!isFinitePoint2(geometry.center) || !isFiniteNumber(geometry.radius) || geometry.radius <= 0) {
        issues.push({
          code: 'web-sketch-v2-display/invalid-geometry',
          path: `${path}.geometry`,
          entityId: entity.id,
          message: 'circle center must be finite and radius must be positive',
        });
        return undefined;
      }
      return { points: sampleCircle(geometry.center, geometry.radius), closed: true };
    }
    case 'arc': {
      if (
        !isFinitePoint2(geometry.center)
        || !isFiniteNumber(geometry.radius)
        || geometry.radius <= 0
        || !isFiniteNumber(geometry.startAngle)
        || !isFiniteNumber(geometry.endAngle)
      ) {
        issues.push({
          code: 'web-sketch-v2-display/invalid-geometry',
          path: `${path}.geometry`,
          entityId: entity.id,
          message: 'arc center/radius/angles must be finite (radius > 0)',
        });
        return undefined;
      }
      const points = sampleArc(geometry.center, geometry.radius, geometry.startAngle, geometry.endAngle);
      if (points.length < 2) {
        issues.push({
          code: 'web-sketch-v2-display/invalid-geometry',
          path: `${path}.geometry.endAngle`,
          entityId: entity.id,
          message: 'arc sweep must be non-zero',
        });
        return undefined;
      }
      return { points, closed: false };
    }
    case 'conic': {
      const sampled = sampleConic({
        start: geometry.start,
        control: geometry.control,
        end: geometry.end,
        rho: geometry.rho,
      });
      if (!sampled.ok) {
        issues.push({
          code: 'web-sketch-v2-display/invalid-geometry',
          path: `${path}.geometry`,
          entityId: entity.id,
          message: `conic sampling failed: ${sampled.diagnostics.map((entry) => entry.code).join(',')}`,
        });
        return undefined;
      }
      return { points: sampled.value.points, closed: false };
    }
    case 'fitSpline': {
      // SK-K10 A1（Owner 2026-12-09）：只画 shared 求值器接受的 open
      // natural/clamped 名义曲线；失败时 fit point 顶点仍由 vertices 行产出。
      const built = buildFitSplineA1(geometry);
      if (!built.ok) {
        const diagnostic = built.diagnostics[0];
        const reason = typeof diagnostic?.details?.reason === 'string'
          ? diagnostic.details.reason
          : 'unknown';
        issues.push({
          code: fitSplineIssueCode(reason),
          path: `${path}.geometry`,
          entityId: entity.id,
          message: `fitSpline A1 evaluation failed: ${reason}`,
        });
        return undefined;
      }
      const sampled = sampleFitSplineA1(built.value);
      if (!sampled.ok) {
        issues.push({
          code: 'web-sketch-v2-display/invalid-geometry',
          path: `${path}.geometry`,
          entityId: entity.id,
          message: `fitSpline A1 sampling failed: ${sampled.diagnostics.map((entry) => entry.code).join(',')}`,
        });
        return undefined;
      }
      return { points: sampled.value.points, closed: false };
    }
    default:
      return undefined;
  }
}

// =============================================================================
// Builder
// =============================================================================

function emptyModel(
  read: SketchDesignV2Read,
  issues: readonly SketchV2DisplayIssue[],
): SketchV2DisplayModel {
  return {
    sketchId: read.sketchId,
    sketchRevision: read.sketchRevision,
    designHash: read.designHash,
    curves: [],
    vertices: [],
    points: [],
    issues,
  };
}

/**
 * `SketchDesignV2Read` → design-nominal 显示模型。纯函数、确定性；任何非法
 * 帧/几何/不支持 kind 只产出稳定诊断，绝不伪显示。
 */
export function buildSketchV2DisplayModel(
  read: SketchDesignV2Read,
  options?: SketchV2DisplayOptions,
): SketchV2DisplayModel {
  const definition = read?.definition;
  const frame = definition === undefined
    ? undefined
    : readFrame(definition.plane?.resolvedFrame);
  if (frame === undefined) {
    return emptyModel(read, [{
      code: 'web-sketch-v2-display/invalid-frame',
      path: 'definition.plane.resolvedFrame',
      message: 'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
    }]);
  }

  const issues: SketchV2DisplayIssue[] = [];
  const curves: SketchV2CurveGeometry[] = [];
  const vertices: SketchV2VertexMarker[] = [];
  const points: SketchV2PointMarker[] = [];
  const hiddenEntityIds = options?.relationVisibility?.hiddenEntityIds;
  const hiddenVertexIds = options?.relationVisibility?.hiddenVertexIds;

  const entitiesById = new Map(definition.entities.map((entity) => [entity.id, entity]));
  const ownedVertexIds = new Map<string, Set<string>>();
  for (const vertex of definition.vertices) {
    const owned = ownedVertexIds.get(vertex.ownerEntityId) ?? new Set<string>();
    owned.add(vertex.id);
    ownedVertexIds.set(vertex.ownerEntityId, owned);
  }

  definition.entities.forEach((entity, index) => {
    const path = `definition.entities[${index}]`;
    // R-SKETCH-24 gap 6：账本判定的非 active/out-of-grid 关系产品不画，但以
    // 稳定诊断显式记录（不假装不存在）。
    if (hiddenEntityIds?.has(entity.id) === true) {
      issues.push({
        code: 'web-sketch-v2-display/hidden-relation-product',
        path: `${path}.origin`,
        entityId: entity.id,
        message: 'relation product is not active or is out of grid in the instance ledger; it is not displayed',
      });
      return;
    }
    if (entity.externalRefId !== undefined) {
      issues.push({
        code: 'web-sketch-v2-display/unsupported-entity',
        path: `${path}.externalRefId`,
        entityId: entity.id,
        message: 'external/referenced entities are not displayed in this slice',
      });
      return;
    }
    if (!VERTEX_KINDS.has(entity.kind)) {
      issues.push({
        code: 'web-sketch-v2-display/unsupported-entity',
        path: `${path}.kind`,
        entityId: entity.id,
        message: `entity kind "${entity.kind}" is not displayed in this slice`,
      });
      return;
    }
    if (entity.kind === 'point') {
      if (!isFinitePoint2(entity.geometry.position)) {
        issues.push({
          code: 'web-sketch-v2-display/invalid-geometry',
          path: `${path}.geometry.position`,
          entityId: entity.id,
          message: 'point position must be finite',
        });
        return;
      }
      // 有 vertex 行时由 vertices 标记承载身份；否则按实体产出代表点（不伪造 vertexId）。
      const owned = ownedVertexIds.get(entity.id);
      if (owned === undefined || owned.size === 0) {
        points.push({
          entityId: entity.id,
          position: toWorld(frame.frame, entity.geometry.position),
        });
      }
      return;
    }
    if (!CURVE_KINDS.has(entity.kind))
      return;
    const sampled = sampleEntityCurve(entity, issues, path);
    if (sampled === undefined)
      return;
    if (sampled.points.length < 2) {
      issues.push({
        code: 'web-sketch-v2-display/invalid-geometry',
        path: `${path}.geometry`,
        entityId: entity.id,
        message: 'sampled curve has fewer than two points',
      });
      return;
    }
    const world = sampled.points.map((point) => toWorld(frame.frame, point));
    if (!allFiniteWorld(world)) {
      issues.push({
        code: 'web-sketch-v2-display/invalid-geometry',
        path: `${path}.geometry`,
        entityId: entity.id,
        message: 'sampled world points must be finite',
      });
      return;
    }
    curves.push({
      entityId: entity.id,
      kind: entity.kind,
      points: world,
      closed: sampled.closed,
      construction: entity.class === 'construction',
    });
  });

  definition.vertices.forEach((vertex, index) => {
    if (hiddenVertexIds?.has(vertex.id) === true)
      return;
    if (hiddenEntityIds?.has(vertex.ownerEntityId) === true)
      return;
    const owner = entitiesById.get(vertex.ownerEntityId);
    if (owner === undefined)
      return;
    if (owner.externalRefId !== undefined)
      return;
    if (!VERTEX_KINDS.has(owner.kind))
      return;
    const nominal = vertex.nominal;
    if (!isFinitePoint2(nominal)) {
      issues.push({
        code: 'web-sketch-v2-display/invalid-geometry',
        path: `definition.vertices[${index}].nominal`,
        entityId: vertex.ownerEntityId,
        message: 'vertex nominal must be a finite point',
      });
      return;
    }
    const position = toWorld(frame.frame, nominal);
    if (!isFinitePoint3(position)) {
      issues.push({
        code: 'web-sketch-v2-display/invalid-geometry',
        path: `definition.vertices[${index}].nominal`,
        entityId: vertex.ownerEntityId,
        message: 'vertex world position must be finite',
      });
      return;
    }
    vertices.push({
      vertexId: vertex.id,
      entityId: vertex.ownerEntityId,
      role: vertex.role,
      position,
    });
  });

  return {
    sketchId: read.sketchId,
    sketchRevision: read.sketchRevision,
    designHash: read.designHash,
    curves,
    vertices,
    points,
    issues,
  };
}

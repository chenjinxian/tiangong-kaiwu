/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W06（默认 off）：约束工具（coincident / horizontal / vertical /
 * parallel / perpendicular / equal / midpoint / tangent / concentric /
 * symmetric / fixed）的 v2 **design-nominal** 目标拾取纯函数；Pierce 后置。
 *
 * 边界（硬约束）：
 * - 只消费严格解析后的 `SketchDesignV2Read`；命中结果只返回 canonical stable
 *   ID（`lbid_` entityId/vertexId）+ 结构角色，绝不返回 v1 数字 id、数组下标
 *   或按坐标反推的身份。
 * - 顶点命中位置只用 `vertex.nominal`（设计事实）；曲线命中距离只用实体
 *   design geometry（line 线段距 / circle 圆周距 / arc 采样折线距）。没有
 *   vertexId 的 point 实体不伪造顶点身份：命中时返回稳定 `unstable-identity`
 *   （调用方零写 fail-closed）。
 * - 顶点优先于曲线（与 v1「点优先」口径一致）；同距离按 canonical id 升序
 *   确定性裁决。
 * - 本模块零写、零 RPC、不注册工具、不新增选择权威；阈值由调用方传入，
 *   缺省=最近命中（与既有 Normal 拾取同口径）。
 */

import type {
  SketchDefinitionV2,
  SketchDesignV2Read,
  SketchEntityKind,
  SketchPoint2,
} from '@luban-cad/shared';

/**
 * 设计顶点结构角色（sketch-ir 口径；含 `point`/indexed roles）。
 * 注意：RPC binding ref 的 `SketchVertexRole` 是 identity 口径的另一支类型，
 * 运行期由 shared `isSketchVertexRole` 统一接受；提交处按既有 v2 代码先例
 * 做类型收敛（不做运行期改写）。
 */
export type SketchV2ConstraintVertexRole = SketchDefinitionV2['vertices'][number]['role'];

/** 槽位判定使用的拾取种类（与 v1 `SketchPickKind` 的前四类同构）。 */
export type SketchV2ConstraintSlotKind = 'point' | 'line' | 'circle' | 'arc';

/** 顶点拾取：身份 = entityId + vertexId；role 是该 entity 对顶点的结构角色。 */
export interface SketchV2ConstraintVertexPick {
  readonly kind: 'vertex';
  readonly slotKind: 'point';
  readonly entityId: string;
  readonly vertexId: string;
  readonly role: SketchV2ConstraintVertexRole;
  readonly entityKind: SketchEntityKind;
  readonly distance: number;
}

/** 曲线/实体拾取：身份 = entityId；kind 固定为 line/circle/arc。 */
export interface SketchV2ConstraintEntityPick {
  readonly kind: 'entity';
  readonly slotKind: 'line' | 'circle' | 'arc';
  readonly entityId: string;
  readonly entityKind: 'line' | 'circle' | 'arc';
  readonly distance: number;
}

export type SketchV2ConstraintPick =
  | SketchV2ConstraintVertexPick
  | SketchV2ConstraintEntityPick;

export type SketchV2ConstraintPickFailureCode =
  | 'web-sketch-constraint-v2/no-target'
  | 'web-sketch-constraint-v2/unstable-identity';

export type SketchV2ConstraintPickResult =
  | { readonly ok: true; readonly pick: SketchV2ConstraintPick }
  | {
      readonly ok: false;
      readonly code: SketchV2ConstraintPickFailureCode;
      readonly path: string;
      readonly message: string;
      readonly entityId?: string;
    };

/** 稳定拾取键（重复拾取去重；不含数组下标）。 */
export function sketchV2ConstraintPickKey(pick: SketchV2ConstraintPick): string {
  return pick.kind === 'vertex'
    ? `vertex:${pick.entityId}:${pick.vertexId}`
    : `entity:${pick.entityId}`;
}

/** 槽位种类序列（直接喂既有 v1 `pickPrompt` / accept 判定）。 */
export function sketchV2ConstraintPickSlotKinds(
  picks: readonly SketchV2ConstraintPick[],
): SketchV2ConstraintSlotKind[] {
  return picks.map((pick) => pick.slotKind);
}

function isFinitePoint2(value: unknown): value is SketchPoint2 {
  if (typeof value !== 'object' || value === null)
    return false;
  const point = value as { readonly x?: unknown; readonly y?: unknown };
  return typeof point.x === 'number'
    && Number.isFinite(point.x)
    && typeof point.y === 'number'
    && Number.isFinite(point.y);
}

function distanceToSegment(
  point: SketchPoint2,
  start: SketchPoint2,
  end: SketchPoint2,
): number {
  const abx = end.x - start.x;
  const aby = end.y - start.y;
  const lengthSquared = abx * abx + aby * aby;
  const t = lengthSquared === 0
    ? 0
    : Math.max(0, Math.min(1, ((point.x - start.x) * abx + (point.y - start.y) * aby) / lengthSquared));
  return Math.hypot(point.x - (start.x + t * abx), point.y - (start.y + t * aby));
}

function distanceToPolyline(
  point: SketchPoint2,
  points: readonly SketchPoint2[],
): number {
  let best = Number.POSITIVE_INFINITY;
  for (let index = 1; index < points.length; index++) {
    best = Math.min(best, distanceToSegment(point, points[index - 1]!, points[index]!));
  }
  return best;
}

/** arc 采样：与 v1 拾取同口径的 32 段折线（只用于命中距离，不是显示/写数据）。 */
const ARC_HIT_SEGMENTS = 32;

function sampleArcPoints(
  center: SketchPoint2,
  radius: number,
  startAngle: number,
  endAngle: number,
): SketchPoint2[] | undefined {
  if (
    !Number.isFinite(radius)
    || radius <= 0
    || !Number.isFinite(startAngle)
    || !Number.isFinite(endAngle)
    || startAngle === endAngle
  ) {
    return undefined;
  }
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= ARC_HIT_SEGMENTS; index++) {
    const angle = startAngle + (endAngle - startAngle) * (index / ARC_HIT_SEGMENTS);
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return points;
}

/** 可产生稳定顶点身份（vertex 行）的实体 kind；其余 kind 不参与顶点拾取。 */
const VERTEX_PICK_ENTITY_KINDS: ReadonlySet<SketchEntityKind> = new Set([
  'line',
  'circle',
  'arc',
  'point',
]);

interface VertexCandidate {
  readonly distance: number;
  readonly pick: SketchV2ConstraintVertexPick;
}

interface EntityCandidate {
  readonly distance: number;
  readonly pick: SketchV2ConstraintEntityPick;
}

interface UnstableCandidate {
  readonly distance: number;
  readonly entityId: string;
  readonly reason: 'pointEntityWithoutVertex' | 'vertexWithoutNominal';
}

function betterVertex(
  candidate: VertexCandidate,
  current: VertexCandidate | undefined,
): boolean {
  if (current === undefined) return true;
  if (candidate.distance !== current.distance) return candidate.distance < current.distance;
  return candidate.pick.vertexId < current.pick.vertexId;
}

function betterEntity(
  candidate: EntityCandidate,
  current: EntityCandidate | undefined,
): boolean {
  if (current === undefined) return true;
  if (candidate.distance !== current.distance) return candidate.distance < current.distance;
  return candidate.pick.entityId < current.pick.entityId;
}

function betterUnstable(
  candidate: UnstableCandidate,
  current: UnstableCandidate | undefined,
): boolean {
  if (current === undefined) return true;
  if (candidate.distance !== current.distance) return candidate.distance < current.distance;
  return candidate.entityId < current.entityId;
}

/**
 * design-nominal 最近目标：
 * 1. 顶点（`vertex.nominal`，≤maxDistance）优先；
 * 2. 曲线（line 线段 / circle 圆周 / arc 采样折线）；
 * 3. point 实体无 vertex 行 / 顶点无 nominal → 稳定 `unstable-identity`
 *    （绝不按 geometry 坐标伪造 vertexId）。
 * 顶点与曲线距离并列时顶点获胜；非法几何/非有限候选跳过。
 */
export function pickSketchV2ConstraintTargetAt(
  design: SketchDesignV2Read,
  hit: SketchPoint2,
  maxDistance = Number.POSITIVE_INFINITY,
): SketchV2ConstraintPickResult {
  if (
    !isFinitePoint2(hit)
    || typeof maxDistance !== 'number'
    || Number.isNaN(maxDistance)
    || maxDistance < 0
  ) {
    return noTarget('hit');
  }

  const entitiesById = new Map(
    design.definition.entities.map((entity) => [entity.id, entity] as const),
  );
  const pointEntityIdsWithVertices = new Set<string>();

  let bestVertex: VertexCandidate | undefined;
  let bestEntity: EntityCandidate | undefined;
  let bestUnstable: UnstableCandidate | undefined;

  const considerUnstable = (
    entityId: string,
    point: SketchPoint2 | undefined,
    reason: UnstableCandidate['reason'],
  ): void => {
    if (point === undefined || !isFinitePoint2(point)) return;
    const distance = Math.hypot(hit.x - point.x, hit.y - point.y);
    if (!Number.isFinite(distance) || distance > maxDistance) return;
    const candidate = { distance, entityId, reason };
    if (betterUnstable(candidate, bestUnstable)) bestUnstable = candidate;
  };

  // 1) 持久顶点（line/circle/arc/point 的 vertex 行）。
  for (const vertex of design.definition.vertices) {
    const owner = entitiesById.get(vertex.ownerEntityId);
    if (owner === undefined || owner.externalRefId !== undefined)
      continue;
    if (!VERTEX_PICK_ENTITY_KINDS.has(owner.kind))
      continue;
    if (owner.kind === 'point')
      pointEntityIdsWithVertices.add(owner.id);
    const nominal = vertex.nominal;
    if (!isFinitePoint2(nominal)) {
      considerUnstable(vertex.ownerEntityId, entityRepresentativePosition(owner), 'vertexWithoutNominal');
      continue;
    }
    const distance = Math.hypot(hit.x - nominal.x, hit.y - nominal.y);
    if (!Number.isFinite(distance) || distance > maxDistance)
      continue;
    const candidate: VertexCandidate = {
      distance,
      pick: {
        kind: 'vertex',
        slotKind: 'point',
        entityId: vertex.ownerEntityId,
        vertexId: vertex.id,
        role: vertex.role,
        entityKind: owner.kind,
        distance,
      },
    };
    if (betterVertex(candidate, bestVertex)) bestVertex = candidate;
  }

  // 2) 曲线实体（line/circle/arc）；point 实体无 vertex 行 → unstable。
  for (const entity of design.definition.entities) {
    if (entity.externalRefId !== undefined)
      continue;
    if (entity.kind === 'point') {
      if (!pointEntityIdsWithVertices.has(entity.id))
        considerUnstable(entity.id, entityRepresentativePosition(entity), 'pointEntityWithoutVertex');
      continue;
    }
    if (entity.kind === 'line') {
      const start = entity.geometry.start;
      const end = entity.geometry.end;
      if (!isFinitePoint2(start) || !isFinitePoint2(end))
        continue;
      const distance = distanceToSegment(hit, start, end);
      if (!Number.isFinite(distance) || distance > maxDistance)
        continue;
      const candidate: EntityCandidate = {
        distance,
        pick: {
          kind: 'entity',
          slotKind: 'line',
          entityId: entity.id,
          entityKind: 'line',
          distance,
        },
      };
      if (betterEntity(candidate, bestEntity)) bestEntity = candidate;
      continue;
    }
    if (entity.kind === 'circle') {
      const center = entity.geometry.center;
      const radius = entity.geometry.radius;
      if (!isFinitePoint2(center) || !Number.isFinite(radius) || radius <= 0)
        continue;
      const distance = Math.abs(Math.hypot(hit.x - center.x, hit.y - center.y) - radius);
      if (!Number.isFinite(distance) || distance > maxDistance)
        continue;
      const candidate: EntityCandidate = {
        distance,
        pick: {
          kind: 'entity',
          slotKind: 'circle',
          entityId: entity.id,
          entityKind: 'circle',
          distance,
        },
      };
      if (betterEntity(candidate, bestEntity)) bestEntity = candidate;
      continue;
    }
    if (entity.kind === 'arc') {
      const geometry = entity.geometry;
      const points = sampleArcPoints(
        geometry.center,
        geometry.radius,
        geometry.startAngle,
        geometry.endAngle,
      );
      if (points === undefined)
        continue;
      const distance = distanceToPolyline(hit, points);
      if (!Number.isFinite(distance) || distance > maxDistance)
        continue;
      const candidate: EntityCandidate = {
        distance,
        pick: {
          kind: 'entity',
          slotKind: 'arc',
          entityId: entity.id,
          entityKind: 'arc',
          distance,
        },
      };
      if (betterEntity(candidate, bestEntity)) bestEntity = candidate;
    }
  }

  // 点类候选（稳定 vertex / 无身份的 point）一起按距离排序；同距时稳定
  // vertex 优先。点类候选再与曲线同池比较（点优先）。
  const bestPoint: VertexCandidate | UnstableCandidate | undefined = (() => {
    if (bestVertex === undefined) return bestUnstable;
    if (bestUnstable === undefined) return bestVertex;
    return bestVertex.distance <= bestUnstable.distance ? bestVertex : bestUnstable;
  })();
  const pointDistance = bestPoint === undefined ? undefined : bestPoint.distance;
  if (bestPoint !== undefined && (bestEntity === undefined || pointDistance! <= bestEntity.distance)) {
    if ('pick' in bestPoint)
      return { ok: true, pick: bestPoint.pick };
    return {
      ok: false,
      code: 'web-sketch-constraint-v2/unstable-identity',
      path: 'definition.vertices',
      message: bestPoint.reason === 'pointEntityWithoutVertex'
        ? `point entity ${bestPoint.entityId} has no persistent vertex identity`
        : `entity ${bestPoint.entityId} has a vertex without a finite nominal position`,
      entityId: bestPoint.entityId,
    };
  }
  if (bestEntity !== undefined)
    return { ok: true, pick: bestEntity.pick };
  return noTarget('definition.entities');
}

/** 实体的设计代表点（仅用于“顶点缺 nominal”时的稳定诊断距离，不用于身份）。 */
function entityRepresentativePosition(
  entity: SketchDesignV2Read['definition']['entities'][number],
): SketchPoint2 | undefined {
  switch (entity.kind) {
    case 'point':
      return isFinitePoint2(entity.geometry.position) ? entity.geometry.position : undefined;
    case 'line': {
      const start = entity.geometry.start;
      const end = entity.geometry.end;
      if (!isFinitePoint2(start) || !isFinitePoint2(end)) return undefined;
      return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    }
    case 'circle':
    case 'arc':
      return isFinitePoint2(entity.geometry.center) ? entity.geometry.center : undefined;
    default:
      return undefined;
  }
}

function noTarget(path: string): SketchV2ConstraintPickResult {
  return {
    ok: false,
    code: 'web-sketch-constraint-v2/no-target',
    path,
    message: 'no design-nominal sketch target at the cursor',
  };
}

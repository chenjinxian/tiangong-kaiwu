/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07（默认 off）：v2 尺寸工具的 design-nominal 目标拾取。
 *
 * 复用 C2-W06 的 `pickSketchV2ConstraintTargetAt`（顶点优先、稳定
 * entityId/vertexId 身份、不可解析身份 fail-closed），仅追加 **conic entity**
 * 命中（C2-W06 picker 只处理 line/circle/arc/顶点）：
 * - 顶点命中恒优先于 conic 曲线（与既有 picker 的点优先口径一致）；
 * - 曲线命中按距离比较 line/circle/arc 与 conic 采样折线，同距保留既有
 *   picker 结果（其自身按 canonical id 确定性裁决）；
 * - 既有 picker 返回 `unstable-identity` 时**不**用 conic 覆盖：点类目标身份
 *   不可解析即零写 fail-closed（不按坐标/邻近伪造身份）。
 *
 * 边界：只消费严格解析后的 `SketchDesignV2Read`；只返回 canonical 稳定 ID +
 * 结构角色；不返回 v1 数字 id / 数组下标；零写、零 RPC、不注册工具。
 */

import {
  CONIC_SAMPLE_SEGMENTS,
  sampleConic,
  type SketchDesignV2Read,
  type SketchEntityV2,
  type SketchPoint2,
} from '@luban-cad/shared';
import {
  pickSketchV2ConstraintTargetAt,
  type SketchV2ConstraintPick,
} from './sketch-v2-constraint-pick.js';

/** conic 曲线命中（尺寸工具 conicRho 使用）。 */
export interface SketchV2DimensionConicPick {
  readonly kind: 'entity';
  readonly slotKind: 'conic';
  readonly entityId: string;
  readonly entityKind: 'conic';
  readonly distance: number;
}

export type SketchV2DimensionPick = SketchV2ConstraintPick | SketchV2DimensionConicPick;

export type SketchV2DimensionPickFailureCode =
  | 'web-sketch-constraint-v2/no-target'
  | 'web-sketch-constraint-v2/unstable-identity';

export type SketchV2DimensionPickResult =
  | { readonly ok: true; readonly pick: SketchV2DimensionPick }
  | {
      readonly ok: false;
      readonly code: SketchV2DimensionPickFailureCode;
      readonly path: string;
      readonly message: string;
      readonly entityId?: string;
    };

/** 稳定拾取键（重复拾取去重；不含数组下标）。 */
export function sketchV2DimensionPickKey(pick: SketchV2DimensionPick): string {
  return pick.kind === 'vertex'
    ? `vertex:${pick.entityId}:${pick.vertexId}`
    : `entity:${pick.entityId}`;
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
    const distance = distanceToSegment(point, points[index - 1]!, points[index]!);
    if (distance < best)
      best = distance;
  }
  return best;
}

/**
 * conic 曲线命中距离：用 shared 确定性采样（t=i/64）的折线距（只用于命中，
 * 不是显示/写数据）。rho/控制点/端点非法或采样失败 → 不参与命中（绝不把
 * 退化 conic 当成可标注目标）。
 */
function conicHitDistance(
  entity: SketchEntityV2,
  hit: SketchPoint2,
): number | undefined {
  if (entity.kind !== 'conic')
    return undefined;
  const { start, control, end, rho } = entity.geometry;
  if (!isFinitePoint2(start) || !isFinitePoint2(control) || !isFinitePoint2(end))
    return undefined;
  if (!Number.isFinite(rho) || rho <= 0 || rho >= 1)
    return undefined;
  const sampled = sampleConic({ start, control, end, rho });
  if (!sampled.ok)
    return undefined;
  const points = sampled.value.points;
  if (points.length < 2)
    return undefined;
  const distance = distanceToPolyline(hit, points);
  return Number.isFinite(distance) ? distance : undefined;
}

function nearestConicPick(
  design: SketchDesignV2Read,
  hit: SketchPoint2,
  maxDistance: number,
): SketchV2DimensionConicPick | undefined {
  let best: SketchV2DimensionConicPick | undefined;
  for (const entity of design.definition.entities) {
    if (entity.kind !== 'conic' || entity.externalRefId !== undefined)
      continue;
    const distance = conicHitDistance(entity, hit);
    if (distance === undefined || distance > maxDistance)
      continue;
    if (
      best === undefined
      || distance < best.distance
      || (distance === best.distance && entity.id < best.entityId)
    ) {
      best = {
        kind: 'entity',
        slotKind: 'conic',
        entityId: entity.id,
        entityKind: 'conic',
        distance,
      };
    }
  }
  return best;
}

/**
 * v2 尺寸最近目标：
 * 1. 复用约束 picker（顶点优先；line/circle/arc）；顶点命中直接返回；
 * 2. 曲线命中与 conic 采样折线比较距离，conic 更近才替换；
 * 3. 约束 picker 的 `unstable-identity` 原样透出（零写 fail-closed）；
 * 4. 均无命中 → `no-target`。
 */
export function pickSketchV2DimensionTargetAt(
  design: SketchDesignV2Read,
  hit: SketchPoint2,
  maxDistance = Number.POSITIVE_INFINITY,
): SketchV2DimensionPickResult {
  if (
    !isFinitePoint2(hit)
    || typeof maxDistance !== 'number'
    || Number.isNaN(maxDistance)
    || maxDistance < 0
  ) {
    return {
      ok: false,
      code: 'web-sketch-constraint-v2/no-target',
      path: 'hit',
      message: 'no design-nominal sketch target at the cursor',
    };
  }

  const base = pickSketchV2ConstraintTargetAt(design, hit, maxDistance);
  const conic = nearestConicPick(design, hit, maxDistance);

  if (base.ok) {
    if (base.pick.kind === 'vertex')
      return base;
    if (conic !== undefined && conic.distance < base.pick.distance)
      return { ok: true, pick: conic };
    return base;
  }
  // 点类目标身份不可解析：保持稳定 fail-closed，不用邻近曲线掩盖。
  if (base.code === 'web-sketch-constraint-v2/unstable-identity')
    return base;
  if (conic !== undefined)
    return { ok: true, pick: conic };
  return base;
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08，默认 off）：v2 design-nominal
 * 屏幕命中纯函数。命中只返回 canonical stable ID（`lbid_`），绝不返回 v1 数字
 * id/数组下标/坐标反推；不写模型、不发 RPC。
 *
 * 阈值与 v1 拾取同口径（控制点 ≤6px、曲线 ≤5px）；顶点优先于曲线。
 */

import type { Point3d } from '@itwin/core-geometry';
import type { SketchV2DisplayModel } from './sketch-v2-display.js';
import {
  HIT_CONTROL_POINT_PX,
  HIT_CURVE_PX,
  curveDistance,
  type ScreenPoint2,
} from './sketch-entity-picker.js';

export type SketchV2Pick =
  | {
      readonly kind: 'curve';
      readonly sketchId: string;
      readonly entityId: string;
    }
  | {
      readonly kind: 'vertex';
      readonly sketchId: string;
      readonly entityId: string;
      readonly vertexId: string;
    }
  | {
      /** point 等无 vertex 行的实体：返回实体身份，不伪造 vertexId。 */
      readonly kind: 'entity';
      readonly sketchId: string;
      readonly entityId: string;
    };

/** 选择稳定键（用于数组去重/等值比较；不含下标）。 */
export function sketchV2PickKey(pick: SketchV2Pick): string {
  switch (pick.kind) {
    case 'curve':
      return `curve:${pick.sketchId}:${pick.entityId}`;
    case 'vertex':
      return `vertex:${pick.sketchId}:${pick.entityId}:${pick.vertexId}`;
    case 'entity':
      return `entity:${pick.sketchId}:${pick.entityId}`;
  }
}

export function sameSketchV2Pick(a: SketchV2Pick, b: SketchV2Pick): boolean {
  return sketchV2PickKey(a) === sketchV2PickKey(b);
}

/**
 * 屏幕命中：顶点（≤6px）→ 实体代表点（≤6px）→ 曲线（≤5px）。
 * `project` 由调用方注入（真实 viewport.worldToView 或测试替身）。
 * 空模型/非有限投影 fail-closed 返回 null（不猜最近元素）。
 */
export function hitTestSketchV2(
  model: SketchV2DisplayModel,
  point: ScreenPoint2,
  project: (world: Point3d) => ScreenPoint2,
): SketchV2Pick | null {
  let bestVertex: { d: number; vertexId: string; entityId: string } | undefined;
  for (const vertex of model.vertices) {
    const view = project(vertex.position);
    if (!Number.isFinite(view.x) || !Number.isFinite(view.y))
      continue;
    const d = Math.hypot(point.x - view.x, point.y - view.y);
    if (d <= HIT_CONTROL_POINT_PX && (bestVertex === undefined || d < bestVertex.d))
      bestVertex = { d, vertexId: vertex.vertexId, entityId: vertex.entityId };
  }
  if (bestVertex !== undefined) {
    return {
      kind: 'vertex',
      sketchId: model.sketchId,
      entityId: bestVertex.entityId,
      vertexId: bestVertex.vertexId,
    };
  }

  let bestPoint: { d: number; entityId: string } | undefined;
  for (const marker of model.points) {
    const view = project(marker.position);
    if (!Number.isFinite(view.x) || !Number.isFinite(view.y))
      continue;
    const d = Math.hypot(point.x - view.x, point.y - view.y);
    if (d <= HIT_CONTROL_POINT_PX && (bestPoint === undefined || d < bestPoint.d))
      bestPoint = { d, entityId: marker.entityId };
  }
  if (bestPoint !== undefined) {
    return {
      kind: 'entity',
      sketchId: model.sketchId,
      entityId: bestPoint.entityId,
    };
  }

  let bestCurve: { d: number; entityId: string } | undefined;
  for (const curve of model.curves) {
    const screen = curve.points.map((world) => project(world));
    if (screen.some((entry) => !Number.isFinite(entry.x) || !Number.isFinite(entry.y)))
      continue;
    const d = curveDistance(point, screen);
    if (d <= HIT_CURVE_PX && (bestCurve === undefined || d < bestCurve.d))
      bestCurve = { d, entityId: curve.entityId };
  }
  if (bestCurve !== undefined) {
    return {
      kind: 'curve',
      sketchId: model.sketchId,
      entityId: bestCurve.entityId,
    };
  }

  return null;
}

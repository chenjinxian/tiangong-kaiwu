// V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：v2 design-nominal 屏幕
// 命中纯函数——顶点优先（≤6px）、曲线 ≤5px、stable `lbid_` 身份、空模型/非
// 有限投影 fail-closed。

import { describe, expect, it } from 'vitest';
import { Point3d } from '@itwin/core-geometry';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import {
  hitTestSketchV2,
  sameSketchV2Pick,
  sketchV2PickKey,
} from '../internal/sketch-v2-pick.js';
import type { ScreenPoint2 } from '../internal/sketch-entity-picker.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const lineId = cid(2);
const vertexStart = cid(3);
const vertexEnd = cid(4);
const pointEntityId = cid(5);
const fitSplineId = cid(6);
const fitVertex0 = cid(7);
const fitVertex1 = cid(8);

function model(): SketchV2DisplayModel {
  return {
    sketchId,
    sketchRevision: 3,
    designHash: `sha256:${'b'.repeat(64)}`,
    curves: [{
      entityId: lineId,
      kind: 'line',
      points: [Point3d.create(0, 0, 0), Point3d.create(10, 0, 0)],
      closed: false,
      construction: false,
    }],
    vertices: [
      {
        vertexId: vertexStart,
        entityId: lineId,
        role: 'start',
        position: Point3d.create(0, 0, 0),
      },
      {
        vertexId: vertexEnd,
        entityId: lineId,
        role: 'end',
        position: Point3d.create(10, 0, 0),
      },
    ],
    points: [{
      entityId: pointEntityId,
      position: Point3d.create(5, 5, 0),
    }],
    issues: [],
  };
}

/** 世界 (x,y) → 屏幕 (x*10,y*10)：1 local unit = 10 px。 */
function project(world: Point3d): ScreenPoint2 {
  return { x: world.x * 10, y: world.y * 10 };
}

describe('hitTestSketchV2（stable IDs only）', () => {
  it('顶点命中优先于曲线（≤6px），返回 canonical vertexId/entityId', () => {
    const hit = hitTestSketchV2(model(), { x: 2, y: 1 }, project);
    expect(hit).toEqual({
      kind: 'vertex',
      sketchId,
      entityId: lineId,
      vertexId: vertexStart,
    });
  });

  it('曲线本体命中（≤5px）返回 canonical entityId', () => {
    const hit = hitTestSketchV2(model(), { x: 52, y: 4 }, project);
    expect(hit).toEqual({
      kind: 'curve',
      sketchId,
      entityId: lineId,
    });
  });

  it('无 vertex 行的 point 实体命中返回实体身份（不伪造 vertexId）', () => {
    const hit = hitTestSketchV2(model(), { x: 51, y: 49 }, project);
    expect(hit).toEqual({
      kind: 'entity',
      sketchId,
      entityId: pointEntityId,
    });
  });

  it('阈值外（>6px/>5px）→ null（不猜最近元素）', () => {
    expect(hitTestSketchV2(model(), { x: 100, y: 100 }, project)).toBeNull();
    expect(hitTestSketchV2(model(), { x: 0, y: 8 }, project)).toBeNull();
    expect(hitTestSketchV2(model(), { x: 50, y: 7 }, project)).toBeNull();
  });

  it('空模型 / 非有限投影 → fail-closed null', () => {
    const empty: SketchV2DisplayModel = {
      ...model(),
      curves: [],
      vertices: [],
      points: [],
    };
    expect(hitTestSketchV2(empty, { x: 0, y: 0 }, project)).toBeNull();
    expect(hitTestSketchV2(model(), { x: 0, y: 0 }, () => ({ x: Number.NaN, y: 0 }))).toBeNull();
  });

  it('fitSpline：A1 采样曲线与 fit point 顶点都可命中，身份是 canonical lbid_', () => {
    const fitModel: SketchV2DisplayModel = {
      ...model(),
      curves: [{
        entityId: fitSplineId,
        kind: 'fitSpline',
        points: [
          Point3d.create(0, 0, 0),
          Point3d.create(1, 1, 0),
          Point3d.create(2, 0, 0),
        ],
        closed: false,
        construction: false,
      }],
      vertices: [
        {
          vertexId: fitVertex0,
          entityId: fitSplineId,
          role: { fitPoint: 0 },
          position: Point3d.create(0, 0, 0),
        },
        {
          vertexId: fitVertex1,
          entityId: fitSplineId,
          role: { fitPoint: 1 },
          position: Point3d.create(2, 0, 0),
        },
      ],
      points: [],
    };
    // (15,5) 落在 (10,10)-(20,0) 采样段上，且距两端顶点 >6px。
    expect(hitTestSketchV2(fitModel, { x: 15, y: 5 }, project)).toEqual({
      kind: 'curve',
      sketchId,
      entityId: fitSplineId,
    });
    expect(hitTestSketchV2(fitModel, { x: 1, y: 1 }, project)).toEqual({
      kind: 'vertex',
      sketchId,
      entityId: fitSplineId,
      vertexId: fitVertex0,
    });
    expect(sketchV2PickKey({ kind: 'curve', sketchId, entityId: fitSplineId }))
      .toBe(`curve:${sketchId}:${fitSplineId}`);
  });

  it('稳定键/等值比较只依赖 stable ID', () => {
    const a = { kind: 'vertex' as const, sketchId, entityId: lineId, vertexId: vertexStart };
    const b = { kind: 'vertex' as const, sketchId, entityId: lineId, vertexId: vertexStart };
    expect(sketchV2PickKey(a)).toBe(`vertex:${sketchId}:${lineId}:${vertexStart}`);
    expect(sameSketchV2Pick(a, b)).toBe(true);
    expect(sameSketchV2Pick(a, { ...b, vertexId: vertexEnd })).toBe(false);
  });
});

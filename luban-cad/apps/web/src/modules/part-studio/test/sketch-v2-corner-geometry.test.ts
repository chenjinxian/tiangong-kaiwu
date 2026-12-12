/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer D（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.3/§3.4/§7）：
 * line-line 角点发现与几何数学 E1（Fillet/Chamfer 共用）。
 *
 * 覆盖：
 * - 角点配对：精确共享顶点（→ shared-corner-unsupported 前先判 shared）、
 *   坐标容差内（`geometricClosureTolerance`）配对成功、超容差 → no-corner；
 * - 几何：Fillet 切点/圆心/短弧扫向与两端点闭合；Chamfer 等距腿；
 *   平行/共线、半径/距离越界退化；
 * - `canonicalLineOrder` 与拾取顺序无关。
 *
 * 本文件是 jsdom/纯逻辑 E1 证据，不是真栈 UI/undo/冷开证据。
 */

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  canonicalLineOrder,
  computeLineLineChamferGeometry,
  computeLineLineFilletGeometry,
  discoverLineLineCorner,
} from '../internal/sketch-v2-corner-geometry.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

const LINE_A = cid(100);
const A_START = cid(101);
const A_END = cid(102);
const LINE_B = cid(110);
const B_START = cid(111);
const B_END = cid(112);

interface Point {
  readonly x: number;
  readonly y: number;
}

function planePayload(): Record<string, unknown> {
  return {
    ref: {
      refVersion: 2,
      kind: 'plane',
      scope: {
        documentRef: { documentToken: 'doc-token-1' },
        workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
        versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
        configContext: { mode: 'default' },
      },
      planeId: PLANE_ID,
    },
    resolvedFrame: {
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    },
  };
}

function vertexPayload(
  id: string,
  ownerEntityId: string,
  role: unknown,
  nominal: Point,
): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal, nominalSource: 'user' };
}

function linePayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
  };
}

function design(
  bStartVertexNominal: Point,
  bStartGeometry: Point = bStartVertexNominal,
): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId: SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash: DESIGN_HASH,
    journalSeq: 7,
    definition: {
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      plane: planePayload(),
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        linePayload(LINE_A, A_START, A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
        linePayload(LINE_B, B_START, B_END, bStartGeometry, { x: 0, y: 10 }),
      ],
      vertices: [
        vertexPayload(A_START, LINE_A, 'start', { x: 0, y: 0 }),
        vertexPayload(A_END, LINE_A, 'end', { x: 10, y: 0 }),
        vertexPayload(B_START, LINE_B, 'start', bStartVertexNominal),
        vertexPayload(B_END, LINE_B, 'end', { x: 0, y: 10 }),
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2CornerGeometry');
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as v2');
  return parsed;
}

function cornerOf(designRead: SketchDesignV2Read) {
  const discovered = discoverLineLineCorner(designRead, LINE_A, LINE_B);
  if (!discovered.ok) throw new Error(`expected corner, got ${discovered.reason}`);
  return discovered.value.corner;
}

describe('S4a 角点发现：精确/容差配对', () => {
  it('精确坐标重合（独立顶点）→ 角点，N=0', () => {
    const discovered = discoverLineLineCorner(design({ x: 0, y: 0 }), LINE_A, LINE_B);
    if (!discovered.ok) throw new Error('expected ok');
    expect(discovered.value.deletedConstraintIds).toEqual([]);
    expect(discovered.value.corner.lineA.vertexId).toBe(A_START);
    expect(discovered.value.corner.lineB.vertexId).toBe(B_START);
    expect(discovered.value.corner.lineA.part).toBe('start');
    expect(discovered.value.corner.lineB.part).toBe('start');
    expect(discovered.value.corner.point).toEqual({ x: 0, y: 0 });
  });

  it('容差内（≤ geometricClosureTolerance）坐标配对成功', () => {
    const offset = { x: 5e-8, y: -5e-8 };
    const discovered = discoverLineLineCorner(design(offset), LINE_A, LINE_B);
    if (!discovered.ok) throw new Error(`expected ok, got ${discovered.reason}`);
    expect(discovered.value.corner.point.x).toBeCloseTo(offset.x / 2, 12);
    expect(discovered.value.corner.point.y).toBeCloseTo(offset.y / 2, 12);
  });

  it('超容差（2e-7）→ no-corner，不猜测', () => {
    const discovered = discoverLineLineCorner(
      design({ x: 2e-7, y: 0 }),
      LINE_A,
      LINE_B,
    );
    expect(discovered.ok).toBe(false);
    if (!discovered.ok) expect(discovered.reason).toBe('no-corner');
  });

  it('canonicalLineOrder 与拾取顺序无关', () => {
    expect(canonicalLineOrder(LINE_A, LINE_B)).toEqual([LINE_A, LINE_B]);
    expect(canonicalLineOrder(LINE_B, LINE_A)).toEqual([LINE_A, LINE_B]);
  });
});

describe('S4a 角点几何：Fillet/Chamfer 数学', () => {
  it('90° 角：切点/圆心/短弧朝向与弧端点闭合', () => {
    const corner = cornerOf(design({ x: 0, y: 0 }));
    const computed = computeLineLineFilletGeometry(corner, 2);
    if (!computed.ok) throw new Error(`expected fillet geometry, got ${computed.reason}`);
    const geometry = computed.geometry;
    expect(geometry.theta).toBeCloseTo(Math.PI / 2, 12);
    expect(geometry.tangentA.x).toBeCloseTo(2, 12);
    expect(geometry.tangentA.y).toBeCloseTo(0, 12);
    expect(geometry.tangentB.x).toBeCloseTo(0, 12);
    expect(geometry.tangentB.y).toBeCloseTo(2, 12);
    expect(geometry.center.x).toBeCloseTo(2, 12);
    expect(geometry.center.y).toBeCloseTo(2, 12);
    // 短弧（|sweep| = π - θ）且朝角点一侧（角点在弧内侧）。
    expect(Math.abs(geometry.sweepAngle)).toBeCloseTo(Math.PI / 2, 12);
    const start = {
      x: geometry.center.x + geometry.radius * Math.cos(geometry.startAngle),
      y: geometry.center.y + geometry.radius * Math.sin(geometry.startAngle),
    };
    const end = {
      x: geometry.center.x + geometry.radius * Math.cos(geometry.endAngle),
      y: geometry.center.y + geometry.radius * Math.sin(geometry.endAngle),
    };
    expect(start.x).toBeCloseTo(geometry.tangentA.x, 9);
    expect(start.y).toBeCloseTo(geometry.tangentA.y, 9);
    expect(end.x).toBeCloseTo(geometry.tangentB.x, 9);
    expect(end.y).toBeCloseTo(geometry.tangentB.y, 9);
  });

  it('平行/共线、非法半径、切点越界 → 稳定退化', () => {
    const corner = cornerOf(design({ x: 0, y: 0 }));
    expect(computeLineLineFilletGeometry(corner, 0)).toEqual({ ok: false, reason: 'invalid-radius' });
    expect(computeLineLineFilletGeometry(corner, Number.NaN)).toEqual({
      ok: false,
      reason: 'invalid-radius',
    });
    expect(computeLineLineFilletGeometry(corner, 20)).toEqual({
      ok: false,
      reason: 'radius-too-large',
    });
    // 近似共线（θ < 1e-4）单独 fixture（两线端点不重叠，避免歧义角点）。
    const collinear = parseSketchDesignReadResultV2({
      kind: 'v2',
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash: DESIGN_HASH,
      journalSeq: 7,
      definition: {
        sketchId: SKETCH_ID,
        paramsVersion: 2,
        plane: planePayload(),
        unitSystem: { length: 'mm', angle: 'rad' },
        entities: [
          linePayload(LINE_A, A_START, A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
          linePayload(LINE_B, B_START, B_END, { x: 0, y: 0 }, { x: 5, y: 1e-9 }),
        ],
        vertices: [
          vertexPayload(A_START, LINE_A, 'start', { x: 0, y: 0 }),
          vertexPayload(A_END, LINE_A, 'end', { x: 10, y: 0 }),
          vertexPayload(B_START, LINE_B, 'start', { x: 0, y: 0 }),
          vertexPayload(B_END, LINE_B, 'end', { x: 5, y: 1e-9 }),
        ],
        constraints: [],
        externalRefs: [],
        origin: { featureInstanceId: FEATURE_ID },
      },
    }, 'test.sketchV2CornerGeometry.collinear');
    if (collinear.kind !== 'v2') throw new Error('fixture must parse as v2');
    const collinearCorner = cornerOf(collinear);
    expect(computeLineLineFilletGeometry(collinearCorner, 1)).toEqual({
      ok: false,
      reason: 'degenerate',
    });
    expect(computeLineLineChamferGeometry(collinearCorner, 1)).toEqual({
      ok: false,
      reason: 'degenerate',
    });
  });

  it('Chamfer 等距腿；非法距离/越界 → 稳定退化', () => {
    const corner = cornerOf(design({ x: 0, y: 0 }));
    const computed = computeLineLineChamferGeometry(corner, 2);
    if (!computed.ok) throw new Error(`expected chamfer geometry, got ${computed.reason}`);
    expect(computed.geometry.legA.x).toBeCloseTo(2, 12);
    expect(computed.geometry.legA.y).toBeCloseTo(0, 12);
    expect(computed.geometry.legB.x).toBeCloseTo(0, 12);
    expect(computed.geometry.legB.y).toBeCloseTo(2, 12);
    expect(computed.geometry.corner).toEqual({ x: 0, y: 0 });
    expect(computeLineLineChamferGeometry(corner, 0)).toEqual({
      ok: false,
      reason: 'invalid-distance',
    });
    expect(computeLineLineChamferGeometry(corner, 20)).toEqual({
      ok: false,
      reason: 'distance-too-large',
    });
  });
});

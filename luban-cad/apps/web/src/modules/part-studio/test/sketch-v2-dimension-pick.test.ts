/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07：v2 尺寸 design-nominal 拾取（复用 C2-W06 约束 picker + conic）。
 * 覆盖：line/circle/arc/conic 命中、顶点优先、point 实体持久 vertex、
 * 无 vertex 的 point 实体 fail-closed、阈值外 no-target。
 */

import { describe, expect, it } from 'vitest';
import {
  pickSketchV2DimensionTargetAt,
  sketchV2DimensionPickKey,
} from '../internal/sketch-v2-dimension-pick.js';
import {
  ARC,
  ARC_CENTER,
  CIRCLE,
  CONIC,
  CONIC_AT_VERTEX,
  CONIC_CONTROL,
  H_LINE,
  H_START,
  POINT_NO_VERTEX,
  POINT1,
  POINT1_VERTEX,
  designFixture,
} from './sketch-v2-dimension-fixtures.js';

const design = designFixture();
const PICK_THRESHOLD = 0.1;

describe('C2-W07：v2 尺寸拾取（design nominal / canonical ID）', () => {
  it('line 中部 → line entity（canonical entityId）', () => {
    const result = pickSketchV2DimensionTargetAt(design, { x: 5, y: 0.02 }, PICK_THRESHOLD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pick).toMatchObject({
      kind: 'entity',
      slotKind: 'line',
      entityId: H_LINE,
    });
  });

  it('circle 圆周 → circle entity；arc 中部 → arc entity', () => {
    const circle = pickSketchV2DimensionTargetAt(design, { x: 63, y: 0 }, PICK_THRESHOLD);
    expect(circle.ok).toBe(true);
    if (!circle.ok) return;
    expect(circle.pick).toMatchObject({ kind: 'entity', slotKind: 'circle', entityId: CIRCLE });

    const arcPoint = {
      x: 70 + 5 * Math.cos(Math.PI / 4),
      y: 5 * Math.sin(Math.PI / 4),
    };
    const arc = pickSketchV2DimensionTargetAt(design, arcPoint, PICK_THRESHOLD);
    expect(arc.ok).toBe(true);
    if (!arc.ok) return;
    expect(arc.pick).toMatchObject({ kind: 'entity', slotKind: 'arc', entityId: ARC });
  });

  it('conic 曲线 → conic entity（采样折线命中）', () => {
    const result = pickSketchV2DimensionTargetAt(design, { x: 85, y: 2.5 }, PICK_THRESHOLD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pick).toMatchObject({
      kind: 'entity',
      slotKind: 'conic',
      entityKind: 'conic',
      entityId: CONIC,
    });
    expect(sketchV2DimensionPickKey(result.pick)).toBe(`entity:${CONIC}`);
  });

  it('顶点优先于 conic：共享位置命中持久 vertex（不伪造 conic 顶点）', () => {
    const result = pickSketchV2DimensionTargetAt(design, { x: 70, y: 0 }, PICK_THRESHOLD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // ARC center vertex 与 CONIC_AT_VERTEX start 同点：顶点身份优先。
    expect(result.pick).toMatchObject({
      kind: 'vertex',
      entityId: ARC,
      vertexId: ARC_CENTER,
      role: 'center',
    });
    expect(result.pick.entityId).not.toBe(CONIC_AT_VERTEX);
  });

  it('point 实体的持久 vertex → vertex 拾取（entityKind=point）', () => {
    const result = pickSketchV2DimensionTargetAt(design, { x: 0, y: 20 }, PICK_THRESHOLD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pick).toMatchObject({
      kind: 'vertex',
      entityId: POINT1,
      vertexId: POINT1_VERTEX,
      entityKind: 'point',
    });
    expect(sketchV2DimensionPickKey(result.pick)).toBe(`vertex:${POINT1}:${POINT1_VERTEX}`);
  });

  it('无可解析稳定身份的 point 实体 → unstable-identity（零写 fail-closed）', () => {
    const result = pickSketchV2DimensionTargetAt(design, { x: 110, y: 0 }, PICK_THRESHOLD);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-constraint-v2/unstable-identity');
    expect(result.entityId).toBe(POINT_NO_VERTEX);
  });

  it('阈值外 → no-target（放置点击语义）', () => {
    const result = pickSketchV2DimensionTargetAt(design, { x: 5, y: 2 }, 0.1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-constraint-v2/no-target');
  });

  it('conic 控制点邻域不伪造顶点：只在曲线上命中实体', () => {
    // 控制点 (85,5) 不在曲线上；曲线上 t≈0.5 的中点是 (85,2.5)。
    const result = pickSketchV2DimensionTargetAt(design, { x: 85, y: 5 }, 0.1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-constraint-v2/no-target');
    expect(CONIC_CONTROL).not.toBe(CONIC);
  });
});

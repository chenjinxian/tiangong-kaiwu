/**
 * K10 v2 glyph mapping（web 只读投影，默认 off）：
 * - `normal` 约束仅在显式共享端点/coincident + 精确端点切向支持时产出
 *   glyph（natural N=2/3/4 均支持；缺失/歧义/A1 拒绝 = 无 glyph，不画假状态）；
 * - kind 必须是独立 `normal`（不是 perpendicular）；
 * - 锚点走严格平面帧到世界，输出确定性。
 *
 * C2-W06 v2 非尺寸约束 glyph 切片（2026-12-09）：
 * - coincident / horizontal / vertical / parallel / perpendicular / equal /
 *   midpoint / tangent / concentric / fix（viewer `fixed`）用 design nominal
 *   产出只读 glyph；normal 既有锚点不变；
 * - 锚点只来自稳定 binding 身份 + nominal 几何；缺失/形状不符/几何非法跳过；
 * - symmetric（viewer 无 kind）与 dimension（另立切片）不产 glyph；
 * - 确定性顺序按 constraint canonical id；不修改输入设计。
 */

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import { buildSketchV2ConstraintGlyphs } from '../internal/sketch-v2-constraint-glyphs.js';
import type { SketchConstraintGlyphAnnotation } from '@luban-cad/viewer';
import {
  K10_NORMAL_CONSTRAINT_ID,
  k10DesignFixture,
  type K10DesignOptions,
} from './sketch-k10-fixtures.js';

function glyphsFor(options: K10DesignOptions) {
  return buildSketchV2ConstraintGlyphs(k10DesignFixture(options).read);
}

describe('buildSketchV2ConstraintGlyphs（normal）', () => {
  it('共享端点 + natural N=2 + normal 约束 → 一个 normal glyph（世界锚点）', () => {
    const glyphs = glyphsFor({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
      normalConstraint: true,
    });
    expect(glyphs).toHaveLength(1);
    expect(glyphs[0]).toMatchObject({
      id: `constraint-${K10_NORMAL_CONSTRAINT_ID}`,
      kind: 'normal',
    });
    expect(glyphs[0]!.position).toMatchObject({ x: 0, y: 0, z: 0 });
  });

  it('coincident end + clamped N=3 → normal glyph 仍在 fitSpline 末端点（另有 coincident glyph）', () => {
    const glyphs = glyphsFor({
      coincidence: 'end',
      startDerivative: { x: 4, y: 2 },
      endDerivative: { x: 4, y: -2 },
      normalConstraint: true,
    });
    expect(glyphs).toHaveLength(2);
    const normal = glyphs.find((glyph) => glyph.id === `constraint-${K10_NORMAL_CONSTRAINT_ID}`);
    expect(normal).toMatchObject({ kind: 'normal' });
    expect(normal!.position).toMatchObject({ x: 8, y: 0, z: 0 });
    const coincident = glyphs.find((glyph) => glyph.kind === 'coincident');
    expect(coincident).toBeDefined();
    // line end (10,0) 与 fitSpline end (8,0) 的 nominal 平均。
    expect(coincident!.position).toMatchObject({ x: 9, y: 0, z: 0 });
  });

  it.each([
    ['natural N=3', [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }]],
    [
      'natural N=4',
      [
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 5, y: -1 },
        { x: 8, y: 0 },
      ],
    ],
  ] as const)('共享端点 + %s：A1 解析切向支持 → normal glyph', (_label, points) => {
    const glyphs = glyphsFor({
      sharedStart: true,
      fitSplinePoints: [...points],
      normalConstraint: true,
    });
    expect(glyphs).toHaveLength(1);
    expect(glyphs[0]).toMatchObject({
      id: `constraint-${K10_NORMAL_CONSTRAINT_ID}`,
      kind: 'normal',
    });
    expect(glyphs[0]!.position).toMatchObject({ x: 0, y: 0, z: 0 });
  });

  it.each([
    ['无端点关系', { normalConstraint: true }],
    ['closed fitSpline', { sharedStart: true, closed: true, normalConstraint: true }],
    ['单侧导数', { sharedStart: true, startDerivative: { x: 4, y: 2 }, normalConstraint: true }],
    ['相邻重复拟合点', {
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
      normalConstraint: true,
    }],
    ['端点歧义', { sharedStart: true, sharedEnd: true, normalConstraint: true }],
  ] as const)('%s → 不产 glyph（不猜/不画假状态）', (_label, options) => {
    expect(glyphsFor(options)).toEqual([]);
  });

  it('无 normal 约束 → 空；输出顺序确定', () => {
    expect(glyphsFor({ sharedStart: true, fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }] })).toEqual([]);
    const a = glyphsFor({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
      normalConstraint: true,
    });
    const b = glyphsFor({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
      normalConstraint: true,
    });
    expect(a.map((glyph) => ({
      id: glyph.id,
      kind: glyph.kind,
      x: glyph.position.x,
      y: glyph.position.y,
      z: glyph.position.z,
    }))).toEqual(b.map((glyph) => ({
      id: glyph.id,
      kind: glyph.kind,
      x: glyph.position.x,
      y: glyph.position.y,
      z: glyph.position.z,
    })));
  });

  it('非法帧 → 空（整帧 fail-closed）', () => {
    const glyphs = glyphsFor({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
      normalConstraint: true,
      frame: {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 1, y: 0, z: 0 },
        normal: { x: 0, y: 0, z: 1 },
      },
    });
    expect(glyphs).toEqual([]);
  });
});

// =============================================================================
// C2-W06 v2 非尺寸约束 glyph 夹具（严格 parser 口径）
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const PLANE_ID = cid(2);
const FEATURE_INSTANCE_ID = cid(3);

const LINE_MAIN = cid(10); // (0,0)-(10,0)，中点 (5,0)
const LINE_SECOND = cid(11); // (0,4)-(6,8)，中点 (3,6)
const LINE_NEAR_ARC = cid(12); // (35,2)-(45,2)，中点 (40,2)
const CIRCLE_NEAR_LINE = cid(13); // center (5,3) r=2
const CIRCLE_A = cid(14); // center (20,0) r=2
const CIRCLE_B = cid(15); // center (30,0) r=3
const ARC_QUARTER = cid(16); // center (40,0) r=4, [0, π/2]
const ARC_OVER = cid(17); // center (40,10) r=2, [π, 3π/2]
const POINT_ENTITY = cid(18); // position (7,3)

const LINE_MAIN_START = cid(20);
const LINE_MAIN_END = cid(21);
const LINE_SECOND_START = cid(22);
const LINE_SECOND_END = cid(23);
const LINE_NEAR_ARC_START = cid(24);
const LINE_NEAR_ARC_END = cid(25);
const POINT_VERTEX = cid(26);

const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

function planeFrame(): unknown {
  return {
    origin: { x: 0, y: 0, z: 0 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };
}

function planeRef(): unknown {
  return {
    refVersion: 2,
    kind: 'plane',
    scope: {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    },
    planeId: PLANE_ID,
  };
}

function entityBinding(entityId: string, role: string): unknown {
  return { ref: { kind: 'entity', entityId }, role };
}

function vertexBinding(
  entityId: string,
  vertexId: string,
  refRole: unknown,
  role: string,
): unknown {
  return { ref: { kind: 'vertex', entityId, vertexId, role: refRole }, role };
}

function constraint(
  id: string,
  kind: string,
  bindings: readonly unknown[],
): Record<string, unknown> {
  return { id, kind, bindings, origin: 'user' };
}

interface GlyphDesignOptions {
  readonly constraints?: readonly unknown[];
  readonly frame?: unknown;
}

function glyphDesign(options: GlyphDesignOptions = {}): SketchDesignV2Read {
  const raw = {
    kind: 'v2',
    sketchId: SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: 5,
    designHash: DESIGN_HASH,
    journalSeq: 17,
    definition: {
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      plane: {
        ref: planeRef(),
        resolvedFrame: options.frame ?? planeFrame(),
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        {
          id: LINE_MAIN,
          kind: 'line',
          class: 'normal',
          origin: 'user',
          vertexIds: [LINE_MAIN_START, LINE_MAIN_END],
          geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
        },
        {
          id: LINE_SECOND,
          kind: 'line',
          class: 'normal',
          origin: 'user',
          vertexIds: [LINE_SECOND_START, LINE_SECOND_END],
          geometry: { kind: 'line', start: { x: 0, y: 4 }, end: { x: 6, y: 8 } },
        },
        {
          id: LINE_NEAR_ARC,
          kind: 'line',
          class: 'normal',
          origin: 'user',
          vertexIds: [LINE_NEAR_ARC_START, LINE_NEAR_ARC_END],
          geometry: { kind: 'line', start: { x: 35, y: 2 }, end: { x: 45, y: 2 } },
        },
        {
          id: CIRCLE_NEAR_LINE,
          kind: 'circle',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: { kind: 'circle', center: { x: 5, y: 3 }, radius: 2 },
        },
        {
          id: CIRCLE_A,
          kind: 'circle',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: { kind: 'circle', center: { x: 20, y: 0 }, radius: 2 },
        },
        {
          id: CIRCLE_B,
          kind: 'circle',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: { kind: 'circle', center: { x: 30, y: 0 }, radius: 3 },
        },
        {
          id: ARC_QUARTER,
          kind: 'arc',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: {
            kind: 'arc',
            center: { x: 40, y: 0 },
            radius: 4,
            startAngle: 0,
            endAngle: Math.PI / 2,
          },
        },
        {
          id: ARC_OVER,
          kind: 'arc',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: {
            kind: 'arc',
            center: { x: 40, y: 10 },
            radius: 2,
            startAngle: Math.PI,
            endAngle: (Math.PI * 3) / 2,
          },
        },
        {
          id: POINT_ENTITY,
          kind: 'point',
          class: 'normal',
          origin: 'user',
          vertexIds: [POINT_VERTEX],
          geometry: { kind: 'point', position: { x: 7, y: 3 } },
        },
      ],
      vertices: [
        {
          id: LINE_MAIN_START,
          ownerEntityId: LINE_MAIN,
          role: 'start',
          nominal: { x: 0, y: 0 },
          nominalSource: 'user',
        },
        {
          id: LINE_MAIN_END,
          ownerEntityId: LINE_MAIN,
          role: 'end',
          nominal: { x: 10, y: 0 },
          nominalSource: 'user',
        },
        {
          id: LINE_SECOND_START,
          ownerEntityId: LINE_SECOND,
          role: 'start',
          nominal: { x: 0, y: 4 },
          nominalSource: 'user',
        },
        {
          id: LINE_SECOND_END,
          ownerEntityId: LINE_SECOND,
          role: 'end',
          nominal: { x: 6, y: 8 },
          nominalSource: 'user',
        },
        {
          id: LINE_NEAR_ARC_START,
          ownerEntityId: LINE_NEAR_ARC,
          role: 'start',
          nominal: { x: 35, y: 2 },
          nominalSource: 'user',
        },
        {
          id: LINE_NEAR_ARC_END,
          ownerEntityId: LINE_NEAR_ARC,
          role: 'end',
          nominal: { x: 45, y: 2 },
          nominalSource: 'user',
        },
        {
          id: POINT_VERTEX,
          ownerEntityId: POINT_ENTITY,
          role: 'point',
          nominal: { x: 7, y: 3 },
          nominalSource: 'user',
        },
      ],
      constraints: options.constraints ?? [],
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_INSTANCE_ID },
    },
  };
  const parsed = parseSketchDesignReadResultV2(raw, 'test.sketchDesign');
  if (parsed.kind !== 'v2')
    throw new Error('glyph fixture must parse as a v2 design');
  return parsed;
}

function buildGlyphs(constraints: readonly unknown[]): SketchConstraintGlyphAnnotation[] {
  return buildSketchV2ConstraintGlyphs(glyphDesign({ constraints }));
}

function glyphOf(
  constraints: readonly unknown[],
  constraintId: string,
): SketchConstraintGlyphAnnotation | undefined {
  return buildGlyphs(constraints).find(
    (glyph) => glyph.id === `constraint-${constraintId}`,
  );
}

function expectPosition(
  glyph: SketchConstraintGlyphAnnotation | undefined,
  x: number,
  y: number,
  z = 0,
): void {
  expect(glyph).toBeDefined();
  expect(glyph!.position.x).toBeCloseTo(x, 9);
  expect(glyph!.position.y).toBeCloseTo(y, 9);
  expect(glyph!.position.z).toBeCloseTo(z, 9);
}

// =============================================================================
// coincident / horizontal / vertical
// =============================================================================

describe('buildSketchV2ConstraintGlyphs（coincident）', () => {
  it('两个 vertex binding → nominal 平均锚点', () => {
    const id = cid(100);
    const glyph = glyphOf([
      constraint(id, 'coincident', [
        vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'point'),
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ id: `constraint-${id}`, kind: 'coincident' });
    expectPosition(glyph, 3.5, 1.5);
  });

  it('vertex + circle entity → 取 vertex nominal（不猜圆心）', () => {
    const id = cid(101);
    const glyph = glyphOf([
      constraint(id, 'coincident', [
        vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'point'),
        entityBinding(CIRCLE_NEAR_LINE, 'curve'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'coincident' });
    expectPosition(glyph, 0, 0);
  });

  it('circle + circle（无 vertex）→ 跳过（本切片无稳定 vertex 名义点）', () => {
    const id = cid(102);
    expect(glyphOf([
      constraint(id, 'coincident', [
        entityBinding(CIRCLE_A, 'curve'),
        entityBinding(CIRCLE_B, 'curve'),
      ]),
    ], id)).toBeUndefined();
  });

  it('origin binding 不在本显示切片 → 跳过', () => {
    const id = cid(103);
    expect(glyphOf([
      constraint(id, 'coincident', [
        { ref: { kind: 'origin' }, role: 'point' },
        vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'point'),
      ]),
    ], id)).toBeUndefined();
  });
});

describe('buildSketchV2ConstraintGlyphs（horizontal / vertical）', () => {
  it('单 line entity → line 中点', () => {
    const horizontalId = cid(110);
    const verticalId = cid(111);
    const horizontal = glyphOf([
      constraint(horizontalId, 'horizontal', [entityBinding(LINE_MAIN, 'curve')]),
    ], horizontalId);
    expect(horizontal).toMatchObject({ kind: 'horizontal' });
    expectPosition(horizontal, 5, 0);

    const vertical = glyphOf([
      constraint(verticalId, 'vertical', [entityBinding(LINE_SECOND, 'curve')]),
    ], verticalId);
    expect(vertical).toMatchObject({ kind: 'vertical' });
    expectPosition(vertical, 3, 6);
  });

  it('两点式（两个 vertex）→ 两 nominal 的中点', () => {
    const id = cid(112);
    const glyph = glyphOf([
      constraint(id, 'horizontal', [
        vertexBinding(LINE_MAIN, LINE_MAIN_END, 'end', 'point'),
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'horizontal' });
    expectPosition(glyph, 8.5, 1.5);
  });

  it('两个 line entity（非 v2 写形态）→ 跳过', () => {
    const id = cid(113);
    expect(glyphOf([
      constraint(id, 'horizontal', [
        entityBinding(LINE_MAIN, 'curve'),
        entityBinding(LINE_SECOND, 'curve'),
      ]),
    ], id)).toBeUndefined();
  });
});

// =============================================================================
// parallel / perpendicular / equal
// =============================================================================

describe('buildSketchV2ConstraintGlyphs（parallel / perpendicular / equal）', () => {
  it('parallel → 第一实体（line）中点', () => {
    const id = cid(120);
    const glyph = glyphOf([
      constraint(id, 'parallel', [
        entityBinding(LINE_MAIN, 'a'),
        entityBinding(LINE_SECOND, 'b'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'parallel' });
    expectPosition(glyph, 5, 0);
  });

  it('perpendicular → 第一 binding 的 line 中点（顺序敏感）', () => {
    const id = cid(121);
    const glyph = glyphOf([
      constraint(id, 'perpendicular', [
        entityBinding(LINE_SECOND, 'a'),
        entityBinding(LINE_MAIN, 'b'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'perpendicular' });
    expectPosition(glyph, 3, 6);
  });

  it('parallel 含 vertex binding（非 v2 写形态）→ 跳过', () => {
    const id = cid(122);
    expect(glyphOf([
      constraint(id, 'parallel', [
        entityBinding(LINE_MAIN, 'a'),
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'b'),
      ]),
    ], id)).toBeUndefined();
  });

  it('parallel 第一实体不是 line → 跳过（不猜“中点”）', () => {
    const id = cid(123);
    expect(glyphOf([
      constraint(id, 'parallel', [
        entityBinding(CIRCLE_A, 'a'),
        entityBinding(LINE_MAIN, 'b'),
      ]),
    ], id)).toBeUndefined();
  });

  it('equal：line/line → 第一线中点；circle/circle → 第一圆心；arc/arc → 第一圆心', () => {
    const lineId = cid(130);
    const lineGlyph = glyphOf([
      constraint(lineId, 'equal', [
        entityBinding(LINE_MAIN, 'a'),
        entityBinding(LINE_SECOND, 'b'),
      ]),
    ], lineId);
    expect(lineGlyph).toMatchObject({ kind: 'equal' });
    expectPosition(lineGlyph, 5, 0);

    const circleId = cid(131);
    const circleGlyph = glyphOf([
      constraint(circleId, 'equal', [
        entityBinding(CIRCLE_A, 'a'),
        entityBinding(CIRCLE_B, 'b'),
      ]),
    ], circleId);
    expect(circleGlyph).toMatchObject({ kind: 'equal' });
    expectPosition(circleGlyph, 20, 0);

    const arcId = cid(132);
    const arcGlyph = glyphOf([
      constraint(arcId, 'equal', [
        entityBinding(ARC_QUARTER, 'a'),
        entityBinding(ARC_OVER, 'b'),
      ]),
    ], arcId);
    expect(arcGlyph).toMatchObject({ kind: 'equal' });
    expectPosition(arcGlyph, 40, 0);
  });

  it('equal 混搭 line+circle / 不同型 → 跳过', () => {
    const id = cid(133);
    expect(glyphOf([
      constraint(id, 'equal', [
        entityBinding(LINE_MAIN, 'a'),
        entityBinding(CIRCLE_A, 'b'),
      ]),
    ], id)).toBeUndefined();
  });
});

// =============================================================================
// midpoint / tangent / concentric / fix
// =============================================================================

describe('buildSketchV2ConstraintGlyphs（midpoint）', () => {
  it('point + line → line 中点（binding 顺序不限）', () => {
    const forwardId = cid(140);
    const forward = glyphOf([
      constraint(forwardId, 'midpoint', [
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
        entityBinding(LINE_SECOND, 'curve'),
      ]),
    ], forwardId);
    expect(forward).toMatchObject({ kind: 'midpoint' });
    expectPosition(forward, 3, 6);

    const reverseId = cid(141);
    const reverse = glyphOf([
      constraint(reverseId, 'midpoint', [
        entityBinding(LINE_SECOND, 'curve'),
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
      ]),
    ], reverseId);
    expect(reverse).toMatchObject({ kind: 'midpoint' });
    expectPosition(reverse, 3, 6);
  });

  it('两个 line / 无 line → 跳过（非 v2 写形态）', () => {
    const twoLinesId = cid(142);
    expect(glyphOf([
      constraint(twoLinesId, 'midpoint', [
        entityBinding(LINE_MAIN, 'curve'),
        entityBinding(LINE_SECOND, 'curve'),
      ]),
    ], twoLinesId)).toBeUndefined();

    const twoVerticesId = cid(143);
    expect(glyphOf([
      constraint(twoVerticesId, 'midpoint', [
        vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'point'),
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
      ]),
    ], twoVerticesId)).toBeUndefined();
  });
});

describe('buildSketchV2ConstraintGlyphs（tangent nominal 最近点近似）', () => {
  it('line + circle → 名义最近点对中点', () => {
    const id = cid(150);
    const glyph = glyphOf([
      constraint(id, 'tangent', [
        entityBinding(LINE_MAIN, 'target'),
        entityBinding(CIRCLE_NEAR_LINE, 'curve'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'tangent' });
    // line 上 (5,0)，circle 上 (5,1) → 中点 (5, 0.5)。
    expectPosition(glyph, 5, 0.5);
  });

  it('line + arc → 名义最近点对中点（arc 端点约束）', () => {
    const id = cid(151);
    const glyph = glyphOf([
      constraint(id, 'tangent', [
        entityBinding(LINE_NEAR_ARC, 'target'),
        entityBinding(ARC_QUARTER, 'curve'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'tangent' });
    // line 上 (40,2)，arc 上 (40,4) → 中点 (40,3)。
    expectPosition(glyph, 40, 3);
  });

  it('circle + circle → 圆心连线上的名义最近点对中点', () => {
    const id = cid(152);
    const glyph = glyphOf([
      constraint(id, 'tangent', [
        entityBinding(CIRCLE_A, 'target'),
        entityBinding(CIRCLE_B, 'curve'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'tangent' });
    // circle A 上 (22,0)，circle B 上 (27,0) → 中点 (24.5, 0)。
    expectPosition(glyph, 24.5, 0);
  });

  it('arc + arc → 名义最近点对中点', () => {
    const id = cid(153);
    const glyph = glyphOf([
      constraint(id, 'tangent', [
        entityBinding(ARC_QUARTER, 'target'),
        entityBinding(ARC_OVER, 'curve'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'tangent' });
    // arc quarter 上 (40,4)，arc over 上 (40,8) → 中点 (40,6)。
    expectPosition(glyph, 40, 6);
  });

  it('point entity（非 line/circle/arc）→ 跳过', () => {
    const id = cid(154);
    expect(glyphOf([
      constraint(id, 'tangent', [
        entityBinding(LINE_MAIN, 'target'),
        entityBinding(POINT_ENTITY, 'curve'),
      ]),
    ], id)).toBeUndefined();
  });
});

describe('buildSketchV2ConstraintGlyphs（concentric / fix）', () => {
  it('concentric circle + arc → 两个 nominal 圆心中点', () => {
    const id = cid(160);
    const glyph = glyphOf([
      constraint(id, 'concentric', [
        entityBinding(CIRCLE_A, 'a'),
        entityBinding(ARC_QUARTER, 'b'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'concentric' });
    expectPosition(glyph, 30, 0);
  });

  it('concentric circle + circle → 两个圆心中点', () => {
    const id = cid(161);
    const glyph = glyphOf([
      constraint(id, 'concentric', [
        entityBinding(CIRCLE_A, 'a'),
        entityBinding(CIRCLE_B, 'b'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'concentric' });
    expectPosition(glyph, 25, 0);
  });

  it('concentric 含 line → 跳过', () => {
    const id = cid(162);
    expect(glyphOf([
      constraint(id, 'concentric', [
        entityBinding(CIRCLE_A, 'a'),
        entityBinding(LINE_MAIN, 'b'),
      ]),
    ], id)).toBeUndefined();
  });

  it('fix vertex → vertex nominal，kind=viewer fixed', () => {
    const id = cid(170);
    const glyph = glyphOf([
      constraint(id, 'fix', [
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
      ]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'fixed' });
    expectPosition(glyph, 7, 3);
  });

  it('fix line entity → 实体代表点（line 中点）', () => {
    const id = cid(171);
    const glyph = glyphOf([
      constraint(id, 'fix', [entityBinding(LINE_MAIN, 'curve')]),
    ], id);
    expect(glyph).toMatchObject({ kind: 'fixed' });
    expectPosition(glyph, 5, 0);
  });
});

// =============================================================================
// 跳过项 / 排序 / 非法输入 / 不变性
// =============================================================================

describe('buildSketchV2ConstraintGlyphs（跳过项）', () => {
  it('dimension → 不产 glyph（尺寸标注另立切片）', () => {
    const id = cid(180);
    const dimension = {
      ...constraint(id, 'dimension', [
        vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'from'),
        vertexBinding(LINE_MAIN, LINE_MAIN_END, 'end', 'to'),
      ]),
      dimension: {
        subfamily: 'horizontal',
        driving: true,
        nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
      },
    };
    expect(glyphOf([dimension], id)).toBeUndefined();
  });

  it('symmetric / curvature / flow / pierce → 不产 glyph（无 viewer kind / 非本切片）', () => {
    const symmetricId = cid(181);
    const symmetric = constraint(symmetricId, 'symmetric', [
      vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'a'),
      vertexBinding(LINE_MAIN, LINE_MAIN_END, 'end', 'b'),
      entityBinding(LINE_SECOND, 'axis'),
    ]);
    expect(glyphOf([symmetric], symmetricId)).toBeUndefined();

    for (const [seed, kind] of [
      [182, 'curvature'],
      [183, 'flow'],
      [184, 'pierce'],
    ] as const) {
      const id = cid(seed);
      expect(glyphOf([
        constraint(id, kind, [
          entityBinding(LINE_MAIN, 'a'),
          entityBinding(LINE_SECOND, 'b'),
        ]),
      ], id)).toBeUndefined();
    }
  });
});

describe('buildSketchV2ConstraintGlyphs（确定性与 frame）', () => {
  it('输出按 constraint canonical id 升序（与输入数组顺序无关）', () => {
    const verticalId = cid(60);
    const horizontalId = cid(50);
    const coincidentId = cid(70);
    const constraints = [
      constraint(verticalId, 'vertical', [entityBinding(LINE_SECOND, 'curve')]),
      constraint(horizontalId, 'horizontal', [entityBinding(LINE_MAIN, 'curve')]),
      constraint(coincidentId, 'coincident', [
        vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'point'),
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
      ]),
    ];
    const glyphs = buildGlyphs(constraints);
    expect(glyphs.map((glyph) => glyph.id)).toEqual([
      `constraint-${horizontalId}`,
      `constraint-${verticalId}`,
      `constraint-${coincidentId}`,
    ]);
    expect(glyphs.map((glyph) => glyph.kind)).toEqual([
      'horizontal',
      'vertical',
      'coincident',
    ]);
    expectPosition(glyphs[0], 5, 0);
    expectPosition(glyphs[1], 3, 6);
    expectPosition(glyphs[2], 3.5, 1.5);

    const repeated = buildGlyphs(constraints);
    expect(repeated.map((glyph) => ({
      id: glyph.id,
      kind: glyph.kind,
      x: glyph.position.x,
      y: glyph.position.y,
      z: glyph.position.z,
    }))).toEqual(glyphs.map((glyph) => ({
      id: glyph.id,
      kind: glyph.kind,
      x: glyph.position.x,
      y: glyph.position.y,
      z: glyph.position.z,
    })));
  });

  it('锚点经严格平面帧到世界（Front 帧：局部 v → 世界 −z）', () => {
    const id = cid(190);
    const design = glyphDesign({
      constraints: [constraint(id, 'vertical', [entityBinding(LINE_SECOND, 'curve')])],
      frame: {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 0, y: 0, z: -1 },
        normal: { x: 0, y: 1, z: 0 },
      },
    });
    const glyph = buildSketchV2ConstraintGlyphs(design).find(
      (item) => item.id === `constraint-${id}`,
    );
    expectPosition(glyph, 3, 0, -6);
  });

  it('非法帧 → 空（整帧 fail-closed）', () => {
    const id = cid(191);
    const design = glyphDesign({
      constraints: [constraint(id, 'horizontal', [entityBinding(LINE_MAIN, 'curve')])],
      frame: {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 1, y: 0, z: 0 },
        normal: { x: 0, y: 0, z: 1 },
      },
    });
    expect(buildSketchV2ConstraintGlyphs(design)).toEqual([]);
  });
});

describe('buildSketchV2ConstraintGlyphs（非法输入跳过）', () => {
  it('binding 身份缺失 → 跳过（不画部分 glyph）', () => {
    const id = cid(200);
    const design = glyphDesign({
      constraints: [constraint(id, 'horizontal', [entityBinding(LINE_MAIN, 'curve')])],
    });
    const missingEntityId = cid(999);
    const broken = {
      ...design,
      definition: {
        ...design.definition,
        constraints: design.definition.constraints.map((entry) => ({
          ...entry,
          bindings: entry.bindings.map((binding) => ({
            ...binding,
            ref: { ...binding.ref, entityId: missingEntityId },
          })),
        })),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2ConstraintGlyphs(broken)).toEqual([]);
  });

  it('实体几何非法（NaN）→ 跳过', () => {
    const id = cid(201);
    const design = glyphDesign({
      constraints: [constraint(id, 'horizontal', [entityBinding(LINE_MAIN, 'curve')])],
    });
    const broken = {
      ...design,
      definition: {
        ...design.definition,
        entities: design.definition.entities.map((entity) => (
          entity.id === LINE_MAIN && entity.kind === 'line'
            ? {
              ...entity,
              geometry: {
                ...entity.geometry,
                start: { x: Number.NaN, y: entity.geometry.start.y },
              },
            }
            : entity
        )),
      },
    } as SketchDesignV2Read;
    expect(buildSketchV2ConstraintGlyphs(broken)).toEqual([]);
  });

  it('vertex nominal 非法（NaN）→ 跳过', () => {
    const id = cid(202);
    const design = glyphDesign({
      constraints: [constraint(id, 'coincident', [
        vertexBinding(LINE_MAIN, LINE_MAIN_START, 'start', 'point'),
        vertexBinding(POINT_ENTITY, POINT_VERTEX, 'point', 'point'),
      ])],
    });
    const broken = {
      ...design,
      definition: {
        ...design.definition,
        vertices: design.definition.vertices.map((vertex) => (
          vertex.id === LINE_MAIN_START
            ? { ...vertex, nominal: { x: Number.NaN, y: vertex.nominal.y } }
            : vertex
        )),
      },
    } as SketchDesignV2Read;
    expect(buildSketchV2ConstraintGlyphs(broken)).toEqual([]);
  });

  it('不修改输入设计（排序/映射均为只读）', () => {
    const constraints = [
      constraint(cid(212), 'vertical', [entityBinding(LINE_SECOND, 'curve')]),
      constraint(cid(211), 'horizontal', [entityBinding(LINE_MAIN, 'curve')]),
    ];
    const design = glyphDesign({ constraints });
    const before = JSON.stringify(design);
    const glyphs = buildSketchV2ConstraintGlyphs(design);
    expect(glyphs).toHaveLength(2);
    expect(JSON.stringify(design)).toBe(before);
    expect(design.definition.constraints.map((entry) => entry.id)).toEqual([
      cid(212),
      cid(211),
    ]);
  });
});

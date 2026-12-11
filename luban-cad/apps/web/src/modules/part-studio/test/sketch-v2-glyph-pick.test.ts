/**
 * C2-W06 glyph pick（2026-12-09，默认 off）：
 * - v2 glyph id 严格解析 canonical `constraint-<lbid_>`（数字 id/畸形 id fail-closed；
 *   v1 `constraintIdFromGlyphId` 数字解析逐字不变）；
 * - viewer 布局纯函数同源命中：框内取中心最近者、重叠确定性、空白/容差边界；
 * - 悬停实体映射只取设计内 entity/vertex binding（升序去重；origin/缺失跳过）。
 *
 * 纯逻辑；不写模型、不读 v1 DTO。
 */
import { describe, expect, it } from 'vitest';
import { Point3d } from '@itwin/core-geometry';
import type { ScreenViewport } from '@itwin/core-frontend';
import type { SketchDesignV2Read } from '@luban-cad/shared';
import { parseSketchDesignReadResultV2 } from '@luban-cad/shared';
import { layoutSketchConstraintGlyphs } from '@luban-cad/viewer';
import { buildSketchV2ConstraintGlyphs } from '../internal/sketch-v2-constraint-glyphs.js';
import { constraintIdFromGlyphId } from '../internal/sketch-constraint-glyphs.js';
import {
  canonicalConstraintIdFromGlyphId,
  hitTestSketchV2ConstraintGlyph,
  sketchV2ConstraintEntityIds,
} from '../internal/sketch-v2-glyph-pick.js';
import {
  CIRCLE,
  H2_LINE,
  H2_START,
  H_END,
  H_LINE,
  designPayload,
} from './sketch-v2-dimension-fixtures.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const HORIZONTAL = cid(300);
const PARALLEL = cid(301);
const COINCIDENT = cid(302);
const FIX_ORIGIN = cid(303);
const FIX_CIRCLE = cid(304);

const VIEWPORT = {
  worldToView: (point: { x: number; y: number }) => ({ x: point.x, y: point.y }),
} as unknown as ScreenViewport;

function entityBinding(entityId: string, role: string): Record<string, unknown> {
  return { ref: { kind: 'entity', entityId }, role };
}

function vertexBinding(
  entityId: string,
  vertexId: string,
  role: string,
  bindingRole: string,
): Record<string, unknown> {
  return { ref: { kind: 'vertex', entityId, vertexId, role }, role: bindingRole };
}

function allConstraints(): unknown[] {
  return [
    // 与 PARALLEL 同锚点（两条水平线中点均为 (5,0)）：布局避让/重叠确定性。
    { id: HORIZONTAL, kind: 'horizontal', origin: 'user', bindings: [entityBinding(H_LINE, 'line')] },
    {
      id: PARALLEL,
      kind: 'parallel',
      origin: 'user',
      bindings: [entityBinding(H_LINE, 'a'), entityBinding(H2_LINE, 'b')],
    },
    {
      id: COINCIDENT,
      kind: 'coincident',
      origin: 'user',
      bindings: [
        vertexBinding(H_LINE, H_END, 'end', 'a'),
        vertexBinding(H2_LINE, H2_START, 'start', 'b'),
      ],
    },
    // origin binding：不是草图内实体 → 悬停映射 []；glyph builder 同样跳过。
    { id: FIX_ORIGIN, kind: 'fix', origin: 'user', bindings: [{ ref: { kind: 'origin' }, role: 'point' }] },
    { id: FIX_CIRCLE, kind: 'fix', origin: 'user', bindings: [entityBinding(CIRCLE, 'curve')] },
  ];
}

function designWithConstraints(constraints: unknown[]): SketchDesignV2Read {
  const payload = designPayload();
  (payload.definition as { constraints: unknown[] }).constraints = constraints;
  const parsed = parseSketchDesignReadResultV2(payload, 'test.v2GlyphPick');
  if (parsed.kind !== 'v2')
    throw new Error('glyph pick fixture must parse as a v2 design');
  return parsed;
}

function glyphLayout(design: SketchDesignV2Read) {
  return layoutSketchConstraintGlyphs(buildSketchV2ConstraintGlyphs(design), VIEWPORT);
}

function centerOf(layout: ReturnType<typeof glyphLayout>, annotationId: string) {
  const item = layout.find((entry) => entry.annotation.id === annotationId);
  if (item === undefined)
    throw new Error(`glyph ${annotationId} missing from layout`);
  return item.center;
}

describe('canonicalConstraintIdFromGlyphId（v2 身份）', () => {
  const canonical = cid(300);

  it('constraint-<lbid_...> → canonical constraintId（不是数组下标/v1 数字 id）', () => {
    expect(canonicalConstraintIdFromGlyphId(`constraint-${canonical}`)).toBe(canonical);
  });

  it('v1 数字 id / 预览哨兵 / 前缀/长度/大小写畸形 → null（fail-closed）', () => {
    expect(canonicalConstraintIdFromGlyphId('constraint-42')).toBeNull();
    expect(canonicalConstraintIdFromGlyphId('constraint--1000')).toBeNull();
    expect(canonicalConstraintIdFromGlyphId('constraint-')).toBeNull();
    expect(canonicalConstraintIdFromGlyphId('dimension-42')).toBeNull();
    expect(canonicalConstraintIdFromGlyphId(canonical)).toBeNull();
    expect(canonicalConstraintIdFromGlyphId(`constraint-lbid_${'A'.repeat(32)}`)).toBeNull();
    expect(canonicalConstraintIdFromGlyphId(`constraint-lbid_${'a'.repeat(31)}`)).toBeNull();
    expect(canonicalConstraintIdFromGlyphId(`constraint-${canonical}-0`)).toBeNull();
  });

  it('v1 `constraintIdFromGlyphId` 数字解析逐字不变（回归）', () => {
    expect(constraintIdFromGlyphId('constraint-42')).toBe(42);
    expect(constraintIdFromGlyphId(`constraint-${canonical}`)).toBeNull();
  });
});

describe('hitTestSketchV2ConstraintGlyph（viewer 布局同源命中）', () => {
  const design = designWithConstraints(allConstraints());
  const layout = glyphLayout(design);

  it('glyph 中心命中 → 精确 canonical constraintId', () => {
    for (const [annotationId, constraintId] of [
      [`constraint-${HORIZONTAL}`, HORIZONTAL],
      [`constraint-${PARALLEL}`, PARALLEL],
      [`constraint-${COINCIDENT}`, COINCIDENT],
      [`constraint-${FIX_CIRCLE}`, FIX_CIRCLE],
    ] as const) {
      const center = centerOf(layout, annotationId);
      const hit = hitTestSketchV2ConstraintGlyph(layout, center);
      expect(hit?.constraintId).toBe(constraintId);
      expect(hit?.glyph.annotation.id).toBe(annotationId);
    }
  });

  it('多 glyph 同锚点：避让后各自框心命中各自身份（确定性）', () => {
    const first = centerOf(layout, `constraint-${HORIZONTAL}`);
    const second = centerOf(layout, `constraint-${PARALLEL}`);
    // 同锚点 → 第二个 chip 向右避让（viewer 布局规则），框心不重叠。
    expect(first).not.toEqual(second);
    expect(hitTestSketchV2ConstraintGlyph(layout, first)?.constraintId).toBe(HORIZONTAL);
    expect(hitTestSketchV2ConstraintGlyph(layout, second)?.constraintId).toBe(PARALLEL);

    // 同一设计重复布局 → byte-identical 中心（确定性顺序）。
    expect(glyphLayout(design)).toEqual(layout);
  });

  it('空白点 → null；其它 glyph 的框心不会误命中', () => {
    expect(hitTestSketchV2ConstraintGlyph(layout, { x: 400, y: 300 })).toBeNull();
    expect(hitTestSketchV2ConstraintGlyph(layout, centerOf(layout, `constraint-${FIX_CIRCLE}`))?.constraintId)
      .toBe(FIX_CIRCLE);
  });

  it('容差边界：框内/外扩 1px 命中，超出容差未命中', () => {
    const single = glyphLayout(designWithConstraints([
      { id: HORIZONTAL, kind: 'horizontal', origin: 'user', bindings: [entityBinding(H_LINE, 'line')] },
    ]));
    const glyph = single[0]!;
    expect(hitTestSketchV2ConstraintGlyph(single, { x: glyph.rect.right + 0.5, y: glyph.center.y })?.constraintId)
      .toBe(HORIZONTAL);
    expect(hitTestSketchV2ConstraintGlyph(single, { x: glyph.rect.right + 1.5, y: glyph.center.y }))
      .toBeNull();
  });

  it('非 canonical glyph id（数字/畸形）→ null（不把覆盖层点击转成数字身份）', () => {
    const numeric = [{
      annotation: { id: 'constraint-7', kind: 'coincident' as const, position: Point3d.create(0, 0, 0) },
      center: { x: 50, y: 50 },
      rect: { left: 40, top: 40, right: 60, bottom: 60 },
    }];
    expect(hitTestSketchV2ConstraintGlyph(numeric, { x: 50, y: 50 })).toBeNull();
  });
});

describe('sketchV2ConstraintEntityIds（E5 悬停映射）', () => {
  const design = designWithConstraints(allConstraints());

  it('entity/vertex binding → 设计内实体 id；升序去重', () => {
    expect(sketchV2ConstraintEntityIds(design, HORIZONTAL)).toEqual([H_LINE]);
    expect(sketchV2ConstraintEntityIds(design, COINCIDENT)).toEqual([H_LINE, H2_LINE]);
    expect(sketchV2ConstraintEntityIds(design, PARALLEL)).toEqual([H_LINE, H2_LINE]);
    expect(sketchV2ConstraintEntityIds(design, FIX_CIRCLE)).toEqual([CIRCLE]);
  });

  it('origin binding / 未知约束 → []（不猜代理实体）', () => {
    expect(sketchV2ConstraintEntityIds(design, FIX_ORIGIN)).toEqual([]);
    expect(sketchV2ConstraintEntityIds(design, cid(999))).toEqual([]);
  });

  it('只读确定性：重复调用一致，不修改输入设计', () => {
    const before = JSON.stringify(design.definition);
    expect(sketchV2ConstraintEntityIds(design, COINCIDENT))
      .toEqual(sketchV2ConstraintEntityIds(design, COINCIDENT));
    expect(JSON.stringify(design.definition)).toBe(before);
  });
});

describe('glyph builder → pick 身份（同源）', () => {
  it('每个产出 glyph 的 id 都能解析为设计内 canonical constraintId', () => {
    const design = designWithConstraints(allConstraints());
    const glyphs = buildSketchV2ConstraintGlyphs(design);
    expect(glyphs.map((glyph) => glyph.id)).toEqual([
      `constraint-${HORIZONTAL}`,
      `constraint-${PARALLEL}`,
      `constraint-${COINCIDENT}`,
      `constraint-${FIX_CIRCLE}`,
    ]);
    for (const glyph of glyphs) {
      const constraintId = canonicalConstraintIdFromGlyphId(glyph.id);
      expect(constraintId).not.toBeNull();
      expect(design.definition.constraints.some((constraint) => constraint.id === constraintId)).toBe(true);
    }
  });
});

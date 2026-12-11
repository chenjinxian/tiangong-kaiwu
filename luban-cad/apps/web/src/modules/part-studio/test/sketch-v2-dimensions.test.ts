/**
 * C2-W07 v2 尺寸只读显示投影（2026-12-09）：
 * - 每个 subfamily 的严格 binding → 名义测量值/锚点/文本；
 * - 长度 2 位、角度 3 位、rho 4 位（去尾零）；
 * - driving/driven 均投影 design nominal 测量值；Phase A（default off）在
 *   `showExpressions` 时追加 `ƒ` 前缀 + 表达式气泡；
 * - 输出按 constraint canonical id 升序、确定性、无输入 mutation；
 * - 缺失/非法/非本切片形态 → 跳过（不画假标注）；sketchToPlane 跳过。
 *
 * 夹具全部经 `parseSketchDesignReadResultV2` 严格解析（除显式注明的
 * “解析后损坏”用例）；不读 v1 DTO。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  sourceHashOf,
  type SketchDesignV2Read,
  type SketchV2OutputReadReady,
} from '@luban-cad/shared';
import type { SketchDimensionAnnotation } from '@luban-cad/viewer';
import {
  DRIVEN_DIMENSION_REFERENCE_MARKER,
  buildSketchV2Dimensions,
} from '../internal/sketch-v2-dimensions.js';

// =============================================================================
// Canonical IDs / design envelope
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const PLANE_ID = cid(2);
const FEATURE_INSTANCE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

interface Point {
  readonly x: number;
  readonly y: number;
}

function planeFrame(): unknown {
  return {
    origin: { x: 0, y: 0, z: 0 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };
}

function planePersistentRef(): Record<string, unknown> {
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

// =============================================================================
// Strict v2 design fixtures
// =============================================================================

interface BuiltEntity {
  readonly entity: Record<string, unknown>;
  readonly vertices: readonly Record<string, unknown>[];
}

function vertex(
  id: string,
  ownerEntityId: string,
  role: unknown,
  nominal: Point,
): Record<string, unknown> {
  return {
    id,
    ownerEntityId,
    role,
    nominal: { x: nominal.x, y: nominal.y },
    nominalSource: 'user',
  };
}

function lineEntity(
  id: string,
  startId: string,
  endId: string,
  start: Point,
  end: Point,
  options: { readonly construction?: boolean } = {},
): BuiltEntity {
  return {
    entity: {
      id,
      kind: 'line',
      class: options.construction === true ? 'construction' : 'normal',
      origin: 'user',
      vertexIds: [startId, endId],
      geometry: {
        kind: 'line',
        start: { x: start.x, y: start.y },
        end: { x: end.x, y: end.y },
      },
    },
    vertices: [
      vertex(startId, id, 'start', start),
      vertex(endId, id, 'end', end),
    ],
  };
}

function pointEntity(id: string, vertexId: string, position: Point): BuiltEntity {
  return {
    entity: {
      id,
      kind: 'point',
      class: 'normal',
      origin: 'user',
      vertexIds: [vertexId],
      geometry: { kind: 'point', position: { x: position.x, y: position.y } },
    },
    vertices: [vertex(vertexId, id, 'point', position)],
  };
}

function circleEntity(id: string, center: Point, radius: number): BuiltEntity {
  return {
    entity: {
      id,
      kind: 'circle',
      class: 'normal',
      origin: 'user',
      vertexIds: [],
      geometry: {
        kind: 'circle',
        center: { x: center.x, y: center.y },
        radius,
      },
    },
    vertices: [],
  };
}

function arcEntity(
  id: string,
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
): BuiltEntity {
  return {
    entity: {
      id,
      kind: 'arc',
      class: 'normal',
      origin: 'user',
      vertexIds: [],
      geometry: {
        kind: 'arc',
        center: { x: center.x, y: center.y },
        radius,
        startAngle,
        endAngle,
      },
    },
    vertices: [],
  };
}

function fitSplineEntity(
  id: string,
  vertexIds: readonly string[],
  points: readonly Point[],
): BuiltEntity {
  if (vertexIds.length !== points.length)
    throw new Error('fitSpline fixture requires one vertex per fit point');
  return {
    entity: {
      id,
      kind: 'fitSpline',
      class: 'normal',
      origin: 'user',
      vertexIds: [...vertexIds],
      geometry: {
        kind: 'fitSpline',
        points: points.map((point) => ({ x: point.x, y: point.y })),
        closed: false,
      },
    },
    vertices: points.map((point, index) =>
      vertex(vertexIds[index]!, id, { fitPoint: index }, point)),
  };
}

function conicEntity(
  id: string,
  startId: string,
  endId: string,
  controlId: string,
  start: Point,
  end: Point,
  control: Point,
  rho: number,
): BuiltEntity {
  return {
    entity: {
      id,
      kind: 'conic',
      class: 'normal',
      origin: 'user',
      vertexIds: [startId, endId, controlId],
      geometry: {
        kind: 'conic',
        start: { x: start.x, y: start.y },
        end: { x: end.x, y: end.y },
        control: { x: control.x, y: control.y },
        rho,
      },
    },
    vertices: [
      vertex(startId, id, 'start', start),
      vertex(endId, id, 'end', end),
      vertex(controlId, id, { controlPoint: 0 }, control),
    ],
  };
}

function designOf(
  entities: readonly BuiltEntity[],
  constraints: readonly Record<string, unknown>[] = [],
  frame: unknown = planeFrame(),
): SketchDesignV2Read {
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
      plane: { ref: planePersistentRef(), resolvedFrame: frame },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: entities.map((built) => built.entity),
      vertices: entities.flatMap((built) => built.vertices),
      constraints,
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_INSTANCE_ID },
    },
  };
  const parsed = parseSketchDesignReadResultV2(raw, 'test.sketchDesign');
  if (parsed.kind !== 'v2')
    throw new Error('dimension fixture must parse as a v2 design');
  return parsed;
}

// =============================================================================
// Binding / dimension constraint helpers
// =============================================================================

function entityBinding(entityId: string, role = 'entity'): Record<string, unknown> {
  return { ref: { kind: 'entity', entityId }, role };
}

function vertexBinding(
  entityId: string,
  vertexId: string,
  refRole: unknown,
  role: string,
): Record<string, unknown> {
  return { ref: { kind: 'vertex', entityId, vertexId, role: refRole }, role };
}

function externalPlaneBinding(): Record<string, unknown> {
  return {
    ref: { kind: 'external', ref: planePersistentRef() },
    role: 'plane',
  };
}

interface DimensionOptions {
  readonly driving?: boolean;
  readonly branch?: 'acute' | 'obtuse' | 'directed';
  readonly rho?: number;
  readonly minimumDistanceForm?: 'two-entities' | 'single-line-distance';
  /** Phase A：持久表达式（strict parser 允许 driving 尺寸携带）。 */
  readonly expression?: Record<string, unknown>;
}

function nominalQuantity(subfamily: string, rho?: number): Record<string, unknown> {
  if (subfamily === 'angle')
    return { value: Math.PI / 4, unit: 'rad', dimension: { angle: 1 } };
  if (subfamily === 'conicRho')
    return { value: rho ?? 0.5, unit: 'unitless', dimension: {} };
  return { value: 1, unit: 'mm', dimension: { length: 1 } };
}

function dimension(
  id: string,
  subfamily: string,
  bindings: readonly unknown[],
  options: DimensionOptions = {},
): Record<string, unknown> {
  const dimensionObject: Record<string, unknown> = {
    subfamily,
    driving: options.driving ?? true,
    nominal: nominalQuantity(subfamily, options.rho),
  };
  const branch = options.branch ?? (subfamily === 'angle' ? 'acute' : undefined);
  if (branch !== undefined)
    dimensionObject.branch = branch;
  if (options.minimumDistanceForm !== undefined)
    dimensionObject.minimumDistanceForm = options.minimumDistanceForm;
  if (options.expression !== undefined)
    dimensionObject.expression = options.expression;
  return {
    id,
    kind: 'dimension',
    bindings,
    dimension: dimensionObject,
    origin: 'user',
  };
}

function nonDimensionConstraint(
  id: string,
  kind: string,
  bindings: readonly unknown[],
): Record<string, unknown> {
  return { id, kind, bindings, origin: 'user' };
}

// =============================================================================
// Annotation assertions (kind-narrowing)
// =============================================================================

function expectLinear(
  annotation: SketchDimensionAnnotation | undefined,
  expected: {
    readonly id: string;
    readonly text: string;
    readonly a: readonly [number, number, number];
    readonly b: readonly [number, number, number];
    readonly side?: readonly [number, number, number];
  },
): void {
  expect(annotation).toBeDefined();
  expect(annotation!.kind).toBe('linear');
  if (annotation!.kind !== 'linear')
    return;
  expect(annotation!.id).toBe(`dimension-${expected.id}`);
  expect(annotation!.text).toBe(expected.text);
  expect(annotation!.a.x).toBeCloseTo(expected.a[0], 9);
  expect(annotation!.a.y).toBeCloseTo(expected.a[1], 9);
  expect(annotation!.a.z).toBeCloseTo(expected.a[2], 9);
  expect(annotation!.b.x).toBeCloseTo(expected.b[0], 9);
  expect(annotation!.b.y).toBeCloseTo(expected.b[1], 9);
  expect(annotation!.b.z).toBeCloseTo(expected.b[2], 9);
  if (expected.side !== undefined) {
    expect(annotation!.side.x).toBeCloseTo(expected.side[0], 9);
    expect(annotation!.side.y).toBeCloseTo(expected.side[1], 9);
    expect(annotation!.side.z).toBeCloseTo(expected.side[2], 9);
  }
}

function expectRadial(
  annotation: SketchDimensionAnnotation | undefined,
  expected: {
    readonly id: string;
    readonly text: string;
    readonly center: readonly [number, number];
    readonly point: readonly [number, number];
    readonly side?: readonly [number, number];
  },
): void {
  expect(annotation).toBeDefined();
  expect(annotation!.kind).toBe('radial');
  if (annotation!.kind !== 'radial')
    return;
  expect(annotation!.id).toBe(`dimension-${expected.id}`);
  expect(annotation!.text).toBe(expected.text);
  expect(annotation!.center.x).toBeCloseTo(expected.center[0], 9);
  expect(annotation!.center.y).toBeCloseTo(expected.center[1], 9);
  expect(annotation!.center.z).toBeCloseTo(0, 9);
  expect(annotation!.point.x).toBeCloseTo(expected.point[0], 9);
  expect(annotation!.point.y).toBeCloseTo(expected.point[1], 9);
  expect(annotation!.point.z).toBeCloseTo(0, 9);
  if (expected.side !== undefined) {
    expect(annotation!.side.x).toBeCloseTo(expected.side[0], 9);
    expect(annotation!.side.y).toBeCloseTo(expected.side[1], 9);
    expect(annotation!.side.z).toBeCloseTo(0, 9);
  }
}

function expectAngular(
  annotation: SketchDimensionAnnotation | undefined,
  expected: {
    readonly id: string;
    readonly text: string;
    readonly vertex: readonly [number, number];
    readonly a: readonly [number, number];
    readonly b: readonly [number, number];
  },
): void {
  expect(annotation).toBeDefined();
  expect(annotation!.kind).toBe('angular');
  if (annotation!.kind !== 'angular')
    return;
  expect(annotation!.id).toBe(`dimension-${expected.id}`);
  expect(annotation!.text).toBe(expected.text);
  expect(annotation!.vertex.x).toBeCloseTo(expected.vertex[0], 9);
  expect(annotation!.vertex.y).toBeCloseTo(expected.vertex[1], 9);
  expect(annotation!.vertex.z).toBeCloseTo(0, 9);
  expect(annotation!.a.x).toBeCloseTo(expected.a[0], 9);
  expect(annotation!.a.y).toBeCloseTo(expected.a[1], 9);
  expect(annotation!.a.z).toBeCloseTo(0, 9);
  expect(annotation!.b.x).toBeCloseTo(expected.b[0], 9);
  expect(annotation!.b.y).toBeCloseTo(expected.b[1], 9);
  expect(annotation!.b.z).toBeCloseTo(0, 9);
}

// =============================================================================
// horizontal / vertical
// =============================================================================

describe('buildSketchV2Dimensions（horizontal / vertical）', () => {
  const LINE = cid(10);
  const START = cid(20);
  const END = cid(21);

  it('horizontal：两 vertex nominal → Δx、轴向锚点对、2 位文本', () => {
    const id = cid(100);
    const design = designOf(
      [lineEntity(LINE, START, END, { x: 0, y: 0 }, { x: 10, y: 0 })],
      [dimension(id, 'horizontal', [
        vertexBinding(LINE, START, 'start', 'from'),
        vertexBinding(LINE, END, 'end', 'to'),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '10',
      a: [0, 0, 0],
      b: [10, 0, 0],
      side: [0, 1, 0],
    });
  });

  it('horizontal：未求解非对齐名义点 → 第二点投影到轴向（尺寸线仍水平）', () => {
    const id = cid(101);
    const design = designOf(
      [lineEntity(LINE, START, END, { x: 0, y: 0 }, { x: 7, y: 3 })],
      [dimension(id, 'horizontal', [
        vertexBinding(LINE, START, 'start', 'from'),
        vertexBinding(LINE, END, 'end', 'to'),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '7',
      a: [0, 0, 0],
      b: [7, 0, 0],
      side: [0, -1, 0],
    });
  });

  it('vertical：两 vertex nominal → Δy、轴向锚点对', () => {
    const id = cid(102);
    const design = designOf(
      [lineEntity(LINE, START, END, { x: 7, y: 3 }, { x: 10, y: 8 })],
      [dimension(id, 'vertical', [
        vertexBinding(LINE, START, 'start', 'from'),
        vertexBinding(LINE, END, 'end', 'to'),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '5',
      a: [7, 3, 0],
      b: [7, 8, 0],
      side: [-1, 0, 0],
    });
  });

  it('horizontal 零距离（两点同 x）→ 跳过（不可绘制）', () => {
    const id = cid(103);
    const design = designOf(
      [lineEntity(LINE, START, END, { x: 5, y: 0 }, { x: 5, y: 4 })],
      [dimension(id, 'horizontal', [
        vertexBinding(LINE, START, 'start', 'from'),
        vertexBinding(LINE, END, 'end', 'to'),
      ])],
    );
    expect(buildSketchV2Dimensions(design)).toEqual([]);
  });
});

// =============================================================================
// minimumDistance
// =============================================================================

describe('buildSketchV2Dimensions（minimumDistance）', () => {
  const POINT_A = cid(30);
  const POINT_A_VERTEX = cid(40);
  const POINT_B = cid(31);
  const POINT_B_VERTEX = cid(41);
  const LINE = cid(32);
  const LINE_START = cid(42);
  const LINE_END = cid(43);
  const LINE_B = cid(33);
  const LINE_B_START = cid(44);
  const LINE_B_END = cid(45);

  const pointA = pointEntity(POINT_A, POINT_A_VERTEX, { x: 0, y: 0 });
  const pointB = pointEntity(POINT_B, POINT_B_VERTEX, { x: 3, y: 4 });
  const line = lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 });
  const parallelLine = lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 4 }, { x: 6, y: 4 });
  const verticalLine = lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 0 }, { x: 0, y: 10 });

  it('point + point → 名义点距', () => {
    const id = cid(110);
    const design = designOf(
      [pointA, pointB],
      [dimension(id, 'minimumDistance', [
        entityBinding(POINT_A),
        entityBinding(POINT_B),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '5',
      a: [0, 0, 0],
      b: [3, 4, 0],
      side: [0.8, -0.6, 0],
    });
  });

  it('point + line → 无限直线垂足距离（single-line-distance 同形）', () => {
    const firstId = cid(111);
    const secondId = cid(112);
    const point = pointEntity(POINT_A, POINT_A_VERTEX, { x: 5, y: 5 });
    for (const [id, form] of [
      [firstId, 'two-entities'],
      [secondId, 'single-line-distance'],
    ] as const) {
      const design = designOf(
        [point, line],
        [dimension(id, 'minimumDistance', [
          entityBinding(POINT_A),
          entityBinding(LINE),
        ], { minimumDistanceForm: form })],
      );
      const annotations = buildSketchV2Dimensions(design);
      expect(annotations).toHaveLength(1);
      expectLinear(annotations[0], {
        id,
        text: '5',
        a: [5, 5, 0],
        b: [5, 0, 0],
      });
    }
  });

  it('parallel line + line → 平行线最近点对（v1 重叠区中点）', () => {
    const id = cid(113);
    const design = designOf(
      [line, parallelLine],
      [dimension(id, 'minimumDistance', [
        entityBinding(LINE),
        entityBinding(LINE_B),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '4',
      a: [3, 0, 0],
      b: [3, 4, 0],
    });
  });

  it('非平行 line + line / circle + line → 跳过（不把心距冒充最短距离）', () => {
    const nonParallelId = cid(114);
    const circleId = cid(34);
    const circle = circleEntity(circleId, { x: 0, y: 0 }, 1);
    const nonParallel = designOf(
      [line, verticalLine],
      [dimension(nonParallelId, 'minimumDistance', [
        entityBinding(LINE),
        entityBinding(LINE_B),
      ])],
    );
    expect(buildSketchV2Dimensions(nonParallel)).toEqual([]);

    const circleDesign = designOf(
      [circle, parallelLine],
      [dimension(cid(115), 'minimumDistance', [
        entityBinding(circleId),
        entityBinding(LINE_B),
      ])],
    );
    expect(buildSketchV2Dimensions(circleDesign)).toEqual([]);
  });
});

// =============================================================================
// angle
// =============================================================================

describe('buildSketchV2Dimensions（angle）', () => {
  const LINE_A = cid(50);
  const LINE_A_START = cid(60);
  const LINE_A_END = cid(61);
  const LINE_B = cid(51);
  const LINE_B_START = cid(62);
  const LINE_B_END = cid(63);

  const horizontal = lineEntity(LINE_A, LINE_A_START, LINE_A_END, { x: 0, y: 0 }, { x: 10, y: 0 });
  const diagonal = lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 0 }, { x: 10, y: 10 });
  const obtuse = lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 0 }, { x: -10, y: 10 });
  const shallow = lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 0 }, { x: 1, y: 10 });

  function angleDesign(
    id: string,
    branch: 'acute' | 'obtuse' | 'directed',
    secondLine: BuiltEntity,
  ): SketchDesignV2Read {
    return designOf(
      [horizontal, secondLine],
      [dimension(id, 'angle', [
        entityBinding(LINE_A),
        entityBinding(LINE_B),
      ], { branch })],
    );
  }

  it('acute：45° 两线 → 45°，射线取较远端点', () => {
    const id = cid(120);
    const annotations = buildSketchV2Dimensions(angleDesign(id, 'acute', diagonal));
    expect(annotations).toHaveLength(1);
    expectAngular(annotations[0], {
      id,
      text: '45°',
      vertex: [0, 0],
      a: [10, 0],
      b: [10, 10],
    });
  });

  it('obtuse：45° 两线 → 135°，射线关于交点翻转', () => {
    const id = cid(121);
    const annotations = buildSketchV2Dimensions(angleDesign(id, 'obtuse', diagonal));
    expect(annotations).toHaveLength(1);
    expectAngular(annotations[0], {
      id,
      text: '135°',
      vertex: [0, 0],
      a: [10, 0],
      b: [-10, -10],
    });
  });

  it('directed：保持画出射线夹角（45°）', () => {
    const id = cid(122);
    const annotations = buildSketchV2Dimensions(angleDesign(id, 'directed', diagonal));
    expect(annotations).toHaveLength(1);
    expectAngular(annotations[0], {
      id,
      text: '45°',
      vertex: [0, 0],
      a: [10, 0],
      b: [10, 10],
    });
  });

  it('acute：画出 135° → 显示补角 45°（射线翻转到另一侧）', () => {
    const id = cid(123);
    const annotations = buildSketchV2Dimensions(angleDesign(id, 'acute', obtuse));
    expect(annotations).toHaveLength(1);
    expectAngular(annotations[0], {
      id,
      text: '45°',
      vertex: [0, 0],
      a: [10, 0],
      b: [10, -10],
    });
  });

  it('角度格式回归：atan2(10,1)=84.2894068… → 3 位去尾零 "84.289°"', () => {
    const id = cid(124);
    const annotations = buildSketchV2Dimensions(angleDesign(id, 'acute', shallow));
    expect(annotations).toHaveLength(1);
    expectAngular(annotations[0], {
      id,
      text: '84.289°',
      vertex: [0, 0],
      a: [10, 0],
      b: [1, 10],
    });
  });

  it('平行线 → 跳过（无交点）', () => {
    const parallel = lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 4 }, { x: 10, y: 4 });
    const parallelDesign = designOf(
      [horizontal, parallel],
      [dimension(cid(125), 'angle', [
        entityBinding(LINE_A),
        entityBinding(LINE_B),
      ], { branch: 'acute' })],
    );
    expect(buildSketchV2Dimensions(parallelDesign)).toEqual([]);
  });

  it('非 line 实体（解析后损坏；parser 本来会拒绝）→ 跳过', () => {
    const id = cid(126);
    const circleId = cid(52);
    const circle = circleEntity(circleId, { x: 0, y: 0 }, 2);
    const valid = designOf(
      [horizontal, diagonal, circle],
      [dimension(id, 'angle', [
        entityBinding(LINE_A),
        entityBinding(LINE_B),
      ], { branch: 'acute' })],
    );
    const broken = {
      ...valid,
      definition: {
        ...valid.definition,
        constraints: valid.definition.constraints.map((constraint) => ({
          ...constraint,
          bindings: constraint.bindings.map((binding, index) => (
            index === 1
              ? { ...binding, ref: { ...binding.ref, entityId: circleId } }
              : binding
          )),
        })),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(broken)).toEqual([]);
  });
});

// =============================================================================
// diameter / radius / arcLength
// =============================================================================

describe('buildSketchV2Dimensions（diameter / radius / arcLength）', () => {
  const CIRCLE = cid(70);
  const ARC = cid(71);
  const LINE = cid(72);
  const LINE_START = cid(73);
  const LINE_END = cid(74);

  const circle = circleEntity(CIRCLE, { x: 20, y: 0 }, 3);
  const quarterArc = arcEntity(ARC, { x: 30, y: 0 }, 4, 0, Math.PI / 2);
  const line = lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 });
  const radialPoint = [20 + 3 * Math.cos(Math.PI / 4), 3 * Math.sin(Math.PI / 4)] as const;
  const arcMidPoint = [30 + 4 * Math.cos(Math.PI / 4), 4 * Math.sin(Math.PI / 4)] as const;
  const radialSide = [Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)] as const;

  it('diameter：circle → 2r、圆心→45° 弧点、⌀ 前缀', () => {
    const id = cid(130);
    const design = designOf(
      [circle],
      [dimension(id, 'diameter', [entityBinding(CIRCLE)])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectRadial(annotations[0], {
      id,
      text: '⌀6',
      center: [20, 0],
      point: radialPoint,
      side: radialSide,
    });
  });

  it('radius：circle → r、R 前缀', () => {
    const id = cid(131);
    const design = designOf(
      [circle],
      [dimension(id, 'radius', [entityBinding(CIRCLE)])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectRadial(annotations[0], {
      id,
      text: 'R3',
      center: [20, 0],
      point: radialPoint,
      side: radialSide,
    });
  });

  it('radius：arc → 弧中点（起止角中点）引线', () => {
    const id = cid(132);
    const design = designOf(
      [quarterArc],
      [dimension(id, 'radius', [entityBinding(ARC)])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectRadial(annotations[0], {
      id,
      text: 'R4',
      center: [30, 0],
      point: arcMidPoint,
      side: radialSide,
    });
  });

  it('arcLength：r × |sweep| = 2π → "⌒6.28"，锚点弧中点', () => {
    const id = cid(133);
    const clockwise = arcEntity(ARC, { x: 30, y: 0 }, 4, Math.PI / 2, 0);
    for (const [arcId, entity] of [
      [id, quarterArc],
      [cid(134), clockwise],
    ] as const) {
      const design = designOf(
        [entity],
        [dimension(arcId, 'arcLength', [entityBinding(ARC)])],
      );
      const annotations = buildSketchV2Dimensions(design);
      expect(annotations).toHaveLength(1);
      expectRadial(annotations[0], {
        id: arcId,
        text: '⌒6.28',
        center: [30, 0],
        point: arcMidPoint,
        side: radialSide,
      });
    }
  });

  it('非 circle/arc（解析后损坏；parser 本来会拒绝）→ 跳过', () => {
    const diameterId = cid(135);
    const arcLengthId = cid(136);
    const valid = designOf(
      [circle, quarterArc, line],
      [
        dimension(diameterId, 'diameter', [entityBinding(CIRCLE)]),
        dimension(arcLengthId, 'arcLength', [entityBinding(ARC)]),
      ],
    );
    const broken = {
      ...valid,
      definition: {
        ...valid.definition,
        constraints: valid.definition.constraints.map((constraint) => {
          const target = constraint.id === diameterId || constraint.id === arcLengthId
            ? LINE
            : undefined;
          if (target === undefined)
            return constraint;
          return {
            ...constraint,
            bindings: constraint.bindings.map((binding) => ({
              ...binding,
              ref: { ...binding.ref, entityId: target },
            })),
          };
        }),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(broken)).toEqual([]);
  });
});

// =============================================================================
// splinePoint / centerline
// =============================================================================

describe('buildSketchV2Dimensions（splinePoint）', () => {
  const SPLINE = cid(80);
  const FIT_0 = cid(81);
  const FIT_1 = cid(82);
  const spline = fitSplineEntity(
    SPLINE,
    [FIT_0, FIT_1],
    [{ x: 0, y: 0 }, { x: 8, y: 2 }],
  );

  it('两 spline fit 顶点 → 名义点距（2 位 half-up）', () => {
    const id = cid(140);
    const design = designOf(
      [spline],
      [dimension(id, 'splinePoint', [
        vertexBinding(SPLINE, FIT_0, { fitPoint: 0 }, 'pointA'),
        vertexBinding(SPLINE, FIT_1, { fitPoint: 1 }, 'pointB'),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '8.25',
      a: [0, 0, 0],
      b: [8, 2, 0],
    });
  });
});

describe('buildSketchV2Dimensions（centerline）', () => {
  const CIRCLE_A = cid(90);
  const CIRCLE_B = cid(91);
  const CENTERLINE = cid(92);
  const CENTERLINE_START = cid(93);
  const CENTERLINE_END = cid(94);
  const LINE = cid(95);
  const LINE_START = cid(96);
  const LINE_END = cid(97);

  const circleA = circleEntity(CIRCLE_A, { x: -2, y: 0 }, 1);
  const circleB = circleEntity(CIRCLE_B, { x: 2, y: 0 }, 1);
  const verticalCenterline = lineEntity(
    CENTERLINE,
    CENTERLINE_START,
    CENTERLINE_END,
    { x: 0, y: -10 },
    { x: 0, y: 10 },
    { construction: true },
  );

  it('circle 对构造中心线 → 圆心的垂足距离（half-distance 语义）', () => {
    const id = cid(150);
    const design = designOf(
      [circleA, circleB, verticalCenterline],
      [dimension(id, 'centerline', [
        entityBinding(CIRCLE_A, 'entityA'),
        entityBinding(CIRCLE_B, 'entityB'),
        entityBinding(CENTERLINE, 'centerline'),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '2',
      a: [-2, 0, 0],
      b: [0, 0, 0],
      side: [0, 1, 0],
    });
  });

  it('line 对平行构造中心线 → v1 平行线最近点对', () => {
    const id = cid(151);
    const horizontalCenterline = lineEntity(
      CENTERLINE,
      CENTERLINE_START,
      CENTERLINE_END,
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { construction: true },
    );
    const parallelLine = lineEntity(
      LINE,
      LINE_START,
      LINE_END,
      { x: 0, y: 4 },
      { x: 10, y: 4 },
    );
    const design = designOf(
      [parallelLine, circleB, horizontalCenterline],
      [dimension(id, 'centerline', [
        entityBinding(LINE, 'entityA'),
        entityBinding(CIRCLE_B, 'entityB'),
        entityBinding(CENTERLINE, 'centerline'),
      ])],
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '4',
      a: [5, 4, 0],
      b: [5, 0, 0],
    });
  });
});

// =============================================================================
// conicRho
// =============================================================================

describe('buildSketchV2Dimensions（conicRho）', () => {
  const CONIC = cid(180);
  const CONIC_START = cid(181);
  const CONIC_END = cid(182);
  const CONIC_CONTROL = cid(183);

  function conicDesign(id: string, rho: number, driving = true): SketchDesignV2Read {
    const conic = conicEntity(
      CONIC,
      CONIC_START,
      CONIC_END,
      CONIC_CONTROL,
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 5 },
      rho,
    );
    return designOf(
      [conic],
      [dimension(id, 'conicRho', [entityBinding(CONIC)], { rho, driving })],
    );
  }

  it('rho=0.5 → 无量纲 "ρ0.5"，引线控制点→conic 中点 (5,2.5)', () => {
    const id = cid(160);
    const annotations = buildSketchV2Dimensions(conicDesign(id, 0.5));
    expect(annotations).toHaveLength(1);
    expectRadial(annotations[0], {
      id,
      text: 'ρ0.5',
      center: [5, 5],
      point: [5, 2.5],
      side: [0, -1],
    });
  });

  it('rho=0.3 / 1/3 → 4 位小数去尾零，不带 mm/deg', () => {
    const thirdId = cid(161);
    const third = buildSketchV2Dimensions(conicDesign(thirdId, 1 / 3));
    expect(third).toHaveLength(1);
    expectRadial(third[0], {
      id: thirdId,
      text: 'ρ0.3333',
      center: [5, 5],
      point: [5, 5 / 3],
    });

    const pointThreeId = cid(162);
    const pointThree = buildSketchV2Dimensions(conicDesign(pointThreeId, 0.3));
    expect(pointThree).toHaveLength(1);
    expectRadial(pointThree[0], {
      id: pointThreeId,
      text: 'ρ0.3',
      center: [5, 5],
      point: [5, 1.5],
    });
  });

  it('driven（driving:false）仍投影名义几何 rho（v2 design nominal 是设计事实）', () => {
    const id = cid(163);
    const annotations = buildSketchV2Dimensions(conicDesign(id, 0.3, false));
    expect(annotations).toHaveLength(1);
    expectRadial(annotations[0], {
      id,
      text: 'ρ0.3',
      center: [5, 5],
      point: [5, 1.5],
    });
  });

  it('非 conic 目标（解析后损坏；parser 本来会拒绝）→ 跳过', () => {
    const id = cid(164);
    const lineId = cid(184);
    const line = lineEntity(lineId, cid(185), cid(186), { x: 0, y: 0 }, { x: 10, y: 0 });
    const valid = conicDesign(id, 0.5);
    const withLine = {
      ...valid,
      definition: {
        ...valid.definition,
        entities: [...valid.definition.entities, line.entity],
        vertices: [...valid.definition.vertices, ...line.vertices],
      },
    } as SketchDesignV2Read;
    const broken = {
      ...withLine,
      definition: {
        ...withLine.definition,
        constraints: withLine.definition.constraints.map((constraint) => ({
          ...constraint,
          bindings: constraint.bindings.map((binding) => ({
            ...binding,
            ref: { ...binding.ref, entityId: lineId },
          })),
        })),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(broken)).toEqual([]);
  });
});

// =============================================================================
// sketchToPlane / 非尺寸约束
// =============================================================================

describe('buildSketchV2Dimensions（sketchToPlane / 非尺寸约束）', () => {
  it('sketchToPlane：design read 无已解析外部平面 → 跳过并登记', () => {
    const POINT = cid(190);
    const POINT_VERTEX = cid(191);
    const point = pointEntity(POINT, POINT_VERTEX, { x: 7, y: 0 });
    const id = cid(170);
    const design = designOf(
      [point],
      [dimension(id, 'sketchToPlane', [
        vertexBinding(POINT, POINT_VERTEX, 'point', 'point'),
        externalPlaneBinding(),
      ])],
    );
    expect(buildSketchV2Dimensions(design)).toEqual([]);
  });

  it('非 dimension 约束（horizontal）不产尺寸标注', () => {
    const LINE = cid(192);
    const LINE_START = cid(193);
    const LINE_END = cid(194);
    const line = lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 });
    const design = designOf(
      [line],
      [nonDimensionConstraint(cid(171), 'horizontal', [entityBinding(LINE)])],
    );
    expect(buildSketchV2Dimensions(design)).toEqual([]);
  });

  it('空约束 / 空设计（运行时防御）→ 空数组', () => {
    const LINE = cid(195);
    const LINE_START = cid(196);
    const LINE_END = cid(197);
    expect(buildSketchV2Dimensions(designOf([
      lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
    ]))).toEqual([]);
    expect(buildSketchV2Dimensions({} as SketchDesignV2Read)).toEqual([]);
  });
});

// =============================================================================
// driving / driven、确定性、非法/缺失
// =============================================================================

describe('buildSketchV2Dimensions（driving / driven）', () => {
  it('driven 水平尺寸与 driving 同值（无表达式前缀/气泡）', () => {
    const LINE = cid(200);
    const LINE_START = cid(201);
    const LINE_END = cid(202);
    const line = lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 });
    for (const [seed, driving] of [[210, true], [211, false]] as const) {
      const id = cid(seed);
      const design = designOf(
        [line],
        [dimension(id, 'horizontal', [
          vertexBinding(LINE, LINE_START, 'start', 'from'),
          vertexBinding(LINE, LINE_END, 'end', 'to'),
        ], { driving })],
      );
      const annotations = buildSketchV2Dimensions(design);
      expect(annotations).toHaveLength(1);
      expectLinear(annotations[0], {
        id,
        text: '10',
        a: [0, 0, 0],
        b: [10, 0, 0],
      });
      if (annotations[0]?.kind === 'linear')
        expect(annotations[0].expressionText).toBeUndefined();
    }
  });
});

describe('buildSketchV2Dimensions（确定性 / 无 mutation）', () => {
  it('按 constraint canonical id 升序；重复调用一致；输入设计不变', () => {
    const LINE = cid(220);
    const LINE_START = cid(221);
    const LINE_END = cid(222);
    const CIRCLE = cid(223);
    const LINE_B = cid(224);
    const LINE_B_START = cid(225);
    const LINE_B_END = cid(226);
    const line = lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 });
    const diagonal = lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 0 }, { x: 10, y: 10 });
    const circle = circleEntity(CIRCLE, { x: 20, y: 0 }, 3);

    const horizontalId = cid(240);
    const radiusId = cid(230);
    const angleId = cid(250);
    const constraints = [
      dimension(angleId, 'angle', [
        entityBinding(LINE),
        entityBinding(LINE_B),
      ], { branch: 'acute' }),
      dimension(horizontalId, 'horizontal', [
        vertexBinding(LINE, LINE_START, 'start', 'from'),
        vertexBinding(LINE, LINE_END, 'end', 'to'),
      ]),
      dimension(radiusId, 'radius', [entityBinding(CIRCLE)]),
    ];
    const design = designOf([line, diagonal, circle], constraints);
    const before = JSON.stringify(design);

    const first = buildSketchV2Dimensions(design);
    const second = buildSketchV2Dimensions(design);
    expect(first.map((annotation) => annotation.id)).toEqual([
      `dimension-${radiusId}`,
      `dimension-${horizontalId}`,
      `dimension-${angleId}`,
    ]);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(JSON.stringify(design)).toBe(before);
    expect(design.definition.constraints.map((constraint) => constraint.id)).toEqual([
      angleId,
      horizontalId,
      radiusId,
    ]);
  });

  it('输出顺序与输入数组顺序无关（乱序输入 → 同一结果）', () => {
    const LINE = cid(260);
    const LINE_START = cid(261);
    const LINE_END = cid(262);
    // 斜线保证 horizontal（Δx=10）与 vertical（Δy=5）都不退化为零距离。
    const line = lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 5 });
    const firstId = cid(270);
    const secondId = cid(271);
    const firstConstraint = dimension(firstId, 'horizontal', [
      vertexBinding(LINE, LINE_START, 'start', 'from'),
      vertexBinding(LINE, LINE_END, 'end', 'to'),
    ]);
    const secondConstraint = dimension(secondId, 'vertical', [
      vertexBinding(LINE, LINE_START, 'start', 'from'),
      vertexBinding(LINE, LINE_END, 'end', 'to'),
    ]);
    const forward = buildSketchV2Dimensions(designOf(
      [line],
      [firstConstraint, secondConstraint],
    ));
    const reverse = buildSketchV2Dimensions(designOf(
      [line],
      [secondConstraint, firstConstraint],
    ));
    expect(JSON.stringify(forward)).toBe(JSON.stringify(reverse));
    expect(forward.map((annotation) => annotation.id)).toEqual([
      `dimension-${firstId}`,
      `dimension-${secondId}`,
    ]);
  });
});

describe('buildSketchV2Dimensions（非法 / 缺失跳过）', () => {
  const LINE = cid(280);
  const LINE_START = cid(281);
  const LINE_END = cid(282);
  const line = lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 10, y: 0 });

  it('binding 身份缺失 → 跳过（不画部分标注）', () => {
    const id = cid(300);
    const design = designOf(
      [line],
      [dimension(id, 'horizontal', [
        vertexBinding(LINE, LINE_START, 'start', 'from'),
        vertexBinding(LINE, LINE_END, 'end', 'to'),
      ])],
    );
    const missingVertexId = cid(999);
    const broken = {
      ...design,
      definition: {
        ...design.definition,
        constraints: design.definition.constraints.map((constraint) => ({
          ...constraint,
          bindings: constraint.bindings.map((binding, index) => (
            index === 1
              ? {
                ...binding,
                ref: { ...binding.ref, vertexId: missingVertexId },
              }
              : binding
          )),
        })),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(broken)).toEqual([]);
  });

  it('vertex nominal 非有限 → 跳过', () => {
    const id = cid(301);
    const design = designOf(
      [line],
      [dimension(id, 'horizontal', [
        vertexBinding(LINE, LINE_START, 'start', 'from'),
        vertexBinding(LINE, LINE_END, 'end', 'to'),
      ])],
    );
    const broken = {
      ...design,
      definition: {
        ...design.definition,
        vertices: design.definition.vertices.map((entry) => (
          entry.id === LINE_END
            ? { ...entry, nominal: { x: Number.NaN, y: entry.nominal.y } }
            : entry
        )),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(broken)).toEqual([]);
  });

  it('circle 半径非正/非有限 → 跳过', () => {
    const CIRCLE = cid(283);
    const id = cid(302);
    const design = designOf(
      [circleEntity(CIRCLE, { x: 0, y: 0 }, 2)],
      [dimension(id, 'diameter', [entityBinding(CIRCLE)])],
    );
    const broken = {
      ...design,
      definition: {
        ...design.definition,
        entities: design.definition.entities.map((entry) => (
          entry.id === CIRCLE && entry.kind === 'circle'
            ? { ...entry, geometry: { ...entry.geometry, radius: Number.NaN } }
            : entry
        )),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(broken)).toEqual([]);
  });

  it('非法平面帧 → 整帧 fail-closed', () => {
    const id = cid(303);
    const design = designOf(
      [line],
      [dimension(id, 'horizontal', [
        vertexBinding(LINE, LINE_START, 'start', 'from'),
        vertexBinding(LINE, LINE_END, 'end', 'to'),
      ])],
      {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 1, y: 0, z: 0 },
        normal: { x: 0, y: 0, z: 1 },
      },
    );
    expect(buildSketchV2Dimensions(design)).toEqual([]);
  });

  it('未知 subfamily / 缺 dimension 对象 → 跳过', () => {
    const id = cid(304);
    const design = designOf(
      [line],
      [dimension(id, 'horizontal', [
        vertexBinding(LINE, LINE_START, 'start', 'from'),
        vertexBinding(LINE, LINE_END, 'end', 'to'),
      ])],
    );
    const unknownSubfamily = {
      ...design,
      definition: {
        ...design.definition,
        constraints: design.definition.constraints.map((constraint) => ({
          ...constraint,
          dimension: { ...constraint.dimension!, subfamily: 'bogus' },
        })),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(unknownSubfamily)).toEqual([]);

    const missingDimension = {
      ...design,
      definition: {
        ...design.definition,
        constraints: design.definition.constraints.map((constraint) => {
          const { dimension: _dimension, ...rest } = constraint;
          return rest;
        }),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(missingDimension)).toEqual([]);
  });

  it('centerline 第三 binding 非 construction line（解析后损坏）→ 跳过', () => {
    const CIRCLE_A = cid(284);
    const CIRCLE_B = cid(285);
    const CENTERLINE = cid(286);
    const CENTERLINE_START = cid(287);
    const CENTERLINE_END = cid(288);
    const circleA = circleEntity(CIRCLE_A, { x: -2, y: 0 }, 1);
    const circleB = circleEntity(CIRCLE_B, { x: 2, y: 0 }, 1);
    const centerline = lineEntity(
      CENTERLINE,
      CENTERLINE_START,
      CENTERLINE_END,
      { x: 0, y: -10 },
      { x: 0, y: 10 },
      { construction: true },
    );
    const id = cid(305);
    const design = designOf(
      [circleA, circleB, centerline],
      [dimension(id, 'centerline', [
        entityBinding(CIRCLE_A, 'entityA'),
        entityBinding(CIRCLE_B, 'entityB'),
        entityBinding(CENTERLINE, 'centerline'),
      ])],
    );
    const broken = {
      ...design,
      definition: {
        ...design.definition,
        entities: design.definition.entities.map((entry) => (
          entry.id === CENTERLINE ? { ...entry, class: 'normal' } : entry
        )),
      },
    } as unknown as SketchDesignV2Read;
    expect(buildSketchV2Dimensions(broken)).toEqual([]);
  });
});

// =============================================================================
// 世界帧变换
// =============================================================================

describe('buildSketchV2Dimensions（严格平面帧 → 世界）', () => {
  it('Front 帧：局部 v → 世界 −z', () => {
    const LINE = cid(320);
    const LINE_START = cid(321);
    const LINE_END = cid(322);
    const id = cid(330);
    const design = designOf(
      [lineEntity(LINE, LINE_START, LINE_END, { x: 0, y: 0 }, { x: 0, y: 6 })],
      [dimension(id, 'vertical', [
        vertexBinding(LINE, LINE_START, 'start', 'from'),
        vertexBinding(LINE, LINE_END, 'end', 'to'),
      ])],
      {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 0, y: 0, z: -1 },
        normal: { x: 0, y: 1, z: 0 },
      },
    );
    const annotations = buildSketchV2Dimensions(design);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id,
      text: '6',
      a: [0, 0, 0],
      b: [0, 0, -6],
    });
  });
});

// =============================================================================
// Phase A：表达式显示（default off）
// =============================================================================

describe('Phase A：v2 尺寸表达式显示（showExpressions）', () => {
  const LINE = cid(210);
  const START = cid(211);
  const END = cid(212);
  const DIM = cid(213);

  function expressionMetadata(
    text: string,
    expectedDimension: Record<string, unknown>,
    defaultUnit: string,
  ): Record<string, unknown> {
    return {
      text,
      parserVersion: 1,
      sourceHash: sourceHashOf(text),
      expectedDimension,
      defaultUnit,
    };
  }

  const horizontalDesign = designOf(
    [lineEntity(LINE, START, END, { x: 0, y: 0 }, { x: 10, y: 0 })],
    [dimension(DIM, 'horizontal', [
      vertexBinding(LINE, START, 'start', 'from'),
      vertexBinding(LINE, END, 'end', 'to'),
    ], {
      expression: expressionMetadata('#len * 2', { length: 1 }, 'mm'),
    })],
  );

  it('缺省（off）逐字不变：无 ƒ 前缀、无表达式气泡', () => {
    const annotations = buildSketchV2Dimensions(horizontalDesign);
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id: DIM,
      text: '10',
      a: [0, 0, 0],
      b: [10, 0, 0],
    });
    expect(annotations[0]?.expressionText).toBeUndefined();
  });

  it('enforce：标签 `ƒ ` + 求值 nominal；表达式气泡 `(text) mm`', () => {
    const annotations = buildSketchV2Dimensions(horizontalDesign, { showExpressions: true });
    expect(annotations).toHaveLength(1);
    expectLinear(annotations[0], {
      id: DIM,
      text: 'ƒ 10',
      a: [0, 0, 0],
      b: [10, 0, 0],
    });
    expect(annotations[0]?.expressionText).toBe('(#len * 2) mm');
  });

  it('angle：`ƒ 45°` + `(text) deg` 气泡（度书写）', () => {
    const LINE_A = cid(220);
    const LINE_A_START = cid(221);
    const LINE_A_END = cid(222);
    const LINE_B = cid(223);
    const LINE_B_START = cid(224);
    const LINE_B_END = cid(225);
    const ANGLE_DIM = cid(226);
    const design = designOf(
      [
        lineEntity(LINE_A, LINE_A_START, LINE_A_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
        lineEntity(LINE_B, LINE_B_START, LINE_B_END, { x: 0, y: 0 }, { x: 10, y: 10 }),
      ],
      [dimension(ANGLE_DIM, 'angle', [
        entityBinding(LINE_A),
        entityBinding(LINE_B),
      ], {
        branch: 'acute',
        expression: expressionMetadata('#ang', { angle: 1 }, 'deg'),
      })],
    );
    const annotations = buildSketchV2Dimensions(design, { showExpressions: true });
    expect(annotations).toHaveLength(1);
    expectAngular(annotations[0], {
      id: ANGLE_DIM,
      text: 'ƒ 45°',
      vertex: [0, 0],
      a: [10, 0],
      b: [10, 10],
    });
    expect(annotations[0]?.expressionText).toBe('(#ang) deg');
  });
});

// =============================================================================
// Phase B（default off）：driven 尺寸显示（solved 输出 / nominal 参考标记）
// =============================================================================

describe('Phase B：driven 尺寸显示（showDrivenReference）', () => {
  const LINE = cid(300);
  const START = cid(301);
  const END = cid(302);
  const DIM = cid(303);
  const CIRCLE = cid(304);
  const CIRCLE_CENTER = cid(305);
  const RADIUS_DIM = cid(306);

  function drivenDesign(driving = false): SketchDesignV2Read {
    return designOf(
      [lineEntity(LINE, START, END, { x: 0, y: 0 }, { x: 10, y: 0 })],
      [dimension(DIM, 'horizontal', [
        vertexBinding(LINE, START, 'start', 'from'),
        vertexBinding(LINE, END, 'end', 'to'),
      ], { driving })],
    );
  }

  function solvedReady(params: {
    readonly entities: readonly Record<string, unknown>[];
    readonly vertices: readonly Record<string, unknown>[];
    readonly sketchRevision?: number;
    readonly designHash?: string;
    readonly solveStatus?: 'solved' | 'failed';
  }): SketchV2OutputReadReady {
    const sketchRevision = params.sketchRevision ?? 5;
    const designHash = params.designHash ?? DESIGN_HASH;
    return {
      kind: 'ready',
      sketchId: SKETCH_ID,
      sketchRevision,
      designHash,
      outputRevision: 1,
      output: {
        scope: {
          documentRef: { documentToken: 'doc-token-1' },
          workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
          versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
          configContext: { mode: 'default' },
        },
        sketchId: SKETCH_ID,
        sketchRevision,
        designHash,
        entities: params.entities,
        vertices: params.vertices,
        curves: [],
        regions: [],
        wires: [],
        diagnostics: [],
        validity: {
          valid: true,
          outputEligible: true,
          solveStatus: params.solveStatus ?? 'solved',
          solvedHash: `sketch-solved-v1:${'a'.repeat(16)}`,
          sketchRevision,
        },
      },
    } as unknown as SketchV2OutputReadReady;
  }

  const solvedLineEntity: Record<string, unknown> = {
    entityId: LINE,
    kind: 'line',
    class: 'normal',
    profileEligible: true,
    geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 12, y: 0 } },
  };
  const solvedLineVertices: readonly Record<string, unknown>[] = [
    { vertexId: START, entityId: LINE, role: 'start', position: { x: 0, y: 0 } },
    { vertexId: END, entityId: LINE, role: 'end', position: { x: 12, y: 0 } },
  ];

  it('off（缺省）：driven 标签逐字不变；即使传入 solvedOutput 也不使用', () => {
    const design = drivenDesign();
    const plain = buildSketchV2Dimensions(design);
    expectLinear(plain[0], { id: DIM, text: '10', a: [0, 0, 0], b: [10, 0, 0] });

    const withOutput = buildSketchV2Dimensions(design, {
      solvedOutput: solvedReady({ entities: [solvedLineEntity], vertices: solvedLineVertices }),
    });
    expectLinear(withOutput[0], { id: DIM, text: '10', a: [0, 0, 0], b: [10, 0, 0] });
  });

  it('enforce 无 solved 输出：显示 design nominal + 参考标记（不冒充 solved）', () => {
    const annotations = buildSketchV2Dimensions(drivenDesign(), { showDrivenReference: true });
    expectLinear(annotations[0], {
      id: DIM,
      text: `10${DRIVEN_DIMENSION_REFERENCE_MARKER}`,
      a: [0, 0, 0],
      b: [10, 0, 0],
    });
    expect(DRIVEN_DIMENSION_REFERENCE_MARKER).toBe(' (ref)');
  });

  it('enforce + 严格 pin 匹配的 solved 输出：显示 solved 值（无参考标记）', () => {
    const annotations = buildSketchV2Dimensions(drivenDesign(), {
      showDrivenReference: true,
      solvedOutput: solvedReady({ entities: [solvedLineEntity], vertices: solvedLineVertices }),
    });
    expectLinear(annotations[0], {
      id: DIM,
      text: '12',
      a: [0, 0, 0],
      b: [12, 0, 0],
    });
  });

  it('pin 不匹配（revision / designHash / solve 状态非 solved）→ 回退 nominal + 标记', () => {
    const design = drivenDesign();
    const mismatchedRevision = solvedReady({
      entities: [solvedLineEntity],
      vertices: solvedLineVertices,
      sketchRevision: 6,
    });
    const mismatchedHash = solvedReady({
      entities: [solvedLineEntity],
      vertices: solvedLineVertices,
      designHash: `sha256:${'b'.repeat(64)}`,
    });
    const unsolved = solvedReady({
      entities: [solvedLineEntity],
      vertices: solvedLineVertices,
      solveStatus: 'failed',
    });

    for (const solvedOutput of [mismatchedRevision, mismatchedHash, unsolved]) {
      const annotations = buildSketchV2Dimensions(design, {
        showDrivenReference: true,
        solvedOutput,
      });
      expectLinear(annotations[0], {
        id: DIM,
        text: `10${DRIVEN_DIMENSION_REFERENCE_MARKER}`,
        a: [0, 0, 0],
        b: [10, 0, 0],
      });
    }
  });

  it('solved 输出缺少该尺寸的绑定实体 → 回退 nominal + 标记（不丢尺寸）', () => {
    const annotations = buildSketchV2Dimensions(drivenDesign(), {
      showDrivenReference: true,
      solvedOutput: solvedReady({ entities: [], vertices: [] }),
    });
    expectLinear(annotations[0], {
      id: DIM,
      text: `10${DRIVEN_DIMENSION_REFERENCE_MARKER}`,
      a: [0, 0, 0],
      b: [10, 0, 0],
    });
  });

  it('driving 尺寸语义不变：即使 enforce 也不加参考标记、不使用 solved 输出', () => {
    const annotations = buildSketchV2Dimensions(drivenDesign(true), {
      showDrivenReference: true,
      solvedOutput: solvedReady({ entities: [solvedLineEntity], vertices: solvedLineVertices }),
    });
    expectLinear(annotations[0], { id: DIM, text: '10', a: [0, 0, 0], b: [10, 0, 0] });
  });

  it('radius driven：solved 输出半径 4 → `R4`（无标记）；无输出 → `R3 (ref)`', () => {
    const design = designOf(
      [circleEntity(CIRCLE, { x: 20, y: 0 }, 3)],
      [dimension(RADIUS_DIM, 'radius', [entityBinding(CIRCLE, 'curve')], { driving: false })],
    );
    const fallback = buildSketchV2Dimensions(design, { showDrivenReference: true });
    expect(fallback[0]?.text).toBe(`R3${DRIVEN_DIMENSION_REFERENCE_MARKER}`);

    const solvedCircle: Record<string, unknown> = {
      entityId: CIRCLE,
      kind: 'circle',
      class: 'normal',
      profileEligible: true,
      geometry: { kind: 'circle', center: { x: 20, y: 0 }, radius: 4 },
    };
    const solved = buildSketchV2Dimensions(design, {
      showDrivenReference: true,
      solvedOutput: solvedReady({ entities: [solvedCircle], vertices: [] }),
    });
    expect(solved[0]?.text).toBe('R4');
  });

  it('纯函数零 RPC：build 不调用 fetch（输出只能由宿主传入）', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const annotations = buildSketchV2Dimensions(drivenDesign(), {
        showDrivenReference: true,
        solvedOutput: solvedReady({ entities: [solvedLineEntity], vertices: solvedLineVertices }),
      });
      expect(annotations).toHaveLength(1);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

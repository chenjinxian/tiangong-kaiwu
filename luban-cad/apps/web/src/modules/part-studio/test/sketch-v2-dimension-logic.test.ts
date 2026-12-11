/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07：尺寸工具 v2 写路径纯逻辑（default off）。
 *
 * 覆盖：
 * - 子族推断/测量/binding：horizontal、vertical、minimumDistance（point/point、
 *   point/line、parallel line/line）、angle（acute/obtuse branch）、diameter
 *   （circle）、radius（arc）、conicRho（ratio）；
 * - 单拾取 + 放置：circle/arc/conic 完成；line 需第二实体；vertex 非法；
 * - 一次 applyV2Edit = 单个 createConstraint dimension；v1 写通道零调用；
 * - 值域：长度/角度/rho 的边界拒绝（零写）；
 * - 身份 stale / 帧不一致 / 写目标切换 / 可用性门（零写）；
 * - 服务端失败原样返回（不伪成功）。
 */

import { describe, expect, it } from 'vitest';
import { sketchPlaneFrameFrom } from '../tools/sketch/sketch-plane.js';
import {
  buildSketchDimensionV2Constraint,
  buildSketchDimensionV2Plan,
  commitSketchDimensionV2,
  inferSketchDimensionV2Completion,
  resolveSketchDimensionV2Availability,
  resolveSketchDimensionV2Dispatch,
  sketchDimensionV2OutcomeMessageKey,
} from '../tools/sketch/sketch-dimension-v2-logic.js';
import type {
  SketchDimensionV2Plan,
  SketchDimensionV2Subfamily,
} from '../tools/sketch/sketch-dimension-v2-logic.js';
import { pickSketchV2DimensionTargetAt } from '../internal/sketch-v2-dimension-pick.js';
import type { SketchV2DimensionPick } from '../internal/sketch-v2-dimension-pick.js';
import {
  ACUTE_LINE,
  ACTIVE_SKETCH_ID,
  ARC,
  ARC_CENTER,
  ARC_END,
  CIRCLE,
  CONIC,
  H2_LINE,
  H_END,
  H_LINE,
  H_START,
  OBTUSE_LINE,
  OTHER_SKETCH_ID,
  POINT1,
  POINT2,
  V_END,
  V_LINE,
  V_START,
  designFixture,
  fakeDimensionSystem,
  plane,
} from './sketch-v2-dimension-fixtures.js';

const design = designFixture();
const PICK_THRESHOLD = 0.1;

function pickAt(x: number, y: number): SketchV2DimensionPick {
  const result = pickSketchV2DimensionTargetAt(design, { x, y }, PICK_THRESHOLD);
  if (!result.ok)
    throw new Error(`fixture pick at (${x},${y}) failed: ${result.code}`);
  return result.pick;
}

function completePlan(
  subfamily: SketchDimensionV2Subfamily,
  picks: readonly SketchV2DimensionPick[],
): SketchDimensionV2Plan {
  const built = buildSketchDimensionV2Plan(design, subfamily, picks);
  if (!built.ok)
    throw new Error(`fixture plan ${subfamily} failed: ${built.reason}`);
  return built.plan;
}

const vertexHStart = (): SketchV2DimensionPick => pickAt(0, 0);
const vertexHEnd = (): SketchV2DimensionPick => pickAt(10, 0);
const vertexVStart = (): SketchV2DimensionPick => pickAt(20, 0);
const vertexVEnd = (): SketchV2DimensionPick => pickAt(20, 10);
const lineH = (): SketchV2DimensionPick => pickAt(5, 0.02);
const lineH2 = (): SketchV2DimensionPick => pickAt(5, 5.02);
const lineAcute = (): SketchV2DimensionPick => pickAt(5, 3);
const lineObtuse = (): SketchV2DimensionPick => pickAt(-3, 5);
const circlePick = (): SketchV2DimensionPick => pickAt(63, 0);
const arcPick = (): SketchV2DimensionPick => pickAt(
  70 + 5 * Math.cos(Math.PI / 4),
  5 * Math.sin(Math.PI / 4),
);
const conicPick = (): SketchV2DimensionPick => pickAt(85, 2.5);

describe('C2-W07：子族推断（design nominal 测量）', () => {
  it('两 vertex → horizontal（同轴）/ vertical（同轴）', () => {
    const horizontal = inferSketchDimensionV2Completion(design, [vertexHStart(), vertexHEnd()], false);
    expect(horizontal.kind).toBe('complete');
    if (horizontal.kind !== 'complete') return;
    expect(horizontal.plan).toMatchObject({
      subfamily: 'horizontal',
      quantityKind: 'length',
      nominalDisplay: 10,
      nominalContract: 10,
    });
    expect(horizontal.plan.bindings).toEqual([
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
    ]);

    const vertical = inferSketchDimensionV2Completion(design, [vertexVStart(), vertexVEnd()], false);
    expect(vertical.kind).toBe('complete');
    if (vertical.kind !== 'complete') return;
    expect(vertical.plan).toMatchObject({ subfamily: 'vertical', nominalDisplay: 10 });
  });

  it('两 vertex 主轴选择：|Δx| ≥ |Δy| → horizontal；否则 vertical', () => {
    const skewed = inferSketchDimensionV2Completion(
      design,
      [vertexHStart(), pickAt(20, 10)],
      false,
    );
    expect(skewed.kind).toBe('complete');
    if (skewed.kind !== 'complete') return;
    expect(skewed.plan.subfamily).toBe('horizontal');
    expect(skewed.plan.nominalDisplay).toBe(20);

    // |Δx|=0 < |Δy|=5（同一 arc 的中心与端点）→ vertical。
    const verticalish = inferSketchDimensionV2Completion(
      design,
      [pickAt(70, 0), pickAt(70, 5)],
      false,
    );
    expect(verticalish.kind).toBe('complete');
    if (verticalish.kind !== 'complete') return;
    expect(verticalish.plan.subfamily).toBe('vertical');
    expect(verticalish.plan.nominalDisplay).toBe(5);
    expect(verticalish.plan.bindings).toEqual([
      { ref: { kind: 'vertex', entityId: ARC, vertexId: ARC_CENTER, role: 'center' }, role: 'from' },
      { ref: { kind: 'vertex', entityId: ARC, vertexId: ARC_END, role: 'end' }, role: 'to' },
    ]);
  });

  it('两个 point 实体 vertex → minimumDistance point/point（entity binding）', () => {
    const inference = inferSketchDimensionV2Completion(
      design,
      [pickAt(0, 20), pickAt(3, 24)],
      false,
    );
    expect(inference.kind).toBe('complete');
    if (inference.kind !== 'complete') return;
    expect(inference.plan).toMatchObject({
      subfamily: 'minimumDistance',
      nominalDisplay: 5,
      minimumDistanceForm: 'two-entities',
    });
    expect(inference.plan.bindings).toEqual([
      { ref: { kind: 'entity', entityId: POINT1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: POINT2 }, role: 'b' },
    ]);
  });

  it('point entity + line → minimumDistance point/line（无限直线垂距）', () => {
    const inference = inferSketchDimensionV2Completion(
      design,
      [pickAt(0, 20), lineH()],
      false,
    );
    expect(inference.kind).toBe('complete');
    if (inference.kind !== 'complete') return;
    expect(inference.plan.nominalDisplay).toBe(20);
    expect(inference.plan.bindings).toEqual([
      { ref: { kind: 'entity', entityId: POINT1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: H_LINE }, role: 'b' },
    ]);
  });

  it('两条平行 line → minimumDistance；非平行 line → angle（acute/obtuse branch）', () => {
    const parallel = inferSketchDimensionV2Completion(design, [lineH(), lineH2()], false);
    expect(parallel.kind).toBe('complete');
    if (parallel.kind !== 'complete') return;
    expect(parallel.plan).toMatchObject({
      subfamily: 'minimumDistance',
      nominalDisplay: 5,
      minimumDistanceForm: 'two-entities',
    });
    expect(parallel.plan.bindings).toEqual([
      { ref: { kind: 'entity', entityId: H_LINE }, role: 'a' },
      { ref: { kind: 'entity', entityId: H2_LINE }, role: 'b' },
    ]);

    const acute = inferSketchDimensionV2Completion(design, [lineH(), lineAcute()], false);
    expect(acute.kind).toBe('complete');
    if (acute.kind !== 'complete') return;
    expect(acute.plan.subfamily).toBe('angle');
    expect(acute.plan.branch).toBe('acute');
    expect(acute.plan.nominalDisplay).toBeCloseTo(45, 9);
    expect(acute.plan.nominalContract).toBeCloseTo(Math.PI / 4, 9);
    expect(acute.plan.bindings).toEqual([
      { ref: { kind: 'entity', entityId: H_LINE }, role: 'a' },
      { ref: { kind: 'entity', entityId: ACUTE_LINE }, role: 'b' },
    ]);

    const obtuse = inferSketchDimensionV2Completion(design, [lineH(), lineObtuse()], false);
    expect(obtuse.kind).toBe('complete');
    if (obtuse.kind !== 'complete') return;
    expect(obtuse.plan.subfamily).toBe('angle');
    expect(obtuse.plan.branch).toBe('obtuse');
    expect(obtuse.plan.nominalDisplay).toBeCloseTo(135, 9);
    expect(obtuse.plan.bindings[1]).toEqual({
      ref: { kind: 'entity', entityId: OBTUSE_LINE },
      role: 'b',
    });
  });

  it('单 circle + 放置 → diameter；单 arc + 放置 → radius；单 conic + 放置 → conicRho', () => {
    const diameter = inferSketchDimensionV2Completion(design, [circlePick()], true);
    expect(diameter.kind).toBe('complete');
    if (diameter.kind !== 'complete') return;
    expect(diameter.plan).toMatchObject({
      subfamily: 'diameter',
      uiKind: 'diameter',
      unitSuffix: 'mm',
      nominalDisplay: 6,
    });
    expect(diameter.plan.bindings).toEqual([
      { ref: { kind: 'entity', entityId: CIRCLE }, role: 'curve' },
    ]);

    const radius = inferSketchDimensionV2Completion(design, [arcPick()], true);
    expect(radius.kind).toBe('complete');
    if (radius.kind !== 'complete') return;
    expect(radius.plan).toMatchObject({
      subfamily: 'radius',
      uiKind: 'radius',
      nominalDisplay: 5,
    });
    expect(radius.plan.bindings).toEqual([
      { ref: { kind: 'entity', entityId: ARC }, role: 'curve' },
    ]);

    const rho = inferSketchDimensionV2Completion(design, [conicPick()], true);
    expect(rho.kind).toBe('complete');
    if (rho.kind !== 'complete') return;
    expect(rho.plan).toMatchObject({
      subfamily: 'conicRho',
      quantityKind: 'ratio',
      unitSuffix: 'ratio',
      nominalDisplay: 0.5,
      nominalContract: 0.5,
    });
    expect(rho.plan.bindings).toEqual([
      { ref: { kind: 'entity', entityId: CONIC }, role: 'rho' },
    ]);
  });

  it('单 line + 放置 → lineNeedsSecondEntity；单 vertex + 放置 → singlePoint', () => {
    const line = inferSketchDimensionV2Completion(design, [lineH()], true);
    expect(line).toEqual({ kind: 'invalid', reason: 'lineNeedsSecondEntity' });
    const point = inferSketchDimensionV2Completion(design, [vertexHStart()], true);
    expect(point).toEqual({ kind: 'invalid', reason: 'singlePoint' });
  });

  it('单拾取未放置 → pending；非法组合/重复拾取 → 稳定 invalid', () => {
    expect(inferSketchDimensionV2Completion(design, [circlePick()], false)).toEqual({ kind: 'pending' });
    expect(inferSketchDimensionV2Completion(design, [circlePick(), lineH()], false)).toEqual({
      kind: 'invalid',
      reason: 'unsupportedPair',
    });
    expect(inferSketchDimensionV2Completion(design, [lineH(), lineH()], false)).toEqual({
      kind: 'invalid',
      reason: 'duplicatePick',
    });
    expect(inferSketchDimensionV2Completion(design, [vertexHStart(), vertexHStart()], false)).toEqual({
      kind: 'invalid',
      reason: 'duplicatePick',
    });
  });

  it('plan 复验：子族与拾取槽形不符 → 稳定 invalid（不构造半合法载荷）', () => {
    expect(buildSketchDimensionV2Plan(design, 'diameter', [arcPick()]).ok).toBe(true);
    expect(buildSketchDimensionV2Plan(design, 'radius', [circlePick()]).ok).toBe(true);
    expect(buildSketchDimensionV2Plan(design, 'conicRho', [circlePick()])).toEqual({
      ok: false,
      reason: 'unsupportedPair',
    });
    expect(buildSketchDimensionV2Plan(design, 'angle', [lineH(), lineH2()])).toEqual({
      ok: false,
      reason: 'unsupportedPair',
    });
    expect(buildSketchDimensionV2Plan(design, 'minimumDistance', [pickAt(0, 0), lineH()])).toEqual({
      ok: false,
      reason: 'unsupportedPair',
    });
  });
});

describe('C2-W07：一次 applyV2Edit 单 createConstraint（无 v1 调用）', () => {
  interface Case {
    readonly label: string;
    readonly subfamily: SketchDimensionV2Subfamily;
    readonly picks: readonly SketchV2DimensionPick[];
    readonly value: number;
    readonly expectedBindings: readonly unknown[];
    readonly expectedDimension: Record<string, unknown>;
  }

  const cases: readonly Case[] = [
    {
      label: 'horizontal',
      subfamily: 'horizontal',
      picks: [vertexHStart(), vertexHEnd()],
      value: 12,
      expectedBindings: [
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
      ],
      expectedDimension: {
        subfamily: 'horizontal',
        driving: true,
        nominal: { value: 12, unit: 'mm', dimension: { length: 1 } },
      },
    },
    {
      label: 'vertical',
      subfamily: 'vertical',
      picks: [vertexVStart(), vertexVEnd()],
      value: 7,
      expectedBindings: [
        { ref: { kind: 'vertex', entityId: V_LINE, vertexId: V_START, role: 'start' }, role: 'from' },
        { ref: { kind: 'vertex', entityId: V_LINE, vertexId: V_END, role: 'end' }, role: 'to' },
      ],
      expectedDimension: {
        subfamily: 'vertical',
        driving: true,
        nominal: { value: 7, unit: 'mm', dimension: { length: 1 } },
      },
    },
    {
      label: 'minimumDistance point/point',
      subfamily: 'minimumDistance',
      picks: [pickAt(0, 20), pickAt(3, 24)],
      value: 6,
      expectedBindings: [
        { ref: { kind: 'entity', entityId: POINT1 }, role: 'a' },
        { ref: { kind: 'entity', entityId: POINT2 }, role: 'b' },
      ],
      expectedDimension: {
        subfamily: 'minimumDistance',
        driving: true,
        minimumDistanceForm: 'two-entities',
        nominal: { value: 6, unit: 'mm', dimension: { length: 1 } },
      },
    },
    {
      label: 'angle acute',
      subfamily: 'angle',
      picks: [lineH(), lineAcute()],
      value: Math.PI / 4,
      expectedBindings: [
        { ref: { kind: 'entity', entityId: H_LINE }, role: 'a' },
        { ref: { kind: 'entity', entityId: ACUTE_LINE }, role: 'b' },
      ],
      expectedDimension: {
        subfamily: 'angle',
        driving: true,
        branch: 'acute',
        nominal: { value: Math.PI / 4, unit: 'rad', dimension: { angle: 1 } },
      },
    },
    {
      label: 'diameter circle',
      subfamily: 'diameter',
      picks: [circlePick()],
      value: 8,
      expectedBindings: [{ ref: { kind: 'entity', entityId: CIRCLE }, role: 'curve' }],
      expectedDimension: {
        subfamily: 'diameter',
        driving: true,
        nominal: { value: 8, unit: 'mm', dimension: { length: 1 } },
      },
    },
    {
      label: 'radius arc',
      subfamily: 'radius',
      picks: [arcPick()],
      value: 4,
      expectedBindings: [{ ref: { kind: 'entity', entityId: ARC }, role: 'curve' }],
      expectedDimension: {
        subfamily: 'radius',
        driving: true,
        nominal: { value: 4, unit: 'mm', dimension: { length: 1 } },
      },
    },
    {
      label: 'conicRho',
      subfamily: 'conicRho',
      picks: [conicPick()],
      value: 0.3,
      expectedBindings: [{ ref: { kind: 'entity', entityId: CONIC }, role: 'rho' }],
      expectedDimension: {
        subfamily: 'conicRho',
        driving: true,
        nominal: { value: 0.3, unit: 'unitless', dimension: {} },
      },
    },
  ];

  for (const testCase of cases) {
    it(`${testCase.label}：单 applyV2Edit + 精确 binding/dimension`, async () => {
      const fake = fakeDimensionSystem();
      const result = await commitSketchDimensionV2({
        system: fake.system as never,
        activeSketchId: ACTIVE_SKETCH_ID,
        subfamily: testCase.subfamily,
        picks: testCase.picks,
        pickedFrame: plane,
        value: testCase.value,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.outcome.ok).toBe(true);
      expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
      expect(fake.applyUpdate).not.toHaveBeenCalled();
      expect(fake.applyConstraintValue).not.toHaveBeenCalled();
      const request = fake.requests[0]!;
      expect(request.ops).toHaveLength(1);
      const op = request.ops[0]!;
      expect(op.kind).toBe('createConstraint');
      if (op.kind !== 'createConstraint')
        return;
      expect(op.constraintKind).toBe('dimension');
      expect(op.bindings).toEqual(testCase.expectedBindings);
      expect(op.dimension).toEqual(testCase.expectedDimension);
    });
  }

  it('angle obtuse：显式写入 obtuse branch + 契约弧度（度→rad 由值弹层完成）', async () => {
    const fake = fakeDimensionSystem();
    const result = await commitSketchDimensionV2({
      system: fake.system as never,
      activeSketchId: ACTIVE_SKETCH_ID,
      subfamily: 'angle',
      picks: [lineH(), lineObtuse()],
      pickedFrame: plane,
      value: (135 * Math.PI) / 180,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.branch).toBe('obtuse');
    const op = fake.requests[0]!.ops[0]!;
    if (op.kind !== 'createConstraint') return;
    expect(op.dimension?.branch).toBe('obtuse');
    expect(op.dimension?.nominal).toEqual({
      value: (135 * Math.PI) / 180,
      unit: 'rad',
      dimension: { angle: 1 },
    });
  });
});

describe('C2-W07：值域与失败零写', () => {
  it('长度/角度非法值 → 稳定失败、零 applyV2Edit', async () => {
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const fake = fakeDimensionSystem();
      const result = await commitSketchDimensionV2({
        system: fake.system as never,
        activeSketchId: ACTIVE_SKETCH_ID,
        subfamily: 'horizontal',
        picks: [vertexHStart(), vertexHEnd()],
        pickedFrame: plane,
        value,
      });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.failure.code).toBe('web-sketch-dimension-v2/invalid-value');
      expect(fake.applyV2Edit).not.toHaveBeenCalled();
    }

    for (const value of [0, Math.PI, Number.NaN, Number.POSITIVE_INFINITY]) {
      const fake = fakeDimensionSystem();
      const result = await commitSketchDimensionV2({
        system: fake.system as never,
        activeSketchId: ACTIVE_SKETCH_ID,
        subfamily: 'angle',
        picks: [lineH(), lineAcute()],
        pickedFrame: plane,
        value,
      });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.failure.code).toBe('web-sketch-dimension-v2/invalid-value');
      expect(fake.applyV2Edit).not.toHaveBeenCalled();
    }
  });

  it('conicRho 0/1/负数/非有限/超界 → ratio-out-of-range 零写；0.3 通过', async () => {
    for (const value of [0, 1, -0.1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const fake = fakeDimensionSystem();
      const result = await commitSketchDimensionV2({
        system: fake.system as never,
        activeSketchId: ACTIVE_SKETCH_ID,
        subfamily: 'conicRho',
        picks: [conicPick()],
        pickedFrame: plane,
        value,
      });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.failure.code).toBe('web-sketch-dimension-v2/ratio-out-of-range');
      expect(fake.applyV2Edit).not.toHaveBeenCalled();
    }

    const built = buildSketchDimensionV2Constraint(
      completePlan('conicRho', [conicPick()]),
      0.3,
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.dimension.nominal).toEqual({ value: 0.3, unit: 'unitless', dimension: {} });
  });

  it('stale vertex 身份 / role 变化 / entity kind 变化 → stale-pick 零写', async () => {
    const missingVertex = {
      ...(vertexHStart() as Extract<SketchV2DimensionPick, { kind: 'vertex' }>),
      vertexId: 'lbid_ffffffffffffffffffffffffffffffff',
    };
    const wrongRole = {
      ...(vertexHStart() as Extract<SketchV2DimensionPick, { kind: 'vertex' }>),
      role: 'end',
    };
    const wrongKind = {
      kind: 'entity' as const,
      slotKind: 'circle' as const,
      entityId: H_LINE,
      entityKind: 'circle' as const,
      distance: 0,
    };
    for (const picks of [
      [missingVertex, vertexHEnd()],
      [wrongRole, vertexHEnd()],
      [wrongKind, lineH()],
    ] as SketchV2DimensionPick[][]) {
      const fake = fakeDimensionSystem();
      const result = await commitSketchDimensionV2({
        system: fake.system as never,
        activeSketchId: ACTIVE_SKETCH_ID,
        subfamily: 'horizontal',
        picks,
        pickedFrame: plane,
        value: 10,
      });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.failure.code).toBe('web-sketch-dimension-v2/stale-pick');
      expect(fake.applyV2Edit).not.toHaveBeenCalled();
    }
  });

  it('拾取帧与当前设计帧不一致 → write-target-changed 零写', async () => {
    const fake = fakeDimensionSystem();
    const shifted = sketchPlaneFrameFrom({
      origin: { x: 1, y: 0, z: 0 },
      xDir: { x: 1, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    });
    const result = await commitSketchDimensionV2({
      system: fake.system as never,
      activeSketchId: ACTIVE_SKETCH_ID,
      subfamily: 'horizontal',
      picks: [vertexHStart(), vertexHEnd()],
      pickedFrame: shifted,
      value: 10,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.code).toBe('web-sketch-dimension-v2/write-target-changed');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('写目标切换 / 设计不可用 / editor 非 enforce / mode off → 稳定失败零写', async () => {
    const cases: readonly {
      readonly options: Parameters<typeof fakeDimensionSystem>[0];
      readonly activeSketchId: string;
      readonly code: string;
    }[] = [
      {
        options: { viewSketchId: OTHER_SKETCH_ID },
        activeSketchId: ACTIVE_SKETCH_ID,
        code: 'web-sketch-dimension-v2/write-target-changed',
      },
      {
        options: { includeDesign: false },
        activeSketchId: ACTIVE_SKETCH_ID,
        code: 'web-sketch-dimension-v2/design-not-active',
      },
      {
        options: { mode: 'off' },
        activeSketchId: ACTIVE_SKETCH_ID,
        code: 'web-sketch-dimension-v2/not-v2',
      },
      {
        options: { editor: 'shadow' },
        activeSketchId: ACTIVE_SKETCH_ID,
        code: 'web-sketch-dimension-v2/editor-not-enforce',
      },
    ];
    for (const testCase of cases) {
      const fake = fakeDimensionSystem(testCase.options);
      const result = await commitSketchDimensionV2({
        system: fake.system as never,
        activeSketchId: testCase.activeSketchId,
        subfamily: 'horizontal',
        picks: [vertexHStart(), vertexHEnd()],
        pickedFrame: plane,
        value: 10,
      });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.failure.code).toBe(testCase.code);
      expect(fake.applyV2Edit).not.toHaveBeenCalled();
    }
  });

  it('服务端失败原样返回（不伪成功、本地零重试）', async () => {
    const fake = fakeDimensionSystem({
      failTimes: 1,
      failure: {
        ok: false,
        code: 'sketch/edit-batch-invalid',
        error: 'over constrained',
        diagnostics: [{ code: 'sketch/over-constrained', message: 'over constrained' }],
      },
    });
    const result = await commitSketchDimensionV2({
      system: fake.system as never,
      activeSketchId: ACTIVE_SKETCH_ID,
      subfamily: 'horizontal',
      picks: [vertexHStart(), vertexHEnd()],
      pickedFrame: plane,
      value: 10,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.ok).toBe(false);
    if (result.outcome.ok) return;
    expect(result.outcome.code).toBe('sketch/edit-batch-invalid');
    expect(sketchDimensionV2OutcomeMessageKey(result.outcome))
      .toBe('partStudio.sketch.dimension.v2.toasts.overConstrained');
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
  });
});

describe('C2-W07：分派门与可用性', () => {
  it('无系统 / mode off / editor 非 enforce / 无 v2 设计 → v1（既有路径）', () => {
    expect(resolveSketchDimensionV2Dispatch(undefined, ACTIVE_SKETCH_ID).kind).toBe('v1');
    expect(resolveSketchDimensionV2Dispatch(
      fakeDimensionSystem({ mode: 'off' }).system as never,
      ACTIVE_SKETCH_ID,
    ).kind).toBe('v1');
    expect(resolveSketchDimensionV2Dispatch(
      fakeDimensionSystem({ editor: 'shadow' }).system as never,
      ACTIVE_SKETCH_ID,
    ).kind).toBe('v1');
    expect(resolveSketchDimensionV2Dispatch(
      fakeDimensionSystem({ includeDesign: false }).system as never,
      ACTIVE_SKETCH_ID,
    ).kind).toBe('v1');
  });

  it('enforce + v2 设计 → v2；写目标不一致 → blocked', () => {
    const plan = resolveSketchDimensionV2Dispatch(
      fakeDimensionSystem().system as never,
      ACTIVE_SKETCH_ID,
    );
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.design.sketchId).toBe(design.sketchId);

    const mismatch = resolveSketchDimensionV2Dispatch(
      fakeDimensionSystem({ viewSketchId: OTHER_SKETCH_ID }).system as never,
      ACTIVE_SKETCH_ID,
    );
    expect(mismatch.kind).toBe('blocked');
    if (mismatch.kind !== 'blocked') return;
    expect(mismatch.failure.code).toBe('web-sketch-dimension-v2/write-target-changed');
  });

  it('可用性守卫：system 缺失/editor/mode/design/写目标/帧', () => {
    expect(resolveSketchDimensionV2Availability(undefined, ACTIVE_SKETCH_ID).ok).toBe(false);
    expect(resolveSketchDimensionV2Availability(
      fakeDimensionSystem({ editor: 'off' }).system as never,
      ACTIVE_SKETCH_ID,
    )).toMatchObject({ ok: false, code: 'web-sketch-dimension-v2/editor-not-enforce' });
    expect(resolveSketchDimensionV2Availability(
      fakeDimensionSystem({ mode: 'off' }).system as never,
      ACTIVE_SKETCH_ID,
    )).toMatchObject({ ok: false, code: 'web-sketch-dimension-v2/not-v2' });
    expect(resolveSketchDimensionV2Availability(
      fakeDimensionSystem({ viewSketchId: OTHER_SKETCH_ID }).system as never,
      ACTIVE_SKETCH_ID,
    )).toMatchObject({ ok: false, code: 'web-sketch-dimension-v2/write-target-changed' });
  });
});

/**
 * K10 v2 SK fitSpline creation tool pure logic（default off；不注册工具）。
 *
 * 覆盖：
 * - 可用性门（v2 mode / editor enforce / 活动设计 / 严格帧）；
 * - 草稿/完整几何校验：不足点、过多点、非有限、相邻重复、closed、单侧
 *   导数、零/非有限导数、奇异系统 fail-closed；
 * - 预览只复用 shared A1 采样（8 samples/span）；
 * - 提交恰好一次 `applyV2Edit` / 单个 createEntity fitSpline（open、natural、
 *   无导数、无 legacy 通道），entityClass 透传。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
  type SketchEditIdMapEntryV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  FIT_SPLINE_MAX_POINTS,
  commitSketchFitSpline,
  resolveSketchFitSplineAvailability,
  sampleFitSplinePreview,
  validateFitSplineDraft,
  validateFitSplineGeometryForCreate,
  type SketchFitSplineWriteSystem,
} from '../tools/sketch/sketch-fit-spline-logic.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';
import {
  cid,
  k10DesignFixture,
  type K10DesignOptions,
} from './sketch-k10-fixtures.js';

const ACTIVE_SKETCH_ID = 'sketch-element-1';
const sid = (seed: number): SketchEditIdMapEntryV2['stableId'] =>
  cid(seed) as unknown as SketchEditIdMapEntryV2['stableId'];

function localPoint(x: number, y: number): SketchPoint2 {
  return { u: x, v: y };
}

function fakeSystem(
  options: K10DesignOptions & {
    readonly includeDesign?: boolean;
    readonly activeSketchId?: string;
    readonly mode?: 'off' | 'shadow' | 'enforce';
    readonly editorMode?: 'off' | 'shadow' | 'enforce';
  } = {},
): {
  system: SketchFitSplineWriteSystem;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
} {
  const fixture = k10DesignFixture(options);
  const idMap: readonly SketchEditIdMapEntryV2[] = [
    { draftKey: 'fit-spline', stableId: sid(70), kind: 'entity' },
  ];
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(fixture.read, { batchId: 'fit-spline-test' });
    input(builder);
    builder.build();
    return {
      ok: true,
      sketchId: fixture.read.sketchId,
      sketchRevision: fixture.read.sketchRevision + 1,
      designHash: `sha256:${'b'.repeat(64)}`,
      journalSeq: fixture.read.journalSeq + 1,
      idMap,
      mergedIdMap: new Map(),
    } satisfies SketchV2EditOutcome;
  });
  const applyUpdate = vi.fn();
  const system = {
    sketchV2Mode: options.mode ?? 'enforce',
    sketchV2EditorMode: options.editorMode ?? 'enforce',
    ...(options.includeDesign === false
      ? {}
      : { v2Design: { design: fixture.read, activeSketchId: options.activeSketchId ?? ACTIVE_SKETCH_ID } }),
    applyV2Edit,
    applyUpdate,
  } as unknown as SketchFitSplineWriteSystem;
  return { system, applyV2Edit, applyUpdate };
}

describe('可用性门', () => {
  it('无系统/无活动草图/v2 off/editor 非 enforce/无设计/非法帧 → 稳定 fail-closed', () => {
    expect(resolveSketchFitSplineAvailability(undefined, ACTIVE_SKETCH_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/system-unavailable',
    });
    const ready = fakeSystem().system;
    expect(resolveSketchFitSplineAvailability(ready, null)).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/design-not-active',
    });
    expect(resolveSketchFitSplineAvailability(fakeSystem({ mode: 'off' }).system, ACTIVE_SKETCH_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/not-v2',
    });
    expect(resolveSketchFitSplineAvailability(fakeSystem({ editorMode: 'shadow' }).system, ACTIVE_SKETCH_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/editor-not-enforce',
    });
    expect(resolveSketchFitSplineAvailability(fakeSystem({ includeDesign: false }).system, ACTIVE_SKETCH_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/design-not-active',
    });
    expect(resolveSketchFitSplineAvailability(fakeSystem({ activeSketchId: 'other' }).system, ACTIVE_SKETCH_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/design-not-active',
    });
    const invalidFrame = fakeSystem({
      frame: {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 0, y: 0, z: 0 },
        yAxis: { x: 0, y: 1, z: 0 },
        normal: { x: 0, y: 0, z: 1 },
      },
    });
    // 非法帧先被设计解析器接受，再由工具门拒绝。
    expect(resolveSketchFitSplineAvailability(invalidFrame.system, ACTIVE_SKETCH_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/invalid-frame',
    });
  });

  it('合法 v2 设计 → ok，且返回严格平面帧', () => {
    const availability = resolveSketchFitSplineAvailability(fakeSystem().system, ACTIVE_SKETCH_ID);
    expect(availability.ok).toBe(true);
    if (!availability.ok) return;
    expect(availability.frame.origin.x).toBe(0);
    expect(availability.frame.toWorld({ u: 3, v: 4 })).toMatchObject({ x: 3, y: 4, z: 0 });
  });
});

describe('草稿校验 / A1 语义', () => {
  it('2 点 natural：ok，无端点导数，closed=false；采样 (N-1)*8+1', () => {
    const result = validateFitSplineDraft({ points: [localPoint(0, 0), localPoint(10, 0)] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      closed: false,
    });
    expect(result.value.sample.points).toHaveLength(1 * FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN + 1);
  });

  it('3 点 natural：ok；采样 17 点且精确过拟合点', () => {
    const result = validateFitSplineDraft({
      points: [localPoint(0, 0), localPoint(4, 1), localPoint(8, 0)],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sample.points).toHaveLength(2 * FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN + 1);
    expect(result.value.sample.points[0]).toEqual({ x: 0, y: 0 });
    expect(result.value.sample.points[8]).toEqual({ x: 4, y: 1 });
    expect(result.value.sample.points[16]).toEqual({ x: 8, y: 0 });
  });

  it('不足 2 点 / 过多点 / 非有限 / 相邻重复 → 稳定失败零写', () => {
    expect(validateFitSplineDraft({ points: [localPoint(0, 0)] })).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/too-few-points',
    });
    const tooMany = Array.from({ length: FIT_SPLINE_MAX_POINTS + 1 }, (_, index) => localPoint(index, 0));
    expect(validateFitSplineDraft({ points: tooMany })).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/too-many-points',
    });
    expect(validateFitSplineDraft({
      points: [localPoint(0, 0), localPoint(Number.NaN, 0)],
    })).toMatchObject({ ok: false, code: 'web-sketch-fit-spline/invalid-point' });
    expect(validateFitSplineDraft({
      points: [localPoint(0, 0), localPoint(0, 0)],
    })).toMatchObject({ ok: false, code: 'web-sketch-fit-spline/duplicate-points' });
  });

  it('closed / 单侧导数 / 零导数 / 非有限导数 → 完整几何校验 fail-closed', () => {
    const base = {
      kind: 'fitSpline' as const,
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
      closed: false,
    };
    expect(validateFitSplineGeometryForCreate({ ...base, closed: true })).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/closed-unsupported',
    });
    expect(validateFitSplineGeometryForCreate({
      ...base,
      startDerivative: { x: 1, y: 0 },
    })).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/one-sided-derivative',
    });
    expect(validateFitSplineGeometryForCreate({
      ...base,
      startDerivative: { x: 0, y: 0 },
      endDerivative: { x: 1, y: 0 },
    })).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/invalid-derivative',
    });
    expect(validateFitSplineGeometryForCreate({
      ...base,
      startDerivative: { x: Number.POSITIVE_INFINITY, y: 0 },
      endDerivative: { x: 1, y: 0 },
    })).toMatchObject({
      ok: false,
      code: 'web-sketch-fit-spline/invalid-derivative',
    });
  });

  it('clamped（双端导数）A1 求值 ok（语义支持，不是工具默认产出）', () => {
    const result = validateFitSplineGeometryForCreate({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
      closed: false,
      startDerivative: { x: 4, y: 0 },
      endDerivative: { x: 4, y: 0 },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.geometry.startDerivative).toEqual({ x: 4, y: 0 });
  });

  it('预览：合法点列返回 shared A1 采样；不足/重复返回 undefined（不画假曲线）', () => {
    expect(sampleFitSplinePreview([localPoint(0, 0), localPoint(8, 0)])).toHaveLength(9);
    expect(sampleFitSplinePreview([localPoint(0, 0)])).toBeUndefined();
    expect(sampleFitSplinePreview([localPoint(0, 0), localPoint(0, 0)])).toBeUndefined();
    expect(sampleFitSplinePreview([localPoint(0, 0), localPoint(Number.NaN, 0)])).toBeUndefined();
  });
});

describe('提交（v2 applyV2Edit 唯一通道）', () => {
  it('合法草稿：恰好一次 applyV2Edit / 单个 createEntity fitSpline；无 legacy 调用', async () => {
    const { system, applyV2Edit, applyUpdate } = fakeSystem();
    const result = await commitSketchFitSpline({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: { points: [localPoint(0, 0), localPoint(4, 1), localPoint(8, 0)] },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.ok).toBe(true);
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(applyUpdate).not.toHaveBeenCalled();

    const fixture = k10DesignFixture();
    const builder = createSketchEditBatch(fixture.read, { batchId: 'assert' });
    const callback = applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void;
    callback(builder);
    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.entityClass).toBe('normal');
    expect(op.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
      closed: false,
    });
  });

  it('construction 模式透传 entityClass=construction', async () => {
    const { system, applyV2Edit } = fakeSystem();
    const result = await commitSketchFitSpline({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: { points: [localPoint(0, 0), localPoint(8, 0)] },
      entityClass: 'construction',
    });
    expect(result.ok).toBe(true);
    const fixture = k10DesignFixture();
    const builder = createSketchEditBatch(fixture.read, { batchId: 'assert-construction' });
    (applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void)(builder);
    const op = builder.build().ops[0]!;
    expect(op.kind === 'createEntity' && op.entityClass).toBe('construction');
  });

  it.each([
    ['不足 2 点', [localPoint(0, 0)]],
    ['相邻重复', [localPoint(0, 0), localPoint(0, 0)]],
    ['非有限点', [localPoint(0, 0), localPoint(Number.NaN, 0)]],
  ] as const)('%s → 零 applyV2Edit / 零 legacy', async (_label, points) => {
    const { system, applyV2Edit, applyUpdate } = fakeSystem();
    const result = await commitSketchFitSpline({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: { points: [...points] },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.zeroWrite).toBe(true);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(applyUpdate).not.toHaveBeenCalled();
  });

  it('可用性失败（editor shadow）→ 零 applyV2Edit', async () => {
    const { system, applyV2Edit } = fakeSystem({ editorMode: 'shadow' });
    const result = await commitSketchFitSpline({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: { points: [localPoint(0, 0), localPoint(8, 0)] },
    });
    expect(result).toMatchObject({ ok: false, code: 'web-sketch-fit-spline/editor-not-enforce' });
    expect(applyV2Edit).not.toHaveBeenCalled();
  });
});

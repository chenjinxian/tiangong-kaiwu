/**
 * K10 v2 SK Normal pure logic（default off；不注册工具；capability 仍 gated）。
 *
 * 覆盖：
 * - 显式共享顶点 / 显式 coincident 两种端点关系；
 * - 缺失/多候选（两个端点都满足）→ fail-closed；
 * - 端点切向：clamped 任意 N、natural 任意 N≥2（N>2 使用 shared A1 解析
 *   端点导数 + 稠密精确权重）；A1 拒绝/权重非法仍 fail-closed（不用
 *   chord/相邻点冒充）；
 * - 拾取槽位（line + fitSpline，同实体/同型拒收）；
 * - 提交恰好一次 createConstraint normal（entity bindings，无 continuity）。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  applyFitSplineA1TangentWeights,
  buildFitSplineA1,
  fitSplineA1EndpointTangent,
  type FitSplineEntityGeometry,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  resolveNormalEndpointRelation,
  resolveNormalPair,
  validateNormalTangentSupport,
  pickNormalTargetAt,
} from '../internal/sketch-v2-normal.js';
import {
  acceptNormalPick,
  commitSketchNormalConstraint,
  normalStagePromptKey,
  normalTargetFromPicks,
  resolveSketchNormalAvailability,
  type NormalPick,
  type SketchNormalWriteSystem,
} from '../tools/sketch/sketch-normal-constraint-logic.js';
import {
  cid,
  k10DesignFixture,
  K10_FIT_SPLINE_ID,
  K10_LINE_ID,
  type K10DesignOptions,
} from './sketch-k10-fixtures.js';

const ACTIVE_SKETCH_ID = 'sketch-element-1';
const sid = (seed: number): SketchEditIdMapEntryV2['stableId'] =>
  cid(seed) as unknown as SketchEditIdMapEntryV2['stableId'];

function fitSplineGeometryOf(read: SketchDesignV2Read): FitSplineEntityGeometry {
  const entity = read.definition.entities.find((candidate) => candidate.id === K10_FIT_SPLINE_ID);
  if (entity === undefined || entity.kind !== 'fitSpline')
    throw new Error('fixture fitSpline entity is missing');
  return entity.geometry;
}

function builtFitSpline(read: SketchDesignV2Read) {
  const built = buildFitSplineA1(fitSplineGeometryOf(read));
  if (!built.ok)
    throw new Error('fixture fitSpline must be A1-valid');
  return built.value;
}

function fakeSystem(
  options: K10DesignOptions & { readonly editorMode?: 'off' | 'shadow' | 'enforce' } = {},
): {
  system: SketchNormalWriteSystem;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
} {
  const fixture = k10DesignFixture(options);
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(fixture.read, { batchId: 'normal-test' });
    input(builder);
    builder.build();
    return {
      ok: true,
      sketchId: fixture.read.sketchId,
      sketchRevision: fixture.read.sketchRevision + 1,
      designHash: `sha256:${'c'.repeat(64)}`,
      journalSeq: fixture.read.journalSeq + 1,
      idMap: [{ draftKey: 'normal', stableId: sid(80), kind: 'constraint' }] as const,
      mergedIdMap: new Map(),
    } satisfies SketchV2EditOutcome;
  });
  const applyUpdate = vi.fn();
  const system = {
    sketchV2Mode: 'enforce',
    sketchV2EditorMode: options.editorMode ?? 'enforce',
    v2Design: { design: fixture.read, activeSketchId: ACTIVE_SKETCH_ID },
    applyV2Edit,
    applyUpdate,
  } as unknown as SketchNormalWriteSystem;
  return { system, applyV2Edit, applyUpdate };
}

describe('端点关系（显式共享顶点 / 显式 coincident）', () => {
  it('共享 start 顶点：source=sharedVertex，端点 start/start', () => {
    const { read } = k10DesignFixture({ sharedStart: true });
    const result = resolveNormalEndpointRelation(read, K10_LINE_ID, K10_FIT_SPLINE_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.relation).toMatchObject({
      lineEndpoint: 'start',
      fitSplineEndpoint: 'start',
      source: 'sharedVertex',
    });
    expect(result.relation.lineVertexId).toBe(result.relation.fitSplineVertexId);
    expect(result.relation.anchor).toEqual({ x: 0, y: 0 });
    expect(result.relation.lineDirection).toEqual({ x: 10, y: 0 });
  });

  it('显式 coincident end：source=coincidence，端点 end/end', () => {
    const { read } = k10DesignFixture({ coincidence: 'end' });
    const result = resolveNormalEndpointRelation(read, K10_LINE_ID, K10_FIT_SPLINE_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.relation).toMatchObject({
      lineEndpoint: 'end',
      fitSplineEndpoint: 'end',
      source: 'coincidence',
    });
    expect(result.relation.lineVertexId).not.toBe(result.relation.fitSplineVertexId);
    expect(result.relation.anchor).toEqual({ x: 8, y: 0 });
  });

  it('无共享/无 coincident → endpoint-relation-missing（坐标重合不算）', () => {
    const { read } = k10DesignFixture();
    expect(resolveNormalEndpointRelation(read, K10_LINE_ID, K10_FIT_SPLINE_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/endpoint-relation-missing',
    });
  });

  it('两个端点都共享 / 两个 coincident → endpoint-relation-ambiguous', () => {
    expect(resolveNormalEndpointRelation(
      k10DesignFixture({ sharedStart: true, sharedEnd: true }).read,
      K10_LINE_ID,
      K10_FIT_SPLINE_ID,
    )).toMatchObject({ ok: false, code: 'web-sketch-normal/endpoint-relation-ambiguous' });
    expect(resolveNormalEndpointRelation(
      k10DesignFixture({ coincidence: 'both' }).read,
      K10_LINE_ID,
      K10_FIT_SPLINE_ID,
    )).toMatchObject({ ok: false, code: 'web-sketch-normal/endpoint-relation-ambiguous' });
  });

  it('未知/非 line 目标 → line-not-found / invalid-fit-spline', () => {
    const { read } = k10DesignFixture({ sharedStart: true });
    expect(resolveNormalEndpointRelation(read, cid(999), K10_FIT_SPLINE_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/line-not-found',
    });
    expect(resolveNormalEndpointRelation(read, K10_LINE_ID, cid(998))).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/invalid-fit-spline',
    });
  });
});

describe('端点切向支持（shared A1 解析导数）', () => {
  it('natural N=2：精确线性组合 P1-P0（不是 chord 冒充）', () => {
    const { read } = k10DesignFixture({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 3 }],
    });
    const result = validateNormalTangentSupport(read, K10_FIT_SPLINE_ID, 'start');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rule).toBe('linearCombination');
    expect(result.value.tangent).toEqual({ x: 8, y: 3 });
  });

  it.each([
    {
      label: 'natural N=3',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
    },
    {
      label: 'natural N=4',
      points: [
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 5, y: -1 },
        { x: 8, y: 0 },
      ],
    },
  ])('$label：解析端点导数 + 稠密精确权重（不是 chord）', ({ points }) => {
    const { read } = k10DesignFixture({ sharedStart: true, fitSplinePoints: points });
    const result = validateNormalTangentSupport(read, K10_FIT_SPLINE_ID, 'start');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.rule).toBe('linearCombination');
    expect(result.value.weights).toHaveLength(points.length);
    expect(result.value.weights?.every((weight) => Number.isFinite(weight))).toBe(true);

    const curve = builtFitSpline(read);
    const analytic = fitSplineA1EndpointTangent(curve, 'start');
    expect(result.value.tangent.x).toBeCloseTo(analytic.x, 10);
    expect(result.value.tangent.y).toBeCloseTo(analytic.y, 10);

    // 精确线性组合 Σw[i]p[i] 与解析导数一致（solver Jacobian 耦合权重）。
    const weighted = applyFitSplineA1TangentWeights(result.value.weights!, points);
    expect(weighted.x).toBeCloseTo(analytic.x, 10);
    expect(weighted.y).toBeCloseTo(analytic.y, 10);

    // 不是首弦方向（chord 冒充回归门）。
    const chord = { x: points[1]!.x - points[0]!.x, y: points[1]!.y - points[0]!.y };
    expect(
      Math.abs(result.value.tangent.x - chord.x) > 1e-9
      || Math.abs(result.value.tangent.y - chord.y) > 1e-9,
    ).toBe(true);
  });

  it('natural N>2 末端点同样支持（end 解析导数/权重）', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      { x: 5, y: -1 },
      { x: 8, y: 0 },
    ];
    const { read } = k10DesignFixture({ sharedStart: true, fitSplinePoints: points });
    const result = validateNormalTangentSupport(read, K10_FIT_SPLINE_ID, 'end');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const curve = builtFitSpline(read);
    const analytic = fitSplineA1EndpointTangent(curve, 'end');
    expect(result.value.tangent.x).toBeCloseTo(analytic.x, 10);
    expect(result.value.tangent.y).toBeCloseTo(analytic.y, 10);
    expect(result.value.weights).toHaveLength(points.length);
  });

  it.each([
    ['closed', { closed: true }],
    ['单侧导数', { startDerivative: { x: 4, y: 2 } }],
    ['零导数', { startDerivative: { x: 0, y: 0 }, endDerivative: { x: 0, y: 0 } }],
    [
      '相邻重复拟合点',
      { fitSplinePoints: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 1 }, { x: 8, y: 0 }] },
    ],
  ] as const)('%s：A1 拒绝 → fit-spline-tangent-unsupported（零写）', (_label, extra) => {
    const { read } = k10DesignFixture({ sharedStart: true, ...extra });
    expect(validateNormalTangentSupport(read, K10_FIT_SPLINE_ID, 'start')).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/fit-spline-tangent-unsupported',
    });
    expect(resolveNormalPair(read, K10_LINE_ID, K10_FIT_SPLINE_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/fit-spline-tangent-unsupported',
    });
  });

  it('clamped N=3：fixed authored 导数精确支持', () => {
    const { read } = k10DesignFixture({
      sharedStart: true,
      startDerivative: { x: 4, y: 2 },
      endDerivative: { x: 4, y: -2 },
    });
    const start = validateNormalTangentSupport(read, K10_FIT_SPLINE_ID, 'start');
    expect(start.ok).toBe(true);
    if (start.ok) {
      expect(start.value.rule).toBe('fixed');
      expect(start.value.tangent).toEqual({ x: 4, y: 2 });
    }
    const end = validateNormalTangentSupport(read, K10_FIT_SPLINE_ID, 'end');
    expect(end.ok).toBe(true);
    if (end.ok) expect(end.value.tangent).toEqual({ x: 4, y: -2 });
  });
});

describe('拾取与槽位', () => {
  it('最近 line / fitSpline 命中（canonical stable ID）', () => {
    const { read } = k10DesignFixture({ sharedStart: true });
    expect(pickNormalTargetAt(read, { x: 5, y: 0.05 })).toEqual({
      entityId: K10_LINE_ID,
      kind: 'line',
    });
    expect(pickNormalTargetAt(read, { x: 4, y: 1.05 })).toEqual({
      entityId: K10_FIT_SPLINE_ID,
      kind: 'fitSpline',
    });
    expect(pickNormalTargetAt(read, { x: 100, y: 100 }, 1)).toBeUndefined();
  });

  it('槽位：line + fitSpline（顺序不限）；重复/同型拒收', () => {
    const line: NormalPick = { entityId: K10_LINE_ID, kind: 'line' };
    const fit: NormalPick = { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' };
    expect(acceptNormalPick([], line)).toEqual({ ok: true, complete: false });
    expect(acceptNormalPick([line], fit)).toEqual({ ok: true, complete: true });
    expect(acceptNormalPick([fit], line)).toEqual({ ok: true, complete: true });
    expect(acceptNormalPick([line], line)).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/pick-duplicate',
    });
    expect(acceptNormalPick([line], { entityId: cid(77), kind: 'line' })).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/pick-wrong-kind',
    });
    expect(normalTargetFromPicks([line, fit])).toEqual({
      lineEntityId: K10_LINE_ID,
      fitSplineEntityId: K10_FIT_SPLINE_ID,
    });
    expect(normalTargetFromPicks([fit, line])).toEqual({
      lineEntityId: K10_LINE_ID,
      fitSplineEntityId: K10_FIT_SPLINE_ID,
    });
    expect(normalStagePromptKey([])).toBe('partStudio.sketch.constraint.prompts.normalFirst');
    expect(normalStagePromptKey([line])).toBe('partStudio.sketch.constraint.prompts.normalSecondFitSpline');
    expect(normalStagePromptKey([fit])).toBe('partStudio.sketch.constraint.prompts.normalSecondLine');
  });
});

describe('组合判定与提交', () => {
  it('resolveNormalPair：共享端点 + natural N=2 通过', () => {
    const { read } = k10DesignFixture({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
    });
    const result = resolveNormalPair(read, K10_LINE_ID, K10_FIT_SPLINE_ID);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.pair.relation.source).toBe('sharedVertex');
      expect(result.pair.tangent.rule).toBe('linearCombination');
    }
  });

  it.each([
    ['无端点关系', {}],
    ['closed fitSpline', { sharedStart: true, closed: true }],
    ['单侧导数', { sharedStart: true, startDerivative: { x: 4, y: 2 } }],
    ['相邻重复拟合点', { sharedStart: true, fitSplinePoints: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 1 }, { x: 8, y: 0 }] }],
    ['端点歧义', { sharedStart: true, sharedEnd: true }],
  ] as const)('%s → 零 applyV2Edit / 零 legacy', async (_label, options) => {
    const { system, applyV2Edit, applyUpdate } = fakeSystem({ ...options });
    const result = await commitSketchNormalConstraint({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      picks: [
        { entityId: K10_LINE_ID, kind: 'line' },
        { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.zeroWrite).toBe(true);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(applyUpdate).not.toHaveBeenCalled();
  });

  it('共享端点 + natural N=2：恰好一次 createConstraint normal（两个 entity binding，无 continuity）', async () => {
    const { system, applyV2Edit, applyUpdate } = fakeSystem({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
    });
    const result = await commitSketchNormalConstraint({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      picks: [
        { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' },
        { entityId: K10_LINE_ID, kind: 'line' },
      ],
    });
    expect(result.ok).toBe(true);
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(applyUpdate).not.toHaveBeenCalled();

    const fixture = k10DesignFixture({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
    });
    const builder = createSketchEditBatch(fixture.read, { batchId: 'assert-normal' });
    (applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void)(builder);
    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createConstraint');
    if (op.kind !== 'createConstraint') return;
    expect(op.constraintKind).toBe('normal');
    expect(op.bindings).toEqual([
      { ref: { kind: 'entity', entityId: K10_LINE_ID }, role: 'target' },
      { ref: { kind: 'entity', entityId: K10_FIT_SPLINE_ID }, role: 'target' },
    ]);
    expect(op.continuity).toBeUndefined();
    expect(op.dimension).toBeUndefined();
  });

  it.each([
    {
      label: 'natural N=3',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
    },
    {
      label: 'natural N=4',
      points: [
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 5, y: -1 },
        { x: 8, y: 0 },
      ],
    },
  ])('共享端点 + $label：通过并提交一次', async ({ points }) => {
    const { system, applyV2Edit, applyUpdate } = fakeSystem({
      sharedStart: true,
      fitSplinePoints: points,
    });
    const result = await commitSketchNormalConstraint({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      picks: [
        { entityId: K10_LINE_ID, kind: 'line' },
        { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.relation.source).toBe('sharedVertex');
      expect(result.relation.fitSplineEndpoint).toBe('start');
    }
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(applyUpdate).not.toHaveBeenCalled();
  });

  it('coincident end + clamped N=3：通过并提交', async () => {
    const { system, applyV2Edit } = fakeSystem({
      coincidence: 'end',
      startDerivative: { x: 4, y: 2 },
      endDerivative: { x: 4, y: -2 },
    });
    const result = await commitSketchNormalConstraint({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      picks: [
        { entityId: K10_LINE_ID, kind: 'line' },
        { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.relation.source).toBe('coincidence');
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
  });

  it('可用性失败（editor shadow/非法帧）→ 零写', async () => {
    const shadow = fakeSystem({ sharedStart: true, editorMode: 'shadow' });
    expect(resolveSketchNormalAvailability(shadow.system, ACTIVE_SKETCH_ID)).toMatchObject({
      ok: false,
      code: 'web-sketch-normal/editor-not-enforce',
    });
    const result = await commitSketchNormalConstraint({
      system: shadow.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      picks: [
        { entityId: K10_LINE_ID, kind: 'line' },
        { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' },
      ],
    });
    expect(result.ok).toBe(false);
    expect(shadow.applyV2Edit).not.toHaveBeenCalled();
  });
});

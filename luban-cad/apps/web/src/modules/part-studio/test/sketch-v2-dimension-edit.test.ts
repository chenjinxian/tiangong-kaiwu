/**
 * C2-W02：v2 尺寸内联编辑纯逻辑（默认 off）。
 *
 * 覆盖：标注 id → canonical constraintId 身份；design nominal → 显示格式
 * （长度 2 位 / 角度 3 位 / rho 4 位，单位 mm/deg/ratio）；值域（长度/角度/
 * rho）；一次 updateConstraintDimension 载荷（nominal + 原 driving）；pin/
 * 连接/设计身份/约束存在性/量纲复验零写；服务端失败可重试；编辑选择与
 * C2-W05 Delete 身份一致；不调用 v1 写通道。
 */
import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  sourceHashOf,
  type PersistedExpression,
  type SketchConstraint,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  buildSketchV2DimensionUpdateNominal,
  commitSketchV2DimensionEdit,
  describeSketchV2DimensionForEdit,
  type SketchV2DimensionEditPin,
} from '../internal/sketch-v2-dimension-edit.js';
import { planSketchV2Delete } from '../internal/sketch-v2-delete-drag.js';
import { sketchV2ConstraintToCanvasSelection } from '../internal/sketch-v2-selection.js';
import {
  ACTIVE_SKETCH_ID,
  ACUTE_LINE,
  CIRCLE,
  CONIC,
  H_END,
  H_LINE,
  H_START,
  designPayload,
  fakeDimensionSystem,
} from './sketch-v2-dimension-fixtures.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const H_CONSTRAINT = cid(300);
const ANGLE_CONSTRAINT = cid(301);
const RHO_CONSTRAINT = cid(302);
const DRIVEN_RADIUS_CONSTRAINT = cid(303);
const MISSING_CONSTRAINT = cid(304);
const CONNECTION_KEY = 'connection-1';

function constraintPayload(
  id: string,
  subfamily: string,
  bindings: readonly unknown[],
  nominal: Record<string, unknown>,
  driving: boolean,
  branch?: string,
): Record<string, unknown> {
  return {
    id,
    kind: 'dimension',
    origin: 'user',
    bindings,
    dimension: {
      subfamily,
      driving,
      nominal,
      ...(branch === undefined ? {} : { branch }),
    },
  };
}

function designWithDimensions(): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as { constraints: unknown[] };
  definition.constraints = [
    constraintPayload(
      H_CONSTRAINT,
      'horizontal',
      [
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
      ],
      { value: 10, unit: 'mm', dimension: { length: 1 } },
      true,
    ),
    constraintPayload(
      ANGLE_CONSTRAINT,
      'angle',
      [
        { ref: { kind: 'entity', entityId: H_LINE }, role: 'a' },
        { ref: { kind: 'entity', entityId: ACUTE_LINE }, role: 'b' },
      ],
      { value: Math.PI / 4, unit: 'rad', dimension: { angle: 1 } },
      true,
      'acute',
    ),
    constraintPayload(
      RHO_CONSTRAINT,
      'conicRho',
      [{ ref: { kind: 'entity', entityId: CONIC }, role: 'rho' }],
      { value: 0.5, unit: 'unitless', dimension: {} },
      true,
    ),
    constraintPayload(
      DRIVEN_RADIUS_CONSTRAINT,
      'radius',
      [{ ref: { kind: 'entity', entityId: CIRCLE }, role: 'curve' }],
      { value: 3, unit: 'mm', dimension: { length: 1 } },
      false,
    ),
  ];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.v2DimensionEditDesign');
  if (parsed.kind !== 'v2')
    throw new Error('inline edit fixture must parse as a v2 design');
  return parsed;
}

const H_EXPRESSION: PersistedExpression = {
  text: '#len * 2',
  parserVersion: 1,
  sourceHash: sourceHashOf('#len * 2'),
  expectedDimension: { length: 1 },
  defaultUnit: 'mm',
};

/** 同一夹具，H 尺寸带持久表达式（driving；strict parser 允许）。 */
function designWithExpression(): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as { constraints: unknown[] };
  const base = constraintPayload(
    H_CONSTRAINT,
    'horizontal',
    [
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
    ],
    { value: 10, unit: 'mm', dimension: { length: 1 } },
    true,
  );
  definition.constraints = [
    {
      ...base,
      dimension: { ...(base.dimension as Record<string, unknown>), expression: H_EXPRESSION },
    },
  ];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.v2DimensionEditExpressionDesign');
  if (parsed.kind !== 'v2')
    throw new Error('expression fixture must parse as a v2 design');
  return parsed;
}

function findConstraint(design: SketchDesignV2Read, id: string): SketchConstraint {
  const constraint = design.definition.constraints.find((candidate) => candidate.id === id);
  if (constraint === undefined)
    throw new Error(`constraint ${id} missing from fixture`);
  return constraint;
}

function pinFor(design: SketchDesignV2Read): SketchV2DimensionEditPin {
  return {
    sketchId: ACTIVE_SKETCH_ID,
    designSketchId: design.sketchId,
    connectionKey: CONNECTION_KEY,
  };
}

function commit(
  design: SketchDesignV2Read,
  fake: ReturnType<typeof fakeDimensionSystem>,
  overrides: Partial<Parameters<typeof commitSketchV2DimensionEdit>[0]> = {},
) {
  return commitSketchV2DimensionEdit({
    system: fake.system as never,
    activeSketchId: ACTIVE_SKETCH_ID,
    currentConnectionKey: CONNECTION_KEY,
    pin: pinFor(design),
    constraintId: H_CONSTRAINT,
    quantityKind: 'length',
    value: 12,
    ...overrides,
  });
}

describe('C2-W02 describeSketchV2DimensionForEdit：nominal → 显示格式', () => {
  const design = designWithDimensions();

  it('horizontal：长度 mm、2 位去尾零；显示值=契约值；driving=true', () => {
    const described = describeSketchV2DimensionForEdit(findConstraint(design, H_CONSTRAINT));
    expect(described.ok).toBe(true);
    if (!described.ok) return;
    expect(described.descriptor).toEqual({
      constraintId: H_CONSTRAINT,
      subfamily: 'horizontal',
      quantityKind: 'length',
      uiKind: 'distance',
      unitSuffix: 'mm',
      driving: true,
      nominalContractValue: 10,
      nominalDisplayValue: 10,
      nominalDisplayText: '10',
    });
  });

  it('angle：契约 rad → 显示 deg（3 位），UI kind=angle（弹层按度输入/弧度提交）', () => {
    const described = describeSketchV2DimensionForEdit(findConstraint(design, ANGLE_CONSTRAINT));
    expect(described.ok).toBe(true);
    if (!described.ok) return;
    expect(described.descriptor.quantityKind).toBe('angle');
    expect(described.descriptor.uiKind).toBe('angle');
    expect(described.descriptor.unitSuffix).toBe('deg');
    expect(described.descriptor.nominalContractValue).toBeCloseTo(Math.PI / 4, 12);
    expect(described.descriptor.nominalDisplayValue).toBeCloseTo(45, 12);
    expect(described.descriptor.nominalDisplayText).toBe('45');
  });

  it('conicRho：无量纲 ratio、4 位去尾零；UI kind=distance + 单位覆盖', () => {
    const rho = 1 / 3;
    const payloadConstraint = {
      ...findConstraint(design, RHO_CONSTRAINT),
      dimension: {
        ...findConstraint(design, RHO_CONSTRAINT).dimension!,
        nominal: { value: rho, unit: 'unitless' as const, dimension: {} },
      },
    } as SketchConstraint;
    const described = describeSketchV2DimensionForEdit(payloadConstraint);
    expect(described.ok).toBe(true);
    if (!described.ok) return;
    expect(described.descriptor.quantityKind).toBe('ratio');
    expect(described.descriptor.uiKind).toBe('distance');
    expect(described.descriptor.unitSuffix).toBe('ratio');
    expect(described.descriptor.nominalDisplayValue).toBe(rho);
    expect(described.descriptor.nominalDisplayText).toBe('0.3333');
  });

  it('driven 尺寸：descriptor 保留 driving=false（首切片不做 driven toggle）', () => {
    const described = describeSketchV2DimensionForEdit(
      findConstraint(design, DRIVEN_RADIUS_CONSTRAINT),
    );
    expect(described.ok).toBe(true);
    if (!described.ok) return;
    expect(described.descriptor.driving).toBe(false);
    expect(described.descriptor.nominalDisplayText).toBe('3');
  });

  it('非 dimension / 非法单位 / 非有限值 → dimension-not-editable（不猜）', () => {
    const nonDimension = {
      id: cid(399),
      kind: 'coincident',
      bindings: [],
      origin: 'user',
    } as unknown as SketchConstraint;
    const nonDimensionResult = describeSketchV2DimensionForEdit(nonDimension);
    expect(nonDimensionResult.ok).toBe(false);
    if (!nonDimensionResult.ok)
      expect(nonDimensionResult.failure.code).toBe('web-sketch-dimension-v2/dimension-not-editable');

    const wrongUnit = {
      ...findConstraint(design, H_CONSTRAINT),
      dimension: {
        ...findConstraint(design, H_CONSTRAINT).dimension!,
        nominal: { value: 10, unit: 'unitless' as const, dimension: {} },
      },
    } as SketchConstraint;
    const wrongUnitResult = describeSketchV2DimensionForEdit(wrongUnit);
    expect(wrongUnitResult.ok).toBe(false);

    const nonFinite = {
      ...findConstraint(design, H_CONSTRAINT),
      dimension: {
        ...findConstraint(design, H_CONSTRAINT).dimension!,
        nominal: { value: Infinity, unit: 'mm' as const, dimension: { length: 1 } },
      },
    } as SketchConstraint;
    expect(describeSketchV2DimensionForEdit(nonFinite).ok).toBe(false);
  });
});

describe('C2-W02 buildSketchV2DimensionUpdateNominal：值域', () => {
  it('length：有限且 >0 → mm Quantity', () => {
    expect(buildSketchV2DimensionUpdateNominal('length', 12.5)).toEqual({
      ok: true,
      nominal: { value: 12.5, unit: 'mm', dimension: { length: 1 } },
    });
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(buildSketchV2DimensionUpdateNominal('length', value).ok).toBe(false);
  });

  it('angle：0<rad<π → rad Quantity', () => {
    const result = buildSketchV2DimensionUpdateNominal('angle', Math.PI / 3);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.nominal.unit).toBe('rad');
      expect(result.nominal.value).toBeCloseTo(Math.PI / 3, 12);
      expect(result.nominal.dimension).toEqual({ angle: 1 });
    }
    for (const value of [0, -1, Math.PI, Number.NaN, Number.POSITIVE_INFINITY])
      expect(buildSketchV2DimensionUpdateNominal('angle', value).ok).toBe(false);
  });

  it('ratio：严格 0<rho<1（0/1/负数/非有限 → ratio-out-of-range）', () => {
    const result = buildSketchV2DimensionUpdateNominal('ratio', 0.3);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.nominal).toEqual({ value: 0.3, unit: 'unitless', dimension: {} });
    for (const value of [0, 1, -0.1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const invalid = buildSketchV2DimensionUpdateNominal('ratio', value);
      expect(invalid.ok).toBe(false);
      if (!invalid.ok)
        expect(invalid.code).toBe('web-sketch-dimension-v2/ratio-out-of-range');
    }
  });
});

describe('C2-W02 commitSketchV2DimensionEdit：一次 updateConstraintDimension', () => {
  const design = designWithDimensions();

  it('长度：一次 applyV2Edit 单 updateConstraintDimension（nominal + 原 driving），不走 v1', async () => {
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake);
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;

    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(fake.requests).toHaveLength(1);
    const request = fake.requests[0]!;
    expect(request.ops).toHaveLength(1);
    expect(request.ops[0]).toMatchObject({
      kind: 'updateConstraintDimension',
      constraintId: H_CONSTRAINT,
      nominal: { value: 12, unit: 'mm', dimension: { length: 1 } },
      driving: true,
    });
    // Phase A off：既有数值载荷不含 expression key（逐字不变）。
    expect(Object.prototype.hasOwnProperty.call(request.ops[0], 'expression')).toBe(false);
    expect(fake.applyUpdate).not.toHaveBeenCalled();
    expect(fake.applyConstraintValue).not.toHaveBeenCalled();
  });

  it('角度：契约 rad 载荷；rho：无 unitless 载荷', async () => {
    const fake = fakeDimensionSystem({ design });
    const angle = await commit(design, fake, {
      constraintId: ANGLE_CONSTRAINT,
      quantityKind: 'angle',
      value: Math.PI / 3,
    });
    expect(angle.ok).toBe(true);
    expect(fake.requests[0]!.ops[0]).toMatchObject({
      constraintId: ANGLE_CONSTRAINT,
      nominal: { unit: 'rad' },
      driving: true,
    });
    const angleOp = fake.requests[0]!.ops[0];
    if (angleOp?.kind === 'updateConstraintDimension')
      expect(angleOp.nominal!.value).toBeCloseTo(Math.PI / 3, 12);

    const rho = await commit(design, fake, {
      constraintId: RHO_CONSTRAINT,
      quantityKind: 'ratio',
      value: 0.3,
    });
    expect(rho.ok).toBe(true);
    expect(fake.requests[1]!.ops[0]).toMatchObject({
      constraintId: RHO_CONSTRAINT,
      nominal: { value: 0.3, unit: 'unitless', dimension: {} },
      driving: true,
    });
  });

  it('driven 尺寸载荷原样保留 driving=false（首切片不切换）', async () => {
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, {
      constraintId: DRIVEN_RADIUS_CONSTRAINT,
      quantityKind: 'length',
      value: 4,
    });
    expect(result.ok).toBe(true);
    expect(fake.requests[0]!.ops[0]).toMatchObject({
      constraintId: DRIVEN_RADIUS_CONSTRAINT,
      nominal: { value: 4, unit: 'mm', dimension: { length: 1 } },
      driving: false,
    });
  });

  it('约束已不存在 → stale-dimension，零 applyV2Edit', async () => {
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, { constraintId: MISSING_CONSTRAINT });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.failure.code).toBe('web-sketch-dimension-v2/stale-dimension');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('量纲与打开时不一致 → stale-dimension，零写', async () => {
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, {
      constraintId: ANGLE_CONSTRAINT,
      quantityKind: 'length',
      value: 12,
    });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.failure.code).toBe('web-sketch-dimension-v2/stale-dimension');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('pin 三路（活动草图/连接/设计 id）任一变化 → write-target-changed，零写', async () => {
    const fake = fakeDimensionSystem({ design });
    const cases = [
      { activeSketchId: 'other-sketch' },
      { currentConnectionKey: 'connection-2' },
      { pin: { ...pinFor(design), sketchId: 'other-sketch' } },
      { pin: { ...pinFor(design), designSketchId: cid(999) } },
    ] as const;
    for (const overrides of cases) {
      const result = await commit(design, fake, overrides);
      expect(result.ok).toBe(false);
      if (!result.ok)
        expect(result.failure.code).toBe('web-sketch-dimension-v2/write-target-changed');
    }
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('可用性门：editor off/shadow、v2 mode off、无设计 → 稳定失败零写', async () => {
    const editorOff = fakeDimensionSystem({ design, editor: 'off' });
    const offResult = await commit(design, editorOff);
    expect(offResult.ok).toBe(false);
    if (!offResult.ok)
      expect(offResult.failure.code).toBe('web-sketch-dimension-v2/editor-not-enforce');
    expect(editorOff.applyV2Edit).not.toHaveBeenCalled();

    const shadow = fakeDimensionSystem({ design, editor: 'shadow' });
    const shadowResult = await commit(design, shadow);
    expect(shadowResult.ok).toBe(false);
    expect(shadow.applyV2Edit).not.toHaveBeenCalled();

    const modeOff = fakeDimensionSystem({ design, mode: 'off' });
    const modeResult = await commit(design, modeOff);
    expect(modeResult.ok).toBe(false);
    if (!modeResult.ok)
      expect(modeResult.failure.code).toBe('web-sketch-dimension-v2/not-v2');
    expect(modeOff.applyV2Edit).not.toHaveBeenCalled();

    const noDesign = fakeDimensionSystem({ design, includeDesign: false });
    const noDesignResult = await commit(design, noDesign);
    expect(noDesignResult.ok).toBe(false);
    if (!noDesignResult.ok)
      expect(noDesignResult.failure.code).toBe('web-sketch-dimension-v2/design-not-active');
    expect(noDesign.applyV2Edit).not.toHaveBeenCalled();
  });

  it('非法值（长度 0 / rho 1）→ 本地拒绝零写', async () => {
    const fake = fakeDimensionSystem({ design });
    const zeroLength = await commit(design, fake, { value: 0 });
    expect(zeroLength.ok).toBe(false);
    const badRho = await commit(design, fake, {
      constraintId: RHO_CONSTRAINT,
      quantityKind: 'ratio',
      value: 1,
    });
    expect(badRho.ok).toBe(false);
    if (!badRho.ok)
      expect(badRho.failure.code).toBe('web-sketch-dimension-v2/ratio-out-of-range');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('服务端失败原样返回（不伪成功），同一值可重试成功', async () => {
    const fake = fakeDimensionSystem({ design, failTimes: 1 });
    const first = await commit(design, fake);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.outcome.ok).toBe(false);
      if (!first.outcome.ok)
        expect(first.outcome.code).toBe('sketch/edit-batch-invalid');
    }
    expect(fake.requests).toHaveLength(1);

    const retry = await commit(design, fake);
    expect(retry.ok).toBe(true);
    if (retry.ok)
      expect(retry.outcome.ok).toBe(true);
    expect(fake.requests).toHaveLength(2);
  });
});

describe('C2-W02：编辑选择与 C2-W05 Delete 身份一致', () => {
  it('sketchV2Constraint 选择条目直接进入 Delete 计划的 constraintIds', () => {
    const design = designWithDimensions();
    const selection = sketchV2ConstraintToCanvasSelection(design.sketchId, H_CONSTRAINT);
    const planned = planSketchV2Delete(design, [selection]);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.constraintIds).toEqual([H_CONSTRAINT]);
    expect(planned.plan.entityIds).toEqual([]);
  });
});

describe('Phase A：v2 尺寸表达式三态提交（default off）', () => {
  const design = designWithExpression();

  it('descriptor 携带既有表达式；无表达式的尺寸不新增 key', () => {
    const described = describeSketchV2DimensionForEdit(findConstraint(design, H_CONSTRAINT));
    expect(described.ok).toBe(true);
    if (!described.ok) return;
    expect(described.descriptor.expression).toEqual(H_EXPRESSION);
    expect(described.descriptor.nominalDisplayText).toBe('10');

    const plain = describeSketchV2DimensionForEdit(
      findConstraint(designWithDimensions(), H_CONSTRAINT),
    );
    expect(plain.ok).toBe(true);
    if (!plain.ok) return;
    expect(Object.prototype.hasOwnProperty.call(plain.descriptor, 'expression')).toBe(false);
  });

  it('设置表达式 → 一次 updateConstraintDimension 携求值 nominal + 原 driving + expression', async () => {
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, { value: 20, expression: H_EXPRESSION });
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    const op = fake.requests[0]!.ops[0]!;
    expect(op).toMatchObject({
      kind: 'updateConstraintDimension',
      constraintId: H_CONSTRAINT,
      nominal: { value: 20, unit: 'mm', dimension: { length: 1 } },
      driving: true,
      expression: H_EXPRESSION,
    });
  });

  it('清除表达式 → 显式 `expression:null`（数值编辑同步生效，nominal 仍为本次值）', async () => {
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, { value: 12, expression: null });
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;
    const op = fake.requests[0]!.ops[0]!;
    expect(op).toMatchObject({
      kind: 'updateConstraintDimension',
      constraintId: H_CONSTRAINT,
      nominal: { value: 12, unit: 'mm', dimension: { length: 1 } },
      driving: true,
      expression: null,
    });
    expect(Object.prototype.hasOwnProperty.call(op, 'expression')).toBe(true);
  });

  it('driven 尺寸 + expression → expression-not-driving，零派发', async () => {
    const drivenDesign = designWithDimensions();
    const fake = fakeDimensionSystem({ design: drivenDesign });
    const result = await commit(drivenDesign, fake, {
      constraintId: DRIVEN_RADIUS_CONSTRAINT,
      quantityKind: 'length',
      value: 4,
      expression: H_EXPRESSION,
    });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.failure.code).toBe('web-sketch-dimension-v2/expression-not-driving');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('driven 尺寸清除表达式（null）是显式有效载荷（不清除不静默保留）', async () => {
    const drivenDesign = designWithDimensions();
    const fake = fakeDimensionSystem({ design: drivenDesign });
    const result = await commit(drivenDesign, fake, {
      constraintId: DRIVEN_RADIUS_CONSTRAINT,
      quantityKind: 'length',
      value: 4,
      expression: null,
    });
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;
    expect(fake.requests[0]!.ops[0]).toMatchObject({
      constraintId: DRIVEN_RADIUS_CONSTRAINT,
      driving: false,
      expression: null,
    });
  });
});

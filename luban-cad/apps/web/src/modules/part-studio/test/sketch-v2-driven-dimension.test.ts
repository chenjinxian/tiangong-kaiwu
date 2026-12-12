/**
 * Phase B（default off）：v2 尺寸 driving ↔ driven 显式切换纯逻辑。
 *
 * 覆盖：flag 缺省/非法=off + 稳定诊断；一次切换 = 一次 applyV2Edit = 单个
 * updateConstraintDimension（无额外 solve/RPC/v1 写）；driving→driven 精确载荷；
 * 有表达式未显式清除 → 稳定拒绝零写；显式 `expression:null` 同批清除；
 * driven→driving 载荷；目标状态未变化/非法表达式参数稳定拒绝；pin/门禁/陈旧
 * 约束零写；服务端失败不伪成功；driven 尺寸编辑路径仍拒绝表达式。
 */
import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  sourceHashOf,
  type PersistedExpression,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  SKETCH_V2_DRIVEN_DIMENSION_INVALID_MODE,
  commitSketchV2DimensionDrivingChange,
  formatSketchV2DrivenDimensionIssue,
  resolveSketchV2DrivenDimensionMode,
  type CommitSketchV2DimensionDrivingChangeInput,
} from '../internal/sketch-v2-driven-dimension.js';
import {
  commitSketchV2DimensionEdit,
  type SketchV2DimensionEditPin,
} from '../internal/sketch-v2-dimension-edit.js';
import {
  ACTIVE_SKETCH_ID,
  CIRCLE,
  H_END,
  H_LINE,
  H_START,
  designPayload,
  fakeDimensionSystem,
} from './sketch-v2-dimension-fixtures.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const H_CONSTRAINT = cid(400);
const H_EXPRESSION_CONSTRAINT = cid(401);
const DRIVEN_CONSTRAINT = cid(402);
const MISSING_CONSTRAINT = cid(403);
const CONNECTION_KEY = 'connection-driven-1';

const H_EXPRESSION: PersistedExpression = {
  text: '#len * 2',
  parserVersion: 1,
  sourceHash: sourceHashOf('#len * 2'),
  expectedDimension: { length: 1 },
  defaultUnit: 'mm',
};

function constraintPayload(
  id: string,
  subfamily: string,
  bindings: readonly unknown[],
  nominal: Record<string, unknown>,
  driving: boolean,
  expression?: PersistedExpression,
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
      ...(expression === undefined ? {} : { expression }),
    },
  };
}

function horizontalBindings(): readonly unknown[] {
  return [
    { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
    { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
  ];
}

function circleBinding(): readonly unknown[] {
  return [{ ref: { kind: 'entity', entityId: CIRCLE }, role: 'curve' }];
}

function designOf(constraints: readonly unknown[], name: string): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as { constraints: unknown[] };
  definition.constraints = [...constraints];
  const parsed = parseSketchDesignReadResultV2(payload, name);
  if (parsed.kind !== 'v2')
    throw new Error('driven dimension fixture must parse as a v2 design');
  return parsed;
}

function designDriving(): SketchDesignV2Read {
  return designOf(
    [constraintPayload(
      H_CONSTRAINT,
      'horizontal',
      horizontalBindings(),
      { value: 10, unit: 'mm', dimension: { length: 1 } },
      true,
    )],
    'test.v2DrivenDimensionDesign',
  );
}

function designDrivingWithExpression(): SketchDesignV2Read {
  return designOf(
    [constraintPayload(
      H_EXPRESSION_CONSTRAINT,
      'horizontal',
      horizontalBindings(),
      { value: 10, unit: 'mm', dimension: { length: 1 } },
      true,
      H_EXPRESSION,
    )],
    'test.v2DrivenDimensionExpressionDesign',
  );
}

function designDriven(): SketchDesignV2Read {
  return designOf(
    [constraintPayload(
      DRIVEN_CONSTRAINT,
      'radius',
      circleBinding(),
      { value: 3, unit: 'mm', dimension: { length: 1 } },
      false,
    )],
    'test.v2DrivenDimensionDrivenDesign',
  );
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
  overrides: Partial<CommitSketchV2DimensionDrivingChangeInput> = {},
) {
  return commitSketchV2DimensionDrivingChange({
    system: fake.system as never,
    activeSketchId: ACTIVE_SKETCH_ID,
    currentConnectionKey: CONNECTION_KEY,
    pin: pinFor(design),
    constraintId: H_CONSTRAINT,
    driving: false,
    ...overrides,
  });
}

describe('Phase B flag：VITE_SKETCH_V2_DRIVEN_DIMENSIONS（产品路由固定 enforce）', () => {
  it('不带参数 → enforce（固定产品路线）；空串/空白 → off（显式测试参数）', () => {
    expect(resolveSketchV2DrivenDimensionMode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2DrivenDimensionMode(undefined)).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2DrivenDimensionMode('')).toEqual({ mode: 'off' });
    expect(resolveSketchV2DrivenDimensionMode('   ')).toEqual({ mode: 'off' });
  });

  it('off/enforce（trim + 大小写不敏感）', () => {
    expect(resolveSketchV2DrivenDimensionMode('off')).toEqual({ mode: 'off' });
    expect(resolveSketchV2DrivenDimensionMode(' ENFORCE ')).toEqual({ mode: 'enforce' });
  });

  it('非法值 → off + 稳定诊断（code @ path），不猜意图', () => {
    const resolution = resolveSketchV2DrivenDimensionMode('auto');
    expect(resolution.mode).toBe('off');
    expect(resolution.issue).toMatchObject({
      code: SKETCH_V2_DRIVEN_DIMENSION_INVALID_MODE,
      path: 'VITE_SKETCH_V2_DRIVEN_DIMENSIONS',
    });
    expect(formatSketchV2DrivenDimensionIssue(resolution.issue!))
      .toBe('web-sketch-driven-dimension/invalid-mode @ VITE_SKETCH_V2_DRIVEN_DIMENSIONS');
  });
});

describe('Phase B：driving → driven', () => {
  it('无表达式：一次 applyV2Edit 单 updateConstraintDimension，载荷只有 driving=false（无 expression/nominal key）', async () => {
    const design = designDriving();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake);
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;

    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]!.ops).toHaveLength(1);
    const op = fake.requests[0]!.ops[0]!;
    expect(op).toMatchObject({
      kind: 'updateConstraintDimension',
      constraintId: H_CONSTRAINT,
      driving: false,
    });
    expect(Object.prototype.hasOwnProperty.call(op, 'expression')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(op, 'nominal')).toBe(false);
    expect(fake.applyUpdate).not.toHaveBeenCalled();
    expect(fake.applyConstraintValue).not.toHaveBeenCalled();
  });

  it('有表达式但未显式清除 → expression-clear-required，零派发零写', async () => {
    const design = designDrivingWithExpression();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, { constraintId: H_EXPRESSION_CONSTRAINT });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.code).toBe('web-sketch-dimension-v2/expression-clear-required');
      expect(result.failure.path).toBe(
        `constraints.${H_EXPRESSION_CONSTRAINT}.dimension.expression`,
      );
      expect(result.failure.zeroWrite).toBe(true);
    }
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('有表达式且显式 expression:null → 同一 op 清除（一次 undo）', async () => {
    const design = designDrivingWithExpression();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, {
      constraintId: H_EXPRESSION_CONSTRAINT,
      expression: null,
    });
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(fake.requests[0]!.ops).toHaveLength(1);
    expect(fake.requests[0]!.ops[0]).toMatchObject({
      kind: 'updateConstraintDimension',
      constraintId: H_EXPRESSION_CONSTRAINT,
      driving: false,
      expression: null,
    });
  });

  it('无表达式时传 expression:null 仍不新增 expression key（精确载荷）', async () => {
    const design = designDriving();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, { expression: null });
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;
    const op = fake.requests[0]!.ops[0]!;
    expect(Object.prototype.hasOwnProperty.call(op, 'expression')).toBe(false);
  });
});

describe('Phase B：driven → driving', () => {
  it('一次 applyV2Edit 单 updateConstraintDimension，载荷 driving=true（无 expression）', async () => {
    const design = designDriven();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, {
      constraintId: DRIVEN_CONSTRAINT,
      driving: true,
    });
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) return;
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(fake.requests[0]!.ops).toHaveLength(1);
    const op = fake.requests[0]!.ops[0]!;
    expect(op).toMatchObject({
      kind: 'updateConstraintDimension',
      constraintId: DRIVEN_CONSTRAINT,
      driving: true,
    });
    expect(Object.prototype.hasOwnProperty.call(op, 'expression')).toBe(false);
  });

  it('driven→driving 携带 expression 参数 → expression-not-applicable，零写', async () => {
    const design = designDriven();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, {
      constraintId: DRIVEN_CONSTRAINT,
      driving: true,
      expression: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.failure.code).toBe('web-sketch-dimension-v2/expression-not-applicable');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });
});

describe('Phase B：稳定拒绝 / 零写', () => {
  it('目标状态与当前相同 → driving-unchanged，零写', async () => {
    const design = designDriving();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, { driving: true });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.code).toBe('web-sketch-dimension-v2/driving-unchanged');
      expect(result.failure.path).toBe(`constraints.${H_CONSTRAINT}.dimension.driving`);
    }
    expect(fake.applyV2Edit).not.toHaveBeenCalled();

    const driven = designDriven();
    const drivenFake = fakeDimensionSystem({ design: driven });
    const noop = await commit(driven, drivenFake, {
      constraintId: DRIVEN_CONSTRAINT,
      driving: false,
    });
    expect(noop.ok).toBe(false);
    expect(drivenFake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('约束已不存在 → stale-dimension，零写', async () => {
    const design = designDriving();
    const fake = fakeDimensionSystem({ design });
    const result = await commit(design, fake, { constraintId: MISSING_CONSTRAINT });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.failure.code).toBe('web-sketch-dimension-v2/stale-dimension');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('pin 三路（活动草图/连接/设计 id）任一变化 → write-target-changed，零写', async () => {
    const design = designDriving();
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
    const design = designDriving();
    interface GateCase {
      readonly editor?: 'off' | 'shadow' | 'enforce';
      readonly mode?: 'off' | 'shadow' | 'enforce';
      readonly includeDesign?: boolean;
      readonly expected: string;
    }
    const cases: readonly GateCase[] = [
      { editor: 'off', expected: 'web-sketch-dimension-v2/editor-not-enforce' },
      { editor: 'shadow', expected: 'web-sketch-dimension-v2/editor-not-enforce' },
      { mode: 'off', expected: 'web-sketch-dimension-v2/not-v2' },
      { includeDesign: false, expected: 'web-sketch-dimension-v2/design-not-active' },
    ];
    for (const options of cases) {
      const fake = fakeDimensionSystem({
        design,
        ...(options.editor === undefined ? {} : { editor: options.editor }),
        ...(options.mode === undefined ? {} : { mode: options.mode }),
        ...(options.includeDesign === undefined ? {} : { includeDesign: options.includeDesign }),
      });
      const result = await commit(design, fake);
      expect(result.ok).toBe(false);
      if (!result.ok)
        expect(result.failure.code).toBe(options.expected);
      expect(fake.applyV2Edit).not.toHaveBeenCalled();
    }
  });

  it('服务端失败原样返回（不伪成功），可重试', async () => {
    const design = designDriving();
    const fake = fakeDimensionSystem({ design, failTimes: 1 });
    const first = await commit(design, fake);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.outcome.ok).toBe(false);
      if (!first.outcome.ok)
        expect(first.outcome.code).toBe('sketch/edit-batch-invalid');
    }
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);

    const retry = await commit(design, fake);
    expect(retry.ok).toBe(true);
    if (retry.ok)
      expect(retry.outcome.ok).toBe(true);
    expect(fake.requests).toHaveLength(2);
  });
});

describe('Phase B：driven 尺寸仍不接受表达式（既有编辑路径）', () => {
  it('commitSketchV2DimensionEdit(driven, expression) → expression-not-driving，零写', async () => {
    const design = designDriven();
    const fake = fakeDimensionSystem({ design });
    const result = await commitSketchV2DimensionEdit({
      system: fake.system as never,
      activeSketchId: ACTIVE_SKETCH_ID,
      currentConnectionKey: CONNECTION_KEY,
      pin: pinFor(design),
      constraintId: DRIVEN_CONSTRAINT,
      quantityKind: 'length',
      value: 4,
      expression: H_EXPRESSION,
    });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.failure.code).toBe('web-sketch-dimension-v2/expression-not-driving');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });
});

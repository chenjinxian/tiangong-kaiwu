/**
 * Phase A（default off）：v2 尺寸表达式 Web 纯逻辑。
 *
 * 覆盖：`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` 解析（缺省/非法=off + 稳定
 * 诊断）；`PersistedExpression` metadata（shared spec 常量 + `sourceHashOf`，
 * 不自造哈希）；shared strict parser/域门预校验（空/超长/语法/未知变量/类型
 * 不符/值域/旧 parserVersion 保留）；表达式气泡；后端表达式失败的稳定
 * code/path/reason 呈现。
 */
import { describe, expect, it } from 'vitest';
import {
  sourceHashOf,
  type PersistedExpression,
  type VariableDto,
} from '@luban-cad/shared';
import {
  evaluateSketchV2DimensionExpressionInput,
  formatSketchV2DimensionExpressionBubble,
  formatSketchV2DimensionExpressionIssue,
  resolveSketchV2DimensionExpressionMode,
  sketchV2DimensionExpressionBackendFailure,
} from '../internal/sketch-v2-dimension-expression.js';
import type { SketchV2EditFailureOutcome } from '../internal/sketch-v2-editor.js';

function variable(
  name: string,
  expression: string,
  type?: VariableDto['type'],
): VariableDto {
  return { id: `var-${name}`, name, expression, ...(type === undefined ? {} : { type }) };
}

describe('Phase A：VITE_SKETCH_V2_DIMENSION_EXPRESSIONS 解析（产品路由固定 enforce）', () => {
  it('不带参数 → enforce（固定产品路线）；空串/off → off；off/enforce 大小写与 trim 归一', () => {
    expect(resolveSketchV2DimensionExpressionMode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2DimensionExpressionMode(undefined)).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2DimensionExpressionMode('')).toEqual({ mode: 'off' });
    expect(resolveSketchV2DimensionExpressionMode('off')).toEqual({ mode: 'off' });
    expect(resolveSketchV2DimensionExpressionMode(' OFF ')).toEqual({ mode: 'off' });
    expect(resolveSketchV2DimensionExpressionMode('enforce')).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2DimensionExpressionMode(' Enforce ')).toEqual({ mode: 'enforce' });
  });

  it('非法值 → off + 稳定 code @ path（不猜意图）', () => {
    const resolution = resolveSketchV2DimensionExpressionMode('shadow');
    expect(resolution.mode).toBe('off');
    expect(resolution.issue?.code).toBe('web-sketch-dimension-expression/invalid-mode');
    expect(resolution.issue?.path).toBe('VITE_SKETCH_V2_DIMENSION_EXPRESSIONS');
    expect(formatSketchV2DimensionExpressionIssue(resolution.issue!))
      .toBe('web-sketch-dimension-expression/invalid-mode @ VITE_SKETCH_V2_DIMENSION_EXPRESSIONS');
  });
});

describe('Phase A：PersistedExpression metadata + shared 预校验', () => {
  it('length：`#len * 2` → 精确 metadata（shared 常量 + sourceHashOf）与 mm 快照', () => {
    const evaluated = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '  #len * 2  ',
      variables: [variable('len', '10', 'length')],
    });
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    expect(evaluated.expression).toEqual({
      text: '#len * 2',
      parserVersion: 1,
      sourceHash: sourceHashOf('#len * 2'),
      expectedDimension: { length: 1 },
      defaultUnit: 'mm',
    });
    expect(evaluated.nominal).toEqual({ value: 20, unit: 'mm', dimension: { length: 1 } });
    expect(evaluated.dependsOn).toEqual(['len']);
  });

  it('angle：变量按度求值 → canonical rad 快照；metadata {angle:1}/deg', () => {
    const evaluated = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'angle',
      text: '#ang',
      variables: [variable('ang', '45', 'angle')],
    });
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    expect(evaluated.expression.expectedDimension).toEqual({ angle: 1 });
    expect(evaluated.expression.defaultUnit).toBe('deg');
    expect(evaluated.nominal.unit).toBe('rad');
    expect(evaluated.nominal.value).toBeCloseTo(Math.PI / 4, 12);
  });

  it('ratio：conicRho 无量纲快照；metadata {}/unitless', () => {
    const evaluated = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'conicRho',
      text: '0.25',
    });
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    expect(evaluated.expression.expectedDimension).toEqual({});
    expect(evaluated.expression.defaultUnit).toBe('unitless');
    expect(evaluated.nominal).toEqual({ value: 0.25, unit: 'unitless', dimension: {} });
  });

  it('编辑既有 parserVersion 2 文本：沿用 2（不静默重解释），sourceHash 重建', () => {
    const evaluated = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '2mm',
      parserVersion: 2,
    });
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    expect(evaluated.expression.parserVersion).toBe(2);
    expect(evaluated.expression.sourceHash).toBe(sourceHashOf('2mm'));
    expect(evaluated.nominal).toEqual({ value: 2, unit: 'mm', dimension: { length: 1 } });
  });

  it('空/超长/语法/未知变量/类型不符/值域 → 稳定 code + path，零值', () => {
    const empty = evaluateSketchV2DimensionExpressionInput({ subfamily: 'horizontal', text: '   ' });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.code).toBe('expression/empty');
      expect(empty.path).toBe('expression.text');
    }

    const tooLong = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '1'.repeat(1025),
    });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.code).toBe('expression/lengthLimit');

    const syntax = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '#len +',
      variables: [variable('len', '10', 'length')],
    });
    expect(syntax.ok).toBe(false);
    if (!syntax.ok) expect(syntax.code).toBe('expression/syntax');

    const unknown = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '#missing',
    });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.code).toBe('expression/unknownVariable');
      expect(unknown.variable).toBe('missing');
      expect(unknown.path).toBe('expression.variables.#missing');
    }

    const typeMismatch = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '#ang',
      variables: [variable('ang', '45', 'angle')],
    });
    expect(typeMismatch.ok).toBe(false);
    if (!typeMismatch.ok) {
      expect(typeMismatch.code).toBe('expression/variableTypeMismatch');
      expect(typeMismatch.variable).toBe('ang');
      expect(typeMismatch.path).toBe('variables.#ang');
    }

    const negative = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '1 - 2',
    });
    expect(negative.ok).toBe(false);
    if (!negative.ok) {
      expect(negative.code).toBe('expression/valueOutOfRange');
      expect(negative.path).toBe('expression.value');
    }

    const ratioOut = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'conicRho',
      text: '1.5',
    });
    expect(ratioOut.ok).toBe(false);
    if (!ratioOut.ok) {
      expect(ratioOut.code).toBe('expression/valueOutOfRange');
      expect(ratioOut.path).toBe('expression.value');
    }
  });

  it('`any` 变量永不被数值化（类型门显式拒绝）', () => {
    const evaluated = evaluateSketchV2DimensionExpressionInput({
      subfamily: 'horizontal',
      text: '#opaque',
      variables: [variable('opaque', '10', 'any')],
    });
    expect(evaluated.ok).toBe(false);
    if (!evaluated.ok) {
      expect(evaluated.code).toBe('expression/variableTypeMismatch');
      expect(evaluated.variable).toBe('opaque');
    }
  });
});

describe('Phase A：表达式气泡与后端失败呈现', () => {
  it('气泡：(text) mm / (text) deg / ratio 无单位；空文本 undefined', () => {
    const expression = (
      text: string,
      expectedDimension: NonNullable<PersistedExpression['expectedDimension']>,
      defaultUnit: NonNullable<PersistedExpression['defaultUnit']>,
    ): PersistedExpression => ({
      text,
      parserVersion: 1,
      expectedDimension,
      defaultUnit,
    });
    expect(formatSketchV2DimensionExpressionBubble(
      'horizontal',
      expression('#len * 2', { length: 1 }, 'mm'),
    )).toBe('(#len * 2) mm');
    expect(formatSketchV2DimensionExpressionBubble(
      'angle',
      expression('#ang', { angle: 1 }, 'deg'),
    )).toBe('(#ang) deg');
    expect(formatSketchV2DimensionExpressionBubble(
      'conicRho',
      expression('0.25', {}, 'unitless'),
    )).toBe('(0.25)');
    expect(formatSketchV2DimensionExpressionBubble(
      'horizontal',
      expression('   ', { length: 1 }, 'mm'),
    )).toBeUndefined();
  });

  it('后端诊断（details.kind + expressionCode）→ `code @ path (reason/expressionCode)`', () => {
    const outcome: SketchV2EditFailureOutcome = {
      ok: false,
      code: 'sketch/edit-batch-invalid',
      error: 'expression stale',
      diagnostics: [
        {
          code: 'sketch/invalid-dimension',
          message: 'expressionStale',
          path: 'sketchEditRequest.ops[0].dimension.expression',
          details: { kind: 'expressionStale', expressionCode: 'unknownVariable' },
        },
      ],
    };
    const failure = sketchV2DimensionExpressionBackendFailure(outcome);
    expect(failure.code).toBe('sketch/invalid-dimension');
    expect(failure.path).toBe('sketchEditRequest.ops[0].dimension.expression');
    expect(failure.reason).toBe('expressionStale');
    expect(failure.expressionCode).toBe('unknownVariable');
    expect(failure.detail)
      .toBe('sketch/invalid-dimension @ sketchEditRequest.ops[0].dimension.expression (expressionStale/unknownVariable)');
  });

  it('优先表达式诊断（兼容 details.reason）；无诊断回落顶层 code/path', () => {
    const outcome: SketchV2EditFailureOutcome = {
      ok: false,
      code: 'sketch/edit-batch-invalid',
      error: 'rejected',
      path: 'applySketchEdit',
      diagnostics: [
        { code: 'sketch/over-constrained', message: 'over' },
        {
          code: 'sketch/invalid-dimension',
          message: 'units',
          path: 'constraints.lbid_x.dimension.expression',
          details: { reason: 'expressionDefaultUnitMismatch', expressionCode: 'dimensionMismatch' },
        },
      ],
    };
    const failure = sketchV2DimensionExpressionBackendFailure(outcome);
    expect(failure.path).toBe('constraints.lbid_x.dimension.expression');
    expect(failure.reason).toBe('expressionDefaultUnitMismatch');
    expect(failure.expressionCode).toBe('dimensionMismatch');

    const bare = sketchV2DimensionExpressionBackendFailure({
      ok: false,
      code: 'sketch/edit-batch-invalid',
      error: 'rejected',
      path: 'sketchEditRequest',
    });
    expect(bare.code).toBe('sketch/edit-batch-invalid');
    expect(bare.path).toBe('sketchEditRequest');
    expect(bare.detail).toBe('sketch/edit-batch-invalid @ sketchEditRequest');
  });
});

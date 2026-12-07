// src/modules/part-studio/test/modeling-field-contract.test.ts
//
// Task B-07b：既有特征数值字段 ↔ shared 建模契约的适配层纯逻辑测试。
// 覆盖 FieldSpec/ParamValue 映射、v1/v2 表达式模式、单位/三角、Any 只读、
// 变量可见性/循环、缺失单位、无 0 兜底与 legacy 结果兼容。
import { describe, expect, it } from 'vitest';
import type { FeatureFormField, ParamEvalResult, VariableDto } from '@luban-cad/shared';
import {
  evaluateFeatureNumberField,
  type FeatureExpressionFieldResult,
} from '../internal/feature-expression-field.js';
import {
  evaluateWithSharedParams,
  fromSharedEvalResult,
  toSharedFieldSpec,
  toSharedParamValue,
  type SharedFieldEvalResult,
} from '../internal/modeling-field-contract.js';

const variable = (
  name: string,
  expression: string,
  type?: VariableDto['type'],
): VariableDto => ({
  id: name,
  name,
  expression,
  ...(type !== undefined ? { type } : {}),
});

function expectSuccess<T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T {
  if (!result.ok)
    throw new Error(`expected success, received ${JSON.stringify(result.error)}`);
  return result.value;
}

function expectFailure<T>(result: { ok: false; error: T } | { ok: true; value: unknown }): T {
  if (result.ok)
    throw new Error('expected failure');
  return result.error;
}

/** 断言 ParamValue 是表达式（收窄）。 */
function expressionOf(value: Awaited<ReturnType<typeof toSharedParamValue>>) {
  const param = expectSuccess(value);
  expect(param.kind).toBe('expression');
  if (param.kind !== 'expression')
    throw new Error('expected expression ParamValue');
  return param;
}

/** 断言 ParamEvalResult 是数值成功（收窄），返回 Quantity。 */
function numericOf(result: ParamEvalResult): { value: number; unit: string; dimension: unknown } {
  const evaluated = expectSuccess(result);
  expect(evaluated.kind).toBe('number');
  if (evaluated.kind !== 'number')
    throw new Error('expected numeric evaluation');
  return evaluated.value;
}

describe('toSharedFieldSpec（既有字段 → shared FieldSpec）', () => {
  it('length/signedLength → length/mm；angle → angle/deg；number → number/unitless', () => {
    const length = expectSuccess(toSharedFieldSpec({ kind: 'length', name: 'depth' }));
    expect(length).toMatchObject({
      name: 'depth',
      inputKind: 'keyboard',
      valueKind: 'length',
      unit: 'mm',
      defaultUnit: 'mm',
      dimension: { length: 1 },
    });

    const signed = expectSuccess(toSharedFieldSpec({ kind: 'signedLength', name: 'offset' }));
    expect(signed).toMatchObject({ valueKind: 'length', unit: 'mm', dimension: { length: 1 } });

    const angle = expectSuccess(toSharedFieldSpec({ kind: 'angleDeg', name: 'draft' }));
    expect(angle).toMatchObject({
      valueKind: 'angle',
      unit: 'deg',
      defaultUnit: 'deg',
      dimension: { angle: 1 },
    });

    const number = expectSuccess(toSharedFieldSpec({ kind: 'number', name: 'count' }));
    expect(number).toMatchObject({
      valueKind: 'number',
      unit: 'unitless',
      defaultUnit: 'unitless',
      dimension: {},
    });
  });

  it('FeatureFormField 元数据：name/label 透传；readOnly → readonlyText', () => {
    const field: FeatureFormField = {
      name: 'depth',
      label: 'Depth',
      kind: 'number',
      readOnly: true,
    };
    const spec = expectSuccess(toSharedFieldSpec({ kind: 'length', field }));
    expect(spec).toMatchObject({
      name: 'depth',
      label: 'Depth',
      inputKind: 'readonlyText',
      valueKind: 'length',
    });

    const mapped = expectSuccess(toSharedFieldSpec({
      kind: 'number',
      field: { name: 'count', label: 'Count', kind: 'number' },
    }));
    expect(mapped).toMatchObject({ name: 'count', label: 'Count', inputKind: 'keyboard' });
  });

  it('非数值 FeatureFormField kind → structured unsupportedType（不猜映射）', () => {
    const error = expectFailure(toSharedFieldSpec({
      kind: 'length',
      field: { name: 'flag', label: 'Flag', kind: 'boolean' },
    }));
    expect(error).toMatchObject({
      code: 'unsupportedType',
      detail: { kind: 'fieldKindIncompatible', fieldKind: 'boolean' },
    });
  });

  it('缺失/非法单位 → 结构化失败（无 silent unitless 回退）', () => {
    const mismatch = expectFailure(toSharedFieldSpec({
      kind: 'length',
      name: 'depth',
      unit: 'deg',
    }));
    expect(mismatch).toMatchObject({ code: 'fieldDimensionMismatch' });

    const unknown = expectFailure(toSharedFieldSpec({
      kind: 'length',
      name: 'depth',
      unit: 'furlong' as never,
    }));
    expect(unknown).toMatchObject({ code: 'unknownUnit' });
  });

  it('缺字段名 → invalidField/missingFieldName；min/max 映射为 Quantity', () => {
    const missing = expectFailure(toSharedFieldSpec({ kind: 'length' }));
    expect(missing).toMatchObject({
      code: 'invalidField',
      detail: { reason: 'missingFieldName' },
    });

    const bounded = expectSuccess(toSharedFieldSpec({
      kind: 'length',
      name: 'depth',
      min: 1,
      max: 10,
    }));
    expect(bounded.min).toEqual({ value: 1, unit: 'mm', dimension: { length: 1 } });
    expect(bounded.max).toEqual({ value: 10, unit: 'mm', dimension: { length: 1 } });
  });
});

describe('toSharedParamValue（既有字段文本 → shared ParamValue）', () => {
  it('纯数字按字段 kind 带默认单位：length mm / angle deg / number unitless', () => {
    expect(expectSuccess(toSharedParamValue({ kind: 'length', text: '10' })))
      .toMatchObject({ kind: 'number', value: 10, unit: 'mm', dimension: { length: 1 } });
    expect(expectSuccess(toSharedParamValue({ kind: 'signedLength', text: '-2.5' })))
      .toMatchObject({ kind: 'number', value: -2.5, unit: 'mm' });
    expect(expectSuccess(toSharedParamValue({ kind: 'angleDeg', text: '30' })))
      .toMatchObject({ kind: 'number', value: 30, unit: 'deg', dimension: { angle: 1 } });
    expect(expectSuccess(toSharedParamValue({ kind: 'number', text: '42' })))
      .toMatchObject({ kind: 'number', value: 42, unit: 'unitless', dimension: {} });
  });

  it('v1 表达式：parserVersion 缺省=1、text 持久原文、派生结果带字段量纲', () => {
    const param = expressionOf(toSharedParamValue({
      kind: 'length',
      text: '  #w * 2  ',
      variables: [variable('w', '5', 'length')],
    }));
    expect(param.expr).toMatchObject({
      text: '#w * 2',
      parserVersion: 1,
      expectedDimension: { length: 1 },
      defaultUnit: 'mm',
    });
    expect(param.result.ok).toBe(true);
    if (param.result.ok) {
      expect(param.result.value).toMatchObject({
        value: 10,
        unit: 'mm',
        dimension: { length: 1 },
      });
    }
  });

  it('v2 表达式：单位感知（2in 保留 in 量纲，不按 mm 重解释）', () => {
    const param = expressionOf(toSharedParamValue({
      kind: 'length',
      text: '2in',
      parserVersion: 2,
    }));
    expect(param.expr).toMatchObject({ parserVersion: 2, expectedDimension: { length: 1 } });
    expect(param.result.ok).toBe(true);
    if (param.result.ok) {
      expect(param.result.value).toMatchObject({
        value: 2,
        unit: 'in',
        dimension: { length: 1 },
      });
    }
  });

  it('v1 不静默重解释单位后缀：2in 在 v1 下是结构化失败（无 value）', () => {
    const param = expressionOf(toSharedParamValue({ kind: 'length', text: '2in' }));
    expect(param.expr.parserVersion).toBe(1);
    expect(param.result.ok).toBe(false);
    if (!param.result.ok) {
      // v1 纯算术不认单位后缀：结构化词法/语法错误，绝不被 v2 重解释。
      expect(['syntax', 'invalidChar']).toContain(param.result.error.code);
      expect('value' in param.result).toBe(false);
    }
  });

  it('v2 三角函数以度：sin(30) = 0.5（无量纲字段）', () => {
    const param = expressionOf(toSharedParamValue({
      kind: 'number',
      text: 'sin(30)',
      parserVersion: 2,
    }));
    expect(param.result.ok).toBe(true);
    if (param.result.ok) {
      expect(param.result.value.value).toBeCloseTo(0.5, 12);
      expect(param.result.value.unit).toBe('unitless');
      expect(param.result.value.dimension).toEqual({});
    }
  });

  it('空文本 → structured empty（不伪造 0/unitless）', () => {
    expect(expectFailure(toSharedParamValue({ kind: 'length', text: '   ' })))
      .toMatchObject({ code: 'empty' });
  });
});

describe('evaluateWithSharedParams（shared 求值）', () => {
  it('纯数字走 evaluateParamValue + 字段边界', () => {
    const result = evaluateWithSharedParams({ kind: 'length', text: '10' });
    const value = numericOf(result);
    expect(value).toMatchObject({ value: 10, unit: 'mm', dimension: { length: 1 } });
  });

  it('v1 纯算术：变量裸数值 + 字段默认单位（#w*2 = 10mm）', () => {
    const result = evaluateWithSharedParams({
      kind: 'length',
      text: '#w * 2',
      variables: [variable('w', '5', 'length')],
    });
    expect(numericOf(result)).toMatchObject({ value: 10, unit: 'mm' });
  });

  it('angleRadFromDeg：#a（90 angle）= 90deg，legacy 投影为契约弧度', () => {
    const variables = [variable('a', '90', 'angle')];
    const result = evaluateWithSharedParams({
      kind: 'angleRadFromDeg',
      text: '#a',
      variables,
    });
    expect(numericOf(result)).toMatchObject({ value: 90, unit: 'deg' });

    const legacy = fromSharedEvalResult('angleRadFromDeg', result, { expression: '#a' });
    expect(legacy.ok).toBe(true);
    if (legacy.ok) {
      expect(legacy.value).toBeCloseTo(Math.PI / 2, 12);
      expect(legacy.expression).toBe('#a');
    }
  });

  it('v2 单位换算：5mm + 1in = 30.4mm（左单位归一）', () => {
    const result = evaluateWithSharedParams({
      kind: 'length',
      text: '#len + 1in',
      parserVersion: 2,
      variables: [variable('len', '5', 'length')],
    });
    const quantity = numericOf(result);
    expect(quantity.unit).toBe('mm');
    expect(quantity.value).toBeCloseTo(30.4, 12);
  });

  it('v1/v2 模式不可互相重解释：% 在 v1 是 syntax，v2 是取模', () => {
    const v1 = evaluateWithSharedParams({ kind: 'number', text: '5 % 2' });
    expect(v1.ok).toBe(false);
    if (!v1.ok)
      // v1 把 `%` 视为非法字符（绝不按 v2 取模执行）。
      expect(['syntax', 'invalidChar']).toContain(v1.error.code);

    const v2 = evaluateWithSharedParams({ kind: 'number', text: '5 % 2', parserVersion: 2 });
    expect(numericOf(v2).value).toBe(1);
  });

  it('v2 反三角返回度：asin(0.5) = 30deg（角度字段）', () => {
    const result = evaluateWithSharedParams({
      kind: 'angleDeg',
      text: 'asin(0.5)',
      parserVersion: 2,
    });
    const quantity = numericOf(result);
    expect(quantity.unit).toBe('deg');
    expect(quantity.value).toBeCloseTo(30, 12);
  });

  it('未知变量 / 循环引用：结构化错误（无 value）', () => {
    const unknown = evaluateWithSharedParams({ kind: 'length', text: '#nope' });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.error.code).toBe('unknownVariable');
      expect(unknown.error.detail).toMatchObject({ kind: 'unknownVariable', name: 'nope' });
      expect('value' in unknown).toBe(false);
    }

    const cycle = evaluateWithSharedParams({
      kind: 'length',
      text: '#a',
      variables: [variable('a', '#b'), variable('b', '#a')],
    });
    expect(cycle.ok).toBe(false);
    if (!cycle.ok) {
      expect(cycle.error.code).toBe('cycle');
      expect(cycle.error.detail).toMatchObject({ kind: 'cycle', chain: ['a', 'b', 'a'] });
    }
  });

  it('变量可见性：historyPosition 截断后未来变量是 unknownVariable', () => {
    const variables = [variable('a', '5', 'length'), variable('b', '10', 'length')];
    const visible = evaluateWithSharedParams({
      kind: 'length',
      text: '#a',
      variables,
      historyPosition: 0,
    });
    expect(numericOf(visible)).toMatchObject({ value: 5, unit: 'mm' });

    const hidden = evaluateWithSharedParams({
      kind: 'length',
      text: '#b',
      variables,
      historyPosition: 0,
    });
    expect(hidden.ok).toBe(false);
    if (!hidden.ok)
      expect(hidden.error.code).toBe('unknownVariable');
  });

  it('可见变量保留既有前向引用语义', () => {
    const result = evaluateWithSharedParams({
      kind: 'number',
      text: '#x',
      variables: [variable('x', '#y + 1', 'number'), variable('y', '2', 'number')],
    });
    expect(numericOf(result).value).toBe(3);
  });

  it('Any 只读：直接引用 → unsupportedType/anyNotNumeric，绝不数值化', () => {
    const direct = evaluateWithSharedParams({
      kind: 'length',
      text: '#x',
      variables: [variable('x', '3', 'any')],
    });
    expect(direct.ok).toBe(false);
    if (!direct.ok) {
      expect(direct.error.code).toBe('unsupportedType');
      expect(direct.error.detail).toMatchObject({
        kind: 'anyNotNumeric',
        variable: 'x',
        type: 'any-readonly',
      });
      expect('value' in direct).toBe(false);
    }
  });

  it('Any 只读：变量依赖链上的 Any 同样拒绝', () => {
    const result = evaluateWithSharedParams({
      kind: 'length',
      text: '#a',
      variables: [
        variable('a', '#x + 1', 'length'),
        variable('x', '3', 'any'),
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('unsupportedType');
      expect(result.error.detail).toMatchObject({
        kind: 'anyNotNumeric',
        variable: 'x',
      });
    }
  });

  it('未被引用的 Any 行不影响数值字段（只读透传、不参与求值）', () => {
    const result = evaluateWithSharedParams({
      kind: 'length',
      text: '#n',
      variables: [
        variable('x', '3', 'any'),
        variable('n', '2', 'number'),
      ],
    });
    expect(numericOf(result)).toMatchObject({ value: 2, unit: 'mm' });
  });

  it('重复变量名 → structured duplicateName', () => {
    const result = evaluateWithSharedParams({
      kind: 'length',
      text: '#x',
      variables: [variable('x', '1'), variable('x', '2')],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('duplicateName');
      expect(result.error.detail).toMatchObject({ kind: 'duplicateName', name: 'x' });
    }
  });

  it('变量类型门：length 拒 angle、angle 拒 length；number 两类都接受', () => {
    const lengthError = expectFailure(evaluateWithSharedParams({
      kind: 'length',
      text: '#ang',
      variables: [variable('ang', '45', 'angle')],
    }));
    expect(lengthError).toMatchObject({
      code: 'unsupportedType',
      detail: { kind: 'variableType', variableName: 'ang', variableType: 'angle' },
    });

    const angleError = expectFailure(evaluateWithSharedParams({
      kind: 'angleDeg',
      text: '#w',
      variables: [variable('w', '5', 'length')],
    }));
    expect(angleError).toMatchObject({
      code: 'unsupportedType',
      detail: { kind: 'variableType', variableName: 'w', variableType: 'length' },
    });

    const sharedNumber = evaluateWithSharedParams({
      kind: 'length',
      text: '#n + 1',
      variables: [variable('n', '2', 'number')],
    });
    expect(numericOf(sharedNumber)).toMatchObject({ value: 3, unit: 'mm' });
  });

  it('未声明 type 按 length（既有口径）；number 变量可用于角度字段', () => {
    const legacyDefault = evaluateWithSharedParams({
      kind: 'length',
      text: '#legacy',
      variables: [variable('legacy', '4')],
    });
    expect(numericOf(legacyDefault)).toMatchObject({ value: 4, unit: 'mm' });

    const angleNumber = evaluateWithSharedParams({
      kind: 'angleDeg',
      text: '#n',
      variables: [variable('n', '2', 'number')],
    });
    expect(numericOf(angleNumber)).toMatchObject({ value: 2, unit: 'deg' });
  });

  it('缺失单位按字段 kind 补齐（length mm / angle deg / number unitless）', () => {
    expect(numericOf(evaluateWithSharedParams({ kind: 'length', text: '5' })).unit).toBe('mm');
    expect(numericOf(evaluateWithSharedParams({ kind: 'angleDeg', text: '5' })).unit).toBe('deg');
    expect(numericOf(evaluateWithSharedParams({ kind: 'number', text: '5' })).unit).toBe('unitless');
  });

  it('单位与 kind 不匹配 → structured fieldDimensionMismatch（不静默换算）', () => {
    const error = expectFailure(evaluateWithSharedParams({
      kind: 'length',
      text: '10',
      unit: 'deg',
    }));
    expect(error).toMatchObject({ code: 'fieldDimensionMismatch' });
  });

  it('显式 revision 透传到 shared 结果', () => {
    const result = evaluateWithSharedParams({
      kind: 'length',
      text: '#w',
      variables: [variable('w', '5', 'length')],
      revision: 'revision-1',
    });
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.revision).toBe('revision-1');
  });
});

describe('fromSharedEvalResult（legacy 兼容投影）', () => {
  it('与既有 evaluateFeatureNumberField 逐值一致（length 表达式）', () => {
    const variables = [variable('w', '5', 'length')];
    const shared = evaluateWithSharedParams({ kind: 'length', text: '#w * 2', variables });
    const legacy = fromSharedEvalResult('length', shared, { expression: '#w * 2' });
    const existing = evaluateFeatureNumberField({ kind: 'length', text: '#w * 2', variables });
    expect(legacy).toEqual(existing);
    expect(legacy).toEqual({ ok: true, value: 10, expression: '#w * 2' });
  });

  it('length 域：0/负数 → invalidValue（合法 0 值不冒充成功字段值）', () => {
    for (const text of ['0', '-1']) {
      const shared = evaluateWithSharedParams({ kind: 'length', text });
      const legacy = fromSharedEvalResult('length', shared);
      expect(legacy).toEqual({ ok: false, error: { code: 'invalidValue' } });
      expect(legacy).toEqual(evaluateFeatureNumberField({ kind: 'length', text }));
    }
  });

  it('signedLength 允许负值；angle validate 收到度并返回 invalidAngle', () => {
    const signed = fromSharedEvalResult(
      'signedLength',
      evaluateWithSharedParams({ kind: 'signedLength', text: '-2' }),
    );
    expect(signed).toEqual({ ok: true, value: -2 });

    const validate = (value: number): boolean => value !== 0 && Math.abs(value) < 89;
    const angle = fromSharedEvalResult(
      'angleDeg',
      evaluateWithSharedParams({ kind: 'angleDeg', text: '90' }),
      { validate },
    );
    expect(angle).toEqual({ ok: false, error: { code: 'invalidAngle' } });
  });

  it('empty / unknownVariable / variableType 保持既有错误码', () => {
    const empty = fromSharedEvalResult(
      'length',
      evaluateWithSharedParams({ kind: 'length', text: '' }),
    );
    expect(empty).toEqual({ ok: false, error: { code: 'empty' } });

    const unknown = fromSharedEvalResult(
      'length',
      evaluateWithSharedParams({ kind: 'length', text: '#nope' }),
      { expression: '#nope' },
    );
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.error).toMatchObject({
        code: 'expression',
        sourceCode: 'unknownVariable',
        detail: { kind: 'unknownVariable', name: 'nope' },
      });
    }

    const typeError = fromSharedEvalResult(
      'length',
      evaluateWithSharedParams({
        kind: 'length',
        text: '#ang',
        variables: [variable('ang', '45', 'angle')],
      }),
    );
    expect(typeError).toEqual({
      ok: false,
      error: { code: 'variableType', variableName: 'ang', variableType: 'angle' },
    });
  });

  it('Any 失败投影为 expression 错误（structured，无 value）', () => {
    const shared = evaluateWithSharedParams({
      kind: 'length',
      text: '#x',
      variables: [variable('x', '3', 'any')],
    });
    const legacy = fromSharedEvalResult('length', shared);
    expect(legacy.ok).toBe(false);
    if (!legacy.ok) {
      expect(legacy.error).toMatchObject({
        code: 'expression',
        detail: { kind: 'anyNotNumeric', variable: 'x' },
      });
      expect('value' in legacy).toBe(false);
    }
  });

  it('量纲不符的 shared 成功值 → 结构化 expression 错误（不吞成 0）', () => {
    const angleResult = evaluateWithSharedParams({ kind: 'angleDeg', text: '10' });
    const legacy = fromSharedEvalResult('length', angleResult);
    expect(legacy.ok).toBe(false);
    if (!legacy.ok) {
      expect(legacy.error).toMatchObject({
        code: 'expression',
        detail: { leftDimension: 'angle', rightDimension: 'length' },
      });
    }
  });

  it('非数值 shared 成功值 → expectedNumeric（不强制数值化）', () => {
    const fabricated: SharedFieldEvalResult = {
      ok: true,
      value: { kind: 'boolean', value: true },
      validity: 'valid',
      dependsOn: [],
      revision: 'r',
    };
    const legacy = fromSharedEvalResult('length', fabricated);
    expect(legacy.ok).toBe(false);
    if (!legacy.ok) {
      expect(legacy.error).toMatchObject({
        code: 'expression',
        detail: { reason: 'expectedNumeric' },
      });
    }
  });

  it('结果类型可赋给既有 FeatureExpressionFieldResult（legacy 兼容）', () => {
    const legacy: FeatureExpressionFieldResult = fromSharedEvalResult(
      'number',
      evaluateWithSharedParams({ kind: 'number', text: '1in / 1in', parserVersion: 2 }),
      { expression: '1in / 1in' },
    );
    expect(legacy).toEqual({ ok: true, value: 1, expression: '1in / 1in' });
  });
});

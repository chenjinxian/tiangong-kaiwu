// src/modules/part-studio/test/feature-expression-field.test.ts
//
// ADR-0020 S4c：特征数值字段表达式纯逻辑（求值/量纲门/显示投影/视口夹紧）。
import { describe, expect, it } from 'vitest';
import type { VariableDto } from '@luban-cad/shared';
import {
  clampExpressionMenuPosition,
  evaluateFeatureNumberField,
  expressionFieldErrorI18nKey,
  expressionFieldExpectedVariableTypes,
  expressionFieldMessage,
  formatExpressionFieldValue,
  numericTextOr,
  readStoredExpression,
  type FeatureExpressionFieldError,
} from '../internal/feature-expression-field.js';

const variable = (
  name: string,
  expression: string,
  type?: VariableDto['type'],
): VariableDto => ({ id: name, name, expression, ...(type !== undefined ? { type } : {}) });

function errorOf(result: ReturnType<typeof evaluateFeatureNumberField>): {
  code: string;
  message?: string;
  variableName?: string;
  variableType?: string;
} {
  if (result.ok) throw new Error('expected error');
  return result.error;
}

/** 已窄化的表达式错误（code='expression'）。 */
type ExpressionFieldError = Extract<FeatureExpressionFieldError, { code: 'expression' }>;

/**
 * 断言失败且 code='expression'（P3-1：无条件断言，避免 guarded 断言空过），
 * 并返回已窄化的表达式错误。
 */
function expressionErrorOf(
  result: ReturnType<typeof evaluateFeatureNumberField>,
): ExpressionFieldError {
  if (result.ok) throw new Error('expected error');
  expect(result.error.code).toBe('expression');
  if (result.error.code !== 'expression') throw new Error('expected expression error');
  return result.error;
}

describe('evaluateFeatureNumberField（S4c 纯逻辑）', () => {
  it('length：纯数字必须 >0；空输入独立错误码', () => {
    expect(evaluateFeatureNumberField({ kind: 'length', text: '10' }))
      .toEqual({ ok: true, value: 10 });
    expect(errorOf(evaluateFeatureNumberField({ kind: 'length', text: '0' })).code)
      .toBe('invalidValue');
    expect(errorOf(evaluateFeatureNumberField({ kind: 'length', text: '-1' })).code)
      .toBe('invalidValue');
    expect(errorOf(evaluateFeatureNumberField({ kind: 'length', text: '   ' })).code)
      .toBe('empty');
  });

  it('signedLength：纯数字允许负/零（抽壳/起始偏移）', () => {
    expect(evaluateFeatureNumberField({ kind: 'signedLength', text: '-2' }))
      .toEqual({ ok: true, value: -2 });
    expect(evaluateFeatureNumberField({ kind: 'signedLength', text: '0' }))
      .toEqual({ ok: true, value: 0 });
    expect(evaluateFeatureNumberField({ kind: 'signedLength', text: '-0.25' }))
      .toEqual({ ok: true, value: -0.25 });
  });

  it('表达式：变量表求值 + 原文；length 求值必须 >0', () => {
    const variables = [variable('w', '5', 'length')];
    expect(evaluateFeatureNumberField({ kind: 'length', text: '#w * 2', variables }))
      .toEqual({ ok: true, value: 10, expression: '#w * 2' });
    expect(errorOf(evaluateFeatureNumberField({ kind: 'length', text: '#w - 10', variables })).code)
      .toBe('invalidValue');
    const signed = evaluateFeatureNumberField({ kind: 'signedLength', text: '0 - #w', variables });
    expect(signed).toEqual({ ok: true, value: -5, expression: '0 - #w' });
  });

  it('变量类型门：length 拒 angle，angle 拒 length（错误码 + 变量名/类型）', () => {
    const angle = [variable('ang', '45', 'angle')];
    const lengthError = errorOf(evaluateFeatureNumberField({ kind: 'length', text: '#ang * 2', variables: angle }));
    expect(lengthError).toMatchObject({ code: 'variableType', variableName: 'ang', variableType: 'angle' });
    expect(lengthError.message).toBeUndefined();

    const length = [variable('w', '5', 'length')];
    const angleError = errorOf(evaluateFeatureNumberField({
      kind: 'angleRadFromDeg', text: '#w / 2', variables: length,
    }));
    expect(angleError).toMatchObject({ code: 'variableType', variableName: 'w', variableType: 'length' });
  });

  it('number 接受；未声明 type 按 length；Any 在长度/角度数值字段稳定拒绝', () => {
    const vars = [variable('n', '2', 'number'), variable('legacy', '4')];
    expect(evaluateFeatureNumberField({ kind: 'length', text: '#n + #legacy', variables: vars }))
      .toMatchObject({ ok: true, value: 6 });
    expect(evaluateFeatureNumberField({ kind: 'angleDeg', text: '#n', variables: vars }))
      .toMatchObject({ ok: true, value: 2 });

    // P1-R1：Any 是 legacy 只读透传，v1 数值字段不得把它数值化（无 0 兜底）。
    const anyVars = [variable('x', '3', 'any')];
    for (const kind of ['length', 'angleDeg', 'signedLength', 'angleRadFromDeg'] as const) {
      const result = evaluateFeatureNumberField({ kind, text: '#x + 1', variables: anyVars });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toMatchObject({
          code: 'variableType',
          variableName: 'x',
          variableType: 'any',
        });
        expect('value' in result).toBe(false);
      }
    }
  });

  it('Any 经变量依赖链进入数值字段同样稳定拒绝（v1 legacy 通道）', () => {
    const vars = [
      variable('anything', '3', 'any'),
      variable('mid', '#anything * 2', 'length'),
      variable('outer', '#mid + 1', 'length'),
    ];
    const direct = evaluateFeatureNumberField({ kind: 'length', text: '#mid', variables: vars });
    expect(direct.ok).toBe(false);
    if (!direct.ok) {
      expect(direct.error).toMatchObject({
        code: 'variableType',
        variableName: 'anything',
        variableType: 'any',
      });
      expect('value' in direct).toBe(false);
    }
    // 字段只引用普通 length 变量，Any 藏在两层依赖链里也必须拒绝。
    const chained = evaluateFeatureNumberField({
      kind: 'length',
      text: '#outer',
      variables: vars,
    });
    expect(chained.ok).toBe(false);
    if (!chained.ok) {
      expect(chained.error).toMatchObject({
        code: 'variableType',
        variableName: 'anything',
        variableType: 'any',
      });
    }
  });

  it('angleDeg：度制、validate 度域（draft 非零 |deg|<89）', () => {
    const validate = (value: number): boolean => value !== 0 && Math.abs(value) < 89;
    expect(evaluateFeatureNumberField({ kind: 'angleDeg', text: '30', validate }))
      .toEqual({ ok: true, value: 30 });
    expect(errorOf(evaluateFeatureNumberField({ kind: 'angleDeg', text: '90', validate })).code)
      .toBe('invalidAngle');
    expect(errorOf(evaluateFeatureNumberField({ kind: 'angleDeg', text: '0', validate })).code)
      .toBe('invalidAngle');
    expect(evaluateFeatureNumberField({
      kind: 'angleDeg', text: '#deg / 2', variables: [variable('deg', '45', 'angle')], validate,
    })).toEqual({ ok: true, value: 22.5, expression: '#deg / 2' });
  });

  it('angleRadFromDeg：求值度 → 契约弧度（validate 仍按度域）', () => {
    const validate = (value: number): boolean => value > 0 && value <= 360;
    const numeric = evaluateFeatureNumberField({ kind: 'angleRadFromDeg', text: '180', validate });
    expect(numeric.ok).toBe(true);
    if (numeric.ok) expect(numeric.value).toBeCloseTo(Math.PI, 12);
    const expressed = evaluateFeatureNumberField({
      kind: 'angleRadFromDeg', text: '#a', variables: [variable('a', '90', 'angle')], validate,
    });
    expect(expressed.ok).toBe(true);
    if (expressed.ok) {
      expect(expressed.value).toBeCloseTo(Math.PI / 2, 12);
      expect(expressed.expression).toBe('#a');
    }
    expect(errorOf(evaluateFeatureNumberField({ kind: 'angleRadFromDeg', text: '361', validate })).code)
      .toBe('invalidAngle');
  });

  it('shared 求值错误：保留 message + 结构化 detail/归因字段（S5 additive）', () => {
    const unknown = expressionErrorOf(evaluateFeatureNumberField({ kind: 'length', text: '#nope' }));
    expect(unknown.message).toContain('未知变量');
    expect(unknown).toMatchObject({
      code: 'expression',
      position: 0,
      detail: { kind: 'unknownVariable', name: 'nope' },
    });
    const tableError = expressionErrorOf(evaluateFeatureNumberField({
      kind: 'length',
      text: '#a',
      variables: [variable('a', '#b'), variable('b', '#a')],
    }));
    expect(tableError.message).toBeTruthy();
    expect(tableError.detail).toEqual({ kind: 'cycle', chain: ['a', 'b', 'a'] });
  });

  it('表级归因错误搬运 attributedVariable/referenceChain（depth 字段自身表达式语法错）', () => {
    const error = expressionErrorOf(evaluateFeatureNumberField({
      kind: 'length',
      text: '#bad * 2',
      variables: [variable('bad', '1 +')],
    }));
    expect(error).toMatchObject({
      position: 3,
      detail: { kind: 'unexpectedEnd' },
      attributedVariable: 'bad',
      referenceChain: ['bad'],
    });
  });

  it('错误码 → i18n key；variableType 不拼中文（message 缺省）', () => {
    expect(expressionFieldErrorI18nKey({ code: 'variableType', variableName: 'x', variableType: 'angle' }))
      .toBe('partStudio.featureDialog.expressionVariableType');
    expect(expressionFieldErrorI18nKey({ code: 'empty' }))
      .toBe('partStudio.featureDialog.expressionInvalidValue');
    expect(expressionFieldErrorI18nKey({ code: 'invalidAngle' }))
      .toBe('partStudio.featureDialog.expressionInvalidAngle');
    expect(expressionFieldErrorI18nKey({ code: 'expression', message: 'x' })).toBeUndefined();
    expect(expressionFieldExpectedVariableTypes('length')).toBe('length/number');
    expect(expressionFieldExpectedVariableTypes('angleDeg')).toBe('angle/number');
  });

  it('expressionFieldMessage：variableType 用 i18n 模板插值；expression 走结构化本地化', () => {
    const t = (key: string, options?: Record<string, unknown>): string =>
      `${key}:${String(options?.name ?? '')}:${String(options?.type ?? '')}:${String(options?.field ?? '')}:${String(options?.expected ?? '')}`;
    expect(expressionFieldMessage(
      { code: 'variableType', variableName: 'ang', variableType: 'angle' },
      'length',
      t,
      { variableTypeField: '深度字段' },
    )).toBe('partStudio.featureDialog.expressionVariableType:ang:angle:深度字段:length/number');
    expect(expressionFieldMessage({ code: 'variablesLoading' }, 'length', t))
      .toBe('partStudio.featureDialog.expressionVariablesLoading::::');

    // ADR-0020 S5：expression 错误按 detail 映射本地化 key（不回落 shared 中文 message）。
    const calls: { key: string; options?: Record<string, unknown> }[] = [];
    const localized = (key: string, options?: Record<string, unknown>): string => {
      calls.push({ key, ...(options !== undefined ? { options } : {}) });
      return key;
    };
    expect(expressionFieldMessage({
      code: 'expression',
      message: '未知变量: #x',
      detail: { kind: 'unknownVariable', name: 'x' },
    }, 'length', localized)).toBe('partStudio.expression.errors.unknownVariable');
    expect(calls).toEqual([
      { key: 'partStudio.expression.errors.unknownVariable', options: { name: 'x' } },
    ]);

    // 无 detail → 本地化通用文案（中文 shared message 被丢弃）。
    calls.length = 0;
    expect(expressionFieldMessage({ code: 'expression', message: '未知变量: #x' }, 'length', localized))
      .toBe('partStudio.expression.errors.expressionInvalidGeneric');
    expect(calls).toEqual([
      { key: 'partStudio.expression.errors.expressionInvalidGeneric' },
    ]);

    // 表级归因：inVariable 前缀 + 原因 + 引用链。
    calls.length = 0;
    expect(expressionFieldMessage({
      code: 'expression',
      message: '变量 "bad": 表达式意外结束（缺少操作数）（引用链：a → bad）',
      detail: { kind: 'unexpectedEnd' },
      attributedVariable: 'bad',
      referenceChain: ['a', 'bad'],
    }, 'length', localized)).toBe(
      // mock 返回 key 本身：inVariable 的返回值不再内嵌 reason（reason 走 options）。
      'partStudio.expression.errors.inVariable'
      + 'partStudio.expression.errors.chain',
    );
    expect(calls).toEqual([
      // 实参先于 inVariable 调用求值（reason 模板先产出）。
      { key: 'partStudio.expression.errors.unexpectedEnd' },
      {
        key: 'partStudio.expression.errors.inVariable',
        options: { name: 'bad', reason: 'partStudio.expression.errors.unexpectedEnd' },
      },
      { key: 'partStudio.expression.errors.chain', options: { chain: 'a → bad' } },
    ]);
  });

  it('formatExpressionFieldValue：长度 4 位小数去尾零、角度显示 deg、-0 归一', () => {
    expect(formatExpressionFieldValue('length', 12.345678)).toBe('12.3457');
    expect(formatExpressionFieldValue('signedLength', -2)).toBe('-2');
    expect(formatExpressionFieldValue('length', 10)).toBe('10');
    expect(formatExpressionFieldValue('length', -0.00001)).toBe('0');
    expect(formatExpressionFieldValue('angleDeg', 45.123456)).toBe('45.1235');
    expect(formatExpressionFieldValue('angleRadFromDeg', Math.PI / 2)).toBe('90');
    expect(formatExpressionFieldValue('length', Number.NaN)).toBe('');
  });

  it('numericTextOr：表达式草稿不适用清除时归位为可解析数值', () => {
    expect(numericTextOr('12.5', '0')).toBe('12.5');
    expect(numericTextOr(' -2 ', '0')).toBe(' -2 ');
    expect(numericTextOr('#d2*2', '5')).toBe('5');
    expect(numericTextOr('', '10')).toBe('10');
    expect(numericTextOr('NaN', '360')).toBe('360');
  });

  it('readStoredExpression：只接受非空字符串', () => {
    expect(readStoredExpression({ a: '#x' }, 'a')).toBe('#x');
    expect(readStoredExpression({ a: '   ' }, 'a')).toBeUndefined();
    expect(readStoredExpression({ a: 5 }, 'a')).toBeUndefined();
    expect(readStoredExpression(undefined, 'a')).toBeUndefined();
  });
});

describe('clampExpressionMenuPosition（补全菜单视口夹紧）', () => {
  const viewport = { width: 800, height: 600 };

  it('下方放得下：左对齐输入框、top=输入框 bottom', () => {
    expect(clampExpressionMenuPosition({
      anchor: { left: 100, right: 220, top: 50, bottom: 74 },
      menu: { width: 180, height: 120 },
      viewport,
    })).toEqual({ left: 100, top: 74 });
  });

  it('右侧溢出：左移夹到 viewport-菜单宽-8', () => {
    expect(clampExpressionMenuPosition({
      anchor: { left: 700, right: 780, top: 50, bottom: 74 },
      menu: { width: 180, height: 120 },
      viewport,
    }).left).toBe(800 - 180 - 8);
  });

  it('下方放不下且上方有空间：翻到输入框上方', () => {
    const position = clampExpressionMenuPosition({
      anchor: { left: 100, right: 220, top: 500, bottom: 524 },
      menu: { width: 180, height: 120 },
      viewport,
    });
    expect(position.top).toBe(500 - 120);
  });

  it('菜单大于 viewport：宽度/高度夹到 viewport−16 且从 8px 边距开始', () => {
    expect(clampExpressionMenuPosition({
      anchor: { left: 0, right: 10, top: 0, bottom: 10 },
      menu: { width: 2000, height: 2000 },
      viewport,
    })).toEqual({ left: 8, top: 8 });
  });
});

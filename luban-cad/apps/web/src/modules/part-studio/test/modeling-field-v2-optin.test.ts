// src/modules/part-studio/test/modeling-field-v2-optin.test.ts
//
// Task B-07d：feature-expression-field 的 v2 单位感知求值显式 opt-in。
// 默认 `evaluateFeatureNumberField` 仍是 legacy v1（不退化为 v2）；
// 只有显式调用 `evaluateFeatureNumberFieldV2` 才委托 modeling-field-contract
// 走 shared `parserVersion: 2`。覆盖：默认不变、legacy/v2 逐值对照、
// v2-only 单位/三角/函数/%、变量绑定、Any 只读、失败无 0 兜底。
import { describe, expect, it } from 'vitest';
import type { VariableDto } from '@luban-cad/shared';
import {
  evaluateFeatureNumberField,
  evaluateFeatureNumberFieldV2,
  type FeatureExpressionFieldError,
  type FeatureExpressionFieldInput,
  type FeatureExpressionFieldResult,
} from '../internal/feature-expression-field.js';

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

function errorOf(result: FeatureExpressionFieldResult): FeatureExpressionFieldError {
  if (result.ok) throw new Error('expected failure');
  return result.error;
}

/** 失败必须显式且不携带 value（不允许 0 兜底）。 */
function expectNoValueFailure(result: FeatureExpressionFieldResult): FeatureExpressionFieldError {
  if (result.ok) throw new Error(`expected failure, received value ${String(result.value)}`);
  expect('value' in result).toBe(false);
  return result.error;
}

function expectValue(result: FeatureExpressionFieldResult): number {
  if (!result.ok) throw new Error(`expected success, received ${JSON.stringify(result.error)}`);
  return result.value;
}

describe('v2 opt-in 默认关闭（既有调用行为不变）', () => {
  it('既有 legacy 结果保持原值（纯数字/表达式/角度）', () => {
    expect(evaluateFeatureNumberField({ kind: 'length', text: '10' }))
      .toEqual({ ok: true, value: 10 });
    expect(evaluateFeatureNumberField({ kind: 'signedLength', text: '-2.5' }))
      .toEqual({ ok: true, value: -2.5 });
    expect(evaluateFeatureNumberField({
      kind: 'length',
      text: '#w * 2',
      variables: [variable('w', '5', 'length')],
    })).toEqual({ ok: true, value: 10, expression: '#w * 2' });
    expect(evaluateFeatureNumberField({ kind: 'angleDeg', text: '30' }))
      .toEqual({ ok: true, value: 30 });
  });

  it('v2-only 文本在默认通道仍按 v1 失败（不静默重解释）', () => {
    for (const [kind, text] of [
      ['length', '2in'],
      ['signedLength', '5 % 2'],
      ['length', 'sin(30) * 10'],
    ] as const) {
      const result = evaluateFeatureNumberField({ kind, text });
      const error = expectNoValueFailure(result);
      expect(error.code).toBe('expression');
      if (error.code !== 'expression') throw new Error('expected expression error');
      expect(error.sourceCode).toBe('syntax');
      // v1 lexer 不认单位后缀/%/函数标识符：非法字符。
      expect(error.detail).toMatchObject({ kind: 'invalidChar' });
    }
  });
});

describe('legacy vs v2：v1 兼容文本逐值一致', () => {
  const cases: readonly FeatureExpressionFieldInput[] = [
    { kind: 'length', text: '10' },
    { kind: 'signedLength', text: '0' },
    { kind: 'signedLength', text: '-2.5' },
    { kind: 'signedLength', text: '1 - 1' },
    { kind: 'angleDeg', text: '30' },
    {
      kind: 'length',
      text: '#w * 2',
      variables: [variable('w', '5', 'length')],
    },
    {
      kind: 'signedLength',
      text: '#w * -1',
      variables: [variable('w', '5', 'length')],
    },
    {
      kind: 'angleDeg',
      text: '#a / 2',
      variables: [variable('a', '45', 'angle')],
    },
    {
      kind: 'length',
      text: '#n + 1',
      variables: [variable('n', '2', 'number')],
    },
    {
      kind: 'angleDeg',
      text: '#n * 2',
      variables: [variable('n', '2', 'number')],
    },
  ];

  it('代表性字段：legacy 结果 === v2 opt-in 结果', () => {
    for (const input of cases) {
      const legacy = evaluateFeatureNumberField(input);
      const v2 = evaluateFeatureNumberFieldV2(input);
      expect(v2).toEqual(legacy);
    }
  });

  it('angleRadFromDeg 仍返回契约弧度且与 legacy 逐值一致', () => {
    const numeric = { kind: 'angleRadFromDeg', text: '180' } as const;
    expect(evaluateFeatureNumberFieldV2(numeric)).toEqual(evaluateFeatureNumberField(numeric));
    expect(expectValue(evaluateFeatureNumberFieldV2(numeric))).toBeCloseTo(Math.PI, 12);

    const expressed = {
      kind: 'angleRadFromDeg',
      text: '#a',
      variables: [variable('a', '90', 'angle')],
    } as const;
    expect(evaluateFeatureNumberFieldV2(expressed))
      .toEqual(evaluateFeatureNumberField(expressed));
    expect(expectValue(evaluateFeatureNumberFieldV2(expressed)))
      .toBeCloseTo(Math.PI / 2, 12);
  });

  it('表达式成功结果回显 trim 后原文；纯数字不带 expression', () => {
    const expressed = evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '  #w * 2  ',
      variables: [variable('w', '5', 'length')],
    });
    expect(expressed).toEqual({ ok: true, value: 10, expression: '#w * 2' });

    const numeric = evaluateFeatureNumberFieldV2({ kind: 'length', text: ' 10 ' });
    expect(numeric).toEqual({ ok: true, value: 10 });
    if (!numeric.ok) throw new Error('expected success');
    expect(numeric.expression).toBeUndefined();
  });
});

describe('v2-only：单位与量纲', () => {
  it('单位后缀按量纲换算：2in = 50.8mm；1ft + 2in = 355.6mm', () => {
    const inches = evaluateFeatureNumberFieldV2({ kind: 'length', text: '2in' });
    expect(expectValue(inches)).toBeCloseTo(50.8, 12);
    if (!inches.ok) throw new Error('expected success');
    expect(inches.expression).toBe('2in');

    // 同一文本在 legacy 通道仍是 v1 语法错误（显式 opt-in 才有 v2 语义）。
    expect(evaluateFeatureNumberField({ kind: 'length', text: '2in' }).ok).toBe(false);

    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '1ft + 2in',
    }))).toBeCloseTo(355.6, 12);
  });

  it('角度单位：1rad 在 angleDeg 字段换算为度', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'angleDeg',
      text: '1rad',
    }))).toBeCloseTo(180 / Math.PI, 12);
  });

  it('显式字段书写单位（unit:"in"）参与裸数值换算', () => {
    const result = evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '2',
      unit: 'in',
    });
    expect(expectValue(result)).toBeCloseTo(50.8, 12);
    if (!result.ok) throw new Error('expected success');
    expect(result.expression).toBeUndefined();
  });

  it('量纲不符/字段单位不符：结构化失败且无 value', () => {
    const mismatch = expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '10mm + 1',
    }));
    expect(mismatch).toMatchObject({
      code: 'expression',
      detail: {
        kind: 'dimensionMismatch',
        leftDimension: 'length',
        rightDimension: 'dimensionless',
      },
    });

    const wrongUnit = expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '10',
      unit: 'deg',
    }));
    expect(wrongUnit).toMatchObject({
      code: 'expression',
      detail: { reason: 'unitDimensionMismatch', unit: 'deg' },
    });
  });
});

describe('v2-only：三角/函数/取模', () => {
  it('度制三角函数：sin(30)*10 = 5mm；asin(0.5) = 30deg', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: 'sin(30) * 10',
    }))).toBeCloseTo(5, 12);

    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'angleDeg',
      text: 'asin(0.5)',
    }))).toBeCloseTo(30, 12);

    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'angleRadFromDeg',
      text: 'atan(1) * 4',
    }))).toBeCloseTo(Math.PI, 12);
  });

  it('函数：sqrt/max 可用；v1 通道不认函数标识符', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: 'sqrt(16) * 1mm',
    }))).toBe(4);
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: 'max(2, 3, 4)',
    }))).toBe(4);

    expect(evaluateFeatureNumberField({ kind: 'length', text: 'sqrt(16) * 1mm' }).ok)
      .toBe(false);
  });

  it('取模 %：同量纲/无量纲均可用；v1 通道是语法错误', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '10mm % 4mm',
    }))).toBe(2);
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'signedLength',
      text: '5 % 2',
    }))).toBe(1);

    const legacy = evaluateFeatureNumberField({ kind: 'signedLength', text: '5 % 2' });
    expect(legacy.ok).toBe(false);
  });
});

describe('v2 变量：按声明类型绑定 quantity', () => {
  it('length 变量与单位表达式混合：#len + 1in = 30.4mm', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#len + 1in',
      variables: [variable('len', '5', 'length')],
    }))).toBeCloseTo(30.4, 12);
  });

  it('angle 变量按 deg 绑定：#a + 30deg = 90deg', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'angleDeg',
      text: '#a + 30deg',
      variables: [variable('a', '60', 'angle')],
    }))).toBe(90);
  });

  it('historyPosition 截断：未来变量是 unknownVariable', () => {
    const variables = [variable('a', '5', 'length'), variable('b', '10', 'length')];
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#a',
      variables,
      historyPosition: 0,
    }))).toBe(5);

    const hidden = expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#b',
      variables,
      historyPosition: 0,
    }));
    expect(hidden).toMatchObject({
      code: 'expression',
      detail: { kind: 'unknownVariable', name: 'b' },
    });
  });

  it('保留既有变量表前向引用语义', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#x',
      variables: [
        variable('x', '#y + 1', 'number'),
        variable('y', '2', 'number'),
      ],
    }))).toBe(3);
  });

  it('变量类型门：length 字段拒绝 angle 变量（结构化 variableType）', () => {
    expect(expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#ang',
      variables: [variable('ang', '45', 'angle')],
    }))).toEqual({ code: 'variableType', variableName: 'ang', variableType: 'angle' });
  });
});

describe('v2 Any 只读（永不数值化）', () => {
  it('直接引用 Any → anyNotNumeric，无 value', () => {
    const error = expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#x',
      variables: [variable('x', '3', 'any')],
    }));
    expect(error).toMatchObject({
      code: 'expression',
      detail: { kind: 'anyNotNumeric', variable: 'x', type: 'any-readonly' },
    });
  });

  it('变量依赖链上的 Any 同样拒绝', () => {
    const error = expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#a',
      variables: [
        variable('a', '#x + 1', 'length'),
        variable('x', '3', 'any'),
      ],
    }));
    expect(error).toMatchObject({
      code: 'expression',
      detail: { kind: 'anyNotNumeric', variable: 'x' },
    });
  });

  it('未被引用的 Any 行不参与数值求值', () => {
    expect(expectValue(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#n',
      variables: [
        variable('x', '3', 'any'),
        variable('n', '2', 'number'),
      ],
    }))).toBe(2);
  });

  it('对照：legacy v1 通道同样拒绝 Any（P1-R1，不再数值化）', () => {
    expect(evaluateFeatureNumberField({
      kind: 'length',
      text: '#x',
      variables: [variable('x', '3', 'any')],
    })).toEqual({
      ok: false,
      error: { code: 'variableType', variableName: 'x', variableType: 'any' },
    });
  });
});

describe('v2 失败显式，无 0 兜底', () => {
  it('empty → empty；length 求值 0 → invalidValue（与 legacy 同形）', () => {
    expect(evaluateFeatureNumberFieldV2({ kind: 'length', text: '   ' }))
      .toEqual({ ok: false, error: { code: 'empty' } });

    const zero = evaluateFeatureNumberFieldV2({ kind: 'length', text: '0' });
    expect(zero).toEqual({ ok: false, error: { code: 'invalidValue' } });
    expect(zero).toEqual(evaluateFeatureNumberField({ kind: 'length', text: '0' }));
  });

  it('合法 0 值仍是成功（signedLength 1 - 1 = 0），不与错误混淆', () => {
    expect(evaluateFeatureNumberFieldV2({ kind: 'signedLength', text: '1 - 1' }))
      .toEqual({ ok: true, value: 0, expression: '1 - 1' });
  });

  it('除零/未知变量：结构化表达错误，不返回数值', () => {
    const division = expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'signedLength',
      text: '1 / 0',
    }));
    expect(division).toMatchObject({
      code: 'expression',
      detail: { kind: 'divisionByZero' },
    });

    const unknown = expectNoValueFailure(evaluateFeatureNumberFieldV2({
      kind: 'length',
      text: '#nope',
    }));
    expect(unknown).toMatchObject({
      code: 'expression',
      detail: { kind: 'unknownVariable', name: 'nope' },
    });
  });

  it('legacy 求值错误也按既有形状返回（对照）', () => {
    const legacy = evaluateFeatureNumberField({ kind: 'length', text: '#nope' });
    expect(errorOf(legacy)).toMatchObject({ code: 'expression' });
    expect('value' in legacy).toBe(false);
  });
});

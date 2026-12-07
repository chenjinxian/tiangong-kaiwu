// src/modules/part-studio/test/ExpressionNumberField.v2-optin.test.tsx
//
// Task B-07e：ExpressionNumberField 的 v2 单位感知求值**显式 opt-in**。
// - 默认（不传 expressionMode）与显式 "legacy" 逐值一致：v2-only 文本（单位
//   后缀/函数/%）仍按既有 v1 失败；legacy Any 同样稳定拒绝（P1-R1）；
// - 只有显式 expressionMode="v2" 才经 modeling-field-contract 走 shared
//   parserVersion:2：单位换算、度制三角、函数、取模、按声明类型绑定的变量；
// - Any 只读（直接引用）结构化拒绝且不数值化；
// - 失败显式、无 0 兜底（不覆盖输入、不回报 ok value）；
// - 宿主回调（onValidity/setNumberText）在两种模式下的既有语义不变。
// 本测试不触达 RPC/后端，复用既有组件与 v2 适配层。
import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { VariableDto } from '@luban-cad/shared';
import type { ExpressionFieldKind } from '../internal/feature-expression-field.js';
import {
  ExpressionNumberField,
  useExpressionField,
  type ExpressionFieldEvaluation,
  type ExpressionFieldMode,
} from '../components/ExpressionNumberField.js';

function variable(name: string, expression: string, type?: VariableDto['type']): VariableDto {
  return { id: name, name, expression, ...(type !== undefined ? { type } : {}) };
}

interface HarnessProps {
  initialText?: string;
  kind?: ExpressionFieldKind;
  /** undefined = 不传 expressionMode（验证默认关闭）。 */
  mode?: ExpressionFieldMode;
  variables?: readonly VariableDto[];
  onValidity?: (evaluation: ExpressionFieldEvaluation | undefined) => void;
}

function Harness(props: HarnessProps): React.JSX.Element {
  const [numberText, setNumberText] = React.useState(props.initialText ?? '10');
  const field = useExpressionField();
  const [last, setLast] = React.useState<ExpressionFieldEvaluation | undefined>(undefined);
  const angle = props.kind === 'angleDeg' || props.kind === 'angleRadFromDeg';
  return (
    <div>
      <ExpressionNumberField
        id="expression-field"
        label="半径"
        numberText={numberText}
        setNumberText={setNumberText}
        expression={field.expression}
        setExpression={field.setExpression}
        kind={props.kind ?? 'length'}
        {...(props.mode !== undefined ? { expressionMode: props.mode } : {})}
        unitLabel={angle ? '°' : 'mm'}
        applicable
        variables={props.variables}
        onValidity={(evaluation) => {
          setLast(evaluation);
          props.onValidity?.(evaluation);
        }}
      />
      <span data-testid="expression-state">{field.expression ?? ''}</span>
      <span data-testid="validity-ok">{last?.ok ? String(last.value) : ''}</span>
      <span data-testid="validity-code">{last !== undefined && !last.ok ? last.error.code : ''}</span>
    </div>
  );
}

type EvaluationSpy = ReturnType<typeof vi.fn>;

function lastEvaluation(spy: EvaluationSpy): ExpressionFieldEvaluation {
  const evaluation = spy.mock.calls.at(-1)?.[0] as ExpressionFieldEvaluation | undefined;
  if (evaluation === undefined) throw new Error('expected onValidity evaluation');
  return evaluation;
}

function expectFailure(
  spy: EvaluationSpy,
): Extract<ExpressionFieldEvaluation, { ok: false }> {
  const evaluation = lastEvaluation(spy);
  if (evaluation.ok)
    throw new Error(`expected failure, received value ${String(evaluation.value)}`);
  return evaluation;
}

function expectValue(spy: EvaluationSpy): Extract<ExpressionFieldEvaluation, { ok: true }> {
  const evaluation = lastEvaluation(spy);
  if (!evaluation.ok)
    throw new Error(`expected success, received ${JSON.stringify(evaluation.error)}`);
  return evaluation;
}

/** 聚焦 → 清空 → 输入表达式（与既有 ExpressionNumberField 测试同一交互）。 */
async function typeExpression(
  user: ReturnType<typeof userEvent.setup>,
  text: string,
): Promise<HTMLInputElement> {
  const input = screen.getByRole('textbox', { name: '半径' }) as HTMLInputElement;
  await user.click(input);
  await user.clear(input);
  await user.type(input, text);
  return input;
}

describe('默认关闭：未传 expressionMode 等价于 legacy', () => {
  it('v2-only 文本在默认/显式 legacy 下都按 v1 失败，且回调序列一致', async () => {
    const user = userEvent.setup();

    const defaultCalls = vi.fn();
    const { unmount } = render(<Harness variables={[]} onValidity={defaultCalls} />);
    const defaultInput = await typeExpression(user, '2in');
    expect(screen.getByTestId('expression-state').textContent).toBe('2in');
    expect(screen.getByTestId('validity-code').textContent).toBe('expression');
    expect(defaultInput.getAttribute('aria-invalid')).toBe('true');
    expect(expectFailure(defaultCalls).error).toMatchObject({ code: 'expression' });
    const defaultSequence = [...defaultCalls.mock.calls];
    unmount();

    const legacyCalls = vi.fn();
    render(<Harness mode="legacy" variables={[]} onValidity={legacyCalls} />);
    await typeExpression(user, '2in');
    expect(screen.getByTestId('expression-state').textContent).toBe('2in');
    expect(screen.getByTestId('validity-code').textContent).toBe('expression');
    // 默认通道与显式 legacy 的完整 onValidity 调用序列逐项相等。
    expect(legacyCalls.mock.calls).toEqual(defaultSequence);
  });

  it('legacy 通道 Any 稳定拒绝（P1-R1：不数值化、不显示 0）', async () => {
    const user = userEvent.setup();
    const onValidity = vi.fn();
    render(<Harness variables={[variable('x', '3', 'any')]} onValidity={onValidity} />);
    const input = await typeExpression(user, '#x');
    await user.tab();
    expect(input.value).toBe('#x');
    expect(screen.getByTestId('validity-ok').textContent).toBe('');
    expect(screen.getByTestId('validity-code').textContent).toBe('variableType');
    expect(expectFailure(onValidity).error).toMatchObject({
      code: 'variableType',
      variableName: 'x',
      variableType: 'any',
    });
  });
});

describe('v2 显式 opt-in：与 legacy 相同的成功结果形状', () => {
  it('纯数字 "10"：legacy 与 v2 的 onValidity 结果相同', () => {
    const legacyCalls = vi.fn();
    const { unmount } = render(<Harness mode="legacy" initialText="10" onValidity={legacyCalls} />);
    expect(expectValue(legacyCalls)).toEqual({ ok: true, value: 10 });
    expect(screen.getByTestId('validity-ok').textContent).toBe('10');
    unmount();

    const v2Calls = vi.fn();
    render(<Harness mode="v2" initialText="10" onValidity={v2Calls} />);
    expect(lastEvaluation(v2Calls)).toEqual(lastEvaluation(legacyCalls));
    expect(screen.getByTestId('validity-ok').textContent).toBe('10');
    expect(screen.getByTestId('validity-code').textContent).toBe('');
  });
});

describe('v2：单位/三角/函数/取模/变量', () => {
  it('单位后缀：2in → 50.8mm（失焦显示投影，表达式原文回报）', async () => {
    const user = userEvent.setup();
    const onValidity = vi.fn();
    render(<Harness mode="v2" variables={[]} onValidity={onValidity} />);
    const input = await typeExpression(user, '2in');
    await user.tab();

    const evaluation = expectValue(onValidity);
    expect(evaluation.value).toBeCloseTo(50.8, 12);
    expect(evaluation.expression).toBe('2in');
    expect(Number(screen.getByTestId('validity-ok').textContent)).toBeCloseTo(50.8, 12);
    expect(input.value).toBe('50.8');
    expect(input.getAttribute('aria-invalid')).not.toBe('true');
  });

  it('度制三角函数/函数/取模经适配层求值', async () => {
    const user = userEvent.setup();
    const cases: ReadonlyArray<{ text: string; kind: ExpressionFieldKind; expected: number }> = [
      { text: 'sin(30) * 10', kind: 'length', expected: 5 },
      { text: 'sqrt(16) * 1mm', kind: 'length', expected: 4 },
      { text: '10mm % 4mm', kind: 'length', expected: 2 },
    ];

    for (const item of cases) {
      const onValidity = vi.fn();
      const { unmount } = render(
        <Harness mode="v2" kind={item.kind} variables={[]} onValidity={onValidity} />,
      );
      const input = await typeExpression(user, item.text);
      await user.tab();

      const evaluation = expectValue(onValidity);
      expect(evaluation.value).toBeCloseTo(item.expected, 12);
      // 失焦显示走既有 formatExpressionFieldValue 投影（4 位小数去尾零）。
      expect(input.value).toBe(String(item.expected));
      expect(screen.getByTestId('validity-code').textContent).toBe('');
      unmount();
    }
  });

  it('变量按声明类型绑定 quantity：#len + 1in → 30.4mm', async () => {
    const user = userEvent.setup();
    const onValidity = vi.fn();
    render(
      <Harness
        mode="v2"
        variables={[variable('len', '5', 'length')]}
        onValidity={onValidity}
      />,
    );
    const input = await typeExpression(user, '#len + 1in');
    await user.tab();

    const evaluation = expectValue(onValidity);
    expect(evaluation.value).toBeCloseTo(30.4, 12);
    expect(evaluation.expression).toBe('#len + 1in');
    expect(input.value).toBe('30.4');
    expect(screen.getByTestId('validity-code').textContent).toBe('');
  });
});

describe('v2 失败显式：无 value、无 0 兜底', () => {
  it('除零：error 红态 + 错误说明；失焦保留表达式原文（不覆盖为 0）', async () => {
    const user = userEvent.setup();
    const onValidity = vi.fn();
    render(<Harness mode="v2" kind="signedLength" variables={[]} onValidity={onValidity} />);
    const input = await typeExpression(user, '1 / 0');

    const failure = expectFailure(onValidity);
    expect(failure.error).toMatchObject({
      code: 'expression',
      detail: { kind: 'divisionByZero' },
    });
    expect(screen.getByTestId('validity-ok').textContent).toBe('');
    expect(screen.getByTestId('validity-code').textContent).toBe('expression');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByTestId('expression-field-error').textContent).not.toBe('');

    await user.tab();
    expect(input.value).toBe('1 / 0');
  });

  it('未知变量：结构化失败，不回报 ok 值', async () => {
    const user = userEvent.setup();
    const onValidity = vi.fn();
    render(<Harness mode="v2" variables={[]} onValidity={onValidity} />);
    await typeExpression(user, '#nope');
    await user.tab();

    const failure = expectFailure(onValidity);
    expect(failure.error).toMatchObject({
      code: 'expression',
      detail: { kind: 'unknownVariable', name: 'nope' },
    });
    expect(screen.getByTestId('validity-ok').textContent).toBe('');
    expect(screen.getByTestId('validity-code').textContent).toBe('expression');
  });
});

describe('v2 Any 只读', () => {
  it('直接引用 Any：结构化拒绝（anyNotNumeric），不数值化、无 value', async () => {
    const user = userEvent.setup();
    const onValidity = vi.fn();
    render(
      <Harness
        mode="v2"
        variables={[variable('x', '3', 'any')]}
        onValidity={onValidity}
      />,
    );
    const input = await typeExpression(user, '#x');
    await user.tab();

    const failure = expectFailure(onValidity);
    expect(failure.error).toMatchObject({
      code: 'expression',
      detail: { kind: 'anyNotNumeric', variable: 'x' },
    });
    expect(screen.getByTestId('validity-ok').textContent).toBe('');
    expect(screen.getByTestId('validity-code').textContent).toBe('expression');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});

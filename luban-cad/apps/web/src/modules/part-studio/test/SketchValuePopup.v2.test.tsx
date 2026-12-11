/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07：值弹层 v2 候选分支（默认 off）。
 *
 * 覆盖：纯数值确认 → v2 commit（不触碰 v1 applyUpdate/applyConstraintValue）；
 * 角度按度输入、契约弧度提交；rho 单位 ratio 且方向键不按 mm 步进；表达式
 * 本地稳定拒绝（不提交）；commit 失败保留值与弹层可重试；成功后关闭并发
 * dimensionPopupClosed（工具清空拾取）。
 */

import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';
import {
  sourceHashOf,
  type PersistedExpression,
  type SketchDto,
  type VariableDto,
} from '@luban-cad/shared';
import { SketchValuePopup } from '../components/SketchValuePopup.js';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import { sketchToolEvents } from '../tools/sketch/sketch-tool-events.js';
import type {
  SketchDimensionCandidate,
  SketchDimensionV2Candidate,
} from '../tools/sketch/sketch-tool-events.js';
import {
  sketchV2DimensionExpressionBackendFailure,
  sketchV2DimensionExpressionBackendFailureText,
} from '../internal/sketch-v2-dimension-expression.js';
import type { SketchV2EditFailureOutcome } from '../internal/sketch-v2-editor.js';

function fakeSystem(): UseSketchSystem {
  const activeSketch: SketchDto = {
    id: 'sk-1',
    entities: [],
    constraints: [],
    solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
    regions: [],
  };
  return {
    activeSketch,
    loading: false,
    applyUpdate: vi.fn(async () => ({ ok: true, featureId: 'sk-1' })),
    applyConstraintValue: vi.fn(async () => ({ ok: true, featureId: 'sk-1' })),
    refresh: vi.fn(async () => undefined),
  } as unknown as UseSketchSystem;
}

function emitV2Candidate(
  commit: SketchDimensionV2Candidate['commit'],
  overrides: Partial<SketchDimensionCandidate> = {},
): void {
  act(() => {
    sketchToolEvents.emit('dimensionCandidate', {
      kind: 'distance',
      refs: [],
      entityIds: [],
      anchor: { x: 140, y: 120 },
      measuredValue: 10,
      v2: {
        unitSuffix: 'mm',
        steppable: true,
        commit,
      },
      ...overrides,
    } as SketchDimensionCandidate);
  });
}

describe('C2-W07：值弹层 v2 候选', () => {
  const closed = vi.fn();
  let offClosed: (() => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    offClosed = sketchToolEvents.on('dimensionPopupClosed', closed);
  });

  afterEach(() => {
    offClosed?.();
    offClosed = undefined;
  });

  it('纯数值确认 → v2.commit（不调用 v1 写通道），成功后关闭并通知工具', async () => {
    const system = fakeSystem();
    const commit = vi.fn(async () => undefined);
    render(<SketchValuePopup sketchSystem={system} />);
    emitV2Candidate(commit);

    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    expect(input.value).toBe('10');
    expect(screen.getByTestId('sketch-value-unit').textContent).toBe('mm');
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));

    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit).toHaveBeenCalledWith(12);
    expect(system.applyUpdate).not.toHaveBeenCalled();
    expect(system.applyConstraintValue).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('sketch-value-popup')).toBeNull());
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('角度候选：输入按度、提交为契约弧度', async () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async (_value: number): Promise<string | undefined> => undefined);
    emitV2Candidate(commit, {
      kind: 'angle',
      measuredValue: 45,
      v2: { unitSuffix: 'deg', steppable: true, commit },
    });
    expect(screen.getByTestId('sketch-value-unit').textContent).toBe('deg');
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '60' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit.mock.calls[0]![0]).toBeCloseTo(Math.PI / 3, 12);
  });

  it('conicRho：单位 ratio、方向键不步进；提交无量纲值', async () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async () => undefined);
    emitV2Candidate(commit, {
      measuredValue: 0.5,
      v2: { unitSuffix: 'ratio', steppable: false, commit },
    });
    expect(screen.getByTestId('sketch-value-unit').textContent).toBe('ratio');
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    expect(input.value).toBe('0.5');
    input.setSelectionRange(input.value.length, input.value.length);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect((screen.getByTestId('sketch-value-input') as HTMLInputElement).value).toBe('0.5');
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit).toHaveBeenCalledWith(0.5);
  });

  it('表达式输入 → 本地稳定拒绝（不提交、弹层保留）', async () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async () => undefined);
    emitV2Candidate(commit);
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '5*2' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));

    await waitFor(() => expect(screen.getByTestId('sketch-value-error')).toBeTruthy());
    expect(screen.getByTestId('sketch-value-error').textContent)
      .toBe(i18next.t('partStudio.sketch.dimension.v2.toasts.expressionUnsupported'));
    expect(commit).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sketch-value-popup')).not.toBeNull();
  });

  it('commit 失败 → 保留值与弹层、显示错误；重试成功后关闭', async () => {
    const commit = vi.fn()
      .mockResolvedValueOnce('server rejected the dimension')
      .mockResolvedValueOnce(undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    emitV2Candidate(commit);

    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '7' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(screen.getByTestId('sketch-value-error').textContent)
      .toBe('server rejected the dimension'));
    expect((screen.getByTestId('sketch-value-input') as HTMLInputElement).value).toBe('7');
    expect(screen.queryByTestId('sketch-value-popup')).not.toBeNull();
    expect(closed).not.toHaveBeenCalled();

    // v1 语义：失败后错误态禁用 ✓ 按钮；Enter 仍重试同一值（不丢输入）。
    expect((screen.getByTestId('sketch-value-confirm') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByTestId('sketch-value-input'), { key: 'Enter' });
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(2));
    expect(commit.mock.calls[0]![0]).toBe(7);
    expect(commit.mock.calls[1]![0]).toBe(7);
    await waitFor(() => expect(screen.queryByTestId('sketch-value-popup')).toBeNull());
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('取消（×）→ 零提交、关闭并通知工具', () => {
    const commit = vi.fn(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    emitV2Candidate(commit);
    fireEvent.click(screen.getByTestId('sketch-value-cancel'));
    expect(commit).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sketch-value-popup')).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('Escape → 零提交、关闭并通知工具', () => {
    const commit = vi.fn(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    emitV2Candidate(commit);
    fireEvent.keyDown(screen.getByTestId('sketch-value-input'), { key: 'Escape' });
    expect(commit).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sketch-value-popup')).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  // ── C2-W02：v2 尺寸内联编辑（预填/未改动精确值/失焦取消）──────────────────
  it('内联编辑预填：initialDisplayText 与标签同格式；未改动 Enter 提交精确契约 nominal', async () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async (_value: number): Promise<string | undefined> => undefined);
    const exactRho = 1 / 3;
    emitV2Candidate(commit, {
      measuredValue: exactRho,
      v2: {
        unitSuffix: 'ratio',
        steppable: false,
        initialDisplayText: '0.3333',
        initialContractValue: exactRho,
        cancelOnBlur: true,
        commit,
      },
    });
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    expect(input.value).toBe('0.3333');
    expect(screen.getByTestId('sketch-value-unit').textContent).toBe('ratio');

    // 未改动 → 提交打开时的精确值，不是显示舍入后的 0.3333。
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit).toHaveBeenCalledWith(exactRho);
    await waitFor(() => expect(screen.queryByTestId('sketch-value-popup')).toBeNull());
  });

  it('内联编辑改动后 → 提交解析值（不再用打开时 nominal）', async () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async (_value: number): Promise<string | undefined> => undefined);
    emitV2Candidate(commit, {
      measuredValue: 10,
      v2: {
        unitSuffix: 'mm',
        steppable: true,
        initialDisplayText: '10',
        initialContractValue: 10,
        cancelOnBlur: true,
        commit,
      },
    });
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    expect(input.value).toBe('10');
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit).toHaveBeenCalledWith(12);
  });

  it('内联编辑失焦（focusOut）→ 取消零提交并关闭', () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async () => undefined);
    emitV2Candidate(commit, {
      measuredValue: 10,
      v2: {
        unitSuffix: 'mm',
        steppable: true,
        initialDisplayText: '10',
        initialContractValue: 10,
        cancelOnBlur: true,
        commit,
      },
    });
    fireEvent.focusOut(screen.getByTestId('sketch-value-input'));
    expect(commit).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sketch-value-popup')).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('v2 创建候选（无 cancelOnBlur）失焦不关闭（既有放置弹层行为不变）', () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async () => undefined);
    emitV2Candidate(commit);
    fireEvent.focusOut(screen.getByTestId('sketch-value-input'));
    expect(screen.queryByTestId('sketch-value-popup')).not.toBeNull();
    expect(commit).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });
});

// ── Phase A（default off）：v2 尺寸表达式输入/清除/错误 ────────────────────
describe('Phase A：值弹层 v2 表达式通道', () => {
  const closed = vi.fn();
  let offClosed: (() => void) | undefined;
  const LEN_VARIABLE: VariableDto = { id: 'v1', name: 'len', expression: '10', type: 'length' };

  function expressionOf(text: string): PersistedExpression {
    return {
      text,
      parserVersion: 1,
      sourceHash: sourceHashOf(text),
      expectedDimension: { length: 1 },
      defaultUnit: 'mm',
    };
  }

  type ExpressionCommit = (
    value: number,
    expression: PersistedExpression | null | undefined,
  ) => Promise<string | undefined>;

  function emitExpressionCandidate(
    expressionCommit: ExpressionCommit,
    options: { readonly existing?: PersistedExpression; readonly initialValue?: string } = {},
  ): { readonly legacyCommit: ReturnType<typeof vi.fn> } {
    const legacyCommit = vi.fn(async () => undefined);
    emitV2Candidate(legacyCommit, {
      measuredValue: 10,
      v2: {
        unitSuffix: 'mm',
        steppable: true,
        initialDisplayText: options.initialValue ?? '10',
        initialContractValue: 10,
        cancelOnBlur: true,
        commit: legacyCommit,
        expression: {
          subfamily: 'horizontal',
          ...(options.existing === undefined ? {} : { existing: options.existing }),
          commit: expressionCommit,
        },
      },
    });
    return { legacyCommit };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    offClosed = sketchToolEvents.on('dimensionPopupClosed', closed);
  });

  afterEach(() => {
    offClosed?.();
    offClosed = undefined;
  });

  it('表达式输入 → shared 预校验快照 + 精确 PersistedExpression metadata（不调旧 commit）', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    const { legacyCommit } = emitExpressionCandidate(expressionCommit);
    expect(screen.queryByTestId('sketch-value-clear-expression')).toBeNull();
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '#len * 2' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));

    await waitFor(() => expect(expressionCommit).toHaveBeenCalledTimes(1));
    expect(expressionCommit).toHaveBeenCalledWith(20, {
      text: '#len * 2',
      parserVersion: 1,
      sourceHash: sourceHashOf('#len * 2'),
      expectedDimension: { length: 1 },
      defaultUnit: 'mm',
    });
    expect(legacyCommit).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('sketch-value-popup')).toBeNull());
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('既有表达式预填原文；不改直接确认 → 同一表达式提交（求值快照）', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => undefined);
    const existing = expressionOf('#len * 2');
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit, { existing, initialValue: '#len * 2' });
    expect(screen.getByTestId('sketch-value-clear-expression')).toBeTruthy();
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    expect(input.value).toBe('#len * 2');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(expressionCommit).toHaveBeenCalledTimes(1));
    expect(expressionCommit).toHaveBeenCalledWith(20, existing);
    await waitFor(() => expect(screen.queryByTestId('sketch-value-popup')).toBeNull());
  });

  it('数值编辑已有表达式 → 显式 `expression:null`（不静默保留旧表达式）', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit, { existing: expressionOf('#len * 2') });
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(expressionCommit).toHaveBeenCalledTimes(1));
    expect(expressionCommit).toHaveBeenCalledWith(12, null);
    await waitFor(() => expect(screen.queryByTestId('sketch-value-popup')).toBeNull());
  });

  it('数值编辑无既有表达式 → 保持缺省（不新增 expression key 语义）', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit);
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(expressionCommit).toHaveBeenCalledTimes(1));
    expect(expressionCommit).toHaveBeenCalledWith(12, undefined);
  });

  it('清除表达式 → 一次 `expression:null`（nominal 保持打开时精确值）', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit, { existing: expressionOf('#len * 2') });
    fireEvent.click(screen.getByTestId('sketch-value-clear-expression'));
    await waitFor(() => expect(expressionCommit).toHaveBeenCalledTimes(1));
    expect(expressionCommit).toHaveBeenCalledWith(10, null);
    await waitFor(() => expect(screen.queryByTestId('sketch-value-popup')).toBeNull());
  });

  it('清除失败 → 保留弹层与错误（不假成功）', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => 'server rejected');
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit, { existing: expressionOf('#len * 2') });
    fireEvent.click(screen.getByTestId('sketch-value-clear-expression'));
    await waitFor(() => expect(screen.getByTestId('sketch-value-error').textContent)
      .toBe('server rejected'));
    expect(screen.queryByTestId('sketch-value-popup')).not.toBeNull();
    expect(closed).not.toHaveBeenCalled();
  });

  it('非法表达式 → 稳定 code/path 呈现、零提交、弹层保留', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit);
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '#missing' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(screen.getByTestId('sketch-value-error')).toBeTruthy());
    const expected = i18next.t('partStudio.sketch.dimension.v2.expression.invalid', {
      code: 'expression/unknownVariable',
      path: 'expression.variables.#missing',
    });
    expect(screen.getByTestId('sketch-value-error').textContent).toBe(expected);
    expect(expected).toContain('expression/unknownVariable');
    expect(expected).toContain('expression.variables.#missing');
    expect(expressionCommit).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sketch-value-popup')).not.toBeNull();

    // 空输入也走 shared 稳定码（expression/empty），不落回 v1 文案。
    fireEvent.change(input, { target: { value: '   ' } });
    await waitFor(() => expect(screen.getByTestId('sketch-value-error').textContent)
      .toContain('expression/empty'));
    expect(screen.getByTestId('sketch-value-error').textContent).toContain('expression.text');
    expect(expressionCommit).not.toHaveBeenCalled();
  });

  it('值域不符（length ≤ 0）/超长 → 客户端拒收（稳定 code）', async () => {
    const expressionCommit = vi.fn<ExpressionCommit>(async () => undefined);
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit);
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '1 - 2' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(screen.getByTestId('sketch-value-error').textContent)
      .toContain('expression/valueOutOfRange'));
    expect(screen.getByTestId('sketch-value-error').textContent).toContain('expression.value');

    // 非纯数字（纯数字长串会走既有数值通道）→ 表达式长度上限由 shared 报。
    fireEvent.change(input, { target: { value: `1+${'1+'.repeat(600)}` } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(screen.getByTestId('sketch-value-error').textContent)
      .toContain('expression/lengthLimit'));
    expect(expressionCommit).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sketch-value-popup')).not.toBeNull();
  });

  it('后端表达式失败（expressionStale/unknownVariable）→ 稳定 code/path 呈现、弹层保留', async () => {
    const outcome: SketchV2EditFailureOutcome = {
      ok: false,
      code: 'sketch/edit-batch-invalid',
      error: 'expression stale',
      diagnostics: [{
        code: 'sketch/invalid-dimension',
        message: 'expressionStale',
        path: 'sketchEditRequest.ops[0].dimension.expression',
        details: { kind: 'expressionStale', expressionCode: 'unknownVariable' },
      }],
    };
    const message = sketchV2DimensionExpressionBackendFailureText(
      (key, options) => i18next.t(key, options),
      sketchV2DimensionExpressionBackendFailure(outcome),
    );
    const expressionCommit = vi.fn<ExpressionCommit>(async () => message);
    render(<SketchValuePopup sketchSystem={fakeSystem()} variables={[LEN_VARIABLE]} />);
    emitExpressionCandidate(expressionCommit);
    const input = screen.getByTestId('sketch-value-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '#len * 2' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    await waitFor(() => expect(screen.getByTestId('sketch-value-error').textContent).toBe(message));
    expect(message).toContain('sketch/invalid-dimension');
    expect(message).toContain('sketchEditRequest.ops[0].dimension.expression');
    expect(message).toContain('expressionStale/unknownVariable');
    expect(screen.queryByTestId('sketch-value-popup')).not.toBeNull();
    expect(closed).not.toHaveBeenCalled();
  });

  it('off 候选（无 expression 通道）不渲染清除控件，表达式仍稳定拒绝', () => {
    render(<SketchValuePopup sketchSystem={fakeSystem()} />);
    const commit = vi.fn(async () => undefined);
    emitV2Candidate(commit);
    expect(screen.queryByTestId('sketch-value-clear-expression')).toBeNull();
    fireEvent.change(screen.getByTestId('sketch-value-input'), { target: { value: '5*2' } });
    fireEvent.click(screen.getByTestId('sketch-value-confirm'));
    expect(commit).not.toHaveBeenCalled();
    expect(screen.getByTestId('sketch-value-error').textContent)
      .toBe(i18next.t('partStudio.sketch.dimension.v2.toasts.expressionUnsupported'));
  });
});

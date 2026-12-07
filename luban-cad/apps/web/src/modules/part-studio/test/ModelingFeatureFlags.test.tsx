// src/modules/part-studio/test/ModelingFeatureFlags.test.tsx
//
// Task B-07f：建模字段 v2 表达式开关回归。
// - `MODELING_FIELDS_V2_ENABLED` 缺省 false；helper 缺省/显式 false 均返回
//   legacy，显式 true 才返回 v2（纯函数、无模块级可变状态）。
// - 唯一 opt-in 调用点 ShellDialog 厚度字段：默认关时与 legacy 完全一致
//   （`2in` 不被单位识别：红态、禁提交、零 OP）；测试侧把 helper override 为
//   true 后，同一字段走 v2（`2in → 50.8mm`，载荷保留表达式原文）。
// override 只存在于本文件的模块 mock；生产常量/模块无任何可变状态，不触达
// RPC/后端。
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeatureOp, FeatureOpResult } from '@luban-cad/shared';

const mocks = vi.hoisted(() => ({
  selection: [] as Array<{
    kind: string;
    id: string;
    label?: string;
    ownerBodyKey?: string;
    topologyId?: { nodeId: number; entityId: number };
  }>,
  outputMessage: vi.fn(),
  /**
   * 测试侧开关 override：undefined = 按真实常量（false）；true/false = 模拟
   * 常量打开/关闭。只在测试内 mock helper，ESM 常量本身始终只读。
   */
  flagOverride: undefined as boolean | undefined,
}));

vi.mock('@itwin/core-frontend', () => ({
  IModelApp: { notifications: { outputMessage: mocks.outputMessage } },
  NotifyMessageDetails: class {
    constructor(public priority: unknown, public message: string) {}
  },
  OutputMessagePriority: { Success: 1 },
}));

vi.mock('../hooks/useCanvasSelection.js', () => ({
  useCanvasSelection: () => ({ selection: mocks.selection }),
}));

vi.mock('../canvas/FeaturePreviewOverlay.js', () => ({
  FeaturePreviewOverlay: () => null,
}));

// helper 委托真实实现：override 未设置时行为与生产完全一致；仅测试显式设置时
// 模拟“常量已打开”，不改写/不复制求值逻辑。
vi.mock('../internal/modeling-feature-flags.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../internal/modeling-feature-flags.js')>();
  return {
    ...actual,
    expressionModeForModelingFields: (enabled?: boolean) =>
      actual.expressionModeForModelingFields(
        mocks.flagOverride === undefined ? enabled : mocks.flagOverride,
      ),
  };
});

import {
  MODELING_FIELDS_V2_ENABLED,
  expressionModeForModelingFields,
} from '../internal/modeling-feature-flags.js';
import { ShellDialog } from '../dialogs/ShellDialog.js';

const bodies = [{ bodyKey: 'body-1', name: 'Body 1', active: true, authored: true }];

function face(ownerBodyKey: string, nodeId: number, entityId: number): (typeof mocks.selection)[number] {
  return {
    kind: 'face',
    id: `${ownerBodyKey}:${nodeId}:${entityId}`,
    label: `Face ${entityId}`,
    ownerBodyKey,
    topologyId: { nodeId, entityId },
  };
}

function renderDialog(overrides: Partial<React.ComponentProps<typeof ShellDialog>> = {}) {
  const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
  render(
    <ShellDialog
      featureName="抽壳"
      applyOp={applyOp}
      bodies={bodies}
      {...overrides}
    />,
  );
  return { applyOp };
}

function typeThickness(value: string): HTMLInputElement {
  const input = screen.getByTestId('part-studio-shell-thickness') as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
  return input;
}

beforeEach(() => {
  mocks.selection = [];
  mocks.outputMessage.mockReset();
  mocks.flagOverride = undefined;
});

afterEach(() => {
  mocks.flagOverride = undefined;
});

describe('建模字段 v2 开关（默认关）', () => {
  it('常量默认 false；helper 缺省/false → legacy，显式 true → v2', () => {
    expect(MODELING_FIELDS_V2_ENABLED).toBe(false);
    expect(expressionModeForModelingFields()).toBe('legacy');
    expect(expressionModeForModelingFields(false)).toBe('legacy');
    expect(expressionModeForModelingFields(true)).toBe('v2');
  });
});

describe('ShellDialog 厚度字段（唯一 opt-in 调用点）', () => {
  it('默认关：legacy 行为不变（2in 不识别单位：红态、禁提交、零 OP）', async () => {
    mocks.selection = [face('body-1', 7, 11)];
    const { applyOp } = renderDialog();
    const input = typeThickness('2in');

    expect(await screen.findByTestId('expression-field-error')).toBeTruthy();
    expect(input.value).toBe('2in');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByTestId('part-studio-shell-confirm') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('part-studio-shell-confirm'));
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('测试 override 为 true：同一字段走 v2（2in → 50.8mm，载荷保留表达式原文）', async () => {
    mocks.flagOverride = true;
    mocks.selection = [face('body-1', 7, 11)];
    const { applyOp } = renderDialog();
    const input = typeThickness('2in');

    await waitFor(() => expect(input.value).toBe('50.8'));
    expect(input.getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.queryByTestId('expression-field-error')).toBeNull();
    fireEvent.click(screen.getByTestId('part-studio-shell-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    const op = applyOp.mock.calls[0]![0] as unknown as { params: Record<string, unknown> };
    expect(op.params.defaultDistance).toBeCloseTo(50.8, 12);
    expect(op.params.defaultDistanceExpression).toBe('2in');
    expect(op.params.faces).toEqual([{ nodeId: 7, entityId: 11 }]);
  });
});

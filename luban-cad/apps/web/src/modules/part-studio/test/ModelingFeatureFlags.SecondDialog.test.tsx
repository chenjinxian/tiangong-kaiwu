// src/modules/part-studio/test/ModelingFeatureFlags.SecondDialog.test.tsx
//
// Task B-07g：默认关闭的建模字段 v2 开关接入第二个真实对话框
// （HoleDialog 主孔径 `hole-diameter`，kind=length）。
// - 默认（真实常量 false）：字段仍是 legacy 语义——`2in` 的单位后缀不被识别，
//   红态 + 禁用提交 + 零 OP；既有 HoleDialog.test.tsx 行为不变。
// - 测试侧仅在本文件 mock helper override 为 true：同一字段走 v2 单位感知
//   求值，`2in → 50.8 mm`，载荷保留表达式原文 `diameterExpression: '2in'`。
// 生产常量/模块无可变状态；override 不触达 RPC/后端（getSketch 为本地替身，
// 求值器保留真实 shared 实现）。
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeatureOp, FeatureOpResult } from '@luban-cad/shared';

const mocks = vi.hoisted(() => ({
  getSketch: vi.fn(),
  // S3 v2-only：HoleDialog 先经 getSketchDesign 严格判定 v2；缺省 legacy 行。
  getSketchDesign: vi.fn(),
  outputMessage: vi.fn(),
  /** undefined = 按真实常量（false）；true/false = 模拟开关打开/关闭。 */
  flagOverride: undefined as boolean | undefined,
}));

vi.mock('@itwin/core-frontend', () => ({
  IModelApp: { notifications: { outputMessage: mocks.outputMessage } },
  NotifyMessageDetails: class {
    constructor(public priority: unknown, public message: string) {}
  },
  OutputMessagePriority: { Success: 1 },
}));

// 保留真实 shared 求值器（v1/v2 同源），仅替换 RPC 面。
vi.mock('@luban-cad/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@luban-cad/shared')>()),
  LubanFeatureRpcInterface: {
    getClient: () => ({ getSketch: mocks.getSketch, getSketchDesign: mocks.getSketchDesign }),
  },
}));

vi.mock('@common/workspace/use-workspace-ref.js', () => ({
  useWorkspaceRef: () => ({ iTwinId: 'twin-1', iModelId: 'im-1', modelId: 'ps-1' }),
}));

// helper 委托真实实现：override 未设置时行为与生产完全一致；仅测试显式设置时
// 模拟“常量已打开”。ESM 常量本身始终只读。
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
import { HoleDialog } from '../dialogs/HoleDialog.js';

const sketches = [{ id: 'sketch-1', label: '草图 1' }];

function pointEntities(): { entities: unknown[] } {
  return { entities: [{ kind: 'point', id: 1, x: 0, y: 0 }] };
}

function renderDialog(overrides: Partial<React.ComponentProps<typeof HoleDialog>> = {}) {
  const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
  render(
    <HoleDialog
      featureName="孔"
      applyOp={applyOp}
      connectionKey="conn-1"
      sketches={sketches}
      {...overrides}
    />,
  );
  return { applyOp };
}

/** 选中草图点 1：满足孔位必填，确认按钮的禁用只反映表达式合法性。 */
async function selectFirstPoint(): Promise<void> {
  fireEvent.click(screen.getByTestId('hole-locations-toggle'));
  fireEvent.click(await screen.findByLabelText('点 1'));
}

function typeDiameter(value: string): HTMLInputElement {
  const input = screen.getByTestId('hole-diameter') as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  return input;
}

beforeEach(() => {
  mocks.getSketch.mockReset();
  mocks.getSketchDesign.mockReset();
  mocks.outputMessage.mockReset();
  mocks.flagOverride = undefined;
  mocks.getSketch.mockResolvedValue(pointEntities());
  // S3 v2-only：元素 id 寻址的 unavailable 信封 → W-16 分类为 legacy 行，
  // HoleDialog 走既有 getSketch 孔位候选通道（不伪造 v2 pointIds）。
  mocks.getSketchDesign.mockResolvedValue({
    kind: 'unavailable',
    sketchElementId: '0x20000000042',
    code: 'sketch/not-v2',
  });
});

describe('默认关：HoleDialog 主孔径字段保持 legacy', () => {
  it('开关常量缺省 false；helper 缺省 → legacy', () => {
    expect(MODELING_FIELDS_V2_ENABLED).toBe(false);
    expect(expressionModeForModelingFields()).toBe('legacy');
  });

  it('`2in` 不被 legacy 识别：红态、禁提交、零 OP', async () => {
    const { applyOp } = renderDialog();
    await selectFirstPoint();
    const input = typeDiameter('2in');

    expect(await screen.findByTestId('expression-field-error')).toBeTruthy();
    expect(input.value).toBe('2in');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByRole('button', { name: '确认' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    expect(applyOp).not.toHaveBeenCalled();
  });
});

describe('测试 override 为 true：同一字段走 v2', () => {
  it('`2in → 50.8 mm`，载荷 diameterMm + diameterExpression 原文', async () => {
    mocks.flagOverride = true;
    const { applyOp } = renderDialog();
    await selectFirstPoint();
    const input = typeDiameter('2in');

    await waitFor(() => expect(input.value).toBe('50.8'));
    expect(input.getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.queryByTestId('expression-field-error')).toBeNull();
    await waitFor(() =>
      expect((screen.getByRole('button', { name: '确认' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    const params = (applyOp.mock.calls[0]![0] as unknown as { params: Record<string, unknown> }).params;
    expect(params.diameterMm).toBeCloseTo(50.8, 12);
    expect(params.diameterExpression).toBe('2in');
    expect(params.sketchId).toBe('sketch-1');
    expect(params.pointIds).toEqual([1]);
  });
});

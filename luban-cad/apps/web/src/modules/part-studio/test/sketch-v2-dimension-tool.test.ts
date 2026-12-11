/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07：单尺寸工具（`Sketch.Dimension`）v2 分派/拾取/候选/提交单测
 * （default off；不跑真栈）。
 *
 * 覆盖：
 * - 仅 active v2 design + editor enforce + v2 mode≠off 进入 v2；其余 v1 逐字
 *   不变（v1 候选无 `v2` 字段、无 `applyV2Edit`）；
 * - 单 circle/arc/conic + 放置 → diameter/radius/conicRho；两 vertex →
 *   horizontal；point/point → minimumDistance；line+line → angle；
 * - 候选 `v2.commit` → 一次 `applyV2Edit`，v1 `applyUpdate`/
 *   `applyConstraintValue` 零调用；
 * - 服务端失败保留 picks/值可重试；取消/成功清空；
 * - 单 line + 放置保留拾取等第二实体；单 vertex + 放置清空；
 * - 写目标切换 → 稳定错误 + 退出。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  sourceHashOf,
  type PersistedExpression,
  type SketchDto,
} from '@luban-cad/shared';

const exitToolMock = vi.hoisted(() => vi.fn());

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    public static toolId = '';
    public static iconSpec = '';
    public static namespace = '';
    public get iconSpec(): string { return (this.constructor as typeof Tool).iconSpec; }
    public async run(): Promise<boolean> { return true; }
    public async exitTool(): Promise<void> { exitToolMock(); }
    public async onPostInstall(): Promise<void> { /* noop */ }
    public async onCleanup(): Promise<void> { /* noop */ }
    public async onMouseMotion(_ev: unknown): Promise<void> { /* noop */ }
    public initLocateElements(..._args: unknown[]): void { /* noop */ }
    public requireWriteableTarget(): boolean { return true; }
  }
  class PrimitiveTool extends Tool { /* 生命周期占位 */ }

  return {
    Tool,
    PrimitiveTool,
    IModelApp: {
      tools: { register: vi.fn() },
      notifications: { outputPrompt: vi.fn(), outputMessage: vi.fn() },
      viewManager: undefined,
      accuSnap: undefined,
      locateManager: undefined,
    },
    EventHandled: { Yes: 1, No: 0 },
    NotifyMessageDetails: class {
      public constructor(public priority: unknown, public message: unknown) { /* 可观测 toast */ }
    },
    OutputMessagePriority: { None: 0, Error: 10, Warning: 11, Info: 12 },
  };
});

const systemRef = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('../hooks/useSketchSystem.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/useSketchSystem.js')>()),
  getSketchSystem: () => systemRef.current,
}));

import { IModelApp } from '@itwin/core-frontend';
import type { SketchDimensionCandidate } from '../tools/sketch/sketch-tool-events.js';
import { sketchToolEvents } from '../tools/sketch/sketch-tool-events.js';
import { SketchDimensionTool } from '../tools/sketch/SketchDimensionTool.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import {
  ACTIVE_SKETCH_ID,
  OTHER_SKETCH_ID,
  click,
  fakeDimensionSystem,
  v1Sketch,
} from './sketch-v2-dimension-fixtures.js';

function notifyMessages(): unknown[] {
  return vi.mocked(IModelApp.notifications.outputMessage).mock.calls.map(
    (call) => (call[0] as { message?: unknown }).message,
  );
}

async function start(system: Record<string, unknown> | undefined): Promise<SketchDimensionTool> {
  systemRef.current = system;
  const tool = new SketchDimensionTool();
  await tool.onPostInstall();
  return tool;
}

function captureCandidates(): { readonly candidates: SketchDimensionCandidate[]; readonly off: () => void } {
  const candidates: SketchDimensionCandidate[] = [];
  const off = sketchToolEvents.on('dimensionCandidate', (candidate) => candidates.push(candidate));
  return { candidates, off };
}

beforeEach(() => {
  exitToolMock.mockClear();
  vi.mocked(IModelApp.notifications.outputPrompt).mockClear();
  vi.mocked(IModelApp.notifications.outputMessage).mockClear();
  usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH_ID);
});

afterEach(() => {
  // 清掉等待中的工具订阅与拾取（防跨用例陈旧监听）。
  sketchToolEvents.emit('dimensionPopupClosed');
  usePartStudioStore.getState().exitSketch();
  systemRef.current = undefined;
});

describe('C2-W07：尺寸工具 v2 分派', () => {
  it('enforce + v2 设计 → v2；editor off/shadow、mode off、无 v2 设计 → v1', async () => {
    const v2 = await start(fakeDimensionSystem().system);
    expect(v2.isV2DimensionMode).toBe(true);
    await v2.onCleanup();

    const variants = [
      fakeDimensionSystem({ editor: 'off' }).system,
      fakeDimensionSystem({ editor: 'shadow' }).system,
      fakeDimensionSystem({ mode: 'off' }).system,
      fakeDimensionSystem({ includeDesign: false, v1: v1Sketch() }).system,
    ];
    for (const system of variants) {
      const tool = await start(system);
      expect(tool.isV2DimensionMode).toBe(false);
      await tool.onCleanup();
    }
  });

  it('v1 路径逐字回归：line + 放置 → length 候选（无 v2 字段、无 applyV2Edit）', async () => {
    const fake = fakeDimensionSystem({ includeDesign: false, v1: v1Sketch() });
    const tool = await start(fake.system);
    expect(tool.isV2DimensionMode).toBe(false);
    const { candidates, off } = captureCandidates();
    try {
      await click(tool, 5, 0.01);
      await click(tool, 5, 8);
    } finally {
      off();
    }
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      kind: 'length',
      refs: [3],
      entityIds: [3],
      measuredValue: 10,
    });
    expect(candidates[0]!.v2).toBeUndefined();
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).not.toHaveBeenCalled();
    await tool.onCleanup();
  });

  it('写目标切换（onPostInstall 后）→ 稳定错误 + exitTool，零写', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);
    usePartStudioStore.getState().enterSketch(OTHER_SKETCH_ID);
    await click(tool, 0, 0);
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    const messages = notifyMessages().join('|');
    expect(messages).toContain('web-sketch-dimension-v2/write-target-changed');
    await tool.onCleanup();
  });
});

describe('C2-W07：v2 拾取 → 候选 → 单 applyV2Edit', () => {
  it('两 vertex → horizontal 候选；commit → 单 createConstraint', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);
    const { candidates, off } = captureCandidates();
    try {
      await click(tool, 0, 0);
      await click(tool, 10, 0);
      // 弹层等待期间画布点击被忽略（不产生第二条候选/不消耗拾取）。
      await click(tool, 5, 0);
    } finally {
      off();
    }
    expect(candidates).toHaveLength(1);
    const candidate = candidates[0]!;
    expect(candidate).toMatchObject({
      kind: 'distance',
      refs: [],
      entityIds: [],
      measuredValue: 10,
    });
    expect(candidate.v2).toBeDefined();
    expect(candidate.v2!.unitSuffix).toBe('mm');
    expect(candidate.v2!.steppable).toBe(true);
    // 值弹层确认（horizontal：mm 原样）。
    await expect(candidate.v2!.commit(12)).resolves.toBeUndefined();
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(fake.applyUpdate).not.toHaveBeenCalled();
    expect(fake.applyConstraintValue).not.toHaveBeenCalled();
    const op = fake.requests[0]!.ops[0]!;
    if (op.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(op.dimension).toEqual({
      subfamily: 'horizontal',
      driving: true,
      nominal: { value: 12, unit: 'mm', dimension: { length: 1 } },
    });
    // 关闭弹层 → 拾取清空、工具保持安装。
    sketchToolEvents.emit('dimensionPopupClosed');
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(tool.isV2DimensionMode).toBe(true);
    await tool.onCleanup();
  });

  it('单 circle + 放置 → diameter；单 arc + 放置 → radius；单 conic + 放置 → conicRho（ratio/无步进）', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);

    const diameter = captureCandidates();
    await click(tool, 63, 0);
    await click(tool, 60, 10);
    diameter.off();
    expect(diameter.candidates[0]).toMatchObject({
      kind: 'diameter',
      measuredValue: 6,
    });
    expect(diameter.candidates[0]!.v2!.unitSuffix).toBe('mm');
    await diameter.candidates[0]!.v2!.commit(8);
    const circleOp = fake.requests[0]!.ops[0]!;
    if (circleOp.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(circleOp.dimension).toMatchObject({ subfamily: 'diameter' });
    sketchToolEvents.emit('dimensionPopupClosed');

    const radius = captureCandidates();
    await click(tool, 70 + 5 * Math.cos(Math.PI / 4), 5 * Math.sin(Math.PI / 4));
    await click(tool, 65, 10);
    radius.off();
    expect(radius.candidates[0]).toMatchObject({ kind: 'radius', measuredValue: 5 });
    await radius.candidates[0]!.v2!.commit(4);
    sketchToolEvents.emit('dimensionPopupClosed');

    const rho = captureCandidates();
    await click(tool, 85, 2.5);
    await click(tool, 85, 10);
    rho.off();
    expect(rho.candidates[0]).toMatchObject({ kind: 'distance', measuredValue: 0.5 });
    expect(rho.candidates[0]!.v2!.unitSuffix).toBe('ratio');
    expect(rho.candidates[0]!.v2!.steppable).toBe(false);
    await expect(rho.candidates[0]!.v2!.commit(0.3)).resolves.toBeUndefined();
    const rhoOp = fake.requests[2]!.ops[0]!;
    if (rhoOp.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(rhoOp.dimension).toEqual({
      subfamily: 'conicRho',
      driving: true,
      nominal: { value: 0.3, unit: 'unitless', dimension: {} },
    });
    expect(rhoOp.bindings).toEqual([{ ref: { kind: 'entity', entityId: expect.any(String) }, role: 'rho' }]);
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(3);
    expect(fake.applyUpdate).not.toHaveBeenCalled();
    expect(fake.applyConstraintValue).not.toHaveBeenCalled();
    await tool.onCleanup();
  });

  it('point/point → minimumDistance；parallel line/line → minimumDistance；line+line → angle（度→rad 由弹层）', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);

    const points = captureCandidates();
    await click(tool, 0, 20);
    await click(tool, 3, 24);
    points.off();
    expect(points.candidates[0]).toMatchObject({ kind: 'distance', measuredValue: 5 });
    await points.candidates[0]!.v2!.commit(6);
    sketchToolEvents.emit('dimensionPopupClosed');

    const parallel = captureCandidates();
    await click(tool, 5, 0);
    await click(tool, 5, 5);
    parallel.off();
    expect(parallel.candidates[0]).toMatchObject({ kind: 'distance', measuredValue: 5 });
    await parallel.candidates[0]!.v2!.commit(6);
    sketchToolEvents.emit('dimensionPopupClosed');

    const angle = captureCandidates();
    await click(tool, 5, 0);
    await click(tool, 5, 3);
    angle.off();
    expect(angle.candidates[0]).toMatchObject({ kind: 'angle', measuredValue: expect.closeTo(45, 9) });
    // 值弹层确认：输入 60° → 契约弧度。
    await angle.candidates[0]!.v2!.commit((60 * Math.PI) / 180);
    const angleOp = fake.requests[2]!.ops[0]!;
    if (angleOp.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(angleOp.dimension).toEqual({
      subfamily: 'angle',
      driving: true,
      branch: 'acute',
      nominal: { value: (60 * Math.PI) / 180, unit: 'rad', dimension: { angle: 1 } },
    });
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(3);
    await tool.onCleanup();
  });

  it('服务端失败保留 picks/值可重试；本地失败文案含稳定码；重试成功', async () => {
    const fake = fakeDimensionSystem({ failTimes: 1 });
    const tool = await start(fake.system);
    const { candidates, off } = captureCandidates();
    await click(tool, 0, 0);
    await click(tool, 10, 0);
    off();
    const candidate = candidates[0]!;

    const firstError = await candidate.v2!.commit(10);
    expect(firstError).toBeTypeOf('string');
    expect(firstError).toContain('sketch/edit-batch-invalid');
    expect(tool.pickedV2Targets).toHaveLength(2);

    await expect(candidate.v2!.commit(10)).resolves.toBeUndefined();
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(tool.pickedV2Targets).toHaveLength(2);
    sketchToolEvents.emit('dimensionPopupClosed');
    expect(tool.pickedV2Targets).toHaveLength(0);
    await tool.onCleanup();
  });

  it('Phase A off（缺省）：候选不带 expression 通道（v2 载荷逐字不变）', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);
    const { candidates, off } = captureCandidates();
    try {
      await click(tool, 0, 0);
      await click(tool, 10, 0);
    } finally {
      off();
    }
    expect(candidates[0]!.v2!.expression).toBeUndefined();
    await expect(candidates[0]!.v2!.commit(10)).resolves.toBeUndefined();
    const op = fake.requests[0]!.ops[0]!;
    if (op.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(op.dimension).toEqual({
      subfamily: 'horizontal',
      driving: true,
      nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
    });
    await tool.onCleanup();
  });

  it('Phase A enforce：候选带表达式通道；createConstraint dimension 携 sourceHash metadata', async () => {
    const fake = fakeDimensionSystem({ dimensionExpression: 'enforce' });
    const tool = await start(fake.system);
    const { candidates, off } = captureCandidates();
    try {
      await click(tool, 0, 0);
      await click(tool, 10, 0);
    } finally {
      off();
    }
    const channel = candidates[0]!.v2!.expression;
    expect(channel).toBeDefined();
    expect(channel!.subfamily).toBe('horizontal');
    expect(channel!.existing).toBeUndefined();

    const expression: PersistedExpression = {
      text: '#len * 2',
      parserVersion: 1,
      sourceHash: sourceHashOf('#len * 2'),
      expectedDimension: { length: 1 },
      defaultUnit: 'mm',
    };
    await expect(channel!.commit(20, expression)).resolves.toBeUndefined();
    const op = fake.requests[0]!.ops[0]!;
    if (op.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(op.dimension).toEqual({
      subfamily: 'horizontal',
      driving: true,
      nominal: { value: 20, unit: 'mm', dimension: { length: 1 } },
      expression,
    });
    await tool.onCleanup();
  });

  it('Phase A enforce：后端表达式失败按稳定 code/path/reason 呈现（不直出中文）', async () => {
    const fake = fakeDimensionSystem({
      dimensionExpression: 'enforce',
      failTimes: 1,
      failure: {
        ok: false,
        code: 'sketch/edit-batch-invalid',
        error: 'expression stale',
        diagnostics: [{
          code: 'sketch/invalid-dimension',
          message: 'expressionStale',
          path: 'sketchEditRequest.ops[0].dimension.expression',
          details: { kind: 'expressionStale', expressionCode: 'unknownVariable' },
        }],
      },
    });
    const tool = await start(fake.system);
    const { candidates, off } = captureCandidates();
    try {
      await click(tool, 0, 0);
      await click(tool, 10, 0);
    } finally {
      off();
    }
    const expression: PersistedExpression = {
      text: '#len * 2',
      parserVersion: 1,
      sourceHash: sourceHashOf('#len * 2'),
      expectedDimension: { length: 1 },
      defaultUnit: 'mm',
    };
    const error = await candidates[0]!.v2!.expression!.commit(20, expression);
    expect(error).toBeTypeOf('string');
    expect(error).toContain('sketch/invalid-dimension');
    expect(error).toContain('sketchEditRequest.ops[0].dimension.expression');
    expect(error).toContain('expressionStale/unknownVariable');
    await tool.onCleanup();
  });

  it('commit 时可用性丢失（mode off）→ 零写 + 稳定错误文案', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);
    const { candidates, off } = captureCandidates();
    await click(tool, 0, 0);
    await click(tool, 10, 0);
    off();
    const system = fake.system as { sketchV2Mode: string };
    system.sketchV2Mode = 'off';
    const error = await candidates[0]!.v2!.commit(10);
    expect(error).toContain('web-sketch-dimension-v2/not-v2');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    await tool.onCleanup();
  });

  it('单 line + 放置：提示需要第二实体并保留拾取；单 vertex + 放置：清空拾取', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);

    const line = captureCandidates();
    await click(tool, 5, 0);
    await click(tool, 5, 10);
    line.off();
    expect(line.candidates).toHaveLength(0);
    expect(tool.pickedV2Targets).toHaveLength(1);

    // 右键取消进行中的拾取（工具保持安装）。
    await tool.onResetButtonUp({} as never);
    expect(tool.pickedV2Targets).toHaveLength(0);

    const point = captureCandidates();
    await click(tool, 0, 0);
    await click(tool, 20, 20);
    point.off();
    expect(point.candidates).toHaveLength(0);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    await tool.onCleanup();
  });

  it('重复拾取 → 提示且不产生第二次候选', async () => {
    const fake = fakeDimensionSystem();
    const tool = await start(fake.system);
    const { candidates, off } = captureCandidates();
    await click(tool, 5, 0);
    await click(tool, 5, 0.02);
    off();
    expect(candidates).toHaveLength(0);
    expect(tool.pickedV2Targets).toHaveLength(1);
    const messages = notifyMessages().join('|');
    expect(messages.length).toBeGreaterThan(0);
    await tool.onCleanup();
  });
});

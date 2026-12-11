/**
 * K10 v2 SK Normal constraint tool 接线单测（default off / 不注册 / gated）。
 *
 * 覆盖：
 * - `Sketch.Constraint.Normal` toolId 存在但 `registerSketchConstraintTools`
 *   **不注册**；ribbon 入口 capability `sketchNormal` 仍 gated；
 * - 可用性失败 post-install fail-closed 退出；
 * - line + fitSpline 两次拾取 → 恰好一次 createConstraint normal（entity
 *   bindings，无 continuity），不触达 legacy `applyUpdate`；
 * - ghost 预览（显式共享端点 + 精确切向才画；natural N=2/3/4 均支持）；
 * - 无关系/歧义/A1 拒绝（closed/单侧导/重复点）→ 零写 + 清拾取；
 *   右键/Esc 取消零写；
 * - 写目标 pin 切换 → 退出 + 零写。
 *
 * 真实 pointer/Dynamics 视觉归隔离真栈；本文件不伪造真栈证据。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';

const registerMock = vi.hoisted(() => vi.fn());
const exitToolMock = vi.hoisted(() => vi.fn());

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    static toolId = '';
    static iconSpec = '';
    static namespace = '';
    public get iconSpec(): string { return (this.constructor as typeof Tool).iconSpec; }
    public get isDynamicsStarted(): boolean { return true; }
    public async run(): Promise<boolean> { return true; }
    public async exitTool(): Promise<void> { exitToolMock(); }
    public async onPostInstall(): Promise<void> { /* noop */ }
    public async onCleanup(): Promise<void> { /* noop */ }
    public async onMouseMotion(_ev: unknown): Promise<void> { /* noop */ }
    public beginDynamics(): void { /* noop */ }
    public endDynamics(): void { /* noop */ }
    public initLocateElements(..._args: unknown[]): void { /* noop */ }
    public requireWriteableTarget(): boolean { return true; }
  }
  class PrimitiveTool extends Tool { /* 生命周期占位 */ }

  return {
    Tool,
    PrimitiveTool,
    IModelApp: {
      tools: { register: registerMock },
      notifications: {
        outputPrompt: vi.fn(),
        outputMessage: vi.fn(),
        setToolAssistance: vi.fn(),
      },
      viewManager: { selectedView: undefined, getFirstOpenView: () => undefined },
      accuSnap: undefined,
      locateManager: undefined,
    },
    EventHandled: { Yes: 1, No: 0 },
    GraphicType: { WorldOverlay: 1 },
    NotifyMessageDetails: class {
      public constructor(public priority: unknown, public message: unknown) { /* 可观测 toast */ }
    },
    OutputMessagePriority: { None: 0, Error: 10, Warning: 11, Info: 12 },
    ToolAssistance: {
      inputsLabel: '',
      createInstruction: (...args: unknown[]) => args,
      createKeyboardInstruction: (...args: unknown[]) => args,
      createSection: (...args: unknown[]) => args,
      createInstructions: (...args: unknown[]) => args,
    },
    ToolAssistanceImage: { Keyboard: 0, LeftClick: 1, RightClick: 2 },
    ToolAssistanceInputMethod: { Both: 0, Mouse: 1, Touch: 2 },
  };
});

const systemRef = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('../hooks/useSketchSystem.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/useSketchSystem.js')>()),
  getSketchSystem: () => systemRef.current,
}));

import { Point3d } from '@itwin/core-geometry';
import { EventHandled, IModelApp } from '@itwin/core-frontend';
import type { BeButtonEvent, DynamicsContext } from '@itwin/core-frontend';
import {
  createSketchEditBatch,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  SketchNormalConstraintTool,
} from '../tools/sketch/SketchNormalConstraintTool.js';
import type {
  NormalPick,
  SketchNormalWriteSystem,
} from '../tools/sketch/sketch-normal-constraint-logic.js';
import {
  clearSketchToolFeedback,
  getSketchToolFeedback,
} from '../tools/sketch/sketch-tool-feedback.js';
import { registerSketchConstraintTools } from '../tools/sketch/SketchAddConstraintTool.js';
import { SKETCH_RIBBON_TOOLS } from '../ribbon/sketch-tools.js';
import { TOOL_CAPABILITIES } from '../internal/capabilities.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';
import {
  cid,
  k10DesignFixture,
  K10_FIT_SPLINE_ID,
  K10_LINE_ID,
  type K10DesignOptions,
} from './sketch-k10-fixtures.js';

const ACTIVE_SKETCH_ID = 'sketch-element-1';

function fakeSystem(
  options: K10DesignOptions & {
    readonly includeDesign?: boolean;
    readonly activeSketchId?: string;
    readonly editorMode?: 'off' | 'shadow' | 'enforce';
    readonly failOutcome?: boolean;
  } = {},
): {
  system: SketchNormalWriteSystem;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
} {
  const fixture = k10DesignFixture(options);
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(fixture.read, { batchId: 'normal-tool-test' });
    input(builder);
    builder.build();
    if (options.failOutcome) {
      return {
        ok: false,
        code: 'sketch/entity-kind-unsupported',
        error: 'sketch/entity-kind-unsupported @ ops[0]',
      } satisfies SketchV2EditOutcome;
    }
    return {
      ok: true,
      sketchId: fixture.read.sketchId,
      sketchRevision: fixture.read.sketchRevision + 1,
      designHash: `sha256:${'e'.repeat(64)}`,
      journalSeq: fixture.read.journalSeq + 1,
      idMap: [{ draftKey: 'normal', stableId: cid(81) as never, kind: 'constraint' }],
      mergedIdMap: new Map(),
    } satisfies SketchV2EditOutcome;
  });
  const applyUpdate = vi.fn();
  const system = {
    sketchV2Mode: 'enforce',
    sketchV2EditorMode: options.editorMode ?? 'enforce',
    ...(options.includeDesign === false
      ? {}
      : { v2Design: { design: fixture.read, activeSketchId: options.activeSketchId ?? ACTIVE_SKETCH_ID } }),
    applyV2Edit,
    applyUpdate,
  } as unknown as SketchNormalWriteSystem;
  return { system, applyV2Edit, applyUpdate };
}

class TestableNormalTool extends SketchNormalConstraintTool {
  public setPicks(picks: readonly NormalPick[]): void {
    this._picks = [...picks];
  }
}

function dataEvent(local: SketchPoint2): BeButtonEvent {
  return {
    viewPoint: { x: local.u, y: local.v },
    point: Point3d.create(local.u, local.v, 0),
    isDoubleClick: false,
  } as unknown as BeButtonEvent;
}

async function startTool(
  options: Parameters<typeof fakeSystem>[0] = {},
): Promise<{
  tool: TestableNormalTool;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
}> {
  const fake = fakeSystem(options);
  systemRef.current = fake.system;
  const tool = new TestableNormalTool();
  await tool.onPostInstall();
  return { tool, ...fake };
}

async function click(tool: TestableNormalTool, point: SketchPoint2): Promise<void> {
  await tool.onDataButtonDown(dataEvent(point));
}

function dynamicContext(): {
  context: DynamicsContext;
  builders: Array<{ addLineString: ReturnType<typeof vi.fn> }>;
} {
  const builders: Array<{ addLineString: ReturnType<typeof vi.fn> }> = [];
  const context = {
    createGraphic: () => {
      const builder = {
        addLineString: vi.fn(),
        setSymbology: vi.fn(),
        finish: () => ({}),
      };
      builders.push(builder);
      return builder;
    },
    addGraphic: vi.fn(),
  } as unknown as DynamicsContext;
  return { context, builders };
}

const LINE_PICK_POINT: SketchPoint2 = { u: 5, v: 0.05 };
const FIT_SPLINE_PICK_POINT: SketchPoint2 = { u: 4, v: 1.05 };

beforeEach(() => {
  registerMock.mockClear();
  exitToolMock.mockClear();
  clearSketchToolFeedback();
  vi.mocked(IModelApp.notifications.outputMessage).mockClear();
  usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH_ID);
});

afterEach(() => {
  clearSketchToolFeedback();
  usePartStudioStore.getState().exitSketch();
  systemRef.current = undefined;
});

describe('默认 off / 不注册 / capability 仍 gated', () => {
  it('Sketch.Constraint.Normal toolId 存在，但 registerSketchConstraintTools 不注册本工具', () => {
    expect(SketchNormalConstraintTool.toolId).toBe('Sketch.Constraint.Normal');
    registerSketchConstraintTools();
    const registered = registerMock.mock.calls.map((call) => call[0] as { toolId?: string });
    expect(registered.length).toBeGreaterThan(0);
    expect(registered.some((entry) => entry.toolId === 'Sketch.Constraint.Normal')).toBe(false);
    expect(registered).not.toContain(SketchNormalConstraintTool);
  });

  it('ribbon 入口仍指向 sketchNormal capability，且 capability 仍 gated', () => {
    const entry = SKETCH_RIBBON_TOOLS.flatMap(
      (tool) => (tool.id === 'Sketch.Constraint.Coincident' ? (tool.dropdownItems ?? []) : []),
    ).find((item) => item.id === 'Sketch.Constraint.Normal');
    expect(entry?.capability).toBe('sketchNormal');
    expect(TOOL_CAPABILITIES.sketchNormal).toBe('gated');
  });
});

describe('可用性 / 预览 ghost', () => {
  it('editor shadow post-install → fail-closed（notify + exit，零写）', async () => {
    const { system, applyV2Edit } = fakeSystem({ editorMode: 'shadow' });
    systemRef.current = system;
    const tool = new TestableNormalTool();

    await tool.onPostInstall();

    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });

  it.each([
    ['natural N=2', [{ x: 0, y: 0 }, { x: 8, y: 2 }]],
    ['natural N=3', [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }]],
    [
      'natural N=4',
      [
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 5, y: -1 },
        { x: 8, y: 0 },
      ],
    ],
  ] as const)('%s：两次拾取后 Dynamics ghost（高亮 + 2 条切线方向，共 4 条）', async (_label, points) => {
    const { tool } = await startTool({ sharedStart: true, fitSplinePoints: [...points] });
    tool.setPicks([
      { entityId: K10_LINE_ID, kind: 'line' },
      { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' },
    ]);

    const { context, builders } = dynamicContext();
    tool.onDynamicFrame(dataEvent(LINE_PICK_POINT), context);

    expect(builders).toHaveLength(1);
    // line + fitSpline 高亮 + 2 条 ghost 短线（切向/线方向）。
    expect(builders[0]!.addLineString).toHaveBeenCalledTimes(4);
  });

  it('关系不支持：只高亮、不画 ghost（不显示假状态）', async () => {
    const { tool } = await startTool({ fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }] });
    tool.setPicks([
      { entityId: K10_LINE_ID, kind: 'line' },
      { entityId: K10_FIT_SPLINE_ID, kind: 'fitSpline' },
    ]);

    const { context, builders } = dynamicContext();
    tool.onDynamicFrame(dataEvent(LINE_PICK_POINT), context);

    expect(builders[0]!.addLineString).toHaveBeenCalledTimes(2);
  });
});

describe('拾取 / 提交', () => {
  it('line + fitSpline（共享端点、natural N=2）：恰好一次 createConstraint normal', async () => {
    const { tool, applyV2Edit, applyUpdate } = await startTool({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
    });
    await click(tool, LINE_PICK_POINT);
    expect(tool.pickedTargets).toHaveLength(1);
    expect(applyV2Edit).not.toHaveBeenCalled();

    await click(tool, FIT_SPLINE_PICK_POINT);
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(applyUpdate).not.toHaveBeenCalled();
    expect(tool.pickedTargets).toHaveLength(0);

    const fixture = k10DesignFixture({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
    });
    const builder = createSketchEditBatch(fixture.read, { batchId: 'assert-normal-tool' });
    (applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void)(builder);
    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createConstraint');
    if (op.kind !== 'createConstraint') return;
    expect(op.constraintKind).toBe('normal');
    expect(op.bindings).toEqual([
      { ref: { kind: 'entity', entityId: K10_LINE_ID }, role: 'target' },
      { ref: { kind: 'entity', entityId: K10_FIT_SPLINE_ID }, role: 'target' },
    ]);
    expect(op.continuity).toBeUndefined();
  });

  it.each([
    {
      label: 'natural N=3',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
      fitPick: { u: 4, v: 1.05 },
    },
    {
      label: 'natural N=4',
      points: [
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 5, y: -1 },
        { x: 8, y: 0 },
      ],
      fitPick: { u: 2, v: 1.05 },
    },
  ])('共享端点 + $label：两次拾取后恰好一次 createConstraint normal', async ({ points, fitPick }) => {
    const { tool, applyV2Edit, applyUpdate } = await startTool({
      sharedStart: true,
      fitSplinePoints: points,
    });
    await click(tool, LINE_PICK_POINT);
    await click(tool, fitPick);

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(applyUpdate).not.toHaveBeenCalled();
    expect(tool.pickedTargets).toHaveLength(0);
  });

  it('coincident end + clamped N=3：通过并提交', async () => {
    const { tool, applyV2Edit } = await startTool({
      coincidence: 'end',
      startDerivative: { x: 4, y: 2 },
      endDerivative: { x: 4, y: -2 },
    });
    await click(tool, LINE_PICK_POINT);
    await click(tool, FIT_SPLINE_PICK_POINT);
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['无共享/无 coincidence', {}],
    ['closed fitSpline', { sharedStart: true, closed: true }],
    ['单侧导数', { sharedStart: true, startDerivative: { x: 4, y: 2 } }],
    ['相邻重复拟合点', { sharedStart: true, fitSplinePoints: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 1 }, { x: 8, y: 0 }] }],
    ['端点歧义', { sharedStart: true, sharedEnd: true, fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }] }],
  ] as const)('%s → 零写、清拾取、本地化报错', async (_label, options) => {
    const { tool, applyV2Edit, applyUpdate } = await startTool(options);
    await click(tool, LINE_PICK_POINT);
    await click(tool, FIT_SPLINE_PICK_POINT);

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(applyUpdate).not.toHaveBeenCalled();
    expect(tool.pickedTargets).toHaveLength(0);
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalledTimes(1);
  });

  it('服务端拒收：透出稳定错误、清拾取、零二次写', async () => {
    const { tool, applyV2Edit } = await startTool({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
      failOutcome: true,
    });
    await click(tool, LINE_PICK_POINT);
    await click(tool, FIT_SPLINE_PICK_POINT);

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.pickedTargets).toHaveLength(0);
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });

  it('同实体重复拾取：拒收、不消耗状态、零写', async () => {
    const { tool, applyV2Edit } = await startTool({
      sharedStart: true,
      fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }],
    });
    await click(tool, LINE_PICK_POINT);
    await click(tool, LINE_PICK_POINT);
    expect(tool.pickedTargets).toHaveLength(1);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });
});

describe('取消 / 写目标 pin', () => {
  it('右键/Esc 取消拾取：零写、工具存活', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, LINE_PICK_POINT);
    expect(tool.pickedTargets).toHaveLength(1);

    const handled = await tool.onResetButtonUp({} as never);
    expect(handled).toBe(EventHandled.Yes);
    expect(tool.pickedTargets).toHaveLength(0);

    await click(tool, LINE_PICK_POINT);
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tool.pickedTargets).toHaveLength(0);

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).not.toHaveBeenCalled();
  });

  it('onCleanup 清空反馈与拾取', async () => {
    const { tool } = await startTool();
    await click(tool, LINE_PICK_POINT);
    expect(getSketchToolFeedback()?.toolId).toBe(SketchNormalConstraintTool.toolId);
    await tool.onCleanup();
    expect(getSketchToolFeedback()).toBeUndefined();
    expect(tool.pickedTargets).toHaveLength(0);
  });

  it('启动后切换草图：下一次拾取 fail-closed、退出工具、零写', async () => {
    const first = await startTool({ sharedStart: true, fitSplinePoints: [{ x: 0, y: 0 }, { x: 8, y: 2 }] });
    const otherSketchId = 'sketch-element-2';
    const second = fakeSystem({ activeSketchId: otherSketchId });
    systemRef.current = second.system;
    usePartStudioStore.getState().enterSketch(otherSketchId);

    await click(first.tool, LINE_PICK_POINT);

    expect(first.applyV2Edit).not.toHaveBeenCalled();
    expect(second.applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });
});

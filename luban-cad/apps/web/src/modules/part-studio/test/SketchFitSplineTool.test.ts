/**
 * K10 v2 SK fitSpline tool 接线单测（default off / 不注册）。
 *
 * 覆盖：
 * - `Sketch.FitSpline` toolId 存在但 `registerSketchTools` **不注册**，ribbon
 *   无该 toolId 入口（无产品启用）；
 * - 可用性失败 post-install fail-closed 退出；
 * - 多点单击 + 双击/右键结束；预览只复用 shared A1 采样；
 * - 提交恰好一次 `applyV2Edit` / 单个 createEntity fitSpline（open/natural），
 *   不触达 legacy `applyUpdate`；
 * - 不足 2 点/重复/非有限 fail-closed 零写；Esc/右键取消零写；
 * - 写目标 pin：启动后切换草图 → 退出 + 零写。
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

import {
  FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
  type SketchEditIdMapEntryV2,
} from '@luban-cad/shared';
import { Point3d } from '@itwin/core-geometry';
import { EventHandled, IModelApp } from '@itwin/core-frontend';
import type { BeButtonEvent, DynamicsContext } from '@itwin/core-frontend';
import {
  createSketchEditBatch,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import type { SketchFitSplineWriteSystem } from '../tools/sketch/sketch-fit-spline-logic.js';
import { SketchFitSplineTool } from '../tools/sketch/SketchFitSplineTool.js';
import {
  clearSketchToolFeedback,
  getSketchToolFeedback,
} from '../tools/sketch/sketch-tool-feedback.js';
import { registerSketchTools } from '../tools/sketch/SketchCreateTool.js';
import { SKETCH_RIBBON_TOOLS } from '../ribbon/sketch-tools.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';
import {
  cid,
  k10DesignFixture,
  type K10DesignOptions,
} from './sketch-k10-fixtures.js';

const ACTIVE_SKETCH_ID = 'sketch-element-1';
const sid = (seed: number): SketchEditIdMapEntryV2['stableId'] =>
  cid(seed) as unknown as SketchEditIdMapEntryV2['stableId'];

function fakeSystem(
  options: K10DesignOptions & {
    readonly includeDesign?: boolean;
    readonly activeSketchId?: string;
    readonly editorMode?: 'off' | 'shadow' | 'enforce';
    readonly failOutcome?: boolean;
  } = {},
): {
  system: SketchFitSplineWriteSystem;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
} {
  const fixture = k10DesignFixture(options);
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(fixture.read, { batchId: 'fit-spline-tool-test' });
    input(builder);
    builder.build();
    if (options.failOutcome) {
      return {
        ok: false,
        code: 'sketch/entity-kind-unsupported',
        error: 'sketch/entity-kind-unsupported @ ops[0]',
      } satisfies SketchV2EditOutcome;
    }
    const idMap: readonly SketchEditIdMapEntryV2[] = [
      { draftKey: 'fit-spline', stableId: sid(71), kind: 'entity' },
    ];
    return {
      ok: true,
      sketchId: fixture.read.sketchId,
      sketchRevision: fixture.read.sketchRevision + 1,
      designHash: `sha256:${'d'.repeat(64)}`,
      journalSeq: fixture.read.journalSeq + 1,
      idMap,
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
  } as unknown as SketchFitSplineWriteSystem;
  return { system, applyV2Edit, applyUpdate };
}

class TestableFitSplineTool extends SketchFitSplineTool {
  public setAnchors(points: readonly SketchPoint2[]): void {
    this._anchors = [...points];
  }
  public get anchors(): readonly SketchPoint2[] {
    return this._anchors;
  }
}

function dataEvent(local: SketchPoint2, isDoubleClick = false): BeButtonEvent {
  return {
    viewPoint: { x: local.u, y: local.v },
    point: Point3d.create(local.u, local.v, 0),
    isDoubleClick,
  } as unknown as BeButtonEvent;
}

async function startTool(
  options: Parameters<typeof fakeSystem>[0] = {},
): Promise<{
  tool: TestableFitSplineTool;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
}> {
  const fake = fakeSystem(options);
  systemRef.current = fake.system;
  const tool = new TestableFitSplineTool();
  await tool.onPostInstall();
  return { tool, ...fake };
}

async function click(tool: TestableFitSplineTool, point: SketchPoint2, isDoubleClick = false): Promise<void> {
  await tool.onDataButtonDown(dataEvent(point, isDoubleClick));
}

function dynamicContext(): {
  context: DynamicsContext;
  builders: Array<{
    addLineString: ReturnType<typeof vi.fn>;
    setSymbology: ReturnType<typeof vi.fn>;
  }>;
} {
  const builders: Array<{
    addLineString: ReturnType<typeof vi.fn>;
    setSymbology: ReturnType<typeof vi.fn>;
  }> = [];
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

const POINTS: readonly SketchPoint2[] = [
  { u: 0, v: 0 },
  { u: 4, v: 1 },
  { u: 8, v: 0 },
];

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

describe('默认 off / 不注册 / 无产品入口', () => {
  it('Sketch.FitSpline toolId 存在，但 registerSketchTools 不注册本工具', () => {
    expect(SketchFitSplineTool.toolId).toBe('Sketch.FitSpline');
    registerSketchTools();
    const registered = registerMock.mock.calls.map((call) => call[0] as { toolId?: string });
    expect(registered.length).toBeGreaterThan(0);
    expect(registered.some((entry) => entry.toolId === 'Sketch.FitSpline')).toBe(false);
    expect(registered).not.toContain(SketchFitSplineTool);
  });

  it('ribbon 无 Sketch.FitSpline 入口（不暴露未完成能力）', () => {
    const ids = SKETCH_RIBBON_TOOLS.flatMap((tool) => [
      tool.id,
      ...(tool.dropdownItems ?? []).map((item) => item.id),
    ]);
    expect(ids).not.toContain('Sketch.FitSpline');
  });
});

describe('可用性 / 预览', () => {
  it('无 v2 设计 post-install → fail-closed（notify + exit，零写）', async () => {
    const { system, applyV2Edit } = fakeSystem({ includeDesign: false });
    systemRef.current = system;
    const tool = new TestableFitSplineTool();

    await tool.onPostInstall();

    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });

  it('3 锚点 + 光标：Dynamics 预览 = shared A1 采样（4 点 → 25 采样点）', async () => {
    const { tool } = await startTool();
    for (const point of POINTS)
      await click(tool, point);
    expect(tool.anchors).toEqual(POINTS);

    const { context, builders } = dynamicContext();
    tool.onDynamicFrame(dataEvent({ u: 5, v: -1 }), context);

    expect(builders).toHaveLength(2); // 曲线 + 拟合点标记
    const curvePoints = builders[0]!.addLineString.mock.calls[0]![0] as Point3d[];
    expect(curvePoints).toHaveLength(3 * FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN + 1);
    expect(curvePoints[0]).toEqual(Point3d.create(0, 0, 0));
    // 标记层：3 个拟合点 × 2 条十字线。
    expect(builders[1]!.addLineString).toHaveBeenCalledTimes(6);
  });

  it('光标与最后一点重复：预览不追加重复点（A1 不产生假曲线）', async () => {
    const { tool } = await startTool();
    await click(tool, POINTS[0]!);
    await click(tool, POINTS[1]!);

    const { context, builders } = dynamicContext();
    tool.onDynamicFrame(dataEvent(POINTS[1]!), context);
    const curvePoints = builders[0]!.addLineString.mock.calls[0]![0] as Point3d[];
    expect(curvePoints).toHaveLength(1 * FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN + 1);
    expect(curvePoints[0]).toEqual(Point3d.create(0, 0, 0));
    expect(curvePoints[curvePoints.length - 1]).toEqual(Point3d.create(4, 1, 0));
  });

  it('非法候选锚点（重复）：A1 拒绝时只画拟合点引导折线', async () => {
    const { tool } = await startTool();
    tool.setAnchors([{ u: 0, v: 0 }, { u: 0, v: 0 }]);
    const { context, builders } = dynamicContext();
    tool.onDynamicFrame(dataEvent({ u: 5, v: 1 }), context);
    const guide = builders[0]!.addLineString.mock.calls[0]![0] as Point3d[];
    expect(guide).toHaveLength(3);
    expect(guide[0]).toEqual(Point3d.create(0, 0, 0));
  });
});

describe('结束 / 提交', () => {
  it('双击结束：恰好一次 createEntity fitSpline（natural/open）；成功后清锚点', async () => {
    const { tool, applyV2Edit, applyUpdate } = await startTool();
    for (const point of POINTS)
      await click(tool, point);
    // 双击事件不追加点（双击第一击已落点）。
    await click(tool, { u: 99, v: 99 }, true);

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(applyUpdate).not.toHaveBeenCalled();
    expect(tool.anchors).toHaveLength(0);

    const fixture = k10DesignFixture();
    const builder = createSketchEditBatch(fixture.read, { batchId: 'assert-fit-spline' });
    (applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void)(builder);
    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
      closed: false,
    });
    expect(op.entityClass).toBe('normal');
  });

  it('右键 Confirm spline：结束于已放拟合点（光标点不追加）', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, POINTS[0]!);
    await click(tool, POINTS[1]!);

    const handled = await tool.onResetButtonUp({} as never);
    expect(handled).toBe(EventHandled.Yes);
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.anchors).toHaveLength(0);

    const fixture = k10DesignFixture();
    const builder = createSketchEditBatch(fixture.read, { batchId: 'assert-right-click' });
    (applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void)(builder);
    const op = builder.build().ops[0]!;
    expect(op.kind === 'createEntity' && op.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }],
      closed: false,
    });
  });

  it('construction 模式：entityClass=construction', async () => {
    const { tool, applyV2Edit } = await startTool();
    usePartStudioStore.getState().toggleSketchConstruction();
    await click(tool, POINTS[0]!);
    await click(tool, POINTS[1]!);
    await tool.onResetButtonUp({} as never);

    const fixture = k10DesignFixture();
    const builder = createSketchEditBatch(fixture.read, { batchId: 'assert-construction' });
    (applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void)(builder);
    const op = builder.build().ops[0]!;
    expect(op.kind === 'createEntity' && op.entityClass).toBe('construction');
  });

  it('服务端拒收：透出稳定错误、清锚点、零二次写', async () => {
    const { tool, applyV2Edit } = await startTool({ failOutcome: true });
    await click(tool, POINTS[0]!);
    await click(tool, POINTS[1]!);
    await click(tool, POINTS[2]!);
    await click(tool, { u: 9, v: 1 }, true);

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.anchors).toHaveLength(0);
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });

  it('不足 2 点双击：零写、清锚点、本地化报错', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, POINTS[0]!);
    await click(tool, POINTS[0]!, true);

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(tool.anchors).toHaveLength(0);
    const message = vi.mocked(IModelApp.notifications.outputMessage).mock.calls[0]![0] as { message?: string };
    expect(message.message).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineTooFewPoints'));
  });
});

describe('取消 / 零写', () => {
  it('双击不足 2 点 / 右键不足 2 点 / Esc：零写、清锚点、工具存活', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, POINTS[0]!);
    await tool.onResetButtonUp({} as never);
    expect(tool.anchors).toHaveLength(0);

    await click(tool, POINTS[0]!);
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tool.anchors).toHaveLength(0);

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).not.toHaveBeenCalled();
  });

  it('重复落点/非有限落点被拒收（不产生相邻重复）', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, POINTS[0]!);
    await click(tool, POINTS[0]!);
    expect(tool.anchors).toHaveLength(1);

    await click(tool, { u: Number.NaN, v: 0 });
    expect(tool.anchors).toHaveLength(1);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });

  it('onCleanup 清空反馈与锚点', async () => {
    const { tool } = await startTool();
    await click(tool, POINTS[0]!);
    expect(getSketchToolFeedback()?.toolId).toBe(SketchFitSplineTool.toolId);
    await tool.onCleanup();
    expect(getSketchToolFeedback()).toBeUndefined();
    expect(tool.anchors).toHaveLength(0);
  });
});

describe('写目标 pin', () => {
  it('启动后切换草图：下一次落点 fail-closed、退出工具、零写', async () => {
    const first = await startTool();
    const otherSketchId = 'sketch-element-2';
    const second = fakeSystem({ activeSketchId: otherSketchId });
    systemRef.current = second.system;
    usePartStudioStore.getState().enterSketch(otherSketchId);

    await click(first.tool, POINTS[0]!);

    expect(first.applyV2Edit).not.toHaveBeenCalled();
    expect(second.applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });
});

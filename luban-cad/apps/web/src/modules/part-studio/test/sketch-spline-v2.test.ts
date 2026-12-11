/**
 * C2-W04 SPLINE（2026-12-09）：既有 `Sketch.Spline`（同一 toolId / 同一工具类）
 * 在 active v2 design + `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`
 * 下创建 fitSpline；v1 design / editor off·shadow / v2 mode off 保持既有 4 点
 * v1 样条路径逐字不变。
 *
 * 覆盖：
 * - 多点单击 + 双击/右键结束：一次 `applyV2Edit` / 单 `createEntity` fitSpline
 *   （open、natural、无端点导数），2..N 点、construction 透传、成功后清空；
 * - 不足 2 点/相邻重复/非有限/超上限/closed → fail-closed 零写（closed 复用
 *   K10 校验器）；
 * - 服务端拒收/传输异常：零写且保留全部拟合点可重试；
 * - 写目标 pin / 设计身份 / 安装后帧变化：零写；失败码复用 K10
 *   `web-sketch-fit-spline/*`；
 * - v1 design / editor off / v2 mode off：仅既有 `applyUpdate`，payload 逐字一致；
 * - Bezier（v2 设计）保持 v1-only：legacy 写门零写，不构造 v2 批次。
 *
 * 本文件不伪造真栈/UI/undo/冷开证据（本轮按指令未运行）。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';

const exitToolMock = vi.hoisted(() => vi.fn());

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    public static toolId = '';
    public static iconSpec = '';
    public static namespace = '';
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
      tools: { register: vi.fn() },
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
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchDto,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import { Point3d } from '@itwin/core-geometry';
import { EventHandled, IModelApp } from '@itwin/core-frontend';
import type { BeButtonEvent, DynamicsContext } from '@itwin/core-frontend';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
  type SketchV2EditorMode,
} from '../internal/sketch-v2-editor.js';
import type { SketchV2Mode } from '../internal/sketch-v2-readsurface.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';
import {
  SketchBezierTool,
  SketchSplineTool,
} from '../tools/sketch/SketchCreateTool.js';
import {
  FIT_SPLINE_MAX_POINTS,
  FIT_SPLINE_MIN_POINTS,
  sampleFitSplinePreview,
  validateFitSplineGeometryForCreate,
} from '../tools/sketch/sketch-fit-spline-logic.js';
import {
  commitSketchSplineV2,
  splineFitStagePromptKey,
} from '../tools/sketch/sketch-spline-v2-logic.js';
import {
  resolveSketchV2WritePlan,
  sketchShapeV2Failure,
  sketchV2CommitFamily,
  sketchV2WriteTargetChangedFailure,
  type SketchV2WriteSystem,
} from '../tools/sketch/sketch-v2-write-logic.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import { k10DesignFixture, k10DesignPayload } from './sketch-k10-fixtures.js';

const ACTIVE_SKETCH_ID = 'sketch-element-1';

const legacySketch: SketchDto = {
  id: 'sk-1',
  entities: [],
  constraints: [],
  solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
};

const rotatedFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 0, y: 1, z: 0 },
  yAxis: { x: -1, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function rotatedDesign(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(k10DesignPayload({ frame: rotatedFrame }));
  if (parsed.kind !== 'v2') throw new Error('rotated fixture must parse as a v2 design');
  return parsed;
}

interface HarnessOptions {
  readonly editor?: SketchV2EditorMode;
  readonly mode?: SketchV2Mode;
  readonly includeDesign?: boolean;
  readonly viewSketchId?: string;
  readonly activeSketch?: SketchDto;
  readonly readBlockedReason?: string;
}

interface Harness {
  readonly system: Record<string, unknown>;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly applyUpdate: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
  failNext(outcome: unknown): void;
  throwNext(error: unknown): void;
}

/** 记录每次 v2 批次；成功/失败均由用例控制（不伪造持久状态）。 */
function makeHarness(options: HarnessOptions = {}): Harness {
  const fixture = k10DesignFixture();
  const requests: SketchEditRequestV2[] = [];
  let nextFailure: { outcome: unknown } | { error: unknown } | undefined;

  const applyV2Edit = vi.fn(async (input: (builder: SketchEditBatchBuilder) => void) => {
    const builder = createSketchEditBatch(fixture.read, { batchId: `spline-tool-${requests.length}` });
    input(builder);
    requests.push(builder.build());

    const failure = nextFailure;
    nextFailure = undefined;
    if (failure !== undefined) {
      if ('error' in failure) throw failure.error;
      return failure.outcome;
    }
    return {
      ok: true,
      sketchId: fixture.read.sketchId,
      sketchRevision: fixture.read.sketchRevision + requests.length,
      designHash: `sha256:${'c'.repeat(64)}`,
      journalSeq: fixture.read.journalSeq + requests.length,
      idMap: [] as SketchEditIdMapEntryV2[],
      mergedIdMap: new Map<string, SketchEditIdMapEntryV2>(),
    } satisfies SketchV2EditOutcome;
  });
  const applyUpdate = vi.fn(async () => ({ ok: true }));
  const system: Record<string, unknown> = {
    sketchV2Mode: options.mode ?? 'enforce',
    sketchV2EditorMode: options.editor ?? 'enforce',
    ...(options.includeDesign === false
      ? {}
      : {
          v2Design: {
            design: fixture.read,
            activeSketchId: options.viewSketchId ?? ACTIVE_SKETCH_ID,
          },
        }),
    ...(options.activeSketch === undefined ? {} : { activeSketch: options.activeSketch }),
    ...(options.readBlockedReason === undefined ? {} : { readBlockedReason: options.readBlockedReason }),
    applyV2Edit,
    applyUpdate,
  };

  return {
    system,
    applyV2Edit,
    applyUpdate,
    requests,
    failNext: (outcome) => { nextFailure = { outcome }; },
    throwNext: (error) => { nextFailure = { error }; },
  };
}

// =============================================================================
// Tool test doubles / events
// =============================================================================

class TestableSpline extends SketchSplineTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public setAnchors(points: readonly SketchPoint2[]): void { this._anchors = [...points]; }
  public callKey(wentDown: boolean, key: string): Promise<unknown> {
    return this.onKeyTransition(wentDown, new KeyboardEvent('keydown', { key }));
  }
}

class TestableBezier extends SketchBezierTool {
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
}

const fakeViewport = {
  viewToNpc: (point: Point3d) => point.clone(),
  npcToWorld: (npc: { x: number; y: number; z: number }) => Point3d.create(npc.x, npc.y, npc.z),
  worldToView: (world: Point3d) => ({ x: world.x, y: world.y }),
};

function dataEvent(local: SketchPoint2, isDoubleClick = false): BeButtonEvent {
  return {
    viewPoint: { x: local.u, y: local.v },
    point: Point3d.create(local.u, local.v, 0),
    viewport: fakeViewport,
    isDoubleClick,
  } as unknown as BeButtonEvent;
}

async function click(tool: TestableSpline, point: SketchPoint2, isDoubleClick = false): Promise<void> {
  await tool.onDataButtonDown(dataEvent(point, isDoubleClick));
}

async function install<T extends { onPostInstall(): Promise<void> }>(tool: T, harness: Harness): Promise<T> {
  systemRef.current = harness.system;
  await tool.onPostInstall();
  return tool;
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

function lastToast(): string {
  const calls = (IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>).mock.calls;
  const details = calls[calls.length - 1]?.[0] as { message?: string } | undefined;
  return details?.message ?? '';
}

function builtRequest(harness: Harness, callIndex = 0): SketchEditRequestV2 {
  // `applyV2Edit` mock 已用产品 builder 构建并记录；这里直接复用记录，避免
  // 再次构造（同批次语义）。
  return harness.requests[callIndex]!;
}

const P0: SketchPoint2 = { u: 0, v: 0 };
const P1: SketchPoint2 = { u: 8, v: 0 };
const P2: SketchPoint2 = { u: 4, v: 1 };

const SPLINE_POINTS: readonly SketchPoint2[] = [P0, { u: 2, v: 1 }, { u: 4, v: 0 }, { u: 6, v: 1 }, P1];

beforeEach(() => {
  vi.unstubAllEnvs();
  exitToolMock.mockClear();
  (IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>).mockClear();
  usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH_ID);
  usePartStudioStore.setState({
    sketch: { ...usePartStudioStore.getState().sketch, constructionMode: false },
  });
});

afterEach(() => {
  usePartStudioStore.getState().exitSketch();
  systemRef.current = undefined;
});

// =============================================================================
// v2 multi-point fitSpline creation
// =============================================================================

describe('C2-W04 SPLINE v2：多点 fitSpline（同一 toolId）', () => {
  it('2 点 + 双击：一次 applyV2Edit / 单 createEntity fitSpline（open/natural）；零 applyUpdate', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);

    await click(tool, P0);
    await click(tool, P1);
    await click(tool, { u: 99, v: 99 }, true); // 双击事件本身不追加点

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(tool.anchors).toEqual([]);

    const request = builtRequest(harness);
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.entityClass).toBe('normal');
    expect(op.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 8, y: 0 }],
      closed: false,
    });
    // natural：不产出端点导数（首切片无导数 UI）。
    expect((op.geometry as { startDerivative?: unknown }).startDerivative).toBeUndefined();
    expect((op.geometry as { endDerivative?: unknown }).endDerivative).toBeUndefined();
  });

  it('成功后保持激活：可继续创建下一形状（第二次批次）', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await click(tool, P1);
    await click(tool, { u: 99, v: 99 }, true);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.anchors).toEqual([]);

    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 10, v: 5 });
    await tool.onResetButtonUp({} as BeButtonEvent);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    const op = builtRequest(harness, 1).ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 10, y: 0 }, { x: 10, y: 5 }],
      closed: false,
    });
    expect(tool.anchors).toEqual([]);
  });

  it('5 点：4 点不自动提交；双击一次提交全部拟合点（多点语义）', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);

    for (const point of SPLINE_POINTS)
      await click(tool, point);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(tool.anchors).toHaveLength(SPLINE_POINTS.length);

    await click(tool, { u: 99, v: 99 }, true);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    const op = builtRequest(harness).ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.geometry).toEqual({
      kind: 'fitSpline',
      points: SPLINE_POINTS.map((point) => ({ x: point.u, y: point.v })),
      closed: false,
    });
    expect(tool.anchors).toEqual([]);
  });

  it('右键 Confirm spline：结束于已放拟合点（光标点不追加）', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await click(tool, P2);

    const handled = await tool.onResetButtonUp({} as BeButtonEvent);

    expect(handled).toBe(EventHandled.Yes);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    const op = builtRequest(harness).ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }],
      closed: false,
    });
    expect(tool.anchors).toEqual([]);
  });

  it('construction 模式：entityClass=construction', async () => {
    usePartStudioStore.setState({
      sketch: { ...usePartStudioStore.getState().sketch, constructionMode: true },
    });
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await click(tool, P1);
    await tool.onResetButtonUp({} as BeButtonEvent);

    const op = builtRequest(harness).ops[0]!;
    expect(op.kind === 'createEntity' && op.entityClass).toBe('construction');
  });

  it('预览：shared A1 采样曲线 + 拟合点标记（不画 Bezier 假曲线）', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await click(tool, P1);

    const { context, builders } = dynamicContext();
    tool.onDynamicFrame(dataEvent(P2), context);

    expect(builders).toHaveLength(2);
    const curveCalls = builders[0]!.addLineString.mock.calls;
    expect(curveCalls).toHaveLength(1);
    const curvePoints = curveCalls[0]![0] as Point3d[];
    // 已放 2 点 + 光标 = 3 个拟合点 → (3-1)*8+1 个采样点（shared A1）。
    expect(curvePoints).toHaveLength(2 * FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN + 1);
    expect(curvePoints[0]).toEqual(Point3d.create(0, 0, 0));
    expect(builders[1]!.addLineString).toHaveBeenCalledTimes(4); // 2 锚点 × 2 十字线
  });
});

// =============================================================================
// Fail closed
// =============================================================================

describe('C2-W04 SPLINE v2：本地/服务端/写目标失败封闭', () => {
  it('不足 2 点：双击/右键零写，K10 fitSplineTooFewPoints', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);

    await click(tool, P0);
    await click(tool, P0, true);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(tool.anchors).toEqual([]);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineTooFewPoints'));

    await click(tool, P0);
    await tool.onResetButtonUp({} as BeButtonEvent);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(tool.anchors).toEqual([]);
  });

  it('相邻重复/非有限落点：拒收且不产生重复点（零写）', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);

    await click(tool, P0);
    await click(tool, P0);
    expect(tool.anchors).toEqual([P0]);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineDuplicatePoints'));

    await click(tool, { u: Number.NaN, v: 0 });
    expect(tool.anchors).toEqual([P0]);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineInvalidPoint'));
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('超过最大拟合点数：稳定拒收零写', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    const maxPoints: SketchPoint2[] = Array.from(
      { length: FIT_SPLINE_MAX_POINTS },
      (_, index) => ({ u: index, v: index % 2 }),
    );
    tool.setAnchors(maxPoints);

    await click(tool, { u: 500, v: 500 });
    expect(tool.anchors).toHaveLength(FIT_SPLINE_MAX_POINTS);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineTooManyPoints'));
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('服务端拒收：零写、保留全部拟合点可重试；重试成功清空', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    for (const point of [P0, P2, P1])
      await click(tool, point);

    harness.failNext({ ok: false, code: 'sketch/base-stale', error: 'base revision is stale' });
    await click(tool, { u: 99, v: 99 }, true);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(lastToast()).toContain('base revision is stale');
    expect(tool.anchors).toEqual([P0, P2, P1]);

    await tool.onResetButtonUp({} as BeButtonEvent);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(tool.anchors).toEqual([]);
  });

  it('传输异常：零写、保留全部拟合点', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await click(tool, P1);

    harness.throwNext(new Error('network down'));
    await click(tool, { u: 99, v: 99 }, true);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(lastToast()).toContain('network down');
    expect(tool.anchors).toEqual([P0, P1]);
  });

  it('工具启动后活动草图切换：零写、退出工具、K10 fitSplineWriteTargetChanged', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);

    usePartStudioStore.getState().enterSketch('sketch-element-2');
    await click(tool, P1);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineWriteTargetChanged'));
  });

  it('设计视图活动身份不匹配（stale view）：零写、保留点、K10 稳定码', async () => {
    const harness = makeHarness({ viewSketchId: 'sketch-element-other' });
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await click(tool, P1);

    await click(tool, { u: 99, v: 99 }, true);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(tool.anchors).toEqual([P0, P1]);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineWriteTargetChanged'));
  });

  it('安装后设计帧变化：拾取帧 ≠ 设计帧 → 零写、保留点、K10 稳定码', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await click(tool, P1);
    harness.system.v2Design = {
      design: rotatedDesign(),
      activeSketchId: ACTIVE_SKETCH_ID,
    };

    await click(tool, { u: 99, v: 99 }, true);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(tool.anchors).toEqual([P0, P1]);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.fitSplineWriteTargetChanged'));
  });

  it('Esc（有拟合点）：零写清空；工具保持存活', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableSpline(), harness);
    await click(tool, P0);
    await tool.callKey(true, 'Escape');
    expect(tool.anchors).toEqual([]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).not.toHaveBeenCalled();
  });
});

// =============================================================================
// v1 regression (payload unchanged)
// =============================================================================

describe('C2-W04 SPLINE v1 回退：4 点边界样条 payload 逐字不变', () => {
  const V1_POINTS: readonly SketchPoint2[] = [
    { u: 0, v: 0 }, // start
    { u: 10, v: 0 }, // end
    { u: 3, v: 3 }, // start handle
    { u: 7, v: 3 }, // end handle
  ];

  it('v1 design：仅 applyUpdate；entities/constraints 与既有 v1 payload 一致', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableSpline(), harness);
    for (const point of V1_POINTS)
      await click(tool, point);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual([{
      kind: 'spline',
      id: 1,
      fitPoints: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      controlPoints: [
        { x: 0, y: 0 },
        { x: 3, y: 3 },
        { x: 7, y: 3 },
        { x: 10, y: 0 },
      ],
      periodic: false,
    }]);
    expect(constraints).toEqual([
      { kind: 'coincident', id: 2, refs: [{ entity: 1, part: 'start' }, { entity: 1, part: 'point', index: 0 }] },
      { kind: 'coincident', id: 3, refs: [{ entity: 1, part: 'end' }, { entity: 1, part: 'point', index: 1 }] },
    ]);
    expect(tool.anchors).toEqual([]);
  });

  it('editor=off + v2 设计在场：仍走 v1 applyUpdate（编辑器开关不改变分派）', async () => {
    const harness = makeHarness({ editor: 'off', activeSketch: legacySketch });
    const tool = await install(new TestableSpline(), harness);
    for (const point of V1_POINTS)
      await click(tool, point);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities] = harness.applyUpdate.mock.calls[0] as [unknown[]];
    expect(entities).toHaveLength(1);
    expect((entities[0] as { kind: string }).kind).toBe('spline');
  });

  it('v2 mode=off + v2 设计在场：仍走 v1 applyUpdate', async () => {
    const harness = makeHarness({ mode: 'off', activeSketch: legacySketch });
    const tool = await install(new TestableSpline(), harness);
    for (const point of V1_POINTS)
      await click(tool, point);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
  });
});

// =============================================================================
// Bezier stays v1-only on v2 designs
// =============================================================================

describe('C2-W04 SPLINE：Bezier 在 v2 设计上 fail-closed（不静默画成 fitSpline）', () => {
  const legacyWriteGate = 'web-sketch-v2/legacy-write-blocked @ sketch:sketch-element-1';

  it('Sketch.Bezier 4 点：不构造 v2 批次；legacy 写门零写', async () => {
    const harness = makeHarness({ readBlockedReason: legacyWriteGate });
    const tool = await install(new TestableBezier(), harness);
    await tool.callCommit([
      { u: 0, v: 0 }, { u: 3, v: 3 }, { u: 7, v: 3 }, { u: 10, v: 0 },
    ]);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toContain('web-sketch-v2/legacy-write-blocked');
  });
});

// =============================================================================
// Pure dispatch / reused failure codes
// =============================================================================

describe('C2-W04 SPLINE：分派与 K10 失败码复用（纯逻辑）', () => {
  function systemWith(overrides: Partial<SketchV2WriteSystem> = {}): SketchV2WriteSystem {
    const fixture = k10DesignFixture();
    return {
      sketchV2Mode: 'enforce',
      sketchV2EditorMode: 'enforce',
      v2Design: { design: fixture.read, activeSketchId: ACTIVE_SKETCH_ID },
      applyV2Edit: vi.fn(),
      ...overrides,
    };
  }

  it('spline 分派：v1 / blocked / v2 三态与 fitSpline 稳定码', () => {
    expect(resolveSketchV2WritePlan(undefined, ACTIVE_SKETCH_ID, 'spline').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(
      systemWith({ sketchV2EditorMode: 'off' }),
      ACTIVE_SKETCH_ID,
      'spline',
    ).kind).toBe('v1');
    expect(resolveSketchV2WritePlan(
      systemWith({ sketchV2Mode: 'off' }),
      ACTIVE_SKETCH_ID,
      'spline',
    ).kind).toBe('v1');
    expect(resolveSketchV2WritePlan(
      systemWith({ v2Design: undefined }),
      ACTIVE_SKETCH_ID,
      'spline',
    ).kind).toBe('v1');

    const mismatch = resolveSketchV2WritePlan(systemWith(), 'other-sketch', 'spline');
    expect(mismatch.kind).toBe('blocked');
    if (mismatch.kind !== 'blocked') throw new Error('expected blocked');
    expect(mismatch.failure.code).toBe('web-sketch-fit-spline/write-target-changed');
    expect(mismatch.failure.messageKey).toBe('partStudio.sketch.create.toasts.fitSplineWriteTargetChanged');

    const missing = resolveSketchV2WritePlan(systemWith(), undefined, 'spline');
    expect(missing.kind).toBe('blocked');
    if (missing.kind !== 'blocked') throw new Error('expected blocked');
    expect(missing.failure.code).toBe('web-sketch-fit-spline/design-not-active');

    const plan = resolveSketchV2WritePlan(systemWith(), ACTIVE_SKETCH_ID, 'spline');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') throw new Error('expected v2');
    expect(plan.frame.origin).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('写目标变化/帧失败稳定码与文案键 = K10 fitSpline 族', () => {
    expect(sketchV2CommitFamily('spline')).toBe('fitSpline');
    const target = sketchV2WriteTargetChangedFailure('spline');
    expect(target.code).toBe('web-sketch-fit-spline/write-target-changed');
    expect(target.messageKey).toBe('partStudio.sketch.create.toasts.fitSplineWriteTargetChanged');
    const frame = sketchShapeV2Failure('spline', 'invalid-frame', 'definition.plane.resolvedFrame', 'bad frame');
    expect(frame.code).toBe('web-sketch-fit-spline/invalid-frame');
    expect(frame.messageKey).toBe('partStudio.sketch.create.toasts.fitSplineInvalidFrame');
    expect(frame.zeroWrite).toBe(true);
  });

  it('closed 拟合样条：复用 K10 校验器 fail-closed（不 clamp/不近似）', () => {
    const result = validateFitSplineGeometryForCreate({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 8, y: 0 }],
      closed: true,
    });
    expect(result).toMatchObject({ ok: false, code: 'web-sketch-fit-spline/closed-unsupported' });
  });

  it('commitSketchSplineV2：直接复用 K10 批次/失败码（不足点/重复点零写）', async () => {
    const harness = makeHarness();
    const system = harness.system as unknown as SketchV2WriteSystem;

    const ok = await commitSketchSplineV2({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      points: [P0, P1],
    });
    expect(ok.ok).toBe(true);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    const op = builtRequest(harness).ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.geometry).toEqual({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 8, y: 0 }],
      closed: false,
    });

    const tooFew = await commitSketchSplineV2({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      points: [{ u: 0, v: 0 }],
    });
    expect(tooFew.ok).toBe(false);
    if (!tooFew.ok) expect(tooFew.failure.code).toBe('web-sketch-fit-spline/too-few-points');
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);

    const duplicate = await commitSketchSplineV2({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      points: [P0, P0],
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.failure.code).toBe('web-sketch-fit-spline/duplicate-points');
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
  });

  it('最小点数与提示键：shared A1 min=2；阶段提示与 K10 同源', () => {
    expect(FIT_SPLINE_MIN_POINTS).toBe(2);
    expect(splineFitStagePromptKey(0)).toBe('partStudio.sketch.create.fitSpline.firstPrompt');
    expect(splineFitStagePromptKey(1)).toBe('partStudio.sketch.create.fitSpline.secondPrompt');
    expect(splineFitStagePromptKey(2)).toBe('partStudio.sketch.create.fitSpline.nextPrompt');
    // 预览采样器与 K10 同源（2 点 natural = 9 点折线）。
    expect(sampleFitSplinePreview([P0, P1])).toHaveLength(FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN + 1);
  });
});

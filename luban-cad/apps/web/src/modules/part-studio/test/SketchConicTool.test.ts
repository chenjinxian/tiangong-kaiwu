/**
 * C13-W1 Conic 工具接线单测（默认构建不注册；build-time enforce 条件注册）。
 *
 * 覆盖：
 * - 默认/缺省 env：`registerSketchTools` **不注册** `Sketch.Conic`（13 工具不变）；
 * - build-time 门（Owner D-C13-1 B）：`VITE_SKETCH_V2_EDITOR=enforce` 且
 *   `VITE_SKETCH_V2_MODE≠off` 才注册（单次、toolId 唯一）；编辑器 shadow/off/
 *   非法、v2 mode off/非法一律不注册；重复调用幂等；
 * - 注册不翻转 capability（`sketchConic` 仍 gated），K10 `Sketch.FitSpline` /
 *   `Sketch.Constraint.Normal` 不被注册；
 * - ribbon entry capability 仍为 `sketchConic` 且 gated；
 * - 第 3 击后进入 rho 确认阶段（保留三点、不提交、预览锁定控制点）；
 * - 确认阶段可编辑 rho；Enter 恰好一次 `applyV2Edit` / 单个 createEntity conic，
 *   不触达 legacy `applyUpdate`；
 * - 非法 rho 保留三锚点并本地化报错；start=end/control 重合/共线 fail-closed
 *   零写；Esc/右键/双击取消零写、清锚点；
 * - 预输入 rho 仍走确认阶段；rho 默认 0.5。
 *
 * 交互态（真实 pointer/Dynamics）归隔离真栈；本文件不伪造真栈证据。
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
      viewManager: { selectedView: undefined },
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
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
} from '@luban-cad/shared';
import { Point3d } from '@itwin/core-geometry';
import { EventHandled, IModelApp } from '@itwin/core-frontend';
import type { BeButtonEvent, DynamicsContext } from '@itwin/core-frontend';
import {
  createSketchEditBatch,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  sampleConicPreview,
  type ConicVertexAttachment,
  type SketchConicWriteSystem,
} from '../tools/sketch/sketch-conic-logic.js';
import { SketchConicTool, type SketchConicPhase } from '../tools/sketch/SketchConicTool.js';
import {
  clearSketchToolFeedback,
  getSketchToolFeedback,
} from '../tools/sketch/sketch-tool-feedback.js';
import { SKETCH_RIBBON_TOOLS } from '../ribbon/sketch-tools.js';
import { TOOL_CAPABILITIES } from '../internal/capabilities.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const sid = (seed: number): SketchEditIdMapEntryV2['stableId'] =>
  cid(seed) as unknown as SketchEditIdMapEntryV2['stableId'];

const sketchId = cid(1);
const entityId = cid(2);
const startVertexId = cid(3);
const endVertexId = cid(4);
const featureInstanceId = cid(5);
const planeId = cid(6);
const secondLineEntityId = cid(7);
const secondLineStartVertexId = cid(8);
const secondLineEndVertexId = cid(9);
const designHash = `sha256:${'a'.repeat(64)}`;
const ACTIVE_SKETCH_ID = 'sketch-element-1';

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function definitionPayload(): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: {
      ref: {
        refVersion: 2,
        kind: 'plane',
        scope: {
          documentRef: { documentToken: 'doc-token-1' },
          workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
          versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
          configContext: { mode: 'default' },
        },
        planeId,
      },
      resolvedFrame: planeFrame,
    },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      {
        id: entityId,
        kind: 'line',
        class: 'normal',
        origin: 'user',
        vertexIds: [startVertexId, endVertexId],
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      },
    ],
    vertices: [
      {
        id: startVertexId,
        ownerEntityId: entityId,
        role: 'start',
        nominal: { x: 0, y: 0 },
        nominalSource: 'user',
      },
      {
        id: endVertexId,
        ownerEntityId: entityId,
        role: 'end',
        nominal: { x: 10, y: 0 },
        nominalSource: 'user',
      },
    ],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
  };
}

function parseDesign(definition: Record<string, unknown>): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition,
  });
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

function designFixture(): SketchDesignV2Read {
  return parseDesign(definitionPayload());
}

/** 两条不相交 line：A=(0,0)-(10,0)，B=(30,0)-(40,0)。 */
function designWithTwoLines(): SketchDesignV2Read {
  const payload = definitionPayload();
  (payload.entities as Array<Record<string, unknown>>).push({
    id: secondLineEntityId,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [secondLineStartVertexId, secondLineEndVertexId],
    geometry: { kind: 'line', start: { x: 30, y: 0 }, end: { x: 40, y: 0 } },
  });
  (payload.vertices as Array<Record<string, unknown>>).push(
    {
      id: secondLineStartVertexId,
      ownerEntityId: secondLineEntityId,
      role: 'start',
      nominal: { x: 30, y: 0 },
      nominalSource: 'user',
    },
    {
      id: secondLineEndVertexId,
      ownerEntityId: secondLineEntityId,
      role: 'end',
      nominal: { x: 40, y: 0 },
      nominalSource: 'user',
    },
  );
  return parseDesign(payload);
}

/**
 * 通过 availability（平面架在 post-install 时已取）但显示模型帧非法：
 * 用于证明 display model 失败时取点回落纯平面、不 attach、不崩溃。
 */
function designWithInvalidDisplayFrame(): SketchDesignV2Read {
  const clone = JSON.parse(JSON.stringify(designFixture())) as {
    definition: { plane: { resolvedFrame: { xAxis: { x: number; y: number; z: number } } } };
  };
  clone.definition.plane.resolvedFrame.xAxis = { x: 0, y: 0, z: 0 };
  return clone as unknown as SketchDesignV2Read;
}

/** 可变的编辑结果注入（保留旧失败 → 重试成功语义可测）。 */
interface FakeEditBehavior {
  outcome?: SketchV2EditOutcome;
  throwError?: Error;
}

function fakeSystem(
  options: {
    readonly includeDesign?: boolean;
    readonly activeSketchId?: string;
    readonly design?: SketchDesignV2Read;
    readonly editBehavior?: FakeEditBehavior;
  } = {},
): {
  system: SketchConicWriteSystem;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
} {
  const design = options.design ?? designFixture();
  const idMap: readonly SketchEditIdMapEntryV2[] = [
    { draftKey: 'conic', stableId: sid(20), kind: 'entity' },
    { draftKey: 'conic/start', stableId: sid(21), kind: 'vertex' },
    { draftKey: 'conic/end', stableId: sid(22), kind: 'vertex' },
    { draftKey: 'conic/control', stableId: sid(23), kind: 'vertex' },
  ];
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    if (options.editBehavior?.throwError !== undefined)
      throw options.editBehavior.throwError;
    if (options.editBehavior?.outcome !== undefined)
      return options.editBehavior.outcome;
    const builder = createSketchEditBatch(design, { batchId: 'tool-test' });
    input(builder);
    builder.build();
    return {
      ok: true,
      sketchId: design.sketchId,
      sketchRevision: design.sketchRevision + 1,
      designHash: `sha256:${'b'.repeat(64)}`,
      journalSeq: design.journalSeq + 1,
      idMap,
      mergedIdMap: new Map(),
    } satisfies SketchV2EditOutcome;
  });
  const applyUpdate = vi.fn();
  const system = {
    sketchV2Mode: 'enforce',
    sketchV2EditorMode: 'enforce',
    ...(options.includeDesign === false
      ? {}
      : { v2Design: { design, activeSketchId: options.activeSketchId ?? ACTIVE_SKETCH_ID } }),
    applyV2Edit,
    // 诊断探针：v1 legacy 通道必须零调用（工具只经 applyV2Edit）。
    applyUpdate,
  } as unknown as SketchConicWriteSystem;
  return { system, applyV2Edit, applyUpdate };
}

class TestableConicTool extends SketchConicTool {
  public get phase(): SketchConicPhase {
    return this._phase;
  }
  public setRho(text: string): void {
    this._rhoText = text;
  }
  public get rhoText(): string {
    return this._rhoText;
  }
  public setAnchors(points: readonly SketchPoint2[]): void {
    this._anchors = [...points];
  }
  public get anchors(): readonly SketchPoint2[] {
    return this._anchors;
  }
  public get attachments(): readonly (ConicVertexAttachment | undefined)[] {
    return this._anchorAttachments;
  }
  public get resolvedAttachments(): readonly ConicVertexAttachment[] {
    return this._anchorAttachments.filter(
      (attachment): attachment is ConicVertexAttachment => attachment !== undefined,
    );
  }
}

const POINTS: readonly SketchPoint2[] = [
  { u: 0, v: 0 }, // start
  { u: 10, v: 0 }, // end
  { u: 5, v: 5 }, // control
];

type WorldProjection = (world: Point3d) => Point3d;

/** XY 平面帧下世界点 = 局部 (u,v,0)：投影函数可直接用于屏幕命中测试。 */
const identityWorldToView: WorldProjection = (world) => world;

/** 有限但远离所有测试顶点的投影（命中测试按屏幕像素距离判定）。 */
const farWorldToView: WorldProjection = (world) =>
  Point3d.create(world.x + 1000, world.y + 1000, world.z);

/**
 * 草图平面局部点 → data-button 事件（XY 平面，viewPoint 即局部 (u,v)）。
 * 缺省不带 `worldToView`：v2 顶点附着路径必须回落到纯平面取点。
 */
function dataEvent(
  local: SketchPoint2,
  isDoubleClick = false,
  worldToView?: WorldProjection,
): BeButtonEvent {
  return {
    viewPoint: { x: local.u, y: local.v },
    point: Point3d.create(local.u, local.v, 0),
    viewport: {
      viewToNpc: (point: Point3d) => point,
      npcToWorld: (point: Point3d) => point,
      ...(worldToView === undefined ? {} : { worldToView }),
    },
    isDoubleClick,
  } as unknown as BeButtonEvent;
}

async function startTool(
  options: {
    readonly includeDesign?: boolean;
    readonly activeSketchId?: string;
    readonly design?: SketchDesignV2Read;
    readonly editBehavior?: FakeEditBehavior;
  } = {},
): Promise<{
  tool: TestableConicTool;
  applyV2Edit: ReturnType<typeof vi.fn>;
  applyUpdate: ReturnType<typeof vi.fn>;
}> {
  const fake = fakeSystem(options);
  systemRef.current = fake.system;
  const tool = new TestableConicTool();
  await tool.onPostInstall();
  return { tool, ...fake };
}

async function click(
  tool: TestableConicTool,
  point: SketchPoint2,
  isDoubleClick = false,
  worldToView?: WorldProjection,
): Promise<void> {
  await tool.onDataButtonDown(dataEvent(point, isDoubleClick, worldToView));
}

async function typeKeys(tool: TestableConicTool, keys: readonly string[]): Promise<void> {
  for (const key of keys)
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key }));
}

/** 从一次 applyV2Edit 回调重放 builder，取单个 createEntity conic op。 */
function createEntityOpOf(applyV2Edit: ReturnType<typeof vi.fn>, callIndex = 0) {
  const builder = createSketchEditBatch(designFixture(), { batchId: `attach-assert-${callIndex}` });
  const callback = applyV2Edit.mock.calls[callIndex]![0] as (target: typeof builder) => void;
  callback(builder);
  const op = builder.build().ops[0]!;
  if (op.kind !== 'createEntity') throw new Error(`expected createEntity, got ${op.kind}`);
  return op;
}

const ENTER_KEY = 'Enter';
const ESCAPE_KEY = 'Escape';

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

beforeEach(() => {
  // 注册门用例经 vi.stubEnv 改写 import.meta.env；确保其余用例从缺省 env 开始。
  vi.unstubAllEnvs();
  registerMock.mockClear();
  exitToolMock.mockClear();
  clearSketchToolFeedback();
  vi.mocked(IModelApp.notifications.outputMessage).mockClear();
  usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH_ID);
});

afterEach(() => {
  vi.unstubAllEnvs();
  clearSketchToolFeedback();
  usePartStudioStore.getState().exitSketch();
  systemRef.current = undefined;
});

/** 既有 13 个草图绘制工具的注册顺序（C13 条件注册不得扰动）。 */
const BASE_SKETCH_TOOL_IDS = [
  'Sketch.Line',
  'Sketch.Midline',
  'Sketch.Rectangle',
  'Sketch.CenterRectangle',
  'Sketch.AlignedRectangle',
  'Sketch.CenterCircle',
  'Sketch.PerimeterCircle',
  'sketchInscribedPolygon',
  'sketchCircumscribedPolygon',
  'Sketch.Arc3Point',
  'Sketch.CenterArc',
  'Sketch.Spline',
  'Sketch.Bezier',
] as const;

/** env 组合（undefined = 不设置）；vi.stubEnv 同时改写 import.meta.env。 */
function stubSketchV2Env(editor: string | undefined, v2Mode: string | undefined): void {
  vi.unstubAllEnvs();
  if (editor !== undefined) vi.stubEnv('VITE_SKETCH_V2_EDITOR', editor);
  if (v2Mode !== undefined) vi.stubEnv('VITE_SKETCH_V2_MODE', v2Mode);
}

/**
 * 取新模块实例：`registerSketchTools` 有模块级幂等 flag，跨 env 用例必须隔离；
 * 同时返回同一代的 `SketchConicTool` 类用于注册类身份断言。
 */
async function freshRegistrationModules(): Promise<{
  registration: typeof import('../tools/sketch/SketchCreateTool.js');
  conic: typeof import('../tools/sketch/SketchConicTool.js');
}> {
  vi.resetModules();
  const [registration, conic] = await Promise.all([
    import('../tools/sketch/SketchCreateTool.js'),
    import('../tools/sketch/SketchConicTool.js'),
  ]);
  return { registration, conic };
}

function registeredToolEntries(): Array<{ toolId?: string }> {
  return registerMock.mock.calls.map((call) => call[0] as { toolId?: string });
}

describe('build-time 条件注册门（Owner D-C13-1 B）', () => {
  it('Sketch.Conic toolId 稳定存在', () => {
    expect(SketchConicTool.toolId).toBe('Sketch.Conic');
  });

  it('纯门矩阵：仅 editor=enforce 且 v2 mode≠off 为 true', async () => {
    const { registration } = await freshRegistrationModules();
    const gate = registration.shouldRegisterSketchConicTool;
    expect(gate('enforce', 'enforce')).toBe(true);
    expect(gate('enforce', 'shadow')).toBe(true);
    expect(gate('enforce', 'off')).toBe(false);
    expect(gate('shadow', 'enforce')).toBe(false);
    expect(gate('shadow', 'shadow')).toBe(false);
    expect(gate('off', 'enforce')).toBe(false);
    expect(gate('off', 'off')).toBe(false);
  });

  it('默认（无 env）：不注册 Sketch.Conic，其余 13 工具顺序/集合不变，重复调用幂等', async () => {
    stubSketchV2Env(undefined, undefined);
    const { registration } = await freshRegistrationModules();
    registerMock.mockClear();

    registration.registerSketchTools();
    registration.registerSketchTools(); // 幂等：不得叠加

    const tools = registeredToolEntries();
    expect(tools.map((tool) => tool.toolId)).toEqual([...BASE_SKETCH_TOOL_IDS]);
    expect(tools.some((tool) => tool.toolId === 'Sketch.Conic')).toBe(false);
    expect(tools.some((tool) => tool.toolId === 'Sketch.FitSpline')).toBe(false);
    expect(tools.some((tool) => tool.toolId === 'Sketch.Constraint.Normal')).toBe(false);
  });

  it('enforce + v2 mode=enforce：注册一次 Sketch.Conic（末位），toolId 唯一，其余 13 工具不变', async () => {
    stubSketchV2Env('enforce', 'enforce');
    const { registration, conic } = await freshRegistrationModules();
    registerMock.mockClear();

    registration.registerSketchTools();
    registration.registerSketchTools(); // 幂等：仍只注册一次

    const tools = registeredToolEntries();
    expect(tools.map((tool) => tool.toolId)).toEqual([...BASE_SKETCH_TOOL_IDS, 'Sketch.Conic']);
    expect(tools).toHaveLength(14);
    expect(tools[13]).toBe(conic.SketchConicTool);
    expect(tools.filter((tool) => tool.toolId === 'Sketch.Conic')).toHaveLength(1);
    expect(new Set(tools.map((tool) => tool.toolId)).size).toBe(14);
    // K10（FitSpline / Normal）不在本任务范围：不得随本门注册。
    expect(tools.some((tool) => tool.toolId === 'Sketch.FitSpline')).toBe(false);
    expect(tools.some((tool) => tool.toolId === 'Sketch.Constraint.Normal')).toBe(false);
    // 注册 ≠ 能力启用：capability 仍 gated。
    expect(TOOL_CAPABILITIES.sketchConic).toBe('gated');
  });

  it('enforce + v2 mode=shadow：按门公式（v2Mode≠off）注册', async () => {
    stubSketchV2Env('enforce', 'shadow');
    const { registration } = await freshRegistrationModules();
    registerMock.mockClear();

    registration.registerSketchTools();

    const tools = registeredToolEntries();
    expect(tools.map((tool) => tool.toolId)).toEqual([...BASE_SKETCH_TOOL_IDS, 'Sketch.Conic']);
  });

  it.each([
    ['显式 off', 'off'],
    ['非法值（解析回落 off）', 'bogus'],
  ])('editor=enforce + v2 mode %s：不注册', async (_label, v2Mode) => {
    stubSketchV2Env('enforce', v2Mode);
    const { registration } = await freshRegistrationModules();
    registerMock.mockClear();

    registration.registerSketchTools();

    const tools = registeredToolEntries();
    expect(tools.map((tool) => tool.toolId)).toEqual([...BASE_SKETCH_TOOL_IDS]);
  });

  it.each([
    ['shadow', 'shadow'],
    ['off', 'off'],
    ['缺省', undefined],
    ['非法值（解析回落 off）', 'bogus'],
  ])('编辑器 %s + v2 mode=enforce：不注册', async (_label, editor) => {
    stubSketchV2Env(editor, 'enforce');
    const { registration } = await freshRegistrationModules();
    registerMock.mockClear();

    registration.registerSketchTools();

    const tools = registeredToolEntries();
    expect(tools.map((tool) => tool.toolId)).toEqual([...BASE_SKETCH_TOOL_IDS]);
  });

  it('ribbon 入口仍指向 sketchConic capability，且 capability 不因注册翻转', () => {
    const entry = SKETCH_RIBBON_TOOLS.flatMap(
      (tool) => (tool.id === 'Sketch.Conic' ? [tool] : (tool.dropdownItems ?? [])),
    ).find((item) => item.id === 'Sketch.Conic');
    expect(entry?.capability).toBe('sketchConic');
    expect(TOOL_CAPABILITIES.sketchConic).toBe('gated');
  });
});

describe('可用性 / 预览', () => {
  it('无 v2 设计 post-install → fail-closed（notify + exit，零写）', async () => {
    const { system, applyV2Edit } = fakeSystem({ includeDesign: false });
    systemRef.current = system;
    const tool = new TestableConicTool();

    await tool.onPostInstall();

    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });

  it('2 锚点绘制阶段 Dynamics 预览：曲线=shared sampleConic 65 点，辅助线=控制多边形', async () => {
    const { tool } = await startTool();
    tool.setAnchors([{ u: 0, v: 0 }, { u: 10, v: 0 }]);
    const { context, builders } = dynamicContext();

    tool.onDynamicFrame(dataEvent({ u: 5, v: 5 }), context);

    expect(builders).toHaveLength(2);
    const curvePoints = builders[0]!.addLineString.mock.calls[0]![0] as Point3d[];
    expect(curvePoints).toHaveLength(65);
    expect(curvePoints[0]).toEqual(Point3d.create(0, 0, 0));
    expect(curvePoints[64]).toEqual(Point3d.create(10, 0, 0));
    const guidePoints = builders[1]!.addLineString.mock.calls[0]![0] as Point3d[];
    expect(guidePoints).toHaveLength(3);
  });
});

describe('第三点击后的 rho 确认阶段（状态机）', () => {
  it('第 3 击进入确认阶段：保留三个锚点、不提交、反馈显示 Rho 与确认提示', async () => {
    const { tool, applyV2Edit } = await startTool();
    for (const point of POINTS)
      await click(tool, point);

    expect(tool.phase).toBe('confirming');
    expect(tool.anchors).toEqual(POINTS);
    expect(applyV2Edit).not.toHaveBeenCalled();
    const feedback = getSketchToolFeedback();
    expect(feedback?.toolId).toBe(SketchConicTool.toolId);
    expect(feedback?.hint).toBe(i18next.t('partStudio.sketch.create.conic.confirmPrompt'));
    expect(feedback?.measures).toEqual([{ labelKey: 'partStudio.sketch.live.rho', value: '0.5' }]);
  });

  it('确认阶段可继续输入十进制 rho / Backspace，预览锁定第 3 锚点而非光标', async () => {
    const { tool, applyV2Edit } = await startTool();
    for (const point of POINTS)
      await click(tool, point);
    await typeKeys(tool, ['0', '.', '3']);
    expect(tool.rhoText).toBe('0.3');
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: 'Backspace' }));
    expect(tool.rhoText).toBe('0.');
    await typeKeys(tool, ['3']);
    expect(tool.rhoText).toBe('0.3');
    expect(applyV2Edit).not.toHaveBeenCalled();

    const { context, builders } = dynamicContext();
    // 光标远离控制点：确认阶段预览必须仍用第 3 锚点 (5,5) 与候选 rho 0.3。
    tool.onDynamicFrame(dataEvent({ u: 50, v: 50 }), context);
    const curvePoints = builders[0]!.addLineString.mock.calls[0]![0] as Point3d[];
    const expected = sampleConicPreview({
      start: POINTS[0]!,
      end: POINTS[1]!,
      control: POINTS[2]!,
      rhoText: '0.3',
    });
    expect(expected).toBeDefined();
    expect(curvePoints).toEqual(expected!.points.map((point) => Point3d.create(point.u, point.v, 0)));
  });

  it.each(['0', '1', '2.9', '-0.2', 'Infinity', 'abc'])(
    '非法 rho %j 确认：保留三个锚点、本地化报错、零写',
    async (rhoText) => {
      const { tool, applyV2Edit } = await startTool();
      for (const point of POINTS)
        await click(tool, point);
      tool.setRho(rhoText);
      await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

      expect(applyV2Edit).not.toHaveBeenCalled();
      expect(tool.phase).toBe('confirming');
      expect(tool.anchors).toEqual(POINTS);
      expect(IModelApp.notifications.outputMessage).toHaveBeenCalledTimes(1);
      const message = vi.mocked(IModelApp.notifications.outputMessage).mock.calls[0]![0] as {
        message?: string;
      };
      expect(message.message).toBe(i18next.t('partStudio.sketch.create.toasts.conicInvalidRho'));
      expect(getSketchToolFeedback()?.hint).toBe(
        i18next.t('partStudio.sketch.create.conic.confirmInvalidPrompt'),
      );
    },
  );

  it('Enter 确认恰好一次 createEntity（服务端 idMap），成功后清锚点回到绘制阶段', async () => {
    const { tool, applyV2Edit, applyUpdate } = await startTool();
    for (const point of POINTS)
      await click(tool, point);
    await typeKeys(tool, ['0', '.', '3']);
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(applyUpdate).not.toHaveBeenCalled();
    const builder = createSketchEditBatch(designFixture(), { batchId: 'assert' });
    const callback = applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void;
    callback(builder);
    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.geometry).toEqual({
      kind: 'conic',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
      control: { x: 5, y: 5 },
      rho: 0.3,
    });
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);

    // 成功后再按 Enter 不得重复提交（确认阶段已结束）。
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
  });

  it('预输入 rho 仍进入确认阶段（不隐式第三次点击直接提交）', async () => {
    const { tool, applyV2Edit } = await startTool();
    await typeKeys(tool, ['0', '.', '3']);
    for (const point of POINTS)
      await click(tool, point);

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(tool.phase).toBe('confirming');
    expect(tool.rhoText).toBe('0.3');
    expect(tool.anchors).toEqual(POINTS);

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    const builder = createSketchEditBatch(designFixture(), { batchId: 'pre-entered' });
    const callback = applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void;
    callback(builder);
    const op = builder.build().ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind === 'createEntity') expect(op.geometry).toMatchObject({ kind: 'conic', rho: 0.3 });
  });

  it('确认阶段单击不添加第 4 点、不隐式提交', async () => {
    const { tool, applyV2Edit } = await startTool();
    for (const point of POINTS)
      await click(tool, point);
    await click(tool, { u: 99, v: 99 });

    expect(tool.phase).toBe('confirming');
    expect(tool.anchors).toEqual(POINTS);
    expect(applyV2Edit).not.toHaveBeenCalled();
  });

  it('右键取消确认阶段：清锚点、零写、工具存活', async () => {
    const { tool, applyV2Edit } = await startTool();
    for (const point of POINTS)
      await click(tool, point);

    await tool.onResetButtonUp({} as never);

    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).not.toHaveBeenCalled();
  });

  it('双击取消确认阶段：清锚点、零写、工具存活', async () => {
    const { tool, applyV2Edit } = await startTool();
    for (const point of POINTS)
      await click(tool, point);

    await click(tool, { u: 99, v: 99 }, true);

    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).not.toHaveBeenCalled();
  });

  it('Esc 取消确认阶段：清锚点、零写', async () => {
    const { tool, applyV2Edit } = await startTool();
    for (const point of POINTS)
      await click(tool, point);

    const handled = await tool.onKeyTransition(
      true,
      new KeyboardEvent('keydown', { key: ESCAPE_KEY }),
    );

    expect(handled).toBe(EventHandled.Yes);
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(applyV2Edit).not.toHaveBeenCalled();
  });

  it.each([
    ['start=end', [{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 5, v: 5 }]],
    ['control 与端点重合', [{ u: 0, v: 0 }, { u: 10, v: 0 }, { u: 0, v: 0 }]],
    ['三点共线', [{ u: 0, v: 0 }, { u: 10, v: 0 }, { u: 5, v: 0 }]],
  ] as const)('%s 确认：fail-closed 零写并清锚点', async (_label, points) => {
    const { tool, applyV2Edit } = await startTool();
    for (const point of points)
      await click(tool, point);
    expect(tool.phase).toBe('confirming');

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });

  it('确认时系统不可用 → 零 applyV2Edit / 零 applyUpdate、清锚点、错误', async () => {
    const { tool, applyV2Edit, applyUpdate } = await startTool();
    for (const point of POINTS)
      await click(tool, point);
    systemRef.current = undefined;

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(applyUpdate).not.toHaveBeenCalled();
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalled();
  });
});

describe('C13 v2 顶点附着（命中既有持久顶点 → createEntity.vertexAttachments）', () => {
  it('start 命中 line 端点：锚点吸附 design nominal，批次携带精确 start attachment', async () => {
    const { tool, applyV2Edit } = await startTool({ design: designWithTwoLines() });
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 20, v: 0 });
    await click(tool, { u: 20, v: 10 });

    expect(tool.anchors[0]).toEqual({ u: 0, v: 0 });
    expect(tool.attachments[0]).toEqual({
      role: 'start',
      target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
    });
    expect(tool.attachments[1]).toBeUndefined();
    expect(tool.attachments[2]).toBeUndefined();

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    const op = createEntityOpOf(applyV2Edit);
    expect(op.geometry).toEqual({
      kind: 'conic',
      start: { x: 0, y: 0 },
      end: { x: 20, y: 0 },
      control: { x: 20, y: 10 },
      rho: 0.5,
    });
    expect(op.vertexAttachments).toEqual([
      {
        role: 'start',
        target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
      },
    ]);
  });

  it('end 命中另一 line 的端点：attachment.entityId/vertexId/role 精确来自该 line', async () => {
    const { tool, applyV2Edit } = await startTool({ design: designWithTwoLines() });
    await click(tool, { u: 20, v: 0 });
    await click(tool, { u: 30, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 20, v: 10 });

    expect(tool.attachments[0]).toBeUndefined();
    expect(tool.attachments[1]).toEqual({
      role: 'end',
      target: {
        kind: 'vertex',
        entityId: secondLineEntityId,
        vertexId: secondLineStartVertexId,
        role: 'start',
      },
    });

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));
    const op = createEntityOpOf(applyV2Edit);
    expect(op.vertexAttachments).toEqual([
      {
        role: 'end',
        target: {
          kind: 'vertex',
          entityId: secondLineEntityId,
          vertexId: secondLineStartVertexId,
          role: 'start',
        },
      },
    ]);
  });

  it('与同一条 line 的两端点共享 start/end：闭环 conic 携带两个精确 attachment', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 10, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 5, v: 5 });

    const expectedAttachments: readonly ConicVertexAttachment[] = [
      {
        role: 'start',
        target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
      },
      {
        role: 'end',
        target: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' },
      },
    ];
    expect(tool.resolvedAttachments).toEqual(expectedAttachments);

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));
    const op = createEntityOpOf(applyV2Edit);
    expect(op.vertexAttachments).toEqual(expectedAttachments);
    expect(op.geometry).toEqual({
      kind: 'conic',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
      control: { x: 5, y: 5 },
      rho: 0.5,
    });
  });

  it('命中顶点但点击偏离几像素：锚点吸附到 design nominal（不是原始取点）', async () => {
    const { tool } = await startTool();
    await click(tool, { u: 2, v: 3 }, false, identityWorldToView);

    expect(tool.anchors[0]).toEqual({ u: 0, v: 0 });
    expect(tool.attachments[0]?.target).toEqual({
      kind: 'vertex',
      entityId,
      vertexId: startVertexId,
      role: 'start',
    });
  });

  it('未命中顶点：无 attachment，锚点=平面取点，批次不发送 vertexAttachments', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, { u: 20, v: 20 }, false, identityWorldToView);
    await click(tool, { u: 30, v: 20 }, false, identityWorldToView);
    await click(tool, { u: 25, v: 30 }, false, identityWorldToView);

    expect(tool.resolvedAttachments).toHaveLength(0);
    expect(tool.anchors).toEqual([
      { u: 20, v: 20 },
      { u: 30, v: 20 },
      { u: 25, v: 30 },
    ]);

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));
    const op = createEntityOpOf(applyV2Edit);
    expect(op.vertexAttachments).toBeUndefined();
  });

  it('视口缺少 worldToView：不 attach（回落纯平面取点），不崩溃', async () => {
    const { tool } = await startTool();
    await click(tool, { u: 0, v: 0 }); // 缺省 dataEvent 无 worldToView

    expect(tool.anchors[0]).toEqual({ u: 0, v: 0 });
    expect(tool.attachments[0]).toBeUndefined();
  });

  it('投影非有限：不 attach、不崩溃，锚点=平面取点', async () => {
    const { tool } = await startTool();
    const nonFiniteProjection: WorldProjection = () =>
      Point3d.create(Number.NaN, Number.NaN, 0);
    await click(tool, { u: 0, v: 0 }, false, nonFiniteProjection);

    expect(tool.anchors[0]).toEqual({ u: 0, v: 0 });
    expect(tool.attachments[0]).toBeUndefined();
  });

  it('投射函数抛错：不 attach、不崩溃', async () => {
    const { tool } = await startTool();
    const throwingProjection: WorldProjection = () => {
      throw new Error('projection failed');
    };
    await click(tool, { u: 0, v: 0 }, false, throwingProjection);

    expect(tool.anchors[0]).toEqual({ u: 0, v: 0 });
    expect(tool.attachments[0]).toBeUndefined();
  });

  it('显示模型构建失败（帧非法）：不 attach、不崩溃', async () => {
    const { tool } = await startTool();
    // post-install 已取到合法 _plane；这里只把 attach 用的设计换成显示帧非法。
    systemRef.current = fakeSystem({
      design: designWithInvalidDisplayFrame(),
      activeSketchId: ACTIVE_SKETCH_ID,
    }).system;
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);

    expect(tool.phase).toBe('drawing');
    expect(tool.anchors[0]).toEqual({ u: 0, v: 0 });
    expect(tool.attachments[0]).toBeUndefined();
  });

  it('start 与 end 命中同一稳定顶点：本地稳定失败、零写、清锚点', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 5, v: 5 });
    expect(tool.phase).toBe('confirming');

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(tool.resolvedAttachments).toHaveLength(0);
    const message = vi.mocked(IModelApp.notifications.outputMessage).mock.calls[0]![0] as {
      message?: string;
    };
    expect(message.message).toBe(
      i18next.t('partStudio.sketch.create.toasts.conicDuplicateVertexAttachment'),
    );
  });

  it('control 与端点命中同一稳定顶点：本地稳定失败、零写、清锚点', async () => {
    const { tool, applyV2Edit } = await startTool();
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 10, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(tool.resolvedAttachments).toHaveLength(0);
    const message = vi.mocked(IModelApp.notifications.outputMessage).mock.calls[0]![0] as {
      message?: string;
    };
    expect(message.message).toBe(
      i18next.t('partStudio.sketch.create.toasts.conicDuplicateVertexAttachment'),
    );
  });

  it('服务端提交失败：保留锚点与 attachment 于确认阶段，Enter 重试成功', async () => {
    const behavior: FakeEditBehavior = {};
    const { tool, applyV2Edit } = await startTool({ editBehavior: behavior });
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 10, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 5, v: 5 });
    behavior.outcome = {
      ok: false,
      code: 'sketch/base-stale',
      error: 'stale base revision',
    };

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.phase).toBe('confirming');
    expect(tool.anchors).toHaveLength(3);
    expect(tool.resolvedAttachments).toHaveLength(2);
    const failureMessage = vi.mocked(IModelApp.notifications.outputMessage).mock.calls[0]![0] as {
      message?: string;
    };
    expect(failureMessage.message).toBe('stale base revision');

    delete behavior.outcome;
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).toHaveBeenCalledTimes(2);
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
    expect(tool.resolvedAttachments).toHaveLength(0);
    const op = createEntityOpOf(applyV2Edit, 1);
    expect(op.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' } },
      { role: 'end', target: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' } },
    ]);
  });

  it('传输异常：保留锚点与 attachment，可重试；零本地假成功', async () => {
    const behavior: FakeEditBehavior = { throwError: new Error('transport down') };
    const { tool, applyV2Edit } = await startTool({ editBehavior: behavior });
    await click(tool, { u: 0, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 10, v: 0 }, false, identityWorldToView);
    await click(tool, { u: 5, v: 5 });

    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.phase).toBe('confirming');
    expect(tool.anchors).toHaveLength(3);
    expect(tool.resolvedAttachments).toHaveLength(2);
    const failureMessage = vi.mocked(IModelApp.notifications.outputMessage).mock.calls[0]![0] as {
      message?: string;
    };
    expect(failureMessage.message).toBe('transport down');

    delete behavior.throwError;
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: ENTER_KEY }));
    expect(applyV2Edit).toHaveBeenCalledTimes(2);
    expect(tool.phase).toBe('drawing');
    expect(tool.anchors).toHaveLength(0);
  });
});

describe('rho 键盘输入（默认值 / 编辑）', () => {
  it('rho 默认 0.5（不是 schema 默认/不 clamp）', () => {
    const tool = new TestableConicTool();
    expect(tool.rhoText).toBe('0.5');
  });

  it('键盘输入：首次键入替换默认文本，可输入 0.3', async () => {
    const tool = new TestableConicTool();
    for (const key of ['0', '.', '3']) {
      await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key }));
    }
    expect(tool.rhoText).toBe('0.3');
  });

  it('键盘输入：Backspace 编辑；修饰键/非数字不拦截', async () => {
    const tool = new TestableConicTool();
    for (const key of ['0', '.', '3']) {
      await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key }));
    }
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: 'Backspace' }));
    expect(tool.rhoText).toBe('0.');

    const before = tool.rhoText;
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: '7', ctrlKey: true }));
    await tool.onKeyTransition(false, new KeyboardEvent('keyup', { key: '7' }));
    await tool.onKeyTransition(true, new KeyboardEvent('keydown', { key: 'w' }));
    expect(tool.rhoText).toBe(before);
  });

  it('重启工具：创建新实例并运行，不误退出当前实例', async () => {
    const tool = new TestableConicTool();
    await tool.onRestartTool();
    expect(exitToolMock).not.toHaveBeenCalled();
  });
});

describe('写目标 pin', () => {
  it('工具启动后切换草图：下一次落点 fail-closed、退出工具、零写', async () => {
    const first = await startTool();
    expect(first.tool.anchors).toHaveLength(0);

    // 模拟 FeatureTree 直接进入另一个草图：store 与 v2 读面都切到 B。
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

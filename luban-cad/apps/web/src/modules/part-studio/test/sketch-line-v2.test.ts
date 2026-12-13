/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04：`Sketch.Line` v2 写路径（同一 toolId / 单一工具内按 active design
 * 分派；VITE_SKETCH_V2_EDITOR=enforce + VITE_SKETCH_V2_MODE≠off + 活动 v2
 * 设计）。
 *
 * 覆盖：
 * - v2 design + enforce：一次 `applyV2Edit`、批内恰好一个 `createEntity` line、
 *   entityClass/geometry 正确、零 legacy `applyUpdate`；
 * - 连续第二段：`start` vertexAttachment 精确指向第一段 `end` 的稳定
 *   entity/vertex id（role=end），起点位置与上一段终点一致；
 * - 服务端拒收/传输异常：零写、不推进锚点/链、无假实体；重试仍可提交；
 * - 写目标切换 / 设计视图身份不匹配 / design-not-v2 seam：零写稳定错误；
 * - v1 design 或 editor off/shadow：仅既有 `applyUpdate`，payload 与 v1 逐字一致；
 * - Midline（S4b Stage-1 接线、Stage-2 启用）安装不再 fail-closed：入口已从
 *   disabled set 移除，安装不退出、零 v2/legacy 请求（提交路径测试见
 *   `sketch-midline-v2.test.ts`）；
 * - 非有限/零长/链位置超差：本地 fail-closed 零写；
 * - 右键取消后链清空（下一次提交不带 attachment）。
 *
 * 本文件不伪造真栈/UI/undo/冷开证据（归隔离真栈，本轮按指令未运行）。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';

const exitToolMock = vi.hoisted(() => vi.fn());

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    public static toolId = '';
    public static iconSpec = '';
    public static namespace = '';
    // 与真实 Tool 同口径（Tool.ts:444）：实例 toolId 取类静态值（禁用集按此判定）。
    public get toolId(): string { return (this.constructor as typeof Tool).toolId; }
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
  type SketchDto,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import { Point3d } from '@itwin/core-geometry';
import type { BeButtonEvent } from '@itwin/core-frontend';
import { IModelApp } from '@itwin/core-frontend';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditorMode,
} from '../internal/sketch-v2-editor.js';
import {
  summarizeSketchDesignV2,
  type SketchV2DesignView,
  type SketchV2Mode,
} from '../internal/sketch-v2-readsurface.js';
import {
  commitSketchLineV2,
  findLineEndVertex,
  resolveSketchLineV2Plan,
  sketchLineV2WriteTargetChanged,
  type SketchLineV2WriteSystem,
} from '../tools/sketch/sketch-line-v2-logic.js';
import {
  SketchLineTool,
  SketchMidlineTool,
} from '../tools/sketch/SketchCreateTool.js';
import { sketchV2DisabledCommandMessage } from '../internal/sketch-v2-disabled-commands.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const featureInstanceId = cid(6);
const planeId = cid(7);
const designHash = `sha256:${'a'.repeat(64)}`;
const ACTIVE_SKETCH_ID = 'sketch-element-1';

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function definitionPayload(
  entities: readonly unknown[],
  vertices: readonly unknown[],
): Record<string, unknown> {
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
    entities,
    vertices,
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
  };
}

interface DesignState {
  entities: unknown[];
  vertices: unknown[];
  sketchRevision: number;
  designHash: string;
  journalSeq: number;
}

function designFromState(state: DesignState): SketchDesignV2Read {
  const raw = {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: state.sketchRevision,
    designHash: state.designHash,
    journalSeq: state.journalSeq,
    definition: definitionPayload(state.entities, state.vertices),
  };
  // 严格解析：测试 fixture 必须与 shared v2 设计契约一致。
  const parsed = parseSketchDesignReadResultV2(raw);
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

function viewOf(design: SketchDesignV2Read, activeSketchId = ACTIVE_SKETCH_ID): SketchV2DesignView {
  return { design, summary: summarizeSketchDesignV2(design), activeSketchId };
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
  readonly state: DesignState;
  failNext(outcome: unknown): void;
  throwNext(error: unknown): void;
  design(): SketchDesignV2Read;
}

/** 记录并"持久化"每次 v2 批次（稳定 id/顶点只由服务端语义模拟产生）。 */
function makeHarness(options: HarnessOptions = {}): Harness {
  const state: DesignState = {
    entities: [],
    vertices: [],
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
  };
  const requests: SketchEditRequestV2[] = [];
  const idMap = new Map<string, SketchEditIdMapEntryV2>();
  let nextFailure: { outcome: unknown } | { error: unknown } | undefined;

  const design = (): SketchDesignV2Read => designFromState(state);

  const applyV2Edit = vi.fn(async (input: (builder: SketchEditBatchBuilder) => void) => {
    const failure = nextFailure;
    nextFailure = undefined;
    const builder = createSketchEditBatch(design(), { batchId: `line-tool-${requests.length}` });
    input(builder);
    const request = builder.build();
    requests.push(request);
    if (failure !== undefined) {
      if ('error' in failure) throw failure.error;
      return failure.outcome;
    }

    const op = request.ops[0];
    if (op?.kind !== 'createEntity') throw new Error('expected exactly one createEntity op');
    if (op.geometry.kind !== 'line') throw new Error('expected line geometry');

    const index = requests.length;
    const entityId = cid(100 + index);
    const endVertexId = cid(300 + index);
    const attachment = op.vertexAttachments?.[0];
    let startVertexId: string;
    if (attachment !== undefined) {
      if (attachment.role !== 'start' || attachment.target.kind !== 'vertex' || attachment.target.role !== 'end')
        throw new Error('unexpected attachment shape');
      startVertexId = attachment.target.vertexId;
      const shared = state.vertices.find((vertex) =>
        typeof vertex === 'object' && vertex !== null && (vertex as { id?: string }).id === startVertexId) as
        | { sharedOwners?: { entityId: string; role: string }[] }
        | undefined;
      if (shared === undefined) throw new Error('attachment target vertex is missing from the design');
      shared.sharedOwners = [
        ...(shared.sharedOwners ?? []),
        { entityId, role: 'start' },
      ].sort((a, b) => (a.entityId < b.entityId ? -1 : a.entityId > b.entityId ? 1 : 0));
    } else {
      startVertexId = cid(200 + index);
      state.vertices.push({
        id: startVertexId,
        ownerEntityId: entityId,
        role: 'start',
        nominal: op.geometry.start,
        nominalSource: 'user',
      });
    }
    state.entities.push({
      id: entityId,
      kind: 'line',
      class: op.entityClass,
      origin: 'user',
      vertexIds: [startVertexId, endVertexId],
      geometry: op.geometry,
    });
    state.vertices.push({
      id: endVertexId,
      ownerEntityId: entityId,
      role: 'end',
      nominal: op.geometry.end,
      nominalSource: 'user',
    });
    state.sketchRevision += 1;
    state.journalSeq += 1;
    state.designHash = `sha256:${String(state.sketchRevision).padStart(64, '0')}`;

    // 与真实 idMap 语义一致：stableId 是服务端实体的 canonical id。
    idMap.set(op.draftKey, {
      draftKey: op.draftKey,
      stableId: entityId as SketchEditIdMapEntryV2['stableId'],
      kind: 'entity',
    });
    const merged = new Map(idMap);
    const designView = viewOf(design(), options.viewSketchId ?? ACTIVE_SKETCH_ID);
    // 模拟 UseSketchSystem.applyV2Edit：成功刷新读面，并把刷新视图返回给工具。
    system.v2Design = designView;
    return {
      ok: true,
      sketchId: sketchId as never,
      sketchRevision: state.sketchRevision,
      designHash: state.designHash,
      journalSeq: state.journalSeq,
      idMap: [...merged.values()],
      mergedIdMap: merged,
      designView,
    };
  });

  const applyUpdate = vi.fn(async () => ({ ok: true }));
  const system: Record<string, unknown> = {
    sketchV2Mode: options.mode ?? 'enforce',
    sketchV2EditorMode: options.editor ?? 'enforce',
    ...(options.includeDesign === false ? {} : { v2Design: viewOf(design(), options.viewSketchId ?? ACTIVE_SKETCH_ID) }),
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
    state,
    design,
    failNext: (outcome) => { nextFailure = { outcome }; },
    throwNext: (error) => { nextFailure = { error }; },
  };
}

class TestableLine extends SketchLineTool {
  public get anchors(): readonly SketchPoint2[] {
    return this.anchorPoints;
  }
  public callCommit(points: SketchPoint2[]): Promise<void> {
    return this.commitAnchors(points);
  }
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

async function install(harness: Harness): Promise<TestableLine> {
  systemRef.current = harness.system;
  const tool = new TestableLine();
  await tool.onPostInstall();
  return tool;
}

async function click(tool: TestableLine, point: SketchPoint2): Promise<void> {
  await tool.onDataButtonDown(dataEvent(point));
}

function requestOps(request: SketchEditRequestV2 | undefined): readonly {
  readonly kind: string;
  readonly opId: string;
  readonly draftKey?: string;
  readonly entityClass?: string;
  readonly geometry?: unknown;
  readonly vertexAttachments?: readonly unknown[];
}[] {
  return (request?.ops ?? []) as never;
}

function lastCreate(harness: Harness): {
  readonly kind: 'createEntity';
  readonly draftKey: string;
  readonly entityClass: string;
  readonly geometry: { kind: 'line'; start: { x: number; y: number }; end: { x: number; y: number } };
  readonly vertexAttachments?: readonly {
    readonly role: string;
    readonly target: { readonly kind: string; readonly entityId?: string; readonly vertexId?: string; readonly role?: string };
  }[];
} {
  const request = harness.requests[harness.requests.length - 1];
  const op = request?.ops[0];
  if (op?.kind !== 'createEntity') throw new Error('expected a createEntity op');
  return op as never;
}

function lastToast(): string {
  const calls = (IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>).mock.calls;
  const details = calls[calls.length - 1]?.[0] as { message?: string } | undefined;
  return details?.message ?? '';
}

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

const P1: SketchPoint2 = { u: 0, v: 0 };
const P2: SketchPoint2 = { u: 10, v: 0 };
const P3: SketchPoint2 = { u: 10, v: 5 };

describe('C2-W04 分派门：v2 design + editor enforce', () => {
  it('一次 applyV2Edit / 单个 createEntity line；零 applyUpdate；锚点推进到持久终点', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = requestOps(harness.requests[0]);
    expect(ops).toHaveLength(1);
    expect(ops[0]?.kind).toBe('createEntity');
    const create = lastCreate(harness);
    expect(create.entityClass).toBe('normal');
    expect(create.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
    });
    // 第一段无 attachment（两个顶点都由服务端新建）。
    expect('vertexAttachments' in create).toBe(false);
    // 成功后链锚点 = 持久 end 顶点的设计 nominal。
    expect(tool.anchors).toEqual([{ u: 10, v: 0 }]);
  });

  it('构造模式：v2 entityClass=construction（不写 v1 construction 字段）', async () => {
    usePartStudioStore.setState({
      sketch: { ...usePartStudioStore.getState().sketch, constructionMode: true },
    });
    const harness = makeHarness();
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(lastCreate(harness).entityClass).toBe('construction');
    expect(harness.applyUpdate).not.toHaveBeenCalled();
  });
});

describe('C2-W04 连续线段：共享持久 end 顶点', () => {
  it('第二段 start vertexAttachment 精确指向第一段 end（role/entity/vertex/id 与位置）', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);
    const firstEntityId = (harness.state.entities[0] as { id: string }).id;
    const firstEndVertex = (harness.state.vertices[1] as { id: string }).id;
    // 第一段 end 稳定顶点（设计读面可解析）。
    expect(findLineEndVertex(harness.design(), firstEntityId)?.vertexId).toBe(firstEndVertex);

    await click(tool, P3);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const second = lastCreate(harness);
    expect(second.geometry).toEqual({
      kind: 'line',
      start: { x: 10, y: 0 },
      end: { x: 10, y: 5 },
    });
    expect(second.vertexAttachments).toEqual([{
      role: 'start',
      target: { kind: 'vertex', entityId: firstEntityId, vertexId: firstEndVertex, role: 'end' },
    }]);
    // 第二段成功后链锚点推进到第二段 end。
    const secondEntityId = (harness.state.entities[1] as { id: string }).id;
    expect(findLineEndVertex(harness.design(), secondEntityId)?.point).toEqual({ u: 10, v: 5 });
    expect(tool.anchors).toEqual([{ u: 10, v: 5 }]);
  });

  it('右键取消链后清空：下一次提交不再带 attachment', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);
    expect(tool.anchors).toHaveLength(1);

    await tool.onResetButtonUp({} as BeButtonEvent);
    expect(tool.anchors).toHaveLength(0);

    await click(tool, P1);
    await click(tool, P2);

    const third = lastCreate(harness);
    expect('vertexAttachments' in third).toBe(false);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
  });

  it('第二段服务端失败：零本地推进，锚点保持链起点，重试仍附着同一持久顶点', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);
    const firstEntityId = (harness.state.entities[0] as { id: string }).id;
    const firstEndVertex = (harness.state.vertices[1] as { id: string }).id;

    harness.failNext({ ok: false, error: 'base revision is stale', code: 'sketch/base-stale' });
    await click(tool, P3);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(lastToast()).toContain('base revision is stale');
    // 失败：锚点保持链起点（上一段 end），未推进到失败段的终点。
    expect(tool.anchors).toEqual([{ u: 10, v: 0 }]);
    expect(harness.state.entities).toHaveLength(1);

    // 重试：仍附着同一持久 end 顶点，成功后才推进。
    await click(tool, P3);
    const retry = lastCreate(harness);
    expect(retry.vertexAttachments).toEqual([{
      role: 'start',
      target: { kind: 'vertex', entityId: firstEntityId, vertexId: firstEndVertex, role: 'end' },
    }]);
    expect(tool.anchors).toEqual([{ u: 10, v: 5 }]);
  });
});

describe('C2-W04 失败封闭：服务端/传输/写目标', () => {
  it('首段服务端拒收：零写、锚点回到起始点、无假实体；重试可提交', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    harness.failNext({ ok: false, error: 'base revision is stale', code: 'sketch/base-stale' });
    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toContain('base revision is stale');
    expect(tool.anchors).toEqual([P1]);
    expect(harness.state.entities).toHaveLength(0);

    await click(tool, P2);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(tool.anchors).toEqual([{ u: 10, v: 0 }]);
  });

  it('传输异常（applyV2Edit throw）：零写、锚点保持起始点', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    harness.throwNext(new Error('network down'));
    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toContain('network down');
    expect(tool.anchors).toEqual([P1]);
  });

  it('工具启动后活动草图切换：零写、清链、退出工具', async () => {
    const harness = makeHarness();
    const tool = await install(harness);
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBe(ACTIVE_SKETCH_ID);

    usePartStudioStore.getState().enterSketch('sketch-element-2');
    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(lastToast()).toBe(i18next.t(sketchLineV2WriteTargetChanged().messageKey));
  });

  it('设计视图活动身份不匹配（stale view）：零写 + 稳定 lineV2WriteTargetChanged', async () => {
    const harness = makeHarness({ viewSketchId: 'sketch-element-other' });
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t(sketchLineV2WriteTargetChanged().messageKey));
    expect(tool.anchors).toEqual([P1]);
  });

  it('design-not-v2 seam：editor enforce 但无 v2 设计 / 读面阻断 → v1 写门零写', async () => {
    const harness = makeHarness({
      includeDesign: false,
      readBlockedReason: 'web-sketch-v2/legacy-write-blocked @ sketch:sketch-element-1',
    });
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toContain('web-sketch-v2/legacy-write-blocked');
  });
});

describe('C2-W04 v1 回退：仅 applyUpdate，payload 逐字不变', () => {
  const legacySketch: SketchDto = {
    id: 'sk-1',
    entities: [],
    constraints: [],
    solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
  };

  it('editor enforce 但活动设计是 v1：仅 applyUpdate，entities/constraints 与 v1 逐字一致', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual([
      { kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } },
    ]);
    expect(constraints).toEqual([]);
  });

  it('VITE_SKETCH_V2_EDITOR=off + v2 设计在场：仍走 v1 applyUpdate（编辑器开关不改变分派）', async () => {
    const harness = makeHarness({ editor: 'off', activeSketch: legacySketch });
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities] = harness.applyUpdate.mock.calls[0] as [unknown[]];
    expect(entities).toEqual([
      { kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } },
    ]);
  });

  it('VITE_SKETCH_V2_EDITOR=shadow：仅 applyUpdate（零 v2 批次）', async () => {
    const harness = makeHarness({ editor: 'shadow', activeSketch: legacySketch });
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
  });
});

describe('S4b Stage-2 Midline：入口启用（安装不再 fail-closed）', () => {
  it('Sketch.Midline 安装不退出、不报禁用错误、零 v2/legacy 请求', async () => {
    const harness = makeHarness();
    systemRef.current = harness.system;
    const tool = new SketchMidlineTool();
    await tool.onPostInstall();

    // Stage-2 已从 SKETCH_V2_DISABLED_COMMANDS 移除 Sketch.Midline；安装只做
    // 写路径准备，不提交任何请求。提交路径见 sketch-midline-v2.test.ts。
    expect(exitToolMock).not.toHaveBeenCalled();
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).not.toBe(sketchV2DisabledCommandMessage('Sketch.Midline'));
  });
});

describe('C2-W04 局部几何校验：非有限/零长/链超差 fail-closed', () => {
  it('零长线：零 applyV2Edit + zeroSize toast，锚点保留起始点', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    await click(tool, P1);
    await click(tool, P1);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.zeroSize'));
    expect(tool.anchors).toEqual([P1]);
  });

  it('非有限坐标（NaN/Infinity）：零 applyV2Edit + 稳定 lineV2InvalidPoint', async () => {
    const harness = makeHarness();
    const tool = await install(harness);

    await tool.callCommit([{ u: Number.NaN, v: 0 }, { u: 1, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.lineV2InvalidPoint'));

    await tool.callCommit([{ u: 0, v: 0 }, { u: Number.POSITIVE_INFINITY, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('链起点与持久 end nominal 超差：零写（不按坐标猜测附着）', async () => {
    const harness = makeHarness();
    const commit = await commitSketchLineV2({
      system: harness.system as unknown as SketchLineV2WriteSystem,
      activeSketchId: ACTIVE_SKETCH_ID,
      start: P1,
      end: P2,
    });
    expect(commit.ok).toBe(true);
    if (!commit.ok || commit.chain === undefined) throw new Error('first segment must commit with a chain');

    const mismatch = await commitSketchLineV2({
      system: harness.system as unknown as SketchLineV2WriteSystem,
      activeSketchId: ACTIVE_SKETCH_ID,
      start: { u: 10.5, v: 0 },
      end: { u: 15, v: 0 },
      chainStart: commit.chain,
    });
    expect(mismatch.ok).toBe(false);
    if (mismatch.ok) throw new Error('expected chain mismatch');
    expect(mismatch.failure.code).toBe('web-sketch-line-v2/chain-mismatch');
    expect(mismatch.failure.zeroWrite).toBe(true);
    // 超差不派发：只保留第一段的一次成功批次。
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
  });
});

describe('C2-W04 纯逻辑：分派矩阵与 end 顶点解析', () => {
  function systemWith(view: SketchV2DesignView | undefined, overrides: Partial<SketchLineV2WriteSystem> = {}): SketchLineV2WriteSystem {
    return {
      sketchV2Mode: 'enforce',
      sketchV2EditorMode: 'enforce',
      ...(view === undefined ? {} : { v2Design: view }),
      applyV2Edit: vi.fn(),
      ...overrides,
    } as SketchLineV2WriteSystem;
  }

  it('system 未注册 / editor off·shadow / v2 mode off / 无设计视图 → v1', () => {
    expect(resolveSketchLineV2Plan(undefined, ACTIVE_SKETCH_ID).kind).toBe('v1');
    const view = viewOf(designFromState({ entities: [], vertices: [], sketchRevision: 3, designHash, journalSeq: 41 }));
    expect(resolveSketchLineV2Plan(systemWith(view, { sketchV2EditorMode: 'off' }), ACTIVE_SKETCH_ID).kind).toBe('v1');
    expect(resolveSketchLineV2Plan(systemWith(view, { sketchV2EditorMode: 'shadow' }), ACTIVE_SKETCH_ID).kind).toBe('v1');
    expect(resolveSketchLineV2Plan(systemWith(view, { sketchV2Mode: 'off' }), ACTIVE_SKETCH_ID).kind).toBe('v1');
    expect(resolveSketchLineV2Plan(systemWith(undefined), ACTIVE_SKETCH_ID).kind).toBe('v1');
  });

  it('活动身份不匹配 / 无活动身份 → blocked（零写，不回退 v1）', () => {
    const view = viewOf(designFromState({ entities: [], vertices: [], sketchRevision: 3, designHash, journalSeq: 41 }));
    const mismatch = resolveSketchLineV2Plan(systemWith(view), 'other-sketch');
    expect(mismatch.kind).toBe('blocked');
    if (mismatch.kind !== 'blocked') throw new Error('expected blocked');
    expect(mismatch.failure.code).toBe('web-sketch-line-v2/write-target-changed');

    const missing = resolveSketchLineV2Plan(systemWith(view), undefined);
    expect(missing.kind).toBe('blocked');
    if (missing.kind !== 'blocked') throw new Error('expected blocked');
    expect(missing.failure.code).toBe('web-sketch-line-v2/design-not-active');
  });

  it('findLineEndVertex：按稳定 id 解析 end 顶点；缺实体/缺 end → undefined', async () => {
    const harness = makeHarness();
    const result = await commitSketchLineV2({
      system: harness.system as unknown as SketchLineV2WriteSystem,
      activeSketchId: ACTIVE_SKETCH_ID,
      start: P1,
      end: P2,
    });
    if (!result.ok || result.chain === undefined) throw new Error('expected committed chain');
    const design = harness.design();
    expect(findLineEndVertex(design, result.chain.entityId)).toEqual(result.chain);
    expect(findLineEndVertex(design, cid(999))).toBeUndefined();
  });
});

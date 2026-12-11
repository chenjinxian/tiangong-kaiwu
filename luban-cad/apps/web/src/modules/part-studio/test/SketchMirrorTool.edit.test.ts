// src/modules/part-studio/test/SketchMirrorTool.edit.test.ts
//
// P1-A `Edit mirror`（OD-06，default off）：生产 `Sketch.Mirror` 工具的编辑态。
// - store 一次性 handoff（无 IModelApp.tools.run 参数通道）在安装时消费；
// - seeds 固定为持久账本、仅镜像线可变；shared 展开预览零写；
// - Enter = 一次 `applyV2Edit` 恰一条 `updateRelation`（一次 undo）、成功退出；
// - Esc / 右键 / 失败 = 零写取消；relation 缺失/kind/seed 集变化 fail-closed；
// - 无 session = 既有创建流程逐字不变；前任工具 cleanup 不误清后继 handoff。
//
// 工具生命周期用最小 @itwin/core-frontend 替身 + 假 sketch system；无真实栈。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
} from '@luban-cad/shared';

const mockViewManager = vi.hoisted(() => ({ selectedView: undefined as unknown }));

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    public static toolId = '';
    public static iconSpec = '';
    public static namespace = '';
    public get iconSpec(): string { return (this.constructor as typeof Tool).iconSpec; }
    public get isDynamicsStarted(): boolean { return true; }
    public async run(): Promise<boolean> { return true; }
    public async exitTool(): Promise<void> { /* noop */ }
    public async onPostInstall(): Promise<void> { /* noop */ }
    public async onCleanup(): Promise<void> { /* noop */ }
    public async onMouseMotion(_ev: unknown): Promise<void> { /* noop */ }
    public beginDynamics(): void { /* noop */ }
    public endDynamics(): void { /* noop */ }
    public initLocateElements(..._args: unknown[]): void { /* noop */ }
    public requireWriteableTarget(): boolean { return true; }
  }
  class PrimitiveTool extends Tool { /* 空白基类：只做生命周期占位 */ }

  return {
    Tool,
    PrimitiveTool,
    IModelApp: {
      viewManager: mockViewManager,
      accuSnap: undefined,
      tools: { register: vi.fn(), run: vi.fn(async () => true) },
      notifications: {
        outputPrompt: vi.fn(),
        outputMessage: vi.fn(),
        setToolAssistance: vi.fn(),
      },
    },
    EventHandled: { Yes: 1, No: 0 },
    GraphicType: { WorldOverlay: 1 },
    NotifyMessageDetails: class {
      constructor(public priority: unknown, public message: unknown) { /* 可观测 toast */ }
    },
    OutputMessagePriority: { None: 0, Success: 1, Error: 10, Warning: 11, Info: 12 },
  };
});

const systemRef = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('../hooks/useSketchSystem.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/useSketchSystem.js')>()),
  getSketchSystem: () => systemRef.current,
}));

const pickProbe = vi.hoisted(() => ({ entityId: undefined as string | undefined }));
vi.mock('../tools/sketch/sketch-v2-edit-tool-support.js', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('../tools/sketch/sketch-v2-edit-tool-support.js')
  >();
  return {
    ...actual,
    pickSketchV2Entity: () => (
      pickProbe.entityId === undefined ? null : { entityId: pickProbe.entityId }
    ),
  };
});

import { IModelApp } from '@itwin/core-frontend';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import { createSketchEditBatch, commitSketchV2Edit } from '../internal/sketch-v2-editor.js';
import type { SketchV2EditOutcome } from '../internal/sketch-v2-editor.js';
import { summarizeSketchDesignV2 } from '../internal/sketch-v2-readsurface.js';
import { SketchMirrorTool } from '../tools/sketch/SketchMirrorTool.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const featureInstanceId = cid(2);
const planeId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;
const nextDesignHash = `sha256:${'b'.repeat(64)}`;

const axisId = cid(0x10);
const axisStartId = cid(0x11);
const axisEndId = cid(0x12);
const newAxisId = cid(0x13);
const newAxisStartId = cid(0x14);
const newAxisEndId = cid(0x15);
const seedLineId = cid(0x20);
const seedLineStartId = cid(0x21);
const seedLineEndId = cid(0x22);
const seedLine2Id = cid(0x23);
const seedLine2StartId = cid(0x24);
const seedLine2EndId = cid(0x25);
const generatedLineId = cid(0x30);
const generatedLineStartId = cid(0x31);
const generatedLineEndId = cid(0x32);
const relationId = cid(0x40);

const ACTIVE_SKETCH = 'sketch-element-mirror-edit';
const CONNECTION_KEY = 'conn-mirror-edit';

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function planeRef(): unknown {
  return {
    refVersion: 2,
    kind: 'plane',
    scope: {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    },
    planeId,
  };
}

function vertex(
  id: string,
  ownerEntityId: string,
  role: string,
  x: number,
  y: number,
): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal: { x, y }, nominalSource: 'user' };
}

function lineEntity(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: { x: number; y: number },
  end: { x: number; y: number },
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
    ...overrides,
  };
}

/** 持久 mirror design（seed 集可扩展；其余账本/生成产品不变）。 */
function mirrorDesign(seedIds: readonly string[]): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: { ref: planeRef(), resolvedFrame: planeFrame },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        lineEntity(
          axisId,
          axisStartId,
          axisEndId,
          { x: 0, y: -10 },
          { x: 0, y: 10 },
          { class: 'construction' },
        ),
        lineEntity(
          newAxisId,
          newAxisStartId,
          newAxisEndId,
          { x: 8, y: -10 },
          { x: 8, y: 10 },
          { class: 'construction' },
        ),
        lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
        lineEntity(
          seedLine2Id,
          seedLine2StartId,
          seedLine2EndId,
          { x: 6, y: 0 },
          { x: 6, y: 5 },
        ),
        lineEntity(
          generatedLineId,
          generatedLineStartId,
          generatedLineEndId,
          { x: -5, y: 0 },
          { x: -5, y: 10 },
          { origin: 'relation' },
        ),
      ],
      vertices: [
        vertex(axisStartId, axisId, 'start', 0, -10),
        vertex(axisEndId, axisId, 'end', 0, 10),
        vertex(newAxisStartId, newAxisId, 'start', 8, -10),
        vertex(newAxisEndId, newAxisId, 'end', 8, 10),
        vertex(seedLineStartId, seedLineId, 'start', 5, 0),
        vertex(seedLineEndId, seedLineId, 'end', 5, 10),
        vertex(seedLine2StartId, seedLine2Id, 'start', 6, 0),
        vertex(seedLine2EndId, seedLine2Id, 'end', 6, 5),
        vertex(generatedLineStartId, generatedLineId, 'start', -5, 0),
        vertex(generatedLineEndId, generatedLineId, 'end', -5, 10),
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId },
      editRelations: [{
        id: relationId,
        kind: 'mirror',
        seedEntityIds: [...seedIds],
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
        instances: [{
          index: 0,
          instanceKey: `${relationId}:0`,
          state: 'active',
          seedEntityIds: [...seedIds],
          entityIds: [generatedLineId],
          vertexIds: [generatedLineStartId, generatedLineEndId],
          constraintIds: [],
        }],
      }],
    },
  }, 'test.mirrorEditTool');
  if (parsed.kind !== 'v2') {
    throw new Error(`mirror edit fixture must parse as v2: ${JSON.stringify(parsed)}`);
  }
  return parsed;
}

interface FakeWorld {
  current: {
    activeSketch: undefined;
    loading: false;
    sketchV2Mode: 'enforce';
    sketchV2EditorMode: 'enforce';
    v2Design: {
      design: SketchDesignV2Read;
      summary: ReturnType<typeof summarizeSketchDesignV2>;
      activeSketchId: string;
    };
    applyV2Edit: (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => Promise<SketchV2EditOutcome>;
    applyUpdate: () => Promise<{ ok: true }>;
    refresh: () => Promise<undefined>;
  };
  readonly system: unknown;
  readonly requests: SketchEditRequestV2[];
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
}

function fakeWorld(design: SketchDesignV2Read): FakeWorld {
  const requests: SketchEditRequestV2[] = [];
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(design);
    input(builder);
    const request = builder.build();
    requests.push(request);
    return commitSketchV2Edit({
      mode: 'enforce',
      design,
      request,
      send: async () => ({
        ok: true as const,
        sketchId: design.sketchId,
        sketchRevision: design.sketchRevision + 1,
        designHash: nextDesignHash,
        journalSeq: design.journalSeq + 1,
        idMap: [],
      }),
    });
  });
  const current = {
    activeSketch: undefined,
    loading: false as const,
    sketchV2Mode: 'enforce' as const,
    sketchV2EditorMode: 'enforce' as const,
    v2Design: {
      design,
      summary: summarizeSketchDesignV2(design),
      activeSketchId: ACTIVE_SKETCH,
    },
    applyV2Edit,
    applyUpdate: async () => ({ ok: true as const }),
    refresh: async () => undefined,
  };
  return { current, system: current, requests, applyV2Edit };
}

interface MirrorToolInternals {
  _v2EditRelationId?: string;
  _v2EditSessionId?: number;
  _v2EditSeedEntityIds: string[];
  _v2AxisEntityId?: string;
  _v2Phase: 'axis' | 'seeds';
  _v2PreviewPlan?: unknown;
}

function internals(tool: SketchMirrorTool): MirrorToolInternals {
  return tool as unknown as MirrorToolInternals;
}

function resetStore(): void {
  usePartStudioStore.setState({
    canvas: { selection: [], hiddenIds: [] },
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null, mirrorEdit: null },
    tool: { activeToolId: null },
    dialog: { active: null },
    variablesWrite: { inFlight: false },
    variablesDialog: { active: null },
    viewOnly: { isActive: false },
  });
}

function setActiveSketch(): void {
  usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH);
}

function lastToast(): string {
  const calls = vi.mocked(IModelApp.notifications.outputMessage).mock.calls;
  const message = calls.at(-1)?.[0] as { message?: string } | undefined;
  return message?.message ?? '';
}

async function installEditTool(design: SketchDesignV2Read): Promise<{
  readonly tool: SketchMirrorTool;
  readonly world: FakeWorld;
  readonly exitSpy: ReturnType<typeof vi.spyOn>;
}> {
  const world = fakeWorld(design);
  systemRef.current = world.system;
  setActiveSketch();
  expect(usePartStudioStore.getState().startSketchMirrorEdit(relationId)).toBe(true);
  const tool = new SketchMirrorTool();
  const exitSpy = vi.spyOn(tool, 'exitTool').mockResolvedValue(undefined);
  await tool.onPostInstall();
  return { tool, world, exitSpy };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('VITE_SKETCH_V2_RELATIONS', 'enforce');
  pickProbe.entityId = undefined;
  systemRef.current = undefined;
  resetStore();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetStore();
});

describe('Sketch.Mirror 编辑态：handoff / 预览', () => {
  it('安装消费 handoff：seeds 固定、持久轴载入、shared 预览；零写', async () => {
    const design = mirrorDesign([seedLineId]);
    const { tool, world } = await installEditTool(design);
    const state = internals(tool);

    expect(state._v2EditRelationId).toBe(relationId);
    expect(state._v2EditSeedEntityIds).toEqual([seedLineId]);
    expect(state._v2AxisEntityId).toBe(axisId);
    expect(state._v2Phase).toBe('axis');
    expect(state._v2PreviewPlan).toBeDefined();
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();
    expect(world.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).not.toContain('failed');
  });

  it('无 handoff：ribbon 创建流程逐字不变（非编辑态）', async () => {
    const design = mirrorDesign([seedLineId]);
    const world = fakeWorld(design);
    systemRef.current = world.system;
    setActiveSketch();
    const tool = new SketchMirrorTool();
    const exitSpy = vi.spyOn(tool, 'exitTool').mockResolvedValue(undefined);
    await tool.onPostInstall();

    const state = internals(tool);
    expect(state._v2EditRelationId).toBeUndefined();
    expect(state._v2Phase).toBe('axis');
    expect(state._v2PreviewPlan).toBeUndefined();
    expect(exitSpy).not.toHaveBeenCalled();
    expect(world.applyV2Edit).not.toHaveBeenCalled();
  });

  it('轴 pick：经同一分类/展开门；seed 线/退化轴按稳定码拒绝且不改当前轴', async () => {
    const design = mirrorDesign([seedLineId]);
    const { tool, world } = await installEditTool(design);
    const state = internals(tool);

    // 合法新轴 → 只更新本地轴/预览（零写）。
    pickProbe.entityId = newAxisId;
    await tool.onDataButtonDown({ viewPoint: { x: 0, y: 0 } } as never);
    expect(state._v2AxisEntityId).toBe(newAxisId);
    expect(state._v2PreviewPlan).toBeDefined();
    expect(world.applyV2Edit).not.toHaveBeenCalled();

    // seed 线不可作轴：稳定码 + 保留上一个有效轴。
    pickProbe.entityId = seedLineId;
    await tool.onDataButtonDown({ viewPoint: { x: 0, y: 0 } } as never);
    expect(lastToast()).toContain('mirrorLineInSeeds');
    expect(state._v2AxisEntityId).toBe(newAxisId);
    expect(world.applyV2Edit).not.toHaveBeenCalled();
  });
});

describe('Sketch.Mirror 编辑态：提交 / 取消', () => {
  it('Enter = 恰一次 applyV2Edit / 一条 updateRelation；成功清选择并退出', async () => {
    const design = mirrorDesign([seedLineId]);
    const { tool, world, exitSpy } = await installEditTool(design);
    const state = internals(tool);
    state._v2AxisEntityId = newAxisId;
    usePartStudioStore.setState((storeState) => ({
      canvas: {
        ...storeState.canvas,
        selection: [{
          kind: 'sketchV2Entity',
          id: generatedLineId,
          sketchId: design.sketchId,
          sketchV2EntityId: generatedLineId,
        }],
      },
    }));

    await tool.onKeyTransition(true, {
      key: 'Enter',
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent);

    expect(world.applyV2Edit).toHaveBeenCalledTimes(1);
    const request = world.requests[0];
    expect(request?.ops).toHaveLength(1);
    expect(request?.ops[0]).toMatchObject({
      kind: 'updateRelation',
      relationId,
      parameters: {
        kind: 'mirror',
        mirrorLine: { kind: 'sketchLine', entityId: newAxisId },
      },
    });
    expect(request?.ops.some((op) =>
      op.kind === 'createEntity'
      || op.kind === 'updateEntity'
      || op.kind === 'deleteEntity'
      || op.kind === 'createRelation'
      || op.kind === 'deleteRelation'
      || op.kind === 'skipRelationInstance')).toBe(false);
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(0);
    expect(lastToast()).toContain('已更新镜像关系');
    expect(exitSpy).toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();
  });

  it('Esc 取消：零写、退出；右键同语义', async () => {
    const design = mirrorDesign([seedLineId]);
    const escapeTool = await installEditTool(design);
    await escapeTool.tool.onKeyTransition(true, {
      key: 'Escape',
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent);
    expect(escapeTool.world.applyV2Edit).not.toHaveBeenCalled();
    expect(escapeTool.exitSpy).toHaveBeenCalled();

    const rightClickTool = await installEditTool(design);
    await rightClickTool.tool.onResetButtonUp({} as never);
    expect(rightClickTool.world.applyV2Edit).not.toHaveBeenCalled();
    expect(rightClickTool.exitSpy).toHaveBeenCalled();
  });

  it('relation 缺失 / seed 集变化：稳定码零写并退出（无 v1 / 无创建回退）', async () => {
    const design = mirrorDesign([seedLineId]);
    const world = fakeWorld(design);
    systemRef.current = world.system;
    setActiveSketch();
    expect(usePartStudioStore.getState().startSketchMirrorEdit(cid(0x999))).toBe(true);
    const missingTool = new SketchMirrorTool();
    const missingExit = vi.spyOn(missingTool, 'exitTool').mockResolvedValue(undefined);
    await missingTool.onPostInstall();
    expect(lastToast()).toContain('web-sketch-v2-relations/relation-not-found');
    expect(missingExit).toHaveBeenCalled();
    expect(world.applyV2Edit).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();

    const seedTool = await installEditTool(design);
    // 设计换代：同一 relation id，但 seed 集从 [seed1] 变为 [seed1, seed2]。
    const changed = fakeWorld(mirrorDesign([seedLineId, seedLine2Id]));
    systemRef.current = changed.system;
    internals(seedTool.tool)._v2AxisEntityId = newAxisId;
    await seedTool.tool.onKeyTransition(true, {
      key: 'Enter',
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent);
    expect(lastToast()).toContain('seedSetChanged');
    expect(seedTool.exitSpy).toHaveBeenCalled();
    expect(seedTool.world.applyV2Edit).not.toHaveBeenCalled();
    expect(changed.applyV2Edit).not.toHaveBeenCalled();
  });

  it('服务端拒收：稳定码原样透出、零写、保留编辑态（可重试）', async () => {
    const design = mirrorDesign([seedLineId]);
    const { tool, exitSpy } = await installEditTool(design);
    const failing = fakeWorld(design);
    const failingApply = vi.fn(async () => ({
      ok: false as const,
      code: 'sketch/relation-disabled' as const,
      error: 'sketch relations are disabled on this backend',
      path: 'ops[0]',
    }));
    failing.current.applyV2Edit = failingApply;
    systemRef.current = failing.system;
    internals(tool)._v2AxisEntityId = newAxisId;
    await tool.onKeyTransition(true, {
      key: 'Enter',
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent);
    expect(failingApply).toHaveBeenCalledTimes(1);
    expect(lastToast()).toContain('sketch/relation-disabled');
    expect(exitSpy).not.toHaveBeenCalled();
    expect(internals(tool)._v2EditRelationId).toBe(relationId);
  });

  it('cleanup：消费后的会话不残留；前任 cleanup 不误清后继 handoff', async () => {
    const design = mirrorDesign([seedLineId]);
    const { tool } = await installEditTool(design);
    await tool.onCleanup();
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();

    // 创建态实例（无消费）cleanup 时不得清掉为后继工具准备的新 handoff。
    const createWorld = fakeWorld(design);
    systemRef.current = createWorld.system;
    setActiveSketch();
    const createTool = new SketchMirrorTool();
    vi.spyOn(createTool, 'exitTool').mockResolvedValue(undefined);
    await createTool.onPostInstall();
    expect(usePartStudioStore.getState().startSketchMirrorEdit(relationId)).toBe(true);
    await createTool.onCleanup();
    expect(usePartStudioStore.getState().sketch.mirrorEdit?.relationId).toBe(relationId);
  });
});

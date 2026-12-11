/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04：草图图元（Rectangle 三变体 / Circle 两变体 / Point）v2 写路径
 * （同一 toolId / 单一工具类内按 active design 分派；VITE_SKETCH_V2_EDITOR=
 * enforce + VITE_SKETCH_V2_MODE≠off + 活动 v2 设计）。
 *
 * 覆盖：
 * - 每形状 v2 批次的操作数/类型/几何/顶点附着/约束与 v1 payload 语义对等；
 * - 矩形四角共享顶点（4 line、4 corner vertex、无重复 ID、闭环）；
 * - v1 的 4 条角点 coincident 由共享顶点结构化替换（不再创建重复 coincident）；
 * - v1 design / editor off·shadow：仅既有 `applyUpdate`，payload 逐字一致；
 * - 失败零写/锚点回滚/写目标切换/设计身份不匹配/非法帧/退化（零面积/零半径/
 *   共线/非有限）fail-closed；
 * - `Sketch.Point` 同一共享骨架（单 point entity）。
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
import type { SketchPlaneFrame, SketchPoint2 } from '../tools/sketch/sketch-plane.js';
import {
  SketchAlignedRectangleTool,
  SketchCenterCircleTool,
  SketchCenterRectangleTool,
  SketchPerimeterCircleTool,
  SketchRectangleTool,
} from '../tools/sketch/SketchCreateTool.js';
import { SketchPointTool } from '../tools/sketch/SketchPointTool.js';
import {
  commitSketchCircleV2,
  commitSketchRectangleV2,
} from '../tools/sketch/sketch-primitive-v2-logic.js';
import {
  resolveSketchV2WritePlan,
  type SketchV2WriteSystem,
} from '../tools/sketch/sketch-v2-write-logic.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';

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

interface EntityState {
  id: string;
  kind: string;
  class: string;
  origin: string;
  vertexIds: string[];
  geometry: unknown;
}

interface VertexState {
  id: string;
  ownerEntityId: string;
  role: string;
  nominal: { x: number; y: number };
  nominalSource: 'user';
  sharedOwners?: { entityId: string; role: string }[];
}

interface DesignState {
  entities: EntityState[];
  vertices: VertexState[];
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
  const parsed = parseSketchDesignReadResultV2(raw);
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

function viewOf(design: SketchDesignV2Read, activeSketchId = ACTIVE_SKETCH_ID): SketchV2DesignView {
  return { design, summary: summarizeSketchDesignV2(design), activeSketchId };
}

/** 绕法线旋转 90° 的合法设计帧（用于"安装后设计帧 ≠ 拾取帧"测试）。 */
function rotatedPlaneDesign(): SketchDesignV2Read {
  const base = definitionPayload([], []);
  const raw = {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: {
      ...base,
      plane: {
        ...(base.plane as Record<string, unknown>),
        resolvedFrame: {
          origin: { x: 0, y: 0, z: 0 },
          xAxis: { x: 0, y: 1, z: 0 },
          yAxis: { x: -1, y: 0, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
      },
    },
  };
  const parsed = parseSketchDesignReadResultV2(raw);
  if (parsed.kind !== 'v2') throw new Error('rotated fixture must parse as a v2 design');
  return parsed;
}

function roleToken(role: unknown): string {
  return typeof role === 'string' ? role : JSON.stringify(role);
}

function structuralRoles(kind: string): string[] {
  switch (kind) {
    case 'line':
      return ['start', 'end'];
    case 'circle':
      return ['center'];
    case 'point':
      return [];
    default:
      throw new Error(`unexpected entity kind ${kind}`);
  }
}

function roleNominal(geometry: Record<string, unknown>, role: string): { x: number; y: number } {
  if (geometry.kind === 'line') {
    const point = role === 'start' ? geometry.start : geometry.end;
    return point as { x: number; y: number };
  }
  if (geometry.kind === 'circle') return geometry.center as { x: number; y: number };
  throw new Error(`entity kind ${String(geometry.kind)} has no vertex roles`);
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

/** 记录并"持久化"每次 v2 批次（稳定 ID/共享顶点只由服务端语义模拟产生）。 */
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
  const draftEntityIds = new Map<string, string>();
  const draftVertexes = new Map<string, Map<string, string>>();
  let serial = 0;
  let nextFailure: { outcome: unknown } | { error: unknown } | undefined;

  const nextId = (base: number): string => cid(base + serial++);
  const design = (): SketchDesignV2Read => designFromState(state);
  const findVertex = (id: string): VertexState | undefined =>
    state.vertices.find((vertex) => vertex.id === id);

  const applyCreate = (op: Extract<SketchEditRequestV2['ops'][number], { kind: 'createEntity' }>): void => {
    const entityId = nextId(1000);
    const geometry = op.geometry as unknown as Record<string, unknown>;
    const roles = structuralRoles(String(geometry.kind));
    const roleVertices = new Map<string, string>();
    const vertexIds: string[] = [];

    for (const role of roles) {
      const attachment = op.vertexAttachments?.find((entry) => roleToken(entry.role) === role);
      let vertexId: string;
      if (attachment === undefined) {
        vertexId = nextId(2000);
        state.vertices.push({
          id: vertexId,
          ownerEntityId: entityId,
          role,
          nominal: roleNominal(geometry, role),
          nominalSource: 'user',
        });
      } else if (attachment.target.kind === 'vertex') {
        vertexId = attachment.target.vertexId;
      } else {
        const target = draftVertexes.get(attachment.target.draftKey)?.get(roleToken(attachment.target.role));
        if (target === undefined) throw new Error('attachment target draft vertex is missing');
        vertexId = target;
      }

      if (attachment !== undefined) {
        const vertex = findVertex(vertexId);
        if (vertex === undefined) throw new Error('attachment target vertex is missing');
        vertex.sharedOwners = [
          ...(vertex.sharedOwners ?? []),
          { entityId, role },
        ].sort((left, right) => (left.entityId < right.entityId ? -1 : left.entityId > right.entityId ? 1 : 0));
      }
      vertexIds.push(vertexId);
      roleVertices.set(role, vertexId);
    }

    state.entities.push({
      id: entityId,
      kind: String(geometry.kind),
      class: op.entityClass,
      origin: 'user',
      vertexIds,
      geometry: op.geometry,
    });
    draftEntityIds.set(op.draftKey, entityId);
    draftVertexes.set(op.draftKey, roleVertices);
    idMap.set(op.draftKey, {
      draftKey: op.draftKey,
      stableId: entityId as SketchEditIdMapEntryV2['stableId'],
      kind: 'entity',
    });
  };

  const applyConstraint = (
    op: Extract<SketchEditRequestV2['ops'][number], { kind: 'createConstraint' }>,
  ): void => {
    for (const binding of op.bindings) {
      const ref = binding.ref;
      if (ref.kind === 'draftEntity' && !draftEntityIds.has(ref.draftKey))
        throw new Error(`constraint references unknown draft entity ${ref.draftKey}`);
      if (ref.kind === 'draftVertex') {
        const vertex = draftVertexes.get(ref.draftKey)?.get(roleToken(ref.role));
        if (vertex === undefined)
          throw new Error(`constraint references unknown draft vertex ${ref.draftKey}#${roleToken(ref.role)}`);
      }
    }
    idMap.set(op.draftKey, {
      draftKey: op.draftKey,
      stableId: nextId(3000) as SketchEditIdMapEntryV2['stableId'],
      kind: 'constraint',
    });
  };

  const applyV2Edit = vi.fn(async (input: (builder: SketchEditBatchBuilder) => void) => {
    const builder = createSketchEditBatch(design(), { batchId: `primitive-tool-${requests.length}` });
    input(builder);
    const request = builder.build();
    requests.push(request);

    const failure = nextFailure;
    nextFailure = undefined;
    if (failure !== undefined) {
      if ('error' in failure) throw failure.error;
      return failure.outcome;
    }

    for (const op of request.ops) {
      if (op.kind === 'createEntity') applyCreate(op);
      else if (op.kind === 'createConstraint') applyConstraint(op);
      else throw new Error(`unexpected v2 op ${op.kind}`);
    }
    state.sketchRevision += 1;
    state.journalSeq += 1;
    state.designHash = `sha256:${state.sketchRevision.toString(16).padStart(64, '0')}`;

    const designView = viewOf(design(), options.viewSketchId ?? ACTIVE_SKETCH_ID);
    system.v2Design = designView;
    return {
      ok: true,
      sketchId: sketchId as never,
      sketchRevision: state.sketchRevision,
      designHash: state.designHash,
      journalSeq: state.journalSeq,
      idMap: [...idMap.values()],
      mergedIdMap: new Map(idMap),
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

// =============================================================================
// Tool test doubles
// =============================================================================

class TestableRectangle extends SketchRectangleTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestableCenterRectangle extends SketchCenterRectangleTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestableAlignedRectangle extends SketchAlignedRectangleTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestableCenterCircle extends SketchCenterCircleTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestablePerimeterCircle extends SketchPerimeterCircleTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestablePoint extends SketchPointTool {
  public callClick(ev: BeButtonEvent): Promise<unknown> { return this.onDataButtonDown(ev); }
}

const fakeViewport = {
  viewToNpc: (point: Point3d) => point.clone(),
  npcToWorld: (npc: { x: number; y: number; z: number }) => Point3d.create(npc.x, npc.y, npc.z),
  worldToView: (world: Point3d) => ({ x: world.x, y: world.y }),
};

function dataEvent(local: SketchPoint2): BeButtonEvent {
  return {
    viewPoint: { x: local.u, y: local.v },
    point: Point3d.create(local.u, local.v, 0),
    viewport: fakeViewport,
  } as unknown as BeButtonEvent;
}

async function click(tool: { onDataButtonDown(ev: BeButtonEvent): Promise<unknown> }, point: SketchPoint2): Promise<void> {
  await tool.onDataButtonDown(dataEvent(point));
}

async function install<T extends { onPostInstall(): Promise<void> }>(tool: T, harness: Harness): Promise<T> {
  systemRef.current = harness.system;
  await tool.onPostInstall();
  return tool;
}

// =============================================================================
// Request inspection
// =============================================================================

interface CreateOpView {
  readonly kind: 'createEntity';
  readonly opId: string;
  readonly draftKey: string;
  readonly entityClass: string;
  readonly geometry: Record<string, unknown>;
  readonly vertexAttachments?: readonly {
    readonly role: string;
    readonly target: {
      readonly kind: string;
      readonly entityId?: string;
      readonly vertexId?: string;
      readonly draftKey?: string;
      readonly role?: string;
    };
  }[];
}

interface BindingView {
  readonly ref: {
    readonly kind: string;
    readonly draftKey?: string;
    readonly role?: string;
    readonly entityId?: string;
    readonly vertexId?: string;
  };
  readonly role: string;
}

interface ConstraintOpView {
  readonly kind: 'createConstraint';
  readonly opId: string;
  readonly draftKey: string;
  readonly constraintKind: string;
  readonly bindings: readonly BindingView[];
}

function opsOf(request: SketchEditRequestV2 | undefined): readonly (CreateOpView | ConstraintOpView)[] {
  return (request?.ops ?? []) as unknown as readonly (CreateOpView | ConstraintOpView)[];
}

function createsOf(request: SketchEditRequestV2 | undefined): readonly CreateOpView[] {
  return opsOf(request).filter((op): op is CreateOpView => op.kind === 'createEntity');
}

function constraintsOf(request: SketchEditRequestV2 | undefined): readonly ConstraintOpView[] {
  return opsOf(request).filter((op): op is ConstraintOpView => op.kind === 'createConstraint');
}

function lastToast(): string {
  const calls = (IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>).mock.calls;
  const details = calls[calls.length - 1]?.[0] as { message?: string } | undefined;
  return details?.message ?? '';
}

const legacySketch: SketchDto = {
  id: 'sk-1',
  entities: [],
  constraints: [],
  solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
};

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
const P2: SketchPoint2 = { u: 10, v: 5 };

// =============================================================================
// Rectangle v2
// =============================================================================

describe('C2-W04 Rectangle v2：轴对齐（角点矩形）', () => {
  it('一次批次：4 line 共享四角 + 中心 point + 6 约束；零 applyUpdate', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableRectangle(), harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = opsOf(harness.requests[0]);
    const creates = createsOf(harness.requests[0]);
    const constraints = constraintsOf(harness.requests[0]);
    expect(ops).toHaveLength(11);
    expect(creates).toHaveLength(5);
    expect(constraints).toHaveLength(6);

    // 几何：AB 下、BC 右、CD 上、DA 左。
    expect(creates[0]!.geometry).toEqual({ kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } });
    expect(creates[1]!.geometry).toEqual({ kind: 'line', start: { x: 10, y: 0 }, end: { x: 10, y: 5 } });
    expect(creates[2]!.geometry).toEqual({ kind: 'line', start: { x: 10, y: 5 }, end: { x: 0, y: 5 } });
    expect(creates[3]!.geometry).toEqual({ kind: 'line', start: { x: 0, y: 5 }, end: { x: 0, y: 0 } });
    expect(creates[4]!.geometry).toEqual({ kind: 'point', position: { x: 5, y: 2.5 } });

    // 四角共享顶点附着（同批更早 draftVertex；role 精确）。
    expect(creates[0]!.vertexAttachments).toBeUndefined();
    expect(creates[1]!.vertexAttachments).toEqual([{
      role: 'start',
      target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'end' },
    }]);
    expect(creates[2]!.vertexAttachments).toEqual([{
      role: 'start',
      target: { kind: 'draftVertex', draftKey: creates[1]!.draftKey, role: 'end' },
    }]);
    expect(creates[3]!.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'draftVertex', draftKey: creates[2]!.draftKey, role: 'end' } },
      { role: 'end', target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'start' } },
    ]);

    // v1 约束语义（4 coincident 由共享顶点替换，其余逐项保留）。
    expect(constraints.map((op) => op.constraintKind)).toEqual([
      'parallel', 'parallel', 'perpendicular', 'horizontal', 'midpoint', 'midpoint',
    ]);
    expect(constraints[0]!.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: creates[0]!.draftKey }, role: 'a' },
      { ref: { kind: 'draftEntity', draftKey: creates[2]!.draftKey }, role: 'b' },
    ]);
    expect(constraints[1]!.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: creates[1]!.draftKey }, role: 'a' },
      { ref: { kind: 'draftEntity', draftKey: creates[3]!.draftKey }, role: 'b' },
    ]);
    expect(constraints[2]!.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: creates[0]!.draftKey }, role: 'a' },
      { ref: { kind: 'draftEntity', draftKey: creates[1]!.draftKey }, role: 'b' },
    ]);
    expect(constraints[3]!.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: creates[0]!.draftKey }, role: 'line' },
    ]);
    expect(constraints[4]!.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: creates[4]!.draftKey }, role: 'point' },
      { ref: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'start' }, role: 'from' },
      { ref: { kind: 'draftVertex', draftKey: creates[1]!.draftKey, role: 'end' }, role: 'to' },
    ]);
    expect(constraints[5]!.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: creates[4]!.draftKey }, role: 'point' },
      { ref: { kind: 'draftVertex', draftKey: creates[1]!.draftKey, role: 'start' }, role: 'from' },
      { ref: { kind: 'draftVertex', draftKey: creates[2]!.draftKey, role: 'end' }, role: 'to' },
    ]);

    // 工具保持存活：回空锚点开始下一形状。
    expect(tool.anchors).toEqual([]);
  });

  it('共享四角结构化闭环：4 line / 4 corner vertex / 无重复 ID / 每角两 owner', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableRectangle(), harness);

    await click(tool, P1);
    await click(tool, P2);

    const lines = harness.state.entities.filter((entity) => entity.kind === 'line');
    expect(lines).toHaveLength(4);
    const cornerIds = lines.flatMap((line) => line.vertexIds);
    expect(cornerIds).toHaveLength(8);
    expect(new Set(cornerIds).size).toBe(4);
    // 闭环：每条 line 的 end 与下一条 start 是同一持久顶点。
    expect(lines[1]!.vertexIds[0]).toBe(lines[0]!.vertexIds[1]);
    expect(lines[2]!.vertexIds[0]).toBe(lines[1]!.vertexIds[1]);
    expect(lines[3]!.vertexIds[0]).toBe(lines[2]!.vertexIds[1]);
    expect(lines[3]!.vertexIds[1]).toBe(lines[0]!.vertexIds[0]);
    // 每角两个 owner（lineage owner + 一个共享 co-owner）。
    for (const vertexId of new Set(cornerIds)) {
      const vertex = harness.state.vertices.find((candidate) => candidate.id === vertexId);
      expect(vertex).toBeDefined();
      if (vertex === undefined) continue;
      expect(vertex.ownerEntityId).toBeTruthy();
      expect(vertex.sharedOwners).toHaveLength(1);
      expect(vertex.sharedOwners?.[0]?.entityId).not.toBe(vertex.ownerEntityId);
    }
    // 全设计无重复 ID（entity 与 vertex 身份空间分离但不冲突）。
    const allIds = [
      ...harness.state.entities.map((entity) => entity.id),
      ...harness.state.vertices.map((vertex) => vertex.id),
    ];
    expect(new Set(allIds).size).toBe(allIds.length);
    // 中心 point 实体（v1 可见中心点）在场；不伪造顶点。
    const points = harness.state.entities.filter((entity) => entity.kind === 'point');
    expect(points).toHaveLength(1);
    expect(points[0]!.vertexIds).toEqual([]);
    expect(tool.anchors).toEqual([]);
  });

  it('构造模式：4 line=construction，中心 point 保持 normal（v1 withConstructionMode 同口径）', async () => {
    usePartStudioStore.setState({
      sketch: { ...usePartStudioStore.getState().sketch, constructionMode: true },
    });
    const harness = makeHarness();
    const tool = await install(new TestableRectangle(), harness);

    await click(tool, P1);
    await click(tool, P2);

    const creates = createsOf(harness.requests[0]);
    expect(creates.slice(0, 4).map((op) => op.entityClass)).toEqual([
      'construction', 'construction', 'construction', 'construction',
    ]);
    expect(creates[4]!.entityClass).toBe('normal');
  });
});

describe('C2-W04 Rectangle v2：中心矩形', () => {
  it('中心对称四角（v1 反射语义）+ 中心 point（0,0）', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterRectangle(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 10, v: 5 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const creates = createsOf(harness.requests[0]);
    expect(creates.slice(0, 4).map((op) => op.geometry)).toEqual([
      { kind: 'line', start: { x: -10, y: -5 }, end: { x: 10, y: -5 } },
      { kind: 'line', start: { x: 10, y: -5 }, end: { x: 10, y: 5 } },
      { kind: 'line', start: { x: 10, y: 5 }, end: { x: -10, y: 5 } },
      { kind: 'line', start: { x: -10, y: 5 }, end: { x: -10, y: -5 } },
    ]);
    expect(creates[4]!.geometry).toEqual({ kind: 'point', position: { x: 0, y: 0 } });
    expect(constraintsOf(harness.requests[0]).map((op) => op.constraintKind)).toEqual([
      'parallel', 'parallel', 'perpendicular', 'horizontal', 'midpoint', 'midpoint',
    ]);
    // 共享四角 + 闭环与角点矩形同构。
    const lines = harness.state.entities.filter((entity) => entity.kind === 'line');
    expect(lines).toHaveLength(4);
    expect(new Set(lines.flatMap((line) => line.vertexIds)).size).toBe(4);
  });

  it('v1 buildShape 与 v2 几何逐字一致（中心矩形反射）', async () => {
    const draft = new TestableCenterRectangle().draft([{ u: 0, v: 0 }, { u: 10, v: 5 }]);
    const harness = makeHarness();
    const tool = await install(new TestableCenterRectangle(), harness);
    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 10, v: 5 });
    const creates = createsOf(harness.requests[0]);
    const v1Lines = (draft?.entities ?? []).filter((entity) => entity.kind === 'line');
    for (let index = 0; index < 4; index++) {
      const line = v1Lines[index] as { p1: { x: number; y: number }; p2: { x: number; y: number } };
      expect(creates[index]!.geometry).toEqual({
        kind: 'line',
        start: { x: line.p1.x, y: line.p1.y },
        end: { x: line.p2.x, y: line.p2.y },
      });
    }
    const center = (draft?.entities ?? []).find((entity) => entity.kind === 'point') as { x: number; y: number } | undefined;
    expect(creates[4]!.geometry).toEqual({ kind: 'point', position: { x: center?.x, y: center?.y } });
  });
});

describe('C2-W04 Rectangle v2：对齐矩形', () => {
  it('A/B 定边、C 定有向高度；无中心 point；3 约束 + 4 共享四角', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableAlignedRectangle(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 2, v: 3 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = opsOf(harness.requests[0]);
    const creates = createsOf(harness.requests[0]);
    const constraints = constraintsOf(harness.requests[0]);
    expect(ops).toHaveLength(7);
    expect(creates).toHaveLength(4);
    expect(constraints.map((op) => op.constraintKind)).toEqual(['parallel', 'parallel', 'perpendicular']);
    expect(creates.map((op) => op.geometry)).toEqual([
      { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      { kind: 'line', start: { x: 10, y: 0 }, end: { x: 10, y: 3 } },
      { kind: 'line', start: { x: 10, y: 3 }, end: { x: 0, y: 3 } },
      { kind: 'line', start: { x: 0, y: 3 }, end: { x: 0, y: 0 } },
    ]);
    expect(creates[3]!.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'draftVertex', draftKey: creates[2]!.draftKey, role: 'end' } },
      { role: 'end', target: { kind: 'draftVertex', draftKey: creates[0]!.draftKey, role: 'start' } },
    ]);
    const lines = harness.state.entities.filter((entity) => entity.kind === 'line');
    expect(lines).toHaveLength(4);
    expect(harness.state.entities.some((entity) => entity.kind === 'point')).toBe(false);
    expect(new Set(lines.flatMap((line) => line.vertexIds)).size).toBe(4);
    // 闭环。
    expect(lines[1]!.vertexIds[0]).toBe(lines[0]!.vertexIds[1]);
    expect(lines[2]!.vertexIds[0]).toBe(lines[1]!.vertexIds[1]);
    expect(lines[3]!.vertexIds[0]).toBe(lines[2]!.vertexIds[1]);
    expect(lines[3]!.vertexIds[1]).toBe(lines[0]!.vertexIds[0]);
  });

  it('v1 buildShape 与 v2 几何逐字一致（对齐/有向高度）', async () => {
    const draft = new TestableAlignedRectangle().draft([
      { u: 0, v: 0 }, { u: 10, v: 0 }, { u: 2, v: 3 },
    ]);
    const harness = makeHarness();
    const tool = await install(new TestableAlignedRectangle(), harness);
    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 2, v: 3 });
    const creates = createsOf(harness.requests[0]);
    const v1Lines = (draft?.entities ?? []).filter((entity) => entity.kind === 'line');
    for (let index = 0; index < 4; index++) {
      const line = v1Lines[index] as { p1: { x: number; y: number }; p2: { x: number; y: number } };
      expect(creates[index]!.geometry).toEqual({
        kind: 'line',
        start: { x: line.p1.x, y: line.p1.y },
        end: { x: line.p2.x, y: line.p2.y },
      });
    }
  });
});

// =============================================================================
// Circle v2
// =============================================================================

describe('C2-W04 Circle v2：中心点圆', () => {
  it('单 circle createEntity（geometry center/radius）；无约束/无附着；零 applyUpdate', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterCircle(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 3, v: 4 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = opsOf(harness.requests[0]);
    expect(ops).toHaveLength(1);
    const create = createsOf(harness.requests[0])[0]!;
    expect(create.entityClass).toBe('normal');
    expect(create.geometry).toEqual({ kind: 'circle', center: { x: 0, y: 0 }, radius: 5 });
    expect(create.vertexAttachments).toBeUndefined();
    expect(constraintsOf(harness.requests[0])).toHaveLength(0);
    expect(harness.state.entities).toHaveLength(1);
    // center 顶点由服务端分配（模拟器创建单 owner center 顶点）。
    expect(harness.state.vertices).toHaveLength(1);
    expect(harness.state.vertices[0]!.role).toBe('center');
    expect(tool.anchors).toEqual([]);
  });

  it('构造模式：circle entityClass=construction', async () => {
    usePartStudioStore.setState({
      sketch: { ...usePartStudioStore.getState().sketch, constructionMode: true },
    });
    const harness = makeHarness();
    const tool = await install(new TestableCenterCircle(), harness);
    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 3, v: 4 });
    expect(createsOf(harness.requests[0])[0]!.entityClass).toBe('construction');
  });

  it('v1 buildShape 与 v2 几何一致（center/radius）', async () => {
    const draft = new TestableCenterCircle().draft([{ u: 0, v: 0 }, { u: 3, v: 4 }]);
    const v1Circle = (draft?.entities ?? [])[0] as { center: { x: number; y: number }; radius: number };
    const harness = makeHarness();
    const tool = await install(new TestableCenterCircle(), harness);
    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 3, v: 4 });
    expect(createsOf(harness.requests[0])[0]!.geometry).toEqual({
      kind: 'circle',
      center: { x: v1Circle.center.x, y: v1Circle.center.y },
      radius: v1Circle.radius,
    });
  });
});

describe('C2-W04 Circle v2：周边圆（三点圆）', () => {
  it('三点定圆单 circle；不生成圆心点/约束', async () => {
    const harness = makeHarness();
    const tool = await install(new TestablePerimeterCircle(), harness);

    await click(tool, { u: 1, v: 0 });
    await click(tool, { u: 0, v: -1 });
    await click(tool, { u: -1, v: 0 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const create = createsOf(harness.requests[0])[0]!;
    expect(create.geometry.kind).toBe('circle');
    const geometry = create.geometry as { center: { x: number; y: number }; radius: number };
    expect(geometry.center.x).toBeCloseTo(0, 10);
    expect(geometry.center.y).toBeCloseTo(0, 10);
    expect(geometry.radius).toBeCloseTo(1, 10);
    expect(constraintsOf(harness.requests[0])).toHaveLength(0);
    expect(harness.state.entities).toHaveLength(1);
    expect(harness.state.entities[0]!.kind).toBe('circle');
    expect(tool.anchors).toEqual([]);
  });

  it('三点共线 / 任两点重合：本地 fail-closed 零写 + colinearCircle', async () => {
    const harness = makeHarness();
    const tool = await install(new TestablePerimeterCircle(), harness);

    await tool.callCommit([{ u: 0, v: 0 }, { u: 2, v: 0 }, { u: 1, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.colinearCircle'));

    await tool.callCommit([{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 1, v: 1 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Point v2
// =============================================================================

describe('C2-W04 Sketch.Point v2', () => {
  it('单 point createEntity（position）；无约束；零 applyUpdate', async () => {
    const harness = makeHarness();
    const tool = await install(new TestablePoint(), harness);

    await tool.callClick(dataEvent({ u: 3, v: 4 }));

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = opsOf(harness.requests[0]);
    expect(ops).toHaveLength(1);
    const create = createsOf(harness.requests[0])[0]!;
    expect(create.entityClass).toBe('normal');
    expect(create.geometry).toEqual({ kind: 'point', position: { x: 3, y: 4 } });
    expect(create.vertexAttachments).toBeUndefined();
    expect(harness.state.entities).toHaveLength(1);
    expect(harness.state.entities[0]!.vertexIds).toEqual([]);
  });

  it('非有限拾取点：零写 + primitiveV2InvalidPoint', async () => {
    const harness = makeHarness();
    const tool = await install(new TestablePoint(), harness);

    await tool.callClick(dataEvent({ u: Number.NaN, v: 0 }));

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2InvalidPoint'));
  });
});

// =============================================================================
// v1 fallback（payload 逐字不变）
// =============================================================================

describe('C2-W04 v1 回退：仅 applyUpdate，payload 与 v1 逐字一致', () => {
  const axisAlignedConstraints = [
    { kind: 'coincident', id: 6, refs: [{ entity: 1, part: 'end' }, { entity: 2, part: 'start' }] },
    { kind: 'coincident', id: 7, refs: [{ entity: 2, part: 'end' }, { entity: 3, part: 'start' }] },
    { kind: 'coincident', id: 8, refs: [{ entity: 3, part: 'end' }, { entity: 4, part: 'start' }] },
    { kind: 'coincident', id: 9, refs: [{ entity: 4, part: 'end' }, { entity: 1, part: 'start' }] },
    { kind: 'parallel', id: 10, refs: [1, 3] },
    { kind: 'parallel', id: 11, refs: [2, 4] },
    { kind: 'perpendicular', id: 12, refs: [1, 2] },
    { kind: 'horizontal', id: 13, refs: [1] },
    { kind: 'midpoint', id: 14, refs: [5, { entity: 1, part: 'start' }, { entity: 2, part: 'end' }] },
    { kind: 'midpoint', id: 15, refs: [5, { entity: 2, part: 'start' }, { entity: 3, part: 'end' }] },
  ];

  it('矩形（v1 design）：entities/constraints 与既有 v1 payload 逐字一致', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableRectangle(), harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual([
      { kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } },
      { kind: 'line', id: 2, p1: { x: 10, y: 0 }, p2: { x: 10, y: 5 } },
      { kind: 'line', id: 3, p1: { x: 10, y: 5 }, p2: { x: 0, y: 5 } },
      { kind: 'line', id: 4, p1: { x: 0, y: 5 }, p2: { x: 0, y: 0 } },
      { kind: 'point', id: 5, x: 5, y: 2.5 },
    ]);
    expect(constraints).toEqual(axisAlignedConstraints);
  });

  it('中心矩形（v1 design）：中心反射四角 + 中心 point payload 不变', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableCenterRectangle(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 10, v: 5 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual([
      { kind: 'line', id: 1, p1: { x: -10, y: -5 }, p2: { x: 10, y: -5 } },
      { kind: 'line', id: 2, p1: { x: 10, y: -5 }, p2: { x: 10, y: 5 } },
      { kind: 'line', id: 3, p1: { x: 10, y: 5 }, p2: { x: -10, y: 5 } },
      { kind: 'line', id: 4, p1: { x: -10, y: 5 }, p2: { x: -10, y: -5 } },
      { kind: 'point', id: 5, x: 0, y: 0 },
    ]);
    expect(constraints).toEqual(axisAlignedConstraints);
  });

  it('对齐矩形（v1 design）：7 条约束（4 coincident + 2 parallel + perpendicular）不变', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableAlignedRectangle(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 2, v: 3 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual([
      { kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } },
      { kind: 'line', id: 2, p1: { x: 10, y: 0 }, p2: { x: 10, y: 3 } },
      { kind: 'line', id: 3, p1: { x: 10, y: 3 }, p2: { x: 0, y: 3 } },
      { kind: 'line', id: 4, p1: { x: 0, y: 3 }, p2: { x: 0, y: 0 } },
    ]);
    expect(constraints).toEqual([
      { kind: 'coincident', id: 5, refs: [{ entity: 1, part: 'end' }, { entity: 2, part: 'start' }] },
      { kind: 'coincident', id: 6, refs: [{ entity: 2, part: 'end' }, { entity: 3, part: 'start' }] },
      { kind: 'coincident', id: 7, refs: [{ entity: 3, part: 'end' }, { entity: 4, part: 'start' }] },
      { kind: 'coincident', id: 8, refs: [{ entity: 4, part: 'end' }, { entity: 1, part: 'start' }] },
      { kind: 'parallel', id: 9, refs: [1, 3] },
      { kind: 'parallel', id: 10, refs: [2, 4] },
      { kind: 'perpendicular', id: 11, refs: [1, 2] },
    ]);
  });

  it('中心点圆（v1 design）：单 circle payload 不变', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableCenterCircle(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 3, v: 4 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual([{ kind: 'circle', id: 1, center: { x: 0, y: 0 }, radius: 5 }]);
    expect(constraints).toEqual([]);
  });

  it('周边圆（v1 design）：三点定圆单 circle payload 不变', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestablePerimeterCircle(), harness);

    await click(tool, { u: 1, v: 0 });
    await click(tool, { u: 0, v: -1 });
    await click(tool, { u: -1, v: 0 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toHaveLength(1);
    const circle = entities[0] as { kind: string; center: { x: number; y: number }; radius: number };
    expect(circle.kind).toBe('circle');
    expect(circle.center.x).toBeCloseTo(0, 10);
    expect(circle.center.y).toBeCloseTo(0, 10);
    expect(circle.radius).toBeCloseTo(1, 10);
    expect(constraints).toEqual([]);
  });

  it('Sketch.Point（v1 design）：单 point entity payload 不变', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestablePoint(), harness);

    await tool.callClick(dataEvent({ u: 3, v: 4 }));

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual([{ kind: 'point', id: 1, x: 3, y: 4 }]);
    expect(constraints).toEqual([]);
  });

  it('editor=off + v2 设计在场：仍走 v1 applyUpdate（编辑器开关不改变分派）', async () => {
    const harness = makeHarness({ editor: 'off', activeSketch: legacySketch });
    const tool = await install(new TestableRectangle(), harness);

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities] = harness.applyUpdate.mock.calls[0] as [unknown[]];
    expect(entities).toHaveLength(5);
  });

  it('editor=shadow：仅 applyUpdate（零 v2 批次）', async () => {
    const harness = makeHarness({ editor: 'shadow', activeSketch: legacySketch });
    const tool = await install(new TestableCenterCircle(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 3, v: 4 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
  });
});

// =============================================================================
// Failure closed
// =============================================================================

describe('C2-W04 图元 v2 失败封闭：本地/服务端/写目标/帧', () => {
  it('矩形零面积：零 applyV2Edit + zeroSize + 锚点保留起始点', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableRectangle(), harness);

    await click(tool, P1);
    await click(tool, { u: 0, v: 5 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.zeroSize'));
    expect(tool.anchors).toEqual([P1]);
  });

  it('对齐矩形零高度：零写 + zeroSize', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableAlignedRectangle(), harness);

    await click(tool, P1);
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 2, v: 0 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.zeroSize'));
  });

  it('中心点圆零半径：零写 + zeroSize', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterCircle(), harness);

    await click(tool, P1);
    await click(tool, P1);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.zeroSize'));
    expect(tool.anchors).toEqual([P1]);
  });

  it('非有限锚点（NaN/Infinity）：零 applyV2Edit + primitiveV2InvalidPoint', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableRectangle(), harness);

    await tool.callCommit([{ u: Number.NaN, v: 0 }, { u: 10, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2InvalidPoint'));

    await tool.callCommit([{ u: 0, v: 0 }, { u: Number.POSITIVE_INFINITY, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('服务端拒收：零写、锚点回退起始点、无假实体；重试成功', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableRectangle(), harness);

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
    expect(harness.state.entities.filter((entity) => entity.kind === 'line')).toHaveLength(4);
    expect(tool.anchors).toEqual([]);
  });

  it('传输异常（applyV2Edit throw）：零写、锚点保持起始点', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterCircle(), harness);

    harness.throwNext(new Error('network down'));
    await click(tool, P1);
    await click(tool, { u: 3, v: 4 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(lastToast()).toContain('network down');
    expect(tool.anchors).toEqual([P1]);
  });

  it('工具启动后活动草图切换：零写、退出工具、primitive 稳定错误', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableRectangle(), harness);

    usePartStudioStore.getState().enterSketch('sketch-element-2');
    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged'));
  });

  it('设计视图活动身份不匹配（stale view）：零写 + primitive 写目标错误', async () => {
    const harness = makeHarness({ viewSketchId: 'sketch-element-other' });
    const tool = await install(new TestableAlignedRectangle(), harness);

    await click(tool, P1);
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 2, v: 3 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged'));
  });

  it('安装后设计帧与拾取帧不一致：零写 + primitive 写目标错误', async () => {
    const harness = makeHarness({ includeDesign: false });
    const tool = await install(new TestableRectangle(), harness);
    // 工具安装时无 v2 设计（拾取帧=store 缺省 XY）；随后设计变为旋转 90° 的帧。
    harness.system.v2Design = viewOf(rotatedPlaneDesign());

    await click(tool, P1);
    await click(tool, P2);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged'));
    expect(tool.anchors).toEqual([P1]);
  });

  it('非法 resolvedFrame：分派门 blocked（primitive invalid-frame，零写）', () => {
    const fakeDesign = {
      sketchId,
      definition: {
        plane: {
          resolvedFrame: {
            origin: { x: 0, y: 0, z: 0 },
            xAxis: { x: 0, y: 0, z: 0 },
            yAxis: { x: 0, y: 1, z: 0 },
            normal: { x: 0, y: 0, z: 1 },
          },
        },
      },
    } as unknown as SketchDesignV2Read;
    const system: SketchV2WriteSystem = {
      sketchV2Mode: 'enforce',
      sketchV2EditorMode: 'enforce',
      v2Design: { design: fakeDesign, activeSketchId: ACTIVE_SKETCH_ID },
      applyV2Edit: vi.fn(),
    };
    const plan = resolveSketchV2WritePlan(system, ACTIVE_SKETCH_ID, 'rectangle');
    expect(plan.kind).toBe('blocked');
    if (plan.kind !== 'blocked') throw new Error('expected blocked');
    expect(plan.failure.code).toBe('web-sketch-primitive-v2/invalid-frame');
  });

  it('直接提交（无 UI）：矩形/圆失败均为 primitive 稳定码且零派发', async () => {
    const harness = makeHarness();
    const rectangle = await commitSketchRectangleV2({
      system: harness.system as unknown as SketchV2WriteSystem,
      activeSketchId: ACTIVE_SKETCH_ID,
      variant: 'rectangle',
      points: [P1, { u: 0, v: 5 }],
    });
    expect(rectangle.ok).toBe(false);
    if (!rectangle.ok) expect(rectangle.failure.code).toBe('web-sketch-primitive-v2/degenerate');

    const circle = await commitSketchCircleV2({
      system: harness.system as unknown as SketchV2WriteSystem,
      activeSketchId: ACTIVE_SKETCH_ID,
      variant: 'perimeterCircle',
      points: [{ u: 0, v: 0 }, { u: 2, v: 0 }, { u: 1, v: 0 }],
    });
    expect(circle.ok).toBe(false);
    if (!circle.ok) expect(circle.failure.code).toBe('web-sketch-primitive-v2/degenerate');
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Pure dispatch matrix
// =============================================================================

describe('C2-W04 图元分派矩阵（纯逻辑）', () => {
  const emptyDesign: SketchDesignV2Read = designFromState({
    entities: [],
    vertices: [],
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
  });

  function systemWith(overrides: Partial<SketchV2WriteSystem> = {}): SketchV2WriteSystem {
    return {
      sketchV2Mode: 'enforce',
      sketchV2EditorMode: 'enforce',
      v2Design: viewOf(emptyDesign),
      applyV2Edit: vi.fn(),
      ...overrides,
    };
  }

  it('system 未注册 / editor off·shadow / v2 mode off / 无设计视图 → v1', () => {
    expect(resolveSketchV2WritePlan(undefined, ACTIVE_SKETCH_ID, 'rectangle').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ sketchV2EditorMode: 'off' }), ACTIVE_SKETCH_ID, 'circle').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ sketchV2EditorMode: 'shadow' }), ACTIVE_SKETCH_ID, 'point').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ sketchV2Mode: 'off' }), ACTIVE_SKETCH_ID, 'rectangle').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ v2Design: undefined }), ACTIVE_SKETCH_ID, 'alignedRectangle').kind).toBe('v1');
  });

  it('活动身份不匹配 / 无活动身份 → blocked（零写，不回退 v1）', () => {
    const mismatch = resolveSketchV2WritePlan(systemWith(), 'other-sketch', 'rectangle');
    expect(mismatch.kind).toBe('blocked');
    if (mismatch.kind !== 'blocked') throw new Error('expected blocked');
    expect(mismatch.failure.code).toBe('web-sketch-primitive-v2/write-target-changed');

    const missing = resolveSketchV2WritePlan(systemWith(), undefined, 'circle');
    expect(missing.kind).toBe('blocked');
    if (missing.kind !== 'blocked') throw new Error('expected blocked');
    expect(missing.failure.code).toBe('web-sketch-primitive-v2/design-not-active');
  });

  it('设计身份合法 + 帧合法 → v2（帧来自 resolvedFrame）', () => {
    const plan = resolveSketchV2WritePlan(systemWith(), ACTIVE_SKETCH_ID, 'perimeterCircle');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') throw new Error('expected v2');
    const frame: SketchPlaneFrame = plan.frame;
    expect(frame.origin).toEqual({ x: 0, y: 0, z: 0 });
    expect(frame.normal).toEqual({ x: 0, y: 0, z: 1 });
  });
});

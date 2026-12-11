/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04：草图弧（3 点弧 / 圆心弧 / 相切弧）与正多边形（内切 / 外切）v2
 * 写路径（同一 toolId / 按 active design 分派；VITE_SKETCH_V2_EDITOR=enforce
 * + VITE_SKETCH_V2_MODE≠off + 活动 v2 设计）。
 *
 * 覆盖：
 * - 每变体 v2 批次的操作数/几何/顶点附着/约束与 v1 payload 语义对等；
 * - 相切弧：line 持久顶点锚定（vertexAttachments）、tangent 约束映射、
 *   无前段/锚点失效/几何退化 fail-closed、失败重试；
 * - 多边形：构造圆 + N 共享顶点 line 闭环、equal/angle 约束对等、N 边界
 *   （3..50）、构造模式、退化零写；
 * - v1 design / editor off·shadow：仅既有 `applyUpdate`，payload 逐字一致；
 * - 写目标切换/设计身份不匹配/非法帧/服务端拒收/传输异常：零写；
 * - Bezier/Midline 保持 v1-only（不构造 v2 批次）；Spline 的 v2 路径见
 *   `sketch-spline-v2.test.ts`（C2-W04 SPLINE 切片，同一 toolId）。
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
  SketchArc3PointTool,
  SketchBezierTool,
  SketchCenterArcTool,
  SketchCircumscribedPolygonTool,
  SketchInscribedPolygonTool,
  SketchMidlineTool,
} from '../tools/sketch/SketchCreateTool.js';
import { SketchTangentArcTool } from '../tools/sketch/SketchTangentArcTool.js';
import {
  commitSketchArcV2,
  commitSketchPolygonV2,
  commitSketchTangentArcV2,
  findTangentArcAnchorV2,
  isTangentArcV2ConstraintSupported,
  planTangentArcV2Constraint,
  resolveTangentArcAnchorV2,
} from '../tools/sketch/sketch-arc-polygon-v2-logic.js';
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
  resolvedFrame: unknown = planeFrame,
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
      resolvedFrame,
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

function designFromState(state: DesignState, resolvedFrame: unknown = planeFrame): SketchDesignV2Read {
  const raw = {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: state.sketchRevision,
    designHash: state.designHash,
    journalSeq: state.journalSeq,
    definition: definitionPayload(state.entities, state.vertices, resolvedFrame),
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
  const raw = {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: {
      ...definitionPayload([], []),
      plane: {
        ...(definitionPayload([], []).plane as Record<string, unknown>),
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

/** 服务端对每类可写实体分配的结构角色序（模拟器语义，非契约规定）。 */
function structuralRoles(kind: string): string[] {
  switch (kind) {
    case 'line':
      return ['start', 'end'];
    case 'circle':
      return ['center'];
    case 'point':
      return [];
    case 'arc':
      return ['start', 'end', 'center'];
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
  if (geometry.kind === 'arc') {
    const center = geometry.center as { x: number; y: number };
    if (role === 'center') return center;
    const radius = geometry.radius as number;
    const angle = role === 'start' ? (geometry.startAngle as number) : (geometry.endAngle as number);
    return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
  }
  throw new Error(`entity kind ${String(geometry.kind)} has no vertex roles`);
}

interface HarnessOptions {
  readonly editor?: SketchV2EditorMode;
  readonly mode?: SketchV2Mode;
  readonly includeDesign?: boolean;
  readonly viewSketchId?: string;
  readonly activeSketch?: SketchDto;
  readonly readBlockedReason?: string;
  readonly initialEntities?: readonly EntityState[];
  readonly initialVertices?: readonly VertexState[];
  readonly resolvedFrame?: unknown;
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
  refreshView(): void;
}

/** 记录并"持久化"每次 v2 批次（稳定 ID/共享顶点只由服务端语义模拟产生）。 */
/** 初始设计深拷贝：共享顶点 owner 模拟会原地修改，fixture 不得跨 harness 泄漏。 */
function cloneEntityState(entity: EntityState): EntityState {
  return {
    ...entity,
    vertexIds: [...entity.vertexIds],
    geometry: JSON.parse(JSON.stringify(entity.geometry)) as unknown,
  };
}

function cloneVertexState(vertex: VertexState): VertexState {
  return {
    ...vertex,
    nominal: { ...vertex.nominal },
    ...(vertex.sharedOwners === undefined
      ? {}
      : { sharedOwners: vertex.sharedOwners.map((owner) => ({ ...owner })) }),
  };
}

function makeHarness(options: HarnessOptions = {}): Harness {
  const state: DesignState = {
    entities: (options.initialEntities ?? []).map(cloneEntityState),
    vertices: (options.initialVertices ?? []).map(cloneVertexState),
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
  const design = (): SketchDesignV2Read => designFromState(state, options.resolvedFrame);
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
    const builder = createSketchEditBatch(design(), { batchId: `arc-polygon-tool-${requests.length}` });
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
    refreshView: () => {
      system.v2Design = viewOf(design(), options.viewSketchId ?? ACTIVE_SKETCH_ID);
    },
  };
}

/** 一条水平直线 (0,0)→(10,0)：相切弧的持久端点来源。 */
function lineFixture(): { entities: EntityState[]; vertices: VertexState[] } {
  const entityId = cid(50);
  const startVertexId = cid(51);
  const endVertexId = cid(52);
  return {
    entities: [{
      id: entityId,
      kind: 'line',
      class: 'normal',
      origin: 'user',
      vertexIds: [startVertexId, endVertexId],
      geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    }],
    vertices: [
      { id: startVertexId, ownerEntityId: entityId, role: 'start', nominal: { x: 0, y: 0 }, nominalSource: 'user' },
      { id: endVertexId, ownerEntityId: entityId, role: 'end', nominal: { x: 10, y: 0 }, nominalSource: 'user' },
    ],
  };
}

const LINE_FIXTURE = lineFixture();
const LINE_ENTITY_ID = LINE_FIXTURE.entities[0]!.id;
const LINE_START_VERTEX_ID = LINE_FIXTURE.vertices[0]!.id;
const LINE_END_VERTEX_ID = LINE_FIXTURE.vertices[1]!.id;

// =============================================================================
// Tool test doubles
// =============================================================================

class TestableArc3Point extends SketchArc3PointTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestableCenterArc extends SketchCenterArcTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestableTangentArc extends SketchTangentArcTool {
  public callClick(ev: BeButtonEvent): Promise<unknown> { return this.onDataButtonDown(ev); }
}

class TestableInscribedPolygon extends SketchInscribedPolygonTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestableCircumscribedPolygon extends SketchCircumscribedPolygonTool {
  public get anchors(): readonly SketchPoint2[] { return this.anchorPoints; }
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
  public draft(points: SketchPoint2[]) { return this.buildShape(points); }
}

class TestableBezier extends SketchBezierTool {
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
}

class TestableMidline extends SketchMidlineTool {
  public callCommit(points: SketchPoint2[]): Promise<void> { return this.commitAnchors(points); }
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

async function click(
  tool: { onDataButtonDown(ev: BeButtonEvent): Promise<unknown> },
  point: SketchPoint2,
): Promise<void> {
  await tool.onDataButtonDown(dataEvent(point));
}

async function install<
  T extends { onPostInstall(): Promise<void> },
>(tool: T, harness: Harness): Promise<T> {
  systemRef.current = harness.system;
  await tool.onPostInstall();
  return tool;
}

function keyEvent(key: string): KeyboardEvent {
  return { key, preventDefault: () => { /* noop */ } } as unknown as KeyboardEvent;
}

/** 通过真实键盘通道设置多边形边数（3..50；Enter 会提交，不在此发送）。 */
async function setPolygonSides(
  tool: { onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<unknown> },
  sides: number,
): Promise<void> {
  for (const char of String(sides)) {
    await tool.onKeyTransition(true, keyEvent(char));
  }
}

// =============================================================================
// Request inspection
// =============================================================================

interface CreateOpView {
  readonly kind: 'createEntity';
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
  readonly draftKey: string;
  readonly constraintKind: string;
  readonly bindings: readonly BindingView[];
  readonly dimension?: {
    readonly subfamily: string;
    readonly driving: boolean;
    readonly branch?: string;
    readonly nominal: { readonly value: number; readonly unit: string };
  };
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

function lastRequest(harness: Harness): SketchEditRequestV2 {
  const request = harness.requests[harness.requests.length - 1];
  if (request === undefined) throw new Error('expected at least one v2 request');
  return request;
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

// =============================================================================
// Arc3Point
// =============================================================================

describe('C2-W04 Arc3Point v2', () => {
  const START: SketchPoint2 = { u: 0, v: 0 };
  const END: SketchPoint2 = { u: 10, v: 0 };
  const ON_ARC: SketchPoint2 = { u: 5, v: 5 };

  it('单 arc createEntity；几何与 v1 buildShape 同一算法；无约束；零 applyUpdate', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableArc3Point(), harness);

    await click(tool, START);
    await click(tool, END);
    await click(tool, ON_ARC);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = opsOf(harness.requests[0]);
    expect(ops).toHaveLength(1);
    const create = createsOf(harness.requests[0])[0]!;
    expect(create.entityClass).toBe('normal');
    expect(create.geometry.kind).toBe('arc');
    expect(create.vertexAttachments).toBeUndefined();
    expect(constraintsOf(harness.requests[0])).toHaveLength(0);

    // v1 同一三点定圆换算：v2 以 endAngle=startAngle+sweep 保留有符号扫角。
    const draft = new TestableArc3Point().draft([START, END, ON_ARC]);
    const v1Arc = (draft?.entities ?? [])[0] as {
      center: { x: number; y: number };
      radius: number;
      startAngle: number;
      sweepAngle: number;
    };
    const geometry = create.geometry as unknown as {
      center: { x: number; y: number };
      radius: number;
      startAngle: number;
      endAngle: number;
    };
    expect(geometry.center.x).toBeCloseTo(v1Arc.center.x, 12);
    expect(geometry.center.y).toBeCloseTo(v1Arc.center.y, 12);
    expect(geometry.radius).toBeCloseTo(v1Arc.radius, 12);
    expect(geometry.startAngle).toBeCloseTo(v1Arc.startAngle, 12);
    expect(geometry.endAngle).toBeCloseTo(v1Arc.startAngle + v1Arc.sweepAngle, 12);
    // 已知几何（圆 (5,0) 半径 5；起点角 π、终点角 0）。
    expect(geometry.center.x).toBeCloseTo(5, 10);
    expect(geometry.center.y).toBeCloseTo(0, 10);
    expect(geometry.radius).toBeCloseTo(5, 10);
    expect(geometry.endAngle).toBeCloseTo(0, 10);

    // 服务端持久化：1 arc 实体 + 3 顶点（start/end/center）。
    expect(harness.state.entities).toHaveLength(1);
    expect(harness.state.entities[0]!.kind).toBe('arc');
    expect(harness.state.entities[0]!.vertexIds).toHaveLength(3);
    expect(tool.anchors).toEqual([]);
  });

  it('三点共线/重合：本地 fail-closed 零写 + colinearArc，锚点保留起点', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableArc3Point(), harness);

    await tool.callCommit([{ u: 0, v: 0 }, { u: 10, v: 0 }, { u: 5, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.colinearArc'));
    expect(tool.anchors).toEqual([{ u: 0, v: 0 }]);

    await tool.callCommit([{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 5, v: 5 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('非有限点：零写 + primitiveV2InvalidPoint', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableArc3Point(), harness);

    await tool.callCommit([{ u: 0, v: 0 }, { u: Number.NaN, v: 0 }, { u: 5, v: 5 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2InvalidPoint'));
  });

  it('构造模式：arc entityClass=construction', async () => {
    usePartStudioStore.setState({
      sketch: { ...usePartStudioStore.getState().sketch, constructionMode: true },
    });
    const harness = makeHarness();
    const tool = await install(new TestableArc3Point(), harness);
    await click(tool, START);
    await click(tool, END);
    await click(tool, ON_ARC);
    expect(createsOf(harness.requests[0])[0]!.entityClass).toBe('construction');
  });

  it('v1 design：仅 applyUpdate，payload 与 v1 buildShape 逐字一致', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableArc3Point(), harness);
    await click(tool, START);
    await click(tool, END);
    await click(tool, ON_ARC);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    // 新实例比对：`draft()` 会推进工具自己的 v1 `_nextId`，不得污染提交 payload 断言。
    expect(entities).toEqual(new TestableArc3Point().draft([START, END, ON_ARC])?.entities);
    expect(constraints).toEqual([]);
  });
});

// =============================================================================
// CenterArc
// =============================================================================

describe('C2-W04 CenterArc v2', () => {
  const CENTER: SketchPoint2 = { u: 0, v: 0 };
  const START: SketchPoint2 = { u: 5, v: 0 };
  const END: SketchPoint2 = { u: 0, v: 5 };

  it('单 arc createEntity；半径/起角/扫角与 v1 同公式；无约束', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterArc(), harness);

    await click(tool, CENTER);
    await click(tool, START);
    await click(tool, END);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const create = createsOf(harness.requests[0])[0]!;
    const geometry = create.geometry as unknown as {
      center: { x: number; y: number };
      radius: number;
      startAngle: number;
      endAngle: number;
    };
    expect(geometry.center).toEqual({ x: 0, y: 0 });
    expect(geometry.radius).toBeCloseTo(5, 12);
    expect(geometry.startAngle).toBeCloseTo(0, 12);
    expect(geometry.endAngle).toBeCloseTo(Math.PI / 2, 12);
    expect(constraintsOf(harness.requests[0])).toHaveLength(0);

    const draft = new TestableCenterArc().draft([CENTER, START, END]);
    const v1Arc = (draft?.entities ?? [])[0] as { startAngle: number; sweepAngle: number };
    expect(geometry.endAngle).toBeCloseTo(v1Arc.startAngle + v1Arc.sweepAngle, 12);
    expect(tool.anchors).toEqual([]);
  });

  it('扫角≈0（终点与起点同向）：零写 + colinearArc', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterArc(), harness);

    await tool.callCommit([{ u: 0, v: 0 }, { u: 5, v: 0 }, { u: 10, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.colinearArc'));
  });

  it('零半径：零写 + colinearArc', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterArc(), harness);
    await tool.callCommit([{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 0, v: 5 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('v1 design：仅 applyUpdate，payload 与 v1 buildShape 逐字一致', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableCenterArc(), harness);
    await click(tool, CENTER);
    await click(tool, START);
    await click(tool, END);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    expect(entities).toEqual(new TestableCenterArc().draft([CENTER, START, END])?.entities);
    expect(constraints).toEqual([]);
  });
});

// =============================================================================
// TangentArc
// =============================================================================

describe('C2-W04 TangentArc v2：line 持久顶点锚定 + tangent 约束', () => {
  function tangentHarness(): Harness {
    return makeHarness({
      initialEntities: LINE_FIXTURE.entities,
      initialVertices: LINE_FIXTURE.vertices,
    });
  }

  it('首击 line 起点 (0,0)、次击 (5,5)：arc start 附着 + tangent(arc,line)；零 applyUpdate', async () => {
    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);

    await click(tool, { u: 0.5, v: 0 });
    await click(tool, { u: 5, v: 5 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = opsOf(lastRequest(harness));
    expect(ops).toHaveLength(2);
    const creates = createsOf(lastRequest(harness));
    const constraints = constraintsOf(lastRequest(harness));
    expect(creates).toHaveLength(1);
    expect(constraints).toHaveLength(1);

    const arc = creates[0]!;
    expect(arc.entityClass).toBe('normal');
    expect(arc.vertexAttachments).toEqual([{
      role: 'start',
      target: {
        kind: 'vertex',
        entityId: LINE_ENTITY_ID,
        vertexId: LINE_START_VERTEX_ID,
        role: 'start',
      },
    }]);
    const geometry = arc.geometry as unknown as {
      center: { x: number; y: number };
      radius: number;
      startAngle: number;
      endAngle: number;
    };
    // v1 `_buildArc`：切点 (0,0)、切向 (1,0)、终点 (5,5) → 圆心 (0,5)、R=5。
    expect(geometry.center.x).toBeCloseTo(0, 10);
    expect(geometry.center.y).toBeCloseTo(5, 10);
    expect(geometry.radius).toBeCloseTo(5, 10);
    expect(geometry.startAngle).toBeCloseTo(-Math.PI / 2, 10);
    expect(geometry.endAngle).toBeCloseTo(0, 10);

    // tangent(arc, line)：v1 refs [arc.id, lineId] 的 v2 等价映射。
    expect(constraints[0]!.constraintKind).toBe('tangent');
    expect(constraints[0]!.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: arc.draftKey }, role: 'a' },
      { ref: { kind: 'entity', entityId: LINE_ENTITY_ID }, role: 'b' },
    ]);

    // 共享顶点：arc.start 与 line.start 是同一持久顶点（两 owner）。
    const arcEntity = harness.state.entities.find((entity) => entity.kind === 'arc')!;
    expect(arcEntity.vertexIds[0]).toBe(LINE_START_VERTEX_ID);
    const sharedVertex = harness.state.vertices.find((vertex) => vertex.id === LINE_START_VERTEX_ID)!;
    expect(sharedVertex.ownerEntityId).toBe(LINE_ENTITY_ID);
    expect(sharedVertex.sharedOwners).toEqual([{ entityId: arcEntity.id, role: 'start' }]);
  });

  it('首击 line 终点 (10,0)：附着 role=end、切向指向线内（弧镜像侧）', async () => {
    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);

    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 10, v: 10 });

    const arc = createsOf(lastRequest(harness))[0]!;
    expect(arc.vertexAttachments).toEqual([{
      role: 'start',
      target: {
        kind: 'vertex',
        entityId: LINE_ENTITY_ID,
        vertexId: LINE_END_VERTEX_ID,
        role: 'end',
      },
    }]);
    const geometry = arc.geometry as unknown as {
      center: { x: number; y: number };
      radius: number;
    };
    // v1 W28 live 采样同形：切点 (10,0)、切向 (-1,0)、终点 (10,10) → 圆心 (10,5)、R=5。
    expect(geometry.center.x).toBeCloseTo(10, 10);
    expect(geometry.center.y).toBeCloseTo(5, 10);
    expect(geometry.radius).toBeCloseTo(5, 10);
  });

  it('无前段（空设计/远离 line 端点）：不构造批次，保持 v1 startOnEndpoint 提示', async () => {
    const empty = makeHarness();
    const emptyTool = await install(new TestableTangentArc(), empty);
    await click(emptyTool, { u: 0, v: 0 });
    expect(empty.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.tangentArc.toasts.startOnEndpoint'));

    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);
    await click(tool, { u: 50, v: 50 });
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.tangentArc.toasts.startOnEndpoint'));
  });

  it('锚点失效（外部删除 line）：次击零写 + tangentArcV2AnchorChanged', async () => {
    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);

    await click(tool, { u: 0, v: 0 });
    expect(harness.applyV2Edit).not.toHaveBeenCalled();

    harness.state.entities = [];
    harness.state.vertices = [];
    harness.refreshView();

    await click(tool, { u: 5, v: 5 });
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.state.entities).toHaveLength(0);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.tangentArcV2AnchorChanged'));
  });

  it('退化（终点落在切线上）：零写 + v1 tangent degenerate 文案', async () => {
    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 5, v: 0 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.tangentArc.toasts.degenerate'));
  });

  it('服务端拒收：零写、锚点保留可重试；重试成功且附着同一持久顶点', async () => {
    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);

    await click(tool, { u: 0, v: 0 });
    harness.failNext({ ok: false, error: 'base revision is stale', code: 'sketch/base-stale' });
    await click(tool, { u: 5, v: 5 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.state.entities.filter((entity) => entity.kind === 'arc')).toHaveLength(0);
    expect(lastToast()).toContain('base revision is stale');

    await click(tool, { u: 5, v: 5 });
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    const retry = createsOf(lastRequest(harness))[0]!;
    expect(retry.vertexAttachments).toEqual([{
      role: 'start',
      target: {
        kind: 'vertex',
        entityId: LINE_ENTITY_ID,
        vertexId: LINE_START_VERTEX_ID,
        role: 'start',
      },
    }]);
    expect(harness.state.entities.filter((entity) => entity.kind === 'arc')).toHaveLength(1);
  });

  it('构造模式：arc entityClass=construction（约束不带实体类）', async () => {
    usePartStudioStore.setState({
      sketch: { ...usePartStudioStore.getState().sketch, constructionMode: true },
    });
    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);
    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 5, v: 5 });
    expect(createsOf(lastRequest(harness))[0]!.entityClass).toBe('construction');
  });

  it('tangent 约束在 shared catalog 中可表达（2..2 / G1）', () => {
    expect(isTangentArcV2ConstraintSupported()).toBe(true);
    expect(planTangentArcV2Constraint().ok).toBe(true);
  });

  it('tangent 约束不可表达（契约行缺失/形状不符）：稳定 constraint-unsupported、零写', () => {
    const missing = planTangentArcV2Constraint({});
    expect(missing.ok).toBe(false);
    if (missing.ok) throw new Error('expected unsupported');
    expect(missing.failure.code).toBe('web-sketch-primitive-v2/constraint-unsupported');
    expect(missing.failure.zeroWrite).toBe(true);
    expect(missing.failure.messageKey).toBe(
      'partStudio.sketch.create.toasts.tangentArcV2ConstraintUnsupported',
    );

    // 形状不符（binding 上限错误 / 缺 G1）：同样 fail-closed。
    expect(planTangentArcV2Constraint({
      tangent: { kind: 'tangent', minBindings: 2, maxBindings: 3 },
    }).ok).toBe(false);
    expect(planTangentArcV2Constraint({
      tangent: { kind: 'tangent', minBindings: 2, maxBindings: 2 },
    }).ok).toBe(false);
    // 显式合法行是唯一放行形状。
    expect(planTangentArcV2Constraint({
      tangent: { kind: 'tangent', minBindings: 2, maxBindings: 2, continuity: 'G1' },
    }).ok).toBe(true);
  });

  it('纯逻辑：锚点拾取/重解析按持久身份与 role；非有限/远处被拒', () => {
    const harness = tangentHarness();
    const design = harness.design();
    expect(findTangentArcAnchorV2(design, { u: 0.5, v: 0 })).toMatchObject({
      entityId: LINE_ENTITY_ID,
      vertexId: LINE_START_VERTEX_ID,
      role: 'start',
      point: { u: 0, v: 0 },
    });
    expect(findTangentArcAnchorV2(design, { u: 10.5, v: 0 })).toMatchObject({
      vertexId: LINE_END_VERTEX_ID,
      role: 'end',
      point: { u: 10, v: 0 },
    });
    expect(findTangentArcAnchorV2(design, { u: 5, v: 5 })).toBeUndefined();
    expect(findTangentArcAnchorV2(design, { u: Number.NaN, v: 0 })).toBeUndefined();

    const anchor = findTangentArcAnchorV2(design, { u: 0, v: 0 })!;
    expect(resolveTangentArcAnchorV2(design, anchor)).toEqual(anchor);
    expect(resolveTangentArcAnchorV2(design, { ...anchor, vertexId: LINE_END_VERTEX_ID })).toBeUndefined();
    expect(resolveTangentArcAnchorV2(design, { ...anchor, entityId: cid(999) })).toBeUndefined();
  });

  it('v1 design：既有 payload（arc + coincident + tangent）逐字不变', async () => {
    const legacyTangentSketch: SketchDto = {
      id: 'sk-1',
      entities: [{
        kind: 'line', id: 7, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 },
      }],
      constraints: [],
      solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
    };
    // editor 仍 enforce，但无 v2 设计 → v1 分派（既有 payload 逐字不变）。
    const harness = makeHarness({ includeDesign: false, activeSketch: legacyTangentSketch });
    const tool = await install(new TestableTangentArc(), harness);

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 5, v: 5 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [
      { kind: string; id: number }[],
      { kind: string; id: number; refs: unknown[] }[],
    ];
    expect(entities).toHaveLength(2);
    expect(entities[1]!.kind).toBe('arc');
    expect(constraints.map((constraint) => constraint.kind)).toEqual(['coincident', 'tangent']);
    expect(constraints[0]!.refs).toEqual([
      { entity: entities[1]!.id, part: 'start' },
      { entity: 7, part: 'start' },
    ]);
    expect(constraints[1]!.refs).toEqual([entities[1]!.id, 7]);
  });

  it('启动后切换活动草图：零写、清锚、退出工具', async () => {
    const harness = tangentHarness();
    const tool = await install(new TestableTangentArc(), harness);

    usePartStudioStore.getState().enterSketch('sketch-element-2');
    await click(tool, { u: 0, v: 0 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged'));
  });
});

// =============================================================================
// Polygon
// =============================================================================

describe('C2-W04 Polygon v2：内切', () => {
  const CENTER: SketchPoint2 = { u: 0, v: 0 };
  const RADIUS_POINT: SketchPoint2 = { u: 10, v: 0 };

  it('默认 6 边：1 construction 圆 + 6 line 共享顶点闭环 + 5 equal + 6 angle', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableInscribedPolygon(), harness);

    await click(tool, CENTER);
    await click(tool, RADIUS_POINT);
    await click(tool, RADIUS_POINT);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    const ops = opsOf(lastRequest(harness));
    const creates = createsOf(lastRequest(harness));
    const constraints = constraintsOf(lastRequest(harness));
    expect(ops).toHaveLength(18);
    expect(creates).toHaveLength(7); // 1 circle + 6 line
    expect(constraints).toHaveLength(11); // 5 equal + 6 angle

    expect(creates[0]!.geometry.kind).toBe('circle');
    expect(creates[0]!.entityClass).toBe('construction');
    expect(creates.slice(1).every((create) => create.geometry.kind === 'line')).toBe(true);
    expect(creates.slice(1).map((create) => create.entityClass)).toEqual(
      Array.from({ length: 6 }, () => 'normal'),
    );

    // 几何与 v1 buildShape 同一 regularPolygonVertices 公式。
    const draft = new TestableInscribedPolygon().draft([CENTER, RADIUS_POINT]);
    const v1Entities = draft?.entities ?? [];
    const v1Circle = v1Entities[0] as { center: { x: number; y: number }; radius: number };
    expect((creates[0]!.geometry as { center: { x: number; y: number } }).center).toEqual(v1Circle.center);
    expect((creates[0]!.geometry as { radius: number }).radius).toBeCloseTo(v1Circle.radius, 12);
    for (let index = 0; index < 6; index++) {
      const v1Line = v1Entities[index + 1] as { p1: { x: number; y: number }; p2: { x: number; y: number } };
      const geometry = creates[index + 1]!.geometry as {
        start: { x: number; y: number };
        end: { x: number; y: number };
      };
      expect(geometry.start.x).toBeCloseTo(v1Line.p1.x, 12);
      expect(geometry.start.y).toBeCloseTo(v1Line.p1.y, 12);
      expect(geometry.end.x).toBeCloseTo(v1Line.p2.x, 12);
      expect(geometry.end.y).toBeCloseTo(v1Line.p2.y, 12);
    }

    // 约束：equal 逐项映射（line0↔lineK）+ angle 外角 2π/N。
    const equal = constraints.filter((constraint) => constraint.constraintKind === 'equal');
    const angle = constraints.filter((constraint) => constraint.constraintKind === 'dimension');
    expect(equal).toHaveLength(5);
    expect(angle).toHaveLength(6);
    const turn = (2 * Math.PI) / 6;
    for (let index = 0; index < 5; index++) {
      expect(equal[index]!.bindings).toEqual([
        { ref: { kind: 'draftEntity', draftKey: creates[1]!.draftKey }, role: 'a' },
        { ref: { kind: 'draftEntity', draftKey: creates[index + 2]!.draftKey }, role: 'b' },
      ]);
    }
    for (let index = 0; index < 6; index++) {
      expect(angle[index]!.bindings).toEqual([
        { ref: { kind: 'draftEntity', draftKey: creates[index + 1]!.draftKey }, role: 'a' },
        { ref: { kind: 'draftEntity', draftKey: creates[((index + 1) % 6) + 1]!.draftKey }, role: 'b' },
      ]);
      expect(angle[index]!.dimension).toEqual({
        subfamily: 'angle',
        driving: true,
        branch: 'directed',
        nominal: { value: turn, unit: 'rad', dimension: { angle: 1 } },
      });
    }

    // 服务端持久化：1 circle + 6 line；6 个共享角顶点闭环（每角两 owner）。
    const lines = harness.state.entities.filter((entity) => entity.kind === 'line');
    expect(harness.state.entities.filter((entity) => entity.kind === 'circle')).toHaveLength(1);
    expect(lines).toHaveLength(6);
    const cornerIds = lines.flatMap((line) => line.vertexIds);
    expect(cornerIds).toHaveLength(12);
    expect(new Set(cornerIds).size).toBe(6);
    for (let index = 0; index < 6; index++) {
      expect(lines[(index + 1) % 6]!.vertexIds[0]).toBe(lines[index]!.vertexIds[1]);
    }
    for (const vertexId of new Set(cornerIds)) {
      const vertex = harness.state.vertices.find((candidate) => candidate.id === vertexId)!;
      expect(vertex.sharedOwners).toHaveLength(1);
    }
    expect(tool.anchors).toEqual([]);
  });

  it('3 边边界：4 creates + 5 constraints；几何与 v1 一致', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableInscribedPolygon(), harness);

    await click(tool, CENTER);
    await click(tool, RADIUS_POINT);
    await setPolygonSides(tool, 3);
    await tool.callCommit([CENTER, RADIUS_POINT]);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(createsOf(lastRequest(harness))).toHaveLength(4);
    const constraints = constraintsOf(lastRequest(harness));
    expect(constraints.filter((constraint) => constraint.constraintKind === 'equal')).toHaveLength(2);
    expect(constraints.filter((constraint) => constraint.constraintKind === 'dimension')).toHaveLength(3);
    const draft = tool.draft([CENTER, RADIUS_POINT]);
    const v1Triangle = draft?.entities ?? [];
    expect(v1Triangle).toHaveLength(4);
  });

  it('50 边上界：51 creates + 99 constraints；零写失败', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableInscribedPolygon(), harness);

    await click(tool, CENTER);
    await click(tool, RADIUS_POINT);
    await setPolygonSides(tool, 50);
    await tool.callCommit([CENTER, RADIUS_POINT]);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(createsOf(lastRequest(harness))).toHaveLength(51);
    const constraints = constraintsOf(lastRequest(harness));
    expect(constraints.filter((constraint) => constraint.constraintKind === 'equal')).toHaveLength(49);
    expect(constraints.filter((constraint) => constraint.constraintKind === 'dimension')).toHaveLength(50);
  });

  it('构造模式：line=construction；构造圆恒 construction', async () => {
    usePartStudioStore.setState({
      sketch: { ...usePartStudioStore.getState().sketch, constructionMode: true },
    });
    const harness = makeHarness();
    const tool = await install(new TestableInscribedPolygon(), harness);
    await click(tool, CENTER);
    await click(tool, RADIUS_POINT);
    await click(tool, RADIUS_POINT);

    const creates = createsOf(lastRequest(harness));
    expect(creates[0]!.entityClass).toBe('construction');
    expect(creates.slice(1).every((create) => create.entityClass === 'construction')).toBe(true);
  });

  it('零构造半径：零写 + polygonDegenerate，锚点保留圆心', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableInscribedPolygon(), harness);
    await click(tool, CENTER);
    await click(tool, CENTER);
    await click(tool, CENTER);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.polygonDegenerate'));
    expect(tool.anchors).toEqual([CENTER]);
  });

  it('v1 design：仅 applyUpdate，payload 与 v1 buildShape 逐字一致', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableInscribedPolygon(), harness);
    await click(tool, CENTER);
    await click(tool, RADIUS_POINT);
    await click(tool, RADIUS_POINT);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    const draft = new TestableInscribedPolygon().draft([CENTER, RADIUS_POINT]);
    expect(entities).toEqual(draft?.entities);
    expect(constraints).toEqual(draft?.constraints);
  });
});

describe('C2-W04 Polygon v2：外切', () => {
  const CENTER: SketchPoint2 = { u: 0, v: 0 };
  const RADIUS_POINT: SketchPoint2 = { u: 10, v: 0 };

  it('5 边：1 construction 圆 + 5 line 共享顶点 + 4 equal + 5 angle；几何与 v1 一致', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCircumscribedPolygon(), harness);

    await click(tool, CENTER);
    await click(tool, RADIUS_POINT);
    await setPolygonSides(tool, 5);
    await tool.callCommit([CENTER, RADIUS_POINT]);

    const creates = createsOf(lastRequest(harness));
    const constraints = constraintsOf(lastRequest(harness));
    expect(creates).toHaveLength(6);
    expect(constraints.filter((constraint) => constraint.constraintKind === 'equal')).toHaveLength(4);
    expect(constraints.filter((constraint) => constraint.constraintKind === 'dimension')).toHaveLength(5);

    const draft = tool.draft([CENTER, RADIUS_POINT]);
    const v1Entities = draft?.entities ?? [];
    // 外切：顶点半径 = 构造圆半径 10。
    for (let index = 0; index < 5; index++) {
      const v1Line = v1Entities[index + 1] as { p1: { x: number; y: number }; p2: { x: number; y: number } };
      const geometry = creates[index + 1]!.geometry as {
        start: { x: number; y: number };
        end: { x: number; y: number };
      };
      expect(geometry.start.x).toBeCloseTo(v1Line.p1.x, 12);
      expect(geometry.start.y).toBeCloseTo(v1Line.p1.y, 12);
      expect(geometry.end.x).toBeCloseTo(v1Line.p2.x, 12);
      expect(geometry.end.y).toBeCloseTo(v1Line.p2.y, 12);
    }
    const lines = harness.state.entities.filter((entity) => entity.kind === 'line');
    expect(new Set(lines.flatMap((line) => line.vertexIds)).size).toBe(5);
  });

  it('v1 design：仅 applyUpdate，payload 与 v1 buildShape 逐字一致', async () => {
    const harness = makeHarness({ includeDesign: false, activeSketch: legacySketch });
    const tool = await install(new TestableCircumscribedPolygon(), harness);
    await click(tool, CENTER);
    await click(tool, RADIUS_POINT);
    await click(tool, RADIUS_POINT);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    const [entities, constraints] = harness.applyUpdate.mock.calls[0] as [unknown[], unknown[]];
    const draft = new TestableCircumscribedPolygon().draft([CENTER, RADIUS_POINT]);
    expect(entities).toEqual(draft?.entities);
    expect(constraints).toEqual(draft?.constraints);
  });
});

// =============================================================================
// Direct commit guards (sides / points)
// =============================================================================

describe('C2-W04 弧/多边形直接提交守卫', () => {
  it('多边形边数越界（2/51）：稳定 degenerate、零派发', async () => {
    const harness = makeHarness();
    const system = harness.system as unknown as SketchV2WriteSystem;
    for (const sides of [2, 51]) {
      const result = await commitSketchPolygonV2({
        system,
        activeSketchId: ACTIVE_SKETCH_ID,
        variant: 'polygonInscribed',
        points: [{ u: 0, v: 0 }, { u: 10, v: 0 }],
        sides,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.failure.code).toBe('web-sketch-primitive-v2/degenerate');
    }
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('相切弧非有限终点：invalid-point、零派发', async () => {
    const harness = makeHarness({
      initialEntities: LINE_FIXTURE.entities,
      initialVertices: LINE_FIXTURE.vertices,
    });
    const anchor = findTangentArcAnchorV2(harness.design(), { u: 0, v: 0 })!;
    const result = await commitSketchTangentArcV2({
      system: harness.system as unknown as SketchV2WriteSystem,
      activeSketchId: ACTIVE_SKETCH_ID,
      anchor,
      end: { u: Number.POSITIVE_INFINITY, v: 0 },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.code).toBe('web-sketch-primitive-v2/invalid-point');
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('弧/多边形无 v2 设计：design-not-active、零派发（不回退 legacy）', async () => {
    const harness = makeHarness({ includeDesign: false });
    const system = harness.system as unknown as SketchV2WriteSystem;
    const arc = await commitSketchArcV2({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      variant: 'centerArc',
      points: [{ u: 0, v: 0 }, { u: 5, v: 0 }, { u: 0, v: 5 }],
    });
    expect(arc.ok).toBe(false);
    if (!arc.ok) expect(arc.failure.code).toBe('web-sketch-primitive-v2/design-not-active');
    const polygon = await commitSketchPolygonV2({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      variant: 'polygonInscribed',
      points: [{ u: 0, v: 0 }, { u: 10, v: 0 }],
      sides: 6,
    });
    expect(polygon.ok).toBe(false);
    if (!polygon.ok) expect(polygon.failure.code).toBe('web-sketch-primitive-v2/design-not-active');
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Failure closed (tool level)
// =============================================================================

describe('C2-W04 弧/多边形失败封闭', () => {
  const CENTER: SketchPoint2 = { u: 0, v: 0 };
  const START: SketchPoint2 = { u: 5, v: 0 };
  const END: SketchPoint2 = { u: 0, v: 5 };

  it('服务端拒收（圆心弧）：零写、无假实体、锚点回退起点；重试成功', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterArc(), harness);

    harness.failNext({ ok: false, error: 'base revision is stale', code: 'sketch/base-stale' });
    await click(tool, CENTER);
    await click(tool, START);
    await click(tool, END);

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toContain('base revision is stale');
    expect(harness.state.entities).toHaveLength(0);
    expect(tool.anchors).toEqual([CENTER]);

    await click(tool, START);
    await click(tool, END);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(harness.state.entities.filter((entity) => entity.kind === 'arc')).toHaveLength(1);
    expect(tool.anchors).toEqual([]);
  });

  it('传输异常（多边形）：零写、锚点保留圆心', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableInscribedPolygon(), harness);

    harness.throwNext(new Error('network down'));
    await click(tool, CENTER);
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 10, v: 0 });

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(lastToast()).toContain('network down');
    expect(tool.anchors).toEqual([CENTER]);
  });

  it('工具启动后活动草图切换（圆心弧）：零写、退出工具、primitive 稳定错误', async () => {
    const harness = makeHarness();
    const tool = await install(new TestableCenterArc(), harness);

    usePartStudioStore.getState().enterSketch('sketch-element-2');
    await click(tool, CENTER);
    await click(tool, START);
    await click(tool, END);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged'));
  });

  it('设计视图活动身份不匹配（多边形）：零写 + primitive 写目标错误', async () => {
    const harness = makeHarness({ viewSketchId: 'sketch-element-other' });
    const tool = await install(new TestableInscribedPolygon(), harness);

    await click(tool, CENTER);
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 10, v: 0 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged'));
  });

  it('安装后设计帧与拾取帧不一致（三点弧）：零写', async () => {
    const harness = makeHarness({ includeDesign: false });
    const tool = await install(new TestableArc3Point(), harness);
    harness.system.v2Design = viewOf(rotatedPlaneDesign());

    await click(tool, { u: 0, v: 0 });
    await click(tool, { u: 10, v: 0 });
    await click(tool, { u: 5, v: 5 });

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toBe(i18next.t('partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged'));
    expect(tool.anchors).toEqual([{ u: 0, v: 0 }]);
  });

  it('editor=off/shadow + v2 设计在场：仍走 v1 applyUpdate（零 v2 批次）', async () => {
    for (const editor of ['off', 'shadow'] as const) {
      const harness = makeHarness({ editor, activeSketch: legacySketch });
      const tool = await install(new TestableCenterArc(), harness);
      await click(tool, CENTER);
      await click(tool, START);
      await click(tool, END);
      expect(harness.applyV2Edit).not.toHaveBeenCalled();
      expect(harness.applyUpdate).toHaveBeenCalledTimes(1);
    }
  });
});

// =============================================================================
// Spline / Bezier / Midline stay v1-only
// =============================================================================

describe('C2-W04 Bezier/Midline：保持 v1-only', () => {
  const legacyWriteGate = 'web-sketch-v2/legacy-write-blocked @ sketch:sketch-element-1';

  it('Bezier（v2 设计）：不构造 v2 批次；v1 写门零写', async () => {
    const harness = makeHarness({ readBlockedReason: legacyWriteGate });
    const tool = await install(new TestableBezier(), harness);
    await tool.callCommit([
      { u: 0, v: 0 }, { u: 3, v: 3 }, { u: 7, v: 3 }, { u: 10, v: 0 },
    ]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toContain('web-sketch-v2/legacy-write-blocked');
  });

  it('Midline（v2 设计）：不构造 v2 批次；v1 写门零写', async () => {
    const harness = makeHarness({ readBlockedReason: legacyWriteGate });
    const tool = await install(new TestableMidline(), harness);
    await tool.callCommit([{ u: 0, v: 0 }, { u: 10, v: 0 }]);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(lastToast()).toContain('web-sketch-v2/legacy-write-blocked');
  });
});

// =============================================================================
// Pure dispatch matrix
// =============================================================================

describe('C2-W04 弧/多边形分派矩阵（纯逻辑）', () => {
  const emptyDesign = designFromState({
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
    expect(resolveSketchV2WritePlan(undefined, ACTIVE_SKETCH_ID, 'arc3Point').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(undefined, ACTIVE_SKETCH_ID, 'tangentArc').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(undefined, ACTIVE_SKETCH_ID, 'polygonInscribed').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ sketchV2EditorMode: 'off' }), ACTIVE_SKETCH_ID, 'centerArc').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ sketchV2EditorMode: 'shadow' }), ACTIVE_SKETCH_ID, 'polygonCircumscribed').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ sketchV2Mode: 'off' }), ACTIVE_SKETCH_ID, 'arc3Point').kind).toBe('v1');
    expect(resolveSketchV2WritePlan(systemWith({ v2Design: undefined }), ACTIVE_SKETCH_ID, 'tangentArc').kind).toBe('v1');
  });

  it('活动身份不匹配 / 无活动身份 → blocked（primitive 稳定码，零写不回退）', () => {
    const mismatch = resolveSketchV2WritePlan(systemWith(), 'other-sketch', 'polygonInscribed');
    expect(mismatch.kind).toBe('blocked');
    if (mismatch.kind !== 'blocked') throw new Error('expected blocked');
    expect(mismatch.failure.code).toBe('web-sketch-primitive-v2/write-target-changed');

    const missing = resolveSketchV2WritePlan(systemWith(), undefined, 'tangentArc');
    expect(missing.kind).toBe('blocked');
    if (missing.kind !== 'blocked') throw new Error('expected blocked');
    expect(missing.failure.code).toBe('web-sketch-primitive-v2/design-not-active');
  });

  it('合法身份 + 帧 → v2（帧来自 resolvedFrame）', () => {
    for (const kind of ['arc3Point', 'centerArc', 'tangentArc', 'polygonInscribed', 'polygonCircumscribed'] as const) {
      const plan = resolveSketchV2WritePlan(systemWith(), ACTIVE_SKETCH_ID, kind);
      expect(plan.kind).toBe('v2');
      if (plan.kind !== 'v2') throw new Error('expected v2');
      const frame: SketchPlaneFrame = plan.frame;
      expect(frame.normal).toEqual({ x: 0, y: 0, z: 1 });
    }
  });
});

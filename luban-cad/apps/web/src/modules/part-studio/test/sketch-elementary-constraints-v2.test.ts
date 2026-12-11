/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W06：基础约束工具（Coincident / Horizontal / Vertical / Parallel /
 * Perpendicular / Equal）v2 写路径单测（default off；不跑真栈）。
 *
 * 覆盖：
 * - v2 design-nominal 拾取：canonical entityId/vertexId/role；顶点优先；
 *   point 实体无 vertex 行 → 稳定 unstable-identity（零写）；
 * - 六约束一次 `applyV2Edit` 单个 createConstraint（无 dimension），绑定
 *   kind/entityId/vertexId/role 精确；不触达 v1 `applyUpdate`；
 * - v1 design / mode off / editor 非 enforce：既有 v1 payload 逐字回归；
 * - 重复/非法槽位/身份不可解析/无目标 → 稳定拒绝零写；
 * - 写目标切换 → 零写 + 退出；服务端/网络失败 → 保留满槽 picks 可重试；
 * - toolId/注册面与 v1 完全一致。
 *
 * 本文件不伪造真栈/undo/冷开/UI 证据。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SketchConstraintDto, SketchDesignV2Read, SketchDto, SketchEditRequestV2 } from '@luban-cad/shared';
import { parseSketchDesignReadResultV2 } from '@luban-cad/shared';

const exitToolMock = vi.hoisted(() => vi.fn());
const registerMock = vi.hoisted(() => vi.fn());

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
      tools: { register: registerMock },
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

import { Point3d } from '@itwin/core-geometry';
import type { BeButtonEvent } from '@itwin/core-frontend';
import { IModelApp } from '@itwin/core-frontend';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditFailureOutcome,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  pickSketchV2ConstraintTargetAt,
  type SketchV2ConstraintPick,
} from '../internal/sketch-v2-constraint-pick.js';
import {
  ELEMENTARY_CONSTRAINT_SLOT_SHAPES,
  acceptSketchElementaryConstraintPick,
  commitSketchElementaryConstraint,
  isSketchElementarySlotComplete,
  resolveSketchElementaryConstraintPlan,
  sketchElementaryConstraintOutcomeMessageKey,
} from '../tools/sketch/sketch-elementary-constraint-v2-logic.js';
import {
  CoincidentAddTool,
  ConcentricAddTool,
  EqualAddTool,
  FixedAddTool,
  HorizontalAddTool,
  MidpointAddTool,
  ParallelAddTool,
  PerpendicularAddTool,
  registerSketchConstraintTools,
  SymmetricAddTool,
  TangentAddTool,
  VerticalAddTool,
} from '../tools/sketch/SketchAddConstraintTool.js';
import { sketchPlaneFrameFrom } from '../tools/sketch/sketch-plane.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const featureInstanceId = cid(2);
const planeId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;
const ACTIVE_SKETCH_ID = 'sketch-element-elementary';
const OTHER_SKETCH_ID = 'sketch-element-elementary-other';

const H1 = cid(100);
const H1_START = cid(101);
const H1_END = cid(102);
const H2 = cid(110);
const H2_START = cid(111);
const H2_END = cid(112);
const V1 = cid(120);
const V1_START = cid(121);
const V1_END = cid(122);
const C1 = cid(130);
const C1_CENTER = cid(131);
const C2 = cid(140);
const C2_CENTER = cid(141);
const P1 = cid(150);
const P1_VERTEX = cid(151);
const P_NO_VERTEX = cid(160);
const A1 = cid(170);
const A1_START = cid(171);
const A1_END = cid(172);
const A1_CENTER = cid(173);
const A2 = cid(180);
const A2_START = cid(181);
const A2_END = cid(182);
const A2_CENTER = cid(183);

interface Point {
  readonly x: number;
  readonly y: number;
}

function planeRef(): Record<string, unknown> {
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

function planeFrame(): Record<string, unknown> {
  return {
    origin: { x: 0, y: 0, z: 0 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };
}

function vertex(id: string, ownerEntityId: string, role: unknown, nominal: Point): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal, nominalSource: 'user' };
}

function lineEntity(id: string, startId: string, endId: string, start: Point, end: Point): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startId, endId],
    geometry: { kind: 'line', start, end },
  };
}

function circleEntity(id: string, centerId: string, center: Point, radius: number): Record<string, unknown> {
  return {
    id,
    kind: 'circle',
    class: 'normal',
    origin: 'user',
    vertexIds: [centerId],
    geometry: { kind: 'circle', center, radius },
  };
}

function pointEntity(id: string, position: Point, vertexIds: readonly string[]): Record<string, unknown> {
  return {
    id,
    kind: 'point',
    class: 'normal',
    origin: 'user',
    vertexIds,
    geometry: { kind: 'point', position },
  };
}

function arcEntity(
  id: string,
  startId: string,
  endId: string,
  centerId: string,
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
): Record<string, unknown> {
  return {
    id,
    kind: 'arc',
    class: 'normal',
    origin: 'user',
    vertexIds: [startId, endId, centerId],
    geometry: { kind: 'arc', center, radius, startAngle, endAngle },
  };
}

function designPayload(): Record<string, unknown> {
  return {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: { ref: planeRef(), resolvedFrame: planeFrame() },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        lineEntity(H1, H1_START, H1_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
        lineEntity(H2, H2_START, H2_END, { x: 0, y: 5 }, { x: 10, y: 5 }),
        lineEntity(V1, V1_START, V1_END, { x: 20, y: 0 }, { x: 20, y: 10 }),
        circleEntity(C1, C1_CENTER, { x: 40, y: 0 }, 3),
        circleEntity(C2, C2_CENTER, { x: 50, y: 0 }, 3),
        arcEntity(A1, A1_START, A1_END, A1_CENTER, { x: 80, y: 0 }, 5, 0, Math.PI / 2),
        arcEntity(A2, A2_START, A2_END, A2_CENTER, { x: 90, y: 0 }, 5, Math.PI / 2, Math.PI),
        pointEntity(P1, { x: 60, y: 0 }, [P1_VERTEX]),
        pointEntity(P_NO_VERTEX, { x: 70, y: 0 }, []),
      ],
      vertices: [
        vertex(H1_START, H1, 'start', { x: 0, y: 0 }),
        vertex(H1_END, H1, 'end', { x: 10, y: 0 }),
        vertex(H2_START, H2, 'start', { x: 0, y: 5 }),
        vertex(H2_END, H2, 'end', { x: 10, y: 5 }),
        vertex(V1_START, V1, 'start', { x: 20, y: 0 }),
        vertex(V1_END, V1, 'end', { x: 20, y: 10 }),
        vertex(C1_CENTER, C1, 'center', { x: 40, y: 0 }),
        vertex(C2_CENTER, C2, 'center', { x: 50, y: 0 }),
        vertex(A1_START, A1, 'start', { x: 85, y: 0 }),
        vertex(A1_END, A1, 'end', { x: 80, y: 5 }),
        vertex(A1_CENTER, A1, 'center', { x: 80, y: 0 }),
        vertex(A2_START, A2, 'start', { x: 90, y: 5 }),
        vertex(A2_END, A2, 'end', { x: 85, y: 0 }),
        vertex(A2_CENTER, A2, 'center', { x: 90, y: 0 }),
        vertex(P1_VERTEX, P1, 'point', { x: 60, y: 0 }),
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId },
    },
  };
}

function designFixture(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(designPayload(), 'test.sketchDesign');
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

const design = designFixture();
const emptyDesign = (() => {
  const payload = designPayload();
  const definition = payload.definition as Record<string, unknown>;
  definition.entities = [];
  definition.vertices = [];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.emptySketchDesign');
  if (parsed.kind !== 'v2') throw new Error('empty fixture must parse as a v2 design');
  return parsed;
})();
const plane = sketchPlaneFrameFrom({ origin: { x: 0, y: 0, z: 0 }, xDir: { x: 1, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 } });

function dataEvent(u: number, v: number): BeButtonEvent {
  return {
    viewPoint: { x: u, y: v },
    point: Point3d.create(u, v, 0),
    isDoubleClick: false,
  } as unknown as BeButtonEvent;
}

async function click(tool: { onDataButtonDown(ev: BeButtonEvent): Promise<unknown> }, u: number, v: number): Promise<void> {
  await tool.onDataButtonDown(dataEvent(u, v));
}

function successOutcome(source: SketchDesignV2Read): SketchV2EditOutcome {
  return {
    ok: true,
    sketchId: source.sketchId,
    sketchRevision: source.sketchRevision + 1,
    designHash: `sha256:${'e'.repeat(64)}`,
    journalSeq: source.journalSeq + 1,
    idMap: [],
    mergedIdMap: new Map(),
  };
}

function v1Sketch(): SketchDto {
  return {
    entities: [
      { kind: 'point', id: 1, x: 0, y: 0 },
      { kind: 'point', id: 2, x: 10, y: 0 },
      { kind: 'line', id: 3, p1: 1, p2: 2 },
      { kind: 'point', id: 4, x: 0, y: 5 },
      { kind: 'point', id: 5, x: 10, y: 5 },
      { kind: 'line', id: 6, p1: 4, p2: 5 },
    ],
    constraints: [],
  } as unknown as SketchDto;
}

/** v1 相切（circle+line）载荷回归用的独立草图（避免改变既有 id 基线）。 */
function v1SketchWithCircle(): SketchDto {
  return {
    entities: [
      { kind: 'point', id: 1, x: 0, y: 0 },
      { kind: 'point', id: 2, x: 10, y: 0 },
      { kind: 'line', id: 3, p1: 1, p2: 2 },
      { kind: 'circle', id: 7, center: { x: 20, y: 0 }, radius: 5 },
    ],
    constraints: [],
  } as unknown as SketchDto;
}

/** v1 同心（circle+circle）载荷回归用的独立草图。 */
function v1SketchWithTwoCircles(): SketchDto {
  return {
    entities: [
      { kind: 'point', id: 1, x: 0, y: 0 },
      { kind: 'point', id: 2, x: 10, y: 0 },
      { kind: 'line', id: 3, p1: 1, p2: 2 },
      { kind: 'circle', id: 7, center: { x: 20, y: 0 }, radius: 5 },
      { kind: 'circle', id: 8, center: { x: 30, y: 0 }, radius: 5 },
    ],
    constraints: [],
  } as unknown as SketchDto;
}

const A1_HIT: readonly [number, number] = [80 + 5 * Math.cos(Math.PI / 6), 2.5];
const A2_HIT: readonly [number, number] = [90 + 5 * Math.cos((5 * Math.PI) / 6), 2.5];

interface FakeOptions {
  readonly mode?: 'off' | 'shadow' | 'enforce';
  readonly editor?: 'off' | 'shadow' | 'enforce';
  readonly includeDesign?: boolean;
  readonly viewSketchId?: string;
  readonly v1?: SketchDto;
  /** 前 N 次 applyV2Edit 返回服务端失败。 */
  readonly failTimes?: number;
  /** 前 N 次 applyV2Edit 抛传输异常。 */
  readonly throwTimes?: number;
  /** 服务端失败 outcome 覆盖。 */
  readonly failure?: SketchV2EditFailureOutcome;
  /** 覆盖活动 v2 设计（如空设计用于 no-target 测试）。 */
  readonly design?: SketchDesignV2Read;
}

interface Fake {
  readonly system: Record<string, unknown>;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly applyUpdate: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
}

function fakeSystem(options: FakeOptions = {}): Fake {
  const activeDesign = options.design ?? design;
  const requests: SketchEditRequestV2[] = [];
  let remainingFailures = options.failTimes ?? 0;
  let remainingThrows = options.throwTimes ?? 0;
  const applyV2Edit = vi.fn(async (input: (builder: SketchEditBatchBuilder) => void) => {
    const builder = createSketchEditBatch(activeDesign, { batchId: 'elementary-test' });
    input(builder);
    requests.push(builder.build());
    if (remainingThrows > 0) {
      remainingThrows--;
      throw new Error('transport interrupted');
    }
    if (remainingFailures > 0) {
      remainingFailures--;
      return options.failure ?? {
        ok: false,
        code: 'sketch/edit-batch-invalid',
        error: 'server rejected the constraint',
      } satisfies SketchV2EditFailureOutcome;
    }
    return successOutcome(activeDesign);
  });
  const applyUpdate = vi.fn(async () => ({ ok: true }));
  const system = {
    sketchV2Mode: options.mode ?? 'enforce',
    sketchV2EditorMode: options.editor ?? 'enforce',
    ...(options.includeDesign === false
      ? {}
      : { v2Design: { design: activeDesign, activeSketchId: options.viewSketchId ?? ACTIVE_SKETCH_ID } }),
    ...(options.v1 === undefined ? {} : { activeSketch: options.v1 }),
    applyV2Edit,
    applyUpdate,
  };
  return { system, applyV2Edit, applyUpdate, requests };
}

function notifyMessages(): unknown[] {
  return vi.mocked(IModelApp.notifications.outputMessage).mock.calls.map(
    (call) => (call[0] as { message?: unknown }).message,
  );
}

beforeEach(() => {
  exitToolMock.mockClear();
  registerMock.mockClear();
  vi.mocked(IModelApp.notifications.outputPrompt).mockClear();
  vi.mocked(IModelApp.notifications.outputMessage).mockClear();
  usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH_ID);
});

afterEach(() => {
  usePartStudioStore.getState().exitSketch();
  systemRef.current = undefined;
});

// =============================================================================
// Pure picker
// =============================================================================

describe('C2-W06：v2 design-nominal 拾取', () => {
  it('line 中部 → line entity（canonical entityId）', () => {
    const result = pickSketchV2ConstraintTargetAt(design, { x: 5, y: 0.1 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pick.kind).toBe('entity');
    expect(result.pick.slotKind).toBe('line');
    expect(result.pick.entityId).toBe(H1);
  });

  it('端点/圆心/point 实体 → 持久 vertex（entityId/vertexId/role 精确）', () => {
    const endpoint = pickSketchV2ConstraintTargetAt(design, { x: 0, y: 0 });
    expect(endpoint.ok).toBe(true);
    if (!endpoint.ok) return;
    expect(endpoint.pick).toMatchObject({
      kind: 'vertex',
      entityId: H1,
      vertexId: H1_START,
      role: 'start',
    });

    const center = pickSketchV2ConstraintTargetAt(design, { x: 40, y: 0.05 });
    expect(center.ok).toBe(true);
    if (!center.ok) return;
    expect(center.pick).toMatchObject({
      kind: 'vertex',
      entityId: C1,
      vertexId: C1_CENTER,
      role: 'center',
    });

    const point = pickSketchV2ConstraintTargetAt(design, { x: 60, y: 0 });
    expect(point.ok).toBe(true);
    if (!point.ok) return;
    expect(point.pick).toMatchObject({
      kind: 'vertex',
      entityId: P1,
      vertexId: P1_VERTEX,
      role: 'point',
    });
  });

  it('圆周 → circle entity；顶点与曲线同距时顶点优先', () => {
    const rim = pickSketchV2ConstraintTargetAt(design, { x: 43, y: 0 });
    expect(rim.ok).toBe(true);
    if (!rim.ok) return;
    expect(rim.pick).toMatchObject({ kind: 'entity', slotKind: 'circle', entityId: C1 });

    // 端点同时是 line 曲线距离 0 的位置：vertex 优先。
    const endpoint = pickSketchV2ConstraintTargetAt(design, { x: 0, y: 0 });
    expect(endpoint.ok).toBe(true);
    if (!endpoint.ok) return;
    expect(endpoint.pick.kind).toBe('vertex');
  });

  it('point 实体无 vertex 行 → unstable-identity（不伪造 vertexId）', () => {
    const result = pickSketchV2ConstraintTargetAt(design, { x: 70, y: 0 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-constraint-v2/unstable-identity');
    expect(result.entityId).toBe(P_NO_VERTEX);
  });

  it('maxDistance 阈值外 → no-target', () => {
    const result = pickSketchV2ConstraintTargetAt(design, { x: 5, y: 1 }, 0.5);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-constraint-v2/no-target');
  });

  it('arc 中部 → arc entity；arc 端点/圆心 → 持久 vertex', () => {
    const rim = pickSketchV2ConstraintTargetAt(design, { x: A1_HIT[0], y: A1_HIT[1] });
    expect(rim.ok).toBe(true);
    if (!rim.ok) return;
    expect(rim.pick).toMatchObject({ kind: 'entity', slotKind: 'arc', entityId: A1 });

    const center = pickSketchV2ConstraintTargetAt(design, { x: 80, y: 0.02 });
    expect(center.ok).toBe(true);
    if (!center.ok) return;
    expect(center.pick).toMatchObject({
      kind: 'vertex',
      entityId: A1,
      vertexId: A1_CENTER,
      role: 'center',
    });

    const start = pickSketchV2ConstraintTargetAt(design, { x: 85, y: 0 });
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    expect(start.pick).toMatchObject({
      kind: 'vertex',
      entityId: A1,
      vertexId: A1_START,
      role: 'start',
    });
  });
});

// =============================================================================
// Pure slot/plan/commit logic
// =============================================================================

describe('C2-W06：槽位/分派/提交纯逻辑', () => {
  it('槽形：六个基础约束 + midpoint/tangent/concentric/symmetric/fixed 的 v2 矩阵', () => {
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.coincident).toEqual([
      ['point', 'point'],
      ['point', 'circle'],
      ['circle', 'point'],
    ]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.horizontal).toEqual([['line'], ['point', 'point']]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.vertical).toEqual([['line'], ['point', 'point']]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.parallel).toEqual([['line', 'line']]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.perpendicular).toEqual([['line', 'line']]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.equal).toEqual([
      ['line', 'line'],
      ['circle', 'circle'],
      ['arc', 'arc'],
    ]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.midpoint).toEqual([['point', 'line']]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.tangent).toEqual([
      ['line', 'line'],
      ['line', 'circle'],
      ['line', 'arc'],
      ['circle', 'line'],
      ['circle', 'circle'],
      ['circle', 'arc'],
      ['arc', 'line'],
      ['arc', 'circle'],
      ['arc', 'arc'],
    ]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.concentric).toEqual([
      ['circle', 'circle'],
      ['circle', 'arc'],
      ['arc', 'circle'],
      ['arc', 'arc'],
    ]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.symmetric).toEqual([
      ['point', 'point', 'line'],
      ['line', 'line', 'line'],
      ['arc', 'arc', 'line'],
    ]);
    expect(ELEMENTARY_CONSTRAINT_SLOT_SHAPES.fixed).toEqual([['point']]);
  });

  it('accept：满槽/混搭/非法种类沿用 v1 拒收语义', () => {
    expect(acceptSketchElementaryConstraintPick('coincident', [], 'point')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('coincident', ['point'], 'point')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('coincident', [], 'line').ok).toBe(false);
    expect(acceptSketchElementaryConstraintPick('coincident', [], 'circle')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('coincident', ['circle'], 'point')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('horizontal', [], 'line')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('horizontal', [], 'point')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('horizontal', ['point'], 'point')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('horizontal', ['point'], 'line').ok).toBe(false);
    expect(acceptSketchElementaryConstraintPick('parallel', ['line'], 'line')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('equal', ['line'], 'circle').ok).toBe(false);
    expect(acceptSketchElementaryConstraintPick('equal', [], 'circle')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('equal', [], 'arc')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('equal', ['arc'], 'arc')).toEqual({ ok: true, complete: true });
    expect(isSketchElementarySlotComplete('equal', ['circle', 'circle'])).toBe(true);
    expect(isSketchElementarySlotComplete('equal', ['arc', 'arc'])).toBe(true);
    expect(isSketchElementarySlotComplete('equal', ['line', 'circle'])).toBe(false);
    expect(acceptSketchElementaryConstraintPick('midpoint', [], 'point')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('midpoint', ['point'], 'line')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('midpoint', ['point'], 'point').ok).toBe(false);
    expect(acceptSketchElementaryConstraintPick('tangent', [], 'arc')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('tangent', ['arc'], 'line')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('tangent', [], 'point').ok).toBe(false);
    expect(acceptSketchElementaryConstraintPick('concentric', [], 'arc')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('concentric', ['arc'], 'circle')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('concentric', [], 'line').ok).toBe(false);
    expect(acceptSketchElementaryConstraintPick('symmetric', [], 'point')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('symmetric', ['point'], 'point')).toEqual({ ok: true, complete: false });
    expect(acceptSketchElementaryConstraintPick('symmetric', ['point', 'point'], 'line')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('symmetric', ['point'], 'line').ok).toBe(false);
    expect(acceptSketchElementaryConstraintPick('fixed', [], 'point')).toEqual({ ok: true, complete: true });
    expect(acceptSketchElementaryConstraintPick('fixed', [], 'line').ok).toBe(false);
  });

  it('分派门：v1 design / mode off / editor 非 enforce → v1；v2 面异常 → blocked', () => {
    expect(resolveSketchElementaryConstraintPlan(undefined, ACTIVE_SKETCH_ID).kind).toBe('v1');
    expect(resolveSketchElementaryConstraintPlan(
      fakeSystem({ mode: 'off' }).system as never,
      ACTIVE_SKETCH_ID,
    ).kind).toBe('v1');
    expect(resolveSketchElementaryConstraintPlan(
      fakeSystem({ editor: 'shadow' }).system as never,
      ACTIVE_SKETCH_ID,
    ).kind).toBe('v1');
    expect(resolveSketchElementaryConstraintPlan(
      fakeSystem({ includeDesign: false }).system as never,
      ACTIVE_SKETCH_ID,
    ).kind).toBe('v1');
    expect(resolveSketchElementaryConstraintPlan(
      fakeSystem().system as never,
      ACTIVE_SKETCH_ID,
    ).kind).toBe('v2');
    const mismatch = resolveSketchElementaryConstraintPlan(
      fakeSystem({ viewSketchId: OTHER_SKETCH_ID }).system as never,
      ACTIVE_SKETCH_ID,
    );
    expect(mismatch.kind).toBe('blocked');
    if (mismatch.kind !== 'blocked') return;
    expect(mismatch.failure.code).toBe('web-sketch-constraint-v2/write-target-changed');
  });

  it('commit：coincident 两个 vertex binding role=point，恰好一次 applyV2Edit', async () => {
    const fake = fakeSystem();
    const first = pickSketchV2ConstraintTargetAt(design, { x: 0, y: 0 });
    const second = pickSketchV2ConstraintTargetAt(design, { x: 10, y: 5 });
    if (!first.ok || !second.ok) throw new Error('fixture picks must resolve');
    const result = await commitSketchElementaryConstraint({
      system: fake.system as never,
      activeSketchId: ACTIVE_SKETCH_ID,
      constraintKind: 'coincident',
      picks: [first.pick, second.pick],
      pickedFrame: plane,
    });
    expect(result.ok).toBe(true);
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    const op = fake.requests[0]!.ops[0]!;
    expect(op.kind).toBe('createConstraint');
    if (op.kind !== 'createConstraint') return;
    expect(op.bindings).toEqual([
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_START, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: H2, vertexId: H2_END, role: 'end' }, role: 'point' },
    ]);
    expect(op.dimension).toBeUndefined();
  });

  it('commit：身份已不在当前设计 → stale-pick 零写', async () => {
    const fake = fakeSystem();
    const stalePick: SketchV2ConstraintPick = {
      kind: 'vertex',
      slotKind: 'point',
      entityId: H1,
      vertexId: cid(999),
      role: 'start',
      entityKind: 'line',
      distance: 0,
    };
    const result = await commitSketchElementaryConstraint({
      system: fake.system as never,
      activeSketchId: ACTIVE_SKETCH_ID,
      constraintKind: 'coincident',
      picks: [stalePick, stalePick],
      pickedFrame: plane,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.code).toBe('web-sketch-constraint-v2/stale-pick');
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('服务端过定义稳定码 → 本地化文案键（不伪成功）', () => {
    const key = sketchElementaryConstraintOutcomeMessageKey({
      ok: false,
      code: 'sketch/edit-batch-invalid',
      error: 'over constrained',
      diagnostics: [{ code: 'sketch/over-constrained', message: 'over constrained' }],
    });
    expect(key).toBe('partStudio.sketch.constraint.toasts.v2OverConstrained');
  });
});

// =============================================================================
// Tool v2 path
// =============================================================================

interface ToolLike {
  onPostInstall(): Promise<void>;
  onDataButtonDown(ev: BeButtonEvent): Promise<unknown>;
  readonly isV2ConstraintMode: boolean;
  readonly pickedV2Targets: readonly unknown[];
}

interface ToolCase {
  readonly label: string;
  readonly toolId: string;
  readonly make: () => ToolLike;
  readonly clicks: readonly (readonly [number, number])[];
  readonly expectedKind: string;
  readonly expectedBindings: readonly unknown[];
}

const toolCases: readonly ToolCase[] = [
  {
    label: 'Coincident：两个 vertex',
    toolId: 'Sketch.Constraint.Coincident',
    make: () => new CoincidentAddTool(),
    clicks: [[0, 0], [10, 5]],
    expectedKind: 'coincident',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_START, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: H2, vertexId: H2_END, role: 'end' }, role: 'point' },
    ],
  },
  {
    label: 'Coincident：line 端点 + point 实体 vertex',
    toolId: 'Sketch.Constraint.Coincident',
    make: () => new CoincidentAddTool(),
    clicks: [[0, 0], [60, 0]],
    expectedKind: 'coincident',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_START, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: P1, vertexId: P1_VERTEX, role: 'point' }, role: 'point' },
    ],
  },
  {
    label: 'Coincident：circle center + line 端点',
    toolId: 'Sketch.Constraint.Coincident',
    make: () => new CoincidentAddTool(),
    clicks: [[40, 0], [10, 0]],
    expectedKind: 'coincident',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: C1, vertexId: C1_CENTER, role: 'center' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_END, role: 'end' }, role: 'point' },
    ],
  },
  {
    label: 'Horizontal：一个 line（role=curve）',
    toolId: 'Sketch.Constraint.Horizontal',
    make: () => new HorizontalAddTool(),
    clicks: [[5, 0.1]],
    expectedKind: 'horizontal',
    expectedBindings: [{ ref: { kind: 'entity', entityId: H1 }, role: 'curve' }],
  },
  {
    label: 'Vertical：一个 line（role=curve）',
    toolId: 'Sketch.Constraint.Vertical',
    make: () => new VerticalAddTool(),
    clicks: [[20, 5]],
    expectedKind: 'vertical',
    expectedBindings: [{ ref: { kind: 'entity', entityId: V1 }, role: 'curve' }],
  },
  {
    label: 'Parallel：两个 line（role=a/b）',
    toolId: 'Sketch.Constraint.Parallel',
    make: () => new ParallelAddTool(),
    clicks: [[5, 0.1], [5, 4.9]],
    expectedKind: 'parallel',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: H1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: H2 }, role: 'b' },
    ],
  },
  {
    label: 'Perpendicular：两个 line（role=a/b）',
    toolId: 'Sketch.Constraint.Perpendicular',
    make: () => new PerpendicularAddTool(),
    clicks: [[5, 0.1], [19.9, 5]],
    expectedKind: 'perpendicular',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: H1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: V1 }, role: 'b' },
    ],
  },
  {
    label: 'Equal：两个 line（role=a/b）',
    toolId: 'Sketch.Constraint.Equal',
    make: () => new EqualAddTool(),
    clicks: [[5, 0.1], [5, 4.9]],
    expectedKind: 'equal',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: H1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: H2 }, role: 'b' },
    ],
  },
  {
    label: 'Equal：两个 circle（role=a/b）',
    toolId: 'Sketch.Constraint.Equal',
    make: () => new EqualAddTool(),
    clicks: [[43, 0], [53, 0]],
    expectedKind: 'equal',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: C1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: C2 }, role: 'b' },
    ],
  },
  {
    label: 'Equal：两个 arc（role=a/b）',
    toolId: 'Sketch.Constraint.Equal',
    make: () => new EqualAddTool(),
    clicks: [A1_HIT, A2_HIT],
    expectedKind: 'equal',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: A1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: A2 }, role: 'b' },
    ],
  },
  {
    label: 'Horizontal：v1 两点式（两个 vertex，role=point）',
    toolId: 'Sketch.Constraint.Horizontal',
    make: () => new HorizontalAddTool(),
    clicks: [[0, 0], [10, 5]],
    expectedKind: 'horizontal',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_START, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: H2, vertexId: H2_END, role: 'end' }, role: 'point' },
    ],
  },
  {
    label: 'Vertical：v1 两点式（两个 vertex，role=point）',
    toolId: 'Sketch.Constraint.Vertical',
    make: () => new VerticalAddTool(),
    clicks: [[20, 0], [20, 10]],
    expectedKind: 'vertical',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: V1, vertexId: V1_START, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: V1, vertexId: V1_END, role: 'end' }, role: 'point' },
    ],
  },
  {
    label: 'Coincident：point + circle（vertex role=point，circle role=curve）',
    toolId: 'Sketch.Constraint.Coincident',
    make: () => new CoincidentAddTool(),
    clicks: [[0, 0], [43, 0]],
    expectedKind: 'coincident',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_START, role: 'start' }, role: 'point' },
      { ref: { kind: 'entity', entityId: C1 }, role: 'curve' },
    ],
  },
  {
    label: 'Coincident：circle + point（拾取序保留）',
    toolId: 'Sketch.Constraint.Coincident',
    make: () => new CoincidentAddTool(),
    clicks: [[43, 0], [0, 0]],
    expectedKind: 'coincident',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: C1 }, role: 'curve' },
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_START, role: 'start' }, role: 'point' },
    ],
  },
  {
    label: 'Midpoint：point + line（vertex role=point，line role=curve）',
    toolId: 'Sketch.Constraint.Midpoint',
    make: () => new MidpointAddTool(),
    clicks: [[60, 0], [5, 0.1]],
    expectedKind: 'midpoint',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: P1, vertexId: P1_VERTEX, role: 'point' }, role: 'point' },
      { ref: { kind: 'entity', entityId: H1 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：line + line（首槽 role=target，次槽 role=curve）',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [[5, 0.1], [5, 4.9]],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: H1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: H2 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：line + circle',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [[5, 0.1], [43, 0]],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: H1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: C1 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：circle + line（顺序不限）',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [[43, 0], [5, 0.1]],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: C1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: H1 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：line + arc',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [[5, 0.1], A1_HIT],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: H1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: A1 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：arc + line（顺序不限）',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [A1_HIT, [5, 0.1]],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: A1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: H1 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：circle + circle（task 显式矩阵）',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [[43, 0], [53, 0]],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: C1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: C2 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：circle + arc',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [[43, 0], A1_HIT],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: C1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: A1 }, role: 'curve' },
    ],
  },
  {
    label: 'Tangent：arc + arc',
    toolId: 'Sketch.Constraint.Tangent',
    make: () => new TangentAddTool(),
    clicks: [A1_HIT, A2_HIT],
    expectedKind: 'tangent',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: A1 }, role: 'target' },
      { ref: { kind: 'entity', entityId: A2 }, role: 'curve' },
    ],
  },
  {
    label: 'Concentric：circle + circle（role=a/b）',
    toolId: 'Sketch.Constraint.Concentric',
    make: () => new ConcentricAddTool(),
    clicks: [[43, 0], [53, 0]],
    expectedKind: 'concentric',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: C1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: C2 }, role: 'b' },
    ],
  },
  {
    label: 'Concentric：circle + arc',
    toolId: 'Sketch.Constraint.Concentric',
    make: () => new ConcentricAddTool(),
    clicks: [[43, 0], A1_HIT],
    expectedKind: 'concentric',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: C1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: A1 }, role: 'b' },
    ],
  },
  {
    label: 'Concentric：arc + arc',
    toolId: 'Sketch.Constraint.Concentric',
    make: () => new ConcentricAddTool(),
    clicks: [A1_HIT, A2_HIT],
    expectedKind: 'concentric',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: A1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: A2 }, role: 'b' },
    ],
  },
  {
    label: 'Symmetric：point + point + axis line（role=a/b/axis）',
    toolId: 'Sketch.Constraint.Symmetric',
    make: () => new SymmetricAddTool(),
    clicks: [[60, 0], [0, 5], [20, 5]],
    expectedKind: 'symmetric',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: P1, vertexId: P1_VERTEX, role: 'point' }, role: 'a' },
      { ref: { kind: 'vertex', entityId: H2, vertexId: H2_START, role: 'start' }, role: 'b' },
      { ref: { kind: 'entity', entityId: V1 }, role: 'axis' },
    ],
  },
  {
    label: 'Symmetric：line + line + axis line',
    toolId: 'Sketch.Constraint.Symmetric',
    make: () => new SymmetricAddTool(),
    clicks: [[5, 0.1], [5, 4.9], [20, 5]],
    expectedKind: 'symmetric',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: H1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: H2 }, role: 'b' },
      { ref: { kind: 'entity', entityId: V1 }, role: 'axis' },
    ],
  },
  {
    label: 'Symmetric：arc + arc + axis line',
    toolId: 'Sketch.Constraint.Symmetric',
    make: () => new SymmetricAddTool(),
    clicks: [A1_HIT, A2_HIT, [20, 5]],
    expectedKind: 'symmetric',
    expectedBindings: [
      { ref: { kind: 'entity', entityId: A1 }, role: 'a' },
      { ref: { kind: 'entity', entityId: A2 }, role: 'b' },
      { ref: { kind: 'entity', entityId: V1 }, role: 'axis' },
    ],
  },
  {
    label: 'Fixed：单个 vertex（shared kind=fix，role=point）',
    toolId: 'Sketch.Constraint.Fixed',
    make: () => new FixedAddTool(),
    clicks: [[0, 0]],
    expectedKind: 'fix',
    expectedBindings: [
      { ref: { kind: 'vertex', entityId: H1, vertexId: H1_START, role: 'start' }, role: 'point' },
    ],
  },
];

async function startTool(tool: ToolLike): Promise<ToolLike> {
  await tool.onPostInstall();
  return tool;
}

describe('C2-W06：v2 六约束 pick→binding→单次 applyV2Edit', () => {
  it.each(toolCases)('$label：成功清空、不写 v1', async (testCase) => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = await startTool(testCase.make());
    expect(tool.isV2ConstraintMode).toBe(true);

    for (const [u, v] of testCase.clicks)
      await click(tool, u, v);

    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(fake.applyUpdate).not.toHaveBeenCalled();
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    expect(fake.requests[0]!.ops).toHaveLength(1);

    const op = fake.requests[0]!.ops[0]!;
    expect(op.kind).toBe('createConstraint');
    if (op.kind !== 'createConstraint') return;
    expect(op.constraintKind).toBe(testCase.expectedKind);
    expect(op.bindings).toEqual(testCase.expectedBindings);
    expect(op.dimension).toBeUndefined();
    expect(op.continuity).toBeUndefined();
  });
});

describe('C2-W06：v1 路径逐字回归', () => {
  it('v1 design（mode off/editor off）：既有 v1 coincident payload 不变', async () => {
    const v1 = v1Sketch();
    const fake = fakeSystem({ mode: 'off', editor: 'off', includeDesign: false, v1 });
    systemRef.current = fake.system;
    const tool = new CoincidentAddTool();
    await tool.onPostInstall();
    expect(tool.isV2ConstraintMode).toBe(false);

    // (0,0) 与 origin（隐藏原点，v1 优先级最高）重合；改用点 2/5 验证逐字 payload。
    await click(tool, 10, 0);
    await click(tool, 10, 5);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = fake.applyUpdate.mock.calls[0]!;
    expect(entities).toBe(v1.entities);
    expect(constraints).toEqual([
      { kind: 'coincident', id: 7, refs: [2, 5] },
    ] as SketchConstraintDto[]);
    expect(exitToolMock).toHaveBeenCalledTimes(1);
  });

  it('v1 design：horizontal 单线 payload 不变', async () => {
    const v1 = v1Sketch();
    const fake = fakeSystem({ mode: 'off', editor: 'off', includeDesign: false, v1 });
    systemRef.current = fake.system;
    const tool = new HorizontalAddTool();
    await tool.onPostInstall();

    await click(tool, 5, 0.1);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    const [, constraints] = fake.applyUpdate.mock.calls[0]!;
    expect(constraints).toEqual([
      { kind: 'horizontal', id: 7, refs: [3] },
    ] as SketchConstraintDto[]);
  });

  it('editor enforce + mode off 仍走 v1（v2 需 mode≠off）', async () => {
    const v1 = v1Sketch();
    const fake = fakeSystem({ mode: 'off', editor: 'enforce', v1 });
    systemRef.current = fake.system;
    const tool = new HorizontalAddTool();
    await tool.onPostInstall();
    expect(tool.isV2ConstraintMode).toBe(false);

    await click(tool, 5, 0.1);
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('v1 design：midpoint point+line payload 不变', async () => {
    const v1 = v1Sketch();
    const fake = fakeSystem({ mode: 'off', editor: 'off', includeDesign: false, v1 });
    systemRef.current = fake.system;
    const tool = new MidpointAddTool();
    await tool.onPostInstall();

    await click(tool, 10, 0);
    await click(tool, 5, 0.1);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    const [, constraints] = fake.applyUpdate.mock.calls[0]!;
    expect(constraints).toEqual([
      { kind: 'midpoint', id: 7, refs: [2, 3] },
    ] as SketchConstraintDto[]);
  });

  it('v1 design：tangent circle+line payload 不变', async () => {
    const v1 = v1SketchWithCircle();
    const fake = fakeSystem({ mode: 'off', editor: 'off', includeDesign: false, v1 });
    systemRef.current = fake.system;
    const tool = new TangentAddTool();
    await tool.onPostInstall();

    await click(tool, 25, 0);
    await click(tool, 5, 0.1);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    const [, constraints] = fake.applyUpdate.mock.calls[0]!;
    expect(constraints).toEqual([
      { kind: 'tangent', id: 8, refs: [7, 3] },
    ] as SketchConstraintDto[]);
  });

  it('v1 design：concentric circle+circle payload 不变', async () => {
    const v1 = v1SketchWithTwoCircles();
    const fake = fakeSystem({ mode: 'off', editor: 'off', includeDesign: false, v1 });
    systemRef.current = fake.system;
    const tool = new ConcentricAddTool();
    await tool.onPostInstall();

    await click(tool, 25, 0);
    await click(tool, 35, 0);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    const [, constraints] = fake.applyUpdate.mock.calls[0]!;
    expect(constraints).toEqual([
      { kind: 'concentric', id: 9, refs: [7, 8] },
    ] as SketchConstraintDto[]);
  });

  it('v1 design：symmetric point+point+line payload 不变', async () => {
    const v1 = v1Sketch();
    const fake = fakeSystem({ mode: 'off', editor: 'off', includeDesign: false, v1 });
    systemRef.current = fake.system;
    const tool = new SymmetricAddTool();
    await tool.onPostInstall();

    await click(tool, 10, 0);
    await click(tool, 10, 5);
    await click(tool, 5, 0.1);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    const [, constraints] = fake.applyUpdate.mock.calls[0]!;
    expect(constraints).toEqual([
      { kind: 'symmetric', id: 7, refs: [2, 5, 3] },
    ] as SketchConstraintDto[]);
  });

  it('v1 design：fixed point payload 不变', async () => {
    const v1 = v1Sketch();
    const fake = fakeSystem({ mode: 'off', editor: 'off', includeDesign: false, v1 });
    systemRef.current = fake.system;
    const tool = new FixedAddTool();
    await tool.onPostInstall();

    await click(tool, 10, 0);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    const [, constraints] = fake.applyUpdate.mock.calls[0]!;
    expect(constraints).toEqual([
      { kind: 'fixed', id: 7, refs: [2] },
    ] as SketchConstraintDto[]);
  });

  it('editor enforce + mode off：new tools 仍走 v1', async () => {
    const v1 = v1Sketch();
    const fake = fakeSystem({ mode: 'off', editor: 'enforce', v1 });
    systemRef.current = fake.system;
    const tool = new FixedAddTool();
    await tool.onPostInstall();
    expect(tool.isV2ConstraintMode).toBe(false);

    await click(tool, 10, 0);
    expect(fake.applyUpdate).toHaveBeenCalledTimes(1);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });
});

describe('C2-W06：拒绝/零写', () => {
  it('同顶点重复拾取：拒收、不消耗状态、零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new CoincidentAddTool();
    await tool.onPostInstall();

    await click(tool, 0, 0);
    await click(tool, 0, 0);

    expect(tool.pickedV2Targets).toHaveLength(1);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(notifyMessages().length).toBeGreaterThan(0);
  });

  it('非法槽位：parallel 首个拾取圆 → 拒收零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new ParallelAddTool();
    await tool.onPostInstall();

    await click(tool, 43, 0);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('v2 H/V 两点式：首槽 point 后 line 被拒收（不消耗首槽）零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new HorizontalAddTool();
    await tool.onPostInstall();

    await click(tool, 0, 0);
    expect(tool.pickedV2Targets).toHaveLength(1);
    await click(tool, 5, 0.1);
    expect(tool.pickedV2Targets).toHaveLength(1);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('Tangent：首槽 point 非法 → 拒收零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new TangentAddTool();
    await tool.onPostInstall();

    await click(tool, 60, 0);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('Concentric：line 非法 → 拒收零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new ConcentricAddTool();
    await tool.onPostInstall();

    await click(tool, 5, 0.1);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('Midpoint：第二槽 point（v1 三点式）不在 v2 切片 → 拒收零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new MidpointAddTool();
    await tool.onPostInstall();

    await click(tool, 60, 0);
    expect(tool.pickedV2Targets).toHaveLength(1);
    await click(tool, 0, 5);
    expect(tool.pickedV2Targets).toHaveLength(1);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('Symmetric：point 后接 line（非同型）→ 拒收零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new SymmetricAddTool();
    await tool.onPostInstall();

    await click(tool, 60, 0);
    expect(tool.pickedV2Targets).toHaveLength(1);
    await click(tool, 5, 0.1);
    expect(tool.pickedV2Targets).toHaveLength(1);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('Fixed：line 非法（v1 只接受点）→ 拒收零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new FixedAddTool();
    await tool.onPostInstall();

    await click(tool, 5, 0.1);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });

  it('无法解析稳定顶点身份（point 无 vertex 行）→ 零写', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new CoincidentAddTool();
    await tool.onPostInstall();

    await click(tool, 70, 0);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    // 稳定 fail-closed 必须可见（具体文案由 i18n 资源提供）。
    expect(notifyMessages().length).toBeGreaterThan(0);
  });

  it('空设计无目标 → 零写', async () => {
    const fake = fakeSystem({ design: emptyDesign });
    systemRef.current = fake.system;
    const tool = new CoincidentAddTool();
    await tool.onPostInstall();

    await click(tool, 100, 100);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(fake.applyV2Edit).not.toHaveBeenCalled();
  });
});

describe('C2-W06：写目标切换 / 服务端失败', () => {
  it('启动后切换草图 → 零写、清拾取、退出', async () => {
    const fake = fakeSystem();
    systemRef.current = fake.system;
    const tool = new CoincidentAddTool();
    await tool.onPostInstall();
    await click(tool, 0, 0);
    expect(tool.pickedV2Targets).toHaveLength(1);

    usePartStudioStore.getState().enterSketch(OTHER_SKETCH_ID);
    await click(tool, 10, 5);

    expect(fake.applyV2Edit).not.toHaveBeenCalled();
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(exitToolMock).toHaveBeenCalledTimes(1);
  });

  it('服务端失败：保留满槽 picks；下一次点击重试成功后清空', async () => {
    const fake = fakeSystem({ failTimes: 1 });
    systemRef.current = fake.system;
    const tool = new CoincidentAddTool();
    await tool.onPostInstall();

    await click(tool, 0, 0);
    await click(tool, 10, 5);
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.pickedV2Targets).toHaveLength(2);
    expect(exitToolMock).not.toHaveBeenCalled();

    await click(tool, 0, 0); // 任意点击 = 重试
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(exitToolMock).toHaveBeenCalledTimes(1);
  });

  it('网络异常：保留 picks、零退出', async () => {
    const fake = fakeSystem({ throwTimes: 1 });
    systemRef.current = fake.system;
    const tool = new CoincidentAddTool();
    await tool.onPostInstall();

    await click(tool, 0, 0);
    await click(tool, 10, 5);

    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.pickedV2Targets).toHaveLength(2);
    expect(exitToolMock).not.toHaveBeenCalled();
  });

  it('服务端过定义失败：本地化专用文案、picks 保留', async () => {
    const fake = fakeSystem({
      failTimes: 1,
      failure: {
        ok: false,
        code: 'sketch/edit-batch-invalid',
        error: 'over constrained',
        diagnostics: [{ code: 'sketch/over-constrained', message: 'over constrained' }],
      },
    });
    systemRef.current = fake.system;
    const tool = new EqualAddTool();
    await tool.onPostInstall();

    await click(tool, 5, 0.1);
    await click(tool, 5, 4.9);

    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.pickedV2Targets).toHaveLength(2);
    // 本地化专用文案键已由纯逻辑测试覆盖；此处证明失败可见且零伪成功。
    expect(notifyMessages().length).toBeGreaterThan(0);
  });

  it('Fixed 服务端失败：保留单槽 pick；下一次点击重试成功', async () => {
    const fake = fakeSystem({ failTimes: 1 });
    systemRef.current = fake.system;
    const tool = new FixedAddTool();
    await tool.onPostInstall();

    await click(tool, 0, 0);
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(tool.pickedV2Targets).toHaveLength(1);
    expect(exitToolMock).not.toHaveBeenCalled();

    await click(tool, 5, 5); // 任意点击 = 重试
    expect(fake.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(tool.pickedV2Targets).toHaveLength(0);
    expect(exitToolMock).toHaveBeenCalledTimes(1);
    const retryOp = fake.requests[1]!.ops[0]!;
    expect(retryOp.kind).toBe('createConstraint');
    if (retryOp.kind !== 'createConstraint') return;
    expect(retryOp.constraintKind).toBe('fix');
  });
});

describe('C2-W06：toolId / 注册面不变', () => {
  it('十一个 toolId 与 v1 一致', () => {
    expect(CoincidentAddTool.toolId).toBe('Sketch.Constraint.Coincident');
    expect(HorizontalAddTool.toolId).toBe('Sketch.Constraint.Horizontal');
    expect(VerticalAddTool.toolId).toBe('Sketch.Constraint.Vertical');
    expect(ParallelAddTool.toolId).toBe('Sketch.Constraint.Parallel');
    expect(PerpendicularAddTool.toolId).toBe('Sketch.Constraint.Perpendicular');
    expect(EqualAddTool.toolId).toBe('Sketch.Constraint.Equal');
    expect(MidpointAddTool.toolId).toBe('Sketch.Constraint.Midpoint');
    expect(TangentAddTool.toolId).toBe('Sketch.Constraint.Tangent');
    expect(ConcentricAddTool.toolId).toBe('Sketch.Constraint.Concentric');
    expect(SymmetricAddTool.toolId).toBe('Sketch.Constraint.Symmetric');
    expect(FixedAddTool.toolId).toBe('Sketch.Constraint.Fixed');
  });

  it('registerSketchConstraintTools：12 工具按序各注册一次（与 v1 完全一致）', () => {
    registerSketchConstraintTools();
    registerSketchConstraintTools();
    const registered = registerMock.mock.calls.map((call) => (call[0] as { toolId: string }).toolId);
    expect(registered).toEqual([
      'Sketch.Constraint.Coincident',
      'Sketch.Constraint.Horizontal',
      'Sketch.Constraint.Vertical',
      'Sketch.Constraint.Parallel',
      'Sketch.Constraint.Perpendicular',
      'Sketch.Constraint.Equal',
      'Sketch.Constraint.Midpoint',
      'Sketch.Constraint.Tangent',
      'Sketch.Constraint.Fixed',
      'Sketch.Constraint.Concentric',
      'Sketch.Constraint.Symmetric',
      'Sketch.Constraint.Pierce',
    ]);
  });
});

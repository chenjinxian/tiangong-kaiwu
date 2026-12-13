/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b Stage-1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §12.1）：
 * `SketchPatternGizmo` v2 translation-only Transform 分支的渲染/提交证据。
 *
 * 覆盖：
 * - v2 + kind='transform'：只渲染平移 move 手柄；rotate/scale 不渲染
 *   （v1 transform 路径不在此文件，逐字不变）；
 * - apply（Enter）= `commitSketchTransformV2` → 一次 `applyV2Edit` 批次；
 *   request 仅 updateEntity；成功后 onCancel；绝不调用 v1 `onApply`；
 * - 零 delta / 无 v2 实体选择：稳定错误 toast + 零写，不是静默 no-op；
 * - pin 复验由 submit 管道内部完成（本文件 mock 读面返回 v2 设计）。
 *
 * jsdom-only：无真栈、无 RPC handler、无后端、无 undo/冷开证据；S4b Stage-2
 * （2026-12-13，本分支）已从 `SKETCH_V2_DISABLED_COMMANDS` 移除
 * `sketchTransform`，但本文件不是产品 E2/E3。
 */

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import { createSketchEditBatch, type SketchV2EditOutcome } from '../internal/sketch-v2-editor.js';
import { SketchPatternGizmo } from '../components/SketchPatternGizmo.js';
import { sketchPlaneFrameFrom } from '../tools/sketch/sketch-plane.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const LINE_ID = cid(10);
const LINE_START_ID = cid(11);
const LINE_END_ID = cid(12);

const FRAME = sketchPlaneFrameFrom();

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
  applyV2Edit: vi.fn(),
  rayCalls: 0,
  revalidateResult: undefined as unknown,
  system: undefined as undefined | { applyV2Edit: ReturnType<typeof vi.fn> },
  design: undefined as unknown as SketchDesignV2Read,
}));

vi.mock('@itwin/core-frontend', () => ({
  StandardViewId: { NotStandard: -1 },
  Tool: class {},
  NotificationManager: class { public outputMessage(): void { /* 哑通道桩 */ } },
  NotifyMessageDetails: class {
    briefMessage: string;
    constructor(_priority: number, briefMessage: string) { this.briefMessage = briefMessage; }
  },
  OutputMessagePriority: { None: 0, Success: 1, Error: 10, Warning: 11, Info: 12 },
  IModelApp: {
    notifications: { outputMessage: mocks.outputMessage },
  },
}));

vi.mock('../hooks/useSketchSystem.js', () => ({
  getSketchSystem: () => mocks.system,
}));

vi.mock('../tools/sketch/sketch-v2-edit-tool-support.js', () => ({
  readSketchV2ToolRuntime: () => ({
    mode: 'v2',
    design: mocks.design,
    frame: sketchPlaneFrameFrom(),
    activeSketchId: 'sketch-element-1',
    designSketchId: 'lbid_00000000000000000000000000000001',
  }),
  revalidateSketchV2ToolPin: () => mocks.revalidateResult,
}));

vi.mock('../tools/sketch/sketch-pick.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../tools/sketch/sketch-pick.js')>();
  const { Point3d } = await import('@itwin/core-geometry');
  return {
    ...actual,
    intersectViewRayWithPlane: (
      _vp: unknown,
      point: { readonly x: number; readonly y: number },
    ) => {
      mocks.rayCalls += 1;
      return Point3d.create(point.x, point.y, 0);
    },
  };
});

// =============================================================================
// Fixture: one normal line (0,0) → (10,0)
// =============================================================================

function lineDesign(): SketchDesignV2Read {
  const start = { x: 0, y: 0 };
  const end = { x: 10, y: 0 };
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId: SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash: DESIGN_HASH,
    journalSeq: 7,
    definition: {
      sketchId: SKETCH_ID,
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
          planeId: PLANE_ID,
        },
        resolvedFrame: {
          origin: { x: 0, y: 0, z: 0 },
          xAxis: { x: 1, y: 0, z: 0 },
          yAxis: { x: 0, y: 1, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [{
        id: LINE_ID,
        kind: 'line',
        class: 'normal',
        origin: 'user',
        vertexIds: [LINE_START_ID, LINE_END_ID],
        geometry: { kind: 'line', start, end },
      }],
      vertices: [
        {
          id: LINE_START_ID,
          ownerEntityId: LINE_ID,
          role: 'start',
          nominal: start,
          nominalSource: 'user',
        },
        {
          id: LINE_END_ID,
          ownerEntityId: LINE_ID,
          role: 'end',
          nominal: end,
          nominalSource: 'user',
        },
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchPatternGizmoTransform');
  if (parsed.kind !== 'v2') throw new Error(`fixture must parse as v2 (${parsed.code})`);
  return parsed;
}

// =============================================================================
// Harness
// =============================================================================

function makeViewport(): {
  readonly canvas: HTMLCanvasElement;
  readonly viewRect: { width: number; height: number };
  readonly onViewChanged: { addListener: () => void; removeListener: () => void };
  worldToView(world: { readonly x: number; readonly y: number }): { x: number; y: number };
  readonly canvasRect: DOMRect;
} {
  const canvas = document.createElement('canvas');
  const canvasRect = {
    left: 0,
    top: 0,
    width: 800,
    height: 600,
    right: 800,
    bottom: 600,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as unknown as DOMRect;
  canvas.getBoundingClientRect = () => canvasRect;
  return {
    canvas,
    viewRect: { width: 800, height: 600 },
    onViewChanged: { addListener: () => {}, removeListener: () => {} },
    worldToView: (world) => ({ x: world.x, y: world.y }),
    canvasRect,
  };
}

interface RenderOptions {
  readonly seedEntityIds?: readonly string[];
}

function renderGizmo(options: RenderOptions = {}): {
  readonly onApply: ReturnType<typeof vi.fn>;
  readonly onCancel: ReturnType<typeof vi.fn>;
  readonly onError: ReturnType<typeof vi.fn>;
  readonly canvas: HTMLCanvasElement;
} {
  const onApply = vi.fn(async () => ({ ok: true }));
  const onCancel = vi.fn();
  const onError = vi.fn();
  const viewport = makeViewport();
  render(
    <SketchPatternGizmo
      viewport={viewport as never}
      kind="transform"
      selected={[]}
      v2SeedEntityIds={options.seedEntityIds ?? [LINE_ID]}
      onApply={onApply}
      onCancel={onCancel}
      onError={onError}
    />,
  );
  return { onApply, onCancel, onError, canvas: viewport.canvas };
}

function dragMoveHandle(
  handle: HTMLElement,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
): void {
  fireEvent.pointerDown(handle, { pointerId: 1, clientX: from.x, clientY: from.y, button: 0 });
  fireEvent.pointerMove(handle, { pointerId: 1, clientX: to.x, clientY: to.y });
  fireEvent.pointerUp(handle, { pointerId: 1, clientX: to.x, clientY: to.y, button: 0 });
}

// jsdom 26 没有 PointerEvent：补一个 MouseEvent 派生桩，让 React 的
// onPointerDown/Move/Up 收到带 pointerId/clientX/clientY 的合成事件。
class TestPointerEvent extends MouseEvent {
  public readonly pointerId: number;

  public constructor(type: string, init: MouseEventInit & { readonly pointerId?: number } = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('PointerEvent', TestPointerEvent);
  // jsdom 无 canvas 实现：draw() 走 getContext()===null 的早退分支即可。
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  mocks.rayCalls = 0;
  mocks.design = lineDesign();
  mocks.revalidateResult = { ok: true, design: mocks.design, frame: sketchPlaneFrameFrom() };
  mocks.system = { applyV2Edit: mocks.applyV2Edit };
  mocks.applyV2Edit.mockImplementation(async (
    input: (builder: ReturnType<typeof createSketchEditBatch>) => void,
  ): Promise<SketchV2EditOutcome> => {
    const builder = createSketchEditBatch(mocks.design, { batchId: 'gizmo-transform-commit' });
    input(builder);
    const request: SketchEditRequestV2 = builder.build();
    (mocks.applyV2Edit as unknown as { lastRequest?: SketchEditRequestV2 }).lastRequest = request;
    return successOutcome();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function lastRequest(): SketchEditRequestV2 {
  const request = (mocks.applyV2Edit as unknown as { lastRequest?: SketchEditRequestV2 }).lastRequest;
  if (request === undefined) throw new Error('applyV2Edit was not called with a request');
  return request;
}

function successOutcome(): SketchV2EditOutcome {
  return {
    ok: true,
    sketchId: mocks.design.sketchId,
    sketchRevision: mocks.design.sketchRevision + 1,
    designHash: `sha256:${'b'.repeat(64)}`,
    journalSeq: mocks.design.journalSeq + 1,
    idMap: [],
    mergedIdMap: new Map(),
  };
}

function writeTargetChangedResult(): unknown {
  return {
    ok: false,
    issue: {
      code: 'web-sketch-v2-edit/write-target-changed',
      path: 'sketch.activeSketchId',
      message: 'the active sketch changed during the tool session',
      messageKey: 'partStudio.sketch.dragV2.writeTargetChanged',
    },
  };
}

// =============================================================================
// Render: translation-only handle
// =============================================================================

describe('S4b Stage-1 gizmo v2 transform：仅平移手柄', () => {
  it('渲染 move 手柄；rotate/scale 手柄不渲染', () => {
    renderGizmo();
    expect(screen.getByTestId('sketch-transform-move')).toBeTruthy();
    expect(screen.queryByTestId('sketch-transform-rotate')).toBeNull();
    expect(screen.queryByTestId('sketch-transform-scale-nw')).toBeNull();
    expect(screen.queryByTestId('sketch-transform-scale-ne')).toBeNull();
    expect(screen.queryByTestId('sketch-transform-scale-sw')).toBeNull();
    expect(screen.queryByTestId('sketch-transform-scale-se')).toBeNull();
  });

  it('无 v2 实体选择：入口准入 stable toast + cancel，不渲染手柄', async () => {
    const { onCancel, onError } = renderGizmo({ seedEntityIds: [] });
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(String(onError.mock.calls[0]![0]))
      .toContain('web-sketch-v2-edit/transform-invalid-selection @ entityIds');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('sketch-transform-move')).toBeNull();
  });

  it('选择准入失败（缺失实体）：设计读面 + 准入助手给出 missing-entity toast + cancel', async () => {
    const { onCancel, onError } = renderGizmo({ seedEntityIds: [cid(999)] });
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(String(onError.mock.calls[0]![0]))
      .toContain('web-sketch-v2-edit/missing-entity @ entity:');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(mocks.applyV2Edit).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Commit: one applyV2Edit batch, no v1 onApply
// =============================================================================

describe('S4b Stage-1 gizmo v2 transform：提交路径', () => {
  it('拖 move → Enter：一次 applyV2Edit（仅 updateEntity）；成功后 onCancel；无 v1 onApply', async () => {
    const { onApply, onCancel, onError } = renderGizmo();
    dragMoveHandle(screen.getByTestId('sketch-transform-move'), { x: 5, y: 5 }, { x: 20, y: 35 });
    expect(mocks.rayCalls).toBeGreaterThan(0);
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => expect(mocks.applyV2Edit.mock.calls.length + onError.mock.calls.length).toBeGreaterThan(0));
    expect(onError.mock.calls).toEqual([]);
    await waitFor(() => expect(mocks.applyV2Edit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onCancel).toHaveBeenCalled());

    expect(onApply).not.toHaveBeenCalled();
    const request = lastRequest();
    expect(request.ops).toHaveLength(1);
    expect(request.ops[0]).toMatchObject({
      kind: 'updateEntity',
      entityId: LINE_ID,
      geometry: {
        kind: 'line',
        start: { x: 15, y: 30 },
        end: { x: 25, y: 30 },
      },
    });
  });

  it('有效拖 move → 画布单击提交：一次 applyV2Edit；无 v1 onApply', async () => {
    const { canvas, onApply, onCancel, onError } = renderGizmo();
    dragMoveHandle(screen.getByTestId('sketch-transform-move'), { x: 5, y: 5 }, { x: 20, y: 35 });
    fireEvent.pointerDown(canvas, { pointerId: 3, clientX: 40, clientY: 40, button: 0 });
    fireEvent.pointerUp(canvas, { pointerId: 3, clientX: 40, clientY: 40, button: 0 });

    await waitFor(() => expect(mocks.applyV2Edit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
    expect(onError).not.toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
    const request = lastRequest();
    expect(request.ops).toHaveLength(1);
    expect(request.ops[0]).toMatchObject({
      kind: 'updateEntity',
      entityId: LINE_ID,
      geometry: {
        kind: 'line',
        start: { x: 15, y: 30 },
        end: { x: 25, y: 30 },
      },
    });
  });

  it('提交进行中重复 Enter：只派发一次 applyV2Edit', async () => {
    const { onCancel } = renderGizmo();
    dragMoveHandle(screen.getByTestId('sketch-transform-move'), { x: 5, y: 5 }, { x: 20, y: 35 });

    let resolveBatch: ((outcome: SketchV2EditOutcome) => void) | undefined;
    mocks.applyV2Edit.mockImplementation((
      input: (builder: ReturnType<typeof createSketchEditBatch>) => void,
    ) => new Promise<SketchV2EditOutcome>((resolve) => {
      const builder = createSketchEditBatch(mocks.design, { batchId: 'gizmo-transform-dup-enter' });
      input(builder);
      (mocks.applyV2Edit as unknown as { lastRequest?: SketchEditRequestV2 }).lastRequest = builder.build();
      resolveBatch = resolve;
    }));

    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(mocks.applyV2Edit).toHaveBeenCalledTimes(1);

    resolveBatch!(successOutcome());
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
    expect(mocks.applyV2Edit).toHaveBeenCalledTimes(1);
  });

  it('pin 复验失败（write-target-changed）：稳定 toast + 退出会话；零写', async () => {
    mocks.revalidateResult = writeTargetChangedResult();
    const { onCancel, onError } = renderGizmo();
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(String(onError.mock.calls[0]![0]))
      .toContain('web-sketch-v2-edit/write-target-changed @ sketch.activeSketchId');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(mocks.applyV2Edit).not.toHaveBeenCalled();
  });

  it('零 delta → 稳定 transform-degenerate toast 零写（不是静默 no-op）', async () => {
    const { onCancel, onError } = renderGizmo();
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(String(onError.mock.calls[0]![0]))
      .toContain('web-sketch-v2-edit/transform-degenerate @ delta');
    expect(mocks.applyV2Edit).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('零 delta 画布单击也进入提交流程：稳定失败 toast（不是静默取消）', async () => {
    const { canvas, onCancel, onError } = renderGizmo();
    fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 30, clientY: 30, button: 0 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 30, clientY: 30, button: 0 });

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(String(onError.mock.calls[0]![0]))
      .toContain('web-sketch-v2-edit/transform-degenerate @ delta');
    expect(onCancel).not.toHaveBeenCalled();
    expect(mocks.applyV2Edit).not.toHaveBeenCalled();
  });

});

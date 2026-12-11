// V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：v2 拾取覆盖层——
// hover/click 只产出 canonical stable ID；空白清除选择；无写通道。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ScreenViewport } from '@itwin/core-frontend';
import { Point3d } from '@itwin/core-geometry';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import type { SketchV2Pick } from '../internal/sketch-v2-pick.js';
import { SketchV2EntityPicker } from '../components/SketchV2EntityPicker.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const sketchId = cid(1);
const lineId = cid(2);
const startVertexId = cid(3);
const endVertexId = cid(4);

function model(): SketchV2DisplayModel {
  return {
    sketchId,
    sketchRevision: 1,
    designHash: `sha256:${'d'.repeat(64)}`,
    curves: [{
      entityId: lineId,
      kind: 'line',
      points: [Point3d.create(0, 0, 0), Point3d.create(10, 0, 0)],
      closed: false,
      construction: false,
    }],
    vertices: [
      { vertexId: startVertexId, entityId: lineId, role: 'start', position: Point3d.create(0, 0, 0) },
      { vertexId: endVertexId, entityId: lineId, role: 'end', position: Point3d.create(10, 0, 0) },
    ],
    points: [],
    issues: [],
  };
}

interface FakeViewport {
  readonly viewport: ScreenViewport;
  readonly canvas: HTMLCanvasElement;
}

function fakeViewport(): FakeViewport {
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'getBoundingClientRect', {
    value: () => ({ left: 0, top: 0, right: 400, bottom: 400, width: 400, height: 400, x: 0, y: 0, toJSON: () => ({}) }),
  });
  const viewport = {
    canvas,
    viewRect: { width: 400, height: 400, aspect: 1 },
    worldToView: vi.fn((world: Point3d) => ({ x: world.x * 10, y: world.y * 10 })),
    onViewChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    invalidateScene: vi.fn(),
    view: { isSpatialView: () => true },
  } as unknown as ScreenViewport;
  document.body.appendChild(canvas);
  return { viewport, canvas };
}

let onSelectionChange: ReturnType<typeof vi.fn<(selection: readonly SketchV2Pick[]) => void>>;

beforeEach(() => {
  document.body.innerHTML = '';
  // jsdom 无 2D canvas 实现：显式桩 null，避免 “Not implemented” 噪声；命中逻辑
  // 不依赖绘制。
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null as never);
  onSelectionChange = vi.fn<(selection: readonly SketchV2Pick[]) => void>();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function pointer(type: string, canvas: HTMLCanvasElement, x: number, y: number, init: MouseEventInit = {}): void {
  act(() => {
    fireEvent(canvas, new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, ...init }));
  });
}

describe('SketchV2EntityPicker（hover/click only）', () => {
  it('点击顶点 → stable vertex 身份；点击曲线 → stable entity 身份', () => {
    const { viewport, canvas } = fakeViewport();
    const { rerender } = render(
      <SketchV2EntityPicker viewport={viewport} model={model()} selected={[]} onSelectionChange={onSelectionChange} />,
    );

    pointer('pointerdown', canvas, 1, 1);
    pointer('pointerup', canvas, 1, 1);
    expect(onSelectionChange).toHaveBeenLastCalledWith([
      { kind: 'vertex', sketchId, entityId: lineId, vertexId: startVertexId },
    ]);

    const vertexPick: SketchV2Pick = {
      kind: 'vertex', sketchId, entityId: lineId, vertexId: startVertexId,
    };
    rerender(
      <SketchV2EntityPicker viewport={viewport} model={model()} selected={[vertexPick]} onSelectionChange={onSelectionChange} />,
    );
    expect(screen.getByTestId('sketch-v2-entity-picker').getAttribute('data-selected-v2'))
      .toBe(`vertex:${sketchId}:${lineId}:${startVertexId}`);

    pointer('pointerdown', canvas, 52, 2);
    pointer('pointerup', canvas, 52, 2);
    expect(onSelectionChange).toHaveBeenLastCalledWith([
      { kind: 'curve', sketchId, entityId: lineId },
    ]);
  });

  it('isOverlayPoint（C2-W02）：尺寸标签命中点不拾取实体/不清选择；其它点行为不变', () => {
    const { viewport, canvas } = fakeViewport();
    const vertexPick: SketchV2Pick = {
      kind: 'vertex', sketchId, entityId: lineId, vertexId: startVertexId,
    };
    const isOverlayPoint = vi.fn((point: { x: number; y: number }) => point.x <= 2 && point.y <= 2);
    render(
      <SketchV2EntityPicker
        viewport={viewport}
        model={model()}
        selected={[vertexPick]}
        isOverlayPoint={isOverlayPoint}
        onSelectionChange={onSelectionChange}
      />,
    );

    // 覆盖层命中（标签）→ 本层让位：不选、不清空既有选择。
    pointer('pointerdown', canvas, 1, 1);
    pointer('pointerup', canvas, 1, 1);
    expect(onSelectionChange).not.toHaveBeenCalled();

    // 非覆盖层空白 → 既有清空行为不变。
    pointer('pointerdown', canvas, 200, 200);
    pointer('pointerup', canvas, 200, 200);
    expect(onSelectionChange).toHaveBeenLastCalledWith([]);
  });

  it('fitSpline：A1 曲线与 fit point 顶点经生产拾取层产出 stable lbid_', () => {
    const fitSplineId = cid(5);
    const fitVertex0 = cid(6);
    const fitVertex1 = cid(7);
    const fitModel: SketchV2DisplayModel = {
      ...model(),
      curves: [{
        entityId: fitSplineId,
        kind: 'fitSpline',
        points: [Point3d.create(0, 0, 0), Point3d.create(10, 0, 0)],
        closed: false,
        construction: false,
      }],
      vertices: [
        {
          vertexId: fitVertex0,
          entityId: fitSplineId,
          role: { fitPoint: 0 },
          position: Point3d.create(0, 0, 0),
        },
        {
          vertexId: fitVertex1,
          entityId: fitSplineId,
          role: { fitPoint: 1 },
          position: Point3d.create(10, 0, 0),
        },
      ],
      points: [],
    };
    const { viewport, canvas } = fakeViewport();
    const { rerender } = render(
      <SketchV2EntityPicker viewport={viewport} model={fitModel} selected={[]} onSelectionChange={onSelectionChange} />,
    );

    // 曲线本体（避开两端 fit point 顶点）。
    pointer('pointerdown', canvas, 52, 2);
    pointer('pointerup', canvas, 52, 2);
    expect(onSelectionChange).toHaveBeenLastCalledWith([
      { kind: 'curve', sketchId, entityId: fitSplineId },
    ]);

    // fit point 顶点。
    pointer('pointerdown', canvas, 1, 1);
    pointer('pointerup', canvas, 1, 1);
    expect(onSelectionChange).toHaveBeenLastCalledWith([
      { kind: 'vertex', sketchId, entityId: fitSplineId, vertexId: fitVertex0 },
    ]);

    rerender(
      <SketchV2EntityPicker
        viewport={viewport}
        model={fitModel}
        selected={[{ kind: 'curve', sketchId, entityId: fitSplineId }]}
        onSelectionChange={onSelectionChange}
      />,
    );
    expect(screen.getByTestId('sketch-v2-entity-picker').getAttribute('data-selected-v2'))
      .toBe(`curve:${sketchId}:${fitSplineId}`);
  });

  it('点击空白 → 清空选择（不产生身份）', () => {
    const { viewport, canvas } = fakeViewport();
    render(
      <SketchV2EntityPicker
        viewport={viewport}
        model={model()}
        selected={[{ kind: 'curve', sketchId, entityId: lineId }]}
        onSelectionChange={onSelectionChange}
      />,
    );
    pointer('pointerdown', canvas, 300, 300);
    pointer('pointerup', canvas, 300, 300);
    expect(onSelectionChange).toHaveBeenLastCalledWith([]);
  });

  it('无 edit（只读/非 enforce）→ 顶点拖拽不产生预览/提交，Delete 键不接管', () => {
    const { viewport, canvas } = fakeViewport();
    const onDelete = vi.fn();
    render(
      <SketchV2EntityPicker
        viewport={viewport}
        model={model()}
        selected={[]}
        onSelectionChange={onSelectionChange}
        canEdit={false}
      />,
    );
    pointer('pointerdown', canvas, 1, 1);
    pointer('pointermove', canvas, 31, 41, { buttons: 1 });
    pointer('pointerup', canvas, 31, 41);
    expect(onSelectionChange).not.toHaveBeenCalled();
    // 未下传 edit：Delete 不被覆盖（事件未被 preventDefault）。
    expect(fireEvent.keyDown(window, { key: 'Delete' })).toBe(true);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('hover 观测面为 stable 键；interactive=false 不拾取', () => {
    const { viewport, canvas } = fakeViewport();
    const { rerender } = render(
      <SketchV2EntityPicker viewport={viewport} model={model()} selected={[]} onSelectionChange={onSelectionChange} />,
    );
    pointer('pointermove', canvas, 1, 1);
    expect(screen.getByTestId('sketch-v2-entity-picker').getAttribute('data-hover-v2'))
      .toBe(`vertex:${sketchId}:${lineId}:${startVertexId}`);

    rerender(
      <SketchV2EntityPicker
        viewport={viewport}
        model={model()}
        selected={[]}
        interactive={false}
        onSelectionChange={onSelectionChange}
      />,
    );
    pointer('pointerdown', canvas, 1, 1);
    pointer('pointerup', canvas, 1, 1);
    expect(onSelectionChange).not.toHaveBeenCalled();
  });
});

// C2-W05（default-off）：宿主显式下传 edit 时的顶点拖拽预览/提交与 Delete 键。

const PLANE_FRAME = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
} as const;

const VERTEX_TARGET = {
  sketchId,
  entityId: lineId,
  vertexId: startVertexId,
};

describe('C2-W05 SketchV2EntityPicker 顶点拖拽（edit 下传）', () => {
  function renderEditable(selected: readonly SketchV2Pick[] = []): {
    viewport: ScreenViewport;
    canvas: HTMLCanvasElement;
    onDragStart: ReturnType<typeof vi.fn>;
    onDragPreview: ReturnType<typeof vi.fn>;
    onDragCommit: ReturnType<typeof vi.fn>;
    onDragCancel: ReturnType<typeof vi.fn>;
    onDelete: ReturnType<typeof vi.fn>;
  } {
    const { viewport, canvas } = fakeViewport();
    const onDragStart = vi.fn();
    const onDragPreview = vi.fn();
    const onDragCommit = vi.fn();
    const onDragCancel = vi.fn();
    const onDelete = vi.fn();
    render(
      <SketchV2EntityPicker
        viewport={viewport}
        model={model()}
        selected={selected}
        onSelectionChange={onSelectionChange}
        edit={{
          planeFrame: PLANE_FRAME,
          hasDeletableSelection: true,
          onDelete,
          onDragStart,
          onDragPreview,
          onDragCommit,
          onDragCancel,
        }}
      />,
    );
    return { viewport, canvas, onDragStart, onDragPreview, onDragCommit, onDragCancel, onDelete };
  }

  it('down 命中稳定顶点 → start；越过 slop → 显示层预览；up → 一次 commit（不切换选择）', () => {
    const probes = renderEditable();
    pointer('pointerdown', probes.canvas, 1, 1);
    expect(probes.onDragStart).toHaveBeenCalledTimes(1);
    expect(probes.onDragStart).toHaveBeenLastCalledWith(VERTEX_TARGET);

    pointer('pointermove', probes.canvas, 11, 21, { buttons: 1 });
    expect(probes.onDragPreview).toHaveBeenCalledTimes(1);
    expect(probes.onDragPreview).toHaveBeenLastCalledWith(VERTEX_TARGET, { du: 1, dv: 2 });

    pointer('pointerup', probes.canvas, 11, 21);
    expect(probes.onDragCommit).toHaveBeenCalledTimes(1);
    expect(probes.onDragCommit).toHaveBeenLastCalledWith(VERTEX_TARGET, { du: 1, dv: 2 });
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(probes.onDragCancel).not.toHaveBeenCalled();
  });

  it('未超过 slop 的点击仍是既有选择切换（释放 pin，不提交）', () => {
    const probes = renderEditable();
    pointer('pointerdown', probes.canvas, 1, 1);
    pointer('pointerup', probes.canvas, 1, 1);
    expect(probes.onDragCommit).not.toHaveBeenCalled();
    expect(probes.onDragCancel).toHaveBeenCalledTimes(1);
    expect(onSelectionChange).toHaveBeenLastCalledWith([
      { kind: 'vertex', sketchId, entityId: lineId, vertexId: startVertexId },
    ]);
  });

  it('Escape 取消拖拽：回调 cancel、零提交、释放不切换选择', () => {
    const probes = renderEditable();
    pointer('pointerdown', probes.canvas, 1, 1);
    pointer('pointermove', probes.canvas, 11, 21, { buttons: 1 });
    expect(probes.onDragPreview).toHaveBeenCalledTimes(1);
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(probes.onDragCancel).toHaveBeenCalledTimes(1);
    pointer('pointerup', probes.canvas, 11, 21);
    expect(probes.onDragCommit).not.toHaveBeenCalled();
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('pointercancel → 回调 cancel，零提交', () => {
    const probes = renderEditable();
    pointer('pointerdown', probes.canvas, 1, 1);
    pointer('pointermove', probes.canvas, 11, 21, { buttons: 1 });
    pointer('pointercancel', probes.canvas, 11, 21);
    expect(probes.onDragCancel).toHaveBeenCalledTimes(1);
    expect(probes.onDragCommit).not.toHaveBeenCalled();
  });

  it('Delete/Backspace：选择或约束选择在场时回调一次；输入框/树/侧栏让位', () => {
    const probes = renderEditable([{ kind: 'vertex', sketchId, entityId: lineId, vertexId: startVertexId }]);
    expect(fireEvent.keyDown(window, { key: 'Delete' })).toBe(false);
    expect(probes.onDelete).toHaveBeenCalledTimes(1);

    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(fireEvent.keyDown(input, { key: 'Delete' })).toBe(true);
    expect(probes.onDelete).toHaveBeenCalledTimes(1);

    const tree = document.createElement('div');
    tree.setAttribute('data-testid', 'part-studio-tree');
    const row = document.createElement('span');
    tree.appendChild(row);
    document.body.appendChild(tree);
    expect(fireEvent.keyDown(row, { key: 'Backspace' })).toBe(true);
    expect(probes.onDelete).toHaveBeenCalledTimes(1);
  });

  it('仅 constraint 选择（picks 为空、hasDeletableSelection=true）→ Delete 仍交给宿主', () => {
    const { viewport } = fakeViewport();
    const onDelete = vi.fn();
    render(
      <SketchV2EntityPicker
        viewport={viewport}
        model={model()}
        selected={[]}
        onSelectionChange={onSelectionChange}
        edit={{ planeFrame: PLANE_FRAME, hasDeletableSelection: true, onDelete }}
      />,
    );
    expect(fireEvent.keyDown(window, { key: 'Backspace' })).toBe(false);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('无任何可删选择 → Delete 不接管（不 preventDefault）', () => {
    const { viewport } = fakeViewport();
    const onDelete = vi.fn();
    render(
      <SketchV2EntityPicker
        viewport={viewport}
        model={model()}
        selected={[]}
        onSelectionChange={onSelectionChange}
        edit={{ planeFrame: PLANE_FRAME, hasDeletableSelection: false, onDelete }}
      />,
    );
    expect(fireEvent.keyDown(window, { key: 'Delete' })).toBe(true);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('edit 下传：画布指针选择把焦点从树行收回，Delete 归草图覆盖层', () => {
    const probes = renderEditable();
    // Real tree rows are focusable controls; after a tree-driven sketch
    // re-entry the row keeps focus unless the canvas takes keyboard context.
    const tree = document.createElement('div');
    tree.setAttribute('data-testid', 'part-studio-tree');
    const row = document.createElement('button');
    tree.appendChild(row);
    document.body.appendChild(tree);
    row.focus();
    expect(document.activeElement).toBe(row);

    // Curve-only pick (production hit test), edit-enabled picker.
    pointer('pointerdown', probes.canvas, 52, 2);
    pointer('pointerup', probes.canvas, 52, 2);
    expect(onSelectionChange).toHaveBeenLastCalledWith([
      { kind: 'curve', sketchId, entityId: lineId },
    ]);
    expect(document.activeElement, 'the canvas pick must release tree focus').toBe(document.body);
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Delete' })).toBe(false);
    expect(probes.onDelete).toHaveBeenCalledTimes(1);
  });
});

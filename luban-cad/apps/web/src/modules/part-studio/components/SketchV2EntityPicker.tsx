/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08，默认 off）：v2 design-nominal
 * 曲线/顶点拾取覆盖层（轻量 hover/click）。
 *
 * 边界：
 * - 不是 iTwin `PrimitiveTool`/`ElementSetTool`；不注册 toolId；
 * - 默认只做 hover/click：无 drag、无框选、无右键菜单、无 Delete、无写事务；
 * - 命中只产出 canonical stable ID（`lbid_`），由宿主写入唯一选择权威
 *   `store.canvas.selection`；不写 `connection.selectionSet`、不写模型。
 * - C2-W05（默认 off）：仅当宿主显式下传 `edit`（active v2 设计 + editor
 *   enforce + v2 mode≠off）时增加 **顶点拖拽预览/提交** 与 **Delete/Backspace**
 *   入口；拖拽预览只回调宿主显示层，写事务/undo 仍由宿主经 `applyV2Edit` 单批次
 *   完成；未下传 `edit` 时行为与本切片前逐字一致。
 */
import React from 'react';
import type { ScreenViewport } from '@itwin/core-frontend';
import type { Point3d } from '@itwin/core-geometry';
import type { SketchPlaneFrame } from '@luban-cad/shared';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import {
  hitTestSketchV2,
  sameSketchV2Pick,
  sketchV2PickKey,
  type SketchV2Pick,
} from '../internal/sketch-v2-pick.js';
import type { ScreenPoint2 } from '../internal/sketch-entity-picker.js';
import { isTreeOrSidebarTarget } from '../internal/tree-event-guard.js';
import {
  sketchV2ScreenDeltaToLocal,
  type SketchV2VertexDragDelta,
  type SketchV2VertexDragTarget,
} from '../internal/sketch-v2-delete-drag.js';

/** 稳定 v2 编辑目标（canonical sketch/entity/vertex id；不含下标/坐标）。 */
export interface SketchV2EditTarget extends SketchV2VertexDragTarget {
  readonly sketchId: string;
}

/**
 * C2-W05 default-off 编辑入口：宿主仅在 active v2 设计 + `VITE_SKETCH_V2_EDITOR
 * =enforce` + `VITE_SKETCH_V2_MODE≠off` 时下传；缺省 undefined = 只读拾取。
 */
export interface SketchV2EntityPickerEditOptions {
  /** v2 设计严格平面帧（屏幕位移 → 草图局部）；缺省=不可拖拽。 */
  readonly planeFrame?: SketchPlaneFrame;
  /** 宿主全量选择（含 constraint）是否含可删除 v2 条目。 */
  readonly hasDeletableSelection?: boolean;
  readonly onDelete?: () => void | Promise<void>;
  readonly onDragStart?: (target: SketchV2EditTarget) => void;
  readonly onDragPreview?: (target: SketchV2EditTarget, delta: SketchV2VertexDragDelta) => void;
  readonly onDragCommit?: (target: SketchV2EditTarget, delta: SketchV2VertexDragDelta) => void | Promise<void>;
  readonly onDragCancel?: () => void;
}

const CLICK_SLOP_PX = 4;
const SELECTED_STROKE = '#c88a3c';
const HOVER_STROKE = '#4a90e2';

export interface SketchV2EntityPickerProps {
  viewport?: ScreenViewport | null;
  model: SketchV2DisplayModel;
  selected: readonly SketchV2Pick[];
  /** 交互总门（草图工具激活/gizmo 接管指针时 false：只显示选中/悬停）。 */
  interactive?: boolean;
  /** 写权限门（false 时只拾取，不拖拽/不删除）。缺省 true。 */
  canEdit?: boolean;
  /** C2-W05 default-off 编辑入口；undefined = 本切片前行为逐字不变。 */
  edit?: SketchV2EntityPickerEditOptions;
  /**
   * C2-W02：尺寸标签等覆盖层命中通道。返回 true 时本层不把该点当作实体
   * 拾取/空白点击（不启动拖拽、不清选择），由覆盖层编辑器处理；缺省不启用，
   * 既有行为逐字不变。
   */
  isOverlayPoint?: (point: ScreenPoint2) => boolean;
  onSelectionChange: (selection: readonly SketchV2Pick[]) => void;
}

function samePoint(a: ScreenPoint2, b: ScreenPoint2): boolean {
  return a.x === b.x && a.y === b.y;
}

export function SketchV2EntityPicker({
  viewport,
  model,
  selected,
  interactive = true,
  canEdit = true,
  edit,
  isOverlayPoint,
  onSelectionChange,
}: SketchV2EntityPickerProps): React.JSX.Element | null {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = React.useState<SketchV2Pick | null>(null);
  const hoverRef = React.useRef<SketchV2Pick | null>(null);
  hoverRef.current = hover;
  const selectedRef = React.useRef(selected);
  selectedRef.current = selected;
  const modelRef = React.useRef(model);
  modelRef.current = model;
  const interactiveRef = React.useRef(interactive);
  interactiveRef.current = interactive;
  const canEditRef = React.useRef(canEdit);
  canEditRef.current = canEdit;
  const editRef = React.useRef<SketchV2EntityPickerEditOptions | undefined>(edit);
  editRef.current = edit;
  const isOverlayPointRef = React.useRef(isOverlayPoint);
  isOverlayPointRef.current = isOverlayPoint;
  const onDragCancelRef = React.useRef<(() => void) | undefined>(edit?.onDragCancel);
  onDragCancelRef.current = edit?.onDragCancel;
  const onSelectionChangeRef = React.useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;

  React.useEffect(() => {
    if (!interactive) {
      setHover(null);
      // 交互总门关闭（工具激活/退出草图）时取消未完成的拖拽会话。
      onDragCancelRef.current?.();
    }
  }, [interactive]);

  // 卸载（退出草图/切换草图）时丢弃未提交的显示层预览（零写）。
  React.useEffect(() => () => {
    onDragCancelRef.current?.();
  }, []);

  React.useEffect(() => {
    const canvas = viewport?.canvas;
    if (!viewport || !canvas)
      return;
    let down: { point: ScreenPoint2; hit: SketchV2Pick | null } | undefined;
    /** C2-W05：稳定顶点拖拽会话（仅 edit 下传时建立；预览只回调宿主）。 */
    let drag: {
      readonly target: SketchV2EditTarget;
      readonly down: ScreenPoint2;
      dragging: boolean;
      delta?: SketchV2VertexDragDelta;
    } | undefined;
    const editTarget = (pick: SketchV2Pick & { readonly kind: 'vertex' }): SketchV2EditTarget => ({
      sketchId: modelRef.current.sketchId,
      entityId: pick.entityId,
      vertexId: pick.vertexId,
    });
    const cancelDrag = (notify: boolean): void => {
      if (drag === undefined)
        return;
      drag = undefined;
      if (notify)
        editRef.current?.onDragCancel?.();
    };

    const local = (event: PointerEvent): ScreenPoint2 => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const inCanvas = (point: ScreenPoint2): boolean => {
      const rect = canvas.getBoundingClientRect();
      return point.x >= 0 && point.y >= 0 && point.x <= rect.width && point.y <= rect.height;
    };
    const startsOnCanvas = (event: PointerEvent): boolean => {
      const target = event.target;
      return target !== null && (target === canvas || canvas.contains(target as Node));
    };
    const project = (world: Point3d): ScreenPoint2 => {
      const view = viewport.worldToView(world);
      return { x: view.x, y: view.y };
    };
    const hitAt = (point: ScreenPoint2): SketchV2Pick | null =>
      hitTestSketchV2(modelRef.current, point, project);

    const onDown = (event: PointerEvent): void => {
      if (!interactiveRef.current || event.button !== 0)
        return;
      if (!startsOnCanvas(event))
        return;
      const point = local(event);
      if (!inCanvas(point))
        return;
      // C2-W02：标签等覆盖层命中点让位给覆盖层编辑器（不拾取实体、不清选择）。
      if (isOverlayPointRef.current?.(point) === true)
        return;
      // W-16/C2-W05 focus ownership (default-off edit surface): a canvas pick
      // moves keyboard focus out of the feature tree/sidebar, so the picker's
      // Delete/Backspace route is not swallowed by the tree-target guard after
      // a tree-driven sketch re-entry. The guard still yields for keys aimed
      // at a tree control the user did not click away from. Read-only picking
      // (no `edit`) keeps its previous focus behavior byte-identical.
      if (editRef.current !== undefined) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active !== document.body)
          active.blur();
      }
      const hit = hitAt(point);
      down = { point, hit };
      if (hit !== null) {
        // C2-W05：命中稳定顶点且宿主提供编辑入口 → 建立拖拽会话（释放才提交）。
        const editOptions = editRef.current;
        if (
          hit.kind === 'vertex'
          && canEditRef.current
          && editOptions !== undefined
          && editOptions.planeFrame !== undefined
        ) {
          const target = editTarget(hit);
          drag = { target, down: point, dragging: false };
          editOptions.onDragStart?.(target);
        }
        // 命中 v2 实体：不让 iTwin 同时启动相机旋转/工具手势。
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onMove = (event: PointerEvent): void => {
      if (!interactiveRef.current) {
        if (hoverRef.current !== null)
          setHover(null);
        return;
      }
      if (drag !== undefined && (event.buttons & 1) === 1) {
        const point = local(event);
        const dx = point.x - drag.down.x;
        const dy = point.y - drag.down.y;
        if (!drag.dragging) {
          if (Math.hypot(dx, dy) <= CLICK_SLOP_PX)
            return;
          drag.dragging = true;
        }
        const editOptions = editRef.current;
        if (editOptions === undefined || editOptions.planeFrame === undefined) {
          cancelDrag(true);
          return;
        }
        const delta = sketchV2ScreenDeltaToLocal(viewport, editOptions.planeFrame, dx, dy);
        if (delta === null)
          return;
        drag.delta = delta;
        editOptions.onDragPreview?.(drag.target, delta);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const point = local(event);
      if (!inCanvas(point)) {
        if (hoverRef.current !== null)
          setHover(null);
        return;
      }
      // C2-W02：标签覆盖层上不显示底层曲线的 hover 高亮（选择同口径让位）。
      if (isOverlayPointRef.current?.(point) === true) {
        if (hoverRef.current !== null)
          setHover(null);
        return;
      }
      const hit = hitAt(point);
      const previous = hoverRef.current;
      if (hit === null && previous === null)
        return;
      if (hit !== null && previous !== null && sameSketchV2Pick(hit, previous))
        return;
      setHover(hit);
    };

    const onUp = (event: PointerEvent): void => {
      if (!interactiveRef.current || event.button !== 0)
        return;
      const pending = down;
      down = undefined;
      if (drag !== undefined) {
        const active = drag;
        drag = undefined;
        if (active.dragging) {
          // C2-W05：释放才提交一次（宿主负责写目标 pin 复验与一次 applyV2Edit）。
          if (active.delta !== undefined)
            void editRef.current?.onDragCommit?.(active.target, active.delta);
          else
            editRef.current?.onDragCancel?.();
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        // 普通点击（未超过 slop）：释放拖拽 pin，随后仍走既有选择切换。
        editRef.current?.onDragCancel?.();
      }
      if (pending === undefined)
        return;
      const up = local(event);
      if (!inCanvas(up))
        return;
      if (Math.hypot(up.x - pending.point.x, up.y - pending.point.y) > CLICK_SLOP_PX)
        return;
      if (!samePoint(up, pending.point)) {
        // 命中拖出/移动不重新命中（无拖拽会话时不重选）。
        return;
      }
      const hit = pending.hit;
      const current = selectedRef.current;
      if (hit === null) {
        if (current.length > 0)
          onSelectionChangeRef.current([]);
        return;
      }
      const toggle = event.ctrlKey || event.metaKey;
      const exists = current.some((entry) => sameSketchV2Pick(entry, hit));
      onSelectionChangeRef.current(toggle
        ? (exists ? current.filter((entry) => !sameSketchV2Pick(entry, hit)) : [...current, hit])
        : [hit]);
      event.preventDefault();
      event.stopPropagation();
    };

    const onCancel = (): void => {
      down = undefined;
      cancelDrag(true);
    };

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement))
        return false;
      if (target.isContentEditable)
        return true;
      return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && drag?.dragging) {
        cancelDrag(true);
        // 拖拽中的 Esc 只取消拖拽，不触发草图退出等更高层按键语义。
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      // C2-W05：仅宿主显式下传 edit 时接管 Delete/Backspace；输入框与树/侧栏
      // （变量行 Delete）让位。无 v2 选择时不拦截，既有入口逐字不变。
      const editOptions = editRef.current;
      if (
        (event.key === 'Delete' || event.key === 'Backspace')
        && editOptions !== undefined
        && editOptions.onDelete !== undefined
        && canEditRef.current
        && drag === undefined
        && !isEditableTarget(event.target)
        && !isTreeOrSidebarTarget(event.target)
        && (selectedRef.current.length > 0 || editOptions.hasDeletableSelection === true)
      ) {
        event.preventDefault();
        event.stopPropagation();
        void editOptions.onDelete();
      }
    };

    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onCancel, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onCancel, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [viewport]);

  const draw = React.useCallback((): void => {
    const overlay = canvasRef.current;
    if (!overlay || !viewport?.viewRect)
      return;
    const rect = viewport.viewRect;
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (overlay.width !== Math.round(width * dpr) || overlay.height !== Math.round(height * dpr)) {
      overlay.width = Math.round(width * dpr);
      overlay.height = Math.round(height * dpr);
      overlay.style.width = `${width}px`;
      overlay.style.height = `${height}px`;
    }
    const ctx = overlay.getContext('2d');
    if (!ctx)
      return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const selectedEntityIds = new Set(selected.map((entry) => entry.entityId));
    const selectedVertexIds = new Set(
      selected.flatMap((entry) => (entry.kind === 'vertex' ? [entry.vertexId] : [])),
    );
    const hoverEntityId = hover?.entityId;
    const hoverVertexId = hover?.kind === 'vertex' ? hover.vertexId : undefined;

    const drawCurve = (entityId: string, style: string, lineWidth: number): void => {
      const curve = model.curves.find((entry) => entry.entityId === entityId);
      if (!curve)
        return;
      ctx.beginPath();
      let started = false;
      for (const world of curve.points) {
        const view = viewport.worldToView(world);
        if (!Number.isFinite(view.x) || !Number.isFinite(view.y))
          continue;
        if (started)
          ctx.lineTo(view.x, view.y);
        else {
          ctx.moveTo(view.x, view.y);
          started = true;
        }
      }
      if (!started)
        return;
      ctx.strokeStyle = style;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash([]);
      ctx.stroke();
    };

    for (const curve of model.curves) {
      if (selectedEntityIds.has(curve.entityId))
        drawCurve(curve.entityId, SELECTED_STROKE, 2);
    }
    if (hoverEntityId !== undefined && !selectedEntityIds.has(hoverEntityId))
      drawCurve(hoverEntityId, HOVER_STROKE, 2);

    const drawRing = (position: Point3d, style: string, radius: number): void => {
      const view = viewport.worldToView(position);
      if (!Number.isFinite(view.x) || !Number.isFinite(view.y))
        return;
      ctx.beginPath();
      ctx.arc(view.x, view.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = style;
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.stroke();
    };
    for (const vertex of model.vertices) {
      if (selectedVertexIds.has(vertex.vertexId))
        drawRing(vertex.position, SELECTED_STROKE, 5.5);
    }
    if (hoverVertexId !== undefined) {
      const vertex = model.vertices.find((entry) => entry.vertexId === hoverVertexId);
      if (vertex)
        drawRing(vertex.position, HOVER_STROKE, 5.5);
    }
  }, [viewport, model, selected, hover]);

  React.useEffect(() => { draw(); }, [draw]);
  React.useEffect(() => {
    if (!viewport?.viewRect)
      return;
    const event = viewport.onViewChanged;
    const refresh = (): void => { draw(); };
    event?.addListener?.(refresh);
    window.addEventListener('resize', refresh);
    return () => {
      event?.removeListener?.(refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [viewport, draw]);

  const selectedKeys = selected.map(sketchV2PickKey);
  return (
    <React.Fragment>
      <canvas ref={canvasRef} className="part-studio-plane-picker" aria-hidden="true" />
      <div
        className="part-studio-plane-picker__marker"
        data-testid="sketch-v2-entity-picker"
        data-solver-state="design-nominal"
        data-sketch-id={model.sketchId}
        data-selected-v2={selectedKeys.join(',')}
        data-hover-v2={hover === null ? '' : sketchV2PickKey(hover)}
        aria-hidden="true"
      />
    </React.Fragment>
  );
}

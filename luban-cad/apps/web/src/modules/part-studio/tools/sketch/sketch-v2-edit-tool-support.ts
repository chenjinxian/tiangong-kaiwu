/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W08（默认 off）：v2 Trim/Extend/Split 工具的宿主侧支持（分派门读取、
 * design-nominal 拾取、预览绘制）。不是第二套选择/预览/undo 状态：
 * - 只在工具内部消费 `getSketchSystem().v2Design` 与 `store.sketch.activeSketchId`；
 * - 命中只返回 canonical `lbid_` entity id + 草图局部点；
 * - 预览只画 `plan.previewDesign` 中受影响的曲线（显示层，不写 store/params）。
 */

import { IModelApp } from '@itwin/core-frontend';
import type { DynamicsContext } from '@itwin/core-frontend';
import { GraphicType } from '@itwin/core-frontend';
import { ColorDef } from '@itwin/core-common';
import type { Point3d } from '@itwin/core-geometry';
import type { SketchDesignV2Read } from '@luban-cad/shared';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import {
  resolveSketchV2EditToolGate,
  type SketchV2EditToolIssue,
  type SketchV2ToolPlan,
} from '../../internal/sketch-v2-edit-tools.js';
import {
  buildSketchV2DisplayModel,
  type SketchV2DisplayModel,
} from '../../internal/sketch-v2-display.js';
import { hitTestSketchV2 } from '../../internal/sketch-v2-pick.js';
import { curveDistance, HIT_CURVE_PX } from '../../internal/sketch-entity-picker.js';
import type { SketchPoint2 as WebSketchPoint2 } from './sketch-plane.js';
import type { SketchPlaneFrame } from './sketch-plane.js';
import { intersectViewRayWithPlane } from './sketch-pick.js';
import { sketchPlaneFramesMatch } from './sketch-v2-write-logic.js';

export type SketchV2ToolRuntime =
  | { readonly mode: 'legacy' }
  | { readonly mode: 'blocked'; readonly issue: SketchV2EditToolIssue }
  | {
      readonly mode: 'v2';
      readonly design: SketchDesignV2Read;
      readonly frame: SketchPlaneFrame;
      readonly activeSketchId: string;
      readonly designSketchId: string;
    };

/** 读取当前 v2 分派门（纯读；editor off/shadow → legacy）。 */
export function readSketchV2ToolRuntime(): SketchV2ToolRuntime {
  const system = getSketchSystem();
  const gate = resolveSketchV2EditToolGate({
    editorMode: system?.sketchV2EditorMode ?? 'off',
    v2Mode: system?.sketchV2Mode ?? 'off',
    ...(system?.v2Design === undefined ? {} : { designView: system.v2Design }),
    activeSketchId: usePartStudioStore.getState().sketch.activeSketchId,
  });
  if (gate.kind === 'legacy') return { mode: 'legacy' };
  if (gate.kind === 'blocked') return { mode: 'blocked', issue: gate.issue };
  return {
    mode: 'v2',
    design: gate.design,
    frame: gate.frame,
    activeSketchId: gate.activeSketchId,
    designSketchId: String(gate.design.sketchId),
  };
}

export interface SketchV2ToolPin {
  readonly activeSketchId: string;
  readonly designSketchId: string;
  readonly frame: SketchPlaneFrame;
}

export type SketchV2ToolRevalidation =
  | { readonly ok: true; readonly design: SketchDesignV2Read; readonly frame: SketchPlaneFrame }
  | { readonly ok: false; readonly issue: SketchV2EditToolIssue };

/**
 * 已进入 v2 面后的写目标复验：切草图/换连接/设计换代/帧变化 → 零写稳定错误；
 * 不回落 v1（调用方退出工具）。
 */
export function revalidateSketchV2ToolPin(pin: SketchV2ToolPin): SketchV2ToolRevalidation {
  const runtime = readSketchV2ToolRuntime();
  if (runtime.mode !== 'v2') {
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-edit/write-target-changed',
        path: 'sketch.activeSketchId',
        message: 'the active sketch is no longer an editable v2 design',
        messageKey: 'partStudio.sketch.dragV2.writeTargetChanged',
      },
    };
  }
  if (
    runtime.activeSketchId !== pin.activeSketchId
    || runtime.designSketchId !== pin.designSketchId
    || !sketchPlaneFramesMatch(runtime.frame, pin.frame)
  ) {
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-edit/write-target-changed',
        path: 'sketch.activeSketchId',
        message: 'the active sketch, design identity or sketch frame changed during the tool session',
        messageKey: 'partStudio.sketch.dragV2.writeTargetChanged',
      },
    };
  }
  return { ok: true, design: runtime.design, frame: runtime.frame };
}

export interface SketchV2ToolPick {
  /** canonical `lbid_` entity id（不做坐标/下标反推）。 */
  readonly entityId: string;
  /** 草图局部点（屏幕射线 ∩ 草图平面；不启用 AccuSnap 端点吸附）。 */
  readonly local: { readonly x: number; readonly y: number };
}

function localFromEvent(
  ev: { readonly viewPoint: { readonly x: number; readonly y: number }; readonly point: Point3d },
  viewport: NonNullable<typeof IModelApp.viewManager.selectedView>,
  frame: SketchPlaneFrame,
): WebSketchPoint2 {
  const hit = intersectViewRayWithPlane(viewport, ev.viewPoint, frame.origin, frame.normal);
  return frame.toLocal(hit ?? ev.point);
}

/**
 * design-nominal 曲线拾取（只看 display model curves；顶点优先不是本工具语义）。
 * 返回稳定 entity id 与局部点；无命中/非有限 → null。
 */
export function pickSketchV2ToolTarget(
  design: SketchDesignV2Read,
  ev: { readonly viewPoint: { readonly x: number; readonly y: number }; readonly point: Point3d },
  frame: SketchPlaneFrame,
): SketchV2ToolPick | null {
  const viewport = IModelApp.viewManager.selectedView;
  if (!viewport) return null;
  const model = buildSketchV2DisplayModel(design);
  const point = { x: ev.viewPoint.x, y: ev.viewPoint.y };
  const project = (world: Point3d): { x: number; y: number } => {
    const view = viewport.worldToView(world);
    return { x: view.x, y: view.y };
  };
  let best: { readonly distance: number; readonly entityId: string } | undefined;
  for (const curve of model.curves) {
    const screen = curve.points.map((world) => project(world));
    if (screen.some((entry) => !Number.isFinite(entry.x) || !Number.isFinite(entry.y)))
      continue;
    const distance = curveDistance(point, screen);
    if (distance <= HIT_CURVE_PX && (best === undefined || distance < best.distance))
      best = { distance, entityId: curve.entityId };
  }
  if (best === undefined) return null;
  const local = localFromEvent(ev, viewport, frame);
  if (!Number.isFinite(local.u) || !Number.isFinite(local.v)) return null;
  return { entityId: best.entityId, local: { x: local.u, y: local.v } };
}

/**
 * 实体级 design-nominal 拾取（复用 `hitTestSketchV2` 唯一 v2 命中权威）：
 * 顶点/点/曲线命中都返回其 canonical `lbid_` entity id；无命中/非有限 → null。
 * 供 Mirror relation 的镜像线/seed 选择使用（不新增第二选择/命中状态）。
 */
export function pickSketchV2Entity(
  design: SketchDesignV2Read,
  ev: { readonly viewPoint: { readonly x: number; readonly y: number } },
): { readonly entityId: string } | null {
  const viewport = IModelApp.viewManager.selectedView;
  if (!viewport) return null;
  const model = buildSketchV2DisplayModel(design);
  const project = (world: Point3d): { x: number; y: number } => {
    const view = viewport.worldToView(world);
    return { x: view.x, y: view.y };
  };
  const hit = hitTestSketchV2(model, { x: ev.viewPoint.x, y: ev.viewPoint.y }, project);
  return hit === null ? null : { entityId: hit.entityId };
}

/** 预览显示模型（纯投影；不写 store/params/BIS）。 */
export function buildSketchV2ToolPreviewModel(
  plan: SketchV2ToolPlan | undefined,
): SketchV2DisplayModel | undefined {
  return plan === undefined ? undefined : buildSketchV2DisplayModel(plan.previewDesign);
}

/**
 * Dynamics 覆盖层：只画计划影响到的曲线（update entity / 新建的占位 entity），
 * 避免把整张设计重画成预览色。
 */
export function drawSketchV2ToolPreview(
  context: DynamicsContext,
  plan: SketchV2ToolPlan | undefined,
): void {
  if (plan === undefined) return;
  const model = buildSketchV2DisplayModel(plan.previewDesign);
  const affected = new Set<string>();
  for (const step of plan.steps) {
    if (step.kind === 'updateEntity') affected.add(step.entityId);
    else if (step.kind === 'createEntity') affected.add(`preview:${step.draftKey}`);
  }
  if (affected.size === 0) return;
  const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
  builder.setSymbology(ColorDef.from(30, 144, 255), ColorDef.from(30, 144, 255), 2);
  let added = false;
  for (const curve of model.curves) {
    if (!affected.has(curve.entityId) || curve.points.length < 2) continue;
    builder.addLineString([...curve.points]);
    added = true;
  }
  if (added) context.addGraphic(builder.finish());
}

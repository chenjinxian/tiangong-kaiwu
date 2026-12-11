/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 草图修剪工具（toolId `Sketch.Trim`，Onshape「修剪」首切片 2026-11-12）。
 *
 * 交互：点击草图曲线 → 移除点击处「最近交点之间」的段落；无交点的曲线整体删除
 * （Onshape 帮助语义）。工具保持存活可连续修剪；Esc/右键结束。
 *
 * 几何/约束展开全在 `internal/sketch-trim.ts` 纯逻辑（line/circle/arc + 三次
 * 贝塞尔样条；periodic/非四次控制点/投影样条诚实提示不支持）；命中沿用 picker
 * 的屏幕距离算法（曲线 ≤5px，控制点不参与），
 * 点击点经相机 NPC 射线与草图平面求交反解局部 (u,v)；提交走 `applyUpdate`
 * 乐观整体覆写（可撤销）。
 */
import {
  BeButtonEvent,
  DynamicsContext,
  EventHandled,
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
  PrimitiveTool,
} from '@itwin/core-frontend';
import i18next from 'i18next';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { clearSketchToolFeedback, publishSketchToolHint } from './sketch-tool-feedback.js';
import { sketchEntitiesToWorldPolylines } from '../../internal/sketch-curves.js';
import { hitTestSketchEntity } from '../../internal/sketch-entity-picker.js';
import { screenToSketchLocal } from '../../internal/sketch-screen.js';
import { trimSketchAt } from '../../internal/sketch-trim.js';
import {
  commitSketchV2ToolPlan,
  planSketchV2Trim,
  sketchV2EditToolIssueToast,
  type SketchV2EditToolIssue,
  type SketchV2ToolPlan,
} from '../../internal/sketch-v2-edit-tools.js';
import {
  drawSketchV2ToolPreview,
  pickSketchV2ToolTarget,
  readSketchV2ToolRuntime,
  revalidateSketchV2ToolPin,
  type SketchV2ToolPin,
} from './sketch-v2-edit-tool-support.js';

export class SketchTrimTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Trim';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-trim';

  /** C2-W08（默认 off）：active v2 design + editor enforce 时的写目标 pin。 */
  private _v2Pin: SketchV2ToolPin | undefined;
  /** 预览计划（显示层；零写、零 RPC、不进 undo）。 */
  private _v2PreviewPlan: SketchV2ToolPlan | undefined;
  private _v2Dynamics = false;

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.trim.prompt'));
    // C2-W08：v2 面只在 active v2 design + editor=enforce + v2 mode≠off 时进入；
    // 否则（legacy）以下 v1 代码路径逐字不变。blocked = 已进入 v2 面但写目标/
    // 帧不可用：零写 + 稳定错误 + 退出，不回退 v1。
    const runtime = readSketchV2ToolRuntime();
    if (runtime.mode === 'blocked') {
      this._notifyV2Issue(runtime.issue);
      await this.exitTool();
      return;
    }
    if (runtime.mode === 'v2') {
      this._v2Pin = {
        activeSketchId: runtime.activeSketchId,
        designSketchId: runtime.designSketchId,
        frame: runtime.frame,
      };
      this.initLocateElements(false, true);
      this.beginDynamics();
      this._v2Dynamics = true;
    }
  }

  public override async onCleanup(): Promise<void> {
    if (this._v2Dynamics && this.isDynamicsStarted) this.endDynamics();
    this._v2Pin = undefined;
    this._v2PreviewPlan = undefined;
    this._v2Dynamics = false;
    clearSketchToolFeedback(this.toolId);
    await super.onCleanup();
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (this._v2Pin !== undefined)
      return this._onV2DataButtonDown(ev);
    const sketchSystem = getSketchSystem();
    const sketch = sketchSystem?.activeSketch;
    if (!sketchSystem || !sketch) {
      this.notify(i18next.t('partStudio.sketch.trim.notOpen'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    const viewport = IModelApp.viewManager.selectedView;
    if (!viewport)
      return EventHandled.Yes;

    const point = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    const geometry = {
      polylines: sketchEntitiesToWorldPolylines(sketch.entities, sketch.plane),
      controlPoints: [],
    };
    const project = (world: import('@itwin/core-geometry').Point3d): { x: number; y: number } => {
      const view = viewport.worldToView(world);
      return { x: view.x, y: view.y };
    };
    const hit = hitTestSketchEntity(geometry, point, project, sketch.id);
    if (!hit || hit.part !== 'curve')
      return EventHandled.Yes;

    const local = screenToSketchLocal(viewport, sketch.plane, point);
    if (!local) {
      this.notify(i18next.t('partStudio.sketch.trim.invalidPoint'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const trimmed = trimSketchAt(sketch.entities, sketch.constraints, hit.entityId, { x: local.u, y: local.v });
    if (!trimmed.ok) {
      if (trimmed.reason === 'unsupported')
        this.notify(i18next.t('partStudio.sketch.trim.unsupported'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const result = await sketchSystem.applyUpdate(trimmed.entities, trimmed.constraints);
    if (!result.ok)
      this.notify(result.error ?? i18next.t('partStudio.sketch.trim.failed'), OutputMessagePriority.Error);
    return EventHandled.Yes;
  }

  /**
   * C2-W08 v2 修剪：design-nominal 曲线拾取 → 纯计划（零写）→ 一次
   * `applyV2Edit` 批次（一次 undo）。拓扑保持路径只发 updateEntity；拓扑/kind
   * 变化路径发 deleteConstraint/createEntity/transfer/deleteEntity。失败零写，
   * 不回退 v1。工具保持存活可连续修剪（Onshape 同口径）。
   */
  private async _onV2DataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    const pin = this._v2Pin;
    if (pin === undefined) return EventHandled.Yes;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._notifyV2Issue(runtime.issue);
      this._v2Pin = undefined;
      this._v2PreviewPlan = undefined;
      await this.exitTool();
      return EventHandled.Yes;
    }
    const pick = pickSketchV2ToolTarget(runtime.design, ev, runtime.frame);
    if (pick === null) return EventHandled.Yes;
    const planned = planSketchV2Trim(runtime.design, {
      sketchId: String(runtime.design.sketchId),
      entityId: pick.entityId,
      click: pick.local,
    });
    if (!planned.ok) {
      this._notifyV2Issue(planned.issue);
      return EventHandled.Yes;
    }
    const result = await commitSketchV2ToolPlan(getSketchSystem(), planned.plan);
    this._v2PreviewPlan = undefined;
    if (!result.ok) {
      this._notifyV2Failure(result.code, result.error, result.path, result.diagnostics);
      return EventHandled.Yes;
    }
    publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.trim.prompt'));
    return EventHandled.Yes;
  }

  /** v2 预览：只在本地计算计划并投影，零写/零 RPC。 */
  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    const pin = this._v2Pin;
    if (pin === undefined) return;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._v2PreviewPlan = undefined;
      return;
    }
    const pick = pickSketchV2ToolTarget(runtime.design, ev, runtime.frame);
    if (pick === null) {
      this._v2PreviewPlan = undefined;
      return;
    }
    const planned = planSketchV2Trim(runtime.design, {
      sketchId: String(runtime.design.sketchId),
      entityId: pick.entityId,
      click: pick.local,
    });
    this._v2PreviewPlan = planned.ok ? planned.plan : undefined;
  }

  public override onDynamicFrame(_ev: BeButtonEvent, context: DynamicsContext): void {
    if (this._v2Pin === undefined) return;
    drawSketchV2ToolPreview(context, this._v2PreviewPlan);
  }

  private _notifyV2Issue(issue: SketchV2EditToolIssue): void {
    // R-SKETCH-20：toast 始终含稳定 `code @ path`（legacy 文案键不插值 code）。
    this.notify(sketchV2EditToolIssueToast(issue), OutputMessagePriority.Error);
  }

  private _notifyV2Failure(
    code: string,
    error: string,
    path?: string,
    diagnostics?: readonly { readonly constraintId?: string }[],
  ): void {
    const constraintId = diagnostics?.find((entry) => entry.constraintId !== undefined)?.constraintId;
    this.notify(
      i18next.t('partStudio.sketch.editV2.failed', {
        code,
        path: path ?? 'applySketchEdit',
        message: constraintId === undefined ? error : `${error} [constraint=${constraintId}]`,
      }),
      OutputMessagePriority.Error,
    );
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    this._v2PreviewPlan = undefined;
    // Onshape live 2026-11-13：右键=画布菜单（首项「退出 <工具>」），不直接退出；Esc 仍退出。
    return EventHandled.Yes;
  }

  public override async onRestartTool(): Promise<void> {
    // 不重启（退出即结束会话）；工具无挂起资源。
    await this.exitTool();
  }

  private notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}


/** 注册草图修剪工具（PartStudioPage 工具注册编排懒引+幂等）。 */
let sketchTrimToolsRegistered = false;
export function registerSketchTrimTools(): void {
  if (sketchTrimToolsRegistered)
    return;
  IModelApp.tools.register(SketchTrimTool);
  sketchTrimToolsRegistered = true;
}

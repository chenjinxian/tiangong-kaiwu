/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 草图分割工具（toolId `Sketch.Split`，Onshape「修剪 ▾ → 分割」首切片
 * 2026-11-13，AIRR `docs/superpowers/specs/2026-11-13-sketch-split-airr.md`）。
 *
 * 交互：点击草图路径上的位置 → 曲线在该处断成两段（一次 updateSketch 提交，
 * 可撤销）；工具保持存活可连续分割；Esc/右键结束。几何展开在
 * `internal/sketch-trim.ts` 的 `splitSketchAt`（line/arc/三次贝塞尔样条；
 * 圆/periodic/投影样条/端点附近诚实拒收）；命中沿用 picker 的屏幕距离算法，
 * 点击点经相机 NPC 射线与草图平面求交反解局部 (u,v)。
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
import { splitSketchAt } from '../../internal/sketch-trim.js';
import {
  commitSketchV2ToolPlan,
  planSketchV2Split,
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

export class SketchSplitTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Split';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-trim';

  /** 闭合曲线（圆）第一点（local 坐标）；第二点才提交两段弧。 */
  private pendingCircle: { entityId: number; local: { x: number; y: number } } | null = null;
  /** C2-W08（默认 off）：v2 写目标 pin；undefined = v1 路径逐字不变。 */
  private _v2Pin: SketchV2ToolPin | undefined;
  private _v2PendingCircle: { entityId: string; local: { x: number; y: number } } | null = null;
  private _v2PreviewPlan: SketchV2ToolPlan | undefined;
  private _v2Dynamics = false;

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.split.prompt'));
    // C2-W08：v2 面一次性分派（同一 toolId）；legacy 时 v1 代码逐字不变。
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
    this.pendingCircle = null;
    this._v2Pin = undefined;
    this._v2PendingCircle = null;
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
      this.notify(i18next.t('partStudio.sketch.split.notOpen'), OutputMessagePriority.Error);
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
      this.notify(i18next.t('partStudio.sketch.split.invalidPoint'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const targetEntity = sketch.entities.find((entity) => entity.id === hit.entityId);
    // live 2026-11-13：闭合曲线（圆）需要两个点；第一点只挂起并提示。
    if (targetEntity?.kind === 'circle') {
      if (!this.pendingCircle || this.pendingCircle.entityId !== hit.entityId) {
        this.pendingCircle = { entityId: hit.entityId, local: { x: local.u, y: local.v } };
        publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.split.secondPoint'));
        return EventHandled.Yes;
      }
      const split = splitSketchAt(
        sketch.entities,
        sketch.constraints,
        hit.entityId,
        this.pendingCircle.local,
        { x: local.u, y: local.v },
      );
      this.pendingCircle = null;
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.split.prompt'));
      if (!split.ok) {
        if (split.reason === 'no-change')
          this.notify(i18next.t('partStudio.sketch.split.samePoint'), OutputMessagePriority.Info);
        return EventHandled.Yes;
      }
      const result = await sketchSystem.applyUpdate(split.entities, split.constraints);
      if (!result.ok)
        this.notify(result.error ?? i18next.t('partStudio.sketch.split.failed'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    this.pendingCircle = null;
    const split = splitSketchAt(sketch.entities, sketch.constraints, hit.entityId, { x: local.u, y: local.v });
    if (!split.ok) {
      if (split.reason === 'unsupported')
        this.notify(i18next.t('partStudio.sketch.split.unsupported'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const result = await sketchSystem.applyUpdate(split.entities, split.constraints);
    if (!result.ok)
      this.notify(result.error ?? i18next.t('partStudio.sketch.split.failed'), OutputMessagePriority.Error);
    return EventHandled.Yes;
  }

  /**
   * C2-W08 v2 分割：line/arc 单击、circle 两点 → 原 entity 退役 + 两段新建
   * （断点共享 draftVertex）→ 一次 `applyV2Edit`。失败零写，不回退 v1。
   */
  private async _onV2DataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    const pin = this._v2Pin;
    if (pin === undefined) return EventHandled.Yes;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._notifyV2Issue(runtime.issue);
      this._v2Pin = undefined;
      this._v2PendingCircle = null;
      this._v2PreviewPlan = undefined;
      await this.exitTool();
      return EventHandled.Yes;
    }
    const pick = pickSketchV2ToolTarget(runtime.design, ev, runtime.frame);
    if (pick === null) return EventHandled.Yes;

    const entity = runtime.design.definition.entities.find(
      (candidate) => String(candidate.id) === pick.entityId,
    );
    if (entity === undefined) return EventHandled.Yes;

    let planInput: { click: { x: number; y: number }; secondClick?: { x: number; y: number } };
    if (entity.geometry.kind === 'circle') {
      const pending = this._v2PendingCircle;
      if (pending === null || pending.entityId !== pick.entityId) {
        this._v2PendingCircle = { entityId: pick.entityId, local: pick.local };
        this._v2PreviewPlan = undefined;
        publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.split.secondPoint'));
        return EventHandled.Yes;
      }
      planInput = { click: pending.local, secondClick: pick.local };
      this._v2PendingCircle = null;
    } else {
      this._v2PendingCircle = null;
      planInput = { click: pick.local };
    }

    this._v2PreviewPlan = undefined;
    const planned = planSketchV2Split(runtime.design, {
      sketchId: String(runtime.design.sketchId),
      entityId: pick.entityId,
      ...planInput,
    });
    if (!planned.ok) {
      this._notifyV2Issue(planned.issue);
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.split.prompt'));
      return EventHandled.Yes;
    }
    const result = await commitSketchV2ToolPlan(getSketchSystem(), planned.plan);
    if (!result.ok) {
      this._notifyV2Failure(result.code, result.error, result.path, result.diagnostics);
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.split.prompt'));
      return EventHandled.Yes;
    }
    publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.split.prompt'));
    return EventHandled.Yes;
  }

  /** v2 预览：圆第一点后按第二光标预览两段；line/arc 直接按光标预览。 */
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
    const entity = runtime.design.definition.entities.find(
      (candidate) => String(candidate.id) === pick.entityId,
    );
    if (entity === undefined) {
      this._v2PreviewPlan = undefined;
      return;
    }
    const pending = this._v2PendingCircle;
    const planned = planSketchV2Split(runtime.design, {
      sketchId: String(runtime.design.sketchId),
      entityId: pick.entityId,
      click: entity.geometry.kind === 'circle' && pending !== null && pending.entityId === pick.entityId
        ? pending.local
        : pick.local,
      ...(entity.geometry.kind === 'circle' && pending !== null && pending.entityId === pick.entityId
        ? { secondClick: pick.local }
        : {}),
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
    this.pendingCircle = null;
    this._v2PendingCircle = null;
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

/** 注册草图分割工具（PartStudioPage 工具注册编排懒引+幂等）。 */
let sketchSplitToolsRegistered = false;
export function registerSketchSplitTools(): void {
  if (sketchSplitToolsRegistered)
    return;
  IModelApp.tools.register(SketchSplitTool);
  sketchSplitToolsRegistered = true;
}

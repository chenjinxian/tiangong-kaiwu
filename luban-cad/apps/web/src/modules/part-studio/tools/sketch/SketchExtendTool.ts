/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 草图延伸工具（toolId `Sketch.Extend`，Onshape Extend 首切片 2026-11-12）。
 *
 * Onshape 帮助：Extend 在「修剪」同一工具按钮下拉（快捷键 X）；**先点击线/弧**，
 * 再点击新端点位置或边界几何。本切片按两相实现：第一击选线/弧（记录点击侧端点），
 * 第二击命中其它曲线=延伸到该边界最近交点，否则投影到延伸射线（线）/圆周（弧）
 * 上的自由端点；圆/样条作为源诚实提示不支持，无边界保持原样。命中/反解与 Trim
 * 共用 `sketch-screen.ts`。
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
import type { SketchDesignV2Read } from '@luban-cad/shared';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { clearSketchToolFeedback, publishSketchToolHint } from './sketch-tool-feedback.js';
import { sketchEntitiesToWorldPolylines } from '../../internal/sketch-curves.js';
import { hitTestSketchEntity } from '../../internal/sketch-entity-picker.js';
import { extendSketchTo } from '../../internal/sketch-extend.js';
import { screenToSketchLocal } from '../../internal/sketch-screen.js';
import {
  commitSketchV2ToolPlan,
  planSketchV2Extend,
  resolveSketchV2ExtendEndpointMergeMode,
  sketchV2EditToolIssueToast,
  sketchV2ToolUnsupportedTargetIssue,
  type SketchV2EditToolIssue,
  type SketchV2ExtendEndpointMergeMode,
  type SketchV2ToolPlan,
} from '../../internal/sketch-v2-edit-tools.js';
import {
  drawSketchV2ToolPreview,
  pickSketchV2ToolTarget,
  readSketchV2ToolRuntime,
  revalidateSketchV2ToolPin,
  type SketchV2ToolPin,
} from './sketch-v2-edit-tool-support.js';

interface ExtendFirstPick {
  entityId: number;
  local: { x: number; y: number };
}

/** C2-W08 v2 第一击（canonical entity id + 草图局部点）。 */
interface ExtendV2FirstPick {
  entityId: string;
  local: { x: number; y: number };
}

export class SketchExtendTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Extend';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-extend';
  /** Onshape 两相：第一击选线（记录端点侧），第二击新端点/边界。 */
  private _firstPick: ExtendFirstPick | null = null;
  /** C2-W08（默认 off）：v2 写目标 pin；undefined = v1 路径逐字不变。 */
  private _v2Pin: SketchV2ToolPin | undefined;
  private _v2FirstPick: ExtendV2FirstPick | null = null;
  private _v2PreviewPlan: SketchV2ToolPlan | undefined;
  private _v2Dynamics = false;
  /** C2-W08 A1（默认 off）：端点身份合并；非法配置 fail-closed 到 off。 */
  private _v2EndpointMerge: SketchV2ExtendEndpointMergeMode = 'off';

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.prompt'));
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
      const endpointMerge = resolveSketchV2ExtendEndpointMergeMode();
      this._v2EndpointMerge = endpointMerge.mode;
      if (endpointMerge.issue !== undefined) this._notifyV2Issue(endpointMerge.issue);
      this.initLocateElements(false, true);
      this.beginDynamics();
      this._v2Dynamics = true;
    }
  }

  public override async onCleanup(): Promise<void> {
    if (this._v2Dynamics && this.isDynamicsStarted) this.endDynamics();
    this._firstPick = null;
    this._v2Pin = undefined;
    this._v2FirstPick = null;
    this._v2PreviewPlan = undefined;
    this._v2Dynamics = false;
    this._v2EndpointMerge = 'off';
    clearSketchToolFeedback(this.toolId);
    await super.onCleanup();
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (this._v2Pin !== undefined)
      return this._onV2DataButtonDown(ev);
    const sketchSystem = getSketchSystem();
    const sketch = sketchSystem?.activeSketch;
    if (!sketchSystem || !sketch) {
      this.notify(i18next.t('partStudio.sketch.extend.notOpen'), OutputMessagePriority.Error);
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
    const local = screenToSketchLocal(viewport, sketch.plane, point);
    if (!local) {
      this.notify(i18next.t('partStudio.sketch.extend.invalidPoint'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }

    // 第一击：选目标线（Onshape 先选线/弧；本切片源限直线）。
    const firstPick = this._firstPick;
    if (!firstPick) {
      if (!hit || hit.part !== 'curve')
        return EventHandled.Yes;
      const entity = sketch.entities.find((candidate) => candidate.id === hit.entityId);
      if (!entity || (entity.kind !== 'line' && entity.kind !== 'arc')) {
        this.notify(i18next.t('partStudio.sketch.extend.unsupported'), OutputMessagePriority.Info);
        return EventHandled.Yes;
      }
      this._firstPick = { entityId: hit.entityId, local: { x: local.u, y: local.v } };
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.selected'));
      return EventHandled.Yes;
    }

    // 第二击：命中其它曲线=边界；否则按自由端点位置。
    const boundaryId = hit && hit.part === 'curve' && hit.entityId !== firstPick.entityId
      ? hit.entityId
      : undefined;
    const extended = extendSketchTo(
      sketch.entities,
      firstPick.entityId,
      firstPick.local,
      { point: { x: local.u, y: local.v }, ...(boundaryId !== undefined ? { boundaryId } : {}) },
    );
    this._firstPick = null;
    publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.prompt'));
    if (!extended.ok) {
      if (extended.reason === 'unsupported')
        this.notify(i18next.t('partStudio.sketch.extend.unsupported'), OutputMessagePriority.Info);
      else if (extended.reason === 'no-boundary')
        this.notify(i18next.t('partStudio.sketch.extend.noBoundary'), OutputMessagePriority.Info);
      else
        this.notify(i18next.t('partStudio.sketch.extend.invalidPoint'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const result = await sketchSystem.applyUpdate(extended.entities, sketch.constraints);
    if (!result.ok)
      this.notify(result.error ?? i18next.t('partStudio.sketch.extend.failed'), OutputMessagePriority.Error);
    return EventHandled.Yes;
  }

  /** v2 第二击的边界判定：同一实体=自由端点；其它 line/circle/arc=边界。 */
  private _v2BoundaryFor(
    design: SketchDesignV2Read,
    firstEntityId: string,
    pick: { readonly entityId: string },
  ): { readonly boundaryId?: string; readonly issue?: SketchV2EditToolIssue } {
    if (pick.entityId === firstEntityId) return {};
    const entity = design.definition.entities.find((candidate) => String(candidate.id) === pick.entityId);
    if (entity === undefined) return {};
    const kind = entity.geometry.kind;
    if (kind === 'line' || kind === 'circle' || kind === 'arc')
      return { boundaryId: pick.entityId };
    return { issue: sketchV2ToolUnsupportedTargetIssue('extend', pick.entityId, kind) };
  }

  /**
   * C2-W08 v2 延伸（两相）：第一击选 line/arc，第二击边界/自由点 → 一次
   * `applyV2Edit`（updateEntity；shared 端点 all-owner 同批）。失败零写，不回退 v1。
   */
  private async _onV2DataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    const pin = this._v2Pin;
    if (pin === undefined) return EventHandled.Yes;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._notifyV2Issue(runtime.issue);
      this._v2Pin = undefined;
      this._v2FirstPick = null;
      this._v2PreviewPlan = undefined;
      await this.exitTool();
      return EventHandled.Yes;
    }
    const pick = pickSketchV2ToolTarget(runtime.design, ev, runtime.frame);
    if (pick === null) return EventHandled.Yes;

    const first = this._v2FirstPick;
    if (first === null) {
      const entity = runtime.design.definition.entities.find(
        (candidate) => String(candidate.id) === pick.entityId,
      );
      const kind = entity?.geometry.kind;
      if (kind !== 'line' && kind !== 'arc') {
        this._notifyV2Issue(sketchV2ToolUnsupportedTargetIssue('extend', pick.entityId, kind ?? 'unknown'));
        return EventHandled.Yes;
      }
      this._v2FirstPick = { entityId: pick.entityId, local: pick.local };
      this._v2PreviewPlan = undefined;
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.selected'));
      return EventHandled.Yes;
    }

    this._v2FirstPick = null;
    this._v2PreviewPlan = undefined;
    const boundary = this._v2BoundaryFor(runtime.design, first.entityId, pick);
    if (boundary.issue !== undefined) {
      this._notifyV2Issue(boundary.issue);
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.prompt'));
      return EventHandled.Yes;
    }
    const planned = planSketchV2Extend(runtime.design, {
      sketchId: String(runtime.design.sketchId),
      entityId: first.entityId,
      firstClick: first.local,
      targetPoint: pick.local,
      endpointMerge: this._v2EndpointMerge,
      ...(boundary.boundaryId === undefined ? {} : { boundaryId: boundary.boundaryId }),
    });
    if (!planned.ok) {
      this._notifyV2Issue(planned.issue);
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.prompt'));
      return EventHandled.Yes;
    }
    const result = await commitSketchV2ToolPlan(getSketchSystem(), planned.plan);
    if (!result.ok) {
      this._notifyV2Failure(result.code, result.error, result.path, result.diagnostics);
      publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.prompt'));
      return EventHandled.Yes;
    }
    publishSketchToolHint(this.toolId, i18next.t('partStudio.sketch.extend.prompt'));
    return EventHandled.Yes;
  }

  /** v2 预览：第一击后按当前光标/边界重算延伸计划（零写/零 RPC）。 */
  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    const pin = this._v2Pin;
    if (pin === undefined) return;
    const first = this._v2FirstPick;
    if (first === null) {
      this._v2PreviewPlan = undefined;
      return;
    }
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
    const boundary = this._v2BoundaryFor(runtime.design, first.entityId, pick);
    if (boundary.issue !== undefined) {
      this._v2PreviewPlan = undefined;
      return;
    }
    const planned = planSketchV2Extend(runtime.design, {
      sketchId: String(runtime.design.sketchId),
      entityId: first.entityId,
      firstClick: first.local,
      targetPoint: pick.local,
      endpointMerge: this._v2EndpointMerge,
      ...(boundary.boundaryId === undefined ? {} : { boundaryId: boundary.boundaryId }),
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
    this._v2FirstPick = null;
    this._v2PreviewPlan = undefined;
    // Onshape live 2026-11-13：右键=画布菜单（首项「退出 <工具>」），不直接退出；Esc 仍退出。
    return EventHandled.Yes;
  }

  public override async onRestartTool(): Promise<void> {
    await this.exitTool();
  }

  private notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}

/** 注册草图延伸工具（PartStudioPage 工具注册编排懒引+幂等）。 */
let sketchExtendToolsRegistered = false;
export function registerSketchExtendTools(): void {
  if (sketchExtendToolsRegistered)
    return;
  IModelApp.tools.register(SketchExtendTool);
  sketchExtendToolsRegistered = true;
}

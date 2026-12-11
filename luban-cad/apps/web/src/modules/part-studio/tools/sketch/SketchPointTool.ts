/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 草图点工具（toolId `Sketch.Point`，Onshape 草图「点」工具首切片）。
 *
 * 交互：点击放置一个点，工具保持存活可连续放点；Esc 结束（右键=画布菜单，菜单首项「退出 点」）。点不参与面域，
 * 但可作为孔位/定位参考（HoleDialog 的草图点孔位通道消费）。取点走统一
 * `sketch-pick.pickSketchPlaneLocal`（热捕捉 → 光标射线∩草图平面 → 回退），
 * 世界点经草图平面架投影为局部 (u,v)。提交走 `applyUpdate` 乐观整体覆写，
 * 拒收只回滚本次 id；不手写命中测试/第二套事务。
 */
import {
  BeButtonEvent,
  DynamicsContext,
  EventHandled,
  GraphicType,
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
  PrimitiveTool,
} from '@itwin/core-frontend';
import { AngleSweep, Arc3d, Point3d } from '@itwin/core-geometry';
import { ColorDef, LinePixels } from '@itwin/core-common';
import i18next from 'i18next';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { resolveSketchPlaneFrame } from './SketchAddConstraintTool.js';
import type { SketchPlaneFrame } from './sketch-plane.js';
import { clearSketchToolFeedback, publishSketchToolHint } from './sketch-tool-feedback.js';
import { autoWeldConstraints } from './sketch-auto-weld.js';
import { pickSketchPlaneLocal } from './sketch-pick.js';
import { commitSketchPointV2 } from './sketch-primitive-v2-logic.js';
import {
  attemptSketchV2ShapeCommit,
  resolveSketchV2WritePlan,
  type SketchV2WriteSystem,
} from './sketch-v2-write-logic.js';

const PREVIEW_COLOR = ColorDef.from(0, 120, 215);

export class SketchPointTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Point';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-point';

  private _plane!: SketchPlaneFrame;
  private _nextId = 1;
  private _cursorView?: { x: number; y: number };
  private _hintText?: string;
  /**
   * C2-W04：v2 写目标 pin（与 SketchCreateTool 同口径）。工具生命周期内切换
   * 草图 → v2 提交零写并退出，不把旧平面坐标写入新草图。
   */
  private _pinnedSketchId?: string;

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    const store = usePartStudioStore.getState();
    this._pinnedSketchId = store.sketch.activeSketchId ?? undefined;
    // C2-W04：活动 v2 设计使用严格 resolvedFrame；v1 design / editor 非 enforce
    // 保持既有 store 平面语义逐字不变。
    const plan = resolveSketchV2WritePlan(
      getSketchSystem() as SketchV2WriteSystem | undefined,
      this._pinnedSketchId,
      'point',
    );
    this._plane = plan.kind === 'v2' ? plan.frame : resolveSketchPlaneFrame();
    this._seedNextId();
    this.beginDynamics();
    this._outputPrompt();
  }

  public override async onCleanup(): Promise<void> {
    if (this.isDynamicsStarted) this.endDynamics();
    clearSketchToolFeedback(this.toolId);
    await super.onCleanup();
  }

  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    if (this._hintText) publishSketchToolHint(this.toolId, this._hintText, this._cursorView);
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    // C2-W04：active v2 design + editor enforce + v2 mode≠off → 一次 v2 批次
    //（单 point entity）；其余情形下方既有 v1 提交流程逐字不变。
    const system = getSketchSystem() as SketchV2WriteSystem | undefined;
    const activeId = usePartStudioStore.getState().sketch.activeSketchId;
    const v2Plan = resolveSketchV2WritePlan(system, activeId, 'point');
    if (v2Plan.kind !== 'v1') {
      const localV2 = pickSketchPlaneLocal(ev, this._plane);
      if (!Number.isFinite(localV2.u) || !Number.isFinite(localV2.v)) {
        this._notify(
          i18next.t('partStudio.sketch.create.toasts.primitiveV2InvalidPoint'),
          OutputMessagePriority.Error,
        );
        return EventHandled.Yes;
      }
      await attemptSketchV2ShapeCommit({
        kind: 'point',
        system,
        activeSketchId: activeId,
        pinnedSketchId: this._pinnedSketchId,
        pickedFrame: this._plane,
        commit: (context) => commitSketchPointV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          point: localV2,
        }),
        callbacks: {
          notifyFailure: (failure) => this._notify(i18next.t(failure.messageKey), OutputMessagePriority.Error),
          notifyError: (message) => this._notify(message, OutputMessagePriority.Error),
          writeTargetChanged: async () => { await this.exitTool(); },
          // 点工具没有锚点/链本地状态；失败零写后保持工具存活可直接重试。
          failed: () => { /* zero local state to roll back */ },
          succeeded: () => { /* 工具保持存活，连续放点 */ },
        },
      });
      return EventHandled.Yes;
    }

    const sketchSystem = getSketchSystem();
    const sketch = sketchSystem?.activeSketch;
    if (!sketchSystem || !sketch) {
      this._notify(i18next.t('partStudio.sketch.point.toasts.sketchEmpty'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    const local = pickSketchPlaneLocal(ev, this._plane);
    if (!Number.isFinite(local.u) || !Number.isFinite(local.v)) {
      this._notify(i18next.t('partStudio.sketch.point.toasts.invalidPoint'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    this._seedNextId();
    const id = this._nextId;
    const point = { kind: 'point' as const, id, x: local.u, y: local.v };
    const weld = autoWeldConstraints([point], sketch.entities, sketch.constraints, { startConstraintId: id + 1 });
    const result = await sketchSystem.applyUpdate(
      [...sketch.entities, point],
      [...sketch.constraints, ...weld],
    );
    if (!result.ok) {
      this._notify(result.error ?? i18next.t('partStudio.sketch.point.toasts.updateFailed'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    this._nextId = Math.max(id + 1, ...weld.map((c) => c.id + 1));
    return EventHandled.Yes;
  }

  public override onDynamicFrame(ev: BeButtonEvent, context: DynamicsContext): void {
    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
    const local = pickSketchPlaneLocal(ev, this._plane);
    const arc = Arc3d.createXY(Point3d.create(local.u, local.v, 0), 0.8, AngleSweep.createStartSweepRadians(0, Math.PI * 2));
    arc.tryTransformInPlace(this._plane.localToWorld);
    builder.addArc(arc, false, false);
    context.addGraphic(builder.finish());
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    // Onshape live 2026-11-13：右键=画布菜单（首项「退出 <工具>」），不直接退出；Esc 仍退出。
    return EventHandled.Yes;
  }

  public override async onRestartTool(): Promise<void> {
    const tool = new SketchPointTool();
    if (!(await tool.run())) return this.exitTool();
  }

  private _seedNextId(): void {
    const sketch = getSketchSystem()?.activeSketch;
    let max = 0;
    if (sketch) {
      for (const e of sketch.entities) max = Math.max(max, e.id);
      for (const c of sketch.constraints) max = Math.max(max, c.id);
    }
    this._nextId = Math.max(this._nextId, max + 1);
  }

  private _outputPrompt(): void {
    const text = i18next.t('partStudio.sketch.point.prompts.place');
    this._hintText = text;
    IModelApp.notifications.outputPrompt(text);
    if (this._cursorView) publishSketchToolHint(this.toolId, text, this._cursorView);
  }

  private _notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}

let pointToolRegistered = false;
export function registerSketchPointTools(): void {
  if (pointToolRegistered) return;
  IModelApp.tools.register(SketchPointTool);
  pointToolRegistered = true;
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 SK Normal constraint tool（toolId `Sketch.Constraint.Normal`，
 * **默认不注册**；capability `sketchNormal` 保持 gated）。
 *
 * 交互（约束槽位：line + fitSpline）：
 * - 两次拾取：一条 line + 一条 fitSpline（顺序不限；同实体/同型第二击拒收）。
 * - 预览走 PrimitiveTool 标准 Dynamics 通道：高亮已拾取实体；两次拾取后若
 *   显式共享端点 + 精确端点切向(A1)成立，在端点画 tangent/line 方向的 ghost
 *   短线；判定失败时只高亮、不画假 ghost。
 * - 提交只经 v2 `applyV2Edit` → 单个 `createConstraint` normal（两个 entity
 *   binding，role=`target`，无 continuity）；持久 constraint 身份只来自
 *   idMap/设计读面。**绝不**回退 legacy `applyUpdate`/`updateSketch`。
 * - 失败 = 零写并清空本次拾取（工具保持存活）；右键/Esc 取消拾取零写。
 * - 写目标 pin：工具启动后活动草图切换 → fail-closed 零写并退出。
 *
 * 默认 off / 不注册：`registerSketchConstraintTools` 不注册本工具；只在
 * `VITE_SKETCH_V2_MODE≠off` 且 `VITE_SKETCH_V2_EDITOR=enforce`、活动 v2
 * 设计在场时可用（post-install fail-closed）。ribbon `Sketch.Constraint.Normal`
 * 仍走 gated 能力引导。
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
  ToolAssistance,
  ToolAssistanceImage,
  ToolAssistanceInputMethod,
} from '@itwin/core-frontend';
import type { GraphicBuilder, ToolAssistanceInstruction, ToolAssistanceSection } from '@itwin/core-frontend';
import { ColorDef, LinePixels } from '@itwin/core-common';
import {
  buildFitSplineA1,
  sampleFitSplineA1,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import i18next from 'i18next';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { pickSketchPlaneLocal } from './sketch-pick.js';
import { clearSketchToolFeedback, publishSketchToolFeedback } from './sketch-tool-feedback.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';
import { pickNormalTargetAt } from '../../internal/sketch-v2-normal.js';
import {
  acceptNormalPick,
  commitSketchNormalConstraint,
  normalStagePromptKey,
  resolveSketchNormalAvailability,
  resolveSketchNormalTarget,
  sketchNormalWriteTargetChanged,
  type NormalPick,
  type SketchNormalAvailability,
  type SketchNormalWriteSystem,
} from './sketch-normal-constraint-logic.js';

/** 拾取高亮色（与既有草图绘制工具同一过渡蓝）。 */
const PREVIEW_COLOR = ColorDef.from(0, 120, 215);
/** 关系 ghost 色（橙色；纯预览，不是 solved 状态）。 */
const GHOST_COLOR = ColorDef.from(214, 138, 36);
/** ghost 短线半长（草图局部 mm；纯显示，不参与几何）。 */
const GHOST_HALF = 2;

function isFiniteLocalPoint(point: SketchPoint2): boolean {
  return Number.isFinite(point.u) && Number.isFinite(point.v);
}

function normalize2(vector: { readonly x: number; readonly y: number }): SketchPoint2 | undefined {
  const length = Math.hypot(vector.x, vector.y);
  if (!Number.isFinite(length) || length <= 1e-12)
    return undefined;
  return { u: vector.x / length, v: vector.y / length };
}

export class SketchNormalConstraintTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Constraint.Normal';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-constraint-normal';

  /** 来自活动 v2 design 的严格平面坐标架（post-install 失败则工具退出）。 */
  protected _plane?: SketchPlaneFrame;
  /** 工具启动时的 store 草图元素 id（写目标 pin）。 */
  protected _pinnedSketchId?: string;
  /** 已拾取目标（最多 2：line + fitSpline，顺序不限）。 */
  protected _picks: NormalPick[] = [];
  /** 提交在途守卫。 */
  protected _committing = false;

  private _cursorView?: { x: number; y: number };
  private _feedbackSignature = '';

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    const availability = this._availability();
    if (!availability.ok) {
      this._notify(i18next.t(availability.messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }
    this._plane = availability.frame;
    this._pinnedSketchId = usePartStudioStore.getState().sketch.activeSketchId ?? undefined;
    this.initLocateElements(false, true);
    this.beginDynamics();
    this._outputStagePrompt();
    this._provideToolAssistance();
  }

  public override async onCleanup(): Promise<void> {
    if (this.isDynamicsStarted) this.endDynamics();
    clearSketchToolFeedback(SketchNormalConstraintTool.toolId);
    this._picks = [];
    this._committing = false;
    this._cursorView = undefined;
    await super.onCleanup();
  }

  /** 已拾取目标快照（测试/诊断只读）。 */
  public get pickedTargets(): readonly NormalPick[] {
    return this._picks;
  }

  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    if (!this._plane) return;
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishFeedback();
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (!this._plane) return EventHandled.Yes;
    if (this._writeTargetChanged()) {
      this._notify(i18next.t(sketchNormalWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return EventHandled.Yes;
    }
    const design = this._design();
    if (design === undefined) {
      this._notify(
        i18next.t('partStudio.sketch.constraint.toasts.normalDesignNotActive'),
        OutputMessagePriority.Error,
      );
      await this.exitTool();
      return EventHandled.Yes;
    }
    const local = pickSketchPlaneLocal(ev, this._plane);
    if (!isFiniteLocalPoint(local)) {
      this._notify(
        i18next.t('partStudio.sketch.constraint.toasts.normalPickRequired'),
        OutputMessagePriority.Error,
      );
      return EventHandled.Yes;
    }
    const target = pickNormalTargetAt(design, { x: local.u, y: local.v });
    if (target === undefined) {
      this._notify(
        i18next.t('partStudio.sketch.constraint.toasts.normalNoTarget'),
        OutputMessagePriority.Info,
      );
      return EventHandled.Yes;
    }
    const verdict = acceptNormalPick(this._picks, target);
    if (!verdict.ok) {
      // 拒收不消耗点击：拾取状态原样，继续等待下一次合法输入。
      this._notify(i18next.t(verdict.messageKey), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    this._picks.push(target);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };

    if (!verdict.complete) {
      this._publishFeedback();
      this._outputStagePrompt();
      this._provideToolAssistance();
      this._invalidateView();
      return EventHandled.No;
    }

    await this._commit();
    return EventHandled.No;
  }

  /**
   * 满槽提交：显式端点关系 + 精确端点切向 + 可用性全部通过后，恰好一次
   * `applyV2Edit`（单个 createConstraint normal）。失败零写并清空本次拾取；
   * 成功清空拾取、工具保持存活。
   */
  protected async _commit(): Promise<void> {
    if (this._committing) return;
    if (this._writeTargetChanged()) {
      this._notify(i18next.t(sketchNormalWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }
    this._committing = true;
    try {
      const result = await commitSketchNormalConstraint({
        system: this._system(),
        activeSketchId: this._pinnedSketchId ?? usePartStudioStore.getState().sketch.activeSketchId,
        picks: this._picks,
      });
      if (!result.ok) {
        this._notify(i18next.t(result.messageKey), OutputMessagePriority.Error);
        this._clearPicks();
        return;
      }
      if (!result.outcome.ok) {
        this._notify(result.outcome.error, OutputMessagePriority.Error);
        this._clearPicks();
        return;
      }
      this._clearPicks();
    } catch (error) {
      this._notify(
        error instanceof Error ? error.message : String(error),
        OutputMessagePriority.Error,
      );
      this._clearPicks();
    } finally {
      this._committing = false;
    }
  }

  /** 取消本次拾取：清空、零写；工具保持存活。 */
  protected _clearPicks(): void {
    this._picks = [];
    this._publishFeedback();
    this._outputStagePrompt();
    this._provideToolAssistance();
    this._invalidateView();
  }

  public override onDynamicFrame(ev: BeButtonEvent, context: DynamicsContext): void {
    if (!this._plane) return;
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishFeedback();
    const design = this._design();
    if (design === undefined || this._picks.length === 0) return;

    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
    for (const pick of this._picks)
      this._drawEntity(design, pick.entityId, builder);

    const linePick = this._picks.find((pick) => pick.kind === 'line');
    const fitSplinePick = this._picks.find((pick) => pick.kind === 'fitSpline');
    if (linePick !== undefined && fitSplinePick !== undefined) {
      const pair = resolveSketchNormalTarget(design, linePick.entityId, fitSplinePick.entityId);
      if (pair.ok) {
        const anchor = pair.pair.relation.anchor;
        const tangent = normalize2(pair.pair.tangent.tangent);
        const lineDirection = normalize2(pair.pair.relation.lineDirection);
        if (tangent !== undefined && lineDirection !== undefined) {
          builder.addLineString([
            this._plane.toWorld({ u: anchor.x - tangent.u * GHOST_HALF, v: anchor.y - tangent.v * GHOST_HALF }),
            this._plane.toWorld({ u: anchor.x + tangent.u * GHOST_HALF, v: anchor.y + tangent.v * GHOST_HALF }),
          ]);
          builder.addLineString([
            this._plane.toWorld({
              u: anchor.x - lineDirection.u * GHOST_HALF,
              v: anchor.y - lineDirection.v * GHOST_HALF,
            }),
            this._plane.toWorld({
              u: anchor.x + lineDirection.u * GHOST_HALF,
              v: anchor.y + lineDirection.v * GHOST_HALF,
            }),
          ]);
        }
      }
    }
    context.addGraphic(builder.finish());
  }

  /** 拾取实体高亮（line 两端点 / fitSpline A1 采样；A1 拒绝时画拟合点折线）。 */
  private _drawEntity(design: SketchDesignV2Read, entityId: string, builder: GraphicBuilder): void {
    if (!this._plane) return;
    const entity = design.definition.entities.find((candidate) => candidate.id === entityId);
    if (entity === undefined) return;
    if (entity.kind === 'line') {
      const { start, end } = entity.geometry;
      if (!Number.isFinite(start.x) || !Number.isFinite(start.y) || !Number.isFinite(end.x) || !Number.isFinite(end.y))
        return;
      builder.addLineString([
        this._plane.toWorld({ u: start.x, v: start.y }),
        this._plane.toWorld({ u: end.x, v: end.y }),
      ]);
      return;
    }
    if (entity.kind === 'fitSpline') {
      const built = buildFitSplineA1(entity.geometry);
      if (built.ok) {
        const sampled = sampleFitSplineA1(built.value);
        if (sampled.ok) {
          builder.addLineString(sampled.value.points.map(
            (point) => this._plane!.toWorld({ u: point.x, v: point.y }),
          ));
          return;
        }
      }
      const points = entity.geometry.points;
      if (Array.isArray(points) && points.length >= 2 && points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) {
        builder.addLineString(points.map((point) => this._plane!.toWorld({ u: point.x, v: point.y })));
      }
    }
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    if (this._picks.length > 0) {
      // 取消本次拾取，工具保持存活（退出工具用右键菜单「退出 法向」或 Esc）。
      this._clearPicks();
      return EventHandled.Yes;
    }
    // 无拾取：右键交给画布菜单；Esc 仍由工具框架退出。
    return EventHandled.Yes;
  }

  public override async onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<EventHandled> {
    if (!wentDown || ev.ctrlKey || ev.metaKey || ev.altKey) return EventHandled.No;
    if (ev.key === 'Escape') {
      if (this._picks.length > 0) {
        this._clearPicks();
        return EventHandled.Yes;
      }
      return EventHandled.No;
    }
    return EventHandled.No;
  }

  public override async onRestartTool(): Promise<void> {
    const tool = new SketchNormalConstraintTool();
    if (!(await tool.run())) return this.exitTool();
  }

  private _system(): SketchNormalWriteSystem | undefined {
    return getSketchSystem();
  }

  private _design(): SketchDesignV2Read | undefined {
    return this._system()?.v2Design?.design;
  }

  private _availability(): SketchNormalAvailability {
    const system = this._system();
    const availability = resolveSketchNormalAvailability(
      system,
      usePartStudioStore.getState().sketch.activeSketchId,
    );
    if (availability.ok && this._writeTargetChanged())
      return sketchNormalWriteTargetChanged();
    return availability;
  }

  /** 启动后 store 活动草图被切换（pin 存在且不再匹配）。 */
  private _writeTargetChanged(): boolean {
    if (this._pinnedSketchId === undefined)
      return false;
    return usePartStudioStore.getState().sketch.activeSketchId !== this._pinnedSketchId;
  }

  private _stageHint(): string {
    return i18next.t(normalStagePromptKey(this._picks));
  }

  private _publishFeedback(): void {
    const hint = this._stageHint();
    const cursorX = this._cursorView ? Math.round(this._cursorView.x) : -1;
    const cursorY = this._cursorView ? Math.round(this._cursorView.y) : -1;
    const signature = `${hint}|${this._picks.length}|${cursorX},${cursorY}`;
    if (signature === this._feedbackSignature) return;
    this._feedbackSignature = signature;
    publishSketchToolFeedback({
      toolId: SketchNormalConstraintTool.toolId,
      ...(hint ? { hint } : {}),
      measures: [],
      ...(this._cursorView ? { cursor: this._cursorView } : {}),
    });
  }

  private _provideToolAssistance(): void {
    const hint = this._stageHint();
    if (!hint) return;
    const cancel = i18next.t('partStudio.sketch.create.cancelPrompt');
    const instructions: ToolAssistanceInstruction[] = [
      ToolAssistance.createInstruction(ToolAssistanceImage.LeftClick, hint, false, ToolAssistanceInputMethod.Mouse),
      ToolAssistance.createInstruction(ToolAssistanceImage.RightClick, cancel, false, ToolAssistanceInputMethod.Mouse),
    ];
    const sections: ToolAssistanceSection[] = [
      ToolAssistance.createSection(instructions, ToolAssistance.inputsLabel),
    ];
    IModelApp.notifications.setToolAssistance(ToolAssistance.createInstructions(
      ToolAssistance.createInstruction(this.iconSpec, hint), sections,
    ));
  }

  private _invalidateView(): void {
    IModelApp.viewManager?.selectedView?.invalidateScene();
  }

  private _outputStagePrompt(): void {
    IModelApp.notifications.outputPrompt(this._stageHint());
  }

  private _notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}

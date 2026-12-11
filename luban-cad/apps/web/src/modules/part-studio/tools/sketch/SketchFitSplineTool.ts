/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 SK fitSpline creation tool（toolId `Sketch.FitSpline`，**默认不注册**）。
 *
 * 交互（Onshape sketch Spline live docs：多点样条、双击结束；右键 Confirm
 * spline 结束于当前光标点之前）：
 * - 单击逐个放置拟合点；**双击**结束并提交（双击事件本身不再追加点——双击的
 *   第一击已经落点，避免相邻重复点）；**右键**结束并提交当前已放拟合点。
 * - 不足 2 点、相邻重复、非有限点、closed/单侧导数（本工具不产出）、A1
 *   拒绝/奇异一律 fail-closed 零写。
 * - 预览走 PrimitiveTool 标准 Dynamics 通道：候选拟合点 = 已放点 + 光标；
 *   曲线只复用 shared A1 `buildFitSplineA1` + `sampleFitSplineA1`。A1 拒绝
 *   时只画拟合点引导折线，绝不画近似/chord 假曲线。
 * - 取点复用统一 `pickSketchPlaneLocal`（AccuSnap 热捕捉 → 光标射线∩草图平面
 *   → 回退），坐标架来自活动 v2 设计的 `plane.resolvedFrame`（严格校验）。
 * - 提交只经 v2 `applyV2Edit` → 单个 `createEntity` fitSpline 批次（open、
 *   natural：不带端点导数）；持久 entity/vertex 与 idMap 只来自服务端。
 *   **绝不**回退 legacy `applyUpdate`/`updateSketch`。
 * - 取消（Esc/右键在未满 2 点时）只清本地锚点，零写；工具保持存活。
 *
 * 默认 off / 不注册：`registerSketchTools` 不注册本工具；只在
 * `VITE_SKETCH_V2_MODE≠off` 且 `VITE_SKETCH_V2_EDITOR=enforce`、活动 v2
 * 设计在场时可用（post-install fail-closed）。ribbon 无该 toolId 入口；
 * capability 未登记/未翻转（K10 仍 gated）。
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
import i18next from 'i18next';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { pickSketchPlaneLocal } from './sketch-pick.js';
import { clearSketchToolFeedback, publishSketchToolFeedback } from './sketch-tool-feedback.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';
import {
  FIT_SPLINE_MAX_POINTS,
  commitSketchFitSpline,
  resolveSketchFitSplineAvailability,
  sampleFitSplinePreview,
  sketchFitSplineWriteTargetChanged,
  type SketchFitSplineAvailability,
  type SketchFitSplineWriteSystem,
} from './sketch-fit-spline-logic.js';

/** 预览线色（与既有草图绘制工具同一过渡蓝）。 */
const PREVIEW_COLOR = ColorDef.from(0, 120, 215);
/** 拟合点标记色（与 v1 绘制工具构造层同口径）。 */
const GUIDE_COLOR = ColorDef.black;
/** 拟合点十字标记臂长（草图局部 mm；纯显示，不参与几何）。 */
const MARKER_HALF = 0.6;

/** 阶段提示 i18n 键（0/1/2+ 拟合点）。 */
export function fitSplineStagePromptKey(anchorCount: number): string {
  if (anchorCount <= 0)
    return 'partStudio.sketch.create.fitSpline.firstPrompt';
  if (anchorCount === 1)
    return 'partStudio.sketch.create.fitSpline.secondPrompt';
  return 'partStudio.sketch.create.fitSpline.nextPrompt';
}

function isFiniteLocalPoint(point: SketchPoint2): boolean {
  return Number.isFinite(point.u) && Number.isFinite(point.v);
}

function sameLocalPoint(left: SketchPoint2 | undefined, right: SketchPoint2): boolean {
  return left !== undefined && left.u === right.u && left.v === right.v;
}

export class SketchFitSplineTool extends PrimitiveTool {
  public static override toolId = 'Sketch.FitSpline';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-spline';

  /** 来自活动 v2 design 的严格平面坐标架（post-install 失败则工具退出）。 */
  protected _plane?: SketchPlaneFrame;
  /**
   * 工具启动时的 store 草图元素 id（写目标 pin）。提交必须用该身份寻址；
   * 若活动草图已切换，fail-closed 零写并退出。
   */
  protected _pinnedSketchId?: string;
  /** 已落拟合点（局部 (u,v)，点击顺序）。 */
  protected _anchors: SketchPoint2[] = [];
  /** 提交在途守卫（双击/右键重入）。 */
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
    // 不激活 AccuDraw 罗盘；仍开启 AccuSnap 吸附（取点走统一 pick）。
    this.initLocateElements(false, true);
    this.beginDynamics();
    this._outputStagePrompt();
    this._provideToolAssistance();
  }

  public override async onCleanup(): Promise<void> {
    if (this.isDynamicsStarted) this.endDynamics();
    clearSketchToolFeedback(SketchFitSplineTool.toolId);
    this._anchors = [];
    this._committing = false;
    this._cursorView = undefined;
    await super.onCleanup();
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
      this._notify(i18next.t(sketchFitSplineWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return EventHandled.Yes;
    }
    // Onshape：双击结束（双击的第一击已落点；双击事件本身不再追加）。
    if (ev.isDoubleClick) {
      if (this._anchors.length >= 2) {
        await this._finish();
      } else if (this._anchors.length > 0) {
        this._notify(
          i18next.t('partStudio.sketch.create.toasts.fitSplineTooFewPoints'),
          OutputMessagePriority.Error,
        );
        this._cancelDraft();
      }
      return EventHandled.No;
    }
    const local = pickSketchPlaneLocal(ev, this._plane);
    if (!isFiniteLocalPoint(local)) {
      this._notify(
        i18next.t('partStudio.sketch.create.toasts.fitSplineInvalidPoint'),
        OutputMessagePriority.Error,
      );
      return EventHandled.Yes;
    }
    if (sameLocalPoint(this._anchors[this._anchors.length - 1], local)) {
      this._notify(
        i18next.t('partStudio.sketch.create.toasts.fitSplineDuplicatePoints'),
        OutputMessagePriority.Error,
      );
      return EventHandled.Yes;
    }
    if (this._anchors.length >= FIT_SPLINE_MAX_POINTS) {
      this._notify(
        i18next.t('partStudio.sketch.create.toasts.fitSplineTooManyPoints'),
        OutputMessagePriority.Error,
      );
      return EventHandled.Yes;
    }
    this._anchors.push(local);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishFeedback();
    this._outputStagePrompt();
    this._provideToolAssistance();
    this._invalidateView();
    return EventHandled.No;
  }

  /** 锚点快照（测试/诊断只读）。 */
  public get anchorPoints(): readonly SketchPoint2[] {
    return this._anchors;
  }

  /**
   * 结束并提交当前拟合点：本地校验（>=2、A1、finite/重复）失败零写；
   * 合法时恰好一次 `applyV2Edit`（单个 createEntity fitSpline）。成功后清
   * 锚点回到绘制状态（工具保持存活，可连续创建）。
   */
  protected async _finish(): Promise<void> {
    if (this._committing) return;
    if (this._anchors.length < 2) {
      this._notify(
        i18next.t('partStudio.sketch.create.toasts.fitSplineTooFewPoints'),
        OutputMessagePriority.Error,
      );
      this._cancelDraft();
      return;
    }
    if (this._writeTargetChanged()) {
      this._notify(i18next.t(sketchFitSplineWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }

    this._committing = true;
    try {
      const result = await commitSketchFitSpline({
        system: this._system(),
        activeSketchId: this._pinnedSketchId ?? usePartStudioStore.getState().sketch.activeSketchId,
        draft: { points: this._anchors },
        entityClass: usePartStudioStore.getState().sketch.constructionMode ? 'construction' : 'normal',
      });
      if (!result.ok) {
        this._notify(i18next.t(result.messageKey), OutputMessagePriority.Error);
        this._cancelDraft();
        return;
      }
      if (!result.outcome.ok) {
        this._notify(result.outcome.error, OutputMessagePriority.Error);
        this._cancelDraft();
        return;
      }
      this._anchors = [];
      this._publishFeedback();
      this._outputStagePrompt();
      this._provideToolAssistance();
      this._invalidateView();
    } catch (error) {
      this._notify(
        error instanceof Error ? error.message : String(error),
        OutputMessagePriority.Error,
      );
      this._cancelDraft();
    } finally {
      this._committing = false;
    }
  }

  /** 取消当前候选：清锚点、零写；右键/Esc/双击（不足 2 点）共用。 */
  protected _cancelDraft(): void {
    this._anchors = [];
    this._publishFeedback();
    this._outputStagePrompt();
    this._provideToolAssistance();
    this._invalidateView();
  }

  public override onDynamicFrame(ev: BeButtonEvent, context: DynamicsContext): void {
    if (!this._plane) return;
    const cursor = pickSketchPlaneLocal(ev, this._plane);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishFeedback();

    const previewPoints = this._previewPoints(cursor);
    if (previewPoints.length === 0) return;

    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
    const sampled = previewPoints.length >= 2 ? sampleFitSplinePreview(previewPoints) : undefined;
    if (sampled !== undefined) {
      // 唯一曲线事实：shared A1 采样（open/natural/clamped）。
      builder.addLineString(sampled.map((point) => this._plane!.toWorld(point)));
    } else if (previewPoints.length >= 2) {
      // A1 拒绝（例如光标与上一点重复/非法）：只画拟合点引导折线，
      // 绝不冒充 curve。
      builder.addLineString(previewPoints.map((point) => this._plane!.toWorld(point)));
    }
    context.addGraphic(builder.finish());

    const markers = context.createGraphic({ type: GraphicType.WorldOverlay });
    markers.setSymbology(GUIDE_COLOR, GUIDE_COLOR, 1, LinePixels.Solid);
    this._drawAnchors(markers);
    context.addGraphic(markers.finish());
  }

  /** 候选拟合点：已放点 + 光标（有限且不与最后一点重复才追加）。 */
  private _previewPoints(cursor: SketchPoint2): readonly SketchPoint2[] {
    const points = [...this._anchors];
    if (!isFiniteLocalPoint(cursor)) return points;
    if (!sameLocalPoint(points[points.length - 1], cursor)) points.push(cursor);
    return points;
  }

  /** 拟合点十字标记（纯显示；不参与提交几何）。 */
  private _drawAnchors(builder: GraphicBuilder): void {
    if (!this._plane) return;
    for (const anchor of this._anchors) {
      const left = this._plane.toWorld({ u: anchor.u - MARKER_HALF, v: anchor.v });
      const right = this._plane.toWorld({ u: anchor.u + MARKER_HALF, v: anchor.v });
      const bottom = this._plane.toWorld({ u: anchor.u, v: anchor.v - MARKER_HALF });
      const top = this._plane.toWorld({ u: anchor.u, v: anchor.v + MARKER_HALF });
      builder.addLineString([left, right]);
      builder.addLineString([bottom, top]);
    }
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    if (this._anchors.length >= 2) {
      // 右键 Confirm spline：结束于当前已放拟合点（光标点不追加），一次提交。
      await this._finish();
      return EventHandled.Yes;
    }
    if (this._anchors.length > 0) {
      // 不足 2 点：右键取消当前候选（零写，工具保持存活）。
      this._cancelDraft();
      return EventHandled.Yes;
    }
    // 无锚点：交给画布菜单（首项「退出 样条」）；Esc 仍由工具框架退出。
    return EventHandled.Yes;
  }

  public override async onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<EventHandled> {
    if (!wentDown || ev.ctrlKey || ev.metaKey || ev.altKey) return EventHandled.No;
    if (ev.key === 'Escape') {
      if (this._anchors.length > 0) {
        this._cancelDraft();
        return EventHandled.Yes;
      }
      return EventHandled.No;
    }
    return EventHandled.No;
  }

  public override async onRestartTool(): Promise<void> {
    const tool = new SketchFitSplineTool();
    if (!(await tool.run())) return this.exitTool();
  }

  private _system(): SketchFitSplineWriteSystem | undefined {
    return getSketchSystem();
  }

  private _availability(): SketchFitSplineAvailability {
    const system = this._system();
    const availability = resolveSketchFitSplineAvailability(
      system,
      usePartStudioStore.getState().sketch.activeSketchId,
    );
    if (availability.ok && this._writeTargetChanged())
      return sketchFitSplineWriteTargetChanged();
    return availability;
  }

  /** 启动后 store 活动草图被切换（pin 存在且不再匹配）。 */
  private _writeTargetChanged(): boolean {
    if (this._pinnedSketchId === undefined)
      return false;
    return usePartStudioStore.getState().sketch.activeSketchId !== this._pinnedSketchId;
  }

  private _stageHint(): string {
    return i18next.t(fitSplineStagePromptKey(this._anchors.length));
  }

  private _publishFeedback(): void {
    const hint = this._stageHint();
    const cursorX = this._cursorView ? Math.round(this._cursorView.x) : -1;
    const cursorY = this._cursorView ? Math.round(this._cursorView.y) : -1;
    const signature = `${hint}|${this._anchors.length}|${cursorX},${cursorY}`;
    if (signature === this._feedbackSignature) return;
    this._feedbackSignature = signature;
    publishSketchToolFeedback({
      toolId: SketchFitSplineTool.toolId,
      ...(hint ? { hint } : {}),
      measures: [{ labelKey: 'partStudio.sketch.live.fitPoints', value: String(this._anchors.length) }],
      ...(this._cursorView ? { cursor: this._cursorView } : {}),
    });
  }

  private _provideToolAssistance(): void {
    const hint = this._stageHint();
    if (!hint) return;
    const rightClick = this._anchors.length >= 2
      ? i18next.t('partStudio.sketch.create.fitSpline.finishInstruction')
      : i18next.t('partStudio.sketch.create.cancelPrompt');
    const instructions: ToolAssistanceInstruction[] = [
      ToolAssistance.createInstruction(ToolAssistanceImage.LeftClick, hint, false, ToolAssistanceInputMethod.Mouse),
      ToolAssistance.createInstruction(
        ToolAssistanceImage.RightClick,
        rightClick,
        false,
        ToolAssistanceInputMethod.Mouse,
      ),
    ];
    const sections: ToolAssistanceSection[] = [
      ToolAssistance.createSection(instructions, ToolAssistance.inputsLabel),
    ];
    IModelApp.notifications.setToolAssistance(ToolAssistance.createInstructions(
      ToolAssistance.createInstruction(this.iconSpec, hint), sections,
    ));
  }

  /** 拟合点变更后强制重绘 Dynamics 预览（光标可能静止）。 */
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

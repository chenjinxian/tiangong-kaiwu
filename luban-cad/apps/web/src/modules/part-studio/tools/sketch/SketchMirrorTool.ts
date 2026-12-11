/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 草图镜像工具（Onshape Sketch Mirror 首切片，toolId `Sketch.Mirror`）。
 *
 * 证据：Onshape Help「Sketch Mirror」（cad.onshape.com/help/Content/Sketch/
 * sketch_mirror.htm）——可选两种流程；本切片实现「先点 Mirror，再选镜像线，
 * 之后逐个点实体即时镜像，Esc/右键退出」的流程（免预选多选状态；预选流程后续
 * 可用同一 draft 逻辑补齐）。镜像线只接草图直线；实体接 line/point/circle/arc
 * （circle 为圆心对称 + 等半径；arc 为圆心/起/终点反射 + mirror 三对点；
 * spline 控制点对称语义未冻结，诚实 toast）。
 *
 * 交互两相：axis（选镜像线）→ entities（点实体即时提交）。每次提交走
 * `applyUpdate` 乐观整体覆写，拒收只回滚本次 id/草稿；工具继续存活。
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
import { AngleSweep, Arc3d, BezierCurve3d, Point3d } from '@itwin/core-geometry';
import { ColorDef, LinePixels } from '@itwin/core-common';
import i18next from 'i18next';
import type { SketchEntityDto } from '@luban-cad/shared';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { isSketchV2Selection } from '../../internal/sketch-v2-selection.js';
import { pickHitLocal, resolveSketchPlaneFrame } from './SketchAddConstraintTool.js';
import type { SketchPlaneFrame } from './sketch-plane.js';
import {
  buildMirrorDraft,
  resolveNearestMirrorSeedId,
  type MirrorError,
} from './sketch-mirror-logic.js';
import { clearSketchToolFeedback, publishSketchToolHint } from './sketch-tool-feedback.js';
import { buildSketchV2DisplayModel } from '../../internal/sketch-v2-display.js';
import { sketchV2EditToolIssueToast } from '../../internal/sketch-v2-edit-tools.js';
import {
  commitSketchV2MirrorRelation,
  commitSketchV2MirrorRelationUpdate,
  isSketchMirrorAxisEntity,
  isSketchMirrorSeedEntity,
  planSketchV2MirrorRelation,
  planSketchV2MirrorRelationUpdate,
  resolveSketchMirrorRelationDispatch,
  resolveSketchV2MirrorEditRelation,
  resolveSketchV2RelationsMode,
  sketchMirrorRelationIdFromOutcome,
  type SketchMirrorRelationPlan,
} from './sketch-mirror-relation-v2-logic.js';
import {
  pickSketchV2Entity,
  readSketchV2ToolRuntime,
  revalidateSketchV2ToolPin,
  type SketchV2ToolPin,
  type SketchV2ToolRuntime,
} from './sketch-v2-edit-tool-support.js';

const PREVIEW_COLOR = ColorDef.from(0, 120, 215);
const AXIS_COLOR = ColorDef.from(230, 140, 0);

/** 有序 ID 集比较（seed 集不可变；顺序即设计定义序）。 */
function sameIdSequence(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

export class SketchMirrorTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Mirror';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-mirror';

  private _phase: 'axis' | 'entities' = 'axis';
  private _axis?: SketchEntityDto;
  private _plane!: SketchPlaneFrame;
  private _nextId = 1;
  private _cursorView?: { x: number; y: number };
  private _hintText?: string;
  private readonly _mirrored = new Set<number>();

  // P1-A v2 Mirror relation（default off；VITE_SKETCH_V2_RELATIONS=enforce +
  // 既有 v2 编辑器写门 + 活动 v2 设计时才进入；否则上面的 v1 状态逐字不变）。
  private _v2Pin?: SketchV2ToolPin;
  private _v2Phase: 'axis' | 'seeds' = 'axis';
  private _v2AxisEntityId?: string;
  private readonly _v2Seeds = new Set<string>();
  /** 预览只消费共享展开/投影（创建与编辑计划同形子集）。 */
  private _v2PreviewPlan?: Pick<
    SketchMirrorRelationPlan,
    'expansion' | 'previewDesign' | 'previewEntityIds'
  >;
  // P1-A `Edit mirror`（default off）：仅换轴编辑会话。seeds 固定为持久账本；
  // 会话来自 store 一次性 handoff（非全局可变工具参数），安装时消费。
  private _v2EditRelationId?: string;
  private _v2EditSessionId?: number;
  private _v2EditSeedEntityIds: string[] = [];

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    // P1-A v2 Mirror relation（default off）：relation 开关 enforce 时再看既有
    // v2 工具运行时（editor enforce + v2 mode≠off + 活动 v2 设计 pin）。
    // legacy（开关 off/非 v2 面）→ 下面的 v1 代码逐字不变；blocked → 零写 +
    // 稳定错误 + 退出，绝不回退 v1。
    const pendingEdit = usePartStudioStore.getState().sketch.mirrorEdit;
    if (resolveSketchV2RelationsMode().mode === 'enforce') {
      const runtime = readSketchV2ToolRuntime();
      const dispatch = resolveSketchMirrorRelationDispatch('enforce', runtime.mode);
      if (dispatch === 'blocked' && runtime.mode === 'blocked') {
        // 被阻止的启动不能把 handoff 留给后续工具（零写清会话）。
        usePartStudioStore.getState().clearSketchMirrorEdit();
        this._notify(sketchV2EditToolIssueToast(runtime.issue), OutputMessagePriority.Error);
        await this.exitTool();
        return;
      }
      if (dispatch === 'v2' && runtime.mode === 'v2') {
        this._v2Pin = {
          activeSketchId: runtime.activeSketchId,
          designSketchId: runtime.designSketchId,
          frame: runtime.frame,
        };
        this._v2Phase = 'axis';
        this._v2AxisEntityId = undefined;
        this._v2Seeds.clear();
        this._v2PreviewPlan = undefined;
        // Primary path：`Edit mirror` handoff → 仅换轴编辑态（消费即清零）。
        const consumed = usePartStudioStore.getState().consumeSketchMirrorEdit();
        if (consumed !== undefined) {
          await this._beginV2MirrorEdit(runtime, consumed.relationId, consumed.sessionId);
          return;
        }
        this.initLocateElements(false, true);
        this.beginDynamics();
        this._outputPromptV2('pickAxis');
        return;
      }
    }
    if (pendingEdit !== undefined) {
      // Defensive：handoff 在 relations/editor 门不可用时不得静默回退创建/
      // v1（零写，稳定码）。正常路径不会到达（host 只在 v2 门内写会话）。
      usePartStudioStore.getState().clearSketchMirrorEdit();
      this._notifyV2Failure(
        'web-sketch-v2-relations/system-unavailable',
        'mirror relation edit requires the v2 editor and relations gates; nothing was written',
        'sketch.activeSketchId',
      );
      await this.exitTool();
      return;
    }
    this._plane = resolveSketchPlaneFrame();
    this.initLocateElements(false, true);
    this._seedNextId();
    this.beginDynamics();
    this._outputPrompt('pickAxis');
  }

  public override async onCleanup(): Promise<void> {
    if (this.isDynamicsStarted) this.endDynamics();
    clearSketchToolFeedback(this.toolId);
    this._axis = undefined;
    this._v2Pin = undefined;
    this._v2AxisEntityId = undefined;
    this._v2Seeds.clear();
    this._v2PreviewPlan = undefined;
    // 只清本工具消费过的 handoff（sessionId 匹配）；前任 cleanup 不误清后继
    // 工具刚写入的会话。正常提交/取消时会话已在消费时清零，本调用为 no-op。
    if (this._v2EditSessionId !== undefined) {
      usePartStudioStore.getState().clearSketchMirrorEdit(this._v2EditSessionId);
    }
    this._v2EditRelationId = undefined;
    this._v2EditSessionId = undefined;
    this._v2EditSeedEntityIds = [];
    await super.onCleanup();
  }

  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    if (this._v2Pin !== undefined) this._updateV2Preview(ev);
    if (this._hintText)
      publishSketchToolHint(this.toolId, this._hintText, this._cursorView);
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (this._v2Pin !== undefined) return this._onV2DataButtonDown(ev);
    const sketchSystem = getSketchSystem();
    const sketch = sketchSystem?.activeSketch;
    if (!sketchSystem || !sketch || sketch.entities.length === 0) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.sketchEmpty'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    const hit = pickHitLocal(ev, this._plane);
    const pickedId = resolveNearestMirrorSeedId(sketch.entities, hit);
    if (pickedId === undefined) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.nothingPicked'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const picked = sketch.entities.find((e) => e.id === pickedId);

    if (this._phase === 'axis') {
      if (!picked || picked.kind !== 'line') {
        this._notify(i18next.t('partStudio.sketch.mirror.toasts.axisMustBeLine'), OutputMessagePriority.Info);
        return EventHandled.Yes;
      }
      this._axis = picked;
      this._phase = 'entities';
      this._outputPrompt('pickEntities');
      return EventHandled.Yes;
    }

    if (!picked || !this._axis) return EventHandled.Yes;
    if (this._mirrored.has(picked.id)) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.alreadyMirrored'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    this._seedNextId();
    const idBase = this._nextId;
    const built = buildMirrorDraft({
      source: picked,
      axis: this._axis,
      entities: sketch.entities,
      startId: idBase,
    });
    if (!built.ok) {
      this._notify(i18next.t(this._errorToastKey(built.error)), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const result = await sketchSystem.applyUpdate(
      [...sketch.entities, ...built.draft.entities],
      [...sketch.constraints, ...built.draft.constraints],
    );
    if (!result.ok) {
      this._nextId = idBase;
      this._notify(result.error ?? i18next.t('partStudio.sketch.mirror.toasts.updateFailed'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    this._nextId = built.draft.nextId;
    this._mirrored.add(picked.id);
    this._notify(i18next.t('partStudio.sketch.mirror.toasts.mirrored'), OutputMessagePriority.Info);
    return EventHandled.Yes;
  }

  public override onDynamicFrame(ev: BeButtonEvent, context: DynamicsContext): void {
    if (this._v2Pin !== undefined) {
      this._drawV2RelationPreview(context);
      return;
    }
    const sketch = getSketchSystem()?.activeSketch;
    const axis = this._axis;
    if (!sketch || !axis || axis.kind !== 'line') return;
    const hit = pickHitLocal(ev, this._plane);
    const pickedId = resolveNearestMirrorSeedId(sketch.entities, hit);
    const source = pickedId === undefined ? undefined : sketch.entities.find((e) => e.id === pickedId);
    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(AXIS_COLOR, AXIS_COLOR, 2, LinePixels.Solid);
    const axisP1 = this._resolvePoint(axis.p1, sketch.entities);
    const axisP2 = this._resolvePoint(axis.p2, sketch.entities);
    if (axisP1 && axisP2)
      builder.addLineString([this._plane.toWorld(axisP1), this._plane.toWorld(axisP2)]);
    if (source && source.id !== axis.id && !this._mirrored.has(source.id)) {
      const built = buildMirrorDraft({
        source,
        axis,
        entities: sketch.entities,
        startId: this._nextId,
      });
      if (built.ok) {
        builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
        for (const e of built.draft.entities) {
          if (e.kind === 'line') {
            const p1 = this._resolvePoint(e.p1, sketch.entities);
            const p2 = this._resolvePoint(e.p2, sketch.entities);
            if (p1 && p2) builder.addLineString([this._plane.toWorld(p1), this._plane.toWorld(p2)]);
          } else if (e.kind === 'circle') {
            const center = this._resolvePoint(e.center, sketch.entities);
            if (center && e.radius !== undefined)
              builder.addArc(this._pointMarker(center.u, center.v, e.radius), false, false);
          } else if (e.kind === 'spline') {
            const controls = e.controlPoints.map((pt) => Point3d.create(pt.x, pt.y, 0));
            const sampled: Point3d[] = [];
            if (controls.length === 4) {
              const curve = BezierCurve3d.create(controls);
              if (curve) {
                for (let i = 0; i <= 32; i++) sampled.push(curve.fractionToPoint(i / 32));
              }
            }
            const pts = sampled.length > 0 ? sampled : controls;
            builder.addLineString(pts.map((pt) => this._plane.toWorld({ u: pt.x, v: pt.y })));
          } else if (e.kind === 'arc') {
            const center = this._resolvePoint(e.center, sketch.entities);
            if (center && e.radius !== undefined && e.startAngle !== undefined && e.sweepAngle !== undefined) {
              const preview = Arc3d.createXY(
                Point3d.create(center.u, center.v, 0), e.radius,
                AngleSweep.createStartSweepRadians(e.startAngle, e.sweepAngle),
              );
              preview.tryTransformInPlace(this._plane.localToWorld);
              builder.addArc(preview, false, false);
            }
          } else if (e.kind === 'point' && e.x !== undefined && e.y !== undefined) {
            builder.addArc(this._pointMarker(e.x, e.y, 0.6), false, false);
          }
        }
      }
    }
    context.addGraphic(builder.finish());
  }

  public override async onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<EventHandled> {
    if (!wentDown) return EventHandled.No;
    if (this._v2Pin !== undefined && this._v2EditRelationId !== undefined) {
      // 编辑态：Enter = 一次 updateRelation；Esc = 取消退出（零写）。
      if (ev.key === 'Enter') {
        ev.preventDefault();
        await this._commitV2EditRelation();
        return EventHandled.Yes;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        await this._cancelV2Edit();
        return EventHandled.Yes;
      }
      return EventHandled.No;
    }
    if (this._v2Pin !== undefined && ev.key === 'Enter') {
      ev.preventDefault();
      await this._commitV2Relation();
      return EventHandled.Yes;
    }
    return EventHandled.No;
  }

  /**
   * v2 relation 两相交互：axis（选同草图 line）→ seeds（点实体累积）→ Enter
   * 一次 `createRelation` 批次。每次点击只更新本地选择/预览，零 RPC。
   * `Edit mirror` 会话走 `_onV2EditDataButtonDown`（仅轴可编辑，seed 固定）。
   */
  private async _onV2DataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (this._v2EditRelationId !== undefined) return this._onV2EditDataButtonDown(ev);
    const pin = this._v2Pin;
    if (pin === undefined) return EventHandled.Yes;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._notify(sketchV2EditToolIssueToast(runtime.issue), OutputMessagePriority.Error);
      await this._abandonV2();
      return EventHandled.Yes;
    }
    const pick = pickSketchV2Entity(runtime.design, ev);
    if (pick === null) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.nothingPicked'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const entity = runtime.design.definition.entities.find(
      (candidate) => String(candidate.id) === pick.entityId,
    );
    if (entity === undefined) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.relationUnsupported'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    if (this._v2Phase === 'axis') {
      if (!isSketchMirrorAxisEntity(entity)) {
        this._notify(i18next.t('partStudio.sketch.mirror.toasts.axisMustBeLine'), OutputMessagePriority.Info);
        return EventHandled.Yes;
      }
      this._v2AxisEntityId = pick.entityId;
      this._v2Phase = 'seeds';
      this._v2PreviewPlan = undefined;
      this._outputPromptV2('pickEntities');
      return EventHandled.Yes;
    }
    if (pick.entityId === this._v2AxisEntityId) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.axisSourceSame'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    if (!isSketchMirrorSeedEntity(entity)) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.relationUnsupported'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    if (this._v2Seeds.has(pick.entityId)) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.alreadyMirrored'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    this._v2Seeds.add(pick.entityId);
    this._updateV2Preview(ev);
    return EventHandled.Yes;
  }

  /** v2 预览：shared expansion 纯投影（零写/零 RPC）；失败只清预览，不弹窗。 */
  private _updateV2Preview(ev: BeButtonEvent): void {
    // 编辑态预览只由轴 pick 驱动（seeds 固定）；悬停不改变计划。
    if (this._v2EditRelationId !== undefined) return;
    const pin = this._v2Pin;
    const axisEntityId = this._v2AxisEntityId;
    if (pin === undefined || this._v2Phase !== 'seeds' || axisEntityId === undefined) {
      this._v2PreviewPlan = undefined;
      return;
    }
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._v2PreviewPlan = undefined;
      return;
    }
    const design = runtime.design;
    const pending = [...this._v2Seeds];
    let candidate = pending;
    const hoveredId = pickSketchV2Entity(design, ev)?.entityId;
    if (hoveredId !== undefined && hoveredId !== axisEntityId && !pending.includes(hoveredId)) {
      const hovered = design.definition.entities.find(
        (entity) => String(entity.id) === hoveredId,
      );
      if (hovered !== undefined && isSketchMirrorSeedEntity(hovered))
        candidate = [...pending, hoveredId];
    }
    if (candidate.length === 0) {
      this._v2PreviewPlan = undefined;
      return;
    }
    const planned = planSketchV2MirrorRelation(design, {
      seedEntityIds: candidate,
      mirrorLineEntityId: axisEntityId,
    });
    if (planned.ok) {
      this._v2PreviewPlan = planned.plan;
      return;
    }
    if (candidate !== pending) {
      const fallback = planSketchV2MirrorRelation(design, {
        seedEntityIds: pending,
        mirrorLineEntityId: axisEntityId,
      });
      this._v2PreviewPlan = fallback.ok ? fallback.plan : undefined;
      return;
    }
    this._v2PreviewPlan = undefined;
  }

  /** 一次确认 = 一次 `applyV2Edit` 批次（一条 createRelation op，一次 undo）。 */
  private async _commitV2Relation(): Promise<void> {
    if (this._v2EditRelationId !== undefined) {
      await this._commitV2EditRelation();
      return;
    }
    const pin = this._v2Pin;
    const axisEntityId = this._v2AxisEntityId;
    if (pin === undefined || this._v2Phase !== 'seeds' || axisEntityId === undefined) return;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._notify(sketchV2EditToolIssueToast(runtime.issue), OutputMessagePriority.Error);
      await this._abandonV2();
      return;
    }
    if (this._v2Seeds.size === 0) return;
    const planned = planSketchV2MirrorRelation(runtime.design, {
      seedEntityIds: [...this._v2Seeds],
      mirrorLineEntityId: axisEntityId,
    });
    if (!planned.ok) {
      // 稳定 code @ path；失败零写、无 v1 回退；保留选择供修正后重试。
      this._notifyV2Failure(
        planned.issue.code,
        planned.issue.message,
        planned.issue.path,
      );
      return;
    }
    const outcome = await commitSketchV2MirrorRelation(getSketchSystem(), planned.plan);
    if (!outcome.ok) {
      // 后端 relation gate off / 服务端拒收：稳定码原样透出，零写、不回退 v1。
      this._notifyV2Failure(outcome.code, outcome.error, outcome.path ?? 'applySketchEdit');
      return;
    }
    const relationId = sketchMirrorRelationIdFromOutcome(
      outcome,
      planned.plan.createRelation.draftKey,
    );
    this._v2Seeds.clear();
    this._v2PreviewPlan = undefined;
    if (relationId === undefined) {
      this._notifyV2Failure(
        'web-sketch-v2-relations/missing-id-map',
        'createRelation committed without a relation idMap entry',
        'sketchEditResult.idMap',
      );
    } else {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.mirrored'), OutputMessagePriority.Info);
    }
    this._outputPromptV2('pickEntities');
  }

  private async _abandonV2(): Promise<void> {
    this._v2Pin = undefined;
    this._v2AxisEntityId = undefined;
    this._v2Seeds.clear();
    this._v2PreviewPlan = undefined;
    await this.exitTool();
  }

  // ===========================================================================
  // Edit mirror（default off）：仅换轴编辑态
  // ===========================================================================

  /**
   * 进入编辑态：消费的 handoff 已在 store 清零；这里从当前设计读面重新解析
   * 持久 relation（存在/kind/轴/seed 集），再以持久轴生成 shared 预览。
   * 任一失败 → 稳定码 + 零写退出（绝不回退创建或 v1）。
   */
  private async _beginV2MirrorEdit(
    runtime: Extract<SketchV2ToolRuntime, { readonly mode: 'v2' }>,
    relationId: string,
    sessionId: number,
  ): Promise<void> {
    this._v2EditRelationId = relationId;
    this._v2EditSessionId = sessionId;
    this._v2Phase = 'axis';
    this._v2Seeds.clear();
    this._v2PreviewPlan = undefined;
    const resolved = resolveSketchV2MirrorEditRelation(runtime.design, relationId);
    if (!resolved.ok) {
      this._notifyV2Failure(
        resolved.issue.code,
        resolved.issue.message,
        resolved.issue.path,
        resolved.issue.reason,
      );
      await this._cancelV2Edit();
      return;
    }
    this._v2EditSeedEntityIds = [...resolved.seedEntityIds];
    this._v2AxisEntityId = resolved.mirrorLineEntityId;
    const planned = planSketchV2MirrorRelationUpdate(
      runtime.design,
      relationId,
      resolved.mirrorLineEntityId,
    );
    if (!planned.ok) {
      this._notifyV2Failure(
        planned.issue.code,
        planned.issue.message,
        planned.issue.path,
        planned.issue.reason,
      );
      await this._cancelV2Edit();
      return;
    }
    this._v2PreviewPlan = planned.plan;
    this.initLocateElements(false, true);
    this.beginDynamics();
    this._outputPromptV2('editPickAxis');
  }

  /**
   * 编辑态点击：只接受镜像线（与创建流程同一拾取/分类门）。seed 不可选；
   * 新轴经 shared 展开复验（非 seed/非 external/非退化/seed 不落轴），失败
   * 保留上一个有效轴与预览并透出稳定码（零写）。
   */
  private async _onV2EditDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    const pin = this._v2Pin;
    const relationId = this._v2EditRelationId;
    if (pin === undefined || relationId === undefined) return EventHandled.Yes;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._notify(sketchV2EditToolIssueToast(runtime.issue), OutputMessagePriority.Error);
      await this._cancelV2Edit();
      return EventHandled.Yes;
    }
    const pick = pickSketchV2Entity(runtime.design, ev);
    if (pick === null) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.nothingPicked'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const entity = runtime.design.definition.entities.find(
      (candidate) => String(candidate.id) === pick.entityId,
    );
    if (entity === undefined || !isSketchMirrorAxisEntity(entity)) {
      this._notify(i18next.t('partStudio.sketch.mirror.toasts.axisMustBeLine'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const planned = planSketchV2MirrorRelationUpdate(runtime.design, relationId, pick.entityId);
    if (!planned.ok) {
      this._notifyV2Failure(
        planned.issue.code,
        planned.issue.message,
        planned.issue.path,
        planned.issue.reason,
      );
      return EventHandled.Yes;
    }
    if (!sameIdSequence(planned.plan.seedEntityIds, this._v2EditSeedEntityIds)) {
      // seed 集在编辑会话期间变化（并发/ stale 设计）：不写入任何更新。
      this._notifyV2Failure(
        'web-sketch-v2-relations/relation-not-found',
        'the relation seed set changed during the edit session; no update was planned',
        'editRelations.seedEntityIds',
        'seedSetChanged',
      );
      await this._cancelV2Edit();
      return EventHandled.Yes;
    }
    this._v2AxisEntityId = pick.entityId;
    this._v2PreviewPlan = planned.plan;
    return EventHandled.Yes;
  }

  /**
   * 编辑提交：pin 复验 → 最新设计重新解析 relation/kind/seed 集 → 当前轴重建
   * 计划 → **一次** `applyV2Edit`（恰一条 `updateRelation`）。成功后清 v2 选择、
   * 退出；服务端/本地失败零写并保留编辑态（可继续换轴）。
   */
  private async _commitV2EditRelation(): Promise<void> {
    const pin = this._v2Pin;
    const relationId = this._v2EditRelationId;
    const axisEntityId = this._v2AxisEntityId;
    if (pin === undefined || relationId === undefined) return;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) {
      this._notify(sketchV2EditToolIssueToast(runtime.issue), OutputMessagePriority.Error);
      await this._cancelV2Edit();
      return;
    }
    const resolved = resolveSketchV2MirrorEditRelation(runtime.design, relationId);
    if (!resolved.ok) {
      this._notifyV2Failure(
        resolved.issue.code,
        resolved.issue.message,
        resolved.issue.path,
        resolved.issue.reason,
      );
      await this._cancelV2Edit();
      return;
    }
    if (!sameIdSequence(resolved.seedEntityIds, this._v2EditSeedEntityIds)) {
      this._notifyV2Failure(
        'web-sketch-v2-relations/relation-not-found',
        'the relation seed set changed during the edit session; nothing was written',
        'editRelations.seedEntityIds',
        'seedSetChanged',
      );
      await this._cancelV2Edit();
      return;
    }
    if (axisEntityId === undefined) {
      this._outputPromptV2('editPickAxis');
      return;
    }
    const planned = planSketchV2MirrorRelationUpdate(runtime.design, relationId, axisEntityId);
    if (!planned.ok) {
      // 参数/轴不合法：稳定码、零写、保留编辑态供修正。
      this._notifyV2Failure(
        planned.issue.code,
        planned.issue.message,
        planned.issue.path,
        planned.issue.reason,
      );
      return;
    }
    const outcome = await commitSketchV2MirrorRelationUpdate(getSketchSystem(), planned.plan);
    if (!outcome.ok) {
      // 后端 relation gate off / 服务端拒收：稳定码原样透出，零写、不回退 v1。
      this._notifyV2Failure(outcome.code, outcome.error, outcome.path ?? 'applySketchEdit');
      return;
    }
    // 生成产品几何随新轴变化：清空 v2 选择，避免陈旧选择落回旧几何。
    const store = usePartStudioStore.getState();
    store.setCanvasSelection(
      store.canvas.selection.filter((entry) => !isSketchV2Selection(entry)),
    );
    this._notify(
      i18next.t('partStudio.sketch.relationManage.updatedMirror'),
      OutputMessagePriority.Success,
    );
    await this._cancelV2Edit();
  }

  /** 取消编辑（Esc/右键/失败/提交后）：清零本会话、退出，零写。 */
  private async _cancelV2Edit(): Promise<void> {
    if (this._v2EditSessionId !== undefined) {
      usePartStudioStore.getState().clearSketchMirrorEdit(this._v2EditSessionId);
    }
    this._v2EditRelationId = undefined;
    this._v2EditSessionId = undefined;
    this._v2EditSeedEntityIds = [];
    this._v2Pin = undefined;
    this._v2AxisEntityId = undefined;
    this._v2Seeds.clear();
    this._v2PreviewPlan = undefined;
    await this.exitTool();
  }

  /** v2 预览绘制：轴高亮 + shared expansion 生成曲线/点（显示层，不参与命中）。 */
  private _drawV2RelationPreview(context: DynamicsContext): void {
    const pin = this._v2Pin;
    if (pin === undefined) return;
    const runtime = revalidateSketchV2ToolPin(pin);
    if (!runtime.ok) return;
    const frame = runtime.frame;
    const design = runtime.design;
    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    const axisEntityId = this._v2AxisEntityId;
    if (axisEntityId !== undefined) {
      const axis = design.definition.entities.find(
        (entity) => String(entity.id) === axisEntityId,
      );
      if (axis !== undefined && axis.kind === 'line') {
        builder.setSymbology(AXIS_COLOR, AXIS_COLOR, 2, LinePixels.Solid);
        builder.addLineString([
          frame.toWorld({ u: axis.geometry.start.x, v: axis.geometry.start.y }),
          frame.toWorld({ u: axis.geometry.end.x, v: axis.geometry.end.y }),
        ]);
      }
    }
    const plan = this._v2PreviewPlan;
    if (plan !== undefined) {
      const previewIds = new Set(plan.previewEntityIds);
      const model = buildSketchV2DisplayModel(plan.previewDesign);
      builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
      for (const curve of model.curves) {
        if (!previewIds.has(curve.entityId) || curve.points.length < 2) continue;
        builder.addLineString([...curve.points]);
      }
      for (const instance of plan.expansion.instances) {
        for (const generated of instance.entities) {
          const geometry = generated.geometry;
          if (geometry.kind !== 'point') continue;
          const marker = Arc3d.createXY(
            Point3d.create(geometry.position.x, geometry.position.y, 0),
            0.6,
            AngleSweep.createStartSweepRadians(0, Math.PI * 2),
          );
          marker.tryTransformInPlace(frame.localToWorld);
          builder.addArc(marker, false, false);
        }
      }
    }
    context.addGraphic(builder.finish());
  }

  private _outputPromptV2(stage: 'pickAxis' | 'pickEntities' | 'editPickAxis'): void {
    const text = i18next.t(`partStudio.sketch.mirror.prompts.${stage}V2`);
    this._hintText = text;
    IModelApp.notifications.outputPrompt(text);
    if (this._cursorView) publishSketchToolHint(this.toolId, text, this._cursorView);
  }

  private _notifyV2Failure(
    code: string,
    message: string,
    path: string,
    detail?: string,
  ): void {
    this._notify(
      i18next.t('partStudio.sketch.editV2.failed', {
        code,
        path,
        message: detail === undefined ? message : `${message}: ${detail}`,
      }),
      OutputMessagePriority.Error,
    );
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    // `Edit mirror`：右键 = 取消编辑并退出（零写；与 Esc 同语义）。
    if (this._v2EditRelationId !== undefined) {
      await this._cancelV2Edit();
      return EventHandled.Yes;
    }
    this._v2PreviewPlan = undefined;
    // Onshape live 2026-11-13：右键=画布菜单（首项「退出 <工具>」），不直接退出；Esc 仍退出。
    return EventHandled.Yes;
  }

  public override async onRestartTool(): Promise<void> {
    // 编辑态重启只会变成无会话的创建流程（语义漂移）：直接取消退出。
    if (this._v2EditRelationId !== undefined) {
      await this._cancelV2Edit();
      return;
    }
    const tool = new SketchMirrorTool();
    if (!(await tool.run())) return this.exitTool();
  }

  private _resolvePoint(
    ref: number | { x: number; y: number },
    entities: readonly SketchEntityDto[],
  ): { u: number; v: number } | undefined {
    if (typeof ref !== 'number') return { u: ref.x, v: ref.y };
    const point = entities.find((e) => e.id === ref);
    if (!point || point.kind !== 'point' || point.x === undefined || point.y === undefined) return undefined;
    return { u: point.x, v: point.y };
  }

  private _pointMarker(u: number, v: number, r: number): Arc3d {
    const arc = Arc3d.createXY(Point3d.create(u, v, 0), r, AngleSweep.createStartSweepRadians(0, Math.PI * 2));
    arc.tryTransformInPlace(this._plane.localToWorld);
    return arc;
  }

  private _errorToastKey(error: MirrorError): string {
    switch (error) {
      case 'unsupportedKind': return 'partStudio.sketch.mirror.toasts.unsupportedKind';
      case 'sameEntity': return 'partStudio.sketch.mirror.toasts.axisSourceSame';
      case 'degenerateAxis': return 'partStudio.sketch.mirror.toasts.degenerateAxis';
      case 'degenerateEntity': return 'partStudio.sketch.mirror.toasts.degenerateEntity';
    }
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

  private _outputPrompt(stage: 'pickAxis' | 'pickEntities'): void {
    const text = i18next.t(`sketch.mirror.prompts.${stage}`);
    this._hintText = text;
    IModelApp.notifications.outputPrompt(text);
    if (this._cursorView) publishSketchToolHint(this.toolId, text, this._cursorView);
  }

  private _notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}

let mirrorToolRegistered = false;
export function registerSketchMirrorTools(): void {
  if (mirrorToolRegistered) return;
  IModelApp.tools.register(SketchMirrorTool);
  mirrorToolRegistered = true;
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 *
 * 草图约束创建工具（M6-b T5；C2-W06 扩展 v2 写路径）：coincident /
 * horizontal / vertical / parallel / perpendicular / equal / midpoint /
 * tangent / concentric / symmetric / fixed——槽位驱动拾取 + 满槽乐观提交。
 *
 * 语义骨架移植自退役仓 apps/web/features/sketch/tools/SketchAddConstraintTool.ts
 * （M3-b T5，溯源注记）：槽位规则（SolverTypes 冻结契约，槽形表/槽位判定/
 * 就近实体分辨在 sketch-constraint-logic.ts，此处再导出保持 M3-b 引用路径
 * 同构）、满槽构造 `{kind, id:nextConstraintId, refs}` → applyUpdate 乐观
 * 整体覆写 → 拒收（ok:false）清空拾取工具保持存活、右键两层取消语义原样
 * 保留。两层换芯（M6-a T5 SketchCreateTool 先例照搬）：
 *
 * - 取点：**禁手写 z=0 投影**（M3-b planeZ=0 恒定假设已废弃，architecture.md
 *   §四）——统一 `sketch-pick.pickSketchPlaneLocal`：AccuSnap 热捕捉
 *   adjustedPoint 优先；否则视口光标射线与草图平面求交（相机不再自动正视
 *   平面后 ev.point 不落在草图平面，2026-11-13 真栈修复）；最后回退
 *   ev.point。世界点经草图平面架（sketch-plane.ts）投影为局部 (u,v)，再按
 *   解算坐标纯几何就近分辨实体。**禁手写命中测试**照旧——实体分辨是几何
 *   距离，不是视口命中测试。
 * - 运行依赖：**模块级 accessor** getSketchSystem()（M6-a T5 同款——
 *   `IModelApp.tools.run(id)` 无参启动无选项注入通道，宿主 PartStudioSession
 *   挂载 useSketchSystem 时注册）；toast 走 IModelApp.notifications
 *   .outputMessage（web 呈现桥 ViewerNotifications → iTwinUI toaster）；
 *   outputPrompt 仍为官方提示通道但 web 呈现面未接线（SketchCreateTool
 *   文件头同注记），提示语照常发出待呈现面补齐。
 *
 * 铁律保留（M3-b）：约束满槽**直接提交**（与尺寸工具的「事件桥移交面板」
 * 分立）；v1 单草图假设——命中不校验元素 id（活动草图元素=唯一几何面）。
 */

import {
  BeButtonEvent,
  EventHandled,
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
  PrimitiveTool,
} from '@itwin/core-frontend';
import type { SketchConstraintDto } from '@luban-cad/shared';
import i18next from 'i18next';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { sketchPlaneFrameFrom } from './sketch-plane.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';
import { pickSketchPlaneLocal } from './sketch-pick.js';
import {
  acceptPick,
  nextConstraintId,
  pickPrompt,
  resolveNearestPick,
} from './sketch-constraint-logic.js';
import {
  isSketchV2DisabledCommand,
  sketchV2DisabledCommandMessage,
} from '../../internal/sketch-v2-disabled-commands.js';
import {
  pickSketchV2ConstraintTargetAt,
  sketchV2ConstraintPickKey,
  sketchV2ConstraintPickSlotKinds,
} from '../../internal/sketch-v2-constraint-pick.js';
import type { SketchV2ConstraintPick } from '../../internal/sketch-v2-constraint-pick.js';
import {
  acceptSketchElementaryConstraintPick,
  commitSketchElementaryConstraint,
  isSketchElementarySlotComplete,
  resolveSketchElementaryConstraintAvailability,
  resolveSketchElementaryConstraintPlan,
  sketchElementaryConstraintOutcomeMessageKey,
  sketchElementaryConstraintWriteTargetChanged,
} from './sketch-elementary-constraint-v2-logic.js';
import type { SketchElementaryConstraintKind } from './sketch-elementary-constraint-v2-logic.js';
import { sketchPlaneFramesMatch } from './sketch-v2-write-logic.js';
import { clearSketchToolFeedback, publishSketchToolHint } from './sketch-tool-feedback.js';
import type { PickVerdict, SketchConstraintKind, SketchPick, SketchPickKind } from './sketch-constraint-logic.js';
import { PierceAddTool } from './SketchPierceTool.js';

export { acceptPick, CONSTRAINT_SLOT_SHAPES, nextConstraintId, pickPrompt, resolveNearestEntityId, resolveNearestPick } from './sketch-constraint-logic.js';
export type { PickVerdict, SketchConstraintKind, SketchPick, SketchPickKind } from './sketch-constraint-logic.js';

/** 活动草图平面架（store 当前活动草图 plane → 缺省 XY@z=0；onPostInstall 解析一次）。 */
export function resolveSketchPlaneFrame(): SketchPlaneFrame {
  return sketchPlaneFrameFrom(usePartStudioStore.getState().sketch.activeSketchPlane);
}

/**
 * 取点（约束/尺寸/相切圆弧工具共用）：委托统一 `sketch-pick.pickSketchPlaneLocal`
 * ——AccuSnap 热捕捉优先；否则光标射线与草图平面求交（相机不再自动正视平面后
 * `ev.point` 不落在草图平面，2026-11-13 真栈修复）；最后回退 ev.point 投影。
 */
export function pickHitLocal(ev: BeButtonEvent, plane: SketchPlaneFrame): SketchPoint2 {
  return pickSketchPlaneLocal(ev, plane);
}

/**
 * 草图约束创建工具抽象基类：拾取实体入槽 → 满槽即提交（值约束无——
 * distance/radius 在 SketchAddDimensionTool，经事件桥走面板收值）。
 */
export abstract class SketchAddConstraintTool extends PrimitiveTool {
  public static override namespace = 'LubanCad';

  /** 约束种类（子类固定）。 */
  protected abstract readonly constraintKind: SketchConstraintKind;
  /**
   * v2 约束种类：由已迁移子类覆盖；Pierce（外部引用）保持 undefined →
   * 永不进入 v2 路径（v1 逐字不变）。
   */
  protected readonly v2ConstraintKind?: SketchElementaryConstraintKind;
  public static override iconSpec = 'icon-constraint';

  /** 已拾取结构化引用序（满槽即提交/退出；失败清空重选）。 */
  private _picks: SketchPick[] = [];
  /** 已拾取种类序（槽位判定输入）。 */
  private _pickedKinds: SketchPickKind[] = [];
  /** 草图平面架（onPostInstall 解析：store 当前活动草图 plane → 缺省 XY@z=0）。 */
  private _plane!: SketchPlaneFrame;
  /** 当前工具实例是否已进入 v2 写路径（post-install 一次性分派）。 */
  private _v2Mode = false;
  /** v2 已拾取目标序（canonical entity/vertex 身份；与 v1 picks 分离）。 */
  private _v2Picks: SketchV2ConstraintPick[] = [];
  /** v2 写目标 pin（启动时 store 活动草图元素 id）。 */
  private _v2PinnedSketchId?: string;
  /** 服务端/网络失败后保留满槽 picks，下一次点击重试同一提交。 */
  private _v2CommitFailed = false;
  /** v2 提交在途守卫。 */
  private _v2Committing = false;
  /** 光标视口坐标（标注提示跟随光标）。 */
  private _cursorView?: { x: number; y: number };
  /** 当前阶段提示文本（onMouseMotion 重发）。 */
  private _hintText?: string;

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    // ADR-FT-08 S3：v2-only 路线下该命令无 v2 写路径；绕过 Ribbon 的
    // 程序化/快捷键激活同样 fail-closed，安装即退出，不进入任何写准备。
    if (isSketchV2DisabledCommand(this.toolId)) {
      this._notify(sketchV2DisabledCommandMessage(this.toolId), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }
    if (this.v2ConstraintKind !== undefined) {
      const plan = resolveSketchElementaryConstraintPlan(
        getSketchSystem(),
        usePartStudioStore.getState().sketch.activeSketchId,
      );
      if (plan.kind === 'blocked') {
        this._notify(
          i18next.t(plan.failure.messageKey, { code: plan.failure.code }),
          OutputMessagePriority.Error,
        );
        await this.exitTool();
        return;
      }
      if (plan.kind === 'v2') {
        this._v2Mode = true;
        this._v2PinnedSketchId = usePartStudioStore.getState().sketch.activeSketchId ?? undefined;
        this._plane = plan.frame;
        this.initLocateElements(false, true);
        this._outputPrompt(pickPrompt(this.constraintKind, []));
        return;
      }
    }
    this._plane = resolveSketchPlaneFrame();
    // 不 locate 元素（无定位圈）但开启 AccuSnap 吸附——端点吸附精确并列 →
    // point 实体凭 kind 优先获胜（initLocateElements(false) 缺省会关吸附，
    // M6-a T5 实测注记）。
    this.initLocateElements(false, true);
    this._outputPrompt(pickPrompt(this.constraintKind, []));
  }

  public override async onCleanup(): Promise<void> {
    this._v2Mode = false;
    this._v2Picks = [];
    this._v2PinnedSketchId = undefined;
    this._v2CommitFailed = false;
    this._v2Committing = false;
    clearSketchToolFeedback(this.toolId);
    await super.onCleanup();
  }

  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    if (this._hintText)
      publishSketchToolHint(this.toolId, this._hintText, this._cursorView);
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (this._v2Mode)
      return this._onV2DataButtonDown(ev);

    const sketchSystem = getSketchSystem();
    const sketch = sketchSystem?.activeSketch;
    if (!sketchSystem || !sketch || sketch.entities.length === 0) {
      this._notify(i18next.t('partStudio.sketch.toasts.notOpenOrEmpty'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }

    // 取点：AccuSnap 热捕捉 adjustedPoint 优先，回落 ev.point；世界点投影入
    // 草图面（局部 (u,v)）。
    const hit = pickHitLocal(ev, this._plane);

    // v1 单草图假设（M3-b 铁律保留）：不校验命中元素 id（活动草图元素=唯一
    // 几何面），光标点到活动草图实体就近分辨。
    const pick = resolveNearestPick(sketch.entities, { x: hit.u, y: hit.v });
    if (!pick) {
      this._notify(i18next.t('partStudio.sketch.toasts.noSolvedCoords'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }

    if (this._picks.some((p) => JSON.stringify(p.ref) === JSON.stringify(pick.ref))) {
      this._notify(i18next.t('partStudio.sketch.toasts.alreadyPicked'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }

    const verdict: PickVerdict = acceptPick(this.constraintKind, this._pickedKinds, pick.kind);
    if (!verdict.ok) {
      // 拒收不消耗点击：拾取状态原样，继续等待下一次合法输入。
      this._notify(verdict.message ?? i18next.t('partStudio.sketch.constraint.slotMismatch'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }

    this._picks.push(pick);
    this._pickedKinds.push(pick.kind);

    if (!verdict.complete) {
      this._outputPrompt(pickPrompt(this.constraintKind, this._pickedKinds));
      return EventHandled.Yes;
    }

    // 满槽 → 构造约束（id=全局 maxId+1）→ applyUpdate 追加提交（整体覆写
    // 语义；实体原样在前）。约束满槽直接提交——与尺寸工具的事件桥移交分立。
    const newConstraint: SketchConstraintDto = {
      kind: this.constraintKind,
      id: nextConstraintId(sketch),
      refs: this._picks.map((p) => p.ref),
    };
    const result = await sketchSystem.applyUpdate(sketch.entities, [...sketch.constraints, newConstraint]);
    if (!result.ok) {
      // 后端拒收零变更（库侧无写入）——拾取清空（草稿=参数数组，仅提交时
      // 追加，无本地残留）；拒收文本（含 dof/冲突 id）原样透出，工具保持
      // 存活可立即重选。
      this._clearPicks();
      this._notify(result.error ?? i18next.t('partStudio.sketch.toasts.updateFailed'), OutputMessagePriority.Error);
      this._outputPrompt(pickPrompt(this.constraintKind, []));
      return EventHandled.No;
    }

    await this.exitTool();
    return EventHandled.No;
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    if (this._v2Mode) {
      if (this._v2Picks.length > 0) {
        this._clearV2Picks();
        this._outputPrompt(pickPrompt(this.constraintKind, []));
        return EventHandled.Yes;
      }
      return EventHandled.Yes;
    }
    if (this._picks.length > 0) {
      // 取消进行中的拾取序列，工具保持存活（退出工具用右键菜单「退出 <工具>」或 Esc）——M3-b 两层语义。
      this._clearPicks();
      this._outputPrompt(pickPrompt(this.constraintKind, []));
      return EventHandled.Yes;
    }
    // Onshape live 2026-11-13：右键=画布菜单（首项「退出 <工具>」），不直接退出；Esc 仍退出。
    return EventHandled.Yes;
  }

  /** PrimitiveTool 抽象槽位：外部事件要求重启时换新实例重挂（accessor 模块级，无选项需透传）。 */
  public override async onRestartTool(): Promise<void> {
    const tool = this.createInstance();
    if (!(await tool.run())) return this.exitTool(); // 新实例拒装不得留旧实例
  }

  /** 重启用实例工厂（子类返回自身类型新实例）。 */
  protected abstract createInstance(): SketchAddConstraintTool;

  private _clearPicks(): void {
    this._picks = [];
    this._pickedKinds = [];
  }

  /** v2 已拾取目标快照（测试/诊断只读）。 */
  public get pickedV2Targets(): readonly SketchV2ConstraintPick[] {
    return this._v2Picks;
  }

  /** 当前实例是否已进入 v2 写路径（测试/诊断只读）。 */
  public get isV2ConstraintMode(): boolean {
    return this._v2Mode;
  }

  private _clearV2Picks(): void {
    this._v2Picks = [];
    this._v2CommitFailed = false;
  }

  /**
   * v2 点击：写目标 pin/可用性/帧一致性守卫 → design-nominal 拾取 → 槽位判定
   * → 满槽一次 `applyV2Edit`。服务端/网络失败保留满槽 picks（下一次点击重试）；
   * 成功清空并退出（与 v1 六工具「满槽即提交/退出」一致）。
   */
  private async _onV2DataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    const kind = this.v2ConstraintKind;
    if (kind === undefined) return EventHandled.Yes;

    const activeSketchId = usePartStudioStore.getState().sketch.activeSketchId;
    if (this._v2PinnedSketchId !== undefined && activeSketchId !== this._v2PinnedSketchId) {
      const changed = sketchElementaryConstraintWriteTargetChanged();
      this._notify(i18next.t(changed.messageKey, { code: changed.code }), OutputMessagePriority.Error);
      this._clearV2Picks();
      await this.exitTool();
      return EventHandled.Yes;
    }

    const availability = resolveSketchElementaryConstraintAvailability(
      getSketchSystem(),
      activeSketchId,
    );
    if (!availability.ok) {
      this._notify(
        i18next.t(availability.messageKey, { code: availability.code }),
        OutputMessagePriority.Error,
      );
      this._clearV2Picks();
      if (
        availability.code === 'web-sketch-constraint-v2/write-target-changed'
        || availability.code === 'web-sketch-constraint-v2/design-not-active'
      ) {
        await this.exitTool();
      }
      return EventHandled.Yes;
    }
    if (!sketchPlaneFramesMatch(this._plane, availability.frame)) {
      const changed = sketchElementaryConstraintWriteTargetChanged();
      this._notify(i18next.t(changed.messageKey, { code: changed.code }), OutputMessagePriority.Error);
      this._clearV2Picks();
      await this.exitTool();
      return EventHandled.Yes;
    }

    // 服务端/网络失败后 picks 保留满槽：下一次点击直接重试同一提交。
    if (
      this._v2CommitFailed
      && isSketchElementarySlotComplete(kind, sketchV2ConstraintPickSlotKinds(this._v2Picks))
    ) {
      await this._commitV2Picks();
      return EventHandled.Yes;
    }

    const local = pickSketchPlaneLocal(ev, this._plane);
    if (!Number.isFinite(local.u) || !Number.isFinite(local.v)) {
      this._notify(
        i18next.t('partStudio.sketch.constraint.toasts.v2NoTarget'),
        OutputMessagePriority.Info,
      );
      return EventHandled.Yes;
    }
    const target = pickSketchV2ConstraintTargetAt(availability.design, { x: local.u, y: local.v });
    if (!target.ok) {
      this._notify(
        target.code === 'web-sketch-constraint-v2/unstable-identity'
          ? i18next.t('partStudio.sketch.constraint.toasts.v2UnstableIdentity')
          : i18next.t('partStudio.sketch.constraint.toasts.v2NoTarget'),
        target.code === 'web-sketch-constraint-v2/unstable-identity'
          ? OutputMessagePriority.Error
          : OutputMessagePriority.Info,
      );
      return EventHandled.Yes;
    }
    const pick = target.pick;
    if (this._v2Picks.some(
      (existing) => sketchV2ConstraintPickKey(existing) === sketchV2ConstraintPickKey(pick),
    )) {
      this._notify(i18next.t('partStudio.sketch.toasts.alreadyPicked'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const verdict = acceptSketchElementaryConstraintPick(
      kind,
      sketchV2ConstraintPickSlotKinds(this._v2Picks),
      pick.slotKind,
    );
    if (!verdict.ok) {
      // 拒收不消耗点击：拾取状态原样，继续等待下一次合法输入。
      this._notify(
        verdict.message ?? i18next.t('partStudio.sketch.constraint.reject.slotMismatch'),
        OutputMessagePriority.Info,
      );
      return EventHandled.Yes;
    }

    this._v2Picks.push(pick);
    this._v2CommitFailed = false;
    if (!verdict.complete) {
      this._outputPrompt(pickPrompt(kind, sketchV2ConstraintPickSlotKinds(this._v2Picks)));
      return EventHandled.Yes;
    }

    await this._commitV2Picks();
    return EventHandled.Yes;
  }

  /**
   * v2 唯一提交：一次 `applyV2Edit`（单个 createConstraint）。本地/身份失败
   * 清空 picks；服务端/网络失败保留满槽 picks 并提示点击重试（零写）。
   */
  private async _commitV2Picks(): Promise<void> {
    if (this._v2Committing) return;
    const kind = this.v2ConstraintKind;
    if (kind === undefined) return;
    this._v2Committing = true;
    try {
      const result = await commitSketchElementaryConstraint({
        system: getSketchSystem(),
        activeSketchId: usePartStudioStore.getState().sketch.activeSketchId,
        constraintKind: kind,
        picks: this._v2Picks,
        pickedFrame: this._plane,
      });
      if (!result.ok) {
        this._notify(
          i18next.t(result.failure.messageKey, { code: result.failure.code }),
          OutputMessagePriority.Error,
        );
        this._clearV2Picks();
        if (
          result.failure.code === 'web-sketch-constraint-v2/write-target-changed'
          || result.failure.code === 'web-sketch-constraint-v2/design-not-active'
        ) {
          await this.exitTool();
        }
        return;
      }
      if (!result.outcome.ok) {
        this._v2CommitFailed = true;
        this._notify(
          i18next.t(sketchElementaryConstraintOutcomeMessageKey(result.outcome), {
            code: result.outcome.code,
            error: result.outcome.error,
          }),
          OutputMessagePriority.Error,
        );
        this._outputPrompt({ key: 'partStudio.sketch.constraint.prompts.v2RetryOrCancel' });
        return;
      }
      this._clearV2Picks();
      await this.exitTool();
    } catch (error) {
      // 传输层异常：零本地推进，保留满槽 picks 供重试。
      this._v2CommitFailed = true;
      this._notify(
        error instanceof Error ? error.message : String(error),
        OutputMessagePriority.Error,
      );
    } finally {
      this._v2Committing = false;
    }
  }

  private _outputPrompt(prompt: { key: string; params?: Record<string, unknown> }): void {
    const text = i18next.t(prompt.key, prompt.params);
    this._hintText = text;
    IModelApp.notifications.outputPrompt(text);
    if (this._cursorView)
      publishSketchToolHint(this.toolId, text, this._cursorView);
  }

  /** 错误/信息面走 outputMessage（呈现桥 ViewerNotifications → iTwinUI toaster）。 */
  private _notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}

/** 重合：2 point。 */
export class CoincidentAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Coincident';
  public static override iconSpec = 'icon-constraint-coincident';
  protected readonly constraintKind = 'coincident';
  protected override readonly v2ConstraintKind = 'coincident';
  protected createInstance(): SketchAddConstraintTool { return new CoincidentAddTool(); }
}

/** 水平：1 line 或 2 point。 */
export class HorizontalAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Horizontal';
  public static override iconSpec = 'icon-constraint-horizontal';
  protected readonly constraintKind = 'horizontal';
  protected override readonly v2ConstraintKind = 'horizontal';
  protected createInstance(): SketchAddConstraintTool { return new HorizontalAddTool(); }
}

/** 竖直：1 line 或 2 point（M3-b T8 口径：与 perpendicular「垂直」消歧）。 */
export class VerticalAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Vertical';
  public static override iconSpec = 'icon-constraint-vertical';
  protected readonly constraintKind = 'vertical';
  protected override readonly v2ConstraintKind = 'vertical';
  protected createInstance(): SketchAddConstraintTool { return new VerticalAddTool(); }
}

/** 平行：2 line。 */
export class ParallelAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Parallel';
  public static override iconSpec = 'icon-constraint-parallel';
  protected readonly constraintKind = 'parallel';
  protected override readonly v2ConstraintKind = 'parallel';
  protected createInstance(): SketchAddConstraintTool { return new ParallelAddTool(); }
}

/** 垂直（两线）：2 line。 */
export class PerpendicularAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Perpendicular';
  public static override iconSpec = 'icon-constraint-perpendicular';
  protected readonly constraintKind = 'perpendicular';
  protected override readonly v2ConstraintKind = 'perpendicular';
  protected createInstance(): SketchAddConstraintTool { return new PerpendicularAddTool(); }
}

/** 等长/等半径：2 line 或 2 circle（不得混搭）。 */
export class EqualAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Equal';
  public static override iconSpec = 'icon-constraint-equal';
  protected readonly constraintKind = 'equal';
  protected override readonly v2ConstraintKind = 'equal';
  protected createInstance(): SketchAddConstraintTool { return new EqualAddTool(); }
}

/** 中点：point+line（点在线中点）或 3 point（v2 切片仅 point+line）。 */
export class MidpointAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Midpoint';
  public static override iconSpec = 'icon-constraint-midpoint';
  protected readonly constraintKind = 'midpoint';
  protected override readonly v2ConstraintKind = 'midpoint';
  protected createInstance(): SketchAddConstraintTool { return new MidpointAddTool(); }
}

/** 相切：line/circle/arc 任意两实体（v2 不含 fitSpline/conic）。 */
export class TangentAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Tangent';
  public static override iconSpec = 'icon-constraint-tangent';
  protected readonly constraintKind = 'tangent';
  protected override readonly v2ConstraintKind = 'tangent';
  protected createInstance(): SketchAddConstraintTool { return new TangentAddTool(); }
}

/** 同心：circle/arc 任意两实体（v2；v1 就近分辨只解析圆）。 */
export class ConcentricAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Concentric';
  public static override iconSpec = 'icon-constraint-concentric';
  protected readonly constraintKind = 'concentric';
  protected override readonly v2ConstraintKind = 'concentric';
  protected createInstance(): SketchAddConstraintTool { return new ConcentricAddTool(); }
}

/** 对称：两个同型 point/line/arc + 一条轴线（v1.81 / ADR-0022 S1）。 */
export class SymmetricAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Symmetric';
  public static override iconSpec = 'icon-constraint-symmetric';
  protected readonly constraintKind = 'symmetric';
  protected override readonly v2ConstraintKind = 'symmetric';
  protected createInstance(): SketchAddConstraintTool { return new SymmetricAddTool(); }
}

/** 固定：1 point（锁参数；origin 归一化也走此路径；shared kind=`fix`）。 */
export class FixedAddTool extends SketchAddConstraintTool {
  public static override toolId = 'Sketch.Constraint.Fixed';
  public static override iconSpec = 'icon-constraint-fixed';
  protected readonly constraintKind = 'fixed';
  protected override readonly v2ConstraintKind = 'fixed';
  protected createInstance(): SketchAddConstraintTool { return new FixedAddTool(); }
}

/**
 * 注册草图约束 12 工具（M6-b T5；v1.81 增 symmetric；S2 UI 2026-11-21 增
 * Pierce——两步点+模型边管道，非槽位基类；幂等——模块级 flag）。注册点=PartStudioPage
 * 工具注册编排（registerSketchTools 之后同 try 块）；懒引与幂等语义见
 * registerSketchTools（SketchCreateTool.ts）。
 */
let constraintToolsRegistered = false;
export function registerSketchConstraintTools(): void {
  if (constraintToolsRegistered) return;
  IModelApp.tools.register(CoincidentAddTool);
  IModelApp.tools.register(HorizontalAddTool);
  IModelApp.tools.register(VerticalAddTool);
  IModelApp.tools.register(ParallelAddTool);
  IModelApp.tools.register(PerpendicularAddTool);
  IModelApp.tools.register(EqualAddTool);
  IModelApp.tools.register(MidpointAddTool);
  IModelApp.tools.register(TangentAddTool);
  IModelApp.tools.register(FixedAddTool);
  IModelApp.tools.register(ConcentricAddTool);
  IModelApp.tools.register(SymmetricAddTool);
  IModelApp.tools.register(PierceAddTool);
  constraintToolsRegistered = true;
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C13-W1 SK-C13 圆锥曲线创建工具（toolId `Sketch.Conic`，**默认构建不注册**）。
 *
 * 交互（Owner D-C13-2 B + D2-a，2026-12-09）：
 * - 3 点击：start → end → control；**第 3 击不立即提交**，进入确认阶段：
 *   三个锚点保持，预览按候选 rho 固定重绘，反馈卡显示 Rho；可继续键入十进制
 *   rho（0<rho<1）与 Backspace，Enter 确认；Esc/右键/双击取消（零写、清锚点）。
 * - 预输入 rho 仍走确认阶段（不做隐式直接提交），保证路径确定、可测试。
 * - 非法 rho 确认时保留三个锚点、本地化报错、拒收确认（不 clamp/不替换/零写）；
 *   start=end/control 重合/共线保持 fail-closed 零写并回到绘制阶段。
 * - 预览走 PrimitiveTool 标准 Dynamics 通道，曲线采样复用 shared
 *   `sampleConic`（rational quadratic），控制多边形用虚线辅助；不新增第二套
 *   预览权威。
 * - 取点复用统一 `pickSketchPlaneLocal`（AccuSnap 热捕捉 → 光标射线∩草图平面
 *   → 回退），坐标架来自活动 v2 设计的 `plane.resolvedFrame`。
 * - C13 顶点附着（Owner 2026-12-09 C13 闭环 Region 走 A 条件默认 off）：
 *   每次取点先用当前活动 v2 设计的 design-nominal 显示模型做屏幕顶点命中
 *   （shared `hitTestSketchV2`，顶点 ≤6px，投影用当前视口 `worldToView`）。
 *   命中既有持久顶点时，锚点吸附到该顶点的 design nominal，并在提交批次
 *   `createEntity.vertexAttachments` 中记录 `{role, target:{kind:'vertex',
 *   entityId, vertexId, role}}`；未命中/设计或视口不可用/投影非有限一律回落
 *   纯平面取点（不伪造 attachment）。同一 conic 两个角色命中同一稳定顶点
 *   （start=end 自闭合或 control 与端点同点）本地稳定失败、零写。
 * - 提交只经 v2 `applyV2Edit` → 单个 `createEntity` conic 批次；持久
 *   entity/start/end/control 顶点与 idMap 只来自服务端。**绝不**回退 legacy
 *   `applyUpdate`/`updateSketch`（v1 行不得写 conic）。
 * - 提交（服务端/传输）失败保留锚点与 attachment 于确认阶段，可 Enter 重试；
 *   取消/清理清空本地锚点与 attachment，零写。
 *
 * 默认构建不注册：`registerSketchTools` 只在构建期
 * `VITE_SKETCH_V2_EDITOR=enforce` 且 `VITE_SKETCH_V2_MODE≠off` 的条件分支注册
 * 本工具（Owner 2026-12-09 D-C13-1 B；注册≠能力启用）；`sketchConic`
 * capability 保持 gated。运行期还需活动 v2 设计在场（post-install fail-closed）。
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
import { CONIC_DEFAULT_RHO, type SketchDesignV2Read } from '@luban-cad/shared';
import i18next from 'i18next';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { buildSketchV2DisplayModel } from '../../internal/sketch-v2-display.js';
import { hitTestSketchV2 } from '../../internal/sketch-v2-pick.js';
import { pickSketchPlaneLocal } from './sketch-pick.js';
import { clearSketchToolFeedback, publishSketchToolFeedback } from './sketch-tool-feedback.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';
import {
  CONIC_REQUIRED_POINTS,
  commitSketchConic,
  conicConfirmationPromptKey,
  conicStagePromptKey,
  resolveConicVertexAttachment,
  resolveSketchConicAvailability,
  sampleConicPreview,
  sketchConicWriteTargetChanged,
  validateConicDraft,
  type ConicDraft,
  type ConicVertexAttachment,
  type ConicVertexAttachmentRole,
  type SketchConicAvailability,
  type SketchConicWriteSystem,
} from './sketch-conic-logic.js';

/** 预览线色（与既有草图绘制工具同一过渡蓝）。 */
const PREVIEW_COLOR = ColorDef.from(0, 120, 215);
/** 控制多边形辅助线（虚线黑，与 v1 绘制工具构造层同口径）。 */
const GUIDE_COLOR = ColorDef.black;

/**
 * 工具阶段：
 * - `drawing`：0–2 锚点；第 3 击后进入确认阶段（不提交）；
 * - `confirming`：三个锚点锁定，候选 rho 可编辑，Enter 确认 / Esc·右键·双击取消。
 */
export type SketchConicPhase = 'drawing' | 'confirming';

export class SketchConicTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Conic';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-conic';

  /** 来自活动 v2 design 的严格平面坐标架（post-install 失败则工具退出）。 */
  protected _plane?: SketchPlaneFrame;
  /**
   * 工具启动时的 store 草图元素 id（写目标 pin）。提交必须用该身份寻址；
   * 若活动草图已切换，fail-closed 零写，禁止把旧平面坐标写入新草图。
   */
  protected _pinnedSketchId?: string;
  /** 已落点（局部 (u,v)）：start → end → control（命中顶点时为 design nominal）。 */
  protected _anchors: SketchPoint2[] = [];
  /** 与 `_anchors` 一一对齐的 v2 持久顶点附着（未命中=undefined，不伪造）。 */
  protected _anchorAttachments: Array<ConicVertexAttachment | undefined> = [];
  /** 当前阶段（第 3 击后进入确认阶段；确认成功/取消回到 drawing）。 */
  protected _phase: SketchConicPhase = 'drawing';
  /** rho 用户输入原文；初始即 UI 默认 0.5（不是 schema 默认值）。 */
  protected _rhoText: string = String(CONIC_DEFAULT_RHO);
  /** 首次键入替换默认文本（之后追加/退格），避免默认 "0.5" 被追加成脏值。 */
  protected _rhoEdited = false;
  /** 确认提交在途（Enter 重入守卫；成功/失败后复位）。 */
  protected _confirming = false;

  private _cursorView?: { x: number; y: number };
  private _feedbackSignature = '';

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    const availability = this._availability();
    if (!availability.ok) {
      // 默认 off/未注册工具仍可能被直接调用（测试/未来接线）：稳定失败并退出，
      // 不进入绘制状态、零写。
      this._notify(i18next.t(availability.messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }
    this._plane = availability.frame;
    // 写目标 pin：工具生命周期内始终向启动时的草图元素提交；切换草图即零写。
    this._pinnedSketchId = usePartStudioStore.getState().sketch.activeSketchId ?? undefined;
    // 不激活 AccuDraw 罗盘（Onshape 草图无该 UI）；但仍开启 AccuSnap 吸附，
    // 取点走统一 pickSketchPlaneLocal。
    this.initLocateElements(false, true);
    this.beginDynamics();
    this._outputStagePrompt();
    this._provideToolAssistance();
  }

  public override async onCleanup(): Promise<void> {
    if (this.isDynamicsStarted) this.endDynamics();
    clearSketchToolFeedback(SketchConicTool.toolId);
    this._anchors = [];
    this._anchorAttachments = [];
    this._phase = 'drawing';
    this._confirming = false;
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
    // 写目标 pin：tool 激活期间切换草图后不得继续用旧平面落点/提交。
    if (this._writeTargetChanged()) {
      this._notify(i18next.t(sketchConicWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return EventHandled.Yes;
    }
    // Onshape 双击结束当前形状（v1 绘制工具同口径）：确认阶段取消候选，
    // 绘制阶段清本地锚点；都零写、工具保持存活。
    if (ev.isDoubleClick) {
      if (this._phase === 'confirming' || this._anchors.length > 0)
        this._cancelDraft();
      return EventHandled.No;
    }
    if (this._phase === 'confirming') {
      // 确认阶段锚点锁定：单击不添加第 4 点、也不隐式提交；Enter 才确认。
      this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
      this._publishFeedback();
      return EventHandled.Yes;
    }
    const picked = this._pickAnchor(ev, this._plane);
    this._anchors.push(picked.point);
    this._anchorAttachments.push(picked.attachment);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };

    if (this._anchors.length < CONIC_REQUIRED_POINTS) {
      this._publishFeedback();
      this._outputStagePrompt();
      this._provideToolAssistance();
      return EventHandled.No;
    }

    this._enterConfirmation();
    return EventHandled.No;
  }

  /** 锚点快照（测试/诊断只读）。 */
  protected get anchorPoints(): readonly SketchPoint2[] {
    return this._anchors;
  }

  /**
   * 第 3 击后进入确认阶段：保留三个锚点，预览按候选 rho 固定重绘，Enter 才提交。
   * 不写模型、不发 RPC。
   */
  protected _enterConfirmation(): void {
    this._phase = 'confirming';
    this._publishFeedback();
    this._outputStagePrompt();
    this._provideToolAssistance();
    this._invalidateView();
  }

  /**
   * 取消当前候选：清三个锚点、回到绘制阶段、零写。右键/双击/Esc（工具内）
   * 共用；rho 输入文本保持（会话级粘滞，与既有键盘输入一致）。
   */
  protected _cancelDraft(): void {
    this._phase = 'drawing';
    this._anchors = [];
    this._anchorAttachments = [];
    this._publishFeedback();
    this._outputStagePrompt();
    this._provideToolAssistance();
    this._invalidateView();
  }

  /**
   * 确认提交（Enter）：先本地校验；非法 rho 保留三个锚点并本地化报错，拒收
   * 确认；其它本地几何/附着/可用性失败按既有 safer 行为 fail-closed 零写并
   * 回到绘制阶段。合法时恰好一次 `applyV2Edit`（单个 createEntity conic，仅
   * 携带实际命中的 vertexAttachments）；服务端/传输失败保留锚点与附着于确认
   * 阶段（可 Enter 重试）；成功清空锚点/附着回到绘制阶段，不伪造本地成功。
   */
  protected async _confirmDraft(): Promise<void> {
    if (this._phase !== 'confirming' || this._confirming) return;
    const [start, end, control] = this._anchors;
    if (!start || !end || !control) {
      this._cancelDraft();
      return;
    }
    if (this._writeTargetChanged()) {
      this._notify(i18next.t(sketchConicWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }

    const attachments = this._resolvedAttachments();
    const draft: ConicDraft = {
      start,
      end,
      control,
      rhoText: this._rhoText,
      ...(attachments.length === 0 ? {} : { vertexAttachments: attachments }),
    };
    const validated = validateConicDraft(draft);
    if (!validated.ok) {
      this._notify(i18next.t(validated.messageKey), OutputMessagePriority.Error);
      if (validated.code === 'web-sketch-conic/invalid-rho') {
        // F4 收口：非法 rho 不丢已选三点；保持确认阶段让用户修正后重试。
        this._publishFeedback();
        this._outputStagePrompt();
        this._provideToolAssistance();
      } else {
        // start=end/control 重合/共线/同顶点双附着/非有限点/可用性失败：保持
        // 既有 safer 行为——fail-closed 零写并结束本轮候选（用户可重新三点）。
        this._cancelDraft();
      }
      return;
    }

    this._confirming = true;
    try {
      const result = await commitSketchConic({
        system: this._system(),
        // 永远用启动时 pin 的元素 id 寻址；store 当前身份若已切换，上面已零写返回。
        activeSketchId: this._pinnedSketchId ?? usePartStudioStore.getState().sketch.activeSketchId,
        draft,
        entityClass: usePartStudioStore.getState().sketch.constructionMode ? 'construction' : 'normal',
      });
      if (!result.ok) {
        this._notify(i18next.t(result.messageKey), OutputMessagePriority.Error);
        this._cancelDraft();
        return;
      }
      if (!result.outcome.ok) {
        // 服务端稳定码/诊断原文透出（如 sketch/base-stale、entity-kind-unsupported）。
        // 提交失败保留锚点与 attachment，留在确认阶段；用户可 Enter 重试。
        this._notify(result.outcome.error, OutputMessagePriority.Error);
        this._republishConfirmation();
        return;
      }
      // 真成功：清锚点/附着回到绘制阶段（工具保持存活，允许连续创建）。
      this._phase = 'drawing';
      this._anchors = [];
      this._anchorAttachments = [];
      this._publishFeedback();
      this._outputStagePrompt();
      this._provideToolAssistance();
      this._invalidateView();
    } catch (error) {
      this._notify(
        error instanceof Error ? error.message : String(error),
        OutputMessagePriority.Error,
      );
      // 传输异常同样保留本地候选，可重试；零本地假成功。
      this._republishConfirmation();
    } finally {
      this._confirming = false;
    }
  }

  /** 提交失败后保持确认阶段的可观测状态（不推进锚点、不清 attachment）。 */
  private _republishConfirmation(): void {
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
    if (this._anchors.length === 0) return;

    // 确认阶段控制点已锁定（第 3 锚点）；绘制阶段跟随光标。
    const control = this._phase === 'confirming' ? this._anchors[2] : cursor;
    if (control === undefined) return;

    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
    this._drawPreview(this._anchors, control, builder);
    context.addGraphic(builder.finish());

    const guides = context.createGraphic({ type: GraphicType.WorldOverlay });
    guides.setSymbology(GUIDE_COLOR, GUIDE_COLOR, 1, LinePixels.Code2);
    this._drawControlPolygon(this._anchors, control, guides);
    context.addGraphic(guides.finish());
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    if (this._anchors.length > 0 || this._phase === 'confirming') {
      // 取消进行中/待确认的圆锥：只清本地锚点，零写；工具保持存活。
      this._cancelDraft();
      return EventHandled.Yes;
    }
    // 无锚点：右键交给画布菜单（首项「退出 圆锥」）；Esc 仍由工具框架退出。
    return EventHandled.Yes;
  }

  /**
   * rho 键盘输入（Onshape 工具激活期间可直接键入）：只接受数字与小数点，
   * 原样保留文本（含非法候选）；Backspace 删除。
   * 确认阶段：Enter 确认（非法 rho 保留锚点并本地化报错），Esc 取消当前候选
   * （零写、清锚点）；不拦截其它快捷键。
   */
  public override async onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<EventHandled> {
    if (!wentDown || ev.ctrlKey || ev.metaKey || ev.altKey) return EventHandled.No;
    if (this._phase === 'confirming' && ev.key === 'Enter') {
      ev.preventDefault();
      await this._confirmDraft();
      return EventHandled.Yes;
    }
    if (ev.key === 'Escape') {
      // 工具内 Esc = 取消当前候选（工具框架仍可按标准快捷键层退出工具；
      // 两条路径都零写）。不 preventDefault：避免抑制浮层 dismissal。
      if (this._phase === 'confirming' || this._anchors.length > 0) {
        this._cancelDraft();
        return EventHandled.Yes;
      }
      return EventHandled.No;
    }
    if (/^[0-9.]$/.test(ev.key)) {
      ev.preventDefault();
      // 首次键入替换默认文本（如直接输入 "0.3"）；后续字符追加。
      this._rhoText = this._rhoEdited ? `${this._rhoText}${ev.key}`.slice(0, 8) : ev.key;
      this._rhoEdited = true;
      this._publishFeedback();
      this._invalidateView();
      return EventHandled.Yes;
    }
    if (ev.key === 'Backspace') {
      ev.preventDefault();
      this._rhoEdited = true;
      this._rhoText = this._rhoText.length <= 1 ? '' : this._rhoText.slice(0, -1);
      this._publishFeedback();
      this._invalidateView();
      return EventHandled.Yes;
    }
    return EventHandled.No;
  }

  public override async onRestartTool(): Promise<void> {
    const tool = new SketchConicTool();
    if (!(await tool.run())) return this.exitTool();
  }

  private _system(): SketchConicWriteSystem | undefined {
    return getSketchSystem();
  }

  private _availability(): SketchConicAvailability {
    const availability = resolveSketchConicAvailability(
      this._system(),
      usePartStudioStore.getState().sketch.activeSketchId,
    );
    if (availability.ok && this._writeTargetChanged())
      return sketchConicWriteTargetChanged();
    return availability;
  }

  /** 启动后 store 活动草图被切换（pin 存在且不再匹配）。 */
  private _writeTargetChanged(): boolean {
    if (this._pinnedSketchId === undefined)
      return false;
    return usePartStudioStore.getState().sketch.activeSketchId !== this._pinnedSketchId;
  }

  /**
   * 取点：优先命中当前活动 v2 设计的持久顶点（design nominal 吸附并记录
   * attachment）；任何不可用/未命中回落到统一 `pickSketchPlaneLocal`。
   */
  private _pickAnchor(
    ev: BeButtonEvent,
    plane: SketchPlaneFrame,
  ): { readonly point: SketchPoint2; readonly attachment?: ConicVertexAttachment } {
    const attached = this._pickVertexAttachment(ev);
    if (attached !== undefined)
      return attached;
    return { point: pickSketchPlaneLocal(ev, plane) };
  }

  /** 第 0/1/2 个锚点分别是新 conic 的 start/end/controlPoint 结构角色。 */
  private _attachmentRoleForAnchorIndex(index: number): ConicVertexAttachmentRole | undefined {
    if (index === 0) return 'start';
    if (index === 1) return 'end';
    if (index === 2) return { controlPoint: 0 };
    return undefined;
  }

  /**
   * attach 的唯一设计事实源：当前活动 v2 设计，且必须属于工具 pin 的草图。
   * 设计缺失/身份不符 → 不 attach（不读 v1、不猜设计）。
   */
  private _activeAttachDesign(): SketchDesignV2Read | undefined {
    const view = this._system()?.v2Design;
    if (view === undefined) return undefined;
    const active = this._pinnedSketchId ?? usePartStudioStore.getState().sketch.activeSketchId;
    if (active === null || active === undefined || active === '')
      return undefined;
    if (view.activeSketchId !== undefined && view.activeSketchId !== active)
      return undefined;
    return view.design;
  }

  /**
   * v2 顶点命中 → 附着锚点。屏幕点用 `ev.viewPoint`；投影用当前视口
   * `worldToView`（与 `pickSketchPlaneLocal` 同一视口获取方式）。设计/显示
   * 模型/投影/角色/nominal 任一不可用 → undefined（回落纯平面取点），不崩溃、
   * 不伪造 attachment。预览按吸附后的 design nominal 重绘，既有持久顶点标记
   * 即是最直接的可见反馈（不新增第二套装饰事实源）。
   */
  private _pickVertexAttachment(
    ev: BeButtonEvent,
  ): { readonly point: SketchPoint2; readonly attachment: ConicVertexAttachment } | undefined {
    const role = this._attachmentRoleForAnchorIndex(this._anchors.length);
    if (role === undefined) return undefined;
    const design = this._activeAttachDesign();
    if (design === undefined) return undefined;
    const viewport = ev.viewport ?? IModelApp.viewManager?.getFirstOpenView();
    if (viewport === undefined || typeof viewport.worldToView !== 'function')
      return undefined;
    try {
      const model = buildSketchV2DisplayModel(design);
      const pick = hitTestSketchV2(
        model,
        { x: ev.viewPoint.x, y: ev.viewPoint.y },
        (world) => {
          const view = viewport.worldToView(world);
          return { x: view.x, y: view.y };
        },
      );
      if (pick === null || pick.kind !== 'vertex')
        return undefined;
      const resolved = resolveConicVertexAttachment(design, pick, role);
      if (!resolved.ok)
        return undefined;
      return { point: resolved.point, attachment: resolved.attachment };
    } catch {
      // 显示/投影是可选增强：失败时保持纯平面取点（零写、零伪造）。
      return undefined;
    }
  }

  /** 已命中的附着（按锚点顺序；未命中项省略）。 */
  private _resolvedAttachments(): ConicVertexAttachment[] {
    return this._anchorAttachments.filter(
      (attachment): attachment is ConicVertexAttachment => attachment !== undefined,
    );
  }

  /** Design-nominal 预览：1 点=引导线；2 点=shared sampleConic 采样曲线。 */
  private _drawPreview(anchors: readonly SketchPoint2[], control: SketchPoint2, builder: GraphicBuilder): void {
    const start = anchors[0];
    if (!start || !this._plane) return;
    const end = anchors[1];
    if (!end) {
      builder.addLineString([this._plane.toWorld(start), this._plane.toWorld(control)]);
      return;
    }
    const preview = sampleConicPreview({ start, end, control, rhoText: this._rhoText });
    if (preview === undefined || preview.degenerate) {
      // 非法/退化的候选：用控制多边形提示，不画近似曲线（提交同形 fail-closed）。
      builder.addLineString([
        this._plane.toWorld(start),
        this._plane.toWorld(control),
        this._plane.toWorld(end),
      ]);
      return;
    }
    builder.addLineString(preview.points.map((point) => this._plane!.toWorld(point)));
  }

  private _drawControlPolygon(anchors: readonly SketchPoint2[], control: SketchPoint2, builder: GraphicBuilder): void {
    const start = anchors[0];
    const end = anchors[1];
    if (!start || !end || !this._plane) return;
    builder.addLineString([
      this._plane.toWorld(start),
      this._plane.toWorld(control),
      this._plane.toWorld(end),
    ]);
  }

  private _stageHint(): string {
    if (this._phase === 'confirming')
      return i18next.t(conicConfirmationPromptKey(this._rhoText));
    return i18next.t(conicStagePromptKey(this._anchors.length));
  }

  private _publishFeedback(): void {
    const hint = this._stageHint();
    const rhoText = this._rhoText.trim();
    const rhoValue = rhoText === '' ? String(CONIC_DEFAULT_RHO) : rhoText;
    const cursorX = this._cursorView ? Math.round(this._cursorView.x) : -1;
    const cursorY = this._cursorView ? Math.round(this._cursorView.y) : -1;
    const signature = `${this._phase}|${hint}|${rhoValue}|${this._anchors.length}|${cursorX},${cursorY}`;
    if (signature === this._feedbackSignature) return;
    this._feedbackSignature = signature;
    publishSketchToolFeedback({
      toolId: SketchConicTool.toolId,
      ...(hint ? { hint } : {}),
      measures: [{ labelKey: 'partStudio.sketch.live.rho', value: rhoValue }],
      ...(this._cursorView ? { cursor: this._cursorView } : {}),
    });
  }

  private _provideToolAssistance(): void {
    const hint = this._stageHint();
    if (!hint) return;
    const cancel = i18next.t('partStudio.sketch.create.cancelPrompt');
    const instructions: ToolAssistanceInstruction[] = this._phase === 'confirming'
      ? [
          ToolAssistance.createKeyboardInstruction(
            { keys: ['Enter'] },
            i18next.t('partStudio.sketch.create.conic.confirmInstruction'),
            false,
            ToolAssistanceInputMethod.Both,
          ),
          ToolAssistance.createInstruction(ToolAssistanceImage.RightClick, cancel, false, ToolAssistanceInputMethod.Mouse),
        ]
      : [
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

  /** 候选 rho 变更后强制重绘 Dynamics 预览（光标可能静止）。 */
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

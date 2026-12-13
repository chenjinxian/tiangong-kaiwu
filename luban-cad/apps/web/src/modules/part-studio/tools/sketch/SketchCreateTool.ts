/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 草图绘制工具链×4（M6-a T5）：线 / 拐角矩形 / 中心点圆 / 3点圆弧。
 *
 * 语义骨架移植自退役仓 apps/web/features/sketch/tools/SketchCreateTool.ts
 * （M3-b T4，溯源注记）——DTO 提交/乐观整体覆写/拒收回滚 id/maxId+1 播种/
 * 右键两层取消语义原样保留；取点与预览层按架构裁决（.superpowers/sdd/
 * 2026-10-23-tutorial2-sketch-chain/architecture.md §二复用清单）换芯为
 * itwinjs-core 标准件：
 *
 * - 取点：统一 `sketch-pick.pickSketchPlaneLocal`——AccuSnap 热捕捉取
 *   `adjustedPoint`；否则视口光标射线与草图平面求交（相机不再自动正视平面后
 *   `ev.point` 不落在草图平面，2026-11-13 真栈实测 v 恒 0 退化）；再回退
 *   `ev.point` 投影。**禁手写命中测试**。世界点经草图平面架（sketch-plane.ts）
 *   投影为局部 (u,v) 提交。
 * - 标注提示（2026-11-02 Onshape live）：不激活 iTwin AccuDraw 罗盘（Onshape
 *   草图没有该 UI），而由 sketch-live-measures + sketch-tool-feedback 发布
 *   「阶段提示 + 线长/角度/矩形宽高/圆与弧半径」；SketchToolFeedbackOverlay
 *   在光标旁呈现。标准 ToolAssistance 同步发出（editor 原工具通道，辅助技术
 *   可用）。2026-11-16 E6/S5：矩形（拐角/中心）拖拽的宽/高改为贴边数值
 *   （sketch-edge-labels，视口投影），覆盖层不再为这两项渲染白卡片；
 *   2026-11-16 W12 同一机制扩展到直线长度（贴线读数）与中心点圆直径
 *   （`Ø` 点标签，落在圆心→光标半径段中点）；2026-11-16 W15 再扩展到
 *   三点圆弧半径（`R` 点标签，落在弧角向中点外侧）；2026-11-16 W16 多边形
 *   （内切/外切）复用圆心半径段的同一 `Ø` 点标签（边数输入不改变读数）；
 *   2026-11-17 W25 圆心圆弧半径（`R` 点标签，阶段 1 落在圆心→光标段中点、
 *   阶段 2 固定落在圆心→起点段中点，扫角光标不移动标签）；2026-11-17 W31-B
 *   3 点圆（周边圆）直径（`Ø` 点标签，前两点已锚、光标为第三点候选时落在
 *   预览圆圆心与第一个已点点的投屏中点，与光标角度无关）。
 *   提交后的常驻尺寸标注由 SketchDimensionsDecoration 绘制。
 * - 橡皮筋/构造线：**Dynamics 通道**（PrimitiveTool 标准预览生命周期，
 *   Tool.ts:673-680）——onDynamicFrame 同时绘制工作预览与 editor SketchTools
 *   同款构造辅助（弧心连线、样条控制多边形，虚线）。
 * - 提交：满点 → buildShape 构造草稿 entities/constraints →
 *   `getSketchSystem().applyUpdate([...base, ...draft])` 乐观整体覆写 →
 *   拒收（ok:false）回滚 id 计数 + outputMessage 错误透出（后端拒收文本原样，
 *   含 dof/冲突 id），工具保持存活可立即重画；**成功同样保持存活**
 *   （Onshape live 2026-11-13 连续绘制）：直线链式延续上一段终点，其余工具
 *   回到空锚点开始下一形状；双击/右键/Esc 退出工具。
 * - 实体 id：maxId+1（实体与约束共用一支递增计数器；onPostInstall 与每次
 *   提交前按 activeSketch 重播种）。
 * - 运行依赖：**模块级 accessor**（useSketchSystem.ts 的
 *   registerSketchSystemAccessor/getSketchSystem）——`IModelApp.tools.run(id)`
 *   无参启动无选项注入通道（M3-b 已知坑：AI/键盘路径无 setOptions），宿主
 *   PartStudioSession 挂载 useSketchSystem 时注册。toast 走
 *   IModelApp.notifications.outputMessage（web 呈现桥 ViewerNotifications
 *   → iTwinUI toaster）。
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
import { AngleSweep, Arc3d, BezierCurve3d, Point3d } from '@itwin/core-geometry';
import { ColorDef, LinePixels } from '@itwin/core-common';
import i18next from 'i18next';
import type { SketchConstraintDto, SketchEntityDto } from '@luban-cad/shared';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import { sketchPlaneFrameFrom } from './sketch-plane.js';
import { autoWeldConstraints } from './sketch-auto-weld.js';
import { pickSketchPlaneLocal } from './sketch-pick.js';
import { POLYGON_DEFAULT_SIDES, POLYGON_MAX_SIDES, POLYGON_MIN_SIDES, regularPolygonVertices, type PolygonMode } from './sketch-polygon.js';
import { computeSketchLiveMeasures, formatSketchLiveNumber } from './sketch-live-measures.js';
import type { SketchLiveMeasure } from './sketch-live-measures.js';
import {
  sketchArcPointLabelCenter,
  sketchLineEdgeSegment,
  sketchPointLabelCenter,
  sketchRectangleEdgeSegments,
} from './sketch-edge-labels.js';
import {
  clearSketchToolFeedback,
  publishSketchToolFeedback,
} from './sketch-tool-feedback.js';
import type { SketchToolDrawLabel } from './sketch-tool-feedback.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';
import {
  isSketchV2DisabledCommand,
  sketchV2DisabledCommandMessage,
} from '../../internal/sketch-v2-disabled-commands.js';
import { resolveSketchV2EditorMode, type SketchV2EditorMode } from '../../internal/sketch-v2-editor.js';
import { resolveSketchV2Mode, type SketchV2Mode } from '../../internal/sketch-v2-readsurface.js';
import { SketchConicTool } from './SketchConicTool.js';
import {
  commitSketchLineV2,
  sketchLineV2InvalidPoint,
  type SketchLineV2ChainStart,
  type SketchLineV2CommitResult,
} from './sketch-line-v2-logic.js';
import {
  commitSketchCircleV2,
  commitSketchRectangleV2,
} from './sketch-primitive-v2-logic.js';
import { commitSketchMidlineV2 } from './sketch-midline-v2-logic.js';
import {
  commitSketchArcV2,
  commitSketchPolygonV2,
} from './sketch-arc-polygon-v2-logic.js';
import {
  FIT_SPLINE_MAX_POINTS,
  sampleFitSplinePreview,
  sketchFitSplineWriteTargetChanged,
} from './sketch-fit-spline-logic.js';
import {
  commitSketchSplineV2,
  splineFitStagePromptKey,
} from './sketch-spline-v2-logic.js';
import {
  attemptSketchV2ShapeCommit,
  resolveSketchV2WritePlan,
  sketchShapeV2Failure,
  type SketchV2AttemptContext,
  type SketchV2CommitKind,
  type SketchV2ShapeCommitResult,
  type SketchV2WriteFailure,
  type SketchV2WritePlan,
  type SketchV2WriteSystem,
} from './sketch-v2-write-logic.js';

export type SketchCreateKind = 'line' | 'rectangle' | 'centerRectangle' | 'alignedRectangle' | 'circle' | 'perimeterCircle' | 'polygonInscribed' | 'polygonCircumscribed' | 'arc' | 'centerArc' | 'spline' | 'bezier';

export interface SketchShapeDraft {
  entities: SketchEntityDto[];
  constraints: SketchConstraintDto[];
}

/** 预览线色（Onshape 草图橙色系前的过渡——M3-b 蓝沿用到 M6-c UI 1:1 再校）。 */
const PREVIEW_COLOR = ColorDef.from(0, 120, 215);
/** v2 fitSpline 拟合点十字标记臂长（草图局部 mm；纯显示，不参与几何）。 */
const V2_FIT_MARKER_HALF = 0.6;

/** 对角两局部点 → 4 角点（A=c1、C=c2；局部 (u,v) 轴对齐——矩形在草图面内轴对齐）。 */
function rectangleCorners(c1: SketchPoint2, c2: SketchPoint2): [SketchPoint2, SketchPoint2, SketchPoint2, SketchPoint2] {
  return [
    { u: c1.u, v: c1.v },
    { u: c2.u, v: c1.v },
    { u: c2.u, v: c2.v },
    { u: c1.u, v: c2.v },
  ];
}

/** 局部点 → 局部 z=0 的 Point3d（core-geometry 曲线构造的输入形态）。 */
function toLocal3d(p: SketchPoint2): Point3d {
  return Point3d.create(p.u, p.v, 0);
}

/**
 * 草图绘制工具抽象基类：N 点形状（线/矩形/圆=2 点，3点弧=3 点）通用流程。
 * 子类提供 toolId/提示语键/实体构造（buildShape）与预览构造（buildPreview）；
 * 退化（零长/零面积/零半径/共线）buildShape 返回 undefined。
 */
/** v1.23（ADR-0004）：构造模式作用于曲线实体；point 不参与面域，保持原样。 */
export function withConstructionMode(draft: SketchShapeDraft, construction: boolean): SketchShapeDraft {
  if (!construction) return draft;
  return {
    ...draft,
    entities: draft.entities.map((e) => (e.kind === 'point' ? e : { ...e, construction: true })),
  };
}

export abstract class SketchCreateTool extends PrimitiveTool {
  public static override namespace = 'LubanCad';

  /** 形状种类（测试/诊断面）。 */
  protected abstract readonly sketchKind: SketchCreateKind;
  /**
   * C2-W04：本工具是否已有 v2 写路径，以及精确工具种类（分派/稳定码族）。
   * - `'line'`：SketchLineTool（连续链共享端点）；
   * - `'midline'`：SketchMidlineTool（S4b Stage-1 接线；line+point+midpoint
   *   单批；Stage-2 已解除入口禁用以运行产品 E2/E3，仍为 v1-equivalent，
   *   见 `sketch-v2-disabled-commands.ts`）；
   * - `'rectangle'` / `'centerRectangle'` / `'alignedRectangle'`；
   * - `'circle'` / `'perimeterCircle'`；
   * - `'arc3Point'` / `'centerArc'` / `'polygonInscribed'` / `'polygonCircumscribed'`。
   * 贝塞尔保持 undefined → 提交恒走既有 v1 `applyUpdate`
   * （在 v2 设计上由 hook 的 legacy 写门零写阻断，绝不静默写错几何）。
   * `Sketch.Point` 是独立 PrimitiveTool，在同一共享骨架上单独接线；
   * `Sketch.TangentArc` 是独立 PrimitiveTool，锚定既有 line 端点（见其工具类）。
   */
  protected readonly v2CommitKind: SketchV2CommitKind | undefined = undefined;
  /**
   * 多边形 v2 批次的边数（`SketchPolygonTool` 覆写为键盘输入状态；其余工具
   * 不使用）。缺省值只在防御路径使用。
   */
  protected v2PolygonSideCount(): number { return POLYGON_DEFAULT_SIDES; }
  /**
   * 直线工具发布贴边长度标签（2026-11-16 W12 Onshape live：长度读数贴线旁）。
   * 中点线复用 `sketchKind='line'`，但其镜像段与读数语义不同（读数=半长），
   * 保持既有白卡片。
   */
  protected readonly lineEdgeLabel: boolean = false;
  /**
   * 提交成功后保留的锚点（2026-11-13 Onshape live：绘制工具提交后保持激活）：
   * 缺省空 = 工具保持激活但开始下一形状；直线覆写为 [上一段终点]（连续链）。
   */
  protected continueAnchors(_points: SketchPoint2[]): SketchPoint2[] { return []; }
  /** 满点所需锚点数（线/矩形/圆=2，3点弧=3）。 */
  protected abstract readonly requiredPoints: number;
  /** 分阶段提示语 i18n 键（索引=当前已锚点数；调用时翻译，避免语言快照）。 */
  protected abstract readonly promptKeys: readonly string[];
  /** 退化拒收 toast i18n 键（零长/零面积/零半径/共线各自措辞）。 */
  protected abstract readonly degenerateToastKey: string;

  /** 已锚定点（局部 (u,v)，取点时即投影入草图面）。protected：`Sketch.Spline`
   * 的 v2 多点交互（C2-W04 SPLINE）复用同一锚点缓冲，不新开第二套状态。 */
  protected _anchors: SketchPoint2[] = [];
  /**
   * C2-W04：安装时的 v2 写路径分派计划（`v1` = 既有 v1 交互/提交；`v2`/
   * `blocked` = v2 交互）。`Sketch.Spline` 用它决定「4 点 v1 样条」还是
   * 「v2 多点 fitSpline」；其余工具只用于帧选择（base onPostInstall）。
   */
  protected _v2Plan: SketchV2WritePlan | undefined;
  /** 草图平面架（onPostInstall 解析：store 当前活动草图 plane → 缺省 XY@z=0）。 */
  private _plane!: SketchPlaneFrame;
  /**
   * 实体/约束 id 分配计数器（maxId+1 语义；单调不减——提交成功不回退，
   * 失败回滚到形状构造前快照；onPostInstall 与每次提交前按 activeSketch 重播种）。
   */
  private _nextId = 1;
  /** 当前光标局部点（Onshape live 尺寸提示；onMouseMotion/onDynamicFrame 更新）。 */
  private _cursorLocal?: SketchPoint2;
  /** 当前光标视口坐标（覆盖层定位；viewPoint 与画布 CSS 像素同系）。 */
  private _cursorView?: { x: number; y: number };
  /** 反馈签名（像素取整）——避免同一位置重复触发 React 渲染。 */
  private _feedbackSignature = '';
  /** ToolAssistance 阶段签名（阶段变化才重发，防每帧通知）。 */
  private _assistanceStage = -1;
  /**
   * v2 写目标 pin（onPostInstall 记 store 活动草图元素 id；conic 同口径）。
   * 工具生命周期内切换草图 → v2 提交零写并退出，不把旧平面坐标写入新草图。
   */
  private _pinnedSketchId?: string;
  /**
   * 连续线段链锚点：上一段已提交 line 的持久 `end` 顶点 + 设计 nominal。
   * 只来自服务端 idMap + 提交后设计读面；不是按坐标猜测的第二套状态。
   * 双击取消/右键取消/工具清理时清空。
   */
  private _v2ChainStart?: SketchLineV2ChainStart;

  public override requireWriteableTarget(): boolean { return true; }

  public override async onPostInstall(): Promise<void> {
    await super.onPostInstall();
    // ADR-FT-08 S3：禁用集内的创建命令安装即退出。Midline 已于 S4b Stage-2
    // 从禁用集移除（入口启用以运行产品 E2/E3）；Bezier 仍无 v2 写路径。
    // 其余创建工具 toolId 不在禁用集，行为逐字不变。绕过 Ribbon 的
    // 程序化/快捷键激活同样 fail-closed，不进入任何写准备。
    if (isSketchV2DisabledCommand(this.toolId)) {
      this._notify(sketchV2DisabledCommandMessage(this.toolId), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }
    // 草图平面：store 当前活动草图的 plane（SketchDialog 确认链下发——
    // enterSketch 先归零、onConfirm 再落平面，工具启动读到的恒为本会话平面）；
    // null → 契约缺省 XY@z=0（编辑既有草图的平面回显待契约下发，types.ts 注）。
    // C2-W04：具备 v2 写路径的工具优先用活动 v2 设计的严格 resolvedFrame（同一
    // `conicPlaneFrameFromDesign` 校验）；v1 design / editor 非 enforce 时
    // 保持既有 store 平面语义逐字不变。
    const store = usePartStudioStore.getState();
    this._plane = sketchPlaneFrameFrom(store.sketch.activeSketchPlane);
    this._pinnedSketchId = store.sketch.activeSketchId ?? undefined;
    this._v2Plan = undefined;
    if (this.v2CommitKind !== undefined) {
      const plan = resolveSketchV2WritePlan(
        getSketchSystem() as SketchV2WriteSystem | undefined,
        this._pinnedSketchId,
        this.v2CommitKind,
      );
      this._v2Plan = plan;
      if (plan.kind === 'v2') this._plane = plan.frame;
    }
    // Onshape 草图没有 iTwin 的 AccuDraw 罗盘：不激活罗盘，实时数值由
    // SketchToolFeedbackOverlay（Onshape live 同款光标旁读数）呈现。取点仍
    // 经 AccuSnap hot detail + 平面架投影，平面锁定语义不依赖罗盘。
    // 不 locate 元素（无定位圈）但开启 AccuSnap 吸附——currHit 取点前提；
    // initLocateElements(false) 缺省会 enableSnap(false) 关掉吸附（M3-b 实测注记）。
    this.initLocateElements(false, true);
    this._seedNextId();
    // Dynamics 通道橡皮筋（帧驱动预览；0 锚点时 onDynamicFrame 早退不绘制）。
    this.beginDynamics();
    this._outputStagePrompt();
    this._provideToolAssistance();
  }

  public override async onCleanup(): Promise<void> {
    if (this.isDynamicsStarted) this.endDynamics();
    clearSketchToolFeedback(this.toolId);
    this._anchors = [];
    // 工具重装/退出：链锚点属于本次工具会话，必须清空（不跨会话复用持久顶点）。
    this._v2ChainStart = undefined;
    await super.onCleanup();
  }

  /**
   * 光标移动：更新实时尺寸提示（Onshape live 光标旁数值）+ ToolAssistance。
   * 只读光标，不改工具状态机。
   */
  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    this._cursorLocal = this._pickLocal(ev);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishFeedback();
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    // Onshape：双击结束当前链/当前形状——工具保持激活等待下一轮。
    // 首次双击（锚点为空）同样是 no-op，避免完成形状后第二击落下多余锚点。
    if (ev.isDoubleClick) {
      this._anchors = [];
      this._v2ChainStart = undefined;
      this._publishFeedback();
      this._provideToolAssistance();
      this._outputStagePrompt();
      return EventHandled.No;
    }
    this._anchors.push(this._pickLocal(ev));
    this._cursorLocal = this._pickLocal(ev);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };

    if (this._anchors.length < this.requiredPoints) {
      this._publishFeedback();
      this._provideToolAssistance();
      this._outputStagePrompt();
      return EventHandled.No;
    }

    await this.commitAnchors([...this._anchors]);
    return EventHandled.No;
  }

  /** 锚点快照（子类键盘交互/诊断用；只读）。 */
  protected get anchorPoints(): readonly SketchPoint2[] {
    return this._anchors;
  }

  /** v2 拾取/提交坐标架（安装时按分派计划解析；C2-W04 SPLINE 复用）。 */
  protected get sketchPlaneFrame(): SketchPlaneFrame {
    return this._plane;
  }

  /** 工具启动时的写目标 pin（store 活动草图元素 id；C2-W04 SPLINE 复用）。 */
  protected get pinnedSketchId(): string | undefined {
    return this._pinnedSketchId;
  }

  /**
   * 提交当前锚点的形状草稿（基类第三次点击与子类键盘 Enter 共用）。
   * 失败/成功都保持工具存活（失败回滚 id；成功后连续绘制——锚点由
   * `continueAnchors` 决定：缺省空，直线为上一段终点）。
   */
  protected async commitAnchors(points: SketchPoint2[]): Promise<void> {
    this._anchors = [];

    // C2-W04：v2 写路径。active v2 design + `VITE_SKETCH_V2_EDITOR=enforce`
    // + v2 mode≠off → 一次 `applyV2Edit` 批次；其余情形返回 false，
    // 下方既有 v1 提交逐字不变（v1 design / editor off·shadow/非法）。
    if (this.v2CommitKind !== undefined && (await this._tryCommitShapeV2(points))) return;

    this._seedNextId();
    const idBase = this._nextId;
    const draft = this.buildShape(points);
    if (!draft) {
      this._notify(this._t(this.degenerateToastKey), OutputMessagePriority.Info);
      this._publishFeedback();
      this._provideToolAssistance();
      this._outputStagePrompt();
      return;
    }

    // v1.23（ADR-0004）：构造模式下新绘曲线带 construction=true；点不参与面域，保持原样。
    const draftWithConstruction = withConstructionMode(draft, Boolean(usePartStudioStore.getState().sketch.constructionMode));

    const sketchSystem = getSketchSystem();
    if (!sketchSystem) {
      // accessor 未注册（宿主未挂载/已卸载）——回滚 id + 错误透出，工具存活。
      this._nextId = idBase;
      this._notify(this._t('partStudio.sketch.create.toasts.systemNotReady'), OutputMessagePriority.Error);
      return;
    }

    // R2-WEB（review2 P1）：活动草图读面被拒绝/读取失败/尚未成功落位时禁止
    // 创建——空 base 的 wholesale updateSketch 会以单条草稿覆盖整张草图。
    // 零写 + 稳定错误；工具保持存活（读面恢复后可直接重画）。
    const base = sketchSystem.activeSketch;
    if (base === undefined || sketchSystem.readBlockedReason !== undefined) {
      this._nextId = idBase;
      this._notify(
        i18next.t('partStudio.sketch.create.toasts.readBlocked', {
          message: sketchSystem.readBlockedReason ?? '',
        }),
        OutputMessagePriority.Error,
      );
      this._publishFeedback();
      this._provideToolAssistance();
      this._outputStagePrompt();
      return;
    }

    // 乐观提交（整体覆写语义）：既有实体/约束原样在前，草稿追加在后（M3-b 同构）。
    // v1.19 自动重合：新端点落在既有端点坐标上 → 补结构化 coincident（Onshape
    // 推断吸附同构；Tutorial 2 [14][16][18][45][46] 来源）。容差见模块头。
    const welds = autoWeldConstraints(draftWithConstruction.entities, base?.entities ?? [], base?.constraints ?? [], {
      startConstraintId: this._nextId,
    });
    this._nextId += welds.length;
    const entities = [...(base?.entities ?? []), ...draftWithConstruction.entities];
    const constraints = [...(base?.constraints ?? []), ...draftWithConstruction.constraints, ...welds];
    const result = await sketchSystem.applyUpdate(entities, constraints);
    if (!result.ok) {
      // 后端拒收零变更（库侧无写入）——本地回滚 = 丢弃草稿 + id 计数器复原；
      // 拒收文本原样透出，工具保持存活可立即重画。
      this._nextId = idBase;
      this._notify(result.error ?? this._t('partStudio.sketch.create.toasts.updateFailed'), OutputMessagePriority.Error);
      this._publishFeedback();
      this._provideToolAssistance();
      this._outputStagePrompt();
      return;
    }

    // Onshape（2026-11-13 live）：提交后**不退出**——同一工具连续绘制。
    // 直线保留上一段终点作为下一段起点（链式）；其余工具从空锚点开始新形状。
    this._anchors = this.continueAnchors(points);
    this._publishFeedback();
    this._provideToolAssistance();
    this._outputStagePrompt();
  }

  /** v2 本地失败：零写 + 保留本段起始锚点（用户可重新落终点；不推进链/ID）。 */
  private _retainV2StartAnchor(points: SketchPoint2[]): void {
    const first = points[0];
    this._anchors = first ? [first] : [];
    this._publishFeedback();
    this._provideToolAssistance();
    this._outputStagePrompt();
  }

  private _notifyV2Failure(failure: SketchV2WriteFailure): void {
    this._notify(this._t(failure.messageKey), OutputMessagePriority.Error);
  }

  /**
   * v2 提交编排（C2-W04，Line/Rectangle/Circle 共用）。返回 true = 本次提交
   * 已由 v2/阻断路径处理；false = 非 v2 情形，调用方继续既有 v1 `applyUpdate`。
   *
   * 通用骨架（`attemptSketchV2ShapeCommit`）负责分派门、写目标 pin、帧一致性、
   * 失败零写与错误通知；本类只提供各形状的批次构造与成功后的锚点/链推进。
   */
  private async _tryCommitShapeV2(points: SketchPoint2[]): Promise<boolean> {
    const kind = this.v2CommitKind;
    if (kind === undefined) return false;
    const dispatch = await attemptSketchV2ShapeCommit({
      kind,
      system: getSketchSystem() as SketchV2WriteSystem | undefined,
      activeSketchId: usePartStudioStore.getState().sketch.activeSketchId,
      pinnedSketchId: this._pinnedSketchId,
      pickedFrame: this._plane,
      commit: (context) => this._commitShapeV2(kind, context, points),
      callbacks: {
        notifyFailure: (failure) => this._notifyV2Failure(failure),
        notifyError: (message) => this._notify(message, OutputMessagePriority.Error),
        writeTargetChanged: async () => {
          this._anchors = [];
          this._v2ChainStart = undefined;
          await this.exitTool();
        },
        failed: () => {
          if (kind === 'spline') {
            // C2-W04 SPLINE：失败保留全部拟合点可重试（本切片要求）；其余
            // 形状保持「保留本形状起始锚点」的既有语义。
            this._anchors = [...points];
            this._publishFeedback();
            this._provideToolAssistance();
            this._outputStagePrompt();
            return;
          }
          this._retainV2StartAnchor(points);
        },
        succeeded: (result) => {
          if (kind === 'line') {
            // 真成功（一次事务）。只有设计视图给出持久 end 顶点时链才继续；
            // 否则清链、空锚点并给出稳定诊断——不得按点击坐标伪造共享顶点。
            if (result.chain !== undefined) {
              this._v2ChainStart = result.chain;
              this._anchors = [{ u: result.chain.point.u, v: result.chain.point.v }];
            } else {
              this._v2ChainStart = undefined;
              this._anchors = [];
              if (result.chainError !== undefined) this._notifyV2Failure(result.chainError);
            }
          } else {
            // 矩形/圆/样条：一次批次成功后回到空锚点开始下一形状（与 v1 工具一致）。
            this._anchors = this.continueAnchors(points);
          }
          this._publishFeedback();
          this._provideToolAssistance();
          this._outputStagePrompt();
        },
      },
    });
    return dispatch === 'handled';
  }

  /** 按工具种类构造 v2 批次（一次 `applyV2Edit`）。 */
  private _commitShapeV2(
    kind: SketchV2CommitKind,
    context: SketchV2AttemptContext,
    points: SketchPoint2[],
  ): Promise<SketchV2ShapeCommitResult> {
    const entityClass = usePartStudioStore.getState().sketch.constructionMode ? 'construction' as const : 'normal' as const;
    switch (kind) {
      case 'line': {
        const [start, end] = points;
        if (!start || !end) {
          return Promise.resolve<SketchLineV2CommitResult>({
            ok: false,
            failure: sketchLineV2InvalidPoint('anchors'),
          });
        }
        return commitSketchLineV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          start,
          end,
          entityClass,
          ...(this._v2ChainStart === undefined ? {} : { chainStart: this._v2ChainStart }),
        });
      }
      case 'midline': {
        // S4b Stage-1：首击=中点 M、次击=端点 A；构造模式作用于 line，
        // point 恒 normal（与 v1 buildShape 同口径）。工具入口仍禁用。
        const [mid, end] = points;
        if (mid === undefined || end === undefined) {
          return Promise.resolve<SketchV2ShapeCommitResult>({
            ok: false,
            failure: sketchShapeV2Failure(
              'midline',
              'invalid-point',
              'anchors',
              'midline requires a midpoint and an endpoint',
            ),
          });
        }
        return commitSketchMidlineV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          mid,
          end,
          construction: usePartStudioStore.getState().sketch.constructionMode,
        });
      }
      case 'rectangle':
      case 'centerRectangle':
      case 'alignedRectangle':
        return commitSketchRectangleV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          variant: kind,
          points,
          entityClass,
        });
      case 'circle':
      case 'perimeterCircle':
        return commitSketchCircleV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          variant: kind,
          points,
          entityClass,
        });
      case 'arc3Point':
      case 'centerArc':
        return commitSketchArcV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          variant: kind,
          points,
          entityClass,
        });
      case 'polygonInscribed':
      case 'polygonCircumscribed':
        return commitSketchPolygonV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          variant: kind,
          points,
          sides: this.v2PolygonSideCount(),
          entityClass,
        });
      case 'spline':
        // C2-W04 SPLINE：既有 Sketch.Spline 的 v2 多点 fitSpline 批次；直接复用
        // K10 `commitSketchFitSpline`（一次 applyV2Edit / 单 createEntity
        // fitSpline，open/natural，无端点导数）。
        return commitSketchSplineV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          points,
          entityClass,
        });
      case 'tangentArc':
        // Sketch.TangentArc 是独立 PrimitiveTool（锚定既有 line 端点），
        // 不会进入本基类。
        throw new Error('tangent arc v2 commits are handled by SketchTangentArcTool');
      case 'point':
        // Sketch.Point 是独立 PrimitiveTool（同一共享骨架），不会进入本基类。
        throw new Error('point v2 commits are handled by SketchPointTool');
    }
  }

  /** Dynamics 帧回调：已锚点 + 当前光标点 → 预览（WorldOverlay，压顶绘制）。 */
  public override onDynamicFrame(ev: BeButtonEvent, context: DynamicsContext): void {
    this._cursorLocal = this._pickLocal(ev);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishFeedback();
    if (this._anchors.length === 0) return;
    const cursor = this._cursorLocal;
    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
    this.buildPreview(this._anchors, cursor, builder);
    context.addGraphic(builder.finish());

    // editor SketchTools 同款构造辅助层：弧心连线 / 样条控制多边形（虚线 +
    // 控制点），讲解清楚「正在定义什么」，不是另一套预览。
    const construction = context.createGraphic({ type: GraphicType.WorldOverlay });
    construction.setSymbology(ColorDef.black, ColorDef.black, 1, LinePixels.Code2);
    this.buildConstructionGeometry(this._anchors, cursor, construction);
    context.addGraphic(construction.finish());
  }

  /** 构造辅助线（子类可扩展；0 锚点时由调用方早退）。 */
  protected buildConstructionGeometry(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const first = anchors[0];
    if (!first) return;
    switch (this.sketchKind) {
      case 'circle':
        this.addWorldLineString(builder, [first, cursor]);
        break;
      case 'arc': {
        const second = anchors[1];
        if (!second) {
          this.addWorldLineString(builder, [first, cursor]);
          break;
        }
        // 弦 + 圆心到三点的虚线（让三点定圆关系可见）。
        this.addWorldLineString(builder, [first, second]);
        const pts: [Point3d, Point3d, Point3d] = [toLocal3d(first), toLocal3d(second), toLocal3d(cursor)];
        const arc = Arc3d.createCircularStartMiddleEnd(...pts);
        if (arc instanceof Arc3d) {
          const centerWorld = this._plane.toWorld({ u: arc.center.x, v: arc.center.y });
          builder.addLineString([centerWorld, this._plane.toWorld(first)]);
          builder.addLineString([centerWorld, this._plane.toWorld(second)]);
        }
        break;
      }
      case 'spline': {
        const second = anchors[1];
        if (!second) {
          this.addWorldLineString(builder, [first, cursor]);
          break;
        }
        const c1 = anchors[2];
        if (!c1) {
          this.addWorldLineString(builder, [first, second, cursor]);
          break;
        }
        this.addWorldLineString(builder, [first, second, c1, cursor]);
        break;
      }
      default:
        break;
    }
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    if (this._anchors.length > 0) {
      // 取消进行中的形状，工具保持存活——Onshape live 2026-11-13：右键同时弹画布
      // 菜单，菜单首项「退出 <工具>」才是退出入口；Esc 仍直接退出。
      this._anchors = [];
      this._v2ChainStart = undefined;
      this._publishFeedback();
      this._provideToolAssistance();
      this._outputStagePrompt();
      return EventHandled.Yes;
    }
    // Onshape live 2026-11-13：右键=画布菜单（首项「退出 <工具>」），不直接退出；Esc 仍退出。
    return EventHandled.Yes;
  }

  /**
   * 构造形状草稿实体/约束（局部 (u,v) 坐标直出 DTO）；退化返回 undefined。
   * id 经 this.nextEntityId() 分配（实体与约束共用计数器）。
   */
  protected abstract buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined;

  /** 预览构造（局部坐标拼曲线→世界化入 builder）；锚点≥1 时被调。 */
  protected abstract buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void;

  /** 分配下一个实体/约束 id（提交成功消耗；失败由基类复原计数器）。 */
  protected nextEntityId(): number {
    return this._nextId++;
  }

  /** PrimitiveTool 抽象槽位：外部事件要求重启时换新实例重挂（accessor 模块级，无选项需透传）。 */
  public override async onRestartTool(): Promise<void> {
    const tool = this.createInstance();
    if (!(await tool.run())) return this.exitTool(); // 新实例拒装不得留旧实例
  }

  /** 重启用实例工厂（子类返回自身类型新实例）。 */
  protected abstract createInstance(): SketchCreateTool;

  /** 取点：统一 `pickSketchPlaneLocal`（热捕捉 → 光标射线∩草图平面 → 回退）。 */
  private _pickLocal(ev: BeButtonEvent): SketchPoint2 {
    return pickSketchPlaneLocal(ev, this._plane);
  }

  /** 按 activeSketch 现有全部实体/约束 id 重播种（单调不减，防 refresh 前冲突）。 */
  private _seedNextId(): void {
    const sketch = getSketchSystem()?.activeSketch;
    let max = 0;
    if (sketch) {
      for (const e of sketch.entities) max = Math.max(max, e.id);
      for (const c of sketch.constraints) max = Math.max(max, c.id);
    }
    this._nextId = Math.max(this._nextId, max + 1);
  }

  /** 局部曲线世界化（刚体变换，tryTransformInPlace 恒成功）后入 builder 的助手族。 */
  protected addWorldLineString(builder: GraphicBuilder, points: SketchPoint2[]): void {
    builder.addLineString(points.map((p) => this._plane.toWorld(p)));
  }

  protected addWorldArc(builder: GraphicBuilder, localArc: Arc3d): void {
    localArc.tryTransformInPlace(this._plane.localToWorld);
    builder.addArc(localArc, false, false);
  }

  /** 局部 3 点（z=0）→ 世界化 Arc3d；共线/退化返回 undefined（createCircularStartMiddleEnd 共线时退化为 LineString3d）。 */
  protected tryWorldArc3Point(start: SketchPoint2, middle: SketchPoint2, end: SketchPoint2): Arc3d | undefined {
    const curve = Arc3d.createCircularStartMiddleEnd(toLocal3d(start), toLocal3d(middle), toLocal3d(end));
    if (!(curve instanceof Arc3d)) return undefined;
    curve.tryTransformInPlace(this._plane.localToWorld);
    return curve;
  }

  /** 当前阶段提示文本（i18n 实时翻译）。 */
  protected stageHint(): string {
    const key = this.promptKeys[Math.min(this._anchors.length, this.promptKeys.length - 1)];
    return key ? this._t(key) : '';
  }

  /**
   * 发布光标旁实时反馈（Onshape live）：阶段提示 + 已锚点到光标的尺寸。
   * 签名按像素取整去重——同一位置不重复触发覆盖层渲染。
   */
  private _publishFeedback(): void {
    const hint = this.stageHint();
    const measures = this._cursorLocal && this._anchors.length > 0
      ? computeSketchLiveMeasures(this.sketchKind, this._anchors, this._cursorLocal)
      : [];
    // 2026-11-16 E6/S5 Onshape live：矩形拖拽的宽/高不再走光标旁白卡片，
    // 改为贴在对应边旁（同一数值/格式）；W12 同口径扩展直线长度与圆直径。
    // 未发标签的工具仍走 measures 白卡片。
    const drawLabels = this._drawLabels(measures);
    const cx = this._cursorView ? Math.round(this._cursorView.x) : -1;
    const cy = this._cursorView ? Math.round(this._cursorView.y) : -1;
    const drawSignature = drawLabels
      ?.map((label) => label.kind === 'edge'
        ? `edge:${label.labelKey}@${Math.round(label.start.x)},${Math.round(label.start.y)}-${Math.round(label.end.x)},${Math.round(label.end.y)}`
        : `point:${label.labelKey}@${Math.round(label.point.x)},${Math.round(label.point.y)}:${label.value}`)
      .join('|') ?? '';
    const signature = `${hint}|${measures.map((m) => `${m.labelKey}:${m.value}`).join('|')}|${cx},${cy}|${drawSignature}`;
    if (signature === this._feedbackSignature) return;
    this._feedbackSignature = signature;
    publishSketchToolFeedback({
      toolId: this.toolId,
      ...(hint ? { hint } : {}),
      measures,
      ...(this._cursorView ? { cursor: this._cursorView } : {}),
      ...(drawLabels ? { drawLabels } : {}),
    });
  }

  /**
   * 画布数值标签（视口 CSS px；2026-11-16 W12，W15 扩展三点圆弧）：
   * - 矩形（拐角/中心）：宽/高边段由 `sketchRectangleEdgeSegments` 给出；
   * - 直线：长度贴在线旁，端点经 `sketchLineEdgeSegment` 规范化方位；
   * - 中心点圆/正多边形（内切/外切）：直径点标签落在圆心→光标半径段中点
   *   （水平、`Ø` 前缀；多边形与圆共享圆心+光标半径状态）；
   * - 三点圆弧：起点/终点已锚、光标为弧上点时，`R` 半径点标签落在弧角向
   *   中点（fraction 0.5）沿「圆心→中点」方向外移（水平、无白卡片）；
   * - 圆心圆弧（live 2026-11-17）：`R` 半径点标签落在圆心→半径段的投影
   *   中点——阶段 1 半径点=光标（随光标），阶段 2 半径点=起点（固定，扫角
   *   光标不移动标签/不改读数；live 无角度卡）；
   * - 3 点圆/周边圆（live 2026-11-17 W31-B）：前两点已锚、光标为第三点候选
   *   时 `Ø` 直径点标签落在预览圆圆心与第一个已点点的投屏中点（屏幕空间
   *   线性中点，与光标角度无关；读数跟随预览圆而非光标）。
   * 边段/点在草图局部坐标给出，经 `_plane.toWorld` + 视口 `worldToView`
   * 投影——与 `_cursorView` 同一坐标空间，不新增第二条投影路径。
   * 非上述工具（含对齐矩形/中点线）/无锚点/无光标/无尺寸/无视口 → undefined
   * （不发标签，覆盖层回落白卡片）。
   */
  private _drawLabels(measures: readonly SketchLiveMeasure[]): readonly SketchToolDrawLabel[] | undefined {
    const anchor = this._anchors[0];
    const cursor = this._cursorLocal;
    if (!anchor || !cursor) return undefined;
    const viewport = IModelApp.viewManager.selectedView;
    if (!viewport) return undefined;
    const projectWorld = (world: Point3d): { x: number; y: number } => {
      const view = viewport.worldToView(world);
      return { x: view.x, y: view.y };
    };
    const project = (point: SketchPoint2): { x: number; y: number } => {
      return projectWorld(this._plane.toWorld(point));
    };

    if (this.sketchKind === 'rectangle' || this.sketchKind === 'centerRectangle') {
      const [width, height] = measures;
      if (!width || !height) return undefined;
      const segments = sketchRectangleEdgeSegments(this.sketchKind, anchor, cursor);
      return [
        {
          kind: 'edge',
          labelKey: width.labelKey,
          value: width.value,
          start: project(segments.width.start),
          end: project(segments.width.end),
        },
        {
          kind: 'edge',
          labelKey: height.labelKey,
          value: height.value,
          start: project(segments.height.start),
          end: project(segments.height.end),
        },
      ];
    }

    if (this.sketchKind === 'line' && this.lineEdgeLabel) {
      // line 的 measures = [length, angle]；长度贴线渲染时 live 同一帧没有白卡片
      // （只有旋转的长度读数），因此角度卡也由本标签抑制——measure 列表不变。
      const [lengthMeasure, angleMeasure] = measures;
      if (!lengthMeasure) return undefined;
      const segment = sketchLineEdgeSegment(project(anchor), project(cursor));
      return [{
        kind: 'edge',
        labelKey: lengthMeasure.labelKey,
        value: lengthMeasure.value,
        start: segment.start,
        end: segment.end,
        ...(angleMeasure ? { suppressesLabelKeys: [angleMeasure.labelKey] } : {}),
      }];
    }

    if (this.sketchKind === 'circle' || this.sketchKind === 'polygonInscribed' || this.sketchKind === 'polygonCircumscribed') {
      // 半径 measure 仍原样留在 measures（白卡片回退/其它消费方不变）；直径按
      // 2×半径在工具侧派生，不改 computeSketchLiveMeasures 的 radius 输出。
      // 2026-11-16 W16 Onshape live：内切/外切多边形与中心点圆共享「圆心 +
      // 光标半径」状态，同一 `Ø<直径>` 读数落在半径段中点（输入边数不改变）。
      const radiusMeasure = measures[0];
      const radiusMm = Math.hypot(cursor.u - anchor.u, cursor.v - anchor.v);
      if (!radiusMeasure || !(radiusMm > 1e-12)) return undefined;
      return [{
        kind: 'point',
        labelKey: 'partStudio.sketch.live.diameter',
        // 白卡片抑制配对：直径点标签替代圆的/多边形的半径读数。
        suppressesLabelKeys: [radiusMeasure.labelKey],
        value: formatSketchLiveNumber(2 * radiusMm),
        point: sketchPointLabelCenter(project(anchor), project(cursor)),
        prefix: 'Ø',
      }];
    }

    if (this.sketchKind === 'arc') {
      // 2026-11-16 W15 Onshape live：三点圆弧拖拽（起点/终点已锚、光标为弧上点）
      // 时半径读数以 `R` 点标签落在弧角向中点外侧（水平不旋转，无白卡）。
      // 阶段 1（仅起点）与共线候选（无半径）不发标签，保持既有提示/卡片回退。
      const second = this._anchors[1];
      const radiusMeasure = measures[0];
      if (!second || radiusMeasure?.labelKey !== 'partStudio.sketch.live.radius') return undefined;
      // 与预览/`_arcFrom3Points` 同一构造：起点 → 弧上点（光标）→ 终点。
      const worldArc = this.tryWorldArc3Point(anchor, cursor, second);
      if (!worldArc) return undefined;
      return [{
        kind: 'point',
        labelKey: radiusMeasure.labelKey,
        // 白卡片抑制配对：`R` 点标签替代圆弧半径读数（live 同帧无白卡片）。
        suppressesLabelKeys: [radiusMeasure.labelKey],
        value: radiusMeasure.value,
        point: sketchArcPointLabelCenter(
          projectWorld(worldArc.center),
          projectWorld(worldArc.fractionToPoint(0.5)),
        ),
        prefix: 'R',
      }];
    }

    if (this.sketchKind === 'centerArc') {
      // 2026-11-17 W25 Onshape live：圆心圆弧 `R` 半径读数落在圆心→半径段的
      // 投影中点（水平不旋转，无白卡）。阶段 2（起点已锚）半径点固定为起点
      // ——扫角光标只改预览弧，不移动标签/不改变读数。
      const radiusMeasure = measures[0];
      if (radiusMeasure?.labelKey !== 'partStudio.sketch.live.radius') return undefined;
      const radiusPoint = this._anchors[1] ?? cursor; // 阶段 2：起点；阶段 1：光标
      const radius = Math.hypot(radiusPoint.u - anchor.u, radiusPoint.v - anchor.v);
      if (!(radius > 1e-12)) return undefined;
      return [{
        kind: 'point',
        labelKey: radiusMeasure.labelKey,
        // 白卡片抑制配对：`R` 点标签替代圆心圆弧半径读数（live 同帧无白卡）。
        suppressesLabelKeys: [radiusMeasure.labelKey],
        value: radiusMeasure.value,
        point: sketchPointLabelCenter(project(anchor), project(radiusPoint)),
        prefix: 'R',
      }];
    }

    if (this.sketchKind === 'perimeterCircle') {
      // 2026-11-17 W31-B Onshape live（3 点圆/周边圆）：前两点已锚、光标为第三点
      // 候选时，画布显示水平蓝色 `Ø<直径>`（最多两位去尾零），**锚点=预览圆圆
      // 心与第一个已点点的投屏中点**（屏幕空间线性中点，与光标角度无关；读数
      // 跟随预览圆圆心/半径变化，不跟随光标）。阶段 1（仅第一点）live 读数未
      // 采，保持产品现状（此处不发标签，白卡片回退）。共线/任两点重合
      // （tryWorldArc3Point undefined）同样不发标签。live 在既有几何密集区
      // 偶见的读数外移是未解明的避让分支，未实现（残留登记）。
      const second = this._anchors[1];
      const radiusMeasure = measures[0];
      if (!second || radiusMeasure?.labelKey !== 'partStudio.sketch.live.radius') return undefined;
      // 与预览 `_circleFrom3Points(第一点, 第二点, 光标)` 同一几何（不另写构造）。
      const worldArc = this.tryWorldArc3Point(anchor, second, cursor);
      if (!worldArc) return undefined;
      const radius = worldArc.vector0.magnitude();
      if (!(radius > 1e-12)) return undefined;
      return [{
        kind: 'point',
        labelKey: 'partStudio.sketch.live.diameter',
        // 白卡片抑制配对：直径点标签替代阶段 2 的半径读数（live 同帧无白卡）。
        suppressesLabelKeys: [radiusMeasure.labelKey],
        value: formatSketchLiveNumber(2 * radius),
        point: sketchPointLabelCenter(project(anchor), projectWorld(worldArc.center)),
        prefix: 'Ø',
      }];
    }

    return undefined;
  }

  /**
   * 标准 ToolAssistance（iTwin editor 同款通道）：阶段变化才重发。
   * Web 呈现面由 SketchToolFeedbackOverlay 承接；此通道保留给辅助技术/未来
   * AppUI 挂载（editor 原工具也是这么做的）。
   */
  private _provideToolAssistance(): void {
    const stage = this._anchors.length;
    if (stage === this._assistanceStage) return;
    this._assistanceStage = stage;
    const hint = this.stageHint();
    if (!hint) return;
    const cancel = this._t('partStudio.sketch.create.cancelPrompt');
    const mouseInstructions: ToolAssistanceInstruction[] = [
      ToolAssistance.createInstruction(ToolAssistanceImage.LeftClick, hint, false, ToolAssistanceInputMethod.Mouse),
      ToolAssistance.createInstruction(ToolAssistanceImage.RightClick, cancel, false, ToolAssistanceInputMethod.Mouse),
    ];
    const sections: ToolAssistanceSection[] = [
      ToolAssistance.createSection(mouseInstructions, ToolAssistance.inputsLabel),
    ];
    IModelApp.notifications.setToolAssistance(ToolAssistance.createInstructions(
      ToolAssistance.createInstruction(this.iconSpec, hint), sections,
    ));
  }

  private _outputStagePrompt(): void {
    IModelApp.notifications.outputPrompt(this.stageHint());
  }

  /** 工具子类在键盘调整参数后刷新覆盖层提示（不改变锚点状态机）。 */
  protected refreshFeedback(): void {
    this._publishFeedback();
    this._outputStagePrompt();
  }

  /** 调用时翻译（i18next 单例直取——与 useFeatureSystem 同口径，回调内不吃闭包旧语）。 */
  protected _t(key: string): string {
    return i18next.t(key);
  }

  private _notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}

/** 直线（v1.19）：2 点 → 1 line（端点为内联隐式子元素，不膨胀可见实体计数）。 */
export class SketchLineTool extends SketchCreateTool {
  public static override toolId = 'Sketch.Line';
  public static override iconSpec = 'icon-line';
  protected readonly sketchKind = 'line';
  /** C2-W04：line 是首个具备 v2 写路径的创建工具（同一 toolId，无新注册）。 */
  protected override readonly v2CommitKind = 'line' as const;
  /** W12 Onshape live：直线长度读数贴在线上方（中点略上方、随线旋转）。 */
  protected override readonly lineEdgeLabel = true;
  protected readonly requiredPoints = 2;
  protected readonly promptKeys = [
    'partStudio.sketch.create.line.firstPrompt',
    'partStudio.sketch.create.line.nextPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.zeroSize';

  protected createInstance(): SketchCreateTool { return new SketchLineTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [p1, p2] = points;
    if (!p1 || !p2) return undefined; // 点数不足（状态机保证 2 点，防御收窄）
    if (Math.hypot(p1.u - p2.u, p1.v - p2.v) < 1e-12) return undefined; // 零长度

    const idLine = this.nextEntityId();
    return {
      entities: [{
        kind: 'line', id: idLine,
        p1: { x: p1.u, y: p1.v }, p2: { x: p2.u, y: p2.v },
      }],
      constraints: [],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const a0 = anchors[0];
    if (!a0) return;
    this.addWorldLineString(builder, [a0, cursor]);
  }

  /** Onshape 直线 = 连续链：下一段从上一段终点开始（Esc/双击结束链）。 */
  protected override continueAnchors(points: SketchPoint2[]): SketchPoint2[] {
    const last = points[points.length - 1];
    return last ? [last] : [];
  }
}

/**
 * 中点线（2026-11-13 live 飞菜单补齐）：首击=线段中点 M，次击=一端点 A；
 * 线段对称于 M（另一端 B=2M−A）+ 可见中点 point + midpoint 约束。
 * 后端 SolverTypes 支持 midpoint 的 point+line 形态（SlvsSolver AT_MIDPOINT）。
 *
 * S4b Stage-1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §12.1）：v2 设计上
 * 提交走 `commitSketchMidlineV2`（单批 line → point → midpoint）；工具入口
 * 仍在禁用集，产品 E2/E3 通过前不解除。`buildShape` 保留为 v1 回退路径且
 * 行为不变（Stage-1 不改变 v1 payload）。
 */
export class SketchMidlineTool extends SketchCreateTool {
  public static override toolId = 'Sketch.Midline';
  public static override iconSpec = 'icon-midline';
  protected readonly sketchKind = 'line';
  /** S4b Stage-1 接线；Stage-2 入口启用（产品 E2/E3 pending）。 */
  protected override readonly v2CommitKind = 'midline' as const;
  protected readonly requiredPoints = 2;
  protected readonly promptKeys = [
    'partStudio.sketch.create.midline.firstPrompt',
    'partStudio.sketch.create.midline.nextPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.zeroSize';

  protected createInstance(): SketchCreateTool { return new SketchMidlineTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [mid, end] = points;
    if (!mid || !end) return undefined;
    const start = { u: 2 * mid.u - end.u, v: 2 * mid.v - end.v };
    if (Math.hypot(end.u - start.u, end.v - start.v) < 1e-12) return undefined;

    const idLine = this.nextEntityId();
    const idMid = this.nextEntityId();
    return {
      entities: [
        { kind: 'line', id: idLine, p1: { x: start.u, y: start.v }, p2: { x: end.u, y: end.v } },
        { kind: 'point', id: idMid, x: mid.u, y: mid.v },
      ],
      constraints: [
        { kind: 'midpoint', id: this.nextEntityId(), refs: [idMid, idLine] },
      ],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const mid = anchors[0];
    if (!mid) return;
    const start = { u: 2 * mid.u - cursor.u, v: 2 * mid.v - cursor.v };
    this.addWorldLineString(builder, [start, cursor]);
  }
}

/**
 * 中心矩形（v1.19，Onshape「center rectangle」同构）：对角 2 点 →
 * 4 line（内联端点）+ 1 可见中心 point；自动关系：
 * 4 角 coincident（结构化 start/end）+ 2 parallel + 1 perpendicular + 1 horizontal
 * + 2 对角 midpoint。字面实体计数 5；Onshape 同款自动约束骨架（Tutorial 2 基底）。
 * 角点在草图面局部 (u,v) 轴对齐（矩形工具 v1 无旋转）。
 */
/** 轴对齐矩形草稿（角点 c1/c2 为对角）；供拐角矩形与中心矩形复用。 */
function axisAlignedRectangleDraft(
  c1: SketchPoint2,
  c2: SketchPoint2,
  nextEntityId: () => number,
): SketchShapeDraft | undefined {
  const [a, b, c, d] = rectangleCorners(c1, c2);
  if (Math.abs(a.u - b.u) < 1e-12 || Math.abs(b.v - c.v) < 1e-12) return undefined; // 零宽/零高

  // 角点序列：L1=AB（下） L2=BC（右） L3=CD（上） L4=DA（左）；端点为内联。
  const [lAB, lBC, lCD, lDA] = [
    nextEntityId(), nextEntityId(), nextEntityId(), nextEntityId(),
  ];
  const idCenter = nextEntityId();
  const center = { x: (a.u + c.u) / 2, y: (a.v + c.v) / 2 };
  const entities: SketchEntityDto[] = [
    { kind: 'line', id: lAB, p1: { x: a.u, y: a.v }, p2: { x: b.u, y: b.v } },
    { kind: 'line', id: lBC, p1: { x: b.u, y: b.v }, p2: { x: c.u, y: c.v } },
    { kind: 'line', id: lCD, p1: { x: c.u, y: c.v }, p2: { x: d.u, y: d.v } },
    { kind: 'line', id: lDA, p1: { x: d.u, y: d.v }, p2: { x: a.u, y: a.v } },
    { kind: 'point', id: idCenter, x: center.x, y: center.y },
  ];
  const constraints: SketchConstraintDto[] = [
    { kind: 'coincident', id: nextEntityId(), refs: [{ entity: lAB, part: 'end' }, { entity: lBC, part: 'start' }] },
    { kind: 'coincident', id: nextEntityId(), refs: [{ entity: lBC, part: 'end' }, { entity: lCD, part: 'start' }] },
    { kind: 'coincident', id: nextEntityId(), refs: [{ entity: lCD, part: 'end' }, { entity: lDA, part: 'start' }] },
    { kind: 'coincident', id: nextEntityId(), refs: [{ entity: lDA, part: 'end' }, { entity: lAB, part: 'start' }] },
    { kind: 'parallel', id: nextEntityId(), refs: [lAB, lCD] },
    { kind: 'parallel', id: nextEntityId(), refs: [lBC, lDA] },
    { kind: 'perpendicular', id: nextEntityId(), refs: [lAB, lBC] },
    { kind: 'horizontal', id: nextEntityId(), refs: [lAB] },
    { kind: 'midpoint', id: nextEntityId(), refs: [idCenter, { entity: lAB, part: 'start' }, { entity: lBC, part: 'end' }] },
    { kind: 'midpoint', id: nextEntityId(), refs: [idCenter, { entity: lBC, part: 'start' }, { entity: lCD, part: 'end' }] },
  ];
  return { entities, constraints };
}

export class SketchRectangleTool extends SketchCreateTool {
  public static override toolId = 'Sketch.Rectangle';
  public static override iconSpec = 'icon-rectangle';
  protected readonly sketchKind = 'rectangle';
  /** C2-W04：矩形 v2 批次（4 line 共享四角 + 中心 point/midpoint，轴对齐）。 */
  protected override readonly v2CommitKind = 'rectangle' as const;
  protected readonly requiredPoints = 2;
  protected readonly promptKeys = [
    'partStudio.sketch.create.rectangle.firstPrompt',
    'partStudio.sketch.create.rectangle.nextPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.zeroSize';

  protected createInstance(): SketchCreateTool { return new SketchRectangleTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [c1, c2] = points;
    if (!c1 || !c2) return undefined; // 点数不足（状态机保证 2 点，防御收窄）
    return axisAlignedRectangleDraft(c1, c2, () => this.nextEntityId());
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const a0 = anchors[0];
    if (!a0) return;
    const [a, b, c, d] = rectangleCorners(a0, cursor);
    this.addWorldLineString(builder, [a, b, c, d, a]);
  }
}

/** 中心点矩形：第 1 点=中心，第 2 点=一个角点；对角点由中心反射得到。 */
export class SketchCenterRectangleTool extends SketchCreateTool {
  public static override toolId = 'Sketch.CenterRectangle';
  public static override iconSpec = 'icon-center-rectangle';
  protected readonly sketchKind = 'centerRectangle';
  /** C2-W04：中心矩形 v2 批次（中心对称的四角由中心反射，轴对齐）。 */
  protected override readonly v2CommitKind = 'centerRectangle' as const;
  protected readonly requiredPoints = 2;
  protected readonly promptKeys = [
    'partStudio.sketch.create.centerRectangle.firstPrompt',
    'partStudio.sketch.create.centerRectangle.nextPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.zeroSize';

  protected createInstance(): SketchCreateTool { return new SketchCenterRectangleTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [center, corner] = points;
    if (!center || !corner) return undefined;
    const opposite = { u: 2 * center.u - corner.u, v: 2 * center.v - corner.v };
    return axisAlignedRectangleDraft(opposite, corner, () => this.nextEntityId());
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const center = anchors[0];
    if (!center) return;
    const opposite = { u: 2 * center.u - cursor.u, v: 2 * center.v - cursor.v };
    const [a, b, c, d] = rectangleCorners(opposite, cursor);
    this.addWorldLineString(builder, [a, b, c, d, a]);
  }
}

/** 对齐矩形（3 点）：A/B 定第一边，C 定垂直边的有向高度；不强制轴对齐。 */
export class SketchAlignedRectangleTool extends SketchCreateTool {
  public static override toolId = 'Sketch.AlignedRectangle';
  public static override iconSpec = 'icon-aligned-rectangle';
  protected readonly sketchKind = 'alignedRectangle';
  /** C2-W04：对齐矩形 v2 批次（A/B 定边、C 定有向高度；无中心点）。 */
  protected override readonly v2CommitKind = 'alignedRectangle' as const;
  protected readonly requiredPoints = 3;
  protected readonly promptKeys = [
    'partStudio.sketch.create.alignedRectangle.firstPrompt',
    'partStudio.sketch.create.alignedRectangle.secondPrompt',
    'partStudio.sketch.create.alignedRectangle.thirdPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.zeroSize';

  protected createInstance(): SketchCreateTool { return new SketchAlignedRectangleTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [a, b, c] = points;
    if (!a || !b || !c) return undefined;
    const dx = b.u - a.u;
    const dy = b.v - a.v;
    const length = Math.hypot(dx, dy);
    if (length < 1e-12) return undefined;
    const nx = -dy / length;
    const ny = dx / length;
    const height = (c.u - a.u) * nx + (c.v - a.v) * ny;
    if (Math.abs(height) < 1e-12) return undefined;
    const d = { u: a.u + nx * height, v: a.v + ny * height };
    const e = { u: b.u + nx * height, v: b.v + ny * height };
    const [lAB, lBC, lCD, lDA] = [
      this.nextEntityId(), this.nextEntityId(), this.nextEntityId(), this.nextEntityId(),
    ];
    const entities: SketchEntityDto[] = [
      { kind: 'line', id: lAB, p1: { x: a.u, y: a.v }, p2: { x: b.u, y: b.v } },
      { kind: 'line', id: lBC, p1: { x: b.u, y: b.v }, p2: { x: e.u, y: e.v } },
      { kind: 'line', id: lCD, p1: { x: e.u, y: e.v }, p2: { x: d.u, y: d.v } },
      { kind: 'line', id: lDA, p1: { x: d.u, y: d.v }, p2: { x: a.u, y: a.v } },
    ];
    const constraints: SketchConstraintDto[] = [
      { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: lAB, part: 'end' }, { entity: lBC, part: 'start' }] },
      { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: lBC, part: 'end' }, { entity: lCD, part: 'start' }] },
      { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: lCD, part: 'end' }, { entity: lDA, part: 'start' }] },
      { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: lDA, part: 'end' }, { entity: lAB, part: 'start' }] },
      { kind: 'parallel', id: this.nextEntityId(), refs: [lAB, lCD] },
      { kind: 'parallel', id: this.nextEntityId(), refs: [lBC, lDA] },
      { kind: 'perpendicular', id: this.nextEntityId(), refs: [lAB, lBC] },
    ];
    return { entities, constraints };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const a = anchors[0];
    const b = anchors[1];
    if (!a) return;
    if (!b) {
      this.addWorldLineString(builder, [a, cursor]);
      return;
    }
    const dx = b.u - a.u;
    const dy = b.v - a.v;
    const length = Math.hypot(dx, dy);
    if (length < 1e-12) return;
    const nx = -dy / length;
    const ny = dx / length;
    const height = (cursor.u - a.u) * nx + (cursor.v - a.v) * ny;
    const d = { u: a.u + nx * height, v: a.v + ny * height };
    const e = { u: b.u + nx * height, v: b.v + ny * height };
    this.addWorldLineString(builder, [a, b, e, d, a]);
  }
}

/** 中心点圆：圆心 + 半径点 → 1 point(center) + 1 circle（radius=拖距初值）。 */
export class SketchCenterCircleTool extends SketchCreateTool {
  public static override toolId = 'Sketch.CenterCircle';
  public static override iconSpec = 'icon-circle';
  protected readonly sketchKind = 'circle';
  /** C2-W04：中心点圆 v2 批次（单 circle；center 顶点由服务端分配）。 */
  protected override readonly v2CommitKind = 'circle' as const;
  protected readonly requiredPoints = 2;
  protected readonly promptKeys = [
    'partStudio.sketch.create.circle.firstPrompt',
    'partStudio.sketch.create.circle.nextPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.zeroSize';

  protected createInstance(): SketchCreateTool { return new SketchCenterCircleTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [center, edge] = points;
    if (!center || !edge) return undefined; // 点数不足（状态机保证 2 点，防御收窄）
    const radius = Math.hypot(center.u - edge.u, center.v - edge.v);
    if (radius < 1e-12) return undefined; // 零半径

    const idCircle = this.nextEntityId();
    return {
      entities: [{ kind: 'circle', id: idCircle, center: { x: center.u, y: center.v }, radius }],
      constraints: [],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const [center] = anchors;
    if (!center) return;
    const radius = Math.hypot(center.u - cursor.u, center.v - cursor.v);
    if (radius < 1e-12) return;
    // 局部 z=0 全圆 → 世界化（平面架刚体变换，圆心在草图面上）。
    this.addWorldArc(builder, Arc3d.createXY(toLocal3d(center), radius));
  }
}

/**
 * 周边圆（三点圆，toolId `Sketch.PerimeterCircle`，Onshape 圆飞菜单变体）：
 * 圆上依次拾取三点 → 三点定圆 → 1 circle（不生成圆心点，与 Onshape 三次点样式一致）。
 * 共线/任两点重合 → buildShape undefined（toast 拒收）。
 */
export class SketchPerimeterCircleTool extends SketchCreateTool {
  public static override toolId = 'Sketch.PerimeterCircle';
  public static override iconSpec = 'icon-perimeter-circle';
  protected readonly sketchKind = 'perimeterCircle';
  /** C2-W04：周边圆 v2 批次（三点定圆单 circle；不生成圆心点）。 */
  protected override readonly v2CommitKind = 'perimeterCircle' as const;
  protected readonly requiredPoints = 3;
  protected readonly promptKeys = [
    'partStudio.sketch.create.perimeterCircle.firstPrompt',
    'partStudio.sketch.create.perimeterCircle.secondPrompt',
    'partStudio.sketch.create.perimeterCircle.thirdPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.colinearCircle';

  protected createInstance(): SketchCreateTool { return new SketchPerimeterCircleTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [a, b, c] = points;
    if (!a || !b || !c) return undefined;
    const circle = this._circleFrom3Points(a, b, c);
    if (!circle) return undefined;
    return {
      entities: [{
        kind: 'circle',
        id: this.nextEntityId(),
        center: { x: circle.center.u, y: circle.center.v },
        radius: circle.radius,
      }],
      constraints: [],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const a = anchors[0];
    if (!a) return;
    if (anchors.length === 1) {
      this.addWorldLineString(builder, [a, cursor]);
      return;
    }
    const b = anchors[1];
    if (!b) return;
    const circle = this._circleFrom3Points(a, b, cursor);
    if (circle) this.addWorldArc(builder, Arc3d.createXY(toLocal3d(circle.center), circle.radius));
    else this.addWorldLineString(builder, [a, b, cursor]); // 共线候选：折线提示（提交同形判退）
  }

  /** 三点定圆（局部 z=0 面内）：任两点重合/共线 → undefined。 */
  private _circleFrom3Points(a: SketchPoint2, b: SketchPoint2, c: SketchPoint2): { center: SketchPoint2; radius: number } | undefined {
    const pa = toLocal3d(a); const pb = toLocal3d(b); const pc = toLocal3d(c);
    if (pa.isAlmostEqual(pb) || pb.isAlmostEqual(pc) || pa.isAlmostEqual(pc)) return undefined;
    const curve = Arc3d.createCircularStartMiddleEnd(pa, pb, pc);
    if (!(curve instanceof Arc3d)) return undefined; // 共线 → LineString3d 退化
    const radius = curve.vector0.magnitude();
    if (radius < 1e-12) return undefined;
    return { center: { u: curve.center.x, v: curve.center.y }, radius };
  }
}

/**
 * 正多边形基类（Onshape 多边形飞菜单两变体共享，2026-11-09）。
 *
 * 交互：圆心 → 构造圆半径点 → （键盘输入边数 3–50）→ Enter 或第三次点击完成。
 * 实体：1 条 construction 构造圆（显示）+ N 条内联端点线；约束：相邻端点
 * coincident + 全边 equal + N 个外角 angle(2π/N)。默认 6 边。
 * 构造圆尚未与多边形建立求解约束（尺寸编辑联动后续切片）。
 */
export abstract class SketchPolygonTool extends SketchCreateTool {
  protected abstract readonly polygonMode: PolygonMode;
  protected readonly requiredPoints = 3;
  protected readonly promptKeys = [
    'partStudio.sketch.create.polygon.firstPrompt',
    'partStudio.sketch.create.polygon.nextPrompt',
    'partStudio.sketch.create.polygon.sidesPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.polygonDegenerate';

  private _sides = POLYGON_DEFAULT_SIDES;
  private _digitBuffer = '';

  protected get sideCount(): number { return this._sides; }

  /** C2-W04：v2 多边形批次使用当前键盘输入的边数（3..50，本地再校验）。 */
  protected override v2PolygonSideCount(): number { return this._sides; }

  protected override stageHint(): string {
    const base = super.stageHint();
    return this.anchorPoints.length >= 2 ? `${base} (${this._sides})` : base;
  }

  /**
   * 键盘边数输入（Onshape 帮助页：半径点后直接输入数字；范围 3–50）。
   * Enter 提交；Backspace 复位默认 6。未到半径点时不拦截按键（保留快捷键）。
   */
  public override async onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<EventHandled> {
    if (!wentDown || this.anchorPoints.length < 2) return EventHandled.No;
    if (/^[0-9]$/.test(ev.key)) {
      ev.preventDefault();
      const candidate = (this._digitBuffer + ev.key).slice(-2);
      const parsed = Number(candidate);
      if (Number.isInteger(parsed) && parsed >= POLYGON_MIN_SIDES && parsed <= POLYGON_MAX_SIDES) {
        this._sides = parsed;
        this._digitBuffer = candidate;
      } else {
        this._sides = Math.min(POLYGON_MAX_SIDES, Math.max(POLYGON_MIN_SIDES, Number(ev.key)));
        this._digitBuffer = ev.key;
      }
      this.refreshFeedback();
      return EventHandled.Yes;
    }
    if (ev.key === 'Backspace') {
      ev.preventDefault();
      this._digitBuffer = '';
      this._sides = POLYGON_DEFAULT_SIDES;
      this.refreshFeedback();
      return EventHandled.Yes;
    }
    if (ev.key === 'Enter') {
      // 阻止浏览器把 Enter 变成焦点按钮（飞菜单箭头）的默认 click——否则菜单会
      // 在提交后重新展开并挡住草图完成按钮（2026-11-09 真栈实测）。
      ev.preventDefault();
      await this.commitAnchors([...this.anchorPoints]);
      return EventHandled.Yes;
    }
    return EventHandled.No;
  }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [center, radiusPoint] = points;
    if (!center || !radiusPoint) return undefined;
    const polygon = regularPolygonVertices(center, radiusPoint, this._sides, this.polygonMode);
    if (!polygon) return undefined;

    const circleId = this.nextEntityId();
    const entities: SketchEntityDto[] = [{
      kind: 'circle', id: circleId,
      center: { x: center.u, y: center.v }, radius: polygon.constructionRadius,
      construction: true,
    }];
    const lineIds: number[] = [];
    for (let k = 0; k < this._sides; k++) {
      const lineId = this.nextEntityId();
      lineIds.push(lineId);
      const a = polygon.vertices[k]!;
      const b = polygon.vertices[(k + 1) % this._sides]!;
      entities.push({ kind: 'line', id: lineId, p1: { x: a.u, y: a.v }, p2: { x: b.u, y: b.v } });
    }
    const constraints: SketchConstraintDto[] = [];
    for (let k = 0; k < this._sides; k++) {
      constraints.push({
        kind: 'coincident', id: this.nextEntityId(),
        refs: [
          { entity: lineIds[k]!, part: 'end' },
          { entity: lineIds[(k + 1) % this._sides]!, part: 'start' },
        ],
      });
    }
    for (let k = 1; k < this._sides; k++) {
      constraints.push({ kind: 'equal', id: this.nextEntityId(), refs: [lineIds[0]!, lineIds[k]!] });
    }
    const turn = (2 * Math.PI) / this._sides;
    for (let k = 0; k < this._sides; k++) {
      constraints.push({
        kind: 'angle', id: this.nextEntityId(), value: turn,
        refs: [lineIds[k]!, lineIds[(k + 1) % this._sides]!],
      });
    }
    return { entities, constraints };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const center = anchors[0];
    if (!center) return;
    if (anchors.length === 1) {
      this.addWorldLineString(builder, [center, cursor]);
      return;
    }
    const radiusPoint = anchors[1];
    if (!radiusPoint) return;
    const polygon = regularPolygonVertices(center, radiusPoint, this._sides, this.polygonMode);
    if (!polygon) return;
    const loop = [...polygon.vertices, polygon.vertices[0]!];
    this.addWorldLineString(builder, loop);
    this.addWorldArc(builder, Arc3d.createXY(toLocal3d(center), polygon.constructionRadius));
  }
}

/** Onshape「Inscribed polygon」（内切多边形）：构造圆在多边形内、与各边相切。 */
export class SketchInscribedPolygonTool extends SketchPolygonTool {
  public static override toolId = 'sketchInscribedPolygon';
  public static override iconSpec = 'icon-polygon';
  protected readonly polygonMode = 'inscribed' as const;
  protected override readonly sketchKind = 'polygonInscribed' as const;
  /** C2-W04：内切多边形 v2 批次（构造圆 + N 共享顶点 line + equal/angle）。 */
  protected override readonly v2CommitKind = 'polygonInscribed' as const;
  protected createInstance(): SketchCreateTool { return new SketchInscribedPolygonTool(); }
}

/** Onshape「Circumscribed polygon」（外切多边形）：多边形在构造圆内、圆过各顶点。 */
export class SketchCircumscribedPolygonTool extends SketchPolygonTool {
  public static override toolId = 'sketchCircumscribedPolygon';
  public static override iconSpec = 'icon-polygon';
  protected readonly polygonMode = 'circumscribed' as const;
  protected override readonly sketchKind = 'polygonCircumscribed' as const;
  /** C2-W04：外切多边形 v2 批次（构造圆 + N 共享顶点 line + equal/angle）。 */
  protected override readonly v2CommitKind = 'polygonCircumscribed' as const;
  protected createInstance(): SketchCreateTool { return new SketchCircumscribedPolygonTool(); }
}

/** 中心点圆弧：圆心 → 起点（定半径）→ 终点（定扫角）。 */
export class SketchCenterArcTool extends SketchCreateTool {
  public static override toolId = 'Sketch.CenterArc';
  public static override iconSpec = 'icon-center-arc';
  protected readonly sketchKind = 'centerArc';
  /** C2-W04：圆心弧 v2 批次（与 v1 同一半径/扫角公式；单 arc，无约束）。 */
  protected override readonly v2CommitKind = 'centerArc' as const;
  protected readonly requiredPoints = 3;
  protected readonly promptKeys = [
    'partStudio.sketch.create.centerArc.firstPrompt',
    'partStudio.sketch.create.centerArc.secondPrompt',
    'partStudio.sketch.create.centerArc.thirdPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.colinearArc';

  protected createInstance(): SketchCreateTool { return new SketchCenterArcTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [center, start, end] = points;
    if (!center || !start || !end) return undefined;
    const radius = Math.hypot(start.u - center.u, start.v - center.v);
    if (radius < 1e-12) return undefined;
    const startAngle = Math.atan2(start.v - center.v, start.u - center.u);
    const endAngle = Math.atan2(end.v - center.v, end.u - center.u);
    let sweep = endAngle - startAngle;
    while (sweep <= -Math.PI) sweep += Math.PI * 2;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    if (Math.abs(sweep) < 1e-9) return undefined;
    return {
      entities: [{
        kind: 'arc',
        id: this.nextEntityId(),
        center: { x: center.u, y: center.v },
        radius,
        startAngle,
        sweepAngle: sweep,
      }],
      constraints: [],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const center = anchors[0];
    if (!center) return;
    if (anchors.length === 1) {
      const radius = Math.hypot(cursor.u - center.u, cursor.v - center.v);
      if (radius > 1e-12) this.addWorldArc(builder, Arc3d.createXY(toLocal3d(center), radius));
      return;
    }
    const start = anchors[1];
    if (!start) return;
    const radius = Math.hypot(start.u - center.u, start.v - center.v);
    if (radius < 1e-12) return;
    const startAngle = Math.atan2(start.v - center.v, start.u - center.u);
    const endAngle = Math.atan2(cursor.v - center.v, cursor.u - center.u);
    let sweep = endAngle - startAngle;
    while (sweep <= -Math.PI) sweep += Math.PI * 2;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    if (Math.abs(sweep) < 1e-9) return;
    this.addWorldArc(builder, Arc3d.createXY(toLocal3d(center), radius, AngleSweep.createStartSweepRadians(startAngle, sweep)));
  }
}

/**
 * 3 点圆弧：起点 → 终点 → 弧上点 → 1 point(center) + 1 arc
 * （center/radius/startAngle/sweepAngle 前端三点定圆换算落 DTO——契约 v1.6
 * arc 变体，角度弧度制；换算用 Arc3d.createCircularStartMiddleEnd，
 * 共线时其退化为 LineString3d → 判退拒收）。
 */
export class SketchArc3PointTool extends SketchCreateTool {
  public static override toolId = 'Sketch.Arc3Point';
  public static override iconSpec = 'icon-arc';
  protected readonly sketchKind = 'arc';
  /** C2-W04：三点弧 v2 批次（与 v1 同一三点定圆/手性换算；单 arc，无约束）。 */
  protected override readonly v2CommitKind = 'arc3Point' as const;
  protected readonly requiredPoints = 3;
  protected readonly promptKeys = [
    'partStudio.sketch.create.arc.firstPrompt',
    'partStudio.sketch.create.arc.nextPrompt',
    'partStudio.sketch.create.arc.thirdPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.colinearArc';

  protected createInstance(): SketchCreateTool { return new SketchArc3PointTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [start, end, onArc] = points;
    if (!start || !end || !onArc) return undefined; // 点数不足（状态机保证 3 点，防御收窄）
    const arc = this._arcFrom3Points(start, end, onArc);
    if (!arc) return undefined; // 共线/任两点重合退化

    const idArc = this.nextEntityId();
    return {
      entities: [{
        kind: 'arc',
        id: idArc,
        center: { x: arc.center.x, y: arc.center.y },
        radius: arc.radius,
        startAngle: arc.startAngle,
        sweepAngle: arc.sweepAngle,
      }],
      constraints: [],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const a0 = anchors[0];
    if (!a0) return;
    if (anchors.length === 1) {
      // 仅有起点：直线段导引（起点→光标）。
      this.addWorldLineString(builder, [a0, cursor]);
      return;
    }
    const a1 = anchors[1];
    if (!a1) return;
    // 起点+终点已锚：弧经起点→光标（弧上点候选）→终点。
    const world = this.tryWorldArc3Point(a0, cursor, a1);
    if (world) {
      builder.addArc(world, false, false);
    } else {
      // 共线候选：三点折线提示（提交时同形判退）。
      this.addWorldLineString(builder, [a0, cursor, a1]);
    }
  }

  /**
   * 三点定圆（局部 z=0 面内）：起点/终点/弧上点 → center/radius/startAngle/sweepAngle。
   * startAngle=圆心→起点向量相对局部 x 轴的方位角（atan2，弧度制）；
   * sweepAngle=经弧上点方向的**有符号**扫角（正=逆时针、负=顺时针）——
   * createCircularStartMiddleEnd 的 sweep 恒正，方向由弧平面法线决定；草图局部
   * 坐标系固定 +z 逆时针，法线为 -z 时必须翻转符号，否则弧落到镜像的另一侧。
   */
  private _arcFrom3Points(
    start: SketchPoint2,
    end: SketchPoint2,
    onArc: SketchPoint2,
  ): { center: { x: number; y: number }; radius: number; startAngle: number; sweepAngle: number } | undefined {
    // 元组化（各位 Point3d 类型确定，索引不再 undefined-able）。
    const pts: [Point3d, Point3d, Point3d] = [toLocal3d(start), toLocal3d(onArc), toLocal3d(end)];
    if (pts[0].isAlmostEqual(pts[1]) || pts[1].isAlmostEqual(pts[2]) || pts[0].isAlmostEqual(pts[2])) {
      return undefined; // 任两点重合退化
    }
    const curve = Arc3d.createCircularStartMiddleEnd(pts[0], pts[1], pts[2]);
    if (!(curve instanceof Arc3d)) return undefined; // 共线 → LineString3d 退化
    const vector0 = curve.vector0; // 圆心→起点（构造保证 sweep 起点=pointA=start）
    const vector90 = curve.vector90; // 圆弧参数系 y 轴（与 vector0 一起定法线手性）
    // 法线 z 分量符号=局部 +z 视角下的扫向：-z 表示顺时针，DTO 记为负扫角。
    const normalZ = vector0.x * vector90.y - vector0.y * vector90.x;
    return {
      center: { x: curve.center.x, y: curve.center.y },
      radius: vector0.magnitude(),
      startAngle: Math.atan2(vector0.y, vector0.x),
      sweepAngle: normalZ < 0 ? -curve.sweep.sweepRadians : curve.sweep.sweepRadians,
    };
  }
}

/**
 * 精确三次贝塞尔样条（Tutorial 2 v1.19）：4 次确定性拾取——
 * 起点 → 终点 → 起点控制点（P1）→ 终点控制点（P2）。
 * 实体保持 1 条 spline（fitPoints 2 + controlPoints 4，与 Onshape 隐式子元素同计数）；
 * 两条 fit↔endpoint 恒真 coincident 与 Onshape 自动关系同构（不占额外可见实体）。
 * 与相邻曲线的 coincident/tangent 由约束工具补，不在创建时猜测。
 *
 * C2-W04 SPLINE（2026-12-09，default off）：同一 toolId 在 active v2 design +
 * `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` 时切换为 v2
 * 多点拟合样条创建——单击逐点、双击/右键结束，一次 `applyV2Edit` 单个
 * `createEntity` fitSpline（open/natural，无端点导数）；批次/失败码/预览采样
 * 复用 K10 `sketch-fit-spline-logic.ts`，不注册 `Sketch.FitSpline`。v1 design /
 * editor off·shadow / v2 mode off 时下述 4 点 v1 路径逐字不变。
 * Bezier（`Sketch.Bezier`）与 gated 的 `sketchSplineControlPoints` 无 v2 kind，
 * v2 设计上由 legacy 写门零写阻断，绝不静默画成 fitSpline。
 */
export class SketchSplineTool extends SketchCreateTool {
  public static override toolId = 'Sketch.Spline';
  public static override iconSpec = 'icon-spline';
  protected readonly sketchKind = 'spline';
  /** C2-W04 SPLINE：v2 多点 fitSpline 写路径（同一 toolId，无新注册）。 */
  protected override readonly v2CommitKind = 'spline' as const;
  protected readonly requiredPoints = 4;
  protected readonly promptKeys = [
    'partStudio.sketch.create.spline.firstPrompt',
    'partStudio.sketch.create.spline.secondPrompt',
    'partStudio.sketch.create.spline.thirdPrompt',
    'partStudio.sketch.create.spline.fourthPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.splineDegenerate';

  /** v2 提交在途守卫（双击/右键重入）。 */
  private _v2Committing = false;
  /** v2 光标视口坐标（反馈覆盖层定位；纯显示）。 */
  private _v2CursorView?: { x: number; y: number };
  /** v2 反馈签名（避免同一位置重复触发 React 渲染）。 */
  private _v2FeedbackSignature = '';

  protected createInstance(): SketchCreateTool { return new SketchSplineTool(); }

  /** 安装时分派计划：`v1` 保持 4 点 v1 交互；`v2`/`blocked` 走多点 fitSpline。 */
  private get _v2FitSplineActive(): boolean {
    return this._v2Plan !== undefined && this._v2Plan.kind !== 'v1';
  }

  /** v2 阶段提示（0/1/2+ 拟合点；i18n 键与 K10 同源）。 */
  protected override stageHint(): string {
    if (this._v2FitSplineActive)
      return this._t(splineFitStagePromptKey(this._anchors.length));
    return super.stageHint();
  }

  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    if (!this._v2FitSplineActive) return;
    this._v2CursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishV2Feedback();
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (!this._v2FitSplineActive) return super.onDataButtonDown(ev);

    if (this._v2WriteTargetChanged()) {
      this._notifySpline(this._t(sketchFitSplineWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return EventHandled.Yes;
    }
    // Onshape：双击结束（双击的第一击已落点；双击事件本身不再追加点）。
    if (ev.isDoubleClick) {
      if (this._anchors.length >= 2) {
        await this._finishV2();
      } else if (this._anchors.length > 0) {
        this._notifySpline(
          this._t('partStudio.sketch.create.toasts.fitSplineTooFewPoints'),
          OutputMessagePriority.Error,
        );
        this._cancelV2Draft();
      }
      return EventHandled.No;
    }
    const local = pickSketchPlaneLocal(ev, this.sketchPlaneFrame);
    if (!Number.isFinite(local.u) || !Number.isFinite(local.v)) {
      this._notifySpline(
        this._t('partStudio.sketch.create.toasts.fitSplineInvalidPoint'),
        OutputMessagePriority.Error,
      );
      return EventHandled.Yes;
    }
    const last = this._anchors[this._anchors.length - 1];
    if (last !== undefined && last.u === local.u && last.v === local.v) {
      this._notifySpline(
        this._t('partStudio.sketch.create.toasts.fitSplineDuplicatePoints'),
        OutputMessagePriority.Error,
      );
      return EventHandled.Yes;
    }
    if (this._anchors.length >= FIT_SPLINE_MAX_POINTS) {
      this._notifySpline(
        this._t('partStudio.sketch.create.toasts.fitSplineTooManyPoints'),
        OutputMessagePriority.Error,
      );
      return EventHandled.Yes;
    }
    this._anchors.push(local);
    this._v2CursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishV2Feedback();
    IModelApp.notifications.outputPrompt(this.stageHint());
    this._invalidateV2View();
    return EventHandled.No;
  }

  /** Dynamics：v2 只画 shared A1 采样曲线 + 拟合点标记（A1 拒绝时只画引导折线）。 */
  public override onDynamicFrame(ev: BeButtonEvent, context: DynamicsContext): void {
    if (!this._v2FitSplineActive) {
      super.onDynamicFrame(ev, context);
      return;
    }
    const frame = this.sketchPlaneFrame;
    const cursor = pickSketchPlaneLocal(ev, frame);
    this._v2CursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    this._publishV2Feedback();

    const previewPoints = [...this._anchors];
    if (Number.isFinite(cursor.u) && Number.isFinite(cursor.v)) {
      const last = previewPoints[previewPoints.length - 1];
      if (last === undefined || last.u !== cursor.u || last.v !== cursor.v)
        previewPoints.push(cursor);
    }
    if (previewPoints.length === 0) return;

    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
    const sampled = previewPoints.length >= 2 ? sampleFitSplinePreview(previewPoints) : undefined;
    if (sampled !== undefined) {
      builder.addLineString(sampled.map((point) => frame.toWorld(point)));
    } else if (previewPoints.length >= 2) {
      // A1 拒绝（重复点/非有限/奇异）：只画拟合点引导折线，绝不冒充曲线。
      builder.addLineString(previewPoints.map((point) => frame.toWorld(point)));
    }
    context.addGraphic(builder.finish());

    const markers = context.createGraphic({ type: GraphicType.WorldOverlay });
    markers.setSymbology(ColorDef.black, ColorDef.black, 1, LinePixels.Solid);
    for (const anchor of this._anchors) {
      markers.addLineString([
        frame.toWorld({ u: anchor.u - V2_FIT_MARKER_HALF, v: anchor.v }),
        frame.toWorld({ u: anchor.u + V2_FIT_MARKER_HALF, v: anchor.v }),
      ]);
      markers.addLineString([
        frame.toWorld({ u: anchor.u, v: anchor.v - V2_FIT_MARKER_HALF }),
        frame.toWorld({ u: anchor.u, v: anchor.v + V2_FIT_MARKER_HALF }),
      ]);
    }
    context.addGraphic(markers.finish());
  }

  public override async onResetButtonUp(ev: BeButtonEvent): Promise<EventHandled> {
    if (!this._v2FitSplineActive) return super.onResetButtonUp(ev);
    if (this._anchors.length >= 2) {
      // 右键 Confirm spline：结束于当前已放拟合点（光标点不追加），一次提交。
      await this._finishV2();
      return EventHandled.Yes;
    }
    if (this._anchors.length > 0) {
      // 不足 2 点：右键取消当前候选（零写，工具保持存活）。
      this._cancelV2Draft();
      return EventHandled.Yes;
    }
    return EventHandled.Yes;
  }

  public override async onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<EventHandled> {
    if (!this._v2FitSplineActive) return super.onKeyTransition(wentDown, ev);
    if (!wentDown || ev.ctrlKey || ev.metaKey || ev.altKey) return EventHandled.No;
    if (ev.key === 'Escape') {
      if (this._anchors.length > 0) {
        this._cancelV2Draft();
        return EventHandled.Yes;
      }
      return EventHandled.No;
    }
    return EventHandled.No;
  }

  public override async onCleanup(): Promise<void> {
    this._v2Committing = false;
    this._v2CursorView = undefined;
    this._v2FeedbackSignature = '';
    await super.onCleanup();
  }

  /**
   * v2 结束提交：一次 `applyV2Edit`（K10 单 createEntity fitSpline）。本地/
   * 服务端失败零写且**保留全部拟合点**可重试；成功清空并保持工具存活。
   * v1 分派（设计退回 v1/系统消失）本地 fail-closed，绝不回退 legacy 写入。
   */
  private async _finishV2(): Promise<void> {
    if (this._v2Committing) return;
    const points = [...this._anchors];
    if (points.length < 2) {
      this._notifySpline(
        this._t('partStudio.sketch.create.toasts.fitSplineTooFewPoints'),
        OutputMessagePriority.Error,
      );
      this._cancelV2Draft();
      return;
    }
    if (this._v2WriteTargetChanged()) {
      this._notifySpline(this._t(sketchFitSplineWriteTargetChanged().messageKey), OutputMessagePriority.Error);
      await this.exitTool();
      return;
    }

    this._v2Committing = true;
    try {
      const dispatch = await attemptSketchV2ShapeCommit({
        kind: 'spline',
        system: getSketchSystem() as SketchV2WriteSystem | undefined,
        activeSketchId: usePartStudioStore.getState().sketch.activeSketchId,
        pinnedSketchId: this.pinnedSketchId,
        pickedFrame: this.sketchPlaneFrame,
        commit: (context) => commitSketchSplineV2({
          system: context.system,
          activeSketchId: context.activeSketchId,
          points,
          entityClass: usePartStudioStore.getState().sketch.constructionMode ? 'construction' : 'normal',
        }),
        callbacks: {
          notifyFailure: (failure) => this._notifySpline(this._t(failure.messageKey), OutputMessagePriority.Error),
          notifyError: (message) => this._notifySpline(message, OutputMessagePriority.Error),
          writeTargetChanged: async () => {
            this._anchors = [];
            await this.exitTool();
          },
          // 失败零写：保留全部拟合点，用户可直接重试（不按坐标猜测/不清草稿）。
          failed: () => this._publishV2Feedback(),
          succeeded: () => {
            this._anchors = [];
            this._publishV2Feedback();
            this._invalidateV2View();
          },
        },
      });
      if (dispatch === 'v1') {
        // 安装后的设计已退回 v1（或系统消失）：不得把 v2 多点草稿写进 legacy。
        this._notifySpline(
          this._t(sketchFitSplineWriteTargetChanged().messageKey),
          OutputMessagePriority.Error,
        );
        this._publishV2Feedback();
      }
    } catch (error) {
      this._notifySpline(
        error instanceof Error ? error.message : String(error),
        OutputMessagePriority.Error,
      );
    } finally {
      this._v2Committing = false;
    }
  }

  /** v2 取消当前候选：清拟合点、零写；工具保持存活。 */
  private _cancelV2Draft(): void {
    this._anchors = [];
    this._publishV2Feedback();
    IModelApp.notifications.outputPrompt(this.stageHint());
    this._invalidateV2View();
  }

  private _v2WriteTargetChanged(): boolean {
    const pinned = this.pinnedSketchId;
    if (pinned === undefined) return false;
    return usePartStudioStore.getState().sketch.activeSketchId !== pinned;
  }

  private _publishV2Feedback(): void {
    const hint = this.stageHint();
    const count = this._anchors.length;
    const cursor = this._v2CursorView;
    const cursorKey = cursor ? `${Math.round(cursor.x)},${Math.round(cursor.y)}` : '-1,-1';
    const signature = `${hint}|${count}|${cursorKey}`;
    if (signature === this._v2FeedbackSignature) return;
    this._v2FeedbackSignature = signature;
    publishSketchToolFeedback({
      toolId: SketchSplineTool.toolId,
      ...(hint ? { hint } : {}),
      measures: [{ labelKey: 'partStudio.sketch.live.fitPoints', value: String(count) }],
      ...(cursor ? { cursor } : {}),
    });
  }

  private _invalidateV2View(): void {
    IModelApp.viewManager?.selectedView?.invalidateScene();
  }

  private _notifySpline(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [p0, p3, c1, c2] = points;
    if (!p0 || !p3 || !c1 || !c2) return undefined;
    if (Math.hypot(p0.u - p3.u, p0.v - p3.v) < 1e-12) return undefined; // 端点重合退化
    if (Math.hypot(p0.u - c1.u, p0.v - c1.v) < 1e-12 || Math.hypot(p3.u - c2.u, p3.v - c2.v) < 1e-12) return undefined; // 零切向退化

    const idSpline = this.nextEntityId();
    return {
      entities: [{
        kind: 'spline', id: idSpline,
        fitPoints: [{ x: p0.u, y: p0.v }, { x: p3.u, y: p3.v }],
        controlPoints: [
          { x: p0.u, y: p0.v },
          { x: c1.u, y: c1.v },
          { x: c2.u, y: c2.v },
          { x: p3.u, y: p3.v },
        ],
        periodic: false,
      }],
      // Onshape 自动关系：样条端点 ≡ 对应拟合点（恒真行，保留可见约束计数）。
      constraints: [
        { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: idSpline, part: 'start' }, { entity: idSpline, part: 'point', index: 0 }] },
        { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: idSpline, part: 'end' }, { entity: idSpline, part: 'point', index: 1 }] },
      ],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const p0 = anchors[0];
    if (!p0) return;
    if (anchors.length === 1) {
      this.addWorldLineString(builder, [p0, cursor]);
      return;
    }
    const p3 = anchors[1];
    if (!p3) return;
    if (anchors.length === 2) {
      this.addWorldLineString(builder, [p0, p3]);
      return;
    }
    const c1 = anchors[2];
    if (!c1) return;
    // 预览用折线采样（非提交几何；提交为精确 Bezier controlPoints）。
    const curve = BezierCurve3d.create([toLocal3d(p0), toLocal3d(c1), toLocal3d(cursor), toLocal3d(p3)]);
    if (!curve) return;
    const pts: SketchPoint2[] = [];
    for (let i = 0; i <= 32; i++) {
      const q = curve.fractionToPoint(i / 32);
      pts.push({ u: q.x, v: q.y });
    }
    this.addWorldLineString(builder, pts);
  }
}

/** 贝塞尔曲线：4 个控制点按 P0→P3 顺序点击（Onshape 样条飞菜单 Bezier）。 */
export class SketchBezierTool extends SketchCreateTool {
  public static override toolId = 'Sketch.Bezier';
  public static override iconSpec = 'icon-bezier';
  protected readonly sketchKind = 'bezier';
  protected readonly requiredPoints = 4;
  protected readonly promptKeys = [
    'partStudio.sketch.create.bezier.firstPrompt',
    'partStudio.sketch.create.bezier.secondPrompt',
    'partStudio.sketch.create.bezier.thirdPrompt',
    'partStudio.sketch.create.bezier.fourthPrompt',
  ] as const;
  protected readonly degenerateToastKey = 'partStudio.sketch.create.toasts.splineDegenerate';

  protected createInstance(): SketchCreateTool { return new SketchBezierTool(); }

  protected buildShape(points: SketchPoint2[]): SketchShapeDraft | undefined {
    const [p0, p1, p2, p3] = points;
    if (!p0 || !p1 || !p2 || !p3) return undefined;
    if (Math.hypot(p0.u - p3.u, p0.v - p3.v) < 1e-12) return undefined; // 端点重合退化
    const idSpline = this.nextEntityId();
    return {
      entities: [{
        kind: 'spline', id: idSpline,
        fitPoints: [{ x: p0.u, y: p0.v }, { x: p3.u, y: p3.v }],
        controlPoints: [
          { x: p0.u, y: p0.v }, { x: p1.u, y: p1.v },
          { x: p2.u, y: p2.v }, { x: p3.u, y: p3.v },
        ],
        periodic: false,
      }],
      constraints: [
        { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: idSpline, part: 'start' }, { entity: idSpline, part: 'point', index: 0 }] },
        { kind: 'coincident', id: this.nextEntityId(), refs: [{ entity: idSpline, part: 'end' }, { entity: idSpline, part: 'point', index: 1 }] },
      ],
    };
  }

  protected buildPreview(anchors: SketchPoint2[], cursor: SketchPoint2, builder: GraphicBuilder): void {
    const p0 = anchors[0];
    if (!p0) return;
    if (anchors.length < 3) {
      this.addWorldLineString(builder, [...anchors, cursor]);
      return;
    }
    const [p1, p2] = [anchors[1]!, anchors[2]!];
    const curve = BezierCurve3d.create([toLocal3d(p0), toLocal3d(p1), toLocal3d(p2), toLocal3d(cursor)]);
    if (!curve) return;
    const pts: SketchPoint2[] = [];
    for (let i = 0; i <= 32; i++) {
      const q = curve.fractionToPoint(i / 32);
      pts.push({ u: q.x, v: q.y });
    }
    this.addWorldLineString(builder, pts);
  }
}

/**
 * C13 产品注册 build-time 门（Owner 2026-12-09 D-C13-1 **B 条件注册**）。
 *
 * 仅当同一时刻 `VITE_SKETCH_V2_EDITOR=enforce` **且** `VITE_SKETCH_V2_MODE≠off`
 * 才把 `Sketch.Conic` 加入注册表；缺省/非法 env、编辑器 off/shadow、v2 读面 off
 * 一律不注册（默认 Vite 构建不注册）。本门只是把工具放进 `IModelApp.tools`，
 * **不是**能力启用：`sketchConic` capability 在 C 条件（rho/Region/约束/证据/CCB）
 * 满足前仍 gated；工具自身 post-install 前置门（v2 mode / editor enforce /
 * 活动 v2 design / 写目标 pin）保持 fail-closed。
 */
export function shouldRegisterSketchConicTool(
  editorMode: SketchV2EditorMode = resolveSketchV2EditorMode().mode,
  v2Mode: SketchV2Mode = resolveSketchV2Mode().mode,
): boolean {
  return editorMode === 'enforce' && v2Mode !== 'off';
}

/**
 * 注册草图绘制工具（M6-a T5 + v1.19 spline；幂等——模块级 flag）。
 * 注册点=PartStudioPage 工具注册编排（ensureEditTools 之后同 try 块，失败同面
 * 呈现）；不放 viewer 注册表——viewer 不反向依赖 app 模块
 * （register-edit-tools.ts 头注挂账的「鲁班草图链绘制 3 件」由本函数收口，
 * arc 为 M6-a 新增第 4 件）。
 *
 * `Sketch.Conic`（C13-W1）走同一注册编排的条件分支（`shouldRegisterSketchConicTool`）；
 * 默认构建不注册，capability 仍 gated，不构成产品启用/CCB。
 */
let sketchToolsRegistered = false;
export function registerSketchTools(): void {
  if (sketchToolsRegistered) return;
  IModelApp.tools.register(SketchLineTool);
  IModelApp.tools.register(SketchMidlineTool);
  IModelApp.tools.register(SketchRectangleTool);
  IModelApp.tools.register(SketchCenterRectangleTool);
  IModelApp.tools.register(SketchAlignedRectangleTool);
  IModelApp.tools.register(SketchCenterCircleTool);
  IModelApp.tools.register(SketchPerimeterCircleTool);
  IModelApp.tools.register(SketchInscribedPolygonTool);
  IModelApp.tools.register(SketchCircumscribedPolygonTool);
  IModelApp.tools.register(SketchArc3PointTool);
  IModelApp.tools.register(SketchCenterArcTool);
  IModelApp.tools.register(SketchSplineTool);
  IModelApp.tools.register(SketchBezierTool);
  // C13 条件注册（build-time 门；默认构建不进入）。
  if (shouldRegisterSketchConicTool()) {
    IModelApp.tools.register(SketchConicTool);
  }
  sketchToolsRegistered = true;
}

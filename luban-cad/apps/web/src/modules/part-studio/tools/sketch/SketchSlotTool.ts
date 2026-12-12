/**
 * 草图槽（toolId `Sketch.Slot`，ADR-0022 S2 首切片，2026-11-19 live 探针）。
 *
 * live 交互（私有 `ui-evidence/slot-probe-20261119/`、`slot-chain-20261119/`、
 * `slot-variants-20261120/`）：
 * - 入口在「偏移 ▾」第二项「槽」。
 * - 无预选：直接点击一条直线或圆弧 → 槽预览；Enter 或再次点击提交。
 * - 有预选（框选/Ctrl 叠加）：单条直线/圆弧，或相连直线链 → 工具激活即预览。
 * - 默认宽 Ø20（mm 文档）；原中线保留；宽度尺寸可在提交后双击 Ø 标签修改。
 *
 * 范围（S2 单线 + S2b 链 + S2c 圆弧 + S2e/f 整圆/闭合环 + S2i 多独立线 +
 * S2h 线/弧混合链 + S2j 凹环 + S2m 单毂分支链，ADR-0022 §2.3–§2.11、ADR-0023）：
 * **单条直线**、**单条开放圆弧**（同心偏移弧 + 半圆帽 + 单 Ø）、**开放/闭合、
 * 无分支的 line 链与 line+arc 混合开放链**（开放=端帽+外侧圆角+内侧交点/斜接；
 * 混合链按接缝逐角判定；闭合=无端帽、外侧圆角/内侧斜接、凸/凹多边形均支持、
 * 单一 Ø）、**整圆中线**（同心圆 R±w/2、无帽、**线性**宽度尺寸）、**多条互不
 * 相连直线**（每条线一个槽，全部帽共享同一个 Ø）以及**单毂分支链**（≥3 条线
 * 共点、相邻缺口 <180°：各条 stadium 的并集轮廓——尖端半圆帽 + 毂部相邻偏移线
 * 斜接，单一 Ø）。整圆/闭合环走 `slotWidth`（concentric/ring），其余槽走单个
 * diameter；改宽度会同时驱动所有受控轮廓。多毂树状分支、弧参与的分支、自交
 * 闭合环、混合「部分连通+部分独立」、圆弧参与的独立多曲线、闭合混合链（含弧）
 * 暂不支持（诚实拒收）。
 *
 * 基建复用 SketchOffsetTool：AccuSnap 取点 + 草图平面架 + Dynamics 预览 +
 * applyUpdate 乐观整体覆写 + id 播种/回滚 + 分阶段提示。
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
import type { SketchDto, SketchEntityDto } from '@luban-cad/shared';
import i18next from 'i18next';
import { getSketchSystem } from '../../hooks/useSketchSystem.js';
import {
  isSketchV2DisabledCommand,
  sketchV2DisabledCommandMessage,
} from '../../internal/sketch-v2-disabled-commands.js';
import { usePartStudioStore } from '../../stores/use-part-studio-store.js';
import { pickHitLocal, resolveSketchPlaneFrame } from './SketchAddConstraintTool.js';
import type { SketchPlaneFrame } from './sketch-plane.js';
import { resolveNearestOffsetSeedId } from './sketch-offset-logic.js';
import {
  DEFAULT_SLOT_WIDTH,
  SLOT_TOL,
  buildArcSlotDraft,
  buildCircleSlotDraft,
  buildLineChainSlotDraft,
  buildLineSlotDraft,
  buildMultiLineSlotDraft,
  lineChainFromSelection,
} from './sketch-slot-logic.js';
import {
  buildClosedMixedRingSlotDraft,
  buildMixedChainSlotDraft,
  closedMixedChainFromSelection,
  mixedChainFromSelection,
} from './sketch-slot-mixed-logic.js';
import { branchChainFromSelection, buildBranchChainSlotDraft } from './sketch-slot-branch-logic.js';
import { buildComponentsSlotDraft, slotMemberComponents } from './sketch-slot-components-logic.js';
import { buildLineTreeSlotDraft, lineTreeFromSelection } from './sketch-slot-tree-logic.js';
import { buildCurveTreeSlotDraft, curveTreeFromSelection } from './sketch-slot-curve-tree-logic.js';
import type { SlotBuildError, SlotDraft } from './sketch-slot-logic.js';
import { buildSlotDraftWithWidthFallback } from './sketch-slot-width-fallback.js';
import {
  buildSlotPreviewDimension,
  clearSlotPreviewDimension,
  getSlotPreviewWidthDefault,
  rememberSlotPreviewWidth,
  setSlotPreviewDimension,
} from './sketch-slot-preview-dimension.js';
import { clearSketchToolFeedback, publishSketchToolHint } from './sketch-tool-feedback.js';

const PREVIEW_COLOR = ColorDef.from(0, 120, 215);

export class SketchSlotTool extends PrimitiveTool {
  public static override toolId = 'Sketch.Slot';
  public static override namespace = 'LubanCad';
  public static override iconSpec = 'icon-slot';

  private _phase: 'pick' | 'preview' = 'pick';
  private _draft?: SlotDraft;
  /** 当前宽度（live S2v：预览期 Ø 标签可双击改值；会话级默认粘滞）。 */
  private _width = DEFAULT_SLOT_WIDTH;
  /** 预览/提交共用的选中直线 id（单线或相连链；提交时按同一集合重建）。 */
  private _selectedIds?: number[];
  private _plane!: SketchPlaneFrame;
  private _nextId = 1;
  private _cursorView?: { x: number; y: number };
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
    this._width = getSlotPreviewWidthDefault();
    this._plane = resolveSketchPlaneFrame();
    this.initLocateElements(false, true);
    this.beginDynamics();
    // live 2026-11-19/20：链槽/圆弧槽由**预选**驱动（先框选/叠加曲线，再打开
    // 「偏移 ▾ → 槽」，预览直接生成）；无预选时进入单击拾取。
    if (!this._tryPreselection())
      this._outputPrompt('pickCurve');
  }

  public override async onCleanup(): Promise<void> {
    if (this.isDynamicsStarted) this.endDynamics();
    clearSketchToolFeedback(this.toolId);
    clearSlotPreviewDimension();
    this._draft = undefined;
    this._selectedIds = undefined;
    await super.onCleanup();
  }

  public override async onMouseMotion(ev: BeButtonEvent): Promise<void> {
    await super.onMouseMotion(ev);
    this._cursorView = { x: ev.viewPoint.x, y: ev.viewPoint.y };
    if (this._hintText)
      publishSketchToolHint(this.toolId, this._hintText, this._cursorView);
  }

  public override async onDataButtonDown(ev: BeButtonEvent): Promise<EventHandled> {
    if (this._phase === 'preview')
      return this._commit();

    const sketchSystem = getSketchSystem();
    const sketch = sketchSystem?.activeSketch;
    if (!sketchSystem || !sketch || sketch.entities.length === 0) {
      this._notify(i18next.t('partStudio.sketch.toasts.notOpenOrEmpty'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    const hit = pickHitLocal(ev, this._plane);
    const seedId = resolveNearestOffsetSeedId(sketch.entities, hit);
    const seed = seedId === undefined ? undefined : sketch.entities.find((e) => e.id === seedId);
    if (!seed) {
      this._notify(i18next.t('partStudio.sketch.toasts.noSolvedCoords'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    if (seed.kind !== 'line' && seed.kind !== 'arc' && seed.kind !== 'circle') {
      // 单击路径支持单条直线/圆弧/整圆；其它类型（点/样条）诚实拒收。
      // 相连直线链经**预选**进入（live 2026-11-19/20/21）。
      this._notify(i18next.t('partStudio.sketch.slot.toasts.unsupportedKind'), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }

    const built = this._buildInitialDraft(sketch, [seed.id]);
    if (!built.ok) {
      this._notify(i18next.t(this._buildErrorToastKey(built.error)), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    this._draft = built.draft;
    this._selectedIds = built.selectedIds;
    this._phase = 'preview';
    this._publishPreview(sketch, built.draft);
    this._outputPrompt('confirm');
    return EventHandled.Yes;
  }

  public override async onKeyTransition(wentDown: boolean, ev: KeyboardEvent): Promise<EventHandled> {
    if (!wentDown)
      return EventHandled.No;
    if (ev.key === 'Enter' && this._phase === 'preview') {
      ev.preventDefault();
      return this._commit();
    }
    return EventHandled.No;
  }

  /** 提交：一次 updateSketch（既有实体/约束原样在前，槽草稿追加）；失败零变更。 */
  private async _commit(): Promise<EventHandled> {
    const sketchSystem = getSketchSystem();
    const sketch = sketchSystem?.activeSketch;
    if (!sketchSystem || !sketch || !this._draft || !this._selectedIds) {
      this._notify(i18next.t('partStudio.sketch.create.toasts.systemNotReady'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    const built = this._buildDraft(sketch, this._selectedIds);
    if (!built.ok) {
      this._notify(i18next.t(this._buildErrorToastKey(built.error)), OutputMessagePriority.Info);
      return EventHandled.Yes;
    }
    const result = await sketchSystem.applyUpdate(
      [...sketch.entities, ...built.draft.entities],
      [...sketch.constraints, ...built.draft.constraints],
    );
    if (!result.ok) {
      this._notify(result.error ?? i18next.t('partStudio.sketch.create.toasts.updateFailed'), OutputMessagePriority.Error);
      return EventHandled.Yes;
    }
    rememberSlotPreviewWidth(this._width);
    await this.exitTool();
    return EventHandled.Yes;
  }

  /** 预览：槽草稿线/弧直接绘制（点不画；与 live 预览只显轮廓一致）。 */
  public override onDynamicFrame(_ev: BeButtonEvent, context: DynamicsContext): void {
    if (this._phase !== 'preview' || !this._draft) return;
    const builder = context.createGraphic({ type: GraphicType.WorldOverlay });
    builder.setSymbology(PREVIEW_COLOR, PREVIEW_COLOR, 2, LinePixels.Solid);
    const points = new Map<number, { u: number; v: number }>();
    for (const e of this._draft.entities) {
      if (e.kind === 'point' && e.x !== undefined && e.y !== undefined) points.set(e.id, { u: e.x, v: e.y });
    }
    const resolve = (ref: number | { x: number; y: number }): { u: number; v: number } | undefined =>
      typeof ref === 'number' ? points.get(ref) : { u: ref.x, v: ref.y };
    for (const e of this._draft.entities) {
      if (e.kind === 'line') {
        const p1 = resolve(e.p1);
        const p2 = resolve(e.p2);
        if (!p1 || !p2) continue;
        builder.addLineString([this._plane.toWorld(p1), this._plane.toWorld(p2)]);
      } else if (e.kind === 'arc') {
        const c = resolve(e.center);
        if (!c || e.radius === undefined || e.startAngle === undefined || e.sweepAngle === undefined) continue;
        const arc = Arc3d.createXY(
          Point3d.create(c.u, c.v, 0),
          e.radius,
          AngleSweep.createStartSweepRadians(e.startAngle, e.sweepAngle),
        );
        arc.tryTransformInPlace(this._plane.localToWorld);
        builder.addArc(arc, false, false);
      } else if (e.kind === 'circle') {
        const c = resolve(e.center);
        if (!c || e.radius === undefined) continue;
        const circle = Arc3d.createXY(Point3d.create(c.u, c.v, 0), e.radius);
        circle.tryTransformInPlace(this._plane.localToWorld);
        builder.addArc(circle, false, false);
      }
    }
    context.addGraphic(builder.finish());
  }

  public override async onResetButtonUp(_ev: BeButtonEvent): Promise<EventHandled> {
    if (this._phase === 'preview') {
      this._phase = 'pick';
      this._draft = undefined;
      this._selectedIds = undefined;
      clearSlotPreviewDimension();
      this._outputPrompt('pickCurve');
    }
    // 右键=画布菜单（首项「退出 <工具>」）；Esc 退出由基类处理。
    return EventHandled.Yes;
  }

  public override async onRestartTool(): Promise<void> {
    const tool = new SketchSlotTool();
    if (!(await tool.run())) return this.exitTool();
  }

  /**
   * 从当前画布选择读取预选曲线（live 2026-11-19/20：链槽/圆弧槽由预选驱动）。
   * 只认活动草图的曲线选择；无预选返回 false（进入单击拾取）。
   */
  private _tryPreselection(): boolean {
    const sketch = getSketchSystem()?.activeSketch;
    if (!sketch) return false;
    const selection = usePartStudioStore.getState().canvas.selection;
    // 框选会把曲线与点实体一并选中（picker 对点实体同样标 part=curve）；槽只
    // 消费曲线——点实体（如链的端点）必须剔除，否则多选路径会误判 unsupportedKind。
    const ids = [...new Set(selection
      .filter((entry) =>
        entry.kind === 'sketchEntity'
        && entry.sketchId === sketch.id
        && (entry.sketchPart ?? 'curve') === 'curve'
        && entry.entityId !== undefined)
      .map((entry) => entry.entityId!)
      .filter((id) => {
        const entity = sketch.entities.find((e) => e.id === id);
        return entity !== undefined && entity.kind !== 'point';
      }))];
    if (ids.length === 0) return false;
    const built = this._buildInitialDraft(sketch, ids);
    if (!built.ok) {
      this._notify(i18next.t(this._buildErrorToastKey(built.error)), OutputMessagePriority.Info);
      return false;
    }
    this._draft = built.draft;
    this._selectedIds = built.selectedIds;
    this._phase = 'preview';
    this._publishPreview(sketch, built.draft);
    this._outputPrompt('confirm');
    return true;
  }

  /**
   * 初始构建（工具激活预选 / 单击拾取）：粘滞宽度可能对当前曲线过大
   * （上次 Ø30、本次整圆 r15 → 边界圆退化）。若首次构建因**宽度相关**原因
   * 失败，用默认宽度重试一次并提示回退——否则预览不存在、宽度标签也不出现，
   * 工具陷入死局（2026-11-21 review）。非宽错误原样返回，不掩盖几何拒收。
   */
  private _buildInitialDraft(
    sketch: SketchDto,
    selectedIds: readonly number[],
  ): { ok: true; draft: SlotDraft; selectedIds: number[] } | { ok: false; error: SlotBuildError } {
    const previousWidth = this._width;
    const built = buildSlotDraftWithWidthFallback(previousWidth, (width) => {
      this._width = width;
      return this._buildDraft(sketch, selectedIds);
    });
    if (!built.ok) {
      this._width = previousWidth;
      return built;
    }
    this._width = built.width;
    if (built.fellBack)
      this._notify(
        i18next.t('partStudio.sketch.slot.toasts.widthFallback', { previous: previousWidth, width: built.width }),
        OutputMessagePriority.Warning,
      );
    return { ok: true, draft: built.draft, selectedIds: [...new Set(selectedIds)] };
  }

  /** 单线/单弧/相连直线链共用构建入口（预览与提交同源；id 从当前草图最大值重播）。 */
  private _buildDraft(
    sketch: SketchDto,
    selectedIds: readonly number[],
  ): { ok: true; draft: SlotDraft; selectedIds: number[] } | { ok: false; error: SlotBuildError } {
    this._seedNextId();
    const ids = [...new Set(selectedIds)];
    if (ids.length === 1) {
      const seed = sketch.entities.find((e) => e.id === ids[0]);
      if (!seed) return { ok: false, error: 'unsupportedKind' };
      if (seed.kind === 'line') {
        const built = buildLineSlotDraft({
          line: seed, entities: sketch.entities, width: this._width, startId: this._nextId,
        });
        return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
      }
      if (seed.kind === 'arc') {
        const built = buildArcSlotDraft({
          arc: seed, entities: sketch.entities, width: this._width, startId: this._nextId,
        });
        return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
      }
      if (seed.kind === 'circle') {
        const built = buildCircleSlotDraft({
          circle: seed, entities: sketch.entities, width: this._width, startId: this._nextId,
        });
        return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
      }
      return { ok: false, error: 'unsupportedKind' };
    }
    const members = ids.map((id) => sketch.entities.find((e) => e.id === id));
    if (members.some((e) => e === undefined || (e.kind !== 'line' && e.kind !== 'arc')))
      return { ok: false, error: 'unsupportedKind' };

    // 端点焊接分量拆分（live 2026-11-20 S2o）：多分量且非「全为独立直线」→
    // 分量联动构建器（弧+线独立 / 相连链+独立线，共享单 Ø）；全独立直线保持
    // 既有 S2i 路径。
    const components = slotMemberComponents(sketch.entities, ids);
    if (!components) return { ok: false, error: 'unsupportedKind' };
    if (components.length > 1) {
      const allSingletonLines = components.every((component) => {
        if (component.length !== 1) return false;
        const entity = sketch.entities.find((e) => e.id === component[0]);
        return entity?.kind === 'line';
      });
      if (!allSingletonLines) {
        const built = buildComponentsSlotDraft({
          components, entities: sketch.entities, width: this._width, startId: this._nextId,
        });
        return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
      }
      // 两两不相连直线 → 每条线一个槽、共享单 Ø（live 2026-11-20 S2e）。
      const built = buildMultiLineSlotDraft({
        lines: members as Array<SketchEntityDto & { kind: 'line' }>,
        entities: sketch.entities,
        width: this._width,
        startId: this._nextId,
      });
      return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
    }

    // 含圆弧的开放连通链（live 2026-11-20 `mixed-slot.dxf`）：line/arc 混合槽。
    if (members.some((e) => e!.kind === 'arc')) {
      const mixed = mixedChainFromSelection(sketch.entities, ids);
      if (mixed) {
        const built = buildMixedChainSlotDraft({
          chain: mixed, entities: sketch.entities, width: this._width, startId: this._nextId,
        });
        return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
      }
      // 闭合 line+arc 混合环（live 2026-11-20 `closed-mix3-slot.dxf`）：无端帽、
      // 外侧圆角/内侧斜接、单一 Ø（slotWidth ring，弧边界 v1.84）。
      const closed = closedMixedChainFromSelection(sketch.entities, ids);
      if (closed) {
        const built = buildClosedMixedRingSlotDraft({
          chain: closed, entities: sketch.entities, width: this._width, startId: this._nextId,
        });
        return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
      }
      // 含圆弧的混合线树（live 2026-11-20 S2u `s2u-arcbranch-*` 1 弧+2 线；
      // `s2u2-multiarc-*` 2 弧+1 线）：弧边界=同心偏移弧、窄缺口=直线/圆或
      // 圆/圆交点、宽缺口=绕毂弧。至少一个度≥3 顶点；无弧/非树 → undefined。
      const curveTree = curveTreeFromSelection(sketch.entities, ids);
      if (!curveTree) return { ok: false, error: 'unsupportedChain' };
      const built = buildCurveTreeSlotDraft({
        tree: curveTree, width: this._width, startId: this._nextId,
      });
      return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
    }
    // 单毂分支链（live 2026-11-20 `branch-slot.dxf`）：≥3 线共点 → 各臂 stadium
    // 并集轮廓（尖帽 + 毂部斜接 + 单 Ø）；必须在折线链排序前识别（三度点会被
    // `orderLineChain` 当作分支拒收）。
    const branch = branchChainFromSelection(sketch.entities, ids);
    if (branch) {
      const built = buildBranchChainSlotDraft({
        chain: branch, width: this._width, startId: this._nextId,
      });
      return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
    }
    // 一般线树（live 2026-11-20 S2o `s2oA` 宽缺口绕毂弧 / `s2oD` 多毂树）。
    const tree = lineTreeFromSelection(sketch.entities, ids);
    if (tree) {
      const built = buildLineTreeSlotDraft({
        tree, width: this._width, startId: this._nextId,
      });
      return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
    }
    const chain = lineChainFromSelection(sketch.entities, ids);
    if (!chain) return { ok: false, error: 'unsupportedKind' };
    const built = buildLineChainSlotDraft({
      chain, entities: sketch.entities, width: this._width, startId: this._nextId,
    });
    return built.ok ? { ok: true, draft: built.draft, selectedIds: ids } : built;
  }

  /**
   * 发布预览宽度尺寸（live 2026-11-20 S2v）：把草稿的宽度驱动约束投影成
   * 世界系标注（与提交后同布局家族），编辑器按既有双击通道打开；提交回调
   * 立即以新宽度重建草稿与预览。
   */
  private _publishPreview(sketch: SketchDto, draft: SlotDraft): void {
    const previewDimension = buildSlotPreviewDimension(sketch, draft, this._width);
    if (!previewDimension) {
      clearSlotPreviewDimension();
      return;
    }
    setSlotPreviewDimension(previewDimension, (value) => this._applyPreviewWidth(value));
  }

  /**
   * 预览改宽：成功返回 ok:true；构建失败回滚宽度并返回本地化错误。
   * 编辑器对拒收只做红描边（不渲染文案），因此失败路径必须同时经工具
   * notification（Warning）把本地化原因可见输出（2026-11-21 review）。
   */
  private _applyPreviewWidth(value: number): { ok: boolean; error?: string } {
    if (!Number.isFinite(value) || value <= 0) {
      const error = i18next.t('partStudio.sketch.slot.toasts.zeroWidth');
      this._notify(error, OutputMessagePriority.Warning);
      return { ok: false, error };
    }
    const sketch = getSketchSystem()?.activeSketch;
    if (!sketch || !this._selectedIds) {
      const error = i18next.t('partStudio.sketch.create.toasts.systemNotReady');
      this._notify(error, OutputMessagePriority.Warning);
      return { ok: false, error };
    }
    const previousWidth = this._width;
    this._width = value;
    const built = this._buildDraft(sketch, this._selectedIds);
    if (!built.ok) {
      this._width = previousWidth;
      const error = i18next.t(this._buildErrorToastKey(built.error));
      this._notify(error, OutputMessagePriority.Warning);
      return { ok: false, error };
    }
    this._draft = built.draft;
    rememberSlotPreviewWidth(value);
    this._publishPreview(sketch, built.draft);
    IModelApp.viewManager.selectedView?.invalidateScene();
    return { ok: true };
  }

  private _buildErrorToastKey(error: SlotBuildError): string {
    switch (error) {
      case 'unsupportedChain':
        return 'partStudio.sketch.slot.toasts.unsupportedChain';
      case 'unsupportedKind':
        return 'partStudio.sketch.slot.toasts.unsupportedKind';
      case 'zeroWidth':
        return 'partStudio.sketch.slot.toasts.zeroWidth';
      case 'unsolvedLine':
        return 'partStudio.sketch.slot.toasts.unsolvedLine';
      case 'unsolvedCurve':
        return 'partStudio.sketch.slot.toasts.unsolvedCurve';
      case 'degenerateRadius':
        return 'partStudio.sketch.slot.toasts.degenerateRadius';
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

  private _outputPrompt(stage: 'pickCurve' | 'confirm'): void {
    const text = i18next.t(`partStudio.sketch.slot.prompts.${stage}`);
    this._hintText = text;
    IModelApp.notifications.outputPrompt(text);
    if (this._cursorView)
      publishSketchToolHint(this.toolId, text, this._cursorView);
  }

  private _notify(message: string, priority: OutputMessagePriority): void {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
  }
}

let sketchSlotToolsRegistered = false;

export function registerSketchSlotTools(): void {
  if (sketchSlotToolsRegistered) return;
  sketchSlotToolsRegistered = true;
  IModelApp.tools.register(SketchSlotTool);
}

// SLOT_TOL 供工具/测试共享（保留导入以钉住容差常量来源）。
export { SLOT_TOL };

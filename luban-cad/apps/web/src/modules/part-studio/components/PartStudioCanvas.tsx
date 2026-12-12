/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * PartStudioCanvas（M3 Task 3 壳；T5 接管右键交互；T6 接管内联对话框 + 草图
 * 覆盖层；M4-T6 FeatureDialog 提交接线 + T6-① key 必办）：画布区——viewport
 * 挂载点 + 画布右键宿主 + 非模态对话框宿主 + 草图模式覆盖层。
 * onContextMenu preventDefault 并锚定光标坐标弹 CanvasContextMenu（选择驱动：
 * 空白态/选中态按 store.canvas.selection 重构）；Escape/外部点击收合（菜单内
 * 自治）。
 *
 * T6：
 * - store.dialog 驱动 FeatureDialog（特征编辑，os-31）/ SketchDialog（新建
 *   草图，os-30）在画布左上角内联渲染（非模态——画布持续可交互）；
 * - FeatureDialog 挂 `key={mode==='edit' ? featureId : 'new-'+featureType+
 *   (patternKind ? '-'+patternKind : '')}`（M3-T6 台账①根治：不同特征切换即重挂，
 *   本地态不跨特征残留；B5：pattern 的 kind 参与寻址——linear/circular 两入口互切
 *   须重挂，否则对话框 useState 初值不随 props 变化）；
 * - 提交链（M4-T6 拉伸闭环）：new 模式 ✓ → FeatureDialog 内部构 insertFeature
 *   op 经 applyOp（Session useFeatureSystem 直通）提交，成功回 onConfirm →
 *   closeDialog；edit 模式确认在对话框内已禁用+提示（T6 评审 M-1）；
 *   SketchDialog（ADR-FT-08 S3 v2-only）：内部经 createSketchV2/deleteSketchV2
 *   自管创建/取消，不再经 applyOp；宿主 onConfirm=收合透传；
 *   M6-a T6 起 FeatureDialog 拉伸走草图通道——Session 下传 sketches（树内
 *   sketch 节点映射）+ connection（取 key 供 getSketch 面域读面），此处纯
 *   透传（数据源裁决与门禁语义见 FeatureDialog 头注）；
 * - B6 M-A5 T2 画布 body 删除接线：Task 1 选中桥（kind='part'）落地后画布
 *   删除不再是死路——onDelete 仅接受命中 active authored body 的 part 选择项，
 *   以 sourceFeatureId 走 deleteFeature（targetBodyId=bodyKey）；无源 → Error
 *   toast「实体无驱动源，无法删除」；未命中 active authored body（陈旧/被消费
 *   id）→ Error toast「实体已不可用，无法删除」（F1 终审修复，不再静默 no-op）；
 *   !canEdit → 菜单删除项禁用 + 回调拒收；
 * - viewOnly 运行时切换（T6 评审 I-1）：store.viewOnly 置位即 closeDialog
 *   ——打开中的写面对话框整体收口（对话框宿主职责；「仅查看模式」是用户
 *   主动切换，收口语义保持 viewOnly 直读）；写动作门另走 canEdit（B2 只读
 *   写门禁：Session 单点下传直通 FeatureDialog，权限只读下 ✓ 禁用+诚实提示，
 *   提交不进租约环——两条语义线切分，勿在下游混读）；
 * - store.sketch.isActive 驱动草图模式覆盖层：约束提示（role=note 标签层）
 *   + 值确认浮层（尺寸/偏移）；Onshape 无「实体/约束/尺寸清单」常驻面板
 *   （2026-11-03 按 live 删除 SketchPanel）；
 * - 连接相位覆盖层（M5-T2）：briefcase 下载中骨架 / 失败错误面（Session 下传
 *   isLoading/error，此前零消费）——绝对定位叠加在 viewport 上（零布局跳动）；
 *   错误面透传 error.message 原文 + 诚实重试路径指引（重开=切页签/重进，
 *   无假重试钮——连接 hook 无重试入口，id 不变不重开）。
 */

import React from 'react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
} from '@itwin/core-frontend';
import type { BriefcaseConnection, ScreenViewport } from '@itwin/core-frontend';
import type { BodyInfo, CreateSketchV2RequestV1, CreateSketchV2ResultV1, DeleteSketchV2RequestV1, DeleteSketchV2ResultV1, FeatureOp, FeatureOpResult, FeatureTreeEntry, LubanFeatureType, PersistedExpression, PreviewResult, SketchConstraintDto, SketchEntityDto, SketchPlaneDto, VariableDto } from '@luban-cad/shared';
import { CanvasContextMenu } from '../canvas/CanvasContextMenu.js';
import { deleteSelectedSubEntity } from '../canvas/subentity-delete.js';
import { assertEdgeOnlySubEntityDeleteSelection } from '../canvas/face-delete-policy.js';
import type { CanvasSelection } from '../types.js';
import { CPlaneDialog } from '../dialogs/CPlaneDialog.js';
import { FeatureDialog } from '../dialogs/FeatureDialog.js';
import { GraphicsPreferencesDialog } from '../dialogs/GraphicsPreferencesDialog.js';
import type { FeatureDialogFeatureOption, FeatureDialogSketchOption } from '../dialogs/FeatureDialog.js';
import { HoleDialog } from '../dialogs/HoleDialog.js';
import { ShellDialog } from '../dialogs/ShellDialog.js';
import { MoveFaceDialog } from '../dialogs/MoveFaceDialog.js';
import { DraftDialog } from '../dialogs/DraftDialog.js';
import { FeaturePatternDialog } from '../dialogs/FeaturePatternDialog.js';
import { TransformDialog } from '../dialogs/TransformDialog.js';
import { SplitPartDialog } from '../dialogs/SplitPartDialog.js';
import { SketchDialog, sketchPlaneFromOption } from '../dialogs/SketchDialog.js';
import { cPlanePlaneOptions } from '../internal/cplane.js';
import { NEW_FEATURE_LABEL_KEYS, nextFeatureName } from '../internal/feature-naming.js';
import type { SketchDialogResult } from '../dialogs/SketchDialog.js';
import { readBrepFaceHandle } from '../internal/brep-topology.js';
import { withExclusiveBrepCommand } from '../internal/brep-command-coordinator.js';
import { sketchPlaneFromFaceHandle } from '../internal/sketch-plane-from-face.js';
import { SketchEntityPicker } from './SketchEntityPicker.js';
import {
  SketchV2EntityPicker,
  type SketchV2EditTarget,
  type SketchV2EntityPickerEditOptions,
} from './SketchV2EntityPicker.js';
import { SketchPatternGizmo } from './SketchPatternGizmo.js';
import { SketchUseOverlay, type SketchUsePick } from './SketchUseOverlay.js';
import {
  buildBodyEdgeExternalRefRow,
  buildBodyFaceExternalRefRow,
  buildProjectedSketchEntity,
  nextExternalRefId,
  projectionFailureMessage,
} from '../internal/sketch-use.js';
import type { SketchUseModelCandidate } from '../internal/sketch-use-candidates.js';
import { SketchDimensionEditor } from './SketchDimensionEditor.js';
import { SketchV2DimensionEditor } from './SketchV2DimensionEditor.js';
import type { SketchEntitySelection } from '../internal/sketch-entity-picker.js';
import { deleteSketchEntities } from '../internal/sketch-delete.js';
import { copySketchEntities, pasteSketchClipboard } from '../internal/sketch-clipboard.js';
import { withConstraintDriven } from '../tools/sketch/sketch-dimension-logic.js';
import {
  SLOT_PREVIEW_DIMENSION_ID,
  commitSlotPreviewWidth,
  getSlotPreviewDimension,
  subscribeSlotPreviewDimension,
} from '../tools/sketch/sketch-slot-preview-dimension.js';
import { commitActiveSketchPattern, hasActiveSketchPattern } from '../internal/sketch-pattern-session.js';
import { SketchPlanePicker } from './SketchPlanePicker.js';
import { SketchValuePopup } from './SketchValuePopup.js';
import { datumPlaneFromSketch } from '../internal/datum-visibility.js';
import { clearActiveOnshapeHighlight, clearActiveOnshapeSelection } from '../internal/onshape-selection-runtime.js';
import { applyCanvasSelection } from '../internal/selection-authority.js';
import { SketchToolFeedbackOverlay } from './SketchToolFeedbackOverlay.js';
import { SketchStatusReadoutLive } from './SketchStatusReadout.js';
import { SketchV2DesignReadout } from './SketchV2DesignReadout.js';
import { fitCameraToSketch, orientCameraToSketchPlane, sketchWorldRange } from '../canvas/sketch-camera.js';
import { setDeleteShortcutGuard, setEditorWriteGuard } from '@luban-cad/viewer';
import { fitVisibleContent } from '../internal/fit-visible.js';
import { sketchEntitiesToWorldPolylines } from '../internal/sketch-curves.js';
import { Range3d } from '@itwin/core-geometry';
import { ViewCube } from './ViewCube.js';
import { readViewCubeMode } from '../internal/viewcube-mode.js';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import type { UseDisplaySettingsResult } from '../hooks/useDisplaySettings.js';
import { useDatumPlaneDecorations } from '../hooks/useDatumPlaneDecorations.js';
import { useOnshapeMouseNavigation } from '../hooks/useOnshapeMouseNavigation.js';
import { clearRightDragMenuSuppression, consumeRightDragMenuSuppression } from '../internal/right-drag-menu.js';
import { useSketchCurveDecorations } from '../hooks/useSketchCurveDecorations.js';
import { useSketchV2Decorations } from '../hooks/useSketchV2Decorations.js';
import { useSketchV2ConstraintGlyphs } from '../hooks/useSketchV2ConstraintGlyphs.js';
import { useSketchV2Dimensions } from '../hooks/useSketchV2Dimensions.js';
import { useSketchAnnotations } from '../hooks/useSketchAnnotations.js';
import { buildSketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import {
  buildSketchV2RelationHiddenProducts,
  isSketchV2RelationInstanceVisible,
  isSketchV2RelationProductSelectionHidden,
} from '../internal/sketch-v2-relation-visibility.js';
import {
  findSketchV2RelationById,
  planSketchV2RelationSkip,
  resolveSketchV2RelationMenu,
  type SketchV2RelationRemoveAction,
} from '../internal/sketch-v2-relation-target.js';
import {
  commitSketchV2RelationDelete,
  commitSketchV2RelationSkip,
} from '../internal/sketch-v2-relation-commit.js';
import { resolveSketchV2MirrorEditRelation } from '../tools/sketch/sketch-mirror-relation-v2-logic.js';
import {
  shouldShowSketchV2InactiveDisplay,
  type SketchV2InactiveDisplaySnapshot,
} from '../internal/sketch-v2-inactive-display.js';
import {
  canvasSelectionToSketchV2Pick,
  isSketchV2Selection,
  sketchV2ConstraintToCanvasSelection,
  sketchV2PickToCanvasSelection,
} from '../internal/sketch-v2-selection.js';
import { resolveSketchV2RelationsMode } from '../tools/sketch/sketch-relations-v2-mode.js';
import {
  commitSketchV2DimensionEdit,
  type SketchV2DimensionEditPin,
  type SketchV2DimensionQuantityKind,
} from '../internal/sketch-v2-dimension-edit.js';
import { commitSketchV2DimensionDrivingChange } from '../internal/sketch-v2-driven-dimension.js';
import {
  sketchV2DimensionExpressionBackendFailure,
  sketchV2DimensionExpressionBackendFailureText,
} from '../internal/sketch-v2-dimension-expression.js';
import {
  sketchDimensionV2FailureMessage,
  sketchDimensionV2OutcomeMessageKey,
} from '../tools/sketch/sketch-dimension-v2-logic.js';
import {
  planSketchV2Delete,
  planSketchV2VertexDrag,
  resolveSketchV2DeleteDragGate,
  sketchV2WriteTargetChangedIssue,
  type SketchV2DeleteDragIssue,
  type SketchV2VertexDragDelta,
} from '../internal/sketch-v2-delete-drag.js';
import type { SketchV2EditOutcome } from '../internal/sketch-v2-editor.js';
import type { SketchV2Pick } from '../internal/sketch-v2-pick.js';
import { resolveSketchStatusLength } from '../internal/sketch-status.js';
import { VariablesDialog } from './VariablesDialog.js';
import type { VariableCreateRequest } from '../internal/variables.js';
import {
  variableTypeForInlineCreateUnit,
  variableWriteBlockI18nKey,
  variableWriteBlockReason,
} from '../internal/variables.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import { readFeatureParamsV2, readFeatureTreeEntryIdentity } from '../internal/rpc-v2-readsurface.js';
import {
  currentRpcV2WriteMode,
  evaluateRpcV2EditGate,
  formatRpcV2WriteIssue,
} from '../internal/rpc-v2-write-gate.js';
import { mapFeatureEntries } from '../hooks/useFeatureTree.js';
import { SKETCH_RIBBON_TOOLS } from '../ribbon/sketch-tools.js';

/**
 * 官方 iTwin ViewCube 按需加载：默认模式只加载官方组件 chunk；
 * `?viewcube=onshape` 回退自研模式。官方包不进入自研路径（单测/降级）。
 */
const ItwinViewCube = React.lazy(async () => {
  const mod = await import('./ItwinViewCube.js');
  return { default: mod.ItwinViewCube };
});

export interface PartStudioCanvasProps {
  /** viewport 宿主 div ref（viewer useViewport 出口）。 */
  viewportRef: RefObject<HTMLDivElement>;
  /** ScreenViewport 实例（M4-T2 起 Page 下传；T5 适应视图/T6 内联对话框消费位）。 */
  viewport?: ScreenViewport;
  /**
   * 特征 op 提交面（M4-T6：Session useFeatureSystem.applyOp 直通；
   * FeatureDialog new 模式提交消费；缺省=对话框回退纯回调壳期语义）。
   */
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  /**
   * ADR-FT-08 S3（v2-only）：v2 草图创建传输（Session
   * useFeatureSystem.createSketchV2 直通）。SketchDialog 新建的唯一路线；
   * 传输缺失/失败即 fail-closed，无 legacy insertSketch 回落。
   */
  createSketchV2?: (request: CreateSketchV2RequestV1) => Promise<CreateSketchV2ResultV1>;
  /**
   * D3：v2 草图删除传输（Session useFeatureSystem.deleteSketchV2 直通）。
   * SketchDialog 仅在本框经 createSketchV2 创建了 pending 草图时消费
   *（✗/清除平面）；传输缺失/失败即稳定错误，无 legacy deleteSketch 回落。
   */
  deleteSketchV2?: (request: DeleteSketchV2RequestV1) => Promise<DeleteSketchV2ResultV1>;
  /** v1.21：预览 op（fillet 首切片返回后端影子求值几何；FeatureDialog 实时预览消费）。 */
  previewOp?: (op: FeatureOp) => Promise<PreviewResult>;
  /** 写租约在持（Session useFeatureSystem.leaseOk 直通；FeatureDialog 租约警示消费，T6 评审 I-2）。 */
  leaseOk?: boolean;
  /**
   * 编辑面总门（B2 只读写门禁，M5-T3 单点合流）：Session 直通 FeatureDialog——
   * false 时 ✓ 禁用 + 只读提示，提交入口不发起 applyOp。B6 M-A5 T2 起同门直通
   * CanvasContextMenu（「删除」项 disabled + title，HITL 不打开）与画布 body
   * 删除回调（防御性拒收）。缺省 true（测试/壳期语义保持；生产宿主 Session
   * 恒显式传参）。
   */
  canEdit?: boolean;
  /** ADR-FT-08 S3：旧 v1 文档模型只读（写菜单/handler 禁用；选择仍可用）。 */
  legacyDocumentReadOnly?: boolean;
  /** ADR-FT-08 S3：产品 v2-only 路径；legacy 草图为只读。测试可显式 false 以测 legacy 读面。 */
  v2OnlyProductRoute?: boolean;
  /**
   * 可选草图集（M6-a T6 拉伸草图通道）：Session 自 useFeatureSystem.tree 过滤
   * sketch 节点映射下传（数据源裁决见 FeatureDialog 头注）；直通 FeatureDialog。
   */
  sketches?: readonly FeatureDialogSketchOption[];
  /**
   * briefcase 连接（M6-a T6 面域读面）：取 key 下传 FeatureDialog
   * （getSketch RPC 的寻址键）；缺省 undefined = 面域不可读（提交禁用）。
   */
  connection?: BriefcaseConnection;
  /** 活动 Part Studio scope（2026-11-13：草图 Use 读取同 studio 其它草图）。 */
  partStudioId?: string;
  /**
   * 库内已有实体（M6-b T6 fillet 通道诚实降级门）：Session 自特征树判
   * （body 产出型条目在场）下传 FeatureDialog；缺省 true（壳期/测试语义保持）。
   */
  hasBodies?: boolean;
  /**
   * B6 M-A3.2a：body 读面（Session useFeatureSystem.bodies 直通，仅成功读取后
   * 下传）——FeatureDialog 的 N>1 目标实体选择/newBody 决策数据源。
   */
  bodies?: readonly BodyInfo[];
  /** body 读面刷新中（FeatureDialog 提交通道挂起 + 诚实提示）。 */
  bodiesLoading?: boolean;
  /** body 读面失败（FeatureDialog 读面不可用时禁用 insert + 诚实提示）。 */
  bodiesError?: string;
  /**
   * B6 M-A3.2a：edit 模式既有特征落库 params（Session 自特征树行反查）——
   * FeatureDialog 回显结构键 newBody（不可翻转）。
   */
  featureParams?: unknown;
  /** R2-WEB：编辑行的 params 代际声明（树行 identity；v2 → 编辑门禁写）。 */
  featureParamsVersion?: 1 | 2;
  featureParamsDigest?: string;
  /** 非法 v2 特征身份（code @ path）：编辑门禁写并显示稳定错误。 */
  featureParamsIdentityError?: string;
  /** R2-WEB-WRITE：树行 v2 持久身份（enforce 下 v2 写的前置）。 */
  featureInstanceId?: string;
  featureRefVersion?: 2;
  /** briefcase 打开中（M5-T2：Session 下传 isLoading——画布骨架覆盖层）。 */
  connectionLoading?: boolean;
  /** 连接失败消息（M5-T2：Session 合流下传——briefcase error 优先，viewport 创建失败兜底（T2 评审）；原文透传，null=无失败）。 */
  connectionError?: string | null;
  /**
   * 草图系统（Session useSketchSystem 直通——值确认浮层/标注读面）。
   * 缺省 undefined = 浮层不渲染（壳期/纯展示语义；生产宿主恒显式传参）。
   */
  sketchSystem?: UseSketchSystem;
  /** 显示/渲染设置（ViewCube 下拉与停靠面板共享状态）。 */
  displaySettings?: UseDisplaySettingsResult;
  /** 特征树条目（2026-11-02：sketch params 自带 entities+plane，供非编辑态虚线叠加）。 */
  featureEntries?: readonly FeatureTreeEntry[];
  /**
   * ADR-0020 S2/S3b：Part Studio 变量表（Session `usePartStudioVariables` 单点
   * 持有直通——本组件不再自建第二个读取实例）。供尺寸表达式预校验/`#` 补全、
   * 变量对话框与内联创建。
   */
  variables?: readonly VariableDto[];
  /** 变量表读取中/当前 scope 尚未落位（写操作门禁 + ✓ 等待刷新）。 */
  variablesLoading?: boolean;
  /** 当前 scope 变量表已成功落位且无错误（P2-1 写门；缺省 true=测试/壳期）。 */
  variablesReady?: boolean;
  /** 是否有可读的 scope（false=未连接/PS 未就绪）。 */
  variablesScopeActive?: boolean;
  /** 变量表读取失败消息（写门原因区分）。 */
  variablesError?: string;
  /** 变量写提交成功后 await 刷新（保证对话框关闭前读到新表，P2-5）。 */
  onRefreshVariables?: () => Promise<void>;
}

interface MenuAnchor {
  x: number;
  y: number;
}

/**
 * R-SKETCH-24 gap 7：空特征树哨兵（稳定引用）。`featureEntries` 缺省值 `[]`
 * 每次渲染都是新数组——若直接用其引用做失效判据会每帧失效/自激；空树统一
 * 收敛到本哨兵，只有真实的树刷新（非空数组引用变化）才使会话保留快照失效。
 */
const EMPTY_V2_INACTIVE_TREE: readonly FeatureTreeEntry[] = Object.freeze([]);

export function PartStudioCanvas({
  viewportRef,
  viewport,
  applyOp,
  createSketchV2,
  deleteSketchV2,
  previewOp,
  leaseOk,
  canEdit = true,
  legacyDocumentReadOnly = false,
  v2OnlyProductRoute = false,
  sketches,
  connection,
  partStudioId,
  hasBodies = true,
  bodies,
  bodiesLoading,
  bodiesError,
  featureParams,
  featureParamsVersion,
  featureParamsDigest,
  featureParamsIdentityError,
  featureInstanceId,
  featureRefVersion,
  connectionLoading = false,
  connectionError = null,
  sketchSystem,
  displaySettings,
  featureEntries = [],
  variables,
  variablesLoading = false,
  variablesReady = true,
  variablesScopeActive = true,
  variablesError,
  onRefreshVariables,
}: PartStudioCanvasProps): React.JSX.Element {
  const { t } = useTranslation();
  // R2-WEB（review2）：画布「编辑特征」与树/双击同一 v2/非法身份写门——
  // 依据树行身份（选择集只携带 legacy id/featureType）。
  const featureEditBlockedReason = React.useCallback((featureId: string): string | undefined => {
    const entry = featureEntries.find((candidate) => candidate.id === featureId);
    if (entry === undefined) return undefined;
    const identity = readFeatureTreeEntryIdentity(entry, `featureTree:${featureId}`);
    if (identity.kind === 'invalid') return t('partStudio.rpcV2.writeBlocked');
    // R2-WEB-WRITE：与树/双击共用同一 v2 写门（off=旧禁写；shadow/enforce 下
    // 合法 v2 身份可路由；载荷安全由对话框再校验）。
    const gate = evaluateRpcV2EditGate({
      mode: currentRpcV2WriteMode(),
      editMode: true,
      ...(identity.kind === 'v2' && identity.paramsVersion !== undefined
        ? { paramsVersion: identity.paramsVersion }
        : {}),
      ...(identity.kind === 'v2' && identity.paramsDigest !== undefined
        ? { paramsDigest: identity.paramsDigest }
        : {}),
      ...(identity.kind === 'v2' && identity.featureInstanceId !== undefined
        ? { featureInstanceId: identity.featureInstanceId }
        : {}),
      ...(identity.kind === 'v2' && identity.refVersion !== undefined
        ? { refVersion: identity.refVersion }
        : {}),
      paramsV2: readFeatureParamsV2(entry.featureType, entry.params, `featureTree:${featureId}.params`),
      payloadSafe: true,
    });
    if (gate.kind !== 'blocked') return undefined;
    if (gate.issue !== undefined) return formatRpcV2WriteIssue(gate.issue);
    return t('partStudio.rpcV2.editBlocked');
  }, [featureEntries, t]);
  // 2026-11-05：ViewCube 模式由 URL/sessionStorage 决定（挂载时读取一次；改
  // query 会整页 reload）。默认官方 iTwin（用户裁决手感更好）；?viewcube=onshape
  // 回退自研 Onshape 模式（e2e/演示显式使用）。
  const viewCubeMode = React.useMemo(() => {
    try {
      return readViewCubeMode(window.location.search, window.sessionStorage);
    } catch {
      return readViewCubeMode(window.location.search);
    }
  }, []);
  useDatumPlaneDecorations(viewport);
  // Onshape 鼠标导航（2026-11-12）：右键拖拽旋转 / Ctrl+右键平移（idle tool 替换）。
  useOnshapeMouseNavigation(Boolean(viewport));
  const sketchActiveForDecorations = usePartStudioStore((s) => s.sketch.isActive);
  const activeSketchIdForDecorations = usePartStudioStore((s) => s.sketch.activeSketchId);
  // P1-A 关系管理（default off）：同一 gizmo 会话槽（store.sketch.pattern）的
  // relationId 表示编辑既有 Pattern relation；不是第二工具/选择/预览状态。
  const sketchPatternSession = usePartStudioStore((s) => s.sketch.pattern);
  const startSketchPattern = usePartStudioStore((s) => s.startSketchPattern);
  // P1-A `Edit mirror`（default off）：一次性 handoff（无 IModelApp.tools.run
  // 参数通道）。host 启动生产 `Sketch.Mirror` 前写入，工具安装时消费。
  const startSketchMirrorEdit = usePartStudioStore((s) => s.startSketchMirrorEdit);
  const clearSketchMirrorEdit = usePartStudioStore((s) => s.clearSketchMirrorEdit);
  /** relations 开关只决定 gizmo 的 v2 分支；写仍由 v2 编辑器门控。 */
  const sketchRelationsEnforce = React.useMemo(
    () => resolveSketchV2RelationsMode().mode === 'enforce',
    [],
  );
  /** 编辑会话目标（当前 v2 设计账本解析；kind/存在性由 gizmo 再校验）。 */
  const patternEditRelation = React.useMemo(() => {
    if (!sketchRelationsEnforce) return undefined;
    const relationId = sketchPatternSession?.relationId;
    if (relationId === undefined) return undefined;
    return findSketchV2RelationById(sketchSystem?.v2Design?.design, relationId);
  }, [sketchRelationsEnforce, sketchPatternSession, sketchSystem?.v2Design]);
  // 连接/Part Studio/设计换代 → 清零未消费的 Mirror 编辑 handoff（防止陈旧
  // 会话被后续 Mirror 启动误当成编辑请求；工具安装消费是幂等的）。
  React.useEffect(() => {
    clearSketchMirrorEdit();
  }, [
    connection?.key,
    partStudioId,
    sketchSystem?.v2Design?.design.sketchId,
    sketchSystem?.v2Design?.design.sketchRevision,
    clearSketchMirrorEdit,
  ]);
  // R-SKETCH-24 READY 子集（gap 6，默认 off）：关系实例账本的可见性过滤。
  // 只在既有 `VITE_SKETCH_V2_RELATIONS=enforce` 时启用；off/无关系 → 稳定空
  // 集合，显示/拾取/编辑与既有行为逐字一致。编辑会话期间另把目标 relation
  // 的全部生成产品做成 UI-only 抑制（显示层，零写；由 shared expansion 预览
  // 接管），避免新旧几何重叠。
  const v2RelationVisibility = React.useMemo(() => {
    const base = buildSketchV2RelationHiddenProducts(
      sketchSystem?.v2Design?.design.definition,
      sketchRelationsEnforce,
    );
    if (patternEditRelation === undefined) return base;
    const hiddenEntityIds = new Set(base.hiddenEntityIds);
    const hiddenVertexIds = new Set(base.hiddenVertexIds);
    const hiddenConstraintIds = new Set(base.hiddenConstraintIds);
    for (const instance of patternEditRelation.instances) {
      for (const entityId of instance.entityIds) hiddenEntityIds.add(entityId);
      for (const vertexId of instance.vertexIds) hiddenVertexIds.add(vertexId);
      for (const constraintId of instance.constraintIds) hiddenConstraintIds.add(constraintId);
    }
    for (const entityId of patternEditRelation.sharedEntityIds ?? [])
      hiddenEntityIds.add(entityId);
    for (const constraintId of patternEditRelation.sharedConstraintIds ?? [])
      hiddenConstraintIds.add(constraintId);
    return { hiddenEntityIds, hiddenVertexIds, hiddenConstraintIds };
  }, [sketchSystem?.v2Design, sketchRelationsEnforce, patternEditRelation]);
  // V2-B01（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：v2 design-nominal 显示模型。
  // 只消费 useSketchSystem 严格解析后的 v2Design；off/legacy 下恒 undefined。
  const v2DisplayModel = React.useMemo(
    () => (sketchSystem?.v2Design === undefined
      ? undefined
      : buildSketchV2DisplayModel(sketchSystem.v2Design.design, {
          relationVisibility: v2RelationVisibility,
        })),
    [sketchSystem?.v2Design, v2RelationVisibility],
  );
  const v2DesignActiveSketchId = sketchSystem?.v2Design?.activeSketchId;
  const v2Active = sketchActiveForDecorations
    && sketchSystem?.sketchV2Mode !== 'off'
    && v2DisplayModel !== undefined
    && (v2DesignActiveSketchId === undefined
      || activeSketchIdForDecorations === null
      || v2DesignActiveSketchId === activeSketchIdForDecorations);
  // C2-W05（默认 off）：Delete/顶点拖拽只在 active v2 设计 + editor=enforce +
  // v2 mode≠off 时启用；其余情况不下传 edit（v1/只读行为逐字不变）。
  const v2EditGate = React.useMemo(
    () => resolveSketchV2DeleteDragGate({
      editorMode: sketchSystem?.sketchV2EditorMode ?? 'off',
      v2Mode: sketchSystem?.sketchV2Mode ?? 'off',
      ...(sketchSystem?.v2Design === undefined ? {} : { designView: sketchSystem.v2Design }),
      activeSketchId: activeSketchIdForDecorations,
    }),
    [
      sketchSystem?.sketchV2EditorMode,
      sketchSystem?.sketchV2Mode,
      sketchSystem?.v2Design,
      activeSketchIdForDecorations,
    ],
  );
  const v2EditDesign = v2EditGate.kind === 'v2' ? v2EditGate.design : undefined;
  const v2EditEnabled = v2EditDesign !== undefined && canEdit;
  /**
   * V2 sketch Delete ownership (default off: v2EditDesign exists only under
   * the v2 edit gate + editor enforce). The viewer's global Delete shortcut
   * must not start the standard DeleteElements tool in parallel with the v2
   * overlay: that tool's tool-change effect clears the store-only sketch
   * selection and it can target iModel elements mid-sketch. The overlay's own
   * capture handler then decides skip/refuse/delete (one batch, zero write on
   * refusal). When the sketch is not active (or the design is legacy) the
   * guard is absent and the historical dispatch is byte-identical.
   */
  const v2SketchOwnsDelete = v2EditEnabled && v2EditDesign !== undefined;
  React.useEffect(() => {
    if (!v2SketchOwnsDelete) return;
    // Optional call keeps partial viewer mocks in existing jsdom suites safe;
    // the production export is always present.
    setDeleteShortcutGuard?.(() => usePartStudioStore.getState().sketch.isActive === true);
    return () => setDeleteShortcutGuard?.(undefined);
  }, [v2SketchOwnsDelete]);
  // ADR-FT-08 S3：旧 v1 文档/只读连接下，viewer 全局 Ctrl+Z/Ctrl+Y/Delete
  // 快捷键同样不得启动写工具（Ribbon 已禁用，但快捷键是独立派发路径）。
  React.useEffect(() => {
    const blocked = legacyDocumentReadOnly || !canEdit;
    setEditorWriteGuard?.(() => blocked);
    return () => setEditorWriteGuard?.(undefined);
  }, [legacyDocumentReadOnly, canEdit]);
  /** 拖拽预览只做显示投影（React 本地态，不入 store/params）。 */
  const [v2DragPreview, setV2DragPreview] = React.useState<SketchV2DisplayModel | null>(null);
  const v2DragPinRef = React.useRef<{
    readonly sketchId: string;
    readonly connectionKey: string | undefined;
    readonly designSketchId: string;
    readonly entityId: string;
    readonly vertexId: string;
  } | null>(null);
  // 写目标/连接/设计代际变化（切草图、撤销、外部编辑）→ 丢弃未提交预览零写。
  React.useEffect(() => {
    v2DragPinRef.current = null;
    setV2DragPreview(null);
  }, [v2EditEnabled, activeSketchIdForDecorations, connection?.key, sketchSystem?.v2Design?.design.sketchRevision]);
  const v2DecorationModel = v2DragPreview ?? v2DisplayModel;
  // R-SKETCH-24 READY 子集（gap 7，默认 off）：会话内保留最后一次退出的活动
  // v2 草图显示模型（纯内存、零 RPC），退出后以既有灰色非活动样式显示。
  // 快照存 ref（不 setState）——活动期捕获不得额外触发渲染（既有测试/行为
  // 逐字不变）；退出/切树/换连接由既有 store/树刷新触发渲染时再判定。
  // 任何树刷新/撤销重做/换连接/换 Part Studio/进入草图即失效（过期不显示）。
  const v2InactiveTree = featureEntries.length === 0 ? EMPTY_V2_INACTIVE_TREE : featureEntries;
  const v2InactiveDisplayRef = React.useRef<SketchV2InactiveDisplaySnapshot | null>(null);
  React.useEffect(() => {
    if (!v2Active || v2DisplayModel === undefined || activeSketchIdForDecorations === null)
      return;
    v2InactiveDisplayRef.current = {
      model: v2DisplayModel,
      connectionKey: connection?.key,
      partStudioId,
      tree: v2InactiveTree,
      activeSketchElementId: activeSketchIdForDecorations,
    };
  }, [
    v2Active,
    v2DisplayModel,
    activeSketchIdForDecorations,
    connection?.key,
    partStudioId,
    v2InactiveTree,
  ]);
  const showV2InactiveDisplay = shouldShowSketchV2InactiveDisplay(
    v2InactiveDisplayRef.current,
    {
      sketchV2Mode: sketchSystem?.sketchV2Mode ?? 'off',
      sketchActive: sketchActiveForDecorations,
      activeSketchElementId: activeSketchIdForDecorations,
      connectionKey: connection?.key,
      partStudioId,
      tree: v2InactiveTree,
    },
  );
  // ADR-0018 S1g：草图「显示约束」开关 gate 尺寸标注 + 非尺寸 glyph 覆盖层。
  const showConstraintsForSketch = usePartStudioStore((s) => s.sketch.showConstraints ?? true);
  const setShowConstraints = usePartStudioStore((s) => s.setShowConstraints);
  // ADR-0020 §2.6 D1：草图「显示表达式」开关 gate 尺寸标签的表达式原文投影。
  const showExpressionsForSketch = usePartStudioStore((s) => s.sketch.showExpressions ?? true);
  const setShowExpressions = usePartStudioStore((s) => s.setShowExpressions);
  // ADR-0020 S2/S3b：变量表由 Session 单点持有（S3b 起常驻读取——变量是
  // Part Studio 级树行/命令，不再只在草图激活时读）。本组件只消费，避免
  // 第二读取实例/双刷新（P0-06 单一事实源）。
  const partStudioVariables = React.useMemo(() => variables ?? [], [variables]);
  // ADR-0018 S1c：拖拽预览（显示层覆盖）与释放提交（一次 updateSketch，可 undo）。
  const [sketchPreviewEntities, setSketchPreviewEntities] = React.useState<readonly SketchEntityDto[] | null>(null);
  React.useEffect(() => {
    if (!sketchActiveForDecorations)
      setSketchPreviewEntities(null);
  }, [sketchActiveForDecorations]);
  // 2026-11-15 E5（Onshape live）：悬停非尺寸约束 glyph → 高亮其引用实体
  //（活动草图曲线黄绿 + 控制点橙色；纯显示层，不写模型/选择）。
  const [glyphHoverEntityIds, setGlyphHoverEntityIds] = React.useState<readonly number[]>([]);
  const handleGlyphHover = React.useCallback((entityIds: readonly number[]) => {
    setGlyphHoverEntityIds(entityIds);
  }, []);
  // 草图退出 / 切换活动草图时清空（编辑器自身在 mouseleave 时回调 []）。
  React.useEffect(() => {
    setGlyphHoverEntityIds((previous) => (previous.length === 0 ? previous : []));
  }, [sketchActiveForDecorations, activeSketchIdForDecorations]);
  // C2-W06：v2 约束 glyph 悬停高亮实体（canonical `lbid_`；显示层，不写模型）。
  // 与 v1 数字实体集分开持有，v2 active 时只驱动 design-nominal 装饰。
  const [v2GlyphHoverEntityIds, setV2GlyphHoverEntityIds] = React.useState<readonly string[]>([]);
  const handleSketchV2GlyphHover = React.useCallback((entityIds: readonly string[]) => {
    setV2GlyphHoverEntityIds(entityIds);
  }, []);
  React.useEffect(() => {
    setV2GlyphHoverEntityIds((previous) => (previous.length === 0 ? previous : []));
  }, [sketchActiveForDecorations, activeSketchIdForDecorations, v2Active]);
  const commitSketchDrag = React.useCallback(async (entities: SketchEntityDto[]) => {
    if (!sketchSystem?.activeSketch)
      return;
    const result = await sketchSystem.applyUpdate(entities, sketchSystem.activeSketch.constraints);
    setSketchPreviewEntities(null);
    if (!result.ok) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.dragFailed', { message: result.error ?? '' }),
      ));
    }
  }, [sketchSystem, t]);
  useSketchCurveDecorations(
    viewport,
    featureEntries,
    sketchActiveForDecorations,
    activeSketchIdForDecorations,
    // Onshape 对拍（2026-11-12）：编辑态用 getSketch 现场解算的实体/DOF 着色并画控制点。
    sketchSystem?.activeSketch,
    // S1c：拖拽预览覆盖显示（事实源不变）。
    sketchPreviewEntities,
    // E5：约束 glyph 悬停高亮实体集（显示层）。
    glyphHoverEntityIds,
  );
  // V2-B01 S1：v2 design-nominal 曲线/顶点显示（中性色、无 solve 状态、无 Region）。
  // C2-W05：拖拽期间用显示层预览模型覆盖（事实源仍是设计读面；零写）。
  // C2-W06：glyph 悬停高亮只传稳定实体集（显示增强）。
  // R-SKETCH-24 gap 7：退出草图后会话保留模型以 inactive 灰色绘制（不可拾取）。
  useSketchV2Decorations(
    viewport,
    v2Active
      ? v2DecorationModel
      : (showV2InactiveDisplay ? v2InactiveDisplayRef.current?.model : undefined),
    v2Active || showV2InactiveDisplay,
    v2Active ? v2GlyphHoverEntityIds : undefined,
    { inactive: !v2Active && showV2InactiveDisplay },
  );
  // K10/C2-W06 v2 glyph（默认 off）：显示与 enforce v2 命中复用同一份 annotations
  //（hook 返回值原样下传覆盖层，不重算第二份）。
  const v2ConstraintGlyphAnnotations = useSketchV2ConstraintGlyphs(
    viewport,
    sketchSystem?.v2Design?.design,
    v2Active && showConstraintsForSketch,
  );
  // C2-W07 v2 尺寸标注（默认 off；design-nominal 只读投影，不参与拾取/写）。
  // C2-W02：annotations 同时供 v2 内联编辑命中层复用（同一布局事实源）。
  // Phase A（default off）：表达式 flag enforce 时给标签加 `ƒ`/表达式气泡；
  // R-SKETCH-24 gap 8：同时服从既有「显示表达式」开关（默认 true）；flag off
  // 时开关不改变输出（逐字不变），flag enforce 下关掉开关即隐藏表达式。
  const v2DimensionAnnotations = useSketchV2Dimensions(
    viewport,
    sketchSystem?.v2Design?.design,
    v2Active && showConstraintsForSketch,
    {
      showExpressions: sketchSystem?.sketchV2DimensionExpressionMode === 'enforce'
        && showExpressionsForSketch,
      // Phase B（default off）：driven 标签有匹配 solved 输出则显示 solved，
      // 否则 nominal + ` (ref)` 参考标记；沿用既有 v2 编辑器门（enforce）+
      // v2 mode；off/shadow 时输出逐字不变。
      // R-SKETCH-16：solved 输出由宿主 useSketchSystem 按 design head 只读
      // 获取/缓存（driven+editor+output UI 三门 enforce 且有 driven 尺寸时才
      // 存在）；本组件只消费，不发起 RPC、不触发 solve/写。无输出/不匹配时
      // builder 严格回退 nominal + `(ref)`。
      ...(sketchSystem?.sketchV2DrivenDimensionMode === 'enforce'
        && sketchSystem?.sketchV2EditorMode === 'enforce'
        ? {
          showDrivenReference: true,
          ...(sketchSystem?.v2DrivenSolvedOutput === undefined
            ? {}
            : { solvedOutput: sketchSystem.v2DrivenSolvedOutput }),
        }
        : {}),
    },
  );
  // 2026-11-20 S2v：槽工具预览宽度尺寸（非 params；工具发布/撤销）。
  const slotPreviewDimension = React.useSyncExternalStore(
    subscribeSlotPreviewDimension,
    getSlotPreviewDimension,
    getSlotPreviewDimension,
  );
  // 2026-11-02 Onshape live：活动草图尺寸标注（长度/距离/半径）视口绘制。
  // ADR-0018 S1g：`显示约束` 关闭时尺寸标注与非尺寸 glyph 一起隐藏（live 证据）。
  const { annotations: sketchAnnotations, glyphs: sketchConstraintGlyphs } = useSketchAnnotations(
    viewport,
    sketchSystem?.activeSketch,
    // V2-B01：v2 active 时 v1 标注/尺寸编辑器一律不挂载（activeSketch 已为
    // undefined；这里再显式关门，杜绝 v1 DTO 参与 v2 显示）。
    sketchActiveForDecorations && !v2Active && sketchSystem !== undefined && showConstraintsForSketch,
    { showExpressions: showExpressionsForSketch },
    slotPreviewDimension?.annotation,
  );
  /** 编辑器约束表 = 草图约束 + 预览哨兵约束（仅 UI，不写入 params）。 */
  const dimensionEditorConstraints = React.useMemo(() => {
    const base = sketchSystem?.activeSketch?.constraints ?? [];
    return slotPreviewDimension ? [...base, slotPreviewDimension.constraint] : base;
  }, [sketchSystem?.activeSketch?.constraints, slotPreviewDimension]);
  const [anchor, setAnchor] = React.useState<MenuAnchor | null>(null);
  /** 新建草图对话框的平面选择（三基准面 id / cPlane 特征 id / 模型面选择 id；关闭即清）。 */
  const [sketchDraftPlane, setSketchDraftPlane] = React.useState<string | null>(null);
  /** ADR-0017 Stage D：视口拾取的平面模型面 → 草图平面快照（随 insertSketch 落 params）。 */
  const [sketchFacePlane, setSketchFacePlane] = React.useState<{ id: string; plane: SketchPlaneDto } | null>(null);
  /** Onshape「图形首选项」左侧非模态面板（与右侧外观面板可同时打开）。 */
  const [graphicsPreferencesOpen, setGraphicsPreferencesOpen] = React.useState(false);

  // T6：内联非模态对话框宿主（dialog 切片寻址）。
  const dialog = usePartStudioStore((s) => s.dialog);
  const closeDialog = usePartStudioStore((s) => s.closeDialog);
  // ADR-0020 S3b：变量对话框（命令/树编辑/尺寸内联创建）宿主寻址。
  const variablesDialog = usePartStudioStore((s) => s.variablesDialog);
  const closeVariablesDialog = usePartStudioStore((s) => s.closeVariablesDialog);
  // S3b P2-2：变量整表写的共享互斥（与 Sidebar 树删除同一门）。
  const beginVariablesWrite = usePartStudioStore((s) => s.beginVariablesWrite);
  const endVariablesWrite = usePartStudioStore((s) => s.endVariablesWrite);
  const selectedDatumId = usePartStudioStore((s) => s.datum.selectedId);
  const selectDatum = usePartStudioStore((s) => s.selectDatum);
  const canvasSelectionForSketchPlane = usePartStudioStore((s) => s.canvas.selection);
  const setCanvasSelection = usePartStudioStore((s) => s.setCanvasSelection);
  const activeToolIdForSketchPicker = usePartStudioStore((s) => s.tool.activeToolId);
  // E5 悬停联动只在「无草图绘制工具」时启用（工具期间光标反馈归工具，且
  // glyph 点击仍归编辑器）；工具激活瞬间清掉残留高亮，不打断工具反馈。
  React.useEffect(() => {
    if (activeToolIdForSketchPicker == null)
      return;
    setGlyphHoverEntityIds((previous) => (previous.length === 0 ? previous : []));
    setV2GlyphHoverEntityIds((previous) => (previous.length === 0 ? previous : []));
  }, [activeToolIdForSketchPicker]);
  // 2026-11-13 Onshape live：草图工具激活时右键菜单首项「退出 <工具>」。
  const activeSketchToolLabel = React.useMemo(() => {
    if (!activeToolIdForSketchPicker)
      return undefined;
    const entry = SKETCH_RIBBON_TOOLS.find((tool) => tool.id === activeToolIdForSketchPicker)
      ?? SKETCH_RIBBON_TOOLS.flatMap((tool) => tool.dropdownItems ?? [])
        .find((item) => item.id === activeToolIdForSketchPicker);
    if (!entry)
      return activeToolIdForSketchPicker;
    const label = t(entry.labelKey);
    return label === entry.labelKey ? entry.id : label;
  }, [activeToolIdForSketchPicker, t]);
  const exitActiveSketchTool = React.useCallback(() => {
    const tool = IModelApp.toolAdmin?.activeTool as { exitTool?: () => Promise<void> } | undefined;
    void tool?.exitTool?.();
  }, []);

  // ADR-0018 S1b：草图实体选择并入唯一选择权威；退出草图即清掉草图条目
  //（它们不是 iModel 元素，不得泄漏到建模态菜单/工具输入）。
  const sketchEntitySelection = React.useMemo(() => (
    sketchSystem?.activeSketch
      ? canvasSelectionForSketchPlane
        .filter((entry) => entry.kind === 'sketchEntity' && entry.sketchId === sketchSystem.activeSketch!.id)
        .map((entry) => ({
          sketchId: entry.sketchId!,
          entityId: entry.entityId!,
          part: entry.sketchPart ?? 'curve' as const,
          ...(entry.handleIndex !== undefined ? { handleIndex: entry.handleIndex } : {}),
        }))
      : []
  ), [canvasSelectionForSketchPlane, sketchSystem?.activeSketch]);
  /**
   * P1-A Pattern relation（default off）：v2 曲线 seed ids 只读投影自唯一选择
   * 权威（`store.canvas.selection`）；不新增第二选择状态。
   */
  const v2SelectedPatternSeedIds = React.useMemo(() => (
    canvasSelectionForSketchPlane
      .filter((entry) => entry.kind === 'sketchV2Entity')
      .map((entry) => entry.sketchV2EntityId ?? entry.id)
      .filter((id) => typeof id === 'string' && id.length > 0)
  ), [canvasSelectionForSketchPlane]);
  React.useEffect(() => {
    if (sketchActiveForDecorations) return;
    if (!canvasSelectionForSketchPlane.some(
      (entry) => entry.kind === 'sketchEntity' || isSketchV2Selection(entry),
    )) return;
    setCanvasSelection(canvasSelectionForSketchPlane.filter(
      (entry) => entry.kind !== 'sketchEntity' && !isSketchV2Selection(entry),
    ));
  }, [sketchActiveForDecorations, canvasSelectionForSketchPlane, setCanvasSelection]);

  /** V2-B01 S2：v2 拾取 → 唯一选择权威（store.canvas.selection）。 */
  const v2SelectedPicks = React.useMemo<readonly SketchV2Pick[]>(() => {
    if (v2DisplayModel === undefined)
      return [];
    return canvasSelectionForSketchPlane
      .filter((entry) => isSketchV2Selection(entry))
      // R-SKETCH-24 gap 6：账本隐藏的关系产品不作为可见选择（拾取层不命中）。
      .filter((entry) => !isSketchV2RelationProductSelectionHidden(v2RelationVisibility, entry))
      .map((entry) => canvasSelectionToSketchV2Pick(entry))
      .filter((entry): entry is SketchV2Pick => entry !== undefined);
  }, [canvasSelectionForSketchPlane, v2DisplayModel, v2RelationVisibility]);
  const handleSketchV2SelectionChange = React.useCallback((picks: readonly SketchV2Pick[]) => {
    const others = canvasSelectionForSketchPlane.filter(
      (entry) => !isSketchV2Selection(entry)
        && entry.kind !== 'sketchEntity'
        && entry.kind !== 'sketchConstraint',
    );
    applyCanvasSelection(
      connection,
      [...others, ...picks.map((pick) => sketchV2PickToCanvasSelection(pick))],
      { clearTree: true },
    );
  }, [canvasSelectionForSketchPlane, connection]);

  /**
   * C2-W02（默认 off）：v2 尺寸标签选择——唯一选择权威中的 `sketchV2Constraint`
   * 条目（与 C2-W05 Delete 同一身份/键）。选择尺寸时清掉实体/顶点选择（与
   * v1 尺寸/实体互斥口径一致）；不新增第二选择状态。
   */
  const sketchV2ConstraintSelection = React.useMemo<string | null>(() => {
    if (v2EditDesign === undefined)
      return null;
    const entry = canvasSelectionForSketchPlane.find(
      (candidate) => candidate.kind === 'sketchV2Constraint'
        && candidate.sketchId === v2EditDesign.sketchId,
    );
    if (entry === undefined)
      return null;
    const constraintId = entry.sketchV2ConstraintId ?? entry.id;
    return constraintId === '' ? null : constraintId;
  }, [canvasSelectionForSketchPlane, v2EditDesign]);

  const selectSketchV2Constraint = React.useCallback((constraintId: string | null): void => {
    const design = v2EditDesign;
    const others = canvasSelectionForSketchPlane.filter(
      (entry) => !isSketchV2Selection(entry)
        && entry.kind !== 'sketchEntity'
        && entry.kind !== 'sketchConstraint',
    );
    if (constraintId === null || design === undefined) {
      setCanvasSelection(others);
      return;
    }
    setCanvasSelection([
      ...others,
      sketchV2ConstraintToCanvasSelection(design.sketchId, constraintId),
    ]);
  }, [canvasSelectionForSketchPlane, v2EditDesign, setCanvasSelection]);

  /** C2-W02：打开值弹层时捕获的写目标 pin（提交时纯逻辑三路重校验）。 */
  const v2DimensionEditPin = React.useMemo<SketchV2DimensionEditPin | undefined>(() => {
    if (v2EditGate.kind !== 'v2')
      return undefined;
    return {
      sketchId: v2EditGate.activeSketchId,
      designSketchId: v2EditGate.design.sketchId,
      connectionKey: connection?.key,
    };
  }, [v2EditGate, connection?.key]);

  /**
   * C2-W02：一次值弹层确认 = 一次 `applyV2Edit` 单 updateConstraintDimension
   * （纯逻辑重校验 pin/设计/约束身份/量纲/值域）。失败返回本地化文案，弹层
   * 保留输入；绝不回退 v1 applyUpdate/applyConstraintValue。
   */
  const commitV2DimensionEdit = React.useCallback(async (
    pin: SketchV2DimensionEditPin,
    constraintId: string,
    quantityKind: SketchV2DimensionQuantityKind,
    value: number,
    expression?: PersistedExpression | null,
  ): Promise<string | undefined> => {
    // R-SKETCH-24 gap 6（default off）：账本隐藏的关系生成尺寸零写拒绝
    // （防御纵深；标签显示过滤未在本切片接线，见证据文档已知残留）。
    if (v2RelationVisibility.hiddenConstraintIds.has(constraintId)) {
      return t('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-edit/relation-product-hidden',
        path: `constraint:${constraintId}`,
      });
    }
    try {
      const result = await commitSketchV2DimensionEdit({
        system: sketchSystem,
        activeSketchId: usePartStudioStore.getState().sketch.activeSketchId,
        currentConnectionKey: connection?.key,
        pin,
        constraintId,
        quantityKind,
        value,
        ...(expression === undefined ? {} : { expression }),
      });
      if (!result.ok)
        return sketchDimensionV2FailureMessage(result.failure);
      if (!result.outcome.ok) {
        // Phase A：表达式提交失败以稳定 code/path/reason 呈现；非表达式
        // 载荷保持既有文案键（off 行为逐字不变）。
        if (expression !== undefined) {
          return sketchV2DimensionExpressionBackendFailureText(
            t,
            sketchV2DimensionExpressionBackendFailure(result.outcome),
          );
        }
        return t(sketchDimensionV2OutcomeMessageKey(result.outcome), {
          code: result.outcome.code,
          error: result.outcome.error,
        });
      }
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }, [sketchSystem, connection?.key, v2RelationVisibility, t]);

  // C2-W05（default-off）：稳定诊断本地化（code/reason/message 全部可见）。
  const notifySketchV2 = React.useCallback((
    messageKey: string,
    params: {
      readonly code?: string;
      readonly reason?: string;
      readonly message?: string;
      readonly path?: string;
    },
  ): void => {
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(
      OutputMessagePriority.Error,
      t(messageKey, {
        code: params.code ?? '',
        reason: params.reason ?? '',
        message: params.message ?? '',
        path: params.path ?? '',
      }),
    ));
  }, [t]);
  const notifySketchV2Issue = React.useCallback((issue: SketchV2DeleteDragIssue): void => {
    notifySketchV2(issue.messageKey, {
      code: issue.code,
      reason: issue.reason,
      message: issue.message,
    });
  }, [notifySketchV2]);

  /**
   * Phase B（default off）：driving ↔ driven 右键切换——一次 `applyV2Edit`
   * 单 `updateConstraintDimension`（一次 undo）。本地/服务端失败只发错误
   * 通知，不做本地乐观翻转、不假成功；成功后由 `applyV2Edit` 刷新设计读面，
   * 显示 hook 自动重建标签（solved/参考标记）。
   */
  const commitV2DimensionDrivingChange = React.useCallback(async (
    pin: SketchV2DimensionEditPin,
    constraintId: string,
    driving: boolean,
    expression?: null,
  ): Promise<void> => {
    // R-SKETCH-24 gap 6（default off）：账本隐藏的关系生成尺寸不可切换驱动的从动。
    if (v2RelationVisibility.hiddenConstraintIds.has(constraintId)) {
      notifySketchV2('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-edit/relation-product-hidden',
        path: `constraint:${constraintId}`,
      });
      return;
    }
    try {
      const result = await commitSketchV2DimensionDrivingChange({
        system: sketchSystem,
        activeSketchId: usePartStudioStore.getState().sketch.activeSketchId,
        currentConnectionKey: connection?.key,
        pin,
        constraintId,
        driving,
        ...(expression === undefined ? {} : { expression }),
      });
      if (!result.ok) {
        IModelApp.notifications.outputMessage(new NotifyMessageDetails(
          OutputMessagePriority.Error,
          sketchDimensionV2FailureMessage(result.failure),
        ));
        return;
      }
      if (!result.outcome.ok) {
        IModelApp.notifications.outputMessage(new NotifyMessageDetails(
          OutputMessagePriority.Error,
          t(sketchDimensionV2OutcomeMessageKey(result.outcome), {
            code: result.outcome.code,
            error: result.outcome.error,
          }),
        ));
      }
    } catch (error) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        error instanceof Error ? error.message : String(error),
      ));
    }
  }, [sketchSystem, connection?.key, v2RelationVisibility, notifySketchV2, t]);

  /**
   * C2-W05：v2 Delete——把唯一选择权威中的 v2 entity/vertex/constraint 组成
   * **一个**批次（先级联 deleteConstraint，再 deleteEntity）；失败整批零写；
   * 成功清空 v2 选择（刷新与一次 undo 由 applyV2Edit/后端保证）。绝不回退 v1
   * `applyUpdate`/`updateSketch`。
   */
  const deleteSelectedSketchV2 = React.useCallback(async (): Promise<void> => {
    if (!canEdit)
      return;
    const system = sketchSystem;
    if (system === undefined)
      return;
    const activeId = usePartStudioStore.getState().sketch.activeSketchId;
    const gate = resolveSketchV2DeleteDragGate({
      editorMode: system.sketchV2EditorMode,
      v2Mode: system.sketchV2Mode,
      ...(system.v2Design === undefined ? {} : { designView: system.v2Design }),
      activeSketchId: activeId,
    });
    if (gate.kind === 'legacy')
      return;
    if (gate.kind === 'blocked') {
      // 删除上下文固定使用 deleteV2 文案（gate 的 write-target 码保持可见）。
      notifySketchV2('partStudio.sketch.deleteV2.unavailable', {
        code: gate.issue.code,
        reason: gate.issue.reason,
        message: gate.issue.message,
      });
      return;
    }
    const selection = usePartStudioStore.getState().canvas.selection;
    // P1-A 关系管理（default off）：Delete 命中生成产品时先走关系路由——
    // Pattern 生成实体/顶点 → 去重 skip（一批、一次 undo）；生成约束/
    // Mirror/混合选择 → 稳定拒绝（零写）。无 v2 条目 → 既有 Delete 逐字不变。
    if (sketchRelationsEnforce) {
      const relationSkip = planSketchV2RelationSkip(gate.design, selection);
      if (relationSkip.kind === 'error') {
        notifySketchV2('partStudio.sketch.editV2.failed', {
          code: relationSkip.issue.code,
          path: relationSkip.issue.path,
          reason: relationSkip.issue.reason,
          message: relationSkip.issue.message,
        });
        return;
      }
      if (relationSkip.kind === 'skip') {
        let skipOutcome: SketchV2EditOutcome;
        try {
          skipOutcome = await commitSketchV2RelationSkip(system, relationSkip.plan);
        } catch (error) {
          notifySketchV2('partStudio.sketch.editV2.failed', {
            code: 'web-sketch-v2-edit/transport-failed',
            path: 'applySketchEdit',
            message: error instanceof Error ? error.message : String(error),
          });
          return;
        }
        if (!skipOutcome.ok) {
          notifySketchV2('partStudio.sketch.editV2.failed', {
            code: skipOutcome.code,
            path: skipOutcome.path ?? 'applySketchEdit',
            message: skipOutcome.error,
          });
          return;
        }
        IModelApp.notifications.outputMessage(new NotifyMessageDetails(
          OutputMessagePriority.Success,
          t('partStudio.sketch.relationManage.skipped', { count: relationSkip.plan.instanceCount }),
        ));
        const current = usePartStudioStore.getState().canvas.selection;
        setCanvasSelection(current.filter((entry) => !isSketchV2Selection(entry)));
        return;
      }
      // relationSkip.kind === 'none'：既有 planSketchV2Delete 逐字不变。
    }
    // R-SKETCH-24 gap 6：账本隐藏的关系产品零写拒绝（选择可能来自设计头变化
    // 前的陈旧条目；防御纵深，绝不静默删除）。
    const planned = planSketchV2Delete(gate.design, selection, v2RelationVisibility);
    if (!planned.ok) {
      notifySketchV2Issue(planned.issue);
      return;
    }
    const { constraintIds, entityIds } = planned.plan;
    if (constraintIds.length === 0 && entityIds.length === 0)
      return;
    let outcome: SketchV2EditOutcome;
    try {
      outcome = await system.applyV2Edit((builder) => {
        for (const constraintId of constraintIds)
          builder.deleteConstraint(constraintId);
        for (const entityId of entityIds)
          builder.deleteEntity(entityId);
      });
    } catch (error) {
      notifySketchV2('partStudio.sketch.deleteV2.failed', {
        code: 'web-sketch-v2-edit/transport-failed',
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    if (!outcome.ok) {
      notifySketchV2('partStudio.sketch.deleteV2.failed', {
        code: outcome.code,
        message: outcome.error,
      });
      return;
    }
    const current = usePartStudioStore.getState().canvas.selection;
    setCanvasSelection(current.filter((entry) => !isSketchV2Selection(entry)));
  }, [
    canEdit,
    sketchSystem,
    sketchRelationsEnforce,
    v2RelationVisibility,
    notifySketchV2,
    notifySketchV2Issue,
    setCanvasSelection,
  ]);

  /**
   * P1-A 关系管理（default off）：
   * - 「Edit pattern」→ 既有 gizmo 会话的编辑模式（`startSketchPattern(kind,
   *   { relationId })`）；
   * - 「Edit mirror」→ store 一次性 handoff + 生产 `Sketch.Mirror` 编辑会话
   *   （`IModelApp.tools.run` 无参数通道；seeds 固定、仅换轴）。
   * 目标 relation 必须仍在当前设计中且 kind 与菜单一致；否则零写稳定拒绝。
   * 与 pattern 会话/create Mirror 工具互斥（不覆盖未完成的 gizmo 草稿）。
   */
  const handleEditRelation = React.useCallback((
    target: {
      readonly relationId: string;
      readonly relationKind: 'linearPattern' | 'circularPattern' | 'mirror';
    },
  ): void => {
    if (!canEdit || !sketchRelationsEnforce) return;
    const design = v2EditDesign;
    if (!v2EditEnabled || design === undefined) {
      notifySketchV2('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-edit/design-not-active',
        path: 'sketch.activeSketchId',
        message: 'no editable v2 design is loaded',
      });
      return;
    }
    const relation = findSketchV2RelationById(design, target.relationId);
    if (relation === undefined || relation.kind !== target.relationKind) {
      notifySketchV2('partStudio.sketch.editV2.failed', {
        code: 'web-sketch-v2-relations/relation-not-found',
        path: 'editRelations',
        message: 'the relation no longer exists or changed kind; no edit session was started',
      });
      return;
    }
    if (target.relationKind !== 'mirror') {
      startSketchPattern(target.relationKind === 'linearPattern' ? 'linear' : 'circular', {
        relationId: target.relationId,
      });
      return;
    }
    // Mirror 仅换轴：与 pattern gizmo / 已激活的 Mirror 工具互斥（同一画布
    // 指针/同一工具实例；避免 handoff 被前任工具或创建流程吞掉）。
    if (usePartStudioStore.getState().sketch.pattern != null) {
      notifySketchV2('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-relations/system-unavailable',
        path: 'sketch.pattern',
        message: 'finish or cancel the active pattern session before editing a mirror relation',
      });
      return;
    }
    const activeToolId = IModelApp.toolAdmin?.activeTool?.toolId;
    if (activeToolId === 'Sketch.Mirror') {
      notifySketchV2('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-relations/system-unavailable',
        path: 'Sketch.Mirror',
        message: 'the Mirror tool is already active; exit it before starting Edit mirror',
      });
      return;
    }
    const resolved = resolveSketchV2MirrorEditRelation(design, target.relationId);
    if (!resolved.ok) {
      notifySketchV2('partStudio.sketch.editV2.failed', {
        code: resolved.issue.code,
        path: resolved.issue.path,
        reason: resolved.issue.reason,
        message: resolved.issue.message,
      });
      return;
    }
    if (!startSketchMirrorEdit(target.relationId)) {
      notifySketchV2('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-relations/system-unavailable',
        path: 'sketch.mirrorEdit',
        message: 'the mirror edit session was not accepted; nothing was written',
      });
      return;
    }
    usePartStudioStore.getState().setActiveTool('Sketch.Mirror');
    void Promise.resolve(IModelApp.tools.run('Sketch.Mirror')).then(
      (started) => {
        if (started) return;
        // 工具未启动：清 handoff（不让下一次 Mirror 误入编辑态）并零写报错。
        clearSketchMirrorEdit();
        usePartStudioStore.getState().setActiveTool(null);
        notifySketchV2('partStudio.sketch.editV2.unavailable', {
          code: 'web-sketch-v2-relations/system-unavailable',
          path: 'tools.run',
          message: 'the Sketch.Mirror tool did not start; no edit session was started',
        });
      },
      (error: unknown) => {
        clearSketchMirrorEdit();
        usePartStudioStore.getState().setActiveTool(null);
        notifySketchV2('partStudio.sketch.editV2.unavailable', {
          code: 'web-sketch-v2-relations/system-unavailable',
          path: 'tools.run',
          message: error instanceof Error ? error.message : String(error),
        });
      },
    );
  }, [
    canEdit, sketchRelationsEnforce, v2EditDesign, v2EditEnabled, startSketchPattern,
    startSketchMirrorEdit, clearSketchMirrorEdit, notifySketchV2,
  ]);

  /**
   * P1-A 关系管理（default off）：「Skip instance」→ 重新校验目标实例仍在
   * 最新账本中 active/in-grid，然后**一次** `applyV2Edit` 批量 skip（一次
   * undo）；失败零写稳定码。
   */
  const handleSkipRelationInstances = React.useCallback(async (
    ops: readonly { readonly relationId: string; readonly instanceIndex: number }[],
  ): Promise<void> => {
    if (!canEdit || !sketchRelationsEnforce) return;
    const system = sketchSystem;
    const design = system?.v2Design?.design;
    if (system === undefined || design === undefined) {
      notifySketchV2('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-edit/design-not-active',
        path: 'sketch.activeSketchId',
        message: 'no editable v2 design is loaded',
      });
      return;
    }
    const deduped = new Map<string, { relationId: string; instanceIndex: number }>();
    for (const op of ops) {
      const relation = findSketchV2RelationById(design, op.relationId);
      if (relation === undefined) {
        notifySketchV2('partStudio.sketch.editV2.failed', {
          code: 'web-sketch-v2-relations/relation-not-found',
          path: 'editRelations',
          message: 'the relation no longer exists; no instance was skipped',
        });
        return;
      }
      if (relation.kind !== 'linearPattern' && relation.kind !== 'circularPattern') {
        notifySketchV2('partStudio.sketch.editV2.failed', {
          code: 'web-sketch-v2-relations/skip-unsupported',
          path: `editRelations[${op.relationId}].kind`,
          message: 'per-instance skip is only available for pattern relations',
        });
        return;
      }
      const instance = relation.instances.find((candidate) => candidate.index === op.instanceIndex);
      if (instance === undefined) {
        notifySketchV2('partStudio.sketch.editV2.failed', {
          code: 'web-sketch-v2-relations/unknown-selection',
          path: `editRelations[${op.relationId}].instances`,
          message: `instance ${op.instanceIndex} is not present in the relation ledger`,
        });
        return;
      }
      if (!isSketchV2RelationInstanceVisible(relation, instance)) {
        notifySketchV2('partStudio.sketch.editV2.failed', {
          code: 'web-sketch-v2-edit/relation-product-hidden',
          path: `editRelations[${op.relationId}].instances[${op.instanceIndex}]`,
          message: 'the instance is not active or is out of grid in the ledger',
        });
        return;
      }
      deduped.set(`${op.relationId}:${op.instanceIndex}`, {
        relationId: op.relationId,
        instanceIndex: op.instanceIndex,
      });
    }
    const plannedOps = [...deduped.values()];
    if (plannedOps.length === 0) return;
    const plan = {
      ops: plannedOps,
      relationIds: [...new Set(plannedOps.map((op) => op.relationId))],
      instanceCount: plannedOps.length,
    };
    let outcome: SketchV2EditOutcome;
    try {
      outcome = await commitSketchV2RelationSkip(system, plan);
    } catch (error) {
      notifySketchV2('partStudio.sketch.editV2.failed', {
        code: 'web-sketch-v2-edit/transport-failed',
        path: 'applySketchEdit',
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    if (!outcome.ok) {
      notifySketchV2('partStudio.sketch.editV2.failed', {
        code: outcome.code,
        path: outcome.path ?? 'applySketchEdit',
        message: outcome.error,
      });
      return;
    }
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(
      OutputMessagePriority.Success,
      t('partStudio.sketch.relationManage.skipped', { count: plan.instanceCount }),
    ));
    const current = usePartStudioStore.getState().canvas.selection;
    setCanvasSelection(current.filter((entry) => !isSketchV2Selection(entry)));
  }, [
    canEdit, sketchRelationsEnforce, sketchSystem, notifySketchV2, setCanvasSelection, t,
  ]);

  /**
   * P1-A 关系管理（default off）：确认框后「Delete pattern / Delete mirror」→
   * 一次 `deleteRelation` 批次（级联 tombstone 生成产品、seed 保留；下游引用
   * 守卫失败由服务端稳定码透出，零写）。
   */
  const handleDeleteRelation = React.useCallback(async (
    target: SketchV2RelationRemoveAction,
  ): Promise<void> => {
    if (!canEdit || !sketchRelationsEnforce) return;
    const system = sketchSystem;
    const design = system?.v2Design?.design;
    if (system === undefined || design === undefined) {
      notifySketchV2('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-edit/design-not-active',
        path: 'sketch.activeSketchId',
        message: 'no editable v2 design is loaded',
      });
      return;
    }
    const relation = findSketchV2RelationById(design, target.relationId);
    if (relation === undefined || relation.kind !== target.relationKind) {
      notifySketchV2('partStudio.sketch.editV2.failed', {
        code: 'web-sketch-v2-relations/relation-not-found',
        path: 'editRelations',
        message: 'the relation no longer exists or changed kind; nothing was deleted',
      });
      return;
    }
    let outcome: SketchV2EditOutcome;
    try {
      outcome = await commitSketchV2RelationDelete(system, target);
    } catch (error) {
      notifySketchV2('partStudio.sketch.editV2.failed', {
        code: 'web-sketch-v2-edit/transport-failed',
        path: 'applySketchEdit',
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    if (!outcome.ok) {
      notifySketchV2('partStudio.sketch.editV2.failed', {
        code: outcome.code,
        path: outcome.path ?? 'applySketchEdit',
        message: outcome.error,
      });
      return;
    }
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(
      OutputMessagePriority.Success,
      t(target.relationKind === 'mirror'
        ? 'partStudio.sketch.relationManage.deletedMirror'
        : 'partStudio.sketch.relationManage.deletedPattern'),
    ));
    const current = usePartStudioStore.getState().canvas.selection;
    setCanvasSelection(current.filter((entry) => !isSketchV2Selection(entry)));
  }, [
    canEdit, sketchRelationsEnforce, sketchSystem, notifySketchV2, setCanvasSelection, t,
  ]);

  /** 关系编辑提交成功：清空 v2 选择（生成 ID 可能随 count 变化新增）。 */
  const handlePatternRelationUpdated = React.useCallback((): void => {
    const current = usePartStudioStore.getState().canvas.selection;
    setCanvasSelection(current.filter((entry) => !isSketchV2Selection(entry)));
  }, [setCanvasSelection]);

  /**
   * P1-A 关系管理（default off）：上下文菜单的关系动作模型。仅 relations
   * enforce + v2 可写 + canEdit 时计算；off/非关系选择 → undefined（菜单逐字
   * 不变）。目标解析只读账本/唯一选择权威，零写。
   */
  const relationManageMenu = React.useMemo(() => {
    if (!sketchRelationsEnforce || !v2EditEnabled || v2EditDesign === undefined || !canEdit)
      return undefined;
    // 活动 gizmo/使用会话期间不提供关系动作（避免在编辑会话内再开删除/编辑）。
    if (sketchPatternSession !== null && sketchPatternSession !== undefined)
      return undefined;
    // `Sketch.Mirror`（创建或编辑态）激活期间不提供关系动作：避免 Edit mirror
    // 与同一工具实例/创建流程冲突（必须退出当前工具再进入编辑）。
    if (activeToolIdForSketchPicker === 'Sketch.Mirror')
      return undefined;
    const resolved = resolveSketchV2RelationMenu(v2EditDesign, canvasSelectionForSketchPlane);
    return resolved.kind === 'menu' ? resolved.model : undefined;
  }, [
    sketchRelationsEnforce, v2EditEnabled, v2EditDesign, canEdit,
    canvasSelectionForSketchPlane, sketchPatternSession, activeToolIdForSketchPicker,
  ]);

  /** C2-W05：拖拽开始 pin 写目标（活动草图元素 id + 连接 key + canonical 设计 id）。 */
  const handleSketchV2DragStart = React.useCallback((target: SketchV2EditTarget): void => {
    const design = v2EditDesign;
    if (!v2EditEnabled || design === undefined)
      return;
    const activeId = usePartStudioStore.getState().sketch.activeSketchId;
    if (!activeId || target.sketchId !== design.sketchId)
      return;
    v2DragPinRef.current = {
      sketchId: activeId,
      connectionKey: connection?.key,
      designSketchId: design.sketchId,
      entityId: target.entityId,
      vertexId: target.vertexId,
    };
    setV2DragPreview(null);
  }, [v2EditDesign, v2EditEnabled, connection?.key]);

  /** C2-W05：拖拽预览——纯显示层（计划失败即清空，不写 store/params）。 */
  const handleSketchV2DragPreview = React.useCallback((
    target: SketchV2EditTarget,
    delta: SketchV2VertexDragDelta,
  ): void => {
    const design = v2EditDesign;
    const pin = v2DragPinRef.current;
    if (!v2EditEnabled || design === undefined || pin === null)
      return;
    if (
      pin.entityId !== target.entityId
      || pin.vertexId !== target.vertexId
      || pin.sketchId !== usePartStudioStore.getState().sketch.activeSketchId
      || pin.connectionKey !== connection?.key
      || pin.designSketchId !== design.sketchId
    ) {
      setV2DragPreview(null);
      return;
    }
    const planned = planSketchV2VertexDrag(design, target, delta, v2RelationVisibility);
    setV2DragPreview(planned.ok
      ? buildSketchV2DisplayModel(planned.plan.previewDesign, {
          relationVisibility: v2RelationVisibility,
        })
      : null);
  }, [v2EditDesign, v2EditEnabled, v2RelationVisibility, connection?.key]);

  const handleSketchV2DragCancel = React.useCallback((): void => {
    v2DragPinRef.current = null;
    setV2DragPreview(null);
  }, []);

  /**
   * C2-W05：拖拽提交——释放时重新校验 pin（拖拽期间切草图/换连接 → 零写），
   * 依赖当前设计重新规划（稳定身份失效/共享移动不完整 → 零写），然后**一次**
   * `applyV2Edit`（每条 owner entity 一个 updateEntity）。成功清预览；失败恢复
   * 设计显示并本地化错误；一次 undo 由后端批次事务保证。
   */
  const handleSketchV2DragCommit = React.useCallback(async (
    target: SketchV2EditTarget,
    delta: SketchV2VertexDragDelta,
  ): Promise<void> => {
    const pin = v2DragPinRef.current;
    v2DragPinRef.current = null;
    const system = sketchSystem;
    const designView = system?.v2Design;
    const currentSketchId = usePartStudioStore.getState().sketch.activeSketchId;
    if (
      !v2EditEnabled
      || system === undefined
      || designView === undefined
      || pin === null
      || pin.sketchId !== currentSketchId
      || pin.connectionKey !== connection?.key
      || designView.activeSketchId !== pin.sketchId
      || designView.design.sketchId !== pin.designSketchId
      || target.sketchId !== designView.design.sketchId
      || pin.entityId !== target.entityId
      || pin.vertexId !== target.vertexId
    ) {
      setV2DragPreview(null);
      notifySketchV2Issue(sketchV2WriteTargetChangedIssue(
        'sketch.activeSketchId',
        'the active sketch or connection changed during the drag; no write was dispatched',
      ));
      return;
    }
    const planned = planSketchV2VertexDrag(
      designView.design,
      target,
      delta,
      v2RelationVisibility,
    );
    if (!planned.ok) {
      setV2DragPreview(null);
      notifySketchV2Issue(planned.issue);
      return;
    }
    let outcome: SketchV2EditOutcome;
    try {
      outcome = await system.applyV2Edit((builder) => {
        for (const update of planned.plan.updates)
          builder.updateEntity(update.entityId, update.geometry);
      });
    } catch (error) {
      setV2DragPreview(null);
      notifySketchV2('partStudio.sketch.dragV2.failed', {
        code: 'web-sketch-v2-edit/transport-failed',
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    setV2DragPreview(null);
    if (!outcome.ok) {
      notifySketchV2('partStudio.sketch.dragV2.failed', {
        code: outcome.code,
        message: outcome.error,
      });
    }
  }, [
    v2EditEnabled,
    sketchSystem,
    v2RelationVisibility,
    connection?.key,
    notifySketchV2,
    notifySketchV2Issue,
  ]);

  // ADR-0018 S1d：Delete 删除选中草图曲线 → 一次 updateSketch；附着约束级联移除，
  // 点实体仍被引用时整单诚实拒收（纯逻辑见 internal/sketch-delete.ts）。
  const deleteSelectedSketchEntities = React.useCallback(async (selection: readonly SketchEntitySelection[]) => {
    if (!sketchSystem?.activeSketch || !canEdit)
      return;
    const curveIds = [...new Set(selection.filter((entry) => entry.part === 'curve').map((entry) => entry.entityId))];
    if (curveIds.length === 0)
      return;
    const result = deleteSketchEntities(
      sketchSystem.activeSketch.entities,
      sketchSystem.activeSketch.constraints,
      curveIds,
    );
    if (result.blockedEntities.length > 0) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Warning,
        t('partStudio.sketch.deleteBlocked'),
      ));
      return;
    }
    if (result.removedEntities.length === 0)
      return;
    const op = await sketchSystem.applyUpdate(result.entities, result.constraints);
    if (!op.ok) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.deleteFailed', { message: op.error ?? '' }),
      ));
      return;
    }
    const removed = new Set(result.removedEntities);
    setCanvasSelection(canvasSelectionForSketchPlane.filter((entry) =>
      entry.kind !== 'sketchEntity' || !removed.has(entry.entityId ?? -1)));
  }, [sketchSystem, canEdit, canvasSelectionForSketchPlane, setCanvasSelection, t]);

  // ADR-0018 S1b 补充（Onshape live 2026-11-12 草图图元右键菜单）：建构线翻转 /
  // 视图垂直于草图平面 / 适合窗口 / 放大选中实体——全部走既有 updateSketch/标准
  // ViewState，无第二数据源。
  const toggleSketchEntityConstruction = React.useCallback(async (entityId: number) => {
    const sketch = sketchSystem?.activeSketch;
    if (!sketch || !canEdit)
      return;
    const entities = sketch.entities.map((entity) => {
      if (entity.id !== entityId || entity.kind === 'point')
        return entity;
      const next = { ...entity } as SketchEntityDto & { construction?: boolean };
      if (next.construction)
        delete next.construction;
      else
        next.construction = true;
      return next;
    });
    const op = await sketchSystem.applyUpdate(entities, sketch.constraints);
    if (!op.ok) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.deleteFailed', { message: op.error ?? '' }),
      ));
    }
  }, [sketchSystem, canEdit, t]);
  const fitSketchEntities = React.useCallback(() => {
    const sketch = sketchSystem?.activeSketch;
    if (viewport && sketch)
      fitCameraToSketch(viewport, sketch.plane, sketch.entities);
  }, [viewport, sketchSystem?.activeSketch]);
  // 2026-11-13 Onshape live：「缩放到合适大小」= 可见内容取景（模型 ∪ 活动
  // 草图；空场景基准面兜底），不改旋转、不用 projectExtents。草图对话框/
  // ViewCube 菜单/画布右键/页签条共用本出口。
  const fitVisible = React.useCallback((): void => {
    void fitVisibleContent(viewport, sketchSystem?.activeSketch);
  }, [viewport, sketchSystem?.activeSketch]);
  const viewNormalToSketch = React.useCallback(() => {
    const sketch = sketchSystem?.activeSketch;
    if (viewport && sketch)
      orientCameraToSketchPlane(viewport, sketch.plane);
  }, [viewport, sketchSystem?.activeSketch]);
  // Onshape live 2026-11-12：草图图元右键「拉伸…/旋转…」退出草图编辑并打开
  // 对应特征对话框（对话框自动选最近草图；草图已逐次 updateSketch 持久化）。
  const openFeatureFromSketch = React.useCallback((featureType: 'extrude' | 'revolve') => {
    const store = usePartStudioStore.getState();
    store.exitSketch();
    store.openFeatureDialog({ mode: 'new', featureType });
  }, []);

  // Onshape live 2026-11-12：草图图元「复制/粘贴」——复制到会话剪贴板（内部
  // 约束随复制集重映射），粘贴在原位插入一次 updateSketch 并选中副本。
  const copySketchSelection = React.useCallback((selection: readonly SketchEntitySelection[]) => {
    const sketch = sketchSystem?.activeSketch;
    if (!sketch)
      return;
    copySketchEntities(sketch.entities, sketch.constraints, selection);
  }, [sketchSystem]);

  const pasteSketchSelection = React.useCallback(async () => {
    const sketch = sketchSystem?.activeSketch;
    if (!sketch || !canEdit)
      return;
    const result = pasteSketchClipboard(sketch.entities, sketch.constraints);
    if (!result.ok)
      return;
    const applied = await sketchSystem.applyUpdate(result.entities, result.constraints);
    if (!applied.ok) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.pasteFailed', { message: applied.error ?? '' }),
      ));
      return;
    }
    const others = canvasSelectionForSketchPlane.filter(
      (entry) => entry.kind !== 'sketchEntity' && entry.kind !== 'sketchConstraint',
    );
    const pasted = new Set(result.pastedCurveIds);
    setCanvasSelection([
      ...others,
      ...result.entities
        .filter((entity) => pasted.has(entity.id))
        .map((entity) => ({
          kind: 'sketchEntity' as const,
          id: `${sketch.id}:${entity.id}`,
          sketchId: sketch.id,
          entityId: entity.id,
          sketchPart: 'curve' as const,
        })),
    ]);
  }, [sketchSystem, canEdit, canvasSelectionForSketchPlane, setCanvasSelection, t]);

  const zoomToSketchEntity = React.useCallback((entityId: number) => {
    const sketch = sketchSystem?.activeSketch;
    if (!viewport || !sketch)
      return;
    const polyline = sketchEntitiesToWorldPolylines(
      sketch.entities.filter((entity) => entity.id === entityId),
      sketch.plane,
    )[0];
    if (!polyline || polyline.points.length === 0)
      return;
    const range = Range3d.createNull();
    for (const point of polyline.points)
      range.extendPoint(point);
    range.expandInPlace(1);
    viewport.view.lookAtVolume(range, viewport.viewRect.aspect, { paddingPercent: 0.25 });
    viewport.synchWithView();
  }, [viewport, sketchSystem?.activeSketch]);
  const isSketchEntityConstruction = React.useCallback((entityId: number): boolean => {
    const entity = sketchSystem?.activeSketch?.entities.find((candidate) => candidate.id === entityId);
    return entity !== undefined && entity.kind !== 'point'
      && (entity as { construction?: boolean }).construction === true;
  }, [sketchSystem?.activeSketch]);

  // 覆盖层命中通道：约束 glyph / 尺寸标签叠在实体线上，实体拾取层命中时让位。
  const sketchOverlayHitRef = React.useRef<((point: { x: number; y: number }) => boolean) | null>(null);
  // W20：尺寸标签命中通道（返回约束 id）——实体拾取层据此打开尺寸右键菜单。
  const sketchDimensionLabelHitRef =
    React.useRef<((point: { x: number; y: number }) => number | null) | null>(null);
  // C2-W02：v2 尺寸标签命中通道（布尔）——v2 实体拾取层据此让位给内联编辑器。
  const sketchV2DimensionOverlayHitRef =
    React.useRef<((point: { x: number; y: number }) => boolean) | null>(null);

  // ADR-0018 S1d 扩展：尺寸/约束选择（唯一选择权威的 sketchConstraint 条目）与
  // Delete 删除（updateSketch 移除该约束）；与实体选择互斥——选一类清另一类。
  const sketchConstraintSelection = React.useMemo<number | null>(() => {
    const sketch = sketchSystem?.activeSketch;
    if (!sketch)
      return null;
    const entry = canvasSelectionForSketchPlane.find(
      (candidate) => candidate.kind === 'sketchConstraint' && candidate.sketchId === sketch.id,
    );
    return entry?.constraintId ?? null;
  }, [canvasSelectionForSketchPlane, sketchSystem?.activeSketch]);
  const selectSketchConstraint = React.useCallback((constraintId: number | null) => {
    const sketch = sketchSystem?.activeSketch;
    const others = canvasSelectionForSketchPlane.filter(
      (entry) => entry.kind !== 'sketchEntity' && entry.kind !== 'sketchConstraint',
    );
    if (constraintId === null || !sketch) {
      setCanvasSelection(others);
      return;
    }
    setCanvasSelection([
      ...others,
      {
        kind: 'sketchConstraint' as const,
        id: `${sketch.id}:${constraintId}`,
        sketchId: sketch.id,
        constraintId,
      },
    ]);
  }, [canvasSelectionForSketchPlane, sketchSystem?.activeSketch, setCanvasSelection]);
  const deleteSelectedSketchConstraint = React.useCallback(async (constraintId: number) => {
    const sketch = sketchSystem?.activeSketch;
    if (!sketch || !canEdit)
      return;
    const constraints = sketch.constraints.filter((constraint) => constraint.id !== constraintId);
    if (constraints.length === sketch.constraints.length)
      return;
    const op = await sketchSystem.applyUpdate(sketch.entities, constraints);
    if (!op.ok) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.deleteFailed', { message: op.error ?? '' }),
      ));
      return;
    }
    setCanvasSelection(canvasSelectionForSketchPlane.filter(
      (entry) => entry.kind !== 'sketchConstraint' && entry.kind !== 'sketchEntity',
    ));
  }, [sketchSystem, canEdit, canvasSelectionForSketchPlane, setCanvasSelection, t]);
  /**
   * W31-A（2026-11-17 live）：尺寸菜单首行 = driving ↔ driven（参考尺寸）切换。
   * driven 不送求解器是 shared/backend 既有语义（本切片不改契约）；写面走既有
   * wholesale `updateSketch`：保序/保 id/refs/value，`nextDriven=false` 删除
   * `driven` 键（与 shared/ScenarioReplay「仅 true 才携带」口径一致）。
   *
   * 失败不改本地状态（本层无乐观本地副本；菜单已关，错误经既有
   * `sketchSystem.error` 透出）；不新增自定义撤销——wholesale updateSketch 是
   * 已登记的 E-5 非可逆 op，与既有草图改值/删除同口径。后端求解门禁会拒收
   * 过约束草图（产品不入库过约束，live 允许过约束并显示错误态，差异如实登记）。
   */
  const toggleSketchConstraintDriven = React.useCallback(async (constraintId: number, nextDriven: boolean) => {
    const sketch = sketchSystem?.activeSketch;
    if (!sketch || !canEdit)
      return;
    if (!sketch.constraints.some((constraint) => constraint.id === constraintId))
      return;
    await sketchSystem.applyUpdate(
      sketch.entities,
      withConstraintDriven(sketch.constraints, constraintId, nextDriven),
    );
  }, [sketchSystem, canEdit]);

  // 打开草图对话框重置平面选择；关闭时清空（下一次打开不继承旧面）。
  React.useEffect(() => {
    setSketchDraftPlane(null);
    setSketchFacePlane(null);
  }, [dialog.active]);

  // 特征树 Top/Front/Right 选择 = 草图平面选择（视口拾取同源；Origin 忽略）。
  React.useEffect(() => {
    if (dialog.active !== 'sketch') return;
    const plane = selectedDatumId === 'top'
      ? 'top'
      : selectedDatumId === 'front'
        ? 'front'
        : selectedDatumId === 'right'
          ? 'right'
          : null;
    if (plane) setSketchDraftPlane(plane);
  }, [dialog.active, selectedDatumId]);

  const handleSketchPlaneSelect = React.useCallback((plane: 'top' | 'front' | 'right') => {
    setSketchDraftPlane(plane);
    setSketchFacePlane(null);
    selectDatum(plane);
  }, [selectDatum]);

  /**
   * 草图平面选项（v1.29）：三基准面 + 特征树内成功 cPlane。命名与树一致（「平面 N」）。
   * cPlane 选项自带世界平面快照（SketchDialog 提交时原样下发并附 sourceFeatureId）。
   */
  const featureTypeLabel = React.useCallback((featureType: string): string => {
    const key = `partStudio.tree.featureTypes.${featureType}`;
    const label = t(key);
    return label === key ? featureType : label;
  }, [t]);

  const sketchPlaneOptions = React.useMemo(() => {
    const typeLabel = featureTypeLabel;
    return [
      ...(['top', 'front', 'right'] as const).map((id) => ({
        id,
        label: t(`partStudio.sketchDialog.planes.${id}`),
      })),
      // ADR-0017 Stage D：视口拾取的平面模型面（快照随选项下发，提交即快照入 params）。
      ...(sketchFacePlane
        ? [{ id: sketchFacePlane.id, label: t('partStudio.sketchDialog.facePlane'), plane: sketchFacePlane.plane }]
        : []),
      ...cPlanePlaneOptions(featureEntries, typeLabel),
    ];
  }, [featureEntries, sketchFacePlane, t]);

  // 源特征候选（featureMirror 2026-11-08 live 证据 / featurePattern 源 chips A4）：
  // 后端两能力的源均限 extrude/revolve/hole；抑制行不作为候选，id 直接取树条目
  // id，label 取树派生名（自定义重命名优先）——只影响显示，载荷仍是结构引用。
  const sourceFeatureOptions = React.useMemo<readonly FeatureDialogFeatureOption[]>(
    () => mapFeatureEntries(featureEntries, featureTypeLabel)
      .filter((node) => !node.isSuppressed
        && (node.type === 'extrude' || node.type === 'revolve' || node.type === 'hole'))
      .map((node) => ({ id: node.id, label: node.name, featureType: node.type })),
    [featureEntries, featureTypeLabel],
  );
  // F3（2026-11-16）：featurePattern 源 chips 只用于只读显示（载荷仍是结构引用
  // sourceFeatureIds）。被抑制的源不再出现在新插入候选里，但既有阵列仍引用它——
  // 显示表必须保留抑制行，否则 chip 回退成原始 id（0x…）。FeatureDialog 的
  // 源选择器仍用上面的过滤表（抑制行不可被新选为源）。
  const patternSourceLabelOptions = React.useMemo<readonly FeatureDialogFeatureOption[]>(
    () => mapFeatureEntries(featureEntries, featureTypeLabel)
      .filter((node) => node.type === 'extrude' || node.type === 'revolve' || node.type === 'hole')
      .map((node) => ({ id: node.id, label: node.name, featureType: node.type })),
    [featureEntries, featureTypeLabel],
  );

  /**
   * 新建特征默认名（C1）：Onshape 新建标题 = `<类型标签> <同类条目数+1>`。
   * 词条优先显式映射（布尔运算/镜像/特征阵列等与现有词库一致），未列出的类型
   * 回退树类型标签（未知类型再回退原始 featureType）；编辑模式仍用落库名。
   */
  const newFeatureLabel = React.useCallback((featureType: string): string => {
    const key = NEW_FEATURE_LABEL_KEYS[featureType];
    if (key !== undefined) {
      const label = t(key);
      if (label !== key) return label;
    }
    return featureTypeLabel(featureType);
  }, [t, featureTypeLabel]);
  const newFeatureName = React.useCallback(
    (featureType: string): string => nextFeatureName(featureType, featureEntries, newFeatureLabel),
    [featureEntries, newFeatureLabel],
  );

  const handleSketchDialogCancel = React.useCallback(() => {
    setSketchDraftPlane(null);
    setSketchFacePlane(null);
    selectDatum(null);
    closeDialog();
  }, [closeDialog, selectDatum]);
  // T6：草图模式覆盖层开关（os-30 栅格/约束）。
  const sketchActive = usePartStudioStore((s) => s.sketch.isActive);
  // 2026-11-13：绘制工具提交后保持激活（Onshape 连续绘制）。退出草图（✓/Esc/
  // 切 scope）必须停掉仍在活动的草图工具，否则回到特征环境后仍被 Sketch.*
  // 工具接管输入。
  const sketchActiveRef = React.useRef(sketchActive);
  React.useEffect(() => {
    const previous = sketchActiveRef.current;
    sketchActiveRef.current = sketchActive;
    if (!previous || sketchActive) return;
    const active = IModelApp.toolAdmin?.activeTool as
      { toolId?: string; exitTool?: () => Promise<void> } | undefined;
    const toolId = active?.toolId;
    if (typeof toolId === 'string' && /sketch/i.test(toolId))
      void active?.exitTool?.();
  }, [sketchActive]);
  // T6 评审 I-1：viewOnly 运行时切换 → 打开中的写面对话框整体收口（宿主职责）。
  // 语义线切分（B2 只读写门禁）：此处保持 store.viewOnly 直读——「仅查看模式」
  // 是用户主动切换，收口/菜单态语义不吃权限；写动作门走 canEdit prop（下方
  // 直通 FeatureDialog）。dialog.active 入参兼容盖「仅查看态下被打开」的对话框
  //（打开即收）。
  const viewOnly = usePartStudioStore((s) => s.viewOnly.isActive);
  React.useEffect(() => {
    if (viewOnly && dialog.active) closeDialog();
  }, [viewOnly, dialog.active, closeDialog]);
  // ADR-0020 S3b：仅查看/连接/scope 变化 → 变量面板整体收口（不跨模型残留）。
  React.useEffect(() => {
    if (viewOnly && variablesDialog.active) closeVariablesDialog();
  }, [viewOnly, variablesDialog.active, closeVariablesDialog]);
  React.useEffect(() => {
    closeVariablesDialog();
  }, [connection?.key, partStudioId, closeVariablesDialog]);

  const handleContextMenu = React.useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    // Onshape：右键拖拽（旋转/平移）结束不弹菜单；仅右键单击（无位移）弹。
    if (consumeRightDragMenuSuppression())
      return;
    setAnchor({ x: event.clientX, y: event.clientY });
  }, []);

  /** 右键按下重置一次性抑制标志（拖拽未产生 contextmenu 时下一次单击不受影响）。 */
  const handleCanvasMouseDown = React.useCallback((event: React.MouseEvent) => {
    if (event.button === 2)
      clearRightDragMenuSuppression();
  }, []);

  // SketchDialog（ADR-FT-08 S3 v2-only）自管 createSketchV2/deleteSketchV2 与
  // canEdit 门禁（提交态/就地错误归对话框自治，同 FeatureDialog 职责边界）；
  // 宿主回调=确认成功后的收合透传，不再向对话框透传 applyOp（R4：无 v1 写）。
  // M6-a T5：确认链顺带下发草图平面——result.plane 选项 id 经
  // sketchPlaneFromOption 映射为世界系三向量入 store.sketch.activeSketchPlane
  //（绘制工具的取点投影/AccuDraw 锁定数据源；非基准面 id → undefined → null=
  // 契约缺省 XY@z=0）。SketchDialog 已收口不改——平面经 onConfirm 载荷带出，
  // 宿主此处接线。
  const setActiveSketchPlane = usePartStudioStore((s) => s.setActiveSketchPlane);
  const exitSketch = usePartStudioStore((s) => s.exitSketch);
  const sketchActiveForDialog = usePartStudioStore((s) => s.sketch.isActive);
  const activeSketchIdForDialog = usePartStudioStore((s) => s.sketch.activeSketchId);
  const activeSketchPlaneForDialog = usePartStudioStore((s) => s.sketch.activeSketchPlane);
  // 2026-11-15 E4/S4b：右下角状态读数（仅草图模式）。点=画布 pointermove 局部
  // 订阅（rAF 合帧 + 3 位小数去重，见 useSketchCursorPoint）；长度=唯一选择
  // 权威 store.canvas.selection + 活动草图 DTO，不写模型状态。
  const sketchStatusPlane = React.useMemo(
    () => (sketchActive ? sketchSystem?.activeSketch?.plane ?? activeSketchPlaneForDialog : null),
    [sketchActive, sketchSystem?.activeSketch, activeSketchPlaneForDialog],
  );
  const sketchStatusLength = React.useMemo(
    () => (sketchActive
      ? resolveSketchStatusLength(sketchSystem?.activeSketch, sketchEntitySelection)
      : null),
    [sketchActive, sketchSystem?.activeSketch, sketchEntitySelection],
  );
  // AIRR 2026-11-12：草图阵列会话（canvas gizmo）。
  // P1-A 关系管理：会话/动作本身在上方读取（`sketchPatternSession`/
  // `startSketchPattern`，编辑入口同源）；这里只取取消动作。
  const cancelSketchPattern = usePartStudioStore((s) => s.cancelSketchPattern);
  // 2026-11-13：草图「使用」复用同一会话槽（kind='use'）。
  const sketchUseSession = sketchPatternSession?.kind === 'use';
  const patternGizmoKind: 'linear' | 'circular' | 'transform' | null =
    sketchPatternSession != null && sketchPatternSession.kind !== 'use' ? sketchPatternSession.kind : null;
  const activeSketchIdForUse = sketchSystem?.activeSketch?.id;
  const sourceSketchIdsForUse = React.useMemo(() => {
    if (!sketches || !activeSketchIdForUse)
      return [];
    const index = sketches.findIndex((entry) => entry.id === activeSketchIdForUse);
    return index > 0 ? sketches.slice(0, index).map((entry) => entry.id) : [];
  }, [sketches, activeSketchIdForUse]);
  // 草图空白右键「全部显示」：回显会话隐藏实体（EmphasizeElements 由树 effect 重算）。
  const hiddenIds = usePartStudioStore((s) => s.canvas.hiddenIds);
  const showNodes = usePartStudioStore((s) => s.showNodes);
  const showAllHidden = React.useCallback(() => {
    if (hiddenIds.length > 0)
      showNodes(hiddenIds);
  }, [hiddenIds, showNodes]);
  const finishActiveSketch = React.useCallback(() => {
    exitSketch();
    setActiveSketchPlane(null);
    setSketchDraftPlane(null);
    setSketchFacePlane(null);
    selectDatum(null);
    closeDialog();
  }, [closeDialog, exitSketch, selectDatum, setActiveSketchPlane]);
  const handleSketchConfirm = React.useCallback((result?: SketchDialogResult) => {
    // Onshape：同一个草图对话框既是创建框也是编辑框。创建成功后对话框
    // **不关闭**，切到编辑态；再次 ✓ = 完成并退出草图。
    if (sketchActiveForDialog) {
      // AIRR 2026-11-12：阵列 gizmo 未提交时，✓/右键「确认 草图」先提交；
      // 失败保持草图与阵列预览（不静默丢实例）。
      if (hasActiveSketchPattern()) {
        void commitActiveSketchPattern().then((ok) => {
          if (ok)
            finishActiveSketch();
        });
        return;
      }
      finishActiveSketch();
      return;
    }
    // v1.29：cPlane 选项自带世界快照（含 sourceFeatureId）；三基准面回退旧映射。
    setActiveSketchPlane(result ? (result.planeDto ?? sketchPlaneFromOption(result.plane) ?? null) : null);
    setSketchDraftPlane(result?.plane || null);
    // 保持 dialog.active='sketch'：下一步渲染为同一对话框的编辑态。
  }, [finishActiveSketch, setActiveSketchPlane, sketchActiveForDialog]);

  /**
   * 2026-11-13：草图「使用」拾取——把其它草图的线/点/圆/弧建成 projected 根实体，
   * 一次 updateSketch 提交（后端按源实时重投影）；工具保持激活可连续拾取。
   */
  const applySketchUsePick = React.useCallback(async (pick: SketchUsePick): Promise<void> => {
    const system = sketchSystem;
    const active = system?.activeSketch;
    if (!system || !active)
      return;
    const built = buildProjectedSketchEntity(
      { id: pick.sketch.id, plane: pick.sketch.plane, entities: pick.sketch.entities },
      pick.entity,
      { plane: active.plane, entities: active.entities, constraints: active.constraints },
    );
    if (!built.ok) {
      const message = built.error === 'non-parallel'
        ? t('partStudio.sketch.useNonParallel')
        : built.error === 'degenerate-source'
          ? t('partStudio.sketch.useDegenerate')
          : t('partStudio.sketch.useUnsupported');
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(OutputMessagePriority.Info, message));
      return;
    }
    const result = await system.applyUpdate([...active.entities, built.entity], active.constraints);
    if (!result.ok) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.useFailed', { message: result.error ?? '' }),
      ));
    }
  }, [sketchSystem, t]);

  /**
   * 2026-11-21 S1/S1b：模型边/端点/平面面拾取 → externalRefs 行（id/实体块分配），
   * 随 updateSketch 整表提交；投影几何由后端读面按快照合成（前端不写坐标）。
   */
  const applySketchUseBodyPick = React.useCallback(async (
    candidate: SketchUseModelCandidate,
  ): Promise<void> => {
    const system = sketchSystem;
    const active = system?.activeSketch;
    if (!system || !active)
      return;
    const externalRefs = active.externalRefs ?? [];
    const row = candidate.kind === 'face'
      ? buildBodyFaceExternalRefRow({
        id: nextExternalRefId(externalRefs),
        bodyKey: candidate.bodyKey,
        topologyRef: candidate.topologyRef,
        blockLength: candidate.blockLength,
        entities: active.entities,
        constraints: active.constraints,
        externalRefs,
      })
      : buildBodyEdgeExternalRefRow({
        id: nextExternalRefId(externalRefs),
        bodyKey: candidate.bodyKey,
        topologyRef: candidate.topologyRef,
        part: candidate.part,
        curveKind: candidate.curveKind,
        entities: active.entities,
        constraints: active.constraints,
        externalRefs,
      });
    if ('ok' in row) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.useFailed', { message: row.error }),
      ));
      return;
    }
    const result = await system.applyUpdate(
      active.entities,
      active.constraints,
      [...externalRefs, row],
    );
    if (!result.ok) {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(
        OutputMessagePriority.Error,
        t('partStudio.sketch.useFailed', { message: result.error ?? '' }),
      ));
    }
  }, [sketchSystem, t]);

  // 2026-11-21 S1：外部引用投影失败 → 最小失败提示（同码集合去重，仅发一次）。
  const projectionFailureRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const projection = sketchSystem?.projection;
    if (!projection || projection.status !== 'failed') {
      projectionFailureRef.current = null;
      return;
    }
    const key = [...new Set(projection.errors.map((error) => error.code))].sort().join(',');
    if (projectionFailureRef.current === key)
      return;
    projectionFailureRef.current = key;
    IModelApp.notifications.outputMessage(new NotifyMessageDetails(
      OutputMessagePriority.Error,
      projectionFailureMessage(t, projection),
    ));
  }, [sketchSystem?.projection, t]);

  const applySketchPattern = React.useCallback(async (
    entities: SketchEntityDto[],
    constraints: SketchConstraintDto[],
    instanceCurveIds: readonly number[][],
  ): Promise<{ ok: boolean; error?: string }> => {
    const system = sketchSystem;
    const active = system?.activeSketch;
    if (!system || !active)
      return { ok: false, error: 'no active sketch' };
    const result = await system.applyUpdate(entities, constraints);
    if (!result.ok)
      return { ok: false, error: result.error };
    const ids = [...new Set(instanceCurveIds.flat())];
    const others = canvasSelectionForSketchPlane.filter(
      (entry) => entry.kind !== 'sketchEntity' && entry.kind !== 'sketchConstraint',
    );
    setCanvasSelection([
      ...others,
      ...ids.map((entityId) => ({
        kind: 'sketchEntity' as const,
        id: `${active.id}:${entityId}`,
        sketchId: active.id,
        entityId,
        sketchPart: 'curve' as const,
      })),
    ]);
    return { ok: true };
  }, [sketchSystem, canvasSelectionForSketchPlane, setCanvasSelection]);

  /**
   * ADR-0017 Stage D：新建草图期间（选择工具未被暂停）视口拾取单个平面模型面
   * → 读该面缓存几何 → 生成 SketchPlaneDto 快照 → 设为草图平面选项。
   * 仅唯一面选择生效；多选/非面不改平面（不猜）。读取失败/非平面 → Error toast，
   * 绝不编造平面。读取经 BRep 命令协调器串行（hover 暂停→读完恢复）。
   */
  React.useEffect(() => {
    if (dialog.active !== 'sketch' || sketchActiveForDialog || !connection) return;
    const selection = canvasSelectionForSketchPlane;
    if (selection.length !== 1 || selection[0]!.kind !== 'face') return;
    const face = selection[0]!;
    const ownerBodyKey = face.ownerBodyKey;
    const cacheId = face.cacheId;
    if (ownerBodyKey === undefined || cacheId === undefined) return;
    const iModelKey = connection.key;
    let cancelled = false;
    void (async () => {
      let handle;
      try {
        handle = await withExclusiveBrepCommand(() =>
          readBrepFaceHandle(iModelKey, ownerBodyKey, cacheId));
      } catch {
        handle = undefined;
      }
      if (cancelled) return;
      const plane = handle ? sketchPlaneFromFaceHandle(handle) : undefined;
      if (!plane) {
        IModelApp.notifications.outputMessage(new NotifyMessageDetails(
          OutputMessagePriority.Error,
          t('partStudio.sketchDialog.facePlaneFailed'),
        ));
        return;
      }
      setSketchFacePlane({ id: face.id, plane });
      setSketchDraftPlane(face.id);
      selectDatum(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [dialog.active, sketchActiveForDialog, canvasSelectionForSketchPlane, connection, selectDatum, t]);

  // 2026-11-13（用户复核）：草图平面字段无下拉选择（Onshape live）。cPlane 作为
  // 草图平面改由**特征树选中**驱动：对话框新建态 + 单选 + 该节点是带世界平面的
  // cPlane 选项 → 设为草稿平面（与 Top/Front/Right 树选中同源语义）。
  const selectedNodeIds = usePartStudioStore((s) => s.tree.selectedNodeIds);
  React.useEffect(() => {
    if (dialog.active !== 'sketch' || sketchActiveForDialog)
      return;
    if (selectedNodeIds.length !== 1)
      return;
    const option = sketchPlaneOptions.find((entry) => entry.id === selectedNodeIds[0]);
    if (!option || !('plane' in option) || !option.plane)
      return;
    setSketchDraftPlane(option.id);
    setSketchFacePlane(null);
    selectDatum(null);
  }, [dialog.active, sketchActiveForDialog, selectedNodeIds, sketchPlaneOptions, selectDatum]);

  // 编辑既有草图（树双击/菜单）时：按落库平面回显到对话框字段。
  // v1.29：自定义平面的来源指针（sourceFeatureId）命中现存 cPlane 选项时显示「平面 N」，
  // 不再一律显示「自定义平面」；来源已删除/不在列表 → 保持自定义平面（诚实降级）。
  React.useEffect(() => {
    if (!sketchActiveForDialog || dialog.active !== 'sketch') return;
    const plane = datumPlaneFromSketch(activeSketchPlaneForDialog);
    if (plane === 'top' || plane === 'front' || plane === 'right') {
      setSketchDraftPlane(plane);
      return;
    }
    const sourceFeatureId = activeSketchPlaneForDialog?.sourceFeatureId;
    if (sourceFeatureId !== undefined
      && sketchPlaneOptions.some((option) => option.id === sourceFeatureId))
      setSketchDraftPlane(sourceFeatureId);
  }, [dialog.active, sketchActiveForDialog, activeSketchIdForDialog, activeSketchPlaneForDialog, sketchPlaneOptions]);

  const dialogSketchId = dialog.active === 'sketch' ? dialog.sketchId : undefined;

  // Onshape live（2026-11-12）：草图对话框标题=草图名（新建时为“草图 N”，
  // 编辑时为树内落库名），不是泛称「草图」。
  const sketchDialogName = React.useMemo(() => {
    const sketchEntries = featureEntries.filter((entry) => entry.featureType === 'sketch');
    const typeLabel = t('partStudio.tree.featureTypes.sketch');
    if (!sketchActiveForDialog) return `${typeLabel} ${sketchEntries.length + 1}`;
    const targetId = dialogSketchId ?? activeSketchIdForDialog;
    const mapped = mapFeatureEntries(sketchEntries, featureTypeLabel).find((node) => node.id === targetId);
    return mapped?.name ?? typeLabel;
  }, [featureEntries, t, sketchActiveForDialog, dialogSketchId, activeSketchIdForDialog, featureTypeLabel]);

  /**
   * B6 M-A5 T2：画布 body 删除接线（Task 1 选中桥落地后不留死路）。删除回调
   * 仅接受 `kind='part'` 且 id 命中 active authored body 的选择项：
   * - 取 BodyInfo.sourceFeatureId，applyOp(deleteFeature{featureId=源, targetBodyId=bodyKey})；
   * - 无 sourceFeatureId → Error toast「实体无驱动源，无法删除」，不发 op；
   * - 未命中 active authored body（陈旧/已被消费的选择 id）→ Error toast
   *   「实体已不可用，无法删除」，不发 op（不猜测，但也不静默——F1 终审修复）；
   * - 非 part 选择项不进入 body 删除（feature 选择不来自画布桥；保持既有未接线语义）；
   * - !canEdit → 防御性拒收（菜单「删除」已禁用，HITL 不打开）；
   * - 成功/失败 toast 与树删除同口径；不乐观改树（refresh 归 applyOp 内 onCommitted）。
   */
  const handleCanvasDelete = React.useCallback(
    async (selection: readonly CanvasSelection[]): Promise<void> => {
      if (!canEdit) return;
      // 主选择在尾（菜单模型同口径：selection[selection.length-1]）——仅 part
      // 主选择进入 body 删除；feature/face/edge 选择保持既有未接线语义。
      const primary = selection[selection.length - 1];
      if (!primary || primary.kind !== 'part') return;
      const body = bodies?.find(
        (candidate) => candidate.bodyKey === primary.id && candidate.active && candidate.authored !== false,
      );
      if (!body) {
        // 未命中 active authored body（选择桥残留的陈旧 id / body 已被消费）：
        // 不猜测，但也不静默——诚实 Error toast（F1 终审修复；此前的静默
        // no-op 让用户看到「删除无反应」的死路）。
        IModelApp.notifications.outputMessage(
          new NotifyMessageDetails(OutputMessagePriority.Error, t('partStudio.canvasMenu.deleteUnavailable')),
        );
        return;
      }
      if (!body.sourceFeatureId) {
        IModelApp.notifications.outputMessage(
          new NotifyMessageDetails(OutputMessagePriority.Error, t('partStudio.tree.noSourceFeature')),
        );
        return;
      }
      if (!applyOp) {
        console.warn(`[part-studio] 删除实体 ${primary.id}（applyOp 未接线）`);
        return;
      }
      const name = body.name ?? primary.label ?? primary.id;
      try {
        const result = await applyOp({
          kind: 'deleteFeature',
          featureId: body.sourceFeatureId,
          targetBodyId: body.bodyKey,
        });
        if (result.ok) {
          IModelApp.notifications.outputMessage(
            new NotifyMessageDetails(OutputMessagePriority.Success, t('partStudio.tree.deleteSuccess', { name })),
          );
        } else {
          IModelApp.notifications.outputMessage(
            new NotifyMessageDetails(OutputMessagePriority.Error, t('partStudio.tree.deleteFailed', { message: result.error })),
          );
        }
      } catch (err) {
        IModelApp.notifications.outputMessage(
          new NotifyMessageDetails(
            OutputMessagePriority.Error,
            t('partStudio.tree.deleteFailed', {
              message: err instanceof Error ? err.message : String(err),
            }),
          ),
        );
      }
    },
    [applyOp, bodies, canEdit, t],
  );

  /**
   * M-A5.2 T5：面/边「选中所属实体」宿主动作——清空当前子实体选择、树选中
   * owner、SelectionSet 同步 owner。后续画布选择由默认 Onshape 选择工具接管。
   */
  const handleSelectOwner = React.useCallback((bodyKey: string): void => {
    clearActiveOnshapeHighlight();
    const store = usePartStudioStore.getState();
    store.setSelectedNodeIds([bodyKey]);
    // X-03 单一权威：写 store.canvas.selection，再由唯一投影写点同步
    // connection.selectionSet。label 取 body 读面（不可用时缺省回退 id）。
    const body = bodies?.find((candidate) => candidate.bodyKey === bodyKey);
    applyCanvasSelection(connection, [
      { kind: 'part', id: bodyKey, label: body?.name },
    ]);
  }, [connection, bodies]);

  /**
   * M-A5.2 T5 / N3B：**edge** 删除（HITL 已确认）——用选择条目的持久拓扑 id
   * 调 editor SolidModelingCommand.deleteSubEntities，saveChanges 后清空选择。
   * 失败保持选择（可重拾），Error toast 透出后端/内核原文。
   *
   * face 删除是 blocked-kernel（ADR-MAP-10 S-K3）：先于命令/缓存/native 抛
   * 稳定 `blocked-kernel` ITwinError，由下方 catch 原样显示（含稳定码），绝不
   * 走成功 toast；即使菜单被绕过也不会产生删除。
   */
  const handleDeleteSubEntity = React.useCallback(
    async (selection: readonly CanvasSelection[]): Promise<void> => {
      try {
        assertEdgeOnlySubEntityDeleteSelection(selection);
        if (legacyDocumentReadOnly) {
          IModelApp.notifications.outputMessage(
            new NotifyMessageDetails(
              OutputMessagePriority.Error,
              'web-sketch-v2/legacy-document-read-only @ subentity:delete',
            ),
          );
          return;
        }
        if (!canEdit || !connection) return;
        await deleteSelectedSubEntity(connection, selection);
        clearActiveOnshapeSelection();
        IModelApp.notifications.outputMessage(
          new NotifyMessageDetails(
            OutputMessagePriority.Success,
            t('partStudio.canvasMenu.subEntityDeleteSuccess'),
          ),
        );
      } catch (err) {
        IModelApp.notifications.outputMessage(
          new NotifyMessageDetails(
            OutputMessagePriority.Error,
            t('partStudio.tree.deleteFailed', {
              message: err instanceof Error ? err.message : String(err),
            }),
          ),
        );
      }
    },
    [canEdit, connection, legacyDocumentReadOnly, t],
  );

  /**
   * ADR-0020 S3b：变量写面——唯一通道 `FeatureOp.updateVariables`（整表覆写，
   * 可逆）。成功后变量表由 Session 的 usePartStudioVariables 经 txns.onCommitted
   * 刷新（不落第二份前端事实源）；失败原样回给对话框（保留面板 + 就地错误）。
   */
  const commitVariables = React.useCallback(
    async (_dto: VariableDto, allVariables: readonly VariableDto[]) => {
      if (!canEdit)
        return { ok: false, error: t('partStudio.variables.errors.readonly') };
      if (!applyOp)
        return { ok: false, error: t('partStudio.variables.errors.notWired') };
      // P2-1/P1-1：当前 scope 表未成功落位（读取失败/切换中/刷新中）→ 禁止
      // 整表覆写。loading 优先（正常刷新不报读取失败）；未连接与读失败分开。
      const writeBlock = variableWriteBlockReason({
        loading: variablesLoading,
        ready: variablesReady,
        scopeActive: variablesScopeActive,
        error: variablesError,
      });
      if (writeBlock !== undefined)
        return { ok: false, error: t(variableWriteBlockI18nKey(writeBlock)) };
      // P2-2：树删除 / 另一次对话框提交在飞行中 → 拒绝并发整表写。
      if (!beginVariablesWrite())
        return { ok: false, error: t('partStudio.variables.errors.busy') };
      try {
        const result = await applyOp({ kind: 'updateVariables', variables: [...allVariables] });
        if (!result.ok)
          return { ok: false, error: result.error };
        // 提交后先 await 刷新再让对话框关闭：快速二次编辑/删除不会拿提交前的
        // 旧表重组（P2-5；onCommitted 也会刷新，这里只是把关闭手势排在后面）。
        await onRefreshVariables?.();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      } finally {
        endVariablesWrite();
      }
    },
    [
      applyOp, beginVariablesWrite, canEdit, endVariablesWrite, onRefreshVariables,
      t, variablesError, variablesLoading, variablesReady, variablesScopeActive,
    ],
  );

  /**
   * ADR-0020 S3b（D7）：尺寸字段未知 `#name` + Enter / 补全「新建变量…」→
   * 打开内联创建面板（预填 token/尺寸当前值）。默认类型固定 length（live
   * `#? = 0 deg` 是选择「角度」后的标题，初始默认未采到；P2-4 保持 length，
   * 量纲兼容由用户显式切类型 + S3a 后端门禁兜底）。创建成功后不关尺寸
   * 对话框：变量表刷新使 `#name` 转为有效态。
   */
  const openInlineCreateVariable = React.useCallback((request: VariableCreateRequest): void => {
    // P3-4：unit 不再入对话框状态（值字段单位由 type 派生）。
    // ADR-0020 S4c（review P2.2）：角度表达式字段（unit `°`）→ type=angle；
    // 否则字段的量纲门会立即拒收刚创建的 length 变量。
    usePartStudioStore.getState().openVariablesDialog({
      active: 'inline-create',
      name: request.name,
      valueText: request.valueText,
      type: variableTypeForInlineCreateUnit(request.unit),
      ...(request.anchor ? { anchor: request.anchor } : {}),
    });
  }, []);

  // 2026-11-13 Onshape live f4/f5：草图平面框——创建已选平面 / 编辑草图时显示。
  // 平面来源：活动草图落库平面 → 待建草稿平面（模型面/cPlane/三基准面）。
  const sketchPlaneFrame = React.useMemo<SketchPlaneDto | null>(() => {
    if (dialog.active !== 'sketch')
      return null;
    const activePlane = sketchSystem?.activeSketch?.plane;
    if (sketchActiveForDialog && activePlane)
      return activePlane;
    const id = sketchDraftPlane;
    if (!id)
      return null;
    if (sketchFacePlane?.id === id)
      return sketchFacePlane.plane;
    const option = sketchPlaneOptions.find((entry) => entry.id === id);
    if (option && 'plane' in option && option.plane)
      return option.plane;
    return sketchPlaneFromOption(id) ?? null;
  }, [dialog.active, sketchActiveForDialog, sketchSystem?.activeSketch, sketchDraftPlane, sketchFacePlane, sketchPlaneOptions]);
  // 草图实体范围（内容超出固定最小框时对称扩张；空草图回退模型范围）。
  const sketchFrameRange = React.useMemo(
    () => sketchSystem?.activeSketch
      ? sketchWorldRange(sketchSystem.activeSketch.plane, sketchSystem.activeSketch.entities)
      : undefined,
    [sketchSystem?.activeSketch],
  );

  // C2-W05：v2 拾取层的编辑入口（默认 undefined = 只读拾取，行为逐字不变）。
  const sketchV2EditOptions = React.useMemo<SketchV2EntityPickerEditOptions | undefined>(() => {
    if (!v2EditEnabled || v2EditDesign === undefined)
      return undefined;
    return {
      planeFrame: v2EditDesign.definition.plane.resolvedFrame,
      // R-SKETCH-24 gap 6：只有账本可见的 v2 条目才算可删除选择。
      hasDeletableSelection: canvasSelectionForSketchPlane.some(
        (entry) => isSketchV2Selection(entry)
          && !isSketchV2RelationProductSelectionHidden(v2RelationVisibility, entry),
      ),
      onDelete: deleteSelectedSketchV2,
      onDragStart: handleSketchV2DragStart,
      onDragPreview: handleSketchV2DragPreview,
      onDragCommit: handleSketchV2DragCommit,
      onDragCancel: handleSketchV2DragCancel,
    };
  }, [
    v2EditEnabled,
    v2EditDesign,
    v2RelationVisibility,
    canvasSelectionForSketchPlane,
    deleteSelectedSketchV2,
    handleSketchV2DragStart,
    handleSketchV2DragPreview,
    handleSketchV2DragCommit,
    handleSketchV2DragCancel,
  ]);

  // data-viewport-ready：M4-T2 视口下传锚点（结构断言/T5 适应视图接线前的就绪观测位）。
  return (
    <div
      className="part-studio-canvas"
      data-testid="part-studio-canvas"
      data-viewport-ready={viewport ? 'true' : 'false'}
      onMouseDown={handleCanvasMouseDown}
      onContextMenu={handleContextMenu}
    >
      <div ref={viewportRef} className="part-studio-viewport" data-testid="part-studio-viewport" />
      {sketchSystem?.legacyReadOnly && sketchSystem.activeSketch && (
        <div
          role="status"
          className="part-studio-scope-banner"
          data-testid="sketch-readonly-banner"
        >
          {t('partStudio.documentReadonly.sketchBanner')}
        </div>
      )}
      {viewCubeMode === 'itwin' ? (
        <React.Suspense fallback={null}>
          <ItwinViewCube
            viewport={viewport}
            connection={connection}
            displaySettings={displaySettings}
            onOpenGraphicsPreferences={() => setGraphicsPreferencesOpen(true)}
            onFitVisibleContent={fitVisible}
            onViewNormalToSketch={sketchActiveForDialog ? viewNormalToSketch : undefined}
          />
        </React.Suspense>
      ) : (
        <ViewCube
          viewport={viewport}
          displaySettings={displaySettings}
          onOpenGraphicsPreferences={() => setGraphicsPreferencesOpen(true)}
          onFitVisibleContent={fitVisible}
          onViewNormalToSketch={sketchActiveForDialog ? viewNormalToSketch : undefined}
        />
      )}
      {graphicsPreferencesOpen && displaySettings && (
        <GraphicsPreferencesDialog
          displaySettings={displaySettings}
          onClose={() => setGraphicsPreferencesOpen(false)}
        />
      )}

      {/* 新建草图：Onshape 风格平面视口拾取 + 顶部「选择草图平面」提示条。
          监听挂在 iTwin canvas，不阻挡旋转/缩放；树 Top/Front/Right 同样可选。 */}
      {dialog.active === 'sketch' && viewport && (
        <SketchPlanePicker
          viewport={viewport}
          selected={sketchDraftPlane === 'top' || sketchDraftPlane === 'front' || sketchDraftPlane === 'right'
            ? sketchDraftPlane
            : null}
          onSelect={handleSketchPlaneSelect}
          pendingSketchName={sketchActiveForDialog ? undefined : sketchDialogName}
          framePlane={sketchPlaneFrame}
          sketchRange={sketchFrameRange}
          frameLabel={sketchActiveForDialog ? sketchDialogName : undefined}
        />
      )}
      {/* ADR-0018 S1b：草图编辑态（无绘制工具激活）实体/控制点拾取与选中强调。 */}
      {sketchActiveForDecorations && !v2Active && sketchSystem?.activeSketch && (
        <SketchEntityPicker
          viewport={viewport}
          sketch={sketchSystem.activeSketch}
          selected={sketchEntitySelection}
          canEdit={canEdit && !sketchSystem?.legacyReadOnly}
          // 绘制工具激活时只保留右键菜单（菜单首项「退出 <工具>」），不拾取实体。
          interactive={activeToolIdForSketchPicker == null
            && !sketchUseSession
            && (!sketchPatternSession || sketchEntitySelection.length === 0)}
          contextMenuEnabled
          activeToolLabel={activeSketchToolLabel}
          onExitTool={exitActiveSketchTool}
          previewEntities={sketchPreviewEntities}
          onPreviewChange={setSketchPreviewEntities}
          onCommitDrag={commitSketchDrag}
          onDelete={deleteSelectedSketchEntities}
          onToggleConstruction={toggleSketchEntityConstruction}
          onViewNormalToPlane={viewNormalToSketch}
          onFitToSketch={fitSketchEntities}
          onZoomToEntity={zoomToSketchEntity}
          onExtrude={() => openFeatureFromSketch('extrude')}
          onRevolve={() => openFeatureFromSketch('revolve')}
          // FIX-2（2026-11-16 W8b review）：只读会话不下传 onTransform——菜单行
          // 以真实原因禁用，杜绝启动不可提交的变换 gizmo（ribbon 路径同门禁）。
          onTransform={canEdit && !legacyDocumentReadOnly && !sketchSystem?.legacyReadOnly
            ? () => startSketchPattern('transform')
            : undefined}
          onCopy={copySketchSelection}
          onPaste={pasteSketchSelection}
          isConstruction={isSketchEntityConstruction}
          sketchName={sketchDialogName}
          onFinishSketch={() => handleSketchConfirm()}
          onShowAll={showAllHidden}
          canShowAll={hiddenIds.length > 0}
          isOverlayPoint={(point) => sketchOverlayHitRef.current?.(point) ?? false}
          dimensionLabelHitTestRef={sketchDimensionLabelHitRef}
          onDeleteDimension={deleteSelectedSketchConstraint}
          onToggleDimensionDriven={toggleSketchConstraintDriven}
          onSelectionChange={(entries) => {
            const others = canvasSelectionForSketchPlane.filter(
              (entry) => entry.kind !== 'sketchEntity' && entry.kind !== 'sketchConstraint',
            );
            setCanvasSelection([
              ...others,
              ...entries.map((entry) => ({
                kind: 'sketchEntity' as const,
                id: `${entry.sketchId}:${entry.entityId}`,
                sketchId: entry.sketchId,
                entityId: entry.entityId,
                sketchPart: entry.part,
                ...(entry.handleIndex !== undefined ? { handleIndex: entry.handleIndex } : {}),
              })),
            ]);
          }}
        />
      )}
      {/* V2-B01 S2：v2 design-nominal 曲线/顶点拾取（stable ID → 唯一选择权威；
          无框选/右键；不是 iTwin 工具）。C2-W05（默认 off）：仅 active v2 设计 +
          editor=enforce + v2 mode≠off 时下传 edit（稳定顶点拖拽预览/提交与
          Delete）；否则只读拾取行为逐字不变。 */}
      {v2Active && v2DisplayModel && (
        <SketchV2EntityPicker
          viewport={viewport}
          model={v2DisplayModel}
          selected={v2SelectedPicks}
          interactive={activeToolIdForSketchPicker == null
            && !sketchUseSession
            && !sketchPatternSession}
          canEdit={canEdit && !legacyDocumentReadOnly}
          {...(sketchV2EditOptions === undefined ? {} : { edit: sketchV2EditOptions })}
          isOverlayPoint={(point) => sketchV2DimensionOverlayHitRef.current?.(point) ?? false}
          onSelectionChange={handleSketchV2SelectionChange}
        />
      )}
      {/* C2-W02（默认 off）：v2 尺寸标签内联编辑/选择。仅 enforce + 活动 v2
          设计 + 显示约束 + 可编辑时挂载；v1 路径与只读 v2 显示逐字不变。 */}
      {v2Active
        && showConstraintsForSketch
        && v2EditGate.kind === 'v2'
        && v2DimensionEditPin !== undefined
        && canEdit
        && !sketchPatternSession && (
        <SketchV2DimensionEditor
          viewport={viewport}
          annotations={v2DimensionAnnotations}
          glyphs={v2ConstraintGlyphAnnotations}
          design={v2EditGate.design}
          pin={v2DimensionEditPin}
          canEdit={canEdit && !legacyDocumentReadOnly}
          expressionMode={sketchSystem?.sketchV2DimensionExpressionMode ?? 'off'}
          drivenMode={sketchSystem?.sketchV2DrivenDimensionMode ?? 'off'}
          onChangeDriving={commitV2DimensionDrivingChange}
          selectedConstraintId={sketchV2ConstraintSelection}
          onSelectConstraint={selectSketchV2Constraint}
          onCommit={commitV2DimensionEdit}
          overlayHitTestRef={sketchV2DimensionOverlayHitRef}
          // C2-W06 E5：无绘制工具时悬停 glyph → 高亮引用实体（显示层；与 v1 同门）。
          onGlyphHover={activeToolIdForSketchPicker == null ? handleSketchV2GlyphHover : undefined}
        />
      )}
      {/* AIRR 2026-11-12：草图线性阵列 canvas gizmo（Onshape canvas manipulator）。
          P1-A Pattern relation（default off）：relations enforce + 活动 v2 面时
          同一 gizmo 走 v2 relation 分支（无 v1 activeSketch 也可挂载）。 */}
      {sketchActiveForDecorations
        && patternGizmoKind
        && viewport
        && (sketchSystem?.activeSketch !== undefined || (sketchRelationsEnforce && v2Active)) && (
        <SketchPatternGizmo
          // P1-A 关系管理：创建/编辑会话按 kind+relationId 重挂，本地手柄状态
          // 不跨会话残留（会话态不是持久身份）。
          key={`${patternGizmoKind}:${sketchPatternSession?.relationId ?? 'create'}`}
          viewport={viewport}
          {...(sketchSystem?.activeSketch !== undefined ? { sketch: sketchSystem.activeSketch } : {})}
          kind={patternGizmoKind}
          selected={sketchEntitySelection}
          v2SeedEntityIds={v2SelectedPatternSeedIds}
          editRelationRequested={sketchPatternSession?.relationId !== undefined}
          {...(patternEditRelation === undefined ? {} : { editRelation: patternEditRelation })}
          onRelationUpdated={handlePatternRelationUpdated}
          onApply={applySketchPattern}
          onCancel={cancelSketchPattern}
          onError={(message) => IModelApp.notifications.outputMessage(new NotifyMessageDetails(
            OutputMessagePriority.Error,
            message,
          ))}
        />
      )}
      {/* 2026-11-13：草图「使用」拾取覆盖层（草图源 + 2026-11-21 S1 模型边/端点）。 */}
      {sketchActiveForDecorations && sketchSystem?.activeSketch && sketchUseSession && viewport && connection && (
        <SketchUseOverlay
          viewport={viewport}
          connection={connection}
          partStudioId={partStudioId}
          sourceSketchIds={sourceSketchIdsForUse}
          bodies={bodies}
          onPick={applySketchUsePick}
          onPickBody={applySketchUseBodyPick}
          onError={(message) => IModelApp.notifications.outputMessage(new NotifyMessageDetails(
            OutputMessagePriority.Error,
            message,
          ))}
          onCancel={cancelSketchPattern}
        />
      )}
      {/* 2026-11-21 S1：外部引用投影失败观测面（失败封闭；宿主按 code 去重提示）。 */}
      {sketchActiveForDecorations && sketchSystem?.projection?.status === 'failed' && (
        <span
          data-testid="sketch-projection-status"
          data-status="failed"
          data-error-codes={[...new Set(sketchSystem.projection.errors.map((error) => error.code))].sort().join(',')}
          className="part-studio-plane-picker__marker"
          aria-hidden="true"
        />
      )}
      {/* ADR-0018 S1f：活动草图面域填充观测面（e2e；绘制在 SketchCurvesDecoration）。 */}
      {sketchActiveForDecorations && sketchSystem?.activeSketch && (
        <span
          data-testid="sketch-region-fills"
          data-count={(sketchSystem.activeSketch.regions ?? [])
            .filter((region) => (region.outerBoundary?.length ?? 0) >= 3).length}
          className="part-studio-plane-picker__marker"
          aria-hidden="true"
        />
      )}
      {/* ADR-0018 S1e：双击尺寸数值 → 内联改值（updateSketchConstraint）。
          尺寸标注在草图工具激活期间仍可见/可编辑（Onshape live：圆角工具生成 R
          后立即改值；非标签区域的点击不拦截，照常交给当前工具）。 */}
      {sketchActiveForDecorations && !v2Active && sketchSystem?.activeSketch && canEdit && showConstraintsForSketch && !sketchPatternSession && (
        <SketchDimensionEditor
          viewport={viewport}
          annotations={sketchAnnotations}
          glyphs={sketchConstraintGlyphs}
          overlayHitTestRef={sketchOverlayHitRef}
          dimensionLabelHitTestRef={sketchDimensionLabelHitRef}
          constraints={dimensionEditorConstraints}
          variables={partStudioVariables}
          onCreateVariable={openInlineCreateVariable}
          onCommit={async (constraintId, value, expression) => {
            // 2026-11-20 S2v：槽工具预览宽度——只取求值结果重建预览（live：
            // 预览表达式不落 expression，提交为数值）。
            if (constraintId === SLOT_PREVIEW_DIMENSION_ID)
              return commitSlotPreviewWidth(value);
            // ADR-0020 §2.6 D3：表达式 → wholesale updateSketch（约束带
            // expression；value 由后端权威覆盖）；纯数字仍走既有单值通道。
            if (expression !== undefined) {
              const sketch = sketchSystem.activeSketch;
              if (!sketch)
                return { ok: false, error: t('partStudio.sketch.system.notOpen') };
              const constraints = sketch.constraints.map((constraint) => constraint.id === constraintId
                ? { ...constraint, expression }
                : constraint);
              const result = await sketchSystem.applyUpdate(sketch.entities, constraints);
              return result.ok ? { ok: true } : { ok: false, error: result.error };
            }
            const result = await sketchSystem.applyConstraintValue(constraintId, value);
            return result.ok ? { ok: true } : { ok: false, error: result.error };
          }}
          onUnsupported={(kind) => IModelApp.notifications.outputMessage(new NotifyMessageDetails(
            OutputMessagePriority.Info,
            t('partStudio.sketch.dimensionUnsupported', { kind }),
          ))}
          selectedConstraintId={sketchConstraintSelection}
          onSelectConstraint={(constraintId) => {
            // 预览哨兵不是真实约束：不进入选择/删除通道。
            if (constraintId !== null && constraintId < 0)
              return;
            selectSketchConstraint(constraintId);
          }}
          onDeleteConstraint={deleteSelectedSketchConstraint}
          // E5：无绘制工具时悬停非尺寸约束 glyph → 高亮引用实体（显示层）。
          onGlyphHover={activeToolIdForSketchPicker == null ? handleGlyphHover : undefined}
        />
      )}
      {dialog.active === 'sketch' && sketchDraftPlane === null && (
        <div className="part-studio-plane-prompt" data-testid="sketch-plane-prompt" role="note">
          <span>{t('partStudio.sketchDialog.planePrompt')}</span>
          <button
            type="button"
            className="part-studio-plane-prompt__close"
            aria-label={t('partStudio.sketchDialog.cancel')}
            onClick={handleSketchDialogCancel}
          >
            ×
          </button>
        </div>
      )}

      {/* R2-WEB：草图读面错误可见面（useSketchSystem.error 稳定码，如非法 v2
          草图的 `code @ path`）。此前仅作为数据字段存在，UI 不可见。 */}
      {sketchSystem?.error !== undefined && (
        <div
          className="part-studio-canvas__sketch-error"
          role="alert"
          data-testid="part-studio-sketch-system-error"
          data-error={sketchSystem.error}
        >
          {sketchSystem.error}
        </div>
      )}

      {/* 连接相位覆盖层（M5-T2）：briefcase 失败错误面 / 下载中骨架。绝对定位
          叠加（z-index 低于草图覆盖层），viewport 区无重排——零布局跳动。错误
          面透传 error.message 原文 + 页面级 host 刷新入口（WebSocket/backend 重启
          后无公开重连 API，整页刷新是唯一诚实恢复路径）；骨架先行占位
          防「已连接+黑屏」。 */}
      {connectionError ? (
        <div
          className="part-studio-canvas__connection-error"
          data-testid="part-studio-connection-error"
          role="alert"
        >
          <p className="part-studio-canvas__connection-error-title">
            {t('partStudio.connection.errorTitle')}
          </p>
          <p className="part-studio-canvas__connection-error-message">{connectionError}</p>
          <p className="part-studio-canvas__connection-error-hint">
            {t('partStudio.connection.errorHint')}
          </p>
          <button
            type="button"
            className="part-studio-canvas__connection-error-reload"
            data-testid="part-studio-connection-reload"
            onClick={() => window.location.reload()}
          >
            {t('partStudio.connection.reload')}
          </button>
        </div>
      ) : connectionLoading ? (
        <div
          className="part-studio-canvas__connection-loading"
          data-testid="part-studio-connection-loading"
        >
          <span className="part-studio-canvas__connection-loading-bar" />
          <span className="part-studio-canvas__connection-loading-bar part-studio-canvas__connection-loading-bar--short" />
          <span className="part-studio-canvas__connection-loading-label">
            {t('partStudio.status.openingDocument')}
          </span>
        </div>
      ) : null}

      {/* T6 草图模式覆盖层（os-30）：仅约束标签。2026-11-02 渲染对齐：
          Onshape 草图不铺屏幕栅格，删除原纯视觉 24px lattice 覆盖层。 */}
      {sketchActive && !v2Active && (
        <div
          className="part-studio-canvas__sketch-constraints"
          data-testid="sketch-constraints-overlay"
          role="note"
        >
          {t('partStudio.sketch.constraintsOverlay')}
        </div>
      )}

      {/* 2026-11-02 Onshape live：尺寸标注 DOM 观测面（绘制由 viewer 装饰器
          完成；这里只暴露数量/文本给 e2e，视觉隐藏不占布局）。 */}
      {sketchActive && !v2Active && (
        <div
          className="part-studio-canvas__sketch-annotations"
          data-testid="sketch-annotations"
          data-count={sketchAnnotations.length}
          data-labels={sketchAnnotations.map((annotation) => annotation.text).join('|')}
          data-expression-labels={sketchAnnotations.map((annotation) => annotation.expressionText ?? '').join('|')}
          aria-hidden="true"
        />
      )}

      {/* 2026-11-02 Onshape live：光标旁阶段提示 + 实时尺寸（线长/角度、
          矩形宽高、圆/弧半径）。pointer-events:none，不挡拾取。 */}
      {sketchActive && <SketchToolFeedbackOverlay />}

      {/* Onshape：草图模式没有常驻「实体/约束/尺寸清单」面板。尺寸与偏移的
          值确认改为在标注/定侧位置弹出的浮层。 */}
      {sketchActive && sketchSystem && (
        <SketchValuePopup
          sketchSystem={sketchSystem}
          variables={partStudioVariables}
          onCreateVariable={openInlineCreateVariable}
        />
      )}

      {/* ADR-0020 S3b：变量对话框（命令新建/树行编辑/尺寸内联创建共用同一
          非模态面板；key 按寻址重挂，本地草稿不跨变量残留）。 */}
      {variablesDialog.active !== null && (
        <VariablesDialog
          key={variablesDialog.active === 'variables'
            ? `variables:${variablesDialog.variableId ?? 'new'}`
            : `inline:${variablesDialog.name}`}
          variant={variablesDialog.active}
          variables={partStudioVariables}
          variableId={variablesDialog.active === 'variables' ? variablesDialog.variableId : undefined}
          initialName={variablesDialog.active === 'inline-create' ? variablesDialog.name : undefined}
          initialValueText={variablesDialog.active === 'inline-create' ? variablesDialog.valueText : undefined}
          initialType={variablesDialog.active === 'inline-create' ? variablesDialog.type : undefined}
          anchor={variablesDialog.active === 'inline-create' ? variablesDialog.anchor : undefined}
          variablesLoading={variablesLoading}
          variablesReady={variablesReady}
          variablesScopeActive={variablesScopeActive}
          variablesError={variablesError}
          canEdit={canEdit && !legacyDocumentReadOnly}
          onCommit={commitVariables}
          onClose={closeVariablesDialog}
        />
      )}

      {/* 2026-11-15 E4/S4b Onshape live：右下角草图状态读数（长度/半径 + 光标
          世界点）。仅在草图模式且活动草图就绪时渲染；无数据自隐。 */}
      {sketchActive && !v2Active && sketchSystem?.activeSketch && (
        <SketchStatusReadoutLive
          viewport={viewport}
          plane={sketchStatusPlane}
          enabled={sketchActive && sketchSystem?.activeSketch !== undefined}
          length={sketchStatusLength}
        />
      )}

      {/* V2-B01 S1：v2 design-nominal 显示观测面（e2e 结构断言；实际绘制由
          SketchCurvesDecoration displayMode='designNominal' 完成）。 */}
      {v2Active && v2DisplayModel && (
        <span
          data-testid="sketch-v2-display"
          data-sketch-id={v2DisplayModel.sketchId}
          data-solver-state="design-nominal"
          data-curve-count={v2DisplayModel.curves.length}
          data-vertex-count={v2DisplayModel.vertices.length}
          data-point-count={v2DisplayModel.points.length}
          data-issue-count={v2DisplayModel.issues.length}
          data-issues={v2DisplayModel.issues.map((issue) => issue.code).join(',')}
          className="part-studio-plane-picker__marker"
          aria-hidden="true"
        />
      )}

      {/* D-2026-12-08-06 / ADR-MAP-21 §10（default-off）：草图 v2 设计实体/
          约束摘要 + 非法 flag/设计不可用稳定诊断。R-SKETCH-24 gap 12：写入
          状态跟随实际 VITE_SKETCH_V2_EDITOR 模式（read-only/shadow/writes/
          blocked），不再固定宣称只读；面板本身无 drag/无写入口。 */}
      {sketchSystem && (sketchActive || sketchSystem.sketchV2ModeIssue !== undefined) && (
        <SketchV2DesignReadout
          mode={sketchSystem.sketchV2Mode ?? 'off'}
          modeIssue={sketchSystem.sketchV2ModeIssue}
          editorMode={sketchSystem.sketchV2EditorMode ?? 'off'}
          editorModeIssue={sketchSystem.sketchV2EditorModeIssue}
          design={sketchSystem.v2Design}
          error={sketchSystem.v2DesignError}
        />
      )}

      <CanvasContextMenu
        anchor={anchor}
        onClose={() => setAnchor(null)}
        onDelete={handleCanvasDelete}
        onDeleteSubEntity={handleDeleteSubEntity}
        onSelectOwner={handleSelectOwner}
        canEdit={canEdit && !legacyDocumentReadOnly}
        connection={connection}
        onFitView={fitVisible}
        featureEditBlockedReason={featureEditBlockedReason}
        {...(relationManageMenu === undefined ? {} : { relationMenu: relationManageMenu })}
        onEditRelation={handleEditRelation}
        onSkipRelationInstances={handleSkipRelationInstances}
        onDeleteRelation={handleDeleteRelation}
        {...(v2Active
          ? { activeToolLabel: activeSketchToolLabel, onExitTool: exitActiveSketchTool }
          : {})}
      />

      {/* T6 内联非模态对话框（os-30/os-31：画布左上角，不遮罩画布）。
          M4-T6 T6-①：key 按模式寻址——edit=featureId（跨特征切换重挂，本地态
          不残留）；new='new-'+featureType（同类型连开亦重挂，上一单的距离/页签
          不泄漏进下一单）。 */}
      {dialog.active === 'feature' && (dialog.featureType === 'hole' ? (
        /* ADR-0006 切片 A：孔使用专用对话框（草图点+blind/throughAll），
           提交同走 FeatureService 的 hole op；不套用通用 FeatureDialog。
           F1（2026-11-16）：新建标题必须按树派生名编号（孔 N），不能再用 ribbon
           类型标签「孔」——可见标题仍是 Ø…↧… 摘要（HoleDialog 内）。 */
        <HoleDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-hole'}
          v2OnlyProductRoute={v2OnlyProductRoute}
          featureName={
            dialog.mode === 'edit'
              ? dialog.featureName
              : newFeatureName(dialog.featureType)
          }
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          previewOp={previewOp}
          connection={connection}
          viewport={viewport}
          connectionKey={connection?.key}
          sketches={sketches}
          bodies={bodies}
          canEdit={canEdit && !legacyDocumentReadOnly}
          // ADR-0020 S4c：孔径/孔深表达式复用页面持有多变量表与内联创建宿主。
          variables={partStudioVariables}
          variablesLoading={variablesLoading}
          variablesError={variablesError}
          variablesReady={variablesReady}
          onCreateVariable={openInlineCreateVariable}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : dialog.featureType === 'cPlane' ? (
        /* ADR-0006 切片 B1：cPlane 使用专用对话框（图元/偏移/偏移距离/反转法线），
           提交 insertFeature/updateParams；不套用通用 FeatureDialog。 */
        <CPlaneDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-cPlane'}
          featureName={dialog.mode === 'edit' ? dialog.featureName : newFeatureName('cPlane')}
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          canEdit={canEdit && !legacyDocumentReadOnly}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : dialog.featureType === 'shell' ? (
        /* T3：参数化抽壳使用专用对话框（面选择来自 store.canvas.selection，
           移除面 + 壁厚 + 方向；Hollow 契约未支持，不渲染假控件）。 */
        <ShellDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-shell'}
          featureName={dialog.mode === 'edit' ? dialog.featureName : newFeatureName('shell')}
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          previewOp={previewOp}
          connection={connection}
          viewport={viewport}
          bodies={bodies}
          initialFaces={dialog.mode === 'new' ? dialog.inputFaces : undefined}
          canEdit={canEdit && !legacyDocumentReadOnly}
          // ADR-0020 S4c：抽壳厚度表达式复用同一变量表/内联创建宿主。
          variables={partStudioVariables}
          variablesLoading={variablesLoading}
          variablesError={variablesError}
          variablesReady={variablesReady}
          onCreateVariable={openInlineCreateVariable}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : dialog.featureType === 'moveFace' ? (
        /* ADR-0014 UI 面：面来自唯一选择权威（路由快照 + 打开后存活选择），
           偏移/给定深度 + 距离；「重新应用圆角」后端未支持，禁用并提示。 */
        <MoveFaceDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-moveFace'}
          featureName={dialog.mode === 'edit' ? dialog.featureName : newFeatureName('moveFace')}
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          previewOp={previewOp}
          connection={connection}
          viewport={viewport}
          bodies={bodies}
          initialFaces={dialog.mode === 'new' ? dialog.inputFaces : undefined}
          canEdit={canEdit && !legacyDocumentReadOnly}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : dialog.featureType === 'draft' ? (
        <DraftDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-draft'}
          featureName={dialog.mode === 'edit' ? dialog.featureName : newFeatureName('draft')}
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          previewOp={previewOp}
          connection={connection}
          viewport={viewport}
          bodies={bodies}
          initialFaces={dialog.mode === 'new' ? dialog.inputFaces : undefined}
          canEdit={canEdit && !legacyDocumentReadOnly}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : dialog.featureType === 'transform' ? (
        /* ADR-0010 UI 面：XYZ 平动 / 世界轴旋转 / 均匀缩放 + 复制；
           目标实体插入时选择（编辑模式只读，创建时确定）。 */
        <TransformDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-transform'}
          featureName={
            dialog.mode === 'edit'
              ? dialog.featureName
              : newFeatureName('transform')
          }
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          previewOp={previewOp}
          connection={connection}
          viewport={viewport}
          bodies={bodies}
          canEdit={canEdit && !legacyDocumentReadOnly}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : dialog.featureType === 'splitPart' ? (
        /* ADR-0012 UI 面：单侧世界平面切分（目标实体 + XY/YZ/XZ + 偏移 +
           保留侧；面/保留工具/修剪/双侧未支持，静态诚实提示）。 */
        <SplitPartDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-splitPart'}
          featureName={
            dialog.mode === 'edit'
              ? dialog.featureName
              : newFeatureName('splitPart')
          }
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          previewOp={previewOp}
          connection={connection}
          viewport={viewport}
          bodies={bodies}
          canEdit={canEdit && !legacyDocumentReadOnly}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : dialog.featureType === 'featurePattern' ? (
        /* ADR-0007 切片 8：featurePattern 树行双击编辑。源特征/轴是结构引用
           （只读），可改 kind/count/spacing?/angle?；不渲染方向/面拾取等
           产品未支持的假控件。 */
        <FeaturePatternDialog
          key={dialog.mode === 'edit' ? dialog.featureId : 'new-featurePattern'}
          featureName={dialog.mode === 'edit' ? dialog.featureName : newFeatureName('featurePattern')}
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          features={patternSourceLabelOptions}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          applyOp={applyOp}
          previewOp={previewOp}
          connection={connection}
          viewport={viewport}
          canEdit={canEdit && !legacyDocumentReadOnly}
          // ADR-0020 S6：间距表达式复用页面持有的变量表与 S3b 内联创建宿主
          //（与 FeatureDialog/Hole/Shell 同源，不新建读取实例/RPC）。
          variables={partStudioVariables}
          variablesLoading={variablesLoading}
          variablesError={variablesError}
          variablesReady={variablesReady}
          onCreateVariable={openInlineCreateVariable}
          variablesDialogActive={variablesDialog.active}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ) : (
        <FeatureDialog
          v2OnlyProductRoute={v2OnlyProductRoute}
          key={
            dialog.mode === 'edit'
              ? dialog.featureId
              // B5：pattern 的 kind 参与寻址——同 featureType 的 linear/circular 两入口
              // 互切须重挂（否则 useState 初值不随 props 变化，仍停留旧 kind）。
              : `new-${dialog.featureType}${dialog.patternKind !== undefined ? `-${dialog.patternKind}` : ''}`
          }
          featureName={
            dialog.mode === 'edit'
              ? dialog.featureName
              // ADR-0020 S12：circular body pattern 的显示类型是 patternCircular
              //（标题/树行同源「环形阵列 N」）；linear 仍按 featureType 'pattern'。
              : newFeatureName(
                dialog.featureType === 'pattern' && dialog.patternKind === 'circular'
                  ? 'patternCircular'
                  : dialog.featureType,
              )
          }
          // F2：标题/toast 跟随实际提交类型（镜像特征作用域→特征镜像、
          // 布尔作用域→并集/差集），与树派生名同口径。
          featureNameForType={newFeatureName}
          featureId={dialog.mode === 'edit' ? dialog.featureId : undefined}
          mode={dialog.mode}
          // 编辑模式也必须知道特征类型（按类型回显/提交 updateParams）。
          featureType={dialog.featureType as LubanFeatureType | undefined}
          initialPatternKind={dialog.mode === 'edit' ? undefined : dialog.patternKind}
          applyOp={applyOp}
          previewOp={previewOp}
          leaseOk={leaseOk}
          canEdit={canEdit && !legacyDocumentReadOnly}
          sketches={sketches}
          features={sourceFeatureOptions}
          connection={connection}
          connectionKey={connection?.key}
          hasBodies={hasBodies}
          bodies={bodies}
          bodiesLoading={bodiesLoading}
          initialFaces={dialog.mode === 'new' ? dialog.inputFaces : undefined}
          bodiesError={bodiesError}
          initialParams={dialog.mode === 'edit' ? featureParams : undefined}
          paramsVersion={dialog.mode === 'edit' ? featureParamsVersion : undefined}
          paramsDigest={dialog.mode === 'edit' ? featureParamsDigest : undefined}
          paramsIdentityError={dialog.mode === 'edit' ? featureParamsIdentityError : undefined}
          featureInstanceId={dialog.mode === 'edit' ? featureInstanceId : undefined}
          refVersion={dialog.mode === 'edit' ? featureRefVersion : undefined}
          // ADR-0020 S4b：深度表达式复用页面持有的变量表与 S3b 内联创建宿主
          //（不新建读取实例/RPC；回调本身含写门/刷新/竞态守卫）。
          variables={partStudioVariables}
          variablesLoading={variablesLoading}
          variablesError={variablesError}
          variablesReady={variablesReady}
          onCreateVariable={openInlineCreateVariable}
          viewport={viewport}
          onConfirm={closeDialog}
          onCancel={closeDialog}
        />
      ))}
      {dialog.active === 'sketch' && (
        <SketchDialog
          sketchName={sketchDialogName}
          sketchId={dialogSketchId ?? activeSketchIdForDialog ?? undefined}
          editing={sketchActiveForDialog}
          planeId={sketchDraftPlane}
          planes={sketchPlaneOptions}
          onPlaneChange={(plane) => {
            setSketchDraftPlane(plane);
            // 非模型面选项（基准面/cPlane/清除）丢弃模型面快照。
            if (plane !== sketchFacePlane?.id) setSketchFacePlane(null);
            // 只有三基准面同步树选中；cPlane 是特征行，不写 datum 选中态。
            selectDatum(plane === 'top' || plane === 'front' || plane === 'right' ? plane : null);
          }}
          createSketchV2={createSketchV2}
          deleteSketchV2={deleteSketchV2}
          canEdit={canEdit && !legacyDocumentReadOnly}
          showConstraints={showConstraintsForSketch}
          onShowConstraintsChange={setShowConstraints}
          showExpressions={showExpressionsForSketch}
          onShowExpressionsChange={setShowExpressions}
          onConfirm={handleSketchConfirm}
          onCancel={handleSketchDialogCancel}
        />
      )}
    </div>
  );
}

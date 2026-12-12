/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * HoleDialog（ADR-0006 切片 A/A2 UI）——按 2026-11-05 live Onshape 证据
 * （私有数据仓 ui-evidence/quickstart-copy-hole-dialog-20261105）实现：
 *  单位页签（公制/Inch）、孔类型页签（简单/沉头孔/倒角孔——后两者暂未实现，
 *  禁用以防假成功）、要放置孔的草图点/曲线顶点、合并范围、孔类型/尺寸、起始平面、
 *  终止条件。
 * v1.27（切片 A2）：孔位同时接受草图 point 与曲线顶点（线端点/弧端点/圆心）。
 * v1.28（切片 A3）：沉头孔（counterbore）开放；倒角孔仍禁用。
 * 钻尖角固定 180°（平底），螺纹/倒角孔明确禁用；提交仍走 FeatureService 的 hole op。
 * ADR-0020 S8（shared 1.78）：孔径/孔深之外，沉头孔直径/深度、锥口直径/角度也接受
 *   表达式（`counterbore*Expression`/`countersink*Expression`）——求值数物化为
 *   对应 Mm/Deg 快照，原文随载荷；样式切换清除非适用键；锥口角度按度书写。
 */
import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  type BriefcaseConnection,
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
  type ScreenViewport,
} from '@itwin/core-frontend';
import { useTranslation } from 'react-i18next';
import { DialogHeaderButtons } from './DialogHeaderButtons.js';
import type {
  BodyInfo,
  FeatureOp,
  FeatureOpResult,
  HolePositionRefV2,
  HoleVertexRef,
  PreviewResult,
  VariableDto,
} from '@luban-cad/shared';
import {
  LubanFeatureRpcInterface,
  validateHolePositionRefsV2,
} from '@luban-cad/shared';
import { useWorkspaceRef } from '../../../common/workspace/use-workspace-ref.js';
import { FeaturePreviewOverlay } from '../canvas/FeaturePreviewOverlay.js';
import { useDialogCommandHandler } from '../internal/dialog-commands.js';
import { numericTextOr, readStoredExpression } from '../internal/feature-expression-field.js';
import { expressionModeForModelingFields } from '../internal/modeling-feature-flags.js';
import type { VariableCreateRequest } from '../internal/variables.js';
import {
  ExpressionNumberField,
  useExpressionField,
} from '../components/ExpressionNumberField.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import {
  readFeatureParamsV2,
  readSketchOrThrow,
} from '../internal/rpc-v2-readsurface.js';
import {
  currentRpcV2WriteMode,
  evaluateRpcV2CreateGate,
  evaluateRpcV2EditGate,
  formatRpcV2WriteIssue,
  planRpcV2CreatePreview,
  planRpcV2CreateWrite,
  planRpcV2Preview,
  planRpcV2Write,
} from '../internal/rpc-v2-write-gate.js';
import {
  buildSketchV2OutputView,
  classifySketchV2DesignRead,
  currentSketchV2OutputUiMode,
  formatSketchV2OutputUiIssue,
  parseSketchV2OutputRead,
  sketchV2HolePositionRefsFromView,
  sketchV2HoleSelectedKeysFromStoredRefs,
  sketchV2SelectionPins,
  sketchV2SelectionPinsChanged,
  type SketchV2HolePositionRefsBuildResult,
  type SketchV2HolePositionView,
  type SketchV2OutputUiIssue,
  type SketchV2OutputView,
  type SketchV2SelectionPins,
} from '../internal/sketch-v2-output-ui.js';
import {
  currentSketchV2CanvasPickMode,
  sketchV2CanvasPickIssueMessage,
  useSketchV2CanvasPick,
  type SketchV2CanvasPickIssue,
} from '../internal/sketch-v2-canvas-pick.js';
import { V2CreateDeclarationHint, V2WriteDeclarationHint } from './V2WriteDeclarationHint.js';

const INCH_MM = 25.4;

export type HoleUnit = 'mm' | 'in';
export type HoleEndBound = 'blind' | 'throughAll' | 'upToNext';
export type HoleStyle = 'simple' | 'counterbore' | 'countersink';

interface HoleLocationOption {
  key: string;
  label: string;
  pointId?: number;
  vertex?: HoleVertexRef;
  /** v2 候选的 canonical 身份（只用于显示/测试定位；写载荷由 output 视图生成）。 */
  v2?: {
    readonly kind: 'point' | 'vertex';
    readonly entityId: string;
    readonly vertexId?: string;
  };
}

export interface HoleDialogSketchOption {
  id: string;
  label: string;
}

export interface HoleDialogProps {
  featureName: string;
  /** edit 模式：已落库 feature id（提交走 updateParams，否则 insertFeature）。 */
  featureId?: string;
  /** edit 模式：既有 hole 参数回显（HoleParams 落库形态，mm 数值）。 */
  initialParams?: unknown;
  /** R1-FIX：树行 params 代际声明/非法身份（v2 → 编辑门禁写）。 */
  paramsVersion?: 1 | 2;
  paramsDigest?: string;
  paramsIdentityError?: string;
  /** R2-WEB-WRITE：树行 v2 持久身份（enforce 下 v2 写的前置）。 */
  featureInstanceId?: string;
  refVersion?: 2;
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  /** 改参/插入预览（后端影子求值几何 → TileRpc 动态图形；失败静默无预览）。 */
  previewOp?: (op: FeatureOp) => Promise<PreviewResult>;
  connection?: BriefcaseConnection | null;
  viewport?: ScreenViewport | null;
  connectionKey?: string;
  sketches?: readonly HoleDialogSketchOption[];
  bodies?: readonly BodyInfo[];
  canEdit?: boolean;
  /** ADR-FT-08 S3：产品 v2-only 路径；legacy 草图为只读（不提交 v1 孔位）。 */
  v2OnlyProductRoute?: boolean;
  /** ADR-0020 S4c：Part Studio 变量表（Session 单点持有，PartStudioCanvas 透传）。 */
  variables?: readonly VariableDto[];
  variablesLoading?: boolean;
  variablesError?: string;
  variablesReady?: boolean;
  /** 内联创建变量请求（S3b 同一面板；不新建读取实例）。 */
  onCreateVariable?: (request: VariableCreateRequest) => void;
  onConfirm?: () => void;
  onCancel?: () => void;
}

function readInitialParams(value: unknown): {
  sketchId?: string; pointIds?: number[]; vertexRefs?: HoleVertexRef[]; diameterMm?: number;
  holeStyle?: HoleStyle; counterboreDiameterMm?: number; counterboreDepthMm?: number;
  countersinkDiameterMm?: number; countersinkAngleDeg?: number;
  endBound?: HoleEndBound; depthMm?: number; depthExpression?: string; tipAngleDeg?: number;
  diameterExpression?: string;
  direction?: 'forward' | 'backward';
} {
  if (typeof value !== 'object' || value === null) return {};
  const p = value as Record<string, unknown>;
  const expression = (key: string): string | undefined =>
    typeof p[key] === 'string' ? p[key] as string : undefined;
  return {
    sketchId: typeof p.sketchId === 'string' ? p.sketchId : undefined,
    pointIds: Array.isArray(p.pointIds) && p.pointIds.every((x) => typeof x === 'number')
      ? p.pointIds as number[] : undefined,
    vertexRefs: Array.isArray(p.vertexRefs)
      ? (p.vertexRefs as HoleVertexRef[]).filter((r) =>
        typeof r === 'object' && r !== null && typeof r.entityId === 'number'
        && (r.part === 'start' || r.part === 'end' || r.part === 'center'))
      : undefined,
    diameterMm: typeof p.diameterMm === 'number' ? p.diameterMm : undefined,
    diameterExpression: expression('diameterExpression'),
    holeStyle: p.holeStyle === 'counterbore'
      ? 'counterbore'
      : p.holeStyle === 'countersink' ? 'countersink' : p.holeStyle === 'simple' ? 'simple' : undefined,
    counterboreDiameterMm: typeof p.counterboreDiameterMm === 'number' ? p.counterboreDiameterMm : undefined,
    counterboreDepthMm: typeof p.counterboreDepthMm === 'number' ? p.counterboreDepthMm : undefined,
    countersinkDiameterMm: typeof p.countersinkDiameterMm === 'number' ? p.countersinkDiameterMm : undefined,
    countersinkAngleDeg: typeof p.countersinkAngleDeg === 'number' ? p.countersinkAngleDeg : undefined,
    // ADR-0020 S8 的四个表达式原文由 `readStoredExpression` 直接读（未触碰保留），
    // 不在此重复返回（P3 review：去 unused）。
    endBound: p.endBound === 'blind' || p.endBound === 'throughAll' || p.endBound === 'upToNext'
      ? p.endBound : undefined,
    depthMm: typeof p.depthMm === 'number' ? p.depthMm : undefined,
    depthExpression: expression('depthExpression'),
    tipAngleDeg: typeof p.tipAngleDeg === 'number' ? p.tipAngleDeg : undefined,
    direction: p.direction === 'backward' ? 'backward' : p.direction === 'forward' ? 'forward' : undefined,
  };
}

function numberText(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(4))) : '';
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 编辑回显的 v2 孔位结构引用（严格 shared validator；缺省=无 v2 结构引用）。 */
type InitialHolePositionRefs =
  | { readonly kind: 'absent' }
  | { readonly kind: 'v2'; readonly refs: readonly HolePositionRefV2[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function readInitialHolePositionRefs(value: unknown): InitialHolePositionRefs {
  if (!isRecordValue(value) || value.positionRefsV2 === undefined) return { kind: 'absent' };
  const validated = validateHolePositionRefsV2(value, 'params');
  if (!validated.ok || validated.value?.positionRefsV2 === undefined) {
    const first = validated.diagnostics[0];
    return {
      kind: 'invalid',
      issue: {
        code: first?.code ?? 'rpc-v2/invalid-envelope',
        path: first?.path === undefined || first.path === '' ? 'params.positionRefsV2' : first.path,
        message: first?.message ?? 'invalid positionRefsV2',
      },
    };
  }
  return { kind: 'v2', refs: validated.value.positionRefsV2 };
}


export function HoleDialog({
  featureName, featureId, initialParams, paramsVersion, paramsDigest, paramsIdentityError,
  featureInstanceId, refVersion,
  applyOp, previewOp, connection, viewport,
  connectionKey, sketches = [], bodies = [], canEdit = true, v2OnlyProductRoute = false,
  variables, variablesLoading = false, variablesError, variablesReady = true, onCreateVariable,
  onConfirm, onCancel,
}: HoleDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const partStudioId = useWorkspaceRef()?.modelId;
  const [legacySketchReadOnly, setLegacySketchReadOnly] = React.useState(false);
  // C3-W15（build-time 默认 off）：enforce 下先严格判定 v2；v2 草图的孔位
  // 引用仍是数字 entityId/pointId 契约，canonical output 身份无法映射 →
  // fail-closed（不伪造 pointIds/vertexRefs，不回退 legacy 坐标）。
  const v2OutputUiMode = currentSketchV2OutputUiMode();
  const variablesDialogActive = usePartStudioStore((s) => s.variablesDialog.active);
  const initial = React.useMemo(() => readInitialParams(initialParams), [initialParams]);
  // C3 v1.90 hole additive：编辑回显的 positionRefsV2 走 shared 严格 validator
  // （unknown key/kind/数字 id/与 legacy 互斥），仅 v2 路径消费；v1 逐字不变。
  const initialPositionRefs = React.useMemo(
    () => readInitialHolePositionRefs(initialParams),
    [initialParams],
  );
  const editMode = featureId !== undefined;
  // R1-FIX：已落库 params 含 v2 面/体身份或树行声明 v2 → web 不做 v2 编辑
  //（禁提交/禁预览，避免 stale 引用转发或静默 strip 后按 v1 改写）；非法
  // v2 身份给稳定 code/path。
  const paramsV2 = React.useMemo(
    () => readFeatureParamsV2('hole', initialParams, 'params'),
    [initialParams],
  );
  // R2-WEB-WRITE：hole params 无 v2 面/边字段（草图点寻址），行级 v2 身份 +
  // 合法 stored 参数即可安全生成 v2 载荷。
  const v2Gate = React.useMemo(
    () => evaluateRpcV2EditGate({
      mode: currentRpcV2WriteMode(),
      editMode,
      paramsVersion,
      paramsDigest,
      paramsIdentityError,
      featureInstanceId,
      refVersion,
      paramsV2,
      payloadSafe: true,
    }),
    [editMode, paramsVersion, paramsDigest, paramsIdentityError, featureInstanceId, refVersion, paramsV2],
  );
  const v2EditBlocked = v2Gate.kind === 'blocked';
  const v2EditIssue = v2Gate.kind === 'blocked' ? v2Gate.issue : undefined;
  // R2-WEB-WRITE-CREATE：hole 创建属后端 v2 insertFeature 安全类型（草图点寻址，
  // 无 v2 拓扑/体引用）——off=v1 不变；shadow=校验/预览零写；enforce=v2 声明。
  const createGate = React.useMemo(
    () => (editMode
      ? undefined
      : evaluateRpcV2CreateGate({ mode: currentRpcV2WriteMode(), featureType: 'hole' })),
    [editMode],
  );
  const createBlocked = createGate?.kind === 'blocked';
  const createIssue = createGate?.kind === 'blocked' ? createGate.issue : undefined;
  const createShadow = createGate?.kind === 'v2-shadow';
  const [sketchId, setSketchId] = React.useState<string>(() => initial.sketchId ?? sketches[0]?.id ?? '');
  const [options, setOptions] = React.useState<HoleLocationOption[] | undefined>(undefined);
  const [pointsError, setPointsError] = React.useState<string | undefined>(undefined);
  const [v2Issue, setV2Issue] = React.useState<SketchV2OutputUiIssue | undefined>(undefined);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  // C3 v1.90 hole（output UI enforce 且草图 v2 时才有值）：孔位候选/提交只来自
  // 同一严格 output 视图；undefined = v1 路径（既有 getSketch 语义逐字不变）。
  const [sketchV2Output, setSketchV2Output] = React.useState<SketchV2OutputView | undefined>(undefined);
  // v2 选择绑定 design/output pins；重读头变化 → 清空选择并要求重选。
  const v2SelectionPinsRef = React.useRef<SketchV2SelectionPins | undefined>(undefined);
  const [v2PinsChanged, setV2PinsChanged] = React.useState<
    { readonly previous: SketchV2SelectionPins; readonly next: SketchV2SelectionPins } | undefined
  >(undefined);
  // R-SKETCH-19（默认 off）：受控画布拾取——只在显式武装时监听画布，命中只回调
  // 既有候选键（与列表 checkbox 同一 setSelected），不写模型/选择权威。
  const canvasPickMode = currentSketchV2CanvasPickMode();
  const [canvasPickActive, setCanvasPickActive] = React.useState(false);
  const [canvasPickIssue, setCanvasPickIssue] = React.useState<SketchV2CanvasPickIssue | undefined>(undefined);
  const [unit, setUnit] = React.useState<HoleUnit>('mm');
  const [diameter, setDiameter] = React.useState(() => numberText(initial.diameterMm ?? 5) || '5');
  const [holeStyle, setHoleStyle] = React.useState<HoleStyle>(() => initial.holeStyle ?? 'simple');
  // S8：切换孔样式清除非适用样式表达式时，数值草稿的归位缺省（同新建默认）。
  // 缺省以契约 mm/deg 保存，写入草稿时按当前显示单位投影（英寸下不得把 10 mm
  // 当成 10 in 展示/物化；P2 review）。
  const defaultCounterboreDiameterMm = initial.counterboreDiameterMm ?? (initial.diameterMm ?? 5) * 2;
  const defaultCounterboreDepthMm = initial.counterboreDepthMm ?? initial.diameterMm ?? 5;
  const defaultCountersinkDiameterMm = initial.countersinkDiameterMm ?? (initial.diameterMm ?? 5) * 2;
  const defaultCountersinkAngleDeg = initial.countersinkAngleDeg ?? 90;
  const [counterboreDiameter, setCounterboreDiameter] = React.useState(
    () => numberText(defaultCounterboreDiameterMm) || '10',
  );
  const [counterboreDepth, setCounterboreDepth] = React.useState(
    () => numberText(defaultCounterboreDepthMm) || '5',
  );
  const [countersinkDiameter, setCountersinkDiameter] = React.useState(
    () => numberText(defaultCountersinkDiameterMm) || '10',
  );
  // v1.50：新建默认 118°（Onshape live 证据）；编辑旧库缺省按平底 180 回显，避免
  // 老特征改参时静默改几何。
  const [tipAngleDeg, setTipAngleDeg] = React.useState<number>(
    () => initial.tipAngleDeg ?? (featureId !== undefined ? 180 : 118),
  );
  const [countersinkAngle, setCountersinkAngle] = React.useState(
    () => numberText(defaultCountersinkAngleDeg) || '90',
  );
  const [endBound, setEndBound] = React.useState<HoleEndBound>(() => initial.endBound ?? 'blind');
  // 反向（Onshape oppositeDirection；live 证据 dialog.html 的「反向」控件）：
  // 缺省正向；落库 backward 回显，正向不发键（旧载荷兼容）。
  const [direction, setDirection] = React.useState<'forward' | 'backward'>(
    () => initial.direction === 'backward' ? 'backward' : 'forward',
  );
  const [depth, setDepth] = React.useState(() => numberText(initial.depthMm ?? 10) || '10');
  // ADR-0020 S4c：孔径/孔深表达式（契约单位 mm；单位切换只是显示投影）。
  const storedDiameterExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'diameterExpression'),
    [initialParams],
  );
  const diameterField = useExpressionField(storedDiameterExpression);
  const storedDepthExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'depthExpression'),
    [initialParams],
  );
  const depthField = useExpressionField(storedDepthExpression);
  // ADR-0020 S8（shared 1.78）：沉头孔直径/深度、锥口直径/角度表达式宿主控制器
  // （与孔径/孔深同构，复用 ExpressionNumberField 单一状态机）。
  const storedCounterboreDiameterExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'counterboreDiameterExpression'),
    [initialParams],
  );
  const counterboreDiameterField = useExpressionField(storedCounterboreDiameterExpression);
  const storedCounterboreDepthExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'counterboreDepthExpression'),
    [initialParams],
  );
  const counterboreDepthField = useExpressionField(storedCounterboreDepthExpression);
  const storedCountersinkDiameterExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'countersinkDiameterExpression'),
    [initialParams],
  );
  const countersinkDiameterField = useExpressionField(storedCountersinkDiameterExpression);
  const storedCountersinkAngleExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'countersinkAngleExpression'),
    [initialParams],
  );
  const countersinkAngleField = useExpressionField(storedCountersinkAngleExpression);
  const [targetBodyId, setTargetBodyId] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const epochRef = React.useRef(0);
  const initialSelectionPending = React.useRef(
    featureId !== undefined && (initial.pointIds !== undefined || initial.vertexRefs !== undefined),
  );
  // 初始回显只在挂载时语义有效（与既有 v1 预选一致）；用 ref 固定，避免
  // 父级重建 initialParams 对象导致 effect 重复读取。
  const initialRef = React.useRef(initial);
  const initialPositionRefsRef = React.useRef(initialPositionRefs);

  /** v2 孔位候选的可读标签 + canonical 身份（entityId / vertexId）。 */
  const v2VertexRoleLabel = React.useCallback(
    (role: NonNullable<SketchV2HolePositionView['role']>): string => {
      if (typeof role === 'string') {
        switch (role) {
          case 'start': return t('partStudio.holeDialog.v2RoleStart');
          case 'end': return t('partStudio.holeDialog.v2RoleEnd');
          case 'center': return t('partStudio.holeDialog.v2RoleCenter');
          case 'point': return t('partStudio.holeDialog.v2RolePoint');
          case 'anchor': return t('partStudio.holeDialog.v2RoleAnchor');
          case 'majorAxis': return t('partStudio.holeDialog.v2RoleMajorAxis');
          default: return t('partStudio.holeDialog.v2RoleMinorAxis');
        }
      }
      if ('vertex' in role) return t('partStudio.holeDialog.v2RoleVertex', { index: String(role.vertex) });
      if ('corner' in role) return t('partStudio.holeDialog.v2RoleCorner', { index: String(role.corner) });
      if ('controlPoint' in role) return t('partStudio.holeDialog.v2RoleControlPoint', { index: String(role.controlPoint) });
      return t('partStudio.holeDialog.v2RoleFitPoint', { index: String(role.fitPoint) });
    },
    [t],
  );
  const v2HolePositionLabel = React.useCallback((position: SketchV2HolePositionView): string => {
    if (position.kind === 'point') {
      return t('partStudio.holeDialog.v2IdentityLabel', {
        label: t('partStudio.holeDialog.pointLabel', { index: position.entityOrdinal }),
        id: position.entityId,
      });
    }
    const entityName = position.entityKind === 'line'
      ? t('partStudio.holeDialog.lineName', { id: position.entityId })
      : position.entityKind === 'arc'
        ? t('partStudio.holeDialog.arcName', { id: position.entityId })
        : position.entityKind === 'circle'
          ? t('partStudio.holeDialog.circleName', { id: position.entityId })
          : t('partStudio.holeDialog.splineName', { id: position.entityId });
    const roleName = position.role === undefined ? '' : v2VertexRoleLabel(position.role);
    return t('partStudio.holeDialog.v2IdentityLabel', {
      label: `${entityName} ${roleName}`.trim(),
      id: position.vertexId ?? position.entityId,
    });
  }, [t, v2VertexRoleLabel]);
  // v2 提交载荷计划：选择键 → positionRefsV2（全 pin canonical 身份）；空/非法
  // 选择时 kind!=ready（✓ 禁用，confirm/preview 零写）。
  const v2PositionRefsPlan: SketchV2HolePositionRefsBuildResult | undefined = React.useMemo(
    () => (sketchV2Output === undefined
      ? undefined
      : sketchV2HolePositionRefsFromView(sketchV2Output, selected)),
    [sketchV2Output, selected],
  );

  React.useEffect(() => {
    // 重读/换草图/换连接：清旧诊断；**不**在重读开始时强制退出拾取——
    // 新 output 到达后由 useSketchV2CanvasPick 的 pins 比对给 stale 稳定错误
    // （否则先卸载监听会吞掉 stale 证据）。换草图入口显式复位（handleSketchChange）。
    setCanvasPickIssue(undefined);
    if (!sketchId || !connectionKey) {
      setOptions(undefined);
      setPointsError(undefined);
      setV2Issue(undefined);
      setSelected(new Set());
      setSketchV2Output(undefined);
      setV2PinsChanged(undefined);
      v2SelectionPinsRef.current = undefined;
      return;
    }
    const epoch = ++epochRef.current;
    setPointsError(undefined);
    setV2Issue(undefined);
    setV2PinsChanged(undefined);
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const client = LubanFeatureRpcInterface.getClient();
    const failClosed = (issue: SketchV2OutputUiIssue): void => {
      setOptions(undefined);
      setSelected(new Set());
      setSketchV2Output(undefined);
      setV2Issue(issue);
      setPointsError(issue.reason === undefined
        ? t('partStudio.holeDialog.v2Unavailable', { code: issue.code, path: issue.path })
        : t('partStudio.holeDialog.v2UnavailableReason', {
          code: issue.code,
          path: issue.path,
          reason: issue.reason,
        }));
    };
    const applySketch = (rawSketch: unknown, enforceV2: boolean): void => {
      // R2-WEB：孔位读面统一走 readSketchOrThrow；非法 v2 草图整张拒收
      //（抛稳定 code/path → catch 置 pointsError，候选为空 → 零写）。
      const read = rawSketch === undefined
        ? undefined
        : readSketchOrThrow(rawSketch, `sketch:${sketchId}`);
      // C3-W15：enforce 下 getSketch 报 v2 身份与 design 判定矛盾 → fail-closed
      //（绝不用 legacy entities 伪造孔位）。
      if (enforceV2 && read?.identity.kind === 'v2') {
        failClosed({
          code: 'web-sketch-v2-output/design-invalid',
          path: `sketch:${sketchId}`,
          message: 'getSketch reports v2 fields while the v2 design read reported a legacy row',
        });
        return;
      }
      // 离开 v2（legacy 行/off 构建）：孔位恢复既有 legacy 语义。
      setSketchV2Output(undefined);
      v2SelectionPinsRef.current = undefined;
      const sketch = read?.sketch;
      // Onshape「要放置孔的点」= 草图 point + 曲线顶点（线/弧端点、圆/弧中心）。
      const next: HoleLocationOption[] = [];
      let pointIndex = 0;
      for (const e of sketch?.entities ?? []) {
        if (e.kind === 'point') {
          pointIndex += 1;
          next.push({
            key: `p:${e.id}`,
            label: t('partStudio.holeDialog.pointLabel', { index: pointIndex }),
            pointId: e.id,
          });
        } else if (e.kind === 'line') {
          const name = t('partStudio.holeDialog.lineName', { id: e.id });
          next.push({ key: `${e.id}:start`, label: t('partStudio.holeDialog.vertexStart', { name }), vertex: { entityId: e.id, part: 'start' } });
          next.push({ key: `${e.id}:end`, label: t('partStudio.holeDialog.vertexEnd', { name }), vertex: { entityId: e.id, part: 'end' } });
        } else if (e.kind === 'arc') {
          const name = t('partStudio.holeDialog.arcName', { id: e.id });
          next.push({ key: `${e.id}:start`, label: t('partStudio.holeDialog.vertexStart', { name }), vertex: { entityId: e.id, part: 'start' } });
          next.push({ key: `${e.id}:end`, label: t('partStudio.holeDialog.vertexEnd', { name }), vertex: { entityId: e.id, part: 'end' } });
          next.push({ key: `${e.id}:center`, label: t('partStudio.holeDialog.vertexCenter', { name }), vertex: { entityId: e.id, part: 'center' } });
        } else if (e.kind === 'circle') {
          const name = t('partStudio.holeDialog.circleName', { id: e.id });
          next.push({ key: `${e.id}:center`, label: t('partStudio.holeDialog.vertexCenter', { name }), vertex: { entityId: e.id, part: 'center' } });
        } else {
          const name = t('partStudio.holeDialog.splineName', { id: e.id });
          next.push({ key: `${e.id}:start`, label: t('partStudio.holeDialog.vertexStart', { name }), vertex: { entityId: e.id, part: 'start' } });
          next.push({ key: `${e.id}:end`, label: t('partStudio.holeDialog.vertexEnd', { name }), vertex: { entityId: e.id, part: 'end' } });
        }
      }
      setOptions(next);
      setV2Issue(undefined);
      // Onshape 不预选孔位；edit 模式仅回显落库的 pointIds/vertexRefs（一次）。
      if (initialSelectionPending.current) {
        const available = new Set(next.map((x) => x.key));
        const keys = [
          ...(initialRef.current.pointIds ?? []).map((id) => `p:${id}`),
          ...(initialRef.current.vertexRefs ?? []).map((r) => `${r.entityId}:${r.part}`),
        ];
        setSelected(new Set(keys.filter((key) => available.has(key))));
        initialSelectionPending.current = false;
      } else {
        setSelected(new Set());
      }
      if (next.length === 0) setPointsError(t('partStudio.holeDialog.noPoints'));
    };
    const applyReadError = (e: unknown): void => {
      setOptions(undefined);
      setSelected(new Set());
      setV2Issue(undefined);
      setSketchV2Output(undefined);
      setPointsError(e instanceof Error ? e.message : String(e));
    };
    const fetchLegacy = (enforceV2: boolean): void => {
      client.getSketch(connectionKey, sketchId, ...scopeArgs).then(
        (rawSketch) => {
          if (epochRef.current !== epoch) return;
          // 原实现 `.then(...).catch(...)`：readSketchOrThrow 的稳定异常也走
          // 同一错误面；改成双参 then 后必须在 fulfilled 内显式捕获。
          try {
            applySketch(rawSketch, enforceV2);
          } catch (e) {
            applyReadError(e);
          }
        },
        (e: unknown) => {
          if (epochRef.current !== epoch) return;
          applyReadError(e);
        },
      );
    };
    // C3 v1.90 hole：严格 output → 孔位候选/选择；候选只来自同一 output 视图。
    const applyV2Output = (view: SketchV2OutputView): void => {
      const nextOptions: HoleLocationOption[] = view.holePositions.map((position) => ({
        key: position.key,
        label: v2HolePositionLabel(position),
        v2: {
          kind: position.kind,
          entityId: position.entityId,
          ...(position.vertexId === undefined ? {} : { vertexId: position.vertexId }),
        },
      }));
      // 编辑回显：仅当当前草图是初始草图时消费 stored positionRefsV2；结构引用
      // 解析不到当前 output / 与 legacy refs 混用 → fail-closed（不提供非法编辑）。
      let storedKeys: readonly string[] | undefined;
      const initialParamsForSelection = initialRef.current;
      const initialRefs = initialPositionRefsRef.current;
      if (initialParamsForSelection.sketchId === sketchId) {
        if (initialRefs.kind === 'invalid') {
          failClosed(initialRefs.issue);
          return;
        }
        if (initialRefs.kind === 'v2') {
          const matched = sketchV2HoleSelectedKeysFromStoredRefs(
            view,
            initialRefs.refs,
            'params.positionRefsV2',
          );
          if (matched.kind !== 'ready') {
            failClosed(matched.issue);
            return;
          }
          storedKeys = matched.selectedKeys;
        } else if (initialParamsForSelection.pointIds !== undefined
          || initialParamsForSelection.vertexRefs !== undefined) {
          failClosed({
            code: 'web-sketch-v2-output/hole-position-selection-invalid',
            path: 'params.pointIds',
            message: 'legacy pointIds/vertexRefs have no stable meaning on a v2 sketch row; re-select hole positions',
          });
          return;
        }
      }
      setSketchV2Output(view);
      setV2Issue(undefined);
      setOptions(nextOptions);
      setPointsError(nextOptions.length === 0 ? t('partStudio.holeDialog.noPoints') : undefined);
      const nextPins = sketchV2SelectionPins(view);
      const previous = v2SelectionPinsRef.current;
      const sameSketch = previous !== undefined && previous.sketchId === nextPins.sketchId;
      const pinsChanged = sameSketch && sketchV2SelectionPinsChanged(previous!, nextPins);
      v2SelectionPinsRef.current = nextPins;
      if (pinsChanged) {
        // design/output 头已变化：旧选择指向 stale pins → 清空并要求重选。
        setV2PinsChanged({ previous: previous!, next: nextPins });
        setSelected(new Set());
        return;
      }
      if (sameSketch) {
        // 同一 sketch 同 pins 的重读：保留仍存在的选择（不隐式全选孔位）。
        const available = new Set(nextOptions.map((option) => option.key));
        setSelected((prev) => new Set([...prev].filter((key) => available.has(key))));
        return;
      }
      // 首次装载 / 切换草图：edit 回显 stored v2 refs（一次），否则不预选。
      setSelected(new Set(storedKeys ?? []));
    };
    // ADR-FT-08 S3：切换草图时清掉上一跳的 legacy 只读态；v2/legacy 分支重新判定。
    setLegacySketchReadOnly(false);
    const outputUiMode = currentSketchV2OutputUiMode();
    if (outputUiMode.mode !== 'enforce') {
      fetchLegacy(false);
      return;
    }
    void (async () => {
      let rawDesign: unknown;
      try {
        rawDesign = await client.getSketchDesign(connectionKey, sketchId, ...scopeArgs);
      } catch (e) {
        if (epochRef.current !== epoch) return;
        failClosed({
          code: 'web-sketch-v2-output/design-read-failed',
          path: `sketchDesign:${sketchId}`,
          message: e instanceof Error ? e.message : String(e),
        });
        return;
      }
      if (epochRef.current !== epoch) return;
      const design = classifySketchV2DesignRead(rawDesign, `sketchDesign:${sketchId}`);
      if (design.kind === 'legacy') {
        // v1 行：既有 getSketch 路径（enforce 下唯一允许的 legacy 回退面）。
        if (v2OnlyProductRoute) {
          setLegacySketchReadOnly(true);
          setError(`web-sketch-v2-output/legacy-sketch-read-only @ sketch:${sketchId}`);
        } else {
          setLegacySketchReadOnly(false);
        }
        fetchLegacy(true);
        return;
      }
      if (design.kind !== 'v2') {
        failClosed(design.issue);
        return;
      }
      setLegacySketchReadOnly(false);
      // v2：孔位候选只来自 getSketchV2Output（shared 严格 parser）；不可用/
      // stale/under-constrained/身份矛盾 → fail-closed，绝不回退 getSketch。
      let rawOutput: unknown;
      try {
        rawOutput = await client.getSketchV2Output(connectionKey, sketchId, ...scopeArgs);
      } catch (e) {
        if (epochRef.current !== epoch) return;
        failClosed({
          code: 'web-sketch-v2-output/output-read-failed',
          path: `sketchV2Output:${sketchId}`,
          message: e instanceof Error ? e.message : String(e),
        });
        return;
      }
      if (epochRef.current !== epoch) return;
      const output = parseSketchV2OutputRead(rawOutput, `sketchV2Output:${sketchId}`);
      if (output.kind !== 'ready') {
        failClosed(output.issue);
        return;
      }
      // 防御（非权威）：即便响应自称 ready，也只接受 downstream-consumable 的
      // solved/eligible output；under-constrained/ineligible → fail-closed。
      const validity = output.result.output.validity;
      if (validity.outputEligible !== true || validity.solveStatus !== 'solved') {
        failClosed({
          code: 'web-sketch-v2-output/output-unavailable',
          path: `sketchV2Output:${sketchId}.output.validity`,
          reason: validity.solveStatus === 'underConstrained' ? 'under-constrained' : 'output-ineligible',
          message: 'sketch v2 output is not downstream consumable for hole placement',
        });
        return;
      }
      const built = buildSketchV2OutputView(
        design.outcome.design,
        output.result,
        `sketchV2Output:${sketchId}`,
      );
      if (built.kind !== 'ready') {
        failClosed(built.issue);
        return;
      }
      if (epochRef.current !== epoch) return;
      applyV2Output(built.view);
    })();
  }, [sketchId, connectionKey, partStudioId, t, v2HolePositionLabel]);

  /** 契约 mm 值 → 当前单位显示文本（4 位小数；仅显示投影，快照恒 mm）。 */
  const formatMmInUnit = (valueMm: number): string =>
    numberText(unit === 'mm' ? valueMm : valueMm / INCH_MM);

  // ADR-0020 S4c：孔深表达式仅 blind 合法；切到其它终止条件即清除（组件在
  // 非 blind 时不渲染，卸载后组件内清除 effect 不再运行——宿主补一条）。
  // P2 review（S8）：归位缺省按当前显示单位投影（英寸下不得把 10 mm 当 10 in）。
  React.useEffect(() => {
    if (endBound !== 'blind' && depthField.expression !== undefined) {
      depthField.setExpression(undefined);
      setDepth((prev) => numericTextOr(prev, formatMmInUnit(10)));
    }
  }, [endBound, depthField, unit]);

  // 表达式适用性：孔径恒可；孔深仅 blind；沉头直径/深度仅 counterbore；
  // 锥口直径/角度仅 countersink（切换样式时宿主清除，见 handleHoleStyleChange）。
  const diameterExpressionActive = diameterField.expression !== undefined;
  const depthExpressionActive = depthField.expression !== undefined && endBound === 'blind';
  const counterboreDiameterExpressionActive = holeStyle === 'counterbore'
    && counterboreDiameterField.expression !== undefined;
  const counterboreDepthExpressionActive = holeStyle === 'counterbore'
    && counterboreDepthField.expression !== undefined;
  const countersinkDiameterExpressionActive = holeStyle === 'countersink'
    && countersinkDiameterField.expression !== undefined;
  const countersinkAngleExpressionActive = holeStyle === 'countersink'
    && countersinkAngleField.expression !== undefined;
  const expressionFieldInvalid = (diameterExpressionActive && diameterField.invalid)
    || (depthExpressionActive && depthField.invalid)
    || (counterboreDiameterExpressionActive && counterboreDiameterField.invalid)
    || (counterboreDepthExpressionActive && counterboreDepthField.invalid)
    || (countersinkDiameterExpressionActive && countersinkDiameterField.invalid)
    || (countersinkAngleExpressionActive && countersinkAngleField.invalid);

  // 单位切换保持物理尺寸（显示值按当前单位换算）；表达式求值恒 mm，只换显示。
  const switchUnit = (next: HoleUnit): void => {
    if (next === unit) return;
    const convertNumeric = (text: string): string => {
      const value = Number(text);
      const mm = unit === 'mm' ? value : value * INCH_MM;
      return numberText(next === 'mm' ? mm : mm / INCH_MM);
    };
    const displayExpressionValue = (valueMm: number): string =>
      numberText(next === 'mm' ? valueMm : valueMm / INCH_MM);
    setUnit(next);
    setDiameter(diameterExpressionActive
      ? (diameterField.evaluation?.ok
        ? displayExpressionValue(diameterField.evaluation.value)
        : diameter)
      : convertNumeric(diameter));
    setDepth(depthExpressionActive
      ? (depthField.evaluation?.ok
        ? displayExpressionValue(depthField.evaluation.value)
        : depth)
      : convertNumeric(depth));
    // S8：沉头/锥口长度字段同孔径/孔深——表达式求值恒 mm，只换显示投影。
    setCounterboreDiameter(counterboreDiameterExpressionActive
      ? (counterboreDiameterField.evaluation?.ok
        ? displayExpressionValue(counterboreDiameterField.evaluation.value)
        : counterboreDiameter)
      : convertNumeric(counterboreDiameter));
    setCounterboreDepth(counterboreDepthExpressionActive
      ? (counterboreDepthField.evaluation?.ok
        ? displayExpressionValue(counterboreDepthField.evaluation.value)
        : counterboreDepth)
      : convertNumeric(counterboreDepth));
    setCountersinkDiameter(countersinkDiameterExpressionActive
      ? (countersinkDiameterField.evaluation?.ok
        ? displayExpressionValue(countersinkDiameterField.evaluation.value)
        : countersinkDiameter)
      : convertNumeric(countersinkDiameter));
    // 锥口角度恒为 deg，不随长度单位换算。
  };

  /**
   * ADR-0020 S8：切换孔样式→清除非适用样式的表达式（载荷不夹带非适用键，
   * 后端显式拒收口径），并把数值草稿归位为求值数（当前单位投影）或原可解析
   * 草稿/缺省值——切回该样式时不会显示失效的 `#expr` 文本。缺省以契约
   * mm/deg 保存，写入草稿前按当前显示单位投影（P2 review：英寸下 10 mm 归位
   * 必须是 0.3937 in，不能是 "10 in"）。
   */
  const handleHoleStyleChange = (next: HoleStyle): void => {
    if (next === holeStyle) return;
    const restoreDraft = (
      evaluation: { ok: true; value: number } | { ok: false } | undefined,
      current: string,
      fallbackText: string,
      project: (value: number) => string,
    ): string => (evaluation?.ok === true
      ? project(evaluation.value)
      : numericTextOr(current, fallbackText));
    if (next !== 'counterbore') {
      if (counterboreDiameterField.expression !== undefined) {
        setCounterboreDiameter(restoreDraft(
          counterboreDiameterField.evaluation,
          counterboreDiameter,
          formatMmInUnit(defaultCounterboreDiameterMm),
          formatMmInUnit,
        ));
        counterboreDiameterField.setExpression(undefined);
      }
      if (counterboreDepthField.expression !== undefined) {
        setCounterboreDepth(restoreDraft(
          counterboreDepthField.evaluation,
          counterboreDepth,
          formatMmInUnit(defaultCounterboreDepthMm),
          formatMmInUnit,
        ));
        counterboreDepthField.setExpression(undefined);
      }
    }
    if (next !== 'countersink') {
      if (countersinkDiameterField.expression !== undefined) {
        setCountersinkDiameter(restoreDraft(
          countersinkDiameterField.evaluation,
          countersinkDiameter,
          formatMmInUnit(defaultCountersinkDiameterMm),
          formatMmInUnit,
        ));
        countersinkDiameterField.setExpression(undefined);
      }
      if (countersinkAngleField.expression !== undefined) {
        setCountersinkAngle(restoreDraft(
          countersinkAngleField.evaluation,
          countersinkAngle,
          numberText(defaultCountersinkAngleDeg) || '90',
          numberText,
        ));
        countersinkAngleField.setExpression(undefined);
      }
    }
    setHoleStyle(next);
  };

  /** 数值路径 mm 值（表达式模式由求值数直接提供契约 mm）。 */
  const diameterMm = diameterExpressionActive
    ? (diameterField.evaluation?.ok ? diameterField.evaluation.value : Number.NaN)
    : unit === 'mm' ? Number(diameter) : Number(diameter) * INCH_MM;
  const depthMm = depthExpressionActive
    ? (depthField.evaluation?.ok ? depthField.evaluation.value : Number.NaN)
    : unit === 'mm' ? Number(depth) : Number(depth) * INCH_MM;
  // S8：表达式模式下物化快照取求值数（契约 mm / 角度 deg），数值模式按单位投影。
  const counterboreDiameterMm = counterboreDiameterExpressionActive
    ? (counterboreDiameterField.evaluation?.ok ? counterboreDiameterField.evaluation.value : Number.NaN)
    : unit === 'mm' ? Number(counterboreDiameter) : Number(counterboreDiameter) * INCH_MM;
  const counterboreDepthMm = counterboreDepthExpressionActive
    ? (counterboreDepthField.evaluation?.ok ? counterboreDepthField.evaluation.value : Number.NaN)
    : unit === 'mm' ? Number(counterboreDepth) : Number(counterboreDepth) * INCH_MM;
  const countersinkDiameterMm = countersinkDiameterExpressionActive
    ? (countersinkDiameterField.evaluation?.ok ? countersinkDiameterField.evaluation.value : Number.NaN)
    : unit === 'mm' ? Number(countersinkDiameter) : Number(countersinkDiameter) * INCH_MM;
  const countersinkAngleDeg = countersinkAngleExpressionActive
    ? (countersinkAngleField.evaluation?.ok ? countersinkAngleField.evaluation.value : Number.NaN)
    : Number(countersinkAngle); // 角度恒为 deg，不随长度单位换算
  const counterboreValid = holeStyle !== 'counterbore'
    || (Number.isFinite(counterboreDiameterMm) && counterboreDiameterMm > diameterMm
      && Number.isFinite(counterboreDepthMm) && counterboreDepthMm > 0);
  const countersinkValid = holeStyle !== 'countersink'
    || (Number.isFinite(countersinkDiameterMm) && countersinkDiameterMm > diameterMm
      && Number.isFinite(countersinkAngleDeg) && countersinkAngleDeg > 0 && countersinkAngleDeg < 180);
  // C3 v1.90 hole：v2 路径必须拿到合法的 positionRefsV2 计划才可提交/预览；
  // 空选择/未知候选/超上限/身份非法 → ✓ 禁用（零写、无 legacy 回退）。
  const v2PositionRefsReady = sketchV2Output === undefined
    || (v2PositionRefsPlan !== undefined && v2PositionRefsPlan.kind === 'ready');
  const submitDisabled = !canEdit || busy || !applyOp || !sketchId || selected.size === 0
    || legacySketchReadOnly
    || expressionFieldInvalid || v2EditBlocked || createBlocked || !v2PositionRefsReady
    || !Number.isFinite(diameterMm) || diameterMm <= 0
    || (endBound === 'blind' && (!Number.isFinite(depthMm) || depthMm <= 0))
    || !counterboreValid || !countersinkValid;

  const buildParams = React.useCallback((): Record<string, unknown> => {
    const selectedOptions = (options ?? []).filter((o) => selected.has(o.key));
    const pointIds = selectedOptions.flatMap((o) => (o.pointId === undefined ? [] : [o.pointId]));
    const vertexRefs = selectedOptions.flatMap((o) => (o.vertex === undefined ? [] : [o.vertex]));
    // v2 行只发 positionRefsV2（canonical 身份），与 legacy pointIds/vertexRefs
    // 互斥；v1 行逐字不变。
    const v2Refs = sketchV2Output !== undefined && v2PositionRefsPlan?.kind === 'ready'
      ? v2PositionRefsPlan.positionRefsV2
      : undefined;
    return {
      sketchId,
      ...(sketchV2Output !== undefined
        ? (v2Refs === undefined ? {} : { positionRefsV2: [...v2Refs] })
        : {
            ...(pointIds.length > 0 ? { pointIds } : {}),
            ...(vertexRefs.length > 0 ? { vertexRefs } : {}),
          }),
      ...(holeStyle === 'counterbore'
        ? {
            holeStyle,
            counterboreDiameterMm,
            counterboreDepthMm,
            // ADR-0020 S8：求值数已物化为对应 Mm 快照；原文随载荷提交。
            ...(counterboreDiameterExpressionActive && counterboreDiameterField.evaluation?.ok
              ? { counterboreDiameterExpression: counterboreDiameterField.evaluation.expression }
              : {}),
            ...(counterboreDepthExpressionActive && counterboreDepthField.evaluation?.ok
              ? { counterboreDepthExpression: counterboreDepthField.evaluation.expression }
              : {}),
          }
        : holeStyle === 'countersink'
          ? {
              holeStyle,
              countersinkDiameterMm,
              countersinkAngleDeg,
              // 锥口角度按度书写/物化（kind=angleDeg，无弧度换算）。
              ...(countersinkDiameterExpressionActive && countersinkDiameterField.evaluation?.ok
                ? { countersinkDiameterExpression: countersinkDiameterField.evaluation.expression }
                : {}),
              ...(countersinkAngleExpressionActive && countersinkAngleField.evaluation?.ok
                ? { countersinkAngleExpression: countersinkAngleField.evaluation.expression }
                : {}),
            }
          : {}),
      diameterMm,
      // ADR-0020 S4c：表达式设计意图（求值数已物化为 diameterMm/depthMm）。
      ...(diameterExpressionActive && diameterField.evaluation?.ok
        ? { diameterExpression: diameterField.evaluation.expression }
        : {}),
      endBound,
      ...(endBound === 'blind' ? { depthMm } : {}),
      ...(depthExpressionActive && depthField.evaluation?.ok
        ? { depthExpression: depthField.evaluation.expression }
        : {}),
      tipAngleDeg,
      ...(direction === 'backward' ? { direction } : {}),
    };
  }, [options, selected, sketchId, sketchV2Output, v2PositionRefsPlan, holeStyle,
    counterboreDiameterMm, counterboreDepthMm,
    countersinkDiameterMm, countersinkAngleDeg, diameterMm, endBound, depthMm, tipAngleDeg, direction,
    diameterExpressionActive, depthExpressionActive, diameterField, depthField,
    counterboreDiameterExpressionActive, counterboreDepthExpressionActive,
    countersinkDiameterExpressionActive, countersinkAngleExpressionActive,
    counterboreDiameterField, counterboreDepthField, countersinkDiameterField, countersinkAngleField]);

  // 预览宿主/动态几何（2026-11-08：后端 hole 影子求值 → TileRpc；失败静默无预览）。
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  // R-SKETCH-19（默认 off）：受控画布拾取。可用性 = flag enforce + v2 output 严格
  // 可用（平面/候选/无 pin 变化）+ 可编辑 + 有 viewport；否则入口禁用/不渲染。
  const canvasPickViews = React.useMemo(
    () => (sketchV2Output === undefined ? [] : [sketchV2Output]),
    [sketchV2Output],
  );
  const canvasPickAllowedKeys = React.useMemo(
    () => new Set((options ?? []).map((option) => option.key)),
    [options],
  );
  const canvasPickAvailable = canvasPickMode.mode === 'enforce'
    && canEdit
    && viewport != null
    && sketchV2Output !== undefined
    && sketchV2Output.plane !== undefined
    && v2Issue === undefined
    && v2PinsChanged === undefined
    && (options?.length ?? 0) > 0;
  React.useEffect(() => {
    if (!canvasPickActive || canvasPickAvailable) return;
    setCanvasPickActive(false);
    // 拾取会话期间 design/output 头移动：稳定 stale 诊断（零写；不清旧选择由
    // applyV2Output 的 pins-changed 路径负责）。
    if (v2PinsChanged !== undefined) {
      setCanvasPickIssue({
        code: 'web-sketch-v2-canvas-pick/stale-output',
        path: `sketchV2Output:${v2PinsChanged.next.sketchId}`,
        message: 'the sketch output head changed after the canvas pick session armed',
      });
    }
  }, [canvasPickActive, canvasPickAvailable, v2PinsChanged]);
  useSketchV2CanvasPick({
    // 会话存活以显式武装为准；output 换代由 hook 的 pins 比对给 stale 诊断
    //（若与可用性 AND，则新 output 到达同帧 availability 变 false，stale 会被吞）。
    active: canvasPickActive,
    viewport,
    views: canvasPickViews,
    // 既有候选键（point:<entityId> / vertex:<vertexId>）——身份语义不因画布
    // 拾取而改变；提交仍走同一 sketchV2HolePositionRefsFromView(selected)。
    keyFor: (_view, position) => position.key,
    allowedKeys: canvasPickAllowedKeys,
    ignoreRef: rootRef,
    onPick: (key) => {
      setSelected((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      setCanvasPickActive(false);
      setCanvasPickIssue(undefined);
    },
    onIssue: (issue) => {
      setCanvasPickIssue(issue);
      setCanvasPickActive(false);
    },
    onCancel: () => setCanvasPickActive(false),
  });
  const [previewHost, setPreviewHost] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    setPreviewHost((rootRef.current?.closest('.part-studio-canvas') as HTMLElement | null) ?? null);
  }, []);
  const [dynamicPreview, setDynamicPreview] = React.useState<PreviewResult['preview']>(undefined);
  const [transparency, setTransparency] = React.useState(0);
  const previewSeqRef = React.useRef(0);
  React.useEffect(() => {
    if (previewOp === undefined || submitDisabled) {
      setDynamicPreview(undefined);
      return;
    }
    const seq = ++previewSeqRef.current;
    const timer = window.setTimeout(() => {
      const params = buildParams();
      // R2-WEB-WRITE-CREATE：创建预览同样携带 v2 声明/digest（shadow 影子求值、
      // 不落库）；blocked 已由 submitDisabled 前置拦截。
      const previewPlan = featureId !== undefined
        ? planRpcV2Preview(v2Gate, params, { paramsVersion, paramsDigest }, 'hole')
        : createGate !== undefined
          ? planRpcV2CreatePreview(createGate, params, 'hole')
          : undefined;
      if (previewPlan?.kind === 'no-write') {
        setDynamicPreview(undefined);
        return;
      }
      const op: FeatureOp = featureId !== undefined
        ? {
            kind: 'updateParams',
            featureId,
            params,
            ...(previewPlan?.kind === 'legacy' || previewPlan?.kind === 'v2' ? previewPlan.declaration : {}),
          }
        : {
            kind: 'insertFeature',
            featureType: 'hole',
            ...(targetBodyId !== '' ? { targetBodyId } : {}),
            params,
            ...(previewPlan?.kind === 'legacy' || previewPlan?.kind === 'v2' ? previewPlan.declaration : {}),
          };
      void previewOp(op).then(
        (result) => {
          if (previewSeqRef.current !== seq) return;
          setDynamicPreview(result.ok ? result.preview : undefined);
        },
        () => {
          if (previewSeqRef.current === seq) setDynamicPreview(undefined);
        },
      );
    }, 250);
    return () => {
      window.clearTimeout(timer);
      if (previewSeqRef.current === seq) previewSeqRef.current += 1;
    };
  }, [previewOp, submitDisabled, buildParams, featureId, targetBodyId, v2Gate, createGate]);
  const previewOpacity = 0.42 - (Math.max(0, Math.min(100, transparency)) / 100) * 0.36;

  const confirm = async (): Promise<void> => {
    // R2-WEB-WRITE-CREATE：创建门 blocked → 稳定诊断、零 applyOp（攻击面兜底：
    // 按钮禁用之外的 Enter/命令出口）。
    if (createBlocked) {
      setError(createIssue === undefined
        ? t('partStudio.rpcV2.createBlocked')
        : formatRpcV2WriteIssue(createIssue));
      return;
    }
    if (submitDisabled || !applyOp) return;
    // C3 v1.90 hole 防御兜底（Enter/命令出口）：v2 路径缺合法 positionRefsV2
    // 计划时绝不发 op（✓ 已禁用；此处保证零 applyOp，不回退 legacy refs）。
    if (sketchV2Output !== undefined && selected.size > 0
      && (v2PositionRefsPlan === undefined || v2PositionRefsPlan.kind !== 'ready')) {
      setError(v2PositionRefsPlan === undefined
        ? t('partStudio.holeDialog.noPoints')
        : formatSketchV2OutputUiIssue(v2PositionRefsPlan.issue));
      return;
    }
    if (v2Gate.kind === 'v2-shadow' || createShadow) {
      setError(t('partStudio.rpcV2.shadowNoWrite'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const params = buildParams();
      const writePlan = featureId !== undefined
        ? planRpcV2Write(v2Gate, params, { paramsVersion, paramsDigest }, 'hole')
        : createGate !== undefined
          ? planRpcV2CreateWrite(createGate, params, 'hole')
          : undefined;
      if (writePlan?.kind === 'no-write') {
        setError(formatRpcV2WriteIssue(writePlan.issue));
        return;
      }
      const result = await applyOp(featureId !== undefined
        ? {
            kind: 'updateParams',
            featureId,
            params,
            ...(writePlan?.kind === 'legacy' || writePlan?.kind === 'v2' ? writePlan.declaration : {}),
          }
        : {
          kind: 'insertFeature',
          featureType: 'hole',
          ...(targetBodyId !== '' ? { targetBodyId } : {}),
          params,
          ...(writePlan?.kind === 'legacy' || writePlan?.kind === 'v2' ? writePlan.declaration : {}),
        });
      if (!result.ok) {
        setError(result.error ?? t('partStudio.holeDialog.submitFailed'));
        return;
      }
      IModelApp.notifications.outputMessage(
        new NotifyMessageDetails(
          OutputMessagePriority.Success,
          t('partStudio.holeDialog.submitSuccess', { name: featureName }),
        ),
      );
      onConfirm?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // 2026-11-13：画布右键菜单前置「确认 / 取消」→ 与本对话框 ✓/✗ 同源命令。
  useDialogCommandHandler({ onConfirm: () => void confirm(), onCancel: () => onCancel?.(), confirmLabel: featureName });

  const [locationsOpen, setLocationsOpen] = React.useState(false);
  const selectedLabels = (options ?? []).filter((o) => selected.has(o.key)).map((o) => o.label);
  const activeBodies = bodies.filter((b) => b.active && b.authored !== false);
  // 标题摘要（Onshape live 2026-11-15：`Ø 0.25 in ↧ 0.5 in`；沉头孔追加
  // `| ⌴Ø … ↧ …`；倒角孔摘要无 live 证据，只显示简单段）。数值按当前单位
  // 4 位小数截断（numberText），不改变载荷/默认值。
  const unitText = unit === 'mm' ? 'mm' : 'in';
  const formatDisplay = (value: string): string => (value.trim() === '' ? '' : numberText(Number(value)));
  // 摘要按**显示投影**取数：表达式激活时用求值 mm → 当前单位；无效表达式显示
  // `—`（P3 review：不得出现空白 `Ø / ↧`），绝不落 NaN/空串。
  const diameterSummary = diameterExpressionActive
    ? (diameterField.evaluation?.ok ? formatMmInUnit(diameterField.evaluation.value) : '—')
    : formatDisplay(diameter);
  const depthSummary = depthExpressionActive
    ? (depthField.evaluation?.ok ? formatMmInUnit(depthField.evaluation.value) : '—')
    : formatDisplay(depth);
  const summarySimple = `Ø ${diameterSummary} ${unitText} ↧ ${depthSummary} ${unitText}`;
  // S8：沉头段同口径——表达式激活时取求值 mm 的当前单位投影，无效显示 `—`。
  const counterboreDiameterSummary = counterboreDiameterExpressionActive
    ? (counterboreDiameterField.evaluation?.ok
      ? formatMmInUnit(counterboreDiameterField.evaluation.value)
      : '—')
    : formatDisplay(counterboreDiameter);
  const counterboreDepthSummary = counterboreDepthExpressionActive
    ? (counterboreDepthField.evaluation?.ok
      ? formatMmInUnit(counterboreDepthField.evaluation.value)
      : '—')
    : formatDisplay(counterboreDepth);
  const summary = holeStyle === 'counterbore'
    ? `${summarySimple} | ⌴Ø ${counterboreDiameterSummary} ${unitText} ↧ ${counterboreDepthSummary} ${unitText}`
    : summarySimple;
  const tabClass = (active: boolean, disabled = false): string => [
    'part-studio-feature-dialog__tab',
    active ? 'part-studio-feature-dialog__tab--active' : '',
    disabled ? 'part-studio-feature-dialog__tab--disabled' : '',
  ].filter(Boolean).join(' ');

  // v2 视图下切换草图：同步清空 v2 候选/选择，避免旧 output refs 在新 sketchId
  // 下短暂可提交；v1/off（sketchV2Output 恒 undefined）行为逐字不变。
  const handleSketchChange = (next: string): void => {
    setCanvasPickActive(false);
    setCanvasPickIssue(undefined);
    if (sketchV2Output !== undefined) {
      setSketchV2Output(undefined);
      setV2PinsChanged(undefined);
      setOptions(undefined);
      setSelected(new Set());
      setV2Issue(undefined);
    }
    setSketchId(next);
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal={false}
      aria-label={featureName}
      data-testid="part-studio-hole-dialog"
      data-feature="hole"
      className="part-studio-feature-dialog"
    >
      <header className="part-studio-feature-dialog__header">
        <h2 className="part-studio-feature-dialog__title" aria-label={featureName}>
          <span className="part-studio-hole-dialog__summary" data-testid="part-studio-hole-summary">{summary}</span>
        </h2>
        <DialogHeaderButtons disabled={submitDisabled} onConfirm={() => void confirm()} onCancel={() => onCancel?.()} />
      </header>
      <div className="part-studio-feature-dialog__body">
        {error && <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-hole-dialog-error">{error}</p>}
        {v2EditBlocked && (
          <p
            role={v2EditIssue === undefined && paramsIdentityError === undefined ? 'note' : 'alert'}
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-hole-v2-edit-hint"
            data-v2-error={v2EditIssue?.code}
            data-v2-identity-error={paramsIdentityError}
          >
            {paramsIdentityError ?? (v2EditIssue === undefined
              ? t('partStudio.rpcV2.editBlocked')
              : formatRpcV2WriteIssue(v2EditIssue))}
          </p>
        )}
        <V2WriteDeclarationHint gate={v2Gate} testId="part-studio-hole-v2-write-hint" />
        <V2CreateDeclarationHint gate={createGate} testId="part-studio-hole-v2-create-hint" />
        <div role="tablist" aria-label={t('partStudio.holeDialog.units')} className="part-studio-feature-dialog__tablist">
          <button type="button" role="tab" aria-selected={unit === 'in'} className={tabClass(unit === 'in')} onClick={() => switchUnit('in')}>
            {t('partStudio.holeDialog.inch')}
          </button>
          <button type="button" role="tab" aria-selected={unit === 'mm'} className={tabClass(unit === 'mm')} onClick={() => switchUnit('mm')}>
            {t('partStudio.holeDialog.metric')}
          </button>
        </div>
        <div role="tablist" aria-label={t('partStudio.holeDialog.types')} className="part-studio-feature-dialog__tablist">
          <button type="button" role="tab" aria-selected={holeStyle === 'simple'} className={tabClass(holeStyle === 'simple')}
            onClick={() => handleHoleStyleChange('simple')}>{t('partStudio.holeDialog.simple')}</button>
          <button type="button" role="tab" aria-selected={holeStyle === 'counterbore'} className={tabClass(holeStyle === 'counterbore')}
            onClick={() => handleHoleStyleChange('counterbore')}>{t('partStudio.holeDialog.counterbore')}</button>
          <button type="button" role="tab" aria-selected={holeStyle === 'countersink'} className={tabClass(holeStyle === 'countersink')}
            onClick={() => handleHoleStyleChange('countersink')}>{t('partStudio.holeDialog.countersink')}</button>
        </div>

        <section className="part-studio-feature-dialog__entities" data-testid="hole-locations-field">
          <div className="part-studio-hole-dialog__locations-row">
            <button
              type="button"
              className={`part-studio-feature-dialog__profile-field part-studio-hole-dialog__locations-field${selectedLabels.length > 0 ? ' is-selected' : ' is-empty'}`}
              aria-expanded={locationsOpen}
              onClick={() => setLocationsOpen((v) => !v)}
              data-testid="hole-locations-toggle"
            >
              <span className="part-studio-feature-dialog__query-label">{t('partStudio.holeDialog.locations')}</span>
              {selectedLabels.length > 0 && (
                <span className="part-studio-feature-dialog__chips">
                  {selectedLabels.map((label, index) => (
                    <span key={`${label}-${index}`} className="part-studio-feature-dialog__profile-chip">{label}</span>
                  ))}
                </span>
              )}
            </button>
            {/* live：时钟在字段外侧右方；无弹层通道 → 装饰性禁用（aria-hidden）。 */}
            <button
              type="button"
              className="part-studio-hole-dialog__clock"
              aria-hidden="true"
              disabled
              tabIndex={-1}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" />
                <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeLinecap="round" />
              </svg>
            </button>
            {/* R-SKETCH-19（default off）：从画布拾取当前 v2 output 孔位候选。 */}
            {canvasPickMode.mode === 'enforce' && sketchV2Output !== undefined && (
              <button
                type="button"
                className={`part-studio-hole-dialog__canvas-pick${canvasPickActive ? ' is-active' : ''}`}
                data-testid="hole-canvas-pick"
                aria-pressed={canvasPickActive}
                disabled={!canvasPickAvailable}
                title={t('partStudio.sketchV2CanvasPick.prompt')}
                onClick={() => {
                  if (canvasPickActive) {
                    setCanvasPickActive(false);
                    return;
                  }
                  setCanvasPickIssue(undefined);
                  setCanvasPickActive(true);
                }}
              >
                {canvasPickActive
                  ? t('partStudio.sketchV2CanvasPick.prompt')
                  : t('partStudio.sketchV2CanvasPick.button')}
              </button>
            )}
          </div>
          {sketches.length > 1 && (
            <select id="hole-sketch" data-testid="hole-sketch-select" className="part-studio-feature-dialog__select part-studio-hole-dialog__sketch"
              value={sketchId} onChange={(e) => handleSketchChange(e.target.value)}>
              {sketches.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          )}
          {sketches.length === 1 && (
            <select id="hole-sketch" data-testid="hole-sketch-select" aria-label={t('partStudio.holeDialog.locations')}
              className="part-studio-hole-dialog__hidden-select" tabIndex={-1} value={sketchId}
              onChange={(e) => handleSketchChange(e.target.value)}>
              {sketches.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          )}
          {pointsError && (
            <span
              className="part-studio-feature-dialog__hint"
              data-testid="hole-points-error"
              data-v2-code={v2Issue?.code}
              data-v2-path={v2Issue?.path}
              data-v2-reason={v2Issue?.reason}
            >
              {pointsError}
            </span>
          )}
          {canvasPickMode.issue !== undefined && (
            <span
              className="part-studio-feature-dialog__hint"
              data-testid="hole-canvas-pick-mode-error"
              data-v2-code={canvasPickMode.issue.code}
              data-v2-path={canvasPickMode.issue.path}
            >
              {sketchV2CanvasPickIssueMessage(canvasPickMode.issue)}
            </span>
          )}
          {canvasPickIssue !== undefined && (
            <span
              className="part-studio-feature-dialog__hint"
              data-testid="hole-canvas-pick-error"
              data-v2-code={canvasPickIssue.code}
              data-v2-path={canvasPickIssue.path}
            >
              {sketchV2CanvasPickIssueMessage(canvasPickIssue)}
            </span>
          )}
          {v2OutputUiMode.issue !== undefined && (
            <span
              className="part-studio-feature-dialog__hint"
              data-testid="hole-v2-output-mode-error"
              data-v2-code={v2OutputUiMode.issue.code}
              data-v2-path={v2OutputUiMode.issue.path}
            >
              {formatSketchV2OutputUiIssue(v2OutputUiMode.issue)}
            </span>
          )}
          {v2PinsChanged !== undefined && (
            <span
              className="part-studio-feature-dialog__hint"
              data-testid="hole-v2-pins-changed"
              data-v2-previous-revision={v2PinsChanged.previous.sketchRevision}
              data-v2-next-revision={v2PinsChanged.next.sketchRevision}
              data-v2-previous-design-hash={v2PinsChanged.previous.designHash}
              data-v2-next-design-hash={v2PinsChanged.next.designHash}
            >
              {t('partStudio.holeDialog.v2PinsChanged')}
            </span>
          )}
          {locationsOpen && options && options.length > 0 && (
            <div data-testid="hole-points" className="part-studio-hole-dialog__locations-list">
              {options.map((o) => (
                <label
                  key={o.key}
                  className="part-studio-hole-dialog__location-row"
                  data-v2-kind={o.v2?.kind}
                  data-v2-entity-id={o.v2?.entityId}
                  data-v2-vertex-id={o.v2?.vertexId}
                >
                  <input type="checkbox" checked={selected.has(o.key)} onChange={(e) => {
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.add(o.key); else next.delete(o.key);
                      return next;
                    });
                  }} />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          )}
        </section>

        <div
          className={`part-studio-feature-dialog__profile-field part-studio-hole-dialog__merge-scope${targetBodyId === '' ? ' is-empty' : ' is-selected'}`}
          data-testid="hole-merge-scope-field"
        >
          <label htmlFor="hole-target" className="part-studio-feature-dialog__query-label">{t('partStudio.holeDialog.mergeScope')}</label>
          <select
            id="hole-target"
            className="part-studio-hole-dialog__merge-select"
            value={targetBodyId}
            aria-label={t('partStudio.holeDialog.mergeScope')}
            onChange={(e) => setTargetBodyId(e.target.value)}
          >
            <option value="">{t('partStudio.holeDialog.autoTarget')}</option>
            {activeBodies.map((b) => (
              <option key={b.bodyKey} value={b.bodyKey}>{b.name ?? b.bodyKey}</option>
            ))}
          </select>
        </div>

        <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__type">
          <span className="part-studio-feature-dialog__distance-label">{t('partStudio.holeDialog.holeTypeLabel')}</span>
          <select className="part-studio-feature-dialog__select" disabled value="drill"
            aria-label={t('partStudio.holeDialog.holeTypeLabel')} title={t('partStudio.featureDialog.notImplemented')}>
            <option value="drill">{t('partStudio.holeDialog.holeTypeDrill')}</option>
          </select>
        </section>
        <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__size">
          <span className="part-studio-feature-dialog__distance-label">{t('partStudio.holeDialog.holeSizeLabel')}</span>
          <select className="part-studio-feature-dialog__select" disabled value="custom"
            aria-label={t('partStudio.holeDialog.holeSizeLabel')} title={t('partStudio.featureDialog.notImplemented')}>
            <option value="custom">{t('partStudio.holeDialog.holeSizeCustom', { value: diameter })}</option>
          </select>
        </section>
        <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__value-row part-studio-hole-dialog__icon-row part-studio-hole-dialog__diameter-row">
          <ExpressionNumberField
            id="hole-diameter"
            label={t('partStudio.holeDialog.diameter')}
            showLabel={false}
            leading={(
              <span
                className="part-studio-hole-dialog__value-icon"
                title={`${t('partStudio.holeDialog.diameterTooltip')}: ${diameterSummary} ${unitText}`}
                aria-hidden="true"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                  <circle cx="8" cy="8" r="5.25" fill="none" stroke="currentColor" />
                  <path d="M3 8h10M4.75 6l-2 2 2 2M11.25 6l2 2-2 2" fill="none" stroke="currentColor" />
                </svg>
              </span>
            )}
            numberText={diameter}
            setNumberText={setDiameter}
            expression={diameterField.expression}
            setExpression={diameterField.setExpression}
            kind="length"
            expressionMode={expressionModeForModelingFields()}
            unitLabel={unitText}
            unitClassName="part-studio-hole-dialog__unit"
            applicable
            variables={variables}
            variablesLoading={variablesLoading}
            variablesError={variablesError}
            variablesReady={variablesReady}
            onCreateVariable={onCreateVariable}
            variablesDialogActive={variablesDialogActive}
            storedExpression={storedDiameterExpression}
            storedExpressionUntouchedValue={initial.diameterMm}
            formatValue={(valueMm) => numberText(unit === 'mm' ? valueMm : valueMm / INCH_MM)}
            // P2.2（review）：in 显示的纯数字草稿按 25.4 换算成契约 mm 再建变量
            //（0.25 in → 6.35 mm）；表达式求值数本身已是 mm。
            inlineCreateUnit="mm"
            inlineCreateValue={(text) => {
              const value = Number(text);
              return Number.isFinite(value) ? (unit === 'mm' ? value : value * INCH_MM) : undefined;
            }}
            onValidity={diameterField.onValidity}
            inputTestId="hole-diameter"
            expressionLabel={t('partStudio.holeDialog.diameterExpressionLabel')}
          />
          <button
            type="button"
            className="part-studio-feature-dialog__calculator"
            aria-label={t('partStudio.featureDialog.calculatorLabel')}
            disabled
            title={t('partStudio.featureDialog.notImplemented')}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
              <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
              <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
              <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
              <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
              <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
              <circle cx="8" cy="12" r="0.8" fill="currentColor" />
              <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
            </svg>
          </button>
        </section>
        {/* 审计 C3（2026-11-16）：沉头/倒角孔的直径/深度/角度数值行补禁用计算器
            （与主直径/深度行同壳）；载荷/校验/标签不变。 */}
        {holeStyle === 'counterbore' && (
          <>
            <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__value-row">
              <ExpressionNumberField
                id="hole-cbore-diameter"
                label={t('partStudio.holeDialog.counterboreDiameter')}
                numberText={counterboreDiameter}
                setNumberText={setCounterboreDiameter}
                expression={counterboreDiameterField.expression}
                setExpression={counterboreDiameterField.setExpression}
                kind="length"
                unitLabel={unit === 'mm' ? 'mm' : 'in'}
                unitClassName="part-studio-hole-dialog__unit"
                applicable
                variables={variables}
                variablesLoading={variablesLoading}
                variablesError={variablesError}
                variablesReady={variablesReady}
                onCreateVariable={onCreateVariable}
                variablesDialogActive={variablesDialogActive}
                storedExpression={storedCounterboreDiameterExpression}
                storedExpressionUntouchedValue={initial.counterboreDiameterMm}
                formatValue={(valueMm) => numberText(unit === 'mm' ? valueMm : valueMm / INCH_MM)}
                inlineCreateUnit="mm"
                inlineCreateValue={(text) => {
                  const value = Number(text);
                  return Number.isFinite(value) ? (unit === 'mm' ? value : value * INCH_MM) : undefined;
                }}
                onValidity={counterboreDiameterField.onValidity}
                inputTestId="hole-cbore-diameter"
                expressionLabel={t('partStudio.holeDialog.counterboreDiameterExpressionLabel')}
                variableTypeField={t('partStudio.holeDialog.counterboreDiameter')}
                trailing={(
                  <button
                    type="button"
                    className="part-studio-feature-dialog__calculator"
                    aria-label={t('partStudio.featureDialog.calculatorLabel')}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                      <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                      <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                    </svg>
                  </button>
                )}
              />
            </section>
            <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__value-row">
              <ExpressionNumberField
                id="hole-cbore-depth"
                label={t('partStudio.holeDialog.counterboreDepth')}
                numberText={counterboreDepth}
                setNumberText={setCounterboreDepth}
                expression={counterboreDepthField.expression}
                setExpression={counterboreDepthField.setExpression}
                kind="length"
                unitLabel={unit === 'mm' ? 'mm' : 'in'}
                unitClassName="part-studio-hole-dialog__unit"
                applicable
                variables={variables}
                variablesLoading={variablesLoading}
                variablesError={variablesError}
                variablesReady={variablesReady}
                onCreateVariable={onCreateVariable}
                variablesDialogActive={variablesDialogActive}
                storedExpression={storedCounterboreDepthExpression}
                storedExpressionUntouchedValue={initial.counterboreDepthMm}
                formatValue={(valueMm) => numberText(unit === 'mm' ? valueMm : valueMm / INCH_MM)}
                inlineCreateUnit="mm"
                inlineCreateValue={(text) => {
                  const value = Number(text);
                  return Number.isFinite(value) ? (unit === 'mm' ? value : value * INCH_MM) : undefined;
                }}
                onValidity={counterboreDepthField.onValidity}
                inputTestId="hole-cbore-depth"
                expressionLabel={t('partStudio.holeDialog.counterboreDepthExpressionLabel')}
                variableTypeField={t('partStudio.holeDialog.counterboreDepth')}
                trailing={(
                  <button
                    type="button"
                    className="part-studio-feature-dialog__calculator"
                    aria-label={t('partStudio.featureDialog.calculatorLabel')}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                      <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                      <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                    </svg>
                  </button>
                )}
              />
            </section>
          </>
        )}
        {holeStyle === 'countersink' && (
          <>
            <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__value-row">
              <ExpressionNumberField
                id="hole-csink-diameter"
                label={t('partStudio.holeDialog.countersinkDiameter')}
                numberText={countersinkDiameter}
                setNumberText={setCountersinkDiameter}
                expression={countersinkDiameterField.expression}
                setExpression={countersinkDiameterField.setExpression}
                kind="length"
                unitLabel={unit === 'mm' ? 'mm' : 'in'}
                unitClassName="part-studio-hole-dialog__unit"
                applicable
                variables={variables}
                variablesLoading={variablesLoading}
                variablesError={variablesError}
                variablesReady={variablesReady}
                onCreateVariable={onCreateVariable}
                variablesDialogActive={variablesDialogActive}
                storedExpression={storedCountersinkDiameterExpression}
                storedExpressionUntouchedValue={initial.countersinkDiameterMm}
                formatValue={(valueMm) => numberText(unit === 'mm' ? valueMm : valueMm / INCH_MM)}
                inlineCreateUnit="mm"
                inlineCreateValue={(text) => {
                  const value = Number(text);
                  return Number.isFinite(value) ? (unit === 'mm' ? value : value * INCH_MM) : undefined;
                }}
                onValidity={countersinkDiameterField.onValidity}
                inputTestId="hole-csink-diameter"
                expressionLabel={t('partStudio.holeDialog.countersinkDiameterExpressionLabel')}
                variableTypeField={t('partStudio.holeDialog.countersinkDiameter')}
                trailing={(
                  <button
                    type="button"
                    className="part-studio-feature-dialog__calculator"
                    aria-label={t('partStudio.featureDialog.calculatorLabel')}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                      <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                      <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                    </svg>
                  </button>
                )}
              />
            </section>
            <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__value-row">
              <ExpressionNumberField
                id="hole-csink-angle"
                label={t('partStudio.holeDialog.countersinkAngle')}
                numberText={countersinkAngle}
                setNumberText={setCountersinkAngle}
                expression={countersinkAngleField.expression}
                setExpression={countersinkAngleField.setExpression}
                kind="angleDeg"
                unitLabel="deg"
                unitClassName="part-studio-hole-dialog__unit"
                applicable
                validate={(deg) => deg > 0 && deg < 180}
                variables={variables}
                variablesLoading={variablesLoading}
                variablesError={variablesError}
                variablesReady={variablesReady}
                onCreateVariable={onCreateVariable}
                variablesDialogActive={variablesDialogActive}
                storedExpression={storedCountersinkAngleExpression}
                storedExpressionUntouchedValue={initial.countersinkAngleDeg}
                inlineCreateUnit="deg"
                onValidity={countersinkAngleField.onValidity}
                inputTestId="hole-csink-angle"
                expressionLabel={t('partStudio.holeDialog.countersinkAngleExpressionLabel')}
                variableTypeField={t('partStudio.holeDialog.countersinkAngle')}
                trailing={(
                  <button
                    type="button"
                    className="part-studio-feature-dialog__calculator"
                    aria-label={t('partStudio.featureDialog.calculatorLabel')}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                      <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                      <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                    </svg>
                  </button>
                )}
              />
            </section>
          </>
        )}
        <section className="part-studio-feature-dialog__distance">
          <label htmlFor="hole-start-plane" className="part-studio-feature-dialog__distance-label">{t('partStudio.holeDialog.startPlane')}</label>
          <select
            id="hole-start-plane"
            data-testid="hole-start-plane"
            className="part-studio-feature-dialog__select"
            disabled
            value="part"
            aria-label={t('partStudio.holeDialog.startPlane')}
            title={t('partStudio.featureDialog.notImplemented')}
          >
            <option value="part">{t('partStudio.holeDialog.startFromPart')}</option>
          </select>
        </section>
        <section className="part-studio-feature-dialog__end-bound">
          <span className="part-studio-feature-dialog__distance-label">{t('partStudio.holeDialog.end')}</span>
          <select id="hole-end" data-testid="hole-end-bound" className="part-studio-feature-dialog__select" value={endBound}
            onChange={(e) => setEndBound(e.target.value as HoleEndBound)} aria-label={t('partStudio.holeDialog.endBound')}>
            <option value="blind">{t('partStudio.holeDialog.blind')}</option>
            <option value="upToNext">{t('partStudio.holeDialog.upToNext')}</option>
            <option value="throughAll">{t('partStudio.holeDialog.throughAll')}</option>
          </select>
        </section>
        {endBound === 'blind' && (
          <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__value-row part-studio-hole-dialog__icon-row part-studio-hole-dialog__depth-row">
            <ExpressionNumberField
              id="hole-depth"
              label={t('partStudio.holeDialog.depth')}
              showLabel={false}
              leading={(
                <span
                  className="part-studio-hole-dialog__value-icon"
                  title={`${t('partStudio.holeDialog.depthTooltip')}: ${depthSummary} ${unitText}`}
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                    <path d="M8 2v8.5M5.5 8.5 8 11l2.5-2.5M3 13.5h10" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
              numberText={depth}
              setNumberText={setDepth}
              expression={depthField.expression}
              setExpression={depthField.setExpression}
              kind="length"
              unitLabel={unitText}
              unitClassName="part-studio-hole-dialog__unit"
              applicable={endBound === 'blind'}
              variables={variables}
              variablesLoading={variablesLoading}
              variablesError={variablesError}
              variablesReady={variablesReady}
              onCreateVariable={onCreateVariable}
              variablesDialogActive={variablesDialogActive}
              storedExpression={storedDepthExpression}
              storedExpressionUntouchedValue={initial.depthMm}
              formatValue={(valueMm) => numberText(unit === 'mm' ? valueMm : valueMm / INCH_MM)}
            // P2.2（review）：in 显示的纯数字草稿按 25.4 换算成契约 mm 再建变量
            //（0.25 in → 6.35 mm）；表达式求值数本身已是 mm。
            inlineCreateUnit="mm"
            inlineCreateValue={(text) => {
              const value = Number(text);
              return Number.isFinite(value) ? (unit === 'mm' ? value : value * INCH_MM) : undefined;
            }}
              onValidity={depthField.onValidity}
              inputTestId="hole-depth"
              expressionLabel={t('partStudio.holeDialog.depthExpressionLabel')}
            />
            <button
              type="button"
              className="part-studio-feature-dialog__calculator"
              aria-label={t('partStudio.featureDialog.calculatorLabel')}
              disabled
              title={t('partStudio.featureDialog.notImplemented')}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              className="part-studio-hole-dialog__reverse"
              data-testid="hole-reverse"
              aria-label={t('partStudio.holeDialog.reverse')}
              aria-pressed={direction === 'backward'}
              title={t('partStudio.holeDialog.reverse')}
              onClick={() => setDirection((prev) => (prev === 'forward' ? 'backward' : 'forward'))}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path d="M2.5 8h10M9.5 5l3 3-3 3" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </section>
        )}
        <section className="part-studio-feature-dialog__distance part-studio-hole-dialog__icon-row part-studio-hole-dialog__tip-row">
          <span
            className="part-studio-hole-dialog__value-icon"
            title={t('partStudio.holeDialog.tipAngleStyle')}
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M3 3h10l-5 10z" fill="none" stroke="currentColor" strokeLinejoin="round" />
              <path d="M3 3h10" fill="none" stroke="currentColor" />
            </svg>
          </span>
          <select
            id="hole-tip-angle"
            data-testid="hole-tip-angle"
            className="part-studio-feature-dialog__select"
            value={String(tipAngleDeg)}
            aria-label={t('partStudio.holeDialog.tipAngle')}
            title={t('partStudio.holeDialog.tipAngleStyle')}
            onChange={(e) => setTipAngleDeg(Number(e.target.value))}
          >
            <option value="118">{t('partStudio.holeDialog.tipDrill')}</option>
            <option value="180">{t('partStudio.holeDialog.tipFlat')}</option>
          </select>
        </section>
      </div>
      <footer className="part-studio-feature-dialog__footer">
        <div className="part-studio-feature-dialog__transparency">
          <input
            type="range"
            min={0}
            max={100}
            value={transparency}
            disabled={dynamicPreview === undefined}
            onChange={(event) => setTransparency(Number(event.target.value))}
            aria-label={t('partStudio.featureDialog.transparencyLabel')}
            className="part-studio-feature-dialog__transparency-slider"
          />
        </div>
        <button type="button" className="part-studio-feature-dialog__help" aria-label={t('partStudio.featureDialog.help')}>?</button>
      </footer>
      {previewHost !== null && dynamicPreview !== undefined && createPortal(
        <FeaturePreviewOverlay
          viewport={viewport ?? null}
          connection={connection ?? null}
          geometry={undefined}
          dynamicPreview={dynamicPreview}
          opacity={previewOpacity}
          hideSource
          solid
        />,
        previewHost,
      )}
    </div>
  );
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * FeaturePatternDialog（ADR-0007 切片 8：featurePattern 编辑 UI）。
 *
 * 证据：2026-11-08 live「线性阵列」编辑对话框采集到的字段（阵列类型/方向/
 * 距离/实例数/居中）。featurePattern 由回放/转换器创建，
 * 树双击编辑走本对话框；**源特征与轴是结构引用**（updateParams 不改），只读
 * 展示并禁用，允许编辑 kind/count/spacing?/angle?；linear 可切换「居中」——
 * 勾选后实例数输入切为**每侧 N（含原件）**，载荷 `count = 2N−1` + `centered:true`
 *（与 body pattern 对话框同语义，ADR-0007 切片 6/7）；圆周不支持居中。
 * 切片 11：已有 `secondDirection` 的阵列可编辑第二方向 count/spacing/centered，
 * 第二方向轴仍是结构引用只读；取消勾选「第二个方向」从载荷移除该键（可撤销）。
 * 切片 12：多源阵列（`sourceFeatureIds`，shared 1.59）回显全部源特征 chips，
 * 提交时按落库形状保留单源/多源键，不把多源误判为「源缺失」；
 * 不渲染方向/面选择器等无产品能力的假控件。
 * 2026-11-16 A4：源 chips 经可选 `features` 表显示特征名；缺省/未命中回退原始
 * id（只读显示层，不动 sourceFeatureIds 结构引用与 updateParams 载荷）。
 * 2026-11-16 A5：补齐共享底栏（禁用透明度滑杆 + `?` 帮助），与其他特征对话框同皮肤。
 * 2026-11-16 W10c（live 对话框形状）：顶部只读「阵列范围」禁用下拉（作用域由
 * 特征类型固定为特征阵列）+ 四个禁用操作页签（featurePattern 沿用源特征操作，
 * 独立操作页签未实现）+ 距离行 mm 单位与实例数/距离行禁用计算器（live 26×26
 * 图标钮，数值行 13.3333px）+ 「第二个方向」折叠组（live 20×27 箭头；有落库轴
 * = 勾选/箭头可用/默认展开，无落库轴 = 勾选与箭头诚实禁用、灰 #d7d7d7）+
 * 「跳过实例」组保持禁用折叠行。载荷与提交语义不变。
 * ADR-0020 S6（shared 1.76）：linear 间距改用 `ExpressionNumberField`（kind length；
 * 仅 linear 适用）——载荷 `{spacing: 求值/数值, spacingExpression?: 原文}`，spacing
 * 保持必填物化快照；circular 两键都不带（后端对本键在 circular 显式拒收）；编辑
 * 未触碰的落库表达式原样保留（变量表未就绪按物化快照放行），数值编辑/切圆周清除；
 * 求值无效 → 红态 + 确认与 previewOp 同时阻断（`#` 未定义走 S5 本地化错误）。
 * 变量表/内联创建由页面单点 hook 经 props 直通（不新建读取实例/RPC）。
 * ADR-0020 S9（shared 1.79）：第二方向「间距」同样改用 `ExpressionNumberField`
 * （kind length，仅 secondDirection 激活时适用）——表达式**嵌套在**
 * `secondDirection.spacingExpression`（与第一方向顶层同名键分层，状态/载荷
 * 互不覆盖）；未触碰保留、数值编辑清除、取消勾选/切圆周清除、求值无效阻断
 * 提交与 previewOp；载荷 spacing 仍是表达式求值/数值的必填物化快照。
 * ADR-0020 S12（shared 1.80）：circular 总角度改用 `ExpressionNumberField`
 * （kind angleDeg，度制直接物化）——载荷 `{angle: 求值/数值, angleExpression?:
 * 原文}`，angle 保持必填物化快照；linear 行不渲染、载荷不带两键；未触碰保留、
 * 数值编辑清除、切 linear 清除、求值无效阻断提交与 previewOp。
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
import type { FeatureOp, FeatureOpResult, PreviewResult, VariableDto } from '@luban-cad/shared';
import { FeaturePreviewOverlay } from '../canvas/FeaturePreviewOverlay.js';
import { useDialogCommandHandler } from '../internal/dialog-commands.js';
import { readFeatureParamsV2 } from '../internal/rpc-v2-readsurface.js';
import {
  currentRpcV2WriteMode,
  evaluateRpcV2EditGate,
  formatRpcV2WriteIssue,
  planRpcV2Preview,
  planRpcV2Write,
} from '../internal/rpc-v2-write-gate.js';
import { V2WriteDeclarationHint } from './V2WriteDeclarationHint.js';
// ADR-0020 S6：间距表达式复用 S4c 通用表达式数值字段（单一状态机/补全/错误本地化）。
import { numericTextOr, readStoredExpression } from '../internal/feature-expression-field.js';
import type { VariableCreateRequest } from '../internal/variables.js';
import { ExpressionNumberField, useExpressionField } from '../components/ExpressionNumberField.js';

/** A4：源特征显示项（id=落库结构引用，label=树派生/自定义名）。 */
export interface FeaturePatternFeatureOption {
  id: string;
  label: string;
  featureType: string;
}

export interface FeaturePatternDialogProps {
  featureName: string;
  /** 编辑模式特征 id（本对话框只支持 updateParams）。 */
  featureId?: string;
  /**
   * 源特征显示表（A4）：只用于只读 chips 显示；载荷仍是 `sourceFeatureIds`
   * 原值。缺省或 id 未命中 → 回退原始 id（不崩溃，不改语义）。
   */
  features?: readonly FeaturePatternFeatureOption[];
  /**
   * ADR-0020 S6：Part Studio 变量表（页面单点持有，与 FeatureDialog/Hole/Shell
   * 同源直通）——线性间距字段的 `#` 补全与本地求值。缺省空集（单测/壳期）。
   */
  variables?: readonly VariableDto[];
  variablesLoading?: boolean;
  variablesError?: string;
  variablesReady?: boolean;
  /** S3b 内联创建变量请求（页面 `openInlineCreateVariable` 直通）。 */
  onCreateVariable?: (request: VariableCreateRequest) => void;
  /** 宿主内联创建面板当前 active 变体（null=关闭；用于取消检测）。 */
  variablesDialogActive?: boolean | string | null;
  initialParams?: unknown;
  /** R1-FIX：树行 params 代际声明/非法身份（v2 → 编辑门禁写）。 */
  paramsVersion?: 1 | 2;
  paramsDigest?: string;
  paramsIdentityError?: string;
  /** R2-WEB-WRITE：树行 v2 持久身份（enforce 下 v2 写的前置）。 */
  featureInstanceId?: string;
  refVersion?: 2;
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  /** 改参预览（后端影子求值几何 → TileRpc 动态图形；失败静默无预览）。 */
  previewOp?: (op: FeatureOp) => Promise<PreviewResult>;
  connection?: BriefcaseConnection | null;
  viewport?: ScreenViewport | null;
  canEdit?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface StoredSecondDirection {
  count?: number;
  spacing?: number;
  centered?: boolean;
  axis?: { origin: Vec3; direction: Vec3 };
  /** ADR-0020 S9：嵌套层表达式原文（与第一方向顶层 `spacingExpression` 同名不同层）。 */
  spacingExpression?: string;
}

interface StoredFeaturePatternParams {
  sourceFeatureId?: string;
  sourceFeatureIds?: string[];
  kind?: 'linear' | 'circular';
  count?: number;
  spacing?: number;
  angle?: number;
  centered?: boolean;
  axis?: { origin: Vec3; direction: Vec3 };
  secondDirection?: StoredSecondDirection;
}

function finiteVec(value: unknown): Vec3 | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;
  return typeof v.x === 'number' && Number.isFinite(v.x)
    && typeof v.y === 'number' && Number.isFinite(v.y)
    && typeof v.z === 'number' && Number.isFinite(v.z)
    ? { x: v.x, y: v.y, z: v.z }
    : undefined;
}

function readAxis(value: unknown): { origin: Vec3; direction: Vec3 } | undefined {
  const axisRaw = typeof value === 'object' && value !== null ? value as Record<string, unknown> : undefined;
  const origin = finiteVec(axisRaw?.origin);
  const direction = finiteVec(axisRaw?.direction);
  return origin && direction ? { origin, direction } : undefined;
}

function readStored(value: unknown): StoredFeaturePatternParams {
  if (typeof value !== 'object' || value === null) return {};
  const p = value as Record<string, unknown>;
  const secondRaw = typeof p.secondDirection === 'object' && p.secondDirection !== null
    ? p.secondDirection as Record<string, unknown>
    : undefined;
  const sourceFeatureIds = Array.isArray(p.sourceFeatureIds)
    ? p.sourceFeatureIds.filter((id): id is string => typeof id === 'string')
    : undefined;
  return {
    sourceFeatureId: typeof p.sourceFeatureId === 'string' ? p.sourceFeatureId : undefined,
    sourceFeatureIds: sourceFeatureIds !== undefined && sourceFeatureIds.length > 0 ? sourceFeatureIds : undefined,
    kind: p.kind === 'linear' || p.kind === 'circular' ? p.kind : undefined,
    count: typeof p.count === 'number' ? p.count : undefined,
    spacing: typeof p.spacing === 'number' ? p.spacing : undefined,
    angle: typeof p.angle === 'number' ? p.angle : undefined,
    centered: p.centered === true,
    axis: readAxis(p.axis),
    secondDirection: secondRaw === undefined ? undefined : {
      count: typeof secondRaw.count === 'number' ? secondRaw.count : undefined,
      spacing: typeof secondRaw.spacing === 'number' ? secondRaw.spacing : undefined,
      centered: secondRaw.centered === true,
      axis: readAxis(secondRaw.axis),
      spacingExpression: readStoredExpression(secondRaw, 'spacingExpression'),
    },
  };
}

const vecText = (v: Vec3): string =>
  `(${Number(v.x.toFixed(4))}, ${Number(v.y.toFixed(4))}, ${Number(v.z.toFixed(4))})`;

export function FeaturePatternDialog({
  featureName,
  featureId,
  features,
  variables,
  variablesLoading = false,
  variablesError,
  variablesReady = true,
  onCreateVariable,
  variablesDialogActive = null,
  initialParams,
  paramsVersion,
  paramsDigest,
  paramsIdentityError,
  featureInstanceId,
  refVersion,
  applyOp,
  previewOp,
  connection,
  viewport,
  canEdit = true,
  onConfirm,
  onCancel,
}: FeaturePatternDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const stored = React.useMemo(() => readStored(initialParams), [initialParams]);
  const editMode = featureId !== undefined;
  // R1-FIX：树行 params 代际 v2/非法身份 → web 不做 v2 编辑（禁提交/禁预览；
  // 非法身份给稳定 code/path；v1 声明随 updateParams 透传）。
  const paramsV2 = React.useMemo(
    () => readFeatureParamsV2('featurePattern', initialParams, 'params'),
    [initialParams],
  );
  // R2-WEB-WRITE：featurePattern params 无 v2 面/边字段；行级 v2 身份 + 合法
  // stored 参数即可安全生成 v2 载荷。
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
  const [kind, setKind] = React.useState<'linear' | 'circular'>(stored.kind ?? 'linear');
  const [centered, setCentered] = React.useState(stored.centered === true);
  // 居中时输入语义 = 每侧实例数（含原件）；回显 N=(count+1)/2（脏偶数按四舍五入，
  // 交范围校验拒收，不静默修正落库值）。
  const [count, setCount] = React.useState(() => {
    if (stored.count === undefined) return '3';
    return String(stored.centered ? Math.round((stored.count + 1) / 2) : stored.count);
  });
  const [spacing, setSpacing] = React.useState(() => (stored.spacing !== undefined ? String(stored.spacing) : '10'));
  // ADR-0020 S6（shared 1.76）：线性间距表达式——spacing 保持必填物化快照
  //（落库回显/变量表未就绪放行都用它）；表达式仅 kind=linear 适用。
  const storedSpacingExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'spacingExpression'),
    [initialParams],
  );
  const spacingField = useExpressionField(storedSpacingExpression);
  const storedMaterializedSpacing = stored.spacing !== undefined && stored.spacing > 0
    ? stored.spacing
    : undefined;
  const [angle, setAngle] = React.useState(() => (stored.angle !== undefined ? String(stored.angle) : '360'));
  // ADR-0020 S12（shared 1.80）：circular 总角度表达式——angle 保持必填物化
  // 快照（度制；kind angleDeg 直接物化，不做弧度换算）；仅 circular 适用。
  const storedAngleExpression = React.useMemo(
    () => readStoredExpression(initialParams, 'angleExpression'),
    [initialParams],
  );
  const angleField = useExpressionField(storedAngleExpression);
  const storedMaterializedAngle = stored.angle !== undefined && stored.angle > 0
    ? stored.angle
    : undefined;
  const [secondEnabled, setSecondEnabled] = React.useState(stored.secondDirection !== undefined);
  // W10c：折叠组默认展开（有落库第二方向时，树行编辑流程/既有 e2e 直接可编辑）；
  // 折叠只是可见性状态，不参与载荷（收起时仍按 secondDirectionActive 提交/校验）。
  const [secondExpanded, setSecondExpanded] = React.useState(stored.secondDirection !== undefined);
  const [secondCentered, setSecondCentered] = React.useState(stored.secondDirection?.centered === true);
  const [secondCount, setSecondCount] = React.useState(() => {
    const storedSecond = stored.secondDirection;
    if (storedSecond?.count === undefined) return '2';
    return String(storedSecond.centered === true
      ? Math.round((storedSecond.count + 1) / 2)
      : storedSecond.count);
  });
  const [secondSpacing, setSecondSpacing] = React.useState(() =>
    (stored.secondDirection?.spacing !== undefined ? String(stored.secondDirection.spacing) : '10'));
  // ADR-0020 S9（shared 1.79）：嵌套第二方向间距表达式——与第一方向顶层
  // `spacingExpression` 同名不同层；spacing 保持必填物化快照。
  const storedSecondSpacingExpression = stored.secondDirection?.spacingExpression;
  const secondSpacingField = useExpressionField(storedSecondSpacingExpression);
  const storedMaterializedSecondSpacing = stored.secondDirection?.spacing !== undefined
    && stored.secondDirection.spacing > 0
    ? stored.secondDirection.spacing
    : undefined;
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>(undefined);

  // 改参预览宿主（与 MoveFaceDialog 同口径：门户挂到 .part-studio-canvas）。
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const [previewHost, setPreviewHost] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    setPreviewHost((rootRef.current?.closest('.part-studio-canvas') as HTMLElement | null) ?? null);
  }, []);
  const [dynamicPreview, setDynamicPreview] = React.useState<PreviewResult['preview']>(undefined);

  const sourceIds = React.useMemo(() => stored.sourceFeatureIds
    ?? (stored.sourceFeatureId !== undefined ? [stored.sourceFeatureId] : []), [stored]);
  // A4：源 chips 显示特征名（宿主下传 features）；无表/未命中回退原始 id。
  const featureLabelById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const feature of features ?? [])
      map.set(feature.id, feature.label);
    return map;
  }, [features]);
  const sourceLabels = React.useMemo(
    () => sourceIds.map((id) => featureLabelById.get(id) ?? id),
    [sourceIds, featureLabelById],
  );
  const multiSource = stored.sourceFeatureIds !== undefined;
  const axis = stored.axis;
  const axisValid = axis !== undefined
    && Math.hypot(axis.direction.x, axis.direction.y, axis.direction.z) > 1e-9;
  const centeredActive = centered && kind === 'linear';
  const countNumber = Number(count);
  const effectiveCount = centeredActive ? countNumber * 2 - 1 : countNumber;
  // ADR-0020 S6：间距表达式仅 linear 适用；表达式在场时数值态忽略草稿，
  // 预览/载荷共用同一求值（无效 → 提交与预览同时阻断）。
  const spacingExpressionApplicable = kind === 'linear';
  const spacingExpressionActive = spacingExpressionApplicable && spacingField.expression !== undefined;
  const spacingNumber = spacingExpressionActive && spacingField.evaluation?.ok
    ? spacingField.evaluation.value
    : Number(spacing);
  const spacingExpressionSource = spacingExpressionActive && spacingField.evaluation?.ok
    ? spacingField.evaluation.expression
    : undefined;
  // ADR-0020 S12：总角度表达式仅 circular 适用（linear 行不渲染、载荷不带该键）。
  // 表达式在场时数值态忽略草稿，预览/载荷共用同一求值（无效 → 提交与预览同时阻断）。
  const angleExpressionApplicable = kind === 'circular';
  const angleExpressionActive = angleExpressionApplicable && angleField.expression !== undefined;
  const angleNumber = angleExpressionActive && angleField.evaluation?.ok
    ? angleField.evaluation.value
    : Number(angle);
  const angleExpressionSource = angleExpressionActive && angleField.evaluation?.ok
    ? angleField.evaluation.expression
    : undefined;
  const countValid = centeredActive
    ? Number.isInteger(countNumber) && countNumber >= 2 && countNumber <= 500
    : Number.isInteger(countNumber) && countNumber >= 2 && countNumber <= 1000;
  const spacingValid = !spacingExpressionApplicable
    || (spacingExpressionActive
      ? spacingField.evaluation?.ok === true
      : (spacing.trim() !== '' && Number.isFinite(spacingNumber) && spacingNumber > 0));
  const angleValid = !angleExpressionApplicable
    || (angleExpressionActive
      ? angleField.evaluation?.ok === true
        && Number.isFinite(angleNumber) && angleNumber > 0 && angleNumber <= 360
      : (Number.isFinite(angleNumber) && angleNumber > 0 && angleNumber <= 360));
  // 切片 11：第二方向只在 linear 下可见；轴是结构引用（编辑中不改）。
  const secondAxis = stored.secondDirection?.axis;
  const secondAxisValid = secondAxis !== undefined
    && Math.hypot(secondAxis.direction.x, secondAxis.direction.y, secondAxis.direction.z) > 1e-9;
  // W10c：secondProvided=落库能力；secondDirectionActive=载荷语义（勾选且 linear）；
  // secondFieldsVisible=可见性（再叠折叠状态）。新增第二方向需要落库轴，无通道。
  const secondProvided = stored.secondDirection !== undefined;
  const secondDirectionActive = kind === 'linear' && secondEnabled && secondProvided;
  const secondFieldsVisible = secondDirectionActive && secondExpanded;
  const secondCenteredActive = secondDirectionActive && secondCentered;
  const secondCountNumber = Number(secondCount);
  const effectiveSecondCount = secondCenteredActive ? secondCountNumber * 2 - 1 : secondCountNumber;
  // ADR-0020 S9：嵌套第二方向间距表达式仅第二方向生效（线性且勾选）；表达式
  // 在场时数值态忽略草稿，预览/载荷共用同一求值（无效 → 提交与预览同时阻断）。
  const secondSpacingExpressionApplicable = secondDirectionActive;
  const secondSpacingExpressionActive = secondSpacingExpressionApplicable
    && secondSpacingField.expression !== undefined;
  const secondSpacingNumber = secondSpacingExpressionActive && secondSpacingField.evaluation?.ok
    ? secondSpacingField.evaluation.value
    : Number(secondSpacing);
  const secondSpacingExpressionSource = secondSpacingExpressionActive
    && secondSpacingField.evaluation?.ok
    ? secondSpacingField.evaluation.expression
    : undefined;
  const secondCountValid = secondCenteredActive
    ? Number.isInteger(secondCountNumber) && secondCountNumber >= 2 && secondCountNumber <= 500
    : Number.isInteger(secondCountNumber) && secondCountNumber >= 2 && secondCountNumber <= 1000;
  const secondSpacingValid = !secondSpacingExpressionApplicable
    || (secondSpacingExpressionActive
      ? secondSpacingField.evaluation?.ok === true
      : (secondSpacing.trim() !== '' && Number.isFinite(secondSpacingNumber)
        && secondSpacingNumber > 0));
  const totalCount = effectiveCount * effectiveSecondCount;
  const totalOverLimit = secondDirectionActive && countValid && secondCountValid
    && Number.isFinite(totalCount) && totalCount > 1000;
  const sourceMissing = sourceIds.length === 0;
  const submitDisabled = busy || !canEdit || !editMode || v2EditBlocked || sourceMissing || !axisValid
    || !countValid || (kind === 'linear' ? !spacingValid : !angleValid)
    || (spacingExpressionApplicable && spacingField.invalid)
    || (angleExpressionApplicable && angleField.invalid)
    || (secondSpacingExpressionApplicable && secondSpacingField.invalid)
    || (secondDirectionActive
      && (!secondAxisValid || !secondCountValid || !secondSpacingValid || totalOverLimit));

  // 切环形后 linear 行卸载（组件自身的“不适用清除”不再运行）——宿主补同口径
  // 清除并把草稿归位为可解析数值（切回 linear 不留旧 `#expr`）。
  React.useEffect(() => {
    if (!spacingExpressionApplicable && spacingField.expression !== undefined) {
      spacingField.setExpression(undefined);
      setSpacing((prev) => numericTextOr(prev, '10'));
    }
  }, [spacingExpressionApplicable, spacingField]);

  // ADR-0020 S12：切 linear 后 circular 行卸载——宿主补同口径清除并把草稿
  // 归位为可解析数值（切回 circular 不留旧 `#expr`）。
  React.useEffect(() => {
    if (!angleExpressionApplicable && angleField.expression !== undefined) {
      angleField.setExpression(undefined);
      setAngle((prev) => numericTextOr(prev, '360'));
    }
  }, [angleExpressionApplicable, angleField]);

  // ADR-0020 S9：取消勾选第二方向/切圆周后第二方向行卸载（组件自身的
  // “不适用清除”不再运行）——宿主补同口径清除并把草稿归位为可解析数值。
  React.useEffect(() => {
    if (!secondSpacingExpressionApplicable && secondSpacingField.expression !== undefined) {
      secondSpacingField.setExpression(undefined);
      setSecondSpacing((prev) => numericTextOr(prev, '10'));
    }
  }, [secondSpacingExpressionApplicable, secondSpacingField]);

  const buildParams = React.useCallback((): Record<string, unknown> | undefined => {
    const storedAxis = stored.axis;
    if (sourceIds.length === 0 || storedAxis === undefined) return undefined;
    return {
      ...(stored.sourceFeatureIds !== undefined
        ? { sourceFeatureIds: stored.sourceFeatureIds }
        : { sourceFeatureId: stored.sourceFeatureId }),
      kind,
      count: effectiveCount,
      // ADR-0020 S6：spacing 恒为物化快照；表达式原文随载荷提交（仅 linear；
      // circular 两键都不带——后端对本键在 circular 显式拒收）。
      ...(kind === 'linear'
        ? {
          spacing: spacingNumber,
          ...(spacingExpressionSource !== undefined
            ? { spacingExpression: spacingExpressionSource }
            : {}),
        }
        : {
          // ADR-0020 S12：angle 恒为必填物化快照（度制，angleDeg 直接物化）；
          // 表达式原文随载荷提交（仅 circular）。
          angle: angleNumber,
          ...(angleExpressionSource !== undefined
            ? { angleExpression: angleExpressionSource }
            : {}),
        }),
      axis: storedAxis,
      ...(centeredActive ? { centered: true } : {}),
      // 取消勾选 = 从载荷移除第二方向（updateParams 整体替换参数；可撤销）。
      ...(secondDirectionActive && secondAxis !== undefined ? {
        secondDirection: {
          count: effectiveSecondCount,
          spacing: secondSpacingNumber,
          axis: secondAxis,
          ...(secondCenteredActive ? { centered: true } : {}),
          // ADR-0020 S9：表达式原文只在嵌套层携带（与第一方向顶层同名键分层）。
          ...(secondSpacingExpressionSource !== undefined
            ? { spacingExpression: secondSpacingExpressionSource }
            : {}),
        },
      } : {}),
    };
  }, [stored, sourceIds, kind, centeredActive, effectiveCount, spacingNumber, spacingExpressionSource,
    angleNumber, angleExpressionSource, secondDirectionActive, secondAxis, effectiveSecondCount,
    secondSpacingNumber, secondCenteredActive, secondSpacingExpressionSource]);

  // 改参预览（2026-11-08）：后端 featurePattern 影子求值回传结果 entryArray，
  // 前端经 TileRpc 动态图形显示；参数非法/无预览时静默清空（不渲染假 overlay）。
  const previewSeqRef = React.useRef(0);
  React.useEffect(() => {
    if (previewOp === undefined || submitDisabled || !editMode || featureId === undefined) {
      setDynamicPreview(undefined);
      return;
    }
    const seq = ++previewSeqRef.current;
    const timer = window.setTimeout(() => {
      const params = buildParams();
      if (params === undefined) return;
      const previewPlan = planRpcV2Preview(
        v2Gate,
        params,
        { paramsVersion, paramsDigest },
        'featurePattern',
      );
      if (previewPlan.kind === 'no-write') {
        setDynamicPreview(undefined);
        return;
      }
      void previewOp({
        kind: 'updateParams',
        featureId,
        params,
        ...(previewPlan.kind === 'legacy' || previewPlan.kind === 'v2'
          ? previewPlan.declaration
          : {}),
      }).then(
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
  }, [previewOp, submitDisabled, editMode, featureId, buildParams, paramsVersion, paramsDigest, v2Gate]);

  const confirm = React.useCallback(async (): Promise<void> => {
    if (submitDisabled || applyOp === undefined || featureId === undefined) return;
    const params = buildParams();
    if (params === undefined) return;
    if (v2Gate.kind === 'v2-shadow') {
      setError(t('partStudio.rpcV2.shadowNoWrite'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const writePlan = planRpcV2Write(
        v2Gate,
        params,
        { paramsVersion, paramsDigest },
        'featurePattern',
      );
      if (writePlan.kind === 'no-write') {
        setError(formatRpcV2WriteIssue(writePlan.issue));
        return;
      }
      const result = await applyOp({
        kind: 'updateParams',
        featureId,
        params,
        ...(writePlan.kind === 'legacy' || writePlan.kind === 'v2'
          ? writePlan.declaration
          : {}),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      IModelApp.notifications.outputMessage(
        new NotifyMessageDetails(
          OutputMessagePriority.Success,
          t('partStudio.featurePatternDialog.submitSuccess', { name: featureName }),
        ),
      );
      onConfirm?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [submitDisabled, applyOp, featureId, buildParams, paramsVersion, paramsDigest, v2Gate, t, featureName, onConfirm]);

  // 2026-11-13：画布右键菜单前置「确认 / 取消」→ 与本对话框 ✓/✗ 同源命令。
  useDialogCommandHandler({ onConfirm: () => void confirm(), onCancel: () => onCancel?.(), confirmLabel: featureName });

  const countLabel = t(centeredActive
    ? 'partStudio.featureDialog.patternCountLabelCentered'
    : 'partStudio.featureDialog.patternCountLabel');
  const secondCountLabel = t(secondCenteredActive
    ? 'partStudio.featurePatternDialog.secondCountLabelCentered'
    : 'partStudio.featurePatternDialog.secondCountLabel');

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal={false}
      aria-label={featureName}
      data-testid="part-studio-feature-pattern-dialog"
      data-feature="featurePattern"
      className="part-studio-feature-dialog"
    >
      <header className="part-studio-feature-dialog__header">
        <h2 className="part-studio-feature-dialog__title">{featureName}</h2>
        <DialogHeaderButtons disabled={submitDisabled} onConfirm={() => void confirm()} onCancel={() => onCancel?.()} confirmTestId="part-studio-feature-pattern-confirm" cancelTestId="part-studio-feature-pattern-cancel" />
      </header>
      <div className="part-studio-feature-dialog__body">
        {error !== undefined && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-feature-pattern-error">
            {error}
          </p>
        )}
        {v2EditBlocked && (
          <p
            role={v2EditIssue === undefined && paramsIdentityError === undefined ? 'note' : 'alert'}
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-pattern-v2-edit-hint"
            data-v2-error={v2EditIssue?.code}
            data-v2-identity-error={paramsIdentityError}
          >
            {paramsIdentityError ?? (v2EditIssue === undefined
              ? t('partStudio.rpcV2.editBlocked')
              : formatRpcV2WriteIssue(v2EditIssue))}
          </p>
        )}
        <V2WriteDeclarationHint gate={v2Gate} testId="part-studio-feature-pattern-v2-write-hint" />
        {/* W10c（2026-11-16 live 行序）：作用域行 = 只读禁用下拉。featurePattern 由
            回放/转换器创建，作用域固定为「特征阵列」（零件/面阵列属其他特征类型）；
            只读回显 + 真实原因，不与源结构引用联动。 */}
        <section
          className="part-studio-feature-dialog__distance part-studio-feature-pattern-dialog__scope-row"
          data-field="feature-pattern-scope"
          data-testid="part-studio-feature-pattern-scope-row"
          title={t('partStudio.featurePatternDialog.scopeFixedHint')}
        >
          <label
            className="part-studio-feature-dialog__distance-label"
            htmlFor="part-studio-feature-pattern-scope"
          >
            {t('partStudio.featureDialog.patternScopeLabel')}
          </label>
          <select
            id="part-studio-feature-pattern-scope"
            aria-label={t('partStudio.featureDialog.patternScopeLabel')}
            className="part-studio-feature-dialog__select"
            defaultValue="feature"
            disabled
            title={t('partStudio.featurePatternDialog.scopeFixedHint')}
            data-testid="part-studio-feature-pattern-scope"
          >
            <option value="body">{t('partStudio.featureDialog.patternScopeOptions.body')}</option>
            <option value="feature">{t('partStudio.featureDialog.patternScopeOptions.feature')}</option>
            <option value="face">{t('partStudio.featureDialog.patternScopeOptions.face')}</option>
          </select>
        </section>
        {/* 操作页签（live：紧随机作用域下拉）：featurePattern 沿用源特征的操作
            （加入/移除），独立的「新建/加入/移除/相交」页签无产品通道——四个页签
            全部禁用，不伪造活动页签（无 aria-selected）。 */}
        <div
          role="tablist"
          aria-label={t('partStudio.featurePatternDialog.operationTabsLabel')}
          className="part-studio-feature-dialog__tablist part-studio-feature-pattern-dialog__operation-tabs"
          data-testid="part-studio-feature-pattern-operation-tabs"
        >
          {(['new', 'add', 'remove', 'intersect'] as const).map((operation) => (
            <button
              key={operation}
              type="button"
              role="tab"
              aria-disabled="true"
              disabled
              title={t('partStudio.featurePatternDialog.operationTabsHint')}
              className="part-studio-feature-dialog__tab part-studio-feature-dialog__tab--disabled"
            >
              {t(`partStudio.featureDialog.booleanScopes.${operation}`)}
            </button>
          ))}
        </div>
        <section className="part-studio-feature-dialog__distance" data-field="feature-pattern-source">
          <span className="part-studio-feature-dialog__distance-label">
            {t('partStudio.featurePatternDialog.sourceLabel')}
          </span>
          {sourceMissing ? (
            <span
              className="part-studio-feature-dialog__profile-chip"
              data-testid="part-studio-feature-pattern-source"
            >
              {t('partStudio.featurePatternDialog.sourceMissing')}
            </span>
          ) : multiSource ? (
            <span
              className="part-studio-feature-dialog__profile-field"
              data-testid="part-studio-feature-pattern-source"
              data-multi="true"
            >
              {sourceIds.map((id, index) => (
                <span
                  key={`${id}-${index}`}
                  className="part-studio-feature-dialog__profile-chip"
                  data-testid={`part-studio-feature-pattern-source-${index}`}
                >{sourceLabels[index] ?? id}</span>
              ))}
            </span>
          ) : (
            <span
              className="part-studio-feature-dialog__profile-chip"
              data-testid="part-studio-feature-pattern-source"
            >{sourceLabels[0] ?? sourceIds[0]}</span>
          )}
        </section>
        <p role="note" className="part-studio-feature-dialog__hint" data-testid="part-studio-feature-pattern-locked-hint">
          {t('partStudio.featurePatternDialog.sourceLockedHint')}
        </p>
        {multiSource && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-pattern-multi-source-hint"
          >
            {t('partStudio.featurePatternDialog.multiSourceHint')}
          </p>
        )}
        <section className="part-studio-feature-dialog__distance" data-field="feature-pattern-kind">
          <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-pattern-kind">
            {t('partStudio.featureDialog.patternKindLabel')}
          </label>
          <select
            id="part-studio-feature-pattern-kind"
            aria-label={t('partStudio.featureDialog.patternKindLabel')}
            className="part-studio-feature-dialog__select"
            value={kind}
            disabled={busy || !canEdit}
            onChange={(event) => {
              const next = event.target.value as 'linear' | 'circular';
              setKind(next);
              if (next === 'circular') {
                setCentered(false);
                // 第二方向仅 linear 合法；切圆周时可见地取消（轴保留在状态里，
                // 切回 linear 可重新勾选；提交载荷不含 secondDirection）。
                setSecondEnabled(false);
                setSecondCentered(false);
              }
            }}
          >
            <option value="linear">{t('partStudio.featureDialog.patternModeOptions.linear')}</option>
            <option value="circular">{t('partStudio.featureDialog.patternModeOptions.circular')}</option>
          </select>
        </section>
        {/* W10c：实例数行 = 值 + 禁用计算器（live 26×26 图标钮；计算器弹层未接）。 */}
        <section
          className="part-studio-feature-dialog__distance part-studio-feature-pattern-dialog__value-row"
          data-field="feature-pattern-count"
        >
          <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-pattern-count">
            {countLabel}
          </label>
          <input
            id="part-studio-feature-pattern-count"
            type="text"
            inputMode="numeric"
            aria-label={countLabel}
            className="part-studio-feature-dialog__input"
            value={count}
            disabled={busy || !canEdit}
            onChange={(event) => setCount(event.target.value)}
            data-testid="part-studio-feature-pattern-count"
          />
          <button
            type="button"
            className="part-studio-feature-dialog__calculator"
            aria-label={t('partStudio.featureDialog.calculatorLabel')}
            title={t('partStudio.featurePatternDialog.calculatorUnavailable')}
            disabled
            data-testid="part-studio-feature-pattern-count-calculator"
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
        <label
          className="part-studio-feature-dialog__checkbox"
          data-testid="part-studio-feature-pattern-centered"
        >
          <input
            type="checkbox"
            checked={centeredActive}
            disabled={busy || !canEdit || kind === 'circular'}
            onChange={(event) => setCentered(event.target.checked)}
          />
          <span>{t('partStudio.featureDialog.centerLabel')}</span>
        </label>
        {centeredActive && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-pattern-centered-hint"
          >
            {t('partStudio.featureDialog.patternCenteredHint')}
          </p>
        )}
        {kind === 'linear' ? (
          // W10c：距离行 = 值 + mm 单位 + 禁用计算器（载荷仍是 mm 数值）。
          // ADR-0020 S6：输入改用通用表达式数值字段（聚焦原文/失焦求值、`#`
          // 补全/内联创建、S5 错误本地化；id/testid/单位/计算器保持原约定）。
          <section
            className="part-studio-feature-dialog__distance part-studio-feature-pattern-dialog__value-row part-studio-feature-pattern-dialog__value-row--with-unit"
            data-field="feature-pattern-spacing"
          >
            <ExpressionNumberField
              id="part-studio-feature-pattern-spacing"
              label={t('partStudio.featureDialog.patternSpacingLabel')}
              numberText={spacing}
              setNumberText={setSpacing}
              expression={spacingField.expression}
              setExpression={spacingField.setExpression}
              kind="length"
              unitLabel="mm"
              applicable={spacingExpressionApplicable}
              disabled={busy || !canEdit}
              variables={variables}
              variablesLoading={variablesLoading}
              variablesError={variablesError}
              variablesReady={variablesReady}
              onCreateVariable={onCreateVariable}
              variablesDialogActive={variablesDialogActive}
              storedExpression={storedSpacingExpression}
              storedExpressionUntouchedValue={storedMaterializedSpacing}
              onValidity={spacingField.onValidity}
              inputTestId="part-studio-feature-pattern-spacing"
              expressionLabel={t('partStudio.featureDialog.patternSpacingExpressionLabel')}
              variableTypeField={t('partStudio.featureDialog.patternSpacingField')}
            />
            <button
              type="button"
              className="part-studio-feature-dialog__calculator"
              aria-label={t('partStudio.featureDialog.calculatorLabel')}
              title={t('partStudio.featurePatternDialog.calculatorUnavailable')}
              disabled
              data-testid="part-studio-feature-pattern-spacing-calculator"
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
        ) : (
          <section className="part-studio-feature-dialog__angle" data-field="feature-pattern-angle">
            {/* ADR-0020 S12：总角度 = 通用表达式数值字段（kind angleDeg，度制直出；
                `#` 补全/内联创建按 deg 建 angle 变量）。 */}
            <ExpressionNumberField
              id="part-studio-feature-pattern-angle"
              label={t('partStudio.featureDialog.patternAngleLabel')}
              numberText={angle}
              setNumberText={setAngle}
              expression={angleField.expression}
              setExpression={angleField.setExpression}
              kind="angleDeg"
              unitLabel=""
              applicable={angleExpressionApplicable}
              disabled={busy || !canEdit}
              validate={(value) => Number.isFinite(value) && value > 0 && value <= 360}
              inlineCreateUnit="deg"
              variables={variables}
              variablesLoading={variablesLoading}
              variablesError={variablesError}
              variablesReady={variablesReady}
              onCreateVariable={onCreateVariable}
              variablesDialogActive={variablesDialogActive}
              storedExpression={storedAngleExpression}
              storedExpressionUntouchedValue={storedMaterializedAngle}
              onValidity={angleField.onValidity}
              inputTestId="part-studio-feature-pattern-angle"
              expressionLabel={t('partStudio.featureDialog.patternAngleExpressionLabel')}
              variableTypeField={t('partStudio.featureDialog.patternAngleField')}
            />
          </section>
        )}
        {/* A6（2026-11-16）：轴方向改只读值行（「方向」+ 格式化向量），完整
            原点/方向文案保留在行 title；轴仍是结构引用，不新增编辑通道。 */}
        <section
          className="part-studio-feature-dialog__distance"
          data-field="feature-pattern-axis"
          data-testid="part-studio-feature-pattern-axis"
        >
          <span className="part-studio-feature-dialog__distance-label">
            {t('partStudio.featureDialog.patternDirectionLabel')}
          </span>
          {axis === undefined || !axisValid ? (
            <span className="part-studio-feature-dialog__hint">
              {t('partStudio.featurePatternDialog.axisMissing')}
            </span>
          ) : (
            <span
              className="part-studio-feature-dialog__static-value"
              data-testid="part-studio-feature-pattern-direction-value"
              title={t('partStudio.featurePatternDialog.axisReadonly', {
                origin: vecText(axis.origin),
                direction: vecText(axis.direction),
              })}
            >
              {vecText(axis.direction)}
            </span>
          )}
        </section>
        {/* W10c（2026-11-16 live 形状）：第二个方向 = 折叠组。头部 = 20×27 箭头
            （live 折叠 affordance）+ 驱动复选框；有落库第二方向 → 勾选/箭头可用/
            默认展开；无落库轴 → 勾选与箭头诚实禁用（新增轴无产品通道，灰
            #d7d7d7）。折叠只改可见性：收起时仍按 secondDirectionActive 提交与
            校验，绝不因视图收起静默丢键。 */}
        <section
          className="part-studio-feature-pattern-dialog__group"
          data-field="feature-pattern-second-direction"
          data-testid="part-studio-feature-pattern-second-group"
        >
          <div className="part-studio-feature-pattern-dialog__group-header">
            <button
              type="button"
              className="part-studio-feature-pattern-dialog__expander"
              aria-expanded={secondFieldsVisible}
              aria-label={t('partStudio.featurePatternDialog.secondDirectionExpand')}
              title={!(secondProvided && kind === 'linear')
                ? t(!secondProvided
                  ? 'partStudio.featurePatternDialog.secondDirectionNoAxis'
                  : 'partStudio.featurePatternDialog.secondDirectionCircularUnavailable')
                : secondEnabled
                  ? undefined
                  : t('partStudio.featurePatternDialog.secondDirectionExpandHint')}
              disabled={busy || !canEdit || !(secondProvided && kind === 'linear' && secondEnabled)}
              data-testid="part-studio-feature-pattern-second-expander"
              onClick={() => setSecondExpanded((expanded) => !expanded)}
            >
              <span className="part-studio-feature-pattern-dialog__chevron" aria-hidden="true">
                {secondFieldsVisible ? '▾' : '▸'}
              </span>
            </button>
            <label
              className="part-studio-feature-dialog__checkbox"
              data-testid="part-studio-feature-pattern-second-enabled"
              title={!secondProvided
                ? t('partStudio.featurePatternDialog.secondDirectionNoAxis')
                : kind === 'circular'
                  ? t('partStudio.featurePatternDialog.secondDirectionCircularUnavailable')
                  : undefined}
            >
              <input
                type="checkbox"
                checked={secondDirectionActive}
                disabled={busy || !canEdit || !secondProvided || kind === 'circular'}
                onChange={(event) => {
                  setSecondEnabled(event.target.checked);
                  // live：勾选驱动复选框即启开并展开箭头（与「默认展开」同语义）。
                  if (event.target.checked) setSecondExpanded(true);
                }}
              />
              <span>{t('partStudio.featureDialog.secondDirectionLabel')}</span>
            </label>
          </div>
          {secondFieldsVisible && (
            <div
              className="part-studio-feature-pattern-dialog__group-body"
              data-testid="part-studio-feature-pattern-second-body"
            >
              <React.Fragment>
                {!secondAxisValid && (
                  <p
                    role="alert"
                    className="part-studio-feature-dialog__alert"
                    data-testid="part-studio-feature-pattern-second-axis-missing"
                  >
                    {t('partStudio.featurePatternDialog.secondAxisMissing')}
                  </p>
                )}
                <section className="part-studio-feature-dialog__distance" data-field="feature-pattern-second-count">
                  <label
                    className="part-studio-feature-dialog__distance-label"
                    htmlFor="part-studio-feature-pattern-second-count"
                  >
                    {secondCountLabel}
                  </label>
                  <input
                    id="part-studio-feature-pattern-second-count"
                    type="text"
                    inputMode="numeric"
                    aria-label={secondCountLabel}
                    className="part-studio-feature-dialog__input"
                    value={secondCount}
                    disabled={busy || !canEdit}
                    onChange={(event) => setSecondCount(event.target.value)}
                    data-testid="part-studio-feature-pattern-second-count"
                  />
                </section>
                <label
                  className="part-studio-feature-dialog__checkbox"
                  data-testid="part-studio-feature-pattern-second-centered"
                >
                  <input
                    type="checkbox"
                    aria-label={t('partStudio.featurePatternDialog.secondCenteredLabel')}
                    checked={secondCenteredActive}
                    disabled={busy || !canEdit}
                    onChange={(event) => setSecondCentered(event.target.checked)}
                  />
                  <span>{t('partStudio.featureDialog.centerLabel')}</span>
                </label>
                <section className="part-studio-feature-dialog__distance" data-field="feature-pattern-second-spacing">
                  {/* ADR-0020 S9：第二方向间距 = 通用表达式数值字段（与第一方向
                      同引擎；表达式只在嵌套 secondDirection 对象内提交）。 */}
                  <ExpressionNumberField
                    id="part-studio-feature-pattern-second-spacing"
                    label={t('partStudio.featurePatternDialog.secondSpacingLabel')}
                    numberText={secondSpacing}
                    setNumberText={setSecondSpacing}
                    expression={secondSpacingField.expression}
                    setExpression={secondSpacingField.setExpression}
                    kind="length"
                    unitLabel=""
                    applicable={secondSpacingExpressionApplicable}
                    disabled={busy || !canEdit}
                    variables={variables}
                    variablesLoading={variablesLoading}
                    variablesError={variablesError}
                    variablesReady={variablesReady}
                    onCreateVariable={onCreateVariable}
                    variablesDialogActive={variablesDialogActive}
                    storedExpression={storedSecondSpacingExpression}
                    storedExpressionUntouchedValue={storedMaterializedSecondSpacing}
                    onValidity={secondSpacingField.onValidity}
                    inputTestId="part-studio-feature-pattern-second-spacing"
                    expressionLabel={t('partStudio.featurePatternDialog.secondSpacingExpressionLabel')}
                    variableTypeField={t('partStudio.featurePatternDialog.secondSpacingField')}
                  />
                </section>
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-pattern-second-direction-hint"
                >
                  {t('partStudio.featurePatternDialog.secondDirectionHint')}
                </p>
                {secondAxis !== undefined && secondAxisValid && (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-pattern-second-axis"
                  >
                    {t('partStudio.featurePatternDialog.secondAxisReadonly', {
                      origin: vecText(secondAxis.origin),
                      direction: vecText(secondAxis.direction),
                    })}
                  </p>
                )}
                {!secondCountValid && (
                  <p
                    role="alert"
                    className="part-studio-feature-dialog__alert"
                    data-testid="part-studio-feature-pattern-second-count-invalid"
                  >
                    {t(secondCenteredActive
                      ? 'partStudio.featurePatternDialog.secondCountCenteredInvalid'
                      : 'partStudio.featurePatternDialog.secondCountInvalid')}
                  </p>
                )}
                {!secondSpacingValid && (
                  <p
                    role="alert"
                    className="part-studio-feature-dialog__alert"
                    data-testid="part-studio-feature-pattern-second-spacing-invalid"
                  >
                    {t('partStudio.featurePatternDialog.secondSpacingInvalid')}
                  </p>
                )}
                {totalOverLimit && (
                  <p
                    role="alert"
                    className="part-studio-feature-dialog__alert"
                    data-testid="part-studio-feature-pattern-total-invalid"
                  >
                    {t('partStudio.featurePatternDialog.totalInstancesInvalid')}
                  </p>
                )}
              </React.Fragment>
            </div>
          )}
        </section>
        {!countValid && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-feature-pattern-count-invalid">
            {t(centeredActive
              ? 'partStudio.featurePatternDialog.countCenteredInvalid'
              : 'partStudio.featureDialog.patternCountInvalid')}
          </p>
        )}
        {/* Onshape live（跳过实例）：行位于最后；实例点选通道尚未实现（视口交互
            未复现），诚实禁用并标注未支持，内容永不渲染（能力缺失）。
            W10c（2026-11-16）：行 = 折叠组头（20×27 禁用箭头 + 禁用复选框），
            箭头仍为 aria-hidden 装饰（非可点控件），testid/禁用原因保持既有语义。 */}
        <div className="part-studio-feature-pattern-dialog__group">
          <div className="part-studio-feature-pattern-dialog__group-header">
            <label
              className="part-studio-feature-dialog__checkbox"
              title={t('partStudio.featureDialog.notSupported')}
              data-testid="part-studio-feature-pattern-skip-instances"
            >
              <span
                className="part-studio-feature-pattern-dialog__expander part-studio-feature-pattern-dialog__chevron--disabled"
                aria-hidden="true"
                data-testid="part-studio-feature-pattern-skip-chevron"
              >›</span>
              <input type="checkbox" checked={false} disabled onChange={() => undefined} />
              <span>{t('partStudio.featureDialog.skipInstancesLabel')}</span>
            </label>
          </div>
        </div>
      </div>
      {/* A5：共享底栏（Onshape 皮肤）——透明度滑杆仅占位（真滑杆通道未接，诚实禁用）+ ? 帮助。
          F5/R2（2026-11-16）：禁用态给出真实原因 title——滑杆未接入动态预览着色
          （编辑模式有动态预览，但滑杆不驱动其 alpha），?=帮助内容未接入；不留静默按钮。 */}
      <footer className="part-studio-feature-dialog__footer">
        <div className="part-studio-feature-dialog__transparency">
          <input
            type="range"
            min={0}
            max={100}
            defaultValue={0}
            disabled
            title={t('partStudio.featureDialog.transparencyUnavailable')}
            aria-label={t('partStudio.featureDialog.transparencyLabel')}
            className="part-studio-feature-dialog__transparency-slider"
          />
        </div>
        <button
          type="button"
          className="part-studio-feature-dialog__help"
          title={t('partStudio.featureDialog.helpUnavailable')}
          aria-label={t('partStudio.featureDialog.help')}
        >?</button>
      </footer>
      {previewHost !== null && dynamicPreview !== undefined && createPortal(
        <FeaturePreviewOverlay
          viewport={viewport ?? null}
          connection={connection ?? null}
          geometry={undefined}
          dynamicPreview={dynamicPreview}
          opacity={0.25}
        />,
        previewHost,
      )}
    </div>
  );
}

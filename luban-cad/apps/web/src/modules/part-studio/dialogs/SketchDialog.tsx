/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SketchDialog（M3 Task 6）：草图对话框（对齐 Onshape live f4/f5）——
 * - 非模态内联面板（同 Extrude 对话框位：画布区左上角，aria-modal=false +
 *   无 backdrop）；
 * - 草图平面字段为**只读显示**（2026-11-13 用户复核：Onshape 没有下拉选择）：
 *   平面只来自视口拾取（基准面/模型面）与特征树（基准面/cPlane）；字段显示
 *   12px 标签 + 13.3333px 值 + ×。× = 清除平面（若已自动创建 pending 草图则
 *   标准 deleteSketch 删除草壳）但**对话框保持打开**、可重新选面；
 * - 四开关勾选组（13.3333px 行）：禁用压印/显示约束/显示表达式/显示错误——
 *   live 默认显示约束/显示表达式/显示错误勾选（禁用压印不勾）；
 * - ✓/✗（Onshape sprite 图标）+ 底栏草图分析工具（诚实禁用）/成品（编辑既有）/?；
 *   「正视草图平面」不在对话框（live）——见 ViewCube 相机菜单命令。
 *
 * store 联动（os-30 草图模式变身的数据源）：✓ → enterSketch + onConfirm 载荷；
 * ✗ → exitSketch + onCancel；新建 pending 草图的 ✗ = deleteSketch 删除草壳。
 *
 * M6-a T4（insertSketch RPC 接线，F1）：applyOp 在场时 ✓ →
 * `{kind:'insertSketch', entities:[], constraints:[], plane?}`（空草图先建壳）
 * → 成功（{ok:true,featureId}）→ enterSketch(真 sketchId)+onConfirm；失败 →
 * 就地 Alert，不进草图模式、不关框。外部平面变化（视口/树/模型面/cPlane）会
 * 自动触发同一创建链（Onshape 选面即进入草图）。applyOp 未接线回退 M3 纯
 * 回调语义。只读写门禁：canEdit=false → ✓ 禁用+只读提示。提交中禁重入
 *（✓ 禁用+aria-busy）；卸载守卫同 FeatureDialog aliveRef。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { SvgClock } from '@itwin/itwinui-icons-react';
import { IModelApp } from '@itwin/core-frontend';
import type {
  CreateSketchV2RequestV1,
  CreateSketchV2ResultV1,
  DeleteSketchV2RequestV1,
  DeleteSketchV2ResultV1,
  FeatureOp,
  FeatureOpResult,
  SketchPlaneDto,
} from '@luban-cad/shared';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import { OnshapeIcon } from '../icons/onshape-icons.js';
import {
  buildCreateSketchV2Request,
  parseCreateSketchV2Result,
  resolveSketchV2CreateGate,
  type SketchV2CreateIssue,
} from '../internal/sketch-v2-create.js';
import {
  buildDeleteSketchV2Request,
  deleteSketchV2FailureIssue,
  formatSketchV2DeleteIssue,
  newSketchV2DeleteIdempotencyKey,
  parseDeleteSketchV2Result,
  type SketchV2DeleteIssue,
} from '../internal/sketch-v2-delete.js';
import './SketchDialog.css';

/** 平面选项（下拉项寻址单位）。`plane`（v1.29）：cPlane 等自定义平面的世界快照；
 *  缺省=三基准面，由 sketchPlaneFromOption 按 id 映射（旧行为逐字不变）。 */
export interface SketchPlaneOption {
  id: string;
  label: string;
  plane?: SketchPlaneDto;
}

/** 三基准面选项 id（DEFAULT_PLANES 寻址；平面映射的判别域）。 */
export type SketchDatumPlaneId = 'top' | 'front' | 'right';

/**
 * 平面选项 id → SketchPlaneDto（M6-a T4：世界系米制三向量；origin 恒原点）。
 * 上视=XY 面（normal +Z，xDir +X）；前视=XZ 面（normal +Y，xDir +X）；
 * 右视=YZ 面（normal +X，xDir +Y）。非基准面 id（快速拾取的面/未选）→
 * undefined——op 省略 plane 键，契约缺省 XY@z=0（M3-b 语义；拾取面→平面
 * 解析需 resolveFaceRef+面框提取，归后续单裁）。
 */
export function sketchPlaneFromOption(optionId: string): SketchPlaneDto | undefined {
  const origin = { x: 0, y: 0, z: 0 };
  switch (optionId) {
    case 'top':
      return { origin, normal: { x: 0, y: 0, z: 1 }, xDir: { x: 1, y: 0, z: 0 } };
    case 'front':
      return { origin, normal: { x: 0, y: 1, z: 0 }, xDir: { x: 1, y: 0, z: 0 } };
    case 'right':
      return { origin, normal: { x: 1, y: 0, z: 0 }, xDir: { x: 0, y: 1, z: 0 } };
    default:
      return undefined;
  }
}

/** 确认载荷：草图对话框全量本地态回传（新建草图 RPC 接线口）。
 *  `planeDto`（v1.29）：选中项自带的世界平面（cPlane）；缺省时由宿主按 `plane` 映射三基准面。 */
export interface SketchDialogResult {
  plane: string;
  planeDto?: SketchPlaneDto;
  disableImprint: boolean;
  showConstraints: boolean;
  showExpressions: boolean;
  showErrors: boolean;
}

export interface SketchDialogProps {
  /** 草图名（标题=对话框可访问名，os-30「草图 N」；缺省「草图」）。 */
  sketchName?: string;
  /** 活动草图 id（壳期/契约外兜底的 enterSketch 寻址；M6-a T4 起 applyOp 在场时由 RPC 真 featureId 取代）。 */
  sketchId?: string;
  /**
   * 编辑既有草图（Onshape 双击树/创建后保持同一对话框）：✓ = 完成并退出草图，
   * 不再 insertSketch；平面为落库只读值（updateSketch 契约无 plane 键）。
   */
  editing?: boolean;
  /** 平面选项（缺省=缺省基准面 上视/前视/右视；选择主要来自视口/特征树）。 */
  planes?: readonly SketchPlaneOption[];
  /** 受控平面 id（三基准面或 cPlane 特征 id；画布视口拾取/对话框选择驱动）。 */
  planeId?: string | null;
  /** 平面变化出口（选择或清除）。 */
  onPlaneChange?: (plane: string | null) => void;
  /** op 提交面（M6-a T4：Session useFeatureSystem.applyOp 直通；缺省=纯回调壳期语义）。 */
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  /**
   * W-03（default-off）：v2 草图创建传输（Session useFeatureSystem.createSketchV2
   * 直通）。仅当 `VITE_SKETCH_V2_EDITOR=enforce` 且 `VITE_SKETCH_V2_MODE≠off`
   * 时消费；否则 legacy insertSketch 路径逐字不变。
   */
  createSketchV2?: (request: CreateSketchV2RequestV1) => Promise<CreateSketchV2ResultV1>;
  /**
   * D3（default-off）：v2 草图删除传输（Session useFeatureSystem.deleteSketchV2
   * 直通）。仅当本对话框经 `createSketchV2` 创建了 pending 草图、且 v2 UI gate
   * 开启时消费：✗/清除平面 → `deleteSketchV2`（create receipt 的 canonical
   * id + 设计 head pins + 每次新 idempotencyKey）；失败就地稳定错误、**不**
   * 回退 legacy `deleteSketch`。legacy 创建路径逐字不变。
   */
  deleteSketchV2?: (request: DeleteSketchV2RequestV1) => Promise<DeleteSketchV2ResultV1>;
  /**
   * 编辑面总门（B2 只读写门禁，M5-T3 单点合流的下游消费）：false 时 ✓ 禁用+
   * 只读提示，不发起 applyOp（不进租约获取等待环）。缺省 true（壳期/纯展示
   * 语义保持；生产宿主恒显式传参）。
   */
  canEdit?: boolean;
  /** ✓确认出口（enterSketch 之后调用）。 */
  onConfirm?: (result: SketchDialogResult) => void;
  /** ✗取消出口（exitSketch 之后调用）。 */
  onCancel?: () => void;
  /**
   * ADR-0018 S1g：受控「显示约束」开关（宿主 gate 草图 glyph/尺寸标注覆盖层）。
   * 缺省为内部态；提供该 prop 时以宿主值为准，变更经 onShowConstraintsChange 回传。
   */
  showConstraints?: boolean;
  onShowConstraintsChange?: (visible: boolean) => void;
  /**
   * ADR-0020 §2.6 D1：受控「显示表达式」开关（尺寸标签表达式原文投影）。
   * 缺省为内部态 true；提供该 prop 时以宿主值为准，变更经
   * onShowExpressionsChange 回传。
   */
  showExpressions?: boolean;
  onShowExpressionsChange?: (visible: boolean) => void;
}

/** 缺省基准面 id（datun plane 寻址；RPC 接线后由真实平面数据替换）。 */
const DEFAULT_PLANES: readonly SketchPlaneOption[] = [
  { id: 'top', label: 'placeholder:top' },
  { id: 'front', label: 'placeholder:front' },
  { id: 'right', label: 'placeholder:right' },
];

/**
 * W-03：create-v2 稳定码 → 本地化词条（zh/en 均有完整映射）。未知码回退
 * `internal`，但仍展示稳定 code，绝不吞错。
 */
const CREATE_V2_ERROR_KEYS: Readonly<Record<string, string>> = {
  'sketch/create-v2-disabled': 'partStudio.sketchDialog.createV2.errors.disabled',
  'sketch/invalid-request': 'partStudio.sketchDialog.createV2.errors.invalidRequest',
  'sketch/not-authorized': 'partStudio.sketchDialog.createV2.errors.notAuthorized',
  'sketch/lease-required': 'partStudio.sketchDialog.createV2.errors.leaseRequired',
  'sketch/format-unavailable': 'partStudio.sketchDialog.createV2.errors.formatUnavailable',
  'sketch/workspace-mismatch': 'partStudio.sketchDialog.createV2.errors.workspaceMismatch',
  'sketch/solver-unavailable': 'partStudio.sketchDialog.createV2.errors.solverUnavailable',
  'sketch/idempotency-conflict': 'partStudio.sketchDialog.createV2.errors.idempotencyConflict',
  'sketch/internal': 'partStudio.sketchDialog.createV2.errors.internal',
  'web-sketch-v2-create/invalid-plane': 'partStudio.sketchDialog.createV2.errors.invalidPlane',
  'web-sketch-v2-create/invalid-request': 'partStudio.sketchDialog.createV2.errors.invalidRequest',
  'web-sketch-v2-create/invalid-result': 'partStudio.sketchDialog.createV2.errors.invalidResult',
  'web-sketch-v2-create/transport-failed': 'partStudio.sketchDialog.createV2.errors.transportFailed',
};

/** Idempotency key for one create attempt (retries reuse it until plane changes). */
function newCreateIdempotencyKey(): string {
  const cryptoObject = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof cryptoObject?.randomUUID === 'function') return cryptoObject.randomUUID();
  return `w03-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * 草图对话框（os-30）。✓确认进草图模式（store.sketch 驱动 ribbon 变身/
 * 栅格约束覆盖层/树红显——见 Ribbon.tsx/PartStudioCanvas.tsx/FeatureTree.tsx）。
 */
export function SketchDialog({
  sketchName,
  sketchId,
  editing = false,
  planes,
  planeId,
  onPlaneChange,
  applyOp,
  createSketchV2,
  deleteSketchV2,
  canEdit = true,
  onConfirm,
  onCancel,
  showConstraints: showConstraintsProp,
  onShowConstraintsChange,
  showExpressions: showExpressionsProp,
  onShowExpressionsChange,
}: SketchDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const enterSketch = usePartStudioStore((s) => s.enterSketch);
  const exitSketch = usePartStudioStore((s) => s.exitSketch);

  // 平面选项：props 注入优先；缺省基准面 label 走词库（占位串在渲染前替换）。
  // 2026-11-13 用户复核（Onshape live）：草图平面字段**没有下拉选择**——平面上
  // 的选择只来自视口拾取（基准面/模型面）与特征树（基准面/cPlane）。
  const planeOptions: readonly SketchPlaneOption[] = React.useMemo(
    () =>
      planes ??
      DEFAULT_PLANES.map((plane) => ({
        id: plane.id,
        label: t(`partStudio.sketchDialog.planes.${plane.id}`),
      })),
    [planes, t],
  );

  const [internalPlane, setInternalPlane] = React.useState('');
  const plane = planeId !== undefined ? (planeId ?? '') : internalPlane;
  const setPlane = React.useCallback((next: string) => {
    setInternalPlane(next);
    onPlaneChange?.(next || null);
  }, [onPlaneChange]);
  const [disableImprint, setDisableImprint] = React.useState(false);
  // Onshape live（2026-11-12 截图）：显示约束/显示表达式/显示错误默认勾选，
  // 仅「禁用压印」默认不勾。
  const [showConstraintsInternal, setShowConstraintsInternal] = React.useState(true);
  // ADR-0018 S1g：宿主受控（覆盖层 gate）优先；缺省回落内部态（纯展示/壳期）。
  const showConstraints = showConstraintsProp ?? showConstraintsInternal;
  // ADR-0020 §2.6 D1：宿主受控（标签表达式投影）优先；缺省内部态 true。
  const [showExpressionsInternal, setShowExpressionsInternal] = React.useState(true);
  const showExpressions = showExpressionsProp ?? showExpressionsInternal;
  const [showErrors, setShowErrors] = React.useState(true);
  const [helpOpen, setHelpOpen] = React.useState(false);
  // 提交态（M6-a T4）：提交中禁重入；错误就地 Alert（对话框不关——FeatureDialog 同款）。
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>(undefined);
  // W-03：创建路径 gate（editor=enforce 且 v2 mode≠off）。非 gate 时下方 legacy
  // insertSketch 行为逐字不变；gate 时只走 createSketchV2，不回退 legacy。
  const createGate = React.useMemo(() => resolveSketchV2CreateGate(), []);
  const useV2Create = !editing && createGate.enabled;
  // 幂等键：一次创建尝试内保持不变（传输失败重试复用）；平面变化/成功后重置。
  const createIdempotencyKeyRef = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    createIdempotencyKeyRef.current = undefined;
  }, [plane]);
  const localizedCreateIssue = React.useCallback((issue: SketchV2CreateIssue): string => {
    const key = CREATE_V2_ERROR_KEYS[issue.code] ?? 'partStudio.sketchDialog.createV2.errors.internal';
    const suffix = issue.path.length > 0 ? ` @ ${issue.path}` : '';
    return `${t(key)} (${issue.code}${suffix})`;
  }, [t]);
  const localizedDeleteIssue = React.useCallback(
    (issue: SketchV2DeleteIssue): string => formatSketchV2DeleteIssue(t, issue),
    [t],
  );
  // 2026-11-13（Onshape live f4）：本对话框**新建**的草图先处于 pending（树行已建、
  // 尚未由第二次 ✓ 提交）；此时 ✗/Esc = 取消创建 → 经标准 deleteSketch 删除整张
  // 草图（可撤销）。编辑既有草图的 ✗ 不得删除。
  const [newlyCreated, setNewlyCreated] = React.useState(false);
  const createdSketchIdRef = React.useRef<string | undefined>(undefined);
  // D3：v2 create receipt（canonical id + 设计 head pins）。只在该 pending 行
  // 尚未由第二次 ✓ 提交前有效；取消/清除平面必须经 `deleteSketchV2` 删除它。
  // `sketchRevision`/`designHash` 是创建后的设计 head（create receipt 的
  // `baseRevision` 恒为 0，不能用作删除 pin）。
  const createdSketchV2Ref = React.useRef<{
    readonly sketchElementId: string;
    readonly sketchId: string;
    readonly sketchRevision: number;
    readonly designHash: string;
  } | undefined>(undefined);
  /**
   * D3：删除本对话框经 v2 创建的 pending 草图（✗ / 清除平面共用）。
   * - 每次调用生成新 idempotencyKey（D-5：新命令=新 key；失败不缓存、不复用）；
   * - 请求/响应都经 shared 严格 parser；失败就地稳定错误，**不**回退 legacy；
   * - 成功才清理 receipt 并返回 true（调用方负责 exitSketch/onCancel/清平面）。
   */
  const deletePendingCreatedSketchV2 = React.useCallback(async (): Promise<boolean> => {
    const receipt = createdSketchV2Ref.current;
    if (receipt === undefined) return false;
    if (!canEdit) {
      setError(localizedDeleteIssue({
        code: 'web-sketch-v2-delete/readonly',
        path: `sketch:${receipt.sketchElementId}`,
        message: 'read-only; the pending v2 sketch was not deleted',
      }));
      return false;
    }
    if (deleteSketchV2 === undefined) {
      setError(localizedDeleteIssue({
        code: 'web-sketch-v2-delete/connection-unavailable',
        path: `sketch:${receipt.sketchElementId}`,
        message: 'v2 delete transport is not wired; the pending sketch was not deleted',
      }));
      return false;
    }
    const built = buildDeleteSketchV2Request({
      sketchId: receipt.sketchId,
      sketchElementId: receipt.sketchElementId,
      // 删除 pin = 当前设计 head（create receipt 的 sketchRevision/designHash）；
      // create 的 baseRevision 恒为 0，不是删除 pin。
      baseRevision: receipt.sketchRevision,
      baseDesignHash: receipt.designHash,
      idempotencyKey: newSketchV2DeleteIdempotencyKey(),
    });
    if (built.ok === false) {
      setError(localizedDeleteIssue(built.issue));
      return false;
    }
    let raw: unknown;
    try {
      raw = await deleteSketchV2(built.request);
    } catch (err) {
      if (!aliveRef.current) return false;
      setError(localizedDeleteIssue({
        code: 'web-sketch-v2-delete/transport-failed',
        path: 'deleteSketchV2',
        message: err instanceof Error ? err.message : String(err),
      }));
      return false;
    }
    if (!aliveRef.current) return false;
    const parsed = parseDeleteSketchV2Result(raw);
    if (parsed.ok === false) {
      setError(localizedDeleteIssue(parsed.issue));
      return false;
    }
    if (parsed.result.ok === false) {
      setError(localizedDeleteIssue(deleteSketchV2FailureIssue(parsed.result)));
      return false;
    }
    createdSketchV2Ref.current = undefined;
    createdSketchIdRef.current = undefined;
    setNewlyCreated(false);
    return true;
  }, [canEdit, deleteSketchV2, localizedDeleteIssue]);
  // 卸载守卫（FeatureDialog 同款）：pending 期间宿主关闭（✗）后的迟到回包不得再 setState。
  // StrictMode 正确形态（T8 真栈冒烟修正，原 `useEffect(() => () => {...})` 只挂
  // cleanup 不重置——React 18 dev 双挂载（mount→cleanup→mount，ref 持久）后恒
  // false，提交回包永远在 `if (!aliveRef.current) return` 早退：aria-busy 永挂、
  // enterSketch 永不执行（jsdom 单测无双挂载故绿，dev 真栈必挂——M6-a T8 实录）。
  const aliveRef = React.useRef(true);
  React.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const selectedOption = planeOptions.find((option) => option.id === plane);
  /** v1.29：选中项自带 plane（cPlane）优先；三基准面回退旧映射。 */
  const resolvedPlane = React.useCallback(
    (): SketchPlaneDto | undefined => selectedOption?.plane ?? sketchPlaneFromOption(plane),
    [selectedOption, plane],
  );

  const buildResult = React.useCallback((): SketchDialogResult => ({
    plane,
    // 仅自定义平面（cPlane）把快照带进确认载荷；三基准面维持旧载荷形状（宿主回退映射）。
    ...(selectedOption?.plane !== undefined ? { planeDto: selectedOption.plane } : {}),
    disableImprint,
    showConstraints,
    showExpressions,
    showErrors,
  }), [plane, selectedOption, disableImprint, showConstraints, showExpressions, showErrors]);

  /**
   * 确认出口（M6-a T4）：applyOp 在场 → insertSketch 直提交（空草图先建壳；
   * 平面映射随 op 下发）——成功 → enterSketch(真 sketchId)+onConfirm；失败 →
   * 就地 Alert，不进草图模式、不关框。applyOp 未接线（壳期/纯展示）回退 M3
   * 纯回调语义（enterSketch 占位寻址，同 FeatureDialog 未接线回退）。
   */
  const handleConfirm = React.useCallback(() => {
    // 编辑既有草图时平面只读且 updateSketch 不携带 plane——偏移/自定义平面
    // 无法映射到三基准面时 plane 为空，但不得因此阻断「完成草图」。
    if (submitting || !canEdit || (plane === '' && !editing)) return; // 禁重入 + 只读门禁 + 新建未选平面
    if (editing) {
      // Onshape：编辑态 ✓ = 完成草图（几何修改已逐 op 提交）。本对话框新建的
      // pending 草图自此提交，之后的 ✗ 不再删除它。
      createdSketchIdRef.current = undefined;
      createdSketchV2Ref.current = undefined;
      setNewlyCreated(false);
      onConfirm?.(buildResult());
      return;
    }
    if (useV2Create) {
      // W-03 default-off：一次 createSketchV2 = 服务端单一 EditTxn（元素 + 空
      // v2 design）。失败就地 Alert、不关框；v1 legacy insertSketch 不参与。
      if (createSketchV2 === undefined) {
        setError(t('partStudio.sketchDialog.createV2.errors.unavailable'));
        return;
      }
      const planeDtoForCreate = resolvedPlane();
      if (planeDtoForCreate === undefined) {
        setError(t('partStudio.sketchDialog.createV2.errors.invalidPlane'));
        return;
      }
      const idempotencyKey = createIdempotencyKeyRef.current ?? newCreateIdempotencyKey();
      createIdempotencyKeyRef.current = idempotencyKey;
      const built = buildCreateSketchV2Request({
        plane: planeDtoForCreate,
        ...(sketchName === undefined ? {} : { name: sketchName }),
        idempotencyKey,
      });
      if (built.ok === false) {
        setError(localizedCreateIssue(built.issue));
        return;
      }
      setError(undefined);
      setSubmitting(true);
      void (async () => {
        let raw: unknown;
        try {
          raw = await createSketchV2(built.request);
        } catch (err) {
          if (!aliveRef.current) return;
          setSubmitting(false);
          setError(localizedCreateIssue({
            code: 'web-sketch-v2-create/transport-failed',
            path: 'createSketchV2',
            message: err instanceof Error ? err.message : String(err),
          }));
          return;
        }
        if (!aliveRef.current) return;
        setSubmitting(false);
        const parsed = parseCreateSketchV2Result(raw);
        if (parsed.ok === false) {
          setError(localizedCreateIssue(parsed.issue));
          return;
        }
        const result = parsed.result;
        if (result.ok) {
          createdSketchIdRef.current = result.sketchElementId;
          // D3：保存完整 create receipt——✗/清除平面必须用 canonical id 与
          // 创建后的设计 head pins 走 `deleteSketchV2`（legacy deleteSketch 不
          // 是 v2 生命周期）。
          createdSketchV2Ref.current = {
            sketchElementId: result.sketchElementId,
            sketchId: result.sketchId,
            sketchRevision: result.sketchRevision,
            designHash: result.designHash,
          };
          setNewlyCreated(true);
          createIdempotencyKeyRef.current = undefined;
          enterSketch(result.sketchElementId);
          onConfirm?.(buildResult());
        } else {
          setError(localizedCreateIssue({
            code: result.code,
            path: result.path ?? 'result',
            message: result.error,
          }));
        }
      })();
      return;
    }
    if (!applyOp) {
      // 2026-11-13 Onshape live：进入草图不改相机（用户可随时用「正视草图平面」）。
      enterSketch(sketchId ?? 'sketch-active');
      onConfirm?.(buildResult());
      return;
    }
    setError(undefined);
    setSubmitting(true);
    // 平面映射（M6-a T4；v1.29 cPlane）：选中项自带世界平面优先；三基准面回退旧映射；
    // 非基准面（拾取面/未选）→ 省略 plane 键，契约缺省 XY@z=0。
    const planeDto = resolvedPlane();
    const op: FeatureOp = planeDto
      ? { kind: 'insertSketch', entities: [], constraints: [], plane: planeDto }
      : { kind: 'insertSketch', entities: [], constraints: [] };
    void (async () => {
      let result: FeatureOpResult;
      try {
        result = await applyOp(op);
      } catch (err) {
        // rpc-over-ipc 异常（连接断开等）——与拒收同面呈现，不静默（FeatureDialog 同款）。
        result = { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
      if (!aliveRef.current) return;
      setSubmitting(false);
      if (result.ok) {
        // 真 sketchId 入 store（废 'sketch-active' 占位串）；featureId 缺省=
        // 契约外兜底（insertSketch 后端恒返回 featureId），回退壳期寻址。
        const createdId = result.featureId ?? (sketchId !== undefined ? sketchId : 'sketch-active');
        createdSketchIdRef.current = createdId;
        setNewlyCreated(true);
        enterSketch(createdId);
        onConfirm?.(buildResult());
      } else {
        setError(result.error);
      }
    })();
  }, [
    submitting, canEdit, editing, applyOp, enterSketch, sketchId, onConfirm, buildResult,
    plane, resolvedPlane, useV2Create, createSketchV2, sketchName, localizedCreateIssue, t,
  ]);

  // 2026-11-13（用户反馈）：新建草图时**选平面即进入编辑**（Onshape 流程）——
  // 视口/特征树拾取平面（外部 planeId 变化）直接创建并进入草图编辑；本对话框
  // 无下拉选择（Onshape live），因此任何平面变化都是拾取来源。
  // 初始即带平面（如先选模型面再点草图）= 已确认过的选择，不自动再创建。
  const confirmRef = React.useRef(handleConfirm);
  confirmRef.current = handleConfirm;
  const lastAutoPlaneRef = React.useRef(plane);
  React.useEffect(() => {
    const previous = lastAutoPlaneRef.current;
    lastAutoPlaneRef.current = plane;
    if (previous === plane) return;
    if (editing || submitting || !canEdit || plane === '') return;
    confirmRef.current();
  }, [plane, editing, submitting, canEdit]);

  /**
   * ✗/Esc（Onshape live f4）：新建的本草图 = pending 特征，取消创建必须把树行
   * 一并删除（标准 `deleteSketch` FeatureOp → 事务可撤销）；已有草图的编辑取消
   * 只退出、不删几何。删除失败就地 Alert 不关框（不静默留下孤儿草图）。
   */
  const handleCancel = React.useCallback(() => {
    if (submitting) return;
    // D3（default-off）：本对话框经 createSketchV2 创建的 pending 草图必须走
    // `deleteSketchV2`（gate off 构建不会进入此分支）。失败就地稳定错误、
    // 保持对话框与草图，不静默退出、不回退 legacy。
    if (createdSketchV2Ref.current !== undefined) {
      setError(undefined);
      setSubmitting(true);
      void (async () => {
        const deleted = await deletePendingCreatedSketchV2();
        if (!aliveRef.current) return;
        setSubmitting(false);
        if (deleted) {
          exitSketch();
          onCancel?.();
        }
      })();
      return;
    }
    const createdId = createdSketchIdRef.current;
    if (createdId !== undefined && applyOp && canEdit) {
      setError(undefined);
      setSubmitting(true);
      void (async () => {
        let result: FeatureOpResult;
        try {
          result = await applyOp({ kind: 'deleteSketch', sketchId: createdId });
        } catch (err) {
          result = { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
        if (!aliveRef.current) return;
        setSubmitting(false);
        if (result.ok) {
          createdSketchIdRef.current = undefined;
          setNewlyCreated(false);
          exitSketch();
          onCancel?.();
        } else {
          setError(result.error);
        }
      })();
      return;
    }
    exitSketch();
    onCancel?.();
  }, [submitting, deletePendingCreatedSketchV2, applyOp, canEdit, exitSketch, onCancel]);

  /**
   * 平面字段 ×（2026-11-13 用户复核）：**只清除平面、对话框保持打开**（不得
   * 退出对话框）。若本对话框已自动创建 pending 草图，先经标准 `deleteSketch`
   * 删除该草壳并退出草图模式，再把字段清空等待重新选面——避免「字段已清空
   * 但草图/草图模式仍在」的假状态。编辑既有草图时 × 禁用（updateSketch 无
   * plane 键）。
   */
  const handleClearPlane = React.useCallback(() => {
    if (submitting)
      return;
    // D3：v2 pending 草图的 × 分支与 ✗ 同一删除语义；成功后清平面并保持
    // 对话框打开（失败保持草图/平面/对话框，显示稳定错误）。
    if (createdSketchV2Ref.current !== undefined) {
      setError(undefined);
      setSubmitting(true);
      void (async () => {
        const deleted = await deletePendingCreatedSketchV2();
        if (!aliveRef.current)
          return;
        setSubmitting(false);
        if (deleted) {
          exitSketch();
          setPlane('');
        }
      })();
      return;
    }
    const createdId = createdSketchIdRef.current;
    if (createdId === undefined || !applyOp || !canEdit) {
      setPlane('');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    void (async () => {
      let result: FeatureOpResult;
      try {
        result = await applyOp({ kind: 'deleteSketch', sketchId: createdId });
      } catch (err) {
        result = { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
      if (!aliveRef.current)
        return;
      setSubmitting(false);
      if (result.ok) {
        createdSketchIdRef.current = undefined;
        setNewlyCreated(false);
        exitSketch();
        setPlane('');
      } else {
        setError(result.error);
      }
    })();
  }, [submitting, deletePendingCreatedSketchV2, applyOp, canEdit, exitSketch, setPlane]);

  // ADR-0017 Stage D：Onshape Escape = 取消草图工具（红 X 同义）。非模态面板，
  // 焦点可在画布上——监听 window；提交中不取消（等待落位，防半提交）。
  const cancelRef = React.useRef(handleCancel);
  cancelRef.current = handleCancel;
  React.useEffect(() => {
    if (submitting) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      // 已被工具栏飞菜单等更内层消费的 Esc 不得再退出草图（Onshape：Esc 只关
      // 菜单；RibbonDropdown 的 document 处理器先 preventDefault）。
      if (event.defaultPrevented) return;
      // Onshape：草图工具激活时 Esc 先结束工具（工具自身处理），不得顺带退出草图。
      // 工具主动退出后 activeTool 会切回选择工具，下一次 Esc 才退出草图。
      const activeTool = (IModelApp.toolAdmin as unknown as { activeTool?: { toolId?: string } } | undefined)?.activeTool;
      const toolId = activeTool?.toolId;
      if (typeof toolId === 'string' && toolId.startsWith('Sketch.')) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      cancelRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitting]);

  // Onshape live f4/f5：新建 pending（含已选平面）/编辑既有草图的会话标识。
  // 新建会话的 ✗ = 取消创建（删除树行）；编辑既有草图的 ✗ 只退出。
  const isNewSketchSession = !editing || newlyCreated;
  // 编辑既有草图（非本框新建）底栏出现「成品」；pending 新草图不出现（f4）。
  const showFinish = editing && !newlyCreated;
  // f4 创建态标题为泛称「草图」，选平面后升级为「草图 N」；f5 编辑态=草图名。
  const dialogTitle = !editing && plane === '' && !newlyCreated
    ? t('partStudio.sketchDialog.defaultTitle')
    : (sketchName ?? t('partStudio.sketchDialog.defaultTitle'));
  const planeText = selectedOption
    ? `${selectedOption.label}${
      selectedOption.id === 'top' || selectedOption.id === 'front' || selectedOption.id === 'right'
        ? t('partStudio.sketchDialog.planeNameSuffix')
        : ''
    }`
    : (editing ? t('partStudio.sketchDialog.customPlane') : '');

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={sketchName ?? t('partStudio.sketchDialog.defaultTitle')}
      aria-busy={submitting || undefined}
      className="part-studio-sketch-dialog"
      data-testid="part-studio-sketch-dialog"
    >
      {/* 顶置标题行：草图名 + ✓/✗（Onshape sprite 图标；✗ 透明底红 X）。 */}
      <header className="part-studio-sketch-dialog__header">
        <h2
          className={
            error !== undefined || plane === ''
              ? 'part-studio-sketch-dialog__title part-studio-sketch-dialog__title--error'
              : 'part-studio-sketch-dialog__title'
          }
        >
          {dialogTitle}
        </h2>
        <div className="part-studio-sketch-dialog__header-actions">
          <button
            type="button"
            aria-label={t('partStudio.sketchDialog.confirm')}
            className="part-studio-sketch-dialog__confirm"
            disabled={submitting || !canEdit || (plane === '' && !editing)}
            onClick={handleConfirm}
          >
            <OnshapeIcon name="ok-button" size={20} />
          </button>
          <button
            type="button"
            aria-label={t('partStudio.sketchDialog.cancel')}
            className="part-studio-sketch-dialog__cancel"
            disabled={submitting}
            onClick={handleCancel}
          >
            <OnshapeIcon name="cancel-button" size={20} />
          </button>
        </div>
      </header>

      {helpOpen && (
        <p role="note" className="part-studio-sketch-dialog__help-text">
          {t('partStudio.sketchDialog.helpText')}
        </p>
      )}

      <div className="part-studio-sketch-dialog__body">
        {/* 提交错误就地 Alert（M6-a T4；FeatureDialog 同款——失败不关框可改参重试）。 */}
        {error && (
          <p
            role="alert"
            className="part-studio-sketch-dialog__alert"
            data-testid="part-studio-sketch-dialog-error"
          >
            {error}
          </p>
        )}

        {/* 只读权限提示（B2 只读写门禁）：✓ 已禁用时的诚实呈现。 */}
        {!canEdit && (
          <p
            role="note"
            className="part-studio-sketch-dialog__hint"
            data-testid="part-studio-sketch-dialog-readonly-hint"
          >
            {t('partStudio.sketchDialog.readonlyHint')}
          </p>
        )}

        {/* 草图平面字段（Onshape live f4/f5：**堆叠**布局——12px「草图平面」标签
            + 13.33px 值/×；空态浅蓝高亮引导选面，已选=白底灰边）。字段**没有
            下拉选择**；平面来源只有视口拾取（基准面/模型面）与特征树（基准面/
            cPlane）。× = 清除平面并保持对话框打开（见 handleClearPlane）。 */}
        <div className="part-studio-sketch-dialog__plane-row">
          <div
            className="part-studio-sketch-dialog__plane-field"
            data-state={plane === '' ? 'empty' : 'selected'}
            data-testid="sketch-plane-field"
          >
            <div
              className="part-studio-sketch-dialog__plane-value"
              data-testid="sketch-plane-field-button"
            >
              <span className="part-studio-sketch-dialog__plane-field-label">
                {t('partStudio.sketchDialog.planeLabel')}
              </span>
              {(plane !== '' || editing) && (
                <span className="part-studio-sketch-dialog__plane-chip" data-testid="sketch-plane-chip">
                  {planeText}
                </span>
              )}
            </div>
            {(plane !== '' || editing) && (
              <button
                type="button"
                className="part-studio-sketch-dialog__plane-clear"
                aria-label={t('partStudio.sketchDialog.clearPlane')}
                title={t('partStudio.sketchDialog.clearPlane')}
                disabled={!isNewSketchSession || submitting}
                onClick={handleClearPlane}
              >
                ×
              </button>
            )}
          </div>
          {/* Onshape live f4/f5：历史时钟在字段右侧、字段框之外（创建/编辑均显示；
              装饰——无真实历史面板）。 */}
          <span className="part-studio-sketch-dialog__plane-clock" aria-hidden="true">
            <SvgClock />
          </span>
        </div>

        {/* 四开关勾选组（os-30：默认仅「显示错误」勾选）。 */}
        <div
          role="group"
          aria-label={t('partStudio.sketchDialog.optionsGroup')}
          className="part-studio-sketch-dialog__toggles"
        >
          <label className="part-studio-sketch-dialog__toggle">
            <input
              type="checkbox"
              checked={disableImprint}
              onChange={(event) => setDisableImprint(event.target.checked)}
            />
            <span>{t('partStudio.sketchDialog.toggles.disableImprint')}</span>
          </label>
          <label className="part-studio-sketch-dialog__toggle">
            <input
              type="checkbox"
              checked={showConstraints}
              onChange={(event) => {
                setShowConstraintsInternal(event.target.checked);
                onShowConstraintsChange?.(event.target.checked);
              }}
            />
            <span>{t('partStudio.sketchDialog.toggles.showConstraints')}</span>
          </label>
          <label className="part-studio-sketch-dialog__toggle">
            <input
              type="checkbox"
              checked={showExpressions}
              onChange={(event) => {
                setShowExpressionsInternal(event.target.checked);
                onShowExpressionsChange?.(event.target.checked);
              }}
            />
            <span>{t('partStudio.sketchDialog.toggles.showExpressions')}</span>
          </label>
          <label className="part-studio-sketch-dialog__toggle">
            <input
              type="checkbox"
              checked={showErrors}
              onChange={(event) => setShowErrors(event.target.checked)}
            />
            <span>{t('partStudio.sketchDialog.toggles.showErrors')}</span>
          </label>
        </div>
      </div>
      {/* Onshape live f4/f5 底栏（右对齐）：草图分析工具图标 +「成品」（编辑既有
          草图）+ ?。分析工具尚未实现 → 禁用并诚实提示（不伪造打开动作）。 */}
      <footer className="part-studio-sketch-dialog__footer">
        <button
          type="button"
          aria-label={t('partStudio.sketchDialog.analysisTools')}
          title={t('partStudio.sketchDialog.analysisToolsUnavailable')}
          className="part-studio-sketch-dialog__analysis"
          data-testid="sketch-analysis-tools"
          disabled
        >
          <OnshapeIcon name="sketch-analysis-tools" size={18} />
        </button>
        {showFinish && (
          <button
            type="button"
            className="part-studio-sketch-dialog__finish"
            data-testid="sketch-finish"
            onClick={handleConfirm}
          >
            {t('partStudio.sketchDialog.finishSketch')}
          </button>
        )}
        <button
          type="button"
          aria-label={t('partStudio.sketchDialog.help')}
          aria-expanded={helpOpen}
          className="part-studio-sketch-dialog__help"
          onClick={() => setHelpOpen((prev) => !prev)}
        >
          <OnshapeIcon name="help-button" size={18} />
        </button>
      </footer>
    </div>
  );
}

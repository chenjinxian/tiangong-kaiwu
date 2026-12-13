/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 草图线性阵列 gizmo（AIRR 2026-11-12，Onshape canvas manipulator 对拍）：
 * - 橙色种子由 SketchEntityPicker 高亮；本层画蓝色预览实例与方向/间距/计数手柄。
 * - 拖方向手柄旋转（Shift 吸附 15°）；拖间距手柄改间距；拖计数手柄改实例数。
 * - 点数值手柄内联输入；Enter 提交一次 updateSketch（可撤销），Esc 取消。
 * - 草图对话框 ✓/右键「确认 草图」经 sketch-pattern-session 先提交未完成阵列。
 *
 * 近似登记：shared 无“阵列关系”约束 kind，实例是独立几何副本（改动不联动）。
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ScreenViewport } from '@itwin/core-frontend';
import { IModelApp, NotifyMessageDetails, OutputMessagePriority } from '@itwin/core-frontend';
import { Point3d } from '@itwin/core-geometry';
import type {
  SketchConstraintDto,
  SketchDesignV2Read,
  SketchDto,
  SketchEditRelationV1,
  SketchEntityDto,
} from '@luban-cad/shared';
import { sketchEntitiesToWorldPolylines } from '../internal/sketch-curves.js';
import type { SketchEntitySelection } from '../internal/sketch-entity-picker.js';
import {
  buildSketchCircularPattern,
  buildSketchLinearPattern,
  buildSketchTransform,
  SKETCH_PATTERN_MAX_COUNT,
  SKETCH_PATTERN_MAX_TOTAL,
  SKETCH_PATTERN_MIN_COUNT,
  type SketchLinearPatternResult,
} from '../internal/sketch-pattern.js';
import { registerSketchPatternCommit } from '../internal/sketch-pattern-session.js';
import { screenToSketchLocal } from '../internal/sketch-screen.js';
import { buildSketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import { sketchV2EditToolIssueToast } from '../internal/sketch-v2-edit-tools.js';
import { getSketchSystem } from '../hooks/useSketchSystem.js';
import { intersectViewRayWithPlane } from '../tools/sketch/sketch-pick.js';
import {
  sketchPlaneFrameFrom,
  type SketchPlaneFrame,
} from '../tools/sketch/sketch-plane.js';
import {
  readSketchV2ToolRuntime,
  revalidateSketchV2ToolPin,
  type SketchV2ToolPin,
} from '../tools/sketch/sketch-v2-edit-tool-support.js';
import { resolveSketchV2RelationsMode } from '../tools/sketch/sketch-relations-v2-mode.js';
import {
  commitSketchV2PatternRelation,
  commitSketchV2PatternRelationUpdate,
  planSketchV2PatternRelation,
  planSketchV2PatternRelationUpdate,
  resolveSketchV2PatternGizmoAction,
  sketchPatternRelationIdFromOutcome,
  sketchV2PatternEditInitialState,
  sketchV2PatternInputFromGizmo,
  type SketchPatternEditFlags,
  type SketchPatternRelationCreateInput,
  type SketchPatternRelationPlanResult,
  type SketchPatternRelationUpdatePlanResult,
  type SketchV2PatternGizmoState,
} from '../tools/sketch/sketch-pattern-relation-v2-logic.js';
import {
  commitSketchTransformV2,
  planSketchTransformV2,
  resolveSketchTransformV2Entry,
  sketchTransformV2FailureToast,
  sketchTransformV2IssueToast,
  type SketchTransformV2PlanResult,
} from '../tools/sketch/sketch-transform-v2-logic.js';
import './SketchPlanePicker.css';

export interface SketchPatternApplyResult {
  ok: boolean;
  error?: string;
}

export interface SketchPatternGizmoProps {
  viewport?: ScreenViewport | null;
  /**
   * v1 活动草图；v2 enforce 面为 undefined（v2 分支只用 v2 design/frame）。
   * 缺省时只有 relations enforce + v2 运行时才可能渲染。
   */
  sketch?: SketchDto;
  /** 阵列/变换类型（Onshape 变换组：线性/环形/变换平移首切片）。 */
  kind: 'linear' | 'circular' | 'transform';
  selected: readonly SketchEntitySelection[];
  /**
   * v2 canonical 曲线 seed ids（唯一选择权威 `store.canvas.selection` 的只读
   * 投影；v1 面忽略）。本切片不做第二选择状态。
   */
  v2SeedEntityIds?: readonly string[];
  /** 宿主一次 updateSketch 提交；失败返回错误文案。 */
  onApply: (
    entities: SketchEntityDto[],
    constraints: SketchConstraintDto[],
    instanceCurveIds: readonly number[][],
  ) => Promise<SketchPatternApplyResult>;
  /** 退出阵列模式（提交成功后由本组件调用）。 */
  onCancel: () => void;
  onError: (message: string) => void;
  /**
   * P1-A 关系管理（default off）：会话由「Edit pattern」入口启动（store
   * `startSketchPattern(kind, { relationId })`）时置 true；此时 gizmo 进入
   * 编辑模式，绝不回退创建/v1。
   */
  editRelationRequested?: boolean;
  /** 编辑会话目标（宿主从当前 v2 设计账本解析；缺失/kind 不符稳定拒绝）。 */
  editRelation?: SketchEditRelationV1;
  /** 编辑提交成功（宿主清空选择；设计读面已由 applyV2Edit 刷新）。 */
  onRelationUpdated?: () => void;
}

/** v1：既有独立副本 gizmo 逐字不变；v2：shared relation 计划/提交。 */
type SketchPatternGizmoMode =
  | { readonly kind: 'v1' }
  | {
      readonly kind: 'v2';
      readonly design: SketchDesignV2Read;
      readonly frame: SketchPlaneFrame;
      readonly pin: SketchV2ToolPin;
      /** 编辑既有 Pattern relation（同一 gizmo；缺省=创建新关系）。 */
      readonly editRelation?: SketchEditRelationV1;
    };

interface SketchPatternGizmoBodyProps extends SketchPatternGizmoProps {
  readonly mode: SketchPatternGizmoMode;
}

/** 稳定引用：v1 路径的 memo 依赖不随父组件重渲染抖动。 */
const V1_GIZMO_MODE: SketchPatternGizmoMode = Object.freeze({ kind: 'v1' });

/**
 * 唯一入口（ribbon `sketchLinearPattern`/`sketchCircularPattern`/`sketchTransform`
 * → 同一 gizmo 会话）：relations 开关 off → 既有 v1 组件逐字不变；enforce →
 * 按既有 v2 工具运行时分派（blocked → 零写 + 稳定 toast + 取消会话；v2 →
 * linear/circular relation 分支，transform → translation-only 分支，写仍走
 * 同一 `commitSketchV2EditPlan` 批次）。不注册第二工具/工具 id/预览管线。
 */
export function SketchPatternGizmo(props: SketchPatternGizmoProps): React.JSX.Element | null {
  const relations = React.useMemo(() => resolveSketchV2RelationsMode(), []);
  if (relations.mode !== 'enforce') {
    return props.sketch === undefined
      ? null
      : <SketchPatternGizmoBody {...props} sketch={props.sketch} mode={V1_GIZMO_MODE} />;
  }
  return <SketchPatternGizmoEnforced {...props} />;
}

function SketchPatternGizmoEnforced(
  props: SketchPatternGizmoProps,
): React.JSX.Element | null {
  const { t } = useTranslation();
  // 运行时在模态开始时读取一次并 pin（与 Mirror 工具同口径）；写入前由
  // `revalidateSketchV2ToolPin` 复验。
  const runtime = React.useMemo(() => readSketchV2ToolRuntime(), []);
  const action = resolveSketchV2PatternGizmoAction({
    relationsMode: 'enforce',
    runtimeMode: runtime.mode,
    kind: props.kind,
    hasV1Sketch: props.sketch !== undefined,
  });
  const exit = action.startsWith('exit-');
  const editRequested = props.editRelationRequested === true;
  const editRelation = props.editRelation;
  const expectedRelationKind = props.kind === 'linear'
    ? 'linearPattern'
    : props.kind === 'circular'
      ? 'circularPattern'
      : undefined;
  // 编辑会话目标：必须是可写 v2 面 + 同一会话 kind 的持久 relation；否则
  // 稳定拒绝（绝不以创建/v1 路径继续）。
  const editTargetReady = editRequested
    && editRelation !== undefined
    && expectedRelationKind !== undefined
    && editRelation.kind === expectedRelationKind;
  const editTargetMissing = editRequested && action === 'v2' && !editTargetReady;
  const editUnavailable = editRequested && action !== 'v2' && action !== 'exit-blocked';
  const v2SeedEntityIds = props.v2SeedEntityIds ?? [];
  // S4b Stage-1：Transform 会话期间 v2 实体拾取层不挂载；action 已确定为 v2
  // 后用**设计读面 + 选择准入助手**复验 seed（无 delta），无/非法选择以
  // stable toast + cancel 零写退出，避免非交互拾取死路。不新增选择状态；
  // legacy/blocked 分支不经过本守卫（由既有 exit 动作处理）。
  const transformEntry = React.useMemo(() => {
    if (action !== 'v2' || props.kind !== 'transform' || runtime.mode !== 'v2')
      return undefined;
    return resolveSketchTransformV2Entry(runtime.design, v2SeedEntityIds);
  }, [action, props.kind, runtime, v2SeedEntityIds]);
  const { onCancel, onError } = props;
  React.useEffect(() => {
    if (transformEntry !== undefined && !transformEntry.ok) {
      onError(sketchTransformV2IssueToast(transformEntry.issue));
      onCancel();
      return;
    }
    if (editTargetMissing || editUnavailable) {
      onError(t('partStudio.sketch.editV2.failed', {
        code: 'web-sketch-v2-relations/relation-not-found',
        path: 'editRelations',
        message: 'the requested pattern relation is not available in the editable v2 design; nothing was written',
      }));
      onCancel();
      return;
    }
    if (!exit) return;
    if (action === 'exit-blocked' && runtime.mode === 'blocked') {
      onError(sketchV2EditToolIssueToast(runtime.issue));
    } else {
      onError(t('partStudio.sketch.editV2.unavailable', {
        code: 'web-sketch-v2-edit/design-not-active',
        path: 'sketch.activeSketchId',
        message: 'no editable v2 sketch write target for the pattern relation',
      }));
    }
    onCancel();
  }, [action, editTargetMissing, editUnavailable, exit, runtime, onCancel, onError, t, transformEntry]);

  if (transformEntry !== undefined && !transformEntry.ok) return null;
  if (editTargetMissing || editUnavailable) return null;
  if (action === 'v1' && props.sketch !== undefined) {
    return <SketchPatternGizmoBody {...props} sketch={props.sketch} mode={V1_GIZMO_MODE} />;
  }
  if (action === 'v2' && runtime.mode === 'v2') {
    return (
      <SketchPatternGizmoBody
        {...props}
        mode={{
          kind: 'v2',
          design: runtime.design,
          frame: runtime.frame,
          pin: {
            activeSketchId: runtime.activeSketchId,
            designSketchId: runtime.designSketchId,
            frame: runtime.frame,
          },
          ...(editTargetReady && editRelation !== undefined ? { editRelation } : {}),
        }}
      />
    );
  }
  return null;
}

const DEFAULT_SPACING_MM = 10;
const DEFAULT_COUNT = 3;
const DIRECTION_HANDLE_PX = 70;
const MIN_HANDLE_SPACING_PX = 30;
const CLICK_SLOP_PX = 3;
const PREVIEW_STROKE = '#4a90e2';
const PREVIEW_FILL = 'rgba(74, 144, 226, 0.12)';

type DragKind = 'direction' | 'spacing' | 'count' | 'center' | 'move' | 'rotate' | 'scale'
  | 'directionSecond' | 'spacingSecond' | 'countSecond' | 'angle';
type EditKind = 'spacing' | 'count' | 'spacingSecond' | 'countSecond' | 'angle';

interface DragState {
  kind: DragKind;
  pointerId: number;
  startX: number;
  startY: number;
  startCount: number;
  startLocal?: { u: number; v: number };
  startPointerAngle?: number;
  startPointerDistance?: number;
  startRotation?: number;
  startScale?: number;
  moved: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatMm(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function SketchPatternGizmoBody({
  viewport,
  sketch,
  kind,
  selected,
  v2SeedEntityIds = [],
  onApply,
  onCancel,
  onError,
  onRelationUpdated,
  mode,
}: SketchPatternGizmoBodyProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  // P1-A 关系管理（default off）：同一 gizmo 的编辑模式。初始值来自持久
  // relation（宿主按会话 relationId 解析）；创建会话保持既有缺省。
  const editInitial = React.useMemo(
    () => (mode.kind === 'v2' && mode.editRelation !== undefined
      ? sketchV2PatternEditInitialState(mode.design, mode.editRelation)
      : undefined),
    [mode],
  );
  const editState = editInitial !== undefined && editInitial.ok ? editInitial.state : undefined;
  const editInitialIssue = editInitial !== undefined && editInitial.ok === false
    ? editInitial.issue
    : undefined;
  const [editFlags, setEditFlags] = React.useState<SketchPatternEditFlags>({});
  const [directionRad, setDirectionRad] = React.useState(editState?.directionRad ?? 0);
  const [spacingMm, setSpacingMm] = React.useState(editState?.distance ?? DEFAULT_SPACING_MM);
  const [count, setCount] = React.useState(editState?.count ?? DEFAULT_COUNT);
  // 2026-11-13（live 证据 98/99）：线性阵列第二方向（默认垂直、1 行=未启用）。
  const [secondDirectionRad, setSecondDirectionRad] = React.useState(
    editState?.secondDirectionRad ?? Math.PI / 2,
  );
  const [secondSpacingMm, setSecondSpacingMm] = React.useState(
    editState?.secondDistance ?? DEFAULT_SPACING_MM,
  );
  const [secondCount, setSecondCount] = React.useState(editState?.secondCount ?? 1);
  // 环形阵列：旋转中心（草图局部）与总角度（默认整周；拖动角度手柄或输入角度
  // 可改为部分角度——Onshape 帮助：drag the arrowhead to reduce the angle）。
  const [centerLocal, setCenterLocal] = React.useState(
    editState === undefined
      ? { u: 0, v: 0 }
      : { u: editState.center.x, v: editState.center.y },
  );
  const [angleDeg, setAngleDeg] = React.useState(
    editState === undefined ? 360 : (editState.angleRad * 180) / Math.PI,
  );
  const angleRad = (angleDeg * Math.PI) / 180;
  const markEditFlag = React.useCallback(
    (key: keyof SketchPatternEditFlags): void => {
      if (editState === undefined) return;
      setEditFlags((previous) => (previous[key] === true ? previous : { ...previous, [key]: true }));
    },
    [editState],
  );
  // 变换：选中几何的局部位移 + 绕选区质心的旋转/均匀缩放。
  const [deltaLocal, setDeltaLocal] = React.useState({ u: 0, v: 0 });
  const [rotationRad, setRotationRad] = React.useState(0);
  const [scale, setScale] = React.useState(1);
  const [editing, setEditing] = React.useState<{ kind: EditKind; value: string; x: number; y: number } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [, forceTick] = React.useReducer((value: number) => value + 1, 0);
  const dragRef = React.useRef<DragState | null>(null);
  const submittingRef = React.useRef(false);
  const editingRef = React.useRef(editing);
  editingRef.current = editing;

  const v1SeedIds = React.useMemo(
    () => new Set(selected.filter((entry) => entry.part === 'curve').map((entry) => entry.entityId)),
    [selected],
  );
  // 编辑会话的 seed 来自持久 relation（不以当前选择替换）；创建会话沿用
  // 唯一选择权威的只读投影。
  const effectiveV2SeedEntityIds = React.useMemo<readonly string[]>(
    () => editState?.seedEntityIds ?? v2SeedEntityIds,
    [editState, v2SeedEntityIds],
  );
  const v2SeedIdSet = React.useMemo(
    () => new Set(effectiveV2SeedEntityIds),
    [effectiveV2SeedEntityIds],
  );
  const v2DisplayModel = React.useMemo(
    () => (mode.kind === 'v2' ? buildSketchV2DisplayModel(mode.design) : undefined),
    [mode],
  );
  const seedPolylines = React.useMemo((): readonly { readonly points: readonly Point3d[] }[] => {
    if (mode.kind === 'v2') {
      if (v2DisplayModel === undefined) return [];
      const curveLines = v2DisplayModel.curves
        .filter((curve) => v2SeedIdSet.has(curve.entityId))
        .map((curve) => ({ points: curve.points }));
      // point seed 没有 curve 采样：取代表点/顶点标记，手柄与预览中心才有
      // 锚点（仅设计名义显示，不参与命中/持久化）。
      const seedPointEntityIds = new Set(
        mode.design.definition.entities
          .filter((entity) => entity.kind === 'point' && v2SeedIdSet.has(String(entity.id)))
          .map((entity) => String(entity.id)),
      );
      const pointMarkers = [
        ...v2DisplayModel.points.filter((point) => v2SeedIdSet.has(point.entityId)),
        ...v2DisplayModel.vertices.filter((vertex) => seedPointEntityIds.has(vertex.entityId)),
      ].map((marker) => ({ points: [marker.position] as readonly Point3d[] }));
      return [...curveLines, ...pointMarkers];
    }
    if (sketch === undefined) return [];
    return sketchEntitiesToWorldPolylines(sketch.entities, sketch.plane)
      .filter((line) => v1SeedIds.has(line.entityId));
  }, [mode, v2DisplayModel, v2SeedIdSet, sketch, v1SeedIds]);
  const seedCenter = React.useMemo(() => {
    let x = 0;
    let y = 0;
    let z = 0;
    let points = 0;
    for (const line of seedPolylines) {
      for (const point of line.points) {
        x += point.x;
        y += point.y;
        z += point.z;
        points += 1;
      }
    }
    return points > 0 ? Point3d.create(x / points, y / points, z / points) : undefined;
  }, [seedPolylines]);
  const frame = React.useMemo(() => {
    if (mode.kind === 'v2') return mode.frame;
    return sketch === undefined ? undefined : sketchPlaneFrameFrom(sketch.plane);
  }, [mode, sketch]);
  const seedLocal = React.useMemo(
    () => (seedCenter !== undefined && frame !== undefined ? frame.toLocal(seedCenter) : undefined),
    [seedCenter, frame],
  );

  // v1 独立副本预览（off/legacy 面逐字保持）；v2 面绝不计算/提交 v1 副本。
  const preview = React.useMemo((): SketchLinearPatternResult => {
    if (mode.kind === 'v2' || sketch === undefined)
      return { ok: false, error: 'no-selection' };
    return kind === 'linear'
      ? buildSketchLinearPattern(sketch.entities, sketch.constraints, selected, {
        directionRad,
        spacingLocal: spacingMm / 1000,
        count,
        secondDirection: {
          directionRad: secondDirectionRad,
          spacingLocal: secondSpacingMm / 1000,
          count: secondCount,
        },
      })
      : kind === 'circular'
        ? buildSketchCircularPattern(sketch.entities, sketch.constraints, selected, {
          center: centerLocal,
          count,
          angleRad,
        })
        : buildSketchTransform(sketch.entities, sketch.constraints, selected, {
          translation: deltaLocal,
          rotationRad,
          scale,
          origin: { u: seedLocal?.u ?? 0, v: seedLocal?.v ?? 0 },
        });
  }, [
    mode.kind, sketch, kind, selected, directionRad, spacingMm, count,
    secondDirectionRad, secondSpacingMm, secondCount,
    centerLocal, angleRad, deltaLocal, rotationRad, scale, seedLocal,
  ]);

  // v2 relation 输入映射（direction=angle、second 仅 count>=2、center=nominal，
  // 与 v1 gizmo 字段一一对应；不新增用户开关）。
  const v2PatternInput = React.useMemo((): SketchPatternRelationCreateInput | undefined => {
    // transform 是 translation-only 一次性 op，不是 pattern relation：
    // 不进入 relation 输入/展开/提交路径（S4b Stage-1）。
    if (mode.kind !== 'v2' || editState !== undefined || kind === 'transform') return undefined;
    return sketchV2PatternInputFromGizmo({
      kind: kind === 'circular' ? 'circular' : 'linear',
      seedEntityIds: v2SeedEntityIds,
      directionRad,
      distance: spacingMm,
      count,
      secondDirectionRad,
      secondDistance: secondSpacingMm,
      secondCount,
      center: { x: centerLocal.u, y: centerLocal.v },
      angleRad,
    });
  }, [
    mode.kind, editState, kind, v2SeedEntityIds, directionRad, spacingMm, count,
    secondDirectionRad, secondSpacingMm, secondCount, centerLocal, angleRad,
  ]);

  // 编辑模式当前 gizmo 状态（持久模式字段原样带回；touched 标志由手柄动作
  // 置位，决定是否放弃 line/entity 分支与重算 equalSpacing）。
  const editGizmoState = React.useMemo((): SketchV2PatternGizmoState | undefined => {
    if (editState === undefined) return undefined;
    return {
      kind: editState.kind === 'linearPattern' ? 'linear' : 'circular',
      seedEntityIds: editState.seedEntityIds,
      directionRad,
      distance: spacingMm,
      count,
      secondDirectionRad,
      secondDistance: secondSpacingMm,
      secondCount,
      center: { x: centerLocal.u, y: centerLocal.v },
      angleRad,
      ...(editState.directionMode === undefined ? {} : { directionMode: editState.directionMode }),
      ...(editState.secondDirectionMode === undefined
        ? {}
        : { secondDirectionMode: editState.secondDirectionMode }),
      ...(editState.centerMode === undefined ? {} : { centerMode: editState.centerMode }),
      equalSpacing: editState.equalSpacing,
      ...(editState.reverse === undefined ? {} : { reverse: editState.reverse }),
      ...(editState.centered === undefined ? {} : { centered: editState.centered }),
    };
  }, [
    editState, directionRad, spacingMm, count, secondDirectionRad, secondSpacingMm,
    secondCount, centerLocal, angleRad,
  ]);

  // shared `expandSketchRelationPlan` 纯投影（合成预览账本；零写/零 RPC）。
  // 创建/编辑共用同一预览管线；编辑只在 count/second 增大时补缺失槽位。
  const v2Plan = React.useMemo(
    (): SketchPatternRelationPlanResult | SketchPatternRelationUpdatePlanResult | undefined => {
      if (mode.kind !== 'v2') return undefined;
      if (editState !== undefined && editGizmoState !== undefined) {
        return planSketchV2PatternRelationUpdate(
          mode.design,
          editState.relationId,
          editGizmoState,
          editFlags,
        );
      }
      if (v2PatternInput === undefined) return undefined;
      return planSketchV2PatternRelation(mode.design, v2PatternInput);
    },
    [mode, editState, editGizmoState, editFlags, v2PatternInput],
  );

  // S4b Stage-1：transform 预览 = translation-only 规划器 + 既有显示投影
  //（仅 updateEntity；共享顶点 co-owner 同批显示）。零/近零 delta 稳定失败，
  // 不产生静默 no-op 预览。
  const v2TransformPlan = React.useMemo((): SketchTransformV2PlanResult | undefined => {
    if (mode.kind !== 'v2' || kind !== 'transform') return undefined;
    return planSketchTransformV2(mode.design, {
      entityIds: effectiveV2SeedEntityIds,
      delta: { u: deltaLocal.u, v: deltaLocal.v },
    });
  }, [mode, kind, effectiveV2SeedEntityIds, deltaLocal]);

  const patternReady = mode.kind === 'v2'
    ? (kind === 'transform' ? v2TransformPlan?.ok === true : v2Plan?.ok === true)
    : preview.ok;
  const v2PreviewTruncated = v2Plan?.ok === true && 'updateRelation' in v2Plan.plan
    ? v2Plan.plan.previewTruncated
    : false;
  const v2PreviewInstanceCount = v2Plan?.ok === true && 'updateRelation' in v2Plan.plan
    ? v2Plan.plan.previewInstanceCount
    : 0;
  const v2PreviewInstanceLimit = v2Plan?.ok === true && 'updateRelation' in v2Plan.plan
    ? v2Plan.plan.previewInstanceLimit
    : 0;

  const circularCenterWorld = React.useMemo(
    () => (frame === undefined ? undefined : frame.toWorld(centerLocal)),
    [frame, centerLocal],
  );

  // 相机/尺寸变化时重算手柄屏幕位置（草图内仍可能旋转/缩放）。
  React.useEffect(() => {
    if (!viewport)
      return;
    const refresh = (): void => forceTick();
    const event = viewport.onViewChanged;
    event?.addListener?.(refresh);
    window.addEventListener('resize', refresh);
    return () => {
      event?.removeListener?.(refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [viewport]);

  const canvasBox = viewport?.canvas?.getBoundingClientRect();
  const toClient = React.useCallback((world: Point3d): { x: number; y: number } | undefined => {
    if (!viewport || !canvasBox)
      return undefined;
    const v = viewport.worldToView(world);
    return { x: canvasBox.left + v.x, y: canvasBox.top + v.y };
  }, [viewport, canvasBox]);

  const seedClient = seedCenter ? toClient(seedCenter) : undefined;
  // v1 gizmo 局部单位=米（UI mm/1000）；v2 设计局部单位=canonical mm。
  const designUnitsPerMm = mode.kind === 'v2' ? 1 : 1 / 1000;
  const spacingLocal = spacingMm * designUnitsPerMm;
  const firstWorld = seedLocal && frame
    ? frame.toWorld({
      u: seedLocal.u + Math.cos(directionRad) * spacingLocal,
      v: seedLocal.v + Math.sin(directionRad) * spacingLocal,
    })
    : undefined;
  const lastWorld = seedLocal && frame
    ? frame.toWorld({
      u: seedLocal.u + Math.cos(directionRad) * spacingLocal * (count - 1),
      v: seedLocal.v + Math.sin(directionRad) * spacingLocal * (count - 1),
    })
    : undefined;
  const firstClient = firstWorld ? toClient(firstWorld) : undefined;
  let screenDir = { x: 1, y: 0 };
  let spacingPx = MIN_HANDLE_SPACING_PX;
  if (seedClient && firstClient) {
    const dx = firstClient.x - seedClient.x;
    const dy = firstClient.y - seedClient.y;
    const length = Math.hypot(dx, dy);
    if (length > 0.5)
      screenDir = { x: dx / length, y: dy / length };
    spacingPx = Math.max(MIN_HANDLE_SPACING_PX, length);
  }
  const perp = { x: -screenDir.y, y: screenDir.x };
  const lastClient = seedClient ? {
    x: seedClient.x + screenDir.x * spacingPx * (count - 1),
    y: seedClient.y + screenDir.y * spacingPx * (count - 1),
  } : undefined;
  const directionClient = seedClient ? {
    x: seedClient.x + screenDir.x * DIRECTION_HANDLE_PX,
    y: seedClient.y + screenDir.y * DIRECTION_HANDLE_PX,
  } : undefined;
  const spacingHandle = seedClient ? {
    x: seedClient.x + screenDir.x * spacingPx * 0.5 + perp.x * 16,
    y: seedClient.y + screenDir.y * spacingPx * 0.5 + perp.y * 16,
  } : undefined;
  const centerClient = kind === 'circular' && circularCenterWorld !== undefined
    ? toClient(circularCenterWorld)
    : undefined;
  // 环形阵列的计数手柄放在种子左上方，给角度手柄（弧末端外侧）留出独立命中区。
  const countHandle = kind === 'circular'
    ? (seedClient ? { x: seedClient.x - 18, y: seedClient.y - 18 } : undefined)
    : (lastClient ? { x: lastClient.x + perp.x * 16, y: lastClient.y + perp.y * 16 } : undefined);

  // 2026-11-13：线性阵列第二方向（独立方向；默认垂直于第一方向）。
  const secondSpacingLocal = secondSpacingMm * designUnitsPerMm;
  const secondFirstWorld = seedLocal && frame
    ? frame.toWorld({
      u: seedLocal.u + Math.cos(secondDirectionRad) * secondSpacingLocal,
      v: seedLocal.v + Math.sin(secondDirectionRad) * secondSpacingLocal,
    })
    : undefined;
  const secondLastWorld = seedLocal && frame && secondCount > 1
    ? frame.toWorld({
      u: seedLocal.u + Math.cos(secondDirectionRad) * secondSpacingLocal * (secondCount - 1),
      v: seedLocal.v + Math.sin(secondDirectionRad) * secondSpacingLocal * (secondCount - 1),
    })
    : undefined;
  const secondFirstClient = secondFirstWorld ? toClient(secondFirstWorld) : undefined;
  let secondScreenDir = { x: 0, y: -1 };
  let secondSpacingPx = MIN_HANDLE_SPACING_PX;
  if (seedClient && secondFirstClient) {
    const dx = secondFirstClient.x - seedClient.x;
    const dy = secondFirstClient.y - seedClient.y;
    const length = Math.hypot(dx, dy);
    if (length > 0.5)
      secondScreenDir = { x: dx / length, y: dy / length };
    secondSpacingPx = Math.max(MIN_HANDLE_SPACING_PX, length);
  }
  const secondPerp = { x: -secondScreenDir.y, y: secondScreenDir.x };
  const secondDirectionClient = kind === 'linear' && seedClient ? {
    x: seedClient.x + secondScreenDir.x * DIRECTION_HANDLE_PX,
    y: seedClient.y + secondScreenDir.y * DIRECTION_HANDLE_PX,
  } : undefined;
  const secondSpacingHandle = kind === 'linear' && seedClient && secondCount > 1 ? {
    x: seedClient.x + secondScreenDir.x * secondSpacingPx * 0.5 + secondPerp.x * 16,
    y: seedClient.y + secondScreenDir.y * secondSpacingPx * 0.5 + secondPerp.y * 16,
  } : undefined;
  const secondCountHandle = kind === 'linear' && seedClient ? {
    x: seedClient.x + secondScreenDir.x * (secondSpacingPx * Math.max(0, secondCount - 1) + 26) + secondPerp.x * 16,
    y: seedClient.y + secondScreenDir.y * (secondSpacingPx * Math.max(0, secondCount - 1) + 26) + secondPerp.y * 16,
  } : undefined;

  // 环形阵列角度手柄（Onshape 帮助：拖动 arrowhead 可改部分角度；默认 360°）。
  const circularSeedAngle = seedLocal
    ? Math.atan2(seedLocal.v - centerLocal.v, seedLocal.u - centerLocal.u)
    : 0;
  const circularEndWorld = kind === 'circular' && seedLocal && frame
    ? frame.toWorld({
      u: centerLocal.u + Math.hypot(seedLocal.u - centerLocal.u, seedLocal.v - centerLocal.v)
        * Math.cos(circularSeedAngle + angleRad),
      v: centerLocal.v + Math.hypot(seedLocal.u - centerLocal.u, seedLocal.v - centerLocal.v)
        * Math.sin(circularSeedAngle + angleRad),
    })
    : undefined;
  const circularEndClient = circularEndWorld ? toClient(circularEndWorld) : undefined;
  let angleHandle: { x: number; y: number } | undefined;
  if (kind === 'circular' && circularEndClient && centerClient) {
    const dx = circularEndClient.x - centerClient.x;
    const dy = circularEndClient.y - centerClient.y;
    const length = Math.hypot(dx, dy) || 1;
    angleHandle = {
      x: circularEndClient.x + (dx / length) * 18,
      y: circularEndClient.y + (dy / length) * 18,
    };
  }

  // 变换：选区屏幕包围盒（旋转手柄在顶边上方，四角为均匀缩放手柄）。
  const seedScreenPoints = seedPolylines
    .flatMap((line) => line.points.map((point) => toClient(point)))
    .filter((point): point is { x: number; y: number } => point !== undefined);
  const screenBounds = seedScreenPoints.length > 0
    ? seedScreenPoints.reduce(
      (acc, point) => ({
        minX: Math.min(acc.minX, point.x),
        minY: Math.min(acc.minY, point.y),
        maxX: Math.max(acc.maxX, point.x),
        maxY: Math.max(acc.maxY, point.y),
      }),
      { minX: Number.POSITIVE_INFINITY, minY: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, maxY: Number.NEGATIVE_INFINITY },
    )
    : undefined;
  const screenCenter = screenBounds
    ? { x: (screenBounds.minX + screenBounds.maxX) / 2, y: (screenBounds.minY + screenBounds.maxY) / 2 }
    : undefined;
  const rotateHandle = screenBounds && screenCenter
    ? { x: screenCenter.x, y: screenBounds.minY - 28 }
    : undefined;
  const scaleHandles = screenBounds ? [
    { id: 'nw', x: screenBounds.minX, y: screenBounds.minY, cursor: 'nwse-resize' },
    { id: 'ne', x: screenBounds.maxX, y: screenBounds.minY, cursor: 'nesw-resize' },
    { id: 'sw', x: screenBounds.minX, y: screenBounds.maxY, cursor: 'nesw-resize' },
    { id: 'se', x: screenBounds.maxX, y: screenBounds.maxY, cursor: 'nwse-resize' },
  ] : [];

  const draw = React.useCallback((): void => {
    const canvas = canvasRef.current;
    const viewRect = viewport?.viewRect;
    if (!canvas || !viewport || !viewRect)
      return;
    const width = Math.max(1, Math.round(viewRect.width));
    const height = Math.max(1, Math.round(viewRect.height));
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx)
      return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // v1：v1 独立副本预览；v2：shared expansion 预览计划（同一预览管线）。
    if (!patternReady || !seedCenter)
      return;

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(74, 144, 226, 0.55)';
    ctx.lineWidth = 1;
    if (kind === 'linear' && lastWorld) {
      const seedView = viewport.worldToView(seedCenter);
      const lastView = viewport.worldToView(lastWorld);
      ctx.beginPath();
      ctx.moveTo(seedView.x, seedView.y);
      ctx.lineTo(lastView.x, lastView.y);
      ctx.stroke();
      // 第二方向网格线（live 证据 98/99：种子起竖直方向的第二行）。
      if (secondLastWorld) {
        const secondLastView = viewport.worldToView(secondLastWorld);
        ctx.beginPath();
        ctx.moveTo(seedView.x, seedView.y);
        ctx.lineTo(secondLastView.x, secondLastView.y);
        ctx.stroke();
      }
    } else if (kind === 'circular' && seedLocal && frame) {
      const radius = Math.hypot(seedLocal.u - centerLocal.u, seedLocal.v - centerLocal.v);
      if (radius > 1e-9) {
        const startAngle = Math.atan2(seedLocal.v - centerLocal.v, seedLocal.u - centerLocal.u);
        ctx.beginPath();
        const segments = Math.max(8, Math.round(72 * angleRad / (Math.PI * 2)));
        for (let index = 0; index <= segments; index++) {
          const angle = startAngle + angleRad * index / segments;
          const world = frame.toWorld({
            u: centerLocal.u + radius * Math.cos(angle),
            v: centerLocal.v + radius * Math.sin(angle),
          });
          const screen = viewport.worldToView(world);
          if (index === 0)
            ctx.moveTo(screen.x, screen.y);
          else
            ctx.lineTo(screen.x, screen.y);
        }
        ctx.stroke();
      }
    } else if (kind === 'transform' && seedLocal && frame) {
      const movedCenter = frame.toWorld({
        u: seedLocal.u + deltaLocal.u,
        v: seedLocal.v + deltaLocal.v,
      });
      const from = viewport.worldToView(seedCenter);
      const to = viewport.worldToView(movedCenter);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    let lines: readonly { readonly points: readonly Point3d[] }[];
    let v2PreviewMarkers: readonly Point3d[] = [];
    if (mode.kind === 'v2') {
      if (kind === 'transform') {
        // translation-only：预览计划中实际更新的实体（含共享顶点 co-owner）。
        if (v2TransformPlan === undefined || v2TransformPlan.ok === false)
          return;
        const model = buildSketchV2DisplayModel(v2TransformPlan.plan.previewDesign);
        const updatedIds = new Set(v2TransformPlan.plan.updatedEntityIds);
        lines = model.curves.filter((curve) => updatedIds.has(curve.entityId));
        // point co-owner 没有 curve 采样：与 relation 分支同口径补代表点/顶点
        // 标记，只取本批更新的实体。
        v2PreviewMarkers = [
          ...model.points
            .filter((point) => updatedIds.has(point.entityId))
            .map((point) => point.position),
          ...model.vertices
            .filter((vertex) => updatedIds.has(vertex.entityId))
            .map((vertex) => vertex.position),
        ];
      } else {
        if (v2Plan === undefined || v2Plan.ok === false)
          return;
        const model = buildSketchV2DisplayModel(v2Plan.plan.previewDesign);
        const previewIds = new Set(v2Plan.plan.previewEntityIds);
        lines = model.curves.filter((curve) => previewIds.has(curve.entityId));
        // 生成点（point seed 实例）没有 curve 采样：用代表点/顶点标记预览。
        v2PreviewMarkers = [
          ...model.points
            .filter((point) => previewIds.has(point.entityId))
            .map((point) => point.position),
          ...model.vertices
            .filter((vertex) => previewIds.has(vertex.entityId))
            .map((vertex) => vertex.position),
        ];
      }
    } else {
      if (preview.ok === false || sketch === undefined)
        return;
      const instanceIds = new Set(kind === 'transform'
        ? preview.instanceCurveIds.flat()
        : preview.instanceCurveIds.slice(1).flat());
      if (instanceIds.size === 0)
        return;
      lines = sketchEntitiesToWorldPolylines(preview.entities, sketch.plane)
        .filter((line) => instanceIds.has(line.entityId));
    }
    for (const line of lines) {
      if (line.points.length < 2)
        continue;
      const screen = line.points.map((point) => viewport.worldToView(point));
      ctx.beginPath();
      ctx.moveTo(screen[0]!.x, screen[0]!.y);
      for (let index = 1; index < screen.length; index++)
        ctx.lineTo(screen[index]!.x, screen[index]!.y);
      const closed = screen.length > 3
        && Math.hypot(screen[0]!.x - screen.at(-1)!.x, screen[0]!.y - screen.at(-1)!.y) < 0.5;
      if (closed) {
        ctx.closePath();
        ctx.fillStyle = PREVIEW_FILL;
        ctx.fill();
      }
      ctx.strokeStyle = PREVIEW_STROKE;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (v2PreviewMarkers.length > 0) {
      ctx.fillStyle = PREVIEW_STROKE;
      for (const world of v2PreviewMarkers) {
        const screen = viewport.worldToView(world);
        if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y))
          continue;
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [
    patternReady, v2Plan, v2TransformPlan, mode.kind, preview, viewport, sketch,
    seedCenter, lastWorld, secondLastWorld, kind, seedLocal, centerLocal, deltaLocal,
    frame, angleRad,
  ]);

  React.useEffect(() => { draw(); }, [draw]);
  React.useEffect(() => {
    if (!viewport?.viewRect)
      return;
    const refresh = (): void => draw();
    const event = viewport.onViewChanged;
    event?.addListener?.(refresh);
    window.addEventListener('resize', refresh);
    return () => {
      event?.removeListener?.(refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [viewport, draw]);

  // 编辑会话持久参数不可表达（方向线/圆心缺失、退化、kind 不符）→ 稳定错误 +
  // 退出；绝不以创建路径继续（零写）。
  React.useEffect(() => {
    if (editInitialIssue === undefined) return;
    onError(t('partStudio.sketch.editV2.failed', {
      code: editInitialIssue.code,
      path: editInitialIssue.path,
      message: editInitialIssue.message,
    }));
    onCancel();
  }, [editInitialIssue, onCancel, onError, t]);

  const errorMessage = React.useCallback((error: string): string => {
    if (error === 'no-selection')
      return t('partStudio.sketch.patternSelectPrompt');
    if (error === 'invalid-count')
      return t('partStudio.sketch.patternErrorCount', { min: SKETCH_PATTERN_MIN_COUNT, max: SKETCH_PATTERN_MAX_COUNT });
    if (error === 'invalid-spacing')
      return t('partStudio.sketch.patternErrorSpacing');
    return t('partStudio.sketch.patternErrorDirection');
  }, [t]);

  /** 指针事件 → 草图局部 (u,v)：v1 走既有屏幕换算；v2 走设计帧严格换算。 */
  const resolveEventLocal = React.useCallback(
    (event: { clientX: number; clientY: number }): { u: number; v: number } | undefined => {
      if (!viewport) return undefined;
      const rect = viewport.canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      if (mode.kind === 'v2') {
        const hit = intersectViewRayWithPlane(viewport, point, mode.frame.origin, mode.frame.normal);
        return hit === undefined ? undefined : mode.frame.toLocal(hit);
      }
      return sketch === undefined ? undefined : screenToSketchLocal(viewport, sketch.plane, point);
    },
    [viewport, mode, sketch],
  );

  const commit = React.useCallback(async (): Promise<boolean> => {
    if (mode.kind === 'v2') {
      if (submittingRef.current)
        return false;
      submittingRef.current = true;
      setSubmitting(true);
      try {
        // S4b Stage-1：translation-only Transform。`commitSketchTransformV2`
        // 内部复验 pin 并以**最新设计**重新规划（选择准入 + 平移 + 共享
        // all-owner），一次 applyV2Edit 批次 = 一次 undo；不进入 relation
        // 创建/编辑路径，也不回退 v1 onApply。
        if (kind === 'transform') {
          const committed = await commitSketchTransformV2({
            system: getSketchSystem(),
            pin: mode.pin,
            entityIds: effectiveV2SeedEntityIds,
            delta: { u: deltaLocal.u, v: deltaLocal.v },
          });
          if (!committed.ok) {
            onError(sketchTransformV2FailureToast(committed.failure));
            // 写目标失效：会话不可继续，退出（与 relation 分支同口径）。
            if (committed.failure.code === 'web-sketch-v2-edit/write-target-changed')
              onCancel();
            return false;
          }
          if (!committed.outcome.ok) {
            onError(t('partStudio.sketch.editV2.failed', {
              code: committed.outcome.code,
              path: committed.outcome.path ?? 'applySketchEdit',
              message: committed.outcome.error,
            }));
            return false;
          }
          onCancel();
          return true;
        }
        // 写目标/pin/帧复验：切换草图/连接/设计换代 → 零写 + 稳定错误 + 退出。
        const revalidated = revalidateSketchV2ToolPin(mode.pin);
        if (!revalidated.ok) {
          onError(sketchV2EditToolIssueToast(revalidated.issue));
          onCancel();
          return false;
        }
        // 编辑既有 relation：以**最新设计**重新解析（仍存在/kind/seed 未变）
        // 并从当前 gizmo 状态重建更新计划；一次 updateRelation 批次。
        if (editState !== undefined) {
          if (editGizmoState === undefined) {
            onError(t('partStudio.sketch.editV2.failed', {
              code: 'web-sketch-v2-relations/relation-not-found',
              path: 'editRelations',
              message: 'no editable pattern relation state is available',
            }));
            return false;
          }
          const plannedNow = planSketchV2PatternRelationUpdate(
            revalidated.design,
            editState.relationId,
            editGizmoState,
            editFlags,
          );
          if (plannedNow.ok === false) {
            onError(t('partStudio.sketch.editV2.failed', {
              code: plannedNow.issue.code,
              path: plannedNow.issue.path,
              message: plannedNow.issue.message,
            }));
            return false;
          }
          const updated = await commitSketchV2PatternRelationUpdate(
            getSketchSystem(),
            plannedNow.plan,
          );
          if (!updated.ok) {
            onError(t('partStudio.sketch.editV2.failed', {
              code: updated.code,
              path: updated.path ?? 'applySketchEdit',
              message: updated.error,
            }));
            return false;
          }
          IModelApp.notifications.outputMessage(new NotifyMessageDetails(
            OutputMessagePriority.Info,
            t('partStudio.sketch.patternRelationUpdated'),
          ));
          onRelationUpdated?.();
          onCancel();
          return true;
        }
        const planned = v2PatternInput === undefined
          ? undefined
          : planSketchV2PatternRelation(revalidated.design, v2PatternInput);
        if (planned === undefined || planned.ok === false) {
          onError(t('partStudio.sketch.editV2.failed', {
            code: planned?.issue.code ?? 'sketch/relation-invalid',
            path: planned?.issue.path ?? 'createRelation',
            message: planned?.issue.message ?? 'no pattern relation input',
          }));
          return false;
        }
        // 一次确认 = 一个 applyV2Edit 批次（恰好一条 createRelation op）。
        const outcome = await commitSketchV2PatternRelation(getSketchSystem(), planned.plan);
        if (!outcome.ok) {
          // 后端 relation gate off / 服务端拒收：稳定码原样透出，零写、不回退 v1。
          onError(t('partStudio.sketch.editV2.failed', {
            code: outcome.code,
            path: outcome.path ?? 'applySketchEdit',
            message: outcome.error,
          }));
          return false;
        }
        const relationId = sketchPatternRelationIdFromOutcome(
          outcome,
          planned.plan.createRelation.draftKey,
        );
        if (relationId === undefined) {
          onError(t('partStudio.sketch.editV2.failed', {
            code: 'web-sketch-v2-relations/missing-id-map',
            path: 'sketchEditResult.idMap',
            message: 'createRelation committed without a relation idMap entry',
          }));
        } else {
          IModelApp.notifications.outputMessage(new NotifyMessageDetails(
            OutputMessagePriority.Info,
            t('partStudio.sketch.patternRelationCreated'),
          ));
        }
        onCancel();
        return true;
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
    if (!preview.ok) {
      onError(errorMessage(preview.error));
      return false;
    }
    if (submittingRef.current)
      return false;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await onApply(preview.entities, preview.constraints, preview.instanceCurveIds);
      if (!result.ok) {
        onError(t('partStudio.sketch.patternCommitFailed', { message: result.error ?? '' }));
        return false;
      }
      // 成功：退出阵列模式；草图保持编辑态（与 Onshape 的工具完成一致）。
      onCancel();
      return true;
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [
    mode, kind, deltaLocal, effectiveV2SeedEntityIds, editState, editGizmoState,
    editFlags, v2PatternInput, preview, onApply, onCancel, onError, onRelationUpdated,
    t, errorMessage,
  ]);

  const commitRef = React.useRef(commit);
  commitRef.current = commit;
  React.useEffect(() => {
    registerSketchPatternCommit(() => commitRef.current());
    return () => registerSketchPatternCommit(null);
  }, []);

  // live 证据 101/104（2026-11-13）：Onshape 阵列 gizmo 在画布单击（非拖拽）
  // 即结束工具并提交（一次可撤销操作）；Esc 仍是取消。无种子时画布点击交给
  // 拾取层选种子，不提交。
  React.useEffect(() => {
    const canvas = viewport?.canvas;
    // v2 transform：即使当前 delta 无效（零/近零）也允许画布点击进入提交流程，
    // 由规划器给出稳定 transform-degenerate toast（不是静默 no-op）。
    const transformV2Clickable = mode.kind === 'v2' && kind === 'transform' && seedLocal !== undefined;
    if (!canvas || (!patternReady && !transformV2Clickable))
      return;
    let down: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent): void => {
      down = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
    };
    const onUp = (event: PointerEvent): void => {
      const start = down;
      down = null;
      if (!start || event.button !== 0)
        return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLOP_PX)
        return;
      if (mode.kind === 'v1'
        && kind === 'transform'
        && Math.abs(deltaLocal.u) < 1e-12
        && Math.abs(deltaLocal.v) < 1e-12
        && Math.abs(rotationRad) < 1e-12
        && Math.abs(scale - 1) < 1e-12) {
        // v1 无变换 = 无写操作的退出（Onshape 同样不产生历史项）。
        // v2 不走静默 no-op：零 delta 由规划器稳定失败并 toast（S4b）。
        onCancel();
        return;
      }
      void commitRef.current();
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
    };
  }, [viewport, patternReady, mode.kind, kind, seedLocal, deltaLocal, rotationRad, scale, onCancel]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLInputElement)
        return; // 内联输入自己处理 Enter/Escape
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        void commitRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  const beginEdit = React.useCallback((kind: EditKind, position: { x: number; y: number }): void => {
    setEditing({
      kind,
      value: kind === 'spacing'
        ? formatMm(spacingMm)
        : kind === 'spacingSecond'
          ? formatMm(secondSpacingMm)
          : kind === 'countSecond'
            ? String(secondCount)
            : kind === 'angle'
              ? String(Math.round(angleDeg * 10) / 10)
              : String(count),
      x: position.x,
      y: position.y,
    });
  }, [spacingMm, count, secondSpacingMm, secondCount, angleDeg]);

  const applyEdit = React.useCallback((): void => {
    const current = editingRef.current;
    if (!current)
      return;
    const numeric = Number(current.value);
    if (Number.isFinite(numeric)) {
      if (current.kind === 'spacing') {
        if (numeric > 0 && numeric <= 1_000_000)
          setSpacingMm(numeric);
      } else if (current.kind === 'spacingSecond') {
        if (numeric > 0 && numeric <= 1_000_000)
          setSecondSpacingMm(numeric);
      } else if (current.kind === 'countSecond') {
        const next = Math.round(numeric);
        const maxSecond = Math.max(1, Math.floor(SKETCH_PATTERN_MAX_TOTAL / count));
        if (next >= 1 && next <= Math.min(SKETCH_PATTERN_MAX_COUNT, maxSecond))
          setSecondCount(next);
      } else if (current.kind === 'angle') {
        const next = Math.round(numeric * 10) / 10;
        if (next > 0 && next <= 360) {
          setAngleDeg(next);
          if (editState !== undefined) markEditFlag('angleEdited');
        }
      } else {
        const next = Math.round(numeric);
        if (next >= SKETCH_PATTERN_MIN_COUNT && next <= SKETCH_PATTERN_MAX_COUNT
          && next * Math.max(1, secondCount) <= SKETCH_PATTERN_MAX_TOTAL)
          setCount(next);
      }
    }
    setEditing(null);
  }, [count, secondCount, editState, markEditFlag]);

  const startDrag = React.useCallback((kind: DragKind) => (event: React.PointerEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // jsdom/合成事件无 pointer capture：仍按普通拖拽处理。
    }
    const startLocal = resolveEventLocal(event);
    const startPointerAngle = startLocal && seedLocal
      ? Math.atan2(startLocal.v - seedLocal.v, startLocal.u - seedLocal.u)
      : undefined;
    const startPointerDistance = startLocal && seedLocal
      ? Math.hypot(startLocal.u - seedLocal.u, startLocal.v - seedLocal.v)
      : undefined;
    dragRef.current = {
      kind,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startCount: count,
      ...(startLocal ? { startLocal } : {}),
      ...(startPointerAngle !== undefined ? { startPointerAngle } : {}),
      ...(startPointerDistance !== undefined ? { startPointerDistance } : {}),
      startRotation: rotationRad,
      startScale: scale,
      moved: false,
    };
  }, [count, resolveEventLocal, seedLocal, rotationRad, scale]);

  const moveDrag = React.useCallback((event: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current;
    if (!drag || !viewport || !seedLocal || event.pointerId !== drag.pointerId)
      return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > CLICK_SLOP_PX)
      drag.moved = true;
    if (kind === 'circular' && drag.kind === 'count') {
      const steps = Math.round((event.clientX - drag.startX) / 20);
      setCount(clamp(drag.startCount + steps, SKETCH_PATTERN_MIN_COUNT, SKETCH_PATTERN_MAX_COUNT));
      return;
    }
    const local = resolveEventLocal(event);
    if (!local)
      return;
    if (kind === 'circular' && drag.kind === 'angle') {
      // 角度跟随指针相对中心的方位；跨过种子方向时视为整周（360°）。
      let delta = Math.atan2(local.v - centerLocal.v, local.u - centerLocal.u) - circularSeedAngle;
      while (delta <= 0)
        delta += Math.PI * 2;
      delta = Math.min(delta, Math.PI * 2);
      let deg = (delta * 180) / Math.PI;
      if (event.shiftKey)
        deg = Math.round(deg / 15) * 15;
      if (drag.moved && editState !== undefined)
        markEditFlag('angleEdited');
      setAngleDeg(clamp(deg, 1, 360));
      return;
    }
    if (kind === 'transform' && (drag.kind === 'rotate' || drag.kind === 'scale') && seedLocal) {
      const dx = local.u - seedLocal.u;
      const dy = local.v - seedLocal.v;
      if (drag.kind === 'rotate') {
        let angle = Math.atan2(dy, dx) - (drag.startPointerAngle ?? 0) + (drag.startRotation ?? 0);
        if (event.shiftKey) {
          const step = Math.PI / 12;
          angle = Math.round(angle / step) * step;
        }
        setRotationRad(angle);
      } else {
        const distance = Math.hypot(dx, dy);
        if ((drag.startPointerDistance ?? 0) > 1e-9) {
          setScale(clamp((drag.startScale ?? 1) * distance / drag.startPointerDistance!, 0.01, 100));
        }
      }
      return;
    }
    if (kind === 'transform' && drag.kind === 'move') {
      if (drag.startLocal)
        setDeltaLocal({ u: local.u - drag.startLocal.u, v: local.v - drag.startLocal.v });
      return;
    }
    if (drag.kind === 'center') {
      if (drag.moved && editState !== undefined)
        markEditFlag('centerEdited');
      setCenterLocal({ u: local.u, v: local.v });
      return;
    }
    const du = local.u - seedLocal.u;
    const dv = local.v - seedLocal.v;
    if (drag.kind === 'direction') {
      let angle = Math.atan2(dv, du);
      if (event.shiftKey) {
        const step = Math.PI / 12;
        angle = Math.round(angle / step) * step;
      }
      if (drag.moved && editState !== undefined)
        markEditFlag('directionEdited');
      setDirectionRad(angle);
      return;
    }
    if (drag.kind === 'directionSecond') {
      let angle = Math.atan2(dv, du);
      if (event.shiftKey) {
        const step = Math.PI / 12;
        angle = Math.round(angle / step) * step;
      }
      if (drag.moved && editState !== undefined)
        markEditFlag('secondDirectionEdited');
      setSecondDirectionRad(angle);
      return;
    }
    const projection = du * Math.cos(directionRad) + dv * Math.sin(directionRad);
    if (drag.kind === 'spacing') {
      if (projection > 0.0001)
        setSpacingMm(clamp(projection * 1000, 0.1, 1_000_000));
      return;
    }
    if (drag.kind === 'spacingSecond') {
      const secondProjection = du * Math.cos(secondDirectionRad) + dv * Math.sin(secondDirectionRad);
      if (secondProjection > 0.0001)
        setSecondSpacingMm(clamp(secondProjection * 1000, 0.1, 1_000_000));
      return;
    }
    if (drag.kind === 'countSecond') {
      const secondProjection = du * Math.cos(secondDirectionRad) + dv * Math.sin(secondDirectionRad);
      const nextSecond = Math.round(secondProjection / (secondSpacingMm / 1000)) + 1;
      const maxSecond = Math.max(1, Math.floor(SKETCH_PATTERN_MAX_TOTAL / Math.max(1, count)));
      setSecondCount(clamp(nextSecond, 1, Math.min(SKETCH_PATTERN_MAX_COUNT, maxSecond)));
      return;
    }
    const next = Math.round(projection / spacingLocal) + 1;
    const maxFirst = Math.max(
      SKETCH_PATTERN_MIN_COUNT,
      Math.floor(SKETCH_PATTERN_MAX_TOTAL / Math.max(1, secondCount)),
    );
    setCount(clamp(next, SKETCH_PATTERN_MIN_COUNT, Math.min(SKETCH_PATTERN_MAX_COUNT, maxFirst)));
  }, [
    viewport, resolveEventLocal, seedLocal, directionRad, spacingLocal, kind,
    secondDirectionRad, secondSpacingMm, secondCount, count, centerLocal,
    circularSeedAngle, editState, markEditFlag,
  ]);

  const endDrag = React.useCallback((event: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current;
    if (!drag)
      return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 同上。
    }
    if (drag.moved)
      return;
    if (drag.kind === 'spacing' && spacingHandle)
      beginEdit('spacing', spacingHandle);
    else if (drag.kind === 'count' && countHandle)
      beginEdit('count', countHandle);
    else if (drag.kind === 'spacingSecond' && secondSpacingHandle)
      beginEdit('spacingSecond', secondSpacingHandle);
    else if (drag.kind === 'countSecond' && secondCountHandle)
      beginEdit('countSecond', secondCountHandle);
    else if (drag.kind === 'angle' && angleHandle)
      beginEdit('angle', angleHandle);
    // Onshape 帮助：单击方向箭头反转阵列方向（拖动仍是旋转/自定义方向）。
    else if (drag.kind === 'direction') {
      if (editState !== undefined)
        markEditFlag('directionEdited');
      setDirectionRad((angle) => angle + Math.PI);
    } else if (drag.kind === 'directionSecond') {
      if (editState !== undefined)
        markEditFlag('secondDirectionEdited');
      setSecondDirectionRad((angle) => angle + Math.PI);
    }
  }, [
    beginEdit, spacingHandle, countHandle, secondSpacingHandle, secondCountHandle,
    angleHandle, editState, markEditFlag,
  ]);

  if (!viewport || (mode.kind === 'v1' && sketch === undefined) || editInitialIssue !== undefined)
    return null;

  const hasSeed = seedLocal !== undefined;
  const previewNote = editState !== undefined && v2PreviewTruncated
    ? ` ${t('partStudio.sketch.patternPreviewTruncated', {
      shown: v2PreviewInstanceLimit,
      total: v2PreviewInstanceCount,
    })}`
    : '';
  // OD-07：编辑会话保留但 UI 无开关的参数模式，以只读诊断面暴露（不参与
  // 命中/持久化；提交仍以持久 relation 为准）。
  const preservedModes = editState === undefined
    ? undefined
    : [
      `direction:${editState.directionMode.kind}`,
      ...(editState.secondDirectionMode === undefined
        ? []
        : [`secondDirection:${editState.secondDirectionMode.kind}`]),
      ...(editState.centerMode === undefined ? [] : [`center:${editState.centerMode.kind}`]),
      `equalSpacing:${editState.equalSpacing}`,
      ...(editState.reverse === undefined ? [] : [`reverse:${editState.reverse}`]),
      ...(editState.centered === undefined ? [] : [`centered:${editState.centered}`]),
    ].join(',');
  return (
    <React.Fragment>
      <canvas ref={canvasRef} className="part-studio-pattern-overlay" data-testid="sketch-pattern-preview" aria-hidden="true" />
      <div
        className="part-studio-pattern-prompt"
        data-testid="sketch-pattern-prompt"
        {...(editState === undefined || preservedModes === undefined
          ? {}
          : {
              'data-edit-relation-id': editState.relationId,
              'data-preserved-modes': preservedModes,
            })}
      >
        {!seedLocal
          ? t('partStudio.sketch.patternSelectPrompt')
          : kind === 'linear'
            ? t(mode.kind === 'v2'
              ? (editState !== undefined
                ? 'partStudio.sketch.patternEditPromptV2'
                : 'partStudio.sketch.patternPromptV2')
              : 'partStudio.sketch.patternPrompt')
            : kind === 'circular'
              ? t(mode.kind === 'v2'
                ? (editState !== undefined
                  ? 'partStudio.sketch.patternEditPromptCircularV2'
                  : 'partStudio.sketch.patternPromptCircularV2')
                : 'partStudio.sketch.patternPromptCircular')
              : t(mode.kind === 'v2'
                ? 'partStudio.sketch.patternPromptTransformV2'
                : 'partStudio.sketch.patternPromptTransform')}
        {previewNote}
      </div>
      {hasSeed && seedClient && (
        <React.Fragment>
          {kind === 'transform' && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--direction"
              data-testid="sketch-transform-move"
              title={t('partStudio.sketch.patternMove')}
              aria-label={t('partStudio.sketch.patternMove')}
              style={{ left: seedClient.x, top: seedClient.y }}
              onPointerDown={startDrag('move')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 2v12M2 8h12M8 2 6 4M8 2l2 2M8 14l-2-2M8 14l2-2M2 8l2-2M2 8l2 2M14 8l-2-2M14 8l-2 2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {/* v2 transform 只有平移手柄（rotate/scale 未接线；v1 逐字不变）。 */}
          {mode.kind === 'v1' && kind === 'transform' && rotateHandle && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--rotate"
              data-testid="sketch-transform-rotate"
              title={t('partStudio.sketch.patternRotate')}
              aria-label={t('partStudio.sketch.patternRotate')}
              style={{ left: rotateHandle.x, top: rotateHandle.y }}
              onPointerDown={startDrag('rotate')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M12.5 5.5A5 5 0 1 0 13 8" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                <path d="M12.5 2.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {mode.kind === 'v1' && kind === 'transform' && scaleHandles.map((handle) => (
            <button
              key={handle.id}
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--scale"
              data-testid={`sketch-transform-scale-${handle.id}`}
              title={t('partStudio.sketch.patternScale')}
              aria-label={t('partStudio.sketch.patternScale')}
              style={{ left: handle.x, top: handle.y, cursor: handle.cursor }}
              onPointerDown={startDrag('scale')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            />
          ))}
          {kind === 'linear' && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--direction"
              data-testid="sketch-pattern-direction"
              title={t('partStudio.sketch.patternDirection')}
              aria-label={t('partStudio.sketch.patternDirection')}
              style={directionClient ? { left: directionClient.x, top: directionClient.y } : undefined}
              onPointerDown={startDrag('direction')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.5 8h8.5M8 4.5 12 8l-4 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {kind === 'circular' && centerClient && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--direction"
              data-testid="sketch-pattern-center"
              title={t('partStudio.sketch.patternCenter')}
              aria-label={t('partStudio.sketch.patternCenter')}
              style={{ left: centerClient.x, top: centerClient.y }}
              onPointerDown={startDrag('center')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 2.5v11M2.5 8h11M6 6l4 4M10 6l-4 4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            </button>
          )}
          {kind === 'linear' && secondDirectionClient && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--direction"
              data-testid="sketch-pattern-direction-second"
              title={t('partStudio.sketch.patternDirectionSecond')}
              aria-label={t('partStudio.sketch.patternDirectionSecond')}
              style={{ left: secondDirectionClient.x, top: secondDirectionClient.y }}
              onPointerDown={startDrag('directionSecond')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 2.5v8.5M4.5 8 8 12l3.5-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {kind === 'linear' && spacingHandle && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--value part-studio-pattern-handle--spacing"
              data-testid="sketch-pattern-spacing"
              title={t('partStudio.sketch.patternSpacing')}
              aria-label={t('partStudio.sketch.patternSpacing')}
              style={{ left: spacingHandle.x, top: spacingHandle.y }}
              onPointerDown={startDrag('spacing')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              disabled={submitting}
            >
              <span className="part-studio-pattern-handle__label">{formatMm(spacingMm)}</span>
            </button>
          )}
          {kind === 'circular' && angleHandle && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--value"
              data-testid="sketch-pattern-angle"
              title={t('partStudio.sketch.patternAngle')}
              aria-label={t('partStudio.sketch.patternAngle')}
              style={{ left: angleHandle.x, top: angleHandle.y }}
              onPointerDown={startDrag('angle')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              disabled={submitting}
            >
              <span className="part-studio-pattern-handle__label">{Math.round(angleDeg)}°</span>
            </button>
          )}
          {kind === 'linear' && secondSpacingHandle && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--value part-studio-pattern-handle--spacing"
              data-testid="sketch-pattern-spacing-second"
              title={t('partStudio.sketch.patternSpacingSecond')}
              aria-label={t('partStudio.sketch.patternSpacingSecond')}
              style={{ left: secondSpacingHandle.x, top: secondSpacingHandle.y }}
              onPointerDown={startDrag('spacingSecond')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              disabled={submitting}
            >
              <span className="part-studio-pattern-handle__label">{formatMm(secondSpacingMm)}</span>
            </button>
          )}
          {kind !== 'transform' && countHandle && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--value part-studio-pattern-handle--count"
              data-testid="sketch-pattern-count"
              title={t('partStudio.sketch.patternCount')}
              aria-label={t('partStudio.sketch.patternCount')}
              style={{ left: countHandle.x, top: countHandle.y }}
              onPointerDown={startDrag('count')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              disabled={submitting}
            >
              <span className="part-studio-pattern-handle__label">{count}x</span>
            </button>
          )}
          {kind === 'linear' && secondCountHandle && (
            <button
              type="button"
              className="part-studio-pattern-handle part-studio-pattern-handle--value part-studio-pattern-handle--count"
              data-testid="sketch-pattern-count-second"
              title={t('partStudio.sketch.patternCountSecond')}
              aria-label={t('partStudio.sketch.patternCountSecond')}
              style={{ left: secondCountHandle.x, top: secondCountHandle.y }}
              onPointerDown={startDrag('countSecond')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              disabled={submitting}
            >
              <span className="part-studio-pattern-handle__label">{secondCount}x</span>
            </button>
          )}
          {editing && (
            <input
              className="part-studio-pattern-input"
              data-testid="sketch-pattern-input"
              aria-label={editing.kind === 'spacing' || editing.kind === 'spacingSecond'
                ? t('partStudio.sketch.patternSpacingInput')
                : editing.kind === 'countSecond'
                  ? t('partStudio.sketch.patternCountSecond')
                  : editing.kind === 'angle'
                    ? t('partStudio.sketch.patternAngle')
                    : t('partStudio.sketch.patternCountInput')}
              style={{ left: editing.x, top: editing.y }}
              value={editing.value}
              autoFocus
              onChange={(event) => setEditing({ ...editing, value: event.target.value })}
              onFocus={(event) => event.currentTarget.select()}
              onBlur={() => setEditing(null)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyEdit();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  setEditing(null);
                }
              }}
            />
          )}
        </React.Fragment>
      )}
    </React.Fragment>
  );
}

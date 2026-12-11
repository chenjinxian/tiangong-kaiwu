/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 SK fitSpline creation tool pure logic（toolId `Sketch.FitSpline`，
 * **默认 off / 不注册**；Owner 2026-12-09 最优路线 A1 第一切片）。
 *
 * 边界（硬约束）：
 * - **v2 only**：只接受 `getSketchDesign` 严格解析后的活动 v2 设计；无 v2
 *   设计、`VITE_SKETCH_V2_MODE=off`、`VITE_SKETCH_V2_EDITOR` 非 `enforce`
 *   一律 fail-closed，零 `applyV2Edit`、零 legacy `updateSketch`。
 * - 一次提交只构造一个 v2 `createEntity` fitSpline op；持久 entity/vertex
 *   身份只来自服务端 `idMap`，本模块不铸造 ID。
 * - 曲线语义只由 shared A1 求值/采样器判定（`fit-spline-a1-v1`：三次、
 *   uniform knots、open only、natural/clamped）。创建工具不提供端点导数
 *   UI，因此提交几何不带 `startDerivative`/`endDerivative`（natural）；
 *   closed、单侧导数、相邻重复点、非有限点、不足/过多点、奇异系统一律
 *   fail-closed，不 clamp、不近似、不假成功。预览只画 shared A1 采样折线，
 *   A1 拒绝时只用拟合点折线作**取点引导**，绝不冒充曲线。
 * - 不新增第二套选择/预览/undo 权威；本模块不写 store、不发 RPC（提交由
 *   调用方注入 `applyV2Edit`）。
 */

import {
  FIT_SPLINE_A1_MIN_POINTS,
  SKETCH_EDIT_MAX_FIT_POINTS_V2,
  buildFitSplineA1,
  sampleFitSplineA1,
  type FitSplineA1Sample,
  type FitSplineEntityGeometry,
  type SketchDesignV2Read,
  type SketchEntityClass,
} from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchV2EditOutcome,
  SketchV2EditorMode,
} from '../../internal/sketch-v2-editor.js';
import type { SketchV2Mode } from '../../internal/sketch-v2-readsurface.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';
import { sketchV2PlaneFrameFromDesign } from './sketch-v2-plane-frame.js';

/** 开放 fitSpline 的最小拟合点数（shared A1 同源；不含闭合/单侧导数）。 */
export const FIT_SPLINE_MIN_POINTS = FIT_SPLINE_A1_MIN_POINTS;
/** 单次 createEntity 的拟合点数上限（shared v2 契约同源）。 */
export const FIT_SPLINE_MAX_POINTS = SKETCH_EDIT_MAX_FIT_POINTS_V2;

export type SketchFitSplineFailureCode =
  | 'web-sketch-fit-spline/system-unavailable'
  | 'web-sketch-fit-spline/not-v2'
  | 'web-sketch-fit-spline/editor-not-enforce'
  | 'web-sketch-fit-spline/design-not-active'
  | 'web-sketch-fit-spline/write-target-changed'
  | 'web-sketch-fit-spline/invalid-frame'
  | 'web-sketch-fit-spline/too-few-points'
  | 'web-sketch-fit-spline/too-many-points'
  | 'web-sketch-fit-spline/invalid-point'
  | 'web-sketch-fit-spline/duplicate-points'
  | 'web-sketch-fit-spline/closed-unsupported'
  | 'web-sketch-fit-spline/one-sided-derivative'
  | 'web-sketch-fit-spline/invalid-derivative'
  | 'web-sketch-fit-spline/invalid-geometry'
  | 'web-sketch-fit-spline/singular-system'
  | 'web-sketch-fit-spline/sample-failed';

/** 本地 fail-closed 结果（`zeroWrite` 恒 true：调用方不得再发写请求）。 */
export interface SketchFitSplineFailure {
  readonly ok: false;
  readonly code: SketchFitSplineFailureCode;
  readonly path: string;
  readonly message: string;
  /** i18n 文案键（UI 以本地化 toast 呈现；message 只作诊断细节）。 */
  readonly messageKey: string;
  readonly reason?: string;
  readonly zeroWrite: true;
}

const MESSAGE_KEYS: Readonly<Record<SketchFitSplineFailureCode, string>> = Object.freeze({
  'web-sketch-fit-spline/system-unavailable': 'partStudio.sketch.create.toasts.fitSplineSystemNotReady',
  'web-sketch-fit-spline/not-v2': 'partStudio.sketch.create.toasts.fitSplineNotV2',
  'web-sketch-fit-spline/editor-not-enforce': 'partStudio.sketch.create.toasts.fitSplineEditorNotEnforce',
  'web-sketch-fit-spline/design-not-active': 'partStudio.sketch.create.toasts.fitSplineDesignNotActive',
  'web-sketch-fit-spline/write-target-changed': 'partStudio.sketch.create.toasts.fitSplineWriteTargetChanged',
  'web-sketch-fit-spline/invalid-frame': 'partStudio.sketch.create.toasts.fitSplineInvalidFrame',
  'web-sketch-fit-spline/too-few-points': 'partStudio.sketch.create.toasts.fitSplineTooFewPoints',
  'web-sketch-fit-spline/too-many-points': 'partStudio.sketch.create.toasts.fitSplineTooManyPoints',
  'web-sketch-fit-spline/invalid-point': 'partStudio.sketch.create.toasts.fitSplineInvalidPoint',
  'web-sketch-fit-spline/duplicate-points': 'partStudio.sketch.create.toasts.fitSplineDuplicatePoints',
  'web-sketch-fit-spline/closed-unsupported': 'partStudio.sketch.create.toasts.fitSplineClosedUnsupported',
  'web-sketch-fit-spline/one-sided-derivative': 'partStudio.sketch.create.toasts.fitSplineOneSidedDerivative',
  'web-sketch-fit-spline/invalid-derivative': 'partStudio.sketch.create.toasts.fitSplineInvalidDerivative',
  'web-sketch-fit-spline/invalid-geometry': 'partStudio.sketch.create.toasts.fitSplineInvalidGeometry',
  'web-sketch-fit-spline/singular-system': 'partStudio.sketch.create.toasts.fitSplineSingularSystem',
  'web-sketch-fit-spline/sample-failed': 'partStudio.sketch.create.toasts.fitSplineSampleFailed',
});

function failure(
  code: SketchFitSplineFailureCode,
  path: string,
  message: string,
  reason?: string,
): SketchFitSplineFailure {
  return {
    ok: false,
    code,
    path,
    message,
    messageKey: MESSAGE_KEYS[code],
    ...(reason === undefined ? {} : { reason }),
    zeroWrite: true,
  };
}

// =============================================================================
// Draft / validation
// =============================================================================

export interface FitSplineDraft {
  /** 点击顺序的拟合点（局部 (u,v)）。 */
  readonly points: readonly SketchPoint2[];
}

/** 工具创建的 A1 语义：open、无端点导数（natural）。 */
export function fitSplineGeometryFromDraft(draft: FitSplineDraft): FitSplineEntityGeometry {
  return {
    kind: 'fitSpline',
    points: draft.points.map((point) => ({ x: point.u, y: point.v })),
    closed: false,
  };
}

function isFiniteLocalPoint(point: SketchPoint2 | undefined): point is SketchPoint2 {
  return point !== undefined
    && Number.isFinite(point.u)
    && Number.isFinite(point.v);
}

function isFiniteSharedPoint(point: { readonly x: unknown; readonly y: unknown } | undefined): boolean {
  return point !== undefined
    && typeof point.x === 'number'
    && Number.isFinite(point.x)
    && typeof point.y === 'number'
    && Number.isFinite(point.y);
}

function sameSharedPoint(
  left: { readonly x: number; readonly y: number },
  right: { readonly x: number; readonly y: number },
): boolean {
  return left.x === right.x && left.y === right.y;
}

function isZeroSharedVector(point: { readonly x: number; readonly y: number }): boolean {
  return point.x === 0 && point.y === 0;
}

/** shared A1 稳定失败原因 → web 稳定失败码（一一对应，不合并语义）。 */
function failureForA1Reason(
  reason: string,
  path: string,
  message: string,
): SketchFitSplineFailure {
  switch (reason) {
    case 'tooFewPoints':
      return failure('web-sketch-fit-spline/too-few-points', path, message, reason);
    case 'closedUnsupported':
      return failure('web-sketch-fit-spline/closed-unsupported', path, message, reason);
    case 'nonFinitePoint':
      return failure('web-sketch-fit-spline/invalid-point', path, message, reason);
    case 'nonFiniteDerivative':
    case 'zeroEndpointDerivative':
      return failure('web-sketch-fit-spline/invalid-derivative', path, message, reason);
    case 'duplicateFitPoints':
      return failure('web-sketch-fit-spline/duplicate-points', path, message, reason);
    case 'mixedEndpointConditions':
      return failure('web-sketch-fit-spline/one-sided-derivative', path, message, reason);
    case 'singularSystem':
      return failure('web-sketch-fit-spline/singular-system', path, message, reason);
    case 'notFitSpline':
    default:
      return failure('web-sketch-fit-spline/invalid-geometry', path, message, reason);
  }
}

export interface ValidatedFitSplineDraft {
  readonly geometry: FitSplineEntityGeometry;
  readonly sample: FitSplineA1Sample;
}

export type FitSplineDraftValidation =
  | { readonly ok: true; readonly value: ValidatedFitSplineDraft }
  | SketchFitSplineFailure;

/**
 * 提交前校验（纯函数）。接受完整 fitSpline 几何以便对 closed / 单侧导数 /
 * 重复点 / 非有限 / 过多点等形态做稳定 fail-closed；工具自身只产出
 * `closed:false`、无导数的 natural 几何。
 */
export function validateFitSplineGeometryForCreate(
  geometry: FitSplineEntityGeometry,
): FitSplineDraftValidation {
  if (geometry.kind !== 'fitSpline') {
    return failure(
      'web-sketch-fit-spline/invalid-geometry',
      'geometry.kind',
      'fitSpline creation requires fitSpline geometry',
      'notFitSpline',
    );
  }
  if (geometry.closed !== false) {
    return failure(
      'web-sketch-fit-spline/closed-unsupported',
      'geometry.closed',
      'A1 fitSpline creation supports open splines only',
      'closedUnsupported',
    );
  }
  const points = geometry.points;
  if (!Array.isArray(points) || points.length < FIT_SPLINE_MIN_POINTS) {
    return failure(
      'web-sketch-fit-spline/too-few-points',
      'geometry.points',
      `fitSpline requires at least ${FIT_SPLINE_MIN_POINTS} fit points`,
      'tooFewPoints',
    );
  }
  if (points.length > FIT_SPLINE_MAX_POINTS) {
    return failure(
      'web-sketch-fit-spline/too-many-points',
      'geometry.points',
      `fitSpline points must be at most ${FIT_SPLINE_MAX_POINTS}`,
      'tooManyPoints',
    );
  }
  for (let index = 0; index < points.length; index++) {
    if (!isFiniteSharedPoint(points[index])) {
      return failure(
        'web-sketch-fit-spline/invalid-point',
        `geometry.points[${index}]`,
        `fit point ${index} must be finite`,
        'nonFinitePoint',
      );
    }
  }
  for (let index = 1; index < points.length; index++) {
    if (sameSharedPoint(points[index - 1], points[index])) {
      return failure(
        'web-sketch-fit-spline/duplicate-points',
        `geometry.points[${index}]`,
        `adjacent fit points ${index - 1}/${index} are identical`,
        'duplicateFitPoints',
      );
    }
  }
  const startDerivative = geometry.startDerivative;
  const endDerivative = geometry.endDerivative;
  if ((startDerivative === undefined) !== (endDerivative === undefined)) {
    return failure(
      'web-sketch-fit-spline/one-sided-derivative',
      startDerivative === undefined ? 'geometry.startDerivative' : 'geometry.endDerivative',
      'startDerivative and endDerivative must both be present or both absent',
      'mixedEndpointConditions',
    );
  }
  if (startDerivative !== undefined && endDerivative !== undefined) {
    if (!isFiniteSharedPoint(startDerivative) || !isFiniteSharedPoint(endDerivative)) {
      return failure(
        'web-sketch-fit-spline/invalid-derivative',
        'geometry.startDerivative',
        'endpoint derivatives must be finite',
        'nonFiniteDerivative',
      );
    }
    if (isZeroSharedVector(startDerivative) || isZeroSharedVector(endDerivative)) {
      return failure(
        'web-sketch-fit-spline/invalid-derivative',
        'geometry.startDerivative',
        'zero endpoint derivatives are not valid clamped tangents',
        'zeroEndpointDerivative',
      );
    }
  }

  const built = buildFitSplineA1(geometry);
  if (!built.ok) {
    const diagnostic = built.diagnostics[0];
    const reason = typeof diagnostic?.details?.reason === 'string'
      ? diagnostic.details.reason
      : 'unknown';
    return failureForA1Reason(
      reason,
      diagnostic?.path ?? 'geometry',
      diagnostic?.message ?? 'fitSpline A1 evaluation failed',
    );
  }
  const sampled = sampleFitSplineA1(built.value);
  if (!sampled.ok) {
    return failure(
      'web-sketch-fit-spline/sample-failed',
      sampled.diagnostics[0]?.path ?? 'sample',
      'fitSpline A1 sampling failed',
    );
  }
  return { ok: true, value: { geometry, sample: sampled.value } };
}

/**
 * 工具草稿校验：只产出 open/natural 几何，再走完整 A1 校验。
 * 不足点/重复点/非有限点仍由同一失败码稳定拒收。
 */
export function validateFitSplineDraft(draft: FitSplineDraft): FitSplineDraftValidation {
  const points = draft.points;
  if (!Array.isArray(points) || points.length < FIT_SPLINE_MIN_POINTS) {
    return failure(
      'web-sketch-fit-spline/too-few-points',
      'draft.points',
      `fitSpline requires at least ${FIT_SPLINE_MIN_POINTS} fit points`,
      'tooFewPoints',
    );
  }
  for (let index = 0; index < points.length; index++) {
    if (!isFiniteLocalPoint(points[index])) {
      return failure(
        'web-sketch-fit-spline/invalid-point',
        `draft.points[${index}]`,
        `fit point ${index} must be finite`,
        'nonFinitePoint',
      );
    }
  }
  if (points.length > FIT_SPLINE_MAX_POINTS) {
    return failure(
      'web-sketch-fit-spline/too-many-points',
      'draft.points',
      `fitSpline points must be at most ${FIT_SPLINE_MAX_POINTS}`,
      'tooManyPoints',
    );
  }
  return validateFitSplineGeometryForCreate(fitSplineGeometryFromDraft(draft));
}

// =============================================================================
// Live preview (shared A1 sampler only)
// =============================================================================

/**
 * 预览采样：只复用 shared A1 `buildFitSplineA1` + `sampleFitSplineA1`
 * （8 samples/span）；A1 拒绝（重复点/非有限/单侧导/closed/奇异）返回
 * undefined，由工具画拟合点引导折线，绝不画近似曲线。
 */
export function sampleFitSplinePreview(
  points: readonly SketchPoint2[],
): readonly SketchPoint2[] | undefined {
  if (!Array.isArray(points) || points.length < FIT_SPLINE_MIN_POINTS)
    return undefined;
  if (points.length > FIT_SPLINE_MAX_POINTS)
    return undefined;
  const geometry = fitSplineGeometryFromDraft({ points });
  const built = buildFitSplineA1(geometry);
  if (!built.ok)
    return undefined;
  const sampled = sampleFitSplineA1(built.value);
  if (!sampled.ok)
    return undefined;
  return sampled.value.points.map((point) => ({ u: point.x, v: point.y }));
}

// =============================================================================
// Availability + commit
// =============================================================================

/** v2 设计只读视图（`UseSketchSystem.v2Design` 的结构子集）。 */
export interface SketchFitSplineV2DesignView {
  readonly design: SketchDesignV2Read;
  readonly activeSketchId?: string;
}

/**
 * 工具唯一写目标（`UseSketchSystem` 的结构子集）。本模块只调用
 * `applyV2Edit`；不存在 legacy `applyUpdate`/`updateSketch` 通道。
 */
export interface SketchFitSplineWriteSystem {
  readonly sketchV2Mode: SketchV2Mode;
  readonly sketchV2EditorMode: SketchV2EditorMode;
  readonly v2Design?: SketchFitSplineV2DesignView;
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

export interface SketchFitSplineAvailabilityOk {
  readonly ok: true;
  readonly design: SketchDesignV2Read;
  readonly frame: SketchPlaneFrame;
}

export type SketchFitSplineAvailability = SketchFitSplineAvailabilityOk | SketchFitSplineFailure;

/**
 * 可用性门：v2 模式非 off、编辑器 enforce、活动 v2 设计在场且与 store 活动
 * 草图一致、平面坐标架合法。任一失败 → zeroWrite 失败（工具不得开始绘制）。
 */
export function resolveSketchFitSplineAvailability(
  system: SketchFitSplineWriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchFitSplineAvailability {
  if (system === undefined)
    return failure('web-sketch-fit-spline/system-unavailable', 'sketchSystem', 'sketch system is not ready');
  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '')
    return failure('web-sketch-fit-spline/design-not-active', 'sketch.activeSketchId', 'no active sketch');
  if (system.sketchV2Mode === 'off')
    return failure('web-sketch-fit-spline/not-v2', 'VITE_SKETCH_V2_MODE', 'sketch v2 mode is off');
  if (system.sketchV2EditorMode !== 'enforce') {
    return failure(
      'web-sketch-fit-spline/editor-not-enforce',
      'VITE_SKETCH_V2_EDITOR',
      'sketch v2 edits require VITE_SKETCH_V2_EDITOR=enforce',
    );
  }
  const view = system.v2Design;
  if (view === undefined)
    return failure('web-sketch-fit-spline/design-not-active', 'sketchDesign', 'no v2 design is loaded');
  if (view.activeSketchId !== undefined && view.activeSketchId !== activeSketchId) {
    return failure(
      'web-sketch-fit-spline/design-not-active',
      'sketchDesign.activeSketchId',
      'the loaded v2 design does not belong to the active sketch',
    );
  }
  const frame = sketchV2PlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return failure(
      'web-sketch-fit-spline/invalid-frame',
      'definition.plane.resolvedFrame',
      'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
    );
  }
  return { ok: true, design: view.design, frame };
}

/**
 * 工具启动后 store 活动草图被切换：写目标变化（独立稳定码、零写）。
 */
export function sketchFitSplineWriteTargetChanged(): SketchFitSplineFailure {
  return failure(
    'web-sketch-fit-spline/write-target-changed',
    'sketch.activeSketchId',
    'the active sketch changed after the fitSpline tool started',
  );
}

export interface CommitSketchFitSplineInput {
  readonly system: SketchFitSplineWriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly draft: FitSplineDraft;
  /** 新建曲线类别（构造模式=construction）；缺省 normal。 */
  readonly entityClass?: SketchEntityClass;
}

export type SketchFitSplineCommitResult =
  | { readonly ok: true; readonly outcome: SketchV2EditOutcome }
  | SketchFitSplineFailure;

/**
 * 唯一提交入口：可用性 + 草稿校验全部通过后，**一次** `applyV2Edit` 批次
 * （单个 createEntity fitSpline op）。本地失败不调用 `applyV2Edit`；服务端
 * 结果（含 idMap）原样返回，由 `applyV2Edit` 合并/透出。
 */
export async function commitSketchFitSpline(
  input: CommitSketchFitSplineInput,
): Promise<SketchFitSplineCommitResult> {
  const system = input.system;
  if (system === undefined)
    return failure('web-sketch-fit-spline/system-unavailable', 'sketchSystem', 'sketch system is not ready');
  const availability = resolveSketchFitSplineAvailability(system, input.activeSketchId);
  if (!availability.ok)
    return availability;
  const validated = validateFitSplineDraft(input.draft);
  if (!validated.ok)
    return validated;

  const outcome = await system.applyV2Edit((builder) => {
    // draftKey 由 builder 按批次分配（批次内唯一、跨批次不重用）；稳定
    // entity/vertex ID 只来自服务端 idMap，工具不铸造身份。
    builder.createEntity({
      entityClass: input.entityClass ?? 'normal',
      geometry: validated.value.geometry,
    });
  });
  return { ok: true, outcome };
}

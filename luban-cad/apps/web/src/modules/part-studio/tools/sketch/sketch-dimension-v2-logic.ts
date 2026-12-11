/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07（default off）：尺寸工具 v2 写路径纯逻辑（创建 driving 尺寸）。
 *
 * 本切片子族（按 shared `SKETCH_DIMENSION_SUBFAMILY_SPECS`）：
 * - `horizontal` / `vertical`：两个 vertex（role `from`/`to`），名义 Δx/Δy；
 * - `minimumDistance`：两个 entity（point/point、point/line、parallel
 *   line/line；`minimumDistanceForm: 'two-entities'`），与 v2 显示切片同形态；
 * - `angle`：两个 line entity（role `a`/`b`），branch 按几何显式写
 *   `acute`/`obtuse`（画出的射线夹角 ≤90° → acute，否则 obtuse）；
 * - `diameter`：circle（v1 单尺寸工具同口径：圆默认直径）；
 * - `radius`：arc（弧默认半径）；
 * - `conicRho`：单个 conic entity（role `rho`），nominal 为无量纲 ratio，
 *   严格 0<rho<1；预填值取设计事实 `conic.geometry.rho`（不发明 0.5）。
 *
 * 明确后置（不在本切片、也不会被本工具推断出来）：`arcLength`（私有 solver
 * 支持未在公开仓验证，fail-closed 不暴露）、`splinePoint`、`sketchToPlane`、
 * `centerline`；表达式输入；既有尺寸拾取/内联编辑/驱动从动切换。见证据文档。
 *
 * 边界（硬约束）：
 * - 只在活动草图有严格解析的 v2 设计、`VITE_SKETCH_V2_EDITOR=enforce`、
 *   `VITE_SKETCH_V2_MODE≠off` 时进入 v2；否则 plan=`v1`，调用方走既有 v1
 *   事件桥（逐字不变）。
 * - 进入 v2 后写目标/设计身份/平面帧/拾取身份任一失效 → 稳定 fail-closed
 *   （零 `applyV2Edit`，绝不回退 legacy `applyUpdate`/`updateSketchConstraint`）。
 * - 一次提交 = 一次 `applyV2Edit` = 单个 `createConstraint`（`constraintKind:
 *   'dimension'` + `dimension` 载荷）。不写 v1、不铸造持久 ID、不新增 undo
 *   状态机、不注册工具。
 * - 所有测量值来自 design nominal（vertex.nominal / 实体名义几何）；不读
 *   solved 状态、不读存储的 dimension.nominal 数值。
 * - 绑定角色：horizontal/vertical 顶点 role `from`/`to`（与 shared RPC 测试
 *   先例一致）；minimumDistance/angle entity role `a`/`b`（与 polygon angle
 *   先例一致）；radius/diameter entity role `curve`；conicRho entity role
 *   `rho`（与 SK-C13 先例一致）。shared 只要求 role 非空，子族/形状由
 *   parser 校验。
 */

import i18next from 'i18next';
import {
  isValidConicRho,
  sketchVertexRoleForEntity,
  type PersistedExpression,
  type Quantity,
  type SketchDesignV2Read,
  type SketchDimensionConstraint,
  type SketchEntityId,
  type SketchEntityKind,
  type SketchEntityV2,
  type SketchPoint2,
  type SketchVertexV2,
} from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchEditBindingInputV2,
  SketchV2EditFailureOutcome,
  SketchV2EditOutcome,
  SketchV2EditorMode,
} from '../../internal/sketch-v2-editor.js';
import type { SketchV2Mode } from '../../internal/sketch-v2-readsurface.js';
import type { SketchV2DimensionPick } from '../../internal/sketch-v2-dimension-pick.js';
import type { SketchPlaneFrame } from './sketch-plane.js';
import { sketchV2PlaneFrameFromDesign } from './sketch-v2-plane-frame.js';
import { sketchPlaneFramesMatch } from './sketch-v2-write-logic.js';

const EPS = 1e-9;
const DEGREES_PER_RADIAN = 180 / Math.PI;

// =============================================================================
// Scope
// =============================================================================

/** 本切片可创建的尺寸子族（arcLength 等见文件头后置说明）。 */
export type SketchDimensionV2Subfamily =
  | 'horizontal'
  | 'vertical'
  | 'minimumDistance'
  | 'angle'
  | 'diameter'
  | 'radius'
  | 'conicRho';

export type SketchDimensionV2QuantityKind = 'length' | 'angle' | 'ratio';

/** v1 值弹层可消费的 UI 种类（conicRho 复用非角度数值通道 + 单位覆盖）。 */
export type SketchDimensionV2UiKind = 'distance' | 'radius' | 'diameter' | 'angle';

export type SketchDimensionV2UnitSuffix = 'mm' | 'deg' | 'ratio';

export type SketchDimensionV2AngleBranch = 'acute' | 'obtuse';

// =============================================================================
// Availability / dispatch plan
// =============================================================================

export interface SketchDimensionV2DesignView {
  readonly design: SketchDesignV2Read;
  readonly activeSketchId?: string;
}

/**
 * 工具唯一写目标（`UseSketchSystem` 的结构子集）。只调用 `applyV2Edit`；
 * legacy `applyUpdate`/`applyConstraintValue` 仅由调用方 v1 分支使用。
 */
export interface SketchDimensionV2WriteSystem {
  readonly sketchV2Mode: SketchV2Mode;
  readonly sketchV2EditorMode: SketchV2EditorMode;
  /**
   * Phase A（default off）：`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` 生效模式。
   * 仅 enforce 时值弹层允许表达式输入；缺省/缺字段 = off（既有行为不变）。
   */
  readonly sketchV2DimensionExpressionMode?: 'off' | 'enforce';
  readonly v2Design?: SketchDimensionV2DesignView;
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

export type SketchDimensionV2FailureCode =
  | 'web-sketch-dimension-v2/system-unavailable'
  | 'web-sketch-dimension-v2/not-v2'
  | 'web-sketch-dimension-v2/editor-not-enforce'
  | 'web-sketch-dimension-v2/design-not-active'
  | 'web-sketch-dimension-v2/write-target-changed'
  | 'web-sketch-dimension-v2/invalid-frame'
  | 'web-sketch-dimension-v2/pick-required'
  | 'web-sketch-dimension-v2/pick-wrong-kind'
  | 'web-sketch-dimension-v2/stale-pick'
  | 'web-sketch-dimension-v2/invalid-value'
  | 'web-sketch-dimension-v2/ratio-out-of-range'
  | 'web-sketch-dimension-v2/degenerate-geometry'
  // C2-W02：v2 尺寸内联编辑（既有尺寸 → updateConstraintDimension）。
  | 'web-sketch-dimension-v2/stale-dimension'
  | 'web-sketch-dimension-v2/dimension-not-editable'
  // Phase A：driven 尺寸拒绝表达式（strict parser 同一红线）。
  | 'web-sketch-dimension-v2/expression-not-driving'
  // Phase B（default off）：显式 driving ↔ driven 切换（单 updateConstraintDimension）。
  | 'web-sketch-dimension-v2/driving-unchanged'
  | 'web-sketch-dimension-v2/expression-clear-required'
  | 'web-sketch-dimension-v2/expression-not-applicable';

export interface SketchDimensionV2Failure {
  readonly ok: false;
  readonly code: SketchDimensionV2FailureCode;
  readonly path: string;
  readonly message: string;
  /** i18n 文案键（稳定码作为 `{{code}}` 参数可见）。 */
  readonly messageKey: string;
  readonly zeroWrite: true;
}

const MESSAGE_KEYS: Readonly<Record<SketchDimensionV2FailureCode, string>> = Object.freeze({
  'web-sketch-dimension-v2/system-unavailable':
    'partStudio.sketch.dimension.v2.toasts.systemNotReady',
  'web-sketch-dimension-v2/not-v2':
    'partStudio.sketch.dimension.v2.toasts.notV2',
  'web-sketch-dimension-v2/editor-not-enforce':
    'partStudio.sketch.dimension.v2.toasts.editorNotEnforce',
  'web-sketch-dimension-v2/design-not-active':
    'partStudio.sketch.dimension.v2.toasts.designNotActive',
  'web-sketch-dimension-v2/write-target-changed':
    'partStudio.sketch.dimension.v2.toasts.writeTargetChanged',
  'web-sketch-dimension-v2/invalid-frame':
    'partStudio.sketch.dimension.v2.toasts.invalidFrame',
  'web-sketch-dimension-v2/pick-required':
    'partStudio.sketch.dimension.v2.toasts.pickRequired',
  'web-sketch-dimension-v2/pick-wrong-kind':
    'partStudio.sketch.dimension.v2.toasts.pickWrongKind',
  'web-sketch-dimension-v2/stale-pick':
    'partStudio.sketch.dimension.v2.toasts.stalePick',
  'web-sketch-dimension-v2/invalid-value':
    'partStudio.sketch.dimension.v2.toasts.invalidValue',
  'web-sketch-dimension-v2/ratio-out-of-range':
    'partStudio.sketch.dimension.v2.toasts.ratioOutOfRange',
  'web-sketch-dimension-v2/degenerate-geometry':
    'partStudio.sketch.dimension.v2.toasts.degenerateGeometry',
  'web-sketch-dimension-v2/stale-dimension':
    'partStudio.sketch.dimension.v2.toasts.staleDimension',
  'web-sketch-dimension-v2/dimension-not-editable':
    'partStudio.sketch.dimension.v2.toasts.notEditable',
  'web-sketch-dimension-v2/expression-not-driving':
    'partStudio.sketch.dimension.v2.expression.requiresDriving',
  'web-sketch-dimension-v2/driving-unchanged':
    'partStudio.sketch.dimension.v2.toasts.drivingUnchanged',
  'web-sketch-dimension-v2/expression-clear-required':
    'partStudio.sketch.dimension.v2.toasts.expressionClearRequired',
  'web-sketch-dimension-v2/expression-not-applicable':
    'partStudio.sketch.dimension.v2.toasts.expressionNotApplicable',
});

function failure(
  code: SketchDimensionV2FailureCode,
  path: string,
  message: string,
): SketchDimensionV2Failure {
  return {
    ok: false,
    code,
    path,
    message,
    messageKey: MESSAGE_KEYS[code],
    zeroWrite: true,
  };
}

/**
 * C2-W02：供内联编辑纯逻辑复用的失败构造器（同一 `zeroWrite`/i18n 映射，
 * 不新增第二失败形状）。
 */
export function makeSketchDimensionV2Failure(
  code: SketchDimensionV2FailureCode,
  path: string,
  message: string,
): SketchDimensionV2Failure {
  return failure(code, path, message);
}

export interface SketchDimensionV2AvailabilityOk {
  readonly ok: true;
  readonly design: SketchDesignV2Read;
  readonly frame: SketchPlaneFrame;
}

export type SketchDimensionV2Availability =
  | SketchDimensionV2AvailabilityOk
  | SketchDimensionV2Failure;

/**
 * 启动分派门（与 C2-W06 约束工具同口径）：
 * - 无系统 / editor 非 enforce / v2 mode off / 无 v2 设计视图 → `v1`；
 * - 已进入 v2 面但写目标/设计/平面不可用 → `blocked`（稳定码，零写）。
 */
export type SketchDimensionV2PlanDispatch =
  | { readonly kind: 'v1' }
  | {
      readonly kind: 'v2';
      readonly design: SketchDesignV2Read;
      readonly frame: SketchPlaneFrame;
    }
  | { readonly kind: 'blocked'; readonly failure: SketchDimensionV2Failure };

export function resolveSketchDimensionV2Dispatch(
  system: SketchDimensionV2WriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchDimensionV2PlanDispatch {
  if (system === undefined) return { kind: 'v1' };
  if (system.sketchV2EditorMode !== 'enforce') return { kind: 'v1' };
  if (system.sketchV2Mode === 'off') return { kind: 'v1' };
  const view = system.v2Design;
  if (view === undefined) return { kind: 'v1' };

  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '') {
    return {
      kind: 'blocked',
      failure: failure(
        'web-sketch-dimension-v2/design-not-active',
        'sketch.activeSketchId',
        'no active sketch',
      ),
    };
  }
  if (view.activeSketchId === undefined || view.activeSketchId !== activeSketchId) {
    return {
      kind: 'blocked',
      failure: failure(
        'web-sketch-dimension-v2/write-target-changed',
        'sketchDesign.activeSketchId',
        'the loaded v2 design does not belong to the active sketch',
      ),
    };
  }
  const frame = sketchV2PlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return {
      kind: 'blocked',
      failure: failure(
        'web-sketch-dimension-v2/invalid-frame',
        'definition.plane.resolvedFrame',
        'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
      ),
    };
  }
  return { kind: 'v2', design: view.design, frame };
}

/**
 * 工具已进入 v2 后的每次点击/提交守卫：任一前提消失都稳定 fail-closed，
 * 绝不静默切回 v1。
 */
export function resolveSketchDimensionV2Availability(
  system: SketchDimensionV2WriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchDimensionV2Availability {
  if (system === undefined)
    return failure(
      'web-sketch-dimension-v2/system-unavailable',
      'sketchSystem',
      'sketch system is not ready',
    );
  if (system.sketchV2EditorMode !== 'enforce') {
    return failure(
      'web-sketch-dimension-v2/editor-not-enforce',
      'VITE_SKETCH_V2_EDITOR',
      'sketch v2 edits require VITE_SKETCH_V2_EDITOR=enforce',
    );
  }
  if (system.sketchV2Mode === 'off') {
    return failure(
      'web-sketch-dimension-v2/not-v2',
      'VITE_SKETCH_V2_MODE',
      'sketch v2 mode is off',
    );
  }
  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '') {
    return failure(
      'web-sketch-dimension-v2/design-not-active',
      'sketch.activeSketchId',
      'no active sketch',
    );
  }
  const view = system.v2Design;
  if (view === undefined) {
    return failure(
      'web-sketch-dimension-v2/design-not-active',
      'sketchDesign',
      'no v2 design is loaded',
    );
  }
  if (view.activeSketchId === undefined || view.activeSketchId !== activeSketchId) {
    return failure(
      'web-sketch-dimension-v2/write-target-changed',
      'sketchDesign.activeSketchId',
      'the loaded v2 design does not belong to the active sketch',
    );
  }
  const frame = sketchV2PlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return failure(
      'web-sketch-dimension-v2/invalid-frame',
      'definition.plane.resolvedFrame',
      'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
    );
  }
  return { ok: true, design: view.design, frame };
}

/** 工具启动后 store 活动草图被切换（独立稳定码、零写）。 */
export function sketchDimensionV2WriteTargetChanged(): SketchDimensionV2Failure {
  return failure(
    'web-sketch-dimension-v2/write-target-changed',
    'sketch.activeSketchId',
    'the active sketch changed after the dimension tool started',
  );
}

// =============================================================================
// Design index + nominal geometry helpers
// =============================================================================

interface DesignIndex {
  readonly entities: ReadonlyMap<string, SketchEntityV2>;
  readonly vertices: ReadonlyMap<string, SketchVertexV2>;
}

function indexDesign(design: SketchDesignV2Read): DesignIndex {
  return {
    entities: new Map(design.definition.entities.map((entity) => [entity.id, entity] as const)),
    vertices: new Map(design.definition.vertices.map((vertex) => [vertex.id, vertex] as const)),
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFinitePoint(value: unknown): value is SketchPoint2 {
  if (typeof value !== 'object' || value === null)
    return false;
  const point = value as { readonly x?: unknown; readonly y?: unknown };
  return isFiniteNumber(point.x) && isFiniteNumber(point.y);
}

interface LineGeometry {
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
}

function lineGeometryOf(entity: SketchEntityV2): LineGeometry | undefined {
  if (entity.kind !== 'line')
    return undefined;
  const { start, end } = entity.geometry;
  if (!isFinitePoint(start) || !isFinitePoint(end))
    return undefined;
  if (Math.hypot(end.x - start.x, end.y - start.y) <= EPS)
    return undefined;
  return { start: { x: start.x, y: start.y }, end: { x: end.x, y: end.y } };
}

function circularRadiusOf(entity: SketchEntityV2): number | undefined {
  if (entity.kind !== 'circle' && entity.kind !== 'arc')
    return undefined;
  const { radius } = entity.geometry;
  return isFiniteNumber(radius) && radius > 0 ? radius : undefined;
}

function pointPositionOf(entity: SketchEntityV2): SketchPoint2 | undefined {
  if (entity.kind !== 'point' || !isFinitePoint(entity.geometry.position))
    return undefined;
  return { x: entity.geometry.position.x, y: entity.geometry.position.y };
}

function distance(a: SketchPoint2, b: SketchPoint2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 点到无限直线距离（minimumDistance point/line 语义）。 */
function perpendicularDistance(point: SketchPoint2, line: LineGeometry): number | undefined {
  const dx = line.end.x - line.start.x;
  const dy = line.end.y - line.start.y;
  const length = Math.hypot(dx, dy);
  if (!(length > EPS))
    return undefined;
  const value = Math.abs((point.x - line.start.x) * dy - (point.y - line.start.y) * dx) / length;
  return Number.isFinite(value) ? value : undefined;
}

function crossProduct(a: LineGeometry, b: LineGeometry): number {
  const adx = a.end.x - a.start.x;
  const ady = a.end.y - a.start.y;
  const bdx = b.end.x - b.start.x;
  const bdy = b.end.y - b.start.y;
  return adx * bdy - ady * bdx;
}

/** 两线平行判定（相对叉积容差，显示切片同口径）。 */
function linesAreParallel(a: LineGeometry, b: LineGeometry): boolean {
  const lengthA = Math.hypot(a.end.x - a.start.x, a.end.y - a.start.y);
  const lengthB = Math.hypot(b.end.x - b.start.x, b.end.y - b.start.y);
  if (!(lengthA > EPS) || !(lengthB > EPS))
    return false;
  return Math.abs(crossProduct(a, b)) <= EPS * lengthA * lengthB;
}

/** 两平行无限直线的垂距；非平行/退化返回 undefined。 */
function parallelLineDistance(a: LineGeometry, b: LineGeometry): number | undefined {
  if (!linesAreParallel(a, b))
    return undefined;
  const dx = a.end.x - a.start.x;
  const dy = a.end.y - a.start.y;
  const length = Math.hypot(dx, dy);
  if (!(length > EPS))
    return undefined;
  const value = Math.abs((b.start.x - a.start.x) * dy - (b.start.y - a.start.y) * dx) / length;
  return Number.isFinite(value) ? value : undefined;
}

function lineIntersection(a: LineGeometry, b: LineGeometry): SketchPoint2 | undefined {
  const ax = a.end.x - a.start.x;
  const ay = a.end.y - a.start.y;
  const bx = b.end.x - b.start.x;
  const by = b.end.y - b.start.y;
  const cross = ax * by - ay * bx;
  const lengthA = Math.hypot(ax, ay);
  const lengthB = Math.hypot(bx, by);
  if (
    !(lengthA > EPS)
    || !(lengthB > EPS)
    || Math.abs(cross) <= EPS * lengthA * lengthB
  ) {
    return undefined;
  }
  const dx = b.start.x - a.start.x;
  const dy = b.start.y - a.start.y;
  const t = (dx * by - dy * bx) / cross;
  const point = { x: a.start.x + ax * t, y: a.start.y + ay * t };
  return isFinitePoint(point) ? point : undefined;
}

function fartherEndpoint(line: LineGeometry, vertex: SketchPoint2): SketchPoint2 {
  const toStart = (line.start.x - vertex.x) ** 2 + (line.start.y - vertex.y) ** 2;
  const toEnd = (line.end.x - vertex.x) ** 2 + (line.end.y - vertex.y) ** 2;
  return toStart >= toEnd ? line.start : line.end;
}

/** 两射线夹角（度，0..180）；退化射线 → undefined。 */
function rayAngleDegrees(
  vertex: SketchPoint2,
  a: SketchPoint2,
  b: SketchPoint2,
): number | undefined {
  const ax = a.x - vertex.x;
  const ay = a.y - vertex.y;
  const bx = b.x - vertex.x;
  const by = b.y - vertex.y;
  const lengthA = Math.hypot(ax, ay);
  const lengthB = Math.hypot(bx, by);
  if (!(lengthA > EPS) || !(lengthB > EPS))
    return undefined;
  const cosine = Math.min(1, Math.max(-1, (ax * bx + ay * by) / (lengthA * lengthB)));
  const degrees = Math.acos(cosine) * DEGREES_PER_RADIAN;
  return Number.isFinite(degrees) ? degrees : undefined;
}

function vertexNominal(vertex: SketchVertexV2): SketchPoint2 | undefined {
  return isFinitePoint(vertex.nominal) ? { x: vertex.nominal.x, y: vertex.nominal.y } : undefined;
}

// =============================================================================
// Inference / measurement / binding
// =============================================================================

export type SketchDimensionV2InvalidReason =
  | 'singlePoint'
  | 'lineNeedsSecondEntity'
  | 'unsupportedPair'
  | 'zeroDistance'
  | 'degenerateGeometry'
  | 'duplicatePick'
  | 'tooManyPicks';

export interface SketchDimensionV2Plan {
  readonly subfamily: SketchDimensionV2Subfamily;
  readonly quantityKind: SketchDimensionV2QuantityKind;
  /** v1 值弹层的 UI 种类（决定单位换算与对话框形态）。 */
  readonly uiKind: SketchDimensionV2UiKind;
  readonly unitSuffix: SketchDimensionV2UnitSuffix;
  /** 显示单位预填值：长度 mm、角度 °、rho 无量纲。 */
  readonly nominalDisplay: number;
  /** 契约单位测量值：长度 mm、角度 rad、rho 无量纲。 */
  readonly nominalContract: number;
  readonly branch?: SketchDimensionV2AngleBranch;
  readonly minimumDistanceForm?: 'two-entities';
  readonly bindings: readonly SketchEditBindingInputV2[];
}

export type SketchDimensionV2Inference =
  | { readonly kind: 'pending' }
  | { readonly kind: 'invalid'; readonly reason: SketchDimensionV2InvalidReason }
  | { readonly kind: 'complete'; readonly plan: SketchDimensionV2Plan };

export type SketchDimensionV2BuildResult =
  | { readonly ok: true; readonly plan: SketchDimensionV2Plan }
  | { readonly ok: false; readonly reason: SketchDimensionV2InvalidReason };

/** RPC binding ref 的结构 role 是 identity 口径（不含 `point`）；运行期由 shared
 *  `isSketchVertexRole` 统一接受。此处只做类型收敛（不改值，同 C2-W06 先例）。 */
type SketchEditVertexRole = Extract<
  SketchEditBindingInputV2['ref'],
  { readonly kind: 'vertex' }
>['role'];

function bindingVertex(
  pick: Extract<SketchV2DimensionPick, { readonly kind: 'vertex' }>,
  role: string,
): SketchEditBindingInputV2 {
  return {
    ref: {
      kind: 'vertex',
      entityId: pick.entityId,
      vertexId: pick.vertexId,
      role: pick.role as unknown as SketchEditVertexRole,
    },
    role,
  };
}

function bindingEntity(entityId: string, role: string): SketchEditBindingInputV2 {
  return { ref: { kind: 'entity', entityId: entityId as SketchEntityId }, role };
}

interface MinimumDistanceEntity {
  readonly entityId: string;
  readonly entityKind: SketchEntityKind;
}

/**
 * minimumDistance 的实体归一点：
 * - entity 拾取原样；
 * - point 实体的持久 vertex 拾取 → 其 owner point entity（稳定 entityId，
 *   语义就是该点；不把 line/arc 端点“升级”成整条曲线）。
 */
function minimumDistanceEntity(pick: SketchV2DimensionPick): MinimumDistanceEntity | undefined {
  if (pick.kind === 'entity')
    return { entityId: pick.entityId, entityKind: pick.entityKind };
  if (pick.entityKind === 'point')
    return { entityId: pick.entityId, entityKind: 'point' };
  return undefined;
}

function invalid(reason: SketchDimensionV2InvalidReason): SketchDimensionV2BuildResult {
  return { ok: false, reason };
}

function buildPlan(
  design: SketchDesignV2Read,
  subfamily: SketchDimensionV2Subfamily,
  picks: readonly SketchV2DimensionPick[],
): SketchDimensionV2BuildResult {
  const index = indexDesign(design);

  const horizontalOrVertical = (kind: 'horizontal' | 'vertical'): SketchDimensionV2BuildResult => {
    if (picks.length !== 2 || picks[0]?.kind !== 'vertex' || picks[1]?.kind !== 'vertex')
      return invalid('unsupportedPair');
    const firstVertex = index.vertices.get(picks[0].vertexId);
    const secondVertex = index.vertices.get(picks[1].vertexId);
    const first = firstVertex === undefined ? undefined : vertexNominal(firstVertex);
    const second = secondVertex === undefined ? undefined : vertexNominal(secondVertex);
    if (first === undefined || second === undefined)
      return invalid('degenerateGeometry');
    const delta = kind === 'horizontal'
      ? Math.abs(second.x - first.x)
      : Math.abs(second.y - first.y);
    if (!(delta > EPS) || !Number.isFinite(delta))
      return invalid('zeroDistance');
    return {
      ok: true,
      plan: {
        subfamily: kind,
        quantityKind: 'length',
        uiKind: 'distance',
        unitSuffix: 'mm',
        nominalDisplay: delta,
        nominalContract: delta,
        bindings: [bindingVertex(picks[0], 'from'), bindingVertex(picks[1], 'to')],
      },
    };
  };

  const minimumDistance = (): SketchDimensionV2BuildResult => {
    if (picks.length !== 2)
      return invalid('unsupportedPair');
    const first = minimumDistanceEntity(picks[0]!);
    const second = minimumDistanceEntity(picks[1]!);
    if (first === undefined || second === undefined)
      return invalid('unsupportedPair');
    const firstEntity = index.entities.get(first.entityId);
    const secondEntity = index.entities.get(second.entityId);
    if (firstEntity === undefined || secondEntity === undefined)
      return invalid('degenerateGeometry');

    let measured: number | undefined;
    const firstIsPoint = first.entityKind === 'point';
    const secondIsPoint = second.entityKind === 'point';
    if (firstIsPoint && secondIsPoint) {
      const a = pointPositionOf(firstEntity);
      const b = pointPositionOf(secondEntity);
      measured = a === undefined || b === undefined ? undefined : distance(a, b);
    } else if (firstIsPoint && second.entityKind === 'line') {
      const point = pointPositionOf(firstEntity);
      const line = lineGeometryOf(secondEntity);
      measured = point === undefined || line === undefined ? undefined : perpendicularDistance(point, line);
    } else if (secondIsPoint && first.entityKind === 'line') {
      const point = pointPositionOf(secondEntity);
      const line = lineGeometryOf(firstEntity);
      measured = point === undefined || line === undefined ? undefined : perpendicularDistance(point, line);
    } else if (first.entityKind === 'line' && second.entityKind === 'line') {
      const lineA = lineGeometryOf(firstEntity);
      const lineB = lineGeometryOf(secondEntity);
      if (lineA === undefined || lineB === undefined || !linesAreParallel(lineA, lineB))
        return invalid('unsupportedPair');
      measured = parallelLineDistance(lineA, lineB);
    } else {
      return invalid('unsupportedPair');
    }
    if (measured === undefined || !Number.isFinite(measured))
      return invalid('degenerateGeometry');
    if (!(measured > EPS))
      return invalid('zeroDistance');
    return {
      ok: true,
      plan: {
        subfamily: 'minimumDistance',
        quantityKind: 'length',
        uiKind: 'distance',
        unitSuffix: 'mm',
        nominalDisplay: measured,
        nominalContract: measured,
        minimumDistanceForm: 'two-entities',
        bindings: [bindingEntity(first.entityId, 'a'), bindingEntity(second.entityId, 'b')],
      },
    };
  };

  const angle = (): SketchDimensionV2BuildResult => {
    if (
      picks.length !== 2
      || picks[0]?.kind !== 'entity'
      || picks[0].entityKind !== 'line'
      || picks[1]?.kind !== 'entity'
      || picks[1].entityKind !== 'line'
    ) {
      return invalid('unsupportedPair');
    }
    const firstEntity = index.entities.get(picks[0].entityId);
    const secondEntity = index.entities.get(picks[1].entityId);
    const lineA = firstEntity === undefined ? undefined : lineGeometryOf(firstEntity);
    const lineB = secondEntity === undefined ? undefined : lineGeometryOf(secondEntity);
    if (lineA === undefined || lineB === undefined)
      return invalid('degenerateGeometry');
    if (linesAreParallel(lineA, lineB))
      return invalid('unsupportedPair');
    const vertex = lineIntersection(lineA, lineB);
    if (vertex === undefined)
      return invalid('degenerateGeometry');
    const rayA = fartherEndpoint(lineA, vertex);
    const rayB = fartherEndpoint(lineB, vertex);
    const degrees = rayAngleDegrees(vertex, rayA, rayB);
    if (degrees === undefined || degrees <= EPS || degrees >= 180 - EPS)
      return invalid('degenerateGeometry');
    // 画出的射线夹角即尺寸值：≤90° 记 acute，否则 obtuse（显式写 branch）。
    const branch: SketchDimensionV2AngleBranch = degrees <= 90 + EPS ? 'acute' : 'obtuse';
    return {
      ok: true,
      plan: {
        subfamily: 'angle',
        quantityKind: 'angle',
        uiKind: 'angle',
        unitSuffix: 'deg',
        nominalDisplay: degrees,
        nominalContract: degrees / DEGREES_PER_RADIAN,
        branch,
        bindings: [
          bindingEntity(picks[0].entityId, 'a'),
          bindingEntity(picks[1].entityId, 'b'),
        ],
      },
    };
  };

  const circular = (kind: 'diameter' | 'radius'): SketchDimensionV2BuildResult => {
    if (
      picks.length !== 1
      || picks[0]?.kind !== 'entity'
      || (picks[0].entityKind !== 'circle' && picks[0].entityKind !== 'arc')
    ) {
      return invalid('unsupportedPair');
    }
    const entity = index.entities.get(picks[0].entityId);
    if (entity === undefined)
      return invalid('degenerateGeometry');
    const radius = circularRadiusOf(entity);
    if (radius === undefined)
      return invalid('degenerateGeometry');
    const value = kind === 'diameter' ? radius * 2 : radius;
    if (!(value > EPS) || !Number.isFinite(value))
      return invalid('zeroDistance');
    return {
      ok: true,
      plan: {
        subfamily: kind,
        quantityKind: 'length',
        uiKind: kind,
        unitSuffix: 'mm',
        nominalDisplay: value,
        nominalContract: value,
        bindings: [bindingEntity(picks[0].entityId, 'curve')],
      },
    };
  };

  const conicRho = (): SketchDimensionV2BuildResult => {
    if (
      picks.length !== 1
      || picks[0]?.kind !== 'entity'
      || picks[0].entityKind !== 'conic'
    ) {
      return invalid('unsupportedPair');
    }
    const entity = index.entities.get(picks[0].entityId);
    if (entity === undefined || entity.kind !== 'conic')
      return invalid('degenerateGeometry');
    const rho = entity.geometry.rho;
    if (!isValidConicRho(rho))
      return invalid('degenerateGeometry');
    return {
      ok: true,
      plan: {
        subfamily: 'conicRho',
        quantityKind: 'ratio',
        // 复用非角度数值通道；单位后缀由值弹层覆盖为 ratio（不显示 mm）。
        uiKind: 'distance',
        unitSuffix: 'ratio',
        nominalDisplay: rho,
        nominalContract: rho,
        bindings: [bindingEntity(picks[0].entityId, 'rho')],
      },
    };
  };

  switch (subfamily) {
    case 'horizontal':
    case 'vertical':
      return horizontalOrVertical(subfamily);
    case 'minimumDistance':
      return minimumDistance();
    case 'angle':
      return angle();
    case 'diameter':
    case 'radius':
      return circular(subfamily);
    case 'conicRho':
      return conicRho();
  }
}

/**
 * 按 shared 子族/绑定形状构造尺寸计划（同时用于拾取完成时的预填测量与提交前
 * 复验）。任何与子族槽形不符的拾取 → 稳定 invalid（调用方零写）。
 */
export function buildSketchDimensionV2Plan(
  design: SketchDesignV2Read,
  subfamily: SketchDimensionV2Subfamily,
  picks: readonly SketchV2DimensionPick[],
): SketchDimensionV2BuildResult {
  return buildPlan(design, subfamily, picks);
}

function completeOrInvalid(
  design: SketchDesignV2Read,
  subfamily: SketchDimensionV2Subfamily,
  picks: readonly SketchV2DimensionPick[],
): SketchDimensionV2Inference {
  const built = buildSketchDimensionV2Plan(design, subfamily, picks);
  return built.ok
    ? { kind: 'complete', plan: built.plan }
    : { kind: 'invalid', reason: built.reason };
}

/**
 * 单尺寸工具 v2 交互推断：
 * - 0 拾取 / 单拾取未放置 → pending；
 * - 单 circle + 放置 → diameter；单 arc + 放置 → radius；单 conic + 放置 →
 *   conicRho；单 line + 放置 → `lineNeedsSecondEntity`（v2 无单线长度子族）；
 *   单 vertex + 放置 → singlePoint；
 * - 两 vertex（均 point 实体）→ minimumDistance point/point；其余两 vertex →
 *   horizontal/vertical（按名义 |Δx| ≥ |Δy| 选主轴）；
 * - point entity vertex + line entity → minimumDistance point/line；
 * - line + line：平行 → minimumDistance，非平行 → angle；
 * - 其它组合 → unsupportedPair。
 */
export function inferSketchDimensionV2Completion(
  design: SketchDesignV2Read,
  picks: readonly SketchV2DimensionPick[],
  placementClick: boolean,
): SketchDimensionV2Inference {
  if (picks.length === 0)
    return { kind: 'pending' };
  if (picks.length > 2)
    return { kind: 'invalid', reason: 'tooManyPicks' };

  if (picks.length === 1) {
    if (!placementClick)
      return { kind: 'pending' };
    const pick = picks[0]!;
    if (pick.kind === 'vertex')
      return { kind: 'invalid', reason: 'singlePoint' };
    if (pick.slotKind === 'line')
      return { kind: 'invalid', reason: 'lineNeedsSecondEntity' };
    if (pick.slotKind === 'circle')
      return completeOrInvalid(design, 'diameter', picks);
    if (pick.slotKind === 'arc')
      return completeOrInvalid(design, 'radius', picks);
    if (pick.slotKind === 'conic')
      return completeOrInvalid(design, 'conicRho', picks);
    return { kind: 'invalid', reason: 'unsupportedPair' };
  }

  const [first, second] = picks as readonly [SketchV2DimensionPick, SketchV2DimensionPick];
  if (first.kind === 'vertex' && second.kind === 'vertex'
    && first.entityId === second.entityId && first.vertexId === second.vertexId) {
    return { kind: 'invalid', reason: 'duplicatePick' };
  }
  if (
    first.kind === 'entity' && second.kind === 'entity'
    && first.entityId === second.entityId
  ) {
    return { kind: 'invalid', reason: 'duplicatePick' };
  }

  if (first.kind === 'vertex' && second.kind === 'vertex') {
    if (first.entityKind === 'point' && second.entityKind === 'point')
      return completeOrInvalid(design, 'minimumDistance', picks);
    const firstNominal = vertexNominalFromDesign(design, first.vertexId);
    const secondNominal = vertexNominalFromDesign(design, second.vertexId);
    if (firstNominal === undefined || secondNominal === undefined)
      return { kind: 'invalid', reason: 'degenerateGeometry' };
    const dx = Math.abs(secondNominal.x - firstNominal.x);
    const dy = Math.abs(secondNominal.y - firstNominal.y);
    if (!(dx > EPS) && !(dy > EPS))
      return { kind: 'invalid', reason: 'zeroDistance' };
    return completeOrInvalid(design, dx >= dy ? 'horizontal' : 'vertical', picks);
  }

  if (
    first.kind === 'vertex' && first.entityKind === 'point'
    && second.kind === 'entity' && second.slotKind === 'line'
  ) {
    return completeOrInvalid(design, 'minimumDistance', picks);
  }
  if (
    second.kind === 'vertex' && second.entityKind === 'point'
    && first.kind === 'entity' && first.slotKind === 'line'
  ) {
    return completeOrInvalid(design, 'minimumDistance', picks);
  }

  if (
    first.kind === 'entity' && first.slotKind === 'line'
    && second.kind === 'entity' && second.slotKind === 'line'
  ) {
    const lineAEntity = design.definition.entities.find((entity) => entity.id === first.entityId);
    const lineBEntity = design.definition.entities.find((entity) => entity.id === second.entityId);
    const lineA = lineAEntity === undefined ? undefined : lineGeometryOf(lineAEntity);
    const lineB = lineBEntity === undefined ? undefined : lineGeometryOf(lineBEntity);
    if (lineA === undefined || lineB === undefined)
      return { kind: 'invalid', reason: 'degenerateGeometry' };
    return completeOrInvalid(
      design,
      linesAreParallel(lineA, lineB) ? 'minimumDistance' : 'angle',
      picks,
    );
  }

  return { kind: 'invalid', reason: 'unsupportedPair' };
}

function vertexNominalFromDesign(
  design: SketchDesignV2Read,
  vertexId: string,
): SketchPoint2 | undefined {
  const vertex = design.definition.vertices.find((candidate) => candidate.id === vertexId);
  return vertex === undefined ? undefined : vertexNominal(vertex);
}

// =============================================================================
// Value → dimension payload
// =============================================================================

function lengthQuantity(value: number): Quantity {
  return { value, unit: 'mm', dimension: { length: 1 } };
}

function angleQuantity(value: number): Quantity {
  return { value, unit: 'rad', dimension: { angle: 1 } };
}

function ratioQuantity(value: number): Quantity {
  return { value, unit: 'unitless', dimension: {} };
}

export type SketchDimensionV2ValueResult =
  | { readonly ok: true; readonly dimension: SketchDimensionConstraint }
  | { readonly ok: false; readonly code: 'web-sketch-dimension-v2/invalid-value' | 'web-sketch-dimension-v2/ratio-out-of-range' };

/**
 * 契约单位输入值 → `SketchDimensionConstraint`：
 * - length：有限且 >0（mm）；
 * - angle：有限且 0<rad<π（值弹层已按度→弧度换算）；
 * - ratio（conicRho）：严格 0<rho<1（0/1/非有限全部拒绝）。
 * branch 只由 angle 计划携带；minimumDistance 显式写 `two-entities`。
 */
export function buildSketchDimensionV2Constraint(
  plan: SketchDimensionV2Plan,
  value: number,
  expression?: PersistedExpression,
): SketchDimensionV2ValueResult {
  // rho 是独立值域（严格 0<rho<1，含非有限值），先于通用有限性判定，
  // 保证 0/1/NaN/Infinity 都得到 ratio-out-of-range 稳定码。
  if (plan.quantityKind === 'ratio' && !isValidConicRho(value))
    return { ok: false, code: 'web-sketch-dimension-v2/ratio-out-of-range' };

  if (!Number.isFinite(value))
    return { ok: false, code: 'web-sketch-dimension-v2/invalid-value' };

  let nominal: Quantity;
  switch (plan.quantityKind) {
    case 'length':
      if (!(value > 0))
        return { ok: false, code: 'web-sketch-dimension-v2/invalid-value' };
      nominal = lengthQuantity(value);
      break;
    case 'angle':
      if (!(value > 0) || !(value < Math.PI))
        return { ok: false, code: 'web-sketch-dimension-v2/invalid-value' };
      nominal = angleQuantity(value);
      break;
    case 'ratio':
      nominal = ratioQuantity(value);
      break;
  }

  return {
    ok: true,
    dimension: {
      subfamily: plan.subfamily,
      driving: true,
      nominal,
      ...(plan.subfamily === 'angle' && plan.branch !== undefined
        ? { branch: plan.branch }
        : {}),
      ...(plan.subfamily === 'minimumDistance'
        ? { minimumDistanceForm: 'two-entities' as const }
        : {}),
      // Phase A（default off）：只在调用方显式给出时携带；nominal 仍是本次
      // 求值快照（后端权威覆盖）。
      ...(expression === undefined ? {} : { expression }),
    },
  };
}

// =============================================================================
// Pick identity validation (stale / missing)
// =============================================================================

function rolesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * 拾取身份在**当前**设计里仍可解析：
 * - entity：存在、非 external、kind 与拾取时一致（conic 含 rho 有效性由
 *   计划复验）；
 * - vertex：存在，owner entity 存在且非 external，owner-specific role 与
 *   拾取时的结构 role 精确一致。
 */
function validatePicksAgainstDesign(
  design: SketchDesignV2Read,
  picks: readonly SketchV2DimensionPick[],
): SketchDimensionV2Failure | undefined {
  const entitiesById = new Map(
    design.definition.entities.map((entity) => [entity.id, entity] as const),
  );
  for (const [index, pick] of picks.entries()) {
    if (pick.kind === 'entity') {
      const entity = entitiesById.get(pick.entityId as SketchEntityId);
      if (entity === undefined || entity.externalRefId !== undefined || entity.kind !== pick.entityKind) {
        return failure(
          'web-sketch-dimension-v2/stale-pick',
          `picks[${index}].entityId`,
          `entity ${pick.entityId} is no longer a pickable ${pick.entityKind}`,
        );
      }
      continue;
    }
    const vertex = design.definition.vertices.find((candidate) => candidate.id === pick.vertexId);
    if (vertex === undefined) {
      return failure(
        'web-sketch-dimension-v2/stale-pick',
        `picks[${index}].vertexId`,
        `vertex ${pick.vertexId} is no longer present in the design`,
      );
    }
    const ownerRole = sketchVertexRoleForEntity(vertex, pick.entityId as SketchEntityId);
    if (ownerRole === undefined || !rolesEqual(ownerRole, pick.role)) {
      return failure(
        'web-sketch-dimension-v2/stale-pick',
        `picks[${index}].role`,
        `vertex ${pick.vertexId} is no longer owned by ${pick.entityId} with role ${JSON.stringify(pick.role)}`,
      );
    }
    const owner = entitiesById.get(pick.entityId as SketchEntityId);
    if (owner === undefined || owner.externalRefId !== undefined) {
      return failure(
        'web-sketch-dimension-v2/stale-pick',
        `picks[${index}].entityId`,
        `vertex owner entity ${pick.entityId} is no longer pickable`,
      );
    }
  }
  return undefined;
}

function planReasonToFailure(reason: SketchDimensionV2InvalidReason): SketchDimensionV2Failure {
  switch (reason) {
    case 'singlePoint':
    case 'lineNeedsSecondEntity':
      return failure(
        'web-sketch-dimension-v2/pick-required',
        'picks',
        'the dimension needs more picks',
      );
    case 'unsupportedPair':
    case 'duplicatePick':
    case 'tooManyPicks':
      return failure(
        'web-sketch-dimension-v2/pick-wrong-kind',
        'picks',
        'the picked targets do not fit a supported v2 dimension',
      );
    case 'zeroDistance':
    case 'degenerateGeometry':
      return failure(
        'web-sketch-dimension-v2/degenerate-geometry',
        'picks',
        'the picked geometry is degenerate for this dimension',
      );
  }
}

// =============================================================================
// Commit (single applyV2Edit / single createConstraint dimension)
// =============================================================================

export interface CommitSketchDimensionV2Input {
  readonly system: SketchDimensionV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly subfamily: SketchDimensionV2Subfamily;
  readonly picks: readonly SketchV2DimensionPick[];
  /** 工具拾取时的坐标架（必须与当前 v2 设计帧一致）。 */
  readonly pickedFrame: SketchPlaneFrame;
  /** 值弹层返回的契约单位值（mm / rad / unitless）。 */
  readonly value: number;
  /**
   * Phase A（default off）：表达式输入时值弹层预校验产出的持久形态；
   * 缺省 = 纯数值创建（既有载荷逐字不变）。创建尺寸恒 driving=true。
   */
  readonly expression?: PersistedExpression;
}

export type SketchDimensionV2CommitResult =
  | {
      readonly ok: true;
      readonly outcome: SketchV2EditOutcome;
      readonly plan: SketchDimensionV2Plan;
    }
  | { readonly ok: false; readonly failure: SketchDimensionV2Failure };

/**
 * 唯一提交入口：可用性 + 帧一致 + 身份仍有效 + 槽形/几何复验 + 值域全部通过
 * 后，**一次** `applyV2Edit`（单个 `createConstraint` dimension）。本地失败不
 * 调用 `applyV2Edit`；服务端失败原样返回 outcome（调用方保留 picks/值重试）。
 */
export async function commitSketchDimensionV2(
  input: CommitSketchDimensionV2Input,
): Promise<SketchDimensionV2CommitResult> {
  const availability = resolveSketchDimensionV2Availability(
    input.system,
    input.activeSketchId,
  );
  if (!availability.ok) return { ok: false, failure: availability };

  if (!sketchPlaneFramesMatch(input.pickedFrame, availability.frame)) {
    return {
      ok: false,
      failure: failure(
        'web-sketch-dimension-v2/write-target-changed',
        'definition.plane.resolvedFrame',
        'the sketch plane frame changed after the picks were made',
      ),
    };
  }

  const stale = validatePicksAgainstDesign(availability.design, input.picks);
  if (stale !== undefined) return { ok: false, failure: stale };

  const built = buildSketchDimensionV2Plan(
    availability.design,
    input.subfamily,
    input.picks,
  );
  if (!built.ok) return { ok: false, failure: planReasonToFailure(built.reason) };

  const dimension = buildSketchDimensionV2Constraint(built.plan, input.value, input.expression);
  if (!dimension.ok)
    return { ok: false, failure: failure(dimension.code, 'value', 'the dimension value is not valid') };

  const system = input.system;
  if (system === undefined) {
    return {
      ok: false,
      failure: failure(
        'web-sketch-dimension-v2/system-unavailable',
        'sketchSystem',
        'sketch system is not ready',
      ),
    };
  }

  const outcome = await system.applyV2Edit((builder) => {
    // draftKey/opId 由 builder 按批次分配（批次内唯一、非持久身份）。
    builder.createConstraint({
      constraintKind: 'dimension',
      bindings: built.plan.bindings,
      dimension: dimension.dimension,
    });
  });
  return { ok: true, outcome, plan: built.plan };
}

// =============================================================================
// UI messages (inference / server outcomes)
// =============================================================================

const INFERENCE_MESSAGE_KEYS: Readonly<Record<SketchDimensionV2InvalidReason, string>> =
  Object.freeze({
    singlePoint: 'partStudio.sketch.dimension.v2.reject.singlePoint',
    lineNeedsSecondEntity: 'partStudio.sketch.dimension.v2.prompts.lineNeedsSecond',
    unsupportedPair: 'partStudio.sketch.dimension.v2.reject.unsupportedPair',
    zeroDistance: 'partStudio.sketch.dimension.v2.reject.zeroDistance',
    degenerateGeometry: 'partStudio.sketch.dimension.v2.reject.degenerateGeometry',
    duplicatePick: 'partStudio.sketch.dimension.v2.reject.duplicatePick',
    tooManyPicks: 'partStudio.sketch.dimension.v2.reject.tooManyPicks',
  });

/** 推断拒绝/继续提示 → i18n 文案键。 */
export function sketchDimensionV2InferenceMessageKey(
  reason: SketchDimensionV2InvalidReason,
): string {
  return INFERENCE_MESSAGE_KEYS[reason];
}

/** 抬取提示（按已拾取目标种类）。 */
export function sketchDimensionV2PickPromptKey(
  picks: readonly SketchV2DimensionPick[],
): string {
  if (picks.length === 0)
    return 'partStudio.sketch.dimension.v2.prompts.selectEntity';
  const pick = picks[0]!;
  if (pick.kind === 'vertex')
    return 'partStudio.sketch.dimension.v2.prompts.secondAfterVertex';
  switch (pick.slotKind) {
    case 'line':
      return 'partStudio.sketch.dimension.v2.prompts.secondAfterLine';
    case 'circle':
      return 'partStudio.sketch.dimension.v2.prompts.placeDiameter';
    case 'arc':
      return 'partStudio.sketch.dimension.v2.prompts.placeRadius';
    case 'conic':
      return 'partStudio.sketch.dimension.v2.prompts.placeConicRho';
    default:
      return 'partStudio.sketch.dimension.v2.prompts.selectEntity';
  }
}

const SERVER_FAILURE_MESSAGE_KEYS: Readonly<Record<string, string>> = Object.freeze({
  'sketch/over-constrained':
    'partStudio.sketch.dimension.v2.toasts.overConstrained',
  'sketch/conflicting-constraints':
    'partStudio.sketch.dimension.v2.toasts.conflictingConstraints',
  'sketch/redundant-constraint':
    'partStudio.sketch.dimension.v2.toasts.redundantConstraint',
});

/**
 * 服务端/网络失败 → 本地化文案键。过定义/冲突/冗余稳定码映射到专用文案；
 * 其它失败使用通用「提交被拒」文案，稳定码通过 `{{code}}` 展示（不伪造成功）。
 */
export function sketchDimensionV2OutcomeMessageKey(
  outcome: SketchV2EditFailureOutcome,
): string {
  const codes: string[] = [outcome.code, ...(outcome.diagnostics ?? []).map((entry) => entry.code)];
  for (const code of codes) {
    const key = SERVER_FAILURE_MESSAGE_KEYS[code];
    if (key !== undefined) return key;
  }
  return 'partStudio.sketch.dimension.v2.toasts.commitRejected';
}

/** 工具/测试共用：失败的本地化文案（保持稳定码可见）。 */
export function sketchDimensionV2FailureMessage(
  failureValue: SketchDimensionV2Failure,
): string {
  return i18next.t(failureValue.messageKey, { code: failureValue.code });
}

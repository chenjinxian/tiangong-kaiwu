/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04：草图弧（3 点弧 / 圆心弧 / 相切弧）与正多边形（内切 / 外切）的 v2
 * 写路径纯逻辑（default off；不注册新工具，沿用既有 toolId）。
 *
 * 与 v1 payload 的语义对等（逐项，见证据文档）：
 * - 3 点弧（`Sketch.Arc3Point`）：起点 → 终点 → 弧上点；与 v1 同一
 *   `Arc3d.createCircularStartMiddleEnd` 换算（center/radius/startAngle/
 *   sweepAngle，含法线手性判向与任两点重合/共线判退）；v2 契约的 arc 几何是
 *   `startAngle`/`endAngle`，批次以 `endAngle = startAngle + sweepAngle` 逐字
 *   保留 v1 的有符号扫角。v1 无约束/无圆心点 → v2 同样不添加。
 * - 圆心弧（`Sketch.CenterArc`）：圆心 → 起点 → 终点；与 v1 同一半径/起角/
 *   归一扫角公式（(-π, π]，|sweep|<1e-9 判退）；单 arc，无约束。
 * - 相切弧（`Sketch.TangentArc`）：v1 首击直线端点定切向、次击定弧终点。
 *   v2 首击从活动 v2 设计的 **line 持久顶点**（owner/shared role 精确）解析
 *   锚点；批次把 arc `start` 通过 `vertexAttachments` 附着到该持久顶点
 *   （v1 的 coincident(arc.start, line.endpoint) 由共享顶点身份结构化表达），
 *   并保留 `tangent(arc, line)` 约束（shared manual catalog 的 2..2 / G1 行；
 *   不可表达时本地稳定 fail-closed）。无 v2 line 锚点 → 与 v1 一样拒绝落点
 *   （toast），零写。
 * - 正多边形（`sketchInscribedPolygon` / `sketchCircumscribedPolygon`）：
 *   与 v1 `regularPolygonVertices` 同一顶点/构造圆半径公式（边数 3..50，
 *   默认 6）；1 条 construction 构造圆 + N 条 line；v1 的 N 条相邻 coincident
 *   由共享顶点闭环结构化表达；保留 N-1 条 `equal`（line0↔lineK）与 N 条
 *   `angle` 维度（v1 外角 2π/N 弧度；v2 为 angle 维度、directed 分支）。
 *
 * 边界：
 * - 一次提交 = 一个批次（全有或全无由 shared/服务端批次语义保证）；稳定
 *   entity/vertex ID 只来自服务端。
 * - 本地退化（非有限点、重合/共线、零半径、扫角≈0、边数越界）在派发前拒绝
 *   （零 `applyV2Edit`）。
 * - 不写 store、不调用 legacy `updateSketch`、不新增 undo 状态机；
 *   `draftKey` 只在批次内关联（跨提交不复用）。
 */

import {
  SKETCH_CONSTRAINT_CATALOG_BY_KIND,
  type ManualConstraintKind,
  type Quantity,
  type SketchConstraintCatalogRow,
  type SketchDesignV2Read,
  type SketchEntityClass,
  type SketchVertexId,
  sketchVertexRoleForEntity,
} from '@luban-cad/shared';
import { Arc3d, Point3d } from '@itwin/core-geometry';
import type {
  SketchEditBindingInputV2,
  SketchEditVertexAttachmentInputV2,
  SketchV2EditOutcome,
} from '../../internal/sketch-v2-editor.js';
import type { SketchPoint2 } from './sketch-plane.js';
import {
  POLYGON_MAX_SIDES,
  POLYGON_MIN_SIDES,
  regularPolygonVertices,
  type PolygonMode,
} from './sketch-polygon.js';
import {
  isFiniteLocalPoint,
  resolveSketchV2WritePlan,
  sketchShapeV2Failure,
  sketchV2PlanUnavailableFailure,
  type SketchV2FailureReason,
  type SketchV2WriteFailure,
  type SketchV2WriteSystem,
} from './sketch-v2-write-logic.js';

/** 与 v1 弧工具逐字一致的判退阈值。 */
const ZERO_SIZE_EPSILON = 1e-12;
const ZERO_SWEEP_EPSILON = 1e-9;

/** 相切弧锚点拾取容差（与 v1 `SketchTangentArcTool` 的 PICK_TOL 一致）。 */
const TANGENT_ARC_PICK_TOLERANCE = 3.0;

export type SketchArcV2Variant = 'arc3Point' | 'centerArc';
export type SketchPolygonV2Variant = 'polygonInscribed' | 'polygonCircumscribed';

export type SketchArcPolygonV2CommitResult =
  | { readonly ok: false; readonly failure: SketchV2WriteFailure }
  | { readonly ok: true; readonly outcome: SketchV2EditOutcome };

function failure(
  kind: SketchArcV2Variant | SketchPolygonV2Variant | 'tangentArc',
  reason: SketchV2FailureReason,
  path: string,
  message: string,
  messageKeyOverride?: string,
): SketchV2WriteFailure {
  return sketchShapeV2Failure(kind, reason, path, message, messageKeyOverride);
}

interface ResolvedWritePlan {
  readonly system: SketchV2WriteSystem;
  readonly design: SketchDesignV2Read;
}

/**
 * 独立提交入口的可用性 + 设计解析（矩形/圆/点同口径：v1 design / editor
 * 非 enforce / v2 mode off / 无设计视图 → 稳定 `design-not-active`，绝不
 * 回退 legacy；写目标/平面非法 → 原样稳定失败）。
 */
function resolveV2WritePlan(
  kind: SketchArcV2Variant | SketchPolygonV2Variant | 'tangentArc',
  system: SketchV2WriteSystem | undefined,
  activeSketchId: string | null | undefined,
): { readonly ok: true; readonly plan: ResolvedWritePlan } | { readonly ok: false; readonly failure: SketchV2WriteFailure } {
  const planned = sketchV2PlanUnavailableFailure(kind, system, activeSketchId);
  if (planned !== undefined) return { ok: false, failure: planned };
  const resolved = system as SketchV2WriteSystem;
  const plan = resolveSketchV2WritePlan(resolved, activeSketchId, kind);
  if (plan.kind !== 'v2') {
    return {
      ok: false,
      failure: failure(
        kind,
        'design-not-active',
        'sketchDesign',
        'no active v2 design is loaded for the active sketch',
      ),
    };
  }
  return { ok: true, plan: { system: resolved, design: plan.design } };
}

function requireFinitePoints(
  kind: SketchArcV2Variant | SketchPolygonV2Variant | 'tangentArc',
  points: readonly SketchPoint2[],
  required: number,
  label: string,
): SketchV2WriteFailure | undefined {
  if (points.length < required) {
    return failure(kind, 'invalid-point', 'anchors', `${label} requires ${required} finite anchor points`);
  }
  for (let index = 0; index < required; index++) {
    if (!isFiniteLocalPoint(points[index])) {
      return failure(kind, 'invalid-point', `anchors[${index}]`, `${label} anchor ${index} must be a finite point`);
    }
  }
  return undefined;
}

function toSharedPoint(point: SketchPoint2): { x: number; y: number } {
  return { x: point.u, y: point.v };
}

function toLocal3d(point: SketchPoint2): Point3d {
  return Point3d.create(point.u, point.v, 0);
}

// =============================================================================
// Batch keys / attachment helpers
// =============================================================================

/** 模块级单调序列：draftKey 只在批次内关联，跨提交不得复用（idMap 冲突）。 */
let arcPolygonDraftSequence = 0;

function nextBatchKeyFactory(prefix: string): (name: string) => string {
  const batch = ++arcPolygonDraftSequence;
  return (name) => `${prefix}:${batch}:${name}`;
}

function attachToDraft(
  role: 'start' | 'end' | 'center' | 'point',
  draftKey: string,
  targetRole: 'start' | 'end' | 'center' | 'point',
): SketchEditVertexAttachmentInputV2 {
  return { role, target: { kind: 'draftVertex', draftKey, role: targetRole } };
}

function draftEntityBinding(draftKey: string, role: string): SketchEditBindingInputV2 {
  return { ref: { kind: 'draftEntity', draftKey }, role };
}

// =============================================================================
// Arc geometry (formulas mirror the v1 SketchCreateTool implementations)
// =============================================================================

interface ArcShape {
  readonly center: SketchPoint2;
  readonly radius: number;
  readonly startAngle: number;
  /** 有符号扫角（弧度；正=逆时针，负=顺时针）。 */
  readonly sweepAngle: number;
}

/** 局部弧几何 → shared v2 `ArcEntityGeometry`（`endAngle=startAngle+sweep`）。 */
function toArcGeometry(shape: ArcShape): {
  kind: 'arc';
  center: { x: number; y: number };
  radius: number;
  startAngle: number;
  endAngle: number;
} {
  return {
    kind: 'arc',
    center: toSharedPoint(shape.center),
    radius: shape.radius,
    startAngle: shape.startAngle,
    endAngle: shape.startAngle + shape.sweepAngle,
  };
}

/**
 * 三点定弧（与 v1 `SketchArc3PointTool._arcFrom3Points` 逐字一致）：
 * 起点/终点/弧上点 → center/radius/startAngle/有符号 sweep。
 * 任两点重合 → undefined；共线 → `createCircularStartMiddleEnd` 退化为
 * LineString3d → undefined。方向由局部 +z 法线手性决定（镜像侧取负扫角）。
 */
function arcFromThreePoints(
  start: SketchPoint2,
  end: SketchPoint2,
  onArc: SketchPoint2,
): ArcShape | undefined {
  const pts: [Point3d, Point3d, Point3d] = [toLocal3d(start), toLocal3d(onArc), toLocal3d(end)];
  if (pts[0].isAlmostEqual(pts[1]) || pts[1].isAlmostEqual(pts[2]) || pts[0].isAlmostEqual(pts[2])) {
    return undefined;
  }
  const curve = Arc3d.createCircularStartMiddleEnd(pts[0], pts[1], pts[2]);
  if (!(curve instanceof Arc3d)) return undefined;
  const vector0 = curve.vector0;
  const vector90 = curve.vector90;
  const normalZ = vector0.x * vector90.y - vector0.y * vector90.x;
  return {
    center: { u: curve.center.x, v: curve.center.y },
    radius: vector0.magnitude(),
    startAngle: Math.atan2(vector0.y, vector0.x),
    sweepAngle: normalZ < 0 ? -curve.sweep.sweepRadians : curve.sweep.sweepRadians,
  };
}

/** 圆心弧（与 v1 `SketchCenterArcTool.buildShape` 同一半径/扫角公式）。 */
function centerArcShape(
  center: SketchPoint2,
  start: SketchPoint2,
  end: SketchPoint2,
): ArcShape | undefined {
  const radius = Math.hypot(start.u - center.u, start.v - center.v);
  if (radius < ZERO_SIZE_EPSILON) return undefined;
  const startAngle = Math.atan2(start.v - center.v, start.u - center.u);
  const endAngle = Math.atan2(end.v - center.v, end.u - center.u);
  let sweep = endAngle - startAngle;
  while (sweep <= -Math.PI) sweep += Math.PI * 2;
  while (sweep > Math.PI) sweep -= Math.PI * 2;
  if (Math.abs(sweep) < ZERO_SWEEP_EPSILON) return undefined;
  return { center, radius, startAngle, sweepAngle: sweep };
}

/**
 * 相切弧几何（与 v1 `SketchTangentArcTool._buildArc` 逐字一致）：圆心位于
 * 切点法线上，半径由 |E−C|=r 反解；终点落在切线上（denom≈0）判退。
 */
function tangentArcShape(
  startPoint: SketchPoint2,
  direction: SketchPoint2,
  end: SketchPoint2,
): ArcShape | undefined {
  const dx = end.u - startPoint.u;
  const dy = end.v - startPoint.v;
  const len2 = dx * dx + dy * dy;
  if (len2 < ZERO_SIZE_EPSILON) return undefined;
  const tLen = Math.hypot(direction.u, direction.v);
  if (tLen < ZERO_SIZE_EPSILON) return undefined;
  const tx = direction.u / tLen;
  const ty = direction.v / tLen;
  let nx = -ty;
  let ny = tx;
  if (dx * nx + dy * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const denom = dx * nx + dy * ny;
  if (denom < 1e-9) return undefined; // 终点落在切线上（退化）
  const radius = len2 / (2 * denom);
  if (!(radius > 0) || !Number.isFinite(radius)) return undefined;
  const center = { u: startPoint.u + nx * radius, v: startPoint.v + ny * radius };
  const startAngle = Math.atan2(startPoint.v - center.v, startPoint.u - center.u);
  const endAngle = Math.atan2(end.v - center.v, end.u - center.u);
  let sweep = endAngle - startAngle;
  while (sweep <= -Math.PI) sweep += Math.PI * 2;
  while (sweep > Math.PI) sweep -= Math.PI * 2;
  if (Math.abs(sweep) < ZERO_SWEEP_EPSILON) return undefined;
  return { center, radius, startAngle, sweepAngle: sweep };
}

// =============================================================================
// Arc commit (one batch: one arc entity)
// =============================================================================

export interface CommitSketchArcV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly variant: SketchArcV2Variant;
  /** arc3Point：起点、终点、弧上点；centerArc：圆心、起点、终点。 */
  readonly points: readonly SketchPoint2[];
  /** 新建曲线类别（构造模式=construction）；缺省 normal。 */
  readonly entityClass?: SketchEntityClass;
}

/**
 * 弧 v2 批次：单个 `createEntity` arc（center/start/end 顶点由服务端分配；
 * v1 两变体均无约束/无附加圆心点）。几何与 v1 同算法；退化在前拒绝。
 */
export async function commitSketchArcV2(
  input: CommitSketchArcV2Input,
): Promise<SketchArcPolygonV2CommitResult> {
  const resolved = resolveV2WritePlan(input.variant, input.system, input.activeSketchId);
  if (!resolved.ok) return { ok: false, failure: resolved.failure };
  const { system } = resolved.plan;

  const invalid = requireFinitePoints(input.variant, input.points, 3, 'arc');
  if (invalid !== undefined) return { ok: false, failure: invalid };

  let shape: ArcShape | undefined;
  if (input.variant === 'arc3Point') {
    const [start, end, onArc] = input.points as [SketchPoint2, SketchPoint2, SketchPoint2];
    shape = arcFromThreePoints(start, end, onArc);
  } else {
    const [center, start, end] = input.points as [SketchPoint2, SketchPoint2, SketchPoint2];
    shape = centerArcShape(center, start, end);
  }
  if (shape === undefined) {
    return {
      ok: false,
      failure: failure(
        input.variant,
        'degenerate',
        'anchors',
        'arc requires three non-coincident, non-collinear points and a non-zero sweep',
        'partStudio.sketch.create.toasts.colinearArc',
      ),
    };
  }

  const key = nextBatchKeyFactory(input.variant === 'arc3Point' ? 'arc3p' : 'center-arc');
  const outcome = await system.applyV2Edit((builder) => {
    builder.createEntity(
      { entityClass: input.entityClass ?? 'normal', geometry: toArcGeometry(shape as ArcShape) },
      { draftKey: key('a1') },
    );
  });
  return { ok: true, outcome };
}

// =============================================================================
// Tangent arc (v2 anchor on a persistent line vertex + tangent constraint)
// =============================================================================

/** v2 相切弧锚点：直线端点的持久身份 + 设计 nominal + 进入直线的切向。 */
export interface SketchV2TangentAnchor {
  readonly entityId: string;
  readonly vertexId: string;
  readonly role: 'start' | 'end';
  readonly point: SketchPoint2;
  /** 由锚点指向直线内部的单位化前切向（与 v1 `LineAnchor.direction` 同义）。 */
  readonly direction: SketchPoint2;
}

function finitePoint2(value: unknown): value is { readonly x: number; readonly y: number } {
  return typeof value === 'object'
    && value !== null
    && Number.isFinite((value as { x?: unknown }).x)
    && Number.isFinite((value as { y?: unknown }).y);
}

/**
 * 从活动 v2 设计解析相切弧锚点：line 实体的 `start`/`end` 持久顶点
 * （owner 或 sharedOwner role 精确匹配），nominal 有限，切向取直线几何的
 * 另一端。距离半径与 v1 `PICK_TOL` 一致；非有限命中 → undefined。
 */
export function findTangentArcAnchorV2(
  design: SketchDesignV2Read,
  hit: SketchPoint2,
  tolerance: number = TANGENT_ARC_PICK_TOLERANCE,
): SketchV2TangentAnchor | undefined {
  if (!isFiniteLocalPoint(hit)) return undefined;
  let best: SketchV2TangentAnchor | undefined;
  let bestDistance = tolerance;
  for (const entity of design.definition.entities) {
    if (entity.kind !== 'line' || entity.vertexIds === undefined) continue;
    const geometry = entity.geometry;
    if (!finitePoint2(geometry.start) || !finitePoint2(geometry.end)) continue;
    for (const role of ['start', 'end'] as const) {
      for (const vertex of design.definition.vertices) {
        if (!entity.vertexIds.includes(vertex.id)) continue;
        if (sketchVertexRoleForEntity(vertex, entity.id) !== role) continue;
        const nominal = vertex.nominal;
        if (!finitePoint2(nominal)) continue;
        const distance = Math.hypot(hit.u - nominal.x, hit.v - nominal.y);
        if (distance > bestDistance) continue;
        bestDistance = distance;
        const direction = role === 'start'
          ? { u: geometry.end.x - geometry.start.x, v: geometry.end.y - geometry.start.y }
          : { u: geometry.start.x - geometry.end.x, v: geometry.start.y - geometry.end.y };
        best = {
          entityId: entity.id,
          vertexId: vertex.id,
          role,
          point: { u: nominal.x, v: nominal.y },
          direction,
        };
      }
    }
  }
  return best;
}

/**
 * 提交时按持久身份重解析锚点（外部编辑后 identity 仍有效才继续）：
 * 只认同一 line 实体 + 同一持久顶点 + owner/shared role 精确匹配；nominal/
 * 方向取**当前**设计事实（身份权威，不按旧坐标猜测）。失效 → undefined。
 */
export function resolveTangentArcAnchorV2(
  design: SketchDesignV2Read,
  anchor: Pick<SketchV2TangentAnchor, 'entityId' | 'vertexId' | 'role'>,
): SketchV2TangentAnchor | undefined {
  const entity = design.definition.entities.find((candidate) => candidate.id === anchor.entityId);
  if (entity === undefined || entity.kind !== 'line' || entity.vertexIds === undefined) return undefined;
  if (!entity.vertexIds.includes(anchor.vertexId as SketchVertexId)) return undefined;
  const vertex = design.definition.vertices.find((candidate) => candidate.id === anchor.vertexId);
  if (vertex === undefined) return undefined;
  if (sketchVertexRoleForEntity(vertex, entity.id) !== anchor.role) return undefined;
  const nominal = vertex.nominal;
  const geometry = entity.geometry;
  if (!finitePoint2(nominal) || !finitePoint2(geometry.start) || !finitePoint2(geometry.end)) return undefined;
  const direction = anchor.role === 'start'
    ? { u: geometry.end.x - geometry.start.x, v: geometry.end.y - geometry.start.y }
    : { u: geometry.start.x - geometry.end.x, v: geometry.start.y - geometry.end.y };
  return {
    entityId: entity.id,
    vertexId: vertex.id,
    role: anchor.role,
    point: { u: nominal.x, v: nominal.y },
    direction,
  };
}

/**
 * v2 契约是否可表达 v1 的 `tangent(arc, line)` 语义：shared manual catalog 的
 * tangent 行必须存在且为 2..2 / G1。缺失（未来契约收窄）时相切弧提交本地
 * 稳定 fail-closed（`constraint-unsupported`），绝不静默丢掉切向约束画一条
 * 不保证相切的弧。catalog 参数只为可测试性（缺省=真实 shared catalog）。
 */
export function planTangentArcV2Constraint(
  catalog: Readonly<Partial<Record<ManualConstraintKind, SketchConstraintCatalogRow>>> =
    SKETCH_CONSTRAINT_CATALOG_BY_KIND,
): { readonly ok: true } | { readonly ok: false; readonly failure: SketchV2WriteFailure } {
  const row = catalog.tangent;
  if (
    row !== undefined
    && row.minBindings === 2
    && row.maxBindings === 2
    && row.continuity === 'G1'
  ) {
    return { ok: true };
  }
  return {
    ok: false,
    failure: failure(
      'tangentArc',
      'constraint-unsupported',
      'sketchConstraintCatalog.tangent',
      'the sketch contract does not expose a 2-binding G1 tangent constraint',
    ),
  };
}

/** `planTangentArcV2Constraint` 的布尔视图（诊断/测试用）。 */
export function isTangentArcV2ConstraintSupported(
  catalog?: Readonly<Partial<Record<ManualConstraintKind, SketchConstraintCatalogRow>>>,
): boolean {
  return planTangentArcV2Constraint(catalog).ok;
}

export interface CommitSketchTangentArcV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  /** 首击解析的直线端点锚点（持久身份；提交时重新校验）。 */
  readonly anchor: SketchV2TangentAnchor;
  /** 次击弧终点（局部 (u,v)）。 */
  readonly end: SketchPoint2;
  readonly entityClass?: SketchEntityClass;
}

/**
 * 相切弧 v2 批次：一次 `applyV2Edit` =
 * `createEntity(arc, vertexAttachments:[start←line 持久顶点])` +
 * `createConstraint(tangent, [draft arc, line entity])`。
 * 无持久锚点/锚点失效/几何退化/约束不可表达 → 本地稳定失败，零写。
 */
export async function commitSketchTangentArcV2(
  input: CommitSketchTangentArcV2Input,
): Promise<SketchArcPolygonV2CommitResult> {
  const resolved = resolveV2WritePlan('tangentArc', input.system, input.activeSketchId);
  if (!resolved.ok) return { ok: false, failure: resolved.failure };
  const { system, design } = resolved.plan;

  if (!isFiniteLocalPoint(input.end)) {
    return {
      ok: false,
      failure: failure('tangentArc', 'invalid-point', 'end', 'tangent arc end must be a finite point'),
    };
  }
  const anchor = resolveTangentArcAnchorV2(design, input.anchor);
  if (anchor === undefined) {
    return {
      ok: false,
      failure: failure(
        'tangentArc',
        'chain-mismatch',
        'tangentArc.anchor',
        'the tangent anchor line/vertex is no longer resolvable in the active v2 design',
        'partStudio.sketch.create.toasts.tangentArcV2AnchorChanged',
      ),
    };
  }
  const shape = tangentArcShape(anchor.point, anchor.direction, input.end);
  if (shape === undefined) {
    return {
      ok: false,
      failure: failure(
        'tangentArc',
        'degenerate',
        'end',
        'tangent arc needs a non-zero chord off the tangent line',
        'partStudio.sketch.tangentArc.toasts.degenerate',
      ),
    };
  }
  const constraintPlan = planTangentArcV2Constraint();
  if (!constraintPlan.ok) return { ok: false, failure: constraintPlan.failure };

  const key = nextBatchKeyFactory('tangent-arc');
  const outcome = await system.applyV2Edit((builder) => {
    const arc = builder.createEntity(
      {
        entityClass: input.entityClass ?? 'normal',
        geometry: toArcGeometry(shape),
        vertexAttachments: [{
          role: 'start',
          target: {
            kind: 'vertex',
            entityId: anchor.entityId,
            vertexId: anchor.vertexId,
            role: anchor.role,
          },
        }],
      },
      { draftKey: key('arc') },
    );
    builder.createConstraint({
      constraintKind: 'tangent',
      bindings: [
        draftEntityBinding(arc.draftKey, 'a'),
        { ref: { kind: 'entity', entityId: anchor.entityId }, role: 'b' },
      ],
    });
  });
  return { ok: true, outcome };
}

// =============================================================================
// Regular polygon (one batch: construction circle + N shared-vertex lines +
// equal/angle constraints)
// =============================================================================

function polygonModeOf(variant: SketchPolygonV2Variant): PolygonMode {
  return variant === 'polygonInscribed' ? 'inscribed' : 'circumscribed';
}

/** v1 外角 2π/N 的角度维度 nominal（canonical rad）。 */
function angleQuantity(turn: number): Quantity {
  return { value: turn, unit: 'rad', dimension: { angle: 1 } };
}

export interface CommitSketchPolygonV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly variant: SketchPolygonV2Variant;
  /** 锚点序：圆心、构造圆半径点（第三击仅触发提交，与 v1 一致不参与几何）。 */
  readonly points: readonly SketchPoint2[];
  /** 边数（v1 键盘输入 3..50；越界本地 fail-closed）。 */
  readonly sides: number;
  /** 新建 line 类别（构造模式=construction）；构造圆恒为 construction。 */
  readonly entityClass?: SketchEntityClass;
}

/**
 * 正多边形 v2 批次：
 * - 1 条 construction 构造圆（v1 始终 construction）；
 * - N 条 line，相邻端点共享持久顶点（v1 的 N 条 coincident 结构化表达）；
 * - N-1 条 `equal`（line0↔lineK，与 v1 payload 逐项一致）；
 * - N 条 `angle` 维度（value=2π/N rad、directed 分支，与 v1 angle payload
 *   同一外角语义；solver 等价性未在本切片真栈验证，见证据文档）。
 * 边数越界/零构造半径 → 本地 fail-closed 零写。
 */
export async function commitSketchPolygonV2(
  input: CommitSketchPolygonV2Input,
): Promise<SketchArcPolygonV2CommitResult> {
  const resolved = resolveV2WritePlan(input.variant, input.system, input.activeSketchId);
  if (!resolved.ok) return { ok: false, failure: resolved.failure };
  const { system } = resolved.plan;

  if (
    !Number.isInteger(input.sides)
    || input.sides < POLYGON_MIN_SIDES
    || input.sides > POLYGON_MAX_SIDES
  ) {
    return {
      ok: false,
      failure: failure(
        input.variant,
        'degenerate',
        'sides',
        `polygon sides must be an integer in ${POLYGON_MIN_SIDES}..${POLYGON_MAX_SIDES}`,
        'partStudio.sketch.create.toasts.polygonDegenerate',
      ),
    };
  }
  const invalid = requireFinitePoints(input.variant, input.points, 2, 'polygon');
  if (invalid !== undefined) return { ok: false, failure: invalid };

  const [center, radiusPoint] = input.points as [SketchPoint2, SketchPoint2];
  const polygon = regularPolygonVertices(center, radiusPoint, input.sides, polygonModeOf(input.variant));
  if (polygon === undefined) {
    return {
      ok: false,
      failure: failure(
        input.variant,
        'degenerate',
        'anchors',
        'polygon requires a non-zero construction radius and 3..50 sides',
        'partStudio.sketch.create.toasts.polygonDegenerate',
      ),
    };
  }

  const sides = input.sides;
  const lineClass = input.entityClass ?? 'normal';
  const key = nextBatchKeyFactory(input.variant === 'polygonInscribed' ? 'polygon-in' : 'polygon-circ');
  const outcome = await system.applyV2Edit((builder) => {
    // v1 构造圆恒为 construction（与构造模式无关）。
    builder.createEntity(
      {
        entityClass: 'construction',
        geometry: {
          kind: 'circle',
          center: toSharedPoint(center),
          radius: polygon.constructionRadius,
        },
      },
      { draftKey: key('circle') },
    );

    const lineKeys: string[] = [];
    for (let index = 0; index < sides; index++) {
      const from = polygon.vertices[index]!;
      const to = polygon.vertices[(index + 1) % sides]!;
      const attachments: SketchEditVertexAttachmentInputV2[] = [];
      if (index > 0) attachments.push(attachToDraft('start', lineKeys[index - 1]!, 'end'));
      if (index === sides - 1) attachments.push(attachToDraft('end', lineKeys[0]!, 'start'));
      const line = builder.createEntity(
        {
          entityClass: lineClass,
          geometry: { kind: 'line', start: toSharedPoint(from), end: toSharedPoint(to) },
          ...(attachments.length === 0 ? {} : { vertexAttachments: attachments }),
        },
        { draftKey: key(`l${index}`) },
      );
      lineKeys.push(line.draftKey);
    }

    // v1 equal：line0 与每条 lineK（K=1..N-1）。
    for (let index = 1; index < sides; index++) {
      builder.createConstraint({
        constraintKind: 'equal',
        bindings: [
          draftEntityBinding(lineKeys[0]!, 'a'),
          draftEntityBinding(lineKeys[index]!, 'b'),
        ],
      });
    }
    // v1 angle：相邻边外角 2π/N（有符号 directed 维度）。
    const turn = (2 * Math.PI) / sides;
    for (let index = 0; index < sides; index++) {
      builder.createConstraint({
        constraintKind: 'dimension',
        bindings: [
          draftEntityBinding(lineKeys[index]!, 'a'),
          draftEntityBinding(lineKeys[(index + 1) % sides]!, 'b'),
        ],
        dimension: {
          subfamily: 'angle',
          driving: true,
          branch: 'directed',
          nominal: angleQuantity(turn),
        },
      });
    }
  });
  return { ok: true, outcome };
}

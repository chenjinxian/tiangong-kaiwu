/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 Normal endpoint/tangent analysis（web 只读纯函数，默认 off）。
 *
 * 目标：为 Normal 工具与 v2 约束 glyph 提供**同一份**端点关系与端点切向
 * 判定，避免工具/glyph 两套猜测：
 * - 端点关系只能是显式共享顶点（同一 `SketchVertexId`，`sharedOwners` 或
 *   同一 lineage owner）或显式 `coincident` 约束（绑定 line 端点顶点 +
 *   fitSpline 端点顶点，ID 精确匹配）；坐标重合不算关系，多候选一律
 *   fail-closed（ADR FS-05/FS-06）。
 * - 端点切向只来自 shared A1 解析导数（`fitSplineA1EndpointTangent` +
 *   `fitSplineA1EndpointTangentRule`）：clamped N 点 = authored fixed 导数；
 *   natural N=2 = `P1-P0`；natural N>2 = 解析导数与稠密精确权重（私有 solver
 *   已实现解析方程/Jacobian）。权重/导数非法、A1 拒绝或切向为零仍 fail-closed，
 *   绝不用 chord/相邻拟合点冒充切向。
 * - 线方向/几何必须有限且非退化；所有输出均为草图局部 (u,v)，零写、零
 *   RPC、不注册工具、不新增选择权威。
 */

import {
  buildFitSplineA1,
  fitSplineA1EndpointTangent,
  fitSplineA1EndpointTangentRule,
  sampleFitSplineA1,
  sketchVertexRoleForEntity,
  type FitSplineEntityGeometry,
  type SketchDesignV2Read,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchPoint2,
} from '@luban-cad/shared';

export type NormalEndpoint = 'start' | 'end';

export type NormalRelationSource = 'sharedVertex' | 'coincidence';

export type NormalAnalysisFailureCode =
  | 'web-sketch-normal/line-not-found'
  | 'web-sketch-normal/fit-spline-not-found'
  | 'web-sketch-normal/invalid-line'
  | 'web-sketch-normal/invalid-fit-spline'
  | 'web-sketch-normal/endpoint-relation-missing'
  | 'web-sketch-normal/endpoint-relation-ambiguous'
  | 'web-sketch-normal/fit-spline-tangent-unsupported'
  | 'web-sketch-normal/invalid-tangent';

export interface NormalAnalysisFailure {
  readonly ok: false;
  readonly code: NormalAnalysisFailureCode;
  readonly path: string;
  readonly message: string;
  readonly reason?: string;
}

export function normalAnalysisFailure(
  code: NormalAnalysisFailureCode,
  path: string,
  message: string,
  reason?: string,
): NormalAnalysisFailure {
  return {
    ok: false,
    code,
    path,
    message,
    ...(reason === undefined ? {} : { reason }),
  };
}

function isFinitePoint(value: { readonly x: unknown; readonly y: unknown } | undefined): value is SketchPoint2 {
  return value !== undefined
    && typeof value.x === 'number'
    && Number.isFinite(value.x)
    && typeof value.y === 'number'
    && Number.isFinite(value.y);
}

function zeroVector(value: SketchPoint2): boolean {
  return value.x === 0 && value.y === 0;
}

function findEntity(
  design: SketchDesignV2Read,
  entityId: string,
): SketchEntityV2 | undefined {
  return design.definition.entities.find((entity) => entity.id === entityId);
}

function lineDirectionOf(line: SketchEntityV2): SketchPoint2 | undefined {
  if (line.kind !== 'line')
    return undefined;
  const start = line.geometry.start;
  const end = line.geometry.end;
  if (!isFinitePoint(start) || !isFinitePoint(end))
    return undefined;
  const direction = { x: end.x - start.x, y: end.y - start.y };
  if (zeroVector(direction))
    return undefined;
  return direction;
}

function fitSplinePointCount(fitSpline: SketchEntityV2): number | undefined {
  if (fitSpline.kind !== 'fitSpline')
    return undefined;
  const points = fitSpline.geometry.points;
  if (!Array.isArray(points) || points.length < 2)
    return undefined;
  return points.length;
}

/**
 * 结构角色类型以 shared helper 的返回值为准（sketch-ir 的顶点角色；包入口
 * 另有同名的 identity 绑定角色，不能混用）。
 */
type StructuralVertexRole = NonNullable<ReturnType<typeof sketchVertexRoleForEntity>>;

function lineEndpointOfRole(role: StructuralVertexRole | undefined): NormalEndpoint | undefined {
  return role === 'start' || role === 'end' ? role : undefined;
}

/**
 * fitSpline 端点结构角色：`{fitPoint:0}`/`{fitPoint:N-1}` 为规范形态；
 * `'start'`/`'end'` 作为设计文档提到的别名同样识别。同一端点若出现多个
 * 顶点会在调用方按“角色歧义”fail-closed。
 */
function fitSplineEndpointOfRole(
  role: StructuralVertexRole | undefined,
  pointCount: number,
): NormalEndpoint | undefined {
  if (role === 'start')
    return 'start';
  if (role === 'end')
    return 'end';
  if (typeof role === 'object' && role !== null && 'fitPoint' in role) {
    if (role.fitPoint === 0)
      return 'start';
    if (role.fitPoint === pointCount - 1)
      return 'end';
  }
  return undefined;
}

interface EndpointVertexIndex {
  readonly lineEndpoints: ReadonlyMap<NormalEndpoint, string>;
  readonly fitSplineEndpoints: ReadonlyMap<NormalEndpoint, string>;
  readonly ambiguous: boolean;
}

/** 逐顶点收集 line/fitSpline 的结构端点身份；重复端点角色 → ambiguous。 */
function indexEndpointVertices(
  design: SketchDesignV2Read,
  lineEntityId: SketchEntityId,
  fitSplineEntityId: SketchEntityId,
  fitSplinePointCount: number,
): EndpointVertexIndex {
  const lineEndpoints = new Map<NormalEndpoint, string>();
  const fitSplineEndpoints = new Map<NormalEndpoint, string>();
  let ambiguous = false;
  for (const vertex of design.definition.vertices) {
    const lineRole = lineEndpointOfRole(sketchVertexRoleForEntity(vertex, lineEntityId));
    if (lineRole !== undefined) {
      const existing = lineEndpoints.get(lineRole);
      if (existing !== undefined && existing !== vertex.id)
        ambiguous = true;
      else
        lineEndpoints.set(lineRole, vertex.id);
    }
    const fitRole = fitSplineEndpointOfRole(
      sketchVertexRoleForEntity(vertex, fitSplineEntityId),
      fitSplinePointCount,
    );
    if (fitRole !== undefined) {
      const existing = fitSplineEndpoints.get(fitRole);
      if (existing !== undefined && existing !== vertex.id)
        ambiguous = true;
      else
        fitSplineEndpoints.set(fitRole, vertex.id);
    }
  }
  return { lineEndpoints, fitSplineEndpoints, ambiguous };
}

function reverseEndpointMap(
  endpoints: ReadonlyMap<NormalEndpoint, string>,
): ReadonlyMap<string, NormalEndpoint> {
  return new Map([...endpoints.entries()].map(([endpoint, vertexId]) => [vertexId, endpoint]));
}

interface CandidateRelation {
  readonly lineEndpoint: NormalEndpoint;
  readonly fitSplineEndpoint: NormalEndpoint;
  readonly source: NormalRelationSource;
  readonly sharedVertexId?: string;
  readonly lineVertexId: string;
  readonly fitSplineVertexId: string;
}

export interface NormalEndpointRelation {
  readonly lineEntityId: string;
  readonly fitSplineEntityId: string;
  readonly lineEndpoint: NormalEndpoint;
  readonly fitSplineEndpoint: NormalEndpoint;
  readonly source: NormalRelationSource;
  readonly sharedVertexId?: string;
  readonly lineVertexId: string;
  readonly fitSplineVertexId: string;
  /** 草图局部锚点 = fitSpline 端点几何点。 */
  readonly anchor: SketchPoint2;
  /** line 端点指向另一端的原始方向（非单位化；仅供预览 ghost）。 */
  readonly lineDirection: SketchPoint2;
}

export type NormalRelationResult =
  | { readonly ok: true; readonly relation: NormalEndpointRelation }
  | NormalAnalysisFailure;

function candidateKey(candidate: CandidateRelation): string {
  return `${candidate.lineEndpoint}|${candidate.fitSplineEndpoint}`;
}

function isLineEndpointRef(
  ref: { readonly kind: string; readonly entityId?: string; readonly vertexId?: string },
  lineEntityId: string,
  vertexId: string | undefined,
): boolean {
  return vertexId !== undefined
    && ref.kind === 'vertex'
    && ref.entityId === lineEntityId
    && ref.vertexId === vertexId;
}

function isFitSplineEndpointRef(
  ref: { readonly kind: string; readonly entityId?: string; readonly vertexId?: string },
  fitSplineEntityId: string,
  vertexId: string | undefined,
): boolean {
  return vertexId !== undefined
    && ref.kind === 'vertex'
    && ref.entityId === fitSplineEntityId
    && ref.vertexId === vertexId;
}

/**
 * 解析 line + fitSpline 的显式共享端点关系：
 * 1) 同一持久 vertex ID（line 端点角色 + fitSpline 端点角色在同一 vertex 行）；
 * 2) `coincident` 约束的 vertex 绑定精确命中 line 端点 vertexId 与
 *    fitSpline 端点 vertexId（顺序不限）。
 * 两种来源指向同一端点对时合并；不同端点对 → ambiguous（零写）。
 */
export function resolveNormalEndpointRelation(
  design: SketchDesignV2Read,
  lineEntityId: string,
  fitSplineEntityId: string,
): NormalRelationResult {
  const line = findEntity(design, lineEntityId);
  if (line === undefined || line.kind !== 'line') {
    return normalAnalysisFailure(
      'web-sketch-normal/line-not-found',
      'definition.entities',
      `line entity ${lineEntityId} is not present`,
    );
  }
  const lineDirection = lineDirectionOf(line);
  if (lineDirection === undefined) {
    return normalAnalysisFailure(
      'web-sketch-normal/invalid-line',
      'definition.entities.geometry',
      'line endpoints must be finite and distinct',
      'invalidLine',
    );
  }
  const fitSpline = findEntity(design, fitSplineEntityId);
  const pointCount = fitSpline === undefined ? undefined : fitSplinePointCount(fitSpline);
  if (
    fitSpline === undefined
    || fitSpline.kind !== 'fitSpline'
    || pointCount === undefined
    || !fitSpline.geometry.points.every((point) => isFinitePoint(point))
  ) {
    return normalAnalysisFailure(
      'web-sketch-normal/invalid-fit-spline',
      'definition.entities.geometry',
      'fitSpline geometry must be a finite open point list',
      'invalidFitSpline',
    );
  }

  const lineEntityIdResolved = line.id;
  const fitSplineEntityIdResolved = fitSpline.id;
  const index = indexEndpointVertices(
    design,
    lineEntityIdResolved,
    fitSplineEntityIdResolved,
    pointCount,
  );
  if (index.ambiguous) {
    return normalAnalysisFailure(
      'web-sketch-normal/endpoint-relation-ambiguous',
      'definition.vertices',
      'line/fitSpline endpoint roles are duplicated across vertices',
      'duplicateEndpointRoles',
    );
  }

  const candidates = new Map<string, CandidateRelation>();
  const addCandidate = (candidate: CandidateRelation): void => {
    const key = candidateKey(candidate);
    const existing = candidates.get(key);
    if (existing === undefined) {
      candidates.set(key, candidate);
      return;
    }
    // 同一端点对的共享顶点优先于 coincidence 证据（不改变端点对）。
    if (existing.source !== 'sharedVertex' && candidate.source === 'sharedVertex')
      candidates.set(key, candidate);
  };

  for (const vertex of design.definition.vertices) {
    const lineEndpoint = lineEndpointOfRole(
      sketchVertexRoleForEntity(vertex, lineEntityIdResolved),
    );
    const fitSplineEndpoint = fitSplineEndpointOfRole(
      sketchVertexRoleForEntity(vertex, fitSplineEntityIdResolved),
      pointCount,
    );
    if (lineEndpoint === undefined || fitSplineEndpoint === undefined)
      continue;
    addCandidate({
      lineEndpoint,
      fitSplineEndpoint,
      source: 'sharedVertex',
      sharedVertexId: vertex.id,
      lineVertexId: vertex.id,
      fitSplineVertexId: vertex.id,
    });
  }

  const lineVertexToEndpoint = reverseEndpointMap(index.lineEndpoints);
  const fitSplineVertexToEndpoint = reverseEndpointMap(index.fitSplineEndpoints);
  for (const constraint of design.definition.constraints) {
    if (constraint.kind !== 'coincident' || constraint.bindings.length < 2)
      continue;
    const refs = constraint.bindings.map((binding) => binding.ref);
    for (let first = 0; first < refs.length; first++) {
      for (let second = 0; second < refs.length; second++) {
        if (first === second)
          continue;
        const left = refs[first] as {
          readonly kind: string;
          readonly entityId?: string;
          readonly vertexId?: string;
        };
        const right = refs[second] as {
          readonly kind: string;
          readonly entityId?: string;
          readonly vertexId?: string;
        };
        const lineEndpoint = left.vertexId === undefined
          ? undefined
          : lineVertexToEndpoint.get(left.vertexId);
        const fitSplineEndpoint = right.vertexId === undefined
          ? undefined
          : fitSplineVertexToEndpoint.get(right.vertexId);
        if (lineEndpoint === undefined || fitSplineEndpoint === undefined)
          continue;
        if (
          !isLineEndpointRef(left, lineEntityIdResolved, index.lineEndpoints.get(lineEndpoint))
          || !isFitSplineEndpointRef(right, fitSplineEntityIdResolved, index.fitSplineEndpoints.get(fitSplineEndpoint))
        ) {
          continue;
        }
        addCandidate({
          lineEndpoint,
          fitSplineEndpoint,
          source: 'coincidence',
          lineVertexId: left.vertexId!,
          fitSplineVertexId: right.vertexId!,
        });
      }
    }
  }

  if (candidates.size === 0) {
    return normalAnalysisFailure(
      'web-sketch-normal/endpoint-relation-missing',
      'definition.vertices',
      'normal requires an explicit shared endpoint vertex or an explicit coincident constraint',
      'endpointRelationMissing',
    );
  }
  if (candidates.size > 1) {
    return normalAnalysisFailure(
      'web-sketch-normal/endpoint-relation-ambiguous',
      'definition.vertices',
      'more than one line/fitSpline endpoint pair satisfies a shared endpoint or coincidence',
      'endpointRelationAmbiguous',
    );
  }
  const relation = [...candidates.values()][0]!;
  const anchor = relation.fitSplineEndpoint === 'start'
    ? fitSpline.geometry.points[0]!
    : fitSpline.geometry.points[pointCount - 1]!;
  return {
    ok: true,
    relation: {
      lineEntityId,
      fitSplineEntityId,
      lineEndpoint: relation.lineEndpoint,
      fitSplineEndpoint: relation.fitSplineEndpoint,
      source: relation.source,
      ...(relation.sharedVertexId === undefined ? {} : { sharedVertexId: relation.sharedVertexId }),
      lineVertexId: relation.lineVertexId,
      fitSplineVertexId: relation.fitSplineVertexId,
      anchor: { x: anchor.x, y: anchor.y },
      lineDirection,
    },
  };
}

// =============================================================================
// Endpoint tangent support (shared A1 analytic derivative only)
// =============================================================================

export interface NormalTangentSupport {
  readonly endpoint: NormalEndpoint;
  readonly rule: 'fixed' | 'linearCombination';
  /** 草图局部 `dC/du`（mm / unit parameter）；不是单位方向。 */
  readonly tangent: SketchPoint2;
  /**
   * natural 端点：shared A1 精确权重 `w`（`C'(endpoint) = Σ w[i]·points[i]`；
   * N=2 为 `[-1,1]`，N>2 为稠密权重）。clamped 端点无此字段。
   */
  readonly weights?: readonly number[];
}

export type NormalTangentResult =
  | { readonly ok: true; readonly value: NormalTangentSupport }
  | NormalAnalysisFailure;

function tangentWeightsFor(
  rule: Extract<ReturnType<typeof fitSplineA1EndpointTangentRule>, { ok: true }>['value'],
  endpoint: NormalEndpoint,
): readonly number[] {
  return rule.kind === 'linearCombination'
    ? endpoint === 'start' ? rule.startWeights : rule.endWeights
    : [];
}

/**
 * 端点切向能力门（K10 natural N>2 已由私有 solver 解析方程/Jacobian 支持）：
 * - clamped（N 任意）：authored fixed 导数精确；
 * - natural（任意 N ≥ 2）：shared A1 解析端点导数 `fitSplineA1EndpointTangent`
 *   精确；同时校验 solver 映射用的精确线性组合权重（N=2 `[-1,1]`，N>2 稠密
 *   `Σw[i]p[i]`）。
 * 仍 fail-closed 的情况：A1 拒绝（closed/单侧导/零导/相邻重复/非有限/奇异）、
 * tangent rule 失败、权重长度/数值非法、切向非有限或为零。绝不回退
 * chord/相邻拟合点近似。
 */
export function validateNormalTangentSupport(
  design: SketchDesignV2Read,
  fitSplineEntityId: string,
  endpoint: NormalEndpoint,
): NormalTangentResult {
  const fitSpline = findEntity(design, fitSplineEntityId);
  if (fitSpline === undefined || fitSpline.kind !== 'fitSpline') {
    return normalAnalysisFailure(
      'web-sketch-normal/invalid-fit-spline',
      'definition.entities',
      `fitSpline entity ${fitSplineEntityId} is not present`,
      'invalidFitSpline',
    );
  }
  const geometry = fitSpline.geometry as FitSplineEntityGeometry;
  const built = buildFitSplineA1(geometry);
  if (!built.ok) {
    const diagnostic = built.diagnostics[0];
    const reason = typeof diagnostic?.details?.reason === 'string'
      ? diagnostic.details.reason
      : 'unknown';
    return normalAnalysisFailure(
      'web-sketch-normal/fit-spline-tangent-unsupported',
      'definition.entities.geometry',
      `fitSpline A1 evaluation failed: ${reason}`,
      reason,
    );
  }
  const rule = fitSplineA1EndpointTangentRule(geometry);
  if (!rule.ok) {
    const diagnostic = rule.diagnostics[0];
    const reason = typeof diagnostic?.details?.reason === 'string'
      ? diagnostic.details.reason
      : 'unknown';
    return normalAnalysisFailure(
      'web-sketch-normal/fit-spline-tangent-unsupported',
      'definition.entities.geometry',
      `fitSpline A1 endpoint tangent rule failed: ${reason}`,
      reason,
    );
  }
  let weights: readonly number[] | undefined;
  if (rule.value.kind === 'linearCombination') {
    weights = tangentWeightsFor(rule.value, endpoint);
    if (
      weights.length !== geometry.points.length
      || !weights.every((weight) => Number.isFinite(weight))
    ) {
      return normalAnalysisFailure(
        'web-sketch-normal/fit-spline-tangent-unsupported',
        'definition.entities.geometry',
        'fitSpline A1 endpoint tangent weights are incomplete or non-finite',
        'tangentWeightsInvalid',
      );
    }
  }
  // Analytic endpoint derivative from the same A1 curve definition (never a
  // chord or adjacent-fit-point substitute).
  const tangent = fitSplineA1EndpointTangent(built.value, endpoint);
  if (!Number.isFinite(tangent.x) || !Number.isFinite(tangent.y))
    return normalAnalysisFailure(
      'web-sketch-normal/invalid-tangent',
      'definition.entities.geometry',
      'fitSpline endpoint tangent must be finite',
      'nonFiniteTangent',
    );
  if (zeroVector(tangent))
    return normalAnalysisFailure(
      'web-sketch-normal/invalid-tangent',
      'definition.entities.geometry',
      'fitSpline endpoint tangent must be non-zero',
      'zeroTangent',
    );
  return {
    ok: true,
    value: {
      endpoint,
      rule: rule.value.kind,
      tangent: { x: tangent.x, y: tangent.y },
      ...(weights === undefined ? {} : { weights }),
    },
  };
}

export interface NormalPair {
  readonly relation: NormalEndpointRelation;
  readonly tangent: NormalTangentSupport;
}

export type NormalPairResult =
  | { readonly ok: true; readonly pair: NormalPair }
  | NormalAnalysisFailure;

/** line + fitSpline 完整判定：显式端点关系 + 精确端点切向支持。 */
export function resolveNormalPair(
  design: SketchDesignV2Read,
  lineEntityId: string,
  fitSplineEntityId: string,
): NormalPairResult {
  const relation = resolveNormalEndpointRelation(design, lineEntityId, fitSplineEntityId);
  if (!relation.ok)
    return relation;
  const tangent = validateNormalTangentSupport(design, fitSplineEntityId, relation.relation.fitSplineEndpoint);
  if (!tangent.ok)
    return tangent;
  return { ok: true, pair: { relation: relation.relation, tangent: tangent.value } };
}

// =============================================================================
// Pick hit-test (tools only; no second selection authority)
// =============================================================================

export interface NormalTargetPick {
  readonly entityId: string;
  readonly kind: 'line' | 'fitSpline';
}

function distanceToSegment(
  point: SketchPoint2,
  start: SketchPoint2,
  end: SketchPoint2,
): number {
  const abx = end.x - start.x;
  const aby = end.y - start.y;
  const lengthSquared = abx * abx + aby * aby;
  const t = lengthSquared === 0
    ? 0
    : Math.max(0, Math.min(1, ((point.x - start.x) * abx + (point.y - start.y) * aby) / lengthSquared));
  return Math.hypot(point.x - (start.x + t * abx), point.y - (start.y + t * aby));
}

function distanceToPolyline(point: SketchPoint2, points: readonly SketchPoint2[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (let index = 1; index < points.length; index++) {
    best = Math.min(best, distanceToSegment(point, points[index - 1]!, points[index]!));
  }
  return best;
}

/**
 * 最近 line/fitSpline 命中（工具两次点击的唯一取点逻辑；不写 store、不是
 * 第二套选择权威）。fitSpline 距离优先用 shared A1 采样；A1 拒绝时用原始
 * 拟合点折线**仅作命中**（提交/切向仍由 `resolveNormalPair` fail-closed）。
 */
export function pickNormalTargetAt(
  design: SketchDesignV2Read,
  hit: SketchPoint2,
  maxDistance = Number.POSITIVE_INFINITY,
): NormalTargetPick | undefined {
  let best: { distance: number; pick: NormalTargetPick } | undefined;
  for (const entity of design.definition.entities) {
    if (entity.kind === 'line') {
      if (entity.externalRefId !== undefined)
        continue;
      const start = entity.geometry.start;
      const end = entity.geometry.end;
      if (!isFinitePoint(start) || !isFinitePoint(end))
        continue;
      const distance = distanceToSegment(hit, start, end);
      if (
        Number.isFinite(distance)
        && distance <= maxDistance
        && (best === undefined || distance < best.distance)
      ) {
        best = { distance, pick: { entityId: entity.id, kind: 'line' } };
      }
      continue;
    }
    if (entity.kind === 'fitSpline') {
      if (entity.externalRefId !== undefined)
        continue;
      const points = entity.geometry.points;
      if (!Array.isArray(points) || points.length < 2 || !points.every((point) => isFinitePoint(point)))
        continue;
      let samples: readonly SketchPoint2[] = points;
      const built = buildFitSplineA1(entity.geometry);
      if (built.ok) {
        const sampled = sampleFitSplineA1(built.value);
        if (sampled.ok)
          samples = sampled.value.points;
      }
      const distance = distanceToPolyline(hit, samples);
      if (
        Number.isFinite(distance)
        && distance <= maxDistance
        && (best === undefined || distance < best.distance)
      ) {
        best = { distance, pick: { entityId: entity.id, kind: 'fitSpline' } };
      }
    }
  }
  return best?.pick;
}

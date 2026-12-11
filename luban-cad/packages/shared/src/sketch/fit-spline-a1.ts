/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-K10 A1 fitSpline evaluator/sampler (Owner decision 2026-12-09:
 * "K10 fitSpline A, first production slice A1").
 *
 * Fixed A1 semantics (pure math only; no solver, kernel, Region/profile, RPC,
 * persistence or capability enablement):
 *
 *   - degree 3 interpolating spline through every `points[i]`;
 *   - uniform knots `u_i = i / (N - 1)`, `N = points.length`, `u in [0, 1]`;
 *   - open only (`closed` must be `false`);
 *   - endpoint conditions: natural (second derivative zero) when neither
 *     `startDerivative` nor `endDerivative` is present, clamped when BOTH are
 *     present. A one-sided pair is rejected because no mixed condition is
 *     defined;
 *   - `startDerivative`/`endDerivative` are `dC/du` at `u = 0/1` (mm per unit
 *     parameter), never unit directions and never silently normalized;
 *   - consecutive duplicate fit points, non-finite values, zero endpoint
 *     derivatives and closed input fail closed. Non-adjacent duplicate points
 *     are still interpolated (an open spline may self-intersect); this matches
 *     the ADR's "consecutive duplicate points" rule.
 *
 * Build is O(N) (tridiagonal Thomas solve per coordinate) and sampling is
 * deterministic. `fitSplineA1EndpointTangentRule` exposes the analytic endpoint
 * tangent as either a fixed vector (clamped) or an exact linear combination of
 * fit points (natural) for the solver's Normal equation. A chord-direction
 * substitute is never produced.
 *
 * This module does not change the persisted fitSpline geometry keys
 * (`kind/points/closed/startDerivative/endDerivative`) or `paramsVersion`, and
 * legacy rows are not reinterpreted at parse time: the A1 curve exists only
 * when a caller asks this evaluator for it.
 */

import type {
  FitSplineEntityGeometry,
  SketchContractResult,
  SketchDiagnostic,
  SketchPoint2,
} from "../modeling/sketch-ir.js";

export const FIT_SPLINE_A1_SEMANTICS_VERSION = "fit-spline-a1-v1" as const;

export const FIT_SPLINE_A1_DEGREE = 3 as const;

export const FIT_SPLINE_A1_MIN_POINTS = 2 as const;

/** Fixed sampling density per span; exported so consumers cannot drift. */
export const FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN = 8 as const;

export type FitSplineA1EndpointConditions = "natural" | "clamped";

export type FitSplineA1Endpoint = "start" | "end";

/**
 * Stable build failure reasons (carried in `diagnostics[].details.reason`).
 * They are locale-neutral and do not depend on messages.
 */
export type FitSplineA1FailureReason =
  | "notFitSpline"
  | "tooFewPoints"
  | "closedUnsupported"
  | "nonFinitePoint"
  | "nonFiniteDerivative"
  | "duplicateFitPoints"
  | "mixedEndpointConditions"
  | "zeroEndpointDerivative"
  | "singularSystem";

export interface FitSplineA1Curve {
  readonly semanticsVersion: typeof FIT_SPLINE_A1_SEMANTICS_VERSION;
  readonly degree: typeof FIT_SPLINE_A1_DEGREE;
  readonly parameterization: "uniform";
  readonly endpointConditions: FitSplineA1EndpointConditions;
  /** Exact authored fit points, in order (defensive copies). */
  readonly points: readonly SketchPoint2[];
  /** Uniform knots `i / (N - 1)`; `knots[0] = 0`, `knots[N-1] = 1`. */
  readonly knots: readonly number[];
  /** Second derivatives `d2C/du2` at the knots. */
  readonly secondDerivatives: readonly SketchPoint2[];
  /** `dC/du(0)`; present only for the clamped condition (authored input). */
  readonly startDerivative?: SketchPoint2;
  /** `dC/du(1)`; present only for the clamped condition (authored input). */
  readonly endDerivative?: SketchPoint2;
  /** Analytic `dC/du(0)` for both endpoint conditions. */
  readonly startTangent: SketchPoint2;
  /** Analytic `dC/du(1)` for both endpoint conditions. */
  readonly endTangent: SketchPoint2;
}

/**
 * Exact endpoint tangent representation for solver mapping.
 *
 * - `fixed`: clamped endpoints; the tangent is the authored derivative and
 *   does not depend on the fit-point coordinates.
 * - `linearCombination`: natural endpoints; `tangent = sum(weights[i] *
 *   points[i])`. The weights are exact (no chord approximation). For `N = 2`
 *   this is `[-1, 1]` (the only case expressible by the legacy line
 *   vocabulary); for `N > 2` the weights are dense.
 */
export type FitSplineA1EndpointTangentRule =
  | {
    readonly kind: "fixed";
    readonly start: SketchPoint2;
    readonly end: SketchPoint2;
  }
  | {
    readonly kind: "linearCombination";
    readonly startWeights: readonly number[];
    readonly endWeights: readonly number[];
  };

export interface FitSplineA1Sample {
  readonly uValues: readonly number[];
  readonly points: readonly SketchPoint2[];
}

function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFinitePoint2(value: unknown): value is SketchPoint2 {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.x === "number" &&
    Number.isFinite(value.x) &&
    typeof value.y === "number" &&
    Number.isFinite(value.y)
  );
}

function samePoint(left: SketchPoint2, right: SketchPoint2): boolean {
  return left.x === right.x && left.y === right.y;
}

function copyPoint(point: SketchPoint2): SketchPoint2 {
  return { x: point.x, y: point.y };
}

function isZeroVector(vector: SketchPoint2): boolean {
  return vector.x === 0 && vector.y === 0;
}

function failure(
  reason: FitSplineA1FailureReason,
  message: string,
  path: string,
): { readonly ok: false; readonly diagnostics: readonly SketchDiagnostic[] } {
  return {
    ok: false,
    diagnostics: [
      {
        code: "sketch/invalid-value",
        message,
        path,
        details: {
          reason,
          semanticsVersion: FIT_SPLINE_A1_SEMANTICS_VERSION,
        },
      },
    ],
  };
}

/**
 * Thomas algorithm with explicit pivot and finite checks. Returns `undefined`
 * instead of emitting NaN/Infinity.
 */
function solveTridiagonal(
  lower: readonly number[],
  diagonal: readonly number[],
  upper: readonly number[],
  rhs: readonly number[],
): number[] | undefined {
  const n = diagonal.length;
  if (n === 0) return [];
  const b = [...diagonal];
  const d = [...rhs];
  for (let i = 1; i < n; i++) {
    const pivot = b[i - 1];
    if (!Number.isFinite(pivot) || Math.abs(pivot) < 1e-300) return undefined;
    const factor = lower[i] / pivot;
    b[i] -= factor * upper[i - 1];
    d[i] -= factor * d[i - 1];
  }
  const last = b[n - 1];
  if (!Number.isFinite(last) || Math.abs(last) < 1e-300) return undefined;
  const result = new Array<number>(n);
  result[n - 1] = d[n - 1] / last;
  if (!Number.isFinite(result[n - 1])) return undefined;
  for (let i = n - 2; i >= 0; i--) {
    const pivot = b[i];
    if (!Number.isFinite(pivot) || Math.abs(pivot) < 1e-300) return undefined;
    result[i] = (d[i] - upper[i] * result[i + 1]) / pivot;
    if (!Number.isFinite(result[i])) return undefined;
  }
  return result;
}

function uniformStep(pointCount: number): number {
  return 1 / (pointCount - 1);
}

/**
 * Solve the second derivatives for one coordinate with uniform knots
 * (`h = 1 / (N - 1)`).
 *
 * Natural: `M0 = M[N-1] = 0`, interior `M[i-1] + 4 M[i] + M[i+1] =
 * 6 (v[i+1] - 2 v[i] + v[i-1]) / h^2`.
 *
 * Clamped: full system rows
 *   `2 M0 + M1 = 6 ((v1 - v0)/h - D0) / h`
 *   `M[i-1] + 4 M[i] + M[i+1] = 6 (v[i+1] - 2 v[i] + v[i-1]) / h^2`
 *   `M[N-2] + 2 M[N-1] = 6 (D1 - (v[N-1] - v[N-2])/h) / h`.
 */
function solveSecondDerivatives(
  values: readonly number[],
  endpointConditions: FitSplineA1EndpointConditions,
  startDerivative: number,
  endDerivative: number,
): number[] | undefined {
  const pointCount = values.length;
  const h = uniformStep(pointCount);
  const hSquared = h * h;
  if (endpointConditions === "natural") {
    const interiorCount = pointCount - 2;
    if (interiorCount === 0) return [0, 0];
    const naturalLower = new Array<number>(interiorCount).fill(1);
    const naturalDiagonal = new Array<number>(interiorCount).fill(4);
    const naturalUpper = new Array<number>(interiorCount).fill(1);
    const naturalRhs = new Array<number>(interiorCount).fill(0);
    for (let index = 0; index < interiorCount; index++) {
      const node = index + 1;
      naturalRhs[index] =
        (6 * (values[node + 1] - 2 * values[node] + values[node - 1])) / hSquared;
    }
    const interior = solveTridiagonal(naturalLower, naturalDiagonal, naturalUpper, naturalRhs);
    if (interior === undefined) return undefined;
    return [0, ...interior, 0];
  }
  const lower = new Array<number>(pointCount).fill(0);
  const diagonal = new Array<number>(pointCount).fill(0);
  const upper = new Array<number>(pointCount).fill(0);
  const rhs = new Array<number>(pointCount).fill(0);
  diagonal[0] = 2;
  upper[0] = 1;
  rhs[0] = (6 * ((values[1] - values[0]) / h - startDerivative)) / h;
  for (let index = 1; index < pointCount - 1; index++) {
    lower[index] = 1;
    diagonal[index] = 4;
    upper[index] = 1;
    rhs[index] =
      (6 * (values[index + 1] - 2 * values[index] + values[index - 1])) / hSquared;
  }
  lower[pointCount - 1] = 1;
  diagonal[pointCount - 1] = 2;
  rhs[pointCount - 1] =
    (6 * (endDerivative - (values[pointCount - 1] - values[pointCount - 2]) / h)) / h;
  return solveTridiagonal(lower, diagonal, upper, rhs);
}

function spanIndex(knots: readonly number[], u: number): number {
  const lastSpan = knots.length - 2;
  if (u >= knots[lastSpan + 1]) return lastSpan;
  // Binary search over the ACTUAL knots. The previous `u * lastSpan` scaling
  // assumed a span count equal to the last span index (off by one), so for
  // N > 2 it selected a neighbouring span between knots and extrapolated that
  // cubic. A2 already used this exact search; uniform knots give the same
  // result as the intended `floor(u * (N - 1))` mapping.
  let low = 0;
  let high = lastSpan;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (u >= knots[mid]) low = mid;
    else high = mid - 1;
  }
  return low;
}

function assertUnitParameter(u: number): void {
  if (typeof u !== "number" || !Number.isFinite(u) || u < 0 || u > 1) {
    throw new RangeError(
      `${FIT_SPLINE_A1_SEMANTICS_VERSION}: u must be finite and in [0, 1], got ${String(u)}`,
    );
  }
}

/**
 * Build the exact A1 cubic interpolation curve. Pure, deterministic, O(N).
 * Rejections never return a partial curve.
 */
export function buildFitSplineA1(
  geometry: FitSplineEntityGeometry,
): SketchContractResult<FitSplineA1Curve> {
  if (
    !isPlainObject(geometry) ||
    (geometry as { readonly kind?: unknown }).kind !== "fitSpline"
  ) {
    return failure(
      "notFitSpline",
      "A1 evaluation requires fitSpline geometry",
      "geometry.kind",
    );
  }
  if (geometry.closed !== false) {
    return failure(
      "closedUnsupported",
      "A1 evaluation supports open fitSpline only; closed must be false",
      "geometry.closed",
    );
  }
  const points = geometry.points;
  if (!Array.isArray(points) || points.length < FIT_SPLINE_A1_MIN_POINTS) {
    return failure(
      "tooFewPoints",
      `fitSpline requires at least ${FIT_SPLINE_A1_MIN_POINTS} fit points`,
      "geometry.points",
    );
  }
  for (const [index, point] of points.entries()) {
    if (!isFinitePoint2(point)) {
      return failure(
        "nonFinitePoint",
        `fit point ${index} must be a finite 2D point`,
        `geometry.points[${index}]`,
      );
    }
  }
  for (let index = 1; index < points.length; index++) {
    if (samePoint(points[index - 1], points[index])) {
      return failure(
        "duplicateFitPoints",
        `adjacent fit points ${index - 1}/${index} are identical`,
        `geometry.points[${index}]`,
      );
    }
  }
  const startDerivative = geometry.startDerivative;
  const endDerivative = geometry.endDerivative;
  const hasStart = startDerivative !== undefined;
  const hasEnd = endDerivative !== undefined;
  if (hasStart !== hasEnd) {
    return failure(
      "mixedEndpointConditions",
      "startDerivative and endDerivative must both be present or both absent",
      hasStart ? "geometry.endDerivative" : "geometry.startDerivative",
    );
  }
  if (startDerivative !== undefined && endDerivative !== undefined) {
    if (!isFinitePoint2(startDerivative)) {
      return failure(
        "nonFiniteDerivative",
        "startDerivative must be finite",
        "geometry.startDerivative",
      );
    }
    if (!isFinitePoint2(endDerivative)) {
      return failure(
        "nonFiniteDerivative",
        "endDerivative must be finite",
        "geometry.endDerivative",
      );
    }
    if (isZeroVector(startDerivative) || isZeroVector(endDerivative)) {
      return failure(
        "zeroEndpointDerivative",
        "zero endpoint derivatives are not a valid clamped tangent",
        isZeroVector(startDerivative)
          ? "geometry.startDerivative"
          : "geometry.endDerivative",
      );
    }
  }

  const endpointConditions: FitSplineA1EndpointConditions =
    startDerivative === undefined ? "natural" : "clamped";
  const startX = startDerivative?.x ?? 0;
  const startY = startDerivative?.y ?? 0;
  const endX = endDerivative?.x ?? 0;
  const endY = endDerivative?.y ?? 0;
  const xValues = points.map((point) => point.x);
  const yValues = points.map((point) => point.y);
  const mx = solveSecondDerivatives(xValues, endpointConditions, startX, endX);
  const my = solveSecondDerivatives(yValues, endpointConditions, startY, endY);
  if (mx === undefined || my === undefined) {
    return failure(
      "singularSystem",
      "A1 second-derivative system is singular",
      "geometry.points",
    );
  }
  const secondDerivatives = mx.map((value, index) => ({ x: value, y: my[index] }));
  const pointCount = points.length;
  const knots = Array.from({ length: pointCount }, (_, index) => index / (pointCount - 1));
  // Clamped endpoints return the authored derivative EXACTLY (no floating
  // round-trip through the second-derivative system); natural endpoints use
  // the analytic spline derivative.
  const startTangent = startDerivative === undefined
    ? evaluateSegmentDerivative(points, knots, secondDerivatives, 0, 0)
    : copyPoint(startDerivative);
  const endTangent = endDerivative === undefined
    ? evaluateSegmentDerivative(
      points,
      knots,
      secondDerivatives,
      pointCount - 2,
      knots[pointCount - 1],
    )
    : copyPoint(endDerivative);
  return {
    ok: true,
    value: {
      semanticsVersion: FIT_SPLINE_A1_SEMANTICS_VERSION,
      degree: FIT_SPLINE_A1_DEGREE,
      parameterization: "uniform",
      endpointConditions,
      points: points.map(copyPoint),
      knots,
      secondDerivatives,
      ...(startDerivative === undefined || endDerivative === undefined
        ? {}
        : {
          startDerivative: copyPoint(startDerivative),
          endDerivative: copyPoint(endDerivative),
        }),
      startTangent,
      endTangent,
    },
    diagnostics: [],
  };
}

function evaluateSegmentDerivative(
  points: readonly SketchPoint2[],
  knots: readonly number[],
  secondDerivatives: readonly SketchPoint2[],
  span: number,
  u: number,
): SketchPoint2 {
  const h = knots[span + 1] - knots[span];
  const t = u - knots[span];
  const a = h - t;
  const p0 = points[span];
  const p1 = points[span + 1];
  const m0 = secondDerivatives[span];
  const m1 = secondDerivatives[span + 1];
  const baseX = (p1.x - p0.x) / h - (h * (m1.x - m0.x)) / 6;
  const baseY = (p1.y - p0.y) / h - (h * (m1.y - m0.y)) / 6;
  return {
    x: (-m0.x * (a * a)) / (2 * h) + (m1.x * (t * t)) / (2 * h) + baseX,
    y: (-m0.y * (a * a)) / (2 * h) + (m1.y * (t * t)) / (2 * h) + baseY,
  };
}

/**
 * Evaluate `C(u)` at `u in [0, 1]`. The authored endpoints are returned
 * exactly; interior knots interpolate to floating-point tolerance.
 */
export function evaluateFitSplineA1(curve: FitSplineA1Curve, u: number): SketchPoint2 {
  assertUnitParameter(u);
  const last = curve.points.length - 1;
  if (u === 0) return copyPoint(curve.points[0]);
  if (u === 1) return copyPoint(curve.points[last]);
  const span = spanIndex(curve.knots, u);
  const h = curve.knots[span + 1] - curve.knots[span];
  const t = u - curve.knots[span];
  const a = h - t;
  const p0 = curve.points[span];
  const p1 = curve.points[span + 1];
  const m0 = curve.secondDerivatives[span];
  const m1 = curve.secondDerivatives[span + 1];
  const scale0 = (a * a * a) / (6 * h);
  const scale1 = (t * t * t) / (6 * h);
  return {
    x:
      scale0 * m0.x +
      scale1 * m1.x +
      (p0.x * a) / h +
      (p1.x * t) / h -
      (h * a * m0.x) / 6 -
      (h * t * m1.x) / 6,
    y:
      scale0 * m0.y +
      scale1 * m1.y +
      (p0.y * a) / h +
      (p1.y * t) / h -
      (h * a * m0.y) / 6 -
      (h * t * m1.y) / 6,
  };
}

/** Evaluate `dC/du` at `u in [0, 1]` (mm per unit parameter). */
export function evaluateFitSplineA1Derivative(
  curve: FitSplineA1Curve,
  u: number,
): SketchPoint2 {
  assertUnitParameter(u);
  if (u === 0) return copyPoint(curve.startTangent);
  if (u === 1) return copyPoint(curve.endTangent);
  const span = spanIndex(curve.knots, u);
  return evaluateSegmentDerivative(
    curve.points,
    curve.knots,
    curve.secondDerivatives,
    span,
    u,
  );
}

/** Evaluate `d2C/du2` at `u in [0, 1]` (linear inside each span). */
export function evaluateFitSplineA1SecondDerivative(
  curve: FitSplineA1Curve,
  u: number,
): SketchPoint2 {
  assertUnitParameter(u);
  const span = spanIndex(curve.knots, u);
  const h = curve.knots[span + 1] - curve.knots[span];
  const t = u - curve.knots[span];
  const a = h - t;
  const m0 = curve.secondDerivatives[span];
  const m1 = curve.secondDerivatives[span + 1];
  return {
    x: (m0.x * a + m1.x * t) / h,
    y: (m0.y * a + m1.y * t) / h,
  };
}

/**
 * Analytic endpoint tangent `dC/du(0|1)`. For natural endpoints this is the
 * exact linear combination of fit points, never a chord approximation.
 */
export function fitSplineA1EndpointTangent(
  curve: FitSplineA1Curve,
  endpoint: FitSplineA1Endpoint,
): SketchPoint2 {
  return endpoint === "start" ? copyPoint(curve.startTangent) : copyPoint(curve.endTangent);
}

/** `dot(lineDirection, C'(endpoint))`; zero is the exact Normal condition. */
export function fitSplineA1NormalResidual(
  curve: FitSplineA1Curve,
  endpoint: FitSplineA1Endpoint,
  lineDirection: SketchPoint2,
): number {
  const tangent = fitSplineA1EndpointTangent(curve, endpoint);
  return lineDirection.x * tangent.x + lineDirection.y * tangent.y;
}

function solveUnitRhsPointCount(pointCount: number, last: boolean): number[] | undefined {
  const interiorCount = pointCount - 2;
  const rhs = new Array<number>(interiorCount).fill(0);
  rhs[last ? interiorCount - 1 : 0] = 1;
  return solveTridiagonal(
    new Array<number>(interiorCount).fill(1),
    new Array<number>(interiorCount).fill(4),
    new Array<number>(interiorCount).fill(1),
    rhs,
  );
}

/**
 * Exact weights `w` with `C'(endpoint) = sum(w[i] * points[i])` for natural
 * endpoints. `undefined` only if the O(N) solve is singular/non-finite.
 */
function naturalTangentWeights(
  pointCount: number,
): { readonly start: number[]; readonly end: number[] } | undefined {
  if (pointCount === 2) {
    return { start: [-1, 1], end: [-1, 1] };
  }
  const h = uniformStep(pointCount);
  const zStart = solveUnitRhsPointCount(pointCount, false);
  const zEnd = solveUnitRhsPointCount(pointCount, true);
  if (zStart === undefined || zEnd === undefined) return undefined;
  const start = new Array<number>(pointCount).fill(0);
  const end = new Array<number>(pointCount).fill(0);
  start[0] = -1 / h;
  start[1] = 1 / h;
  end[pointCount - 2] = -1 / h;
  end[pointCount - 1] = 1 / h;
  for (let node = 1; node <= pointCount - 2; node++) {
    const startCoefficient = zStart[node - 1] / h;
    start[node - 1] -= startCoefficient;
    start[node] += 2 * startCoefficient;
    start[node + 1] -= startCoefficient;
    const endCoefficient = zEnd[node - 1] / h;
    end[node - 1] += endCoefficient;
    end[node] -= 2 * endCoefficient;
    end[node + 1] += endCoefficient;
  }
  for (const weight of [...start, ...end]) {
    if (!Number.isFinite(weight)) return undefined;
  }
  return { start, end };
}

/**
 * Analytic endpoint tangent rule for solver mapping.
 *
 * Clamped endpoints return the authored fixed derivatives. Natural endpoints
 * return the exact linear-combination weights. A one-sided pair, closed input,
 * invalid geometry or singular solve fails closed; no fallback is produced.
 */
export function fitSplineA1EndpointTangentRule(
  geometry: FitSplineEntityGeometry,
): SketchContractResult<FitSplineA1EndpointTangentRule> {
  const built = buildFitSplineA1(geometry);
  if (!built.ok) return { ok: false, diagnostics: built.diagnostics };
  const curve = built.value;
  if (curve.endpointConditions === "clamped") {
    if (curve.startDerivative === undefined || curve.endDerivative === undefined) {
      // Unreachable after build; fail closed instead of inventing a tangent.
      return failure(
        "mixedEndpointConditions",
        "clamped A1 curve is missing an endpoint derivative",
        "geometry",
      );
    }
    return {
      ok: true,
      value: {
        kind: "fixed",
        start: copyPoint(curve.startDerivative),
        end: copyPoint(curve.endDerivative),
      },
      diagnostics: [],
    };
  }
  const weights = naturalTangentWeights(curve.points.length);
  if (weights === undefined) {
    return failure(
      "singularSystem",
      "A1 natural endpoint tangent weights are singular",
      "geometry.points",
    );
  }
  return {
    ok: true,
    value: {
      kind: "linearCombination",
      startWeights: weights.start,
      endWeights: weights.end,
    },
    diagnostics: [],
  };
}

/** Apply analytic endpoint tangent weights to fit points (`sum(w[i] * p[i])`). */
export function applyFitSplineA1TangentWeights(
  weights: readonly number[],
  points: readonly SketchPoint2[],
): SketchPoint2 {
  if (weights.length !== points.length) {
    throw new RangeError(
      `${FIT_SPLINE_A1_SEMANTICS_VERSION}: tangent weights/points length mismatch`,
    );
  }
  let x = 0;
  let y = 0;
  for (const [index, weight] of weights.entries()) {
    x += weight * points[index].x;
    y += weight * points[index].y;
  }
  return { x, y };
}

/**
 * Deterministic sampling: `segmentsPerSpan` steps per span plus the common
 * final knot. Every knot sample is the exact authored fit point. Fails closed
 * if a sample becomes non-finite.
 */
export function sampleFitSplineA1(
  curve: FitSplineA1Curve,
  segmentsPerSpan: number = FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
): SketchContractResult<FitSplineA1Sample> {
  if (!Number.isInteger(segmentsPerSpan) || segmentsPerSpan < 1) {
    return {
      ok: false,
      diagnostics: [
        {
          code: "sketch/invalid-value",
          message: "segmentsPerSpan must be a positive integer",
          path: "segmentsPerSpan",
          details: {
            reason: "invalidSampleSegmentCount",
            semanticsVersion: FIT_SPLINE_A1_SEMANTICS_VERSION,
          },
        },
      ],
    };
  }
  const uValues: number[] = [];
  const points: SketchPoint2[] = [];
  const spanCount = curve.points.length - 1;
  for (let span = 0; span < spanCount; span++) {
    const start = curve.knots[span];
    const end = curve.knots[span + 1];
    for (let step = 0; step < segmentsPerSpan; step++) {
      const u =
        step === 0
          ? start
          : start + ((end - start) * step) / segmentsPerSpan;
      uValues.push(u);
      points.push(step === 0 ? copyPoint(curve.points[span]) : evaluateFitSplineA1(curve, u));
    }
  }
  uValues.push(1);
  points.push(copyPoint(curve.points[curve.points.length - 1]));
  const nonFinite = points.some(
    (point) => !Number.isFinite(point.x) || !Number.isFinite(point.y),
  );
  if (nonFinite) {
    return {
      ok: false,
      diagnostics: [
        {
          code: "sketch/invalid-value",
          message: "A1 sampling produced a non-finite point",
          path: "sample",
          details: {
            reason: "nonFiniteEvaluation",
            semanticsVersion: FIT_SPLINE_A1_SEMANTICS_VERSION,
          },
        },
      ],
    };
  }
  return { ok: true, value: { uValues, points }, diagnostics: [] };
}

/** Canonical JSON of a sample for determinism comparisons; throws on failure. */
export function canonicalFitSplineA1Sample(
  curve: FitSplineA1Curve,
  segmentsPerSpan: number = FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
): string {
  const sampled = sampleFitSplineA1(curve, segmentsPerSpan);
  if (!sampled.ok) {
    throw new RangeError(
      `${FIT_SPLINE_A1_SEMANTICS_VERSION}: sampling failed (${sampled.diagnostics[0]?.message ?? "unknown"})`,
    );
  }
  return JSON.stringify(sampled.value);
}

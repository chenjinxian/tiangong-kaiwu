/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-K10 A2 fitSpline evaluator/sampler (Owner decision 2026-12-09: K10 A2 =
 * persisted/chord parameterization, the high-fidelity follow-up to A1).
 *
 * This module is ADDITIVE. It does not change A1 (`fit-spline-a1.ts`), the
 * persisted fitSpline geometry keys, or `paramsVersion`.
 *
 * A2 semantics (pure math only; no solver, kernel, Region/profile, RPC,
 * persistence or capability enablement):
 *
 *   - degree 3 interpolating spline through every `points[i]`, C2 at interior
 *     knots;
 *   - parameter domain `[0, 1]`; knots are strictly increasing with
 *     `knots[0] = 0` and `knots[N-1] = 1`;
 *   - knot rules:
 *       `persisted`    - caller-supplied knot vector, used verbatim (a v2
 *                        persisted-knots field does not exist yet; this is an
 *                        evaluator/embedding input, see the contract gap in
 *                        `fit-spline-a2-conformance.ts`);
 *       `chordLength`  - knot `i` is the normalized cumulative chord length
 *                        (`|P[i] - P[i-1]|`), the A2 default when no knots are
 *                        supplied;
 *       `centripetal`  - normalized cumulative `sqrt(|P[i] - P[i-1]|)`
 *                        (alpha = 0.5), offered for future Onshape live
 *                        alignment; it is NOT the default;
 *   - open only (`closed` must be `false`);
 *   - endpoint conditions: natural (second derivative zero) when neither
 *     `startDerivative` nor `endDerivative` is present, clamped when BOTH are
 *     present. A one-sided pair is rejected because no mixed condition is
 *     defined;
 *   - `startDerivative`/`endDerivative` are `dC/du` at `u = 0/1` (mm per unit
 *     normalized parameter), never unit directions and never silently
 *     normalized;
 *   - consecutive duplicate fit points, non-finite values, zero endpoint
 *     derivatives, closed input, invalid persisted knots and degenerate
 *     chord/centripetal parameterizations fail closed. Non-adjacent duplicate
 *     points are still interpolated (an open spline may self-intersect).
 *
 * Normal endpoint tangent (solver-facing): for a FIXED knot vector the natural
 * endpoint tangent is an exact linear combination of fit points
 * (`dC/du(0|1) = sum(w[i] * P[i])`). `fitSplineA2EndpointTangentRule` returns
 * those weights together with the exact knot vector they belong to. This is
 * what makes A2 Normal exact in the private solver mapping:
 *
 *   - `persisted`: the caller's knot vector is fixed by construction;
 *   - `chordLength`/`centripetal`: the knot vector is derived once from the
 *     authored fit points and returned as part of the rule. Callers MUST use
 *     that same frozen knot vector when they rebuild the solved curve; they
 *     must not recompute chord knots from solved points, which would make the
 *     tangent weights inconsistent (a dynamic/nonlinear reparameterization is
 *     outside this slice and fails closed at the mapping boundary).
 *
 * A chord/adjacent-point direction is never produced as a tangent substitute.
 */

import type {
  FitSplineEntityGeometry,
  SketchContractResult,
  SketchDiagnostic,
  SketchPoint2,
} from "../modeling/sketch-ir.js";
import type { FitSplineA1FailureReason } from "./fit-spline-a1.js";

export const FIT_SPLINE_A2_SEMANTICS_VERSION = "fit-spline-a2-v1" as const;

export const FIT_SPLINE_A2_DEGREE = 3 as const;

export const FIT_SPLINE_A2_MIN_POINTS = 2 as const;

/** Fixed sampling density per span; exported so consumers cannot drift. */
export const FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN = 8 as const;

/** Default A2 knot rule when the caller supplies no persisted knots. */
export const FIT_SPLINE_A2_DEFAULT_KNOT_RULE = "chordLength" as const;

export type FitSplineA2KnotRule = "persisted" | "chordLength" | "centripetal";

export type FitSplineA2EndpointConditions = "natural" | "clamped";

export type FitSplineA2Endpoint = "start" | "end";

/**
 * Stable build failure reasons (carried in `diagnostics[].details.reason`).
 * The A1 reasons are reused verbatim; A2 adds knot/parameterization reasons.
 */
export type FitSplineA2FailureReason =
  | FitSplineA1FailureReason
  | "invalidKnots"
  | "knotOptionsConflict"
  | "persistedKnotsRequired"
  | "degenerateParameterization";

export interface FitSplineA2Options {
  /**
   * Knot rule. Defaults to `persisted` when `knots` is present, otherwise
   * `chordLength`. `persisted` without `knots` fails closed.
   */
  readonly knotRule?: FitSplineA2KnotRule;
  /** Persisted knot vector for `knotRule: "persisted"`. */
  readonly knots?: readonly number[];
}

export interface FitSplineA2Curve {
  readonly semanticsVersion: typeof FIT_SPLINE_A2_SEMANTICS_VERSION;
  readonly degree: typeof FIT_SPLINE_A2_DEGREE;
  readonly parameterization: FitSplineA2KnotRule;
  readonly endpointConditions: FitSplineA2EndpointConditions;
  /** Exact authored fit points, in order (defensive copies). */
  readonly points: readonly SketchPoint2[];
  /**
   * Exact knot vector used by this curve: `knots[0] = 0`, `knots[N-1] = 1`,
   * strictly increasing. For chord/centripetal rules this is the frozen
   * parameterization derived from the authored points. Callers that solve must
   * reuse these knots for the solved curve.
   */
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
 * Exact endpoint tangent representation for solver mapping. The knot vector is
 * part of the rule: the weights are exact only for a curve built with exactly
 * these knots.
 *
 * - `fixed`: clamped endpoints; the tangent is the authored derivative.
 * - `linearCombination`: natural endpoints; `tangent = sum(weights[i] *
 *   points[i])` with the exact weights for `knots`.
 */
export type FitSplineA2EndpointTangentRule =
  | {
    readonly kind: "fixed";
    readonly knots: readonly number[];
    readonly start: SketchPoint2;
    readonly end: SketchPoint2;
  }
  | {
    readonly kind: "linearCombination";
    readonly knots: readonly number[];
    readonly startWeights: readonly number[];
    readonly endWeights: readonly number[];
  };

export interface FitSplineA2Sample {
  readonly uValues: readonly number[];
  readonly points: readonly SketchPoint2[];
}

export interface FitSplineA2ResolvedKnots {
  readonly parameterization: FitSplineA2KnotRule;
  readonly knots: readonly number[];
}

interface KnotFailure {
  readonly ok: false;
  readonly reason: FitSplineA2FailureReason;
  readonly message: string;
}

interface KnotValidation {
  readonly ok: true;
  readonly value: readonly number[];
}

interface NormalizedKnots {
  readonly ok: true;
  readonly knots: readonly number[];
}

type KnotValidationResult = KnotValidation | KnotFailure;
type NormalizedKnotsResult = NormalizedKnots | KnotFailure;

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
  reason: FitSplineA2FailureReason,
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
          semanticsVersion: FIT_SPLINE_A2_SEMANTICS_VERSION,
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

function spanGaps(knots: readonly number[]): number[] {
  const gaps: number[] = [];
  for (let index = 0; index < knots.length - 1; index++)
    gaps.push(knots[index + 1] - knots[index]);
  return gaps;
}

function validatePersistedKnots(
  raw: unknown,
  pointCount: number,
): KnotValidationResult {
  if (!Array.isArray(raw) || raw.length !== pointCount) {
    return {
      ok: false,
      reason: "invalidKnots",
      message: `persisted knots must be an array of exactly ${pointCount} numbers`,
    };
  }
  for (const [index, knot] of raw.entries()) {
    if (typeof knot !== "number" || !Number.isFinite(knot)) {
      return {
        ok: false,
        reason: "invalidKnots",
        message: `persisted knot ${index} must be finite`,
      };
    }
  }
  if (raw[0] !== 0 || raw[pointCount - 1] !== 1) {
    return {
      ok: false,
      reason: "invalidKnots",
      message: "persisted knots must start at 0 and end at 1",
    };
  }
  for (let index = 1; index < pointCount; index++) {
    if (!(raw[index] > raw[index - 1])) {
      return {
        ok: false,
        reason: "invalidKnots",
        message: `persisted knots must be strictly increasing (index ${index})`,
      };
    }
  }
  return { ok: true, value: [...raw] };
}

function normalizedCumulativeKnots(
  points: readonly SketchPoint2[],
  exponent: 0 | 0.5,
): NormalizedKnotsResult {
  const cumulative: number[] = [0];
  let total = 0;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    const deltaX = current.x - previous.x;
    const deltaY = current.y - previous.y;
    let increment = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    if (!Number.isFinite(increment) || increment <= 0) {
      return {
        ok: false,
        reason: "degenerateParameterization",
        message: `chord ${index - 1}->${index} is zero or non-finite`,
      };
    }
    if (exponent === 0.5)
      increment = Math.sqrt(increment);
    total += increment;
    if (!Number.isFinite(total) || total <= 0) {
      return {
        ok: false,
        reason: "degenerateParameterization",
        message: `cumulative parameterization overflows at chord ${index - 1}->${index}`,
      };
    }
    cumulative.push(total);
  }
  const knots = new Array<number>(points.length);
  knots[0] = 0;
  for (let index = 1; index < points.length - 1; index++)
    knots[index] = cumulative[index] / total;
  knots[points.length - 1] = 1;
  for (let index = 1; index < points.length; index++) {
    if (!Number.isFinite(knots[index]) || !(knots[index] > knots[index - 1])) {
      return {
        ok: false,
        reason: "degenerateParameterization",
        message: `normalized knot ${index} is non-finite or collapsed`,
      };
    }
  }
  return { ok: true, knots };
}

function resolveKnots(
  points: readonly SketchPoint2[],
  options: FitSplineA2Options,
): { readonly ok: true; readonly value: FitSplineA2ResolvedKnots } | KnotFailure {
  const hasKnots = options.knots !== undefined;
  const rule = options.knotRule ?? (hasKnots ? "persisted" : FIT_SPLINE_A2_DEFAULT_KNOT_RULE);
  if (hasKnots && rule !== "persisted") {
    return {
      ok: false,
      reason: "knotOptionsConflict",
      message: `knots were supplied with knotRule "${rule}"; only "persisted" accepts a knot vector`,
    };
  }
  if (rule === "persisted") {
    if (!hasKnots) {
      return {
        ok: false,
        reason: "persistedKnotsRequired",
        message: "knotRule \"persisted\" requires a knot vector",
      };
    }
    const validated = validatePersistedKnots(options.knots, points.length);
    if (validated.ok === false) return validated;
    return { ok: true, value: { parameterization: "persisted", knots: validated.value } };
  }
  const derived = normalizedCumulativeKnots(points, rule === "centripetal" ? 0.5 : 0);
  if (derived.ok === false) return derived;
  return { ok: true, value: { parameterization: rule, knots: derived.knots } };
}

/**
 * Solve the second derivatives for one coordinate with arbitrary strictly
 * increasing knots.
 *
 * Natural: `M0 = M[N-1] = 0`, interior
 *   `h[i-1] M[i-1] + 2 (h[i-1] + h[i]) M[i] + h[i] M[i+1]
 *      = 6 ((v[i+1] - v[i]) / h[i] - (v[i] - v[i-1]) / h[i-1])`.
 *
 * Clamped adds the standard endpoint rows
 *   `2 M0 + M1 = 6 ((v1 - v0) / h0 - D0) / h0`
 *   `M[N-2] + 2 M[N-1] = 6 (D1 - (v[N-1] - v[N-2]) / h[N-2]) / h[N-2]`.
 *
 * For uniform gaps this reduces exactly to the A1 system.
 */
function solveSecondDerivatives(
  values: readonly number[],
  gaps: readonly number[],
  endpointConditions: FitSplineA2EndpointConditions,
  startDerivative: number,
  endDerivative: number,
): number[] | undefined {
  const pointCount = values.length;
  if (endpointConditions === "natural") {
    const interiorCount = pointCount - 2;
    if (interiorCount === 0) return [0, 0];
    const naturalLower = new Array<number>(interiorCount).fill(0);
    const naturalDiagonal = new Array<number>(interiorCount).fill(0);
    const naturalUpper = new Array<number>(interiorCount).fill(0);
    const naturalRhs = new Array<number>(interiorCount).fill(0);
    for (let index = 0; index < interiorCount; index++) {
      const node = index + 1;
      naturalLower[index] = gaps[node - 1];
      naturalDiagonal[index] = 2 * (gaps[node - 1] + gaps[node]);
      naturalUpper[index] = gaps[node];
      naturalRhs[index] =
        6 * ((values[node + 1] - values[node]) / gaps[node]
          - (values[node] - values[node - 1]) / gaps[node - 1]);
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
  rhs[0] =
    (6 * ((values[1] - values[0]) / gaps[0] - startDerivative)) / gaps[0];
  for (let index = 1; index < pointCount - 1; index++) {
    lower[index] = gaps[index - 1];
    diagonal[index] = 2 * (gaps[index - 1] + gaps[index]);
    upper[index] = gaps[index];
    rhs[index] =
      6 * ((values[index + 1] - values[index]) / gaps[index]
        - (values[index] - values[index - 1]) / gaps[index - 1]);
  }
  lower[pointCount - 1] = 1;
  diagonal[pointCount - 1] = 2;
  rhs[pointCount - 1] =
    (6 * (endDerivative - (values[pointCount - 1] - values[pointCount - 2]) / gaps[pointCount - 2]))
    / gaps[pointCount - 2];
  return solveTridiagonal(lower, diagonal, upper, rhs);
}

function spanIndex(knots: readonly number[], u: number): number {
  const lastSpan = knots.length - 2;
  if (u >= knots[lastSpan + 1]) return lastSpan;
  // Binary search is O(log N) and avoids multiplying u by a non-uniform count.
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
      `${FIT_SPLINE_A2_SEMANTICS_VERSION}: u must be finite and in [0, 1], got ${String(u)}`,
    );
  }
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
 * Derive the deterministic A2 knot vector for a point list and rule. This is
 * the same computation `buildFitSplineA2` performs; exported for solver
 * mapping/evidence so callers can freeze the parameterization explicitly.
 */
export function deriveFitSplineA2Knots(
  points: readonly SketchPoint2[],
  options: FitSplineA2Options = {},
): SketchContractResult<FitSplineA2ResolvedKnots> {
  if (!Array.isArray(points) || points.length < FIT_SPLINE_A2_MIN_POINTS) {
    return failure(
      "tooFewPoints",
      `fitSpline requires at least ${FIT_SPLINE_A2_MIN_POINTS} fit points`,
      "points",
    );
  }
  for (const [index, point] of points.entries()) {
    if (!isFinitePoint2(point)) {
      return failure("nonFinitePoint", `fit point ${index} must be a finite 2D point`, `points[${index}]`);
    }
  }
  for (let index = 1; index < points.length; index++) {
    if (samePoint(points[index - 1], points[index])) {
      return failure(
        "duplicateFitPoints",
        `adjacent fit points ${index - 1}/${index} are identical`,
        `points[${index}]`,
      );
    }
  }
  const resolved = resolveKnots(points, options);
  if (resolved.ok === false) {
    return failure(resolved.reason, resolved.message, "knots");
  }
  return { ok: true, value: resolved.value, diagnostics: [] };
}

/**
 * Build the exact A2 cubic interpolation curve. Pure, deterministic, O(N).
 * Rejections never return a partial curve.
 */
export function buildFitSplineA2(
  geometry: FitSplineEntityGeometry,
  options: FitSplineA2Options = {},
): SketchContractResult<FitSplineA2Curve> {
  if (
    !isPlainObject(geometry) ||
    (geometry as { readonly kind?: unknown }).kind !== "fitSpline"
  ) {
    return failure(
      "notFitSpline",
      "A2 evaluation requires fitSpline geometry",
      "geometry.kind",
    );
  }
  if (geometry.closed !== false) {
    return failure(
      "closedUnsupported",
      "A2 evaluation supports open fitSpline only; closed must be false",
      "geometry.closed",
    );
  }
  const points = geometry.points;
  if (!Array.isArray(points) || points.length < FIT_SPLINE_A2_MIN_POINTS) {
    return failure(
      "tooFewPoints",
      `fitSpline requires at least ${FIT_SPLINE_A2_MIN_POINTS} fit points`,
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

  const resolved = resolveKnots(points, options);
  if (resolved.ok === false) {
    return failure(resolved.reason, resolved.message, "knots");
  }
  const { parameterization, knots } = resolved.value;
  const gaps = spanGaps(knots);
  for (const gap of gaps) {
    if (!Number.isFinite(gap) || gap <= 0) {
      return failure(
        "degenerateParameterization",
        "knot gaps must be finite and positive",
        "knots",
      );
    }
  }

  const endpointConditions: FitSplineA2EndpointConditions =
    startDerivative === undefined ? "natural" : "clamped";
  const startX = startDerivative?.x ?? 0;
  const startY = startDerivative?.y ?? 0;
  const endX = endDerivative?.x ?? 0;
  const endY = endDerivative?.y ?? 0;
  const xValues = points.map((point) => point.x);
  const yValues = points.map((point) => point.y);
  const mx = solveSecondDerivatives(xValues, gaps, endpointConditions, startX, endX);
  const my = solveSecondDerivatives(yValues, gaps, endpointConditions, startY, endY);
  if (mx === undefined || my === undefined) {
    return failure(
      "singularSystem",
      "A2 second-derivative system is singular",
      "geometry.points",
    );
  }
  const secondDerivatives = mx.map((value, index) => ({ x: value, y: my[index] }));
  const pointCount = points.length;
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
  if (
    !Number.isFinite(startTangent.x) || !Number.isFinite(startTangent.y)
    || !Number.isFinite(endTangent.x) || !Number.isFinite(endTangent.y)
  ) {
    return failure(
      "singularSystem",
      "A2 endpoint tangents are non-finite",
      "geometry.points",
    );
  }
  return {
    ok: true,
    value: {
      semanticsVersion: FIT_SPLINE_A2_SEMANTICS_VERSION,
      degree: FIT_SPLINE_A2_DEGREE,
      parameterization,
      endpointConditions,
      points: points.map(copyPoint),
      knots: [...knots],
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

/**
 * Evaluate `C(u)` at `u in [0, 1]`. The authored endpoints are returned
 * exactly; interior knots interpolate to floating-point tolerance.
 */
export function evaluateFitSplineA2(curve: FitSplineA2Curve, u: number): SketchPoint2 {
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

/** Evaluate `dC/du` at `u in [0, 1]` (mm per unit normalized parameter). */
export function evaluateFitSplineA2Derivative(
  curve: FitSplineA2Curve,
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
export function evaluateFitSplineA2SecondDerivative(
  curve: FitSplineA2Curve,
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
 * Exact natural endpoint tangent weights for a FIXED knot vector:
 * `C'(0|1) = sum(w[i] * points[i])`.
 *
 * The weights follow from the linear system `A M = b(P)` with the endpoint
 * tangent rows. `z = A^-1 e_1` (start) / `A^-1 e_{N-2}` (end) gives
 * `M_1 = z . b` / `M_{N-2} = z . b`; `b` is linear in the point values, so the
 * weights assemble in O(N). `undefined` only for a singular/non-finite solve.
 */
function naturalTangentWeights(
  knots: readonly number[],
): { readonly start: number[]; readonly end: number[] } | undefined {
  const pointCount = knots.length;
  if (pointCount === 2) {
    return { start: [-1, 1], end: [-1, 1] };
  }
  const gaps = spanGaps(knots);
  const interiorCount = pointCount - 2;
  const lower = new Array<number>(interiorCount).fill(0);
  const diagonal = new Array<number>(interiorCount).fill(0);
  const upper = new Array<number>(interiorCount).fill(0);
  for (let index = 0; index < interiorCount; index++) {
    const node = index + 1;
    lower[index] = gaps[node - 1];
    diagonal[index] = 2 * (gaps[node - 1] + gaps[node]);
    upper[index] = gaps[node];
  }
  const solveUnit = (last: boolean): number[] | undefined => {
    const rhs = new Array<number>(interiorCount).fill(0);
    rhs[last ? interiorCount - 1 : 0] = 1;
    return solveTridiagonal(lower, diagonal, upper, rhs);
  };
  const zStart = solveUnit(false);
  const zEnd = solveUnit(true);
  if (zStart === undefined || zEnd === undefined) return undefined;

  const start = new Array<number>(pointCount).fill(0);
  const end = new Array<number>(pointCount).fill(0);
  // Direct endpoint-slope terms.
  start[0] -= 1 / gaps[0];
  start[1] += 1 / gaps[0];
  const lastGap = gaps[pointCount - 2];
  end[pointCount - 2] -= 1 / lastGap;
  end[pointCount - 1] += 1 / lastGap;
  // Interior second-derivative contribution.
  for (let index = 0; index < interiorCount; index++) {
    const node = index + 1;
    const previousGap = gaps[node - 1];
    const nextGap = gaps[node];
    const startCoefficient = gaps[0] * zStart[index];
    start[node - 1] -= startCoefficient / previousGap;
    start[node] += startCoefficient * (1 / previousGap + 1 / nextGap);
    start[node + 1] -= startCoefficient / nextGap;
    const endCoefficient = lastGap * zEnd[index];
    end[node - 1] += endCoefficient / previousGap;
    end[node] -= endCoefficient * (1 / previousGap + 1 / nextGap);
    end[node + 1] += endCoefficient / nextGap;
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
 * return the exact linear-combination weights together with the exact frozen
 * knot vector. A one-sided pair, closed input, invalid geometry, invalid knots,
 * degenerate parameterization or singular solve fails closed; no fallback is
 * produced.
 */
export function fitSplineA2EndpointTangentRule(
  geometry: FitSplineEntityGeometry,
  options: FitSplineA2Options = {},
): SketchContractResult<FitSplineA2EndpointTangentRule> {
  const built = buildFitSplineA2(geometry, options);
  if (!built.ok) return { ok: false, diagnostics: built.diagnostics };
  const curve = built.value;
  if (curve.endpointConditions === "clamped") {
    if (curve.startDerivative === undefined || curve.endDerivative === undefined) {
      // Unreachable after build; fail closed instead of inventing a tangent.
      return failure(
        "mixedEndpointConditions",
        "clamped A2 curve is missing an endpoint derivative",
        "geometry",
      );
    }
    return {
      ok: true,
      value: {
        kind: "fixed",
        knots: [...curve.knots],
        start: copyPoint(curve.startDerivative),
        end: copyPoint(curve.endDerivative),
      },
      diagnostics: [],
    };
  }
  const weights = naturalTangentWeights(curve.knots);
  if (weights === undefined) {
    return failure(
      "singularSystem",
      "A2 natural endpoint tangent weights are singular",
      "geometry.points",
    );
  }
  return {
    ok: true,
    value: {
      kind: "linearCombination",
      knots: [...curve.knots],
      startWeights: weights.start,
      endWeights: weights.end,
    },
    diagnostics: [],
  };
}

/** Apply analytic endpoint tangent weights to fit points (`sum(w[i] * p[i])`). */
export function applyFitSplineA2TangentWeights(
  weights: readonly number[],
  points: readonly SketchPoint2[],
): SketchPoint2 {
  if (weights.length !== points.length) {
    throw new RangeError(
      `${FIT_SPLINE_A2_SEMANTICS_VERSION}: tangent weights/points length mismatch`,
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
 * Analytic endpoint tangent `dC/du(0|1)`. For natural endpoints this is the
 * exact linear combination of fit points for the curve's frozen knots, never a
 * chord approximation.
 */
export function fitSplineA2EndpointTangent(
  curve: FitSplineA2Curve,
  endpoint: FitSplineA2Endpoint,
): SketchPoint2 {
  return endpoint === "start" ? copyPoint(curve.startTangent) : copyPoint(curve.endTangent);
}

/** `dot(lineDirection, C'(endpoint))`; zero is the exact Normal condition. */
export function fitSplineA2NormalResidual(
  curve: FitSplineA2Curve,
  endpoint: FitSplineA2Endpoint,
  lineDirection: SketchPoint2,
): number {
  const tangent = fitSplineA2EndpointTangent(curve, endpoint);
  return lineDirection.x * tangent.x + lineDirection.y * tangent.y;
}

/**
 * Deterministic sampling: `segmentsPerSpan` steps per span plus the common
 * final knot. Every knot sample is the exact authored fit point. Fails closed
 * if a sample becomes non-finite.
 */
export function sampleFitSplineA2(
  curve: FitSplineA2Curve,
  segmentsPerSpan: number = FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN,
): SketchContractResult<FitSplineA2Sample> {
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
            semanticsVersion: FIT_SPLINE_A2_SEMANTICS_VERSION,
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
      points.push(step === 0 ? copyPoint(curve.points[span]) : evaluateFitSplineA2(curve, u));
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
          message: "A2 sampling produced a non-finite point",
          path: "sample",
          details: {
            reason: "nonFiniteEvaluation",
            semanticsVersion: FIT_SPLINE_A2_SEMANTICS_VERSION,
          },
        },
      ],
    };
  }
  return { ok: true, value: { uValues, points }, diagnostics: [] };
}

/** Canonical JSON of a sample for determinism comparisons; throws on failure. */
export function canonicalFitSplineA2Sample(
  curve: FitSplineA2Curve,
  segmentsPerSpan: number = FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN,
): string {
  const sampled = sampleFitSplineA2(curve, segmentsPerSpan);
  if (!sampled.ok) {
    throw new RangeError(
      `${FIT_SPLINE_A2_SEMANTICS_VERSION}: sampling failed (${sampled.diagnostics[0]?.message ?? "unknown"})`,
    );
  }
  return JSON.stringify(sampled.value);
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-K10 A2 fitSpline semantics descriptor + conformance vectors.
 *
 * This is DATA ONLY:
 * - no tool/capability is registered or flipped; `productEnabled` is `false`
 *   and `capabilityStatus` is `"gated"` (K10 stays gated);
 * - no RPC/schema/paramsVersion change. The persisted v2 fitSpline geometry
 *   keys remain `kind/points/closed/startDerivative/endDerivative`; there is
 *   NO persisted `knots`/`parameterization` field in v2. `persisted` knots are
 *   therefore an evaluator/embedding input only — a documented contract gap,
 *   not a schema extension. Product data can only reach the `chordLength`
 *   (default) / `centripetal` derived rules;
 * - the vectors are inputs/expected values for shared and private conformance
 *   tests, not evidence that any solver/product path is enabled.
 *
 * The expected values were computed from the A2 definition with an independent
 * reference solve (not from the implementation under test) and are additionally
 * guarded in `fit-spline-a2.test.ts` by finite-difference derivative checks,
 * C2 continuity, exact knot interpolation and A1 parity for uniform knots.
 * They are NOT live Onshape evidence; Onshape's sketch spline parameterization
 * is still unverified.
 */

import type {
  FitSplineEntityGeometry,
  SketchPoint2,
} from "../modeling/sketch-ir.js";
import {
  FIT_SPLINE_A2_DEFAULT_KNOT_RULE,
  FIT_SPLINE_A2_DEGREE,
  FIT_SPLINE_A2_MIN_POINTS,
  FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN,
  FIT_SPLINE_A2_SEMANTICS_VERSION,
  type FitSplineA2EndpointConditions,
  type FitSplineA2FailureReason,
  type FitSplineA2KnotRule,
  type FitSplineA2Options,
} from "./fit-spline-a2.js";

export const FIT_SPLINE_A2_CONFORMANCE_SUITE_VERSION =
  "fit-spline-a2-conformance-v1" as const;

export interface FitSplineA2SemanticsDescriptor {
  readonly schemaVersion: "fit-spline-a2-semantics-v1";
  readonly semanticsVersion: typeof FIT_SPLINE_A2_SEMANTICS_VERSION;
  readonly conformanceSuiteVersion: typeof FIT_SPLINE_A2_CONFORMANCE_SUITE_VERSION;
  readonly family: "fitSpline";
  readonly curveFamily: "cubicInterpolatingSpline";
  readonly degree: typeof FIT_SPLINE_A2_DEGREE;
  readonly continuity: "C2-interior";
  readonly parameterization: readonly FitSplineA2KnotRule[];
  readonly defaultParameterization: typeof FIT_SPLINE_A2_DEFAULT_KNOT_RULE;
  readonly knotRule:
    "persisted vector; otherwise normalized cumulative chord length (sqrt chord for centripetal)";
  readonly persistedKnots: "unsupported-by-v2-schema";
  readonly interpolation: "exact-through-fit-points";
  readonly endpointConditions: readonly FitSplineA2EndpointConditions[];
  readonly defaultEndpointCondition: "natural";
  readonly closed: "unsupported";
  readonly minFitPoints: typeof FIT_SPLINE_A2_MIN_POINTS;
  readonly maxFitPoints: 4096;
  readonly derivativeSemantics:
    "dC/du over u in [0,1] normalized parameter (mm per unit parameter)";
  readonly sampleSegmentsPerSpan: typeof FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN;
  readonly deterministic: true;
  readonly productEnabled: false;
  readonly capabilityStatus: "gated";
  readonly solverMapping: "default-off";
}

/** Frozen A2 semantics tuple (data only; `maxFitPoints` is the v2 write cap). */
export const FIT_SPLINE_A2_DESCRIPTOR: FitSplineA2SemanticsDescriptor = Object.freeze({
  schemaVersion: "fit-spline-a2-semantics-v1",
  semanticsVersion: FIT_SPLINE_A2_SEMANTICS_VERSION,
  conformanceSuiteVersion: FIT_SPLINE_A2_CONFORMANCE_SUITE_VERSION,
  family: "fitSpline",
  curveFamily: "cubicInterpolatingSpline",
  degree: FIT_SPLINE_A2_DEGREE,
  continuity: "C2-interior",
  parameterization: Object.freeze([
    "persisted",
    "chordLength",
    "centripetal",
  ] as FitSplineA2KnotRule[]),
  defaultParameterization: FIT_SPLINE_A2_DEFAULT_KNOT_RULE,
  knotRule:
    "persisted vector; otherwise normalized cumulative chord length (sqrt chord for centripetal)",
  persistedKnots: "unsupported-by-v2-schema",
  interpolation: "exact-through-fit-points",
  endpointConditions: Object.freeze([
    "natural",
    "clamped",
  ] as FitSplineA2EndpointConditions[]),
  defaultEndpointCondition: "natural",
  closed: "unsupported",
  minFitPoints: FIT_SPLINE_A2_MIN_POINTS,
  maxFitPoints: 4096,
  derivativeSemantics:
    "dC/du over u in [0,1] normalized parameter (mm per unit parameter)",
  sampleSegmentsPerSpan: FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN,
  deterministic: true,
  productEnabled: false,
  capabilityStatus: "gated",
  solverMapping: "default-off",
});

export interface FitSplineA2ConformanceSample {
  readonly u: number;
  readonly point: SketchPoint2;
  /** Absolute tolerance for this sample; default 1e-12. */
  readonly tolerance?: number;
}

export interface FitSplineA2ConformanceSuccess {
  readonly ok: true;
  readonly parameterization: FitSplineA2KnotRule;
  readonly knots: readonly number[];
  readonly startTangent: SketchPoint2;
  readonly endTangent: SketchPoint2;
  readonly samples: readonly FitSplineA2ConformanceSample[];
}

export interface FitSplineA2ConformanceFailure {
  readonly ok: false;
  /** Must equal `diagnostics[0].details.reason`. */
  readonly reason: FitSplineA2FailureReason;
}

export interface FitSplineA2ConformanceVector {
  readonly id: string;
  readonly description: string;
  readonly input: FitSplineEntityGeometry;
  readonly options?: FitSplineA2Options;
  readonly expected: FitSplineA2ConformanceSuccess | FitSplineA2ConformanceFailure;
}

const CHORD_POINTS: readonly SketchPoint2[] = [
  { x: 0, y: 0 },
  { x: 3, y: 4 },
  { x: 6, y: 4 },
];

const CENTRIPETAL_KNOT_1 =
  Math.sqrt(5) / (Math.sqrt(5) + Math.sqrt(3));

/**
 * Reference conformance vectors for the frozen A2 tuple.
 *
 * Positive vectors exercise persisted, chord-length and centripetal
 * parameterizations, natural/clamped endpoint conditions, N=2 and N>2, exact
 * knot interpolation and the exact analytic endpoint tangents. FS-A2-03 also
 * pins the A1 parity case (persisted uniform knots). Negative vectors pin the
 * stable failure reasons, including the persisted-knots contract gap.
 */
export const FIT_SPLINE_A2_CONFORMANCE_VECTORS: readonly FitSplineA2ConformanceVector[] =
  Object.freeze([
    {
      id: "FS-A2-01",
      description:
        "3-point natural spline with chord-length knots: exact tangents and interpolation",
      input: { kind: "fitSpline", points: CHORD_POINTS, closed: false },
      options: { knotRule: "chordLength" },
      expected: {
        ok: true,
        parameterization: "chordLength",
        knots: [0, 0.625, 1],
        startTangent: { x: 3.8, y: 8.4 },
        endTangent: { x: 8.6, y: -1.2 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.25, point: { x: 0.99, y: 2.02 } },
          { u: 0.5, point: { x: 2.22, y: 3.56 } },
          { u: 0.75, point: { x: 3.9166666666666665, y: 4.166666666666666 } },
          { u: 0.625, point: { x: 3, y: 4 } },
          { u: 1, point: { x: 6, y: 4 } },
        ],
      },
    },
    {
      id: "FS-A2-02",
      description:
        "3-point natural spline with persisted non-uniform knots [0, 0.25, 1]",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      options: { knotRule: "persisted", knots: [0, 0.25, 1] },
      expected: {
        ok: true,
        parameterization: "persisted",
        knots: [0, 0.25, 1],
        startTangent: { x: 4.333333333333333, y: 4.666666666666667 },
        endTangent: { x: 0.33333333333333326, y: -3.333333333333333 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.125, point: { x: 0.53125, y: 0.5625 } },
          { u: 0.25, point: { x: 1, y: 1 } },
          { u: 0.5, point: { x: 1.6111111111111112, y: 1.2222222222222223 } },
          { u: 0.625, point: { x: 1.78125, y: 1.0625 } },
          { u: 1, point: { x: 2, y: 0 } },
        ],
      },
    },
    {
      id: "FS-A2-03",
      description:
        "persisted uniform knots [0, 0.5, 1] reproduce the A1 uniform natural curve exactly",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      options: { knotRule: "persisted", knots: [0, 0.5, 1] },
      expected: {
        ok: true,
        parameterization: "persisted",
        knots: [0, 0.5, 1],
        startTangent: { x: 2, y: 3 },
        endTangent: { x: 2, y: -3 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.25, point: { x: 0.5, y: 0.6875 } },
          { u: 0.5, point: { x: 1, y: 1 } },
          { u: 1, point: { x: 2, y: 0 } },
        ],
      },
    },
    {
      id: "FS-A2-04",
      description: "2-point natural chord spline is the exact straight segment",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 4, y: 3 }],
        closed: false,
      },
      expected: {
        ok: true,
        parameterization: "chordLength",
        knots: [0, 1],
        startTangent: { x: 4, y: 3 },
        endTangent: { x: 4, y: 3 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.5, point: { x: 2, y: 1.5 } },
          { u: 1, point: { x: 4, y: 3 } },
        ],
      },
    },
    {
      id: "FS-A2-05",
      description: "2-point clamped chord spline is the exact cubic Hermite segment",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
        closed: false,
        startDerivative: { x: 3, y: 6 },
        endDerivative: { x: 3, y: -6 },
      },
      expected: {
        ok: true,
        parameterization: "chordLength",
        knots: [0, 1],
        startTangent: { x: 3, y: 6 },
        endTangent: { x: 3, y: -6 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.25, point: { x: 1.84375, y: 1.125 } },
          { u: 0.5, point: { x: 5, y: 1.5 } },
          { u: 0.75, point: { x: 8.15625, y: 1.125 } },
          { u: 1, point: { x: 10, y: 0 } },
        ],
      },
    },
    {
      id: "FS-A2-06",
      description:
        "3-point natural spline with centripetal (sqrt-chord) knots",
      input: { kind: "fitSpline", points: CHORD_POINTS, closed: false },
      options: { knotRule: "centripetal" },
      expected: {
        ok: true,
        parameterization: "centripetal",
        knots: [0, CENTRIPETAL_KNOT_1, 1],
        startTangent: { x: 4.88729833462074, y: 9.098386676965932 },
        endTangent: { x: 7.211088342345193, y: -1.5491933384829666 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.5, point: { x: 2.6154737509655557, y: 3.761895003862225 } },
          { u: CENTRIPETAL_KNOT_1, point: { x: 3, y: 4 } },
          { u: 1, point: { x: 6, y: 4 } },
        ],
      },
    },
    {
      id: "FS-A2-07",
      description:
        "4-point clamped spline with chord-length knots and symmetric derivatives",
      input: {
        kind: "fitSpline",
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 2 },
          { x: 3, y: 2 },
          { x: 4, y: 0 },
        ],
        closed: false,
        startDerivative: { x: 1, y: 2 },
        endDerivative: { x: 1, y: -2 },
      },
      options: { knotRule: "chordLength" },
      expected: {
        ok: true,
        parameterization: "chordLength",
        knots: [
          0,
          0.3454915028125263,
          0.6545084971874737,
          1,
        ],
        startTangent: { x: 1, y: 2 },
        endTangent: { x: 1, y: -2 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.3, point: { x: 0.7694620646952068, y: 1.7464673290703383 } },
          { u: 0.5, point: { x: 2, y: 2.380731029102205 } },
          { u: 0.7, point: { x: 3.230537935304793, y: 1.7464673290703385 } },
          { u: 1, point: { x: 4, y: 0 } },
        ],
      },
    },
    {
      id: "FS-A2-08",
      description:
        "4-point natural spline with persisted non-uniform knots [0, 0.1, 0.6, 1]",
      input: {
        kind: "fitSpline",
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 2 },
          { x: 3, y: 2 },
          { x: 4, y: 0 },
        ],
        closed: false,
      },
      options: { knotRule: "persisted", knots: [0, 0.1, 0.6, 1] },
      expected: {
        ok: true,
        parameterization: "persisted",
        knots: [0, 0.1, 0.6, 1],
        startTangent: { x: 10.526178010471204, y: 21.75392670157068 },
        endTangent: { x: 2.75130890052356, y: -4.162303664921466 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.05, point: { x: 0.5197316753926702, y: 1.0657722513089005 } },
          { u: 0.3, point: { x: 2.2523560209424085, y: 3.5078534031413615 } },
          { u: 0.5, point: { x: 2.8073298429319373, y: 2.6910994764397906 } },
          { u: 0.8, point: { x: 3.4623036649214662, y: 0.8743455497382198 } },
          { u: 1, point: { x: 4, y: 0 } },
        ],
      },
    },
    {
      id: "FS-A2-N01",
      description: "closed fitSpline is outside the A2 slice",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: true,
      },
      expected: { ok: false, reason: "closedUnsupported" },
    },
    {
      id: "FS-A2-N02",
      description: "one-sided endpoint derivative has no defined mixed condition",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        closed: false,
        startDerivative: { x: 1, y: 0 },
      },
      expected: { ok: false, reason: "mixedEndpointConditions" },
    },
    {
      id: "FS-A2-N03",
      description: "zero clamped endpoint derivative is rejected",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        closed: false,
        startDerivative: { x: 0, y: 0 },
        endDerivative: { x: 1, y: 0 },
      },
      expected: { ok: false, reason: "zeroEndpointDerivative" },
    },
    {
      id: "FS-A2-N04",
      description: "adjacent duplicate fit points are degenerate",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }],
        closed: false,
      },
      expected: { ok: false, reason: "duplicateFitPoints" },
    },
    {
      id: "FS-A2-N05",
      description: "non-finite fit points are rejected",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: Number.POSITIVE_INFINITY, y: 1 }],
        closed: false,
      },
      expected: { ok: false, reason: "nonFinitePoint" },
    },
    {
      id: "FS-A2-N06",
      description: "fewer than two fit points are rejected",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }],
        closed: false,
      },
      expected: { ok: false, reason: "tooFewPoints" },
    },
    {
      id: "FS-A2-N07",
      description: "non-finite endpoint derivative is rejected",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        closed: false,
        startDerivative: { x: Number.NaN, y: 0 },
        endDerivative: { x: 1, y: 0 },
      },
      expected: { ok: false, reason: "nonFiniteDerivative" },
    },
    {
      id: "FS-A2-N08",
      description:
        "persisted knot rule without a knot vector fails closed (v2 schema contract gap)",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      options: { knotRule: "persisted" },
      expected: { ok: false, reason: "persistedKnotsRequired" },
    },
    {
      id: "FS-A2-N09",
      description: "persisted knot count must equal the fit point count",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      options: { knotRule: "persisted", knots: [0, 1] },
      expected: { ok: false, reason: "invalidKnots" },
    },
    {
      id: "FS-A2-N10",
      description: "persisted knots must be strictly increasing",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      options: { knotRule: "persisted", knots: [0, 1, 1] },
      expected: { ok: false, reason: "invalidKnots" },
    },
    {
      id: "FS-A2-N11",
      description: "persisted knots must start at 0 and end at 1",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        closed: false,
      },
      options: { knotRule: "persisted", knots: [0, 0.5] },
      expected: { ok: false, reason: "invalidKnots" },
    },
    {
      id: "FS-A2-N12",
      description: "a knot vector cannot accompany a derived knot rule",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      options: { knotRule: "chordLength", knots: [0, 0.5, 1] },
      expected: { ok: false, reason: "knotOptionsConflict" },
    },
    {
      id: "FS-A2-N13",
      description: "an overflowing chord parameterization fails closed",
      input: {
        kind: "fitSpline",
        points: [
          { x: 0, y: 0 },
          { x: 1e308, y: 0 },
          { x: -1e308, y: 0 },
        ],
        closed: false,
      },
      options: { knotRule: "chordLength" },
      expected: { ok: false, reason: "degenerateParameterization" },
    },
    {
      id: "FS-A2-N14",
      description: "non-finite persisted knots are rejected",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      options: { knotRule: "persisted", knots: [0, Number.NaN, 1] },
      expected: { ok: false, reason: "invalidKnots" },
    },
  ]);

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-K10 A1 fitSpline semantics descriptor + conformance vectors.
 *
 * This is DATA ONLY:
 * - no tool/capability is registered or flipped; `productEnabled` is `false`
 *   and `capabilityStatus` is `"gated"` (K10 stays gated);
 * - no RPC/schema/paramsVersion change (the persisted fitSpline geometry keys
 *   remain `kind/points/closed/startDerivative/endDerivative`);
 * - the vectors are inputs/expected values for shared and private conformance
 *   tests, not evidence that any solver/product path is enabled.
 *
 * The exact math lives in `fit-spline-a1.ts`; this module only describes the
 * frozen A1 tuple and publishes the reference vectors.
 */

import type {
  FitSplineEntityGeometry,
  SketchPoint2,
} from "../modeling/sketch-ir.js";
import {
  FIT_SPLINE_A1_DEGREE,
  FIT_SPLINE_A1_MIN_POINTS,
  FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
  FIT_SPLINE_A1_SEMANTICS_VERSION,
  type FitSplineA1EndpointConditions,
  type FitSplineA1FailureReason,
} from "./fit-spline-a1.js";

export const FIT_SPLINE_A1_CONFORMANCE_SUITE_VERSION =
  "fit-spline-a1-conformance-v1" as const;

export interface FitSplineA1SemanticsDescriptor {
  readonly schemaVersion: "fit-spline-a1-semantics-v1";
  readonly semanticsVersion: typeof FIT_SPLINE_A1_SEMANTICS_VERSION;
  readonly conformanceSuiteVersion: typeof FIT_SPLINE_A1_CONFORMANCE_SUITE_VERSION;
  readonly family: "fitSpline";
  readonly curveFamily: "cubicInterpolatingSpline";
  readonly degree: typeof FIT_SPLINE_A1_DEGREE;
  readonly continuity: "C2-interior";
  readonly parameterization: "uniform";
  readonly knotRule: "u_i = i / (N - 1)";
  readonly interpolation: "exact-through-fit-points";
  readonly endpointConditions: readonly FitSplineA1EndpointConditions[];
  readonly defaultEndpointCondition: "natural";
  readonly closed: "unsupported";
  readonly minFitPoints: typeof FIT_SPLINE_A1_MIN_POINTS;
  readonly maxFitPoints: 4096;
  readonly derivativeSemantics: "dC/du over u in [0,1] (mm per unit parameter)";
  readonly sampleSegmentsPerSpan: typeof FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN;
  readonly deterministic: true;
  readonly productEnabled: false;
  readonly capabilityStatus: "gated";
  readonly solverMapping: "default-off";
}

/**
 * Frozen A1 semantics tuple. `maxFitPoints` is the existing v2 write cap; the
 * pure shared evaluator itself is not artificially capped (legacy rows are
 * not rejected by this descriptor).
 */
export const FIT_SPLINE_A1_DESCRIPTOR: FitSplineA1SemanticsDescriptor = Object.freeze({
  schemaVersion: "fit-spline-a1-semantics-v1",
  semanticsVersion: FIT_SPLINE_A1_SEMANTICS_VERSION,
  conformanceSuiteVersion: FIT_SPLINE_A1_CONFORMANCE_SUITE_VERSION,
  family: "fitSpline",
  curveFamily: "cubicInterpolatingSpline",
  degree: FIT_SPLINE_A1_DEGREE,
  continuity: "C2-interior",
  parameterization: "uniform",
  knotRule: "u_i = i / (N - 1)",
  interpolation: "exact-through-fit-points",
  endpointConditions: Object.freeze([
    "natural",
    "clamped",
  ] as FitSplineA1EndpointConditions[]),
  defaultEndpointCondition: "natural",
  closed: "unsupported",
  minFitPoints: FIT_SPLINE_A1_MIN_POINTS,
  maxFitPoints: 4096,
  derivativeSemantics: "dC/du over u in [0,1] (mm per unit parameter)",
  sampleSegmentsPerSpan: FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
  deterministic: true,
  productEnabled: false,
  capabilityStatus: "gated",
  solverMapping: "default-off",
});

export interface FitSplineA1ConformanceSample {
  readonly u: number;
  readonly point: SketchPoint2;
  /** Absolute tolerance for this sample; default 1e-12. */
  readonly tolerance?: number;
}

export interface FitSplineA1ConformanceSuccess {
  readonly ok: true;
  readonly endpointConditions: FitSplineA1EndpointConditions;
  readonly knots: readonly number[];
  readonly startTangent: SketchPoint2;
  readonly endTangent: SketchPoint2;
  readonly samples: readonly FitSplineA1ConformanceSample[];
}

export interface FitSplineA1ConformanceFailure {
  readonly ok: false;
  /** Must equal `diagnostics[0].details.reason`. */
  readonly reason: FitSplineA1FailureReason;
}

export interface FitSplineA1ConformanceVector {
  readonly id: string;
  readonly description: string;
  readonly input: FitSplineEntityGeometry;
  readonly expected: FitSplineA1ConformanceSuccess | FitSplineA1ConformanceFailure;
}

/**
 * Reference conformance vectors for the frozen A1 tuple.
 *
 * Positive vectors exercise exact endpoint tangents, exact knot interpolation
 * and natural/clamped parity. Negative vectors pin the stable failure reasons.
 * These are reference values computed from the A1 definition, not live
 * Onshape evidence and not a solver conformance claim.
 */
export const FIT_SPLINE_A1_CONFORMANCE_VECTORS: readonly FitSplineA1ConformanceVector[] =
  Object.freeze([
    {
      id: "FS-E01",
      description: "2 fit points + both derivatives is a single cubic Hermite segment",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
        closed: false,
        startDerivative: { x: 3, y: 6 },
        endDerivative: { x: 3, y: -6 },
      },
      expected: {
        ok: true,
        endpointConditions: "clamped",
        knots: [0, 1],
        startTangent: { x: 3, y: 6 },
        endTangent: { x: 3, y: -6 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.5, point: { x: 5, y: 1.5 } },
          { u: 1, point: { x: 10, y: 0 } },
        ],
      },
    },
    {
      id: "FS-E02",
      description: "3-point natural cubic interpolates every fit point",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
      },
      expected: {
        ok: true,
        endpointConditions: "natural",
        knots: [0, 0.5, 1],
        startTangent: { x: 2, y: 3 },
        endTangent: { x: 2, y: -3 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.5, point: { x: 1, y: 1 } },
          { u: 1, point: { x: 2, y: 0 } },
        ],
      },
    },
    {
      id: "FS-E03",
      description: "2-point natural spline is the exact straight segment",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 4, y: 3 }],
        closed: false,
      },
      expected: {
        ok: true,
        endpointConditions: "natural",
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
      id: "FS-E04",
      description: "4-point natural tridiagonal solve has exact analytic endpoint tangents",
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
      expected: {
        ok: true,
        endpointConditions: "natural",
        knots: [0, 1 / 3, 2 / 3, 1],
        startTangent: { x: 2, y: 7.2 },
        endTangent: { x: 2, y: -7.2 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 1 / 3, point: { x: 1, y: 2 } },
          { u: 2 / 3, point: { x: 3, y: 2 } },
          { u: 1, point: { x: 4, y: 0 } },
        ],
      },
    },
    {
      id: "FS-E05",
      description: "clamped 3-point spline with the natural endpoint tangents reproduces the natural curve",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: false,
        startDerivative: { x: 2, y: 3 },
        endDerivative: { x: 2, y: -3 },
      },
      expected: {
        ok: true,
        endpointConditions: "clamped",
        knots: [0, 0.5, 1],
        startTangent: { x: 2, y: 3 },
        endTangent: { x: 2, y: -3 },
        samples: [
          { u: 0, point: { x: 0, y: 0 } },
          { u: 0.5, point: { x: 1, y: 1 } },
          { u: 1, point: { x: 2, y: 0 } },
        ],
      },
    },
    {
      id: "FS-E06",
      description: "closed fitSpline is outside the A1 slice",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
        closed: true,
      },
      expected: { ok: false, reason: "closedUnsupported" },
    },
    {
      id: "FS-E07",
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
      id: "FS-E08",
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
      id: "FS-E09",
      description: "adjacent duplicate fit points are degenerate",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }],
        closed: false,
      },
      expected: { ok: false, reason: "duplicateFitPoints" },
    },
    {
      id: "FS-E10",
      description: "non-finite fit points are rejected",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: Number.POSITIVE_INFINITY, y: 1 }],
        closed: false,
      },
      expected: { ok: false, reason: "nonFinitePoint" },
    },
    {
      id: "FS-E11",
      description: "fewer than two fit points are rejected",
      input: {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }],
        closed: false,
      },
      expected: { ok: false, reason: "tooFewPoints" },
    },
    {
      id: "FS-E12",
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
  ]);

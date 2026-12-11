/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-K10 A2 fitSpline evaluator/sampler unit tests. Pure deterministic math
 * only: no solver, kernel, Region/profile, RPC, live-stack or capability claim.
 *
 * The conformance vector expectations come from an independent reference solve;
 * this suite additionally checks finite-difference derivatives, C2 continuity,
 * exact knot interpolation, tangent-weight exactness and A1 parity for uniform
 * persisted knots.
 */

import { describe, expect, it } from "vitest";
import type {
  FitSplineEntityGeometry,
  SketchPoint2,
} from "../modeling/sketch-ir.js";
import {
  applyFitSplineA1TangentWeights,
  buildFitSplineA1,
  evaluateFitSplineA1,
  fitSplineA1EndpointTangentRule,
} from "./fit-spline-a1.js";
import {
  applyFitSplineA2TangentWeights,
  buildFitSplineA2,
  canonicalFitSplineA2Sample,
  deriveFitSplineA2Knots,
  evaluateFitSplineA2,
  evaluateFitSplineA2Derivative,
  evaluateFitSplineA2SecondDerivative,
  FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN,
  FIT_SPLINE_A2_SEMANTICS_VERSION,
  type FitSplineA2Curve,
  fitSplineA2EndpointTangent,
  fitSplineA2EndpointTangentRule,
  type FitSplineA2FailureReason,
  fitSplineA2NormalResidual,
  type FitSplineA2Options,
  sampleFitSplineA2,
} from "./fit-spline-a2.js";
import {
  FIT_SPLINE_A2_CONFORMANCE_SUITE_VERSION,
  FIT_SPLINE_A2_CONFORMANCE_VECTORS,
  FIT_SPLINE_A2_DESCRIPTOR,
} from "./fit-spline-a2-conformance.js";

function expectPointClose(actual: SketchPoint2, expected: SketchPoint2, precision = 12): void {
  expect(actual.x).toBeCloseTo(expected.x, precision);
  expect(actual.y).toBeCloseTo(expected.y, precision);
}

function normOf(point: SketchPoint2): number {
  return Math.sqrt(point.x * point.x + point.y * point.y);
}

function buildOk(
  geometry: FitSplineEntityGeometry,
  options: FitSplineA2Options = {},
): FitSplineA2Curve {
  const result = buildFitSplineA2(geometry, options);
  expect(result.ok, result.ok ? "" : result.diagnostics.map((entry) => entry.message).join("; ")).toBe(true);
  if (!result.ok) throw new Error("unreachable");
  return result.value;
}

function failureReason(
  geometry: FitSplineEntityGeometry,
  options: FitSplineA2Options = {},
): FitSplineA2FailureReason | undefined {
  const result = buildFitSplineA2(geometry, options);
  if (result.ok) return undefined;
  expect(result.diagnostics[0]?.code).toBe("sketch/invalid-value");
  expect(result.diagnostics[0]?.details?.semanticsVersion).toBe(
    FIT_SPLINE_A2_SEMANTICS_VERSION,
  );
  return result.diagnostics[0]?.details?.reason as FitSplineA2FailureReason | undefined;
}

const IRREGULAR_FIVE: FitSplineEntityGeometry = {
  kind: "fitSpline",
  points: [
    { x: 0, y: 0 },
    { x: 1, y: 2 },
    { x: 2.5, y: 2.5 },
    { x: 4, y: -1 },
    { x: 5, y: 0 },
  ],
  closed: false,
};

describe("fitSpline A2 conformance vectors", () => {
  it("publishes a gated descriptor with the frozen semantics version", () => {
    expect(FIT_SPLINE_A2_DESCRIPTOR.semanticsVersion).toBe(FIT_SPLINE_A2_SEMANTICS_VERSION);
    expect(FIT_SPLINE_A2_DESCRIPTOR.conformanceSuiteVersion).toBe(
      FIT_SPLINE_A2_CONFORMANCE_SUITE_VERSION,
    );
    expect(FIT_SPLINE_A2_DESCRIPTOR.degree).toBe(3);
    expect(FIT_SPLINE_A2_DESCRIPTOR.parameterization).toEqual([
      "persisted",
      "chordLength",
      "centripetal",
    ]);
    expect(FIT_SPLINE_A2_DESCRIPTOR.defaultParameterization).toBe("chordLength");
    expect(FIT_SPLINE_A2_DESCRIPTOR.persistedKnots).toBe("unsupported-by-v2-schema");
    expect(FIT_SPLINE_A2_DESCRIPTOR.endpointConditions).toEqual(["natural", "clamped"]);
    expect(FIT_SPLINE_A2_DESCRIPTOR.closed).toBe("unsupported");
    expect(FIT_SPLINE_A2_DESCRIPTOR.minFitPoints).toBe(2);
    expect(FIT_SPLINE_A2_DESCRIPTOR.maxFitPoints).toBe(4096);
    expect(FIT_SPLINE_A2_DESCRIPTOR.sampleSegmentsPerSpan).toBe(
      FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN,
    );
    expect(FIT_SPLINE_A2_DESCRIPTOR.productEnabled).toBe(false);
    expect(FIT_SPLINE_A2_DESCRIPTOR.capabilityStatus).toBe("gated");
    expect(FIT_SPLINE_A2_DESCRIPTOR.solverMapping).toBe("default-off");
  });

  for (const vector of FIT_SPLINE_A2_CONFORMANCE_VECTORS) {
    it(`${vector.id}: ${vector.description}`, () => {
      const expected = vector.expected;
      if ("reason" in expected) {
        expect(failureReason(vector.input, vector.options)).toBe(expected.reason);
        return;
      }
      const curve = buildOk(vector.input, vector.options);
      expect(curve.parameterization).toBe(expected.parameterization);
      expect(curve.points).toHaveLength(vector.input.points.length);
      expect(curve.knots).toHaveLength(expected.knots.length);
      for (const [index, knot] of expected.knots.entries())
        expect(curve.knots[index]).toBeCloseTo(knot, 12);
      expectPointClose(curve.startTangent, expected.startTangent);
      expectPointClose(curve.endTangent, expected.endTangent);
      for (const sample of expected.samples) {
        expectPointClose(
          evaluateFitSplineA2(curve, sample.u),
          sample.point,
          Math.log10(1 / (sample.tolerance ?? 1e-12)),
        );
      }
    });
  }
});

describe("fitSpline A2 exact interpolation and derivatives", () => {
  for (const rule of ["chordLength", "centripetal"] as const) {
    it(`${rule}: interpolates every fit point at its knot and is C2 interior`, () => {
      const curve = buildOk(IRREGULAR_FIVE, { knotRule: rule });
      expect(curve.parameterization).toBe(rule);
      for (const [index, point] of curve.points.entries()) {
        expectPointClose(evaluateFitSplineA2(curve, curve.knots[index]), point, 12);
      }
      expect(evaluateFitSplineA2(curve, 0)).toEqual(curve.points[0]);
      expect(evaluateFitSplineA2(curve, 1)).toEqual(
        curve.points[curve.points.length - 1],
      );
      for (let index = 1; index < curve.points.length - 1; index++) {
        const atKnot = evaluateFitSplineA2SecondDerivative(curve, curve.knots[index]);
        expectPointClose(atKnot, curve.secondDerivatives[index], 9);
      }
    });
  }

  it("matches finite differences of the curve at interior parameters", () => {
    const curve = buildOk(IRREGULAR_FIVE, { knotRule: "chordLength" });
    const h = 1e-6;
    for (const u of [0.05, 0.17, 0.33, 0.5, 0.66, 0.83, 0.95]) {
      const left = evaluateFitSplineA2(curve, u - h);
      const right = evaluateFitSplineA2(curve, u + h);
      const numeric = {
        x: (right.x - left.x) / (2 * h),
        y: (right.y - left.y) / (2 * h),
      };
      const analytic = evaluateFitSplineA2Derivative(curve, u);
      expect(Math.abs(numeric.x - analytic.x)).toBeLessThan(1e-4);
      expect(Math.abs(numeric.y - analytic.y)).toBeLessThan(1e-4);
    }
  });

  it("matches one-sided finite differences at the endpoints", () => {
    const curve = buildOk(IRREGULAR_FIVE, { knotRule: "centripetal" });
    const h = 1e-6;
    const startNumeric = {
      x: (evaluateFitSplineA2(curve, h).x - curve.points[0].x) / h,
      y: (evaluateFitSplineA2(curve, h).y - curve.points[0].y) / h,
    };
    const endPoint = curve.points[curve.points.length - 1];
    const endNumeric = {
      x: (endPoint.x - evaluateFitSplineA2(curve, 1 - h).x) / h,
      y: (endPoint.y - evaluateFitSplineA2(curve, 1 - h).y) / h,
    };
    expect(Math.abs(startNumeric.x - curve.startTangent.x)).toBeLessThan(1e-4);
    expect(Math.abs(startNumeric.y - curve.startTangent.y)).toBeLessThan(1e-4);
    expect(Math.abs(endNumeric.x - curve.endTangent.x)).toBeLessThan(1e-4);
    expect(Math.abs(endNumeric.y - curve.endTangent.y)).toBeLessThan(1e-4);
  });

  it("persisted uniform knots reproduce A1 exactly (natural and clamped)", () => {
    const cases: readonly FitSplineEntityGeometry[] = [
      IRREGULAR_FIVE,
      {
        kind: "fitSpline",
        points: [{ x: 0, y: 0 }, { x: 4, y: 3 }, { x: 8, y: 0 }],
        closed: false,
        startDerivative: { x: 0, y: 3 },
        endDerivative: { x: 0, y: -3 },
      },
    ];
    for (const geometry of cases) {
      const a1 = buildFitSplineA1(geometry);
      expect(a1.ok).toBe(true);
      if (!a1.ok) continue;
      const knots = geometry.points.map((_point, index) =>
        index / (geometry.points.length - 1));
      const a2 = buildFitSplineA2(geometry, { knotRule: "persisted", knots });
      expect(a2.ok).toBe(true);
      if (!a2.ok) continue;
      expect(a2.value.endpointConditions).toBe(a1.value.endpointConditions);
      for (let index = 0; index < knots.length; index++) {
        expectPointClose(a2.value.secondDerivatives[index], a1.value.secondDerivatives[index], 10);
      }
      expectPointClose(a2.value.startTangent, a1.value.startTangent, 10);
      expectPointClose(a2.value.endTangent, a1.value.endTangent, 10);
      // After the 2026-12-09 A1 `spanIndex` correction both evaluators use the
      // same knot binary search, so parity covers interior parameters too.
      for (const u of [0, 0.07, 0.2, 0.5, 0.61, 0.9, 1]) {
        expectPointClose(evaluateFitSplineA2(a2.value, u), evaluateFitSplineA1(a1.value, u), 10);
      }
    }
  });

  it("does not use a chord approximation for a curved natural endpoint", () => {
    for (const rule of ["chordLength", "centripetal"] as const) {
      const curve = buildOk(
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
          closed: false,
        },
        { knotRule: rule },
      );
      const chord = { x: 1, y: 1 };
      const cosine =
        (curve.startTangent.x * chord.x + curve.startTangent.y * chord.y)
        / (normOf(curve.startTangent) * normOf(chord));
      // The exact endpoint tangent is not the first chord direction.
      expect(Math.abs(cosine)).toBeLessThan(0.999);
      expect(fitSplineA2NormalResidual(curve, "start", chord)).not.toBe(0);
    }
  });

  it("natural tangent weights reproduce the analytic tangents for N=2..8", () => {
    for (const rule of ["chordLength", "centripetal"] as const) {
      for (let count = 2; count <= 8; count++) {
        const points = Array.from({ length: count }, (_, index) => ({
          x: index * 1.25,
          y: Math.sin(index * 0.7) * 2 + (index % 2 === 0 ? 0.5 : -0.25),
        }));
        const geometry: FitSplineEntityGeometry = {
          kind: "fitSpline",
          points,
          closed: false,
        };
        const curve = buildOk(geometry, { knotRule: rule });
        const ruleResult = fitSplineA2EndpointTangentRule(geometry, { knotRule: rule });
        expect(ruleResult.ok, `N=${count} ${rule}`).toBe(true);
        if (!ruleResult.ok) continue;
        expect(ruleResult.value.kind, `N=${count} ${rule}`).toBe("linearCombination");
        if (ruleResult.value.kind !== "linearCombination") continue;
        expect(ruleResult.value.knots).toEqual(curve.knots);
        expect(ruleResult.value.startWeights).toHaveLength(count);
        expect(ruleResult.value.endWeights).toHaveLength(count);
        expectPointClose(
          applyFitSplineA2TangentWeights(ruleResult.value.startWeights, points),
          curve.startTangent,
          9,
        );
        expectPointClose(
          applyFitSplineA2TangentWeights(ruleResult.value.endWeights, points),
          curve.endTangent,
          9,
        );
      }
    }
  });

  it("persisted non-uniform tangent weights match the analytic tangents", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 0 },
      { x: 5, y: 1 },
    ];
    const knots = [0, 0.05, 0.2, 0.7, 1];
    const geometry: FitSplineEntityGeometry = { kind: "fitSpline", points, closed: false };
    const curve = buildOk(geometry, { knotRule: "persisted", knots });
    const rule = fitSplineA2EndpointTangentRule(geometry, { knotRule: "persisted", knots });
    expect(rule.ok).toBe(true);
    if (!rule.ok || rule.value.kind !== "linearCombination") return;
    expectPointClose(
      applyFitSplineA2TangentWeights(rule.value.startWeights, points),
      curve.startTangent,
      9,
    );
    expectPointClose(
      applyFitSplineA2TangentWeights(rule.value.endWeights, points),
      curve.endTangent,
      9,
    );
    expect(fitSplineA2EndpointTangent(curve, "start")).toEqual(curve.startTangent);
    expect(fitSplineA2EndpointTangent(curve, "end")).toEqual(curve.endTangent);
  });

  it("clamped tangents are the authored derivatives for every knot rule", () => {
    const geometry: FitSplineEntityGeometry = {
      ...IRREGULAR_FIVE,
      startDerivative: { x: 0.75, y: 2.25 },
      endDerivative: { x: -1.5, y: 0.5 },
    };
    for (const rule of ["chordLength", "centripetal"] as const) {
      const curve = buildOk(geometry, { knotRule: rule });
      expect(curve.startTangent).toEqual(geometry.startDerivative);
      expect(curve.endTangent).toEqual(geometry.endDerivative);
      const tangentRule = fitSplineA2EndpointTangentRule(geometry, { knotRule: rule });
      expect(tangentRule.ok).toBe(true);
      if (tangentRule.ok) {
        expect(tangentRule.value).toEqual({
          kind: "fixed",
          knots: [...curve.knots],
          start: { x: 0.75, y: 2.25 },
          end: { x: -1.5, y: 0.5 },
        });
      }
    }
  });

  it("derives deterministic chord/centripetal knots equal to the curve knots", () => {
    for (const rule of ["chordLength", "centripetal"] as const) {
      const derived = deriveFitSplineA2Knots(IRREGULAR_FIVE.points, { knotRule: rule });
      expect(derived.ok).toBe(true);
      if (!derived.ok) continue;
      const curve = buildOk(IRREGULAR_FIVE, { knotRule: rule });
      expect(derived.value.parameterization).toBe(rule);
      expect(derived.value.knots).toEqual(curve.knots);
      expect(derived.value.knots[0]).toBe(0);
      expect(derived.value.knots[derived.value.knots.length - 1]).toBe(1);
    }
  });
});

describe("fitSpline A2 sampling determinism", () => {
  const geometry: FitSplineEntityGeometry = {
    kind: "fitSpline",
    points: [{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2.5, y: 2.5 }, { x: 4, y: -1 }],
    closed: false,
  };

  it("samples at fixed density, hits knots exactly and is byte-deterministic", () => {
    for (const rule of ["chordLength", "centripetal"] as const) {
      const curve = buildOk(geometry, { knotRule: rule });
      const sampled = sampleFitSplineA2(curve, 4);
      expect(sampled.ok).toBe(true);
      if (!sampled.ok) continue;
      const spanCount = curve.points.length - 1;
      expect(sampled.value.uValues).toHaveLength(4 * spanCount + 1);
      expect(sampled.value.points).toHaveLength(4 * spanCount + 1);
      for (let span = 0; span < spanCount; span++) {
        expect(sampled.value.uValues[span * 4]).toBe(curve.knots[span]);
        expect(sampled.value.points[span * 4]).toEqual(curve.points[span]);
      }
      expect(sampled.value.uValues[sampled.value.uValues.length - 1]).toBe(1);
      expect(sampled.value.points[sampled.value.points.length - 1]).toEqual(
        curve.points[curve.points.length - 1],
      );
      expect(canonicalFitSplineA2Sample(curve, 4)).toBe(
        canonicalFitSplineA2Sample(curve, 4),
      );
    }
  });

  it("uses the exported default density and rejects invalid counts", () => {
    const curve = buildOk(geometry, { knotRule: "chordLength" });
    const sampled = sampleFitSplineA2(curve);
    expect(sampled.ok).toBe(true);
    if (sampled.ok) {
      expect(sampled.value.uValues).toHaveLength(
        FIT_SPLINE_A2_SAMPLE_SEGMENTS_PER_SPAN * (curve.points.length - 1) + 1,
      );
    }
    for (const invalid of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = sampleFitSplineA2(curve, invalid);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.diagnostics[0]?.details?.reason).toBe("invalidSampleSegmentCount");
      }
    }
  });

  it("throws on an out-of-domain evaluation parameter", () => {
    const curve = buildOk(geometry, { knotRule: "chordLength" });
    for (const invalid of [-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => evaluateFitSplineA2(curve, invalid)).toThrow(RangeError);
      expect(() => evaluateFitSplineA2Derivative(curve, invalid)).toThrow(RangeError);
      expect(() => evaluateFitSplineA2SecondDerivative(curve, invalid)).toThrow(RangeError);
    }
  });

  it("builds and samples a 4096-point chord curve", () => {
    const points = Array.from({ length: 4096 }, (_, index) => ({
      x: index,
      y: Math.sin(index / 100),
    }));
    const curve = buildOk({ kind: "fitSpline", points, closed: false }, {
      knotRule: "chordLength",
    });
    expect(curve.points).toHaveLength(4096);
    expect(curve.knots[0]).toBe(0);
    expect(curve.knots[4095]).toBe(1);
    const sampled = sampleFitSplineA2(curve, 1);
    expect(sampled.ok).toBe(true);
    if (sampled.ok) {
      expect(sampled.value.points).toHaveLength(4096);
      expect(sampled.value.points[0]).toEqual(points[0]);
      expect(sampled.value.points[4095]).toEqual(points[4095]);
    }
  });
});

describe("fitSpline A2 fail-closed rules", () => {
  it("allows non-adjacent duplicate points (open self-intersecting spline)", () => {
    const curve = buildOk({
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 0 }],
      closed: false,
    });
    expect(curve.points).toHaveLength(3);
    expect(evaluateFitSplineA2(curve, 0)).toEqual({ x: 0, y: 0 });
    expect(evaluateFitSplineA2(curve, 1)).toEqual({ x: 0, y: 0 });
  });

  it("rejects every documented failure reason", () => {
    const cases: readonly [FitSplineEntityGeometry, FitSplineA2Options, FitSplineA2FailureReason][] = [
      [
        { kind: "fitSpline", points: [{ x: 0, y: 0 }], closed: false },
        {},
        "tooFewPoints",
      ],
      [
        { kind: "fitSpline", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], closed: true },
        {},
        "closedUnsupported",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: Number.NaN, y: 0 }],
          closed: false,
        },
        {},
        "nonFinitePoint",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
          closed: false,
          startDerivative: { x: 1, y: 0 },
        },
        {},
        "mixedEndpointConditions",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
          closed: false,
          startDerivative: { x: 0, y: 0 },
          endDerivative: { x: 1, y: 0 },
        },
        {},
        "zeroEndpointDerivative",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 0, y: 0 }],
          closed: false,
        },
        {},
        "duplicateFitPoints",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
          closed: false,
          startDerivative: { x: Number.POSITIVE_INFINITY, y: 0 },
          endDerivative: { x: 1, y: 0 },
        },
        {},
        "nonFiniteDerivative",
      ],
      [
        { kind: "fitSpline", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], closed: false },
        { knotRule: "persisted" },
        "persistedKnotsRequired",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
          closed: false,
        },
        { knotRule: "persisted", knots: [0, 0.5] },
        "invalidKnots",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
          closed: false,
        },
        { knotRule: "persisted", knots: [0, 0.5, 0.5] },
        "invalidKnots",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
          closed: false,
        },
        { knotRule: "persisted", knots: [0, 0.5] },
        "invalidKnots",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
          closed: false,
        },
        { knotRule: "centripetal", knots: [0, 0.5, 1] },
        "knotOptionsConflict",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1e308, y: 0 }, { x: -1e308, y: 0 }],
          closed: false,
        },
        { knotRule: "chordLength" },
        "degenerateParameterization",
      ],
    ];
    for (const [geometry, options, reason] of cases) {
      expect(failureReason(geometry, options), reason).toBe(reason);
    }
  });

  it("rejects non-fitSpline geometry with a stable reason", () => {
    const raw = {
      kind: "line",
      start: { x: 0, y: 0 },
      end: { x: 1, y: 0 },
    } as unknown as FitSplineEntityGeometry;
    expect(failureReason(raw)).toBe("notFitSpline");
  });

  it("keeps the frozen knot vector distinct from a re-derived chord vector", () => {
    // A caller that recomputes chord knots from solved points gets a different
    // parameterization; the mapping must use the rule's frozen knots instead.
    const authored = [{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 6, y: 4 }];
    const solved = [{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 5, y: 4 }];
    const frozen = buildOk(
      { kind: "fitSpline", points: authored, closed: false },
      { knotRule: "chordLength" },
    );
    const rebuilt = buildOk(
      { kind: "fitSpline", points: solved, closed: false },
      { knotRule: "persisted", knots: frozen.knots },
    );
    const rederived = buildOk(
      { kind: "fitSpline", points: solved, closed: false },
      { knotRule: "chordLength" },
    );
    expect(rebuilt.knots).toEqual(frozen.knots);
    expect(rederived.knots).not.toEqual(frozen.knots);
  });

  it("A1 and A2 evaluators keep separate semantics versions", () => {
    expect(FIT_SPLINE_A2_SEMANTICS_VERSION).toBe("fit-spline-a2-v1");
    expect(FIT_SPLINE_A2_SEMANTICS_VERSION).not.toBe("fit-spline-a1-v1");
    const curve = buildOk(IRREGULAR_FIVE, { knotRule: "chordLength" });
    // A1 uniform evaluator would use different knots for this geometry.
    const a1 = buildFitSplineA1(IRREGULAR_FIVE);
    expect(a1.ok).toBe(true);
    if (a1.ok) {
      expect(a1.value.knots).not.toEqual(curve.knots);
      expect(fitSplineA1EndpointTangentRule(IRREGULAR_FIVE).ok).toBe(true);
      expect(
        applyFitSplineA1TangentWeights([1, 0, 0, 0, 0], IRREGULAR_FIVE.points),
      ).toEqual(IRREGULAR_FIVE.points[0]);
    }
  });
});

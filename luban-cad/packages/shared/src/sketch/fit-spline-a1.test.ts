/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-K10 A1 fitSpline evaluator/sampler unit tests. Pure deterministic math
 * only: no solver, kernel, Region/profile, RPC, live-stack or capability claim.
 */

import { describe, expect, it } from "vitest";
import type {
  FitSplineEntityGeometry,
  SketchPoint2,
} from "../modeling/sketch-ir.js";
import {
  applyFitSplineA1TangentWeights,
  buildFitSplineA1,
  canonicalFitSplineA1Sample,
  evaluateFitSplineA1,
  evaluateFitSplineA1Derivative,
  evaluateFitSplineA1SecondDerivative,
  FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
  FIT_SPLINE_A1_SEMANTICS_VERSION,
  type FitSplineA1Curve,
  fitSplineA1EndpointTangent,
  fitSplineA1EndpointTangentRule,
  fitSplineA1NormalResidual,
  sampleFitSplineA1,
} from "./fit-spline-a1.js";
import {
  FIT_SPLINE_A1_CONFORMANCE_SUITE_VERSION,
  FIT_SPLINE_A1_CONFORMANCE_VECTORS,
  FIT_SPLINE_A1_DESCRIPTOR,
} from "./fit-spline-a1-conformance.js";

function expectPointClose(actual: SketchPoint2, expected: SketchPoint2, precision = 12): void {
  expect(actual.x).toBeCloseTo(expected.x, precision);
  expect(actual.y).toBeCloseTo(expected.y, precision);
}

function buildOk(geometry: FitSplineEntityGeometry): FitSplineA1Curve {
  const result = buildFitSplineA1(geometry);
  expect(result.ok, result.ok ? "" : result.diagnostics.map((entry) => entry.message).join("; ")).toBe(true);
  if (!result.ok) throw new Error("unreachable");
  return result.value;
}

function failureReason(geometry: FitSplineEntityGeometry): string | undefined {
  const result = buildFitSplineA1(geometry);
  if (result.ok) return undefined;
  expect(result.diagnostics[0]?.code).toBe("sketch/invalid-value");
  return result.diagnostics[0]?.details?.reason as string | undefined;
}

describe("fitSpline A1 conformance vectors", () => {
  it("publishes a gated descriptor with the frozen semantics version", () => {
    expect(FIT_SPLINE_A1_DESCRIPTOR.semanticsVersion).toBe(FIT_SPLINE_A1_SEMANTICS_VERSION);
    expect(FIT_SPLINE_A1_DESCRIPTOR.conformanceSuiteVersion).toBe(
      FIT_SPLINE_A1_CONFORMANCE_SUITE_VERSION,
    );
    expect(FIT_SPLINE_A1_DESCRIPTOR.degree).toBe(3);
    expect(FIT_SPLINE_A1_DESCRIPTOR.parameterization).toBe("uniform");
    expect(FIT_SPLINE_A1_DESCRIPTOR.endpointConditions).toEqual(["natural", "clamped"]);
    expect(FIT_SPLINE_A1_DESCRIPTOR.closed).toBe("unsupported");
    expect(FIT_SPLINE_A1_DESCRIPTOR.minFitPoints).toBe(2);
    expect(FIT_SPLINE_A1_DESCRIPTOR.maxFitPoints).toBe(4096);
    expect(FIT_SPLINE_A1_DESCRIPTOR.sampleSegmentsPerSpan).toBe(
      FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
    );
    expect(FIT_SPLINE_A1_DESCRIPTOR.productEnabled).toBe(false);
    expect(FIT_SPLINE_A1_DESCRIPTOR.capabilityStatus).toBe("gated");
    expect(FIT_SPLINE_A1_DESCRIPTOR.solverMapping).toBe("default-off");
  });

  for (const vector of FIT_SPLINE_A1_CONFORMANCE_VECTORS) {
    it(`${vector.id}: ${vector.description}`, () => {
      const expected = vector.expected;
      if ("reason" in expected) {
        expect(failureReason(vector.input)).toBe(expected.reason);
        return;
      }
      const curve = buildOk(vector.input);
      expect(curve.endpointConditions).toBe(expected.endpointConditions);
      expect(curve.points).toHaveLength(vector.input.points.length);
      expect(curve.knots).toEqual(expected.knots);
      expectPointClose(curve.startTangent, expected.startTangent);
      expectPointClose(curve.endTangent, expected.endTangent);
      for (const sample of expected.samples) {
        expectPointClose(
          evaluateFitSplineA1(curve, sample.u),
          sample.point,
          Math.log10(1 / (sample.tolerance ?? 1e-12)),
        );
      }
    });
  }
});

describe("fitSpline A1 exact interpolation and derivatives", () => {
  const naturalFive: FitSplineEntityGeometry = {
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

  it("interpolates every fit point at its uniform knot", () => {
    const curve = buildOk(naturalFive);
    for (const [index, point] of curve.points.entries()) {
      expectPointClose(evaluateFitSplineA1(curve, curve.knots[index]), point, 12);
    }
    expect(evaluateFitSplineA1(curve, 0)).toEqual(curve.points[0]);
    expect(evaluateFitSplineA1(curve, 1)).toEqual(curve.points[curve.points.length - 1]);
  });

  it("has C2 interior continuity at every interior knot", () => {
    const curve = buildOk(naturalFive);
    for (let index = 1; index < curve.points.length - 1; index++) {
      const atKnot = evaluateFitSplineA1SecondDerivative(curve, curve.knots[index]);
      expectPointClose(atKnot, curve.secondDerivatives[index], 9);
    }
  });

  it("matches the analytic Hermite derivative for the clamped 2-point case", () => {
    const geometry: FitSplineEntityGeometry = {
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      closed: false,
      startDerivative: { x: 3, y: 6 },
      endDerivative: { x: 3, y: -6 },
    };
    const curve = buildOk(geometry);
    expect(evaluateFitSplineA1Derivative(curve, 0)).toEqual({ x: 3, y: 6 });
    expect(evaluateFitSplineA1Derivative(curve, 1)).toEqual({ x: 3, y: -6 });
    // Hermite basis midpoint: h00=0.5, h10=0.125, h01=0.5, h11=-0.125.
    expectPointClose(evaluateFitSplineA1(curve, 0.5), { x: 5, y: 1.5 }, 12);
    // Hermite C''(0.5) = D1 - D0; the interpolating-spline M values are
    // M0 = 6(P1-P0) - 4D0 - 2D1, M1 = 6(P0-P1) + 2D0 + 4D1.
    expectPointClose(evaluateFitSplineA1SecondDerivative(curve, 0.5), { x: 0, y: -12 }, 9);
  });

  it("reports the analytic natural endpoint tangent as an exact linear combination", () => {
    const curve = buildOk({
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
      closed: false,
    });
    const rule = fitSplineA1EndpointTangentRule({
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
      closed: false,
    });
    expect(rule.ok).toBe(true);
    if (!rule.ok || rule.value.kind !== "linearCombination") return;
    // Known N=3 uniform natural coefficients (also in the K10 spike evidence).
    expect(rule.value.startWeights).toEqual([-2.5, 3, -0.5]);
    expect(rule.value.endWeights).toEqual([0.5, -3, 2.5]);
    expectPointClose(
      applyFitSplineA1TangentWeights(rule.value.startWeights, curve.points),
      curve.startTangent,
    );
    expectPointClose(
      applyFitSplineA1TangentWeights(rule.value.endWeights, curve.points),
      curve.endTangent,
    );
    expect(fitSplineA1EndpointTangent(curve, "start")).toEqual(curve.startTangent);
    expect(fitSplineA1EndpointTangent(curve, "end")).toEqual(curve.endTangent);
    expect(fitSplineA1NormalResidual(curve, "start", { x: 1, y: 1 })).toBeCloseTo(5, 12);
  });

  it("returns fixed derivatives for clamped and [-1, 1] weights for natural N=2", () => {
    const clamped = fitSplineA1EndpointTangentRule({
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      closed: false,
      startDerivative: { x: 2, y: 0 },
      endDerivative: { x: 0, y: 2 },
    });
    expect(clamped.ok).toBe(true);
    if (clamped.ok) {
      expect(clamped.value).toEqual({
        kind: "fixed",
        start: { x: 2, y: 0 },
        end: { x: 0, y: 2 },
      });
    }

    const natural = fitSplineA1EndpointTangentRule({
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 4, y: 3 }],
      closed: false,
    });
    expect(natural.ok).toBe(true);
    if (natural.ok && natural.value.kind === "linearCombination") {
      expect(natural.value.startWeights).toEqual([-1, 1]);
      expect(natural.value.endWeights).toEqual([-1, 1]);
    }
  });

  it("does not use a chord approximation for a curved natural endpoint", () => {
    const curve = buildOk({
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }],
      closed: false,
    });
    // The first chord direction is (1, 1); the true tangent is (2, 3).
    expect(curve.startTangent).not.toEqual({ x: 1, y: 1 });
    expect(fitSplineA1NormalResidual(curve, "start", { x: 1, y: 1 })).toBe(5);
  });

  it("natural tangent weights reproduce the analytic tangent for N=2..8", () => {
    for (let count = 2; count <= 8; count++) {
      const points = Array.from({ length: count }, (_, index) => ({
        x: index * 1.25,
        y: Math.sin(index * 0.7) * 2 + (index % 2 === 0 ? 0.5 : -0.25),
      }));
      const geometry: FitSplineEntityGeometry = { kind: "fitSpline", points, closed: false };
      const curve = buildOk(geometry);
      const rule = fitSplineA1EndpointTangentRule(geometry);
      expect(rule.ok, `N=${count}`).toBe(true);
      if (!rule.ok) continue;
      expect(rule.value.kind, `N=${count}`).toBe("linearCombination");
      if (rule.value.kind !== "linearCombination") continue;
      expectPointClose(
        applyFitSplineA1TangentWeights(rule.value.startWeights, points),
        curve.startTangent,
        9,
      );
      expectPointClose(
        applyFitSplineA1TangentWeights(rule.value.endWeights, points),
        curve.endTangent,
        9,
      );
    }
  });

  it("clamped tangents are the authored derivatives for N=2..8", () => {
    for (let count = 2; count <= 8; count++) {
      const points = Array.from({ length: count }, (_, index) => ({
        x: index,
        y: Math.cos(index * 0.4) * 1.5,
      }));
      const startDerivative = { x: 0.75, y: 2.25 };
      const endDerivative = { x: -1.5, y: 0.5 };
      const geometry: FitSplineEntityGeometry = {
        kind: "fitSpline",
        points,
        closed: false,
        startDerivative,
        endDerivative,
      };
      const curve = buildOk(geometry);
      const rule = fitSplineA1EndpointTangentRule(geometry);
      expect(rule.ok, `N=${count}`).toBe(true);
      if (!rule.ok) continue;
      expect(rule.value).toEqual({
        kind: "fixed",
        start: startDerivative,
        end: endDerivative,
      });
      expectPointClose(curve.startTangent, startDerivative, 9);
      expectPointClose(curve.endTangent, endDerivative, 9);
    }
  });
});

describe("fitSpline A1 sampling determinism", () => {
  const geometry: FitSplineEntityGeometry = {
    kind: "fitSpline",
    points: [{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2.5, y: 2.5 }, { x: 4, y: -1 }],
    closed: false,
  };

  it("samples at fixed density, hits knots exactly and is byte-deterministic", () => {
    const curve = buildOk(geometry);
    const sampled = sampleFitSplineA1(curve, 4);
    expect(sampled.ok).toBe(true);
    if (!sampled.ok) return;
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
    expect(canonicalFitSplineA1Sample(curve, 4)).toBe(
      canonicalFitSplineA1Sample(curve, 4),
    );
  });

  it("uses the exported default density and rejects invalid counts", () => {
    const curve = buildOk(geometry);
    const sampled = sampleFitSplineA1(curve);
    expect(sampled.ok).toBe(true);
    if (sampled.ok) {
      expect(sampled.value.uValues).toHaveLength(
        FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN * (curve.points.length - 1) + 1,
      );
    }
    for (const invalid of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = sampleFitSplineA1(curve, invalid);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.diagnostics[0]?.details?.reason).toBe("invalidSampleSegmentCount");
      }
    }
  });

  it("throws on an out-of-domain evaluation parameter", () => {
    const curve = buildOk(geometry);
    for (const invalid of [-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => evaluateFitSplineA1(curve, invalid)).toThrow(RangeError);
      expect(() => evaluateFitSplineA1Derivative(curve, invalid)).toThrow(RangeError);
      expect(() => evaluateFitSplineA1SecondDerivative(curve, invalid)).toThrow(RangeError);
    }
  });

  it("builds and samples a 4096-point natural curve", () => {
    const points = Array.from({ length: 4096 }, (_, index) => ({
      x: index,
      y: Math.sin(index / 100),
    }));
    const curve = buildOk({ kind: "fitSpline", points, closed: false });
    expect(curve.points).toHaveLength(4096);
    expect(curve.knots[0]).toBe(0);
    expect(curve.knots[4095]).toBe(1);
    const sampled = sampleFitSplineA1(curve, 1);
    expect(sampled.ok).toBe(true);
    if (sampled.ok) {
      expect(sampled.value.points).toHaveLength(4096);
      expect(sampled.value.points[0]).toEqual(points[0]);
      expect(sampled.value.points[4095]).toEqual(points[4095]);
    }
  });
});

describe("fitSpline A1 span selection (spanIndex regression)", () => {
  /**
   * Independent evaluation of one EXPLICIT span's cubic. The previous
   * `spanIndex` scaled `u` by `knots.length - 2` (off by one) and picked span 0
   * for u=0.4/0.7 on an N=4 curve; this helper pins the correct span 1 values.
   */
  function localSegmentPoint(curve: FitSplineA1Curve, span: number, u: number): SketchPoint2 {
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

  function localSegmentDerivative(curve: FitSplineA1Curve, span: number, u: number): SketchPoint2 {
    const h = curve.knots[span + 1] - curve.knots[span];
    const t = u - curve.knots[span];
    const a = h - t;
    const p0 = curve.points[span];
    const p1 = curve.points[span + 1];
    const m0 = curve.secondDerivatives[span];
    const m1 = curve.secondDerivatives[span + 1];
    const baseX = (p1.x - p0.x) / h - (h * (m1.x - m0.x)) / 6;
    const baseY = (p1.y - p0.y) / h - (h * (m1.y - m0.y)) / 6;
    return {
      x: (-m0.x * (a * a)) / (2 * h) + (m1.x * (t * t)) / (2 * h) + baseX,
      y: (-m0.y * (a * a)) / (2 * h) + (m1.y * (t * t)) / (2 * h) + baseY,
    };
  }

  const fourPointGeometry: FitSplineEntityGeometry = {
    kind: "fitSpline",
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 2, y: 1 },
      { x: 3, y: 0 },
    ],
    closed: false,
  };

  it("evaluates and differentiates the correct middle span for N=4 at u=0.4/0.7", () => {
    const curve = buildOk(fourPointGeometry);
    expect(curve.knots).toEqual([0, 1 / 3, 2 / 3, 1]);
    for (const u of [0.4, 0.7]) {
      // u=0.4 is inside span 1 ([1/3, 2/3]); u=0.7 is inside span 2.
      const correctSpan = u < curve.knots[2] ? 1 : 2;
      expectPointClose(
        evaluateFitSplineA1(curve, u),
        localSegmentPoint(curve, correctSpan, u),
        12,
      );
      expectPointClose(
        evaluateFitSplineA1Derivative(curve, u),
        localSegmentDerivative(curve, correctSpan, u),
        12,
      );
      // Guard: the old `u * (knots.length - 2)` formula picks a different span
      // and differs materially, so this test fails if the bug regresses.
      const oldSpan = Math.max(
        0,
        Math.min(curve.knots.length - 2, Math.floor(u * (curve.knots.length - 2))),
      );
      expect(oldSpan).not.toBe(correctSpan);
      const wrong = localSegmentPoint(curve, oldSpan, u);
      const right = localSegmentPoint(curve, correctSpan, u);
      expect(Math.abs(wrong.x - right.x) + Math.abs(wrong.y - right.y))
        .toBeGreaterThan(1e-6);
    }
  });

  it("samples the middle span at the correct local cubic (u=0.4)", () => {
    const curve = buildOk(fourPointGeometry);
    const sampled = sampleFitSplineA1(curve, 5);
    expect(sampled.ok).toBe(true);
    if (!sampled.ok) return;
    const index = sampled.value.uValues.findIndex(
      (value) => Math.abs(value - 0.4) <= 1e-12,
    );
    expect(index).toBeGreaterThanOrEqual(0);
    expectPointClose(
      sampled.value.points[index],
      localSegmentPoint(curve, 1, 0.4),
      12,
    );
  });

  it("keeps N=2, endpoint and interior-knot behavior unchanged", () => {
    const segment: FitSplineEntityGeometry = {
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 4, y: 3 }],
      closed: false,
    };
    const line = buildOk(segment);
    expect(evaluateFitSplineA1(line, 0)).toEqual({ x: 0, y: 0 });
    expect(evaluateFitSplineA1(line, 1)).toEqual({ x: 4, y: 3 });
    expectPointClose(evaluateFitSplineA1(line, 0.5), { x: 2, y: 1.5 }, 12);
    expectPointClose(evaluateFitSplineA1Derivative(line, 0.5), { x: 4, y: 3 }, 12);

    const curve = buildOk(fourPointGeometry);
    for (let index = 0; index < curve.knots.length; index++) {
      expectPointClose(
        evaluateFitSplineA1(curve, curve.knots[index]),
        curve.points[index],
        12,
      );
    }
    // C1 continuity at the interior knot: span 0's right derivative equals
    // span 1's left derivative (for a C2 cubic spline they are identical).
    const knot = curve.knots[1];
    expectPointClose(
      localSegmentDerivative(curve, 0, knot),
      localSegmentDerivative(curve, 1, knot),
      12,
    );
  });
});

describe("fitSpline A1 fail-closed rules", () => {
  it("rejects non-fitSpline geometry with a stable reason", () => {
    const raw = {
      kind: "line",
      start: { x: 0, y: 0 },
      end: { x: 1, y: 0 },
    } as unknown as FitSplineEntityGeometry;
    expect(failureReason(raw)).toBe("notFitSpline");
  });

  it("allows non-adjacent duplicate points (open self-intersecting spline)", () => {
    const curve = buildOk({
      kind: "fitSpline",
      points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 0 }],
      closed: false,
    });
    expect(curve.points).toHaveLength(3);
    expectPointClose(curve.startTangent, { x: 3, y: 3 });
    expectPointClose(curve.endTangent, { x: -3, y: -3 });
    // The curve passes through the repeated point at both u=0 and u=1.
    expect(evaluateFitSplineA1(curve, 0)).toEqual({ x: 0, y: 0 });
    expect(evaluateFitSplineA1(curve, 1)).toEqual({ x: 0, y: 0 });
  });

  it("rejects every documented failure reason with one invalid-value diagnostic", () => {
    const cases: readonly [FitSplineEntityGeometry, string][] = [
      [
        { kind: "fitSpline", points: [{ x: 0, y: 0 }], closed: false },
        "tooFewPoints",
      ],
      [
        { kind: "fitSpline", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], closed: true },
        "closedUnsupported",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: Number.NaN, y: 0 }],
          closed: false,
        },
        "nonFinitePoint",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
          closed: false,
          startDerivative: { x: 1, y: 0 },
        },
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
        "zeroEndpointDerivative",
      ],
      [
        {
          kind: "fitSpline",
          points: [{ x: 0, y: 0 }, { x: 0, y: 0 }],
          closed: false,
        },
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
        "nonFiniteDerivative",
      ],
    ];
    for (const [geometry, reason] of cases) {
      expect(failureReason(geometry), reason).toBe(reason);
    }
  });
});

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-C13 conic sampler unit tests. Pure deterministic math only: no solver,
 * kernel, Region/profile extraction, RPC or live-stack claim.
 */

import { describe, expect, it } from "vitest";
import {
  classifyConicRho,
  CONIC_DEFAULT_RHO,
  CONIC_SAMPLE_SEGMENTS,
  isValidConicRho,
  sampleConic,
} from "./conic.js";

const symmetricConic = {
  start: { x: 0, y: 0 },
  control: { x: 1, y: 1 },
  end: { x: 2, y: 0 },
} as const;

describe("conic rho", () => {
  it("accepts only finite values strictly between 0 and 1", () => {
    for (const rho of [0.3, 0.5, 0.7]) {
      expect(isValidConicRho(rho)).toBe(true);
    }
    for (const rho of [
      0,
      1,
      -0.1,
      1.1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      "0.5",
      undefined,
      null,
    ]) {
      expect(isValidConicRho(rho), String(rho)).toBe(false);
    }
  });

  it("classifies rho for display/diagnostics without changing identity", () => {
    expect(classifyConicRho(0.3)).toBe("ellipse");
    expect(classifyConicRho(CONIC_DEFAULT_RHO)).toBe("parabola");
    expect(classifyConicRho(0.7)).toBe("hyperbola");
    expect(classifyConicRho(0)).toBeUndefined();
    expect(classifyConicRho(1)).toBeUndefined();
    expect(classifyConicRho(Number.NaN)).toBeUndefined();
  });
});

describe("sampleConic", () => {
  it("hits exact endpoints and the known rho=0.5 parabola midpoint", () => {
    const result = sampleConic(symmetricConic);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rho).toBe(CONIC_DEFAULT_RHO);
    expect(result.value.rhoClass).toBe("parabola");
    expect(result.value.points).toHaveLength(CONIC_SAMPLE_SEGMENTS + 1);
    expect(result.value.points[0]).toEqual({ x: 0, y: 0 });
    expect(result.value.points[result.value.points.length - 1]).toEqual({ x: 2, y: 0 });
    expect(result.value.points[CONIC_SAMPLE_SEGMENTS / 2]).toEqual({ x: 1, y: 0.5 });
    expect(result.value.degenerate).toBe(false);
  });

  it("defaults rho to 0.5 instead of clamping or rewriting input", () => {
    const withoutRho = sampleConic(symmetricConic);
    const explicit = sampleConic({ ...symmetricConic, rho: 0.5 });
    expect(withoutRho.ok).toBe(true);
    expect(explicit.ok).toBe(true);
    if (!withoutRho.ok || !explicit.ok) return;
    expect(withoutRho.value.points).toEqual(explicit.value.points);

    expect(sampleConic({ ...symmetricConic, rho: 0 }).ok).toBe(false);
    expect(sampleConic({ ...symmetricConic, rho: 1 }).ok).toBe(false);
    expect(sampleConic({ ...symmetricConic, rho: 2.9 }).ok).toBe(false);
  });

  it("is symmetric and deterministic for symmetric control polygons", () => {
    const first = sampleConic(symmetricConic);
    const second = sampleConic(symmetricConic);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(JSON.stringify(second.value)).toBe(JSON.stringify(first.value));

    const points = first.value.points;
    for (let index = 0; index <= CONIC_SAMPLE_SEGMENTS; index++) {
      const mirrored = points[CONIC_SAMPLE_SEGMENTS - index];
      expect(points[index].x + mirrored.x).toBeCloseTo(2, 12);
      expect(points[index].y).toBeCloseTo(mirrored.y, 12);
    }
  });

  it("fails closed on non-finite points, invalid rho and start=end", () => {
    const cases = [
      { ...symmetricConic, start: { x: Number.NaN, y: 0 } },
      { ...symmetricConic, control: { x: 1, y: Number.POSITIVE_INFINITY } },
      { ...symmetricConic, end: { x: undefined as unknown as number, y: 0 } },
      { ...symmetricConic, rho: Number.NaN },
      { ...symmetricConic, rho: Number.POSITIVE_INFINITY },
      { ...symmetricConic, rho: 0 },
      { ...symmetricConic, rho: 1 },
      { start: { x: 1, y: 1 }, control: { x: 2, y: 2 }, end: { x: 1, y: 1 } },
      { start: { x: 0, y: 0 }, control: null as unknown as { x: number; y: number }, end: { x: 1, y: 0 } },
    ];
    for (const input of cases) {
      const result = sampleConic(input);
      expect(result.ok, JSON.stringify(input)).toBe(false);
      if (result.ok) continue;
      expect(result.diagnostics[0]?.code).toBe("sketch/invalid-value");
    }
  });

  it("fails closed when finite inputs overflow the sampled output", () => {
    const overflow = sampleConic({
      start: { x: 0, y: 0 },
      control: { x: Number.MAX_VALUE, y: 0 },
      end: { x: 1, y: 0 },
      rho: 0.999999,
    });
    expect(overflow.ok).toBe(false);
    if (overflow.ok) return;
    expect(overflow.diagnostics[0]?.code).toBe("sketch/invalid-value");
  });

  it("flags collinear/control-coincident inputs as degenerate without failing", () => {
    const collinear = sampleConic({
      start: { x: 0, y: 0 },
      control: { x: 5, y: 0 },
      end: { x: 10, y: 0 },
    });
    expect(collinear.ok).toBe(true);
    if (collinear.ok) {
      expect(collinear.value.degenerate).toBe(true);
      expect(collinear.value.degenerateReason).toBe("collinear");
    }

    const controlAtStart = sampleConic({
      start: { x: 0, y: 0 },
      control: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
    });
    expect(controlAtStart.ok).toBe(true);
    if (controlAtStart.ok) {
      expect(controlAtStart.value.degenerateReason).toBe("controlCoincidentWithStart");
    }

    const controlAtEnd = sampleConic({
      start: { x: 0, y: 0 },
      control: { x: 10, y: 0 },
      end: { x: 10, y: 0 },
    });
    expect(controlAtEnd.ok).toBe(true);
    if (controlAtEnd.ok) {
      expect(controlAtEnd.value.degenerateReason).toBe("controlCoincidentWithEnd");
    }
  });

  it("uses the rational weight for non-parabolic rho values", () => {
    // w = rho/(1-rho) = 1/3 at rho=0.25; t=0.5 midpoint is still (1, 0.5)
    // because the control polygon is symmetric, so check a quarter parameter.
    const result = sampleConic({ ...symmetricConic, rho: 0.25 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const quarter = result.value.points[CONIC_SAMPLE_SEGMENTS / 4];
    // Closed-form reference for t=0.25, rho=0.25 (w=1/3).
    const t = 0.25;
    const oneMinusT = 1 - t;
    const b0 = oneMinusT * oneMinusT;
    const b1 = 2 * t * oneMinusT * (1 / 3);
    const b2 = t * t;
    const denominator = b0 + b1 + b2;
    expect(quarter.x).toBeCloseTo((b0 * 0 + b1 * 1 + b2 * 2) / denominator, 12);
    expect(quarter.y).toBeCloseTo((b0 * 0 + b1 * 1 + b2 * 0) / denominator, 12);
  });
});

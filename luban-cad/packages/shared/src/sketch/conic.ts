/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-C13 conic sampler (rational quadratic Bézier), shared pure helper.
 *
 * Scope: deterministic evaluation/classification/rho validation only. This
 * module does not solve, allocate persistent IDs, build profiles/Regions,
 * persist anything or call a kernel/RPC. The conic entity schema and its
 * validators live in `modeling/sketch-ir.ts`; the B1 conic gate remains
 * `pending` and no product capability is enabled by this module.
 *
 * Fixed form (ADR-P1A-CONIC-SLOT-SCHEMA C-02/C-05):
 *
 *   w = rho / (1 - rho)
 *   P(t) = ((1-t)^2 P0 + 2 t (1-t) w P1 + t^2 P2)
 *          / ((1-t)^2 + 2 t (1-t) w + t^2)
 *
 * Hard rules:
 * - `rho` is finite with 0 < rho < 1; the UI default is 0.5, never a silently
 *   applied schema value and never clamped/replaced.
 * - Classification (rho<0.5 ellipse, =0.5 parabola, >0.5 hyperbola) is for
 *   display/diagnostics only; it does not change entity identity.
 * - Non-finite points, invalid rho and start=end fail closed
 *   (`sketch/invalid-value`).
 * - Collinear or control-coincident inputs are still evaluated but flagged
 *   `degenerate`; callers must not silently build a Region from them.
 */

import type {
  SketchContractResult,
  SketchDiagnostic,
  SketchPoint2,
} from "../modeling/sketch-ir.js";

/** UI/creation default; not applied implicitly to persisted geometry. */
export const CONIC_DEFAULT_RHO = 0.5;

/** Fixed uniform parameter subdivisions; t = i / segments for i = 0..segments. */
export const CONIC_SAMPLE_SEGMENTS = 64;

export type ConicRhoClass = "ellipse" | "parabola" | "hyperbola";

export type ConicDegenerateReason =
  | "controlCoincidentWithStart"
  | "controlCoincidentWithEnd"
  | "collinear";

export interface ConicSampleInput {
  readonly start: SketchPoint2;
  readonly control: SketchPoint2;
  readonly end: SketchPoint2;
  /** Rational parameter, finite 0<rho<1. Defaults to 0.5 when omitted. */
  readonly rho?: number;
}

export interface ConicSample {
  readonly rho: number;
  readonly rhoClass: ConicRhoClass;
  /** Deterministic samples from t=0 to t=1 inclusive (65 points). */
  readonly points: readonly SketchPoint2[];
  /** True when the control polygon collapses to a line/point. */
  readonly degenerate: boolean;
  readonly degenerateReason?: ConicDegenerateReason;
}

/** True only for a finite number strictly inside (0, 1). */
export function isValidConicRho(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value < 1;
}

/** Display/diagnostic classification; undefined for an invalid rho. */
export function classifyConicRho(rho: number): ConicRhoClass | undefined {
  if (!isValidConicRho(rho)) return undefined;
  if (rho < CONIC_DEFAULT_RHO) return "ellipse";
  if (rho === CONIC_DEFAULT_RHO) return "parabola";
  return "hyperbola";
}

function isFinitePoint2(value: unknown): value is SketchPoint2 {
  if (typeof value !== "object" || value === null) return false;
  const point = value as { readonly x?: unknown; readonly y?: unknown };
  return (
    typeof point.x === "number" &&
    Number.isFinite(point.x) &&
    typeof point.y === "number" &&
    Number.isFinite(point.y)
  );
}

function samePoint(left: SketchPoint2, right: SketchPoint2): boolean {
  return left.x === right.x && left.y === right.y;
}

function cross(left: SketchPoint2, control: SketchPoint2, right: SketchPoint2): number {
  return (control.x - left.x) * (right.y - left.y) - (control.y - left.y) * (right.x - left.x);
}

function invalidValue(message: string, path: string, details?: Readonly<Record<string, unknown>>): SketchDiagnostic {
  return {
    code: "sketch/invalid-value",
    message,
    path,
    ...(details === undefined ? {} : { details }),
  };
}

/**
 * Sample the rational quadratic Bézier at fixed uniform parameters. Pure and
 * deterministic: identical input produces byte-identical points.
 */
export function sampleConic(input: ConicSampleInput): SketchContractResult<ConicSample> {
  const diagnostics: SketchDiagnostic[] = [];
  if (typeof input !== "object" || input === null) {
    return {
      ok: false,
      diagnostics: [invalidValue("conic sampling requires start/control/end points", "conic")],
    };
  }
  const { start, control, end } = input;
  const startOk = isFinitePoint2(start);
  if (!startOk) {
    diagnostics.push(invalidValue("conic start must be a finite point", "start"));
  }
  const controlOk = isFinitePoint2(control);
  if (!controlOk) {
    diagnostics.push(invalidValue("conic control must be a finite point", "control"));
  }
  const endOk = isFinitePoint2(end);
  if (!endOk) {
    diagnostics.push(invalidValue("conic end must be a finite point", "end"));
  }
  const rho = input.rho === undefined ? CONIC_DEFAULT_RHO : input.rho;
  if (!isValidConicRho(rho)) {
    diagnostics.push(
      invalidValue("conic rho must be a finite number with 0 < rho < 1", "rho", {
        reason: "invalidRho",
      }),
    );
  }
  if (startOk && endOk && samePoint(start, end)) {
    diagnostics.push(
      invalidValue("conic start and end must be distinct points", "end", {
        reason: "startEqualsEnd",
      }),
    );
  }
  if (diagnostics.length > 0) return { ok: false, diagnostics };

  const weight = rho / (1 - rho);
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= CONIC_SAMPLE_SEGMENTS; index++) {
    const t = index / CONIC_SAMPLE_SEGMENTS;
    const oneMinusT = 1 - t;
    const b0 = oneMinusT * oneMinusT;
    const b1 = 2 * t * oneMinusT * weight;
    const b2 = t * t;
    const denominator = b0 + b1 + b2;
    points.push({
      x: (b0 * start.x + b1 * control.x + b2 * end.x) / denominator,
      y: (b0 * start.y + b1 * control.y + b2 * end.y) / denominator,
    });
  }
  // Keep the exact authored endpoints (floating-point division above is exact
  // at t=0/t=1, but this makes the contract explicit).
  points[0] = { x: start.x, y: start.y };
  points[points.length - 1] = { x: end.x, y: end.y };

  // Finite inputs can still overflow when the rational weight is near 1 and the
  // control point is huge. Never emit NaN/Infinity into display/profile/output.
  const nonFinitePoint = points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y));
  if (nonFinitePoint) {
    return {
      ok: false,
      diagnostics: [
        invalidValue("conic sampling produced a non-finite point", "conic", {
          reason: "nonFiniteSample",
        }),
      ],
    };
  }

  let degenerateReason: ConicDegenerateReason | undefined;
  if (samePoint(control, start)) {
    degenerateReason = "controlCoincidentWithStart";
  } else if (samePoint(control, end)) {
    degenerateReason = "controlCoincidentWithEnd";
  } else if (cross(start, control, end) === 0) {
    degenerateReason = "collinear";
  }

  const rhoClass = classifyConicRho(rho);
  if (rhoClass === undefined) {
    // Unreachable after validation; fail closed instead of inventing a class.
    return {
      ok: false,
      diagnostics: [invalidValue("conic rho is not classifiable", "rho")],
    };
  }
  return {
    ok: true,
    value: {
      rho,
      rhoClass,
      points,
      degenerate: degenerateReason !== undefined,
      ...(degenerateReason === undefined ? {} : { degenerateReason }),
    },
    diagnostics,
  };
}

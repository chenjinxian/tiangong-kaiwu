/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Phase A v2 dimension expression evaluation: pure shared tests. No solver,
 * RPC, backend or live-stack claim.
 */
import { describe, expect, it } from "vitest";
import {
  evaluateSketchDimensionExpression,
  evaluateSketchDimensionExpressionVariables,
  sameSketchDimensionQuantity,
  type SketchDimensionExpressionVariable,
} from "./sketch-dimension-expression.js";
import type { PersistedExpression } from "./params.js";

function expression(
  text: string,
  overrides: Partial<PersistedExpression> = {},
): PersistedExpression {
  return {
    text,
    parserVersion: 1,
    expectedDimension: { length: 1 },
    defaultUnit: "mm",
    ...overrides,
  };
}

function lengthExpression(text: string): PersistedExpression {
  return expression(text);
}

function angleExpression(text: string): PersistedExpression {
  return expression(text, { expectedDimension: { angle: 1 }, defaultUnit: "deg" });
}

function ratioExpression(text: string): PersistedExpression {
  return expression(text, { expectedDimension: {}, defaultUnit: "unitless" });
}

const lengthVariable = (name: string, value: string, type: "length" | "number" = "length"):
SketchDimensionExpressionVariable => ({ name, expression: value, type });

describe("evaluateSketchDimensionExpression", () => {
  it("evaluates a variable-driven length expression into a canonical mm snapshot", () => {
    const result = evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("#len"),
      variables: [lengthVariable("len", "10")],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.nominal).toEqual({ value: 10, unit: "mm", dimension: { length: 1 } });
    expect(result.dependsOn).toEqual(["len"]);
  });

  it("rejects unknown variables, cycles and duplicate names without a value", () => {
    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("#missing"),
      variables: [],
    })).toMatchObject({ ok: false, code: "expression/unknownVariable" });

    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("#a"),
      variables: [lengthVariable("a", "#b"), lengthVariable("b", "#a")],
    })).toMatchObject({ ok: false, code: "expression/cycle" });

    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("#a"),
      variables: [lengthVariable("a", "1"), lengthVariable("a", "2")],
    })).toMatchObject({ ok: false, code: "expression/duplicateName" });
  });

  it("keeps the v1 length/depth and finite limits", () => {
    const tooLong = evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("1".repeat(1025)),
    });
    expect(tooLong).toMatchObject({ ok: false, code: "expression/lengthLimit" });

    const divideByZero = evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("10/0"),
    });
    expect(divideByZero).toMatchObject({ ok: false, code: "expression/divisionByZero" });

    const nonFinite = evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("9".repeat(400)),
    });
    expect(nonFinite).toMatchObject({ ok: false, code: "expression/nonFinite" });
  });

  it("applies the variable type gate per dimension kind (must not shadow unknown)", () => {
    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("#ang"),
      variables: [lengthVariable("ang", "30", "angle")],
    })).toMatchObject({
      ok: false,
      code: "expression/variableTypeMismatch",
      variable: "ang",
      actualType: "angle",
    });

    expect(evaluateSketchDimensionExpression({
      subfamily: "angle",
      expression: angleExpression("#n"),
      variables: [lengthVariable("n", "30", "number")],
    }).ok).toBe(true);

    const anyFailure = evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("#legacy"),
      variables: [{ name: "legacy", expression: "1", type: "any" }],
    });
    expect(anyFailure).toMatchObject({
      ok: false,
      code: "expression/variableTypeMismatch",
      actualType: "any",
    });

    // Undefined names are still unknownVariable, never a type error.
    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("#nope"),
      variables: [],
    })).toMatchObject({ ok: false, code: "expression/unknownVariable" });
  });

  it("converts angle degrees to radians and enforces 0<rad<pi", () => {
    const thirty = evaluateSketchDimensionExpression({
      subfamily: "angle",
      expression: angleExpression("30"),
      variables: [],
    });
    expect(thirty.ok).toBe(true);
    if (!thirty.ok) return;
    expect(thirty.nominal.unit).toBe("rad");
    expect(thirty.nominal.dimension).toEqual({ angle: 1 });
    expect(thirty.nominal.value).toBeCloseTo(Math.PI / 6, 15);

    for (const invalid of ["0", "180", "-30"]) {
      expect(evaluateSketchDimensionExpression({
        subfamily: "angle",
        expression: angleExpression(invalid),
      }), invalid).toMatchObject({ ok: false, code: "expression/valueOutOfRange" });
    }
  });

  it("enforces the length and ratio domains strictly", () => {
    for (const invalid of ["0", "-10"]) {
      expect(evaluateSketchDimensionExpression({
        subfamily: "horizontal",
        expression: lengthExpression(invalid),
      }), invalid).toMatchObject({ ok: false, code: "expression/valueOutOfRange" });
    }
    for (const invalid of ["0", "1", "1.5", "-0.1"]) {
      expect(evaluateSketchDimensionExpression({
        subfamily: "conicRho",
        expression: ratioExpression(invalid),
      }), invalid).toMatchObject({ ok: false, code: "expression/valueOutOfRange" });
    }
    const valid = evaluateSketchDimensionExpression({
      subfamily: "conicRho",
      expression: ratioExpression("0.25"),
    });
    expect(valid.ok).toBe(true);
    if (valid.ok)
      expect(valid.nominal).toEqual({ value: 0.25, unit: "unitless", dimension: {} });
  });

  it("fails closed on sourceHash mismatch and metadata mismatch", () => {
    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: { ...lengthExpression("10"), sourceHash: `sha256:${"0".repeat(64)}` },
    })).toMatchObject({ ok: false, code: "expression/sourceHashMismatch" });

    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: { text: "10", parserVersion: 1, defaultUnit: "mm" },
    })).toMatchObject({ ok: false, code: "expression/invalidMetadata" });

    expect(evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: expression("10", { expectedDimension: { angle: 1 }, defaultUnit: "deg" }),
    })).toMatchObject({ ok: false, code: "expression/dimensionMismatch" });
  });

  it("is deterministic for the same inputs and does not execute text as code", () => {
    const input = {
      subfamily: "horizontal" as const,
      expression: lengthExpression("#len*2+1"),
      variables: [lengthVariable("len", "10")],
    };
    const first = evaluateSketchDimensionExpression(input);
    const second = evaluateSketchDimensionExpression(input);
    expect(first).toEqual(second);
    if (!first.ok) return;
    expect(first.nominal.value).toBe(21);

    const malicious = evaluateSketchDimensionExpression({
      subfamily: "horizontal",
      expression: lengthExpression("process.exit(1)"),
      variables: [],
    });
    expect(malicious.ok).toBe(false);
    if (!malicious.ok)
      expect(malicious.code).toBe("expression/syntax");
  });

  it("prepares the numeric table once and never includes legacy any values", () => {
    const prepared = evaluateSketchDimensionExpressionVariables([
      lengthVariable("len", "10"),
      { name: "legacy", expression: "1", type: "any" },
    ]);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.table.values.get("len")).toBe(10);
    expect(prepared.table.values.has("legacy")).toBe(false);
    expect(prepared.table.anyNames.has("legacy")).toBe(true);
  });
});

describe("sameSketchDimensionQuantity", () => {
  it("compares canonical unit/dimension/value exactly", () => {
    expect(sameSketchDimensionQuantity(
      { value: 10, unit: "mm", dimension: { length: 1 } },
      { value: 10, unit: "mm", dimension: { length: 1 } },
    )).toBe(true);
    expect(sameSketchDimensionQuantity(
      { value: 10, unit: "mm", dimension: { length: 1 } },
      { value: 10, unit: "cm", dimension: { length: 1 } },
    )).toBe(false);
    expect(sameSketchDimensionQuantity(
      { value: 10, unit: "mm", dimension: { length: 1 } },
      { value: 11, unit: "mm", dimension: { length: 1 } },
    )).toBe(false);
  });
});

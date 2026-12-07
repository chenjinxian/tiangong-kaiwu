/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Tests for the additive v2 unit-aware expression evaluator (ADR-MAP-04).
 *
 * Coverage:
 * - unit addition/conversion and mixed-dimension rejection;
 * - first-power-only products/quotients/powers (`3mm*3mm`, `1/3mm`, `^2`);
 * - degree-based trigonometry, hyperbolic functions, function library/domain;
 * - `%`, precedence, right-associative `^`, unary, parentheses;
 * - variables: deterministic dependency closure, cycles, unknown refs,
 *   lazily ignored unused variables;
 * - unit suffix parsing and invalid unit fail-closed;
 * - v1/v2 reader separation (v1 texts are never reinterpreted as v2);
 * - persisted metadata (`parserVersion`/`sourceHash`/expectedDimension/
 *   defaultUnit) and canonical digest stability;
 * - structured errors with no zero fallback.
 */
import { describe, expect, it } from "vitest";
import {
  createExpressionV2,
  dimensionEquals,
  evaluateExpressionV2,
  expressionDigestOf,
  getV2UnitInfo,
  isSupportedDimension,
  makeV2Quantity,
  normalizeV2Dimension,
  parseExpressionV2,
  sourceHashOf,
  V1_PARSER_VERSION,
  V2_PARSER_VERSION,
  type V2EvalFailure,
  type V2EvalResult,
  type V2ExpressionInput,
  type V2Quantity,
  type V2VariableBinding,
} from "./expression-v2.js";

function okQuantity(result: V2EvalResult): V2Quantity {
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return (result as { ok: true; value: V2Quantity }).value;
}

function failure(result: V2EvalResult): V2EvalFailure {
  expect(result.ok, JSON.stringify(result)).toBe(false);
  return result as V2EvalFailure;
}

function failureCode(result: V2EvalResult): string {
  return failure(result).error.code;
}

function expectNoValue(result: V2EvalResult): void {
  expect("value" in result).toBe(false);
}

function evaluate(
  text: string,
  options?: Parameters<typeof evaluateExpressionV2>[1],
): V2EvalResult {
  return evaluateExpressionV2(text, options);
}

// =============================================================================
// Units, dimensions and conversions
// =============================================================================

describe("v2 units: addition and conversion", () => {
  it("3mm + 2mm = 5mm (length, first power)", () => {
    const quantity = okQuantity(evaluate("3mm + 2mm"));
    expect(quantity.value).toBe(5);
    expect(quantity.unit).toBe("mm");
    expect(quantity.dimension).toEqual({ length: 1 });
  });

  it("3mm + 0.2cm converts the right operand before adding", () => {
    const quantity = okQuantity(evaluate("3mm+0.2cm"));
    expect(quantity.value).toBeCloseTo(5, 12);
    expect(quantity.unit).toBe("mm");
    expect(quantity.dimension).toEqual({ length: 1 });
  });

  it("3cm + 2mm keeps the left unit", () => {
    const quantity = okQuantity(evaluate("3cm+2mm"));
    expect(quantity.value).toBeCloseTo(3.2, 12);
    expect(quantity.unit).toBe("cm");
  });

  it("1in + 1ft converts feet to inches", () => {
    const quantity = okQuantity(evaluate("1in+1ft"));
    expect(quantity.value).toBeCloseTo(13, 12);
    expect(quantity.unit).toBe("in");
  });

  it("30deg + 0.5rad converts radians to degrees", () => {
    const quantity = okQuantity(evaluate("30deg+0.5rad"));
    expect(quantity.value).toBeCloseTo(58.64788975654116, 12);
    expect(quantity.unit).toBe("deg");
    expect(quantity.dimension).toEqual({ angle: 1 });
  });

  it("3mm + 2deg fails closed with dimensionMismatch and no value", () => {
    const result = evaluate("3mm+2deg");
    expect(failureCode(result)).toBe("dimensionMismatch");
    const parsed = failure(result);
    expect(parsed.error.detail).toMatchObject({ kind: "dimensionMismatch" });
    expect(parsed.validity).toBe("invalid");
    expectNoValue(result);
  });

  it("3mm + 2 also fails: bare literals stay dimensionless inside the expression", () => {
    expect(failureCode(evaluate("3mm+2"))).toBe("dimensionMismatch");
  });

  it("subtraction requires the same dimension", () => {
    expect(okQuantity(evaluate("5mm-2mm")).value).toBe(3);
    expect(failureCode(evaluate("5mm-2deg"))).toBe("dimensionMismatch");
  });
});

describe("v2 units: products, quotients and powers", () => {
  it("3mm * 3 stays first-order length", () => {
    const quantity = okQuantity(evaluate("3mm*3"));
    expect(quantity.value).toBe(9);
    expect(quantity.unit).toBe("mm");
    expect(quantity.dimension).toEqual({ length: 1 });
  });

  it("3 * 3mm also stays first-order length", () => {
    const quantity = okQuantity(evaluate("3*3mm"));
    expect(quantity.value).toBe(9);
    expect(quantity.unit).toBe("mm");
  });

  it("3mm * 3mm produces a second-order unit and is rejected", () => {
    const result = evaluate("3mm*3mm");
    expect(failureCode(result)).toBe("higherOrderUnit");
    expect(failure(result).error.detail).toMatchObject({ kind: "higherOrderUnit" });
    expectNoValue(result);
  });

  it("1/3mm produces a negative unit power and is rejected", () => {
    expect(failureCode(evaluate("1/3mm"))).toBe("higherOrderUnit");
  });

  it("(3mm)^2 is rejected; ^0 and ^1 stay supported", () => {
    expect(failureCode(evaluate("(3mm)^2"))).toBe("higherOrderUnit");
    const one = okQuantity(evaluate("(3mm)^1"));
    expect(one.value).toBe(3);
    expect(one.unit).toBe("mm");
    const zero = okQuantity(evaluate("(3mm)^0"));
    expect(zero.value).toBe(1);
    expect(zero.unit).toBe("unitless");
    expect(zero.dimension).toEqual({});
  });

  it("differently dimensioned factors are rejected as higher order", () => {
    expect(failureCode(evaluate("2deg*3mm"))).toBe("higherOrderUnit");
  });

  it("3mm / 2mm is dimensionless with unit conversion", () => {
    const quantity = okQuantity(evaluate("3mm/2mm"));
    expect(quantity.value).toBe(1.5);
    expect(quantity.unit).toBe("unitless");
    expect(quantity.dimension).toEqual({});
  });

  it("3cm / 2mm converts before dividing", () => {
    expect(okQuantity(evaluate("3cm/2mm")).value).toBeCloseTo(15, 12);
  });

  it("3mm / 2 stays first-order length", () => {
    const quantity = okQuantity(evaluate("3mm/2"));
    expect(quantity.value).toBe(1.5);
    expect(quantity.unit).toBe("mm");
  });

  it("division by zero is divisionByZero, not a zero fallback", () => {
    const result = evaluate("3mm/0");
    expect(failureCode(result)).toBe("divisionByZero");
    expectNoValue(result);
    expect(failure(result).error.detail).toMatchObject({ kind: "divisionByZero" });
  });

  it("a dimensional exponent is rejected", () => {
    expect(failureCode(evaluate("2^(1mm)"))).toBe("dimensionMismatch");
  });
});

// =============================================================================
// Trigonometry, hyperbolic functions and the function library
// =============================================================================

describe("v2 trigonometry uses degrees", () => {
  it("sin(30) = 0.5", () => {
    const quantity = okQuantity(evaluate("sin(30)"));
    expect(quantity.value).toBeCloseTo(0.5, 12);
    expect(quantity.unit).toBe("unitless");
  });

  it("cos(60) = 0.5 and tan(45) = 1", () => {
    expect(okQuantity(evaluate("cos(60)")).value).toBeCloseTo(0.5, 12);
    expect(okQuantity(evaluate("tan(45)")).value).toBeCloseTo(1, 12);
  });

  it("sin(30deg) = 0.5 and sin(1rad) converts radians", () => {
    expect(okQuantity(evaluate("sin(30deg)")).value).toBeCloseTo(0.5, 12);
    expect(okQuantity(evaluate("sin(1rad)")).value).toBeCloseTo(0.8414709848078965, 12);
  });

  it("sin(90deg) = 1", () => {
    expect(okQuantity(evaluate("sin(90deg)")).value).toBeCloseTo(1, 12);
  });

  it("inverse trig returns degrees", () => {
    const quantity = okQuantity(evaluate("asin(0.5)"));
    expect(quantity.value).toBeCloseTo(30, 12);
    expect(quantity.unit).toBe("deg");
    expect(quantity.dimension).toEqual({ angle: 1 });
  });

  it("trig rejects length arguments", () => {
    expect(failureCode(evaluate("sin(3mm)"))).toBe("dimensionMismatch");
  });

  it("hyperbolic functions require dimensionless arguments and return dimensionless", () => {
    expect(okQuantity(evaluate("sinh(0)")).value).toBe(0);
    expect(okQuantity(evaluate("cosh(0)")).value).toBe(1);
    expect(okQuantity(evaluate("tanh(0)")).value).toBe(0);
    expect(failureCode(evaluate("sinh(3mm)"))).toBe("dimensionMismatch");
  });

  it("pi is a dimensionless constant", () => {
    expect(okQuantity(evaluate("pi")).value).toBeCloseTo(Math.PI, 12);
    expect(okQuantity(evaluate("sin(pi*30/pi)")).value).toBeCloseTo(0.5, 10);
  });
});

describe("v2 function library and domains", () => {
  it("ceil/floor/round", () => {
    expect(okQuantity(evaluate("ceil(2.1)")).value).toBe(3);
    expect(okQuantity(evaluate("floor(2.9)")).value).toBe(2);
    expect(okQuantity(evaluate("round(2.5)")).value).toBe(3);
    expect(okQuantity(evaluate("round(2.4)")).value).toBe(2);
  });

  it("exp/sqrt/log/log10 return dimensionless values", () => {
    expect(okQuantity(evaluate("exp(0)")).value).toBe(1);
    expect(okQuantity(evaluate("sqrt(9)")).value).toBe(3);
    expect(okQuantity(evaluate("log(exp(1))")).value).toBeCloseTo(1, 12);
    expect(okQuantity(evaluate("log10(1000)")).value).toBeCloseTo(3, 12);
  });

  it("abs/ceil/floor/round preserve the unit", () => {
    const absolute = okQuantity(evaluate("abs(-4mm)"));
    expect(absolute.value).toBe(4);
    expect(absolute.unit).toBe("mm");
    expect(okQuantity(evaluate("ceil(2.1mm)")).unit).toBe("mm");
    expect(okQuantity(evaluate("floor(2.9mm)")).unit).toBe("mm");
    expect(okQuantity(evaluate("round(2.5mm)")).unit).toBe("mm");
  });

  it("max/min compare converted values in the first argument's unit", () => {
    const maximum = okQuantity(evaluate("max(1mm, 2mm, 0.15cm)"));
    expect(maximum.value).toBe(2);
    expect(maximum.unit).toBe("mm");
    expect(okQuantity(evaluate("min(3,1,2)")).value).toBe(1);
    expect(failureCode(evaluate("max(1mm,2deg)"))).toBe("dimensionMismatch");
  });

  it("dimensionless-only functions reject dimensioned arguments", () => {
    expect(failureCode(evaluate("sqrt(4mm)"))).toBe("dimensionMismatch");
    expect(failureCode(evaluate("exp(1mm)"))).toBe("dimensionMismatch");
    expect(failureCode(evaluate("log(10mm)"))).toBe("dimensionMismatch");
  });

  it("domain violations are nonFinite (no NaN values can escape)", () => {
    expect(failureCode(evaluate("sqrt(-1)"))).toBe("nonFinite");
    expect(failureCode(evaluate("log(0)"))).toBe("nonFinite");
    expect(failureCode(evaluate("asin(2)"))).toBe("nonFinite");
    expect(failureCode(evaluate("sqrt(-1)"))).toBe("nonFinite");
  });

  it("unknown functions and wrong arity are syntax errors", () => {
    const unknown = evaluate("foo(1)");
    expect(failureCode(unknown)).toBe("syntax");
    expect(failure(unknown).error.detail).toMatchObject({ kind: "unknownFunction", function: "foo" });

    const arity = evaluate("sin(1,2)");
    expect(failureCode(arity)).toBe("syntax");
    expect(failure(arity).error.detail).toMatchObject({ kind: "functionArity", function: "sin" });

    expect(failureCode(evaluate("max()"))).toBe("syntax");
    expect(failureCode(evaluate("max(1)"))).toBe("syntax");
  });
});

// =============================================================================
// Modulo, precedence, associativity, unary and parentheses
// =============================================================================

describe("v2 modulo, precedence and associativity", () => {
  it("% shares multiplicative precedence and requires one dimension", () => {
    expect(okQuantity(evaluate("7%3")).value).toBe(1);
    const moduloLength = okQuantity(evaluate("7mm%3mm"));
    expect(moduloLength.value).toBe(1);
    expect(moduloLength.unit).toBe("mm");
    expect(failureCode(evaluate("3mm%2deg"))).toBe("dimensionMismatch");
  });

  it("modulo converts compatible units and rejects zero divisors", () => {
    expect(okQuantity(evaluate("10mm%0.3cm")).value).toBeCloseTo(1, 12);
    const result = evaluate("7%0");
    expect(failureCode(result)).toBe("divisionByZero");
    expectNoValue(result);
  });

  it("precedence: multiplier before additive, modulo like multiplication", () => {
    expect(okQuantity(evaluate("1+2*3")).value).toBe(7);
    expect(okQuantity(evaluate("(1+2)*3")).value).toBe(9);
    expect(okQuantity(evaluate("1+7%3*2")).value).toBe(3);
  });

  it("^ is right-associative; unary binds outside the power", () => {
    expect(okQuantity(evaluate("2^3^2")).value).toBe(512);
    expect(okQuantity(evaluate("2^(1+2)")).value).toBe(8);
    expect(okQuantity(evaluate("-2^2")).value).toBe(-4);
    expect(okQuantity(evaluate("(-2)^2")).value).toBe(4);
    expect(okQuantity(evaluate("2^-2")).value).toBe(0.25);
  });

  it("unary and parentheses preserve units", () => {
    expect(okQuantity(evaluate("-3mm")).value).toBe(-3);
    expect(okQuantity(evaluate("+3mm")).value).toBe(3);
    const nested = okQuantity(evaluate("(3mm+2mm)*2"));
    expect(nested.value).toBe(10);
    expect(nested.unit).toBe("mm");
    expect(okQuantity(evaluate("2*(3mm+2mm)")).value).toBe(10);
  });
});

// =============================================================================
// Variables: dependencies, cycles, unknown refs
// =============================================================================

describe("v2 variables", () => {
  it("resolves #references transitively with deterministic dependsOn", () => {
    const variables = new Map<string, V2VariableBinding>([
      ["a", "3mm"],
      ["b", "#a*2"],
    ]);
    const result = evaluate("#b+1mm", { variables });
    const quantity = okQuantity(result);
    expect(quantity.value).toBe(7);
    expect(quantity.unit).toBe("mm");
    expect(result.dependsOn).toEqual(["a", "b"]);
  });

  it("supports number and precomputed quantity bindings", () => {
    const numeric = new Map<string, V2VariableBinding>([["a", 3]]);
    expect(okQuantity(evaluate("#a*2", { variables: numeric })).value).toBe(6);

    const quantityMap = new Map<string, V2VariableBinding>([["a", makeV2Quantity(2, "cm")]]);
    const quantity = okQuantity(evaluate("#a+1mm", { variables: quantityMap }));
    expect(quantity.value).toBeCloseTo(2.1, 12);
    expect(quantity.unit).toBe("cm");
  });

  it("supports variable definitions with their own field boundary", () => {
    const variables = new Map<string, V2VariableBinding>([
      ["a", { text: "3+2", expectedDimension: { length: 1 }, defaultUnit: "mm" }],
    ]);
    const quantity = okQuantity(evaluate("#a+1mm", { variables }));
    expect(quantity.value).toBe(6);
    expect(quantity.unit).toBe("mm");
  });

  it("detects cycles with an explicit reference chain", () => {
    const variables = new Map<string, V2VariableBinding>([
      ["a", "#b"],
      ["b", "#a"],
    ]);
    const result = evaluate("#a", { variables });
    expect(failureCode(result)).toBe("cycle");
    expect(failure(result).error.detail).toMatchObject({ kind: "cycle", chain: ["a", "b", "a"] });
    expectNoValue(result);
  });

  it("detects self-cycles", () => {
    const variables = new Map<string, V2VariableBinding>([["a", "#a+1"]]);
    const result = evaluate("#a", { variables });
    expect(failureCode(result)).toBe("cycle");
    expect(failure(result).error.detail).toMatchObject({ kind: "cycle", chain: ["a", "a"] });
  });

  it("unknown variables fail closed with no value", () => {
    const result = evaluate("#missing");
    expect(failureCode(result)).toBe("unknownVariable");
    expect(failure(result).error.detail).toMatchObject({ kind: "unknownVariable", name: "missing" });
    expect(result.dependsOn).toContain("missing");
    expectNoValue(result);
  });

  it("nested unknown variables are attributed to the failing variable", () => {
    const variables = new Map<string, V2VariableBinding>([["a", "#missing"]]);
    const result = evaluate("#a", { variables });
    expect(failureCode(result)).toBe("unknownVariable");
    expect(failure(result).error.attributedVariable).toBe("a");
    expect(failure(result).error.referenceChain).toEqual(["a"]);
  });

  it("does not evaluate unused broken variables", () => {
    const variables = new Map<string, V2VariableBinding>([
      ["broken", "3zz"],
      ["a", "3mm"],
    ]);
    expect(okQuantity(evaluate("1+2", { variables })).value).toBe(3);
    expect(okQuantity(evaluate("#a*2", { variables })).value).toBe(6);
  });

  it("a non-finite bound number fails closed", () => {
    const variables = new Map<string, V2VariableBinding>([["a", Number.POSITIVE_INFINITY]]);
    expect(failureCode(evaluate("#a", { variables }))).toBe("nonFinite");
  });
});

// =============================================================================
// Unit suffixes
// =============================================================================

describe("v2 unit suffixes", () => {
  it("accepts attached and whitespace-separated suffixes", () => {
    expect(okQuantity(evaluate("3 mm + 2 mm")).unit).toBe("mm");
    expect(okQuantity(evaluate("3	mm")).value).toBe(3);
    expect(okQuantity(evaluate("2yd")).unit).toBe("yd");
    expect(okQuantity(evaluate("2um")).unit).toBe("um");
  });

  it("normalizes unit aliases to canonical symbols", () => {
    expect(okQuantity(evaluate("3degree")).unit).toBe("deg");
    expect(okQuantity(evaluate("3radian")).unit).toBe("rad");
  });

  it("unknown suffixes are invalidUnit, not a silent number", () => {
    const result = evaluate("3zz");
    expect(failureCode(result)).toBe("invalidUnit");
    expect(failure(result).error.detail).toMatchObject({ kind: "invalidUnit", unit: "zz" });
    expectNoValue(result);
    expect(failureCode(evaluate("3MM"))).toBe("invalidUnit");
  });

  it("exposes unit metadata and canonical quantities", () => {
    const degree = getV2UnitInfo("degree");
    expect(degree?.canonicalSymbol).toBe("deg");
    expect(degree?.dimension).toEqual({ angle: 1 });
    expect(getV2UnitInfo("zz")).toBeUndefined();

    const quantity = makeV2Quantity(3, "degree");
    expect(quantity).toEqual({ value: 3, unit: "deg", dimension: { angle: 1 } });
    expect(() => makeV2Quantity(3, "zz")).toThrow();
    expect(() => makeV2Quantity(Number.NaN, "mm")).toThrow();
  });
});

// =============================================================================
// v1 / v2 reader separation
// =============================================================================

describe("v1 / v2 parser modes", () => {
  it("v1 pure arithmetic still evaluates under parserVersion 1", () => {
    const result = evaluateExpressionV2({ text: "1+2*3", parserVersion: 1 });
    const quantity = okQuantity(result);
    expect(quantity.value).toBe(7);
    expect(quantity.unit).toBe("unitless");
    expect(result.parserVersion).toBe(V1_PARSER_VERSION);
  });

  it("v1 texts are not reinterpreted with v2 syntax", () => {
    expect(failureCode(evaluateExpressionV2({ text: "5 % 3", parserVersion: 1 }))).toBe("syntax");
    expect(failureCode(evaluateExpressionV2({ text: "2^3", parserVersion: 1 }))).toBe("syntax");
    expect(failureCode(evaluateExpressionV2({ text: "3mm", parserVersion: 1 }))).toBe("syntax");
    expect(failureCode(evaluateExpressionV2({ text: "sin(30)", parserVersion: 1 }))).toBe("syntax");
  });

  it("the same texts are valid v2 with parserVersion 2", () => {
    expect(okQuantity(evaluateExpressionV2({ text: "5 % 3", parserVersion: 2 })).value).toBe(2);
    expect(okQuantity(evaluateExpressionV2({ text: "2^3", parserVersion: 2 })).value).toBe(8);
    expect(okQuantity(evaluateExpressionV2({ text: "3mm", parserVersion: 2 })).unit).toBe("mm");
    expect(okQuantity(evaluateExpressionV2({ text: "sin(30)", parserVersion: 2 })).value).toBeCloseTo(0.5, 12);
  });

  it("mode selects the reader for plain string input", () => {
    expect(okQuantity(evaluate("1+2", { mode: 1 })).value).toBe(3);
    expect(failureCode(evaluate("5 % 3", { mode: 1 }))).toBe("syntax");
    expect(okQuantity(evaluate("5 % 3", { mode: 2 })).value).toBe(2);
  });

  it("an explicit mode must match the expression parserVersion", () => {
    expect(failureCode(evaluateExpressionV2({ text: "1+2", parserVersion: 2 }, { mode: 1 }))).toBe("syntax");
    expect(failureCode(evaluateExpressionV2({ text: "1+2", parserVersion: 1 }, { mode: 2 }))).toBe("syntax");
  });

  it("objects without parserVersion use the legacy v1 reader (CH-P2-03)", () => {
    const legacy = { text: "1+2*3" } as unknown as V2ExpressionInput;
    const result = evaluateExpressionV2(legacy);
    expect(okQuantity(result).value).toBe(7);
    expect(result.parserVersion).toBe(V1_PARSER_VERSION);

    // Legacy v1 semantics still apply: unit suffixes are syntax errors.
    const unitText = { text: "3mm" } as unknown as V2ExpressionInput;
    expect(failureCode(evaluateExpressionV2(unitText))).toBe("syntax");
  });

  it("parserVersion greater than 2 is unsupported", () => {
    const unsupported = { text: "1+2", parserVersion: 3 } as unknown as V2ExpressionInput;
    const result = evaluateExpressionV2(unsupported);
    expect(failureCode(result)).toBe("unsupportedType");
    expect(failure(result).error.detail).toMatchObject({
      kind: "unsupportedType",
      reason: "unsupportedParserVersion",
    });
  });

  it("v1 mode supports numeric variables and transitive dependencies", () => {
    const variables = new Map<string, V2VariableBinding>([
      ["a", "#b+1"],
      ["b", "2"],
    ]);
    const result = evaluateExpressionV2({ text: "#a*2", parserVersion: 1 }, { variables });
    expect(okQuantity(result).value).toBe(6);
    expect(result.dependsOn).toEqual(["a", "b"]);
  });

  it("v1 mode detects cycles and maps division by zero", () => {
    const cyclic = new Map<string, V2VariableBinding>([
      ["a", "#b"],
      ["b", "#a"],
    ]);
    const cycle = evaluateExpressionV2({ text: "#a", parserVersion: 1 }, { variables: cyclic });
    expect(failureCode(cycle)).toBe("cycle");

    const division = evaluateExpressionV2({ text: "1/0", parserVersion: 1 });
    expect(failureCode(division)).toBe("divisionByZero");
    expectNoValue(division);
  });

  it("v1 mode applies the field boundary but rejects dimensioned bindings", () => {
    const boundary = evaluateExpressionV2({
      text: "3+2",
      parserVersion: 1,
      expectedDimension: { length: 1 },
      defaultUnit: "mm",
    });
    const quantity = okQuantity(boundary);
    expect(quantity.value).toBe(5);
    expect(quantity.unit).toBe("mm");
    expect(quantity.dimension).toEqual({ length: 1 });

    const dimensioned = new Map<string, V2VariableBinding>([["a", makeV2Quantity(2, "mm")]]);
    const result = evaluateExpressionV2({ text: "#a", parserVersion: 1 }, { variables: dimensioned });
    expect(failureCode(result)).toBe("dimensionMismatch");

    // Fail closed even if a runtime caller omits the dimension field: the unit
    // alone already proves the binding is not a dimensionless v1 number.
    const unitOnly = new Map<string, V2VariableBinding>([
      ["a", { value: 2, unit: "mm" } as unknown as V2Quantity],
    ]);
    const unitOnlyResult = evaluateExpressionV2({ text: "#a", parserVersion: 1 }, { variables: unitOnly });
    expect(failureCode(unitOnlyResult)).toBe("dimensionMismatch");
  });

  it("v1 bindings inside v2 mode and v2 bindings inside v1 mode are rejected", () => {
    const v1Binding = new Map<string, V2VariableBinding>([["a", { text: "1+2", parserVersion: 1 }]]);
    expect(failureCode(evaluate("#a", { variables: v1Binding }))).toBe("unsupportedType");

    const v2Binding = new Map<string, V2VariableBinding>([["a", { text: "1+2", parserVersion: 2 }]]);
    expect(
      failureCode(evaluateExpressionV2({ text: "#a", parserVersion: 1 }, { variables: v2Binding })),
    ).toBe("unsupportedType");
  });
});

// =============================================================================
// Persistence metadata, source hash and canonical digest
// =============================================================================

describe("v2 persistence metadata and canonical digest", () => {
  it("sourceHashOf is a sha256:-prefixed SHA-256 digest (CH-P2-02)", () => {
    expect(sourceHashOf("")).toBe("sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sourceHashOf("abc")).toBe("sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sourceHashOf("abc")).toBe(sourceHashOf("abc"));
    expect(sourceHashOf("abc")).not.toBe(sourceHashOf("abd"));
  });

  it("createExpressionV2 creates an immutable, canonical envelope", () => {
    const expression = createExpressionV2("3+2", {
      expectedDimension: { length: 1, angle: 0 },
      defaultUnit: "millimetre",
    });
    expect(expression.parserVersion).toBe(V2_PARSER_VERSION);
    expect(expression.sourceHash).toBe(sourceHashOf("3+2"));
    expect(expression.expectedDimension).toEqual({ length: 1 });
    // Unknown aliases are preserved as written; known aliases canonicalize.
    expect(expression.defaultUnit).toBe("millimetre");
    expect(Object.isFrozen(expression)).toBe(true);

    const canonical = createExpressionV2("3degree", { defaultUnit: "degree" });
    expect(canonical.defaultUnit).toBe("deg");
  });

  it("canonical digest is stable across property order and unit aliases", () => {
    const first = expressionDigestOf({ text: "3+2", parserVersion: 2, defaultUnit: "degree" });
    const second = expressionDigestOf({ defaultUnit: "deg", parserVersion: 2, text: "3+2" });
    expect(first).toBe(second);
    expect(first.startsWith("sha256:")).toBe(true);
    expect(expressionDigestOf("3+2")).toBe(expressionDigestOf("3+2"));

    const created = createExpressionV2("3+2", { defaultUnit: "degree" });
    expect(expressionDigestOf(created)).toBe(first);

    // Missing parserVersion is the legacy v1 reader for digests too.
    const legacy = expressionDigestOf({ text: "1+2" });
    expect(legacy).toBe(expressionDigestOf({ text: "1+2", parserVersion: 1 }));
  });

  it("digest changes with text, parserVersion, unit and expected dimension", () => {
    const base = expressionDigestOf({ text: "3+2", parserVersion: 2 });
    expect(expressionDigestOf({ text: "3+3", parserVersion: 2 })).not.toBe(base);
    expect(expressionDigestOf({ text: "3+2", parserVersion: 1 })).not.toBe(base);
    expect(expressionDigestOf({ text: "3+2", parserVersion: 2, defaultUnit: "mm" })).not.toBe(base);
    expect(
      expressionDigestOf({ text: "3+2", parserVersion: 2, expectedDimension: { length: 1 } }),
    ).not.toBe(base);
  });

  it("evaluates full metadata and applies the field boundary", () => {
    const result = evaluateExpressionV2({
      text: "3+2",
      parserVersion: 2,
      expectedDimension: { length: 1 },
      defaultUnit: "mm",
    });
    const quantity = okQuantity(result);
    expect(quantity.value).toBe(5);
    expect(quantity.unit).toBe("mm");
    expect(quantity.dimension).toEqual({ length: 1 });
    expect(result.sourceHash).toBe(sourceHashOf("3+2"));
    expect(result.digest).toBe(
      expressionDigestOf({ text: "3+2", parserVersion: 2, expectedDimension: { length: 1 }, defaultUnit: "mm" }),
    );
  });

  it("uses mm/deg defaults at the field boundary", () => {
    const length = okQuantity(
      evaluateExpressionV2({ text: "3+2", parserVersion: 2, expectedDimension: { length: 1 } }),
    );
    expect(length.unit).toBe("mm");
    expect(length.value).toBe(5);

    const angle = okQuantity(
      evaluateExpressionV2({ text: "3+2", parserVersion: 2, expectedDimension: { angle: 1 } }),
    );
    expect(angle.unit).toBe("deg");
    expect(angle.value).toBe(5);
  });

  it("derives the expected dimension from defaultUnit when absent", () => {
    const quantity = okQuantity(
      evaluateExpressionV2({ text: "3+2", parserVersion: 2, defaultUnit: "cm" }),
    );
    expect(quantity.value).toBe(5);
    expect(quantity.unit).toBe("cm");
    expect(quantity.dimension).toEqual({ length: 1 });
  });

  it("rejects a result dimension that does not match the field", () => {
    const result = evaluateExpressionV2({
      text: "3mm",
      parserVersion: 2,
      expectedDimension: { angle: 1 },
    });
    expect(failureCode(result)).toBe("dimensionMismatch");
    expectNoValue(result);
  });

  it("rejects invalid default units and inconsistent expected/default dimensions", () => {
    const invalidUnit = evaluateExpressionV2({
      text: "3+2",
      parserVersion: 2,
      expectedDimension: { length: 1 },
      defaultUnit: "furlong",
    });
    expect(failureCode(invalidUnit)).toBe("invalidUnit");

    const inconsistent = evaluateExpressionV2({
      text: "3+2",
      parserVersion: 2,
      expectedDimension: { length: 1 },
      defaultUnit: "deg",
    });
    expect(failureCode(inconsistent)).toBe("dimensionMismatch");
  });

  it("verifies sourceHash when present", () => {
    const result = evaluateExpressionV2({
      text: "1+2",
      parserVersion: 2,
      sourceHash: "deadbeef",
    });
    expect(failureCode(result)).toBe("syntax");
    expect(failure(result).error.detail).toMatchObject({ kind: "sourceHashMismatch" });

    const accepted = evaluateExpressionV2({
      text: "1+2",
      parserVersion: 2,
      sourceHash: sourceHashOf("1+2"),
    });
    expect(okQuantity(accepted).value).toBe(3);
  });
});

// =============================================================================
// Structured errors, pure parser and determinism
// =============================================================================

describe("v2 structured errors (no zero fallback)", () => {
  it("empty and whitespace-only expressions are empty", () => {
    expect(failureCode(evaluate(""))).toBe("empty");
    expect(failureCode(evaluate("   \t\n"))).toBe("empty");
    expectNoValue(evaluate(""));
  });

  it("syntax errors are structured", () => {
    expect(failureCode(evaluate("1+"))).toBe("syntax");
    expect(failureCode(evaluate("("))).toBe("syntax");
    expect(failureCode(evaluate("1..2"))).toBe("syntax");
    expect(failureCode(evaluate("1@2"))).toBe("syntax");
    expect(failureCode(evaluate("foo"))).toBe("syntax");
    expect(failureCode(evaluate("#1"))).toBe("syntax");
  });

  it("non-finite literals/results are nonFinite", () => {
    expect(failureCode(evaluate("1e999"))).toBe("nonFinite");
    expect(failureCode(evaluate("1e308*10"))).toBe("nonFinite");
  });

  it("failures never contain a numeric value; a real zero remains a success", () => {
    for (const text of ["", "1+", "3mm+2deg", "3mm*3mm", "1/0", "#missing", "3zz"]) {
      const result = evaluate(text);
      expect(result.ok, text).toBe(false);
      expectNoValue(result);
    }
    const zero = okQuantity(evaluate("0mm"));
    expect(zero.value).toBe(0);
    expect(zero.unit).toBe("mm");
  });

  it("length and depth limits fail as syntax", () => {
    expect(failureCode(evaluate("1".repeat(1025)))).toBe("syntax");
    const deep = `${"(".repeat(70)}1${")".repeat(70)}`;
    expect(failureCode(evaluate(deep))).toBe("syntax");
  });

  it("parse-only entry point returns AST or structured error", () => {
    const parsed = parseExpressionV2("3mm+2");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.sourceHash).toBe(sourceHashOf("3mm+2"));
      expect(parsed.ast.type).toBe("binary");
    }

    const invalid = parseExpressionV2("1+");
    expect(invalid.ok).toBe(false);
    if (invalid.ok === false)
      expect(invalid.error.code).toBe("syntax");

    expect(parseExpressionV2("").ok).toBe(false);
  });

  it("is deterministic and does not mutate caller inputs", () => {
    const variables = new Map<string, V2VariableBinding>([
      ["a", "3mm"],
      ["b", "#a*2"],
    ]);
    const snapshot = [...variables.entries()];
    const frozenInput = Object.freeze({ text: "#b+1mm", parserVersion: 2 as const });

    const first = evaluateExpressionV2(frozenInput, { variables });
    const second = evaluateExpressionV2(frozenInput, { variables });
    expect(first).toEqual(second);
    expect([...variables.entries()]).toEqual(snapshot);
    expect(okQuantity(first).value).toBe(7);
  });

  it("unit/dimension helpers behave consistently", () => {
    expect(normalizeV2Dimension({ length: 0, angle: 1 })).toEqual({ angle: 1 });
    expect(dimensionEquals({ length: 1 }, { length: 1, angle: 0 })).toBe(true);
    expect(isSupportedDimension({ length: 1 })).toBe(true);
    expect(isSupportedDimension({})).toBe(true);
    expect(isSupportedDimension({ length: 2 })).toBe(false);
    expect(isSupportedDimension({ length: 1, angle: 1 })).toBe(false);
  });
});

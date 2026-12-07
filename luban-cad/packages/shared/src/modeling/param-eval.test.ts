/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B-02c parameter evaluation layer tests (ADR-MAP-04; AG1 hardening P-1/P-2/P-5).
 *
 * Coverage:
 * - ParamValue number/quantity unit+dimension validation and field-boundary
 *   default units (no silent unitless fallback for dimensioned values);
 * - expression evaluation through adapters (`evaluatePersistedExpressionV2`):
 *   units/conversion, degree trigonometry, snapshot recomputation, v1/v2
 *   reader separation, digest revision, no zero fallback;
 * - variables as history rows: visibility/order, duplicate/cycle/unknown/
 *   invalid-name/non-finite paramsVersion errors;
 * - Any (`any-readonly`) never numeric and query variables stay opaque;
 * - all 11 Tolerance types, conditional required fields, applicability;
 * - arrays and conditional/mutex field validation via `evaluateParamField`;
 * - cache key slots: expression text/parserVersion/paramsVersion/variables and
 *   separately named modeling/solver/kernel tolerance components.
 *
 * Pure unit tests only; no RPC/backend/live-stack claim.
 */

import { afterEach, describe, expect, it } from "vitest";
import * as expressionV2 from "./expression-v2.js";
import * as params from "./params.js";
import {
  buildParamEvalCacheKey,
  collectParamVariableReferences,
  evaluateParamField,
  evaluateParamValue,
  evaluateParamVariable,
  evaluateParamVariables,
  type ParamEvalFailure,
  type ParamEvalResult,
  type ParamEvalSuccess,
  type ParamVariableResolution,
  type ParamVariableTableResult,
} from "./param-eval.js";

// =============================================================================
// Helpers
// =============================================================================

function valueOf<T>(result: params.ParamResult<T>): T {
  if (result.ok === false)
    throw new Error(`Expected success, got ${result.error.code}: ${result.error.message}`);
  return result.value;
}

function quantity(value: number, unit: string): params.Quantity {
  return valueOf(params.createQuantity(value, unit));
}

function numericValue(result: ParamEvalResult): params.Quantity {
  expect(result.ok, JSON.stringify(result)).toBe(true);
  const success = result as ParamEvalSuccess;
  expect(success.value.kind).toBe("number");
  if (success.value.kind !== "number")
    throw new Error("Expected an evaluated numeric value");
  return success.value.value;
}

function failureOf(result: ParamEvalResult): ParamEvalFailure {
  expect(result.ok).toBe(false);
  return result as ParamEvalFailure;
}

function expectNoValue(result: { ok: boolean }): void {
  expect(Object.prototype.hasOwnProperty.call(result, "value")).toBe(false);
}

function keyFailureOf(result: params.ParamResult<unknown>): params.ParamFailure {
  expect(result.ok).toBe(false);
  return result as params.ParamFailure;
}

function variableFailureOf(result: ParamVariableResolution): ParamEvalFailure {
  expect(result.ok).toBe(false);
  return result as ParamEvalFailure;
}

function tableFailureOf(result: ParamVariableTableResult): ParamEvalFailure {
  expect(result.ok).toBe(false);
  return result as ParamEvalFailure;
}

function tableSuccessOf(result: ParamVariableTableResult): Extract<ParamVariableTableResult, { ok: true }> {
  expect(result.ok).toBe(true);
  return result as Extract<ParamVariableTableResult, { ok: true }>;
}

interface VariableRowOptions {
  id?: string;
  parserVersion?: 1 | 2;
  paramsVersion?: number;
  expectedDimension?: params.Dimension;
  defaultUnit?: params.Unit;
}

function variableRow(
  name: string,
  type: params.LegacyVariableType,
  text: string,
  historyPosition: number,
  options: VariableRowOptions = {},
): params.PersistedParamVariableRow {
  const expression: params.PersistedExpression = {
    text,
    parserVersion: options.parserVersion ?? 2,
  };
  if (options.expectedDimension !== undefined)
    expression.expectedDimension = options.expectedDimension;
  if (options.defaultUnit !== undefined)
    expression.defaultUnit = options.defaultUnit;

  // `type:"any"` is the legacy on-disk spelling; parsePersistedVariableRow
  // normalizes it to `any-readonly` at runtime.
  const row: params.PersistedParamVariableRow = {
    kind: "variable",
    name,
    type,
    expression,
    historyPosition,
    paramsVersion: options.paramsVersion ?? 2,
  };
  if (options.id !== undefined)
    row.id = options.id;
  return row;
}

function queryVariableRow(
  name: string,
  historyPosition: number,
  query: params.OpaqueQuerySpec = { kind: "literal", refs: [] },
  paramsVersion = 2,
): params.QueryVariableRow {
  return { name, query, historyPosition, paramsVersion };
}

interface ExpressionParamOptions {
  parserVersion?: 1 | 2;
  stored?: params.EvalResult;
  expectedDimension?: params.Dimension;
  defaultUnit?: params.Unit;
  sourceHash?: string;
}

function expressionParam(
  text: string,
  options: ExpressionParamOptions = {},
): params.ParamValue {
  const expr: params.PersistedExpression = {
    text,
    parserVersion: options.parserVersion ?? 2,
  };
  if (options.expectedDimension !== undefined)
    expr.expectedDimension = options.expectedDimension;
  if (options.defaultUnit !== undefined)
    expr.defaultUnit = options.defaultUnit;
  if (options.sourceHash !== undefined)
    expr.sourceHash = options.sourceHash;
  return {
    kind: "expression",
    expr,
    result:
      options.stored ??
      params.makeEvalFailure({ code: "invalidField", message: "stored snapshot placeholder" }),
  };
}

// =============================================================================
// ParamValue number / quantity: units and dimensions
// =============================================================================

describe("ParamValue number/quantity evaluation", () => {
  it("evaluates quantities and enforces the field boundary", () => {
    const value = numericValue(
      evaluateParamValue({ kind: "quantity", value: { value: 12, unit: "mm" } }),
    );
    expect(value).toEqual({ value: 12, unit: "mm", dimension: { length: 1 } });

    const mismatch = failureOf(
      evaluateParamValue(
        { kind: "quantity", value: { value: 12, unit: "mm" } },
        { expectedDimension: { angle: 1 } },
      ),
    );
    expect(mismatch.error.code).toBe("dimensionMismatch");
    expect(mismatch.error.detail?.expectedDimension).toBe("angle");
    expectNoValue(mismatch);
  });

  it("validates number unit and dimension declarations", () => {
    const inches = numericValue(
      evaluateParamValue({ kind: "number", value: 1, unit: "in" }),
    );
    expect(inches).toEqual({ value: 1, unit: "in", dimension: { length: 1 } });

    // Unit and declared dimension must agree; no silent reinterpretation.
    const disagree = failureOf(
      evaluateParamValue({
        kind: "number",
        value: 1,
        unit: "mm",
        dimension: { angle: 1 },
      }),
    );
    expect(disagree.error.code).toBe("dimensionMismatch");
    expectNoValue(disagree);

    const nonFinite = failureOf(
      evaluateParamValue({ kind: "number", value: Number.NaN }),
    );
    expect(nonFinite.error.code).toBe("nonFinite");
    expectNoValue(nonFinite);
  });

  it("interprets a bare number in the field default unit only at a boundary", () => {
    const bare = numericValue(evaluateParamValue({ kind: "number", value: 5 }));
    expect(bare).toEqual({ value: 5, unit: "unitless", dimension: {} });

    const boundary = evaluateParamValue(
      { kind: "number", value: 2 },
      { expectedDimension: { length: 1 }, defaultUnit: "cm" },
    );
    expect(boundary.ok).toBe(true);
    if (!boundary.ok) throw new Error("expected success");
    expect(numericValue(boundary)).toEqual({ value: 2, unit: "cm", dimension: { length: 1 } });
    expect(
      boundary.warnings?.some((warning) => warning.code === "implicitFieldUnit"),
    ).toBe(true);

    // A dimensioned bare number without either a unit or a field boundary is
    // not silently treated as unitless.
    const missingUnit = failureOf(
      evaluateParamValue({ kind: "number", value: 2, dimension: { length: 1 } }),
    );
    expect(missingUnit.error.code).toBe("missingFieldUnit");
    expectNoValue(missingUnit);
  });
});

// =============================================================================
// Non-numeric variants pass through with their canonical kind
// =============================================================================

describe("non-numeric ParamValue variants", () => {
  it("evaluates boolean/enum/string/reference/query variants", () => {
    const booleanValue = evaluateParamValue({ kind: "boolean", value: true });
    expect(booleanValue.ok && booleanValue.value).toEqual({ kind: "boolean", value: true });

    const enumValue = evaluateParamValue({ kind: "enum", value: "blind", enumId: "end" });
    expect(enumValue.ok && enumValue.value).toEqual({
      kind: "enum",
      value: "blind",
      enumId: "end",
    });

    const text = evaluateParamValue({ kind: "string", value: "hello" });
    expect(text.ok && text.value).toEqual({ kind: "string", value: "hello" });

    const reference = evaluateParamValue({
      kind: "reference",
      value: { kind: "topology", persistentId: "opaque-1" },
    });
    expect(reference.ok).toBe(true);
    if (reference.ok && reference.value.kind === "reference")
      expect(reference.value.value.kind).toBe("topology");

    const query = evaluateParamValue({
      kind: "query",
      value: { queryVersion: 2, query: { kind: "literal", refs: [] } },
    });
    expect(query.ok).toBe(true);
    if (query.ok && query.value.kind === "query")
      expect(query.value.value.queryVersion).toBe(2);
  });

  it("rejects invalid non-numeric payloads without a value", () => {
    const localIntRef = failureOf(
      evaluateParamValue({ kind: "reference", value: 42 }),
    );
    expect(localIntRef.error.code).toBe("invalidField");
    expectNoValue(localIntRef);

    const badQuery = failureOf(
      evaluateParamValue({ kind: "query", value: { queryVersion: 2 } }),
    );
    expect(badQuery.error.code).toBe("invalidQuery");
    expectNoValue(badQuery);
  });
});

// =============================================================================
// Expression evaluation through adapters
// =============================================================================

describe("expression evaluation through expression-v2/adapters", () => {
  it("evaluates units, conversion and degree trigonometry", () => {
    const sum = numericValue(evaluateParamValue(expressionParam("3mm + 0.2cm")));
    expect(sum.unit).toBe("mm");
    expect(sum.value).toBeCloseTo(5, 12);
    expect(sum.dimension).toEqual({ length: 1 });

    const sin30 = numericValue(evaluateParamValue(expressionParam("sin(30)")));
    expect(sin30.unit).toBe("unitless");
    expect(sin30.dimension).toEqual({});
    expect(sin30.value).toBeCloseTo(0.5, 12);

    const sinRad = numericValue(evaluateParamValue(expressionParam("sin(1rad)")));
    expect(sinRad.value).toBeCloseTo(Math.sin(1), 12);
    expect(sinRad.dimension).toEqual({});
  });

  it("applies the field default unit at the expression boundary", () => {
    const result = evaluateParamValue(expressionParam("5"), {
      expectedDimension: { length: 1 },
      defaultUnit: "mm",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(numericValue(result)).toEqual({ value: 5, unit: "mm", dimension: { length: 1 } });
    expect(result.value.kind === "number" && result.value.source).toBe("expression");
    expect(result.warnings?.some((warning) => warning.code === "implicitFieldUnit")).toBe(true);
    expect(result.warnings?.some((warning) => warning.code === "expressionMetadata")).toBe(true);
  });

  it("fails closed on mixed dimensions and division by zero without a value", () => {
    const mixed = failureOf(evaluateParamValue(expressionParam("3mm + 2deg")));
    expect(mixed.error.code).toBe("dimensionMismatch");
    expect(mixed.validity).toBe("invalid");
    expectNoValue(mixed);

    const division = failureOf(evaluateParamValue(expressionParam("1 / 0")));
    expect(division.error.code).toBe("divisionByZero");
    expectNoValue(division);
    expect(division.revision).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("rejects non-degree trigonometric conventions", () => {
    const result = evaluateParamValue(expressionParam("sin(30)"), {
      trigConvention: "radians" as unknown as "degrees",
    });
    const failure = failureOf(result);
    expect(failure.error.code).toBe("invalidTrigConvention");
    expect(failure.error.detail?.supported).toEqual(["degrees"]);
    expectNoValue(failure);
  });

  it("honors an explicit evaluation revision", () => {
    const result = evaluateParamValue(expressionParam("2 + 2"), { revision: "eval-rev-7" });
    expect(result.ok).toBe(true);
    expect(result.revision).toBe("eval-rev-7");
  });
});

// =============================================================================
// Expression snapshots and reader versions
// =============================================================================

describe("expression snapshot and parser version handling", () => {
  it("recomputes from persisted text instead of reusing a failed snapshot", () => {
    const storedFailure = params.makeEvalFailure({ code: "syntax", message: "old failure" });
    const result = evaluateParamValue(expressionParam("2 + 2", { stored: storedFailure }));
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(numericValue(result)).toEqual({ value: 4, unit: "unitless", dimension: {} });
  });

  it("never reuses a successful snapshot whose text now fails", () => {
    const storedSuccess = params.makeEvalSuccess(quantity(99, "unitless"));
    const result = evaluateParamValue(expressionParam("1 / 0", { stored: storedSuccess }));
    const failure = failureOf(result);
    expect(failure.error.code).toBe("divisionByZero");
    expectNoValue(failure);
  });

  it("keeps v1 texts on the v1 reader (no v2 reinterpretation)", () => {
    const v1 = failureOf(
      evaluateParamValue(expressionParam("5 % 2", { parserVersion: 1 })),
    );
    expect(v1.error.code).toBe("invalidChar");
    expectNoValue(v1);

    const v2 = evaluateParamValue(expressionParam("5 % 2", { parserVersion: 2 }));
    expect(v2.ok).toBe(true);
    if (!v2.ok) throw new Error("expected success");
    expect(numericValue(v2)).toEqual({ value: 1, unit: "unitless", dimension: {} });
  });

  it("fails closed on sourceHash mismatch and unknown parser versions", () => {
    const tampered = failureOf(
      evaluateParamValue(
        expressionParam("1 + 1", {
          sourceHash: expressionV2.sourceHashOf("1 + 2"),
        }),
      ),
    );
    expect(tampered.error.code).toBe("invalidSnapshot");
    expectNoValue(tampered);

    const future = failureOf(
      evaluateParamValue({
        kind: "expression",
        expr: { text: "1 + 1", parserVersion: 3 },
        result: params.makeEvalFailure({ code: "invalidField", message: "placeholder" }),
      }),
    );
    expect(future.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expectNoValue(future);
  });
});

// =============================================================================
// Variable history rows
// =============================================================================

describe("variables as history rows", () => {
  it("evaluates in history order with transitive dependsOn", () => {
    const variables = [
      variableRow("base", "length", "10mm", 0),
      variableRow("width", "length", "#base * 2", 1),
      variableRow("ratio", "number", "#width / 1mm", 2),
    ];
    const table = evaluateParamVariables({ variables });
    expect(table.ok).toBe(true);
    if (!table.ok) throw new Error("expected success");
    expect(table.order.map((entry) => entry.name)).toEqual(["base", "width", "ratio"]);
    expect(table.values.base).toEqual({ value: 10, unit: "mm", dimension: { length: 1 } });
    expect(table.values.width).toEqual({ value: 20, unit: "mm", dimension: { length: 1 } });
    expect(table.values.ratio).toEqual({ value: 20, unit: "unitless", dimension: {} });
    expect(table.order.find((entry) => entry.name === "ratio")?.dependsOn).toEqual([
      "base",
      "width",
    ]);

    const width = evaluateParamVariable("width", { variables });
    expect(width.ok).toBe(true);
    if (!width.ok) throw new Error("expected success");
    expect(width.value).toEqual({ value: 20, unit: "mm", dimension: { length: 1 } });
    expect(width.dependsOn).toEqual(["base"]);
  });

  it("does not search future history rows", () => {
    const variables = [
      variableRow("early", "length", "#later + 1mm", 0),
      variableRow("later", "length", "2mm", 1),
    ];
    const early = variableFailureOf(evaluateParamVariable("early", { variables }));
    expect(early.error.code).toBe("unknownVariable");
    expect(early.error.detail?.historyPosition).toBe(0);
    expectNoValue(early);

    const later = evaluateParamVariable("later", { variables });
    expect(later.ok).toBe(true);
  });

  it("honors the historyPosition cutoff", () => {
    const variables = [
      variableRow("a", "length", "1mm", 0),
      variableRow("b", "length", "#a + 1mm", 5),
    ];
    const atZero = variableFailureOf(
      evaluateParamVariable("b", { variables, historyPosition: 0 }),
    );
    expect(atZero.error.code).toBe("unknownVariable");
    expectNoValue(atZero);

    const atFive = evaluateParamVariable("b", { variables, historyPosition: 5 });
    expect(atFive.ok).toBe(true);
  });

  it("rejects duplicate visible names across numeric and query variables", () => {
    const result = tableFailureOf(
      evaluateParamVariables({
        variables: [variableRow("shared", "length", "1mm", 0)],
        queryVariables: [queryVariableRow("shared", 1)],
      }),
    );
    expect(result.error.code).toBe("duplicateName");
    expectNoValue(result);
  });

  it("detects cycles with a reference chain", () => {
    const variables = [
      variableRow("a", "length", "#b + 1mm", 0),
      variableRow("b", "length", "#a + 1mm", 0),
    ];
    const result = variableFailureOf(evaluateParamVariable("a", { variables }));
    expect(result.error.code).toBe("cycle");
    expect(result.error.referenceChain).toContain("a");
    expect(result.error.referenceChain).toContain("b");
    expect(result.error.detail?.chain).toEqual(expect.arrayContaining(["a", "b"]));
    expectNoValue(result);
  });

  it("rejects invalid names, future params versions and non-finite values", () => {
    const invalidName = tableFailureOf(
      evaluateParamVariables({
        variables: [variableRow("2bad", "length", "1mm", 0)],
      }),
    );
    expect(invalidName.error.code).toBe("invalidName");
    expectNoValue(invalidName);

    const futureVersion = tableFailureOf(
      evaluateParamVariables({
        variables: [variableRow("a", "length", "1mm", 0, { paramsVersion: 3 })],
      }),
    );
    expect(futureVersion.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expectNoValue(futureVersion);

    const nonFinite = variableFailureOf(
      evaluateParamVariable("huge", {
        variables: [variableRow("huge", "number", "exp(1000)", 0)],
      }),
    );
    expect(nonFinite.error.code).toBe("nonFinite");
    expectNoValue(nonFinite);
  });

  it("keeps v1 variable expressions on the v1 reader", () => {
    const variables = [
      variableRow("a", "number", "3", 0),
      variableRow("legacy", "number", "#a + 2", 1, { parserVersion: 1 }),
    ];
    const legacy = evaluateParamVariable("legacy", { variables });
    expect(legacy.ok).toBe(true);
    if (!legacy.ok) throw new Error("expected success");
    expect(legacy.value).toEqual({ value: 5, unit: "unitless", dimension: {} });
    expect(legacy.dependsOn).toEqual(["a"]);

    const modulo = variableFailureOf(
      evaluateParamVariable("legacy", {
        variables: [variableRow("legacy", "number", "5 % 2", 0, { parserVersion: 1 })],
      }),
    );
    expect(modulo.error.code).toBe("invalidChar");
    expectNoValue(modulo);
  });

  it("rejects a declared type that disagrees with the evaluated dimension", () => {
    const result = variableFailureOf(
      evaluateParamVariable("badType", {
        variables: [variableRow("badType", "length", "3deg", 0)],
      }),
    );
    expect(result.error.code).toBe("dimensionMismatch");
    expectNoValue(result);
  });
});

// =============================================================================
// Any and query variables
// =============================================================================

describe("Any and query variables", () => {
  it("keeps Any read-only and never numeric", () => {
    const variables = [
      variableRow("anything", "any", "42", 0),
      variableRow("real", "number", "7", 1),
    ];
    const table = evaluateParamVariables({ variables });
    expect(table.ok).toBe(true);
    if (!table.ok) throw new Error("expected success");
    expect(table.values.real).toEqual({ value: 7, unit: "unitless", dimension: {} });
    expect(table.values.anything).toBeUndefined();
    expect(table.any).toHaveLength(1);
    expect(table.any[0]).toMatchObject({
      kind: "any-readonly",
      projection: "legacyReadOnly",
      persistedType: "any",
      numeric: false,
      name: "anything",
    });
    expect(table.any[0].expression.text).toBe("42");

    const direct = variableFailureOf(evaluateParamVariable("anything", { variables }));
    expect(direct.error.code).toBe("unsupportedType");
    expect(direct.error.detail).toMatchObject({
      kind: "anyNotNumeric",
      reason: "AnyIsNotNumeric",
      variable: "anything",
    });
    expectNoValue(direct);

    const dependent = variableFailureOf(
      evaluateParamVariable("dependent", {
        variables: [
          variableRow("anything", "any", "42", 0),
          variableRow("dependent", "length", "#anything * 1mm", 1),
        ],
      }),
    );
    expect(dependent.error.code).toBe("unsupportedType");
    expect(dependent.error.detail?.kind).toBe("anyNotNumeric");
    expectNoValue(dependent);
  });

  it("rejects Any in every numeric evaluation context without a zero fallback", () => {
    const variables = [variableRow("anything", "any", "42", 0)];

    // 数值表达式：Any 引用 fail-closed。
    const expression = failureOf(
      evaluateParamValue(expressionParam("#anything + 1"), { variables }),
    );
    expect(expression.error.code).toBe("unsupportedType");
    expect(expression.error.detail).toMatchObject({
      kind: "anyNotNumeric",
      reason: "AnyIsNotNumeric",
      variable: "anything",
    });
    expectNoValue(expression);
    expect(params.numericValueOrNull(expression)).toBeNull();

    // 尺寸/字段数值上下文：即使陈旧快照伪造了 0 成功值，也不得回退 0。
    const field = evaluateParamField(
      [{ name: "width", inputKind: "keyboard", valueKind: "length" }],
      "width",
      {
        width: expressionParam("#anything + 1mm", {
          stored: params.makeEvalSuccess(quantity(0, "mm")),
        }),
      },
      { variables },
    );
    const fieldFailure = failureOf(field);
    expect(fieldFailure.error.code).toBe("unsupportedType");
    expect(fieldFailure.error.detail?.kind).toBe("anyNotNumeric");
    expectNoValue(fieldFailure);
  });

  it("keeps a v2 document's legacy Any row active/legacyReadOnly while the rest evaluates", () => {
    const variables = [
      variableRow("anything", "any", "42", 0, { paramsVersion: 2 }),
      variableRow("width", "length", "10mm", 1, { paramsVersion: 2 }),
    ];
    const table = evaluateParamVariables({ variables, paramsVersion: 2 });
    expect(table.ok).toBe(true);
    if (!table.ok) throw new Error("expected success");

    expect(table.any).toHaveLength(1);
    expect(table.any[0]).toMatchObject({
      projection: "legacyReadOnly",
      persistedType: "any",
      numeric: false,
      paramsVersion: 2,
      historyPosition: 0,
    });
    expect(table.values.anything).toBeUndefined();
    expect(table.values.width).toEqual({ value: 10, unit: "mm", dimension: { length: 1 } });

    const anyRead = variableFailureOf(evaluateParamVariable("anything", { variables }));
    expect(anyRead.error.code).toBe("unsupportedType");
    expect(anyRead.error.detail?.reason).toBe("AnyIsNotNumeric");
    expectNoValue(anyRead);

    // 数值变量仍可正常解析（Any 行不阻塞其他字段）。
    const width = evaluateParamVariable("width", { variables });
    expect(width.ok).toBe(true);
  });

  it("fails closed on unknown high params versions", () => {
    const table = tableFailureOf(
      evaluateParamVariables({ variables: [variableRow("a", "number", "1", 0, { paramsVersion: 3 })] }),
    );
    expect(table.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expectNoValue(table);

    const expression = failureOf(
      evaluateParamValue(expressionParam("1"), { paramsVersion: 3 }),
    );
    expect(expression.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expectNoValue(expression);
  });

  it("keeps query variables opaque and rejects them in numeric expressions", () => {
    const query = { kind: "literal", refs: [{ kind: "face", id: "f1" }] };
    const queryVariables = [queryVariableRow("faces", 2, query)];
    const table = evaluateParamVariables({ queryVariables });
    expect(table.ok).toBe(true);
    if (!table.ok) throw new Error("expected success");
    expect(table.query).toHaveLength(1);
    expect(table.query[0].query).toBe(query);
    expect(table.values.faces).toBeUndefined();

    const numeric = variableFailureOf(
      evaluateParamVariable("faces", { queryVariables }),
    );
    expect(numeric.error.code).toBe("unsupportedType");
    expect(numeric.error.detail?.reason).toBe("queryVariableInNumericExpression");
    expectNoValue(numeric);
  });
});

// =============================================================================
// Prototype pollution + mixed L1/L2 versions (B1-PARAMS-FIX P2-3/P2-5)
// =============================================================================

describe("prototype-safe evaluation boundaries", () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).kind;
    delete (Object.prototype as Record<string, unknown>).type;
  });

  it("does not accept inherited discriminators", () => {
    (Object.prototype as Record<string, unknown>).kind = "number";
    const inherited = failureOf(evaluateParamValue({ value: 1 }));
    expect(inherited.error.code).toBe("invalidField");
    expect(inherited.error.detail?.field).toBe("param.kind");
    expectNoValue(inherited);
  });

  it("rejects non-plain evaluation contexts", () => {
    class Context {
      public revision = "rev-1";
    }
    const context = failureOf(
      evaluateParamValue({ kind: "number", value: 1 }, new Context()),
    );
    expect(context.error.code).toBe("invalidField");
    expect(context.error.detail?.field).toBe("context");
  });

  it("fails closed when an object version exceeds the declared document version", () => {
    const table = tableFailureOf(
      evaluateParamVariables({
        variables: [variableRow("w", "length", "1mm", 0, { paramsVersion: 2 })],
        paramsVersion: 1,
      }),
    );
    expect(table.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expect(table.error.detail).toMatchObject({
      reason: "objectParamsVersionExceedsDocument",
      paramsVersion: 1,
      objectParamsVersion: 2,
    });
    expectNoValue(table);

    const queryTable = tableFailureOf(
      evaluateParamVariables({
        queryVariables: [queryVariableRow("faces", 0, undefined, 2)],
        paramsVersion: 1,
      }),
    );
    expect(queryTable.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expect(queryTable.error.detail?.reason).toBe("objectParamsVersionExceedsDocument");

    // A v2 document may still read v1 rows (L2 <= L1); no L1/L2 envelope is
    // implemented or claimed by this slice.
    const coexistence = evaluateParamVariables({
      variables: [variableRow("w", "length", "1mm", 0, { paramsVersion: 1 })],
      paramsVersion: 2,
    });
    expect(coexistence.ok).toBe(true);
  });
});

// =============================================================================
// Tolerance evaluation
// =============================================================================

describe("tolerance evaluation", () => {
  const samples: Record<string, unknown> = {
    default: { precision: 2, type: "default" },
    none: { precision: "workspace", type: "none" },
    symmetrical: { precision: 2, type: "symmetrical", deviation: { value: 0.1, unit: "mm" } },
    deviation: {
      precision: 2,
      type: "deviation",
      upper: { value: 0.1, unit: "mm" },
      lower: { value: -0.1, unit: "mm" },
    },
    limits: {
      precision: 2,
      type: "limits",
      upper: { value: 10.1, unit: "mm" },
      lower: { value: 9.9, unit: "mm" },
    },
    min: { precision: 2, type: "min" },
    max: { precision: 2, type: "max" },
    basic: { precision: 2, type: "basic" },
    fit: {
      precision: 2,
      type: "fit",
      standard: "ISO",
      fitType: "clearance",
      holeClass: "H7",
      shaftClass: "g6",
    },
    fitWithTolerance: {
      precision: 2,
      type: "fitWithTolerance",
      standard: "ANSI",
      fitType: "transition",
      holeClass: "H7",
      shaftClass: "k6",
      deviation: { value: 0.02, unit: "mm" },
    },
    fitToleranceOnly: {
      precision: 2,
      type: "fitToleranceOnly",
      standard: "ISO",
      fitType: "userDefined",
      upper: { value: 0.03, unit: "mm" },
      lower: { value: -0.01, unit: "mm" },
    },
  };

  it("evaluates all 11 tolerance types", () => {
    expect(params.TOLERANCE_TYPES).toHaveLength(11);
    for (const type of params.TOLERANCE_TYPES) {
      const result = evaluateParamValue({ kind: "tolerance", value: samples[type] });
      expect(result.ok, type).toBe(true);
      if (!result.ok) continue;
      expect(result.value.kind).toBe("tolerance");
      if (result.value.kind === "tolerance")
        expect(result.value.value.type).toBe(type);
    }
  });

  it("enforces conditionally required fields without zero defaults", () => {
    const missingDeviation = failureOf(
      evaluateParamValue({ kind: "tolerance", value: { precision: 2, type: "symmetrical" } }),
    );
    expect(missingDeviation.error.code).toBe("invalidTolerance");
    expect(missingDeviation.error.detail?.field).toBe("deviation");
    expectNoValue(missingDeviation);

    const bareNumber = failureOf(
      evaluateParamValue({
        kind: "tolerance",
        value: { precision: 2, type: "deviation", upper: 0.1, lower: -0.1 },
      }),
    );
    expect(bareNumber.error.code).toBe("invalidTolerance");
    expectNoValue(bareNumber);
  });

  it("rejects tolerances on non-applicable dimension kinds", () => {
    const result = failureOf(
      evaluateParamValue(
        { kind: "tolerance", value: { precision: 2, type: "default" } },
        { toleranceDimensionKind: "arc-length" },
      ),
    );
    expect(result.error.code).toBe("toleranceNotApplicable");
    expectNoValue(result);

    const applicable = evaluateParamValue(
      { kind: "tolerance", value: { precision: 2, type: "default" } },
      { toleranceDimensionKind: "sketch-linear-dimension" },
    );
    expect(applicable.ok).toBe(true);
  });
});

// =============================================================================
// Arrays and conditional field validation
// =============================================================================

describe("arrays and conditional fields", () => {
  const fields: params.FieldSpec[] = [
    { name: "endBound", inputKind: "list", valueKind: "enum" },
    {
      name: "depth",
      inputKind: "keyboard",
      valueKind: "length",
      unit: "mm",
      conditional: [{ field: "endBound", op: "eq", value: "blind", effect: "required" }],
    },
    {
      name: "throughAll",
      inputKind: "toggle",
      valueKind: "boolean",
      mutex: [["throughAll", "depth"]],
    },
    { name: "items", inputKind: "selection", valueKind: "array", ordered: true },
    {
      name: "fit",
      inputKind: "keyboard",
      valueKind: "tolerance",
      tolerance: { applicable: true, dimensionKind: "arc-length" },
    },
  ];

  it("evaluates array items recursively and unions dependencies", () => {
    const variables = [variableRow("w", "length", "3mm", 0)];
    const result = evaluateParamValue(
      {
        kind: "array",
        ordered: true,
        items: [
          { kind: "quantity", value: { value: 1, unit: "mm" } },
          { kind: "string", value: "label" },
          expressionParam("#w * 2"),
        ],
      },
      { variables },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.value.kind).toBe("array");
    if (result.value.kind !== "array")
      throw new Error("expected array");
    expect(result.value.ordered).toBe(true);
    expect(result.value.items.map((item) => item.kind)).toEqual(["number", "string", "number"]);
    expect(result.dependsOn).toEqual(["w"]);
    const third = result.value.items[2];
    expect(third.kind === "number" ? third.value : undefined).toEqual({
      value: 6,
      unit: "mm",
      dimension: { length: 1 },
    });
  });

  it("propagates an array item failure without a partial value", () => {
    const result = failureOf(
      evaluateParamValue({
        kind: "array",
        ordered: false,
        items: [expressionParam("2 + 2"), expressionParam("1 / 0")],
      }),
    );
    expect(result.error.code).toBe("divisionByZero");
    expectNoValue(result);
  });

  it("evaluates a field with conditional/mutex validation and default unit", () => {
    const result = evaluateParamField(fields, "depth", {
      endBound: "blind",
      depth: 5,
    });
    expect(result.ok, JSON.stringify(result)).toBe(true);
    if (!result.ok) throw new Error("expected success");
    const fieldResult = result;
    expect(fieldResult.field.name).toBe("depth");
    expect(fieldResult.value.kind).toBe("number");
    if (fieldResult.value.kind === "number")
      expect(fieldResult.value.value).toEqual({ value: 5, unit: "mm", dimension: { length: 1 } });
    expect(fieldResult.warnings?.some((warning) => warning.code === "implicitFieldUnit")).toBe(true);
  });

  it("fails conditional-required and mutex violations before evaluation", () => {
    const required = failureOf(
      evaluateParamField(fields, "depth", { endBound: "blind" }),
    );
    expect(required.error.code).toBe("conditionalRequired");
    expect(required.error.detail?.field).toBe("depth");
    expectNoValue(required);

    const mutex = failureOf(
      evaluateParamField(fields, "depth", {
        endBound: "through",
        throughAll: true,
        depth: 5,
      }),
    );
    expect(mutex.error.code).toBe("mutexViolation");
    expectNoValue(mutex);
  });

  it("enforces array ordered metadata and tolerance field applicability", () => {
    const ordered = failureOf(
      evaluateParamField(fields, "items", {
        endBound: "through",
        items: { kind: "array", ordered: false, items: [] },
      }),
    );
    expect(ordered.error.code).toBe("invalidField");
    expect(ordered.error.detail?.reason).toBe("orderedMismatch");
    expectNoValue(ordered);

    const tolerance = failureOf(
      evaluateParamField(fields, "fit", {
        endBound: "through",
        fit: { kind: "tolerance", value: { precision: 2, type: "default" } },
      }),
    );
    expect(tolerance.error.code).toBe("toleranceNotApplicable");
    expectNoValue(tolerance);
  });

  it("rejects unknown fields and missing values", () => {
    const unknown = failureOf(
      evaluateParamField(fields, "mystery", { endBound: "through" }),
    );
    expect(unknown.error.code).toBe("unknownField");

    const missing = failureOf(
      evaluateParamField(fields, "depth", { endBound: "through" }),
    );
    expect(missing.error.code).toBe("invalidField");
    expect(missing.error.detail?.reason).toBe("missingValue");
  });
});

// =============================================================================
// Deterministic cache/evaluation key
// =============================================================================

describe("parameter evaluation cache key", () => {
  const expression: params.PersistedExpression = { text: "3mm + #w", parserVersion: 2 };
  const variables = [variableRow("w", "length", "2mm", 0)];
  const queryVariables = [queryVariableRow("faces", 1)];

  function baseKey(overrides: Parameters<typeof buildParamEvalCacheKey>[0] = {}) {
    return valueOf(
      buildParamEvalCacheKey({
        expr: expression,
        paramsVersion: 2,
        variables,
        queryVariables,
        expectedDimension: { length: 1 },
        defaultUnit: "mm",
        ...overrides,
      }),
    );
  }

  it("exposes expression/params/variable slots and a stable digest", () => {
    const key = baseKey();
    expect(key.expressionText).toBe("3mm + #w");
    expect(key.parserVersion).toBe(2);
    expect(key.expressionDigest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(key.paramsVersion).toBe(2);
    expect(key.variablesCount).toBe(1);
    expect(key.queryVariablesCount).toBe(1);
    expect(key.variablesDigest).toMatch(/^[0-9a-f]{16}$/);
    expect(key.expectedDimension).toBe("length");
    expect(key.defaultUnit).toBe("mm");
    expect(key.digest).toMatch(/^[0-9a-f]{16}$/);

    const again = baseKey();
    expect(again.digest).toBe(key.digest);
    expect(again.variablesDigest).toBe(key.variablesDigest);
  });

  it("separates expression text, parserVersion, paramsVersion and variables", () => {
    const base = baseKey();

    const otherText = baseKey({ expr: { text: "4mm + #w", parserVersion: 2 } });
    expect(otherText.digest).not.toBe(base.digest);
    expect(otherText.expressionDigest).not.toBe(base.expressionDigest);

    const otherParser = baseKey({
      expr: { text: "1 + 1", parserVersion: 1 },
    });
    const otherParserV2 = baseKey({
      expr: { text: "1 + 1", parserVersion: 2 },
    });
    expect(otherParser.digest).not.toBe(otherParserV2.digest);
    expect(otherParser.parserVersion).toBe(1);
    expect(otherParserV2.parserVersion).toBe(2);

    const otherParamsVersion = baseKey({
      paramsVersion: 1,
      variables: [variableRow("w", "length", "2mm", 0, { paramsVersion: 1 })],
      queryVariables: [queryVariableRow("faces", 1, undefined, 1)],
    });
    expect(otherParamsVersion.digest).not.toBe(base.digest);

    // L2 > L1 is a damaged combination and never produces a cache key.
    const damaged = keyFailureOf(buildParamEvalCacheKey({
      paramsVersion: 1,
      variables: [variableRow("w", "length", "2mm", 0, { paramsVersion: 2 })],
    }));
    expect(damaged.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expect(damaged.error.detail?.reason).toBe("objectParamsVersionExceedsDocument");

    const otherVariables = baseKey({
      variables: [variableRow("w", "length", "3mm", 0)],
    });
    expect(otherVariables.variablesDigest).not.toBe(base.variablesDigest);
    expect(otherVariables.digest).not.toBe(base.digest);
  });

  it("includes the history cutoff and excludes future rows", () => {
    const rows = [
      variableRow("a", "length", "1mm", 0),
      variableRow("b", "length", "2mm", 5),
    ];
    const atZero = baseKey({ variables: rows, historyPosition: 0 });
    const atTen = baseKey({ variables: rows, historyPosition: 10 });
    expect(atZero.variablesCount).toBe(1);
    expect(atTen.variablesCount).toBe(2);
    expect(atZero.historyPosition).toBe(0);
    expect(atTen.historyPosition).toBe(10);
    expect(atZero.digest).not.toBe(atTen.digest);
  });

  it("keeps modeling/solver/kernel tolerance components in separate slots", () => {
    const modeling = {
      precision: 2,
      type: "symmetrical" as const,
      deviation: { value: 0.1, unit: "mm" as const, dimension: { length: 1 } },
    };
    const modelingKey = baseKey({ modelingTolerance: modeling });
    expect(modelingKey.modelingToleranceDigest).toMatch(/^[0-9a-f]{16}$/);
    expect(modelingKey.solverLengthTolerance).toBeNull();
    expect(modelingKey.solverAngleTolerance).toBeNull();
    expect(modelingKey.kernelTolerance).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(modelingKey, "tolerance")).toBe(false);

    const solverLengthKey = baseKey({
      solverLengthTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" },
    });
    expect(solverLengthKey.modelingToleranceDigest).toBeNull();
    expect(solverLengthKey.solverLengthTolerance).toEqual({
      kind: "solverLengthTolerance",
      value: 1e-6,
      unit: "mm",
    });
    expect(solverLengthKey.solverAngleTolerance).toBeNull();
    expect(solverLengthKey.kernelTolerance).toBeNull();
    expect(solverLengthKey.digest).not.toBe(modelingKey.digest);

    const solverAngleKey = baseKey({
      solverAngleTolerance: { kind: "solverAngleTolerance", value: 1e-5, unit: "deg" },
    });
    expect(solverAngleKey.solverAngleTolerance?.kind).toBe("solverAngleTolerance");
    expect(solverAngleKey.digest).not.toBe(solverLengthKey.digest);

    const kernelKey = baseKey({
      kernelTolerance: { kind: "kernelTolerance", value: 1e-7, unit: "mm" },
    });
    expect(kernelKey.kernelTolerance?.kind).toBe("kernelTolerance");
    expect(kernelKey.digest).not.toBe(solverLengthKey.digest);

    // Changing only a solver slot must not change the modeling digest.
    const both = baseKey({
      modelingTolerance: modeling,
      solverLengthTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" },
    });
    expect(both.modelingToleranceDigest).toBe(modelingKey.modelingToleranceDigest);
    expect(both.digest).not.toBe(modelingKey.digest);
  });

  it("rejects cross-semantics tolerance inputs", () => {
    const solverAsModeling = keyFailureOf(
      buildParamEvalCacheKey({
        modelingTolerance: { kind: "kernelTolerance", value: 1e-6, unit: "mm" },
      }),
    );
    expect(solverAsModeling.error.code).toBe("solverToleranceInModeling");

    const modelingAsSolver = keyFailureOf(
      buildParamEvalCacheKey({
        solverLengthTolerance: { precision: 2, type: "default" },
      }),
    );
    expect(modelingAsSolver.error.code).toBe("modelingToleranceInSolver");

    const future = keyFailureOf(buildParamEvalCacheKey({ paramsVersion: 3 }));
    expect(future.error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
  });

  it("includes field boundary dimension/unit and validates them", () => {
    const lengthKey = baseKey();
    const angleKey = baseKey({
      expectedDimension: { angle: 1 },
      defaultUnit: "deg",
    });
    expect(lengthKey.digest).not.toBe(angleKey.digest);

    const inconsistent = keyFailureOf(
      buildParamEvalCacheKey({
        expectedDimension: { length: 1 },
        defaultUnit: "deg",
      }),
    );
    expect(inconsistent.error.code).toBe("dimensionMismatch");
  });
});

// =============================================================================
// Reference scanner (deterministic, both reader grammars)
// =============================================================================

describe("variable reference scanner", () => {
  it("collects explicit #name references deterministically", () => {
    expect(collectParamVariableReferences("#a + #b * #a")).toEqual(["a", "b"]);
    expect(collectParamVariableReferences("sin(30) + pi")).toEqual([]);
    // Invalid references are left to the expression reader's syntax errors.
    expect(collectParamVariableReferences("# + #2bad")).toEqual([]);
  });
});

// =============================================================================
// Persisted row round-trip (B1-PARAMS-FIX2 P2-5)
// =============================================================================

describe("parsePersistedVariableRow round-trip API", () => {
  const legacyAnyWire = {
    kind: "variable" as const,
    id: "row-any",
    name: "anything",
    type: "any" as const,
    expression: { text: "1", parserVersion: 2 as const },
    historyPosition: 0,
    paramsVersion: 2,
  };

  it("toPersistedVariableRow re-emits the wire token instead of the read projection", () => {
    const parsed = valueOf(params.parsePersistedVariableRow(legacyAnyWire));
    expect(parsed.type).toBe("any-readonly");

    // Serializing the parsed row verbatim is the footgun: the internal
    // projection token is not a persisted spelling.
    const naive = JSON.parse(JSON.stringify(parsed)) as unknown;
    expect(params.parsePersistedVariableRow(naive).ok).toBe(false);

    const wire = params.toPersistedVariableRow(parsed);
    expect(wire).toEqual(legacyAnyWire);
    const reparsed = valueOf(params.parsePersistedVariableRow(JSON.parse(JSON.stringify(wire))));
    expect(reparsed).toEqual(parsed);

    // The serialized wire row is the only accepted input to the evaluator.
    const table = tableSuccessOf(evaluateParamVariables({ variables: [JSON.parse(JSON.stringify(wire))] }));
    expect(table.values).toEqual({});
    expect(table.any.map((entry) => entry.name)).toEqual(["anything"]);

    const numeric = variableFailureOf(evaluateParamVariable("anything", { variables: [wire] }));
    expect(numeric.error.code).toBe("unsupportedType");
    expect(numeric.error.detail?.kind).toBe("anyNotNumeric");
  });

  it("round-trips numeric rows through the same API", () => {
    const numericWire = {
      kind: "variable" as const,
      id: "row-width",
      name: "width",
      type: "length" as const,
      expression: { text: "10", parserVersion: 1 as const },
      historyPosition: 1,
      paramsVersion: 2,
    };
    const parsed = valueOf(params.parsePersistedVariableRow(numericWire));
    expect(params.toPersistedVariableRow(parsed)).toEqual(numericWire);

    const table = tableSuccessOf(evaluateParamVariables({
      variables: [params.toPersistedVariableRow(parsed)],
    }));
    expect(table.values.width?.value).toBe(10);
    expect(table.values.width?.unit).toBe("mm");
  });
});

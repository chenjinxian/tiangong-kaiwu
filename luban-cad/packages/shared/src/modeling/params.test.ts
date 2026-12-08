/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B-02a 参数 / 单位 / 表达式 / 公差契约测试（ADR-MAP-04）。
 *
 * 覆盖：
 * - 单位换算、同量纲加减、混合量纲拒绝、乘除幂次、高阶单位拒绝；
 * - 表达式持久形态（text + parserVersion，AST 拒收）、v1/v2 reader 版本；
 * - EvalResult 失败显式 ok:false、失败不得携带 value（零兜底拒绝）；
 * - Any = any-readonly，永不数值化；
 * - Tolerance 11 类型、fit 条件字段、适用性矩阵；
 * - 建模公差与 solver/kernel 收敛容差的字段/语义分离；
 * - 字段 inputKind/valueKind/unit/min/max/ordered/conditional/mutex/tolerance；
 * - 查询变量行最小不透明形态。
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  addQuantities,
  buildToleranceKeyComponents,
  checkResultDimension,
  convertQuantity,
  createAnyReadonlyValue,
  createQuantity,
  dimensionEquals,
  dimensionIsSupported,
  divideQuantities,
  type FieldSpec,
  isNumericVariableType,
  makeEvalFailure,
  makeEvalSuccess,
  multiplyQuantities,
  normalizeVariableType,
  numericValueOrNull,
  type ParamError,
  type ParamResult,
  parsePersistedVariableRow,
  projectLegacyAnyRowForRead,
  TOLERANCE_DIMENSION_APPLICABILITY,
  TOLERANCE_TYPES,
  type ToleranceFitType,
  toPersistedVariableType,
  validateConvergenceTolerance,
  validateEvalResult,
  validateFieldSpecs,
  validateNumericVariableType,
  validateParamValue,
  validatePersistedExpression,
  validateQueryVariableRow,
  validateTolerance,
  validateToleranceApplicability,
  validateVariableRow,
  validateVariableRowForWrite,
  validateVariableRowTombstoneState,
  VARIABLE_ROW_TOMBSTONE_STATES,
  variableTypeDimension,
} from "./params.js";

function valueOf<T>(result: ParamResult<T>): T {
  if (result.ok === false)
    throw new Error(`Expected success, got ${result.error.code}: ${result.error.message}`);
  return result.value;
}

function errorOf<T>(result: ParamResult<T>): ParamError {
  if (result.ok === true)
    throw new Error("Expected failure, got success");
  return result.error;
}

function quantity(value: number, unit: string) {
  return valueOf(createQuantity(value, unit));
}

// =============================================================================
// 单位 / 量纲 / Quantity
// =============================================================================

describe("units and dimensions", () => {
  it("requires explicit units and canonicalizes aliases", () => {
    const created = valueOf(createQuantity(3, "mm"));
    expect(created).toEqual({ value: 3, unit: "mm", dimension: { length: 1 } });
    expect(valueOf(createQuantity(1, "degree")).unit).toBe("deg");
    expect(valueOf(createQuantity(1, "radian")).unit).toBe("rad");

    // 没有静默 unitless 兜底。
    const missing = errorOf(createQuantity(3, ""));
    expect(missing.code).toBe("unknownUnit");
    expect(missing.detail?.reason).toBe("unitRequired");
    expect(errorOf(createQuantity(3, "furlong")).code).toBe("unknownUnit");
    expect(errorOf(createQuantity(Number.NaN, "mm")).code).toBe("nonFinite");
  });

  it("converts compatible units and rejects mixed dimensions without a value", () => {
    const inches = quantity(1, "in");
    const millimeters = valueOf(convertQuantity(inches, "mm"));
    expect(millimeters.value).toBeCloseTo(25.4, 12);
    expect(millimeters.unit).toBe("mm");
    expect(millimeters.dimension).toEqual({ length: 1 });

    const radians = valueOf(convertQuantity(quantity(180, "deg"), "rad"));
    expect(radians.value).toBeCloseTo(Math.PI, 12);

    const mixed = errorOf(convertQuantity(quantity(1, "mm"), "deg"));
    expect(mixed.code).toBe("dimensionMismatch");

    const sum = valueOf(addQuantities(quantity(3, "mm"), quantity(2, "cm")));
    expect(sum.unit).toBe("mm");
    expect(sum.value).toBeCloseTo(23, 12);

    const mixedSum = addQuantities(quantity(3, "mm"), quantity(2, "deg"));
    expect(mixedSum.ok).toBe(false);
    expect(errorOf(mixedSum).code).toBe("dimensionMismatch");
    expect("value" in mixedSum).toBe(false);
  });

  it("tracks dimension powers and rejects higher-order results", () => {
    const square = multiplyQuantities(quantity(3, "mm"), quantity(3, "mm"));
    const squareError = errorOf(square);
    expect(squareError.code).toBe("dimensionMismatch");
    expect(squareError.detail?.reason).toBe("unsupportedUnitPower");
    expect("value" in square).toBe(false);

    const scaled = valueOf(multiplyQuantities(quantity(3, "mm"), quantity(2, "unitless")));
    expect(scaled.value).toBe(6);
    expect(scaled.unit).toBe("mm");

    const ratio = valueOf(divideQuantities(quantity(3, "mm"), quantity(2, "mm")));
    expect(ratio.value).toBe(1.5);
    expect(ratio.unit).toBe("unitless");
    expect(ratio.dimension).toEqual({});

    expect(dimensionIsSupported({ length: 2 })).toBe(false);
    expect(dimensionIsSupported({ length: 1, angle: 1 })).toBe(false);
    expect(dimensionIsSupported({})).toBe(true);
    const checked = checkResultDimension({ length: 3 });
    expect(checked.ok).toBe(false);
    expect(errorOf(checked).detail?.reason).toBe("unsupportedUnitPower");
    expect(dimensionEquals({ length: 1, angle: 0 }, { length: 1 })).toBe(true);
  });
});

// =============================================================================
// 表达式持久形态 / EvalResult / Any
// =============================================================================

describe("persisted expressions and EvalResult", () => {
  it("persists text plus parserVersion and rejects AST persistence", () => {
    const persisted = validatePersistedExpression({
      text: "width * 2",
      parserVersion: 2,
      sourceHash: "abc123",
      expectedDimension: { length: 1 },
      defaultUnit: "mm",
    });
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.text).toBe("width * 2");
      expect(persisted.value.parserVersion).toBe(2);
      expect(persisted.value.expectedDimension).toEqual({ length: 1 });
      expect(persisted.value.defaultUnit).toBe("mm");
    }

    // v1 文本保留 v1 reader，不会被 v2 静默重解释。
    const v1 = validatePersistedExpression({ text: "3 + #a", parserVersion: 1 });
    expect(v1.ok).toBe(true);
    if (v1.ok)
      expect(v1.value.parserVersion).toBe(1);

    const future = errorOf(validatePersistedExpression({ text: "1", parserVersion: 3 }));
    expect(future.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expect(future.detail?.parserVersion).toBe(3);

    const rawAst = errorOf(validatePersistedExpression({
      text: "1",
      parserVersion: 2,
      ast: { type: "number", value: 1 },
    }));
    expect(rawAst.code).toBe("invalidField");
    expect(rawAst.detail?.reason).toBe("astNotPersisted");

    const wrongUnit = errorOf(validatePersistedExpression({
      text: "1",
      parserVersion: 2,
      expectedDimension: { length: 1 },
      defaultUnit: "deg",
    }));
    expect(wrongUnit.code).toBe("dimensionMismatch");

    const tooLong = errorOf(validatePersistedExpression({ text: "x".repeat(1025), parserVersion: 2 }));
    expect(tooLong.code).toBe("lengthLimit");
  });

  it("represents failures explicitly and never falls back to zero", () => {
    const failure = makeEvalFailure({ code: "dimensionMismatch", message: "3mm + 2deg" });
    expect(failure.ok).toBe(false);
    expect("value" in failure).toBe(false);
    expect(numericValueOrNull(failure)).toBeNull();

    const success = makeEvalSuccess(quantity(5, "mm"));
    expect(numericValueOrNull(success)).toBe(5);

    // 失败结果携带 value（哪怕 0）必须被拒收。
    const zeroFallback = errorOf(validateEvalResult({
      ok: false,
      error: { code: "dimensionMismatch", message: "bad" },
      validity: "invalid",
      dependsOn: [],
      revision: "rev-1",
      value: 0,
    }));
    expect(zeroFallback.code).toBe("invalidField");
    expect(zeroFallback.detail?.reason).toBe("valueOnFailedResult");

    // 合法失败结果可持久化/往返。
    const persistedFailure = validateEvalResult({
      ok: false,
      error: { code: "dimensionMismatch", message: "bad" },
      validity: "invalid",
      dependsOn: ["width"],
      revision: "rev-1",
    });
    expect(persistedFailure.ok).toBe(true);
    if (persistedFailure.ok)
      expect(persistedFailure.value.ok).toBe(false);
  });

  it("keeps legacy Any read-only and never numeric", () => {
    const normalized = valueOf(normalizeVariableType("any"));
    expect(normalized).toBe("any-readonly");
    expect(isNumericVariableType("any-readonly")).toBe(false);
    expect(variableTypeDimension("any-readonly")).toBeUndefined();
    expect(numericValueOrNull(createAnyReadonlyValue(42))).toBeNull();

    const rejected = errorOf(validateNumericVariableType("any-readonly"));
    expect(rejected.code).toBe("unsupportedType");
    expect(rejected.detail?.kind).toBe("anyNotNumeric");
    expect(rejected.detail?.reason).toBe("AnyIsNotNumeric");

    const row = validateVariableRow({
      name: "anything",
      type: "any",
      expression: { text: "42", parserVersion: 2 },
      historyPosition: 0,
      paramsVersion: 2,
    });
    expect(row.ok).toBe(true);
    if (row.ok) {
      expect(row.value.type).toBe("any-readonly");
      expect(isNumericVariableType(row.value.type)).toBe(false);
    }
  });

  it("projects legacy Any as an active legacyReadOnly row and keeps the persisted token", () => {
    expect(VARIABLE_ROW_TOMBSTONE_STATES).toEqual(["active", "tombstoned", "legacyUnresolved"]);
    expect(valueOf(validateVariableRowTombstoneState("active"))).toBe("active");
    expect(valueOf(validateVariableRowTombstoneState("tombstoned"))).toBe("tombstoned");
    expect(valueOf(validateVariableRowTombstoneState("legacyUnresolved"))).toBe("legacyUnresolved");

    // legacyReadOnly 是读取/求值投影，不是第四个持久 tombstoneState。
    const fourth = errorOf(validateVariableRowTombstoneState("legacyReadOnly"));
    expect(fourth.code).toBe("invalidField");
    expect(fourth.detail?.reason).toBe("legacyReadOnlyIsProjection");
    expect(errorOf(validateVariableRowTombstoneState("active-ish")).detail?.reason).toBe("unknownTombstoneState");

    const raw = {
      name: "anything",
      type: "any",
      expression: { text: "42", parserVersion: 2 },
      historyPosition: 3,
      paramsVersion: 2,
    };
    const projection = valueOf(projectLegacyAnyRowForRead(raw));
    expect(projection).toMatchObject({
      kind: "any-readonly",
      projection: "legacyReadOnly",
      persistedType: "any",
      tombstoneState: "active",
      numeric: false,
      readable: true,
      name: "anything",
      historyPosition: 3,
      paramsVersion: 2,
    });

    const read = valueOf(validateVariableRow(raw));
    expect(read.type).toBe("any-readonly");
    expect(toPersistedVariableType(read.type)).toBe("any");
    expect(toPersistedVariableType("length")).toBe("length");
    expect(toPersistedVariableType("number")).toBe("number");

    // 内部 any-readonly 是投影，不允许作为持久拼写回写。
    const internal = errorOf(projectLegacyAnyRowForRead({ ...raw, type: "any-readonly" }));
    expect(internal.code).toBe("invalidField");
    expect(internal.detail?.reason).toBe("anyReadonlyNotPersisted");

    const numeric = errorOf(projectLegacyAnyRowForRead({ ...raw, type: "length" }));
    expect(numeric.code).toBe("invalidField");
    expect(numeric.detail?.reason).toBe("notLegacyAny");

    const created = createAnyReadonlyValue(42);
    expect(created).toMatchObject({
      kind: "any-readonly",
      projection: "legacyReadOnly",
      persistedType: "any",
      numeric: false,
      readable: true,
    });
  });

  it("rejects newly authored Any on the v2 write path while legacy reads stay open", () => {
    const raw = {
      name: "anything",
      type: "any",
      expression: { text: "42", parserVersion: 2 },
      historyPosition: 0,
      paramsVersion: 2,
    };
    expect(validateVariableRow(raw).ok).toBe(true);

    // persisted `"any"` reaches the authored-Any write gate…
    const authoredAny = errorOf(validateVariableRowForWrite({ ...raw, type: "any" }));
    expect(authoredAny.code).toBe("unsupportedType");
    expect(authoredAny.detail).toMatchObject({
      kind: "anyNotNumeric",
      reason: "AnyIsNotNumeric",
      field: "variable.type",
    });
    // …while the internal projection token is not a persisted spelling at all.
    const internalToken = errorOf(validateVariableRowForWrite({ ...raw, type: "any-readonly" }));
    expect(internalToken.code).toBe("invalidField");
    expect(internalToken.detail?.reason).toBe("anyReadonlyNotPersisted");

    const authored = valueOf(validateVariableRowForWrite({
      ...raw,
      type: "length",
      expression: { text: "3mm", parserVersion: 2 },
    }));
    expect(authored.type).toBe("length");

    const legacyWrite = errorOf(validateVariableRowForWrite({ ...raw, type: "length", paramsVersion: 1 }));
    expect(legacyWrite.code).toBe("invalidField");
    expect(legacyWrite.detail?.reason).toBe("legacyWritePath");
  });

  it("keeps any-readonly internal and round-trips persisted variable rows through JSON", () => {
    const persisted = {
      kind: "variable",
      id: "row-1",
      name: "anything",
      type: "any",
      expression: { text: "42", parserVersion: 2 },
      historyPosition: 0,
      paramsVersion: 2,
    };

    const parsed = valueOf(parsePersistedVariableRow(JSON.parse(JSON.stringify(persisted))));
    expect(parsed.type).toBe("any-readonly");
    expect(toPersistedVariableType(parsed.type)).toBe("any");

    // Serialize with the persisted token, not the internal projection name.
    const reserialized = valueOf(parsePersistedVariableRow(JSON.parse(JSON.stringify({
      ...persisted,
      type: toPersistedVariableType(parsed.type),
    }))));
    expect(reserialized).toEqual(parsed);

    // The persisted read entry (and its legacy alias) reject the internal token.
    for (const check of [parsePersistedVariableRow, validateVariableRow]) {
      const internal = errorOf(check({ ...persisted, type: "any-readonly" }));
      expect(internal.code).toBe("invalidField");
      expect(internal.detail).toMatchObject({
        field: "variable.type",
        reason: "anyReadonlyNotPersisted",
      });
    }
  });

  it("rejects authored Any ParamValue kinds with the canonical Any error", () => {
    for (const kind of ["any", "any-readonly"] as const) {
      const rejected = errorOf(validateParamValue({ kind, value: 42 }));
      expect(rejected.code).toBe("unsupportedType");
      expect(rejected.detail).toMatchObject({ kind: "anyNotNumeric", reason: "AnyIsNotNumeric" });
    }
  });

  it("validates ParamValue discriminated union", () => {
    const expressionParam = validateParamValue({
      kind: "expression",
      expr: { text: "3mm + 2deg", parserVersion: 2 },
      result: makeEvalFailure({ code: "dimensionMismatch", message: "mixed" }),
    });
    expect(expressionParam.ok).toBe(true);
    if (expressionParam.ok && expressionParam.value.kind === "expression")
      expect(expressionParam.value.result.ok).toBe(false);

    const localIntReference = errorOf(validateParamValue({ kind: "reference", value: 42 }));
    expect(localIntReference.code).toBe("invalidField");

    const opaqueReference = validateParamValue({
      kind: "reference",
      value: { kind: "topology", persistentId: "opaque-1" },
    });
    expect(opaqueReference.ok).toBe(true);

    const unorderedArray = errorOf(validateParamValue({
      kind: "array",
      items: [{ kind: "string", value: "a" }],
    }));
    expect(unorderedArray.code).toBe("invalidField");
    expect(unorderedArray.detail?.reason).toBe("required");

    const toleranceParam = validateParamValue({
      kind: "tolerance",
      value: { precision: "workspace", type: "default" },
    });
    expect(toleranceParam.ok).toBe(true);

    const queryParam = validateParamValue({
      kind: "query",
      value: { queryVersion: 1, query: { kind: "literal", refs: [] } },
    });
    expect(queryParam.ok).toBe(true);

    // 表达式结果的量纲必须匹配 expectedDimension。
    const mismatch = errorOf(validateParamValue({
      kind: "expression",
      expr: { text: "3deg", parserVersion: 2, expectedDimension: { length: 1 } },
      result: makeEvalSuccess(quantity(3, "deg")),
    }));
    expect(mismatch.code).toBe("dimensionMismatch");
  });
});

// =============================================================================
// Discriminator reads are own enumerable data properties (B1-PARAMS-FIX P2-3)
// =============================================================================

describe("prototype-safe discriminator reads", () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).kind;
    delete (Object.prototype as Record<string, unknown>).type;
  });

  it("ignores inherited kind/type pollution", () => {
    (Object.prototype as Record<string, unknown>).kind = "number";
    const param = errorOf(validateParamValue({ value: 1 }));
    expect(param.code).toBe("invalidField");
    expect(param.detail?.field).toBe("param.kind");

    (Object.prototype as Record<string, unknown>).type = "length";
    const row = errorOf(validateVariableRow({
      name: "a",
      expression: { text: "1", parserVersion: 2 },
      historyPosition: 0,
      paramsVersion: 2,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("variable.type");

    delete (Object.prototype as Record<string, unknown>).type;
    (Object.prototype as Record<string, unknown>).type = "default";
    const tolerance = errorOf(validateTolerance({ precision: 2 }));
    expect(tolerance.code).toBe("invalidTolerance");
    expect(tolerance.detail?.field).toBe("type");
  });

  it("rejects accessor and non-enumerable discriminators", () => {
    const accessor: Record<string, unknown> = { value: 1 };
    Object.defineProperty(accessor, "kind", { get: () => "number", enumerable: true, configurable: true });
    const accessorError = errorOf(validateParamValue(accessor));
    expect(accessorError.code).toBe("invalidField");
    expect(accessorError.detail?.reason).toBe("invalidDiscriminator");

    const hidden: Record<string, unknown> = { value: 1 };
    Object.defineProperty(hidden, "kind", { value: "number", enumerable: false, configurable: true });
    const hiddenError = errorOf(validateParamValue(hidden));
    expect(hiddenError.code).toBe("invalidField");
    expect(hiddenError.detail?.reason).toBe("invalidDiscriminator");

    const row: Record<string, unknown> = {
      name: "a",
      expression: { text: "1", parserVersion: 2 },
      historyPosition: 0,
      paramsVersion: 2,
    };
    Object.defineProperty(row, "type", { get: () => "length", enumerable: true, configurable: true });
    const rowError = errorOf(validateVariableRow(row));
    expect(rowError.code).toBe("invalidField");
    expect(rowError.detail?.reason).toBe("invalidDiscriminator");

    // validateFieldSpecs hands any own-kind candidate to validateParamValue.
    const fieldValue: Record<string, unknown> = { value: 1 };
    Object.defineProperty(fieldValue, "kind", { get: () => "number", enumerable: true, configurable: true });
    const fieldError = errorOf(validateFieldSpecs(
      [{ name: "depth", inputKind: "keyboard", valueKind: "length" }],
      { depth: fieldValue },
    ));
    expect(fieldError.code).toBe("invalidField");
    expect(fieldError.detail?.reason).toBe("invalidDiscriminator");
  });

  it("rejects inherited and class-instance (non-plain) inputs", () => {
    const inherited = Object.create({ kind: "number", value: 1 }) as Record<string, unknown>;
    expect(errorOf(validateParamValue(inherited)).code).toBe("invalidField");

    class Param {
      public kind = "number";
      public value = 1;
    }
    expect(errorOf(validateParamValue(new Param())).code).toBe("invalidField");

    class Row {
      public name = "a";
      public type = "length";
      public expression = { text: "1", parserVersion: 2 };
      public historyPosition = 0;
      public paramsVersion = 2;
    }
    expect(errorOf(validateVariableRow(new Row())).code).toBe("invalidField");
  });
});

// =============================================================================
// Required fields are own enumerable data properties (B1-PARAMS-FIX2 P2-3)
// =============================================================================

describe("prototype-safe required field reads", () => {
  const REQUIRED_KEYS = [
    "value", "name", "expression", "historyPosition", "paramsVersion",
    "items", "ordered", "query", "unit",
  ] as const;

  afterEach(() => {
    for (const key of REQUIRED_KEYS)
      delete (Object.prototype as Record<string, unknown>)[key];
  });

  it("requires own ParamValue value/items/ordered fields", () => {
    const numberResult = errorOf(validateParamValue({ kind: "number" }));
    expect(numberResult.code).toBe("nonFinite");
    expect(numberResult.detail?.field).toBe("param.value");

    const booleanResult = errorOf(validateParamValue({ kind: "boolean" }));
    expect(booleanResult.code).toBe("invalidField");
    expect(booleanResult.detail?.field).toBe("param.value");

    // Object.prototype pollution for `items`/`ordered` is treated as missing.
    (Object.prototype as Record<string, unknown>).items = [{ kind: "string", value: "a" }];
    (Object.prototype as Record<string, unknown>).ordered = true;
    const array = errorOf(validateParamValue({ kind: "array" }));
    expect(array.code).toBe("invalidField");
    expect(array.detail?.field).toBe("param.items");
  });

  it("rejects accessor required value instead of invoking the getter", () => {
    const accessor: Record<string, unknown> = { kind: "number" };
    Object.defineProperty(accessor, "value", { get: () => 1, enumerable: true, configurable: true });
    const error = errorOf(validateParamValue(accessor));
    expect(error.code).toBe("invalidField");
    expect(error.detail?.field).toBe("param.value");
  });

  it("ignores inherited variable-row name/expression/historyPosition/paramsVersion", () => {
    const validExpression = { text: "1", parserVersion: 2 };
    (Object.prototype as Record<string, unknown>).name = "polluted";
    let row = errorOf(validateVariableRow({
      type: "length",
      expression: validExpression,
      historyPosition: 0,
      paramsVersion: 2,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("variable.name");
    delete (Object.prototype as Record<string, unknown>).name;

    (Object.prototype as Record<string, unknown>).expression = validExpression;
    row = errorOf(validateVariableRow({
      name: "a",
      type: "length",
      historyPosition: 0,
      paramsVersion: 2,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("variable.expression");
    delete (Object.prototype as Record<string, unknown>).expression;

    (Object.prototype as Record<string, unknown>).historyPosition = 0;
    row = errorOf(validateVariableRow({
      name: "a",
      type: "length",
      expression: validExpression,
      paramsVersion: 2,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("variable.historyPosition");
    delete (Object.prototype as Record<string, unknown>).historyPosition;

    (Object.prototype as Record<string, unknown>).paramsVersion = 2;
    row = errorOf(validateVariableRow({
      name: "a",
      type: "length",
      expression: validExpression,
      historyPosition: 0,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("variable.paramsVersion");
  });

  it("ignores inherited query-variable name/query/historyPosition/paramsVersion", () => {
    const validQuery = { kind: "literal", refs: [] };
    (Object.prototype as Record<string, unknown>).name = "polluted";
    let row = errorOf(validateQueryVariableRow({
      query: validQuery,
      historyPosition: 0,
      paramsVersion: 2,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("queryVariable.name");
    delete (Object.prototype as Record<string, unknown>).name;

    (Object.prototype as Record<string, unknown>).query = validQuery;
    row = errorOf(validateQueryVariableRow({
      name: "q",
      historyPosition: 0,
      paramsVersion: 2,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("queryVariable.query");
    delete (Object.prototype as Record<string, unknown>).query;

    (Object.prototype as Record<string, unknown>).historyPosition = 0;
    row = errorOf(validateQueryVariableRow({
      name: "q",
      query: validQuery,
      paramsVersion: 2,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("queryVariable.historyPosition");
    delete (Object.prototype as Record<string, unknown>).historyPosition;

    (Object.prototype as Record<string, unknown>).paramsVersion = 2;
    row = errorOf(validateQueryVariableRow({
      name: "q",
      query: validQuery,
      historyPosition: 0,
    }));
    expect(row.code).toBe("invalidField");
    expect(row.detail?.field).toBe("queryVariable.paramsVersion");
  });

});

// =============================================================================
// Persisted expression result snapshots (B1-PARAMS-FIX P2-4)
// =============================================================================

describe("validateFieldSpecs expression result freshness", () => {
  const fields: FieldSpec[] = [
    { name: "depth", inputKind: "keyboard", valueKind: "length", unit: "mm" },
  ];

  function forgedSuccess(): unknown {
    return {
      kind: "expression",
      expr: { text: "#width * 2", parserVersion: 2 },
      result: makeEvalSuccess(quantity(12, "mm")),
    };
  }

  it("keeps the legacy default snapshot path, but requireFreshResult rejects it", () => {
    expect(validateFieldSpecs(fields, { depth: forgedSuccess() }).ok).toBe(true);

    const rejected = errorOf(validateFieldSpecs(
      fields,
      { depth: forgedSuccess() },
      { requireFreshResult: true },
    ));
    expect(rejected.code).toBe("invalidSnapshot");
    expect(rejected.detail).toMatchObject({
      field: "depth",
      reason: "freshResultRequired",
    });
  });

  it("requireFreshResult leaves non-expression values untouched", () => {
    expect(validateFieldSpecs(fields, { depth: 12 }, { requireFreshResult: true }).ok).toBe(true);
    expect(validateFieldSpecs(
      fields,
      { depth: { kind: "quantity", value: { value: 12, unit: "mm" } } },
      { requireFreshResult: true },
    ).ok).toBe(true);
    expect(validateFieldSpecs(
      fields,
      { depth: { kind: "number", value: 12, unit: "mm" } },
      { requireFreshResult: true },
    ).ok).toBe(true);
  });

  it("still fails closed on an explicit failed snapshot in either mode", () => {
    const failed: unknown = {
      kind: "expression",
      expr: { text: "1deg", parserVersion: 2 },
      result: makeEvalFailure({ code: "dimensionMismatch", message: "bad" }),
    };
    expect(errorOf(validateFieldSpecs(fields, { depth: failed })).code).toBe("dimensionMismatch");
    expect(errorOf(validateFieldSpecs(
      fields,
      { depth: failed },
      { requireFreshResult: true },
    )).code).toBe("dimensionMismatch");
  });

  // B1-PARAMS-FIX2 P2-2: array items carry nested ParamValues; a forged success
  // snapshot inside an array must not bypass the fresh-result gate.
  const arrayFields: FieldSpec[] = [
    { name: "items", inputKind: "selection", valueKind: "array", ordered: true },
  ];

  it("requireFreshResult recursively rejects expression success snapshots in array items", () => {
    const arrayValue = {
      kind: "array",
      ordered: true,
      items: [
        { kind: "number", value: 1 },
        { kind: "array", ordered: true, items: [forgedSuccess()] },
      ],
    };
    // Legacy default only checks the outer shape.
    expect(validateFieldSpecs(arrayFields, { items: arrayValue }).ok).toBe(true);

    const rejected = errorOf(validateFieldSpecs(
      arrayFields,
      { items: arrayValue },
      { requireFreshResult: true },
    ));
    expect(rejected.code).toBe("invalidSnapshot");
    expect(rejected.detail).toMatchObject({
      field: "items",
      reason: "freshResultRequired",
      path: "items.items[1].items[0]",
    });
  });

  it("requireFreshResult leaves array items without success snapshots untouched", () => {
    for (const arrayValue of [
      { kind: "array", ordered: true, items: [{ kind: "number", value: 1 }] },
      {
        kind: "array",
        ordered: true,
        items: [{ kind: "expression", expr: { text: "1", parserVersion: 2 }, result: makeEvalFailure({ code: "syntax", message: "bad" }) }],
      },
    ]) {
      expect(validateFieldSpecs(arrayFields, { items: arrayValue }, { requireFreshResult: true }).ok).toBe(true);
    }
  });
});

// =============================================================================
// Tolerance
// =============================================================================

describe("shared Tolerance DTO", () => {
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

  it("round-trips all 11 tolerance types", () => {
    expect(TOLERANCE_TYPES).toHaveLength(11);
    for (const type of TOLERANCE_TYPES) {
      const checked = validateTolerance(samples[type]);
      expect(checked.ok, type).toBe(true);
      if (checked.ok)
        expect(checked.value.type).toBe(type);
    }
  });

  it("rejects missing conditional fields (never defaults to zero)", () => {
    const symmetrical = errorOf(validateTolerance({ precision: 2, type: "symmetrical" }));
    expect(symmetrical.code).toBe("invalidTolerance");
    expect(symmetrical.detail?.field).toBe("deviation");
    expect(symmetrical.detail?.reason).toBe("required");

    const deviationMissingLower = errorOf(validateTolerance({
      precision: 2,
      type: "deviation",
      upper: { value: 0.1, unit: "mm" },
    }));
    expect(deviationMissingLower.detail?.field).toBe("lower");
    expect(deviationMissingLower.detail?.reason).toBe("required");

    const bareNumber = errorOf(validateTolerance({
      precision: 2,
      type: "deviation",
      upper: 0.1,
      lower: -0.1,
    }));
    expect(bareNumber.detail?.reason).toBe("quantityRequired");

    const unitsDiffer = errorOf(validateTolerance({
      precision: 2,
      type: "limits",
      upper: { value: 5, unit: "mm" },
      lower: { value: 6, unit: "mm" },
    }));
    expect(unitsDiffer.detail?.reason).toBe("lowerExceedsUpper");

    const unknownKey = errorOf(validateTolerance({ precision: 2, type: "default", deviation: { value: 0, unit: "mm" } }));
    expect(unknownKey.detail?.reason).toBe("unknownField");

    expect(errorOf(validateTolerance({ precision: 7, type: "default" })).detail?.reason).toBe("invalidPrecision");
    expect(errorOf(validateTolerance({ precision: 2, type: "mystery" })).detail?.reason).toBe("unknownType");
  });

  it("enforces fit standard/fitType and conditional hole/shaft classes", () => {
    const missingStandard = errorOf(validateTolerance({
      precision: 2,
      type: "fit",
      fitType: "clearance",
      holeClass: "H7",
      shaftClass: "g6",
    }));
    expect(missingStandard.detail?.field).toBe("standard");
    expect(missingStandard.detail?.reason).toBe("required");

    const missingShaft = errorOf(validateTolerance({
      precision: 2,
      type: "fit",
      standard: "ISO",
      fitType: "clearance",
      holeClass: "H7",
    }));
    expect(missingShaft.detail?.field).toBe("shaftClass");
    expect(missingShaft.detail?.reason).toBe("required");

    const userDefinedOneClass = validateTolerance({
      precision: 2,
      type: "fit",
      standard: "ISO",
      fitType: "userDefined",
      holeClass: "H7",
    });
    expect(userDefinedOneClass.ok).toBe(true);

    const numericOnFit = errorOf(validateTolerance({
      ...(samples.fit as Record<string, unknown>),
      deviation: { value: 0.01, unit: "mm" },
    }));
    expect(numericOnFit.detail?.reason).toBe("notAllowed");

    const fitWithToleranceMissingNumeric = errorOf(validateTolerance({
      precision: 2,
      type: "fitWithTolerance",
      standard: "ISO",
      fitType: "transition",
      holeClass: "H7",
      shaftClass: "k6",
    }));
    expect(fitWithToleranceMissingNumeric.detail?.field).toBe("deviation");
    expect(fitWithToleranceMissingNumeric.detail?.reason).toBe("required");

    const toleranceOnlyWithClass = errorOf(validateTolerance({
      precision: 2,
      type: "fitToleranceOnly",
      standard: "ISO",
      fitType: "userDefined",
      holeClass: "H7",
      deviation: { value: 0.01, unit: "mm" },
    }));
    expect(toleranceOnlyWithClass.detail?.reason).toBe("notAllowed");

    const toleranceOnlyMissingNumeric = errorOf(validateTolerance({
      precision: 2,
      type: "fitToleranceOnly",
      standard: "ISO",
      fitType: "userDefined",
    }));
    expect(toleranceOnlyMissingNumeric.detail?.field).toBe("deviation");
    expect(toleranceOnlyMissingNumeric.detail?.reason).toBe("required");

    const badStandard = errorOf(validateTolerance({
      precision: 2,
      type: "fit",
      standard: "DIN",
      fitType: "clearance",
      holeClass: "H7",
      shaftClass: "g6",
    }));
    expect(badStandard.detail?.reason).toBe("invalidStandard");

    const badFitType = errorOf(validateTolerance({
      precision: 2,
      type: "fit",
      standard: "ISO",
      fitType: "press" as ToleranceFitType,
      holeClass: "H7",
      shaftClass: "g6",
    }));
    expect(badFitType.detail?.reason).toBe("invalidFitType");
  });

  it("applies the per-dimension tolerance applicability matrix", () => {
    const simple = valueOf(validateTolerance({ precision: "workspace", type: "default" }));
    expect(validateToleranceApplicability(simple, "sketch-linear-dimension").ok).toBe(true);
    expect(TOLERANCE_DIMENSION_APPLICABILITY["arc-length"]).toBe(false);

    const arcLength = errorOf(validateToleranceApplicability(simple, "arc-length"));
    expect(arcLength.code).toBe("toleranceNotApplicable");

    const unknown = errorOf(validateToleranceApplicability(simple, "hole-callout"));
    expect(unknown.code).toBe("unsupportedDimensionKind");
  });
});

// =============================================================================
// 建模公差 vs solver/kernel 收敛容差
// =============================================================================

describe("modeling tolerance separation", () => {
  it("validates convergence tolerances with their own kind/unit semantics", () => {
    const solverLength = validateConvergenceTolerance({ kind: "solverLengthTolerance", value: 1e-6, unit: "mm" });
    expect(solverLength.ok).toBe(true);

    const wrongExpectedKind = errorOf(validateConvergenceTolerance(
      { kind: "solverAngleTolerance", value: 1e-6, unit: "deg" },
      "solverLengthTolerance",
    ));
    expect(wrongExpectedKind.code).toBe("toleranceSemanticsMismatch");

    const wrongUnit = errorOf(validateConvergenceTolerance({ kind: "solverLengthTolerance", value: 1e-6, unit: "deg" }));
    expect(wrongUnit.code).toBe("toleranceSemanticsMismatch");

    const nonPositive = errorOf(validateConvergenceTolerance({ kind: "kernelTolerance", value: 0, unit: "mm" }));
    expect(nonPositive.code).toBe("invalidSolverTolerance");
  });

  it("rejects cross-semantics inputs in both directions", () => {
    const modelingAsSolver = errorOf(validateConvergenceTolerance(
      { precision: 2, type: "symmetrical", deviation: { value: 0.1, unit: "mm" } },
      "solverLengthTolerance",
    ));
    expect(modelingAsSolver.code).toBe("modelingToleranceInSolver");

    const solverAsModeling = errorOf(buildToleranceKeyComponents({
      modelingTolerance: { kind: "kernelTolerance", value: 1e-6, unit: "mm" },
    }));
    expect(solverAsModeling.code).toBe("solverToleranceInModeling");

    const modelingInSolverSlot = errorOf(buildToleranceKeyComponents({
      solverLengthTolerance: { precision: 2, type: "default" },
    }));
    expect(modelingInSolverSlot.code).toBe("modelingToleranceInSolver");
  });

  it("keeps separately named key components with no unqualified tolerance field", () => {
    const components = valueOf(buildToleranceKeyComponents({
      modelingTolerance: { precision: 2, type: "default" },
      solverLengthTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" },
    }));
    expect(components.modelingToleranceDigest).toMatch(/^[0-9a-f]{16}$/);
    expect(components.solverLengthTolerance?.kind).toBe("solverLengthTolerance");
    expect(components.solverLengthTolerance?.unit).toBe("mm");
    expect(components.solverAngleTolerance).toBeNull();
    expect(components.kernelTolerance).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(components, "tolerance")).toBe(false);

    const same = valueOf(buildToleranceKeyComponents({
      modelingTolerance: { precision: 2, type: "default" },
    }));
    expect(same.modelingToleranceDigest).toBe(components.modelingToleranceDigest);

    const different = valueOf(buildToleranceKeyComponents({
      modelingTolerance: { precision: 3, type: "default" },
    }));
    expect(different.modelingToleranceDigest).not.toBe(components.modelingToleranceDigest);
  });
});

// =============================================================================
// 字段元数据：条件必填 / 互斥 / 单位 / ordered / tolerance
// =============================================================================

describe("field metadata validation", () => {
  const fields: FieldSpec[] = [
    { name: "endBound", label: "End", inputKind: "list", valueKind: "enum" },
    {
      name: "depth",
      label: "Depth",
      inputKind: "keyboard",
      valueKind: "length",
      unit: "mm",
      conditional: [{ field: "endBound", op: "eq", value: "blind", effect: "required" }],
    },
    {
      name: "throughAll",
      label: "Through all",
      inputKind: "toggle",
      valueKind: "boolean",
      mutex: [["throughAll", "depth"]],
    },
  ];

  it("validates specs and enforces conditional required fields", () => {
    expect(validateFieldSpecs(fields).ok).toBe(true);

    const missingDepth = errorOf(validateFieldSpecs(fields, { endBound: "blind" }));
    expect(missingDepth.code).toBe("conditionalRequired");
    expect(missingDepth.detail?.field).toBe("depth");

    const satisfied = validateFieldSpecs(fields, {
      endBound: "blind",
      depth: { kind: "quantity", value: { value: 12, unit: "mm" } },
    });
    expect(satisfied.ok).toBe(true);

    const notTriggered = validateFieldSpecs(fields, { endBound: "through", throughAll: true });
    expect(notTriggered.ok).toBe(true);
  });

  it("enforces mutex groups", () => {
    const violation = errorOf(validateFieldSpecs(fields, {
      endBound: "through",
      throughAll: true,
      depth: 5,
    }));
    expect(violation.code).toBe("mutexViolation");
    expect(violation.detail?.fields).toEqual(["throughAll", "depth"]);
  });

  it("validates unit/dimension/min/max/ordered metadata", () => {
    const unitMismatch = errorOf(validateFieldSpecs([
      { name: "depth", inputKind: "keyboard", valueKind: "length", unit: "deg" },
    ]));
    expect(unitMismatch.code).toBe("fieldDimensionMismatch");

    const dimensionMismatch = errorOf(validateFieldSpecs([
      { name: "depth", inputKind: "keyboard", valueKind: "length", dimension: { angle: 1 } },
    ]));
    expect(dimensionMismatch.code).toBe("fieldDimensionMismatch");

    const minMismatch = errorOf(validateFieldSpecs([
      {
        name: "depth",
        inputKind: "keyboard",
        valueKind: "length",
        unit: "mm",
        min: { value: 1, unit: "deg", dimension: { angle: 1 } },
        max: { value: 2, unit: "mm", dimension: { length: 1 } },
      },
    ]));
    expect(minMismatch.code).toBe("fieldDimensionMismatch");

    const minGreaterThanMax = errorOf(validateFieldSpecs([
      {
        name: "depth",
        inputKind: "keyboard",
        valueKind: "length",
        unit: "mm",
        min: { value: 10, unit: "mm", dimension: { length: 1 } },
        max: { value: 5, unit: "mm", dimension: { length: 1 } },
      },
    ]));
    expect(minGreaterThanMax.code).toBe("invalidField");
    expect(minGreaterThanMax.detail?.reason).toBe("minGreaterThanMax");

    const arrayMissingOrdered = errorOf(validateFieldSpecs([
      { name: "items", inputKind: "selection", valueKind: "array" },
    ]));
    expect(arrayMissingOrdered.code).toBe("invalidField");
    expect(arrayMissingOrdered.detail?.reason).toBe("orderedRequired");

    const orderedOnNonArray = errorOf(validateFieldSpecs([
      { name: "flag", inputKind: "toggle", valueKind: "boolean", ordered: true },
    ]));
    expect(orderedOnNonArray.code).toBe("invalidField");
    expect(orderedOnNonArray.detail?.reason).toBe("orderedNotAllowed");

    const orderedArray = validateFieldSpecs([
      { name: "items", inputKind: "selection", valueKind: "array", ordered: true },
    ]);
    expect(orderedArray.ok).toBe(true);

    const belowMin = errorOf(validateFieldSpecs([
      { name: "depth", inputKind: "keyboard", valueKind: "length", unit: "mm", min: { value: 2, unit: "mm", dimension: { length: 1 } } },
    ], { depth: 1 }));
    expect(belowMin.code).toBe("invalidField");
    expect(belowMin.detail?.reason).toBe("belowMin");

    // 未知字段在 v2 表单上拒绝（不静默 strip）。
    const unknownField = errorOf(validateFieldSpecs(fields, { endBound: "through", extra: 1 }));
    expect(unknownField.code).toBe("unknownField");
  });

  it("enforces tolerance field applicability", () => {
    const notApplicableField: FieldSpec = {
      name: "fit",
      inputKind: "keyboard",
      valueKind: "tolerance",
      tolerance: { applicable: false },
    };
    const notApplicable = errorOf(validateFieldSpecs([notApplicableField], {
      fit: { kind: "tolerance", value: { precision: 2, type: "default" } },
    }));
    expect(notApplicable.code).toBe("toleranceNotApplicable");

    const arcLengthField: FieldSpec = {
      name: "fit",
      inputKind: "keyboard",
      valueKind: "tolerance",
      tolerance: { applicable: true, dimensionKind: "arc-length" },
    };
    const arcLength = errorOf(validateFieldSpecs([arcLengthField], {
      fit: { kind: "tolerance", value: { precision: 2, type: "default" } },
    }));
    expect(arcLength.code).toBe("toleranceNotApplicable");

    const linearField: FieldSpec = {
      name: "fit",
      inputKind: "keyboard",
      valueKind: "tolerance",
      tolerance: { applicable: true, dimensionKind: "sketch-linear-dimension" },
    };
    const linear = validateFieldSpecs([linearField], {
      fit: { kind: "tolerance", value: { precision: 2, type: "symmetrical", deviation: { value: 0.1, unit: "mm" } } },
    });
    expect(linear.ok).toBe(true);
  });
});

// =============================================================================
// 查询变量行（不透明 QuerySpec，无 query 模块循环依赖）
// =============================================================================

describe("query variable rows", () => {
  it("accepts the minimal opaque row shape", () => {
    const row = validateQueryVariableRow({
      name: "faces",
      query: { kind: "literal", refs: [{ kind: "face", id: "f1" }] },
      historyPosition: 3,
      paramsVersion: 2,
    });
    expect(row.ok).toBe(true);
    if (row.ok) {
      expect(row.value.name).toBe("faces");
      expect(row.value.historyPosition).toBe(3);
      expect(row.value.paramsVersion).toBe(2);
      // 查询保持不透明：本模块不解析/展开它。
      expect(row.value.query.kind).toBe("literal");
    }
  });

  it("rejects invalid names, queries, positions and versions", () => {
    const invalidName = errorOf(validateQueryVariableRow({
      name: "2faces",
      query: { kind: "literal" },
      historyPosition: 0,
      paramsVersion: 2,
    }));
    expect(invalidName.code).toBe("invalidName");

    const invalidQuery = errorOf(validateQueryVariableRow({
      name: "faces",
      query: {},
      historyPosition: 0,
      paramsVersion: 2,
    }));
    expect(invalidQuery.code).toBe("invalidQuery");

    const invalidPosition = errorOf(validateQueryVariableRow({
      name: "faces",
      query: { kind: "literal" },
      historyPosition: -1,
      paramsVersion: 2,
    }));
    expect(invalidPosition.code).toBe("invalidField");

    const futureVersion = errorOf(validateQueryVariableRow({
      name: "faces",
      query: { kind: "literal" },
      historyPosition: 0,
      paramsVersion: 3,
    }));
    expect(futureVersion.code).toBe("PARAMS_VERSION_UNSUPPORTED");
  });
});

// =============================================================================
// P-2..P-8 未批准路径 fail-closed（B1-PARAMS-SHARED）
// =============================================================================

describe("unapproved P-2..P-8 parameter shapes stay fail-closed", () => {
  it("rejects unapproved persistent-expression shapes and parser versions (P-2)", () => {
    for (const key of ["ast", "astJson", "exprWithUnits", "chained", "sourceHashV2"]) {
      const rejected = errorOf(validatePersistedExpression({
        text: "1",
        parserVersion: 2,
        [key]: {},
      }));
      expect(rejected.code).toBe("invalidField");
    }

    const future = errorOf(validatePersistedExpression({ text: "1", parserVersion: 3 }));
    expect(future.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expect(future.detail?.parserVersion).toBe(3);
  });

  it("rejects unapproved variable history/version fields (P-3/P-4)", () => {
    const base = {
      name: "a",
      type: "length",
      expression: { text: "1mm", parserVersion: 2 },
      historyPosition: 0,
      paramsVersion: 2,
    };
    for (const key of [
      "variableKind",
      "positionGroup",
      "tombstoneState",
      "documentParamsVersion",
      "objectParamsVersion",
      "objectKind",
    ]) {
      const rejected = errorOf(validateVariableRow({ ...base, [key]: "x" }));
      expect(rejected.code).toBe("invalidField");
    }

    const future = errorOf(validateVariableRow({ ...base, paramsVersion: 3 }));
    expect(future.code).toBe("PARAMS_VERSION_UNSUPPORTED");
  });

  it("keeps the frozen Tolerance matrix and rejects unapproved tolerance fields (P-5)", () => {
    const extraField = errorOf(validateTolerance({
      precision: 2,
      type: "default",
      workspacePrecision: 4,
    }));
    expect(extraField.code).toBe("invalidTolerance");

    const unknownType = errorOf(validateTolerance({ precision: "workspace", type: "contact" }));
    expect(unknownType.code).toBe("invalidTolerance");

    // 建模 Tolerance 不得作为 solver/kernel 收敛容差（ADR-0020 边界）。
    const fedToSolver = errorOf(validateConvergenceTolerance({
      precision: 2,
      type: "default",
    }, "solverLengthTolerance"));
    expect(fedToSolver.code).toBe("modelingToleranceInSolver");
  });

  it("rejects unapproved FieldSpec propagation metadata (P-8)", () => {
    const rejected = errorOf(validateFieldSpecs([{
      name: "faces",
      inputKind: "selection",
      valueKind: "reference",
      propagation: [],
    } as unknown as FieldSpec]));
    expect(rejected.code).toBe("invalidField");
    expect(rejected.detail?.reason).toBe("unknownField");
  });

  it("keeps units closed instead of delegating to @itwin/core-quantity (P-6)", () => {
    const unknownUnit = errorOf(createQuantity(1, "furlong"));
    expect(unknownUnit.code).toBe("unknownUnit");
  });
});

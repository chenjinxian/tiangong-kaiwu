#!/usr/bin/env node
/**
 * Executable MAP-I17 parameter / units / expression / tolerance harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/params/units.json` and executes every declared case exactly
 * once against the synthetic reference model in `lib/param-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Each
 * handler performs real behavioral checks; negative cases exercise the
 * forbidden path and prove it fails closed (no zero fallback, no dimension
 * dropping, no future variable search, no silent snapshot rewrite, no guessed
 * tolerance fields, no modeling tolerance used as solver convergence input).
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-params.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Param from "./lib/param-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "params", "units.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

const R1 = "params-r1";
const R2 = "params-r2";
const R3 = "params-r3";
const EPS = Param.NUMERIC_EPSILON;

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);
const q = (value, unit) => Param.makeQuantity(value, unit).quantity;
const variableRow = (id, name, type, expression, historyPosition) => ({
  id,
  name,
  type,
  expression,
  historyPosition,
});
const queryVariableRow = (id, name, historyPosition, paramsVersion, query) => ({
  id,
  kind: "queryVariable",
  name,
  historyPosition,
  paramsVersion,
  query,
});
const ref = (kind, id) => ({ kind, id });
const UNSUPPORTED_CODES = new Set(["unsupportedType", "unsupportedDimensionKind", "unsupported"]);

function outcomeOf(result) {
  if (!result || typeof result !== "object") return "missing";
  if (result.ok === true) return "exact-target";
  if (UNSUPPORTED_CODES.has(result.error?.code)) return "unsupported";
  return "fail-closed";
}

// ---------------------------------------------------------------------------
// Case API: every evaluation is recorded so cross-case invariants can scan it.
// ---------------------------------------------------------------------------

function makeCaseRecord(meta) {
  return {
    id: meta.id,
    kind: meta.kind,
    negative: meta.negative,
    expectedOutcome: meta.expectedOutcome,
    checks: [],
    observations: [],
    executions: 0,
    primary: null,
  };
}

function makeApi(rec) {
  return {
    rec,
    check(name, ok, detail) {
      const entry = { name, ok: Boolean(ok) };
      if (detail !== undefined) entry.detail = String(detail);
      rec.checks.push(entry);
      return entry.ok;
    },
    observe(result) {
      rec.observations.push(result);
      return result;
    },
    primary(result) {
      rec.primary = result;
      rec.observations.push(result);
      return result;
    },
    evalExpr(source, options = {}) {
      const result = Param.evaluateExpression(source, {
        revision: R1,
        historyPosition: 20,
        ...options,
      });
      rec.observations.push(result);
      return result;
    },
    tolerance(tolerance) {
      const result = Param.validateTolerance(tolerance);
      rec.observations.push(result);
      return result;
    },
  };
}

function expectQuantity(api, label, result, { value, unit, dimension }) {
  api.check(`${label}: ok`, result?.ok === true, `ok=${result?.ok} error=${result?.error?.code ?? ""}`);
  if (result?.ok !== true) return;
  api.check(`${label}: unit ${unit}`, result.value.unit === unit, result.value.unit);
  api.check(
    `${label}: numeric target ${value} within ${EPS}`,
    Param.numericEqual(result.value.value, value),
    String(result.value.value),
  );
  api.check(
    `${label}: dimension ${dimension}`,
    Param.dimensionLabel(result.value.dimension) === dimension,
    Param.dimensionLabel(result.value.dimension),
  );
}

function expectFail(api, label, result, { code, validity, field } = {}) {
  api.check(`${label}: ok is false`, result?.ok === false, `ok=${result?.ok}`);
  if (code !== undefined) {
    api.check(`${label}: error code ${code}`, result?.error?.code === code, result?.error?.code ?? "<none>");
  }
  if (validity !== undefined) {
    api.check(`${label}: validity ${validity}`, result?.validity === validity, result?.validity ?? "<none>");
  }
  if (field !== undefined) {
    api.check(
      `${label}: conditional field ${field}`,
      result?.error?.details?.field === field,
      JSON.stringify(result?.error?.details?.field ?? null),
    );
  }
  api.check(`${label}: no numeric value property`, !hasOwn(result, "value"), JSON.stringify(result?.value ?? null));
}

// ---------------------------------------------------------------------------
// Fixture case handlers (one per case ID, each invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: same-dimension addition with declared unit conversion.
  "params-unit-addition"(api) {
    const sum = api.evalExpr("3mm + 2mm", { revision: R1 });
    expectQuantity(api, "unit addition", sum, { value: 5, unit: "mm", dimension: "length" });

    const converted = api.observe(Param.convertQuantity(sum.value, "cm"));
    api.check("unit addition: 5mm converts to 0.5cm", converted.ok && Param.numericEqual(converted.quantity.value, 0.5), JSON.stringify(converted));

    const mixedUnits = api.evalExpr("3mm + 0.2cm", { revision: R1 });
    expectQuantity(api, "unit addition mixed units", mixedUnits, { value: 5, unit: "mm", dimension: "length" });

    const inches = api.evalExpr("0mm + 1in", { revision: R1 });
    expectQuantity(api, "unit addition inch declaration", inches, { value: 25.4, unit: "mm", dimension: "length" });
    const backToInches = api.observe(Param.convertQuantity(inches.value, "in"));
    api.check(
      "unit addition: 25.4mm round-trips to 1in",
      backToInches.ok && Param.numericEqual(backToInches.quantity.value, 1),
      JSON.stringify(backToInches),
    );

    api.primary(sum);
  },

  // Negative: mixed dimensions are a structured dimensionMismatch, never a number.
  "params-mixed-dimension"(api) {
    const mixed = api.evalExpr("3mm + 2deg", { revision: R1 });
    expectFail(api, "mixed dimension", mixed, { code: "dimensionMismatch", validity: "invalid" });
    api.check(
      "mixed dimension: error names both dimensions",
      mixed.error?.details?.leftDimension === "length" && mixed.error?.details?.rightDimension === "angle",
      JSON.stringify(mixed.error?.details ?? {}),
    );

    const reversed = api.evalExpr("2deg + 3mm", { revision: R1 });
    expectFail(api, "mixed dimension reversed", reversed, { code: "dimensionMismatch", validity: "invalid" });
    api.check("mixed dimension: no zero coercion", Param.numericValueOrNull(mixed) === null, String(Param.numericValueOrNull(mixed)));

    api.primary(mixed);
  },

  // Negative: length*length produces an unsupported second-order unit.
  "params-square-unit-product"(api) {
    const square = api.evalExpr("3mm * 3mm", { revision: R1 });
    expectFail(api, "square unit product", square, { code: "dimensionMismatch", validity: "invalid" });
    api.check(
      "square unit product: no unit exponent dropping",
      square.error?.details?.reason === "unsupportedUnitPower" && square.error?.details?.dimensionLabel === "length^2",
      JSON.stringify(square.error?.details ?? {}),
    );

    const power = api.evalExpr("3mm ^ 2", { revision: R1 });
    expectFail(api, "unit power", power, { code: "dimensionMismatch", validity: "invalid" });

    const mixedProduct = api.evalExpr("3mm * 3deg", { revision: R1 });
    expectFail(api, "mixed-dimension product", mixedProduct, { code: "dimensionMismatch", validity: "invalid" });

    const scalarControl = api.evalExpr("3mm * 3", { revision: R1 });
    expectQuantity(api, "scalar multiplication control", scalarControl, { value: 9, unit: "mm", dimension: "length" });

    api.primary(square);
  },

  // Positive: trig arguments use the degree convention; sin(30) = 0.5.
  "params-trig-degrees"(api) {
    const sin30 = api.evalExpr("sin(30)", { revision: R1 });
    expectQuantity(api, "sin(30)", sin30, { value: 0.5, unit: "unitless", dimension: "dimensionless" });
    api.check(
      "sin(30): declared numeric comparison semantics accept 0.5",
      sin30.ok && Param.numericEqual(sin30.value.value, 0.5) && Math.abs(sin30.value.value - 0.5) <= EPS,
      String(sin30.value?.value),
    );

    const explicitDegrees = api.evalExpr("sin(30deg)", { revision: R1 });
    expectQuantity(api, "sin(30deg)", explicitDegrees, { value: 0.5, unit: "unitless", dimension: "dimensionless" });

    const cos60 = api.evalExpr("cos(60)", { revision: R1 });
    expectQuantity(api, "cos(60)", cos60, { value: 0.5, unit: "unitless", dimension: "dimensionless" });

    const tan45 = api.evalExpr("tan(45)", { revision: R1 });
    expectQuantity(api, "tan(45)", tan45, { value: 1, unit: "unitless", dimension: "dimensionless" });

    api.primary(sin30);
  },

  // Negative: a radians-assuming evaluator is rejected, not accepted as 0.5.
  "params-trig-radian-assumption"(api) {
    const degree = api.evalExpr("sin(30)", { revision: R1 });
    expectQuantity(api, "degree convention control", degree, { value: 0.5, unit: "unitless", dimension: "dimensionless" });

    const radians = api.evalExpr("sin(30)", { revision: R1, trigConvention: "radians" });
    expectFail(api, "radian assumption", radians, { code: "invalidTrigConvention", validity: "invalid" });
    api.check(
      "radian assumption: evaluator exposes no radians value",
      Param.numericValueOrNull(radians) === null,
      String(Param.numericValueOrNull(radians)),
    );

    const jsRadians = Math.sin(30);
    api.check(
      "radian assumption: Math.sin(30) is observably not 0.5",
      !Param.numericEqual(jsRadians, 0.5),
      String(jsRadians),
    );
    api.check(
      "radian assumption: degree evaluator differs from the radian result",
      degree.ok && Math.abs(degree.value.value - jsRadians) > EPS,
      `${degree.value?.value} vs ${jsRadians}`,
    );

    api.primary(radians);
  },

  // Positive: division yields dimensionless; scalar multiplication keeps length.
  "params-result-dimension"(api) {
    const ratio = api.evalExpr("3mm/2mm", { revision: R1 });
    expectQuantity(api, "result dimension ratio", ratio, { value: 1.5, unit: "unitless", dimension: "dimensionless" });

    const scaled = api.evalExpr("3mm*2", { revision: R1 });
    expectQuantity(api, "result dimension scalar product", scaled, { value: 6, unit: "mm", dimension: "length" });

    const divided = api.evalExpr("6mm/2", { revision: R1 });
    expectQuantity(api, "result dimension scalar division", divided, { value: 3, unit: "mm", dimension: "length" });

    api.check(
      "result dimension: first-order length is not collapsed to a bare number",
      scaled.ok && scaled.value.unit === "mm" && Param.dimensionLabel(scaled.value.dimension) === "length",
      JSON.stringify(scaled.value ?? {}),
    );

    api.primary(ratio);
  },

  // Negative: length^2 / length^3 / inverse units fail closed without exponent loss.
  "params-result-higher-order"(api) {
    const square = api.evalExpr("9mm*9mm", { revision: R1 });
    expectFail(api, "higher-order square", square, { code: "dimensionMismatch", validity: "invalid" });

    const cube = api.evalExpr("(3mm)^3", { revision: R1 });
    expectFail(api, "higher-order cube", cube, { code: "dimensionMismatch", validity: "invalid" });
    api.check(
      "higher-order cube: reports length^3 rather than dropping the exponent",
      cube.error?.details?.dimensionLabel === "length^3",
      JSON.stringify(cube.error?.details ?? {}),
    );

    const mixedProduct = api.evalExpr("3mm*3deg", { revision: R1 });
    expectFail(api, "higher-order mixed product", mixedProduct, { code: "dimensionMismatch", validity: "invalid" });

    const inverse = api.evalExpr("1/3mm", { revision: R1 });
    expectFail(api, "higher-order inverse unit", inverse, { code: "dimensionMismatch", validity: "invalid" });
    api.check(
      "higher-order inverse: reports length^-1",
      inverse.error?.details?.dimensionLabel === "length^-1",
      JSON.stringify(inverse.error?.details ?? {}),
    );

    const control = api.evalExpr("3mm/3mm", { revision: R1 });
    expectQuantity(api, "higher-order dimensionless control", control, { value: 1, unit: "unitless", dimension: "dimensionless" });

    api.primary(square);
  },

  // Positive: expression intent and evaluated snapshots stay separately addressable.
  "params-expression-snapshot-separation"(api) {
    const width1 = [variableRow("var-w1", "width", "length", "1mm", 1)];
    const created = Param.createExpressionSnapshot({
      expression: "width * 2",
      variables: width1,
      historyPosition: 2,
      revision: R1,
    });
    api.observe(created.result);
    api.check("snapshot: created ok", created.ok === true, created.error?.message ?? "");
    expectQuantity(api, "snapshot initial value", created.result, { value: 2, unit: "mm", dimension: "length" });
    api.check("snapshot: preserves expression intent", created.snapshot?.expression === "width * 2", created.snapshot?.expression);
    api.check("snapshot: source revision recorded", created.snapshot?.revision === R1, created.snapshot?.revision);
    api.check(
      "snapshot: variable resolution recorded",
      Param.quantityEquivalent(created.snapshot?.variableResolution?.width?.quantity, q(1, "mm")),
      JSON.stringify(created.snapshot?.variableResolution ?? {}),
    );
    api.check(
      "snapshot: deterministic snapshot id",
      /^[0-9a-f]{64}$/.test(created.snapshot?.snapshotId ?? ""),
      created.snapshot?.snapshotId ?? "",
    );
    api.check(
      "snapshot: immutable expression AST intent is recorded",
      created.snapshot?.intent?.ast?.type === "binary" && Object.isFrozen(created.snapshot?.intent?.ast),
      JSON.stringify(created.snapshot?.intent ?? {}),
    );
    const repeat = Param.createExpressionSnapshot({
      expression: "width * 2",
      variables: width1,
      historyPosition: 2,
      revision: R1,
    });
    api.check(
      "snapshot: identical inputs produce the same snapshot id",
      created.snapshot?.snapshotId === repeat.snapshot?.snapshotId,
      `${created.snapshot?.snapshotId} vs ${repeat.snapshot?.snapshotId}`,
    );

    const width3 = [variableRow("var-w2", "width", "length", "3mm", 1)];
    const revised = Param.reviseExpressionSnapshot(created.snapshot, {
      expression: "width * 3",
      variables: width3,
      historyPosition: 4,
      revision: R2,
    });
    api.observe(revised.result);
    expectQuantity(api, "snapshot revised value", revised.result, { value: 9, unit: "mm", dimension: "length" });
    api.check("snapshot revised: new revision", revised.snapshot?.revision === R2, revised.snapshot?.revision);
    api.check("snapshot revised: expression updated", revised.snapshot?.expression === "width * 3", revised.snapshot?.expression);
    api.check(
      "snapshot revised: new snapshot id",
      revised.snapshot?.snapshotId !== created.snapshot?.snapshotId,
      `${created.snapshot?.snapshotId} -> ${revised.snapshot?.snapshotId}`,
    );
    api.check(
      "snapshot revised: previous snapshot linked",
      revised.previousSnapshotId === created.snapshot?.snapshotId,
      String(revised.previousSnapshotId),
    );

    api.check(
      "snapshot separation: historical expression unchanged",
      created.snapshot?.expression === "width * 2",
      created.snapshot?.expression,
    );
    api.check(
      "snapshot separation: historical value unchanged",
      Param.quantityEquivalent(created.snapshot?.result?.value, q(2, "mm")),
      JSON.stringify(created.snapshot?.result?.value ?? {}),
    );
    api.check(
      "snapshot separation: historical variable resolution unchanged",
      Param.quantityEquivalent(created.snapshot?.variableResolution?.width?.quantity, q(1, "mm")),
      JSON.stringify(created.snapshot?.variableResolution ?? {}),
    );

    const width4 = [variableRow("var-w3", "width", "length", "4mm", 1)];
    const revisedAgain = Param.reviseExpressionSnapshot(revised.snapshot, {
      expression: "width * 3",
      variables: width4,
      historyPosition: 6,
      revision: R3,
    });
    api.observe(revisedAgain.result);
    expectQuantity(api, "snapshot second revision value", revisedAgain.result, { value: 12, unit: "mm", dimension: "length" });
    api.check(
      "snapshot separation: middle snapshot still holds 9mm",
      Param.quantityEquivalent(revised.snapshot?.result?.value, q(9, "mm")),
      JSON.stringify(revised.snapshot?.result?.value ?? {}),
    );

    api.primary(revisedAgain.result);
  },

  // Negative: reopening a historical snapshot under a different scope is stale.
  "params-snapshot-rewrite"(api) {
    const width1 = [variableRow("var-sw1", "width", "length", "1mm", 1)];
    const created = Param.createExpressionSnapshot({
      expression: "width * 2",
      variables: width1,
      historyPosition: 2,
      revision: R1,
    });
    api.observe(created.result);
    api.check("snapshot rewrite: baseline ok", created.ok === true, created.error?.message ?? "");

    const width3 = [variableRow("var-sw2", "width", "length", "3mm", 1)];
    const reopened = api.observe(
      Param.reopenExpressionSnapshot(created.snapshot, {
        variables: width3,
        historyPosition: 2,
        revision: R1,
      }),
    );
    expectFail(api, "snapshot rewrite", reopened, { code: "snapshotRewrite", validity: "stale" });
    api.check(
      "snapshot rewrite: historical value is not silently replaced",
      Param.quantityEquivalent(created.snapshot?.result?.value, q(2, "mm")),
      JSON.stringify(created.snapshot?.result?.value ?? {}),
    );
    api.check(
      "snapshot rewrite: historical variable resolution retained",
      Param.quantityEquivalent(created.snapshot?.variableResolution?.width?.quantity, q(1, "mm")),
      JSON.stringify(created.snapshot?.variableResolution ?? {}),
    );

    const crossRevision = api.observe(
      Param.reopenExpressionSnapshot(created.snapshot, {
        variables: width3,
        revision: R2,
      }),
    );
    expectFail(api, "snapshot cross-revision reopen", crossRevision, {
      code: "explicitRevisionRequired",
      validity: "stale",
    });

    const revised = Param.reviseExpressionSnapshot(created.snapshot, {
      variables: width3,
      historyPosition: 3,
      revision: R2,
    });
    api.observe(revised.result);
    expectQuantity(api, "snapshot explicit revision", revised.result, { value: 6, unit: "mm", dimension: "length" });
    api.check(
      "snapshot rewrite: explicit new revision changes value",
      revised.ok === true && revised.snapshot?.snapshotId !== created.snapshot?.snapshotId,
      String(revised.snapshot?.snapshotId),
    );
    api.check(
      "snapshot rewrite: original snapshot still addressable at 2mm",
      Param.quantityEquivalent(created.snapshot?.result?.value, q(2, "mm")),
      JSON.stringify(created.snapshot?.result?.value ?? {}),
    );

    api.primary(reopened);
  },

  // Negative: every EvalResult failure is structured, invalid/stale, and valueless.
  "params-evalresult-ok-false"(api) {
    const cycleRows = [
      variableRow("eval-a", "A", "length", "B + 1mm", 3),
      variableRow("eval-b", "B", "length", "A + 1mm", 3),
    ];
    const duplicateRows = [
      variableRow("eval-d1", "Width", "length", "10mm", 1),
      variableRow("eval-d2", "Width", "length", "20mm", 2),
    ];
    const failures = [
      ["empty", api.evalExpr("", { revision: R1 })],
      ["syntax", api.evalExpr("3 +", { revision: R1 })],
      ["unknownVariable", api.evalExpr("missing + 1mm", { revision: R1 })],
      ["cycle", api.evalExpr("A", { variables: cycleRows, historyPosition: 3, revision: R1 })],
      ["duplicateName", api.evalExpr("Width", { variables: duplicateRows, historyPosition: 2, revision: R1 })],
      ["nonFinite", api.evalExpr("1/0", { revision: R1 })],
      ["dimensionMismatch", api.evalExpr("3mm + 2deg", { revision: R1 })],
    ];
    for (const [code, result] of failures) {
      expectFail(api, `EvalResult ${code}`, result, { code, validity: "invalid" });
      api.check(
        `EvalResult ${code}: error carries a message`,
        typeof result.error?.message === "string" && result.error.message.length > 0,
        result.error?.message ?? "",
      );
      api.check(`EvalResult ${code}: revision recorded`, result.revision === R1, String(result.revision));
      api.check(
        `EvalResult ${code}: dependsOn is an array`,
        Array.isArray(result.dependsOn),
        JSON.stringify(result.dependsOn ?? null),
      );
    }
    api.primary(failures[5][1]);
  },

  // Negative: a failed evaluation cannot be rewritten as ok:true value 0.
  "params-zero-fallback"(api) {
    const failure = api.evalExpr("1/0", { revision: R1 });
    expectFail(api, "zero fallback", failure, { code: "nonFinite", validity: "invalid" });
    api.check(
      "zero fallback: numeric extraction returns null, never 0",
      Param.numericValueOrNull(failure) === null,
      String(Param.numericValueOrNull(failure)),
    );
    api.check("zero fallback: failure still says ok:false", failure.ok === false, String(failure.ok));
    api.check(
      "zero fallback: original error remains visible",
      failure.error?.code === "nonFinite" && typeof failure.error?.message === "string",
      JSON.stringify(failure.error ?? {}),
    );
    api.check(
      "zero fallback: serialized failure carries no value field",
      !JSON.stringify(failure).includes('"value"'),
      JSON.stringify(failure),
    );
    api.check(
      "zero fallback: value property is absent, not 0",
      !hasOwn(failure, "value") && failure.value === undefined,
      String(failure.value),
    );

    const dependencyRows = [
      variableRow("zf-a", "A", "length", "B + 1mm", 1),
      variableRow("zf-b", "B", "number", "1/0", 1),
    ];
    const dependent = api.observe(
      Param.evaluateVariable({ variables: dependencyRows, name: "A", historyPosition: 1, revision: R1 }),
    );
    expectFail(api, "zero fallback dependency", dependent, { code: "nonFinite", validity: "invalid" });
    api.check(
      "zero fallback: failed dependency does not become 0 + 1mm",
      !hasOwn(dependent, "value") && Param.numericValueOrNull(dependent) === null,
      JSON.stringify(dependent),
    );

    api.primary(failure);
  },

  // Negative: cycle errors carry the reference chain and no partial value.
  "params-variable-cycle"(api) {
    const rows = [
      variableRow("cyc-a", "A", "length", "B + 1mm", 3),
      variableRow("cyc-b", "B", "length", "A + 1mm", 3),
    ];
    const scope = api.observe(
      Param.evaluateVariables({ variables: rows, historyPosition: 3, revision: R1 }),
    );
    expectFail(api, "variable cycle scope", scope, { code: "cycle", validity: "invalid" });
    const chain = scope.error?.details?.chain ?? [];
    api.check(
      "variable cycle: reference chain contains A and B",
      chain.includes("A") && chain.includes("B") && chain.length >= 3,
      JSON.stringify(chain),
    );
    api.check(
      "variable cycle: no partial numeric table is emitted",
      !hasOwn(scope, "values") && !hasOwn(scope, "order"),
      JSON.stringify(Object.keys(scope)),
    );

    const byName = api.evalExpr("A", { variables: rows, historyPosition: 3, revision: R1 });
    expectFail(api, "variable cycle by name", byName, { code: "cycle", validity: "invalid" });
    api.check(
      "variable cycle: chain is deterministic",
      JSON.stringify(chain) === JSON.stringify(["A", "B", "A"]),
      JSON.stringify(chain),
    );

    api.primary(scope);
  },

  // Negative: duplicate visible names are rejected, future duplicates are not visible.
  "params-variable-duplicate"(api) {
    const rows = [
      variableRow("dup-1", "Width", "length", "10mm", 1),
      variableRow("dup-2", "Width", "length", "20mm", 2),
    ];
    const atTwo = api.observe(
      Param.evaluateVariables({ variables: rows, historyPosition: 2, revision: R1 }),
    );
    expectFail(api, "variable duplicate at position 2", atTwo, { code: "duplicateName", validity: "invalid" });
    api.check(
      "variable duplicate: error names Width and both rows",
      atTwo.error?.details?.name === "Width" && (atTwo.error?.details?.rows ?? []).length === 2,
      JSON.stringify(atTwo.error?.details ?? {}),
    );

    const atOne = api.observe(
      Param.evaluateVariables({ variables: rows, historyPosition: 1, revision: R1 }),
    );
    api.check("variable duplicate: only first row visible at position 1", atOne.ok === true, atOne.error?.code ?? "");
    api.check(
      "variable duplicate: visible-at-1 value is 10mm",
      atOne.ok && Param.quantityEquivalent(atOne.values?.Width, q(10, "mm")),
      JSON.stringify(atOne.values ?? {}),
    );

    const expression = api.evalExpr("Width", { variables: rows, historyPosition: 2, revision: R1 });
    expectFail(api, "variable duplicate via expression", expression, {
      code: "duplicateName",
      validity: "invalid",
    });

    api.primary(atTwo);
  },

  // Negative: unknown references never search future history rows.
  "params-variable-unknown"(api) {
    const rows = [
      variableRow("unk-a", "A", "length", "Future + 1mm", 2),
      variableRow("unk-f", "Future", "length", "5mm", 5),
      variableRow("unk-b", "B", "length", "Future + 2mm", 6),
    ];
    const scope = api.observe(
      Param.evaluateVariables({ variables: rows, historyPosition: 6, revision: R1 }),
    );
    expectFail(api, "variable unknown future reference", scope, { code: "unknownVariable", validity: "invalid" });
    api.check(
      "variable unknown: identifies Future and the referrer position",
      scope.error?.details?.name === "Future" && scope.error?.details?.futureSearch === false,
      JSON.stringify(scope.error?.details ?? {}),
    );

    const direct = api.evalExpr("Future", { variables: rows, historyPosition: 4, revision: R1 });
    expectFail(api, "variable unknown direct at position 4", direct, {
      code: "unknownVariable",
      validity: "invalid",
    });

    const futureAtFive = api.evalExpr("Future", { variables: rows, historyPosition: 5, revision: R1 });
    expectQuantity(api, "variable unknown visible at own position", futureAtFive, {
      value: 5,
      unit: "mm",
      dimension: "length",
    });

    const downstream = api.evalExpr("B", { variables: rows, historyPosition: 6, revision: R1 });
    expectQuantity(api, "variable unknown downstream sees future", downstream, {
      value: 7,
      unit: "mm",
      dimension: "length",
    });

    api.primary(scope);
  },

  // Negative: name grammar violations are invalidName, not generic syntax.
  "params-variable-invalid-name"(api) {
    for (const name of ["2bad", "bad-name", "Width 2", ""]) {
      const checked = api.observe(Param.validateVariableName(name));
      expectFail(api, `invalid name ${JSON.stringify(name)}`, checked, { code: "invalidName" });
      api.check(
        `invalid name ${JSON.stringify(name)}: not a generic syntax error`,
        checked.error?.code === "invalidName",
        String(checked.error?.code),
      );
    }
    for (const name of ["Width", "_w", "a1", "Width_2"]) {
      const checked = api.observe(Param.validateVariableName(name));
      api.check(`valid name ${name}`, checked.ok === true, checked.error?.code ?? "");
    }

    const rows = [variableRow("bad-name-row", "2bad", "length", "1mm", 1)];
    const scope = api.observe(
      Param.evaluateVariables({ variables: rows, historyPosition: 1, revision: R1 }),
    );
    expectFail(api, "invalid-name variable row", scope, { code: "invalidName", validity: "invalid" });
    api.check(
      "invalid-name variable row: no silent rename",
      !hasOwn(scope, "values"),
      JSON.stringify(Object.keys(scope)),
    );

    api.primary(scope);
  },

  // Unsupported: Any is never coerced into a numeric Quantity.
  "params-any-unsupported"(api) {
    const rows = [variableRow("any-row", "AnyValue", "any", "3mm", 1)];
    const byName = api.observe(
      Param.evaluateVariable({ variables: rows, name: "AnyValue", historyPosition: 1, revision: R1 }),
    );
    expectFail(api, "Any variable by name", byName, { code: "unsupportedType", validity: "invalid" });
    api.check(
      "Any variable: explicitly unsupported, never number",
      byName.error?.details?.reason === "AnyIsNotNumeric" && Param.numericValueOrNull(byName) === null,
      JSON.stringify(byName.error?.details ?? {}),
    );

    const expression = api.evalExpr("AnyValue + 1mm", { variables: rows, historyPosition: 1, revision: R1 });
    expectFail(api, "Any variable in expression", expression, { code: "unsupportedType", validity: "invalid" });

    const scope = api.observe(
      Param.evaluateVariables({ variables: rows, historyPosition: 1, revision: R1 }),
    );
    expectFail(api, "Any variable in scope", scope, { code: "unsupportedType", validity: "invalid" });
    api.check(
      "Any variable: no numeric table or zero fallback",
      !hasOwn(scope, "values") && Param.numericValueOrNull(byName) === null,
      JSON.stringify(Object.keys(scope)),
    );

    api.primary(byName);
  },

  // Positive: symmetrical Tolerance round-trips with a dimensioned deviation.
  "params-tolerance-symmetrical"(api) {
    const deviation = q(0.1, "mm");
    const input = { precision: 2, type: "symmetrical", deviation };
    const checked = api.observe(Param.validateTolerance(input));
    api.check("symmetrical tolerance: valid", checked.ok === true, checked.error?.message ?? "");
    api.check(
      "symmetrical tolerance: type and precision preserved",
      checked.ok && checked.tolerance.type === "symmetrical" && checked.tolerance.precision === 2,
      JSON.stringify(checked.tolerance ?? {}),
    );
    api.check(
      "symmetrical tolerance: deviation is a dimensioned Quantity",
      checked.ok && Param.quantityEquivalent(checked.tolerance.deviation, deviation),
      JSON.stringify(checked.tolerance?.deviation ?? {}),
    );

    const roundTrip = api.observe(Param.roundTripTolerance(input));
    api.check("symmetrical tolerance: round-trip stable", roundTrip.ok && roundTrip.stable === true, JSON.stringify(roundTrip));
    api.check(
      "symmetrical tolerance: digest is deterministic",
      typeof roundTrip.digest === "string" && /^[0-9a-f]{64}$/.test(roundTrip.digest),
      roundTrip.digest ?? "",
    );

    const inches = Param.convertQuantity(deviation, "in");
    api.check("symmetrical tolerance: deviation converts to inches", inches.ok, JSON.stringify(inches));
    const converted = api.observe(
      Param.validateTolerance({ precision: 2, type: "symmetrical", deviation: inches.quantity }),
    );
    api.check(
      "symmetrical tolerance: converted deviation is equivalent",
      converted.ok && Param.quantityEquivalent(converted.tolerance.deviation, deviation),
      JSON.stringify(converted.tolerance?.deviation ?? {}),
    );
    api.check(
      "symmetrical tolerance: union has exactly 11 types",
      Param.TOLERANCE_TYPES.length === 11 && Param.TOLERANCE_TYPES.includes("symmetrical"),
      String(Param.TOLERANCE_TYPES.length),
    );

    api.primary(checked);
  },

  // Negative: missing symmetrical deviation is required, never defaulted to 0.
  "params-tolerance-symmetrical-missing-deviation"(api) {
    const missing = api.observe(Param.validateTolerance({ precision: 2, type: "symmetrical" }));
    expectFail(api, "symmetrical missing deviation", missing, {
      code: "invalidTolerance",
      field: "deviation",
    });
    api.check(
      "symmetrical missing deviation: no zero default",
      !hasOwn(missing, "tolerance") && missing.error?.details?.reason === "required",
      JSON.stringify(missing.error?.details ?? {}),
    );

    const bareNumber = api.observe(Param.validateTolerance({ precision: 2, type: "symmetrical", deviation: 0 }));
    expectFail(api, "symmetrical bare-number deviation", bareNumber, {
      code: "invalidTolerance",
      field: "deviation",
    });
    api.check(
      "symmetrical bare-number deviation: not coerced to a Quantity",
      bareNumber.error?.details?.reason === "quantityRequired",
      JSON.stringify(bareNumber.error?.details ?? {}),
    );

    const explicitZero = api.observe(
      Param.validateTolerance({ precision: 2, type: "symmetrical", deviation: q(0, "mm") }),
    );
    api.check(
      "symmetrical explicit zero deviation: allowed only when explicitly supplied",
      explicitZero.ok === true && explicitZero.tolerance.deviation.value === 0,
      JSON.stringify(explicitZero.tolerance ?? {}),
    );

    api.primary(missing);
  },

  // Positive: complete fit definitions round-trip without guessing class fields.
  "params-tolerance-fit"(api) {
    const fit = api.observe(
      Param.validateTolerance({
        precision: 3,
        type: "fit",
        standard: "ANSI",
        fitType: "clearance",
        holeClass: "H7",
        shaftClass: "g6",
      }),
    );
    api.check("fit tolerance: valid", fit.ok === true, fit.error?.message ?? "");
    api.check(
      "fit tolerance: standard/fitType/classes preserved",
      fit.ok &&
        fit.tolerance.standard === "ANSI" &&
        fit.tolerance.fitType === "clearance" &&
        fit.tolerance.holeClass === "H7" &&
        fit.tolerance.shaftClass === "g6",
      JSON.stringify(fit.tolerance ?? {}),
    );
    api.check(
      "fit tolerance: no deviation or limits are invented",
      fit.ok && !hasOwn(fit.tolerance, "deviation") && !hasOwn(fit.tolerance, "upper") && !hasOwn(fit.tolerance, "lower"),
      JSON.stringify(fit.tolerance ?? {}),
    );
    const fitRoundTrip = api.observe(
      Param.roundTripTolerance({
        precision: 3,
        type: "fit",
        standard: "ANSI",
        fitType: "clearance",
        holeClass: "H7",
        shaftClass: "g6",
      }),
    );
    api.check("fit tolerance: round-trip stable", fitRoundTrip.ok && fitRoundTrip.stable === true, JSON.stringify(fitRoundTrip));

    const fitWithTolerance = api.observe(
      Param.validateTolerance({
        precision: 2,
        type: "fitWithTolerance",
        standard: "ISO",
        fitType: "transition",
        holeClass: "H7",
        shaftClass: "js6",
        deviation: q(0.05, "mm"),
      }),
    );
    api.check(
      "fitWithTolerance: classes plus deviation round-trip",
      fitWithTolerance.ok &&
        fitWithTolerance.tolerance.holeClass === "H7" &&
        fitWithTolerance.tolerance.shaftClass === "js6" &&
        Param.quantityEquivalent(fitWithTolerance.tolerance.deviation, q(0.05, "mm")),
      JSON.stringify(fitWithTolerance.tolerance ?? {}),
    );

    const fitToleranceOnly = api.observe(
      Param.validateTolerance({
        precision: 1,
        type: "fitToleranceOnly",
        standard: "ANSI",
        fitType: "userDefined",
        upper: q(0.1, "mm"),
        lower: q(-0.1, "mm"),
      }),
    );
    api.check(
      "fitToleranceOnly: upper/lower round-trip without classes",
      fitToleranceOnly.ok &&
        !hasOwn(fitToleranceOnly.tolerance, "holeClass") &&
        Param.quantityEquivalent(fitToleranceOnly.tolerance.upper, q(0.1, "mm")) &&
        Param.quantityEquivalent(fitToleranceOnly.tolerance.lower, q(-0.1, "mm")),
      JSON.stringify(fitToleranceOnly.tolerance ?? {}),
    );

    api.primary(fit);
  },

  // Negative: missing standard/fitType is rejected, never defaulted.
  "params-tolerance-fit-missing-discriminator"(api) {
    const cases = [
      [
        "fit missing standard",
        { precision: 2, type: "fit", fitType: "clearance", holeClass: "H7", shaftClass: "g6" },
        "standard",
      ],
      [
        "fit missing fitType",
        { precision: 2, type: "fit", standard: "ANSI", holeClass: "H7", shaftClass: "g6" },
        "fitType",
      ],
      [
        "fitWithTolerance missing standard",
        {
          precision: 2,
          type: "fitWithTolerance",
          fitType: "clearance",
          holeClass: "H7",
          shaftClass: "g6",
          deviation: q(0.1, "mm"),
        },
        "standard",
      ],
      [
        "fitToleranceOnly missing fitType",
        { precision: 2, type: "fitToleranceOnly", standard: "ISO", upper: q(0.1, "mm"), lower: q(-0.1, "mm") },
        "fitType",
      ],
      [
        "fit invalid standard",
        { precision: 2, type: "fit", standard: "DIN", fitType: "clearance", holeClass: "H7", shaftClass: "g6" },
        "standard",
      ],
      [
        "fit invalid fitType",
        { precision: 2, type: "fit", standard: "ANSI", fitType: "loose", holeClass: "H7", shaftClass: "g6" },
        "fitType",
      ],
      [
        "clearance fit missing shaft class",
        { precision: 2, type: "fit", standard: "ANSI", fitType: "clearance", holeClass: "H7" },
        "shaftClass",
      ],
    ];
    for (const [label, tolerance, field] of cases) {
      const checked = api.observe(Param.validateTolerance(tolerance));
      expectFail(api, label, checked, { code: "invalidTolerance", field });
      api.check(`${label}: no default tolerance emitted`, !hasOwn(checked, "tolerance"), JSON.stringify(Object.keys(checked)));
    }

    const first = Param.validateTolerance(cases[0][1]);
    api.observe(first);
    api.primary(first);
  },

  // Positive: modeling, solver length/angle, and kernel tolerances stay separate.
  "params-tolerance-separation"(api) {
    const modelingTolerance = { precision: 2, type: "symmetrical", deviation: q(0.1, "mm") };
    const input = {
      modelingTolerance,
      solverLengthTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" },
      solverAngleTolerance: { kind: "solverAngleTolerance", value: 1e-4, unit: "deg" },
      kernelTolerance: { kind: "kernelTolerance", value: 1e-7, unit: "mm" },
    };
    const built = api.observe(Param.buildCacheKeyComponents(input));
    api.check("tolerance separation: components valid", built.ok === true, built.error?.message ?? "");
    const components = built.components ?? {};
    const keys = Object.keys(components).sort();
    api.check(
      "tolerance separation: exactly four named components",
      JSON.stringify(keys) ===
        JSON.stringify([
          "kernelTolerance",
          "modelingToleranceDigest",
          "solverAngleTolerance",
          "solverLengthTolerance",
        ]),
      JSON.stringify(keys),
    );
    api.check(
      "tolerance separation: no unqualified tolerance field",
      !hasOwn(components, "tolerance"),
      JSON.stringify(keys),
    );
    api.check(
      "tolerance separation: modeling tolerance is a digest",
      /^[0-9a-f]{64}$/.test(components.modelingToleranceDigest ?? ""),
      components.modelingToleranceDigest ?? "",
    );
    api.check(
      "tolerance separation: solver length is mm convergence tolerance",
      components.solverLengthTolerance?.kind === "solverLengthTolerance" &&
        components.solverLengthTolerance?.unit === "mm" &&
        components.solverLengthTolerance?.value === 1e-6,
      JSON.stringify(components.solverLengthTolerance ?? {}),
    );
    api.check(
      "tolerance separation: solver angle is deg convergence tolerance",
      components.solverAngleTolerance?.kind === "solverAngleTolerance" &&
        components.solverAngleTolerance?.unit === "deg" &&
        components.solverAngleTolerance?.value === 1e-4,
      JSON.stringify(components.solverAngleTolerance ?? {}),
    );
    api.check(
      "tolerance separation: kernel tolerance is its own field",
      components.kernelTolerance?.kind === "kernelTolerance" &&
        components.kernelTolerance?.unit === "mm" &&
        components.kernelTolerance?.value === 1e-7,
      JSON.stringify(components.kernelTolerance ?? {}),
    );

    const repeated = Param.buildCacheKeyComponents(input);
    api.check(
      "tolerance separation: component construction is deterministic",
      repeated.ok && JSON.stringify(repeated.components) === JSON.stringify(components),
      JSON.stringify(repeated.components ?? {}),
    );

    const changedModeling = Param.buildCacheKeyComponents({
      ...input,
      modelingTolerance: { precision: 2, type: "symmetrical", deviation: q(0.2, "mm") },
    });
    api.check(
      "tolerance separation: modeling edit changes only the modeling digest",
      changedModeling.ok &&
        changedModeling.components.modelingToleranceDigest !== components.modelingToleranceDigest &&
        JSON.stringify(changedModeling.components.solverLengthTolerance) ===
          JSON.stringify(components.solverLengthTolerance),
      `${components.modelingToleranceDigest} -> ${changedModeling.components?.modelingToleranceDigest}`,
    );

    const changedSolver = Param.buildCacheKeyComponents({
      ...input,
      solverLengthTolerance: { kind: "solverLengthTolerance", value: 2e-6, unit: "mm" },
    });
    api.check(
      "tolerance separation: solver edit leaves the modeling digest unchanged",
      changedSolver.ok &&
        changedSolver.components.modelingToleranceDigest === components.modelingToleranceDigest &&
        changedSolver.components.solverLengthTolerance.value === 2e-6,
      JSON.stringify(changedSolver.components ?? {}),
    );

    api.primary(built);
  },

  // Negative: modeling annotation tolerance cannot be used as solver convergence.
  "params-tolerance-fed-to-solver"(api) {
    const modelingTolerances = [
      { precision: 2, type: "symmetrical", deviation: q(0.1, "mm") },
      { precision: 2, type: "deviation", upper: q(0.1, "mm"), lower: q(-0.05, "mm") },
      { precision: 2, type: "limits", upper: q(10.1, "mm"), lower: q(9.9, "mm") },
      {
        precision: 3,
        type: "fit",
        standard: "ANSI",
        fitType: "clearance",
        holeClass: "H7",
        shaftClass: "g6",
      },
    ];

    const primaryResults = [];
    for (const modelingTolerance of modelingTolerances) {
      const checked = Param.validateTolerance(modelingTolerance);
      api.observe(checked);
      api.check(`fed to solver ${modelingTolerance.type}: source tolerance valid`, checked.ok, checked.error?.code ?? "");

      const direct = api.observe(
        Param.validateSolverConvergenceTolerance(checked.tolerance, "solverLengthTolerance"),
      );
      expectFail(api, `fed to solver ${modelingTolerance.type}`, direct, { code: "modelingToleranceInSolver" });
      primaryResults.push(direct);

      const built = api.observe(
        Param.buildCacheKeyComponents({
          solverLengthTolerance: checked.tolerance,
          solverAngleTolerance: { kind: "solverAngleTolerance", value: 1e-4, unit: "deg" },
        }),
      );
      expectFail(api, `fed to solver ${modelingTolerance.type} via components`, built, {
        code: "modelingToleranceInSolver",
      });
      api.check(
        `fed to solver ${modelingTolerance.type}: no components are produced`,
        !hasOwn(built, "components"),
        JSON.stringify(Object.keys(built)),
      );
    }

    const solverInModeling = api.observe(
      Param.buildCacheKeyComponents({
        modelingTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" },
      }),
    );
    expectFail(api, "solver tolerance in modeling slot", solverInModeling, {
      code: "solverToleranceInModeling",
    });

    api.primary(primaryResults[0]);
  },
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions beyond fixture outcomes
// ---------------------------------------------------------------------------

function makeInvariantRecord(id, statement) {
  return { id, statement, checks: [], observations: [], executions: 0 };
}

function invariantCheck(rec, name, ok, detail) {
  const entry = { name, ok: Boolean(ok) };
  if (detail !== undefined) entry.detail = String(detail);
  rec.checks.push(entry);
}

function finishInvariant(rec) {
  return {
    id: rec.id,
    statement: rec.statement,
    checks: rec.checks,
    ok: rec.checks.length > 0 && rec.checks.every((check) => check.ok),
  };
}

function invariantDimensionSafety(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-1",
    "Unit conversion, same-dimension addition, dimensionless/first-order results, and mixed/higher-order rejection are enforced without dropping exponents.",
  );

  const toInches = Param.convertQuantity(q(25.4, "mm"), "in");
  const toMillimetres = Param.convertQuantity(q(1, "in"), "mm");
  const toRadians = Param.convertQuantity(q(180, "deg"), "rad");
  invariantCheck(
    rec,
    "unit conversion: 25.4mm -> 1in and 1in -> 25.4mm",
    toInches.ok &&
      Param.numericEqual(toInches.quantity.value, 1) &&
      toMillimetres.ok &&
      Param.numericEqual(toMillimetres.quantity.value, 25.4),
    `${JSON.stringify(toInches.quantity)} / ${JSON.stringify(toMillimetres.quantity)}`,
  );
  invariantCheck(
    rec,
    "unit conversion: 180deg -> pi rad",
    toRadians.ok && Param.numericEqual(toRadians.quantity.value, Math.PI),
    JSON.stringify(toRadians.quantity ?? {}),
  );

  const sameDimension = Param.evaluateExpression("4mm + 0.6cm", { revision: R1 });
  invariantCheck(
    rec,
    "same-dimension addition preserves length and converts units",
    sameDimension.ok &&
      sameDimension.value.unit === "mm" &&
      Param.numericEqual(sameDimension.value.value, 10) &&
      Param.dimensionLabel(sameDimension.value.dimension) === "length",
    JSON.stringify(sameDimension.value ?? sameDimension.error ?? {}),
  );

  for (const source of ["3mm + 2deg", "3mm * 3mm", "3mm * 3deg", "1/3mm"]) {
    const result = Param.evaluateExpression(source, { revision: R1 });
    invariantCheck(
      rec,
      `dimension safety: ${source} fails dimensionMismatch without a value`,
      result.ok === false && result.error.code === "dimensionMismatch" && !hasOwn(result, "value"),
      `${source}: ${result.error?.code ?? "ok"}`,
    );
  }

  const dimensionless = Param.evaluateExpression("3mm/2mm", { revision: R1 });
  const firstOrder = Param.evaluateExpression("3mm*2", { revision: R1 });
  const trig = Param.evaluateExpression("sin(30)", { revision: R1 });
  invariantCheck(
    rec,
    "dimension safety: ratio dimensionless, scalar product length, trig dimensionless",
    dimensionless.ok &&
      Param.dimensionLabel(dimensionless.value.dimension) === "dimensionless" &&
      firstOrder.ok &&
      Param.dimensionLabel(firstOrder.value.dimension) === "length" &&
      trig.ok &&
      Param.dimensionLabel(trig.value.dimension) === "dimensionless",
    `${JSON.stringify(dimensionless.value)} / ${JSON.stringify(firstOrder.value)} / ${JSON.stringify(trig.value)}`,
  );

  let badSuccessfulQuantity = null;
  let badFailureValue = null;
  let successfulValues = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (!observation || typeof observation !== "object") continue;
      if (observation.ok === true && observation.validity === "valid") {
        if (!Param.isQuantity(observation.value) || !Param.dimensionIsSupported(observation.value.dimension)) {
          badSuccessfulQuantity = `${caseRecord.id}:${JSON.stringify(observation.value ?? null)}`;
        } else {
          successfulValues += 1;
        }
      }
      if (observation.ok === false && hasOwn(observation, "value")) {
        badFailureValue = `${caseRecord.id}:${JSON.stringify(observation.value)}`;
      }
    }
  }
  invariantCheck(
    rec,
    "dimension safety: every successful EvalResult carries a supported, finite Quantity",
    successfulValues > 0 && badSuccessfulQuantity === null,
    `${successfulValues} quantities; ${badSuccessfulQuantity ?? ""}`,
  );
  invariantCheck(
    rec,
    "dimension safety: no failing EvalResult exposes a value",
    badFailureValue === null,
    badFailureValue ?? "",
  );
  return finishInvariant(rec);
}

function invariantNoZeroFallback(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-2",
    "Failed evaluations remain ok:false with structured errors and are never rewritten to ok:true value 0.",
  );

  const cases = [
    ["empty", Param.evaluateExpression("", { revision: R1 })],
    ["syntax", Param.evaluateExpression("3 +", { revision: R1 })],
    ["unknownVariable", Param.evaluateExpression("missing", { revision: R1 })],
    [
      "cycle",
      Param.evaluateExpression("A", {
        variables: [
          variableRow("zf-c1", "A", "length", "B", 2),
          variableRow("zf-c2", "B", "length", "A", 2),
        ],
        historyPosition: 2,
        revision: R1,
      }),
    ],
    [
      "duplicateName",
      Param.evaluateExpression("Width", {
        variables: [
          variableRow("zf-d1", "Width", "length", "1mm", 1),
          variableRow("zf-d2", "Width", "length", "2mm", 2),
        ],
        historyPosition: 2,
        revision: R1,
      }),
    ],
    ["nonFinite", Param.evaluateExpression("1/0", { revision: R1 })],
    ["dimensionMismatch", Param.evaluateExpression("3mm + 2deg", { revision: R1 })],
  ];
  for (const [code, result] of cases) {
    invariantCheck(
      rec,
      `no zero fallback: ${code} stays ok:false, valueless, and extracts null`,
      result.ok === false &&
        result.error?.code === code &&
        !hasOwn(result, "value") &&
        Param.numericValueOrNull(result) === null,
      `${result.ok}/${result.error?.code ?? ""}/${String(Param.numericValueOrNull(result))}`,
    );
  }

  const dependency = Param.evaluateVariable({
    variables: [
      variableRow("zf-dep-a", "A", "length", "B + 1mm", 1),
      variableRow("zf-dep-b", "B", "number", "1/0", 1),
    ],
    name: "A",
    historyPosition: 1,
    revision: R1,
  });
  invariantCheck(
    rec,
    "no zero fallback: dependency failure propagates instead of becoming 1mm",
    dependency.ok === false &&
      dependency.error?.code === "nonFinite" &&
      !hasOwn(dependency, "value") &&
      Param.numericValueOrNull(dependency) === null,
    JSON.stringify(dependency),
  );

  let failuresWithValues = 0;
  let successesWithoutValues = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (!observation || typeof observation !== "object") continue;
      if (observation.ok === false && hasOwn(observation, "value")) failuresWithValues += 1;
      if (observation.ok === true && observation.validity === "valid" && !hasOwn(observation, "value")) {
        successesWithoutValues += 1;
      }
    }
  }
  invariantCheck(
    rec,
    "no zero fallback: no case observation hides a failure behind a value",
    failuresWithValues === 0,
    String(failuresWithValues),
  );
  invariantCheck(
    rec,
    "no zero fallback: no successful EvalResult omits its value",
    successesWithoutValues === 0,
    String(successesWithoutValues),
  );
  return finishInvariant(rec);
}

function invariantVariableOrderAndCycle() {
  const rec = makeInvariantRecord(
    "INV-3",
    "Variables are history rows: visibility follows historyPosition, references never search future rows, and duplicate/cycle/invalid-name/non-finite/Any all fail closed.",
  );

  const rows = [
    variableRow("ord-x", "x", "length", "2mm", 1),
    variableRow("ord-y", "y", "length", "x + 1mm", 2),
    variableRow("ord-z", "z", "length", "y * 2", 3),
  ];
  const atTwo = Param.evaluateVariables({ variables: rows, historyPosition: 2, revision: R1 });
  const atThree = Param.evaluateVariables({ variables: rows, historyPosition: 3, revision: R1 });
  invariantCheck(
    rec,
    "variable order: x=2mm and y=3mm at position 2; z is not visible",
    atTwo.ok &&
      Param.quantityEquivalent(atTwo.values.x, q(2, "mm")) &&
      Param.quantityEquivalent(atTwo.values.y, q(3, "mm")) &&
      !hasOwn(atTwo.values, "z"),
    JSON.stringify(atTwo.values ?? atTwo.error ?? {}),
  );
  invariantCheck(
    rec,
    "variable order: z=6mm appears at position 3 with deterministic order",
    atThree.ok &&
      Param.quantityEquivalent(atThree.values.z, q(6, "mm")) &&
      JSON.stringify(atThree.order.map((entry) => entry.name)) === JSON.stringify(["x", "y", "z"]),
    JSON.stringify(atThree.order ?? atThree.error ?? {}),
  );
  const zBefore = Param.evaluateVariable({ variables: rows, name: "z", historyPosition: 2, revision: R1 });
  invariantCheck(
    rec,
    "variable order: a future row is unknown at an earlier historyPosition",
    zBefore.ok === false && zBefore.error?.code === "unknownVariable",
    zBefore.error?.code ?? "",
  );

  const futureRows = [
    variableRow("fut-a", "A", "length", "Future + 1mm", 2),
    variableRow("fut-f", "Future", "length", "5mm", 5),
    variableRow("fut-b", "B", "length", "Future + 2mm", 6),
  ];
  const referrer = Param.evaluateVariable({ variables: futureRows, name: "A", historyPosition: 6, revision: R1 });
  const visibleFuture = Param.evaluateVariable({ variables: futureRows, name: "Future", historyPosition: 5, revision: R1 });
  const downstream = Param.evaluateVariable({ variables: futureRows, name: "B", historyPosition: 6, revision: R1 });
  invariantCheck(
    rec,
    "variable order: row A at position 2 cannot search Future at position 5",
    referrer.ok === false &&
      referrer.error?.code === "unknownVariable" &&
      referrer.error?.details?.name === "Future" &&
      referrer.error?.details?.futureSearch === false,
    JSON.stringify(referrer.error ?? {}),
  );
  invariantCheck(
    rec,
    "variable order: Future is visible at its own position and downstream",
    visibleFuture.ok &&
      Param.quantityEquivalent(visibleFuture.value, q(5, "mm")) &&
      downstream.ok &&
      Param.quantityEquivalent(downstream.value, q(7, "mm")),
    `${JSON.stringify(visibleFuture.value ?? visibleFuture.error)} / ${JSON.stringify(downstream.value ?? downstream.error)}`,
  );

  const cycleRows = [
    variableRow("inv-cyc-a", "A", "length", "B + 1mm", 3),
    variableRow("inv-cyc-b", "B", "length", "A + 1mm", 3),
    variableRow("inv-cyc-c", "C", "length", "A + 2mm", 4),
  ];
  const cycle = Param.evaluateVariable({ variables: cycleRows, name: "A", historyPosition: 3, revision: R1 });
  invariantCheck(
    rec,
    "variable cycle: A<->B reports the chain A -> B -> A and no value",
    cycle.ok === false &&
      cycle.error?.code === "cycle" &&
      JSON.stringify(cycle.error?.details?.chain) === JSON.stringify(["A", "B", "A"]) &&
      !hasOwn(cycle, "value"),
    JSON.stringify(cycle.error ?? {}),
  );

  const duplicates = [
    variableRow("inv-dup-1", "Width", "length", "1mm", 1),
    variableRow("inv-dup-2", "Width", "length", "2mm", 2),
  ];
  const duplicate = Param.evaluateVariables({ variables: duplicates, historyPosition: 2, revision: R1 });
  const duplicateAtOne = Param.evaluateVariables({ variables: duplicates, historyPosition: 1, revision: R1 });
  invariantCheck(
    rec,
    "variable duplicate: duplicateName only when both rows are visible",
    duplicate.ok === false &&
      duplicate.error?.code === "duplicateName" &&
      duplicateAtOne.ok &&
      Param.quantityEquivalent(duplicateAtOne.values.Width, q(1, "mm")),
    `${duplicate.error?.code ?? "ok"} / ${JSON.stringify(duplicateAtOne.values ?? {})}`,
  );

  const invalidName = Param.validateVariableName("2bad");
  const invalidNameRow = Param.evaluateVariables({
    variables: [variableRow("inv-bad", "2bad", "length", "1mm", 1)],
    historyPosition: 1,
    revision: R1,
  });
  invariantCheck(
    rec,
    "variable names: grammar violations are invalidName, not syntax",
    invalidName.ok === false &&
      invalidName.error?.code === "invalidName" &&
      invalidNameRow.ok === false &&
      invalidNameRow.error?.code === "invalidName",
    `${invalidName.error?.code ?? ""} / ${invalidNameRow.error?.code ?? ""}`,
  );

  const nonFinite = Param.evaluateVariable({
    variables: [variableRow("inv-nf", "Bad", "number", "1/0", 1)],
    name: "Bad",
    historyPosition: 1,
    revision: R1,
  });
  invariantCheck(
    rec,
    "variable non-finite: nonFinite with no value",
    nonFinite.ok === false && nonFinite.error?.code === "nonFinite" && !hasOwn(nonFinite, "value"),
    JSON.stringify(nonFinite.error ?? {}),
  );

  const anyRows = [variableRow("inv-any", "AnyValue", "any", "3mm", 1)];
  const anyByName = Param.evaluateVariable({ variables: anyRows, name: "AnyValue", historyPosition: 1, revision: R1 });
  const anyInExpression = Param.evaluateExpression("AnyValue + 1mm", {
    variables: anyRows,
    historyPosition: 1,
    revision: R1,
  });
  invariantCheck(
    rec,
    "variable Any: unsupported and never numeric",
    anyByName.ok === false &&
      anyByName.error?.code === "unsupportedType" &&
      anyInExpression.ok === false &&
      anyInExpression.error?.code === "unsupportedType" &&
      Param.numericValueOrNull(anyByName) === null,
    `${anyByName.error?.code ?? ""} / ${anyInExpression.error?.code ?? ""}`,
  );
  return finishInvariant(rec);
}

function invariantQueryVariableReevaluation() {
  const rec = makeInvariantRecord(
    "INV-4",
    "Query variables are named QuerySpec rows; membership is reevaluated by revision/paramsVersion and frozen expansions are rejected as stale.",
  );

  const queryVariablesR1 = [
    queryVariableRow("qv-all-r1", "QAll", 5, 1, {
      kind: "literal",
      refs: [ref("face", "face-a"), ref("face", "face-b")],
    }),
  ];
  const queryVariablesR2 = [
    queryVariableRow("qv-all-r2", "QAll", 5, 2, {
      kind: "union",
      operands: [
        { kind: "literal", refs: [ref("face", "face-a")] },
        { kind: "literal", refs: [ref("face", "face-b"), ref("face", "face-c")] },
      ],
    }),
    queryVariableRow("qv-diff-r2", "QDiff", 6, 2, {
      kind: "subtract",
      left: {
        kind: "literal",
        refs: [ref("face", "face-a"), ref("face", "face-b"), ref("face", "face-c")],
      },
      right: { kind: "literal", refs: [ref("face", "face-b")] },
    }),
  ];

  const atR1 = Param.evaluateQueryVariable({
    queryVariables: queryVariablesR1,
    name: "QAll",
    historyPosition: 5,
    revision: R1,
  });
  const atR2 = Param.evaluateQueryVariable({
    queryVariables: queryVariablesR2,
    name: "QAll",
    historyPosition: 5,
    revision: R2,
  });
  const ids = (result) => (result.refs ?? []).map((entry) => entry.id);
  invariantCheck(
    rec,
    "query variable: union membership is reevaluated at r2",
    atR1.ok &&
      atR2.ok &&
      JSON.stringify(ids(atR1)) === JSON.stringify(["face-a", "face-b"]) &&
      JSON.stringify(ids(atR2)) === JSON.stringify(["face-a", "face-b", "face-c"]) &&
      JSON.stringify(ids(atR1)) !== JSON.stringify(ids(atR2)),
    `${JSON.stringify(ids(atR1))} -> ${JSON.stringify(ids(atR2))}`,
  );
  invariantCheck(
    rec,
    "query variable: union deduplicates face-b and keeps deterministic order",
    atR2.ok &&
      JSON.stringify(ids(atR2)) === JSON.stringify(["face-a", "face-b", "face-c"]) &&
      new Set(ids(atR2)).size === ids(atR2).length,
    JSON.stringify(ids(atR2)),
  );

  const diff = Param.evaluateQueryVariable({
    queryVariables: queryVariablesR2,
    name: "QDiff",
    historyPosition: 6,
    revision: R2,
  });
  invariantCheck(
    rec,
    "query variable: subtract keeps left-set order",
    diff.ok && JSON.stringify(ids(diff)) === JSON.stringify(["face-a", "face-c"]),
    JSON.stringify(ids(diff)),
  );

  const frozenR1 = {
    queryVariableName: "QAll",
    sourceRevision: R1,
    paramsVersion: 1,
    refs: [ref("face", "face-a"), ref("face", "face-b")],
  };
  const staleRevision = Param.evaluateCompiledQueryVariable(frozenR1, {
    queryVariables: queryVariablesR2,
    historyPosition: 5,
    revision: R2,
  });
  const staleVersion = Param.evaluateCompiledQueryVariable(
    { ...frozenR1, sourceRevision: R2 },
    { queryVariables: queryVariablesR2, historyPosition: 5, revision: R2 },
  );
  const fresh = Param.evaluateCompiledQueryVariable(
    { queryVariableName: "QAll", sourceRevision: R2, paramsVersion: 2, refs: [ref("face", "face-a")] },
    { queryVariables: queryVariablesR2, historyPosition: 5, revision: R2 },
  );
  invariantCheck(
    rec,
    "query variable: frozen expansion from r1 is stale at r2",
    staleRevision.ok === false &&
      staleRevision.validity === "stale" &&
      staleRevision.error?.code === "staleCompiledQueryVariable" &&
      (staleRevision.refs ?? []).length === 0,
    JSON.stringify(staleRevision.error ?? {}),
  );
  invariantCheck(
    rec,
    "query variable: paramsVersion change invalidates the compiled expansion",
    staleVersion.ok === false &&
      staleVersion.validity === "stale" &&
      staleVersion.error?.code === "staleQueryVariableDependency",
    JSON.stringify(staleVersion.error ?? {}),
  );
  invariantCheck(
    rec,
    "query variable: fresh compiled evaluation changes the frozen refs",
    fresh.ok &&
      fresh.reevaluated === true &&
      fresh.changed === true &&
      JSON.stringify(ids(fresh)) === JSON.stringify(["face-a", "face-b", "face-c"]),
    JSON.stringify(ids(fresh)),
  );

  const cycleVariables = [
    queryVariableRow("qv-cycle-a", "QA", 2, 1, { kind: "variable", name: "QB" }),
    queryVariableRow("qv-cycle-b", "QB", 2, 1, { kind: "variable", name: "QA" }),
  ];
  const queryCycle = Param.evaluateQueryVariable({
    queryVariables: cycleVariables,
    name: "QA",
    historyPosition: 2,
    revision: R1,
  });
  invariantCheck(
    rec,
    "query variable: cycle reports the query-variable chain",
    queryCycle.ok === false &&
      queryCycle.error?.code === "queryVariableCycle" &&
      JSON.stringify(queryCycle.error?.details?.chain) === JSON.stringify(["QA", "QB", "QA"]),
    JSON.stringify(queryCycle.error ?? {}),
  );

  const numericAgainstQuery = Param.evaluateExpression("QAll + 1mm", {
    queryVariables: queryVariablesR2,
    historyPosition: 5,
    revision: R2,
  });
  invariantCheck(
    rec,
    "query variable: numeric expressions never coerce a QuerySpec",
    numericAgainstQuery.ok === false && numericAgainstQuery.error?.code === "unsupportedType",
    JSON.stringify(numericAgainstQuery.error ?? {}),
  );

  const duplicateNamespace = Param.evaluateExpression("X", {
    variables: [variableRow("ns-num", "X", "length", "1mm", 1)],
    queryVariables: [queryVariableRow("ns-query", "X", 1, 1, { kind: "literal", refs: [] })],
    historyPosition: 1,
    revision: R1,
  });
  invariantCheck(
    rec,
    "query variable: shared visible namespace rejects duplicate names",
    duplicateNamespace.ok === false && duplicateNamespace.error?.code === "duplicateName",
    JSON.stringify(duplicateNamespace.error ?? {}),
  );

  invariantCheck(
    rec,
    "query variable: rows store QuerySpec, not static ref arrays",
    queryVariablesR2[0].query.kind === "union" && queryVariablesR2[1].query.kind === "subtract",
    `${queryVariablesR2[0].query.kind}/${queryVariablesR2[1].query.kind}`,
  );
  return finishInvariant(rec);
}

function toleranceInputs() {
  return [
    { precision: 2, type: "default" },
    { precision: 2, type: "none" },
    { precision: 2, type: "symmetrical", deviation: q(0.1, "mm") },
    { precision: 2, type: "deviation", upper: q(0.05, "mm"), lower: q(-0.05, "mm") },
    { precision: 2, type: "limits", upper: q(10.1, "mm"), lower: q(9.9, "mm") },
    { precision: 2, type: "min" },
    { precision: 2, type: "max" },
    { precision: 2, type: "basic" },
    {
      precision: 3,
      type: "fit",
      standard: "ANSI",
      fitType: "clearance",
      holeClass: "H7",
      shaftClass: "g6",
    },
    {
      precision: 3,
      type: "fitWithTolerance",
      standard: "ISO",
      fitType: "transition",
      holeClass: "H7",
      shaftClass: "js6",
      deviation: q(0.02, "mm"),
    },
    {
      precision: 3,
      type: "fitToleranceOnly",
      standard: "ANSI",
      fitType: "userDefined",
      upper: q(0.05, "mm"),
      lower: q(-0.05, "mm"),
    },
  ];
}

function invariantToleranceSeparation(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-5",
    "The shared 11-type Tolerance DTO round-trips with Quantity deviations, and modeling tolerance stays separate from solver length/angle and kernel convergence tolerances.",
  );

  const inputs = toleranceInputs();
  let allRoundTrip = true;
  const roundTripDetails = [];
  for (const input of inputs) {
    const checked = Param.validateTolerance(input);
    const roundTrip = Param.roundTripTolerance(input);
    const ok =
      checked.ok === true &&
      roundTrip.ok === true &&
      roundTrip.stable === true &&
      checked.tolerance.type === input.type;
    if (!ok) allRoundTrip = false;
    roundTripDetails.push(`${input.type}:${checked.ok}/${roundTrip.ok}/${roundTrip.stable}`);
  }
  invariantCheck(
    rec,
    "tolerance union: all 11 declared types validate and round-trip stably",
    inputs.length === 11 && Param.TOLERANCE_TYPES.length === 11 && allRoundTrip,
    roundTripDetails.join(", "),
  );

  const symmetrical = Param.validateTolerance(inputs[2]);
  const deviationInches = Param.convertQuantity(q(0.1, "mm"), "in");
  const converted = Param.validateTolerance({
    precision: 2,
    type: "symmetrical",
    deviation: deviationInches.quantity,
  });
  invariantCheck(
    rec,
    "tolerance union: deviation is a dimensioned Quantity that survives unit conversion",
    symmetrical.ok &&
      converted.ok &&
      Param.quantityEquivalent(symmetrical.tolerance.deviation, converted.tolerance.deviation),
    JSON.stringify(converted.tolerance?.deviation ?? {}),
  );

  const bareDeviation = Param.validateTolerance({ precision: 2, type: "symmetrical", deviation: 0.1 });
  invariantCheck(
    rec,
    "tolerance union: bare-number deviations are rejected",
    bareDeviation.ok === false &&
      bareDeviation.error?.code === "invalidTolerance" &&
      bareDeviation.error?.details?.field === "deviation" &&
      bareDeviation.error?.details?.reason === "quantityRequired",
    JSON.stringify(bareDeviation.error ?? {}),
  );

  const workspacePrecision = Param.validateTolerance({ precision: "workspace", type: "default" });
  const invalidPrecision = Param.validateTolerance({ precision: 7, type: "default" });
  invariantCheck(
    rec,
    "tolerance precision: workspace allowed, 7 rejected",
    workspacePrecision.ok === true &&
      invalidPrecision.ok === false &&
      invalidPrecision.error?.details?.field === "precision",
    `${workspacePrecision.ok}/${invalidPrecision.error?.details?.field ?? ""}`,
  );

  const modelingTolerance = inputs[2];
  const input = {
    modelingTolerance,
    solverLengthTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" },
    solverAngleTolerance: { kind: "solverAngleTolerance", value: 1e-4, unit: "deg" },
    kernelTolerance: { kind: "kernelTolerance", value: 1e-7, unit: "mm" },
  };
  const built = Param.buildCacheKeyComponents(input);
  const keys = Object.keys(built.components ?? {}).sort();
  invariantCheck(
    rec,
    "tolerance separation: cache components have four distinct named fields and no bare tolerance",
    built.ok === true &&
      JSON.stringify(keys) ===
        JSON.stringify([
          "kernelTolerance",
          "modelingToleranceDigest",
          "solverAngleTolerance",
          "solverLengthTolerance",
        ]) &&
      !hasOwn(built.components, "tolerance") &&
      /^[0-9a-f]{64}$/.test(built.components.modelingToleranceDigest ?? "") &&
      built.components.solverLengthTolerance.kind === "solverLengthTolerance" &&
      built.components.solverLengthTolerance.unit === "mm" &&
      built.components.solverAngleTolerance.kind === "solverAngleTolerance" &&
      built.components.solverAngleTolerance.unit === "deg" &&
      built.components.kernelTolerance.kind === "kernelTolerance",
    JSON.stringify(built.components ?? built.error ?? {}),
  );

  const changedModeling = Param.buildCacheKeyComponents({
    ...input,
    modelingTolerance: { precision: 2, type: "symmetrical", deviation: q(0.2, "mm") },
  });
  const changedSolver = Param.buildCacheKeyComponents({
    ...input,
    solverLengthTolerance: { kind: "solverLengthTolerance", value: 2e-6, unit: "mm" },
  });
  invariantCheck(
    rec,
    "tolerance separation: modeling digest and solver fields change independently",
    changedModeling.ok &&
      changedModeling.components.modelingToleranceDigest !== built.components.modelingToleranceDigest &&
      JSON.stringify(changedModeling.components.solverLengthTolerance) ===
        JSON.stringify(built.components.solverLengthTolerance) &&
      changedSolver.ok &&
      changedSolver.components.modelingToleranceDigest === built.components.modelingToleranceDigest &&
      changedSolver.components.solverLengthTolerance.value === 2e-6,
    `${built.components.modelingToleranceDigest}/${changedModeling.components?.modelingToleranceDigest}/${changedSolver.components?.modelingToleranceDigest}`,
  );

  const modelingTypes = ["symmetrical", "deviation", "limits", "fit"];
  let crossSemanticsRejected = 0;
  for (const inputTolerance of inputs) {
    if (!modelingTypes.includes(inputTolerance.type)) continue;
    const checked = Param.validateTolerance(inputTolerance);
    const asSolverLength = Param.validateSolverConvergenceTolerance(
      checked.tolerance,
      "solverLengthTolerance",
    );
    const asSolverAngle = Param.validateSolverConvergenceTolerance(
      checked.tolerance,
      "solverAngleTolerance",
    );
    if (
      checked.ok &&
      asSolverLength.ok === false &&
      asSolverLength.error?.code === "modelingToleranceInSolver" &&
      asSolverAngle.ok === false &&
      asSolverAngle.error?.code === "modelingToleranceInSolver"
    ) {
      crossSemanticsRejected += 1;
    }
  }
  invariantCheck(
    rec,
    "tolerance separation: symmetrical/deviation/limits/fit are rejected in every solver slot",
    crossSemanticsRejected === modelingTypes.length,
    `${crossSemanticsRejected}/${modelingTypes.length}`,
  );

  const solverAsModeling = Param.buildCacheKeyComponents({
    modelingTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" },
  });
  invariantCheck(
    rec,
    "tolerance separation: solver convergence tolerance is rejected as modeling tolerance",
    solverAsModeling.ok === false && solverAsModeling.error?.code === "solverToleranceInModeling",
    JSON.stringify(solverAsModeling.error ?? {}),
  );

  let leaked = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const components = observation?.components;
      if (components && hasOwn(components, "tolerance")) leaked += 1;
    }
  }
  invariantCheck(rec, "tolerance separation: no case produces an unqualified tolerance component", leaked === 0, String(leaked));
  return finishInvariant(rec);
}

function invariantConditionalFields() {
  const rec = makeInvariantRecord(
    "INV-6",
    "Tolerance variants enforce conditionally required fields and applicability without defaults: missing discriminators/deviations/classes fail closed.",
  );

  const checks = [
    [
      "symmetrical missing deviation",
      { precision: 2, type: "symmetrical" },
      "deviation",
    ],
    [
      "deviation missing lower",
      { precision: 2, type: "deviation", upper: q(0.1, "mm") },
      "lower",
    ],
    [
      "limits missing upper",
      { precision: 2, type: "limits", lower: q(9.9, "mm") },
      "upper",
    ],
    [
      "limits lower exceeds upper",
      { precision: 2, type: "limits", upper: q(9.9, "mm"), lower: q(10.1, "mm") },
      "lower",
    ],
    [
      "fit missing standard",
      { precision: 2, type: "fit", fitType: "clearance", holeClass: "H7", shaftClass: "g6" },
      "standard",
    ],
    [
      "fit missing fitType",
      { precision: 2, type: "fit", standard: "ANSI", holeClass: "H7", shaftClass: "g6" },
      "fitType",
    ],
    [
      "clearance fit missing shaft class",
      { precision: 2, type: "fit", standard: "ANSI", fitType: "clearance", holeClass: "H7" },
      "shaftClass",
    ],
    [
      "fitWithTolerance missing numeric tolerance",
      {
        precision: 2,
        type: "fitWithTolerance",
        standard: "ANSI",
        fitType: "clearance",
        holeClass: "H7",
        shaftClass: "g6",
      },
      "deviation",
    ],
    [
      "fitToleranceOnly rejects class fields",
      {
        precision: 2,
        type: "fitToleranceOnly",
        standard: "ANSI",
        fitType: "userDefined",
        holeClass: "H7",
        upper: q(0.1, "mm"),
        lower: q(-0.1, "mm"),
      },
      "holeClass",
    ],
    [
      "fit rejects numeric tolerance fields",
      {
        precision: 2,
        type: "fit",
        standard: "ANSI",
        fitType: "clearance",
        holeClass: "H7",
        shaftClass: "g6",
        deviation: q(0.1, "mm"),
      },
      "deviation",
    ],
    [
      "deviation and limits are mutually exclusive",
      {
        precision: 2,
        type: "deviation",
        upper: q(0.1, "mm"),
        lower: q(-0.1, "mm"),
        deviation: q(0.1, "mm"),
      },
      "deviation",
    ],
    [
      "default type rejects deviation",
      { precision: 2, type: "default", deviation: q(0.1, "mm") },
      "deviation",
    ],
    [
      "unknown tolerance field",
      { precision: 2, type: "basic", guessed: true },
      "guessed",
    ],
  ];

  let satisfied = 0;
  const details = [];
  for (const [label, tolerance, field] of checks) {
    const checked = Param.validateTolerance(tolerance);
    const ok =
      checked.ok === false &&
      checked.error?.code === "invalidTolerance" &&
      checked.error?.details?.field === field &&
      !hasOwn(checked, "tolerance");
    if (ok) satisfied += 1;
    details.push(`${label}:${checked.error?.details?.field ?? checked.error?.code ?? "ok"}`);
  }
  invariantCheck(
    rec,
    "conditional fields: every missing/extra variant field fails closed at the declared field",
    satisfied === checks.length,
    details.join(" | "),
  );

  const applicability = [
    ["single-line-distance", "toleranceNotApplicable"],
    ["arc-length", "toleranceNotApplicable"],
  ];
  let applicabilityRejected = 0;
  for (const [dimensionKind, code] of applicability) {
    const checked = Param.validateToleranceApplicability(
      { precision: 2, type: "symmetrical", deviation: q(0.1, "mm") },
      dimensionKind,
    );
    if (checked.ok === false && checked.error?.code === code) applicabilityRejected += 1;
  }
  invariantCheck(
    rec,
    "conditional fields: single-line distance and arc length reject tolerance",
    applicabilityRejected === applicability.length,
    String(applicabilityRejected),
  );

  const allowedApplicability = Param.validateToleranceApplicability(
    { precision: 2, type: "symmetrical", deviation: q(0.1, "mm") },
    "sketch-linear-dimension",
  );
  const unknownApplicability = Param.validateToleranceApplicability(
    { precision: 2, type: "default" },
    "unknown-dimension-kind",
  );
  invariantCheck(
    rec,
    "conditional fields: applicable sketch dimensions accept tolerance; unknown domains fail closed",
    allowedApplicability.ok === true &&
      unknownApplicability.ok === false &&
      unknownApplicability.error?.code === "unsupportedDimensionKind",
    `${allowedApplicability.ok}/${unknownApplicability.error?.code ?? ""}`,
  );

  const missingStandard = Param.validateTolerance({
    precision: 2,
    type: "fit",
    fitType: "clearance",
    holeClass: "H7",
    shaftClass: "g6",
  });
  invariantCheck(
    rec,
    "conditional fields: no default fit standard or fit type is applied",
    missingStandard.ok === false && !hasOwn(missingStandard, "tolerance"),
    JSON.stringify(missingStandard.error ?? {}),
  );
  return finishInvariant(rec);
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function formatCaseLine(caseRecord) {
  const state = caseRecord.pass ? "PASS" : "FAIL";
  const polarity = caseRecord.negative ? "negative" : "positive";
  return `${state} ${caseRecord.id} [${caseRecord.kind}, ${caseRecord.expectedOutcome}, ${polarity}] (${caseRecord.checks.length} checks)`;
}

function printCaseFailures(caseRecord) {
  for (const check of caseRecord.checks.filter((entry) => !entry.ok)) {
    console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
  }
}

function main() {
  let fixture;
  try {
    fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  } catch (error) {
    console.error(`MAP params harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP params harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "params" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP params harness: fixture header must be suite=params, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
    );
    process.exit(1);
  }

  const fixtureIds = fixture.cases.map((entry) => entry.id);
  const duplicateFixtureIds = [...new Set(fixtureIds.filter((id, index) => fixtureIds.indexOf(id) !== index))];
  const handlerIds = Object.keys(handlers);
  const missingHandlers = fixtureIds.filter((id) => typeof handlers[id] !== "function");
  const extraHandlers = handlerIds.filter((id) => !fixtureIds.includes(id));
  const coverageOk =
    duplicateFixtureIds.length === 0 &&
    missingHandlers.length === 0 &&
    extraHandlers.length === 0 &&
    fixtureIds.length === handlerIds.length;

  if (!coverageOk) {
    console.error("MAP params harness coverage FAIL: handler set must exactly equal fixture case IDs");
    if (duplicateFixtureIds.length > 0) console.error(`  duplicate fixture ids: ${duplicateFixtureIds.join(",")}`);
    if (missingHandlers.length > 0) console.error(`  missing handlers: ${missingHandlers.join(",")}`);
    if (extraHandlers.length > 0) console.error(`  handlers outside fixture: ${extraHandlers.join(",")}`);
    process.exit(1);
  }

  const caseRecords = [];
  for (const meta of fixture.cases) {
    const rec = makeCaseRecord(meta);
    const api = makeApi(rec);
    rec.executions = 1; // exactly one invocation per fixture case, by construction
    try {
      handlers[meta.id](api);
    } catch (error) {
      rec.checks.push({
        name: "handler completed without exception",
        ok: false,
        detail: error?.stack ?? String(error),
      });
    }
    if (rec.primary === null) {
      rec.checks.push({ name: "handler recorded a primary result", ok: false, detail: "missing" });
    } else {
      const actualOutcome = outcomeOf(rec.primary);
      rec.checks.push({
        name: `expectedOutcome ${meta.expectedOutcome}`,
        ok: actualOutcome === meta.expectedOutcome,
        detail: actualOutcome,
      });
      if (meta.expectedOutcome === "exact-target") {
        rec.checks.push({
          name: "primary result succeeds",
          ok: rec.primary.ok === true,
          detail: String(rec.primary.ok),
        });
      } else {
        rec.checks.push({
          name: "primary result fails closed",
          ok: rec.primary.ok === false,
          detail: String(rec.primary.ok),
        });
        rec.checks.push({
          name: "primary result exposes no numeric value",
          ok: !hasOwn(rec.primary, "value"),
          detail: JSON.stringify(rec.primary.value ?? null),
        });
        rec.checks.push({
          name: "primary result keeps a structured error",
          ok: typeof rec.primary.error?.code === "string" && rec.primary.error.code.length > 0,
          detail: rec.primary.error?.code ?? "<none>",
        });
      }
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantDimensionSafety, [caseRecords]],
    ["INV-2", invariantNoZeroFallback, [caseRecords]],
    ["INV-3", invariantVariableOrderAndCycle, []],
    ["INV-4", invariantQueryVariableReevaluation, []],
    ["INV-5", invariantToleranceSeparation, [caseRecords]],
    ["INV-6", invariantConditionalFields, []],
  ];
  for (const [id, factory, args] of invariantFactories) {
    try {
      invariantRuns.push(factory(...args));
    } catch (error) {
      invariantRuns.push({
        id,
        statement: "invariant scenario failed to execute",
        checks: [{ name: "invariant completed without exception", ok: false, detail: error?.stack ?? String(error) }],
        ok: false,
      });
    }
  }

  const executedOnce =
    caseRecords.length === fixtureIds.length &&
    caseRecords.every((caseRecord) => caseRecord.executions === 1);
  const coverage = {
    fixtureCases: fixtureIds.length,
    handlerCases: handlerIds.length,
    caseRecords: caseRecords.length,
    executedExactlyOnce: executedOnce,
    missingHandlers,
    extraHandlers,
    duplicateFixtureIds,
    exact: coverageOk && executedOnce,
  };

  const casesPassed = caseRecords.filter((caseRecord) => caseRecord.pass).length;
  const invariantsPassed = invariantRuns.filter((invariant) => invariant.ok).length;
  const summary = {
    casesPassed,
    casesFailed: caseRecords.length - casesPassed,
    invariantsPassed,
    invariantsFailed: invariantRuns.length - invariantsPassed,
    ok: coverage.exact && casesPassed === caseRecords.length && invariantsPassed === invariantRuns.length,
  };

  if (emitJson) {
    const report = {
      suite: "params",
      harness: "MAP-I17",
      synthetic: true,
      productEvidence: false,
      fixture: fixtureDisplay,
      coverage,
      cases: caseRecords.map((caseRecord) => ({
        id: caseRecord.id,
        kind: caseRecord.kind,
        negative: caseRecord.negative,
        expectedOutcome: caseRecord.expectedOutcome,
        status: caseRecord.pass ? "PASS" : "FAIL",
        checks: caseRecord.checks,
      })),
      invariants: invariantRuns.map((invariant) => ({
        id: invariant.id,
        statement: invariant.statement,
        status: invariant.ok ? "PASS" : "FAIL",
        checks: invariant.checks,
      })),
      summary,
    };
    console.log(JSON.stringify(report, null, 2));
    process.exit(summary.ok ? 0 : 1);
  }

  console.log("MAP params harness (MAP-I17 / ADR-MAP-04 / ADR-MAP-05) — synthetic tooling, not product evidence");
  console.log(`Fixture: ${fixtureDisplay} (${fixtureIds.length} cases, status=${fixture.status ?? "<none>"})`);
  console.log("");
  for (const caseRecord of caseRecords) {
    console.log(formatCaseLine(caseRecord));
    if (!caseRecord.pass) printCaseFailures(caseRecord);
  }
  console.log("");
  console.log(
    `Cases: ${casesPassed}/${caseRecords.length} PASS (${caseRecords.filter((entry) => !entry.negative).length} positive / ${
      caseRecords.filter((entry) => entry.negative).length
    } negative)`,
  );
  console.log(
    `Coverage: fixture IDs == handler IDs: ${coverageOk ? "yes" : "no"}; executed exactly once: ${
      executedOnce ? "yes" : "no"
    }; fixture=${coverage.fixtureCases}, handlers=${coverage.handlerCases}, invoked=${coverage.caseRecords}`,
  );
  console.log("");
  console.log("Invariant assertions:");
  for (const invariant of invariantRuns) {
    console.log(`${invariant.ok ? "PASS" : "FAIL"} ${invariant.id} (${invariant.checks.length} checks)`);
    console.log(`      ${invariant.statement}`);
    for (const check of invariant.checks.filter((entry) => !entry.ok)) {
      console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
    }
  }
  console.log("");
  console.log(
    `Summary: ${summary.ok ? "PASS" : "FAIL"} — cases ${summary.casesPassed}/${caseRecords.length}, invariants ${
      summary.invariantsPassed
    }/${invariantRuns.length}, coverage ${coverage.exact ? "exact" : "mismatch"}`,
  );
  console.log("All contexts are synthetic; this run is harness tooling, not product or Onshape parity evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();

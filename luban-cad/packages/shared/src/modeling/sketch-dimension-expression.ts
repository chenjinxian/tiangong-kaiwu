/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v2 sketch dimension expression evaluation (Phase A, additive/default off).
 *
 * One pure implementation shared by backend authoritative evaluation and (in a
 * later slice) web pre-validation. It does NOT introduce a second expression
 * parser:
 * - the persisted expression is evaluated through the versioned
 *   `evaluatePersistedExpressionV2` reader (parserVersion 1 stays on the v1
 *   arithmetic reader; parserVersion 2 stays on the v2 unit-aware reader);
 * - the variable table is expanded once by the v1 `evaluateVariableTable`
 *   (legacy `any` rows are never numeric);
 * - the result is converted to the subfamily's canonical design quantity and
 *   checked against its domain.
 *
 * Hard properties:
 * - deterministic (input order only; no random/time/IO; no `eval`/`Function`);
 * - failures carry a stable code and never a value/zero fallback;
 * - unknown variables are reported as `expression/unknownVariable` (the type
 *   gate never rewrites a missing name into a type error);
 * - the type gate only inspects DEFINED variable names; legacy `any` is
 *   rejected explicitly;
 * - v1 texts are never reinterpreted with v2 semantics.
 */
import {
  collectVariableReferences,
  evaluateVariableTable,
  type ExpressionFailure,
  isValidVariableName,
} from "../expressions/expression-evaluator.js";
import { evaluatePersistedExpressionV2 } from "./adapters.js";
import {
  convertQuantity,
  dimensionEquals,
  getUnitInfo,
  type PersistedExpression,
  type Quantity,
} from "./params.js";
import {
  type DimensionSubfamily,
  SKETCH_DIMENSION_EXPRESSION_SPECS,
  type SketchDimensionExpressionSpec,
  type SketchDimensionExpressionVariableType,
} from "./sketch-ir.js";

// =============================================================================
// Variables
// =============================================================================

/** Structural variable row (v1 `VariableDto` is assignable). */
export interface SketchDimensionExpressionVariable {
  readonly name: string;
  readonly expression: string;
  readonly type?: SketchDimensionExpressionVariableType | "any";
}

/** Prepared numeric variable table (Any names stay visible for error mapping). */
export interface SketchDimensionExpressionVariableTable {
  readonly values: ReadonlyMap<string, number>;
  readonly anyNames: ReadonlySet<string>;
  readonly types: ReadonlyMap<string, SketchDimensionExpressionVariableType | "any">;
}

// =============================================================================
// Errors / results
// =============================================================================

export type SketchDimensionExpressionErrorCode =
  | "expression/empty"
  | "expression/lengthLimit"
  | "expression/syntax"
  | "expression/unknownVariable"
  | "expression/cycle"
  | "expression/duplicateName"
  | "expression/invalidName"
  | "expression/nonFinite"
  | "expression/divisionByZero"
  | "expression/invalidUnit"
  | "expression/dimensionMismatch"
  | "expression/unsupportedType"
  | "expression/sourceHashMismatch"
  | "expression/variableTypeMismatch"
  | "expression/valueOutOfRange"
  | "expression/invalidMetadata"
  | "expression/unsupportedSubfamily";

export interface SketchDimensionExpressionFailure {
  readonly ok: false;
  readonly code: SketchDimensionExpressionErrorCode;
  readonly message: string;
  /** Underlying params/v1/v2 evaluator code when applicable (stable). */
  readonly expressionCode?: string;
  readonly position?: number;
  /** Variable attributed by the evaluator or the type gate. */
  readonly variable?: string;
  readonly expectedType?: string;
  readonly actualType?: string;
  readonly referenceChain?: readonly string[];
  readonly detail?: Readonly<Record<string, unknown>>;
}

export interface SketchDimensionExpressionSuccess {
  readonly ok: true;
  /** Canonical design snapshot: length=mm (>0), angle=rad (0<rad<pi), ratio=unitless (0<rho<1). */
  readonly nominal: Quantity;
  /** Sorted unique variable closure (audit only; never solver input). */
  readonly dependsOn: readonly string[];
}

export type SketchDimensionExpressionResult =
  | SketchDimensionExpressionSuccess
  | SketchDimensionExpressionFailure;

export interface SketchDimensionExpressionTableResult {
  readonly ok: true;
  readonly table: SketchDimensionExpressionVariableTable;
}

type TableEvaluation = SketchDimensionExpressionTableResult | SketchDimensionExpressionFailure;

function failure(
  code: SketchDimensionExpressionErrorCode,
  message: string,
  extra: Partial<Omit<SketchDimensionExpressionFailure, "ok" | "code" | "message">> = {},
): SketchDimensionExpressionFailure {
  return { ok: false, code, message, ...extra };
}

// =============================================================================
// Stable mapping from evaluator failures
// =============================================================================

function codeForParamError(
  code: string,
  detail: Readonly<Record<string, unknown>> | undefined,
): SketchDimensionExpressionErrorCode {
  if (detail?.kind === "sourceHashMismatch")
    return "expression/sourceHashMismatch";
  switch (code) {
    case "empty":
      return "expression/empty";
    case "lengthLimit":
      return "expression/lengthLimit";
    case "unknownVariable":
    case "unknownQueryVariable":
      return "expression/unknownVariable";
    case "cycle":
    case "queryVariableCycle":
      return "expression/cycle";
    case "duplicateName":
      return "expression/duplicateName";
    case "invalidName":
      return "expression/invalidName";
    case "nonFinite":
    case "literalOutOfRange":
    case "resultNotFinite":
    case "variableNotFinite":
      return "expression/nonFinite";
    case "divisionByZero":
      return "expression/divisionByZero";
    case "unknownUnit":
      return "expression/invalidUnit";
    case "dimensionMismatch":
    case "fieldDimensionMismatch":
    case "unsupportedUnitPower":
      return "expression/dimensionMismatch";
    case "unsupportedType":
      return "expression/unsupportedType";
    default:
      return "expression/syntax";
  }
}

function codeForExpressionFailure(code: ExpressionFailure["code"]): SketchDimensionExpressionErrorCode {
  switch (code) {
    case "empty":
      return "expression/empty";
    case "unknownVariable":
      return "expression/unknownVariable";
    case "cycle":
      return "expression/cycle";
    case "duplicateName":
      return "expression/duplicateName";
    case "nonFinite":
      return "expression/nonFinite";
    default:
      return "expression/syntax";
  }
}

// =============================================================================
// Variable table
// =============================================================================

/**
 * Expand the numeric part of the v1 variable table once.
 *
 * - Any rows are excluded from numeric definitions (opaque read-only passthrough);
 * - a numeric row whose expression references an Any name fails with a stable
 *   variableTypeMismatch instead of `unknownVariable`;
 * - duplicate names / cycles / syntax fail with their evaluator code;
 * - deterministic: input order only.
 */
export function evaluateSketchDimensionExpressionVariables(
  variables: readonly SketchDimensionExpressionVariable[],
): TableEvaluation {
  const types = new Map<string, SketchDimensionExpressionVariableType | "any">();
  const anyNames = new Set<string>();
  const numeric: { readonly name: string; readonly expression: string }[] = [];
  for (const variable of variables) {
    if (!isValidVariableName(variable.name)) {
      return failure("expression/invalidName", `Invalid variable name "${variable.name}"`, {
        expressionCode: "invalidName",
        variable: variable.name,
      });
    }
    if (types.has(variable.name)) {
      return failure("expression/duplicateName", `Duplicate variable name "${variable.name}"`, {
        expressionCode: "duplicateName",
        variable: variable.name,
      });
    }
    const type = variable.type ?? "length";
    types.set(variable.name, type);
    if (type === "any") {
      anyNames.add(variable.name);
      continue;
    }
    numeric.push({ name: variable.name, expression: variable.expression });
  }
  for (const variable of numeric) {
    for (const name of collectVariableReferences(variable.expression)) {
      if (!anyNames.has(name))
        continue;
      return failure(
        "expression/variableTypeMismatch",
        `Variable #${name} is type any (read-only passthrough) and cannot be evaluated numerically`,
        {
          variable: name,
          actualType: "any",
          detail: { reason: "anyVariableReferencedByNumericVariable", ownerVariable: variable.name },
        },
      );
    }
  }
  const evaluated = evaluateVariableTable(numeric);
  if (evaluated.ok === false) {
    return failure(codeForExpressionFailure(evaluated.code), evaluated.message, {
      expressionCode: evaluated.code,
      ...(evaluated.position === undefined ? {} : { position: evaluated.position }),
      ...(evaluated.attributedVariable === undefined ? {} : { variable: evaluated.attributedVariable }),
      ...(evaluated.referenceChain === undefined ? {} : { referenceChain: evaluated.referenceChain }),
      ...(evaluated.detail === undefined ? {} : { detail: { evaluatorDetail: evaluated.detail } }),
    });
  }
  return {
    ok: true,
    table: { values: evaluated.values, anyNames, types },
  };
}

function emptyVariableTable(): SketchDimensionExpressionVariableTable {
  return { values: new Map(), anyNames: new Set(), types: new Map() };
}

// =============================================================================
// Type / domain gates
// =============================================================================

function checkVariableTypes(
  text: string,
  spec: SketchDimensionExpressionSpec,
  table: SketchDimensionExpressionVariableTable,
): SketchDimensionExpressionFailure | undefined {
  for (const name of collectVariableReferences(text)) {
    const type = table.types.get(name);
    // Undefined names stay `unknownVariable` from the evaluator; the type gate
    // must not rewrite a missing variable into a type error.
    if (type === undefined)
      continue;
    if (type === "any") {
      return failure(
        "expression/variableTypeMismatch",
        `Variable #${name} is type any (read-only passthrough) and cannot be used by a dimension expression`,
        {
          variable: name,
          actualType: "any",
          expectedType: spec.acceptedVariableTypes.join("/"),
        },
      );
    }
    if ((spec.acceptedVariableTypes as readonly string[]).includes(type))
      continue;
    return failure(
      "expression/variableTypeMismatch",
      `Variable #${name} has type ${type}, which is not compatible with a ${spec.dimension} dimension (expected ${spec.acceptedVariableTypes.join("/")})`,
      {
        variable: name,
        actualType: type,
        expectedType: spec.acceptedVariableTypes.join("/"),
      },
    );
  }
  return undefined;
}

function checkExpressionMetadata(
  expression: PersistedExpression,
  spec: SketchDimensionExpressionSpec,
): SketchDimensionExpressionFailure | undefined {
  if (expression.expectedDimension === undefined) {
    return failure("expression/invalidMetadata", "Dimension expression requires an explicit expectedDimension", {
      detail: { field: "expectedDimension", subfamily: spec.subfamily },
    });
  }
  if (!dimensionEquals(expression.expectedDimension, spec.expectedDimension)) {
    return failure(
      "expression/dimensionMismatch",
      `Dimension expression expectedDimension does not match subfamily ${spec.subfamily}`,
      {
        detail: {
          field: "expectedDimension",
          expected: spec.expectedDimension,
          actual: expression.expectedDimension,
        },
      },
    );
  }
  if (expression.defaultUnit === undefined) {
    return failure("expression/invalidMetadata", "Dimension expression requires an explicit defaultUnit", {
      detail: { field: "defaultUnit", subfamily: spec.subfamily },
    });
  }
  const unitInfo = getUnitInfo(expression.defaultUnit);
  if (unitInfo === undefined || unitInfo.canonicalSymbol !== spec.defaultUnit) {
    return failure(
      "expression/dimensionMismatch",
      `Dimension expression defaultUnit must be ${spec.defaultUnit} for subfamily ${spec.subfamily}`,
      {
        detail: { field: "defaultUnit", expected: spec.defaultUnit, actual: expression.defaultUnit },
      },
    );
  }
  return undefined;
}

function checkDomain(
  quantity: Quantity,
  spec: SketchDimensionExpressionSpec,
): { readonly ok: true; readonly nominal: Quantity } | SketchDimensionExpressionFailure {
  const targetUnit = spec.dimension === "length" ? "mm" : spec.dimension === "angle" ? "rad" : "unitless";
  const converted = convertQuantity(quantity, targetUnit);
  if (converted.ok === false) {
    return failure("expression/dimensionMismatch", converted.error.message, {
      expressionCode: converted.error.code,
      detail: { reason: "unitConversionFailed", targetUnit },
    });
  }
  const nominal = converted.value;
  if (!Number.isFinite(nominal.value)) {
    return failure("expression/nonFinite", "Dimension expression result is not finite", {
      expressionCode: "nonFinite",
    });
  }
  if (!dimensionEquals(nominal.dimension, spec.expectedDimension)) {
    return failure("expression/dimensionMismatch", "Dimension expression result dimension does not match the subfamily", {
      detail: { expected: spec.expectedDimension, actual: nominal.dimension },
    });
  }
  if (spec.dimension === "length" && !(nominal.value > 0)) {
    return failure("expression/valueOutOfRange", `Length dimension must be finite and > 0 (got ${nominal.value})`, {
      detail: { subfamily: spec.subfamily, domain: "length>0", value: nominal.value, unit: "mm" },
    });
  }
  if (spec.dimension === "angle" && !(nominal.value > 0 && nominal.value < Math.PI)) {
    return failure("expression/valueOutOfRange", `Angle dimension must be finite and within (0, pi) rad (got ${nominal.value})`, {
      detail: { subfamily: spec.subfamily, domain: "0<angle<pi", value: nominal.value, unit: "rad" },
    });
  }
  if (spec.dimension === "ratio" && !(nominal.value > 0 && nominal.value < 1)) {
    return failure("expression/valueOutOfRange", `Ratio dimension must be strictly within (0, 1) (got ${nominal.value})`, {
      detail: { subfamily: spec.subfamily, domain: "0<ratio<1", value: nominal.value, unit: "unitless" },
    });
  }
  return { ok: true, nominal };
}

// =============================================================================
// Public evaluation
// =============================================================================

export interface EvaluateSketchDimensionExpressionInput {
  readonly subfamily: DimensionSubfamily;
  readonly expression: PersistedExpression;
  /** Raw variable rows; used when `variableTable` is absent. */
  readonly variables?: readonly SketchDimensionExpressionVariable[];
  /** Prepared table (evaluate once for a batch); takes precedence. */
  readonly variableTable?: SketchDimensionExpressionVariableTable;
}

/**
 * Evaluate one persisted v2 dimension expression into the canonical design
 * snapshot. Fails closed; never yields a partial/zero value.
 */
export function evaluateSketchDimensionExpression(
  input: EvaluateSketchDimensionExpressionInput,
): SketchDimensionExpressionResult {
  const spec = SKETCH_DIMENSION_EXPRESSION_SPECS[input.subfamily];
  if (spec === undefined) {
    return failure("expression/unsupportedSubfamily", `Unknown dimension subfamily ${String(input.subfamily)}`);
  }
  const metadataFailure = checkExpressionMetadata(input.expression, spec);
  if (metadataFailure !== undefined) return metadataFailure;

  let table: SketchDimensionExpressionVariableTable;
  if (input.variableTable !== undefined) {
    table = input.variableTable;
  } else if (input.variables !== undefined) {
    const prepared = evaluateSketchDimensionExpressionVariables(input.variables);
    if (prepared.ok === false) return prepared;
    table = prepared.table;
  } else {
    table = emptyVariableTable();
  }

  const typeFailure = checkVariableTypes(input.expression.text, spec, table);
  if (typeFailure !== undefined) return typeFailure;

  const evaluated = evaluatePersistedExpressionV2(input.expression, table.values);
  if (evaluated.ok === false) {
    const detail = evaluated.error.detail;
    const attributed = evaluated.error.attributedVariable;
    if (
      attributed !== undefined &&
      table.anyNames.has(attributed) &&
      (evaluated.error.code === "unknownVariable" || detail?.kind === "unknownVariable")
    ) {
      return failure(
        "expression/variableTypeMismatch",
        `Variable #${attributed} is type any (read-only passthrough) and cannot be evaluated numerically`,
        { variable: attributed, actualType: "any" },
      );
    }
    return failure(codeForParamError(evaluated.error.code, detail), evaluated.error.message, {
      expressionCode:
        typeof detail?.v2Code === "string" ? detail.v2Code : evaluated.error.code,
      ...(evaluated.error.position === undefined ? {} : { position: evaluated.error.position }),
      ...(attributed === undefined ? {} : { variable: attributed }),
      ...(evaluated.error.referenceChain === undefined
        ? {}
        : { referenceChain: evaluated.error.referenceChain }),
      ...(detail === undefined ? {} : { detail }),
    });
  }

  const domain = checkDomain(evaluated.value, spec);
  if (domain.ok === false) return domain;
  return { ok: true, nominal: domain.nominal, dependsOn: evaluated.dependsOn };
}

/** Canonical quantity equality (unit/dimension exact, value strict). */
export function sameSketchDimensionQuantity(left: Quantity, right: Quantity): boolean {
  if (left.unit !== right.unit || left.value !== right.value)
    return false;
  return dimensionEquals(left.dimension, right.dimension);
}

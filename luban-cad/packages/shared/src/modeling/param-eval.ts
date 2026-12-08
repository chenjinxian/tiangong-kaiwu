/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Additive parameter evaluation layer (Task B-02c; ADR-MAP-04; AG1 contract
 * hardening P-1/P-2/P-5).
 *
 * This module connects the three existing additive shared contracts without
 * modifying any of them:
 * - `params.ts`      canonical `ParamValue` / `Quantity` / `Tolerance` /
 *                    `EvalResult` / variable-row contracts;
 * - `expression-v2.ts` versioned unit-aware expression parser/evaluator;
 * - `adapters.ts`    persisted expression evaluation and quantity conversion.
 *
 * Hard properties:
 * - Every `ParamValue` variant is evaluated by its own explicit branch.
 *   `expression` is always re-evaluated from the persisted `expr` text through
 *   `evaluatePersistedExpressionV2`; the stored `result` snapshot is derived
 *   and never reused as the value. A stale failed snapshot may evaluate
 *   successfully and a stale successful snapshot may fail closed.
 * - `number` / `quantity` validate unit and dimension. A dimensioned bare
 *   `number` without a unit is only legal at an explicit field boundary
 *   (`expectedDimension`), where it is interpreted in the field default unit
 *   (mm/deg) and reported with an `implicitFieldUnit` warning. There is no
 *   silent unitless fallback for a dimensioned value.
 * - Variables are history rows: visibility is `historyPosition <= cutoff`,
 *   names are `[A-Za-z_][A-Za-z0-9_]*`, duplicate visible names (numeric and
 *   query share one namespace) fail closed, unknown/future references are not
 *   searched, cycles carry a reference chain, and `paramsVersion > 2` fails
 *   with `PARAMS_VERSION_UNSUPPORTED`. Persisted rows are parsed through
 *   `parsePersistedVariableRow` (internal `any-readonly` is not a wire token).
 *   A row `paramsVersion` greater than the declared context `paramsVersion`
 *   (L2 > L1) is a damaged combination and fails closed; L2 <= L1 coexistence
 *   stays readable. The full L1/L2 envelopes, `objectKind`, position groups
 *   and the L1 cache-key slot remain unapproved gates (P-3/P-4) and are not
 *   implemented here.
 * - `type:"any"` rows normalize to `any-readonly`: they are readable
 *   passthrough entries but are never numeric and never evaluated as a number;
 *   dependents fail with `unsupportedType` / `detail.kind:"anyNotNumeric"`.
 *   The table projection marks them `projection:"legacyReadOnly"` /
 *   `persistedType:"any"` (a read projection, never a persisted
 *   tombstoneState; P-1=A).
 * - Query variables stay opaque: this module never parses or expands a
 *   `QuerySpec`; it only exposes the row and rejects it in numeric expressions.
 * - Failures are explicit (`ok:false`) and never carry `value`; helper failures
 *   return null rather than 0.
 * - The evaluation cache key has separately named slots for expression text,
 *   parserVersion, paramsVersion, variable definitions, and each tolerance
 *   component (`modelingToleranceDigest`, `solverLengthTolerance`,
 *   `solverAngleTolerance`, `kernelTolerance`). There is deliberately no
 *   unqualified `tolerance` slot.
 *
 * No RPC/backend wiring, no persistence, no solver/kernel input, no live-stack
 * claim. Everything is pure and deterministic.
 */

import * as adapters from "./adapters.js";
import * as expressionV2 from "./expression-v2.js";
import * as params from "./params.js";

// =============================================================================
// Constants and small helpers
// =============================================================================

const UNPINNED_REVISION = "params-unpinned";
const END_OF_HISTORY = Number.MAX_SAFE_INTEGER;

function succeeded<T>(value: T): params.ParamSuccess<T> {
  return { ok: true, value };
}

function failed(
  code: params.ParamErrorCode,
  message: string,
  detail?: params.ParamErrorDetail,
): params.ParamFailure {
  const error: params.ParamError = { code, message };
  if (detail !== undefined)
    error.detail = detail;
  return { ok: false, error };
}

function isPlainRecordValue(value: unknown): boolean {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return isPlainRecordValue(value);
}


function sortedUnique(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}

function unifyDependsOn(...lists: readonly (readonly string[] | undefined)[]): string[] {
  const out: string[] = [];
  for (const list of lists) {
    if (list === undefined)
      continue;
    for (const name of list)
      out.push(name);
  }
  return sortedUnique(out);
}

/**
 * Render an unvalidated contract value for an error message: strings and
 * primitives keep their natural text; objects use canonical JSON instead of
 * Object's '[object Object]'.
 */
function toDisplayText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isNaN(value) ? "NaN" : String(value);
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  try {
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return "unserializable";
  }
}

function messageOf(error: unknown): string {
  if (error instanceof Error)
    return error.message;
  try {
    return JSON.stringify(error) ?? toDisplayText(error);
  } catch {
    return toDisplayText(error);
  }
}

function makeError(
  code: params.ParamErrorCode,
  message: string,
  detail?: params.ParamErrorDetail,
): params.ParamError {
  const error: params.ParamError = { code, message };
  if (detail !== undefined)
    error.detail = detail;
  return error;
}

// =============================================================================
// Public evaluated-value and result types
// =============================================================================

/** Numeric source branch that produced the quantity. */
export type EvaluatedNumericSource = "number" | "quantity" | "expression";

export interface EvaluatedNumericValue {
  kind: "number";
  value: params.Quantity;
  source: EvaluatedNumericSource;
}

export type EvaluatedParamValue =
  | EvaluatedNumericValue
  | { kind: "boolean"; value: boolean }
  | { kind: "enum"; value: string; enumId?: string }
  | { kind: "string"; value: string }
  | { kind: "reference"; value: params.OpaquePersistentRef }
  | { kind: "query"; value: params.QuerySpecRefLike }
  | { kind: "array"; items: readonly EvaluatedParamValue[]; ordered: boolean }
  | { kind: "tolerance"; value: params.Tolerance };

export interface ParamEvalSuccess {
  ok: true;
  value: EvaluatedParamValue;
  validity: "valid";
  dependsOn: readonly string[];
  revision: string;
  warnings?: readonly params.EvalWarning[];
}

/** Failed evaluation: structured error, never a `value` (no zero fallback). */
export interface ParamEvalFailure {
  ok: false;
  error: params.ParamError;
  validity: "invalid" | "stale";
  dependsOn: readonly string[];
  revision: string;
}

export type ParamEvalResult = ParamEvalSuccess | ParamEvalFailure;

// =============================================================================
// Evaluation context
// =============================================================================

export interface ParamVariableTables {
  /**
   * Persisted numeric/Any variable history rows. Wire type `"any"` is accepted
   * and normalized to the read-only projection; the internal
   * `"any-readonly"` token is not a persisted spelling and fails closed.
   * Visibility is by `historyPosition`.
   */
  variables?: readonly params.PersistedParamVariableRow[];
  /** Query variable rows; kept opaque by this module. */
  queryVariables?: readonly params.QueryVariableRow[];
}

export interface ParamEvalContext extends ParamVariableTables {
  /** Visibility cutoff (non-negative integer); default = end of history. */
  historyPosition?: number;
  /** Explicit deterministic revision stamped on the result/cache key. */
  revision?: string;
  /** Field boundary expectation for numeric values (length/angle/number). */
  expectedDimension?: params.Dimension;
  /** Field default unit used only for a bare `number`/dimensionless result. */
  defaultUnit?: params.Unit;
  /** Expected document/params version (1/2); unknown higher versions fail. */
  paramsVersion?: number;
  /** Only the degree convention is supported; other values are rejected. */
  trigConvention?: "degrees";
  /** Tolerance applicability domain; non-applicable tolerances are rejected. */
  toleranceDimensionKind?: params.ToleranceDimensionKind;
}

interface NormalizedEvalContext {
  historyPosition: number;
  revision?: string;
  expectedDimension?: params.Dimension;
  defaultUnit?: params.Unit;
  paramsVersion?: number;
  trigConvention?: "degrees";
  toleranceDimensionKind?: params.ToleranceDimensionKind;
  variables: readonly unknown[];
  queryVariables: readonly unknown[];
}

function contextRevision(context: ParamEvalContext | null | undefined): string | undefined {
  if (context === null || context === undefined || typeof context !== "object")
    return undefined;
  return typeof context.revision === "string" && context.revision !== "" ? context.revision : undefined;
}

function validateParamsVersion(value: unknown): params.ParamResult<number> {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    return failed("invalidField", "paramsVersion must be a positive integer", {
      field: "paramsVersion",
      reason: "invalid",
    });
  }
  if (value > 2) {
    return failed("PARAMS_VERSION_UNSUPPORTED", `Unsupported paramsVersion ${value}`, {
      paramsVersion: value,
      supported: [1, 2],
    });
  }
  return succeeded(value);
}

function normalizeEvalContext(context: ParamEvalContext = {}): params.ParamResult<NormalizedEvalContext> {
  // Use the boolean helper (not the type predicate) so the declared
  // ParamEvalContext property types survive control-flow narrowing.
  if (!isPlainRecordValue(context)) {
    return failed("invalidField", "Evaluation context must be a plain object", {
      field: "context",
      reason: "notAnObject",
    });
  }

  let historyPosition = END_OF_HISTORY;
  if (context.historyPosition !== undefined) {
    if (
      typeof context.historyPosition !== "number" ||
      !Number.isInteger(context.historyPosition) ||
      context.historyPosition < 0
    ) {
      return failed("invalidField", "historyPosition must be a non-negative integer", {
        field: "historyPosition",
        reason: "invalid",
      });
    }
    historyPosition = context.historyPosition;
  }

  if (context.trigConvention !== undefined && context.trigConvention !== "degrees") {
    return failed(
      "invalidTrigConvention",
      `Trigonometric convention ${JSON.stringify(context.trigConvention)} is rejected; the parameter algebra is degree-based`,
      { convention: context.trigConvention, supported: ["degrees"] },
    );
  }

  let expectedDimension: params.Dimension | undefined;
  if (context.expectedDimension !== undefined) {
    const checked = params.validateDimension(context.expectedDimension);
    if (checked.ok === false)
      return checked;
    if (!params.dimensionIsSupported(checked.value)) {
      return failed(
        "unsupportedDimensionKind",
        `Unsupported expectedDimension ${params.dimensionLabel(checked.value)}`,
        { field: "context.expectedDimension", dimension: params.dimensionLabel(checked.value) },
      );
    }
    expectedDimension = checked.value;
  }

  let defaultUnit: params.Unit | undefined;
  if (context.defaultUnit !== undefined) {
    const checked = params.normalizeUnitSymbol(context.defaultUnit);
    if (checked.ok === false)
      return checked;
    defaultUnit = checked.value;
  }

  if (expectedDimension !== undefined && defaultUnit !== undefined) {
    const info = params.getUnitInfo(defaultUnit);
    if (!info || !params.dimensionEquals(info.dimension, expectedDimension)) {
      return failed("dimensionMismatch", "defaultUnit does not match expectedDimension", {
        field: "context.defaultUnit",
        expectedDimension: params.dimensionLabel(expectedDimension),
        unitDimension: info ? params.dimensionLabel(info.dimension) : "unknown",
      });
    }
  }

  if (context.paramsVersion !== undefined) {
    const checked = validateParamsVersion(context.paramsVersion);
    if (checked.ok === false)
      return checked;
  }

  if (context.variables !== undefined && !Array.isArray(context.variables)) {
    return failed("invalidField", "variables must be an array of history rows", {
      field: "variables",
      reason: "notArray",
    });
  }
  if (context.queryVariables !== undefined && !Array.isArray(context.queryVariables)) {
    return failed("invalidField", "queryVariables must be an array of history rows", {
      field: "queryVariables",
      reason: "notArray",
    });
  }

  const normalized: NormalizedEvalContext = {
    historyPosition,
    variables: context.variables ?? [],
    queryVariables: context.queryVariables ?? [],
  };
  if (context.revision !== undefined) {
    if (typeof context.revision !== "string" || context.revision === "")
      return failed("invalidField", "revision must be a non-empty string", { field: "revision", reason: "invalid" });
    normalized.revision = context.revision;
  }
  if (expectedDimension !== undefined)
    normalized.expectedDimension = expectedDimension;
  if (defaultUnit !== undefined)
    normalized.defaultUnit = defaultUnit;
  if (context.paramsVersion !== undefined)
    normalized.paramsVersion = context.paramsVersion;
  if (context.toleranceDimensionKind !== undefined) {
    if (!Object.prototype.hasOwnProperty.call(params.TOLERANCE_DIMENSION_APPLICABILITY, context.toleranceDimensionKind)) {
      return failed(
        "unsupportedDimensionKind",
        `Unknown tolerance applicability domain ${JSON.stringify(context.toleranceDimensionKind)}`,
        {
          dimensionKind: context.toleranceDimensionKind,
          knownKinds: Object.keys(params.TOLERANCE_DIMENSION_APPLICABILITY),
        },
      );
    }
    normalized.toleranceDimensionKind = context.toleranceDimensionKind;
  }
  return succeeded(normalized);
}

// =============================================================================
// Variable references (both v1 and v2 readers use `#name`)
// =============================================================================

function isNameStart(char: string | undefined): boolean {
  return char !== undefined && ((char >= "A" && char <= "Z") || (char >= "a" && char <= "z") || char === "_");
}

function isNamePart(char: string | undefined): boolean {
  return isNameStart(char) || (char !== undefined && char >= "0" && char <= "9");
}

/**
 * Deterministic scan for explicit `#name` references. Both readers use `#` for
 * variables and neither grammar has string literals, so this scan is safe;
 * full syntax validation remains the expression reader's job.
 */
export function collectParamVariableReferences(text: string): string[] {
  if (typeof text !== "string")
    return [];
  const names = new Set<string>();
  for (let index = 0; index < text.length; index++) {
    if (text[index] !== "#")
      continue;
    let cursor = index + 1;
    if (!isNameStart(text[cursor]))
      continue;
    const start = cursor;
    cursor++;
    while (isNamePart(text[cursor]))
      cursor++;
    names.add(text.slice(start, cursor));
    index = cursor - 1;
  }
  return [...names].sort();
}

// =============================================================================
// Variable history table
// =============================================================================

interface IndexedRow<T> {
  row: T;
  /** Original table index; deterministic row identity for cycle detection. */
  index: number;
  rowId: string;
  kind: "variable" | "queryVariable";
}

interface NormalizedVariableTable {
  numeric: IndexedRow<params.ParamVariableRow>[];
  query: IndexedRow<params.QueryVariableRow>[];
  historyPosition: number;
}

function rowSortKey(left: IndexedRow<unknown>, right: IndexedRow<unknown>): number {
  return (
    (left.row as { historyPosition: number }).historyPosition -
      (right.row as { historyPosition: number }).historyPosition ||
    left.index - right.index
  );
}

function visibleRows<T>(rows: readonly IndexedRow<T>[], historyPosition: number): IndexedRow<T>[] {
  return rows
    .filter((entry) => (entry.row as { historyPosition: number }).historyPosition <= historyPosition)
    .sort(rowSortKey);
}

function duplicateNameError(
  name: string,
  numeric: readonly IndexedRow<params.ParamVariableRow>[],
  query: readonly IndexedRow<params.QueryVariableRow>[],
): params.ParamError {
  const rows = [
    ...numeric.map((entry) => ({
      rowId: entry.rowId,
      kind: "variable" as const,
      historyPosition: entry.row.historyPosition,
      paramsVersion: entry.row.paramsVersion,
    })),
    ...query.map((entry) => ({
      rowId: entry.rowId,
      kind: "queryVariable" as const,
      historyPosition: entry.row.historyPosition,
      paramsVersion: entry.row.paramsVersion,
    })),
  ];
  return makeError("duplicateName", `Duplicate visible variable name ${name}`, { name, rows });
}

function objectVersionExceedsDocument(
  documentParamsVersion: number | undefined,
  objectParamsVersion: number,
  field: "variables" | "queryVariables",
  index: number,
): params.ParamFailure | undefined {
  if (documentParamsVersion === undefined || objectParamsVersion <= documentParamsVersion)
    return undefined;
  return failed(
    "PARAMS_VERSION_UNSUPPORTED",
    `${field}[${index}] paramsVersion ${objectParamsVersion} exceeds the declared paramsVersion ${documentParamsVersion}`,
    {
      field,
      reason: "objectParamsVersionExceedsDocument",
      paramsVersion: documentParamsVersion,
      objectParamsVersion,
    },
  );
}

function buildVariableTable(context: NormalizedEvalContext): params.ParamResult<NormalizedVariableTable> {
  const numeric: IndexedRow<params.ParamVariableRow>[] = [];
  for (const [index, raw] of context.variables.entries()) {
    const checked = params.parsePersistedVariableRow(raw);
    if (checked.ok === false)
      return checked;
    const versionFailure = objectVersionExceedsDocument(
      context.paramsVersion,
      checked.value.paramsVersion,
      "variables",
      index,
    );
    if (versionFailure)
      return versionFailure;
    numeric.push({
      row: checked.value,
      index,
      rowId: checked.value.id ?? `variable:${index}`,
      kind: "variable",
    });
  }

  const query: IndexedRow<params.QueryVariableRow>[] = [];
  for (const [index, raw] of context.queryVariables.entries()) {
    const checked = params.validateQueryVariableRow(raw);
    if (checked.ok === false)
      return checked;
    const versionFailure = objectVersionExceedsDocument(
      context.paramsVersion,
      checked.value.paramsVersion,
      "queryVariables",
      index,
    );
    if (versionFailure)
      return versionFailure;
    query.push({
      row: checked.value,
      index,
      rowId: checked.value.id ?? `queryVariable:${index}`,
      kind: "queryVariable",
    });
  }

  // Numeric and query variables share one namespace at a history position.
  const visibleNumeric = visibleRows(numeric, context.historyPosition);
  const visibleQuery = visibleRows(query, context.historyPosition);
  const byName = new Map<string, { numeric: IndexedRow<params.ParamVariableRow>[]; query: IndexedRow<params.QueryVariableRow>[] }>();
  for (const entry of visibleNumeric) {
    const bucket = byName.get(entry.row.name) ?? { numeric: [], query: [] };
    bucket.numeric.push(entry);
    byName.set(entry.row.name, bucket);
  }
  for (const entry of visibleQuery) {
    const bucket = byName.get(entry.row.name) ?? { numeric: [], query: [] };
    bucket.query.push(entry);
    byName.set(entry.row.name, bucket);
  }
  for (const [name, bucket] of [...byName.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
    if (bucket.numeric.length + bucket.query.length > 1)
      return { ok: false, error: duplicateNameError(name, bucket.numeric, bucket.query) };
  }

  return succeeded({ numeric, query, historyPosition: context.historyPosition });
}

function visibleMatches(
  table: NormalizedVariableTable,
  name: string,
  historyPosition: number,
): { numeric: IndexedRow<params.ParamVariableRow>[]; query: IndexedRow<params.QueryVariableRow>[] } {
  return {
    numeric: table.numeric.filter(
      (entry) => entry.row.name === name && entry.row.historyPosition <= historyPosition,
    ),
    query: table.query.filter(
      (entry) => entry.row.name === name && entry.row.historyPosition <= historyPosition,
    ),
  };
}

// =============================================================================
// Numeric variable resolver
// =============================================================================

type NumericVariableType = "length" | "angle" | "number";

interface ResolvedVariableSuccess {
  ok: true;
  entry: IndexedRow<params.ParamVariableRow>;
  type: NumericVariableType;
  quantity: params.Quantity;
  dependsOn: readonly string[];
  revision: string;
  warnings?: readonly params.EvalWarning[];
}

interface ResolvedVariableFailure {
  ok: false;
  error: params.ParamError;
  dependsOn: readonly string[];
  revision: string;
}

type ResolvedVariable = ResolvedVariableSuccess | ResolvedVariableFailure;

function anyNotNumericError(name: string): params.ParamError {
  return params.anyNotNumericError(name);
}

function queryVariableNotNumericError(name: string): params.ParamError {
  return makeError(
    "unsupportedType",
    `Query variable ${name} is an opaque selection row, not a numeric Quantity`,
    {
      kind: "queryVariableInNumericExpression",
      reason: "queryVariableInNumericExpression",
      variable: name,
    },
  );
}

function unknownVariableError(name: string, historyPosition: number): params.ParamError {
  return makeError("unknownVariable", `Unknown variable #${name} at historyPosition ${historyPosition}`, {
    name,
    historyPosition,
    futureSearch: false,
  });
}

function attributeError(
  error: params.ParamError,
  variable: string,
  referenceChain: readonly string[],
): params.ParamError {
  if (error.code === "cycle" || error.attributedVariable !== undefined)
    return error;
  return { ...error, attributedVariable: variable, referenceChain };
}

class VariableResolver {
  private readonly _cache = new Map<number, ResolvedVariable>();
  private readonly _stack: { index: number; name: string }[] = [];

  public constructor(
    private readonly _table: NormalizedVariableTable,
    private readonly _context: NormalizedEvalContext,
  ) {}

  public resolve(entry: IndexedRow<params.ParamVariableRow>): ResolvedVariable {
    const cached = this._cache.get(entry.index);
    if (cached !== undefined)
      return cached;

    const cycleIndex = this._stack.findIndex((item) => item.index === entry.index);
    if (cycleIndex !== -1) {
      const chain = [...this._stack.slice(cycleIndex).map((item) => item.name), entry.row.name];
      return {
        ok: false,
        error: {
          ...makeError(
            "cycle",
            `Variable cycle: ${chain.map((name) => `#${name}`).join(" -> ")}`,
            { kind: "cycle", chain },
          ),
          attributedVariable: entry.row.name,
          referenceChain: chain,
        },
        dependsOn: sortedUnique(chain),
        revision: this._context.revision ?? UNPINNED_REVISION,
      };
    }

    this._stack.push({ index: entry.index, name: entry.row.name });
    try {
      const outcome = this.evaluateEntry(entry);
      this._cache.set(entry.index, outcome);
      return outcome;
    } finally {
      this._stack.pop();
    }
  }

  private referenceChain(): string[] {
    return this._stack.map((item) => item.name);
  }

  private evaluateEntry(entry: IndexedRow<params.ParamVariableRow>): ResolvedVariable {
    const row = entry.row;
    if (row.type === "any-readonly") {
      return {
        ok: false,
        error: anyNotNumericError(row.name),
        dependsOn: [],
        revision: this._context.revision ?? UNPINNED_REVISION,
      };
    }

    const type: NumericVariableType = row.type;
    const references = collectParamVariableReferences(row.expression.text);
    const bindings = new Map<string, expressionV2.V2VariableBinding>();
    let dependsOn: string[] = [];

    for (const reference of references) {
      const matches = visibleMatches(this._table, reference, row.historyPosition);
      const total = matches.numeric.length + matches.query.length;
      if (total === 0) {
        return {
          ok: false,
          error: attributeError(
            unknownVariableError(reference, row.historyPosition),
            row.name,
            this.referenceChain(),
          ),
          dependsOn: sortedUnique([...dependsOn, reference]),
          revision: this._context.revision ?? UNPINNED_REVISION,
        };
      }
      if (total > 1) {
        return {
          ok: false,
          error: attributeError(
            duplicateNameError(reference, matches.numeric, matches.query),
            row.name,
            this.referenceChain(),
          ),
          dependsOn,
          revision: this._context.revision ?? UNPINNED_REVISION,
        };
      }
      if (matches.query.length === 1) {
        return {
          ok: false,
          error: attributeError(
            queryVariableNotNumericError(reference),
            row.name,
            this.referenceChain(),
          ),
          dependsOn: sortedUnique([...dependsOn, reference]),
          revision: this._context.revision ?? UNPINNED_REVISION,
        };
      }

      const resolved = this.resolve(matches.numeric[0]);
      if (resolved.ok === false) {
        return {
          ok: false,
          error: resolved.error,
          dependsOn: unifyDependsOn(dependsOn, resolved.dependsOn),
          revision: resolved.revision,
        };
      }
      dependsOn = sortedUnique([...dependsOn, reference, ...resolved.dependsOn]);
      try {
        bindings.set(
          reference,
          resolved.type === "number"
            ? resolved.quantity.value
            : adapters.fromParamsQuantity(resolved.quantity),
        );
      } catch (error) {
        return {
          ok: false,
          error: attributeError(
            makeError("invalidField", `Variable binding conversion failed: ${messageOf(error)}`, {
              variable: reference,
              reason: "bindingConversionFailed",
            }),
            row.name,
            this.referenceChain(),
          ),
          dependsOn,
          revision: this._context.revision ?? UNPINNED_REVISION,
        };
      }
    }

    const expectedDimension = params.normalizeDimension(params.variableTypeDimension(type));
    const evaluationExpression: params.PersistedExpression = {
      ...row.expression,
      expectedDimension,
    };
    const result = adapters.evaluatePersistedExpressionV2(
      evaluationExpression,
      bindings.size > 0 ? bindings : undefined,
      this._context.revision === undefined ? {} : { revision: this._context.revision },
    );

    if (result.ok === false) {
      return {
        ok: false,
        error: attributeError(result.error, row.name, this.referenceChain()),
        dependsOn: unifyDependsOn(dependsOn, result.dependsOn),
        revision: result.revision,
      };
    }

    if (!params.dimensionEquals(result.value.dimension, expectedDimension)) {
      return {
        ok: false,
        error: attributeError(
          makeError(
            "dimensionMismatch",
            `Variable ${row.name} declares ${type} but evaluates to ${params.dimensionLabel(result.value.dimension)}`,
            {
              variable: row.name,
              expectedDimension: params.dimensionLabel(expectedDimension),
              actualDimension: params.dimensionLabel(result.value.dimension),
            },
          ),
          row.name,
          this.referenceChain(),
        ),
        dependsOn: unifyDependsOn(dependsOn, result.dependsOn),
        revision: result.revision,
      };
    }
    if (!Number.isFinite(result.value.value)) {
      return {
        ok: false,
        error: attributeError(
          makeError("nonFinite", `Variable ${row.name} is non-finite`, {
            kind: "variableNotFinite",
            name: row.name,
          }),
          row.name,
          this.referenceChain(),
        ),
        dependsOn: unifyDependsOn(dependsOn, result.dependsOn),
        revision: result.revision,
      };
    }

    const success: ResolvedVariableSuccess = {
      ok: true,
      entry,
      type,
      quantity: result.value,
      dependsOn: unifyDependsOn(dependsOn, result.dependsOn),
      revision: result.revision,
    };
    if (result.warnings !== undefined)
      success.warnings = result.warnings;
    return success;
  }
}

// =============================================================================
// Public variable evaluation
// =============================================================================

export interface ParamVariableResolutionSuccess {
  ok: true;
  name: string;
  type: NumericVariableType;
  value: params.Quantity;
  rowId: string;
  historyPosition: number;
  paramsVersion: number;
  validity: "valid";
  dependsOn: readonly string[];
  revision: string;
  warnings?: readonly params.EvalWarning[];
}

export type ParamVariableResolution = ParamVariableResolutionSuccess | ParamEvalFailure;

export interface ParamAnyVariableReadonlyEntry {
  kind: "any-readonly";
  name: string;
  numeric: false;
  /** 读取/求值投影；不是 BIS tombstoneState（P-1=A）。 */
  projection: params.LegacyReadOnlyProjection;
  /** 持久 token 保持 legacy `"any"`。 */
  persistedType: "any";
  expression: params.PersistedExpression;
  rowId: string;
  historyPosition: number;
  paramsVersion: number;
}

export interface ParamQueryVariableReadonlyEntry {
  kind: "query";
  name: string;
  /** Opaque QuerySpec; never parsed or expanded by this module. */
  query: params.OpaqueQuerySpec;
  rowId: string;
  historyPosition: number;
  paramsVersion: number;
}

export interface ParamVariableOrderEntry {
  name: string;
  type: NumericVariableType;
  value: params.Quantity;
  rowId: string;
  historyPosition: number;
  paramsVersion: number;
  dependsOn: readonly string[];
}

export interface ParamVariableTableSuccess {
  ok: true;
  /** Numeric values only; Any/query rows never appear here. */
  values: Readonly<Record<string, params.Quantity>>;
  order: readonly ParamVariableOrderEntry[];
  /** Read-only Any rows (visible, never numeric). */
  "any": readonly ParamAnyVariableReadonlyEntry[];
  /** Opaque visible query-variable rows (never expanded here). */
  query: readonly ParamQueryVariableReadonlyEntry[];
  historyPosition: number | null;
  validity: "valid";
  revision: string;
}

export type ParamVariableTableResult = ParamVariableTableSuccess | ParamEvalFailure;

function variableFailure(
  error: params.ParamError,
  options: { dependsOn?: readonly string[]; revision?: string; validity?: "invalid" | "stale" } = {},
): ParamEvalFailure {
  return {
    ok: false,
    error,
    validity: options.validity ?? "invalid",
    dependsOn: sortedUnique(options.dependsOn ?? []),
    revision: options.revision ?? UNPINNED_REVISION,
  };
}

/**
 * Evaluate one visible numeric variable by name at `historyPosition`.
 * Any rows fail with `unsupportedType`/`anyNotNumeric`; query variables fail
 * with `unsupportedType`/`queryVariableInNumericExpression`.
 */
export function evaluateParamVariable(name: unknown, context: ParamEvalContext = {}): ParamVariableResolution {
  const normalized = normalizeEvalContext(context);
  if (normalized.ok === false)
    return variableFailure(normalized.error, { revision: contextRevision(context) });

  const checkedName = params.validateVariableName(name);
  if (checkedName.ok === false)
    return variableFailure(checkedName.error, { revision: normalized.value.revision });

  const tableResult = buildVariableTable(normalized.value);
  if (tableResult.ok === false)
    return variableFailure(tableResult.error, { revision: normalized.value.revision });

  const table = tableResult.value;
  const matches = visibleMatches(table, checkedName.value, table.historyPosition);
  const total = matches.numeric.length + matches.query.length;
  if (total === 0) {
    return variableFailure(unknownVariableError(checkedName.value, table.historyPosition), {
      dependsOn: [checkedName.value],
      revision: normalized.value.revision,
    });
  }
  if (total > 1) {
    return variableFailure(duplicateNameError(checkedName.value, matches.numeric, matches.query), {
      dependsOn: [checkedName.value],
      revision: normalized.value.revision,
    });
  }
  if (matches.query.length === 1) {
    return variableFailure(queryVariableNotNumericError(checkedName.value), {
      dependsOn: [checkedName.value],
      revision: normalized.value.revision,
    });
  }

  const resolver = new VariableResolver(table, normalized.value);
  const resolved = resolver.resolve(matches.numeric[0]);
  if (resolved.ok === false) {
    return variableFailure(resolved.error, {
      dependsOn: unifyDependsOn([checkedName.value], resolved.dependsOn),
      revision: resolved.revision,
    });
  }

  const success: ParamVariableResolutionSuccess = {
    ok: true,
    name: resolved.entry.row.name,
    type: resolved.type,
    value: resolved.quantity,
    rowId: resolved.entry.rowId,
    historyPosition: resolved.entry.row.historyPosition,
    paramsVersion: resolved.entry.row.paramsVersion,
    validity: "valid",
    dependsOn: resolved.dependsOn,
    revision: resolved.revision,
  };
  if (resolved.warnings !== undefined)
    success.warnings = resolved.warnings;
  return success;
}

/**
 * Evaluate the visible numeric variable table in history order. Any rows are
 * returned as read-only passthrough entries (never numeric) and query rows are
 * returned opaque (never expanded). A numeric row that depends on Any/query
 * fails closed.
 */
export function evaluateParamVariables(context: ParamEvalContext = {}): ParamVariableTableResult {
  const normalized = normalizeEvalContext(context);
  if (normalized.ok === false)
    return variableFailure(normalized.error, { revision: contextRevision(context) });

  const tableResult = buildVariableTable(normalized.value);
  if (tableResult.ok === false)
    return variableFailure(tableResult.error, { revision: normalized.value.revision });

  const table = tableResult.value;
  const resolver = new VariableResolver(table, normalized.value);
  const values: Record<string, params.Quantity> = Object.create(null);
  const order: ParamVariableOrderEntry[] = [];
  const anyRows: ParamAnyVariableReadonlyEntry[] = [];

  for (const entry of visibleRows(table.numeric, table.historyPosition)) {
    if (entry.row.type === "any-readonly") {
      anyRows.push({
        kind: "any-readonly",
        name: entry.row.name,
        numeric: false,
        projection: "legacyReadOnly",
        persistedType: "any",
        expression: entry.row.expression,
        rowId: entry.rowId,
        historyPosition: entry.row.historyPosition,
        paramsVersion: entry.row.paramsVersion,
      });
      continue;
    }
    const resolved = resolver.resolve(entry);
    if (resolved.ok === false) {
      return variableFailure(resolved.error, {
        dependsOn: resolved.dependsOn,
        revision: resolved.revision,
      });
    }
    values[entry.row.name] = resolved.quantity;
    order.push({
      name: entry.row.name,
      type: resolved.type,
      value: resolved.quantity,
      rowId: entry.rowId,
      historyPosition: entry.row.historyPosition,
      paramsVersion: entry.row.paramsVersion,
      dependsOn: resolved.dependsOn,
    });
  }

  const queryRows: ParamQueryVariableReadonlyEntry[] = visibleRows(
    table.query,
    table.historyPosition,
  ).map((entry) => ({
    kind: "query",
    name: entry.row.name,
    query: entry.row.query,
    rowId: entry.rowId,
    historyPosition: entry.row.historyPosition,
    paramsVersion: entry.row.paramsVersion,
  }));

  return {
    ok: true,
    values,
    order,
    ["any"]: anyRows,
    query: queryRows,
    historyPosition:
      table.historyPosition === END_OF_HISTORY ? null : table.historyPosition,
    validity: "valid",
    revision: normalized.value.revision ?? UNPINNED_REVISION,
  };
}

// =============================================================================
// ParamValue evaluation
// =============================================================================

interface EvalState {
  context: NormalizedEvalContext;
  table?: NormalizedVariableTable;
  resolver?: VariableResolver;
  tableFailure?: params.ParamError;
}

function numericSuccess(
  quantity: params.Quantity,
  source: EvaluatedNumericSource,
  options: {
    dependsOn?: readonly string[];
    revision?: string;
    warnings?: readonly params.EvalWarning[];
  } = {},
): ParamEvalSuccess {
  const success: ParamEvalSuccess = {
    ok: true,
    value: { kind: "number", value: quantity, source },
    validity: "valid",
    dependsOn: sortedUnique(options.dependsOn ?? []),
    revision: options.revision ?? UNPINNED_REVISION,
  };
  if (options.warnings !== undefined && options.warnings.length > 0)
    success.warnings = options.warnings;
  return success;
}

function scalarSuccess(
  value: EvaluatedParamValue,
  options: {
    dependsOn?: readonly string[];
    revision?: string;
    warnings?: readonly params.EvalWarning[];
  } = {},
): ParamEvalSuccess {
  const success: ParamEvalSuccess = {
    ok: true,
    value,
    validity: "valid",
    dependsOn: sortedUnique(options.dependsOn ?? []),
    revision: options.revision ?? UNPINNED_REVISION,
  };
  if (options.warnings !== undefined && options.warnings.length > 0)
    success.warnings = options.warnings;
  return success;
}

function evaluationFailure(
  error: params.ParamError,
  options: {
    validity?: "invalid" | "stale";
    dependsOn?: readonly string[];
    revision?: string;
  } = {},
): ParamEvalFailure {
  return {
    ok: false,
    error,
    validity: options.validity ?? "invalid",
    dependsOn: sortedUnique(options.dependsOn ?? []),
    revision: options.revision ?? UNPINNED_REVISION,
  };
}

function boundaryDimensionError(
  expectedDimension: params.Dimension,
  actualDimension: params.Dimension,
  field: string,
): params.ParamError {
  return makeError("dimensionMismatch", "Value dimension does not match the field boundary", {
    field,
    expectedDimension: params.dimensionLabel(expectedDimension),
    actualDimension: params.dimensionLabel(actualDimension),
  });
}

function checkBoundaryDimension(
  quantity: params.Quantity,
  context: NormalizedEvalContext,
  field: string,
): params.ParamError | undefined {
  if (context.expectedDimension === undefined)
    return undefined;
  if (params.dimensionEquals(quantity.dimension, context.expectedDimension))
    return undefined;
  return boundaryDimensionError(context.expectedDimension, quantity.dimension, field);
}

function evaluateNumberValue(
  param: Extract<params.ParamValue, { kind: "number" }>,
  state: EvalState,
): ParamEvalResult {
  const context = state.context;
  const revision = context.revision;

  if (param.unit !== undefined) {
    const createdWithUnit = params.createQuantity(param.value, param.unit);
    if (createdWithUnit.ok === false)
      return evaluationFailure(createdWithUnit.error, { revision });
    const boundary = checkBoundaryDimension(createdWithUnit.value, context, "param");
    if (boundary)
      return evaluationFailure(boundary, { revision });
    return numericSuccess(createdWithUnit.value, "number", {
      revision: revision ?? params.stableDigest({ kind: "number", value: createdWithUnit.value }),
    });
  }

  const declared = param.dimension === undefined ? undefined : params.normalizeDimension(param.dimension);
  if (declared !== undefined && !params.dimensionIsSupported(declared)) {
    return evaluationFailure(
      makeError("unsupportedDimensionKind", `Unsupported ParamValue dimension ${params.dimensionLabel(declared)}`, {
        field: "param.dimension",
      }),
      { revision },
    );
  }

  if (context.expectedDimension !== undefined && declared !== undefined) {
    if (!params.dimensionEquals(declared, context.expectedDimension)) {
      return evaluationFailure(
        boundaryDimensionError(context.expectedDimension, declared, "param"),
        { revision },
      );
    }
  }

  const targetDimension = context.expectedDimension ?? declared ?? params.DIMENSIONLESS;
  if (params.dimensionEquals(targetDimension, params.DIMENSIONLESS)) {
    const createdUnitless = params.createQuantity(param.value, "unitless");
    if (createdUnitless.ok === false)
      return evaluationFailure(createdUnitless.error, { revision });
    return numericSuccess(createdUnitless.value, "number", {
      revision: revision ?? params.stableDigest({ kind: "number", value: createdUnitless.value }),
    });
  }

  // A dimensioned bare number is only legal at an explicit field boundary.
  if (context.expectedDimension === undefined) {
    return evaluationFailure(
      makeError(
        "missingFieldUnit",
        `ParamValue(number) declares ${params.dimensionLabel(targetDimension)} but has no unit or field boundary`,
        {
          field: "param",
          reason: "unitRequiredForDimension",
          dimension: params.dimensionLabel(targetDimension),
        },
      ),
      { revision },
    );
  }

  const defaultUnit =
    context.defaultUnit ??
    (params.dimensionEquals(targetDimension, params.LENGTH_DIMENSION)
      ? "mm"
      : params.dimensionEquals(targetDimension, params.ANGLE_DIMENSION)
        ? "deg"
        : undefined);
  if (defaultUnit === undefined) {
    return evaluationFailure(
      makeError("missingFieldUnit", "No default unit is available for this dimension", {
        field: "param",
        dimension: params.dimensionLabel(targetDimension),
      }),
      { revision },
    );
  }
  const info = params.getUnitInfo(defaultUnit);
  if (!info || !params.dimensionEquals(info.dimension, targetDimension)) {
    return evaluationFailure(
      makeError("dimensionMismatch", `defaultUnit ${defaultUnit} does not match ${params.dimensionLabel(targetDimension)}`, {
        field: "param",
        defaultUnit,
        dimension: params.dimensionLabel(targetDimension),
      }),
      { revision },
    );
  }
  const created = params.createQuantity(param.value, defaultUnit);
  if (created.ok === false)
    return evaluationFailure(created.error, { revision });
  return numericSuccess(created.value, "number", {
    dependsOn: [],
    revision: revision ?? params.stableDigest({ kind: "number", value: created.value }),
    warnings: [{ code: "implicitFieldUnit", unit: created.value.unit }],
  });
}

function evaluateQuantityValue(
  param: Extract<params.ParamValue, { kind: "quantity" }>,
  state: EvalState,
): ParamEvalResult {
  const revision = state.context.revision;
  const boundary = checkBoundaryDimension(param.value, state.context, "param");
  if (boundary)
    return evaluationFailure(boundary, { revision });
  return numericSuccess(param.value, "quantity", {
    revision: revision ?? params.stableDigest({ kind: "quantity", value: param.value }),
  });
}

function mergeExpressionBoundary(
  expr: params.PersistedExpression,
  context: NormalizedEvalContext,
): params.ParamResult<params.PersistedExpression> {
  if (
    expr.expectedDimension !== undefined &&
    context.expectedDimension !== undefined &&
    !params.dimensionEquals(expr.expectedDimension, context.expectedDimension)
  ) {
    return failed("dimensionMismatch", "Expression expectedDimension does not match the field boundary", {
      field: "expr.expectedDimension",
      expectedDimension: params.dimensionLabel(context.expectedDimension),
      actualDimension: params.dimensionLabel(expr.expectedDimension),
    });
  }
  const merged: params.PersistedExpression = { ...expr };
  if (merged.expectedDimension === undefined && context.expectedDimension !== undefined)
    merged.expectedDimension = params.normalizeDimension(context.expectedDimension);
  if (merged.defaultUnit === undefined && context.defaultUnit !== undefined)
    merged.defaultUnit = context.defaultUnit;
  return succeeded(merged);
}

function ensureResolver(state: EvalState): params.ParamResult<VariableResolver> {
  if (state.resolver)
    return succeeded(state.resolver);
  if (state.tableFailure)
    return { ok: false, error: state.tableFailure };
  const table = buildVariableTable(state.context);
  if (table.ok === false) {
    state.tableFailure = table.error;
    return table;
  }
  state.table = table.value;
  state.resolver = new VariableResolver(table.value, state.context);
  return succeeded(state.resolver);
}

function evaluateExpressionValue(
  param: Extract<params.ParamValue, { kind: "expression" }>,
  state: EvalState,
): ParamEvalResult {
  const context = state.context;
  const revision = context.revision;

  const merged = mergeExpressionBoundary(param.expr, context);
  if (merged.ok === false)
    return evaluationFailure(merged.error, { revision });

  const resolverResult = ensureResolver(state);
  if (resolverResult.ok === false || state.table === undefined)
    return evaluationFailure(
      resolverResult.ok === false
        ? resolverResult.error
        : makeError("invalidField", "Variable table was not initialized", { reason: "tableUnavailable" }),
      { revision },
    );

  const resolver = resolverResult.value;
  const table = state.table;
  const bindings = new Map<string, expressionV2.V2VariableBinding>();
  let dependsOn: string[] = [];

  for (const reference of collectParamVariableReferences(merged.value.text)) {
    const matches = visibleMatches(table, reference, context.historyPosition);
    const total = matches.numeric.length + matches.query.length;
    if (total === 0) {
      return evaluationFailure(unknownVariableError(reference, context.historyPosition), {
        dependsOn: [...dependsOn, reference],
        revision,
      });
    }
    if (total > 1) {
      return evaluationFailure(duplicateNameError(reference, matches.numeric, matches.query), {
        dependsOn,
        revision,
      });
    }
    if (matches.query.length === 1) {
      return evaluationFailure(queryVariableNotNumericError(reference), {
        dependsOn: [...dependsOn, reference],
        revision,
      });
    }
    const resolved = resolver.resolve(matches.numeric[0]);
    if (resolved.ok === false) {
      return evaluationFailure(resolved.error, {
        dependsOn: unifyDependsOn(dependsOn, resolved.dependsOn),
        revision: resolved.revision,
      });
    }
    dependsOn = sortedUnique([...dependsOn, reference, ...resolved.dependsOn]);
    try {
      bindings.set(
        reference,
        resolved.type === "number"
          ? resolved.quantity.value
          : adapters.fromParamsQuantity(resolved.quantity),
      );
    } catch (error) {
      return evaluationFailure(
        makeError("invalidField", `Variable binding conversion failed: ${messageOf(error)}`, {
          variable: reference,
          reason: "bindingConversionFailed",
        }),
        { dependsOn, revision },
      );
    }
  }

  const result = adapters.evaluatePersistedExpressionV2(
    merged.value,
    bindings.size > 0 ? bindings : undefined,
    revision === undefined ? {} : { revision },
  );

  if (result.ok === false) {
    return evaluationFailure(result.error, {
      validity: result.validity,
      dependsOn: unifyDependsOn(dependsOn, result.dependsOn),
      revision: result.revision,
    });
  }

  if (context.expectedDimension !== undefined && !params.dimensionEquals(result.value.dimension, context.expectedDimension)) {
    return evaluationFailure(
      boundaryDimensionError(context.expectedDimension, result.value.dimension, "expr"),
      {
        dependsOn: unifyDependsOn(dependsOn, result.dependsOn),
        revision: result.revision,
      },
    );
  }

  return numericSuccess(result.value, "expression", {
    dependsOn: unifyDependsOn(dependsOn, result.dependsOn),
    revision: result.revision,
    warnings: result.warnings,
  });
}

function evaluateArrayValue(
  param: Extract<params.ParamValue, { kind: "array" }>,
  state: EvalState,
): ParamEvalResult {
  const items: EvaluatedParamValue[] = [];
  let dependsOn: string[] = [];
  for (const item of param.items) {
    const evaluated = evaluateCheckedParamValue(item, state);
    if (evaluated.ok === false) {
      return evaluationFailure(evaluated.error, {
        validity: evaluated.validity,
        dependsOn: unifyDependsOn(dependsOn, evaluated.dependsOn),
        revision: evaluated.revision,
      });
    }
    dependsOn = unifyDependsOn(dependsOn, evaluated.dependsOn);
    items.push(evaluated.value);
  }
  const value: EvaluatedParamValue = { kind: "array", items, ordered: param.ordered };
  return scalarSuccess(value, {
    dependsOn,
    revision: state.context.revision ?? params.stableDigest({ kind: "array", items, ordered: param.ordered }),
  });
}

function evaluateToleranceValue(
  param: Extract<params.ParamValue, { kind: "tolerance" }>,
  state: EvalState,
): ParamEvalResult {
  const context = state.context;
  if (context.toleranceDimensionKind !== undefined) {
    const applicability = params.validateToleranceApplicability(
      param.value,
      context.toleranceDimensionKind,
    );
    if (applicability.ok === false)
      return evaluationFailure(applicability.error, { revision: context.revision });
  }
  return scalarSuccess(
    { kind: "tolerance", value: param.value },
    {
      revision:
        context.revision ??
        params.stableDigest({ kind: "tolerance", value: param.value }),
    },
  );
}

function evaluateCheckedParamValue(param: params.ParamValue, state: EvalState): ParamEvalResult {
  switch (param.kind) {
    case "number":
      return evaluateNumberValue(param, state);
    case "quantity":
      return evaluateQuantityValue(param, state);
    case "expression":
      return evaluateExpressionValue(param, state);
    case "boolean":
      return scalarSuccess(
        { kind: "boolean", value: param.value },
        { revision: state.context.revision ?? params.stableDigest(param) },
      );
    case "enum": {
      const value: EvaluatedParamValue = {
        kind: "enum",
        value: param.value,
        ...(param.enumId === undefined ? {} : { enumId: param.enumId }),
      };
      return scalarSuccess(value, {
        revision: state.context.revision ?? params.stableDigest(param),
      });
    }
    case "string":
      return scalarSuccess(
        { kind: "string", value: param.value },
        { revision: state.context.revision ?? params.stableDigest(param) },
      );
    case "reference":
      return scalarSuccess(
        { kind: "reference", value: param.value },
        { revision: state.context.revision ?? params.stableDigest(param) },
      );
    case "query":
      return scalarSuccess(
        { kind: "query", value: param.value },
        { revision: state.context.revision ?? params.stableDigest(param) },
      );
    case "array":
      return evaluateArrayValue(param, state);
    case "tolerance":
      return evaluateToleranceValue(param, state);
    /* c8 ignore next 2 -- validateParamValue narrows the union */
    default:
      return evaluationFailure(
        makeError("invalidField", `Unknown ParamValue kind ${JSON.stringify((param as { kind?: unknown }).kind)}`, {
          field: "param.kind",
          reason: "unknownKind",
        }),
        { revision: state.context.revision },
      );
  }
}

/**
 * Evaluate any `ParamValue` variant.
 *
 * Expression values are always re-evaluated from the persisted text through
 * `evaluatePersistedExpressionV2`; the stored snapshot is never treated as the
 * value. Failures are explicit and never carry `value`.
 */
export function evaluateParamValue(input: unknown, context: ParamEvalContext = {}): ParamEvalResult {
  const normalized = normalizeEvalContext(context);
  if (normalized.ok === false)
    return evaluationFailure(normalized.error, { revision: contextRevision(context) });

  const checked = params.validateParamValue(input);
  if (checked.ok === false)
    return evaluationFailure(checked.error, { revision: normalized.value.revision });

  return evaluateCheckedParamValue(checked.value, { context: normalized.value });
}

// =============================================================================
// Field-bound evaluation (conditional/mutex validation + default unit)
// =============================================================================

export interface ParamFieldEvalSuccess extends ParamEvalSuccess {
  field: params.FieldSpec;
}

export type ParamFieldEvalResult = ParamFieldEvalSuccess | ParamEvalFailure;

function fieldValueKindDimension(kind: params.ValueKind): params.Dimension | undefined {
  switch (kind) {
    case "length":
      return params.LENGTH_DIMENSION;
    case "angle":
      return params.ANGLE_DIMENSION;
    case "number":
      return params.DIMENSIONLESS;
    default:
      return undefined;
  }
}

function fieldEffectiveUnit(field: params.FieldSpec): params.Unit {
  if (field.unit !== undefined)
    return field.unit;
  if (field.defaultUnit !== undefined)
    return field.defaultUnit;
  if (field.valueKind === "length")
    return "mm";
  if (field.valueKind === "angle")
    return "deg";
  return "unitless";
}

/**
 * Field values may arrive as bare scalars (validated by `validateFieldSpecs`)
 * or as canonical `ParamValue` objects. Coerce only the shapes the field
 * contract already accepts; everything else is handed to `validateParamValue`
 * unchanged so it fails closed there.
 */
function coerceFieldValue(field: params.FieldSpec, value: unknown): unknown {
  // Any plain record with an own `kind` is a ParamValue candidate, including
  // accessor/non-data discriminators: hand it to validateParamValue so those
  // shapes fail closed instead of being coerced into a quantity/number.
  if (isPlainObject(value) && Object.prototype.hasOwnProperty.call(value, "kind"))
    return value;
  if (
    field.valueKind === "length" ||
    field.valueKind === "angle" ||
    field.valueKind === "number"
  ) {
    if (typeof value === "number")
      return { kind: "number", value };
    if (
      isPlainObject(value) &&
      Object.prototype.hasOwnProperty.call(value, "value") &&
      Object.prototype.hasOwnProperty.call(value, "unit")
    ) {
      return { kind: "quantity", value };
    }
    return value;
  }
  if (field.valueKind === "boolean" && typeof value === "boolean")
    return { kind: "boolean", value };
  if (field.valueKind === "enum" && typeof value === "string")
    return { kind: "enum", value };
  if (field.valueKind === "string" && typeof value === "string")
    return { kind: "string", value };
  return value;
}

/**
 * Validate the whole field set (conditional required / mutex / unit / dimension
 * / min-max / tolerance applicability) and then evaluate the target field's
 * value with the field boundary (expected dimension and default unit).
 */
export function evaluateParamField(
  fields: readonly params.FieldSpec[],
  fieldName: string,
  values: Readonly<Record<string, unknown>>,
  context: ParamEvalContext = {},
): ParamFieldEvalResult {
  const checked = params.validateFieldSpecs(fields, values);
  if (checked.ok === false)
    return evaluationFailure(checked.error, { revision: contextRevision(context) });

  const field = checked.value.find((candidate) => candidate.name === fieldName);
  if (field === undefined) {
    return evaluationFailure(
      makeError("unknownField", `Unknown field ${JSON.stringify(fieldName)}`, {
        field: fieldName,
        reason: "unknownField",
      }),
      { revision: contextRevision(context) },
    );
  }

  const value = values[fieldName];
  if (value === undefined || value === null) {
    return evaluationFailure(
      makeError("invalidField", `Field ${JSON.stringify(fieldName)} has no value to evaluate`, {
        field: fieldName,
        reason: "missingValue",
      }),
      { revision: contextRevision(context) },
    );
  }

  const fieldContext: ParamEvalContext = { ...context };
  const numericDimension = fieldValueKindDimension(field.valueKind);
  if (numericDimension !== undefined) {
    fieldContext.expectedDimension = field.dimension ?? numericDimension;
    fieldContext.defaultUnit = fieldEffectiveUnit(field);
  } else if (field.valueKind === "tolerance" && field.tolerance?.dimensionKind !== undefined) {
    fieldContext.toleranceDimensionKind = field.tolerance.dimensionKind;
  }

  const result = evaluateParamValue(coerceFieldValue(field, value), fieldContext);
  if (result.ok === false)
    return result;
  return { ...result, field };
}

// =============================================================================
// Deterministic cache/evaluation key (separately named slots)
// =============================================================================

export interface ParamEvalKeyInput extends ParamVariableTables, params.ToleranceKeyInput {
  expr?: params.PersistedExpression;
  paramsVersion?: number;
  historyPosition?: number;
  expectedDimension?: params.Dimension;
  defaultUnit?: params.Unit;
}

export interface ParamEvalKey {
  expressionText: string | null;
  parserVersion: 1 | 2 | null;
  expressionDigest: string | null;
  paramsVersion: number | null;
  variablesDigest: string;
  variablesCount: number;
  queryVariablesCount: number;
  historyPosition: number | null;
  expectedDimension: string | null;
  defaultUnit: params.Unit | null;
  modelingToleranceDigest: string | null;
  solverLengthTolerance: params.ConvergenceTolerance | null;
  solverAngleTolerance: params.ConvergenceTolerance | null;
  kernelTolerance: params.ConvergenceTolerance | null;
  digest: string;
}

interface VariableKeyPayload {
  id: string | null;
  name: string;
  type: params.ParamVariableType;
  expression: {
    text: string;
    parserVersion: 1 | 2;
    expectedDimension: params.Dimension | null;
    defaultUnit: params.Unit | null;
  };
  historyPosition: number;
  paramsVersion: number;
}

interface QueryVariableKeyPayload {
  id: string | null;
  name: string;
  query: params.OpaqueQuerySpec;
  historyPosition: number;
  paramsVersion: number;
}

function variableKeyPayload(entry: IndexedRow<params.ParamVariableRow>): VariableKeyPayload {
  const row = entry.row;
  return {
    id: row.id ?? null,
    name: row.name,
    type: row.type,
    expression: {
      text: row.expression.text,
      parserVersion: row.expression.parserVersion,
      expectedDimension:
        row.expression.expectedDimension === undefined
          ? null
          : params.normalizeDimension(row.expression.expectedDimension),
      defaultUnit: row.expression.defaultUnit ?? null,
    },
    historyPosition: row.historyPosition,
    paramsVersion: row.paramsVersion,
  };
}

function queryVariableKeyPayload(entry: IndexedRow<params.QueryVariableRow>): QueryVariableKeyPayload {
  return {
    id: entry.row.id ?? null,
    name: entry.row.name,
    query: entry.row.query,
    historyPosition: entry.row.historyPosition,
    paramsVersion: entry.row.paramsVersion,
  };
}

/**
 * Build the deterministic parameter evaluation/cache key. Components are kept
 * in separately named slots; there is no unqualified `tolerance` field.
 */
export function buildParamEvalCacheKey(input: ParamEvalKeyInput = {}): params.ParamResult<ParamEvalKey> {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return failed("invalidField", "Cache key input must be an object", {
      field: "input",
      reason: "notAnObject",
    });
  }
  const contextResult = normalizeEvalContext({
    historyPosition: input.historyPosition,
    expectedDimension: input.expectedDimension,
    defaultUnit: input.defaultUnit,
    paramsVersion: input.paramsVersion,
    variables: input.variables,
    queryVariables: input.queryVariables,
  });
  if (contextResult.ok === false)
    return contextResult;
  const context = contextResult.value;

  const tableResult = buildVariableTable(context);
  if (tableResult.ok === false)
    return tableResult;
  const table = tableResult.value;

  let expressionText: string | null = null;
  let parserVersion: 1 | 2 | null = null;
  let expressionDigest: string | null = null;
  if (input.expr !== undefined) {
    const checked = params.validatePersistedExpression(input.expr);
    if (checked.ok === false)
      return checked;
    expressionText = checked.value.text;
    parserVersion = checked.value.parserVersion;
    try {
      expressionDigest = expressionV2.expressionDigestOf(checked.value);
    } catch (error) {
      return failed("invalidField", `Expression digest failed: ${messageOf(error)}`, {
        field: "expr",
        reason: "digestFailed",
      });
    }
  }

  const visibleNumeric = visibleRows(table.numeric, table.historyPosition);
  const visibleQuery = visibleRows(table.query, table.historyPosition);

  let paramsVersion: number | null = null;
  if (input.paramsVersion !== undefined) {
    const checked = validateParamsVersion(input.paramsVersion);
    if (checked.ok === false)
      return checked;
    paramsVersion = checked.value;
  } else {
    const versions = [
      ...visibleNumeric.map((entry) => entry.row.paramsVersion),
      ...visibleQuery.map((entry) => entry.row.paramsVersion),
    ];
    paramsVersion = versions.length > 0 ? Math.max(...versions) : null;
  }

  const variablesPayload = {
    historyPosition: table.historyPosition === END_OF_HISTORY ? null : table.historyPosition,
    variables: visibleNumeric.map(variableKeyPayload),
    queryVariables: visibleQuery.map(queryVariableKeyPayload),
  };
  const variablesDigest = params.stableDigest(variablesPayload);

  const toleranceResult = params.buildToleranceKeyComponents({
    modelingTolerance: input.modelingTolerance,
    solverLengthTolerance: input.solverLengthTolerance,
    solverAngleTolerance: input.solverAngleTolerance,
    kernelTolerance: input.kernelTolerance,
  });
  if (toleranceResult.ok === false)
    return toleranceResult;

  const expectedDimension =
    context.expectedDimension === undefined
      ? null
      : params.dimensionLabel(context.expectedDimension);
  const defaultUnit = context.defaultUnit ?? null;
  const historyPosition =
    context.historyPosition === END_OF_HISTORY ? null : context.historyPosition;

  const digest = params.stableDigest({
    expressionText,
    parserVersion,
    expressionDigest,
    paramsVersion,
    variablesDigest,
    historyPosition,
    expectedDimension,
    defaultUnit,
    modelingToleranceDigest: toleranceResult.value.modelingToleranceDigest,
    solverLengthTolerance: toleranceResult.value.solverLengthTolerance,
    solverAngleTolerance: toleranceResult.value.solverAngleTolerance,
    kernelTolerance: toleranceResult.value.kernelTolerance,
  });

  return succeeded({
    expressionText,
    parserVersion,
    expressionDigest,
    paramsVersion,
    variablesDigest,
    variablesCount: visibleNumeric.length,
    queryVariablesCount: visibleQuery.length,
    historyPosition,
    expectedDimension,
    defaultUnit,
    modelingToleranceDigest: toleranceResult.value.modelingToleranceDigest,
    solverLengthTolerance: toleranceResult.value.solverLengthTolerance,
    solverAngleTolerance: toleranceResult.value.solverAngleTolerance,
    kernelTolerance: toleranceResult.value.kernelTolerance,
    digest,
  });
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Configuration definitions, rules and configuration instances
 * (ADR-MAP-13, B-06c, additive shared contract slice).
 *
 * Scope: contract + pure validation/evaluation helpers only. No RPC,
 * backend, briefcase, BIS, UI or persistence wiring. This module does not
 * claim that any configuration capability is implemented in a service.
 *
 * Hard properties:
 * - A `ConfigDefinition` (properties, rules, visibility conditions, input
 *   propagations) is a Part Studio design fact. A `ConfigContext` is the set
 *   of selected values for one evaluation. Definitions are never rewritten by
 *   a selection.
 * - `unconfigured` (no configuration facts) and `configured` (configuration
 *   facts exist) are distinct. A configured workspace always evaluates rules:
 *   the default instance is completed and validated even without an explicit
 *   selection. A configured workspace may never degrade to `unconfigured`.
 * - One single base tree plus a versioned overlay. Rules produce an effective
 *   projection; base params/variables/suppression/part properties are cloned,
 *   never rewritten. No per-configuration feature tree is created.
 * - Configurations are version-pinned (`ConfigVersionRef` is always pinned;
 *   head/latest fallback is rejected) and carry a `configDefinitionVersion`.
 *   Cache/ref/tree/BOM keys include the resolved configuration digest, and
 *   cross-configuration reuse fails closed.
 * - Visibility conditions target configuration inputs/options only. Hiding an
 *   input or option never clears its value, never changes suppression and never
 *   stops evaluation.
 * - Overlay cleanup is an explicit pure plan: reject-if-referenced by default,
 *   or cascade-cleanup with an explicit next definition version. No orphan
 *   rule/condition/propagation is produced and nothing is partially changed.
 *
 * Determinism: canonical JSON (sorted keys, preserved arrays) + in-package
 * SHA-256. No Node-only imports, no new dependencies, no Date/random.
 */

import {
  ANGLE_DIMENSION,
  convertQuantity,
  dimensionEquals,
  DIMENSIONLESS,
  isQuantity,
  LENGTH_DIMENSION,
  type PersistedExpression,
  type Quantity,
  validatePersistedExpression,
  validateQuantity,
} from "./params.js";
import { stableStringifyJson } from "./canonical-json.js";
import { stableStringify } from "./query.js";
import { sha256Hex } from "./sha256.js";
import type { PinnedVersionRef } from "./identity.js";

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

// =============================================================================
// Version constants
// =============================================================================

/** DTO/serialization schema version supported by this reader. */
export const CONFIG_SCHEMA_VERSION = "1";

/** Canonicalization algorithm version mixed into resolved configuration digests. */
export const CONFIG_CANONICALIZATION_VERSION = "map-config-canon-1";

/** Tree/BOM/visibility projection schema version. */
export const CONFIG_PROJECTION_SCHEMA_VERSION = "map-config-projection-1";

export const CONFIG_PROPERTY_KINDS = Object.freeze(["list", "range", "checkbox"] as const);
export const CONFIG_VALUE_TYPES = Object.freeze(["number", "length", "angle"] as const);
export const CONFIG_RULE_KINDS = Object.freeze([
  "feature.suppression",
  "feature.parameter",
  "variable.override",
  "part.property",
] as const);
export const CONFIG_INPUT_VALUE_TYPES = Object.freeze([
  "number",
  "length",
  "angle",
  "boolean",
  "string",
] as const);

/** Complete evaluation/cache key inputs; every field is semantic. */
export const CONFIG_CACHE_KEY_FIELDS = Object.freeze([
  "documentRef",
  "workspaceRef",
  "versionRef",
  "featureId",
  "portId",
  "paramsVersion",
  "definitionVersion",
  "queryResolutionDigest",
  "revision",
  "kernel",
  "solver",
  "tolerances",
  "seed",
] as const);

// =============================================================================
// Result and errors
// =============================================================================

export type ConfigErrorCode =
  | "invalidDefinition"
  | "duplicateDefinitionId"
  | "unknownHighConfigSchemaVersion"
  | "unsupportedConfigSchemaVersion"
  | "invalidVersionRef"
  | "invalidSelection"
  | "unknownProperty"
  | "unknownOption"
  | "duplicateSelection"
  | "incompleteSelection"
  | "unexpectedSelection"
  | "unknownKey"
  | "invalidRule"
  | "overlappingRules"
  | "configRequired"
  | "invalidConfigContext"
  | "configuredWorkspaceRequiresContext"
  | "missingDefinitionForConfiguredContext"
  | "definitionVersionMismatch"
  | "configVersionMismatch"
  | "unsupportedConfigExpression"
  | "unknownChoice"
  | "cacheKeyIncomplete"
  | "cacheKeyRequired"
  | "invalidCacheEntry"
  | "cacheKeyCollision"
  | "cacheMiss"
  | "configDigestMismatch"
  | "crossConfigReuse"
  | "crossConfigResolution"
  | "missingConfigTarget"
  | "staleReference"
  | "invalidCommand"
  | "invalidBaseRevision"
  | "staleConfig"
  | "invalidReference"
  | "invalidProjection"
  | "bomBlocked"
  | "invalidPartProperty"
  | "invalidPropagation"
  | "propagationVersionMismatch"
  | "propagationTypeMismatch"
  | "duplicatePropagationTarget"
  | "configTargetReferenced"
  | "unresolvedOptionRemap"
  | "invalidOverlayTarget"
  | "duplicateOverlayTarget"
  | "invalidBaseTree";

export interface ConfigError {
  code: ConfigErrorCode;
  message: string;
  details?: Readonly<Record<string, unknown>>;
}

export interface ConfigSuccess<T> {
  ok: true;
  value: T;
}

export interface ConfigFailure {
  ok: false;
  error: ConfigError;
}

/** Contract validation/evaluation result; failures never carry a value. */
export type ConfigResult<T> = ConfigSuccess<T> | ConfigFailure;

function succeed<T>(value: T): ConfigSuccess<T> {
  return { ok: true, value };
}

function fail(
  code: ConfigErrorCode,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): ConfigFailure {
  const error: ConfigError = { code, message };
  if (details !== undefined) {
    error.details = details;
  }
  return { ok: false, error };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function firstUnknownKey(
  record: Record<string, unknown>,
  allowed: readonly string[],
): string | undefined {
  const allowedSet = new Set(allowed);
  return Object.keys(record).find((key) => !allowedSet.has(key));
}

/**
 * Copy an own JSON key without invoking the inherited `__proto__` setter. A
 * plain `result[key] = value` assignment drops an own `"__proto__"` key and
 * mutates the clone's prototype instead.
 */
function setOwnValue(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

/** JSON-safe deep clone; quantities are plain objects, so this is lossless. */
function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      setOwnValue(result, key, cloneValue(value[key]));
    }
    return result as T;
  }
  return value;
}

function digestOf(value: unknown): string {
  return `sha256:${sha256Hex(stableStringifyJson(value))}`;
}

// =============================================================================
// Workspace / version pin (never head)
// =============================================================================

export interface ConfigWorkspaceRef {
  documentId: string;
  workspaceId: string;
}

/**
 * Exact pinned configuration version. Structurally the identity module's
 * `PinnedVersionRef`; there is deliberately no head/latest variant.
 */
export type ConfigVersionRef = PinnedVersionRef;

const VERSION_REF_KEYS = ["kind", "changesetId", "changesetIndex", "namedVersionId"] as const;
const HEAD_LIKE = new Set(["head", "latest", "tip", "current"]);

function isHeadLike(value: unknown): boolean {
  return typeof value === "string" && HEAD_LIKE.has(value.trim().toLowerCase());
}

export function validateConfigVersionRef(input: unknown): ConfigResult<ConfigVersionRef> {
  if (!isPlainObject(input)) {
    return fail("invalidVersionRef", "ConfigVersionRef must be an object");
  }
  const unknownKey = firstUnknownKey(input, VERSION_REF_KEYS);
  if (unknownKey !== undefined) {
    return fail("invalidVersionRef", `ConfigVersionRef does not allow field "${unknownKey}"`, {
      field: unknownKey,
    });
  }
  if (input.kind !== "pinned") {
    return fail(
      "invalidVersionRef",
      "ConfigVersionRef must be pinned; head/latest fallback is forbidden",
      { kind: input.kind ?? null },
    );
  }

  let changesetId: string | undefined;
  if (hasOwn(input, "changesetId")) {
    if (!isNonEmptyString(input.changesetId) || isHeadLike(input.changesetId)) {
      return fail("invalidVersionRef", "changesetId must be a concrete non-head id", {
        field: "changesetId",
      });
    }
    changesetId = input.changesetId;
  }

  let changesetIndex: number | undefined;
  if (hasOwn(input, "changesetIndex")) {
    if (
      typeof input.changesetIndex !== "number" ||
      !Number.isInteger(input.changesetIndex) ||
      input.changesetIndex < 0
    ) {
      return fail("invalidVersionRef", "changesetIndex must be a non-negative integer", {
        field: "changesetIndex",
      });
    }
    changesetIndex = input.changesetIndex;
  }

  let namedVersionId: string | undefined;
  if (hasOwn(input, "namedVersionId")) {
    if (!isNonEmptyString(input.namedVersionId) || isHeadLike(input.namedVersionId)) {
      return fail("invalidVersionRef", "namedVersionId must be a concrete non-head id", {
        field: "namedVersionId",
      });
    }
    namedVersionId = input.namedVersionId;
  }

  if (
    changesetId === undefined &&
    changesetIndex === undefined &&
    namedVersionId === undefined
  ) {
    return fail("invalidVersionRef", "ConfigVersionRef requires at least one concrete version pin");
  }

  return succeed({
    kind: "pinned",
    ...(changesetId === undefined ? {} : { changesetId }),
    ...(changesetIndex === undefined ? {} : { changesetIndex }),
    ...(namedVersionId === undefined ? {} : { namedVersionId }),
  });
}

/** Deterministic identity label for a pinned version (cache-key component). */
export function configVersionKey(input: unknown): ConfigResult<string> {
  const checked = validateConfigVersionRef(input);
  if (checked.ok === false) return checked;
  return succeed(stableStringifyJson(checked.value));
}

function validateWorkspaceRef(input: unknown, path: string): ConfigResult<ConfigWorkspaceRef> {
  if (!isPlainObject(input)) {
    return fail("invalidDefinition", `${path} must be an object`);
  }
  const unknownKey = firstUnknownKey(input, ["documentId", "workspaceId"]);
  if (unknownKey !== undefined) {
    return fail("invalidDefinition", `${path} does not allow field "${unknownKey}"`, {
      field: unknownKey,
    });
  }
  if (!isNonEmptyString(input.documentId)) {
    return fail("invalidDefinition", `${path}.documentId must be a non-empty string`);
  }
  if (!isNonEmptyString(input.workspaceId)) {
    return fail("invalidDefinition", `${path}.workspaceId must be a non-empty string`);
  }
  return succeed({ documentId: input.documentId, workspaceId: input.workspaceId });
}

function sameVersionRef(left: ConfigVersionRef, right: ConfigVersionRef): boolean {
  return stableStringifyJson(left) === stableStringifyJson(right);
}

// =============================================================================
// Scalars / properties / value sources / predicates
// =============================================================================

/** Configuration scalar: finite number, string, boolean, or a unit-aware Quantity. */
export type ConfigScalarValue = number | string | boolean | Quantity;

export interface ConfigListOptionDef {
  optionId: string;
  value: ConfigScalarValue;
}

export interface ConfigListPropertyDef {
  propertyId: string;
  name: string;
  kind: "list";
  options: ConfigListOptionDef[];
  defaultOptionId: string;
}

export interface ConfigRangePropertyDef {
  propertyId: string;
  name: string;
  kind: "range";
  valueType: "number" | "length" | "angle";
  minimum: Quantity;
  maximum: Quantity;
  step?: Quantity;
  defaultValue: Quantity;
}

export interface ConfigCheckboxPropertyDef {
  propertyId: string;
  name: string;
  kind: "checkbox";
  defaultValue: boolean;
}

export type ConfigPropertyDef =
  | ConfigListPropertyDef
  | ConfigRangePropertyDef
  | ConfigCheckboxPropertyDef;

export type ConfigValueSource =
  | { kind: "constant"; value: ConfigScalarValue }
  | { kind: "property"; propertyId: string }
  | { kind: "expression"; expression: PersistedExpression }
  | {
      kind: "listChoice";
      propertyId: string;
      choices: Array<{ optionId: string; value: ConfigScalarValue }>;
    };

export type ConfigPredicate =
  | { propertyId: string; equals: ConfigScalarValue }
  | { and: ConfigPredicate[] }
  | { or: ConfigPredicate[] }
  | { not: ConfigPredicate };

export interface ConfigFeatureSuppressionRule {
  ruleId: string;
  kind: "feature.suppression";
  target: { featureId: string };
  suppressed: ConfigPredicate;
}

export interface ConfigFeatureParameterRule {
  ruleId: string;
  kind: "feature.parameter";
  target: { featureId: string; fieldKey: string };
  value: ConfigValueSource;
}

export interface ConfigVariableOverrideRule {
  ruleId: string;
  kind: "variable.override";
  target: { variableId: string };
  value: ConfigValueSource;
}

export interface ConfigPartPropertyRule {
  ruleId: string;
  kind: "part.property";
  target: { partId: string; propertyId: string };
  value: ConfigValueSource;
}

export type ConfigRule =
  | ConfigFeatureSuppressionRule
  | ConfigFeatureParameterRule
  | ConfigVariableOverrideRule
  | ConfigPartPropertyRule;

/**
 * Visibility condition for a configuration input or a single list option.
 * Conditions are declaration-ordered; the first true predicate makes the
 * target visible, and no true predicate hides it. Hidden targets keep their
 * values and still participate in evaluation.
 */
export interface ConfigVisibilityCondition {
  conditionId: string;
  targetPropertyId: string;
  targetOptionId?: string;
  visible: ConfigPredicate;
}

export type ConfigInputValueType = "number" | "length" | "angle" | "boolean" | "string";

/**
 * Explicit Part Studio -> Assembly input propagation. Source and target are
 * pinned; there is no name matching and no head fallback. Resolution never
 * writes back to the source workspace.
 */
export interface ConfigInputPropagation {
  propagationId: string;
  sourcePropertyId: string;
  sourceWorkspaceRef: ConfigWorkspaceRef;
  sourceVersionRef: ConfigVersionRef;
  sourceConfigDefinitionVersion: string;
  targetInputId: string;
  valueType: ConfigInputValueType;
  required: boolean;
}

export interface ConfigDefinition {
  workspaceRef: ConfigWorkspaceRef;
  configSchemaVersion: string;
  configDefinitionVersion: string;
  properties: ConfigPropertyDef[];
  rules: ConfigRule[];
  visibilityConditions: ConfigVisibilityCondition[];
  inputPropagations: ConfigInputPropagation[];
}

// -----------------------------------------------------------------------------
// Scalar helpers
// -----------------------------------------------------------------------------

function validateScalar(
  input: unknown,
  path: string,
  code: ConfigErrorCode,
): ConfigResult<ConfigScalarValue> {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) {
      return fail(code, `${path} must be a finite number`);
    }
    return succeed(input);
  }
  if (typeof input === "string" || typeof input === "boolean") {
    return succeed(input);
  }
  if (isPlainObject(input)) {
    const checked = validateQuantity(input);
    if (checked.ok === false) {
      return fail(code, `${path} is not a valid Quantity`, {
        cause: checked.error.code,
      });
    }
    return succeed(checked.value);
  }
  return fail(code, `${path} must be a scalar (number/string/boolean/Quantity)`);
}

function scalarValuesEqual(left: ConfigScalarValue, right: ConfigScalarValue): boolean {
  if (isQuantity(left) && isQuantity(right)) {
    return left.unit === right.unit && left.value === right.value;
  }
  return left === right;
}

function scalarMatchesValueType(value: ConfigScalarValue, valueType: ConfigInputValueType): boolean {
  switch (valueType) {
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "number":
      if (typeof value === "number") return Number.isFinite(value);
      return isQuantity(value) && dimensionEquals(value.dimension, DIMENSIONLESS);
    case "length":
      return isQuantity(value) && dimensionEquals(value.dimension, LENGTH_DIMENSION);
    case "angle":
      return isQuantity(value) && dimensionEquals(value.dimension, ANGLE_DIMENSION);
    default:
      return false;
  }
}

function propertySupportsValueType(
  property: ConfigPropertyDef,
  valueType: ConfigInputValueType,
): boolean {
  if (property.kind === "range") {
    return property.valueType === valueType;
  }
  if (property.kind === "checkbox") {
    return valueType === "boolean";
  }
  return property.options.every((option) => scalarMatchesValueType(option.value, valueType));
}

function dimensionForValueType(valueType: "number" | "length" | "angle") {
  if (valueType === "length") return LENGTH_DIMENSION;
  if (valueType === "angle") return ANGLE_DIMENSION;
  return DIMENSIONLESS;
}

function validateRangeQuantity(
  input: unknown,
  valueType: "number" | "length" | "angle",
  path: string,
): ConfigResult<Quantity> {
  const checked = validateQuantity(input);
  if (checked.ok === false) {
    return fail("invalidDefinition", `${path} must be a Quantity`, {
      cause: checked.error.code,
    });
  }
  if (!dimensionEquals(checked.value.dimension, dimensionForValueType(valueType))) {
    return fail("invalidDefinition", `${path} does not match valueType ${valueType}`, {
      valueType,
      unit: checked.value.unit,
    });
  }
  return succeed(checked.value);
}

// -----------------------------------------------------------------------------
// Predicates and value sources
// -----------------------------------------------------------------------------

function validatePredicate(
  input: unknown,
  propertiesById: ReadonlyMap<string, ConfigPropertyDef>,
  path: string,
): ConfigResult<ConfigPredicate> {
  if (!isPlainObject(input)) {
    return fail("invalidRule", `${path} must be an object`);
  }
  const operatorKeys = ["and", "or", "not"].filter((key) => hasOwn(input, key));
  if (operatorKeys.length > 0) {
    if (operatorKeys.length !== 1 || Object.keys(input).length !== 1) {
      return fail("invalidRule", `${path} must use exactly one logical operator`);
    }
    const operator = operatorKeys[0];
    if (operator === "not") {
      const nested = validatePredicate(input.not, propertiesById, `${path}.not`);
      if (nested.ok === false) return nested;
      return succeed({ not: nested.value });
    }
    const operandsInput = input[operator];
    if (!Array.isArray(operandsInput) || operandsInput.length === 0) {
      return fail("invalidRule", `${path}.${operator} must be a non-empty array`);
    }
    const operands: ConfigPredicate[] = [];
    for (const [index, operand] of operandsInput.entries()) {
      const checked = validatePredicate(operand, propertiesById, `${path}.${operator}[${index}]`);
      if (checked.ok === false) return checked;
      operands.push(checked.value);
    }
    return succeed(operator === "and" ? { and: operands } : { or: operands });
  }

  const unknownKey = firstUnknownKey(input, ["propertyId", "equals"]);
  if (unknownKey !== undefined) {
    return fail("invalidRule", `${path} does not allow field "${unknownKey}"`, {
      field: unknownKey,
    });
  }
  if (!isNonEmptyString(input.propertyId) || !propertiesById.has(input.propertyId)) {
    return fail("invalidRule", `${path} references an unknown configuration property`, {
      propertyId: input.propertyId ?? null,
    });
  }
  if (!hasOwn(input, "equals")) {
    return fail("invalidRule", `${path} requires an equals value`);
  }
  const equals = validateScalar(input.equals, `${path}.equals`, "invalidRule");
  if (equals.ok === false) return equals;
  return succeed({ propertyId: input.propertyId, equals: equals.value });
}

function validateValueSource(
  input: unknown,
  propertiesById: ReadonlyMap<string, ConfigPropertyDef>,
  path: string,
): ConfigResult<ConfigValueSource> {
  if (!isPlainObject(input)) {
    return fail("invalidRule", `${path} must be an object`);
  }
  const kind = input.kind;
  if (!["constant", "property", "expression", "listChoice"].includes(kind as string)) {
    return fail("invalidRule", `${path} has unknown value source kind`, {
      kind: kind ?? null,
    });
  }

  if (kind === "constant") {
    const unknownKey = firstUnknownKey(input, ["kind", "value"]);
    if (unknownKey !== undefined) {
      return fail("invalidRule", `${path} does not allow field "${unknownKey}"`);
    }
    if (!hasOwn(input, "value")) {
      return fail("invalidRule", `${path} requires a constant value`);
    }
    const value = validateScalar(input.value, `${path}.value`, "invalidRule");
    if (value.ok === false) return value;
    return succeed({ kind: "constant", value: value.value });
  }

  if (kind === "property") {
    const unknownKey = firstUnknownKey(input, ["kind", "propertyId"]);
    if (unknownKey !== undefined) {
      return fail("invalidRule", `${path} does not allow field "${unknownKey}"`);
    }
    if (!isNonEmptyString(input.propertyId) || !propertiesById.has(input.propertyId)) {
      return fail("invalidRule", `${path} references an unknown configuration property`, {
        propertyId: input.propertyId ?? null,
      });
    }
    return succeed({ kind: "property", propertyId: input.propertyId });
  }

  if (kind === "expression") {
    const unknownKey = firstUnknownKey(input, ["kind", "expression"]);
    if (unknownKey !== undefined) {
      return fail("invalidRule", `${path} does not allow field "${unknownKey}"`);
    }
    if (!hasOwn(input, "expression")) {
      return fail("invalidRule", `${path} requires an expression`);
    }
    const expression = validatePersistedExpression(input.expression);
    if (expression.ok === false) {
      return fail("invalidRule", `${path}.expression is not a persisted expression`, {
        cause: expression.error.code,
      });
    }
    return succeed({ kind: "expression", expression: expression.value });
  }

  // listChoice: every option of the referenced list must map to a same-shape
  // target value. No name/position guessing.
  const listChoiceUnknownKey = firstUnknownKey(input, ["kind", "propertyId", "choices"]);
  if (listChoiceUnknownKey !== undefined) {
    return fail("invalidRule", `${path} does not allow field "${listChoiceUnknownKey}"`);
  }
  if (!isNonEmptyString(input.propertyId)) {
    return fail("invalidRule", `${path}.propertyId must be a non-empty string`);
  }
  const property = propertiesById.get(input.propertyId);
  if (property === undefined) {
    return fail("invalidRule", `${path} references an unknown configuration property`, {
      propertyId: input.propertyId,
    });
  }
  if (property.kind !== "list") {
    return fail("invalidRule", `${path}.propertyId must reference a list property`, {
      propertyId: input.propertyId,
      kind: property.kind,
    });
  }
  if (!Array.isArray(input.choices) || input.choices.length === 0) {
    return fail("invalidRule", `${path}.choices must be a non-empty array`);
  }
  const optionIds = new Set(property.options.map((option) => option.optionId));
  const seen = new Set<string>();
  const choices: Array<{ optionId: string; value: ConfigScalarValue }> = [];
  for (const [index, rawChoice] of input.choices.entries()) {
    const choicePath = `${path}.choices[${index}]`;
    if (!isPlainObject(rawChoice)) {
      return fail("invalidRule", `${choicePath} must be an object`);
    }
    const choiceUnknownKey = firstUnknownKey(rawChoice, ["optionId", "value"]);
    if (choiceUnknownKey !== undefined) {
      return fail("invalidRule", `${choicePath} does not allow field "${choiceUnknownKey}"`);
    }
    if (!isNonEmptyString(rawChoice.optionId) || !optionIds.has(rawChoice.optionId)) {
      return fail("invalidRule", `${choicePath} references an unknown option`, {
        optionId: rawChoice.optionId ?? null,
      });
    }
    if (seen.has(rawChoice.optionId)) {
      return fail("invalidRule", `${choicePath} duplicates option ${rawChoice.optionId}`);
    }
    if (!hasOwn(rawChoice, "value")) {
      return fail("invalidRule", `${choicePath} requires a value`);
    }
    const value = validateScalar(rawChoice.value, `${choicePath}.value`, "invalidRule");
    if (value.ok === false) return value;
    seen.add(rawChoice.optionId);
    choices.push({ optionId: rawChoice.optionId, value: value.value });
  }
  if (seen.size !== property.options.length) {
    const missing = property.options
      .map((option) => option.optionId)
      .filter((optionId) => !seen.has(optionId));
    return fail("invalidRule", `${path}.choices must map every list option`, { missing });
  }
  choices.sort((left, right) => left.optionId.localeCompare(right.optionId));
  return succeed({ kind: "listChoice", propertyId: input.propertyId, choices });
}

// -----------------------------------------------------------------------------
// Property definitions
// -----------------------------------------------------------------------------

function validatePropertyDef(input: unknown, path: string): ConfigResult<ConfigPropertyDef> {
  if (!isPlainObject(input)) {
    return fail("invalidDefinition", `${path} must be an object`);
  }
  if (!isNonEmptyString(input.propertyId)) {
    return fail("invalidDefinition", `${path}.propertyId must be a non-empty string`);
  }
  if (!isNonEmptyString(input.name)) {
    return fail("invalidDefinition", `${path}.name must be a non-empty string`);
  }
  if (!CONFIG_PROPERTY_KINDS.includes(input.kind as never)) {
    return fail("invalidDefinition", `${path}.kind is unsupported`, {
      kind: input.kind ?? null,
    });
  }

  if (input.kind === "list") {
    const unknownKey = firstUnknownKey(input, [
      "propertyId",
      "name",
      "kind",
      "options",
      "defaultOptionId",
    ]);
    if (unknownKey !== undefined) {
      return fail("invalidDefinition", `${path} does not allow field "${unknownKey}"`);
    }
    if (!Array.isArray(input.options) || input.options.length === 0) {
      return fail("invalidDefinition", `${path}.options must be a non-empty array`);
    }
    const options: ConfigListOptionDef[] = [];
    const optionIds = new Set<string>();
    for (const [index, rawOption] of input.options.entries()) {
      const optionPath = `${path}.options[${index}]`;
      if (!isPlainObject(rawOption)) {
        return fail("invalidDefinition", `${optionPath} must be an object`);
      }
      const optionUnknownKey = firstUnknownKey(rawOption, ["optionId", "value"]);
      if (optionUnknownKey !== undefined) {
        return fail("invalidDefinition", `${optionPath} does not allow field "${optionUnknownKey}"`);
      }
      if (!isNonEmptyString(rawOption.optionId)) {
        return fail("invalidDefinition", `${optionPath}.optionId must be a non-empty string`);
      }
      if (optionIds.has(rawOption.optionId)) {
        return fail("invalidDefinition", `${optionPath} duplicates option ${rawOption.optionId}`);
      }
      if (!hasOwn(rawOption, "value")) {
        return fail("invalidDefinition", `${optionPath} requires a value`);
      }
      const value = validateScalar(rawOption.value, `${optionPath}.value`, "invalidDefinition");
      if (value.ok === false) return value;
      optionIds.add(rawOption.optionId);
      options.push({ optionId: rawOption.optionId, value: value.value });
    }
    if (!isNonEmptyString(input.defaultOptionId) || !optionIds.has(input.defaultOptionId)) {
      return fail("invalidDefinition", `${path}.defaultOptionId must reference an option`, {
        defaultOptionId: input.defaultOptionId ?? null,
      });
    }
    return succeed({
      propertyId: input.propertyId,
      name: input.name,
      kind: "list",
      options,
      defaultOptionId: input.defaultOptionId,
    });
  }

  if (input.kind === "range") {
    const unknownKey = firstUnknownKey(input, [
      "propertyId",
      "name",
      "kind",
      "valueType",
      "minimum",
      "maximum",
      "step",
      "defaultValue",
    ]);
    if (unknownKey !== undefined) {
      return fail("invalidDefinition", `${path} does not allow field "${unknownKey}"`);
    }
    if (!CONFIG_VALUE_TYPES.includes(input.valueType as never)) {
      return fail("invalidDefinition", `${path}.valueType is unsupported`, {
        valueType: input.valueType ?? null,
      });
    }
    const valueType = input.valueType as "number" | "length" | "angle";
    const minimum = validateRangeQuantity(input.minimum, valueType, `${path}.minimum`);
    if (minimum.ok === false) return minimum;
    const maximum = validateRangeQuantity(input.maximum, valueType, `${path}.maximum`);
    if (maximum.ok === false) return maximum;
    const maximumInMinUnit = convertQuantity(maximum.value, minimum.value.unit);
    if (maximumInMinUnit.ok === false) {
      return fail("invalidDefinition", `${path}.maximum cannot be converted to minimum unit`, {
        cause: maximumInMinUnit.error.code,
      });
    }
    if (minimum.value.value > maximumInMinUnit.value.value) {
      return fail("invalidDefinition", `${path}.minimum must not exceed maximum`);
    }
    const defaultValue = validateRangeQuantity(
      input.defaultValue,
      valueType,
      `${path}.defaultValue`,
    );
    if (defaultValue.ok === false) return defaultValue;
    const defaultInMinUnit = convertQuantity(defaultValue.value, minimum.value.unit);
    if (defaultInMinUnit.ok === false) {
      return fail("invalidDefinition", `${path}.defaultValue cannot be converted to minimum unit`);
    }
    const defaultNumber = defaultInMinUnit.value.value;
    if (defaultNumber < minimum.value.value || defaultNumber > maximumInMinUnit.value.value) {
      return fail("invalidDefinition", `${path}.defaultValue is out of bounds`, {
        defaultValue: defaultInMinUnit.value,
        minimum: minimum.value,
        maximum: maximumInMinUnit.value,
      });
    }

    let step: Quantity | undefined;
    if (input.step !== undefined) {
      const checkedStep = validateRangeQuantity(input.step, valueType, `${path}.step`);
      if (checkedStep.ok === false) return checkedStep;
      const stepInMinUnit = convertQuantity(checkedStep.value, minimum.value.unit);
      if (stepInMinUnit.ok === false) {
        return fail("invalidDefinition", `${path}.step cannot be converted to minimum unit`);
      }
      if (stepInMinUnit.value.value <= 0) {
        return fail("invalidDefinition", `${path}.step must be positive`);
      }
      step = stepInMinUnit.value;
    }

    return succeed({
      propertyId: input.propertyId,
      name: input.name,
      kind: "range",
      valueType,
      minimum: minimum.value,
      maximum: maximumInMinUnit.value,
      ...(step === undefined ? {} : { step }),
      defaultValue: defaultInMinUnit.value,
    });
  }

  // checkbox
  const checkboxUnknownKey = firstUnknownKey(input, ["propertyId", "name", "kind", "defaultValue"]);
  if (checkboxUnknownKey !== undefined) {
    return fail("invalidDefinition", `${path} does not allow field "${checkboxUnknownKey}"`);
  }
  if (typeof input.defaultValue !== "boolean") {
    return fail("invalidDefinition", `${path}.defaultValue must be a boolean`);
  }
  return succeed({
    propertyId: input.propertyId,
    name: input.name,
    kind: "checkbox",
    defaultValue: input.defaultValue,
  });
}

// -----------------------------------------------------------------------------
// Rules / visibility / propagation
// -----------------------------------------------------------------------------

export function configRuleTargetKey(rule: ConfigRule): string {
  switch (rule.kind) {
    case "feature.suppression":
      return `feature.suppression|${rule.target.featureId}`;
    case "feature.parameter":
      return `feature.parameter|${rule.target.featureId}|${rule.target.fieldKey}`;
    case "variable.override":
      return `variable.override|${rule.target.variableId}`;
    case "part.property":
      return `part.property|${rule.target.partId}|${rule.target.propertyId}`;
  }
}

function validateRule(
  input: unknown,
  propertiesById: ReadonlyMap<string, ConfigPropertyDef>,
  path: string,
): ConfigResult<ConfigRule> {
  if (!isPlainObject(input)) {
    return fail("invalidRule", `${path} must be an object`);
  }
  if (!isNonEmptyString(input.ruleId)) {
    return fail("invalidRule", `${path}.ruleId must be a non-empty string`);
  }
  const kind = input.kind;
  if (!CONFIG_RULE_KINDS.includes(kind as never)) {
    return fail("invalidRule", `${path} has unknown rule kind`, { kind: kind ?? null });
  }

  if (kind === "feature.suppression") {
    const unknownKey = firstUnknownKey(input, ["ruleId", "kind", "target", "suppressed"]);
    if (unknownKey !== undefined) {
      return fail("invalidRule", `${path} does not allow field "${unknownKey}"`);
    }
    if (!isPlainObject(input.target) || !isNonEmptyString(input.target.featureId)) {
      return fail("invalidRule", `${path}.target.featureId must be a non-empty string`);
    }
    const targetUnknownKey = firstUnknownKey(input.target, ["featureId"]);
    if (targetUnknownKey !== undefined) {
      return fail("invalidRule", `${path}.target does not allow field "${targetUnknownKey}"`);
    }
    const predicate = validatePredicate(input.suppressed, propertiesById, `${path}.suppressed`);
    if (predicate.ok === false) return predicate;
    return succeed({
      ruleId: input.ruleId,
      kind: "feature.suppression",
      target: { featureId: input.target.featureId },
      suppressed: predicate.value,
    });
  }

  if (kind === "feature.parameter") {
    const unknownKey = firstUnknownKey(input, ["ruleId", "kind", "target", "value"]);
    if (unknownKey !== undefined) {
      return fail("invalidRule", `${path} does not allow field "${unknownKey}"`);
    }
    if (
      !isPlainObject(input.target) ||
      !isNonEmptyString(input.target.featureId) ||
      !isNonEmptyString(input.target.fieldKey)
    ) {
      return fail("invalidRule", `${path}.target requires featureId and fieldKey`);
    }
    const targetUnknownKey = firstUnknownKey(input.target, ["featureId", "fieldKey"]);
    if (targetUnknownKey !== undefined) {
      return fail("invalidRule", `${path}.target does not allow field "${targetUnknownKey}"`);
    }
    const value = validateValueSource(input.value, propertiesById, `${path}.value`);
    if (value.ok === false) return value;
    return succeed({
      ruleId: input.ruleId,
      kind: "feature.parameter",
      target: { featureId: input.target.featureId, fieldKey: input.target.fieldKey },
      value: value.value,
    });
  }

  if (kind === "variable.override") {
    const unknownKey = firstUnknownKey(input, ["ruleId", "kind", "target", "value"]);
    if (unknownKey !== undefined) {
      return fail("invalidRule", `${path} does not allow field "${unknownKey}"`);
    }
    if (!isPlainObject(input.target) || !isNonEmptyString(input.target.variableId)) {
      return fail("invalidRule", `${path}.target.variableId must be a non-empty string`);
    }
    const targetUnknownKey = firstUnknownKey(input.target, ["variableId"]);
    if (targetUnknownKey !== undefined) {
      return fail("invalidRule", `${path}.target does not allow field "${targetUnknownKey}"`);
    }
    const value = validateValueSource(input.value, propertiesById, `${path}.value`);
    if (value.ok === false) return value;
    return succeed({
      ruleId: input.ruleId,
      kind: "variable.override",
      target: { variableId: input.target.variableId },
      value: value.value,
    });
  }

  // part.property
  const partPropertyUnknownKey = firstUnknownKey(input, ["ruleId", "kind", "target", "value"]);
  if (partPropertyUnknownKey !== undefined) {
    return fail("invalidRule", `${path} does not allow field "${partPropertyUnknownKey}"`);
  }
  if (
    !isPlainObject(input.target) ||
    !isNonEmptyString(input.target.partId) ||
    !isNonEmptyString(input.target.propertyId)
  ) {
    return fail("invalidRule", `${path}.target requires partId and propertyId`);
  }
  const partPropertyTargetUnknownKey = firstUnknownKey(input.target, ["partId", "propertyId"]);
  if (partPropertyTargetUnknownKey !== undefined) {
    return fail("invalidRule", `${path}.target does not allow field "${partPropertyTargetUnknownKey}"`);
  }
  const partPropertyValue = validateValueSource(input.value, propertiesById, `${path}.value`);
  if (partPropertyValue.ok === false) return partPropertyValue;
  return succeed({
    ruleId: input.ruleId,
    kind: "part.property",
    target: { partId: input.target.partId, propertyId: input.target.propertyId },
    value: partPropertyValue.value,
  });
}

function validateVisibilityCondition(
  input: unknown,
  propertiesById: ReadonlyMap<string, ConfigPropertyDef>,
  path: string,
): ConfigResult<ConfigVisibilityCondition> {
  if (!isPlainObject(input)) {
    return fail("invalidDefinition", `${path} must be an object`);
  }
  const unknownKey = firstUnknownKey(input, [
    "conditionId",
    "targetPropertyId",
    "targetOptionId",
    "visible",
  ]);
  if (unknownKey !== undefined) {
    return fail("invalidDefinition", `${path} does not allow field "${unknownKey}"`);
  }
  if (!isNonEmptyString(input.conditionId)) {
    return fail("invalidDefinition", `${path}.conditionId must be a non-empty string`);
  }
  if (!isNonEmptyString(input.targetPropertyId)) {
    return fail("invalidDefinition", `${path}.targetPropertyId must be a non-empty string`);
  }
  const property = propertiesById.get(input.targetPropertyId);
  if (property === undefined) {
    return fail("invalidDefinition", `${path} targets an unknown configuration input`, {
      targetPropertyId: input.targetPropertyId,
    });
  }
  let targetOptionId: string | undefined;
  if (hasOwn(input, "targetOptionId")) {
    if (!isNonEmptyString(input.targetOptionId)) {
      return fail("invalidDefinition", `${path}.targetOptionId must be a non-empty string`);
    }
    if (property.kind !== "list") {
      return fail("invalidDefinition", `${path}.targetOptionId requires a list property`);
    }
    if (!property.options.some((option) => option.optionId === input.targetOptionId)) {
      return fail("invalidDefinition", `${path}.targetOptionId is unknown`, {
        targetOptionId: input.targetOptionId,
      });
    }
    targetOptionId = input.targetOptionId;
  }
  const predicate = validatePredicate(input.visible, propertiesById, `${path}.visible`);
  if (predicate.ok === false) return predicate;
  return succeed({
    conditionId: input.conditionId,
    targetPropertyId: input.targetPropertyId,
    ...(targetOptionId === undefined ? {} : { targetOptionId }),
    visible: predicate.value,
  });
}

function validateInputPropagation(
  input: unknown,
  propertiesById: ReadonlyMap<string, ConfigPropertyDef>,
  path: string,
): ConfigResult<ConfigInputPropagation> {
  if (!isPlainObject(input)) {
    return fail("invalidPropagation", `${path} must be an object`);
  }
  const unknownKey = firstUnknownKey(input, [
    "propagationId",
    "sourcePropertyId",
    "sourceWorkspaceRef",
    "sourceVersionRef",
    "sourceConfigDefinitionVersion",
    "targetInputId",
    "valueType",
    "required",
  ]);
  if (unknownKey !== undefined) {
    return fail("invalidPropagation", `${path} does not allow field "${unknownKey}"`);
  }
  if (!isNonEmptyString(input.propagationId)) {
    return fail("invalidPropagation", `${path}.propagationId must be a non-empty string`);
  }
  if (
    !isNonEmptyString(input.sourcePropertyId) ||
    !propertiesById.has(input.sourcePropertyId)
  ) {
    return fail("invalidPropagation", `${path} references an unknown source property`, {
      sourcePropertyId: input.sourcePropertyId ?? null,
    });
  }
  const workspaceRef = validateWorkspaceRef(input.sourceWorkspaceRef, `${path}.sourceWorkspaceRef`);
  if (workspaceRef.ok === false) return workspaceRef;
  const versionRef = validateConfigVersionRef(input.sourceVersionRef);
  if (versionRef.ok === false) {
    return fail("invalidPropagation", `${path}.sourceVersionRef must be a pinned version`, {
      cause: versionRef.error.code,
    });
  }
  if (!isNonEmptyString(input.sourceConfigDefinitionVersion)) {
    return fail(
      "invalidPropagation",
      `${path}.sourceConfigDefinitionVersion must be a non-empty string`,
    );
  }
  if (!isNonEmptyString(input.targetInputId)) {
    return fail("invalidPropagation", `${path}.targetInputId must be a non-empty string`);
  }
  if (!CONFIG_INPUT_VALUE_TYPES.includes(input.valueType as never)) {
    return fail("invalidPropagation", `${path}.valueType is unsupported`, {
      valueType: input.valueType ?? null,
    });
  }
  if (typeof input.required !== "boolean") {
    return fail("invalidPropagation", `${path}.required must be a boolean`);
  }
  const valueType = input.valueType as ConfigInputValueType;
  const property = propertiesById.get(input.sourcePropertyId);
  if (!propertySupportsValueType(property, valueType)) {
    return fail(
      "propagationTypeMismatch",
      `${path} source property cannot produce ${valueType}`,
      { sourcePropertyId: input.sourcePropertyId, valueType, propertyKind: property.kind },
    );
  }
  return succeed({
    propagationId: input.propagationId,
    sourcePropertyId: input.sourcePropertyId,
    sourceWorkspaceRef: workspaceRef.value,
    sourceVersionRef: versionRef.value,
    sourceConfigDefinitionVersion: input.sourceConfigDefinitionVersion,
    targetInputId: input.targetInputId,
    valueType,
    required: input.required,
  });
}

// -----------------------------------------------------------------------------
// Definition validation
// -----------------------------------------------------------------------------

const DEFINITION_KEYS = [
  "workspaceRef",
  "configSchemaVersion",
  "configDefinitionVersion",
  "properties",
  "rules",
  "visibilityConditions",
  "inputPropagations",
] as const;

export function validateConfigDefinition(input: unknown): ConfigResult<ConfigDefinition> {
  if (!isPlainObject(input)) {
    return fail("invalidDefinition", "ConfigDefinition must be an object");
  }
  const unknownKey = firstUnknownKey(input, DEFINITION_KEYS);
  if (unknownKey !== undefined) {
    return fail("invalidDefinition", `ConfigDefinition does not allow field "${unknownKey}"`, {
      field: unknownKey,
    });
  }

  const workspaceRef = validateWorkspaceRef(input.workspaceRef, "workspaceRef");
  if (workspaceRef.ok === false) return workspaceRef;

  if (input.configSchemaVersion !== CONFIG_SCHEMA_VERSION) {
    const declared = Number.parseInt(toDisplayText(input.configSchemaVersion ?? ""), 10);
    const supported = Number.parseInt(CONFIG_SCHEMA_VERSION, 10);
    if (Number.isFinite(declared) && declared > supported) {
      return fail(
        "unknownHighConfigSchemaVersion",
        `configSchemaVersion ${toDisplayText(input.configSchemaVersion)} is newer than supported ${CONFIG_SCHEMA_VERSION}`,
        { supported: CONFIG_SCHEMA_VERSION, declared: input.configSchemaVersion ?? null },
      );
    }
    return fail("unsupportedConfigSchemaVersion", "configSchemaVersion is not supported", {
      supported: CONFIG_SCHEMA_VERSION,
      declared: input.configSchemaVersion ?? null,
    });
  }
  if (!isNonEmptyString(input.configDefinitionVersion)) {
    return fail(
      "invalidDefinition",
      "configDefinitionVersion must be a non-empty string",
    );
  }
  if (!Array.isArray(input.properties) || !Array.isArray(input.rules)) {
    return fail("invalidDefinition", "properties and rules must be arrays");
  }
  if (
    input.visibilityConditions !== undefined &&
    !Array.isArray(input.visibilityConditions)
  ) {
    return fail("invalidDefinition", "visibilityConditions must be an array");
  }
  if (input.inputPropagations !== undefined && !Array.isArray(input.inputPropagations)) {
    return fail("invalidDefinition", "inputPropagations must be an array");
  }

  const properties: ConfigPropertyDef[] = [];
  const propertiesById = new Map<string, ConfigPropertyDef>();
  for (const [index, rawProperty] of input.properties.entries()) {
    const checked = validatePropertyDef(rawProperty, `properties[${index}]`);
    if (checked.ok === false) return checked;
    if (propertiesById.has(checked.value.propertyId)) {
      return fail(
        "duplicateDefinitionId",
        `Duplicate propertyId ${checked.value.propertyId}`,
        { propertyId: checked.value.propertyId },
      );
    }
    properties.push(checked.value);
    propertiesById.set(checked.value.propertyId, checked.value);
  }

  const rules: ConfigRule[] = [];
  const ruleIds = new Set<string>();
  const targetKeys = new Map<string, string>();
  for (const [index, rawRule] of input.rules.entries()) {
    const checked = validateRule(rawRule, propertiesById, `rules[${index}]`);
    if (checked.ok === false) return checked;
    const rule = checked.value;
    if (ruleIds.has(rule.ruleId)) {
      return fail("duplicateDefinitionId", `Duplicate ruleId ${rule.ruleId}`, {
        ruleId: rule.ruleId,
      });
    }
    ruleIds.add(rule.ruleId);
    const targetKey = configRuleTargetKey(rule);
    const existing = targetKeys.get(targetKey);
    if (existing !== undefined) {
      return fail(
        "overlappingRules",
        `Multiple rules target ${targetKey}; implicit precedence is not allowed`,
        { target: targetKey, rules: [existing, rule.ruleId] },
      );
    }
    targetKeys.set(targetKey, rule.ruleId);
    rules.push(rule);
  }

  const visibilityConditions: ConfigVisibilityCondition[] = [];
  const conditionIds = new Set<string>();
  const rawConditions: unknown[] = Array.isArray(input.visibilityConditions)
    ? input.visibilityConditions
    : [];
  for (const [index, rawCondition] of rawConditions.entries()) {
    const checked = validateVisibilityCondition(
      rawCondition,
      propertiesById,
      `visibilityConditions[${index}]`,
    );
    if (checked.ok === false) return checked;
    if (conditionIds.has(checked.value.conditionId)) {
      return fail(
        "duplicateDefinitionId",
        `Duplicate conditionId ${checked.value.conditionId}`,
        { conditionId: checked.value.conditionId },
      );
    }
    conditionIds.add(checked.value.conditionId);
    visibilityConditions.push(checked.value);
  }

  const inputPropagations: ConfigInputPropagation[] = [];
  const propagationIds = new Set<string>();
  const targetInputIds = new Set<string>();
  const rawPropagations: unknown[] = Array.isArray(input.inputPropagations)
    ? input.inputPropagations
    : [];
  for (const [index, rawPropagation] of rawPropagations.entries()) {
    const checked = validateInputPropagation(
      rawPropagation,
      propertiesById,
      `inputPropagations[${index}]`,
    );
    if (checked.ok === false) return checked;
    if (propagationIds.has(checked.value.propagationId)) {
      return fail(
        "duplicateDefinitionId",
        `Duplicate propagationId ${checked.value.propagationId}`,
        { propagationId: checked.value.propagationId },
      );
    }
    if (targetInputIds.has(checked.value.targetInputId)) {
      return fail(
        "duplicatePropagationTarget",
        `Multiple propagations target assembly input ${checked.value.targetInputId}`,
        { targetInputId: checked.value.targetInputId },
      );
    }
    propagationIds.add(checked.value.propagationId);
    targetInputIds.add(checked.value.targetInputId);
    inputPropagations.push(checked.value);
  }

  return succeed({
    workspaceRef: workspaceRef.value,
    configSchemaVersion: CONFIG_SCHEMA_VERSION,
    configDefinitionVersion: input.configDefinitionVersion,
    properties,
    rules,
    visibilityConditions,
    inputPropagations,
  });
}

/**
 * A workspace is configured when it carries any configuration fact. An empty
 * definition object is treated as unconfigured, not as a default context.
 */
export function isConfiguredConfigDefinition(
  definition: ConfigDefinition | null | undefined,
): boolean {
  return (
    definition !== null &&
    definition !== undefined &&
    (definition.properties.length > 0 ||
      definition.rules.length > 0 ||
      definition.visibilityConditions.length > 0 ||
      definition.inputPropagations.length > 0)
  );
}

/** Canonical content digest of a definition (input should be validated). */
export function configDefinitionDigest(definition: ConfigDefinition): string {
  return digestOf(definition);
}

// =============================================================================
// Selected values / ConfigContext
// =============================================================================

export type SelectedConfigValue =
  | { propertyId: string; kind: "list"; optionId: string }
  | { propertyId: string; kind: "range"; value: Quantity }
  | { propertyId: string; kind: "checkbox"; value: boolean };

export interface ConfigurationInstance {
  configDefinitionVersion: string;
  selectedValues: SelectedConfigValue[];
}

/**
 * One evaluation's explicit configuration. `unconfigured` means the workspace
 * has no configuration facts. `configured` means configuration facts exist and
 * the instance carries a complete, validated selection (explicit or default).
 */
export type ConfigContext =
  | { kind: "unconfigured"; versionRef: ConfigVersionRef }
  | {
      kind: "configured";
      versionRef: ConfigVersionRef;
      instance: ConfigurationInstance;
    };

function selectionKeys(property: ConfigPropertyDef): readonly string[] {
  return property.kind === "list"
    ? ["propertyId", "kind", "optionId"]
    : ["propertyId", "kind", "value"];
}

function normalizeSelectedValue(
  property: ConfigPropertyDef,
  raw: unknown,
): ConfigResult<SelectedConfigValue> {
  if (!isPlainObject(raw)) {
    return fail("invalidSelection", `selection for ${property.propertyId} must be an object`);
  }
  const unknownKey = firstUnknownKey(raw, selectionKeys(property));
  if (unknownKey !== undefined) {
    return fail(
      "unknownKey",
      `selection for ${property.propertyId} does not allow field "${unknownKey}"`,
      { key: unknownKey, propertyId: property.propertyId },
    );
  }
  if (raw.propertyId !== property.propertyId || raw.kind !== property.kind) {
    return fail(
      "invalidSelection",
      `selection must declare propertyId=${property.propertyId} and kind=${property.kind}`,
      { propertyId: raw.propertyId ?? null, kind: raw.kind ?? null },
    );
  }

  if (property.kind === "list") {
    const option = property.options.find((entry) => entry.optionId === raw.optionId);
    if (option === undefined) {
      return fail("unknownOption", `selection for ${property.propertyId} has an unknown option`, {
        propertyId: property.propertyId,
        optionId: raw.optionId ?? null,
      });
    }
    return succeed({
      propertyId: property.propertyId,
      kind: "list",
      optionId: option.optionId,
    });
  }

  if (property.kind === "range") {
    const checked = validateQuantity(raw.value);
    if (checked.ok === false) {
      return fail("invalidSelection", `range selection for ${property.propertyId} is not a Quantity`, {
        cause: checked.error.code,
      });
    }
    if (!dimensionEquals(checked.value.dimension, property.minimum.dimension)) {
      return fail(
        "invalidSelection",
        `range selection for ${property.propertyId} uses the wrong dimension`,
        { propertyId: property.propertyId, unit: checked.value.unit },
      );
    }
    const converted = convertQuantity(checked.value, property.minimum.unit);
    if (converted.ok === false) {
      return fail("invalidSelection", `range selection cannot be converted to range unit`, {
        cause: converted.error.code,
      });
    }
    const value = converted.value;
    if (value.value < property.minimum.value || value.value > property.maximum.value) {
      return fail("invalidSelection", `range selection for ${property.propertyId} is out of bounds`, {
        propertyId: property.propertyId,
        value,
        minimum: property.minimum,
        maximum: property.maximum,
      });
    }
    if (property.step !== undefined) {
      const offset = (value.value - property.minimum.value) / property.step.value;
      const nearest = Math.round(offset);
      if (Math.abs(offset - nearest) > 1e-9) {
        return fail(
          "invalidSelection",
          `range selection for ${property.propertyId} does not align with its step`,
          { propertyId: property.propertyId, value, step: property.step },
        );
      }
    }
    return succeed({ propertyId: property.propertyId, kind: "range", value });
  }

  if (typeof raw.value !== "boolean") {
    return fail(
      "invalidSelection",
      `checkbox selection for ${property.propertyId} must be boolean`,
    );
  }
  return succeed({
    propertyId: property.propertyId,
    kind: "checkbox",
    value: raw.value,
  });
}

function defaultSelectedValue(property: ConfigPropertyDef): SelectedConfigValue {
  if (property.kind === "list") {
    return {
      propertyId: property.propertyId,
      kind: "list",
      optionId: property.defaultOptionId,
    };
  }
  if (property.kind === "range") {
    return {
      propertyId: property.propertyId,
      kind: "range",
      value: cloneValue(property.defaultValue),
    };
  }
  return {
    propertyId: property.propertyId,
    kind: "checkbox",
    value: property.defaultValue,
  };
}

function canonicalSelectedValues(values: SelectedConfigValue[]): SelectedConfigValue[] {
  return values
    .slice()
    .sort((left, right) => left.propertyId.localeCompare(right.propertyId));
}

function completeSelectedValues(
  definition: ConfigDefinition,
  selectedValues: unknown,
): ConfigResult<SelectedConfigValue[]> {
  const explicit = new Map<string, unknown>();
  if (selectedValues !== undefined && selectedValues !== null) {
    if (!Array.isArray(selectedValues)) {
      return fail("invalidSelection", "selectedValues must be an array");
    }
    for (const raw of selectedValues) {
      if (!isPlainObject(raw) || !isNonEmptyString(raw.propertyId)) {
        return fail("invalidSelection", "each selected value requires a propertyId");
      }
      if (explicit.has(raw.propertyId)) {
        return fail("duplicateSelection", `duplicate selection for ${raw.propertyId}`, {
          propertyId: raw.propertyId,
        });
      }
      explicit.set(raw.propertyId, raw);
    }
  }

  const propertiesById = new Map(
    definition.properties.map((property) => [property.propertyId, property]),
  );
  for (const propertyId of explicit.keys()) {
    if (!propertiesById.has(propertyId)) {
      return fail("unknownProperty", `selection references unknown property ${propertyId}`, {
        propertyId,
      });
    }
  }

  const completed: SelectedConfigValue[] = [];
  for (const property of definition.properties) {
    const raw = explicit.get(property.propertyId);
    if (raw === undefined) {
      completed.push(defaultSelectedValue(property));
      continue;
    }
    const checked = normalizeSelectedValue(property, raw);
    if (checked.ok === false) return checked;
    completed.push(checked.value);
  }
  return succeed(canonicalSelectedValues(completed));
}

function validateCompleteSelectedValues(
  definition: ConfigDefinition,
  values: unknown,
): ConfigResult<SelectedConfigValue[]> {
  if (!Array.isArray(values)) {
    return fail("invalidSelection", "selectedValues must be an array");
  }
  const propertiesById = new Map(
    definition.properties.map((property) => [property.propertyId, property]),
  );
  const byProperty = new Map<string, SelectedConfigValue>();
  for (const raw of values) {
    if (!isPlainObject(raw) || !isNonEmptyString(raw.propertyId)) {
      return fail("invalidSelection", "each selected value requires a propertyId");
    }
    if (byProperty.has(raw.propertyId)) {
      return fail("duplicateSelection", `duplicate selection for ${raw.propertyId}`);
    }
    const property = propertiesById.get(raw.propertyId);
    if (property === undefined) {
      return fail("unknownProperty", `selection references unknown property ${raw.propertyId}`, {
        propertyId: raw.propertyId,
      });
    }
    const checked = normalizeSelectedValue(property, raw);
    if (checked.ok === false) return checked;
    byProperty.set(raw.propertyId, checked.value);
  }
  const missing = definition.properties
    .map((property) => property.propertyId)
    .filter((propertyId) => !byProperty.has(propertyId));
  if (missing.length > 0) {
    return fail(
      "incompleteSelection",
      "configurations entering eval/ref/cache must be complete",
      { missing },
    );
  }
  return succeed(canonicalSelectedValues([...byProperty.values()]));
}

export interface MakeConfigContextResult {
  context: ConfigContext;
  definitionDigest: string | null;
  selectedValuesDigest: string | null;
}

/**
 * Builds a ConfigContext. When the definition carries configuration facts,
 * defaults are completed and validated even without an explicit selection
 * (ADR-MAP-13 §2.1). A null/empty definition yields `unconfigured`.
 */
export function makeConfigContext(
  definitionInput: ConfigDefinition | null | undefined,
  input: { versionRef?: unknown; selectedValues?: unknown } = {},
): ConfigResult<MakeConfigContextResult> {
  const versionRef = validateConfigVersionRef(input.versionRef);
  if (versionRef.ok === false) return versionRef;

  let definition: ConfigDefinition | null = null;
  if (definitionInput !== undefined && definitionInput !== null) {
    const checked = validateConfigDefinition(definitionInput);
    if (checked.ok === false) return checked;
    definition = checked.value;
  }

  if (!isConfiguredConfigDefinition(definition)) {
    if (
      input.selectedValues !== undefined &&
      input.selectedValues !== null &&
      (!Array.isArray(input.selectedValues) || input.selectedValues.length > 0)
    ) {
      return fail(
        "unexpectedSelection",
        "an unconfigured workspace cannot carry selected values",
      );
    }
    return succeed({
      context: { kind: "unconfigured", versionRef: versionRef.value },
      definitionDigest: definition === null ? null : configDefinitionDigest(definition),
      selectedValuesDigest: null,
    });
  }

  const completed = completeSelectedValues(definition, input.selectedValues);
  if (completed.ok === false) return completed;
  const context: ConfigContext = {
    kind: "configured",
    versionRef: versionRef.value,
    instance: {
      configDefinitionVersion: definition.configDefinitionVersion,
      selectedValues: completed.value,
    },
  };
  return succeed({
    context,
    definitionDigest: configDefinitionDigest(definition),
    selectedValuesDigest: configSelectedValuesDigest(context),
  });
}

/**
 * Structural context validation. This does not require a definition; use
 * `configContextDigest` for completeness/version validation.
 */
export function validateConfigContextShape(input: unknown): ConfigResult<ConfigContext> {
  if (!isPlainObject(input)) {
    return fail("configRequired", "ConfigContext is required");
  }
  const unknownKey = firstUnknownKey(input, ["kind", "versionRef", "instance"]);
  if (unknownKey !== undefined) {
    return fail("invalidConfigContext", `ConfigContext does not allow field "${unknownKey}"`, {
      field: unknownKey,
    });
  }
  const versionRef = validateConfigVersionRef(input.versionRef);
  if (versionRef.ok === false) return versionRef;

  if (input.kind === "unconfigured") {
    if (hasOwn(input, "instance")) {
      return fail(
        "invalidConfigContext",
        "unconfigured ConfigContext must not carry an instance",
      );
    }
    return succeed({ kind: "unconfigured", versionRef: versionRef.value });
  }
  if (input.kind !== "configured") {
    return fail("invalidConfigContext", "unknown ConfigContext kind", {
      kind: input.kind ?? null,
    });
  }

  if (!isPlainObject(input.instance)) {
    return fail("invalidConfigContext", "configured ConfigContext requires an instance");
  }
  const instance = input.instance;
  const instanceUnknownKey = firstUnknownKey(instance, [
    "configDefinitionVersion",
    "selectedValues",
  ]);
  if (instanceUnknownKey !== undefined) {
    return fail(
      "invalidConfigContext",
      `configuration instance does not allow field "${instanceUnknownKey}"`,
    );
  }
  if (!isNonEmptyString(instance.configDefinitionVersion)) {
    return fail(
      "invalidConfigContext",
      "configured instance requires configDefinitionVersion",
    );
  }
  if (!Array.isArray(instance.selectedValues)) {
    return fail("invalidConfigContext", "configured instance requires selectedValues");
  }
  const selectedValues: SelectedConfigValue[] = [];
  for (const [index, raw] of instance.selectedValues.entries()) {
    if (!isPlainObject(raw)) {
      return fail("invalidConfigContext", `selectedValues[${index}] must be an object`);
    }
    if (!isNonEmptyString(raw.propertyId)) {
      return fail("invalidConfigContext", `selectedValues[${index}].propertyId is required`);
    }
    if (raw.kind === "list") {
      if (!isNonEmptyString(raw.optionId)) {
        return fail("invalidConfigContext", `selectedValues[${index}].optionId is required`);
      }
      selectedValues.push({
        propertyId: raw.propertyId,
        kind: "list",
        optionId: raw.optionId,
      });
      continue;
    }
    if (raw.kind === "range") {
      const quantity = validateQuantity(raw.value);
      if (quantity.ok === false) {
        return fail("invalidConfigContext", `selectedValues[${index}].value is not a Quantity`);
      }
      selectedValues.push({
        propertyId: raw.propertyId,
        kind: "range",
        value: quantity.value,
      });
      continue;
    }
    if (raw.kind === "checkbox") {
      if (typeof raw.value !== "boolean") {
        return fail("invalidConfigContext", `selectedValues[${index}].value must be boolean`);
      }
      selectedValues.push({
        propertyId: raw.propertyId,
        kind: "checkbox",
        value: raw.value,
      });
      continue;
    }
    return fail("invalidConfigContext", `selectedValues[${index}].kind is unsupported`);
  }
  return succeed({
    kind: "configured",
    versionRef: versionRef.value,
    instance: {
      configDefinitionVersion: instance.configDefinitionVersion,
      selectedValues,
    },
  });
}

/** Digest of the canonical (sorted, normalized) selected values only. */
export function configSelectedValuesDigest(context: ConfigContext): string {
  const values = context.kind === "configured" ? context.instance.selectedValues : [];
  return digestOf({ selectedValues: canonicalSelectedValues(values) });
}

export interface ConfigContextDigest {
  /** `resolvedConfigDigest`: cache/integrity key, not an identity. */
  digest: string;
  canonicalSelectedValues: SelectedConfigValue[];
  definitionDigest: string | null;
  selectedValuesDigest: string;
}

function canonicalExternalInputs(input: unknown): ConfigResult<unknown[]> {
  if (input === undefined || input === null) return succeed([]);
  if (!Array.isArray(input)) {
    return fail("invalidConfigContext", "externalInputs must be an array");
  }
  try {
    const cloned = input.map((item) => cloneValue(item));
    cloned.sort((left, right) =>
      stableStringify(left).localeCompare(stableStringify(right)));
    return succeed(cloned);
  } catch (error) {
    return fail("invalidConfigContext", "externalInputs must be canonical JSON", {
      reason: error instanceof Error ? error.name : "unknown",
    });
  }
}

/**
 * `resolvedConfigDigest` over canonical VersionRef + definition digest +
 * complete selected values + validated external inputs.
 */
export function configContextDigest(
  contextInput: unknown,
  definitionInput?: ConfigDefinition | null,
  externalInputs?: unknown,
): ConfigResult<ConfigContextDigest> {
  const context = validateConfigContextShape(contextInput);
  if (context.ok === false) return context;

  let definition: ConfigDefinition | null = null;
  if (definitionInput !== undefined && definitionInput !== null) {
    const checked = validateConfigDefinition(definitionInput);
    if (checked.ok === false) return checked;
    definition = checked.value;
  }

  const inputs = canonicalExternalInputs(externalInputs);
  if (inputs.ok === false) return inputs;

  if (context.value.kind === "configured") {
    if (definition === null) {
      return fail(
        "missingDefinitionForConfiguredContext",
        "configured context requires its ConfigDefinition",
      );
    }
    if (!isConfiguredConfigDefinition(definition)) {
      return fail(
        "invalidConfigContext",
        "configured context cannot target an unconfigured definition",
      );
    }
    if (
      definition.configDefinitionVersion !==
      context.value.instance.configDefinitionVersion
    ) {
      return fail(
        "definitionVersionMismatch",
        "ConfigContext pins a different configDefinitionVersion",
        {
          contextVersion: context.value.instance.configDefinitionVersion,
          definitionVersion: definition.configDefinitionVersion,
        },
      );
    }
    const complete = validateCompleteSelectedValues(
      definition,
      context.value.instance.selectedValues,
    );
    if (complete.ok === false) return complete;

    const payload = {
      canonicalizationVersion: CONFIG_CANONICALIZATION_VERSION,
      kind: "configured",
      versionRef: context.value.versionRef,
      definitionDigest: configDefinitionDigest(definition),
      selectedValues: complete.value,
      externalInputs: inputs.value,
    };
    return succeed({
      digest: digestOf(payload),
      canonicalSelectedValues: complete.value,
      definitionDigest: payload.definitionDigest,
      selectedValuesDigest: configSelectedValuesDigest(context.value),
    });
  }

  if (isConfiguredConfigDefinition(definition)) {
    return fail(
      "configuredWorkspaceRequiresContext",
      "a workspace with configuration facts must not be evaluated as unconfigured",
    );
  }

  const unconfiguredPayload = {
    canonicalizationVersion: CONFIG_CANONICALIZATION_VERSION,
    kind: "unconfigured",
    versionRef: context.value.versionRef,
    definitionDigest: definition === null ? null : configDefinitionDigest(definition),
    externalInputs: inputs.value,
  };
  return succeed({
    digest: digestOf(unconfiguredPayload),
    canonicalSelectedValues: [],
    definitionDigest: definition === null ? null : configDefinitionDigest(definition),
    selectedValuesDigest: configSelectedValuesDigest(context.value),
  });
}

function bindConfigContext(
  definitionInput: ConfigDefinition | null | undefined,
  contextInput: unknown,
): ConfigResult<{
  definition: ConfigDefinition | null;
  context: ConfigContext;
  digest: ConfigContextDigest;
}> {
  const context = validateConfigContextShape(contextInput);
  if (context.ok === false) return context;
  let definition: ConfigDefinition | null = null;
  if (definitionInput !== undefined && definitionInput !== null) {
    const checked = validateConfigDefinition(definitionInput);
    if (checked.ok === false) return checked;
    definition = checked.value;
  }
  const digest = configContextDigest(context.value, definition);
  if (digest.ok === false) return digest;
  return succeed({ definition, context: context.value, digest: digest.value });
}

// =============================================================================
// Rule application: one base tree + versioned overlay
// =============================================================================

export interface ConfigBaseTree {
  params: Record<string, Record<string, ConfigScalarValue>>;
  variables: Record<string, ConfigScalarValue>;
  suppression: Record<string, boolean>;
  partProperties: Record<string, Record<string, ConfigScalarValue>>;
}

export type ConfigEffectiveTree = ConfigBaseTree;

export interface AppliedConfigRules {
  effective: ConfigEffectiveTree;
  base: ConfigBaseTree;
  baseUnchanged: boolean;
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
  appliedRules: number;
}

function emptyBaseTree(): ConfigBaseTree {
  return { params: {}, variables: {}, suppression: {}, partProperties: {} };
}

function validateScalarRecord(
  input: unknown,
  path: string,
): ConfigResult<Record<string, ConfigScalarValue>> {
  if (!isPlainObject(input)) {
    return fail("invalidBaseTree", `${path} must be an object`);
  }
  const result: Record<string, ConfigScalarValue> = {};
  for (const [key, value] of Object.entries(input)) {
    const checked = validateScalar(value, `${path}.${key}`, "invalidBaseTree");
    if (checked.ok === false) return checked;
    result[key] = checked.value;
  }
  return succeed(result);
}

function normalizeBaseTree(input: unknown): ConfigResult<ConfigBaseTree> {
  if (input === undefined || input === null) {
    return succeed(emptyBaseTree());
  }
  if (!isPlainObject(input)) {
    return fail("invalidBaseTree", "base tree must be an object");
  }
  const unknownKey = firstUnknownKey(input, [
    "params",
    "variables",
    "suppression",
    "partProperties",
  ]);
  if (unknownKey !== undefined) {
    return fail("invalidBaseTree", `base tree does not allow field "${unknownKey}"`);
  }

  const params: Record<string, Record<string, ConfigScalarValue>> = {};
  if (input.params !== undefined) {
    if (!isPlainObject(input.params)) {
      return fail("invalidBaseTree", "base.params must be an object");
    }
    for (const [featureId, fields] of Object.entries(input.params)) {
      const checked = validateScalarRecord(fields, `base.params.${featureId}`);
      if (checked.ok === false) return checked;
      params[featureId] = checked.value;
    }
  }

  const variables: Record<string, ConfigScalarValue> = {};
  if (input.variables !== undefined) {
    if (!isPlainObject(input.variables)) {
      return fail("invalidBaseTree", "base.variables must be an object");
    }
    for (const [variableId, value] of Object.entries(input.variables)) {
      const checked = validateScalar(value, `base.variables.${variableId}`, "invalidBaseTree");
      if (checked.ok === false) return checked;
      variables[variableId] = checked.value;
    }
  }

  const suppression: Record<string, boolean> = {};
  if (input.suppression !== undefined) {
    if (!isPlainObject(input.suppression)) {
      return fail("invalidBaseTree", "base.suppression must be an object");
    }
    for (const [featureId, value] of Object.entries(input.suppression)) {
      if (typeof value !== "boolean") {
        return fail("invalidBaseTree", `base.suppression.${featureId} must be boolean`);
      }
      suppression[featureId] = value;
    }
  }

  const partProperties: Record<string, Record<string, ConfigScalarValue>> = {};
  if (input.partProperties !== undefined) {
    if (!isPlainObject(input.partProperties)) {
      return fail("invalidBaseTree", "base.partProperties must be an object");
    }
    for (const [partId, fields] of Object.entries(input.partProperties)) {
      const checked = validateScalarRecord(fields, `base.partProperties.${partId}`);
      if (checked.ok === false) return checked;
      partProperties[partId] = checked.value;
    }
  }

  return succeed({ params, variables, suppression, partProperties });
}

function selectedScalarFromSelection(
  property: ConfigPropertyDef,
  selected: SelectedConfigValue,
): ConfigResult<ConfigScalarValue> {
  if (property.kind === "list") {
    if (selected.kind !== "list") {
      return fail("invalidSelection", `selection for ${property.propertyId} has the wrong kind`);
    }
    const option = property.options.find((entry) => entry.optionId === selected.optionId);
    if (option === undefined) {
      return fail("unknownOption", `selected option ${selected.optionId} is unknown`, {
        propertyId: property.propertyId,
        optionId: selected.optionId,
      });
    }
    return succeed(cloneValue(option.value));
  }
  if (property.kind === "range") {
    if (selected.kind !== "range") {
      return fail("invalidSelection", `selection for ${property.propertyId} has the wrong kind`);
    }
    return succeed(cloneValue(selected.value));
  }
  if (selected.kind !== "checkbox") {
    return fail("invalidSelection", `selection for ${property.propertyId} has the wrong kind`);
  }
  return succeed(selected.value);
}

/**
 * Resolves the scalar value of one selected property. For list properties this
 * is the option's mapped value, not the option id.
 */
export function selectedConfigScalarValue(
  definition: ConfigDefinition,
  selectedValues: SelectedConfigValue[],
  propertyId: string,
): ConfigResult<ConfigScalarValue> {
  const property = definition.properties.find((entry) => entry.propertyId === propertyId);
  if (property === undefined) {
    return fail("unknownProperty", `unknown configuration property ${propertyId}`, {
      propertyId,
    });
  }
  const selected = selectedValues.find((entry) => entry.propertyId === propertyId);
  if (selected === undefined) {
    return fail("incompleteSelection", `property ${propertyId} has no selected value`, {
      propertyId,
    });
  }
  return selectedScalarFromSelection(property, selected);
}

function evaluatePredicate(
  predicate: ConfigPredicate,
  definition: ConfigDefinition,
  selectedValues: SelectedConfigValue[],
): ConfigResult<boolean> {
  if ("and" in predicate) {
    for (const operand of predicate.and) {
      const checked = evaluatePredicate(operand, definition, selectedValues);
      if (checked.ok === false) return checked;
      if (checked.value !== true) return succeed(false);
    }
    return succeed(true);
  }
  if ("or" in predicate) {
    for (const operand of predicate.or) {
      const checked = evaluatePredicate(operand, definition, selectedValues);
      if (checked.ok === false) return checked;
      if (checked.value === true) return succeed(true);
    }
    return succeed(false);
  }
  if ("not" in predicate) {
    const checked = evaluatePredicate(predicate.not, definition, selectedValues);
    if (checked.ok === false) return checked;
    return succeed(checked.value !== true);
  }
  const selected = selectedConfigScalarValue(
    definition,
    selectedValues,
    predicate.propertyId,
  );
  if (selected.ok === false) return selected;
  return succeed(scalarValuesEqual(selected.value, predicate.equals));
}

function resolveValueSource(
  source: ConfigValueSource,
  definition: ConfigDefinition,
  selectedValues: SelectedConfigValue[],
): ConfigResult<ConfigScalarValue> {
  if (source.kind === "constant") {
    return succeed(cloneValue(source.value));
  }
  if (source.kind === "property") {
    return selectedConfigScalarValue(definition, selectedValues, source.propertyId);
  }
  if (source.kind === "listChoice") {
    const property = definition.properties.find(
      (entry) => entry.propertyId === source.propertyId,
    );
    if (property === undefined || property.kind !== "list") {
      return fail("invalidRule", `listChoice target ${source.propertyId} is not a list property`);
    }
    const selected = selectedValues.find(
      (entry) => entry.propertyId === source.propertyId,
    );
    if (selected === undefined || selected.kind !== "list") {
      return fail("incompleteSelection", `property ${source.propertyId} has no selected value`);
    }
    const choice = source.choices.find((entry) => entry.optionId === selected.optionId);
    if (choice === undefined) {
      return fail("unknownChoice", `listChoice has no mapping for the selected option`, {
        propertyId: source.propertyId,
        optionId: selected.optionId,
      });
    }
    return succeed(cloneValue(choice.value));
  }
  return fail(
    "unsupportedConfigExpression",
    "expression configuration value sources are not evaluated by this contract slice",
  );
}

/**
 * Applies configuration rules to the single base tree. Base values are
 * cloned, never rewritten. Unconfigured workspaces apply zero rules.
 */
export function applyConfigRules(input: {
  definition?: ConfigDefinition | null;
  context?: unknown;
  base?: unknown;
  externalInputs?: unknown;
}): ConfigResult<AppliedConfigRules> {
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  const base = normalizeBaseTree(input.base);
  if (base.ok === false) return base;
  const digest = configContextDigest(
    bound.value.context,
    bound.value.definition,
    input.externalInputs,
  );
  if (digest.ok === false) return digest;

  const baseSnapshot = stableStringifyJson(base.value);
  const effective: ConfigEffectiveTree = cloneValue(base.value);

  let appliedRules = 0;
  if (bound.value.context.kind === "configured") {
    const definition = bound.value.definition;
    const selectedValues = bound.value.context.instance.selectedValues;
    const sortedRules = definition.rules
      .slice()
      .sort((left, right) => left.ruleId.localeCompare(right.ruleId));
    for (const rule of sortedRules) {
      if (rule.kind === "feature.suppression") {
        const suppressed = evaluatePredicate(rule.suppressed, definition, selectedValues);
        if (suppressed.ok === false) return suppressed;
        effective.suppression[rule.target.featureId] = suppressed.value;
      } else {
        const value = resolveValueSource(rule.value, definition, selectedValues);
        if (value.ok === false) return value;
        if (rule.kind === "feature.parameter") {
          effective.params[rule.target.featureId] ??= {};
          effective.params[rule.target.featureId][rule.target.fieldKey] = value.value;
        } else if (rule.kind === "variable.override") {
          effective.variables[rule.target.variableId] = value.value;
        } else {
          effective.partProperties[rule.target.partId] ??= {};
          effective.partProperties[rule.target.partId][rule.target.propertyId] = value.value;
        }
      }
      appliedRules += 1;
    }
  }

  return succeed({
    effective,
    base: base.value,
    baseUnchanged: stableStringifyJson(base.value) === baseSnapshot,
    resolvedConfigDigest: digest.value.digest,
    configDefinitionVersion:
      bound.value.context.kind === "configured"
        ? bound.value.definition.configDefinitionVersion
        : null,
    appliedRules,
  });
}

// =============================================================================
// Visibility (configuration inputs/options only)
// =============================================================================

export interface ConfigVisibilityEntry {
  propertyId: string;
  visible: boolean;
  matchedConditionId: string | null;
}

export interface ConfigVisibilityOptionEntry {
  propertyId: string;
  optionId: string;
  visible: boolean;
  matchedConditionId: string | null;
}

export interface ConfigVisibilityProjection {
  key: string;
  projectionSchemaVersion: string;
  resolvedConfigDigest: string;
  properties: ConfigVisibilityEntry[];
  options: ConfigVisibilityOptionEntry[];
  hiddenPropertyIds: string[];
  hiddenOptions: Array<{ propertyId: string; optionId: string }>;
}

function evaluateVisibilityConditions(
  conditions: ConfigVisibilityCondition[],
  definition: ConfigDefinition,
  selectedValues: SelectedConfigValue[],
): ConfigResult<{ visible: boolean; matchedConditionId: string | null }> {
  if (conditions.length === 0) {
    return succeed({ visible: true, matchedConditionId: null });
  }
  for (const condition of conditions) {
    const checked = evaluatePredicate(condition.visible, definition, selectedValues);
    if (checked.ok === false) return checked;
    if (checked.value === true) {
      return succeed({ visible: true, matchedConditionId: condition.conditionId });
    }
  }
  return succeed({ visible: false, matchedConditionId: null });
}

/**
 * Visibility projection for configuration inputs/options. It never mutates the
 * context, never clears hidden values, and never changes suppression.
 */
export function resolveConfigVisibility(input: {
  definition?: ConfigDefinition | null;
  context?: unknown;
  externalInputs?: unknown;
}): ConfigResult<ConfigVisibilityProjection> {
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  const digest = configContextDigest(
    bound.value.context,
    bound.value.definition,
    input.externalInputs,
  );
  if (digest.ok === false) return digest;
  if (bound.value.definition === null || bound.value.context.kind !== "configured") {
    return fail(
      "configuredWorkspaceRequiresContext",
      "visibility requires a configured workspace and context",
    );
  }

  const definition = bound.value.definition;
  const selectedValues = bound.value.context.instance.selectedValues;
  const properties: ConfigVisibilityEntry[] = [];
  const options: ConfigVisibilityOptionEntry[] = [];
  const hiddenPropertyIds: string[] = [];
  const hiddenOptions: Array<{ propertyId: string; optionId: string }> = [];

  for (const property of definition.properties) {
    const propertyConditions = definition.visibilityConditions.filter(
      (condition) =>
        condition.targetPropertyId === property.propertyId &&
        condition.targetOptionId === undefined,
    );
    const propertyVisibility = evaluateVisibilityConditions(
      propertyConditions,
      definition,
      selectedValues,
    );
    if (propertyVisibility.ok === false) return propertyVisibility;
    properties.push({
      propertyId: property.propertyId,
      visible: propertyVisibility.value.visible,
      matchedConditionId: propertyVisibility.value.matchedConditionId,
    });
    if (!propertyVisibility.value.visible) {
      hiddenPropertyIds.push(property.propertyId);
    }
    if (property.kind !== "list") continue;

    for (const option of property.options) {
      const optionConditions = definition.visibilityConditions.filter(
        (condition) =>
          condition.targetPropertyId === property.propertyId &&
          condition.targetOptionId === option.optionId,
      );
      const optionVisibility = evaluateVisibilityConditions(
        optionConditions,
        definition,
        selectedValues,
      );
      if (optionVisibility.ok === false) return optionVisibility;
      const visible = propertyVisibility.value.visible && optionVisibility.value.visible;
      options.push({
        propertyId: property.propertyId,
        optionId: option.optionId,
        visible,
        matchedConditionId: optionVisibility.value.matchedConditionId,
      });
      if (!visible) {
        hiddenOptions.push({ propertyId: property.propertyId, optionId: option.optionId });
      }
    }
  }

  const key = `cfgvis:${sha256Hex(stableStringifyJson({
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: digest.value.digest,
    properties,
    options,
  }))}`;
  return succeed({
    key,
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: digest.value.digest,
    properties,
    options,
    hiddenPropertyIds,
    hiddenOptions,
  });
}

// =============================================================================
// Input propagation (Part Studio -> Assembly typed inputs)
// =============================================================================

export interface ResolvedConfigInputPropagation {
  propagationId: string;
  targetInputId: string;
  valueType: ConfigInputValueType;
  value: ConfigScalarValue;
  required: boolean;
}

export interface ResolvedConfigInputPropagations {
  resolvedConfigDigest: string;
  entries: ResolvedConfigInputPropagation[];
}

/**
 * Resolves declared input propagations from the pinned configuration. Missing,
 * version-drifted, multi-source or type-mismatched propagations fail closed.
 * Nothing is written back to the source workspace.
 */
export function resolveConfigInputPropagations(input: {
  definition?: ConfigDefinition | null;
  context?: unknown;
  externalInputs?: unknown;
}): ConfigResult<ResolvedConfigInputPropagations> {
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  const digest = configContextDigest(
    bound.value.context,
    bound.value.definition,
    input.externalInputs,
  );
  if (digest.ok === false) return digest;
  if (bound.value.definition === null || bound.value.context.kind !== "configured") {
    return succeed({ resolvedConfigDigest: digest.value.digest, entries: [] });
  }

  const definition = bound.value.definition;
  const selectedValues = bound.value.context.instance.selectedValues;
  const entries: ResolvedConfigInputPropagation[] = [];
  const propagations = definition.inputPropagations
    .slice()
    .sort((left, right) => left.propagationId.localeCompare(right.propagationId));
  for (const propagation of propagations) {
    if (
      stableStringifyJson(propagation.sourceWorkspaceRef) !==
      stableStringifyJson(definition.workspaceRef)
    ) {
      return fail(
        "invalidPropagation",
        `propagation ${propagation.propagationId} sources a different workspace`,
        {
          propagationId: propagation.propagationId,
          sourceWorkspaceRef: propagation.sourceWorkspaceRef,
          definitionWorkspaceRef: definition.workspaceRef,
        },
      );
    }
    if (!sameVersionRef(propagation.sourceVersionRef, bound.value.context.versionRef)) {
      return fail(
        "propagationVersionMismatch",
        `propagation ${propagation.propagationId} pins a different version`,
        {
          propagationId: propagation.propagationId,
          sourceVersionRef: propagation.sourceVersionRef,
          contextVersionRef: bound.value.context.versionRef,
        },
      );
    }
    if (
      propagation.sourceConfigDefinitionVersion !== definition.configDefinitionVersion
    ) {
      return fail(
        "propagationVersionMismatch",
        `propagation ${propagation.propagationId} pins a different definition version`,
        {
          propagationId: propagation.propagationId,
          sourceConfigDefinitionVersion: propagation.sourceConfigDefinitionVersion,
          definitionVersion: definition.configDefinitionVersion,
        },
      );
    }
    const value = selectedConfigScalarValue(
      definition,
      selectedValues,
      propagation.sourcePropertyId,
    );
    if (value.ok === false) return value;
    if (!scalarMatchesValueType(value.value, propagation.valueType)) {
      return fail(
        "propagationTypeMismatch",
        `propagation ${propagation.propagationId} value does not match ${propagation.valueType}`,
        {
          propagationId: propagation.propagationId,
          valueType: propagation.valueType,
          actual: cloneValue(value.value),
        },
      );
    }
    entries.push({
      propagationId: propagation.propagationId,
      targetInputId: propagation.targetInputId,
      valueType: propagation.valueType,
      value: cloneValue(value.value),
      required: propagation.required,
    });
  }
  return succeed({ resolvedConfigDigest: digest.value.digest, entries });
}

// =============================================================================
// Evaluation/cache key and cache isolation
// =============================================================================

export interface ConfigCacheKeyInput {
  documentRef?: unknown;
  workspaceRef?: unknown;
  versionRef?: unknown;
  featureId?: unknown;
  portId?: unknown;
  paramsVersion?: unknown;
  definitionVersion?: unknown;
  context?: unknown;
  definition?: ConfigDefinition | null;
  queryResolutionDigest?: unknown;
  revision?: unknown;
  kernel?: unknown;
  solver?: unknown;
  tolerances?: unknown;
  seed?: unknown;
  externalInputs?: unknown;
}

export interface ConfigCacheKeyComponents {
  documentRef: string;
  workspaceRef: string;
  versionRef: ConfigVersionRef;
  featureId: string;
  portId: string;
  paramsVersion: number;
  definitionVersion: number;
  queryResolutionDigest: string;
  revision: string;
  kernel: unknown;
  solver: unknown;
  tolerances: unknown;
  seed: unknown;
  configVersion: string;
  configDefinitionVersion: string | null;
  selectedValuesDigest: string;
  resolvedConfigDigest: string;
}

export interface ConfigCacheKeyResult {
  key: string;
  components: ConfigCacheKeyComponents;
}

function requiredString(
  input: Record<string, unknown>,
  field: string,
): ConfigResult<string> {
  if (!isNonEmptyString(input[field])) {
    return fail("cacheKeyIncomplete", `cache key is missing ${field}`, { field });
  }
  return succeed(input[field]);
}

function requiredPositiveInteger(
  input: Record<string, unknown>,
  field: string,
): ConfigResult<number> {
  const value = input[field];
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    return fail("cacheKeyIncomplete", `cache key is missing a positive integer ${field}`, {
      field,
    });
  }
  return succeed(value);
}

function requiredPresent(
  input: Record<string, unknown>,
  field: string,
): ConfigResult<unknown> {
  if (input[field] === undefined || input[field] === null) {
    return fail("cacheKeyIncomplete", `cache key is missing ${field}`, { field });
  }
  try {
    stableStringify(input[field]);
  } catch (error) {
    return fail("cacheKeyIncomplete", `cache key ${field} is not canonical JSON`, {
      field,
      reason: error instanceof Error ? error.name : "unknown",
    });
  }
  return succeed(input[field]);
}

/**
 * Complete evaluation/cache key. The configuration component is mandatory and
 * contains the pinned config version, definition version, selected-values
 * digest and resolvedConfigDigest.
 */
export function configCacheKey(input: ConfigCacheKeyInput = {}): ConfigResult<ConfigCacheKeyResult> {
  const record = input as Record<string, unknown>;
  const documentRef = requiredString(record, "documentRef");
  if (documentRef.ok === false) return documentRef;
  const workspaceRef = requiredString(record, "workspaceRef");
  if (workspaceRef.ok === false) return workspaceRef;
  const featureId = requiredString(record, "featureId");
  if (featureId.ok === false) return featureId;
  const portId = requiredString(record, "portId");
  if (portId.ok === false) return portId;
  const queryResolutionDigest = requiredString(record, "queryResolutionDigest");
  if (queryResolutionDigest.ok === false) return queryResolutionDigest;
  const revision = requiredString(record, "revision");
  if (revision.ok === false) return revision;
  const paramsVersion = requiredPositiveInteger(record, "paramsVersion");
  if (paramsVersion.ok === false) return paramsVersion;
  const definitionVersion = requiredPositiveInteger(record, "definitionVersion");
  if (definitionVersion.ok === false) return definitionVersion;
  const kernel = requiredPresent(record, "kernel");
  if (kernel.ok === false) return kernel;
  const solver = requiredPresent(record, "solver");
  if (solver.ok === false) return solver;
  const tolerances = requiredPresent(record, "tolerances");
  if (tolerances.ok === false) return tolerances;
  const seed = requiredPresent(record, "seed");
  if (seed.ok === false) return seed;
  if (record.versionRef === undefined || record.versionRef === null) {
    return fail("cacheKeyIncomplete", "cache key is missing versionRef", {
      field: "versionRef",
    });
  }
  const versionRef = validateConfigVersionRef(record.versionRef);
  if (versionRef.ok === false) return versionRef;
  if (record.context === undefined || record.context === null) {
    return fail("configRequired", "cache key requires a ConfigContext");
  }

  const bound = bindConfigContext(input.definition, record.context);
  if (bound.ok === false) return bound;
  if (!sameVersionRef(bound.value.context.versionRef, versionRef.value)) {
    return fail(
      "configVersionMismatch",
      "ConfigContext and cache key pin different VersionRefs",
      {
        contextVersionRef: bound.value.context.versionRef,
        keyVersionRef: versionRef.value,
      },
    );
  }
  const digest = configContextDigest(
    bound.value.context,
    bound.value.definition,
    input.externalInputs,
  );
  if (digest.ok === false) return digest;

  const components: ConfigCacheKeyComponents = {
    documentRef: documentRef.value,
    workspaceRef: workspaceRef.value,
    versionRef: versionRef.value,
    featureId: featureId.value,
    portId: portId.value,
    paramsVersion: paramsVersion.value,
    definitionVersion: definitionVersion.value,
    queryResolutionDigest: queryResolutionDigest.value,
    revision: revision.value,
    kernel: cloneValue(kernel.value),
    solver: cloneValue(solver.value),
    tolerances: cloneValue(tolerances.value),
    seed: cloneValue(seed.value),
    configVersion: stableStringifyJson(versionRef.value),
    configDefinitionVersion:
      bound.value.context.kind === "configured"
        ? bound.value.context.instance.configDefinitionVersion
        : null,
    selectedValuesDigest: digest.value.selectedValuesDigest,
    resolvedConfigDigest: digest.value.digest,
  };
  return succeed({
    key: `cfgcache:${sha256Hex(stableStringifyJson(components))}`,
    components,
  });
}

export interface ConfigCacheEntry {
  key: string;
  resolvedConfigDigest: string;
  artifactId: string;
  value: unknown;
}

/**
 * In-memory configuration cache used to prove key isolation. It is disposable
 * and never authoritative; cross-configuration hits are rejected structurally.
 */
export class ConfigCache {
  private readonly _entriesById = new Map<string, ConfigCacheEntry>();
  public hits = 0;
  public misses = 0;

  public store(input: {
    key?: unknown;
    resolvedConfigDigest?: unknown;
    artifactId?: unknown;
    value?: unknown;
  } = {}): ConfigResult<{ status: "stored" | "duplicate"; stored: boolean; size: number }> {
    if (
      !isNonEmptyString(input.key) ||
      !isNonEmptyString(input.resolvedConfigDigest) ||
      !isNonEmptyString(input.artifactId)
    ) {
      return fail(
        "invalidCacheEntry",
        "cache entry requires key, resolvedConfigDigest and artifactId",
      );
    }
    const existing = this._entriesById.get(input.key);
    if (existing !== undefined) {
      if (existing.resolvedConfigDigest !== input.resolvedConfigDigest) {
        return fail(
          "cacheKeyCollision",
          "one cache key maps to different configuration digests",
          {
            key: input.key,
            existingDigest: existing.resolvedConfigDigest,
            requestedDigest: input.resolvedConfigDigest,
          },
        );
      }
      return succeed({ status: "duplicate", stored: false, size: this._entriesById.size });
    }
    this._entriesById.set(input.key, {
      key: input.key,
      resolvedConfigDigest: input.resolvedConfigDigest,
      artifactId: input.artifactId,
      value: cloneValue(input.value),
    });
    return succeed({ status: "stored", stored: true, size: this._entriesById.size });
  }

  public lookup(input: {
    key?: unknown;
    context?: unknown;
    definition?: ConfigDefinition | null;
    externalInputs?: unknown;
  } = {}): ConfigResult<{
    status: "hit";
    hit: true;
    artifactId: string;
    value: unknown;
    resolvedConfigDigest: string;
  }> {
    if (!isNonEmptyString(input.key)) {
      return fail("cacheKeyRequired", "cache lookup requires a key");
    }
    const bound = bindConfigContext(input.definition, input.context);
    if (bound.ok === false) {
      this.misses += 1;
      return bound;
    }
    const digest = configContextDigest(
      bound.value.context,
      bound.value.definition,
      input.externalInputs,
    );
    if (digest.ok === false) {
      this.misses += 1;
      return digest;
    }
    const entry = this._entriesById.get(input.key);
    if (entry === undefined) {
      this.misses += 1;
      return fail("cacheMiss", "no entry for this complete evaluation key", {
        key: input.key,
        requestedDigest: digest.value.digest,
      });
    }
    if (entry.resolvedConfigDigest !== digest.value.digest) {
      this.misses += 1;
      return fail(
        "configDigestMismatch",
        "cache entry was produced under a different resolvedConfigDigest",
        {
          entryDigest: entry.resolvedConfigDigest,
          requestedDigest: digest.value.digest,
        },
      );
    }
    this.hits += 1;
    return succeed({
      status: "hit",
      hit: true,
      artifactId: entry.artifactId,
      value: cloneValue(entry.value),
      resolvedConfigDigest: digest.value.digest,
    });
  }

  public reuseArtifact(input: {
    entry?: ConfigCacheEntry;
    context?: unknown;
    definition?: ConfigDefinition | null;
    externalInputs?: unknown;
  } = {}): ConfigResult<{
    status: "reused";
    artifactId: string;
    resolvedConfigDigest: string;
  }> {
    const bound = bindConfigContext(input.definition, input.context);
    if (bound.ok === false) return bound;
    const digest = configContextDigest(
      bound.value.context,
      bound.value.definition,
      input.externalInputs,
    );
    if (digest.ok === false) return digest;
    if (
      input.entry === undefined ||
      !isNonEmptyString(input.entry.artifactId) ||
      !isNonEmptyString(input.entry.resolvedConfigDigest)
    ) {
      return fail(
        "invalidCacheEntry",
        "artifact reuse requires a cached artifact entry",
      );
    }
    if (input.entry.resolvedConfigDigest !== digest.value.digest) {
      return fail(
        "crossConfigReuse",
        "cached artifact cannot be reused under another configuration",
        {
          entryDigest: input.entry.resolvedConfigDigest,
          requestedDigest: digest.value.digest,
        },
      );
    }
    return succeed({
      status: "reused",
      artifactId: input.entry.artifactId,
      resolvedConfigDigest: digest.value.digest,
    });
  }

  public getEntry(key: string): ConfigCacheEntry | undefined {
    const entry = this._entriesById.get(key);
    return entry === undefined ? undefined : cloneValue(entry);
  }

  public size(): number {
    return this._entriesById.size;
  }
}

// =============================================================================
// Command envelope / eval receipt / writeback
// =============================================================================

export interface ConfigBaseRevision {
  changesetId: string;
  journalSeq: number;
  sessionId: string;
  branchId: string;
}

export interface ConfigCommandEnvelope {
  opId: string;
  baseRevision: ConfigBaseRevision;
  idempotencyKey: string;
  actor: string;
  sessionId: string;
  groupId: string;
  config: ConfigContext;
  payload: Record<string, unknown>;
  payloadHash: string;
  resolvedConfigDigest: string;
}

export interface ConfigCommandReceipt {
  opId: string;
  groupId: string;
  status: "previewed" | "committed";
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
  selectedValuesDigest: string;
  affectedFeatureIds: string[];
}

function validateBaseRevision(input: unknown): ConfigResult<ConfigBaseRevision> {
  if (!isPlainObject(input)) {
    return fail("invalidBaseRevision", "baseRevision must be an object");
  }
  for (const field of ["changesetId", "sessionId", "branchId"] as const) {
    if (!isNonEmptyString(input[field])) {
      return fail("invalidBaseRevision", `baseRevision.${field} must be a non-empty string`, {
        field,
      });
    }
  }
  if (
    typeof input.journalSeq !== "number" ||
    !Number.isInteger(input.journalSeq) ||
    input.journalSeq < 0
  ) {
    return fail(
      "invalidBaseRevision",
      "baseRevision.journalSeq must be a non-negative integer",
    );
  }
  return succeed({
    changesetId: input.changesetId as string,
    journalSeq: input.journalSeq,
    sessionId: input.sessionId as string,
    branchId: input.branchId as string,
  });
}

/** Builds a FeatureOp-style envelope carrying the complete ConfigContext. */
export function makeConfigCommandEnvelope(input: {
  opId?: unknown;
  baseRevision?: unknown;
  idempotencyKey?: unknown;
  actor?: unknown;
  sessionId?: unknown;
  groupId?: unknown;
  context?: unknown;
  definition?: ConfigDefinition | null;
  payload?: unknown;
} = {}): ConfigResult<{
  envelope: ConfigCommandEnvelope;
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
  selectedValuesDigest: string;
}> {
  if (!isNonEmptyString(input.opId)) {
    return fail("invalidCommand", "opId is required");
  }
  if (!isNonEmptyString(input.actor)) {
    return fail("invalidCommand", "actor is required");
  }
  if (!isNonEmptyString(input.sessionId)) {
    return fail("invalidCommand", "sessionId is required");
  }
  const baseRevision = validateBaseRevision(input.baseRevision);
  if (baseRevision.ok === false) return baseRevision;
  if (input.context === undefined || input.context === null) {
    return fail("configRequired", "FeatureOp command requires a complete ConfigContext");
  }
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  const digest = configContextDigest(bound.value.context, bound.value.definition);
  if (digest.ok === false) return digest;

  let payload: Record<string, unknown> = {};
  if (input.payload !== undefined && input.payload !== null) {
    if (!isPlainObject(input.payload)) {
      return fail("invalidCommand", "command payload must be an object");
    }
    payload = cloneValue(input.payload);
  }

  const opId = input.opId;
  const sessionId = input.sessionId;
  const envelope: ConfigCommandEnvelope = {
    opId,
    baseRevision: baseRevision.value,
    idempotencyKey: isNonEmptyString(input.idempotencyKey)
      ? input.idempotencyKey
      : `${opId}:${sessionId}:${baseRevision.value.journalSeq}`,
    actor: input.actor,
    sessionId,
    groupId: isNonEmptyString(input.groupId) ? input.groupId : `group-${opId}`,
    config: cloneValue(bound.value.context),
    payload,
    payloadHash: digestOf(payload),
    resolvedConfigDigest: digest.value.digest,
  };
  return succeed({
    envelope,
    resolvedConfigDigest: digest.value.digest,
    configDefinitionVersion:
      bound.value.context.kind === "configured"
        ? bound.value.context.instance.configDefinitionVersion
        : null,
    selectedValuesDigest: digest.value.selectedValuesDigest,
  });
}

function countEffectiveFields(effective: ConfigEffectiveTree): number {
  let count = Object.keys(effective.variables).length;
  for (const fields of Object.values(effective.params)) {
    count += Object.keys(fields).length;
  }
  return count;
}

/**
 * Executes a command envelope against the single base tree. Preview writes
 * zero; commit reports its effective writes. A stale envelope digest is
 * rejected before any effective value is returned.
 */
export function executeConfigCommand(input: {
  envelope?: unknown;
  definition?: ConfigDefinition | null;
  base?: unknown;
  featureId?: unknown;
  preview?: unknown;
} = {}): ConfigResult<{
  preview: boolean;
  writes: number;
  receipt: ConfigCommandReceipt;
  effective: ConfigEffectiveTree;
  resolvedConfigDigest: string;
  baseUnchanged: boolean;
}> {
  if (!isPlainObject(input.envelope)) {
    return fail("invalidCommand", "command envelope is required");
  }
  const envelope = input.envelope;
  if (!isNonEmptyString(envelope.opId) || !isNonEmptyString(envelope.groupId)) {
    return fail("invalidCommand", "command envelope requires opId and groupId");
  }
  if (envelope.config === undefined || envelope.config === null) {
    return fail("configRequired", "FeatureOp command requires a complete ConfigContext");
  }
  const applied = applyConfigRules({
    definition: input.definition,
    context: envelope.config,
    base: input.base,
  });
  if (applied.ok === false) return applied;
  const digest = configContextDigest(envelope.config, input.definition);
  if (digest.ok === false) return digest;
  if (!isNonEmptyString(envelope.resolvedConfigDigest)) {
    return fail("invalidCommand", "command envelope requires resolvedConfigDigest");
  }
  if (envelope.resolvedConfigDigest !== digest.value.digest) {
    return fail(
      "staleConfig",
      "command envelope resolvedConfigDigest no longer matches its context",
      {
        envelopeDigest: envelope.resolvedConfigDigest,
        currentDigest: digest.value.digest,
      },
    );
  }

  const preview = input.preview === true;
  const affectedFeatureIds = isNonEmptyString(input.featureId)
    ? [input.featureId]
    : Object.keys(applied.value.effective.params).sort();
  const receipt: ConfigCommandReceipt = {
    opId: envelope.opId,
    groupId: envelope.groupId,
    status: preview ? "previewed" : "committed",
    resolvedConfigDigest: digest.value.digest,
    configDefinitionVersion: applied.value.configDefinitionVersion,
    selectedValuesDigest: digest.value.selectedValuesDigest,
    affectedFeatureIds,
  };
  return succeed({
    preview,
    writes: preview ? 0 : Math.max(countEffectiveFields(applied.value.effective), 1),
    receipt,
    effective: applied.value.effective,
    resolvedConfigDigest: digest.value.digest,
    baseUnchanged: applied.value.baseUnchanged,
  });
}

/** MS writeback rechecks the current context; a changed config is zero-write. */
export function writebackWithConfig(input: {
  receipt?: unknown;
  currentContext?: unknown;
  definition?: ConfigDefinition | null;
} = {}): ConfigResult<{
  status: "accepted";
  writes: 1;
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
}> {
  const digest = configContextDigest(input.currentContext, input.definition);
  if (digest.ok === false) return digest;
  if (
    !isPlainObject(input.receipt) ||
    !isNonEmptyString(input.receipt.resolvedConfigDigest)
  ) {
    return fail("invalidCommand", "writeback requires a command receipt");
  }
  if (input.receipt.resolvedConfigDigest !== digest.value.digest) {
    return fail(
      "staleConfig",
      "configuration changed between evaluation and writeback",
      {
        receiptDigest: input.receipt.resolvedConfigDigest,
        currentDigest: digest.value.digest,
      },
    );
  }
  let configDefinitionVersion: string | null = null;
  if (isNonEmptyString(input.receipt.configDefinitionVersion)) {
    configDefinitionVersion = input.receipt.configDefinitionVersion;
  } else {
    const shape = validateConfigContextShape(input.currentContext);
    if (shape.ok === true && shape.value.kind === "configured") {
      configDefinitionVersion = shape.value.instance.configDefinitionVersion;
    }
  }
  return succeed({
    status: "accepted",
    writes: 1,
    resolvedConfigDigest: digest.value.digest,
    configDefinitionVersion,
  });
}

// =============================================================================
// Per-configuration persistent references
// =============================================================================

export interface ConfigReferenceLike {
  kind: string;
  id: string;
}

export interface ResolvedConfiguredReference extends ConfigReferenceLike {
  resolvedId: string;
  resolvedConfigDigest: string;
}

function validateReferenceLike(input: unknown): ConfigResult<ConfigReferenceLike> {
  if (!isPlainObject(input)) {
    return fail("invalidReference", "reference must be an object");
  }
  if (!isNonEmptyString(input.kind) || !isNonEmptyString(input.id)) {
    return fail("invalidReference", "reference requires non-empty kind and id");
  }
  return succeed({ kind: input.kind, id: input.id });
}

/**
 * Resolves a reference against the target table for exactly this
 * resolvedConfigDigest. There is no global/head fallback.
 */
export function resolveConfiguredReference(input: {
  context?: unknown;
  definition?: ConfigDefinition | null;
  ref?: unknown;
  targetsByDigest?: unknown;
} = {}): ConfigResult<ResolvedConfiguredReference> {
  const ref = validateReferenceLike(input.ref);
  if (ref.ok === false) return ref;
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  const digest = configContextDigest(bound.value.context, bound.value.definition);
  if (digest.ok === false) return digest;
  if (!isPlainObject(input.targetsByDigest)) {
    return fail("missingConfigTarget", "per-configuration target tables are required", {
      resolvedConfigDigest: digest.value.digest,
    });
  }
  if (!hasOwn(input.targetsByDigest, digest.value.digest)) {
    return fail(
      "missingConfigTarget",
      "no per-configuration target table for this resolvedConfigDigest",
      { resolvedConfigDigest: digest.value.digest },
    );
  }
  const table = input.targetsByDigest[digest.value.digest];
  if (!isPlainObject(table) || !hasOwn(table, ref.value.id)) {
    return fail(
      "staleReference",
      `reference ${ref.value.id} has no target in this configuration`,
      { refId: ref.value.id, resolvedConfigDigest: digest.value.digest },
    );
  }
  const resolvedId = table[ref.value.id];
  if (!isNonEmptyString(resolvedId)) {
    return fail(
      "staleReference",
      `reference ${ref.value.id} has an invalid target in this configuration`,
      { refId: ref.value.id },
    );
  }
  return succeed({
    kind: ref.value.kind,
    id: ref.value.id,
    resolvedId,
    resolvedConfigDigest: digest.value.digest,
  });
}

/** Compiled resolutions are per-configuration derivatives and never shared. */
export function reuseCompiledConfigResolution(input: {
  compiled?: unknown;
  context?: unknown;
  definition?: ConfigDefinition | null;
} = {}): ConfigResult<{
  status: "reused";
  reused: true;
  resolvedConfigDigest: string;
}> {
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  const digest = configContextDigest(bound.value.context, bound.value.definition);
  if (digest.ok === false) return digest;
  if (
    !isPlainObject(input.compiled) ||
    !isNonEmptyString(input.compiled.resolvedConfigDigest)
  ) {
    return fail(
      "crossConfigResolution",
      "compiled resolution is missing its configuration digest",
      { requestedDigest: digest.value.digest },
    );
  }
  if (input.compiled.resolvedConfigDigest !== digest.value.digest) {
    return fail(
      "crossConfigResolution",
      "compiled resolution is a per-configuration derivative",
      {
        compiledDigest: input.compiled.resolvedConfigDigest,
        requestedDigest: digest.value.digest,
      },
    );
  }
  return succeed({
    status: "reused",
    reused: true,
    resolvedConfigDigest: digest.value.digest,
  });
}

// =============================================================================
// Tree / BOM projections
// =============================================================================

export interface ConfigTreeFeature {
  featureId: string;
  name?: string;
}

export interface ConfigTreeRow {
  featureId: string;
  name: string;
  suppressed: false;
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
}

export interface ConfigTreeProjection {
  key: string;
  projectionSchemaVersion: string;
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
  rows: ConfigTreeRow[];
  suppressed: string[];
}

/**
 * Tree projection keyed by the exact configuration. Features with an
 * effective suppression of true are omitted from `rows` and listed in
 * `suppressed`. No per-configuration feature tree is constructed.
 */
export function projectConfigTree(input: {
  workspaceRef?: unknown;
  versionRef?: unknown;
  context?: unknown;
  definition?: ConfigDefinition | null;
  features?: unknown;
  base?: unknown;
} = {}): ConfigResult<ConfigTreeProjection> {
  const workspaceRef = validateWorkspaceRef(input.workspaceRef, "workspaceRef");
  if (workspaceRef.ok === false) return fail("invalidProjection", workspaceRef.error.message);
  const versionRef = validateConfigVersionRef(input.versionRef);
  if (versionRef.ok === false) {
    return fail("invalidProjection", "tree projection requires a pinned versionRef", {
      cause: versionRef.error.code,
    });
  }
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  if (!sameVersionRef(bound.value.context.versionRef, versionRef.value)) {
    return fail(
      "configVersionMismatch",
      "tree projection pins a different version than the ConfigContext",
      {
        contextVersionRef: bound.value.context.versionRef,
        projectionVersionRef: versionRef.value,
      },
    );
  }

  const featuresInput = input.features ?? [];
  if (!Array.isArray(featuresInput)) {
    return fail("invalidProjection", "features must be an array");
  }
  const features: ConfigTreeFeature[] = [];
  const featureIds = new Set<string>();
  for (const [index, rawFeature] of featuresInput.entries()) {
    if (!isPlainObject(rawFeature) || !isNonEmptyString(rawFeature.featureId)) {
      return fail("invalidProjection", `features[${index}] requires a featureId`);
    }
    if (featureIds.has(rawFeature.featureId)) {
      return fail("invalidProjection", `features[${index}] duplicates ${rawFeature.featureId}`);
    }
    featureIds.add(rawFeature.featureId);
    features.push({
      featureId: rawFeature.featureId,
      ...(typeof rawFeature.name === "string" ? { name: rawFeature.name } : {}),
    });
  }

  const applied = applyConfigRules({
    definition: bound.value.definition,
    context: bound.value.context,
    base: input.base,
  });
  if (applied.ok === false) return applied;
  const digest = applied.value.resolvedConfigDigest;
  const rows = features
    .filter(
      (feature) =>
        applied.value.effective.suppression[feature.featureId] !== true,
    )
    .map((feature) => ({
      featureId: feature.featureId,
      name: feature.name ?? feature.featureId,
      suppressed: false as const,
      resolvedConfigDigest: digest,
      configDefinitionVersion: applied.value.configDefinitionVersion,
    }));
  const suppressed = features
    .filter(
      (feature) =>
        applied.value.effective.suppression[feature.featureId] === true,
    )
    .map((feature) => feature.featureId);
  const key = `cfgtree:${sha256Hex(stableStringifyJson({
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    workspaceRef: workspaceRef.value,
    versionRef: versionRef.value,
    resolvedConfigDigest: digest,
  }))}`;
  return succeed({
    key,
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: digest,
    configDefinitionVersion: applied.value.configDefinitionVersion,
    rows,
    suppressed,
  });
}

export interface ConfigBomPart {
  partId: string;
  valid: boolean;
  propertyRevision: string;
  occurrenceCount?: number;
  baseNumber?: string;
}

export interface ConfigBomItem {
  partId: string;
  partNumber: string | null;
  propertyRevision: string;
  quantity: number;
  valid: true;
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
}

export interface ConfigBomProjection {
  key: string;
  projectionSchemaVersion: string;
  resolvedConfigDigest: string;
  configDefinitionVersion: string | null;
  items: ConfigBomItem[];
  totalQuantity: number;
}

/**
 * BOM projection for one configuration. Only valid property/output revisions
 * are consumed; stale/faulted parts block the whole BOM with zero items.
 * Quantity comes from occurrence counts, never from configuration combinations.
 */
export function projectConfigBom(input: {
  context?: unknown;
  definition?: ConfigDefinition | null;
  parts?: unknown;
  versionRef?: unknown;
} = {}): ConfigResult<ConfigBomProjection> {
  const bound = bindConfigContext(input.definition, input.context);
  if (bound.ok === false) return bound;
  if (input.versionRef !== undefined && input.versionRef !== null) {
    const versionRef = validateConfigVersionRef(input.versionRef);
    if (versionRef.ok === false) return fail("invalidProjection", "BOM versionRef must be pinned");
    if (!sameVersionRef(bound.value.context.versionRef, versionRef.value)) {
      return fail(
        "configVersionMismatch",
        "BOM projection pins a different version than the ConfigContext",
      );
    }
  }

  if (!Array.isArray(input.parts)) {
    return fail("invalidProjection", "parts must be an array");
  }
  const parts: ConfigBomPart[] = [];
  const partIds = new Set<string>();
  const blockedPartIds: string[] = [];
  for (const [index, rawPart] of input.parts.entries()) {
    if (!isPlainObject(rawPart) || !isNonEmptyString(rawPart.partId)) {
      return fail("invalidProjection", `parts[${index}] requires a partId`);
    }
    if (partIds.has(rawPart.partId)) {
      return fail("invalidProjection", `parts[${index}] duplicates ${rawPart.partId}`);
    }
    partIds.add(rawPart.partId);
    if (rawPart.valid !== true || !isNonEmptyString(rawPart.propertyRevision)) {
      blockedPartIds.push(rawPart.partId);
      continue;
    }
    let occurrenceCount: number | undefined;
    if (rawPart.occurrenceCount !== undefined) {
      if (
        typeof rawPart.occurrenceCount !== "number" ||
        !Number.isInteger(rawPart.occurrenceCount) ||
        rawPart.occurrenceCount < 1
      ) {
        return fail(
          "invalidProjection",
          `parts[${index}].occurrenceCount must be a positive integer`,
        );
      }
      occurrenceCount = rawPart.occurrenceCount;
    }
    let baseNumber: string | undefined;
    if (rawPart.baseNumber !== undefined) {
      if (typeof rawPart.baseNumber !== "string") {
        return fail("invalidProjection", `parts[${index}].baseNumber must be a string`);
      }
      baseNumber = rawPart.baseNumber;
    }
    parts.push({
      partId: rawPart.partId,
      valid: true,
      propertyRevision: rawPart.propertyRevision,
      ...(occurrenceCount === undefined ? {} : { occurrenceCount }),
      ...(baseNumber === undefined ? {} : { baseNumber }),
    });
  }
  if (blockedPartIds.length > 0) {
    return fail(
      "bomBlocked",
      "BOM consumes only valid property/output revisions",
      { blockedPartIds },
    );
  }

  const applied = applyConfigRules({
    definition: bound.value.definition,
    context: bound.value.context,
  });
  if (applied.ok === false) return applied;
  const digest = applied.value.resolvedConfigDigest;
  const items: ConfigBomItem[] = [];
  for (const part of parts) {
    const configuredProperties = applied.value.effective.partProperties[part.partId];
    let partNumber: string | null = part.baseNumber ?? null;
    if (configuredProperties !== undefined && hasOwn(configuredProperties, "number")) {
      const configuredNumber = configuredProperties.number;
      if (typeof configuredNumber !== "string") {
        return fail(
          "invalidPartProperty",
          `configured part number for ${part.partId} must be a string`,
          { partId: part.partId, value: cloneValue(configuredNumber) },
        );
      }
      partNumber = configuredNumber;
    }
    items.push({
      partId: part.partId,
      partNumber,
      propertyRevision: part.propertyRevision,
      quantity: part.occurrenceCount ?? 1,
      valid: true,
      resolvedConfigDigest: digest,
      configDefinitionVersion: applied.value.configDefinitionVersion,
    });
  }
  const key = `cfgbom:${sha256Hex(stableStringifyJson({
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: digest,
    parts: items.map((item) => ({
      partId: item.partId,
      propertyRevision: item.propertyRevision,
      quantity: item.quantity,
    })),
  }))}`;
  return succeed({
    key,
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: digest,
    configDefinitionVersion: applied.value.configDefinitionVersion,
    items,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
  });
}

// =============================================================================
// Overlay cleanup (preflight + reject / explicit cascade plan)
// =============================================================================

export type ConfigOverlayTarget =
  | { kind: "feature"; featureId: string }
  | { kind: "variable"; variableId: string }
  | { kind: "part"; partId: string }
  | { kind: "partProperty"; partId: string; propertyId: string }
  | { kind: "configProperty"; propertyId: string }
  | { kind: "configOption"; propertyId: string; optionId: string };

export interface ConfigReferenceReport {
  targets: ConfigOverlayTarget[];
  affectedRuleIds: string[];
  affectedConditionIds: string[];
  affectedPropagationIds: string[];
  affectedSelectedValues: SelectedConfigValue[];
  blocked: boolean;
}

export type ConfigCleanupStrategy = "reject-if-referenced" | "cascade-cleanup";

export interface ConfigCleanupPlan {
  strategy: ConfigCleanupStrategy;
  definition: ConfigDefinition;
  context: ConfigContext | null;
  requiresReselection: boolean;
  removedRuleIds: string[];
  removedConditionIds: string[];
  removedPropagationIds: string[];
  removedPropertyIds: string[];
  removedOptions: Array<{ propertyId: string; optionId: string }>;
  previousConfigDefinitionVersion: string;
  nextConfigDefinitionVersion: string;
  nextResolvedConfigDigest: string | null;
  affected: ConfigReferenceReport;
}

function validateOverlayTargets(
  input: unknown,
  definition: ConfigDefinition,
): ConfigResult<ConfigOverlayTarget[]> {
  if (!Array.isArray(input) || input.length === 0) {
    return fail("invalidOverlayTarget", "overlay targets must be a non-empty array");
  }
  const propertiesById = new Map(
    definition.properties.map((property) => [property.propertyId, property]),
  );
  const targets: ConfigOverlayTarget[] = [];
  const seen = new Set<string>();
  for (const [index, raw] of input.entries()) {
    if (!isPlainObject(raw)) {
      return fail("invalidOverlayTarget", `targets[${index}] must be an object`);
    }
    let target: ConfigOverlayTarget;
    if (raw.kind === "feature") {
      if (!isNonEmptyString(raw.featureId)) {
        return fail("invalidOverlayTarget", `targets[${index}].featureId is required`);
      }
      target = { kind: "feature", featureId: raw.featureId };
    } else if (raw.kind === "variable") {
      if (!isNonEmptyString(raw.variableId)) {
        return fail("invalidOverlayTarget", `targets[${index}].variableId is required`);
      }
      target = { kind: "variable", variableId: raw.variableId };
    } else if (raw.kind === "part") {
      if (!isNonEmptyString(raw.partId)) {
        return fail("invalidOverlayTarget", `targets[${index}].partId is required`);
      }
      target = { kind: "part", partId: raw.partId };
    } else if (raw.kind === "partProperty") {
      if (!isNonEmptyString(raw.partId) || !isNonEmptyString(raw.propertyId)) {
        return fail(
          "invalidOverlayTarget",
          `targets[${index}] requires partId and propertyId`,
        );
      }
      target = {
        kind: "partProperty",
        partId: raw.partId,
        propertyId: raw.propertyId,
      };
    } else if (raw.kind === "configProperty") {
      if (!isNonEmptyString(raw.propertyId) || !propertiesById.has(raw.propertyId)) {
        return fail("unknownProperty", `targets[${index}] references an unknown property`, {
          propertyId: raw.propertyId ?? null,
        });
      }
      target = { kind: "configProperty", propertyId: raw.propertyId };
    } else if (raw.kind === "configOption") {
      if (!isNonEmptyString(raw.propertyId) || !propertiesById.has(raw.propertyId)) {
        return fail("unknownProperty", `targets[${index}] references an unknown property`, {
          propertyId: raw.propertyId ?? null,
        });
      }
      const property = propertiesById.get(raw.propertyId);
      if (property.kind !== "list") {
        return fail(
          "invalidOverlayTarget",
          `targets[${index}] targets an option of a non-list property`,
        );
      }
      if (
        !isNonEmptyString(raw.optionId) ||
        !property.options.some((option) => option.optionId === raw.optionId)
      ) {
        return fail("unknownOption", `targets[${index}] references an unknown option`, {
          propertyId: raw.propertyId,
          optionId: raw.optionId ?? null,
        });
      }
      target = {
        kind: "configOption",
        propertyId: raw.propertyId,
        optionId: raw.optionId,
      };
    } else {
      return fail("invalidOverlayTarget", `targets[${index}] has unknown kind`, {
        kind: raw.kind ?? null,
      });
    }
    const targetKey = stableStringifyJson(target);
    if (seen.has(targetKey)) {
      return fail("duplicateOverlayTarget", `targets[${index}] duplicates a target`);
    }
    seen.add(targetKey);
    targets.push(target);
  }
  return succeed(targets);
}

interface OverlayTargetSets {
  featureIds: Set<string>;
  variableIds: Set<string>;
  partIds: Set<string>;
  partPropertyKeys: Set<string>;
  propertyIds: Set<string>;
  optionKeys: Set<string>;
}

function overlayTargetSets(targets: ConfigOverlayTarget[]): OverlayTargetSets {
  const sets: OverlayTargetSets = {
    featureIds: new Set(),
    variableIds: new Set(),
    partIds: new Set(),
    partPropertyKeys: new Set(),
    propertyIds: new Set(),
    optionKeys: new Set(),
  };
  for (const target of targets) {
    if (target.kind === "feature") sets.featureIds.add(target.featureId);
    else if (target.kind === "variable") sets.variableIds.add(target.variableId);
    else if (target.kind === "part") sets.partIds.add(target.partId);
    else if (target.kind === "partProperty") {
      sets.partPropertyKeys.add(`${target.partId}\u0000${target.propertyId}`);
    } else if (target.kind === "configProperty") {
      sets.propertyIds.add(target.propertyId);
    } else {
      // Deleting an option does not delete its owning property. Only explicit
      // configProperty targets enter propertyIds; option targets are tracked
      // separately so unrelated rules/conditions/propagations survive.
      sets.optionKeys.add(`${target.propertyId}\u0000${target.optionId}`);
    }
  }
  return sets;
}

function predicateReferencesProperty(
  predicate: ConfigPredicate,
  propertyIds: Set<string>,
): boolean {
  if ("and" in predicate) {
    return predicate.and.some((operand) =>
      predicateReferencesProperty(operand, propertyIds));
  }
  if ("or" in predicate) {
    return predicate.or.some((operand) =>
      predicateReferencesProperty(operand, propertyIds));
  }
  if ("not" in predicate) {
    return predicateReferencesProperty(predicate.not, propertyIds);
  }
  return propertyIds.has(predicate.propertyId);
}

function valueSourceReferencesTarget(
  source: ConfigValueSource,
  propertyIds: Set<string>,
  optionKeys: Set<string>,
): boolean {
  if (source.kind === "constant") return false;
  if (source.kind === "property") return propertyIds.has(source.propertyId);
  if (source.kind === "listChoice") {
    if (propertyIds.has(source.propertyId)) return true;
    return source.choices.some((choice) =>
      optionKeys.has(`${source.propertyId}\u0000${choice.optionId}`));
  }
  // Expressions use their own namespace and are not parsed here. Deleting a
  // configuration property is conservatively treated as affecting them.
  return propertyIds.size > 0;
}

function ruleTargetsOverlay(rule: ConfigRule, sets: OverlayTargetSets): boolean {
  switch (rule.kind) {
    case "feature.suppression":
    case "feature.parameter":
      return sets.featureIds.has(rule.target.featureId);
    case "variable.override":
      return sets.variableIds.has(rule.target.variableId);
    case "part.property":
      return (
        sets.partIds.has(rule.target.partId) ||
        sets.partPropertyKeys.has(
          `${rule.target.partId}\u0000${rule.target.propertyId}`,
        )
      );
  }
}

/**
 * Reverse-reference preflight for deleting feature/variable/part/config
 * targets. It reports every rule, visibility condition, input propagation and
 * selected value that would be invalidated. It performs no writes.
 */
export function preflightConfigOverlayRemoval(input: {
  definition?: ConfigDefinition | null;
  context?: unknown;
  targets?: unknown;
} = {}): ConfigResult<ConfigReferenceReport> {
  if (input.definition === undefined || input.definition === null) {
    return fail("invalidDefinition", "preflight requires a ConfigDefinition");
  }
  const definition = validateConfigDefinition(input.definition);
  if (definition.ok === false) return definition;
  const targets = validateOverlayTargets(input.targets, definition.value);
  if (targets.ok === false) return targets;
  const sets = overlayTargetSets(targets.value);

  let selectedValues: SelectedConfigValue[] = [];
  if (input.context !== undefined && input.context !== null) {
    const shape = validateConfigContextShape(input.context);
    if (shape.ok === false) return shape;
    const digest = configContextDigest(shape.value, definition.value);
    if (digest.ok === false) return digest;
    if (shape.value.kind === "configured") {
      selectedValues = shape.value.instance.selectedValues;
    }
  }

  const affectedRuleIds: string[] = [];
  for (const rule of definition.value.rules) {
    if (
      ruleTargetsOverlay(rule, sets) ||
      (rule.kind !== "feature.suppression" &&
        valueSourceReferencesTarget(rule.value, sets.propertyIds, sets.optionKeys)) ||
      (rule.kind === "feature.suppression" &&
        predicateReferencesProperty(rule.suppressed, sets.propertyIds))
    ) {
      affectedRuleIds.push(rule.ruleId);
    }
  }

  const affectedConditionIds: string[] = [];
  for (const condition of definition.value.visibilityConditions) {
    if (
      sets.propertyIds.has(condition.targetPropertyId) ||
      (condition.targetOptionId !== undefined &&
        sets.optionKeys.has(
          `${condition.targetPropertyId}\u0000${condition.targetOptionId}`,
        )) ||
      predicateReferencesProperty(condition.visible, sets.propertyIds)
    ) {
      affectedConditionIds.push(condition.conditionId);
    }
  }

  const affectedPropagationIds: string[] = [];
  for (const propagation of definition.value.inputPropagations) {
    if (sets.propertyIds.has(propagation.sourcePropertyId)) {
      affectedPropagationIds.push(propagation.propagationId);
    }
  }

  const affectedSelectedValues = selectedValues.filter((selected) => {
    if (sets.propertyIds.has(selected.propertyId)) return true;
    return (
      selected.kind === "list" &&
      sets.optionKeys.has(`${selected.propertyId}\u0000${selected.optionId}`)
    );
  });

  const affected: ConfigReferenceReport = {
    targets: targets.value,
    affectedRuleIds: affectedRuleIds.sort(),
    affectedConditionIds: affectedConditionIds.sort(),
    affectedPropagationIds: affectedPropagationIds.sort(),
    affectedSelectedValues: canonicalSelectedValues(affectedSelectedValues),
    blocked:
      affectedRuleIds.length > 0 ||
      affectedConditionIds.length > 0 ||
      affectedPropagationIds.length > 0 ||
      affectedSelectedValues.length > 0,
  };
  return succeed(affected);
}

function optionRemapKey(propertyId: string, optionId: string): string {
  return `${propertyId}:${optionId}`;
}

function readOptionRemap(
  optionRemap: unknown,
  propertyId: string,
  optionId: string,
): ConfigResult<string | null> {
  if (optionRemap === undefined || optionRemap === null) return succeed(null);
  if (!isPlainObject(optionRemap)) {
    return fail("unresolvedOptionRemap", "optionRemap must be an object");
  }
  const key = optionRemapKey(propertyId, optionId);
  if (!hasOwn(optionRemap, key)) return succeed(null);
  const target = optionRemap[key];
  if (!isNonEmptyString(target)) {
    return fail("unresolvedOptionRemap", `optionRemap[${key}] must be an option id`);
  }
  return succeed(target);
}

/**
 * Plans overlay cleanup. `reject-if-referenced` (the default policy) fails if
 * any rule/condition/propagation/selection references a deleted target.
 * `cascade-cleanup` removes those references atomically and requires an
 * explicit next configDefinitionVersion; option removals need an unambiguous
 * optionRemap when the default or a current selection points at the option.
 * Nothing is partially changed and no orphan record is produced.
 */
export function planConfigOverlayCleanup(input: {
  definition?: ConfigDefinition | null;
  context?: unknown;
  targets?: unknown;
  strategy?: unknown;
  optionRemap?: unknown;
  nextConfigDefinitionVersion?: unknown;
} = {}): ConfigResult<ConfigCleanupPlan> {
  if (input.definition === undefined || input.definition === null) {
    return fail("invalidDefinition", "cleanup requires a ConfigDefinition");
  }
  const definition = validateConfigDefinition(input.definition);
  if (definition.ok === false) return definition;
  if (input.strategy !== "reject-if-referenced" && input.strategy !== "cascade-cleanup") {
    return fail(
      "invalidDefinition",
      "cleanup strategy must be reject-if-referenced or cascade-cleanup",
    );
  }
  const preflight = preflightConfigOverlayRemoval({
    definition: definition.value,
    context: input.context,
    targets: input.targets,
  });
  if (preflight.ok === false) return preflight;
  const report = preflight.value;

  let context: ConfigContext | null = null;
  if (input.context !== undefined && input.context !== null) {
    const shape = validateConfigContextShape(input.context);
    if (shape.ok === false) return shape;
    const digest = configContextDigest(shape.value, definition.value);
    if (digest.ok === false) return digest;
    context = shape.value;
  }

  if (input.strategy === "reject-if-referenced") {
    if (report.blocked) {
      return fail(
        "configTargetReferenced",
        "target is referenced by configuration overlay records",
        { affected: report },
      );
    }
    return succeed({
      strategy: "reject-if-referenced",
      definition: cloneValue(definition.value),
      context: context === null ? null : cloneValue(context),
      requiresReselection: false,
      removedRuleIds: [],
      removedConditionIds: [],
      removedPropagationIds: [],
      removedPropertyIds: [],
      removedOptions: [],
      previousConfigDefinitionVersion: definition.value.configDefinitionVersion,
      nextConfigDefinitionVersion: definition.value.configDefinitionVersion,
      nextResolvedConfigDigest: null,
      affected: report,
    });
  }

  const sets = overlayTargetSets(report.targets);
  const removedPropertyIds = [...sets.propertyIds].sort();
  const removedOptions: Array<{ propertyId: string; optionId: string }> = [];
  for (const target of report.targets) {
    if (target.kind === "configOption") {
      removedOptions.push({
        propertyId: target.propertyId,
        optionId: target.optionId,
      });
    }
  }
  removedOptions.sort((left, right) =>
    `${left.propertyId}\u0000${left.optionId}`.localeCompare(
      `${right.propertyId}\u0000${right.optionId}`,
    ));

  const changed =
    removedPropertyIds.length > 0 ||
    removedOptions.length > 0 ||
    report.affectedRuleIds.length > 0 ||
    report.affectedConditionIds.length > 0 ||
    report.affectedPropagationIds.length > 0;

  let nextConfigDefinitionVersion = definition.value.configDefinitionVersion;
  if (changed) {
    if (
      !isNonEmptyString(input.nextConfigDefinitionVersion) ||
      input.nextConfigDefinitionVersion === definition.value.configDefinitionVersion
    ) {
      return fail(
        "invalidDefinition",
        "cascade cleanup requires a new, distinct configDefinitionVersion",
        { current: definition.value.configDefinitionVersion },
      );
    }
    nextConfigDefinitionVersion = input.nextConfigDefinitionVersion;
  }

  const nextDefinition: ConfigDefinition = cloneValue(definition.value);
  nextDefinition.rules = nextDefinition.rules.filter(
    (rule) => !report.affectedRuleIds.includes(rule.ruleId),
  );
  nextDefinition.visibilityConditions = nextDefinition.visibilityConditions.filter(
    (condition) => !report.affectedConditionIds.includes(condition.conditionId),
  );
  nextDefinition.inputPropagations = nextDefinition.inputPropagations.filter(
    (propagation) =>
      !report.affectedPropagationIds.includes(propagation.propagationId),
  );

  if (removedPropertyIds.length > 0) {
    nextDefinition.properties = nextDefinition.properties.filter(
      (property) => !removedPropertyIds.includes(property.propertyId),
    );
  }

  if (removedOptions.length > 0) {
    const optionsByProperty = new Map<string, Set<string>>();
    for (const removed of removedOptions) {
      const optionSet = optionsByProperty.get(removed.propertyId) ?? new Set<string>();
      optionSet.add(removed.optionId);
      optionsByProperty.set(removed.propertyId, optionSet);
    }
    for (const [propertyId, optionIds] of optionsByProperty) {
      const property = nextDefinition.properties.find(
        (entry) => entry.propertyId === propertyId,
      );
      if (property === undefined || property.kind !== "list") {
        return fail(
          "unresolvedOptionRemap",
          `cannot remove options from missing/non-list property ${propertyId}`,
        );
      }
      property.options = property.options.filter(
        (option) => !optionIds.has(option.optionId),
      );
      if (property.options.length === 0) {
        return fail(
          "unresolvedOptionRemap",
          `removing every option of ${propertyId} requires deleting the property`,
          { propertyId },
        );
      }
      if (optionIds.has(property.defaultOptionId)) {
        const remapped = readOptionRemap(
          input.optionRemap,
          propertyId,
          property.defaultOptionId,
        );
        if (remapped.ok === false) return remapped;
        if (
          remapped.value === null ||
          !property.options.some((option) => option.optionId === remapped.value)
        ) {
          return fail(
            "unresolvedOptionRemap",
            `default option of ${propertyId} was removed without a valid remap`,
            { propertyId, removedOptionId: property.defaultOptionId },
          );
        }
        property.defaultOptionId = remapped.value;
      }
    }
  }

  if (changed) {
    nextDefinition.configDefinitionVersion = nextConfigDefinitionVersion;
  }
  const validatedNext = validateConfigDefinition(nextDefinition);
  if (validatedNext.ok === false) return validatedNext;

  let nextContext: ConfigContext | null = null;
  let requiresReselection = false;
  let nextResolvedConfigDigest: string | null = null;
  if (context !== null) {
    if (context.kind === "configured") {
      const nextSelected: SelectedConfigValue[] = [];
      for (const selected of canonicalSelectedValues(
        context.instance.selectedValues,
      )) {
        if (removedPropertyIds.includes(selected.propertyId)) {
          continue;
        }
        if (selected.kind === "list") {
          const property = validatedNext.value.properties.find(
            (entry) => entry.propertyId === selected.propertyId,
          );
          const optionStillExists =
            property !== undefined &&
            property.kind === "list" &&
            property.options.some(
              (option) => option.optionId === selected.optionId,
            );
          if (!optionStillExists) {
            const remapped = readOptionRemap(
              input.optionRemap,
              selected.propertyId,
              selected.optionId,
            );
            if (remapped.ok === false) return remapped;
            if (remapped.value === null) {
              continue;
            }
            if (
              property === undefined ||
              property.kind !== "list" ||
              !property.options.some(
                (option) => option.optionId === remapped.value,
              )
            ) {
              return fail(
                "unresolvedOptionRemap",
                `selected option ${selected.optionId} of ${selected.propertyId} has no valid remap`,
                { propertyId: selected.propertyId, optionId: selected.optionId },
              );
            }
            nextSelected.push({
              propertyId: selected.propertyId,
              kind: "list",
              optionId: remapped.value,
            });
            continue;
          }
        }
        nextSelected.push(cloneValue(selected));
      }

      const duplicated = new Set<string>();
      for (const selected of nextSelected) {
        if (duplicated.has(selected.propertyId)) {
          return fail(
            "unresolvedOptionRemap",
            "option remap collapsed two selections onto one property",
            { propertyId: selected.propertyId },
          );
        }
        duplicated.add(selected.propertyId);
      }

      if (isConfiguredConfigDefinition(validatedNext.value)) {
        requiresReselection =
          nextSelected.length !== validatedNext.value.properties.length;
        nextContext = {
          kind: "configured",
          versionRef: cloneValue(context.versionRef),
          instance: {
            configDefinitionVersion: validatedNext.value.configDefinitionVersion,
            selectedValues: canonicalSelectedValues(nextSelected),
          },
        };
        if (!requiresReselection) {
          const nextDigest = configContextDigest(
            nextContext,
            validatedNext.value,
          );
          if (nextDigest.ok === false) return nextDigest;
          nextResolvedConfigDigest = nextDigest.value.digest;
        }
      } else {
        nextContext = {
          kind: "unconfigured",
          versionRef: cloneValue(context.versionRef),
        };
      }
    } else {
      if (isConfiguredConfigDefinition(validatedNext.value)) {
        return fail(
          "configuredWorkspaceRequiresContext",
          "cleanup would leave a configured workspace without a configured context",
        );
      }
      nextContext = {
        kind: "unconfigured",
        versionRef: cloneValue(context.versionRef),
      };
    }
  }

  return succeed({
    strategy: "cascade-cleanup",
    definition: validatedNext.value,
    context: nextContext,
    requiresReselection,
    removedRuleIds: report.affectedRuleIds,
    removedConditionIds: report.affectedConditionIds,
    removedPropagationIds: report.affectedPropagationIds,
    removedPropertyIds,
    removedOptions,
    previousConfigDefinitionVersion: definition.value.configDefinitionVersion,
    nextConfigDefinitionVersion: validatedNext.value.configDefinitionVersion,
    nextResolvedConfigDigest,
    affected: report,
  });
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Part metadata / drawing & PMI anchors / artifact display contract
 * (ADR-MAP-14; B-06e, additive shared contract).
 *
 * # Scope and non-claims
 *
 * This module declares serializable contracts plus pure, deterministic
 * validation and projection helpers. It does **not** implement a material
 * library, a BOM/PDM service, a Drawing service, HLR, PMI authoring, artifact
 * storage, a renderer or any RPC/backend/UI wiring. There is no clock,
 * randomness, locale, network or kernel dependency; identical inputs produce
 * identical outputs.
 *
 * # Contract boundaries
 *
 * - `PartPropertiesRecord` is owned by an opaque `PartId` and a `RefScope`.
 *   `BodyId`/`bodyKey`/`ECInstanceId`/array indexes are never alternate keys.
 *   The property schema is versioned; unknown high versions fail closed.
 * - Material is a pinned library reference `{libraryId, version, materialId}`,
 *   never a display string. Appearance assignment is model metadata that
 *   references a versioned appearance resource; the render projection is
 *   display-only and can never own mass, material or persistent state.
 * - Pattern property inheritance follows `copyPropertiesAndAttributes`
 *   (default `true`). Per-instance overrides are addressed by persistent
 *   `FeatureInstanceId` paths; `instanceIndex`/ordinals are not keys. A pattern
 *   instance never reuses the seed `PartId`.
 * - BOM minimum fields are consumed only from valid output/property revisions
 *   bound to an exact `OutputRef.outputRevision`; invalid revisions and
 *   last-healthy substitutions block the whole BOM. Quantity comes from the
 *   occurrence count, never from render body counts or pattern indexes.
 * - Drawing definitions pin an exact workspace version, configuration and
 *   `OutputRef.outputRevision`; there is deliberately no live-head fallback.
 * - PMI records are `TopologyRef[]` + the single shared ADR-MAP-04 `Tolerance`
 *   DTO. Anchor evaluation is exactly-one: 0 => unresolved, >1 => ambiguous,
 *   unsupported => unresolved. No nearest/area/index/facet fallback exists.
 * - Artifact display metadata records actual tessellation values. Sharp/tangent
 *   topology flags are persistent, multi-label source classification with
 *   lineage. Silhouette edges are view-dependent artifacts whose cache key
 *   includes projection context and never becomes persistent topology.
 * - Render/tessellation tolerance never enters a gold path (measure/mass/
 *   export/BOM): those paths reject display artifacts structurally.
 */

import {
  type FeatureInstanceId,
  type PartId,
} from "./identity.js";
import {
  isUnpinnedPersistentRef,
  type RefResolution,
  type UnpinnedEdgeRef,
  type UnpinnedFaceRef,
  type UnpinnedRefScope,
  type UnpinnedVertexRef,
} from "./unpinned-identity.js";
import type { OutputKind, OutputRef } from "./mate.js";
import { featurePathIdentityKey, isOutputRevision } from "./history-contract.js";
import {
  ANGLE_DIMENSION,
  dimensionEquals,
  LENGTH_DIMENSION,
  type Quantity,
  stableDigest,
  type Tolerance,
  type Unit,
  validateQuantity,
  validateToleranceApplicability,
} from "./params.js";

// =============================================================================
// Result and error contract
// =============================================================================

/** Locale-neutral metadata/drawing/artifact contract error codes. */
export type MetadataErrorCode =
  | "metadata/invalid-input"
  | "metadata/unknown-key"
  | "metadata/invalid-part-properties"
  | "metadata/part-id-required"
  | "metadata/body-identity-forbidden"
  | "metadata/invalid-property-schema"
  | "metadata/schema-version-unsupported"
  | "metadata/invalid-property-value"
  | "metadata/invalid-material-ref"
  | "metadata/material-version-unpinned"
  | "metadata/invalid-appearance-ref"
  | "metadata/appearance-version-unpinned"
  | "metadata/invalid-appearance-assignment"
  | "metadata/render-state-not-persistable"
  | "metadata/invalid-pattern-policy"
  | "metadata/pattern-instance-index-forbidden"
  | "metadata/duplicate-part-id"
  | "metadata/invalid-target"
  | "bom/invalid-input"
  | "bom/blocked"
  | "bom/last-healthy-blocked"
  | "drawing/invalid-definition"
  | "drawing/unpinned-source"
  | "drawing/invalid-view"
  | "drawing/invalid-annotation"
  | "pmi/invalid-record"
  | "pmi/topology-required"
  | "pmi/non-topology-ref"
  | "pmi/duplicate-topology-ref"
  | "pmi/invalid-tolerance"
  | "pmi/tolerance-not-allowed"
  | "pmi/anchor-unresolved"
  | "pmi/anchor-ambiguous"
  | "artifact/invalid-display-metadata"
  | "artifact/invalid-tessellation"
  | "artifact/invalid-topology-flag"
  | "artifact/invalid-silhouette"
  | "artifact/projection-context-required"
  | "gold/render-tolerance-forbidden"
  | "gold/invalid-source"
  | "gold/unknown-consumer";

export interface MetadataError {
  code: MetadataErrorCode;
  message: string;
  path?: string;
  details?: Readonly<Record<string, unknown>>;
}

export interface MetadataSuccess<T> {
  ok: true;
  value: T;
}

export interface MetadataFailure {
  ok: false;
  error: MetadataError;
}

/** Uniform contract result; failure branches never carry a value. */
export type MetadataResult<T> = MetadataSuccess<T> | MetadataFailure;

function succeed<T>(value: T): MetadataSuccess<T> {
  return { ok: true, value };
}

function fail(
  code: MetadataErrorCode,
  message: string,
  path?: string,
  details?: Readonly<Record<string, unknown>>,
): MetadataFailure {
  const error: MetadataError = { code, message };
  if (path !== undefined) error.path = path;
  if (details !== undefined) error.details = details;
  return { ok: false, error };
}

// =============================================================================
// Validation primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value;
}

/** Opaque IDs are non-empty strings that are not bare numeric local ids. */
function isOpaqueId(value: unknown): value is string {
  return isNonEmptyString(value) && !/^-?\d+$/.test(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function unknownKeyFailure(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: MetadataErrorCode = "metadata/unknown-key",
): MetadataFailure | undefined {
  const allowedSet = new Set(allowed);
  const key = Object.keys(record).find((candidate) => !allowedSet.has(candidate));
  if (key === undefined) return undefined;
  return fail(code, `Unknown field "${key}"`, `${path}.${key}`, { field: key });
}

const PART_OWNER_FORBIDDEN_FIELDS = Object.freeze([
  "bodyId",
  "bodyKey",
  "ECInstanceId",
  "ecInstanceId",
  "elementId",
  "bodyRef",
  "instanceIndex",
  "index",
  "ordinal",
  "id",
]);

const POSITIONAL_FORBIDDEN_FIELDS = Object.freeze([
  "instanceIndex",
  "patternIndex",
  "seedIndex",
  "pathIndex",
  "index",
  "ordinal",
]);

function findForbiddenField(
  record: Record<string, unknown>,
  fields: readonly string[],
): string | undefined {
  const lookup = new Set(fields.map((field) => field.toLowerCase()));
  return Object.keys(record).find((key) => lookup.has(key.toLowerCase()));
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Validate a `RefScope` through the identity module's owner-ref validator.
 * `ownerId` is an opaque ID used only to exercise the `PartRef` shape; it is
 * never persisted by this helper.
 */
function validatePartScope(
  scopeInput: unknown,
  partId: unknown,
  path: string,
  code: MetadataErrorCode,
): MetadataResult<UnpinnedRefScope> {
  if (!isOpaqueId(partId)) {
    return fail("metadata/part-id-required", "A PartId must be an opaque non-numeric ID", path, {
      partId: partId ?? null,
    });
  }
  if (
    !isUnpinnedPersistentRef({
      kind: "part",
      scope: scopeInput,
      partId,
    })
  ) {
    return fail(
      code,
      "A pinned/valid RefScope is required; body handles and numeric ids are not identity",
      path,
    );
  }
  return succeed(scopeInput as UnpinnedRefScope);
}

const OUTPUT_KINDS: readonly OutputKind[] = Object.freeze([
  "body",
  "sheet",
  "wire",
  "curve",
  "point",
  "plane",
  "mateConnector",
  "composite",
]);

const OUTPUT_REF_KEYS = [
  "kind",
  "outputKind",
  "featureInstanceId",
  "portId",
  "outputRevision",
  "bodySetId",
] as const;

/**
 * Validate the generic feature output reference. This is the ADR-MAP-14
 * `OutputRef` shape already declared by the mate contract: identity is the
 * `FeatureInstanceId`, `portId` and an exact `outputRevision`.
 */
export function validateOutputRef(
  input: unknown,
  path = "outputRef",
): MetadataResult<OutputRef> {
  if (!isRecord(input)) {
    return fail("metadata/invalid-input", "OutputRef must be an object", path);
  }
  const forbidden = findForbiddenField(input, PART_OWNER_FORBIDDEN_FIELDS);
  if (forbidden !== undefined) {
    return fail(
      "metadata/body-identity-forbidden",
      `OutputRef may not carry storage/positional field "${forbidden}"`,
      `${path}.${forbidden}`,
      { field: forbidden },
    );
  }
  const unknown = unknownKeyFailure(input, OUTPUT_REF_KEYS, path);
  if (unknown !== undefined) return unknown;

  if (input.kind !== "output") {
    return fail("metadata/invalid-input", 'OutputRef kind must be "output"', `${path}.kind`);
  }
  if (
    typeof input.outputKind !== "string" ||
    !(OUTPUT_KINDS as readonly string[]).includes(input.outputKind)
  ) {
    return fail(
      "metadata/invalid-input",
      `Unsupported outputKind ${JSON.stringify(input.outputKind)}`,
      `${path}.outputKind`,
      { allowed: OUTPUT_KINDS },
    );
  }
  if (!isOpaqueId(input.featureInstanceId)) {
    return fail(
      "metadata/invalid-input",
      "OutputRef requires an opaque FeatureInstanceId",
      `${path}.featureInstanceId`,
    );
  }
  if (!isNonEmptyString(input.portId)) {
    return fail("metadata/invalid-input", "OutputRef requires a portId", `${path}.portId`);
  }
  // F-01: one canonical domain (1..OUTPUT_REVISION_MAX safe integer). A
  // non-negative check here would accept 0, unsafe integers and overflow.
  if (!isOutputRevision(input.outputRevision)) {
    return fail(
      "metadata/invalid-input",
      "OutputRef requires an exact outputRevision in 1..OUTPUT_REVISION_MAX (no live head)",
      `${path}.outputRevision`,
    );
  }
  if (input.bodySetId !== undefined && !isNonEmptyString(input.bodySetId)) {
    return fail(
      "metadata/invalid-input",
      "OutputRef bodySetId must be a non-empty string when present",
      `${path}.bodySetId`,
    );
  }

  return succeed({
    kind: "output",
    outputKind: input.outputKind as OutputKind,
    featureInstanceId: input.featureInstanceId as FeatureInstanceId,
    portId: input.portId,
    outputRevision: input.outputRevision,
    ...(input.bodySetId !== undefined ? { bodySetId: input.bodySetId as string } : {}),
  });
}

function scopeIsPinned(scope: UnpinnedRefScope): boolean {
  const versionRef = scope.versionRef;
  if (versionRef === undefined || versionRef.kind !== "pinned") return false;
  return (
    isNonEmptyString(versionRef.changesetId) ||
    isNonEmptyString(versionRef.namedVersionId) ||
    isNonNegativeInteger(versionRef.changesetIndex)
  );
}

// =============================================================================
// Property schema / PartProperties (PartId-owned)
// =============================================================================

/** Version of the part-property schema contract implemented by this module. */
export const PART_PROPERTY_SCHEMA_VERSION = "1.0.0";
export const SUPPORTED_PART_PROPERTY_SCHEMA_MAJOR = 1;

const SCHEMA_VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

export function validatePartPropertySchemaVersion(
  input: unknown,
  path = "propertySchemaVersion",
): MetadataResult<string> {
  if (typeof input !== "string") {
    return fail(
      "metadata/schema-version-unsupported",
      "propertySchemaVersion must be a version string such as 1.0.0",
      path,
    );
  }
  const match = SCHEMA_VERSION_PATTERN.exec(input);
  if (match === null) {
    return fail(
      "metadata/schema-version-unsupported",
      `Unsupported property schema version "${input}"`,
      path,
      { supportedMajor: SUPPORTED_PART_PROPERTY_SCHEMA_MAJOR },
    );
  }
  const major = Number(match[1]);
  if (major !== SUPPORTED_PART_PROPERTY_SCHEMA_MAJOR) {
    return fail(
      "metadata/schema-version-unsupported",
      `Unknown high property schema major ${major}; fail-closed (no field dropping)`,
      path,
      { schemaVersion: input, supportedMajor: SUPPORTED_PART_PROPERTY_SCHEMA_MAJOR },
    );
  }
  return succeed(input);
}

export type PropertyValueKind =
  | "string"
  | "number"
  | "boolean"
  | "length"
  | "angle"
  | "enum";

export const PROPERTY_VALUE_KINDS: readonly PropertyValueKind[] = Object.freeze([
  "string",
  "number",
  "boolean",
  "length",
  "angle",
  "enum",
]);

/** Reserved standard PartProperties field names; not valid custom names. */
export const RESERVED_PART_PROPERTY_NAMES: readonly string[] = Object.freeze([
  "name",
  "partNumber",
  "description",
  "material",
]);

export const PART_PROPERTY_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface PartPropertyDefinition {
  name: string;
  valueKind: PropertyValueKind;
  /** Canonical unit for length/angle definitions; defaults are mm/deg. */
  unit?: Unit;
  /** Enum members; required for `enum`, rejected for every other kind. */
  enumValues?: readonly string[];
  displayName?: string;
}

/** Versioned, typed property schema. */
export interface PartPropertySchema {
  schemaVersion: string;
  definitions: readonly PartPropertyDefinition[];
}

const PROPERTY_DEFINITION_KEYS = [
  "name",
  "valueKind",
  "unit",
  "enumValues",
  "displayName",
] as const;

function validatePropertyDefinition(
  input: unknown,
  path: string,
): MetadataResult<PartPropertyDefinition> {
  if (!isRecord(input)) {
    return fail("metadata/invalid-property-schema", "Property definition must be an object", path);
  }
  const unknown = unknownKeyFailure(input, PROPERTY_DEFINITION_KEYS, path, "metadata/invalid-property-schema");
  if (unknown !== undefined) return unknown;

  if (typeof input.name !== "string" || !PART_PROPERTY_NAME_PATTERN.test(input.name)) {
    return fail(
      "metadata/invalid-property-schema",
      "Property name must match [A-Za-z_][A-Za-z0-9_]*",
      `${path}.name`,
      { name: input.name ?? null },
    );
  }
  if (RESERVED_PART_PROPERTY_NAMES.includes(input.name)) {
    return fail(
      "metadata/invalid-property-schema",
      `Property name "${input.name}" is reserved for a standard PartProperties field`,
      `${path}.name`,
    );
  }
  if (
    typeof input.valueKind !== "string" ||
    !(PROPERTY_VALUE_KINDS as readonly string[]).includes(input.valueKind)
  ) {
    return fail(
      "metadata/invalid-property-schema",
      `Unsupported property valueKind ${JSON.stringify(input.valueKind)}`,
      `${path}.valueKind`,
      { allowed: PROPERTY_VALUE_KINDS },
    );
  }
  const valueKind = input.valueKind as PropertyValueKind;
  if (input.displayName !== undefined && typeof input.displayName !== "string") {
    return fail(
      "metadata/invalid-property-schema",
      "displayName must be a string",
      `${path}.displayName`,
    );
  }

  let unit: Unit | undefined;
  if (hasOwn(input, "unit")) {
    if (valueKind !== "length" && valueKind !== "angle") {
      return fail(
        "metadata/invalid-property-schema",
        `unit is only valid for length/angle properties (got ${valueKind})`,
        `${path}.unit`,
      );
    }
    const quantity = validateQuantity({ value: 1, unit: input.unit });
    if (quantity.ok === false) {
      return fail(
        "metadata/invalid-property-schema",
        `Invalid property unit: ${quantity.error.message}`,
        `${path}.unit`,
        { cause: quantity.error.code },
      );
    }
    const expected = valueKind === "length" ? LENGTH_DIMENSION : ANGLE_DIMENSION;
    if (!dimensionEquals(quantity.value.dimension, expected)) {
      return fail(
        "metadata/invalid-property-schema",
        `Property unit ${quantity.value.unit} does not match ${valueKind}`,
        `${path}.unit`,
      );
    }
    unit = quantity.value.unit;
  }

  let enumValues: readonly string[] | undefined;
  if (valueKind === "enum") {
    if (!Array.isArray(input.enumValues) || input.enumValues.length === 0) {
      return fail(
        "metadata/invalid-property-schema",
        "enum properties require a non-empty enumValues array",
        `${path}.enumValues`,
      );
    }
    const seen = new Set<string>();
    const values: string[] = [];
    for (const [index, entry] of input.enumValues.entries()) {
      if (!isNonEmptyString(entry)) {
        return fail(
          "metadata/invalid-property-schema",
          "enumValues entries must be non-empty strings",
          `${path}.enumValues[${index}]`,
        );
      }
      if (seen.has(entry)) {
        return fail(
          "metadata/invalid-property-schema",
          `Duplicate enum value "${entry}"`,
          `${path}.enumValues[${index}]`,
        );
      }
      seen.add(entry);
      values.push(entry);
    }
    enumValues = values;
  } else if (hasOwn(input, "enumValues")) {
    return fail(
      "metadata/invalid-property-schema",
      "enumValues is only valid for enum properties",
      `${path}.enumValues`,
    );
  }

  return succeed({
    name: input.name,
    valueKind,
    ...(unit !== undefined ? { unit } : {}),
    ...(enumValues !== undefined ? { enumValues } : {}),
    ...(input.displayName !== undefined ? { displayName: input.displayName as string } : {}),
  });
}

export function validatePropertySchema(
  input: unknown,
  path = "schema",
): MetadataResult<PartPropertySchema> {
  if (!isRecord(input)) {
    return fail("metadata/invalid-property-schema", "Property schema must be an object", path);
  }
  const unknown = unknownKeyFailure(
    input,
    ["schemaVersion", "definitions"],
    path,
    "metadata/invalid-property-schema",
  );
  if (unknown !== undefined) return unknown;
  const schemaVersion = validatePartPropertySchemaVersion(input.schemaVersion, `${path}.schemaVersion`);
  if (schemaVersion.ok === false) return schemaVersion;
  if (!Array.isArray(input.definitions)) {
    return fail(
      "metadata/invalid-property-schema",
      "Property schema requires a definitions array",
      `${path}.definitions`,
    );
  }
  const definitions: PartPropertyDefinition[] = [];
  const names = new Set<string>();
  for (const [index, entry] of input.definitions.entries()) {
    const definition = validatePropertyDefinition(entry, `${path}.definitions[${index}]`);
    if (definition.ok === false) return definition;
    if (names.has(definition.value.name)) {
      return fail(
        "metadata/invalid-property-schema",
        `Duplicate property definition "${definition.value.name}"`,
        `${path}.definitions[${index}].name`,
      );
    }
    names.add(definition.value.name);
    definitions.push(definition.value);
  }
  return succeed({ schemaVersion: schemaVersion.value, definitions });
}

/**
 * Typed property value. `length`/`angle` carry a canonical `Quantity`; a bare
 * number never substitutes for a dimensioned value.
 */
export type PropertyScalar =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "boolean"; value: boolean }
  | { kind: "length"; value: Quantity }
  | { kind: "angle"; value: Quantity }
  | { kind: "enum"; value: string };

export type PropertyValueSet = Readonly<Record<string, PropertyScalar>>;

function validatePropertyScalarAgainstKind(
  valueKind: PropertyValueKind,
  input: unknown,
  enumValues: readonly string[] | undefined,
  path: string,
): MetadataResult<PropertyScalar> {
  if (!isRecord(input)) {
    return fail("metadata/invalid-property-value", "Property value must be an object", path);
  }

  switch (valueKind) {
    case "string": {
      const unknown = unknownKeyFailure(input, ["kind", "value"], path, "metadata/invalid-property-value");
      if (unknown !== undefined) return unknown;
      if (input.kind !== "string" || typeof input.value !== "string") {
        return fail(
          "metadata/invalid-property-value",
          'String property requires { kind: "string", value: string }',
          path,
        );
      }
      return succeed({ kind: "string", value: input.value });
    }

    case "number": {
      const unknown = unknownKeyFailure(input, ["kind", "value"], path, "metadata/invalid-property-value");
      if (unknown !== undefined) return unknown;
      if (input.kind !== "number" || typeof input.value !== "number" || !Number.isFinite(input.value)) {
        return fail(
          "metadata/invalid-property-value",
          'Number property requires { kind: "number", value: finite number }',
          path,
        );
      }
      return succeed({ kind: "number", value: input.value });
    }

    case "boolean": {
      const unknown = unknownKeyFailure(input, ["kind", "value"], path, "metadata/invalid-property-value");
      if (unknown !== undefined) return unknown;
      if (input.kind !== "boolean" || typeof input.value !== "boolean") {
        return fail(
          "metadata/invalid-property-value",
          'Boolean property requires { kind: "boolean", value: boolean }',
          path,
        );
      }
      return succeed({ kind: "boolean", value: input.value });
    }

    case "length":
    case "angle": {
      const unknown = unknownKeyFailure(input, ["kind", "value"], path, "metadata/invalid-property-value");
      if (unknown !== undefined) return unknown;
      if (input.kind !== valueKind) {
        return fail(
          "metadata/invalid-property-value",
          `Property value kind must be "${valueKind}"`,
          `${path}.kind`,
        );
      }
      const quantity = validateQuantity(input.value);
      if (quantity.ok === false) {
        return fail(
          "metadata/invalid-property-value",
          `Property quantity is invalid: ${quantity.error.message}`,
          `${path}.value`,
          { cause: quantity.error.code },
        );
      }
      const expected = valueKind === "length" ? LENGTH_DIMENSION : ANGLE_DIMENSION;
      if (!dimensionEquals(quantity.value.dimension, expected)) {
        return fail(
          "metadata/invalid-property-value",
          `Property quantity dimension does not match ${valueKind}`,
          `${path}.value`,
        );
      }
      return succeed({ kind: valueKind, value: quantity.value });
    }

    case "enum": {
      const unknown = unknownKeyFailure(input, ["kind", "value"], path, "metadata/invalid-property-value");
      if (unknown !== undefined) return unknown;
      if (input.kind !== "enum" || typeof input.value !== "string") {
        return fail(
          "metadata/invalid-property-value",
          'Enum property requires { kind: "enum", value: string }',
          path,
        );
      }
      if (enumValues !== undefined && !enumValues.includes(input.value)) {
        return fail(
          "metadata/invalid-property-value",
          `Enum value "${input.value}" is not declared by the property definition`,
          `${path}.value`,
          { allowed: enumValues },
        );
      }
      return succeed({ kind: "enum", value: input.value });
    }

    default:
      return fail(
        "metadata/invalid-property-value",
        `Unsupported property value kind ${JSON.stringify(valueKind)}`,
        path,
      );
  }
}

/** Validate one typed property value against a definition. */
export function validatePropertyValue(
  definition: PartPropertyDefinition,
  input: unknown,
  path = "property",
): MetadataResult<PropertyScalar> {
  return validatePropertyScalarAgainstKind(
    definition.valueKind,
    input,
    definition.enumValues,
    path,
  );
}

function validateUntypedPropertyScalar(
  input: unknown,
  path: string,
): MetadataResult<PropertyScalar> {
  if (!isRecord(input) || typeof input.kind !== "string") {
    return fail("metadata/invalid-property-value", "Property value requires a kind", path);
  }
  const kind = input.kind;
  if (
    kind !== "string" &&
    kind !== "number" &&
    kind !== "boolean" &&
    kind !== "length" &&
    kind !== "angle" &&
    kind !== "enum"
  ) {
    return fail(
      "metadata/invalid-property-value",
      `Unsupported property value kind ${JSON.stringify(kind)}`,
      `${path}.kind`,
    );
  }
  return validatePropertyScalarAgainstKind(kind, input, undefined, path);
}

/** Owned records are keyed by PartId; storage/positional owner fields fail. */
export interface PartPropertiesRecord {
  partId: PartId;
  scope: UnpinnedRefScope;
  propertySchemaVersion: string;
  name?: string;
  partNumber?: string;
  description?: string;
  material?: MaterialRef;
  customProperties: PropertyValueSet;
}

export interface MaterialRef {
  libraryId: string;
  version: string;
  materialId: string;
}

const MATERIAL_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;
const UNPINNED_VERSION_TOKENS = new Set([
  "latest",
  "head",
  "main",
  "master",
  "next",
  "stable",
  "*",
  "x",
]);

function validateVersionedLibraryRef(
  input: unknown,
  path: string,
  idField: string,
  invalidCode: MetadataErrorCode,
  unpinnedCode: MetadataErrorCode,
): MetadataResult<{ libraryId: string; version: string } & Record<string, string>> {
  if (!isRecord(input)) {
    return fail(invalidCode, "A versioned library reference must be an object, not a display string", path);
  }
  const unknown = unknownKeyFailure(input, ["libraryId", "version", idField], path, invalidCode);
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.libraryId)) {
    return fail(invalidCode, "libraryId is required", `${path}.libraryId`);
  }
  if (!isNonEmptyString(input.version)) {
    return fail(invalidCode, "library version is required", `${path}.version`);
  }
  if (
    !MATERIAL_VERSION_PATTERN.test(input.version) ||
    UNPINNED_VERSION_TOKENS.has(input.version.toLowerCase())
  ) {
    return fail(
      unpinnedCode,
      `Library version "${input.version}" is not an exact pin; latest/head/ranges are forbidden`,
      `${path}.version`,
      { version: input.version },
    );
  }
  if (!isNonEmptyString(input[idField])) {
    return fail(invalidCode, `${idField} is required`, `${path}.${idField}`);
  }
  return succeed({
    libraryId: input.libraryId,
    version: input.version,
    [idField]: input[idField],
  });
}

/** Validate a pinned material library reference (never a display name). */
export function validateMaterialRef(
  input: unknown,
  path = "material",
): MetadataResult<MaterialRef> {
  const validated = validateVersionedLibraryRef(
    input,
    path,
    "materialId",
    "metadata/invalid-material-ref",
    "metadata/material-version-unpinned",
  );
  if (validated.ok === false) return validated;
  return succeed({
    libraryId: validated.value.libraryId,
    version: validated.value.version,
    materialId: validated.value.materialId,
  });
}

export function validatePartProperties(
  input: unknown,
  schema?: PartPropertySchema,
  path = "partProperties",
): MetadataResult<PartPropertiesRecord> {
  if (!isRecord(input)) {
    return fail("metadata/invalid-part-properties", "PartProperties must be an object", path);
  }
  const forbidden = findForbiddenField(input, PART_OWNER_FORBIDDEN_FIELDS);
  if (forbidden !== undefined) {
    return fail(
      "metadata/body-identity-forbidden",
      `PartProperties is owned by PartId; "${forbidden}" is not an alternate owner`,
      `${path}.${forbidden}`,
      { forbiddenFields: PART_OWNER_FORBIDDEN_FIELDS },
    );
  }
  const unknown = unknownKeyFailure(
    input,
    [
      "partId",
      "scope",
      "propertySchemaVersion",
      "name",
      "partNumber",
      "description",
      "material",
      "customProperties",
    ],
    path,
    "metadata/invalid-part-properties",
  );
  if (unknown !== undefined) return unknown;

  const scope = validatePartScope(
    input.scope,
    input.partId,
    `${path}.scope`,
    "metadata/invalid-part-properties",
  );
  if (scope.ok === false) return scope;

  const schemaVersionInput = validatePartPropertySchemaVersion(
    input.propertySchemaVersion,
    `${path}.propertySchemaVersion`,
  );
  if (schemaVersionInput.ok === false) return schemaVersionInput;
  if (schema !== undefined && schema.schemaVersion !== schemaVersionInput.value) {
    return fail(
      "metadata/schema-version-unsupported",
      "PartProperties schema version does not match the supplied property schema",
      `${path}.propertySchemaVersion`,
      {
        recordVersion: schemaVersionInput.value,
        schemaVersion: schema.schemaVersion,
      },
    );
  }

  for (const field of ["name", "partNumber", "description"] as const) {
    if (hasOwn(input, field) && typeof input[field] !== "string") {
      return fail(
        "metadata/invalid-part-properties",
        `PartProperties.${field} must be a string`,
        `${path}.${field}`,
      );
    }
  }

  let material: MaterialRef | undefined;
  if (hasOwn(input, "material")) {
    const checked = validateMaterialRef(input.material, `${path}.material`);
    if (checked.ok === false) return checked;
    material = checked.value;
  }

  if (!isRecord(input.customProperties)) {
    return fail(
      "metadata/invalid-part-properties",
      "customProperties must be an object",
      `${path}.customProperties`,
    );
  }
  const definitions = schema === undefined
    ? undefined
    : new Map(schema.definitions.map((definition) => [definition.name, definition]));
  const customProperties: Record<string, PropertyScalar> = {};
  for (const name of Object.keys(input.customProperties)) {
    const valuePath = `${path}.customProperties.${name}`;
    if (!PART_PROPERTY_NAME_PATTERN.test(name)) {
      return fail(
        "metadata/invalid-part-properties",
        "Custom property names must match [A-Za-z_][A-Za-z0-9_]*",
        valuePath,
      );
    }
    if (RESERVED_PART_PROPERTY_NAMES.includes(name)) {
      return fail(
        "metadata/invalid-part-properties",
        `"${name}" is reserved for a standard PartProperties field`,
        valuePath,
      );
    }
    const definition = definitions?.get(name);
    if (definitions !== undefined && definition === undefined) {
      return fail(
        "metadata/invalid-property-schema",
        `Custom property "${name}" is not declared by schema ${schema?.schemaVersion}`,
        valuePath,
      );
    }
    const value = definition === undefined
      ? validateUntypedPropertyScalar(input.customProperties[name], valuePath)
      : validatePropertyValue(definition, input.customProperties[name], valuePath);
    if (value.ok === false) return value;
    customProperties[name] = value.value;
  }

  return succeed({
    partId: input.partId as PartId,
    scope: scope.value,
    propertySchemaVersion: schemaVersionInput.value,
    ...(input.name !== undefined ? { name: input.name as string } : {}),
    ...(input.partNumber !== undefined ? { partNumber: input.partNumber as string } : {}),
    ...(input.description !== undefined ? { description: input.description as string } : {}),
    ...(material !== undefined ? { material } : {}),
    customProperties,
  });
}

/** Deterministic material reference key; display names are never part of it. */
export function materialRefKey(ref: MaterialRef): string {
  return `${ref.libraryId}@${ref.version}/${ref.materialId}`;
}

// =============================================================================
// Appearance assignment vs render projection
// =============================================================================

export interface AppearanceRef {
  libraryId: string;
  version: string;
  appearanceId: string;
}

/** Model metadata assigned to a PartId; it references a versioned resource. */
export interface AppearanceAssignment {
  assignmentId: string;
  partId: PartId;
  scope: UnpinnedRefScope;
  appearance: AppearanceRef;
}

/** Display-only projection. It never owns model facts or persistence. */
export interface AppearanceRenderProjection {
  projectionOnly: true;
  assignmentId: string;
  partId: PartId;
  appearance: AppearanceRef;
  affectsMass: false;
  persistable: false;
}

export function validateAppearanceRef(
  input: unknown,
  path = "appearance",
): MetadataResult<AppearanceRef> {
  const validated = validateVersionedLibraryRef(
    input,
    path,
    "appearanceId",
    "metadata/invalid-appearance-ref",
    "metadata/appearance-version-unpinned",
  );
  if (validated.ok === false) return validated;
  return succeed({
    libraryId: validated.value.libraryId,
    version: validated.value.version,
    appearanceId: validated.value.appearanceId,
  });
}

const APPEARANCE_FORBIDDEN_MODEL_FIELDS = Object.freeze([
  "material",
  "materialRef",
  "density",
  "mass",
  "physical",
  "bodyKey",
  "bodyId",
  "color",
  "transparency",
  "opacity",
]);

export function validateAppearanceAssignment(
  input: unknown,
  path = "appearanceAssignment",
): MetadataResult<AppearanceAssignment> {
  if (!isRecord(input)) {
    return fail(
      "metadata/invalid-appearance-assignment",
      "Appearance assignment must be an object",
      path,
    );
  }
  const forbidden = findForbiddenField(input, APPEARANCE_FORBIDDEN_MODEL_FIELDS);
  if (forbidden !== undefined) {
    return fail(
      "metadata/invalid-appearance-assignment",
      `Appearance assignment references a versioned resource; "${forbidden}" is render/model data and is forbidden`,
      `${path}.${forbidden}`,
      { forbiddenFields: APPEARANCE_FORBIDDEN_MODEL_FIELDS },
    );
  }
  const unknown = unknownKeyFailure(
    input,
    ["assignmentId", "partId", "scope", "appearance"],
    path,
    "metadata/invalid-appearance-assignment",
  );
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.assignmentId)) {
    return fail(
      "metadata/invalid-appearance-assignment",
      "Appearance assignment requires an assignmentId",
      `${path}.assignmentId`,
    );
  }
  const scope = validatePartScope(
    input.scope,
    input.partId,
    `${path}.scope`,
    "metadata/invalid-appearance-assignment",
  );
  if (scope.ok === false) return scope;
  const appearance = validateAppearanceRef(input.appearance, `${path}.appearance`);
  if (appearance.ok === false) return appearance;
  return succeed({
    assignmentId: input.assignmentId,
    partId: input.partId as PartId,
    scope: scope.value,
    appearance: appearance.value,
  });
}

/**
 * Project a model appearance assignment into the render plane. The returned
 * object is explicitly non-persistable and mass-neutral; feeding it back as an
 * assignment is rejected because render fields are not model contract fields.
 */
export function projectAppearanceForRender(
  input: unknown,
  path = "appearanceAssignment",
): MetadataResult<AppearanceRenderProjection> {
  const assignment = validateAppearanceAssignment(input, path);
  if (assignment.ok === false) return assignment;
  return succeed({
    projectionOnly: true,
    assignmentId: assignment.value.assignmentId,
    partId: assignment.value.partId,
    appearance: cloneJson(assignment.value.appearance),
    affectsMass: false,
    persistable: false,
  });
}

/** Guard for render projections returned to callers/session caches. */
export function isRenderAppearanceProjection(
  value: unknown,
): value is AppearanceRenderProjection {
  return (
    isRecord(value) &&
    value.projectionOnly === true &&
    value.affectsMass === false &&
    value.persistable === false &&
    isOpaqueId(value.partId) &&
    isRecord(value.appearance)
  );
}

// =============================================================================
// Pattern property copy (FeatureInstanceId-addressed overrides)
// =============================================================================

export interface PatternInstanceTarget {
  partId: PartId;
  /** Persistent instance path; never an index/ordinal. */
  featurePath: readonly FeatureInstanceId[];
}

export interface PatternPropertyOverride {
  featurePath: readonly FeatureInstanceId[];
  propertyName: string;
  value: PropertyScalar;
}

export interface PatternPropertyRow {
  partId: PartId;
  featurePath: readonly FeatureInstanceId[];
  inheritedFromSeed: boolean;
  material: MaterialRef | null;
  copiedPropertyNames: readonly string[];
  overriddenPropertyNames: readonly string[];
  properties: PropertyValueSet;
}

export interface PatternPropertyProjection {
  schemaVersion: "1.0.0";
  copyPropertiesAndAttributes: boolean;
  seedPartId: PartId;
  seedPropertyRevision: string;
  rows: readonly PatternPropertyRow[];
  key: string;
}

function validateFeatureInstancePath(
  input: unknown,
  scope: UnpinnedRefScope,
  path: string,
): MetadataResult<readonly FeatureInstanceId[]> {
  if (!Array.isArray(input) || input.length === 0) {
    return fail(
      "metadata/invalid-target",
      "A FeatureInstanceId path must be a non-empty array",
      path,
    );
  }
  const ids: FeatureInstanceId[] = [];
  const seen = new Set<string>();
  for (const [index, entry] of input.entries()) {
    if (
      !isUnpinnedPersistentRef({
        kind: "feature",
        scope,
        featureInstanceId: entry,
      })
    ) {
      return fail(
        "metadata/invalid-target",
        "FeatureInstanceId path entries must be opaque persistent IDs (no indexes)",
        `${path}[${index}]`,
      );
    }
    if (seen.has(entry as string)) {
      return fail(
        "metadata/invalid-target",
        `Duplicate FeatureInstanceId ${entry as string} in one path`,
        `${path}[${index}]`,
      );
    }
    seen.add(entry as string);
    ids.push(entry as FeatureInstanceId);
  }
  return succeed(ids);
}

/**
 * Canonical F-05 identity key for a flat metadata `featurePath`.
 *
 * This delegates to `history-contract.featurePathIdentityKey`, the same
 * algorithm as `featureInstancePathIdentityKey` (`stableStringify` over the
 * ordered `FeatureInstanceId`s). Rich `FeatureInstancePath` and flat metadata
 * paths therefore share one comparison key; there is no second identity key.
 */
export function featurePathKey(path: readonly FeatureInstanceId[]): string {
  return featurePathIdentityKey(path);
}

/**
 * Legacy read-only key (FNV-1a `stableDigest`) used by pre-F-05 metadata
 * caches. New keys must use `featurePathKey`; keep this only to read/rebuild
 * old caches, never to write a second canonical key.
 */
export function legacyFeaturePathKey(path: readonly FeatureInstanceId[]): string {
  return stableDigest(path);
}

/**
 * Resolve the A.17 copy switch. Absence means `true`; an explicit boolean wins.
 * No UI/default value may silently override this contract decision.
 */
export function resolveCopyPropertiesAndAttributes(
  input: unknown,
): MetadataResult<boolean> {
  if (input === undefined) return succeed(true);
  if (typeof input !== "boolean") {
    return fail(
      "metadata/invalid-pattern-policy",
      "copyPropertiesAndAttributes must be a boolean when present",
      "copyPropertiesAndAttributes",
    );
  }
  return succeed(input);
}

function validateOverrideValueAgainstSeed(
  seedValue: PropertyScalar,
  input: unknown,
  path: string,
): MetadataResult<PropertyScalar> {
  if (!isRecord(input)) {
    return fail("metadata/invalid-property-value", "Override value must be an object", path);
  }
  if (input.kind !== seedValue.kind) {
    return fail(
      "metadata/invalid-property-value",
      `Override value kind must match the seed property kind "${seedValue.kind}"`,
      `${path}.kind`,
    );
  }
  switch (seedValue.kind) {
    case "string":
    case "enum":
      if (input.kind !== seedValue.kind || typeof input.value !== "string") {
        return fail("metadata/invalid-property-value", "Override requires a string value", path);
      }
      return succeed({ kind: seedValue.kind, value: input.value });
    case "number":
      if (typeof input.value !== "number" || !Number.isFinite(input.value)) {
        return fail("metadata/invalid-property-value", "Override requires a finite number", path);
      }
      return succeed({ kind: "number", value: input.value });
    case "boolean":
      if (typeof input.value !== "boolean") {
        return fail("metadata/invalid-property-value", "Override requires a boolean", path);
      }
      return succeed({ kind: "boolean", value: input.value });
    case "length":
    case "angle": {
      const quantity = validateQuantity(input.value);
      if (quantity.ok === false) {
        return fail("metadata/invalid-property-value", quantity.error.message, `${path}.value`);
      }
      const expected = seedValue.kind === "length" ? LENGTH_DIMENSION : ANGLE_DIMENSION;
      if (!dimensionEquals(quantity.value.dimension, expected)) {
        return fail(
          "metadata/invalid-property-value",
          `Override quantity dimension does not match ${seedValue.kind}`,
          `${path}.value`,
        );
      }
      return succeed({ kind: seedValue.kind, value: quantity.value });
    }
    default:
      return fail("metadata/invalid-property-value", "Unsupported seed property kind", path);
  }
}

/**
 * Project pattern property inheritance.
 *
 * - `copyPropertiesAndAttributes` defaults to `true`; when true each instance
 *   inherits seed custom properties and material, then applies explicit
 *   overrides. When false only instance-owned override values remain.
 * - Overrides are keyed by persistent `FeatureInstanceId` paths; any
 *   `instanceIndex`/`index`/`ordinal` key is rejected.
 * - Every instance has its own `PartId`; reusing the seed or another instance
 *   PartId is rejected (properties never copy identity).
 */
export function projectPatternProperties(input: {
  seed?: unknown;
  seedPropertyRevision?: unknown;
  instances?: unknown;
  overrides?: unknown;
  copyPropertiesAndAttributes?: unknown;
}): MetadataResult<PatternPropertyProjection> {
  if (!isRecord(input)) {
    return fail("metadata/invalid-input", "Pattern property input must be an object");
  }
  const unknown = unknownKeyFailure(
    input,
    [
      "seed",
      "seedPropertyRevision",
      "instances",
      "overrides",
      "copyPropertiesAndAttributes",
    ],
    "pattern",
  );
  if (unknown !== undefined) return unknown;

  const seed = validatePartProperties(input.seed, undefined, "pattern.seed");
  if (seed.ok === false) return seed;
  if (!isNonEmptyString(input.seedPropertyRevision)) {
    return fail(
      "metadata/invalid-input",
      "A seedPropertyRevision is required to pin the inherited property state",
      "pattern.seedPropertyRevision",
    );
  }

  const copy = resolveCopyPropertiesAndAttributes(input.copyPropertiesAndAttributes);
  if (copy.ok === false) return copy;

  if (!Array.isArray(input.instances) || input.instances.length === 0) {
    return fail(
      "metadata/invalid-pattern-policy",
      "At least one pattern instance target is required",
      "pattern.instances",
    );
  }

  const instanceByPath = new Map<string, PatternInstanceTarget>();
  const usedPartIds = new Set<string>([seed.value.partId]);
  for (const [index, raw] of input.instances.entries()) {
    const pathPrefix = `pattern.instances[${index}]`;
    if (!isRecord(raw)) {
      return fail("metadata/invalid-target", "Instance target must be an object", pathPrefix);
    }
    const forbidden = findForbiddenField(raw, POSITIONAL_FORBIDDEN_FIELDS);
    if (forbidden !== undefined) {
      return fail(
        "metadata/pattern-instance-index-forbidden",
        `Pattern overrides are addressed by FeatureInstanceId, not "${forbidden}"`,
        `${pathPrefix}.${forbidden}`,
        { forbiddenFields: POSITIONAL_FORBIDDEN_FIELDS },
      );
    }
    const unknownInstance = unknownKeyFailure(
      raw,
      ["partId", "featurePath"],
      pathPrefix,
      "metadata/invalid-target",
    );
    if (unknownInstance !== undefined) return unknownInstance;
    const partScope = validatePartScope(
      seed.value.scope,
      raw.partId,
      `${pathPrefix}.partId`,
      "metadata/invalid-target",
    );
    if (partScope.ok === false) return partScope;
    if (usedPartIds.has(raw.partId as string)) {
      return fail(
        "metadata/duplicate-part-id",
        `Pattern instance PartId "${toDisplayText(raw.partId)}" is duplicated or reuses the seed PartId`,
        `${pathPrefix}.partId`,
      );
    }
    usedPartIds.add(raw.partId as string);
    const featurePath = validateFeatureInstancePath(
      raw.featurePath,
      seed.value.scope,
      `${pathPrefix}.featurePath`,
    );
    if (featurePath.ok === false) return featurePath;
    const key = featurePathKey(featurePath.value);
    if (instanceByPath.has(key)) {
      return fail(
        "metadata/invalid-target",
        "Duplicate pattern instance FeatureInstanceId path",
        `${pathPrefix}.featurePath`,
      );
    }
    instanceByPath.set(key, {
      partId: raw.partId as PartId,
      featurePath: featurePath.value,
    });
  }

  const overrides = input.overrides === undefined ? [] : input.overrides;
  if (!Array.isArray(overrides)) {
    return fail("metadata/invalid-input", "Pattern overrides must be an array", "pattern.overrides");
  }
  const overrideByTarget = new Map<string, Map<string, PropertyScalar>>();
  for (const [index, raw] of overrides.entries()) {
    const pathPrefix = `pattern.overrides[${index}]`;
    if (!isRecord(raw)) {
      return fail("metadata/invalid-target", "Override must be an object", pathPrefix);
    }
    const forbidden = findForbiddenField(raw, POSITIONAL_FORBIDDEN_FIELDS);
    if (forbidden !== undefined) {
      return fail(
        "metadata/pattern-instance-index-forbidden",
        `Pattern overrides are addressed by FeatureInstanceId, not "${forbidden}"`,
        `${pathPrefix}.${forbidden}`,
        { forbiddenFields: POSITIONAL_FORBIDDEN_FIELDS },
      );
    }
    const unknownOverride = unknownKeyFailure(
      raw,
      ["featurePath", "propertyName", "value"],
      pathPrefix,
      "metadata/invalid-target",
    );
    if (unknownOverride !== undefined) return unknownOverride;
    const featurePath = validateFeatureInstancePath(
      raw.featurePath,
      seed.value.scope,
      `${pathPrefix}.featurePath`,
    );
    if (featurePath.ok === false) return featurePath;
    const targetKey = featurePathKey(featurePath.value);
    if (!instanceByPath.has(targetKey)) {
      return fail(
        "metadata/invalid-target",
        "Override targets an unknown pattern instance path",
        `${pathPrefix}.featurePath`,
      );
    }
    if (typeof raw.propertyName !== "string" || !PART_PROPERTY_NAME_PATTERN.test(raw.propertyName)) {
      return fail(
        "metadata/invalid-property-value",
        "Override propertyName must match [A-Za-z_][A-Za-z0-9_]*",
        `${pathPrefix}.propertyName`,
      );
    }
    const seedValue = seed.value.customProperties[raw.propertyName];
    if (seedValue === undefined) {
      return fail(
        "metadata/invalid-property-value",
        `Override property "${raw.propertyName}" does not exist on the seed`,
        `${pathPrefix}.propertyName`,
      );
    }
    const value = validateOverrideValueAgainstSeed(seedValue, raw.value, `${pathPrefix}.value`);
    if (value.ok === false) return value;
    const targetOverrides = overrideByTarget.get(targetKey) ?? new Map<string, PropertyScalar>();
    if (targetOverrides.has(raw.propertyName)) {
      return fail(
        "metadata/invalid-property-value",
        `Duplicate override for "${raw.propertyName}" on one instance path`,
        `${pathPrefix}.propertyName`,
      );
    }
    targetOverrides.set(raw.propertyName, value.value);
    overrideByTarget.set(targetKey, targetOverrides);
  }

  const seedPropertyNames = Object.keys(seed.value.customProperties).sort();
  const rows: PatternPropertyRow[] = [];
  for (const target of instanceByPath.values()) {
    const key = featurePathKey(target.featurePath);
    const targetOverrides = overrideByTarget.get(key) ?? new Map<string, PropertyScalar>();
    const properties: Record<string, PropertyScalar> = {};
    if (copy.value) {
      for (const name of seedPropertyNames) {
        properties[name] = cloneJson(seed.value.customProperties[name]);
      }
    }
    for (const [name, value] of targetOverrides) {
      properties[name] = cloneJson(value);
    }
    rows.push({
      partId: target.partId,
      featurePath: [...target.featurePath],
      inheritedFromSeed: copy.value,
      material: copy.value && seed.value.material !== undefined
        ? cloneJson(seed.value.material)
        : null,
      copiedPropertyNames: copy.value ? seedPropertyNames : [],
      overriddenPropertyNames: [...targetOverrides.keys()].sort(),
      properties,
    });
  }
  rows.sort((left, right) => (left.partId < right.partId ? -1 : left.partId > right.partId ? 1 : 0));

  const keyMaterial = {
    schemaVersion: "1.0.0" as const,
    copyPropertiesAndAttributes: copy.value,
    seedPartId: seed.value.partId,
    seedPropertyRevision: input.seedPropertyRevision,
    rows: rows.map((row) => ({
      partId: row.partId,
      featurePath: row.featurePath,
      inheritedFromSeed: row.inheritedFromSeed,
      material: row.material,
      overriddenPropertyNames: row.overriddenPropertyNames,
      properties: row.properties,
    })),
  };

  return succeed({
    schemaVersion: "1.0.0",
    copyPropertiesAndAttributes: copy.value,
    seedPartId: seed.value.partId,
    seedPropertyRevision: input.seedPropertyRevision,
    rows,
    key: `pattern-props:${stableDigest(keyMaterial)}`,
  });
}

// =============================================================================
// BOM minimum consumption (valid revisions only)
// =============================================================================

export const BOM_PROJECTION_SCHEMA_VERSION = "1.0.0";

/** Minimum BOM line fields (ADR-MAP-14 §2.4). */
export const BOM_MINIMUM_FIELDS: readonly string[] = Object.freeze([
  "partId",
  "partNumber",
  "name",
  "description",
  "material",
  "quantity",
  "revision",
]);

export type BomSourceValidity =
  | "valid"
  | "stale"
  | "faulted"
  | "ambiguous"
  | "unsupported"
  | "configUnresolved";

export const BOM_SOURCE_VALIDITIES: readonly BomSourceValidity[] = Object.freeze([
  "valid",
  "stale",
  "faulted",
  "ambiguous",
  "unsupported",
  "configUnresolved",
]);

/** PDM-owned published revision; read-only projection. */
export interface BomRevisionPin {
  revisionId: string;
  valid: boolean;
  owner: "pdm";
}

export interface BomPartCandidate {
  part: PartPropertiesRecord;
  propertyRevision: string;
  outputRef: OutputRef;
  sourceValidity: BomSourceValidity;
  revision: BomRevisionPin;
  occurrenceCount: number;
  /** Diagnostic only; explicitly blocks BOM consumption. */
  lastHealthy?: boolean;
}

export interface BomMinimumLine {
  partId: PartId;
  partNumber: string;
  name: string | null;
  description: string | null;
  material: MaterialRef;
  quantity: number;
  revision: string;
  revisionOwner: "pdm";
  propertyRevision: string;
  propertySchemaVersion: string;
  outputRevision: number;
  outputRef: OutputRef;
  scope: UnpinnedRefScope;
}

export interface BomMinimumProjection {
  schemaVersion: string;
  lines: readonly BomMinimumLine[];
  totalQuantity: number;
  key: string;
}

function validateBomRevision(
  input: unknown,
  path: string,
): MetadataResult<BomRevisionPin> {
  if (!isRecord(input)) {
    return fail("bom/invalid-input", "BOM revision must be an object", path);
  }
  const unknown = unknownKeyFailure(input, ["revisionId", "valid", "owner"], path, "bom/invalid-input");
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.revisionId)) {
    return fail("bom/invalid-input", "revisionId is required", `${path}.revisionId`);
  }
  if (typeof input.valid !== "boolean") {
    return fail("bom/invalid-input", "revision.valid must be boolean", `${path}.valid`);
  }
  if (input.owner !== "pdm") {
    return fail(
      "bom/invalid-input",
      'Revision is PDM-owned and read-only; owner must be "pdm"',
      `${path}.owner`,
    );
  }
  return succeed({ revisionId: input.revisionId, valid: input.valid, owner: "pdm" });
}

/**
 * Consume BOM minimum fields. Every candidate must be a valid source/property
 * revision bound to an exact output revision; any invalid candidate, missing
 * minimum field or last-healthy substitution blocks the entire projection and
 * produces zero lines.
 */
export function projectBomMinimum(input: {
  candidates?: unknown;
}): MetadataResult<BomMinimumProjection> {
  if (!isRecord(input)) {
    return fail("bom/invalid-input", "BOM projection input must be an object");
  }
  const unknown = unknownKeyFailure(input, ["candidates"], "bom");
  if (unknown !== undefined) return unknown;
  if (!Array.isArray(input.candidates)) {
    return fail("bom/invalid-input", "BOM candidates must be an array", "bom.candidates");
  }

  const prepared: Array<{
    part: PartPropertiesRecord;
    propertyRevision: string;
    outputRef: OutputRef;
    revision: BomRevisionPin;
    occurrenceCount: number;
    blockers: string[];
    lastHealthy: boolean;
  }> = [];
  const seenPartIds = new Set<string>();

  for (const [index, raw] of input.candidates.entries()) {
    const path = `bom.candidates[${index}]`;
    if (!isRecord(raw)) {
      return fail("bom/invalid-input", "BOM candidate must be an object", path);
    }
    const unknownCandidate = unknownKeyFailure(
      raw,
      ["part", "propertyRevision", "outputRef", "sourceValidity", "revision", "occurrenceCount", "lastHealthy"],
      path,
      "bom/invalid-input",
    );
    if (unknownCandidate !== undefined) return unknownCandidate;

    const part = validatePartProperties(raw.part, undefined, `${path}.part`);
    if (part.ok === false) return part;
    if (seenPartIds.has(part.value.partId)) {
      return fail(
        "bom/invalid-input",
        `Duplicate PartId "${part.value.partId}" in BOM candidates`,
        `${path}.part.partId`,
      );
    }
    seenPartIds.add(part.value.partId);

    if (!isNonEmptyString(raw.propertyRevision)) {
      return fail(
        "bom/invalid-input",
        "propertyRevision is required to pin the property state",
        `${path}.propertyRevision`,
      );
    }
    const outputRef = validateOutputRef(raw.outputRef, `${path}.outputRef`);
    if (outputRef.ok === false) return outputRef;
    if (
      typeof raw.sourceValidity !== "string" ||
      !(BOM_SOURCE_VALIDITIES as readonly string[]).includes(raw.sourceValidity)
    ) {
      return fail(
        "bom/invalid-input",
        `Unsupported sourceValidity ${JSON.stringify(raw.sourceValidity)}`,
        `${path}.sourceValidity`,
        { allowed: BOM_SOURCE_VALIDITIES },
      );
    }
    const revision = validateBomRevision(raw.revision, `${path}.revision`);
    if (revision.ok === false) return revision;
    const lastHealthy = raw.lastHealthy === undefined ? false : raw.lastHealthy;
    if (typeof lastHealthy !== "boolean") {
      return fail("bom/invalid-input", "lastHealthy must be boolean when present", `${path}.lastHealthy`);
    }

    const blockers: string[] = [];
    if (raw.sourceValidity !== "valid") blockers.push(`source:${raw.sourceValidity}`);
    if (lastHealthy) blockers.push("last-healthy");
    if (!revision.value.valid) blockers.push("revision-invalid");
    if (!isPositiveInteger(raw.occurrenceCount)) blockers.push("invalid-quantity");
    if (part.value.material === undefined) blockers.push("missing-material");
    if (part.value.partNumber === undefined || part.value.partNumber.length === 0) {
      blockers.push("missing-part-number");
    }

    prepared.push({
      part: part.value,
      propertyRevision: raw.propertyRevision,
      outputRef: outputRef.value,
      revision: revision.value,
      occurrenceCount: isPositiveInteger(raw.occurrenceCount) ? raw.occurrenceCount : 0,
      blockers,
      lastHealthy,
    });
  }

  const blocked = prepared.filter((candidate) => candidate.blockers.length > 0);
  if (blocked.length > 0) {
    const lastHealthyBlocked = blocked.some((candidate) => candidate.blockers.includes("last-healthy"));
    return fail(
      lastHealthyBlocked ? "bom/last-healthy-blocked" : "bom/blocked",
      lastHealthyBlocked
        ? "last-healthy data is diagnostic only and never feeds BOM"
        : "BOM consumes only valid property/output revisions; zero lines were produced",
      "bom.candidates",
      {
        blockedPartIds: blocked.map((candidate) => candidate.part.partId),
        blockers: blocked.map((candidate) => ({
          partId: candidate.part.partId,
          reasons: candidate.blockers,
        })),
      },
    );
  }

  const lines: BomMinimumLine[] = prepared.map((candidate) => ({
    partId: candidate.part.partId,
    partNumber: candidate.part.partNumber,
    name: candidate.part.name ?? null,
    description: candidate.part.description ?? null,
    material: cloneJson(candidate.part.material),
    quantity: candidate.occurrenceCount,
    revision: candidate.revision.revisionId,
    revisionOwner: "pdm",
    propertyRevision: candidate.propertyRevision,
    propertySchemaVersion: candidate.part.propertySchemaVersion,
    outputRevision: candidate.outputRef.outputRevision,
    outputRef: cloneJson(candidate.outputRef),
    scope: cloneJson(candidate.part.scope),
  }));
  lines.sort((left, right) => (left.partId < right.partId ? -1 : left.partId > right.partId ? 1 : 0));

  const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const key = `bom-min:${stableDigest({
    schemaVersion: BOM_PROJECTION_SCHEMA_VERSION,
    lines: lines.map((line) => ({
      partId: line.partId,
      partNumber: line.partNumber,
      material: line.material,
      quantity: line.quantity,
      revision: line.revision,
      propertyRevision: line.propertyRevision,
      outputRevision: line.outputRevision,
    })),
  })}`;

  return succeed({
    schemaVersion: BOM_PROJECTION_SCHEMA_VERSION,
    lines,
    totalQuantity,
    key,
  });
}

// =============================================================================
// PMI: TopologyRef[] + shared Tolerance
// =============================================================================

/** ADR-MAP-14 `TopologyRef` set, expressed with identity's ID-only refs. */
export type PmiTopologyRef = UnpinnedFaceRef | UnpinnedEdgeRef | UnpinnedVertexRef;

export function isPmiTopologyRef(value: unknown): value is PmiTopologyRef {
  return (
    isUnpinnedPersistentRef(value) &&
    (value.kind === "face" || value.kind === "edge" || value.kind === "vertex")
  );
}

export function validatePmiTopologyRefs(
  input: unknown,
  path = "topologyRefs",
): MetadataResult<readonly PmiTopologyRef[]> {
  if (!Array.isArray(input) || input.length === 0) {
    return fail(
      "pmi/topology-required",
      "PMI requires at least one persistent TopologyRef",
      path,
    );
  }
  const refs: PmiTopologyRef[] = [];
  const seen = new Set<string>();
  for (const [index, entry] of input.entries()) {
    if (!isPmiTopologyRef(entry)) {
      return fail(
        "pmi/non-topology-ref",
        "PMI anchors must be ID-only face/edge/vertex PersistentRefs; legacy bodyKey/ECInstanceId/numeric ids are rejected",
        `${path}[${index}]`,
      );
    }
    const key = stableDigest({ kind: entry.kind, id: topologyRefId(entry) });
    if (seen.has(key)) {
      return fail(
        "pmi/duplicate-topology-ref",
        "Duplicate PMI topology reference",
        `${path}[${index}]`,
      );
    }
    seen.add(key);
    refs.push(entry);
  }
  return succeed(refs);
}

function topologyRefId(ref: PmiTopologyRef): string {
  switch (ref.kind) {
    case "face":
      return ref.faceId;
    case "edge":
      return ref.edgeId;
    case "vertex":
      return ref.vertexId;
  }
}

export type PmiType = "dimension" | "gdt" | "datumTarget" | "note";
export const PMI_TYPES: readonly PmiType[] = Object.freeze([
  "dimension",
  "gdt",
  "datumTarget",
  "note",
]);

export type PmiValidity = "valid" | "stale" | "orphaned";

export interface PmiAnnotationRecord {
  annotationId: string;
  annotationVersion: number;
  scope: UnpinnedRefScope;
  sourceOutputRef: OutputRef;
  pmiType: PmiType;
  topologyRefs: readonly PmiTopologyRef[];
  tolerance?: Tolerance;
  validity: PmiValidity;
}

const PMI_RECORD_KEYS = [
  "annotationId",
  "annotationVersion",
  "scope",
  "sourceOutputRef",
  "pmiType",
  "topologyRefs",
  "tolerance",
  "validity",
] as const;

const PMI_VALIDITIES: readonly PmiValidity[] = Object.freeze(["valid", "stale", "orphaned"]);

/**
 * Validate a versioned PMI annotation record. Tolerance uses the single shared
 * ADR-MAP-04 DTO and `pmi-dimension` applicability; non-dimension PMI types
 * must not carry a modeling/annotation tolerance.
 */
export function validatePmiAnnotationRecord(
  input: unknown,
  path = "pmi",
): MetadataResult<PmiAnnotationRecord> {
  if (!isRecord(input)) {
    return fail("pmi/invalid-record", "PMI record must be an object", path);
  }
  const unknown = unknownKeyFailure(input, PMI_RECORD_KEYS, path, "pmi/invalid-record");
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.annotationId)) {
    return fail("pmi/invalid-record", "annotationId is required", `${path}.annotationId`);
  }
  if (!isPositiveInteger(input.annotationVersion)) {
    return fail(
      "pmi/invalid-record",
      "annotationVersion must be a positive integer",
      `${path}.annotationVersion`,
    );
  }
  if (typeof input.pmiType !== "string" || !(PMI_TYPES as readonly string[]).includes(input.pmiType)) {
    return fail(
      "pmi/invalid-record",
      `Unsupported pmiType ${JSON.stringify(input.pmiType)}`,
      `${path}.pmiType`,
      { allowed: PMI_TYPES },
    );
  }
  if (typeof input.validity !== "string" || !(PMI_VALIDITIES as readonly string[]).includes(input.validity)) {
    return fail(
      "pmi/invalid-record",
      `Unsupported PMI validity ${JSON.stringify(input.validity)}`,
      `${path}.validity`,
      { allowed: PMI_VALIDITIES },
    );
  }
  const outputRef = validateOutputRef(input.sourceOutputRef, `${path}.sourceOutputRef`);
  if (outputRef.ok === false) return outputRef;
  const scope = validatePartScope(
    input.scope,
    outputRef.value.featureInstanceId,
    `${path}.scope`,
    "pmi/invalid-record",
  );
  if (scope.ok === false) return scope;
  const topologyRefs = validatePmiTopologyRefs(input.topologyRefs, `${path}.topologyRefs`);
  if (topologyRefs.ok === false) return topologyRefs;

  let tolerance: Tolerance | undefined;
  if (input.tolerance !== undefined) {
    if (input.pmiType !== "dimension") {
      return fail(
        "pmi/tolerance-not-allowed",
        "Only dimension PMI records may carry the shared Tolerance DTO",
        `${path}.tolerance`,
        { pmiType: input.pmiType },
      );
    }
    const checked = validateToleranceApplicability(input.tolerance, "pmi-dimension");
    if (checked.ok === false) {
      return fail(
        "pmi/invalid-tolerance",
        `PMI tolerance is invalid: ${checked.error.message}`,
        `${path}.tolerance`,
        { cause: checked.error.code, detail: checked.error.detail ?? null },
      );
    }
    tolerance = checked.value.tolerance;
  }

  return succeed({
    annotationId: input.annotationId,
    annotationVersion: input.annotationVersion,
    scope: scope.value,
    sourceOutputRef: outputRef.value,
    pmiType: input.pmiType as PmiType,
    topologyRefs: topologyRefs.value,
    ...(tolerance !== undefined ? { tolerance } : {}),
    validity: input.validity as PmiValidity,
  });
}

export interface PmiAnchorOutcome {
  ref: PmiTopologyRef;
  resolution: RefResolution;
}

/**
 * Evaluate one resolution per required PMI anchor. All anchors must resolve to
 * exactly one matching target; stale/missing/unsupported are unresolved and
 * multiple candidates are ambiguous. No candidate is selected or retargeted.
 */
export function evaluatePmiAnchors(
  refs: readonly PmiTopologyRef[],
  resolutions: readonly RefResolution[],
): MetadataResult<{ status: "resolved"; anchors: readonly PmiAnchorOutcome[] }> {
  if (refs.length === 0) {
    return fail("pmi/topology-required", "PMI has no required topology anchors");
  }
  if (resolutions.length !== refs.length) {
    return fail(
      "pmi/anchor-unresolved",
      "Every required PMI anchor needs exactly one resolution record",
      "resolutions",
      { required: refs.length, received: resolutions.length },
    );
  }

  const anchors: PmiAnchorOutcome[] = [];
  for (const [index, ref] of refs.entries()) {
    const resolution = resolutions[index];
    if (resolution.status === "resolved") {
      const expectedId = topologyRefId(ref);
      if (resolution.target.kind !== ref.kind || resolution.target.stableId !== expectedId) {
        return fail(
          "pmi/anchor-unresolved",
          "Resolution target does not match the required PMI reference",
          `resolutions[${index}]`,
          {
            index,
            expectedKind: ref.kind,
            actualKind: resolution.target.kind,
          },
        );
      }
      anchors.push({ ref, resolution });
      continue;
    }
    if (resolution.status === "ambiguous") {
      return fail(
        "pmi/anchor-ambiguous",
        "A PMI anchor resolved to multiple candidates; authoring must reselect",
        `resolutions[${index}]`,
        { index, reason: resolution.reason, candidateCount: resolution.candidateIds.length },
      );
    }
    return fail(
      "pmi/anchor-unresolved",
      resolution.status === "stale"
        ? `PMI anchor is stale (${resolution.reason})`
        : `PMI anchor is unsupported (${resolution.reason})`,
      `resolutions[${index}]`,
      { index, status: resolution.status, reason: resolution.reason },
    );
  }

  return succeed({ status: "resolved", anchors });
}

// =============================================================================
// Drawing definition: exact pins + view/annotation types
// =============================================================================

export const DRAWING_SCHEMA_VERSION = "1.0.0";

export type DrawingViewType =
  | "base"
  | "projected"
  | "section"
  | "detail"
  | "auxiliary"
  | "brokenOut";

export const DRAWING_VIEW_TYPES: readonly DrawingViewType[] = Object.freeze([
  "base",
  "projected",
  "section",
  "detail",
  "auxiliary",
  "brokenOut",
]);

export type DrawingAnnotationType =
  | "linearDimension"
  | "angularDimension"
  | "radialDimension"
  | "diameterDimension"
  | "note"
  | "gdtFrame"
  | "datum"
  | "centerMark";

export const DRAWING_ANNOTATION_TYPES: readonly DrawingAnnotationType[] = Object.freeze([
  "linearDimension",
  "angularDimension",
  "radialDimension",
  "diameterDimension",
  "note",
  "gdtFrame",
  "datum",
  "centerMark",
]);

const DRAWING_DIMENSION_ANNOTATION_TYPES = new Set<DrawingAnnotationType>([
  "linearDimension",
  "angularDimension",
  "radialDimension",
  "diameterDimension",
]);

export interface DrawingSourcePin {
  scope: UnpinnedRefScope;
  outputRef: OutputRef;
}

export interface DrawingView {
  viewId: string;
  name: string;
  viewType: DrawingViewType;
  source: DrawingSourcePin;
  scale?: { numerator: number; denominator: number };
}

export interface DrawingAnnotation {
  annotationId: string;
  annotationType: DrawingAnnotationType;
  viewId?: string;
  tolerance?: Tolerance;
  topologyRefs?: readonly PmiTopologyRef[];
  text?: string;
}

export interface DrawingDefinition {
  drawingId: string;
  scope: UnpinnedRefScope;
  name: string;
  schemaVersion: typeof DRAWING_SCHEMA_VERSION;
  views: readonly DrawingView[];
  annotations: readonly DrawingAnnotation[];
}

/**
 * Validate a drawing source pin. The scope must carry a pinned versionRef and
 * an exact outputRevision; there is no head/live fallback.
 */
export function validateDrawingSourcePin(
  input: unknown,
  path = "source",
): MetadataResult<DrawingSourcePin> {
  if (!isRecord(input)) {
    return fail("drawing/invalid-view", "Drawing source must be an object", path);
  }
  const forbidden = findForbiddenField(input, PART_OWNER_FORBIDDEN_FIELDS);
  if (forbidden !== undefined) {
    return fail(
      "drawing/unpinned-source",
      `Drawing source may not use storage/positional field "${forbidden}"`,
      `${path}.${forbidden}`,
    );
  }
  const unknown = unknownKeyFailure(input, ["scope", "outputRef"], path, "drawing/invalid-view");
  if (unknown !== undefined) return unknown;

  const outputRef = validateOutputRef(input.outputRef, `${path}.outputRef`);
  if (outputRef.ok === false) {
    return fail(
      "drawing/unpinned-source",
      "Drawing view must pin an exact OutputRef.outputRevision",
      `${path}.outputRef`,
      { cause: outputRef.error.code },
    );
  }
  const scope = validatePartScope(
    input.scope,
    outputRef.value.featureInstanceId,
    `${path}.scope`,
    "drawing/unpinned-source",
  );
  if (scope.ok === false) return scope;
  if (scope.value.workspaceRef === undefined) {
    return fail(
      "drawing/unpinned-source",
      "Drawing source scope must pin the source workspace",
      `${path}.scope.workspaceRef`,
    );
  }
  if (!scopeIsPinned(scope.value)) {
    return fail(
      "drawing/unpinned-source",
      "Drawing source scope must pin an exact versionRef (head/latest is not a source)",
      `${path}.scope.versionRef`,
    );
  }
  if (scope.value.configContext === undefined) {
    return fail(
      "drawing/unpinned-source",
      "Drawing source scope must pin an explicit ConfigContext",
      `${path}.scope.configContext`,
    );
  }
  return succeed({ scope: scope.value, outputRef: outputRef.value });
}

function validateDrawingView(
  input: unknown,
  path: string,
): MetadataResult<DrawingView> {
  if (!isRecord(input)) {
    return fail("drawing/invalid-view", "Drawing view must be an object", path);
  }
  const unknown = unknownKeyFailure(
    input,
    ["viewId", "name", "viewType", "source", "scale"],
    path,
    "drawing/invalid-view",
  );
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.viewId)) {
    return fail("drawing/invalid-view", "viewId is required", `${path}.viewId`);
  }
  if (!isNonEmptyString(input.name)) {
    return fail("drawing/invalid-view", "view name is required", `${path}.name`);
  }
  if (
    typeof input.viewType !== "string" ||
    !(DRAWING_VIEW_TYPES as readonly string[]).includes(input.viewType)
  ) {
    return fail(
      "drawing/invalid-view",
      `Unsupported viewType ${JSON.stringify(input.viewType)}`,
      `${path}.viewType`,
      { allowed: DRAWING_VIEW_TYPES },
    );
  }
  const source = validateDrawingSourcePin(input.source, `${path}.source`);
  if (source.ok === false) return source;

  let scale: { numerator: number; denominator: number } | undefined;
  if (input.scale !== undefined) {
    if (!isRecord(input.scale)) {
      return fail("drawing/invalid-view", "View scale must be an object", `${path}.scale`);
    }
    const unknownScale = unknownKeyFailure(
      input.scale,
      ["numerator", "denominator"],
      `${path}.scale`,
      "drawing/invalid-view",
    );
    if (unknownScale !== undefined) return unknownScale;
    if (!isPositiveInteger(input.scale.numerator) || !isPositiveInteger(input.scale.denominator)) {
      return fail(
        "drawing/invalid-view",
        "View scale numerator/denominator must be positive integers",
        `${path}.scale`,
      );
    }
    scale = {
      numerator: input.scale.numerator,
      denominator: input.scale.denominator,
    };
  }

  return succeed({
    viewId: input.viewId,
    name: input.name,
    viewType: input.viewType as DrawingViewType,
    source: source.value,
    ...(scale !== undefined ? { scale } : {}),
  });
}

function validateDrawingAnnotation(
  input: unknown,
  path: string,
): MetadataResult<DrawingAnnotation> {
  if (!isRecord(input)) {
    return fail("drawing/invalid-annotation", "Drawing annotation must be an object", path);
  }
  const unknown = unknownKeyFailure(
    input,
    ["annotationId", "annotationType", "viewId", "tolerance", "topologyRefs", "text"],
    path,
    "drawing/invalid-annotation",
  );
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.annotationId)) {
    return fail("drawing/invalid-annotation", "annotationId is required", `${path}.annotationId`);
  }
  if (
    typeof input.annotationType !== "string" ||
    !(DRAWING_ANNOTATION_TYPES as readonly string[]).includes(input.annotationType)
  ) {
    return fail(
      "drawing/invalid-annotation",
      `Unsupported annotationType ${JSON.stringify(input.annotationType)}`,
      `${path}.annotationType`,
      { allowed: DRAWING_ANNOTATION_TYPES },
    );
  }
  const annotationType = input.annotationType as DrawingAnnotationType;
  if (input.viewId !== undefined && !isNonEmptyString(input.viewId)) {
    return fail("drawing/invalid-annotation", "viewId must be a non-empty string", `${path}.viewId`);
  }
  if (input.text !== undefined && typeof input.text !== "string") {
    return fail("drawing/invalid-annotation", "text must be a string", `${path}.text`);
  }

  let topologyRefs: readonly PmiTopologyRef[] | undefined;
  if (input.topologyRefs !== undefined) {
    const checked = validatePmiTopologyRefs(input.topologyRefs, `${path}.topologyRefs`);
    if (checked.ok === false) {
      return fail(
        "drawing/invalid-annotation",
        checked.error.message,
        `${path}.topologyRefs`,
        { cause: checked.error.code },
      );
    }
    topologyRefs = checked.value;
  }

  let tolerance: Tolerance | undefined;
  if (input.tolerance !== undefined) {
    if (!DRAWING_DIMENSION_ANNOTATION_TYPES.has(annotationType)) {
      return fail(
        "drawing/invalid-annotation",
        "Only dimension annotations may carry the shared Tolerance DTO",
        `${path}.tolerance`,
        { annotationType },
      );
    }
    const checked = validateToleranceApplicability(input.tolerance, "drawing-dimension");
    if (checked.ok === false) {
      return fail(
        "drawing/invalid-annotation",
        `Drawing tolerance is invalid: ${checked.error.message}`,
        `${path}.tolerance`,
        { cause: checked.error.code },
      );
    }
    tolerance = checked.value.tolerance;
  }

  return succeed({
    annotationId: input.annotationId,
    annotationType,
    ...(input.viewId !== undefined ? { viewId: input.viewId as string } : {}),
    ...(tolerance !== undefined ? { tolerance } : {}),
    ...(topologyRefs !== undefined ? { topologyRefs } : {}),
    ...(input.text !== undefined ? { text: input.text as string } : {}),
  });
}

/**
 * Validate a Drawing typed-tab definition. Every view pins an exact workspace
 * version and output revision; annotations reference existing views and use the
 * shared Tolerance DTO. Automatic view generation/HLR is out of scope.
 */
export function validateDrawingDefinition(
  input: unknown,
  path = "drawing",
): MetadataResult<DrawingDefinition> {
  if (!isRecord(input)) {
    return fail("drawing/invalid-definition", "Drawing definition must be an object", path);
  }
  const unknown = unknownKeyFailure(
    input,
    ["drawingId", "scope", "name", "schemaVersion", "views", "annotations"],
    path,
    "drawing/invalid-definition",
  );
  if (unknown !== undefined) return unknown;
  if (!isOpaqueId(input.drawingId)) {
    return fail("drawing/invalid-definition", "drawingId must be an opaque ID", `${path}.drawingId`);
  }
  if (input.schemaVersion !== DRAWING_SCHEMA_VERSION) {
    return fail(
      "drawing/invalid-definition",
      `Unsupported drawing schemaVersion ${JSON.stringify(input.schemaVersion)}`,
      `${path}.schemaVersion`,
      { supported: DRAWING_SCHEMA_VERSION },
    );
  }
  if (!isNonEmptyString(input.name)) {
    return fail("drawing/invalid-definition", "Drawing name is required", `${path}.name`);
  }
  const scope = validatePartScope(
    input.scope,
    input.drawingId,
    `${path}.scope`,
    "drawing/invalid-definition",
  );
  if (scope.ok === false) return scope;
  if (!Array.isArray(input.views)) {
    return fail("drawing/invalid-definition", "views must be an array", `${path}.views`);
  }
  if (!Array.isArray(input.annotations)) {
    return fail("drawing/invalid-definition", "annotations must be an array", `${path}.annotations`);
  }

  const views: DrawingView[] = [];
  const viewIds = new Set<string>();
  for (const [index, raw] of input.views.entries()) {
    const view = validateDrawingView(raw, `${path}.views[${index}]`);
    if (view.ok === false) return view;
    if (viewIds.has(view.value.viewId)) {
      return fail(
        "drawing/invalid-view",
        `Duplicate viewId "${view.value.viewId}"`,
        `${path}.views[${index}].viewId`,
      );
    }
    viewIds.add(view.value.viewId);
    views.push(view.value);
  }

  const annotations: DrawingAnnotation[] = [];
  const annotationIds = new Set<string>();
  for (const [index, raw] of input.annotations.entries()) {
    const annotation = validateDrawingAnnotation(raw, `${path}.annotations[${index}]`);
    if (annotation.ok === false) return annotation;
    if (annotationIds.has(annotation.value.annotationId)) {
      return fail(
        "drawing/invalid-annotation",
        `Duplicate annotationId "${annotation.value.annotationId}"`,
        `${path}.annotations[${index}].annotationId`,
      );
    }
    if (annotation.value.viewId !== undefined && !viewIds.has(annotation.value.viewId)) {
      return fail(
        "drawing/invalid-annotation",
        `Annotation references unknown view "${annotation.value.viewId}"`,
        `${path}.annotations[${index}].viewId`,
      );
    }
    annotationIds.add(annotation.value.annotationId);
    annotations.push(annotation.value);
  }

  return succeed({
    drawingId: input.drawingId,
    scope: scope.value,
    name: input.name,
    schemaVersion: DRAWING_SCHEMA_VERSION,
    views,
    annotations,
  });
}

// =============================================================================
// Artifact display metadata + topology flags vs silhouette artifacts
// =============================================================================

export type TopologyFlagKind = "sharp" | "tangent";

export const TOPOLOGY_FLAG_KINDS: readonly TopologyFlagKind[] = Object.freeze([
  "sharp",
  "tangent",
]);

export interface TopologyEdgeLineage {
  sourceOutputRef: OutputRef;
  edgeRef: UnpinnedEdgeRef;
  createdByOpId?: string;
}

/**
 * Persistent, multi-label topology classification. One edge may be both sharp
 * and tangent (for example an analytic face intersection).
 */
export interface TopologyFlagRecord {
  lineage: TopologyEdgeLineage;
  flags: readonly TopologyFlagKind[];
}

export interface ArtifactTessellation {
  /** Render tessellation parameters actually used; never solver/kernel input. */
  chordTolerance: Quantity;
  angleTolerance: Quantity;
}

export interface ArtifactDisplayMetadata {
  artifactId: string;
  sourceOutputRef: OutputRef;
  tessellation: ArtifactTessellation;
  tessellatorVersion: string;
  /** Display artifacts never enter gold paths. */
  displayOnly: true;
  topologyFlags?: readonly TopologyFlagRecord[];
}

export const VEC3_LENGTH = 3;
export const PROJECTION_MATRIX_LENGTH = 16;

export type Vec3 = readonly [number, number, number];

export interface ProjectionCamera {
  eye: Vec3;
  target: Vec3;
  up: Vec3;
  projection: "perspective" | "orthographic";
}

/** Everything needed to reproduce a view-dependent silhouette artifact. */
export interface ProjectionContext {
  viewDirection: Vec3;
  camera?: ProjectionCamera;
  /** Column-major 4x4 projection matrix when the producer has one. */
  projectionMatrix?: readonly number[];
  parameterDigest?: string;
}

export interface SilhouetteArtifact {
  artifactId: string;
  kind: "silhouette";
  sourceOutputRef: OutputRef;
  projectionContext: ProjectionContext;
  tessellatorVersion: string;
  displayOnly: true;
  /** Derived display segments only; never persistent topology identity. */
  segments?: readonly number[];
}

const ARTIFACT_TESSELLATION_KEYS = ["chordTolerance", "angleTolerance"] as const;
const TOPOLOGY_FLAG_RECORD_KEYS = ["lineage", "flags"] as const;
const TOPOLOGY_LINEAGE_KEYS = ["sourceOutputRef", "edgeRef", "createdByOpId"] as const;
const PROJECTION_CAMERA_KEYS = ["eye", "target", "up", "projection"] as const;
const PROJECTION_CONTEXT_KEYS = [
  "viewDirection",
  "camera",
  "projectionMatrix",
  "parameterDigest",
] as const;
const ARTIFACT_DISPLAY_KEYS = [
  "artifactId",
  "sourceOutputRef",
  "tessellation",
  "tessellatorVersion",
  "displayOnly",
  "topologyFlags",
] as const;
const SILHOUETTE_KEYS = [
  "artifactId",
  "kind",
  "sourceOutputRef",
  "projectionContext",
  "tessellatorVersion",
  "displayOnly",
  "segments",
] as const;

function validateRenderQuantity(
  input: unknown,
  expectedDimension: typeof LENGTH_DIMENSION | typeof ANGLE_DIMENSION,
  field: string,
  path: string,
): MetadataResult<Quantity> {
  const checked = validateQuantity(input);
  if (checked.ok === false) {
    return fail(
      "artifact/invalid-tessellation",
      `${field} must be a Quantity: ${checked.error.message}`,
      path,
      { field },
    );
  }
  if (!dimensionEquals(checked.value.dimension, expectedDimension)) {
    return fail(
      "artifact/invalid-tessellation",
      `${field} has the wrong dimension`,
      path,
      { field },
    );
  }
  if (!(checked.value.value > 0)) {
    return fail(
      "artifact/invalid-tessellation",
      `${field} must be a positive render tolerance`,
      path,
      { field },
    );
  }
  return succeed(checked.value);
}

function validateArtifactTessellation(
  input: unknown,
  path: string,
): MetadataResult<ArtifactTessellation> {
  if (!isRecord(input)) {
    return fail(
      "artifact/invalid-tessellation",
      "Tessellation metadata must be an object",
      path,
    );
  }
  const unknown = unknownKeyFailure(
    input,
    ARTIFACT_TESSELLATION_KEYS,
    path,
    "artifact/invalid-tessellation",
  );
  if (unknown !== undefined) return unknown;
  const chord = validateRenderQuantity(input.chordTolerance, LENGTH_DIMENSION, "chordTolerance", `${path}.chordTolerance`);
  if (chord.ok === false) return chord;
  const angle = validateRenderQuantity(input.angleTolerance, ANGLE_DIMENSION, "angleTolerance", `${path}.angleTolerance`);
  if (angle.ok === false) return angle;
  return succeed({
    chordTolerance: chord.value,
    angleTolerance: angle.value,
  });
}

function validateTopologyFlagRecord(
  input: unknown,
  artifactSource: OutputRef,
  path: string,
): MetadataResult<TopologyFlagRecord> {
  if (!isRecord(input)) {
    return fail("artifact/invalid-topology-flag", "Topology flag record must be an object", path);
  }
  const unknown = unknownKeyFailure(
    input,
    TOPOLOGY_FLAG_RECORD_KEYS,
    path,
    "artifact/invalid-topology-flag",
  );
  if (unknown !== undefined) return unknown;
  if (!isRecord(input.lineage)) {
    return fail("artifact/invalid-topology-flag", "Topology flag lineage is required", `${path}.lineage`);
  }
  const unknownLineage = unknownKeyFailure(
    input.lineage,
    TOPOLOGY_LINEAGE_KEYS,
    `${path}.lineage`,
    "artifact/invalid-topology-flag",
  );
  if (unknownLineage !== undefined) return unknownLineage;
  const sourceOutputRef = validateOutputRef(
    input.lineage.sourceOutputRef,
    `${path}.lineage.sourceOutputRef`,
  );
  if (sourceOutputRef.ok === false) {
    return fail(
      "artifact/invalid-topology-flag",
      "Topology flags require an exact source output revision lineage",
      `${path}.lineage.sourceOutputRef`,
      { cause: sourceOutputRef.error.code },
    );
  }
  if (stableDigest(sourceOutputRef.value) !== stableDigest(artifactSource)) {
    return fail(
      "artifact/invalid-topology-flag",
      "Topology flag lineage does not match the artifact source output revision",
      `${path}.lineage.sourceOutputRef`,
    );
  }
  if (!isUnpinnedPersistentRef(input.lineage.edgeRef) || input.lineage.edgeRef.kind !== "edge") {
    return fail(
      "artifact/invalid-topology-flag",
      "Topology flags require an ID-only EdgeRef",
      `${path}.lineage.edgeRef`,
    );
  }
  if (
    input.lineage.createdByOpId !== undefined &&
    !isNonEmptyString(input.lineage.createdByOpId)
  ) {
    return fail(
      "artifact/invalid-topology-flag",
      "createdByOpId must be a non-empty string when present",
      `${path}.lineage.createdByOpId`,
    );
  }

  if (!Array.isArray(input.flags) || input.flags.length === 0) {
    return fail(
      "artifact/invalid-topology-flag",
      "A topology flag record requires at least one of sharp/tangent",
      `${path}.flags`,
    );
  }
  const seen = new Set<string>();
  for (const [index, flag] of input.flags.entries()) {
    if (typeof flag !== "string" || !(TOPOLOGY_FLAG_KINDS as readonly string[]).includes(flag)) {
      return fail(
        "artifact/invalid-topology-flag",
        `Unsupported topology flag ${JSON.stringify(flag)}`,
        `${path}.flags[${index}]`,
        { allowed: TOPOLOGY_FLAG_KINDS },
      );
    }
    if (seen.has(flag)) {
      return fail(
        "artifact/invalid-topology-flag",
        `Duplicate topology flag "${flag}"`,
        `${path}.flags[${index}]`,
      );
    }
    seen.add(flag);
  }
  const flags = [...input.flags].sort() as TopologyFlagKind[];

  return succeed({
    lineage: {
      sourceOutputRef: sourceOutputRef.value,
      edgeRef: input.lineage.edgeRef,
      ...(input.lineage.createdByOpId !== undefined
        ? { createdByOpId: input.lineage.createdByOpId as string }
        : {}),
    },
    flags,
  });
}

/**
 * Validate `ArtifactDisplayMetadata`. Tessellation values are the actual render
 * values; display-only artifacts are explicitly excluded from gold paths.
 * Topology flags are persistent multi-label classifications with output/edge
 * lineage, not view-derived edges.
 */
export function validateArtifactDisplayMetadata(
  input: unknown,
  path = "artifact",
): MetadataResult<ArtifactDisplayMetadata> {
  if (!isRecord(input)) {
    return fail(
      "artifact/invalid-display-metadata",
      "Artifact display metadata must be an object",
      path,
    );
  }
  const unknown = unknownKeyFailure(input, ARTIFACT_DISPLAY_KEYS, path, "artifact/invalid-display-metadata");
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.artifactId)) {
    return fail(
      "artifact/invalid-display-metadata",
      "artifactId is required",
      `${path}.artifactId`,
    );
  }
  if (input.displayOnly !== true) {
    return fail(
      "artifact/invalid-display-metadata",
      "Artifact display metadata must declare displayOnly: true",
      `${path}.displayOnly`,
    );
  }
  const sourceOutputRef = validateOutputRef(input.sourceOutputRef, `${path}.sourceOutputRef`);
  if (sourceOutputRef.ok === false) return sourceOutputRef;
  const tessellation = validateArtifactTessellation(input.tessellation, `${path}.tessellation`);
  if (tessellation.ok === false) return tessellation;
  if (!isNonEmptyString(input.tessellatorVersion)) {
    return fail(
      "artifact/invalid-display-metadata",
      "tessellatorVersion is required (record the actual producer)",
      `${path}.tessellatorVersion`,
    );
  }

  let topologyFlags: TopologyFlagRecord[] | undefined;
  if (input.topologyFlags !== undefined) {
    if (!Array.isArray(input.topologyFlags)) {
      return fail(
        "artifact/invalid-topology-flag",
        "topologyFlags must be an array",
        `${path}.topologyFlags`,
      );
    }
    topologyFlags = [];
    const seenEdges = new Set<string>();
    for (const [index, raw] of input.topologyFlags.entries()) {
      const record = validateTopologyFlagRecord(
        raw,
        sourceOutputRef.value,
        `${path}.topologyFlags[${index}]`,
      );
      if (record.ok === false) return record;
      const edgeKey = stableDigest(record.value.lineage.edgeRef);
      if (seenEdges.has(edgeKey)) {
        return fail(
          "artifact/invalid-topology-flag",
          "Duplicate topology flag record for one edge",
          `${path}.topologyFlags[${index}]`,
        );
      }
      seenEdges.add(edgeKey);
      topologyFlags.push(record.value);
    }
  }

  return succeed({
    artifactId: input.artifactId,
    sourceOutputRef: sourceOutputRef.value,
    tessellation: tessellation.value,
    tessellatorVersion: input.tessellatorVersion,
    displayOnly: true,
    ...(topologyFlags !== undefined ? { topologyFlags } : {}),
  });
}

function validateVec3(input: unknown, path: string, allowZero: boolean): MetadataResult<Vec3> {
  if (
    !Array.isArray(input) ||
    input.length !== VEC3_LENGTH ||
    input.some((entry) => typeof entry !== "number" || !Number.isFinite(entry))
  ) {
    return fail(
      "artifact/projection-context-required",
      "Expected a finite [x, y, z] vector",
      path,
    );
  }
  if (!allowZero && input.every((entry) => entry === 0)) {
    return fail(
      "artifact/projection-context-required",
      "Direction vector must be non-zero",
      path,
    );
  }
  return succeed([input[0], input[1], input[2]] as Vec3);
}

function validateProjectionContext(
  input: unknown,
  path: string,
): MetadataResult<ProjectionContext> {
  if (!isRecord(input)) {
    return fail(
      "artifact/projection-context-required",
      "Silhouette artifacts require a projection context",
      path,
    );
  }
  const unknown = unknownKeyFailure(
    input,
    PROJECTION_CONTEXT_KEYS,
    path,
    "artifact/projection-context-required",
  );
  if (unknown !== undefined) return unknown;
  const viewDirection = validateVec3(input.viewDirection, `${path}.viewDirection`, false);
  if (viewDirection.ok === false) return viewDirection;

  let camera: ProjectionCamera | undefined;
  if (input.camera !== undefined) {
    if (!isRecord(input.camera)) {
      return fail(
        "artifact/projection-context-required",
        "camera must be an object",
        `${path}.camera`,
      );
    }
    const unknownCamera = unknownKeyFailure(
      input.camera,
      PROJECTION_CAMERA_KEYS,
      `${path}.camera`,
      "artifact/projection-context-required",
    );
    if (unknownCamera !== undefined) return unknownCamera;
    const eye = validateVec3(input.camera.eye, `${path}.camera.eye`, true);
    if (eye.ok === false) return eye;
    const target = validateVec3(input.camera.target, `${path}.camera.target`, true);
    if (target.ok === false) return target;
    const up = validateVec3(input.camera.up, `${path}.camera.up`, false);
    if (up.ok === false) return up;
    if (
      input.camera.projection !== "perspective" &&
      input.camera.projection !== "orthographic"
    ) {
      return fail(
        "artifact/projection-context-required",
        'camera.projection must be "perspective" or "orthographic"',
        `${path}.camera.projection`,
      );
    }
    if (
      eye.value[0] === target.value[0] &&
      eye.value[1] === target.value[1] &&
      eye.value[2] === target.value[2]
    ) {
      return fail(
        "artifact/projection-context-required",
        "camera.eye and camera.target must differ",
        `${path}.camera`,
      );
    }
    camera = {
      eye: eye.value,
      target: target.value,
      up: up.value,
      projection: input.camera.projection,
    };
  }

  let projectionMatrix: readonly number[] | undefined;
  if (input.projectionMatrix !== undefined) {
    if (
      !Array.isArray(input.projectionMatrix) ||
      input.projectionMatrix.length !== PROJECTION_MATRIX_LENGTH ||
      input.projectionMatrix.some(
        (entry) => typeof entry !== "number" || !Number.isFinite(entry),
      )
    ) {
      return fail(
        "artifact/projection-context-required",
        `projectionMatrix must contain ${PROJECTION_MATRIX_LENGTH} finite numbers`,
        `${path}.projectionMatrix`,
      );
    }
    projectionMatrix = [...input.projectionMatrix];
  }

  if (input.parameterDigest !== undefined && !isNonEmptyString(input.parameterDigest)) {
    return fail(
      "artifact/projection-context-required",
      "parameterDigest must be a non-empty string when present",
      `${path}.parameterDigest`,
    );
  }

  return succeed({
    viewDirection: viewDirection.value,
    ...(camera !== undefined ? { camera } : {}),
    ...(projectionMatrix !== undefined ? { projectionMatrix } : {}),
    ...(input.parameterDigest !== undefined
      ? { parameterDigest: input.parameterDigest as string }
      : {}),
  });
}

/**
 * Validate a view-dependent silhouette artifact. `topologyFlags` is an unknown
 * field here by design: silhouette edges are not persistent topology.
 */
export function validateSilhouetteArtifact(
  input: unknown,
  path = "silhouette",
): MetadataResult<SilhouetteArtifact> {
  if (!isRecord(input)) {
    return fail("artifact/invalid-silhouette", "Silhouette artifact must be an object", path);
  }
  const unknown = unknownKeyFailure(input, SILHOUETTE_KEYS, path, "artifact/invalid-silhouette");
  if (unknown !== undefined) return unknown;
  if (!isNonEmptyString(input.artifactId)) {
    return fail("artifact/invalid-silhouette", "artifactId is required", `${path}.artifactId`);
  }
  if (input.kind !== "silhouette") {
    return fail(
      "artifact/invalid-silhouette",
      'Silhouette artifact kind must be "silhouette"',
      `${path}.kind`,
    );
  }
  if (input.displayOnly !== true) {
    return fail(
      "artifact/invalid-silhouette",
      "Silhouette artifacts are display-only",
      `${path}.displayOnly`,
    );
  }
  const sourceOutputRef = validateOutputRef(input.sourceOutputRef, `${path}.sourceOutputRef`);
  if (sourceOutputRef.ok === false) return sourceOutputRef;
  const projectionContext = validateProjectionContext(input.projectionContext, `${path}.projectionContext`);
  if (projectionContext.ok === false) return projectionContext;
  if (!isNonEmptyString(input.tessellatorVersion)) {
    return fail(
      "artifact/invalid-silhouette",
      "tessellatorVersion is required",
      `${path}.tessellatorVersion`,
    );
  }
  let segments: readonly number[] | undefined;
  if (input.segments !== undefined) {
    if (
      !Array.isArray(input.segments) ||
      input.segments.some((entry) => typeof entry !== "number" || !Number.isFinite(entry))
    ) {
      return fail(
        "artifact/invalid-silhouette",
        "segments must be a finite number array",
        `${path}.segments`,
      );
    }
    segments = [...input.segments];
  }
  return succeed({
    artifactId: input.artifactId,
    kind: "silhouette",
    sourceOutputRef: sourceOutputRef.value,
    projectionContext: projectionContext.value,
    tessellatorVersion: input.tessellatorVersion,
    displayOnly: true,
    ...(segments !== undefined ? { segments } : {}),
  });
}

export interface SilhouetteCacheKeyInput {
  sourceOutputRef: OutputRef;
  projectionContext: ProjectionContext;
  tessellatorVersion: string;
  generationParameters?: string;
}

/**
 * Deterministic silhouette cache key. It includes the source output revision,
 * projection context, tessellator version and generation parameters. Topology
 * flags are deliberately absent: they are persistent model classification, not
 * view-dependent artifacts.
 */
export function silhouetteCacheKey(
  input: SilhouetteCacheKeyInput,
): MetadataResult<string> {
  if (!isRecord(input)) {
    return fail("artifact/invalid-silhouette", "Silhouette cache input must be an object");
  }
  const unknown = unknownKeyFailure(
    input,
    ["sourceOutputRef", "projectionContext", "tessellatorVersion", "generationParameters"],
    "silhouetteCache",
    "artifact/invalid-silhouette",
  );
  if (unknown !== undefined) return unknown;
  const sourceOutputRef = validateOutputRef(input.sourceOutputRef, "sourceOutputRef");
  if (sourceOutputRef.ok === false) return sourceOutputRef;
  const projectionContext = validateProjectionContext(
    input.projectionContext,
    "projectionContext",
  );
  if (projectionContext.ok === false) return projectionContext;
  if (!isNonEmptyString(input.tessellatorVersion)) {
    return fail(
      "artifact/invalid-silhouette",
      "tessellatorVersion is required",
      "tessellatorVersion",
    );
  }
  if (
    input.generationParameters !== undefined &&
    !isNonEmptyString(input.generationParameters)
  ) {
    return fail(
      "artifact/invalid-silhouette",
      "generationParameters must be a non-empty string when present",
      "generationParameters",
    );
  }
  return succeed(
    `silhouette:${stableDigest({
      kind: "silhouette",
      sourceOutputRef: sourceOutputRef.value,
      projectionContext: projectionContext.value,
      tessellatorVersion: input.tessellatorVersion,
      ...(input.generationParameters !== undefined
        ? { generationParameters: input.generationParameters }
        : {}),
    })}`,
  );
}

// =============================================================================
// Gold-path separation (no render tolerance in measure/mass/export/BOM)
// =============================================================================

export type GoldPathConsumer = "measure" | "mass" | "export" | "bom";

export const GOLD_PATH_CONSUMERS: readonly GoldPathConsumer[] = Object.freeze([
  "measure",
  "mass",
  "export",
  "bom",
]);

/** Fields that identify display/render artifacts and are forbidden in gold paths. */
export const RENDER_ONLY_FIELDS: readonly string[] = Object.freeze([
  "tessellation",
  "chordTolerance",
  "angleTolerance",
  "tessellatorVersion",
  "displayOnly",
  "projectionContext",
  "silhouette",
  "renderTolerance",
  "mesh",
  "faceted",
]);

const RENDER_ONLY_LOOKUP = new Set(RENDER_ONLY_FIELDS.map((field) => field.toLowerCase()));

function findRenderOnlyField(
  value: unknown,
  path: string,
  depth = 0,
): { field: string; path: string } | undefined {
  if (depth > 16 || value === null || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      const found = findRenderOnlyField(entry, `${path}[${index}]`, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (RENDER_ONLY_LOOKUP.has(key.toLowerCase())) {
      return { field: key, path: `${path}.${key}` };
    }
    const found = findRenderOnlyField(record[key], `${path}.${key}`, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

export type ExactGeometrySourceKind =
  | "exact-geometry"
  | "derived-exact-geometry";

export interface ExactGeometrySource {
  kind: ExactGeometrySourceKind;
  sourceOutputRef: OutputRef;
  sourceScope: UnpinnedRefScope;
  geometryRevision: number;
  renderArtifactUsed: false;
}

export interface GoldPathRequest {
  consumer: GoldPathConsumer;
  source: ExactGeometrySource;
}

const EXACT_SOURCE_KEYS = [
  "kind",
  "sourceOutputRef",
  "sourceScope",
  "geometryRevision",
] as const;

/**
 * Validate a gold-path request. Display artifacts (tessellation, render
 * tolerances, silhouette/projection context) are rejected structurally, so a
 * render refinement can never change measure/mass/export/BOM results.
 */
export function validateGoldPathSource(
  consumer: string,
  input: unknown,
  path = "source",
): MetadataResult<ExactGeometrySource> {
  if (!(GOLD_PATH_CONSUMERS as readonly string[]).includes(consumer)) {
    return fail(
      "gold/unknown-consumer",
      `Unsupported gold-path consumer ${JSON.stringify(consumer)}`,
      "consumer",
      { allowed: GOLD_PATH_CONSUMERS },
    );
  }
  if (!isRecord(input)) {
    return fail("gold/invalid-source", "Gold-path source must be an object", path);
  }
  const renderField = findRenderOnlyField(input, path);
  if (renderField !== undefined) {
    return fail(
      "gold/render-tolerance-forbidden",
      `Render/display field "${renderField.field}" cannot feed ${consumer}; use exact geometry or a dedicated export evaluation`,
      renderField.path,
      { field: renderField.field, consumer },
    );
  }
  const unknown = unknownKeyFailure(input, EXACT_SOURCE_KEYS, path, "gold/invalid-source");
  if (unknown !== undefined) return unknown;
  if (input.kind !== "exact-geometry" && input.kind !== "derived-exact-geometry") {
    return fail(
      "gold/invalid-source",
      'Gold-path source kind must be "exact-geometry" or "derived-exact-geometry"',
      `${path}.kind`,
      { consumer },
    );
  }
  const sourceOutputRef = validateOutputRef(input.sourceOutputRef, `${path}.sourceOutputRef`);
  if (sourceOutputRef.ok === false) return sourceOutputRef;
  const sourceScope = validatePartScope(
    input.sourceScope,
    sourceOutputRef.value.featureInstanceId,
    `${path}.sourceScope`,
    "gold/invalid-source",
  );
  if (sourceScope.ok === false) return sourceScope;
  // The geometry revision is the source OutputRef revision, so it uses the
  // same canonical domain instead of a second non-negative integer rule.
  if (!isOutputRevision(input.geometryRevision)) {
    return fail(
      "gold/invalid-source",
      "geometryRevision must be the exact source output revision (1..OUTPUT_REVISION_MAX)",
      `${path}.geometryRevision`,
    );
  }
  if (input.geometryRevision !== sourceOutputRef.value.outputRevision) {
    return fail(
      "gold/invalid-source",
      "geometryRevision must match sourceOutputRef.outputRevision",
      `${path}.geometryRevision`,
      {
        geometryRevision: input.geometryRevision,
        outputRevision: sourceOutputRef.value.outputRevision,
      },
    );
  }
  return succeed({
    kind: input.kind,
    sourceOutputRef: sourceOutputRef.value,
    sourceScope: sourceScope.value,
    geometryRevision: input.geometryRevision,
    renderArtifactUsed: false,
  });
}

/**
 * Deterministic gold-path source key derived only from exact source identity.
 * Render tolerances never appear because `validateGoldPathSource` rejects them.
 */
export function goldPathSourceKey(
  consumer: string,
  input: unknown,
): MetadataResult<string> {
  const source = validateGoldPathSource(consumer, input);
  if (source.ok === false) return source;
  return succeed(
    `gold:${stableDigest({
      consumer,
      kind: source.value.kind,
      sourceOutputRef: source.value.sourceOutputRef,
      sourceScope: source.value.sourceScope,
      geometryRevision: source.value.geometryRevision,
    })}`,
  );
}

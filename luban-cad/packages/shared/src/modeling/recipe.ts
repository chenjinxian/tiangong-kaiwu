/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Recipe / Custom Feature contract (ADR-MAP-07 §2.5, MAP-D16 / MAP-I25; B-06h,
 * additive).
 *
 * # Scope and non-claims
 *
 * This module declares a serializable, declarative recipe contract plus pure
 * validation and compilation helpers. It is **not** a runtime, an RPC surface,
 * a backend service, a UI, an evaluator or a kernel bridge. Nothing here
 * executes a plan, allocates identity, touches iModel/BIS/briefcase, performs
 * I/O, imports native code or calls a solver/kernel. A compiled `OpPlan` is a
 * plain data contract; the eventual single ordered-history evaluator is the
 * only component that may execute it (ADR-MAP-01/07/08, P0-05 unchanged).
 *
 * # Structural sandbox
 *
 * A recipe is data only:
 * - Values are plain JSON. Functions, symbols, bigints, accessors, class
 *   instances, symbol keys and prototype-poisoning keys fail closed with
 *   `recipe/sandbox-escape`.
 * - There is no `eval`, dynamic import, script field, native handle, database,
 *   network, briefcase, kernel or RPC accessor in the data model, and this
 *   module exposes none. Isolation is structural, not a VM promise.
 * - `context` op inputs are runtime-injected. A recipe may never author them;
 *   supplying one fails closed.
 *
 * # Version pinning
 *
 * - Steps name `(opType, opVersion)` exactly; the registry is looked up by that
 *   exact key. There is no "latest" fallback.
 * - `registryPins` maps `opType@opVersion` to the canonical contract hash of the
 *   pinned `OpDefinition`. Compilation fails closed when the pin is missing or
 *   when a registry entry with the same version has changed. Adding new op
 *   versions never alters an existing compiled plan.
 * - Updating pins is a separate, explicit document action
 *   (`updateRecipePins`) that also bumps `recipeVersion`; nothing upgrades
 *   implicitly.
 * - Unknown higher `contractVersion` fails closed.
 *
 * # Trust / provenance
 *
 * - `provenance` follows ADR-MAP-07 `DefinitionProvenance` (origin, authorRef,
 *   optional signature, trustLevel, recipeHash). `authoredBy` records the
 *   recipe authoring origin (`user`, `agent`, `ai`, `external`) expected by
 *   MAP-D16 and is checked against `origin`.
 * - `verified` recipes must carry a signature; `revocation` is only valid with
 *   `trustLevel: "revoked"`. Compilation rejects untrusted and revoked
 *   recipes; AI/agent authorship is allowed exactly like human authorship but
 *   through the same sandbox/registry/HITL gates.
 * - `recipeHash` is a deterministic canonical hash over recipe content
 *   (excluding provenance/revocation, so trust changes do not rewrite the
 *   design hash). `parseRecipeDefinition` verifies the recorded hash equals the
 *   recomputed hash.
 *
 * # Determinism
 *
 * No clock, randomness, locale, network, Node-only API or dependency. Canonical
 * hashing uses sorted object keys, sorted `needs`, and steps sorted by
 * `stepId`; compilation orders steps topologically with a stable lexicographic
 * tie-break.
 */

import {
  type ActorRef,
  type BodyKind,
  type DefinitionOrigin,
  type DefinitionProvenance,
  type FeatureInputSpec,
  type FeatureOutputPort,
  type OpDefinition,
  type OpInputValueKind,
  opRegistryKey,
  parseActorRef,
  parseDefinitionProvenance,
  parseFeatureInputSpec,
  parseFeatureOutputPort,
  parseOpDefinition,
  parseSignatureRef,
  type SignatureRef,
  type TrustLevel,
  type VersionedStrictSchemaRef,
} from "./feature.js";
import {
  type MateContractResult,
  type MateCoordSystem,
  type RigidTransform,
  validateMateCoordSystem,
  validateRigidTransform,
  type Vec3,
} from "./mate.js";
import {
  type ParamValue as UnifiedParamValue,
  validateParamValue,
} from "./params.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  diagnostic,
  parseQueryPersistentRef,
  parseQuerySpec,
  type QueryDiagnostic,
  type QuerySpec,
} from "./query.js";

// =============================================================================
// Constants / error contract
// =============================================================================

/** Recipe contract generation understood by this module. */
export const RECIPE_CONTRACT_VERSION = 1 as const;

/** Compiled op-plan contract version (types only; no executor here). */
export const RECIPE_PLAN_VERSION = "recipe-op-plan/v1" as const;

/** Prefix used by deterministic recipe/op hashes. */
export const RECIPE_HASH_PREFIX = "sha256:" as const;

const RECIPE_PLAN_DIGEST_PREFIX = "recipe-plan-v1:" as const;

const RECIPE_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;

const OP_PIN_KEY_PATTERN = /^[^@\s]+@[1-9][0-9]*$/;

/**
 * Key names that would imply code execution, ambient runtime access, or
 * prototype manipulation. They are rejected anywhere in recipe data. Strings
 * are data and may legitimately contain these words; only keys are checked.
 */
export const FORBIDDEN_RECIPE_SANDBOX_KEYS: readonly string[] = Object.freeze([
  "__proto__",
  "prototype",
  "constructor",
  "eval",
  "function",
  "require",
  "module",
  "exports",
  "import",
  "process",
  "global",
  "globalthis",
  "window",
  "document",
  "navigator",
  "fetch",
  "xmlhttprequest",
  "websocket",
  "sendbeacon",
  "importscripts",
  "kernelhandle",
  "nativehandle",
  "briefcase",
  "sessiontoken",
]);

const FORBIDDEN_RECIPE_SANDBOX_KEY_LOOKUP = new Set(FORBIDDEN_RECIPE_SANDBOX_KEYS);

/** Locale-neutral recipe contract error codes. */
export type RecipeContractErrorCode =
  | "recipe/unknown-key"
  | "recipe/invalid-definition"
  | "recipe/high-version"
  | "recipe/hash-mismatch"
  | "recipe/invalid-value"
  | "recipe/invalid-ref"
  | "recipe/sandbox-escape"
  | "recipe/empty-steps"
  | "recipe/duplicate-step"
  | "recipe/unknown-step"
  | "recipe/self-reference"
  | "recipe/cycle"
  | "recipe/implicit-dependency"
  | "recipe/duplicate-output"
  | "recipe/unknown-output"
  | "recipe/duplicate-port"
  | "recipe/missing-declared-port"
  | "recipe/output-kind-mismatch"
  | "recipe/unknown-op"
  | "recipe/duplicate-op"
  | "recipe/invalid-registry"
  | "recipe/registry-pin-missing"
  | "recipe/registry-pin-mismatch"
  | "recipe/unknown-argument"
  | "recipe/missing-argument"
  | "recipe/conditional-argument-required"
  | "recipe/mutex-violation"
  | "recipe/value-kind-mismatch"
  | "recipe/trust-rejected"
  | "recipe/revoked"
  | "recipe/invalid-provenance"
  | "recipe/invalid-update";

/** Structured, locale-neutral recipe failure. Consumers branch on `code`. */
export class RecipeContractError extends Error {
  public constructor(
    public readonly code: RecipeContractErrorCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "RecipeContractError";
  }
}

function fail(
  code: RecipeContractErrorCode,
  path: string,
  message?: string,
  details?: Readonly<Record<string, unknown>>,
): never {
  throw new RecipeContractError(code, path, message, details);
}

// =============================================================================
// Recipe provenance / authoring origin
// =============================================================================

/** Authoring origin of a recipe. AI and agent are distinct for audit only. */
export type RecipeAuthorOrigin = "user" | "agent" | "ai" | "external";

const RECIPE_AUTHOR_ORIGINS: readonly RecipeAuthorOrigin[] = Object.freeze([
  "user",
  "agent",
  "ai",
  "external",
]);

/** Recipe origin may never be `builtin`; builtin features are not recipes. */
export type RecipeDefinitionOrigin = Exclude<DefinitionOrigin, "builtin">;

const RECIPE_DEFINITION_ORIGINS: readonly RecipeDefinitionOrigin[] = Object.freeze([
  "recipe",
  "agent",
  "external",
]);

/**
 * Revocation record. `revokedAt` is a caller-supplied audit timestamp; this
 * module never reads a clock. Revocation is binding only together with
 * `provenance.trustLevel: "revoked"`.
 */
export interface RecipeRevocation {
  readonly revokedAt: string;
  readonly reason: string;
  readonly authorityRef?: ActorRef;
}

/**
 * Maps authoring origin to the ADR-MAP-07 `DefinitionOrigin` projection.
 * `recipe` = user-authored custom feature; `agent` = AI/agent; `external`
 * = imported third-party definition.
 */
const AUTHOR_ORIGIN_TO_DEFINITION_ORIGIN: Readonly<Record<RecipeAuthorOrigin, RecipeDefinitionOrigin>> =
  Object.freeze({
    user: "recipe",
    agent: "agent",
    ai: "agent",
    external: "external",
  });

// =============================================================================
// Recipe value algebra
// =============================================================================

/**
 * ADR-MAP-04 parameter algebra minus its opaque `kind:"query"` arm. The recipe
 * query arm below carries the concrete QuerySpec (ADR-MAP-06) instead of an
 * opaque QuerySpecRef, so the discriminant stays unambiguous.
 */
export type RecipeParamValue = Exclude<UnifiedParamValue, { kind: "query" }>;

/** Query intent argument; concrete QuerySpec with nodeIds, never a ref array. */
export interface RecipeQueryValue {
  readonly kind: "query";
  readonly value: QuerySpec;
}

/** Rigid transform argument (row-major rotation + translation, no scale). */
export interface RecipeTransformValue {
  readonly kind: "transform";
  readonly value: RigidTransform;
}

/** Plane-by-origin/normal argument (declarative geometry, not a kernel handle). */
export interface RecipePlaneSpec {
  readonly origin: Vec3;
  readonly normal: Vec3;
  readonly xAxis?: Vec3;
}

export interface RecipePlaneValue {
  readonly kind: "plane";
  readonly value: RecipePlaneSpec;
}

/** Infinite line argument (origin + direction). */
export interface RecipeLineSpec {
  readonly origin: Vec3;
  readonly direction: Vec3;
}

export interface RecipeLineValue {
  readonly kind: "line";
  readonly value: RecipeLineSpec;
}

/** Right-handed orthonormal coordinate system argument. */
export interface RecipeCoordSystemValue {
  readonly kind: "coordSystem";
  readonly value: MateCoordSystem;
}

/**
 * Reference to a port declared by an earlier step. The target must be listed
 * explicitly in the consuming step's `needs` (no implicit dependencies).
 */
export interface RecipeStepOutputRef {
  readonly kind: "stepOutput";
  readonly stepId: string;
  readonly portId: string;
}

/**
 * The only recipe argument algebra (ADR-MAP-07 §2.5). Every arm is plain data;
 * none can carry code, IO, native handles or ambient context.
 */
export type RecipeValue =
  | RecipeParamValue
  | RecipeQueryValue
  | RecipeTransformValue
  | RecipePlaneValue
  | RecipeLineValue
  | RecipeCoordSystemValue
  | RecipeStepOutputRef;

// =============================================================================
// Recipe definition
// =============================================================================

/** Static output declaration of a step; the source of StepOutputRef typing. */
export interface RecipeStepOutput {
  readonly portId: string;
  readonly kind: BodyKind;
}

/**
 * One declarative step. `outputs` is the explicit static port surface needed to
 * type `StepOutputRef`; an op's `outputKinds` only declares kinds, not port
 * names. Every output kind must be accepted by the pinned OpDefinition.
 */
export interface RecipeStep {
  readonly stepId: string;
  readonly opType: string;
  readonly opVersion: number;
  /** Direct dependencies; a StepOutputRef target must appear here. */
  readonly needs: string[];
  readonly args: Record<string, RecipeValue>;
  readonly outputs: RecipeStepOutput[];
}

/**
 * Declarative custom feature (ADR-MAP-07 `RecipeDefinition`, plus the explicit
 * `authoredBy` / `revocation` fields required to decide admission).
 */
export interface RecipeDefinition {
  readonly contractVersion: typeof RECIPE_CONTRACT_VERSION;
  readonly recipeId: string;
  readonly recipeVersion: number;
  readonly interfaceId: string;
  readonly paramsSchema: VersionedStrictSchemaRef;
  readonly inputs: FeatureInputSpec[];
  readonly declaredPorts: FeatureOutputPort[];
  readonly steps: RecipeStep[];
  /** `opType@opVersion` -> canonical op contract hash. */
  readonly registryPins: Record<string, string>;
  readonly provenance: DefinitionProvenance;
  readonly authoredBy: RecipeAuthorOrigin;
  readonly revocation?: RecipeRevocation;
}

/**
 * Canonical contract hash of an OpDefinition. `conformance` evidence is
 * deliberately excluded: it changes as tests run, while the pinned contract
 * does not. Inputs/order/outputKinds/failure/capability are included.
 */
export function computeOpContractHash(op: unknown): string {
  const parsed = parseOpDefinition(op);
  const canonical = {
    opType: parsed.opType,
    opVersion: parsed.opVersion,
    inputs: parsed.inputs,
    outputKinds: parsed.outputKinds,
    failure: parsed.failure,
    kernelCapability: parsed.kernelCapability,
  };
  return `${RECIPE_HASH_PREFIX}${sha256Hex(stableStringifyJson(canonical))}`;
}

// =============================================================================
// Runtime validation primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainJsonObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function expectRecord(value: unknown, path: string, code: RecipeContractErrorCode = "recipe/invalid-definition"): Record<string, unknown> {
  if (!isPlainJsonObject(value)) {
    fail(code, path, "Expected a plain JSON object");
  }
  return value;
}

function expectArray(value: unknown, path: string, code: RecipeContractErrorCode = "recipe/invalid-definition"): unknown[] {
  if (!Array.isArray(value)) {
    fail(code, path, "Expected an array");
  }
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: RecipeContractErrorCode = "recipe/invalid-definition",
): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(code, path, "Expected a non-empty string");
  }
  return value;
}

function expectPositiveInteger(
  value: unknown,
  path: string,
  code: RecipeContractErrorCode = "recipe/invalid-definition",
): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    fail(code, path, "Expected a positive integer");
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: RecipeContractErrorCode = "recipe/invalid-definition",
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    fail(code, path, `Expected one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function rejectUnknownKeys(record: Record<string, unknown>, allowed: readonly string[], path: string): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      fail("recipe/unknown-key", `${path}.${key}`, `Unknown key ${key}`);
    }
  }
}

function expectDistinctNonEmptyStrings(
  value: unknown,
  path: string,
  code: RecipeContractErrorCode = "recipe/invalid-definition",
): string[] {
  const raw = expectArray(value, path, code);
  const seen = new Set<string>();
  return raw.map((item, index) => {
    const text = expectNonEmptyString(item, `${path}[${index}]`, code);
    if (seen.has(text)) {
      fail(code, `${path}[${index}]`, `Duplicate value ${text}`);
    }
    seen.add(text);
    return text;
  });
}

function compareStableStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Structural sandbox check. Rejects code-bearing or ambient-runtime values
 * anywhere in recipe data. `undefined` optional properties are treated as
 * absent (canonical JSON omits them); functions, symbols, bigints, accessors,
 * symbol keys, non-plain objects and forbidden keys fail closed.
 */
export function assertRecipeSandboxData(value: unknown, path = "recipe"): void {
  if (value === undefined || value === null) return;
  const valueType = typeof value;
  if (valueType === "string" || valueType === "boolean") return;
  if (valueType === "number") {
    if (!Number.isFinite(value)) {
      fail("recipe/invalid-value", path, "Non-finite numbers are not declarative JSON data");
    }
    return;
  }
  if (valueType !== "object") {
    fail(
      "recipe/sandbox-escape",
      path,
      `${valueType} values are not allowed in declarative recipe data`,
      { valueType },
    );
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertRecipeSandboxData(entry, `${path}[${index}]`));
    return;
  }
  if (!isPlainJsonObject(value)) {
    fail("recipe/sandbox-escape", path, "Recipe data must be a plain JSON object", {
      reason: "nonPlainObject",
    });
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    fail("recipe/sandbox-escape", path, "Symbol keys are not declarative JSON data");
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith("__") || FORBIDDEN_RECIPE_SANDBOX_KEY_LOOKUP.has(key.toLowerCase())) {
      fail("recipe/sandbox-escape", `${path}.${key}`, `Forbidden recipe key ${key}`, { key });
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || descriptor.get !== undefined || descriptor.set !== undefined) {
      fail("recipe/sandbox-escape", `${path}.${key}`, "Accessor properties are not declarative data");
    }
    assertRecipeSandboxData(descriptor.value, `${path}.${key}`);
  }
}

// =============================================================================
// Recipe value parsing
// =============================================================================

function parseVec3(value: unknown, path: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) {
    fail("recipe/invalid-value", path, "Expected a [x, y, z] vector");
  }
  const components: number[] = [];
  for (const [index, entry] of value.entries()) {
    if (typeof entry !== "number" || !Number.isFinite(entry)) {
      fail("recipe/invalid-value", `${path}[${index}]`, "Vector components must be finite numbers");
    }
    components.push(entry);
  }
  return [components[0], components[1], components[2]];
}

function vec3Length(vector: Vec3): number {
  return Math.sqrt(vector[0] * vector[0] + vector[1] * vector[1] + vector[2] * vector[2]);
}

function vec3Dot(left: Vec3, right: Vec3): number {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

function parsePlaneSpec(value: unknown, path: string): RecipePlaneSpec {
  const obj = expectRecord(value, path, "recipe/invalid-value");
  rejectUnknownKeys(obj, ["origin", "normal", "xAxis"], path);
  const origin = parseVec3(obj.origin, `${path}.origin`);
  const normal = parseVec3(obj.normal, `${path}.normal`);
  if (vec3Length(normal) === 0) {
    fail("recipe/invalid-value", `${path}.normal`, "Plane normal must be non-zero");
  }
  let xAxis: Vec3 | undefined;
  if (obj.xAxis !== undefined) {
    xAxis = parseVec3(obj.xAxis, `${path}.xAxis`);
    const length = vec3Length(xAxis);
    if (length === 0) {
      fail("recipe/invalid-value", `${path}.xAxis`, "Plane xAxis must be non-zero");
    }
    const scale = length * vec3Length(normal);
    if (Math.abs(vec3Dot(xAxis, normal)) > 1e-6 * scale) {
      fail("recipe/invalid-value", `${path}.xAxis`, "Plane xAxis must be orthogonal to the normal");
    }
  }
  return {
    origin,
    normal,
    ...(xAxis === undefined ? {} : { xAxis }),
  };
}

function parseLineSpec(value: unknown, path: string): RecipeLineSpec {
  const obj = expectRecord(value, path, "recipe/invalid-value");
  rejectUnknownKeys(obj, ["origin", "direction"], path);
  const origin = parseVec3(obj.origin, `${path}.origin`);
  const direction = parseVec3(obj.direction, `${path}.direction`);
  if (vec3Length(direction) === 0) {
    fail("recipe/invalid-value", `${path}.direction`, "Line direction must be non-zero");
  }
  return { origin, direction };
}

function assertStrictParamReferences(value: UnifiedParamValue, path: string): void {
  switch (value.kind) {
    case "query":
      fail(
        "recipe/invalid-value",
        `${path}.kind`,
        "Opaque query parameters are not allowed; use a recipe query value with a concrete QuerySpec",
      );
      return;
    case "reference":
      try {
        parseQueryPersistentRef(value.value, `${path}.value`);
      } catch (error) {
        fail(
          "recipe/invalid-ref",
          `${path}.value`,
          error instanceof Error ? error.message : "Persistent references must be ID-only refs",
          { reason: "legacyOrOpaqueReference" },
        );
      }
      return;
    case "array":
      value.items.forEach((item, index) => assertStrictParamReferences(item, `${path}.items[${index}]`));
      return;
    default:
      return;
  }
}

function unwrapMateResult<T>(result: MateContractResult<T>, path: string): T {
  if (result.ok === true) {
    return result.value;
  }
  const failure = result as {
    readonly ok: false;
    readonly error: { readonly code: string; readonly message: string };
  };
  fail("recipe/invalid-value", path, failure.error.message, { reason: failure.error.code });
}

/**
 * Strictly parse one RecipeValue. Query arguments use the concrete ADR-MAP-06
 * QuerySpec; parameter arguments use the ADR-MAP-04 algebra; transform and
 * coordSystem reuse the canonical rigid-frame contracts; plane/line are
 * declarative origin/normal/direction data.
 */
export function parseRecipeValue(value: unknown, path = "value"): RecipeValue {
  const obj = expectRecord(value, path, "recipe/invalid-value");
  if (typeof obj.kind !== "string" || obj.kind.length === 0) {
    fail("recipe/invalid-value", `${path}.kind`, "RecipeValue requires a kind");
  }
  switch (obj.kind) {
    case "query": {
      rejectUnknownKeys(obj, ["kind", "value"], path);
      if (obj.value === undefined) {
        fail("recipe/invalid-value", `${path}.value`, "Query arguments require a QuerySpec");
      }
      try {
        return { kind: "query", value: parseQuerySpec(obj.value, `${path}.value`) };
      } catch (error) {
        return fail(
          "recipe/invalid-value",
          `${path}.value`,
          error instanceof Error ? error.message : "Invalid QuerySpec",
          { reason: "invalidQuerySpec" },
        );
      }
    }
    case "transform": {
      rejectUnknownKeys(obj, ["kind", "value"], path);
      return {
        kind: "transform",
        value: unwrapMateResult(validateRigidTransform(obj.value, `${path}.value`), `${path}.value`),
      };
    }
    case "plane": {
      rejectUnknownKeys(obj, ["kind", "value"], path);
      return { kind: "plane", value: parsePlaneSpec(obj.value, `${path}.value`) };
    }
    case "line": {
      rejectUnknownKeys(obj, ["kind", "value"], path);
      return { kind: "line", value: parseLineSpec(obj.value, `${path}.value`) };
    }
    case "coordSystem": {
      rejectUnknownKeys(obj, ["kind", "value"], path);
      return {
        kind: "coordSystem",
        value: unwrapMateResult(validateMateCoordSystem(obj.value, `${path}.value`), `${path}.value`),
      };
    }
    case "stepOutput": {
      rejectUnknownKeys(obj, ["kind", "stepId", "portId"], path);
      return {
        kind: "stepOutput",
        stepId: expectNonEmptyString(obj.stepId, `${path}.stepId`, "recipe/invalid-value"),
        portId: expectNonEmptyString(obj.portId, `${path}.portId`, "recipe/invalid-value"),
      };
    }
    default: {
      // Unknown kinds/keys are rejected by the ADR-MAP-04 validator itself.
      const checked = validateParamValue(value);
      if (checked.ok === false) {
        fail("recipe/invalid-value", path, checked.error.message, {
          reason: checked.error.code,
          ...(checked.error.detail === undefined ? {} : { detail: checked.error.detail }),
        });
      }
      assertStrictParamReferences(checked.value, path);
      return checked.value as RecipeParamValue;
    }
  }
}

// =============================================================================
// Recipe content parsing
// =============================================================================

const RECIPE_KEYS = [
  "contractVersion",
  "recipeId",
  "recipeVersion",
  "interfaceId",
  "paramsSchema",
  "inputs",
  "declaredPorts",
  "steps",
  "registryPins",
  "provenance",
  "authoredBy",
  "revocation",
] as const;

const RECIPE_STEP_KEYS = ["stepId", "opType", "opVersion", "needs", "args", "outputs"] as const;
const RECIPE_STEP_OUTPUT_KEYS = ["portId", "kind"] as const;
const RECIPE_REVOCATION_KEYS = ["revokedAt", "reason", "authorityRef"] as const;

const BODY_KINDS: readonly BodyKind[] = Object.freeze([
  "solid",
  "sheet",
  "wire",
  "curve",
  "point",
  "plane",
  "mateConnector",
  "composite",
]);

interface ParsedRecipeContent {
  readonly contractVersion: typeof RECIPE_CONTRACT_VERSION;
  readonly recipeId: string;
  readonly recipeVersion: number;
  readonly interfaceId: string;
  readonly paramsSchema: VersionedStrictSchemaRef;
  readonly inputs: FeatureInputSpec[];
  readonly declaredPorts: FeatureOutputPort[];
  readonly steps: RecipeStep[];
  readonly registryPins: Record<string, string>;
}

function parseParamsSchema(value: unknown, path: string): VersionedStrictSchemaRef {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["schemaId", "schemaVersion", "unknownKeys"], path);
  return {
    schemaId: expectNonEmptyString(obj.schemaId, `${path}.schemaId`),
    schemaVersion: expectPositiveInteger(obj.schemaVersion, `${path}.schemaVersion`),
    unknownKeys: expectEnum(obj.unknownKeys, ["reject"] as const, `${path}.unknownKeys`),
  };
}

function parseStepOutput(value: unknown, path: string): RecipeStepOutput {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, RECIPE_STEP_OUTPUT_KEYS, path);
  return {
    portId: expectNonEmptyString(obj.portId, `${path}.portId`),
    kind: expectEnum(obj.kind, BODY_KINDS, `${path}.kind`),
  };
}

function parseRecipeStep(value: unknown, path: string): RecipeStep {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, RECIPE_STEP_KEYS, path);
  const stepId = expectNonEmptyString(obj.stepId, `${path}.stepId`);
  const opType = expectNonEmptyString(obj.opType, `${path}.opType`);
  const opVersion = expectPositiveInteger(obj.opVersion, `${path}.opVersion`);
  const needs = expectDistinctNonEmptyStrings(obj.needs, `${path}.needs`);

  const outputs = expectArray(obj.outputs, `${path}.outputs`).map((output, index) =>
    parseStepOutput(output, `${path}.outputs[${index}]`));
  const outputIds = new Set<string>();
  for (const [index, output] of outputs.entries()) {
    if (outputIds.has(output.portId)) {
      fail(
        "recipe/duplicate-output",
        `${path}.outputs[${index}].portId`,
        `Step ${stepId} declares output ${output.portId} twice`,
      );
    }
    outputIds.add(output.portId);
  }

  const rawArgs = expectRecord(obj.args, `${path}.args`);
  const args: Record<string, RecipeValue> = {};
  for (const name of Object.keys(rawArgs).sort(compareStableStrings)) {
    if (name.length === 0) {
      fail("recipe/invalid-definition", `${path}.args`, "Argument names must be non-empty");
    }
    args[name] = parseRecipeValue(rawArgs[name], `${path}.args.${name}`);
  }

  return { stepId, opType, opVersion, needs, args, outputs };
}

function findRecipeCycle(steps: readonly RecipeStep[]): string[] | null {
  const byId = new Map(steps.map((step) => [step.stepId, step]));
  const colors = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  let found: string[] | null = null;

  const visit = (stepId: string): void => {
    if (found !== null) return;
    colors.set(stepId, 1);
    stack.push(stepId);
    for (const dependency of byId.get(stepId)?.needs ?? []) {
      if (found !== null) return;
      const color = colors.get(dependency) ?? 0;
      if (color === 1) {
        const start = stack.indexOf(dependency);
        found = [...stack.slice(start), dependency];
        return;
      }
      if (color === 0) {
        visit(dependency);
      }
    }
    stack.pop();
    colors.set(stepId, 2);
  };

  for (const step of steps) {
    if (found !== null) break;
    if ((colors.get(step.stepId) ?? 0) === 0) visit(step.stepId);
  }
  return found;
}

/**
 * Parse recipe content (without validating provenance/hash). Used by
 * `computeRecipeHash` so a draft can be hashed before provenance exists.
 */
function parseRecipeContent(value: unknown, path = "recipe"): ParsedRecipeContent {
  assertRecipeSandboxData(value, path);
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, RECIPE_KEYS, path);

  if (obj.contractVersion === undefined) {
    fail("recipe/invalid-definition", `${path}.contractVersion`, "contractVersion is required");
  }
  if (obj.contractVersion !== RECIPE_CONTRACT_VERSION) {
    if (typeof obj.contractVersion === "number" && obj.contractVersion > RECIPE_CONTRACT_VERSION) {
      fail(
        "recipe/high-version",
        `${path}.contractVersion`,
        `Unsupported recipe contractVersion ${obj.contractVersion}`,
        { supported: [RECIPE_CONTRACT_VERSION] },
      );
    }
    fail("recipe/invalid-definition", `${path}.contractVersion`, "contractVersion must be 1");
  }

  const recipeId = expectNonEmptyString(obj.recipeId, `${path}.recipeId`);
  const recipeVersion = expectPositiveInteger(obj.recipeVersion, `${path}.recipeVersion`);
  const interfaceId = expectNonEmptyString(obj.interfaceId, `${path}.interfaceId`);
  const paramsSchema = parseParamsSchema(obj.paramsSchema, `${path}.paramsSchema`);

  const inputs = expectArray(obj.inputs, `${path}.inputs`).map((input, index) =>
    parseFeatureInputSpec(input, `${path}.inputs[${index}]`));
  if (inputs.length === 0) {
    fail("recipe/invalid-definition", `${path}.inputs`, "At least one input is required");
  }
  const inputIds = new Set<string>();
  for (const [index, input] of inputs.entries()) {
    if (inputIds.has(input.inputId)) {
      fail(
        "recipe/invalid-definition",
        `${path}.inputs[${index}].inputId`,
        `Duplicate inputId ${input.inputId}`,
      );
    }
    inputIds.add(input.inputId);
  }

  const declaredPorts = expectArray(obj.declaredPorts, `${path}.declaredPorts`).map((port, index) =>
    parseFeatureOutputPort(port, `${path}.declaredPorts[${index}]`));
  if (declaredPorts.length === 0) {
    fail("recipe/invalid-definition", `${path}.declaredPorts`, "At least one declared port is required");
  }
  const declaredPortIds = new Set<string>();
  for (const [index, port] of declaredPorts.entries()) {
    if (declaredPortIds.has(port.portId)) {
      fail("recipe/duplicate-port", `${path}.declaredPorts[${index}].portId`, `Duplicate portId ${port.portId}`);
    }
    declaredPortIds.add(port.portId);
  }

  const rawSteps = expectArray(obj.steps, `${path}.steps`);
  if (rawSteps.length === 0) {
    fail("recipe/empty-steps", `${path}.steps`, "A recipe requires at least one step");
  }
  const steps = rawSteps.map((step, index) => parseRecipeStep(step, `${path}.steps[${index}]`));

  const stepById = new Map<string, RecipeStep>();
  for (const [index, step] of steps.entries()) {
    if (stepById.has(step.stepId)) {
      fail(
        "recipe/duplicate-step",
        `${path}.steps[${index}].stepId`,
        `Duplicate stepId ${step.stepId}`,
      );
    }
    stepById.set(step.stepId, step);
  }

  for (const [index, step] of steps.entries()) {
    for (const [needIndex, need] of step.needs.entries()) {
      if (need === step.stepId) {
        fail(
          "recipe/self-reference",
          `${path}.steps[${index}].needs[${needIndex}]`,
          `Step ${step.stepId} cannot depend on itself`,
        );
      }
      if (!stepById.has(need)) {
        fail(
          "recipe/unknown-step",
          `${path}.steps[${index}].needs[${needIndex}]`,
          `Unknown dependency step ${need}`,
        );
      }
    }
  }

  const cycle = findRecipeCycle(steps);
  if (cycle !== null) {
    fail("recipe/cycle", `${path}.steps`, `Dependency cycle: ${cycle.join(" -> ")}`, { chain: cycle });
  }

  // Global output-port uniqueness keeps feature-level port mapping unambiguous.
  const outputProducer = new Map<string, { stepId: string; kind: BodyKind }>();
  for (const [index, step] of steps.entries()) {
    for (const [outputIndex, output] of step.outputs.entries()) {
      const existing = outputProducer.get(output.portId);
      if (existing !== undefined) {
        fail(
          "recipe/duplicate-output",
          `${path}.steps[${index}].outputs[${outputIndex}].portId`,
          `Output ${output.portId} is already declared by step ${existing.stepId}`,
          { firstStepId: existing.stepId, duplicateStepId: step.stepId },
        );
      }
      outputProducer.set(output.portId, { stepId: step.stepId, kind: output.kind });
    }
  }

  for (const [index, step] of steps.entries()) {
    for (const [argName, argValue] of Object.entries(step.args)) {
      if (argValue.kind !== "stepOutput") continue;
      const producer = stepById.get(argValue.stepId);
      if (producer === undefined) {
        fail(
          "recipe/unknown-step",
          `${path}.steps[${index}].args.${argName}.stepId`,
          `StepOutputRef targets unknown step ${argValue.stepId}`,
        );
      }
      if (!producer.outputs.some((output) => output.portId === argValue.portId)) {
        fail(
          "recipe/unknown-output",
          `${path}.steps[${index}].args.${argName}.portId`,
          `Step ${argValue.stepId} has no declared output ${argValue.portId}`,
        );
      }
      if (!step.needs.includes(argValue.stepId)) {
        fail(
          "recipe/implicit-dependency",
          `${path}.steps[${index}].args.${argName}`,
          `Step ${step.stepId} consumes ${argValue.stepId} without declaring it in needs`,
        );
      }
    }
  }

  for (const [index, port] of declaredPorts.entries()) {
    const producer = outputProducer.get(port.portId);
    if (producer === undefined) {
      fail(
        "recipe/missing-declared-port",
        `${path}.declaredPorts[${index}].portId`,
        `Declared port ${port.portId} is not produced by any step`,
      );
    }
    if (producer.kind !== port.kind) {
      fail(
        "recipe/output-kind-mismatch",
        `${path}.declaredPorts[${index}].kind`,
        `Declared port ${port.portId} is ${port.kind} but step ${producer.stepId} produces ${producer.kind}`,
        { stepId: producer.stepId, expectedKind: port.kind, actualKind: producer.kind },
      );
    }
  }

  const rawPins = expectRecord(obj.registryPins, `${path}.registryPins`);
  const pinKeys = Object.keys(rawPins);
  if (pinKeys.length === 0) {
    fail("recipe/invalid-definition", `${path}.registryPins`, "registryPins must not be empty");
  }
  const registryPins: Record<string, string> = {};
  for (const key of pinKeys.sort(compareStableStrings)) {
    if (!OP_PIN_KEY_PATTERN.test(key)) {
      fail(
        "recipe/invalid-definition",
        `${path}.registryPins.${key}`,
        "Registry pin keys must be opType@positiveOpVersion",
      );
    }
    registryPins[key] = expectNonEmptyString(rawPins[key], `${path}.registryPins.${key}`);
  }

  return {
    contractVersion: RECIPE_CONTRACT_VERSION,
    recipeId,
    recipeVersion,
    interfaceId,
    paramsSchema,
    inputs,
    declaredPorts,
    steps,
    registryPins,
  };
}

function hashRecipeContent(content: ParsedRecipeContent): string {
  const canonical = {
    contractVersion: content.contractVersion,
    recipeId: content.recipeId,
    recipeVersion: content.recipeVersion,
    interfaceId: content.interfaceId,
    paramsSchema: content.paramsSchema,
    inputs: content.inputs,
    declaredPorts: content.declaredPorts,
    steps: [...content.steps]
      .sort((left, right) => compareStableStrings(left.stepId, right.stepId))
      .map((step) => ({
        stepId: step.stepId,
        opType: step.opType,
        opVersion: step.opVersion,
        // Dependencies are a set; authoring order is not semantic.
        needs: [...step.needs].sort(compareStableStrings),
        args: step.args,
        outputs: [...step.outputs].sort((left, right) =>
          compareStableStrings(left.portId, right.portId)),
      })),
    registryPins: content.registryPins,
  };
  return `${RECIPE_HASH_PREFIX}${sha256Hex(stableStringifyJson(canonical))}`;
}

/**
 * Deterministic canonical hash of recipe content. Accepts a full definition or
 * an unsealed draft (provenance is ignored); the hash covers contract version,
 * identity/version pin, schema, inputs, declared ports, steps (canonicalized)
 * and registry pins.
 */
export function computeRecipeHash(recipe: unknown): string {
  return hashRecipeContent(parseRecipeContent(recipe));
}

// =============================================================================
// Provenance / admission
// =============================================================================

function parseRecipeRevocation(value: unknown, path: string): RecipeRevocation {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, RECIPE_REVOCATION_KEYS, path);
  return {
    revokedAt: expectNonEmptyString(obj.revokedAt, `${path}.revokedAt`, "recipe/invalid-provenance"),
    reason: expectNonEmptyString(obj.reason, `${path}.reason`, "recipe/invalid-provenance"),
    ...(obj.authorityRef === undefined
      ? {}
      : { authorityRef: parseActorRef(obj.authorityRef, `${path}.authorityRef`) }),
  };
}

/** True when the recipe is revoked by trust level or an explicit record. */
export function isRecipeRevoked(definition: RecipeDefinition): boolean {
  return definition.provenance.trustLevel === "revoked" || definition.revocation !== undefined;
}

/**
 * Parse and seal a RecipeDefinition. This verifies:
 * - the content is structurally valid and sandbox-safe;
 * - provenance is a valid ADR-MAP-07 `DefinitionProvenance` with a non-builtin
 *   origin and a canonical `recipeHash`;
 * - `authoredBy` is consistent with the provenance origin and actor kind;
 * - `verified` carries a signature; revocation exists exactly for `revoked`.
 *
 * It does not consult any registry and does not admit the recipe for execution.
 */
export function parseRecipeDefinition(value: unknown, path = "recipe"): RecipeDefinition {
  const content = parseRecipeContent(value, path);
  const obj = expectRecord(value, path);

  if (obj.provenance === undefined) {
    fail("recipe/invalid-provenance", `${path}.provenance`, "Recipe provenance is required");
  }
  const provenance = parseDefinitionProvenance(obj.provenance, `${path}.provenance`);
  if (provenance.origin === "builtin") {
    fail(
      "recipe/invalid-provenance",
      `${path}.provenance.origin`,
      "A recipe cannot use origin builtin; use recipe/agent/external",
    );
  }
  expectEnum(provenance.origin, RECIPE_DEFINITION_ORIGINS, `${path}.provenance.origin`, "recipe/invalid-provenance");

  const authoredBy = expectEnum(obj.authoredBy, RECIPE_AUTHOR_ORIGINS, `${path}.authoredBy`);
  const expectedOrigin = AUTHOR_ORIGIN_TO_DEFINITION_ORIGIN[authoredBy];
  if (provenance.origin !== expectedOrigin) {
    fail(
      "recipe/invalid-definition",
      `${path}.authoredBy`,
      `authoredBy ${authoredBy} requires provenance.origin ${expectedOrigin}`,
      { authoredBy, expectedOrigin, actualOrigin: provenance.origin },
    );
  }
  if (authoredBy === "user" && provenance.authorRef.actorKind !== "user") {
    fail(
      "recipe/invalid-definition",
      `${path}.provenance.authorRef.actorKind`,
      "User-authored recipes require actorKind user",
    );
  }
  if ((authoredBy === "agent" || authoredBy === "ai") && provenance.authorRef.actorKind !== "agent") {
    fail(
      "recipe/invalid-definition",
      `${path}.provenance.authorRef.actorKind`,
      "Agent/AI-authored recipes require actorKind agent",
    );
  }
  if (provenance.trustLevel === "verified" && provenance.signature === undefined) {
    fail(
      "recipe/invalid-provenance",
      `${path}.provenance.signature`,
      "A verified recipe requires a signature",
    );
  }

  const revocation = obj.revocation === undefined
    ? undefined
    : parseRecipeRevocation(obj.revocation, `${path}.revocation`);
  if (provenance.trustLevel === "revoked") {
    if (revocation === undefined) {
      fail(
        "recipe/invalid-provenance",
        `${path}.revocation`,
        "trustLevel revoked requires an explicit revocation record",
      );
    }
  } else if (revocation !== undefined) {
    fail(
      "recipe/invalid-provenance",
      `${path}.revocation`,
      "A revocation record requires trustLevel revoked",
    );
  }

  const expectedHash = hashRecipeContent(content);
  if (!RECIPE_HASH_PATTERN.test(provenance.recipeHash)) {
    fail(
      "recipe/hash-mismatch",
      `${path}.provenance.recipeHash`,
      "recipeHash must be a lowercase sha256:<64 hex> digest",
    );
  }
  if (provenance.recipeHash !== expectedHash) {
    fail(
      "recipe/hash-mismatch",
      `${path}.provenance.recipeHash`,
      "Recipe content does not match its recorded recipeHash",
      { expected: expectedHash, actual: provenance.recipeHash },
    );
  }

  return {
    ...content,
    provenance,
    authoredBy,
    ...(revocation === undefined ? {} : { revocation }),
  };
}

/**
 * Admission gate: only verified, non-revoked recipes may compile. Untrusted and
 * revoked recipes fail closed with zero plan output.
 */
export function assertRecipeAdmissible(definition: RecipeDefinition): void {
  if (isRecipeRevoked(definition) || definition.provenance.trustLevel === "revoked") {
    fail(
      "recipe/revoked",
      "recipe.provenance.trustLevel",
      "A revoked recipe cannot compile or be installed",
    );
  }
  if (definition.provenance.trustLevel !== "verified") {
    fail(
      "recipe/trust-rejected",
      "recipe.provenance.trustLevel",
      `Recipe trust level ${definition.provenance.trustLevel} is not admitted`,
    );
  }
}

// =============================================================================
// Compilation to an op plan (types only)
// =============================================================================

/** Compiled step; immutable data passed to the future single executor. */
export interface CompiledRecipeStep {
  readonly stepId: string;
  readonly opType: string;
  readonly opVersion: number;
  readonly opKey: string;
  readonly opContractHash: string;
  readonly needs: string[];
  /** Explicit step dependencies derived from StepOutputRef arguments. */
  readonly inputStepIds: string[];
  readonly args: Record<string, RecipeValue>;
  readonly outputs: RecipeStepOutput[];
}

/** Compiled declarative plan; no execution API exists in this module. */
export interface CompiledRecipePlan {
  readonly planVersion: typeof RECIPE_PLAN_VERSION;
  readonly recipeContractVersion: typeof RECIPE_CONTRACT_VERSION;
  readonly recipeId: string;
  readonly recipeVersion: number;
  readonly recipeHash: string;
  readonly interfaceId: string;
  readonly authoredBy: RecipeAuthorOrigin;
  readonly origin: RecipeDefinitionOrigin;
  readonly trustLevel: TrustLevel;
  readonly paramsSchema: VersionedStrictSchemaRef;
  readonly inputs: FeatureInputSpec[];
  readonly declaredPorts: FeatureOutputPort[];
  readonly steps: CompiledRecipeStep[];
  readonly executionOrder: string[];
  readonly registryPins: Record<string, string>;
}

/**
 * Structured compilation result. Success carries `plan` + `planDigest` and no
 * `code`; failure carries `code` + diagnostics and no plan. The package is
 * compiled with `strict:false`, so this is a flat interface rather than a
 * discriminated union that consumers would have to narrow.
 */
export interface RecipeCompileResult {
  readonly ok: boolean;
  readonly plan?: CompiledRecipePlan;
  readonly planDigest?: string;
  readonly code?: RecipeContractErrorCode;
  readonly diagnostics: readonly QueryDiagnostic[];
}

/** Deterministic digest of a compiled plan (stable across map/key order). */
export function computeRecipePlanDigest(plan: CompiledRecipePlan): string {
  return `${RECIPE_PLAN_DIGEST_PREFIX}${sha256Hex(stableStringifyJson(plan))}`;
}

function parseOpRegistry(registry: unknown): Map<string, OpDefinition> {
  if (!Array.isArray(registry)) {
    fail("recipe/invalid-registry", "registry", "OpRegistry must be an array of OpDefinitions");
  }
  const byKey = new Map<string, OpDefinition>();
  for (const [index, entry] of registry.entries()) {
    let parsed: OpDefinition;
    try {
      parsed = parseOpDefinition(entry);
    } catch (error) {
      fail(
        "recipe/invalid-registry",
        `registry[${index}]`,
        error instanceof Error ? error.message : "Invalid OpDefinition",
      );
    }
    const key = opRegistryKey(parsed.opType, parsed.opVersion);
    if (byKey.has(key)) {
      fail("recipe/duplicate-op", `registry[${index}]`, `Duplicate op ${key}`);
    }
    byKey.set(key, parsed);
  }
  return byKey;
}

function topologicalStepOrder(steps: readonly RecipeStep[]): string[] {
  const byId = new Map(steps.map((step) => [step.stepId, step]));
  const indegree = new Map<string, number>();
  const consumers = new Map<string, string[]>();
  for (const step of steps) {
    indegree.set(step.stepId, step.needs.length);
    consumers.set(step.stepId, []);
  }
  for (const step of steps) {
    for (const dependency of step.needs) {
      consumers.get(dependency)?.push(step.stepId);
    }
  }
  const ready = [...indegree.entries()]
    .filter(([, count]) => count === 0)
    .map(([stepId]) => stepId)
    .sort(compareStableStrings);
  const order: string[] = [];
  while (ready.length > 0) {
    const stepId = ready.shift();
    order.push(stepId);
    for (const consumer of consumers.get(stepId) ?? []) {
      const next = (indegree.get(consumer) ?? 0) - 1;
      indegree.set(consumer, next);
      if (next === 0) {
        ready.push(consumer);
        ready.sort(compareStableStrings);
      }
    }
  }
  if (order.length !== byId.size) {
    fail("recipe/cycle", "recipe.steps", "Dependency cycle detected during compilation");
  }
  return order;
}

function recipeNumberIsDimensionless(value: RecipeValue): boolean {
  if (value.kind !== "number") return false;
  const unit = value.unit;
  if (unit !== undefined && unit !== "unitless") return false;
  const dimension = value.dimension;
  if (dimension === undefined) return true;
  return (dimension.length ?? 0) === 0 && (dimension.angle ?? 0) === 0;
}

function recipeValueMatchesKind(value: RecipeValue, kind: OpInputValueKind): boolean {
  switch (kind) {
    case "context":
      return false;
    case "query":
      return value.kind === "query";
    case "valueWithUnits":
      return value.kind === "number" || value.kind === "quantity" || value.kind === "expression";
    case "transform":
      // A coordinate system is a rigid frame; both map to the transform slot.
      return value.kind === "transform" || value.kind === "coordSystem";
    case "plane":
      return value.kind === "plane";
    case "line":
      return value.kind === "line";
    case "stepOutput":
      return value.kind === "stepOutput";
    case "boolean":
      return value.kind === "boolean";
    case "number":
      return recipeNumberIsDimensionless(value);
    case "string":
      return value.kind === "string";
    case "enum":
      return value.kind === "enum";
    case "id":
      return value.kind === "string";
    default:
      return false;
  }
}

function describeRecipeValue(value: RecipeValue): string {
  return value.kind;
}

interface StepValidationContext {
  readonly step: RecipeStep;
  readonly op: OpDefinition;
  readonly path: string;
}

function validateStepAgainstOp(context: StepValidationContext): string[] {
  const { step, op, path } = context;
  const allowedKinds = new Set(op.outputKinds);
  for (const [index, output] of step.outputs.entries()) {
    if (!allowedKinds.has(output.kind)) {
      fail(
        "recipe/output-kind-mismatch",
        `${path}.outputs[${index}].kind`,
        `Op ${op.opType}@${op.opVersion} does not produce ${output.kind}`,
        { opType: op.opType, opVersion: op.opVersion, actualKind: output.kind },
      );
    }
  }

  const inputsByName = new Map(op.inputs.map((input) => [input.name, input]));
  for (const [argName, argValue] of Object.entries(step.args)) {
    const input = inputsByName.get(argName);
    if (input === undefined) {
      fail(
        "recipe/unknown-argument",
        `${path}.args.${argName}`,
        `Op ${op.opType}@${op.opVersion} has no input ${argName}`,
        { opType: op.opType, opVersion: op.opVersion },
      );
    }
    if (input.valueKind === "context") {
      fail(
        "recipe/sandbox-escape",
        `${path}.args.${argName}`,
        "Context is runtime-injected and cannot be authored by a recipe",
        { opType: op.opType, input: argName },
      );
    }
    if (!recipeValueMatchesKind(argValue, input.valueKind)) {
      fail(
        "recipe/value-kind-mismatch",
        `${path}.args.${argName}`,
        `Argument ${argName} is ${describeRecipeValue(argValue)} but op input expects ${input.valueKind}`,
        { expectedKind: input.valueKind, actualKind: describeRecipeValue(argValue) },
      );
    }
  }

  for (const input of op.inputs) {
    if (!input.required || input.valueKind === "context") continue;
    if (!Object.prototype.hasOwnProperty.call(step.args, input.name)) {
      if (input.conditional !== undefined) {
        // Conditional rules are owned by the registry evaluator. Without that
        // evaluator this planner conservatively requires the field.
        fail(
          "recipe/conditional-argument-required",
          `${path}.args.${input.name}`,
          `Conditional-required input ${input.name} must be present to keep compilation deterministic`,
          { input: input.name, conditional: input.conditional },
        );
      }
      fail(
        "recipe/missing-argument",
        `${path}.args.${input.name}`,
        `Required op input ${input.name} is missing`,
        { input: input.name, expectedKind: input.valueKind },
      );
    }
  }

  const mutex = new Map<string, string[]>();
  for (const input of op.inputs) {
    if (input.mutexGroup === undefined) continue;
    if (!Object.prototype.hasOwnProperty.call(step.args, input.name)) continue;
    const members = mutex.get(input.mutexGroup) ?? [];
    members.push(input.name);
    mutex.set(input.mutexGroup, members);
  }
  for (const [group, members] of mutex) {
    if (members.length > 1) {
      fail(
        "recipe/mutex-violation",
        `${path}.args`,
        `Mutex group ${group} has more than one argument: ${members.join(", ")}`,
        { group, members },
      );
    }
  }

  const inputStepIds = [...new Set(
    Object.values(step.args)
      .filter((value): value is RecipeStepOutputRef => value.kind === "stepOutput")
      .map((value) => value.stepId),
  )].sort(compareStableStrings);
  return inputStepIds;
}

function recipeErrorDiagnostic(error: unknown): QueryDiagnostic {
  if (error instanceof RecipeContractError) {
    return diagnostic(
      error.code,
      error.message,
      error.path,
      error.details === undefined ? undefined : { ...error.details },
    );
  }
  return diagnostic(
    "recipe/invalid-definition",
    error instanceof Error ? error.message : "Unknown recipe contract error",
    "recipe",
  );
}

function compileFailure(error: unknown): RecipeCompileResult {
  const entry = recipeErrorDiagnostic(error);
  return {
    ok: false,
    code: entry.code as RecipeContractErrorCode,
    diagnostics: [entry],
  };
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Compile a validated, admitted recipe against an exact OpRegistry snapshot.
 *
 * - Unknown `(opType, opVersion)` and missing/mismatched pins fail closed.
 * - Step arguments are validated against the pinned `OpDefinition` inputs
 *   (unknown names, required presence, mutex groups, value-kind compatibility).
 * - Step outputs must be produced by the pinned op; feature-level declared
 *   ports were resolved structurally at parse time.
 * - The plan records the pinned op contract hashes, so a later registry change
 *   cannot silently alter an existing compiled plan. Adding a new op version to
 *   the registry does not change the plan.
 *
 * This function returns data only. It does not execute anything.
 */
export function compileRecipe(recipe: unknown, registry: readonly unknown[]): RecipeCompileResult {
  try {
    const definition = parseRecipeDefinition(recipe);
    assertRecipeAdmissible(definition);
    const ops = parseOpRegistry(registry);

    const compiledById = new Map<string, CompiledRecipeStep>();
    const canonicalSteps = [...definition.steps].sort((left, right) =>
      compareStableStrings(left.stepId, right.stepId));

    for (const step of canonicalSteps) {
      const opKey = opRegistryKey(step.opType, step.opVersion);
      const op = ops.get(opKey);
      if (op === undefined) {
        fail(
          "recipe/unknown-op",
          `recipe.steps.${step.stepId}.opType`,
          `No registered OpDefinition for ${opKey}`,
          { opKey },
        );
      }
      const pin = definition.registryPins[opKey];
      if (pin === undefined) {
        fail(
          "recipe/registry-pin-missing",
          `recipe.registryPins.${opKey}`,
          `Recipe does not pin ${opKey}`,
          { opKey },
        );
      }
      const opContractHash = computeOpContractHash(op);
      if (pin !== opContractHash) {
        fail(
          "recipe/registry-pin-mismatch",
          `recipe.registryPins.${opKey}`,
          `Registry entry ${opKey} no longer matches the pinned contract; explicit recipe update required`,
          { opKey, pinned: pin, actual: opContractHash },
        );
      }

      const inputStepIds = validateStepAgainstOp({
        step,
        op,
        path: `recipe.steps.${step.stepId}`,
      });
      compiledById.set(step.stepId, {
        stepId: step.stepId,
        opType: step.opType,
        opVersion: step.opVersion,
        opKey,
        opContractHash,
        needs: [...step.needs].sort(compareStableStrings),
        inputStepIds,
        args: cloneJson(step.args),
        outputs: cloneJson(step.outputs),
      });
    }

    const executionOrder = topologicalStepOrder(definition.steps);
    const plan: CompiledRecipePlan = {
      planVersion: RECIPE_PLAN_VERSION,
      recipeContractVersion: definition.contractVersion,
      recipeId: definition.recipeId,
      recipeVersion: definition.recipeVersion,
      recipeHash: definition.provenance.recipeHash,
      interfaceId: definition.interfaceId,
      authoredBy: definition.authoredBy,
      origin: definition.provenance.origin as RecipeDefinitionOrigin,
      trustLevel: definition.provenance.trustLevel,
      paramsSchema: cloneJson(definition.paramsSchema),
      inputs: cloneJson(definition.inputs),
      declaredPorts: cloneJson(definition.declaredPorts),
      steps: executionOrder.map((stepId) => compiledById.get(stepId)),
      executionOrder,
      registryPins: { ...definition.registryPins },
    };

    return {
      ok: true,
      plan,
      planDigest: computeRecipePlanDigest(plan),
      diagnostics: [],
    };
  } catch (error) {
    return compileFailure(error);
  }
}

// =============================================================================
// Explicit pin/version update
// =============================================================================

/**
 * Options for an explicit recipe update. A content change invalidates any
 * earlier signature, so the caller must either supply a fresh signature (and
 * becomes `verified`) or accept `untrusted`.
 */
export interface RecipePinUpdateOptions {
  /** New recipe version; must be strictly greater than the current one. */
  readonly recipeVersion: number;
  readonly signature?: SignatureRef;
  readonly trustLevel?: "verified" | "untrusted";
}

const RECIPE_PIN_UPDATE_KEYS = ["recipeVersion", "signature", "trustLevel"] as const;

/**
 * Explicitly re-pin a recipe to a newer registry snapshot as a new recipe
 * version. Nothing is mutated; a sealed copy is returned. This is the only
 * supported path from an old pin to new op contracts (opening a document or
 * rebuilding never upgrades a recipe implicitly).
 */
export function updateRecipePins(
  recipe: unknown,
  registry: readonly unknown[],
  options: RecipePinUpdateOptions,
): RecipeDefinition {
  const definition = parseRecipeDefinition(recipe);
  if (definition.provenance.trustLevel === "revoked" || isRecipeRevoked(definition)) {
    fail("recipe/revoked", "recipe.provenance.trustLevel", "A revoked recipe cannot be updated");
  }

  const opts = expectRecord(options, "options", "recipe/invalid-update");
  rejectUnknownKeys(opts, RECIPE_PIN_UPDATE_KEYS, "options");
  const recipeVersion = expectPositiveInteger(opts.recipeVersion, "options.recipeVersion", "recipe/invalid-update");
  if (recipeVersion <= definition.recipeVersion) {
    fail(
      "recipe/invalid-update",
      "options.recipeVersion",
      "An explicit recipe update must increase recipeVersion",
      { current: definition.recipeVersion, requested: recipeVersion },
    );
  }
  let signature: SignatureRef | undefined;
  if (opts.signature !== undefined) {
    try {
      signature = parseSignatureRef(opts.signature, "options.signature");
    } catch (error) {
      fail(
        "recipe/invalid-update",
        "options.signature",
        error instanceof Error ? error.message : "Invalid signature",
      );
    }
  }
  const trustLevel = opts.trustLevel === undefined
    ? (signature === undefined ? "untrusted" : "verified")
    : expectEnum(opts.trustLevel, ["verified", "untrusted"] as const, "options.trustLevel", "recipe/invalid-update");
  if (trustLevel === "verified" && signature === undefined) {
    fail(
      "recipe/invalid-update",
      "options.signature",
      "A verified update requires a fresh signature over the new recipeHash",
    );
  }
  if (trustLevel === "untrusted" && signature !== undefined) {
    fail(
      "recipe/invalid-update",
      "options.trustLevel",
      "An untrusted update must not carry a signature",
    );
  }

  const ops = parseOpRegistry(registry);
  const newPins: Record<string, string> = {};
  for (const step of [...definition.steps].sort((left, right) =>
    compareStableStrings(left.stepId, right.stepId))) {
    const opKey = opRegistryKey(step.opType, step.opVersion);
    const op = ops.get(opKey);
    if (op === undefined) {
      fail("recipe/unknown-op", `recipe.steps.${step.stepId}.opType`, `No registered OpDefinition for ${opKey}`, {
        opKey,
      });
    }
    validateStepAgainstOp({ step, op, path: `recipe.steps.${step.stepId}` });
    newPins[opKey] = computeOpContractHash(op);
  }

  const content: ParsedRecipeContent = {
    contractVersion: definition.contractVersion,
    recipeId: definition.recipeId,
    recipeVersion,
    interfaceId: definition.interfaceId,
    paramsSchema: definition.paramsSchema,
    inputs: definition.inputs,
    declaredPorts: definition.declaredPorts,
    steps: definition.steps,
    registryPins: newPins,
  };
  const recipeHash = hashRecipeContent(content);

  const provenanceWithoutSignature = { ...definition.provenance };
  delete (provenanceWithoutSignature as { signature?: SignatureRef }).signature;
  const provenance: DefinitionProvenance = {
    ...provenanceWithoutSignature,
    trustLevel,
    recipeHash,
    ...(trustLevel === "verified" && signature !== undefined ? { signature } : {}),
  };

  return parseRecipeDefinition({
    ...content,
    provenance,
    authoredBy: definition.authoredBy,
  });
}

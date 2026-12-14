/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * FeatureDefinition / FeatureInstance / OpDefinition / OpResult contract
 * (ADR-MAP-07) — additive shared types and pure validators.
 *
 * Scope: contract only. No RPC registration, backend wiring, evaluator runtime,
 * OpPlan execution or recipe sandbox. P0-05 stays intact: external parametric
 * writes remain FeatureOp through `LubanFeatureRpcInterface`; these types are
 * the internal definition/plan vocabulary, not a second public modeling API.
 *
 * Invariants enforced here:
 * - FeatureDefinition.inputSpecs describe accepted query capabilities and
 *   selection constraints only. A concrete QuerySpec belongs to a
 *   FeatureInstance input (`queries[inputId]`), never to the definition.
 * - FeatureInstance carries a version pin and per-input SelectionInput values.
 *   It never persists an active ConfigContext; config is carried by the
 *   command/eval/RefScope (ADR-MAP-13), not by the instance.
 * - Definitions are version-pinned. A new definition/op version does not mutate
 *   existing instances; update is a separate explicit document action.
 * - Recipe/agent/external definitions require a recipe hash + trust decision;
 *   revoked/untrusted definitions cannot instantiate.
 * - OpResult partials are diagnostic-only by default; persistence requires an
 *   explicit savepoint-committed disposition.
 */

import { stableStringifyJson } from "./canonical-json.js";
import {
  type FeatureId,
  type GeometryOpId,
  parseQueryDiagnostic,
  parseQueryPersistentRef,
  parseSelectionInput,
  type PropagationOperator,
  type QueryBodyKind,
  type QueryDiagnostic,
  type QueryEntityKind,
  type QueryPersistentRef,
  type SelectionFilterKind,
  type SelectionInput,
  type SelectionMode,
} from "./query.js";
import { isOpaquePersistentId } from "./identity.js";

// =============================================================================
// Feature identity / parameters
// =============================================================================

/** Typed port body kinds; same vocabulary as query body kinds. */
export type BodyKind = QueryBodyKind;

export type InterfaceId = string;
export type InputId = string;
export type PortId = string;
export type BodySetId = string;
export type ContractHash = string;
export type OpType = string;

/**
 * Minimal JSON-safe parameter value for this contract. Quantity/expression
 * parameter shapes remain owned by ADR-MAP-04; this local alias only fixes the
 * container shape and deliberately excludes QuerySpec (queries live in
 * `FeatureInstance.queries`) and storage handles.
 */
export type ParamValue =
  | null
  | boolean
  | number
  | string
  | ParamValue[]
  | { [key: string]: ParamValue };

/** Version pin carried by definitions and instances. */
export interface FeatureVersionPin {
  paramsVersion: number;
  definitionVersion: number;
}

// =============================================================================
// Definition provenance / recipe pin
// =============================================================================

export type ActorKind = "user" | "agent" | "service" | "system";

export interface ActorRef {
  actorId: string;
  actorKind: ActorKind;
  displayName?: string;
}

export interface SignatureRef {
  algorithm: string;
  keyId: string;
  value: string;
}

export type DefinitionOrigin = "builtin" | "recipe" | "agent" | "external";

export type TrustLevel = "builtin" | "verified" | "untrusted" | "revoked";

export interface DefinitionProvenance {
  origin: DefinitionOrigin;
  authorRef: ActorRef;
  signature?: SignatureRef;
  trustLevel: TrustLevel;
  /** Required for recipe/agent/external definitions; not an output identity. */
  recipeHash?: string;
}

export interface RecipeVersionPin {
  recipeId: string;
  recipeVersion: number;
  recipeHash: string;
  /** Keys are `opType@opVersion` or definition ids; values are contract hashes. */
  registryPins: Record<string, ContractHash>;
}

// =============================================================================
// Feature input capabilities / selection constraints
// =============================================================================

export type QueryProvenanceKind = "created" | "modified" | "consumed" | "split";

/**
 * Allowed query capability for one input. This is a constraint on the query,
 * not a concrete query: it may not carry a QuerySpec tree.
 */
export interface QueryCapabilitySpec {
  entityKinds: QueryEntityKind[];
  allowLiteral: boolean;
  allowVariables: boolean;
  allowUpstreamFeature: boolean;
  provenance: QueryProvenanceKind[];
  propagationOperators: PropagationOperator[];
  /** Whether op-local (createdBy/splitBy/...) evaluation may be requested. */
  allowOpLocal: boolean;
}

export interface SelectionConstraintSpec {
  filterKinds: SelectionFilterKind[];
  modes: SelectionMode[];
  min: number;
  max: number | null;
  ordered: boolean;
  propagationOperators: PropagationOperator[];
}

export interface FeatureInputMultiplicity {
  min: number;
  max: number | null;
}

export interface FeatureInputSpec {
  inputId: InputId;
  /** Capability/constraint only; no `query: QuerySpec` here. */
  acceptedQuery: QueryCapabilitySpec;
  selection: SelectionConstraintSpec;
  multiplicity: FeatureInputMultiplicity;
  ordered: boolean;
}

// =============================================================================
// Typed output ports
// =============================================================================

export type OutputRevisionRule =
  | "increment-per-evaluation"
  | "content-addressed"
  | "stable-per-version";

export interface BodySetSpec {
  min: number;
  max: number | null;
}

export interface FeatureOutputPort {
  portId: PortId;
  kind: BodyKind;
  bodySet: BodySetSpec;
  revision: OutputRevisionRule;
}

/** ADR-MAP-07 calls these ports; keep a short alias for call sites. */
export type PortSpec = FeatureOutputPort;

// =============================================================================
// FeatureDefinition
// =============================================================================

export interface VersionedStrictSchemaRef {
  schemaId: string;
  schemaVersion: number;
  /** This contract only supports strict unknown-key rejection. */
  unknownKeys: "reject";
}

export interface FeatureEvaluatorRef {
  evaluatorId: string;
  evaluatorVersion: string;
}

export interface FeatureMigrationRef {
  migrationId: string;
  fromParamsVersion: number;
  toParamsVersion: number;
}

export type ConformanceStatus = "not-run" | "partial" | "pass" | "fail";

export interface ConformanceRef {
  status: ConformanceStatus;
  evidenceRef?: string;
}

export interface FeatureDefinition {
  interfaceId: InterfaceId;
  version: FeatureVersionPin;
  paramsSchema: VersionedStrictSchemaRef;
  /** Behaviors + constraints only; concrete selections live on instances. */
  inputSpecs: FeatureInputSpec[];
  outputSpecs: FeatureOutputPort[];
  evaluator: FeatureEvaluatorRef;
  migrations: FeatureMigrationRef[];
  conformance: ConformanceRef;
  provenance: DefinitionProvenance;
}

// =============================================================================
// FeatureInstance
// =============================================================================

/**
 * Persisted instance. Note the absence of any active ConfigContext field:
 * switching config never rewrites an instance.
 */
export interface FeatureInstance {
  featureId: FeatureId;
  interfaceId: InterfaceId;
  version: FeatureVersionPin;
  params: Record<string, ParamValue>;
  /** One SelectionInput per inputId; this is the persisting query intent. */
  queries: Record<string, SelectionInput>;
  suppressed: boolean;
  name: string;
  historyPosition: number;
  /** Present only for recipe/agent/external-defined features. */
  recipePin?: RecipeVersionPin;
}

// =============================================================================
// OpDefinition / OpResult / provenance
// =============================================================================

export type OpInputValueKind =
  | "context"
  | "id"
  | "query"
  | "valueWithUnits"
  | "transform"
  | "plane"
  | "line"
  | "stepOutput"
  | "boolean"
  | "number"
  | "string"
  | "enum";

export interface OpInputFieldSpec {
  name: string;
  valueKind: OpInputValueKind;
  required: boolean;
  /** Free-form conditional rule id; the registry owns its evaluator. */
  conditional?: string;
  mutexGroup?: string;
}

export interface OpFailurePolicy {
  onFailure: "rollback" | "fail-closed";
  partial: "forbid" | "savepoint-only";
}

export interface VersionedCapabilityRequirement {
  capabilityId: string;
  capabilityVersion: number;
  required: boolean;
}

export interface OpDefinition {
  opType: OpType;
  opVersion: number;
  /** Conditional input union description; no evaluator code or QuerySpec. */
  inputs: OpInputFieldSpec[];
  outputKinds: BodyKind[];
  failure: OpFailurePolicy;
  kernelCapability: VersionedCapabilityRequirement;
  conformance: ConformanceRef;
}

export type OpStatus = "done" | "partial" | "failed";

export interface OpEntityChanges {
  created: QueryPersistentRef[];
  modified: QueryPersistentRef[];
  consumed: QueryPersistentRef[];
}

export interface ProducedPort {
  portId: PortId;
  outputRevision: string;
  bodySetId?: BodySetId;
}

export interface OpReceipt {
  receiptId: string;
  kind: string;
  details?: Record<string, ParamValue>;
}

/**
 * `diagnostic-only` is the default partial disposition and is non-persistent.
 * `savepoint-committed` is the only disposition that may persist changes.
 */
export type OpPartialDisposition = "none" | "diagnostic-only" | "savepoint-committed";

export interface OpProvenance {
  geometryOpId: GeometryOpId;
  opType: OpType;
  opVersion: number;
  inputDigest: string;
  outputDigest?: string;
}

export interface OpResult {
  status: OpStatus;
  changes: OpEntityChanges;
  producedPorts: ProducedPort[];
  receipts: OpReceipt[];
  diagnostics: QueryDiagnostic[];
  partialDisposition: OpPartialDisposition;
  provenance: OpProvenance;
}

/**
 * Entity-level provenance record used by an ArtifactManifest. `created`,
 * `modified` and `consumed` stay disjoint at the OpResult level.
 */
export interface EntityProvenance {
  ref: QueryPersistentRef;
  createdByOpId?: GeometryOpId;
  modifiedByOpIds?: GeometryOpId[];
  consumedByOpId?: GeometryOpId;
  splitSide?: "front" | "back";
  instanceName?: string;
}

// =============================================================================
// Errors
// =============================================================================

export type FeatureContractErrorCode =
  | "feature/unknown-key"
  | "feature/invalid-definition"
  | "feature/query-in-definition"
  | "feature/duplicate-input-id"
  | "feature/duplicate-port-id"
  | "feature/invalid-multiplicity"
  | "feature/invalid-selection-constraint"
  | "feature/config-context-on-instance"
  | "feature/version-pin-mismatch"
  | "feature/unknown-input-query"
  | "feature/missing-input-query"
  | "feature/trust-rejected"
  | "feature/invalid-recipe-pin"
  | "feature/invalid-param-value"
  | "feature/invalid-instance"
  | "op/invalid-definition"
  | "op/duplicate-op"
  | "op/invalid-result"
  | "op/invalid-provenance";

/** Locale-neutral, structured feature/op contract failure. */
export class FeatureContractError extends Error {
  public constructor(
    public readonly code: FeatureContractErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "FeatureContractError";
  }
}

// =============================================================================
// Validation primitives
// =============================================================================

const DEFINITION_FORBIDDEN_QUERY_KEYS = new Set(["query", "querySpec", "queries"]);
const INSTANCE_FORBIDDEN_CONFIG_KEYS = new Set(["configContext", "activeConfig", "activeConfigContext"]);
const INPUT_FORBIDDEN_QUERY_KEYS = new Set(["query", "querySpec", "defaultQuery", "queries"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Plain JSON object check for parameter containers. Class instances, `Date`,
 * `Map`, typed arrays and other exotic objects are not canonical JSON and must
 * fail closed instead of being flattened to `{}` by own-key iteration.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function expectRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new FeatureContractError("feature/invalid-definition", path, "Expected a plain object");
  }
  return value;
}

/**
 * Dense-array check. A sparse hole or explicit `undefined` item is not
 * canonical JSON and would otherwise be preserved by `Array.prototype.map`
 * (serializing to `null`) or silently skipped by `forEach`.
 */
function expectArray(
  value: unknown,
  path: string,
  code: FeatureContractErrorCode = "feature/invalid-definition",
): unknown[] {
  if (!Array.isArray(value)) {
    throw new FeatureContractError(code, path, "Expected an array");
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new FeatureContractError(
        code,
        `${path}[${index}]`,
        "Sparse or undefined array items are not canonical JSON",
      );
    }
  }
  return value;
}

function expectNonEmptyString(value: unknown, path: string, code: FeatureContractErrorCode = "feature/invalid-definition"): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new FeatureContractError(code, path, "Expected a non-empty string");
  }
  return value;
}

function expectBoolean(value: unknown, path: string, code: FeatureContractErrorCode = "feature/invalid-definition"): boolean {
  if (typeof value !== "boolean") {
    throw new FeatureContractError(code, path, "Expected a boolean");
  }
  return value;
}

function expectFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new FeatureContractError("feature/invalid-param-value", path, "Expected a finite number");
  }
  return value;
}

function expectNonNegativeInteger(value: unknown, path: string, code: FeatureContractErrorCode = "feature/invalid-definition"): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new FeatureContractError(code, path, "Expected a non-negative integer");
  }
  return value;
}

function expectPositiveInteger(value: unknown, path: string, code: FeatureContractErrorCode = "feature/invalid-definition"): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new FeatureContractError(code, path, "Expected a positive integer");
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: FeatureContractErrorCode = "feature/invalid-definition",
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new FeatureContractError(code, path, `Expected one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function rejectUnknownKeys(record: Record<string, unknown>, allowed: readonly string[], path: string): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      throw new FeatureContractError("feature/unknown-key", `${path}.${key}`, `Unknown key ${key}`);
    }
  }
}

function expectDistinctNonEmptyStrings(
  value: unknown,
  path: string,
  code: FeatureContractErrorCode = "feature/invalid-definition",
): string[] {
  const raw = expectArray(value, path, code);
  const seen = new Set<string>();
  const result: string[] = [];
  for (let index = 0; index < raw.length; index++) {
    const text = expectNonEmptyString(raw[index], `${path}[${index}]`, code);
    if (seen.has(text)) {
      throw new FeatureContractError(code, `${path}[${index}]`, `Duplicate value ${text}`);
    }
    seen.add(text);
    result.push(text);
  }
  return result;
}

// =============================================================================
// Shared vocabulary
// =============================================================================

const BODY_KINDS: readonly BodyKind[] = [
  "solid",
  "sheet",
  "wire",
  "curve",
  "point",
  "plane",
  "mateConnector",
  "composite",
];

const QUERY_ENTITY_KINDS: readonly QueryEntityKind[] = [
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
];

const SELECTION_FILTER_KINDS: readonly SelectionFilterKind[] = [
  "entity",
  "bodyKind",
  "geometry",
  "region",
  "feature",
];

const SELECTION_MODES: readonly SelectionMode[] = ["toggle", "range", "box-inside", "box-crossing"];

const PROPAGATION_OPERATORS: readonly PropagationOperator[] = [
  "protrusion",
  "pocket",
  "hole",
  "fillet",
  "bounded",
  "tangent",
  "loop",
  "equal",
  "parallel",
  "pattern",
];

const QUERY_PROVENANCE_KINDS: readonly QueryProvenanceKind[] = ["created", "modified", "consumed", "split"];

const OP_INPUT_VALUE_KINDS: readonly OpInputValueKind[] = [
  "context",
  "id",
  "query",
  "valueWithUnits",
  "transform",
  "plane",
  "line",
  "stepOutput",
  "boolean",
  "number",
  "string",
  "enum",
];

const ACTOR_KINDS: readonly ActorKind[] = ["user", "agent", "service", "system"];
const DEFINITION_ORIGINS: readonly DefinitionOrigin[] = ["builtin", "recipe", "agent", "external"];
const TRUST_LEVELS: readonly TrustLevel[] = ["builtin", "verified", "untrusted", "revoked"];
const CONFORMANCE_STATUSES: readonly ConformanceStatus[] = ["not-run", "partial", "pass", "fail"];
const OUTPUT_REVISION_RULES: readonly OutputRevisionRule[] = [
  "increment-per-evaluation",
  "content-addressed",
  "stable-per-version",
];
const OP_STATUSES: readonly OpStatus[] = ["done", "partial", "failed"];
const PARTIAL_DISPOSITIONS: readonly OpPartialDisposition[] = ["none", "diagnostic-only", "savepoint-committed"];

// =============================================================================
// Strict validators
// =============================================================================

export function parseFeatureVersionPin(
  value: unknown,
  path = "version",
  requireNonZeroParamsVersion = false,
): FeatureVersionPin {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["paramsVersion", "definitionVersion"], path);
  const paramsVersion = requireNonZeroParamsVersion
    ? expectPositiveInteger(obj.paramsVersion, `${path}.paramsVersion`, "feature/version-pin-mismatch")
    : expectNonNegativeInteger(obj.paramsVersion, `${path}.paramsVersion`, "feature/version-pin-mismatch");
  const definitionVersion = expectPositiveInteger(
    obj.definitionVersion,
    `${path}.definitionVersion`,
    "feature/version-pin-mismatch",
  );
  return { paramsVersion, definitionVersion };
}

export function parseActorRef(value: unknown, path = "authorRef"): ActorRef {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["actorId", "actorKind", "displayName"], path);
  return {
    actorId: expectNonEmptyString(obj.actorId, `${path}.actorId`),
    actorKind: expectEnum(obj.actorKind, ACTOR_KINDS, `${path}.actorKind`),
    ...(obj.displayName === undefined
      ? {}
      : { displayName: expectNonEmptyString(obj.displayName, `${path}.displayName`) }),
  };
}

export function parseSignatureRef(value: unknown, path = "signature"): SignatureRef {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["algorithm", "keyId", "value"], path);
  return {
    algorithm: expectNonEmptyString(obj.algorithm, `${path}.algorithm`),
    keyId: expectNonEmptyString(obj.keyId, `${path}.keyId`),
    value: expectNonEmptyString(obj.value, `${path}.value`),
  };
}

export function parseDefinitionProvenance(value: unknown, path = "provenance"): DefinitionProvenance {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["origin", "authorRef", "signature", "trustLevel", "recipeHash"], path);
  const origin = expectEnum(obj.origin, DEFINITION_ORIGINS, `${path}.origin`);
  const authorRef = parseActorRef(obj.authorRef, `${path}.authorRef`);
  const signature = obj.signature === undefined
    ? undefined
    : parseSignatureRef(obj.signature, `${path}.signature`);
  const trustLevel = expectEnum(obj.trustLevel, TRUST_LEVELS, `${path}.trustLevel`);
  const recipeHash = obj.recipeHash === undefined
    ? undefined
    : expectNonEmptyString(obj.recipeHash, `${path}.recipeHash`, "feature/invalid-recipe-pin");

  if (origin === "builtin") {
    if (trustLevel !== "builtin") {
      throw new FeatureContractError(
        "feature/invalid-definition",
        `${path}.trustLevel`,
        "Builtin definitions must use trustLevel=builtin",
      );
    }
    if (recipeHash !== undefined) {
      throw new FeatureContractError(
        "feature/invalid-recipe-pin",
        `${path}.recipeHash`,
        "Builtin definitions must not carry a recipeHash",
      );
    }
  } else {
    if (recipeHash === undefined) {
      throw new FeatureContractError(
        "feature/invalid-recipe-pin",
        `${path}.recipeHash`,
        `${origin} definitions require a recipeHash`,
      );
    }
    if (trustLevel === "builtin") {
      throw new FeatureContractError(
        "feature/invalid-definition",
        `${path}.trustLevel`,
        "Non-builtin definitions must not use trustLevel=builtin",
      );
    }
  }

  return {
    origin,
    authorRef,
    trustLevel,
    ...(signature === undefined ? {} : { signature }),
    ...(recipeHash === undefined ? {} : { recipeHash }),
  };
}

export function parseRecipeVersionPin(value: unknown, path = "recipePin"): RecipeVersionPin {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["recipeId", "recipeVersion", "recipeHash", "registryPins"], path);
  if (!isPlainObject(obj.registryPins)) {
    throw new FeatureContractError(
      "feature/invalid-recipe-pin",
      `${path}.registryPins`,
      "Expected a plain object",
    );
  }
  const registryKeys = Object.keys(obj.registryPins);
  if (registryKeys.length === 0) {
    throw new FeatureContractError(
      "feature/invalid-recipe-pin",
      `${path}.registryPins`,
      "recipePin.registryPins must not be empty",
    );
  }
  const registryPins: Record<string, ContractHash> = {};
  for (const key of registryKeys) {
    if (key.length === 0) {
      throw new FeatureContractError("feature/invalid-recipe-pin", `${path}.registryPins`, "Empty registry pin key");
    }
    setOwnValue(
      registryPins,
      key,
      expectNonEmptyString(
        obj.registryPins[key],
        `${path}.registryPins.${key}`,
        "feature/invalid-recipe-pin",
      ),
    );
  }
  return {
    recipeId: expectNonEmptyString(obj.recipeId, `${path}.recipeId`, "feature/invalid-recipe-pin"),
    recipeVersion: expectPositiveInteger(obj.recipeVersion, `${path}.recipeVersion`, "feature/invalid-recipe-pin"),
    recipeHash: expectNonEmptyString(obj.recipeHash, `${path}.recipeHash`, "feature/invalid-recipe-pin"),
    registryPins,
  };
}

export function parseConformanceRef(value: unknown, path = "conformance"): ConformanceRef {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["status", "evidenceRef"], path);
  const status = expectEnum(obj.status, CONFORMANCE_STATUSES, `${path}.status`);
  const evidenceRef = obj.evidenceRef === undefined
    ? undefined
    : expectNonEmptyString(obj.evidenceRef, `${path}.evidenceRef`);
  if (status === "pass" && evidenceRef === undefined) {
    throw new FeatureContractError(
      "feature/invalid-definition",
      `${path}.evidenceRef`,
      "A pass conformance claim requires evidenceRef",
    );
  }
  return { status, ...(evidenceRef === undefined ? {} : { evidenceRef }) };
}

export function parseQueryCapabilitySpec(value: unknown, path = "acceptedQuery"): QueryCapabilitySpec {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(
    obj,
    [
      "entityKinds",
      "allowLiteral",
      "allowVariables",
      "allowUpstreamFeature",
      "provenance",
      "propagationOperators",
      "allowOpLocal",
    ],
    path,
  );
  const entityKinds = expectDistinctNonEmptyStrings(obj.entityKinds, `${path}.entityKinds`);
  entityKinds.forEach((kind, index) =>
    expectEnum(kind, QUERY_ENTITY_KINDS, `${path}.entityKinds[${index}]`));
  const provenance = expectDistinctNonEmptyStrings(obj.provenance, `${path}.provenance`);
  provenance.forEach((kind, index) =>
    expectEnum(kind, QUERY_PROVENANCE_KINDS, `${path}.provenance[${index}]`));
  const propagationOperators = expectDistinctNonEmptyStrings(obj.propagationOperators, `${path}.propagationOperators`);
  propagationOperators.forEach((operator, index) =>
    expectEnum(operator, PROPAGATION_OPERATORS, `${path}.propagationOperators[${index}]`));
  return {
    entityKinds: entityKinds as QueryEntityKind[],
    allowLiteral: expectBoolean(obj.allowLiteral, `${path}.allowLiteral`),
    allowVariables: expectBoolean(obj.allowVariables, `${path}.allowVariables`),
    allowUpstreamFeature: expectBoolean(obj.allowUpstreamFeature, `${path}.allowUpstreamFeature`),
    provenance: provenance as QueryProvenanceKind[],
    propagationOperators: propagationOperators as PropagationOperator[],
    allowOpLocal: expectBoolean(obj.allowOpLocal, `${path}.allowOpLocal`),
  };
}

export function parseSelectionConstraintSpec(value: unknown, path = "selection"): SelectionConstraintSpec {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(
    obj,
    ["filterKinds", "modes", "min", "max", "ordered", "propagationOperators"],
    path,
  );
  const filterKinds = expectDistinctNonEmptyStrings(obj.filterKinds, `${path}.filterKinds`, "feature/invalid-selection-constraint");
  filterKinds.forEach((kind, index) =>
    expectEnum(kind, SELECTION_FILTER_KINDS, `${path}.filterKinds[${index}]`, "feature/invalid-selection-constraint"));
  const modes = expectDistinctNonEmptyStrings(obj.modes, `${path}.modes`, "feature/invalid-selection-constraint");
  modes.forEach((mode, index) =>
    expectEnum(mode, SELECTION_MODES, `${path}.modes[${index}]`, "feature/invalid-selection-constraint"));
  const min = expectNonNegativeInteger(obj.min, `${path}.min`, "feature/invalid-selection-constraint");
  let max: number | null;
  if (obj.max === null) {
    max = null;
  } else {
    max = expectNonNegativeInteger(obj.max, `${path}.max`, "feature/invalid-selection-constraint");
    if (max < min) {
      throw new FeatureContractError("feature/invalid-selection-constraint", `${path}.max`, "max must be >= min");
    }
  }
  const propagationOperators = expectDistinctNonEmptyStrings(
    obj.propagationOperators,
    `${path}.propagationOperators`,
    "feature/invalid-selection-constraint",
  );
  propagationOperators.forEach((operator, index) =>
    expectEnum(operator, PROPAGATION_OPERATORS, `${path}.propagationOperators[${index}]`, "feature/invalid-selection-constraint"));
  return {
    filterKinds: filterKinds as SelectionFilterKind[],
    modes: modes as SelectionMode[],
    min,
    max,
    ordered: expectBoolean(obj.ordered, `${path}.ordered`, "feature/invalid-selection-constraint"),
    propagationOperators: propagationOperators as PropagationOperator[],
  };
}

export function parseFeatureInputMultiplicity(
  value: unknown,
  path = "multiplicity",
): FeatureInputMultiplicity {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["min", "max"], path);
  const min = expectNonNegativeInteger(obj.min, `${path}.min`, "feature/invalid-multiplicity");
  let max: number | null;
  if (obj.max === null) {
    max = null;
  } else {
    max = expectNonNegativeInteger(obj.max, `${path}.max`, "feature/invalid-multiplicity");
    if (max < min) {
      throw new FeatureContractError("feature/invalid-multiplicity", `${path}.max`, "max must be >= min");
    }
  }
  return { min, max };
}

export function parseFeatureInputSpec(value: unknown, path = "inputSpec"): FeatureInputSpec {
  const obj = expectRecord(value, path);
  for (const key of Object.keys(obj)) {
    if (INPUT_FORBIDDEN_QUERY_KEYS.has(key)) {
      throw new FeatureContractError(
        "feature/query-in-definition",
        `${path}.${key}`,
        "FeatureDefinition input specs hold capabilities/constraints, not concrete queries",
      );
    }
  }
  rejectUnknownKeys(obj, ["inputId", "acceptedQuery", "selection", "multiplicity", "ordered"], path);
  const inputId = expectNonEmptyString(obj.inputId, `${path}.inputId`);
  const acceptedQuery = parseQueryCapabilitySpec(obj.acceptedQuery, `${path}.acceptedQuery`);
  const selection = parseSelectionConstraintSpec(obj.selection, `${path}.selection`);
  const multiplicity = parseFeatureInputMultiplicity(obj.multiplicity, `${path}.multiplicity`);
  const ordered = expectBoolean(obj.ordered, `${path}.ordered`);
  if (selection.ordered !== ordered) {
    throw new FeatureContractError(
      "feature/invalid-selection-constraint",
      `${path}.ordered`,
      "input ordered flag must match selection.ordered",
    );
  }
  return { inputId, acceptedQuery, selection, multiplicity, ordered };
}

export function parseBodySetSpec(value: unknown, path = "bodySet"): BodySetSpec {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["min", "max"], path);
  const min = expectNonNegativeInteger(obj.min, `${path}.min`);
  let max: number | null;
  if (obj.max === null) {
    max = null;
  } else {
    max = expectNonNegativeInteger(obj.max, `${path}.max`);
    if (max < min) {
      throw new FeatureContractError("feature/invalid-definition", `${path}.max`, "max must be >= min");
    }
  }
  return { min, max };
}

export function parseFeatureOutputPort(value: unknown, path = "outputSpec"): FeatureOutputPort {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["portId", "kind", "bodySet", "revision"], path);
  return {
    portId: expectNonEmptyString(obj.portId, `${path}.portId`),
    kind: expectEnum(obj.kind, BODY_KINDS, `${path}.kind`),
    bodySet: parseBodySetSpec(obj.bodySet, `${path}.bodySet`),
    revision: expectEnum(obj.revision, OUTPUT_REVISION_RULES, `${path}.revision`),
  };
}

export function parseFeatureMigrationRef(value: unknown, path = "migration"): FeatureMigrationRef {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["migrationId", "fromParamsVersion", "toParamsVersion"], path);
  const fromParamsVersion = expectNonNegativeInteger(obj.fromParamsVersion, `${path}.fromParamsVersion`);
  const toParamsVersion = expectNonNegativeInteger(obj.toParamsVersion, `${path}.toParamsVersion`);
  if (toParamsVersion <= fromParamsVersion) {
    throw new FeatureContractError(
      "feature/invalid-definition",
      `${path}.toParamsVersion`,
      "Migration target version must be greater than source version",
    );
  }
  return {
    migrationId: expectNonEmptyString(obj.migrationId, `${path}.migrationId`),
    fromParamsVersion,
    toParamsVersion,
  };
}

/**
 * Strictly parse a FeatureDefinition. Concrete QuerySpec/query arrays are
 * rejected with a dedicated code: query intent belongs to instances.
 */
export function parseFeatureDefinition(value: unknown): FeatureDefinition {
  const obj = expectRecord(value, "definition");
  for (const key of Object.keys(obj)) {
    if (DEFINITION_FORBIDDEN_QUERY_KEYS.has(key)) {
      throw new FeatureContractError(
        "feature/query-in-definition",
        `definition.${key}`,
        "FeatureDefinition must not carry a concrete query; instances hold SelectionInput",
      );
    }
    if (INSTANCE_FORBIDDEN_CONFIG_KEYS.has(key)) {
      throw new FeatureContractError(
        "feature/invalid-definition",
        `definition.${key}`,
        "FeatureDefinition must not persist an active ConfigContext",
      );
    }
  }
  rejectUnknownKeys(
    obj,
    [
      "interfaceId",
      "version",
      "paramsSchema",
      "inputSpecs",
      "outputSpecs",
      "evaluator",
      "migrations",
      "conformance",
      "provenance",
    ],
    "definition",
  );

  const interfaceId = expectNonEmptyString(obj.interfaceId, "definition.interfaceId");
  const version = parseFeatureVersionPin(obj.version, "definition.version");
  const schemaObj = expectRecord(obj.paramsSchema, "definition.paramsSchema");
  rejectUnknownKeys(schemaObj, ["schemaId", "schemaVersion", "unknownKeys"], "definition.paramsSchema");
  const paramsSchema: VersionedStrictSchemaRef = {
    schemaId: expectNonEmptyString(schemaObj.schemaId, "definition.paramsSchema.schemaId"),
    schemaVersion: expectPositiveInteger(schemaObj.schemaVersion, "definition.paramsSchema.schemaVersion"),
    unknownKeys: expectEnum(schemaObj.unknownKeys, ["reject"] as const, "definition.paramsSchema.unknownKeys"),
  };

  const rawInputs = expectArray(obj.inputSpecs, "definition.inputSpecs");
  if (rawInputs.length === 0) {
    throw new FeatureContractError("feature/invalid-definition", "definition.inputSpecs", "At least one input is required");
  }
  const inputSpecs = rawInputs.map((input, index) =>
    parseFeatureInputSpec(input, `definition.inputSpecs[${index}]`));
  const inputIds = new Set<string>();
  for (const [index, input] of inputSpecs.entries()) {
    if (inputIds.has(input.inputId)) {
      throw new FeatureContractError(
        "feature/duplicate-input-id",
        `definition.inputSpecs[${index}].inputId`,
        `Duplicate inputId ${input.inputId}`,
      );
    }
    inputIds.add(input.inputId);
  }

  const rawOutputs = expectArray(obj.outputSpecs, "definition.outputSpecs");
  if (rawOutputs.length === 0) {
    throw new FeatureContractError("feature/invalid-definition", "definition.outputSpecs", "At least one output port is required");
  }
  const outputSpecs = rawOutputs.map((output, index) =>
    parseFeatureOutputPort(output, `definition.outputSpecs[${index}]`));
  const portIds = new Set<string>();
  for (const [index, output] of outputSpecs.entries()) {
    if (portIds.has(output.portId)) {
      throw new FeatureContractError(
        "feature/duplicate-port-id",
        `definition.outputSpecs[${index}].portId`,
        `Duplicate portId ${output.portId}`,
      );
    }
    portIds.add(output.portId);
  }

  const evaluatorObj = expectRecord(obj.evaluator, "definition.evaluator");
  rejectUnknownKeys(evaluatorObj, ["evaluatorId", "evaluatorVersion"], "definition.evaluator");
  const evaluator: FeatureEvaluatorRef = {
    evaluatorId: expectNonEmptyString(evaluatorObj.evaluatorId, "definition.evaluator.evaluatorId"),
    evaluatorVersion: expectNonEmptyString(evaluatorObj.evaluatorVersion, "definition.evaluator.evaluatorVersion"),
  };

  const migrations = expectArray(obj.migrations, "definition.migrations").map((migration, index) =>
    parseFeatureMigrationRef(migration, `definition.migrations[${index}]`));
  const conformance = parseConformanceRef(obj.conformance, "definition.conformance");
  const provenance = parseDefinitionProvenance(obj.provenance, "definition.provenance");

  return {
    interfaceId,
    version,
    paramsSchema,
    inputSpecs,
    outputSpecs,
    evaluator,
    migrations,
    conformance,
    provenance,
  };
}

// =============================================================================
// FeatureInstance validation
// =============================================================================

/**
 * Copy one own JSON key onto a parsed record.
 *
 * A plain `result[key] = value` assignment invokes the inherited
 * `Object.prototype.__proto__` setter for that key: the own key disappears and
 * the result object's prototype is mutated (prototype pollution). JSON.parse
 * creates `__proto__` as an ordinary own data property, so the contract must
 * preserve it as an own key rather than silently dropping it. The same rule
 * applies to instance `queries`, recipe `registryPins` and receipt details.
 */
function setOwnValue<T>(target: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

function parseParamValue(value: unknown, path: string, depth = 0): ParamValue {
  if (depth > 64) {
    throw new FeatureContractError("feature/invalid-param-value", path, "Parameter value nesting is too deep");
  }
  if (value === null) return null;
  switch (typeof value) {
    case "boolean":
    case "string":
      return value;
    case "number":
      return expectFiniteNumber(value, path);
    case "object": {
      if (Array.isArray(value)) {
        // Iterate by index so sparse holes are rejected as `undefined`
        // instead of being skipped by Array.prototype.map (which would let a
        // hole silently become `null` in canonical JSON).
        const items: ParamValue[] = [];
        for (let index = 0; index < value.length; index++) {
          if (!(index in value) || value[index] === undefined) {
            throw new FeatureContractError(
              "feature/invalid-param-value",
              `${path}[${index}]`,
              "undefined array item is not canonical JSON",
            );
          }
          items.push(parseParamValue(value[index], `${path}[${index}]`, depth + 1));
        }
        return items;
      }
      if (!isPlainObject(value)) {
        throw new FeatureContractError("feature/invalid-param-value", path, "Expected a plain JSON object");
      }
      const result: Record<string, ParamValue> = {};
      for (const key of Object.keys(value)) {
        setOwnValue(result, key, parseParamValue(value[key], `${path}.${key}`, depth + 1));
      }
      return result;
    }
    default:
      throw new FeatureContractError("feature/invalid-param-value", path, `Unsupported parameter type ${typeof value}`);
  }
}

function parseParams(value: unknown, path = "params"): Record<string, ParamValue> {
  if (!isPlainObject(value)) {
    throw new FeatureContractError("feature/invalid-param-value", path, "params must be a plain object");
  }
  const result: Record<string, ParamValue> = {};
  for (const key of Object.keys(value)) {
    setOwnValue(result, key, parseParamValue(value[key], `${path}.${key}`));
  }
  return result;
}

/**
 * Strictly parse a FeatureInstance, optionally reconciling it with its
 * definition. Reconciliation fails closed on version drift, missing/unknown
 * input queries, trust rejection and recipe-pin mismatch.
 */
export function parseFeatureInstance(
  value: unknown,
  definition?: FeatureDefinition,
): FeatureInstance {
  const obj = expectRecord(value, "instance");
  for (const key of Object.keys(obj)) {
    if (INSTANCE_FORBIDDEN_CONFIG_KEYS.has(key)) {
      throw new FeatureContractError(
        "feature/config-context-on-instance",
        `instance.${key}`,
        "Active ConfigContext is carried by command/eval/RefScope, never persisted on an instance",
      );
    }
  }
  rejectUnknownKeys(
    obj,
    [
      "featureId",
      "interfaceId",
      "version",
      "params",
      "queries",
      "suppressed",
      "name",
      "historyPosition",
      "recipePin",
    ],
    "instance",
  );

  const featureId = expectNonEmptyString(obj.featureId, "instance.featureId", "feature/invalid-instance");
  if (!isOpaquePersistentId(featureId)) {
    throw new FeatureContractError(
      "feature/invalid-instance",
      "instance.featureId",
      `FeatureInstanceId "${String(featureId)}" is not an opaque persistent identity (numeric-like, padded and prototype-reserved names are rejected)`,
    );
  }
  const interfaceId = expectNonEmptyString(obj.interfaceId, "instance.interfaceId", "feature/invalid-instance");
  const version = parseFeatureVersionPin(obj.version, "instance.version", true);
  const params = parseParams(obj.params, "instance.params");

  if (!isPlainObject(obj.queries)) {
    throw new FeatureContractError(
      "feature/invalid-instance",
      "instance.queries",
      "queries must be a plain object",
    );
  }
  const queries: Record<string, SelectionInput> = {};
  for (const inputId of Object.keys(obj.queries)) {
    if (inputId.length === 0) {
      throw new FeatureContractError("feature/invalid-instance", "instance.queries", "Empty inputId");
    }
    setOwnValue(
      queries,
      inputId,
      parseSelectionInput(obj.queries[inputId], `instance.queries.${inputId}`),
    );
  }

  const suppressed = expectBoolean(obj.suppressed, "instance.suppressed", "feature/invalid-instance");
  const name = expectNonEmptyString(obj.name, "instance.name", "feature/invalid-instance");
  const historyPosition = expectNonNegativeInteger(
    obj.historyPosition,
    "instance.historyPosition",
    "feature/invalid-instance",
  );
  const recipePin = obj.recipePin === undefined
    ? undefined
    : parseRecipeVersionPin(obj.recipePin, "instance.recipePin");

  if (definition !== undefined) {
    if (definition.interfaceId !== interfaceId) {
      throw new FeatureContractError(
        "feature/version-pin-mismatch",
        "instance.interfaceId",
        `Instance targets ${interfaceId}, definition is ${definition.interfaceId}`,
      );
    }
    if (
      definition.version.paramsVersion !== version.paramsVersion ||
      definition.version.definitionVersion !== version.definitionVersion
    ) {
      throw new FeatureContractError(
        "feature/version-pin-mismatch",
        "instance.version",
        "Instance version pin does not match its definition",
      );
    }
    if (definition.provenance.trustLevel === "untrusted" || definition.provenance.trustLevel === "revoked") {
      throw new FeatureContractError(
        "feature/trust-rejected",
        "definition.provenance.trustLevel",
        `Cannot instantiate a ${definition.provenance.trustLevel} definition`,
      );
    }

    const definedInputs = new Map(definition.inputSpecs.map((input) => [input.inputId, input]));
    for (const inputId of Object.keys(queries)) {
      if (!definedInputs.has(inputId)) {
        throw new FeatureContractError(
          "feature/unknown-input-query",
          `instance.queries.${inputId}`,
          `No inputSpec ${inputId} in the pinned definition`,
        );
      }
    }
    for (const [inputId, inputSpec] of definedInputs) {
      const selection = queries[inputId];
      if (selection === undefined) {
        throw new FeatureContractError(
          "feature/missing-input-query",
          `instance.queries.${inputId}`,
          `Every input needs a SelectionInput (${inputId})`,
        );
      }
      if (!inputSpec.ordered && selection.spec.ordered) {
        throw new FeatureContractError(
          "feature/invalid-selection-constraint",
          `instance.queries.${inputId}.spec.ordered`,
          "Definition does not allow ordered selection for this input",
        );
      }
      if (
        selection.spec.min < inputSpec.selection.min ||
        (inputSpec.selection.max !== null &&
          (selection.spec.max === null || selection.spec.max > inputSpec.selection.max))
      ) {
        throw new FeatureContractError(
          "feature/invalid-selection-constraint",
          `instance.queries.${inputId}.spec`,
          "Instance selection range is weaker than the definition constraint",
        );
      }
    }

    if (definition.provenance.origin !== "builtin") {
      if (recipePin === undefined) {
        throw new FeatureContractError(
          "feature/invalid-recipe-pin",
          "instance.recipePin",
          "Recipe/agent/external definitions require a recipePin on their instances",
        );
      }
      if (recipePin.recipeHash !== definition.provenance.recipeHash) {
        throw new FeatureContractError(
          "feature/invalid-recipe-pin",
          "instance.recipePin.recipeHash",
          "Instance recipeHash does not match the pinned definition",
        );
      }
    } else if (recipePin !== undefined) {
      throw new FeatureContractError(
        "feature/invalid-recipe-pin",
        "instance.recipePin",
        "Builtin definitions must not be pinned as recipes",
      );
    }
  }

  const instance: FeatureInstance = {
    featureId,
    interfaceId,
    version,
    params,
    queries,
    suppressed,
    name,
    historyPosition,
    ...(recipePin === undefined ? {} : { recipePin }),
  };
  // Canonical backstop: params/queries/definition subtrees must already be
  // plain and dense. This keeps `parseFeatureInstance` and `projectFeatureOp`
  // from accepting a shape that only fails later during digests/serialization.
  try {
    stableStringifyJson(instance);
  } catch (error) {
    throw new FeatureContractError(
      "feature/invalid-instance",
      "instance",
      error instanceof Error ? error.message : "Instance is not canonical JSON",
    );
  }
  return instance;
}

// =============================================================================
// OpDefinition / OpResult validation
// =============================================================================

export function parseOpInputFieldSpec(value: unknown, path = "opInput"): OpInputFieldSpec {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["name", "valueKind", "required", "conditional", "mutexGroup"], path);
  return {
    name: expectNonEmptyString(obj.name, `${path}.name`, "op/invalid-definition"),
    valueKind: expectEnum(obj.valueKind, OP_INPUT_VALUE_KINDS, `${path}.valueKind`, "op/invalid-definition"),
    required: expectBoolean(obj.required, `${path}.required`, "op/invalid-definition"),
    ...(obj.conditional === undefined
      ? {}
      : { conditional: expectNonEmptyString(obj.conditional, `${path}.conditional`, "op/invalid-definition") }),
    ...(obj.mutexGroup === undefined
      ? {}
      : { mutexGroup: expectNonEmptyString(obj.mutexGroup, `${path}.mutexGroup`, "op/invalid-definition") }),
  };
}

export function parseOpDefinition(value: unknown): OpDefinition {
  const obj = expectRecord(value, "op");
  rejectUnknownKeys(
    obj,
    ["opType", "opVersion", "inputs", "outputKinds", "failure", "kernelCapability", "conformance"],
    "op",
  );
  const opType = expectNonEmptyString(obj.opType, "op.opType", "op/invalid-definition");
  const opVersion = expectPositiveInteger(obj.opVersion, "op.opVersion", "op/invalid-definition");
  const rawInputs = expectArray(obj.inputs, "op.inputs", "op/invalid-definition");
  if (rawInputs.length === 0) {
    throw new FeatureContractError("op/invalid-definition", "op.inputs", "At least one input is required");
  }
  const inputs = rawInputs.map((input, index) => parseOpInputFieldSpec(input, `op.inputs[${index}]`));
  const inputNames = new Set<string>();
  for (const [index, input] of inputs.entries()) {
    if (inputNames.has(input.name)) {
      throw new FeatureContractError(
        "op/invalid-definition",
        `op.inputs[${index}].name`,
        `Duplicate op input ${input.name}`,
      );
    }
    inputNames.add(input.name);
  }

  const outputKinds = expectDistinctNonEmptyStrings(obj.outputKinds, "op.outputKinds", "op/invalid-definition");
  if (outputKinds.length === 0) {
    throw new FeatureContractError("op/invalid-definition", "op.outputKinds", "At least one output kind is required");
  }
  outputKinds.forEach((kind, index) =>
    expectEnum(kind, BODY_KINDS, `op.outputKinds[${index}]`, "op/invalid-definition"));

  const failureObj = expectRecord(obj.failure, "op.failure");
  rejectUnknownKeys(failureObj, ["onFailure", "partial"], "op.failure");
  const failure: OpFailurePolicy = {
    onFailure: expectEnum(failureObj.onFailure, ["rollback", "fail-closed"] as const, "op.failure.onFailure", "op/invalid-definition"),
    partial: expectEnum(failureObj.partial, ["forbid", "savepoint-only"] as const, "op.failure.partial", "op/invalid-definition"),
  };

  const capabilityObj = expectRecord(obj.kernelCapability, "op.kernelCapability");
  rejectUnknownKeys(capabilityObj, ["capabilityId", "capabilityVersion", "required"], "op.kernelCapability");
  const kernelCapability: VersionedCapabilityRequirement = {
    capabilityId: expectNonEmptyString(
      capabilityObj.capabilityId,
      "op.kernelCapability.capabilityId",
      "op/invalid-definition",
    ),
    capabilityVersion: expectPositiveInteger(
      capabilityObj.capabilityVersion,
      "op.kernelCapability.capabilityVersion",
      "op/invalid-definition",
    ),
    required: expectBoolean(capabilityObj.required, "op.kernelCapability.required", "op/invalid-definition"),
  };

  return {
    opType,
    opVersion,
    inputs,
    outputKinds: outputKinds as BodyKind[],
    failure,
    kernelCapability,
    conformance: parseConformanceRef(obj.conformance, "op.conformance"),
  };
}

export function opRegistryKey(opType: string, opVersion: number): string {
  return `${opType}@${opVersion}`;
}

/**
 * Validate an OpRegistry snapshot: keys are `(opType, opVersion)` and must be
 * unique. Unknown op/version lookups are the caller's fail-closed concern.
 */
export function parseOpRegistry(value: unknown): OpDefinition[] {
  const raw = expectArray(value, "opRegistry", "op/invalid-definition");
  const definitions = raw.map((item) => parseOpDefinition(item));
  const keys = new Set<string>();
  for (const [index, definition] of definitions.entries()) {
    const key = opRegistryKey(definition.opType, definition.opVersion);
    if (keys.has(key)) {
      throw new FeatureContractError("op/duplicate-op", `opRegistry[${index}]`, `Duplicate op ${key}`);
    }
    keys.add(key);
  }
  return definitions;
}

function parseOpEntityChanges(value: unknown, path = "changes"): OpEntityChanges {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["created", "modified", "consumed"], path);
  const parseRefs = (key: "created" | "modified" | "consumed"): QueryPersistentRef[] =>
    expectArray(obj[key], `${path}.${key}`, "op/invalid-result").map((ref, index) =>
      parseQueryPersistentRef(ref, `${path}.${key}[${index}]`));
  const created = parseRefs("created");
  const modified = parseRefs("modified");
  const consumed = parseRefs("consumed");

  const buckets: Array<["created" | "modified" | "consumed", QueryPersistentRef[]]> = [
    ["created", created],
    ["modified", modified],
    ["consumed", consumed],
  ];
  const seen = new Map<string, string>();
  for (const [bucket, refs] of buckets) {
    for (const [index, ref] of refs.entries()) {
      const key = stableStringifyJson(ref);
      const previous = seen.get(key);
      if (previous !== undefined) {
        throw new FeatureContractError(
          "op/invalid-result",
          `${path}.${bucket}[${index}]`,
          `Entity appears in both ${previous} and ${bucket} provenance buckets`,
        );
      }
      seen.set(key, bucket);
    }
  }
  return { created, modified, consumed };
}

function parseProducedPort(value: unknown, path = "producedPort"): ProducedPort {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["portId", "outputRevision", "bodySetId"], path);
  return {
    portId: expectNonEmptyString(obj.portId, `${path}.portId`, "op/invalid-result"),
    outputRevision: expectNonEmptyString(obj.outputRevision, `${path}.outputRevision`, "op/invalid-result"),
    ...(obj.bodySetId === undefined
      ? {}
      : { bodySetId: expectNonEmptyString(obj.bodySetId, `${path}.bodySetId`, "op/invalid-result") }),
  };
}

function parseOpReceipt(value: unknown, path = "receipt"): OpReceipt {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["receiptId", "kind", "details"], path);
  let details: Record<string, ParamValue> | undefined;
  if (obj.details !== undefined) {
    details = parseParams(obj.details, `${path}.details`);
  }
  return {
    receiptId: expectNonEmptyString(obj.receiptId, `${path}.receiptId`, "op/invalid-result"),
    kind: expectNonEmptyString(obj.kind, `${path}.kind`, "op/invalid-result"),
    ...(details === undefined ? {} : { details }),
  };
}

export function parseOpProvenance(value: unknown, path = "provenance"): OpProvenance {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["geometryOpId", "opType", "opVersion", "inputDigest", "outputDigest"], path);
  return {
    geometryOpId: expectNonEmptyString(obj.geometryOpId, `${path}.geometryOpId`, "op/invalid-provenance"),
    opType: expectNonEmptyString(obj.opType, `${path}.opType`, "op/invalid-provenance"),
    opVersion: expectPositiveInteger(obj.opVersion, `${path}.opVersion`, "op/invalid-provenance"),
    inputDigest: expectNonEmptyString(obj.inputDigest, `${path}.inputDigest`, "op/invalid-provenance"),
    ...(obj.outputDigest === undefined
      ? {}
      : { outputDigest: expectNonEmptyString(obj.outputDigest, `${path}.outputDigest`, "op/invalid-provenance") }),
  };
}

/**
 * Strictly parse an OpResult. Partial results fail closed unless explicitly
 * diagnostic-only or savepoint-committed; failed results must be empty.
 */
export function parseOpResult(value: unknown): OpResult {
  const obj = expectRecord(value, "result");
  rejectUnknownKeys(
    obj,
    ["status", "changes", "producedPorts", "receipts", "diagnostics", "partialDisposition", "provenance"],
    "result",
  );
  const status = expectEnum(obj.status, OP_STATUSES, "result.status", "op/invalid-result");
  const changes = parseOpEntityChanges(obj.changes, "result.changes");
  const producedPorts = expectArray(
    obj.producedPorts,
    "result.producedPorts",
    "op/invalid-result",
  ).map((port, index) => parseProducedPort(port, `result.producedPorts[${index}]`));
  const receipts = expectArray(
    obj.receipts,
    "result.receipts",
    "op/invalid-result",
  ).map((receipt, index) => parseOpReceipt(receipt, `result.receipts[${index}]`));
  const diagnostics = expectArray(
    obj.diagnostics,
    "result.diagnostics",
    "op/invalid-result",
  ).map((item, index) => parseQueryDiagnostic(item, `result.diagnostics[${index}]`));
  const partialDisposition = expectEnum(
    obj.partialDisposition,
    PARTIAL_DISPOSITIONS,
    "result.partialDisposition",
    "op/invalid-result",
  );
  const provenance = parseOpProvenance(obj.provenance, "result.provenance");

  const hasChanges =
    changes.created.length > 0 || changes.modified.length > 0 || changes.consumed.length > 0;
  if (status === "failed") {
    if (hasChanges || producedPorts.length > 0) {
      throw new FeatureContractError(
        "op/invalid-result",
        "result",
        "A failed result must not report entity changes or produced ports",
      );
    }
    if (partialDisposition !== "none") {
      throw new FeatureContractError(
        "op/invalid-result",
        "result.partialDisposition",
        "A failed result cannot claim a partial disposition",
      );
    }
  }
  if (status === "done" && partialDisposition !== "none") {
    throw new FeatureContractError(
      "op/invalid-result",
      "result.partialDisposition",
      "A done result cannot carry a partial disposition",
    );
  }
  if (status === "partial") {
    if (partialDisposition === "none") {
      throw new FeatureContractError(
        "op/invalid-result",
        "result.partialDisposition",
        "Partial results require an explicit disposition",
      );
    }
    if (diagnostics.length === 0) {
      throw new FeatureContractError(
        "op/invalid-result",
        "result.diagnostics",
        "Partial results require diagnostics",
      );
    }
    if (partialDisposition === "diagnostic-only" && (hasChanges || producedPorts.length > 0)) {
      throw new FeatureContractError(
        "op/invalid-result",
        "result",
        "Diagnostic-only partial results are non-persistent and must not report changes/ports",
      );
    }
  }

  return {
    status,
    changes,
    producedPorts,
    receipts,
    diagnostics,
    partialDisposition,
    provenance,
  };
}

export function parseEntityProvenance(value: unknown, path = "entityProvenance"): EntityProvenance {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(
    obj,
    ["ref", "createdByOpId", "modifiedByOpIds", "consumedByOpId", "splitSide", "instanceName"],
    path,
  );
  const ref = parseQueryPersistentRef(obj.ref, `${path}.ref`);
  const createdByOpId = obj.createdByOpId === undefined
    ? undefined
    : expectNonEmptyString(obj.createdByOpId, `${path}.createdByOpId`, "op/invalid-provenance");
  const modifiedByOpIds = obj.modifiedByOpIds === undefined
    ? undefined
    : expectDistinctNonEmptyStrings(obj.modifiedByOpIds, `${path}.modifiedByOpIds`, "op/invalid-provenance");
  const consumedByOpId = obj.consumedByOpId === undefined
    ? undefined
    : expectNonEmptyString(obj.consumedByOpId, `${path}.consumedByOpId`, "op/invalid-provenance");
  const splitSide = obj.splitSide === undefined
    ? undefined
    : expectEnum(obj.splitSide, ["front", "back"] as const, `${path}.splitSide`, "op/invalid-provenance");
  const instanceName = obj.instanceName === undefined
    ? undefined
    : expectNonEmptyString(obj.instanceName, `${path}.instanceName`, "op/invalid-provenance");

  if (
    createdByOpId === undefined &&
    (modifiedByOpIds === undefined || modifiedByOpIds.length === 0) &&
    consumedByOpId === undefined
  ) {
    throw new FeatureContractError(
      "op/invalid-provenance",
      path,
      "Entity provenance requires at least one creating/modifying/consuming op id",
    );
  }

  return {
    ref,
    ...(createdByOpId === undefined ? {} : { createdByOpId }),
    ...(modifiedByOpIds === undefined ? {} : { modifiedByOpIds }),
    ...(consumedByOpId === undefined ? {} : { consumedByOpId }),
    ...(splitSide === undefined ? {} : { splitSide }),
    ...(instanceName === undefined ? {} : { instanceName }),
  };
}
